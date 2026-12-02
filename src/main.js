import { GAME_DRAFT_KEY, MOB_DRAFT_KEY, loadAssets, loadSavedStudio, readStudioDraft, spritePath } from './assets.js';
import { BattleAudio } from './audio.js';
import { ABILITIES, DOLL_CATALOG, HEROES, ITEMS, ROUNDS, ZONES, activeZoneId, applyGameData, rateMedals, selectZone } from './data.js';
import { Battle } from './engine.js';
import { resolveHeroRigLoadout } from './hero-pixelfx.js';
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
const shadowCanvas = byId('hd2d-shadow');
const frameCanvas = byId('hd2d-frame');
const fgCanvas = byId('hd2d-fg');
const wideHud = byId('wide-hud');
const overlay = byId('overlay');
const start = byId('start');
const loadStatus = byId('load-status');
const pauseMenu = byId('pause-menu');
const gameAudio = new BattleAudio();
let renderer;
let lastMode;
let previousFrame;
const isWide = true;
let openDrawerCat = null;
let drawerHeroId = null;
const wideEnemyBarWrap = byId('w-enemy-bars');
const wideEnemyBarNodes = new Map();

const emblemPaths = {
  sword: 'M4 19l8-9 8-6-5 10-9 7zm1-6 6 6m-8 2 4-4',
  shield: 'M12 3l8 3v6q-1 6-8 10-7-4-8-10V6z M12 6v12l5-6V8z',
  fire: 'M12 2q3 5 0 9 4-1 5-5 8 10-1 15-12 4-12-6 0-3 4-7-1 5 2 5 4-4 2-11z',
  ice: 'M12 2l7 10-7 10-7-10z M12 3v18m-7-9h14',
  lightning: 'M14 2 4 14h7l-2 8 12-14h-9z',
  wind: 'M2 10q6 2 12-2t6-5q5 6-4 9T2 10z M5 15q7 3 15-2-3 9-15 2z',
  earth: 'M2 19l6-11 4 6 4-11 6 16z M16 6l-2 9 4-3z',
  light: 'M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z',
  dark: 'M17 3a10 10 0 1 0 4 14A10 10 0 0 1 17 3z',
  water: 'M12 2C10 7 4 12 5 16a7 7 0 0 0 14 0c0-4-4-9-7-14z M8 15q0 4 4 4',
  heal: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6z',
  spear: 'M3 21l12-13m-2 0 9-6-4 10-4-1z',
  staff: 'M5 21 16 8m-4-3 4-4 5 4-4 5z M11 8q3 6 9 1',
  blunt: 'M4 21 14 10l2 2L6 22z M9 6l5-5 9 8-5 6z',
  dagger: 'M6 17q8-5 12-14 2 9-7 15z M5 14l8 6m-9 2 5-6',
  soul: 'M12 1l4 7 5 4-5 4-4 7-4-7-5-4 5-4z M12 5l-3 7 3 6 3-6z',
  item: 'M9 3h6v3h-1v4l5 6q2 6-7 6t-7-6l5-6V6H9z M7 15h10',
};
function emblem(kind) {
  const badge = document.createElement('span');
  badge.className = 'emblem';
  const path = Object.hasOwn(emblemPaths, kind) ? emblemPaths[kind] : emblemPaths.sword;
  badge.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + path + '"/></svg>';
  return badge;
}
function moveEmblem(key, move, isItem) {
  if (isItem) return 'item';
  if (move.cost) return 'soul';
  const element = move.elements?.[0]?.toLowerCase();
  if (element && Object.hasOwn(emblemPaths, element)) return element;
  if (move.kind === 'heal') return 'heal';
  if (['guard', 'buff'].includes(move.kind)) return 'shield';
  const weapon = (move.effect || key).split(/[-_]/)[0];
  return weapon === 'knife' ? 'dagger' : weapon;
}
function fillMeter(node, value) {
  const clamped = Math.round(Math.max(0, Math.min(1, value)) * 200) / 200;
  if (node._fill !== clamped) {
    node._fill = clamped;
    node.style.transform = 'scaleX(' + clamped + ')';
  }
}

let cachedStageW = 0;
let cachedStageH = 0;
if (typeof ResizeObserver !== 'undefined' && stageEl) {
  new ResizeObserver((entries) => {
    const r = entries[0]?.contentRect;
    if (r) {
      cachedStageW = r.width;
      cachedStageH = r.height;
      if (battle && isWide) {
        syncWideEnemyBars();
      }
    }
  }).observe(stageEl);
}

