import { DOLL_CATALOG, ITEM_KINDS, SOUND_CUES, STATUS_NAMES, VFX,
  applyMobEdits, exportGameData, moveKind, validateGameData } from '../data.js';
import { GAME_DRAFT_KEY, MOB_DRAFT_KEY, loadAssets, loadSavedStudio, moveIcon,
  readStudioDraft, spritePath } from '../assets.js';
import { Renderer } from '../renderer.js';
import { BattleAudio } from '../audio.js';

const tabs = ['Heroes', 'Monsters', 'Skills & FX', 'Gear & Items', 'Rounds', 'Battle Test'];
const slots = { weapon: 'Weapons', outfit: 'Outfits', headgear: 'Headgear', cape: 'Capes', hair: 'Hair' };
const itemKinds = { heal: 'Heal HP', restore: 'Restore skill uses', revive: 'Revive (% HP)', aegis: 'Protect party (seconds)' };
const stageNames = { bridge: 'Bridge', sanctum: 'Sanctum', classic: 'Classic 2D' };
const poses = {
  idle: ['idle_0', 'idle_1', 'idle_2', 'idle_1'],
  atk_windup: ['atk_windup'], atk_swing: ['atk_swing'], atk_follow: ['atk_follow'],
  cast: ['cast_0', 'cast_1', 'cast_2', 'cast_1'], defend: ['defend'], hurt: ['hurt'],
  kneel: ['kneel'], victory: ['victory_0', 'victory_1'], ko: ['ko'],
};
const poseNames = { idle: 'Idle', atk_windup: 'Attack windup', atk_swing: 'Attack swing', atk_follow: 'Attack follow-through',
  cast: 'Cast', defend: 'Defend', hurt: 'Hurt', kneel: 'Kneel', victory: 'Victory', ko: 'KO' };
const viewports = { wide: [1280, 720], portrait: [390, 844], landscape: [844, 390] };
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
let heroIndex = 0, mobId, skillKey, itemId, roundIndex = 0, placementIndex = 0;
let pose = 'idle', zoom = 4, clip = 'idle', bone, showBones = false, showEmbers = true, speed = 1;
let visible = {}, loopFx = !reducedMotion.matches;
let elapsed = 0, playing = !reducedMotion.matches;
let frameId, observer, labels = [];
let saving = false, changed = false;
let viewportMode = 'wide', sandboxStage = 'hd2d', sandboxRound = 0, sandboxAuto = false;
let sandbox = null;

const format = (value) => Number(value).toLocaleString('en-US');
const clone = structuredClone;
const humanize = (key) => key.replaceAll('_', ' ').replaceAll('-', ' ');
const options = (values) => Array.isArray(values) ? values.map((value) => [value, value]) : Object.entries(values);
const unsavedMessage = 'Unsaved edits · available in Battle Test';
const listText = (values) => values.join(', ');
const parseList = (value) => value.split(',').map((part) => part.trim()).filter(Boolean);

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
  labels.push(() => { node.textContent = getValue(); });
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
  changed = JSON.stringify(draft) !== JSON.stringify(savedData) ||
    JSON.stringify(assets.mobs.manifest) !== JSON.stringify(savedMobs);
  try {
    if (changed) {
      localStorage.setItem(GAME_DRAFT_KEY, JSON.stringify(draft));
      localStorage.setItem(MOB_DRAFT_KEY, JSON.stringify(assets.mobs.manifest));
    } else {
      localStorage.removeItem(GAME_DRAFT_KEY);
      localStorage.removeItem(MOB_DRAFT_KEY);
    }
    report(changed ? unsavedMessage : 'Game data up to date');
  } catch {
    report('Draft storage is unavailable. Save to Game to keep your edits.', true);
  }
  updateSaveControls();
  labels.forEach((refresh) => refresh());
}

function animate(draw, multiplier = () => 1) {
  let previous;
  function tick(time) {
    const dt = previous === undefined ? 0 : Math.min(.05, (time - previous) / 1000);
    previous = time;
    if (playing) elapsed += dt * multiplier();
    draw(elapsed);
    frameId = requestAnimationFrame(tick);
  }
  frameId = requestAnimationFrame(tick);
}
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

