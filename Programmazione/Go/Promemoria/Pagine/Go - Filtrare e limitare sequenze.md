---
date: 2026-12-01
title: "Go - Filtrare e limitare sequenze"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, iteratori]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Iteratori e range su funzioni in Go|Iteratori e range su funzioni in Go]]"
---

# Go - Filtrare e limitare sequenze

Go 1.23+. Le tre ricette richiedono `import "iter"`. Per usarle con una slice, aggiungi `"slices"` e passa `slices.Values(titoli)`.

## Filtrare senza costruire una slice

```go
func filtra[V any](src iter.Seq[V], tieni func(V) bool) iter.Seq[V] {
	return func(yield func(V) bool) {
		for v := range src {
			if tieni(v) && !yield(v) {
				return
			}
		}
	}
}
```

`tieni(v) == false` scarta **un valore**; `yield(v) == false` termina **tutta la visita**. Il predicato non viene chiamato finché non inizi a consumare la sequenza.

## Prendere i primi N senza leggere il successivo

```go
func primi[V any](src iter.Seq[V], n int) iter.Seq[V] {
	return func(yield func(V) bool) {
		if n <= 0 {
			return
		}
		rimasti := n
		for v := range src {
			if !yield(v) {
				return
			}
			rimasti--
			if rimasti == 0 {
				return
			}
		}
	}
}
```

`for titolo := range primi(seq, 3)` visita al massimo tre elementi di `seq`. Con zero non avvia la sorgente. Il contatore è locale a ogni visita: non rende monouso una sorgente ripetibile.

## Confrontare due sequenze nello stesso ordine

```go
func stessoOrdine[V comparable](a, b iter.Seq[V]) bool {
	next, stop := iter.Pull(b)
	defer stop()
	for x := range a {
		y, ok := next()
		if !ok || x != y {
			return false
		}
	}
	_, altro := next()
	return !altro
}
```

Usa due sorgenti indipendenti. L'ultimo `next()` distingue sequenze uguali da una seconda sequenza più lunga; `defer stop()` la ferma anche se il primo confronto fallisce. Con due sequenze infinite identiche il confronto non termina.

## Collegamenti

- [[Programmazione/Go/Pagine/Iteratori e range su funzioni in Go|Teoria: firme di Seq e Seq2 e contratto di yield]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Passare callback e catturare variabili|Passare predicati e catturare stato]]

## Fonti

- [Go: iter.Seq e iter.Pull](https://pkg.go.dev/iter#Pull); [Go: slices.Values](https://pkg.go.dev/slices#Values).
