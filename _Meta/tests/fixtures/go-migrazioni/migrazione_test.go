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

	_ "modernc.org/sqlite"
)

const jobTest = "catalogo-pubblico/go/v1"
const urlTest = "https://example.test/libri?tema=go"

type reteTest func(*http.Request) (*http.Response, error)

func (r reteTest) RoundTrip(req *http.Request) (*http.Response, error) { return r(req) }

func script(t *testing.T, nome string) string {
	t.Helper()
	b, err := os.ReadFile(nome)
	if err != nil {
		t.Fatal(err)
	}
	return string(b)
}

func apri(t *testing.T, path string) *sql.DB {
	t.Helper()
	db, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	return db
}

func execSQL(t *testing.T, db *sql.DB, stmt string, args ...any) {
	t.Helper()
	if _, err := db.Exec(stmt, args...); err != nil {
		t.Fatal(err)
	}
}

func intero(t *testing.T, db *sql.DB, stmt string) int {
	t.Helper()
	var n int
	if err := db.QueryRow(stmt).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

func catalogo(t *testing.T) (*sql.DB, string) {
	t.Helper()
	path := filepath.Join(t.TempDir(), "catalogo.db")
	db := apri(t, path)
	popolaCatalogo(t, db)
	return db, path
}

func popolaCatalogo(t *testing.T, db *sql.DB) {
	t.Helper()
	execSQL(t, db, script(t, "schema_v1.sql"))
	execSQL(t, db, `INSERT INTO import_stato(job,sorgente,token,pagine) VALUES (?,?,'p2',1)`, jobTest, urlTest)
	execSQL(t, db, `INSERT INTO import_ids(job,id) VALUES (?,'A'),(?,'B')`, jobTest, jobTest)
}

func verifica(t *testing.T, db *sql.DB, v int, ids, token string, n int, fine bool) {
	t.Helper()
	if versione := intero(t, db, script(t, "versione.sql")); versione != v {
		t.Fatalf("versione=%d attesa=%d", versione, v)
	}
	var ottenuti, prossimo string
	var pagine int
	var finito bool
	if err := db.QueryRow(`SELECT group_concat(id,'') FROM (SELECT id FROM import_ids WHERE job=? ORDER BY id)`, jobTest).Scan(&ottenuti); err != nil {
		t.Fatal(err)
	}
	if err := db.QueryRow("SELECT token,pagine,finito FROM import_stato WHERE job=?", jobTest).Scan(&prossimo, &pagine, &finito); err != nil {
		t.Fatal(err)
	}
	if ottenuti != ids || prossimo != token || pagine != n || finito != fine {
		t.Fatalf("id=%q token=%q pagine=%d finito=%t", ottenuti, prossimo, pagine, finito)
	}
}

func TestMigraERiprendi(t *testing.T) {
	ctx := context.Background()
	db, path := catalogo(t)
	rows, err := db.Query(script(t, "ispeziona.sql"))
	if err != nil {
		t.Fatal(err)
	}
	var tabelle []string
	for rows.Next() {
		var tipo, nome, ddl string
		if err := rows.Scan(&tipo, &nome, &ddl); err != nil || tipo != "table" || ddl == "" {
			t.Fatal(err, tipo, nome, ddl)
		}
		tabelle = append(tabelle, nome)
	}
	if err := rows.Err(); err != nil || !slices.Equal(tabelle, []string{"import_ids", "import_stato"}) {
		t.Fatal(err, tabelle)
	}
	rows.Close()
	execSQL(t, db, script(t, "adotta.sql"))
	if err := migraCatalogo(ctx, db); err != nil {
		t.Fatal(err)
	}
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	db = apri(t, path)
	verifica(t, db, 2, "AB", "p2", 1, false)
	if intero(t, db, "SELECT priorita FROM import_stato") != 0 ||
		intero(t, db, "SELECT count(*) FROM pragma_index_list('import_stato') WHERE name='import_in_coda' AND partial=1") != 1 {
		t.Fatal("priorità o indice parziale mancanti")
	}
	execSQL(t, db, "UPDATE import_stato SET priorita=4 WHERE job=?", jobTest)
	execSQL(t, db, "INSERT INTO import_stato(job,sorgente,finito) VALUES ('finito','demo',1),('ordinario','demo',0)")
	rows, err = db.Query(script(t, "coda.sql"))
	if err != nil {
		t.Fatal(err)
	}
	var lavori []string
	for rows.Next() {
		var job, token string
		var priorita, pagine int
		if err := rows.Scan(&job, &priorita, &token, &pagine); err != nil {
			t.Fatal(err)
		}
		lavori = append(lavori, job)
	}
	if err := rows.Err(); err != nil || !slices.Equal(lavori, []string{jobTest, "ordinario"}) {
		t.Fatal(err, lavori)
	}
	rows.Close()
	n := 0
	client := &http.Client{Transport: reteTest(func(r *http.Request) (*http.Response, error) {
		n++
		if r.URL.Query().Get("page_token") != "p2" || r.URL.Query().Get("tema") != "go" {
			t.Fatal(r.URL)
		}
		return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(`{"ids":["C"]}`))}, nil
	})}
	for range 2 {
		if err := avviaImport(ctx, db, client, urlTest); err != nil {
			t.Fatal(err)
		}
	}
	verifica(t, db, 2, "ABC", "", 2, true)
	if n != 1 || intero(t, db, "SELECT max(priorita) FROM import_stato") != 4 {
		t.Fatal("ripetizione inattesa del DDL o dell'import", n)
	}
}