function heroesTab() {
  const heroes = draft.HEROES;
  const hero = heroes[heroIndex];
  const rows = heroes.map((unit, index) => row(() => unit.name, () =>
    unit.job + ' · ' + format(unit.hp) + ' HP / ' + unit.attack + ' ATK / ' + unit.magic + ' MAG',
  image(spritePath(unit.portrait)), index === heroIndex, restartPreview(() => { heroIndex = index; })));
  const add = button('+ New Hero', () => {
    const index = heroes.length;
    const id = unique('hero_', (key) => heroes.some((unit) => unit.id === key));
    heroes.push({ ...clone(hero), id, name: 'New Hero', x: 168 + (index % 3) * 36,
      y: 188 + index * 14, skills: [], souls: [] });
    heroIndex = index;
    commit();
    render();
  }, 'add');
  add.disabled = heroes.length >= 12;
  const art = canvas(128, 100, 'Modular hero preview', zoom);
  const painter = new Renderer(art, assets);
  const controls = toolbar(field('Pose', select(pose, options(poseNames), (value) => { pose = value; elapsed = 0; })),
    field('Zoom', select(String(zoom), [['3', '3×'], ['4', '4×'], ['5', '5×']], (value) => {
      zoom = Number(value);
      art.style.width = art.width * zoom + 'px';
    })), playback());
  animate((time) => {
    const sequence = poses[pose];
    const frame = sequence[Math.floor(time * (pose === 'cast' ? 5.2 : 3.4)) % sequence.length];
    painter.ctx.clearRect(0, 0, art.width, art.height);
    painter.drawDoll(hero, null, 69, 65, frame);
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
  return workbench(rail('Party roster', rows, add),
    preview(() => hero.name, () => hero.job + ' · ' + hero.row + ' row', art, controls, [
      liveText('span', 'note', () => hero.id),
      liveText('span', 'note', () => hero.skills.length + ' skills · ' + hero.souls.length + ' Soul Breaks'),
    ]),
    inspector(section('Identity', textField(hero, 'name', 'Name'), textField(hero, 'job', 'Job'),
      choice(hero, 'row', 'Row', options(['Front', 'Back'])), removeHero),
    section('Combat stats', unitStats(hero), grid(numberField(hero, 'attack', 'Attack', 0, 100000),
      numberField(hero, 'magic', 'Magic', 0, 100000))),
    section('Gear', ...Object.entries(DOLL_CATALOG).map(([key, pieces]) =>
      choice(hero.loadout, key, slots[key].replace(/s$/, ''), pieces.map(({ id, label }) => [id, label])))),
    section('Skills', el('div', 'check-grid', ...assign(false))),
    section('Soul Breaks', el('div', 'check-grid', ...assign(true)))));
}

function monstersTab() {
  const templates = draft.ENEMY_TEMPLATES;
  const monster = templates[mobId];
  const rig = assets.mobs.manifest[monster.sprite];
  const selected = rig.clips[clip];
  bone = rig.layers.includes(bone) ? bone : rig.layers[0];
  const thumbnails = [];
  const rows = Object.entries(templates).map(([key, unit]) => {
    const art = canvas(48, 48, unit.name);
    const painter = new Renderer(art, assets);
    thumbnails.push({ art, painter, unit });
    return row(() => unit.name, () => format(unit.hp) + ' HP · ' + (listText(unit.weak) || 'No weakness'),
      art, key === mobId, restartPreview(() => { mobId = key; visible = {}; }));
  });
  const art = canvas(156, 144, 'Bone-rigged monster preview', rig.size[0] > 100 ? 3 : 4);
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
    const [width, height] = assets.mobs.manifest[unit.sprite].size;
    const { ctx, canvas: target } = context;
    ctx.clearRect(0, 0, target.width, target.height);
    const ratio = miniature ? Math.min(1, 40 / width, 40 / height) : 1;
    ctx.save();
    ctx.translate(Math.round((target.width - width * ratio) / 2), Math.round((target.height - height * ratio) / 2));
    ctx.scale(ratio, ratio);
    context.drawMobRig(unit, { now: time }, 0, 0, { clip: { name, time },
      visible: miniature ? undefined : visible, pivots: !miniature && showBones, embers: !miniature && showEmbers });
    ctx.restore();
  };
  animate((time) => {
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
  return workbench(rail('Monsters', rows),
    preview(() => monster.name, () => monster.sprite, art,
      toolbar(field('Clip', select(clip, options(Object.keys(rig.clips)), (value) => {
        clip = value; elapsed = 0; render();
      })), play), [el('label', 'timeline', 'Timeline', timeline, stamp),
        el('label', '', 'Speed', speedRange, speedLabel)]),
    inspector(section('Monster', textField(monster, 'name', 'Name'), unitStats(monster),
      numberField(monster, 'loot', 'Loot', 0, 999), check('Boss', monster.boss, (value) => set(monster, 'boss', value)),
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
  ].filter(({ group }) => filter === 'All' || group === filter);
  const current = entries.find(({ id }) => id === skillKey) ?? entries[0];
  const picker = segments('Skill filters', options(skillFilters), filter, (value) => {
    filter = value; elapsed = 0; render();
  });
  const add = button('+ New Skill', () => {
    const enemy = filter === 'Enemy Moves';
    const key = enemy ? unique('New Enemy Move', (id) => Object.hasOwn(draft.ENEMY_MOVES, id))
      : unique(filter === 'Soul Breaks' ? 'soul_break' : 'skill', (id) => Object.hasOwn(draft.ABILITIES, id));
    const catalog = enemy ? draft.ENEMY_MOVES : draft.ABILITIES;
    catalog[key] = { name: enemy ? key : filter === 'Soul Breaks' ? 'New Soul Break' : 'New Skill',
      label: enemy ? 'Strike' : 'New Move', power: enemy ? 400 : 1.3, cast: .8, effect: 'sword-slash', sound: 'slash',
      ...(filter === 'Soul Breaks' ? { cost: 100 } : { uses: 4 }) };
    skillKey = (enemy ? 'enemy:' : 'hero:') + key;
    elapsed = 0;
    commit();
    render();
  }, 'add');
  const rows = entries.map(({ key, move, id, group }) =>
    row(() => move.name ?? key, () => {
      const value = moveKind(move) === 'heal' ? '+' + move.heal + ' HP' :
        ['damage', 'magic'].includes(moveKind(move)) ? move.power + (group === 'Enemy Moves' ? ' power' : '× power') : moveKind(move);
      const limit = move.cost ? move.cost + ' SB' : move.uses !== undefined ? move.uses + ' uses' : 'Unlimited';
      return value + ' · ' + limit;
    }, image(moveIcon(key, move)), id === current?.id, restartPreview(() => { skillKey = id; })));
  const nav = el('div', 'subnav', picker);
  if (!current) return el('div', '', nav, rail('Moves', rows, add));
  skillKey = current.id;
  const { key, move, group } = current;
  const enemy = group === 'Enemy Moves';
  const soul = group === 'Soul Breaks';
  const basic = ['attack', 'defend'].includes(key);
  const art = canvas(320, 272, 'Pixel effect sprite sheet preview', 1.5);
  const ctx = art.getContext('2d');
  const counter = el('output', '', 'No effect');
  const soundTest = button('Test Sound', () => { sound.unlock(); sound.play(move.sound); });
  soundTest.disabled = !move.sound;
  const replay = button('Replay', () => { elapsed = 0; playing = true; });
  animate((time) => {
    ctx.clearRect(0, 0, art.width, art.height);
    const sheet = assets.effects[move.effect];
    if (!sheet) { counter.value = 'No effect'; return; }
    const ms = loopFx ? time * 1000 % sheet.duration : Math.min(time * 1000, sheet.duration);
    const index = sheet.frames.findIndex(({ until }) => until >= ms);
    const frame = sheet.frames[index];
    ctx.drawImage(sheet.image, frame.x, frame.y, frame.w, frame.h,
      Math.round((art.width - frame.w) / 2), Math.round((art.height - frame.h) / 2), frame.w, frame.h);
    counter.value = 'Frame ' + (index + 1) + ' / ' + sheet.frames.length;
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
  return el('div', '', nav, workbench(rail('Moves', rows, add),
    preview(() => move.name ?? key, () => group + ' · ' + key, art, toolbar(replay, soundTest),
      [check('Loop', loopFx, (value) => { loopFx = value; }), counter]),
    inspector(section('Identity', input('Name', move.name ?? key, (value) => set(move, 'name', value), { maxLength: 100 }), textField(move, 'label', 'Short label', { maxLength: 48 }),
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
      input('Elements (comma-separated)', listText(move.elements ?? []), (value) => set(move, 'elements', parseList(value))),
      grid(choice(move, 'status', 'Status', [['', 'None'], ...options(STATUS_NAMES)], ''),
        numberField(move, 'duration', 'Duration (seconds)', 0, 300, .01, true))),
    section('Effects', assetChoice('effect', 'VFX sheet', VFX), assetChoice('sound', 'Sound', SOUND_CUES,
      () => { soundTest.disabled = !move.sound; }))), 'with-subnav'));
}

function itemsTab() {
  const items = draft.ITEMS;
  const parts = Object.values(items);
  const selected = items[itemId] ?? parts[0];
  const add = button('+ Add Item', () => {
    const id = unique('item', (key) => Object.hasOwn(items, key));
    items[id] = { id, name: 'New Item', qty: 1, kind: 'heal', power: 100, desc: 'Restore HP to one ally.' };
    itemId = id;
    commit();
    render();
  }, 'add');
  const rows = parts.map((item) => row(() => item.name, () => item.qty + ' carried · ' + itemKinds[item.kind],
    image(moveIcon('', { effect: 'heal' })), item === selected, () => { itemId = item.id; render(); }));
  if (!selected) return rail('Items', rows, add);
  const name = liveText('h1', '', () => selected.name);
  const detail = liveText('p', 'note', () => itemKinds[selected.kind] + ' · ' + selected.qty + ' in the starting pouch');
  const icon = image(moveIcon('', { effect: 'heal' }));
  icon.className = 'item-art';
  const removeItem = button('Delete Item', () => {
    delete items[selected.id];
    itemId = Object.keys(items)[0];
    commit();
    render();
  }, 'muted-action');
  return workbench(rail('Items', rows, add),
    el('section', 'viewport', el('header', 'viewport-header', el('div', '', name, detail)),
      el('div', 'preview item-preview', icon), el('div', 'readout toolbar',
        liveText('span', '', () => selected.desc))),
    inspector(section('Item', textField(selected, 'name', 'Name'), numberField(selected, 'qty', 'Quantity', 0, 999),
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
  const doll = assets.doll;
  const [w, h] = gear === 'weapon' ? doll.manifest.weaponSize : doll.manifest.frameSize;
  const gallery = DOLL_CATALOG[gear].map(({ id, label }) => {
    const art = canvas(w, h, label, 3);
    const sheet = doll[slots[gear].toLowerCase()][id];
    art.getContext('2d').drawImage(sheet, 0, 0, w, h, 0, 0, w, h);
    const equipped = draft.HEROES.filter(({ loadout }) => loadout[gear] === id).map((hero) => hero.name);
    return el('figure', 'gear-card', el('div', 'gear-art', art), el('figcaption', '',
      el('strong', '', label), el('code', '', id), el('span', 'note', equipped.length ? equipped.join(' · ') : 'Unequipped')));
  });
  return el('section', '', nav, el('header', 'gallery-head', el('h1', '', slots[gear])),
    el('div', 'gallery', ...gallery));
}

function newPlacement(index) {
  return { template: Object.keys(draft.ENEMY_TEMPLATES)[0], x: 58 + index % 3 * 28,
    y: 236 + Math.floor(index / 3) * 32, wideX: 96 + index % 3 * 48, wideY: 156 + Math.floor(index / 3) * 24 };
}

function roundsTab() {
  const rounds = draft.ROUNDS;
  const round = rounds[roundIndex];
  const placement = round.enemies[placementIndex];
  const templates = draft.ENEMY_TEMPLATES;
  const selectPlacement = (index) => { placementIndex = index; render(); };
  const rows = rounds.map((data, index) => row(() => 'R' + (index + 1) + ' · ' + data.name,
    () => stageNames[data.stage] + ' · ' + data.enemies.length + (data.enemies.length === 1 ? ' enemy' : ' enemies'),
    null, index === roundIndex, () => { roundIndex = index; placementIndex = 0; render(); }));
  const addRound = button('+ Add Round', () => {
    rounds.push({ name: 'New Round', stage: 'bridge', enemies: [newPlacement(0)] });
    roundIndex = rounds.length - 1;
    placementIndex = 0;
    commit(); render();
  }, 'add');
  addRound.disabled = rounds.length >= 30;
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
  const ctx = art.getContext('2d');
  if (round.stage === 'classic') ctx.drawImage(assets.sprites.battle_bg_vertical, 0, 28, 270, 250, 0, 0, 480, 270);
  else ctx.drawImage(assets.hd2d[round.stage === 'bridge' ? 'aw' : 'bw'].rgb, 0, 0, 480, 270);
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
  return workbench(rail('Rounds', rows, addRound),
    preview(() => round.name, () => 'Round ' + (roundIndex + 1) + ' · ' + stageNames[round.stage],
      stage, null, [liveText('span', 'note', () => templates[placement.template].name + ' · ' +
        format(placement.hp ?? templates[placement.template].hp) + ' HP')], 'stage-preview'),
    inspector(section('Round', textField(round, 'name', 'Name'),
      field('Stage backdrop', select(round.stage, options(stageNames), (value) => { set(round, 'stage', value); render(); })),
      deleteRound),
    section('Enemy lineup', field('Enemy slot', select(String(placementIndex), round.enemies.map((unit, index) =>
      [String(index), (index + 1) + ' · ' + templates[unit.template].name]), (index) => selectPlacement(Number(index)))),
    field('Monster template', select(placement.template, Object.entries(templates).map(([key, unit]) => [key, unit.name]),
      (value) => { set(placement, 'template', value); render(); })),
    numberField(placement, 'hp', 'HP override', 1, 1000000, 1, true),
    grid(numberField(placement, 'wideX', 'Widescreen X', 0, 480), numberField(placement, 'wideY', 'Widescreen Y', 0, 270)),
    grid(numberField(placement, 'x', 'Portrait X', 0, 270), numberField(placement, 'y', 'Portrait Y', 0, 480)),
    toolbar(addEnemy, removeEnemy))));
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
  const roundButtons = draft.ROUNDS.map((round, index) => {
    const node = button('R' + (index + 1), () => invokeGame((game) => game.triggerRound(index + 1)));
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
      toolbar(button('Reload Edits', reload, 'primary'), ...roundButtons),
      toolbar(...cheats),
      toolbar(field('Viewport', select(viewportMode, [['wide', 'Widescreen 16:9'], ['portrait', 'Phone Portrait 390×844'],
        ['landscape', 'Phone Landscape 844×390']], changeViewport)), ...stages)),
    viewport);
}

window.addEventListener('message', (event) => {
  if (!sandbox || event.origin !== location.origin || event.source !== sandbox.iframe.contentWindow) return;
  if (event.data?.type === 'chronicle-error') sandbox.frameStatus.textContent = event.data.message;
  if (event.data?.type !== 'chronicle-ready') return;
  const game = sandbox.iframe.contentWindow.__GAME__;
  game.setStageMode(sandboxStage);
  if (sandboxRound) game.triggerRound(Math.min(sandboxRound, draft.ROUNDS.length));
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

async function startStudio() {
  try {
    const saved = await loadSavedStudio();
    const artwork = await loadAssets(() => {}, saved?.mobManifest ?? null);
    assets = artwork;
    const gameData = validateGameData(saved?.gameData ?? exportGameData());
    trackSaved(gameData, assets.mobs.manifest);
    const stored = readStudioDraft(GAME_DRAFT_KEY);
    draft = stored && Object.keys(savedData).every((section) => Object.hasOwn(stored, section)) ? stored : clone(savedData);
    assets.mobs.manifest = applyMobEdits(assets.mobs.manifest, readStudioDraft(MOB_DRAFT_KEY));
    resetSelection();
    commit();
    render();
  } catch (error) {
    workspace.replaceChildren(el('p', 'loading', 'Studio could not start. ' + error.message,
      ' ', button('Try again', () => location.reload())));
    report('Could not load studio', true);
  }
}

startStudio();
