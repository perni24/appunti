---
date: 2026-11-28
title: "Metodi, receiver e interfacce in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, metodi, interfacce]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Struct e puntatori in Go|Struct e puntatori in Go]]"
related:
  - "[[Programmazione/Go/Pagine/Gestione e wrapping degli errori in Go|Gestione e wrapping degli errori in Go]]"
---

# Metodi, receiver e interfacce in Go

## Sintesi

Il **receiver** è il parametro prima del nome del metodo: stabilisce su quale tipo si chiama il metodo. Un'interfaccia descrive invece ciò che serve a chi usa quel tipo. Non si scrive `implements`: il compilatore controlla che il tipo abbia tutti i metodi richiesti, con le stesse firme.

## Esempio: prestare una copia

Il banco prestiti ha bisogno di una sola operazione, `Presta() bool`. Non gli serve conoscere il campo in cui il magazzino tiene il conteggio.

```go
package main

import "fmt"

type Magazzino struct{ copie int }

func (m *Magazzino) Presta() bool {
	if m.copie == 0 {
		return false
	}
	m.copie--
	return true
}

type Prestatore interface {
	Presta() bool
}

func alBanco(p Prestatore) {
	if p.Presta() {
		fmt.Println("registrato")
	} else {
		fmt.Println("esaurito")
	}
}

func main() {
	m := Magazzino{copie: 1}
	alBanco(&m)
	alBanco(&m)
	fmt.Println("rimaste:", m.copie)
}
```

```text
registrato
esaurito
rimaste: 0
```

`Presta` riceve `*Magazzino` perché deve cambiare il conteggio originale. Con un receiver per valore riceverebbe una copia: questo esempio registrerebbe entrambi i prestiti e il conteggio del chiamante resterebbe a uno. Un altro tipo, per esempio un sostituto per i test, può essere passato ad `alBanco` senza dipendere da `Magazzino`: gli basta offrire `Presta() bool`.

## Perché il metodo si chiama ma l'assegnazione non compila?

Con la variabile locale `m` puoi scrivere `m.Presta()`: per la chiamata al metodo Go può prendere implicitamente il suo indirizzo. Ma `alBanco(m)` **non** compila. Quando assegna un valore a un'interfaccia, Go controlla i metodi del tipo senza prendere automaticamente l'indirizzo. I metodi dichiarati su `*Magazzino` appartengono al puntatore; quelli dichiarati su `Magazzino` sono disponibili sia sul valore sia sul puntatore.

## Errori comuni

- **Creare un'interfaccia per ogni struct:** se usi un solo tipo concreto e non devi astrarre il comportamento, puoi chiamare il metodo direttamente. Definisci l'interfaccia vicino al consumatore quando chiarisce di cosa questo ha bisogno.
- **Confondere interfaccia nulla e puntatore nullo:** assegnando `var m *Magazzino` a un `Prestatore` ottieni un'interfaccia con tipo dinamico `*Magazzino` e puntatore nullo. Il confronto dell'interfaccia con `nil` è falso; questo metodo causerebbe un panic accedendo a `m.copie`.
- **Cambiare la firma per errore:** `Presta() error` non soddisfa `Presta() bool`. Per rendere esplicito un contratto puoi scrivere `var _ Prestatore = (*Magazzino)(nil)`: il controllo avviene in compilazione, senza chiamare il metodo.

## Collegamenti

- [[Programmazione/Go/Pagine/Embedding e composizione di struct in Go|Quando una struct espone i metodi di un campo incorporato]]
- [[Programmazione/Go/Pagine/Asserzioni di tipo e type switch in Go|Verificare il tipo o i metodi aggiuntivi di un valore]]
- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Pagine/Struct e puntatori in Go|Che cosa viene copiato quando passi una struct]]

## Fonti

- [Specifica Go: insiemi dei metodi](https://go.dev/ref/spec#Method_sets)
- [Tour di Go: implementazione implicita delle interfacce](https://go.dev/tour/methods/10)
