# Saqqara · Atlante dello scavo

L’atlante usa lo sfondo georeferenziato della concessione, le ortofoto del 22 aprile 2019 e del 16 ottobre 2022 e il modello 3D di Panehsy. All’apertura la mappa inquadra il settore di Panehsy. Il comando con quattro frecce inquadra tutto lo sfondo.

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

Gli anni in `campaigns` appaiono sulla prima linea. Elenca in `campaignDates` i giorni di ciascun anno in formato ISO (`YYYY-MM-DD`). La riga Giorno combina queste date con quelle delle ortofoto di campagna e dei tag. Ogni data appare una volta.

Al cambio di anno si apre il primo giorno che ha un’ortofoto di campagna e questa si sovrappone allo sfondo. In un anno con giornate ma senza ortofoto viene selezionato il primo giorno del calendario. La scelta di un altro giorno mostra la relativa ortofoto se disponibile.

Aggiungi il campo `date` a ogni hotspot datato. Per un tag di cui conosci soltanto l’anno, compila `year`. I tag annuali sono disponibili per tutta la campagna.

Ogni voce di `hotspots` usa `id`, `name`, `category` (`oggetti`, `contesti` o `strutture`), `x` e `y`. `label` è il nome breve in mappa. `description` abilita la scheda testuale. `modelId` collega un GLB da `models` (o il singolo `model` esistente), `orthophotoId` collega l’`id` di un’ortofoto da `surveys`. Raggruppa questi campi nella stessa voce per affiancare le azioni sul medesimo tag.

Le ortofoto di campagna in `surveys` si usano sia sulla mappa sia nelle tendine di Confronto. La data in formato ISO del campo `date` determina il giorno di acquisizione. Con `compare: false`, un’ortofoto di dettaglio resta disponibile nel popup del suo tag. Per una nuova ortofoto, usa il formato a tessere esistente o fornisci `image` con la sua estensione `bounds`.

I nomi di alcuni file originali riportano il 2025. La loro ortofoto è ora associata al 16 ottobre 2022 in `data.json`.

## Dati originali

I TIFF di partenza erano copie ridotte al 10%. I riferimenti TFW in `assets/riferimenti` conservano i coefficienti originali e quelli corretti. Le tessere mantengono le estensioni e le risoluzioni della pubblicazione iniziale. Il visualizzatore apre il GLB originale dall’alto e disegna entrambi i lati delle superfici con materiali opachi.

`scripts/prepara_dati.py` ricostruisce le tessere e la configurazione iniziale a partire dai dati di origine. Richiede Python e Pillow. Conserva una copia di `data.json` prima di rigenerare i dati se hai aggiunto date, hotspot o una mappa di sfondo.
