import { ABILITIES, GAME_TIME_SCALE, ROUNDS } from './data.js';
import { Hd2dStage, wavePulse } from './hd2d.js';
import { drawAnimatedPopup, drawPixelText } from './pixelfont.js';
import { renderMobPixelFx } from './mob-pixelfx.js';
import { HERO_CLIP_DURATIONS, renderHeroPixelFx } from './hero-pixelfx.js';

const AOE_MOOD = {
  'eclipse-cataclysm': { tint: [0.46, 0.14, 0.44], dimBoost: 0.42, side: 'enemy' },
  'phoenix-sweep': { tint: [0.95, 0.42, 0.14], dimBoost: 0.18, side: 'enemy' },
  'thunder-tempest': { tint: [0.24, 0.44, 0.84], dimBoost: 0.34, side: 'enemy' },
  'glacial-hailstorm': { tint: [0.18, 0.58, 0.94], dimBoost: 0.24, side: 'enemy' },
  'razor-gale': { tint: [0.18, 0.78, 0.58], dimBoost: 0.16, side: 'enemy' },
  'titan-avalanche': { tint: [0.76, 0.54, 0.26], dimBoost: 0.22, side: 'enemy' },
  'seraph-radiance': { tint: [1.0, 0.88, 0.46], dimBoost: 0.14, side: 'enemy' },
  'blossom-canopy': { tint: [0.98, 0.62, 0.78], dimBoost: 0.08, side: 'ally' },
  'moonlit-rain': { tint: [0.28, 0.82, 0.86], dimBoost: 0.14, side: 'ally' },
};
const AOE_SPELLS = new Set(Object.keys(AOE_MOOD));
const AOE_ANCHORS = { enemy: [120, 206], ally: [338, 206] };
const ACCELERATION = {
  'sword-slash': 1, 'double-slash': 1, 'frost-nova': 2.65, thunderclap: 1.55,
  heal: 1.55, 'heal-aoe': 2.1, meteor: 3.25, 'flame-pillar': 3.55,
  // Offset the half-speed battle clock for these sheets.
  'ember-snap': 2, 'spark-jolt': 2, 'frost-shard': 2, 'gale-slice': 2, 'stone-jab': 2,
  'glimmer-ray': 2, 'shadow-needle': 2, 'mend-dew': 2, 'spring-mist': 2,
  'spear-pierce': 2, 'staff-hit': 2, 'blunt-strike': 2, 'knife-slice': 2, 'guard-block': 2,
  'blaze-burst': 2, 'volt-surge': 2, 'glacier-spike': 2, 'tempest-cyclone': 2, 'quake-pillar': 2,
  'radiant-lance': 2, 'umbral-rend': 2, 'verdant-grace': 2, 'tidal-surge': 2,
  'earthsplitter': 2,
  'hit-fire-1': 2, 'hit-fire-2': 2, 'hit-fire-3': 2,
  'hit-lightning-1': 2, 'hit-lightning-2': 2, 'hit-lightning-3': 2,
  'hit-frost-1': 2, 'hit-frost-2': 2, 'hit-frost-3': 2,
  'hit-wind-1': 2, 'hit-wind-2': 2, 'hit-wind-3': 2,
  'hit-earth-1': 2, 'hit-earth-2': 2, 'hit-earth-3': 2,
  'hit-dark-1': 2, 'hit-dark-2': 2, 'hit-dark-3': 2,
  'hit-light-1': 2, 'hit-light-2': 2, 'hit-light-3': 2,
  'hit-blossom-1': 2, 'hit-blossom-2': 2, 'hit-blossom-3': 2,
  'hit-moonlit-1': 2, 'hit-moonlit-2': 2, 'hit-moonlit-3': 2,
};
for (const name of AOE_SPELLS) {
  ACCELERATION[name] = 2;
  ACCELERATION[name + '-back'] = 2;
  ACCELERATION[name + '-front'] = 2;
}
const FX_BLOOM = {
  'sword-slash':   { rgb: [1.0, 0.86, 0.56], bloom: 0.54, floor: 0.26, radius: 0.16, peak: 0.25, flare: 0.28, yOff: -16 },
  'double-slash':  { rgb: [1.0, 0.80, 0.44], bloom: 0.64, floor: 0.34, radius: 0.19, peak: 0.32, flare: 0.40, yOff: -16 },
  'frost-nova':    { rgb: [0.42, 0.86, 1.0], bloom: 0.78, floor: 0.48, radius: 0.26, peak: 0.28, flare: 0.46, yOff: -14 },
  thunderclap:     { rgb: [0.46, 0.80, 1.0], bloom: 0.84, floor: 0.52, radius: 0.26, peak: 0.22, flare: 0.56, yOff: -18 },
  heal:            { rgb: [0.44, 0.96, 0.68], bloom: 0.70, floor: 0.38, radius: 0.20, peak: 0.38, flare: 0.28, yOff: -20 },
  'heal-aoe':      { rgb: [0.48, 0.98, 0.72], bloom: 0.76, floor: 0.46, radius: 0.30, peak: 0.36, flare: 0.34, yOff: -12 },
  meteor:          { rgb: [1.0, 0.44, 0.14], bloom: 0.90, floor: 0.60, radius: 0.34, peak: 0.36, flare: 0.68, yOff: -18 },
  'flame-pillar':  { rgb: [1.0, 0.52, 0.16], bloom: 0.82, floor: 0.54, radius: 0.25, peak: 0.30, flare: 0.52, yOff: -24 },
  'ember-snap':    { rgb: [1.0, 0.46, 0.15], bloom: 0.76, floor: 0.42, radius: 0.20, peak: 0.20, flare: 0.40, yOff: -22 },
  'spark-jolt':    { rgb: [0.35, 0.71, 1.0], bloom: 0.78, floor: 0.44, radius: 0.20, peak: 0.15, flare: 0.46, yOff: -22 },
  'frost-shard':   { rgb: [0.43, 0.88, 1.0], bloom: 0.74, floor: 0.40, radius: 0.20, peak: 0.23, flare: 0.38, yOff: -22 },
  'gale-slice':    { rgb: [0.33, 0.92, 0.66], bloom: 0.72, floor: 0.36, radius: 0.20, peak: 0.28, flare: 0.36, yOff: -22 },
  'stone-jab':     { rgb: [0.95, 0.66, 0.31], bloom: 0.68, floor: 0.40, radius: 0.22, peak: 0.22, flare: 0.32, yOff: -16 },
  'glimmer-ray':   { rgb: [1.0, 0.87, 0.37], bloom: 0.82, floor: 0.48, radius: 0.22, peak: 0.20, flare: 0.50, yOff: -18 },
  'shadow-needle': { rgb: [0.70, 0.42, 1.0], bloom: 0.76, floor: 0.42, radius: 0.20, peak: 0.22, flare: 0.42, yOff: -22 },
  'mend-dew':      { rgb: [0.35, 0.93, 0.55], bloom: 0.72, floor: 0.38, radius: 0.20, peak: 0.38, flare: 0.28, yOff: -22 },
  'spring-mist':   { rgb: [0.28, 0.79, 1.0], bloom: 0.74, floor: 0.40, radius: 0.21, peak: 0.34, flare: 0.28, yOff: -20 },
  'spear-pierce':  { rgb: [0.68, 0.88, 1.0], bloom: 0.68, floor: 0.32, radius: 0.20, peak: 0.14, flare: 0.42, yOff: -24 },
  'staff-hit':     { rgb: [0.76, 0.54, 1.0], bloom: 0.60, floor: 0.28, radius: 0.17, peak: 0.12, flare: 0.30, yOff: -24 },
  'blunt-strike':  { rgb: [1.0, 0.78, 0.48], bloom: 0.66, floor: 0.38, radius: 0.21, peak: 0.12, flare: 0.38, yOff: -24 },
  'knife-slice':     { rgb: [0.74, 0.94, 1.0], bloom: 0.64, floor: 0.30, radius: 0.18, peak: 0.22, flare: 0.38, yOff: -24 },
  'guard-block':     { rgb: [1.0, 0.86, 0.44], bloom: 0.76, floor: 0.36, radius: 0.19, peak: 0.08, flare: 0.48, yOff: -22 },
  'blaze-burst':     { rgb: [1.0, 0.44, 0.12], bloom: 0.86, floor: 0.54, radius: 0.28, peak: 0.20, flare: 0.52, yOff: -28 },
  'volt-surge':      { rgb: [0.36, 0.74, 1.0], bloom: 0.88, floor: 0.56, radius: 0.28, peak: 0.16, flare: 0.58, yOff: -24 },
  'glacier-spike':   { rgb: [0.42, 0.88, 1.0], bloom: 0.84, floor: 0.50, radius: 0.27, peak: 0.34, flare: 0.50, yOff: -28 },
  'tempest-cyclone': { rgb: [0.30, 0.94, 0.66], bloom: 0.80, floor: 0.48, radius: 0.27, peak: 0.28, flare: 0.46, yOff: -30 },
  'quake-pillar':    { rgb: [0.96, 0.66, 0.28], bloom: 0.78, floor: 0.52, radius: 0.29, peak: 0.18, flare: 0.42, yOff: -18 },
  'radiant-lance':   { rgb: [1.0, 0.88, 0.36], bloom: 0.90, floor: 0.58, radius: 0.29, peak: 0.20, flare: 0.60, yOff: -26 },
  'umbral-rend':     { rgb: [0.68, 0.38, 1.0], bloom: 0.84, floor: 0.50, radius: 0.27, peak: 0.32, flare: 0.50, yOff: -28 },
  'verdant-grace':   { rgb: [0.36, 0.95, 0.56], bloom: 0.82, floor: 0.48, radius: 0.27, peak: 0.42, flare: 0.38, yOff: -28 },
  'tidal-surge':     { rgb: [0.24, 0.82, 1.0], bloom: 0.84, floor: 0.50, radius: 0.28, peak: 0.38, flare: 0.38, yOff: -26 },
  // 9 Wide-Area Multi-Wave AoE Spells
  'phoenix-sweep':     { rgb: [1.0, 0.48, 0.14], bloom: 0.92, floor: 0.62, radius: 0.36, peak: 0.55, flare: 0.62, yOff: -34 },
  'thunder-tempest':   { rgb: [0.38, 0.74, 1.0], bloom: 0.92, floor: 0.60, radius: 0.36, peak: 0.68, flare: 0.64, yOff: -38 },
  'glacial-hailstorm': { rgb: [0.32, 0.84, 1.0], bloom: 0.88, floor: 0.56, radius: 0.35, peak: 0.70, flare: 0.54, yOff: -34 },
  'razor-gale':        { rgb: [0.28, 0.94, 0.66], bloom: 0.86, floor: 0.52, radius: 0.34, peak: 0.62, flare: 0.54, yOff: -30 },
  'titan-avalanche':   { rgb: [0.92, 0.68, 0.32], bloom: 0.84, floor: 0.56, radius: 0.35, peak: 0.74, flare: 0.48, yOff: -24 },
  'eclipse-cataclysm': { rgb: [0.88, 0.32, 0.92], bloom: 0.94, floor: 0.62, radius: 0.36, peak: 0.66, flare: 0.62, yOff: -38 },
  'seraph-radiance':   { rgb: [1.0, 0.88, 0.38], bloom: 0.94, floor: 0.62, radius: 0.36, peak: 0.58, flare: 0.66, yOff: -36 },
  'blossom-canopy':    { rgb: [0.98, 0.54, 0.78], bloom: 0.84, floor: 0.50, radius: 0.34, peak: 0.58, flare: 0.42, yOff: -32 },
  'moonlit-rain':      { rgb: [0.36, 0.92, 0.86], bloom: 0.86, floor: 0.52, radius: 0.34, peak: 0.55, flare: 0.44, yOff: -32 },
  'earthsplitter':     { rgb: [0.18, 0.94, 0.84], bloom: 0.96, floor: 0.66, radius: 0.42, peak: 0.72, flare: 0.74, yOff: -32 },
  // 27 Randomized On-Hit & On-Heal Bursts
  'hit-fire-1':      { rgb: [1.0, 0.48, 0.14], bloom: 0.82, floor: 0.34, radius: 0.18, peak: 0.18, flare: 0.42, yOff: 0 },
  'hit-fire-2':      { rgb: [1.0, 0.48, 0.14], bloom: 0.82, floor: 0.34, radius: 0.18, peak: 0.18, flare: 0.42, yOff: 0 },
  'hit-fire-3':      { rgb: [1.0, 0.48, 0.14], bloom: 0.82, floor: 0.34, radius: 0.18, peak: 0.22, flare: 0.38, yOff: 0 },
  'hit-lightning-1': { rgb: [0.36, 0.76, 1.0], bloom: 0.86, floor: 0.36, radius: 0.19, peak: 0.18, flare: 0.48, yOff: 0 },
  'hit-lightning-2': { rgb: [0.36, 0.76, 1.0], bloom: 0.86, floor: 0.36, radius: 0.19, peak: 0.18, flare: 0.46, yOff: 0 },
  'hit-lightning-3': { rgb: [0.36, 0.76, 1.0], bloom: 0.86, floor: 0.36, radius: 0.19, peak: 0.18, flare: 0.48, yOff: 0 },
  'hit-frost-1':     { rgb: [0.34, 0.86, 1.0], bloom: 0.82, floor: 0.34, radius: 0.18, peak: 0.20, flare: 0.40, yOff: 0 },
  'hit-frost-2':     { rgb: [0.34, 0.86, 1.0], bloom: 0.82, floor: 0.34, radius: 0.18, peak: 0.20, flare: 0.42, yOff: 0 },
  'hit-frost-3':     { rgb: [0.34, 0.86, 1.0], bloom: 0.82, floor: 0.34, radius: 0.18, peak: 0.20, flare: 0.42, yOff: 0 },
  'hit-wind-1':      { rgb: [0.28, 0.94, 0.66], bloom: 0.80, floor: 0.32, radius: 0.18, peak: 0.18, flare: 0.42, yOff: 0 },
  'hit-wind-2':      { rgb: [0.28, 0.94, 0.66], bloom: 0.80, floor: 0.32, radius: 0.18, peak: 0.22, flare: 0.38, yOff: 0 },
  'hit-wind-3':      { rgb: [0.28, 0.94, 0.66], bloom: 0.80, floor: 0.32, radius: 0.18, peak: 0.18, flare: 0.42, yOff: 0 },
  'hit-earth-1':     { rgb: [0.92, 0.70, 0.34], bloom: 0.76, floor: 0.34, radius: 0.18, peak: 0.18, flare: 0.34, yOff: 0 },
  'hit-earth-2':     { rgb: [0.92, 0.70, 0.34], bloom: 0.80, floor: 0.36, radius: 0.19, peak: 0.18, flare: 0.38, yOff: 0 },
  'hit-earth-3':     { rgb: [0.92, 0.70, 0.34], bloom: 0.76, floor: 0.34, radius: 0.18, peak: 0.18, flare: 0.34, yOff: 0 },
  'hit-dark-1':      { rgb: [0.88, 0.30, 0.92], bloom: 0.86, floor: 0.36, radius: 0.19, peak: 0.20, flare: 0.44, yOff: 0 },
  'hit-dark-2':      { rgb: [0.88, 0.30, 0.92], bloom: 0.86, floor: 0.36, radius: 0.19, peak: 0.20, flare: 0.44, yOff: 0 },
  'hit-dark-3':      { rgb: [0.88, 0.30, 0.92], bloom: 0.86, floor: 0.36, radius: 0.19, peak: 0.22, flare: 0.40, yOff: 0 },
  'hit-light-1':     { rgb: [1.0, 0.88, 0.36], bloom: 0.88, floor: 0.38, radius: 0.20, peak: 0.18, flare: 0.50, yOff: 0 },
  'hit-light-2':     { rgb: [1.0, 0.88, 0.36], bloom: 0.86, floor: 0.36, radius: 0.19, peak: 0.20, flare: 0.46, yOff: 0 },
  'hit-light-3':     { rgb: [1.0, 0.88, 0.36], bloom: 0.86, floor: 0.36, radius: 0.19, peak: 0.20, flare: 0.46, yOff: 0 },
  'hit-blossom-1':   { rgb: [0.98, 0.54, 0.78], bloom: 0.76, floor: 0.32, radius: 0.18, peak: 0.28, flare: 0.30, yOff: 0 },
  'hit-blossom-2':   { rgb: [0.98, 0.54, 0.78], bloom: 0.76, floor: 0.32, radius: 0.18, peak: 0.32, flare: 0.28, yOff: 0 },
  'hit-blossom-3':   { rgb: [0.98, 0.54, 0.78], bloom: 0.76, floor: 0.32, radius: 0.18, peak: 0.30, flare: 0.28, yOff: 0 },
  'hit-moonlit-1':   { rgb: [0.36, 0.92, 0.86], bloom: 0.78, floor: 0.34, radius: 0.18, peak: 0.26, flare: 0.32, yOff: 0 },
  'hit-moonlit-2':   { rgb: [0.36, 0.92, 0.86], bloom: 0.80, floor: 0.34, radius: 0.18, peak: 0.30, flare: 0.34, yOff: 0 },
  'hit-moonlit-3':   { rgb: [0.36, 0.92, 0.86], bloom: 0.78, floor: 0.34, radius: 0.18, peak: 0.32, flare: 0.30, yOff: 0 },
};
const DEFAULT_BLOOM = { rgb: [1.0, 0.92, 0.72], bloom: 0.68, floor: 0.35, radius: 0.2, peak: 0.28, flare: 0.32, yOff: -18 };
const hexToRgb = (hex) => {
  const s = String(hex ?? '#ff8833').replace('#', '');
  const v = parseInt(s.length === 3 ? s.replace(/(.)/g, '$1$1') : s.slice(0, 6), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};
const PALETTE = {
  hp: ['#36b2f8', '#a6eaff'], atb: ['#f29b34', '#ffd876'],
  cast: ['#a674fa', '#e6d2ff'], ready: ['#e6efff', '#fff'],
  enemy: ['#e44836', '#ffa276'],
};
const WIDE_HERO_POS = {
  alden: [324, 152],
  sera: [334, 174],
  kael: [344, 196],
  lyra: [354, 218],
};
const BUF_W = 236;
const BUF_H = 220;
const BUF_AX = 118;
const BUF_AY = 182;
const RIG_PAD = 56;
const RIG_STEP_FPS = 120;

function samePx(u, v) {
  if (u === v) return true;
  const ua = u >>> 24;
  const va = v >>> 24;
  if ((ua >= 128) !== (va >= 128)) return false;
  if (ua < 128) return true;
  const ur = u & 255;
  const ug = (u >>> 8) & 255;
  const ub = (u >>> 16) & 255;
  const vr = v & 255;
  const vg = (v >>> 8) & 255;
  const vb = (v >>> 16) & 255;
  const dr = Math.abs(ur - vr);
  const dg = Math.abs(ug - vg);
  const db = Math.abs(ub - vb);
  if ((dr + dg + db) > 24) return false;
  return Math.abs((ur + ug + ub) - (vr + vg + vb)) <= 20;
}

function epxScale2x(src32, w, h) {
  const nw = w * 2;
  const nh = h * 2;
  const dst = new Uint32Array(nw * nh);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    const up = y > 0 ? (y - 1) * w : -1;
    const dn = y + 1 < h ? (y + 1) * w : -1;
    const d0 = (y * 2) * nw;
    const d1 = d0 + nw;
    for (let x = 0; x < w; x++) {
      const p = src32[row + x];
      const a = up >= 0 ? src32[up + x] : 0;
      const d = dn >= 0 ? src32[dn + x] : 0;
      const c = x > 0 ? src32[row + x - 1] : 0;
      const b = x + 1 < w ? src32[row + x + 1] : 0;
      const dx = x * 2;
      const ca = samePx(c, a);
      const ab = samePx(a, b);
      const dc = samePx(d, c);
      const bd = samePx(b, d);
      const notAd = !samePx(a, d);
      const notCb = !samePx(c, b);
      dst[d0 + dx]     = (ca && notAd && notCb) ? a : p;
      dst[d0 + dx + 1] = (ab && notAd && notCb) ? b : p;
      dst[d1 + dx]     = (dc && notAd && notCb) ? c : p;
      dst[d1 + dx + 1] = (bd && notAd && notCb) ? d : p;
    }
  }
  return { data: dst, w: nw, h: nh };
}
const STAGE_LIGHT = {
  forest: {
    shadowColor: '#0b1c12',
    shadowAlpha: 0.56,
    contactAlpha: 0.60,
    shadowShear: 0.56,
    shadowSquash: 0.30,
    // Multiply ambient color (preserves pure inky black outlines, never lifts blacks to chalk!)
    ambientTop: 'rgb(255, 250, 236)',
    ambientBot: 'rgb(212, 224, 206)',
    // Soft-light directional sunlight wash (illuminates midtones/highlights inside outlines cleanly without bleaching contrast)
    keyColor: 'rgba(255, 246, 200, 0.28)',
    shadeColor: 'rgba(20, 42, 30, 0.26)',
    keyDir: [-1, -1],
    depthTint: 'rgb(206, 226, 206)',
    depthStrength: 0.18,
  },
  bridge: {
    shadowColor: '#040712',
    shadowAlpha: 0.52,
    contactAlpha: 0.54,
    shadowShear: 0.46,
    shadowSquash: 0.28,
    ambientTop: 'rgb(218, 232, 255)',
    ambientBot: 'rgb(154, 174, 214)',
    keyColor: 'rgba(176, 210, 255, 0.40)',
    warmColor: 'rgba(255, 162, 78, 0.32)',
    shadeColor: 'rgba(14, 22, 46, 0.42)',
    keyDir: [-1, -1],
    depthTint: 'rgb(156, 178, 218)',
    depthStrength: 0.26,
  },
  sanctum: {
    shadowColor: '#100408',
    shadowAlpha: 0.55,
    contactAlpha: 0.56,
    shadowShear: -0.34,
    shadowSquash: 0.28,
    ambientTop: 'rgb(255, 222, 194)',
    ambientBot: 'rgb(188, 134, 126)',
    keyColor: 'rgba(255, 164, 84, 0.48)',
    warmColor: 'rgba(182, 206, 255, 0.22)',
    shadeColor: 'rgba(34, 12, 20, 0.44)',
    keyDir: [1, -1],
    depthTint: 'rgb(196, 146, 138)',
    depthStrength: 0.24,
  },
};
const isActive = (unit, status, battle) => (unit.status[status] ?? 0) > battle.combatTime;
const clamp = (n, min, max) => Math.max(min, Math.min(n, max));

