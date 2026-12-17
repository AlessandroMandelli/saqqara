import { RasterViewport } from './raster-map.js';
import { createModelPopup } from './model-popup.js';

const $ = id => document.getElementById(id);
const tags = $('mapTags');
const leftDate = $('leftDate');
const rightDate = $('rightDate');
const modelDialog = $('modelDialog');
const orthoDialog = $('orthoDialog');
const openModel = createModelPopup(modelDialog);
const yearFormatter = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
const dayFormatter = new Intl.DateTimeFormat('it-IT', { day: 'numeric', month: 'short', timeZone: 'UTC' });
const coordFormatter = new Intl.NumberFormat('it-IT', { minimumFractionDigits: 2, maximumFractionDigits: 2, useGrouping: 'always' });
const categorySwitches = [...document.querySelectorAll('[data-category]')];

const state = {
  year: '',
  day: '',
  compare: false,
  grid: false,
  divider: .5,
  categories: new Set(categorySwitches.map(control => control.dataset.category))
};

let base, config, years, campaignDates, hotspots, rasters, overviewRasters, models;
let yearTrack, detailPoint, detailTrigger;
let visibleTags = [];
let popupOrtho;
const map = new RasterViewport($('mapCanvas'), drawMap, showCoordinates);
const orthoMap = new RasterViewport($('orthoCanvas'), drawOrtho);

function isoDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value ?? '')) return '';
  const date = new Date(value + 'T00:00:00Z');
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : '';
}

function dateLabel(date, formatter = yearFormatter) {
  return formatter.format(new Date(date + 'T00:00:00Z'));
}

function icon(name) {
  const ns = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(ns, 'svg');
  const use = document.createElementNS(ns, 'use');
  svg.setAttribute('aria-hidden', 'true');
  use.setAttribute('href', '#i-' + name);
  svg.append(use);
  return svg;
}

function readYear() {
  try { return localStorage.getItem('saqqara-year'); }
  catch { return ''; }
}

function rememberYear() {
  try { localStorage.setItem('saqqara-year', state.year); }
  catch { /* The preference is optional. */ }
}

function track(parent, entries, value, labelId, select) {
  parent.replaceChildren();
  if (!entries.length) {
    const empty = document.createElement('span');
    empty.className = 'no-days';
    empty.textContent = 'Nessun giorno disponibile';
    parent.append(empty);
    return null;
  }

  const inner = document.createElement('div');
  inner.className = 'track-inner';
  inner.style.setProperty('--steps', entries.length);
  const steps = document.createElement('div');
  steps.className = 'track-steps';
  const buttons = entries.map(({ key, label }) => {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'track-step';
    const dot = document.createElement('span');
    dot.className = 'track-dot';
    dot.setAttribute('aria-hidden', 'true');
    button.append(dot, label);
    button.addEventListener('click', () => select(key));
    steps.append(button);
    return button;
  });
  let range;
  if (entries.length > 1) {
    const line = document.createElement('div');
    line.className = 'track-line';
    inner.append(line);
    range = document.createElement('input');
    range.type = 'range';
    range.className = 'track-range';
    range.min = '0';
    range.max = String(entries.length - 1);
    range.step = '1';
    range.setAttribute('aria-labelledby', labelId);
    range.addEventListener('input', () => select(entries[Number(range.value)].key));
  }
  inner.append(steps);
  if (range) inner.append(range);
  parent.append(inner);

  function update(key) {
    const index = entries.findIndex(entry => entry.key === key);
    for (let i = 0; i < buttons.length; i++) buttons[i].setAttribute('aria-pressed', String(i === index));
    if (range && index >= 0) {
      range.value = String(index);
      range.setAttribute('aria-valuetext', entries[index].label);
    }
  }
  update(value);
  const selected = buttons[entries.findIndex(entry => entry.key === value)];
  if (selected && parent.scrollWidth > parent.clientWidth) {
    parent.scrollLeft = Math.max(0, selected.offsetLeft + selected.offsetWidth + 8 - parent.clientWidth);
  }
  return update;
}

function selectYear(year) {
  if (year === state.year) return;
  state.year = year;
  const listedDates = (campaignDates[year] ?? []).map(isoDate).filter(date => date.startsWith(year + '-'));
  const hotspotDates = hotspots
    .filter(point => point.year === year && point.date)
    .map(point => point.date);
  const orthoDates = overviewRasters
    .filter(([, raster]) => raster.year === year && raster.date)
    .map(([, raster]) => raster.date);
  const dates = [...new Set([...listedDates, ...hotspotDates, ...orthoDates])].sort();
  state.day = dates.find(date => orthoDates.includes(date)) ?? dates[0] ?? '';
  rememberYear();
  yearTrack(year);
  const dayTrack = track($('dayTrack'), dates.map(date => ({ key: date, label: dateLabel(date, dayFormatter) })), state.day, 'dayLabel', date => {
    state.day = date;
    dayTrack(date);
    refreshTags();
  });
  refreshTags();
}

