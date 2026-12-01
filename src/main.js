import { GAME_DRAFT_KEY, MOB_DRAFT_KEY, loadAssets, loadSavedStudio, moveIcon, readStudioDraft, spritePath } from './assets.js';
import { BattleAudio } from './audio.js';
import { ABILITIES, DOLL_CATALOG, HEROES, ITEMS, ROUNDS, applyGameData, rateMedals } from './data.js';
import { Battle } from './engine.js';
import { Renderer } from './renderer.js';

const byId = (id) => document.getElementById(id);
const put = (node, value) => {
  if (node.textContent !== value) node.textContent = value;
};
const attribute = (node, name, value) => {
  const next = String(value);
  if (node.getAttribute(name) !== next) node.setAttribute(name, next);
};

const shellEl = document.querySelector('.shell');
const stageEl = document.querySelector('.stage');
if (new URLSearchParams(location.search).get('studio') === '1') {
  document.documentElement.dataset.studio = '1';
}
const canvas = byId('arena');
const bgCanvas = byId('hd2d-bg');
const fgCanvas = byId('hd2d-fg');
const hud = byId('hud');
const wideHud = byId('wide-hud');
const overlay = byId('overlay');
const start = byId('start');
const loadStatus = byId('load-status');
const pauseMenu = byId('pause-menu');
const gameAudio = new BattleAudio();
let renderer;
let lastMode;
let previousFrame;
let layoutPref = 'auto';
let isWide = false;
let openDrawerCat = null;
let portraitItemsOpen = false;
let drawerHeroId = null;

const ABILITY_DESC = {
  attack: 'Basic weapon strike on one foe',
  defend: 'Brace to halve incoming damage',
  armor_break: 'Slash that lowers enemy defense',
  aegis_guard: 'Shield the whole party',
  blizzara: 'Ice spell — hits Imp & Boss weakness',
  thundara: 'Lightning spell — hits Sentinel weakness',
  frost_jump: 'Aerial Ice plunge on one foe',
  power_break: 'Weaken enemy attack power',
  curaga: 'Restore major HP to an injured ally',
  haste: 'Speed up an ally action timer',
  sb_alden: '4-hit sword reckoning on one foe',
  sb_sera: 'Fire starfall across all enemies',
  sb_kael: '3-hit Ice & Wind aerial dive',
  sb_lyra: 'Full-party heal + steady regen',
};

const sandbox = new URLSearchParams(location.search).get('studio') === '1';
let battle;
const template = byId('command-template');
const commands = [];
const commandList = byId('commands');

function buildCommands() {
  commandList.replaceChildren();
  commands.length = 0;
  const count = Math.max(...HEROES.map((hero) => hero.commands.length));
  commandList.classList.toggle('extended', count > 5);
  for (let index = 0; index < count; index++) {
    const button = template.content.firstElementChild.cloneNode(true);
    button.addEventListener('click', () => runCommand(index));
    commandList.append(button);
    commands.push({
      button, icon: button.querySelector('img'), name: button.querySelector('.command-name'),
      uses: button.querySelector('.uses'),
    });
  }
}
const soulSegments = [...byId('soul').children];

function runCommand(index) {
  openDrawerCat = null;
  battle.command(battle.activeHero?.commands[index]);
}

function resolveWide() {
  if (layoutPref === 'wide') return true;
  if (layoutPref === 'tall') return false;
  return window.innerWidth / Math.max(1, window.innerHeight) >= 1.15;
}

function applyLayout() {
  const next = resolveWide();
  isWide = next;
  const tag = next ? 'wide' : 'tall';
  attribute(stageEl, 'data-layout', tag);
  attribute(shellEl, 'data-layout', tag);
  renderer?.setLayout(next);
  const fighting = ['battle', 'wave'].includes(battle.mode);
  if (wideHud) {
    wideHud.hidden = !fighting || !next;
    wideHud.inert = !fighting || !next;
  }
  hud.hidden = !fighting || next;
  hud.inert = !fighting || next;
  if (!next) openDrawerCat = null;
  if (next) portraitItemsOpen = false;
  if (renderer) renderer.draw(battle);
}

