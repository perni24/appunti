---
date: 2026-11-30
title: "File system e risorse incorporate in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, filesystem, embed, file]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Metodi, receiver e interfacce in Go|Metodi, receiver e interfacce in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Elencare e leggere risorse incorporate|Go - Elencare e leggere risorse incorporate]]"
---

# File system e risorse incorporate in Go

## Sintesi

Una CLI deve mostrare una scheda di aiuto anche quando viene avviata fuori dalla cartella del progetto. Un percorso come `os.ReadFile("schede/reti.txt")` dipende dalla directory corrente; una risorsa inclusa con `//go:embed` viaggia invece con l'eseguibile. La scelta dipende da **quando il contenuto deve poter cambiare**.

| Esigenza | Quale file system passare al codice |
| --- | --- |
| Distribuire schede di aiuto o modelli insieme al programma | `embed.FS`: il contenuto è incorporato in compilazione e disponibile in sola lettura. |
| Leggere un catalogo aggiornabile senza ricompilare | `os.DirFS(dir)`: i file provengono dal disco al momento della lettura. Usa una directory esplicita se non vuoi dipendere da quella corrente. |
| Provare la stessa funzione con dati controllati | `fstest.MapFS`: il test fornisce file in memoria senza modificare il disco. |

`fs.FS` definisce il metodo `Open`. Chi riceve questa interfaccia può usare funzioni come `fs.ReadFile` senza sapere quale delle tre sorgenti ha ricevuto. L'interfaccia non offre scrittura: non è necessario concederla a una funzione che deve soltanto leggere.

## Esempio: una scheda che viaggia nel binario

In un modulo Go 1.16 o successivo, crea `schede/reti.txt` nella sottodirectory `schede` del package principale:

```text
catalogo/
  go.mod
  main.go
  schede/
    reti.txt
```

Contenuto di `schede/reti.txt`:

```text
Reti: guida introduttiva
```

In `main.go`:

```go
package main

import (
	"embed"
	"fmt"
	"io/fs"
	"log"
	"strings"
)

//go:embed schede/reti.txt
var risorse embed.FS

func leggiTitolo(archivio fs.FS, nome string) (string, error) {
	dati, err := fs.ReadFile(archivio, nome)
	if err != nil {
		return "", err
	}
	return strings.TrimSpace(string(dati)), nil
}

func main() {
	titolo, err := leggiTitolo(risorse, "schede/reti.txt")
	if err != nil {
		log.Fatal(err)
	}
	fmt.Println("Scheda:", titolo)
}
```

Eseguendo il programma ottieni:

```text
Scheda: Reti: guida introduttiva
```

Il compilatore risolve il pattern rispetto alla directory del **package**, non a quella da cui verrà lanciato il binario. Se il file indicato manca, la build fallisce. Se lo modifichi dopo la build, il binario già prodotto mostra ancora la vecchia scheda: occorre ricompilare. Con `leggiTitolo(os.DirFS(dir), "schede/reti.txt")` la stessa funzione leggerebbe invece la versione presente su disco sotto `dir`.

## Errori comuni

- **Confondere un nome di `fs.FS` con un percorso del sistema operativo.** La radice si indica con `"."` e i nomi usano `/` anche su Windows. Per comporre un nome interno usa `path.Join`, non `filepath.Join`.
- **Ripetere un prefisso dopo `fs.Sub`.** Se la nuova radice è `schede`, il file si chiama `reti.txt`, non più `schede/reti.txt`. Cambiare radice non verifica che contenga tutti i file attesi: gestisci gli errori effettivi di lettura.
- **Incorporare materiale riservato.** I file inclusi fanno parte del binario distribuito. Scegli pattern mirati: `embed` non è un deposito per credenziali né il posto per una configurazione che l'utente deve modificare.

## Collegamenti

- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Servire pagine HTML da template|Usare un fs.FS per caricare i modelli di una pagina HTML]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Elencare e leggere risorse incorporate|Promemoria: cambiare radice, elencare le schede e leggere un file facoltativo]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Scrivere test tabellari|Usare fstest.MapFS per verificare la lettura]]

## Fonti

- [Go: direttive e regole di embed](https://pkg.go.dev/embed)
- [Go: nomi e operazioni di io/fs](https://pkg.go.dev/io/fs)
- [Go: os.DirFS e limiti della directory radice](https://pkg.go.dev/os#DirFS)
