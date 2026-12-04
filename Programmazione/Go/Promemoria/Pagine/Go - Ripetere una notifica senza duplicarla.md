---
date: 2026-12-02
title: "Go - Ripetere una notifica senza duplicarla"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, promemoria, http, idempotenza]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Notifiche idempotenti per job ripetuti in Go|Notifiche idempotenti per job ripetuti in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Rinnovare e recuperare un job SQLite|Go - Rinnovare e recuperare un job SQLite]]"
---

# Go - Ripetere una notifica senza duplicarla

## Obiettivo

Ripetere la PUT di un worker interrotto e confermare la pagina solo quando la [[Programmazione/Go/Pagine/Notifiche idempotenti per job ripetuti in Go|casella persistente]] riconosce il deposito. Servono un URL di base fidato senza query o frammento, l'ID immutabile dell'esecuzione e il contatore di pagina salvato nel checkpoint.

## Un tentativo dal worker

Passa un contesto con scadenza e un client condiviso configurato per **non seguire redirect** (`CheckRedirect` restituisce `http.ErrUseLastResponse`). Questa funzione non contiene un ciclo di retry.

Il motivo è che il worker deve interpretare lo stato della casella originale, non un eventuale successo restituito da un altro indirizzo. Vedi [Go: politica dei redirect di http.Client](https://pkg.go.dev/net/http#Client).

```go
package main

import (
	"context"
	"errors"
	"fmt"
	"net/http"
	"strings"
)

var errNotificaDiversa = errors.New("chiave già usata con un testo diverso")

type statoDeposito struct {
	codice int
	header http.Header
}

func (s *statoDeposito) Error() string {
	return fmt.Sprintf("deposito notifica: HTTP %d", s.codice)
}

func notifica(ctx context.Context, client *http.Client, base, run string, pagina int64, testo string) error {
	// run proviene dal catalogo: ID validato [a-z0-9-]{1,80}, non il nome del worker.
	url := fmt.Sprintf("%s/notifiche/%s/%d", strings.TrimRight(base, "/"), run, pagina)
	req, err := http.NewRequestWithContext(ctx, http.MethodPut, url, strings.NewReader(testo))
	if err != nil {
		return err
	}
	req.Header.Set("Content-Type", "text/plain; charset=utf-8")
	resp, err := client.Do(req)
	if err != nil {
		return err
	}
	defer resp.Body.Close()
	switch resp.StatusCode {
	case http.StatusCreated, http.StatusNoContent:
		return nil
	case http.StatusConflict:
		return errNotificaDiversa
	default:
		return &statoDeposito{codice: resp.StatusCode, header: resp.Header.Clone()}
	}
}
```

## Decisione sul checkpoint

Per distinguere gli altri stati, usa `errors.As` con `*statoDeposito`: codice e header (per esempio `Retry-After`) restano disponibili senza interpretare il testo dell'errore.

1. Per l'incarico `a`, usa `a.Pagine` **prima** dell'avanzamento. Ripeti gli stessi byte: niente timestamp corrente o ID del worker nel testo. Se il messaggio dipende da dati che possono cambiare, salva il contenuto originale prima dell'invio.
2. Esegui `notifica(ctx, client, base, idEsecuzione, a.Pagine, testo)` **fuori** dalla transazione locale. Su `201` o `204`, chiama `confermaPagina` con la presa e il checkpoint originali. Se la presa è scaduta, fermati: confermerà il nuovo worker.
3. Su timeout, connessione interrotta o errore temporaneo, non avanzare. Il successivo tentativo autorizzato usa la stessa identità, con un limite ai retry. Su `409` confronta il contenuto; su richiesta non valida correggi l'input. Non trattare qualsiasi risposta HTTP come successo.

**Prova rapida:** deposita `run-42/0` due volte con testo identico: attendi `201`, poi `204`. Cambia soltanto il testo: attendi `409` e verifica che la prima notifica sia rimasta invariata. Cambia soltanto pagina: attendi `201`.

## Collegamenti

- [[Programmazione/Go/Pagine/Notifiche idempotenti per job ripetuti in Go|Schema della casella e handler PUT]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Rinnovare e recuperare un job SQLite|Controllare la presa al momento della conferma]]
