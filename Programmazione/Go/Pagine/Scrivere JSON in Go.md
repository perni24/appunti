---
date: 2026-12-01
title: "Scrivere JSON in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, json, dati]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Struct e puntatori in Go|Struct e puntatori in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Esportare documenti e righe JSON|Go - Esportare documenti e righe JSON]]"
---

# Scrivere JSON in Go

## Sintesi

Prima di serializzare una scheda, decidi cosa deve poter distinguere chi la riceve. «Non aggiornare le copie» e «imposta le copie a zero» non sono la stessa richiesta. Il tipo del campo e il suo tag determinano se nel documento comparirà una chiave e quale valore avrà. Gli esempi usano il package standard `encoding/json`, non `encoding/json/v2`.

## Byte o writer?

| Obiettivo | API | Risultato |
| --- | --- | --- |
| Ottenere il documento prima di inviarlo | `json.Marshal(v)` | Restituisce `[]byte` ed errore. Non aggiunge un ritorno a capo. Utile se devi controllare che la codifica riesca prima di inviare gli header HTTP. |
| Produrre un documento leggibile | `json.MarshalIndent(v, "", "  ")` | Restituisce i byte indentati. Cambia la formattazione, non il significato dei dati. |
| Scrivere su un file, un buffer o una risposta HTTP | `json.NewEncoder(w).Encode(v)` | Scrive **un valore** seguito da LF. L'errore può venire dal valore o dal writer. Due chiamate producono due valori consecutivi, non un array. |

## Esempio: non perdere lo zero

```go
package main

import (
	"encoding/json"
	"fmt"
	"log"
)

type Aggiornamento struct {
	Copie       *int     `json:"copie,omitempty"`
	Etichette   []string `json:"etichette"`
	NotaInterna string   `json:"-"`
}

func main() {
	zero := 0
	for _, v := range []Aggiornamento{
		{NotaInterna: "in revisione"},
		{Copie: &zero, Etichette: []string{}},
	} {
		dati, err := json.Marshal(v)
		if err != nil {
			log.Fatal(err)
		}
		fmt.Println(string(dati))
	}
}
```

```text
{"etichette":null}
{"copie":0,"etichette":[]}
```

Nel primo caso `Copie` è un puntatore nullo: `omitempty` omette la chiave. Nel secondo il puntatore esiste, quindi viene scritto il suo contenuto, anche se vale zero. Con un campo `int` e lo stesso tag i due casi non sarebbero distinguibili. Per `Etichette` non c'è omissione: una slice nil diventa `null`, una slice vuota ma inizializzata diventa `[]`. `NotaInterna` non viene mai serializzata. Il ritorno a capo visibile dopo ciascun documento è aggiunto da `Println`.

## Scegliere il tag in base al contratto

- **Chiave sempre presente:** usa il nome senza opzioni, per esempio `json:"copie"`. Il valore Go decide tra numero e `null` se il campo è un puntatore.
- **Omettere i valori vuoti:** in `encoding/json`, `omitempty` omette anche `false`, gli zeri numerici e le stringhe, mappe o slice di lunghezza zero. Non usarlo per una lista che deve sempre comparire, anche quando è vuota.
- **Omettere il valore zero del tipo:** da **Go 1.24**, `omitzero` considera il metodo `IsZero() bool` del tipo, se disponibile, altrimenti il valore zero Go. Per esempio omette una `time.Time` zero; `omitempty` da solo non lo fa. Su `[]string`, `omitzero` omette una slice nil ma **mantiene** una slice vuota inizializzata come `[]`.
- **Servono tre stati per la stessa chiave?** Con il solo `*int` e `omitempty` puoi produrre chiave assente oppure numero, ma non `null` esplicito. Tieni separati presenza e valore: il promemoria mostra come costruire tutti e tre i documenti.

## Errori da non ignorare

Un valore come `math.NaN()` non ha una rappresentazione numerica JSON: gestisci l'errore prima di dichiarare riuscita l'esportazione. Se scrivi più record su un writer e un record successivo fallisce, quelli precedenti non vengono ritirati. Se il destinatario vuole **un unico documento**, serializza la collezione come array; usa un valore per riga solo quando il formato concordato è JSON Lines.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Esportare documenti e righe JSON|Ricette: tre stati, catalogo vuoto e JSON Lines]]
- [[Programmazione/Go/Pagine/Decodificare JSON in Go|Come il destinatario interpreta campi mancanti, null e numeri]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Richieste HTTP e risposte JSON|Scrivere una risposta HTTP e impostarne il Content-Type]]

## Fonti

- [Go: regole di Marshal e tag dei campi](https://pkg.go.dev/encoding/json#Marshal), [Encoder.Encode](https://pkg.go.dev/encoding/json#Encoder.Encode).
- [Go 1.24: introduzione di omitzero](https://go.dev/doc/go1.24#encodingjsonpkgencodingjson).
