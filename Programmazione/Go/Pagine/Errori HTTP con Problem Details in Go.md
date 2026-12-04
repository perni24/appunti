---
date: 2026-12-01
title: "Errori HTTP con Problem Details in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, http, json, errori]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Ricevere JSON in un endpoint HTTP in Go|Ricevere JSON in un endpoint HTTP in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Scrivere e leggere Problem Details|Go - Scrivere e leggere Problem Details]]"
---

# Errori HTTP con Problem Details in Go

## Sintesi

Il catalogo restituisce `415` sia a chi invia `text/plain` sia a chi comprime il JSON con `gzip`. Nel primo caso il client deve cambiare il tipo dichiarato; nel secondo deve inviare il corpo senza comprimerlo. **Lo stato HTTP descrive la categoria, il campo `type` identifica il problema specifico.** Con Problem Details il client non deve cercare la parola «compresso» in un messaggio che domani potrebbe essere tradotto.

## Leggere una risposta

Per una scheda con formato errato il server invia HTTP `415`, `Content-Type: application/problem+json` e l'header di risposta `Accept: application/json`. Quest'ultimo indica il tipo di **richiesta** ammesso dall'endpoint; non descrive il corpo di errore.

```json
{
  "type": "https://catalogo.example/problemi/tipo-contenuto",
  "title": "richiesto application/json",
  "status": 415
}
```

| Campo | A cosa serve |
| --- | --- |
| `type` | Identifica una categoria con un riferimento URI. Per i tipi di questa API si confronta l'URI assoluto completo, senza aprirlo. Se manca, il tipo predefinito è `about:blank`: nessuna informazione aggiuntiva rispetto allo stato. |
| `title` | Etichetta leggibile del tipo. Può cambiare lingua; non usarla come codice. |
| `status` | Se il server lo include, deve coincidere con lo stato che invia. Per decidere come gestire la risposta HTTP ricevuta, il nostro client usa `resp.StatusCode`, anche se un intermediario ha alterato la risposta. |
| `detail` | Spiegazione facoltativa di questo caso per la persona che deve correggerlo. Un client non deve estrarne dati con un parser. |
| `instance` | Riferimento URI facoltativo a questa singola occorrenza. Non è il tipo di errore e non deve contenere segreti o dati privati. |

Le URI sotto `catalogo.example` sono illustrative. Per un'API reale scegli identificatori stabili sotto il tuo controllo e documentali. Puoi aggiungere campi specifici di un tipo: un client che non conosce un'estensione la ignora. Per questo la validazione stretta dei campi della **scheda in ingresso** non va riusata pari pari per leggere il **problema in uscita**.

## Esempio: stesso stato, due correzioni

Usa il modulo Go 1.22+ della [[Programmazione/Go/Pagine/Ricevere JSON in un endpoint HTTP in Go|nota sulla POST JSON]]: conserva `handler.go` e `scheda.go`, aggiungi i due file del [[Programmazione/Go/Promemoria/Pagine/Go - Scrivere e leggere Problem Details|promemoria Problem Details]] e usa questo `main.go` al posto del precedente. Le richieste attraversano il router in memoria.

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
	mux.HandleFunc("POST /schede/verifica", verificaConProblemi)
	for _, caso := range []struct{ tipo, codifica string }{
		{"text/plain", ""}, {"application/json", "gzip"}, {"application/json", ""},
	} {
		r := httptest.NewRequest("POST", "/schede/verifica", strings.NewReader(`{"id":42,"copie":0}`))
		r.Header.Set("Content-Type", caso.tipo)
		if caso.codifica != "" {
			r.Header.Set("Content-Encoding", caso.codifica)
		}
		w := httptest.NewRecorder()
		mux.ServeHTTP(w, r)
		resp := w.Result()
		fmt.Printf("%d: %s\n", resp.StatusCode, azioneScheda(resp))
		resp.Body.Close()
	}
}
```

Con `go run .` ottieni:

```text
415: invia application/json
415: invia il corpo senza compressione
204: scheda valida
```

Nel secondo caso basta dichiarare la codifica per riprodurre il rifiuto: l'handler controlla gli header **prima** di leggere il body. La variante cambia solo il formato degli errori; non allenta il limite dei byte, non accetta nuovi formati e non aggiunge un corpo al successo `204`.

## Cosa fare quando il corpo non aiuta

Un proxy può restituire HTML, oppure un'altra versione del server può inviare un tipo sconosciuto. Il client conserva lo stato HTTP e mostra un errore generico; non interpreta HTML come JSON e non scarica automaticamente la URI `type`. Sul server manda solo informazioni utili a correggere la richiesta: dettagli di database, stack trace e corpo originale restano fuori dalla risposta.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Scrivere e leggere Problem Details|Scrivere la risposta e decidere l'azione nel client]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Validare un body JSON HTTP|Controlli condivisi con la variante in testo semplice]]
- [[Programmazione/Go/Pagine/Middleware HTTP e log per richiesta in Go|Correlare la diagnostica interna alla richiesta]]

## Fonti

- [RFC 9457, campi ed estensioni di Problem Details](https://www.rfc-editor.org/rfc/rfc9457.html#section-3) e [definizione dei tipi di problema](https://www.rfc-editor.org/rfc/rfc9457.html#section-4).
