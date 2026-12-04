---
date: 2026-12-01
title: "Go - Scrivere e leggere Problem Details"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, http, json, errori]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Validare un body JSON HTTP|Go - Validare un body JSON HTTP]]"
related:
  - "[[Programmazione/Go/Pagine/Errori HTTP con Problem Details in Go|Errori HTTP con Problem Details in Go]]"
---

# Go - Scrivere e leggere Problem Details

## Obiettivo

Rispondere con `application/problem+json` agli errori di `POST /schede/verifica`. Usa il modulo e il validatore del [[Programmazione/Go/Promemoria/Pagine/Go - Validare un body JSON HTTP|promemoria sul body JSON]]: i due file seguenti sono nello stesso `package main`. La variante ha un formato di errore fisso, non negozia la risposta tramite `Accept`.

## Server: cambiare la rappresentazione, non i controlli

File `problemi.go`. Un solo valore alimenta sia `WriteHeader` sia il campo JSON `status`. Gli header impostati da `controllaScheda` restano presenti.

```go
package main

import (
	"encoding/json"
	"log"
	"net/http"
)

const tipiProblema = "https://catalogo.example/problemi/"

type problema struct {
	Tipo   string `json:"type"`
	Titolo string `json:"title"`
	Stato  int    `json:"status"`
}

func verificaConProblemi(w http.ResponseWriter, r *http.Request) {
	p := controllaScheda(w, r)
	if p == nil {
		w.WriteHeader(http.StatusNoContent)
		return
	}
	w.Header().Set("Content-Type", "application/problem+json")
	w.WriteHeader(p.stato)
	if err := json.NewEncoder(w).Encode(problema{tipiProblema + p.tipo, p.messaggio, p.stato}); err != nil {
		log.Printf("scrittura della risposta di errore: %v", err)
	}
}
```

## Client: scegliere l'azione per i due 415 noti

File `client.go`. Il chiamante chiude `resp.Body`. La funzione gestisce il contratto di **questa** POST: `204` significa successo; approfondisce solo i `415`. Legge al massimo 16 KiB più un byte di controllo, senza richiedere campi o estensioni che non usa.

```go
package main

import (
	"encoding/json"
	"fmt"
	"io"
	"mime"
	"net/http"
)

func azioneScheda(resp *http.Response) string {
	if resp.StatusCode == http.StatusNoContent {
		return "scheda valida"
	}
	fallback := fmt.Sprintf("HTTP %d", resp.StatusCode)
	formato, _, err := mime.ParseMediaType(resp.Header.Get("Content-Type"))
	if resp.StatusCode != http.StatusUnsupportedMediaType || err != nil || formato != "application/problem+json" {
		return fallback
	}
	const limite = 16 * 1024
	b, err := io.ReadAll(io.LimitReader(resp.Body, limite+1))
	if err != nil || len(b) > limite {
		return fallback
	}
	var campi map[string]json.RawMessage
	var tipo string
	if json.Unmarshal(b, &campi) != nil || json.Unmarshal(campi["type"], &tipo) != nil {
		return fallback
	}
	switch tipo {
	case tipiProblema + "tipo-contenuto":
		return "invia application/json"
	case tipiProblema + "codifica-contenuto":
		return "invia il corpo senza compressione"
	default:
		return fallback
	}
}
```

## Debug rapido

- **Il client vede `200` anziché `415`:** imposta gli header e chiama `WriteHeader` prima di scrivere il JSON. Se la scrittura fallisce dopo quel punto, registra l'errore: non inviare un secondo stato.
- **Il server restituisce testo:** monta `verificaConProblemi`, non `verificaScheda`. Non usare `http.Error` per serializzare un Problem Details.
- **Un nuovo errore appare come `HTTP 415`:** è il comportamento previsto per un tipo non gestito. Aggiungi un ramo solo se il client può proporre una correzione specifica.

## Collegamenti

- [[Programmazione/Go/Pagine/Errori HTTP con Problem Details in Go|Significato dei campi e main eseguibile]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Richieste HTTP e risposte JSON|Distinguere errori di trasporto e risposte HTTP]]

## Fonti

- [RFC 9457, formato JSON](https://www.rfc-editor.org/rfc/rfc9457.html#section-3) e [Go: http.ResponseWriter](https://pkg.go.dev/net/http#ResponseWriter).
