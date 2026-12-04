---
date: 2026-12-01
title: "Go - Migrare un catalogo SQLite dalla v1 alla v2"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, sqlite, migrazioni]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Migrazioni dello schema SQLite in Go|Migrazioni dello schema SQLite in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Salvare pagina e checkpoint in SQLite|Go - Salvare pagina e checkpoint in SQLite]]"
---

# Go - Migrare un catalogo SQLite dalla v1 alla v2

## Obiettivo

Aggiornare un **file esistente** senza perdere il progresso dell'import. Ferma gli importatori, prepara un backup SQLite coerente e prova il ripristino su una copia. Usa il driver del percorso (`modernc.org/sqlite@v1.63.0`, Go 1.26+); apri il database con una URI come `file:catalogo.db?mode=rw` per non creare per errore un file vuoto se il percorso è sbagliato.

## Riconoscere il file iniziale

Leggi la versione:

```sql
PRAGMA main.user_version;
```

Solo se è `0` e il file proviene dal capitolo precedente, ispeziona gli oggetti applicativi:

```sql
SELECT type, name, sql FROM main.sqlite_schema
WHERE name NOT GLOB 'sqlite_*' ORDER BY type, name;
```

Confronta le definizioni con lo [[Programmazione/Go/Promemoria/Pagine/Go - Salvare pagina e checkpoint in SQLite|schema originale]]: devono corrispondere entrambe le tabelle, le chiavi, i vincoli e i default. Un nome uguale non basta. Se il file è vuoto, appartiene a un'altra applicazione o mostra differenze non spiegate, **fermati**. Soltanto sul file v1 verificato, senza altri processi che possano cambiarlo, registra la versione di partenza:

```sql
PRAGMA main.user_version = 1;
```

Questa è un'adozione esplicita, **non** un comando da eseguire a ogni avvio. Su un file già numerato salta questo passaggio.

## Applicare la migrazione

File `002_coda.sql`. Il default rende leggibili anche le righe preesistenti; l'indice parziale comprende solo i job ancora da completare.

```sql
ALTER TABLE import_stato ADD COLUMN priorita INTEGER NOT NULL DEFAULT 0;
CREATE INDEX import_in_coda ON import_stato(priorita DESC, job) WHERE finito = 0;
```

File `migrazione.go`, accanto allo script SQL. Il driver SQLite indicato esegue entrambe le istruzioni nel singolo `ExecContext`; non dividere genericamente uno script SQL sui punti e virgola. Non mettere `BEGIN` o `COMMIT` nel file SQL: la transazione è gestita da Go.

```go
package main

import (
	"context"
	"database/sql"
	_ "embed"
	"errors"
	"fmt"
)

//go:embed 002_coda.sql
var schemaCoda string

func migraCatalogo(ctx context.Context, db *sql.DB) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()

	var versione int
	if err := tx.QueryRowContext(ctx, "PRAGMA main.user_version").Scan(&versione); err != nil {
		return err
	}
	switch versione {
	case 0:
		return errors.New("schema non versionato: verificare la provenienza prima di adottare la v1")
	case 2:
		return nil // Nessuna scrittura: il defer chiude la transazione di lettura.
	case 1:
		// Unico passaggio supportato da questo binario.
	default:
		return fmt.Errorf("versione SQLite del catalogo non supportata: %d", versione)
	}
	if _, err := tx.ExecContext(ctx, schemaCoda); err != nil {
		return fmt.Errorf("migrazione 1 -> 2: %w", err)
	}
	if _, err := tx.ExecContext(ctx, "PRAGMA main.user_version = 2"); err != nil {
		return err
	}
	return tx.Commit()
}
```

## Controllare l'esito

Riapri il file, rileggi `user_version` e confronta ID e checkpoint con la copia di partenza. Per consultare i job incompleti nell'ordine previsto:

```sql
SELECT job, priorita, token, pagine FROM import_stato
WHERE finito = 0 ORDER BY priorita DESC, job;
```

- **Indice omonimo:** non aggiungere `IF NOT EXISTS` per nascondere l'errore. Verifica prima se l'indice esistente ha davvero tabella, colonne e filtro previsti.
- **Commit fallito:** ferma l'avvio, riapri e controlla la versione persistita prima di decidere come procedere. Non avviare l'import supponendo di essere già alla v2.
- **Prossima modifica:** conserva lo script v2 già distribuito. Per uno schema v3 aggiungi un passaggio dal v2, invece di cambiare il significato di una versione già applicata.

## Collegamenti

- [[Programmazione/Go/Pagine/Migrazioni dello schema SQLite in Go|Prima e dopo: checkpoint, versione e priorità]]
- [[Programmazione/Go/Pagine/Leggere il piano di una query SQLite in Go|Verificare se la SELECT utilizza l'indice appena creato]]
- [[Programmazione/Go/Pagine/Pool SQL e transazioni in Go|Usare sql.Tx e verificare il commit]]

## Fonti

- [SQLite: ALTER TABLE](https://www.sqlite.org/lang_altertable.html), [indici parziali](https://www.sqlite.org/partialindex.html) e [backup coerenti](https://www.sqlite.org/backup.html).
- [Go: incorporare un file con embed](https://pkg.go.dev/embed).
