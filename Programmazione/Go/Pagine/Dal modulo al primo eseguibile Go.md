---
date: 2026-11-28
title: "Dal modulo al primo eseguibile Go"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: base
tags: [go, moduli, compilazione]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Comandi del modulo|Go: comandi del modulo]]"
---

# Dal modulo al primo eseguibile Go

## Obiettivo

Partire da una cartella vuota e ottenere un programma che stampa una riga. Un **modulo** è l'insieme di package identificato dal percorso in `go.mod`. Un **package** raggruppa i file sorgente che si compilano insieme. In questo caso il modulo contiene un solo package, `main`, e produce un comando eseguibile.

## Preparare il modulo

Serve la [toolchain ufficiale di Go](https://go.dev/doc/install). Apri il terminale in una **nuova cartella vuota**, fuori da altri progetti e dal vault, e verifica che il comando sia disponibile:

```sh
go version
```

Inizializza il modulo una sola volta nella cartella:

```sh
go mod init example.org/catalogo
```

Il comando crea `go.mod` con il percorso del modulo e la direttiva `go`. `example.org/catalogo` è un identificativo di esempio: non pubblica un repository e non occorre visitare quel dominio. Questo programma usa solo la libreria standard.

## Scrivere ed eseguire il programma

Crea `main.go` accanto a `go.mod`:

```go
package main

import "fmt"

func main() {
	fmt.Println("Catalogo pronto")
}
```

`package main` indica un comando; `func main()`, senza parametri o risultati, ne è il punto di ingresso. `fmt.Println` scrive su standard output e conclude la riga.

```sh
go run .
```

Il punto indica il package nella directory corrente. Go lo compila e lo esegue: in terminale appare `Catalogo pronto`. Per ottenere invece un eseguibile nella cartella, senza avviarlo:

```sh
go build .
```

Per questo modulo il file è `catalogo` su Linux/macOS o `catalogo.exe` su Windows. Una seconda compilazione riuscita può sovrascrivere l'eseguibile precedente. Su Linux/macOS puoi avviarlo con `./catalogo`; in PowerShell con `.\catalogo.exe`.

## Debug rapido

- **`go` non riconosciuto:** risolvi prima l'installazione o il `PATH`; creare un `go.mod` non installa il compilatore.
- **Il comando non trova il modulo:** controlla la directory corrente. Non creare un secondo `go.mod` per rimediare a un terminale aperto nella cartella sbagliata.
- **Il package contiene due funzioni `main`:** gli esempi successivi sono autonomi. Sostituisci il contenuto di `main.go` nel modulo di prova oppure usa un modulo separato.

## Collegamenti

- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Pagine/Variabili, costanti e tipi di base in Go|Proseguire con variabili e tipi]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Comandi del modulo|Comandi del modulo]]

## Fonti

- [Go: primo programma e inizializzazione del modulo](https://go.dev/doc/tutorial/getting-started)
- [Go: organizzazione dei sorgenti in moduli](https://go.dev/doc/modules/managing-source)
- [Comando go: run e build](https://pkg.go.dev/cmd/go)
