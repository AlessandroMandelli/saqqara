const $ = id => document.getElementById(id);
const categories = ['oggetti', 'contesti', 'strutture'];
const names = { oggetti: 'Oggetti', contesti: 'Contesti', strutture: 'Strutture' };
const normalize = value => String(value).normalize('NFD').replace(/\p{M}/gu, '')
  .toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

function node(tag, cls, ...children) {
  const element = document.createElement(tag);
  element.className = cls;
  element.append(...children);
  return element;
}

function button(label, cls, action, ...children) {
  const b = node('button', cls, ...children);
  b.title = label;
  b.setAttribute('aria-label', label);
  b.addEventListener('click', action);
  return b;
}

export function createExplorer({ icon, years, dates, hotspots, state, models, rasters, surveys,
  dayText, selectDay, locate, refresh, openModel, openOrtho, closeInfo, viewport }) {
  const shell = $('mapShell'), panel = $('explorer'), tree = $('tree');
  const search = $('search'), filters = [...panel.querySelectorAll('[data-category]')];
  const narrow = matchMedia('(max-width: 820px)');
  const expanded = new Set();
  const index = new Map(hotspots.map(p => {
    const fields = [p.name, p.label, p.code, p.id, ...(p.aliases ?? []), p.year, p.date,
      p.date && dayText(p.date), p.date && new Intl.DateTimeFormat('it-IT',
        {dateStyle:'long', timeZone:'UTC'}).format(new Date(p.date))];
    return [p, fields.filter(Boolean).map(normalize)];
  }));
  let terms = [], results = hotspots, open = false;
  const filtered = () => terms.length > 0 || state.categories.size > 0;
  // Search narrows the tree. Only an explicit selection makes a pin visible.
  function matches(p) {
    return (!state.categories.size || state.categories.has(p.category))
      && terms.every(term => index.get(p).some(value => value.includes(term)));
  }
  function showsPin(p) {
    if (state.selected) return p.id === state.selected;
    return state.categories.has(p.category) && matches(p);
  }
  function activate(point) {
    if (narrow.matches) setOpen(false);
    locate(point);
  }
  function clearPoint() {
    state.selected = '';
    render();
    refresh();
  }
  function updateSelection() {
    $('clearFilters').disabled = !search.value && !state.categories.size && !state.selected;
    const hint = $('selectionHint');
    let text = '';
    if (!state.selected && results.length) {
      if (terms.length && results.length === 1) text = 'Premi Invio o scegli la voce per centrare il pin.';
      else if (!state.categories.size) text = 'Scegli una categoria o una voce per mostrare i pin.';
      else if (!results.some(p => p.year === state.year && (!p.date || p.date === state.day))) {
        text = 'Nessun pin per la data attiva. Scegli una voce nei risultati.';
      }
    }
    hint.textContent = text;
    hint.hidden = !text;
  }

  function reveal() {
    const row = tree.querySelector('.entry.selected') ?? tree.querySelector('.day-row.current')
      ?? tree.querySelector('.year-row.current');
    if (!row) return;
    const scroller = tree.clientHeight < tree.scrollHeight ? tree : panel;
    const rect = row.getBoundingClientRect(), box = scroller.getBoundingClientRect();
    const item = row.matches('.day-row') && !row.nextElementSibling.hidden
      ? row.nextElementSibling.querySelector('.entry') : null;
    const bottom = item?.getBoundingClientRect().bottom ?? rect.bottom;
    if (bottom > box.bottom || rect.top < box.top) {
      scroller.scrollTop += rect.top - box.top - Math.max(0, (box.height - (bottom - rect.top)) / 2);
    }
  }

  function setOpen(value, focus = true) {
    if (value === open || (value && state.compare)) return;
    if (value) closeInfo(false);
    open = value;
    shell.classList.toggle('exploring', open);
    $('explore').setAttribute('aria-expanded', String(open));
    panel.inert = !open;
    panel.setAttribute('aria-hidden', String(!open));
    $('mapStage').inert = open && narrow.matches;
    viewport.resize();
    if (open) {
      render();
      requestAnimationFrame(reveal);
    }
    if (focus) (open ? $('closeExplorer') : $('explore')).focus({preventScroll:true});
  }
  narrow.addEventListener('change', () => { $('mapStage').inert = open && narrow.matches; });
  $('explore').onclick = () => setOpen(!open);
  $('closeExplorer').onclick = () => setOpen(false);

  function branch(parent, key, cls, title, symbol, points, onSelect, current) {
    const row = node('div', cls + (current ? ' current' : ''));
    const group = node('div', 'tree-children');
    function update() {
      group.hidden = !expanded.has(key);
      arrow.setAttribute('aria-expanded', String(!group.hidden));
      arrow.setAttribute('aria-label', (group.hidden ? 'Espandi ' : 'Comprimi ') + title);
      arrow.title = arrow.getAttribute('aria-label');
    }
    const toggle = () => {
      if (expanded.has(key)) expanded.delete(key);
      else expanded.add(key);
      update();
    };
    const arrow = button(title, 'disclose', toggle, icon('chevron'));
    const head = button(title, 'row-title', onSelect || toggle, icon(symbol), title);
    if (current) head.setAttribute('aria-current', 'true');
    row.append(arrow, head);
    if (cls.includes('group-row')) {
      head.append(node('span', 'group-count', String(points.length)));
    } else {
      for (const cat of categories) {
        const num = points.filter(p => p.category === cat).length;
        if (!num) continue;
        const count = node('span', 'type-count ' + cat, icon(cat), String(num));
        count.title = num + ' · ' + names[cat];
        count.setAttribute('aria-label', count.title);
        head.append(count);
      }
    }
    parent.append(row, group);
    update();
    return {row, group, arrow};
  }

  function groups(parent, key, points) {
    for (const cat of categories) {
      const subset = points.filter(p => p.category === cat);
      if (!subset.length) continue;
      const first = subset[0];
      const active = !state.selected && state.categories.has(cat) && first.year === state.year
        && (!first.date || first.date === state.day);
      const { group } = branch(parent, key + '/' + cat, 'group-row ' + cat,
        names[cat], cat, subset, () => {
          state.selected = '';
          state.categories.clear();
          if (!active) state.categories.add(cat);
          apply();
          if (!active) {
            if (narrow.matches) setOpen(false);
            selectDay(first.year, first.date);
          }
        }, active);
      for (const point of subset) {
        const model = models.get(point.modelId), ortho = rasters.get(point.orthophotoId);
        const row = node('div', 'entry ' + cat + (state.selected === point.id ? ' selected' : ''));
        const title = point.name + (point.code ? ' · ' + point.code : '');
        const select = () => activate(point);
        const selected = state.selected === point.id;
        const focus = button((selected ? 'Deseleziona ' : 'Centra ') + title, 'entry-name',
          selected ? clearPoint : select, node('span', '', point.name));
        focus.setAttribute('aria-pressed', String(selected));
        if (point.code) focus.append(node('small', '', point.code));
        row.append(focus);
        if (ortho) row.append(button('Apri ortofoto · ' + title, 'entry-icon', () => {
          select();
          openOrtho(point, ortho);
        }, icon('image')));
        if (model) row.append(button('Apri modello 3D · ' + title, 'entry-icon', () => {
          select();
          openModel(point.name, model);
        }, icon('cube')));
        row.append(button('Mostra sulla mappa · ' + title, 'entry-icon target', select, icon('target')));
        group.append(row);
      }
    }
  }

  function render() {
    updateSelection();
    if (!open) return;
    const scroll = tree.scrollTop;
    const root = document.createDocumentFragment();
    for (const year of years) {
      const points = results.filter(p => p.year === year);
      if (!points.length && filtered()) continue;
      const { group } = branch(root, year, 'year-row', year, 'folder', points,
        null, state.year === year);
      const annual = points.filter(p => !p.date);
      if (annual.length) {
        const annualGroup = branch(group, year + '/annual', 'day-row', 'Giorno non indicato', 'day',
          annual, () => { if (narrow.matches) setOpen(false); selectDay(year); }, state.year === year && !state.day);
        groups(annualGroup.group, year + '/annual', annual);
      }
      const calendar = dates(year);
      // Keep long runs of older, empty days accessible without pushing the surveys off screen.
      const firstAsset = calendar.findIndex(d => points.some(p => p.date === d) || surveys.some(([,r]) => r.date === d));
      const key = year + '/earlier';
      const fold = !filtered() && firstAsset > 5 && !expanded.has(key) &&
        !calendar.slice(0, firstAsset).includes(state.day);
      if (fold) {
        const label = 'Mostra le ' + firstAsset + ' date precedenti';
        group.append(button(label, 'earlier', () => {
          expanded.add(key);
          render();
          if (open) requestAnimationFrame(reveal);
        }, icon('chevron'), label));
      }
      for (const day of calendar.slice(fold ? firstAsset : 0)) {
        const subset = points.filter(p => p.date === day);
        if (filtered() && !subset.length) continue;
        const raster = surveys.find(([,r]) => r.date === day)?.[1];
        const item = branch(group, day, 'day-row', dayText(day), 'day', subset, () => {
          if (narrow.matches) setOpen(false);
          selectDay(year, day);
        }, state.day === day);
        if (!subset.length) {
          item.arrow.disabled = true;
          item.arrow.style.visibility = 'hidden';
          item.group.hidden = true;
        }
        // A campaign orthophoto can cover a different area than the day's pins.
        if (raster && !filtered() && !subset.some(p => rasters.get(p.orthophotoId) === raster)) {
          const label = 'Ortofoto del ' + dayText(day) + ' ' + year;
          item.row.append(button(label, 'entry-icon', () => openOrtho({name:label}, raster), icon('image')));
        }
        groups(item.group, day, subset);
      }
      if (!group.childElementCount) {
        group.append(node('p', 'no-results', 'Nessun rilievo disponibile'));
      }
    }
    if (!root.childElementCount) root.append(node('p', 'no-results', 'Nessun risultato. Prova a cambiare la ricerca o i filtri.'));
    const focused = document.activeElement;
    const previous = tree.contains(focused) ? focused.getAttribute('aria-label') : null;
    tree.replaceChildren(root);
    tree.scrollTop = scroll;
    if (previous) [...tree.querySelectorAll('button')].find(b => b.getAttribute('aria-label') === previous)
      ?.focus({preventScroll:true});
  }

  function sync() {
    if (!state.year) return;
    if (!open && !filtered()) expanded.clear();
    expanded.add(state.year);
    const key = state.day || state.year + '/annual';
    expanded.add(key);
    for (const category of categories) expanded.add(key + '/' + category);
    render();
    if (open) requestAnimationFrame(reveal);
  }

  function apply() {
    terms = search.value.trim().split(/\s+/).map(normalize).filter(Boolean);
    state.selected = '';
    results = hotspots.filter(matches);
    for (const b of filters) b.setAttribute('aria-pressed', String(state.categories.has(b.dataset.category)));
    const count = state.categories.size + Number(terms.length > 0);
    $('total').textContent = results.length + (results.length === 1 ? ' risultato' : ' risultati');
    $('filterBadge').hidden = !count;
    $('filterBadge').querySelector('b').textContent = count;
    $('filterBadge').setAttribute('aria-label', count === 1 ? 'Un filtro attivo' : count + ' filtri attivi');
    if (filtered()) {
      expanded.clear();
      for (const p of results) {
        const key = p.date || p.year + '/annual';
        expanded.add(p.year);
        expanded.add(key);
        expanded.add(key + '/' + p.category);
      }
      render();
      tree.scrollTop = 0;
    } else {
      expanded.clear();
      sync();
    }
    if (state.year) refresh();
  }

  search.value = '';
  search.addEventListener('input', apply);
  search.addEventListener('keydown', event => {
    if (event.isComposing || !['Enter','ArrowDown'].includes(event.key)) return;
    if (!terms.length || !results.length) return;
    event.preventDefault();
    if (event.key === 'Enter' && results.length === 1) activate(results[0]);
    else tree.querySelector('.entry-name')?.focus();
  });
  for (const b of filters) b.onclick = () => {
    const cat = b.dataset.category;
    if (state.categories.has(cat)) state.categories.delete(cat);
    else state.categories.add(cat);
    apply();
  };
  $('clearFilters').onclick = () => {
    search.value = '';
    state.categories.clear();
    apply();
  };
  apply();
  return { showsPin, sync, setOpen, get open() { return open; } };
}
