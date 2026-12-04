---
date: 2026-12-03
title: "Diagnosticare la memoria trattenuta in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, memoria, slice, pprof]
aliases: ["Memoria trattenuta da una sottoslice"]
prerequisites:
  - "[[Programmazione/Go/Pagine/Array e slice in Go|Array e slice in Go]]"
  - "[[Programmazione/Go/Pagine/Garbage collector e limiti di memoria in Go|Garbage collector e limiti di memoria in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Distinguere allocazioni e memoria trattenuta|Go - Distinguere allocazioni e memoria trattenuta]]"
---

# Diagnosticare la memoria trattenuta in Go

## Sintesi

Un import legge dodici record da 1 MiB e conserva soltanto quattro byte di ciascuno. L'indice contiene **48 byte utili**. Se però ogni voce è una sottoslice del record originale, tutti e dodici gli array restano raggiungibili. Il GC fa il suo lavoro: è la scelta di cosa conservare che trattiene circa 12 MiB di dati.

## Esperimento: vista contro copia

Salva questo programma in `main.go` in un modulo di prova separato. Le due modalità producono le stesse chiavi. In modalità `vista`, `record[:4:4]` limita anche la capacità a quattro: un futuro `append` non può riusare il resto del record, ma i primi quattro byte **appartengono ancora allo stesso array**. In modalità `copia` la chiave riceve un array indipendente.

```go
package main

import (
	"fmt"
	"log"
	"os"
	"runtime"
	"runtime/pprof"
)

func chiave(record []byte, copia bool) []byte {
	vista := record[:4:4]
	if !copia {
		return vista
	}
	id := make([]byte, len(vista))
	copy(id, vista)
	return id
}

func importa(copia bool) [][]byte {
	indice := make([][]byte, 0, 12)
	for i := 0; i < 12; i++ {
		record := make([]byte, 1<<20)
		copy(record, "ID-A")
		record[3] += byte(i)
		indice = append(indice, chiave(record, copia))
	}
	return indice
}

func salvaProfilo(nome string) error {
	f, err := os.Create(nome)
	if err != nil {
		return err
	}
	err = pprof.WriteHeapProfile(f)
	chiusura := f.Close()
	if err != nil {
		return err
	}
	return chiusura
}

func main() {
	runtime.MemProfileRate = 1
	if len(os.Args) != 2 || (os.Args[1] != "vista" && os.Args[1] != "copia") {
		log.Fatal("uso: go run . vista|copia")
	}
	modo := os.Args[1]
	indice := importa(modo == "copia")
	fmt.Printf("%d chiavi: %s ... %s\n", len(indice), indice[0], indice[len(indice)-1])
	runtime.GC()
	if err := salvaProfilo(modo + ".pprof"); err != nil {
		log.Fatal(err)
	}
	runtime.KeepAlive(indice)
}
```

In entrambi i processi l'output è `12 chiavi: ID-A ... ID-L`. Il programma scrive (o **sovrascrive**) solo il profilo della modalità scelta nella directory corrente. I [[Programmazione/Go/Promemoria/Pagine/Go - Distinguere allocazioni e memoria trattenuta|comandi del confronto]] usano due processi separati: così il lavoro della prima prova non entra nei totali della seconda.

## Cosa dimostra il profilo

- **`inuse_space`: cosa è ancora vivo?** Nel profilo `vista` cerca i buffer da circa 12 MiB attribuiti all'import; nel profilo `copia` quei buffer non devono più dominare il vivo. `runtime.KeepAlive` tiene vivo l'indice fino a dopo la scrittura del profilo: senza questa precauzione il compilatore potrebbe considerarlo già inutilizzato.
- **`alloc_space`: quanto è stato allocato nella vita del processo?** La seconda versione può ancora allocare grandi buffer temporanei e aggiunge le copie delle chiavi. Una copia in più può quindi **ridurre** la memoria trattenuta senza abbassare il totale allocato.
- **Il profilo mostra il punto di allocazione**, non la catena di riferimenti che trattiene l'oggetto. Qui la causa si ricostruisce seguendo il valore da `record` a `chiave` e poi a `indice`. L'RSS del sistema non è la misura di questo esperimento.

## Limiti

L'input controllato contiene sempre almeno quattro byte; prima di affettare un record esterno controllane la lunghezza. Copiare è utile quando la chiave sopravvive al record; per una vista usata e scartata subito può essere lavoro inutile. Il campionamento impostato a `1` e la raccolta forzata rendono il piccolo laboratorio più leggibile, ma alterano il costo dell'esecuzione: non usarli per dedurre prestazioni di produzione o per misurare la latenza.

## Collegamenti

- [[Programmazione/Go/Pagine/Benchmark, profiling e distribuzione in Go|Misurare il costo per operazione e identificare chi alloca]]
- [[Programmazione/Go/Pagine/Array e slice in Go|Come una slice condivide l'array sottostante]]

## Fonti

- [Go: una sottoslice può trattenere l'intero array](https://go.dev/blog/slices-intro)
- [runtime/pprof: cosa rappresentano heap e allocs](https://pkg.go.dev/runtime/pprof#Profile)
- [runtime: KeepAlive](https://pkg.go.dev/runtime#KeepAlive) e [frequenza di campionamento](https://pkg.go.dev/runtime#MemProfileRate)
