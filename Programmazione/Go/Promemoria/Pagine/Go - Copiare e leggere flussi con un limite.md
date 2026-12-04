---
date: 2026-11-30
title: "Go - Copiare e leggere flussi con un limite"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, io, stream]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Leggere e scrivere flussi di byte in Go|Leggere e scrivere flussi di byte in Go]]"
---

# Go - Copiare e leggere flussi con un limite

Scegli la ricetta in base a cosa rende **completo** l'input: la fine del flusso, un numero esatto di byte o un documento che rientra nel limite. Nessuna delle funzioni chiude il file o la connessione del chiamante.

## Copiare fino alla fine

Import: `fmt`, `io`. La destinazione viene **prima** della sorgente. Se il trasferimento fallisce, `n` indica i byte già scritti: non ricominciare dal primo byte alla cieca.

```go
func copiaCatalogo(dst io.Writer, src io.Reader) (int64, error) {
	n, err := io.Copy(dst, src)
	if err != nil {
		return n, fmt.Errorf("copia catalogo: %w", err)
	}
	return n, nil
}
```

## Leggere esattamente quattro byte

Import: `io`. La sigla occupa quattro **byte**, non quattro caratteri Unicode. Un campo incompleto viene scartato; eventuali byte successivi a una sigla completa restano disponibili nel reader.

```go
func leggiSigla(src io.Reader) (string, error) {
	var sigla [4]byte
	if _, err := io.ReadFull(src, sigla[:]); err != nil {
		return "", err
	}
	return string(sigla[:]), nil
}
```

Con `"LIB1resto"` ottieni `"LIB1"`; con `"LI"` ottieni `io.ErrUnexpectedEOF`; con input vuoto ottieni `io.EOF`. Il contenuto della sigla va validato separatamente.

## Rifiutare una scheda oltre 64 KiB

Import: `errors`, `io` (Go 1.16+ per `io.ReadAll`). Leggi **un byte in più** del massimo accettato: con il solo limite di 64 KiB una scheda esatta e una più lunga restituirebbero lo stesso numero di byte.

```go
const maxScheda = 64 * 1024

var ErrSchedaTroppoGrande = errors.New("scheda oltre 64 KiB")

func leggiScheda(src io.Reader) ([]byte, error) {
	dati, err := io.ReadAll(io.LimitReader(src, maxScheda+1))
	if err != nil {
		return nil, err
	}
	if len(dati) > maxScheda {
		return nil, ErrSchedaTroppoGrande
	}
	return dati, nil
}
```

La ricetta accetta anche una scheda vuota. Il limite è in byte e riguarda **un intero documento**: l'input deve avere una fine riconoscibile. Non usarla per separare messaggi consecutivi sulla stessa connessione, perché il byte di verifica potrebbe appartenere al messaggio successivo.

## Collegamenti

- [[Programmazione/Go/Pagine/Leggere e scrivere flussi di byte in Go|Teoria: letture parziali, EOF ed errori di scrittura]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Chiudere le risorse con defer|Copiare un file e gestire anche l'errore di chiusura]]

## Fonti

- [Go: io.Copy](https://pkg.go.dev/io#Copy), [io.ReadFull](https://pkg.go.dev/io#ReadFull) e [io.LimitReader](https://pkg.go.dev/io#LimitReader).
