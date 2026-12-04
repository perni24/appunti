---
date: 2026-12-01
title: "Go - Verificare timeout e cancellazione con synctest"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, promemoria, test, context, concorrenza]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Testare tempo e cancellazione con synctest in Go|Testare tempo e cancellazione con synctest in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Elaborare un lotto con un worker pool|Go - Elaborare un lotto con un worker pool]]"
---

# Go - Verificare timeout e cancellazione con synctest

## Obiettivo

Go 1.25+. Usa questi due test nello stesso `package main` degli esempi richiamati. Crea canali, contesti e goroutine **dentro** `synctest.Test`. Usa il `*testing.T` passato alla funzione interna.

## Annullare la lettura prima della scadenza

File `annulla_test.go`, accanto a `leggiEntro` e `attendi` della [[Programmazione/Go/Pagine/Testare tempo e cancellazione con synctest in Go|nota sul confine di scadenza]]. Con un'ora di budget, lo stop del padre deve dare `Canceled` senza consumare quell'ora.

```go
package main

import (
	"context"
	"errors"
	"testing"
	"testing/synctest"
	"time"
)

func TestAnnullaPrimaDelTimeout(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		inizio := time.Now()
		padre, stop := context.WithCancel(context.Background())
		defer stop()
		schede := make(chan string)
		var esito error
		go func() { _, esito = leggiEntro(padre, schede, time.Hour) }()
		synctest.Wait()
		stop()
		synctest.Wait()
		if !errors.Is(esito, context.Canceled) || time.Since(inizio) != 0 {
			t.Fatalf("esito=%v, tempo virtuale=%v", esito, time.Since(inizio))
		}
	})
}
```

## Controllare che il pool aspetti il rilascio

File `rilascio_test.go`, accanto a `pool.go` del [[Programmazione/Go/Promemoria/Pagine/Go - Elaborare un lotto con un worker pool|worker pool]]. Il canale `rilascio` rappresenta una pulizia che il worker deve finire anche dopo la scadenza. La seconda scheda non deve partire.

```go
package main

import (
	"context"
	"errors"
	"testing"
	"testing/synctest"
	"time"
)

func TestPoolAttendeRilascio(t *testing.T) {
	synctest.Test(t, func(t *testing.T) {
		const budget = 30 * time.Minute
		ctx, stop := context.WithTimeout(context.Background(), budget)
		defer stop()
		rilascio := make(chan struct{})
		var chiamate int
		var osservato, finito bool
		var esito error
		go func() {
			_, esito = elaboraLotto(ctx, []string{"prima", "in coda"}, 1,
				func(ctx context.Context, id string) (string, error) {
					chiamate++
					<-ctx.Done()
					osservato = true
					<-rilascio
					return "", ctx.Err()
				})
			finito = true
		}()
		synctest.Wait()
		time.Sleep(budget)
		synctest.Wait()
		if !osservato || finito || chiamate != 1 {
			t.Errorf("prima del rilascio: stop=%v, finito=%v, chiamate=%d", osservato, finito, chiamate)
		}
		close(rilascio)
		synctest.Wait()
		if !finito || chiamate != 1 || !errors.Is(esito, context.DeadlineExceeded) {
			t.Fatalf("dopo il rilascio: finito=%v, chiamate=%d, esito=%v", finito, chiamate, esito)
		}
	})
}
```

Esegui le due ricette senza usare il risultato in cache:

```sh
go test -run '^(TestAnnullaPrimaDelTimeout|TestPoolAttendeRilascio)$' -count=1 -v .
```

## Debug rapido

- **Il test segnala un deadlock:** verifica chi deve sbloccare ogni canale e assicurati che le goroutine possano terminare prima dell'uscita dalla bolla. Non risolvere aumentando le pause.
- **Un controllo fallisce solo ogni tanto:** dopo il timer o lo stop chiama `synctest.Wait()` prima di osservare gli effetti asincroni. Se il comportamento dipende dalla rete reale, portalo fuori dal test in bolla.
- **Un test tabellare usa `t.Run`:** crea i sottotest all'esterno, poi apri una bolla in ciascun sottotest; non chiamare `t.Run` o `t.Parallel` sul `T` interno.

## Collegamenti

- [[Programmazione/Go/Pagine/Testare tempo e cancellazione con synctest in Go|Confrontare un istante prima e l'istante esatto del timeout]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Elaborare un lotto con un worker pool|Confronto: test del worker con soli canali]]

## Fonti

- [Go: synctest.Test e limiti del testing.T interno](https://pkg.go.dev/testing/synctest#Test) e [synctest.Wait](https://pkg.go.dev/testing/synctest#Wait).
