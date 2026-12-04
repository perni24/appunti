---
date: 2026-12-02
title: "Go - Prendere e confermare un job SQLite"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, promemoria, sqlite, concorrenza]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Assegnare un job SQLite a un worker in Go|Assegnare un job SQLite a un worker in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Salvare pagina e checkpoint in SQLite|Go - Salvare pagina e checkpoint in SQLite]]"
---

# Go - Prendere e confermare un job SQLite

## Obiettivo

Su un catalogo [[Programmazione/Go/Pagine/Assegnare un job SQLite a un worker in Go|migrato alla v3]], preleva **un solo job libero**. Genera un ID nuovo prima del tentativo (per esempio `id := rand.Text()` da `crypto/rand`) e mantienilo distinto dal token HTTP. Tutti i worker devono usare queste scritture condizionali.

## SQL da incorporare

File `prendi.sql`. Il filtro **interno** sceglie solo job liberi, in ordine di priorità; quello esterno consente solo la transizione da libero ad assegnato. Nessuna riga restituita significa che non c'era lavoro libero al momento dell'istruzione.

```sql
UPDATE import_stato SET presa = ?1
WHERE job = (
    SELECT job FROM import_stato WHERE finito = 0 AND presa IS NULL
    ORDER BY priorita DESC, job ASC LIMIT 1
)
AND finito = 0 AND presa IS NULL
RETURNING job, sorgente, token, pagine;
```

File `avanza.sql`. `?1` è il prossimo token HTTP; se è vuoto la pagina è l'ultima. La presa resta attiva nelle pagine intermedie. Il vecchio contatore distingue due checkpoint anche se hanno lo stesso token.

```sql
UPDATE import_stato
SET token = ?1, pagine = pagine + 1, finito = (?1 = ''),
    presa = CASE WHEN ?1 = '' THEN NULL ELSE presa END
WHERE job = ?2 AND presa = ?3 AND finito = 0 AND token = ?4 AND pagine = ?5;
```

## Presa e conferma in Go

File `worker.go`. Il chiamante usa un contesto con scadenza. La conferma richiede sia la presa sia il checkpoint attesi: se la riga non corrisponde, il worker si ferma senza scrivere gli ID.

```go
package main

import (
	"context"
	"database/sql"
	_ "embed"
	"errors"
)

//go:embed prendi.sql
var prendiSQL string

//go:embed avanza.sql
var avanzaSQL string

type Incarico struct {
	Job, Sorgente, Presa, Token string
	Pagine                     int64
}

var errIncaricoObsoleto = errors.New("presa o checkpoint non più attuali")

func prendiJob(ctx context.Context, db *sql.DB, id string) (Incarico, error) {
	if id == "" {
		return Incarico{}, errors.New("ID di presa vuoto")
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return Incarico{}, err
	}
	defer tx.Rollback()
	a := Incarico{Presa: id}
	err = tx.QueryRowContext(ctx, prendiSQL, id).Scan(&a.Job, &a.Sorgente, &a.Token, &a.Pagine)
	if err != nil {
		return Incarico{}, err
	}
	if err := tx.Commit(); err != nil {
		return Incarico{}, err
	}
	return a, nil
}

func confermaPagina(ctx context.Context, db *sql.DB, a Incarico, ids []string, prossimo string) error {
	if prossimo != "" && prossimo == a.Token {
		return errors.New("il cursore HTTP non avanza")
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	res, err := tx.ExecContext(ctx, avanzaSQL, prossimo, a.Job, a.Presa, a.Token, a.Pagine)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n != 1 {
		return errIncaricoObsoleto
	}
	for _, id := range ids {
		if _, err := tx.ExecContext(ctx,
			"INSERT INTO import_ids(job,id) VALUES (?,?) ON CONFLICT(job,id) DO NOTHING", a.Job, id); err != nil {
			return err
		}
	}
	return tx.Commit()
}
```

## Usarlo senza duplicare il lavoro

1. Chiama `a, err := prendiJob(ctx, db, id)`. Solo `errors.Is(err, sql.ErrNoRows)` indica «nessun job libero». Su contesa o scadenza segui la [[Programmazione/Go/Pagine/Contesa e timeout di SQLite in Go|politica degli errori SQLite]].
2. Solo dopo il successo richiedi la pagina di `a.Sorgente` con `a.Token`, **fuori** dalla transazione. Mantieni i controlli dell'importatore su sorgente, risposta e numero massimo di pagine.
3. Passa ID e token successivo a `confermaPagina`. Solo dopo il successo, se il token non è vuoto, aggiorna `a.Token` e incrementa `a.Pagine` prima della prossima GET. Se è vuoto, il job è già concluso; non serve un secondo aggiornamento.

Per riconciliare una presa dall'esito incerto, apri una lettura nuova e passa **l'ID del tentativo originale**:

```sql
SELECT job, sorgente, token, pagine FROM import_stato WHERE presa = ?1;
```

## Collegamenti

- [[Programmazione/Go/Pagine/Assegnare un job SQLite a un worker in Go|Migrazione, stati e limiti dopo un crash]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Salvare pagina e checkpoint in SQLite|Perché ID e checkpoint condividono il commit]]

## Fonti

- [SQLite: semantica di RETURNING](https://www.sqlite.org/lang_returning.html).
- [Go: sql.Row.Scan e assenza di risultati](https://pkg.go.dev/database/sql#Row.Scan) e [ID casuali con crypto/rand.Text](https://pkg.go.dev/crypto/rand#Text).
