---
date: 2026-12-01
title: "Testare tempo e cancellazione con synctest in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, test, concorrenza, context, tempo]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|Scadenze e cancellazione con context in Go]]"
  - "[[Programmazione/Go/Pagine/Test tabellari, esempi e fuzzing in Go|Test tabellari, esempi e fuzzing in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Verificare timeout e cancellazione con synctest|Go - Verificare timeout e cancellazione con synctest]]"
---

# Testare tempo e cancellazione con synctest in Go

## Sintesi

Una lettura del catalogo deve attendere una scheda per **un minuto, non un nanosecondo di meno**. Un test con l'orologio reale sarebbe lento; controllare «dopo circa un minuto» non proverebbe neppure il confine richiesto. Con `testing/synctest` esegui il codice normale in una *bolla*: il package `time` usa un orologio virtuale condiviso dalle goroutine avviate al suo interno. La versione stabile con `synctest.Test` e `synctest.Wait` richiede **Go 1.25+**, senza flag sperimentali.

## Due operazioni diverse

| Nel test | Che cosa puoi concludere |
| --- | --- |
| `time.Sleep(d)` dentro la bolla | Hai raggiunto almeno quell'istante virtuale. Se un timer si risveglia nello stesso istante, non sai ancora quale goroutine abbia eseguito il proprio codice per prima. |
| `synctest.Wait()` | Le altre goroutine della bolla sono terminate o bloccate in modo stabile. Puoi controllare gli effetti del lavoro svolto fin qui; non significa che siano tutte terminate, né che un timer futuro sia scaduto. |

L'orologio salta al prossimo evento temporizzato quando tutte le goroutine sono bloccate in operazioni riconosciute dalla bolla e non c'è una `Wait` pronta a restituire. Un'attesa su un canale creato nella bolla è un esempio; una lettura da un socket reale non lo è. Per testare il confine di una scadenza, fai quindi avanzare il tempo **e poi** chiama `Wait` prima di leggere lo stato condiviso.

## Esempio: la scheda non arriva entro il budget

In un modulo Go 1.25+ usa il `main.go` della [[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|nota su context]], che contiene `attendi`. Aggiungi questo `lettura.go`: è il codice applicativo, non importa `testing` e non ha bisogno di ricevere un orologio finto.

```go
package main

import (
	"context"
	"time"
)

func leggiEntro(ctx context.Context, schede <-chan string, budget time.Duration) (string, error) {
	ctx, stop := context.WithTimeout(ctx, budget)
	defer stop()
	return attendi(ctx, schede)
}
```

In `lettura_test.go` crea il canale nella bolla e lascialo aperto senza inviare dati: l'unico motivo per cui la lettura dovrebbe terminare è la scadenza.

```go
package main

import (
	"context"
	"errors"
	"testing"
	"testing/synctest"
	"time"
)

func TestConfineScadenza(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		const budget = time.Minute
		schede := make(chan string)
		ctx, stop := context.WithCancel(context.Background())
		defer stop()
		var finita bool
		var esito error
		go func() {
			_, esito = leggiEntro(ctx, schede, budget)
			finita = true
		}()
		synctest.Wait() // La lettura ha registrato il timer e attende.
		time.Sleep(budget - time.Nanosecond)
		synctest.Wait()
		if finita {
			t.Fatal("lettura terminata prima del minuto")
		}
		time.Sleep(time.Nanosecond)
		synctest.Wait()
		if !finita || !errors.Is(esito, context.DeadlineExceeded) {
			t.Fatalf("al minuto: finita=%v, esito=%v", finita, esito)
		}
	})
}
```

```sh
go test -run '^TestConfineScadenza$' -count=1 -v .
```

Il primo controllo scopre una scadenza **anticipata**; il secondo ne scopre una **tardiva** o un errore diverso. Non serve misurare quanti millisecondi reali impiega il test. È `Wait`, non il passaggio del tempo, a sincronizzare le letture di `finita` ed `esito` con le scritture della goroutine.

## Quando non usarlo

- Per provare solo che un worker ha finito dopo un segnale esplicito, può bastare un canale di conferma. La bolla aggiunge valore quando vuoi osservare anche **ciò che non è ancora avvenuto**.
- Socket, processi esterni e contesa su un mutex non diventano attese virtuali. Per un test unitario sostituisci l'I/O con un canale o una dipendenza in memoria; per un test di integrazione mantieni la risorsa reale.
- Una goroutine che gira in un ciclo senza bloccarsi può impedire l'avanzamento del tempo. `Wait` non forza l'arresto e non rende deterministica ogni scelta dello scheduler: se due rami di un `select` sono pronti, non dare per scontato quale vinca.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Riprovare una lettura con backoff|Applicazione: verificare gli istanti dei tentativi con tempo virtuale]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Verificare timeout e cancellazione con synctest|Annullare prima del timeout e osservare la pulizia del worker]]
- [[Programmazione/Go/Pagine/Concorrenza limitata con un worker pool in Go|Distinguere lo stop del lotto dall'uscita dei worker]]
- [[Programmazione/Go/Pagine/Stato condiviso e mutex in Go|Sincronizzazione e limiti del race detector]]

## Fonti

- [Go 1.25: introduzione di testing/synctest nella libreria standard](https://go.dev/doc/go1.25).
- [Go: orologio, isolamento e attese riconosciute da synctest](https://pkg.go.dev/testing/synctest) e [Testing Time: sincronizzazione con Wait](https://go.dev/blog/testing-time).
