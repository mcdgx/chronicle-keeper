import { DOLL_CATALOG, GAME_TIME_SCALE, ITEM_KINDS, SOUND_CUES, STATUS_NAMES, VFX,
  applyMobEdits, exportGameData, mergeGameUpdate, mergeMobUpdate, moveKind, validateGameData } from '../data.js';
import { GAME_BASE_KEY, GAME_DRAFT_KEY, MOB_BASE_KEY, MOB_DRAFT_KEY, loadAssets, loadSavedStudio, moveIcon,
  readStudioDraft } from '../assets.js';
import { Renderer, getEffectAcceleration } from '../renderer.js';
import { HERO_CLIP_DURATIONS, drawHeroGearPreview, drawHeroPortrait } from '../hero-pixelfx.js';
import { BattleAudio } from '../audio.js';

const tabs = ['Heroes', 'Monsters', 'Skills & FX', 'Gear & Items', 'Rounds', 'Battle Test'];
const slots = { weapon: 'Weapons', outfit: 'Outfits', headgear: 'Headgear', cape: 'Capes', hair: 'Hair' };
const itemKinds = { heal: 'Heal HP', restore: 'Restore skill uses', revive: 'Revive (% HP)', aegis: 'Protect party (seconds)' };
const stageNames = { forest: 'Sunlit Glade', bridge: 'Bridge', sanctum: 'Sanctum', classic: 'Classic 2D' };
const heroPoseNames = {
  idle: 'Idle',
  attack: 'Attack',
  cast: 'Cast',
  defend: 'Defend',
  hurt: 'Hurt',
  kneel: 'Low HP (Kneel)',
  victory: 'Victory',
  ko: 'KO',
};
const heroLoopingClips = new Set(['idle', 'cast', 'defend', 'kneel', 'victory']);
const viewports = { wide: [1280, 720], landscape: [844, 390] };
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const sound = new BattleAudio();

const byId = (id) => document.getElementById(id);
const workspace = byId('workspace');
const status = byId('status');
const save = byId('save');
const reset = byId('reset');
const resetDialog = byId('reset-dialog');
if (new URLSearchParams(location.search).get('theme') === 'light') document.documentElement.dataset.theme = 'light';

let assets, draft, savedData, savedMobs;
let tab = 'Heroes', gear = 'weapon', filter = 'All';
let heroIndex = 0, mobId, skillKey, itemId, zoneId = 'forest', roundIndex = 0, placementIndex = 0;
let pose = 'idle', clip = 'idle', bone, showBones = false, showEmbers = true, speed = 1;
let visible = {}, loopFx = !reducedMotion.matches, bloomFx = true;
let elapsed = 0, playing = !reducedMotion.matches;
let frameId, observer, labels = [];
let saving = false, changed = false;
let viewportMode = 'wide', sandboxStage = 'hd2d', sandboxZone = 'forest', sandboxRound = 0, sandboxAuto = false;
let sandbox = null;
const makeZoom = (def, min, max) => ({ def, min, max, target: def, current: def, panX: 0, panY: 0, tx: 0, ty: 0 });
const zoomState = {
  Heroes: makeZoom(3, 1, 10),
  Monsters: makeZoom(3, 0.75, 8),
  Skills: makeZoom(1.5, 0.5, 6),
};
const makeOrg = () => ({ q: '', folder: 'all', extra: 'all', sort: 'manual', grouped: false, collapsed: {} });
const org = {
  Heroes: makeOrg(), Monsters: makeOrg(), Skills: makeOrg(),
  Items: makeOrg(), Gear: makeOrg(), Rounds: makeOrg(),
};

const format = (value) => Number(value).toLocaleString('en-US');
const clone = structuredClone;
const humanize = (key) => key.replaceAll('_', ' ').replaceAll('-', ' ');
const options = (values) => Array.isArray(values) ? values.map((value) => [value, value]) : Object.entries(values);
const unsavedMessage = 'Unsaved edits · available in Battle Test';
const listText = (values) => values.join(', ');
const parseList = (value) => value.split(',').map((part) => part.trim()).filter(Boolean);
const folderName = (value) => typeof value === 'string' ? value.trim() : '';
const byText = (a, b) => String(a ?? '').localeCompare(String(b ?? ''), undefined, { sensitivity: 'base' });
const withFolder = (folder, text) => folderName(folder) ? '[' + folderName(folder) + '] · ' + text : text;

function el(tag, className, ...children) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}
function button(label, action, className = '', pressed) {
  const node = el('button', className, ...[label].flat());
  node.type = 'button';
  if (pressed !== undefined) node.setAttribute('aria-pressed', pressed);
  node.addEventListener('click', action);
  return node;
}
function liveText(tag, className, getValue) {
  const node = el(tag, className, getValue());
  labels.push({ node, update: () => { node.textContent = getValue(); } });
  return node;
}
function image(src) {
  const node = el('img');
  node.alt = '';
  node.src = src;
  return node;
}
function canvas(width, height, label, scale = 1) {
  const node = el('canvas');
  node.width = width;
  node.height = height;
  node.style.width = width * scale + 'px';
  node.setAttribute('role', 'img');
  node.setAttribute('aria-label', label);
  node.getContext('2d').imageSmoothingEnabled = false;
  return node;
}
function select(value, choices, change) {
  const node = el('select');
  for (const [id, label] of choices) {
    const option = el('option', '', label);
    option.value = id;
    node.append(option);
  }
  node.value = value;
  node.addEventListener('change', () => change(node.value));
  return node;
}
function field(label, control) {
  control.setAttribute('aria-label', label);
  return el('label', 'field', el('span', '', label), control);
}
function input(label, value, change, config = {}) {
  const node = el(config.multiline ? 'textarea' : 'input');
  if (!config.multiline) node.type = config.type ?? 'text';
  for (const key of ['min', 'max', 'step', 'maxLength', 'placeholder']) {
    if (config[key] !== undefined) node[key] = config[key];
  }
  node.value = value ?? '';
  node.addEventListener('input', () => {
    if (node.type !== 'number' || (node.value === '' && config.optional) || (node.value !== '' && node.validity.valid)) {
      change(node.type === 'number' ? node.value === '' ? undefined : node.valueAsNumber : node.value);
    }
  });
  node.addEventListener('blur', () => {
    if (node.type === 'number' && (!node.validity.valid || (node.value === '' && !config.optional))) {
      node.value = config.read?.() ?? value ?? '';
    }
  });
  return field(label, node);
}
function check(label, value, change) {
  const node = el('input');
  node.type = 'checkbox';
  node.checked = Boolean(value);
  node.addEventListener('change', () => change(node.checked));
  return el('label', 'check', node, label);
}
function set(object, key, value) {
  if (value === undefined) delete object[key];
  else object[key] = value;
  commit();
}
function textField(object, key, label, config) {
  return input(label, object[key], (value) => set(object, key, value), { maxLength: 100, ...config });
}
function numberField(object, key, label, min, max, step = 1, optional = false) {
  return input(label, object[key], (value) => set(object, key, value),
    { type: 'number', min, max, step, optional, read: () => object[key] });
}
function choice(object, key, label, choices, fallback) {
  return field(label, select(object[key] ?? fallback, choices, (value) => set(object, key, value || undefined)));
}
function section(label, ...nodes) { return el('fieldset', 'section', el('legend', '', label), ...nodes); }
function grid(...nodes) { return el('div', 'field-grid', ...nodes); }
function toolbar(...nodes) { return el('div', 'toolbar', ...nodes); }
function segments(label, choices, current, onPick) {
  const node = el('div', 'segments', ...choices.map(([key, value]) =>
    button(value, () => onPick(key), '', key === current)));
  node.setAttribute('aria-label', label);
  node.setAttribute('role', 'group');
  return node;
}
function row(title, detail, art, active, action) {
  return button([art, el('span', '', liveText('strong', '', title), liveText('small', '', detail))].filter(Boolean),
    action, 'list-row' + (art ? '' : ' text-row'), active);
}
function rail(title, rows, add) {
  return el('aside', 'rail', el('div', 'panel-head', el('h2', '', title), el('span', '', format(rows.length))),
    el('div', 'list', ...rows), ...(add ? [add] : []));
}
function inspector(...fields) {
  return el('section', 'inspector', el('div', 'panel-head', el('h2', '', 'Inspector')), ...fields);
}
function preview(title, description, art, controls, footer, className = '') {
  return el('section', 'viewport', el('header', 'viewport-header',
    el('div', '', liveText('h1', '', title), liveText('p', '', description)), ...(controls ? [controls] : [])),
  el('div', 'preview ' + className, art), el('div', 'readout toolbar', ...footer));
}
function workbench(left, center, right, className = '') {
  return el('div', 'workbench ' + className, left, center, right);
}
function report(message, error = false) {
  status.textContent = message;
  status.dataset.error = error;
}
function updateSaveControls() {
  const dirty = byId('dirty');
  dirty.dataset.dirty = changed;
  dirty.title = changed ? 'Unsaved edits' : 'No unsaved edits';
  dirty.setAttribute('aria-label', dirty.title);
  save.disabled = !changed || saving;
  reset.disabled = saving || !draft;
}
function commit() {
  if (draft?.ZONES?.[zoneId]?.rounds) {
    draft.ROUNDS = clone(draft.ZONES[Object.keys(draft.ZONES)[0]].rounds);
  }
  changed = JSON.stringify(draft) !== JSON.stringify(savedData) ||
    JSON.stringify(assets.mobs.manifest) !== JSON.stringify(savedMobs);
  try {
    if (changed) {
      localStorage.setItem(GAME_DRAFT_KEY, JSON.stringify(draft));
      localStorage.setItem(MOB_DRAFT_KEY, JSON.stringify(assets.mobs.manifest));
      localStorage.setItem(GAME_BASE_KEY, JSON.stringify(savedData));
      localStorage.setItem(MOB_BASE_KEY, JSON.stringify(savedMobs));
    } else {
      localStorage.removeItem(GAME_DRAFT_KEY);
      localStorage.removeItem(MOB_DRAFT_KEY);
      localStorage.removeItem(GAME_BASE_KEY);
      localStorage.removeItem(MOB_BASE_KEY);
    }
    report(changed ? unsavedMessage : 'Synced with game');
  } catch {
    report('Draft storage is unavailable. Save to Game to keep your edits.', true);
  }
  updateSaveControls();
  labels = labels.filter((entry) => {
    if (typeof entry === 'function') { entry(); return true; }
    if (!entry.node.isConnected) return false;
    entry.update();
    return true;
  });
}

