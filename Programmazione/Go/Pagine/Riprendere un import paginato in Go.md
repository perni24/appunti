---
date: 2026-12-01
title: "Riprendere un import paginato in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, paginazione, sqlite, transazioni, checkpoint]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Paginazione a cursore nei client Go|Paginazione a cursore nei client Go]]"
  - "[[Programmazione/Go/Pagine/Pool SQL e transazioni in Go|Pool SQL e transazioni in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Salvare pagina e checkpoint in SQLite|Go - Salvare pagina e checkpoint in SQLite]]"
---

# Riprendere un import paginato in Go

## Sintesi

Una CLI ha importato A e B. Mentre registra C, si interrompe. Al riavvio deve sapere se chiedere **di nuovo la pagina di C** o passare alla successiva. Il checkpoint è il token della **prossima pagina da leggere**, non dell'ultima scaricata. Perché sia affidabile, deve avanzare nello stesso commit SQL che salva i dati: la sola ricezione di una risposta HTTP non è un progresso durevole.

## Cosa si ritrova al riavvio

Supponi che la prima pagina contenga A e B e restituisca `p2`. La GET con `p2` restituisce C e `p3`. Nel database SQLite su file lo stato osservabile è questo:

| Interruzione | ID confermati | Checkpoint persistito | Prossima azione |
| --- | --- | --- | --- |
| Prima del primo commit di pagina | Nessuno | Token vuoto, non finito | Richiedi la prima pagina, senza token. |
| Dopo il commit della prima pagina | A, B | `p2`, non finito | Chiedi la pagina di C. |
| Dopo l'inserimento di C ma prima del commit | A, B | `p2`, non finito | Rileggi `p2`: nessuna scrittura parziale è confermata. |
| Dopo il commit di C ma prima del messaggio di successo | A, B, C | `p3`, non finito | Rileggi il database e parti da `p3`. |
| Dopo il commit dell'ultima pagina | Tutti | Token vuoto, **finito** | Non inviare più richieste per questo import. |

Il flag finale distingue due situazioni con lo stesso token vuoto. Una pagina **senza ID ma con un token successivo** fa avanzare il checkpoint; non è il segnale di fine.

## Esempio: riavviare la CLI

Il chiamante riapre lo stesso database su file, usa lo stesso identificatore di import e passa lo stesso client a tutti i tentativi del processo. Questa funzione si affianca al [[Programmazione/Go/Promemoria/Pagine/Go - Salvare pagina e checkpoint in SQLite|passo transazionale]]. Il contesto del chiamante copre l'intera esecuzione; un riavvio ha un nuovo contesto, ma **non** azzera il contatore di pagine già confermate.

```go
package main

import (
	"context"
	"database/sql"
	"net/http"
)

func importaCatalogo(ctx context.Context, db *sql.DB, client *http.Client, endpoint string) error {
	const job = "catalogo-pubblico/go/v1"
	for {
		finito, err := importaPasso(ctx, db, client, job, endpoint, 100)
		if err != nil {
			return err
		}
		if finito {
			return nil
		}
	}
}
```

## Limiti da conoscere

- **Commit con esito incerto:** non indovinare il prossimo token. Ferma il ciclo e rileggi lo stato persistito al riavvio. La GET può essere ripetuta; la chiave unica `(job, id)` evita doppioni nella raccolta di ID. Se importi anche campi modificabili, devi scegliere se e quando aggiornarli.
- **Identità della scansione:** un token riguarda una ricerca precisa. La ricetta rifiuta il riuso dello stesso job per una URL diversa. Distingui nel job anche tenant, versione e filtri non presenti nella URL; non inserirvi segreti. Se il token scade, segnala l'errore e pianifica esplicitamente una nuova scansione: una ripartenza implicita da zero può nascondere una perdita di dati.
- **Confine della garanzia:** il commit comprende queste tabelle nello stesso database, non il server remoto, un file CSV o un'email. Un cursore non garantisce uno snapshot immutabile della sorgente; l'atomicità locale non significa che l'intero import avvenga «esattamente una volta».

## Collegamenti

- [[Programmazione/Go/Pagine/Migrazioni dello schema SQLite in Go|Aggiornare il database prima di riprendere l'import]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Salvare pagina e checkpoint in SQLite|Schema, funzione di ripresa e verifica dello stato]]
- [[Programmazione/Go/Pagine/Paginazione a cursore nei client Go|Token opaco e criteri di arresto]]
- [[Programmazione/Go/Pagine/Pool SQL e transazioni in Go|Come lavorare su una sola transazione]]

## Fonti

- [Go: esecuzione delle transazioni e controllo del commit](https://go.dev/doc/database/execute-transactions).
- [SQLite: commit atomico e recupero dopo un'interruzione](https://www.sqlite.org/atomiccommit.html).
- [Google AIP-158: perché un token di pagina può scadere](https://google.aip.dev/158#expiring-page-tokens).
