# Storico recente

Questo file contiene un riepilogo operativo delle modifiche importanti al vault.

Non e uno storico completo: serve solo per aiutare l'utente o un modello LLM a riprendere il contesto tra una sessione e l'altra.

Mantieni solo le ultime 10 voci operative.

---

## 2026-12-03 - Programmazione: percorso HTML e CSS e avanzamento di Go

Aggiornamenti dal 30 novembre al 3 dicembre.

### Fatto

- Creato il percorso [[Programmazione/HTML e CSS/Indice HTML e CSS|HTML e CSS]] con nove note: dalla struttura del documento ai layout responsive. Gli esempi HTML e CSS sono verificati in Chrome con nove prove dedicate.
- Aggiunte quattro schede su tabelle dati, tipografia, contrasto e focus visibile. Il percorso comprende ora 13 note, ciascuna con un esempio provato in Chrome.
- Completato il posizionamento con tre schede: flusso e blocco di riferimento, sticky e fixed, contesti di sovrapposizione. Totale: 16 note e 17 prove in Chrome.
- Completati anche gli stili dei componenti: proprietà personalizzate e fallback, ordine dei layer e container query. Le 19 schede previste sono tutte presenti nell'indice; 20 prove cumulative superate in Chrome.
- Aggiunta al percorso base la nota su flusso normale, display e collasso dei margini. Estese le note sui moduli e sulle immagini senza duplicarle: 20 schede e 23 prove cumulative in Chrome.
- Completate tre schede su pseudo-elementi, transizioni e keyframe con movimento ridotto: 23 note HTML e CSS, 26 prove cumulative in Chrome.
- Aggiunto [[Programmazione/HTML e CSS/Promemoria/Indice Promemoria HTML e CSS|Promemoria HTML e CSS]]: sei schede operative, venti frammenti copiabili e rimandi alle 23 note del percorso. Verificati nel sito sia l'accesso dall'area sia quello dal portale dei promemoria.
- Aggiunti Percorso Avanzato e Applicazioni e Qualità all'indice HTML e CSS. Disponibili le prime due note su dimensionamento intrinseco e diagnosi dell'overflow; le voci pianificate restano testo semplice. Totale: 25 note principali, sei promemoria e 34 prove cumulative in Chrome.
- Completata la nota avanzata sui selettori relazionali e la specificità, collegata anche dalla nota introduttiva e dal promemoria sugli stati interattivi: 26 note principali e 36 prove cumulative in Chrome.
- Completato il Percorso Avanzato con [[Programmazione/HTML e CSS/Pagine/Dialoghi e popover nativi in HTML|Dialoghi e popover nativi in HTML]]. Le 27 note principali e i sei promemoria hanno ora 38 prove cumulative in Chrome.
- Iniziato il blocco Applicazioni e Qualità con [[Programmazione/HTML e CSS/Pagine/Validare il markup HTML|Validare il markup HTML]]. Provati i due documenti con Nu HTML Checker e con Chrome: l'area conta 28 note principali, sei promemoria e 39 prove browser.
- Aggiunta [[Programmazione/HTML e CSS/Pagine/Analizzare i fogli CSS con Stylelint|Analizzare i fogli CSS con Stylelint]]: provati preset, autocorrezione ed eccezione locale in un progetto temporaneo, più il comportamento in stampa. Totale: 29 note principali, sei promemoria e 40 prove browser.
- Aggiunta [[Programmazione/HTML e CSS/Pagine/Fallback CSS e miglioramento progressivo con supports|Fallback CSS e miglioramento progressivo con @supports]]. Provati il colore di riserva e la navigazione da tastiera con e senza griglia. Totale: 30 note principali, sei promemoria e 42 prove browser.
- Aggiunta [[Programmazione/HTML e CSS/Pagine/Web font e stabilità del layout|Web font e stabilità del layout]]. Provati un WOFF2 ritardato e una richiesta fallita; confrontati i ritorni a capo di due font di riserva. Totale: 31 note principali, sei promemoria e 44 prove browser.
- Completata l'ultima voce di Applicazioni e Qualità con [[Programmazione/HTML e CSS/Pagine/Verificare una pagina con browser e tecnologie assistive|Verificare una pagina con browser e tecnologie assistive]]. Il percorso pianificato comprende 32 note principali e sei promemoria. Superate 46 prove in Chrome, di cui le due nuove ripetute su Firefox.
- Aperto [[Programmazione/Go/Indice Go|Go]] nei linguaggi e nel percorso backend: tre note iniziali e un promemoria dei comandi. I tre programmi estratti dai Markdown sono stati compilati ed eseguiti con Go 1.27.4 su Windows; il promemoria è raggiungibile anche dal portale trasversale.
- Completato il blocco Go «Dati e collezioni»: quattro note su array e slice, mappe, stringhe e rune, struct e puntatori. Gli esempi includono l'output atteso e sono coperti da prove automatiche.
- Completato «Organizzazione del codice» in Go: cinque note con esempi su package e moduli, contratti dei metodi, cause degli errori e rilascio delle risorse. I progetti dimostrativi usano solo file locali e la libreria standard.
- Completato «Concorrenza e astrazioni» in Go: quattro note su terminazione delle goroutine, cancellazione con context, prenotazioni concorrenti sotto mutex e indicizzazione generica con chiavi tipizzate. Superate 16 prove con Go 1.27.4 su Windows; i tre esempi concorrenti e i rispettivi test sono stati eseguiti con `-race`.
- Completato «Progetti e verifiche»: superate tutte le 21 prove Go. Verificati il processo CLI, il servizio su loopback, il rollback su SQLite, una breve campagna di fuzzing, i profili CPU/memoria e i metadati del binario Linux amd64 compilato da Windows.
- Aggiunte cinque schede operative a [[Programmazione/Go/Promemoria/Indice Promemoria Go|Promemoria Go]]. Verificati con Go 1.27.4 i 15 frammenti estratti dai Markdown: cinque prove mirate, tutte superate.
- Aggiunti i promemoria su goroutine e canali, cancellazione con context e comandi di test. Provati i sei nuovi snippet e i sette comandi, inclusi selezione del sottotest, copertura, race detector e fuzzing sul package dei ripiani.
- Completati i tre promemoria Go «Applicazioni»: verificati nove snippet e una pipeline PowerShell con Go 1.27.4, risposte HTTP simulate e SQLite temporaneo. I casi coprono anche la chiusura del corpo HTTP su errore e il rollback dopo una scrittura rifiutata.
- Esteso il promemoria dei moduli Go con il controllo delle dipendenze; aggiunte due schede su benchmark e profili e sulla verifica dei binari per la distribuzione.
- Aggiunti due promemoria Go: tre ricette per scegliere i vincoli dei generici e una mappa di contatori con mutex e copie indipendenti. Provati i sei frammenti con Go 1.27.4, inclusi due rifiuti del compilatore e la prova concorrente con `-race`. Ogni nota teorica rimanda alla relativa scheda operativa.
- Aggiunte le ricette Go su `defer` e package `internal`: provati con Go 1.27.4 la chiusura per iterazione, i quattro esiti di scrittura e chiusura e l'import da due comandi fratelli prima e dopo lo spostamento del package.
- Aggiunto il blocco «Test e misure» nell'indice dei promemoria Go: due nuove schede per scrivere test tabellari e verificare un router HTTP in memoria, accanto ai comandi di test e ai benchmark già presenti.
- Ampliato «Linguaggio e dati» con due promemoria Go: conversioni decimali con limiti espliciti, ordinamento stabile e ricerca binaria nelle slice. Entrambe le schede sono collegate alle rispettive note di studio.
- Aggiunti al percorso Go una nota di libreria standard su istanti, durate e fusi e un promemoria su UTC, intervalli per giorno locale e timeout. Il confronto tra calendario e durata usa il cambio d'ora di Roma del 2024.
- Aggiunti la nota Go sui record CSV e il promemoria per importare ed esportare un catalogo. L'esempio distingue righe fisiche e record; le ricette separano errori della struttura, valori non validi ed errori di scrittura.
- Aggiunto il blocco Go su `log/slog`: una CLI distingue risultato e diagnostica, mentre il promemoria mostra soglia dinamica, attributi di un lotto e selezione dei campi da registrare.
- Aggiunte una nota su `io/fs` e `go:embed` e una scheda operativa per leggere le risorse distribuite col binario. Il percorso distingue file incorporati, file aggiornabili su disco e file in memoria per i test.
- Aggiunto il blocco Go su `html/template`: la nota usa una lista con un componente di riga; il promemoria carica le viste da `fs.FS` e distingue errori di parsing, rendering e scrittura della risposta HTTP.
- Aggiunto il blocco Go su `io.Reader` e `io.Writer`: letture parziali, EOF, copia, campi di lunghezza fissa e documenti con un limite in byte.
- Aggiunto il blocco Go su `bufio`: una nota confronta i token con le righe originali; il promemoria raccoglie lettura con limite per riga, conservazione dei terminatori e scrittura con controllo del flush.
- Aggiunte la nota sulle funzioni come valori e le ricette sulle callback. Le schede CSV e lettura per righe ora rimandano alla cattura delle variabili e al contratto degli errori.
- Aggiunto il blocco Go sugli iteratori: la nota distingue produttore, consumatore e ripetibilità; il promemoria applica il contratto di arresto a filtro, limite e confronto di sequenze.
- Aggiunto il blocco Go sulle asserzioni di tipo e sul type switch: verificare tipi concreti e capacità opzionali, distinguere un nil tipizzato e scegliere quando cercare un errore avvolto con errors.As.
- Aggiunto il blocco Go su `encoding/json`: scelta della destinazione, precisione dei numeri e distinzione tra lettura di un singolo documento e validazione dei campi. Le note HTTP rimandano alle ricette.
- Completato il versante di scrittura JSON: campi opzionali, liste vuote, differenza tra Marshal ed Encoder ed esportazione di record per riga con errori di scrittura.
- Aggiunto il blocco Go sulla configurazione di una CLI: precedenza per campo tra valori predefiniti, JSON, ambiente e flag, con una ricetta integrata per mantenere zero e false espliciti.
- Aggiunto il blocco Go sull'arresto ordinato di un server HTTP: dal segnale al completamento delle richieste, con una scadenza separata e una politica esplicita di chiusura forzata.
- Aggiunto il blocco Go sui middleware HTTP: ID assegnato dal server, log correlati per richiesta e misura della durata dell'handler anche per una rotta non trovata.
- Aggiunto il blocco Go sul body JSON di una POST: la verifica distingue formato, dimensione e documento riusando il validatore della scheda.
- Aggiunto Problem Details per la stessa POST: i due formati di errore condividono la validazione; il client distingue i due 415 usando il tipo e non il testo.
- Aggiunto il worker pool in «Concorrenza e astrazioni»: limite ai lavori simultanei, risultati in ordine e arresto cooperativo con conservazione della causa.
- Aggiunto il blocco su `testing/synctest`: tempo virtuale al confine del timeout, cancellazione dal padre e rilascio di un worker dopo la scadenza.
- Aggiunto il blocco Go sul retry di una lettura: errori temporanei riconosciuti, attese esponenziali con tetto e budget complessivo via context.
- Esteso il percorso ai client HTTP: interpretazione di `Retry-After` in secondi o come data, con al massimo una seconda GET e conservazione della risposta se il budget non basta.
- Aggiunte le due varianti di jitter: estrazione sull'intera finestra locale oppure solo sul tempo aggiuntivo dopo il minimo HTTP.
- Aggiunto il rate limiting lato client: un token bucket distingue frequenza e burst; un trasporto HTTP condiviso applica la stessa quota a worker e retry.
- Aggiunta la paginazione a cursore: filtri conservati, pagine vuote con continuazione, rilevazione dei cicli e scadenza unica per l'intera visita.
- Documentata la ripresa di un import paginato: ID e checkpoint nello stesso commit SQLite, stato finale esplicito e rifiuto delle pagine ormai obsolete.
- Aggiunta la migrazione SQLite del catalogo: adozione esplicita dei file non numerati e passaggio atomico a colonna priorità, indice dei job incompleti e versione 2.
- Aggiunti la nota e il promemoria sul backup SQLite: creazione con il catalogo aperto, verifica del checkpoint e ripresa su una terza copia senza modificare il backup.
- Aggiunti la nota e il promemoria sulla contesa SQLite in Go: budget del chiamante, attesa del pool e retry dell'intera transazione dopo un conflitto prima del commit.
- Aggiunti nota e promemoria sul piano SQLite della coda v2: confronto con e senza indice a parità di risultati, ricerca per soglia e lettura dei nodi da Go.
- Aggiunto il benchmark della coda: due letture complete sullo stesso catalogo temporaneo, controllo dei valori restituiti e misura a caldo separata dal popolamento.
- Aggiunta la paginazione keyset della coda SQLite: cursore su priorità e job, pareggi tra pagine e scelta fra dati correnti e vista stabile.
- Aggiunta la presa atomica di un job nella coda SQLite v3: un ID per assegnazione, conferma delle pagine vincolata al proprietario e al checkpoint, limiti in caso di crash.
- Aggiunta la v4 con lease a scadenza: presa o recupero atomico, rinnovo prima del termine, conferma tardiva rifiutata e migrazione bloccata in presenza di prese v3.
- Aggiunti la [[Programmazione/Go/Pagine/Notifiche idempotenti per job ripetuti in Go|casella di notifiche idempotenti]] e il promemoria del worker: l'identità di un deposito sopravvive al lease e un contenuto discordante non sovrascrive l'originale.

