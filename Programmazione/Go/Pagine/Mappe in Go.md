---
date: 2026-11-28
title: "Mappe in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: base
tags: [go, mappe, collezioni]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Condizioni, cicli e funzioni in Go|Condizioni, cicli e funzioni in Go]]"
  - "[[Programmazione/Go/Pagine/Array e slice in Go|Array e slice in Go]]"
related: []
---

# Mappe in Go

## Sintesi

Una `map[K]V` associa una chiave a un valore. Usala per rispondere a «quante copie ha questo titolo?» senza cercarlo in una lista. La scelta importante è se **assente** e **presente con valore zero** debbano significare la stessa cosa. In un catalogo, un libro esaurito non è un libro sconosciuto.

## Esempio: esaurito o fuori catalogo?

Questo `main.go` stampa prima due ricerche, poi l'inventario in ordine di titolo:

```go
package main

import (
	"fmt"
	"sort"
)

func main() {
	copie := make(map[string]int)
	copie["Reti"] = 2
	copie["Algoritmi"] = 0

	for _, titolo := range []string{"Algoritmi", "Database"} {
		n, presente := copie[titolo]
		fmt.Println(titolo, n, presente)
	}

	titoli := make([]string, 0, len(copie))
	for titolo := range copie {
		titoli = append(titoli, titolo)
	}
	sort.Strings(titoli)
	for _, titolo := range titoli {
		fmt.Printf("%s: %d\n", titolo, copie[titolo])
	}
}
```

```text
Algoritmi 0 true
Database 0 false
Algoritmi: 0
Reti: 2
```

`n := copie[titolo]` da solo darebbe `0` in entrambi i casi. La seconda forma restituisce anche il booleano di presenza; la lettura di una chiave assente **non inserisce** la chiave. L'ordine di `range` su una mappa non è specificato: per produrre un elenco ripetibile qui si ordinano le chiavi, non la mappa.

## Operazioni e limiti

- **Creazione:** `make(map[string]int)` e `map[string]int{}` restituiscono mappe vuote scrivibili. Con `var copie map[string]int` la mappa è `nil`: lettura, `len` e `delete` funzionano, ma l'assegnazione a una chiave causa un panic.
- **Aggiornamento e rimozione:** `copie["Reti"]++` legge e riscrive il contatore; su una mappa inizializzata una chiave assente parte da zero. `delete(copie, "Reti")` rimuove l'entrata e non fallisce se era già assente.
- **Tipo della chiave:** deve essere confrontabile per uguaglianza. Una `string` o un `int` vanno bene; una slice non può essere la chiave.
- **Condivisione:** dopo `altra := copie`, scrivere `altra["Reti"] = 3` cambia anche ciò che si legge da `copie`. L'assegnazione non crea un secondo inventario.

## Collegamenti

- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Pagine/Array e slice in Go|Costruire la slice di chiavi da ordinare]]

## Fonti

- [Specifica Go: tipi mappa](https://go.dev/ref/spec#Map_types)
- [Go Blog: lettura, scrittura e ordine di iterazione](https://go.dev/blog/maps)
