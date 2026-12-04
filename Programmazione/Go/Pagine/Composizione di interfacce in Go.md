---
date: 2026-12-03
title: "Composizione di interfacce in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, interfacce, io]
aliases: ["Interfacce incorporate in Go"]
prerequisites:
  - "[[Programmazione/Go/Pagine/Metodi, receiver e interfacce in Go|Metodi, receiver e interfacce in Go]]"
related:
  - "[[Programmazione/Go/Pagine/Embedding e composizione di struct in Go|Embedding e composizione di struct in Go]]"
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Testare un canale con ingresso e uscita separati|Go - Testare un canale con ingresso e uscita separati]]"
---

# Composizione di interfacce in Go

## Sintesi

`io.ReadWriter` è definita come `interface{ Reader; Writer }` nel package `io`. Significa «sa leggere **e** scrivere», non «sa leggere **o** scrivere». Un tipo concreto soddisfa il contratto se ha tutti i metodi richiesti con le firme corrette: non deve dichiarare di implementarlo.

Incorporare un'interfaccia **in un'altra interfaccia** combina requisiti. Non crea campi né fornisce implementazioni. È diverso dall'[[Programmazione/Go/Pagine/Embedding e composizione di struct in Go|embedding in una struct]], dove la chiamata a un metodo promosso passa attraverso un campo della struct.

## Scegliere la firma

| Che cosa deve fare la funzione? | Firma utile | Perché |
|---|---|---|
| Leggere un'intestazione | `leggi(r io.Reader)` | Accetta anche una sorgente di sola lettura. |
| Scrivere un rapporto | `scrivi(w io.Writer)` | Chi chiama può fornire un file o un buffer. |
| Copiare da una sorgente a una destinazione | `copia(dst io.Writer, src io.Reader)` | Sono due ruoli indipendenti; nessuno dei due deve offrire entrambe le operazioni. |
| Leggere un comando e rispondere sullo stesso canale logico | `rispondi(rw io.ReadWriter)` | La funzione usa entrambe le operazioni sul valore ricevuto. |

## Esempio: rispondere a un comando di quattro byte

Il protocollo dell'esempio accetta un solo comando ASCII, `PING`. Non aspetta che il chiamante chiuda il flusso per rispondere.

```go
package main

import (
	"bytes"
	"errors"
	"fmt"
	"io"
	"log"
)

func rispondi(rw io.ReadWriter) error {
	var comando [4]byte
	if _, err := io.ReadFull(rw, comando[:]); err != nil {
		return fmt.Errorf("leggi comando: %w", err)
	}
	if string(comando[:]) != "PING" {
		return errors.New("comando non riconosciuto")
	}
	if _, err := io.WriteString(rw, "PONG"); err != nil {
		return fmt.Errorf("scrivi risposta: %w", err)
	}
	return nil
}

func main() {
	b := bytes.NewBufferString("PING")
	if err := rispondi(b); err != nil {
		log.Fatal(err)
	}
	fmt.Println(b.String())
}
```

```text
PONG
```

`*bytes.Buffer` soddisfa entrambe le interfacce. In questo esempio la lettura consuma i quattro byte iniziali e la scrittura aggiunge la risposta al buffer ora vuoto. **Non è una garanzia di `io.ReadWriter`**: su una connessione ciò che scrivi è destinato all'altro capo, non alla tua lettura successiva. Nemmeno `Close`, `Seek` o un timeout fanno parte del contratto. La funzione lascia la risorsa al chiamante.

## Errori comuni

- **Perdere un metodo cambiando il tipo statico.** Con `var r io.Reader = b` il valore dinamico è ancora un buffer, ma `rispondi(r)` non compila: il tipo di `r` non garantisce `Write`. Se la scrittura è necessaria, conserva il contratto completo; se è facoltativa, usa un'[[Programmazione/Go/Pagine/Asserzioni di tipo e type switch in Go|asserzione di tipo controllata]].
- **Pensare di poter sovraccaricare un metodo.** Se due interfacce incorporate richiedono entrambe `Close() error`, basta quel metodo. Se una richiede `Close()` e l'altra `Close() error`, il contratto composto non compila: il nome è uguale ma le firme sono incompatibili.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Testare un canale con ingresso e uscita separati|Provare il protocollo con due flussi indipendenti]]
- [[Programmazione/Go/Pagine/Leggere e scrivere flussi di byte in Go|Letture parziali, EOF e scritture incomplete]]

## Fonti

- [Specifica Go: interfacce incorporate e firme sovrapposte](https://go.dev/ref/spec#Embedded_interfaces)
- [Libreria standard: io.ReadWriter](https://pkg.go.dev/io#ReadWriter) e [io.ReadFull](https://pkg.go.dev/io#ReadFull)
