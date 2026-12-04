---
date: 2026-12-01
title: "Go - Passare callback e catturare variabili"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, funzioni, callback, closure]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Funzioni come valori, callback e closure in Go|Funzioni come valori, callback e closure in Go]]"
---

# Go - Passare callback e catturare variabili

## Visitare un elenco fino al primo errore

Import: `errors`. Passa `usa` senza parentesi; è il ciclo a chiamarla, in ordine e senza conservarla. Una callback mancante viene rifiutata anche se l'elenco è vuoto.

```go
func visitaElenco(titoli []string, usa func(string) error) error {
	if usa == nil {
		return errors.New("callback mancante")
	}
	for _, titolo := range titoli {
		if err := usa(titolo); err != nil {
			return err
		}
	}
	return nil
}
```

## Ricordare i titoli già visti in un lotto

Import: `fmt`. `verifica := senzaDuplicati()` crea un verificatore; `visitaElenco(titoli, verifica)` lo usa. Crea un nuovo verificatore per ogni lotto, oppure riusa il precedente per cercare duplicati anche tra lotti. Il confronto è esatto e distingue maiuscole e minuscole.

```go
func senzaDuplicati() func(string) error {
	visti := make(map[string]bool)
	return func(titolo string) error {
		if visti[titolo] {
			return fmt.Errorf("titolo duplicato: %q", titolo)
		}
		visti[titolo] = true
		return nil
	}
}
```

## Preparare funzioni da chiamare dopo un ciclo

Import: `fmt`. Con versione del **linguaggio** Go 1.22 o successiva (normalmente la direttiva `go` in `go.mod`), usa `:=` nel `range` per avere indice e titolo distinti per iterazione.

```go
func preparaEtichette(titoli []string) []func() string {
	azioni := make([]func() string, 0, len(titoli))
	for i, titolo := range titoli {
		azioni = append(azioni, func() string {
			return fmt.Sprintf("%d: %s", i+1, titolo)
		})
	}
	return azioni
}
```

Con `azioni := preparaEtichette([]string{"Reti", "Go"})`, chiamare prima `azioni[1]()` e poi `azioni[0]()` produce `2: Go` e `1: Reti`. Se il modulo usa la semantica precedente a Go 1.22, crea copie locali con `i, titolo := i, titolo` **dentro il corpo del ciclo**, prima della closure.

## Collegamenti

- [[Programmazione/Go/Pagine/Funzioni come valori, callback e closure in Go|Teoria: firma, cattura e durata dello stato]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Leggere e scrivere testo per righe|Usare lo stesso verificatore con visitaTitoli su uno stream]]

## Fonti

- [Specifica Go: funzioni letterali](https://go.dev/ref/spec#Function_literals); [Go: semantica dei cicli per versione del modulo](https://go.dev/blog/loopvar-preview).
