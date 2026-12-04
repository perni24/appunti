package main

import (
	"database/sql"
	_ "embed"
	"net/http"
	"testing"
	"time"
)

//go:embed anteprima.sql
var anteprimaSQL string

//go:embed totali.sql
var totaliSQL string

//go:embed cerca.sql
var cercaSQL string

func provaLotto(t *testing.T, db *sql.DB, soglia int64, limite int, attese int64) {
	t.Helper()
	n, err := archiviaLotto(t.Context(), db, time.Unix(soglia, 0), limite)
	if err != nil || n != attese {
		t.Fatalf("limite=%d: %d, %v; attese %d", limite, n, err, attese)
	}
}

func TestArchivioSelezione(t *testing.T) {
	db, ora, _ := catalogoOsservabile(t)
	ctx := t.Context()
	if err := migraArchivio(ctx, db); err != nil {
		t.Fatal(err)
	}
	ora.Store(80)
	for i := range 5 {
		if _, err := db.Exec("INSERT INTO outbox(esecuzione,pagina,testo) VALUES ('run',?,'messaggio originale')", i); err != nil {
			t.Fatal(err)
		}
	}
	for i, sec := range []int64{90, 90, 99, 100, 101} {
		ora.Store(sec)
		if _, err := db.Exec("UPDATE outbox SET inviata=1 WHERE esecuzione='run' AND pagina=?", i); err != nil {
			t.Fatal(err)
		}
	}
	execSQL(t, db, `INSERT INTO outbox(esecuzione,pagina,testo,inviata,motivo,isolata_il,fallimenti,riprova_il) VALUES
		('altra',0,'p',0,NULL,NULL,0,0),('altra',1,'r',0,NULL,NULL,1,700),
		('altra',2,'i',0,'chiave_in_conflitto',100,0,0),('altra',3,'s',0,NULL,NULL,3,200)`)
	execSQL(t, db, "UPDATE pausa_casella SET fino=650")
	ora.Store(500)
	prima := leggiA(t, db, 500)
	var run string
	var pagina, sec int64
	if err := db.QueryRow(anteprimaSQL, 100, 1).Scan(&run, &pagina, &sec); err != nil || run != "run" || pagina != 0 || sec != 90 {
		t.Fatal(run, pagina, sec, err)
	}
	if prima.InPausa != 1 || prima.Rinviate != 1 || prima.Isolate != 1 || prima.Sospese != 1 || prima.Consegnate != 5 {
		t.Fatal(prima)
	}
	provaLotto(t, db, 100, 1, 1)
	var accodata, consegnata, archiviata int64
	if err := db.QueryRow(cercaSQL, "run", 0).Scan(&accodata, &consegnata, &archiviata); err != nil || accodata != 80 || consegnata != 90 || archiviata != 500 {
		t.Fatal(accodata, consegnata, archiviata, err)
	}
	provaLotto(t, db, 100, 2, 2)
	provaLotto(t, db, 100, 2, 0)
	if numero(t, db, "SELECT count(*) FROM outbox WHERE inviata=1 AND consegnata_il IN (100,101)") != 2 {
		t.Fatal("soglia non esclusiva")
	}
	var attive, storia, totale, ultima int64
	if err := db.QueryRow(totaliSQL).Scan(&attive, &storia, &totale, &ultima); err != nil || attive != 2 || storia != 3 || totale != 5 || ultima != 101 {
		t.Fatal(attive, storia, totale, ultima, err)
	}
	if dopo := leggiA(t, db, 500); dopo != prima {
		t.Fatal(prima, dopo)
	}
	provaLotto(t, db, 200, 500, 2)
	if err := db.QueryRow(totaliSQL).Scan(&attive, &storia, &totale, &ultima); err != nil || attive != 0 || storia != 5 || totale != 5 || ultima != 101 {
		t.Fatal(attive, storia, totale, ultima, err)
	}
	if dopo := leggiA(t, db, 500); dopo != prima || numero(t, db, "SELECT count(*) FROM outbox_archivio WHERE testo='messaggio originale'") != 5 {
		t.Fatal(prima, dopo)
	}
	if _, err := db.Exec("DELETE FROM outbox WHERE esecuzione='altra'"); err == nil || numero(t, db, "SELECT count(*) FROM outbox WHERE esecuzione='altra'") != 4 {
		t.Fatal("rimosso lavoro non consegnato", err)
	}
}

