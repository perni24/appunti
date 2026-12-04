---
date: 2026-12-01
title: "Paginazione a cursore nei client Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, http, paginazione, context]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Servizi HTTP e JSON in Go|Servizi HTTP e JSON in Go]]"
related:
  - "[[Programmazione/Go/Pagine/Rate limiting lato client in Go|Rate limiting lato client in Go]]"
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Leggere un catalogo pagina per pagina|Go - Leggere un catalogo pagina per pagina]]"
---

# Paginazione a cursore nei client Go

## Sintesi

Per leggere tutto un catalogo, il client chiede una prima pagina. Insieme ai risultati, il server può restituire un *cursore*: un valore opaco da rimandare per ottenere la pagina successiva. Non è un numero di pagina da incrementare né un ID da indovinare. **La fine è stabilita dal contratto dell'API, non dal numero di risultati ricevuti.**

## Seguire una lettura

Nel contratto di esempio, la risposta contiene un array `ids` e un campo facoltativo `next_page_token`. La prima GET non ha `page_token`; le successive lo ricevono dalla risposta precedente. I filtri restano invariati. Una stringa vuota, un valore nullo o un campo token assente segnalano la fine in questo catalogo; non tutti i servizi usano questa convenzione.

| GET sul catalogo con filtro `tema=go` | ID ricevuti | Token restituito | Decisione |
| --- | --- | --- | --- |
| Prima, senza token | `A`, `B` | `p+1/=` | Consegna A e B. Rimanda il token come valore di `page_token`. |
| Con il primo token | Nessuno | `p2` | Continua. La pagina è vuota, ma c'è ancora una posizione da leggere. |
| Con il secondo token | `C` | Assente | Consegna C e termina senza una quarta GET. |

Il valore `p+1/=` deve arrivare identico al server. Concatenarlo a mano alla query può trasformare il `+` in uno spazio. Passa il valore originale a `url.Values.Set` e lascia che `Encode` esegua la codifica **una volta**. Non modificare filtri o ordinamento a metà lettura: il token ha senso per la ricerca che l'ha prodotto.

## Esempio: stampare gli ID con un solo budget

Affianca questo file al [[Programmazione/Go/Promemoria/Pagine/Go - Leggere un catalogo pagina per pagina|codice di visita]]. Il chiamante passa un client già configurato, per esempio quello con [[Programmazione/Go/Promemoria/Pagine/Go - Limitare la frequenza delle richieste HTTP|quota condivisa]]. La scadenza comprende **tutte** le richieste e le attese per il permesso, non tre secondi nuovi per pagina.

```go
package main

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"time"
)

func stampaCatalogo(padre context.Context, client *http.Client, endpoint string, out io.Writer) error {
	ctx, stop := context.WithTimeout(padre, 3*time.Second)
	defer stop()
	return visitaCatalogo(ctx, client, endpoint, 100, func(ids []string) error {
		for _, id := range ids {
			if _, err := fmt.Fprintln(out, id); err != nil {
				return err
			}
		}
		return nil
	})
}
```

Con le tre risposte della tabella, l'output è:

```text
A
B
C
```

## Dove fermarsi

- **Token ripetuto:** se il server restituisce la sequenza A, B, A, una nuova GET porterebbe in un ciclo. La ricetta segnala errore prima di consegnare la pagina che chiude il ciclo. Un tetto separato ferma anche una sequenza interminabile di token *diversi*.
- **Effetti parziali:** se la terza GET fallisce, A e B possono essere già stati stampati. Il cursore non fornisce un rollback né garantisce uno snapshot immutabile. Per riprendere un'importazione verifica la validità dei token e rendi la scrittura ripetibile, per esempio usando un ID stabile.
- **Errore HTTP o cancellazione:** non passare alla pagina seguente. Un eventuale retry riguarda la stessa pagina, usa lo stesso budget e precede la consegna dei suoi dati. La ricetta non effettua retry applicativi automatici.

## Collegamenti

- [[Programmazione/Go/Pagine/Riprendere un import paginato in Go|Ripartire dalla prima pagina non ancora confermata nel database]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Leggere un catalogo pagina per pagina|Costruire la GET e consegnare una pagina alla volta]]
- [[Programmazione/Go/Pagine/Rate limiting lato client in Go|Condividere la quota tra le pagine]]
- [[Programmazione/Go/Pagine/Retry-After nei client HTTP in Go|Decidere se riprovare la stessa GET dopo un 429]]

## Fonti

- [Google AIP-158: token opachi, argomenti della ricerca e pagine anche vuote](https://google.aip.dev/158). È un modello di API, non una regola universale del protocollo HTTP.
- [Go: url.Values.Encode](https://pkg.go.dev/net/url#Values.Encode) e [durata del contesto di una richiesta](https://pkg.go.dev/net/http#NewRequestWithContext).
