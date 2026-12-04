---
date: 2026-11-30
title: "Log strutturati con slog in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, logging, slog, cli]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/CLI con flag, stream e codici di uscita in Go|CLI con flag, stream e codici di uscita in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Configurare e usare slog|Go - Configurare e usare slog]]"
---

# Log strutturati con slog in Go

## Sintesi

Una CLI deve restituire il risultato a chi la usa e spiegare a chi la gestisce che cosa è successo. Sono due contratti diversi: se una pipeline si aspetta un numero su `stdout`, anche un messaggio informativo sullo stesso stream può romperla. Con `log/slog` (Go 1.21+) puoi inviare su `stderr` eventi che un programma può filtrare per livello, operazione e altri attributi, senza interpretare il testo del messaggio.

## Le parti di un evento

| Parte | Scelta pratica |
| --- | --- |
| Messaggio | Descrive un fatto e rimane stabile: `"titolo ignorato"`. Metti il numero di riga in un attributo, non nel messaggio. |
| Livello | `Debug` per i dettagli, `Info` per un esito normale, `Warn` se il lavoro prosegue con un'anomalia, `Error` se un'operazione fallisce. Il livello da solo non cambia il flusso del programma. |
| Attributi | Coppie chiave-valore: `slog.Int("riga", 2)` conserva un numero. Con `With` un logger derivato aggiunge i campi comuni a tutti i propri eventi. |
| Handler | Decide quali livelli emettere e come scriverli. `TextHandler` serve per testo leggibile; `JSONHandler` produce un oggetto JSON per riga sul writer scelto. Entrambi usano `Info` come soglia predefinita. |

## Esempio: contare i titoli senza sporcare il risultato

Questo `main.go` accetta due titoli e ignora una voce vuota. La funzione riceve il logger: non deve sapere se gli eventi finiscono sul terminale o in un buffer di test.

```go
package main

import (
	"fmt"
	"log/slog"
	"os"
	"strings"
)

func contaTitoli(titoli []string, logger *slog.Logger) int {
	validi := 0
	for i, titolo := range titoli {
		if strings.TrimSpace(titolo) == "" {
			logger.Warn("titolo ignorato", slog.Int("riga", i+1))
			continue
		}
		validi++
	}
	logger.Info("conteggio completato", slog.Int("validi", validi))
	return validi
}

func main() {
	base := slog.New(slog.NewJSONHandler(os.Stderr, nil))
	logger := base.With(slog.String("operazione", "catalogo"))
	fmt.Println(contaTitoli([]string{"Reti", " ", "Sistemi"}, logger))
}
```

Risultato completo su **stdout**:

```text
2
```

Su **stderr** vengono emessi due oggetti distinti. Qui è omesso solo il campo `time`, che varia a ogni esecuzione:

```text
{"level":"WARN","msg":"titolo ignorato","operazione":"catalogo","riga":2}
{"level":"INFO","msg":"conteggio completato","operazione":"catalogo","validi":2}
```

## Errori comuni

- **Registrare un errore invece di gestirlo.** `logger.Error` non fa `return` e non termina il processo. Una funzione di libreria può restituire un errore con contesto; chi decide l'esito dell'operazione può registrarlo una sola volta.
- **Aggiungere un attributo al logger sbagliato.** `With` restituisce un nuovo logger. Usare ancora quello di partenza non include gli attributi aggiunti.
- **Inserire nei log l'intera richiesta o configurazione.** Registra identificatori non sensibili e contatori. Non copiare token o contenuti privati, neppure in `Debug`.
- **Confrontare l'intera riga JSON in un test.** Il timestamp cambia e l'ordine delle chiavi non è il contratto: decodifica ogni evento e verifica livello, messaggio e campi rilevanti.

## Collegamenti

- [[Programmazione/Go/Pagine/Middleware HTTP e log per richiesta in Go|Ritrovare nei log tutti gli eventi di una richiesta HTTP]]
- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Configurare e usare slog|Promemoria: livello dinamico, gruppi e campi consentiti]]
- [[Programmazione/Go/Pagine/CLI con flag, stream e codici di uscita in Go|Separare risultati, diagnostica e codice di uscita]]

## Fonti

- [Go: introduzione al logging strutturato](https://go.dev/blog/slog)
- [Libreria standard: log/slog](https://pkg.go.dev/log/slog)
