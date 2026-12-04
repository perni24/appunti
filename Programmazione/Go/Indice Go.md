# Indice Go

- [[Programmazione/Go/Promemoria/Indice Promemoria Go|Promemoria Go: sintassi, ricette e comandi]]
- [[Programmazione/Indice Programmazione|Tutti i percorsi di Programmazione]]

## Percorso Base

### Primi passi

1. [[Programmazione/Go/Pagine/Dal modulo al primo eseguibile Go|Dal modulo al primo eseguibile Go]]
2. [[Programmazione/Go/Pagine/Variabili, costanti e tipi di base in Go|Variabili, costanti e tipi di base in Go]]
3. [[Programmazione/Go/Pagine/Condizioni, cicli e funzioni in Go|Condizioni, cicli e funzioni in Go]]

### Dati e collezioni

1. [[Programmazione/Go/Pagine/Array e slice in Go|Array e slice: lunghezza, capacità e append]]
2. [[Programmazione/Go/Pagine/Mappe in Go|Mappe: presenza delle chiavi e ordine di iterazione]]
3. [[Programmazione/Go/Pagine/Stringhe, byte e rune in Go|Stringhe, byte e rune: leggere il testo UTF-8]]
4. [[Programmazione/Go/Pagine/Struct e puntatori in Go|Struct e puntatori: copie e modifiche tramite indirizzo]]

## Percorso Intermedio

### Organizzazione del codice

