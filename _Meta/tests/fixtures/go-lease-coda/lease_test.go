package main

import (
	"database/sql"
	"database/sql/driver"
	_ "embed"
	"errors"
	"fmt"
	"sync/atomic"
	"testing"

	"modernc.org/sqlite"
)

//go:embed schema.sql
var schema string

//go:embed 002_coda.sql
var schemaV2 string

var sequenza atomic.Int64

func orologio(t *testing.T) (string, *atomic.Int64) {
	t.Helper()
	ora := new(atomic.Int64)
	ora.Store(100)
	d := &sqlite.Driver{}
	err := d.RegisterScalarFunction("unixepoch", 0, func(*sqlite.FunctionContext, []driver.Value) (driver.Value, error) {
		return ora.Load(), nil
	})
	if err != nil {
		t.Fatal(err)
	}
	nome := fmt.Sprintf("lease-clock-%d", sequenza.Add(1))
	sql.Register(nome, d)
	return nome, ora
}

func execSQL(t *testing.T, db *sql.DB, s string) {
	t.Helper()
	if _, err := db.ExecContext(t.Context(), s); err != nil {
		t.Fatal(err)
	}
}

func numero(t *testing.T, db *sql.DB, s string) int64 {
	t.Helper()
	var n int64
	if err := db.QueryRowContext(t.Context(), s).Scan(&n); err != nil {
		t.Fatal(err)
	}
	return n
}

func catalogo(t *testing.T, nome string) (*sql.DB, *sql.DB) {
	t.Helper()
	t.Chdir(t.TempDir())
	apri := func() *sql.DB {
		db, err := sql.Open(nome, "file:catalogo.db?_pragma=busy_timeout(1000)")
		if err != nil {
			t.Fatal(err)
		}
		db.SetMaxOpenConns(1)
		t.Cleanup(func() { db.Close() })
		return db
	}
	a, b := apri(), apri()
	var modo string
	if err := a.QueryRow("PRAGMA journal_mode=WAL").Scan(&modo); err != nil || modo != "wal" {
		t.Fatal(modo, err)
	}
	for _, s := range []string{schema, schemaV2, "PRAGMA user_version=2",
		`INSERT INTO import_stato(job,sorgente,priorita,finito,token,pagine) VALUES
		('alfa','demo',8,0,'p1',1),('finito','demo',99,1,'',5)`,
		"INSERT INTO import_ids(job,id) VALUES ('alfa','prima')"} {
		execSQL(t, a, s)
	}
	if err := migraPrese(t.Context(), a); err != nil {
		t.Fatal(err)
	}
	return a, b
}

func prepara(t *testing.T) (*sql.DB, *sql.DB, *atomic.Int64, Incarico) {
	t.Helper()
	nome, ora := orologio(t)
	a, b := catalogo(t, nome)
	if err := migraLease(t.Context(), a); err != nil {
		t.Fatal(err)
	}
	v, err := prendiJob(t.Context(), a, "A")
	if err != nil || v.Token != "p1" || numero(t, b, "SELECT scade_il FROM import_stato WHERE job='alfa'") != 130 {
		t.Fatal(v, err)
	}
	return a, b, ora, v
}

