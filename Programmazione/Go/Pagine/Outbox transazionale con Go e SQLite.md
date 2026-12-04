---
date: 2026-12-02
title: "Outbox transazionale con Go e SQLite"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, sqlite, transazioni, outbox]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Notifiche idempotenti per job ripetuti in Go|Notifiche idempotenti per job ripetuti in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Inviare le notifiche pendenti con SQLite|Go - Inviare le notifiche pendenti con SQLite]]"
  - "[[Programmazione/PostgreSQL/Pagine/Pattern outbox|Pattern outbox in PostgreSQL]]"
---

# Outbox transazionale con Go e SQLite

## Sintesi

Se l'importatore salva la pagina e **poi** invia una notifica, può fermarsi tra le due operazioni: il worker successivo vede il checkpoint già avanzato e salta l'invio. Invertire l'ordine non basta: la casella può ricevere la notifica di una pagina che viene poi annullata. Con una **outbox** il worker salva nel proprio database sia la pagina sia **la richiesta di invio**. Un processo separato, il *relay*, legge le richieste confermate e contatta la casella.

Questo cambia il significato di «finito»: l'import è completo nel catalogo, ma possono esserci notifiche ancora in attesa. È una buona scelta se l'import deve proseguire anche quando il destinatario è temporaneamente indisponibile.

## Seguire una pagina attraverso un arresto

Supponi che `run-42` abbia già confermato una pagina. Per la seconda, l'identità della notifica è `run-42/1`: il numero nell'URL parte da zero.

| Interruzione | Cosa resta nel catalogo | Cosa fare al riavvio |
|---|---|---|
| Prima del commit del worker | Il contatore resta 1; nessuna notifica per la seconda pagina | Riprendere dall'ultimo checkpoint |
| Dopo il commit, prima della PUT | Contatore 2 e notifica pendente con il testo originale | Il relay invia la notifica; il worker non reimporta la pagina |
| Dopo che la casella ha scritto, prima della conferma del relay | Contatore 2; notifica ancora pendente | Ripetere **stessa chiave e stessi byte**: la casella riconosce il duplicato |
| Dopo la conferma del relay | Contatore 2; notifica marcata come inviata | Il relay passa alla riga successiva |

Il commit locale è atomico. La consegna HTTP non lo è: la richiesta può partire più di una volta. È la [[Programmazione/Go/Pagine/Notifiche idempotenti per job ripetuti in Go|casella idempotente]], non l'outbox da sola, a impedire una seconda notifica visibile.

## Registrare l'intenzione di invio

Questa variante del catalogo v4 genera **una notifica per pagina confermata**, destinata a una sola casella. Presuppone che `job` sia un ID persistente di esecuzione, nel formato accettato dalla casella, mai riusato per un nuovo import. Se è un nome ricorrente, introduci prima un ID di esecuzione distinto. L'ID del lease cambia al subentro e non va usato.

File `005_outbox.sql`, nel database **del mittente**:

```sql
CREATE TABLE outbox (
    seq INTEGER PRIMARY KEY,
    esecuzione TEXT NOT NULL CHECK (length(esecuzione) BETWEEN 1 AND 80
        AND esecuzione NOT GLOB '*[^a-z0-9-]*'),
    pagina INTEGER NOT NULL CHECK (pagina >= 0),
    testo TEXT NOT NULL,
    inviata INTEGER NOT NULL DEFAULT 0 CHECK (inviata IN (0, 1)),
    UNIQUE (esecuzione, pagina)
);
CREATE INDEX outbox_pendenti ON outbox(seq) WHERE inviata = 0;

CREATE TRIGGER accoda_pagina AFTER UPDATE OF pagine ON import_stato
WHEN NEW.pagine = OLD.pagine + 1
BEGIN
    INSERT INTO outbox(esecuzione, pagina, testo)
    VALUES (NEW.job, OLD.pagine, printf('Pagina %d acquisita', NEW.pagine));
END;

PRAGMA main.user_version = 5;
```

Il trigger scatta sull'avanzamento eseguito da `confermaPagina`, **non** sulla presa o sul rinnovo. Un lease scaduto non aggiorna alcuna riga e non genera notifiche. Se dopo il trigger fallisce l'inserimento degli ID importati, il rollback della stessa transazione annulla anche notifica e checkpoint. Il testo viene salvato adesso: il relay non lo ricostruisce da una pagina che nel frattempo può cambiare.

Qui un trigger evita di duplicare il worker v4. Se il messaggio richiede dati applicativi che il trigger non conosce, esegui invece l'inserimento in Go con lo **stesso** `*sql.Tx` prima del commit: chiamare `db.ExecContext` dopo `confermaPagina` ricrea il problema iniziale.

## Attivare la variante su un catalogo v4

Ferma i vecchi worker e riconcilia gli eventuali invii diretti in corso. Verifica il backup e l'identità dei job; lo script non può sapere se un nome è stato riutilizzato. La migrazione non genera notifiche retroattive per pagine già confermate. Dopo il passaggio, il worker **non deve più eseguire la PUT**: resta responsabile soltanto della conferma locale.

```go
package main

import (
	"context"
	"database/sql"
	_ "embed"
	"fmt"
)

//go:embed 005_outbox.sql
var schemaOutbox string

func migraOutbox(ctx context.Context, db *sql.DB) error {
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
	case 5:
		return nil
	case 4:
		if _, err := tx.ExecContext(ctx, schemaOutbox); err != nil {
			return err
		}
		return tx.Commit()
	default:
		return fmt.Errorf("atteso catalogo v4 o v5, trovata v%d", v)
	}
}
```

## Collegamenti

- [[Programmazione/Go/Pagine/Quarantena delle notifiche in una outbox SQLite in Go|Quando una notifica difettosa blocca le successive]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Inviare le notifiche pendenti con SQLite|Prelevare una notifica, inviarla e confermare la consegna]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Rinnovare e recuperare un job SQLite|UPDATE v4 che controlla lease e checkpoint]]
- [[Programmazione/PostgreSQL/Pagine/Pattern outbox|Variante PostgreSQL: stesso confine transazionale, strumenti diversi]]

## Fonti

- [SQLite: trigger per riga, UPDATE OF, OLD e NEW](https://www.sqlite.org/lang_createtrigger.html).
- [Go: usare sql.Tx per tutte le operazioni di una transazione](https://go.dev/doc/database/execute-transactions).
- [AWS: transactional outbox, due scritture e duplicati alla consegna](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html).
