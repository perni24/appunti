---
date: 2026-11-28
title: "Stringhe, byte e rune in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: base
tags: [go, stringhe, unicode, utf8]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Condizioni, cicli e funzioni in Go|Condizioni, cicli e funzioni in Go]]"
related:
  - "[[Programmazione/Go/Pagine/Array e slice in Go|Array e slice in Go]]"
---

# Stringhe, byte e rune in Go

## Sintesi

Una `string` è una sequenza immutabile di byte e può anche contenere dati che non sono UTF-8 valido. Per controllare la dimensione di un messaggio usa `len(s)`; per attraversare il testo decodificando UTF-8 usa `range`. Una `rune` (alias di `int32`) rappresenta qui un punto di codice Unicode, non necessariamente un intero carattere percepito dal lettore.

## Esempio: dove comincia il punto esclamativo?

```go
package main

import (
	"fmt"
	"unicode/utf8"
)

func main() {
	s := "Aè!"
	fmt.Println("byte e rune:", len(s), utf8.RuneCountInString(s))
	for offset, r := range s {
		fmt.Printf("%d: %c (%U)\n", offset, r, r)
	}
	fmt.Printf("byte in posizione 1: %02X\n", s[1])
	fmt.Println("prefisso valido:", utf8.ValidString(s[:2]))
}
```

```text
byte e rune: 4 3
0: A (U+0041)
1: è (U+00E8)
3: ! (U+0021)
byte in posizione 1: C3
prefisso valido: false
```

`è` occupa i byte `C3 A8`. L'indice restituito da `range` è la **posizione in byte** del primo byte della rune: per questo il punto esclamativo comincia a 3, non a 2. `s[1]` restituisce un `byte` e `s[:2]` taglia la sequenza a metà. Lo slicing è consentito, ma il risultato non è testo UTF-8 valido.

## Scegliere l'unità corretta

- **Protocollo o file binario:** conta e taglia byte. Se l'interfaccia promette testo UTF-8, verifica il confine o usa `utf8.ValidString` sui dati ricevuti.
- **Iterazione sui punti di codice:** usa `range` senza creare una slice. Su una sequenza non valida restituisce `U+FFFD` e avanza di un byte; contare le rune non è un test di validità. Per indicizzare ripetutamente per punto di codice, `[]rune(s)` produce una slice decodificata.
- **Limite visibile all'utente:** `"è"` e `"e\u0300"` possono apparire identiche; la seconda forma contiene due punti di codice. Né `len` né il conteggio delle rune misurano in generale i grafemi. Go non normalizza automaticamente le stringhe prima del confronto.

## Collegamenti

- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Pagine/Array e slice in Go|Indicizzare una slice e distinguere elementi da byte]]

## Fonti

- [Go Blog: stringhe, byte e rune](https://go.dev/blog/strings)
- [Libreria standard: unicode/utf8](https://pkg.go.dev/unicode/utf8)
