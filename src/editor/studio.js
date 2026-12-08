import { DOLL_CATALOG, EFFECT_CHOICES, GAME_TIME_SCALE, ICONS, MAX_BATTLE_HEROES, MONSTER_CLASSES, MONSTER_CLASSIFICATIONS,
  SKILL_CLASSIFICATIONS, SOUND_CUES, STATUS_NAMES, VFX, applyMobEdits, classificationColor,
  exportGameData, inferMonsterClass, inferMonsterClassification, inferMonsterRegion, inferSkillClassification, isArtAbility, mergeGameUpdate,
  mergeMobUpdate, monsterClassColor, moveKind, resolveMoveTiming, sanitizeMobEdits, validateGameData } from '../data.js';
import { GAME_BASE_KEY, GAME_DRAFT_KEY, MOB_BASE_KEY, MOB_DRAFT_KEY, loadAssets, loadSavedStudio, moveIcon,
  readStudioDraft } from '../assets.js';
import { Hd2dStage } from '../hd2d.js';
import { Renderer } from '../renderer.js';
import { MOB_EMBER_STYLES } from '../mob-ambient-fx.js';
import { HERO_CLIP_DURATIONS, drawHeroGearPreview, drawHeroPortrait } from '../hero-pixelfx.js?v=17';
import { BattleAudio } from '../audio.js';

let skillLibMod = null;
let skillLibPromise = null;
let monsterLibMod = null;
let monsterLibPromise = null;
let cutsceneStudioMod = null;
let cutsceneStudioPromise = null;
const loadSkillLib = () => skillLibMod ? Promise.resolve(skillLibMod) : (skillLibPromise ??= import('./skill-library-fx.js').then((m) => (skillLibMod = m)).catch((err) => { skillLibPromise = null; throw err; }));
const loadMonsterLib = () => monsterLibMod ? Promise.resolve(monsterLibMod) : (monsterLibPromise ??= import('./monster-library.js').then((m) => (monsterLibMod = m)).catch((err) => { monsterLibPromise = null; throw err; }));
const loadCutsceneStudio = () => cutsceneStudioMod ? Promise.resolve(cutsceneStudioMod) : (cutsceneStudioPromise ??= import('./cutscene-studio.js').then((m) => (cutsceneStudioMod = m)).catch((err) => { cutsceneStudioPromise = null; throw err; }));

const tabs = ['Heroes & Skills', 'Monsters', 'Gear & Items', 'Rounds & Battle', 'Skill Library FX', 'Monster Library', 'Monster Library V2', 'Cutscenes'];
const slots = { weapon: 'Weapons', outfit: 'Outfits', gloves: 'Gloves', shoes: 'Shoes', headgear: 'Headgear', cape: 'Capes', hair: 'Hair (Cosmetic)' };
const slotLabels = { weapon: 'Weapon', outfit: 'Outfit', gloves: 'Gloves', shoes: 'Shoes', headgear: 'Headgear', cape: 'Cape', hair: 'Hair (Cosmetic)' };
const itemKinds = { heal: 'Heal HP', restore: 'Restore skill uses', revive: 'Revive (% HP)', aegis: 'Protect party (seconds)', material: 'Material / Loot' };
const stageNames = { forest: 'Sunlit Glade', ruins: 'Overgrown Ruins', sentinel_ruins: 'Sentinel Ruins', bridge: 'Bridge', sanctum: 'Sanctum', mire: 'Mire of Whispers', caverns: 'Glimmerdeep Caverns', passage: 'Darkstone Passage', classic: 'Classic 2D' };
const heroPoseNames = {
  idle: 'Idle',
  attack: 'Attack',
  triple_slash: 'Triple Slash',
  holy_smite: 'Holy Smite',
  ice_fang: 'Ice Fang',
  pyre_cleave: 'Pyre Cleave',
  pilfer: 'Pilfer',
  sovereign_blade: 'Sovereign Blade',
  windbreaker: 'Windbreaker',
  comet_shower: 'Comet Shower',
  ancient_magic: 'Ancient Magic',
  grand_trinity: 'Grand Trinity',
  cross_blade_reckoning: 'Cross-Blade Reckoning',
  cast: 'Before Attack / Cast',
  defend: 'Guard / Parry',
  hurt: 'Hit Flinch',
  kneel: 'Low-HP Kneel',
  victory: 'Victory',
  ko: 'KO',
};
const heroLoopingClips = new Set(['idle', 'cast', 'defend', 'kneel', 'victory']);
const viewports = { wide: [1280, 720], landscape: [844, 390] };
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
const sound = new BattleAudio();
const aldenDummy = exportGameData().HEROES[0];

const byId = (id) => document.getElementById(id);
const workspace = byId('workspace');
const status = byId('status');
const save = byId('save');
const reset = byId('reset');
const resetDialog = byId('reset-dialog');
const themeButton = byId('theme');
const bgmPreview = byId('bgm-preview');
if (bgmPreview) {
  bgmPreview.addEventListener('change', () => {
    sound.unlock();
    sound.setTrack(bgmPreview.value || null);
  });
}
const initialTheme = new URLSearchParams(location.search).get('theme') ?? readStudioDraft('ck-studio-theme');
function setTheme(theme) {
  document.documentElement.dataset.theme = theme;
  themeButton.textContent = theme === 'light' ? 'Dark theme' : 'Light theme';
}
setTheme(initialTheme === 'light' ? 'light' : 'dark');
themeButton.addEventListener('click', () => {
  const next = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
  setTheme(next);
  try { localStorage.setItem('ck-studio-theme', JSON.stringify(next)); } catch {}
});

let assets, draft, savedData, savedMobs;
let tab = tabs[0], gear = 'weapon', heroPane = 'Party', mobPane = 'Stats';
let heroView = 'Vs Dummy', mobView = 'Vs Dummy', battleTesting = false;
let dragEntry = null;
let paletteQuery = '';
let queuedAutoPlay = null;
let heroIndex = 0, mobId, skillKey, itemId, zoneId = 'forest', roundIndex = 0, placementIndex = 0;
let pose = 'idle', clip = 'idle', bone, showBones = false, showEmbers = true, speed = 1;
let visible = {};
let elapsed = 0, playing = !reducedMotion.matches;
let frameId, observer, labels = [];
let saving = false, changed = false;
let viewportMode = 'wide', sandboxStage = 'hd2d', sandboxZone = 'forest', sandboxRound = 0, sandboxAuto = false;
let sandbox = null;
const makeZoom = (def, min, max) => ({ def, min, max, target: def, current: def, panX: 0, panY: 0, tx: 0, ty: 0 });
const zoomState = {
  Heroes: makeZoom(1, .5, 3),
  Monsters: makeZoom(1, .5, 3),
};
const makeOrg = () => ({ q: '', extra: 'all', filters: {}, sort: 'manual', collapsed: new Set() });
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
function classDot(color, title = '') {
  const dot = el('span', 'class-dot');
  dot.style.setProperty('--cls', color);
  if (title) dot.title = title;
  dot.setAttribute('aria-hidden', 'true');
  return dot;
}
function row(title, detail, art, active, action, accentColor = '', mobClass = '') {
  const titleNode = accentColor
    ? el('span', 'row-title', classDot(accentColor), liveText('strong', '', title))
    : liveText('strong', '', title);
  const node = button([art, el('span', '', titleNode, liveText('small', '', detail))].filter(Boolean),
    action, 'list-row' + (art ? '' : ' text-row'), active);
  if (accentColor) node.style.setProperty('--row-cls', accentColor);
  if (mobClass) node.dataset.mobClass = mobClass;
  return node;
}
function classificationSection(type, target, { onColorChange, onPreview } = {}) {
  const presets = type === 'monster' ? MONSTER_CLASSIFICATIONS : SKILL_CLASSIFICATIONS;
  const infer = type === 'monster' ? inferMonsterClassification : inferSkillClassification;
  const currentClass = infer(target);
  const currentColor = classificationColor(type, currentClass, target.color);
  const presetKeys = Object.keys(presets);
  const isPreset = Object.hasOwn(presets, currentClass);

  const classSelect = select(isPreset ? currentClass : '__custom__', [
    ...presetKeys.map((k) => [k, k]),
    ['__custom__', 'Custom…'],
  ], (value) => {
    if (value === '__custom__') {
      target.classification = target.classification || 'Custom';
      customInput.hidden = false;
      customInput.focus({ preventScroll: true });
    } else {
      target.classification = value;
      target.color = presets[value];
      if (!target.tintStrength && target.tintStrength !== 0) target.tintStrength = 0.6;
      customInput.hidden = true;
    }
    syncUi();
    commit();
    onColorChange?.();
    onPreview?.();
  });

  const customInput = el('input');
  customInput.type = 'text';
  customInput.maxLength = 32;
  customInput.placeholder = 'Custom classification';
  customInput.value = target.classification ?? '';
  customInput.hidden = isPreset;
  customInput.addEventListener('input', () => {
    const v = customInput.value.trim();
    if (v) target.classification = v;
    else delete target.classification;
    commit();
    onColorChange?.();
  });

  const colorPicker = el('input');
  colorPicker.type = 'color';
  colorPicker.className = 'color-input';
  colorPicker.value = currentColor;
  colorPicker.setAttribute('aria-label', 'Classification color');
  colorPicker.addEventListener('input', () => {
    target.color = colorPicker.value;
    if (!(target.tintStrength > 0)) target.tintStrength = 0.65;
    syncUi();
    commit();
    onColorChange?.();
  });
  colorPicker.addEventListener('change', () => onPreview?.());

  const hexLabel = el('span', 'color-hex', currentColor.toUpperCase());

  const tintSlider = el('input');
  tintSlider.type = 'range';
  tintSlider.min = 0;
  tintSlider.max = 100;
  tintSlider.step = 1;
  tintSlider.value = Math.round((target.tintStrength ?? 0) * 100);
  const tintOut = el('output', 'slider-val', tintSlider.value + '%');
  tintSlider.addEventListener('input', () => {
    const pct = tintSlider.valueAsNumber;
    target.tintStrength = pct / 100;
    if (pct > 0 && !target.color) target.color = classificationColor(type, infer(target), target.color);
    tintOut.value = pct + '%';
    commit();
    onColorChange?.();
  });
  tintSlider.addEventListener('change', () => onPreview?.());

  const hueSlider = el('input');
  hueSlider.type = 'range';
  hueSlider.min = -180;
  hueSlider.max = 180;
  hueSlider.step = 1;
  hueSlider.value = Math.round(target.hueShift ?? 0);
  const hueOut = el('output', 'slider-val', (hueSlider.valueAsNumber > 0 ? '+' : '') + hueSlider.value + '°');
  hueSlider.addEventListener('input', () => {
    const deg = hueSlider.valueAsNumber;
    if (deg === 0) delete target.hueShift;
    else target.hueShift = deg;
    hueOut.value = (deg > 0 ? '+' : '') + deg + '°';
    commit();
    onColorChange?.();
  });
  hueSlider.addEventListener('change', () => onPreview?.());

  const swatches = el('div', 'swatch-row', ...Object.entries(presets).map(([cls, hex]) => {
    const sw = button('', () => {
      target.classification = cls;
      target.color = hex;
      if (!(target.tintStrength > 0)) target.tintStrength = 0.65;
      syncUi();
      commit();
      onColorChange?.();
      onPreview?.();
    }, 'swatch');
    sw.style.setProperty('--swatch', hex);
    sw.title = cls + ' (' + hex + ')';
    sw.setAttribute('aria-label', cls + ' color');
    sw.dataset.cls = cls;
    return sw;
  }));

  const resetBtn = button('Reset', () => {
    delete target.color;
    delete target.tintStrength;
    delete target.hueShift;
    syncUi();
    commit();
    onColorChange?.();
    onPreview?.();
  }, 'swatch-reset');

  function syncUi() {
    const cls = infer(target);
    const hex = classificationColor(type, cls, target.color);
    colorPicker.value = hex;
    hexLabel.textContent = hex.toUpperCase();
    const pct = Math.round((target.tintStrength ?? 0) * 100);
    tintSlider.value = pct;
    tintOut.value = pct + '%';
    const deg = Math.round(target.hueShift ?? 0);
    hueSlider.value = deg;
    hueOut.value = (deg > 0 ? '+' : '') + deg + '°';
    if (Object.hasOwn(presets, cls)) {
      classSelect.value = cls;
      customInput.hidden = true;
    } else {
      classSelect.value = '__custom__';
      customInput.hidden = false;
      customInput.value = target.classification ?? '';
    }
    for (const sw of swatches.children) {
      sw.setAttribute('aria-pressed', String(sw.dataset.cls === cls));
    }
  }
  syncUi();

  return section('Classification & Color',
    field('Classification', classSelect),
    customInput,
    el('div', 'color-row', colorPicker, hexLabel, resetBtn),
    swatches,
    el('label', 'slider-field', el('span', '', type === 'monster' ? 'Colorize sprite' : 'Colorize FX'), tintSlider, tintOut),
    el('label', 'slider-field', el('span', '', 'Hue shift'), hueSlider, hueOut));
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
function syncPartyFormation(heroes) {
  const slots = savedData?.HEROES?.slice(0, MAX_BATTLE_HEROES) ?? [];
  for (let i = 0; i < Math.min(MAX_BATTLE_HEROES, heroes.length); i++) {
    const slot = slots[i];
    if (!slot) continue;
    heroes[i].x = slot.x;
    heroes[i].y = slot.y;
    heroes[i].wideX = slot.wideX;
    heroes[i].wideY = slot.wideY;
  }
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
  if (art instanceof HTMLCanvasElement) art.style.width = art.width + 'px';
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

  let lastTransform;
  const applyTransform = () => {
    const transform = `translate(${z.panX.toFixed(2)}px, ${z.panY.toFixed(2)}px) scale(${z.current.toFixed(4)})`;
    if (transform !== lastTransform) art.style.transform = lastTransform = transform;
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

function confirmDelete({ title, message, confirmText }) {
  const dialog = byId('confirm-dialog');
  byId('confirm-title').textContent = title;
  byId('confirm-message').textContent = message;
  byId('confirm-action').textContent = confirmText;
  dialog.returnValue = '';
  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'delete'), { once: true });
    dialog.showModal();
  });
}

