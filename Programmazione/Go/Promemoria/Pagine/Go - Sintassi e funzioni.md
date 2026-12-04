---
date: 2026-11-30
title: "Go - Sintassi e funzioni"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: base
tags: [go, promemoria, sintassi]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Variabili, costanti e tipi di base in Go|Variabili, costanti e tipi di base in Go]]"
  - "[[Programmazione/Go/Pagine/Condizioni, cicli e funzioni in Go|Condizioni, cicli e funzioni in Go]]"
---

# Go - Sintassi e funzioni

## Dichiarare e aggiornare

Dentro una funzione, con `fmt`. Usa `:=` per introdurre una variabile, `=` per riassegnarla.

```go
const soglia = 2
var disponibili int
disponibili = 3
inPrestito := disponibili - soglia
fmt.Println(inPrestito) // 1
```

## Filtrare durante un ciclo

Dentro una funzione, con `fmt`. `_` scarta l'indice; `continue` passa al prossimo elemento.

```go
totale := 0
for _, copie := range []int{2, 0, 3} {
	if copie == 0 {
		continue
	}
	totale += copie
}
fmt.Println(totale) // 5
```

## Restituire valore ed esito

Dichiarazione a livello di package, senza import:

```go
func primo(titoli []string) (string, bool) {
	if len(titoli) == 0 {
		return "", false
	}
	return titoli[0], true
}
```

Uso nella funzione chiamante: `titolo, ok := primo(titoli)`. Controlla `ok`, non `titolo != ""`: una stringa vuota può essere il primo elemento valido.

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Variabili, costanti e tipi di base in Go|Variabili, costanti e tipi di base in Go]]
- [[Programmazione/Go/Pagine/Condizioni, cicli e funzioni in Go|Condizioni, cicli e funzioni in Go]]

## Fonti

- [Specifica Go: dichiarazioni brevi](https://go.dev/ref/spec#Short_variable_declarations)
