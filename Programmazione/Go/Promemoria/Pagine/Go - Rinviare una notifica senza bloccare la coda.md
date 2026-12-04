---
date: 2026-12-02
title: "Go - Rinviare una notifica senza bloccare la coda"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, promemoria, sqlite, retry]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Pianificare i retry di una outbox SQLite in Go|Pianificare i retry di una outbox SQLite in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Isolare e riesaminare una notifica SQLite|Go - Isolare e riesaminare una notifica SQLite]]"
---

# Go - Rinviare una notifica senza bloccare la coda

## Obiettivo

Processare **una** notifica pronta nel catalogo v7, senza dormire e senza tenere un lock durante la PUT. Affianca questo file al [[Programmazione/Go/Promemoria/Pagine/Go - Ripetere una notifica senza duplicarla|client notifica con errore HTTP tipizzato]] e a `pausaRetry` del [[Programmazione/Go/Promemoria/Pagine/Go - Rispettare Retry-After in una GET|parser di Retry-After]]. Il client usa la casella fidata e non segue redirect. In esecuzione passa `time.Now` come ultimo argomento.

## Decidere quando riprovare

```go
package main

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
	"net"
	"net/http"
	"time"
)

func scadenzaRetry(err error, precedenti int, ora time.Time) (int64, bool, error) {
	attesa := (2 * time.Second) << precedenti // La SELECT ammette solo 0, 1, 2.
	var stato *statoDeposito
	var rete net.Error
	condivisa := false
	switch {
	case errors.As(err, &stato):
		switch stato.codice {
		case 429, 503:
			condivisa = true
			if len(stato.header.Values("Retry-After")) != 0 {
				var ok bool
				attesa, ok = pausaRetry(stato.header, ora, ora.Add(7*24*time.Hour+time.Nanosecond), attesa)
				if !ok {
					return 0, false, fmt.Errorf("verificare Retry-After senza riprovare: %w", err)
				}
			}
		case 502, 504:
			if len(stato.header.Values("Retry-After")) != 0 {
				return 0, false, err // Indicazione fuori dalla politica documentata.
			}
		default:
			return 0, false, err
		}
	case errors.As(err, &rete) && rete.Timeout():
		// Il chiamante ha già escluso la cancellazione del relay.
	default:
		return 0, false, err
	}
	fine := ora.Add(attesa)
	sec := fine.Unix()
	if fine.Nanosecond() != 0 {
		sec++
	}
	return sec, condivisa, nil
}

func tentaPronta(ctx context.Context, db *sql.DB, client *http.Client, base string, ora func() time.Time) (string, error) {
	var run, testo string
	var pagina, seq int64
	var precedenti int
	err := db.QueryRowContext(ctx, `SELECT seq, esecuzione, pagina, testo, fallimenti FROM outbox
		WHERE inviata=0 AND motivo IS NULL AND fallimenti<3 AND riprova_il<=?1
		AND (SELECT fino FROM pausa_casella WHERE id=1)<=?1 ORDER BY seq LIMIT 1`,
		ora().Unix()).Scan(&seq, &run, &pagina, &testo, &precedenti)
	if errors.Is(err, sql.ErrNoRows) {
		return "nessuna pronta", nil
	}
	if err != nil {
		return "", err
	}
	motivo, esito := "", "inviata"
	fallimenti, prossimo, condivisa := 0, int64(0), false
	switch {
	case len(testo) == 0:
		motivo = "testo_vuoto"
	case len(testo) > 4096:
		motivo = "testo_oltre_limite"
	default:
		invio, chiudi := context.WithTimeout(ctx, 3*time.Second)
		err = notifica(invio, client, base, run, pagina, testo)
		chiudi()
		if ctx.Err() != nil {
			return "", ctx.Err() // Non dare la colpa alla riga se si ferma il relay.
		}
		if errors.Is(err, errNotificaDiversa) {
			motivo = "chiave_in_conflitto"
		} else if err != nil {
			prossimo, condivisa, err = scadenzaRetry(err, precedenti, ora())
			if err != nil {
				return "", err
			}
			fallimenti, esito = precedenti+1, "rinviata"
			if fallimenti == 3 {
				esito = "sospesa"
			}
		}
	}
	if motivo != "" {
		esito = "isolata"
	}
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return "", err
	}
	defer tx.Rollback()
	res, err := tx.ExecContext(ctx, `UPDATE outbox SET inviata=?1, motivo=NULLIF(?2,''),
		isolata_il=CASE WHEN ?2<>'' THEN unixepoch() END, fallimenti=?3, riprova_il=?4
		WHERE seq=?5 AND inviata=0 AND motivo IS NULL AND fallimenti=?6`,
		esito == "inviata", motivo, fallimenti, prossimo, seq, precedenti)
	if err != nil {
		return "", err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return "", err
	}
	if n != 1 {
		return "", errors.New("riga non più nello stato letto")
	}
	if condivisa {
		if _, err := tx.ExecContext(ctx, "UPDATE pausa_casella SET fino=max(fino,?) WHERE id=1", prossimo); err != nil {
			return "", err
		}
	}
	if err := tx.Commit(); err != nil {
		return "", err
	}
	return esito, nil
}
```

## Gestire il ciclo

- **Inviata, rinviata, isolata o sospesa:** la scrittura è confermata; riesamina subito la coda. Segnala isolate e sospese separatamente. Solo `inviata` è una consegna.
- **Nessuna pronta:** chiedi quando il relay potrà lavorare di nuovo. La query restituisce secondi Unix (`0` se subito eleggibile e senza pausa) oppure `NULL` se non ci sono righe lavorabili, anche future. Usa `sql.NullInt64`; limita il sonno o sveglia il relay su nuovi inserimenti. Una nuova riga può dover partire prima della data appena letta.

```sql
SELECT max(min(riprova_il), (SELECT fino FROM pausa_casella WHERE id=1))
FROM outbox WHERE inviata=0 AND motivo IS NULL AND fallimenti<3;
```

- **Errore:** non dichiarare l'invio riuscito o programmato. Rileggi lo stato se il commit era incerto. Per un header inutilizzabile o un errore di configurazione ferma il ciclo e segnala; un riavvio automatico immediato ignorerebbe il problema.

## Riesaminare una sospensione

A relay fermo, leggi la riga con `fallimenti=3`, verifica il motivo operativo dell'indisponibilità e la destinazione. Solo dopo l'intervento e la scadenza applicabile, autorizza un nuovo budget sulla **stessa** identità con i valori letti; `:ora` è l'ora Unix corrente, non un valore futuro per forzare l'invio.

```sql
UPDATE outbox SET fallimenti=0, riprova_il=0
WHERE esecuzione=:run AND pagina=:pagina AND inviata=0 AND motivo IS NULL
  AND fallimenti=3 AND riprova_il=:scadenza AND riprova_il<=:ora
  AND (SELECT fino FROM pausa_casella WHERE id=1)<=:ora;
```

Una riga modificata riabilita i tentativi; zero richiede una nuova lettura. Non cancellare la pausa condivisa e non rigenerare il testo.

## Collegamenti

- [[Programmazione/Go/Pagine/Pianificare i retry di una outbox SQLite in Go|Cronologia, schema v7 e limiti del budget]]
- [[Programmazione/Go/Pagine/Retry-After nei client HTTP in Go|Secondi relativi, date HTTP e header non valido]]

## Fonti

- [Go: context.WithTimeout](https://pkg.go.dev/context#WithTimeout) e [net.Error](https://pkg.go.dev/net#Error).