### Prossimi passi

- Nessuna voce pianificata resta da scrivere nell'indice HTML e CSS. Per raccogliere evidenza sugli annunci occorre eseguire la prova manuale con il lettore di schermo sulla piattaforma scelta.
- Go: disponibili 68 note principali e 66 promemoria. Dopo la [[Programmazione/Go/Pagine/Riconciliare una outbox SQLite dopo un ripristino in Go|prova di ripristino su copie di mittente e casella]], il percorso intermedio distingue [[Programmazione/Go/Pagine/Embedding e composizione di struct in Go|embedding nelle struct]] e [[Programmazione/Go/Pagine/Composizione di interfacce in Go|composizione di interfacce]], con il [[Programmazione/Go/Promemoria/Pagine/Go - Testare un canale con ingresso e uscita separati|test del protocollo PING/PONG]]. Aggiunta la scelta fra [[Programmazione/Go/Pagine/Tipi definiti e alias in Go|tipo distinto e alias]], con [[Programmazione/Go/Promemoria/Pagine/Go - Rinominare un tipo pubblico con un alias|migrazione di un nome pubblico verificabile dal package chiamante]].
- Completato l'ultimo argomento Go pianificato: [[Programmazione/Go/Pagine/Costanti tipizzate e iota in Go|costanti tipizzate e iota]] e [[Programmazione/Go/Promemoria/Pagine/Go - Usare codici stabili per gli stati di un ordine|codici stabili degli stati di un ordine]]. Non restano voci Go in programma negli indici attuali.
- Aggiunto il blocco avanzato **Runtime e memoria**: [[Programmazione/Go/Pagine/Stack, heap ed escape analysis in Go|escape analysis]], [[Programmazione/Go/Pagine/Garbage collector e limiti di memoria in Go|GC e metriche]] e [[Programmazione/Go/Pagine/Diagnosticare la memoria trattenuta in Go|laboratorio vista/copia]], con un [[Programmazione/Go/Promemoria/Pagine/Go - Distinguere allocazioni e memoria trattenuta|promemoria sui profili heap]].