function syncWideEnemyBars() {
  if (!wideEnemyBarWrap) return;
  const sw = cachedStageW || stageEl.clientWidth || 960;
  const sh = cachedStageH || stageEl.clientHeight || 540;
  const bars = renderer?.enemyBars ?? [];
  const activeIds = new Set();
  for (const bar of bars) {
    activeIds.add(bar.id);
    let node = wideEnemyBarNodes.get(bar.id);
    if (!node) {
      const root = document.createElement('div');
      root.className = 'w-ebar';
      const hpTrack = document.createElement('div');
      hpTrack.className = 'w-ebar-hp-track';
      const hpFill = document.createElement('div');
      hpFill.className = 'w-ebar-hp-fill';
      hpTrack.append(hpFill);
      const atbTrack = document.createElement('div');
      atbTrack.className = 'w-ebar-atb-track';
      const atbFill = document.createElement('div');
      atbFill.className = 'w-ebar-atb-fill';
      atbTrack.append(atbFill);
      const weaknesses = document.createElement('span');
      weaknesses.className = 'weaknesses';
      root.append(hpTrack, atbTrack, weaknesses);
      wideEnemyBarWrap.append(root);
      node = { root, hpFill, atbFill, weaknesses };
      wideEnemyBarNodes.set(bar.id, node);
    }
    const pxX = Math.round((bar.cx - bar.w / 2) * sw / 480);
    const pxY = Math.round(bar.y * sh / 270);
    const pos = 'translate3d(' + pxX + 'px,' + pxY + 'px,0)';
    if (node.pos !== pos) {
      node.pos = pos;
      node.root.style.transform = pos;
    }
    const pxW = Math.round(bar.w * sw / 480);
    if (node.width !== pxW) {
      node.width = pxW;
      node.root.style.width = pxW + 'px';
    }
    node.root.classList.toggle('targeted', bar.targeted);
    const weak = bar.targeted ? battle.enemies.find(e => e.id === bar.id)?.weak ?? [] : [];
    const signature = weak.join(',');
    if (node.weak !== signature) {
      node.weak = signature;
      node.weaknesses.replaceChildren(...weak.map(element => emblem(element.toLowerCase())));
    }
    fillMeter(node.hpFill, bar.hpRatio);
    fillMeter(node.atbFill, bar.atbRatio);
    node.atbFill.classList.toggle('cast', bar.casting);
  }
  for (const [id, node] of wideEnemyBarNodes) {
    if (!activeIds.has(id)) {
      node.root.remove();
      wideEnemyBarNodes.delete(id);
    }
  }
}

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
  ember_snap: 'Quick Fire burst with leaping embers',
  spark_jolt: 'Snappy Lightning bolt with jinking sparks',
  frost_shard: 'Sharp Frost icicle that shatters into snow',
  gale_slice: 'Twin Wind blades with spinning razor whirls',
  stone_jab: 'Earth spike punching up from a ground crack',
  glimmer_ray: 'Slender Light beam with a golden star flash',
  shadow_needle: 'Dark rift firing a black-violet barb',
  mend_dew: 'Gentle low-level emerald-gold ally heal',
  spring_mist: 'Soothing Water ribbon that heals + grants regen',
  spear_pierce: 'Sharp piercing lance thrust straight through one foe',
  staff_hit: 'Light arcane tap dealing weak magic damage',
  blunt_strike: 'Heavy concussive blow kicking up dust and grit',
  knife_slice: 'Fast twin dagger cross-slice hitting twice',
  blaze_burst: 'Medium Fire — swirling blaze column and roaring flame tongues',
  volt_surge: 'Medium Lightning — twin forked sky bolts and crawling ground arcs',
  glacier_spike: 'Medium Frost — three glacier spires erupting and shattering',
  tempest_cyclone: 'Medium Wind — tall emerald cyclone with three razor slashes',
  quake_pillar: 'Medium Earth — seismic cracks erupting three basalt monoliths',
  radiant_lance: 'Medium Light — broad heavenly beam plunging from sacred halos',
  umbral_rend: 'Medium Dark — void vortex tearing open with three shadow claws',
  verdant_grace: 'Medium Healing — braided emerald-gold ribbons and rune circle',
  tidal_surge: 'Medium Water — surging turquoise geyser healing + granting regen',
  phoenix_sweep: 'Wide-Area Fire — living fire phoenix plunge & roaring flame waves (4 hits)',
  thunder_tempest: 'Wide-Area Lightning — brooding stormcloud & triple-bolt deluge (5 hits)',
  glacial_hailstorm: 'Wide-Area Frost — cryo maelstrom & high-speed ice shard barrage (5 hits)',
  razor_gale: 'Wide-Area Wind — rapid Kamaitachi razor slashes & cross-shred (5 hits)',
  titan_avalanche: 'Wide-Area Earth — tumbling mossy boulders & titan rune slam (5 hits)',
  eclipse_cataclysm: 'Wide-Area Dark — total eclipse, obsidian spires & supernova (4 hits)',
  seraph_radiance: 'Wide-Area Light — pure light wings, sacred rune & judgment beams (4 hits)',
  blossom_canopy: 'Wide-Area Healing — golden sunbeams & swirling petal shower (3 waves)',
  moonlit_rain: 'Wide-Area Water — aurora rain & lotuses restoring party + regen (3 waves)',
};

