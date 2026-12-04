---
date: 2026-11-30
title: "Go - Gestione degli errori"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, errori]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Gestione e wrapping degli errori in Go|Gestione e wrapping degli errori in Go]]"
  - "[[Programmazione/Go/Pagine/Risorse, defer, panic e recover in Go|Risorse, defer, panic e recover in Go]]"
---

# Go - Gestione degli errori

## Restituire un errore con il contesto

A livello di package, con `fmt` e `io/fs`. `%w` conserva la causa; `%v` conserva solo il testo.

```go
func leggiScheda(archivio fs.FS, nome string) ([]byte, error) {
	dati, err := fs.ReadFile(archivio, nome)
	if err != nil {
		return nil, fmt.Errorf("lettura scheda %q: %w", nome, err)
	}
	return dati, nil
}
```

## Decidere che cosa fare in base alla causa

Dentro una funzione, con `errors`, `fmt` e `io/fs`. Dato `err` restituito dalla lettura:

```go
switch {
case err == nil:
	fmt.Println("letta")
case errors.Is(err, fs.ErrNotExist):
	fmt.Println("scheda assente")
default:
	fmt.Println("lettura fallita:", err)
}
```

## Recuperare un dettaglio tipizzato

Dentro una funzione, con `errors`, `fmt` e `io/fs`, usando lo stesso `err`. Passa l'indirizzo della variabile che deve ricevere l'errore trovato.

```go
var percorso *fs.PathError
if errors.As(err, &percorso) {
	fmt.Println(percorso.Path)
}
```

`Is` risponde a «è questa condizione?»; `As` serve quando occorrono i campi del tipo. Non confrontare i messaggi d'errore.

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Gestione e wrapping degli errori in Go|Gestione e wrapping degli errori in Go]]
- [[Programmazione/Go/Pagine/Risorse, defer, panic e recover in Go|Risorse, defer, panic e recover in Go]]

## Fonti

- [Go: ispezione e wrapping degli errori](https://go.dev/blog/go1.13-errors)