## 2026-11-27 - GitHub: completati note principali e promemoria

### Fatto

- Revisionate le sette note di Fondamenti di GitHub. Verificati con Git in repository temporanei identità per clone, pubblicazione di un branch, aggiornamento del fork e file già tracciati. Nessuna operazione sull’account GitHub.
- Revisionate le sette note di Flusso di lavoro base. Verificati il diff a tre punti, staging e amend, la parentela dopo merge, squash e rebase; distinti feedback di review, blocco del merge e chiusura dell’issue.
- Revisionate le sei note di Interfaccia e strumenti. Corretti i filtri per le richieste di review e gli esempi di ricerca codice; provati in locale il commit selettivo, la ricerca su commit e file su disco, la lettura di un file a SHA fissato e la sintassi GFM.
- Revisionate le sette note di Collaborazione e project management. Chiariti gli effetti di Projects sulle issue, il passaggio da Discussion a issue, i template, gli owner dei file e la scelta dei controlli per i monorepo. Verificati localmente il modulo YAML e gli esempi Git.
- Revisionate le sette note di Protezione del repository. Distinti precedenza delle regole classiche e cumulo dei ruleset, check pre-merge e deploy Quartz, tag annotati e protezioni remote, accessi al repository e ownership per cartella.
- Revisionate le sette note di Sicurezza e supply chain. Verificati con i file del vault il percorso npm per Dependabot e una dipendenza transitiva di Quartz; distinti inventario e provenienza, alert e revoca, token personale e token del job.
- Revisionate le sette note di Fondamenti GitHub Actions. Il workflow Quartz mostra la differenza tra build e pubblicazione; gli esempi locali verificano la directory di npm, il passaggio di output tra job e l’assenza di un secret.
- Revisionate le sette note di CI con GitHub Actions. Corretti quattro riferimenti YAML spezzati; verificati gli script, il report JUnit dei test falliti, la matrix e la distinzione tra cache, artifact e pubblicazione.
- Revisionate le sette note di CD, release e deploy. Confrontati gli esempi Pages con il workflow del vault; verificati in locale l’archivio di release e i file del package npm senza pubblicare nulla.
- Revisionate le sette note di Actions avanzato. Distinti workflow e composite, run attivo e in attesa, cron locale e UTC, durata percepita e minuti complessivi dei runner. Eseguiti in locale gli esempi PowerShell della composite action e del debug.
- Revisionate le sette note di API e automazione: paginazione REST e GraphQL, verifica e riconsegna dei webhook, identità e permessi per il triage di issue e PR. Controlli su dati locali, senza operazioni sui repository remoti.
- Revisionate le sette note di Governance e manutenzione. Verificati in repository locali il ripristino da bundle, il piano di un mirror e il commit di un tag annotato; distinti trasferimento, archiviazione, release e deploy.
- Revisionate le sei procedure pratiche: primo push, apertura di una PR, protezione della base, CI, pubblicazione Quartz e gestione dei secret. Provati il confronto di una PR con base avanzata e il controllo locale di una credenziale fittizia.
- Revisionate le cinque checklist. Ogni decisione di condivisione, merge, accettazione del rischio, deploy o rilascio indica l'evidenza attesa. Ricontrollati in locale lo storico di un file rimosso e il commit dei tag leggeri e annotati.
- Revisionate le cinque note di troubleshooting: diagnosi di PR e conflitti, run e tentativi Actions, autorizzazioni e disponibilità dei secret. Riprodotti un diff vuoto con commit aggiuntivi e un conflitto con marcatori aggiunti all'indice per errore.
- Revisionati i sei promemoria finali: remote, workflow base, trigger, matrix e artifact, secret e OIDC, sicurezza repository. Verificati i riferimenti ai file del vault e la produzione del report TAP; aggiornati gli esempi dei permessi e di Dependabot.
- Percorso GitHub concluso: **99/99** note principali e **15/15** promemoria, con corrispondenza tra indici e file. Regressione GitHub: **85/85** test. La revisione tecnica non cambia lo stato di approvazione personale.