function tagButton(className, iconName, label, name, activate, text = '') {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.setAttribute('aria-label', label + ' · ' + name);
  button.title = label;
  button.append(icon(iconName));
  if (text) button.append(text);
  button.addEventListener('click', () => activate(button));
  return button;
}

function refreshTags() {
  closeDetails(false);
  visibleTags = [];
  if (state.compare) {
    tags.replaceChildren();
    map.invalidate();
    return;
  }

  const fragment = document.createDocumentFragment();
  for (const point of hotspots) {
    if (point.year !== state.year || (point.date && point.date !== state.day) || !state.categories.has(point.category)) continue;

    const marker = document.createElement('div');
    marker.className = 'map-tag';
    const anchor = document.createElement('span');
    anchor.className = 'tag-anchor';
    const line = document.createElement('span');
    line.className = 'tag-line';
    const actions = document.createElement('div');
    actions.className = 'tag-actions';
    const name = document.createElement('span');
    name.className = 'tag-name';
    name.textContent = point.label ?? point.name;
    name.title = point.name;
    actions.append(name);

    const model = models.get(point.modelId);
    if (model) actions.append(tagButton('tag-model', 'cube', 'Apri modello 3D', point.name, () => openModel(point.name, model), '3D'));

    const ortho = rasters.get(point.orthophotoId);
    if (ortho) actions.append(tagButton('tag-ortho', 'image', 'Apri ortofoto', point.name, () => openOrtho(point, ortho), 'Ortofoto'));

    if (point.description) {
      const button = tagButton('tag-info', 'info', 'Informazioni', point.name, trigger => openDetails(point, trigger));
      button.setAttribute('aria-controls', 'details');
      button.setAttribute('aria-expanded', 'false');
      actions.append(button);
    }

    marker.append(anchor, line, actions);
    fragment.append(marker);
    visibleTags.push({ point, marker, actions });
  }
  tags.replaceChildren(fragment);
  map.invalidate();
}

function showTags(view) {
  if (!visibleTags.length) return;
  const tagWidth = Number.parseFloat(getComputedStyle(tags).getPropertyValue('--tag-width'));
  for (const { point, marker, actions } of visibleTags) {
    const { x, y } = view.toScreen(point.x, point.y);
    marker.hidden = x < 5 || x > view.width - 5 || y < 5 || y > view.height - 5;
    if (marker.hidden) continue;
    const labelX = Math.max(6, Math.min(view.width - tagWidth - 6, x - Math.round(tagWidth / 3)));
    marker.style.transform = 'translate(' + x + 'px, ' + y + 'px)';
    actions.style.left = (labelX - x) + 'px';
    marker.classList.toggle('tag-below', y < 58);
  }
}

function openDetails(point, trigger) {
  if (detailPoint === point) {
    closeDetails();
    return;
  }
  detailTrigger?.setAttribute('aria-expanded', 'false');
  detailPoint = point;
  detailTrigger = trigger;
  trigger.setAttribute('aria-expanded', 'true');
  $('detailDate').textContent = point.date ? dateLabel(point.date) : 'Campagna ' + point.year;
  $('detailTitle').textContent = point.name;
  $('detailDescription').textContent = point.description;
  $('details').inert = false;
  $('details').removeAttribute('aria-hidden');
  $('mapShell').classList.add('details-open');
  $('closeDetails').focus({ preventScroll: true });
}

function closeDetails(restoreFocus = true) {
  if (!detailPoint) return;
  const trigger = detailTrigger;
  detailPoint = null;
  detailTrigger = null;
  trigger.setAttribute('aria-expanded', 'false');
  if (restoreFocus && !trigger.closest('[hidden]')) trigger.focus({ preventScroll: true });
  $('mapShell').classList.remove('details-open');
  $('details').inert = true;
  $('details').setAttribute('aria-hidden', 'true');
}

function openOrtho(point, ortho) {
  popupOrtho = ortho;
  $('orthoTitle').textContent = ortho.title ?? point.name;
  $('orthoStatus').hidden = true;
  if (!orthoDialog.open) orthoDialog.showModal();
  orthoMap.resize();
  const pixelSize = ortho.pixelSize ?? (ortho.bounds.right - ortho.bounds.left) / (ortho.width || 2000);
  orthoMap.setHome(ortho.bounds, pixelSize);
  orthoMap.fit();
}

