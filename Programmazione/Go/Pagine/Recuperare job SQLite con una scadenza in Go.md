---
date: 2026-12-02
title: "Recuperare job SQLite con una scadenza in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, sqlite, concorrenza, lease]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Assegnare un job SQLite a un worker in Go|Assegnare un job SQLite a un worker in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Rinnovare e recuperare un job SQLite|Go - Rinnovare e recuperare un job SQLite]]"
---

# Recuperare job SQLite con una scadenza in Go

## Sintesi

Se un worker v3 si ferma dopo aver preso un job, quel job rimane occupato. In v4 la presa diventa un **lease**, cioè un diritto di scrittura temporaneo: ha un ID (`presa`) e una scadenza (`scade_il`, in secondi Unix). Alla scadenza non si cancella il job e non parte un timer nel database. È il successivo prelievo che può sostituire la vecchia presa, lasciando intatti ID importati e checkpoint.

## Il confine: un esempio in secondi

| Istante | Evento sul job `alfa` | Conseguenza |
|---:|---|---|
| 100 | A prende `alfa` per 30 secondi | `presa=A`, `scade_il=130` |
| 110 | A conferma una pagina con prossimo token `p2` | Il checkpoint avanza, la scadenza resta 130 |
| 129 | B tenta il prelievo | Non può prendere `alfa`: il lease di A è valido |
| 130 | A tenta un rinnovo o una conferma | Entrambi vengono rifiutati, anche se B non è ancora subentrato |
| 130 | B ottiene il job con un nuovo ID | Legge `p2` e ha un nuovo termine, 160 |
| 131 | Arriva una risposta tardiva di A | L'ID di A non corrisponde: nessun ID importato e nessun avanzamento |

La regola è complementare: **valido se `scade_il > adesso`, recuperabile se `scade_il <= adesso`**. Se invece A rinnova a 120, la scadenza passa a 150: non si sommano 30 secondi alla vecchia scadenza. Il controllo avviene nell'`UPDATE` SQLite. Una scrittura ammessa prima del termine può terminare il commit dopo; nessun altro scrittore può subentrare in mezzo alla stessa transazione.

## Migrare senza sottrarre lavoro

Ferma tutti i worker v3, [[Programmazione/Go/Pagine/Backup e ripristino di SQLite in Go|verifica il backup]] e controlla che non restino prese. Una presa v3 non ha un termine: non è possibile dedurre dall'età se il lavoro sia abbandonato. Se ne trovi una, riconcilia checkpoint ed eventuali effetti esterni prima della migrazione. Non avviare eseguibili v3 sulla v4: la vecchia conferma intermedia non controlla il tempo.

File `004_lease.sql`. Il vincolo ammette una coppia di valori nulli oppure una presa con una scadenza intera positiva. Il vincolo v3 continua a vietare una presa su un job concluso.

```sql
ALTER TABLE import_stato ADD COLUMN scade_il INTEGER
    CHECK ((presa IS NULL AND scade_il IS NULL)
        OR (presa IS NOT NULL AND typeof(scade_il) = 'integer' AND scade_il > 0));
PRAGMA main.user_version = 4;
```

File `migrazione_lease.go`. La verifica della versione, il controllo sulle prese e il DDL condividono la transazione. Lo script non modifica i dati importati.

```go
package main

import (
	"context"
	"database/sql"
	_ "embed"
	"errors"
	"fmt"
)

//go:embed 004_lease.sql
var schemaLease string

func migraLease(ctx context.Context, db *sql.DB) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var v int
	if err := tx.QueryRowContext(ctx, "PRAGMA main.user_version").Scan(&v); err != nil {
		return err
	}
	if v == 4 {
		return nil
	}
	if v != 3 {
		return fmt.Errorf("atteso catalogo v3 o v4, trovata v%d", v)
	}
	var occupato bool
	if err := tx.QueryRowContext(ctx, "SELECT EXISTS(SELECT 1 FROM import_stato WHERE presa IS NOT NULL)").Scan(&occupato); err != nil {
		return err
	}
	if occupato {
		return errors.New("riconciliare le prese v3 prima della migrazione")
	}
	if _, err := tx.ExecContext(ctx, schemaLease); err != nil {
		return err
	}
	return tx.Commit()
}
```

## Scegliere durata e rinnovo

- **Orologio:** presa, rinnovo e conferma usano `unixepoch()` nel database, non un istante calcolato in Go prima di attendere un lock. È l'orologio civile dell'host SQLite, non un cronometro monotono: un salto in avanti può anticipare il recupero, uno indietro ritardarlo. L'esempio presuppone un database locale con orologio affidabile.
- **Margine:** 30 secondi sono un esempio. Scegli un intervallo superiore alle pause ordinarie del worker; per lavori lunghi rinnova con margine (ad esempio ogni 10 secondi per questo lease) e interrompi il rinnovo quando il worker non sta più lavorando. Un rinnovo fallito non autorizza a continuare alla cieca.
- **Limite della garanzia:** dopo la scadenza due processi possono essere contemporaneamente in esecuzione. Il nuovo ID impedisce al vecchio di **confermare nel database**, non di completare una richiesta HTTP già partita. Per effetti esterni servono idempotenza o deduplicazione presso il destinatario; non usare il nuovo ID di presa come chiave stabile della stessa operazione.

## Collegamenti

- [[Programmazione/Go/Pagine/Notifiche idempotenti per job ripetuti in Go|Come evitare una seconda notifica dopo il subentro]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Rinnovare e recuperare un job SQLite|SQL e Go: prelievo, rinnovo e conferma]]
- [[Programmazione/Go/Pagine/Assegnare un job SQLite a un worker in Go|Protocollo v3 senza scadenza]]
- [[Programmazione/Go/Pagine/Contesa e timeout di SQLite in Go|Perché un timeout non equivale a perdere o ottenere la presa]]

## Fonti

- [SQLite: unixepoch e origine del valore now](https://www.sqlite.org/lang_datefunc.html).
- [SQLite: transazioni e singolo scrittore](https://www.sqlite.org/lang_transaction.html).
