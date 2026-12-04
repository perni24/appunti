---
date: 2026-12-01
title: "Retry-After nei client HTTP in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, http, retry, context]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Servizi HTTP e JSON in Go|Servizi HTTP e JSON in Go]]"
  - "[[Programmazione/Go/Pagine/Retry con backoff e cancellazione in Go|Retry con backoff e cancellazione in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Rispettare Retry-After in una GET|Go - Rispettare Retry-After in una GET]]"
---

# Retry-After nei client HTTP in Go

## Sintesi

Il catalogo risponde `429 Too Many Requests` e chiede di aspettare 10 secondi. Alla tua CLI ne restano 3. **Non ridurre l'attesa a 3 secondi:** invieresti la richiesta prima del tempo indicato. Restituisci invece il `429` al chiamante, che può mostrare il problema o programmare una lettura successiva.

## Come leggere il campo

`Retry-After: 10` indica dieci secondi **dalla ricezione della risposta**, non dall'invio della richiesta. In alternativa il valore può essere una data HTTP come `Tue, 01 Dec 2026 12:00:02 GMT`: calcola quanto manca a quell'istante. Per la data usa `http.ParseTime`, non un parser RFC 3339. Una data passata non impone un'attesa ulteriore; una data assoluta risente anche di un possibile disallineamento degli orologi.

Un `503 Service Unavailable` può indicare così quando il servizio prevede di tornare disponibile; un `429` può usarlo per segnalare quando riprovare dopo troppe richieste. In entrambi i casi il campo è facoltativo e non promette successo. Ha un significato anche nei redirect, ma seguire una nuova destinazione è un'altra decisione: la ricetta qui considera solo `429` e `503` ricevuti dal client.

## Esempio: decidere prima di aspettare

La politica scelta permette **una sola ripetizione di una GET**, con un minimo locale di 250 ms. Usa la pausa **maggiore** tra indicazione del server e minimo locale. Con risposta ricevuta alle 12:00:00 GMT e scadenza alle 12:00:03:

| Valore di `Retry-After` | Decisione | Perché |
| --- | --- | --- |
| `2` | Attendi 2 s | Il minimo del server è più lungo di quello locale. |
| `Tue, 01 Dec 2026 12:00:02 GMT` | Attendi 2 s | È lo stesso intervallo espresso come istante. |
| `0` oppure una data già passata | Attendi 250 ms | Il minimo locale evita una ripetizione immediata. |
| `3` oppure `10` | Restituisci la risposta | Dopo l'attesa non rimarrebbe tempo per la GET. |
| Assente, duplicato oppure `2s` | Restituisci la risposta | Questa politica richiede una sola indicazione interpretabile. |

Per provare il calcolo senza rete, affianca questo `main.go` al file del [[Programmazione/Go/Promemoria/Pagine/Go - Rispettare Retry-After in una GET|promemoria operativo]]. L'orologio è fisso: l'esempio non dorme.

```go
package main

import (
	"fmt"
	"net/http"
	"time"
)

func main() {
	ora := time.Date(2026, 12, 1, 12, 0, 0, 0, time.UTC)
	for _, valore := range []string{"2", "Tue, 01 Dec 2026 12:00:02 GMT", "0", "10"} {
		h := http.Header{"Retry-After": {valore}}
		pausa, ok := pausaRetry(h, ora, ora.Add(3*time.Second), 250*time.Millisecond)
		if !ok {
			fmt.Printf("%s: nessun retry\n", valore)
			continue
		}
		fmt.Printf("%s: attesa %s\n", valore, pausa)
	}
}
```

Output di `go run .`:

```text
2: attesa 2s
Tue, 01 Dec 2026 12:00:02 GMT: attesa 2s
0: attesa 250ms
10: nessun retry
```

## Errori comuni

- **Cercare il 429 in `err`.** Per `http.Client.Do` anche un 429 o un 503 è una risposta HTTP, non un errore di trasporto. Controlla `resp.StatusCode` e assegna a qualcuno la responsabilità di chiudere il body.
- **Applicare la stessa regola a una POST.** L'header suggerisce *quando*, non *se* sia sicuro ripetere l'operazione. Senza un contratto di idempotenza non usarlo per ripetere pagamenti o creazioni.
- **Dare un nuovo timeout a ogni tentativo.** Richiesta iniziale, pausa, seconda richiesta e lettura della risposta devono condividere il budget del chiamante. Il controllo prima del timer non garantisce che la seconda GET finisca: la scadenza rimane attiva anche dopo l'attesa.

## Collegamenti

- [[Programmazione/Go/Pagine/Rate limiting lato client in Go|Condividere la quota locale tra primo invio e retry]]
- [[Programmazione/Go/Pagine/Jitter nei retry in Go|Distanziare i client dopo il minimo indicato da Retry-After]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Rispettare Retry-After in una GET|Client copiabile: gestire stato, timer, cancellazione e body]]
- [[Programmazione/Go/Pagine/Retry con backoff e cancellazione in Go|Backoff locale e sicurezza della ripetizione]]
- [[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|Far rispettare una sola scadenza a tutta l'operazione]]

## Fonti

- [RFC 9110, §10.2.3: significato e formati di Retry-After](https://www.rfc-editor.org/rfc/rfc9110.html#section-10.2.3).
- [RFC 6585, §4: 429 Too Many Requests](https://www.rfc-editor.org/rfc/rfc6585.html#section-4).
- [Go: http.ParseTime](https://pkg.go.dev/net/http#ParseTime) e [contratto di http.Client.Do](https://pkg.go.dev/net/http#Client.Do).
