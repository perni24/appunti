# Indice Promemoria Go

- [[Programmazione/Go/Indice Go|Percorso di studio Go]]
- [[Programmazione/Promemoria/Indice Promemoria|Promemoria di tutti i linguaggi]]

## Linguaggio e dati

- [[Programmazione/Go/Promemoria/Pagine/Go - Sintassi e funzioni|Sintassi e funzioni]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Passare callback e catturare variabili|Callback: fermare una visita, ricordare un lotto e catturare variabili del ciclo]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Convertire interi e testo|Convertire interi e testo: sintassi, limiti e formato decimale]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Timestamp, giorni locali e timeout|Tempo: normalizzare un timestamp, filtrare un giorno e leggere un timeout]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Slice e mappe|Slice e mappe]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Ordinare e cercare in una slice|Ordinare una slice, cercare e inserire senza perdere l'ordine]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Stringhe e UTF-8|Stringhe e UTF-8]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Struct, metodi e interfacce|Struct, receiver ed embedding: verificare un'interfaccia]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Rinominare un tipo pubblico con un alias|Rinominare un tipo pubblico senza cambiare subito i chiamanti]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Usare codici stabili per gli stati di un ordine|Leggere e scrivere codici di stato indipendenti da iota]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Verificare il tipo di un valore|Tipo dinamico: leggere un campo, verificare una capacità o accettare più formati]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Generici e vincoli|Generici: scegliere tra any, comparable e tipi sottostanti]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Filtrare e limitare sequenze|Iteratori: filtrare, prendere i primi N e confrontare due sequenze]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Gestione degli errori|Gestione degli errori]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Chiudere le risorse con defer|Chiudere file con defer e conservare gli errori di chiusura]]

## Concorrenza

- [[Programmazione/Go/Promemoria/Pagine/Go - Goroutine e canali|Goroutine e canali]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Cancellazione e timeout|Cancellazione e timeout con context]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Mutex e stato condiviso|Mutex: aggiornare e copiare una mappa condivisa]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Elaborare un lotto con un worker pool|Worker pool: distribuire gli indici e verificare la cancellazione]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Limitare la frequenza delle richieste HTTP|Rate limiting: aspettare un permesso prima di ogni invio HTTP]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Riprovare una lettura con backoff|Retry: limitare tentativi e pause, verificare gli istanti di avvio]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Distribuire i tentativi con jitter|Jitter: estrarre la pausa locale o aggiungere tempo dopo il minimo HTTP]]

## Ambiente ed esecuzione

- [[Programmazione/Go/Promemoria/Pagine/Go - Comandi del modulo|Comandi del modulo e controllo delle dipendenze]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Importare package internal|Organizzare gli import: package condiviso o interno a un comando]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Build e verifica dei binari|Build: provare il binario locale e verificare il target]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Elencare e leggere risorse incorporate|Risorse del binario: cambiare radice, elencare file e leggere una scheda facoltativa]]

## Test e misure

- [[Programmazione/Go/Promemoria/Pagine/Go - Distinguere allocazioni e memoria trattenuta|Memoria: confrontare il vivo tra due profili e separarlo dal totale allocato]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Testare un canale con ingresso e uscita separati|Provare un protocollo io.ReadWriter con ingresso e uscita separati]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Scrivere test tabellari|Scrivere test tabellari: risultati attesi ed errori]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Testare un handler HTTP|Testare un handler HTTP senza aprire una porta]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Comandi di test|Comandi di test e copertura]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Verificare timeout e cancellazione con synctest|synctest: annullare una lettura e attendere la pulizia del worker]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Benchmark e profili|Benchmark: misurare tempo, allocazioni e uso della CPU]]

## Applicazioni

- [[Programmazione/Go/Promemoria/Pagine/Go - Copiare e leggere flussi con un limite|Flussi: copiare byte, leggere un campo fisso o imporre una dimensione massima]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Leggere e scrivere testo per righe|Testo: limitare le singole righe, conservare i terminatori e controllare il flush]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Flag e stream della CLI|CLI: flag, stdin e codici di uscita]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Combinare file ambiente e flag|CLI: caricare il file, leggere l'ambiente e applicare i flag espliciti]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Configurare e usare slog|Log: cambiare livello, raggruppare eventi e scegliere i campi]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Importare ed esportare CSV|CSV: validare l'intestazione, importare ed esportare record]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Validare un documento JSON|JSON: documento singolo, campi obbligatori e ID esatti]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Esportare documenti e righe JSON|JSON: aggiornamenti parziali, liste vuote ed esportazione per righe]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Richieste HTTP e risposte JSON|HTTP: inviare e leggere JSON]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Rispettare Retry-After in una GET|HTTP: ripetere una GET dopo 429 o 503 rispettando Retry-After]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Leggere un catalogo pagina per pagina|HTTP: seguire i cursori senza perdere filtri o risultati]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Salvare pagina e checkpoint in SQLite|Import: riprendere una lettura paginata da un checkpoint SQLite]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Migrare un catalogo SQLite dalla v1 alla v2|SQLite: verificare la versione e applicare una migrazione v1 → v2]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Provare il ripristino di un catalogo SQLite|SQLite: creare un backup e provare il ripristino senza toccare l'originale]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Riprovare una transazione SQLite occupata|SQLite: riconoscere BUSY e ripetere solo il lavoro annullato]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Ispezionare il piano della coda SQLite|SQLite: confrontare i piani della coda senza modificare gli indici]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Confrontare i tempi della coda SQLite|SQLite: eseguire il benchmark e leggere i tempi per coda completa]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Leggere una pagina della coda SQLite|SQLite: leggere la prima pagina e continuare dal cursore composto]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Prendere e confermare un job SQLite|SQLite: prendere il prossimo job libero e confermare solo la propria pagina]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Rinnovare e recuperare un job SQLite|SQLite: rinnovare il lease o riprendere dal checkpoint dopo la scadenza]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Ripetere una notifica senza duplicarla|HTTP: ripetere un deposito e riconoscere successo, duplicato o conflitto]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Inviare le notifiche pendenti con SQLite|Outbox: consegnare una notifica pendente e confermare l'invio]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Isolare e riesaminare una notifica SQLite|Outbox: diagnosticare le notifiche isolate e riabilitare una sola riga]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Rinviare una notifica senza bloccare la coda|Outbox: scegliere una notifica pronta e riaprire un budget esaurito]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Diagnosticare una outbox SQLite|Outbox: leggere gli stati e confrontare due campioni senza inviare notifiche]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Archiviare le notifiche consegnate a lotti|Outbox: vedere le candidate, archiviare un lotto e verificare lo storico]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Confrontare outbox e casella su copie SQLite|Ripristino: produrre un rapporto per esecuzione senza inviare notifiche]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Validare un body JSON HTTP|HTTP: validare il body JSON e distinguere 400, 413 e 415]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Scrivere e leggere Problem Details|HTTP: inviare Problem Details e riconoscere il tipo di errore nel client]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Correlare e misurare richieste HTTP|HTTP: assegnare un request ID e misurare la durata dell'handler]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Fermare un server HTTP|HTTP: chiudere il listener e attendere le richieste in corso]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Servire pagine HTML da template|HTTP: caricare una vista e restituire HTML senza inviare pagine parziali su errore di rendering]]
- [[Programmazione/Go/Promemoria/Pagine/Go - Query SQL e transazioni|SQL: leggere righe e gestire transazioni]]