function setLayoutMode(mode) {
  layoutPref = ['auto', 'wide', 'tall'].includes(mode) ? mode : 'auto';
  applyLayout();
  updateSettings();
  return layoutPref;
}

const widePartyEl = byId('w-party');
const wideDrawerEl = byId('w-drawer');
const wideDrawerTitle = byId('w-drawer-title');
const wideDrawerSub = byId('w-drawer-sub');
const wideDrawerList = byId('w-drawer-list');
const wideCatBtns = [...document.querySelectorAll('#w-cats .wide-cat')];
const widePartyNodes = new Map();

function ensureWideParty() {
  if (!widePartyEl || widePartyNodes.size || !battle.heroes.length) return;
  widePartyEl.classList.toggle('extended-party', battle.heroes.length > 4);
  for (const hero of battle.heroes) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'wide-hero';
    btn.innerHTML =
      '<div class="wh-top"><span class="wh-name"></span><span class="wh-hp"></span></div>' +
      '<div class="wh-track"><div class="wh-hp-fill"></div></div>' +
      '<div class="wh-atb-row"><div class="wh-track thin"><div class="wh-atb-fill"></div></div><span class="wh-sb"></span></div>';
    btn.addEventListener('click', () => {
      if (battle.target(hero.id)) gameAudio.play('select');
    });
    widePartyEl.append(btn);
    widePartyNodes.set(hero.id, {
      btn,
      name: btn.querySelector('.wh-name'),
      hp: btn.querySelector('.wh-hp'),
      hpFill: btn.querySelector('.wh-hp-fill'),
      atbFill: btn.querySelector('.wh-atb-fill'),
      sb: btn.querySelector('.wh-sb'),
    });
  }
}

function categoryKeys(hero, cat) {
  if (!hero) return [];
  if (cat === 'main') return ['attack', 'defend'];
  if (cat === 'skills') return hero.commands.filter((k) => k !== 'attack' && k !== 'defend' && !ABILITIES[k]?.cost);
  if (cat === 'sb') return hero.commands.filter((k) => Boolean(ABILITIES[k]?.cost));
  if (cat === 'items') return Object.keys(ITEMS);
  return [];
}

function renderWideDrawer(hero) {
  if (!wideDrawerEl) return;
  if (!openDrawerCat || !battle.interactive || battle.auto || !hero) {
    wideDrawerEl.hidden = true;
    return;
  }
  const labels = { main: 'Main', skills: 'Skills', sb: 'Soul Break', items: 'Items' };
  const isItem = openDrawerCat === 'items';
  const keys = categoryKeys(hero, openDrawerCat);
  const usable = (key) => isItem ? battle.canUseItem(hero, key) : battle.canUse(hero, key);
  put(wideDrawerTitle, hero.name + ' \u00b7 ' + labels[openDrawerCat]);
  put(wideDrawerSub, openDrawerCat === 'sb' ? hero.sb + ' SB' : openDrawerCat === 'items' ? 'Pouch' : hero.job);
  wideDrawerEl.hidden = false;

  const sig = openDrawerCat + ':' + hero.id + ':' + keys.map((k) => k + '=' + (isItem ? battle.items[k] : hero.charges[k] ?? '') + ':' + usable(k)).join(',');
  if (wideDrawerList.dataset.sig === sig) return;
  wideDrawerList.dataset.sig = sig;
  wideDrawerList.replaceChildren();

  if (!keys.length) {
    const empty = document.createElement('div');
    empty.className = 'wide-empty';
    empty.textContent = openDrawerCat === 'items' ? 'No items carried yet' : 'No moves available';
    wideDrawerList.append(empty);
    return;
  }

  for (const key of keys) {
    const move = (isItem ? ITEMS : ABILITIES)[key];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'wide-item';
    attribute(btn, 'aria-disabled', !usable(key));
    const img = document.createElement('img');
    img.src = moveIcon(key, isItem ? { kind: 'heal', effect: 'heal' } : move);
    img.alt = '';
    const main = document.createElement('div');
    main.className = 'wide-item-main';
    const nm = document.createElement('span');
    nm.className = 'wide-item-name';
    nm.textContent = move.name;
    const desc = document.createElement('span');
    desc.className = 'wide-item-desc';
    desc.textContent = isItem ? move.desc : move.desc ?? ABILITY_DESC[key] ?? '';
    main.append(nm, desc);
    const cost = document.createElement('span');
    cost.className = 'wide-item-cost';
    cost.textContent = isItem ? battle.items[key] + ' left' : move.cost ? move.cost + ' SB' :
      move.uses !== undefined ? hero.charges[key] + ' left' : '\u221e';
    btn.append(img, main, cost);
    btn.addEventListener('click', () => {
      if (!(isItem ? battle.useItem(key) : battle.command(key))) return;
      openDrawerCat = null;
      wideDrawerList.dataset.sig = '';
      wideDrawerEl.hidden = true;
    });
    wideDrawerList.append(btn);
  }
}