function destructive(label, title, message, action, className = 'muted-action danger') {
  return button(label, async () => {
    if (await confirmDelete({ title, message, confirmText: title.replace(/\?$/, '') })) action();
  }, className);
}

function dragSource(node, scope, value) {
  node.draggable = true;
  node.addEventListener('dragstart', (event) => {
    event.stopPropagation();
    dragEntry = { scope, value };
    event.dataTransfer.setData('text/plain', scope);
    event.dataTransfer.effectAllowed = 'move';
  });
  node.addEventListener('dragend', () => {
    dragEntry = null;
    workspace.querySelectorAll('.drop-target').forEach((target) => target.classList.remove('drop-target'));
  });
  return node;
}

function dropTarget(node, scope, receive, position = false) {
  node.addEventListener('dragover', (event) => {
    if (dragEntry?.scope !== scope) return;
    event.preventDefault();
    event.stopPropagation();
    event.dataTransfer.dropEffect = 'move';
    node.classList.add('drop-target');
  });
  node.addEventListener('dragleave', (event) => {
    if (!node.contains(event.relatedTarget)) node.classList.remove('drop-target');
  });
  node.addEventListener('drop', (event) => {
    if (dragEntry?.scope !== scope) return;
    event.preventDefault();
    event.stopPropagation();
    node.classList.remove('drop-target');
    const { value } = dragEntry;
    dragEntry = null;
    receive(value, position && event.clientY > node.getBoundingClientRect().top + node.offsetHeight / 2, event);
  });
  return node;
}

function reorder(list, from, to, after) {
  if (from === to) return;
  const [entry] = list.splice(from, 1);
  list.splice(to - Number(from < to) + Number(after), 0, entry);
}

function markRemoved(catalog, key) {
  draft.STUDIO_REMOVED[catalog + ':' + key] = true;
}

function organizerRail({ title, sectionKey, scope = sectionKey, items, getSearch, getFolder, setFolder,
  extraFilter, extraFilters, sortChoices, compare, renderRow, add, onListRefresh, onReorder, top, gallery = false }) {
  const state = org[sectionKey];
  const datalist = el('datalist');
  datalist.id = 'folders-' + scope.replaceAll(':', '-').toLowerCase();
  const count = el('span', '', format(items.length));
  const search = el('input');
  search.type = 'search';
  search.placeholder = 'Search ' + title.toLowerCase();
  search.setAttribute('aria-label', 'Search ' + title);
  search.value = state.q;
  search.addEventListener('input', () => { state.q = search.value; refresh(); });
  const sort = select(state.sort, sortChoices, (value) => { state.sort = value; refresh(); });
  sort.setAttribute('aria-label', 'Sort ' + title);
  const extras = extraFilter ? select(state.extra, extraFilter.choices, (value) => { state.extra = value; refresh(); }) : null;
  if (extras) extras.setAttribute('aria-label', extraFilter.label);
  const filterBar = extraFilters?.length
    ? el('div', 'mob-filters', ...extraFilters.map((f) => {
      const sel = el('select');
      sel.setAttribute('aria-label', f.label);
      sel.dataset.filterKey = f.key;
      sel.addEventListener('change', () => { state.filters[f.key] = sel.value; refresh(); });
      return sel;
    }))
    : null;
  const list = el('div', gallery ? 'gallery-wrap' : 'list');
  const folderInput = el('input');
  folderInput.maxLength = 48;
  folderInput.placeholder = 'Folder name';
  folderInput.setAttribute('aria-label', 'Folder name');
  const folderForm = el('form', 'folder-form', folderInput, el('button', '', 'Create'));
  folderForm.hidden = true;
  folderForm.addEventListener('submit', (event) => {
    event.preventDefault();
    const name = folderName(folderInput.value);
    if (!name) return;
    const folders = draft.FOLDERS[scope] ??= [];
    if (!folders.includes(name)) folders.push(name);
    state.collapsed.delete(scope + ':' + name);
    folderInput.value = '';
    folderForm.hidden = true;
    commit();
    refresh();
  });
  const addFolder = button('+ Folder', () => {
    folderForm.hidden = !folderForm.hidden;
    if (!folderForm.hidden) folderInput.focus({ preventScroll: true });
  });

  function refresh() {
    if (filterBar && extraFilters?.length) {
      extraFilters.forEach((f, idx) => {
        const sel = filterBar.children[idx];
        const choices = f.getChoices();
        const cur = state.filters[f.key] ?? 'all';
        sel.replaceChildren(...choices.map(([val, text]) => new Option(text, val, false, val === cur)));
        if (!choices.some(([val]) => val === cur)) {
          state.filters[f.key] = 'all';
          sel.value = 'all';
        }
      });
    }
    const folders = [...new Set([...(draft.FOLDERS[scope] ?? []), ...items.map(getFolder).filter(Boolean)])].sort(byText);
    syncDatalist(datalist, folders);
    const query = state.q.trim().toLowerCase();
    const shown = items.filter((entry) =>
      (!extraFilters?.length || extraFilters.every((f) => {
        const val = state.filters[f.key] ?? 'all';
        return val === 'all' || f.match(entry, val);
      })) &&
      (!extraFilter || state.extra === 'all' || extraFilter.match(entry, state.extra)) &&
      (!query || getSearch(entry).toLowerCase().includes(query)));
    if (state.sort !== 'manual') shown.sort((a, b) => compare(state.sort, a, b) || a.order - b.order);
    count.textContent = shown.length === items.length ? format(items.length) : shown.length + ' / ' + items.length;
    labels = labels.filter((entry) => typeof entry === 'function' || entry.node.isConnected);
    onListRefresh?.();
    const prevRailTop = list.parentElement?.scrollTop ?? 0;
    const prevRailLeft = list.parentElement?.scrollLeft ?? 0;
    list.replaceChildren(...[...folders, ''].map((name) => {
      const group = shown.filter((entry) => folderName(getFolder(entry)) === name);
      const id = scope + ':' + name;
      const collapsed = state.collapsed.has(id);
      const body = el('div', gallery ? 'gallery' : 'folder-items', ...group.map((entry) => {
        const node = dragSource(renderRow(entry), scope, entry);
        if (onReorder && state.sort === 'manual') {
          dropTarget(node, scope, (source, after) => {
            if (source === entry) return;
            setFolder(source, name);
            onReorder(source, entry, after);
          }, true);
        }
        return node;
      }));
      body.hidden = collapsed;
      const head = button([el('span', 'folder-chevron', collapsed ? '\u203a' : '\u2304'),
        el('strong', '', name || 'Unfiled'), el('span', 'folder-count', format(group.length))], () => {
        if (state.collapsed.has(id)) state.collapsed.delete(id);
        else state.collapsed.add(id);
        body.hidden = state.collapsed.has(id);
        head.firstChild.textContent = body.hidden ? '\u203a' : '\u2304';
        head.setAttribute('aria-expanded', String(!body.hidden));
      }, 'folder-head');
      head.setAttribute('aria-expanded', String(!collapsed));
      const header = el('div', 'folder-header', head);
      if (name) {
        const remove = destructive('\u00d7', 'Delete Folder?',
          'Delete "' + name + '" and move its contents to Unfiled?', () => {
            for (const item of items.filter((entry) => getFolder(entry) === name)) setFolder(item, '');
            draft.FOLDERS[scope] = (draft.FOLDERS[scope] ?? []).filter((folder) => folder !== name);
            state.collapsed.delete(id);
            commit();
            refresh();
          }, 'folder-remove danger');
        remove.setAttribute('aria-label', 'Delete folder ' + name);
        header.append(remove);
      }
      return dropTarget(el('section', 'folder-group', header, body), scope, (entry) => {
        if (getFolder(entry) === name) return;
        setFolder(entry, name);
        state.collapsed.delete(id);
        commit();
        refresh();
      });
    }));
    if (list.parentElement) {
      list.parentElement.scrollTop = prevRailTop;
      list.parentElement.scrollLeft = prevRailLeft;
    }
  }

  const sortControls = extras ? el('details', 'org-menu', el('summary', '', 'Filter & sort'),
    el('div', '', field('Filter', extras), field('Sort by', sort))) : sort;
  const filters = el('div', 'org-row', sortControls, addFolder);
  const aside = el(gallery ? 'section' : 'aside', gallery ? 'gear-gallery' : 'rail', ...(top ? [top] : []),
    el('div', 'panel-head', el('h2', '', title), count), el('div', 'org-bar', search, ...(filterBar ? [filterBar] : []), filters, folderForm),
    datalist, list, ...(add ? [add] : []));
  refresh();
  return { aside, datalistId: datalist.id, refresh };
}

function assignFolder(entry, name) {
  if (name) entry.folder = name;
  else delete entry.folder;
}

function paintBackdrop(painter, stage, targetCtx = null) {
  const ctx = targetCtx ?? painter.ctx;
  const s = targetCtx ? targetCtx.canvas.width / 480 : (painter.arenaScale ?? 1);
  ctx.setTransform(s, 0, 0, s, 0, 0);
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 480, 270);
  if (stage === 'classic') {
    ctx.drawImage(assets.sprites.battle_bg_vertical, 0, 28, 270, 250, 0, 0, 480, 270);
    return null;
  }
  const sid = { forest: 'woodlands', ruins: 'ruins', sentinel_ruins: 'sentinel_ruins', bridge: 'citadel_bridge', sanctum: 'citadel_sanctum', mire: 'mire', caverns: 'caverns', passage: 'passage' }[stage];
  const backdrop = assets.stages[sid];
  if (sid && !backdrop?.ground) assets.ensureStage?.(sid);
  for (const layer of ['sky', 'bg_far', 'bg_mid', 'ground']) {
    if (backdrop?.[layer]) ctx.drawImage(backdrop[layer], 0, 0, 480, 270);
  }
  return backdrop?.fg_frame;
}

const duelWebglSlots = {};
function getDuelWebglCanvas(slot) {
  let c = duelWebglSlots[slot];
  if (!c) {
    c = document.createElement('canvas');
    c.width = 960;
    c.height = 540;
    c.setAttribute('aria-hidden', 'true');
    c.hidden = true;
    duelWebglSlots[slot] = c;
  }
  return c;
}