1. [[Programmazione/Go/Pagine/Package, import e directory internal in Go|Package e import: il confine delle directory internal]]
2. [[Programmazione/Go/Pagine/Dipendenze e versioni dei moduli in Go|Dipendenze: versioni, go.mod, go.sum e go mod tidy]]
3. [[Programmazione/Go/Pagine/Metodi, receiver e interfacce in Go|Metodi e receiver: soddisfare un'interfaccia]]
4. [[Programmazione/Go/Pagine/Tipi definiti e alias in Go|Tipi definiti e alias: distinguere gli ID o rinominare lo stesso tipo]]
5. [[Programmazione/Go/Pagine/Costanti tipizzate e iota in Go|Costanti tipizzate e iota: valore zero, stati ammessi e codici stabili]]
6. [[Programmazione/Go/Pagine/Embedding e composizione di struct in Go|Embedding: incorporare un tipo o delegare a un campo con nome]]
7. [[Programmazione/Go/Pagine/Composizione di interfacce in Go|Comporre le interfacce: quando richiedere io.ReadWriter]]
8. [[Programmazione/Go/Pagine/Asserzioni di tipo e type switch in Go|Interfacce: verificare il tipo dinamico e scegliere il caso corretto]]
9. [[Programmazione/Go/Pagine/Gestione e wrapping degli errori in Go|Errori: aggiungere contesto e usare errors.Is ed errors.As]]
10. [[Programmazione/Go/Pagine/Risorse, defer, panic e recover in Go|Risorse: distinguere defer, panic e recover]]
11. [[Programmazione/Go/Pagine/Funzioni come valori, callback e closure in Go|Funzioni come valori: passare callback e catturare stato]]

### Libreria standard

1. [[Programmazione/Go/Pagine/Leggere e scrivere flussi di byte in Go|Flussi di byte: letture parziali, scrittura ed EOF]]
2. [[Programmazione/Go/Pagine/Leggere e scrivere righe con bufio in Go|Testo per righe: Scanner, Reader e scrittura con buffer]]
3. [[Programmazione/Go/Pagine/Istanti, durate e fusi orari in Go|Tempo: istanti, durate e calcoli di calendario nel fuso della sede]]
4. [[Programmazione/Go/Pagine/Record CSV e flussi di dati in Go|CSV: record multilinea, struttura del file ed errori di scrittura]]
5. [[Programmazione/Go/Pagine/Decodificare JSON in Go|JSON: scegliere la destinazione, validare i campi e conservare la precisione]]
6. [[Programmazione/Go/Pagine/Scrivere JSON in Go|JSON in uscita: campi omessi, valori nulli e scrittura su un writer]]
7. [[Programmazione/Go/Pagine/Log strutturati con slog in Go|Logging: eventi strutturati, livelli e separazione della diagnostica]]
8. [[Programmazione/Go/Pagine/File system e risorse incorporate in Go|File system: scegliere tra risorse incorporate, disco e dati di test]]
9. [[Programmazione/Go/Pagine/Generare HTML con i template in Go|Template HTML: dati, escaping e rendering di una vista]]

## Percorso Avanzato

### Concorrenza e astrazioni

1. [[Programmazione/Go/Pagine/Goroutine, canali e select in Go|Goroutine, canali e select: chi invia, chi riceve, chi chiude]]
2. [[Programmazione/Go/Pagine/Scadenze e cancellazione con context in Go|Context: scadenze e cancellazione del lavoro]]
3. [[Programmazione/Go/Pagine/Stato condiviso e mutex in Go|Mutex e WaitGroup: proteggere dati e verificare le data race]]
4. [[Programmazione/Go/Pagine/Concorrenza limitata con un worker pool in Go|Worker pool: limitare le letture simultanee e fermare un lotto]]
5. [[Programmazione/Go/Pagine/Rate limiting lato client in Go|Rate limiting: distinguere frequenza degli avvii, burst e richieste in corso]]
6. [[Programmazione/Go/Pagine/Retry con backoff e cancellazione in Go|Retry: decidere quando riprovare e interrompere l'attesa con context]]
7. [[Programmazione/Go/Pagine/Jitter nei retry in Go|Jitter: distribuire i tentativi senza anticipare Retry-After]]
8. [[Programmazione/Go/Pagine/Generici e vincoli di tipo in Go|Generici: scegliere i vincoli e distinguere le interfacce]]
9. [[Programmazione/Go/Pagine/Iteratori e range su funzioni in Go|Iteratori: produrre valori con yield e fermarsi con break]]

### Runtime e memoria

1. [[Programmazione/Go/Pagine/Stack, heap ed escape analysis in Go|Stack e heap: leggere la decisione del compilatore]]
2. [[Programmazione/Go/Pagine/Garbage collector e limiti di memoria in Go|Garbage collector: heap vivo, GOGC e GOMEMLIMIT]]
3. [[Programmazione/Go/Pagine/Diagnosticare la memoria trattenuta in Go|Memoria trattenuta: perché quattro byte possono tenere vivo un intero record]]

## Applicazioni e Qualità

### Progetti e verifiche

1. [[Programmazione/Go/Pagine/CLI con flag, stream e codici di uscita in Go|CLI: flag, input/output e codici di uscita]]
2. [[Programmazione/Go/Pagine/Configurare una CLI Go da file ambiente e flag|Configurazione CLI: precedenza tra predefiniti, file JSON, ambiente e flag]]
3. [[Programmazione/Go/Pagine/Servizi HTTP e JSON in Go|HTTP e JSON: handler, client, timeout e httptest]]
4. [[Programmazione/Go/Pagine/Ricevere JSON in un endpoint HTTP in Go|Ricevere JSON: formato, limite in byte e validazione del documento]]
5. [[Programmazione/Go/Pagine/Errori HTTP con Problem Details in Go|Problem Details: distinguere errori con lo stesso stato HTTP]]
6. [[Programmazione/Go/Pagine/Middleware HTTP e log per richiesta in Go|Middleware HTTP: ordine, durata e log per richiesta]]
7. [[Programmazione/Go/Pagine/Arresto ordinato di un server HTTP in Go|Arresto HTTP: segnali, richieste in corso e tempo massimo di attesa]]
8. [[Programmazione/Go/Pagine/Retry-After nei client HTTP in Go|Client HTTP: rispettare Retry-After senza superare la scadenza]]
9. [[Programmazione/Go/Pagine/Paginazione a cursore nei client Go|Client HTTP: leggere tutte le pagine con un solo budget]]
10. [[Programmazione/Go/Pagine/Pool SQL e transazioni in Go|Database SQL: pool, parametri e transazioni]]
11. [[Programmazione/Go/Pagine/Riprendere un import paginato in Go|Import: salvare dati e cursore nello stesso commit e ripartire dopo uno stop]]
12. [[Programmazione/Go/Pagine/Migrazioni dello schema SQLite in Go|SQLite: cambiare lo schema mantenendo dati e checkpoint]]
13. [[Programmazione/Go/Pagine/Backup e ripristino di SQLite in Go|SQLite: verificare il backup riprendendo l'import su una copia]]
14. [[Programmazione/Go/Pagine/Contesa e timeout di SQLite in Go|SQLite occupato: distinguere lock e scadenza, riprovare la transazione]]
15. [[Programmazione/Go/Pagine/Leggere il piano di una query SQLite in Go|SQLite: leggere il piano e verificare l'indice della coda]]
16. [[Programmazione/Go/Pagine/Misurare una query SQLite in Go|SQLite: misurare la lettura completa della coda con e senza indice]]
17. [[Programmazione/Go/Pagine/Paginare una coda SQLite in Go|SQLite: paginare per priorità e nome, anche a pari merito]]
18. [[Programmazione/Go/Pagine/Assegnare un job SQLite a un worker in Go|SQLite: assegnare un job a un solo worker e proteggere il checkpoint]]
19. [[Programmazione/Go/Pagine/Recuperare job SQLite con una scadenza in Go|SQLite: recuperare una presa scaduta e rifiutare conferme tardive]]
20. [[Programmazione/Go/Pagine/Notifiche idempotenti per job ripetuti in Go|HTTP e SQLite: ripetere una notifica dopo un'interruzione senza duplicarla]]
21. [[Programmazione/Go/Pagine/Outbox transazionale con Go e SQLite|Outbox SQLite: confermare una pagina e registrare la notifica nello stesso commit]]
22. [[Programmazione/Go/Pagine/Quarantena delle notifiche in una outbox SQLite in Go|Outbox SQLite: isolare una notifica difettosa senza bloccare le successive]]
23. [[Programmazione/Go/Pagine/Pianificare i retry di una outbox SQLite in Go|Outbox SQLite: salvare le scadenze dei retry e rispettare la pausa della casella]]
24. [[Programmazione/Go/Pagine/Monitorare una outbox SQLite in Go|Outbox SQLite: distinguere pausa prevista, arretrato e mancato avanzamento]]
25. [[Programmazione/Go/Pagine/Archiviare le consegne di una outbox SQLite in Go|Outbox SQLite: archiviare le consegne senza alterare il monitoraggio]]
26. [[Programmazione/Go/Pagine/Riconciliare una outbox SQLite dopo un ripristino in Go|Outbox SQLite: confrontare mittente ripristinato, archivio e ricevute della casella]]
27. [[Programmazione/Go/Pagine/Test tabellari, esempi e fuzzing in Go|Test tabellari, sottotest, esempi e fuzzing]]
28. [[Programmazione/Go/Pagine/Testare tempo e cancellazione con synctest in Go|Test concorrenti: verificare una scadenza con il tempo virtuale]]
29. [[Programmazione/Go/Pagine/Benchmark, profiling e distribuzione in Go|Benchmark, profili di allocazione, binari e CI]]
