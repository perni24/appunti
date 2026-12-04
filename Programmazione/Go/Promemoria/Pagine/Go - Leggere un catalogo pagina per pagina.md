---
date: 2026-12-01
title: "Go - Leggere un catalogo pagina per pagina"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, http, paginazione]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Paginazione a cursore nei client Go|Paginazione a cursore nei client Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Limitare la frequenza delle richieste HTTP|Go - Limitare la frequenza delle richieste HTTP]]"
---

# Go - Leggere un catalogo pagina per pagina

## Obiettivo

Leggere un catalogo HTTP con lo stesso client e lo stesso contesto, consegnando gli ID senza accumulare l'intero risultato. Fornisci un URL assoluto con i filtri ma senza `page_token`, un massimo di pagine positivo e una callback.

## Snippet

File `pagine.go`, Go 1.22+ e sola libreria standard. L'endpoint di esempio risponde con `200` e un oggetto come `{"ids":["A"],"next_page_token":"p2"}`. Il body viene chiuso al ritorno di `leggiPagina`, **prima** che inizi la GET successiva.

```go
package main

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
)

type paginaCatalogo struct {
	IDs  []string `json:"ids"`
	Next string   `json:"next_page_token"`
}

func leggiPagina(ctx context.Context, client *http.Client, indirizzo string) (paginaCatalogo, error) {
	var p paginaCatalogo
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, indirizzo, nil)
	if err != nil {
		return p, err
	}
	resp, err := client.Do(req)
	if err != nil {
		return p, err
	}
	defer resp.Body.Close()
	if resp.StatusCode != http.StatusOK {
		return p, fmt.Errorf("catalogo: HTTP %d", resp.StatusCode)
	}
	const limite = 1 << 20 // byte per pagina
	dati, err := io.ReadAll(io.LimitReader(resp.Body, limite+1))
	if err != nil {
		return p, err
	}
	if len(dati) > limite {
		return p, errors.New("pagina oltre 1 MiB")
	}
	if err := json.Unmarshal(dati, &p); err != nil {
		return p, err
	}
	if p.IDs == nil {
		return p, errors.New("ids deve essere un array, anche se vuoto")
	}
	return p, nil
}

func visitaCatalogo(ctx context.Context, client *http.Client, endpoint string, maxPagine int, usa func([]string) error) error {
	if maxPagine < 1 || client == nil || usa == nil {
		return errors.New("parametri di visita non validi")
	}
	u, err := url.Parse(endpoint)
	if err != nil {
		return err
	}
	q, err := url.ParseQuery(u.RawQuery)
	if err != nil || q.Has("page_token") {
		return errors.New("query iniziale non valida o già paginata")
	}
	visti := make(map[string]bool)
	for range maxPagine {
		if err := ctx.Err(); err != nil {
			return err
		}
		u.RawQuery = q.Encode()
		p, err := leggiPagina(ctx, client, u.String())
		if err != nil {
			return err
		}
		if visti[p.Next] {
			return errors.New("cursore ripetuto")
		}
		if err := ctx.Err(); err != nil {
			return err
		}
		if err := usa(p.IDs); err != nil {
			return err
		}
		if p.Next == "" {
			return nil
		}
		visti[p.Next] = true
		q.Set("page_token", p.Next)
	}
	return errors.New("limite di pagine raggiunto prima della fine")
}
```

## Controlli rapidi

- **Pagina vuota:** `"ids":[]` è valida; il solo array vuoto non termina la visita. Un campo `ids` nullo o mancante è invece un errore per questa API.
- **Tetto raggiunto:** l'ultima pagina ammessa viene consegnata. Se contiene ancora un token, ricevi un errore, non un falso successo. La callback può fermarsi prima restituendo un proprio errore.
- **Uso della memoria:** si conserva una pagina per volta più i token già visti, fino a `maxPagine`. Adatta il limite in byte al contratto dell'endpoint.
- **Quota e timeout:** costruisci il client fuori dal ciclo. La callback è sincrona: se effettua scritture bloccanti deve gestire anch'essa la cancellazione; il contesto HTTP non la interrompe da solo.

## Collegamenti

- [[Programmazione/Go/Pagine/Paginazione a cursore nei client Go|Esempio d'uso con stampa degli ID e scadenza totale]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Limitare la frequenza delle richieste HTTP|Far passare tutte le pagine dalla stessa quota]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Validare un documento JSON|Validare il documento e i campi richiesti dal servizio]]

## Fonti

- [Go: net/url.Values](https://pkg.go.dev/net/url#Values), [io.LimitReader](https://pkg.go.dev/io#LimitReader) e [json.Unmarshal](https://pkg.go.dev/encoding/json#Unmarshal).