function duel(sectionKey, unit, opponent, manualClip, speedFactor = () => 1, rigOptions) {
  const enemy = sectionKey === 'Monsters';
  const bg = canvas(960, 540, 'Stage backdrop');
  bg.className = 'pix-vfx';
  bg.setAttribute('aria-hidden', 'true');
  const bgCtx = bg.getContext('2d');
  const vfxBack = canvas(480, 270, 'Back Skill VFX');
  vfxBack.className = 'pix-vfx';
  vfxBack.setAttribute('aria-hidden', 'true');
  const webglBack = getDuelWebglCanvas('back');
  const art = canvas(1920, 1080, unit.name + ' combat preview');
  const heroes = canvas(480, 270, 'Heroes layer');
  heroes.className = 'pix-vfx';
  heroes.setAttribute('aria-hidden', 'true');
  const webglFront = getDuelWebglCanvas('front');
  const vfxFront = canvas(480, 270, 'Front Skill VFX');
  vfxFront.className = 'pix-vfx';
  vfxFront.setAttribute('aria-hidden', 'true');
  const glow = canvas(960, 540, 'Effect bloom');
  glow.className = 'hd2d-fg';
  glow.setAttribute('aria-hidden', 'true');
  const stage = el('div', 'duel-stage', bg, vfxBack, webglBack, art, heroes, webglFront, vfxFront, glow);
  const zoom = setupZoom(sectionKey, stage);
  const painter = new Renderer(art, assets, { heroCanvas: heroes, vfxBackCanvas: vfxBack, vfxFrontCanvas: vfxFront, webglBackCanvas: webglBack, webglFrontCanvas: webglFront });
  const lighting = new Hd2dStage(null, glow, assets.stages);
  painter.reduceMotion = { get matches() { return reducedMotion.matches && !playing; } };
  const actor = { ...unit, id: unit.id ?? 'preview-monster', x: unit.x ?? (enemy ? 138 : 360), y: unit.y ?? 206, maxHp: unit.hp, atb: 0, status: {}, actAt: -Infinity, hitAt: -Infinity };
  const dummy = { ...opponent, id: 'training-dummy', x: opponent.x ?? (enemy ? 336 : 120), y: opponent.y ?? 206, maxHp: opponent.hp, atb: 0, status: {}, actAt: -Infinity, hitAt: -Infinity };
  const battle = { now: 0, combatTime: 0, stage: 'forest', heroes: [enemy ? dummy : actor], enemies: [enemy ? actor : dummy] };
  const normalHeroClip = painter.pickHeroRigClip.bind(painter);
  const normalMobClip = painter.pickMobClip.bind(painter);
  let sequence = null;
  let view = enemy ? mobView : heroView;
  const canPlay = playback();
  const viewChoices = segments('Preview view', ['Solo', 'Vs Dummy'].map((id) => [id, id]), view, (value) => {
    view = value;
    if (enemy) mobView = value;
    else heroView = value;
    for (const node of viewChoices.children) node.setAttribute('aria-pressed', String(node.textContent === value));
  });
  const actionStatus = el('span', 'note', 'Ready');
  actionStatus.setAttribute('role', 'status');
  painter.unitPos = (target) => target === actor
    ? [view === 'Solo' && !sequence ? 240 : enemy ? 138 : 360, 206] : [enemy ? 336 : 120, 206];
  painter.pickHeroRigClip = (target, current) => {
    if (target !== actor) return normalHeroClip(target, current);
    if (!sequence) return manualClip(current.now);
    if (current.now < sequence.release || (sequence.castClip === 'defend' && current.now - sequence.release < .35)) {
      return { name: sequence.castClip, time: (current.now - sequence.start) / GAME_TIME_SCALE };
    }
    return normalHeroClip(target, current);
  };
  painter.pickMobClip = (target, current, cfg) => {
    if (target === actor && !sequence) return manualClip(current.now);
    if (target === actor && current.now < sequence.release && cfg.clips.charge) {
      return { name: 'charge', time: current.now - sequence.start };
    }
    const result = normalMobClip(target, current, cfg);
    return cfg.clips[result.name] ? result : { name: 'idle', time: current.now };
  };
  if (rigOptions) {
    const drawMob = painter.drawMobRig.bind(painter);
    painter.drawMobRig = (target, current, x, y, options) => drawMob(target, current, x, y,
      target === actor && !sequence ? { ...options, ...rigOptions() } : options);
  }

  function playMove(move, name) {
    sound.unlock();
    if (move.effect) {
      assets.ensureEffect?.(move.effect);
      assets.ensureEffect?.(move.effect + '-back');
      assets.ensureEffect?.(move.effect + '-front');
    }
    if (move.extra) assets.ensureEffect?.(move.extra);
    if (move.hitEffect) assets.ensureEffect?.(move.hitEffect);
    painter.reset();
    actor.actAt = actor.hitAt = dummy.hitAt = -Infinity;
    actor.actClip = actor.actClipSpeed = actor.actLunge = actor.actWaveTimes = null;
    const kind = moveKind(move);
    const supportive = ['heal', 'buff', 'guard'].includes(kind) || move.target === 'self';
    const timing = resolveMoveTiming(move);
    const timedMove = { ...move, ...timing };
    const release = elapsed + (move.cast ?? (name === 'Inferno Breath' ? 3.2 : .74));
    sequence = {
      move: timedMove, name, start: elapsed, release, target: supportive ? actor : dummy, supportive,
      castClip: kind === 'guard' ? 'defend' : 'cast', released: false, nextImpact: 0,
      meteors: move.randomMeteors?.length ? Array.from({ length: move.randomMeteors[1] ?? move.randomMeteors[0] }, (_, i) => (0.66 + i * 0.27) * GAME_TIME_SCALE) : null,
      nextMeteor: 0,
    };
    sequence.impacts = timedMove.waveTimes?.length ? timedMove.waveTimes.map((time) => time * GAME_TIME_SCALE) :
      move.randomMeteors?.length ? Array.from({ length: move.randomMeteors[1] ?? move.randomMeteors[0] }, (_, i) => (0.66 + i * 0.27 + 0.30) * GAME_TIME_SCALE) :
      Array.from({ length: move.hits ?? 1 }, (_, i) =>
        (timedMove.hitDelay ? timedMove.hitDelay * GAME_TIME_SCALE : move.effectDelay ?? 0) + i * .11);
    sequence.end = release + Math.max(painter.effectDuration(timedMove), sequence.impacts.at(-1) + .35, .75);
    playing = true;
    canPlay.textContent = 'Pause';
    actionStatus.textContent = name + ' / Casting';
  }

  function advanceMove(now) {
    const active = sequence;
    if (!active || now < active.release) return;
    const { move, target } = active;
    if (!active.released) {
      active.released = true;
      actor.actAt = active.release;
      actor.actClip = move.clip ?? 'attack';
      actor.actClipSpeed = Number.isFinite(move.clipSpeed) && move.clipSpeed > 0 ? move.clipSpeed : null;
      actor.actLunge = move.lunge ?? (move.waveTimes?.length >= 2 ? 'double' : null);
      actor.actWaveTimes = move.waveTimes?.length ? move.waveTimes : null;
      actor.actTargetId = target?.id ?? null;
      const moveColor = classificationColor('skill', inferSkillClassification(move), move.color);
      if (move.clip === 'windbreaker') {
        if (move.effect) painter.handle({ type: 'effect', actor, targets: [target],
          effect: move.effect, delay: 1.32 * GAME_TIME_SCALE, waveTimes: move.waveTimes,
          group: false, color: moveColor, tintStrength: move.tintStrength ?? 0, hueShift: move.hueShift ?? 0 }, active.release, battle);
        for (const s of [
          { kind: 'windbreaker-arrow', launch: 0.56, dur: 0.16, ox: -14, oy: -70 },
          { kind: 'windbreaker-arrow', launch: 0.88, dur: 0.16, ox: -14, oy: -65 },
          { kind: 'windbreaker-arrow-charged', launch: 1.98, dur: 0.18, ox: -19, oy: -25 },
        ]) {
          painter.handle({
            type: 'projectile', kind: s.kind, actor, target,
            launchDelay: s.launch * GAME_TIME_SCALE, duration: s.dur * GAME_TIME_SCALE,
            ox: s.ox, oy: s.oy,
          }, active.release, battle);
        }
      } else {
        if (move.chargeEffect) painter.handle({ type: 'effect', actor, targets: [actor],
          effect: move.chargeEffect, isSingleTarget: true, delay: 0, group: false,
          color: moveColor, tintStrength: move.tintStrength ?? 0, hueShift: move.hueShift ?? 0 }, active.release, battle);
        if (move.effect) painter.handle({ type: 'effect', actor, targets: [target],
          effect: move.effect, extra: move.extra,
          isSingleTarget: move.target !== 'allEnemies' && move.target !== 'party',
          delay: move.effectDelay, waveTimes: move.waveTimes,
          group: move.party || ['party', 'allEnemies'].includes(move.target),
          color: moveColor, tintStrength: move.tintStrength ?? 0, hueShift: move.hueShift ?? 0 }, active.release, battle);
      }
      if (move.sound) sound.play(move.sound);
      actionStatus.textContent = active.name + ' / Impact';
    }
    while (active.meteors && active.nextMeteor < active.meteors.length && now >= active.release + active.meteors[active.nextMeteor]) {
      const mi = active.nextMeteor++;
      const moveColor = classificationColor('skill', inferSkillClassification(move), move.color);
      const meteorFx = move.meteorFx?.length ? move.meteorFx[mi % move.meteorFx.length] : 'comet-meteor-1';
      painter.handle({
        type: 'effect', actor, targets: [target], effect: meteorFx,
        ox: ((mi % 3) - 1) * 6, oy: ((mi % 2) * 4) - 2, flip: mi % 2 === 1,
        group: false, color: moveColor, tintStrength: move.tintStrength ?? 0, hueShift: move.hueShift ?? 0,
      }, now, battle);
    }
    while (active.nextImpact < active.impacts.length && now >= active.release + active.impacts[active.nextImpact]) {
      const hit = active.nextImpact++;
      const moveColor = classificationColor('skill', inferSkillClassification(move), move.color);
      if (!active.supportive) target.hitAt = active.release + active.impacts[hit];
      if (hit === 0 && move.stealsItem) {
        painter.handle({ type: 'steal', actor, target, itemKey: 'hi_potion', label: 'Stole Hi-Potion x1' }, active.release + active.impacts[hit], battle);
      }
      const wavePool = move.waveHitFx?.[hit]?.length ? move.waveHitFx[hit] : (move.hitFx?.length ? move.hitFx : null);
      if (wavePool?.length) {
        const fx = move.waveHitFx?.[hit]?.length
          ? wavePool[Math.floor(Math.random() * wavePool.length)]
          : wavePool[hit % wavePool.length];
        painter.handle({
          type: 'hitEffect', target,
          effect: fx,
          ox: Math.round((Math.random() - 0.5) * 14),
          oy: Math.round((Math.random() - 0.5) * 10),
          flip: Math.random() < 0.5,
          color: moveColor, tintStrength: move.tintStrength ?? 0, hueShift: move.hueShift ?? 0,
        }, now, battle);
      }
      if (hit && move.sound) sound.play(move.sound);
    }
    if (now >= active.end) {
      sequence = null;
      actionStatus.textContent = active.name + ' / Complete';
    }
  }

  animate((time, dt) => {
    zoom.step(dt);
    actor.color = unit.color;
    actor.tintStrength = unit.tintStrength;
    actor.hueShift = unit.hueShift;
    if (!enemy && unit.loadout) actor.loadout = unit.loadout;
    battle.now = battle.combatTime = time;
    painter._currentBattle = battle;
    advanceMove(time);
    const foreground = paintBackdrop(painter, enemy ? 'bridge' : 'forest', bgCtx);
    const mood = painter.activeAoEMood(time);
    if (mood && mood.strength > 0.01) {
      bgCtx.save();
      bgCtx.setTransform(1, 0, 0, 1, 0, 0);
      bgCtx.fillStyle = `rgba(8, 10, 24, ${(mood.strength * 0.62).toFixed(3)})`;
      bgCtx.fillRect(0, 0, bg.width, bg.height);
      bgCtx.restore();
    }
    const s = painter.arenaScale ?? 1;
    painter.ctx.setTransform(s, 0, 0, s, 0, 0);
    painter.ctx.imageSmoothingEnabled = false;
    painter.ctx.clearRect(0, 0, 480, 270);
    if (painter.vfxBackCtx) {
      painter.vfxBackCtx.setTransform(1, 0, 0, 1, 0, 0);
      painter.vfxBackCtx.clearRect(0, 0, 480, 270);
      painter.vfxBackCtx.imageSmoothingEnabled = false;
    }
    if (painter.heroCtx) {
      painter.heroCtx.setTransform(1, 0, 0, 1, 0, 0);
      painter.heroCtx.clearRect(0, 0, 480, 270);
      painter.heroCtx.imageSmoothingEnabled = false;
    }
    if (painter.vfxFrontCtx) {
      painter.vfxFrontCtx.setTransform(1, 0, 0, 1, 0, 0);
      painter.vfxFrontCtx.clearRect(0, 0, 480, 270);
      painter.vfxFrontCtx.imageSmoothingEnabled = false;
    }
    lighting.fctx.clearRect(0, 0, glow.width, glow.height);
    lighting.beginGpuStageFx?.();
    painter.paintSovereignMood(time, false);
    painter.paintPilferMood(time, false);
    painter.paintSpellStageAtmosphere(time, battle, false);
    const back = painter.paintEffects(time, false, 'back');
    painter.paintPilferBack(time, false);
    if (view === 'Vs Dummy' || sequence) {
      if (enemy) painter.actor(actor, battle);
      painter.actor(dummy, battle);
      if (!enemy) painter.actor(actor, battle);
    } else {
      painter.actor(actor, battle);
    }
    painter.paintProjectiles(time, battle, false);
    painter.paintSovereignSwordsAndSparks(time, false, painter.vfxFrontCtx ?? painter.ctx, lighting.fctx);
    const front = painter.paintEffects(time, false, 'front');
    const pilferFront = painter.paintPilferFront(time, false);
    painter.paintWebglEffects(battle);
    if (foreground) {
      const fgCtx = painter.vfxFrontCtx ?? painter.ctx;
      fgCtx.drawImage(foreground, 0, 0, 480, 270);
    }
    painter.paintStealBanners(time);
    if (mood) lighting.paintAoEMood(mood, null);
    lighting.paintEffectBloom([...back, ...front, ...pilferFront], null, reducedMotion.matches);
    lighting.flushGpuStageFx?.();
  }, () => sequence ? 1 : speedFactor());

  return { stage, zoom, playMove, canPlay, viewChoices, actionStatus, cancelMove() {
    sequence = null;
    actor.actAt = actor.hitAt = dummy.hitAt = -Infinity;
    painter.reset();
    actionStatus.textContent = 'Ready';
  } };
}

