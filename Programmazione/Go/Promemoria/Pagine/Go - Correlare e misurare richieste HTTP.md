---
date: 2026-12-01
title: "Go - Correlare e misurare richieste HTTP"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, http, middleware, slog]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Log strutturati con slog in Go|Log strutturati con slog in Go]]"
related:
  - "[[Programmazione/Go/Pagine/Middleware HTTP e log per richiesta in Go|Middleware HTTP e log per richiesta in Go]]"
---

# Go - Correlare e misurare richieste HTTP

## Obiettivo

Due file nello stesso package, Go 1.24+. Montali con `conID(misuraDurata(base, mux))`. Il [[Programmazione/Go/Pagine/Middleware HTTP e log per richiesta in Go|main di esempio]] mostra come confrontare l'ID ricevuto dal client con i log di quella richiesta.

## Assegnare l'ID prima di passare la richiesta

`id.go`. Il server genera il proprio ID, anche se il client invia già `X-Request-ID`. Scrivi l'header prima di chiamare `next`: dopo l'inizio della risposta può essere troppo tardi.

```go
package main

import (
	"context"
	"crypto/rand"
	"log/slog"
	"net/http"
)

type chiaveID struct{}

func conID(next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		id := rand.Text()
		w.Header().Set("X-Request-ID", id)
		ctx := context.WithValue(r.Context(), chiaveID{}, id)
		next.ServeHTTP(w, r.WithContext(ctx))
	})
}

func loggerRichiesta(ctx context.Context, base *slog.Logger) *slog.Logger {
	if id, ok := ctx.Value(chiaveID{}).(string); ok {
		return base.With("request_id", id)
	}
	return base
}
```

## Misurare il tempo del prossimo handler

`durata.go`. Passa il writer originale: per misurare il tempo non serve intercettare `WriteHeader`, e gli handler mantengono le capacità del writer, per esempio il flush di uno stream.

```go
package main

import (
	"log/slog"
	"net/http"
	"time"
)

func misuraDurata(base *slog.Logger, next http.Handler) http.Handler {
	return http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		ctx := r.Context()
		logger := loggerRichiesta(ctx, base)
		inizio := time.Now()
		normale := false
		defer func() {
			logger.InfoContext(ctx, "fine handler",
				"durata_us", time.Since(inizio).Microseconds(),
				"ritorno_normale", normale)
		}()
		next.ServeHTTP(w, r)
		normale = true
	})
}
```

## Debug rapido

- **L'header c'è, ma il log finale non ha l'ID:** controlla che `conID` sia il middleware esterno. Nell'handler usa `loggerRichiesta(r.Context(), base)`, non il logger di base.
- **Durata pari a zero:** il valore è in microsecondi interi; una chiamata molto breve può durare meno di un microsecondo. Non è un timeout.
- **Non compare lo stato HTTP nei log:** la ricetta non lo misura. Non dedurre lo stato da `ritorno_normale`; per testare lo stato effettivo leggi `recorder.Result().StatusCode` dopo la chiamata.

## Collegamenti

- [[Programmazione/Go/Pagine/Middleware HTTP e log per richiesta in Go|Ordine della catena e risultato atteso]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Configurare e usare slog|Configurare livello e campi del logger]]

## Fonti

- [Go: crypto/rand.Text](https://pkg.go.dev/crypto/rand#Text), [chiavi di context.WithValue](https://pkg.go.dev/context#WithValue) e [time.Since](https://pkg.go.dev/time#Since).
