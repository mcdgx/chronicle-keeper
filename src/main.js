import { GAME_DRAFT_KEY, MOB_DRAFT_KEY, loadAssets, loadSavedStudio, readStudioDraft, spritePath } from './assets.js';
import { BattleAudio } from './audio.js';
import {
  ABILITIES, DOLL_CATALOG, ENEMY_MOVES, ENEMY_TEMPLATES, GAME_TIME_SCALE, HEROES, ITEMS, ROUNDS, ZONES,
  abilityMpCost, activeZoneId, applyGameData, applyVictoryProgression, groupMagicSkillsByGem, isArtAbility, loadProgression, rateMedals, selectZone,
} from './data.js';
import { Battle } from './engine.js';
import { drawHeroPortrait, resolveHeroRigLoadout } from './hero-pixelfx.js?v=17';
import { getLootSprites } from './loot-pixelfx.js';
import {
  NODE_TYPE_META,
  OverworldMapRenderer,
  TOWN_SERVICES,
  activateShrine,
  buildEncounterRound,
  canAffordNode,
  fastTravelToTown,
  getArea,
  getNode,
  getNodeCost,
  isNodeCleared,
  isNodeDiscovered,
  isNodeInvasion,
  loadOverworldState,
  resetOverworldState,
  resolveOverworldBattle,
  spendNodeEntry,
  switchArea,
  travelToNode,
} from './overworld.js';
import { Renderer } from './renderer.js';
import { createCampMenu } from './camp-menu.js';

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
const vfxBackCanvas = byId('vfx-back');
const webglBackCanvas = byId('webgl-vfx-back');
const webglMobsCanvas = byId('webgl-mobs');
const heroCanvas = byId('heroes');
const webglHeroesCanvas = byId('webgl-heroes');
const webglFrontCanvas = byId('webgl-vfx-front');
const vfxFrontCanvas = byId('vfx-front');
const frameCanvas = byId('hd2d-frame');
const fgCanvas = byId('hd2d-fg');
const webglStageFxCanvas = byId('webgl-stage-fx');
const wideHud = byId('wide-hud');
const wideHudStage = byId('w-hud-stage');
const overworldCanvas = byId('overworld-canvas');
const overworld3dCanvas = byId('overworld-3d');
const overworldHud = byId('overworld-hud');
const owHudStage = byId('ow-hud-stage');
const enterAtlasBtn = byId('enter-atlas');
const openCampTitleBtn = byId('open-camp-title');
const overlay = byId('overlay');
const start = byId('start');
const loadStatus = byId('load-status');
const pauseMenu = byId('pause-menu');
const gameAudio = new BattleAudio();
let renderer;
let gameAssets = null;
let battleLaunchPending = false;
let lastPreloadedRound = 0;
let overworldRenderer = overworldCanvas ? new OverworldMapRenderer(overworldCanvas, { glCanvas: overworld3dCanvas }) : null;
let overworldState = loadOverworldState();
let overworldActive = false;
let activeOverworldNodeId = null;
let lastOverworldResolution = null;
let progression = loadProgression();
let victoryAnimFrameId = null;
let victorySettleFn = null;
let campMenu = null;
let cachedLootTarget = { x: 240, y: 11 };

function refreshLootTarget() {
  if (!wideLootPill || !canvas || wideHud?.hidden) return;
  const cr = canvas.getBoundingClientRect();
  const pr = wideLootPill.getBoundingClientRect();
  if (cr.width > 0 && pr.width > 0) {
    cachedLootTarget.x = ((pr.left + 12 - cr.left) / cr.width) * 480;
    cachedLootTarget.y = ((pr.top + pr.height * 0.5 - cr.top) / cr.height) * 270;
  } else {
    cachedLootTarget.x = 240;
    cachedLootTarget.y = 11;
  }
}

function openCampFrom(source) {
  if (!campMenu) return;
  gameAudio.unlock();
  gameAudio.play('select');
  if (source === 'pause' && pauseMenu.open) {
    pauseMenu.close();
  }
  campMenu.open({
    onClose() {
      if (overworldActive) syncOverworldHud();
      if (source === 'pause' && battle?.paused && !pauseMenu.open) {
        updateSettings();
        pauseMenu.showModal();
      } else if (['battle', 'wave'].includes(battle?.mode)) {
        renderer?.draw(battle);
        updateHud();
      }
    },
  });
}
let lastMode;
let previousFrame;
const isWide = true;
let openDrawerCat = null;
let drawerHeroId = null;
let lastHoverEnemyId = null;
const wideEnemyBarWrap = byId('w-enemy-bars');
const wideEnemyBarNodes = new Map();
const wideHeroAtbWrap = byId('w-hero-atb');
const wideHeroAtbNodes = new Map();
const wideTopPill = byId('w-top-pill');
const wideSlowMoBadge = byId('w-slowmo-badge');
const wideLootPill = byId('w-loot-pill');

const BATTLE_SETTINGS_KEY = 'ck_battle_settings_v1';

function loadBattleSettings() {
  try {
    const raw = localStorage.getItem(BATTLE_SETTINGS_KEY);
    if (!raw) return { battleSpeed: 1, tacticalSlowMo: false };
    const parsed = JSON.parse(raw);
    const n = Number(parsed?.battleSpeed);
    const battleSpeed = Number.isFinite(n)
      ? Math.round(Math.max(0.5, Math.min(1.5, n)) * 10) / 10
      : 1;
    return {
      battleSpeed,
      tacticalSlowMo: Boolean(parsed?.tacticalSlowMo),
    };
  } catch {
    return { battleSpeed: 1, tacticalSlowMo: false };
  }
}

function saveBattleSettings(settings) {
  try {
    localStorage.setItem(BATTLE_SETTINGS_KEY, JSON.stringify({
      battleSpeed: settings.battleSpeed,
      tacticalSlowMo: Boolean(settings.tacticalSlowMo),
    }));
  } catch {
    // Ignore storage quota errors
  }
}

function syncTacticalSlowMoState() {
  if (!battle) return false;
  const drawerOpen = Boolean(openDrawerCat !== null && battle.interactive && !battle.auto && battle.activeHero);
  return battle.setTacticalSlowMoActive(drawerOpen);
}
if (typeof ResizeObserver !== 'undefined') {
  const lootTargetObserver = new ResizeObserver(() => refreshLootTarget());
  if (canvas) lootTargetObserver.observe(canvas);
  if (wideLootPill) lootTargetObserver.observe(wideLootPill);
}
window.addEventListener('resize', refreshLootTarget);
const wideGoldTxt = byId('w-gold');
const wideLootDropsTxt = byId('w-loot-drops');
let displayedGold = 0;
let lootPopTimeout = 0;
const wideBossHud = byId('w-boss-hud');
const wideBossName = byId('w-boss-name');
const wideBossHpTxt = byId('w-boss-hp-txt');
const wideBossHpGhost = byId('w-boss-hp-ghost');
const wideBossHpFill = byId('w-boss-hp-fill');
const wideBossPoiseRow = byId('w-boss-poise-row');
const wideBossPoiseLabel = byId('w-boss-poise-label');
const wideBossPoiseFill = byId('w-boss-poise-fill');
const wideBossPoiseVal = byId('w-boss-poise-val');
const wideBossAtbFill = byId('w-boss-atb-fill');
const wideBossIntent = byId('w-boss-intent');
const wideBossWeak = byId('w-boss-weak');
const bossGhostState = { lastRatio: 1, ghostTarget: 1, ghostDelayUntil: 0, round: 0, weakSig: '' };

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

function updateGhostMeter(state, ratio, fillEl, ghostEl, roundId = 0) {
  fillMeter(fillEl, ratio);
  const nowMs = performance.now();
  if (state.round !== roundId) {
    state.round = roundId;
    state.lastRatio = ratio;
    state.ghostTarget = ratio;
    state.ghostDelayUntil = 0;
    fillMeter(ghostEl, ratio);
    return;
  }
  if (ratio < state.lastRatio - 0.002) {
    state.ghostTarget = ratio;
    state.ghostDelayUntil = nowMs + 180;
  } else if (ratio > state.lastRatio + 0.002) {
    state.ghostTarget = ratio;
    state.ghostDelayUntil = 0;
    fillMeter(ghostEl, ratio);
  }
  state.lastRatio = ratio;
  if (nowMs >= (state.ghostDelayUntil ?? 0)) {
    fillMeter(ghostEl, state.ghostTarget ?? ratio);
  }
}

let cachedStageW = 0;
let cachedStageH = 0;
function syncHudScale() {
  const sw = cachedStageW || stageEl?.clientWidth || 960;
  const sh = cachedStageH || stageEl?.clientHeight || 540;
  const scale = String(sw / 960);
  const fieldScale = String(sh / 540);
  if (wideHudStage) {
    wideHudStage.style.setProperty('--hud-scale', scale);
    wideHudStage.style.setProperty('--field-scale', fieldScale);
  }
  if (owHudStage) owHudStage.style.setProperty('--hud-scale', scale);
}
if (typeof ResizeObserver !== 'undefined' && stageEl) {
  new ResizeObserver((entries) => {
    const r = entries[0]?.contentRect;
    if (r) {
      cachedStageW = r.width;
      cachedStageH = r.height;
      syncHudScale();
      if (battle && isWide) {
        syncWideEnemyBars();
        syncWideHeroAtbBars();
      }
    }
  }).observe(stageEl);
}

function syncWideEnemyBars() {
  if (!wideEnemyBarWrap) return;
  const bars = (renderer?.enemyBars ?? []).filter((bar) => !bar.boss);
  const activeIds = new Set();
  for (const bar of bars) {
    activeIds.add(bar.id);
    let node = wideEnemyBarNodes.get(bar.id);
    if (!node) {
      const root = document.createElement('div');
      root.className = 'mob-bar-wrap';
      const inner = document.createElement('div');
      inner.className = 'mob-bar-inner';
      const hpShell = document.createElement('div');
      hpShell.className = 'mob-hp-shell';
      const hpTrack = document.createElement('div');
      hpTrack.className = 'mob-hp-track';
      const hpGhost = document.createElement('div');
      hpGhost.className = 'mob-hp-ghost';
      const hpFill = document.createElement('div');
      hpFill.className = 'mob-hp-fill';
      hpTrack.append(hpGhost, hpFill);
      hpShell.append(hpTrack);
      const atbShell = document.createElement('div');
      atbShell.className = 'mob-atb-shell';
      const atbTrack = document.createElement('div');
      atbTrack.className = 'mob-atb-track';
      const atbFill = document.createElement('div');
      atbFill.className = 'mob-atb-fill';
      atbTrack.append(atbFill);
      atbShell.append(atbTrack);
      const poiseShell = document.createElement('div');
      poiseShell.className = 'mob-poise-shell';
      poiseShell.hidden = true;
      const poiseTrack = document.createElement('div');
      poiseTrack.className = 'mob-poise-track';
      const poiseFill = document.createElement('div');
      poiseFill.className = 'mob-poise-fill';
      poiseTrack.append(poiseFill);
      poiseShell.append(poiseTrack);
      inner.append(hpShell, poiseShell, atbShell);
      root.append(inner);
      root.addEventListener('pointerenter', () => {
        if (battle?.interactive && battle.targetId !== bar.id) battle.target(bar.id);
      });
      root.addEventListener('click', () => {
        if (battle?.target(bar.id)) gameAudio.play('select');
      });
      wideEnemyBarWrap.append(root);
      node = { root, hpGhost, hpFill, atbFill, poiseShell, poiseFill, lastRatio: bar.hpRatio, ghostTarget: bar.hpRatio, ghostDelayUntil: 0, round: battle.round };
      wideEnemyBarNodes.set(bar.id, node);
    }
    const pxX = Math.round(bar.cx * 2 - 28);
    const pxY = Math.round(bar.y * 2);
    const pos = 'translate3d(' + pxX + 'px,' + pxY + 'px,0)';
    if (node.pos !== pos) {
      node.pos = pos;
      node.root.style.transform = pos;
    }
    node.root.classList.toggle('targeted', bar.targeted);
    updateGhostMeter(node, bar.hpRatio, node.hpFill, node.hpGhost, battle.round);
    fillMeter(node.atbFill, bar.atbRatio);
    node.atbFill.classList.toggle('cast', bar.phase === 'cast');
    node.atbFill.classList.toggle('ult', bar.phase === 'ult');
    const hasPoise = (bar.maxPoise ?? 0) > 0;
    node.poiseShell.hidden = !hasPoise;
    if (hasPoise) {
      const broken = (bar.brokenRemaining ?? 0) > 0;
      node.poiseShell.classList.toggle('broken', broken);
      const pRatio = broken
        ? (bar.brokenDuration > 0 ? bar.brokenRemaining / bar.brokenDuration : 0)
        : (bar.poise / bar.maxPoise);
      fillMeter(node.poiseFill, Math.max(0, Math.min(1, pRatio)));
    }
  }
  for (const [id, node] of wideEnemyBarNodes) {
    if (!activeIds.has(id)) {
      node.root.remove();
      wideEnemyBarNodes.delete(id);
    }
  }
}

