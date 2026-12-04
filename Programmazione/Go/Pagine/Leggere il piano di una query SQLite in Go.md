---
date: 2026-12-02
title: "Leggere il piano di una query SQLite in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, sqlite, indici, query-plan]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Migrazioni dello schema SQLite in Go|Migrazioni dello schema SQLite in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Ispezionare il piano della coda SQLite|Go - Ispezionare il piano della coda SQLite]]"
---

# Leggere il piano di una query SQLite in Go

## Sintesi

La migrazione v2 ha creato `import_in_coda`. Ma SQLite **lo usa** quando la CLI elenca i job da riprendere? `EXPLAIN QUERY PLAN` anteposto alla `SELECT` descrive il percorso scelto dal motore. Non restituisce i job, il tempo impiegato o il numero di righe effettivamente lette: per queste domande bisogna eseguire la `SELECT`.

## Perché questo indice serve alla coda

La query del catalogo seleziona `job, priorita, token, pagine` con `WHERE finito = 0 ORDER BY priorita DESC, job`. La definizione dell'indice è `(priorita DESC, job) WHERE finito = 0`. Leggila in tre parti:

1. **Quali righe:** l'indice è *parziale*. Un job finito non vi compare, nemmeno se ha la priorità più alta. Una query su tutti i job non può usare il solo indice per elencarli tutti.
2. **In che ordine:** le voci sono già nell'ordine richiesto. A pari priorità decide `job` crescente; essendo una chiave univoca, scioglie il pareggio. Mantieni comunque `ORDER BY`: è il contratto della query, non una proprietà garantita del risultato senza ordinamento.
3. **Quali colonne:** `token` e `pagine` non sono nell'indice. Per restituirli SQLite deve leggere anche la tabella. Un indice può quindi **evitare l'ordinamento senza coprire tutta la query**.

## Leggere il confronto

| Segnale nel piano | Cosa significa per questa query |
|---|---|
| `SCAN import_stato USING INDEX import_in_coda` | SQLite percorre l'indice dei soli job incompleti. `SCAN` non significa necessariamente «legge tutta la tabella» né «manca un indice». |
| `SCAN import_stato` e `USE TEMP B-TREE FOR ORDER BY` | Nel confronto senza indici, SQLite scorre la tabella, filtra e usa una struttura temporanea per ordinare. Il messaggio da solo non dice se i dati siano finiti su disco. |
| `SEARCH … USING INDEX import_in_coda` | Una condizione su una chiave limita l'intervallo da percorrere. Non significa che il risultato sia una sola riga. |

Per vedere la differenza fra `SCAN` e `SEARCH`, chiedi soltanto i job incompleti con priorità **almeno 7**:

```sql
EXPLAIN QUERY PLAN
SELECT job, priorita, token, pagine
FROM import_stato
WHERE finito = 0 AND priorita >= 7
ORDER BY priorita DESC, job;
```

Qui `finito = 0` rende utilizzabile l'indice parziale e `priorita >= 7` restringe la lettura a una parte delle sue chiavi. È una query **diversa** dalla coda completa: non usare i suoi tempi come se restituisse gli stessi dati.

## Controllare il risultato, non solo il piano

Supponi che `beta` e `alfa` siano incompleti con priorità 8, `gamma` incompleto con priorità 2 e `archivio` finito con priorità 99. Con o senza indice la coda deve restituire **alfa, beta, gamma**; con soglia 7 soltanto **alfa, beta**. Quando `alfa` viene marcato come finito, sparisce dalla coda senza dover ricostruire l'indice. Se i risultati differiscono, risolvi prima la differenza logica.

Il piano è una diagnosi, non una misura: per valutare la velocità confronta la stessa query e gli stessi parametri su dati rappresentativi, leggendo tutte le righe richieste. Versione SQLite, schema e statistiche possono cambiare il piano; il testo dei nodi non è un'API stabile. Non basare su quel testo decisioni della CLI.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Ispezionare il piano della coda SQLite|Confronto SQL in sola lettura e comando Go]]
- [[Programmazione/Go/Pagine/Misurare una query SQLite in Go|Dal piano al tempo: misurare la stessa coda]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Migrare un catalogo SQLite dalla v1 alla v2|DDL dell'indice e SELECT del catalogo]]
- [[Programmazione/Go/Pagine/Benchmark, profiling e distribuzione in Go|Misurare il lavoro eseguito]]

## Fonti

- [SQLite: interpretare EXPLAIN QUERY PLAN](https://www.sqlite.org/eqp.html).
- [SQLite: quando è utilizzabile un indice parziale](https://www.sqlite.org/partialindex.html#queries_using_partial_indexes).
- [SQLite: ordinamento con un indice e indici di copertura](https://www.sqlite.org/queryplanner.html).
