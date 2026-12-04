---
date: 2026-11-28
title: "Array e slice in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: base
tags: [go, array, slice]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Variabili, costanti e tipi di base in Go|Variabili, costanti e tipi di base in Go]]"
related:
  - "[[Programmazione/Go/Pagine/Struct e puntatori in Go|Struct e puntatori in Go]]"
---

# Array e slice in Go

## Sintesi

Un array `[4]int` contiene esattamente quattro interi: la lunghezza fa parte del tipo e l'assegnazione copia gli elementi. Una slice `[]int` descrive invece una porzione di un array sottostante. Assegnare una slice copia la vista, **non** gli elementi. Scegli un array per una dimensione fissa che ha significato nel tipo; usa una slice per lavorare su una sequenza di lunghezza variabile.

## Esempio: due append, due risultati diversi

Sostituisci `main.go` nel modulo di prova ed esegui `go run .`. Prima di leggere l'output, prova a prevedere quale `append` cambia l'ultimo elemento di `base`.

```go
package main

import "fmt"

func main() {
	base := [4]int{10, 20, 30, 40}
	copia := base
	vista := base[1:3]
	fmt.Println("lunghezza e capacita:", len(vista), cap(vista))

	estesa := append(vista, 99)
	fmt.Println("vista ed estesa:", vista, estesa)
	fmt.Println("array e copia:", base, copia)

	limitata := vista[:len(vista):len(vista)]
	separata := append(limitata, 77)
	separata[0] = 88
	fmt.Println("dopo il distacco:", base, separata)
}
```

```text
lunghezza e capacita: 2 3
vista ed estesa: [20 30] [20 30 99]
array e copia: [10 20 30 99] [10 20 30 40]
dopo il distacco: [10 20 30 99] [88 30 77]
```

`base[1:3]` include gli indici 1 e 2. La sua **lunghezza** è 2, ma dal primo elemento della vista alla fine dell'array c'è spazio per 3 elementi. Il primo `append` riusa quell'array: scrive `99` al posto di `40` e restituisce una vista più lunga. La vecchia `vista` ha ancora lunghezza 2.

Nella forma a tre indici `s[inizio:fine:massimo]`, la capacità diventa `massimo - inizio`. Qui `limitata` ha capacità 2 ed è già piena: per aggiungere `77` serve un nuovo array. Solo **dopo quella aggiunta** cambiare `separata[0]` non modifica più `base`.

## Errori comuni

- **Indicizzare fino a `cap`:** `vista[2]` non è accessibile quando `len(vista) == 2`, anche se l'array ha spazio. Un indice deve essere inferiore alla lunghezza.
- **Scambiare il limite di capacità per una copia:** prima dell'`append`, `limitata[0]` e `vista[0]` indicano ancora lo stesso elemento. Per una copia immediata degli interi usa `dst := make([]int, len(vista))` e poi `copy(dst, vista)`.
- **Prevedere di quanto crescerà la capacità:** puoi contare sul distacco quando lo spazio non basta, non su uno specifico fattore di crescita. Conserva sempre il valore restituito da `append`. Una slice `nil` ha lunghezza e capacità zero ed è già utilizzabile con `append`.

## Collegamenti

- [[Programmazione/Go/Pagine/Diagnosticare la memoria trattenuta in Go|Quando una sottoslice conserva un array molto più grande]]
- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Ordinare e cercare in una slice|Promemoria: ordinamento stabile, ricerca binaria e inserimento]]
- [[Programmazione/Go/Pagine/Struct e puntatori in Go|Cosa viene copiato quando una slice è il campo di una struct]]

## Fonti

- [Specifica Go: espressioni di slicing](https://go.dev/ref/spec#Slice_expressions)
- [Go Blog: array sottostante, lunghezza e capacità](https://go.dev/blog/slices-intro)