function updateWideHud(hero, name, charging, enraging, showAction, canSkip) {
  if (!wideHud || !isWide) return;
  ensureWideParty();
  put(byId('w-round'), 'Round ' + battle.round + ' / ' + ROUNDS.length);
  put(byId('w-loc'), name);
  put(byId('w-loot'), String(battle.loot));
  const alertEl = byId('w-alert');
  const alertText = charging ? 'Charging Inferno Breath' : enraging ? battle.enemies.find((enemy) => enemy.boss).name + ' enrages' : showAction ? battle.banner.name : '';
  alertEl.hidden = !alertText;
  if (alertText) {
    put(alertEl, alertText);
    attribute(alertEl, 'data-style', charging || enraging ? 'danger' : '');
  }
  attribute(byId('w-auto'), 'aria-pressed', battle.auto);
  attribute(byId('w-skip'), 'aria-disabled', !canSkip);
  put(byId('w-speed'), battle.speed + 'x');

  for (const unit of battle.heroes) {
    const node = widePartyNodes.get(unit.id);
    if (!node) continue;
    put(node.name, unit.name);
    put(node.hp, String(unit.hp));
    const hpPct = Math.round(Math.max(0, Math.min(1, unit.hp / unit.maxHp)) * 100);
    node.hpFill.style.width = hpPct + '%';
    node.hpFill.classList.toggle('low', hpPct <= 30);
    const progress = unit.cast ? 1 - unit.cast.remaining / unit.cast.duration : unit.atb;
    node.atbFill.style.width = Math.round(Math.max(0, Math.min(1, progress)) * 100) + '%';
    node.atbFill.classList.toggle('cast', Boolean(unit.cast));
    node.atbFill.classList.toggle('ready', !unit.cast && unit.atb >= 1 && unit.hp > 0);
    const sbFull = unit.sb >= 100;
    put(node.sb, sbFull ? 'SB' : Math.min(99, Math.floor(unit.sb)) + '%');
    node.sb.classList.toggle('full', sbFull);
    node.btn.classList.toggle('acting', battle.activeId === unit.id && unit.hp > 0);
    node.btn.classList.toggle('ko', unit.hp <= 0);
  }

  if (drawerHeroId !== hero?.id) {
    drawerHeroId = hero?.id ?? null;
    openDrawerCat = null;
  }
  const canAct = battle.interactive && !battle.auto && Boolean(battle.activeHero);
  const skillsCount = categoryKeys(hero, 'skills').length;
  put(byId('w-meta-skills'), String(skillsCount));
  const sbReady = hero?.souls.some((key) => hero.sb >= ABILITIES[key].cost);
  put(byId('w-meta-items'), String(Object.values(battle.items).reduce((total, qty) => total + qty, 0)));
  put(byId('w-meta-sb'), sbReady ? 'READY' : (hero ? Math.floor(hero.sb) + ' SB' : '0 SB'));
  for (const btn of wideCatBtns) {
    const cat = btn.dataset.cat;
    attribute(btn, 'aria-disabled', !canAct);
    attribute(btn, 'aria-expanded', openDrawerCat === cat);
    if (cat === 'sb') btn.classList.toggle('ready', Boolean(sbReady));
  }
  renderWideDrawer(hero);
}

