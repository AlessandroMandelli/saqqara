const $ = id => document.getElementById(id);
const names = { oggetti: 'Oggetti', contesti: 'Contesti', 'area-scavo': 'Area di scavo', strutture: 'Strutture' };
const categories = Object.keys(names);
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

export function createExplorer({ icon, years, dates, hotspots, state, models, rasters,
  dayText, selectLevel, clearDate, refresh, openModel, openOrtho, closeInfo, viewport }) {
  const shell = $('mapShell'), panel = $('explorer'), tree = $('tree');
  const search = $('search'), filters = [...panel.querySelectorAll('[data-category]')];
  const narrow = matchMedia('(max-width: 820px)');
  const expanded = new Set();
  const index = new Map(hotspots.map(p => {
    const fields = [p.name, p.label, names[p.category], p.code, p.id, ...(p.aliases ?? []), p.year, p.date,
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
  const groupKey = p => (p.date || p.year + '/annual') + '/' + p.category;
  // The same leaves drive the tree, framing, and the pins of the selected branch.
  function contents() {
    return results.filter(p => {
      if (p.year !== state.year) return false;
      if (state.selected) return p.id === state.selected;
      if (state.selectedGroup) return groupKey(p) === state.selectedGroup;
      return state.yearOnly || p.date === state.day;
    });
  }
  function activate(point) {
    if (narrow.matches) setOpen(false);
    selectLevel(point.year, point.date, {point});
  }
  function clearPoint() {
    selectLevel(state.year, state.day);
  }
  function updateSelection() {
    $('clearFilters').disabled = !search.value && !state.categories.size && !state.selected && !state.selectedGroup;
    const hint = $('selectionHint');
    let text = '';
    if (!state.selected && !state.selectedGroup && results.length) {
      if (terms.length && results.length === 1) text = 'Premi Invio o scegli la voce per centrare il pin.';
      else if (state.day && state.categories.size && !results.some(p => p.year === state.year && (!p.date || p.date === state.day))) {
        text = 'Nessun contenuto per la data attiva. Scegli una voce nei risultati.';
      }
    }
    hint.textContent = text;
    hint.hidden = !text;
  }

  function reveal() {
    const row = [...tree.querySelectorAll('.entry.selected, .day-row.current, .year-row.current')]
      .reverse().find(item => !item.closest('[hidden]'));
    if (!row) return;
    const scroller = tree.clientHeight < tree.scrollHeight ? tree : panel;
    const rect = row.getBoundingClientRect(), box = scroller.getBoundingClientRect();
    const branch = row.nextElementSibling;
    const bottom = row.matches('.day-row') && !branch.hidden
      ? branch.getBoundingClientRect().bottom : rect.bottom;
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
      if (expanded.size) requestAnimationFrame(reveal);
    }
    if (focus) (open ? $('closeExplorer') : $('explore')).focus({preventScroll:true});
  }
  narrow.addEventListener('change', () => { $('mapStage').inert = open && narrow.matches; });
  $('explore').onclick = () => {
    // Filtered results stay expanded when returning from the map on mobile.
    if (!open && !filtered()) {
      expanded.clear();
      tree.scrollTop = 0;
      panel.scrollTop = 0;
    }
    setOpen(!open);
  };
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
      // Collapsing the parent of the active leaf must not leave the image on the map.
      if (state.selected && points.some(p => p.id === state.selected)) {
        const year = points[0].year;
        const day = cls === 'year-row' ? null : points[0].date;
        const group = cls.includes('group-row') ? key : '';
        selectLevel(year, day, {group, keepTree:true});
      }
    };
    const arrow = button(title, 'disclose', toggle, icon('chevron'));
    const head = button(title, 'row-title', onSelect || toggle, icon(symbol), title);
    if (current) head.setAttribute('aria-current', 'true');
    row.append(head, arrow);
    if (!cls.includes('group-row')) {
      for (const cat of categories) {
        if (!points.some(p => p.category === cat)) continue;
        const symbol = node('span', 'type-icon ' + cat, icon(cat));
        symbol.title = names[cat];
        head.append(symbol);
      }
    }
    const branchNode = node('div', 'tree-branch', row, group);
    branchNode.dataset.key = key;
    parent.append(branchNode);
    update();
    return {row, group, arrow};
  }

  function groups(parent, points) {
    for (const cat of categories) {
      const subset = points.filter(p => p.category === cat);
      if (!subset.length) continue;
      const first = subset[0];
      const branchKey = groupKey(first);
      const active = state.selectedGroup === branchKey;
      const { group } = branch(parent, branchKey, 'group-row ' + cat,
        names[cat], cat, subset, () => {
          if (active) return clearPoint();
          if (narrow.matches) setOpen(false);
          selectLevel(first.year, first.date, {group:branchKey});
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

        if (ortho) row.append(button('Apri ortofoto · ' + title, 'entry-icon', () => {
          select();
          openOrtho(point, ortho);
        }, icon('image')));
        if (model) row.append(button('Apri modello 3D · ' + title, 'entry-icon', () => {
          select();
          openModel(point.name, model);
        }, icon('cube')));
        row.append(focus);
        row.append(button('Mostra sulla mappa · ' + title, 'entry-icon target', select, icon('target')));
        row.dataset.key = point.id;
        group.append(node('div', 'tree-branch', row));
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
        () => selectLevel(year, null), state.year === year && (state.yearOnly || state.day !== null));
      const annual = points.filter(p => !p.date);
      if (annual.length) {
        const annualGroup = branch(group, year + '/annual', 'day-row', 'Giorno non indicato', 'day',
          annual, () => { if (narrow.matches) setOpen(false); selectLevel(year, ''); }, state.year === year && state.day === '');
        groups(annualGroup.group, annual);
      }
      const calendar = dates(year);
      // Keep long runs of older, empty days accessible without pushing the surveys off screen.
      const firstAsset = calendar.findIndex(d => points.some(p => p.date === d));
      const key = year + '/earlier';
      const fold = !filtered() && firstAsset > 5 && !expanded.has(key) &&
        !calendar.slice(0, firstAsset).includes(state.day);
      if (fold) {
        const label = 'Mostra le ' + firstAsset + ' date precedenti';
        group.append(node('div', 'tree-branch', button(label, 'earlier', () => {
          expanded.add(key);
          render();
          if (open) requestAnimationFrame(reveal);
        }, label, icon('chevron'))));
      }
      for (const day of calendar.slice(fold ? firstAsset : 0)) {
        const subset = points.filter(p => p.date === day);
        if (filtered() && !subset.length) continue;
        const item = branch(group, day, 'day-row', dayText(day), 'day', subset, () => {
          if (narrow.matches) setOpen(false);
          selectLevel(year, day);
        }, state.day === day);
        if (!subset.length) {
          item.arrow.disabled = true;
          item.arrow.style.visibility = 'hidden';
          item.group.hidden = true;
        }
        groups(item.group, subset);
      }
      if (!group.childElementCount) {
        group.append(node('div', 'tree-branch', node('p', 'no-results', 'Nessun rilievo disponibile')));
      }
    }
    if (!root.childElementCount) root.append(node('p', 'no-results', 'Nessun risultato. Prova a cambiare la ricerca o i filtri.'));
    const focused = document.activeElement;
    // Different campaigns can now have identically named entries.
    const key = tree.contains(focused) && focused.closest('[data-key]')?.dataset.key;
    const action = focused?.className;
    tree.replaceChildren(root);
    tree.scrollTop = scroll;
    if (key) {
      const row = [...tree.querySelectorAll('[data-key]')].find(el => el.dataset.key === key);
      const buttons = row?.querySelectorAll('button') ?? [];
      [...buttons].find(b => b.className === action && b.title === focused.title)
        ?.focus({preventScroll:true});
    }
  }

  function sync(keepTree) {
    if (!state.year || !open) return;
    if (!keepTree) {
      expanded.add(state.year);
      if (state.day !== null) {
        const key = state.day || state.year + '/annual';
        expanded.add(key);
        for (const category of categories) expanded.add(key + '/' + category);
      }
    }
    render();
    if (!keepTree) requestAnimationFrame(reveal);
  }

  function apply() {
    terms = search.value.trim().split(/\s+/).map(normalize).filter(Boolean);
    state.selected = '';
    state.selectedGroup = '';
    results = hotspots.filter(matches);
    for (const b of filters) b.setAttribute('aria-pressed', String(state.categories.has(b.dataset.category)));
    expanded.clear();
    if (filtered()) {
      for (const p of results) {
        const key = p.date || p.year + '/annual';
        expanded.add(p.year);
        expanded.add(key);
        expanded.add(groupKey(p));
      }
    }
    render();
    tree.scrollTop = 0;
    if (state.year) refresh();
  }

  search.value = '';
  search.addEventListener('input', apply);
  search.addEventListener('keydown', event => {
    if (event.isComposing || !['Enter','ArrowDown'].includes(event.key)) return;
    if (!terms.length || !results.length) return;
    event.preventDefault();
    if (event.key === 'Enter' && results.length === 1) activate(results[0]);
    else {
      if (!tree.querySelector('.entry-name')?.getClientRects().length) apply();
      tree.querySelector('.entry-name')?.focus();
    }
  });
  for (const b of filters) b.onclick = () => {
    const cat = b.dataset.category;
    if (state.categories.has(cat)) state.categories.delete(cat);
    else state.categories.add(cat);
    clearDate();
    apply();
  };
  $('clearFilters').onclick = () => {
    search.value = '';
    state.categories.clear();
    clearDate();
    apply();
  };
  apply();
  return { contents, sync, setOpen, get open() { return open; } };
}
