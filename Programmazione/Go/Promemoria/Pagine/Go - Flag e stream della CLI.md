---
date: 2026-11-30
title: "Go - Flag e stream della CLI"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, cli, flag]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/CLI con flag, stream e codici di uscita in Go|CLI con flag, stream e codici di uscita in Go]]"
---

# Go - Flag e stream della CLI

## Leggere stdin senza confondere errore e fine input

I tre blocchi formano un comando nel `package main`. Questo primo blocco usa `bufio`, `io` e `strings`. Conta solo le righe che iniziano con il prefisso; con prefisso vuoto le conta tutte.

```go
func conta(in io.Reader, prefisso string) (int, error) {
	s := bufio.NewScanner(in)
	n := 0
	for s.Scan() {
		if strings.HasPrefix(s.Text(), prefisso) {
			n++
		}
	}
	return n, s.Err()
}
```

## Separare risultati, diagnostica e stato

Con `errors`, `flag`, `fmt` e `io`. `flag.ContinueOnError` lascia decidere al chiamante il codice di uscita; `-h` non è un errore d'uso.

```go
func esegui(args []string, in io.Reader, out, diag io.Writer) int {
	f := flag.NewFlagSet("conta", flag.ContinueOnError)
	f.SetOutput(diag)
	prefisso := f.String("prefisso", "", "inizio della riga")
	if err := f.Parse(args); err != nil {
		if errors.Is(err, flag.ErrHelp) {
			return 0
		}
		return 2
	}
	if f.NArg() != 0 {
		fmt.Fprintln(diag, "i titoli vanno su stdin")
		return 2
	}
	n, err := conta(in, *prefisso)
	if err == nil {
		_, err = fmt.Fprintln(out, n)
	}
	if err != nil {
		fmt.Fprintln(diag, err)
		return 1
	}
	return 0
}
```

## Collegare il comando al terminale

Con `os`. Mantieni `os.Exit` al livello più esterno. Nei test puoi invece chiamare `esegui` con lettore e buffer in memoria.

```go
func main() {
	os.Exit(esegui(os.Args[1:], os.Stdin, os.Stdout, os.Stderr))
}
```

Prova in PowerShell dalla directory del modulo: il risultato atteso su stdout è `2`.

```powershell
"Reti", "Sistemi", "Rust" | go run . -prefisso R
```

Per controllare i codici `0` (successo), `1` (errore di I/O) e `2` (uso errato) esegui il binario compilato, non `go run`.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Combinare file ambiente e flag|Combinare i flag con una configurazione esterna]]
- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/CLI con flag, stream e codici di uscita in Go|CLI con flag, stream e codici di uscita in Go]]

## Fonti

- [Libreria standard: flag.FlagSet](https://pkg.go.dev/flag#FlagSet)
- [Libreria standard: bufio.Scanner](https://pkg.go.dev/bufio#Scanner)
