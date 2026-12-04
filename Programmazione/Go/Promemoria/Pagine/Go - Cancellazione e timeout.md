---
date: 2026-11-30
title: "Go - Cancellazione e timeout"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, context, timeout]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|Scadenze e cancellazione con context in Go]]"
  - "[[Programmazione/Go/Pagine/Gestione e wrapping degli errori in Go|Gestione e wrapping degli errori in Go]]"
---

# Go - Cancellazione e timeout

## Rendere cancellabile un'attesa

Funzione di package, con `context`. Attendi finché il titolo viene consegnato oppure il chiamante annulla il lavoro.

```go
func inoltra(ctx context.Context, uscita chan<- string, titolo string) error {
	select {
	case uscita <- titolo:
		return nil
	case <-ctx.Done():
		return ctx.Err()
	}
}
```

## Fissare un tempo massimo

Nello stesso package, con `context` e `time`. Deriva il contesto da quello ricevuto, non da `Background()`. Una scadenza precedente del padre continua a valere.

```go
func inoltraEntro(padre context.Context, limite time.Duration, uscita chan<- string, titolo string) error {
	ctx, annulla := context.WithTimeout(padre, limite)
	defer annulla()
	return inoltra(ctx, uscita, titolo)
}
```

## Annullare e attendere l'esito

Dentro una funzione, con `context`, `errors` e `fmt`. Qui nessuno riceve su `uscita`: l'invio può terminare solo per cancellazione.

```go
ctx, annulla := context.WithCancel(context.Background())
uscita := make(chan string)
esito := make(chan error, 1)
go func() {
	esito <- inoltra(ctx, uscita, "Reti")
}()
annulla()
fmt.Println(errors.Is(<-esito, context.Canceled)) // true
```

`annulla()` invia il segnale, non aspetta il risultato: è `<-esito` ad aspettarlo. Per riconoscere un tempo scaduto usa `errors.Is(err, context.DeadlineExceeded)`. Se l'invio e la cancellazione sono entrambi pronti, può riuscire anche l'invio.

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|Scadenze e cancellazione con context in Go]]
- [[Programmazione/Go/Pagine/Gestione e wrapping degli errori in Go|Gestione e wrapping degli errori in Go]]

## Fonti

- [Libreria standard: context](https://pkg.go.dev/context)
