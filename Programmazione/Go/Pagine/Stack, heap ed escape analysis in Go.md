---
date: 2026-12-03
title: "Stack, heap ed escape analysis in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, runtime, memoria, compilatore]
aliases: ["Escape analysis in Go"]
prerequisites:
  - "[[Programmazione/Go/Pagine/Struct e puntatori in Go|Struct e puntatori in Go]]"
related:
  - "[[Programmazione/Go/Pagine/Garbage collector e limiti di memoria in Go|Garbage collector e limiti di memoria in Go]]"
---

# Stack, heap ed escape analysis in Go

## Sintesi

Un puntatore dice **quale valore** stai usando, non **dove** è memorizzato. Ogni goroutine ha uno stack che può crescere: durante una chiamata, il suo *frame* può ospitare parametri e variabili temporanee. L'heap è lo spazio gestito dal runtime per allocazioni la cui vita non è legata a quel frame. Alcuni valori restano in registri o vengono eliminati del tutto. Non sono decisioni che prendi scrivendo `var`, `new` o `&`.

## Esempio: due indirizzi con durate diverse

Salva questo programma in `main.go`, in un modulo di prova. In entrambi i casi compare `&`: cambia chi può conservare il puntatore.

```go
package main

import "fmt"

var ultimo *int

func incrementa(p *int) { *p += 1 }

func registra(numero int) { ultimo = &numero }

func main() {
	n := 40
	incrementa(&n)
	registra(n)
	n++
	fmt.Printf("locale=%d registrato=%d\n", n, *ultimo)
}
```

```text
locale=42 registrato=41
```

`incrementa` modifica `n` ma non trattiene `p`: il solo passaggio dell'indirizzo non richiede un'allocazione sull'heap. `registra` riceve invece una **copia** dell'intero e salva l'indirizzo di quella copia in una globale. Dopo il ritorno, `*ultimo` deve essere ancora valido e distinto da `n`. Non occorre copiare a mano il parametro su un ipotetico «puntatore sicuro».

## Leggere la decisione del compilatore

Dalla directory del modulo, compila il package corrente con la diagnostica delle ottimizzazioni:

```sh
go build -gcflags="-m=2" .
```

Cerca le righe relative a `incrementa` e `registra`. Con il compilatore Go puoi vedere `p does not escape` per il primo parametro e `numero escapes to heap` o `moved to heap: numero` per il secondo. Leggi il percorso indicato: in questo caso conduce all'assegnazione a `ultimo`. I messaggi relativi a `fmt.Printf` descrivono altri usi dei valori, non smentiscono l'analisi di `incrementa`.

L'**escape analysis** è un'analisi conservativa del compilatore. L'inlining, la dimensione di un oggetto, il contesto di chiamata e la versione della toolchain possono cambiare la decisione. Restituire l'indirizzo di una locale è lecito; se una chiamata viene incorporata nel chiamante, quel valore potrebbe perfino non richiedere un'allocazione heap. L'output del programma è il contratto; la frase diagnostica e il conteggio delle allocazioni non lo sono.

## Quando intervenire

«Escapes to heap» non significa perdita di memoria: l'oggetto può diventare irraggiungibile subito dopo l'uso. Prima di cambiare l'API per evitare un puntatore, verifica con un [[Programmazione/Go/Pagine/Benchmark, profiling e distribuzione in Go|benchmark rappresentativo]] se l'allocazione pesa davvero. Se invece la memoria **rimane** alta dopo il lavoro, cerca chi conserva il riferimento.

## Collegamenti

- [[Programmazione/Go/Pagine/Garbage collector e limiti di memoria in Go|Quando un oggetto sull'heap diventa recuperabile]]
- [[Programmazione/Go/Pagine/Diagnosticare la memoria trattenuta in Go|Confrontare allocazioni e oggetti ancora vivi]]

## Fonti

- [FAQ Go: come viene scelta la collocazione sullo stack o sull'heap](https://go.dev/doc/faq#stack_or_heap)
- [Compilatore Go: opzione -m](https://pkg.go.dev/cmd/compile#hdr-Command_Line)