function updatePortraitItems(hero) {
  const btn = byId('p-items');
  const drawer = byId('p-items-drawer');
  const list = byId('p-items-list');
  if (!btn || !drawer || !list) return;
  const totalItems = Object.values(battle.items ?? {}).reduce((sum, n) => sum + n, 0);
  put(byId('p-items-count'), String(totalItems));
  const canAct = battle.interactive && !battle.auto && Boolean(hero) && totalItems > 0;
  attribute(btn, 'aria-disabled', !canAct);
  if (!canAct || isWide) portraitItemsOpen = false;
  attribute(btn, 'aria-expanded', portraitItemsOpen);
  drawer.hidden = !portraitItemsOpen;
  if (!portraitItemsOpen) return;
  const sig = hero.id + ':' + Object.keys(ITEMS).map((id) => id + '=' + (battle.items[id] ?? 0) + ':' + battle.canUseItem(hero, id)).join(',');
  if (list.dataset.sig === sig) return;
  list.dataset.sig = sig;
  list.replaceChildren();
  for (const item of Object.values(ITEMS)) {
    const qty = battle.items[item.id] ?? 0;
    const usable = battle.canUseItem(hero, item.id);
    const row = document.createElement('button');
    row.type = 'button';
    row.className = 'p-item-row';
    attribute(row, 'aria-disabled', !usable);
    const info = document.createElement('div');
    const title = document.createElement('strong');
    title.textContent = item.name;
    const desc = document.createElement('small');
    desc.textContent = item.desc;
    info.append(title, desc);
    const count = document.createElement('span');
    count.textContent = qty + ' left';
    row.append(info, count);
    row.addEventListener('click', () => {
      if (!battle.canUseItem(hero, item.id)) return;
      portraitItemsOpen = false;
      list.dataset.sig = '';
      drawer.hidden = true;
      battle.useItem(item.id);
    });
    list.append(row);
  }
}

