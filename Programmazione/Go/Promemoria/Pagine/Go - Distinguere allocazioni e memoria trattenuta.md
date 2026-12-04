---
date: 2026-12-03
title: "Go - Distinguere allocazioni e memoria trattenuta"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: avanzato
tags: [go, promemoria, memoria, pprof]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Diagnosticare la memoria trattenuta in Go|Diagnosticare la memoria trattenuta in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Benchmark e profili|Go - Benchmark e profili]]"
---

# Go - Distinguere allocazioni e memoria trattenuta

## Confrontare due profili

**Prerequisito:** usa una directory di prova con un `go.mod` e il solo `main.go` del [[Programmazione/Go/Pagine/Diagnosticare la memoria trattenuta in Go|laboratorio vista/copia]]. I primi due comandi sovrascrivono rispettivamente `vista.pprof` e `copia.pprof`. Non occorrono un server, Graphviz o dipendenze esterne.

Genera il profilo che conserva le viste sui record:

```sh
go run . vista
```

Ripeti lo stesso import conservando copie delle chiavi:

```sh
go run . copia
```

Verifica che entrambi stampino `12 chiavi: ID-A ... ID-L`. Per vedere **dove sono stati allocati i byte ancora vivi**, confronta le colonne `flat` (nel punto indicato) e `cum` (inclusi i chiamati) nelle due classifiche:

```sh
go tool pprof -top -sample_index=inuse_space vista.pprof
```

```sh
go tool pprof -top -sample_index=inuse_space copia.pprof
```

Se il vivo è sceso ma vuoi sapere **quanto ha allocato in totale** il processo che copia:

```sh
go tool pprof -top -sample_index=alloc_space copia.pprof
```

## Scegliere la verifica successiva

| Osservi | Controlla |
|---|---|
| Molti byte allocati, poco heap vivo | Misura il costo per chiamata col [[Programmazione/Go/Promemoria/Pagine/Go - Benchmark e profili\|benchmark con allocazioni]]. |
| A parità di lavoro, il vivo resta alto anche dopo il GC | Parti dal punto di allocazione e cerca la slice, cache o goroutine che mantiene il riferimento. |
| Il vivo scende, l'RSS no | Distingui memoria riutilizzabile dal runtime, memoria restituita al sistema e memoria esterna. Non abbassare un limite sulla base del solo RSS. |

## Collegamenti

- [[Programmazione/Go/Pagine/Garbage collector e limiti di memoria in Go|Interpretare heap vivo, obiettivo e limite morbido]]
- [[Programmazione/Go/Pagine/Stack, heap ed escape analysis in Go|Leggere le decisioni del compilatore]]

## Fonti

- [Go: interpretazione dei profili heap e allocs](https://pkg.go.dev/runtime/pprof#Profile)
