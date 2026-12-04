---
date: 2026-11-28
title: "Gestione e wrapping degli errori in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, errori, wrapping]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Metodi, receiver e interfacce in Go|Metodi, receiver e interfacce in Go]]"
related:
  - "[[Programmazione/Go/Pagine/Risorse, defer, panic e recover in Go|Risorse, defer, panic e recover in Go]]"
---

# Gestione e wrapping degli errori in Go

## Sintesi

Un risultato `error` dice al chiamante che l'operazione non è riuscita. Aggiungi contesto dove sai **che cosa** si stava facendo; decidi **come reagire** dove conosci la politica dell'applicazione. Usa `errors.Is` per una condizione riconoscibile e `errors.As` per accedere ai dati di un errore di un certo tipo, anche dopo un wrapping.

## Esempio: due modi per leggere lo stesso errore

```go
package main

import (
	"errors"
	"fmt"
	"io/fs"
	"testing/fstest"
)

func carica(archivio fs.FS, nome string) ([]byte, error) {
	dati, err := fs.ReadFile(archivio, nome)
	if err != nil {
		return nil, fmt.Errorf("carica scheda %s: %w", nome, err)
	}
	return dati, nil
}

func main() {
	archivio := fstest.MapFS{"reti.txt": {Data: []byte("Reti")}}
	dati, err := carica(archivio, "reti.txt")
	if err != nil {
		fmt.Println(err)
		return
	}
	fmt.Println(string(dati))

	_, err = carica(archivio, "assente.txt")
	fmt.Println("non trovato:", errors.Is(err, fs.ErrNotExist))
	var percorso *fs.PathError
	if errors.As(err, &percorso) {
		fmt.Println("percorso:", percorso.Path)
	}
}
```

```text
Reti
non trovato: true
percorso: assente.txt
```

L'archivio in memoria rende l'esempio ripetibile senza file locali. `%w` mantiene l'errore originale raggiungibile. `Is` riconosce «non esiste» senza sapere quale filesystem ha risposto; `As` cerca invece un `*fs.PathError` e ne assegna il valore alla variabile `percorso`. Per questo si passa **`&percorso`**, non `percorso`: si sta fornendo una destinazione da riempire.

## Errori comuni

- **Confrontare testi o usare solo `==`:** il prefisso aggiunto dal chiamante cambia il messaggio e il wrapper non è uguale alla sentinella. Basa la decisione su `errors.Is(err, fs.ErrNotExist)`.
- **Sostituire `%w` con `%v`:** il testo rimane leggibile ma il nuovo errore non permette più di risalire alla causa. Viceversa, se decidi di esporre la causa con `%w`, considera che i chiamanti potranno iniziare a dipenderne.
- **Leggere la destinazione anche se `As` restituisce `false`:** non hai trovato il tipo richiesto. Gestisci gli altri errori separatamente, senza chiamarli tutti «file mancante».

## Collegamenti

- [[Programmazione/Go/Pagine/Retry con backoff e cancellazione in Go|Applicare una politica di retry solo agli errori riconosciuti]]
- [[Programmazione/Go/Pagine/Asserzioni di tipo e type switch in Go|Perché un'asserzione sul wrapper non estrae la causa]]
- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Pagine/Risorse, defer, panic e recover in Go|Liberare le risorse anche quando si restituisce un errore]]

## Fonti

- [Go: wrapping e ispezione degli errori](https://go.dev/blog/go1.13-errors)
- [Libreria standard: tipi e sentinelle del filesystem](https://pkg.go.dev/io/fs)
