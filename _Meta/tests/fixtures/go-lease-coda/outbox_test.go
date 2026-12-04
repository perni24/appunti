package main

import (
	"database/sql"
	_ "embed"
	"errors"
	"net/http"
	"net/http/httptest"
	"testing"
)

//go:embed pendenti.sql
var pendenti string

func TestOutboxMigrazione(t *testing.T) {
	nome, _ := orologio(t)
	a, b := catalogo(t, nome)
	ctx := t.Context()
	if err := migraOutbox(ctx, a); err == nil || numero(t, b, "PRAGMA user_version") != 3 {
		t.Fatal("la v3 non deve essere migrata direttamente", err)
	}
	if err := migraLease(ctx, a); err != nil {
		t.Fatal(err)
	}
	execSQL(t, a, "CREATE INDEX outbox_pendenti ON import_stato(job)")
	if err := migraOutbox(ctx, a); err == nil {
		t.Fatal("il nome indice già occupato deve far fallire la migrazione")
	}
	if numero(t, b, "PRAGMA user_version") != 4 ||
		numero(t, b, "SELECT count(*) FROM sqlite_schema WHERE name IN ('outbox','accoda_pagina')") != 0 {
		t.Fatal("la migrazione fallita ha lasciato uno schema parziale")
	}
	if _, err := prendiJob(ctx, b, "dopo-rollback"); err != nil {
		t.Fatal("il catalogo v4 deve restare utilizzabile", err)
	}
}

func TestOutboxRollback(t *testing.T) {
	a, b, ora, incarico := prepara(t)
	ctx := t.Context()
	if err := migraOutbox(ctx, a); err != nil {
		t.Fatal(err)
	}
	if err := migraOutbox(ctx, a); err != nil || numero(t, b, "PRAGMA user_version") != 5 {
		t.Fatal("migrazione non ripetibile", err)
	}
	intatto := func() {
		t.Helper()
		if numero(t, b, "SELECT count(*) FROM outbox") != 0 ||
			numero(t, b, "SELECT count(*) FROM import_stato WHERE job='alfa' AND pagine=1 AND token='p1' AND finito=0") != 1 ||
			numero(t, b, "SELECT count(*) FROM import_ids WHERE job='alfa'") != 1 {
			t.Fatal("scritture parziali o notifiche retroattive")
		}
	}
	intatto()
	for _, tabella := range []string{"outbox", "import_ids"} {
		execSQL(t, a, "CREATE TRIGGER stop BEFORE INSERT ON "+tabella+" BEGIN SELECT RAISE(ABORT,'errore di prova'); END;")
		if err := confermaPagina(ctx, a, incarico, []string{"nuovo"}, "p2"); err == nil {
			t.Fatal("errore non propagato", tabella)
		}
		intatto()
		execSQL(t, a, "DROP TRIGGER stop")
	}
	ora.Store(130)
	if err := confermaPagina(ctx, a, incarico, []string{"tardivo"}, "p2"); !errors.Is(err, errIncaricoObsoleto) {
		t.Fatal("lease scaduto", err)
	}
	intatto()
}

func TestOutboxRipresa(t *testing.T) {
	a, b, _, incarico := prepara(t)
	ctx := t.Context()
	if err := migraOutbox(ctx, a); err != nil {
		t.Fatal(err)
	}
	for _, prossimo := range []string{"p2", ""} {
		if err := confermaPagina(ctx, a, incarico, []string{"id-" + prossimo}, prossimo); err != nil {
			t.Fatal(err)
		}
		incarico.Token, incarico.Pagine = prossimo, incarico.Pagine+1
	}
	if err := a.Close(); err != nil {
		t.Fatal(err)
	}
	if err := b.Close(); err != nil {
		t.Fatal(err)
	}
	apri := func(nome string) *sql.DB {
		d, err := sql.Open("sqlite", nome)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { d.Close() })
		return d
	}
	local, remote := apri("catalogo.db"), apri("casella.db")
	execSQL(t, remote, schemaCasella)
	handler := casella(remote)
	var stati []int
	persa := errors.New("risposta perduta dopo il deposito")
	client := &http.Client{Transport: trasportoFunc(func(r *http.Request) (*http.Response, error) {
		defer r.Body.Close()
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		stati = append(stati, w.Code)
		if len(stati) == 1 {
			return nil, persa
		}
		return w.Result(), nil
	})}
	invia := func() (bool, error) { return consegnaUna(ctx, local, client, "https://casella.test") }
	conta := func(db *sql.DB, query string, atteso int64) {
		t.Helper()
		if n := numero(t, db, query); n != atteso {
			t.Fatalf("%s: %d != %d", query, n, atteso)
		}
	}
	const inAttesa = "SELECT count(*) FROM outbox WHERE inviata=0"
	conta(local, "SELECT pagine FROM import_stato WHERE job='alfa' AND finito=1", 3)
	conta(local, inAttesa, 2)
	var seq, pagina int64
	var run string
	if err := local.QueryRow(pendenti).Scan(&seq, &run, &pagina); err != nil || run != "alfa" || pagina != 1 {
		t.Fatal("diagnosi prima pendente", seq, run, pagina, err)
	}
	if ok, err := invia(); ok || !errors.Is(err, persa) {
		t.Fatal(ok, err)
	}
	conta(local, inAttesa, 2)
	conta(remote, "SELECT count(*) FROM notifiche", 1)
	execSQL(t, local, "CREATE TRIGGER stop BEFORE UPDATE OF inviata ON outbox BEGIN SELECT RAISE(ABORT,'conferma non salvata'); END;")
	if ok, err := invia(); ok || err == nil {
		t.Fatal("marcatura doveva fallire", ok, err)
	}
	conta(local, inAttesa, 2)
	execSQL(t, local, "DROP TRIGGER stop")
	if ok, err := invia(); !ok || err != nil {
		t.Fatal(ok, err)
	}
	conta(local, inAttesa, 1)
	if ok, err := invia(); !ok || err != nil {
		t.Fatal(ok, err)
	}
	if ok, err := invia(); ok || err != nil {
		t.Fatal("coda vuota", ok, err)
	}
	conta(local, inAttesa, 0)
	conta(remote, "SELECT count(*) FROM notifiche WHERE esecuzione='alfa' AND CAST(testo AS TEXT)=printf('Pagina %d acquisita',pagina+1)", 2)
	if len(stati) != 4 || stati[0] != 201 || stati[1] != 204 || stati[2] != 204 || stati[3] != 201 {
		t.Fatal("sequenza HTTP inattesa", stati)
	}
}

func TestOutboxConflitto(t *testing.T) {
	a, _, _, incarico := prepara(t)
	ctx := t.Context()
	if err := migraOutbox(ctx, a); err != nil {
		t.Fatal(err)
	}
	if err := confermaPagina(ctx, a, incarico, nil, ""); err != nil {
		t.Fatal(err)
	}
	client := &http.Client{Transport: trasportoFunc(func(r *http.Request) (*http.Response, error) {
		defer r.Body.Close()
		w := httptest.NewRecorder()
		w.WriteHeader(http.StatusConflict)
		return w.Result(), nil
	})}
	if ok, err := consegnaUna(ctx, a, client, "https://casella.test"); ok || !errors.Is(err, errNotificaDiversa) {
		t.Fatal(ok, err)
	}
	if numero(t, a, "SELECT count(*) FROM outbox WHERE inviata=0") != 1 {
		t.Fatal("conflitto scambiato per consegna")
	}
}
