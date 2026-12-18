const TOP_ORBIT = '0deg 0deg auto';
const FIELD_OF_VIEW = '35deg';

export function createModelPopup(dialog) {
  const title = dialog.querySelector('#modelTitle');
  const stage = dialog.querySelector('#modelStage');
  const loading = dialog.querySelector('#modelLoading');
  const status = dialog.querySelector('#modelLoadText');
  const progress = dialog.querySelector('#modelProgress');
  const errorPanel = dialog.querySelector('#modelError');
  const errorText = dialog.querySelector('#modelErrorText');
  const fullscreen = dialog.querySelector('#fullscreenModel');
  let library, asset, viewer, timer;
  let loadId = 0;
  let failed = false;

  function reset() {
    if (!viewer) return;
    viewer.cameraOrbit = TOP_ORBIT;
    viewer.cameraTarget = 'auto auto auto';
    viewer.fieldOfView = FIELD_OF_VIEW;
    viewer.jumpCameraToGoal();
  }

  function showError(text) {
    clearTimeout(timer);
    failed = true;
    loading.hidden = true;
    errorText.textContent = text;
    errorPanel.hidden = false;
  }

  async function load() {
    const id = ++loadId;
    clearTimeout(timer);
    viewer?.remove();
    viewer = null;
    failed = false;
    loading.hidden = false;
    status.textContent = 'Caricamento del modello 3D…';
    progress.value = 0;
    errorPanel.hidden = true;

    try {
      // The bundled viewer reads this setting when it initializes the renderer.
      if (!library) {
        window.ModelViewerElement = {
          dracoDecoderLocation: new URL('./assets/vendor/draco/', import.meta.url).href
        };
      }
      library ??= import('./assets/vendor/model-viewer.min.js').catch(error => {
        library = null;
        throw error;
      });
      await library;
      const Viewer = await customElements.whenDefined('model-viewer');
      Viewer.modelCacheSize = 1;
    } catch {
      if (id === loadId) showError('Il visualizzatore 3D non è disponibile. Controlla la connessione e riprova.');
      return;
    }
    if (id !== loadId) return;

    const element = document.createElement('model-viewer');
    viewer = element;
    const attributes = {
      alt: title.textContent,
      // Horemheb was exported Z-up. Keep the GLB and its survey coordinates intact.
      orientation: asset.orientation ?? '0deg 0deg 0deg',
      'camera-controls': '',
      'camera-orbit': TOP_ORBIT,
      'min-camera-orbit': 'auto 0deg auto',
      'max-camera-orbit': 'auto 180deg auto',
      'field-of-view': FIELD_OF_VIEW,
      'touch-action': 'none',
      'interaction-prompt': 'none',
      'loading': 'eager',
      'reveal': 'manual',
      'environment-image': 'neutral',
      'shadow-intensity': asset.compression ? '0' : '.4',
      'shadow-softness': '.8',
      'interpolation-decay': matchMedia('(prefers-reduced-motion: reduce)').matches ? '0' : '70'
    };
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);

    // Keep the decorative pan target from intercepting a drag through the centre.
    const panTarget = document.createElement('span');
    panTarget.slot = 'pan-target';
    panTarget.style.pointerEvents = 'none';
    panTarget.setAttribute('aria-hidden', 'true');
    element.append(panTarget);

    element.addEventListener('progress', event => {
      if (id !== loadId || failed) return;
      progress.value = Math.round(event.detail.totalProgress * 100);
    });
    element.addEventListener('load', () => {
      if (id !== loadId || failed) return;
      for (const material of element.model.materials) {
        material.setDoubleSided(true);
        material.setAlphaMode('OPAQUE');
      }
      reset();
      element.dismissPoster();
      clearTimeout(timer);
      loading.hidden = true;
    });
    element.addEventListener('error', () => {
      if (id === loadId) showError('Impossibile aprire il modello 3D. Verifica la connessione e il supporto WebGL del browser.');
    });

    element.src = asset.path;
    stage.append(element);
    timer = setTimeout(() => {
      if (id === loadId) showError('Il caricamento del modello sta impiegando troppo tempo. Riprova.');
    }, 180000);
  }

  dialog.querySelector('#resetModel').addEventListener('click', reset);
  dialog.querySelector('#closeModel').addEventListener('click', () => dialog.close());
  dialog.querySelector('#retryModel').addEventListener('click', load);
  fullscreen.hidden = typeof dialog.requestFullscreen !== 'function' || !document.fullscreenEnabled;
  fullscreen.addEventListener('click', async () => {
    try {
      if (document.fullscreenElement === dialog) await document.exitFullscreen();
      else await dialog.requestFullscreen();
    } catch {
      // The popup is still usable if full screen is unavailable.
    }
  });
  const syncFullscreen = () => {
    fullscreen.setAttribute('aria-label', document.fullscreenElement === dialog ? 'Esci da schermo intero' : 'Modello a schermo intero');
  };
  document.addEventListener('fullscreenchange', syncFullscreen);
  dialog.addEventListener('close', () => {
    if (document.fullscreenElement === dialog) document.exitFullscreen().catch(() => {});
  });

  return (name, nextAsset) => {
    title.textContent = name;
    if (!dialog.open) dialog.showModal();
    if (asset?.path === nextAsset.path && !failed) {
      if (viewer?.loaded) reset();
      return;
    }
    asset = nextAsset;
    load();
  };
}