function updateHud() {
  const hero = battle.displayHero;
  if (commandList.dataset.hero !== hero.id) {
    commandList.dataset.hero = hero.id;
    commandList.scrollLeft = 0;
  }
  const name = battle.round ? ROUNDS[battle.round - 1].name : '';
  put(byId('round-label'), 'ROUND ' + battle.round + '/' + ROUNDS.length + '  \u2022  ' + name.toUpperCase());
  const loot = byId('loot');
  put(loot, String(battle.loot));
  attribute(loot, 'aria-label', battle.loot + ' loot orbs');
  const boss = battle.enemies.find((enemy) => enemy.boss);
  const charging = boss?.cast?.inferno;
  const enraging = boss?.hp > 0 && battle.now < boss.enrageUntil;
  const targeted = battle.enemies.find((enemy) => enemy.id === battle.targetId);
  const banner = byId('banner');
  const showAction = battle.now < battle.banner.until;
  put(banner, charging ? 'CHARGING INFERNO BREATH!' : enraging ? boss.name.toUpperCase() + ' ENRAGES!' :
    showAction ? battle.banner.name : targeted?.name ?? battle.banner.name);
  attribute(banner, 'data-style', charging || enraging ? 'danger' : showAction ? battle.banner.style : '');
  const canSkip = battle.interactive && battle.heroes.some((unit) =>
    unit.id !== battle.activeId && unit.hp > 0 && unit.atb >= 1 && !unit.cast);
  attribute(byId('auto'), 'aria-pressed', battle.auto);
  attribute(byId('skip'), 'aria-disabled', !canSkip);
  updatePortraitItems(hero);
  updateWideHud(hero, name, charging, enraging, showAction, canSkip);
  put(byId('hero-name'), hero.name);
  attribute(byId('hero-name'), 'title', hero.job + ' \u00b7 ' + hero.row + ' row');
  attribute(byId('hero-portrait'), 'src', spritePath(hero.portrait));
  attribute(byId('soul'), 'aria-valuenow', hero.sb);
  for (const [index, segment] of soulSegments.entries()) {
    const charge = Math.max(0, Math.min(100, hero.sb - index * 100));
    const value = charge + '%';
    if (segment.style.getPropertyValue('--charge') !== value) segment.style.setProperty('--charge', value);
    segment.classList.toggle('full', charge === 100);
  }

  for (const [index, control] of commands.entries()) {
    const key = hero.commands[index];
    const move = ABILITIES[key];
    control.button.hidden = !move;
    if (!move) continue;
    const counter = move.cost ? 'SB' : move.uses !== undefined ? String(hero.charges[key]) : '\u221e';
    const hint = move.cost ? ' (' + move.cost + ' Soul Break charge)' :
      move.uses !== undefined ? ' (' + hero.charges[key] + ' uses left)' : '';
    put(control.name, move.label ?? move.name);
    put(control.uses, counter);
    attribute(control.icon, 'src', moveIcon(key, move));
    attribute(control.button, 'title', move.name + hint);
    attribute(control.button, 'aria-label', move.name + hint);
    attribute(control.button, 'aria-disabled', !battle.interactive || battle.auto || !battle.canUse(hero, key));
  }
}

function showResult(won) {
  const medals = byId('medals');
  medals.replaceChildren();
  medals.hidden = !won;
  if (won) {
    const ratings = rateMedals(battle.stats);
    const total = ratings.reduce((sum, rating) => sum + rating.medals, 0);
    put(byId('result-stamp'), (total === 9 ? 'MASTERED!' : 'CHAMPION') + '  \u00b7  ' + total + '/9 MEDALS');
    put(byId('result-title'), 'Citadel secured');
    put(byId('result-summary'), 'Ignis Rex has fallen. Loot recovered: ' + battle.loot + ' orbs.');
    for (const rating of ratings) {
      const row = document.createElement('li');
      const label = document.createElement('span');
      const marks = document.createElement('b');
      label.append(rating.label + ' ');
      const count = document.createElement('small');
      count.textContent = rating.value.toLocaleString('en-US');
      label.append(count);
      marks.setAttribute('aria-label', rating.medals + ' of 3 medals');
      for (let index = 0; index < 3; index++) {
        const mark = document.createElement('span');
        const filled = index < rating.medals;
        mark.textContent = filled ? '\u25c6' : '\u25c7';
        mark.classList.toggle('empty', !filled);
        mark.setAttribute('aria-hidden', 'true');
        marks.append(mark);
      }
      row.append(label, marks);
      medals.append(row);
    }
  } else {
    put(byId('result-stamp'), 'DEFEAT');
    put(byId('result-title'), 'The party fell');
    put(byId('result-summary'), 'The Citadel still stands. Try the battle again.');
  }
  put(byId('play-again'), won ? 'PLAY AGAIN' : 'RETRY');
}

function updateScreen() {
  const fighting = ['battle', 'wave'].includes(battle.mode);
  gameAudio.setRunning(fighting && !battle.paused);
  if (lastMode !== battle.mode) {
    lastMode = battle.mode;
    hud.hidden = !fighting || isWide;
    hud.inert = !fighting || isWide;
    if (wideHud) {
      wideHud.hidden = !fighting || !isWide;
      wideHud.inert = !fighting || !isWide;
    }
    if (!fighting) openDrawerCat = null;
    canvas.tabIndex = fighting ? 0 : -1;
    overlay.hidden = fighting;
    byId('title-panel').hidden = battle.mode !== 'title';
    const result = battle.mode === 'victory' || battle.mode === 'defeat';
    byId('result-panel').hidden = !result;
    if (result) {
      showResult(battle.mode === 'victory');
      byId('play-again').focus({ preventScroll: true });
    }
  }
  if (fighting) updateHud();
}

