---
date: 2026-12-03
title: "Go - Diagnosticare una outbox SQLite"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, promemoria, sqlite, monitoraggio]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Monitorare una outbox SQLite in Go|Monitorare una outbox SQLite in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Rinviare una notifica senza bloccare la coda|Go - Rinviare una notifica senza bloccare la coda]]"
---

# Go - Diagnosticare una outbox SQLite

## Obiettivo

Leggi il [[Programmazione/Go/Pagine/Monitorare una outbox SQLite in Go|catalogo v8]] con **una sola SELECT**. La diagnosi non contatta la casella, non consuma tentativi e non sblocca le notifiche. Passa a `?1` un solo istante Unix in secondi: tutti i confronti del campione useranno lo stesso valore.

## Fotografare la coda

File `campione_outbox.sql`. Ogni riga entra in **un solo** stato. Una riga ancora in backoff si conta tra le rinviate, anche durante una pausa globale; tra le bloccate dalla pausa si contano solo quelle altrimenti pronte.

```sql
WITH pausa AS (SELECT fino FROM pausa_casella WHERE id = 1),
stati AS (
    SELECT seq, accodata_il, consegnata_il,
           CASE
               WHEN inviata = 1 THEN 'consegnata'
               WHEN motivo IS NOT NULL THEN 'isolata'
               WHEN fallimenti = 3 THEN 'sospesa'
               WHEN riprova_il > ?1 THEN 'rinviata'
               WHEN (SELECT fino FROM pausa) > ?1 THEN 'in_pausa'
               ELSE 'pronta'
           END AS stato
    FROM outbox
)
SELECT ?1, (SELECT fino FROM pausa),
       count(*) FILTER (WHERE stato = 'pronta'),
       count(*) FILTER (WHERE stato = 'rinviata'),
       count(*) FILTER (WHERE stato = 'in_pausa'),
       count(*) FILTER (WHERE stato = 'isolata'),
       count(*) FILTER (WHERE stato = 'sospesa'),
       count(*) FILTER (WHERE stato = 'consegnata'),
       min(seq) FILTER (WHERE stato = 'pronta'),
       min(accodata_il) FILTER (WHERE stato = 'pronta'),
       count(*) FILTER (WHERE stato = 'pronta' AND accodata_il IS NULL),
       max(consegnata_il)
FROM stati;
```

## Leggere e confrontare in Go

```go
package main

import (
	"context"
	"database/sql"
	_ "embed"
	"time"
)

//go:embed campione_outbox.sql
var campioneSQL string

type CampioneOutbox struct {
	Istante, PausaFino           int64
	Pronte, Rinviate, InPausa    int64
	Isolate, Sospese, Consegnate int64
	PrimaSeq, AccodataPiuVecchia sql.NullInt64
	PronteSenzaData              int64
	UltimaConsegna               sql.NullInt64
}

func leggiOutbox(ctx context.Context, db *sql.DB, ora time.Time) (CampioneOutbox, error) {
	var c CampioneOutbox
	err := db.QueryRowContext(ctx, campioneSQL, ora.Unix()).Scan(
		&c.Istante, &c.PausaFino, &c.Pronte, &c.Rinviate, &c.InPausa,
		&c.Isolate, &c.Sospese, &c.Consegnate, &c.PrimaSeq, &c.AccodataPiuVecchia,
		&c.PronteSenzaData, &c.UltimaConsegna,
	)
	if err != nil {
		return CampioneOutbox{}, err
	}
	return c, nil
}

// Confrontare solo campioni validi dello stesso catalogo, senza pulizia o ripristino.
func sospettoStallo(a, b CampioneOutbox, finestraSecondi int64) bool {
	return finestraSecondi > 0 && b.Istante-a.Istante >= finestraSecondi &&
		a.Pronte > 0 && b.Pronte > 0 && a.PrimaSeq.Valid && a.PrimaSeq == b.PrimaSeq &&
		a.Consegnate == b.Consegnate && a.UltimaConsegna == b.UltimaConsegna
}
```

## Controlli rapidi

- Somma `Pronte + Rinviate + InPausa + Isolate + Sospese` per l'arretrato **non consegnato**. Solo `Pronte` misura lavoro consegnabile adesso. Per la prossima scadenza usa la [[Programmazione/Go/Promemoria/Pagine/Go - Rinviare una notifica senza bloccare la coda|query di risveglio v7]].
- Se `AccodataPiuVecchia.Valid`, sottrai il valore da `Istante` per l'età in secondi della più vecchia pronta **datata**. Se tutte le pronte sono storiche, mostra «età sconosciuta», non zero. `PrimaSeq` identifica la prossima riga nell'ordine del relay, non un timestamp.
- Per verificare un sospetto, raccogli un secondo campione a distanza sufficiente, per esempio `sospettoStallo(primo, secondo, 120)`. Controlla anche se il relay era in manutenzione o in pausa fra i due campioni. Se la query va in errore (schema errato, timeout o riga di pausa mancante), segnala «monitoraggio non disponibile»: non usare il campione vuoto.

## Collegamenti

- [[Programmazione/Go/Pagine/Monitorare una outbox SQLite in Go|Interpretare gli stati e scegliere un allarme]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Isolare e riesaminare una notifica SQLite|Diagnosticare una riga in quarantena senza riaprirla]]

## Fonti

- [SQLite: COUNT, MIN, MAX e clausola FILTER](https://sqlite.org/lang_aggfunc.html).
- [Go: sql.NullInt64 distingue NULL dal valore zero](https://pkg.go.dev/database/sql#NullInt64).
