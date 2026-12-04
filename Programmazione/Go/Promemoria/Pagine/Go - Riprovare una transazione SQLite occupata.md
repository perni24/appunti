---
date: 2026-12-02
title: "Go - Riprovare una transazione SQLite occupata"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, promemoria, sqlite, retry, transazioni]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Contesa e timeout di SQLite in Go|Contesa e timeout di SQLite in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Riprovare una lettura con backoff|Go - Riprovare una lettura con backoff]]"
---

# Go - Riprovare una transazione SQLite occupata

## Obiettivo

Ripetere **l'intera transazione** per un conflitto `BUSY`, senza ripetere una scrittura dopo un errore di commit. Il frammento usa `modernc.org/sqlite@v1.63.0` e il file `retry.go` del [[Programmazione/Go/Promemoria/Pagine/Go - Riprovare una lettura con backoff|promemoria sul backoff]]. La callback deve usare solo la `*sql.Tx` ricevuta e non deve chiamare `Commit` o `Rollback`.

## Configurare il pool

DSN d'esempio per `sql.Open("sqlite", dsn)`: il catalogo deve esistere. Il timeout breve riguarda il lock; imposta separatamente una scadenza sul `context` del chiamante.

```text
file:catalogo.db?mode=rw&_pragma=busy_timeout(25)
```

## Classificare e riprovare

File `contesa.go`. Il bitmask `& 0xff` estrae il codice primario anche da `SQLITE_BUSY_SNAPSHOT`. Il marcatore privato conserva l'errore del driver e indica che **anche la fase** consente un nuovo tentativo.

```go
package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"

	"modernc.org/sqlite"
	sqlite3 "modernc.org/sqlite/lib"
)

var errRiprovaTx = errors.New("transazione SQLite da ricominciare")

func primaDelCommit(err error) error {
	var e *sqlite.Error
	if errors.As(err, &e) && e.Code()&0xff == sqlite3.SQLITE_BUSY {
		return fmt.Errorf("%w: %w", errRiprovaTx, err)
	}
	return err
}

func conRetrySQLite(ctx context.Context, db *sql.DB, p Politica,
	applica func(context.Context, *sql.Tx) error) error {
	tenta := func(ctx context.Context) (struct{}, error) {
		tx, err := db.BeginTx(ctx, nil)
		if err != nil {
			return struct{}{}, primaDelCommit(err)
		}
		defer tx.Rollback()
		if err := applica(ctx, tx); err != nil {
			if rb := tx.Rollback(); rb != nil {
				return struct{}{}, errors.Join(err, fmt.Errorf("rollback: %w", rb))
			}
			return struct{}{}, primaDelCommit(err)
		}
		return struct{}{}, tx.Commit()
	}
	_, err := riprova(ctx, p, tenta, func(err error) bool {
		return errors.Is(err, errRiprovaTx)
	})
	return err
}
```

Il rollback esplicito controlla l'esito prima di autorizzare il retry; quello differito protegge l'uscita per panic. L'helper `riprova` non aspetta dopo l'ultimo tentativo e interrompe la pausa se il contesto viene cancellato. Per una chiamata completa vedi [[Programmazione/Go/Pagine/Contesa e timeout di SQLite in Go|alzaPriorita]].

## Debug rapido

- `ctx.Err() != nil`: il budget è finito o il chiamante ha annullato; non aprire un'altra transazione.
- `BUSY` dopo tutti i tentativi: conserva l'errore. Per il codice esteso usa `errors.As` e `e.Code()`, senza applicare la maschera al valore che registri nei log.
- Errore da `Commit` o rollback non confermato: fermati. Non avvolgere l'intera chiamata con un secondo retry generico.

## Collegamenti

- [[Programmazione/Go/Pagine/Contesa e timeout di SQLite in Go|Distinguere attesa del pool, lock e snapshot scaduto]]
- [[Programmazione/Go/Pagine/Pool SQL e transazioni in Go|Contratto di pool, commit e rollback]]

## Fonti

- [Driver modernc.org/sqlite v1.63.0: parametri di apertura](https://pkg.go.dev/modernc.org/sqlite@v1.63.0#Driver.Open) e [codice dell'errore](https://pkg.go.dev/modernc.org/sqlite@v1.63.0#Error.Code).
- [SQLite: busy timeout per connessione](https://www.sqlite.org/c3ref/busy_timeout.html).