function moveCard(key, move, playMove, edit, remove, picker) {
  const cls = inferSkillClassification(move);
  const color = classificationColor('skill', cls, move.color);
  const icon = image(moveIcon(key, move));
  const trigger = () => playMove(move, move.name ?? key);
  const iconBtn = button([icon], trigger, 'move-icon-btn');
  iconBtn.setAttribute('aria-label', 'Play ' + (move.name ?? key));
  const title = picker
    ? el('div', 'move-picker-wrap', classDot(color, cls), picker)
    : button([classDot(color, cls), el('span', 'move-name', move.name ?? key), el('span', 'class-tag', cls)], trigger, 'move-trigger');
  const play = button('\u25b6 Play', trigger, 'cue');
  play.setAttribute('aria-label', 'Play ' + (move.name ?? key));
  const rowEl = el('div', 'move-row', iconBtn, title, play, button('Edit', edit), ...(remove ? [remove] : []));
  rowEl.style.setProperty('--row-cls', color);
  return rowEl;
}

function heroesTab() {
  const heroes = draft.HEROES;
  const hero = heroes[heroIndex];
  const bodySwitch = segments('Hero workspace', options(['Party', 'Skills']), heroPane, (value) => {
    heroPane = value; elapsed = 0; render();
  });
  const add = button('+ New Hero', () => {
    const index = heroes.length;
    const id = unique('hero_', (key) => heroes.some((unit) => unit.id === key));
    const skills = Object.entries(draft.ABILITIES)
      .filter(([key, move]) => !['attack', 'defend'].includes(key) && !move.cost).map(([key]) => key);
    heroes.push({ ...clone(hero), id, name: 'New Hero', x: 168 + index % 3 * 36,
      y: 188 + index * 14, skills, souls: [], commands: ['attack', 'defend', ...skills] });
    heroIndex = index;
    commit();
    render();
  }, 'add');
  add.disabled = heroes.length >= 12;
  const portraits = [];
  const roster = heroPane === 'Skills' ? skillRail(bodySwitch) : organizerRail({
    title: 'Party', sectionKey: 'Heroes', top: bodySwitch,
    items: heroes.map((unit, index) => ({ unit, index, order: index })),
    getFolder: ({ unit }) => unit.folder,
    setFolder: ({ unit }, folder) => assignFolder(unit, folder),
    getSearch: ({ unit }) => [unit.name, unit.job, unit.row, unit.folder].filter(Boolean).join(' '),
    extraFilter: {
      label: 'Filter heroes by row', choices: [['all', 'All rows'], ['Front', 'Front'], ['Back', 'Back']],
      match: ({ unit }, value) => unit.row === value,
    },
    sortChoices: [['manual', 'Party order'], ['name', 'Name'], ['hp', 'HP']],
    compare: (mode, a, b) => mode === 'hp' ? b.unit.hp - a.unit.hp : byText(a.unit.name, b.unit.name),
    onReorder: (from, to, after) => {
      reorder(heroes, from.index, to.index, after);
      syncPartyFormation(heroes);
      heroIndex = heroes.indexOf(hero);
      commit();
      render();
    },
    onListRefresh: () => { portraits.length = 0; },
    renderRow: ({ unit, index }) => {
      const port = canvas(44, 44, unit.name);
      const paint = () => drawHeroPortrait(port, assets.heroRig.parts, unit, { bottomAlign: false, pad: 3 });
      paint();
      portraits.push(paint);
      return row(() => unit.name, () => unit.job + ' / ' + format(unit.hp) + ' HP',
        port, unit === hero, restartPreview(() => { heroIndex = index; }));
    },
    add,
  });
  labels.push(() => portraits.forEach((paint) => paint()));

  const trainingMob = Object.values(draft.ENEMY_TEMPLATES).find(({ sprite }) => sprite === 'enemy_moss_golem')
    ?? Object.values(draft.ENEMY_TEMPLATES)[0];
  const bench = duel('Heroes', hero, trainingMob, (time) => {
    const seconds = time / GAME_TIME_SCALE;
    const duration = HERO_CLIP_DURATIONS[pose] ?? 1.5;
    const offset = heroLoopingClips.has(pose) ? seconds % duration :
      pose === 'ko' ? seconds : seconds % (duration + .35);
    return { name: pose, time: Math.min(offset, duration), phase: 0 };
  });
  const selectedSkill = heroPane === 'Skills' ? draft.ABILITIES[skillKey] : null;
  if (queuedAutoPlay?.tab === 'Heroes & Skills' && draft.ABILITIES[queuedAutoPlay.key]) {
    const moveToPlay = draft.ABILITIES[queuedAutoPlay.key];
    queuedAutoPlay = null;
    queueMicrotask(() => bench.playMove(moveToPlay, moveToPlay.name));
  }
  const controls = toolbar(bench.viewChoices, field('Pose', select(pose, options(heroPoseNames), (value) => {
    pose = value; elapsed = 0; bench.cancelMove();
  })), bench.zoom.control, bench.canPlay);
  const selectHero = field('Preview hero', select(hero.id, heroes.map(({ id, name }) => [id, name]),
    (id) => { heroIndex = heroes.findIndex((h) => h.id === id); elapsed = 0; render(); }));
  const center = bench.zoom.attachStage(preview(() => selectedSkill?.name ?? hero.name,
    () => selectedSkill ? hero.name + ' / ' + inferSkillClassification(selectedSkill) :
      hero.job + ' / ' + hero.row + ' row', bench.stage, controls,
    [bench.actionStatus, ...(selectedSkill ? [selectHero, button('\u25b6 Play Selected',
      () => bench.playMove(selectedSkill, selectedSkill.name), 'cue')] : [])], 'duel-preview'));

  const equipped = [...hero.skills, ...hero.souls];
  const available = Object.entries(draft.ABILITIES).filter(([key]) =>
    !equipped.includes(key) && !['attack', 'defend'].includes(key));
  const picker = select('', [['', '+ Equip skill'], ...available.map(([key, move]) => [key, move.name])], (key) => {
    if (!key) return;
    (draft.ABILITIES[key].cost ? hero.souls : hero.skills).push(key);
    if (hero.unequipped) hero.unequipped = hero.unequipped.filter((id) => id !== key);
    syncCommands(hero);
    commit();
    render();
  });
  const cards = equipped.map((key) => {
    const move = draft.ABILITIES[key];
    return moveCard(key, move, bench.playMove, () => {
      heroPane = 'Skills';
      skillKey = key;
      queuedAutoPlay = { tab: 'Heroes & Skills', key };
      render();
    },
      destructive('Unequip', 'Unequip Skill?', 'Remove ' + move.name + ' from ' + hero.name + '\u2019s loadout?', () => {
        const list = move.cost ? hero.souls : hero.skills;
        list.splice(list.indexOf(key), 1);
        (hero.unequipped ??= []).push(key);
        syncCommands(hero);
        commit();
        render();
      }));
  });
  const dock = el('section', 'dock', el('header', 'dock-head', el('h2', '', 'Hero Skills & FX'), picker),
    el('div', 'dock-rows', ...cards));
  const removeHero = destructive('Remove Hero', 'Remove Hero?', 'Remove ' + hero.name + ' from the party?', () => {
    if (hero.id === 'ronin' || hero.id === 'rowan' || hero.id === 'vex' || hero.id === 'lucian') markRemoved('HEROES', hero.id);
    heroes.splice(heroIndex, 1);
    heroIndex = Math.min(heroIndex, heroes.length - 1);
    commit();
    render();
  });
  removeHero.disabled = heroes.length <= 1;
  const fields = selectedSkill
    ? moveInspector(skillKey, selectedSkill, false, roster, null, () => bench.playMove(selectedSkill, selectedSkill.name))
    : [
    section('Identity', grid(textField(hero, 'name', 'Name'), textField(hero, 'job', 'Job')),
      folderField(hero, 'folder', roster.datalistId, roster.refresh), choice(hero, 'row', 'Row', options(['Front', 'Back']))),
    section('Combat stats', grid(numberField(hero, 'hp', 'HP', 1, 1000000),
      numberField(hero, 'mp', 'MP', 1, 9999),
      numberField(hero, 'rate', 'Speed', .05, 10, .01),
      numberField(hero, 'attack', 'ATK', 0, 100000), numberField(hero, 'magic', 'MAG', 0, 100000),
      numberField(hero, 'def', 'DEF', 0, 1, .01), numberField(hero, 'res', 'RES', 0, 1, .01))),
    section('Gear', grid(...Object.entries(DOLL_CATALOG).map(([key, pieces]) =>
      choice(hero.loadout, key, slotLabels[key] || slots[key], pieces.map(({ id, label }) => [id, label]))))),
    removeHero,
  ];
  return workbench(roster.aside, el('div', 'center-column', center, dock), inspector(...fields));
}

function syncCommands(hero) {
  hero.commands = [...new Set(['attack', 'defend', ...hero.skills, ...hero.souls])];
}

