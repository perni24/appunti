---
date: 2026-11-30
title: "Servizi HTTP e JSON in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, http, json, test]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|Scadenze e cancellazione con context in Go]]"
related: []
---

# Servizi HTTP e JSON in Go

## Sintesi

Un endpoint non restituisce solo dati: **metodo, percorso, stato e rappresentazione** fanno parte del contratto. Il server sceglie lo stato prima di scrivere il corpo; il client distingue gli errori di trasporto dalle risposte HTTP non riuscite. Un `404` è una risposta ricevuta, non un errore di `Client.Do`.

## Esempio: leggere la scheda di un libro

Moduli con Go 1.22 o successivo: `ServeMux` riconosce metodo e parametro nel pattern. Inserisci in `catalogo.go`:

```go
package catalogo

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
)

type Libro struct {
	Titolo string `json:"titolo"`
}

func rotte() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("GET /libri/{id}", func(w http.ResponseWriter, r *http.Request) {
		if r.PathValue("id") != "42" {
			http.NotFound(w, r)
			return
		}
		w.Header().Set("Content-Type", "application/json")
		_ = json.NewEncoder(w).Encode(Libro{Titolo: "Reti"})
	})
	return mux
}

func leggi(ctx context.Context, client *http.Client, url string) (Libro, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return Libro{}, err
	}
	resp, err := client.Do(req)
	if err != nil {
		return Libro{}, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return Libro{}, fmt.Errorf("lettura scheda: HTTP %d", resp.StatusCode)
	}
	var libro Libro
	if err := json.NewDecoder(resp.Body).Decode(&libro); err != nil {
		return Libro{}, fmt.Errorf("decodifica scheda: %w", err)
	}
	return libro, nil
}
```

In `catalogo_test.go` il server apre una porta locale libera, il client attraversa davvero HTTP e `Close` libera il listener a fine test:

```go
package catalogo

import (
	"context"
	"net/http/httptest"
	"testing"
	"time"
)

func TestLeggi(t *testing.T) {
	s := httptest.NewServer(rotte())
	defer s.Close()
	client := s.Client()
	client.Timeout = 2 * time.Second
	libro, err := leggi(context.Background(), client, s.URL+"/libri/42")
	if err != nil || libro.Titolo != "Reti" {
		t.Fatalf("libro=%+v, errore=%v", libro, err)
	}
}
```

Dalla directory del modulo:

```sh
go test -v .
```

## Dove si può sbagliare

- **Gestire tutto come JSON:** il `404` dell'esempio ha un corpo testuale. Controllare lo stato prima di decodificare evita di nascondere il vero problema dietro un errore JSON. Per dati esterni valida anche i campi obbligatori: `{}` è JSON valido ma non contiene un titolo.
- **Correggere lo stato dopo aver scritto:** la prima scrittura invia gli header (e, senza `WriteHeader`, lo stato 200). Un errore di scrittura mentre si invia una risposta va registrato, non trasformato in un secondo stato. Qui il valore da codificare contiene solo una stringa; l'esempio omette il logging degli errori di trasporto lato server.
- **Confondere timeout del client e del server:** riusa un client con un budget complessivo e passa il contesto della richiesta. Sul server reale configura anche `http.Server`, ad esempio `ReadHeaderTimeout` per il tempo di lettura degli header: il timeout del client non protegge il listener.
- Per verificare solo status, header e corpo, chiama `rotte().ServeHTTP` con `httptest.NewRecorder()` e `httptest.NewRequest`. Non apre socket; non può però provare il comportamento del client sulla connessione.

## Collegamenti

- [[Programmazione/Go/Pagine/Ricevere JSON in un endpoint HTTP in Go|Lato server: validare un body JSON e scegliere lo stato di errore]]
- [[Programmazione/Go/Pagine/Middleware HTTP e log per richiesta in Go|Misurare le richieste a un router senza cambiare gli handler]]
- [[Programmazione/Go/Pagine/Arresto ordinato di un server HTTP in Go|Arrestare il servizio senza troncare le richieste in corso]]
- [[Programmazione/Go/Pagine/Decodificare JSON in Go|Scegliere i tipi del payload e verificare cosa contiene]]
- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Testare un handler HTTP|Promemoria: testare il router senza socket con httptest]]
- [[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|Propagare scadenze e cancellazione]]

## Fonti

- [Go: routing con metodi e wildcard da Go 1.22](https://go.dev/blog/routing-enhancements)
- [Libreria standard: net/http](https://pkg.go.dev/net/http)
- [Libreria standard: httptest](https://pkg.go.dev/net/http/httptest)
