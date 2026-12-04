---
date: 2026-11-30
title: "Istanti, durate e fusi orari in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, tempo, date, fusi-orari]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Variabili, costanti e tipi di base in Go|Variabili, costanti e tipi di base in Go]]"
related:
  - "[[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|Scadenze e cancellazione con context in Go]]"
---

# Istanti, durate e fusi orari in Go

## Sintesi

«Fra 24 ore» è una durata; «domani a mezzogiorno in biblioteca» è una regola di calendario. Nei giorni di cambio dell'ora possono indicare due scadenze diverse. In Go la scelta tra `Add` e `AddDate` dipende da quale promessa hai fatto all'utente.

| Domanda | Tipo o operazione |
| --- | --- |
| Quando è avvenuto un prestito? | Un istante, `time.Time`. Con `t.In(sede)` lo mostri nel fuso della biblioteca senza cambiare l'istante. |
| Quanto è durata un'operazione? | Una `time.Duration`: `fine.Sub(inizio)`, oppure `time.Since(inizio)` se finisce adesso. |
| Quando scade un prestito di un giorno civile? | Parti dall'orario nel fuso della sede e usa `t.AddDate(0, 0, 1)`. Per un limite di 24 ore esatte usa invece `t.Add(24 * time.Hour)`. |

## Esempio: un prestito al cambio dell'ora

In questo `main.go` il prestito inizia a Roma il 30 marzo 2024 alle 12. Nella notte seguente gli orologi avanzano di un'ora. Il programma usa una data nota, non il fuso o l'ora corrente del computer.

```go
package main

import (
	"fmt"
	"log"
	"time"
	_ "time/tzdata"
)

func main() {
	sede, err := time.LoadLocation("Europe/Rome")
	if err != nil {
		log.Fatal(err)
	}
	prestito := time.Date(2024, time.March, 30, 12, 0, 0, 0, sede)
	domani := prestito.AddDate(0, 0, 1)
	dopo24h := prestito.Add(24 * time.Hour)

	fmt.Println("domani:", domani.Format(time.RFC3339))
	fmt.Println("tempo trascorso:", domani.Sub(prestito))
	fmt.Println("dopo 24 ore:", dopo24h.Format(time.RFC3339))
	fmt.Println("stesso istante in UTC:", domani.UTC().Equal(domani))
}
```

```text
domani: 2024-03-31T12:00:00+02:00
tempo trascorso: 23h0m0s
dopo 24 ore: 2024-03-31T13:00:00+02:00
stesso istante in UTC: true
```

L'import anonimo di `time/tzdata` include nel binario una copia delle regole dei fusi come riserva quando non sono disponibili sul sistema. Un offset fisso come `+01:00` descrive lo scarto per un istante, non le regole future di `Europe/Rome`.

## Leggere date e misurare intervalli

- **Timestamp da un'API:** `time.Parse(time.RFC3339, testo)` legge data, ora e offset. Confronta gli istanti con `a.Equal(b)`, non con `==`: quest'ultimo considera anche la rappresentazione interna e la location.
- **Data senza fuso:** `time.Parse("2006-01-02", testo)` interpreta la mezzanotte in UTC. Se la data appartiene alla sede usa `time.ParseInLocation("2006-01-02", testo, sede)`. Il layout mostra la data di riferimento di Go, non usa segnaposto come `YYYY-MM-DD`.
- **Tempo trascorso nel processo:** salva `inizio := time.Now()` e misura con `time.Since(inizio)`. Quando disponibile, Go usa la componente monotona per non dipendere da correzioni dell'orologio civile. Questa componente non sopravvive alla serializzazione.

## Errori comuni

- Usare `Truncate(24 * time.Hour)` per ricavare la mezzanotte locale: tronca un intervallo assoluto e non applica il calendario del fuso.
- Convertire in UTC **prima** di calcolare «domani alla stessa ora locale»: il calcolo userebbe il calendario UTC. Calcola prima nel fuso voluto; converti l'istante finale in UTC per trasmetterlo.
- Pianificare un evento alle 02:30 senza gestire un'ora saltata o ripetuta. Non affidarti a `time.Date` per scegliere automaticamente l'occorrenza desiderata: definisci una regola applicativa o richiedi un offset esplicito.

## Collegamenti

- [[Programmazione/Go/Indice Go|Indice Go]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Timestamp, giorni locali e timeout|Promemoria: ricette di parsing e intervalli locali]]
- [[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|Usare una durata o una scadenza per fermare un lavoro]]

## Fonti

- [Go: time.Time.AddDate e giorni di calendario](https://pkg.go.dev/time#Time.AddDate)
- [Go: orologio monotono e orologio civile](https://pkg.go.dev/time#hdr-Monotonic_Clocks)
- [Go: interpretazione delle date nei cambi d'ora](https://pkg.go.dev/time#Date)
- [Go: dati dei fusi distribuibili nel binario](https://pkg.go.dev/time/tzdata)