function begin() {
  if (!renderer) return false;
  gameAudio.unlock();
  gameAudio.play('select');
  battle.startBattle();
  setPaused(false);
  updateScreen();
  canvas.focus({ preventScroll: true });
  return true;
}

let gearHeroId = 'alden';
const GEAR_SLOTS = [
  ['weapon', 'Weapon'],
  ['outfit', 'Outfit'],
  ['headgear', 'Headgear'],
  ['cape', 'Cape'],
  ['hair', 'Hair'],
];

function updateGearMenu() {
  const heroRow = byId('gear-heroes');
  const slotsBox = byId('gear-slots');
  if (!heroRow || !slotsBox) return;
  const active = battle.heroes.find((unit) => unit.id === gearHeroId) ?? battle.heroes[0];
  if (!active) return;
  gearHeroId = active.id;

  if (!heroRow.children.length) {
    for (const hero of battle.heroes) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.dataset.hero = hero.id;
      btn.textContent = hero.name;
      btn.addEventListener('click', () => {
        gearHeroId = hero.id;
        gameAudio.play('select');
        updateGearMenu();
      });
      heroRow.append(btn);
    }
  }
  for (const btn of heroRow.querySelectorAll('button')) {
    attribute(btn, 'aria-pressed', btn.dataset.hero === gearHeroId);
  }

  if (!slotsBox.children.length) {
    for (const [slot, labelText] of GEAR_SLOTS) {
      const row = document.createElement('div');
      row.className = 'gear-row';
      const label = document.createElement('label');
      label.htmlFor = 'gear-' + slot;
      label.textContent = labelText;
      const select = document.createElement('select');
      select.id = 'gear-' + slot;
      select.dataset.slot = slot;
      for (const item of DOLL_CATALOG[slot]) {
        const opt = document.createElement('option');
        opt.value = item.id;
        opt.textContent = item.label;
        select.append(opt);
      }
      select.addEventListener('change', () => {
        if (battle.setHeroGear(gearHeroId, slot, select.value)) {
          gameAudio.play('select');
          renderer?.draw(battle);
        }
      });
      row.append(label, select);
      slotsBox.append(row);
    }
  }
  for (const select of slotsBox.querySelectorAll('select')) {
    const val = active.loadout[select.dataset.slot];
    if (select.value !== val) select.value = val;
  }
}

function updateSettings() {
  for (const button of byId('speeds').querySelectorAll('button')) {
    attribute(button, 'aria-pressed', battle.speed === Number(button.dataset.speed));
  }
  for (const [id, value] of [['audio-toggle', !gameAudio.muted], ['music-toggle', gameAudio.music]]) {
    const button = byId(id);
    attribute(button, 'aria-pressed', value);
    put(button.querySelector('span'), value ? 'ON' : 'OFF');
  }
  const stageBtn = byId('stage-toggle');
  if (stageBtn && renderer) {
    attribute(stageBtn, 'aria-pressed', renderer.hd2dEnabled);
    put(stageBtn.querySelector('span'), renderer.hd2dEnabled ? 'HD-2D' : '2D');
  }
  const layoutBtn = byId('layout-toggle');
  if (layoutBtn) {
    const label = layoutPref === 'wide' ? 'Wide' : layoutPref === 'tall' ? 'Tall' : 'Auto';
    put(layoutBtn.querySelector('span'), label);
  }
  updateGearMenu();
}

