---
date: 2026-12-01
title: "Migrazioni dello schema SQLite in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, sqlite, migrazioni, transazioni]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Pool SQL e transazioni in Go|Pool SQL e transazioni in Go]]"
  - "[[Programmazione/Go/Pagine/Riprendere un import paginato in Go|Riprendere un import paginato in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Migrare un catalogo SQLite dalla v1 alla v2|Go - Migrare un catalogo SQLite dalla v1 alla v2]]"
---

# Migrazioni dello schema SQLite in Go

## Sintesi

Il catalogo contiene già A e B e deve ripartire dal token `p2`. La nuova CLI vuole elencare prima gli import incompleti con priorità maggiore. Non serve ricreare il database: una **migrazione** porta il file esistente da uno schema noto a quello successivo. Rieseguire un `CREATE TABLE IF NOT EXISTS` con la nuova definizione non aggiorna una tabella già presente.

Nel nostro esempio la v2 aggiunge `import_stato.priorita`, con default zero, e un indice per i job non finiti. **Colonna, indice e numero di versione devono essere confermati nello stesso commit.** Il numero di versione descrive lo schema dell'intero file; il checkpoint descrive invece dove riprendere un singolo import.

## Quale versione ho davvero?

`PRAGMA user_version` è un intero riservato all'applicazione. SQLite non indovina la versione confrontando le tabelle. In particolare, lo [[Programmazione/Go/Promemoria/Pagine/Go - Salvare pagina e checkpoint in SQLite|schema del checkpoint]] non scrive questo valore: può restituire `0` **anche quando il file contiene dati**.

| Valore letto | Decisione della CLI |
| --- | --- |
| `0` | Fermarsi. Se il file proviene dall'esempio precedente, verificarne prima la struttura e registrare la v1 una sola volta. Un file vuoto o estraneo non va marcato come v1. |
| `1` | Applicare la migrazione v1 → v2 in una transazione. |
| `2` | Lo schema è già quello atteso: non rieseguire il DDL. Non è un controllo d'integrità contro modifiche manuali. |
| Altra versione | Fermarsi senza scrivere. Un binario vecchio non deve abbassare il numero di un file più recente. |

## Un checkpoint prima e dopo

| Momento | Schema | Stato del job | ID acquisiti |
| --- | --- | --- | --- |
| Prima dell'aggiornamento | v1, senza priorità | `token=p2`, `pagine=1`, `finito=0` | A, B |
| Dopo il commit della migrazione | v2, priorità 0 | `token=p2`, `pagine=1`, `finito=0` | A, B |
| Dopo la ripresa, se `p2` contiene C ed è l'ultima pagina | v2, priorità 0 | token vuoto, `pagine=2`, `finito=1` | A, B, C |

La priorità zero vale anche per i nuovi job creati dall'importatore: l'`INSERT` precedente nomina le colonne che scrive e lascia il nuovo campo al suo default. L'indice rende disponibile un accesso per priorità; non decide quale job eseguire senza una query con `ORDER BY`.

## Esempio: prima lo schema, poi la rete

Con `migraCatalogo` del [[Programmazione/Go/Promemoria/Pagine/Go - Migrare un catalogo SQLite dalla v1 alla v2|promemoria]] e `importaCatalogo` della [[Programmazione/Go/Pagine/Riprendere un import paginato in Go|nota sulla ripresa]], l'ordine di avvio è esplicito:

```go
package main

import (
	"context"
	"database/sql"
	"fmt"
	"net/http"
)

func avviaImport(ctx context.Context, db *sql.DB, client *http.Client, endpoint string) error {
	if err := migraCatalogo(ctx, db); err != nil {
		return fmt.Errorf("aggiornamento schema: %w", err)
	}
	return importaCatalogo(ctx, db, client, endpoint)
}
```

Se la creazione dell'indice fallisce dopo l'aggiunta della colonna, il rollback lascia lo schema alla v1, con gli stessi dati. La CLI restituisce l'errore **prima della prima GET**. Una volta corretto il problema, si riparte dalla versione realmente persistita.

## Limiti ed errori comuni

- **Rollback non significa downgrade.** Prima del commit si può annullare la transazione; dopo un commit riuscito, abbassare `user_version` non toglie colonna e indice. Serve una migrazione inversa progettata e verificata, oppure un ripristino che tenga conto delle scritture successive al backup.
- **Non usare `schema_version` al posto di `user_version`.** Il primo è gestito da SQLite per le proprie operazioni sullo schema. Nessuno dei due sostituisce un backup o identifica da solo il database corretto.
- **Esegui una migrazione alla volta.** L'esempio presuppone un'unica CLI incaricata dell'aggiornamento e nessun import attivo. Un blocco del database non è un invito a ignorare l'errore o a incrementare manualmente la versione.

## Collegamenti

- [[Programmazione/Go/Pagine/Backup e ripristino di SQLite in Go|Provare il recupero del catalogo prima della migrazione]]

- [[Programmazione/Go/Promemoria/Pagine/Go - Migrare un catalogo SQLite dalla v1 alla v2|Ispezione iniziale, script e funzione di migrazione]]
- [[Programmazione/Go/Pagine/Riprendere un import paginato in Go|Ripresa dal checkpoint dopo il cambio di schema]]

## Fonti

- [SQLite: PRAGMA user_version](https://www.sqlite.org/pragma.html#pragma_user_version) e [ALTER TABLE ADD COLUMN](https://www.sqlite.org/lang_altertable.html#addcolumn).
- [Go: eseguire e concludere una transazione](https://go.dev/doc/database/execute-transactions).
