---
date: 2026-11-30
title: "Goroutine, canali e select in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, goroutine, canali, concorrenza]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Condizioni, cicli e funzioni in Go|Condizioni, cicli e funzioni in Go]]"
related:
  - "[[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|Scadenze e cancellazione con context in Go]]"
---

# Goroutine, canali e select in Go

## Sintesi

`go f()` avvia una goroutine: il chiamante prosegue senza aspettarne la fine. Un canale permette di scambiare valori e coordinare le due parti. Prima di avviare una goroutine, chiediti **come terminerà se nessuno vuole più il suo risultato**. Un invio su un canale senza buffer resta bloccato finché qualcuno non riceve.

## Esempio: il lettore vuole solo il primo titolo

Il produttore invia i titoli su `uscita`; il lettore può dirgli di fermarsi chiudendo `stop`. Un terzo segnale, `finito`, permette al lettore di aspettare davvero la fine: chiedere di fermarsi e sapere che il lavoro è finito sono due cose diverse.

```go
package main

import "fmt"

func pubblica(titoli []string, uscita chan<- string, stop <-chan struct{}) {
	defer close(uscita)
	for _, titolo := range titoli {
		select {
		case uscita <- titolo:
		case <-stop:
			return
		}
	}
}

func main() {
	uscita := make(chan string)
	stop := make(chan struct{})
	finito := make(chan struct{})
	go func() {
		defer close(finito)
		pubblica([]string{"Reti", "Sistemi", "Algoritmi"}, uscita, stop)
	}()

	fmt.Println("primo:", <-uscita)
	close(stop)
	<-finito
	_, aperto := <-uscita
	fmt.Println("canale ancora aperto:", aperto)
}
```

```text
primo: Reti
canale ancora aperto: false
```

Dopo il primo titolo il lettore attende su `finito`: non è disponibile per un altro invio. Chiudere `stop` rende possibile l'altro ramo del `select`. Il produttore ritorna e chiude `uscita` prima che venga chiuso `finito`. Senza interruzione anticipata, il lettore potrebbe usare `for titolo := range uscita` fino alla chiusura.

## Regole per leggere e chiudere

- `chan<- string` permette di inviare, `<-chan string` di ricevere. Qui il produttore chiude il canale dati perché è l'unico a sapere che gli invii sono finiti. Con più produttori, coordina la chiusura **una sola volta, dopo l'ultimo invio**. Inviare dopo la chiusura o chiudere due volte provoca un panic.
- Un buffer assorbe temporaneamente la differenza di velocità: `make(chan string, 2)` consente due invii senza un ricevente pronto, il terzo deve aspettare se il buffer è pieno. Dopo `close` i valori già nel buffer sono ancora leggibili; solo a buffer esaurito `v, ok := <-ch` restituisce il valore zero e `false`.
- `select` sceglie tra le operazioni pronte, non dà priorità al primo `case`. Se nessuna è pronta aspetta, salvo un ramo `default`. Un canale `nil` disabilita il relativo ramo: nell'esempio `pubblica(titoli, uscita, nil)` serve un lettore che consumi tutto. Aggiungere `default` in un ciclo non è una soluzione all'attesa: può far girare la CPU senza lavoro.

## Collegamenti

- [[Programmazione/Go/Pagine/Concorrenza limitata con un worker pool in Go|Più worker sullo stesso canale di lavoro]]
- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|Propagare l'interruzione a più operazioni con context]]

## Fonti

- [Specifica Go: come viene scelto un ramo di select](https://go.dev/ref/spec#Select_statements)
- [Go: pipeline, chiusura dei canali e interruzione anticipata](https://go.dev/blog/pipelines)
