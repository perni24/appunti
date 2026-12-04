---
date: 2026-11-30
title: "Go - Ordinare e cercare in una slice"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, slice, ordinamento, ricerca]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Array e slice in Go|Array e slice in Go]]"
  - "[[Programmazione/Go/Pagine/Mappe in Go|Mappe in Go]]"
---

# Go - Ordinare e cercare in una slice

Ricette di package con la libreria standard di Go 1.21 o successivo. Prima scegli se l'ordine deve cambiare anche per il chiamante: le funzioni di ordinamento di `slices` modificano gli elementi sul posto.

## Ordinare i titoli senza modificare l'originale

Import: `slices`. La copia basta per una slice di stringhe. L'ordine è quello di confronto delle stringhe Go, non un ordine alfabetico specifico per la lingua italiana.

```go
func titoliOrdinati(titoli []string) []string {
	out := slices.Clone(titoli)
	slices.Sort(out)
	return out
}
```

## Ordinare per quantità mantenendo l'ordine dei pari

Import: `cmp` e `slices`. Il confronto con gli argomenti invertiti mette prima le quantità maggiori. Se due scorte hanno la stessa quantità, l'ordinamento stabile le lascia nell'ordine in cui sono arrivate.

```go
type Scorta struct {
	Titolo string
	Copie  int
}

func ordinaPerCopie(scorte []Scorta) {
	slices.SortStableFunc(scorte, func(a, b Scorta) int {
		return cmp.Compare(b.Copie, a.Copie)
	})
}
```

## Cercare un titolo o inserirlo nel punto giusto

Import: `slices`. **Precondizione:** titoli già in ordine crescente, come il risultato di `titoliOrdinati`. `BinarySearch` restituisce l'indice della prima occorrenza oppure il punto di inserimento, anche `len(titoli)` se il titolo va in fondo.

```go
func inserisciSeAssente(titoli []string, titolo string) []string {
	i, trovato := slices.BinarySearch(titoli, titolo)
	if trovato {
		return titoli
	}
	return slices.Insert(titoli, i, titolo)
}
```

Usa `titoli = inserisciSeAssente(titoli, "Reti")`: l'inserimento può riutilizzare l'array o allocarne uno nuovo. Non rimuove duplicati preesistenti. Per cercare una sola volta in dati non ordinati, `slices.Index` non richiede di cambiare l'ordine.

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Array e slice in Go|Teoria: slice, copie e array sottostante]]
- [[Programmazione/Go/Pagine/Mappe in Go|Esempio: ordinare le chiavi di una mappa per stamparla]]

## Fonti

- [Libreria standard: slices.SortStableFunc](https://pkg.go.dev/slices#SortStableFunc)
- [Libreria standard: slices.BinarySearch](https://pkg.go.dev/slices#BinarySearch)
