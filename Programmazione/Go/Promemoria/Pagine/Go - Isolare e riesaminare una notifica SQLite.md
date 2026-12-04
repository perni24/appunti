---
date: 2026-12-02
title: "Go - Isolare e riesaminare una notifica SQLite"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, promemoria, sqlite, outbox]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Quarantena delle notifiche in una outbox SQLite in Go|Quarantena delle notifiche in una outbox SQLite in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Ripetere una notifica senza duplicarla|Go - Ripetere una notifica senza duplicarla]]"
---

# Go - Isolare e riesaminare una notifica SQLite

## Obiettivo

Usa **un solo relay** sul [[Programmazione/Go/Pagine/Quarantena delle notifiche in una outbox SQLite in Go|catalogo v6]]. Una riga isolata non deve far terminare il ciclo come se la coda fosse vuota, né incrementare il contatore delle consegne riuscite.

## Processare una riga

Riusa `notifica` e `errNotificaDiversa` del [[Programmazione/Go/Promemoria/Pagine/Go - Ripetere una notifica senza duplicarla|client della casella]]. Passa un contesto con scadenza, un client che non segue redirect e l'URL fidato della casella. La PUT avviene fuori transazione.

```go
package main

import (
	"context"
	"database/sql"
	"errors"
	"net/http"
)

func processaUna(ctx context.Context, db *sql.DB, client *http.Client, base string) (string, error) {
	var run, testo string
	var pagina int64
	err := db.QueryRowContext(ctx, `SELECT esecuzione, pagina, testo FROM outbox
		WHERE inviata = 0 AND motivo IS NULL ORDER BY seq LIMIT 1`).Scan(&run, &pagina, &testo)
	if errors.Is(err, sql.ErrNoRows) {
		return "vuota", nil
	}
	if err != nil {
		return "", err
	}
	var motivo string
	switch {
	case len(testo) == 0:
		motivo = "testo_vuoto"
	case len(testo) > 4096:
		motivo = "testo_oltre_limite"
	default:
		err = notifica(ctx, client, base, run, pagina, testo)
		if errors.Is(err, errNotificaDiversa) {
			motivo = "chiave_in_conflitto"
		} else if err != nil {
			return "", err
		}
	}
	var res sql.Result
	esito := "inviata"
	if motivo != "" {
		esito = "isolata"
		res, err = db.ExecContext(ctx, `UPDATE outbox SET motivo=?, isolata_il=unixepoch()
			WHERE esecuzione=? AND pagina=? AND inviata=0 AND motivo IS NULL`, motivo, run, pagina)
	} else {
		res, err = db.ExecContext(ctx, `UPDATE outbox SET inviata=1
			WHERE esecuzione=? AND pagina=? AND inviata=0 AND motivo IS NULL`, run, pagina)
	}
	if err != nil {
		return "", err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return "", err
	}
	if n != 1 {
		return "", errors.New("riga non più pendente: rileggere lo stato")
	}
	return esito, nil
}
```

Su `inviata` passa oltre; su `isolata` segnala la diagnosi e passa oltre. Su `vuota` non ci sono righe **selezionabili**, ma potrebbero essercene in quarantena. Su errore non girare in un ciclo stretto: distingui indisponibilità temporanea, problemi di configurazione ed errori SQL prima di riprovare.

## Diagnosi e rimessa in coda

1. **Elenca le isolate.** Questa query non modifica dati né stampa il testo delle notifiche.

```sql
SELECT esecuzione, pagina, motivo, isolata_il,
       length(CAST(testo AS BLOB)) AS byte_testo
FROM outbox WHERE motivo IS NOT NULL ORDER BY isolata_il, seq;
```

2. **Verifica la causa.** Per `chiave_in_conflitto`, confronta destinazione, chiave e byte originali con quelli memorizzati nella casella. Se avevi configurato la casella sbagliata, correggi la destinazione e verifica cosa ha già ricevuto. Se la casella corretta contiene davvero un altro testo, lascia la riga isolata e riconcilia la discrepanza. Un testo vuoto o troppo lungo resterà invalido finché vale lo stesso contratto: non basta rimetterlo in coda.

3. **Solo dopo la riconciliazione**, con relay fermo e un solo operatore, associa i quattro parametri alla riga appena ispezionata. Questa scrittura riabilita **un nuovo tentativo**, non certifica un invio e non cambia chiave o testo.

```sql
UPDATE outbox SET motivo = NULL, isolata_il = NULL
WHERE esecuzione = :run AND pagina = :pagina AND inviata = 0
  AND motivo = :motivo AND isolata_il = :istante;
```

Controlla [RowsAffected](https://pkg.go.dev/database/sql#Result): una riga significa «di nuovo pendente»; zero significa che i parametri o lo stato non corrispondono. Non allargare la `WHERE`: rileggi la riga. Se serve tracciare chi ha autorizzato la riapertura, registra l'intervento prima di cancellare la diagnosi.

## Collegamenti

- [[Programmazione/Go/Pagine/Quarantena delle notifiche in una outbox SQLite in Go|Schema v6 e criteri per isolare]]
- [[Programmazione/Go/Pagine/Notifiche idempotenti per job ripetuti in Go|Identità stabile del deposito HTTP]]
