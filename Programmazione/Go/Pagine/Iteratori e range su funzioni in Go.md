---
date: 2026-12-01
title: "Iteratori e range su funzioni in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, iteratori, range]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Funzioni come valori, callback e closure in Go|Funzioni come valori, callback e closure in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Filtrare e limitare sequenze|Go - Filtrare e limitare sequenze]]"
---

# Iteratori e range su funzioni in Go

## Sintesi

Vuoi cercare il primo libro disponibile, ma non vuoi creare una seconda slice con **tutti** i libri disponibili. Un iteratore espone i risultati uno alla volta: il chiamante può usare lo stesso ciclo `for range` per prenderne uno, alcuni o tutti. Non occorre avviare una goroutine né chiudere un canale.

Il `range` su funzioni e il package standard `iter` sono disponibili da Go 1.23. Per gli esempi usa una toolchain compatibile e un modulo con direttiva `go 1.23` o successiva.

## Il contratto fra produttore e ciclo

| Tipo | Cosa riceve il ciclo | Esempio |
| --- | --- | --- |
| `iter.Seq[V]` | Un valore per passo | `for titolo := range titoli`: qui la prima variabile è il **titolo**, non un indice. |
| `iter.Seq2[K, V]` | Due valori per passo | `for pos, titolo := range disponibili`: è il produttore a scegliere il significato della coppia. |

Un `iter.Seq[V]` è una funzione di tipo sottostante `func(yield func(V) bool)`. Il `range` le passa una callback, chiamata per convenzione `yield`. Quando il produttore chiama `yield(v)`, il corpo del ciclo elabora `v`. Se il ciclo continua, la callback restituisce `true`; se il consumatore esce con `break`, restituisce `false`. A quel punto il produttore deve smettere: può fare pulizia, ma **non deve più chiamare `yield`**. Quando i dati finiscono normalmente, basta che il produttore ritorni.

## Esempio: dal primo risultato all'elenco completo

```go
package main

import (
	"fmt"
	"iter"
)

type Libro struct {
	Titolo string
	Copie  int
}

func disponibili(scaffale []Libro) iter.Seq2[int, string] {
	return func(yield func(int, string) bool) {
		for i, libro := range scaffale {
			if libro.Copie > 0 && !yield(i, libro.Titolo) {
				return
			}
		}
	}
}

func main() {
	scaffale := []Libro{{"Reti", 0}, {"Sistemi", 2}, {"Database", 1}}
	seq := disponibili(scaffale)
	for pos, titolo := range seq {
		fmt.Printf("primo: %d %s\n", pos, titolo)
		break
	}
	for pos, titolo := range seq {
		fmt.Printf("disponibile: %d %s\n", pos, titolo)
	}
}
```

```text
primo: 1 Sistemi
disponibile: 1 Sistemi
disponibile: 2 Database
```

Il primo ciclo salta «Reti», consegna «Sistemi» e termina senza esaminare «Database». Il secondo riparte dall'inizio perché il ciclo sullo scaffale è **dentro** la funzione restituita. Le posizioni sono quelle originali: il filtro non le rinumera.

## Quando usarlo e quando no

- **Solo una slice da attraversare?** Usa direttamente `range` sulla slice. Se invece un'altra funzione richiede un iteratore, `slices.Values(s)` offre i valori e `slices.All(s)` offre indice e valore.
- **Serve conservare il risultato?** Per una sequenza finita di singoli valori, `slices.Collect(seq)` costruisce una slice. Così, però, consumi tutta la sequenza; non farlo solo per cercare il primo elemento.
- **Secondo passaggio?** Il tipo non garantisce che una sequenza sia ripetibile. L'esempio ripercorre la slice, non ne crea un'istantanea; un iteratore che consuma un reader può invece essere monouso. Documenta questo limite.
- **Fonte che può fallire?** Il `false` di `yield` è una richiesta di arresto, non un errore della fonte. Un'API di lettura deve indicare come segnala gli errori, per esempio attraverso la seconda componente di un `iter.Seq2[Dato, error]`, oppure mantenendo una visita che restituisce `error`.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Filtrare e limitare sequenze|Ricette: filtro, primi N elementi e confronto con iter.Pull]]
- [[Programmazione/Go/Pagine/Funzioni come valori, callback e closure in Go|Come una funzione porta con sé lo stato catturato]]
- [[Programmazione/Go/Pagine/Generici e vincoli di tipo in Go|Scegliere i vincoli per adattatori riutilizzabili]]

## Fonti

- [Go 1.23: novità del linguaggio e iteratori standard](https://go.dev/doc/go1.23#language).
- [Specifica Go: comportamento di range sulle funzioni](https://go.dev/ref/spec#For_range); [package iter: tipi e sequenze monouso](https://pkg.go.dev/iter).
