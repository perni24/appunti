---
date: 2026-11-30
title: "Test tabellari, esempi e fuzzing in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, test, fuzzing]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Gestione e wrapping degli errori in Go|Gestione e wrapping degli errori in Go]]"
related: []
---

# Test tabellari, esempi e fuzzing in Go

## Sintesi

Un test tabellare fissa risultati precisi; un `Example` rende eseguibile un esempio della documentazione; il fuzzing cerca input nuovi per controllare una **proprietà**. Sono verifiche complementari: un parser che rifiutasse tutto potrebbe superare una proprietà verificata solo per gli input accettati. Ecco perché servono anche esempi di successo noti.

## Esempio: leggere il numero di ripiano

In `ripiano.go` il contratto accetta da una a due cifre decimali ASCII e un valore da 1 a 99. Non accetta spazi né segni; `"07"` vale 7.

```go
package catalogo

import (
	"errors"
	"strconv"
)

var ErrRipiano = errors.New("ripiano non valido")

func LeggiRipiano(s string) (int, error) {
	if len(s) < 1 || len(s) > 2 {
		return 0, ErrRipiano
	}
	for i := 0; i < len(s); i++ {
		if s[i] < '0' || s[i] > '9' {
			return 0, ErrRipiano
		}
	}
	n, _ := strconv.Atoi(s)
	if n == 0 {
		return 0, ErrRipiano
	}
	return n, nil
}
```

La conversione non può fallire dopo i controlli sulla lunghezza e sulle cifre. In `ripiano_test.go`:

```go
package catalogo

import (
	"errors"
	"fmt"
	"strconv"
	"testing"
)

func TestLeggiRipiano(t *testing.T) {
	for _, tc := range []struct {
		nome, input string
		voglio      int
		err         error
	}{
		{"minimo", "1", 1, nil}, {"massimo", "99", 99, nil},
		{"zero iniziale", "07", 7, nil}, {"zero", "0", 0, ErrRipiano},
		{"troppo lungo", "100", 0, ErrRipiano}, {"segno", "+2", 0, ErrRipiano},
	} {
		t.Run(tc.nome, func(t *testing.T) {
			n, err := LeggiRipiano(tc.input)
			if n != tc.voglio || !errors.Is(err, tc.err) {
				t.Fatalf("input=%q: n=%d, err=%v", tc.input, n, err)
			}
		})
	}
}

func ExampleLeggiRipiano() {
	n, err := LeggiRipiano("07")
	fmt.Println(n, err)
	// Output: 7 <nil>
}

func FuzzLeggiRipiano(f *testing.F) {
	for _, seed := range []string{"", "07", "99", " 2", "è"} {
		f.Add(seed)
	}
	f.Fuzz(func(t *testing.T, s string) {
		n, err := LeggiRipiano(s)
		if err != nil {
			if !errors.Is(err, ErrRipiano) {
				t.Fatalf("errore inatteso: %v", err)
			}
			return
		}
		m, err := LeggiRipiano(strconv.Itoa(n))
		if n < 1 || n > 99 || m != n || err != nil {
			t.Fatalf("%q: n=%d, rilettura=%d, err=%v", s, n, m, err)
		}
	})
}
```

## Eseguire la verifica giusta

Esegui casi tabellari, confronto dell'output dell'esempio e corpus iniziale. `go test` da solo non avvia la generazione di nuovi input:

```sh
go test ./...
```

Isola un sottotest per nome:

```sh
go test -v -run '^TestLeggiRipiano$/^massimo$' .
```

Avvia una campagna limitata nella directory del package:

```sh
go test -fuzz '^FuzzLeggiRipiano$' -fuzztime 3s .
```

Se emerge un input che rompe la proprietà, Go prova a ridurlo e registra il caso riproducibile in `testdata/fuzz/FuzzLeggiRipiano/`. Comprendi il difetto, conserva quel caso come regressione e riesegui la suite. Il fuzz target deve essere deterministico e indipendente dagli input precedenti. Tre secondi senza fallimenti sono una prova limitata, non la dimostrazione che ogni input sia corretto.

## Collegamenti

- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Scrivere test tabellari|Promemoria: costruire una tabella di casi e isolare un fallimento]]
- [[Programmazione/Go/Pagine/Benchmark, profiling e distribuzione in Go|Distinguere la correttezza dalle misure di costo]]

## Fonti

- [Libreria standard: test, sottotest ed esempi](https://pkg.go.dev/testing)
- [Go: fuzzing, corpus e riproduzione dei fallimenti](https://go.dev/doc/security/fuzz/)
