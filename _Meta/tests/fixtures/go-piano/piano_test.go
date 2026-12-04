package main

import (
	"bytes"
	"context"
	"database/sql"
	"embed"
	"errors"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
	"slices"
	"strings"
	"testing"
)

//go:embed *.sql
var script embed.FS

func carica(t *testing.T, nome string) string {
	t.Helper()
	b, err := script.ReadFile(nome)
	if err != nil {
		t.Fatal(err)
	}
	return strings.TrimSpace(string(b))
}

func spiegazione(t *testing.T, db *sql.DB, q string) string {
	t.Helper()
	rows, err := db.Query(q)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var piano []string
	for rows.Next() {
		var id, padre, aux int
		var s string
		if err := rows.Scan(&id, &padre, &aux, &s); err != nil {
			t.Fatal(err)
		}
		piano = append(piano, s)
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	return strings.Join(piano, "\n")
}

type job struct {
	nome     string
	priorita int
	token    string
	pagine   int
}

func risultato(t *testing.T, db *sql.DB, piano string) []job {
	t.Helper()
	q, ok := strings.CutPrefix(piano, "EXPLAIN QUERY PLAN")
	if !ok {
		t.Fatal("manca il prefisso diagnostico")
	}
	rows, err := db.Query(q)
	if err != nil {
		t.Fatal(err)
	}
	defer rows.Close()
	var jobs []job
	for rows.Next() {
		var j job
		if err := rows.Scan(&j.nome, &j.priorita, &j.token, &j.pagine); err != nil {
			t.Fatal(err)
		}
		jobs = append(jobs, j)
	}
	if err := rows.Err(); err != nil {
		t.Fatal(err)
	}
	return jobs
}

func TestCoda(t *testing.T) {
	bin, err := filepath.Abs("piano")
	if err != nil {
		t.Fatal(err)
	}
	if runtime.GOOS == "windows" {
		bin += ".exe"
	}
	t.Chdir(t.TempDir())
	ctx := t.Context()
	var out bytes.Buffer
	if err := stampaPianoCoda(ctx, &out); err == nil {
		t.Fatal("aperto un catalogo mancante")
	}
	if _, err := os.Stat("catalogo.db"); !errors.Is(err, os.ErrNotExist) {
		t.Fatal("la diagnosi non deve creare il database", err)
	}
	db, err := sql.Open("sqlite", "catalogo.db")
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	for _, s := range []string{carica(t, "schema.sql"), carica(t, "002_coda.sql"),
		`INSERT INTO import_stato(job, priorita, token, pagine, finito, sorgente) VALUES
		('beta',8,'b2',1,0,'demo'), ('gamma',2,'g4',3,0,'demo'),
		('archivio',99,'',4,1,'demo'), ('alfa',8,'a3',2,0,'demo')`,
		`WITH RECURSIVE n(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM n WHERE i<200)
		INSERT INTO import_stato(job, finito, sorgente) SELECT 'finito-'||i,1,'demo' FROM n`,
		"ANALYZE",
	} {
		if _, err := db.Exec(s); err != nil {
			t.Fatal(err)
		}
	}
	libero, controllo, soglia := carica(t, "libero.sql"), carica(t, "controllo.sql"), carica(t, "soglia.sql")
	if strings.TrimSpace(strings.TrimPrefix(libero, "EXPLAIN QUERY PLAN")) != strings.TrimSpace(codaSQL) {
		t.Fatal("la CLI e il promemoria devono spiegare la stessa SELECT della migrazione")
	}
	for _, c := range []struct {
		sql, accesso   string
		indice, ordine bool
	}{
		{libero, "SCAN", true, false}, {controllo, "SCAN", false, true}, {soglia, "SEARCH", true, false},
	} {
		p := spiegazione(t, db, c.sql)
		if !strings.Contains(p, c.accesso) || strings.Contains(p, "import_in_coda") != c.indice ||
			strings.Contains(p, "TEMP B-TREE FOR ORDER BY") != c.ordine {
			t.Fatal("piano inatteso con il driver del percorso:", p)
		}
	}
	attesi := []job{{"alfa", 8, "a3", 2}, {"beta", 8, "b2", 1}, {"gamma", 2, "g4", 3}}
	for _, q := range []string{libero, controllo} {
		if got := risultato(t, db, q); !slices.Equal(got, attesi) {
			t.Fatal(got)
		}
	}
	if got := risultato(t, db, soglia); !slices.Equal(got, attesi[:2]) {
		t.Fatal(got)
	}
	b, err := exec.CommandContext(ctx, bin).CombinedOutput()
	if err != nil || !bytes.Contains(b, []byte(spiegazione(t, db, libero))) {
		t.Fatalf("CLI: %s (%v)", b, err)
	}
	if _, err := db.Exec("UPDATE import_stato SET finito=1 WHERE job='alfa'"); err != nil {
		t.Fatal(err)
	}
	for _, q := range []string{libero, controllo} {
		if got := risultato(t, db, q); !slices.Equal(got, attesi[1:]) {
			t.Fatal("coda dopo il completamento:", got)
		}
	}
	scaduto, annulla := context.WithCancel(ctx)
	annulla()
	if err := stampaPianoCoda(scaduto, &out); !errors.Is(err, context.Canceled) {
		t.Fatal(err)
	}
}
