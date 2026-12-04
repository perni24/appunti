---
date: 2026-11-30
title: "Pool SQL e transazioni in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, database, sql, transazioni]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Dipendenze e versioni dei moduli in Go|Dipendenze e versioni dei moduli in Go]]"
  - "[[Programmazione/Go/Pagine/Gestione e wrapping degli errori in Go|Gestione e wrapping degli errori in Go]]"
related: []
---

# Pool SQL e transazioni in Go

## Sintesi

In `database/sql` un `*sql.DB` gestisce un **pool** e si riusa per tutta la vita del servizio. Una `*sql.Tx` prende una connessione dal pool e vi mantiene tutte le operazioni fino a commit o rollback. Se scalare la disponibilità e registrare il prestito sono una sola operazione di dominio, entrambe le scritture devono passare dalla **stessa transazione**.

## Esempio: prenotare una copia

Il modulo di esempio usa SQLite su un file temporaneo, senza server né credenziali. Questa versione del driver richiede Go 1.26.0 o successivo; il primo download richiede rete:

```sh
go get modernc.org/sqlite@v1.63.0
```

File `prestito.go`:

```go
package catalogo

import (
	"context"
	"database/sql"
	"errors"
	"fmt"
)

var ErrNonDisponibile = errors.New("copia non disponibile")

func Presta(ctx context.Context, db *sql.DB, isbn, lettore string) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()

	res, err := tx.ExecContext(ctx,
		"UPDATE libri SET copie = copie - 1 WHERE isbn = ? AND copie > 0", isbn)
	if err != nil {
		return err
	}
	n, err := res.RowsAffected()
	if err != nil {
		return err
	}
	if n == 0 {
		return ErrNonDisponibile
	}
	if _, err := tx.ExecContext(ctx,
		"INSERT INTO prestiti (lettore, isbn) VALUES (?, ?)", lettore, isbn); err != nil {
		return fmt.Errorf("registra prestito: %w", err)
	}
	return tx.Commit()
}
```

I valori viaggiano separati dal testo SQL (`?` è il segnaposto di questo driver; con PostgreSQL spesso si usano `$1`, `$2`). L'aggiornamento condizionale evita la finestra fra un `SELECT` di disponibilità e un decremento successivo. Zero righe significa «nessuna copia prenotabile», senza distinguere titolo sconosciuto e scorta esaurita. Un errore di `Commit` **non** è un successo; il `Rollback` differito copre i ritorni anticipati e non annulla un commit riuscito.

## Test: cosa rimane dopo la seconda scrittura fallita?

In questo piccolo schema un lettore può avere un solo prestito attivo. File `prestito_test.go`:

```go
package catalogo

import (
	"context"
	"database/sql"
	"path/filepath"
	"testing"

	_ "modernc.org/sqlite"
)

func TestPrestitoAtomico(t *testing.T) {
	ctx := context.Background()
	db, err := sql.Open("sqlite", filepath.Join(t.TempDir(), "catalogo.db"))
	if err != nil {
		t.Fatal(err)
	}
	defer db.Close()
	for _, stmt := range []string{
		"CREATE TABLE libri (isbn TEXT PRIMARY KEY, copie INTEGER NOT NULL)",
		"CREATE TABLE prestiti (lettore TEXT PRIMARY KEY, isbn TEXT NOT NULL)",
		"INSERT INTO libri VALUES ('A1', 2)",
	} {
		if _, err := db.ExecContext(ctx, stmt); err != nil {
			t.Fatal(err)
		}
	}
	if err := Presta(ctx, db, "A1", "D'Amico"); err != nil {
		t.Fatal(err)
	}
	if err := Presta(ctx, db, "A1", "D'Amico"); err == nil {
		t.Fatal("atteso rifiuto del secondo prestito allo stesso lettore")
	}

	var copie, prestiti int
	err = db.QueryRowContext(ctx,
		"SELECT copie, (SELECT COUNT(*) FROM prestiti) FROM libri WHERE isbn = ?", "A1",
	).Scan(&copie, &prestiti)
	if err != nil || copie != 1 || prestiti != 1 {
		t.Fatalf("copie=%d, prestiti=%d, errore=%v", copie, prestiti, err)
	}
}
```

```sh
go test -v .
```

Il primo prestito porta le copie da 2 a 1. Nel secondo il decremento riuscirebbe, ma la chiave del lettore è duplicata: dopo l'errore il test deve ritrovare **una copia e un solo prestito**. Verificare soltanto che il secondo tentativo dia errore non dimostrerebbe il rollback.

## Errori comuni

- **Aprire un pool per ogni richiesta:** crea il pool una volta; `sql.Open` non garantisce che il database sia già raggiungibile. Per una verifica iniziale usa `PingContext` con una scadenza.
- **Usare `db.ExecContext` dentro il lavoro già avviato con `tx`:** può usare un'altra connessione, fuori dalla transazione; con una sola connessione può persino restare in attesa. Anche i limiti del pool vanno scelti osservando `DB.Stats()`, non copiando un numero fisso.
- **Dimenticare gli errori in lettura:** con `QueryRowContext` l'errore emerge in `Scan` (`sql.ErrNoRows` se manca la riga). Con `QueryContext` chiudi `rows` e controlla `rows.Err()` dopo il ciclo. Una prova SQLite non certifica isolamento, concorrenza o sintassi di un altro motore.

## Collegamenti

- [[Programmazione/Go/Pagine/Contesa e timeout di SQLite in Go|Distinguere un lock SQLite da un'attesa nel pool]]
- [[Programmazione/Go/Pagine/Riprendere un import paginato in Go|Applicazione: rendere atomici gli ID di una pagina e il suo checkpoint]]
- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/PostgreSQL/Pagine/Livelli di Isolamento delle Transazioni|Isolamento delle transazioni in PostgreSQL]]

## Fonti

- [Go: gestione delle connessioni](https://go.dev/doc/database/manage-connections)
- [Go: eseguire una transazione](https://go.dev/doc/database/execute-transactions)
- [Driver SQLite: registrazione e uso con database/sql](https://pkg.go.dev/modernc.org/sqlite)
