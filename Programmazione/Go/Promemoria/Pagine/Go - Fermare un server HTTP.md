---
date: 2026-12-01
title: "Go - Fermare un server HTTP"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, http, context]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Servizi HTTP e JSON in Go|Servizi HTTP e JSON in Go]]"
related:
  - "[[Programmazione/Go/Pagine/Arresto ordinato di un server HTTP in Go|Arresto ordinato di un server HTTP in Go]]"
---

# Go - Fermare un server HTTP

## Obiettivo

Usa questa funzione quando il chiamante possiede un server e un listener appena aperto. `ctx` decide **quando iniziare** l'arresto; `attesa` è il tempo massimo da concedere alle richieste. Chiama la funzione dalla goroutine principale e lascia a lei la chiusura del server. Per il `main.go` che collega Ctrl+C e SIGTERM vedi [[Programmazione/Go/Pagine/Arresto ordinato di un server HTTP in Go|l'esempio completo del catalogo]].

## Ricetta: servire fino alla cancellazione

File `server.go`, Go 1.20+ (`errors.Join`). Passa una durata positiva; scegli un budget inferiore al tempo che il supervisore concede al processo.

```go
package main

import (
	"context"
	"errors"
	"net"
	"net/http"
	"time"
)

func serviFinoA(ctx context.Context, srv *http.Server, ln net.Listener, attesa time.Duration) error {
	fine := make(chan error, 1)
	go func() { fine <- srv.Serve(ln) }()
	select {
	case err := <-fine:
		return err // Il servizio si è fermato prima dell'arresto richiesto.
	case <-ctx.Done():
	}

	limite, annulla := context.WithTimeout(context.Background(), attesa)
	defer annulla()
	errStop := srv.Shutdown(limite)
	var errClose error
	if errStop != nil {
		errClose = srv.Close()
	}
	errServe := <-fine
	if errors.Is(errServe, http.ErrServerClosed) {
		errServe = nil
	}
	return errors.Join(errStop, errClose, errServe)
}
```

## Debug rapido

| Sintomo | Cosa controllare |
| --- | --- |
| Il primo Ctrl+C tronca subito la risposta | Non passare a `Shutdown` il contesto già cancellato. Non far terminare `main` al ritorno di `Serve`. |
| Il servizio esce con errore alla scadenza | È la politica della ricetta: `Close` forza la chiusura, ma non nasconde `context.DeadlineExceeded`. Il chiamante può riconoscerlo con `errors.Is`. |
| Una richiesta resta bloccata dopo la disconnessione | Passa `r.Context()` al lavoro sottostante. Chiudere la connessione non interrompe automaticamente il codice dell'handler. |

## Collegamenti

- [[Programmazione/Go/Pagine/Arresto ordinato di un server HTTP in Go|Segnali, ciclo di vita del server e prova in due finestre]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Cancellazione e timeout|Creare e rilasciare un contesto con timeout]]

## Fonti

- [Go: http.Server.Serve](https://pkg.go.dev/net/http#Server.Serve) e [http.Server.Shutdown](https://pkg.go.dev/net/http#Server.Shutdown).