const sandbox = new URLSearchParams(location.search).get('studio') === '1';
let battle;

function applyLayout() {
  attribute(stageEl, 'data-layout', 'wide');
  attribute(shellEl, 'data-layout', 'wide');
  renderer?.setLayout();
  const fighting = ['battle', 'wave'].includes(battle.mode);
  if (wideHud) {
    wideHud.hidden = !fighting;
    wideHud.inert = !fighting;
  }
  if (renderer) renderer.draw(battle);
}

const widePartyEl = byId('w-party');
const wideDrawerEl = byId('w-drawer');
const wideDrawerTitle = byId('w-drawer-title');
const wideDrawerSub = byId('w-drawer-sub');
const wideDrawerList = byId('w-drawer-list');
const wideCatBtns = [...document.querySelectorAll('#w-cats .wide-cat')];
const widePartyNodes = new Map();

const HEAD_PART_MAP = {
  ronin_hair: 'ronin_head',
  alden_hair: 'alden_head',
  sera_hat: 'sera_head',
  kael_helm: 'kael_head',
  lyra_hood: 'lyra_head',
  paladin_helm: 'head_paladin_helm',
  bald: 'head_bald',
};
const portraitBoundsCache = new WeakMap();

function getPortraitBounds(img) {
  let b = portraitBoundsCache.get(img);
  if (b) return b;
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d');
  g.drawImage(img, 0, 0);
  const data = g.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] >= 128) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < x0) return null;
  b = { x: Math.max(0, x0 - 1), y: Math.max(0, y0 - 1), w: Math.min(w, x1 + 2) - Math.max(0, x0 - 1), h: Math.min(h, y1 + 2) - Math.max(0, y0 - 1) };
  portraitBoundsCache.set(img, b);
  return b;
}

function syncHeroPortrait(node, unit) {
  const parts = renderer?.assets?.heroRig?.parts;
  if (!parts || !node.portCanvas) return;
  const headKey = resolveHeroRigLoadout(unit).head;
  if (node.headKey === headKey) return;
  const partName = HEAD_PART_MAP[headKey] || 'alden_head';
  const img = parts[partName];
  if (!img) return;
  const bounds = getPortraitBounds(img);
  if (!bounds) return;
  const ctx = node.portCanvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, 22, 22);
  const scale = Math.min(20 / bounds.w, 20 / bounds.h);
  const dw = Math.max(1, Math.round(bounds.w * scale));
  const dh = Math.max(1, Math.round(bounds.h * scale));
  const dx = Math.round((22 - dw) / 2);
  const dy = Math.max(0, 22 - dh);
  ctx.drawImage(img, bounds.x, bounds.y, bounds.w, bounds.h, dx, dy, dw, dh);
  node.headKey = headKey;
}