function animate(draw, multiplier = () => 1) {
  let previous;
  function tick(time) {
    const dt = previous === undefined ? 0 : Math.min(.05, (time - previous) / 1000);
    previous = time;
    if (playing) elapsed += dt * GAME_TIME_SCALE * multiplier();
    draw(elapsed, dt);
    frameId = requestAnimationFrame(tick);
  }
  frameId = requestAnimationFrame(tick);
}

function setupZoom(sectionKey, art) {
  const z = zoomState[sectionKey];
  art.classList.add('zoom-canvas');
  art.style.width = art.width + 'px';
  const clampZ = (v) => Math.max(z.min, Math.min(z.max, v));
  const slider = el('input');
  slider.type = 'range';
  slider.min = z.min;
  slider.max = z.max;
  slider.step = 0.05;
  slider.value = z.target;
  slider.setAttribute('aria-label', 'Zoom level');
  const readout = button(z.target.toFixed(2) + '×', () => {
    z.target = z.def;
    z.tx = 0;
    z.ty = 0;
    sync();
  }, 'zoom-val');
  readout.title = 'Click to reset zoom and center (scroll to zoom, drag to pan)';
  const sync = () => {
    slider.value = z.target.toFixed(2);
    readout.textContent = z.target.toFixed(2) + '×';
  };
  const setTarget = (next) => {
    z.target = Math.round(clampZ(next) * 100) / 100;
    sync();
  };
  slider.addEventListener('input', () => setTarget(slider.valueAsNumber));
  const outBtn = button('−', () => setTarget(z.target / 1.2));
  const inBtn = button('+', () => setTarget(z.target * 1.2));
  outBtn.setAttribute('aria-label', 'Zoom out');
  inBtn.setAttribute('aria-label', 'Zoom in');
  const control = el('div', 'zoom-bar', outBtn, slider, inBtn, readout);

  const applyTransform = () => {
    art.style.transform = `translate(${z.panX.toFixed(2)}px, ${z.panY.toFixed(2)}px) scale(${z.current.toFixed(4)})`;
  };
  applyTransform();

  const step = (dt) => {
    const k = reducedMotion.matches || dt <= 0 ? 1 : 1 - Math.exp(-dt * 16);
    z.current += (z.target - z.current) * k;
    z.panX += (z.tx - z.panX) * k;
    z.panY += (z.ty - z.panY) * k;
    if (Math.abs(z.target - z.current) < 0.0005) z.current = z.target;
    if (Math.abs(z.tx - z.panX) < 0.05) z.panX = z.tx;
    if (Math.abs(z.ty - z.panY) < 0.05) z.panY = z.ty;
    applyTransform();
  };

  const attachStage = (viewportEl) => {
    const stage = viewportEl.querySelector('.preview');
    if (!stage) return viewportEl;
    stage.classList.add('zoomable');
    stage.addEventListener('wheel', (event) => {
      event.preventDefault();
      const factor = Math.exp(-event.deltaY * 0.0018);
      setTarget(z.target * factor);
    }, { passive: false });
    stage.addEventListener('dblclick', () => {
      z.target = z.def;
      z.tx = 0;
      z.ty = 0;
      sync();
    });
    let drag = null;
    stage.addEventListener('pointerdown', (event) => {
      if (event.button !== 0) return;
      drag = { id: event.pointerId, x: event.clientX, y: event.clientY, sx: z.tx, sy: z.ty };
      stage.setPointerCapture(event.pointerId);
      stage.classList.add('dragging');
    });
    stage.addEventListener('pointermove', (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      z.tx = clamp(drag.sx + (event.clientX - drag.x), -420, 420);
      z.ty = clamp(drag.sy + (event.clientY - drag.y), -420, 420);
    });
    const endDrag = (event) => {
      if (!drag || event.pointerId !== drag.id) return;
      drag = null;
      stage.classList.remove('dragging');
    };
    stage.addEventListener('pointerup', endDrag);
    stage.addEventListener('pointercancel', endDrag);
    return viewportEl;
  };
  return { control, step, attachStage };
}
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
function playback() {
  const label = () => playing ? 'Pause' : 'Play';
  const node = button(label(), () => {
    playing = !playing;
    node.textContent = label();
  });
  return node;
}
function restartPreview(action) {
  return () => { elapsed = 0; action(); render(); };
}
function unique(prefix, exists) {
  let id = prefix;
  for (let index = 2; exists(id); index++) id = prefix + index;
  return id;
}

function unitStats(unit) {
  return grid(numberField(unit, 'hp', 'HP', 1, 1000000),
    numberField(unit, 'rate', 'Speed rate', .05, 10, .01),
    numberField(unit, 'def', 'Defense', 0, 1, .01),
    numberField(unit, 'res', 'Resistance', 0, 1, .01));
}

function collectFolders(items, getFolder) {
  return [...new Set(items.map((item) => folderName(getFolder(item))).filter(Boolean))].sort(byText);
}

function syncSelectOptions(node, choices, value) {
  node.replaceChildren(...choices.map(([id, label]) => {
    const option = el('option', '', label);
    option.value = id;
    return option;
  }));
  node.value = choices.some(([id]) => id === value) ? value : choices[0][0];
  return node.value;
}

function syncDatalist(node, folders) {
  node.replaceChildren(...folders.map((name) => {
    const option = el('option');
    option.value = name;
    return option;
  }));
}

function folderField(object, key, datalistId, onUpdate) {
  const node = el('input');
  node.type = 'text';
  node.maxLength = 48;
  node.placeholder = 'Unfiled (type or pick folder)';
  node.setAttribute('list', datalistId);
  node.value = object[key] ?? '';
  node.addEventListener('input', () => {
    const trimmed = node.value.trim();
    if (trimmed) object[key] = trimmed;
    else delete object[key];
    commit();
    onUpdate?.();
  });
  node.addEventListener('blur', () => {
    node.value = object[key] ?? '';
  });
  return field('Folder', node);
}

function groupItemsByFolder(items, getFolder) {
  const groups = new Map();
  for (const item of items) {
    const folder = folderName(getFolder(item));
    if (!groups.has(folder)) groups.set(folder, []);
    groups.get(folder).push(item);
  }
  const names = [...groups.keys()].filter(Boolean).sort(byText);
  if (groups.has('')) names.push('');
  return names.map((name) => ({ key: name || '__unfiled__', label: name || 'Unfiled', items: groups.get(name) }));
}

function filterAndSort(items, state, { getSearch, getFolder, extraFilter, compare }) {
  const query = state.q.trim().toLowerCase();
  const filtered = items.filter((item) => {
    const folder = folderName(getFolder(item));
    if (state.folder === '__unfiled__' && folder) return false;
    if (state.folder !== 'all' && state.folder !== '__unfiled__' && folder !== state.folder) return false;
    if (extraFilter && state.extra !== 'all' && !extraFilter.match(item, state.extra)) return false;
    if (query && !getSearch(item).toLowerCase().includes(query)) return false;
    return true;
  });
  if (state.sort === 'manual') return filtered;
  return filtered.slice().sort((a, b) => compare(state.sort, a, b) || a.order - b.order);
}

function reorderButtons(list, index, onMove, labelsPair = ['↑ Move Up', '↓ Move Down']) {
  const up = button(labelsPair[0], () => {
    [list[index - 1], list[index]] = [list[index], list[index - 1]];
    onMove(index - 1);
  });
  const down = button(labelsPair[1], () => {
    [list[index + 1], list[index]] = [list[index], list[index + 1]];
    onMove(index + 1);
  });
  up.disabled = index <= 0;
  down.disabled = index >= list.length - 1;
  return el('div', 'order-row', up, down);
}

function organizerRail({ title, sectionKey, items, getSearch, getFolder, extraFilter,
  sortChoices, compare, renderRow, add, onListRefresh }) {
  const state = org[sectionKey];
  const datalistId = 'folders-' + sectionKey.toLowerCase();
  const datalist = el('datalist');
  datalist.id = datalistId;
  const count = el('span', '', format(items.length));
  const search = el('input');
  search.type = 'search';
  search.placeholder = 'Search ' + title.toLowerCase() + '…';
  search.setAttribute('aria-label', 'Search ' + title);
  search.value = state.q;
  const folderSelect = el('select');
  folderSelect.setAttribute('aria-label', 'Filter ' + title + ' by folder');
  let extraSelect = null;
  if (extraFilter) {
    extraSelect = select(state.extra, extraFilter.choices, (value) => { state.extra = value; refresh(); });
    extraSelect.setAttribute('aria-label', extraFilter.label);
  }
  const sortSelect = select(state.sort, sortChoices, (value) => { state.sort = value; refresh(); });
  sortSelect.setAttribute('aria-label', 'Sort ' + title);
  const groupBtn = button('Folders', () => {
    state.grouped = !state.grouped;
    groupBtn.setAttribute('aria-pressed', state.grouped);
    refresh();
  }, '', state.grouped);
  groupBtn.title = 'Group by folders';
  const clearBtn = button('Clear filters', () => {
    state.q = '';
    state.folder = 'all';
    state.extra = 'all';
    state.sort = 'manual';
    search.value = '';
    sortSelect.value = 'manual';
    if (extraSelect) extraSelect.value = 'all';
    refresh();
  }, 'org-clear');
  const listNode = el('div', 'list');

  search.addEventListener('input', () => { state.q = search.value; refresh(); });
  folderSelect.addEventListener('change', () => { state.folder = folderSelect.value; refresh(); });

  function refresh() {
    const folders = collectFolders(items, getFolder);
    syncDatalist(datalist, folders);
    const folderChoices = [['all', 'All folders'], ['__unfiled__', 'Unfiled'], ...folders.map((name) => [name, name])];
    state.folder = syncSelectOptions(folderSelect, folderChoices, state.folder);
    const shown = filterAndSort(items, state, { getSearch, getFolder, extraFilter, compare });
    count.textContent = shown.length === items.length ? format(items.length) : format(shown.length) + ' / ' + format(items.length);
    const activeFilters = Boolean(state.q.trim() || state.folder !== 'all' ||
      (extraFilter && state.extra !== 'all') || state.sort !== 'manual');
    clearBtn.hidden = !activeFilters;
    onListRefresh?.();
    listNode.classList.toggle('is-grouped', state.grouped);
    if (!shown.length) {
      listNode.replaceChildren(el('p', 'empty-note', 'No matching items.'));
      return;
    }
    if (!state.grouped) {
      listNode.replaceChildren(...shown.map(renderRow));
      return;
    }
    const groups = groupItemsByFolder(shown, getFolder).map((group) => {
      const collapsed = Boolean(state.collapsed[group.key]);
      const head = button([el('strong', '', (collapsed ? '▸ ' : '▾ ') + group.label), el('span', '', format(group.items.length))], () => {
        state.collapsed[group.key] = !collapsed;
        refresh();
      }, 'folder-head');
      head.setAttribute('aria-expanded', String(!collapsed));
      const body = el('div', 'folder-items', ...group.items.map(renderRow));
      body.hidden = collapsed;
      return el('div', 'folder-group', head, body);
    });
    listNode.replaceChildren(...groups);
  }

  refresh();
  const filtersRow = el('div', 'org-grid' + (extraSelect ? '' : ' single'),
    folderSelect, ...(extraSelect ? [extraSelect] : []));
  const bar = el('div', 'org-bar', search, filtersRow, el('div', 'org-row', sortSelect, groupBtn), clearBtn);
  const aside = el('aside', 'rail', el('div', 'panel-head', el('h2', '', title), count),
    bar, datalist, listNode, ...(add ? [add] : []));
  return { aside, datalistId, refresh };
}