function monsterClassificationSection(monster, key, roster) {
  const currentClass = inferMonsterClass(monster);
  const classOptions = [
    ['Weak', 'Weak (1 atk)'],
    ['Strong', 'Strong (2 atk)'],
    ['Elite', 'Elite (3+ moves)'],
    ['Boss', 'Boss'],
    ['GrandBoss', 'GrandBoss'],
  ];
  const classSelect = select(currentClass, classOptions, (value) => {
    monster.monsterClass = value;
    monster.boss = value === 'Boss' || value === 'GrandBoss';
    monster.grandBoss = value === 'GrandBoss';
    commit();
    render();
  });
  classSelect.setAttribute('aria-label', 'Monster class');

  const zoneTitles = Object.values(draft.ZONES ?? {}).map((z) => z.title).filter(Boolean);
  const customRegions = Object.entries(draft.ENEMY_TEMPLATES ?? {})
    .map(([k, u]) => inferMonsterRegion(u, k, draft.ZONES))
    .filter((r) => r && r !== 'Unassigned' && !zoneTitles.includes(r));
  const regionPresets = [...new Set([...zoneTitles, ...customRegions])];
  const currentRegion = inferMonsterRegion(monster, key, draft.ZONES);
  const isPresetRegion = regionPresets.includes(currentRegion);

  const customRegionInput = el('input');
  customRegionInput.type = 'text';
  customRegionInput.maxLength = 48;
  customRegionInput.placeholder = 'Custom region';
  customRegionInput.setAttribute('aria-label', 'Custom region');
  customRegionInput.value = monster.region ?? (isPresetRegion ? '' : currentRegion);
  customRegionInput.hidden = isPresetRegion;
  customRegionInput.addEventListener('input', () => {
    const v = customRegionInput.value.trim();
    if (v) monster.region = v;
    else delete monster.region;
    commit();
    roster.refresh();
  });

  const regionSelect = select(isPresetRegion ? currentRegion : '__custom__', [
    ...regionPresets.map((r) => [r, r]),
    ['__custom__', 'Custom\u2026'],
  ], (value) => {
    if (value === '__custom__') {
      customRegionInput.hidden = false;
      customRegionInput.focus({ preventScroll: true });
    } else {
      monster.region = value;
      customRegionInput.hidden = true;
      commit();
      roster.refresh();
    }
  });
  regionSelect.setAttribute('aria-label', 'Monster region');

  const raceInput = el('input');
  raceInput.type = 'text';
  raceInput.maxLength = 48;
  raceInput.placeholder = 'TBD \u2014 will settle later';
  raceInput.setAttribute('aria-label', 'Race / Type');
  raceInput.value = monster.race ?? '';
  raceInput.addEventListener('input', () => {
    const v = raceInput.value.trim();
    if (v) monster.race = v;
    else delete monster.race;
    commit();
    roster.refresh();
  });

  return section('Classification',
    field('Class', classSelect),
    field('Region', regionSelect),
    customRegionInput,
    field('Race / Type', raceInput));
}

function monstersTab() {
  const templates = draft.ENEMY_TEMPLATES;
  if (!Object.hasOwn(templates, mobId)) mobId = Object.keys(templates)[0];
  const monster = templates[mobId];
  const rig = assets.mobs.manifest[monster.sprite];
  if (!Object.hasOwn(rig.clips, clip)) clip = 'idle';
  const selected = rig.clips[clip];
  bone = rig.layers.includes(bone) ? bone : rig.layers[0];
  const entries = Object.entries(templates).map(([key, unit], order) => ({ key, unit, order }));
  const mobThumbPainters = new Map();
  const paintMobThumb = (key, unit, art, painter) => {
    const [width, height] = assets.mobs.manifest[unit.sprite].size;
    const ratio = Math.min(1, 42 / Math.max(width, height));
    painter.ctx.setTransform(1, 0, 0, 1, 0, 0);
    painter.ctx.clearRect(0, 0, art.width, art.height);
    painter.ctx.translate(Math.round((48 - width * ratio) / 2), Math.round((48 - height * ratio) / 2));
    painter.ctx.scale(ratio, ratio);
    painter.drawMobRig(unit, { now: 0 }, 0, 0, { clip: { name: 'idle', time: 0 } });
  };
  const roster = organizerRail({
    title: 'Monsters', sectionKey: 'Monsters', items: entries,
    getFolder: ({ unit }) => unit.folder,
    setFolder: ({ unit }, folder) => assignFolder(unit, folder),
    getSearch: ({ key, unit }) => [key, unit.name, unit.level, unit.folder, inferMonsterClass(unit), inferMonsterRegion(unit, key, draft.ZONES), unit.race, ...unit.weak, ...unit.resist].filter(Boolean).join(' '),
    extraFilters: [
      {
        key: 'class',
        label: 'Filter monsters by class',
        getChoices: () => [
          ['all', 'All Classes'],
          ['Weak', 'Weak (1 atk)'],
          ['Strong', 'Strong (2 atk)'],
          ['Elite', 'Elite (3+ moves)'],
          ['Boss', 'Boss'],
          ['GrandBoss', 'GrandBoss'],
        ],
        match: ({ unit }, value) => inferMonsterClass(unit) === value,
      },
      {
        key: 'region',
        label: 'Filter monsters by region',
        getChoices: () => {
          const regions = [...new Set(Object.entries(templates).map(([k, u]) => inferMonsterRegion(u, k, draft.ZONES)).filter(Boolean))].sort(byText);
          return [['all', 'All Regions'], ...regions.map((r) => [r, r])];
        },
        match: ({ key, unit }, value) => inferMonsterRegion(unit, key, draft.ZONES) === value,
      },
      {
        key: 'race',
        label: 'Filter monsters by race or type',
        getChoices: () => {
          const races = [...new Set(Object.values(templates).map((u) => (u.race ?? '').trim()).filter(Boolean))].sort(byText);
          return [['all', 'Race / Type (TBD)'], ...races.map((r) => [r, r])];
        },
        match: ({ unit }, value) => (unit.race ?? '').trim() === value,
      },
    ],
    sortChoices: [['manual', 'Default order'], ['name', 'Name'], ['hp', 'HP']],
    compare: (mode, a, b) => mode === 'hp' ? b.unit.hp - a.unit.hp : byText(a.unit.name, b.unit.name),
    onListRefresh: () => { mobThumbPainters.clear(); },
    renderRow: ({ key, unit }) => {
      const art = canvas(48, 48, unit.name);
      const painter = new Renderer(art, assets);
      paintMobThumb(key, unit, art, painter);
      const repaintThumb = () => paintMobThumb(key, unit, art, painter);
      mobThumbPainters.set(key, repaintThumb);
      const unitRig = assets.mobs.manifest[unit.sprite];
      const unitParts = assets.mobs.parts[unit.sprite];
      if (unitRig?.layers?.some((l) => !Object.hasOwn(unitParts ?? {}, l))) {
        assets.ensureMob?.(unit.sprite).then(() => mobThumbPainters.get(key)?.());
      }
      const cls = inferMonsterClass(unit);
      const color = monsterClassColor(cls);
      return row(() => unit.name, () => {
        const c = inferMonsterClass(unit);
        const r = inferMonsterRegion(unit, key, draft.ZONES);
        return [c, r, unit.race, unit.level, format(unit.hp) + ' HP'].filter(Boolean).join(' \u00b7 ');
      }, art, key === mobId, restartPreview(() => { mobId = key; visible = {}; }), color, cls);
    },
  });
  const position = (time) => selected.loop && playing ? time % selected.duration : Math.min(time, selected.duration);
  const speedRange = el('input');
  speedRange.type = 'range';
  speedRange.min = .25;
  speedRange.max = 2.5;
  speedRange.step = .25;
  speedRange.value = speed;
  const speedLabel = el('output', '', speed.toFixed(2) + '\u00d7');
  speedRange.addEventListener('input', () => {
    speed = speedRange.valueAsNumber;
    speedLabel.textContent = speed.toFixed(2) + '\u00d7';
  });
  const timeline = el('input');
  timeline.type = 'range';
  timeline.min = 0;
  timeline.max = 100;
  timeline.step = .1;
  const stamp = el('output');
  const alden = draft.HEROES.find(({ id }) => id === 'alden') ?? aldenDummy;
  const bench = duel('Monsters', monster, alden, (time) => {
    const pos = position(time);
    if (playing && !selected.loop && pos === selected.duration) {
      playing = false;
      bench.canPlay.textContent = 'Play';
    }
    timeline.value = 100 * pos / selected.duration;
    const value = pos.toFixed(2) + ' / ' + selected.duration.toFixed(2) + ' s';
    if (stamp.value !== value) stamp.value = value;
    return { name: clip, time: selected.loop ? Math.min(pos, selected.duration - .0001) : pos };
  }, () => speed, () => ({ visible, pivots: showBones, embers: showEmbers }));
  timeline.addEventListener('input', () => {
    bench.cancelMove();
    playing = false;
    bench.canPlay.textContent = 'Play';
    elapsed = timeline.valueAsNumber / 100 * selected.duration;
  });
  bench.canPlay.addEventListener('click', () => {
    if (playing && !selected.loop && elapsed >= selected.duration) elapsed = 0;
  });

  const catalog = draft.ENEMY_MOVES;
  const moveChoices = Object.entries(catalog).map(([id, move]) => [id, move.name ?? id]);
  const editMove = (key) => {
    skillKey = key;
    mobPane = 'Move FX';
    queuedAutoPlay = { tab: 'Monsters', key };
    elapsed = 0;
    render();
  };
  if (queuedAutoPlay?.tab === 'Monsters' && catalog[queuedAutoPlay.key]) {
    const moveToPlay = catalog[queuedAutoPlay.key];
    const playName = moveToPlay.name ?? queuedAutoPlay.key;
    queuedAutoPlay = null;
    queueMicrotask(() => bench.playMove(moveToPlay, playName));
  }
  const aiCards = monster.ai.map((key, index) => {
    const moveSelect = select(key, moveChoices, (value) => { set(monster.ai, index, value); render(); });
    moveSelect.setAttribute('aria-label', 'AI move ' + (index + 1));
    const remove = destructive('\u00d7', 'Remove AI Move?', 'Remove ' + (catalog[key].name ?? key) + ' from ' + monster.name + '\u2019s move order?', () => {
      monster.ai.splice(index, 1); commit(); render();
    });
    remove.setAttribute('aria-label', 'Remove AI move ' + (index + 1));
    remove.disabled = monster.ai.length === 1;
    return dropTarget(dragSource(moveCard(key, catalog[key], bench.playMove, () => editMove(key), remove, moveSelect),
      'ai-order', index), 'ai-order', (from, after) => {
      reorder(monster.ai, from, index, after);
      commit(); render();
    }, true);
  });
  const add = button('+ Add Move', () => { monster.ai.push(moveChoices[0][0]); commit(); render(); });
  add.disabled = monster.ai.length >= 100;
  const dockChildren = [el('div', 'dock-rows', ...aiCards)];
  if (monster.boss) {
    const key = monster.ultimate ?? 'Inferno Breath';
    const picker = select(key, moveChoices, (value) => { set(monster, 'ultimate', value); render(); });
    picker.setAttribute('aria-label', 'Ultimate move');
    dockChildren.push(el('h3', 'dock-label', 'Ultimate'), moveCard(key, catalog[key], bench.playMove, () => editMove(key), null, picker));
  }
  const dock = el('section', 'dock', el('header', 'dock-head', el('h2', '', 'Moves & Skill FX'),
    toolbar(add, button('+ New Move', () => createMove(true)))), ...dockChildren);
  const nav = segments('Monster inspector', options(['Stats', 'Move FX', 'Rig']), mobPane, (value) => {
    mobPane = value; render();
  });
  const moveId = Object.hasOwn(catalog, skillKey) ? skillKey : monster.ai[0];
  const panes = {
    Stats: () => [
      section('Monster', textField(monster, 'name', 'Name'),
        folderField(monster, 'folder', roster.datalistId, roster.refresh), unitStats(monster),
        numberField(monster, 'loot', 'Loot', 0, 999),
        input('Weaknesses', listText(monster.weak), (value) => set(monster, 'weak', parseList(value))),
        input('Resistances', listText(monster.resist), (value) => set(monster, 'resist', parseList(value)))),
      monsterClassificationSection(monster, mobId, roster),
    ],
    'Move FX': () => [field('Move', select(moveId, moveChoices, editMove)),
      button('\u25b6 Play Selected', () => bench.playMove(catalog[moveId], catalog[moveId].name ?? moveId), 'cue'),
      ...moveInspector(moveId, catalog[moveId], true, null, rig, () => bench.playMove(catalog[moveId], catalog[moveId].name ?? moveId))],
    Rig: () => {
      const auraSelect = select(rig.emberStyle ?? 'ember', MOB_EMBER_STYLES.map((s) => [s.id, s.label]),
        (value) => set(rig, 'emberStyle', value));
      if (!rig.embers?.length) auraSelect.disabled = true;
      return [section('Animation', numberField(selected, 'duration', 'Clip duration (s)', .05, 30, .01),
        check('Show bone pivots', showBones, (value) => { showBones = value; }),
        check('Show embers', showEmbers, (value) => { showEmbers = value; }),
        field('Aura style', auraSelect),
        field('Layer', select(bone, rig.layers.map((key) => [key, humanize(key)]), (value) => { bone = value; render(); })),
        grid(...['X', 'Y'].map((axis, index) => numberField(rig.bones[bone].pivot, index, 'Pivot ' + axis, -256, 512, .1)))),
      section('Layer visibility', ...rig.layers.map((key) => check(humanize(key), visible[key] !== false,
        (value) => { visible[key] = value; })))];
    },
  };
  const controls = toolbar(bench.viewChoices, field('Clip', select(clip, options(Object.keys(rig.clips)), (value) => {
    clip = value; elapsed = 0; render();
  })), bench.zoom.control, bench.canPlay);
  const previewNode = bench.zoom.attachStage(preview(() => monster.name,
    () => [inferMonsterClass(monster), inferMonsterRegion(monster, mobId, draft.ZONES), monster.level].filter(Boolean).join(' \u00b7 '),
    bench.stage, controls, [field('Timeline', timeline), stamp, field('Speed', speedRange), speedLabel, bench.actionStatus], 'duel-preview'));
  return workbench(roster.aside, el('div', 'center-column', previewNode, dock), inspector(nav, ...panes[mobPane]()));
}

