---
date: 2026-12-03
title: "Costanti tipizzate e iota in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, costanti, tipi, iota]
aliases: ["Stati di un ordine con iota"]
prerequisites:
  - "[[Programmazione/Go/Pagine/Tipi definiti e alias in Go|Tipi definiti e alias in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Usare codici stabili per gli stati di un ordine|Go - Usare codici stabili per gli stati di un ordine]]"
---

# Costanti tipizzate e iota in Go

## Sintesi

Per decidere se spedire un ordine è più chiaro scrivere `stato == StatoPagato` che `stato == 2`. Definisci un tipo per gli stati e usa `iota` per numerare le costanti quando i numeri servono solo dentro il programma. I nomi migliorano la leggibilità, ma **non creano un insieme chiuso**: un valore del tipo può non corrispondere a nessuna delle costanti.

## Esempio: un ordine non inizializzato non è un ordine creato

```go
package main

import "fmt"

type StatoOrdine uint8

const (
	StatoNonImpostato StatoOrdine = iota
	StatoCreato
	StatoPagato
	StatoSpedito
)

func (s StatoOrdine) Valido() bool {
	switch s {
	case StatoCreato, StatoPagato, StatoSpedito:
		return true
	default:
		return false
	}
}

func main() {
	var iniziale StatoOrdine
	fmt.Printf("valore zero: %d, valido: %t\n", iniziale, iniziale.Valido())
	fmt.Printf("pagato: %d, valido: %t\n", StatoPagato, StatoPagato.Valido())
	fmt.Printf("99 valido: %t\n", StatoOrdine(99).Valido())
}
```

```text
valore zero: 0, valido: false
pagato: 2, valido: true
99 valido: false
```

`var iniziale StatoOrdine` vale zero anche senza un'assegnazione. Qui lo zero significa «non impostato» e viene rifiutato; in un altro dominio potrebbe essere un valore utile. Anche `StatoOrdine(99)` compila: 99 è rappresentabile in un `uint8`, ma non è uno stato ammesso. Infine, **stato valido** e **transizione permessa** sono due controlli diversi: `StatoCreato.Valido()` è vero, ma per spedire potresti richiedere proprio `StatoPagato`.

## Come vengono assegnati i numeri

`iota` indica la posizione della specifica di costante nel blocco `const`: parte da zero, avanza di uno per specifica e riparte da zero nel blocco successivo. Omettere tipo ed espressione ripete la dichiarazione precedente valutando `iota` nella nuova posizione. Per questo `StatoPagato` ha tipo `StatoOrdine` e valore `2`, non `0`.

Si contano le **specifiche**, non i nomi o le righe del file: in `const a, b = iota, iota` entrambi valgono zero. Commenti e righe vuote non contano; una specifica con `_` occupa invece una posizione anche se non introduce un nome utilizzabile.

## Il numero interno non è il codice pubblico

Immagina di aver salvato `2` per «pagato». Se domani inserisci `StatoInVerifica` fra `StatoCreato` e `StatoPagato`, il programma ricompila, ma leggerebbe quel vecchio `2` come «in verifica». Se i dati devono sopravvivere al binario, scegli un codice esplicito, per esempio `"paid"`. Anche un numero fissato dal protocollo va bene: assegnalo esplicitamente e non riutilizzarlo per un altro stato.

Un ordine già salvato con i vecchi numeri richiede una migrazione basata sulla **vecchia** corrispondenza. Cambiare soltanto il blocco `const` non aggiorna i dati.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Usare codici stabili per gli stati di un ordine|Tradurre e verificare i codici di API e database]]
- [[Programmazione/Go/Pagine/Variabili, costanti e tipi di base in Go|Valore zero e costanti senza tipo]]

## Fonti

- [Specifica Go: iota](https://go.dev/ref/spec#Iota) e [ripetizione delle espressioni nelle dichiarazioni di costanti](https://go.dev/ref/spec#Constant_declarations)