function heroesTab() {
  const heroes = draft.HEROES;
  const hero = heroes[heroIndex];
  const entries = heroes.map((unit, index) => ({ unit, index, order: index }));
  const add = button('+ New Hero', () => {
    const index = heroes.length;
    const id = unique('hero_', (key) => heroes.some((unit) => unit.id === key));
    const allSkills = Object.entries(draft.ABILITIES)
      .filter(([key, move]) => !['attack', 'defend'].includes(key) && !move.cost)
      .map(([key]) => key);
    heroes.push({ ...clone(hero), id, name: 'New Hero', x: 168 + (index % 3) * 36,
      y: 188 + index * 14, skills: allSkills, souls: [], commands: ['attack', 'defend', ...allSkills] });
    heroIndex = index;
    commit();
    render();
  }, 'add');
  add.disabled = heroes.length >= 12;
  const heroPortraits = [];
  const renderHeroPortrait = (unit) => {
    const port = canvas(44, 44, unit.name);
    if (assets.heroRig?.parts) drawHeroPortrait(port, assets.heroRig.parts, unit, { bottomAlign: false, pad: 3 });
    heroPortraits.push({ port, unit });
    return port;
  };
  const roster = organizerRail({
    title: 'Party roster',
    sectionKey: 'Heroes',
    items: entries,
    getFolder: ({ unit }) => unit.folder,
    getSearch: ({ unit }) => [unit.name, unit.job, unit.id, unit.row, unit.folder,
      ...unit.skills, ...unit.souls].filter(Boolean).join(' '),
    extraFilter: {
      label: 'Filter heroes by row',
      choices: [['all', 'All rows'], ['Front', 'Front row'], ['Back', 'Back row']],
      match: ({ unit }, value) => unit.row === value,
    },
    sortChoices: [
      ['manual', 'Sort: Manual order'],
      ['name-asc', 'Sort: Name A–Z'],
      ['name-desc', 'Sort: Name Z–A'],
      ['hp-desc', 'Sort: Highest HP'],
      ['atk-desc', 'Sort: Highest Attack'],
      ['mag-desc', 'Sort: Highest Magic'],
      ['rate-desc', 'Sort: Fastest'],
      ['folder', 'Sort: Folder'],
    ],
    compare: (mode, a, b) => {
      if (mode === 'name-asc') return byText(a.unit.name, b.unit.name);
      if (mode === 'name-desc') return byText(b.unit.name, a.unit.name);
      if (mode === 'hp-desc') return b.unit.hp - a.unit.hp;
      if (mode === 'atk-desc') return b.unit.attack - a.unit.attack;
      if (mode === 'mag-desc') return b.unit.magic - a.unit.magic;
      if (mode === 'rate-desc') return b.unit.rate - a.unit.rate;
      if (mode === 'folder') return byText(folderName(a.unit.folder) || '\uffff', folderName(b.unit.folder) || '\uffff') || byText(a.unit.name, b.unit.name);
      return 0;
    },
    onListRefresh: () => { heroPortraits.length = 0; },
    renderRow: ({ unit, index }) => row(() => unit.name, () =>
      withFolder(unit.folder, unit.job + ' · ' + format(unit.hp) + ' HP / ' + unit.attack + ' ATK / ' + unit.magic + ' MAG'),
    renderHeroPortrait(unit), index === heroIndex, restartPreview(() => { heroIndex = index; })),
    add,
  });
  labels.push(() => {
    if (!assets.heroRig?.parts) return;
    for (const entry of heroPortraits) drawHeroPortrait(entry.port, assets.heroRig.parts, entry.unit, { bottomAlign: false, pad: 3 });
  });
  if (!Object.hasOwn(heroPoseNames, pose)) pose = 'idle';
  const art = canvas(148, 108, 'Chronicle-48 modular hero preview', 1);
  const heroZoom = setupZoom('Heroes', art);
  const painter = new Renderer(art, assets);
  const play = playback();
  const controls = toolbar(field('Pose', select(pose, options(heroPoseNames), (value) => {
    pose = value;
    elapsed = 0;
    playing = !reducedMotion.matches;
    play.textContent = playing ? 'Pause' : 'Play';
  })), heroZoom.control, play);
  const useHeroRig = Boolean(assets.heroRig?.manifest && assets.heroRig?.parts);
  animate((time, dt) => {
    heroZoom.step(dt);
    const realTime = time / GAME_TIME_SCALE;
    const duration = HERO_CLIP_DURATIONS[pose] ?? 1.5;
    const loop = heroLoopingClips.has(pose);
    const clipTime = loop ? (realTime % duration) : (pose === 'ko' ? Math.min(realTime, duration) : (realTime % (duration + 0.35)));
    painter.ctx.clearRect(0, 0, art.width, art.height);
    if (useHeroRig) {
      painter.drawHeroRig(hero, { now: time }, 78, 86, { name: pose, time: Math.min(clipTime, duration), phase: 0 }, true);
      if (painter.pendingHeroGlow) {
        painter.ctx.save();
        painter.ctx.globalCompositeOperation = 'lighter';
        painter.ctx.drawImage(painter.pendingHeroGlow.canvas, painter.pendingHeroGlow.x, painter.pendingHeroGlow.y);
        painter.ctx.restore();
      }
    } else {
      painter.drawDoll(hero, null, 74, 80, 'idle_0');
    }
  });
  const assign = (isSoul) => Object.entries(draft.ABILITIES)
    .filter(([key, move]) => !['attack', 'defend'].includes(key) && Boolean(move.cost) === isSoul)
    .map(([key, move]) => {
      const assigned = isSoul ? hero.souls : hero.skills;
      return check(move.name, assigned.includes(key), (on) => {
        if (on) assigned.push(key);
        else assigned.splice(assigned.indexOf(key), 1);
        commit();
      });
    });
  const removeHero = button('Remove Hero', () => {
    heroes.splice(heroIndex, 1);
    heroIndex = Math.min(heroIndex, heroes.length - 1);
    commit();
    render();
  }, 'muted-action');
  removeHero.disabled = heroes.length <= 1;
  return workbench(roster.aside,
    heroZoom.attachStage(preview(() => hero.name, () => withFolder(hero.folder, hero.job + ' · ' + hero.row + ' row'), art, controls, [
      liveText('span', 'note', () => hero.id),
      liveText('span', 'note', () => hero.skills.length + ' skills · ' + hero.souls.length + ' Soul Breaks'),
    ])),
    inspector(section('Identity', textField(hero, 'name', 'Name'), textField(hero, 'job', 'Job'),
      folderField(hero, 'folder', roster.datalistId, roster.refresh),
      choice(hero, 'row', 'Row', options(['Front', 'Back'])),
      reorderButtons(heroes, heroIndex, (next) => { heroIndex = next; commit(); render(); }),
      removeHero),
    section('Combat stats', unitStats(hero), grid(numberField(hero, 'attack', 'Attack', 0, 100000),
      numberField(hero, 'magic', 'Magic', 0, 100000))),
    section('Gear', ...Object.entries(DOLL_CATALOG).map(([key, pieces]) =>
      choice(hero.loadout, key, slots[key].replace(/s$/, ''), pieces.map(({ id, label }) => [id, label])))),
    section('Skills', el('div', 'check-grid', ...assign(false))),
    section('Soul Breaks', el('div', 'check-grid', ...assign(true)))));
}

