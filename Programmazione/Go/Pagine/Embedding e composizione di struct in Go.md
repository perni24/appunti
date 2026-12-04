---
date: 2026-12-03
title: "Embedding e composizione di struct in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, struct, embedding, metodi, interfacce]
aliases: ["Campi incorporati in Go"]
prerequisites:
  - "[[Programmazione/Go/Pagine/Metodi, receiver e interfacce in Go|Metodi, receiver e interfacce in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Struct, metodi e interfacce|Go - Struct, metodi e interfacce]]"
---

# Embedding e composizione di struct in Go

## Sintesi

Una bozza deve comportarsi come un buffer scrivibile. Un messaggio, invece, deve consentire solo l'aggiunta di righe intere. Entrambi possono contenere un `bytes.Buffer`: ciò che cambia è **quali operazioni vuoi offrire a chi usa il tuo tipo**.

Con `struct{ bytes.Buffer }` il campo è **incorporato** (*embedded*): si chiama comunque `Buffer`, ma i suoi metodi non ambigui possono essere chiamati direttamente sulla struct esterna. È la *promozione* dei metodi. Con `struct{ testo bytes.Buffer }` il campo ha un nome esplicito: niente promozione, sei tu a decidere quali metodi esporre.

## Esempio: chi può azzerare il testo?

```go
package main

import (
	"bytes"
	"fmt"
	"io"
)

type Bozza struct{ bytes.Buffer }

var _ io.Writer = (*Bozza)(nil)

type Messaggio struct{ testo bytes.Buffer }

func (m *Messaggio) AggiungiRiga(riga string) {
	m.testo.WriteString(riga)
	m.testo.WriteByte('\n')
}

func (m *Messaggio) String() string { return m.testo.String() }

func main() {
	var b Bozza
	var w io.Writer = &b
	fmt.Fprint(w, "titolo")
	fmt.Println("bozza:", b.String())
	b.Reset()
	fmt.Println("dopo Reset:", b.Len())

	var m Messaggio
	m.AggiungiRiga("titolo")
	fmt.Printf("messaggio: %q\n", m.String())
}
```

```text
bozza: titolo
dopo Reset: 0
messaggio: "titolo\n"
```

Il receiver di `b.Reset()` è il buffer interno: è la forma breve di `b.Buffer.Reset()`. Anche `Write` è promosso, quindi `&b` può essere passato a una funzione che accetta `io.Writer`. Per `Messaggio`, né `m.Reset()` né `m.Write(...)` compilano: chi usa il tipo da un altro package non può saltare `AggiungiRiga` tramite il campo privato.

## Valore o puntatore?

Per un tipo concreto `T`, considerando solo metodi promossi senza conflitti:

| Campo incorporato in `S` | Metodi disponibili nel tipo `S` | Metodi disponibili nel tipo `*S` |
|---|---|---|
| `T` | Receiver `T` | Receiver `T` e `*T` |
| `*T` | Receiver `T` e `*T` | Receiver `T` e `*T` |

Nell'esempio `Buffer.Write` ha receiver `*bytes.Buffer`. La chiamata `b.Write(...)` sulla variabile locale è valida perché Go può prenderne l'indirizzo, ma `var w io.Writer = b` **non** compila: il valore `Bozza` non soddisfa l'interfaccia. Incorporare `*bytes.Buffer` cambierebbe questo risultato, ma la bozza non inizializzata conterrebbe un puntatore nullo. Con il campo per valore il buffer è già utilizzabile; dopo la prima scrittura non copiare la bozza, come non copieresti un `bytes.Buffer` in uso.

## Errori comuni

- **Trattarlo come ereditarietà.** Dichiarare un proprio `Reset` su `*Bozza` cambia il significato di `b.Reset()`; non cambia il receiver né le chiamate interne dei metodi di `bytes.Buffer`. Il buffer resta raggiungibile come `b.Buffer`.
- **Lasciare che l'ordine decida tra due metodi.** Se due campi incorporati alla stessa profondità espongono entrambi `Reset` e non c'è un `Reset` più esterno, `x.Reset()` è ambiguo. Qualifica il campo (`x.Primario.Reset()`) oppure dichiara un metodo sul tipo esterno che scelga esplicitamente.
- **Incorporare per risparmiare una riga.** Se un componente deve restare un dettaglio interno, un campo con nome evita di esporre per errore operazioni come `Reset` o futuri metodi del componente.

## Collegamenti

- [[Programmazione/Go/Pagine/Composizione di interfacce in Go|Incorporare un'interfaccia in un'altra: combinare requisiti, non implementazioni]]
- [[Programmazione/Go/Pagine/Metodi, receiver e interfacce in Go|Perché un metodo può essere chiamabile senza soddisfare un'interfaccia]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Struct, metodi e interfacce|Ricetta: controllare il contratto del tipo composto]]

## Fonti

- [Specifica Go: campi incorporati e promozione dei metodi](https://go.dev/ref/spec#Struct_types)
- [Specifica Go: selettori e ambiguità](https://go.dev/ref/spec#Selectors)
- [Libreria standard: valore zero e copie di bytes.Buffer](https://pkg.go.dev/bytes#Buffer)