### Prossimi passi

- Nessuna scheda GitHub residua in questa passata. Ricontrollare gli esempi collegati quando cambiano il workflow Pages, il lockfile del sito o le versioni delle action.

## 2026-11-27 - Programmi open source: chiusi gli ultimi avvisi editoriali

### Fatto

- Completate le fonti e rivisti gli esempi di Aider, Bruno, MusicBrainz Picard e OpenSCAD. Verificato il foro passante della rondella con due esportazioni STL reali; le indicazioni sugli altri tre strumenti sono state controllate sui rispettivi manuali.
- Rapporto del vault: 911/911 documenti raggiungibili, nessun errore e nessun avviso editoriale. Il controllo non equivale all’approvazione personale delle note.

## 2026-11-26 - GitHub e Rust: completate le fonti dei promemoria segnalati

### Fatto

- Aggiunte fonti ufficiali e corretti gli esempi Git e GitHub CLI nelle nove schede segnalate. La scheda su issue e progetti mostra ora come aggiungere un’issue esistente a un Project.
- Provati in un repository locale temporaneo staging e ripristino, confronto tra branch divergenti, revert di un intervallo e tag annotato. I comandi GitHub sono stati verificati sulla documentazione, senza scritture remote.
- Aggiunti 19 riferimenti ufficiali ai sette promemoria Rust sul linguaggio; ricompilati ed eseguiti tutti i 33 esempi senza modificarli.