function monstersTab() {
  const templates = draft.ENEMY_TEMPLATES;
  if (!Object.hasOwn(templates, mobId)) mobId = Object.keys(templates)[0];
  const monster = templates[mobId];
  const rig = assets.mobs.manifest[monster.sprite];
  if (!Object.hasOwn(rig.clips, clip)) clip = rig.clips.idle ? 'idle' : Object.keys(rig.clips)[0];
  const selected = rig.clips[clip];
  bone = rig.layers.includes(bone) ? bone : rig.layers[0];
  const thumbnails = [];
  const entries = Object.entries(templates).map(([key, unit], order) => ({ key, unit, order }));
  const roster = organizerRail({
    title: 'Monsters',
    sectionKey: 'Monsters',
    items: entries,
    getFolder: ({ unit }) => unit.folder,
    getSearch: ({ key, unit }) => [key, unit.name, unit.level, unit.sprite, unit.folder,
      ...unit.weak, ...unit.resist, unit.boss ? 'boss' : 'regular'].filter(Boolean).join(' '),
    extraFilter: {
      label: 'Filter monsters by type',
      choices: [['all', 'All types'], ['boss', 'Bosses'], ['regular', 'Regular']],
      match: ({ unit }, value) => value === 'boss' ? Boolean(unit.boss) : !unit.boss,
    },
    sortChoices: [
      ['manual', 'Sort: Manual order'],
      ['name-asc', 'Sort: Name A–Z'],
      ['name-desc', 'Sort: Name Z–A'],
      ['hp-desc', 'Sort: Highest HP'],
      ['rate-desc', 'Sort: Fastest'],
      ['boss-first', 'Sort: Bosses first'],
      ['folder', 'Sort: Folder'],
    ],
    compare: (mode, a, b) => {
      if (mode === 'name-asc') return byText(a.unit.name, b.unit.name);
      if (mode === 'name-desc') return byText(b.unit.name, a.unit.name);
      if (mode === 'hp-desc') return b.unit.hp - a.unit.hp;
      if (mode === 'rate-desc') return b.unit.rate - a.unit.rate;
      if (mode === 'boss-first') return Number(Boolean(b.unit.boss)) - Number(Boolean(a.unit.boss));
      if (mode === 'folder') return byText(folderName(a.unit.folder) || '\uffff', folderName(b.unit.folder) || '\uffff') || byText(a.unit.name, b.unit.name);
      return 0;
    },
    onListRefresh: () => { thumbnails.length = 0; },
    renderRow: ({ key, unit }) => {
      const art = canvas(48, 48, unit.name);
      const painter = new Renderer(art, assets);
      thumbnails.push({ art, painter, unit });
      return row(() => unit.name, () => withFolder(unit.folder, (unit.level ? unit.level + ' · ' : '') + format(unit.hp) + ' HP · ' + (listText(unit.weak) || 'No weakness')),
        art, key === mobId, restartPreview(() => { mobId = key; visible = {}; }));
    },
  });
  const art = canvas(184, 184, 'Bone-rigged monster preview', 1);
  const mobZoom = setupZoom('Monsters', art);
  const painter = new Renderer(art, assets);
  const timeline = el('input');
  timeline.type = 'range';
  timeline.min = 0;
  timeline.max = 100;
  timeline.step = .1;
  timeline.value = 0;
  const stamp = el('output', '', '0.00 s');
  const play = playback();
  timeline.addEventListener('input', () => {
    playing = false;
    play.textContent = 'Play';
    elapsed = timeline.valueAsNumber / 100 * selected.duration;
  });
  const speedRange = el('input');
  speedRange.type = 'range';
  speedRange.min = .25;
  speedRange.max = 2.5;
  speedRange.step = .25;
  speedRange.value = speed;
  const speedLabel = el('output', '', speed.toFixed(2) + '×');
  speedRange.addEventListener('input', () => {
    speed = speedRange.valueAsNumber;
    speedLabel.textContent = speed.toFixed(2) + '×';
  });
  const drawRig = (context, unit, name, time, miniature = false) => {
    const cfg = assets.mobs.manifest[unit.sprite];
    const [width, height] = cfg.size;
    const { ctx, canvas: target } = context;
    ctx.clearRect(0, 0, target.width, target.height);
    const ratio = miniature ? Math.min(1, 40 / width, 40 / height) : 1;
    ctx.save();
    ctx.translate(
      Math.round((target.width - width * ratio) / 2),
      Math.round((target.height - height * ratio) / 2) + (miniature ? 0 : 2),
    );
    ctx.scale(ratio, ratio);
    if (
      !miniature && showEmbers && cfg.auraFx && assets.effects?.[cfg.auraFx.effect]
      && (!cfg.auraFx.clips || cfg.auraFx.clips.includes(name))
    ) {
      const aura = cfg.auraFx;
      const fx = assets.effects[aura.effect];
      const elapsedMs = ((time * 1000) % fx.duration + fx.duration) % fx.duration;
      const frame = fx.frames.find((f) => elapsedMs < f.until) ?? fx.frames[0];
      const ax = Math.round(Math.floor(width / 2) + (aura.offset?.[0] ?? 0) - fx.pivot[0]);
      const ay = Math.round(height + (aura.offset?.[1] ?? 0) - fx.pivot[1]);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = aura.alpha ?? 0.9;
      if (aura.additive) ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(fx.image, frame.x, frame.y, frame.w, frame.h, ax, ay, frame.w, frame.h);
      ctx.restore();
    }
    context.drawMobRig(unit, { now: time }, 0, 0, { clip: { name, time },
      visible: miniature ? undefined : visible, pivots: !miniature && showBones, embers: !miniature && showEmbers });
    ctx.restore();
  };
  animate((time, dt) => {
    mobZoom.step(dt);
    const duration = selected.duration;
    const position = selected.loop && playing ? time % duration : Math.min(time, duration);
    if (playing && !selected.loop && position >= duration) {
      playing = false;
      play.textContent = 'Play';
    }
    timeline.value = 100 * position / duration;
    stamp.value = position.toFixed(2) + ' / ' + duration.toFixed(2) + ' s';
    drawRig(painter, monster, clip, selected.loop && position === duration ? duration - .0001 : position);
    for (const entry of thumbnails) drawRig(entry.painter, entry.unit, 'idle', time, true);
  }, () => speed);
  play.addEventListener('click', () => {
    if (playing && !selected.loop && elapsed >= selected.duration) elapsed = 0;
  });

  const aiRows = monster.ai.map((key, index) => {
    const update = (action) => { action(); commit(); render(); };
    const moveSelect = select(key, Object.entries(draft.ENEMY_MOVES).map(([id, move]) => [id, move.name ?? id]),
      (value) => set(monster.ai, index, value));
    moveSelect.setAttribute('aria-label', 'AI move ' + (index + 1));
    const up = button('↑', () => update(() =>
      { [monster.ai[index - 1], monster.ai[index]] = [monster.ai[index], monster.ai[index - 1]]; }));
    const down = button('↓', () => update(() =>
      { [monster.ai[index + 1], monster.ai[index]] = [monster.ai[index], monster.ai[index + 1]]; }));
    const remove = button('×', () => update(() => monster.ai.splice(index, 1)));
    up.setAttribute('aria-label', 'Move AI action up');
    down.setAttribute('aria-label', 'Move AI action down');
    remove.setAttribute('aria-label', 'Remove AI action');
    up.disabled = index === 0;
    down.disabled = index === monster.ai.length - 1;
    remove.disabled = monster.ai.length === 1;
    return el('div', 'move-row', moveSelect, up, down, remove);
  });
  return workbench(roster.aside,
    mobZoom.attachStage(preview(() => monster.name, () => withFolder(monster.folder, monster.sprite), art,
      toolbar(field('Clip', select(clip, options(Object.keys(rig.clips)), (value) => {
        clip = value; elapsed = 0; render();
      })), mobZoom.control, play), [el('label', 'timeline', 'Timeline', timeline, stamp),
        el('label', '', 'Speed', speedRange, speedLabel)])),
    inspector(section('Monster', textField(monster, 'name', 'Name'),
      folderField(monster, 'folder', roster.datalistId, roster.refresh), unitStats(monster),
      numberField(monster, 'loot', 'Loot', 0, 999), check('Boss', monster.boss, (value) => { set(monster, 'boss', value); roster.refresh(); }),
      input('Weaknesses (comma-separated)', listText(monster.weak), (value) => set(monster, 'weak', parseList(value))),
      input('Resistances (comma-separated)', listText(monster.resist), (value) => set(monster, 'resist', parseList(value)))),
    section('AI move order', ...aiRows, button('+ Add Move', () => {
      monster.ai.push(Object.keys(draft.ENEMY_MOVES)[0]); commit(); render();
    })),
    section('Animation', numberField(selected, 'duration', 'Clip duration (seconds)', .05, 30, .01),
      check('Show bone pivots', showBones, (value) => { showBones = value; }),
      check('Show embers', showEmbers, (value) => { showEmbers = value; }),
      field('Selected layer', select(bone, rig.layers.map((key) => [key, humanize(key)]), (value) => {
        bone = value; render();
      })), grid(...['X', 'Y'].map((axis, index) => numberField(rig.bones[bone].pivot, index, 'Pivot ' + axis, -256, 512, .1)))),
    section('Layer visibility', ...rig.layers.map((key) => check(humanize(key), visible[key] !== false,
      (value) => { visible[key] = value; })))));
}
const skillFilters = ['All', 'Hero Skills', 'Soul Breaks', 'Enemy Moves'];
const moveKinds = ['damage', 'magic', 'heal', 'buff', 'guard'];

