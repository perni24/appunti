---
date: 2026-12-01
title: "Go - Distribuire i tentativi con jitter"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, retry, jitter]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Jitter nei retry in Go|Jitter nei retry in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Riprovare una lettura con backoff|Go - Riprovare una lettura con backoff]]"
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Rispettare Retry-After in una GET|Go - Rispettare Retry-After in una GET]]"
---

# Go - Distribuire i tentativi con jitter

## Obiettivo

Variare l'istante del tentativo senza cambiare quali errori sono ripetibili, quanti tentativi sono ammessi o chi annulla l'attesa. Per entrambe le varianti: Go 1.22+ e import `"math/rand/v2"` nel file che chiama `rand.N`.

## Backoff deciso dal client

Nella funzione `riprova` del [[Programmazione/Go/Promemoria/Pagine/Go - Riprovare una lettura con backoff|promemoria sul backoff]], sostituisci **solo** la creazione del timer:

```go
timer := time.NewTimer(rand.N(pausa))
```

`pausa` è la finestra positiva già validata. Il timer può scattare subito. Lascia invariati il `select` sul contesto e il raddoppio della finestra: **non** assegnare l'estrazione a `pausa`.

## Minimo deciso dal server

File `jitter.go`. Il minimo è già stato calcolato dall'header. L'estrattore riceve un limite positivo in nanosecondi e deve restituire un valore da zero incluso al limite escluso.

```go
package main

import "time"

func pausaConJitter(minimo, finestra, residuo time.Duration,
	estrai func(time.Duration) time.Duration) (time.Duration, bool) {
	if minimo < 0 || minimo >= residuo || finestra <= 0 || estrai == nil {
		return 0, false
	}
	limite := min(finestra, residuo-minimo)
	extra := estrai(limite)
	if extra < 0 || extra >= limite {
		return 0, false
	}
	return minimo + extra, true
}
```

In `getConRetry` del [[Programmazione/Go/Promemoria/Pagine/Go - Rispettare Retry-After in una GET|client HTTP]], sostituisci la riga che assegna `pausa, ok := pausaRetry(...)` con questo blocco. Lascia subito dopo il controllo esistente `if !ok { return resp, nil }`: il body sarà chiuso dal client **solo** se decide di riprovare.

```go
ora := time.Now()
minimo, ok := pausaRetry(resp.Header, ora, scadenza, 250*time.Millisecond)
if !ok {
	return resp, nil
}
pausa, ok := pausaConJitter(minimo, 500*time.Millisecond, scadenza.Sub(ora), rand.N[time.Duration])
```

## Controlli rapidi

- **Header assente o invalido:** non estrarre nulla. La prima risposta rimane disponibile al chiamante.
- **Budget quasi esaurito:** restringi la finestra *prima* dell'estrazione. Non sommare alla cieca per poi troncare la pausa alla deadline.
- **Test ripetibili:** prova un estrattore che restituisca `0` e uno che restituisca `n-1` (un nanosecondo sotto il limite). In entrambi i casi deve valere `minimo <= pausa && pausa < residuo`.

## Collegamenti

- [[Programmazione/Go/Pagine/Jitter nei retry in Go|Confronto delle politiche e simulazione dei tre client]]
- [[Programmazione/Go/Pagine/Testare tempo e cancellazione con synctest in Go|Verificare un timer senza attendere tempo reale]]

## Fonti

- [Go: rand.N, intervallo di estrazione e vincolo sul limite](https://pkg.go.dev/math/rand/v2#N).
