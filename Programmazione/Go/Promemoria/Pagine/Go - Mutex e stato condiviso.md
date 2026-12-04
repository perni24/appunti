---
date: 2026-11-30
title: "Go - Mutex e stato condiviso"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, concorrenza, mutex]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Stato condiviso e mutex in Go|Stato condiviso e mutex in Go]]"
---

# Go - Mutex e stato condiviso

Usa lo stesso mutex per tutti gli accessi alla mappa condivisa, anche in lettura. I primi due blocchi vanno nello stesso package; il terzo mostra la chiamata.

## Aggiornare un contatore

Import: `sync`. Il valore zero di `Contatori` è pronto all'uso: il primo incremento crea la mappa sotto lock. Il receiver è un puntatore: non copiare una struttura che contiene un mutex già usato.

```go
type Contatori struct {
	mu     sync.Mutex
	valori map[string]int
}

func (c *Contatori) Incrementa(chiave string) {
	c.mu.Lock()
	defer c.mu.Unlock()
	if c.valori == nil {
		c.valori = make(map[string]int)
	}
	c.valori[chiave]++
}
```

## Leggere senza esporre la mappa

Copia sotto lock, poi lascia che il chiamante legga o modifichi la copia. Restituire direttamente `c.valori` proteggerebbe solo il ritorno dal metodo, non gli accessi successivi. Qui i valori sono `int`: per slice o puntatori andrebbe deciso se copiare anche i dati a cui rimandano.

```go
func (c *Contatori) Snapshot() map[string]int {
	c.mu.Lock()
	defer c.mu.Unlock()
	copia := make(map[string]int, len(c.valori))
	for k, v := range c.valori {
		copia[k] = v
	}
	return copia
}
```

## Aspettare il risultato finale

Dentro una funzione, con `sync` e `fmt`. Il mutex protegge gli incrementi; il `WaitGroup` serve solo ad aspettare che siano terminati. Registra il lavoro prima di avviare ogni goroutine.

```go
var c Contatori
var wg sync.WaitGroup
for i := 0; i < 3; i++ {
	wg.Add(1)
	go func() {
		defer wg.Done()
		c.Incrementa("letti")
	}()
}
wg.Wait()
fmt.Println(c.Snapshot()["letti"]) // 3
```

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Stato condiviso e mutex in Go|Teoria: sezioni critiche, race detector e limiti]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Goroutine e canali|Alternativa: trasferire risultati su un canale]]

## Fonti

- [Libreria standard: sync.Mutex](https://pkg.go.dev/sync#Mutex)
- [Libreria standard: sync.WaitGroup](https://pkg.go.dev/sync#WaitGroup)