function syncWideHeroAtbBars() {
  if (!wideHeroAtbWrap) return;
  const bars = renderer?.heroBars ?? [];
  const activeIds = new Set();
  for (const bar of bars) {
    activeIds.add(bar.id);
    let node = wideHeroAtbNodes.get(bar.id);
    if (!node) {
      const root = document.createElement('div');
      root.className = 'field-atb-wrap';
      const track = document.createElement('div');
      track.className = 'field-atb-track';
      const fill = document.createElement('div');
      fill.className = 'field-atb-fill';
      track.append(fill);
      root.append(track);
      wideHeroAtbWrap.append(root);
      node = { root, fill };
      wideHeroAtbNodes.set(bar.id, node);
    }
    const pxX = Math.round(bar.cx * 2 - 18);
    const pxY = Math.round(bar.y * 2);
    const pos = 'translate3d(' + pxX + 'px,' + pxY + 'px,0)';
    if (node.pos !== pos) {
      node.pos = pos;
      node.root.style.transform = pos;
    }
    fillMeter(node.fill, bar.atbRatio);
    node.fill.classList.toggle('cast', bar.phase === 'cast');
    node.fill.classList.toggle('ult', bar.phase === 'ult');
    node.root.classList.toggle('parrying', Boolean(bar.parrying));
    node.root.classList.toggle('is-active', Boolean(bar.active));
    node.root.classList.toggle('is-ready', Boolean(bar.ready && !bar.active));
  }
  for (const [id, node] of wideHeroAtbNodes) {
    if (!activeIds.has(id)) {
      node.root.remove();
      wideHeroAtbNodes.delete(id);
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
  sb_alden: '5-hit blazing lotus cross-blade reckoning on one foe',
  sb_sera: 'Fire starfall across all enemies',
  sb_kael: '3-hit Ice & Wind aerial dive',
  sb_lyra: 'Full-party heal + steady regen',
  sb_ronin: 'Four Wind-infused katana strikes on one foe',
  sb_vex: 'Five Dark & Wind twin-dagger strikes on one foe',
  sb_lucian: 'Four Light-infused sword strikes on one foe',
  ember_snap: 'Quick Fire burst with leaping embers',
  spark_jolt: 'Snappy Lightning bolt with jinking sparks',
  frost_shard: 'Sharp Frost icicle that shatters into snow',
  gale_slice: 'Twin Wind blades with spinning razor whirls',
  windbind: 'Crashing spirit-wind downdraft that slows target ATB',
  squall_sweep: 'Sweeping crescent gusts and helical vortices across all foes',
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
  soulblade_judgment: 'Medium Light — three angelic light-swords crashing into golden cracked earth',
  holy_revival: 'Revive a fallen ally at 70% HP + regen (or restore a living ally)',
  comet_shower: 'Non-Elemental Soul Art — celestial rift raining 5–6 starlight comets onto random foes',
  ancient_magic: 'Non-Elemental Soul Art — celestial seal & spinning arcane orbs fusing into a sky-piercing pillar of ancient light',
  blossom_canopy: 'Wide-Area Healing — golden sunbeams & swirling petal shower (3 waves)',
  moonlit_rain: 'Wide-Area Water — aurora rain & lotuses restoring party + regen (3 waves)',
  grand_trinity: 'Wide-Area Tri-Elemental — 3D Gothic Sky Seal unleashing Volcanic Inferno, Glacial Spires & Tempest Plasma (3 hits)',
  windbreaker: 'Soul Art — leaping twin wind arrows & charged hurricane finisher (3 hits)',
  sovereign_blade: 'Light Soul Art — sapphire halo charge & colossal summoned greatsword cleave (2 hits)',
  pilfer: 'Shadowblade Soul Art — Shadow-Rift Phase Blink, aerial crimson dive slash, and live item steal',
};

const sandbox = new URLSearchParams(location.search).get('studio') === '1';
let battle;

function applyLayout() {
  attribute(stageEl, 'data-layout', 'wide');
  attribute(shellEl, 'data-layout', 'wide');
  syncHudScale();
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
const wideCmdPanel = byId('w-cmd-panel');
const wideCmdPortrait = byId('w-cmd-portrait');
const wideCmdPrev = byId('w-cmd-prev');
const wideCmdNext = byId('w-cmd-next');
const wideSwitchHeroBtn = byId('w-switch-hero');
const wideDefendBtn = byId('w-defend-btn');
const wideCatBtns = [...document.querySelectorAll('#wide-hud .cmd-btn')];
const widePartyNodes = new Map();
let cmdPortraitKey = '';

function cycleReadyHero(dir = 1) {
  if (!battle?.skip(dir)) return false;
  openDrawerCat = null;
  if (wideDrawerList) wideDrawerList.dataset.sig = '';
  gameAudio.play('select');
  updateHud();
  return true;
}

if (wideCmdPrev) wideCmdPrev.addEventListener('click', () => cycleReadyHero(-1));
if (wideCmdNext) wideCmdNext.addEventListener('click', () => cycleReadyHero(1));
if (wideSwitchHeroBtn) wideSwitchHeroBtn.addEventListener('click', () => cycleReadyHero(1));

function syncHeroPortrait(node, unit) {
  const parts = renderer?.assets?.heroRig?.parts;
  if (!parts || !node.portCanvas) return;
  const headKey = resolveHeroRigLoadout(unit).head;
  if (node.headKey === headKey) return;
  if (drawHeroPortrait(node.portCanvas, parts, unit)) node.headKey = headKey;
}

const PARRY_KEYS = ['Q', 'W', 'E', 'R'];

function ensureWideParty() {
  if (!widePartyEl || !battle.heroes.length) return;
  const existingIds = [...widePartyNodes.keys()];
  if (existingIds.length === battle.heroes.length && battle.heroes.every((h, i) => existingIds[i] === h.id)) return;
  widePartyEl.replaceChildren();
  widePartyNodes.clear();
  battle.heroes.forEach((hero, heroIndex) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'hero-strip';
    const keyLabel = PARRY_KEYS[heroIndex] ?? '';
    const segHtml = '<div class="arts-seg"><div class="arts-seg-well"><div class="arts-seg-fill tier1"></div><div class="arts-seg-fill tier2"></div></div></div>';
    btn.innerHTML =
      '<div class="h-port"><canvas class="wh-port" width="22" height="22" aria-hidden="true"></canvas>' +
        (keyLabel ? '<span class="h-parry-key" aria-hidden="true">' + keyLabel + '</span>' : '') +
      '</div>' +
      '<div class="h-col">' +
        '<div class="h-top-row"><span class="h-name"></span><span class="h-ready-tag"></span><span class="h-hp-val"></span></div>' +
        '<div class="h-bar-stack">' +
          '<div class="h-hp-bevel"><div class="h-hp-track">' +
            '<div class="h-hp-ghost"></div><div class="h-hp-fill"></div>' +
          '</div></div>' +
          '<div class="h-mp-line">' +
            '<div class="h-mp-bevel"><div class="h-mp-track">' +
              '<div class="h-mp-fill"></div>' +
            '</div></div>' +
            '<span class="h-mp-val"></span>' +
          '</div>' +
          '<div class="h-arts-row">' + segHtml.repeat(5) + '</div>' +
        '</div>' +
      '</div>';
    btn.addEventListener('pointerdown', (event) => {
      if (event.pointerType === 'mouse' && event.button !== 0) return;
      if (openDrawerCat === 'items' || openDrawerCat === 'skills') return;
      if (battle.parry(hero.id)) {
        event.preventDefault();
        btn._parryHandled = true;
      }
    });
    btn.addEventListener('click', () => {
      if (btn._parryHandled) {
        btn._parryHandled = false;
        return;
      }
      if (battle.interactive && !battle.auto &&
          hero.id !== battle.activeId && !hero.cast && hero.atb >= 1 && hero.hp > 0 &&
          openDrawerCat !== 'skills' && openDrawerCat !== 'items') {
        if (battle.selectHero(hero.id)) {
          openDrawerCat = null;
          if (wideDrawerList) wideDrawerList.dataset.sig = '';
          gameAudio.play('select');
          updateHud();
          return;
        }
      }
      if (battle.target(hero.id)) gameAudio.play('select');
    });
    widePartyEl.append(btn);
    const artsSegs = [...btn.querySelectorAll('.arts-seg')].map((seg) => ({
      t1: seg.querySelector('.arts-seg-fill.tier1'),
      t2: seg.querySelector('.arts-seg-fill.tier2'),
    }));
    widePartyNodes.set(hero.id, {
      btn,
      portCanvas: btn.querySelector('.wh-port'),
      headKey: '',
      name: btn.querySelector('.h-name'),
      readyTag: btn.querySelector('.h-ready-tag'),
      hpVal: btn.querySelector('.h-hp-val'),
      hpGhost: btn.querySelector('.h-hp-ghost'),
      hpFill: btn.querySelector('.h-hp-fill'),
      mpVal: btn.querySelector('.h-mp-val'),
      mpFill: btn.querySelector('.h-mp-fill'),
      artsRow: btn.querySelector('.h-arts-row'),
      artsSegs,
      lastRatio: 1,
      ghostTarget: 1,
      ghostDelayUntil: 0,
      round: 0,
    });
  });
}

function artSortRank(key) {
  const move = ABILITIES[key];
  if (!move) return 9;
  if ((move.cost ?? 0) > 0 || move.folder === 'Soul Breaks') return 0;
  if (move.folder === 'Soul Arts') return 1;
  if (move.folder !== 'Weapon') return 2;
  return 3;
}

function categoryKeys(hero, cat) {
  if (!hero) return [];
  if (cat === 'main') return ['attack', 'defend'];
  if (cat === 'skills') return hero.commands.filter((k) => k !== 'attack' && k !== 'defend' && !isArtAbility(k));
  if (cat === 'sb') return hero.commands.filter((k) => isArtAbility(k)).sort((a, b) => artSortRank(a) - artSortRank(b));
  if (cat === 'items') return Object.keys(ITEMS).filter((key) => ITEMS[key].kind !== 'material');
  return [];
}

function renderWideDrawer(hero) {
  if (!wideDrawerEl) return;
  if (!openDrawerCat || !battle.interactive || battle.auto || !hero) {
    wideDrawerEl.classList.remove('is-open');
    wideDrawerEl.inert = true;
    return;
  }
  const labels = { main: 'Main', skills: 'Magic', sb: 'Arts', items: 'Items' };
  const isItem = openDrawerCat === 'items';
  const keys = categoryKeys(hero, openDrawerCat);
  const usable = (key) => isItem ? battle.canUseItem(hero, key) : battle.canUse(hero, key);
  put(wideDrawerTitle, labels[openDrawerCat] ?? openDrawerCat);
  put(wideDrawerSub, openDrawerCat === 'sb'
    ? Math.floor((hero.arts ?? 0) * 10) / 10 + ' / 10 Arts \u00b7 ' + hero.mp + ' MP'
    : openDrawerCat === 'items'
      ? 'Pouch'
      : hero.mp + ' / ' + hero.maxMp + ' MP');
  wideDrawerEl.classList.add('is-open');
  wideDrawerEl.inert = false;

  const sig = openDrawerCat + ':' + hero.id + ':' + hero.mp + ':' + hero.sb + ':' +
    keys.map((k) => k + '=' + (isItem ? battle.items[k] : hero.charges[k] ?? '') + ':' + usable(k)).join(',');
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

  const createDrawerButton = (key, gem = null) => {
    const move = (isItem ? ITEMS : ABILITIES)[key];
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'drawer-item' + (gem ? ' is-gem-skill' : '');
    if (gem) {
      btn.style.setProperty('--gem-color', gem.color);
      btn.style.setProperty('--gem-text', gem.textColor);
    }
    attribute(btn, 'aria-disabled', !usable(key));
    btn.title = isItem ? move.desc : ((move.desc ?? ABILITY_DESC[key] ?? '') +
      (move.uses !== undefined ? ' (' + hero.charges[key] + ' uses left)' : ''));
    const badge = emblem(moveEmblem(key, move, isItem));
    const nm = document.createElement('span');
    nm.className = 'drawer-item-name';
    nm.textContent = move.name;
    const cost = document.createElement('span');
    const mpCost = isItem ? 0 : abilityMpCost(key, move);
    cost.className = 'drawer-cost' + (isItem ? ' item' : move.cost ? ' ult' : '');
    cost.textContent = isItem
      ? battle.items[key] + ' left'
      : move.cost
        ? Math.max(1, Math.round(move.cost / 20)) + ' Seg'
        : mpCost > 0
          ? mpCost + ' MP'
          : move.uses !== undefined
            ? hero.charges[key] + ' left'
            : '\u221e';
    btn.append(badge, nm, cost);
    btn.addEventListener('click', () => {
      if (!(isItem ? battle.useItem(key) : battle.command(key))) return;
      openDrawerCat = null;
      wideDrawerList.dataset.sig = '';
      wideDrawerEl.classList.remove('is-open');
      wideDrawerEl.inert = true;
    });
    return btn;
  };

  if (openDrawerCat === 'skills') {
    for (const gem of groupMagicSkillsByGem(keys)) {
      const groupEl = document.createElement('div');
      groupEl.className = 'drawer-gem-group';
      const head = document.createElement('div');
      head.className = 'drawer-gem-head';
      const pip = document.createElement('span');
      pip.className = 'gem-pip';
      pip.style.setProperty('--gem-color', gem.color);
      const gemName = document.createElement('span');
      gemName.className = 'drawer-gem-name';
      gemName.textContent = gem.name;
      gemName.style.color = gem.color;
      head.append(pip, gemName);
      if (gem.tier) {
        const tier = document.createElement('span');
        tier.className = 'drawer-gem-tier';
        tier.textContent = gem.tier;
        head.append(tier);
      }
      groupEl.append(head);
      for (const key of gem.skills) {
        groupEl.append(createDrawerButton(key, gem));
      }
      wideDrawerList.append(groupEl);
    }
    return;
  }

  for (const key of keys) {
    wideDrawerList.append(createDrawerButton(key));
  }
}

function updateWideHud(hero, name, charging, enraging, showAction, canSkip) {
  if (!wideHud || !isWide) return;
  ensureWideParty();
  syncWideEnemyBars();
  syncWideHeroAtbBars();

  const boss = battle.enemies.find((enemy) => enemy.boss);
  const isBossRound = Boolean(boss);
  if (wideGoldTxt) put(wideGoldTxt, displayedGold.toLocaleString('en-US') + ' G');
  if (wideLootDropsTxt) {
    const d = battle.lootDrops ?? {};
    const totalDrops = (d.bag ?? 0) + (d.box ?? 0) + (d.silver ?? 0) + (d.gold ?? 0);
    put(wideLootDropsTxt, String(totalDrops));
  }
  if (renderer) {
    renderer.setLootTarget(cachedLootTarget.x, cachedLootTarget.y);
  }
  put(byId('w-round'), 'Round ' + battle.round + ' / ' + ROUNDS.length);
  put(byId('w-loc'), isBossRound ? (ZONES[activeZoneId]?.bossName ?? name) : (ZONES[activeZoneId]?.title ?? name));

  const alertEl = byId('w-alert');
  const ultName = boss?.cast?.key ?? boss?.ultimate ?? 'Inferno Breath';
  const dupRound = battle.banner.style === 'round';
  const alertText = charging ? 'Charging ' + ultName
    : enraging ? boss.name + ' enrages'
    : (showAction && !dupRound) ? battle.banner.name : '';
  attribute(alertEl, 'aria-hidden', !alertText);
  alertEl.style.opacity = '';
  alertEl.style.display = '';
  if (alertText) {
    put(alertEl, alertText);
    const alertStyle = charging || enraging ? 'danger' : (showAction && battle.banner.style === 'break') ? 'break' : '';
    attribute(alertEl, 'data-style', alertStyle);
  }

  if (wideBossHud) {
    wideBossHud.classList.toggle('hidden', !isBossRound);
    attribute(wideBossHud, 'aria-hidden', !isBossRound);
    if (isBossRound) {
      put(wideBossName, boss.name);
      put(wideBossHpTxt, boss.hp.toLocaleString('en-US') + ' / ' + boss.maxHp.toLocaleString('en-US'));
      const hpRatio = Math.max(0, Math.min(1, boss.hp / boss.maxHp));
      updateGhostMeter(bossGhostState, hpRatio, wideBossHpFill, wideBossHpGhost, battle.round);
      if (wideBossPoiseRow) {
        const hasPoise = (boss.maxPoise ?? 0) > 0;
        wideBossPoiseRow.hidden = !hasPoise;
        if (hasPoise) {
          const broken = boss.hp > 0 && (boss.brokenRemaining ?? 0) > 0;
          const interrupted = boss.hp > 0 && (boss.interruptedAt ?? -10) >= 0 && (battle.now - boss.interruptedAt) < 1.4 * GAME_TIME_SCALE;
          wideBossPoiseRow.classList.toggle('broken', broken);
          wideBossPoiseRow.classList.toggle('interrupted', interrupted);
          const pRatio = boss.hp <= 0
            ? 0
            : broken
              ? (boss.brokenDuration > 0 ? boss.brokenRemaining / boss.brokenDuration : 0)
              : (boss.poise / boss.maxPoise);
          fillMeter(wideBossPoiseFill, Math.max(0, Math.min(1, pRatio)));
          put(wideBossPoiseLabel, interrupted ? 'INTERRUPTED' : broken ? 'EXPOSED' : 'POISE');
          const poiseText = boss.hp <= 0
            ? '0 / ' + boss.maxPoise
            : broken
              ? 'EXPOSED +40% \u00b7 ' + boss.brokenRemaining.toFixed(1) + 's'
              : Math.ceil(boss.poise) + ' / ' + boss.maxPoise;
          put(wideBossPoiseVal, poiseText);
        }
      }
      const bProgress = boss.hp <= 0 ? 0 : (boss.cast ? 1 - boss.cast.remaining / boss.cast.duration : boss.atb);
      fillMeter(wideBossAtbFill, Math.max(0, Math.min(1, bProgress)));
      const bPhase = boss.atbPhase ?? (boss.cast?.inferno ? 'ult' : boss.cast ? 'cast' : 'attack');
      wideBossAtbFill.classList.toggle('cast', bPhase === 'cast');
      wideBossAtbFill.classList.toggle('ult', bPhase === 'ult');
      const intentLabel = boss.hp <= 0
        ? 'Defeated'
        : (boss.brokenRemaining ?? 0) > 0
          ? 'Staggered'
          : boss.cast
            ? (bPhase === 'ult' ? 'Ult \u00b7 ' : bPhase === 'cast' ? 'Cast \u00b7 ' : '') + boss.cast.key
            : boss.breatheNext
              ? 'Ult \u00b7 ' + (boss.ultimate ?? 'Ultimate')
              : 'Attack';
      put(wideBossIntent, intentLabel);
      wideBossIntent.classList.toggle('cast', bPhase === 'cast');
      wideBossIntent.classList.toggle('ult', bPhase === 'ult');
      const weak = boss.weak ?? [];
      const sig = weak.join(',');
      if (bossGhostState.weakSig !== sig && wideBossWeak) {
        bossGhostState.weakSig = sig;
        wideBossWeak.replaceChildren(...weak.map((el) => emblem(el.toLowerCase())));
      }
    }
  }

  const readyHeroes = battle.heroes.filter((unit) => !unit.cast && unit.atb >= 1 && unit.hp > 0);
  const readyCount = readyHeroes.length;
  for (const unit of battle.heroes) {
    const node = widePartyNodes.get(unit.id);
    if (!node) continue;
    syncHeroPortrait(node, unit);
    put(node.name, unit.name);
    put(node.hpVal, unit.hp.toLocaleString('en-US') + '/' + unit.maxHp.toLocaleString('en-US'));
    const hpRatio = Math.max(0, Math.min(1, unit.hp / unit.maxHp));
    const hpPct = Math.round(hpRatio * 100);
    const isCrit = unit.hp > 0 && hpPct <= 25;
    const isLow = unit.hp > 0 && !isCrit && hpPct <= 50;
    updateGhostMeter(node, hpRatio, node.hpFill, node.hpGhost, battle.round);
    node.hpFill.classList.toggle('low', isLow);
    node.hpFill.classList.toggle('crit', isCrit);

    const mpRatio = unit.maxMp ? Math.max(0, Math.min(1, unit.mp / unit.maxMp)) : 0;
    fillMeter(node.mpFill, mpRatio);
    if (node.mpVal) put(node.mpVal, unit.mp + '/' + unit.maxMp);

    const artsVal = Math.max(0, Math.min(10, unit.arts ?? (unit.sb / 20)));
    node.artsRow.classList.toggle('max-arts', artsVal >= 10);
    node.artsSegs.forEach((seg, sIdx) => {
      fillMeter(seg.t1, Math.max(0, Math.min(1, artsVal - sIdx)));
      fillMeter(seg.t2, Math.max(0, Math.min(1, artsVal - (5 + sIdx))));
    });

    const isReady = !unit.cast && unit.atb >= 1 && unit.hp > 0;
    const isActing = battle.activeId === unit.id && unit.hp > 0 && !battle.auto;
    const isSwitchable = isReady && !isActing && readyCount > 1 && battle.interactive && !battle.auto;
    const isParrying = unit.hp > 0 && (unit.parryUntil ?? -10) > battle.now;
    const sinceWarn = battle.now - (unit.parryWarnAt ?? -10);
    const isParryWarn = unit.hp > 0 && sinceWarn >= 0 && sinceWarn < (0.20 * GAME_TIME_SCALE);
    put(node.readyTag, unit.hp <= 0 ? 'KO' : isParrying ? 'PARRY' : isActing ? 'TURN' : isReady ? 'READY' : '');
    node.btn.classList.toggle('ready', isReady);
    node.btn.classList.toggle('active', isActing);
    node.btn.classList.toggle('switchable', isSwitchable);
    node.btn.classList.toggle('ko', unit.hp <= 0);
    node.btn.classList.toggle('parrying', isParrying);
    node.btn.classList.toggle('parry-warn', isParryWarn);
    node.btn.classList.toggle('parry-locked', unit.hp > 0 && Boolean(unit.parryLocked));
    node.btn.title = isSwitchable ? 'Click to switch turn to ' + unit.name : '';
  }

  if (drawerHeroId !== hero?.id) {
    drawerHeroId = hero?.id ?? null;
    openDrawerCat = null;
  }
  const canAct = battle.interactive && !battle.auto && Boolean(battle.activeHero);
  wideCmdPanel?.classList.toggle('is-ready', canAct);
  if (wideCmdPortrait && hero) {
    const parts = renderer?.assets?.heroRig?.parts;
    const nextPortKey = hero.id + ':' + resolveHeroRigLoadout(hero).head;
    if (parts && cmdPortraitKey !== nextPortKey) {
      if (drawHeroPortrait(wideCmdPortrait, parts, hero)) cmdPortraitKey = nextPortKey;
    }
  }
  const canSwitch = Boolean(canAct && canSkip && readyCount > 1);
  if (wideCmdPrev && !wideSwitchHeroBtn) wideCmdPrev.hidden = !canSwitch;
  if (wideCmdNext && !wideSwitchHeroBtn) wideCmdNext.hidden = !canSwitch;
  if (wideSwitchHeroBtn) attribute(wideSwitchHeroBtn, 'aria-disabled', !canSwitch);
  if (wideDefendBtn) {
    const isGuarding = Boolean(hero && (hero.status?.guard ?? 0) > battle.combatTime);
    wideDefendBtn.classList.toggle('on', isGuarding);
  }
  const cmdHeroEl = byId('w-cmd-hero');
  if (cmdHeroEl) {
    put(cmdHeroEl, hero ? hero.name : '');
  }
  const activeArts = hero ? Math.max(0, Math.min(10, hero.arts ?? (hero.sb / 20))) : 0;
  for (const btn of wideCatBtns) {
    const cat = btn.dataset.cat;
    const action = btn.dataset.action;
    attribute(btn, 'aria-disabled', !canAct);
    if (cat) attribute(btn, 'aria-expanded', openDrawerCat === cat);
    if (cat === 'sb') {
      btn.classList.toggle('arts-ready', Boolean(canAct && activeArts >= 5));
      btn.classList.toggle('arts-overdrive', Boolean(canAct && activeArts >= 10));
    }
    const isSelected = Boolean(canAct && ((cat && openDrawerCat === cat) || (!openDrawerCat && action === 'attack')));
    btn.classList.toggle('selected', isSelected);
  }
  renderWideDrawer(hero);
  const slowMoActive = syncTacticalSlowMoState();
  wideHud.classList.toggle('slow-mo-active', slowMoActive);
  if (wideSlowMoBadge) wideSlowMoBadge.hidden = !slowMoActive;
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

function cancelVictoryAnimation() {
  if (victoryAnimFrameId !== null) {
    cancelAnimationFrame(victoryAnimFrameId);
    victoryAnimFrameId = null;
  }
  victorySettleFn = null;
}

function drawLootSprite16(canvas, sprite) {
  if (!canvas || !sprite) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(sprite, 0, 0, canvas.width, canvas.height);
}

function formatDuration(sec) {
  const s = Math.max(0, Math.round(sec || 0));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function renderVictoryLedger(summary, fromAtlas) {
  cancelVictoryAnimation();
  const ledger = byId('victory-ledger');
  if (!ledger || !summary) return;

  const zone = ZONES[activeZoneId] ?? ZONES.citadel;
  const stageZone = Object.values(ZONES).find((z) => z.rounds?.some((r) => r.stage === battle.stage));
  const fallbackZoneTitle = stageZone?.title ?? zone.title;
  const nodeName = fromAtlas ? (getNode(overworldState.areaId, activeOverworldNodeId)?.name ?? fallbackZoneTitle) : (summary.zoneName || fallbackZoneTitle);
  put(byId('vic-subtitle'), `${nodeName} \u00b7 ${summary.bossName} \u00b7 ${summary.wavesCleared} ${summary.wavesCleared === 1 ? 'wave' : 'waves'}`);

  const pipsEl = byId('vic-medal-pips');
  if (pipsEl) {
    pipsEl.replaceChildren();
    for (let i = 0; i < 3; i++) {
      const pip = document.createElement('span');
      pip.className = 'medal-pip' + (i < summary.medals ? '' : ' empty');
      pipsEl.appendChild(pip);
    }
  }
  put(byId('vic-medal-label'), `${summary.medals}/3 medals`);
  put(byId('vic-duration'), formatDuration(summary.durationSec));

  const lootSprites = getLootSprites();
  drawLootSprite16(byId('vic-gold-icon'), lootSprites.coin?.[0]);

  const goldAmountEl = byId('vic-gold-amount');
  const goldSubEl = byId('vic-gold-sub');
  const itemsCountEl = byId('vic-items-count');
  const itemsListEl = byId('vic-items-list');
  const itemDescEl = byId('vic-item-desc');
  const partyRowsEl = byId('vic-party-rows');

  if (goldSubEl) {
    goldSubEl.textContent = `Treasury ${summary.treasuryTotal.toLocaleString('en-US')} G \u00b7 +${summary.waveBonus} wave bonus`;
  }
  if (itemsCountEl) {
    const n = summary.items.length;
    itemsCountEl.textContent = `${n} ${n === 1 ? 'drop' : 'drops'}`;
  }

  // Build Party Rows
  const rigParts = renderer?.assets?.heroRig?.parts;
  partyRowsEl.replaceChildren();
  summary.heroes.forEach((h) => {
    const row = document.createElement('div');
    row.className = 'hero-row';
    row.dataset.heroId = h.id;
    row.innerHTML = `
      <div class="hero-id">
        <canvas class="hero-portrait" width="28" height="28"></canvas>
        <div class="hero-meta">
          <div class="hero-name-line">
            <span class="hero-name"></span>
            <span class="hero-lvl" data-lvl></span>
          </div>
          <div class="hero-subline" data-subline></div>
        </div>
      </div>
      <div class="bar-cell">
        <div class="bar-top">
          <span class="bar-title" data-exp-label>Next level</span>
          <span class="bar-gain exp">+${h.expGain}</span>
        </div>
        <div class="bar-track"><div class="bar-fill exp" data-exp-fill></div></div>
        <div class="bar-nums"><span data-exp-text></span></div>
      </div>
      <div class="bar-cell">
        <div class="bar-top">
          <span class="bar-title" data-mast-title></span>
          <span class="bar-gain mastery">+${h.mastGain}</span>
        </div>
        <div class="bar-track"><div class="bar-fill mastery" data-mast-fill></div></div>
        <div class="bar-nums">
          <span data-mast-rank></span>
          <span data-mast-text></span>
        </div>
      </div>
    `;
    row.querySelector('.hero-name').textContent = h.name;
    row.querySelector('[data-lvl]').textContent = `Lv ${h.lvlBefore}`;
    row.querySelector('[data-subline]').textContent = h.role;
    row.querySelector('[data-exp-text]').textContent = `${h.expBefore} / ${h.expMaxBefore}`;
    row.querySelector('[data-mast-title]').textContent = h.weaponName;
    row.querySelector('[data-mast-rank]').textContent = `Rank ${h.rankBefore}`;
    row.querySelector('[data-mast-text]').textContent = `${h.mastBefore} / ${h.mastMaxBefore}`;

    const portCanvas = row.querySelector('.hero-portrait');
    const battleUnit = battle.heroes.find((u) => u.id === h.id);
    if (rigParts && battleUnit && portCanvas) {
      drawHeroPortrait(portCanvas, rigParts, battleUnit);
    }
    partyRowsEl.appendChild(row);
  });

  // Build Item Rows
  itemsListEl.replaceChildren();
  summary.items.forEach((item, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'item-row' + (idx === 0 ? ' selected' : '');
    btn.innerHTML = `
      <span class="item-left">
        <canvas class="pixel-icon-16" width="16" height="16" aria-hidden="true"></canvas>
        <span class="rarity-dot ${item.rarity}"></span>
        <span class="item-name"></span>
      </span>
      <span class="item-qty"></span>
    `;
    btn.querySelector('.item-name').textContent = item.name;
    btn.querySelector('.item-qty').textContent = `\u00d7${item.qty}`;
    const sprite = lootSprites.icons?.[item.icon] ?? lootSprites.icons?.potion;
    drawLootSprite16(btn.querySelector('.pixel-icon-16'), sprite);
    btn.addEventListener('click', () => {
      itemsListEl.querySelectorAll('.item-row').forEach((el, i) => el.classList.toggle('selected', i === idx));
      if (itemDescEl) itemDescEl.textContent = item.desc;
    });
    itemsListEl.appendChild(btn);
  });
  if (itemDescEl) itemDescEl.textContent = summary.items[0]?.desc ?? '';

  const rowRefs = [...partyRowsEl.querySelectorAll('.hero-row')].map((row) => ({
    row,
    expFill: row.querySelector('[data-exp-fill]'),
    expLabel: row.querySelector('[data-exp-label]'),
    expText: row.querySelector('[data-exp-text]'),
    lvlEl: row.querySelector('[data-lvl]'),
    subline: row.querySelector('[data-subline]'),
    mastFill: row.querySelector('[data-mast-fill]'),
    mastText: row.querySelector('[data-mast-text]'),
    rankEl: row.querySelector('[data-mast-rank]'),
  }));
  const itemEls = [...itemsListEl.querySelectorAll('.item-row')];

  const applySettled = () => {
    cancelVictoryAnimation();
    if (goldAmountEl) goldAmountEl.textContent = `+${summary.goldEarned.toLocaleString('en-US')} G`;
    itemEls.forEach((el) => el.classList.add('settled'));
    rowRefs.forEach(({ expFill, expLabel, expText, lvlEl, subline, mastFill, mastText, rankEl }, i) => {
      const h = summary.heroes[i];
      if (!h) return;

      expFill.style.transform = `scaleX(${Math.max(0, Math.min(1, h.expAfter / h.expMaxAfter)).toFixed(4)})`;
      expText.textContent = `${h.expAfter} / ${h.expMaxAfter}`;
      if (h.lvlAfter > h.lvlBefore) {
        expFill.classList.add('flash');
        lvlEl.textContent = `Lv ${h.lvlBefore} \u2192 ${h.lvlAfter}`;
        lvlEl.classList.add('upgraded');
        expLabel.textContent = 'Level up';
        expLabel.style.color = 'var(--vl-brass-bright)';
        expLabel.style.fontWeight = '500';
        if (h.statDelta) {
          subline.textContent = h.statDelta;
          subline.style.color = 'var(--vl-brass)';
          subline.style.fontFamily = 'var(--vl-mono)';
        }
      } else {
        lvlEl.textContent = `Lv ${h.lvlAfter}`;
      }

      mastFill.style.transform = `scaleX(${Math.max(0, Math.min(1, h.mastAfter / h.mastMaxAfter)).toFixed(4)})`;
      mastText.textContent = `${h.mastAfter} / ${h.mastMaxAfter}`;
      if (h.rankAfter > h.rankBefore) {
        mastFill.classList.add('flash');
        rankEl.textContent = `Rank ${h.rankBefore} \u2192 ${h.rankAfter}`;
        rankEl.style.color = '#a8ccf8';
      } else {
        rankEl.textContent = `Rank ${h.rankAfter}`;
      }
    });
  };

  victorySettleFn = applySettled;

  const duration = 1050;
  const startTime = performance.now();
  const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

  const tick = (now) => {
    const elapsed = now - startTime;
    const rawT = Math.min(1, elapsed / duration);
    const t = easeOutCubic(rawT);

    if (goldAmountEl) {
      goldAmountEl.textContent = `+${Math.round(summary.goldEarned * t).toLocaleString('en-US')} G`;
    }
    itemEls.forEach((el, idx) => {
      if (elapsed >= 30 + idx * 45) el.classList.add('settled');
    });

    rowRefs.forEach(({ expFill, expLabel, expText, lvlEl, subline, mastFill, mastText, rankEl }, i) => {
      const h = summary.heroes[i];
      if (!h) return;

      const expStartPct = h.expBefore / h.expMaxBefore;
      if (h.lvlAfter > h.lvlBefore) {
        const totalTravel = (1 - expStartPct) + (h.lvlAfter - h.lvlBefore - 1) + (h.expAfter / h.expMaxAfter);
        const curTravel = totalTravel * t;
        if (expStartPct + curTravel < 1) {
          expFill.style.transform = `scaleX(${Math.max(0, Math.min(1, expStartPct + curTravel)).toFixed(4)})`;
          expText.textContent = `${Math.round((expStartPct + curTravel) * h.expMaxBefore)} / ${h.expMaxBefore}`;
        } else {
          const wrapped = (expStartPct + curTravel - 1) % 1;
          expFill.style.transform = `scaleX(${Math.max(0, Math.min(1, rawT >= 1 ? h.expAfter / h.expMaxAfter : wrapped)).toFixed(4)})`;
          expFill.classList.add('flash');
          lvlEl.textContent = `Lv ${h.lvlBefore} \u2192 ${h.lvlAfter}`;
          lvlEl.classList.add('upgraded');
          expLabel.textContent = 'Level up';
          expLabel.style.color = 'var(--vl-brass-bright)';
          expLabel.style.fontWeight = '500';
          if (h.statDelta) {
            subline.textContent = h.statDelta;
            subline.style.color = 'var(--vl-brass)';
            subline.style.fontFamily = 'var(--vl-mono)';
          }
          const val = rawT >= 1 ? h.expAfter : Math.round(wrapped * h.expMaxAfter);
          expText.textContent = `${val} / ${h.expMaxAfter}`;
        }
      } else {
        const expEndPct = h.expAfter / h.expMaxAfter;
        expFill.style.transform = `scaleX(${Math.max(0, Math.min(1, expStartPct + (expEndPct - expStartPct) * t)).toFixed(4)})`;
        expText.textContent = `${Math.round(h.expBefore + (h.expAfter - h.expBefore) * t)} / ${h.expMaxAfter}`;
      }

      const mastStartPct = h.mastBefore / h.mastMaxBefore;
      if (h.rankAfter > h.rankBefore) {
        const totalTravel = (1 - mastStartPct) + (h.rankAfter - h.rankBefore - 1) + (h.mastAfter / h.mastMaxAfter);
        const curTravel = totalTravel * t;
        if (mastStartPct + curTravel < 1) {
          mastFill.style.transform = `scaleX(${Math.max(0, Math.min(1, mastStartPct + curTravel)).toFixed(4)})`;
          mastText.textContent = `${Math.round((mastStartPct + curTravel) * h.mastMaxBefore)} / ${h.mastMaxBefore}`;
        } else {
          const wrapped = (mastStartPct + curTravel - 1) % 1;
          mastFill.style.transform = `scaleX(${Math.max(0, Math.min(1, rawT >= 1 ? h.mastAfter / h.mastMaxAfter : wrapped)).toFixed(4)})`;
          mastFill.classList.add('flash');
          rankEl.textContent = `Rank ${h.rankBefore} \u2192 ${h.rankAfter}`;
          rankEl.style.color = '#a8ccf8';
          const val = rawT >= 1 ? h.mastAfter : Math.round(wrapped * h.mastMaxAfter);
          mastText.textContent = `${val} / ${h.mastMaxAfter}`;
        }
      } else {
        const mastEndPct = h.mastAfter / h.mastMaxAfter;
        mastFill.style.transform = `scaleX(${Math.max(0, Math.min(1, mastStartPct + (mastEndPct - mastStartPct) * t)).toFixed(4)})`;
        mastText.textContent = `${Math.round(h.mastBefore + (h.mastAfter - h.mastBefore) * t)} / ${h.mastMaxAfter}`;
      }
    });

    if (rawT < 1) {
      victoryAnimFrameId = requestAnimationFrame(tick);
    } else {
      victoryAnimFrameId = null;
    }
  };
  victoryAnimFrameId = requestAnimationFrame(tick);
}

function showResult(won) {
  const medals = byId('medals');
  const zone = ZONES[activeZoneId] ?? ZONES.citadel;
  const fromAtlas = Boolean(activeOverworldNodeId);
  if (won && battle.victorySummary) {
    renderVictoryLedger(battle.victorySummary, fromAtlas);
    return;
  }
  cancelVictoryAnimation();
  const returnAtlasBtn = byId('return-atlas');
  const playAgainBtn = byId('play-again');
  const changeZoneBtn = byId('change-zone');
  if (returnAtlasBtn) returnAtlasBtn.hidden = !fromAtlas;
  if (playAgainBtn) playAgainBtn.hidden = fromAtlas;
  if (changeZoneBtn) changeZoneBtn.hidden = fromAtlas;

  medals.replaceChildren();
  medals.hidden = !won;
  if (won) {
    const ratings = rateMedals(battle.stats);
    const total = ratings.reduce((sum, rating) => sum + rating.medals, 0);
    put(byId('result-stamp'), (total === 9 ? 'MASTERED!' : 'CHAMPION') + '  \u00b7  ' + total + '/9 MEDALS');
    put(byId('result-title'), fromAtlas ? (getNode(overworldState.areaId, activeOverworldNodeId)?.name ?? 'Victory') : zone.victoryTitle);
    const drops = battle.lootDrops ?? {};
    const chests = (drops.box ?? 0) + (drops.silver ?? 0) + (drops.gold ?? 0);
    const bags = drops.bag ?? 0;
    const lootParts = [`+${(battle.gold ?? 0).toLocaleString('en-US')} G`];
    if (chests > 0) lootParts.push(`${chests} chest${chests === 1 ? '' : 's'}`);
    if (bags > 0) lootParts.push(`${bags} pouch${bags === 1 ? '' : 'es'}`);
    lootParts.push(`${battle.loot} orbs`);
    put(
      byId('result-summary'),
      fromAtlas && lastOverworldResolution?.summary
        ? lastOverworldResolution.summary
        : `${zone.victorySummary} Recovered ${lootParts.join(' \u00b7 ')}.`
    );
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
    put(byId('result-summary'), fromAtlas && lastOverworldResolution?.summary ? lastOverworldResolution.summary : zone.defeatSummary);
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

const STAGE_KEY_TO_ASSET_ID = {
  forest: 'woodlands',
  bridge: 'citadel_bridge',
  sanctum: 'citadel_sanctum',
  mire: 'mire',
  caverns: 'caverns',
  passage: 'passage',
  ruins: 'ruins',
  sentinel_ruins: 'sentinel_ruins',
  citadel: 'citadel_bridge',
};

function resolveAssetStageId(stage) {
  return STAGE_KEY_TO_ASSET_ID[stage] ?? 'citadel_bridge';
}

function collectMoveEffects(move, out) {
  if (!move) return;
  if (move.effect) {
    out.add(move.effect);
    out.add(move.effect + '-back');
    out.add(move.effect + '-front');
  }
  if (move.extra) out.add(move.extra);
  if (move.hitEffect) out.add(move.hitEffect);
  if (move.summon?.effect) out.add(move.summon.effect);
}

async function ensureRoundAssets(roundConfig) {
  if (!gameAssets || !roundConfig) return;
  const tasks = [];
  if (roundConfig.stage) {
    tasks.push(gameAssets.ensureStage?.(resolveAssetStageId(roundConfig.stage)));
  }
  const effects = new Set();
  const seenMobSprites = new Set();
  const collectEnemyAssets = (enemySpec) => {
    if (!enemySpec) return;
    if (enemySpec.sprite && !seenMobSprites.has(enemySpec.sprite)) {
      seenMobSprites.add(enemySpec.sprite);
      tasks.push(gameAssets.ensureMob?.(enemySpec.sprite));
    }
    const moveKeys = [...(enemySpec.ai ?? []), enemySpec.ultimate].filter(Boolean);
    for (const key of moveKeys) {
      const move = ENEMY_MOVES[key] ?? ABILITIES[key];
      collectMoveEffects(move, effects);
      if (move?.summon?.pool?.length) {
        for (const tplKey of move.summon.pool) {
          const tpl = ENEMY_TEMPLATES[tplKey];
          if (tpl && tpl.sprite !== enemySpec.sprite) collectEnemyAssets(tpl);
        }
      }
    }
  };
  for (const enemy of roundConfig.enemies ?? []) {
    collectEnemyAssets(enemy);
  }
  for (const hero of Object.values(HEROES)) {
    for (const key of [...(hero.abilities ?? []), ...(hero.soulBreaks ?? []), hero.attackKey, hero.defendKey].filter(Boolean)) {
      collectMoveEffects(ABILITIES[key], effects);
    }
  }
  for (const item of Object.values(ITEMS)) collectMoveEffects(item, effects);
  for (const fx of effects) tasks.push(gameAssets.ensureEffect?.(fx));
  await Promise.all(tasks);
}

function ensureZoneAssets(zoneId) {
  if (!gameAssets) return Promise.resolve();
  const zone = ZONES[zoneId];
  if (!zone) return Promise.resolve();
  const firstRound = zone.rounds?.[0];
  const stageIds = [...new Set((zone.rounds ?? []).map((r) => resolveAssetStageId(r.stage)))];
  return Promise.all([
    ...stageIds.map((id) => gameAssets.ensureStage?.(id)),
    ...(firstRound ? [ensureRoundAssets(firstRound)] : []),
  ]);
}

function setZone(zoneId) {
  if (!selectZone(zoneId)) return false;
  updateZoneUI();
  ensureZoneAssets(zoneId).then(() => {
    if (battle && battle.mode === 'title') renderer?.draw(battle);
  });
  if (battle && battle.mode === 'title') {
    battle.reset();
    renderer?.draw(battle);
  }
  return true;
}

function closeOverworld() {
  overworldActive = false;
  if (overworld3dCanvas) overworld3dCanvas.hidden = true;
  if (overworldCanvas) overworldCanvas.hidden = true;
  if (overworldHud) {
    overworldHud.hidden = true;
    overworldHud.inert = true;
  }
}

function syncOverworldHud() {
  if (!overworldHud) return;
  for (const btn of document.querySelectorAll('#ow-areas button[data-area]')) {
    const unlocked = overworldState.unlockedAreas.includes(btn.dataset.area);
    btn.disabled = !unlocked;
    attribute(btn, 'aria-pressed', btn.dataset.area === overworldState.areaId);
  }
  const streakEl = byId('ow-streak');
  if (streakEl) {
    const bonus = overworldState.streak > 0 ? ` (+${overworldState.streak * 10}% G)` : '';
    put(streakEl, `Streak ${overworldState.streak}\u00d7${bonus}`);
    streakEl.classList.toggle('hot', overworldState.streak >= 3);
  }
  put(byId('ow-gold'), overworldState.gold.toLocaleString('en-US'));
  put(byId('ow-seals'), String(overworldState.seals));
  put(byId('ow-crests'), String(overworldState.crests));

  const partyEl = byId('ow-party');
  if (partyEl) {
    partyEl.replaceChildren();
    for (const spec of HEROES.slice(0, 4)) {
      const v = overworldState.vitals[spec.id] ?? { hp: spec.hp, maxHp: spec.hp, mp: spec.mp ?? 180, maxMp: spec.mp ?? 180, sb: 0 };
      const chip = document.createElement('div');
      chip.className = 'ow-hero-chip';
      const hpPct = Math.max(0, Math.min(1, v.hp / v.maxHp));
      const mpPct = Math.max(0, Math.min(1, v.mp / v.maxMp));
      chip.innerHTML =
        `<div class="ow-hero-head"><span>${spec.name}</span><span class="ow-hero-sb">${Math.round(hpPct * 100)}%</span></div>` +
        `<div class="ow-bar"><div class="ow-bar-hp" style="transform:scaleX(${hpPct.toFixed(3)})"></div></div>` +
        `<div class="ow-bar"><div class="ow-bar-mp" style="transform:scaleX(${mpPct.toFixed(3)})"></div></div>`;
      partyEl.append(chip);
    }
  }

  const noticeEl = byId('ow-notice');
  if (noticeEl) {
    noticeEl.hidden = !overworldState.lastNotice;
    put(noticeEl, overworldState.lastNotice || '');
  }

  const area = getArea(overworldState.areaId);
  const node = getNode(area.id, overworldState.selectedNodeId) ?? area.nodes[0];
  if (!node) return;
  const discovered = isNodeDiscovered(overworldState, area.id, node.id);
  const cleared = isNodeCleared(overworldState, node.id);
  const invasion = isNodeInvasion(overworldState, area.id, node.id);
  const meta = NODE_TYPE_META[node.type] ?? NODE_TYPE_META.skirmish;

  const badgeEl = byId('ow-node-badge');
  if (badgeEl) {
    put(badgeEl, discovered ? meta.label : 'Fogged');
    badgeEl.style.color = discovered ? meta.color : '#8c9ec2';
  }
  const statusEl = byId('ow-node-status');
  if (statusEl) {
    statusEl.classList.toggle('invasion', invasion);
    if (!discovered) put(statusEl, 'Locked');
    else if (invasion) put(statusEl, 'Invasion Alert!');
    else if (node.type === 'town') put(statusEl, 'Safe Haven');
    else if (node.type === 'camp') put(statusEl, cleared ? 'Waystone Active' : 'Waystone');
    else if (cleared) put(statusEl, 'Cleared');
    else put(statusEl, 'Frontier');
  }

  put(byId('ow-node-title'), discovered ? node.name : 'Uncharted Node');
  put(byId('ow-node-summary'), discovered ? node.summary : 'Clear an adjacent connected node to lift the fog of war.');

  const extraEl = byId('ow-node-extra');
  if (extraEl) {
    extraEl.replaceChildren();
    if (discovered) {
      if (node.type === 'town') {
        const locked = document.createElement('div');
        locked.className = 'ow-town-locked';
        locked.innerHTML = '<span class="ow-lock-dot" aria-hidden="true"></span><span>Shops open in a later chapter</span>';
        extraEl.append(locked);
      } else {
        if (node.storyText) {
          const story = document.createElement('div');
          story.textContent = node.storyText;
          extraEl.append(story);
        }
        if (node.enemies?.length) {
          const names = node.enemies.map((e) => ENEMY_TEMPLATES[e.template]?.name ?? e.template).join(', ');
          const foeLine = document.createElement('div');
          foeLine.textContent = `Foes: ${names}`;
          extraEl.append(foeLine);
        }
        const rewards = [];
        if (node.rewardGold) rewards.push(`${node.rewardGold} G`);
        if (node.rewardSeals) rewards.push(`${node.rewardSeals} Seal${node.rewardSeals > 1 ? 's' : ''}`);
        if (node.rewardCrests) rewards.push(`${node.rewardCrests} Crest`);
        if (invasion) rewards.push('+150 G & +1 Seal Invasion Bonus');
        if (rewards.length) {
          const rewLine = document.createElement('div');
          rewLine.textContent = `Rewards: ${rewards.join(' · ')}`;
          extraEl.append(rewLine);
        }
      }
    }
  }

  const cost = getNodeCost(overworldState, node);
  const affordable = canAffordNode(overworldState, node);
  put(byId('ow-node-cost'), discovered ? cost.label : '—');

  const ctaBtn = byId('ow-node-cta');
  if (ctaBtn) {
    if (!discovered) {
      ctaBtn.disabled = true;
      put(ctaBtn, 'Locked');
    } else if (node.type === 'town') {
      ctaBtn.disabled = false;
      put(ctaBtn, 'Rest at Town');
    } else if (node.type === 'camp') {
      ctaBtn.disabled = false;
      put(ctaBtn, 'Rest at Camp');
    } else if (node.type === 'shrine') {
      ctaBtn.disabled = cleared;
      put(ctaBtn, cleared ? 'Already Claimed' : 'Claim Blessing');
    } else if (cleared && !invasion && !node.repeatCost && node.type !== 'hunting') {
      ctaBtn.disabled = true;
      put(ctaBtn, 'Conquered');
    } else if (!affordable) {
      ctaBtn.disabled = true;
      put(ctaBtn, `Need ${cost.label}`);
    } else {
      ctaBtn.disabled = false;
      if (invasion) put(ctaBtn, 'Repel Invasion');
      else if (node.type === 'stronghold') put(ctaBtn, 'Challenge Boss');
      else put(ctaBtn, 'Enter Battle');
    }
  }
}

function openOverworld() {
  if (!renderer) return false;
  setPaused(false);
  battle.reset();
  activeOverworldNodeId = null;
  overworldActive = true;
  if (overlay) overlay.hidden = true;
  if (wideHud) {
    wideHud.hidden = true;
    wideHud.inert = true;
  }
  if (overworldCanvas) overworldCanvas.hidden = false;
  if (overworldHud) {
    overworldHud.hidden = false;
    overworldHud.inert = false;
  }
  syncOverworldHud();
  overworldRenderer?.draw(overworldState);
  overworldCanvas?.focus({ preventScroll: true });
  ensureZoneAssets(overworldState.areaId);
  return true;
}

async function startOverworldEncounter(node) {
  if (!renderer || !node || battleLaunchPending) return false;
  battleLaunchPending = true;
  try {
    gameAudio.unlock();
    gameAudio.play('select');
    displayedGold = 0;
    renderer.clearLoot();
    activeOverworldNodeId = node.id;
    lastOverworldResolution = null;
    const roundConfig = buildEncounterRound(node);
    await ensureRoundAssets(roundConfig);
    closeOverworld();
    const zone = ZONES[activeZoneId] ?? ZONES.forest;
    battle.startSingleEncounter(roundConfig, overworldState.vitals, progression, { zoneTitle: zone.title });
    setPaused(false);
    updateScreen();
    canvas.focus({ preventScroll: true });
    return true;
  } finally {
    battleLaunchPending = false;
  }
}

function returnToTitle() {
  setPaused(false);
  closeOverworld();
  activeOverworldNodeId = null;
  lastOverworldResolution = null;
  displayedGold = 0;
  renderer?.clearLoot();
  battle.reset();
  lastMode = null;
  updateZoneUI();
  updateScreen();
  renderer?.draw(battle);
}

function desiredMusicTrack() {
  if (overworldActive || battle.mode === 'title') return 'overworld';
  if (battle.mode === 'victory') return 'victory';
  if (battle.mode === 'defeat') return null;
  if (['battle', 'wave'].includes(battle.mode)) {
    const roundEnemies = battle.enemies?.length
      ? battle.enemies
      : (ROUNDS[Math.max(0, battle.round - 1)]?.enemies ?? []);
    return roundEnemies.some((unit) => unit.boss) ? 'boss' : 'battle';
  }
  return 'overworld';
}

function updateScreen() {
  const fighting = ['battle', 'wave'].includes(battle.mode);
  gameAudio.setRunning(fighting && !battle.paused);
  gameAudio.setPaused(fighting && battle.paused);
  gameAudio.setTrack(desiredMusicTrack());
  if (overworldActive && !fighting && battle.mode === 'title') {
    if (overlay) overlay.hidden = true;
    if (wideHud) {
      wideHud.hidden = true;
      wideHud.inert = true;
    }
    return;
  }
  if (lastMode !== battle.mode) {
    lastMode = battle.mode;
    if (wideHud) {
      wideHud.hidden = !fighting;
      wideHud.inert = !fighting;
      if (fighting) refreshLootTarget();
    }
    if (!fighting) openDrawerCat = null;
    canvas.tabIndex = fighting ? 0 : -1;
    overlay.hidden = fighting;
    byId('title-panel').hidden = battle.mode !== 'title';
    const isVictory = battle.mode === 'victory';
    const isDefeat = battle.mode === 'defeat';
    byId('result-panel').hidden = !isDefeat;
    const victoryLedger = byId('victory-ledger');
    if (victoryLedger) victoryLedger.hidden = !isVictory;
    if (isVictory || isDefeat) {
      if (isVictory && battle.victorySummary) {
        progression = applyVictoryProgression(progression, battle.victorySummary);
      }
      if (activeOverworldNodeId) {
        lastOverworldResolution = resolveOverworldBattle(
          overworldState,
          activeOverworldNodeId,
          isVictory,
          battle.getVitals(),
          battle.gold
        );
      }
      showResult(isVictory);
      const focusTarget = isVictory
        ? byId('vic-continue')
        : (activeOverworldNodeId ? byId('return-atlas') : byId('play-again'));
      focusTarget?.focus({ preventScroll: true });
    }
  }
  if (fighting) updateHud();
}

async function begin() {
  if (!renderer || battleLaunchPending) return false;
  battleLaunchPending = true;
  try {
    closeOverworld();
    activeOverworldNodeId = null;
    lastOverworldResolution = null;
    gameAudio.unlock();
    gameAudio.play('select');
    displayedGold = 0;
    renderer.clearLoot();
    await ensureRoundAssets(ROUNDS[0]);
    if (ROUNDS[1]) ensureRoundAssets(ROUNDS[1]);
    const zone = ZONES[activeZoneId] ?? ZONES.citadel;
    battle.startBattle(progression, { zoneTitle: zone.title });
    setPaused(false);
    updateScreen();
    canvas.focus({ preventScroll: true });
    return true;
  } finally {
    battleLaunchPending = false;
  }
}

let gearHeroId = 'alden';
const GEAR_SLOTS = [
  ['weapon', 'Weapon'],
  ['outfit', 'Outfit'],
  ['gloves', 'Gloves'],
  ['shoes', 'Shoes'],
  ['headgear', 'Headgear'],
  ['cape', 'Cape'],
  ['hair', 'Hair (Cosmetic)'],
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
      const items = DOLL_CATALOG[slot] ?? [];
      const row = document.createElement('div');
      row.className = 'gear-row';
      const label = document.createElement('span');
      label.className = 'gear-slot-label';
      label.id = 'gear-label-' + slot;
      label.textContent = labelText;

      const cycler = document.createElement('div');
      cycler.className = 'gear-cycler';
      cycler.dataset.slot = slot;
      cycler.setAttribute('role', 'group');
      cycler.setAttribute('aria-labelledby', label.id);

      const prevBtn = document.createElement('button');
      prevBtn.type = 'button';
      prevBtn.className = 'cycler-btn';
      prevBtn.setAttribute('aria-label', 'Previous ' + labelText);
      prevBtn.textContent = '\u2039';

      const valSpan = document.createElement('span');
      valSpan.className = 'cycler-val';

      const nextBtn = document.createElement('button');
      nextBtn.type = 'button';
      nextBtn.className = 'cycler-btn';
      nextBtn.setAttribute('aria-label', 'Next ' + labelText);
      nextBtn.textContent = '\u203a';

      const step = (delta) => {
        if (!items.length) return;
        const heroNow = battle.heroes.find((unit) => unit.id === gearHeroId) ?? battle.heroes[0];
        if (!heroNow) return;
        const curIdx = Math.max(0, items.findIndex((item) => item.id === heroNow.loadout[slot]));
        const nextItem = items[(curIdx + delta + items.length) % items.length];
        if (nextItem && battle.setHeroGear(gearHeroId, slot, nextItem.id)) {
          gameAudio.play('select');
          renderer?.draw(battle);
          updateHud();
          updateGearMenu();
        }
      };

      prevBtn.addEventListener('click', () => step(-1));
      nextBtn.addEventListener('click', () => step(1));
      cycler.addEventListener('keydown', (e) => {
        if (e.key === 'ArrowLeft') { e.preventDefault(); step(-1); }
        else if (e.key === 'ArrowRight') { e.preventDefault(); step(1); }
      });

      cycler.append(prevBtn, valSpan, nextBtn);
      row.append(label, cycler);
      slotsBox.append(row);
    }
  }
  for (const cycler of slotsBox.querySelectorAll('.gear-cycler')) {
    const slot = cycler.dataset.slot;
    const val = active.loadout[slot];
    const item = (DOLL_CATALOG[slot] ?? []).find((entry) => entry.id === val);
    const valEl = cycler.querySelector('.cycler-val');
    if (valEl) put(valEl, item ? item.label : (val ?? ''));
  }
}

function updateSettings() {
  const speedSlider = byId('pause-speed-slider');
  const speedVal = byId('pause-speed-val');
  const curSpeed = battle ? battle.speed : 1;
  if (speedSlider) {
    speedSlider.value = curSpeed.toFixed(1);
    speedSlider.style.setProperty('--pct', `${Math.round(((curSpeed - 0.5) / 1.0) * 100)}%`);
  }
  if (speedVal) put(speedVal, curSpeed.toFixed(1) + '\u00d7');
  const slowMoSeg = byId('pause-slowmo-seg');
  if (slowMoSeg && battle) {
    const enabled = Boolean(battle.tacticalSlowMoEnabled);
    for (const button of slowMoSeg.querySelectorAll('button[data-slowmo]')) {
      attribute(button, 'aria-pressed', (button.dataset.slowmo === 'true') === enabled);
    }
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
  saveBattleSettings({ battleSpeed: speed, tacticalSlowMo: battle.tacticalSlowMoEnabled });
  updateSettings();
  return speed;
}

function setTacticalSlowMo(value) {
  const enabled = battle.setTacticalSlowMoEnabled(value);
  saveBattleSettings({ battleSpeed: battle.speed, tacticalSlowMo: enabled });
  syncTacticalSlowMoState();
  updateSettings();
  if (['battle', 'wave'].includes(battle.mode)) updateHud();
  return enabled;
}

function toggleAuto() {
  const auto = battle.toggleAuto();
  gameAudio.play('select');
  updateScreen();
  return auto;
}

function isFullscreenActive() {
  return Boolean(document.fullscreenElement || document.webkitFullscreenElement);
}

function syncFullscreenUi() {
  const active = isFullscreenActive();
  for (const id of ['w-fullscreen', 'title-fullscreen']) {
    const btn = byId(id);
    if (!btn) continue;
    attribute(btn, 'aria-pressed', active);
    btn.textContent = active ? '\u26F6 Exit' : '\u26F6 Full';
  }
}

async function enterFullscreenLandscape() {
  const root = document.documentElement;
  try {
    if (!isFullscreenActive()) {
      const req = root.requestFullscreen || root.webkitRequestFullscreen;
      if (typeof req === 'function') {
        await Promise.resolve(req.call(root)).catch(() => {});
      }
    }
  } catch {}
  try {
    await Promise.resolve(screen.orientation?.lock?.('landscape')).catch(() => {});
  } catch {}
  syncFullscreenUi();
}

async function toggleFullscreenLandscape() {
  if (isFullscreenActive()) {
    try {
      const exit = document.exitFullscreen || document.webkitExitFullscreen;
      if (typeof exit === 'function') {
        await Promise.resolve(exit.call(document)).catch(() => {});
      }
    } catch {}
    syncFullscreenUi();
    return;
  }
  await enterFullscreenLandscape();
}

function isCoarsePointerDevice() {
  return Boolean(window.matchMedia?.('(pointer: coarse)')?.matches);
}

enterAtlasBtn?.addEventListener('click', () => {
  if (isCoarsePointerDevice()) enterFullscreenLandscape();
  if (!renderer) {
    load();
    return;
  }
  gameAudio.unlock();
  gameAudio.play('select');
  openOverworld();
});
openCampTitleBtn?.addEventListener('click', () => openCampFrom('title'));
byId('ow-camp-btn')?.addEventListener('click', () => openCampFrom('atlas'));
byId('pause-camp-btn')?.addEventListener('click', () => openCampFrom('pause'));
start.addEventListener('click', () => {
  if (isCoarsePointerDevice()) enterFullscreenLandscape();
  return renderer ? begin() : load();
});
byId('return-atlas')?.addEventListener('click', () => {
  gameAudio.play('select');
  openOverworld();
});
byId('play-again').addEventListener('click', begin);
byId('change-zone')?.addEventListener('click', () => { gameAudio.play('select'); returnToTitle(); });
byId('vic-again')?.addEventListener('click', begin);
byId('vic-zone')?.addEventListener('click', () => { gameAudio.play('select'); returnToTitle(); });
byId('vic-continue')?.addEventListener('click', () => {
  gameAudio.play('select');
  openOverworld();
});
byId('victory-ledger')?.querySelector('.ledger-body')?.addEventListener('click', (event) => {
  if (event.target.closest('.item-row')) return;
  victorySettleFn?.();
});
byId('restart').addEventListener('click', () => activeOverworldNodeId ? openOverworld() : begin());
byId('return-title')?.addEventListener('click', () => { gameAudio.play('select'); returnToTitle(); });

overworldCanvas?.addEventListener('click', (event) => {
  if (!overworldActive || !overworldRenderer) return;
  const nodeId = overworldRenderer.pickNode(event.clientX, event.clientY, overworldState);
  if (!nodeId) return;
  if (isNodeDiscovered(overworldState, overworldState.areaId, nodeId)) {
    travelToNode(overworldState, nodeId);
    gameAudio.play('select');
  } else {
    overworldState.lastNotice = 'Clear an adjacent connected node to lift the fog.';
  }
  syncOverworldHud();
});

byId('ow-areas')?.addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-area]');
  if (!btn || btn.disabled) return;
  if (switchArea(overworldState, btn.dataset.area)) {
    gameAudio.play('select');
    syncOverworldHud();
    ensureZoneAssets(btn.dataset.area);
  }
});

byId('ow-town-btn')?.addEventListener('click', () => {
  fastTravelToTown(overworldState);
  gameAudio.play('select');
  syncOverworldHud();
});

byId('ow-reset-btn')?.addEventListener('click', () => {
  overworldState = resetOverworldState();
  overworldState.lastNotice = 'Campaign progress reset.';
  gameAudio.play('select');
  syncOverworldHud();
});

byId('ow-title-btn')?.addEventListener('click', () => {
  gameAudio.play('select');
  returnToTitle();
});

byId('ow-node-cta')?.addEventListener('click', () => {
  const area = getArea(overworldState.areaId);
  const node = getNode(area.id, overworldState.selectedNodeId);
  if (!node || !isNodeDiscovered(overworldState, area.id, node.id)) return;
  if (node.type === 'town' || node.type === 'camp') {
    travelToNode(overworldState, node.id);
    gameAudio.play('select');
    syncOverworldHud();
    return;
  }
  if (node.type === 'shrine') {
    activateShrine(overworldState, node.id);
    gameAudio.play('select');
    syncOverworldHud();
    return;
  }
  if (!canAffordNode(overworldState, node)) return;
  if (spendNodeEntry(overworldState, node.id)) {
    startOverworldEncounter(node);
  }
});
byId('zone-picker')?.addEventListener('click', (event) => {
  const btn = event.target.closest('button[data-zone]');
  if (!btn) return;
  if (setZone(btn.dataset.zone)) gameAudio.play('select');
});
byId('resume').addEventListener('click', () => setPaused(false));
const pauseSpeedSlider = byId('pause-speed-slider');
if (pauseSpeedSlider) {
  pauseSpeedSlider.addEventListener('input', () => {
    setSpeed(Number(pauseSpeedSlider.value));
  });
  pauseSpeedSlider.addEventListener('change', () => {
    gameAudio.play('select');
  });
}
byId('pause-slowmo-seg')?.addEventListener('click', (event) => {
  const button = event.target.closest('button[data-slowmo]');
  if (!button) return;
  setTacticalSlowMo(button.dataset.slowmo === 'true');
  gameAudio.play('select');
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
byId('w-fullscreen')?.addEventListener('click', () => toggleFullscreenLandscape());
byId('title-fullscreen')?.addEventListener('click', () => toggleFullscreenLandscape());
byId('rotate-fs-btn')?.addEventListener('click', () => enterFullscreenLandscape());
document.addEventListener('fullscreenchange', syncFullscreenUi);
document.addEventListener('webkitfullscreenchange', syncFullscreenUi);
function triggerActionBtn(btn) {
  if (!btn || !battle.interactive || battle.auto || !battle.activeHero) return;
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
function triggerActionSlot(index) {
  const slot = String(index + 1);
  const btn = wideCatBtns.find((b) => b.dataset.slot === slot) ?? wideCatBtns[index];
  triggerActionBtn(btn);
}
wideCatBtns.forEach((btn) => {
  btn.addEventListener('click', () => triggerActionBtn(btn));
});
pauseMenu.addEventListener('cancel', (event) => {
  event.preventDefault();
  setPaused(false);
});
canvas.addEventListener('pointermove', (event) => {
  if (!battle?.interactive) {
    lastHoverEnemyId = null;
    return;
  }
  const picked = renderer?.pick(event.clientX, event.clientY);
  const isEnemy = Boolean(picked && battle.enemies.some((unit) => unit.id === picked && unit.hp > 0));
  const hoverId = isEnemy ? picked : null;
  if (hoverId !== lastHoverEnemyId) {
    lastHoverEnemyId = hoverId;
    if (hoverId && battle.targetId !== hoverId) battle.target(hoverId);
  }
});
canvas.addEventListener('pointerleave', () => { lastHoverEnemyId = null; });
let parryHandledDown = false;
canvas.addEventListener('pointerdown', (event) => {
  if (event.pointerType === 'mouse' && event.button !== 0) return;
  parryHandledDown = false;
  if (!battle || battle.mode !== 'battle' || battle.paused) return;
  if (openDrawerCat === 'items' || openDrawerCat === 'skills') return;
  const picked = renderer?.pick(event.clientX, event.clientY);
  if (picked && battle.heroes.some((unit) => unit.id === picked && unit.hp > 0)) {
    battle.parry(picked);
    parryHandledDown = true;
  }
});
canvas.addEventListener('pointerup', (event) => {
  if (event.button !== 0) return;
  if (parryHandledDown) {
    parryHandledDown = false;
    return;
  }
  const hadDrawer = Boolean(openDrawerCat);
  if (openDrawerCat) {
    openDrawerCat = null;
    updateHud();
  }
  const picked = renderer?.pick(event.clientX, event.clientY);
  if (picked) {
    const pickedHero = battle.heroes.find((unit) => unit.id === picked);
    if (pickedHero && !hadDrawer && battle.interactive && !battle.auto &&
        pickedHero.id !== battle.activeId && !pickedHero.cast && pickedHero.atb >= 1 && pickedHero.hp > 0) {
      if (battle.selectHero(picked)) {
        if (wideDrawerList) wideDrawerList.dataset.sig = '';
        gameAudio.play('select');
        updateHud();
        return;
      }
    }
    if (battle.target(picked)) gameAudio.play('select');
  }
});

window.addEventListener('keydown', (event) => {
  if (campMenu?.isOpen()) return;
  if (event.altKey || event.ctrlKey || event.metaKey || event.repeat) return;
  const key = event.key.toLowerCase();
  if (overworldActive && !['battle', 'wave'].includes(battle?.mode) && (key === 'c' || key === 'm')) {
    event.preventDefault();
    openCampFrom('atlas');
    return;
  }
  if (pauseMenu.open) {
    if (key === ' ' && !(event.target instanceof HTMLButtonElement) && event.target.tagName !== 'SUMMARY' && event.target.tagName !== 'SELECT') {
      event.preventDefault();
      setPaused(false);
    }
    return;
  }
  if (battle?.mode === 'victory') {
    if (key === ' ') {
      event.preventDefault();
      victorySettleFn?.();
    } else if (key === 'r') {
      event.preventDefault();
      begin();
    } else if (key === 'enter') {
      event.preventDefault();
      byId('vic-continue')?.click();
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
  } else if (key === 'f') {
    event.preventDefault();
    toggleFullscreenLandscape();
  } else if (key === 'a') {
    event.preventDefault();
    toggleAuto();
  } else if (key === 's' || key === 'tab') {
    const hasOtherReady = battle.interactive && !battle.auto && battle.heroes.some((unit) =>
      unit.id !== battle.activeId && unit.hp > 0 && unit.atb >= 1 && !unit.cast);
    if (key === 'tab' && !hasOtherReady) return;
    event.preventDefault();
    cycleReadyHero(1);
  } else if (/^[1-5]$/.test(key)) {
    event.preventDefault();
    triggerActionSlot(Number(key) - 1);
  } else if (key === 'q' || key === 'w' || key === 'e' || key === 'r') {
    const idx = 'qwer'.indexOf(key);
    const targetHero = battle.heroes[idx];
    if (targetHero && battle.mode === 'battle' && !battle.paused) {
      event.preventDefault();
      battle.parry(targetHero.id);
    }
  }
});

function frame(time) {
  const dt = previousFrame === undefined ? 0 : Math.min((time - previousFrame) / 1000, .05);
  previousFrame = time;
  renderer?.webglVfx?.warmupTick?.(2);
  if (overworldActive && !['battle', 'wave'].includes(battle.mode)) {
    overworldRenderer?.draw(overworldState, time / 1000);
  } else {
    if (battle.round && battle.round !== lastPreloadedRound) {
      lastPreloadedRound = battle.round;
      if (ROUNDS[battle.round - 1]) ensureRoundAssets(ROUNDS[battle.round - 1]);
      if (ROUNDS[battle.round]) ensureRoundAssets(ROUNDS[battle.round]);
    }
    syncTacticalSlowMoState();
    battle.tick(dt);
    renderer.draw(battle);
    gameAudio.tick();
    updateScreen();
  }
  requestAnimationFrame(frame);
}

async function load() {
  start.disabled = true;
  if (enterAtlasBtn) enterAtlasBtn.disabled = true;
  put(start, 'Loading battle');
  let loading = true;
  try {
    const saved = await loadSavedStudio();
    const draft = sandbox ? readStudioDraft(GAME_DRAFT_KEY) : null;
    applyGameData(draft ?? saved?.gameData ?? {});
    battle = new Battle({ emit(event) {
      if (event.type === 'sound') gameAudio.play(event.name, event);
      else {
        if (event.type === 'steal' && event.gold) {
          displayedGold += event.gold;
          if (wideGoldTxt) put(wideGoldTxt, displayedGold.toLocaleString('en-US') + ' G');
          if (wideLootPill) {
            wideLootPill.classList.add('pop');
            clearTimeout(lootPopTimeout);
            lootPopTimeout = setTimeout(() => wideLootPill.classList.remove('pop'), 110);
          }
        }
        renderer?.handle(event, battle.now, battle);
      }
    } });
    const initialBattleSettings = loadBattleSettings();
    battle.setSpeed(initialBattleSettings.battleSpeed);
    battle.setTacticalSlowMoEnabled(initialBattleSettings.tacticalSlowMo);
    const mobEdits = (sandbox ? readStudioDraft(MOB_DRAFT_KEY) : null) ?? saved?.mobManifest ?? null;
    const assets = await loadAssets((progress) => {
      if (loading) put(loadStatus, 'Loading artwork ' + Math.round(progress * 100) + '%');
    }, mobEdits, { fastBoot: true });
    gameAssets = assets;
    overworldRenderer?.setAtlasImages(assets.atlas);
    const initialStageId = resolveAssetStageId(ROUNDS[0]?.stage ?? activeZoneId);
    if (initialStageId !== 'woodlands') await assets.ensureStage?.(initialStageId);
    renderer = new Renderer(canvas, assets, { bgCanvas, shadowCanvas, vfxBackCanvas, heroCanvas, vfxFrontCanvas, frameCanvas, fgCanvas, webglBackCanvas, webglFrontCanvas, webglMobsCanvas, webglHeroesCanvas, webglStageFxCanvas });
    renderer.setLootCallbacks({
      onSound: (name) => gameAudio.play(name),
      onGoldCollect: (val) => {
        displayedGold += val;
        if (wideGoldTxt) put(wideGoldTxt, displayedGold.toLocaleString('en-US') + ' G');
        if (wideLootPill) {
          wideLootPill.classList.add('pop');
          clearTimeout(lootPopTimeout);
          lootPopTimeout = setTimeout(() => wideLootPill.classList.remove('pop'), 110);
        }
      },
    });
    battle.effectDuration = (action) => renderer?.effectDuration(action) ?? 0;
    campMenu = createCampMenu({
      assets,
      gameAudio,
      studioSandbox: sandbox,
      getBattle: () => battle,
      getRenderer: () => renderer,
      getOverworldState: () => overworldState,
      setSpeed,
      setTacticalSlowMo,
      openOverworld,
    });
    updateZoneUI();
    applyLayout();
    updateScreen();
    put(loadStatus, '');
    put(start, 'QUICK BATTLE');
    start.disabled = false;
    if (enterAtlasBtn) enterAtlasBtn.disabled = false;
    if (openCampTitleBtn) openCampTitleBtn.disabled = false;
    window.__GAME__ = Object.freeze({
      get state() { return battle.snapshot(); },
      get overworld() { return structuredClone(overworldState); },
      get audio() {
        return {
          desired: gameAudio.desiredTrack,
          active: gameAudio.activeTrack,
          muted: gameAudio.muted,
          music: gameAudio.music,
          paused: gameAudio.paused,
        };
      },
      openOverworld,
      setOverworld3D(on) {
        const res = overworldRenderer?.set3DEnabled(on) ?? false;
        if (overworldActive) overworldRenderer?.draw(overworldState);
        return res;
      },
      setOverworldFog(on) {
        const res = overworldRenderer?.setFogVisible(on) ?? false;
        if (overworldActive) overworldRenderer?.draw(overworldState);
        return res;
      },
      setOverworldLayers(flags) {
        overworldRenderer?.setLayerVisibility(flags);
        if (overworldActive) overworldRenderer?.draw(overworldState);
        return overworldRenderer?.glScene?.layerVisibility
          ? { ...overworldRenderer.glScene.layerVisibility }
          : null;
      },
      openCamp: (view) => campMenu?.open({ view }),
      closeCamp: () => campMenu?.close(),
      get campState() { return campMenu?.getState() ?? null; },
      startBattle: begin,
      parry: (id) => battle.parry(id),
      setZone,
      setSpeed,
      setTacticalSlowMo,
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
      triggerRound(round, { restart = false } = {}) {
        if (!Number.isInteger(round) || !ROUNDS[round - 1]) return false;
        if (restart) {
          displayedGold = 0;
          renderer?.clearLoot();
          const zone = ZONES[activeZoneId] ?? ZONES.citadel;
          battle.reset(progression, { zoneTitle: zone.title });
        }
        if (navigator.userActivation?.isActive) gameAudio.unlock();
        if (ROUNDS[round - 1]) ensureRoundAssets(ROUNDS[round - 1]);
        const entered = battle.triggerRound(round);
        if (entered) {
          setPaused(false);
          renderer.draw(battle);
        }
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
        chipPoise(index = 0, amount = 28) {
          const enemy = battle.enemies[index];
          return enemy ? battle.chipPoise(enemy, amount, 'sandbox') : false;
        },
        debugBossCast(key = 'Inferno Breath', remaining = null) {
          const boss = battle.enemies.find((e) => e.boss && e.hp > 0) ?? battle.enemies[0];
          const hero = battle.heroes.find((h) => h.hp > 0);
          if (!boss || !hero) return false;
          const dur = ENEMY_MOVES[key]?.cast ?? 3.2;
          const rem = remaining !== null ? remaining : (key === 'Inferno Breath' ? 2.1 : Math.min(dur, 0.25));
          boss.cast = { key, targetId: hero.id, duration: dur, remaining: rem, inferno: key === (boss.ultimate ?? 'Inferno Breath') };
          updateHud();
          return true;
        },
      } : {}),
    });
    const unlockGameAudio = () => {
      gameAudio.unlock();
      document.removeEventListener('pointerdown', unlockGameAudio);
      document.removeEventListener('keydown', unlockGameAudio);
    };
    document.addEventListener('pointerdown', unlockGameAudio);
    document.addEventListener('keydown', unlockGameAudio);
    if (sandbox && parent !== window) parent.postMessage({ type: 'chronicle-ready' }, location.origin);
    const schedulePreload = window.requestIdleCallback ?? ((cb) => setTimeout(cb, 250));
    schedulePreload(() => { gameAssets?.ensureAll?.({ concurrency: 4 }); });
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