export class Renderer {
  constructor(canvas, assets, { bgCanvas = null, shadowCanvas = null, frameCanvas = null, fgCanvas = null } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.assets = assets;
    this.bgCanvas = bgCanvas;
    this.shadowCanvas = shadowCanvas;
    this.sctx = shadowCanvas?.getContext('2d') ?? null;
    this.frameCanvas = frameCanvas;
    this.fgCanvas = fgCanvas;
    this.footCache = new Map();
    this.epxCache = new WeakMap();
    this.rigPoseCache = new WeakMap();
    const isStage = Boolean(bgCanvas || shadowCanvas || frameCanvas || fgCanvas);
    this.wide = true;
    this.viewW = isStage ? 480 : canvas.width;
    this.viewH = isStage ? 270 : canvas.height;
    if (isStage) {
      this.canvas.width = 480;
      this.canvas.height = 270;
    }
    this.ctx.imageSmoothingEnabled = false;
    this.hd2dEnabled = Boolean(bgCanvas && (assets.stages?.woodlands?.ground || assets.stages?.citadel_bridge?.ground));
    this.hd2d = this.hd2dEnabled ? new Hd2dStage(bgCanvas, fgCanvas, assets.stages, frameCanvas, assets.stageFx) : null;
    this.hd2d?.setLayout();
    this.reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
    this.reset();
  }

  setLayout() {
    this.wide = true;
    this.viewW = 480;
    this.viewH = 270;
    if (this.canvas.width !== 480 || this.canvas.height !== 270) {
      this.canvas.width = 480;
      this.canvas.height = 270;
      this.ctx.imageSmoothingEnabled = false;
    }
    if (this.shadowCanvas && (this.shadowCanvas.width !== 320 || this.shadowCanvas.height !== 180)) {
      this.shadowCanvas.width = 320;
      this.shadowCanvas.height = 180;
    }
    this.hd2d?.setLayout();
    return true;
  }

