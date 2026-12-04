---
date: 2026-12-02
title: "Misurare una query SQLite in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, sqlite, benchmark, indici]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Leggere il piano di una query SQLite in Go|Leggere il piano di una query SQLite in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Confrontare i tempi della coda SQLite|Go - Confrontare i tempi della coda SQLite]]"
---

# Misurare una query SQLite in Go

## Sintesi

Il piano della coda mostra che SQLite può percorrere l'indice `import_in_coda` invece di scorrere tutta la tabella e ordinare i job. Per sapere quanto cambia il tempo **visto dal chiamante Go**, il benchmark esegue entrambe le `SELECT`: la prima lascia libero il planner, la seconda usa `NOT INDEXED`. Non si crea o elimina un indice tra le misure.

## Definire un'operazione

Un'operazione è **una lettura completa della coda**: `QueryContext`, iterazione fino all'ultima riga, `Scan` di job, priorità, token e pagine, costruzione della slice e chiusura del cursore. Fermarsi a `QueryContext` misurerebbe solo l'avvio; usare `COUNT(*)` misurerebbe un'altra query. Sono esclusi la creazione del database, l'inserimento dei job, la verifica dei risultati e la stampa. Il confronto non separa il tempo del motore da quello del driver e delle allocazioni Go.

## Preparare dati riproducibili

Usa un modulo di prova con Go 1.26+ e il driver `modernc.org/sqlite@v1.63.0` del percorso. I file seguenti vanno nella stessa directory. Il test crea un database nuovo in una directory temporanea, non apre il tuo `catalogo.db`.

| File | Contenuto |
|---|---|
| `schema.sql` | Le due `CREATE TABLE` dello [[Programmazione/Go/Promemoria/Pagine/Go - Salvare pagina e checkpoint in SQLite\|schema v1]]. |
| `002_coda.sql` | Lo [[Programmazione/Go/Promemoria/Pagine/Go - Migrare un catalogo SQLite dalla v1 alla v2\|script della migrazione]] con colonna priorità e indice parziale. |
| `coda.sql` e `controllo.sql` | Le due `SELECT` del [[Programmazione/Go/Promemoria/Pagine/Go - Ispezionare il piano della coda SQLite\|confronto dei piani]], **senza** la riga `EXPLAIN QUERY PLAN`. La seconda conserva `NOT INDEXED`. |
| `dati.sql` | Il popolamento qui sotto: 10.000 job, di cui uno ogni 100 è ancora in coda. |

```sql
WITH RECURSIVE n(i) AS (
    VALUES (1) UNION ALL SELECT i + 1 FROM n WHERE i < 10000
)
INSERT INTO import_stato(job, sorgente, token, pagine, finito, priorita)
SELECT printf('job-%05d', i), 'demo',
       CASE WHEN i % 100 = 0 THEN printf('p%d', i) ELSE '' END,
       i % 13, i % 100 <> 0, (i / 100) % 10
FROM n;
```

File `supporto_test.go`. Il pool riusa una sola connessione; non ci sono scrittori concorrenti. `ANALYZE` aggiorna le statistiche **dopo** il popolamento, prima di entrambe le letture.

```go
package main

import (
	"context"
	"database/sql"
	"embed"
	"path/filepath"
	"testing"

	_ "modernc.org/sqlite"
)

//go:embed schema.sql 002_coda.sql dati.sql coda.sql controllo.sql
var fileBench embed.FS

func testoSQL(tb testing.TB, nome string) string {
	tb.Helper()
	b, err := fileBench.ReadFile(nome)
	if err != nil {
		tb.Fatal(err)
	}
	return string(b)
}

func preparaCoda(tb testing.TB) *sql.DB {
	tb.Helper()
	db, err := sql.Open("sqlite", filepath.Join(tb.TempDir(), "catalogo.db"))
	if err != nil {
		tb.Fatal(err)
	}
	tb.Cleanup(func() { db.Close() })
	db.SetMaxOpenConns(1)
	for _, nome := range []string{"schema.sql", "002_coda.sql", "dati.sql"} {
		if _, err := db.ExecContext(tb.Context(), testoSQL(tb, nome)); err != nil {
			tb.Fatalf("%s: %v", nome, err)
		}
	}
	if _, err := db.ExecContext(tb.Context(), "ANALYZE"); err != nil {
		tb.Fatal(err)
	}
	return db
}

type jobCoda struct {
	Job      string
	Priorita int
	Token    string
	Pagine   int
}

func leggiCoda(ctx context.Context, db *sql.DB, q string) ([]jobCoda, error) {
	rows, err := db.QueryContext(ctx, q)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var coda []jobCoda
	for rows.Next() {
		var j jobCoda
		if err := rows.Scan(&j.Job, &j.Priorita, &j.Token, &j.Pagine); err != nil {
			return nil, err
		}
		coda = append(coda, j)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return coda, nil
}
```

## Interpretare la misura

Il [[Programmazione/Go/Promemoria/Pagine/Go - Confrontare i tempi della coda SQLite|promemoria]] verifica l'equivalenza e avvia due sotto-benchmark sullo stesso file. Leggi prima `righe/op`: qui deve valere 100 per entrambi. Poi confronta `ns/op` per l'intera coda e `B/op` e `allocs/op` per le allocazioni Go. Queste ultime non misurano il traffico disco né tutta la memoria usata da SQLite.

Esecuzione locale del 2 dicembre 2026: Windows amd64, Intel Core i5-13400, Go 1.27.4, driver v1.63.0. Cinque campioni per variante con `-benchtime=250ms`; l'intervallo è dal minimo al massimo, non un intervallo di confidenza.

| Variante | Righe per lettura | Mediana per lettura | Minimo e massimo |
|---|---:|---:|---:|
| Piano libero, indice `import_in_coda` | 100 | 0,288 ms | 0,271–0,294 ms |
| Controllo `NOT INDEXED` | 100 | 0,633 ms | 0,596–0,731 ms |

In questa prova il controllo ha richiesto circa **2,2 volte il tempo** della lettura con indice. I dati restituiti erano identici; sullo stesso catalogo il piano libero usava l'indice, il controllo richiedeva un ordinamento temporaneo. Il benchmark non isola quanto della differenza venga dal filtro e quanto dall'ordinamento.

È una misura **a caldo, sequenziale e con l'1% dei job ancora attivo**. Se nel tuo servizio metà dei job è in coda, cambiano sia il valore dell'indice parziale sia i costi per leggere e convertire i risultati. Ripeti il confronto su quella distribuzione, adattando anche il numero di righe attese. Se ti interessa il primo accesso a freddo o la latenza con più client, serve una prova diversa. Un singolo rapporto tra tempi non è un limite da imporre alla CI.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Confrontare i tempi della coda SQLite|Test di correttezza, benchmark e comandi]]
- [[Programmazione/Go/Pagine/Paginare una coda SQLite in Go|Leggere la coda a pagine anziché caricarla tutta]]
- [[Programmazione/Go/Pagine/Leggere il piano di una query SQLite in Go|Verificare quale piano si sta misurando]]
- [[Programmazione/Go/Pagine/Benchmark, profiling e distribuzione in Go|Distinguere benchmark e profilo]]

## Fonti

- [Go: lettura dei risultati e gestione di Rows.Err](https://go.dev/doc/database/querying).
- [SQLite: informazioni fornite da EXPLAIN QUERY PLAN](https://www.sqlite.org/eqp.html).