### Prossimi passi

- Le quattro schede open source ancora segnalate in questo passaggio sono state completate il 27 novembre.

## 2026-11-26 - Clean Code: revisione tecnica completata

### Fatto

- Revisionate le 12 note del capitolo. Gli esempi distinguono una rinomina da un cambiamento di contratto, una regola unica dalle sue copie e un tentativo registrato da una lettura riuscita. Nove prove sugli esempi superate.
- Completate le sette note di Strutture Dati e Modellazione. Verificati gli esempi di confronto per valore, DTO, invarianti, union e mutabilità; **15/15** prove complessive per le prime **19/109** note.
- Revisionate le otto note su file, moduli e ambiente: ingresso pubblico Node verificato da un consumatore, comandi del README eseguiti sul vault e script Prettier provati in isolamento. **20/20** prove sugli esempi per le prime **27/109** note.
- Completate le nove note di Programmazione ad Oggetti e Design: sostituibilità, DIP e ISP verificati sia nei tipi sia nel comportamento. **27/27** prove per le prime **36/109** note.
- Revisionate le sette note di Concetti Funzionali e Composizione: verificati anche l'ordine dei passaggi, la stabilità di una ricevuta e l'equivalenza delle guardie con valori mancanti. **34/34** prove per le prime **43/109** note.
- Completate le 15 note di Contratti, Tipi e Qualità: esempi e test collegati fra pagine, unità e valute esplicite, prova di integrazione su SQLite in memoria. **44/44** prove per le prime **58/109** note.
- Completate le sette note di Standard Library Pratica. Verificate assenza e guasto, scelta dei campi pubblici, doppia ora locale a Roma e creazione esclusiva di file su disco. **51/51** prove per le prime **65/109** note.
- Revisionate le nove note di Internals e Gestione Risorse. Verificati rollback SQLite, chiusura del writer, doppio errore di cleanup, letture in corso durante l'invalidazione e contratto dell'export legacy. **60/60** prove per le prime **74/109** note.
- Revisionate le sette note di Concorrenza e Parallelismo. Verificati gli ordini di completamento, i lock nativi Node, la contesa fra connessioni SQLite e la riconsegna simulata dopo un ack perso. **67/67** prove per le prime **81/109** note.
- Concluse le sei note rimanenti di Performance e Distribuzione: conteggio reale delle query SQLite, profilo CPU Node, allocazioni intermedie e transizioni delle sonde. Configurazione applicativa già revisionata. **73/73** prove per le prime **87/109** note.
- Revisionate le sette note di Web, API e Database. Verificati il percorso di emissione fattura dal controller a SQLite, il rollback dell'outbox, la paginazione a pari data e la migrazione con vecchi scrittori. **80/80** prove per le prime **94/109** note.
- Revisionate le sette note di Data, Automazione e LLM. Verificati listino CSV e scarti, celle ripetibili, rilancio della CLI e distinzione fra output valido, citazione presente e proposta da approvare. **87/87** prove per le prime **101/109** note.
- Completate le otto note di Tooling e Qualità del Codice, incluse le prove di soglia per il mutation testing e dello staging parziale per l'hook Git. Totale: **109/109** note e **95** prove verificate. Le otto pagine Quartz conservano tutti gli esempi e le fonti dei Markdown.