const moveKinds = ['damage', 'magic', 'heal', 'buff', 'guard'];

function createMove(enemy, soul = false) {
  const catalog = enemy ? draft.ENEMY_MOVES : draft.ABILITIES;
  const key = unique(enemy ? 'New Enemy Move' : soul ? 'soul_break' : 'skill', (id) => Object.hasOwn(catalog, id));
  const name = enemy ? key : soul ? 'New Soul Break' : 'New Skill';
  catalog[key] = { name, label: enemy ? 'Strike' : 'New Move', power: enemy ? 400 : 1.3,
    cast: .8, effect: 'sword-slash', sound: 'slash', ...(soul ? { cost: 100, folder: 'Soul Breaks' } : { uses: 4 }) };
  delete draft.STUDIO_REMOVED[(enemy ? 'ENEMY_MOVES:' : 'ABILITIES:') + key];
  if (enemy) {
    mobPane = 'Move FX';
  } else {
    for (const hero of draft.HEROES) {
      (soul ? hero.souls : hero.skills).push(key);
      syncCommands(hero);
    }
  }
  skillKey = key;
  elapsed = 0;
  commit();
  render();
}

function skillRail(top) {
  const entries = Object.entries(draft.ABILITIES).map(([key, move], order) => ({ key, move, order }));
  if (!Object.hasOwn(draft.ABILITIES, skillKey)) skillKey = entries[0].key;
  return organizerRail({
    title: 'Skills', sectionKey: 'Skills', top, items: entries,
    getFolder: ({ move }) => move.folder,
    setFolder: ({ move }, folder) => assignFolder(move, folder),
    getSearch: ({ key, move }) => [key, move.name, move.label, move.folder, inferSkillClassification(move), ...(move.elements ?? [])].filter(Boolean).join(' '),
    extraFilter: {
      label: 'Filter skills by classification',
      choices: [['all', 'All skills'], ['arts', 'Arts (All)'], ['magic', 'Magic'], ['skill', 'Hero skills'], ['soul', 'Soul Breaks'],
        ...Object.keys(SKILL_CLASSIFICATIONS).map((c) => ['cls:' + c, c])],
      match: ({ key, move }, value) => value === 'arts'
        ? isArtAbility(key, move)
        : value === 'magic'
          ? !['attack', 'defend'].includes(key) && !isArtAbility(key, move)
          : value.startsWith('cls:')
            ? inferSkillClassification(move) === value.slice(4)
            : Boolean(move.cost) === (value === 'soul'),
    },
    sortChoices: [['manual', 'Default order'], ['name', 'Name'], ['cast', 'Cast time']],
    compare: (mode, a, b) => mode === 'cast' ? a.move.cast - b.move.cast : byText(a.move.name, b.move.name),
    renderRow: ({ key, move }) => {
      const cls = inferSkillClassification(move);
      const color = classificationColor('skill', cls, move.color);
      return row(() => move.name, () => [inferSkillClassification(move), move.cost ? move.cost + ' SB' : (move.uses !== undefined ? move.uses + ' uses' : 'Unlimited')].join(' / '),
        image(moveIcon(key, move)), key === skillKey,
        () => {
          skillKey = key;
          queuedAutoPlay = { tab: 'Heroes & Skills', key };
          elapsed = 0;
          render();
        }, color);
    },
    add: el('div', 'toolbar rail-add', button('+ New Skill', () => createMove(false), 'add'),
      button('+ Soul Break', () => createMove(false, true), 'add')),
  });
}

function moveListField(move, key, label, parse, max) {
  const node = el('input');
  node.value = (move[key] ?? []).map((value) => Array.isArray(value) ? value.join('/') : value).join(', ');
  node.addEventListener('input', () => node.setCustomValidity(''));
  node.addEventListener('change', () => {
    const parts = parseList(node.value);
    const values = parts.map(parse);
    const validTimes = key !== 'waveTimes' || values.every((time, i) => i === 0 || time > values[i - 1]);
    const validWeights = key !== 'waveWeights' || !values.length || values.length === move.waveTimes?.length;
    if (values.length > max || values.includes(null) || !validTimes || !validWeights) {
      node.setCustomValidity('Check the format and values for ' + label.toLowerCase() + '.');
      node.reportValidity();
      return;
    }
    if (key === 'waveTimes' && move.waveWeights && move.waveWeights.length !== values.length) {
      delete move.waveWeights;
      set(move, key, values.length ? values : undefined);
      render();
      return;
    }
    set(move, key, values.length ? values : undefined);
  });
  return field(label, node);
}

function boundedValue(text, max) {
  const value = Number(text);
  return text.trim() && Number.isFinite(value) && value >= 0 && value <= max ? value : null;
}

function moveInspector(key, move, enemy, roster, rig, onPreview) {
  const soul = Boolean(move.cost);
  const basic = ['attack', 'defend'].includes(key);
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
    commit(); render();
  }));
  const defaultTarget = kind === 'guard' ? 'self' : ['heal', 'buff'].includes(kind) ? 'ally' : move.party ? 'allEnemies' : 'enemy';
  const targetField = field('Target', select(move.target ?? defaultTarget, options(targets), (value) => {
    delete move.party;
    set(move, 'target', value);
  }));
  const changeCategory = (value) => {
    if (value === 'soul') { delete move.uses; move.cost = 100; }
    else { delete move.cost; move.uses = 4; }
    for (const hero of draft.HEROES) {
      const source = value === 'soul' ? hero.skills : hero.souls;
      const target = value === 'soul' ? hero.souls : hero.skills;
      if (source.includes(key)) target.push(...source.splice(source.indexOf(key), 1));
      syncCommands(hero);
    }
    commit(); render();
  };
  const clips = enemy ? [...new Set([...Object.keys(rig.clips), ...(move.clip ? [move.clip] : [])])] : [];
  const testSound = button('Test Sound', () => { sound.unlock(); sound.play(move.sound); });
  const remove = destructive(enemy ? 'Delete Move' : soul ? 'Delete Soul Break' : 'Delete Skill',
    enemy ? 'Delete Move?' : soul ? 'Delete Soul Break?' : 'Delete Skill?',
    'Delete ' + (move.name ?? key) + ' and remove it from every loadout and move order that uses it?', () => {
      const catalog = enemy ? draft.ENEMY_MOVES : draft.ABILITIES;
      delete catalog[key];
      markRemoved(enemy ? 'ENEMY_MOVES' : 'ABILITIES', key);
      if (enemy) {
        const fallback = Object.keys(catalog).find((id) => id !== 'Inferno Breath') ?? 'Inferno Breath';
        for (const mob of Object.values(draft.ENEMY_TEMPLATES)) {
          mob.ai = mob.ai.filter((id) => id !== key);
          if (!mob.ai.length) mob.ai.push(fallback);
          if (mob.ultimate === key) delete mob.ultimate;
        }
      } else {
        for (const hero of draft.HEROES) {
          hero.skills = hero.skills.filter((id) => id !== key);
          hero.souls = hero.souls.filter((id) => id !== key);
          if (hero.unequipped) hero.unequipped = hero.unequipped.filter((id) => id !== key);
          syncCommands(hero);
        }
      }
      skillKey = undefined;
      commit(); render();
    });
  remove.disabled = basic || key === 'Inferno Breath';
  return [
    section('Identity', input('Name', move.name ?? key, (value) => set(move, 'name', value), { maxLength: 100 }),
      textField(move, 'label', 'Short label', { maxLength: 48 }),
      ...(roster ? [folderField(move, 'folder', roster.datalistId, roster.refresh)] : []),
      ...(!enemy && !basic ? [field('Category', select(soul ? 'soul' : 'skill',
        [['skill', 'Hero Skill'], ['soul', 'Soul Break']], changeCategory))] : [])),
    classificationSection('skill', move, {
      onColorChange: () => roster?.refresh(),
      onPreview,
    }),
    section('Combat', grid(kindField, targetField),
      grid(kind === 'heal' ? numberField(move, 'heal', 'Heal', 0, 100000) :
        numberField(move, 'power', 'Power', 0, 100000, .01, !['damage', 'magic'].includes(kind)),
      numberField(move, 'hits', 'Hits', 1, 30, 1, true)),
      ...(kind === 'heal' ? [numberField(move, 'revive', 'Revive (% HP)', 0, 100, 1, true)] : []),
      grid(input('Cast (s)', move.cast ?? (key === 'Inferno Breath' ? 3.2 : .74), (value) => set(move, 'cast', value),
        { type: 'number', min: .05, max: 30, step: .01 }),
      basic ? field('Uses', el('span', 'note', 'Unlimited')) :
        soul ? numberField(move, 'cost', 'Soul Break cost', 1, 300) :
          numberField(move, 'uses', 'Uses', 0, 999, 1, true)),
      ...(!enemy && !basic && !soul ? [numberField(move, 'mp', 'MP cost', 0, 999, 1, true)] : []),
      input('Elements', listText(move.elements ?? []), (value) => { set(move, 'elements', parseList(value)); roster?.refresh(); }),
      grid(choice(move, 'status', 'Status', [['', 'None'], ...options(STATUS_NAMES)], ''),
        numberField(move, 'duration', 'Duration (s)', 0, 300, .01, true))),
    section('Effects', choice(move, 'effect', 'VFX sheet', [['', 'None'], ...options(EFFECT_CHOICES)], ''),
      choice(move, 'extra', 'Extra VFX', [['', 'None'], ...options(EFFECT_CHOICES)], ''),
      ...(enemy ? [
        choice(move, 'clip', 'Animation clip', [['', 'Default attack'], ...options(clips)], ''),
        grid(numberField(move, 'clipSpeed', 'Clip speed', .1, 10, .05, true),
          choice(move, 'lunge', 'Lunge profile', [['', 'Auto'], ['none', 'None'], ['heavy', 'Heavy'], ['double', 'Double']], '')),
      ] : [check('Aerial attack', move.jump, (value) => set(move, 'jump', value))]),
      choice(move, 'icon', 'Icon', [['', 'Automatic'], ...options(ICONS)], ''),
      choice(move, 'sound', 'Sound', [['', 'None'], ...options(SOUND_CUES)], ''), testSound),
    section('Timing & impacts', grid(
      numberField(move, 'hitDelay', 'Hit delay (s)', 0, 5, .01, true),
      numberField(move, 'effectDelay', 'Effect delay (s)', 0, 5, .01, true)),
    moveListField(move, 'waveTimes', 'Wave times (seconds, comma-separated)', (text) => boundedValue(text, 15), 20),
    moveListField(move, 'waveWeights', 'Wave weights (comma-separated)', (text) => boundedValue(text, 10), 20),
    moveListField(move, 'hitFx', 'Hit effects (sheet IDs, comma-separated)', (text) => VFX.includes(text) ? text : null, 12),
    moveListField(move, 'shakes', 'Shakes (seconds/strength, comma-separated)', (text) => {
      const pair = text.split('/');
      if (pair.length !== 2) return null;
      const values = [boundedValue(pair[0], 15), boundedValue(pair[1], 12)];
      return values.includes(null) ? null : values;
    }, 20)),
    remove,
  ];
}

