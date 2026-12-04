package main

import (
	"context"
	"database/sql"
	_ "embed"
	"net/http"
	"net/http/httptest"
	"testing"
	"time"
)

//go:embed prossima.sql
var prossimaSQL string

//go:embed riattiva.sql
var riattivaSQL string

type relayProva struct {
	db     *sql.DB
	client *http.Client
	ora    time.Time
}

func bancoRetry(t *testing.T, quanti int) *relayProva {
	t.Helper()
	db, _ := preparaV6(t)
	if err := migraRetry(t.Context(), db); err != nil {
		t.Fatal(err)
	}
	for i := range quanti {
		if _, err := db.Exec("INSERT INTO outbox(esecuzione,pagina,testo) VALUES ('run',?,'messaggio')", i); err != nil {
			t.Fatal(err)
		}
	}
	return &relayProva{db: db, ora: time.Unix(100, 0)}
}

func (b *relayProva) trasporto(f func(*http.Request) (*http.Response, error)) {
	b.client = &http.Client{Transport: trasportoFunc(func(r *http.Request) (*http.Response, error) {
		defer r.Body.Close()
		return f(r)
	})}
}

func (b *relayProva) passo(t *testing.T, atteso string) {
	t.Helper()
	s, err := tentaPronta(t.Context(), b.db, b.client, "https://casella.test", func() time.Time { return b.ora })
	if s != atteso || (err != nil) != (atteso == "") {
		t.Fatalf("atteso %q: %q, %v", atteso, s, err)
	}
}

func (b *relayProva) risveglio(t *testing.T, atteso int64) {
	t.Helper()
	var v sql.NullInt64
	if err := b.db.QueryRow(prossimaSQL).Scan(&v); err != nil || v.Valid != (atteso >= 0) || (v.Valid && v.Int64 != atteso) {
		t.Fatal(v, err, atteso)
	}
}

func (b *relayProva) riavvia(t *testing.T) {
	t.Helper()
	if err := b.db.Close(); err != nil {
		t.Fatal(err)
	}
	db, err := sql.Open("sqlite", "catalogo.db")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	b.db = db
}

func TestRetryOutboxRispostaPersa(t *testing.T) {
	b := bancoRetry(t, 2)
	remote, err := sql.Open("sqlite", "casella.db")
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { remote.Close() })
	execSQL(t, remote, schemaCasella)
	handler := casella(remote)
	var stati []int
	b.trasporto(func(r *http.Request) (*http.Response, error) {
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		stati = append(stati, w.Code)
		if len(stati) == 1 {
			b.ora = time.Unix(104, 900000000)
			return nil, context.DeadlineExceeded
		}
		return w.Result(), nil
	})
	b.passo(t, "rinviata")
	if numero(t, b.db, "SELECT riprova_il FROM outbox WHERE pagina=0 AND fallimenti=1") != 107 {
		t.Fatal("tempo di ricezione o arrotondamento errato")
	}
	b.riavvia(t)
	b.risveglio(t, 0)
	b.passo(t, "inviata")
	b.risveglio(t, 107)
	b.ora = time.Unix(106, 999999999)
	b.passo(t, "nessuna pronta")
	b.ora = time.Unix(107, 0)
	b.passo(t, "inviata")
	b.risveglio(t, -1)
	if len(stati) != 3 || stati[0] != 201 || stati[1] != 201 || stati[2] != 204 || numero(t, remote, "SELECT count(*) FROM notifiche") != 2 ||
		numero(t, b.db, "SELECT count(*) FROM outbox WHERE inviata=1 AND fallimenti=0 AND riprova_il=0") != 2 {
		t.Fatal(stati)
	}
}

func TestRetryOutboxPausaCondivisa(t *testing.T) {
	b := bancoRetry(t, 2)
	chiamate := 0
	b.trasporto(func(r *http.Request) (*http.Response, error) {
		chiamate++
		w := httptest.NewRecorder()
		w.Header().Set("Retry-After", "30")
		w.WriteHeader(429)
		return w.Result(), nil
	})
	execSQL(t, b.db, "CREATE TRIGGER stop BEFORE UPDATE ON pausa_casella BEGIN SELECT RAISE(ABORT,'test'); END;")
	b.passo(t, "")
	if numero(t, b.db, "SELECT sum(fallimenti) FROM outbox") != 0 {
		t.Fatal("riga aggiornata senza pausa")
	}
	execSQL(t, b.db, "DROP TRIGGER stop")
	b.passo(t, "rinviata")
	b.riavvia(t)
	b.risveglio(t, 130)
	b.ora = time.Unix(129, 999999999)
	b.passo(t, "nessuna pronta")
	if chiamate != 2 {
		t.Fatal("partita una PUT durante la pausa")
	}
	b.ora = time.Unix(130, 0)
	b.trasporto(func(r *http.Request) (*http.Response, error) {
		w := httptest.NewRecorder()
		w.WriteHeader(204)
		return w.Result(), nil
	})
	b.passo(t, "inviata")
	b.passo(t, "inviata")
	b.risveglio(t, -1)
}

