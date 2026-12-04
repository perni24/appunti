package main

import (
	"database/sql"
	_ "embed"
	"errors"
	"slices"
	"testing"

	"modernc.org/sqlite"
	sqlite3 "modernc.org/sqlite/lib"
)

//go:embed schema.sql
var schema string

//go:embed 002_coda.sql
var coda string

//go:embed verifica.sql
var verifica string

func execSQL(t *testing.T, db *sql.DB, s string) {
	t.Helper()
	if _, err := db.ExecContext(t.Context(), s); err != nil {
		t.Fatal(err)
	}
}

func intero(t *testing.T, db *sql.DB, s string) int {
	t.Helper()
	var n int
	if err := db.QueryRowContext(t.Context(), s).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

func v2(t *testing.T, journal string) (*sql.DB, *sql.DB) {
	t.Helper()
	t.Chdir(t.TempDir())
	apri := func() *sql.DB {
		db, err := sql.Open("sqlite", "file:catalogo.db?_pragma=busy_timeout(500)")
		if err != nil {
			t.Fatal(err)
		}
		db.SetMaxOpenConns(1)
		t.Cleanup(func() { db.Close() })
		return db
	}
	a, b := apri(), apri()
	var modo string
	if err := a.QueryRow("PRAGMA journal_mode=" + journal).Scan(&modo); err != nil || modo != journal {
		t.Fatal(modo, err)
	}
	for _, s := range []string{schema, coda, "PRAGMA user_version=2",
		`INSERT INTO import_stato(job,sorgente,priorita,finito,token,pagine) VALUES
		('chiuso','demo',99,1,'',5),('alfa','demo',8,0,'p2',1)`,
		"INSERT INTO import_ids(job,id) VALUES ('alfa','A')"} {
		execSQL(t, a, s)
	}
	return a, b
}

func migra(t *testing.T, db *sql.DB) {
	t.Helper()
	if err := migraPrese(t.Context(), db); err != nil {
		t.Fatal(err)
	}
}

func TestGara(t *testing.T) {
	for _, due := range []bool{false, true} {
		t.Run(map[bool]string{false: "uno", true: "due"}[due], func(t *testing.T) {
			a, b := v2(t, "wal")
			migra(t, a)
			if due {
				execSQL(t, a, "INSERT INTO import_stato(job,sorgente,priorita) VALUES ('beta','demo',8)")
			}
			type esito struct {
				a   Incarico
				err error
			}
			pronti, via, esiti := make(chan struct{}, 2), make(chan struct{}), make(chan esito, 2)
			for i, db := range []*sql.DB{a, b} {
				go func() {
					pronti <- struct{}{}
					<-via
					v, err := prendiJob(t.Context(), db, []string{"worker-A", "worker-B"}[i])
					esiti <- esito{v, err}
				}()
			}
			<-pronti
			<-pronti
			close(via)
			var nomi []string
			for range 2 {
				r := <-esiti
				if errors.Is(r.err, sql.ErrNoRows) && r.a == (Incarico{}) {
					continue
				}
				if r.err != nil {
					t.Fatal(r.err)
				}
				var v Incarico
				v.Presa = r.a.Presa
				if err := a.QueryRow(verifica, v.Presa).Scan(&v.Job, &v.Sorgente, &v.Token, &v.Pagine); err != nil || v != r.a {
					t.Fatal(v, r, err)
				}
				nomi = append(nomi, r.a.Job)
			}
			slices.Sort(nomi)
			want := []string{"alfa"}
			if due {
				want = append(want, "beta")
			}
			if !slices.Equal(nomi, want) {
				t.Fatal(nomi, want)
			}
		})
	}
}

func TestProprietaECheckpoint(t *testing.T) {
	db, altro := v2(t, "wal")
	execSQL(t, db, "INSERT INTO import_stato(job,sorgente,priorita) VALUES ('beta','demo',8)")
	migra(t, db)
	migra(t, db)
	ctx := t.Context()
	a, err := prendiJob(ctx, db, "A")
	if err != nil || a != (Incarico{"alfa", "demo", "A", "p2", 1}) {
		t.Fatal(a, err)
	}
	if _, err := prendiJob(ctx, altro, "A"); err == nil || errors.Is(err, sql.ErrNoRows) {
		t.Fatal("ID attivo riutilizzato", err)
	}
	b, err := prendiJob(ctx, altro, "B")
	if err != nil || b.Job != "beta" {
		t.Fatal(b, err)
	}
	falso := a
	falso.Presa = b.Presa
	if err := confermaPagina(ctx, altro, falso, []string{"intruso"}, ""); !errors.Is(err, errIncaricoObsoleto) {
		t.Fatal(err)
	}
	if err := confermaPagina(ctx, db, a, []string{"B", "B"}, "p3"); err != nil {
		t.Fatal(err)
	}
	if err := confermaPagina(ctx, db, a, []string{"vecchio"}, ""); !errors.Is(err, errIncaricoObsoleto) {
		t.Fatal(err)
	}
	a.Pagine++
	a.Token = "p3"
	if err := confermaPagina(ctx, db, a, []string{"parziale", ""}, ""); err == nil {
		t.Fatal("atteso vincolo ID non vuoto")
	}
	if intero(t, altro, "SELECT count(*) FROM import_stato WHERE job='alfa' AND presa='A' AND token='p3' AND pagine=2 AND finito=0") != 1 ||
		intero(t, altro, "SELECT count(*) FROM import_ids WHERE id NOT IN ('A','B')") != 0 {
		t.Fatal("rollback incompleto")
	}
	if err := confermaPagina(ctx, db, a, []string{"C"}, ""); err != nil {
		t.Fatal(err)
	}
	if intero(t, altro, "SELECT count(*) FROM import_stato WHERE job='alfa' AND finito=1 AND presa IS NULL AND token='' AND pagine=3") != 1 ||
		intero(t, altro, "SELECT count(*) FROM import_ids WHERE job='alfa'") != 3 {
		t.Fatal("ultima pagina non confermata")
	}
	if err := confermaPagina(ctx, db, a, nil, ""); !errors.Is(err, errIncaricoObsoleto) {
		t.Fatal("doppia conferma", err)
	}
	if _, err := prendiJob(ctx, db, "C"); !errors.Is(err, sql.ErrNoRows) {
		t.Fatal(err)
	}
}

func TestCommitBloccato(t *testing.T) {
	a, b := v2(t, "delete")
	migra(t, a)
	lettore, err := a.BeginTx(t.Context(), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer lettore.Rollback()
	var n int
	if err := lettore.QueryRow("SELECT count(*) FROM import_stato").Scan(&n); err != nil {
		t.Fatal(err)
	}
	execSQL(t, b, "PRAGMA busy_timeout=0")
	v, err := prendiJob(t.Context(), b, "bloccato")
	var e *sqlite.Error
	if v != (Incarico{}) || !errors.As(err, &e) || e.Code()&0xff != sqlite3.SQLITE_BUSY {
		t.Fatal(v, err)
	}
	if err := lettore.Rollback(); err != nil || intero(t, a, "SELECT count(*) FROM import_stato WHERE presa IS NOT NULL") != 0 {
		t.Fatal("presa non confermata rimasta attiva", err)
	}
}

func TestMigrazioneAtomica(t *testing.T) {
	db, _ := v2(t, "wal")
	execSQL(t, db, "CREATE INDEX import_presa_attiva ON import_ids(id)")
	if err := migraPrese(t.Context(), db); err == nil || intero(t, db, "PRAGMA user_version") != 2 ||
		intero(t, db, "SELECT count(*) FROM pragma_table_info('import_stato') WHERE name='presa'") != 0 {
		t.Fatal("DDL parziale", err)
	}
	execSQL(t, db, "PRAGMA user_version=4")
	if err := migraPrese(t.Context(), db); err == nil || intero(t, db, "PRAGMA user_version") != 4 {
		t.Fatal("versione futura accettata", err)
	}
}
