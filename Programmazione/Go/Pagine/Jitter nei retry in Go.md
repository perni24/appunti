---
date: 2026-12-01
title: "Jitter nei retry in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, retry, backoff, jitter]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Retry con backoff e cancellazione in Go|Retry con backoff e cancellazione in Go]]"
related:
  - "[[Programmazione/Go/Pagine/Retry-After nei client HTTP in Go|Retry-After nei client HTTP in Go]]"
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Distribuire i tentativi con jitter|Go - Distribuire i tentativi con jitter]]"
---

# Jitter nei retry in Go

## Sintesi

Cento client consultano lo stesso catalogo e ricevono un errore nello stesso istante. Se tutti aspettano 200 ms, il catalogo riceverà un altro picco proprio mentre sta cercando di recuperare. Il *jitter* introduce una componente casuale nella pausa di ogni client. Riduce la sincronizzazione, ma non garantisce che due client non riprovino insieme. Non rende un'operazione sicura da ripetere e non sostituisce il limite ai tentativi.

## Quale parte della pausa può variare?

| Situazione | Pausa possibile | Esempio |
| --- | --- | --- |
| Backoff locale senza jitter | Esattamente la finestra del tentativo | Tutti aspettano 200 ms. |
| Backoff locale con *full jitter* | Da zero fino alla finestra, estremo superiore escluso | Con finestra di 200 ms sono possibili sia 15 ms sia 180 ms. |
| `Retry-After` con jitter aggiuntivo | Dal minimo concordato in su, mai prima | Con minimo di 2 s e finestra extra di 500 ms la pausa è fra 2 s inclusi e 2,5 s esclusi, se il budget lo permette. |

Nel **backoff locale**, a crescere è la finestra: per esempio 100, 200 e poi 400 ms. Estrai una nuova pausa a ogni ripetizione. La seconda pausa estratta può essere più corta della prima: il raddoppio riguarda il limite superiore, non l'estrazione precedente.

Con **`Retry-After`**, estrarre una pausa fra 0 e 2 s sarebbe invece sbagliato: quasi sempre partiresti prima del minimo. Nemmeno `max(2 s, casuale tra 0 e 500 ms)` distribuisce gli avvii: restituisce sempre 2 s. Qui la politica è **minimo + extra casuale**. Se restano 2,1 s, restringi soltanto la finestra extra a 100 ms; se restano 2 s o meno, restituisci la risposta senza un altro tentativo.

## Esempio: tre client ricevono lo stesso 503

I tre client ricevono `Retry-After: 2` nello stesso istante e hanno 4 s di budget residuo. Questo `main.go`, affiancato a `jitter.go` del [[Programmazione/Go/Promemoria/Pagine/Go - Distribuire i tentativi con jitter|promemoria]], usa tre estrazioni prestabilite per rendere leggibile il confronto. Non effettua richieste né attende.

```go
package main

import (
	"fmt"
	"time"
)

func main() {
	for client, quarto := range []time.Duration{0, 1, 3} {
		estrai := func(n time.Duration) time.Duration { return (n / 4) * quarto }
		pausa, ok := pausaConJitter(2*time.Second, 500*time.Millisecond, 4*time.Second, estrai)
		if ok {
			fmt.Printf("client %d: %s\n", client+1, pausa)
		}
	}
}
```

Output di `go run .`:

```text
client 1: 2s
client 2: 2.125s
client 3: 2.375s
```

## Errori comuni

- **Copiare lo stesso seed in tutti i client.** Sequenze identiche possono risincronizzarli. Per le pause ordinarie basta la funzione di package `rand.N` di `math/rand/v2`; per testare gli estremi passa invece una funzione deterministica.
- **Verificare che due estrazioni siano sempre diverse.** Una coincidenza è valida. Controlla che l'attesa rispetti minimo, finestra e budget, anche quando l'estrazione vale zero.
- **Usare tutto il budget per dormire.** Una pausa inferiore al residuo lascia tempo per *partire*, non garantisce di *finire*. Mantieni attivo il contesto originale durante timer e richiesta; se la chiamata deve disporre di un margine minimo, riservalo prima di calcolare l'attesa.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Distribuire i tentativi con jitter|Applicare le due varianti alle ricette Go]]
- [[Programmazione/Go/Pagine/Retry con backoff e cancellazione in Go|Decidere se riprovare, far crescere la finestra e fermarsi]]
- [[Programmazione/Go/Pagine/Retry-After nei client HTTP in Go|Interpretare secondi e date indicati dal server]]

## Fonti

- [AWS Architecture Blog: confronto fra backoff deterministico e varianti di jitter](https://aws.amazon.com/blogs/architecture/exponential-backoff-and-jitter/).
- [RFC 9110, §10.2.3: significato di Retry-After](https://www.rfc-editor.org/rfc/rfc9110.html#section-10.2.3). L'aggiunta di una finestra casuale dopo il minimo è una scelta del client, non una formula dell'RFC.
- [Go 1.22: math/rand/v2 e rand.N](https://go.dev/doc/go1.22#math_rand_v2).
