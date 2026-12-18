import { createExplorer } from './explorer.js?v=0.3.4';
import { RasterViewport } from './raster-map.js';
import { createModelPopup } from './model-popup.js?v=0.3.4';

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
let explorer, dayTrack, previousView;

const state = {
  year: '',
  day: '',
  compare: false,
  grid: false,
  divider: .5,
  categories: new Set(),
  selectedGroup: '',
  selected: ''
};

let base, config, years, campaignDates, hotspots, rasters, overviewRasters, models;
let yearTrack, detailPoint, detailTrigger;
const tagStacks = new Map();
const mapControls = document.querySelectorAll('#mapStage .map-toolbar, .north, .map-bottom > div');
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
    if (index >= 0 && parent.scrollWidth > parent.clientWidth) {
      const current = buttons[index];
      const gap = current.getBoundingClientRect().left - parent.getBoundingClientRect().left;
      if (gap < 0 || gap + current.offsetWidth > parent.clientWidth) {
        parent.scrollLeft += gap + current.offsetWidth / 2 - parent.clientWidth / 2;
      }
    }
    // A hidden, previously selected thumb must not intercept clicks on a cleared day.
    if (range) range.hidden = index < 0;
    if (range && index >= 0) {
      range.value = String(index);
      range.setAttribute('aria-valuetext', entries[index].label);
    }
  }
  update(value);
  return update;
}

function datesFor(year) {
  const days = [
    ...(campaignDates[year] ?? []).map(isoDate),
    ...hotspots.filter(p => p.year === year).map(p => p.date),
    ...overviewRasters.filter(([, r]) => r.year === year).map(([, r]) => r.date)
  ];
  return [...new Set(days.filter(d => d.startsWith(year + '-')))].sort();
}

function frameDay() {
  const raster = overviewRasters.find(([,r]) => r.date && r.date === state.day)?.[1];
  const points = hotspots.filter(p => p.year === state.year && (!p.date || p.date === state.day));
  if (!raster && !points.length) return;
  const bounds = raster ? { ...raster.bounds } : {
    left:Infinity, right:-Infinity, bottom:Infinity, top:-Infinity
  };
  for (const point of points) {
    const w = point.focusWidth ?? (raster ? 0 : 25);
    const h = point.focusHeight ?? (raster ? 0 : 25);
    bounds.left = Math.min(bounds.left, point.x - w/2);
    bounds.right = Math.max(bounds.right, point.x + w/2);
    bounds.bottom = Math.min(bounds.bottom, point.y - h/2);
    bounds.top = Math.max(bounds.top, point.y + h/2);
  }
  map.resize();
  map.fit(bounds);
}

// Keep the calendar and viewport in place. null means no day was chosen,
// whereas an empty string represents a campaign with no dated acquisitions.
function clearDate() {
  state.day = null;
  dayTrack?.(null);
  state.grid = false;
  $('gridSwitch').setAttribute('aria-pressed', 'false');
}

function selectDay(year, requested, point, group = '') {
  const dates = datesFor(year);
  const first = overviewRasters.find(([, r]) => r.year === year && r.date)?.[1].date;
  const day = requested || first || dates[0] || '';
  if (state.year !== year) {
    state.year = year;
    yearTrack(year);
    dayTrack = track($('dayTrack'), dates.map(date => ({ key: date, label: dateLabel(date, dayFormatter) })),
      day, 'dayLabel', date => selectDay(year, date));
  }
  state.day = day;
  state.selected = point?.id ?? '';
  state.selectedGroup = group;
  dayTrack?.(day);
  refreshTags();
  explorer.sync();
  if (point) {
    const w = point.focusWidth ?? (point.category === 'strutture' ? 26 : point.category === 'contesti' ? 12 : 4);
    const h = point.focusHeight ?? w;
    map.resize();
    map.fit({ left:point.x-w/2, right:point.x+w/2, bottom:point.y-h/2, top:point.y+h/2 }, .86);
    map.cursor = null;
  } else {
    frameDay();
  }
}

