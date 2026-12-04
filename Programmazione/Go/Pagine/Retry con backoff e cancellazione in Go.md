---
date: 2026-12-01
title: "Retry con backoff e cancellazione in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, errori, context, retry, backoff]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Gestione e wrapping degli errori in Go|Gestione e wrapping degli errori in Go]]"
  - "[[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|Scadenze e cancellazione con context in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Riprovare una lettura con backoff|Go - Riprovare una lettura con backoff]]"
---

# Retry con backoff e cancellazione in Go

## Sintesi

Il catalogo è momentaneamente occupato: la lettura di una scheda può riuscire al prossimo tentativo. Se invece l'ID non è valido, aspettare non lo corregge. Prima di riprovare chiediti **sia se l'errore può scomparire**, **sia se ripetere l'operazione è sicuro**. Un timeout su una prenotazione, per esempio, non dimostra che il server non l'abbia già registrata.

## Come leggere la sequenza dei tentativi

Il *backoff* è la pausa tra un tentativo fallito e il successivo. Nella ricetta la pausa raddoppia fino a un tetto. Con cinque tentativi **totali**, una prima pausa di 100 ms e un tetto di 250 ms, la sequenza è questa (trascurando il tempo della lettura):

| Tentativo | Pausa prima di partire | Istante di avvio |
| --- | --- | --- |
| 1 | Nessuna | 0 ms |
| 2 | 100 ms | 100 ms |
| 3 | 200 ms | 300 ms |
| 4 | 250 ms | 550 ms |
| 5 | 250 ms | 800 ms |

Le pause iniziano **dopo** il fallimento precedente. Il tetto di 250 ms limita una pausa, non l'intera operazione. Un unico `context.WithTimeout` creato dal chiamante copre tentativi **e** pause. Se il terzo tentativo riesce, si restituisce subito il risultato; se l'ultimo fallisce, non c'è una quinta pausa.

## Esempio: due errori temporanei, poi una scheda

In un modulo Go 1.21+ affianca questo `main.go` al file `retry.go` del [[Programmazione/Go/Promemoria/Pagine/Go - Riprovare una lettura con backoff|promemoria operativo]]. La lettura è simulata, senza rete. È il catalogo a definire quale errore è temporaneo: `errors.Is` lo riconosce anche quando è avvolto con `%w`.

```go
package main

import (
	"context"
	"errors"
	"fmt"
	"time"
)

func main() {
	occupato := errors.New("catalogo occupato")
	temporaneo := func(err error) bool { return errors.Is(err, occupato) }
	ctx, stop := context.WithTimeout(context.Background(), 3*time.Second)
	defer stop()
	chiamate := 0
	leggi := func(ctx context.Context) (string, error) {
		chiamate++
		if err := ctx.Err(); err != nil {
			return "", err
		}
		if chiamate < 3 {
			return "", fmt.Errorf("scheda 42: %w", occupato)
		}
		return "Reti", nil
	}
	p := Politica{Tentativi: 5, Iniziale: 100 * time.Millisecond, Tetto: 250 * time.Millisecond}
	titolo, err := riprova(ctx, p, leggi, temporaneo)
	if err != nil {
		fmt.Println("lettura fallita:", err)
		return
	}
	fmt.Printf("%s dopo %d tentativi\n", titolo, chiamate)
}
```

Con `go run .` ottieni:

```text
Reti dopo 3 tentativi
```

## Quando fermarsi

- **Errore permanente o tentativi esauriti:** restituisci l'ultimo errore dell'operazione senza un'altra pausa. Non classificare gli errori cercando parole nel messaggio.
- **Cancellazione o scadenza:** se osservata prima della chiamata o durante l'attesa, restituisci la causa del contesto. La callback deve a sua volta passare il contesto alla lettura reale: il ciclo non può interrompere una funzione bloccante che lo ignora. In questa ricetta un risultato già ottenuto con successo viene restituito anche se lo stop arriva contemporaneamente.
- **Effetti non ripetibili:** non riprovare automaticamente una creazione o un addebito solo perché manca la risposta. Serve un contratto di idempotenza, per esempio una chiave che il server deduplica e che rimane **la stessa** a ogni tentativo.
- **Più client o più livelli:** pause identiche possono sincronizzare i client e sovraccaricare di nuovo il servizio. In produzione valuta una variazione casuale della pausa (*jitter*), rispetta un eventuale `Retry-After` senza oltrepassare il budget e verifica se SDK o trasporto riprovano già. La ricetta non applica jitter né interpreta header HTTP.

## Collegamenti

- [[Programmazione/Go/Pagine/Jitter nei retry in Go|Distribuire le letture di più client nella finestra del tentativo]]
- [[Programmazione/Go/Pagine/Retry-After nei client HTTP in Go|Quando l'attesa minima è indicata dal server HTTP]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Riprovare una lettura con backoff|Funzione copiabile e test della sequenza temporale]]
- [[Programmazione/Go/Pagine/Testare tempo e cancellazione con synctest in Go|Verificare gli istanti dei tentativi senza aspettare davvero]]
- [[Programmazione/Go/Pagine/Gestione e wrapping degli errori in Go|Riconoscere un errore anche dopo il wrapping]]

## Fonti

- [Amazon Builders' Library: timeout, retry, backoff e jitter](https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/).
- [RFC 9110: idempotenza](https://www.rfc-editor.org/rfc/rfc9110.html#section-9.2.2) e [Retry-After](https://www.rfc-editor.org/rfc/rfc9110.html#section-10.2.3).
