---
date: 2026-12-03
title: "Go - Usare codici stabili per gli stati di un ordine"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, costanti, validazione]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Costanti tipizzate e iota in Go|Costanti tipizzate e iota in Go]]"
related:
  - "[[Programmazione/Go/Pagine/Decodificare JSON in Go|Decodificare JSON in Go]]"
---

# Go - Usare codici stabili per gli stati di un ordine

## Obiettivo

Leggere e scrivere `"created"`, `"paid"` e `"shipped"` senza esporre il numero generato da `iota`. Il codice esterno è un contratto: non tradurlo quando cambi la lingua dell'interfaccia.

## Ricetta

Nello stesso package di [[Programmazione/Go/Pagine/Costanti tipizzate e iota in Go|StatoOrdine]], aggiungi `codici.go`. Per tre stati basta una sola tabella letta nei due sensi.

```go
package main

import "fmt"

var codiciOrdine = [...]struct {
	stato  StatoOrdine
	codice string
}{
	{StatoCreato, "created"},
	{StatoPagato, "paid"},
	{StatoSpedito, "shipped"},
}

func (s StatoOrdine) Codice() (string, bool) {
	for _, voce := range codiciOrdine {
		if voce.stato == s {
			return voce.codice, true
		}
	}
	return "", false
}

func LeggiStato(codice string) (StatoOrdine, error) {
	for _, voce := range codiciOrdine {
		if voce.codice == codice {
			return voce.stato, nil
		}
	}
	return StatoNonImpostato, fmt.Errorf("codice stato sconosciuto: %q", codice)
}
```

- **In scrittura:** per un ordine pagato, `StatoPagato.Codice()` restituisce `"paid", true`. Salva la stringa solo se `ok` è vero; non salvare `int(StatoPagato)`.
- **In lettura:** `LeggiStato("paid")` restituisce `StatoPagato, nil`. Un codice vuoto o sconosciuto produce un errore: controllalo prima di usare lo stato. Non sostituire automaticamente un codice nuovo con «creato».

Con il tipo dell'esempio, `json.Marshal(StatoPagato)` produce il numero `2`, non la stringa `"paid"`. Per un campo JSON di tipo stringa, assegna al campo il risultato verificato di `Codice()`, non lo stato numerico.

## Test da conservare

In `codici_test.go`, fissa i valori del contratto indipendentemente dalla tabella. Verificare solo il viaggio di andata e ritorno non basta: due conversioni sbagliate in modo coerente passerebbero lo stesso test.

```go
package main

import "testing"

func TestCodiciOrdine(t *testing.T) {
	for stato, codice := range map[StatoOrdine]string{
		StatoCreato: "created", StatoPagato: "paid", StatoSpedito: "shipped",
	} {
		if got, ok := stato.Codice(); !ok || got != codice {
			t.Errorf("stato %d: codice %q, ok=%t; atteso %q", stato, got, ok, codice)
		}
		if got, err := LeggiStato(codice); err != nil || got != stato {
			t.Errorf("codice %q: stato %d, errore %v; atteso %d", codice, got, err, stato)
		}
	}
	if _, err := LeggiStato("archived"); err == nil {
		t.Error("codice sconosciuto accettato")
	}
	if _, ok := StatoNonImpostato.Codice(); ok {
		t.Error("valore zero esportato")
	}
}
```

```sh
go test -run '^TestCodiciOrdine$' -count=1
```

## Collegamenti

- [[Programmazione/Go/Pagine/Costanti tipizzate e iota in Go|Perché riordinare iota può cambiare i numeri]]
- [[Programmazione/Go/Pagine/Decodificare JSON in Go|Validare i campi dopo la decodifica]]

## Fonti

- [Go: come encoding/json.Marshal codifica interi e stringhe](https://pkg.go.dev/encoding/json#Marshal)
