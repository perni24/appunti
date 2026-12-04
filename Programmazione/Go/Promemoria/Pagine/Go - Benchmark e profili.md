---
date: 2026-11-30
title: "Go - Benchmark e profili"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, benchmark, profiling]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Benchmark, profiling e distribuzione in Go|Benchmark, profiling e distribuzione in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Comandi di test|Go - Comandi di test]]"
---

# Go - Benchmark e profili

Lavora nel package che contiene `BenchmarkRiga` della [[Programmazione/Go/Pagine/Benchmark, profiling e distribuzione in Go|nota di esempio]] (Go 1.24+ per `b.Loop`). Sostituisci il nome del benchmark per usare i comandi nel tuo progetto.

## Quanto costa una chiamata?

**Ripeti la misura tre volte.** Il filtro `-run '^$'` esclude i normali test: eseguili separatamente. Confronta la stessa riga (8 oppure 256 titoli) tra due versioni sulla stessa macchina.

```sh
go test -run '^$' -bench '^BenchmarkRiga$' -benchmem -count=3 -benchtime=200ms .
```

- `ns/op`: tempo medio per operazione.
- `B/op` e `allocs/op`: byte e numero di allocazioni heap per operazione, in media. Non indicano la memoria ancora occupata a fine prova.

## Dove si concentra il costo?

**Raccogli i profili** solo per il caso da 256 titoli. Il comando scrive i due profili e conserva il binario di test; usa una directory di lavoro dove gli omonimi possano essere sovrascritti.

```sh
go test -run '^$' -bench '^BenchmarkRiga$/^256$' -benchtime=2s -cpuprofile=cpu.pprof -memprofile=mem.pprof .
```

**CPU:** leggi `flat` per il tempo campionato nella funzione stessa, `cum` per includere anche le funzioni chiamate. Non è una misura del tempo trascorso in attesa.

```sh
go tool pprof -top cpu.pprof
```

**Memoria:** `alloc_space` stima tutti i byte allocati, anche se poi liberati. Per cercare quelli ancora in uso scegli `inuse_space`. Il profilo riguarda il processo di test, non soltanto il ciclo cronometrato.

```sh
go tool pprof -top -sample_index=alloc_space mem.pprof
```

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Distinguere allocazioni e memoria trattenuta|Ricetta: due profili heap per lo stesso import]]
- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Benchmark, profiling e distribuzione in Go|Sorgenti del benchmark e criteri di confronto]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Comandi di test|Test di correttezza e copertura]]

## Fonti

- [Go: flag di test e benchmark](https://pkg.go.dev/cmd/go#hdr-Testing_flags)
- [Go: diagnostica e scelta del profilo](https://go.dev/doc/diagnostics)
