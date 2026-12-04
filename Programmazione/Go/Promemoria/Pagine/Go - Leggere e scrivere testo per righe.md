---
date: 2026-11-30
title: "Go - Leggere e scrivere testo per righe"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, bufio, testo]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Leggere e scrivere righe con bufio in Go|Leggere e scrivere righe con bufio in Go]]"
---

# Go - Leggere e scrivere testo per righe

## Leggere titoli con un limite per riga

Import: `bufio`, `fmt`, `io`. Massimo 128 KiB di testo **in byte**, escluso il terminatore. Il buffer può crescere di altri due byte per il CRLF; il controllo esplicito vale anche per una riga senza invio finale.

```go
const maxTitolo = 128 * 1024

func visitaTitoli(src io.Reader, usa func(string) error) error {
	s := bufio.NewScanner(src)
	s.Buffer(make([]byte, 4096), maxTitolo+2)
	for s.Scan() {
		if len(s.Bytes()) > maxTitolo {
			return fmt.Errorf("titolo oltre %d byte", maxTitolo)
		}
		if err := usa(s.Text()); err != nil {
			return err
		}
	}
	return s.Err()
}
```

Se la riga non entra nemmeno nel buffer, l'errore arriva da `s.Err()`: non dipendere dal suo messaggio. La callback può aver già elaborato titoli precedenti; non c'è rollback.

## Conservare i terminatori originali

Import: `bufio`, `io`. Per file con righe di dimensione nota o ragionevole. Passa lo stesso reader per tutta la lettura. Una riga finale senza LF vale solo se la sorgente termina normalmente; un frammento interrotto da un altro errore viene scartato.

```go
func visitaOriginali(r *bufio.Reader, usa func(string) error) error {
	for {
		riga, err := r.ReadString('\n')
		if err != nil && err != io.EOF {
			return err
		}
		if riga != "" {
			if err := usa(riga); err != nil {
				return err
			}
		}
		if err == io.EOF {
			return nil
		}
	}
}
```

## Scrivere un elenco con LF

Import: `bufio`, `io`. Ogni elemento è una singola riga **senza terminatore**. Non passare le stringhe della ricetta precedente così come sono: quelle possono includere già il newline.

```go
func scriviElenco(dst io.Writer, righe []string) error {
	w := bufio.NewWriter(dst)
	for _, riga := range righe {
		if _, err := w.WriteString(riga); err != nil {
			return err
		}
		if err := w.WriteByte('\n'); err != nil {
			return err
		}
	}
	return w.Flush()
}
```

Su un elenco breve il primo errore della destinazione può emergere **solo da `Flush()`**. Su un elenco lungo parte dell'output può essere già stata scritta prima dell'errore.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Passare callback e catturare variabili|Una callback pronta per visitaTitoli: rifiutare i duplicati]]
- [[Programmazione/Go/Pagine/Leggere e scrivere righe con bufio in Go|Teoria: Scanner, Reader e Writer a confronto]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Copiare e leggere flussi con un limite|Imporre un limite all'intero documento, non a ogni riga]]

## Fonti

- [Go: bufio.Scanner](https://pkg.go.dev/bufio#Scanner), [bufio.Reader](https://pkg.go.dev/bufio#Reader) e [bufio.Writer](https://pkg.go.dev/bufio#Writer).
