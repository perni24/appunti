---
date: 2026-12-03
title: "Garbage collector e limiti di memoria in Go"
area: Programmazione
topic: Go
type: theory-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, runtime, memoria, gc]
aliases: ["GOGC e GOMEMLIMIT"]
prerequisites:
  - "[[Programmazione/Go/Pagine/Stack, heap ed escape analysis in Go|Stack, heap ed escape analysis in Go]]"
related:
  - "[[Programmazione/Go/Pagine/Diagnosticare la memoria trattenuta in Go|Diagnosticare la memoria trattenuta in Go]]"
---

# Garbage collector e limiti di memoria in Go

## Sintesi

Il garbage collector (GC) non può sapere che l'applicazione «ha finito» di usare un dato. Parte dalle **radici**, tra cui riferimenti globali e riferimenti vivi sugli stack delle goroutine, e segue i puntatori. Gli oggetti raggiungibili restano vivi. Un ciclo di oggetti che si riferiscono l'uno all'altro può essere recuperato se nessuna radice lo raggiunge.

Il runtime Go svolge gran parte del lavoro di marcatura mentre il programma prosegue, con brevi fasi di coordinamento che richiedono una pausa. Lo spazio degli oggetti irraggiungibili può poi essere riusato dall'allocatore. **Riusabile da Go non significa già restituito al sistema operativo**: l'RSS del processo non deve scendere appena rimuovi una voce da una cache.

## Due controlli con scopi diversi

| Controllo | Che cosa regola | Che cosa non promette |
|---|---|---|
| `GOGC` | La crescita obiettivo dell'heap rispetto al lavoro di scansione. A parità di carico, un valore più alto tende a lasciare più spazio tra i cicli e a consumare meno CPU per il GC. | Non è una percentuale della RAM della macchina né una soglia esatta alla quale il processo si ferma. |
| `GOMEMLIMIT` (Go 1.19+) | Un limite **morbido** alla memoria gestita dal runtime Go, non soltanto all'heap vivo. Può rendere il GC più frequente anche con un `GOGC` alto. | Non è un tetto all'RSS o alla memoria del container. Non copre, per esempio, la memoria allocata da una libreria C. |

Nel modello della guida Go, con il limite non vincolante, l'obiettivo è circa **heap vivo + (heap vivo + radici da scandire) × GOGC / 100**. Con 40 MiB vivi, 4 MiB di radici e `GOGC=100`, l'obiettivo è circa 84 MiB; con `GOGC=50` è circa 62 MiB. Sono obiettivi dell'heap, non previsioni dell'RSS. Il runtime può superare il limite morbido per evitare di spendere quasi tutto il tempo a raccogliere memoria che non può liberare.

## Esempio: leggere vivo e obiettivo

Questo `main.go` usa le metriche della libreria standard (per l'esempio usa Go 1.19+). Eseguilo con `go run .` in un modulo di prova. La raccolta forzata serve **solo qui** ad avere un ciclo completato da osservare.

```go
package main

import (
	"fmt"
	"runtime"
	"runtime/metrics"
)

func main() {
	campioni := []metrics.Sample{
		{Name: "/gc/heap/live:bytes"},
		{Name: "/gc/heap/goal:bytes"},
		{Name: "/gc/cycles/total:gc-cycles"},
	}
	runtime.GC()
	metrics.Read(campioni)
	for _, c := range campioni {
		if c.Value.Kind() != metrics.KindUint64 {
			panic("metrica non disponibile: " + c.Name)
		}
		fmt.Printf("%s = %d\n", c.Name, c.Value.Uint64())
	}
}
```

Il primo numero stima i byte di heap vivi marcati nell'ultimo ciclo; il secondo è l'obiettivo dell'heap; il terzo conta i cicli completati. **Non sommarli**: non sono tre componenti della memoria. In un servizio campiona durante un carico confrontabile, senza chiamare `runtime.GC()` a ogni lettura.

## Prima di cambiare un limite

Se il vivo continua a crescere a parità di lavoro, controlla prima cache, slice e goroutine che conservano dati. Se il vivo è stabile ma i cicli sono frequenti, guarda il tasso di allocazione e la CPU. Per scegliere `GOMEMLIMIT` in un container, lascia spazio al codice, alla memoria esterna al runtime e agli altri processi; verifica il risultato sotto carico. Impostarlo sotto l'insieme dei dati che devono restare vivi non risolve il problema.

## Collegamenti

- [[Programmazione/Go/Pagine/Diagnosticare la memoria trattenuta in Go|Un caso di memoria raggiungibile ma non più utile]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Distinguere allocazioni e memoria trattenuta|Quale profilo leggere per ciascun sintomo]]

## Fonti

- [Go: guida al garbage collector e al costo di un ciclo](https://go.dev/doc/gc-guide)
- [runtime/debug.SetMemoryLimit: perimetro del limite morbido](https://pkg.go.dev/runtime/debug#SetMemoryLimit)
- [runtime/metrics: significato e unità dei campioni](https://pkg.go.dev/runtime/metrics)
