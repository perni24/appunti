---
date: 2026-11-28
title: "Package, import e directory internal in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, package, import]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Dal modulo al primo eseguibile Go|Dal modulo al primo eseguibile Go]]"
related:
  - "[[Programmazione/Go/Pagine/Dipendenze e versioni dei moduli in Go|Dipendenze e versioni dei moduli in Go]]"
---

# Package, import e directory internal in Go

## Sintesi

Il **modulo** dà un prefisso agli import e ha un `go.mod`; il **package** è l'unità di codice che si importa. Spostare due funzioni in file diversi della stessa directory non le separa: se appartengono allo stesso package, possono ancora usare i nomi non esportati l'una dell'altra. Crea un package separato quando puoi dargli un compito e un'interfaccia riconoscibili.

## Esempio: un comando e il suo catalogo

Parti da una directory vuota. Dalla sua radice inizializza il modulo:

```sh
go mod init example.org/catalogo
```

Crea due file. Il primo è `internal/catalogo/titoli.go`:

```go
package catalogo

import "strings"

func Titolo(s string) string {
	return pulisci(s)
}

func pulisci(s string) string {
	return strings.TrimSpace(s)
}
```

Il secondo è `cmd/elenco/main.go`:

```go
package main

import (
	"fmt"

	"example.org/catalogo/internal/catalogo"
)

func main() {
	fmt.Println(catalogo.Titolo("  Reti  "))
}
```

Dalla radice del modulo:

```sh
go run ./cmd/elenco
```

```text
Reti
```

L'import si costruisce con il percorso del modulo più la directory del package, non con il nome di un file. Nel codice si usa il nome dichiarato dal package (`catalogo`), salvo alias esplicito nell'import. `Titolo` è esportato perché comincia con una lettera maiuscola; `pulisci` rimane accessibile solo al package `catalogo`. La cartella `cmd` è una convenzione per i comandi, non una parola riservata.

## Il confine di internal

`internal` invece è riconosciuto dal comando `go`. Un package sotto `a/internal/b` può essere importato solo da codice nell'albero radicato in `a`. Qui `cmd/elenco` si trova sotto la radice del catalogo, quindi può usare `internal/catalogo`. Se sposti la libreria in `cmd/elenco/internal/catalogo`, un futuro `cmd/report` non potrà importarla, **anche se è nello stesso modulo**. Esportare `Titolo` non supera quel confine.

## Errori comuni

- **Usare `catalogo.pulisci` dal comando:** rendere un package importabile non rende pubblici tutti i suoi nomi. Chiama `Titolo` e lascia privato il dettaglio della pulizia.
- **Importare il comando dalla libreria:** `package main` serve a costruire l'eseguibile. Il comando dipende dalla libreria, non il contrario; i cicli di import non sono ammessi.
- **Creare un `go.mod` in ogni directory:** per questo programma ne basta uno alla radice. Aggiungerne un altro crea un confine di modulo, non semplicemente un altro package.

## Collegamenti

- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Importare package internal|Promemoria: scegliere dove mettere internal]]
- [[Programmazione/Go/Pagine/Dipendenze e versioni dei moduli in Go|Quando una libreria ha un modulo proprio]]

## Fonti

- [Go: organizzare un modulo](https://go.dev/doc/modules/layout)
- [Comando go: regola delle directory internal](https://pkg.go.dev/cmd/go#hdr-Internal_Directories)
