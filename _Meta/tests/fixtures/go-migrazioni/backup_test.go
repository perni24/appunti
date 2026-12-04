package main

import (
	"context"
	"database/sql"
	"errors"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"slices"
	"strings"
	"testing"
)

func TestRipristinoDaWAL(t *testing.T) {
	ctx := t.Context()
	origine := filepath.Join(t.TempDir(), "catalogo.db")
	db := apri(t, origine)
	db.SetMaxOpenConns(1)
	var modo string
	if err := db.QueryRow("PRAGMA journal_mode=WAL").Scan(&modo); err != nil || modo != "wal" {
		t.Fatal(modo, err)
	}
	execSQL(t, db, "PRAGMA wal_autocheckpoint=0")
	popolaCatalogo(t, db)
	execSQL(t, db, script(t, "adotta.sql"))
	info, err := os.Stat(origine + "-wal")
	if err != nil || info.Size() == 0 {
		t.Fatal("atteso WAL non vuoto prima del backup", err)
	}
	integrita := script(t, "integrita.sql")
	versione := script(t, "versione_backup.sql")
	stato := script(t, "stato_backup.sql")
	controlla := func(conn *sql.DB, v int, ids []string, token string, n int, fine bool) {
		t.Helper()
		if got := intero(t, conn, versione); got != v {
			t.Fatalf("versione=%d, attesa=%d", got, v)
		}
		var esito string
		if err := conn.QueryRow(integrita).Scan(&esito); err != nil || esito != "ok" {
			t.Fatal(esito, err)
		}
		rows, err := conn.Query(stato)
		if err != nil {
			t.Fatal(err)
		}
		defer rows.Close()
		var letti []string
		for rows.Next() {
			var sorgente, prossimo, id string
			var pagine int
			var finito bool
			if err := rows.Scan(&sorgente, &prossimo, &pagine, &finito, &id); err != nil {
				t.Fatal(err)
			}
			if sorgente != urlTest || prossimo != token || pagine != n || finito != fine {
				t.Fatal(sorgente, prossimo, pagine, finito)
			}
			letti = append(letti, id)
		}
		if err := rows.Err(); err != nil || !slices.Equal(letti, ids) {
			t.Fatal(letti, err)
		}
	}
	t.Chdir(t.TempDir())
	if err := os.Mkdir("archivio", 0700); err != nil {
		t.Fatal(err)
	}
	if err := salvaSnapshot(ctx, db, "archivio/prima-v2.db"); err != nil {
		t.Fatal(err)
	}
	execSQL(t, db, `BEGIN;
		INSERT INTO import_ids(job,id) SELECT job,'D' FROM import_stato;
		UPDATE import_stato SET pagine=2,token='p-live';
		COMMIT;`)
	backup := apri(t, "file:archivio/prima-v2.db?mode=ro")
	if err := backup.PingContext(ctx); err != nil {
		t.Fatal(err)
	}
	if _, err := backup.Exec("UPDATE import_stato SET pagine=9"); err == nil {
		t.Fatal("backup aperto in scrittura")
	}
	if err := salvaSnapshot(ctx, backup, "archivio/prova-v2.db"); err != nil {
		t.Fatal(err)
	}
	prova := apri(t, "file:archivio/prova-v2.db?mode=rw")
	controlla(prova, 1, []string{"A", "B"}, "p2", 1, false)
	richieste := 0
	client := &http.Client{Transport: reteTest(func(r *http.Request) (*http.Response, error) {
		richieste++
		if r.URL.Query().Get("page_token") != "p2" || r.URL.Query().Get("tema") != "go" {
			t.Fatal("richiesta inattesa", r.URL)
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(`{"ids":["C"]}`))}, nil
	})}
	for range 2 {
		if err := avviaImport(ctx, prova, client, urlTest); err != nil {
			t.Fatal(err)
		}
	}
	if richieste != 1 {
		t.Fatal("numero di richieste:", richieste)
	}
	controlla(prova, 2, []string{"A", "B", "C"}, "", 2, true)
	controlla(backup, 1, []string{"A", "B"}, "p2", 1, false)
	controlla(db, 1, []string{"A", "B", "D"}, "p-live", 2, false)
}

func TestBackupNonRiusaFile(t *testing.T) {
	db, _ := catalogo(t)
	dest := filepath.Join(t.TempDir(), "copia d'import.db")
	ctx, annulla := context.WithCancel(t.Context())
	annulla()
	if err := salvaSnapshot(ctx, db, dest); !errors.Is(err, context.Canceled) {
		t.Fatal(err)
	}
	if err := salvaSnapshot(t.Context(), db, dest); !errors.Is(err, os.ErrExist) {
		t.Fatal("la destinazione parziale doveva essere rifiutata", err)
	}
	if err := salvaSnapshot(t.Context(), db, dest+".nuova"); err != nil {
		t.Fatal(err)
	}
	if err := salvaSnapshot(t.Context(), db, dest+".nuova"); !errors.Is(err, os.ErrExist) {
		t.Fatal("la copia completa doveva essere protetta", err)
	}
}
