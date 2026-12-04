---
date: 2026-11-30
title: "Go - Importare package internal"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, package, import, internal]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Package, import e directory internal in Go|Package, import e directory internal in Go]]"
---

# Go - Importare package internal

**Chi deve poter importare il package?** Metti `internal` sotto il loro antenato comune. Per un import che contiene `internal`, il codice chiamante deve trovarsi nell'albero che ha per radice la directory **immediatamente sopra** `internal`.

| Posizione del package | Da `cmd/importa` | Da `cmd/esporta` |
| --- | --- | --- |
| `cmd/importa/internal/righe` | Sì | No, anche se è nello stesso modulo |
| `internal/righe` alla radice del modulo | Sì | Sì |

## Limitare un helper a un comando

Esempio in un modulo con `module example.org/catalogo` nel `go.mod` alla radice. Sostituisci il prefisso negli import se il tuo modulo ha un altro nome.

**`cmd/importa/internal/righe/campi.go`** (Go 1.18+ per `strings.Cut`):

```go
package righe

import "strings"

func PrimoCampo(riga string) string {
	primo, _, _ := strings.Cut(riga, ";")
	return primo
}
```

**`cmd/importa/main.go`**: importa la directory del package, non il singolo file.

```go
package main

import (
	"fmt"

	"example.org/catalogo/cmd/importa/internal/righe"
)

func main() {
	fmt.Println(righe.PrimoCampo("Reti;2"))
}
```

Dalla radice, esegui il comando: deve stampare `Reti`.

```sh
go run ./cmd/importa
```

## Condividere l'helper con un secondo comando

Se lo stesso import in `cmd/esporta/main.go` dà `use of internal package ... not allowed`, rendere maiuscolo il nome della funzione non serve: `PrimoCampo` è già esportato. **Se entrambi devono usarlo:**

1. Sposta `cmd/importa/internal/righe` in `internal/righe` alla radice, mantenendo `package righe`.
2. In entrambi i comandi usa l'import `"example.org/catalogo/internal/righe"`. Non serve un secondo `go.mod`.
3. Dalla radice compila entrambi senza avviarli:

```sh
go build ./cmd/importa ./cmd/esporta
```

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Package, import e directory internal in Go|Teoria: package, nomi esportati e confine di internal]]
- [[Programmazione/Go/Pagine/Record CSV e flussi di dati in Go|Quando un campo può contenere il separatore: usare un parser CSV invece di strings.Cut]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Comandi del modulo|Trovare il modulo attivo ed elencare i package]]

## Fonti

- [Comando go: regola di import delle directory internal](https://pkg.go.dev/cmd/go#hdr-Internal_Directories)
- [Go: organizzare package e comandi in un modulo](https://go.dev/doc/modules/layout)
