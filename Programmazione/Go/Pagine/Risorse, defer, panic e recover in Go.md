---
date: 2026-11-28
title: "Risorse, defer, panic e recover in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, risorse, defer, errori]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Gestione e wrapping degli errori in Go|Gestione e wrapping degli errori in Go]]"
related: []
---

# Risorse, defer, panic e recover in Go

## Sintesi

`defer` associa la pulizia all'uscita dalla **funzione**, non alla fine del blocco `if` o dell'iterazione. Un file mancante o vuoto è un esito da gestire con `error`. `panic` invece interrompe il flusso normale e risale lo stack della goroutine, eseguendo i `defer` che incontra.

## Esempio: leggere un byte e chiudere il file

```go
package main

import (
	"errors"
	"fmt"
	"io"
	"io/fs"
	"testing/fstest"
)

func primoByte(archivio fs.FS, nome string) (byte, error) {
	f, err := archivio.Open(nome)
	if err != nil {
		return 0, err
	}
	defer f.Close()

	var b [1]byte
	_, err = io.ReadFull(f, b[:])
	return b[0], err
}

func provaPanic() {
	defer func() {
		if v := recover(); v != nil {
			fmt.Println("recuperato:", v)
		}
	}()
	defer fmt.Println("pulizia")
	panic("invariante violata")
}

func main() {
	archivio := fstest.MapFS{"reti": {Data: []byte("Reti")}, "vuoto": {}}
	b, err := primoByte(archivio, "reti")
	if err != nil {
		fmt.Println(err)
		return
	}
	fmt.Printf("iniziale: %c\n", b)
	_, err = primoByte(archivio, "vuoto")
	fmt.Println("vuoto:", errors.Is(err, io.EOF))
	provaPanic()
	fmt.Println("tornato al chiamante")
}
```

```text
iniziale: R
vuoto: true
pulizia
recuperato: invariante violata
tornato al chiamante
```

`primoByte` registra `Close` solo dopo un'apertura riuscita. Se il file esiste ma è vuoto, `ReadFull` restituisce `io.EOF` e la funzione chiude comunque il file. Qui si legge soltanto; quando invece si **scrive**, un errore di `Close` può segnalare che l'output non è completo: non ignorarlo se devi confermare il salvataggio.

`provaPanic` è una dimostrazione separata: i `defer` si eseguono in ordine inverso. Prima stampa «pulizia», poi la funzione differita chiama direttamente `recover()`. Il chiamante prosegue **dopo la chiamata** a `provaPanic`, non dopo l'istruzione `panic` dentro di essa.

## Errori comuni

- **Aprire molti file in un ciclo e differire ogni chiusura nella funzione esterna:** i file rimangono aperti fino al ritorno. Delega il lavoro di una singola iterazione a una funzione come `primoByte`.
- **Confondere il momento della registrazione con quello dell'esecuzione:** in `defer fmt.Println(n)` il valore di `n` è valutato subito. In `defer func() { fmt.Println(n) }()` la closure legge la variabile quando viene eseguita.
- **Usare `recover` come gestore generale degli errori:** non intercetta panic in altre goroutine; fuori dalla funzione differita chiamata durante il panic non lo ferma. A un confine reale recupera solo quando puoi riportare il sistema in uno stato definito, senza far passare un fallimento per un successo.
- **Affidarsi a `defer` dopo `os.Exit`:** l'uscita immediata dal processo non esegue le funzioni differite. Fai restituire un errore al chiamante e chiudi le risorse prima di decidere il codice di uscita.

## Collegamenti

- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Chiudere le risorse con defer|Promemoria: chiudere un file per iterazione e gestire gli errori di Close]]
- [[Programmazione/Go/Pagine/Gestione e wrapping degli errori in Go|Riconoscere gli errori ordinari con errors.Is]]

## Fonti

- [Go: defer, panic e recover](https://go.dev/blog/defer-panic-and-recover)
- [Specifica Go: istruzioni defer](https://go.dev/ref/spec#Defer_statements)