function drawOrtho(view) {
  if (!popupOrtho) return;
  const status = view.paint(popupOrtho);
  $('orthoStatus').hidden = status !== 'loading' && status !== 'error';
  $('orthoStatus').textContent = status === 'error' ? 'Impossibile caricare l’ortofoto.' : 'Caricamento dell’ortofoto…';
}

function showCoordinates({ x, y }) {
  for (const [prefix, value, offset] of [['east', x, 327000], ['north', y, 3305000]]) {
    const formatted = coordFormatter.format(value + offset);
    const finalGroup = formatted.lastIndexOf('.') + 1;
    $(prefix + 'Prefix').textContent = formatted.slice(0, finalGroup);
    $(prefix + 'Value').textContent = formatted.slice(finalGroup);
  }
}

function showScale(view) {
  const aim = Math.min(108, view.width * .19) / view.scale;
  const power = 10 ** Math.floor(Math.log10(aim));
  const size = [5, 2, 1].find(n => n * power <= aim) * power;
  const label = size >= 1 ? size.toLocaleString('it-IT') + ' m' : (size * 100).toLocaleString('it-IT') + ' cm';
  $('scaleBar').style.width = size * view.scale + 'px';
  $('scaleLabel').textContent = label;
}

function drawMap(view) {
  const status = [view.paint(base)];
  if (state.compare) {
    const left = rasters.get(leftDate.value);
    const right = rasters.get(rightDate.value);
    const split = view.width * state.divider;
    if (left && left !== base) status.push(view.paint(left, 0, right ? split : view.width));
    if (right && right !== base) status.push(view.paint(right, left ? split : 0));
  } else {
    const activeRaster = overviewRasters.find(([, raster]) => raster.year === state.year && raster.date === state.day)?.[1];
    if (activeRaster && activeRaster !== base) status.push(view.paint(activeRaster));
    if (state.grid) view.paintGrid(config.grid, base.bounds);
    showTags(view);
  }
  showScale(view);

  const error = status.includes('error');
  const loading = status.includes('loading');
  $('mapLoading').hidden = !error && !loading;
  $('mapLoading').querySelector('.spinner').hidden = error;
  $('mapLoadText').textContent = error ? 'Impossibile caricare una delle immagini.' : 'Caricamento della mappa…';
}

function setDivider(value) {
  state.divider = Math.min(.97, Math.max(.03, value));
  $('compareDivider').style.left = state.divider * 100 + '%';
  $('compareHandle').setAttribute('aria-valuenow', String(Math.round(state.divider * 100)));
  map.invalidate();
}

function updateComparison() {
  for (const [select, other] of [[leftDate, rightDate], [rightDate, leftDate]]) {
    for (const option of select.options) option.disabled = Boolean(option.value && option.value === other.value);
  }
  $('compareDivider').hidden = !(state.compare && leftDate.value && rightDate.value);
  map.invalidate();
}

function setComparison(enabled) {
  if (!base) return;
  state.compare = enabled;
  $('compareSwitch').setAttribute('aria-checked', String(enabled));
  $('layerToolbar').hidden = enabled;
  $('closeCompare').hidden = !enabled;
  $('timeline').hidden = enabled;
  $('compareDates').hidden = !enabled;
  leftDate.value = '';
  rightDate.value = '';
  setDivider(.5);
  updateComparison();
  refreshTags();
  (enabled ? $('closeCompare') : $('compareSwitch')).focus({ preventScroll: true });
}

function setDateOptions() {
  for (const select of [leftDate, rightDate]) {
    const options = [new Option('Seleziona data', '')];
    for (const [id, raster] of overviewRasters) options.push(new Option(raster.date ? dateLabel(raster.date) : raster.year, id));
    select.replaceChildren(...options);
  }
}

for (const control of categorySwitches) {
  control.addEventListener('click', () => {
    if (!base) return;
    const category = control.dataset.category;
    if (state.categories.has(category)) state.categories.delete(category);
    else state.categories.add(category);
    control.setAttribute('aria-checked', String(state.categories.has(category)));
    refreshTags();
  });
}
$('gridSwitch').addEventListener('click', () => {
  if (!base) return;
  state.grid = !state.grid;
  $('gridSwitch').setAttribute('aria-checked', String(state.grid));
  map.invalidate();
});
$('compareSwitch').addEventListener('click', () => setComparison(true));
$('closeCompare').addEventListener('click', () => setComparison(false));
leftDate.addEventListener('change', updateComparison);
rightDate.addEventListener('change', updateComparison);
$('closeDetails').addEventListener('click', () => closeDetails());

