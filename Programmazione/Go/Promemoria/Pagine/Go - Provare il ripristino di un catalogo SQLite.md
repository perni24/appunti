---
date: 2026-12-01
title: "Go - Provare il ripristino di un catalogo SQLite"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, sqlite, backup, promemoria]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Backup e ripristino di SQLite in Go|Backup e ripristino di SQLite in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Migrare un catalogo SQLite dalla v1 alla v2|Go - Migrare un catalogo SQLite dalla v1 alla v2]]"
---

# Go - Provare il ripristino di un catalogo SQLite

## Obiettivo

Verificare il recupero del job `catalogo-pubblico/go/v1`: la copia deve contenere A e B e permettere una sola richiesta, con token `p2`. Servono il driver `modernc.org/sqlite` del [[Programmazione/Go/Pagine/Pool SQL e transazioni in Go|progetto Go]], un catalogo v1 già identificato e una directory privata e scrivibile per le copie.

## Creare il backup

Nel package del catalogo, aggiungi questa funzione. Passale il database aperto e **un percorso locale nuovo**. La prenotazione esclusiva impedisce di sovrascrivere anche un backup preesistente di zero byte.

```go
package main

import (
	"context"
	"database/sql"
	"fmt"
	"os"
	"path/filepath"
)

func salvaSnapshot(ctx context.Context, db *sql.DB, destinazione string) error {
	path, err := filepath.Abs(destinazione)
	if err != nil {
		return err
	}
	f, err := os.OpenFile(path, os.O_CREATE|os.O_EXCL|os.O_WRONLY, 0600)
	if err != nil {
		return err
	}
	if err := f.Close(); err != nil {
		return err
	}
	if _, err := db.ExecContext(ctx, "VACUUM main INTO ?", path); err != nil {
		return fmt.Errorf("copia non utilizzabile %q: %w", path, err)
	}
	return nil
}
```

Esempio di chiamata: `salvaSnapshot(ctx, originale, "archivio/prima-v2.db")`. Controlla l'errore prima di procedere. Se il comando fallisce dopo aver creato il file, quel percorso resta occupato e **non va usato come backup**. Per un nuovo tentativo scegli un altro nome. Non eseguire il comando tramite `sql.Tx`.

## Riaprire e verificare

1. Apri il backup con `sql.Open("sqlite", "file:archivio/prima-v2.db?mode=ro")`, poi verifica l'errore di `PingContext`. Da questa connessione chiama `salvaSnapshot(ctx, backup, "archivio/prova-v2.db")`. Il backup resta in sola lettura; è SQLite a scrivere il nuovo file.
2. Apri **solo la copia di prova** con `file:archivio/prova-v2.db?mode=rw`. Il file deve esistere: un refuso non deve creare un database vuoto. Chiudi ogni `*sql.DB` quando hai finito.
3. Esegui i tre controlli seguenti sulla copia, **prima** di avviare la CLI. Per questo esempio la sorgente prevista è `https://example.test/libri?tema=go`. In un caso reale usa lo stato atteso del tuo job.

Integrità fisica e logica interna: attesa una sola riga, `ok`.

```sql
PRAGMA main.integrity_check;
```

Versione dello schema: atteso `1`.

```sql
PRAGMA main.user_version;
```

Stato applicativo: attese due righe con la stessa sorgente, `p2`, `1` e `0`, rispettivamente per A e B.

```sql
SELECT s.sorgente, s.token, s.pagine, s.finito, i.id
FROM import_stato AS s
JOIN import_ids AS i ON i.job = s.job
WHERE s.job = 'catalogo-pubblico/go/v1'
ORDER BY i.id;
```

## Provare la ripresa

Usa `avviaImport(ctx, prova, clientDiProva, endpoint)` della [[Programmazione/Go/Pagine/Migrazioni dello schema SQLite in Go|nota sulla migrazione]]. Mantieni l'endpoint registrato nel checkpoint e usa un client di test che intercetti la richiesta, accetti soltanto `page_token=p2` e risponda con `{"ids":["C"]}`. Non contattare il servizio reale.

- **Copia di prova:** le stesse query devono ora dare `ok`, versione 2 e tre righe per A, B e C con token vuoto, due pagine e `finito=1`. Un secondo avvio non deve inviare altre richieste.
- **Backup:** riesegui i controlli attraverso la connessione `mode=ro`. Deve essere ancora in v1, con A, B e `p2`.
- **Originale:** non deve ricevere alcuna scrittura dalla prova. Se nel frattempo è avanzato per attività normale, non riportarlo al vecchio cursore per far coincidere i risultati.

## Collegamenti

- [[Programmazione/Go/Pagine/Backup e ripristino di SQLite in Go|Perché distinguere backup e copia di lavoro]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Salvare pagina e checkpoint in SQLite|Schema del catalogo e significato dei campi]]

## Fonti

- [SQLite: requisiti della destinazione di VACUUM INTO](https://www.sqlite.org/lang_vacuum.html#vacuuminto).
- [SQLite: modalità di apertura degli URI](https://www.sqlite.org/uri.html#mode).
