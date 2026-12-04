---
date: 2026-11-30
title: "Go - Timestamp, giorni locali e timeout"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, tempo, date]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Istanti, durate e fusi orari in Go|Istanti, durate e fusi orari in Go]]"
---

# Go - Timestamp, giorni locali e timeout

## Normalizzare un timestamp in UTC

Funzione di package, import `time`. Il testo deve includere `Z` o un offset: `2024-03-31T12:00:00+02:00` diventa `2024-03-31T10:00:00Z`. `RFC3339Nano` mantiene le frazioni fino ai nanosecondi senza aggiungere zeri inutili.

```go
func timestampUTC(testo string) (string, error) {
	t, err := time.Parse(time.RFC3339Nano, testo)
	if err != nil {
		return "", err
	}
	return t.UTC().Format(time.RFC3339Nano), nil
}
```

## Filtrare gli eventi di un giorno della sede

Import: `time` e `fmt`. Passa una location già caricata con `time.LoadLocation("Europe/Rome")`, controllandone l'errore. La ricetta usa due mezzanotti locali, come nel caso di Roma: il 31 marzo 2024 delimitano **23 ore**, non 24.

```go
func limitiGiorno(data string, sede *time.Location) (time.Time, time.Time, error) {
	if sede == nil {
		return time.Time{}, time.Time{}, fmt.Errorf("fuso della sede mancante")
	}
	inizio, err := time.ParseInLocation("2006-01-02", data, sede)
	if err != nil {
		return time.Time{}, time.Time{}, err
	}
	return inizio, inizio.AddDate(0, 0, 1), nil
}
```

Applica `!evento.Before(inizio) && evento.Before(fine)`: la prima mezzanotte è inclusa, la seconda appartiene al giorno successivo. Per sedi con transizioni a mezzanotte, stabilisci come gestire le ore locali mancanti o ambigue.

## Leggere un timeout dalla configurazione

Import: `time` e `fmt`. Accetta `"250ms"` o `"1m30s"`; rifiuta `"250"` senza unità. La verifica `d <= 0` è una scelta di questa configurazione: `ParseDuration` da sola accetta anche zero e durate negative.

```go
func timeoutPositivo(testo string) (time.Duration, error) {
	d, err := time.ParseDuration(testo)
	if err != nil {
		return 0, fmt.Errorf("timeout %q: %w", testo, err)
	}
	if d <= 0 {
		return 0, fmt.Errorf("il timeout deve essere positivo: %s", d)
	}
	return d, nil
}
```

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Istanti, durate e fusi orari in Go|Teoria: perché un giorno civile non equivale a 24 ore]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Cancellazione e timeout|Passare il timeout a un context]]

## Fonti

- [Go: layout per parsing e formattazione](https://pkg.go.dev/time#pkg-constants)
- [Go: ParseInLocation](https://pkg.go.dev/time#ParseInLocation)
- [Go: ParseDuration e unità accettate](https://pkg.go.dev/time#ParseDuration)
