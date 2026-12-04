---
date: 2026-12-01
title: "Middleware HTTP e log per richiesta in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, http, middleware, slog]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Servizi HTTP e JSON in Go|Servizi HTTP e JSON in Go]]"
  - "[[Programmazione/Go/Pagine/Log strutturati con slog in Go|Log strutturati con slog in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Correlare e misurare richieste HTTP|Go - Correlare e misurare richieste HTTP]]"
---

# Middleware HTTP e log per richiesta in Go

## Sintesi

Due utenti aprono la stessa scheda quasi insieme. Nei log trovi due letture e due durate: il percorso e l'ordine delle righe non bastano per capire quale durata appartiene a quale lettura. Un **middleware** è un handler che avvolge un altro handler: può assegnare un `request_id` all'ingresso, passarlo a chi gestisce la richiesta e restituirlo al client. Per ricostruire una richiesta cerchi quel valore, non le righe vicine nel log.

## In che ordine si eseguono

Leggi `conID(misuraDurata(base, mux))` dall'esterno verso l'interno all'ingresso; al ritorno l'ordine si inverte.

| Passaggio | Operazione |
| --- | --- |
| 1. Entra in `conID` | Genera un ID, imposta l'header di risposta `X-Request-ID` e passa una copia della richiesta con l'ID nel contesto. |
| 2. Entra in `misuraDurata` | Avvia il cronometro e ottiene un logger con quell'ID tramite `slog.Logger.With`. |
| 3. Esegue il router | L'handler di `/scheda` registra la lettura usando lo stesso ID. Per una rotta inesistente è il router a rispondere `404`. |
| 4. Esce da `misuraDurata` | Scrive l'evento finale con durata e ID. Misura il tempo trascorso nell'handler interno, non il viaggio completo della risposta fino al client. |

Inverti i due middleware e il cronometro funziona ancora, ma il suo log **perde l'ID**: l'handler interno riceve una nuova richiesta con `r.WithContext(ctx)`; quella dell'handler esterno non cambia. Anche `InfoContext` da solo non copia automaticamente i valori del contesto negli attributi di un log JSON.

## Esempio: confrontare una scheda e una rotta inesistente

In un modulo Go 1.24+ metti questo `main.go` accanto ai due file del [[Programmazione/Go/Promemoria/Pagine/Go - Correlare e misurare richieste HTTP|promemoria sui middleware]]. Il programma attraversa il router in memoria come farebbe un server, senza aprire porte.

```go
package main

import (
	"fmt"
	"log/slog"
	"net/http"
	"net/http/httptest"
	"os"
)

func main() {
	base := slog.New(slog.NewJSONHandler(os.Stderr, nil))
	mux := http.NewServeMux()
	mux.HandleFunc("GET /scheda", func(w http.ResponseWriter, r *http.Request) {
		loggerRichiesta(r.Context(), base).InfoContext(r.Context(), "scheda letta")
		fmt.Fprintln(w, "Titolo: Reti")
	})
	app := conID(misuraDurata(base, mux))

	for _, path := range []string{"/scheda", "/assente"} {
		w := httptest.NewRecorder()
		app.ServeHTTP(w, httptest.NewRequest(http.MethodGet, path, nil))
		risposta := w.Result()
		fmt.Printf("%s: %d id=%s\n", path, risposta.StatusCode, risposta.Header.Get("X-Request-ID"))
		risposta.Body.Close()
	}
}
```

Esegui dalla directory del modulo:

```sh
go run .
```

Come leggere il risultato (A e B rappresentano i due ID generati):

| Risposta su `stdout` | Eventi su `stderr` con lo stesso `request_id` |
| --- | --- |
| `/scheda: 200 id=A` | `scheda letta`, poi `fine handler` con `durata_us`. |
| `/assente: 404 id=B` | Solo `fine handler`: la richiesta è passata dai middleware, non dall'handler della scheda. |

## Errori da evitare

- **Un ID globale per la richiesta corrente.** Le richieste si sovrappongono. Deriva il contesto da `r.Context()`, non da `context.Background()`: così conservi anche scadenza e cancellazione.
- **Un log di fine scambiato per un successo.** Un `404` è comunque un ritorno normale dell'handler. Nel promemoria `ritorno_normale` distingue il ritorno dal passaggio di un panic, non indica uno stato HTTP 2xx. Il middleware non intercetta né riscrive il panic.
- **Misurare troppo presto.** In `defer logger.Info("fine", "durata", time.Since(inizio))` gli argomenti sono valutati subito. Metti il calcolo in una funzione differita, come nella ricetta.
- **Registrare tutta la richiesta per riconoscerla.** Qui bastano ID, evento e durata. L'ID non identifica un utente, non autorizza operazioni e non è una buona etichetta per una metrica: produrrebbe una serie distinta per ogni richiesta.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Correlare e misurare richieste HTTP|I due middleware da copiare]]
- [[Programmazione/Go/Pagine/Log strutturati con slog in Go|Costruire un logger con attributi comuni]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Testare un handler HTTP|Provare il router in memoria con httptest]]

## Fonti

- [Go: http.Handler](https://pkg.go.dev/net/http#Handler) e [Request.WithContext](https://pkg.go.dev/net/http#Request.WithContext).
- [Go: slog.Logger.With](https://pkg.go.dev/log/slog#Logger.With) e [valutazione degli argomenti di defer](https://go.dev/ref/spec#Defer_statements).