### Prossimi passi

- La revisione tecnica di Clean Code è conclusa; l'approvazione personale resta all'utente.

## 2026-11-26 - Strutture di progetto: PHP, Python e React

### Fatto

- Revisionate tutte e tre le schede e chiarita la scelta nell'indice: PHP server-rendered oppure frontend React e backend Python accoppiati tramite il contratto HTTP.
- Verificati template PHP con PHPUnit, transazioni SQLite, build JSX, type checking dell'API client e scambio di dati con le route FastAPI. Le quattro prove estraggono il codice direttamente dalle note.

### Prossimi passi

- Nessuna scheda di Strutture di progetto da revisionare in questo passaggio. Prossimo percorso proposto: [[Programmazione/Clean Code/Indice Clean Code|Clean Code]].

## 2026-11-25 - PostgreSQL: completate le note principali e i promemoria

### Fatto

- Revisionate le quattro note iniziali: sessioni e pool, ruoli dei processi e attese, memoria e piani di ordinamento, percorsi fisici e dimensioni. Fonti PostgreSQL 18 e PgBouncer nelle note.
- Verificati i dieci blocchi SQL su PostgreSQL 18.7 in un cluster temporaneo: sei prove superate. Build Quartz e controlli strutturali senza errori; i dettagli sono nel registro completo.
- Completate anche le cinque note di Setup e Amministrazione Base. Otto nuove prove su configurazione, ruoli, script e schemi: regressione cumulativa **14/14**.
- Revisionate le sei note rimanenti di SQL Fondamentale. Dieci nuove prove sui risultati e sugli errori SQL attesi; suite cumulativa **24/24**. Il rimando JSON e JSONB ora raggiunge il paragrafo della nota sui tipi.
- Completate le quattro note di Modellazione Dati. Eseguiti tutti i nove blocchi SQL: otto nuove prove, **32/32** complessive su PostgreSQL 18.7.
- Revisionate le sette note di SQL Avanzato: 15 blocchi SQL e 12 nuove prove, **44/44** complessive. Esempi con pareggi, cicli, scritture senza righe restituite, refresh e ricerca italiana.
- Completate le cinque note su integrità e logica di business: audit effettivo, regole di riscrittura, scorte positive, procedure e privilegi, estensioni per database. Dieci nuove prove, **54/54** complessive.
- Completate le quattro note su ACID, MVCC, isolamento e lock; nove nuove prove, **63/63** complessive. Le voci Deadlock e Advisory lock dell'indice portano ai rispettivi paragrafi.
- Revisionate le cinque note di Performance e Query Planning: indici, EXPLAIN, statistiche e manutenzione. Eseguiti i 16 blocchi SQL e dieci nuove prove, **73/73** complessive.
- Completato Storage, WAL e Manutenzione: revisionate WAL, Fillfactor e Tablespace, integrata la sezione TOAST nel layout dei file. Sei nuovi test, **79/79** complessivi; nessuna simulazione di crash o PITR.
- Revisionate le sette note di Scalabilità e alta affidabilità. Verificate replica fisica e logica tra istanze temporanee e selezione del writer con libpq: cinque nuove prove, **84/84** complessive su PostgreSQL 18.7.
- Completate le sei note di Sicurezza: ruoli, RLS, TLS, audit, segreti ed estensioni. Verificati accessi consentiti e negati, isolamento tra tenant, rotazione delle credenziali e identità TLS. Suite complessiva **90/90**.
- Revisionate le tre note rimanenti di Osservabilità e troubleshooting. L'indice ora porta alle sezioni per sessioni, statement aggregati e EXPLAIN in produzione. Sei nuove prove su log reali, lock e contatori.
- Completate le quattro note di Backup, migrazioni e operatività e integrata la prova PITR nella nota WAL. Ripristinati tre formati di dump e verificato un recupero a punto nominato su una copia fisica.
- Completate le quattro note di Estensioni e funzionalità e aggiunte le sezioni PostGIS e pgvector nella nota generale già conteggiata. Verificati i tre moduli esterni, gli UUID, i permessi FDW e il consumo degli eventi logici.
- Revisionate le ultime cinque note di Integrazione applicativa: esempi Psycopg e SQLAlchemy, transizione atomica con outbox, deduplica e recupero dei job con token di tentativo. Il rimando al pooling riutilizza la sezione sul dimensionamento.
- Completato il capitolo Query dei promemoria PostgreSQL: sei schede con dati di prova e risultati attesi; tutti i 41 blocchi SQL sono stati eseguiti su PostgreSQL 18.7 e confrontati con l'HTML di Quartz.
- Completati anche i quattro promemoria Tipi e funzioni. Verificati 28 blocchi SQL, inclusi i casi senza corrispondenze delle regex, il cambio d'ora di Roma e la distinzione fra chiave assente e null JSON.
- Completati i tre promemoria Struttura e prestazioni: 30 blocchi verificati su PostgreSQL 18.7 e nell'HTML di Quartz. Provati vincoli differiti, piani stimati ed effettivi, prenotazione e osservazione dei lock fra sessioni.
- Completate anche le due schede Gestione: policy RLS provate con ruoli non proprietari e dump custom/plain ripristinati in due database separati. I quattro capitoli dei promemoria passano insieme (16/16 test).

