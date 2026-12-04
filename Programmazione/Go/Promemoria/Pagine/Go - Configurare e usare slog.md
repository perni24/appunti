---
date: 2026-11-30
title: "Go - Configurare e usare slog"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, logging, slog]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Log strutturati con slog in Go|Log strutturati con slog in Go]]"
---

# Go - Configurare e usare slog

Ricette per Go 1.21+. Passa un logger alle funzioni che ne hanno bisogno: per provarle puoi sostituire `os.Stderr` con un `bytes.Buffer` senza cambiare il logger globale.

## Cambiare livello senza ricreare il logger

Import: `io` e `log/slog`. Il valore iniziale di `slog.LevelVar` è `Info`. Con `logger, soglia := nuovoLogger(os.Stderr)` puoi attivare i dettagli con `soglia.Set(slog.LevelDebug)` e disattivarli con `soglia.Set(slog.LevelInfo)`.

```go
func nuovoLogger(diag io.Writer) (*slog.Logger, *slog.LevelVar) {
	soglia := new(slog.LevelVar)
	handler := slog.NewJSONHandler(diag, &slog.HandlerOptions{Level: soglia})
	return slog.New(handler), soglia
}
```

## Collegare più eventi allo stesso lotto

Import: `log/slog`. Gli attributi aggiunti con `With` **prima** di `WithGroup` restano alla radice; quelli aggiunti dopo appartengono al gruppo. Il logger originale non cambia.

```go
func loggerLotto(base *slog.Logger, id string) *slog.Logger {
	return base.With(slog.String("lotto", id)).WithGroup("importazione")
}
```

Con `loggerLotto(logger, "L17").Info("fine", slog.Int("record", 8))`, l'handler JSON emette `"lotto":"L17"` e `"importazione":{"record":8}`. Usa un identificatore di lotto non sensibile.

## Esporre solo i campi ammessi di un valore

Import: `log/slog`. Implementa `LogValue` e scegli esplicitamente cosa registrare. Nell'esempio `Nome` è un'etichetta pubblica, non un URL con credenziali.

```go
type Sorgente struct {
	Nome  string
	Token string
}

func (s Sorgente) LogValue() slog.Value {
	return slog.GroupValue(slog.String("nome", s.Nome))
}
```

Passa il valore come `slog.Any("sorgente", s)`: nel JSON il gruppo contiene solo `nome`. Non è un filtro globale: `fmt.Sprintf` sulla struct o un attributo costruito direttamente da `s.Token` aggirano questa rappresentazione.

## Collegamenti

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Indice Promemoria Go]]
- [[Programmazione/Go/Pagine/Log strutturati con slog in Go|Teoria: eventi, livelli, handler e separazione degli stream]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Flag e stream della CLI|Usare stderr per la diagnostica della CLI]]

## Fonti

- [Go: soglia dinamica con slog.LevelVar](https://pkg.go.dev/log/slog#LevelVar)
- [Go: Logger.WithGroup](https://pkg.go.dev/log/slog#Logger.WithGroup)
- [Go: personalizzare la rappresentazione con LogValuer](https://pkg.go.dev/log/slog#LogValuer)
