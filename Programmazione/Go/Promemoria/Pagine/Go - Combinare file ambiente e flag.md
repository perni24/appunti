---
date: 2026-12-01
title: "Go - Combinare file, ambiente e flag"
area: Programmazione
topic: Go
type: operational-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, promemoria, cli, configurazione]
aliases: []
prerequisites: []
related:
  - "[[Programmazione/Go/Pagine/Configurare una CLI Go da file ambiente e flag|Configurare una CLI Go da file, ambiente e flag]]"
---

# Go - Combinare file, ambiente e flag

Le ricette vanno nello stesso package di `Config`, `Livello` e `risolvi` della [[Programmazione/Go/Pagine/Configurare una CLI Go da file ambiente e flag|nota sulla precedenza]]. Per controllare la fine del file riusano [[Programmazione/Go/Promemoria/Pagine/Go - Validare un documento JSON|decodificaUnico]].

## Leggere il file solo se richiesto

Import: `bytes`, `encoding/json`, `fmt`. Passa `os.ReadFile` per piccoli file locali. Percorso vuoto significa «nessun file»; altrimenti gli errori non sono facoltativi. Il documento deve essere un oggetto, anche vuoto, non `null`.

```go
func livelloFile(percorso string, leggi func(string) ([]byte, error)) (Livello, error) {
	if percorso == "" {
		return Livello{}, nil
	}
	b, err := leggi(percorso)
	if err != nil {
		return Livello{}, fmt.Errorf("config %q: %w", percorso, err)
	}
	d := json.NewDecoder(bytes.NewReader(b))
	d.DisallowUnknownFields()
	var p *Livello
	if err := decodificaUnico(d, &p); err != nil {
		return Livello{}, fmt.Errorf("config %q: %w", percorso, err)
	}
	if p == nil {
		return Livello{}, fmt.Errorf("config %q: atteso un oggetto", percorso)
	}
	return *p, nil
}
```

## Applicare solo le variabili presenti

Import: `fmt`, `strconv`. In produzione passa `os.LookupEnv`; nei test usa una funzione che cerca in una mappa. Una variabile presente ma non interpretabile produce un errore con il nome dell'opzione.

```go
func livelloAmbiente(cerca func(string) (string, bool)) (Livello, error) {
	var p Livello
	if s, ok := cerca("CATALOGO_LIMITE"); ok {
		n, err := strconv.Atoi(s)
		if err != nil {
			return Livello{}, fmt.Errorf("CATALOGO_LIMITE: %w", err)
		}
		p.Limite = &n
	}
	if s, ok := cerca("CATALOGO_NUMERI"); ok {
		b, err := strconv.ParseBool(s)
		if err != nil {
			return Livello{}, fmt.Errorf("CATALOGO_NUMERI: %w", err)
		}
		p.Numeri = &b
	}
	return p, nil
}
```

## Applicare solo i flag passati

Import: `flag`, `fmt`, `io`. Passa `os.Args[1:]`, `os.ReadFile`, `os.LookupEnv` e `os.Stderr` a `configura`. Questa CLI non accetta argomenti posizionali. Per disattivare la numerazione usa `-numeri=false`, non `-numeri false`.

```go
func configura(args []string, leggi func(string) ([]byte, error),
	cerca func(string) (string, bool), diag io.Writer) (Config, error) {
	fs := flag.NewFlagSet("catalogo", flag.ContinueOnError)
	fs.SetOutput(diag)
	percorso := fs.String("config", "", "percorso del file JSON")
	limite := fs.Int("limite", 0, "numero massimo di titoli")
	numeri := fs.Bool("numeri", false, "mostra il numero di riga")
	if err := fs.Parse(args); err != nil {
		return Config{}, err
	}
	if fs.NArg() != 0 {
		return Config{}, fmt.Errorf("argomento inatteso: %q", fs.Arg(0))
	}
	var cli Livello
	fs.Visit(func(f *flag.Flag) {
		switch f.Name {
		case "limite":
			cli.Limite = limite
		case "numeri":
			cli.Numeri = numeri
		}
	})
	file, err := livelloFile(*percorso, leggi)
	if err != nil {
		return Config{}, err
	}
	env, err := livelloAmbiente(cerca)
	if err != nil {
		return Config{}, err
	}
	return risolvi(file, env, cli)
}
```

Per `-h`, `configura` restituisce `flag.ErrHelp` dopo aver scritto l'aiuto su `diag`: il chiamante termina con successo senza eseguire il lavoro. I valori iniziali dei flag sono segnaposto per il parser; i predefiniti effettivi vivono in `risolvi`.

## Collegamenti

- [[Programmazione/Go/Pagine/Configurare una CLI Go da file ambiente e flag|Teoria: combinare i livelli per campo]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Flag e stream della CLI|Gestire argomenti, aiuto e codice di uscita nel main]]

## Fonti

- [Go: flag.FlagSet](https://pkg.go.dev/flag#FlagSet), [os.LookupEnv](https://pkg.go.dev/os#LookupEnv) e [strconv.ParseBool](https://pkg.go.dev/strconv#ParseBool).