func TestSubentro(t *testing.T) {
	a, b, ora, vecchio := prepara(t)
	ctx := t.Context()
	ora.Store(110)
	if err := confermaPagina(ctx, a, vecchio, []string{"seconda"}, "p2"); err != nil {
		t.Fatal(err)
	}
	vecchio.Token, vecchio.Pagine = "p2", 2
	ora.Store(129)
	if _, err := prendiJob(ctx, b, "B"); !errors.Is(err, sql.ErrNoRows) {
		t.Fatal("recupero anticipato", err)
	}
	ora.Store(130)
	scaduto := func() {
		t.Helper()
		if err := rinnovaLease(ctx, a, vecchio); !errors.Is(err, errIncaricoObsoleto) {
			t.Fatal("rinnovo tardivo", err)
		}
		if err := confermaPagina(ctx, a, vecchio, []string{"tardiva"}, ""); !errors.Is(err, errIncaricoObsoleto) {
			t.Fatal("conferma tardiva", err)
		}
	}
	scaduto()
	if _, err := prendiJob(ctx, a, "A"); !errors.Is(err, sql.ErrNoRows) {
		t.Fatal("riuso dello stesso ID scaduto", err)
	}
	type esito struct {
		v   Incarico
		err error
	}
	via, esiti := make(chan struct{}), make(chan esito, 2)
	for id, db := range map[string]*sql.DB{"B": a, "C": b} {
		go func() {
			<-via
			v, err := prendiJob(ctx, db, id)
			esiti <- esito{v, err}
		}()
	}
	close(via)
	vinti, vuoti := 0, 0
	var nuovo Incarico
	for range 2 {
		r := <-esiti
		switch {
		case errors.Is(r.err, sql.ErrNoRows):
			vuoti++
		case r.err == nil:
			nuovo = r.v
			vinti++
		default:
			t.Fatal(r.err)
		}
	}
	if vinti != 1 || vuoti != 1 || (nuovo.Presa != "B" && nuovo.Presa != "C") ||
		nuovo.Job != "alfa" || nuovo.Token != "p2" || nuovo.Pagine != 2 ||
		numero(t, a, "SELECT scade_il FROM import_stato WHERE job='alfa'") != 160 {
		t.Fatal(vinti, vuoti, nuovo)
	}
	ora.Store(131)
	scaduto()
	if err := confermaPagina(ctx, b, nuovo, []string{"ultima"}, ""); err != nil {
		t.Fatal(err)
	}
	if numero(t, a, "SELECT count(*) FROM import_stato WHERE job='alfa' AND finito=1 AND presa IS NULL AND scade_il IS NULL AND pagine=3 AND token=''") != 1 ||
		numero(t, a, "SELECT count(*) FROM import_ids WHERE job='alfa' AND id IN ('prima','seconda','ultima')") != 3 ||
		numero(t, a, "SELECT count(*) FROM import_ids WHERE id='tardiva'") != 0 {
		t.Fatal("stato finale inatteso")
	}
}

func TestRinnovo(t *testing.T) {
	a, b, ora, v := prepara(t)
	ora.Store(120)
	if err := rinnovaLease(t.Context(), a, v); err != nil ||
		numero(t, b, "SELECT scade_il FROM import_stato WHERE job='alfa'") != 150 {
		t.Fatal(err)
	}
	for _, tick := range []int64{130, 149} {
		ora.Store(tick)
		if _, err := prendiJob(t.Context(), b, "B"); !errors.Is(err, sql.ErrNoRows) {
			t.Fatal(tick, err)
		}
	}
	ora.Store(150)
	if nuovo, err := prendiJob(t.Context(), b, "B"); err != nil || nuovo.Token != "p1" || nuovo.Pagine != 1 {
		t.Fatal(nuovo, err)
	}
}

func TestMigrazioneEOrologioNativo(t *testing.T) {
	a, b := catalogo(t, "sqlite")
	execSQL(t, a, "UPDATE import_stato SET presa='attiva-v3' WHERE job='alfa'")
	if err := migraLease(t.Context(), a); err == nil || numero(t, b, "PRAGMA user_version") != 3 ||
		numero(t, b, "SELECT count(*) FROM pragma_table_info('import_stato') WHERE name='scade_il'") != 0 ||
		numero(t, b, "SELECT count(*) FROM import_stato WHERE presa='attiva-v3'") != 1 {
		t.Fatal("presa v3 non preservata", err)
	}
	execSQL(t, a, "UPDATE import_stato SET presa=NULL WHERE presa='attiva-v3'")
	for range 2 {
		if err := migraLease(t.Context(), a); err != nil {
			t.Fatal(err)
		}
	}
	if numero(t, b, "PRAGMA user_version") != 4 {
		t.Fatal("versione non aggiornata")
	}
	if _, err := a.Exec("UPDATE import_stato SET presa='senza-scadenza' WHERE job='alfa'"); err == nil {
		t.Fatal("accettata presa senza scadenza")
	}
	prima := numero(t, b, "SELECT unixepoch()")
	v, err := prendiJob(t.Context(), a, "reale")
	if err != nil || v.Job != "alfa" {
		t.Fatal(v, err)
	}
	fino := numero(t, b, "SELECT scade_il FROM import_stato WHERE job='alfa'")
	if fino < prima+30 || fino > numero(t, b, "SELECT unixepoch()")+30 {
		t.Fatal("scadenza nativa inattesa", fino)
	}
}