function skillsTab() {
  const entries = [
    ...Object.entries(draft.ABILITIES).map(([key, move]) => ({ key, move, id: 'hero:' + key,
      group: move.cost ? 'Soul Breaks' : 'Hero Skills' })),
    ...Object.entries(draft.ENEMY_MOVES).map(([key, move]) => ({ key, move, id: 'enemy:' + key, group: 'Enemy Moves' })),
  ].filter(({ group }) => filter === 'All' || group === filter).map((entry, order) => ({ ...entry, order }));
  const current = entries.find(({ id }) => id === skillKey) ?? entries[0];
  const picker = segments('Skill filters', options(skillFilters), filter, (value) => {
    filter = value; elapsed = 0; render();
  });
  const add = button('+ New Skill', () => {
    const enemy = filter === 'Enemy Moves';
    const isSoul = filter === 'Soul Breaks';
    const key = enemy ? unique('New Enemy Move', (id) => Object.hasOwn(draft.ENEMY_MOVES, id))
      : unique(isSoul ? 'soul_break' : 'skill', (id) => Object.hasOwn(draft.ABILITIES, id));
    const catalog = enemy ? draft.ENEMY_MOVES : draft.ABILITIES;
    catalog[key] = { name: enemy ? key : isSoul ? 'New Soul Break' : 'New Skill',
      label: enemy ? 'Strike' : 'New Move', power: enemy ? 400 : 1.3, cast: .8, effect: 'sword-slash', sound: 'slash',
      ...(isSoul ? { cost: 100 } : { uses: 4 }) };
    if (!enemy) {
      for (const h of draft.HEROES) {
        const list = isSoul ? h.souls : h.skills;
        if (!list.includes(key)) list.push(key);
        h.commands = [...new Set(['attack', 'defend', ...h.skills, ...h.souls])];
      }
    }
    skillKey = (enemy ? 'enemy:' : 'hero:') + key;
    elapsed = 0;
    commit();
    render();
  }, 'add');
  const elemList = [...new Set(['Fire', 'Ice', 'Lightning', 'Wind',
    ...entries.flatMap(({ move }) => move.elements ?? [])])];
  const roster = organizerRail({
    title: 'Moves',
    sectionKey: 'Skills',
    items: entries,
    getFolder: ({ move }) => move.folder,
    getSearch: ({ key, move, group }) => [key, move.name, move.label, move.folder, group,
      moveKind(move), move.status, move.effect, ...(move.elements ?? [])].filter(Boolean).join(' '),
    extraFilter: {
      label: 'Filter moves by element',
      choices: [['all', 'All elements'], ['__none__', 'Non-elemental'], ...elemList.map((e) => [e, e])],
      match: ({ move }, value) => value === '__none__' ? !(move.elements?.length) : (move.elements ?? []).includes(value),
    },
    sortChoices: [
      ['manual', 'Sort: Manual order'],
      ['name-asc', 'Sort: Name A–Z'],
      ['name-desc', 'Sort: Name Z–A'],
      ['power-desc', 'Sort: Power / Heal'],
      ['cast-asc', 'Sort: Fastest cast'],
      ['folder', 'Sort: Folder'],
    ],
    compare: (mode, a, b) => {
      if (mode === 'name-asc') return byText(a.move.name ?? a.key, b.move.name ?? b.key);
      if (mode === 'name-desc') return byText(b.move.name ?? b.key, a.move.name ?? a.key);
      if (mode === 'power-desc') return (b.move.heal ?? b.move.power ?? 0) - (a.move.heal ?? a.move.power ?? 0);
      if (mode === 'cast-asc') return (a.move.cast ?? .74) - (b.move.cast ?? .74);
      if (mode === 'folder') return byText(folderName(a.move.folder) || '\uffff', folderName(b.move.folder) || '\uffff') || byText(a.move.name ?? a.key, b.move.name ?? b.key);
      return 0;
    },
    renderRow: ({ key, move, id, group }) =>
      row(() => move.name ?? key, () => {
        const value = moveKind(move) === 'heal' ? '+' + move.heal + ' HP' :
          ['damage', 'magic'].includes(moveKind(move)) ? move.power + (group === 'Enemy Moves' ? ' power' : '× power') : moveKind(move);
        const limit = move.cost ? move.cost + ' SB' : move.uses !== undefined ? move.uses + ' uses' : 'Unlimited';
        return withFolder(move.folder, value + ' · ' + limit);
      }, image(moveIcon(key, move)), id === current?.id, restartPreview(() => { skillKey = id; })),
    add,
  });
  const nav = el('div', 'subnav', picker);
  if (!current) return el('div', '', nav, roster.aside);
  skillKey = current.id;
  const { key, move, group } = current;
  const enemy = group === 'Enemy Moves';
  const soul = group === 'Soul Breaks';
  const basic = ['attack', 'defend'].includes(key);
  const art = canvas(320, 272, 'Pixel effect sprite sheet preview', 1);
  const fxZoom = setupZoom('Skills', art);
  const ctx = art.getContext('2d');
  const counter = el('output', '', 'No effect');
  const soundTest = button('Test Sound', () => { sound.unlock(); sound.play(move.sound); });
  soundTest.disabled = !move.sound;
  const replay = button('Replay', () => { elapsed = 0; playing = true; });
  animate((time, dt) => {
    fxZoom.step(dt);
    ctx.clearRect(0, 0, art.width, art.height);
    const sheet = assets.effects[move.effect];
    if (!sheet) { counter.value = 'No effect'; return; }
    const accel = getEffectAcceleration(move.effect);
    const ms = loopFx ? (time * 1000 * accel) % sheet.duration : Math.min(time * 1000 * accel, sheet.duration);
    const found = sheet.frames.findIndex(({ until }) => until >= ms);
    const index = found === -1 ? sheet.frames.length - 1 : found;
    const frame = sheet.frames[index];
    const fit = Math.min(1, art.width / frame.w, art.height / frame.h);
    const dw = Math.round(frame.w * fit);
    const dh = Math.round(frame.h * fit);
    const dx = Math.round((art.width - dw) / 2);
    const dy = Math.round((art.height - dh) / 2);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(sheet.image, frame.x, frame.y, frame.w, frame.h, dx, dy, dw, dh);
    if (bloomFx && 'filter' in ctx) {
      ctx.save();
      ctx.globalCompositeOperation = 'screen';
      ctx.imageSmoothingEnabled = true;
      ctx.globalAlpha = 0.34;
      ctx.filter = 'blur(3px) brightness(1.08) saturate(1.22)';
      ctx.drawImage(sheet.image, frame.x, frame.y, frame.w, frame.h, dx, dy, dw, dh);
      ctx.globalAlpha = 0.22;
      ctx.filter = 'blur(9px) brightness(1.14) saturate(1.34)';
      ctx.drawImage(sheet.image, frame.x, frame.y, frame.w, frame.h, dx, dy, dw, dh);
      ctx.restore();
    }
    const realDur = (sheet.duration / (1000 * accel * GAME_TIME_SCALE)).toFixed(2);
    counter.value = 'Frame ' + (index + 1) + ' / ' + sheet.frames.length + ' · ' + realDur + 's';
  });
  const changeCategory = (value) => {
    if (value === 'soul') {
      delete move.uses;
      move.cost = 100;
    } else {
      delete move.cost;
      move.uses = 4;
    }
    for (const hero of draft.HEROES) {
      const source = value === 'soul' ? hero.skills : hero.souls;
      const target = value === 'soul' ? hero.souls : hero.skills;
      if (source.includes(key)) target.push(...source.splice(source.indexOf(key), 1));
    }
    filter = value === 'soul' ? 'Soul Breaks' : 'Hero Skills';
    commit();
    render();
  };
  const kind = moveKind(move);
  const targets = kind === 'guard' ? ['self'] :
    ['heal', 'buff'].includes(kind) ? ['ally', 'party', 'self'] : ['enemy', 'allEnemies'];
  const kindField = field('Kind', select(kind, options(moveKinds), (value) => {
    move.kind = value;
    delete move.magic;
    delete move.party;
    move.target = ['heal', 'buff'].includes(value) ? 'ally' : value === 'guard' ? 'self' : 'enemy';
    if (value === 'heal') move.heal ??= 800;
    if (value === 'damage' || value === 'magic') move.power ??= enemy ? 400 : 1;
    commit();
    render();
  }));
  const targetField = field('Target', select(move.target ?? (kind === 'guard' ? 'self' :
    ['heal', 'buff'].includes(kind) ? 'ally' : move.party ? 'allEnemies' : 'enemy'), options(targets), (value) => {
    delete move.party;
    set(move, 'target', value);
  }));
  const castField = input('Cast time (seconds)', move.cast ?? (key === 'Inferno Breath' ? 3.2 : .74),
    (value) => set(move, 'cast', value), { type: 'number', min: .05, max: 30, step: .01,
      read: () => move.cast ?? (key === 'Inferno Breath' ? 3.2 : .74) });
  const assetChoice = (key, label, available, onChange) => field(label,
    select(move[key] ?? '', [['', 'None'], ...options(available)], (value) => {
      elapsed = 0;
      playing = !reducedMotion.matches;
      set(move, key, value || undefined);
      onChange?.();
    }));
  const removeMove = button('Delete Move', () => {
    if (enemy) {
      delete draft.ENEMY_MOVES[key];
      const fallback = Object.keys(draft.ENEMY_MOVES)[0];
      for (const mob of Object.values(draft.ENEMY_TEMPLATES)) {
        mob.ai = mob.ai.filter((m) => m !== key);
        if (!mob.ai.length && fallback) mob.ai.push(fallback);
      }
    } else {
      delete draft.ABILITIES[key];
      for (const h of draft.HEROES) {
        h.skills = h.skills.filter((s) => s !== key);
        h.souls = h.souls.filter((s) => s !== key);
        h.commands = [...new Set(['attack', 'defend', ...h.skills, ...h.souls])];
      }
    }
    skillKey = undefined;
    commit();
    render();
  }, 'muted-action');
  removeMove.disabled = basic || key === 'Inferno Breath' || (enemy && Object.keys(draft.ENEMY_MOVES).length <= 1);
  return el('div', '', nav, workbench(roster.aside,
    fxZoom.attachStage(preview(() => move.name ?? key, () => withFolder(move.folder, group + ' · ' + key), art, toolbar(fxZoom.control, replay, soundTest),
      [check('Loop', loopFx, (value) => { loopFx = value; }), check('Bloom', bloomFx, (value) => { bloomFx = value; }), counter])),
    inspector(section('Identity', input('Name', move.name ?? key, (value) => set(move, 'name', value), { maxLength: 100 }),
      textField(move, 'label', 'Short label', { maxLength: 48 }),
      folderField(move, 'folder', roster.datalistId, roster.refresh),
      ...(!enemy && !basic ? [field('Category', select(soul ? 'soul' : 'skill',
        [['skill', 'Hero Skill'], ['soul', 'Soul Break']], changeCategory))] : []),
      removeMove),
    section('Combat', grid(kindField, targetField),
      grid(kind === 'heal' ? numberField(move, 'heal', 'Heal', 0, 100000) :
        ['damage', 'magic'].includes(kind) ? numberField(move, 'power', 'Power', 0, 100000, .01) : el('span'),
      numberField(move, 'hits', 'Hits', 1, 30, 1, true)),
      grid(castField, basic ? field('Uses', el('span', 'note', 'Unlimited (basic action)')) :
        soul ? numberField(move, 'cost', 'Soul Break cost', 1, 300) :
          numberField(move, 'uses', 'Uses', 0, 999, 1, true)),
      input('Elements (comma-separated)', listText(move.elements ?? []), (value) => { set(move, 'elements', parseList(value)); roster.refresh(); }),
      grid(choice(move, 'status', 'Status', [['', 'None'], ...options(STATUS_NAMES)], ''),
        numberField(move, 'duration', 'Duration (seconds)', 0, 300, .01, true))),
    section('Effects', assetChoice('effect', 'VFX sheet', VFX), assetChoice('sound', 'Sound', SOUND_CUES,
      () => { soundTest.disabled = !move.sound; }))), 'with-subnav'));
}

