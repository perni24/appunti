---
date: 2026-12-03
title: "Go - Confrontare outbox e casella su copie SQLite"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, promemoria, sqlite, backup, outbox]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Riconciliare una outbox SQLite dopo un ripristino in Go|Riconciliare una outbox SQLite dopo un ripristino in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Provare il ripristino di un catalogo SQLite|Go - Provare il ripristino di un catalogo SQLite]]"
---

# Go - Confrontare outbox e casella su copie SQLite

## Preparare la prova

In una directory privata prepara `mittente-copia.db` (catalogo v9) e `casella-copia.db` (la corrispondente casella SQLite, completa per il run). Usa [[Programmazione/Go/Promemoria/Pagine/Go - Provare il ripristino di un catalogo SQLite|salvaSnapshot su percorsi nuovi]], non la copia del solo file principale di un database WAL in uso. Verifica la provenienza delle copie e che nessun altro processo le modifichi. Servono Go e il driver `modernc.org/sqlite` del percorso.

## Confrontare una sola esecuzione

File `confronta_ripristino.sql`. Si assume la stessa codifica UTF-8 del catalogo di esempio. La query verifica i byte senza stamparli; il secondo ramo include le chiavi che esistono **solo nella casella**.

```sql
WITH locali AS (
    SELECT esecuzione, pagina, CAST(testo AS BLOB) AS corpo,
           CASE WHEN inviata = 1 THEN 'inviata'
                WHEN motivo IS NOT NULL THEN 'isolata'
                WHEN fallimenti = 3 THEN 'sospesa'
                ELSE 'pendente' END AS stato
    FROM main.outbox WHERE esecuzione = ?1
    UNION ALL
    SELECT esecuzione, pagina, CAST(testo AS BLOB), 'archiviata'
    FROM main.outbox_archivio WHERE esecuzione = ?1
),
remote AS (
    SELECT esecuzione, pagina, testo FROM casella.notifiche WHERE esecuzione = ?1
)
SELECT l.pagina AS pagina, l.stato AS stato,
       CASE WHEN r.pagina IS NULL AND l.stato IN ('inviata','archiviata') THEN 'manca_ricevuta'
            WHEN r.pagina IS NULL THEN 'non_osservata'
            WHEN l.corpo <> r.testo THEN 'conflitto'
            WHEN l.stato IN ('inviata','archiviata') THEN 'coerente'
            ELSE 'gia_depositata' END AS esito
FROM locali AS l LEFT JOIN remote AS r USING (esecuzione, pagina)
UNION ALL
SELECT r.pagina, 'assente', 'solo_casella'
FROM remote AS r WHERE NOT EXISTS (
    SELECT 1 FROM locali AS l WHERE l.esecuzione=r.esecuzione AND l.pagina=r.pagina
)
ORDER BY pagina;
```

File `main.go`. Il programma apre solo file esistenti in sola lettura. `ATTACH` vale per la singola connessione: usa la stessa `sql.Conn` anche per le verifiche e il confronto. Lo snippet conserva il rapporto di **un run** in memoria e non produce un rapporto parziale se la lettura fallisce.

```go
package main

import (
	"context"
	"database/sql"
	_ "embed"
	"fmt"
	"log"
	"os"

	_ "modernc.org/sqlite"
)

//go:embed confronta_ripristino.sql
var confrontoRipristinoSQL string

type Riscontro struct {
	Pagina      int64
	Stato, Esito string
}

func confrontaCopie(ctx context.Context, run string) ([]Riscontro, error) {
	db, err := sql.Open("sqlite", "file:mittente-copia.db?mode=ro")
	if err != nil { return nil, err }
	defer db.Close()
	conn, err := db.Conn(ctx)
	if err != nil { return nil, err }
	defer conn.Close()
	if _, err := conn.ExecContext(ctx, "ATTACH DATABASE ? AS casella", "file:casella-copia.db?mode=ro"); err != nil {
		return nil, err
	}
	var v int
	if err := conn.QueryRowContext(ctx, "PRAGMA main.user_version").Scan(&v); err != nil { return nil, err }
	if v != 9 { return nil, fmt.Errorf("atteso mittente v9, trovato v%d", v) }
	for _, q := range []string{"PRAGMA main.integrity_check", "PRAGMA casella.integrity_check"} {
		var esito string
		if err := conn.QueryRowContext(ctx, q).Scan(&esito); err != nil { return nil, err }
		if esito != "ok" { return nil, fmt.Errorf("%s: %s", q, esito) }
	}
	rows, err := conn.QueryContext(ctx, confrontoRipristinoSQL, run)
	if err != nil { return nil, err }
	defer rows.Close()
	var rapporto []Riscontro
	for rows.Next() {
		var r Riscontro
		if err := rows.Scan(&r.Pagina, &r.Stato, &r.Esito); err != nil { return nil, err }
		if n := len(rapporto); n > 0 && rapporto[n-1].Pagina == r.Pagina {
			return nil, fmt.Errorf("chiave duplicata nel confronto: pagina %d", r.Pagina)
		}
		rapporto = append(rapporto, r)
	}
	if err := rows.Err(); err != nil { return nil, err }
	return rapporto, nil
}

func main() {
	if len(os.Args) != 2 || os.Args[1] == "" { log.Fatal("uso: confronto ID_ESECUZIONE") }
	rapporto, err := confrontaCopie(context.Background(), os.Args[1])
	if err != nil { log.Fatal(err) }
	if len(rapporto) == 0 { fmt.Println("nessuna chiave osservata per il run") }
	for _, r := range rapporto { fmt.Printf("%d\t%s\t%s\n", r.Pagina, r.Stato, r.Esito) }
}
```

Dalla directory delle due copie e dei sorgenti:

```sh
go run . run-42
```

Le colonne sono pagina, stato locale ed esito del confronto. `pendente` include anche le righe in attesa di retry o di fine pausa: **non è un ordine di invio**. Un'uscita riuscita significa solo «rapporto leggibile»: valuta gli esiti con la [[Programmazione/Go/Pagine/Riconciliare una outbox SQLite dopo un ripristino in Go|tabella delle decisioni]]. Un file assente, uno schema sbagliato o una lettura fallita non valgono «nessuna differenza».

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Rinviare una notifica senza bloccare la coda|Relay che mantiene scadenze, quarantena e identità]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Archiviare le notifiche consegnate a lotti|Chiavi e dati conservati nell'archivio]]

## Fonti

- [SQLite: ATTACH e nomi qualificati degli schemi](https://www.sqlite.org/lang_attach.html).
- [SQLite: URI con mode=ro](https://www.sqlite.org/uri.html#mode).