function setPaused(value) {
  const paused = battle.setPaused(value);
  if (paused && !pauseMenu.open) {
    updateSettings();
    pauseMenu.showModal();
  } else if (!paused && pauseMenu.open) {
    pauseMenu.close();
    canvas.focus({ preventScroll: true });
  }
  updateScreen();
  return paused;
}

function setSpeed(value) {
  const speed = battle.setSpeed(value);
  updateSettings();
  return speed;
}

function toggleAuto() {
  const auto = battle.toggleAuto();
  gameAudio.play('select');
  updateScreen();
  return auto;
}

start.addEventListener('click', () => renderer ? begin() : load());
byId('play-again').addEventListener('click', begin);
byId('restart').addEventListener('click', begin);
byId('pause').addEventListener('click', () => setPaused(true));
byId('resume').addEventListener('click', () => setPaused(false));
byId('auto').addEventListener('click', toggleAuto);
byId('skip').addEventListener('click', () => { portraitItemsOpen = false; battle.skip(); });
byId('p-items')?.addEventListener('click', () => {
  if (!battle.interactive || battle.auto) return;
  portraitItemsOpen = !portraitItemsOpen;
  gameAudio.play('select');
  updateHud();
});
byId('p-items-close')?.addEventListener('click', () => {
  portraitItemsOpen = false;
  updateHud();
});
byId('speeds').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-speed]');
  if (button) setSpeed(Number(button.dataset.speed));
});
byId('audio-toggle').addEventListener('click', () => {
  gameAudio.setMuted(!gameAudio.muted);
  gameAudio.play('select');
  updateSettings();
});
byId('music-toggle').addEventListener('click', () => {
  gameAudio.setMusic(!gameAudio.music);
  gameAudio.play('select');
  updateSettings();
});
byId('stage-toggle')?.addEventListener('click', () => {
  if (!renderer) return;
  renderer.setHd2d(!renderer.hd2dEnabled);
  gameAudio.play('select');
  updateSettings();
  renderer.draw(battle);
});
byId('layout-toggle')?.addEventListener('click', () => {
  const order = ['auto', 'wide', 'tall'];
  setLayoutMode(order[(order.indexOf(layoutPref) + 1) % order.length]);
  gameAudio.play('select');
});
byId('w-pause')?.addEventListener('click', () => setPaused(true));
byId('w-auto')?.addEventListener('click', toggleAuto);
byId('w-skip')?.addEventListener('click', () => { openDrawerCat = null; battle.skip(); });
byId('w-speed')?.addEventListener('click', () => {
  const speeds = [1, 2, 3, 5];
  setSpeed(speeds[(speeds.indexOf(battle.speed) + 1) % speeds.length]);
  gameAudio.play('select');
});
for (const btn of wideCatBtns) {
  btn.addEventListener('click', () => {
    if (!battle.interactive || battle.auto || !battle.activeHero) return;
    const cat = btn.dataset.cat;
    openDrawerCat = openDrawerCat === cat ? null : cat;
    gameAudio.play('select');
    updateHud();
  });
}
window.addEventListener('resize', () => {
  if (battle && layoutPref === 'auto') applyLayout();
});
pauseMenu.addEventListener('cancel', (event) => {
  event.preventDefault();
  setPaused(false);
});
canvas.addEventListener('pointerup', (event) => {
  if (event.button !== 0) return;
  if (openDrawerCat) {
    openDrawerCat = null;
    updateHud();
  }
  const picked = renderer?.pick(event.clientX, event.clientY);
  if (picked && battle.target(picked)) gameAudio.play('select');
});

