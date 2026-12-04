---
date: 2026-11-30
title: "Go - Comandi di test"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, test, copertura]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Test tabellari, esempi e fuzzing in Go|Test tabellari, esempi e fuzzing in Go]]"
  - "[[Programmazione/Go/Pagine/Stato condiviso e mutex in Go|Stato condiviso e mutex in Go]]"
---

# Go - Comandi di test

## Eseguire e isolare

Dalla radice del modulo, esegui i test di tutti i package sottostanti:

```sh
go test ./...
```

Per forzare una nuova esecuzione senza svuotare la cache di compilazione:

```sh
go test -count=1 ./...
```

Per isolare un sottotest, entra nel package che lo contiene. Qui i nomi sono quelli della [[Programmazione/Go/Pagine/Test tabellari, esempi e fuzzing in Go|nota sui ripiani]]; controlla che nell'output compaia `TestLeggiRipiano/massimo`, non solo `PASS`.

```sh
go test -v -run '^TestLeggiRipiano$/^massimo$' .
```

## Leggere la copertura per funzione

Genera o sovrascrivi `copertura.out` nella directory corrente:

```sh
go test -coverprofile=copertura.out ./...
```

Dalla stessa directory, leggi il profilo appena generato. La percentuale indica istruzioni coperte, non asserzioni verificate.

```sh
go tool cover -func=copertura.out
```

## Controllare gli accessi concorrenti

Esegui i test con il race detector. Servono un target supportato e cgo; su Windows anche un compilatore C compatibile con MinGW-w64. Un'esecuzione senza segnalazioni non esclude race nei percorsi non attraversati.

```sh
go test -race -count=1 ./...
```

## Generare nuovi input per un fuzz target

Dal package dell'esempio sui ripiani (Go 1.18+). Tre secondi limitano la fase di fuzzing, non l'intero comando. Un input che riproduce un fallimento può essere salvato in `testdata/fuzz/`.

```sh
go test -fuzz '^FuzzLeggiRipiano$' -fuzztime=3s .
```

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Test tabellari, esempi e fuzzing in Go|Test tabellari, esempi e fuzzing in Go]]
- [[Programmazione/Go/Pagine/Stato condiviso e mutex in Go|Stato condiviso e mutex in Go]]

## Fonti

- [Comando go: flag di test](https://pkg.go.dev/cmd/go#hdr-Testing_flags)
- [Go: requisiti e limiti del race detector](https://go.dev/doc/articles/race_detector)