func TestRifiutoERollback(t *testing.T) {
	ctx := context.Background()
	for _, v := range []int{0, 1, 3} {
		db, path := catalogo(t)
		switch v {
		case 1:
			execSQL(t, db, script(t, "adotta.sql"))
			execSQL(t, db, "CREATE INDEX import_in_coda ON import_ids(id)")
		case 3:
			execSQL(t, db, "PRAGMA user_version=3")
		}
		client := &http.Client{Transport: reteTest(func(*http.Request) (*http.Response, error) {
			t.Fatal("GET avviata nonostante la migrazione fallita")
			return nil, nil
		})}
		err := avviaImport(ctx, db, client, urlTest)
		if err == nil || (v == 1 && !strings.Contains(err.Error(), "import_in_coda")) {
			t.Fatal(v, err)
		}
		if err := db.Close(); err != nil {
			t.Fatal(err)
		}
		db = apri(t, path)
		verifica(t, db, v, "AB", "p2", 1, false)
		if intero(t, db, "SELECT count(*) FROM pragma_table_info('import_stato') WHERE name='priorita'") != 0 {
			t.Fatal("colonna presente dopo rifiuto o rollback", v)
		}
		if v == 1 && intero(t, db, "SELECT count(*) FROM pragma_index_list('import_ids') WHERE name='import_in_coda'") != 1 {
			t.Fatal("indice preesistente modificato")
		}
	}
}

func TestFileNonInizializzato(t *testing.T) {
	versione := script(t, "versione.sql")
	t.Chdir(t.TempDir())
	ctx := context.Background()
	db := apri(t, "file:catalogo.db?mode=rw")
	if err := db.PingContext(ctx); err == nil {
		t.Fatal("aperto un file inesistente in mode=rw")
	}
	if _, err := os.Stat("catalogo.db"); !errors.Is(err, os.ErrNotExist) {
		t.Fatal("mode=rw non deve creare il file", err)
	}
	vuoto := apri(t, "catalogo.db")
	if err := migraCatalogo(ctx, vuoto); err == nil {
		t.Fatal("migrato un file vuoto senza schema iniziale")
	}
	if intero(t, vuoto, versione) != 0 || intero(t, vuoto, "SELECT count(*) FROM sqlite_schema") != 0 {
		t.Fatal("il rifiuto non deve inizializzare il database")
	}
}