function ensureWideParty() {
  if (!widePartyEl || widePartyNodes.size || !battle.heroes.length) return;
  widePartyEl.classList.toggle('extended-party', battle.heroes.length > 4);
  for (const hero of battle.heroes) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'wide-hero';
    btn.innerHTML =
      '<span class="wh-port-wrap"><canvas class="wh-port" width="22" height="22" aria-hidden="true"></canvas></span>' +
      '<div class="wh-info">' +
        '<div class="wh-top"><span class="wh-name"></span><span class="wh-hp"></span></div>' +
        '<div class="wh-stack">' +
          '<div class="wh-track wh-hp-track"><div class="wh-hp-fill"></div></div>' +
          '<div class="wh-track thin"><div class="wh-atb-fill"></div></div>' +
        '</div>' +
        '<div class="wh-foot"><span class="wh-sb"><i></i><i></i><i></i></span><span class="wh-tag"></span></div>' +
      '</div>';
    btn.addEventListener('click', () => {
      if (battle.target(hero.id)) gameAudio.play('select');
    });
    widePartyEl.append(btn);
    widePartyNodes.set(hero.id, {
      btn,
      portCanvas: btn.querySelector('.wh-port'),
      headKey: '',
      name: btn.querySelector('.wh-name'),
      hp: btn.querySelector('.wh-hp'),
      hpFill: btn.querySelector('.wh-hp-fill'),
      atbFill: btn.querySelector('.wh-atb-fill'),
      sb: btn.querySelector('.wh-sb'),
      tag: btn.querySelector('.wh-tag'),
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
    wideDrawerEl.classList.remove('is-open');
    wideDrawerEl.inert = true;
    return;
  }
  const labels = { main: 'Main', skills: 'Skills', sb: 'Soul Break', items: 'Items' };
  const isItem = openDrawerCat === 'items';
  const keys = categoryKeys(hero, openDrawerCat);
  const usable = (key) => isItem ? battle.canUseItem(hero, key) : battle.canUse(hero, key);
  put(wideDrawerTitle, hero.name + ' \u00b7 ' + labels[openDrawerCat]);
  put(wideDrawerSub, openDrawerCat === 'sb' ? hero.sb + ' SB' : openDrawerCat === 'items' ? 'Pouch' : hero.job);
  wideDrawerEl.classList.add('is-open');
  wideDrawerEl.inert = false;

  const sig = openDrawerCat + ':' + hero.id + ':' + keys.map((k) => k + '=' + (isItem ? battle.items[k] : hero.charges[k] ?? '') + ':' + usable(k)).join(',');
  if (wideDrawerList.dataset.sig === sig) return;
  wideDrawerList.dataset.sig = sig;
  wideDrawerList.replaceChildren();
  wideDrawerList.scrollTop = 0;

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
    const badge = emblem(moveEmblem(key, move, isItem));
    btn.style.setProperty('--delay', Math.min(wideDrawerList.childElementCount, 5) * 18 + 'ms');
    btn.classList.toggle('selected', !wideDrawerList.childElementCount);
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
    btn.append(badge, main, cost);
    btn.addEventListener('click', () => {
      if (!(isItem ? battle.useItem(key) : battle.command(key))) return;
      openDrawerCat = null;
      wideDrawerList.dataset.sig = '';
      wideDrawerEl.classList.remove('is-open');
      wideDrawerEl.inert = true;
    });
    wideDrawerList.append(btn);
  }
}

