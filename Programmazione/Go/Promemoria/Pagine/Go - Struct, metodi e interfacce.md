---
date: 2026-11-30
title: "Go - Struct, metodi e interfacce"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, interfacce]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Struct e puntatori in Go|Struct e puntatori in Go]]"
  - "[[Programmazione/Go/Pagine/Metodi, receiver e interfacce in Go|Metodi, receiver e interfacce in Go]]"
---

# Go - Struct, metodi e interfacce

## Modificare il valore originale

A livello di package. Il receiver `*Scorta` permette al chiamante di osservare il decremento.

```go
type Scorta struct{ Copie int }

func (s *Scorta) Presta() bool {
	if s.Copie <= 0 {
		return false
	}
	s.Copie--
	return true
}
```

## Verificare un contratto anche dopo l'embedding

Nello stesso package. `Banco` incorpora la scorta per valore; `Presta` ha receiver puntatore. Le due assegnazioni verificano in compilazione quali puntatori soddisfano il contratto.

```go
type Prestatore interface {
	Presta() bool
}

var _ Prestatore = (*Scorta)(nil)

type Banco struct{ Scorta }

var _ Prestatore = (*Banco)(nil)
```

## Passare il puntatore all'interfaccia

Dentro una funzione, con `fmt` e le dichiarazioni sopra:

```go
s := Scorta{Copie: 1}
var p Prestatore = &s
fmt.Println(p.Presta()) // true
fmt.Println(s.Copie)    // 0

b := Banco{Scorta: Scorta{Copie: 2}}
var banco Prestatore = &b
ok := banco.Presta()
fmt.Println(ok, b.Copie) // true 1
```

Se `s.Presta()` compila ma `var p Prestatore = s` no, controlla il receiver: il metodo è di `*Scorta`. Il controllo di compilazione non rende sicura una chiamata su un puntatore `nil`.

## Collegamenti

- [[Programmazione/Go/Pagine/Embedding e composizione di struct in Go|Embedding o campo con nome: cosa diventa pubblico]]
- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Struct e puntatori in Go|Struct e puntatori in Go]]
- [[Programmazione/Go/Pagine/Metodi, receiver e interfacce in Go|Metodi, receiver e interfacce in Go]]

## Fonti

- [Specifica Go: insiemi dei metodi](https://go.dev/ref/spec#Method_sets)
