---
date: 2026-11-30
title: "Go - Servire pagine HTML da template"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, html, template, http]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Generare HTML con i template in Go|Generare HTML con i template in Go]]"
---

# Go - Servire pagine HTML da template

Le tre funzioni vanno nello stesso package. File di esempio `viste/catalogo.html`, relativo alla radice del `fs.FS` passato dall'applicazione:

```html
{{define "catalogo"}}<h1>{{.Titolo}}</h1><ul>{{range .Libri}}<li>{{.}}</li>{{else}}<li>Catalogo vuoto</li>{{end}}</ul>{{end}}
```

## Caricare le viste una volta

Import: `fmt`, `html/template`, `io/fs`. Con Go 1.16+ passa un `embed.FS` o un `os.DirFS`. Chiama la funzione all'avvio, controlla l'errore e conserva il risultato.

```go
func caricaViste(archivio fs.FS) (*template.Template, error) {
	t, err := template.ParseFS(archivio, "viste/*.html")
	if err != nil {
		return nil, err
	}
	if t.Lookup("catalogo") == nil {
		return nil, fmt.Errorf("manca il modello catalogo")
	}
	return t, nil
}
```

## Preparare l'HTML prima di scrivere gli header

Import: `bytes` e `html/template`. Un buffer per chiamata: se il modello fallisce a metà, il chiamante riceve un errore, non un frammento HTML.

```go
type Catalogo struct {
	Titolo string
	Libri  []string
}

func renderCatalogo(t *template.Template, dati Catalogo) ([]byte, error) {
	var b bytes.Buffer
	if err := t.ExecuteTemplate(&b, "catalogo", dati); err != nil {
		return nil, err
	}
	return b.Bytes(), nil
}
```

## Inviare il risultato dall'handler

Import: `html/template` e `net/http`. Chiama la funzione **prima** di qualsiasi `Write` o `WriteHeader`. L'handler può registrare l'errore restituito, ma non deve inviare una seconda risposta.

```go
func inviaCatalogo(w http.ResponseWriter, t *template.Template, dati Catalogo) error {
	body, err := renderCatalogo(t, dati)
	if err != nil {
		http.Error(w, "Pagina non disponibile", http.StatusInternalServerError)
		return err
	}
	w.Header().Set("Content-Type", "text/html; charset=utf-8")
	_, err = w.Write(body)
	return err
}
```

Il buffer permette di rispondere `500` a un errore di rendering, non di annullare una scrittura di rete già iniziata. Il suo costo in memoria cresce con la dimensione della pagina.

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Generare HTML con i template in Go|Teoria: dati, escaping e fasi del template]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Testare un handler HTTP|Verificare stato, header e corpo senza aprire una porta]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Elencare e leggere risorse incorporate|Fornire le viste come risorse del binario]]

## Fonti

- [Go: template.ParseFS](https://pkg.go.dev/html/template#ParseFS)
- [Go: quando ResponseWriter invia header e stato](https://pkg.go.dev/net/http#ResponseWriter)