  unitPos(unit, battle) {
    if (unit.commands) {
      const index = Math.max(0, battle.heroes.indexOf(unit));
      return WIDE_HERO_POS[unit.id] ?? [304 - (index % 4) * 18 - Math.floor(index / 4) * 28, 152 + (index % 4) * 23];
    }
    return [unit.wideX, unit.wideY];
  }

  unitHeight(unit) {
    if (unit.commands && this.assets.heroRig?.manifest) {
      return this.assets.heroRig.manifest.heroHeights?.[unit.id] ?? 50;
    }
    if (unit.commands && this.assets.doll?.manifest && unit.loadout) return 36;
    const mob = !unit.commands ? this.assets.mobs?.manifest?.[unit.sprite] : null;
    return mob?.size?.[1] ?? this.assets.sprites[unit.sprite]?.height ?? 0;
  }

  usesHd2d(battle) {
    return this.hd2dEnabled && battle.stage !== 'classic';
  }

  setHd2d(enabled) {
    this.hd2dEnabled = Boolean(enabled && this.hd2d);
    if (this.bgCanvas) this.bgCanvas.hidden = !this.hd2dEnabled;
    if (this.shadowCanvas) this.shadowCanvas.hidden = !this.hd2dEnabled;
    if (this.frameCanvas) this.frameCanvas.hidden = !this.hd2dEnabled;
    if (this.fgCanvas) this.fgCanvas.hidden = !this.hd2dEnabled;
    return this.hd2dEnabled;
  }

  reset() {
    this.effects = [];
    this.popups = [];
    this.bounds = new Map();
    this.spriteTops = new WeakMap();
    this.shake = { since: -10, strength: 0, dirX: -1, dirY: 0, heavy: false };
    this.cam = {
      zoom: 1, panX: 0, panY: 0,
      zoomKick: 0,
      shakeSince: -10, shakeStrength: 0, shakeDirX: -1, shakeDirY: 0, shakeDur: 0.26,
      focus: null,
      impactFlash: null,
      lastMs: null,
    };
    this.frameCam = { zoom: 1, panX: 0, panY: 0 };
    this.bgDim = 0;
    this._lastDimNow = null;
  }

  worldToScreen(wx, wy) {
    const cam = this.frameCam;
    if (!cam || (cam.zoom === 1 && cam.panX === 0 && cam.panY === 0)) return [wx, wy];
    return [
      (wx - 240 - cam.panX) * cam.zoom + 240,
      (wy - 135 - cam.panY) * cam.zoom + 135,
    ];
  }

  triggerCameraImpact(event, battle) {
    if (this.reduceMotion.matches) return;
    const nowSec = performance.now() * 0.001;
    const strength = event.strength ?? (event.ko ? 3.4 : event.crit ? 2.6 : event.weakness ? 2.0 : 1.4);
    const dirX = event.dirX ?? -1;
    const dirY = event.dirY ?? (event.heavy ? 0.35 : 0.15);
    const dur = event.ko ? 0.34 : event.heavy || event.crit ? 0.28 : 0.20;
    this.cam.shakeSince = nowSec;
    this.cam.shakeStrength = Math.max(this.cam.shakeStrength * 0.45, strength);
    this.cam.shakeDirX = dirX;
    this.cam.shakeDirY = dirY;
    this.cam.shakeDur = dur;

    // Snappy micro zoom-kick on heavy hits, crits, weaknesses, and KOs
    const kick = event.ko ? 0.026 : event.crit ? 0.020 : event.heavy ? 0.016 : event.weakness ? 0.014 : 0.007;
    this.cam.zoomKick = Math.min(0.032, Math.max(this.cam.zoomKick, kick));

    // Focus tracking onto the hit target + crisp radial impact glint
    if (event.target && battle) {
      const [tx, ty] = this.unitPos(event.target, battle);
      const sx = this.hd2d ? tx + this.hd2d.spriteShift(ty) : tx;
      this.cam.focus = {
        x: sx,
        y: ty - (event.target.boss ? 36 : 18),
        zoom: event.ko ? 1.060 : event.crit || event.heavy ? 1.050 : 1.036,
        until: nowSec + (event.ko ? 0.72 : event.heavy ? 0.56 : 0.42),
      };
      if (event.crit || event.weakness || event.ko || event.heavy) {
        this.cam.impactFlash = {
          x: sx,
          y: ty - (event.target.boss ? 40 : 20),
          radius: event.ko ? 62 : event.crit ? 48 : 38,
          rgb: event.ko ? [255, 196, 120] : event.crit ? [255, 224, 122] : event.weakness ? [126, 220, 255] : [255, 186, 118],
          since: nowSec,
          dur: event.ko ? 0.32 : 0.18,
          peak: event.ko ? 0.55 : event.crit ? 0.46 : 0.34,
        };
      }
    }
  }

  updateCamera(battle, mood) {
    const cam = this.cam;
    const nowMs = performance.now();
    const nowSec = nowMs * 0.001;
    const dt = cam.lastMs === null ? 0.008 : clamp((nowMs - cam.lastMs) * 0.001, 0.001, 0.05);
    cam.lastMs = nowMs;

    if (this.reduceMotion.matches || !['battle', 'wave', 'victory'].includes(battle.mode)) {
      cam.zoom = 1;
      cam.panX = 0;
      cam.panY = 0;
      cam.zoomKick = 0;
      cam.impactFlash = null;
      this.frameCam = { zoom: 1, panX: 0, panY: 0 };
      return this.frameCam;
    }

    // Decide target framing cleanly tailored to Chronicle Keeper's layout
    let targetZoom = 1.012;
    let targetPanX = 0;
    let targetPanY = 0;
    let rate = 4.6;

    const bossEnraging = battle.enemies?.find((e) => e.boss && e.hp > 0 && battle.now < (e.enrageUntil ?? -1));
    if (battle.mode === 'victory') {
      targetZoom = 1.042;
      targetPanX = 7;
      targetPanY = 2;
      rate = 2.6;
    } else if (battle.cutIn) {
      targetZoom = 1.064;
      targetPanX = 4;
      targetPanY = -2;
      rate = 7.5;
    } else if (bossEnraging) {
      const [bx, by] = this.unitPos(bossEnraging, battle);
      targetZoom = 1.064;
      targetPanX = clamp((bx - 240) * 0.12, -13, 6);
      targetPanY = clamp((by - 156) * 0.06, -5, 5);
      rate = 7.0;
    } else if (mood && mood.strength > 0.08) {
      targetZoom = 1.016 + 0.044 * mood.strength;
      targetPanX = (mood.side === 'ally' ? 7 : -10) * mood.strength;
      targetPanY = -2 * mood.strength;
      rate = 4.2;
    } else if (cam.focus && nowSec < cam.focus.until) {
      targetZoom = cam.focus.zoom;
      targetPanX = clamp((cam.focus.x - 240) * 0.10, -12, 8);
      targetPanY = clamp((cam.focus.y - 148) * 0.05, -5, 5);
      rate = 9.5;
    } else {
      const castingHero = battle.heroes?.find((h) => h.hp > 0 && h.cast);
      const actingHero = battle.heroes?.find((h) => h.hp > 0 && (battle.now - h.actAt) >= 0 && (battle.now - h.actAt) < 0.34);
      const focusHero = actingHero ?? castingHero ?? (battle.interactive && !battle.auto ? battle.activeHero : null);
      if (focusHero) {
        const [hx, hy] = this.unitPos(focusHero, battle);
        targetZoom = actingHero ? 1.032 : castingHero ? 1.024 : 1.014;
        targetPanX = clamp((hx - 240) * (actingHero ? 0.075 : 0.055), -4, 6);
        targetPanY = clamp((hy - 165) * 0.035, -3, 3);
        rate = actingHero ? 7.5 : 3.4;
      }
    }

    const alpha = 1 - Math.exp(-dt * rate);
    cam.zoom += (targetZoom - cam.zoom) * alpha;
    cam.panX += (targetPanX - cam.panX) * alpha;
    cam.panY += (targetPanY - cam.panY) * alpha;

    // Decay impact zoom-kick briskly for tactile punch
    cam.zoomKick *= Math.exp(-dt * 15);
    if (cam.zoomKick < 0.0004) cam.zoomKick = 0;

    // Directional damped world impact shake (120fps smooth, moves stage + floor + actors together!)
    let shakeX = 0;
    let shakeY = 0;
    const shakeAge = nowSec - cam.shakeSince;
    if (shakeAge >= 0 && shakeAge < cam.shakeDur && cam.shakeStrength > 0.01) {
      const u = shakeAge / cam.shakeDur;
      const env = (1 - u) * (1 - u);
      // Initial directional shove + crisp high-frequency damped rattle
      const shove = Math.exp(-shakeAge * 26) * cam.shakeStrength * 1.45;
      const vib = Math.sin(shakeAge * 88) * env * cam.shakeStrength * 0.85;
      const vibY = Math.cos(shakeAge * 72 + 0.8) * env * cam.shakeStrength * 0.62;
      shakeX = cam.shakeDirX * shove + vib;
      shakeY = cam.shakeDirY * shove * 0.55 + vibY;
    }

    const zoom = clamp(cam.zoom + cam.zoomKick, 1, 1.095);
    const maxPanX = 11 + (zoom - 1) * 160;
    const maxPanY = 6 + (zoom - 1) * 90;
    const panX = clamp(cam.panX + shakeX, -maxPanX, maxPanX);
    const panY = clamp(cam.panY + shakeY, -maxPanY, maxPanY);

    this.frameCam = { zoom, panX, panY };
    return this.frameCam;
  }

  effectSheets(name) {
    if (AOE_SPELLS.has(name)) {
      const back = name + '-back';
      const front = name + '-front';
      if (this.assets.effects[back] && this.assets.effects[front]) return [back, front];
    }
    return [name];
  }

  effectDuration(action) {
    if (!action) return 0;
    const durOf = (name) => {
      const sheet = name ? this.assets.effects?.[name] : null;
      return sheet ? sheet.duration / (1000 * (ACCELERATION[name] ?? 1)) : 0;
    };
    const main = Math.max(...this.effectSheets(action.effect).map(durOf));
    const extra = action.extra ? .17 + durOf(action.extra) : 0;
    const delay = action.effectDelay ?? action.delay ?? 0;
    const base = Math.max(main, extra);
    return base > 0 ? base + delay : 0;
  }

  updateBgDim(battle, mood) {
    const active = ['battle', 'wave'].includes(battle.mode) &&
      Boolean(battle.cutIn || (battle.spellFreeze && battle.now < battle.spellFreeze.until));
    const target = active ? (mood ? .54 : 1) : 0;
    const now = battle.now ?? 0;
    if (this.reduceMotion.matches || this._lastDimNow === null || now < this._lastDimNow) {
      this.bgDim = target;
    } else {
      const dt = Math.min(.25, now - this._lastDimNow);
      if (dt > 0) {
        const rate = target > this.bgDim ? 10 : 6;
        const alpha = 1 - Math.exp(-dt * rate);
        this.bgDim += (target - this.bgDim) * alpha;
        if (Math.abs(target - this.bgDim) < .004) this.bgDim = target;
      }
    }
    this._lastDimNow = now;
    return this.bgDim;
  }

