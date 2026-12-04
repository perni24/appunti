---
date: 2026-11-28
title: "Go - Comandi del modulo"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: base
tags: [go, promemoria, moduli]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Dal modulo al primo eseguibile Go|Dal modulo al primo eseguibile Go]]"
related:
  - "[[Programmazione/Go/Pagine/Dipendenze e versioni dei moduli in Go|Dipendenze e versioni dei moduli in Go]]"
---

# Go - Comandi del modulo

## Ambiente

**Versione della toolchain disponibile:**

```sh
go version
```

**Percorso del `go.mod` attivo:** esegui dalla cartella che intendi compilare. Se non restituisce il percorso del tuo file, verifica la directory prima di creare un nuovo modulo.

```sh
go env GOMOD
```

**Creare un modulo:** solo in una nuova directory di progetto; cambia il percorso di esempio.

```sh
go mod init example.org/catalogo
```

## Lavorare sul package

**Eseguire** il comando del package corrente (richiede `package main` e `func main()`):

```sh
go run .
```

**Compilare senza eseguire:** nel progetto di esempio crea o sovrascrive il binario locale.

```sh
go build .
```

**Formattare** i sorgenti dei package sotto la directory corrente: modifica i file che ne hanno bisogno.

```sh
go fmt ./...
```

## Controllare le dipendenze

**Quali package contiene il progetto?** Dalla radice del modulo, elenca i package sotto la directory corrente. Non è l'elenco delle dipendenze esterne.

```sh
go list ./...
```

**Quali moduli e versioni sono selezionati?** Include il modulo principale e segnala le eventuali sostituzioni con `=>`.

```sh
go list -m all
```

**Controllare senza modificare** (Go 1.23 o successivo): se `go.mod` o `go.sum` richiedono correzioni, stampa il diff e termina con codice diverso da zero. Utile in CI; può comunque scaricare dipendenze nella cache.

```sh
go mod tidy -diff
```

**Applicare le correzioni:** allinea i file del modulo agli import, compresi quelli dei test. Controlla il diff prima del commit: questo comando non serve ad aggiornare tutte le dipendenze all'ultima versione.

```sh
go mod tidy
```

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Dal modulo al primo eseguibile Go|Procedura completa: dal modulo all'eseguibile]]
- [[Programmazione/Go/Pagine/Dipendenze e versioni dei moduli in Go|Esempio con due moduli, versionamento e replace]]

## Fonti

- [Comando go: ambiente, moduli, esecuzione e formattazione](https://pkg.go.dev/cmd/go)
- [Riferimento dei moduli: go mod tidy](https://go.dev/ref/mod#go-mod-tidy)
