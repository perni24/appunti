---
date: 2026-11-30
title: "Go - Convertire interi e testo"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: base
tags: [go, promemoria, conversioni, strconv]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Variabili, costanti e tipi di base in Go|Variabili, costanti e tipi di base in Go]]"
  - "[[Programmazione/Go/Pagine/Gestione e wrapping degli errori in Go|Gestione e wrapping degli errori in Go]]"
---

# Go - Convertire interi e testo

Per un `int` decimale con segno usa `n, err := strconv.Atoi(s)`. Se il campo ha limiti precisi, specifica base e numero di bit nel parser: convertire a un tipo più piccolo **dopo** il parsing non verifica l'intervallo.

## Leggere una quantità decimale da 0 a 65535

Funzione di package, con `fmt` e `strconv`. `ParseUint` restituisce un `uint64`; con `bitSize = 16` il passaggio a `uint16` è valido solo dopo aver escluso l'errore.

```go
func leggiCopie(s string) (uint16, error) {
	n, err := strconv.ParseUint(s, 10, 16)
	if err != nil {
		return 0, fmt.Errorf("copie %q: %w", s, err)
	}
	return uint16(n), nil
}
```

Con base 10, `"010"` vale dieci. Questo contratto accetta lo zero, ma non segni, spazi o prefissi come `0x`. Non usare il numero restituito se `err != nil`.

## Distinguere testo non valido e valore troppo grande

Dentro una funzione, con `errors`, `fmt` e `strconv`; `input` è la stringa da verificare. `errors.Is` riconosce la causa anche dopo il wrapping con `%w`.

```go
n, err := leggiCopie(input)
switch {
case err == nil:
	fmt.Println(n)
case errors.Is(err, strconv.ErrSyntax):
	fmt.Println("formato non valido")
case errors.Is(err, strconv.ErrRange):
	fmt.Println("quantità fuori intervallo")
default:
	fmt.Println(err)
}
```

Per esempio, `"-1"` non ha la sintassi di un intero senza segno; `"65536"` ha la sintassi giusta ma non entra in 16 bit.

## Tornare alle cifre decimali

Dentro una funzione, con `fmt` e `strconv`. `Itoa` accetta un `int`; per un intero senza segno usa `FormatUint`. Il formato decimale non conserva gli zeri iniziali del testo originale.

```go
var copie uint16 = 10
fmt.Println(strconv.FormatUint(uint64(copie), 10)) // 10
fmt.Println(strconv.Itoa(-12))                     // -12
```

Non usare `string(65)` per ottenere `"65"`: ottieni `"A"`, il carattere con quel punto di codice.

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Variabili, costanti e tipi di base in Go|Teoria: tipo del valore e conversioni numeriche]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Gestione degli errori|Conservare e riconoscere una causa]]

## Fonti

- [Libreria standard: strconv.ParseUint](https://pkg.go.dev/strconv#ParseUint)
- [Libreria standard: strconv e conversioni decimali](https://pkg.go.dev/strconv)
