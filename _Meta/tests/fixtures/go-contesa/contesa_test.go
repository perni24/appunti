package main

import (
	"context"
	"database/sql"
	_ "embed"
	"errors"
	"fmt"
	"slices"
	"strings"
	"testing"
	"time"

	"modernc.org/sqlite"
	sqlite3 "modernc.org/sqlite/lib"
)

//go:embed schema.sql
var schema string

//go:embed priorita.sql
var prioritaSQL string

//go:embed dsn.txt
var dsn string

var politica = Politica{Tentativi: 3, Iniziale: time.Millisecond, Tetto: 2 * time.Millisecond}

func apri(t *testing.T, nome string) *sql.DB {
	t.Helper()
	db, err := sql.Open("sqlite", nome)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	return db
}

func duePool(t *testing.T, journal string) (*sql.DB, *sql.DB) {
	t.Helper()
	t.Chdir(t.TempDir())
	init := apri(t, "catalogo.db")
	var modo string
	if err := init.QueryRow("PRAGMA journal_mode=" + journal).Scan(&modo); err != nil || modo != journal {
		t.Fatal(modo, err)
	}
	for _, s := range []string{schema, prioritaSQL, "INSERT INTO import_stato(job,sorgente,priorita) VALUES ('go','demo',4)"} {
		if _, err := init.Exec(s); err != nil {
			t.Fatal(err)
		}
	}
	if err := init.Close(); err != nil {
		t.Fatal(err)
	}
	nome := strings.TrimSpace(dsn)
	return apri(t, nome), apri(t, nome)
}

func inizia(t *testing.T, db *sql.DB) *sql.Tx {
	t.Helper()
	tx, err := db.BeginTx(t.Context(), nil)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { tx.Rollback() })
	return tx
}

func leggi(t *testing.T, q interface{ QueryRow(string, ...any) *sql.Row }) int {
	t.Helper()
	var v int
	if err := q.QueryRow("SELECT priorita FROM import_stato WHERE job='go'").Scan(&v); err != nil {
		t.Fatal(err)
	}
	return v
}

func codice(err error) int {
	var e *sqlite.Error
	if errors.As(err, &e) {
		return e.Code()
	}
	return -1
}

func TestSnapshotRileggeIlNuovoValore(t *testing.T) {
	a, b := duePool(t, "wal")
	var letture []int
	err := conRetrySQLite(t.Context(), a, politica, func(ctx context.Context, tx *sql.Tx) error {
		v := leggi(t, tx)
		letture = append(letture, v)
		if len(letture) == 1 {
			if _, err := b.Exec("UPDATE import_stato SET priorita=9"); err != nil {
				t.Fatal(err)
			}
		}
		_, err := tx.ExecContext(ctx, "UPDATE import_stato SET priorita=?", v+1)
		if len(letture) == 1 {
			if codice(err) != sqlite3.SQLITE_BUSY_SNAPSHOT {
				t.Fatal("atteso snapshot obsoleto", err)
			}
			return fmt.Errorf("scrittura priorità: %w", err)
		}
		return err
	})
	if err != nil || !slices.Equal(letture, []int{4, 9}) || leggi(t, b) != 10 {
		t.Fatal(letture, err)
	}
}

func TestWriterOccupatoETetto(t *testing.T) {
	a, b := duePool(t, "wal")
	lock := inizia(t, b)
	if _, err := lock.Exec("UPDATE import_stato SET priorita=9"); err != nil {
		t.Fatal(err)
	}
	n := 0
	err := conRetrySQLite(t.Context(), a, politica, func(ctx context.Context, tx *sql.Tx) error {
		n++
		_, err := tx.ExecContext(ctx, "UPDATE import_stato SET priorita=priorita+1")
		return err
	})
	if n != politica.Tentativi || codice(err)&0xff != sqlite3.SQLITE_BUSY || !errors.Is(err, errRiprovaTx) {
		t.Fatal(n, err)
	}
	if err := lock.Commit(); err != nil {
		t.Fatal(err)
	}
	if err := alzaPriorita(t.Context(), a, "go"); err != nil || leggi(t, b) != 10 {
		t.Fatal(err)
	}
	if err := alzaPriorita(t.Context(), a, "assente"); !errors.Is(err, sql.ErrNoRows) {
		t.Fatal(err)
	}
}

func TestBusyAlCommitNonRiparte(t *testing.T) {
	a, b := duePool(t, "delete")
	lettore := inizia(t, b)
	if leggi(t, lettore) != 4 {
		t.Fatal("stato iniziale inatteso")
	}
	n := 0
	err := conRetrySQLite(t.Context(), a, politica, func(ctx context.Context, tx *sql.Tx) error {
		n++
		if _, err := tx.ExecContext(ctx, "UPDATE import_stato SET priorita=5"); err != nil {
			t.Fatalf("il conflitto deve avvenire al commit: %v", err)
		}
		return nil
	})
	if codice(err)&0xff != sqlite3.SQLITE_BUSY || errors.Is(err, errRiprovaTx) || n != 1 {
		t.Fatal(n, err)
	}
	if err := lettore.Rollback(); err != nil || leggi(t, b) != 4 {
		t.Fatal(err)
	}
}

func TestScadenzaNelPool(t *testing.T) {
	a, _ := duePool(t, "wal")
	a.SetMaxOpenConns(2)
	for range 2 {
		c, err := a.Conn(t.Context())
		if err != nil {
			t.Fatal(err)
		}
		defer c.Close()
		var ms int
		if err := c.QueryRowContext(t.Context(), "PRAGMA busy_timeout").Scan(&ms); err != nil || ms != 25 {
			t.Fatal(ms, err)
		}
	}
	prima := a.Stats().WaitCount
	ctx, stop := context.WithTimeout(t.Context(), 25*time.Millisecond)
	defer stop()
	err := conRetrySQLite(ctx, a, politica, func(context.Context, *sql.Tx) error {
		t.Fatal("SQLite non avrebbe dovuto ricevere la callback")
		return nil
	})
	if !errors.Is(err, context.DeadlineExceeded) || a.Stats().WaitCount <= prima {
		t.Fatal(err, a.Stats())
	}
}

func TestVincoloAnnullaSenzaRetry(t *testing.T) {
	a, b := duePool(t, "wal")
	n := 0
	err := conRetrySQLite(t.Context(), a, politica, func(ctx context.Context, tx *sql.Tx) error {
		n++
		if _, err := tx.ExecContext(ctx, "UPDATE import_stato SET priorita=7"); err != nil {
			t.Fatal(err)
		}
		_, err := tx.ExecContext(ctx, "UPDATE import_stato SET finito=2")
		return err
	})
	if codice(err)&0xff != sqlite3.SQLITE_CONSTRAINT || n != 1 || leggi(t, b) != 4 {
		t.Fatal(n, err)
	}
}

func TestLockedSullaStessaConnessione(t *testing.T) {
	a, b := duePool(t, "wal")
	n := 0
	err := conRetrySQLite(t.Context(), a, politica, func(ctx context.Context, tx *sql.Tx) error {
		n++
		rows, err := tx.QueryContext(ctx, "SELECT job FROM import_stato")
		if err != nil {
			t.Fatal(err)
		}
		defer rows.Close()
		if !rows.Next() {
			t.Fatal("cursore non posizionato", rows.Err())
		}
		_, err = tx.ExecContext(ctx, "DROP TABLE import_stato")
		return err
	})
	if codice(err)&0xff != sqlite3.SQLITE_LOCKED || n != 1 || leggi(t, b) != 4 {
		t.Fatal(n, err)
	}
}