### Prossimi passi

- **72/72 note principali PostgreSQL e 15/15 promemoria** revisionati tecnicamente. Tutte le schede compaiono nel rispettivo indice; nessuna ulteriore scheda PostgreSQL in attesa di questo passaggio. L'approvazione personale dell'utente rimane separata.

## 2026-11-24 - Rust: completata la revisione dei promemoria

### Fatto

- Revisionati tutti i sette promemoria del capitolo Linguaggio. Gli esempi sono indipendenti; la teoria resta nelle note collegate.
- Eseguiti i 33 blocchi Rust e verificati tre casi che devono essere rifiutati dal compilatore. Dettagli nel registro di revisione e nel README dei test.
- Revisionati anche Iteratori, Generics e trait, Lifetime e Smart pointer: 22 esempi eseguiti e quattro casi negativi. La suite cumulativa copre 55 esempi eseguibili e sette diagnostici.
- Concluso Sistema e progetto: I/O e JSON, moduli e feature Cargo, thread e Tokio, test e qualità. Le due suite dei promemoria passano insieme offline (24/24).

### Prossimi passi

- Nessun promemoria Rust in attesa di questa revisione tecnica (15/15); lo stato di approvazione personale delle note rimane separato.

## 2026-11-23 - Rust: completate le note principali

### Fatto

- Revisionata [[Programmazione/Rust/Pagine/Public API design|Public API design]]: la stessa libreria mostra quali import, valori ed errori vede il chiamante. Cinque verifiche distinguono i cambiamenti interni dalle rotture dei percorsi pubblici o del comportamento.
- Revisionata [[Programmazione/Rust/Pagine/Error types pubblici|Error types pubblici]]: il client usa il valore predefinito solo per una configurazione assente. Verificate la classificazione, la causa originale e la risposta del client a una regressione che il compilatore non rileva.
- Revisionata [[Programmazione/Rust/Pagine/Builder pattern|Builder pattern]]: un solo builder validato sostituisce l'esempio con helper divergente. Verificati i timeout espliciti ed ereditati, la validazione finale e la differenza tra consumo e prestito.
- Revisionata [[Programmazione/Rust/Pagine/Extension traits|Extension traits]]: corretta e provata la firma di `count_where`. Il client distingue prestito e consumo dell'iteratore, import mancanti e metodi omonimi; il wrapper su `Result` conserva la causa.
- Revisionata [[Programmazione/Rust/Pagine/Feature flags ben progettate|Feature flags ben progettate]]: quattro configurazioni di user-ids, controllo reale su target senza `std` e unificazione delle richieste di due chiamanti. La rimozione di `std` dal default rompe il consumer pur lasciando verde la libreria con tutte le feature.
- Revisionata [[Programmazione/Rust/Pagine/Compatibility e breaking changes|Compatibility e breaking changes]]: un client invariato distingue la deprecazione, la rottura della compilazione e il cambiamento di un risultato promesso. Il setter dei retry è effettivo e verificato anche al limite.
- Revisionata [[Programmazione/Rust/Pagine/Documentazione delle crate|Documentazione delle crate]]: un solo README funge da guida iniziale e da esempio eseguibile; verificati errori, feature, navigazione e contenuto del pacchetto.
- Conclusi **API Design Idiomatico (8/8)** e la revisione tecnica delle **183/183 note principali uniche Rust**. Le 185 voci dell'indice puntano a 183 file distinti; i **15 promemoria** hanno un indice separato. Lo stato YAML resta riservato all'approvazione dell'utente.

### Prossimi passi

- Il prossimo blocco distinto è [[Programmazione/Rust/Promemoria/Indice Promemoria Rust|Promemoria Rust]], a partire da [[Programmazione/Rust/Promemoria/Pagine/Rust - Sintassi essenziale|Sintassi essenziale]].

## 2026-11-23 - Rust: completato Testing, Qualita e Sicurezza