function itemsTab() {
  const items = draft.ITEMS;
  const parts = Object.values(items);
  const selected = items[itemId] ?? parts[0];
  const entries = parts.map((item, order) => ({ item, order }));
  const add = button('+ Add Item', () => {
    const id = unique('item', (key) => Object.hasOwn(items, key));
    items[id] = { id, name: 'New Item', qty: 1, kind: 'heal', power: 100, desc: 'Restore HP to one ally.' };
    itemId = id;
    commit();
    render();
  }, 'add');
  const roster = organizerRail({
    title: 'Items',
    sectionKey: 'Items',
    items: entries,
    getFolder: ({ item }) => item.folder,
    getSearch: ({ item }) => [item.name, item.id, item.desc, item.kind, itemKinds[item.kind], item.folder].filter(Boolean).join(' '),
    extraFilter: {
      label: 'Filter items by effect kind',
      choices: [['all', 'All kinds'], ...options(itemKinds)],
      match: ({ item }, value) => item.kind === value,
    },
    sortChoices: [
      ['manual', 'Sort: Manual order'],
      ['name-asc', 'Sort: Name A–Z'],
      ['name-desc', 'Sort: Name Z–A'],
      ['qty-desc', 'Sort: Quantity'],
      ['power-desc', 'Sort: Power'],
      ['folder', 'Sort: Folder'],
    ],
    compare: (mode, a, b) => {
      if (mode === 'name-asc') return byText(a.item.name, b.item.name);
      if (mode === 'name-desc') return byText(b.item.name, a.item.name);
      if (mode === 'qty-desc') return b.item.qty - a.item.qty;
      if (mode === 'power-desc') return b.item.power - a.item.power;
      if (mode === 'folder') return byText(folderName(a.item.folder) || '\uffff', folderName(b.item.folder) || '\uffff') || byText(a.item.name, b.item.name);
      return 0;
    },
    renderRow: ({ item }) => row(() => item.name, () => withFolder(item.folder, item.qty + ' carried · ' + itemKinds[item.kind]),
      image(moveIcon('', { effect: 'heal' })), item === selected, () => { itemId = item.id; render(); }),
    add,
  });
  if (!selected) return roster.aside;
  const name = liveText('h1', '', () => selected.name);
  const detail = liveText('p', 'note', () => withFolder(selected.folder, itemKinds[selected.kind] + ' · ' + selected.qty + ' in the starting pouch'));
  const icon = image(moveIcon('', { effect: 'heal' }));
  icon.className = 'item-art';
  const removeItem = button('Delete Item', () => {
    delete items[selected.id];
    itemId = Object.keys(items)[0];
    commit();
    render();
  }, 'muted-action');
  return workbench(roster.aside,
    el('section', 'viewport', el('header', 'viewport-header', el('div', '', name, detail)),
      el('div', 'preview item-preview', icon), el('div', 'readout toolbar',
        liveText('span', '', () => selected.desc))),
    inspector(section('Item', textField(selected, 'name', 'Name'),
      folderField(selected, 'folder', roster.datalistId, roster.refresh),
      numberField(selected, 'qty', 'Quantity', 0, 999),
      field('Effect kind', select(selected.kind, options(itemKinds), (value) => {
        selected.kind = value;
        if (value === 'revive') selected.power = Math.min(100, selected.power);
        if (value === 'aegis') selected.power = Math.min(300, selected.power);
        commit(); render();
      })),
      numberField(selected, 'power', 'Power', 1, selected.kind === 'revive' ? 100 : selected.kind === 'aegis' ? 300 : 100000),
      textField(selected, 'desc', 'Description', { multiline: true, maxLength: 240 }), removeItem)), 'with-subnav');
}

function gearTab() {
  const menu = segments('Gear groups', [...options(slots), ['items', 'Items']], gear, (value) => { gear = value; render(); });
  const nav = el('div', 'subnav', menu);
  if (gear === 'items') return el('div', '', nav, itemsTab());
  draft.GEAR_FOLDERS ??= {};
  const doll = assets.doll;
  const [w, h] = gear === 'weapon' ? doll.manifest.weaponSize : doll.manifest.frameSize;
  const state = org.Gear;
  const datalistId = 'folders-gear-' + gear;
  const datalist = el('datalist');
  datalist.id = datalistId;
  const entries = DOLL_CATALOG[gear].map(({ id, label }, order) => ({
    id, label, order, key: gear + ':' + id,
    equipped: draft.HEROES.filter(({ loadout }) => loadout[gear] === id).map((hero) => hero.name),
  }));
  const getFolder = ({ key }) => draft.GEAR_FOLDERS[key] ?? '';
  const getSearch = ({ id, label, equipped, key }) => [id, label, ...equipped, getFolder({ key })].filter(Boolean).join(' ');
  const extraFilter = {
    label: 'Filter gear by equipped status',
    choices: [['all', 'All gear'], ['equipped', 'Equipped'], ['unequipped', 'Unequipped']],
    match: ({ equipped }, value) => value === 'equipped' ? equipped.length > 0 : equipped.length === 0,
  };
  const compare = (mode, a, b) => {
    if (mode === 'name-asc') return byText(a.label, b.label);
    if (mode === 'name-desc') return byText(b.label, a.label);
    if (mode === 'equipped-desc') return b.equipped.length - a.equipped.length || byText(a.label, b.label);
    if (mode === 'folder') return byText(folderName(getFolder(a)) || '\uffff', folderName(getFolder(b)) || '\uffff') || byText(a.label, b.label);
    return 0;
  };

  const count = el('span', '', format(entries.length));
  const search = el('input');
  search.type = 'search';
  search.placeholder = 'Search ' + slots[gear].toLowerCase() + '…';
  search.setAttribute('aria-label', 'Search ' + slots[gear]);
  search.value = state.q;
  const folderSelect = el('select');
  folderSelect.setAttribute('aria-label', 'Filter ' + slots[gear] + ' by folder');
  const statusSelect = select(state.extra, extraFilter.choices, (value) => { state.extra = value; refresh(); });
  statusSelect.setAttribute('aria-label', extraFilter.label);
  const sortSelect = select(state.sort, [
    ['manual', 'Sort: Default'],
    ['name-asc', 'Sort: Name A–Z'],
    ['name-desc', 'Sort: Name Z–A'],
    ['equipped-desc', 'Sort: Equipped first'],
    ['folder', 'Sort: Folder'],
  ], (value) => { state.sort = value; refresh(); });
  sortSelect.setAttribute('aria-label', 'Sort ' + slots[gear]);
  const groupBtn = button('Folders', () => {
    state.grouped = !state.grouped;
    groupBtn.setAttribute('aria-pressed', state.grouped);
    refresh();
  }, '', state.grouped);
  groupBtn.title = 'Group by folders';
  const clearBtn = button('Clear', () => {
    state.q = ''; state.folder = 'all'; state.extra = 'all'; state.sort = 'manual';
    search.value = ''; statusSelect.value = 'all'; sortSelect.value = 'manual';
    refresh();
  }, 'org-clear');
  const wrap = el('div', 'gallery-wrap');

  function syncFoldersUI() {
    const folders = collectFolders(entries, getFolder);
    syncDatalist(datalist, folders);
    const folderChoices = [['all', 'All folders'], ['__unfiled__', 'Unfiled'], ...folders.map((name) => [name, name])];
    state.folder = syncSelectOptions(folderSelect, folderChoices, state.folder);
  }

  function makeCard(entry) {
    const { id, label, equipped, key } = entry;
    let artNode;
    if (assets.heroRig?.parts) {
      if (id === 'none') {
        artNode = el('span', 'note', 'None');
      } else {
        const art = canvas(gear === 'weapon' ? 184 : 120, 120, label, 1);
        const drew = drawHeroGearPreview(art, assets.heroRig.parts, gear, id);
        if (!drew && doll[slots[gear].toLowerCase()]?.[id]) {
          const fallback = canvas(w, h, label, 3);
          fallback.getContext('2d').drawImage(doll[slots[gear].toLowerCase()][id], 0, 0, w, h, 0, 0, w, h);
          artNode = fallback;
        } else {
          artNode = art;
        }
      }
    } else {
      const art = canvas(w, h, label, 3);
      const sheet = doll[slots[gear].toLowerCase()][id];
      art.getContext('2d').drawImage(sheet, 0, 0, w, h, 0, 0, w, h);
      artNode = art;
    }
    const folderInput = el('input');
    folderInput.type = 'text';
    folderInput.maxLength = 48;
    folderInput.placeholder = 'Folder…';
    folderInput.setAttribute('list', datalistId);
    folderInput.setAttribute('aria-label', 'Folder for ' + label);
    folderInput.value = getFolder(entry);
    folderInput.addEventListener('input', () => {
      const trimmed = folderInput.value.trim();
      if (trimmed) draft.GEAR_FOLDERS[key] = trimmed;
      else delete draft.GEAR_FOLDERS[key];
      commit();
      syncFoldersUI();
    });
    folderInput.addEventListener('change', () => {
      folderInput.value = getFolder(entry);
      if (state.grouped || state.folder !== 'all' || state.sort === 'folder') refresh();
    });
    return el('figure', 'gear-card', el('div', 'gear-art', artNode), el('figcaption', '',
      el('strong', '', label), el('code', '', id),
      el('span', 'note', equipped.length ? equipped.join(' · ') : 'Unequipped'),
      el('div', 'gear-folder', folderInput)));
  }

  function refresh() {
    syncFoldersUI();
    const shown = filterAndSort(entries, state, { getSearch, getFolder, extraFilter, compare });
    count.textContent = shown.length === entries.length ? format(entries.length) : format(shown.length) + ' / ' + format(entries.length);
    clearBtn.hidden = !(state.q.trim() || state.folder !== 'all' || state.extra !== 'all' || state.sort !== 'manual');
    if (!shown.length) {
      wrap.replaceChildren(el('p', 'empty-note', 'No matching ' + slots[gear].toLowerCase() + '.'));
      return;
    }
    if (!state.grouped) {
      wrap.replaceChildren(el('div', 'gallery', ...shown.map(makeCard)));
      return;
    }
    const sections = groupItemsByFolder(shown, getFolder).map((group) => {
      const collapsed = Boolean(state.collapsed[gear + ':' + group.key]);
      const head = button([el('strong', '', (collapsed ? '▸ ' : '▾ ') + group.label), el('span', '', format(group.items.length))], () => {
        state.collapsed[gear + ':' + group.key] = !collapsed;
        refresh();
      }, 'folder-head');
      head.setAttribute('aria-expanded', String(!collapsed));
      const gridNode = el('div', 'gallery', ...group.items.map(makeCard));
      gridNode.hidden = collapsed;
      return el('div', 'folder-section', head, gridNode);
    });
    wrap.replaceChildren(...sections);
  }

  search.addEventListener('input', () => { state.q = search.value; refresh(); });
  folderSelect.addEventListener('change', () => { state.folder = folderSelect.value; refresh(); });
  refresh();

  return el('section', '', nav, datalist,
    el('header', 'gallery-head',
      el('div', 'gallery-head-title', el('h1', '', slots[gear]), count),
      el('div', 'org-inline', search, folderSelect, statusSelect, sortSelect, groupBtn, clearBtn)),
    wrap);
}

