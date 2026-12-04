---
date: 2026-12-02
title: "Notifiche idempotenti per job ripetuti in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, http, sqlite, idempotenza]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Recuperare job SQLite con una scadenza in Go|Recuperare job SQLite con una scadenza in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Ripetere una notifica senza duplicarla|Go - Ripetere una notifica senza duplicarla]]"
---

# Notifiche idempotenti per job ripetuti in Go

## Sintesi

Il worker A deposita una notifica nella casella di un altro servizio. Il servizio la salva, ma A si ferma prima di confermare la pagina nel catalogo SQLite. Scaduto il lease, B riparte dalla stessa pagina. **B deve poter ripetere la richiesta senza creare una seconda notifica.** Controllare soltanto la presa nel catalogo non basta: la casella e il catalogo non condividono una transazione.

## Quale identità deve sopravvivere

In questo esempio c'è una sola casella e si deposita una notifica per pagina. L'indirizzo è `PUT /notifiche/{esecuzione}/{pagina}`. L'ID di esecuzione è creato e conservato **prima** che partano i worker, è condiviso da tutti i tentativi e non viene riutilizzato per un nuovo import. Il numero di pagina è il contatore del checkpoint **prima** della conferma (prima pagina: 0). Se il campo `Job` della coda identifica già un'esecuzione irripetibile, può fare da ID; un nome ricorrente come `catalogo-notturno` da solo non va bene.

| Richiesta alla casella | Risposta del nostro servizio | Ciò che vede il destinatario |
|---|---|---|
| A deposita «Pagina acquisita» per `run-42/0` | `201 Created`, ma la risposta si perde | Una notifica |
| B ripete stesso indirizzo e stessi byte | `204 No Content` | Sempre quella notifica |
| B riusa `run-42/0` con un testo diverso | `409 Conflict` | Il testo originale non cambia |
| B deposita lo stesso testo per `run-42/1` | `201 Created` | Una seconda notifica, voluta |

Non usare come chiave l'ID del lease (cambia al subentro) o il solo hash del testo (due pagine distinte possono avere lo stesso messaggio). Se ci sono più caselle o più tipi di effetto, includili nell'identità e nel vincolo di unicità. In un servizio multiutente la casella si ricava anche dall'identità autenticata, non soltanto dall'URL.

## Una casella persistente in SQLite

Questa tabella è **nel database del destinatario**, non è una migrazione v5 del catalogo del worker. La riga è la notifica visibile, non un segnaposto che autorizza un successivo invio. L'applicazione tratta le righe come immutabili.

```sql
CREATE TABLE notifiche (
    esecuzione TEXT NOT NULL,
    pagina INTEGER NOT NULL CHECK (pagina >= 0),
    testo BLOB NOT NULL,
    PRIMARY KEY (esecuzione, pagina)
);
```

Il seguente handler accetta testo non vuoto fino a 4 KiB. La prima operazione nella transazione è l'inserimento: non c'è una finestra tra «ho controllato che manca» e «la creo». Sul duplicato confronta i byte già salvati. Il successo HTTP parte **dopo il commit**; un errore SQL non si trasforma in un falso «già consegnata».

```go
package main

import (
	"bytes"
	"database/sql"
	"errors"
	"io"
	"net/http"
	"regexp"
	"strconv"
)

var idEsecuzione = regexp.MustCompile(`^[a-z0-9-]{1,80}$`)

func casella(db *sql.DB) http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("PUT /notifiche/{run}/{pagina}", func(w http.ResponseWriter, r *http.Request) {
		run, numero := r.PathValue("run"), r.PathValue("pagina")
		pagina, err := strconv.ParseInt(numero, 10, 64)
		if !idEsecuzione.MatchString(run) || err != nil || pagina < 0 || strconv.FormatInt(pagina, 10) != numero {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		testo, err := io.ReadAll(http.MaxBytesReader(w, r.Body, 4096))
		var troppoGrande *http.MaxBytesError
		if errors.As(err, &troppoGrande) {
			w.WriteHeader(http.StatusRequestEntityTooLarge)
			return
		}
		if err != nil || len(testo) == 0 {
			w.WriteHeader(http.StatusBadRequest)
			return
		}
		ctx := r.Context()
		tx, err := db.BeginTx(ctx, nil)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			return
		}
		defer tx.Rollback()
		res, err := tx.ExecContext(ctx, `INSERT INTO notifiche(esecuzione,pagina,testo)
			VALUES (?,?,?) ON CONFLICT(esecuzione,pagina) DO NOTHING`, run, pagina, testo)
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			return
		}
		n, err := res.RowsAffected()
		if err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			return
		}
		stato := http.StatusCreated
		if n == 0 {
			var originale []byte
			if err := tx.QueryRowContext(ctx, "SELECT testo FROM notifiche WHERE esecuzione=? AND pagina=?", run, pagina).Scan(&originale); err != nil {
				w.WriteHeader(http.StatusInternalServerError)
				return
			}
			if !bytes.Equal(originale, testo) {
				w.WriteHeader(http.StatusConflict)
				return
			}
			stato = http.StatusNoContent
		}
		if err := tx.Commit(); err != nil {
			w.WriteHeader(http.StatusInternalServerError)
			return
		}
		w.WriteHeader(stato)
	})
	return mux
}
```

## Limiti della garanzia

- **Perdita della risposta:** il worker non sa se la casella ha scritto. Lascia il checkpoint fermo e riprova con lo stesso indirizzo e contenuto. Non genera una nuova chiave per uscire da un conflitto.
- **Durata:** conserva la riga, o una registrazione durevole equivalente, per tutto il tempo in cui sono ammessi replay e ripristini. Se cancelli la riga e ripeti il vecchio job, la casella la considera nuova.
- **Ordine e consegna:** due richieste possono attraversare la rete, ma nella casella resta una sola riga. Questo non promette che un job mai più eseguito arrivi a destinazione, né che una notifica su una pagina sia già prova del commit locale.
- **Email o webhook di terzi:** inserire la riga e poi chiamare un altro servizio riapre lo stesso problema. Un'outbox permette di conservare l'intenzione di inviare insieme al checkpoint, ma non elimina i duplicati presso un destinatario che non deduplica.

## Collegamenti

- [[Programmazione/Go/Pagine/Outbox transazionale con Go e SQLite|Salvare l'intenzione di invio insieme alla pagina prima di contattare la casella]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Ripetere una notifica senza duplicarla|Client Go e decisione sul checkpoint]]
- [[Programmazione/Go/Pagine/Recuperare job SQLite con una scadenza in Go|Cosa impedisce il lease e cosa non può impedire]]
- [[Programmazione/Go/Pagine/Retry con backoff e cancellazione in Go|Limitare tempo e numero di tentativi]]

## Fonti

- [RFC 9110: metodi idempotenti](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2) e [semantica di PUT](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.3.4). Il confronto dei byte e il rifiuto delle modifiche sono il contratto di *questa* casella, non una proprietà automatica di PUT.
- [SQLite: UPSERT e conflitti su vincoli univoci](https://sqlite.org/lang_upsert.html).
- [Go: conferma di una transazione con database/sql](https://pkg.go.dev/database/sql#Tx.Commit).