window.addEventListener('keydown', (event) => {
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  const key = event.key.toLowerCase();
  if (pauseMenu.open) {
    if (key === ' ' && !(event.target instanceof HTMLButtonElement) && event.target.tagName !== 'SUMMARY' && event.target.tagName !== 'SELECT') {
      event.preventDefault();
      setPaused(false);
    }
    return;
  }
  if (!battle || !['battle', 'wave'].includes(battle.mode)) return;
  if (key === 't') {
    if (battle.enemies.filter((unit) => unit.hp > 0).length < 2) return;
    event.preventDefault();
    battle.cycleTarget();
    return;
  }
  if (key === 'escape') {
    event.preventDefault();
    if (openDrawerCat) {
      openDrawerCat = null;
      updateHud();
    } else {
      setPaused(true);
    }
  } else if (key === ' ' && !(event.target instanceof HTMLButtonElement)) {
    event.preventDefault();
    setPaused(true);
  } else if (key === 'a') {
    event.preventDefault();
    toggleAuto();
  } else if (key === 's') {
    event.preventDefault();
    battle.skip();
  } else if (/^[1-5]$/.test(key)) {
    event.preventDefault();
    runCommand(Number(key) - 1);
  }
});

function frame(time) {
  const dt = previousFrame === undefined ? 0 : Math.min((time - previousFrame) / 1000, .05);
  previousFrame = time;
  battle.tick(dt);
  renderer.draw(battle);
  gameAudio.tick();
  updateScreen();
  requestAnimationFrame(frame);
}

async function load() {
  start.disabled = true;
  put(start, 'Loading battle');
  let loading = true;
  try {
    const saved = await loadSavedStudio();
    const draft = sandbox ? readStudioDraft(GAME_DRAFT_KEY) : null;
    applyGameData(draft ?? saved?.gameData ?? {});
    battle = new Battle({ emit(event) {
      if (event.type === 'sound') gameAudio.play(event.name);
      else renderer?.handle(event, battle.now, battle);
    } });
    buildCommands();
    const mobEdits = (sandbox ? readStudioDraft(MOB_DRAFT_KEY) : null) ?? saved?.mobManifest ?? null;
    const assets = await loadAssets((progress) => {
      if (loading) put(loadStatus, 'Loading artwork ' + Math.round(progress * 100) + '%');
    }, mobEdits);
    renderer = new Renderer(canvas, assets, { bgCanvas, fgCanvas });
    applyLayout();
    updateScreen();
    put(loadStatus, '');
    put(start, 'START BATTLE');
    start.disabled = false;
    window.__GAME__ = Object.freeze({
      get state() { return battle.snapshot(); },
      startBattle: begin,
      setSpeed,
      toggleAuto,
      setLayout: setLayoutMode,
      setStageMode(mode) {
        const on = renderer?.setHd2d(mode !== '2d' && mode !== 'classic');
        updateSettings();
        renderer?.draw(battle);
        return on;
      },
      setHeroGear(heroId, slot, value) {
        const ok = battle.setHeroGear(heroId, slot, value);
        if (ok) {
          updateGearMenu();
          renderer?.draw(battle);
        }
        return ok;
      },
      triggerRound(round) {
        const entered = battle.triggerRound(round);
        if (entered) setPaused(false);
        return entered;
      },
      setPaused,
      ...(sandbox ? {
        maxSoulBreak() { for (const hero of battle.heroes) battle.gain(hero, 300); },
        healParty() {
          for (const hero of battle.heroes) battle.heal(hero, hero.maxHp);
          if (battle.mode === 'battle') battle.selectReady();
        },
        weakenEnemies() {
          for (const enemy of battle.enemies) {
            if (enemy.hp > 0) enemy.hp = Math.min(enemy.hp, Math.max(1, Math.floor(enemy.maxHp * .1)));
          }
        },
      } : {}),
    });
    if (sandbox && parent !== window) parent.postMessage({ type: 'chronicle-ready' }, location.origin);
    requestAnimationFrame(frame);
  } catch (error) {
    loading = false;
    if (sandbox && parent !== window) parent.postMessage({ type: 'chronicle-error', message: error.message }, location.origin);
    start.disabled = false;
    put(start, 'TRY LOADING AGAIN');
    put(loadStatus, error instanceof Error ? error.message : 'Unable to load the battle artwork.');
  }
}

load();
