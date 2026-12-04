---
date: 2026-12-01
title: "Arresto ordinato di un server HTTP in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, http, context, segnali]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Servizi HTTP e JSON in Go|Servizi HTTP e JSON in Go]]"
  - "[[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|Scadenze e cancellazione con context in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Fermare un server HTTP|Go - Fermare un server HTTP]]"
---

# Arresto ordinato di un server HTTP in Go

## Sintesi

Un utente sta aspettando la scheda di un libro quando il servizio viene riavviato. Vorresti **smettere di accettare nuove connessioni subito**, ma consegnare la scheda già richiesta. `http.Server.Shutdown` separa questi due momenti. Se invece `main` termina appena si chiude il listener, anche la richiesta in corso perde il processo che dovrebbe risponderle.

## Tre contesti, tre domande

| Contesto | Domanda | Quando termina |
| --- | --- | --- |
| Segnale del processo (`signal.NotifyContext`) | Quando iniziare l'arresto? | Nell'esempio, al primo Ctrl+C o SIGTERM. |
| Singola richiesta (`r.Context()`) | Ha ancora senso lavorare per questo client? | Per esempio, quando il client si disconnette. Il solo avvio di `Shutdown` non lo cancella. |
| Attesa di arresto (`context.WithTimeout`) | Quanto lasciamo finire le richieste? | Alla scadenza del budget, calcolato **dal momento dell'arresto**. |

Il terzo contesto nasce da `context.Background()`, non dal primo: al momento di chiamare `Shutdown` il contesto del segnale è già cancellato. Per lo stesso motivo, se vuoi lasciare terminare gli handler, non usare quel segnale come loro `Server.BaseContext`.

## Esempio: riavviare il catalogo durante una risposta

In un modulo Go 1.20+ crea due file nello stesso package: `server.go` con la funzione del [[Programmazione/Go/Promemoria/Pagine/Go - Fermare un server HTTP|promemoria di arresto]] e `main.go` con il codice seguente. Il server ascolta solo in locale e sceglie una porta libera. I quattro secondi simulano una ricerca lenta; in un progetto reale passa `r.Context()` alla query o al client che fa il lavoro.

```go
package main

import (
	"context"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"os/signal"
	"syscall"
	"time"
)

func scheda(w http.ResponseWriter, r *http.Request) {
	log.Print("ricerca della scheda in corso")
	attesa := time.NewTimer(4 * time.Second)
	defer attesa.Stop()
	select {
	case <-attesa.C:
		fmt.Fprintln(w, "Titolo: Reti")
	case <-r.Context().Done():
		return
	}
}

func avvia() error {
	segnale, stop := signal.NotifyContext(context.Background(), os.Interrupt, syscall.SIGTERM)
	defer stop()
	ln, err := net.Listen("tcp", "127.0.0.1:0")
	if err != nil {
		return err
	}
	mux := http.NewServeMux()
	mux.HandleFunc("/scheda", scheda)
	srv := &http.Server{Handler: mux, ReadHeaderTimeout: 3 * time.Second}
	log.Printf("Apri http://%s/scheda", ln.Addr())
	return serviFinoA(segnale, srv, ln, 10*time.Second)
}

func main() {
	if err := avvia(); err != nil {
		log.Fatal(err)
	}
}
```

### Prova in due finestre

1. Compila il modulo con `go build -o catalogo.exe .` e avvia il binario con `.\catalogo.exe` in PowerShell (su Linux/macOS: `go build -o catalogo .`, poi `./catalogo`). Usando direttamente il binario mandi il segnale al servizio, non a un comando di build.
2. Apri l'URL stampato in un browser. Quando nel terminale compare **ricerca della scheda in corso**, premi Ctrl+C **nel terminale del server**, una volta.
3. La richiesta già partita riceve `Titolo: Reti`; il processo poi termina. Una nuova connessione a quella porta, una volta chiuso il listener, non viene accettata.
4. Per confrontare i due esiti, cambia il budget da dieci secondi a uno, ricompila e ripeti premendo Ctrl+C all'inizio della ricerca. Il tempo non basta: la ricetta chiude la connessione, il client non riceve la scheda completa e il processo segnala la scadenza.

## Cosa aspettare prima di uscire

Quando parte `Shutdown`, `Serve` restituisce `http.ErrServerClosed`: è atteso **anche se un handler sta ancora lavorando**. Attendi quindi il risultato di `Shutdown` prima di uscire da `main` o chiudere un pool usato dagli handler. Un errore di ascolto o di servizio non è invece una conclusione normale e va restituito.

Se scade il budget, è **l'attesa** a terminare: `Shutdown` non uccide una goroutine. La politica dell'esempio è chiamare `Close` sulle connessioni HTTP e segnalare l'errore. Il lavoro che ignora la cancellazione può proseguire finché resta vivo il processo. Worker indipendenti e connessioni prese in carico dall'applicazione (per esempio WebSocket dopo un *hijack*) richiedono un proprio meccanismo di arresto e attesa.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Fermare un server HTTP|Funzione da copiare: attendere gli handler e gestire la scadenza]]
- [[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|Come si propaga la cancellazione]]
- [[Programmazione/Go/Pagine/Servizi HTTP e JSON in Go|Contratto HTTP: handler, client e timeout]]

## Fonti

- [Go: Server.Shutdown](https://pkg.go.dev/net/http#Server.Shutdown) e [Server.Close](https://pkg.go.dev/net/http#Server.Close).
- [Go: signal.NotifyContext](https://pkg.go.dev/os/signal#NotifyContext) e [comportamento su Windows](https://pkg.go.dev/os/signal#hdr-Windows). Ctrl+C è la prova da terminale; la chiusura della sessione Windows non garantisce tutto il tempo richiesto dall'applicazione.
