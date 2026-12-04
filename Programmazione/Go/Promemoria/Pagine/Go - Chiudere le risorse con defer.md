---
date: 2026-11-30
title: "Go - Chiudere le risorse con defer"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, risorse, defer]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Risorse, defer, panic e recover in Go|Risorse, defer, panic e recover in Go]]"
---

# Go - Chiudere le risorse con defer

Registra la chiusura **dopo** aver verificato che l'apertura sia riuscita. Il `defer` scatta al ritorno dalla funzione che lo registra, non alla fine del blocco o del giro di ciclo.

## Chiudere il file anche se la copia fallisce

Import: `io`, `io/fs`. La funzione apre l'input e quindi lo chiude; prende in prestito `dst` e non lo chiude. Per questo input di sola lettura il contratto restituisce l'errore di apertura o copia, ignorando quello di chiusura.

```go
func copiaUno(archivio fs.FS, nome string, dst io.Writer) error {
	f, err := archivio.Open(nome)
	if err != nil {
		return err
	}
	defer f.Close()
	_, err = io.Copy(dst, f)
	return err
}
```

## Elaborare molti file senza tenerli tutti aperti

Usa la funzione precedente e importa anche `fmt`. Ogni chiamata chiude il proprio file **prima** di aprire il successivo. I contenuti sono concatenati senza separatore; su errore i byte già scritti restano in `dst`.

```go
func concatena(archivio fs.FS, nomi []string, dst io.Writer) error {
	for _, nome := range nomi {
		if err := copiaUno(archivio, nome, dst); err != nil {
			return fmt.Errorf("copia di %q: %w", nome, err)
		}
	}
	return nil
}
```

## Restituire anche l'errore di chiusura dell'output

Import: `io`, `errors` (Go 1.20+ per `errors.Join`). Qui il contratto cambia: **è la funzione a chiudere `dst`**; il chiamante non deve chiuderlo una seconda volta. La closure aggiorna il risultato nominato `err` prima che torni al chiamante.

```go
func copiaEChiudi(dst io.WriteCloser, src io.Reader) (err error) {
	defer func() {
		if chiusura := dst.Close(); chiusura != nil {
			err = errors.Join(err, chiusura)
		}
	}()
	_, err = io.Copy(dst, src)
	return err
}
```

Se la copia riesce ma `Close` fallisce, il risultato non è `nil`. Se falliscono entrambe, `errors.Is` può riconoscere entrambe le cause.

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Risorse, defer, panic e recover in Go|Teoria: ordine dei defer, panic e os.Exit]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Gestione degli errori|Riconoscere le cause con errors.Is e As]]

## Fonti

- [Specifica Go: defer e risultati nominati](https://go.dev/ref/spec#Defer_statements)
- [Libreria standard: errors.Join](https://pkg.go.dev/errors#Join)
