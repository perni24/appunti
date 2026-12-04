---
date: 2026-11-30
title: "Go - Goroutine e canali"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, goroutine, canali]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Goroutine, canali e select in Go|Goroutine, canali e select in Go]]"
---

# Go - Goroutine e canali

## Ricevere un solo risultato

Dentro una funzione, con `fmt` e `strings`. La ricezione aspetta il risultato; non occorre chiudere il canale per leggere un solo valore.

```go
risultato := make(chan string, 1)
go func() {
	risultato <- strings.TrimSpace("  Reti  ")
}()
fmt.Println(<-risultato) // Reti
```

## Leggere fino all'ultimo elemento

Dentro una funzione, con `fmt`. Qui c'è un solo mittente: è lui a chiudere il canale. Il lettore consuma l'intero flusso.

```go
titoli := make(chan string)
go func() {
	defer close(titoli)
	for _, s := range []string{"Reti", "Sistemi"} {
		titoli <- s
	}
}()
for s := range titoli {
	fmt.Println(s)
}
```

## Smettere di inviare se il lettore si ferma

Funzione di package, senza import. Chi interrompe la lettura chiude `stop` una volta sola, non il canale dati. Il mittente controlla il risultato di `invia` e termina se è `false`.

```go
func invia(uscita chan<- string, stop <-chan struct{}, titolo string) bool {
	select {
	case uscita <- titolo:
		return true
	case <-stop:
		return false
	}
}
```

Se entrambi i rami sono pronti, `select` non dà priorità a `stop`. Un buffer può rinviare il blocco di un produttore, ma non sostituisce il segnale di arresto.

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Goroutine, canali e select in Go|Goroutine, canali e select in Go]]

## Fonti

- [Specifica Go: select](https://go.dev/ref/spec#Select_statements)
- [Go: pipeline e interruzione anticipata](https://go.dev/blog/pipelines)
