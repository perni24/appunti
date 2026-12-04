---
date: 2026-12-03
title: "Tipi definiti e alias in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, tipi, alias, metodi]
aliases: ["Identità dei tipi in Go"]
prerequisites:
  - "[[Programmazione/Go/Pagine/Variabili, costanti e tipi di base in Go|Variabili, costanti e tipi di base in Go]]"
  - "[[Programmazione/Go/Pagine/Metodi, receiver e interfacce in Go|Metodi, receiver e interfacce in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Rinominare un tipo pubblico con un alias|Go - Rinominare un tipo pubblico con un alias]]"
---

# Tipi definiti e alias in Go

## Sintesi

L'ID di un volume e quello di un utente possono essere entrambi il numero `42`, ma scambiarli in una chiamata sarebbe un errore. Due **tipi definiti** permettono al compilatore di accorgersene. Se invece `IDLibro` è soltanto il vecchio nome di `IDVolume`, introdurre un secondo tipo creerebbe un ostacolo inutile: serve un **alias**.

| Dichiarazione | Che cosa crea | Conseguenza |
|---|---|---|
| `type IDVolume uint64` | Un tipo distinto con sottostante `uint64` | Puoi dichiarare metodi su `IDVolume`. Una variabile `uint64` non è direttamente assegnabile a `IDVolume`. |
| `type IDLibro = IDVolume` | Un altro nome per lo stesso tipo | Assegnazioni, metodi e firme coincidono, anche in `[]IDLibro` e `[]IDVolume`. |

## Esempio: evitare di scambiare due identificatori

```go
package main

import "fmt"

type IDVolume uint64
type IDUtente uint64
type IDLibro = IDVolume

func (id IDVolume) Chiave() string { return fmt.Sprintf("volume:%d", id) }

func ricevuta(volume IDVolume, utente IDUtente) string {
	return fmt.Sprintf("%s / utente:%d", volume.Chiave(), utente)
}

func main() {
	var volume IDLibro = 12
	var utente IDUtente = 7
	fmt.Println(ricevuta(volume, utente))
	fmt.Println(volume.Chiave())
}
```

```text
volume:12 / utente:7
volume:12
```

`ricevuta(volume, utente)` compila senza conversioni: `IDLibro` è `IDVolume`. Invertire le due **variabili** non compila. La chiamata `ricevuta(12, 7)` invece è valida: le costanti numeriche senza tipo sono rappresentabili nei tipi richiesti. Il compilatore non può indovinare a quale entità si riferisca un numero letterale.

## Dove finisce la protezione

- **Conversione non significa validazione.** `IDVolume(utente)` è una conversione ammessa tra questi tipi numerici. Non trasforma un utente in un volume e non controlla che il volume esista. Converti quando conosci il significato del dato, per esempio dopo aver letto e validato un ID dal formato esterno.
- **Un tipo definito non eredita i metodi dichiarati sul tipo di partenza.** Togliendo l'uguale a `type IDLibro = IDVolume` ottieni un nuovo tipo: `volume.Chiave()` non compila più. L'alias, invece, non ha un insieme di metodi separato.
- **Un alias non è un secondo caso a runtime.** In un `type switch`, `case IDLibro` e `case IDVolume` sarebbero due casi per lo stesso tipo. Se vuoi distinguere due categorie nei dati, usa tipi definiti o un campo esplicito, non due nomi.

## Collegamenti

- [[Programmazione/Go/Pagine/Costanti tipizzate e iota in Go|Dare nomi ai valori di un tipo senza renderlo un insieme chiuso]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Rinominare un tipo pubblico con un alias|Ricetta: far convivere nome vecchio e nuovo in un package]]
- [[Programmazione/Go/Pagine/Asserzioni di tipo e type switch in Go|Distinguere conversione e asserzione sul tipo dinamico]]
- [[Programmazione/Go/Pagine/Generici e vincoli di tipo in Go|Accettare anche i tipi definiti con lo stesso sottostante]]

## Fonti

- [Specifica Go: definizioni e alias di tipo](https://go.dev/ref/spec#Type_declarations)
- [Specifica Go: assegnabilità, incluse le costanti senza tipo](https://go.dev/ref/spec#Assignability)
