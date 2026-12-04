---
date: 2026-12-02
title: "Go - Rinnovare e recuperare un job SQLite"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, promemoria, sqlite, lease]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Recuperare job SQLite con una scadenza in Go|Recuperare job SQLite con una scadenza in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Prendere e confermare un job SQLite|Go - Prendere e confermare un job SQLite]]"
---

# Go - Rinnovare e recuperare un job SQLite

## Obiettivo

Su un [[Programmazione/Go/Pagine/Recuperare job SQLite con una scadenza in Go|catalogo v4]], recuperare la prima presa scaduta o un job libero secondo priorità, senza azzerare il checkpoint. Nella directory dell'esempio v4 riusa `worker.go` del [[Programmazione/Go/Promemoria/Pagine/Go - Prendere e confermare un job SQLite|promemoria v3]] con i **due file SQL v4** qui sotto; aggiungi poi `rinnovo.go`. Non modificare la versione storica dell'esempio.

## Prendere o recuperare

File `prendi.sql`. Passa sempre un **nuovo** ID per una nuova assegnazione. La sostituzione del vecchio ID e della scadenza avviene con un solo `UPDATE`; non occorre liberare prima la riga. `RETURNING` conserva la forma attesa da `prendiJob`, che consegna l'incarico solo dopo il commit.

```sql
UPDATE import_stato SET presa = ?1, scade_il = unixepoch() + 30
WHERE job = (
    SELECT job FROM import_stato
    WHERE finito = 0 AND (presa IS NULL OR (scade_il <= unixepoch() AND presa <> ?1))
    ORDER BY priorita DESC, job ASC LIMIT 1
)
AND finito = 0 AND (presa IS NULL OR (scade_il <= unixepoch() AND presa <> ?1))
RETURNING job, sorgente, token, pagine;
```

## Rinnovare prima del termine

File `rinnovo.go`. `rinnovaLease(ctx, db, a)` usa la stessa durata del prelievo. Non cambia né l'ID né il checkpoint; zero righe significa che il lease non appartiene più a questo tentativo, è scaduto o il job è già concluso.

```go
package main

import (
	"context"
	"database/sql"
)

func rinnovaLease(ctx context.Context, db *sql.DB, a Incarico) error {
	res, err := db.ExecContext(ctx, `UPDATE import_stato SET scade_il = unixepoch() + 30
		WHERE job = ? AND presa = ? AND finito = 0 AND scade_il > unixepoch()`, a.Job, a.Presa)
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
	return nil
}
```

## Confermare senza accettare risposte tardive

File `avanza.sql`, usato da `confermaPagina`. I cinque parametri restano nell'ordine v3: prossimo token, job, presa, token attuale e contatore attuale. Una pagina intermedia non rinnova implicitamente il lease. La pagina finale libera **sia** la presa **sia** la scadenza; gli ID importati condividono il commit.

```sql
UPDATE import_stato
SET token = ?1, pagine = pagine + 1, finito = (?1 = ''),
    presa = CASE WHEN ?1 = '' THEN NULL ELSE presa END,
    scade_il = CASE WHEN ?1 = '' THEN NULL ELSE scade_il END
WHERE job = ?2 AND presa = ?3 AND finito = 0
  AND token = ?4 AND pagine = ?5 AND scade_il > unixepoch();
```

## Se un'operazione fallisce

- **Presa senza righe:** con un ID fresco, `sql.ErrNoRows` indica che al momento nessun job era disponibile. `SQLITE_BUSY` e una scadenza del `context` sono errori distinti.
- **Rinnovo o conferma obsoleti:** ferma il lavoro e scarta la risposta tardiva. Non chiedere un nuovo ID per salvare sotto un'altra presa dati ottenuti con la precedente.
- **Esito incerto:** in una nuova lettura controlla `job`, `presa`, `scade_il > unixepoch()` e il checkpoint prima di decidere come proseguire. Il confronto con il solo ID della v3 non basta. Non interpretare il lease come prova che un effetto esterno non sia avvenuto.

## Collegamenti

- [[Programmazione/Go/Pagine/Recuperare job SQLite con una scadenza in Go|Cronologia di un subentro e migrazione v4]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Prendere e confermare un job SQLite|Funzioni prendiJob e confermaPagina da riusare]]

## Fonti

- [SQLite 3.38.0: disponibilità di unixepoch()](https://www.sqlite.org/releaselog/3_38_0.html).
- [SQLite: RETURNING e commit](https://www.sqlite.org/lang_returning.html).
