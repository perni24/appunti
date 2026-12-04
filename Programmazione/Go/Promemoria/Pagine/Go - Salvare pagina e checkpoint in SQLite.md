---
date: 2026-12-01
title: "Go - Salvare pagina e checkpoint in SQLite"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, promemoria, sqlite, paginazione, checkpoint]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Riprendere un import paginato in Go|Riprendere un import paginato in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Leggere un catalogo pagina per pagina|Go - Leggere un catalogo pagina per pagina]]"
---

# Go - Salvare pagina e checkpoint in SQLite

## Obiettivo

Importare **una pagina per transazione** e poter ripartire dallo stesso file SQLite. Il ciclo completo è nella [[Programmazione/Go/Pagine/Riprendere un import paginato in Go|nota sulla ripresa]]. Servono `leggiPagina` dal [[Programmazione/Go/Promemoria/Pagine/Go - Leggere un catalogo pagina per pagina|file pagine.go]], un client riusabile e un endpoint HTTP assoluto con i filtri ma senza `page_token`.

## Preparare il database

Nel modulo dell'esempio usa il [[Programmazione/Go/Pagine/Pool SQL e transazioni in Go|driver SQLite già usato nel percorso]] (`modernc.org/sqlite@v1.63.0`, Go 1.26+). Nel programma registra il driver con `import _ "modernc.org/sqlite"` e apri un **file persistente** con `sql.Open("sqlite", "catalogo.db")`. Esegui lo schema iniziale; non usare un database in memoria per provare il riavvio.

```sql
CREATE TABLE IF NOT EXISTS import_stato (
    job TEXT NOT NULL PRIMARY KEY,
    sorgente TEXT NOT NULL,
    token TEXT NOT NULL DEFAULT '',
    pagine INTEGER NOT NULL DEFAULT 0,
    finito INTEGER NOT NULL DEFAULT 0 CHECK (finito IN (0, 1))
);
CREATE TABLE IF NOT EXISTS import_ids (
    job TEXT NOT NULL,
    id TEXT NOT NULL CHECK (id <> ''),
    PRIMARY KEY (job, id)
);
```

## Eseguire un passo

File `checkpoint.go`, nello stesso package di `pagine.go`. Si riusa `leggiPagina` e non l'intero ciclo `visitaCatalogo`: la callback di quel ciclo riceve solo gli ID, mentre qui serve anche il token della risposta. L'HTTP resta **fuori** dalla transazione.

```go
package main

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
	"net/url"
)

func importaPasso(ctx context.Context, db *sql.DB, client *http.Client, job, endpoint string, maxPagine int) (bool, error) {
	if db == nil || client == nil || job == "" || maxPagine < 1 {
		return false, errors.New("parametri di import non validi")
	}
	u, err := url.Parse(endpoint)
	if err != nil {
		return false, err
	}
	q, err := url.ParseQuery(u.RawQuery)
	if err != nil || q.Has("page_token") || u.Host == "" || (u.Scheme != "http" && u.Scheme != "https") {
		return false, errors.New("endpoint iniziale non valido")
	}
	if _, err := db.ExecContext(ctx, `INSERT INTO import_stato(job, sorgente)
		VALUES (?, ?) ON CONFLICT(job) DO NOTHING`, job, endpoint); err != nil {
		return false, err
	}
	var sorgente, token string
	var pagine int
	var finito bool
	err = db.QueryRowContext(ctx, "SELECT sorgente, token, pagine, finito FROM import_stato WHERE job = ?", job).
		Scan(&sorgente, &token, &pagine, &finito)
	if err != nil {
		return false, err
	}
	if sorgente != endpoint {
		return false, errors.New("sorgente diversa per lo stesso job")
	}
	if finito {
		return true, nil
	}
	if pagine >= maxPagine {
		return false, errors.New("limite totale di pagine raggiunto")
	}
	if token != "" {
		q.Set("page_token", token)
	}
	u.RawQuery = q.Encode()
	p, err := leggiPagina(ctx, client, u.String())
	if err != nil {
		return false, err
	}
	if p.Next != "" && p.Next == token {
		return false, errors.New("il cursore non avanza")
	}

	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return false, err
	}
	defer tx.Rollback()
	for _, id := range p.IDs {
		if _, err := tx.ExecContext(ctx, `INSERT INTO import_ids(job, id)
			VALUES (?, ?) ON CONFLICT(job, id) DO NOTHING`, job, id); err != nil {
			return false, err
		}
	}
	ultimo := p.Next == ""
	res, err := tx.ExecContext(ctx, `UPDATE import_stato SET token = ?, pagine = pagine + 1, finito = ?
		WHERE job = ? AND token = ? AND pagine = ? AND finito = 0`, p.Next, ultimo, job, token, pagine)
	if err != nil {
		return false, err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return false, err
	}
	if n != 1 {
		return false, errors.New("checkpoint cambiato: rileggere lo stato")
	}
	if err := tx.Commit(); err != nil {
		return false, err
	}
	return ultimo, nil
}
```

## Verificare la ripresa

```sql
SELECT token, pagine, finito FROM import_stato WHERE job = 'catalogo-pubblico/go/v1';
```

- Riavvia con lo **stesso** job, URL e file. Se `finito=1` non parte una GET; usa un nuovo identificatore per una scansione intenzionalmente nuova.
- Se un altro processo ha già confermato la pagina, l'aggiornamento condizionale non può sovrascriverne il progresso. Le scritture del tentativo obsoleto vengono annullate. Ciò non impedisce due GET simultanee: usa di norma un solo importatore per job.
- Un token identico a quello richiesto viene rifiutato subito. Il contatore persistito limita anche cicli più lunghi attraverso più riavvii, ma non è uno storico completo dei token. Non aumentare il tetto senza diagnosticare il motivo dell'arresto.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Migrare un catalogo SQLite dalla v1 alla v2|Adottare lo schema esistente e aggiungere la priorità ai job]]
- [[Programmazione/Go/Pagine/Riprendere un import paginato in Go|Quale pagina richiedere prima o dopo un commit]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Leggere un catalogo pagina per pagina|Funzione HTTP e formato JSON riutilizzati]]

## Fonti

- [SQLite: UPSERT mirato a una chiave unica](https://www.sqlite.org/lang_upsert.html).
- [Go: sql.Tx](https://pkg.go.dev/database/sql#Tx) e [sql.Result.RowsAffected](https://pkg.go.dev/database/sql#Result).
