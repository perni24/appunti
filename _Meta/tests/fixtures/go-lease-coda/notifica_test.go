package main

import (
	"database/sql"
	_ "embed"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

//go:embed notifiche.sql
var schemaCasella string

type trasportoFunc func(*http.Request) (*http.Response, error)

func (f trasportoFunc) RoundTrip(r *http.Request) (*http.Response, error) { return f(r) }

func apriCasella(t *testing.T, nuova bool) (*sql.DB, *httptest.Server) {
	t.Helper()
	db, err := sql.Open("sqlite", "file:casella.db?_pragma=busy_timeout(3000)")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	if nuova {
		execSQL(t, db, schemaCasella)
	}
	s := httptest.NewServer(casella(db))
	t.Cleanup(s.Close)
	return db, s
}

func TestNotificaPersaESubentro(t *testing.T) {
	a, b, ora, vecchio := prepara(t)
	ctx := t.Context()
	db, s := apriCasella(t, true)
	persa := errors.New("risposta non consegnata al worker")
	client := &http.Client{Transport: trasportoFunc(func(r *http.Request) (*http.Response, error) {
		resp, err := s.Client().Transport.RoundTrip(r)
		if err != nil {
			return nil, err
		}
		resp.Body.Close()
		if resp.StatusCode != http.StatusCreated {
			t.Errorf("atteso 201 prima della perdita, ricevuto %d", resp.StatusCode)
		}
		return nil, persa
	})}
	const run, testo = "run-42", "Pagina acquisita"
	if err := notifica(ctx, client, s.URL, run, vecchio.Pagine, testo); !errors.Is(err, persa) {
		t.Fatal(err)
	}
	s.Close()
	if err := db.Close(); err != nil {
		t.Fatal(err)
	}
	db, s = apriCasella(t, false)
	if numero(t, db, "SELECT count(*) FROM notifiche") != 1 {
		t.Fatal("deposito perso dopo la riapertura")
	}
	ora.Store(130)
	nuovo, err := prendiJob(ctx, b, "B")
	if err != nil || nuovo.Pagine != vecchio.Pagine || nuovo.Token != vecchio.Token {
		t.Fatal(nuovo, err)
	}
	if err := notifica(ctx, s.Client(), s.URL, run, nuovo.Pagine, testo); err != nil {
		t.Fatal(err)
	}
	if err := notifica(ctx, s.Client(), s.URL, run, nuovo.Pagine, "Testo cambiato"); !errors.Is(err, errNotificaDiversa) {
		t.Fatal("conflitto non riconosciuto", err)
	}
	if err := confermaPagina(ctx, a, vecchio, []string{"tardiva"}, ""); !errors.Is(err, errIncaricoObsoleto) {
		t.Fatal(err)
	}
	if err := confermaPagina(ctx, b, nuovo, []string{"ultima"}, ""); err != nil {
		t.Fatal(err)
	}
	var originale string
	if err := db.QueryRow("SELECT testo FROM notifiche WHERE esecuzione=? AND pagina=?", run, nuovo.Pagine).Scan(&originale); err != nil || originale != testo {
		t.Fatal(originale, err)
	}
	if numero(t, db, "SELECT count(*) FROM notifiche") != 1 || numero(t, b, "SELECT pagine FROM import_stato WHERE job='alfa' AND finito=1") != vecchio.Pagine+1 {
		t.Fatal("notifica duplicata o checkpoint errato")
	}
}

func TestNotificaConcorrente(t *testing.T) {
	t.Chdir(t.TempDir())
	db, s := apriCasella(t, true)
	client := s.Client()
	put := func(path, testo string) int {
		req, err := http.NewRequest(http.MethodPut, s.URL+path, strings.NewReader(testo))
		if err != nil {
			t.Error(err)
			return 0
		}
		resp, err := client.Do(req)
		if err != nil {
			t.Error(err)
			return 0
		}
		resp.Body.Close()
		return resp.StatusCode
	}
	start, risultati := make(chan struct{}), make(chan int, 2)
	for range 2 {
		go func() { <-start; risultati <- put("/notifiche/run-42/0", "uguale") }()
	}
	close(start)
	stati := map[int]int{}
	for range 2 {
		stati[<-risultati]++
	}
	if stati[201] != 1 || stati[204] != 1 {
		t.Fatal(stati)
	}
	for _, c := range []struct {
		path, testo string
		stato       int
	}{
		{"/notifiche/run-42/0", "diverso", 409},
		{"/notifiche/run-42/1", "uguale", 201},
		{"/notifiche/run-43/0", "uguale", 201},
		{"/notifiche/run-42/01", "uguale", 400},
		{"/notifiche/run-42/2", "", 400},
		{"/notifiche/run-42/2", strings.Repeat("x", 4097), 413},
	} {
		if code := put(c.path, c.testo); code != c.stato {
			t.Fatalf("%s: %d invece di %d", c.path, code, c.stato)
		}
	}
	if numero(t, db, "SELECT count(*) FROM notifiche") != 3 {
		t.Fatal("conteggio errato")
	}
}