  handle(event, now, battle = null) {
    if (event.type === 'round') this.reset();
    if (event.type === 'popup') {
      const start = now + (event.delay ?? 0);
      if (event.total) {
        this.popups.push({ ...event, start, offsetX: 0, offsetY: 0 });
      } else {
        const overlap = this.popups.filter((p) => !p.total && p.target === event.target && Math.abs(p.start - start) < 0.7).length;
        const offsetY = (event.offset ?? 0) + (event.offset ? 0 : overlap * 14);
        const offsetX = event.offset ? Math.round((overlap % 2 ? -1 : 1) * 10) : (overlap ? (overlap % 2 ? 9 : -9) : 0);
        this.popups.push({ ...event, start, offsetX, offsetY });
      }
    }
    if (event.type === 'shake') {
      this.shake = { since: now, strength: event.strength };
      this.triggerCameraImpact(event, battle);
    }
    if (event.type === 'impact') {
      this.triggerCameraImpact(event, battle);
      return;
    }
    if (event.type === 'hitEffect') {
      const [tx, ty] = this.unitPos(event.target, battle);
      const midY = event.target.boss ? 42 : event.target.commands ? 20 : 24;
      this.effects.push({
        name: event.effect,
        x: tx + (event.ox ?? 0),
        y: ty - midY + (event.oy ?? 0),
        flip: Boolean(event.flip),
        start: now,
      });
      return;
    }
    if (event.type !== 'effect') return;

    const { actor, targets, effect, extra, group, delay = 0 } = event;
    if (AOE_SPELLS.has(effect)) {
      const mood = AOE_MOOD[effect];
      const [x, y] = AOE_ANCHORS[mood.side];
      const sheets = this.assets.effects;
      const [first, front] = this.effectSheets(effect);
      const primary = front && sheets[front].duration >= sheets[first].duration ? front : first;
      const pushLayer = (name, layer) => this.effects.push({
        name, baseName: effect, layer, x, y, flip: false, start: now + delay,
        waveTimes: event.waveTimes, mood, primary: name === primary,
      });
      if (front) {
        pushLayer(first, 'back');
        pushLayer(front, 'front');
      } else if (sheets[first]) {
        pushLayer(first, 'front');
      }
      return;
    }

    const push = (name, x, y, d = 0, flip = false, waveTimes) =>
      this.effects.push({ name, x, y, flip, start: now + d, waveTimes });
    if (group) {
      if (effect === 'earthsplitter') {
        // Full right half-screen sweep: 320px wide from Moss Golem's buried sword slam (x~176) to far right edge (x~496)
        push(effect, 336, 202, delay);
      } else {
        const pts = targets.map((t) => this.unitPos(t, battle));
        const x = pts.reduce((sum, pt) => sum + pt[0], 0) / pts.length;
        const y = pts.reduce((sum, pt) => sum + pt[1], 0) / pts.length;
        const yPad = effect === 'meteor' && actor.boss ? 29 : 7;
        push(effect, x, y + yPad, delay);
      }
    } else {
      const [target] = targets;
      const [ax] = this.unitPos(actor, battle);
      const [tx, ty] = this.unitPos(target, battle);
      const slash = effect.endsWith('slash');
      const shift = effect === 'double-slash' ? 57 : 45;
      const directed = slash || effect === 'spear-pierce' || effect === 'knife-slice';
      const flip = effect === 'guard-block' ? ax < tx : (directed && ax > tx);
      const groundOrigin = new Set([
        'heal', 'ember-snap', 'spark-jolt', 'frost-shard', 'gale-slice',
        'stone-jab', 'glimmer-ray', 'shadow-needle', 'mend-dew', 'spring-mist',
        'spear-pierce', 'staff-hit', 'blunt-strike', 'knife-slice', 'guard-block',
        'blaze-burst', 'volt-surge', 'glacier-spike', 'tempest-cyclone',
        'quake-pillar', 'radiant-lance', 'umbral-rend', 'verdant-grace', 'tidal-surge',
      ]);
      push(effect, tx + (slash ? (flip ? shift : -shift) : 0),
        ty - (groundOrigin.has(effect) ? 0 : 11), 0, flip, event.waveTimes);
      if (extra) push(extra, tx, ty - 13, .17);
    }
  }

