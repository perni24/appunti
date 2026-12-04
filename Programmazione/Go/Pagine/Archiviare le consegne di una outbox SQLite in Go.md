---
date: 2026-12-03
title: "Archiviare le consegne di una outbox SQLite in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, sqlite, outbox, archiviazione]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Monitorare una outbox SQLite in Go|Monitorare una outbox SQLite in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Archiviare le notifiche consegnate a lotti|Go - Archiviare le notifiche consegnate a lotti]]"
---

# Archiviare le consegne di una outbox SQLite in Go

## Sintesi

Il monitor indica 40 consegne. Spostarne 10 nell'archivio deve lasciare **30 consegne nella tabella attiva, 10 nell'archivio e 40 nel monitor**. Non è avvenuto un nuovo invio: anche l'istante dell'ultima consegna deve restare uguale. La v9 separa quindi la tabella da cui lavora il relay dalla vista che descrive la storia del catalogo.

## Che cosa si può spostare

| Riga | Decisione |
|---|---|
| Inviata, con conferma locale **precedente** al limite scelto | Archiviabile. Si conservano chiave, testo, data di inserimento se nota e data di consegna. |
| Inviata esattamente al limite o dopo | Resta attiva: il confronto è `<`, non `<=`. |
| Inviata prima della v8, ma senza data di conferma | Resta attiva. Non usare `seq` o la data della migrazione per inventarne l'età. |
| Pronta, rinviata, bloccata dalla pausa, isolata o sospesa | Resta attiva, indipendentemente dall'età. Non è una consegna conclusa. |

Il limite è una data di conservazione decisa dal gestore. Ad esempio, con un limite al primo giugno a mezzanotte UTC, una conferma del 31 maggio entra nel lotto; una del primo giugno a mezzanotte no. Si considera la **conferma locale** della v8, non l'istante della PUT né quello dell'inserimento.

## Spostamento atomico e identità

Il lotto usa una sola `DELETE` sulla tabella attiva. Per ogni riga cancellata, un trigger ne salva il contenuto nell'archivio **nello stesso file SQLite e nella stessa transazione**. Se una delle copie fallisce, SQLite annulla l'intera istruzione, incluse le copie già eseguite. Non occorre ricordare quale riga fosse l'ultima prima di un arresto: si seleziona il prossimo lotto dalle righe ancora attive.

L'identità è `(esecuzione, pagina)`. Non imporre l'unicità di `seq` fra tabelle: è un `INTEGER PRIMARY KEY` senza `AUTOINCREMENT` e un nuovo inserimento può riusare un numero cancellato. La chiave logica archiviata, invece, non deve rientrare fra le notifiche attive.

File `009_archivio.sql`. La migrazione installa lo schema, ma **non archivia alcuna riga**.

```sql
CREATE TABLE outbox_archivio (
    esecuzione TEXT NOT NULL,
    pagina INTEGER NOT NULL,
    testo TEXT NOT NULL,
    accodata_il INTEGER,
    consegnata_il INTEGER NOT NULL,
    archiviata_il INTEGER NOT NULL,
    PRIMARY KEY (esecuzione, pagina)
) WITHOUT ROWID;

CREATE INDEX outbox_da_archiviare ON outbox(consegnata_il, seq)
WHERE inviata = 1 AND consegnata_il IS NOT NULL;

CREATE TRIGGER outbox_conserva_dopo_delete AFTER DELETE ON outbox
BEGIN
    SELECT CASE WHEN OLD.inviata <> 1 OR OLD.consegnata_il IS NULL
        THEN RAISE(ABORT, 'consegna assente o senza data') END;
    INSERT INTO outbox_archivio
        (esecuzione, pagina, testo, accodata_il, consegnata_il, archiviata_il)
    VALUES (OLD.esecuzione, OLD.pagina, OLD.testo, OLD.accodata_il,
            OLD.consegnata_il, unixepoch());
END;

CREATE TRIGGER outbox_non_riaccodare BEFORE INSERT ON outbox
WHEN EXISTS (SELECT 1 FROM outbox_archivio
             WHERE esecuzione = NEW.esecuzione AND pagina = NEW.pagina)
BEGIN
    SELECT RAISE(ABORT, 'identita gia archiviata');
END;

CREATE TRIGGER outbox_identita_immutabile BEFORE UPDATE OF esecuzione, pagina ON outbox
WHEN NEW.esecuzione <> OLD.esecuzione OR NEW.pagina <> OLD.pagina
BEGIN
    SELECT RAISE(ABORT, 'identita outbox immutabile');
END;

CREATE VIEW outbox_per_monitoraggio AS
SELECT seq, inviata, motivo, fallimenti, riprova_il, accodata_il, consegnata_il
FROM outbox
UNION ALL
SELECT NULL, 1, NULL, 0, 0, accodata_il, consegnata_il
FROM outbox_archivio;

PRAGMA main.user_version = 9;
```

Il trigger protegge la **natura** della riga; è la selezione del lotto a imporre età e dimensione. Una `DELETE` manuale su tutte le consegne datate le archivierebbe anche se recenti. L'archivio è di sola consultazione per il codice applicativo: niente modifiche dirette, cancellazioni o `INSERT OR REPLACE`. Rimuovere una chiave dall'archivio toglierebbe sia il ricordo della consegna sia il controllo sul suo riutilizzo.

## Attivare sul catalogo v8

Verifica il [[Programmazione/Go/Pagine/Backup e ripristino di SQLite in Go|backup su una copia]], sospendi gli scrittori per la migrazione e aggiorna la lettura del monitor **prima del primo lotto**. La selezione del relay non cambia; non farla passare attraverso la vista storica.

```go
package main

import (
	"context"
	"database/sql"
	_ "embed"
	"fmt"
)

//go:embed 009_archivio.sql
var schemaArchivio string

func migraArchivio(ctx context.Context, db *sql.DB) error {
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
	case 9:
		return nil
	case 8:
		if _, err := tx.ExecContext(ctx, schemaArchivio); err != nil {
			return err
		}
		return tx.Commit()
	default:
		return fmt.Errorf("atteso catalogo v8 o v9, trovata v%d", v)
	}
}
```

## Limiti

Questa è separazione operativa, non cancellazione dei dati: il testo resta nello stesso database e nei suoi backup. Non aspettarti un file più piccolo, né un monitor automaticamente più veloce: per contare lo storico la vista legge anche l'archivio. Un'esportazione su un altro supporto o la rimozione definitiva richiedono un'altra politica. L'archivio locale non sostituisce la deduplicazione della casella remota.

## Collegamenti

- [[Programmazione/Go/Pagine/Riconciliare una outbox SQLite dopo un ripristino in Go|Verificare anche le consegne archiviate quando il mittente viene ripristinato]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Archiviare le notifiche consegnate a lotti|Anteprima, lotto e verifica del totale]]
- [[Programmazione/Go/Pagine/Monitorare una outbox SQLite in Go|Interpretare arretrato e ultima consegna]]

## Fonti

- [SQLite: trigger per riga e RAISE](https://www.sqlite.org/lang_createtrigger.html).
- [SQLite: assegnazione e possibile riuso del ROWID](https://www.sqlite.org/autoinc.html).
- [SQLite: pagine libere e dimensione del file](https://www.sqlite.org/lang_vacuum.html).
