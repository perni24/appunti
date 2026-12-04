---
date: 2026-12-03
title: "Go - Rinominare un tipo pubblico con un alias"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, alias, api]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Tipi definiti e alias in Go|Tipi definiti e alias in Go]]"
related:
  - "[[Programmazione/Go/Pagine/Dipendenze e versioni dei moduli in Go|Dipendenze e versioni dei moduli in Go]]"
---

# Go - Rinominare un tipo pubblico con un alias

## Obiettivo

Passare da `catalogo.IDLibro` a `catalogo.IDVolume` senza imporre a tutti i chiamanti di cambiare nello stesso momento. Il vecchio nome deve funzionare anche come chiave di una mappa, non solo in una singola chiamata.

## Ricetta

In un modulo di prova vuoto:

```sh
go mod init example.org/biblioteca
```

Crea la directory `catalogo`. In `catalogo/id.go` sposta la definizione e i suoi metodi sul nuovo nome; lascia il vecchio come alias.

```go
package catalogo

import "strconv"

type IDVolume uint64

func (id IDVolume) Chiave() string {
	return "volume:" + strconv.FormatUint(uint64(id), 10)
}

// Deprecated: usa IDVolume.
type IDLibro = IDVolume
```

In `catalogo/id_test.go`, usa un package di test esterno per verificare ciò che vede un chiamante:

```go
package catalogo_test

import (
	"testing"

	"example.org/biblioteca/catalogo"
)

func TestVecchioNome(t *testing.T) {
	var prima catalogo.IDLibro = 12
	var dopo catalogo.IDVolume = prima
	vecchiaMappa := map[catalogo.IDLibro]string{prima: "Atlante"}
	var nuovaMappa map[catalogo.IDVolume]string = vecchiaMappa
	if nuovaMappa[dopo] != "Atlante" || prima.Chiave() != "volume:12" {
		t.Fatal("il vecchio nome non conserva chiave o metodo")
	}
}
```

```sh
go test ./...
```

**Limite:** il nome del tipo definito ora è `IDVolume`: per esempio `fmt.Printf("%T", prima)` stampa `catalogo.IDVolume`. Se log, registri basati su reflection o altri consumatori dipendono da `catalogo.IDLibro`, mantieni inizialmente la definizione originale e pubblica `type IDVolume = IDLibro`. Rimuovere il nome vecchio in seguito è comunque una modifica incompatibile per chi lo usa ancora.

## Collegamenti

- [[Programmazione/Go/Pagine/Tipi definiti e alias in Go|Quando usare una definizione invece di un alias]]
- [[Programmazione/Go/Pagine/Dipendenze e versioni dei moduli in Go|Distinguere una migrazione compatibile da una modifica maggiore]]

## Fonti

- [Go Blog: alias e migrazioni graduali delle API](https://go.dev/blog/alias-names)
