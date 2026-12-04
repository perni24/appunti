---
date: 2026-11-30
title: "Go - Scrivere test tabellari"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, test]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Test tabellari, esempi e fuzzing in Go|Test tabellari, esempi e fuzzing in Go]]"
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Chiudere le risorse con defer|Chiudere le risorse con defer]]"
---

# Go - Scrivere test tabellari

Usa una riga per caso quando l'operazione è la stessa e cambiano input e risultati attesi. Qui si verifica `concatena`: se manca il secondo file, deve restituire un errore **senza perdere il testo del primo** né copiare il terzo.

## Preparare i casi e confrontare i risultati

Metti `concatena_test.go` accanto a `copiaUno` e `concatena` del [[Programmazione/Go/Promemoria/Pagine/Go - Chiudere le risorse con defer|promemoria sui file]]. Usa lo stesso nome di package (qui `risorse`). `fstest.MapFS` fornisce i file di prova in memoria.

```go
package risorse

import (
	"errors"
	"io/fs"
	"strings"
	"testing"
	"testing/fstest"
)

func TestConcatena(t *testing.T) {
	file := fstest.MapFS{"a": {Data: []byte("A")}, "b": {Data: []byte("B")}}
	casi := []struct {
		nome  string
		input []string
		testo string
		causa error
	}{
		{"nessun_file", nil, "", nil},
		{"ordine", []string{"b", "a"}, "BA", nil},
		{"manca_il_secondo", []string{"a", "assente", "b"}, "A", fs.ErrNotExist},
	}
	for _, tc := range casi {
		t.Run(tc.nome, func(t *testing.T) {
			var dst strings.Builder
			err := concatena(file, tc.input, &dst)
			if dst.String() != tc.testo || !errors.Is(err, tc.causa) {
				t.Fatalf("testo=%q, errore=%v; attesi %q, %v",
					dst.String(), err, tc.testo, tc.causa)
			}
		})
	}
}
```

Il buffer nasce nel sottotest: ogni riga parte da zero. `errors.Is(err, fs.ErrNotExist)` riconosce la causa anche se l'errore contiene il nome del file; con causa attesa `nil` il controllo richiede invece che non ci sia alcun errore.

## Ripetere solo il caso che fallisce

Dalla directory del package, controlla nell'output che sia eseguito proprio `TestConcatena/manca_il_secondo`:

```sh
go test -v -run '^TestConcatena$/^manca_il_secondo$' .
```

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Test tabellari, esempi e fuzzing in Go|Teoria: quando preferire casi noti, esempi o fuzzing]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Comandi di test|Comandi per eseguire la suite e misurare la copertura]]

## Fonti

- [Go: sottotest con T.Run](https://go.dev/blog/subtests)
- [Libreria standard: fstest.MapFS](https://pkg.go.dev/testing/fstest#MapFS)
