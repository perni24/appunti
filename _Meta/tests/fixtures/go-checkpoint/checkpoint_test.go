package main

import (
	"context"
	"database/sql"
	"database/sql/driver"
	"errors"
	"io"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"slices"
	"strings"
	"testing"
	"time"

	"modernc.org/sqlite"
)

const endpoint = "https://example.test/libri?tema=go"
const job = "catalogo-pubblico/go/v1"

type fonte func(*http.Request) (*http.Response, error)

func (f fonte) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func pagina(json string) *http.Response {
	return &http.Response{StatusCode: 200, Body: io.NopCloser(strings.NewReader(json))}
}

func apri(t *testing.T, path string) *sql.DB {
	t.Helper()
	db, err := sql.Open("sqlite", path)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	schema, err := os.ReadFile("schema.sql")
	if err != nil {
		t.Fatal(err)
	}
	esegui(t, db, string(schema))
	return db
}

func esegui(t *testing.T, db *sql.DB, stmt string) {
	t.Helper()
	if _, err := db.Exec(stmt); err != nil {
		t.Fatal(err)
	}
}

func verifica(t *testing.T, db *sql.DB, ids, token string, n int, ultimo bool) {
	t.Helper()
	stmt, err := os.ReadFile("controllo.sql")
	if err != nil {
		t.Fatal(err)
	}
	var ottenuti, prossimo string
	var pagine int
	var fine bool
	if err := db.QueryRow(string(stmt)).Scan(&prossimo, &pagine, &fine); err != nil {
		t.Fatal(err)
	}
	if err := db.QueryRow(`SELECT coalesce(group_concat(id,''),'')
		FROM (SELECT id FROM import_ids WHERE job=? ORDER BY id)`, job).Scan(&ottenuti); err != nil {
		t.Fatal(err)
	}
	if ottenuti != ids || prossimo != token || pagine != n || fine != ultimo {
		t.Fatalf("ID=%q token=%q pagine=%d finito=%t", ottenuti, prossimo, pagine, fine)
	}
}

func TestRipresa(t *testing.T) {
	ctx := context.Background()
	path := filepath.Join(t.TempDir(), "catalogo.db")
	db := apri(t, path)
	var richiesti []string
	dati := map[string]string{
		"":   `{"ids":["A","B"],"next_page_token":"p2"}`,
		"p2": `{"ids":["B","C"],"next_page_token":"p3"}`,
		"p3": `{"ids":[],"next_page_token":"p4"}`,
		"p4": `{"ids":["D"]}`,
	}
	client := &http.Client{Transport: fonte(func(r *http.Request) (*http.Response, error) {
		q := r.URL.Query()
		token := q.Get("page_token")
		d, ok := dati[token]
		if !ok || q.Get("tema") != "go" || q.Has("page_token") != (token != "") {
			t.Fatalf("GET inattesa: %s", r.URL)
		}
		richiesti = append(richiesti, token)
		return pagina(d), nil
	})}
	passo := func() (bool, error) { return importaPasso(ctx, db, client, job, endpoint, 100) }
	riapri := func() {
		if err := db.Close(); err != nil {
			t.Fatal(err)
		}
		db = apri(t, path)
	}
	if fine, err := passo(); err != nil || fine {
		t.Fatal(fine, err)
	}
	verifica(t, db, "AB", "p2", 1, false)
	esegui(t, db, `CREATE TRIGGER guasto BEFORE UPDATE ON import_stato WHEN NEW.token='p3'
		BEGIN SELECT RAISE(ABORT,'checkpoint non scrivibile'); END`)
	if _, err := passo(); err == nil || !strings.Contains(err.Error(), "checkpoint non scrivibile") {
		t.Fatal("atteso il guasto sul checkpoint", err)
	}
	riapri()
	verifica(t, db, "AB", "p2", 1, false)
	esegui(t, db, "DROP TRIGGER guasto")
	if fine, err := passo(); err != nil || fine {
		t.Fatal(fine, err)
	}
	riapri()
	verifica(t, db, "ABC", "p3", 2, false)
	if _, err := importaPasso(ctx, db, client, job, endpoint, 2); err == nil {
		t.Fatal("tetto azzerato al riavvio")
	}
	if _, err := importaPasso(ctx, db, client, job, endpoint+"&filtro=altro", 100); err == nil {
		t.Fatal("accettato cambio sorgente")
	}
	if fine, err := passo(); err != nil || fine {
		t.Fatal(fine, err)
	}
	verifica(t, db, "ABC", "p4", 3, false)
	if err := importaCatalogo(ctx, db, client, endpoint); err != nil {
		t.Fatal(err)
	}
	riapri()
	if err := importaCatalogo(ctx, db, client, endpoint); err != nil {
		t.Fatal(err)
	}
	verifica(t, db, "ABCD", "", 4, true)
	if !slices.Equal(richiesti, []string{"", "p2", "p2", "p3", "p4"}) {
		t.Fatal(richiesti)
	}
}

