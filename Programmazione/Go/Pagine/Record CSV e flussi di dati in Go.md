---
date: 2026-11-30
title: "Record CSV e flussi di dati in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, csv, io, file]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Stringhe, byte e rune in Go|Stringhe, byte e rune in Go]]"
related:
  - "[[Programmazione/Go/Pagine/CLI con flag, stream e codici di uscita in Go|CLI con flag, stream e codici di uscita in Go]]"
---

# Record CSV e flussi di dati in Go

## Sintesi

Una riga di testo non è necessariamente un record CSV. Un titolo tra virgolette può contenere il separatore, un ritorno a capo o una virgoletta rappresentata con `""`. Per leggere questi dati usa `encoding/csv` direttamente su un `io.Reader`: può essere un file, lo standard input o una stringa di prova.

## Esempio: tre righe di testo, due record

Questo `main.go` legge un estratto **senza intestazione** con due colonne: titolo e copie. Il separatore concordato è il punto e virgola; il secondo titolo occupa due righe. `%q` rende visibile l'a capo nel risultato senza spezzare la stampa.

```go
package main

import (
	"encoding/csv"
	"fmt"
	"io"
	"log"
	"strings"
)

func main() {
	const dati = `"Reti; guida";2
"Go ""pratico""
Volume 2";0`
	r := csv.NewReader(strings.NewReader(dati))
	r.Comma = ';'
	r.FieldsPerRecord = 2
	for {
		campi, err := r.Read()
		if err == io.EOF {
			break
		}
		if err != nil {
			log.Fatal(err)
		}
		fmt.Printf("titolo=%q copie=%q\n", campi[0], campi[1])
	}
}
```

```text
titolo="Reti; guida" copie="2"
titolo="Go \"pratico\"\nVolume 2" copie="0"
```

`strings.Split` sul punto e virgola produrrebbe tre campi per il primo titolo. Uno scanner che separa le righe troncherebbe il secondo. `Read` invece restituisce un `[]string` per **record logico** e normalizza i fine riga CRLF in LF, anche dentro i campi tra virgolette.

## Chi verifica cosa

| Vincolo | Chi lo controlla |
| --- | --- |
| Virgole o punti e virgola, virgolette e campi multilinea | `csv.Reader`, impostando `Comma` prima di leggere. Il valore predefinito è la virgola. |
| Esattamente due campi per record | `FieldsPerRecord = 2`. Il valore predefinito `0` adotta il numero di campi del primo record: non garantisce che siano due. |
| Intestazione `titolo;copie` nell'ordine concordato | L'applicazione legge il primo record e confronta i nomi. Il parser non distingue intestazione e dati. |
| Quantità intera nell'intervallo ammesso | L'applicazione converte la stringa e controlla l'errore: `"molte"` è un campo CSV ben formato. |

## Errori da non perdere

- **Lettura:** `io.EOF` da `Read` indica fine input. Un numero errato di campi o virgolette malformate può restituire sia campi sia un errore: non importare quel record come valido. Per la diagnostica `errors.As` può estrarre `*csv.ParseError`, con riga e colonna.
- **Scrittura:** `csv.Writer` aggiunge le virgolette necessarie e scrive tramite un buffer. Dopo gli ultimi `Write` chiama `Flush` e controlla `Error`: un errore della destinazione può emergere solo allora. La chiusura di un eventuale file resta a carico di chi l'ha aperto.
- **File grandi:** `Read` in un ciclo evita di raccogliere tutti i record come fa `ReadAll`. Non impone però un limite alla dimensione del singolo record e non annulla gli effetti dei record già elaborati.

## Collegamenti

- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Importare ed esportare CSV|Promemoria: controllare l'intestazione, importare quantità ed esportare il catalogo]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Chiudere le risorse con defer|Gestire anche l'errore di chiusura del file]]

## Fonti

- [Go: formato CSV, delimitatori e record multilinea](https://pkg.go.dev/encoding/csv)
- [Go: risultati ed errori di Reader.Read](https://pkg.go.dev/encoding/csv#Reader.Read)
- [Go: scritture bufferizzate con csv.Writer](https://pkg.go.dev/encoding/csv#Writer)