function selectYear(year) {
  if (state.year !== year || state.day === null) selectDay(year);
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
  tagStacks.clear();
  tags.replaceChildren();
  if (!state.compare && state.year && state.day !== null) {
    for (const point of hotspots) {
      if (point.year !== state.year || (point.date && point.date !== state.day) || !explorer.showsPin(point)) continue;
      // Merge only coincident survey positions, not points that just look close at this zoom.
      const key = point.x.toFixed(6) + ',' + point.y.toFixed(6);
      let stack = tagStacks.get(key);
      if (!stack) {
        const root = document.createElement('div');
        root.className = 'tag-stack';
        const anchor = document.createElement('span');
        anchor.className = 'tag-anchor';
        const line = document.createElement('span');
        line.className = 'tag-line';
        root.append(line, anchor);
        tags.append(root);
        stack = { point, root, line, cards: [] };
        tagStacks.set(key, stack);
      }
      const marker = document.createElement('div');
      marker.className = 'map-tag ' + point.category;
      if (point.id === state.selected) stack.root.classList.add('selected');
      const actions = document.createElement('div');
      actions.className = 'tag-actions';
      const header = document.createElement('div');
      header.className = 'tag-header';
      const name = document.createElement('span');
      name.className = 'tag-name';
      name.textContent = point.label ?? point.name;
      name.title = point.name;
      header.append(icon(point.category), name);
      if (point.description) {
        const button = tagButton('tag-info', 'info', 'Informazioni', point.name, trigger => openDetails(point, trigger));
        button.setAttribute('aria-controls', 'details');
        button.setAttribute('aria-expanded', 'false');
        header.append(button);
      }
      const media = document.createElement('div');
      media.className = 'tag-media';
      const model = models.get(point.modelId), ortho = rasters.get(point.orthophotoId);
      if (model) media.append(tagButton('tag-model', 'cube', 'Apri modello 3D', point.name,
        () => openModel(point.name, model), '3D'));
      if (ortho) media.append(tagButton('tag-ortho', 'image', 'Apri ortofoto', point.name,
        () => openOrtho(point, ortho), 'Ortofoto'));
      actions.append(header, media);
      marker.append(actions);
      stack.root.append(marker);
      stack.cards.push(marker);
    }
  }
  map.invalidate();
}

function showTags(view) {
  if (!tagStacks.size) return;
  const css = getComputedStyle(tags);
  const gap = 8, inset = 6;
  const stacks = [];
  let width = parseFloat(css.getPropertyValue('--tag-width'));
  for (const stack of tagStacks.values()) {
    const { point, root } = stack;
    const pos = view.toScreen(point.x, point.y);
    root.hidden = pos.x < 0 || pos.x > view.width || pos.y < 0 || pos.y > view.height;
    if (root.hidden) continue;
    const x = Math.round(pos.x), y = Math.round(pos.y);
    width = Math.min(width, Math.max(138, view.width - x - inset + 1));
    stacks.push({ ...stack, x, y });
  }
  const compact = view.height < 290;
  const height = compact ? 46 : parseFloat(css.getPropertyValue('--tag-height'));
  const clearance = compact ? 14 : 24;
  const origin = tags.getBoundingClientRect();
  const placed = Array.from(mapControls, control => {
    const box = control.getBoundingClientRect();
    return { margin:2, left:box.left - origin.left, right:box.right - origin.left,
      top:box.top - origin.top, bottom:box.bottom - origin.top };
  });
  for (const { root, line, cards, x, y } of stacks) {
    const preferred = Math.max(0, Math.min(x - 1, view.width - width - inset));
    root.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    root.style.width = width + 'px';
    // Try all cards above, then below or split around the pin in shallow viewports.
    // The single pole always stays exactly over the survey point, even when panning.
    let best;
    const count = cards.length;
    const splits = [count, 0];
    for (let n = count - 1; n > 0; n--) splits.push(n);
    const obstacles = placed.concat(stacks.filter(s => s.root !== root).map(s =>
      ({left:s.x-8, right:s.x+8, top:s.y-8, bottom:s.y+8})));
    // Keep the pole vertical. If the preferred position would cover controls or
    // another pin, allow the card to slide along its edge above the same point.
    const options = [preferred];
    // Map controls may leave a strip narrower than a card on a landscape phone.
    for (const obstacle of obstacles) {
      const left = Math.floor(obstacle.left - gap - width);
      if (left >= 0 && left < preferred && left + width > x) options.push(left);
    }
    options.push(Math.max(0, x + 1 - width));
    for (const left of options) {
      for (const above of splits) {
        const below = count - above;
        const available = Math.min(
          above ? (y - inset - clearance + gap) / above - gap : Infinity,
          below ? (view.height - y - inset - clearance + gap) / below - gap : Infinity);
        const h = Math.min(height, Math.max(44, Math.floor(available)));
        const top = above ? -clearance - above * (h + gap) + gap : 0;
        const bottom = below ? clearance + below * (h + gap) - gap : 0;
        const rects = cards.map((_, i) => {
          const offset = i < above ? top + i * (h + gap) : clearance + (i - above) * (h + gap);
          return { left, right:left + width, top:y + offset, bottom:y + offset + h };
        });
        const overlap = rects.some(r => obstacles.some(p => {
          const margin = p.margin ?? gap;
          return r.left < p.right + margin && r.right + margin > p.left
            && r.top < p.bottom + margin && r.bottom + margin > p.top;
        }));
        const loss = Math.max(0, height - available) + (overlap ? 100 : 0)
          + (available < 44 ? 200 : 0) + (left === preferred ? 0 : 40 + (preferred - left) / width);
        if (!best || loss < best.loss) best = { loss, h, top, bottom, rects, left };
        if (!loss) break;
      }
      if (best.loss < 40) break;
    }
    const { h, top, bottom, rects, left } = best;
    root.classList.toggle('right-edge', left + width === x + 1);
    root.classList.toggle('inside-edge', left < x - 1 && left + width !== x + 1);
    root.classList.toggle('compact-tag', width < 180);
    // The line meets the outermost cards flush, and runs behind the others.
    const start = top < 0 ? top + h : 0;
    const end = bottom > 0 ? bottom - h : 0;
    line.style.top = start + 'px';
    line.style.height = (end - start) + 'px';
    cards.forEach((card, i) => {
      const offset = rects[i].top - y;
      card.style.left = (left - x) + 'px';
      card.style.top = offset + 'px';
      card.style.height = h + 'px';
      card.classList.toggle('join-top', offset > 0 || offset > top);
      card.classList.toggle('join-bottom', offset < 0 || offset + h < bottom);
    });
    placed.push(...rects);
  }
}

