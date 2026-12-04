---
date: 2026-11-30
title: "Generici e vincoli di tipo in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, generici, vincoli, interfacce]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Mappe in Go|Mappe in Go]]"
  - "[[Programmazione/Go/Pagine/Metodi, receiver e interfacce in Go|Metodi, receiver e interfacce in Go]]"
related: []
---

# Generici e vincoli di tipo in Go

## Sintesi

Un parametro di tipo serve quando **l'algoritmo è lo stesso** ma vuoi conservare nei parametri e nel risultato i tipi scelti dal chiamante. Il vincolo stabilisce quali operazioni il compilatore permette su quei tipi. Se invece devi solo chiamare un metodo comune, una normale interfaccia è spesso sufficiente.

## Esempio: costruire un indice senza perdere il tipo dei dati

```go
package main

import "fmt"

func IndicePer[T any, K comparable](elementi []T, chiave func(T) K) map[K]T {
	indice := make(map[K]T, len(elementi))
	for _, e := range elementi {
		indice[chiave(e)] = e
	}
	return indice
}

type Libro struct {
	ISBN   string
	Titolo string
}

func main() {
	libri := []Libro{{"A1", "Reti"}, {"B2", "Sistemi"}, {"A1", "Reti II"}}
	perISBN := IndicePer(libri, func(l Libro) string { return l.ISBN })
	fmt.Println("A1:", perISBN["A1"].Titolo)
	fmt.Println("chiavi:", len(perISBN))

	perNumero := IndicePer([]int{7, 42}, func(n int) int { return n })
	fmt.Println("numero:", perNumero[42])
}
```

```text
A1: Reti II
chiavi: 2
numero: 42
```

Nella prima chiamata Go deduce `T = Libro` e `K = string`: il risultato è una `map[string]Libro`, quindi `.Titolo` è accessibile senza conversioni. Nella seconda deduce `int` per entrambi. Il chiamante decide come ricavare la chiave; l'algoritmo non presume che ogni tipo abbia un campo `ISBN`. Le chiavi duplicate hanno una regola esplicita: **vince l'ultimo elemento**. Se sono un errore di dominio, verifica la presenza prima dell'assegnazione e cambia il contratto per restituire l'errore.

## Come scegliere il vincolo

- `any` basta per `T`: la funzione si limita a ricevere, memorizzare e restituire i valori. `K` invece deve poter essere usato come chiave di mappa, quindi occorre `comparable`. Una funzione che restituisce `[]byte` come chiave viene rifiutata. Per un identificativo testuale restituisci una `string`.
- `comparable` non autorizza `<`: confrontare per uguaglianza non implica poter ordinare. Per un algoritmo che richiede solo tipi con sottostante `int` puoi usare `[T ~int]`: accetta anche un tipo definito come `type ID int`. Scegli i vincoli in base alle operazioni realmente necessarie.
- Attenzione alle chiavi di tipo interfaccia: da Go 1.20 anche `any` può soddisfare `comparable` come argomento di tipo. Se un valore di quella chiave contiene dinamicamente una slice, l'inserimento nella mappa provoca un panic. Una chiave concreta come `string` esclude questo caso in compilazione.

## Quando evitare i generici

Una funzione che deve solo scrivere byte può prendere un `io.Writer` e chiamarne `Write`: non le serve conservare il tipo concreto del writer nel risultato. Per `IndicePer` invece il legame fra tipo degli elementi, chiave e risultato è proprio l'informazione utile. Se la funzione gestirà solo libri e la regola sulle chiavi dipende dal catalogo, anche una funzione concreta `IndiceLibri` può essere più chiara.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Filtrare e limitare sequenze|Un caso concreto per any e comparable: filtrare o confrontare iteratori]]
- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Generici e vincoli|Promemoria: scegliere il vincolo per un'operazione]]
- [[Programmazione/Go/Pagine/Mappe in Go|Controllare se una chiave è già presente]]
- [[Programmazione/Go/Pagine/Metodi, receiver e interfacce in Go|Usare un'interfaccia per descrivere un comportamento]]

## Fonti

- [Go: primo esempio di funzione con parametri di tipo](https://go.dev/doc/tutorial/generics)
- [Go: quando preferire generici, interfacce o funzioni concrete](https://go.dev/blog/when-generics)
- [Go: comparable e il cambiamento introdotto in Go 1.20](https://go.dev/blog/comparable)
