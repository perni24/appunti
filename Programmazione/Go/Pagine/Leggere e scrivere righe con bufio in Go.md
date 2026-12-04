---
date: 2026-11-30
title: "Leggere e scrivere righe con bufio in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, bufio, testo]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Leggere e scrivere flussi di byte in Go|Leggere e scrivere flussi di byte in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Leggere e scrivere testo per righe|Go - Leggere e scrivere testo per righe]]"
---

# Leggere e scrivere righe con bufio in Go

## Sintesi

Per cercare un titolo in un elenco interessa il **contenuto** della riga. Per riprodurre lo stesso file interessa anche sapere se la riga finiva con LF, con CRLF o senza terminatore. `bufio` offre due lettori diversi perché queste operazioni non richiedono le stesse informazioni.

| Serve… | Scegli | Cosa controllare |
| --- | --- | --- |
| Elaborare una riga alla volta senza terminatori | `bufio.Scanner` con la suddivisione predefinita `ScanLines` | Dopo il ciclo, `Err()`: `Scan() == false` da solo non distingue fine ed errore. |
| Conservare i byte fino al delimitatore, incluso | `(*bufio.Reader).ReadString('\n')` | All'ultima lettura possono arrivare sia testo sia `io.EOF`. |
| Inviare molte piccole scritture alla stessa destinazione | `bufio.Writer` | Controlla gli errori di scrittura **e** quello di `Flush()`. |

## Esempio: lo stesso input visto dai due lettori

Il testo contiene un titolo terminato con CRLF, una riga vuota e un titolo senza invio finale. Le due letture ripartono ciascuna dall'inizio; `%q` rende visibili i terminatori.

```go
package main

import (
	"bufio"
	"fmt"
	"io"
	"log"
	"strings"
)

func main() {
	const elenco = "Reti\r\n\nSistemi"

	s := bufio.NewScanner(strings.NewReader(elenco))
	for s.Scan() {
		fmt.Printf("contenuto: %q\n", s.Text())
	}
	if err := s.Err(); err != nil {
		log.Fatal(err)
	}

	r := bufio.NewReader(strings.NewReader(elenco))
	for {
		riga, err := r.ReadString('\n')
		if err != nil && err != io.EOF {
			log.Fatal(err)
		}
		if riga != "" {
			fmt.Printf("originale: %q\n", riga)
		}
		if err == io.EOF {
			break
		}
	}
}
```

```text
contenuto: "Reti"
contenuto: ""
contenuto: "Sistemi"
originale: "Reti\r\n"
originale: "\n"
originale: "Sistemi"
```

Una riga vuota è un risultato valido di `Scan()`, non il segnale di fine. Con `ReadString` la stessa riga è una stringa **non vuota**, perché include il delimitatore. Se il file termina con un solo LF dopo un titolo, questo chiude il titolo: non crea una riga vuota aggiuntiva.

## Limiti ed errori comuni

- **Dimensione della riga.** Lo scanner usa per impostazione predefinita un buffer massimo di 64 KiB; anche il terminatore può occupare spazio. Configura `Scanner.Buffer` **prima** del primo `Scan`. Non confondere la capacità del buffer con una regola sulla lunghezza del testo.
- **Posizione del lettore.** Il buffer può aver già prelevato byte successivi. Se leggi un'intestazione con un `bufio.Reader`, continua sullo **stesso reader**, non sul file sottostante. Dopo un errore di token troppo lungo non contare di poter riprendere con un nuovo scanner.
- **Memoria.** `ReadString` può accumulare un'intera riga anche senza trovare il delimitatore. Per testo di dimensione non controllata, uno scanner con limite è una scelta migliore se puoi rifiutare le righe eccessive.
- **Durata dei dati.** `Scanner.Bytes()` può essere sovrascritto al prossimo `Scan()`; per conservare una riga usa `Text()` o copia i byte. In scrittura, `Flush()` inoltra i dati al writer sottostante: non chiude un file e non garantisce che i dati siano stati sincronizzati su disco.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Leggere e scrivere testo per righe|Ricette: limite per riga, terminatori originali e flush]]
- [[Programmazione/Go/Pagine/CLI con flag, stream e codici di uscita in Go|Applicazione: filtrare i titoli letti da stdin]]
- [[Programmazione/Go/Pagine/Record CSV e flussi di dati in Go|Perché in CSV una riga fisica non equivale a un record]]

## Fonti

- [Go: Scanner e configurazione del buffer](https://pkg.go.dev/bufio#Scanner.Buffer), [regole di ScanLines](https://pkg.go.dev/bufio#ScanLines).
- [Go: Reader.ReadString](https://pkg.go.dev/bufio#Reader.ReadString) e [Writer.Flush](https://pkg.go.dev/bufio#Writer.Flush).
