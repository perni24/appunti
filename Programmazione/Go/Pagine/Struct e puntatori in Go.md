---
date: 2026-11-28
title: "Struct e puntatori in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: base
tags: [go, struct, puntatori]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Condizioni, cicli e funzioni in Go|Condizioni, cicli e funzioni in Go]]"
  - "[[Programmazione/Go/Pagine/Array e slice in Go|Array e slice in Go]]"
related: []
---

# Struct e puntatori in Go

## Sintesi

Una `struct` raggruppa campi con un nome e un tipo. In Go si passa sempre un valore: con `Libro` si copia la struct, con `*Libro` si copia un puntatore allo stesso libro. Usa un puntatore quando il contratto della funzione prevede che cambi il valore del chiamante. Non presumere però che una copia della struct duplichi anche i dati raggiunti da una slice.

## Esempio: registrare un prestito

```go
package main

import "fmt"

type Libro struct {
	Titolo    string
	Copie     int
	Etichette []string
}

func presta(l *Libro) bool {
	if l == nil || l.Copie <= 0 {
		return false
	}
	l.Copie--
	return true
}

func main() {
	libro := Libro{Titolo: "Reti", Copie: 2, Etichette: []string{"novità"}}
	bozza := libro
	bozza.Copie = 8
	bozza.Etichette[0] = "tecnica"
	fmt.Println("prima:", libro.Copie, bozza.Copie, libro.Etichette)

	ok := presta(&libro)
	fmt.Println("prestito:", ok, libro.Copie, bozza.Copie)
	fmt.Println("nessun libro:", presta(nil))
}
```

```text
prima: 2 8 [tecnica]
prestito: true 1 8
nessun libro: false
```

`bozza.Copie` è un intero indipendente. `bozza.Etichette` è invece una copia della vista sulla stessa sequenza: la modifica dell'elemento si vede da entrambi i libri. `&libro` prende l'indirizzo dell'originale; dentro `presta` la notazione `l.Copie` equivale a `(*l).Copie`. Decrementare quel campo cambia l'originale, non `bozza`.

## Errori comuni

- **Confondere assenza e valore zero:** `var l Libro` crea una struct utilizzabile, con titolo vuoto, zero copie e slice `nil`. `var p *Libro` invece non punta ad alcun libro. Accedere a `p.Copie` quando `p == nil` causa un panic; la guardia dell'esempio evita di farlo.
- **Aspettarsi una copia profonda:** per modificare le etichette della sola bozza, dopo `bozza := libro` crea una slice separata, per esempio con `bozza.Etichette = append([]string(nil), libro.Etichette...)`, prima di scriverci.
- **Usare il puntatore come risultato implicito:** il chiamante legge `ok` per sapere se il prestito è riuscito. Il puntatore permette la modifica, ma non distingue da solo un successo da un rifiuto.

## Collegamenti

- [[Programmazione/Go/Pagine/Stack, heap ed escape analysis in Go|Perché prendere un indirizzo non implica sempre un'allocazione heap]]
- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Pagine/Array e slice in Go|Condivisione dell'array sottostante]]
- [[Programmazione/Go/Pagine/Condizioni, cicli e funzioni in Go|Alternativa: restituire il nuovo valore al chiamante]]

## Fonti

- [Specifica Go: rappresentazione dei valori](https://go.dev/ref/spec#Representation_of_values)
- [Tour ufficiale: puntatori a struct](https://go.dev/tour/moretypes/4)
