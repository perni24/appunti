---
date: 2026-12-01
title: "Asserzioni di tipo e type switch in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, tipi, interfacce]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Metodi, receiver e interfacce in Go|Metodi, receiver e interfacce in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Verificare il tipo di un valore|Go - Verificare il tipo di un valore]]"
---

# Asserzioni di tipo e type switch in Go

## Sintesi

Un parametro `x any` ha tipo **statico** `any`: il compilatore non può trattarlo come una stringa. Durante l'esecuzione può però contenere una stringa, un altro tipo concreto o nessun valore. L'asserzione `v, ok := x.(T)` verifica ciò che è già presente: **non converte** il dato.

| Domanda | Operazione | Cosa significa il risultato |
| --- | --- | --- |
| Il valore è esattamente di questo tipo concreto? | `s, ok := x.(string)` | Se il tipo dinamico è `string`, ottieni la stringa e `true`. Altrimenti ottieni `""` e `false`. |
| Il valore offre un comportamento aggiuntivo? | `s, ok := r.(io.Seeker)` | Se il tipo dinamico implementa l'interfaccia, puoi usare `s.Seek`; non serve conoscere il tipo concreto. |
| Devo distinguere più alternative? | `switch v := x.(type)` | Esegue il primo caso compatibile, oppure `default` se presente. |

L'operando a sinistra del punto deve avere tipo interfaccia, non essere direttamente un parametro di tipo. Se una mancata corrispondenza è normale, usa la forma a due risultati: con `v := x.(T)` il fallimento provoca un panic.

## Esempio: interpretare un campo del catalogo

Un codice ha la stessa rappresentazione di una stringa, ma ha un significato diverso. Anche «nessun dato» e «riferimento a una scheda mancante» devono produrre esiti distinti.

```go
package main

import "fmt"

type Codice string
type Scheda struct{ Titolo string }

func descrivi(x any) string {
	switch v := x.(type) {
	case nil:
		return "nessun dato"
	case Codice:
		return "codice: " + string(v)
	case string:
		return "testo: " + v
	case *Scheda:
		if v == nil {
			return "riferimento senza scheda"
		}
		return "scheda: " + v.Titolo
	default:
		return fmt.Sprintf("tipo non previsto: %T", v)
	}
}

func main() {
	var x any = Codice("A-42")
	s, ok := x.(string)
	fmt.Printf("come stringa: %q, %t\n", s, ok)

	var assente *Scheda
	for _, v := range []any{x, "A-42", nil, assente, &Scheda{"Reti"}, 42} {
		fmt.Println(descrivi(v))
	}
}
```

```text
come stringa: "", false
codice: A-42
testo: A-42
nessun dato
riferimento senza scheda
scheda: Reti
tipo non previsto: int
```

- `type Codice string` **definisce** un tipo distinto: l'asserzione a `string` fallisce. Dentro `case Codice`, invece, `string(v)` è una **conversione** esplicita. Con un alias (`type Codice = string`) non ci sarebbero due tipi da distinguere.
- `case nil` riconosce soltanto un'interfaccia priva di tipo dinamico. Il puntatore nullo ha comunque tipo dinamico `*Scheda`: entra in quel ramo, dove è necessario verificare `v == nil` prima di leggere un campo.

## Scegliere i casi

In `case *Scheda:` il tipo statico di `v` è `*Scheda`. In un caso raggruppato come `case string, Codice:` e nel `default`, `v` mantiene il tipo dell'interfaccia di partenza. Se più casi sono compatibili, conta l'ordine: per esempio, un `case io.Reader:` posto prima di `case *bytes.Buffer:` intercetta anche un buffer. Metti per primo il caso specifico se deve ricevere un trattamento diverso.

Non serve uno switch quando tutti i rami chiamerebbero lo stesso metodo: richiedi direttamente l'interfaccia che lo dichiara. E non usare `err.(*fs.PathError)` per cercare la causa di un errore avvolto con `%w`: l'asserzione esamina solo il valore esterno. Per cercare anche tra le cause usa `errors.As`.

## Collegamenti

- [[Programmazione/Go/Pagine/Tipi definiti e alias in Go|Quando due nomi identificano lo stesso tipo nel type switch]]
- [[Programmazione/Go/Pagine/Decodificare JSON in Go|Perché un numero JSON in una mappa non ha normalmente tipo int64]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Verificare il tipo di un valore|Ricette: campo dinamico, capacità opzionale e formati ammessi]]
- [[Programmazione/Go/Pagine/Metodi, receiver e interfacce in Go|Quali metodi rendono soddisfatta un'interfaccia]]
- [[Programmazione/Go/Pagine/Gestione e wrapping degli errori in Go|Cercare un errore tipizzato dopo il wrapping]]

## Fonti

- [Specifica Go: asserzioni di tipo](https://go.dev/ref/spec#Type_assertions) e [type switch](https://go.dev/ref/spec#Type_switches).
- [Go: errors.As e ricerca nell'albero degli errori](https://pkg.go.dev/errors#As).
