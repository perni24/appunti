---
date: 2026-12-02
title: "Paginare una coda SQLite in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, sqlite, paginazione, cursori]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Leggere il piano di una query SQLite in Go|Leggere il piano di una query SQLite in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Leggere una pagina della coda SQLite|Go - Leggere una pagina della coda SQLite]]"
---

# Paginare una coda SQLite in Go

## Sintesi

Per leggere i job incompleti due alla volta non serve ricordare «ero alla riga 2». Si può ricordare **quale riga è stata consegnata per ultima** e chiedere quelle che la seguono. Questa è la paginazione *keyset*: il cursore contiene i valori della chiave di ordinamento, non un numero di pagina. Permette di proseguire da un confine noto, non di saltare direttamente alla pagina 37.

## Costruire il confine

Nel catalogo v2 l'ordine è `priorita DESC, job ASC`. Due job possono avere la stessa priorità, ma `job` è univoco. Entrambe le colonne sono non nulle. Dopo `(8, "beta")` vogliamo:

- i job con **priorità 8 e nome maggiore di `beta`**, perché a pari priorità i nomi crescono;
- tutti i job con **priorità minore di 8**, indipendentemente dal nome.

La condizione è quindi `priorita < ?1 OR (priorita = ?1 AND job > ?2)`, tra parentesi quando la si unisce a `finito = 0`. Usare solo `priorita < ?1` perde i pareggi; usare `(priorita, job) < (?1, ?2)` confronta anche il nome nella direzione sbagliata. Usa la stessa collazione per filtro, ordinamento e indice: qui è quella predefinita dello schema, `BINARY`.

## Esempio: due righe per pagina

La coda contiene `alfa:9`, `beta:8`, `delta:8`, `eco:8` e `gamma:2`. La query chiede **tre** righe ma ne consegna al massimo **due**. La riga in più segnala che si può continuare.

| Cursore ricevuto | Righe consegnate | Riga in più | Cursore restituito |
|---|---|---|---|
| Nessuno | alfa, beta | delta | `(8, "beta")` |
| `(8, "beta")` | delta, eco | gamma | `(8, "eco")` |
| `(8, "eco")` | gamma | nessuna | nessuno: fine |

Il primo cursore è quello di **beta**, non di delta. Se lo costruisci dalla riga in più, delta non verrà mai consegnato. Il cursore locale non è il campo `token` del job: quel token serve all'importatore per riprendere la lettura di un'API remota.

## Coda in movimento o vista stabile?

Con una `SELECT` indipendente per pagina si sfoglia la **coda corrente**. Dopo la prima pagina, se gamma sale da 2 a 10, passa prima di beta e non verrà più visto; se alfa scende da 9 a 1, può comparire di nuovo. Il nome univoco risolve i pareggi, non impedisce ai dati di cambiare. Questa lettura va bene per una schermata aggiornabile, non per promettere un'esportazione senza duplicati.

Per un'esportazione breve usa la **stessa transazione** per tutte le pagine. In WAL, dalla prima lettura in poi, le modifiche confermate da un'altra connessione non alterano la vista del lettore. Non tenere aperta una transazione mentre aspetti il clic successivo di un utente: occupa una connessione e una lettura WAL lunga può ritardare il checkpoint.

File `visita.go`, da affiancare al [[Programmazione/Go/Promemoria/Pagine/Go - Leggere una pagina della coda SQLite|lettore di pagina]]. Il chiamante passa un contesto con scadenza; per un catalogo esistente destinato alla sola lettura può aprire il pool con `mode=ro`. La callback deve essere breve: eventuali effetti esterni già prodotti non sono annullati dal rollback.

```go
package main

import (
	"context"
	"database/sql"
)

func visitaCodaStabile(ctx context.Context, db *sql.DB, limite int, visita func([]RigaCoda) error) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	var dopo *ChiaveCoda
	for {
		p, err := leggiPaginaCoda(ctx, tx, dopo, limite)
		if err != nil {
			return err
		}
		if len(p.Righe) > 0 {
			if err := visita(p.Righe); err != nil {
				return err
			}
		}
		if p.Prossimo == nil {
			return tx.Commit()
		}
		dopo = p.Prossimo
	}
}
```

## Limiti

Il cursore conserva la posizione, **non** prenota un job per un worker. Riutilizzalo solo con lo stesso filtro e lo stesso ordinamento. L'indice parziale `import_in_coda` corrisponde all'ordine della coda, ma `LIMIT` limita le righe restituite, non promette quante righe SQLite dovrà esaminare: verifica piano e tempi sui dati reali.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Leggere una pagina della coda SQLite|Le due SELECT e il lettore Go]]
- [[Programmazione/Go/Pagine/Assegnare un job SQLite a un worker in Go|Dalla consultazione alla presa esclusiva del job]]
- [[Programmazione/Go/Pagine/Paginazione a cursore nei client Go|Il caso diverso del cursore emesso da un servizio HTTP]]
- [[Programmazione/Go/Pagine/Misurare una query SQLite in Go|Misurare la coda anziché dedurre la velocità dal piano]]

## Fonti

- [SQLite: confronti fra tuple e paginazione](https://www.sqlite.org/rowvalue.html#scrolling_window_queries).
- [SQLite: isolamento delle letture](https://www.sqlite.org/isolation.html) e [checkpoint in WAL](https://www.sqlite.org/wal.html#checkpointing).