const handle = $('compareHandle');
let dividerPointer;
handle.addEventListener('pointerdown', event => {
  if (event.button > 0) return;
  dividerPointer = event.pointerId;
  handle.setPointerCapture(event.pointerId);
});
handle.addEventListener('pointermove', event => {
  if (event.pointerId === dividerPointer) setDivider(map.localPoint(event).x / map.width);
});
for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) {
  handle.addEventListener(type, event => {
    if (event.pointerId === dividerPointer) dividerPointer = undefined;
  });
}
handle.addEventListener('keydown', event => {
  switch (event.key) {
    case 'ArrowLeft': setDivider(state.divider - .03); break;
    case 'ArrowRight': setDivider(state.divider + .03); break;
    case 'Home': setDivider(.03); break;
    case 'End': setDivider(.97); break;
    default: return;
  }
  event.preventDefault();
});

$('zoomIn').addEventListener('click', () => map.zoom(1.45));
$('zoomOut').addEventListener('click', () => map.zoom(1 / 1.45));
$('fitAll').addEventListener('click', () => map.fit());
$('orthoZoomIn').addEventListener('click', () => orthoMap.zoom(1.45));
$('orthoZoomOut').addEventListener('click', () => orthoMap.zoom(1 / 1.45));
$('orthoFit').addEventListener('click', () => orthoMap.fit());
$('closeOrtho').addEventListener('click', () => orthoDialog.close());
for (const dialog of [modelDialog, orthoDialog]) {
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const rect = dialog.getBoundingClientRect();
    if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) dialog.close();
  });
}
document.addEventListener('keydown', event => {
  if (event.key === 'Escape' && !modelDialog.open && !orthoDialog.open) closeDetails();
});

async function init() {
  // The versioned URLs reach the new files even in tabs controlled by the 0.1 worker.
  const response = await fetch('./data.json?v=0.2.1');
  if (!response.ok) throw new Error('Dati del progetto non disponibili');
  const data = await response.json();
  config = data.map ?? {};
  campaignDates = data.campaignDates ?? {};
  rasters = new Map((data.surveys ?? []).map(raster => {
    const date = isoDate(raster.date);
    const year = String(raster.year ?? date.slice(0, 4));
    return [String(raster.id ?? (date || year)), { ...raster, date, year }];
  }));
  overviewRasters = [...rasters]
    .filter(([, raster]) => raster.compare !== false && raster.year)
    .sort(([, a], [, b]) => (a.date || a.year).localeCompare(b.date || b.year));
  models = new Map((data.models ?? (data.model ? [data.model] : [])).map(model => [model.id, model]));
  hotspots = (data.hotspots ?? []).map(point => {
    const date = isoDate(point.date);
    return { ...point, date, year: String(point.year ?? date.slice(0, 4)), category: point.category ?? 'strutture' };
  });

  years = (data.campaigns ?? ['2018', '2019', '2022', '2023', '2025']).map(String);
  const background = config.basemap;
  base = background?.bounds ? background : rasters.get(background?.surveyId ?? '2019');
  if (!base?.bounds) throw new Error('Sfondo della concessione non configurato');
  const initial = config.initialView;
  const initialBounds = initial?.bounds ?? rasters.get(initial?.surveyId ?? '2025')?.bounds ?? base.bounds;
  const smallestPixel = Math.min(...[base, ...rasters.values()].map(layer => layer.pixelSize ?? (layer.bounds.right - layer.bounds.left) / (layer.width || 2000)));

  map.setHome(base.bounds, smallestPixel);
  map.resize();
  map.fit(initialBounds);
  const savedYear = readYear();
  const year = years.includes(savedYear) ? savedYear : years.at(-1);
  yearTrack = track($('yearTrack'), years.map(key => ({ key, label: key })), year, 'yearLabel', selectYear);
  selectYear(year);
  setDateOptions();

  if ('serviceWorker' in navigator && window.isSecureContext) {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
  }
}

init().catch(error => {
  $('mapLoading').hidden = false;
  $('mapLoading').querySelector('.spinner').hidden = true;
  $('mapLoadText').textContent = location.protocol === 'file:'
    ? 'Apri l’atlante tramite un server locale o un sito HTTPS.'
    : 'Impossibile caricare i dati dello scavo.';
  console.error(error);
});
