---
date: 2026-12-01
title: "Go - Validare un documento JSON"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, json, dati]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Decodificare JSON in Go|Decodificare JSON in Go]]"
---

# Go - Validare un documento JSON

Le ultime due funzioni usano `decodificaUnico` della prima ricetta. Passa un input **finito e di dimensione controllata**: il controllo finale attende la fine del documento, non è pensato per un flusso continuo di eventi.

## Richiedere un solo valore JSON

Import: `encoding/json`, `fmt`, `io`. Passa un puntatore a una destinazione nuova. Una seconda lettura distingue fine normale, secondo valore e coda malformata.

```go
func decodificaUnico(d *json.Decoder, dst any) error {
	if err := d.Decode(dst); err != nil {
		return fmt.Errorf("documento JSON: %w", err)
	}
	var extra json.RawMessage
	switch err := d.Decode(&extra); err {
	case io.EOF:
		return nil
	case nil:
		return fmt.Errorf("atteso un solo valore JSON")
	default:
		return fmt.Errorf("coda JSON non valida: %w", err)
	}
}
```

## Leggere una scheda con campi obbligatori

Import: `encoding/json`, `fmt`, `io`. Il contratto richiede un ID positivo e un numero di copie non negativo: zero copie è valido, un campo mancante o `null` no.

```go
type Scheda struct {
	ID    int64
	Copie int
}

func leggiScheda(src io.Reader) (Scheda, error) {
	var dati struct {
		ID    int64 `json:"id"`
		Copie *int  `json:"copie"`
	}
	d := json.NewDecoder(src)
	d.DisallowUnknownFields()
	if err := decodificaUnico(d, &dati); err != nil {
		return Scheda{}, err
	}
	if dati.ID <= 0 || dati.Copie == nil || *dati.Copie < 0 {
		return Scheda{}, fmt.Errorf("richiesti id positivo e copie non negative")
	}
	return Scheda{ID: dati.ID, Copie: *dati.Copie}, nil
}
```

## Estrarre un ID da un oggetto con chiavi libere

Import: `encoding/json`, `fmt`, `io`. Qui i campi aggiuntivi sono ammessi. L'ID deve essere un numero positivo scritto in notazione intera e rappresentabile in `int64`: la stringa `"42"`, la frazione `4.2` e la notazione `1e3` non soddisfano questo contratto.

```go
func leggiID(src io.Reader) (int64, error) {
	var campi map[string]any
	d := json.NewDecoder(src)
	d.UseNumber()
	if err := decodificaUnico(d, &campi); err != nil {
		return 0, err
	}
	n, ok := campi["id"].(json.Number)
	if !ok {
		return 0, fmt.Errorf("id assente o non numerico")
	}
	id, err := n.Int64()
	if err != nil {
		return 0, fmt.Errorf("id non rappresentabile come int64: %w", err)
	}
	if id <= 0 {
		return 0, fmt.Errorf("id non positivo")
	}
	return id, nil
}
```

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Validare un body JSON HTTP|Riutilizzare il validatore in un handler con un limite in byte]]
- [[Programmazione/Go/Pagine/Decodificare JSON in Go|Teoria: struct, mappe e precisione dei numeri]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Copiare e leggere flussi con un limite|Rifiutare un input troppo grande prima di interpretarlo]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Richieste HTTP e risposte JSON|Usare un documento nella risposta di un client HTTP]]

## Fonti

- [Go: Decoder.Decode](https://pkg.go.dev/encoding/json#Decoder.Decode) e [json.Number](https://pkg.go.dev/encoding/json#Number).
