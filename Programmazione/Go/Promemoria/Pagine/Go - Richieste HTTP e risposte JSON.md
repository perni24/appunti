---
date: 2026-11-30
title: "Go - Richieste HTTP e risposte JSON"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, http, json]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Servizi HTTP e JSON in Go|Servizi HTTP e JSON in Go]]"
  - "[[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|Scadenze e cancellazione con context in Go]]"
---

# Go - Richieste HTTP e risposte JSON

## Scrivere una risposta JSON

Funzione da chiamare in un handler, con `encoding/json` e `net/http`. Imposta gli header prima di scrivere il corpo. Se la scrittura fallisce a risposta iniziata, registra l'errore invece di inviare un secondo stato.

```go
type Scheda struct {
	Titolo string `json:"titolo"`
}

func scriviScheda(w http.ResponseWriter, s Scheda) error {
	w.Header().Set("Content-Type", "application/json")
	return json.NewEncoder(w).Encode(s)
}
```

## Controllare lo stato prima di decodificare

Con `encoding/json`, `fmt`, `net/http` e `strings`. Il contratto qui prevede `200 OK` e un titolo non vuoto: `{}` è JSON valido ma non è una scheda valida.

```go
func decodificaScheda(resp *http.Response) (Scheda, error) {
	if resp.StatusCode != http.StatusOK {
		return Scheda{}, fmt.Errorf("scheda: HTTP %d", resp.StatusCode)
	}
	var s Scheda
	if err := json.NewDecoder(resp.Body).Decode(&s); err != nil {
		return Scheda{}, fmt.Errorf("scheda JSON: %w", err)
	}
	if strings.TrimSpace(s.Titolo) == "" {
		return Scheda{}, fmt.Errorf("scheda senza titolo")
	}
	return s, nil
}
```

## Eseguire una GET cancellabile

Con `context` e `net/http`, nello stesso package. Passa un client riusabile con `Timeout` configurato oppure un contesto con scadenza. `Do` non considera un `404` un errore di trasporto.

```go
func carica(ctx context.Context, client *http.Client, url string) (Scheda, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return Scheda{}, err
	}
	resp, err := client.Do(req)
	if err != nil {
		return Scheda{}, err
	}
	defer resp.Body.Close()
	return decodificaScheda(resp)
}
```

`carica` chiude il corpo anche quando lo stato non è 200 o la decodifica fallisce.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Esportare documenti e righe JSON|Scegliere quali campi serializzare prima di inviare i dati]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Validare un documento JSON|Controllare campi e fine del documento dopo lo stato HTTP]]
- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Servizi HTTP e JSON in Go|Servizi HTTP e JSON in Go]]
- [[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|Scadenze e cancellazione con context in Go]]

## Fonti

- [Libreria standard: http.Client.Do](https://pkg.go.dev/net/http#Client.Do)
- [Libreria standard: json.Decoder.Decode](https://pkg.go.dev/encoding/json#Decoder.Decode)
