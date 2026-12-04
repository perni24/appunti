---
date: 2026-11-30
title: "Go - Slice e mappe"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: base
tags: [go, promemoria, collezioni]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Array e slice in Go|Array e slice in Go]]"
  - "[[Programmazione/Go/Pagine/Mappe in Go|Mappe in Go]]"
---

# Go - Slice e mappe

## Aggiungere elementi a una slice

Dentro una funzione. Conserva il risultato di `append`; usa `...` per aggiungere gli elementi di un'altra slice.

```go
titoli := []string{"Reti"}
titoli = append(titoli, "Sistemi")
altri := []string{"Go", "SQL"}
titoli = append(titoli, altri...)
```

## Modificare una copia senza toccare l'originale

Dentro una funzione, con `slices` (Go 1.21+). `originale[:2]` è una vista, `slices.Clone` crea una copia degli elementi. Con slice di slice la copia è superficiale.

```go
originale := []int{10, 20, 30}
copia := slices.Clone(originale[:2])
copia[0] = 99
// originale: [10 20 30]; copia: [99 20]
```

## Distinguere chiave assente e valore zero

Dentro una funzione, con `fmt`. Inizializza la mappa prima di scrivere.

```go
copie := map[string]int{"Reti": 0}
n, ok := copie["Reti"]
fmt.Println(n, ok) // 0 true
delete(copie, "Reti")
n, ok = copie["Reti"]
fmt.Println(n, ok) // 0 false
```

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Array e slice in Go|Array e slice in Go]]
- [[Programmazione/Go/Pagine/Mappe in Go|Mappe in Go]]

## Fonti

- [Libreria standard: slices.Clone](https://pkg.go.dev/slices#Clone)
