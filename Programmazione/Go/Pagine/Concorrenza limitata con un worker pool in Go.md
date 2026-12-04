---
date: 2026-12-01
title: "Concorrenza limitata con un worker pool in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, concorrenza, goroutine, canali, context]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Goroutine, canali e select in Go|Goroutine, canali e select in Go]]"
  - "[[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|Scadenze e cancellazione con context in Go]]"
  - "[[Programmazione/Go/Pagine/Stato condiviso e mutex in Go|Stato condiviso e mutex in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Elaborare un lotto con un worker pool|Go - Elaborare un lotto con un worker pool]]"
---

# Concorrenza limitata con un worker pool in Go

## Sintesi

Hai mille schede da consultare, ma vuoi tenere aperte al massimo due letture per volta. Con un **worker pool** avvii due goroutine una volta sola: ogni worker prende un indice, elabora la scheda e poi torna a ricevere. Se entrambe sono occupate, il mittente aspetta. Le altre 998 schede non richiedono 998 goroutine in attesa.

Il limite è sul **numero di lavori contemporanei**, non sulle richieste al secondo. Se ogni lettura dura pochissimo, anche due soli worker possono superare una quota oraria. Se più chiamanti avviano pool distinti, il limite vale per ciascun lotto, non per l'intero processo.

## Seguire tre schede con due worker

| Momento | Cosa succede |
| --- | --- |
| Il chiamante invia gli indici 0 e 1 | Ciascun indice è consegnato a un solo worker. Il canale non ha buffer; l'indice 2 resta da inviare finché un worker non è libero. |
| La scheda 1 finisce prima della 0 | Il worker scrive nello slot 1 e può ricevere la 2. L'ordine di fine non obbliga a riordinare nulla. |
| Non ci sono altri indici | Il mittente chiude il canale. I worker completano le chiamate già iniziate e terminano. Il chiamante legge la slice solo dopo `Wait`. |
| Una lettura fallisce oppure il chiamante annulla | Il pool segnala lo stop agli altri worker, interrompe l'invio e aspetta che le callback in corso ritornino. Niente slice parziale: il chiamante riceve la causa dell'arresto. |

Una slice di risultati di lunghezza fissa evita un mutex **in questo caso**: ogni indice viene assegnato una sola volta e nessuno esegue `append`. Non protegge una mappa, un contatore o altri dati che le callback decidono di condividere.

## Esempio: trovare i titoli nell'ordine richiesto

In un modulo Go 1.22+ affianca questo `main.go` al file `pool.go` del [[Programmazione/Go/Promemoria/Pagine/Go - Elaborare un lotto con un worker pool|promemoria operativo]]. La mappa è di sola lettura e sostituisce il catalogo remoto: l'esempio si esegue senza rete. In produzione, la chiamata HTTP o SQL deve ricevere lo stesso `ctx`.

```go
package main

import (
	"context"
	"errors"
	"fmt"
)

func main() {
	catalogo := map[string]string{"42": "Reti", "7": "Sistemi", "9": "Algoritmi"}
	assente := errors.New("scheda assente")
	leggi := func(ctx context.Context, id string) (string, error) {
		if err := ctx.Err(); err != nil {
			return "", err
		}
		titolo, ok := catalogo[id]
		if !ok {
			return "", assente
		}
		return titolo, nil
	}

	ctx := context.Background()
	titoli, err := elaboraLotto(ctx, []string{"9", "42", "7", "42"}, 2, leggi)
	if err != nil {
		panic(err)
	}
	fmt.Println("titoli:", titoli)
	parziali, err := elaboraLotto(ctx, []string{"42", "X", "7"}, 2, leggi)
	fmt.Println("scheda assente:", errors.Is(err, assente), "| nessun risultato:", parziali == nil)
}
```

Con `go run .`:

```text
titoli: [Algoritmi Reti Sistemi Reti]
scheda assente: true | nessun risultato: true
```

Il doppio `42` è intenzionale: il pool elabora **posizioni** e non elimina i duplicati. L'output è ripetibile, ma non specifica quale worker abbia letto ogni scheda.

## Cancellazione e limiti

- **Annullare non equivale ad aspettare.** Il contesto notifica lo stop; il `WaitGroup` permette di restituire solo dopo l'uscita dei worker. Se una callback è bloccata in un'API che ignora il contesto, anche il pool può restare in attesa.
- **Non promettere uno stop istantaneo.** Invio e cancellazione possono diventare pronti insieme. Il worker ricontrolla il contesto prima della callback, ma il segnale può arrivare subito dopo: anche il lavoro deve cooperare. Se più errori competono, la causa conservata non è necessariamente quella dell'input con indice minore.
- **Scartare i risultati non è un rollback.** Una scrittura su disco o una richiesta già accettata da un servizio non viene annullata. Per conservare gli esiti parziali occorre un contratto diverso, per esempio un risultato e un errore per posizione.
- **Un canale con buffer non crea altri worker.** Aumenta il numero di lavori che possono aspettare già consegnati, non il numero di callback attive. Qui il lotto e l'output risiedono comunque in memoria; per un flusso senza fine serve un consumatore dei risultati.

## Collegamenti

- [[Programmazione/Go/Pagine/Rate limiting lato client in Go|Limitare anche le partenze al secondo, non solo il numero dei worker]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Elaborare un lotto con un worker pool|Pool copiabile e test di cancellazione durante un lavoro]]
- [[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|Propagare il segnale fino al lavoro reale]]
- [[Programmazione/Go/Pagine/Stato condiviso e mutex in Go|Attendere le goroutine e proteggere lo stato condiviso]]

## Fonti

- [Go: pipeline con un numero fisso di worker](https://go.dev/blog/pipelines#bounded-parallelism).
- [Go: context.WithCancelCause](https://pkg.go.dev/context#WithCancelCause) e [sync.WaitGroup](https://pkg.go.dev/sync#WaitGroup).
