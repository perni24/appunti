---
date: 2026-11-30
title: "Go - Stringhe e UTF-8"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: base
tags: [go, promemoria, stringhe]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Stringhe, byte e rune in Go|Stringhe, byte e rune in Go]]"
---

# Go - Stringhe e UTF-8

## Separare una coppia al primo delimitatore

Dentro una funzione, con `fmt` e `strings`. `ok` distingue «nessun separatore» da «valore presente ma vuoto».

```go
chiave, valore, ok := strings.Cut("titolo=Reti=LAN", "=")
fmt.Println(chiave, valore, ok) // titolo Reti=LAN true
```

## Contare byte e leggere rune

Dentro una funzione, con `fmt` e `unicode/utf8`. L'indice di `range` è un offset in **byte**; il conteggio delle rune non è quello dei caratteri percepiti dall'utente.

```go
s := "èA"
fmt.Println(len(s), utf8.RuneCountInString(s)) // 3 2
for i, r := range s {
	fmt.Printf("%d:%c\n", i, r) // 0:è, poi 2:A
}
```

## Verificare l'input prima di trattarlo come testo

Dentro una funzione, con `fmt` e `unicode/utf8`. La conversione in `string` da sola non valida i byte.

```go
dati := []byte{0xff}
fmt.Println(utf8.Valid(dati)) // false
```

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Stringhe, byte e rune in Go|Stringhe, byte e rune in Go]]

## Fonti

- [Libreria standard: strings.Cut](https://pkg.go.dev/strings#Cut)
- [Libreria standard: unicode/utf8](https://pkg.go.dev/unicode/utf8)
