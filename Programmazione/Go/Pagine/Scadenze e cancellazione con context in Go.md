---
date: 2026-11-30
title: "Scadenze e cancellazione con context in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, context, cancellazione, timeout]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Goroutine, canali e select in Go|Goroutine, canali e select in Go]]"
  - "[[Programmazione/Go/Pagine/Gestione e wrapping degli errori in Go|Gestione e wrapping degli errori in Go]]"
related: []
---

# Scadenze e cancellazione con context in Go

## Sintesi

Un `context.Context` accompagna un'operazione e il lavoro che ne dipende. Il chiamante può annullarla, oppure fissare una scadenza. In entrambi i casi il contesto **segnala** che bisogna fermarsi: non interrompe da solo una goroutine, una lettura o una chiamata che lo ignora.

## Esempio: aspettare una scheda senza restare bloccati

```go
package main

import (
	"context"
	"errors"
	"fmt"
	"io"
)

func attendi(ctx context.Context, schede <-chan string) (string, error) {
	select {
	case scheda, ok := <-schede:
		if !ok {
			return "", io.EOF
		}
		return scheda, nil
	case <-ctx.Done():
		return "", ctx.Err()
	}
}

func main() {
	radice := context.Background()
	richiesta, annulla := context.WithCancel(radice)
	schede := make(chan string)
	esito := make(chan error)
	go func() {
		_, err := attendi(richiesta, schede)
		esito <- err
	}()
	annulla()
	fmt.Println("annullata:", errors.Is(<-esito, context.Canceled))

	scaduta, rilascia := context.WithTimeout(radice, 0)
	defer rilascia()
	_, err := attendi(scaduta, schede)
	fmt.Println("tempo esaurito:", errors.Is(err, context.DeadlineExceeded))
}
```

```text
annullata: true
tempo esaurito: true
```

Nessuno invia su `schede`: con `select` l'attesa può finire lo stesso. `annulla()` funziona anche se la goroutine non ha ancora raggiunto il `select`, perché il segnale rimane chiuso. Ricevere su `esito` attende la risposta effettiva. Il timeout zero è intenzionale: dimostra la scadenza senza aspettare l'orologio. Con un canale dati chiuso, invece, l'operazione può terminare normalmente con `io.EOF`.

## Portare la cancellazione fino al lavoro reale

- Passa `ctx` come primo argomento lungo la catena. In un handler usa il contesto della richiesta; ripartire da `context.Background()` nel livello database scollegherebbe la query dal chiamante. Usa un'API che lo accetti, per esempio `QueryContext`.
- `WithTimeout` esprime una durata; `WithDeadline` un istante assoluto. Un figlio non estende la scadenza del padre: la prima cancellazione applicabile ha effetto. Annullare il figlio non annulla il padre. Chi crea il contesto derivato deve chiamare la funzione di cancellazione per rilasciare le risorse, anche sul percorso di successo.
- Se scrivi un ciclo di calcolo, controlla `ctx.Err()` a intervalli sensati. Se attendi un canale, includi `<-ctx.Done()` nel `select`. Se invece invochi una funzione bloccante senza supporto alla cancellazione, avvolgerla in una goroutine fa smettere di aspettare **il chiamante**, non necessariamente il lavoro sottostante.
- Se dati e cancellazione sono già pronti, nessuno dei due rami ha priorità. L'output qui è deterministico perché il canale dati è aperto ma senza mittenti.

## Collegamenti

- [[Programmazione/Go/Pagine/Testare tempo e cancellazione con synctest in Go|Provare la lettura subito prima e al momento della scadenza]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Elaborare un lotto con un worker pool|Interrompere il lotto e attendere i worker]]
- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Pagine/Istanti, durate e fusi orari in Go|Distinguere un istante di scadenza da una durata]]
- [[Programmazione/Go/Pagine/Goroutine, canali e select in Go|Attendere dati e segnali con select]]
- [[Programmazione/Go/Pagine/Gestione e wrapping degli errori in Go|Riconoscere gli esiti con errors.Is]]

## Fonti

- [Libreria standard: context e contratti di cancellazione](https://pkg.go.dev/context)
- [Go: usare context tra più goroutine](https://go.dev/blog/context)
