---
date: 2026-12-03
title: "Go - Testare un canale con ingresso e uscita separati"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, io, test]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Composizione di interfacce in Go|Composizione di interfacce in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Copiare e leggere flussi con un limite|Go - Copiare e leggere flussi con un limite]]"
---

# Go - Testare un canale con ingresso e uscita separati

## Obiettivo

Provare una funzione che riceve `io.ReadWriter`: fornisci il comando tramite un reader e raccogli **solo** la risposta in un writer. Così un byte scritto non può tornare per errore nell'ingresso del test.

## Ricetta

Nello stesso modulo e package del programma [[Programmazione/Go/Pagine/Composizione di interfacce in Go|PING/PONG]], aggiungi questo file `canale_test.go`. Entrambi i campi di `canaleTest` vanno inizializzati: il tipo soddisfa l'interfaccia anche se un campo è nullo.

```go
package main

import (
	"bytes"
	"io"
	"strings"
	"testing"
	"testing/iotest"
)

type canaleTest struct {
	io.Reader
	io.Writer
}

var _ io.ReadWriter = canaleTest{}

func TestRisposta(t *testing.T) {
	in := strings.NewReader("PINGaltro")
	var out bytes.Buffer
	rw := canaleTest{Reader: iotest.OneByteReader(in), Writer: &out}
	if err := rispondi(rw); err != nil {
		t.Fatal(err)
	}
	if got := out.String(); got != "PONG" {
		t.Fatalf("risposta = %q, attesa PONG", got)
	}
	resto, err := io.ReadAll(in)
	if err != nil || string(resto) != "altro" {
		t.Fatalf("ingresso residuo = %q, errore = %v", resto, err)
	}
}
```

```sh
go test -run '^TestRisposta$' -count=1
```

## Casi da provare

- **Comando troncato:** con `"PI"` verifica `errors.Is(err, io.ErrUnexpectedEOF)` e un'uscita vuota.
- **Scrittura fallita:** sostituisci solo il writer con uno che restituisce un errore noto; `errors.Is` deve ritrovare la causa. Non assumere che un errore di scrittura implichi zero byte già emessi.

Questa prova verifica i byte del protocollo, non il comportamento bloccante o concorrente di una connessione reale.

## Collegamenti

- [[Programmazione/Go/Pagine/Composizione di interfacce in Go|Quando richiedere un unico io.ReadWriter]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Copiare e leggere flussi con un limite|Copiare o leggere un campo a lunghezza fissa]]

## Fonti

- [Libreria standard: testing/iotest.OneByteReader](https://pkg.go.dev/testing/iotest#OneByteReader)
