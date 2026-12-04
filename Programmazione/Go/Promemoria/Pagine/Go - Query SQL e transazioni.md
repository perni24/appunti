---
date: 2026-11-30
title: "Go - Query SQL e transazioni"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, sql, transazioni]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Pool SQL e transazioni in Go|Pool SQL e transazioni in Go]]"
---

# Go - Query SQL e transazioni

## Leggere una riga per chiave

I blocchi usano `context` e `database/sql`. Prerequisiti: un `*sql.DB` già aperto con il driver SQLite e la tabella `libri(isbn, copie)` della nota collegata. I valori vanno passati **dopo** la query; il segnaposto `?` dipende dal driver.

```go
func copieDi(ctx context.Context, db *sql.DB, isbn string) (int, error) {
	var n int
	err := db.QueryRowContext(ctx,
		"SELECT copie FROM libri WHERE isbn = ?", isbn,
	).Scan(&n)
	return n, err
}
```

`0, nil` significa «libro presente, scorta zero». Per il libro assente controlla `errors.Is(err, sql.ErrNoRows)`; per gli altri errori non usare `n`.

## Leggere più righe e liberare la connessione

`rows.Next() == false` può significare sia fine dei risultati sia errore: controlla `rows.Err()` prima di restituire l'elenco.

```go
func disponibili(ctx context.Context, db *sql.DB) ([]string, error) {
	rows, err := db.QueryContext(ctx,
		"SELECT isbn FROM libri WHERE copie > 0 ORDER BY isbn")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var codici []string
	for rows.Next() {
		var isbn string
		if err := rows.Scan(&isbn); err != nil {
			return nil, err
		}
		codici = append(codici, isbn)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	return codici, nil
}
```

## Confermare più scritture insieme

Passa le scritture come funzione `applica`. Al suo interno usa `tx.ExecContext`, non `db.ExecContext`, e restituisci ogni errore. Solo un `Commit` riuscito conferma le modifiche.

```go
func inTransazione(ctx context.Context, db *sql.DB, applica func(*sql.Tx) error) error {
	tx, err := db.BeginTx(ctx, nil)
	if err != nil {
		return err
	}
	defer tx.Rollback()
	if err := applica(tx); err != nil {
		return err
	}
	return tx.Commit()
}
```

Per una prova che modifica solo dati temporanei, usa lo schema e il caso di prestito duplicato della nota teorica.

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Pool SQL e transazioni in Go|Pool SQL e transazioni in Go]]

## Fonti

- [Go: leggere una o più righe](https://go.dev/doc/database/querying)
- [Go: commit e rollback](https://go.dev/doc/database/execute-transactions)
