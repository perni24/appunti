---
date: 2026-12-01
title: "Ricevere JSON in un endpoint HTTP in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, http, json, validazione]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Servizi HTTP e JSON in Go|Servizi HTTP e JSON in Go]]"
  - "[[Programmazione/Go/Pagine/Decodificare JSON in Go|Decodificare JSON in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Validare un body JSON HTTP|Go - Validare un body JSON HTTP]]"
---

# Ricevere JSON in un endpoint HTTP in Go

## Sintesi

Un client invia una scheda con `POST /schede/verifica`. Se riceve `415`, cambiare il valore di un campo non risolve il problema: prima deve inviare una rappresentazione che il server sa leggere. Un `413` gli chiede invece di ridurre il corpo; un `400` di correggere il documento. L'endpoint **verifica soltanto**, non salva la scheda: il successo è `204 No Content`, senza corpo.

## Il contratto, in ordine

| Domanda | Regola di questo endpoint | Se non passa |
| --- | --- | --- |
| Il formato è supportato? | Un solo `Content-Type: application/json`; è ammesso il parametro `charset=utf-8`. Nessuna compressione. | `415`, prima di leggere il body. |
| Quanti byte arrivano? | Al massimo 1 KiB (1.024 byte), **inclusi** gli spazi dopo il JSON. | `413` se la lettura supera il limite; un corpo interrotto durante la lettura non equivale a un superamento. |
| È una scheda? | Un solo oggetto; `id` intero positivo e `copie` intero non negativo. Zero copie è valido, un campo mancante o sconosciuto no. | `400`, anche per corpo vuoto, coda non valida o secondo documento. |

L'ordine è una scelta dell'applicazione. Un corpo sovradimensionato marcato `text/plain` riceve `415`. Lo stesso corpo marcato `application/json` riceve `413`, anche se inizia con JSON malformato. Per garantire questa precedenza l'handler legge prima il piccolo corpo con un limite e lo decodifica solo dopo. Non è una strategia per importare file di grandi dimensioni.

## Esempio: quattro richieste senza aprire una porta

Usa un modulo Go 1.22+ per il routing per metodo. Prepara `handler.go` e `scheda.go` come indicato nel [[Programmazione/Go/Promemoria/Pagine/Go - Validare un body JSON HTTP|promemoria dell'handler]], poi aggiungi questo `main.go`. Il recorder conserva la risposta che riceverebbe il client.

```go
package main

import (
	"fmt"
	"net/http"
	"net/http/httptest"
	"strings"
)

func main() {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /schede/verifica", verificaScheda)
	const valida = `{"id":42,"copie":0}`
	for _, caso := range []struct{ nome, tipo, corpo string }{
		{"zero copie", "application/json; charset=utf-8", valida},
		{"JSON incompleto", "application/json", `{"id":`},
		{"troppi byte", "application/json", valida + strings.Repeat(" ", 1024)},
		{"tipo errato", "text/plain", valida},
	} {
		r := httptest.NewRequest(http.MethodPost, "/schede/verifica", strings.NewReader(caso.corpo))
		r.Header.Set("Content-Type", caso.tipo)
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		fmt.Printf("%s: %d\n", caso.nome, w.Code)
	}
}
```

Esegui dalla directory del modulo:

```sh
go run .
```

Risultato:

```text
zero copie: 204
JSON incompleto: 400
troppi byte: 413
tipo errato: 415
```

## Errori da evitare

- **Fidarsi di `Content-Length`.** La lunghezza può essere sconosciuta. Il limite va applicato al lettore del corpo: un prefisso valido non rende accettabile il resto.
- **Confondere `Content-Type` e `Accept`.** Il primo descrive il corpo inviato; il secondo dice quali formati di risposta accetta il client. Inviare solo `Accept: application/json` qui non basta.
- **Scambiare `400` per una regola universale sui campi.** Questo endpoint raggruppa sintassi errata e dati non conformi sotto `400`. Altre API distinguono con `422` i documenti sintatticamente validi ma non elaborabili: è una decisione da documentare.
- **Promettere più del decoder.** La ricetta rifiuta i campi sconosciuti ma usa il normale abbinamento dei nomi di `encoding/json`, anche senza distinguere le maiuscole. Non rileva le chiavi duplicate.

## Collegamenti

- [[Programmazione/Go/Pagine/Errori HTTP con Problem Details in Go|Restituire errori JSON senza cambiare i controlli in ingresso]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Validare un body JSON HTTP|Handler copiabile: formato, byte e documento]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Validare un documento JSON|Validare un solo documento e i campi della scheda]]
- [[Programmazione/Go/Pagine/Servizi HTTP e JSON in Go|Stato, header e corpo nel contratto HTTP]]

## Fonti

- [Go: http.MaxBytesReader](https://pkg.go.dev/net/http#MaxBytesReader) e [mime.ParseMediaType](https://pkg.go.dev/mime#ParseMediaType).
- HTTP Semantics: [400 Bad Request](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.1), [413 Content Too Large](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.14), [415 Unsupported Media Type](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.16) e [422 Unprocessable Content](https://www.rfc-editor.org/rfc/rfc9110.html#section-15.5.21).