func TestRispostaObsoleta(t *testing.T) {
	ctx := context.Background()
	db := apri(t, filepath.Join(t.TempDir(), "stato.db"))
	primo := &http.Client{Transport: fonte(func(*http.Request) (*http.Response, error) {
		return pagina(`{"ids":["V"],"next_page_token":"t2"}`), nil
	})}
	lento := &http.Client{Transport: fonte(func(*http.Request) (*http.Response, error) {
		if _, err := importaPasso(ctx, db, primo, job, endpoint, 3); err != nil {
			t.Fatal(err)
		}
		return pagina(`{"ids":["S"],"next_page_token":"vecchio"}`), nil
	})}
	if _, err := importaPasso(ctx, db, lento, job, endpoint, 3); err == nil || !strings.Contains(err.Error(), "checkpoint cambiato") {
		t.Fatal("atteso conflitto sul checkpoint", err)
	}
	verifica(t, db, "V", "t2", 1, false)
}

func TestStopPrimaDelCommit(t *testing.T) {
	const marcatore = "APPUNTI_SOTTOPROCESSO_CHECKPOINT"
	const codice = 23
	client := &http.Client{Transport: fonte(func(*http.Request) (*http.Response, error) {
		return pagina(`{"ids":["A"]}`), nil
	})}
	if os.Getenv(marcatore) == "1" {
		sqlite.MustRegisterScalarFunction("interrompi_test", 0, func(*sqlite.FunctionContext, []driver.Value) (driver.Value, error) {
			os.Exit(codice)
			return nil, nil
		})
		db, err := sql.Open("sqlite", "catalogo.db")
		if err != nil {
			t.Fatal(err)
		}
		db.SetMaxOpenConns(1)
		esegui(t, db, `CREATE TEMP TRIGGER stop_test BEFORE UPDATE ON import_stato
			BEGIN SELECT interrompi_test(); END`)
		_, err = importaPasso(context.Background(), db, client, job, endpoint, 1)
		t.Fatal("il processo avrebbe dovuto terminare dentro la transazione", err)
	}

	dir := t.TempDir()
	path := filepath.Join(dir, "catalogo.db")
	if err := apri(t, path).Close(); err != nil {
		t.Fatal(err)
	}
	bin, err := os.Executable()
	if err != nil {
		t.Fatal(err)
	}
	ctx, stop := context.WithTimeout(context.Background(), 10*time.Second)
	defer stop()
	cmd := exec.CommandContext(ctx, bin, "-test.run=^TestStopPrimaDelCommit$")
	cmd.Dir = dir
	cmd.Env = append(os.Environ(), marcatore+"=1")
	output, err := cmd.CombinedOutput()
	var uscita *exec.ExitError
	if !errors.As(err, &uscita) || uscita.ExitCode() != codice {
		t.Fatalf("uscita inattesa: %v, %s", err, output)
	}
	db := apri(t, path)
	verifica(t, db, "", "", 0, false)
	if finito, err := importaPasso(ctx, db, client, job, endpoint, 1); err != nil || !finito {
		t.Fatal(finito, err)
	}
	verifica(t, db, "A", "", 1, true)
}
