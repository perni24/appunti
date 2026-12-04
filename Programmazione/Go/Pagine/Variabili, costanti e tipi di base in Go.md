---
date: 2026-11-28
title: "Variabili, costanti e tipi di base in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: base
tags: [go, tipi, variabili]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Dal modulo al primo eseguibile Go|Dal modulo al primo eseguibile Go]]"
related:
  - "[[Programmazione/Go/Pagine/Condizioni, cicli e funzioni in Go|Condizioni, cicli e funzioni in Go]]"
---

# Variabili, costanti e tipi di base in Go

## Sintesi

Ogni variabile ha un tipo anche quando non lo scrivi. Usa `var` se vuoi partire dal valore zero di un tipo, `:=` per dichiarare e inizializzare una variabile dentro una funzione, `=` per assegnare a una variabile esistente e `const` per un valore costante. Il valore zero è `0` per i numeri, `false` per i booleani e `""` per le stringhe.

## Esempio: da minuti a ore

Usa questo `main.go` al posto del primo programma ed esegui `go run .`:

```go
package main

import "fmt"

func main() {
	const minutiPerOra = 60
	var totale int
	totale += 35
	totale += 55

	oreIntere := totale / minutiPerOra
	oreDecimali := float64(totale) / minutiPerOra
	fmt.Printf("%d minuti: ore intere=%d, ore decimali=%.1f\n", totale, oreIntere, oreDecimali)
}
```

Risultato: `90 minuti: ore intere=1, ore decimali=1.5`. Nella prima divisione `totale` è un `int`: il risultato resta intero e perde la parte frazionaria. Nella seconda converti **prima** il numeratore in `float64`; la costante numerica senza tipo esplicito `60` è rappresentabile anche come `float64`. Il tipo di `oreDecimali` è dunque `float64`, non «un numero qualunque».

## Errori comuni

- `float64(totale / minutiPerOra)` converte **dopo** la divisione intera. Con gli stessi dati restituisce `1.0`, non `1.5`, se stampato con `%.1f`.
- Una variabile `int` non si somma direttamente a una variabile `float64`. L'adattamento della costante nell'esempio non è una conversione implicita generale fra variabili.
- `:=` deve introdurre nel blocco almeno una nuova variabile con un nome diverso da `_`. Per aggiornare solo `totale` usa `=` o `+=`.

## Collegamenti

- [[Programmazione/Go/Pagine/Costanti tipizzate e iota in Go|Numerare costanti tipizzate senza confondere zero con uno stato valido]]
- [[Programmazione/Go/Pagine/Tipi definiti e alias in Go|Perché un numero letterale e una variabile intera non sono sempre intercambiabili]]
- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Convertire interi e testo|Promemoria: leggere un intero decimale o formattarlo come testo]]
- [[Programmazione/Go/Pagine/Condizioni, cicli e funzioni in Go|Usare valori e tipi in una funzione]]

## Fonti

- [Specifica di Go: dichiarazioni brevi](https://go.dev/ref/spec#Short_variable_declarations)
- [Specifica di Go: operatori aritmetici](https://go.dev/ref/spec#Arithmetic_operators)
