# Saqqara · Atlante dello scavo — prototipo v0.1

Una PWA statica con i dati reali forniti: ortofoto 2019 e 2025 e modello Panhesy.glb associato al 2025.

## Provarla sul computer

1. Estrai completamente lo ZIP.
2. Nella cartella che contiene `index.html`, avvia un server locale, ad esempio con Python: `python -m http.server 8000`.
3. Apri `http://localhost:8000` nel browser. Su Windows, se necessario, usa `py -m http.server 8000`.

L'apertura di `index.html` con un doppio clic non è sufficiente: il caricamento dei dati, il modello 3D e il service worker richiedono un server HTTP/HTTPS.

## Provarla con GitHub Pages

Carica il contenuto della cartella (inclusi `assets`, `data.json` e tutti gli altri file) nella radice di un repository dedicato. In Settings → Pages scegli Deploy from a branch, branch main, cartella / (root). Apri il link HTTPS generato. I percorsi sono relativi e funzionano anche quando il sito si trova in una sottocartella.

Per questa versione usa GitHub Desktop o Git per caricare il repository: il GLB originale da 50,6 MB supera il limite di 25 MiB del caricamento dal sito GitHub, ma rientra nel limite di 100 MiB dei file caricati tramite Git. Non occorre Git LFS. Riferimento: https://docs.github.com/en/repositories/working-with-files/managing-files/adding-a-file-to-a-repository

Non occorrono chiavi API, un database, un servizio esterno per il modello o un processo di compilazione. La libreria model-viewer è inclusa localmente, con la relativa licenza.

## Funzioni

- Scelta tra 2019 e 2025 mantenendo lo stesso centro e la stessa scala.
- Confronto con separatore trascinabile: 2019 a sinistra e 2025 a destra.
- Spostamento, zoom con rotella o due dita, pulsanti per inquadrare un rilievo o entrambi.
- Punto al centro dell'ortofoto 2025 con scheda e accesso al modello 3D.
- Visualizzatore 3D con rotazione, zoom, spostamento, ripristino della vista e schermo intero quando supportato.
- Interfaccia adattata a telefono, tablet e desktop; installazione come PWA nei browser compatibili.
- Download esplicito di tutti i dati per la consultazione offline, con possibilità di sospendere e riprendere.

Il modello ha circa due milioni di triangoli e pesa circa 50,6 MB. Viene caricato soltanto quando lo si apre o si richiede il pacchetto offline. Per questa prima prova è conservato integralmente, con geometria e texture originali; su telefoni meno potenti il caricamento può richiedere più tempo. Una futura versione potrà aggiungere un modello alleggerito.

## Coordinate e allineamento

I TIFF ricevuti misurano 2342 × 2004 pixel (2019) e 2496 × 2449 pixel (2025). Sono copie ridotte al 10% delle dimensioni originali, come confermato dall'utente, mentre i TFW conservano il passo delle immagini originali.

Il prototipo applica quindi un fattore 10 al passo del pixel: 0,020 m/pixel nel 2019 e 0,010 m/pixel nel 2025. Anche il centro del primo pixel è corretto di mezzo pixel per conservare i bordi dell'estensione originale. Non sono stati aggiunti spostamenti, rotazioni o correzioni di registrazione manuali.

Il sistema è locale, espresso in metri. La freccia in mappa indica l'asse Y del sistema, non un nord geografico verificato. L'allineamento deriva dai riferimenti forniti: la sua accuratezza metrica richiede la normale verifica su punti di controllo.

I TFW originali, i PRJ e i TFW ricalcolati sono in `assets/riferimenti`. La configurazione effettiva usata dall'app è in `data.json`, dove sono conservati anche i coefficienti originali e quelli corretti. Le tessere al livello massimo conservano le dimensioni in pixel dei TIFF caricati; non possono recuperare il dettaglio eliminato dal ridimensionamento precedente. Le tessere finali sono WebP senza perdita; solo i livelli di panoramica sono ricampionati.

La posizione del punto 3D coincide con il centro dell'ortofoto 2025 come richiesto. È un accesso al modello: non è una localizzazione di reperto o una delimitazione della tomba. Il modello si apre nel suo visualizzatore, senza sovrapposizione 3D alla mappa.

## Uso offline e installazione

Apri il sito almeno una volta online e premi **Scarica per uso offline**. Attendi **Disponibile offline** prima di disconnetterti: il solo caricamento iniziale della pagina non scarica automaticamente tutti i livelli di zoom né il GLB. Lo spazio locale è gestito dal browser e può essere cancellato dall'utente o dal sistema.

Su iPhone: apri il sito in Safari e usa Condividi → Aggiungi alla schermata Home. Su Chrome/Edge compatibili puoi usare il pulsante Installa app quando proposto dal browser. Offline e installazione richiedono HTTPS o localhost; un indirizzo HTTP della rete locale non è sufficiente.

## Aggiornamenti

Per sostituire i dati o aggiornare una versione già installata, aggiorna anche il nome della cache sia in `app.js` sia in `sw.js`. Dopo modifiche agli asset rigenera `offline-files.json` usando `scripts/prepara_dati.py` oppure ricostruiscilo con gli stessi percorsi e dimensioni. Il service worker cancella soltanto le vecchie cache con prefisso `saqqara-atlante-`.

`scripts/prepara_dati.py` documenta e riproduce la preparazione dei TIFF e dei riferimenti originali. Richiede Python e Pillow. Non è necessario per usare o pubblicare l'app già preparata. I TIFF sorgenti non sono duplicati nel pacchetto; conserva i file originali separatamente.
