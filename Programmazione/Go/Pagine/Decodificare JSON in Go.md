---
date: 2026-12-01
title: "Decodificare JSON in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, json, dati]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Asserzioni di tipo e type switch in Go|Asserzioni di tipo e type switch in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Validare un documento JSON|Go - Validare un documento JSON]]"
---

# Decodificare JSON in Go

## Sintesi

Con `encoding/json` la scelta decisiva si fa **prima** di decodificare: in quale tipo Go devono finire i dati? Se il catalogo definisce un identificatore intero, dichiaralo come `int64`. Se i campi variano, una mappa è utile, ma devi ancora decidere come interpretare ciascun valore. Gli esempi si riferiscono al package `encoding/json`, non a `encoding/json/v2`.

| Cosa conosci del documento | Destinazione | Conseguenza |
| --- | --- | --- |
| Conosci nomi e tipi dei campi | Una struct con campi esportati e tag JSON | La libreria decodifica nei tipi dichiarati e segnala dati incompatibili, come una stringa al posto di un intero. |
| Le chiavi sono aperte e vuoi esaminare i valori | `map[string]any` | Oggetti, array e numeri diventano normalmente `map[string]any`, `[]any` e `float64`. Con `UseNumber()` i numeri rimangono `json.Number`. |
| Vuoi interpretare un campo solo dopo averne letto un altro | `json.RawMessage` come campo della struct o valore della mappa | Conservi il JSON di quel campo per una seconda decodifica nel tipo scelto. |

## Esempio: lo stesso ID, due risultati

```go
package main

import (
	"encoding/json"
	"fmt"
	"log"
)

func main() {
	dati := []byte(`{"id":9007199254740993}`)
	var scheda struct {
		ID int64 `json:"id"`
	}
	if err := json.Unmarshal(dati, &scheda); err != nil {
		log.Fatal(err)
	}
	var campi map[string]any
	if err := json.Unmarshal(dati, &campi); err != nil {
		log.Fatal(err)
	}
	n, ok := campi["id"].(float64)
	if !ok {
		log.Fatal("id non numerico")
	}
	fmt.Printf("struct: %d\n", scheda.ID)
	fmt.Printf("mappa:  %.0f\n", n)
}
```

```text
struct: 9007199254740993
mappa:  9007199254740992
```

`9007199254740993` è `2^53 + 1`: rientra in `int64`, ma non è rappresentabile esattamente da un `float64`. Il valore nella mappa è già stato arrotondato durante la decodifica: convertirlo a `int64` dopo non recupera il numero originale. Se non conosci prima lo schema, chiama `UseNumber()` sul decoder **prima di `Decode`**. Potrai leggere il testo del numero o chiamare `Int64()` e controllarne l'errore.

## Sintassi valida non significa scheda valida

- **Chiavi sconosciute.** Una struct ignora per impostazione predefinita i campi non riconosciuti: può essere utile a un client che deve tollerare future estensioni. Per un file di configurazione dove un refuso deve essere un errore, usa `DisallowUnknownFields()`. Questa opzione non rende obbligatori i campi, non vieta da sola le chiavi duplicate e non impone la stessa capitalizzazione dei tag.
- **Campo mancante, nullo o zero.** In una struct appena inizializzata, un campo `int` non distingue `{}`, `{"copie":null}` e `{"copie":0}`. Un campo `*int` distingue lo zero esplicito dagli altri due casi. Se anche assenza e `null` hanno significati diversi, in una `map[string]json.RawMessage` verifica prima la presenza della chiave, poi il valore.
- **Documento singolo o sequenza?** `Unmarshal` si aspetta un solo valore nei byte forniti. `Decoder.Decode` legge il prossimo valore dal flusso: un primo successo non esclude un secondo documento o testo finale non valido. Se il contratto prevede un solo documento, verifica che dopo il primo restino solo spazi JSON e la fine dell'input.
- **Destinazione parziale.** Non lavorare sulla scheda restituita da una decodifica fallita: alcuni campi potrebbero essere già stati assegnati. Decodifica in una variabile nuova e consegnala al chiamante solo dopo i controlli.

## Collegamenti

- [[Programmazione/Go/Pagine/Scrivere JSON in Go|Produrre campi assenti, nulli o valorizzati dalla parte di chi scrive]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Validare un documento JSON|Ricette: documento unico, campi noti e ID senza arrotondamento]]
- [[Programmazione/Go/Pagine/Asserzioni di tipo e type switch in Go|Estrarre un valore da una mappa eterogenea]]
- [[Programmazione/Go/Pagine/Servizi HTTP e JSON in Go|Controllare stato HTTP e contenuto della risposta separatamente]]

## Fonti

- [Go: regole di Unmarshal](https://pkg.go.dev/encoding/json#Unmarshal) e [decodifica differita con RawMessage](https://pkg.go.dev/encoding/json#RawMessage).
- [Go: DisallowUnknownFields](https://pkg.go.dev/encoding/json#Decoder.DisallowUnknownFields), [UseNumber](https://pkg.go.dev/encoding/json#Decoder.UseNumber) e [Number.Int64](https://pkg.go.dev/encoding/json#Number.Int64).
