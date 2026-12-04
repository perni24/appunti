---
date: 2026-12-01
title: "Configurare una CLI Go da file, ambiente e flag"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, cli, configurazione]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/CLI con flag, stream e codici di uscita in Go|CLI con flag, stream e codici di uscita in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Combinare file ambiente e flag|Go - Combinare file, ambiente e flag]]"
---

# Configurare una CLI Go da file, ambiente e flag

## Sintesi

Il file del catalogo abilita i numeri di riga. Lanciando il programma senza flag vuoi conservare quella scelta; lanciandolo con `-numeri=false` vuoi disattivarla. Un semplice `bool` inizializzato a `false` non distingue i due comandi. Tieni separati **il valore** e **la presenza dell'opzione** fino a quando hai combinato tutte le sorgenti.

## Chi decide il valore

Per questa CLI vale la regola **predefiniti < file JSON < ambiente < flag**. È una scelta dell'applicazione, non un comportamento automatico di Go. La regola si applica a ogni campo separatamente: cambiare il limite non deve azzerare la numerazione.

| Sorgente | Come riconoscere una scelta esplicita | Se manca |
| --- | --- | --- |
| Predefiniti | Il programma parte con limite 20 e numerazione disattivata | Non serve una configurazione esterna. |
| File JSON | Campo puntatore non nil, anche se punta a zero o false | Nell'esempio sia campo assente sia `null` significano «eredita». |
| Ambiente | Il secondo risultato di `os.LookupEnv` è `true` | Se è `false`, il file resta valido. Una stringa presente ma vuota non è un numero o un booleano valido. |
| Riga di comando | Dopo `Parse`, `FlagSet.Visit` visita solo i flag impostati | Il valore usato per registrare il flag non sovrascrive i livelli precedenti. |

## Esempio: osservare la precedenza per campo

Qui `Livello` rappresenta solo le opzioni fornite da una sorgente; `Config` è il risultato pronto per l'uso. Il limite è il numero massimo di titoli: **zero significa nessun titolo**, un numero negativo è un errore. L'esempio isola la composizione; le tre ricette collegate leggono davvero JSON, ambiente e argomenti.

```go
package main

import (
	"fmt"
	"log"
)

type Config struct {
	Limite int
	Numeri bool
}

type Livello struct {
	Limite *int  `json:"limite"`
	Numeri *bool `json:"numeri"`
}

func risolvi(file, ambiente, flagCLI Livello) (Config, error) {
	c := Config{Limite: 20}
	for _, s := range []struct {
		nome string
		dati Livello
	}{{"file", file}, {"ambiente", ambiente}, {"flag", flagCLI}} {
		if n := s.dati.Limite; n != nil {
			if *n < 0 {
				return Config{}, fmt.Errorf("%s: limite negativo", s.nome)
			}
			c.Limite = *n
		}
		if b := s.dati.Numeri; b != nil {
			c.Numeri = *b
		}
	}
	return c, nil
}

func main() {
	cinquanta, cinque, zero := 50, 5, 0
	si, no := true, false
	file := Livello{Limite: &cinquanta, Numeri: &si}
	env := Livello{Limite: &cinque}
	cli := Livello{Limite: &zero, Numeri: &no}

	mostra := func(nome string, f, e, a Livello) {
		c, err := risolvi(f, e, a)
		if err != nil {
			log.Fatal(err)
		}
		fmt.Printf("%s: limite=%d numeri=%t\n", nome, c.Limite, c.Numeri)
	}
	mostra("base", Livello{}, Livello{}, Livello{})
	mostra("file", file, Livello{}, Livello{})
	mostra("ambiente", file, env, Livello{})
	mostra("flag", file, env, cli)
}
```

```text
base: limite=20 numeri=false
file: limite=50 numeri=true
ambiente: limite=5 numeri=true
flag: limite=0 numeri=false
```

Il passaggio decisivo è il terzo: l'ambiente cambia solo `Limite`, quindi `Numeri` resta `true`. Nell'ultimo passaggio i puntatori sono entrambi presenti: i valori zero vengono applicati, non scartati.

## Errori da rendere visibili

- **Precedenza non significa ignorare gli errori.** Qui una sorgente fornita deve essere valida anche se una successiva vincerebbe: un limite negativo nel file resta un errore anche con `-limite=5`. Non avviare il comando con una configurazione parziale.
- **Un percorso esplicito è un impegno.** Senza `-config` il file può mancare; se l'utente indica un percorso inesistente o illeggibile, segnala il percorso e la causa. Non ripiegare silenziosamente sui predefiniti.
- **Fai il parsing dei flag una sola volta.** Puoi così ottenere il percorso del file e gestire `-h` prima di leggere disco o ambiente. Applica però i valori dei flag *per ultimi*. L'ordine di lettura non deve coincidere con l'ordine di precedenza.

## Collegamenti

- [[Programmazione/Go/Promemoria/Pagine/Go - Combinare file ambiente e flag|Ricette: caricare il file, leggere l'ambiente e risolvere la CLI]]
- [[Programmazione/Go/Pagine/Decodificare JSON in Go|Campi opzionali, valori nulli e chiavi sconosciute]]
- [[Programmazione/Go/Pagine/CLI con flag, stream e codici di uscita in Go|Tenere aiuto e diagnostica fuori da stdout]]

## Fonti

- [Go: os.LookupEnv](https://pkg.go.dev/os#LookupEnv), [FlagSet.Visit](https://pkg.go.dev/flag#FlagSet.Visit) e [sintassi dei flag booleani](https://pkg.go.dev/flag#hdr-Command_line_flag_syntax).
