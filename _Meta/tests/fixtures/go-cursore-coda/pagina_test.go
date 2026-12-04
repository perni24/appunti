package main

import (
	"context"
	"database/sql"
	_ "embed"
	"errors"
	"path/filepath"
	"slices"
	"testing"

	_ "modernc.org/sqlite"
)

//go:embed schema.sql
var schema string

//go:embed 002_coda.sql
var migrazione string

func esegui(t *testing.T, db *sql.DB, stmt string) {
	t.Helper()
	if _, err := db.ExecContext(t.Context(), stmt); err != nil {
		t.Fatal(err)
	}
}

func catalogo(t *testing.T) (*sql.DB, *sql.DB) {
	t.Helper()
	path := filepath.Join(t.TempDir(), "catalogo.db")
	apri := func() *sql.DB {
		db, err := sql.Open("sqlite", path)
		if err != nil {
			t.Fatal(err)
		}
		db.SetMaxOpenConns(1)
		t.Cleanup(func() { db.Close() })
		return db
	}
	a, b := apri(), apri()
	var mode string
	if err := a.QueryRow("PRAGMA journal_mode=WAL").Scan(&mode); err != nil || mode != "wal" {
		t.Fatal(mode, err)
	}
	esegui(t, a, schema)
	esegui(t, a, migrazione)
	esegui(t, a, `INSERT INTO import_stato(job, priorita, finito, sorgente, token, pagine) VALUES
		('eco',8,0,'demo','eco',8), ('chiuso',8,1,'demo','',0),
		('alfa',9,0,'demo','alfa',9), ('gamma',2,0,'demo','gamma',2),
		('delta',8,0,'demo','delta',8), ('beta',8,0,'demo','beta',8)`)
	return a, b
}

func nomi(righe []RigaCoda) []string {
	var out []string
	for _, r := range righe {
		out = append(out, r.Job)
	}
	return out
}

func TestConfini(t *testing.T) {
	db, _ := catalogo(t)
	want := []string{"alfa", "beta", "delta", "eco", "gamma"}
	for _, limite := range []int{1, 2, 5, 100} {
		var dopo *ChiaveCoda
		for i := 0; i < len(want); i += limite {
			p, err := leggiPaginaCoda(t.Context(), db, dopo, limite)
			fine := min(i+limite, len(want))
			if err != nil || !slices.Equal(nomi(p.Righe), want[i:fine]) || (p.Prossimo == nil) != (fine == len(want)) {
				t.Fatal(limite, i, p, err)
			}
			for _, r := range p.Righe {
				if r.Token != r.Job || r.Pagine != r.Priorita {
					t.Fatal(r)
				}
			}
			if p.Prossimo != nil && *p.Prossimo != p.Righe[len(p.Righe)-1].ChiaveCoda {
				t.Fatal("cursore diverso dall'ultima riga consegnata", p)
			}
			dopo = p.Prossimo
		}
	}
	for _, limite := range []int{-1, 0, 101} {
		if _, err := leggiPaginaCoda(t.Context(), db, nil, limite); err == nil {
			t.Fatal("limite non rifiutato", limite)
		}
	}
	esegui(t, db, "UPDATE import_stato SET finito=1")
	if p, err := leggiPaginaCoda(t.Context(), db, nil, 2); err != nil || len(p.Righe) != 0 || p.Prossimo != nil {
		t.Fatal(p, err)
	}
	esegui(t, db, `INSERT INTO import_stato(job,sorgente,priorita) VALUES ('D''Amico','demo',0),('Z','demo',0),('ultimo','demo',-1)`)
	p, err := leggiPaginaCoda(t.Context(), db, &ChiaveCoda{0, "D'Amico"}, 2)
	if err != nil || !slices.Equal(nomi(p.Righe), []string{"Z", "ultimo"}) || p.Prossimo != nil {
		t.Fatal(p, err)
	}
}

func TestViste(t *testing.T) {
	for _, stabile := range []bool{false, true} {
		a, b := catalogo(t)
		var letti []string
		consegna := func(righe []RigaCoda) error {
			if len(letti) == 0 {
				esegui(t, b, `UPDATE import_stato SET
					priorita=CASE job WHEN 'gamma' THEN 10 WHEN 'alfa' THEN 1 ELSE priorita END,
					finito=CASE job WHEN 'beta' THEN 1 ELSE finito END`)
			}
			letti = append(letti, nomi(righe)...)
			return nil
		}
		want := []string{"alfa", "beta", "delta", "eco", "gamma"}
		if stabile {
			if err := visitaCodaStabile(t.Context(), a, 2, consegna); err != nil {
				t.Fatal(err)
			}
		} else {
			var dopo *ChiaveCoda
			for {
				p, err := leggiPaginaCoda(t.Context(), a, dopo, 2)
				if err != nil || len(letti) > 5 {
					t.Fatal(letti, err)
				}
				consegna(p.Righe)
				if p.Prossimo == nil {
					break
				}
				dopo = p.Prossimo
			}
			want[4] = "alfa"
		}
		if !slices.Equal(letti, want) {
			t.Fatal(stabile, letti)
		}
	}
}

func TestArresto(t *testing.T) {
	db, _ := catalogo(t)
	stop := errors.New("esportazione interrotta")
	if err := visitaCodaStabile(t.Context(), db, 2, func([]RigaCoda) error { return stop }); !errors.Is(err, stop) {
		t.Fatal(err)
	}
	if p, err := leggiPaginaCoda(t.Context(), db, nil, 1); err != nil || len(p.Righe) != 1 {
		t.Fatal("connessione non riutilizzabile", err)
	}
	ctx, annulla := context.WithCancel(t.Context())
	annulla()
	if _, err := leggiPaginaCoda(ctx, db, nil, 2); !errors.Is(err, context.Canceled) {
		t.Fatal(err)
	}
}
