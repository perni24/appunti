package main

import (
	"context"
	"database/sql"
	"net/http"
	"net/http/httptest"
	"sync/atomic"
	"testing"
	"time"
)

func catalogoOsservabile(t *testing.T) (*sql.DB, *atomic.Int64, Incarico) {
	t.Helper()
	db, _, ora, inc := prepara(t)
	for _, migra := range []func(context.Context, *sql.DB) error{migraOutbox, migraQuarantena, migraRetry, migraMonitoraggio} {
		if err := migra(t.Context(), db); err != nil {
			t.Fatal(err)
		}
	}
	return db, ora, inc
}

func leggiA(t *testing.T, db *sql.DB, sec int64) CampioneOutbox {
	t.Helper()
	c, err := leggiOutbox(t.Context(), db, time.Unix(sec, 0))
	if err != nil || c.Istante != sec {
		t.Fatal(c, err)
	}
	return c
}

func TestMonitoraggioMigrazione(t *testing.T) {
	db, _ := preparaV6(t)
	ctx := t.Context()
	if err := migraMonitoraggio(ctx, db); err == nil {
		t.Fatal("accettata la v6")
	}
	if err := migraRetry(ctx, db); err != nil {
		t.Fatal(err)
	}
	execSQL(t, db, "INSERT INTO outbox(esecuzione,pagina,testo,inviata) VALUES ('old',0,'ok',1),('old',1,'attesa',0)")
	execSQL(t, db, "CREATE TRIGGER outbox_ora_consegna AFTER DELETE ON outbox BEGIN SELECT 1; END")
	if err := migraMonitoraggio(ctx, db); err == nil || numero(t, db, "PRAGMA user_version") != 7 ||
		numero(t, db, "SELECT count(*) FROM pragma_table_info('outbox') WHERE name IN ('accodata_il','consegnata_il')") != 0 ||
		numero(t, db, "SELECT count(*) FROM sqlite_schema WHERE name='outbox_ora_inserimento'") != 0 {
		t.Fatal("migrazione parziale", err)
	}
	execSQL(t, db, "DROP TRIGGER outbox_ora_consegna")
	for range 2 {
		if err := migraMonitoraggio(ctx, db); err != nil {
			t.Fatal(err)
		}
	}
	c := leggiA(t, db, 100)
	if numero(t, db, "PRAGMA user_version") != 8 || c.Pronte != 1 || c.PronteSenzaData != 1 || c.Consegnate != 1 || c.AccodataPiuVecchia.Valid || c.UltimaConsegna.Valid {
		t.Fatal(c)
	}
	execSQL(t, db, "INSERT INTO outbox(esecuzione,pagina,testo) VALUES ('nuova',0,'ok')")
	c = leggiA(t, db, 110)
	if c.Pronte != 2 || c.PronteSenzaData != 1 || c.AccodataPiuVecchia != (sql.NullInt64{Int64: 100, Valid: true}) {
		t.Fatal(c)
	}
	execSQL(t, db, "UPDATE outbox SET inviata=1 WHERE esecuzione='old' AND pagina=1")
	if numero(t, db, "SELECT count(*) FROM outbox WHERE esecuzione='old' AND pagina=1 AND accodata_il IS NULL AND consegnata_il=100") != 1 {
		t.Fatal("backfill indebito o conferma assente")
	}
}

