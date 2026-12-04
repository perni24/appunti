---
date: 2026-12-01
title: "Go - Verificare il tipo di un valore"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, tipi, interfacce]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Asserzioni di tipo e type switch in Go|Asserzioni di tipo e type switch in Go]]"
---

# Go - Verificare il tipo di un valore

## Leggere una stringa da una mappa eterogenea

Import: `fmt`. I due controlli rispondono a domande diverse: la chiave esiste? Il valore è una stringa? Una stringa vuota è valida; una chiave presente con valore `nil` non lo è.

```go
func campoTesto(campi map[string]any, chiave string) (string, error) {
	x, presente := campi[chiave]
	if !presente {
		return "", fmt.Errorf("campo %q assente", chiave)
	}
	s, ok := x.(string)
	if !ok {
		return "", fmt.Errorf("campo %q: attesa string, ricevuto %T", chiave, x)
	}
	return s, nil
}
```

## Riavvolgere una sorgente solo se lo permette

Import: `io`. Passa un reader utilizzabile. `false, nil` indica che la sorgente non offre `Seek`; `true, err` indica che il metodo è disponibile ma il tentativo è fallito, se `err != nil`.

```go
func riavvolgi(r io.Reader) (bool, error) {
	s, ok := r.(io.Seeker)
	if !ok {
		return false, nil
	}
	_, err := s.Seek(0, io.SeekStart)
	return true, err
}
```

L'asserzione controlla i metodi, non lo stato della risorsa: non convalida un file già chiuso o un puntatore nullo. Se riavvolgere è obbligatorio per l'operazione, accetta direttamente un `io.ReadSeeker`.

## Accettare solo i formati previsti

Import: `fmt`. Questo adattatore accetta testo o byte già forniti dal chiamante. Rifiuta tipi sconosciuti anziché trasformarli in testo con `fmt.Sprint`.

```go
func testoImportato(x any) (string, error) {
	switch v := x.(type) {
	case string:
		return v, nil
	case []byte:
		return string(v), nil
	default:
		return "", fmt.Errorf("formato non supportato: %T", x)
	}
}
```

`testoImportato(nil)` restituisce un errore; `testoImportato([]byte(nil))` restituisce `"", nil`. La conversione da byte a stringa non valida la codifica UTF-8.

## Collegamenti

- [[Programmazione/Go/Pagine/Asserzioni di tipo e type switch in Go|Teoria: identità del tipo, comma-ok e ordine dei casi]]
- [[Programmazione/Go/Pagine/Mappe in Go|Controllare separatamente la presenza di una chiave]]
- [[Programmazione/Go/Pagine/Stringhe, byte e rune in Go|Distinguere conversione e validazione UTF-8]]

## Fonti

- [Specifica Go: asserzioni di tipo](https://go.dev/ref/spec#Type_assertions); [Go: io.Seeker](https://pkg.go.dev/io#Seeker).
