---
date: 2026-12-01
title: "Go - Esportare documenti e righe JSON"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, json, dati]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Scrivere JSON in Go|Scrivere JSON in Go]]"
---

# Go - Esportare documenti e righe JSON

## Inviare una chiave assente, nulla o numerica

Import: `encoding/json`. Per un aggiornamento parziale, `presente` decide se inviare la chiave; il puntatore ne decide il valore. Il significato di `null` va concordato con chi riceve il documento.

```go
func aggiornaCopie(presente bool, copie *int) ([]byte, error) {
	campi := make(map[string]*int)
	if presente {
		campi["copie"] = copie
	}
	return json.Marshal(campi)
}
```

Con `zero := 0`: `aggiornaCopie(false, nil)` produce `{}`; `aggiornaCopie(true, nil)` produce `{"copie":null}`; `aggiornaCopie(true, &zero)` produce `{"copie":0}`.

## Esportare una lista che non deve mai essere null

Import: `encoding/json`. Normalizza solo il campo per cui il contratto richiede un array e lascialo senza `omitempty`. Con input nil o vuoto la chiave `titoli` rimane presente con valore `[]`.

```go
func esportaCatalogo(titoli []string) ([]byte, error) {
	if titoli == nil {
		titoli = []string{}
	}
	out := struct {
		Titoli []string `json:"titoli"`
	}{Titoli: titoli}
	return json.MarshalIndent(out, "", "  ")
}
```

## Scrivere un record per riga

Import: `encoding/json`, `fmt`, `io`. Usa un solo encoder senza indentazione. Un ritorno a capo dentro un titolo viene rappresentato come escape JSON: non divide il record in due righe fisiche.

```go
type Valutazione struct {
	Titolo    string  `json:"titolo"`
	Punteggio float64 `json:"punteggio"`
}

func scriviValutazioni(w io.Writer, valori []Valutazione) error {
	enc := json.NewEncoder(w)
	for i, v := range valori {
		if err := enc.Encode(v); err != nil {
			return fmt.Errorf("record %d: %w", i+1, err)
		}
	}
	return nil
}
```

Una sequenza vuota scrive zero righe, non `[]`. Se il writer fallisce, può essere già presente un record parziale: non ripartire dal primo senza decidere come gestire l'output già scritto.

## Collegamenti

- [[Programmazione/Go/Pagine/Scrivere JSON in Go|Teoria: Marshal, Encoder e opzioni dei campi]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Validare un documento JSON|Controllare che l'input sia un unico documento, non JSON Lines]]

## Fonti

- [Go: MarshalIndent](https://pkg.go.dev/encoding/json#MarshalIndent) e [Encoder.Encode](https://pkg.go.dev/encoding/json#Encoder.Encode).