function openDetails(point, trigger) {
  if (detailPoint === point) {
    closeDetails();
    return;
  }
  detailTrigger?.setAttribute('aria-expanded', 'false');
  if (matchMedia('(max-width: 1190px)').matches) explorer.setOpen(false, false);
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
    const activeRaster = state.day && overviewRasters.find(([, raster]) => raster.year === state.year && raster.date === state.day)?.[1];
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
  if (state.compare) {
    const a = rasters.get(leftDate.value)?.bounds;
    const b = rasters.get(rightDate.value)?.bounds;
    if (a && b) {
      const overlap = { left:Math.max(a.left,b.left), right:Math.min(a.right,b.right),
        top:Math.min(a.top,b.top), bottom:Math.max(a.bottom,b.bottom) };
      if (overlap.right > overlap.left && overlap.top > overlap.bottom) map.fit(overlap);
      else map.fit({ left:Math.min(a.left,b.left), right:Math.max(a.right,b.right),
        top:Math.max(a.top,b.top), bottom:Math.min(a.bottom,b.bottom) });
    } else if (a || b) map.fit(a || b);
  }
  map.invalidate();
}

function setComparison(enabled) {
  if (!base) return;
  state.compare = enabled;
  if (enabled) {
    previousView = {center:{...map.center}, scale:map.scale, open:explorer.open};
    explorer.setOpen(false, false);
  }
  $('mapActions').hidden = enabled;
  $('closeCompare').hidden = !enabled;
  $('timeline').hidden = enabled;
  $('compareDates').hidden = !enabled;
  closeDetails(false);
  map.resize();
  if (enabled) map.fit();
  else if (previousView) {
    explorer.setOpen(previousView.open, false);
    map.center = previousView.center;
    map.scale = previousView.scale;
  }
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

$('gridSwitch').addEventListener('click', () => {
  if (!base) return;
  state.grid = !state.grid;
  $('gridSwitch').setAttribute('aria-pressed', String(state.grid));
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
  if (event.key !== 'Escape' || modelDialog.open || orthoDialog.open) return;
  if (detailPoint) closeDetails();
  else if (state.compare) setComparison(false);
  else if (explorer?.open && !(event.target === $('search') && $('search').value)) explorer.setOpen(false);
});

async function init() {
  // The versioned URLs reach the new files even in tabs controlled by the 0.1 worker.
  const response = await fetch('./data.json?v=0.3.4');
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

  // One entry per campaign orthophoto, using its original extent and acquisition date.
  for (const [id, raster] of overviewRasters) {
    if (!raster.date || !raster.bounds) continue;
    const { left, right, bottom, top } = raster.bounds;
    hotspots.push({
      id: 'area-scavo-' + id, category: 'area-scavo', orthophotoId: id,
      date: raster.date, year: raster.year,
      name: raster.title || 'Ortofoto',
      label: 'Area di scavo',
      x: (left + right) / 2, y: (bottom + top) / 2,
      focusWidth: right - left, focusHeight: top - bottom
    });
  }

  years = (data.campaigns ?? ['2018', '2019', '2022', '2023', '2025']).map(String);
  const background = config.basemap;
  base = background?.bounds ? background : rasters.get(background?.surveyId ?? '2019');
  if (!base?.bounds) throw new Error('Sfondo della concessione non configurato');
  const initial = config.initialView;
  const initialBounds = initial?.bounds ?? rasters.get(initial?.surveyId ?? '2025')?.bounds ?? base.bounds;
  const smallestPixel = Math.min(...[base, ...rasters.values()].map(layer => layer.pixelSize ?? (layer.bounds.right - layer.bounds.left) / (layer.width || 2000)));

  map.setHome(base.bounds, smallestPixel);
  map.resize();
  explorer = createExplorer({ icon, years, dates:datesFor, hotspots, state, models, rasters,
    dayText:day => dateLabel(day, dayFormatter), selectDay, clearDate,
    locate:point => selectDay(point.year, point.date, point), refresh:refreshTags,
    openModel, openOrtho, closeInfo:closeDetails, viewport:map });
  const start = isoDate(initial?.date);
  const year = years.includes(start.slice(0, 4)) ? start.slice(0, 4) : years[0];
  yearTrack = track($('yearTrack'), years.map(key => ({ key, label: key })), year, 'yearLabel', selectYear);
  selectDay(year, datesFor(year).includes(start) ? start : datesFor(year)[0]);
  if (!state.day || !overviewRasters.some(([,r]) => r.date === state.day)) map.fit(initialBounds);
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
