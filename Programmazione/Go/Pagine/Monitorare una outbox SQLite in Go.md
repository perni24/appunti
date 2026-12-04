---
date: 2026-12-03
title: "Monitorare una outbox SQLite in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, sqlite, outbox, monitoraggio]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Pianificare i retry di una outbox SQLite in Go|Pianificare i retry di una outbox SQLite in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Diagnosticare una outbox SQLite|Go - Diagnosticare una outbox SQLite]]"
---

# Monitorare una outbox SQLite in Go

## Sintesi

«Nessuna consegna da cinque minuti» può essere normale: forse non è arrivato lavoro o la casella ha chiesto una pausa. La prima domanda non è *quando abbiamo inviato l'ultima notifica?*, ma **c'era una notifica che il relay poteva consegnare?** Per rispondere, conta separatamente le righe pronte, quelle in attesa di retry e quelle che richiedono un intervento.

## Leggere due campioni

| Osservazione | Interpretazione | Primo controllo |
|---|---|---|
| Zero pronte, zero altre righe non consegnate | Coda scarica, anche se l'ultima consegna risale a ieri | Nessun allarme per arretrato. Per sapere se il processo è vivo serve un altro segnale. |
| Zero pronte; 8 notifiche avrebbero superato la loro scadenza, ma la pausa della casella termina alle 12:05 | Attesa prevista | Ricampiona alle 12:05: a parità di dati l'uguaglianza con la scadenza rende le righe pronte. |
| Alle 12:00 e alle 12:02 ci sono 8 pronte, la prima è ancora la stessa e il numero di consegnate non cambia | Sospetto mancato avanzamento, non prova di un crash | Verifica l'ultimo ciclo del relay, la durata della PUT, gli errori HTTP e quelli nella marcatura SQLite. |
| Otto pronte in entrambi i campioni, ma le consegnate passano da 40 a 48 | Il relay avanza: nuovi arrivi possono mantenere costante l'arretrato | Controlla se l'età delle pronte cresce prima di concludere che la capacità è insufficiente. |
| Restano solo isolate o sospese | Non c'è lavoro automatico, ma la coda non è scarica | Esamina conflitti e budget esauriti; non azzerarli per far rientrare l'allarme. |

Confronta letture riuscite sullo **stesso catalogo**, senza ripristino o pulizia tra campioni. Il numero di righe consegnate è un conteggio delle righe conservate, non un contatore storico: una cancellazione lo può ridurre. Due minuti sono un esempio: scegli una finestra superiore ai normali tempi di polling e di richiesta. Due foto uguali chiedono una verifica, non provano che tra loro non sia successo nulla.

## Da quando aspetta una notifica?

Nella v7 né `seq` (ordine), né `riprova_il` (prossimo tentativo), né `isolata_il` (inizio della quarantena) dicono quando la notifica è entrata nell'outbox. La v8 aggiunge due orari Unix in secondi. Il primo è registrato all'inserimento; il secondo quando il mittente marca la riga come inviata. Non è l'ora di ricezione sul server remoto. Entrambe le scritture seguono il commit o il rollback dell'operazione originale.

File `008_monitoraggio.sql`, nel **catalogo del mittente**:

```sql
ALTER TABLE outbox ADD COLUMN accodata_il INTEGER
    CHECK (accodata_il IS NULL OR typeof(accodata_il) = 'integer');
ALTER TABLE outbox ADD COLUMN consegnata_il INTEGER
    CHECK (consegnata_il IS NULL OR (inviata = 1 AND typeof(consegnata_il) = 'integer'));

CREATE TRIGGER outbox_ora_inserimento AFTER INSERT ON outbox
BEGIN
    UPDATE outbox SET accodata_il = unixepoch() WHERE seq = NEW.seq;
END;

CREATE TRIGGER outbox_ora_consegna AFTER UPDATE OF inviata ON outbox
WHEN OLD.inviata = 0 AND NEW.inviata = 1
BEGIN
    UPDATE outbox SET consegnata_il = unixepoch() WHERE seq = NEW.seq;
END;
PRAGMA main.user_version = 8;
```

Non retrodatare le vecchie righe usando il giorno della migrazione. Se una vecchia pendente viene consegnata domani, conoscerai l'ora della conferma ma non il tempo totale in coda. Se alcune pronte non hanno `accodata_il`, l'età massima tra quelle datate è soltanto un **limite inferiore** per l'intero gruppo. Il tempo passato in retry o in pausa fa parte dell'età dalla creazione, non del tempo passato *pronta*. Usa lo stesso orologio civile del catalogo per il campione; un'età negativa segnala un problema di orologio.

Verifica il backup, sospendi gli scrittori per la migrazione e applica il DDL in un'unica transazione. A schema v8 già installato non rieseguire la migrazione v7: il relay continua a usare le stesse query di selezione e retry.

```go
package main

import (
	"context"
	"database/sql"
	_ "embed"
	"fmt"
)

//go:embed 008_monitoraggio.sql
var schemaMonitoraggio string

func migraMonitoraggio(ctx context.Context, db *sql.DB) error {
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
	case 8:
		return nil
	case 7:
		if _, err := tx.ExecContext(ctx, schemaMonitoraggio); err != nil {
			return err
		}
		return tx.Commit()
	default:
		return fmt.Errorf("atteso catalogo v7 o v8, trovata v%d", v)
	}
}
```

## Salute del relay e salute della coda

Il database descrive il lavoro, non la vita del processo. Per distinguere un relay fermo da uno vivo ma inattivo, esponi separatamente l'istante dell'ultimo ciclo completato, aggiornato anche su «nessuna pronta», e conta gli errori del ciclo. Controlla la freschezza del segnale da un osservatore esterno: una metrica assente non significa zero errori. Un heartbeat fresco non prova che le consegne riescano.

Per le metriche basta un'etichetta con pochi stati fissi. Non usare testo, chiave della notifica o ID di esecuzione come etichette: aumentano le serie e possono esporre dati. La query diagnostica aggrega anche le consegne storiche: su un catalogo grande misurane il costo prima di eseguirla a ogni ciclo di lavoro.

## Collegamenti

- [[Programmazione/Go/Pagine/Archiviare le consegne di una outbox SQLite in Go|Variante v9: conservare conteggio e ultima consegna dopo l'archiviazione]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Diagnosticare una outbox SQLite|Query di sola lettura e confronto di due campioni in Go]]
- [[Programmazione/Go/Pagine/Pianificare i retry di una outbox SQLite in Go|Quando una notifica è davvero selezionabile]]

## Fonti

- [SQLite: trigger per riga e UPDATE OF](https://sqlite.org/lang_createtrigger.html).
- [Prometheus: strumentare flussi offline, heartbeat e cardinalità delle etichette](https://prometheus.io/docs/practices/instrumentation/).