### Fatto

- Revisionata [[Programmazione/Rust/Pagine/Unit test|Unit test]]: **1/14** nel capitolo, **163/183** note principali uniche Rust, **20 restanti**. Provati i limiti numerici e gli errori di parsing in due profili, la selezione esatta di un test e il confine fra modulo figlio e crate esterna.
- Revisionata [[Programmazione/Rust/Pagine/Integration test|Integration test]]: **2/14** nel capitolo, **164/183** note principali uniche Rust, **19 restanti**. Verificati due target Cargo, modulo comune, selezione di un caso e comportamento del processo CLI su input validi ed errati.
- Revisionata [[Programmazione/Rust/Pagine/Doc test|Doc test]]: **3/14** nel capitolo, **165/183** note principali uniche Rust, **18 restanti**. Gli esempi documentano il parser delle due note precedenti; provate la differenza fra test e generazione HTML e le condizioni di successo di `no_run` e `compile_fail`.
- Revisionata [[Programmazione/Rust/Pagine/Mocking|Mocking]]: **4/14** nel capitolo, **166/183** note principali uniche Rust, **17 restanti**. Verificati il confine della scadenza, il risultato e gli invii osservabili con uno stub di orologio e un mock manuale, senza un servizio email.
- Revisionata [[Programmazione/Rust/Pagine/Benchmarking con Criterion|Benchmarking con Criterion]]: **5/14** nel capitolo, **167/183** note principali uniche Rust, **16 restanti**. Verificati i quattro benchmark con Criterion 0.8.2 e il confronto con una baseline nominata, senza dedurre un vincitore da misure brevi.
- Revisionata [[Programmazione/Rust/Pagine/Property testing|Property testing]]: **6/14** nel capitolo, **168/183** note principali uniche Rust, **15 restanti**. Verificati il limite dell'idempotenza, la riduzione del controesempio e il replay del seed con proptest 1.12.0.
- Revisionata [[Programmazione/Rust/Pagine/Fuzzing|Fuzzing]]: **7/14** nel capitolo, **169/183** note principali uniche Rust, **14 restanti**. Verificati su stable il modello dell'istogramma e il target creato da cargo-fuzz 0.13.2. Non eseguita la campagna strumentata con nightly.
- Revisionata [[Programmazione/Rust/Pagine/Snapshot testing|Snapshot testing]]: **8/14** nel capitolo, **170/183** note principali uniche Rust, **13 restanti**. Provati output della CLI, JSON con un solo campo mascherato, approvazione o rifiuto delle proposte e confronto in CI senza aggiornamenti.
- Revisionata [[Programmazione/Rust/Pagine/cargo-nextest|cargo-nextest]]: **9/14** nel capitolo, **171/183** note principali uniche Rust, **12 restanti**. Verificati filtri su casi omonimi, doc test separati, percorso e contenuto del report JUnit, soglia di lentezza e terminazione.
- Revisionata [[Programmazione/Rust/Pagine/Clippy|Clippy]]: **10/14** nel capitolo, **172/183** note principali uniche Rust, **11 restanti**. Provati gli esiti distinti di lint e test sullo stesso parser, una deroga locale che diventa obsoleta e i limiti di target e feature in CI.
- Revisionata [[Programmazione/Rust/Pagine/rustfmt|rustfmt]]: **11/14** nel capitolo, **173/183** note principali uniche Rust, **10 restanti**. Verificati il diff senza scritture, la formattazione ripetuta, i limiti del controllo, l'edizione di stile e l'ambito di pacchetti ed eccezioni.
- Revisionata [[Programmazione/Rust/Pagine/rustdoc|rustdoc]]: **12/14** nel capitolo, **174/183** note principali uniche Rust, **9 restanti**. Corretto l'overflow nell'esempio; verificati HTML pubblico e interno, link intra-doc, documentazione mancante ed esempi eseguibili.
- Revisionata [[Programmazione/Rust/Pagine/cargo audit|cargo audit]]: **13/14** nel capitolo, **175/183** note principali uniche Rust, **8 restanti**. Verificati con dati sintetici il lockfile esplicito, una segnalazione transitiva, la correzione mirata e l'effetto della policy sugli avvisi.
- Revisionata [[Programmazione/Rust/Pagine/cargo deny|cargo deny]]: **14/14** nel capitolo, **176/183** note principali uniche Rust, **7 restanti**. Verificati licenze alternative e cumulative, divieto su feature opzionale, duplicati, sorgenti e fallimento del controllo completo senza database advisory.

### Prossimi passi

- Iniziare API Design Idiomatico da [[Programmazione/Rust/Pagine/Public API design|Public API design]]. Il capitolo elenca otto voci, ma [[Programmazione/Rust/Pagine/Newtype pattern|Newtype pattern]] è già conteggiata.
