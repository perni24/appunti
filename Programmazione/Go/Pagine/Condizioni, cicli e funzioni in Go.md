---
date: 2026-11-28
title: "Condizioni, cicli e funzioni in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: base
tags: [go, funzioni, controllo-di-flusso]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Variabili, costanti e tipi di base in Go|Variabili, costanti e tipi di base in Go]]"
related: []
---

# Condizioni, cicli e funzioni in Go

## Sintesi

Una funzione può restituire più valori. Qui il primo è la disponibilità aggiornata; il secondo indica se è stata accettata la richiesta. Il chiamante può così distinguere «richiesta respinta» da «richiesta accettata che ha esaurito i posti».

## Esempio: prenotare posti

Sostituisci `main.go` nel modulo di prova ed esegui `go run .`:

```go
package main

import "fmt"

func prenota(disponibili, richiesti int) (int, bool) {
	if richiesti <= 0 || richiesti > disponibili {
		return disponibili, false
	}
	return disponibili - richiesti, true
}

func main() {
	disponibili := 4
	for richiesti := 1; richiesti <= 3; richiesti++ {
		residui, ok := prenota(disponibili, richiesti)
		fmt.Printf("richiesti=%d residui=%d accettata=%t\n", richiesti, residui, ok)
		disponibili = residui
	}
}
```

```text
richiesti=1 residui=3 accettata=true
richiesti=2 residui=1 accettata=true
richiesti=3 residui=1 accettata=false
```

La guardia `if` esce subito sui casi non validi e non consuma posti. Nel `for` l'inizializzazione avviene una sola volta; la condizione si verifica prima di ogni giro e `richiesti++` si esegue dopo il corpo. `||` significa «oppure»: basta che una delle due condizioni sia vera.

## Prevedere i casi limite

- `prenota(4, 4)` restituisce `0, true`. Verificare soltanto `residui > 0` confonderebbe il tutto esaurito con un rifiuto.
- `prenota(4, 0)` restituisce `4, false`. Il booleano basta se al chiamante interessa solo l'esito; se deve distinguere più cause di errore, questo contratto non le comunica.
- I parametri `int` sono passati per valore: cambiare la variabile locale nella funzione non aggiornerebbe `disponibili` in `main`. È l'assegnazione `disponibili = residui` a conservare l'effetto per il giro successivo.

## Collegamenti

- [[Programmazione/Go/Pagine/Funzioni come valori, callback e closure in Go|Passare una funzione senza chiamarla e restituire una closure]]
- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Pagine/Variabili, costanti e tipi di base in Go|Dichiarazione e assegnazione delle variabili]]

## Fonti

- [Specifica di Go: dichiarazione delle funzioni](https://go.dev/ref/spec#Function_declarations)
- [Specifica di Go: ciclo for](https://go.dev/ref/spec#For_statements)
