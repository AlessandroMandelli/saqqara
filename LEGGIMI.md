# Saqqara · Atlante dello scavo · 0.3.5

## Pubblicazione con GitHub Desktop

1. Apri il repository Saqqara in GitHub Desktop e aggiorna la copia locale con **Fetch origin** e, se necessario, **Pull origin**.
2. Estrai lo ZIP completo. Con **Repository → Show in Explorer** apri la cartella del repository e copia lì il contenuto estratto, sovrascrivendo i file omonimi. Il file `index.html` deve essere nella radice, accanto a `data.json` e ad `assets`. Conserva la cartella nascosta `.git`.
3. Se parti dalla versione 0.3.4, le modifiche riguardano `app.js`, `explorer.js`, `data.json`, `index.html` e questa guida. I modelli e le immagini restano invariati. Scrivi il riepilogo, scegli **Commit to main** e poi **Push origin**.
4. Attendi la pubblicazione su GitHub Pages. Se compare ancora la vecchia barra, aggiorna con **Ctrl + F5**.

Per la prova locale, nella cartella estratta esegui `py -m http.server 8000` su Windows o `python3 -m http.server 8000` su macOS e Linux. Apri `http://localhost:8000/`. L’apertura diretta del file HTML non consente il caricamento dei moduli e dei dati.

## Navigazione

- All’apertura e a ogni ricarica è selezionato il **25 marzo 2018**. Si vede lo sfondo generale inquadrato sul settore di Panehsy. Per questa giornata non sono ancora disponibili ortofoto o schede.
- Sulla sinistra della mappa trovi due gruppi di comandi. Sotto i tre controlli di zoom, le icone aprono **Esplora rilievi**, **Confronta ortofoto** e **Griglia**, in questo ordine. Passa il puntatore sulle icone per leggerne il nome.
- Alla prima apertura di **Esplora rilievi** le cartelle degli anni sono chiuse. La ricerca per nome, codice, categoria o data apre i rami corrispondenti. Puoi usare più parole, anche parziali. La ricerca riconosce sia «Panehsy» sia «Panhesy». Quando c’è un solo risultato, premi **Invio** per selezionarlo, passare alla sua data e centrarlo. Con più risultati scegli la voce che ti interessa.
- I quattro pulsanti sotto **Tipo di elemento** filtrano i contenuti. Quando cambi un filtro, si aprono i rami con le voci corrispondenti. L’anno resta visibile sulla linea del tempo, senza alcun giorno selezionato. La mappa conserva la posizione e lo zoom e mostra solo lo sfondo grigio. Puoi riattivare la griglia con la sua icona.
- Selezionando il nome di un anno o di un giorno nell’albero o sulla linea del tempo, vedi lo sfondo grigio senza bandierine. Selezionando una categoria, vedi i suoi pin sullo sfondo grigio. La selezione di un ramo lascia invariati i filtri.
- Per sovrapporre l’immagine di campagna, seleziona la voce **Ortofoto** dentro **Area di scavo**. Puoi usare anche il mirino. Il pulsante con l’immagine apre il visualizzatore dedicato. Selezionando un livello superiore, un’altra voce o deselezionando la voce, l’ortofoto si spegne. Il confronto continua a usare le due date scelte nelle tendine.
- L’inquadratura automatica comprende tutte le voci finali del ramo che soddisfano i filtri e la ricerca. Un ramo con una sola voce ha la stessa inquadratura della voce. Se il ramo è vuoto, la mappa mantiene posizione e zoom. Lo zoom manuale resta disponibile.
- **Azzera filtri** cancella ricerca, filtri e selezioni, chiude le cartelle e torna allo sfondo grigio.
- Le frecce a destra aprono e chiudono i rami. I raccordi grigi a squadra collegano ciascuna voce al livello superiore. Puoi tenere aperti più anni o giorni. Il nome di un giorno aggiorna la mappa. Il nome di un elemento e il mirino lo centrano. Le icone delle risorse aprono i rispettivi visualizzatori.
- I giorni precedenti privi di contenuti possono essere raggruppati nel pannello. Sono sempre disponibili sulla linea del tempo. Le icone accanto agli anni e ai giorni indicano le categorie disponibili.
- **Area di scavo** raccoglie le ortofoto del 22 aprile 2019 e del 16 ottobre 2022. La cazzuola identifica la categoria. La voce si chiama **Ortofoto**. La data si legge nel ramo superiore ed è ancora disponibile nella ricerca e nel confronto. L’icona immagine apre l’ortofoto, mentre il mirino inquadra la sua estensione sulla mappa.
- **2019 → 22 apr → Strutture → Tomba di Horemheb** mostra il pin sulla base grigia. Le coordinate locali X 713,64238 e Y 313,131 derivano dal baricentro del contorno indicativo tracciato sulla planimetria della concessione. Il punto serve alla navigazione e non costituisce un punto topografico misurato. L’ortofoto di campagna del 22 aprile riguarda un settore diverso.
- **2022 → 16 ott → Strutture → Tomba di Panehsy** apre la scheda del modello 3D. Per visualizzare l’ortofoto dello stesso giorno, scegli **Area di scavo → Ortofoto**.
- Le bandierine associate allo stesso punto sono disposte in verticale e condividono un unico segmento avorio di 2 px. Se lo spazio è ridotto, le schede possono disporsi sopra e sotto il punto. Vicino ai bordi e ai comandi la posizione delle schede si adatta per mantenerle leggibili.
- La **i** apre le informazioni testuali a destra. Le azioni 3D e Ortofoto appaiono solo quando la risorsa è associata alla singola scheda.
- La griglia sotto i comandi di zoom ha ancora il passo provvisorio di 5 m. **Confronta ortofoto** apre lo sfondo generale e due selettori vuoti. Scelte entrambe le date, il divisore scorre sulla zona comune. **Chiudi confronto** recupera la vista precedente.

