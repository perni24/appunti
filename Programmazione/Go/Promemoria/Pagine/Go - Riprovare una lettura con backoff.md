---
date: 2026-12-01
title: "Go - Riprovare una lettura con backoff"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, retry, backoff, context]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|Scadenze e cancellazione con context in Go]]"
related:
  - "[[Programmazione/Go/Pagine/Retry con backoff e cancellazione in Go|Retry con backoff e cancellazione in Go]]"
---

# Go - Riprovare una lettura con backoff

## Obiettivo

Per una lettura ripetibile, passa il contesto del chiamante, il massimo dei tentativi (primo incluso) e la funzione che riconosce gli errori temporanei. In caso di errore il risultato è il valore zero di `T`. Il [[Programmazione/Go/Pagine/Retry con backoff e cancellazione in Go|main del catalogo]] mostra una chiamata completa.

## Eseguire tentativi sequenziali

File `retry.go`, Go 1.21+. Il prossimo tentativo parte solo dopo il ritorno del precedente. La somma aumenta la pausa al massimo dello spazio ancora disponibile sotto il tetto, senza rischiare l'overflow di un raddoppio diretto.

```go
package main

import (
	"context"
	"errors"
	"time"
)

type Politica struct {
	Tentativi int
	Iniziale  time.Duration
	Tetto     time.Duration
}

func riprova[T any](ctx context.Context, p Politica,
	esegui func(context.Context) (T, error), temporaneo func(error) bool) (T, error) {
	var zero T
	if p.Tentativi < 1 || p.Iniziale <= 0 || p.Tetto < p.Iniziale || esegui == nil || temporaneo == nil {
		return zero, errors.New("politica o callback di retry non valida")
	}
	pausa := p.Iniziale
	for n := 1; ; n++ {
		if causa := context.Cause(ctx); causa != nil {
			return zero, causa
		}
		v, err := esegui(ctx)
		if err == nil {
			return v, nil
		}
		if causa := context.Cause(ctx); causa != nil {
			return zero, causa
		}
		if n == p.Tentativi || !temporaneo(err) {
			return zero, err
		}
		timer := time.NewTimer(pausa)
		select {
		case <-ctx.Done():
			timer.Stop()
			return zero, context.Cause(ctx)
		case <-timer.C:
		}
		pausa += min(pausa, p.Tetto-pausa)
	}
}
```

## Provare il tetto e l'ultimo tentativo

File `retry_test.go`, Go 1.25+. Un errore temporaneo persistente rende osservabili tutte le pause. Il controllo finale sul tempo verifica che non si aspetti anche dopo l'ultimo errore.

```go
package main

import (
	"context"
	"errors"
	"slices"
	"testing"
	"testing/synctest"
	"time"
)

func TestSequenzaRetry(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		ms := time.Millisecond
		p := Politica{Tentativi: 5, Iniziale: 100 * ms, Tetto: 250 * ms}
		occupato := errors.New("occupato")
		inizio := time.Now()
		var avvii []time.Duration
		_, err := riprova(context.Background(), p, func(context.Context) (int, error) {
			avvii = append(avvii, time.Since(inizio))
			return 0, occupato
		}, func(err error) bool { return errors.Is(err, occupato) })
		attesi := []time.Duration{0, 100 * ms, 300 * ms, 550 * ms, 800 * ms}
		if !slices.Equal(avvii, attesi) || !errors.Is(err, occupato) || time.Since(inizio) != 800*ms {
			t.Fatalf("avvii=%v, fine=%v, errore=%v", avvii, time.Since(inizio), err)
		}
	})
}
```

```sh
go test -run '^TestSequenzaRetry$' -count=1 -v .
```

## Debug rapido

- **Un tentativo in più:** `Tentativi: 1` significa una sola chiamata, senza ripetizioni.
- **Lo stop arriva ma la lettura non ritorna:** la pausa usa `select`, non `time.Sleep`, ma anche `esegui` deve rispettare il contesto. Crea l'eventuale scadenza complessiva una volta sola, prima di chiamare `riprova`.
- **Errore diverso da quello della lettura:** se la lettura fallisce e il contesto è già cancellato, la ricetta dà precedenza a `context.Cause(ctx)`. Un errore permanente con contesto attivo viene restituito invariato.

## Collegamenti

- [[Programmazione/Go/Pagine/Retry con backoff e cancellazione in Go|Come scegliere operazione, errori e budget]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Verificare timeout e cancellazione con synctest|Verificare lo stop durante un'attesa]]

## Fonti

- [Go: time.NewTimer](https://pkg.go.dev/time#NewTimer), [context.Cause](https://pkg.go.dev/context#Cause) e [testing/synctest](https://pkg.go.dev/testing/synctest).
