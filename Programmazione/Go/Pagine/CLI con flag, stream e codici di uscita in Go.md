---
date: 2026-11-30
title: "CLI con flag, stream e codici di uscita in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, cli, flag]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Dal modulo al primo eseguibile Go|Dal modulo al primo eseguibile Go]]"
related: []
---

# CLI con flag, stream e codici di uscita in Go

## Sintesi

Una CLI ha due tipi di utenti: chi la lancia da terminale e il programma che ne consuma l'output. Per non rompere una pipeline, separa **risultati su stdout**, **diagnostica su stderr** e **stato nel codice di uscita**. Isolare il lavoro in `esegui` permette di provarlo con stringhe e buffer senza chiudere il processo dei test.

## Esempio: filtrare un elenco di titoli

In un modulo Go, inserisci questo programma in `main.go`. Il flag `-numeri` aggiunge il numero di riga originale; l'unico argomento posizionale, facoltativo, è il prefisso da cercare. Senza prefisso passano tutte le righe.

```go
package main

import (
	"bufio"
	"errors"
	"flag"
	"fmt"
	"io"
	"os"
	"strings"
)

func esegui(args []string, in io.Reader, out, diag io.Writer) int {
	fs := flag.NewFlagSet("titoli", flag.ContinueOnError)
	fs.SetOutput(diag)
	numeri := fs.Bool("numeri", false, "mostra il numero di riga")
	if err := fs.Parse(args); err != nil {
		if errors.Is(err, flag.ErrHelp) {
			return 0
		}
		return 2
	}
	if fs.NArg() > 1 {
		fmt.Fprintln(diag, "uso: titoli [-numeri] [prefisso]")
		return 2
	}

	scanner := bufio.NewScanner(in)
	for riga := 1; scanner.Scan(); riga++ {
		titolo := scanner.Text()
		if !strings.HasPrefix(titolo, fs.Arg(0)) {
			continue
		}
		if *numeri {
			titolo = fmt.Sprintf("%d: %s", riga, titolo)
		}
		if _, err := fmt.Fprintln(out, titolo); err != nil {
			fmt.Fprintln(diag, err)
			return 1
		}
	}
	if err := scanner.Err(); err != nil {
		fmt.Fprintln(diag, err)
		return 1
	}
	return 0
}

func main() {
	os.Exit(esegui(os.Args[1:], os.Stdin, os.Stdout, os.Stderr))
}
```

Prova in PowerShell, dalla directory del modulo:

```powershell
"Reti", "Sistemi", "Rust" | go run . -numeri R
```

```text
1: Reti
3: Rust
```

## Interpretare l'esito

- **0:** esecuzione riuscita, anche quando non ci sono corrispondenze. Anche `-h` termina con 0: il `FlagSet` ha già scritto l'aiuto sullo stream configurato.
- **2:** il chiamante ha sbagliato la sintassi. `flag` smette di analizzare i flag al primo argomento posizionale: `-numeri R` non equivale a `R -numeri`. Usa `--` prima di un prefisso che inizia con un trattino.
- **1:** l'uso era valido, ma lettura o scrittura non sono riuscite. `Scanner` ha un limite di dimensione per singolo token: non scambiare `Scan() == false` per una fine regolare senza controllare `Err()`.

Per verificare il codice visto da uno script, compila con `go build` ed esegui il **binario**, poi leggi `$LASTEXITCODE` in PowerShell. `go run` è il processo del tool Go e non garantisce di restituire lo stesso codice del programma. Tieni `os.Exit` in `main`: i `defer` di `esegui` sono già terminati al ritorno, mentre quelli pendenti nella funzione che chiama `os.Exit` non partono.

## Collegamenti

- [[Programmazione/Go/Pagine/Configurare una CLI Go da file ambiente e flag|Cambiare un'opzione senza sovrascrivere i valori ereditati]]
- [[Programmazione/Go/Pagine/Leggere e scrivere flussi di byte in Go|Come leggere da stdin e scrivere su stdout tramite Reader e Writer]]
- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Pagine/Log strutturati con slog in Go|Inviare diagnostica strutturata su stderr senza alterare stdout]]
- [[Programmazione/Go/Pagine/Test tabellari, esempi e fuzzing in Go|Descrivere casi validi e rifiutati nei test]]

## Fonti

- [Libreria standard: flag e FlagSet](https://pkg.go.dev/flag)
- [Libreria standard: Scanner](https://pkg.go.dev/bufio#Scanner)
- [Libreria standard: os.Exit](https://pkg.go.dev/os#Exit)
