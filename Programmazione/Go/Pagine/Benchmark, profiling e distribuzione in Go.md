---
date: 2026-11-30
title: "Benchmark, profiling e distribuzione in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, benchmark, profiling, distribuzione]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/CLI con flag, stream e codici di uscita in Go|CLI con flag, stream e codici di uscita in Go]]"
  - "[[Programmazione/Go/Pagine/Test tabellari, esempi e fuzzing in Go|Test tabellari, esempi e fuzzing in Go]]"
related: []
---

# Benchmark, profiling e distribuzione in Go

## Sintesi

Un **benchmark** misura il costo di un'operazione ripetuta. Un **profilo** aiuta a capire *dove* il processo spende tempo o alloca memoria. Nessuno dei due dimostra che il risultato sia corretto: prima verifica il comportamento, poi misura, infine distribuisci il binario costruito per la piattaforma prevista.

## Esempio: unire i titoli per una riga del catalogo

In un modulo con Go 1.24 o successivo (per `b.Loop`), crea `main.go`:

```go
package main

import (
	"fmt"
	"os"
	"strings"
)

func riga(titoli []string) string {
	return strings.Join(titoli, " | ")
}

func main() {
	fmt.Println(riga(os.Args[1:]))
}
```

In `riga_test.go` confronta due carichi e prepara i dati **prima** della parte misurata:

```go
package main

import (
	"strconv"
	"testing"
)

func TestRiga(t *testing.T) {
	if s := riga([]string{"Reti", "Rust"}); s != "Reti | Rust" {
		t.Fatalf("riga: %q", s)
	}
}

func BenchmarkRiga(b *testing.B) {
	for _, n := range []int{8, 256} {
		b.Run(strconv.Itoa(n), func(b *testing.B) {
			titoli := make([]string, n)
			for i := range titoli {
				titoli[i] = "Reti"
			}
			b.ReportAllocs()
			for b.Loop() {
				riga(titoli)
			}
		})
	}
}
```

Misura più campioni senza eseguire gli unit test in questa invocazione (eseguili separatamente):

```sh
go test -run '^$' -bench '^BenchmarkRiga$' -benchmem -count=5 .
```

Confronta lo **stesso** sottotest tra due versioni, sulla stessa macchina. `ns/op` è tempo per chiamata, `B/op` sono byte allocati in media e `allocs/op` il numero medio di allocazioni: passare da 8 a 256 titoli altera il lavoro per chiamata. Non fissare in CI un limite assoluto ricavato dal portatile.

## Dal numero alla causa

Raccogli profili per il carico più grande; usa una directory di lavoro locale perché il comando scrive profili e binario di test:

```sh
go test -run '^$' -bench '^BenchmarkRiga$/^256$' -benchtime=2s -cpuprofile=cpu.pprof -memprofile=mem.pprof .
```

Leggi dove si concentrano i campioni CPU. `flat` riguarda il tempo nella funzione, `cum` include le funzioni chiamate:

```sh
go tool pprof -top cpu.pprof
```

Per capire **chi alloca**, usa lo spazio allocato cumulativamente; per la memoria ancora trattenuta guarda invece `inuse_space`. Un profilo è campionato e riguarda l'intero processo di test, non solo le iterazioni cronometrate:

```sh
go tool pprof -top -sample_index=alloc_space mem.pprof
```

## Dal sorgente al binario

Per un progetto Go puro come questo, ecco una cross-compilazione da **shell POSIX** per Linux amd64, senza impostare variabili permanenti:

```sh
GOOS=linux GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -o catalogo-linux-amd64 .
```

Su altri sistemi puoi passare le stesse variabili al processo di build tramite il job CI. Per eseguire la CLI sul tuo sistema compila senza forzare il target (`go build .`). Un binario per un altro sistema non è automaticamente eseguibile sull'host di build. Con cgo, toolchain C e librerie per il target cambiano i requisiti: non disabilitarlo alla cieca.

Controlla le informazioni registrate nel file prima di distribuirlo:

```sh
go version -m catalogo-linux-amd64
```

In CI separa tre responsabilità: **verifica** con `go vet ./...` e `go test ./...`; **build** su una matrice esplicita di sistemi e architetture; **distribuzione** dell'artefatto con versione e target nel nome. Conserva `go.mod` e l'eventuale `go.sum`, specifica la versione di Go e prova almeno l'avvio del binario su un runner compatibile. Caricare un artefatto non equivale a pubblicare una release. I profili di diagnostica non sono parte del pacchetto da distribuire.

## Collegamenti

- [[Programmazione/Go/Pagine/Diagnosticare la memoria trattenuta in Go|Confronto fra spazio allocato e ancora vivo a parità di dati utili]]
- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Pagine/Test tabellari, esempi e fuzzing in Go|Test di correttezza]]
- [[Programmazione/GitHub/Pagine/Workflow per test, lint e build|Applicare la sequenza di verifica in GitHub Actions]]

## Fonti

- [Libreria standard: testing.B.Loop](https://pkg.go.dev/testing#B.Loop)
- [Go: diagnostica e tipi di profili](https://go.dev/doc/diagnostics)
- [Comando go: build e informazioni sul binario](https://pkg.go.dev/cmd/go)
