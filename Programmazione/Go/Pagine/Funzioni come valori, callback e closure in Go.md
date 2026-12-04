---
date: 2026-12-01
title: "Funzioni come valori, callback e closure in Go"
area: Programmazione
topic: Go
type: technical-note
status: "non revisionato"
publish: true
difficulty: intermedio
tags: [go, funzioni, callback, closure]
aliases: []
prerequisites:
  - "[[Programmazione/Go/Pagine/Condizioni, cicli e funzioni in Go|Condizioni, cicli e funzioni in Go]]"
related:
  - "[[Programmazione/Go/Promemoria/Pagine/Go - Passare callback e catturare variabili|Go - Passare callback e catturare variabili]]"
---

# Funzioni come valori, callback e closure in Go

## Sintesi

In Go puoi scegliere **quale operazione eseguire** senza eseguirla subito. Se `etichetta` ha tipo `func(string) string`, allora `f := etichetta` assegna la funzione; `s := etichetta("Reti")` la chiama e assegna il testo restituito.

- **Valore funzione:** puoi assegnarlo a una variabile, passarlo a un'altra funzione o restituirlo. La firma indica i tipi dei parametri e dei risultati, non i loro nomi.
- **Callback:** è il ruolo della funzione passata a chi dovrà chiamarla. Non significa «asincrona»: un ciclo può chiamarla subito, una volta per elemento e nella stessa goroutine.
- **Closure:** una funzione letterale può usare le variabili del contesto in cui è definita. Cattura le **variabili**, non una fotografia dei loro valori. Una closure può quindi ricordare uno stato fra due chiamate.

## Esempio: numerare le etichette di due lotti

Il ciclo sa stampare un elenco ma non decide come numerarlo. Riceve una callback; chi la crea decide a quale lotto appartiene il contatore.

```go
package main

import "fmt"

func nuovaEtichetta(lotto string) func(string) string {
	numero := 0
	return func(titolo string) string {
		numero++
		return fmt.Sprintf("%s/%d: %s", lotto, numero, titolo)
	}
}

func stampaElenco(titoli []string, etichetta func(string) string) {
	for _, titolo := range titoli {
		fmt.Println(etichetta(titolo))
	}
}

func main() {
	prima := nuovaEtichetta("A")
	stampaElenco([]string{"Reti", "Sistemi"}, prima)
	stessa := prima
	fmt.Println(stessa("Database"))

	seconda := nuovaEtichetta("B")
	fmt.Println(seconda("Reti"))
}
```

```text
A/1: Reti
A/2: Sistemi
A/3: Database
B/1: Reti
```

`stessa := prima` non esegue di nuovo `nuovaEtichetta`: entrambe le variabili permettono di chiamare la closure che usa lo stesso `numero`. Invece ogni chiamata a `nuovaEtichetta` crea un proprio contatore, che rimane accessibile anche dopo il ritorno della funzione esterna.

## Leggere il contratto di una callback

Nel promemoria sulle righe, `visitaTitoli(src, usa)` riceve una `func(string) error`. Chi visita legge il titolo; chi passa `usa` decide se accettarlo, salvarlo o rifiutarlo. È il **codice di visita**, non il tipo `func`, a stabilire che il primo errore fermi il ciclo. I titoli già salvati non vengono annullati automaticamente.

Quando progetti una callback chiarisci **quando** verrà chiamata, se sarà conservata dopo il ritorno e che effetto avranno gli errori. Se l'operazione non varia e non devi trasportare stato, una normale chiamata diretta è più semplice.

## Errori comuni

- **Invocare una funzione assente.** Il valore zero di un tipo funzione è `nil`; chiamarlo causa un panic. Se la callback è obbligatoria, dichiaralo o controlla `f == nil`. Non puoi confrontare due funzioni con `f == g`.
- **Condividere un contatore senza volerlo.** Copiare la closure non isola i dati catturati. Se più goroutine devono modificarli, occorre sincronizzare gli accessi oppure assegnare uno stato indipendente a ciascuna.
- **Conservare callback costruite in un ciclo.** Con la semantica Go 1.22+, `for _, titolo := range titoli` dichiara un nuovo `titolo` per iterazione. Con `for _, titolo = range titoli` si riassegna invece una variabile già esistente: le callback chiamate dopo il ciclo ne vedono tutte il valore finale.

## Collegamenti

- [[Programmazione/Go/Pagine/Iteratori e range su funzioni in Go|La callback yield: quando il consumatore chiede al produttore di fermarsi]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Passare callback e catturare variabili|Ricette: fermare una visita, rilevare duplicati e conservare callback]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Leggere e scrivere testo per righe|Callback su ogni riga letta]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Importare ed esportare CSV|Callback su ogni record CSV valido]]
- [[Programmazione/Go/Pagine/Stato condiviso e mutex in Go|Proteggere lo stato condiviso tra goroutine]]

## Fonti

- [Specifica Go: tipi funzione](https://go.dev/ref/spec#Function_types), [funzioni letterali e cattura delle variabili](https://go.dev/ref/spec#Function_literals).
- [Specifica Go: variabili di iterazione in range](https://go.dev/ref/spec#For_range); [Go 1.22: cambiamento dei cicli](https://go.dev/doc/go1.22#language).