func TestRetryOutboxBudget(t *testing.T) {
	b := bancoRetry(t, 1)
	b.trasporto(func(r *http.Request) (*http.Response, error) {
		w := httptest.NewRecorder()
		w.WriteHeader(504)
		return w.Result(), nil
	})
	for i, sec := range []int64{100, 102, 106} {
		b.ora = time.Unix(sec, 0)
		stato := "rinviata"
		if i == 2 {
			stato = "sospesa"
		}
		b.passo(t, stato)
	}
	b.risveglio(t, -1)
	b.ora = time.Unix(120, 0)
	b.passo(t, "nessuna pronta")
	if numero(t, b.db, "SELECT riprova_il FROM outbox WHERE motivo IS NULL AND inviata=0 AND fallimenti=3") != 114 {
		t.Fatal("scadenza della sospensione")
	}
	reset := func(ora, scadenza, atteso int64) {
		t.Helper()
		res, err := b.db.Exec(riattivaSQL, sql.Named("run", "run"), sql.Named("pagina", 0), sql.Named("scadenza", scadenza), sql.Named("ora", ora))
		if err != nil {
			t.Fatal(err)
		}
		if n, err := res.RowsAffected(); err != nil || n != atteso {
			t.Fatal(n, err)
		}
	}
	reset(113, 114, 0)
	reset(114, 113, 0)
	execSQL(t, b.db, "UPDATE pausa_casella SET fino=120")
	reset(114, 114, 0)
	reset(120, 114, 1)
	reset(120, 114, 0)
	b.risveglio(t, 120)
}

func TestRetryOutboxClassificazione(t *testing.T) {
	ora := time.Unix(100, 0).UTC()
	for _, c := range []struct {
		code    int
		valori  []string
		sec     int64
		globale bool
	}{
		{503, nil, 102, true}, {429, []string{"0"}, 102, true},
		{503, []string{time.Unix(145, 0).UTC().Format(http.TimeFormat)}, 145, true},
		{502, nil, 102, false}, {504, nil, 102, false},
		{401, nil, 0, false}, {429, []string{"x"}, 0, false}, {503, []string{"2", "3"}, 0, false},
		{503, []string{"604801"}, 0, false}, {502, []string{"30"}, 0, false},
	} {
		e := &statoDeposito{codice: c.code, header: make(http.Header)}
		for _, s := range c.valori {
			e.header.Add("Retry-After", s)
		}
		sec, g, err := scadenzaRetry(e, 0, ora)
		if sec != c.sec || g != c.globale || (err != nil) != (c.sec == 0) {
			t.Fatal(c, sec, g, err)
		}
	}
	b := bancoRetry(t, 1)
	ctx, cancel := context.WithCancel(t.Context())
	b.trasporto(func(r *http.Request) (*http.Response, error) { cancel(); return nil, context.DeadlineExceeded })
	s, err := tentaPronta(ctx, b.db, b.client, "https://casella.test", func() time.Time { return ora })
	if err == nil || s != "" || numero(t, b.db, "SELECT fallimenti FROM outbox") != 0 {
		t.Fatal(s, err)
	}
	b.trasporto(func(r *http.Request) (*http.Response, error) {
		w := httptest.NewRecorder()
		w.WriteHeader(409)
		return w.Result(), nil
	})
	b.passo(t, "isolata")
	b.risveglio(t, -1)
}

func TestRetryOutboxMigrazione(t *testing.T) {
	db, _, _, _ := prepara(t)
	ctx := t.Context()
	if err := migraRetry(ctx, db); err == nil {
		t.Fatal("accettata la v4")
	}
	if err := migraOutbox(ctx, db); err != nil {
		t.Fatal(err)
	}
	if err := migraQuarantena(ctx, db); err != nil {
		t.Fatal(err)
	}
	execSQL(t, db, "INSERT INTO outbox(esecuzione,pagina,testo,inviata,motivo,isolata_il) VALUES ('run',0,'ok',1,NULL,NULL),('run',1,'x',0,'chiave_in_conflitto',100)")
	execSQL(t, db, "DROP INDEX outbox_pendenti")
	if err := migraRetry(ctx, db); err == nil || numero(t, db, "PRAGMA user_version") != 6 || numero(t, db, "SELECT count(*) FROM pragma_table_info('outbox') WHERE name IN ('fallimenti','riprova_il')") != 0 || numero(t, db, "SELECT count(*) FROM sqlite_schema WHERE name='pausa_casella'") != 0 {
		t.Fatal("migrazione parziale", err)
	}
	execSQL(t, db, "CREATE INDEX outbox_pendenti ON outbox(seq) WHERE inviata=0 AND motivo IS NULL")
	for range 2 {
		if err := migraRetry(ctx, db); err != nil {
			t.Fatal(err)
		}
	}
	if numero(t, db, "PRAGMA user_version") != 7 || numero(t, db, "SELECT count(*) FROM outbox WHERE fallimenti=0 AND riprova_il=0 AND (inviata=1 OR motivo IS NOT NULL)") != 2 {
		t.Fatal("stati v6 alterati")
	}
}
