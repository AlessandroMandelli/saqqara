# Sfondo georeferenziato di Saqqara

Nel GeoTIFF sono registrate le coordinate locali in metri dei rilievi della PWA. I pixel del TIFF di partenza a 4096 × 2304 sono stati verificati uno per uno. Il file TFW riporta la stessa trasformazione con origine al centro del primo pixel.

I dodici punti di appoggio sono i centri stimati delle basi di colonna riconoscibili nello sfondo e nell’ortofoto 2025. La trasformazione usa una scala uniforme, una rotazione e una traslazione. Il campionamento dello sfondo è di circa 4,89 cm per pixel e la rotazione è di circa 0,339°. Lo scarto medio quadratico sui punti di appoggio è di 3,3 cm e quello massimo è di 6,5 cm. La verifica escludendo un punto per volta dà uno scarto medio quadratico di 4,2 cm. Gli scarti descrivono l’accordo locale presso la tomba di Panehsy. Per valutare l’accuratezza altrove servono punti di controllo distribuiti sull’area.

Nel CSV le coordinate immagine partono da zero e identificano il centro dei pixel. Le coordinate X e Y sono quelle di lavoro delle ortofoto. Gli offset E e N della PWA si applicano alla sola visualizzazione.

## Inserire lo sfondo nella PWA

Copia la cartella `assets` del pacchetto nella radice di `saqqara` e sostituisci `data.json`. Se nel tuo progetto hai aggiunto date o tag dopo la versione pubblicata, trasferisci nel tuo file soltanto la voce `map.basemap` contenuta nel JSON del pacchetto.

Il WebP è orientato con il nord della griglia in alto per essere letto dalla mappa. Il GeoTIFF con i suoi pixel originali e i file di verifica possono essere conservati separatamente.

Le ortofoto di riferimento sono quelle pubblicate nell’atlante di Saqqara con le estensioni locali indicate in `data.json`.