function updateWideHud(hero, name, charging, enraging, showAction, canSkip) {
  if (!wideHud || !isWide) return;
  ensureWideParty();
  syncWideEnemyBars();
  put(byId('w-round'), 'Round ' + battle.round + ' / ' + ROUNDS.length);
  put(byId('w-loc'), name);
  put(byId('w-loot'), String(battle.loot));
  const alertEl = byId('w-alert');
  const boss = battle.enemies.find((enemy) => enemy.boss);
  const ultName = boss?.cast?.key ?? boss?.ultimate ?? 'Inferno Breath';
  const dupRound = battle.banner.style === 'round' && /^ROUND\s+\d+/i.test(battle.banner.name);
  const alertText = charging ? 'Charging ' + ultName : enraging ? boss.name + ' enrages' : (showAction && !dupRound) ? battle.banner.name : '';
  attribute(alertEl, 'aria-hidden', !alertText);
  if (alertText) {
    put(alertEl, alertText);
    attribute(alertEl, 'data-style', charging || enraging ? 'danger' : '');
  }
  attribute(byId('w-auto'), 'aria-pressed', battle.auto);
  attribute(byId('w-skip'), 'aria-disabled', !canSkip);

  for (const unit of battle.heroes) {
    const node = widePartyNodes.get(unit.id);
    if (!node) continue;
    syncHeroPortrait(node, unit);
    put(node.name, unit.name);
    put(node.hp, unit.hp.toLocaleString('en-US'));
    const hpPct = Math.round(Math.max(0, Math.min(1, unit.hp / unit.maxHp)) * 100);
    const isLow = unit.hp > 0 && hpPct <= 30;
    fillMeter(node.hpFill, unit.hp / unit.maxHp);
    node.hpFill.classList.toggle('low', isLow);
    node.hp.classList.toggle('low', isLow);
    const progress = unit.cast ? 1 - unit.cast.remaining / unit.cast.duration : unit.atb;
    const isReady = !unit.cast && unit.atb >= 1 && unit.hp > 0;
    fillMeter(node.atbFill, progress);
    node.atbFill.classList.toggle('cast', Boolean(unit.cast));
    node.atbFill.classList.toggle('ready', isReady);
    const sbFull = unit.sb >= 100;
    attribute(node.sb, 'aria-label', 'Soul Break ' + Math.floor(unit.sb) + '%');
    [33, 66, 100].forEach((level, index) => node.sb.children[index].classList.toggle('lit', unit.sb >= level));
    node.sb.classList.toggle('full', sbFull);
    put(node.tag, unit.hp <= 0 ? 'KO' : unit.cast ? 'Cast' : isReady ? 'Ready' : isLow ? 'Low' : '');
    node.btn.classList.toggle('acting', battle.activeId === unit.id && unit.hp > 0);
    node.btn.classList.toggle('ko', unit.hp <= 0);
  }

  if (drawerHeroId !== hero?.id) {
    drawerHeroId = hero?.id ?? null;
    openDrawerCat = null;
  }
  const canAct = battle.interactive && !battle.auto && Boolean(battle.activeHero);
  const cmdHeroEl = byId('w-cmd-hero');
  if (cmdHeroEl) {
    put(cmdHeroEl, hero ? hero.name + ' \u00b7 ' + (canAct ? 'Ready' : battle.auto ? 'Auto' : hero.cast ? 'Casting' : 'Wait') : '');
  }
  const cmdSbEl = byId('w-cmd-sb');
  const sbReady = Boolean(hero?.souls.some((key) => hero.sb >= ABILITIES[key].cost));
  if (cmdSbEl) {
    const sbBars = hero ? Math.min(3, Math.floor(hero.sb / 33.34)) : 0;
    put(cmdSbEl, sbReady ? 'SB Ready' : 'SB ' + sbBars + '/3');
    cmdSbEl.classList.toggle('ready', sbReady);
  }
  const skillsCount = categoryKeys(hero, 'skills').length;
  put(byId('w-meta-skills'), String(skillsCount));
  put(byId('w-meta-items'), String(Object.values(battle.items).reduce((total, qty) => total + qty, 0)));
  put(byId('w-meta-sb'), sbReady ? 'Ready' : '');
  for (const btn of wideCatBtns) {
    const cat = btn.dataset.cat;
    attribute(btn, 'aria-disabled', !canAct);
    if (cat) attribute(btn, 'aria-expanded', openDrawerCat === cat);
    if (cat === 'sb') btn.classList.toggle('ready', sbReady);
  }
  renderWideDrawer(hero);
}

function updateHud() {
  const hero = battle.displayHero;
  const name = battle.round ? ROUNDS[battle.round - 1].name : '';
  const boss = battle.enemies.find((enemy) => enemy.boss);
  const charging = boss?.cast?.inferno;
  const enraging = boss?.hp > 0 && battle.now < boss.enrageUntil;
  const showAction = battle.now < battle.banner.until;
  const canSkip = battle.interactive && battle.heroes.some((unit) =>
    unit.id !== battle.activeId && unit.hp > 0 && unit.atb >= 1 && !unit.cast);
  updateWideHud(hero, name, charging, enraging, showAction, canSkip);
}

function showResult(won) {
  const medals = byId('medals');
  const zone = ZONES[activeZoneId] ?? ZONES.citadel;
  medals.replaceChildren();
  medals.hidden = !won;
  if (won) {
    const ratings = rateMedals(battle.stats);
    const total = ratings.reduce((sum, rating) => sum + rating.medals, 0);
    put(byId('result-stamp'), (total === 9 ? 'MASTERED!' : 'CHAMPION') + '  \u00b7  ' + total + '/9 MEDALS');
    put(byId('result-title'), zone.victoryTitle);
    put(byId('result-summary'), zone.victorySummary + ' Loot recovered: ' + battle.loot + ' orbs.');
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
    put(byId('result-summary'), zone.defeatSummary);
  }
  put(byId('play-again'), won ? 'PLAY AGAIN' : 'RETRY');
}

