---
date: 2026-11-30
title: "Go - Importare ed esportare CSV"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, csv, io]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Record CSV e flussi di dati in Go|Record CSV e flussi di dati in Go]]"
---

# Go - Importare ed esportare CSV

Le tre ricette stanno nello stesso package. Contratto del catalogo: intestazione obbligatoria `titolo;copie`, titolo conservato come testo e copie da 0 a 65535. Chi passa il lettore o lo scrittore resta responsabile della sua chiusura.

## Verificare l'intestazione prima dei dati

Import: `encoding/csv`, `fmt`, `io`. Un file vuoto non è valido; la sola intestazione indica invece un catalogo vuoto.

```go
func apriCatalogoCSV(src io.Reader) (*csv.Reader, error) {
	r := csv.NewReader(src)
	r.Comma = ';'
	r.FieldsPerRecord = 2
	campi, err := r.Read()
	if err != nil {
		return nil, fmt.Errorf("intestazione CSV: %w", err)
	}
	if campi[0] != "titolo" || campi[1] != "copie" {
		return nil, fmt.Errorf("intestazione inattesa: %q", campi)
	}
	return r, nil
}
```

## Importare un record alla volta

Aggiungi `strconv`. La callback riceve solo voci valide; se fallisce, la lettura si ferma. `FieldPos(1)` (Go 1.17+) dà la riga fisica in cui inizia il secondo campo, anche se il titolo occupa più righe.

```go
type VoceCSV struct {
	Titolo string
	Copie  uint16
}

func importaCSV(src io.Reader, usa func(VoceCSV) error) error {
	r, err := apriCatalogoCSV(src)
	if err != nil {
		return err
	}
	for {
		campi, err := r.Read()
		if err == io.EOF {
			return nil
		}
		if err != nil {
			return fmt.Errorf("record CSV: %w", err)
		}
		n, err := strconv.ParseUint(campi[1], 10, 16)
		if err != nil {
			riga, _ := r.FieldPos(1)
			return fmt.Errorf("copie alla riga %d: %w", riga, err)
		}
		if err := usa(VoceCSV{Titolo: campi[0], Copie: uint16(n)}); err != nil {
			return err
		}
	}
}
```

Una voce accettata prima di un errore non viene ritirata. Se il catalogo deve essere aggiornato tutto o niente, la callback deve lavorare su dati temporanei o in una transazione.

## Esportare senza costruire le righe a mano

Con `encoding/csv`, `io` e `strconv`. Controlla sia `Write` sia l'errore dopo `Flush`. Il risultato potrebbe già essere parzialmente scritto in caso di errore.

```go
func esportaCSV(dst io.Writer, voci []VoceCSV) error {
	w := csv.NewWriter(dst)
	w.Comma = ';'
	if err := w.Write([]string{"titolo", "copie"}); err != nil {
		return err
	}
	for _, v := range voci {
		if err := w.Write([]string{v.Titolo, strconv.FormatUint(uint64(v.Copie), 10)}); err != nil {
			return err
		}
	}
	w.Flush()
	return w.Error()
}
```

## Collegamenti

- [[Programmazione/Go/Pagine/Funzioni come valori, callback e closure in Go|Chi chiama la callback e che effetto ha il suo errore]]
- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Record CSV e flussi di dati in Go|Teoria: righe fisiche, record e responsabilità del parser]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Convertire interi e testo|Distinguere formato non valido e quantità fuori intervallo]]

## Fonti

- [Go: posizione di un campo con Reader.FieldPos](https://pkg.go.dev/encoding/csv#Reader.FieldPos)
- [Go: Writer.Error dopo Flush](https://pkg.go.dev/encoding/csv#Writer.Error)