  pick(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const x = (clientX - rect.left) * this.viewW / rect.width;
    const y = (clientY - rect.top) * this.viewH / rect.height;
    for (const [id, b] of [...this.bounds].reverse()) {
      if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h + 11) return id;
    }
    return null;
  }

  rect(x, y, w, h, color) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }

  ellipse(x, y, width, height, color) {
    for (let dy = -height; dy <= height; dy++) {
      const radius = Math.floor(width * Math.sqrt(1 - (dy / (height + .35)) ** 2));
      this.rect(x - radius, y + dy, radius * 2 + 1, 1, color);
    }
  }

  text(value, x, y, size, color, align = 'center') {
    const { ctx } = this;
    ctx.font = 'bold ' + size + 'px Consolas, monospace';
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineWidth = size >= 13 ? 2.5 : 1.5;
    ctx.strokeStyle = '#080d19';
    ctx.strokeText(value, Math.round(x), Math.round(y));
    ctx.fillStyle = color;
    ctx.fillText(value, Math.round(x), Math.round(y));
  }

  bar(x, y, width, height, amount, palette) {
    this.rect(x - 1, y - 1, width + 2, height + 2, '#aabfe4');
    this.rect(x, y, width, height, '#101626');
    const fill = Math.round(width * clamp(amount, 0, 1));
    if (fill <= 0) return;
    this.rect(x, y, fill, height, palette[0]);
    this.rect(x, y, fill, 1, palette[1]);
  }

  torches(t) {
    for (const x of [66, 204]) {
      const seed = Math.floor(t * 13) + x;
      this.rect(x, 63 - seed % 4, 1, 5 + seed % 4, '#ffba60');
      this.rect(x - 1, 66, 3, 2, '#ffe397');
      this.rect(x + seed % 5 - 2, 59 - seed % 6, 1, 1, '#cc7537');
    }
  }

  pickDollFrame(unit, battle) {
    const { now } = battle;
    const alive = unit.hp > 0;
    if (!alive) return 'ko';
    if (battle.mode === 'victory') return Math.floor(now * 3.4) % 2 === 0 ? 'victory_0' : 'victory_1';
    const sinceHit = now - unit.hitAt;
    if (sinceHit >= 0 && sinceHit < .24) return isActive(unit, 'guard', battle) ? 'defend' : 'hurt';
    const sinceAct = now - unit.actAt;
    if (sinceAct >= 0 && sinceAct < .44) {
      if (sinceAct < .09) return 'atk_windup';
      if (sinceAct < .22) return 'atk_swing';
      if (sinceAct < .34) return 'atk_follow';
      return 'atk_recover';
    }
    if (unit.cast) {
      const seq = ['cast_0', 'cast_1', 'cast_2', 'cast_1'];
      return seq[Math.floor(now * 5.2) % seq.length];
    }
    if (isActive(unit, 'guard', battle)) return 'defend';
    if (unit.hp / unit.maxHp <= .3) return 'kneel';
    const phase = Math.floor((now * 2.8 + unit.x * .03) % 4);
    return ['idle_0', 'idle_1', 'idle_2', 'idle_1'][phase];
  }

  drawDoll(unit, battle, x, y, frameName = this.pickDollFrame(unit, battle)) {
    const { ctx } = this;
    const doll = this.assets.doll;
    const manifest = doll.manifest;
    const [cw, ch] = manifest.frameSize;
    const [ww, wh] = manifest.weaponSize;
    const [wax, way] = manifest.weaponAnchor;
    const fi = manifest.frameNames.indexOf(frameName);
    const f = manifest.frames[frameName];
    const loadout = unit.loadout;
    const isSword = loadout.weapon.startsWith('sword_');
    const wpnBehind = Boolean(f.swordBehind && isSword);
    const hand = !isSword && f.poleHand ? f.poleHand : f.hand;
    const ox = Math.round(x - 43);
    const oy = Math.round(y - 41);
    const drawPart = (img) => {
      if (img) ctx.drawImage(img, fi * cw, 0, cw, ch, ox, oy, cw, ch);
    };
    const drawWeapon = () => {
      if (frameName === 'ko') return;
      const wImg = doll.weapons[loadout.weapon];
      if (!wImg) return;
      const mi = manifest.weaponModes.indexOf(f.wpnMode);
      ctx.drawImage(wImg, mi * ww, 0, ww, wh, ox + hand[0] - wax, oy + hand[1] - way, ww, wh);
    };
    if (wpnBehind) drawWeapon();
    drawPart(doll.capes[loadout.cape]);
    drawPart(doll.body.base);
    drawPart(doll.outfits[loadout.outfit]);
    drawPart(doll.hair[loadout.hair]);
    drawPart(doll.headgear[loadout.headgear]);
    if (!wpnBehind) drawWeapon();
  }

  pickHeroRigClip(unit, battle) {
    const { now } = battle;
    const realScale = 1 / GAME_TIME_SCALE;
    const alive = unit.hp > 0;
    if (!alive) {
      const koElapsed = unit.koAt != null ? Math.max(0, (now - unit.koAt) * realScale) : 10;
      return { name: 'ko', time: koElapsed, phase: 0 };
    }
    if (battle.mode === 'victory') {
      return { name: 'victory', time: now * realScale, phase: ((unit.x * 0.011) % 1 + 1) % 1 };
    }
    const sinceHit = now - unit.hitAt;
    const hurtWindowBattle = HERO_CLIP_DURATIONS.hurt * GAME_TIME_SCALE;
    if (sinceHit >= 0 && sinceHit < hurtWindowBattle) {
      if (isActive(unit, 'guard', battle)) return { name: 'defend', time: sinceHit * realScale, phase: 0 };
      return { name: 'hurt', time: sinceHit * realScale, phase: 0 };
    }
    const sinceAct = now - unit.actAt;
    const atkDurBattle = HERO_CLIP_DURATIONS.attack * GAME_TIME_SCALE;
    if (sinceAct >= 0 && sinceAct < atkDurBattle) {
      return { name: 'attack', time: sinceAct * realScale, phase: 0 };
    }
    if (unit.cast) {
      return { name: 'cast', time: now * realScale, phase: ((unit.x * 0.009) % 1 + 1) % 1 };
    }
    if (isActive(unit, 'guard', battle)) {
      return { name: 'defend', time: now * realScale, phase: 0 };
    }
    if (unit.hp / unit.maxHp <= 0.3) {
      return { name: 'kneel', time: now * realScale, phase: ((unit.x * 0.015) % 1 + 1) % 1 };
    }
    return { name: 'idle', time: now * realScale, phase: ((unit.x * 0.013) % 1 + 1) % 1 };
  }

  drawHeroRig(unit, battle, x, y, clip, motion = true) {
    const heroRig = this.assets.heroRig;
    if (!heroRig?.parts || !clip) return;
    const res = renderHeroPixelFx({
      renderer: this,
      rigParts: heroRig.parts,
      unit,
      clipName: clip.name,
      clipTime: clip.time,
      wallTime: motion ? battle.now * (1 / GAME_TIME_SCALE) : 0,
      phaseShift: clip.phase ?? 0,
      fxOn: motion,
    });
    const dx = Math.round(x - res.pivotX);
    const dy = Math.round(y - res.footY);
    this.ctx.drawImage(res.colorCanvas, dx, dy);
    this.pendingHeroGlow = motion ? { canvas: res.lightCanvas, x: dx, y: dy } : null;
    if (this.actorGlows && res.bloom && unit.hp > 0) {
      this.actorGlows.push({
        x: x + res.bloom.x,
        y: y + res.bloom.y,
        radius: res.bloom.radius,
        rgb: res.bloom.rgb,
        alpha: res.bloom.alpha,
      });
    }
  }

  sampleMobTrack(keys, u) {
    if (!keys || !keys.length) return [0, 0, 0, 1, 1];
    if (u <= keys[0][0]) return keys[0].slice(1);
    const last = keys[keys.length - 1];
    if (u >= last[0]) return last.slice(1);
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i];
      const b = keys[i + 1];
      if (u <= b[0]) {
        const span = Math.max(1e-5, b[0] - a[0]);
        const t = (u - a[0]) / span;
        const ease = b[6];
        const s = ease === 'out' ? 1 - (1 - t) * (1 - t) * (1 - t)
          : ease === 'in' ? t * t * t
          : ease === 'lin' ? t
          : t * t * (3 - 2 * t);
        return [
          a[1] + (b[1] - a[1]) * s,
          a[2] + (b[2] - a[2]) * s,
          a[3] + (b[3] - a[3]) * s,
          a[4] + (b[4] - a[4]) * s,
          a[5] + (b[5] - a[5]) * s,
        ];
      }
    }
    return last.slice(1);
  }

  getPartEpx(img) {
    let entry = this.epxCache.get(img);
    if (entry) return entry;
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) return null;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(img, 0, 0);
    const raw = new Uint32Array(g.getImageData(0, 0, w, h).data.buffer);
    let x0 = w;
    let y0 = h;
    let x1 = -1;
    let y1 = -1;
    const cyanMask = new Uint8Array(w * h);
    for (let py = 0; py < h; py++) {
      const row = py * w;
      for (let px = 0; px < w; px++) {
        const col = raw[row + px];
        if ((col >>> 24) < 128) continue;
        if (px < x0) x0 = px;
        if (px > x1) x1 = px;
        if (py < y0) y0 = py;
        if (py > y1) y1 = py;
        const r = col & 255;
        const gr = (col >>> 8) & 255;
        const bl = (col >>> 16) & 255;
        if (gr > 155 && bl > 135 && r < 145) cyanMask[row + px] = 1;
      }
    }
    if (x1 < x0) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1; }
    const s2 = epxScale2x(raw, w, h);
    const s4 = epxScale2x(s2.data, s2.w, s2.h);
    entry = { w, h, raw, epx4: s4.data, w4: s4.w, h4: s4.h, x0, y0, x1, y1, cyanMask };
    this.epxCache.set(img, entry);
    return entry;
  }

  quantizeMobClip(cfg, clipName, clipTime) {
    const clip = cfg.clips[clipName] ?? cfg.clips.idle;
    const dur = Math.max(0.05, clip.duration || 1);
    const steps = Math.max(2, Math.round(dur * RIG_STEP_FPS));
    const uRaw = clip.loop ? (((clipTime % dur) + dur) % dur) / dur : clamp(clipTime / dur, 0, 1);
    const frameIdx = clip.loop ? Math.floor(uRaw * steps) % steps : Math.min(steps, Math.round(uRaw * steps));
    const steppedTime = uRaw * dur;
    return { frameIdx, steppedTime };
  }

  solveMobBones(cfg, clipName, clipTime) {
    const clip = cfg.clips[clipName] ?? cfg.clips.idle;
    const dur = Math.max(0.05, clip.duration || 1);
    const u = clip.loop ? (((clipTime % dur) + dur) % dur) / dur : clamp(clipTime / dur, 0, 1);
    const mats = {};
    const mul = (p, q) => [
      p[0] * q[0] + p[2] * q[1],
      p[1] * q[0] + p[3] * q[1],
      p[0] * q[2] + p[2] * q[3],
      p[1] * q[2] + p[3] * q[3],
      p[0] * q[4] + p[2] * q[5] + p[4],
      p[1] * q[4] + p[3] * q[5] + p[5],
    ];
    const resolve = (id) => {
      if (mats[id]) return mats[id];
      const bone = cfg.bones[id];
      if (!bone) return (mats[id] = [1, 0, 0, 1, 0, 0]);
      const [px, py] = bone.pivot;
      const [dx, dy, rawRot, rawSx, rawSy] = this.sampleMobTrack(clip.tracks[id], u);
      const sx = rawSx;
      const sy = rawSy;
      const rotDeg = rawRot;
      const rad = rotDeg * Math.PI / 180;
      const c = Math.cos(rad);
      const s = Math.sin(rad);
      const a = c * sx;
      const b = s * sx;
      const cc = -s * sy;
      const d = c * sy;
      const tx = px + dx - (a * px + cc * py);
      const ty = py + dy - (b * px + d * py);
      const local = [a, b, cc, d, tx, ty];
      mats[id] = bone.parent ? mul(resolve(bone.parent), local) : local;
      return mats[id];
    };
    for (const id of cfg.layers) resolve(id);
    return mats;
  }

  renderMobPoseCanvas(cfg, parts, mats, visible) {
    const [w, h] = cfg.size;
    const cw = w + RIG_PAD * 2;
    const ch = h + RIG_PAD * 2;
    if (!this.rigWorkCanvas) {
      this.rigWorkCanvas = document.createElement('canvas');
      this.rigWorkCtx = this.rigWorkCanvas.getContext('2d', { willReadFrequently: true });
    }
    const outCanvas = this.rigWorkCanvas;
    const g = this.rigWorkCtx;
    if (outCanvas.width !== cw || outCanvas.height !== ch) {
      outCanvas.width = cw;
      outCanvas.height = ch;
      this.rigWorkImg = g.createImageData(cw, ch);
      this.rigWorkDst = new Uint32Array(this.rigWorkImg.data.buffer);
    }
    const imgData = this.rigWorkImg;
    const dst32 = this.rigWorkDst;
    dst32.fill(0);

    for (const partName of cfg.layers) {
      const img = parts[partName];
      if (!img || visible?.[partName] === false) continue;
      const epx = this.getPartEpx(img);
      if (!epx) continue;
      const m = mats[partName] ?? [1, 0, 0, 1, 0, 0];
      const [a, b, c, d, tx, ty] = m;
      const ox = tx + RIG_PAD;
      const oy = ty + RIG_PAD;

      // Fast exact-pixel copy when unrotated & unscaled (zero distortion!)
      if (Math.abs(a - 1) < 1e-4 && Math.abs(b) < 1e-4 && Math.abs(c) < 1e-4 && Math.abs(d - 1) < 1e-4) {
        const ix = Math.round(ox);
        const iy = Math.round(oy);
        const { w: sw, h: sh, raw } = epx;
        const yStart = Math.max(0, -iy);
        const yEnd = Math.min(sh, ch - iy);
        const xStart = Math.max(0, -ix);
        const xEnd = Math.min(sw, cw - ix);
        for (let sy = yStart; sy < yEnd; sy++) {
          const sRow = sy * sw;
          const dRow = (sy + iy) * cw + ix;
          for (let sx = xStart; sx < xEnd; sx++) {
            const px = raw[sRow + sx];
            if ((px >>> 24) >= 128) dst32[dRow + sx] = px | 0xff000000;
          }
        }
        continue;
      }

      // RotSprite 4x EPX inverse-mapped pixel-art transform (eliminates diagonal shear-lines & broken 1px outlines!)
      const det = a * d - b * c;
      if (Math.abs(det) < 1e-6) continue;
      const ia = d / det;
      const ib = -b / det;
      const ic = -c / det;
      const id = a / det;
      const { w: sw, h: sh, epx4, w4, h4 } = epx;
      const xs = [ox, ox + a * sw, ox + c * sh, ox + a * sw + c * sh];
      const ys = [oy, oy + b * sw, oy + d * sh, oy + b * sw + d * sh];
      const minX = Math.max(0, Math.floor(Math.min(...xs)) - 1);
      const maxX = Math.min(cw - 1, Math.ceil(Math.max(...xs)) + 1);
      const minY = Math.max(0, Math.floor(Math.min(...ys)) - 1);
      const maxY = Math.min(ch - 1, Math.ceil(Math.max(...ys)) + 1);

      for (let y = minY; y <= maxY; y++) {
        const dy = y + 0.5 - oy;
        const dRow = y * cw;
        for (let x = minX; x <= maxX; x++) {
          const dx = x + 0.5 - ox;
          const ex = Math.floor((ia * dx + ic * dy) * 4);
          const ey = Math.floor((ib * dx + id * dy) * 4);
          if (ex < 0 || ex >= w4 || ey < 0 || ey >= h4) continue;
          const px = epx4[ey * w4 + ex];
          if ((px >>> 24) >= 128) dst32[dRow + x] = px | 0xff000000;
        }
      }
    }

    g.putImageData(imgData, 0, 0);
    return outCanvas;
  }

  pickMobClip(unit, battle, cfg) {
    const { now } = battle;
    const sinceAct = now - unit.actAt;
    const actName = unit.actClip && cfg.clips[unit.actClip] ? unit.actClip : 'attack';
    const actRate = actName === 'special' ? 2 : 1;
    const actDur = cfg.clips[actName]?.duration ?? .52;
    if (actName === 'special' && sinceAct >= 0 && sinceAct * actRate < actDur) {
      return { name: 'special', time: sinceAct * actRate };
    }
    const sinceHit = now - unit.hitAt;
    if (sinceHit >= 0 && sinceHit < (cfg.clips.hurt?.duration ?? .34)) return { name: 'hurt', time: sinceHit };
    if (sinceAct >= 0 && sinceAct * actRate < actDur) return { name: actName, time: sinceAct * actRate };
    const phase = (unit.x * .037 + unit.y * .023);
    if (unit.cast) return { name: 'charge', time: now + phase };
    return { name: 'idle', time: now + phase };
  }

  drawMobRig(unit, battle, left, top, { clip: selectedClip, visible, pivots = false, embers, deferGlow = false } = {}) {
    const { ctx } = this;
    const mobs = this.assets.mobs;
    const cfg = mobs.manifest[unit.sprite];
    const parts = mobs.parts[unit.sprite];
    const clip = selectedClip ?? (this.reduceMotion.matches ? { name: 'idle', time: 0 } : this.pickMobClip(unit, battle, cfg));
    const { steppedTime } = this.quantizeMobClip(cfg, clip.name, clip.time);
    const fxEnabled = embers ?? !this.reduceMotion.matches;
    let mats;
    let poseCanvas;
    let lightCanvas = null;

    if (cfg.pixelfx) {
      const wallTime = selectedClip ? clip.time : (battle.now * 2 + (unit.x || 0) * 0.037);
      const res = renderMobPixelFx({
        renderer: this,
        cfg,
        parts,
        clipName: clip.name,
        clipTime: steppedTime,
        wallTime,
        visible: visible ?? null,
        fxOn: fxEnabled,
        pad: RIG_PAD,
        left,
        top,
      });
      if (res) {
        poseCanvas = res.colorCanvas;
        lightCanvas = res.lightCanvas;
        mats = res.mats;
      }
    }
    if (!poseCanvas) {
      mats = this.solveMobBones(cfg, clip.name, steppedTime);
      poseCanvas = this.renderMobPoseCanvas(cfg, parts, mats, visible ?? null);
    }

    const drawX = Math.round(left - RIG_PAD);
    const drawY = Math.round(top - RIG_PAD);
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(poseCanvas, drawX, drawY);
    if (lightCanvas && !deferGlow) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(lightCanvas, drawX, drawY);
    }
    ctx.restore();
    if (deferGlow) {
      this.pendingMobGlow = lightCanvas ? { canvas: lightCanvas, x: drawX, y: drawY } : null;
    }
    // Live rising PixelFX-style crisp pixel embers spawned directly from bone-tracked weapon/core points!
    if (unit.hp > 0 && cfg.embers?.length && (embers ?? !this.reduceMotion.matches)) {
      const count = unit.enraged || unit.cast?.inferno ? 5 : clip.name === 'charge' ? 4 : 2;
      const [cMain, cBright] = cfg.emberColor ?? ['#ff8833', '#ffe494'];
      const emberRgb = hexToRgb(cMain);
      const pulse = 0.86 + 0.14 * Math.sin(battle.now * 7.2 + left * 0.13);
      const tick = battle.now * (unit.boss ? 18 : 14);
      for (let ei = 0; ei < cfg.embers.length; ei++) {
        const em = cfg.embers[ei];
        if (visible?.[em.bone] === false) continue;
        const [ex0, ey0] = em.pos ?? em;
        const m = em.bone && mats[em.bone] ? mats[em.bone] : [1, 0, 0, 1, 0, 0];
        const wx = left + m[0] * ex0 + m[2] * ey0 + m[4];
        const wy = top + m[1] * ex0 + m[3] * ey0 + m[5];
        if (this.actorGlows) {
          this.actorGlows.push({
            x: wx,
            y: wy - 2,
            radius: unit.boss ? 15 : 10,
            rgb: emberRgb,
            alpha: (unit.enraged || unit.cast?.inferno ? 0.21 : clip.name === 'charge' ? 0.17 : 0.12) * pulse,
          });
        }
        for (let k = 0; k < count; k++) {
          const life = (tick + ei * 7 + k * 5.3) % 16;
          const px = Math.round(wx + Math.sin(life * .7 + k * 2.1) * 3);
          const py = Math.round(wy - life * 1.2);
          this.rect(px, py, 1, life < 5 ? 2 : 1, life < 6 ? cBright : cMain);
        }
      }
    }
    if (pivots) {
      for (const [key, matrix] of Object.entries(mats)) {
        if (visible?.[key] === false) continue;
        const [px, py] = cfg.bones[key].pivot;
        const [a, b, c, d, tx, ty] = matrix;
        const x = left + a * px + c * py + tx;
        const y = top + b * px + d * py + ty;
        this.rect(x - 2, y, 5, 1, '#e4c17a');
        this.rect(x, y - 2, 1, 5, '#e4c17a');
      }
    }
  }

  ensureLightBuffers() {
    if (this.actorBuf) return;
    const make = () => {
      const c = document.createElement('canvas');
      c.width = BUF_W;
      c.height = BUF_H;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingEnabled = false;
      return [c, g];
    };
    [this.actorBuf, this.actorCtx] = make();
    [this.shadowBuf, this.shadowCtx] = make();
    [this.rimBuf, this.rimCtx] = make();
  }

  stageLight(battle) {
    return STAGE_LIGHT[battle.stage] ?? STAGE_LIGHT.bridge;
  }

  measureFootOffset(cacheKey) {
    if (this.footCache.has(cacheKey)) return this.footCache.get(cacheKey);
    const data = this.actorCtx.getImageData(0, 0, BUF_W, BUF_H).data;
    let bottom = BUF_AY;
    outer: for (let row = BUF_H - 1; row >= 0; row--) {
      const base = row * BUF_W * 4;
      for (let col = 0; col < BUF_W; col++) {
        if (data[base + col * 4 + 3] > 24) {
          bottom = row;
          break outer;
        }
      }
    }
    const offset = clamp(bottom - BUF_AY, -24, 16);
    this.footCache.set(cacheKey, offset);
    return offset;
  }

  drawCastShadow(x, uy, lift, height, footOffset, light, alphaScale = 1, hd = false, width = 32) {
    const { ctx, sctx, shadowCanvas, shadowBuf, shadowCtx, actorBuf } = this;
    const footBufY = BUF_AY + footOffset;
    const groundY = uy + footOffset;
    const fadeSpan = Math.min(Math.max(24, height * 0.72), 48);
    const topY = Math.max(0, Math.floor(footBufY - fadeSpan - 2));
    const hBox = Math.min(BUF_H - topY, Math.ceil(footBufY - topY + 4));

    // Single-pass silhouette tint + vertical distance fade using source-in gradient (half the GPU flushes!)
    shadowCtx.save();
    shadowCtx.globalCompositeOperation = 'source-over';
    shadowCtx.clearRect(0, topY, BUF_W, hBox);
    shadowCtx.drawImage(actorBuf, 0, topY, BUF_W, hBox, 0, topY, BUF_W, hBox);
    shadowCtx.globalCompositeOperation = 'source-in';
    const [sr, sg, sb] = hexToRgb(light.shadowColor);
    const fade = shadowCtx.createLinearGradient(0, footBufY - fadeSpan, 0, footBufY + 2);
    fade.addColorStop(0, `rgba(${sr},${sg},${sb},0)`);
    fade.addColorStop(0.48, `rgba(${sr},${sg},${sb},0.38)`);
    fade.addColorStop(0.86, `rgba(${sr},${sg},${sb},0.88)`);
    fade.addColorStop(1, `rgba(${sr},${sg},${sb},1)`);
    shadowCtx.fillStyle = fade;
    shadowCtx.fillRect(0, topY, BUF_W, hBox);
    shadowCtx.restore();

    const airScale = clamp(1 - lift * 0.011, 0.52, 1);
    const shiftX = lift * light.shadowShear * 0.32;

    if (hd && sctx && shadowCanvas) {
      const sx = shadowCanvas.width / 480;
      const sy = shadowCanvas.height / 270;
      const gx = (x + shiftX) * sx;
      const gy = groundY * sy;
      sctx.save();
      this.hd2d?.applyCamTransform(sctx, shadowCanvas.width, shadowCanvas.height, this.frameCam);
      sctx.imageSmoothingEnabled = true;

      // Grounded boot-sole contact occlusion (plants heroes & bosses firmly into stone/dirt!)
      const contactRx = clamp(width * 0.34, 8, 34) * airScale * sx;
      const contactRy = clamp(width * 0.10, 2.5, 8.5) * airScale * sy;
      const contactA = (light.contactAlpha ?? 0.52) * alphaScale * clamp(1 - lift * 0.028, 0.25, 1);
      if (contactA > 0.01) {
        sctx.save();
        sctx.translate(gx, gy + 0.5 * sy);
        sctx.scale(1, contactRy / Math.max(0.5, contactRx));
        const cg = sctx.createRadialGradient(0, 0, 0, 0, 0, contactRx);
        cg.addColorStop(0, `rgba(${sr},${sg},${sb},${(contactA * 0.85).toFixed(3)})`);
        cg.addColorStop(0.62, `rgba(${sr},${sg},${sb},${(contactA * 0.42).toFixed(3)})`);
        cg.addColorStop(1, `rgba(${sr},${sg},${sb},0)`);
        sctx.fillStyle = cg;
        sctx.fillRect(-contactRx, -contactRx, contactRx * 2, contactRx * 2);
        sctx.restore();
      }

      sctx.globalAlpha = light.shadowAlpha * alphaScale;
      sctx.translate(gx, gy + 0.4 * sy);
      sctx.transform(airScale * sx, 0, -light.shadowShear * airScale * sx, light.shadowSquash * airScale * sy, 0, 0);
      sctx.drawImage(shadowBuf, 0, topY, BUF_W, hBox, -BUF_AX, topY - footBufY, BUF_W, hBox);
      sctx.restore();
      return;
    }

    ctx.save();
    ctx.globalAlpha = light.shadowAlpha * 0.8 * alphaScale;
    ctx.translate(x + shiftX, groundY);
    ctx.transform(airScale, 0, -light.shadowShear * airScale, light.shadowSquash * airScale, 0, 0);
    ctx.drawImage(shadowBuf, 0, topY, BUF_W, hBox, -BUF_AX, topY - footBufY, BUF_W, hBox);
    ctx.restore();
  }

  applyActorLighting(x, uy, width, height, light, alive, hitFlash, hitFlashSpec = false, koDissolve = 0) {
    // Tight-box black-preserving lighting (minimizes Skia GPU raster flushes & fill area!)
    const { actorBuf, rimCtx: r, rimBuf } = this;
    const padX = Math.max(28, Math.round(width * 0.9));
    const bx = Math.max(0, BUF_AX - padX);
    const bw = Math.min(BUF_W - bx, padX * 2);
    const topY = Math.max(0, Math.floor(BUF_AY - height - 18));
    const bh = Math.min(BUF_H - topY, Math.ceil(BUF_AY - topY + 20));
    const halfW = Math.max(18, Math.round(width * 0.55));
    const midY = BUF_AY - height * 0.5;

    r.save();
    r.imageSmoothingEnabled = false;
    r.globalCompositeOperation = 'source-over';
    r.clearRect(bx, topY, bw, bh);
    r.drawImage(actorBuf, bx, topY, bw, bh, bx, topY, bw, bh);

    // 1) Multiply ambient sky-to-ground grading
    r.globalCompositeOperation = 'multiply';
    const amb = r.createLinearGradient(0, topY, 0, BUF_AY + 4);
    amb.addColorStop(0, light.ambientTop);
    amb.addColorStop(1, light.ambientBot);
    r.fillStyle = amb;
    r.fillRect(bx, topY, bw, bh);

    // 2) Single directional soft-light key illumination
    if (alive) {
      r.globalCompositeOperation = 'soft-light';
      const kx = light.keyDir[0] * halfW;
      const ky = light.keyDir[1] * height * 0.5;
      const keyGrad = r.createLinearGradient(BUF_AX + kx, midY + ky, BUF_AX - kx, midY - ky);
      keyGrad.addColorStop(0, light.keyColor);
      keyGrad.addColorStop(0.52, 'rgba(128, 128, 128, 0)');
      keyGrad.addColorStop(1, light.shadeColor);
      r.fillStyle = keyGrad;
      r.fillRect(bx, topY, bw, bh);
    }

    if (hitFlashSpec) {
      r.globalCompositeOperation = 'source-atop';
      r.fillStyle = 'rgba(255, 248, 218, 0.86)';
      r.fillRect(bx, topY, bw, bh);
    } else if (hitFlash) {
      r.globalCompositeOperation = 'source-atop';
      r.fillStyle = 'rgba(255, 118, 82, 0.56)';
      r.fillRect(bx, topY, bw, bh);
    }

    // 2.5) Octopath-style bright defeat flash + upward pixel-shard dissolve erosion for fallen enemies
    if (koDissolve > 0) {
      r.globalCompositeOperation = 'source-atop';
      const flashAmt = koDissolve < 0.22 ? 0.88 : Math.max(0.28, 0.82 - (koDissolve - 0.22) * 0.72);
      r.fillStyle = koDissolve < 0.16
        ? `rgba(255, 244, 210, ${flashAmt.toFixed(3)})`
        : `rgba(255, 118, 66, ${flashAmt.toFixed(3)})`;
      r.fillRect(bx, topY, bw, bh);
      if (koDissolve > 0.14) {
        const p = clamp((koDissolve - 0.14) / 0.86, 0, 1);
        const imgData = r.getImageData(bx, topY, bw, bh);
        const data = imgData.data;
        const cutY = Math.max(1, bh);
        for (let row = 0; row < bh; row++) {
          // Dissolve upward from bottom to top with crisp deterministic pixel-shard noise
          const ny = 1 - (row / cutY);
          const rowThreshold = p * 1.38 - ny * 0.42;
          if (rowThreshold <= 0) continue;
          const rowOff = row * bw * 4;
          for (let col = 0; col < bw; col++) {
            const idx = rowOff + col * 4;
            if (data[idx + 3] < 24) continue;
            const h = (((col * 374761393 + row * 668265263) ^ (col * 1274126177)) >>> 0) % 256;
            if (h / 256 < rowThreshold) data[idx + 3] = 0;
          }
        }
        r.putImageData(imgData, bx, topY);
      }
    }

    // 3) Clip strictly back to exact sprite alpha
    r.globalCompositeOperation = 'destination-in';
    r.drawImage(actorBuf, bx, topY, bw, bh, bx, topY, bw, bh);
    r.restore();
    return rimBuf;
  }

  actor(unit, battle) {
    const { ctx } = this;
    const { now } = battle;
    const hero = Boolean(unit.commands);
    const alive = unit.hp > 0;
    const useHeroRig = hero && Boolean(this.assets.heroRig?.manifest && this.assets.heroRig?.parts);
    const useDoll = !useHeroRig && hero && Boolean(this.assets.doll?.manifest && unit.loadout);
    const useMobRig = !hero && Boolean(this.assets.mobs?.manifest?.[unit.sprite]);
    const image = this.assets.sprites[unit.sprite];
    const sinceHit = now - unit.hitAt;
    const sinceAct = now - unit.actAt;
    const progress = unit.cast ? 1 - unit.cast.remaining / unit.cast.duration : 0;
    const jumping = hero && unit.cast && ABILITIES[unit.cast.key].jump;
    const motion = !this.reduceMotion.matches;
    const jog = motion && hero && alive && battle.mode === 'wave' && battle.round < ROUNDS.length;
    const isActiveHero = hero && alive && battle.activeId === unit.id && battle.interactive && !battle.auto;
    const step = unit.cast && hero ? -Math.min(8, progress * 22) : isActiveHero ? -5 : 0;
    // Directional damped hit knockback (snappy pushback + spring settle instead of floaty wiggle)
    let recoil = 0;
    if (motion && sinceHit >= 0 && sinceHit < .24 && alive) {
      const hDir = unit.hitDir ?? (hero ? 1 : -1);
      const mag = unit.hitHeavy ? 8.5 : 4.5;
      const push = Math.exp(-sinceHit * 18) * mag;
      const rattle = Math.sin(sinceHit * 64) * Math.exp(-sinceHit * 14) * (unit.hitHeavy ? 1.8 : 0.9);
      recoil = hDir * push + rattle;
    }
    // Crisp anticipation pull-back -> explosive snap lunge -> firm follow-through
    let attack = 0;
    if (motion && sinceAct >= 0 && sinceAct < .34) {
      const u = sinceAct / .34;
      const reach = useHeroRig ? (unit.jumped ? -18 : -5) : hero ? (unit.jumped ? -24 : -13) : 9;
      if (u < 0.16) attack = -reach * 0.22 * (u / 0.16);
      else if (u < 0.42) {
        const t = (u - 0.16) / 0.26;
        attack = reach * (-0.22 + 1.22 * (1 - (1 - t) * (1 - t) * (1 - t)));
      } else {
        const t = (u - 0.42) / 0.58;
        attack = reach * (1 - t * t * (3 - 2 * t));
      }
    }
    const [ux, uy] = this.unitPos(unit, battle);
    const bob = motion && alive ? Math.round(Math.sin(now * (jog ? 24 : 3.5) + ux) * (jog ? 3 : (useHeroRig || useDoll || useMobRig) ? 0 : 1)) : 0;
    const hd = this.usesHd2d(battle);
    const depthShift = hd && this.hd2d ? this.hd2d.spriteShift(uy) : 0;
    const x = Math.round(ux + depthShift + step + recoil + attack - (jog ? clamp((now - battle.nextWave + 1.4) * 9, 0, 10) : 0));
    const y = uy + bob - (jumping && motion ? Math.round(Math.sin(progress * Math.PI * .88) * 33) : 0);
    const heroRigH = useHeroRig ? (this.assets.heroRig.manifest.heroHeights?.[unit.id] ?? 50) : null;
    const mobSize = useMobRig ? this.assets.mobs.manifest[unit.sprite].size : null;
    const width = useHeroRig ? 48 : useDoll ? 36 : mobSize ? mobSize[0] : image.width;
    const height = useHeroRig ? (alive ? heroRigH : 16) : useDoll ? (alive ? 36 : 16) : mobSize ? mobSize[1] : (!alive && hero ? Math.round(image.height * .64) : image.height);

    const koDur = .68;
    const koAge = !alive && !hero ? (now - unit.koAt) : -1;
    if (!alive && !hero && koAge > koDur) return;
    const koDissolve = !alive && !hero ? clamp(koAge / koDur, 0, 1) : 0;

    if (alive && unit.cast && !hero) {
      const mRgb = unit.cast.inferno ? [255, 92, 42] : [255, 136, 56];
      this.actorGlows?.push({ x, y: y - height * 0.48, radius: unit.boss ? 34 : 20, rgb: mRgb, alpha: unit.cast.inferno ? 0.2 : 0.14 });
    }
    if (koDissolve > 0 && koDissolve < 0.85) {
      const burstA = koDissolve < 0.18 ? (koDissolve / 0.18) * 0.28 : (1 - (koDissolve - 0.18) / 0.67) * 0.24;
      this.actorGlows?.push({
        x, y: y - height * 0.5,
        radius: (unit.boss ? 56 : 32) * (0.7 + koDissolve * 0.55),
        rgb: [255, 168, 86],
        alpha: Math.max(0, burstA),
      });
    }

    const left = useHeroRig ? x - 24 : useDoll ? x - 18 : x - Math.floor(width / 2);
    const top = y - height;
    if (alive) this.spriteTops.set(unit, top);
    const actorAlpha = !alive && !useDoll && !useHeroRig ? (hero ? .42 : Math.max(0, 1 - Math.max(0, koDissolve - 0.62) / 0.38))
      : !alive && (useDoll || useHeroRig) ? .88 : 1;
    const hitFlashSpec = alive && sinceHit >= 0 && sinceHit < (unit.hitCrit ? .065 : .038);
    const hitFlash = alive && sinceHit >= 0 && sinceHit < .16 && (!motion || Math.floor(sinceHit * 30) % 2 === 0);

    // Render crisp actor into scratch buffer so we can project its real silhouette shadow + apply HD-2D rim/air lighting
    this.ensureLightBuffers();
    const light = this.stageLight(battle);
    const prevCtx = this.ctx;
    const glowStart = this.actorGlows?.length ?? 0;
    this.actorCtx.save();
    this.actorCtx.globalCompositeOperation = 'source-over';
    this.actorCtx.clearRect(0, 0, BUF_W, BUF_H);
    this.actorCtx.imageSmoothingEnabled = false;
    this.ctx = this.actorCtx;
    const mobCfg = useMobRig ? this.assets.mobs.manifest[unit.sprite] : null;
    const mobClip = useMobRig
      ? (motion ? this.pickMobClip(unit, battle, mobCfg) : { name: 'idle', time: 0 })
      : null;
    this.pendingMobGlow = null;
    this.pendingHeroGlow = null;
    if (useHeroRig) {
      const heroClip = motion
        ? this.pickHeroRigClip(unit, battle)
        : { name: alive ? 'idle' : 'ko', time: alive ? 0 : 10, phase: 0 };
      this.drawHeroRig(unit, battle, BUF_AX, BUF_AY, heroClip, motion);
    }
    else if (useDoll) this.drawDoll(unit, battle, BUF_AX, BUF_AY);
    else if (useMobRig) {
      this.drawMobRig(unit, battle, BUF_AX - Math.floor(width / 2), BUF_AY - height, {
        clip: mobClip,
        deferGlow: true,
      });
    }
    else this.actorCtx.drawImage(image, BUF_AX - Math.floor(width / 2), BUF_AY - height, image.width, height);
    this.ctx = prevCtx;
    this.actorCtx.restore();

    if (this.actorGlows && this.actorGlows.length > glowStart) {
      const ox = x - BUF_AX;
      const oy = y - BUF_AY;
      for (let i = glowStart; i < this.actorGlows.length; i++) {
        this.actorGlows[i].x += ox;
        this.actorGlows[i].y += oy;
      }
    }

    // 1) Octopath-style soft projected ground shadow + grounded boot contact occlusion
    const footKey = useHeroRig ? (alive ? 'herorig_' + unit.id : 'herorig_ko') : useDoll ? (alive ? 'doll' : 'doll_ko') : unit.sprite;
    const footOffset = useHeroRig ? 0 : this.measureFootOffset(footKey);
    const shadowAlpha = koDissolve > 0 ? Math.max(0, 1 - koDissolve * 1.4) : actorAlpha;
    this.drawCastShadow(x, uy, Math.max(0, uy - y), height, footOffset, light, shadowAlpha, hd, width);

    // 2) Black-preserving multiply + soft-light character lighting + crisp specular hit-flash / KO dissolve
    let finalSprite = this.actorBuf;
    const lightW = useHeroRig ? 86 : width;
    const lightH = useHeroRig ? 74 : height;
    if (hd) finalSprite = this.applyActorLighting(x, uy, lightW, lightH, light, alive, hitFlash, hitFlashSpec, koDissolve);
    else if (hitFlashSpec || hitFlash) {
      this.actorCtx.save();
      this.actorCtx.globalCompositeOperation = 'source-atop';
      this.actorCtx.fillStyle = hitFlashSpec ? 'rgba(255, 248, 218, 0.85)' : 'rgba(255, 104, 76, 0.55)';
      this.actorCtx.fillRect(0, 0, BUF_W, BUF_H);
      this.actorCtx.restore();
    }

    // 2.5) Optional looping PixelFX mob floor/back aura (e.g., Moss Golem's rune circle during Charge)
    const aura = useMobRig && alive ? mobCfg?.auraFx : null;
    const auraAllowed = aura && (!aura.clips || (mobClip && aura.clips.includes(mobClip.name)));
    const auraFx = auraAllowed ? this.assets.effects?.[aura.effect] : null;
    if (auraFx && (aura.layer ?? 'back') === 'back') {
      const elapsed = motion ? (((now + (ux * 0.017)) * 1000) % auraFx.duration) : 0;
      const frame = auraFx.frames.find((f) => elapsed < f.until) ?? auraFx.frames[0];
      const ax = Math.round(x + (aura.offset?.[0] ?? 0) - auraFx.pivot[0]);
      const ay = Math.round(y + (aura.offset?.[1] ?? 0) - auraFx.pivot[1]);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = (aura.alpha ?? 0.9) * actorAlpha;
      if (aura.additive) ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(auraFx.image, frame.x, frame.y, frame.w, frame.h, ax, ay, frame.w, frame.h);
      ctx.restore();
      if (this.actorGlows && aura.bloomColor) {
        const pulse = 0.85 + 0.15 * Math.sin(now * 3.8 + ux * 0.1);
        this.actorGlows.push({
          x: x + (aura.offset?.[0] ?? 0),
          y: y + (aura.offset?.[1] ?? 0) - 4,
          radius: aura.bloomRadius ?? 42,
          rgb: aura.bloomColor,
          alpha: 0.16 * pulse * actorAlpha,
        });
      }
    }

    // 3) Blit crisp lit actor at exact integer coordinates (+ deferred additive PixelFX glow overlay!)
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = actorAlpha;
    ctx.drawImage(finalSprite, Math.round(x - BUF_AX), Math.round(y - BUF_AY));
    if (this.pendingHeroGlow && alive) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(
        this.pendingHeroGlow.canvas,
        Math.round(x - BUF_AX + this.pendingHeroGlow.x),
        Math.round(y - BUF_AY + this.pendingHeroGlow.y),
      );
    }
    if (this.pendingMobGlow && alive) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(
        this.pendingMobGlow.canvas,
        Math.round(x - BUF_AX + this.pendingMobGlow.x),
        Math.round(y - BUF_AY + this.pendingMobGlow.y),
      );
    }
    // Crisp rising pixel light-shards during enemy defeat dissolve
    if (koDissolve > 0.06 && motion) {
      const shardCount = unit.boss ? 22 : 14;
      for (let i = 0; i < shardCount; i++) {
        const s1 = Math.sin(i * 19.31 + ux) * 43758.5;
        const r1 = s1 - Math.floor(s1);
        const s2 = Math.sin(i * 47.17 + uy) * 29143.7;
        const r2 = s2 - Math.floor(s2);
        const local = clamp((koDissolve - r2 * 0.35) / 0.65, 0, 1);
        if (local <= 0 || local >= 1) continue;
        const px = Math.round(x + (r1 - 0.5) * width * 0.82 + Math.sin(local * 7 + i) * 3);
        const py = Math.round(y - height * (0.12 + r2 * 0.65) - local * (18 + r1 * 22));
        ctx.globalAlpha = (1 - local) * 0.95;
        const col = local < 0.32 ? '#fff4d4' : local < 0.68 ? '#ffb45c' : '#ff683c';
        ctx.fillStyle = col;
        ctx.fillRect(px, py, local < 0.45 ? 2 : 1, local < 0.45 ? 2 : 1);
      }
    }
    ctx.restore();
    this.pendingMobGlow = null;
    this.pendingHeroGlow = null;

    if (!alive && !hero) return;
    if (alive) {
      const [bx0, by0] = this.worldToScreen(left, top);
      const [bx1, by1] = this.worldToScreen(left + width, top + height);
      this.bounds.set(unit.id, { x: bx0, y: by0, w: bx1 - bx0, h: by1 - by0 });
    }
    if (this.wide && hero) {
      const barGap = useHeroRig ? 27 : Math.min(width / 2, 16) + 6;
      const [srx, sy] = this.worldToScreen((ux + depthShift) + barGap, uy - height * 0.78);
      this.heroBars?.push({
        id: unit.id,
        rx: srx,
        y: sy,
      });
    } else {
      const w = hero ? 34 : unit.boss ? (this.wide ? 74 : 86) : (this.wide ? 42 : 46);
      const barCx = ux + depthShift;
      const barY = uy + (hero ? 3 : this.wide ? 5 : 6);
      if (this.wide) {
        const [scx, sby] = this.worldToScreen(barCx, barY);
        this.enemyBars?.push({
          id: unit.id,
          cx: scx,
          y: sby,
          w,
          hpRatio: clamp(unit.hp / unit.maxHp, 0, 1),
          atbRatio: clamp(unit.cast ? progress : unit.atb, 0, 1),
          casting: Boolean(unit.cast),
          boss: Boolean(unit.boss),
          targeted: battle.targetId === unit.id,
        });
      } else {
        const barX = Math.round(barCx - Math.floor(w / 2));
        this.bar(barX, barY, w, hero ? 3 : 4, unit.hp / unit.maxHp, hero ? PALETTE.hp : PALETTE.enemy);
        if (hero) this.text('HP', barX - 3, barY + 1, 6, '#b9e6ff', 'right');
        this.bar(barX, barY + (hero ? 5 : 7), w, unit.boss ? 2 : 3, unit.cast ? progress : unit.atb,
          unit.cast ? PALETTE.cast : unit.atb >= 1 ? PALETTE.ready : PALETTE.atb);
      }
    }

    if (battle.targetId === unit.id || battle.allyId === unit.id) {
      const color = hero ? '#8af0db' : '#ff6e66';
      const hi = hero ? '#dcfff6' : '#ffd0c6';
      const bobPtr = motion ? Math.round(Math.sin(now * 6) * 1) : 0;
      const topY = clamp(top - 7 + bobPtr, 8, this.viewH - 16);
      this.rect(x - 4, topY - 1, 9, 2, '#0c0814');
      this.rect(x - 3, topY + 1, 7, 1, '#0c0814');
      this.rect(x - 2, topY + 2, 5, 1, '#0c0814');
      this.rect(x - 1, topY + 3, 3, 1, '#0c0814');
      this.rect(x, topY + 4, 1, 1, '#0c0814');
      this.rect(x - 3, topY, 7, 1, hi);
      this.rect(x - 2, topY + 1, 5, 1, color);
      this.rect(x - 1, topY + 2, 3, 1, color);
      this.rect(x, topY + 3, 1, 1, color);
    }
  }

  paintEffects(now, hd, layer) {
    const { ctx } = this;
    const active = [];
    this.effects = this.effects.filter((effect) => {
      if ((effect.layer ?? 'front') !== layer) return true;
      const sheet = this.assets.effects[effect.name];
      if (!sheet) return false;
      const elapsed = (now - effect.start) * 1000 * (ACCELERATION[effect.name] ?? 1);
      if (elapsed < 0) return true;
      if (elapsed >= sheet.duration) return false;
      const frame = sheet.frames.find((part) => elapsed < part.until);
      if (!frame) return false;
      const [px, py] = sheet.pivot;
      const drawX = effect.x + (!effect.mood && hd && this.hd2d ? this.hd2d.spriteShift(effect.y) : 0);
      ctx.save();
      ctx.translate(Math.round(drawX), Math.round(effect.y));
      if (effect.flip) ctx.scale(-1, 1);
      ctx.drawImage(sheet.image, frame.x, frame.y, frame.w, frame.h, -px, -py, frame.w, frame.h);
      ctx.restore();
      active.push({
        sheet,
        frame,
        flip: effect.flip,
        x: drawX,
        y: effect.y,
        elapsed: elapsed / 1000,
        duration: sheet.duration / 1000,
        waveTimes: effect.waveTimes,
        area: Boolean(effect.mood),
        primary: effect.primary ?? true,
        bloom: FX_BLOOM[effect.baseName ?? effect.name] ?? DEFAULT_BLOOM,
      });
      return true;
    });
    return active;
  }

  paintPopups(now, battle, hd = false) {
    const { ctx } = this;
    const reduce = this.reduceMotion.matches;
    const drawOne = (popup) => {
      const { target, start, offsetX = 0, offsetY = 0 } = popup;
      const elapsed = now - start;
      if (elapsed < 0) return true;
      const [tx, ty] = this.unitPos(target, battle);
      const shift = hd && this.hd2d ? this.hd2d.spriteShift(ty) : 0;
      const x = clamp(tx + shift + offsetX, 34, this.viewW - 34);
      const shakeY = this.frameShakeY ?? 0;
      const top = popup.total ? this.spriteTops.get(target) ?? (ty - this.unitHeight(target)) : 0;
      const y = popup.total
        ? clamp(top - 14 + shakeY, 20, this.viewH - 26) - shakeY
        : clamp(ty - (target.boss ? 42 : 26) - offsetY, 30, this.viewH - 26);
      return drawAnimatedPopup(ctx, { ...popup, isHeroTarget: Boolean(target.commands) }, elapsed, x, y, reduce);
    };
    const normal = [];
    const totals = [];
    for (const p of this.popups) (p.total ? totals : normal).push(p);
    this.popups = [...normal.filter(drawOne), ...totals.filter(drawOne)];
  }

  cutIn(battle) {
    const { ctx } = this;
    const cut = battle.cutIn;
    const hero = battle.heroes.find((unit) => unit.id === cut.heroId);
    const elapsed = cut.duration - cut.remaining;
    const vw = this.viewW;
    const vh = this.viewH;
    const slide = this.reduceMotion.matches ? 0 : elapsed < .16
      ? Math.round(-vw * (1 - elapsed / .16) ** 3)
      : elapsed > .72 ? Math.round(vw * ((elapsed - .72) / .18) ** 3) : 0;
    const bandY = Math.round(vh / 2 - 38);
    const leftPad = this.wide ? 86 : 7;
    this.rect(0, 0, vw, vh, '#05091c89');
    ctx.save();
    ctx.translate(slide, 0);
    this.rect(0, bandY, vw, 76, '#101d49');
    this.rect(0, bandY, vw, 1, '#fff1bc');
    this.rect(0, bandY + 2, vw, 2, '#749fe3');
    this.rect(0, bandY + 72, vw, 2, '#749fe3');
    this.rect(0, bandY + 75, vw, 1, '#fff1bc');
    this.rect(leftPad, bandY + 5, 66, 66, '#9fb9e7');
    ctx.drawImage(this.assets.sprites[hero.portrait], leftPad + 1, bandY + 6);
    drawPixelText(ctx, hero.name.toUpperCase() + ' / SOUL BREAK', leftPad + 76, bandY + 24, {
      set: 'small', palette: 'gold', align: 'left', scale: 1,
    });
    drawPixelText(ctx, cut.title.toUpperCase(), leftPad + 76, bandY + 46, {
      set: 'small', palette: 'white', align: 'left', scale: 1.5,
    });
    ctx.restore();
  }

  activeAoEMood(now) {
    let strongest = null;
    for (const effect of this.effects) {
      if (!effect.mood || !effect.primary) continue;
      const elapsed = (now - effect.start) * (ACCELERATION[effect.name] ?? 1);
      const duration = this.assets.effects[effect.name].duration / 1000;
      if (elapsed < 0 || elapsed >= duration) continue;
      const strength = clamp(Math.min(elapsed / .5, (duration - elapsed) / .7), 0, 1);
      const skyFlash = effect.baseName === 'thunder-tempest' && !this.reduceMotion.matches
        ? wavePulse(effect.waveTimes, elapsed) * strength : 0;
      if (!strongest || strength > strongest.strength) strongest = { ...effect.mood, strength, skyFlash };
    }
    return strongest;
  }

  collectFloorLights(battle) {
    const lights = [];
    const now = battle.now;
    const pulse = 0.88 + 0.12 * Math.sin(now * 8.4);
    for (const effect of this.effects) {
      if (lights.length >= 3) break;
      if (effect.primary === false) continue;
      const sheet = this.assets.effects[effect.name];
      if (!sheet) continue;
      const elapsed = (now - effect.start) * 1000 * (ACCELERATION[effect.name] ?? 1);
      if (elapsed < 0 || elapsed >= sheet.duration) continue;
      const bloom = FX_BLOOM[effect.baseName ?? effect.name] ?? DEFAULT_BLOOM;
      const progress = clamp(elapsed / sheet.duration, 0, 1);
      const env = Math.max(0, 1 - Math.abs(progress - bloom.peak) * 2.1) * (1 - Math.max(0, (progress - 0.82) / 0.18));
      if (env <= 0.04) continue;
      const [r, g, b] = bloom.rgb;
      lights.push({
        x: effect.x + (effect.mood ? 0 : this.hd2d.spriteShift(effect.y)),
        y: effect.y + 4,
        radius: this.wide ? bloom.radius * 0.85 : bloom.radius,
        r, g, b,
        power: bloom.floor * env,
      });
    }
    for (const enemy of battle.enemies) {
      if (enemy.hp <= 0 || lights.length >= 3) continue;
      const [ex, ey] = this.unitPos(enemy, battle);
      if (enemy.boss) {
        const forestBoss = battle.stage === 'forest';
        lights.push({
          x: ex + 14 + this.hd2d.spriteShift(ey),
          y: ey - 4,
          radius: forestBoss ? (enemy.enraged ? 0.19 : 0.15) : (enemy.enraged ? 0.25 : 0.20),
          r: forestBoss ? 0.14 : 1.0, g: forestBoss ? 0.78 : 0.42, b: forestBoss ? 0.68 : 0.11,
          power: (forestBoss ? (enemy.enraged ? 0.24 : 0.15) : (enemy.enraged ? 0.44 : 0.30)) * pulse,
        });
      } else if (enemy.cast) {
        const forestCast = battle.stage === 'forest';
        lights.push({
          x: ex + this.hd2d.spriteShift(ey),
          y: ey - 2,
          radius: this.wide ? 0.14 : 0.19,
          r: forestCast ? 0.95 : 1.0, g: forestCast ? 0.84 : 0.42, b: forestCast ? 0.26 : 0.14,
          power: 0.30 * pulse,
        });
      }
    }
    for (const hero of battle.heroes) {
      if (hero.hp <= 0 || lights.length >= 3) continue;
      const [hx, hy] = this.unitPos(hero, battle);
      const sx = hx + this.hd2d.spriteShift(hy);
      if (hero.cast) {
        lights.push({ x: sx, y: hy - 2, radius: this.wide ? 0.14 : 0.21, r: 0.68, g: 0.48, b: 1.0, power: 0.40 * pulse });
      } else if (battle.activeId === hero.id && battle.interactive && !battle.auto) {
        lights.push({ x: sx, y: hy - 1, radius: this.wide ? 0.13 : 0.20, r: 1.0, g: 0.86, b: 0.42, power: 0.36 });
      } else if (hero.sb >= 100) {
        lights.push({ x: sx, y: hy - 2, radius: this.wide ? 0.13 : 0.19, r: 0.32, g: 0.78, b: 1.0, power: 0.30 });
      }
    }
    return lights.slice(0, 3);
  }

  draw(battle) {
    const { ctx } = this;
    const hd = this.usesHd2d(battle);
    if (this.bgCanvas) this.bgCanvas.hidden = !hd;
    if (this.shadowCanvas) this.shadowCanvas.hidden = !hd;
    if (this.frameCanvas) this.frameCanvas.hidden = !hd;
    if (this.fgCanvas) this.fgCanvas.hidden = !hd;
    if (this.sctx && this.shadowCanvas) this.sctx.clearRect(0, 0, this.shadowCanvas.width, this.shadowCanvas.height);
    const mood = hd ? this.activeAoEMood(battle.now) : null;
    const bgDim = clamp(this.updateBgDim(battle, mood) + (mood ? mood.dimBoost * mood.strength : 0), 0, 1);
    const cam = this.updateCamera(battle, mood);
    this.frameLights = hd && this.hd2d ? this.collectFloorLights(battle) : [];
    if (hd && this.hd2d) {
      this.hd2d.draw(battle, this.reduceMotion.matches, this.frameLights, bgDim, cam);
      this.hd2d.paintAoEMood(mood, cam);
      this.hd2d.drawGroundEffects(this.sctx, battle, this.reduceMotion.matches, cam);
      ctx.clearRect(0, 0, this.viewW, this.viewH);
    } else if (this.wide) {
      const bg = this.assets.sprites.battle_bg_vertical;
      ctx.drawImage(bg, 0, 28, 270, 250, 0, 0, 480, 270);
      if (bgDim > .005) {
        ctx.fillStyle = `rgba(8, 12, 26, ${(bgDim * .36).toFixed(3)})`;
        ctx.fillRect(0, 0, this.viewW, this.viewH);
      }
    } else {
      ctx.drawImage(this.assets.sprites.battle_bg_vertical, 0, 0);
      this.torches(battle.now);
      if (bgDim > .005) {
        ctx.fillStyle = `rgba(8, 12, 26, ${(bgDim * .36).toFixed(3)})`;
        ctx.fillRect(0, 0, this.viewW, this.viewH);
      }
    }
    this.bounds.clear();
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (cam.zoom !== 1 || cam.panX !== 0 || cam.panY !== 0) {
      ctx.translate(this.viewW * 0.5, this.viewH * 0.5);
      ctx.scale(cam.zoom, cam.zoom);
      ctx.translate(-this.viewW * 0.5 - cam.panX, -this.viewH * 0.5 - cam.panY);
    }
    this.frameShakeX = 0;
    this.frameShakeY = 0;
    const actors = [...battle.enemies, ...battle.heroes].sort((a, b) => this.unitPos(a, battle)[1] - this.unitPos(b, battle)[1]);
    this.actorGlows = [];
    this.enemyBars = [];
    this.heroBars = [];
    const backFx = this.paintEffects(battle.now, hd, 'back');
    for (const actor of actors) this.actor(actor, battle);
    const frontFx = this.paintEffects(battle.now, hd, 'front');
    if (hd && this.hd2d) {
      this.hd2d.paintActorGlows(this.actorGlows, cam);
      this.hd2d.paintEffectBloom([...backFx, ...frontFx], cam, this.reduceMotion.matches);
      if (this.cam.impactFlash) {
        const fl = this.cam.impactFlash;
        const age = performance.now() * 0.001 - fl.since;
        if (age >= 0 && age < fl.dur) {
          const u = age / fl.dur;
          this.hd2d.paintImpactFlash({
            x: fl.x, y: fl.y,
            radius: fl.radius * (0.75 + u * 0.65),
            rgb: fl.rgb,
            alpha: fl.peak * (1 - u) * (1 - u),
          }, cam);
        } else {
          this.cam.impactFlash = null;
        }
      }
    }
    this.paintPopups(battle.now, battle, hd);
    ctx.restore();
    if (battle.cutIn) this.cutIn(battle);
  }
}