function newPlacement(index) {
  return { template: Object.keys(draft.ENEMY_TEMPLATES)[0], x: 58 + index % 3 * 28,
    y: 236 + Math.floor(index / 3) * 32, wideX: 96 + index % 3 * 48, wideY: 156 + Math.floor(index / 3) * 24 };
}

function roundsTab() {
  const zones = draft.ZONES;
  const zoneIds = Object.keys(zones);
  if (!Object.hasOwn(zones, zoneId)) zoneId = zoneIds[0];
  const zone = zones[zoneId];
  const rounds = zone.rounds;
  roundIndex = Math.min(roundIndex, rounds.length - 1);
  const round = rounds[roundIndex];
  placementIndex = Math.min(placementIndex, round.enemies.length - 1);
  const placement = round.enemies[placementIndex];
  const templates = draft.ENEMY_TEMPLATES;
  const selectPlacement = (index) => { placementIndex = index; render(); };
  const zonePicker = segments('Zones', zoneIds.map((id) => [id, zones[id].title]), zoneId, (value) => {
    zoneId = value;
    roundIndex = 0;
    placementIndex = 0;
    render();
  });
  const nav = el('div', 'subnav', zonePicker);
  const entries = rounds.map((data, index) => ({ data, index, order: index }));
  const addRound = button('+ Add Round', () => {
    const defaultStage = zoneId === 'forest' ? 'forest' : 'bridge';
    rounds.push({ name: 'New Round', stage: defaultStage, enemies: [newPlacement(0)] });
    roundIndex = rounds.length - 1;
    placementIndex = 0;
    commit(); render();
  }, 'add');
  addRound.disabled = rounds.length >= 30;
  const roster = organizerRail({
    title: zone.title + ' rounds',
    sectionKey: 'Rounds',
    items: entries,
    getFolder: ({ data }) => data.folder,
    getSearch: ({ data, index }) => ['R' + (index + 1), data.name, data.stage, stageNames[data.stage], data.folder,
      ...data.enemies.map((e) => templates[e.template]?.name ?? e.template)].filter(Boolean).join(' '),
    extraFilter: {
      label: 'Filter rounds by stage',
      choices: [['all', 'All stages'], ...options(stageNames)],
      match: ({ data }, value) => data.stage === value,
    },
    sortChoices: [
      ['manual', 'Sort: Round order'],
      ['name-asc', 'Sort: Name A–Z'],
      ['name-desc', 'Sort: Name Z–A'],
      ['enemies-desc', 'Sort: Most enemies'],
      ['folder', 'Sort: Folder'],
    ],
    compare: (mode, a, b) => {
      if (mode === 'name-asc') return byText(a.data.name, b.data.name);
      if (mode === 'name-desc') return byText(b.data.name, a.data.name);
      if (mode === 'enemies-desc') return b.data.enemies.length - a.data.enemies.length;
      if (mode === 'folder') return byText(folderName(a.data.folder) || '\uffff', folderName(b.data.folder) || '\uffff') || a.order - b.order;
      return 0;
    },
    renderRow: ({ data, index }) => row(() => 'R' + (index + 1) + ' · ' + data.name,
      () => withFolder(data.folder, (stageNames[data.stage] ?? data.stage) + ' · ' + data.enemies.length + (data.enemies.length === 1 ? ' enemy' : ' enemies')),
      null, index === roundIndex, () => { roundIndex = index; placementIndex = 0; render(); }),
    add: addRound,
  });
  const deleteRound = button('Delete Round', () => {
    rounds.splice(roundIndex, 1);
    roundIndex = Math.min(roundIndex, rounds.length - 1);
    placementIndex = 0;
    commit(); render();
  }, 'muted-action');
  deleteRound.disabled = rounds.length === 1;
  const addEnemy = button('+ Add Enemy', () => {
    round.enemies.push(newPlacement(round.enemies.length));
    placementIndex = round.enemies.length - 1;
    commit(); render();
  });
  addEnemy.disabled = round.enemies.length >= 12;
  const removeEnemy = button('Remove Enemy', () => {
    round.enemies.splice(placementIndex, 1);
    placementIndex = Math.min(placementIndex, round.enemies.length - 1);
    commit(); render();
  });
  removeEnemy.disabled = round.enemies.length === 1;
  const art = canvas(480, 270, 'Stage backdrop preview');
  art.style.width = '100%';
  art.style.height = 'auto';
  const stagePainter = new Renderer(art, assets);
  const ctx = stagePainter.ctx;
  const drawStageFrame = (time) => {
    ctx.clearRect(0, 0, 480, 270);
    ctx.imageSmoothingEnabled = false;
    if (round.stage === 'classic') {
      ctx.drawImage(assets.sprites.battle_bg_vertical, 0, 28, 270, 250, 0, 0, 480, 270);
    } else {
      const st = assets.stages[round.stage === 'forest' ? 'woodlands' : round.stage === 'bridge' ? 'citadel_bridge' : 'citadel_sanctum'];
      for (const k of ['sky', 'bg_far', 'bg_mid', 'ground']) {
        if (st?.[k]) ctx.drawImage(st[k], 0, 0, 480, 270);
      }
    }
    const sorted = round.enemies.map((unit, idx) => ({ unit, idx })).sort((a, b) => a.unit.wideY - b.unit.wideY);
    for (const { unit } of sorted) {
      const tpl = templates[unit.template];
      const rig = tpl ? assets.mobs.manifest[tpl.sprite] : null;
      if (rig) {
        const [mw, mh] = rig.size;
        const left = Math.round(unit.wideX - mw / 2);
        const top = Math.round(unit.wideY - mh);
        stagePainter.drawMobRig(tpl, { now: time }, left, top, { clip: { name: 'idle', time: time % (rig.clips.idle?.duration || 2) }, embers: true });
      }
    }
    if (round.stage !== 'classic') {
      const st = assets.stages[round.stage === 'forest' ? 'woodlands' : round.stage === 'bridge' ? 'citadel_bridge' : 'citadel_sanctum'];
      if (st?.fg_frame) ctx.drawImage(st.fg_frame, 0, 0, 480, 270);
    }
  };
  animate((time) => drawStageFrame(time));
  const stage = el('div', 'stage-picture', art);
  const markers = round.enemies.map((unit, index) => {
    const marker = button(String(index + 1), () => selectPlacement(index), 'marker', index === placementIndex);
    const position = () => {
      marker.style.left = unit.wideX / 480 * 100 + '%';
      marker.style.top = unit.wideY / 270 * 100 + '%';
      marker.title = templates[unit.template].name + ' · ' + unit.wideX + ', ' + unit.wideY;
      marker.setAttribute('aria-label', 'Enemy ' + (index + 1) + ': ' + templates[unit.template].name);
    };
    position();
    labels.push(position);
    return marker;
  });
  stage.append(...markers);
  return el('div', '', nav, workbench(roster.aside,
    preview(() => round.name, () => withFolder(round.folder, zone.title + ' · Round ' + (roundIndex + 1) + ' · ' + (stageNames[round.stage] ?? round.stage)),
      stage, null, [liveText('span', 'note', () => templates[placement.template].name + ' · ' +
        format(placement.hp ?? templates[placement.template].hp) + ' HP')], 'stage-preview'),
    inspector(section('Round', textField(round, 'name', 'Name'),
      folderField(round, 'folder', roster.datalistId, roster.refresh),
      field('Stage backdrop', select(round.stage, options(stageNames), (value) => { set(round, 'stage', value); render(); })),
      reorderButtons(rounds, roundIndex, (next) => { roundIndex = next; commit(); render(); }, ['↑ Earlier', '↓ Later']),
      deleteRound),
    section('Enemy lineup', field('Enemy slot', select(String(placementIndex), round.enemies.map((unit, index) =>
      [String(index), (index + 1) + ' · ' + templates[unit.template].name]), (index) => selectPlacement(Number(index)))),
    field('Monster template', select(placement.template, Object.entries(templates).map(([key, unit]) => [key, unit.name]),
      (value) => { set(placement, 'template', value); render(); })),
    numberField(placement, 'hp', 'HP override', 1, 1000000, 1, true),
    grid(numberField(placement, 'wideX', 'Stage X', 0, 480), numberField(placement, 'wideY', 'Stage Y', 0, 270)),
    toolbar(addEnemy, removeEnemy))), 'with-subnav'));
}
function invokeGame(action) {
  const connection = sandbox?.iframe.contentWindow.__GAME__;
  if (!connection) {
    report('Battle Test is still loading.', true);
    return;
  }
  action(connection);
  const { round, auto } = connection.state;
  sandboxRound = round;
  sandboxAuto = auto;
  sandbox.auto.setAttribute('aria-pressed', auto);
}

