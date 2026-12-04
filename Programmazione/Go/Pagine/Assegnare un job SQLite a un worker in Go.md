---
date: 2026-12-02
title: "Assegnare un job SQLite a un worker in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, sqlite, concorrenza, transazioni]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Migrazioni dello schema SQLite in Go|Migrazioni dello schema SQLite in Go]]"
  - "[[Programmazione/Go/Pagine/Riprendere un import paginato in Go|Riprendere un import paginato in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Prendere e confermare un job SQLite|Go - Prendere e confermare un job SQLite]]"
---

# Assegnare un job SQLite a un worker in Go

## Sintesi

Se due worker eseguono `SELECT ... LIMIT 1` sulla coda, possono leggere entrambi `alfa` prima che qualcuno registri la presa. L'ordine di priorità dice **chi viene prima**, non **chi ha ottenuto il lavoro**. La soluzione è scegliere il candidato e marcarlo come assegnato in un'unica istruzione di scrittura. Il worker inizia l'import solo dopo il commit.

## Tre stati, due token diversi

| Stato del job | `finito` | `presa` | Può essere prelevato? |
|---|---:|---|---|
| Libero | 0 | `NULL` | Sì |
| Assegnato | 0 | ID dell'assegnazione | No; nella vista dei job *incompleti* compare ancora |
| Completato | 1 | `NULL` | No |

`presa` identifica **un tentativo**, non il processo: lo stesso worker usa un nuovo ID per ogni nuova presa. La colonna storica `token`, invece, è il cursore della **prossima pagina HTTP**. Può cambiare molte volte mentre `presa` resta identica.

## Estensione del catalogo v2

Prima di aggiornare un catalogo esistente, ferma tutti gli scrittori e [[Programmazione/Go/Pagine/Backup e ripristino di SQLite in Go|verifica il backup]]. Non modificare la migrazione v2 già distribuita. File `003_presa.sql`: le righe esistenti ricevono `NULL` senza perdere priorità, ID importati o checkpoint. L'indice univoco impedisce di assegnare lo stesso ID di presa a due job attivi.

```sql
ALTER TABLE import_stato ADD COLUMN presa TEXT
    CHECK (presa IS NULL OR (length(presa) > 0 AND finito = 0));
CREATE UNIQUE INDEX import_presa_attiva ON import_stato(presa)
    WHERE presa IS NOT NULL;
PRAGMA main.user_version = 3;
```

File `migrazione_presa.go`, con il driver del percorso (`modernc.org/sqlite@v1.63.0`). Questa funzione accetta la v2 e non modifica una v3. Non avviare i vecchi importatori sulla v3: le loro scritture non verificano il proprietario. Anche il vecchio avvio della CLI, che accetta al massimo la v2, va sostituito.

```go
package main

import (
	"context"
	"database/sql"
	_ "embed"
	"fmt"
)

//go:embed 003_presa.sql
var schemaPresa string

func migraPrese(ctx context.Context, db *sql.DB) error {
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
	case 3:
		return nil
	case 2:
		if _, err := tx.ExecContext(ctx, schemaPresa); err != nil {
			return err
		}
		return tx.Commit()
	default:
		return fmt.Errorf("atteso catalogo v2 o v3, trovata v%d", v)
	}
}
```

## Due worker sullo stesso file

Supponi che `alfa` e `beta` siano liberi a priorità 8. Il primo `UPDATE` sceglie `alfa` (a pari priorità decide il nome), imposta `presa=A` e restituisce il checkpoint con `RETURNING`. SQLite ammette un solo scrittore alla volta. Se il primo conferma, il secondo potrà prendere `beta`; se il primo annulla, `alfa` torna disponibile. Se il secondo riceve `SQLITE_BUSY`, non ha dimostrato che la coda sia vuota.

La riga prodotta da `RETURNING` **non è una ricevuta di commit**. Il [[Programmazione/Go/Promemoria/Pagine/Go - Prendere e confermare un job SQLite|lettore Go]] consegna l'incarico solo dopo `tx.Commit()`. La GET avviene fuori dalla transazione. Una seconda transazione breve controlla presa e vecchio checkpoint, registra gli ID e, sull'ultima pagina, chiude il job. Se l'inserimento fallisce, anche l'avanzamento del checkpoint viene annullato.

## Cosa succede dopo un guasto

- **Prima del commit della presa:** nessun altro worker può vedere un'assegnazione non confermata.
- **Dopo il commit, prima di finire:** il job resta assegnato anche se il processo muore. Qui non c'è una scadenza automatica. Prima di un recupero manuale verifica che il precedente worker sia fermo e conserva il checkpoint; non azzerare tutte le prese all'avvio.
- **Esito del commit incerto:** non eseguire il lavoro né prelevare un secondo job alla cieca. Conserva l'ID del tentativo e rileggi lo stato persistito. Una presa attiva identifica il job; l'assenza dell'ID non è uno storico degli effetti esterni.
- **Effetti esterni:** l'esclusione vale per scrittori che rispettano il protocollo, non è autenticazione né una promessa di esecuzione «esattamente una volta». Un rollback SQLite non annulla una chiamata remota già riuscita.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Prendere e confermare un job SQLite|SQL e Go per presa e conferma]]
- [[Programmazione/Go/Pagine/Recuperare job SQLite con una scadenza in Go|Estensione v4: recuperare il job di un worker fermo]]
- [[Programmazione/Go/Pagine/Contesa e timeout di SQLite in Go|Distinguere BUSY da una coda vuota]]
- [[Programmazione/Go/Pagine/Paginare una coda SQLite in Go|Consultare i job senza assegnarli]]

## Fonti

- [SQLite: transazioni e singolo scrittore](https://www.sqlite.org/lang_transaction.html).
- [SQLite: RETURNING, disponibile dalla 3.35.0, e momento del commit](https://www.sqlite.org/lang_returning.html).
- [SQLite: aggiungere una colonna e i relativi vincoli](https://www.sqlite.org/lang_altertable.html#alter_table_add_column).
