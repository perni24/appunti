---
date: 2026-11-30
title: "Leggere e scrivere flussi di byte in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, io, stream]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Metodi, receiver e interfacce in Go|Metodi, receiver e interfacce in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Copiare e leggere flussi con un limite|Go - Copiare e leggere flussi con un limite]]"
---

# Leggere e scrivere flussi di byte in Go

## Sintesi

Una funzione che importa un catalogo non deve necessariamente aprire un file: può ricevere un `io.Reader` e leggere dallo standard input, da un file già aperto o da una stringa di test. Sul lato opposto, `io.Writer` basta per esportare verso un file o un buffer. Queste interfacce descrivono **come trasferire byte**, non chi apre e chi chiude la risorsa.

## Che cosa significa il risultato di Read

`n, err := r.Read(buf)` non promette di riempire il buffer. Solo `buf[:n]` appartiene alla lettura corrente; più avanti nel buffer possono esserci ancora byte dell'iterazione precedente.

| Risultato | Come interpretarlo |
| --- | --- |
| `n > 0, err == nil` | Elabora i byte. Anche se sono meno di quelli richiesti, il flusso può continuare. |
| `n > 0, err == io.EOF` | Elabora **anche questi ultimi byte**, poi termina normalmente. |
| `n == 0, err == io.EOF` | Fine del flusso, nessun altro dato da elaborare. |
| `err != nil`, diverso da `io.EOF` | I primi `n` byte sono stati letti. Decidi se conservare il risultato parziale e segnala l'errore. |

Con un buffer non vuoto, `(0, nil)` non significa fine: non è stato fatto alcun progresso. Per un formato strutturato, aver ricevuto byte validi non garantisce di aver ricevuto un **record intero**.

## Esempio: contare i separatori senza perdere l'ultimo

Il catalogo in questo esempio usa il byte LF come separatore. La funzione conta i separatori, non i record: un'ultima riga senza LF non incrementa il totale. Il buffer piccolo rende visibili gli effetti di più letture.

```go
package main

import (
	"fmt"
	"io"
	"strings"
	"testing/iotest"
)

func contaLF(r io.Reader) (int, error) {
	var buf [5]byte
	totale := 0
	for {
		n, err := r.Read(buf[:])
		for _, b := range buf[:n] {
			if b == '\n' {
				totale++
			}
		}
		if err == io.EOF {
			return totale, nil
		}
		if err != nil {
			return totale, err
		}
	}
}

func main() {
	const dati = "uno\ndue\n"
	for _, src := range []io.Reader{
		strings.NewReader(dati),
		iotest.DataErrReader(strings.NewReader(dati)),
	} {
		n, err := contaLF(src)
		fmt.Printf("separatori=%d, errore=%v\n", n, err)
	}
}
```

```text
separatori=2, errore=<nil>
separatori=2, errore=<nil>
```

Il primo reader segnala la fine alla chiamata successiva. Il secondo, usato per simulare l'altro comportamento ammesso, consegna l'ultimo LF **insieme** a `io.EOF`. Controllando l'errore prima di contare i byte si otterrebbe `1` solo nel secondo caso.

## Scegliere l'operazione

- **Copia fino alla fine:** usa `io.Copy(dst, src)`. Non serve un ciclo manuale; il risultato distingue quanti byte sono stati scritti e se il trasferimento è riuscito. La fine normale non è un errore.
- **Campo di lunghezza nota:** usa `io.ReadFull`. Per un campo non vuoto distingue una sorgente già terminata (`io.EOF`) da un campo iniziato ma troncato (`io.ErrUnexpectedEOF`).
- **Piccolo documento da tenere in memoria:** usa `io.ReadAll` solo se la dimensione è controllata. `io.LimitReader(r, n)` mostra al massimo un prefisso: da solo non ti dice se la sorgente contiene altri byte.

In scrittura, `Write(p)` deve restituire un errore se accetta meno di `len(p)` byte. Un errore **non annulla** quelli già scritti: ripetere da zero può duplicare parte dell'output. Né `io.Copy` né `io.ReadAll` chiudono le risorse ricevute.

## Collegamenti

- [[Programmazione/Go/Pagine/Composizione di interfacce in Go|Scegliere tra io.ReadWriter e due parametri indipendenti]]
- [[Programmazione/Go/Pagine/Leggere e scrivere righe con bufio in Go|Passare dai byte al testo, con o senza terminatori di riga]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Copiare e leggere flussi con un limite|Ricette: copia, intestazione fissa e input con limite]]
- [[Programmazione/Go/Pagine/CLI con flag, stream e codici di uscita in Go|Applicazione: passare stdin, stdout e stderr a una CLI]]
- [[Programmazione/Go/Pagine/Record CSV e flussi di dati in Go|Dal flusso di byte ai record CSV]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Chiudere le risorse con defer|Chi deve chiudere sorgente e destinazione]]

## Fonti

- [Go: contratto di io.Reader](https://pkg.go.dev/io#Reader) e [di io.Writer](https://pkg.go.dev/io#Writer).
- [Go: testing/iotest.DataErrReader](https://pkg.go.dev/testing/iotest#DataErrReader).
