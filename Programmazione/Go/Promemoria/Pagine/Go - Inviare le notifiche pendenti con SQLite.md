---
date: 2026-12-02
title: "Go - Inviare le notifiche pendenti con SQLite"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, promemoria, sqlite, outbox]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Outbox transazionale con Go e SQLite|Outbox transazionale con Go e SQLite]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Ripetere una notifica senza duplicarla|Go - Ripetere una notifica senza duplicarla]]"
---

# Go - Inviare le notifiche pendenti con SQLite

## Obiettivo

Svuotare l'[[Programmazione/Go/Pagine/Outbox transazionale con Go e SQLite|outbox del catalogo v5]] una riga per volta. Usa **un solo relay**, il client `notifica` del [[Programmazione/Go/Promemoria/Pagine/Go - Ripetere una notifica senza duplicarla|promemoria HTTP]] e una casella che deduplica per esecuzione e pagina. Non serve prendere il lease dell'importatore: qui si consegna lavoro già confermato.

## Un invio

Il chiamante passa un contesto con scadenza, un client che non segue redirect e l'URL fidato della casella. La lettura termina con `Scan`: durante la PUT non si tengono aperti né una transazione né un cursore SQL.

```go
package main

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
)

func consegnaUna(ctx context.Context, db *sql.DB, client *http.Client, base string) (bool, error) {
	var run, testo string
	var pagina int64
	err := db.QueryRowContext(ctx, `SELECT esecuzione, pagina, testo FROM outbox
		WHERE inviata = 0 ORDER BY seq LIMIT 1`).Scan(&run, &pagina, &testo)
	if errors.Is(err, sql.ErrNoRows) {
		return false, nil
	}
	if err != nil {
		return false, err
	}
	if err := notifica(ctx, client, base, run, pagina, testo); err != nil {
		return false, err
	}
	res, err := db.ExecContext(ctx, `UPDATE outbox SET inviata = 1
		WHERE esecuzione = ? AND pagina = ? AND inviata = 0`, run, pagina)
	if err != nil {
		return false, err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return false, err
	}
	if n != 1 {
		return false, errors.New("riga outbox non più pendente: verificare gli scrittori")
	}
	return true, nil
}
```

## Come interpretare l'esito

| Risultato | Azione |
|---|---|
| `true, nil` | La casella ha risposto `201` o `204` e la riga locale è stata marcata. Passa alla successiva. |
| `false, nil` | Nessuna notifica pendente al momento della lettura. Attendi prima di controllare di nuovo. |
| Timeout, risposta persa o errore nel marcare l'invio | Rileggi lo stato locale con un nuovo contesto. Se è ancora pendente, ripeti gli stessi byte con la stessa chiave, usando attese crescenti e un limite ai tentativi. |
| `errors.Is(err, errNotificaDiversa)` | La casella ha risposto `409`: ferma il relay e riconcilia i testi. Non segnare la riga come inviata e non cambiare chiave. |

Per vedere cosa trattiene il relay senza modificare i dati:

```sql
SELECT seq, esecuzione, pagina FROM outbox
WHERE inviata = 0 ORDER BY seq LIMIT 10;
```

La selezione riparte sempre dalla prima riga pendente. Un errore permanente blocca quindi anche le successive: è una scelta visibile di questo esempio, non una politica completa di produzione. Non avviare più relay confidando che la `SELECT` assegni il lavoro in esclusiva.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Isolare e riesaminare una notifica SQLite|Variante v6: gestire il conflitto senza fermare le altre notifiche]]
- [[Programmazione/Go/Pagine/Outbox transazionale con Go e SQLite|Schema, trigger e confine del commit]]
- [[Programmazione/Go/Pagine/Notifiche idempotenti per job ripetuti in Go|Perché un secondo invio non deve generare una seconda notifica]]

## Fonti

- [Go: QueryRowContext e Scan](https://pkg.go.dev/database/sql#DB.QueryRowContext).
