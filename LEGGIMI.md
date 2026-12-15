# Saqqara · Atlante dello scavo

L’atlante usa le ortofoto del 2019 e del 2025 e il modello di Panehsy. Lo sfondo provvisorio è l’ortofoto del 2019, che ha la copertura più ampia. All’apertura la mappa inquadra l’estensione del rilievo 2025. Il comando con quattro frecce inquadra tutto lo sfondo. La griglia provvisoria ha un passo di 5 m ed è allineata agli assi locali.

## Avvio

Estrai tutto lo ZIP in una cartella. Per provare l’atlante, apri il terminale nella cartella che contiene `index.html`, esegui `python -m http.server 8000` e apri `http://localhost:8000/`. Su Windows puoi usare `py -m http.server 8000`.

Per pubblicarlo su GitHub Pages, usa il contenuto della cartella estratta come radice del repository. Il pacchetto contiene già le ortofoto a tessere, il modello GLB, il visualizzatore e i riferimenti dei rilievi. Per caricare il modello GLB da 50,6 MB in un repository nuovo, usa Git o GitHub Desktop.

Se stai aggiornando la pubblicazione precedente, puoi rimuovere `offline-files.json`. All’apertura della versione aggiornata il service worker elimina le cache del precedente pacchetto offline.

## Impostare sfondo, vista e griglia

In `data.json`:

- `map.basemap` richiama un rilievo con `surveyId`, oppure accetta un’immagine georiferita con `image` e `bounds`. Per usare un’ortofoto a tessere come sfondo, puoi aggiungere il rilievo a `surveys` con `compare: false` e richiamare il suo `id`.
- `map.initialView` accetta il `surveyId` di un rilievo o i `bounds` della porzione da inquadrare.
- `map.grid` contiene il passo in metri (`spacing`), l’origine locale (`origin.x` e `origin.y`) e la rotazione in gradi in senso antiorario (`rotationDeg`).

Ogni `bounds` ha quattro valori in coordinate locali, `left`, `right`, `top` e `bottom`. I raster devono essere orientati verso il nord della griglia, con X crescente verso est e Y crescente verso nord. Il display somma 327.000 m a X e 3.305.000 m a Y. Le posizioni dei tag, le estensioni, l’allineamento dei raster e la griglia si configurano in coordinate locali prima degli offset.

## Aggiungere date e tag

Gli anni in `campaigns` appaiono sulla prima linea. Aggiungi la data in formato ISO (`YYYY-MM-DD`) al campo `date` di ogni hotspot datato. La riga Giorno mostra le date ricavate da quei tag. Per un tag di cui conosci soltanto l’anno, compila `year` e ometti `date`. I tag annuali sono disponibili per tutta la campagna.

Ogni voce di `hotspots` usa `id`, `name`, `category` (`oggetti`, `contesti` o `strutture`), `x` e `y`. `label` è il nome breve in mappa. `description` abilita la scheda testuale. `modelId` collega un GLB da `models` (o il singolo `model` esistente), `orthophotoId` collega l’`id` di un’ortofoto da `surveys`. Raggruppa questi campi nella stessa voce per affiancare le azioni sul medesimo tag.

Le due tendine di Confronto usano la data di acquisizione delle ortofoto in `surveys`. Per le due immagini attuali è noto soltanto l’anno. Quando è nota la data, aggiungi `date` in formato ISO alla relativa voce. Imposta `compare: false` per escludere un’ortofoto di dettaglio dalle tendine e mantenerla disponibile nel suo popup. Per una nuova ortofoto, usa il formato a tessere esistente o fornisci `image` con la sua estensione `bounds`.

## Dati originali

I TIFF di partenza erano copie ridotte al 10%. I riferimenti TFW in `assets/riferimenti` conservano i coefficienti originali e quelli corretti. Le tessere mantengono le estensioni e le risoluzioni della pubblicazione iniziale. Il visualizzatore apre il GLB originale dall’alto e disegna entrambi i lati delle superfici con materiali opachi.

`scripts/prepara_dati.py` ricostruisce le tessere e la configurazione iniziale a partire dai dati di origine. Richiede Python e Pillow. Conserva una copia di `data.json` prima di rigenerare i dati se hai aggiunto date, hotspot o una mappa di sfondo.
