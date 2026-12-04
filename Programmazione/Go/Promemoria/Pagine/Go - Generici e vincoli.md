---
date: 2026-11-30
title: "Go - Generici e vincoli"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, generici, vincoli]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Generici e vincoli di tipo in Go|Generici e vincoli di tipo in Go]]"
---

# Go - Generici e vincoli

Scegli il vincolo in base a ciò che il codice deve fare con `T`. I tre snippet sono funzioni di package indipendenti, senza import.

## Leggere il primo elemento: any

Non servono confronti: il tipo di ritorno è lo stesso degli elementi. `Primo([]int{0})` restituisce `0, true`; `Primo([]int{})` restituisce `0, false`. Con il solo `nil` specifica il tipo: `Primo[int](nil)`.

```go
func Primo[T any](valori []T) (T, bool) {
	if len(valori) == 0 {
		var zero T
		return zero, false
	}
	return valori[0], true
}
```

## Eliminare i duplicati mantenendo l'ordine: comparable

Gli elementi diventano chiavi della mappa; perciò `any` non basta come vincolo. `Unici([]string{"B", "A", "B"})` restituisce `[]string{"B", "A"}`: conserva la prima occorrenza, senza modificare l'input. Una slice come `[]byte` non può fare da chiave.

```go
func Unici[T comparable](valori []T) []T {
	visti := make(map[T]struct{}, len(valori))
	out := make([]T, 0, len(valori))
	for _, v := range valori {
		if _, ok := visti[v]; ok {
			continue
		}
		visti[v] = struct{}{}
		out = append(out, v)
	}
	return out
}
```

## Sommare conservando un tipo definito: ~

Qui `+` deve essere valido per ogni tipo ammesso. Con `type Punti int`, la chiamata `Somma([]Punti{2, 3})` restituisce un `Punti` di valore 5. Il vincolo ammette solo tipi con sottostante `int` o `int64`, non tutti i numeri.

```go
func Somma[T ~int | ~int64](valori []T) T {
	var totale T
	for _, v := range valori {
		totale += v
	}
	return totale
}
```

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Generici e vincoli di tipo in Go|Teoria: vincoli, inferenza e limite delle chiavi di tipo interfaccia]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Slice e mappe|Operazioni su slice e mappe]]

## Fonti

- [Specifica Go: vincoli di tipo](https://go.dev/ref/spec#Type_constraints)
- [Go: quali tipi soddisfano comparable](https://go.dev/blog/comparable)