func TestMonitoraggioStati(t *testing.T) {
	db, ora, _ := catalogoOsservabile(t)
	c := leggiA(t, db, 90)
	if c != (CampioneOutbox{Istante: 90}) {
		t.Fatal("coda vuota", c)
	}
	ora.Store(80)
	execSQL(t, db, `INSERT INTO outbox(esecuzione,pagina,testo,inviata,fallimenti,riprova_il,motivo,isolata_il)
		VALUES ('r',0,'ok',0,0,0,NULL,NULL),('r',1,'ok',0,1,100,NULL,NULL),
		('r',2,'ok',0,1,120,NULL,NULL),('r',3,'ok',0,3,200,NULL,NULL),
		('r',4,'ok',0,0,0,'chiave_in_conflitto',80)`)
	execSQL(t, db, "UPDATE pausa_casella SET fino=110 WHERE id=1")
	execSQL(t, db, "PRAGMA query_only=ON")
	prima := leggiA(t, db, 109)
	dopo := leggiA(t, db, 110)
	scaduta := leggiA(t, db, 120)
	if prima.InPausa != 2 || prima.Pronte != 0 || prima.Rinviate != 1 || prima.Isolate != 1 || prima.Sospese != 1 || prima.PrimaSeq.Valid || prima.PausaFino != 110 {
		t.Fatal(prima)
	}
	if dopo.Pronte != 2 || dopo.InPausa != 0 || dopo.Rinviate != 1 || !dopo.PrimaSeq.Valid || dopo.PrimaSeq.Int64 != 1 || !dopo.AccodataPiuVecchia.Valid || dopo.Istante-dopo.AccodataPiuVecchia.Int64 != 30 {
		t.Fatal(dopo)
	}
	if scaduta.Pronte != 3 || scaduta.Rinviate != 0 || sospettoStallo(prima, scaduta, 10) {
		t.Fatal(scaduta)
	}
	execSQL(t, db, "PRAGMA query_only=OFF")
	execSQL(t, db, "DELETE FROM pausa_casella")
	if c, err := leggiOutbox(t.Context(), db, time.Unix(121, 0)); err == nil || c != (CampioneOutbox{}) {
		t.Fatal("lettura non valida scambiata per successo", c, err)
	}
}

func TestMonitoraggioAvanzamento(t *testing.T) {
	db, ora, inc := catalogoOsservabile(t)
	ora.Store(100)
	if err := confermaPagina(t.Context(), db, inc, nil, ""); err != nil {
		t.Fatal(err)
	}
	a := leggiA(t, db, 100)
	if a.Pronte != 1 || a.PrimaSeq.Int64 != 1 || a.AccodataPiuVecchia.Int64 != 100 {
		t.Fatal(a)
	}
	if sospettoStallo(a, leggiA(t, db, 219), 120) || !sospettoStallo(a, leggiA(t, db, 220), 120) {
		t.Fatal("finestra di osservazione errata")
	}
	ora.Store(221)
	b := relayProva{db: db, ora: time.Unix(221, 0)}
	b.trasporto(func(r *http.Request) (*http.Response, error) {
		w := httptest.NewRecorder()
		w.WriteHeader(201)
		return w.Result(), nil
	})
	b.passo(t, "inviata")
	execSQL(t, db, "INSERT INTO outbox(esecuzione,pagina,testo) VALUES ('altra',0,'ok')")
	c := leggiA(t, db, 221)
	if c.Pronte != a.Pronte || c.PrimaSeq == a.PrimaSeq || c.Consegnate != 1 || c.UltimaConsegna != (sql.NullInt64{Int64: 221, Valid: true}) || sospettoStallo(a, c, 120) {
		t.Fatal(a, c)
	}
	ora.Store(222)
	tx, err := db.BeginTx(t.Context(), nil)
	if err != nil {
		t.Fatal(err)
	}
	defer tx.Rollback()
	if _, err := tx.Exec("UPDATE outbox SET inviata=1 WHERE esecuzione='altra'"); err != nil {
		t.Fatal(err)
	}
	if _, err := tx.Exec("INSERT INTO outbox(esecuzione,pagina,testo) VALUES ('annullata',0,'ok')"); err != nil {
		t.Fatal(err)
	}
	if err := tx.Rollback(); err != nil {
		t.Fatal(err)
	}
	if dopo := leggiA(t, db, 221); dopo != c {
		t.Fatal("rollback apparso come avanzamento", dopo, c)
	}
}
