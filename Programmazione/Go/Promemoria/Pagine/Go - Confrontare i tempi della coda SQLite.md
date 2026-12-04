---
date: 2026-12-02
title: "Go - Confrontare i tempi della coda SQLite"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, sqlite, benchmark]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Misurare una query SQLite in Go|Misurare una query SQLite in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Benchmark e profili|Go - Benchmark e profili]]"
---

# Go - Confrontare i tempi della coda SQLite

## Obiettivo

Misurare una lettura di **100 job su 10.000** con piano libero e con `NOT INDEXED`. Usa `supporto_test.go` e i cinque file SQL della [[Programmazione/Go/Pagine/Misurare una query SQLite in Go|nota sulla misura]]. Entrambe le varianti leggono tutte le colonne; nessuna stampa le righe nel ciclo cronometrato.

## Verificare prima di cronometrare

File `coda_test.go`:

```go
package main

import (
	"slices"
	"testing"
)

func TestStesseRighe(t *testing.T) {
	db := preparaCoda(t)
	a, err := leggiCoda(t.Context(), db, testoSQL(t, "coda.sql"))
	if err != nil {
		t.Fatal(err)
	}
	b, err := leggiCoda(t.Context(), db, testoSQL(t, "controllo.sql"))
	if err != nil {
		t.Fatal(err)
	}
	if len(a) != 100 || !slices.Equal(a, b) {
		t.Fatalf("risultati diversi o incompleti: libero=%d, senza indice=%d", len(a), len(b))
	}
}

func BenchmarkCoda(b *testing.B) {
	db := preparaCoda(b)
	for _, v := range []struct{ nome, file string }{
		{"libero", "coda.sql"}, {"senza_indice", "controllo.sql"},
	} {
		b.Run(v.nome, func(b *testing.B) {
			ctx, q := b.Context(), testoSQL(b, v.file)
			prima, err := leggiCoda(ctx, db, q)
			if err != nil || len(prima) != 100 {
				b.Fatalf("riscaldamento: righe=%d err=%v", len(prima), err)
			}
			var totale int64
			for b.Loop() {
				righe, err := leggiCoda(ctx, db, q)
				if err != nil {
					b.Fatal(err)
				}
				totale += int64(len(righe))
			}
			b.ReportMetric(float64(totale)/float64(b.N), "righe/op")
		})
	}
}
```

Esegui il test di equivalenza, compreso l'ordine:

```sh
go test -run '^TestStesseRighe$' -count=1 .
```

Poi raccogli cinque campioni per variante. Il primo `b.Loop()` azzera il timer: il riscaldamento non entra nei risultati.

```sh
go test -run '^$' -bench '^BenchmarkCoda$' -benchmem -benchtime=250ms -count=5 .
```

## Leggere l'output

- **Prima `righe/op`:** deve valere 100 in ciascun campione. Se non coincide, correggi il carico prima di confrontare i tempi.
- **Poi `ns/op`:** raggruppa le cinque letture di ogni variante, confronta mediane e dispersione. Per convertire in millisecondi dividi per 1.000.000; non interpretare `ns/op` come il tempo di una sola riga.
- **Se i risultati oscillano:** riduci il carico esterno, allunga `-benchtime` e ripeti anche invertendo l'ordine dei sotto-benchmark. Registra versione di Go e del driver, macchina, dimensione del catalogo e frazione attiva. Non scartare i campioni solo perché contraddicono l'aspettativa.

## Collegamenti

- [[Programmazione/Go/Pagine/Misurare una query SQLite in Go|Dati del confronto e limiti della misura]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Ispezionare il piano della coda SQLite|Controllare l'uso dell'indice sullo stesso catalogo]]

## Fonti

- [Go: confini del timer in B.Loop](https://pkg.go.dev/testing#B.Loop) e [metriche per operazione](https://pkg.go.dev/testing#B.ReportMetric).
