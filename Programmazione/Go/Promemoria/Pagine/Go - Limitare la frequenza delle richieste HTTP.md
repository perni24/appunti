---
date: 2026-12-01
title: "Go - Limitare la frequenza delle richieste HTTP"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, http, rate-limiting]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Rate limiting lato client in Go|Rate limiting lato client in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Rispettare Retry-After in una GET|Go - Rispettare Retry-After in una GET]]"
---

# Go - Limitare la frequenza delle richieste HTTP

## Obiettivo

Far passare gli invii attraverso un'unica quota: due permessi subito, poi uno ogni 500 ms. Se il permesso non arriva in tempo, il trasporto di rete non deve ricevere la richiesta.

## Preparare la dipendenza

Da un modulo Go già inizializzato, con Go 1.23.0 o successivo. Questo comando aggiorna le dipendenze del **modulo dell'esempio**; `golang.org/x/time/rate` non fa parte della libreria standard.

```sh
go get golang.org/x/time@v0.12.0
```

## Applicare la quota prima dell'invio

File `quota.go`. Il trasporto esterno aspetta un permesso usando il contesto della richiesta e poi delega allo stesso trasporto di base. Se decide di non inoltrare, tocca a lui chiudere l'eventuale **body della richiesta**.

```go
package main

import (
	"fmt"
	"net/http"
	"time"

	"golang.org/x/time/rate"
)

type trasportoConQuota struct {
	quota *rate.Limiter
	base  http.RoundTripper
}

func (t trasportoConQuota) RoundTrip(req *http.Request) (*http.Response, error) {
	if err := t.quota.Wait(req.Context()); err != nil {
		if req.Body != nil {
			req.Body.Close()
		}
		return nil, fmt.Errorf("attesa quota client: %w", err)
	}
	return t.base.RoundTrip(req)
}

func nuovoClientCatalogo(base http.RoundTripper) *http.Client {
	if base == nil {
		base = http.DefaultTransport
	}
	quota := rate.NewLimiter(rate.Every(500*time.Millisecond), 2)
	return &http.Client{Transport: trasportoConQuota{quota: quota, base: base}}
}
```

## Uso e controlli rapidi

- All'avvio crea `client := nuovoClientCatalogo(nil)` **una volta**. Passa quel client a tutti i worker e alla [[Programmazione/Go/Promemoria/Pagine/Go - Rispettare Retry-After in una GET|GET con retry]]. Cambia intervallo e burst in base alla quota effettiva del servizio.
- Costruisci ogni richiesta con `http.NewRequestWithContext` e una deadline. Il tempo passato in attesa del permesso fa parte dello stesso budget della rete e della lettura della risposta.
- Il controllo vale per ogni chiamata a questo `RoundTrip`, inclusi i redirect seguiti dal client e i retry applicativi. Non conta separatamente eventuali ritrasmissioni interne del trasporto sottostante. Usa un client dedicato per non mescolare servizi con quote indipendenti.
- Se ricevi una risposta, il suo body va chiuso dal chiamante anche su `429`. Un errore locale di attesa non è una risposta HTTP e non autorizza un retry automatico.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Leggere un catalogo pagina per pagina|Usare il client con quota per una sequenza di pagine]]
- [[Programmazione/Go/Pagine/Rate limiting lato client in Go|Differenza fra frequenza, burst e concorrenza]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Elaborare un lotto con un worker pool|Limitare anche il numero di richieste in corso]]

## Fonti

- [Go: Wait e WaitN](https://pkg.go.dev/golang.org/x/time/rate#Limiter.WaitN), [contratto di http.RoundTripper](https://pkg.go.dev/net/http#RoundTripper) e [requisito Go di x/time v0.12.0](https://github.com/golang/time/blob/v0.12.0/go.mod).
