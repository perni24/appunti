---
date: 2026-12-01
title: "Backup e ripristino di SQLite in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, sqlite, backup, ripristino]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Migrazioni dello schema SQLite in Go|Migrazioni dello schema SQLite in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Provare il ripristino di un catalogo SQLite|Go - Provare il ripristino di un catalogo SQLite]]"
---

# Backup e ripristino di SQLite in Go

## Sintesi

Prima di migrare il catalogo dalla v1 alla v2, la domanda utile non è «esiste un file di backup?», ma «posso riaprire quel file e riprendere dalla pagina giusta?». Si risponde con **tre file distinti**: il catalogo in uso, il backup da conservare e una copia di lavoro sulla quale provare migrazione e import.

## Come ottenere una copia coerente

Se SQLite usa il *write-ahead log* (WAL), un commit può essere già visibile all'applicazione ma trovarsi ancora nel file `-wal`. Copiare soltanto il `.db` mentre l'applicazione scrive può quindi perdere dati confermati. Copiare i file uno dopo l'altro non garantisce neppure che appartengano allo stesso istante.

Con `VACUUM main INTO ?` è SQLite a leggere una vista coerente dello schema `main` e a produrre un database autonomo. Da Go si passa il nome del file come parametro a `db.ExecContext`, fuori da una transazione esplicita. Il risultato contiene i dati logici, non necessariamente gli stessi byte. Il catalogo usa identificativi espliciti: non dipende da `rowid` impliciti, che `VACUUM` può cambiare.

Questa soluzione va bene per una copia occasionale: percorre il database, richiede spazio per la destinazione e non copia eventuali database collegati con `ATTACH`. Per un backup a piccoli passi, SQLite offre anche la [Online Backup API](https://www.sqlite.org/backup.html); l'accesso da Go dipende dal driver.

## Esempio: cosa dimostra il ripristino

Al momento del backup il job ha già confermato A e B. Il token `p2` indica **la prossima pagina da chiedere**, non quella appena salvata.

| File e momento | Versione | ID | Token | Pagine | Finito |
|---|---:|---|---|---:|---:|
| Backup prima della migrazione | 1 | A, B | `p2` | 1 | 0 |
| Copia di prova appena riaperta | 1 | A, B | `p2` | 1 | 0 |
| Copia di prova dopo migrazione e risposta contenente C | 2 | A, B, C | vuoto | 2 | 1 |
| Backup riaperto dopo la prova | 1 | A, B | `p2` | 1 | 0 |

`PRAGMA integrity_check` controlla la struttura interna, non l'identità del catalogo. Anche il database sbagliato può restituire `ok`. Controlla quindi anche versione, job, sorgente, token e ID attesi **al momento della copia**. Se lo schema usa chiavi esterne, esegui separatamente `PRAGMA foreign_key_check`: non deve restituire righe. Infine prova il comportamento: il client deve chiedere solo `p2` e non ricominciare dalla prima pagina.

## Errori da evitare

- **Provare la migrazione sul backup.** Se riesce, hai modificato proprio la v1 che volevi conservare. Apri il backup in sola lettura e lavora su una terza copia.
- **Considerare valido un file solo perché esiste.** Una copia interrotta può lasciare un file parziale. Accetta il backup solo dopo il completamento del comando e i controlli di lettura.
- **Confondere la prova con il ritorno in produzione.** Ripristinare la v1 non recupera le scritture successive al backup. Prima di un ripristino reale, ferma gli scrittori, conserva lo stato corrente e decidi quali operazioni riconciliare. Non sostituire un database aperto né riutilizzare i suoi vecchi file `-wal` e `-shm` con un altro `.db`.

Una prova locale verifica la procedura, non la sopravvivenza al guasto del disco. Conserva una copia verificata anche su un supporto indipendente. Se il cursore del servizio remoto scade, una copia integra da sola non rende quel cursore riutilizzabile: serve la procedura di ripartenza prevista dall'API.

## Collegamenti

- [[Programmazione/Go/Pagine/Riconciliare una outbox SQLite dopo un ripristino in Go|Quando il destinatario può essere più avanti del backup locale]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Provare il ripristino di un catalogo SQLite|Procedura, query di controllo e helper Go]]
- [[Programmazione/Go/Pagine/Migrazioni dello schema SQLite in Go|Passare dalla v1 alla v2]]
- [[Programmazione/Go/Pagine/Riprendere un import paginato in Go|Come il job usa il checkpoint salvato]]

## Fonti

- [SQLite: VACUUM e VACUUM INTO](https://www.sqlite.org/lang_vacuum.html#vacuuminto).
- [SQLite: il file WAL fa parte dello stato persistente](https://www.sqlite.org/wal.html#the_wal_file).
- [SQLite: cosa copre integrity_check](https://www.sqlite.org/pragma.html#pragma_integrity_check).