func TestArchivioRollback(t *testing.T) {
	db, _, _ := catalogoOsservabile(t)
	if err := migraArchivio(t.Context(), db); err != nil {
		t.Fatal(err)
	}
	execSQL(t, db, "INSERT INTO outbox(esecuzione,pagina,testo) VALUES ('run',0,'a'),('run',1,'b')")
	execSQL(t, db, "UPDATE outbox SET inviata=1")
	execSQL(t, db, `CREATE TRIGGER stop_seconda BEFORE INSERT ON outbox_archivio
		WHEN EXISTS(SELECT 1 FROM outbox_archivio)
		BEGIN SELECT RAISE(ABORT,'errore sulla seconda copia'); END`)
	if n, err := archiviaLotto(t.Context(), db, time.Unix(200, 0), 2); err == nil || n != 0 {
		t.Fatal(n, err)
	}
	if numero(t, db, "SELECT count(*) FROM outbox") != 2 || numero(t, db, "SELECT count(*) FROM outbox_archivio") != 0 {
		t.Fatal("lotto parziale")
	}
	execSQL(t, db, "DROP TRIGGER stop_seconda")
	provaLotto(t, db, 200, 2, 2)
	b := relayProva{db: db, ora: time.Unix(201, 0)}
	b.trasporto(func(*http.Request) (*http.Response, error) { t.Fatal("PUT di una riga archiviata"); return nil, nil })
	b.passo(t, "nessuna pronta")
	b.riavvia(t)
	provaLotto(t, b.db, 200, 2, 0)
	if _, err := b.db.Exec("INSERT INTO outbox(esecuzione,pagina,testo) VALUES ('run',0,'a')"); err == nil {
		t.Fatal("chiave archiviata rientrata in coda")
	}
	execSQL(t, b.db, "INSERT INTO outbox(esecuzione,pagina,testo) VALUES ('nuova',0,'c')")
	if numero(t, b.db, "SELECT seq FROM outbox WHERE esecuzione='nuova'") != 1 {
		t.Fatal("atteso riuso del primo seq")
	}
	if _, err := b.db.Exec("UPDATE outbox SET esecuzione='run' WHERE esecuzione='nuova'"); err == nil {
		t.Fatal("mutata identità verso chiave archiviata")
	}
	execSQL(t, b.db, "UPDATE outbox SET inviata=1 WHERE esecuzione='nuova'")
	provaLotto(t, b.db, 1<<40, 2, 1)
	if numero(t, b.db, "SELECT count(*) FROM outbox_archivio") != 3 {
		t.Fatal("collisione sul seq riutilizzato")
	}
}

func TestArchivioMigrazione(t *testing.T) {
	db, _ := preparaV6(t)
	ctx := t.Context()
	if err := migraRetry(ctx, db); err != nil {
		t.Fatal(err)
	}
	if err := migraArchivio(ctx, db); err == nil {
		t.Fatal("accettata la v7")
	}
	execSQL(t, db, "INSERT INTO outbox(esecuzione,pagina,testo,inviata) VALUES ('storica',0,'ok',1)")
	if err := migraMonitoraggio(ctx, db); err != nil {
		t.Fatal(err)
	}
	execSQL(t, db, "CREATE VIEW outbox_per_monitoraggio AS SELECT 1")
	if err := migraArchivio(ctx, db); err == nil || numero(t, db, "PRAGMA user_version") != 8 || numero(t, db, "SELECT count(*) FROM sqlite_schema WHERE name IN ('outbox_archivio','outbox_conserva_dopo_delete','outbox_da_archiviare')") != 0 {
		t.Fatal("migrazione parziale", err)
	}
	execSQL(t, db, "DROP VIEW outbox_per_monitoraggio")
	execSQL(t, db, "INSERT INTO outbox(esecuzione,pagina,testo) VALUES ('recente',0,'ok')")
	execSQL(t, db, "UPDATE outbox SET inviata=1 WHERE esecuzione='recente'")
	if _, err := archiviaLotto(ctx, db, time.Unix(999, 0), 2); err == nil || numero(t, db, "SELECT count(*) FROM outbox") != 2 {
		t.Fatal("lotto non protetto su v8", err)
	}
	for range 2 {
		if err := migraArchivio(ctx, db); err != nil {
			t.Fatal(err)
		}
	}
	for _, bad := range []int{-1, 0, 501} {
		if _, err := archiviaLotto(ctx, db, time.Unix(999, 0), bad); err == nil {
			t.Fatal("dimensione lotto accettata", bad)
		}
	}
	if _, err := archiviaLotto(ctx, db, time.Time{}, 1); err == nil {
		t.Fatal("soglia mancante accettata")
	}
	provaLotto(t, db, 999, 2, 1)
	if _, err := db.Exec("DELETE FROM outbox WHERE esecuzione='storica'"); err == nil {
		t.Fatal("cancellata consegna senza data")
	}
	if numero(t, db, "SELECT count(*) FROM outbox WHERE esecuzione='storica' AND consegnata_il IS NULL") != 1 || numero(t, db, "PRAGMA user_version") != 9 {
		t.Fatal("stato inatteso")
	}
}
