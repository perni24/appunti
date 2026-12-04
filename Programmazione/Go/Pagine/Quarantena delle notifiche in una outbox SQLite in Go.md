---
date: 2026-12-02
title: "Quarantena delle notifiche in una outbox SQLite in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, sqlite, outbox, idempotenza]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Outbox transazionale con Go e SQLite|Outbox transazionale con Go e SQLite]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Isolare e riesaminare una notifica SQLite|Go - Isolare e riesaminare una notifica SQLite]]"
---

# Quarantena delle notifiche in una outbox SQLite in Go

## Sintesi

La prima notifica pendente, `run-42/0`, riceve `409`: nella casella quella chiave ha già un altro testo. Nella v5 il relay si ferma; al riavvio riprende la stessa riga e `run-42/1` non parte mai. La v6 mette la prima **in quarantena**: conserva chiave e testo, registra il motivo e la esclude dalle letture automatiche. La seconda può partire. **Isolata non significa consegnata.**

Usa questa politica per notifiche indipendenti. Se la pagina 1 deve essere elaborata *dopo* la pagina 0, saltare la 0 viola il contratto: sospendi quell'esecuzione e, se possibile, fai avanzare solo le altre. La variante qui sotto non garantisce l'ordine tra una riga isolata e le successive.

## Decidere se è la riga a essere difettosa

| Osservazione | Decisione nel relay | Perché |
|---|---|---|
| Testo vuoto oppure oltre 4.096 **byte** | Isola prima della PUT | Questi stessi byte non sono ammessi dalla nostra casella; non serve traffico HTTP per saperlo. |
| `errNotificaDiversa` (`409` dalla casella prevista) | Isola con motivo `chiave_in_conflitto` | L'identità è già associata a byte diversi. Ripetere non li farà coincidere. |
| `201` oppure `204` | Marca inviata | Creazione e ripetizione identica sono entrambe successi del contratto. |
| Timeout, risposta persa, `429`, errore del server | Lascia pendente | L'esito può essere ignoto o il problema temporaneo. Limita i tentativi e usa un'attesa, non un ciclo immediato. |
| `401`, `403` o altra risposta inattesa | Lascia pendente e segnala al gestore | Un URL o credenziali sbagliati possono compromettere l'intera coda. Non isolare una riga dopo l'altra. |

Il significato specifico del `409` e il limite dei byte vengono dal [[Programmazione/Go/Pagine/Notifiche idempotenti per job ripetuti in Go|contratto della casella]], non da HTTP in generale. Se compare improvvisamente lo stesso errore su molte righe, sospendi il relay e verifica anche la destinazione. Un numero elevato di tentativi, da solo, non dimostra che un messaggio è difettoso.

## Tre stati, una sola riga

| Stato | `inviata` | `motivo` e `isolata_il` | Selezionabile |
|---|---:|---|---|
| Pendente | 0 | Entrambi `NULL` | Sì |
| Isolata | 0 | Codice del problema e istante Unix in secondi | No |
| Consegnata | 1 | Entrambi `NULL` | No |

File `006_quarantena.sql`, nel catalogo del mittente. Le righe v5 mantengono lo stato; il trigger che crea le notifiche continua a inserirle pendenti. Il nuovo indice comprende solo le righe che il relay può scegliere.

```sql
ALTER TABLE outbox ADD COLUMN motivo TEXT
    CHECK (motivo IS NULL OR (inviata = 0 AND motivo IN
        ('testo_vuoto', 'testo_oltre_limite', 'chiave_in_conflitto')));
ALTER TABLE outbox ADD COLUMN isolata_il INTEGER
    CHECK ((motivo IS NULL AND isolata_il IS NULL) OR
           (motivo IS NOT NULL AND typeof(isolata_il) = 'integer'));
DROP INDEX outbox_pendenti;
CREATE INDEX outbox_pendenti ON outbox(seq) WHERE inviata = 0 AND motivo IS NULL;
PRAGMA main.user_version = 6;
```

Prima di migrare, verifica il backup e **ferma il relay v5**: legge tutte le righe con `inviata = 0`, incluse quelle che la v6 considera isolate. Esegui lo script tramite la funzione sotto, non come una serie di alterazioni indipendenti. Dopo il commit usa il relay v6; il worker che conferma le pagine non cambia.

```go
package main

import (
	"context"
	"database/sql"
	_ "embed"
	"fmt"
)

//go:embed 006_quarantena.sql
var schemaQuarantena string

func migraQuarantena(ctx context.Context, db *sql.DB) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var v int
	if err := tx.QueryRowContext(ctx, "PRAGMA main.user_version").Scan(&v); err != nil {
		return err
	}
	switch v {
	case 6:
		return nil
	case 5:
		if _, err := tx.ExecContext(ctx, schemaQuarantena); err != nil {
			return err
		}
		return tx.Commit()
	default:
		return fmt.Errorf("atteso catalogo v5 o v6, trovata v%d", v)
	}
}
```

## Limiti da ricordare

- **Se SQLite rifiuta la marcatura**, il relay non annuncia un isolamento o una consegna. Apre una nuova lettura prima di decidere il passo successivo. Se una PUT era riuscita, il nuovo tentativo deve mantenere chiave e testo.
- **Un solo relay attivo.** La selezione non assegna la riga in esclusiva; le condizioni sull'UPDATE non trasformano questo esempio in una coda per più consumatori.
- **La quarantena richiede un responsabile.** Controlla il numero di isolate e l'età della più vecchia, non soltanto se esistono pendenti. La riga conserva la diagnosi attuale; non è uno storico dei tentativi.

## Collegamenti

- [[Programmazione/Go/Pagine/Pianificare i retry di una outbox SQLite in Go|Come riprogrammare un errore temporaneo invece di isolare la notifica]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Isolare e riesaminare una notifica SQLite|Relay v6, diagnosi e rimessa in coda mirata]]
- [[Programmazione/Go/Pagine/Outbox transazionale con Go e SQLite|Come vengono registrati insieme checkpoint e notifica]]

## Fonti

- [RFC 9110: significato generale di 409 Conflict](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.10).
- [SQLite: aggiungere colonne e vincoli con ALTER TABLE](https://www.sqlite.org/lang_altertable.html#alter_table_add_column).
- [AWS SQS: uso delle dead-letter queue e conseguenze sull'ordine](https://docs.aws.amazon.com/AWSSimpleQueueService/latest/SQSDeveloperGuide/sqs-dead-letter-queues.html). Qui l'isolamento è realizzato in SQLite, senza un broker.
