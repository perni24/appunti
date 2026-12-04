---
date: 2026-12-01
title: "Rate limiting lato client in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, http, concorrenza, rate-limiting]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Concorrenza limitata con un worker pool in Go|Concorrenza limitata con un worker pool in Go]]"
related:
  - "[[Programmazione/Go/Pagine/Retry-After nei client HTTP in Go|Retry-After nei client HTTP in Go]]"
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Limitare la frequenza delle richieste HTTP|Go - Limitare la frequenza delle richieste HTTP]]"
---

# Rate limiting lato client in Go

## Sintesi

Il catalogo consente in media due letture al secondo e accetta due richieste ravvicinate. Un solo worker che completi una lettura ogni 10 ms può già superare quella quota. Un *rate limiter* decide **quando può partire** una richiesta; il worker pool decide **quante possono restare in corso**. Se il servizio impone entrambi i vincoli, servono entrambi i controlli.

## Come si ricarica una quota

Il `Limiter` di `golang.org/x/time/rate` usa un *token bucket*: pensa a un contenitore di permessi, inizialmente pieno. Ogni avvio consuma un permesso. La frequenza stabilisce quanto rapidamente se ne riformano di nuovi; la capacità (*burst*) stabilisce quanti se ne possono accumulare durante l'inattività. Finire una richiesta **non** restituisce il permesso.

Con `rate.NewLimiter(rate.Every(500*time.Millisecond), 2)`:

| Istante dall'inizio | Richiesta | Decisione se non si vuole aspettare |
| --- | --- | --- |
| 0 ms | A e B | Entrambe ammesse: consumano i due permessi iniziali. |
| 0 ms | C | Respinta: il contenitore è vuoto. |
| 250 ms | D | Respinta: si è riformato solo mezzo permesso. |
| 500 ms | E | Ammessa: è disponibile un permesso intero. |
| 5 s | F, G e H | Dopo la pausa entrano F e G, non H: la capacità è sempre due. |

Non equivale a «massimo due in qualsiasi finestra mobile di un secondo»: A, B ed E sono tre avvii nei primi 500 ms. Se il contratto dell'API impone una finestra rigida, non dedurne automaticamente un burst di due.

## Esempio: decidere senza dormire

In un modulo Go 1.23+ aggiungi la versione di `x/time` indicata nel [[Programmazione/Go/Promemoria/Pagine/Go - Limitare la frequenza delle richieste HTTP|promemoria]]. Questo `main.go` usa `AllowN(istante, 1)` per riprodurre la tabella senza rete né timer. Un rifiuto non prenota un invio futuro.

```go
package main

import (
	"fmt"
	"time"

	"golang.org/x/time/rate"
)

func main() {
	quota := rate.NewLimiter(rate.Every(500*time.Millisecond), 2)
	inizio := time.Unix(0, 0)
	for i, ms := range []int{0, 0, 0, 250, 500, 5000, 5000, 5000} {
		istante := inizio.Add(time.Duration(ms) * time.Millisecond)
		fmt.Printf("%c a %d ms: %t\n", 'A'+i, ms, quota.AllowN(istante, 1))
	}
}
```

Output di `go run .`:

```text
A a 0 ms: true
B a 0 ms: true
C a 0 ms: false
D a 250 ms: false
E a 500 ms: true
F a 5000 ms: true
G a 5000 ms: true
H a 5000 ms: false
```

## Aspettare, rinunciare o riprovare

- **Aggiornamento facoltativo:** usa `Allow()`. Se è falso puoi saltare l'aggiornamento; non chiamare poi anche `Wait` per lo stesso invio, perché un `Allow` riuscito ha già consumato il permesso.
- **Lettura richiesta dall'utente:** usa `Wait(ctx)` prima dell'invio. Se il permesso arriverebbe dopo la deadline, può restituire errore subito, mentre `ctx.Err()` è ancora `nil`. Non è un `429`: il server non ha ricevuto la richiesta.
- **Il server risponde comunque 429:** la quota del client è solo locale. Altre repliche possono usare la stessa credenziale. Rispetta `Retry-After` se decidi di riprovare; anche il secondo tentativo deve ottenere un permesso. Le due condizioni vanno soddisfatte entrambe.

## Errori comuni

- Creare un limitatore per richiesta o per worker: ciascuno riparte con il proprio burst pieno. Condividi lo stesso puntatore fra chi consuma la stessa quota; per una quota fra processi serve coordinamento esterno o una ripartizione esplicita.
- Credere che il limite freni anche l'accumulo di lavoro: cento goroutine possono aspettare tutte un permesso. Un pool o una coda limitata controllano separatamente l'accodamento.

## Collegamenti

- [[Programmazione/Go/Pagine/Paginazione a cursore nei client Go|Esempio: condividere la quota per tutto un catalogo]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Limitare la frequenza delle richieste HTTP|Applicare la quota prima del trasporto HTTP]]
- [[Programmazione/Go/Pagine/Concorrenza limitata con un worker pool in Go|Limitare il lavoro simultaneo]]
- [[Programmazione/Go/Pagine/Retry-After nei client HTTP in Go|Rispettare anche il minimo richiesto dal server]]

## Fonti

- [Go: API di rate.Limiter](https://pkg.go.dev/golang.org/x/time/rate#Limiter) e [implementazione alla versione v0.12.0](https://github.com/golang/time/blob/v0.12.0/rate/rate.go).
