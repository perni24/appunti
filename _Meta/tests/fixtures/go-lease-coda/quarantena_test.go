package main

import (
	"context"
	"database/sql"
	_ "embed"
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
)

//go:embed isolate.sql
var isolateSQL string

//go:embed riapri.sql
var riapriSQL string

func preparaV6(t *testing.T) (*sql.DB, Incarico) {
	t.Helper()
	db, _, _, inc := prepara(t)
	if err := migraOutbox(t.Context(), db); err != nil {
		t.Fatal(err)
	}
	if err := migraQuarantena(t.Context(), db); err != nil {
		t.Fatal(err)
	}
	return db, inc
}

func TestQuarantenaMigrazione(t *testing.T) {
	a, b, _, _ := prepara(t)
	ctx := t.Context()
	if err := migraQuarantena(ctx, a); err == nil {
		t.Fatal("accettata la v4")
	}
	if err := migraOutbox(ctx, a); err != nil {
		t.Fatal(err)
	}
	execSQL(t, a, "INSERT INTO outbox(esecuzione,pagina,testo,inviata) VALUES ('run',0,'prima',1),('run',1,'dopo',0)")
	execSQL(t, a, "DROP INDEX outbox_pendenti")
	if err := migraQuarantena(ctx, a); err == nil {
		t.Fatal("atteso errore nello script")
	}
	if numero(t, b, "PRAGMA user_version") != 5 || numero(t, b, "SELECT COUNT(*) FROM pragma_table_info('outbox') WHERE name IN ('motivo','isolata_il')") != 0 {
		t.Fatal("migrazione parzialmente applicata")
	}
	execSQL(t, a, "CREATE INDEX outbox_pendenti ON outbox(seq) WHERE inviata=0")
	for range 2 {
		if err := migraQuarantena(ctx, a); err != nil {
			t.Fatal(err)
		}
	}
	if numero(t, b, "PRAGMA user_version") != 6 || numero(t, b, "SELECT count(*) FROM outbox WHERE motivo IS NULL AND isolata_il IS NULL AND inviata=(pagina=0)") != 2 {
		t.Fatal("stati v5 non conservati")
	}
	for _, modifica := range []string{
		"SET motivo='chiave_in_conflitto' WHERE pagina=1",
		"SET isolata_il=100 WHERE pagina=1",
		"SET motivo='sconosciuto', isolata_il=100 WHERE pagina=1",
		"SET motivo='chiave_in_conflitto', isolata_il=100 WHERE inviata=1",
	} {
		if _, err := a.Exec("UPDATE outbox " + modifica); err == nil {
			t.Fatal("stato non valido", modifica)
		}
	}
}

func TestQuarantenaConflittoERiapertura(t *testing.T) {
	local, inc := preparaV6(t)
	ctx := t.Context()
	for _, prossimo := range []string{"p2", ""} {
		if err := confermaPagina(ctx, local, inc, nil, prossimo); err != nil {
			t.Fatal(err)
		}
		inc.Token, inc.Pagine = prossimo, inc.Pagine+1
	}
	apri := func(nome string) *sql.DB {
		db, err := sql.Open("sqlite", nome)
		if err != nil {
			t.Fatal(err)
		}
		t.Cleanup(func() { db.Close() })
		return db
	}
	remote := apri("casella.db")
	execSQL(t, remote, schemaCasella)
	execSQL(t, remote, "INSERT INTO notifiche VALUES ('alfa',1,CAST('originale' AS BLOB))")
	handler := casella(remote)
	var stati []int
	client := &http.Client{Transport: trasportoFunc(func(r *http.Request) (*http.Response, error) {
		defer r.Body.Close()
		w := httptest.NewRecorder()
		handler.ServeHTTP(w, r)
		stati = append(stati, w.Code)
		return w.Result(), nil
	})}
	passo := func(atteso string) {
		t.Helper()
		esito, err := processaUna(ctx, local, client, "https://casella.test")
		if err != nil || esito != atteso {
			t.Fatal(esito, err, atteso)
		}
	}
	passo("isolata")
	if err := local.Close(); err != nil {
		t.Fatal(err)
	}
	local = apri("catalogo.db")
	passo("inviata")
	passo("vuota")
	var run, motivo string
	var pagina, istante, dimensione int64
	if err := local.QueryRow(isolateSQL).Scan(&run, &pagina, &motivo, &istante, &dimensione); err != nil || run != "alfa" || pagina != 1 || motivo != "chiave_in_conflitto" || dimensione != int64(len("Pagina 2 acquisita")) {
		t.Fatal(run, pagina, motivo, dimensione, err)
	}
	if numero(t, remote, "SELECT count(*) FROM notifiche WHERE pagina=1 AND CAST(testo AS TEXT)='originale'") != 1 || numero(t, remote, "SELECT count(*) FROM notifiche WHERE pagina=2") != 1 {
		t.Fatal("testo originale modificato o seconda consegna assente")
	}
	riapri := func(quando, atteso int64) {
		t.Helper()
		res, err := local.Exec(riapriSQL, sql.Named("run", run), sql.Named("pagina", pagina), sql.Named("motivo", motivo), sql.Named("istante", quando))
		if err != nil {
			t.Fatal(err)
		}
		n, err := res.RowsAffected()
		if err != nil || n != atteso {
			t.Fatal(n, err)
		}
	}
	riapri(istante+1, 0)
	passo("vuota")
	// La destinazione corretta ha già accettato gli stessi byte.
	corretta := apri("casella-corretta.db")
	execSQL(t, corretta, schemaCasella)
	execSQL(t, corretta, "INSERT INTO notifiche VALUES ('alfa',1,CAST('Pagina 2 acquisita' AS BLOB))")
	handler = casella(corretta)
	riapri(istante, 1)
	riapri(istante, 0)
	passo("inviata")
	passo("vuota")
	if numero(t, local, "SELECT count(*) FROM outbox WHERE inviata=1 AND motivo IS NULL") != 2 || numero(t, corretta, "SELECT count(*) FROM notifiche") != 1 ||
		len(stati) != 3 || stati[0] != 409 || stati[1] != 201 || stati[2] != 204 {
		t.Fatal(stati)
	}
}

