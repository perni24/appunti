---
date: 2026-11-30
title: "Go - Elencare e leggere risorse incorporate"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, filesystem, embed]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/File system e risorse incorporate in Go|File system e risorse incorporate in Go]]"
---

# Go - Elencare e leggere risorse incorporate

## Esporre una directory senza ripetere il prefisso

A livello di package, con `embed` e `io/fs`. Occorre almeno un file incluso, per esempio `schede/reti.txt`. Ottieni la vista con `archivio, err := archivioSchede()` e controlla `err`. Dentro `archivio` si legge `"reti.txt"`.

```go
//go:embed schede
var incluse embed.FS

func archivioSchede() (fs.FS, error) {
	return fs.Sub(incluse, "schede")
}
```

## Elencare solo i file di testo della radice

Import: `io/fs` e `path`. `fs.ReadDir` restituisce le voci ordinate per nome; la funzione non scende nelle sottodirectory e considera l'estensione `.txt` esattamente come scritta.

```go
func elencaSchede(archivio fs.FS) ([]string, error) {
	voci, err := fs.ReadDir(archivio, ".")
	if err != nil {
		return nil, err
	}
	var nomi []string
	for _, voce := range voci {
		if voce.Type().IsRegular() && path.Ext(voce.Name()) == ".txt" {
			nomi = append(nomi, voce.Name())
		}
	}
	return nomi, nil
}
```

## Leggere un file facoltativo senza nascondere gli errori

Import: `errors` e `io/fs`. Con `dati, presente, err := leggiFacoltativo(archivio, "novita.txt")` controlla prima `err`, poi `presente`. Un file vuoto è **presente**; solo `fs.ErrNotExist` attiva il comportamento previsto per un file assente.

```go
func leggiFacoltativo(archivio fs.FS, nome string) ([]byte, bool, error) {
	dati, err := fs.ReadFile(archivio, nome)
	if errors.Is(err, fs.ErrNotExist) {
		return nil, false, nil
	}
	if err != nil {
		return nil, false, err
	}
	return dati, true, nil
}
```

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/File system e risorse incorporate in Go|Teoria: scegliere tra file incorporato, disco e memoria]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Gestione degli errori|Riconoscere la causa di un errore]]

## Fonti

- [Go: fs.Sub](https://pkg.go.dev/io/fs#Sub)
- [Go: fs.ReadDir](https://pkg.go.dev/io/fs#ReadDir)
- [Go: fs.ReadFile](https://pkg.go.dev/io/fs#ReadFile)