function updateWeaknessGuide() {
  const list = byId('weakness-list');
  if (!list) return;
  const seen = new Map();
  for (const round of ROUNDS) {
    for (const enemy of round.enemies) {
      if (!seen.has(enemy.name)) seen.set(enemy.name, enemy);
    }
  }
  list.replaceChildren();
  for (const enemy of seen.values()) {
    const row = document.createElement('div');
    const dt = document.createElement('dt');
    dt.textContent = enemy.level ? enemy.name + ' (' + enemy.level + ')' : enemy.name;
    const dd = document.createElement('dd');
    const parts = [];
    if (enemy.weak?.length) parts.push(enemy.weak.join('/') + ' weak');
    if (enemy.resist?.length) parts.push(enemy.resist.join('/') + ' resist');
    dd.textContent = parts.join(' \u00b7 ') || 'Balanced';
    row.append(dt, dd);
    list.append(row);
  }
}

function updateZoneUI() {
  const zone = ZONES[activeZoneId] ?? ZONES.forest;
  const titleEl = byId('game-title');
  const introEl = byId('game-intro');
  if (titleEl) put(titleEl, zone.title);
  if (introEl) put(introEl, zone.intro);
  for (const btn of document.querySelectorAll('#zone-picker button[data-zone]')) {
    attribute(btn, 'aria-pressed', btn.dataset.zone === activeZoneId);
  }
  updateWeaknessGuide();
}

function setZone(zoneId) {
  if (!selectZone(zoneId)) return false;
  updateZoneUI();
  if (battle && battle.mode === 'title') {
    battle.reset();
    renderer?.draw(battle);
  }
  return true;
}

function returnToTitle() {
  setPaused(false);
  battle.reset();
  updateZoneUI();
  updateScreen();
  renderer?.draw(battle);
}

function updateScreen() {
  const fighting = ['battle', 'wave'].includes(battle.mode);
  gameAudio.setRunning(fighting && !battle.paused);
  if (lastMode !== battle.mode) {
    lastMode = battle.mode;
    if (wideHud) {
      wideHud.hidden = !fighting;
      wideHud.inert = !fighting;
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
          updateHud();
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
byId('change-zone')?.addEventListener('click', () => { gameAudio.play('select'); returnToTitle(); });
byId('restart').addEventListener('click', begin);
byId('return-title')?.addEventListener('click', () => { gameAudio.play('select'); returnToTitle(); });
byId('zone-picker')?.addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-zone]');
  if (!btn) return;
  if (setZone(btn.dataset.zone)) gameAudio.play('select');
});
byId('resume').addEventListener('click', () => setPaused(false));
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
byId('w-pause')?.addEventListener('click', () => setPaused(true));
byId('w-auto')?.addEventListener('click', toggleAuto);
byId('w-skip')?.addEventListener('click', () => { openDrawerCat = null; battle.skip(); });
function triggerActionSlot(index) {
  if (!battle.interactive || battle.auto || !battle.activeHero) return;
  const btn = wideCatBtns[index];
  if (!btn) return;
  const action = btn.dataset.action;
  if (action) {
    openDrawerCat = null;
    if (battle.command(action)) gameAudio.play('select');
    updateHud();
    return;
  }
  const cat = btn.dataset.cat;
  if (cat) {
    openDrawerCat = openDrawerCat === cat ? null : cat;
    gameAudio.play('select');
    updateHud();
  }
}
wideCatBtns.forEach((btn, index) => {
  btn.addEventListener('click', () => triggerActionSlot(index));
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
    triggerActionSlot(Number(key) - 1);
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
    const mobEdits = (sandbox ? readStudioDraft(MOB_DRAFT_KEY) : null) ?? saved?.mobManifest ?? null;
    const assets = await loadAssets((progress) => {
      if (loading) put(loadStatus, 'Loading artwork ' + Math.round(progress * 100) + '%');
    }, mobEdits);
    renderer = new Renderer(canvas, assets, { bgCanvas, shadowCanvas, frameCanvas, fgCanvas });
    battle.effectDuration = (action) => renderer?.effectDuration(action) ?? 0;
    updateZoneUI();
    applyLayout();
    updateScreen();
    put(loadStatus, '');
    put(start, 'START BATTLE');
    start.disabled = false;
    window.__GAME__ = Object.freeze({
      get state() { return battle.snapshot(); },
      startBattle: begin,
      setZone,
      setSpeed,
      toggleAuto,
      setLayout: () => 'wide',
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
          if (['battle', 'wave'].includes(battle.mode)) updateHud();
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
