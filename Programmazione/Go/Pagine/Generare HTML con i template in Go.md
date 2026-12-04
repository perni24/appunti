---
date: 2026-11-30
title: "Generare HTML con i template in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, html, template]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Struct e puntatori in Go|Struct e puntatori in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Servire pagine HTML da template|Go - Servire pagine HTML da template]]"
---

# Generare HTML con i template in Go

## Sintesi

In una lista di libri, `<li>` è markup scelto da chi scrive la pagina, mentre `Go & reti` è un titolo da visualizzare. Se concateni le due stringhe devi ricordarti la codifica giusta in ogni punto. Con `html/template` scrivi il markup nel modello e passi i dati separatamente: il package applica l'escaping adatto al contesto HTML. Usa `text/template` per testo semplice, non come sostituto per generare HTML.

## Esempio: lo stesso modello con e senza libri

In questo `main.go` il punto (`.`) rappresenta il dato corrente. All'ingresso è una slice; dentro `range` è un singolo `Libro`. La chiamata `{{template "riga" .}}` passa quel libro al modello che disegna una voce.

```go
package main

import (
	"fmt"
	"html/template"
	"log"
	"os"
)

type Libro struct {
	Titolo string
	Copie  int
}

func main() {
	const viste = `{{define "riga"}}<li>{{.Titolo}} ({{.Copie}})</li>{{end}}
{{define "elenco"}}<ul>{{range .}}{{template "riga" .}}{{else}}<li>Nessun libro</li>{{end}}</ul>{{end}}`
	t, err := template.New("viste").Parse(viste)
	if err != nil {
		log.Fatal(err)
	}
	for _, libri := range [][]Libro{{{Titolo: "Go & reti", Copie: 2}}, nil} {
		if err := t.ExecuteTemplate(os.Stdout, "elenco", libri); err != nil {
			log.Fatal(err)
		}
		fmt.Println()
	}
}
```

HTML prodotto:

```html
<ul><li>Go &amp; reti (2)</li></ul>
<ul><li>Nessun libro</li></ul>
```

Nel sorgente compare `&amp;`; il browser mostra `Go & reti`. Non pre-codificare il titolo: un valore già trasformato in `Go &amp; reti` verrebbe trattato come testo e codificato di nuovo. Il ramo `else` di `range` gestisce sia una slice vuota sia una slice `nil`.

## Quando può fallire

| Fase | Cosa verifica | Come gestirla |
| --- | --- | --- |
| `Parse` o `ParseFS` | La sintassi del modello e, con un file system, la lettura dei file. Non verifica che la struct contenga tutti i campi citati. | Carica i modelli all'avvio; se il caricamento fallisce, non avviare il servizio con viste incomplete. |
| `ExecuteTemplate` | Risolve il modello per nome ed esegue le azioni sui dati reali. Se `.Titolo` è scritto `.Titlo`, l'errore può emergere solo qui. | Prova la vista con almeno un libro: il caso vuoto non attraversa il ramo che legge i campi. |
| Scrittura sul destinatario | L'esecuzione può aver scritto un prefisso prima di incontrare un errore. In HTTP la prima scrittura può già impegnare lo stato 200. | Per una pagina di dimensioni contenute, genera prima in un buffer e invia il corpo solo a rendering riuscito. |

## Errori comuni

- **Eseguire il modello sbagliato.** Nell'esempio `"viste"` è il contenitore; `"elenco"` è il nome definito per l'HTML da produrre. Per quello si usa `ExecuteTemplate` con il nome esplicito.
- **Usare valori come testo del modello.** Il modello è codice dell'applicazione: passagli i dati durante l'esecuzione, non concatenarli al sorgente prima di `Parse`. Non convertire una stringa esterna in `template.HTML` per far sparire le entità: quel tipo dichiara il contenuto già affidabile.
- **Condividere il writer fra richieste.** Puoi riutilizzare il modello preparato; ogni risposta deve avere il proprio writer o buffer.

## Collegamenti

- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Servire pagine HTML da template|Promemoria: caricare le viste e inviare la risposta HTTP]]
- [[Programmazione/Go/Pagine/File system e risorse incorporate in Go|Distribuire i file dei modelli con il binario]]

## Fonti

- [Go: html/template ed escaping contestuale](https://pkg.go.dev/html/template)
- [Go: azioni range, else e template](https://pkg.go.dev/text/template#hdr-Actions)
- [Go: ExecuteTemplate e scritture parziali](https://pkg.go.dev/html/template#Template.ExecuteTemplate)
