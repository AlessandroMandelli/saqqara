/* Saqqara · Atlante dello scavo — v0.1. All data and libraries are local. */
(() => {
  'use strict';
  const $ = id => document.getElementById(id);
  const state = { year: '2025', mode: 'ortho', divider: .5, center: {x: 0, y: 0}, scale: 1, ready: false };
  const canvas = $('mapCanvas'), stage = $('mapStage'), ctx = canvas.getContext('2d', {alpha: true});
  const tiles = new Map(), pointers = new Map();
  let data, W = 0, H = 0, dpr = 1, drawPending = false, gesture = null, toastTimer;
  let viewer = null, viewerPromise = null, modelReady = false, modelTimeout = null;
  let installPrompt = null, offlineController = null, swReady = false;
  const CACHE_NAME = 'saqqara-atlante-v0.1.0';
  const pointFor = () => data.hotspots[0];
  const frameFor = year => data.surveys.find(s => s.year === String(year));
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  function rememberYear() { try { localStorage.setItem('saqqara-year', state.year); } catch { /* Optional preference. */ } }

  function toast(message, duration = 5000) {
    $('toast').textContent = message;
    $('toast').hidden = false;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => { $('toast').hidden = true; }, duration);
  }
  function worldToScreen(x, y) {
    return { x: W / 2 + (x - state.center.x) * state.scale, y: H / 2 - (y - state.center.y) * state.scale };
  }
  function screenToWorld(x, y) {
    return { x: state.center.x + (x - W / 2) / state.scale, y: state.center.y - (y - H / 2) / state.scale };
  }
  function fit(bounds, padding = .89) {
    state.center.x = (bounds.left + bounds.right) / 2;
    state.center.y = (bounds.top + bounds.bottom) / 2;
    state.scale = Math.min(W / (bounds.right - bounds.left), H / (bounds.top - bounds.bottom)) * padding;
    invalidate();
  }
  function fitAll() {
    fit({left: Math.min(...data.surveys.map(s => s.bounds.left)), right: Math.max(...data.surveys.map(s => s.bounds.right)),
      top: Math.max(...data.surveys.map(s => s.bounds.top)), bottom: Math.min(...data.surveys.map(s => s.bounds.bottom))});
  }
  function zoom(factor, x = W / 2, y = H / 2) {
    const anchor = screenToWorld(x, y);
    const maxScale = 4 / Math.min(...data.surveys.map(s => s.pixelSize));
    state.scale = Math.max(.8, Math.min(maxScale, state.scale * factor));
    state.center.x = anchor.x - (x - W / 2) / state.scale;
    state.center.y = anchor.y + (y - H / 2) / state.scale;
    invalidate();
  }
  function invalidate() {
    if (drawPending || !state.ready) return;
    drawPending = true;
    requestAnimationFrame(() => { drawPending = false; draw(); });
  }
  function getTile(survey, level, col, row) {
    const url = `${survey.tilePath}/${level}/${col}_${row}.webp`;
    let tile = tiles.get(url);
    if (!tile) {
      const img = new Image();
      tile = {img, ready: false, failed: false}; tiles.set(url, tile);
      img.onload = () => { tile.ready = true; invalidate(); };
      img.onerror = () => { tile.failed = true; invalidate(); };
      img.src = url;
    }
    return tile;
  }
  function paintSurvey(survey, clipStart = 0, clipEnd = W) {
    if (clipEnd <= clipStart) return 0;
    const b = survey.bounds, topLeft = worldToScreen(b.left, b.top);
    const imageW = (b.right - b.left) * state.scale, imageH = (b.top - b.bottom) * state.scale;
    ctx.save(); ctx.beginPath(); ctx.rect(clipStart, 0, clipEnd - clipStart, H); ctx.clip();
    if (survey.previewImage.complete && survey.previewImage.naturalWidth) ctx.drawImage(survey.previewImage, topLeft.x, topLeft.y, imageW, imageH);
    const nativeRatio = survey.pixelSize * state.scale * dpr;
    const wanted = Math.max(0, Math.min(survey.maxLevel, survey.maxLevel + Math.ceil(Math.log2(nativeRatio))));
    const levelSize = survey.levels[wanted];
    const levelPixelX = (b.right - b.left) / levelSize.width, levelPixelY = (b.top - b.bottom) / levelSize.height;
    const tileWorldX = survey.tileSize * levelPixelX, tileWorldY = survey.tileSize * levelPixelY;
    const col0 = Math.max(0, Math.floor((clipStart - topLeft.x) / (tileWorldX * state.scale)));
    const col1 = Math.min(Math.ceil(levelSize.width / survey.tileSize) - 1, Math.floor((clipEnd - topLeft.x) / (tileWorldX * state.scale)));
    const row0 = Math.max(0, Math.floor(-topLeft.y / (tileWorldY * state.scale)));
    const row1 = Math.min(Math.ceil(levelSize.height / survey.tileSize) - 1, Math.floor((H - topLeft.y) / (tileWorldY * state.scale)));
    let missing = 0;
    for (let row = row0; row <= row1; row++) for (let col = col0; col <= col1; col++) {
      const tile = getTile(survey, wanted, col, row);
      if (!tile.ready) { if (!tile.failed) missing++; continue; }
      const px = topLeft.x + col * tileWorldX * state.scale, py = topLeft.y + row * tileWorldY * state.scale;
      // Ceil-resized pyramid levels map precisely to the original raster extent.
      ctx.drawImage(tile.img, px, py, tile.img.naturalWidth * levelPixelX * state.scale, tile.img.naturalHeight * levelPixelY * state.scale);
    }
    ctx.restore(); return missing;
  }
  function draw() {
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
    if (state.mode === 'compare') { paintSurvey(frameFor('2019'), 0, W * state.divider); paintSurvey(frameFor('2025'), W * state.divider, W); }
    else paintSurvey(frameFor(state.year));
    const point = pointFor(), p = worldToScreen(point.x, point.y);
    const visible = (state.year === '2025' || state.mode === 'compare') && p.x >= 0 && p.x <= W - 30 && p.y >= 0 && p.y <= H - 25
      && (state.mode !== 'compare' || p.x >= W * state.divider + 15);
    $('modelPoint').hidden = !visible;
    $('modelPoint').style.left = `${p.x}px`; $('modelPoint').style.top = `${p.y}px`;
    $('compareDivider').style.left = `${state.divider * 100}%`;
    $('compareHandle').setAttribute('aria-valuenow', String(Math.round(state.divider * 100)));
    const maxBar = Math.min(110, W * .2), aim = maxBar / state.scale;
    const power = Math.pow(10, Math.floor(Math.log10(aim)));
    let length = power;
    for (const n of [1, 2, 5, 10]) if (n * power <= aim) length = n * power;
    $('scaleBar').style.width = `${length * state.scale}px`;
    $('scaleLabel').textContent = length >= 1 ? `${length.toLocaleString('it-IT')} m` : `${Math.round(length * 100)} cm`;
    const hasPreview = data.surveys.every(s => s.previewImage.complete && s.previewImage.naturalWidth);
    if (hasPreview) $('mapLoading').hidden = true;
  }
  function resize() {
    const r = stage.getBoundingClientRect(); W = r.width; H = r.height;
    dpr = Math.min(2, devicePixelRatio || 1);
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr);
    invalidate();
  }
  function showPoint() { $('workspace').classList.add('point-open'); }
  function updateSurveyDetails() {
    const is2025 = state.year === '2025';
    $('detailEyebrow').textContent = `CAMPAGNA ${state.year}`;
    $('detailTitle').textContent = is2025 ? 'Tomba di Panehsy' : 'Il paesaggio del 2019';
    $('detailSubtitle').textContent = is2025 ? 'Documentazione fotogrammetrica' : 'Documentazione ortofotografica';
    $('detailDescription').textContent = is2025 ? 'Esplora il modello tridimensionale associato all’ortofoto e osserva lo scavo da nuovi punti di vista.' : 'Un’acquisizione precedente della stessa area. Confronta le superfici documentate e segui le trasformazioni dello scavo.';
    $('yearTag').textContent = `Rilievo ${state.year}`; $('recordYear').textContent = state.year;
    $('recordContent').textContent = is2025 ? 'Ortofoto + modello 3D' : 'Ortofoto';
    $('modelCard').hidden = !is2025; $('emptyModel').hidden = is2025;
    document.querySelectorAll('.year-step').forEach(button => { const selected = button.dataset.year === state.year; button.classList.toggle('active', selected); button.setAttribute('aria-pressed', String(selected)); });
    $('previousYear').disabled = state.year === '2019'; $('nextYear').disabled = state.year === '2025';
    $('mapYear').textContent = state.mode === 'compare' ? '2019 / 2025 · Confronto' : `Rilievo ${state.year}`;
  }
  function setYear(year, {refit = false} = {}) {
    state.year = String(year);
    if (state.mode === 'compare') setMode('ortho');
    updateSurveyDetails();
    // Keep a shared spatial frame when changing dates.
    if (refit) fit(frameFor(state.year).bounds); else invalidate();
    rememberYear();
  }
  function setMode(mode) {
    state.mode = mode;
    $('compareView').classList.toggle('active', mode === 'compare'); $('orthoView').classList.toggle('active', mode === 'ortho');
    $('compareView').setAttribute('aria-pressed', String(mode === 'compare')); $('orthoView').setAttribute('aria-pressed', String(mode === 'ortho'));
    for (const id of ['compareLeft', 'compareRight', 'compareDivider']) $(id).hidden = mode !== 'compare';
    if (mode === 'compare') { state.year = '2025'; rememberYear(); $('workspace').classList.remove('point-open'); }
    updateSurveyDetails(); invalidate();
  }
  function localPointer(event) { const r = stage.getBoundingClientRect(); return {x: event.clientX - r.left, y: event.clientY - r.top}; }
  function gestureSnapshot() {
    const p = [...pointers.values()];
    if (p.length === 1) return {kind: 'pan', x: p[0].x, y: p[0].y, center: {...state.center}};
    if (p.length >= 2) { const mid = {x: (p[0].x + p[1].x) / 2, y: (p[0].y + p[1].y) / 2}; return {kind: 'pinch', distance: Math.hypot(p[0].x - p[1].x, p[0].y - p[1].y), scale: state.scale, anchor: screenToWorld(mid.x, mid.y)}; }
    return null;
  }
  canvas.addEventListener('pointerdown', event => { if (!state.ready || event.button > 0) return; canvas.setPointerCapture(event.pointerId); pointers.set(event.pointerId, localPointer(event)); gesture = gestureSnapshot(); canvas.classList.add('dragging'); });
  canvas.addEventListener('pointermove', event => {
    if (!state.ready) return;
    const p = localPointer(event), world = screenToWorld(p.x, p.y);
    $('coordinates').textContent = `X ${world.x.toFixed(2).replace('.', ',')} · Y ${world.y.toFixed(2).replace('.', ',')} m`;
    if (!pointers.has(event.pointerId)) return;
    pointers.set(event.pointerId, p);
    const pp = [...pointers.values()];
    if (gesture?.kind === 'pan' && pp.length === 1) { state.center.x = gesture.center.x - (p.x - gesture.x) / state.scale; state.center.y = gesture.center.y + (p.y - gesture.y) / state.scale; }
    else if (gesture?.kind === 'pinch' && pp.length >= 2) {
      const mid = {x: (pp[0].x + pp[1].x) / 2, y: (pp[0].y + pp[1].y) / 2};
      const distance = Math.hypot(pp[0].x - pp[1].x, pp[0].y - pp[1].y);
      state.scale = Math.max(.8, Math.min(4 / Math.min(...data.surveys.map(s => s.pixelSize)), gesture.scale * distance / Math.max(1, gesture.distance)));
      state.center.x = gesture.anchor.x - (mid.x - W / 2) / state.scale; state.center.y = gesture.anchor.y + (mid.y - H / 2) / state.scale;
    }
    invalidate();
  });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(type, event => { pointers.delete(event.pointerId); gesture = gestureSnapshot(); if (!pointers.size) canvas.classList.remove('dragging'); });
  canvas.addEventListener('wheel', event => { if (!state.ready) return; event.preventDefault(); const p = localPointer(event); zoom(Math.exp(-Math.max(-120, Math.min(120, event.deltaY)) * .002), p.x, p.y); }, {passive: false});
  canvas.addEventListener('dblclick', event => { if (state.ready) { const p = localPointer(event); zoom(1.7, p.x, p.y); } });
  canvas.addEventListener('keydown', event => {
    if (!state.ready) return;
    const step = 65 / state.scale;
    if (event.key === '+' || event.key === '=') zoom(1.4);
    else if (event.key === '-') zoom(1 / 1.4);
    else if (event.key === 'ArrowLeft') state.center.x -= step;
    else if (event.key === 'ArrowRight') state.center.x += step;
    else if (event.key === 'ArrowUp') state.center.y += step;
    else if (event.key === 'ArrowDown') state.center.y -= step;
    else if (event.key.toLowerCase() === 'f') fit(frameFor(state.year).bounds);
    else return;
    event.preventDefault(); invalidate();
  });
  let draggingDivider = false;
  $('compareHandle').addEventListener('pointerdown', event => { draggingDivider = true; $('compareHandle').setPointerCapture(event.pointerId); event.stopPropagation(); });
  $('compareHandle').addEventListener('pointermove', event => { if (!draggingDivider) return; state.divider = Math.max(.03, Math.min(.97, localPointer(event).x / W)); invalidate(); });
  for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) $('compareHandle').addEventListener(type, () => { draggingDivider = false; });
  $('compareHandle').addEventListener('keydown', event => { if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(event.key)) { state.divider = event.key === 'Home' ? .03 : event.key === 'End' ? .97 : Math.max(.03, Math.min(.97, state.divider + (event.key === 'ArrowRight' ? .03 : -.03))); event.preventDefault(); invalidate(); } });

  async function loadViewerLibrary() {
    if (!viewerPromise) viewerPromise = import('./assets/vendor/model-viewer.min.js').then(() => customElements.whenDefined('model-viewer')).catch(error => { viewerPromise = null; throw error; });
    return viewerPromise;
  }
  function modelError(message) {
    clearTimeout(modelTimeout); $('modelLoading').hidden = true; $('modelError').hidden = false; $('modelErrorText').textContent = message;
  }
  async function openModel() {
    if (!data) return;
    $('workspace').classList.remove('point-open');
    if (!$('modelDialog').open) $('modelDialog').showModal();
    if (viewer && modelReady) { viewer.dismissPoster(); return; }
    $('modelLoading').hidden = false; $('modelError').hidden = true;
    $('modelLoadText').textContent = `Preparazione del visualizzatore · ${(data.model.bytes / 1e6).toFixed(1).replace('.', ',')} MB`;
    $('modelProgress').value = 0;
    try {
      await loadViewerLibrary();
      if (viewer) { viewer.remove(); viewer = null; }
      viewer = document.createElement('model-viewer');
      viewer.setAttribute('alt', 'Modello fotogrammetrico della tomba di Panehsy, associato al rilievo 2025');
      viewer.setAttribute('camera-controls', ''); viewer.setAttribute('touch-action', 'none');
      viewer.setAttribute('interaction-prompt', 'none'); viewer.setAttribute('loading', 'eager');
      viewer.setAttribute('camera-orbit', '10deg 42deg auto'); viewer.setAttribute('field-of-view', '35deg');
      viewer.setAttribute('shadow-intensity', '.4'); viewer.setAttribute('shadow-softness', '.8');
      viewer.setAttribute('exposure', '1'); viewer.setAttribute('environment-image', 'neutral');
      viewer.setAttribute('interpolation-decay', reducedMotion ? '0' : '70');
      // The default invisible pan marker intercepts drags started at the exact
      // center. An empty decorative slot leaves the whole viewport interactive.
      const panTarget = document.createElement('span');
      panTarget.slot = 'pan-target'; panTarget.style.pointerEvents = 'none';
      panTarget.setAttribute('aria-hidden', 'true'); viewer.append(panTarget);
      viewer.addEventListener('progress', event => { const percent = Math.round(event.detail.totalProgress * 100); $('modelProgress').value = percent; $('modelLoadText').textContent = percent >= 99 ? 'Preparazione della geometria e delle texture…' : `Caricamento ${percent}% · ${(data.model.bytes / 1e6).toFixed(1).replace('.', ',')} MB`; });
      viewer.addEventListener('load', () => { modelReady = true; clearTimeout(modelTimeout); $('modelLoading').hidden = true; $('modelError').hidden = true; viewer.dismissPoster(); });
      viewer.addEventListener('error', () => modelError(navigator.onLine ? 'Il visualizzatore non riesce ad aprire il modello. Verifica che il browser supporti WebGL e riprova.' : 'Il modello non è ancora stato scaricato su questo dispositivo. Riconnettiti e usa “Scarica per uso offline”.'));
      viewer.src = data.model.path;
      $('modelStage').append(viewer);
      modelTimeout = setTimeout(() => { if (!modelReady) modelError('Il caricamento sta richiedendo più tempo del previsto. Controlla la connessione e riprova.'); }, 180000);
    } catch (error) { modelError('Non è stato possibile caricare il visualizzatore. Controlla la connessione o la disponibilità dei file offline.'); }
  }
  function closeModel() { $('modelDialog').close(); if (document.fullscreenElement) document.exitFullscreen().catch(() => {}); }
  $('openModel').addEventListener('click', openModel); $('modelPreview').addEventListener('click', openModel); $('retryModel').addEventListener('click', () => { modelReady = false; openModel(); });
  $('closeModel').addEventListener('click', closeModel);
  $('resetModel').addEventListener('click', () => { if (viewer) { viewer.cameraOrbit = '10deg 42deg auto'; viewer.cameraTarget = 'auto auto auto'; viewer.fieldOfView = '35deg'; viewer.jumpCameraToGoal(); } });
  $('fullscreenModel').addEventListener('click', async () => { try { if (document.fullscreenElement) await document.exitFullscreen(); else if ($('modelDialog').requestFullscreen) await $('modelDialog').requestFullscreen(); else toast('Il modello occupa già tutta l’area disponibile su questo dispositivo.'); } catch { toast('Usa la vista a schermo intero del browser.'); } });

  async function registerWorker() {
    if (!('serviceWorker' in navigator) || !window.isSecureContext) { $('offlineBtn').disabled = true; $('offlineHint').textContent = 'Per l’uso offline apri l’app tramite HTTPS o localhost.'; return; }
    try { await navigator.serviceWorker.register('./sw.js'); await navigator.serviceWorker.ready; swReady = true; checkOffline(); }
    catch { const existing = await navigator.serviceWorker.getRegistration().catch(() => null); if (existing?.active) { swReady = true; checkOffline(); } else $('offlineHint').textContent = 'La modalità offline non è disponibile in questa sessione.'; }
  }
  async function offlineManifest() { const response = await fetch('./offline-files.json'); if (!response.ok) throw new Error('Elenco dei file non disponibile'); return response.json(); }
  async function checkOffline() {
    if (!swReady || offlineController) return;
    try { const manifest = await offlineManifest(), cache = await caches.open(CACHE_NAME); const items = await Promise.all(manifest.files.map(item => cache.match(new URL(item.path, location.href).href))); const complete = items.every(Boolean); $('offlineLabel').textContent = complete ? 'Disponibile offline' : 'Scarica per uso offline'; $('offlineHint').textContent = complete ? 'Ortofoto e modello 3D sono salvati su questo dispositivo.' : `Ortofoto e modello 3D · ${(manifest.totalBytes / 1e6).toFixed(0)} MB circa`; $('offlineBtn').dataset.complete = String(complete); } catch { /* The download button remains available. */ }
  }
  async function downloadOffline() {
    if (offlineController) { offlineController.abort(); return; }
    if ($('offlineBtn').dataset.complete === 'true') { toast('Questo dispositivo ha già tutti i dati per la consultazione offline.'); return; }
    if (!swReady) { toast('La preparazione della modalità offline è in corso. Riprova tra qualche secondo.'); return; }
    offlineController = new AbortController(); const signal = offlineController.signal;
    $('offlineProgress').hidden = false; $('offlineProgress').value = 0; $('offlineLabel').textContent = 'Annulla download';
    try {
      const manifest = await offlineManifest(), cache = await caches.open(CACHE_NAME); let doneBytes = 0;
      for (const item of manifest.files) {
        if (signal.aborted) throw new DOMException('Download annullato', 'AbortError');
        const url = new URL(item.path, location.href).href;
        if (!(await cache.match(url))) { const response = await fetch(url, {cache: 'no-store', signal}); if (!response.ok) throw new Error(`Download non riuscito: ${item.path}`); await cache.put(url, response); }
        doneBytes += item.bytes;
        $('offlineProgress').value = 100 * doneBytes / manifest.totalBytes;
        $('offlineHint').textContent = `${(doneBytes / 1e6).toFixed(1).replace('.', ',')} / ${(manifest.totalBytes / 1e6).toFixed(1).replace('.', ',')} MB`;
      }
      if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
      toast('Download completato. Puoi consultare ortofoto e modello 3D anche offline.');
    } catch (error) { toast(error.name === 'AbortError' ? 'Download sospeso. I file già scaricati verranno riutilizzati.' : 'Download interrotto. Verifica la connessione e lo spazio disponibile, poi riprova.'); }
    finally { offlineController = null; $('offlineProgress').hidden = true; checkOffline(); }
  }
  $('offlineBtn').addEventListener('click', downloadOffline);
  function updateConnection() { $('connectionStatus').textContent = navigator.onLine ? 'Online' : 'Offline'; $('connectionDot').style.background = navigator.onLine ? '#7a9c7d' : '#c2995e'; }
  window.addEventListener('online', updateConnection); window.addEventListener('offline', updateConnection);
  window.addEventListener('beforeinstallprompt', event => { event.preventDefault(); installPrompt = event; if (!matchMedia('(display-mode: standalone)').matches) $('installBtn').hidden = false; });
  $('installBtn').addEventListener('click', async () => { if (!installPrompt) return; await installPrompt.prompt(); await installPrompt.userChoice; installPrompt = null; $('installBtn').hidden = true; });
  window.addEventListener('appinstalled', () => { $('installBtn').hidden = true; installPrompt = null; });

  $('zoomIn').addEventListener('click', () => state.ready && zoom(1.45)); $('zoomOut').addEventListener('click', () => state.ready && zoom(1 / 1.45));
  $('fitView').addEventListener('click', () => state.ready && fit(frameFor(state.year).bounds)); $('fitAll').addEventListener('click', () => state.ready && fitAll());
  $('orthoView').addEventListener('click', () => state.ready && setMode('ortho')); $('compareView').addEventListener('click', () => state.ready && setMode('compare'));
  document.querySelectorAll('.year-step').forEach(button => button.addEventListener('click', () => state.ready && setYear(button.dataset.year)));
  $('previousYear').addEventListener('click', () => state.ready && setYear('2019')); $('nextYear').addEventListener('click', () => state.ready && setYear('2025'));
  $('go2025').addEventListener('click', () => { setYear('2025'); fit(frameFor('2025').bounds); });
  $('modelPoint').addEventListener('click', showPoint); $('mobileSheetBtn').addEventListener('click', showPoint);
  $('closeSheet').addEventListener('click', () => $('workspace').classList.remove('point-open'));
  $('infoBtn').addEventListener('click', () => $('infoDialog').showModal()); $('closeInfo').addEventListener('click', () => $('infoDialog').close());
  for (const dialog of [$('modelDialog'), $('infoDialog')]) dialog.addEventListener('click', event => { if (event.target !== dialog) return; const r = dialog.getBoundingClientRect(); if (event.clientX < r.left || event.clientX > r.right || event.clientY < r.top || event.clientY > r.bottom) dialog.close(); });
  document.addEventListener('keydown', event => { if (event.key === 'Escape') $('workspace').classList.remove('point-open'); });

  async function init() {
    try {
      const response = await fetch('./data.json'); if (!response.ok) throw new Error('Dati del progetto non disponibili'); data = await response.json();
      for (const survey of data.surveys) { survey.previewImage = new Image(); survey.previewImage.onload = invalidate; survey.previewImage.onerror = () => { $('mapLoading').hidden = true; toast(`L’anteprima del ${survey.year} non è disponibile. Verifica i file o la connessione.`); }; survey.previewImage.src = survey.preview; }
      let saved; try { saved = localStorage.getItem('saqqara-year'); } catch { /* Optional preference. */ }
      if (['2019', '2025'].includes(saved)) state.year = saved;
      state.ready = true; resize(); fit(frameFor(state.year).bounds); updateSurveyDetails(); updateConnection();
      $('registrationNote').textContent = data.registration.note;
      const summary = $('dataSummary');
      for (const survey of data.surveys) { const line = document.createElement('p'); line.textContent = `${survey.year}: ${survey.width.toLocaleString('it-IT')} × ${survey.height.toLocaleString('it-IT')} pixel · passo ${(survey.pixelSize * 1000).toLocaleString('it-IT')} mm/pixel.`; summary.append(line); }
      new ResizeObserver(resize).observe(stage);
      registerWorker();
    } catch (error) { $('mapLoading').replaceChildren(); const message = document.createElement('span'); message.textContent = location.protocol === 'file:' ? 'Apri l’app tramite un server locale o un sito HTTPS. Le istruzioni sono nel file LEGGIMI.' : 'Non è possibile leggere i dati. Controlla la connessione e ricarica la pagina.'; $('mapLoading').append(message); console.error(error); }
  }
  init();
})();
