---
date: 2026-12-03
title: "Riconciliare una outbox SQLite dopo un ripristino in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, sqlite, backup, outbox, idempotenza]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Archiviare le consegne di una outbox SQLite in Go|Archiviare le consegne di una outbox SQLite in Go]]"
  - "[[Programmazione/Go/Pagine/Backup e ripristino di SQLite in Go|Backup e ripristino di SQLite in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Confrontare outbox e casella su copie SQLite|Go - Confrontare outbox e casella su copie SQLite]]"
---

# Riconciliare una outbox SQLite dopo un ripristino in Go

## Sintesi

Alle 10:00 il backup del mittente contiene `run-42/1` pendente. Alle 10:01 la casella salva il messaggio. Alle 10:02 il mittente lo marca come consegnato. Ripristinando **solo il mittente** alle 10:00, la notifica è di nuovo pendente nel catalogo, ma il destinatario l'ha già ricevuta. Entrambi i file possono superare `integrity_check`: nessuno dei due è corrotto.

La domanda utile non è «i conteggi coincidono?», ma **«per la stessa casella, esecuzione e pagina risultano gli stessi byte?»**. Due database con lo stesso numero di righe possono contenere chiavi diverse. Il controllo si esegue su copie ferme, prima di riattivare il relay; non richiede una nuova versione dello schema.

## Come leggere il confronto

Si considera una sola casella e un solo ID di esecuzione. Sul mittente si leggono sia `outbox` sia `outbox_archivio`: una notifica archiviata è già consegnata, non «mancante». Sul destinatario, la ricevuta è la riga immutabile nella tabella `notifiche` dell'esempio.

| Mittente nella copia | Casella nella copia | Interpretazione e decisione |
|---|---|---|
| Inviata o archiviata | Stessa chiave e stessi byte | Coerente. Non inviare e non riportare l'archivio nella coda attiva. |
| Non consegnata | Stessa chiave e stessi byte | Deposito già presente, conferma locale assente. **Se selezionabile**, il relay può ripetere la PUT idempotente: la casella risponde `204` e solo allora il mittente conferma. |
| Non consegnata | Chiave assente | La copia non mostra un deposito. Verifica istanti delle copie e identità del destinatario; non scavalcare pausa, scadenza, sospensione o quarantena. |
| Inviata o archiviata | Chiave assente | Ferma la ripresa per quella discrepanza. La casella potrebbe essere più vecchia, incompleta o avere rimosso la ricevuta. Non ricreare automaticamente l'effetto. |
| Qualunque stato | Stessa chiave, byte diversi | Conflitto: identifica la fonte corretta. Non sovrascrivere il testo e non generare una nuova chiave per aggirarlo. |
| Chiave assente anche nell'archivio | Ricevuta presente | Possibile lavoro successivo al backup del mittente. Verifica checkpoint e storia dell'import; non inventare una riga locale e non cancellare la ricevuta. |

Un replay identico è sicuro **nel contratto della casella di esempio** finché il destinatario conserva la chiave e i byte. Un'email o un webhook privo di deduplicazione non offre la stessa garanzia. Anche nel caso idempotente una notifica sospesa o isolata non diventa selezionabile solo perché è stata trovata una ricevuta.

## Una prova di recupero che distingue le cause

1. Annota origine, destinazione logica, istante e perimetro di ciascuna copia. Se vuoi provare un punto comune di ripristino, ferma produttori, relay e scrittori della casella e attendi le operazioni in corso **prima** dei due snapshot. Due backup fatti separatamente durante l'attività non sono una transazione distribuita.
2. Nel laboratorio conserva invece, intenzionalmente, un backup del mittente **prima** della PUT e una copia della casella **dopo** il deposito. Il [[Programmazione/Go/Promemoria/Pagine/Go - Confrontare outbox e casella su copie SQLite|confronto in sola lettura]] deve segnalare `gia_depositata` per quella chiave. Non usare il testo della notifica nei log.
3. Solo su ulteriori copie scrivibili, collega il relay a una **casella di prova** con quella ricevuta, mai all'endpoint reale. Attendi `204`; verifica una sola riga remota, una sola marcatura locale e nessuna nuova PUT al giro successivo. Backup e copie di riferimento devono rimanere invariati.

## Limiti

Il confronto descrive l'unione delle chiavi presenti nelle **due copie**, non tutti gli eventi mai avvenuti. Se entrambe sono precedenti a un deposito, la chiave può mancare su entrambi i lati e il rapporto non può scoprirla. Anche due copie perfettamente concordi vanno confrontate con checkpoint o registri indipendenti prima di decidere il punto da cui ripartire. Se il destinatario non offre un export completo e autorizzato per l'esecuzione, un dato non osservabile resta sconosciuto.

## Collegamenti

- [[Programmazione/Go/Pagine/Notifiche idempotenti per job ripetuti in Go|Perché la casella distingue 201, 204 e 409]]
- [[Programmazione/Go/Pagine/Archiviare le consegne di una outbox SQLite in Go|Perché cercare anche nell'archivio]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Confrontare outbox e casella su copie SQLite|Query e comando per la prova]]

## Fonti

- [SQLite: VACUUM INTO e consistenza dello snapshot del singolo database](https://www.sqlite.org/lang_vacuum.html#vacuuminto).
- [SQLite: perimetro di PRAGMA integrity_check](https://www.sqlite.org/pragma.html#pragma_integrity_check).
