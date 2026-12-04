---
date: 2026-11-28
title: "Dipendenze e versioni dei moduli in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, moduli, dipendenze]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Package, import e directory internal in Go|Package, import e directory internal in Go]]"
related: []
---

# Dipendenze e versioni dei moduli in Go

## Sintesi

Un `import` identifica un package, non la sua versione. Per le dipendenze esterne, `go.mod` descrive i requisiti sui **moduli** che forniscono quei package; `go.sum` conserva le impronte usate per verificare i file scaricati. Se trovi due versioni in `go.sum` non significa che il programma le stia compilando entrambe.

## Esempio: provare una libreria locale

Prepara due directory sorelle, `etichette/` e `app/`. L'esempio non richiede rete né una pubblicazione: `replace` farà leggere la libreria direttamente dal disco.

In `etichette/` inizializza il suo modulo:

```sh
go mod init example.org/etichette
```

In `etichette/etichetta.go`:

```go
package etichette

func Segnatura(id string) string { return "LIB-" + id }
```

In `app/` inizializza il modulo dell'applicazione:

```sh
go mod init example.org/catalogo
```

In `app/main.go`:

```go
package main

import (
	"fmt"

	"example.org/etichette"
)

func main() {
	fmt.Println(etichette.Segnatura("42"))
}
```

Esegui i comandi seguenti da `app/`. Indica prima **dove** leggere la libreria:

```sh
go mod edit -replace=example.org/etichette=../etichette
```

Dichiara poi **quale versione** richiede l'applicazione:

```sh
go mod edit -require=example.org/etichette@v1.2.0
```

Allinea i requisiti agli import del codice e dei test:

```sh
go mod tidy
```

Esegui l'applicazione:

```sh
go run .
```

```text
LIB-42
```

Il requisito resta `v1.2.0`, ma `replace` lo soddisfa con **i file attuali** di `../etichette`: non verifica che corrispondano a un tag. Non aspettarti un `go.sum` per questa sola dipendenza locale. Per vedere versione selezionata e sostituzione effettiva usa:

```sh
go list -m all
```

## Quando la dipendenza è pubblicata

- Senza `replace`, `go get percorso-del-modulo@vX.Y.Z` richiede la versione indicata e aggiorna `go.mod`; può cambiare anche altri requisiti. Controlla il diff ed esegui i test. `go mod tidy` serve invece a riconciliare requisiti e import, non ad aggiornare tutto all'ultima versione.
- Per uno stesso percorso di modulo Go seleziona la più alta tra le versioni **richieste dal grafo**, non la più nuova disponibile in rete. Di norma una major da v2 in poi ha un percorso distinto (per esempio `example.org/etichette/v2`), anche negli import.
- Conserva in Git `go.mod` e, se generato, `go.sum`. Quest'ultimo verifica l'integrità, non decide la versione. Un `replace` locale può interrompere la build di un collega o della CI se la directory sorella non esiste; non usarlo come sostituto della pubblicazione di un tag.

## Collegamenti

- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Comandi del modulo|Promemoria dei comandi del modulo]]

## Fonti

- [Go Modules Reference: requisiti, sostituzioni, selezione e checksum](https://go.dev/ref/mod)
- [Go: gestire le dipendenze](https://go.dev/doc/modules/managing-dependencies)
