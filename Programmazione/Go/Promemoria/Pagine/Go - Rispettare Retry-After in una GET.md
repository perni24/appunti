---
date: 2026-12-01
title: "Go - Rispettare Retry-After in una GET"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, http, retry]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Retry-After nei client HTTP in Go|Retry-After nei client HTTP in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Riprovare una lettura con backoff|Go - Riprovare una lettura con backoff]]"
---

# Go - Rispettare Retry-After in una GET

## Obiettivo

Ripetere una GET una sola volta dopo `429` o `503`, rispettando sia il server sia la scadenza del chiamante. Senza deadline o senza un `Retry-After` utilizzabile, restituire la prima risposta con il body ancora leggibile.

## Snippet

File `retry_after.go`, Go 1.21+, sola libreria standard. `pausaRetry` calcola senza dormire; `getConRetry` esegue la politica.

```go
package main

import (
	"context"
	"net/http"
	"strconv"
	"strings"
	"time"
)

func pausaRetry(h http.Header, ora, scadenza time.Time, minimo time.Duration) (time.Duration, bool) {
	valori := h.Values("Retry-After")
	residuo := scadenza.Sub(ora)
	if len(valori) != 1 || minimo < 0 || minimo >= residuo {
		return 0, false
	}
	s := strings.Trim(valori[0], " \t")
	var pausa time.Duration
	if s != "" && strings.Trim(s, "0123456789") == "" {
		n, err := strconv.ParseUint(s, 10, 64)
		// Confronta in secondi prima di moltiplicare: niente overflow.
		if err != nil || n > uint64(residuo/time.Second) {
			return 0, false
		}
		pausa = time.Duration(n) * time.Second
	} else {
		data, err := http.ParseTime(s)
		if err != nil {
			return 0, false
		}
		pausa = data.Sub(ora)
	}
	pausa = max(pausa, minimo)
	if pausa >= residuo {
		return 0, false
	}
	return pausa, true
}

func getConRetry(ctx context.Context, client *http.Client, url string) (*http.Response, error) {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, url, nil)
	if err != nil {
		return nil, err
	}
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	if resp.StatusCode != http.StatusTooManyRequests && resp.StatusCode != http.StatusServiceUnavailable {
		return resp, nil
	}
	scadenza, ok := ctx.Deadline()
	if !ok {
		return resp, nil
	}
	pausa, ok := pausaRetry(resp.Header, time.Now(), scadenza, 250*time.Millisecond)
	if !ok {
		return resp, nil
	}
	resp.Body.Close() // Questa risposta non sarà restituita al chiamante.
	timer := time.NewTimer(pausa)
	defer timer.Stop()
	select {
	case <-ctx.Done():
		return nil, context.Cause(ctx)
	case <-timer.C:
	}
	if err := context.Cause(ctx); err != nil {
		return nil, err
	}
	return client.Do(req.Clone(ctx))
}
```

## Uso e controlli rapidi

- Crea un solo `context.WithTimeout` **prima** della chiamata. Mantienilo vivo finché hai letto il body finale. Riusa un `http.Client` non nullo.
- Se `err == nil`, chiudi sempre `resp.Body` nel chiamante, anche per `429` o `503`. Il body intermedio viene chiuso senza leggerlo fino a EOF: questo può impedire il riuso della connessione HTTP/1.x.
- Un secondo `503` torna al chiamante così com'è. Sono previste al massimo due chiamate applicative a `Do`, non due scambi di rete garantiti: il client può seguire redirect. Per osservarli direttamente imposta `CheckRedirect` a una funzione che restituisce `http.ErrUseLastResponse`.
- `Retry-After: 0` è valido, `-1` e `0.5` no. Non dividere il campo sulle virgole: anche una singola data HTTP ne contiene una.

## Collegamenti

- [[Programmazione/Go/Pagine/Retry-After nei client HTTP in Go|Tabella delle decisioni ed esempio eseguibile]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Riprovare una lettura con backoff|Calcolare le pause localmente senza un'indicazione del server]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Richieste HTTP e risposte JSON|Leggere e chiudere la risposta nel chiamante]]

## Fonti

- [Go: http.Header.Values](https://pkg.go.dev/net/http#Header.Values), [http.ParseTime](https://pkg.go.dev/net/http#ParseTime) e [http.Client.Do](https://pkg.go.dev/net/http#Client.Do).
