---
date: 2026-12-03
title: "Go - Archiviare le notifiche consegnate a lotti"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, promemoria, sqlite, archiviazione]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Archiviare le consegne di una outbox SQLite in Go|Archiviare le consegne di una outbox SQLite in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Diagnosticare una outbox SQLite|Go - Diagnosticare una outbox SQLite]]"
---

# Go - Archiviare le notifiche consegnate a lotti

## Prima di scrivere

Usa **solo il catalogo v9 verificato**: su una v8 una `DELETE` non copierebbe nulla nell'archivio. Prova prima su un backup. Nella copia v9 di `campione_outbox.sql` del [[Programmazione/Go/Promemoria/Pagine/Go - Diagnosticare una outbox SQLite|lettore dei campioni]], cambia solo la sorgente della CTE `stati` da `FROM outbox` a `FROM outbox_per_monitoraggio`. Lascia invariati il resto della SELECT e il codice Go. Raccogli un campione di riferimento.

Scegli un limite temporale UTC fisso per tutta l'esecuzione e un lotto piccolo (ad esempio 100). Per vedere **senza scrivere** quali chiavi verrebbero spostate, passa `?1` = limite in secondi Unix e `?2` = numero positivo di righe, da 1 a 500:

```sql
SELECT esecuzione, pagina, consegnata_il FROM outbox
WHERE inviata = 1 AND consegnata_il IS NOT NULL AND consegnata_il < ?1
ORDER BY consegnata_il, seq LIMIT ?2;
```

## Archiviare un lotto

L'anteprima non prenota le righe. La funzione seleziona di nuovo le candidate nel momento in cui scrive. Il controllo della versione e lo spostamento condividono la transazione; nessuna chiamata HTTP.

```go
package main

import (
	"context"
	"database/sql"
	"fmt"
	"time"
)

func archiviaLotto(ctx context.Context, db *sql.DB, primaDi time.Time, limite int) (int64, error) {
	if primaDi.IsZero() || limite < 1 || limite > 500 {
		return 0, fmt.Errorf("servono una data limite e un lotto da 1 a 500")
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()
	var v int
	if err := tx.QueryRowContext(ctx, "PRAGMA main.user_version").Scan(&v); err != nil {
		return 0, err
	}
	if v != 9 {
		return 0, fmt.Errorf("archiviazione consentita solo su v9, trovata v%d", v)
	}
	res, err := tx.ExecContext(ctx, `DELETE FROM outbox WHERE seq IN (
		SELECT seq FROM outbox
		WHERE inviata = 1 AND consegnata_il IS NOT NULL AND consegnata_il < ?1
		ORDER BY consegnata_il, seq LIMIT ?2
	)`, primaDi.Unix(), limite)
	if err != nil {
		return 0, err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return 0, err
	}
	if err := tx.Commit(); err != nil {
		return 0, err
	}
	return n, nil
}
```

Su successo, `n` conta le righe spostate, non la somma di copie e cancellazioni. Con `n > 0` puoi riprendere dallo stesso limite senza cursore; con `n == 0` in quel momento non ci sono altre candidate. Su lock o errore interrompi il ciclo e rileggi lo stato prima di riprovare. Non sostituire la funzione con una cancellazione senza trigger.

## Verificare l'esito

```sql
SELECT (SELECT count(*) FROM outbox WHERE inviata = 1) AS consegne_attive,
       (SELECT count(*) FROM outbox_archivio) AS consegne_archiviate,
       count(*) AS consegne_totali, max(consegnata_il) AS ultima_consegna
FROM outbox_per_monitoraggio WHERE inviata = 1;
```

In assenza di nuove consegne, **totale, ultima consegna e arretrato** devono essere identici al campione precedente. Una consegna antica con data ignota contribuisce al totale, ma non a `max`. Per cercare una notifica spostata, usa la sua chiave, non `seq`:

```sql
SELECT accodata_il, consegnata_il, archiviata_il FROM outbox_archivio
WHERE esecuzione = ?1 AND pagina = ?2;
```

## Collegamenti

- [[Programmazione/Go/Pagine/Archiviare le consegne di una outbox SQLite in Go|Schema v9 e invarianti dello spostamento]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Diagnosticare una outbox SQLite|Campione completo degli stati]]

## Fonti

- [SQLite: conteggio delle modifiche dirette, esclusi i trigger](https://www.sqlite.org/c3ref/changes.html).
