---
date: 2026-12-02
title: "Go - Leggere una pagina della coda SQLite"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, sqlite, paginazione]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Paginare una coda SQLite in Go|Paginare una coda SQLite in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Migrare un catalogo SQLite dalla v1 alla v2|Go - Migrare un catalogo SQLite dalla v1 alla v2]]"
---

# Go - Leggere una pagina della coda SQLite

## Obiettivo

Leggere al massimo `limite` job incompleti dal catalogo v2 con il driver `modernc.org/sqlite` del percorso. Un cursore di ingresso `nil` avvia la lettura; un cursore di uscita `nil` la termina. Non usare zero come sentinella: zero è una priorità valida.

## Query copiabili

File `prima.sql`. Il parametro `?1` vale `limite + 1`.

```sql
SELECT job, priorita, token, pagine FROM import_stato
WHERE finito = 0
ORDER BY priorita DESC, job ASC
LIMIT ?1;
```

File `dopo.sql`. Passa priorità e nome dell'ultima riga consegnata, poi `limite + 1`. Non serve cercare di nuovo il job del cursore: il confine resta utilizzabile anche se nel frattempo il job è uscito dalla coda.

```sql
SELECT job, priorita, token, pagine FROM import_stato
WHERE finito = 0
  AND (priorita < ?1 OR (priorita = ?1 AND job > ?2))
ORDER BY priorita DESC, job ASC
LIMIT ?3;
```

## Lettore Go

File `pagina.go` accanto ai due file SQL. Passa `*sql.DB` per una pagina indipendente, `*sql.Tx` per una sequenza nella stessa vista.

```go
package main

import (
	"context"
	"database/sql"
	_ "embed"
	"errors"
)

//go:embed prima.sql
var primaSQL string

//go:embed dopo.sql
var dopoSQL string

type ChiaveCoda struct {
	Priorita int64
	Job      string
}

type RigaCoda struct {
	ChiaveCoda
	Token  string
	Pagine int64
}

type PaginaCoda struct {
	Righe    []RigaCoda
	Prossimo *ChiaveCoda
}

type lettoreCoda interface {
	QueryContext(context.Context, string, ...any) (*sql.Rows, error)
}

func leggiPaginaCoda(ctx context.Context, db lettoreCoda, dopo *ChiaveCoda, limite int) (PaginaCoda, error) {
	if limite < 1 || limite > 100 {
		return PaginaCoda{}, errors.New("limite pagina fuori intervallo: atteso 1..100")
	}
	q, args := primaSQL, []any{limite + 1}
	if dopo != nil {
		q, args = dopoSQL, []any{dopo.Priorita, dopo.Job, limite + 1}
	}
	rows, err := db.QueryContext(ctx, q, args...)
	if err != nil {
		return PaginaCoda{}, err
	}
	defer rows.Close()
	var p PaginaCoda
	for rows.Next() {
		var r RigaCoda
		if err := rows.Scan(&r.Job, &r.Priorita, &r.Token, &r.Pagine); err != nil {
			return PaginaCoda{}, err
		}
		p.Righe = append(p.Righe, r)
	}
	if err := rows.Err(); err != nil {
		return PaginaCoda{}, err
	}
	if len(p.Righe) > limite {
		ultima := p.Righe[limite-1].ChiaveCoda
		p.Prossimo = &ultima
		p.Righe = p.Righe[:limite:limite]
	}
	return p, nil
}
```

## Uso e controlli rapidi

- **Prima pagina:** `p, err := leggiPaginaCoda(ctx, db, nil, 2)`. Controlla `err` prima di consegnare `p.Righe`.
- **Pagina seguente:** solo se `p.Prossimo != nil`, chiama `leggiPaginaCoda(ctx, db, p.Prossimo, 2)`. Se l'ultima pagina contiene esattamente due righe ma non ce n'è una terza, il cursore è già `nil`.
- **Esportazione coerente:** usa [[Programmazione/Go/Pagine/Paginare una coda SQLite in Go|visitaCodaStabile]]. Non alternare `tx` e `db` tra le pagine.

## Collegamenti

- [[Programmazione/Go/Pagine/Paginare una coda SQLite in Go|Pareggi, riga in più e modifiche concorrenti]]
- [[Programmazione/Go/Pagine/Leggere il piano di una query SQLite in Go|Indice della coda e ordinamento]]

## Fonti

- [SQLite: ORDER BY e LIMIT](https://www.sqlite.org/lang_select.html#orderby).
- [Go: eseguire le operazioni sulla stessa transazione](https://go.dev/doc/database/execute-transactions).