## Modelli 3D

I due GLB vengono richiesti all’apertura. Il decoder Draco 1.5.6 è incluso in `assets/vendor/draco/` con licenza Apache 2.0. Il modello di Horemheb è la copia compressa da 41.783.624 byte. In `models` il campo `orientation` ruota la vista di Horemheb per compensare l’asse Z verticale. Le coordinate del GLB restano invariate. I modelli mantengono le superfici opache e visibili su entrambi i lati. La compressione riduce il trasferimento, ma il dispositivo deve comunque visualizzare quasi nove milioni di triangoli per Horemheb.

## Impostare sfondo, vista e griglia

In `data.json`:

- `map.basemap` richiama un rilievo con `surveyId`, oppure accetta un’immagine georiferita con `image` e `bounds`. Per usare un’ortofoto a tessere come sfondo, puoi aggiungere il rilievo a `surveys` con `compare: false` e richiamare il suo `id`.
- `map.initialView` accetta il `surveyId` di un rilievo o i `bounds` della porzione da inquadrare.
- `map.grid` contiene il passo in metri (`spacing`), l’origine locale (`origin.x` e `origin.y`) e la rotazione in gradi in senso antiorario (`rotationDeg`).

Ogni `bounds` ha quattro valori in coordinate locali, `left`, `right`, `top` e `bottom`. I raster devono essere orientati verso il nord della griglia, con X crescente verso est e Y crescente verso nord. Il display somma 327.000 m a X e 3.305.000 m a Y. Le posizioni dei tag, le estensioni, l’allineamento dei raster e la griglia si configurano in coordinate locali prima degli offset.

## Aggiungere date e tag

Gli anni in `campaigns` appaiono sulla prima linea. Elenca in `campaignDates` i giorni di ciascun anno in formato ISO (`YYYY-MM-DD`). La data iniziale è configurata in `map.initialView.date`. La riga Giorno combina queste date con quelle delle ortofoto di campagna e dei tag. Ogni data appare una volta.

Al cambio di anno si vedono le date della campagna senza selezionare un giorno. L’anno comprende tutte le giornate del ramo. Il giorno comprende i contenuti di quella specifica data.

Aggiungi il campo `date` a ogni hotspot datato. Per un tag di cui conosci soltanto l’anno, compila `year`. I tag annuali si trovano sotto «Giorno non indicato».

I campi facoltativi `code` e `aliases` (elenco di grafie alternative) sono ricercabili. I campi `focusWidth` e `focusHeight` specificano le dimensioni in metri della vista centrata sul pin. Ogni voce di `hotspots` usa `id`, `name`, `category` (`oggetti`, `contesti`, `area-scavo` o `strutture`), `x` e `y`. `label` è il nome breve in mappa. `description` abilita la scheda testuale. `modelId` collega un GLB da `models` (o il singolo `model` esistente), `orthophotoId` collega l’`id` di un’ortofoto da `surveys`. Raggruppa questi campi nella stessa voce per affiancare le azioni sul medesimo tag.

Le ortofoto di campagna in `surveys` si usano sia sulla mappa sia nelle tendine di Confronto. Per ciascuna ortofoto di campagna con `date` in formato ISO e `bounds` viene creata automaticamente una voce in Area di scavo. Il pin è al centro dell’estensione. Non duplicare la voce in `hotspots`. Con `compare: false`, un’ortofoto di dettaglio resta disponibile nel popup del suo tag. Per una nuova ortofoto, usa il formato a tessere esistente o fornisci `image` con la sua estensione `bounds`.

I nomi di alcuni file originali riportano il 2025. La loro ortofoto è ora associata al 16 ottobre 2022 in `data.json`.

## Dati originali

I TIFF di partenza erano copie ridotte al 10%. I riferimenti TFW in `assets/riferimenti` conservano i coefficienti originali e quelli corretti. Le tessere mantengono le estensioni e le risoluzioni della pubblicazione iniziale. 

Lo script storico `scripts/prepara_dati.py` ricostruisce le tessere dai dati di origine e riscrive la configurazione iniziale. Non occorre eseguirlo per pubblicare la PWA. Usalo solo su una copia di lavoro per evitare di sovrascrivere il calendario, lo sfondo e le associazioni correnti.
