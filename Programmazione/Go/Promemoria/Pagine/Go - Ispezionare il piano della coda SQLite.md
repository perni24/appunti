---
date: 2026-12-02
title: "Go - Ispezionare il piano della coda SQLite"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, sqlite, indici]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Leggere il piano di una query SQLite in Go|Leggere il piano di una query SQLite in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Migrare un catalogo SQLite dalla v1 alla v2|Go - Migrare un catalogo SQLite dalla v1 alla v2]]"
---

# Go - Ispezionare il piano della coda SQLite

## Obiettivo

Verificare se SQLite sceglie `import_in_coda` ed evita un ordinamento separato. Serve un `catalogo.db` già migrato alla v2. Le interrogazioni sono di sola lettura: non eliminare l'indice per fare il confronto.

## Confrontare due piani

**1. Piano scelto liberamente.** Cerca il nome dell'indice e controlla se compare un nodo di ordinamento.

```sql
EXPLAIN QUERY PLAN
SELECT job, priorita, token, pagine FROM import_stato
WHERE finito = 0 ORDER BY priorita DESC, job;
```

**2. Stessa richiesta senza usare indici su questa tabella.** `NOT INDEXED` vale solo per questa istruzione. Con lo schema della guida il confronto mostra una scansione della tabella e un ordinamento temporaneo.

```sql
EXPLAIN QUERY PLAN
SELECT job, priorita, token, pagine FROM import_stato NOT INDEXED
WHERE finito = 0 ORDER BY priorita DESC, job;
```

**3. Risultato.** Esegui entrambe le `SELECT` senza la prima riga `EXPLAIN QUERY PLAN`: righe, valori e ordine devono coincidere. Includi almeno due job con pari priorità e un job già finito; con una coda vuota non verifichi il filtro o il pareggio.

## Stampare il piano da Go

In un modulo con `modernc.org/sqlite@v1.63.0`, metti la sola `SELECT` del punto 1 in `coda.sql` accanto a questo `main.go`. Così la diagnosi legge lo stesso SQL dell'applicazione, senza ricostruirlo da input esterno. Le quattro colonne sono ID del nodo, ID del padre, campo ausiliario e descrizione; la shell può mostrarle come un albero, ma il driver restituisce righe.

```go
package main

import (
	"context"
	"database/sql"
	_ "embed"
	"fmt"
	"io"
	"log"
	"os"
	"time"

	_ "modernc.org/sqlite"
)

//go:embed coda.sql
var codaSQL string

func stampaPianoCoda(ctx context.Context, out io.Writer) error {
	db, err := sql.Open("sqlite", "file:catalogo.db?mode=ro")
	if err != nil {
		return err
	}
	defer db.Close()
	rows, err := db.QueryContext(ctx, "EXPLAIN QUERY PLAN "+codaSQL)
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var id, padre, aux int
		var dettaglio string
		if err := rows.Scan(&id, &padre, &aux, &dettaglio); err != nil {
			return err
		}
		if _, err := fmt.Fprintf(out, "id=%d padre=%d: %s\n", id, padre, dettaglio); err != nil {
			return err
		}
	}
	return rows.Err()
}

func main() {
	ctx, stop := context.WithTimeout(context.Background(), 3*time.Second)
	err := stampaPianoCoda(ctx, os.Stdout)
	stop()
	if err != nil {
		log.Fatal(err)
	}
}
```

Dalla directory del modulo che contiene anche `catalogo.db`:

```sh
go run .
```

## Debug rapido

- **File mancante:** `mode=ro` fa fallire l'apertura effettiva invece di creare un catalogo vuoto. Controlla la directory di lavoro.
- **Non compare l'indice atteso:** controlla la migrazione, il filtro `finito = 0`, le direzioni di `ORDER BY` e le statistiche del database osservato. Non aggiungere `INDEXED BY` per far apparire il nome desiderato: imporrebbe una scelta invece di verificarla.
- **Il piano usa l'indice ma la CLI è lenta:** misura la `SELECT` reale e il tempo trascorso a leggere le righe. Il piano non misura attese del pool, lock o costo della scrittura dell'output.

## Collegamenti

- [[Programmazione/Go/Pagine/Leggere il piano di una query SQLite in Go|Interpretare SCAN, SEARCH e ordinamento temporaneo]]
- [[Programmazione/Go/Pagine/Contesa e timeout di SQLite in Go|Distinguere attesa del pool e lock]]

## Fonti

- [SQLite: EXPLAIN QUERY PLAN](https://www.sqlite.org/eqp.html) e [semantica di NOT INDEXED](https://www.sqlite.org/lang_indexedby.html).
- [Go: leggere più righe e verificare Rows.Err](https://go.dev/doc/database/querying).
