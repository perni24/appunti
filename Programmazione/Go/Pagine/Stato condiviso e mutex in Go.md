---
date: 2026-11-30
title: "Stato condiviso e mutex in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, mutex, sincronizzazione, data-race]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Goroutine, canali e select in Go|Goroutine, canali e select in Go]]"
  - "[[Programmazione/Go/Pagine/Struct e puntatori in Go|Struct e puntatori in Go]]"
related: []
---

# Stato condiviso e mutex in Go

## Sintesi

Due goroutine che accedono alla stessa variabile senza sincronizzazione, almeno una in scrittura, possono produrre una **data race**. Un `sync.Mutex` fa entrare una goroutine per volta nella sezione protetta. Un `sync.WaitGroup` risponde a una domanda diversa: «hanno finito tutte?». Aspettare alla fine non rende sicuri gli accessi avvenuti nel frattempo.

## Esempio: prestare l'ultima copia

```go
package main

import (
	"fmt"
	"sync"
)

type Scaffale struct {
	mu    sync.Mutex
	copie int
}

func (s *Scaffale) Presta() bool {
	s.mu.Lock()
	defer s.mu.Unlock()
	if s.copie == 0 {
		return false
	}
	s.copie--
	return true
}

func (s *Scaffale) Rimaste() int {
	s.mu.Lock()
	defer s.mu.Unlock()
	return s.copie
}

func main() {
	s := &Scaffale{copie: 1}
	var wg sync.WaitGroup
	var esiti [3]bool
	for i := range esiti {
		wg.Add(1)
		go func(i int) {
			defer wg.Done()
			esiti[i] = s.Presta()
		}(i)
	}
	wg.Wait()

	prestiti := 0
	for _, ok := range esiti {
		if ok {
			prestiti++
		}
	}
	fmt.Println("prestiti:", prestiti)
	fmt.Println("rimaste:", s.Rimaste())
}
```

```text
prestiti: 1
rimaste: 0
```

Non sappiamo **chi** otterrà la copia, ma sappiamo **quanti** prestiti riusciranno. Il controllo e il decremento sono sotto lo stesso lock: nessun altro può osservare la copia disponibile e prenderla tra le due operazioni. Ogni goroutine scrive in un elemento diverso di `esiti` e il chiamante legge solo dopo `Wait`. `Add(1)` avviene prima di avviarla, così il lavoro risulta registrato prima dell'attesa.

## Come controllare gli accessi

Con il programma in `main.go`, dalla radice del modulo eseguilo con il rilevatore attivo:

```sh
go run -race .
```

Se il progetto ha test che esercitano percorsi concorrenti, strumenta anche quelli:

```sh
go test -race ./...
```

Il rapporto di una race indica gli accessi in conflitto e le rispettive pile di chiamate. Cerca il dato comune e quale meccanismo dovrebbe proteggerlo. Nessuna segnalazione significa che **nelle esecuzioni osservate** il rilevatore non ha trovato una race, non che il programma sia corretto per ogni sequenza possibile. Su Windows il rilevatore richiede una piattaforma supportata, cgo e un compilatore C compatibile con MinGW-w64.

## Errori comuni

- **Proteggere separatamente verifica e modifica:** leggere `Rimaste()` e poi decrementare sotto un secondo lock non rende atomica la prenotazione. Si può avere un errore logico anche senza una data race.
- **Copiare lo scaffale dopo il primo uso:** copieresti anche il mutex, che non va copiato dopo l'uso. Condividi `*Scaffale` e usa receiver a puntatore. Anche le letture concorrenti con scritture devono rispettare lo stesso lock.
- **Attendere mantenendo il lock:** se la goroutine attesa ha bisogno dello stesso mutex, nessuna delle due procede. Tieni nella sezione critica solo il lavoro sullo stato protetto; per trasferire il risultato a un altro componente valuta un canale.

## Collegamenti

- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Mutex e stato condiviso|Promemoria: aggiornare e copiare una mappa sotto lock]]
- [[Programmazione/Go/Pagine/Goroutine, canali e select in Go|Scambiare messaggi invece di condividere un dato]]
- [[Programmazione/Go/Pagine/Metodi, receiver e interfacce in Go|Receiver a puntatore]]

## Fonti

- [Libreria standard: Mutex e WaitGroup](https://pkg.go.dev/sync)
- [Go: uso, requisiti e limiti del race detector](https://go.dev/doc/articles/race_detector)
