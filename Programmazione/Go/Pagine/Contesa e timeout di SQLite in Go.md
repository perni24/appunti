---
date: 2026-12-02
title: "Contesa e timeout di SQLite in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, sqlite, transazioni, retry, context]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Pool SQL e transazioni in Go|Pool SQL e transazioni in Go]]"
  - "[[Programmazione/Go/Pagine/Retry con backoff e cancellazione in Go|Retry con backoff e cancellazione in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Riprovare una transazione SQLite occupata|Go - Riprovare una transazione SQLite occupata]]"
---

# Contesa e timeout di SQLite in Go

## Sintesi

Due CLI cercano di aggiornare la priorità dello stesso job. SQLite permette **un solo scrittore alla volta per database**, anche in modalità WAL. Se il secondo non ottiene il lock può ricevere `SQLITE_BUSY`. È diverso da una richiesta Go scaduta mentre aspettava una connessione libera: in quel caso SQLite potrebbe non aver ricevuto nemmeno una query.

## Capire dove si aspetta

| Dove | Segnale da controllare | Come comportarsi |
|---|---|---|
| Pool di `database/sql` | `BeginTx` attende una connessione; se scade il contesto può restituire `context.DeadlineExceeded`. `DB.Stats().WaitCount` misura le attese del pool nel loro insieme. | Controlla se connessioni, righe o transazioni restano aperte troppo a lungo. Aumentare il timeout di SQLite non libera il pool. |
| Lock del database | Il driver restituisce un errore il cui codice primario è `SQLITE_BUSY`. | Se il contesto è ancora valido, valuta un altro tentativo **prima del commit**, dopo aver chiuso il precedente. |
| Snapshot di lettura WAL ormai superato | `SQLITE_BUSY_SNAPSHOT`: dopo una lettura, un'altra connessione ha confermato una scrittura e la prima prova a scrivere sulla vecchia vista. | Attendere dentro la stessa transazione non aggiorna la vista. Fai rollback, apri una nuova transazione e rileggi i dati. |
| Budget del chiamante | `ctx.Err()` vale `context.Canceled` o `context.DeadlineExceeded`. | Smetti di avviare tentativi. Usa lo stesso contesto per operazioni e pause; non rinnovare la scadenza a ogni giro. |

`busy_timeout` è l'attesa del gestore dei lock **su una connessione SQLite**, non una scadenza complessiva. SQLite può restituire `BUSY` anche senza aspettare tutto l'intervallo. Con `modernc.org/sqlite` il parametro DSN `_pragma=busy_timeout(25)` imposta 25 millisecondi su ogni connessione aperta dal pool. Eseguire il `PRAGMA` una sola volta su `*sql.DB` non ottiene lo stesso risultato. Né questo parametro né `context` sono una garanzia sull'istante esatto del ritorno di una chiamata al driver.

## Esempio: alzare la priorità una volta

Nel [[Programmazione/Go/Pagine/Migrazioni dello schema SQLite in Go|catalogo v2]] la priorità è nel database. Affianca questa funzione al [[Programmazione/Go/Promemoria/Pagine/Go - Riprovare una transazione SQLite occupata|promemoria sul retry SQL]] e al suo helper di backoff. Il chiamante passa un contesto con scadenza. La callback usa soltanto `tx`: niente notifiche o chiamate HTTP che un rollback non potrebbe annullare.

```go
package main

import (
	"context"
	"database/sql"
	"time"
)

func alzaPriorita(ctx context.Context, db *sql.DB, job string) error {
	p := Politica{Tentativi: 3, Iniziale: 10 * time.Millisecond, Tetto: 30 * time.Millisecond}
	return conRetrySQLite(ctx, db, p, func(ctx context.Context, tx *sql.Tx) error {
		res, err := tx.ExecContext(ctx,
			"UPDATE import_stato SET priorita = priorita + 1 WHERE job = ?", job)
		if err != nil {
			return err
		}
		n, err := res.RowsAffected()
		if err == nil && n == 0 {
			return sql.ErrNoRows
		}
		return err
	})
}
```

L'incremento **non è idempotente**: ripeterlo dopo un successo aumenterebbe la priorità due volte. Qui il nuovo tentativo è ammesso solo se la transazione non è iniziata o se le sue scritture sono state annullate. Se il job non esiste, la callback restituisce `sql.ErrNoRows`: il tempo di attesa non cambia l'esito.

Se basta un incremento, l'`UPDATE` calcola il valore senza una `SELECT` preliminare. Se invece la decisione dipende da più letture, rifalle tutte nella nuova transazione: se A legge priorità 4, B la porta a 9 e conferma, A non deve riusare il 4. In WAL può ottenere `BUSY_SNAPSHOT`; ricominciando legge 9 e l'incremento dà 10.

## Quando non riprovare

- **Commit già richiesto:** la ricetta non ripete mai la callback su un errore di `tx.Commit()`. Una `*sql.Tx` terminata non si riusa. Se serve decidere se rilanciare l'operazione, verifica l'esito con un identificatore durevole; leggere solo il valore corrente non identifica il tuo incremento tra quelli di altri scrittori.
- **Altro codice SQLite:** `SQLITE_LOCKED` non è `SQLITE_BUSY`; può indicare un conflitto sulla stessa connessione o in cache condivisa. Un vincolo violato (`SQLITE_CONSTRAINT`) è un altro caso ancora. Non cercare la parola «locked» nel messaggio.
- **Contesa frequente:** registra fase, codice esteso e numero di tentativi. Tieni brevi le transazioni di scrittura; non fare I/O di rete mentre detieni il lock. Più connessioni non creano più scrittori.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Riprovare una transazione SQLite occupata|Classificare gli errori e aprire una nuova transazione]]
- [[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|Propagare il budget del chiamante]]
- [[Programmazione/Go/Pagine/Riprendere un import paginato in Go|Rileggere lo stato persistito del catalogo]]

## Fonti

- [SQLite: codici primari ed estesi](https://www.sqlite.org/rescode.html) e [isolamento in WAL](https://www.sqlite.org/isolation.html).
- [SQLite: busy handler e casi in cui non viene invocato](https://www.sqlite.org/c3ref/busy_handler.html).
- [Go: gestione del pool](https://go.dev/doc/database/manage-connections) e [contratto di Tx](https://pkg.go.dev/database/sql#Tx).
