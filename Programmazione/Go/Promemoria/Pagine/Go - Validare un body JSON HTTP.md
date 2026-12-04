---
date: 2026-12-01
title: "Go - Validare un body JSON HTTP"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, http, json]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Validare un documento JSON|Go - Validare un documento JSON]]"
related:
  - "[[Programmazione/Go/Pagine/Ricevere JSON in un endpoint HTTP in Go|Ricevere JSON in un endpoint HTTP in Go]]"
---

# Go - Validare un body JSON HTTP

## Obiettivo

Monta `verificaScheda` su `POST /schede/verifica` (Go 1.22+). Accetta una piccola scheda JSON e risponde `204` senza salvarla. Gli errori della ricetta sono in testo semplice, non in JSON.

## Preparare la validazione

In `scheda.go` usa `package main`, importa `encoding/json`, `fmt` e `io`, poi inserisci **i primi due blocchi** di [[Programmazione/Go/Promemoria/Pagine/Go - Validare un documento JSON|Validare un documento JSON]]: `decodificaUnico` e `Scheda` con `leggiScheda`. L'handler può così usare la stessa validazione che si applica ai dati letti da un file.

## Leggere il body con un limite

File `handler.go`. Il controllo della dimensione vale anche se `r.ContentLength == -1`. `controllaScheda` imposta gli eventuali header di risposta e restituisce il motivo del rifiuto, senza inviare uno stato né un corpo. Qui `verificaScheda` lo rende in testo semplice; la variante Problem Details usa il codice stabile `tipo`, non il messaggio.

```go
package main

import (
	"bytes"
	"errors"
	"io"
	"mime"
	"net/http"
	"strings"
)

const maxBodyScheda int64 = 1024

type rifiutoScheda struct {
	stato     int
	tipo      string
	messaggio string
}

func verificaScheda(w http.ResponseWriter, r *http.Request) {
	if p := controllaScheda(w, r); p != nil {
		http.Error(w, p.messaggio, p.stato)
		return
	}
	w.WriteHeader(http.StatusNoContent)
}

func controllaScheda(w http.ResponseWriter, r *http.Request) *rifiutoScheda {
	tipi := r.Header.Values("Content-Type")
	if len(tipi) != 1 || !tipoJSON(tipi[0]) {
		w.Header().Set("Accept", "application/json")
		return &rifiutoScheda{http.StatusUnsupportedMediaType, "tipo-contenuto", "richiesto application/json"}
	}
	codifiche := r.Header.Values("Content-Encoding")
	if len(codifiche) > 0 && !(len(codifiche) == 1 && strings.EqualFold(strings.TrimSpace(codifiche[0]), "identity")) {
		w.Header().Set("Accept-Encoding", "identity")
		return &rifiutoScheda{http.StatusUnsupportedMediaType, "codifica-contenuto", "corpo compresso non supportato"}
	}

	body := http.MaxBytesReader(w, r.Body, maxBodyScheda)
	defer body.Close()
	dati, err := io.ReadAll(body)
	if err != nil {
		var oltre *http.MaxBytesError
		if errors.As(err, &oltre) {
			return &rifiutoScheda{http.StatusRequestEntityTooLarge, "scheda-troppo-grande", "scheda oltre 1024 byte"}
		}
		return &rifiutoScheda{http.StatusBadRequest, "lettura-corpo", "corpo non leggibile"}
	}
	if _, err := leggiScheda(bytes.NewReader(dati)); err != nil {
		return &rifiutoScheda{http.StatusBadRequest, "scheda-non-valida", "scheda JSON non valida"}
	}
	return nil
}

func tipoJSON(valore string) bool {
	tipo, param, err := mime.ParseMediaType(valore)
	if err != nil || tipo != "application/json" {
		return false
	}
	return len(param) == 0 || (len(param) == 1 && strings.EqualFold(param["charset"], "utf-8"))
}
```

## Debug rapido

- **`415` con JSON valido:** controlla gli header della richiesta. La ricetta non accetta un tipo assente, `text/plain`, tipi `+json` o un corpo marcato `gzip`. Non indovina il formato dal contenuto.
- **`413` inatteso:** misura i byte di tutto il body, spazi compresi. Esattamente 1.024 sono ammessi; 1.025 no. Non usare il solo `io.LimitReader`: troncherebbe l'input senza segnalare l'eccedenza.
- **`400` dopo un primo oggetto valido:** sono ammessi solo spazi bianchi JSON fino alla fine; un altro oggetto o una coda malformata invalidano la richiesta. Un errore del lettore produce «corpo non leggibile»; un JSON incompleto arrivato senza errori di lettura produce «scheda JSON non valida».

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Scrivere e leggere Problem Details|Riutilizzare il controllo per rispondere con errori JSON]]
- [[Programmazione/Go/Pagine/Ricevere JSON in un endpoint HTTP in Go|Esempio completo e precedenza degli errori]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Copiare e leggere flussi con un limite|Imporre un limite a un lettore generico]]

## Fonti

- [Go: http.MaxBytesReader](https://pkg.go.dev/net/http#MaxBytesReader), [http.MaxBytesError](https://pkg.go.dev/net/http#MaxBytesError) e [mime.ParseMediaType](https://pkg.go.dev/mime#ParseMediaType).