function battleTestTab() {
  const zones = draft.ZONES;
  const zoneIds = Object.keys(zones);
  if (!Object.hasOwn(zones, sandboxZone)) sandboxZone = zoneIds[0];
  const activeRounds = zones[sandboxZone].rounds;
  const viewport = el('div', 'sandbox-view');
  const frame = el('div', 'frame-border');
  const iframe = el('iframe');
  iframe.title = 'Playable Chronicle Keeper battle test';
  const frameStatus = el('span', 'note', 'Loading battle…');
  const auto = button('Toggle Auto', () => invokeGame((game) => game.toggleAuto()), '', sandboxAuto);
  const reload = () => {
    if (iframe.contentWindow?.__GAME__) {
      const { round, auto: automatic } = iframe.contentWindow.__GAME__.state;
      sandboxRound = round;
      sandboxAuto = automatic;
    }
    try {
      validateGameData(draft);
    } catch (error) {
      frameStatus.textContent = error.message;
      return;
    }
    frameStatus.textContent = 'Loading battle…';
    iframe.src = './index.html?studio=1';
  };
  const fit = () => {
    const [width, height] = viewports[viewportMode];
    const availW = Math.max(240, viewport.clientWidth - 48);
    const availH = Math.max(240, window.innerHeight - 236);
    const scale = Math.min(1, availW / width, availH / height);
    iframe.style.width = width + 'px';
    iframe.style.height = height + 'px';
    iframe.style.transform = 'scale(' + scale + ')';
    frame.style.width = Math.ceil(width * scale) + 2 + 'px';
    frame.style.height = Math.ceil(height * scale) + 2 + 'px';
  };
  const changeViewport = (value) => { viewportMode = value; fit(); };
  const stages = [button('HD-2D', () => updateStage('hd2d'), '', sandboxStage === 'hd2d'),
    button('2D', () => updateStage('2d'), '', sandboxStage === '2d')];
  function updateStage(value) {
    sandboxStage = value;
    stages.forEach((node, index) => node.setAttribute('aria-pressed', index === (value === '2d' ? 1 : 0)));
    iframe.contentWindow?.__GAME__?.setStageMode(value);
  }
  sandbox = { iframe, frameStatus, auto, reload };
  frame.append(iframe);
  viewport.append(frame);
  observer = new ResizeObserver(fit);
  observer.observe(viewport);
  const zoneSelect = field('Zone', select(sandboxZone, zoneIds.map((id) => [id, zones[id].title]), (value) => {
    sandboxZone = value;
    sandboxRound = 1;
    const game = iframe.contentWindow?.__GAME__;
    if (game) {
      game.setZone(sandboxZone);
      game.triggerRound(1);
    }
    render();
  }));
  const roundButtons = activeRounds.map((round, index) => {
    const node = button('R' + (index + 1), () => invokeGame((game) => {
      game.setZone(sandboxZone);
      game.triggerRound(index + 1);
    }));
    node.title = round.name;
    return node;
  });
  const cheats = [
    button('Max SB', () => invokeGame((game) => game.maxSoulBreak())),
    button('Heal Party', () => invokeGame((game) => game.healParty())),
    button('Weaken Enemies (10% HP)', () => invokeGame((game) => game.weakenEnemies())),
    auto,
  ];
  return el('section', '',
    el('header', 'viewport-header', el('div', '', el('h1', '', 'Battle Test'),
      el('p', '', 'Play the current draft without saving it to the game.')), frameStatus),
    el('div', 'sandbox-toolbar',
      toolbar(button('Reload Edits', reload, 'primary'), zoneSelect, ...roundButtons),
      toolbar(...cheats),
      toolbar(field('Viewport', select(viewportMode, [['wide', 'Widescreen 16:9'],
        ['landscape', 'Compact Landscape 844×390']], changeViewport)), ...stages)),
    viewport);
}

window.addEventListener('message', (event) => {
  if (!sandbox || event.origin !== location.origin || event.source !== sandbox.iframe.contentWindow) return;
  if (event.data?.type === 'chronicle-error') sandbox.frameStatus.textContent = event.data.message;
  if (event.data?.type !== 'chronicle-ready') return;
  const game = sandbox.iframe.contentWindow.__GAME__;
  game.setZone(sandboxZone);
  game.setStageMode(sandboxStage);
  const zoneRounds = draft.ZONES[sandboxZone]?.rounds ?? draft.ROUNDS;
  if (sandboxRound) game.triggerRound(Math.min(sandboxRound, zoneRounds.length));
  if (sandboxAuto !== game.state.auto) game.toggleAuto();
  sandbox.auto.setAttribute('aria-pressed', game.state.auto);
  sandbox.frameStatus.textContent = changed ? 'Running unsaved draft' : 'Running saved game data';
});

const renderers = { Heroes: heroesTab, Monsters: monstersTab, 'Skills & FX': skillsTab,
  'Gear & Items': gearTab, Rounds: roundsTab, 'Battle Test': battleTestTab };

function render() {
  cancelAnimationFrame(frameId);
  observer?.disconnect();
  if (sandbox?.iframe.contentWindow?.__GAME__) {
    const { round, auto } = sandbox.iframe.contentWindow.__GAME__.state;
    sandboxRound = round;
    sandboxAuto = auto;
  }
  sandbox = null;
  labels = [];
  byId('tabs').replaceChildren(...tabs.map((name) => button(name, () => {
    if (tab === name) return;
    tab = name;
    elapsed = 0;
    playing = !reducedMotion.matches;
    render();
    byId('tabs').querySelector('[aria-pressed="true"]').focus();
  }, '', name === tab)));
  byId('section-name').textContent = tab;
  workspace.replaceChildren(renderers[tab]());
  sandbox?.reload();
}

async function send(action, value) {
  const response = await fetch('./api/studio/' + action, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  });
  const result = await response.json();
  if (!response.ok) throw new Error(result.error ?? 'Could not ' + action + ' the edits.');
}
function resetSelection() {
  heroIndex = 0;
  mobId = Object.keys(draft.ENEMY_TEMPLATES)[0];
  bone = undefined;
  visible = {};
  skillKey = undefined;
  itemId = undefined;
  zoneId = Object.keys(draft.ZONES)[0];
  sandboxZone = zoneId;
  roundIndex = 0;
  placementIndex = 0;
  sandboxRound = 0;
  sandboxAuto = false;
}
function trackSaved(gameData, mobs) {
  savedData = clone(gameData);
  savedMobs = clone(mobs);
}
async function persist(action) {
  if (saving) return;
  saving = true;
  workspace.inert = true;
  updateSaveControls();
  try {
    if (action === 'save') {
      const gameData = validateGameData(draft);
      const mobManifest = assets.mobs.manifest;
      const rigChanged = JSON.stringify(mobManifest) !== JSON.stringify(savedMobs);
      await send('save', { gameData, ...(rigChanged ? { mobManifest } : {}) });
      draft = gameData;
      trackSaved(draft, mobManifest);
    } else {
      await send('reset', {});
      draft = validateGameData();
      const fresh = await loadAssets();
      assets.mobs.manifest = fresh.mobs.manifest;
      trackSaved(draft, assets.mobs.manifest);
      if (sandbox) sandbox = null;
      resetSelection();
    }
    commit();
    render();
    report(action === 'save' ? 'Saved to game' : 'Game data reset to defaults');
  } catch (error) {
    report(error.message, true);
  } finally {
    saving = false;
    workspace.inert = false;
    updateSaveControls();
  }
}

save.addEventListener('click', () => persist('save'));
reset.addEventListener('click', () => {
  resetDialog.returnValue = '';
  resetDialog.showModal();
});
resetDialog.addEventListener('close', () => { if (resetDialog.returnValue === 'reset') persist('reset'); });

function mergeSafeMobDraft(baseManifest, rawDraft) {
  if (!rawDraft || typeof rawDraft !== 'object') return baseManifest;
  const filtered = {};
  for (const [id, changes] of Object.entries(rawDraft)) {
    const base = baseManifest[id];
    if (!base || !changes || typeof changes !== 'object') continue;
    if (Array.isArray(changes.size) && (changes.size[0] !== base.size[0] || changes.size[1] !== base.size[1])) continue;
    if (Array.isArray(changes.layers) && changes.layers.join('|') !== base.layers.join('|')) continue;
    const bones = {};
    if (changes.bones && typeof changes.bones === 'object') {
      for (const [bKey, bVal] of Object.entries(changes.bones)) {
        const pivot = bVal?.pivot;
        if (Object.hasOwn(base.bones, bKey) && Array.isArray(pivot) && pivot.length === 2 &&
            pivot.every((v) => Number.isFinite(v) && v >= -256 && v <= 512)) {
          bones[bKey] = { pivot: pivot.slice() };
        }
      }
    }
    const clips = {};
    if (changes.clips && typeof changes.clips === 'object') {
      for (const [cKey, cVal] of Object.entries(changes.clips)) {
        if (Object.hasOwn(base.clips, cKey) && Number.isFinite(cVal?.duration) && cVal.duration >= .05 && cVal.duration <= 30) {
          clips[cKey] = { duration: cVal.duration };
        }
      }
    }
    filtered[id] = { bones, clips };
  }
  try {
    return applyMobEdits(baseManifest, filtered);
  } catch {
    return baseManifest;
  }
}

async function startStudio() {
  try {
    const saved = await loadSavedStudio();
    let artwork;
    try {
      artwork = await loadAssets(() => {}, saved?.mobManifest ?? null);
    } catch {
      artwork = await loadAssets(() => {}, null);
      artwork.mobs.manifest = mergeSafeMobDraft(artwork.mobs.manifest, saved?.mobManifest);
    }
    assets = artwork;
    let gameData;
    try {
      gameData = validateGameData(saved?.gameData ?? exportGameData());
    } catch {
      gameData = validateGameData(exportGameData());
    }
    trackSaved(gameData, assets.mobs.manifest);
    const stored = readStudioDraft(GAME_DRAFT_KEY);
    const storedBase = readStudioDraft(GAME_BASE_KEY);
    let syncedFromGame = false;
    if (stored) {
      const { data: mergedData, synced } = mergeGameUpdate(savedData, stored, storedBase);
      syncedFromGame = synced;
      try {
        draft = validateGameData(mergedData);
      } catch {
        draft = clone(savedData);
        syncedFromGame = true;
      }
    } else {
      draft = clone(savedData);
    }
    const mobDraft = readStudioDraft(MOB_DRAFT_KEY);
    const mobBase = readStudioDraft(MOB_BASE_KEY);
    if (mobDraft) {
      const { manifest: mergedMob, synced } = mergeMobUpdate(assets.mobs.manifest, mobDraft, mobBase);
      assets.mobs.manifest = mergeSafeMobDraft(assets.mobs.manifest, mergedMob);
      syncedFromGame ||= synced;
    }
    resetSelection();
    commit();
    render();
    if (syncedFromGame) report('Synced with latest game update');
  } catch (error) {
    workspace.replaceChildren(el('p', 'loading', 'Studio could not start. ' + error.message,
      ' ', button('Try again', () => location.reload())));
    report('Could not load studio', true);
  }
}

startStudio();