function itemsTab() {
  const items = draft.ITEMS;
  const parts = Object.values(items);
  const selected = items[itemId] ?? parts[0];
  const entries = parts.map((item, order) => ({ item, order }));
  const add = button('+ Add Item', () => {
    const id = unique('item', (key) => Object.hasOwn(items, key));
    delete draft.STUDIO_REMOVED['ITEMS:' + id];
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
    setFolder: ({ item }, folder) => assignFolder(item, folder),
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
  const removeItem = destructive('Delete Item', 'Delete Item?', 'Remove ' + selected.name + ' from the starting pouch?', () => {
    delete items[selected.id];
    markRemoved('ITEMS', selected.id);
    itemId = Object.keys(items)[0];
    commit();
    render();
  });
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
  const group = { weapon: 'weapons', outfit: 'outfits', headgear: 'headgear', cape: 'capes', hair: 'hair' }[gear];
  const doll = assets.doll;
  const [w, h] = gear === 'weapon' ? doll.manifest.weaponSize : doll.manifest.frameSize;
  const entries = DOLL_CATALOG[gear].map(({ id, label }, order) => ({
    id, label, order, key: gear + ':' + id,
    equipped: draft.HEROES.filter(({ loadout }) => loadout[gear] === id).map((hero) => hero.name),
  }));
  const getFolder = ({ key }) => draft.GEAR_FOLDERS[key] ?? '';
  const setFolder = ({ key }, folder) => {
    if (folder) draft.GEAR_FOLDERS[key] = folder;
    else delete draft.GEAR_FOLDERS[key];
  };
  const gallery = organizerRail({
    title: slots[gear], sectionKey: 'Gear', scope: 'Gear:' + gear, items: entries, gallery: true,
    getFolder, setFolder,
    getSearch: ({ id, label, equipped, key }) => [id, label, ...equipped, getFolder({ key })].filter(Boolean).join(' '),
    extraFilter: {
      label: 'Filter gear by equipped status',
      choices: [['all', 'All gear'], ['equipped', 'Equipped'], ['unequipped', 'Unequipped']],
      match: ({ equipped }, value) => Boolean(equipped.length) === (value === 'equipped'),
    },
    sortChoices: [['manual', 'Default order'], ['name', 'Name']],
    compare: (_, a, b) => byText(a.label, b.label),
    renderRow: ({ id, label, equipped }) => {
      let artNode = el('span', 'note', 'None');
      if (id !== 'none') {
        const art = canvas(gear === 'weapon' ? 184 : 120, 120, label, 1);
        const sheet = doll[group]?.[id];
        if (drawHeroGearPreview(art, assets.heroRig.parts, gear, id)) artNode = art;
        else if (sheet) {
          artNode = canvas(w, h, label, 3);
          artNode.getContext('2d').drawImage(sheet, 0, 0, w, h, 0, 0, w, h);
        }
      }
      return el('figure', 'gear-card', el('div', 'gear-art', artNode), el('figcaption', '',
        el('strong', '', label), el('code', '', id),
        el('span', 'note', equipped.length ? equipped.join(' / ') : 'Unequipped')));
    },
  });
  return el('section', '', nav, gallery.aside);
}

function newPlacement(index) {
  return { template: Object.keys(draft.ENEMY_TEMPLATES)[0], x: 58 + index % 3 * 28,
    y: 236 + Math.floor(index / 3) * 32, wideX: 96 + index % 3 * 48, wideY: 156 + Math.floor(index / 3) * 24 };
}

function roundsTab() {
  const zones = draft.ZONES;
  const zone = zones[zoneId];
  const rounds = zone.rounds;
  roundIndex = Math.min(roundIndex, rounds.length - 1);
  const round = rounds[roundIndex];
  placementIndex = Math.min(placementIndex, round.enemies.length - 1);
  const placement = round.enemies[placementIndex];
  const templates = draft.ENEMY_TEMPLATES;
  const selectPlacement = (index) => { placementIndex = index; render(); };
  const zonePicker = field('Zone', select(zoneId, Object.entries(zones).map(([id, data]) => [id, data.title]), (value) => {
    zoneId = value;
    roundIndex = placementIndex = elapsed = 0;
    render();
  }));
  const addRound = button('+ Add Round', () => {
    rounds.push({ name: 'New Round', stage: (zoneId === 'forest' || zoneId === 'bandit_trail') ? 'forest' : zoneId === 'mire' ? 'mire' : zoneId === 'caverns' ? 'caverns' : zoneId === 'passage' ? 'passage' : 'bridge', enemies: [newPlacement(0)] });
    roundIndex = rounds.length - 1;
    placementIndex = 0;
    battleTesting = false;
    commit(); render();
  }, 'add');
  addRound.disabled = rounds.length >= 30;
  const roster = organizerRail({
    title: 'Rounds', sectionKey: 'Rounds', scope: 'Rounds:' + zoneId, top: zonePicker,
    items: rounds.map((data, index) => ({ data, index, order: index })),
    getFolder: ({ data }) => data.folder,
    setFolder: ({ data }, folder) => assignFolder(data, folder),
    getSearch: ({ data, index }) => ['R' + (index + 1), data.name, stageNames[data.stage], data.folder,
      ...data.enemies.map((e) => templates[e.template].name)].filter(Boolean).join(' '),
    sortChoices: [['manual', 'Round order'], ['name', 'Name'], ['enemies', 'Most enemies']],
    compare: (mode, a, b) => mode === 'enemies' ? b.data.enemies.length - a.data.enemies.length : byText(a.data.name, b.data.name),
    renderRow: ({ data, index }) => row(() => 'R' + (index + 1) + ' / ' + data.name,
      () => stageNames[data.stage] + ' / ' + data.enemies.length + (data.enemies.length === 1 ? ' enemy' : ' enemies'),
      null, index === roundIndex, () => { roundIndex = index; placementIndex = 0; render(); }),
    onReorder: (source, target, after) => {
      reorder(rounds, source.index, target.index, after);
      roundIndex = rounds.indexOf(round);
      commit(); render();
    },
    add: addRound,
  });
  if (battleTesting) {
    sandboxZone = zoneId;
    sandboxRound = roundIndex + 1;
    return workbench(roster.aside, battleTestTab(round, zone), el('div', '', ''), 'battle-running');
  }
  const deleteRound = destructive('Delete Round', 'Delete Round?', 'Delete ' + round.name + ' and its enemy lineup?', () => {
    rounds.splice(roundIndex, 1);
    roundIndex = Math.min(roundIndex, rounds.length - 1);
    placementIndex = 0;
    commit(); render();
  });
  deleteRound.disabled = rounds.length === 1;

  function addEnemy(template, coordinates) {
    if (round.enemies.length >= 12) return;
    const enemy = { ...newPlacement(round.enemies.length), template };
    if (coordinates) [enemy.wideX, enemy.wideY] = coordinates;
    round.enemies.push(enemy);
    placementIndex = round.enemies.length - 1;
    commit(); render();
  }

  const removeEnemy = destructive('Remove Enemy', 'Remove Enemy?',
    'Remove ' + templates[placement.template].name + ' from ' + round.name + '?', () => {
      round.enemies.splice(placementIndex, 1);
      placementIndex = Math.min(placementIndex, round.enemies.length - 1);
      commit(); render();
    });
  removeEnemy.disabled = round.enemies.length === 1;
  const art = canvas(480, 270, 'Editable battle stage');
  const stage = el('div', 'stage-picture', art);
  const painter = new Renderer(art, assets);
  painter.arenaScale = Math.round(art.width / 480);
  painter.viewW = 480;
  painter.viewH = 270;
  const heroes = draft.HEROES.slice(0, MAX_BATTLE_HEROES).map((hero) => ({ ...hero, maxHp: hero.hp, status: {} }));
  const battle = { now: 0, combatTime: 0, stage: round.stage, heroes };
  const enemies = round.enemies.map((enemy, index) => ({ ...templates[enemy.template], ...enemy,
    id: 'placement-' + index, maxHp: enemy.hp ?? templates[enemy.template].hp, atb: 0, index }));
  const coordinate = (event) => {
    const rect = art.getBoundingClientRect();
    return [Math.round(clamp((event.clientX - rect.left) * 480 / rect.width, 0, 480)),
      Math.round(clamp((event.clientY - rect.top) * 270 / rect.height, 0, 270))];
  };
  const xy = el('output', 'stage-coordinates');
  const marks = round.enemies.map((enemy, index) => {
    const marker = button(String(index + 1), () => selectPlacement(index), 'marker', index === placementIndex);
    marker.dataset.placement = index;
    marker.setAttribute('aria-label', 'Select enemy ' + (index + 1) + ' / ' + templates[enemy.template].name);
    return marker;
  });
  stage.append(...marks);
  let drag = null;
  function updatePositions() {
    for (const [index, mark] of marks.entries()) {
      const unit = round.enemies[index];
      if (!unit) continue;
      mark.style.left = unit.wideX / 480 * 100 + '%';
      mark.style.top = unit.wideY / 270 * 100 + '%';
      mark.setAttribute('aria-pressed', String(index === placementIndex));
    }
    const unit = round.enemies[placementIndex];
    xy.value = 'X ' + unit.wideX + ' / Y ' + unit.wideY;
  }
  updatePositions();
  labels.push(updatePositions);
  animate((time) => {
    battle.now = battle.combatTime = time;
    const front = paintBackdrop(painter, round.stage);
    for (const unit of enemies) Object.assign(unit, round.enemies[unit.index]);
    const units = [...enemies, ...battle.heroes].sort((a, b) => painter.unitPos(a, battle)[1] - painter.unitPos(b, battle)[1]);
    for (const unit of units) painter.actor(unit, battle);
    if (front) painter.ctx.drawImage(front, 0, 0, 480, 270);
    const bounds = painter.bounds.get(enemies[placementIndex].id);
    if (bounds) {
      painter.ctx.strokeStyle = '#e4c17a';
      painter.ctx.strokeRect(bounds.x + .5, bounds.y + .5, bounds.w, bounds.h);
    }
  });

  stage.addEventListener('pointerdown', (event) => {
    if (event.button !== 0) return;
    const markerIndex = event.target.closest('[data-placement]')?.dataset.placement;
    const id = painter.pick(event.clientX, event.clientY);
    const index = markerIndex === undefined ? enemies.findIndex((enemy) => enemy.id === id) : Number(markerIndex);
    if (index < 0) return;
    const unit = round.enemies[index];
    const [x, y] = coordinate(event);
    drag = { id: event.pointerId, index, start: [unit.wideX, unit.wideY], offset: [unit.wideX - x, unit.wideY - y] };
    placementIndex = index;
    updatePositions();
    stage.setPointerCapture(event.pointerId);
  });
  stage.addEventListener('pointermove', (event) => {
    if (event.pointerId !== drag?.id) return;
    const [x, y] = coordinate(event);
    const unit = round.enemies[drag.index];
    unit.wideX = clamp(x + drag.offset[0], 0, 480);
    unit.wideY = clamp(y + drag.offset[1], 0, 270);
    updatePositions();
  });
  const endDrag = (event) => {
    if (event.pointerId !== drag?.id) return;
    const unit = round.enemies[drag.index];
    if (event.type === 'pointercancel') [unit.wideX, unit.wideY] = drag.start;
    drag = null;
    commit(); render();
  };
  stage.addEventListener('pointerup', endDrag);
  stage.addEventListener('pointercancel', endDrag);
  dropTarget(stage, 'monster-palette', (template, _, event) => addEnemy(template, coordinate(event)));

  const paletteSearch = el('input');
  paletteSearch.type = 'search';
  paletteSearch.placeholder = 'Find a monster';
  paletteSearch.setAttribute('aria-label', 'Search monster palette');
  paletteSearch.value = paletteQuery;
  const palette = el('div', 'monster-palette');
  function refreshPalette() {
    palette.replaceChildren(...Object.entries(templates).filter(([, mob]) =>
      mob.name.toLowerCase().includes(paletteQuery.trim().toLowerCase())).map(([key, mob]) => {
      const cls = inferMonsterClassification(mob);
      const color = classificationColor('monster', cls, mob.color);
      const entry = button([classDot(color, cls), mob.name], () => addEnemy(key), 'palette-chip');
      entry.disabled = round.enemies.length >= 12;
      return entry.disabled ? entry : dragSource(entry, 'monster-palette', key);
    }));
  }
  paletteSearch.addEventListener('input', () => { paletteQuery = paletteSearch.value; refreshPalette(); });
  refreshPalette();

  const center = preview(() => round.name, () => zone.title + ' / Round ' + (roundIndex + 1),
    stage, button('\u25b6 Battle Test', () => {
      commit();
      try { localStorage.setItem(GAME_DRAFT_KEY, JSON.stringify(draft)); } catch {}
      battleTesting = true;
      render();
    }, 'primary'), [liveText('span', 'note', () => templates[placement.template].name), xy], 'stage-preview');
  const slotCount = Math.min(MAX_BATTLE_HEROES, draft.HEROES.length);
  const heroChoices = draft.HEROES.map((hero) => [hero.id, hero.name]);
  const partySlots = Array.from({ length: slotCount }, (_, slotIndex) =>
    field('Slot ' + (slotIndex + 1), select(draft.HEROES[slotIndex].id, heroChoices, (selectedId) => {
      const targetIndex = draft.HEROES.findIndex((hero) => hero.id === selectedId);
      if (targetIndex < 0 || targetIndex === slotIndex) return;
      [draft.HEROES[slotIndex], draft.HEROES[targetIndex]] = [draft.HEROES[targetIndex], draft.HEROES[slotIndex]];
      syncPartyFormation(draft.HEROES);
      commit();
      render();
    })));
  const tray = el('section', 'dock', el('header', 'dock-head', el('h2', '', 'Monster palette'), paletteSearch), palette);
  return workbench(roster.aside, el('div', 'center-column', center, tray), inspector(
    section('Round', textField(round, 'name', 'Name'), folderField(round, 'folder', roster.datalistId, roster.refresh),
      field('Stage backdrop', select(round.stage, options(stageNames), (value) => { set(round, 'stage', value); render(); }))),
    section('Party lineup', ...partySlots),
    section('Enemy placement', field('Enemy', select(String(placementIndex), round.enemies.map((unit, index) =>
      [String(index), (index + 1) + ' / ' + templates[unit.template].name]), (index) => selectPlacement(Number(index)))),
    field('Monster template', select(placement.template, Object.entries(templates).map(([key, unit]) => [key, unit.name]),
      (value) => { set(placement, 'template', value); render(); })),
    numberField(placement, 'hp', 'HP override', 1, 1000000, 1, true),
    grid(numberField(placement, 'wideX', 'Stage X', 0, 480), numberField(placement, 'wideY', 'Stage Y', 0, 270)),
    removeEnemy), deleteRound));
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

function battleTestTab(round, zone) {
  const viewport = el('div', 'sandbox-view');
  const frame = el('div', 'frame-border');
  const iframe = el('iframe');
  iframe.title = 'Playable Chronicle Keeper battle test';
  const frameStatus = el('span', 'note', 'Loading battle');
  const auto = button('Auto', () => invokeGame((game) => game.toggleAuto()), '', sandboxAuto);
  const reload = () => {
    try { validateGameData(draft); }
    catch (error) { frameStatus.textContent = error.message; return; }
    try { localStorage.setItem(GAME_DRAFT_KEY, JSON.stringify(draft)); } catch {}
    iframe.src = './index.html?studio=1';
  };
  const fit = () => {
    const [width, height] = viewports[viewportMode];
    const availW = Math.max(1, viewport.clientWidth);
    const availH = Math.max(180, window.innerHeight - viewport.getBoundingClientRect().top - 48);
    const scale = Math.min(1, availW / width, availH / height);
    iframe.style.width = width + 'px';
    iframe.style.height = height + 'px';
    iframe.style.transform = 'scale(' + scale + ')';
    frame.style.width = Math.ceil(width * scale) + 'px';
    frame.style.height = Math.ceil(height * scale) + 'px';
  };
  const stages = segments('Battle stage display', [['hd2d', 'HD-2D'], ['2d', '2D']], sandboxStage, (value) => {
    sandboxStage = value;
    for (const [index, node] of [...stages.children].entries()) node.setAttribute('aria-pressed', String(index === (value === '2d' ? 1 : 0)));
    iframe.contentWindow?.__GAME__?.setStageMode(value);
  });
  sandbox = { iframe, frameStatus, auto, reload };
  frame.append(iframe);
  viewport.append(frame);
  observer = new ResizeObserver(fit);
  observer.observe(viewport);
  return el('section', 'battle-sandbox',
    el('header', 'viewport-header', el('div', '', el('h1', '', round.name),
      el('p', '', zone.title + ' / Round ' + (roundIndex + 1))),
    button('\u2190 Back to Editor', () => { battleTesting = false; render(); }, 'primary')),
    el('div', 'sandbox-toolbar', toolbar(
      button('Restart Round', () => invokeGame((game) => game.triggerRound(roundIndex + 1, { restart: true }))),
      button('Max SB', () => invokeGame((game) => game.maxSoulBreak())),
      button('Heal Party', () => invokeGame((game) => game.healParty())),
      button('Weaken 10%', () => invokeGame((game) => game.weakenEnemies())),
      auto, stages,
      field('Viewport', select(viewportMode, [['wide', '16:9'], ['landscape', 'Compact']], (value) => {
        viewportMode = value; fit();
      }))), frameStatus),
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
  if (!game.triggerRound(Math.min(sandboxRound, zoneRounds.length))) {
    sandbox.frameStatus.textContent = 'This round could not start.';
    return;
  }
  if (sandboxAuto !== game.state.auto) game.toggleAuto();
  sandbox.auto.setAttribute('aria-pressed', game.state.auto);
  sandbox.frameStatus.textContent = changed ? 'Running unsaved draft' : 'Running saved game data';
});

const SCROLL_PANE_SELECTOR = '.rail, .inspector, .center-column, .battle-sandbox, .dock-rows, .folder-list, .list, .detail, .workbench, .fx-lib-grid-scroll, .fx-lib-inspector, .fx-insp-scroll, .mlib-scroll, .mlib-modal, [data-scroll-key], [id]';
const tabScrollCache = new Map();

function scrollSignature(node) {
  if (node.dataset?.scrollKey) return 'key:' + node.dataset.scrollKey;
  if (node.id) return 'id:' + node.id;
  const cls = typeof node.className === 'string' ? node.className.trim().split(/\s+/).filter(Boolean).join('.') : '';
  return node.tagName + (cls ? '.' + cls : '');
}

function captureScrollState(root) {
  const counts = new Map();
  const panes = new Map();
  for (const node of root.querySelectorAll(SCROLL_PANE_SELECTOR)) {
    const sig = scrollSignature(node);
    const idx = counts.get(sig) ?? 0;
    counts.set(sig, idx + 1);
    if (node.scrollTop || node.scrollLeft) {
      panes.set(`${sig}#${idx}`, { top: node.scrollTop, left: node.scrollLeft });
    }
  }
  return {
    winX: window.scrollX,
    winY: window.scrollY,
    wsTop: workspace.scrollTop,
    wsLeft: workspace.scrollLeft,
    panes,
  };
}

function restoreScrollState(root, state) {
  if (!state) return;
  const counts = new Map();
  for (const node of root.querySelectorAll(SCROLL_PANE_SELECTOR)) {
    const sig = scrollSignature(node);
    const idx = counts.get(sig) ?? 0;
    counts.set(sig, idx + 1);
    const saved = state.panes.get(`${sig}#${idx}`);
    if (saved) {
      node.scrollTop = saved.top;
      node.scrollLeft = saved.left;
    }
  }
  workspace.scrollTop = state.wsTop;
  workspace.scrollLeft = state.wsLeft;
  if (window.scrollX !== state.winX || window.scrollY !== state.winY) {
    window.scrollTo(state.winX, state.winY);
  }
}

const lazyTabView = (name, loadMod, renderFn) => {
  const wrap = el('div', 'loading', 'Loading ' + name + '...');
  loadMod().then((mod) => {
    if (tab !== name) return;
    workspace.replaceChildren(renderFn(mod));
    restoreScrollState(workspace, tabScrollCache.get(name));
  }).catch((error) => {
    if (tab !== name) return;
    wrap.textContent = 'Could not load ' + name + ': ' + error.message;
  });
  return wrap;
};

const renderers = { 'Heroes & Skills': heroesTab, Monsters: monstersTab,
  'Gear & Items': gearTab, 'Rounds & Battle': roundsTab,
  'Skill Library FX': () => skillLibMod ? skillLibMod.renderSkillLibraryFxTab() : lazyTabView('Skill Library FX', loadSkillLib, (m) => m.renderSkillLibraryFxTab()),
  'Monster Library': () => monsterLibMod ? monsterLibMod.renderMonsterLibraryTab(report) : lazyTabView('Monster Library', loadMonsterLib, (m) => m.renderMonsterLibraryTab(report)),
  'Monster Library V2': () => monsterLibMod ? monsterLibMod.renderMonsterLibraryTab(report, true) : lazyTabView('Monster Library V2', loadMonsterLib, (m) => m.renderMonsterLibraryTab(report, true)),
  Cutscenes: () => cutsceneStudioMod
    ? cutsceneStudioMod.renderCutsceneStudioTab({ assets, heroes: draft.HEROES })
    : lazyTabView('Cutscenes', loadCutsceneStudio, (m) => m.renderCutsceneStudioTab({ assets, heroes: draft.HEROES })) };

function render(preserveScroll = true) {
  const scrollState = preserveScroll ? captureScrollState(workspace) : tabScrollCache.get(tab);
  cancelAnimationFrame(frameId);
  skillLibMod?.stopSkillLibraryFxLoop();
  monsterLibMod?.stopMonsterLibraryLoop();
  cutsceneStudioMod?.stopCutsceneStudioLoop();
  observer?.disconnect();
  const previousGame = sandbox?.iframe.contentWindow?.__GAME__;
  if (previousGame) sandboxAuto = previousGame.state.auto;
  sandbox = null;
  labels = [];
  byId('tabs').replaceChildren(...tabs.map((name) => button(name, () => {
    if (tab === name) return;
    tabScrollCache.set(tab, captureScrollState(workspace));
    tab = name;
    battleTesting = false;
    elapsed = 0;
    playing = !reducedMotion.matches;
    render(false);
    byId('tabs').querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
  }, '', name === tab)));
  byId('section-name').textContent = tab;
  workspace.replaceChildren(renderers[tab]());
  restoreScrollState(workspace, scrollState);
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
  battleTesting = false;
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
      const fresh = await loadAssets(() => {}, null, { studioFast: true });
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
  const filtered = sanitizeMobEdits(baseManifest, rawDraft);
  if (!filtered) return baseManifest;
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
      artwork = await loadAssets(() => {}, saved?.mobManifest ?? null, { studioFast: true });
    } catch {
      artwork = await loadAssets(() => {}, null, { studioFast: true });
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
    const schedulePreload = window.requestIdleCallback ?? ((cb) => setTimeout(cb, 250));
    schedulePreload(() => { assets.ensureAll?.({ concurrency: 4 }); });
  } catch (error) {
    workspace.replaceChildren(el('p', 'loading', 'Studio could not start. ' + error.message,
      ' ', button('Try again', () => location.reload())));
    report('Could not load studio', true);
  }
}

startStudio();
