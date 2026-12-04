---
date: 2026-12-02
title: "Pianificare i retry di una outbox SQLite in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, sqlite, outbox, retry]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Quarantena delle notifiche in una outbox SQLite in Go|Quarantena delle notifiche in una outbox SQLite in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Rinviare una notifica senza bloccare la coda|Go - Rinviare una notifica senza bloccare la coda]]"
  - "[[Programmazione/Go/Pagine/Retry-After nei client HTTP in Go|Retry-After nei client HTTP in Go]]"
---

# Pianificare i retry di una outbox SQLite in Go

## Sintesi

La PUT della notifica A va in timeout. Se il relay aspetta dentro la funzione di invio, blocca anche B. Se invece termina e riprende dalla prima riga, può ritentare A immediatamente. La variante v7 registra nel **database del mittente** quando A torna selezionabile e restituisce il controllo al relay. Non crea un timer o una goroutine per ogni notifica.

| Quando | Cosa succede |
|---|---|
| 12:00:00 | Il tentativo di A va in timeout. Il relay salva un fallimento e una scadenza alle 12:00:02. |
| 12:00:01 | Anche dopo un riavvio A non è pronta; B invece viene consegnata. |
| 12:00:02 | A torna selezionabile. Se il primo deposito era riuscito ma la risposta era andata persa, la casella riconosce stessa chiave e stessi byte. |

Esempio diverso: alle 12:00:00 A riceve `429` con `Retry-After: 30`. In questa applicazione c'è **una sola casella**, e per prudenza il relay non invia *nemmeno B* prima delle 12:00:30. Non è HTTP a stabilire che il limite sia globale: è la scelta del mittente quando non conosce una quota più specifica.

## Politica dei tentativi

| Esito del deposito | Decisione |
|---|---|
| Timeout del singolo tentativo con relay ancora attivo, `502` o `504` senza indicazioni del server | Rinvia solo la riga. L'attesa locale cresce: 2, 4, poi 8 secondi. |
| `429` o `503` | Rinvia la riga e metti in pausa la casella. Senza header vale l'attesa locale; con un unico `Retry-After` valido vale il maggiore tra attesa locale e server. |
| Terzo fallimento temporaneo registrato | Sospendi i retry automatici **di quella riga**. Conserva la prima scadenza ammessa per un eventuale intervento. Non è prova di un messaggio difettoso. |
| Testo invalido o conflitto della chiave | Quarantena come in v6; non consuma il budget per errori temporanei. |
| Arresto del relay, errore SQL, credenziali errate, altro errore non classificato | Restituisci errore al gestore. Non consumare il budget e non rilanciare in un ciclo stretto. |

Il contatore misura **fallimenti temporanei salvati**, non pacchetti inviati: se il processo cade tra PUT e scrittura locale, un tentativo può non risultare. Per questo la [[Programmazione/Go/Pagine/Notifiche idempotenti per job ripetuti in Go|deduplicazione del destinatario]] resta necessaria. Non promettere un numero massimo assoluto di richieste sulla rete.

## Schema v7

Ferma il relay v6 prima di migrare: non conosce le scadenze v7. Verifica il backup, poi applica `007_retry.sql` con la funzione sotto. Le righe pregresse partono con zero fallimenti; consegne e quarantene già registrate non vengono riaperte.

```sql
ALTER TABLE outbox ADD COLUMN fallimenti INTEGER NOT NULL DEFAULT 0
    CHECK (typeof(fallimenti) = 'integer' AND fallimenti BETWEEN 0 AND 3);
ALTER TABLE outbox ADD COLUMN riprova_il INTEGER NOT NULL DEFAULT 0
    CHECK (typeof(riprova_il) = 'integer' AND (
        (fallimenti = 0 AND riprova_il = 0) OR
        (fallimenti > 0 AND riprova_il > 0 AND inviata = 0 AND motivo IS NULL)
    ));
CREATE TABLE pausa_casella (
    id INTEGER PRIMARY KEY CHECK (id = 1),
    fino INTEGER NOT NULL CHECK (typeof(fino) = 'integer' AND fino >= 0)
);
INSERT INTO pausa_casella(id, fino) VALUES (1, 0);
DROP INDEX outbox_pendenti;
CREATE INDEX outbox_pendenti ON outbox(seq)
    WHERE inviata = 0 AND motivo IS NULL AND fallimenti < 3;
PRAGMA main.user_version = 7;
```

```go
package main

import (
	"context"
	"database/sql"
	_ "embed"
	"fmt"
)

//go:embed 007_retry.sql
var schemaRetry string

func migraRetry(ctx context.Context, db *sql.DB) error {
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
	case 7:
		return nil
	case 6:
		if _, err := tx.ExecContext(ctx, schemaRetry); err != nil {
			return err
		}
		return tx.Commit()
	default:
		return fmt.Errorf("atteso catalogo v6 o v7, trovata v%d", v)
	}
}
```

## Orologio e limiti

- Usa lo stesso orologio civile per scegliere e pianificare, `time.Now` su un host sincronizzato. Salva secondi Unix **arrotondando la scadenza per eccesso**: un ritardo di due secondi calcolato a `12:00:00.900` non deve scadere a `12:00:02.000`. Salti dell'orologio dell'host possono anticipare o ritardare un invio.
- Il relay legge l'ora di nuovo **dopo** la PUT. Per `Retry-After` riusa il parser della [[Programmazione/Go/Promemoria/Pagine/Go - Rispettare Retry-After in una GET|nota HTTP]], non il suo ciclo GET. Un valore ambiguo, non interpretabile o superiore all'orizzonte operativo di sette giorni ferma il relay per verifica: non troncarlo per riprovare prima.
- È ancora un esempio con un solo relay e notifiche indipendenti. Le nuove notifiche possono superare quelle rinviate; più destinatari richiedono pause separate per destinazione o quota. Per molti mittenti considera anche il [[Programmazione/Go/Pagine/Jitter nei retry in Go|jitter]], sempre dopo il minimo imposto dal server.

## Collegamenti

- [[Programmazione/Go/Pagine/Monitorare una outbox SQLite in Go|Come capire se la coda sta rispettando una scadenza o non avanza]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Rinviare una notifica senza bloccare la coda|Relay v7, prossima scadenza e riapertura di una riga sospesa]]
- [[Programmazione/Go/Pagine/Quarantena delle notifiche in una outbox SQLite in Go|Differenza fra errore permanente e temporaneo]]

## Fonti

- [RFC 9110: Retry-After](https://www.rfc-editor.org/rfc/rfc9110.html#section-10.2.3) e [RFC 6585: 429 e ambito della limitazione](https://www.rfc-editor.org/rfc/rfc6585.html#section-4).
- [Go: raggruppare le modifiche locali in una transazione](https://go.dev/doc/database/execute-transactions).