func TestQuarantenaLimiti(t *testing.T) {
	db, _ := preparaV6(t)
	for i, testo := range []string{"", strings.Repeat("é", 2049), strings.Repeat("é", 2048)} {
		if _, err := db.Exec("INSERT INTO outbox(esecuzione,pagina,testo) VALUES ('run',?,?)", i, testo); err != nil {
			t.Fatal(err)
		}
	}
	chiamate := 0
	client := &http.Client{Transport: trasportoFunc(func(r *http.Request) (*http.Response, error) {
		defer r.Body.Close()
		chiamate++
		w := httptest.NewRecorder()
		w.WriteHeader(201)
		return w.Result(), nil
	})}
	execSQL(t, db, "CREATE TRIGGER stop BEFORE UPDATE OF motivo ON outbox BEGIN SELECT RAISE(ABORT,'marcatura respinta'); END;")
	if s, err := processaUna(t.Context(), db, client, "https://casella.test"); s != "" || err == nil {
		t.Fatal(s, err)
	}
	if numero(t, db, "SELECT count(*) FROM outbox WHERE inviata=0 AND motivo IS NULL") != 3 {
		t.Fatal("isolamento parziale")
	}
	execSQL(t, db, "DROP TRIGGER stop")
	for _, atteso := range []string{"isolata", "isolata", "inviata", "vuota"} {
		s, err := processaUna(t.Context(), db, client, "https://casella.test")
		if s != atteso || err != nil {
			t.Fatal(s, err)
		}
	}
	if chiamate != 1 || numero(t, db, "SELECT count(*) FROM outbox WHERE (pagina=0 AND motivo='testo_vuoto') OR (pagina=1 AND motivo='testo_oltre_limite')") != 2 {
		t.Fatal(chiamate)
	}
}

func TestQuarantenaNonAttribuibile(t *testing.T) {
	db, _ := preparaV6(t)
	execSQL(t, db, "INSERT INTO outbox(esecuzione,pagina,testo) VALUES ('run',0,'ok')")
	for _, code := range []int{0, 400, 401, 403, 413, 429, 503} {
		client := &http.Client{Transport: trasportoFunc(func(r *http.Request) (*http.Response, error) {
			defer r.Body.Close()
			if code == 0 {
				return nil, context.DeadlineExceeded
			}
			w := httptest.NewRecorder()
			w.WriteHeader(code)
			return w.Result(), nil
		})}
		s, err := processaUna(t.Context(), db, client, "https://casella.test")
		if s != "" || err == nil || (code == 0 && !errors.Is(err, context.DeadlineExceeded)) || numero(t, db, "SELECT count(*) FROM outbox WHERE inviata=0 AND motivo IS NULL AND isolata_il IS NULL") != 1 {
			t.Fatal(code, s, err)
		}
	}
}
