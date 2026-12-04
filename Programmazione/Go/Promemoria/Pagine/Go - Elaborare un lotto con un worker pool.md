---
date: 2026-12-01
title: "Go - Elaborare un lotto con un worker pool"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, promemoria, concorrenza, context]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|Scadenze e cancellazione con context in Go]]"
related:
  - "[[Programmazione/Go/Pagine/Concorrenza limitata con un worker pool in Go|Concorrenza limitata con un worker pool in Go]]"
---

# Go - Elaborare un lotto con un worker pool

## Obiettivo

Passa gli ID, un limite positivo e una callback che rispetti il contesto. Ottieni un titolo per posizione oppure `nil` e un errore. Con input vuoto e contesto attivo non parte nessun worker. Go 1.22+ per il ciclo su un intero.

## Distribuire gli indici e attendere la fine

File `pool.go`, nello stesso package del [[Programmazione/Go/Pagine/Concorrenza limitata con un worker pool in Go|main di esempio]]. Durante la chiamata non modificare l'input. Il mittente è il chiamante, quindi non serve una goroutine separata per riempire il canale.

```go
package main

import (
	"context"
	"errors"
	"fmt"
	"sync"
)

func elaboraLotto(ctx context.Context, ids []string, massimo int,
	leggi func(context.Context, string) (string, error)) ([]string, error) {
	if massimo < 1 || leggi == nil {
		return nil, errors.New("servono un limite positivo e una callback")
	}
	if err := context.Cause(ctx); err != nil {
		return nil, err
	}
	ctx, ferma := context.WithCancelCause(ctx)
	defer ferma(nil)
	indici := make(chan int)
	titoli := make([]string, len(ids))
	var wg sync.WaitGroup
	for range min(massimo, len(ids)) {
		wg.Add(1)
		go func() {
			defer wg.Done()
			for i := range indici {
				if ctx.Err() != nil {
					return
				}
				titolo, err := leggi(ctx, ids[i])
				if err != nil {
					ferma(fmt.Errorf("scheda in posizione %d: %w", i, err))
					return
				}
				titoli[i] = titolo
			}
		}()
	}
invio:
	for i := range ids {
		select {
		case <-ctx.Done():
			break invio
		case indici <- i:
		}
	}
	close(indici)
	wg.Wait()
	if err := context.Cause(ctx); err != nil {
		return nil, err
	}
	return titoli, nil
}
```

## Provare lo stop con una scheda ancora da inviare

File `pool_test.go`. Un solo worker tiene occupato il primo posto finché il chiamante non annulla. Il canale `iniziato` rende la prova ripetibile senza `time.Sleep`.

```go
package main

import (
	"context"
	"errors"
	"testing"
)

func TestAnnullaLotto(t *testing.T) {
	ctx, stop := context.WithCancel(context.Background())
	defer stop()
	iniziato := make(chan struct{})
	fine := make(chan error, 1)
	chiamate := 0
	go func() {
		_, err := elaboraLotto(ctx, []string{"prima", "in attesa"}, 1,
			func(ctx context.Context, id string) (string, error) {
				chiamate++
				if id == "prima" {
					close(iniziato)
				}
				<-ctx.Done()
				return "", ctx.Err()
			})
		fine <- err
	}()
	<-iniziato
	stop()
	if err := <-fine; !errors.Is(err, context.Canceled) || chiamate != 1 {
		t.Fatalf("errore=%v, chiamate=%d", err, chiamate)
	}
}
```

```sh
go test -run '^TestAnnullaLotto$' -timeout=10s .
```

## Debug rapido

- **Il pool si blocca dopo un errore:** anche l'invio deve poter uscire su `ctx.Done()`. Il `break invio` esce dal ciclo, non solo dal `select`.
- **Mancano risultati o l'ordine cambia:** assegna ogni indice una volta, scrivi nello slot corrispondente e leggi soltanto dopo `wg.Wait()`.
- **Una callback fallisce:** usa `errors.Is` sull'errore del lotto. Il contesto derivato ferma i worker, non annulla il contesto del chiamante.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Verificare timeout e cancellazione con synctest|Verificare il rilascio del worker dopo una scadenza virtuale]]
- [[Programmazione/Go/Pagine/Concorrenza limitata con un worker pool in Go|Limite, ordine dei risultati e politica di errore]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Cancellazione e timeout|Passare la cancellazione a un'operazione bloccante]]

## Fonti

- [Go: context.Cause](https://pkg.go.dev/context#Cause) e [sync.WaitGroup.Wait](https://pkg.go.dev/sync#WaitGroup.Wait).
