---
date: 2026-11-30
title: "Go - Testare un handler HTTP"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, test, http]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Servizi HTTP e JSON in Go|Servizi HTTP e JSON in Go]]"
---

# Go - Testare un handler HTTP

Per verificare **stato, header e corpo** chiama il router con `httptest.NewRecorder`: non servono una porta o un client. I tre blocchi formano un file `rotte_test.go` nello stesso package di `rotte()` della [[Programmazione/Go/Pagine/Servizi HTTP e JSON in Go|nota sul catalogo]] (routing di Go 1.22+).

## Inviare una richiesta al router

```go
package catalogo

import (
	"encoding/json"
	"io"
	"mime"
	"net/http"
	"net/http/httptest"
	"testing"
)

func rispostaPer(t *testing.T, metodo, percorso string) *http.Response {
	req := httptest.NewRequest(metodo, percorso, nil)
	rec := httptest.NewRecorder()
	rotte().ServeHTTP(rec, req)
	resp := rec.Result()
	t.Cleanup(func() { resp.Body.Close() })
	return resp
}
```

Passa dal **router**, non dalla sola funzione della rotta: così la prova verifica anche il metodo e il parametro nel percorso. Leggi gli header da `Result()` dopo `ServeHTTP`.

## Controllare il contratto JSON

```go
func TestSchedaHTTP(t *testing.T) {
	resp := rispostaPer(t, http.MethodGet, "/libri/42")
	if resp.StatusCode != http.StatusOK {
		t.Fatalf("stato: %d, atteso 200", resp.StatusCode)
	}
	tipo, _, err := mime.ParseMediaType(resp.Header.Get("Content-Type"))
	if err != nil || tipo != "application/json" {
		t.Fatalf("Content-Type inatteso: %q", resp.Header.Get("Content-Type"))
	}
	body, err := io.ReadAll(resp.Body)
	if err != nil {
		t.Fatal(err)
	}
	var dati map[string]any
	if err := json.Unmarshal(body, &dati); err != nil {
		t.Fatal(err)
	}
	if dati["titolo"] != "Reti" {
		t.Fatalf("titolo: %v, atteso Reti", dati["titolo"])
	}
}
```

Controlla il campo pubblico `titolo`, non l'ordine delle chiavi o gli spazi del JSON. `ParseMediaType` accetta anche un parametro come `charset=utf-8`.

## Distinguere risorsa assente e metodo non consentito

```go
func TestErroriHTTP(t *testing.T) {
	for _, tc := range []struct {
		metodo, percorso string
		stato            int
	}{
		{http.MethodGet, "/libri/0", http.StatusNotFound},
		{http.MethodPost, "/libri/42", http.StatusMethodNotAllowed},
	} {
		t.Run(tc.metodo+tc.percorso, func(t *testing.T) {
			resp := rispostaPer(t, tc.metodo, tc.percorso)
			if resp.StatusCode != tc.stato {
				t.Fatalf("stato: %d, atteso %d", resp.StatusCode, tc.stato)
			}
		})
	}
}
```

Qui interessa lo stato: non presumere che il corpo di errore sia JSON. Per provare invece il percorso completo dal client al server usa `httptest.NewServer`, come nella nota teorica.

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Servizi HTTP e JSON in Go|Router di esempio e test con connessione locale]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Richieste HTTP e risposte JSON|Promemoria: inviare una GET e decodificare la risposta]]

## Fonti

- [Libreria standard: httptest.ResponseRecorder.Result](https://pkg.go.dev/net/http/httptest#ResponseRecorder.Result)
- [Go: metodo e percorso nei pattern del router](https://go.dev/blog/routing-enhancements)
