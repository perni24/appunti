---
date: 2026-11-30
title: "Go - Build e verifica dei binari"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, build, distribuzione]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Dal modulo al primo eseguibile Go|Dal modulo al primo eseguibile Go]]"
related:
  - "[[Programmazione/Go/Pagine/Benchmark, profiling e distribuzione in Go|Benchmark, profiling e distribuzione in Go]]"
---

# Go - Build e verifica dei binari

Esegui i comandi nella cartella del `package main`. Qui la [[Programmazione/Go/Pagine/Benchmark, profiling e distribuzione in Go|CLI di esempio]] unisce i titoli ricevuti come argomenti. I percorsi dopo `-o` sono file di uscita: una nuova build li sovrascrive.

## Provare la build locale su Windows

**Compila** con la toolchain configurata per il tuo PC. `-trimpath` rimuove i percorsi locali del filesystem registrati nel binario; non sceglie il sistema di destinazione.

```sh
go build -trimpath -o catalogo.exe .
```

**Avvia il file prodotto** da PowerShell. Con i sorgenti di esempio deve stampare `Reti | Rust`; così verifichi il binario che intendi consegnare, non una nuova esecuzione con `go run`.

```powershell
.\catalogo.exe Reti Rust
```

## Preparare un binario per Linux amd64

**Da PowerShell su Windows**, compila in un processo figlio: le variabili del target non cambiano la build successiva della sessione corrente. L'esempio è Go puro: se il progetto richiede cgo, servono una toolchain C e librerie adatte al target, non basta disattivarlo.

```powershell
powershell.exe -NoProfile -Command {
    $env:GOOS = 'linux'
    $env:GOARCH = 'amd64'
    $env:CGO_ENABLED = '0'
    go build -trimpath -o catalogo-linux-amd64 .
    exit $LASTEXITCODE
}
```

**Ispeziona il file senza eseguirlo.** Cerca `GOOS=linux`, `GOARCH=amd64` e `CGO_ENABLED=0`. Il nome del file non prova che il target sia corretto; i metadati non sostituiscono una prova di avvio su Linux amd64.

```sh
go version -m catalogo-linux-amd64
```

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Benchmark, profiling e distribuzione in Go|Stessa build da shell POSIX e verifiche da fare in CI]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Comandi di test|Verifiche sul sorgente prima della build]]

## Fonti

- [Go: compilazione e flag di build](https://pkg.go.dev/cmd/go#hdr-Compile_packages_and_dependencies)
- [Go: lettura dei metadati del binario](https://pkg.go.dev/cmd/go#hdr-Print_Go_version)
