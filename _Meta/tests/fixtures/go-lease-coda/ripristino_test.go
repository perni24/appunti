package main

import (
	"bytes"
	"database/sql"
	"errors"
	"net/http"
	"net/http/httptest"
	"os"
	"os/exec"
	"path/filepath"
	"reflect"
	"runtime"
	"strings"
	"testing"
	"time"
)

func connDrill(t *testing.T, dsn string) *sql.DB {
	t.Helper()
	db, err := sql.Open("sqlite", dsn)
	if err != nil {
		t.Fatal(err)
	}
	t.Cleanup(func() { db.Close() })
	if err := db.PingContext(t.Context()); err != nil {
		t.Fatal(err)
	}
	return db
}

func snapshotDrill(t *testing.T, da *sql.DB, file string) {
	t.Helper()
	if err := salvaSnapshot(t.Context(), da, file); err != nil {
		t.Fatal(err)
	}
}

func TestRiconciliaRapporto(t *testing.T) {
	bin, err := filepath.Abs("confronto")
	if err != nil {
		t.Fatal(err)
	}
	if runtime.GOOS == "windows" {
		bin += ".exe"
	}
	db, ora, _ := catalogoOsservabile(t)
	ctx := t.Context()
	if err := migraArchivio(ctx, db); err != nil {
		t.Fatal(err)
	}
	execSQL(t, db, `INSERT INTO outbox(esecuzione,pagina,testo) VALUES
		('run-42',0,'segreto'),('run-42',1,'segreto'),('run-42',2,'segreto'),
		('run-42',3,'segreto'),('run-42',4,'segreto'),('run-42',6,'segreto'),
		('run-42',7,'segreto'),('altro',0,'altro')`)
	if _, err := db.Exec("UPDATE outbox SET testo=? WHERE esecuzione='run-42' AND pagina=3", "a\x00b"); err != nil {
		t.Fatal(err)
	}
	ora.Store(100)
	execSQL(t, db, "UPDATE outbox SET inviata=1 WHERE esecuzione='run-42' AND pagina IN (0,4)")
	provaLotto(t, db, 101, 2, 2)
	execSQL(t, db, "UPDATE outbox SET motivo='chiave_in_conflitto', isolata_il=100 WHERE esecuzione='run-42' AND pagina=6")
	execSQL(t, db, "UPDATE outbox SET fallimenti=3, riprova_il=110 WHERE esecuzione='run-42' AND pagina=7")
	remoto := connDrill(t, "ricevute-fonte.db")
	execSQL(t, remoto, schemaCasella)
	for _, p := range []int{0, 1, 3, 5, 6} {
		testo := "segreto"
		if p == 3 {
			testo = "a\x00c"
		}
		if _, err := remoto.Exec("INSERT INTO notifiche VALUES ('run-42',?,?)", p, []byte(testo)); err != nil {
			t.Fatal(err)
		}
	}
	execSQL(t, remoto, "INSERT INTO notifiche VALUES ('altro',5,X'41')")
	snapshotDrill(t, db, "mittente-copia.db")
	snapshotDrill(t, remoto, "casella-copia.db")
	leggi := func(file string) []byte {
		t.Helper()
		p, err := os.ReadFile(file)
		if err != nil {
			t.Fatal(err)
		}
		return p
	}
	m0, c0 := leggi("mittente-copia.db"), leggi("casella-copia.db")
	attesi := []Riscontro{
		{0, "archiviata", "coerente"}, {1, "pendente", "gia_depositata"},
		{2, "pendente", "non_osservata"}, {3, "pendente", "conflitto"},
		{4, "archiviata", "manca_ricevuta"}, {5, "assente", "solo_casella"},
		{6, "isolata", "gia_depositata"}, {7, "sospesa", "non_osservata"},
	}
	rows, err := confrontaCopie(ctx, "run-42")
	if err != nil || !reflect.DeepEqual(rows, attesi) {
		t.Fatal(rows, err)
	}
	out, err := exec.CommandContext(ctx, bin, "run-42").CombinedOutput()
	linee := strings.Split(strings.TrimSpace(strings.ReplaceAll(string(out), "\r\n", "\n")), "\n")
	if err != nil || len(linee) != 8 || linee[0] != "0\tarchiviata\tcoerente" || linee[7] != "7\tsospesa\tnon_osservata" || bytes.Contains(out, []byte("segreto")) {
		t.Fatal(string(out), err)
	}
	rows, err = confrontaCopie(ctx, "sconosciuto")
	if err != nil || len(rows) != 0 {
		t.Fatal(rows, err)
	}
	if !bytes.Equal(m0, leggi("mittente-copia.db")) || !bytes.Equal(c0, leggi("casella-copia.db")) {
		t.Fatal("copie di riferimento modificate")
	}
}

func TestRiconciliaReplay(t *testing.T) {
	db, _, inc := catalogoOsservabile(t)
	ctx := t.Context()
	if err := migraArchivio(ctx, db); err != nil {
		t.Fatal(err)
	}
	if err := confermaPagina(ctx, db, inc, nil, ""); err != nil {
		t.Fatal(err)
	}
	snapshotDrill(t, db, "mittente-copia.db")
	live := connDrill(t, "ricevute-fonte.db")
	execSQL(t, live, schemaCasella)
	var stati []int
	relay := func(mittente, dest *sql.DB) *relayProva {
		b := &relayProva{db: mittente, ora: time.Unix(150, 0)}
		h := casella(dest)
		b.trasporto(func(r *http.Request) (*http.Response, error) {
			w := httptest.NewRecorder()
			h.ServeHTTP(w, r)
			stati = append(stati, w.Code)
			return w.Result(), nil
		})
		return b
	}
	relay(db, live).passo(t, "inviata")
	snapshotDrill(t, live, "casella-copia.db")
	verifica := func() {
		t.Helper()
		r, err := confrontaCopie(ctx, inc.Job)
		if err != nil || !reflect.DeepEqual(r, []Riscontro{{inc.Pagine, "pendente", "gia_depositata"}}) {
			t.Fatal(r, err)
		}
	}
	verifica()
	for _, lato := range []string{"mittente", "casella"} {
		snapshotDrill(t, connDrill(t, "file:"+lato+"-copia.db?mode=ro"), lato+"-drill.db")
	}
	locale := connDrill(t, "file:mittente-drill.db?mode=rw")
	dest := connDrill(t, "file:casella-drill.db?mode=rw")
	b := relay(locale, dest)
	b.passo(t, "inviata")
	b.passo(t, "nessuna pronta")
	if !reflect.DeepEqual(stati, []int{201, 204}) || numero(t, locale, "SELECT count(*) FROM outbox WHERE inviata=1") != 1 || numero(t, dest, "SELECT count(*) FROM notifiche") != 1 {
		t.Fatal(stati)
	}
	verifica()
}

func TestRiconciliaFileErrati(t *testing.T) {
	t.Chdir(t.TempDir())
	ctx := t.Context()
	for _, file := range []string{"mittente-copia.db", "casella-copia.db"} {
		if _, err := confrontaCopie(ctx, "run-42"); err == nil {
			t.Fatal("successo con file mancante", file)
		}
		if _, err := os.Stat(file); !errors.Is(err, os.ErrNotExist) {
			t.Fatal("file creato o stato inatteso", file, err)
		}
		db := connDrill(t, file)
		execSQL(t, db, "CREATE TABLE segnaposto(x)")
	}
	if _, err := confrontaCopie(ctx, "run-42"); err == nil {
		t.Fatal("mittente senza schema v9 accettato")
	}
}
