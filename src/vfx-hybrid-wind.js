// Pure-GPU 1:1 WebGL2 Outline-Free Wind & Spirit Wind Engine for Chronicle Keeper & Studio
// Exact mathematical GPU port of CK_WIND_SET_LIB + CK_SPIRIT_WIND_LIB + ALL 22 Wind effects:
//   Combat Spells & Buffs/Debuffs (12): haste-tailwind, buff-haste, aero-maelstrom,
//     kamaitachi-cross, zephyr-lance, squall-surge, skybreak-downdraft, gale-slice-cut,
//     windbind-snare, debuff-slow, squall-sweep, ck-bench-gale-rend
//   On-Hit Bursts (5): hit-shear-cut, hit-vacuum-snap, hit-gale-spiral, hit-mach-pierce,
//     hit-gust-scatter
//   Ambient & After-Effects (5): after-slipstream-wake, after-settling-leaves,
//     after-breeze-currents, after-ground-eddies, after-wind-chaff

import {
  TAU, clamp, lerp, seg, smooth, ease, rand, rng, wrap, noise1, noise2,
  hexToRgb01, mixRgb, invAcesRgb, scaleRgb, packRgbArray,
  resolveUnitLayout, GLSL_NOISE_CORE, BOX_VS, GpuDraw2D,
} from './vfx-gpu-core.js';

const loopNoise = (u, rad = 1.8, seed = 0) => noise2(Math.cos(u * TAU) * rad, Math.sin(u * TAU) * rad, seed);

// ============================================================================
// Inverse-ACES Wind & Spirit Wind Palette Calibration (Zero Dark Outlines!)
// ============================================================================
const CK_WIND_HEX = ['#1e6d61', '#2a8877', '#3aa68f', '#54c4a6', '#7de0c3', '#aff2dd', '#d5fbf0', '#f0fffa', '#ffffff'];
const HASTE_HEX = ['#125d76', '#1c849c', '#2cb0be', '#4cd4d4', '#82eee2', '#b8faec', '#e4fff8', '#f0fffd', '#ffffff'];
const GALE_SLICE_HEX = ['#0c453e', '#15665a', '#228d79', '#38b496', '#5ed8b4', '#92eed0', '#c6faea', '#eafff8', '#ffffff'];
const SPIRIT_LUMINOUS_HEX = ['#127c5c', '#1a9e74', '#26be88', '#3fd89f', '#6ceeba', '#9ff8d8', '#ccfefa', '#ecfffa', '#ffffff'];
const SQUALL_HEX = ['#0b5c45', '#12805e', '#1ca575', '#2ec88f', '#58e4ad', '#8ef5ce', '#c2fdec', '#e8fff8', '#ffffff'];

const LEAF_PALETTES = [
  ['#3d7849', '#68ad68', '#a8e09a'].map((h) => invAcesRgb(hexToRgb01(h))),
  ['#45825d', '#74bf88', '#b5ebd0'].map((h) => invAcesRgb(hexToRgb01(h))),
  ['#598544', '#8bbd60', '#c7e894'].map((h) => invAcesRgb(hexToRgb01(h))),
];

function buildCalibratedWindRamp(hexList, isSpirit = false) {
  const rawF = hexList.map(hexToRgb01);
  const rawC = [...rawF].reverse(); // hot-first: C[0]=#ffffff .. C[8]=deep emerald-teal
  const C = rawC.map((c, i) => {
    if (i === 0) return scaleRgb(c, isSpirit ? 1.56 : 1.48);
    if (i === 1) return scaleRgb(c, isSpirit ? 1.28 : 1.22);
    if (i === 2) return scaleRgb(invAcesRgb(c), 1.05);
    return invAcesRgb(c);
  });
  const cFlat = packRgbArray(C);
  const glowCore = scaleRgb(mixRgb(rawC[1], rawC[isSpirit ? 2 : 3], 0.45), isSpirit ? 1.44 : 1.32);
  const glowMist = scaleRgb(mixRgb(rawC[3], rawC[isSpirit ? 4 : 5], 0.50), isSpirit ? 1.34 : 1.24);
  const glowDeep = scaleRgb(mixRgb(rawC[5], rawC[isSpirit ? 6 : 7], 0.50), isSpirit ? 1.22 : 1.15);
  return { C, H: C, cFlat, glowCore, glowMist, glowDeep, glowBright: glowCore, glowMid: glowMist };
}

const WIND_RAMPS = {
  wind: buildCalibratedWindRamp(CK_WIND_HEX, false),
  haste: buildCalibratedWindRamp(HASTE_HEX, false),
  gale: buildCalibratedWindRamp(GALE_SLICE_HEX, false),
  spirit: buildCalibratedWindRamp(SPIRIT_LUMINOUS_HEX, true),
  squall: buildCalibratedWindRamp(SQUALL_HEX, true),
};

function resolveWindRamp(fx, defaultKey = 'wind') {
  const p = fx?.palette;
  if (Array.isArray(p) && p.length >= 9 && typeof p[0] === 'string') {
    const key = `${defaultKey}|${p.join('|')}`;
    if (!WIND_RAMPS[key]) WIND_RAMPS[key] = buildCalibratedWindRamp(p.slice(0, 9), defaultKey === 'spirit' || defaultKey === 'squall');
    return WIND_RAMPS[key];
  }
  return WIND_RAMPS[defaultKey] ?? WIND_RAMPS.wind;
}

function windIdx(v) {
  if (v >= 0.96) return 0;
  if (v >= 0.88) return 1;
  if (v >= 0.77) return 2;
  if (v >= 0.64) return 3;
  if (v >= 0.50) return 4;
  if (v >= 0.37) return 5;
  if (v >= 0.25) return 6;
  if (v >= 0.14) return 7;
  return 8;
}

function windEnergyToIndex(e) {
  if (e >= 1.00) return 0;
  if (e >= 0.90) return 1;
  if (e >= 0.78) return 2;
  if (e >= 0.65) return 3;
  if (e >= 0.51) return 4;
  if (e >= 0.37) return 5;
  if (e >= 0.24) return 6;
  if (e >= 0.14) return 7;
  return 8;
}

function windBreath(t, seed = 1) {
  return 0.96 + 0.05 * Math.sin(t * 11.4 + seed * 1.9) + 0.035 * Math.sin(t * 19.3 + seed * 3.7) + 0.025 * noise1(t * 7.5, seed + 23);
}
function windLoopBreath(phase, seed = 1) {
  const a = phase * TAU;
  return 0.96 + 0.045 * Math.sin(a * 3 + seed * 1.9) + 0.035 * Math.sin(a * 6 + seed * 3.7) + 0.025 * loopNoise(phase, 2.0, seed + 23);
}
function ckWindPulse(t, seed = 1) {
  return 0.94 + 0.06 * Math.sin(t * 15.7 + seed * 1.9) + 0.05 * Math.sin(t * 23.3 + seed * 3.7) + 0.04 * noise1(t * 10.2, seed + 23);
}
function ckWindLoopPulse(phase, seed = 1) {
  const a = phase * TAU;
  return 0.94 + 0.05 * Math.sin(a * 4 + seed * 1.9) + 0.05 * Math.sin(a * 7 + seed * 3.7) + 0.04 * loopNoise(phase, 2.4, seed + 23);
}

function loopedParticles(t, D, count, seed, make, drawFn) {
  for (let i = 0; i < count; i++) {
    const r = rng(seed, i);
    const born = r.next() * D;
    const q = make(r, i);
    for (let age = wrap(t - born, D); age < q.life; age += D) {
      drawFn(q, age, i);
    }
  }
}

const SCOUR_CACHE = new Map();
function makeWindScours(seed, count = 8, minLen = 22, maxLen = 50, spinDir = 1) {
  const key = `${seed}|${count}|${minLen}|${maxLen}|${spinDir}`;
  const cached = SCOUR_CACHE.get(key);
  if (cached) return cached;
  const R = rng(seed, 419);
  const scours = [];
  for (let i = 0; i < count; i++) {
    let a = (i / count) * TAU + R.range(-0.20, 0.20);
    const len = R.range(minLen, maxLen);
    const curve = spinDir * R.range(0.032, 0.058);
    let r = R.range(2.5, 6.0);
    const pts = [];
    for (let d = 0; d < len; d += 2.2) {
      r += 2.15;
      a += curve * (1 - 0.35 * (d / len)) + R.range(-0.08, 0.08);
      pts.push([Math.cos(a) * r, Math.sin(a) * r * 0.37]);
    }
    scours.push({ pts, t0: R.range(0, 0.16), grow: R.range(0.16, 0.30), wide: i % 2 === 0 });
  }
  if (SCOUR_CACHE.size > 128) SCOUR_CACHE.clear();
  SCOUR_CACHE.set(key, scours);
  return scours;
}

// ============================================================================
// Shared GLSL Wind & Spirit Wind Shaders (1:1 Port with Premultiplied Feather!)
// ============================================================================
const GLSL_WIND_COMMON = `
${GLSL_NOISE_CORE}
float anisoWindNoise(float u, float v, float t, int seed, float flowSpeed) {
  float su = u - t * flowSpeed;
  float sv = v;
  float wu = noise2(su * 0.45 + 4.1, sv * 0.85 - t * 1.3, seed + 17) * 0.95;
  float wv = noise2(su * 0.35 - 6.3, sv * 1.15 + t * 0.85, seed + 53) * 0.65;
  float n1 = noise2((su + wu) * 0.55, (sv + wv) * 1.75, seed + 89);
  float n2 = noise2((su + wu * 0.6) * 1.15, (sv + wv * 0.6) * 3.4, seed + 131);
  float streak = 0.5 + 0.34 * n1 + 0.16 * n2;
  float filament = 1.0 - abs(n2);
  return clamp(streak * 0.64 + filament * filament * 0.36, 0.0, 1.0);
}
float anisoWindNoiseLoop(float u, float v, float phase, int seed, float scrollU, float scrollV, int period) {
  int pu = abs(scrollU) > 0.001 ? period : 0;
  int pv = abs(scrollV) > 0.001 ? period : 0;
  float pa = phase * 6.283185307;
  float ox = cos(pa) * 0.45, oy = sin(pa) * 0.45;
  float su = u + phase * scrollU, sv = v + phase * scrollV;
  float wu = tileNoise(su + ox, sv + oy, pu, pv, seed + 17) * 0.85;
  float wv = tileNoise(su - oy, sv + ox, pu, pv, seed + 53) * 0.55;
  float n1 = tileNoise(su + wu, sv + wv, pu, pv, seed + 89);
  float n2 = tileNoise((su + wu * 0.6) * 2.0, (sv + wv * 0.6) * 2.0, pu * 2, pv * 2, seed + 131);
  float streak = 0.5 + 0.35 * n1 + 0.15 * n2;
  float filament = 1.0 - abs(n2);
  return clamp(streak * 0.65 + filament * filament * 0.35, 0.0, 1.0);
}
float windTurbulence(float x, float y, float t, int seed, float freqX, float freqY, float flowX, float flowY) {
  float sx = (x + t * flowX) * freqX;
  float sy = (y + t * flowY) * freqY;
  float wx = noise2(sx + 9.7, sy * 0.85 - t * 1.15, seed + 17) * 1.65;
  float wy = noise2(sx - 6.3 + t * 0.75, sy * 0.92 + 4.8, seed + 53) * 1.25;
  float n1 = noise2(sx + wx, sy + wy, seed + 97);
  float n2 = noise2((sx + wx * 0.78) * 2.15, (sy + wy * 0.65) * 1.95 - t * 2.2, seed + 149);
  float stream = 0.5 + 0.34 * n1 + 0.16 * n2;
  float filament = 1.0 - abs(n2);
  return clamp(stream * 0.58 + filament * filament * 0.42, 0.0, 1.0);
}
float windTurbulenceLoop(float x, float y, float phase, int seed, float freqX, float freqY, float scrollX, float scrollY, int period) {
  int px = abs(scrollX) > 0.001 ? period : 0;
  int py = abs(scrollY) > 0.001 ? period : 0;
  float sx = x * freqX + phase * scrollX;
  float sy = y * freqY + phase * scrollY;
  float pa = phase * 6.283185307;
  float ox = cos(pa) * 0.62, oy = sin(pa) * 0.62;
  float wx = tileNoise(sx + 4.9 + ox, sy + 2.3 + oy, px, py, seed + 17) * 1.55;
  float wy = tileNoise(sx - 3.3 - oy, sy + 6.1 + ox, px, py, seed + 53) * 1.20;
  float n1 = tileNoise(sx + wx, sy + wy, px, py, seed + 97);
  float n2 = tileNoise((sx + wx * 0.75) * 2.0, (sy + wy * 0.68) * 2.0, px * 2, py * 2, seed + 149);
  float stream = 0.5 + 0.34 * n1 + 0.16 * n2;
  float filament = 1.0 - abs(n2);
  return clamp(stream * 0.58 + filament * filament * 0.42, 0.0, 1.0);
}
int windIdx(float v) {
  if (v >= 0.96) return 0;
  if (v >= 0.88) return 1;
  if (v >= 0.77) return 2;
  if (v >= 0.64) return 3;
  if (v >= 0.50) return 4;
  if (v >= 0.37) return 5;
  if (v >= 0.25) return 6;
  if (v >= 0.14) return 7;
  return 8;
}
int windEnergyIdx(float e) {
  if (e >= 1.00) return 0;
  if (e >= 0.90) return 1;
  if (e >= 0.78) return 2;
  if (e >= 0.65) return 3;
  if (e >= 0.51) return 4;
  if (e >= 0.37) return 5;
  if (e >= 0.24) return 6;
  if (e >= 0.14) return 7;
  return 8;
}
vec3 windColorAt(int idx, vec4 C[9]) {
  if (idx <= 0) return C[0].rgb;
  if (idx == 1) return C[1].rgb;
  if (idx == 2) return C[2].rgb;
  if (idx == 3) return C[3].rgb;
  if (idx == 4) return C[4].rgb;
  if (idx == 5) return C[5].rgb;
  if (idx == 6) return C[6].rgb;
  if (idx == 7) return C[7].rgb;
  return C[8].rgb;
}
vec4 shadeLuminousSpirit(float energy, float emitStrength, vec4 C[9], vec3 glowMid, vec3 glowDeep) {
  if (energy <= 0.07) return vec4(0.0);
  if (energy < 0.28) {
    float f = (energy - 0.07) / 0.21;
    vec3 lCol = f > 0.55 ? glowMid : glowDeep;
    return vec4(lCol * (f * f * 0.38 * emitStrength), 0.0);
  }
  float norm = clamp((energy - 0.28) / 0.78, 0.0, 1.05);
  int idx = windEnergyIdx(norm * 1.04);
  vec3 c = windColorAt(idx, C);
  float bright = clamp((energy - 0.26) / 0.78, 0.0, 1.0);
  vec3 lCol = windColorAt(max(1, min(7, idx)), C);
  float k = (0.12 + 0.76 * bright * bright) * emitStrength;
  return vec4(c + lCol * (k * 0.30), 1.0);
}
`;

const WIND_SHADERS = {
  // Mode 0: drawAeroMistField, Mode 1: drawAeroMistLoop, Mode 2: drawGroundDraftPool
  mistFS: `#version 300 es
precision highp float;
out vec4 fragColor;
uniform vec2 u_origin;
uniform float u_flipX;
uniform int u_mode;
uniform int u_seed;
uniform float u_time;
uniform vec4 u_p0;
uniform vec4 u_p1;
uniform vec3 u_glowCore;
uniform vec3 u_glowMist;
uniform vec3 u_glowDeep;
${GLSL_WIND_COMMON}
void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = vec2((pix.x - u_origin.x) * u_flipX, pix.y - u_origin.y);
  float nx = (p.x - u_p0.x) / max(1.0, u_p0.z);
  float ny = (p.y - u_p0.y) / max(1.0, u_p0.w);
  float d2 = nx * nx + ny * ny;
  if (d2 >= 1.0) discard;
  float r = sqrt(d2);
  float falloff = 1.0 - r;
  if (u_mode == 2) {
    float k = falloff * falloff * u_p1.x;
    if (k < 0.005) discard;
    vec3 col = falloff > 0.58 ? u_glowCore : (falloff > 0.26 ? u_glowMist : u_glowDeep);
    fragColor = vec4(col * k, 0.0);
    return;
  }
  if (falloff < 0.08) discard;
  float wisp;
  if (u_mode == 0) {
    float ang = atan(ny, nx);
    float swirl = 0.5 + 0.5 * sin(ang * 2.0 - r * 5.2 + u_time * u_p1.y + float(u_seed));
    float n1 = noise2(p.x * 0.042 - u_time * 1.9, p.y * 0.068 + u_time * 0.55, u_seed + 19);
    wisp = clamp(0.42 + 0.32 * swirl + 0.28 * n1, 0.0, 1.0);
  } else {
    float phase = u_time;
    float scrollX = u_p1.y, scrollY = u_p1.z;
    int period = int(u_p1.w);
    int px = abs(scrollX) > 0.001 ? period : 0;
    int py = abs(scrollY) > 0.001 ? period : 0;
    float pa = phase * 6.283185307;
    float ox = cos(pa) * 0.42, oy = sin(pa) * 0.42;
    float sx = p.x * 0.045 + phase * scrollX;
    float sy = p.y * 0.062 + phase * scrollY;
    float n1 = tileNoise(sx + ox, sy + oy, px, py, u_seed + 19);
    float n2 = tileNoise(sx * 2.0 - oy, sy * 2.0 + ox, px * 2, py * 2, u_seed + 61);
    wisp = clamp(0.48 + 0.34 * n1 + 0.20 * n2, 0.0, 1.0);
  }
  float k = falloff * falloff * (0.28 + 0.78 * wisp) * u_p1.x;
  if (k < 0.012) discard;
  vec3 col = wisp > 0.66 ? u_glowCore : (wisp > 0.32 ? u_glowMist : u_glowDeep);
  fragColor = vec4(col * k, 0.0);
}`,

  // Instanced Integer-Snapped Pixel Line/Dot Shader (Ribbons, Needles, Leaves, Motes, Scours!)
  segVS: `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad;
layout(location = 1) in vec4 a_seg;     // ax, ay, bx, by (local)
layout(location = 2) in vec4 a_colRad;  // r, g, b, radius
layout(location = 3) in vec4 a_bounds;  // minX, maxX, minY, maxY

uniform vec2 u_origin;
uniform float u_flipX;

out vec4 v_seg;
out vec4 v_colRad;
out vec4 v_bounds;

void main() {
  v_seg = a_seg;
  v_colRad = a_colRad;
  v_bounds = a_bounds;
  float pad = max(1.0, a_colRad.w) + 1.5;
  float minX = min(a_seg.x, a_seg.z) - pad;
  float maxX = max(a_seg.x, a_seg.z) + pad;
  float minY = min(a_seg.y, a_seg.w) - pad;
  float maxY = max(a_seg.y, a_seg.w) + pad;
  vec2 loc = vec2(mix(minX, maxX, a_quad.x * 0.5 + 0.5), mix(minY, maxY, a_quad.y * 0.5 + 0.5));
  vec2 px = vec2(u_origin.x + loc.x * u_flipX, u_origin.y + loc.y);
  vec2 ndc = vec2((px.x / 480.0) * 2.0 - 1.0, 1.0 - (px.y / 270.0) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}`,

  segFS: `#version 300 es
precision highp float;
in vec4 v_seg;
in vec4 v_colRad;
in vec4 v_bounds;
out vec4 fragColor;

uniform vec2 u_origin;
uniform float u_flipX;

void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = vec2((pix.x - u_origin.x) * u_flipX, pix.y - u_origin.y);
  if (p.x < v_bounds.x || p.x > v_bounds.y || p.y < v_bounds.z || p.y > v_bounds.w) discard;
  vec2 a = v_seg.xy, b = v_seg.zw;
  vec2 pa = p - a, ba = b - a;
  float denom = dot(ba, ba);
  float h = denom > 0.0001 ? clamp(dot(pa, ba) / denom, 0.0, 1.0) : 0.0;
  if (length(pa - ba * h) > max(0.51, v_colRad.w)) discard;
  fragColor = vec4(v_colRad.rgb, 1.0);
}`,

  // Mega Unified Pure-GPU Outline-Free Wind Field Shader (Premultiplied Alpha: Solid + Additive Feather!)
  fieldFS: `#version 300 es
precision highp float;
out vec4 fragColor;

uniform int u_mode;
uniform int u_seed;
uniform vec2 u_origin;
uniform float u_flipX;
uniform float u_time;
uniform vec4 u_p0;
uniform vec4 u_p1;
uniform vec4 u_p2;
uniform vec4 u_p3;
uniform vec4 u_C[9];
uniform vec3 u_glowCore;
uniform vec3 u_glowMist;
uniform vec3 u_glowDeep;
${GLSL_WIND_COMMON}

vec3 evalFunnelWallGL(float theta, float vPersp, float uAbs, float t, int S, float spinRate, float shredK, bool isFront) {
  float crownWave = 0.84 + 0.13 * sin(theta * 2.0 - t * spinRate * 0.85 + float(S) * 0.1) + 0.07 * cos(theta * 3.0 + t * spinRate * 0.55);
  float topFade = 1.0 - smoothstep(crownWave - 0.18, crownWave + 0.04, vPersp);
  if (topFade <= 0.03) return vec3(-1.0);
  float warp = noise2(theta * 1.45 - t * 3.6 + vPersp * 2.4, vPersp * 4.8 - t * 2.8, S + (isFront ? 11 : 43)) * 1.25;
  float twist = 6.8 + 2.4 * vPersp;
  float phaseA = theta * 2.0 - vPersp * twist + t * spinRate + warp;
  float phaseB = theta * 3.0 - vPersp * (twist * 1.35) + t * (spinRate * 1.18) + 2.1 + warp * 0.6;
  float bandA = smoothstep(-0.08, 0.80, sin(phaseA));
  float bandB = smoothstep(0.18, 0.90, sin(phaseB)) * 0.64;
  float stria = 0.5 + 0.5 * sin(phaseA * 3.0 + vPersp * 9.5 + warp * 1.5);
  float ribbon = max(bandA, bandB) * (0.70 + 0.34 * stria);
  float sideSoft = 1.0 - smoothstep(0.76, 1.02, uAbs);
  float shredCut = shredK * (0.85 - vPersp * 0.28);
  float threshold = 0.28 + (1.0 - uAbs) * 0.09 + shredCut;
  float density = (ribbon - threshold) * topFade * (0.25 + 0.75 * sideSoft);
  if (density <= 0.015) return vec3(-1.0);
  float crestCos = clamp(cos(phaseA - 0.62), 0.0, 1.0);
  float razorCrest = pow(crestCos, 8.5) * bandA * topFade * sideSoft;
  float softCrest = pow(crestCos, 2.8) * bandA * topFade;
  float energy = isFront ? (0.20 + clamp(density * 0.48, 0.0, 0.38) + softCrest * 0.16 + razorCrest * 0.30) : (0.12 + clamp(density * 0.24, 0.0, 0.20));
  return vec3(density, energy, razorCrest);
}

void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = vec2((pix.x - u_origin.x) * u_flipX, pix.y - u_origin.y);
  float x = p.x, y = p.y, t = u_time;
  int S = u_seed;

  if (u_mode == 0) {
    // drawWindShearSlash (CK_WIND_SET_LIB): p0=(x0,y0,ux,uy), p1=(len,bow,maxW,head), p2=(tail,fade,0,0)
    float rx = x - u_p0.x, ry = y - u_p0.y;
    float ux = u_p0.z, uy = u_p0.w, nx = -uy, ny = ux;
    float s = (rx * ux + ry * uy) / max(1.0, u_p1.x);
    if (s < u_p2.x || s > u_p1.w) discard;
    float bow = u_p1.y, maxW = u_p1.z, fade = u_p2.y;
    float bowSign = bow >= 0.0 ? 1.0 : -1.0;
    float d = (sin(s * 3.14159265) * bow - (rx * nx + ry * ny)) * bowSign;
    if (d < -1.6 || d > maxW * 1.35) discard;
    float f = (s - u_p2.x) / max(0.04, u_p1.w - u_p2.x);
    float taper = pow(max(0.0, sin(f * 3.14159265)), 0.68) * (0.44 + 0.56 * f);
    float localW = maxW * taper * (0.64 + 0.36 * fade);
    if (localW < 0.8 || d > localW * 1.25) discard;
    float v = clamp(d / max(0.8, localW), -0.20, 1.25);
    float stria = 0.5 + 0.5 * sin(v * 15.0 - s * 10.0 + float(S));
    float n = 0.5 + 0.5 * noise2(s * 12.0 - t * 14.0, v * 3.0, S + 7);
    float wake = stria * 0.55 + n * 0.45;
    if (v < 0.0 || v > 0.74) {
      float feather = v < 0.0 ? clamp(1.0 + v / 0.20, 0.0, 1.0) : clamp(1.0 - (v - 0.74) / 0.51, 0.0, 1.0);
      if (feather * wake > 0.22) { fragColor = vec4(u_glowMist * (0.14 * feather * fade), 0.0); return; }
      discard;
    }
    if (v > 0.26 && wake < mix(0.22, 0.72, (v - 0.26) / 0.48) + (1.0 - fade) * 0.22) {
      fragColor = vec4(u_glowMist * (0.09 * fade), 0.0); return;
    }
    float energy = v < 0.11 ? (f > 0.40 ? 0.96 : 0.84)
      : v < 0.28 ? mix(0.78, 0.56, (v - 0.11) / 0.17)
      : mix(0.52, 0.26, (v - 0.28) / 0.46) * (0.76 + 0.30 * stria);
    int idx = windIdx(clamp(energy * (0.66 + 0.36 * fade), 0.20, 0.99));
    vec3 c = windColorAt(idx, u_C);
    if (idx <= 3) {
      float k = (idx == 0 ? 0.26 : (idx == 1 ? 0.18 : 0.11)) * fade;
      c += windColorAt(max(1, idx), u_C) * (k * 0.35);
    }
    fragColor = vec4(c, 1.0); return;
  }
  else if (u_mode == 1) {
    // drawChronoVelocityRing (haste-tailwind): p0=(cx,cy,rx,ry), p1=(tilt,bandW,intensity,0)
    float ct = cos(u_p1.x), st = sin(u_p1.x);
    float dx = x - u_p0.x, dy = y - u_p0.y;
    float nx = (dx * ct + dy * st) / max(1.0, u_p0.z);
    float ny = (-dx * st + dy * ct) / max(1.0, u_p0.w);
    float r = length(vec2(nx, ny));
    float radialPx = (r - 1.0) * min(u_p0.z, u_p0.w * 2.1);
    float bandW = u_p1.y, inten = u_p1.z;
    if (abs(radialPx) > bandW * 1.65) discard;
    float ang = atan(ny, nx);
    float frontF = ny >= 0.0 ? 1.0 : 0.64;
    float dash = 0.5 + 0.5 * sin(ang * 4.0 - t * 24.0 + float(S));
    float fine = anisoWindNoise(ang * 4.5, radialPx * 0.45, t, S + 11, 14.0);
    float localW = bandW * (0.58 + 0.42 * dash) * (0.82 + 0.18 * frontF);
    float dNorm = abs(radialPx) / max(1.2, localW);
    if (dNorm > 1.45) discard;
    float e = exp(-dNorm * dNorm * 2.1) * (0.48 + 0.52 * fine) * (0.68 + 0.32 * dash) * frontF * inten;
    if (e < 0.10) discard;
    if (e < 0.24) { fragColor = vec4(u_glowMist * (e * 0.68), 0.0); return; }
    int idx = windIdx(clamp(e * 1.05, 0.20, 0.99));
    vec3 c = windColorAt(idx, u_C);
    if (idx <= 3) {
      vec3 lc = idx <= 1 ? u_glowCore : u_glowMist;
      c += lc * ((idx == 0 ? 0.36 : (idx == 1 ? 0.26 : 0.16)) * inten * 0.35);
    }
    fragColor = vec4(c, 1.0); return;
  }
  else if (u_mode == 2 || u_mode == 3) {
    // Mode 2: drawSpeedChevron (haste-tailwind); Mode 3: drawMiniUpChevron (buff-haste)
    // p0=(cx, apexY, halfW, dropH), p1=(thick, lifeOrEnv, phaseOr0, 0)
    float ax = abs((x - u_p0.x) / max(1.0, u_p0.z));
    if (ax > 1.05) discard;
    float spineY = u_p0.y + pow(ax, u_mode == 2 ? 1.32 : 1.25) * u_p0.w;
    float dy = y - spineY, thick = u_p1.x, env = u_p1.y;
    if (dy < -thick * 0.65 || dy > thick * 2.15) discard;
    float wingTaper = smoothstep(1.04, u_mode == 2 ? 0.18 : 0.16, ax);
    float localT = thick * (u_mode == 2 ? (0.48 + 0.52 * wingTaper) : (0.55 + 0.45 * wingTaper));
    if (localT < 0.7) discard;
    float v = dy / localT;
    if (v < -0.55 || v > (u_mode == 2 ? 1.85 : 1.65)) discard;
    float prof = v < 0.0 ? clamp(1.0 + v / (u_mode == 2 ? 0.52 : 0.55), 0.0, 1.0) : exp(-v * v * (u_mode == 2 ? 1.15 : 1.2));
    float e;
    if (u_mode == 2) {
      float n = noise2(x * 0.16, y * 0.14 + t * 14.0, S + 29);
      float stria = 0.5 + 0.5 * sin(ax * 12.0 - t * 18.0 + n * 2.2);
      e = (prof * (0.64 + 0.36 * stria) + exp(-ax * ax * 7.0) * 0.28 * prof) * wingTaper * env;
      if (e < 0.12) discard;
      if (e < 0.28 || v > 1.15) { fragColor = vec4(u_glowMist * (e * 0.55), 0.0); return; }
      int idx = windIdx(clamp(e * 1.06, 0.22, 0.99));
      vec3 c = windColorAt(idx, u_C);
      if (idx <= 3) c += (idx <= 1 ? u_glowCore : u_glowMist) * ((idx == 0 ? 0.34 : (idx == 1 ? 0.24 : 0.14)) * env * 0.35);
      fragColor = vec4(c, 1.0); return;
    } else {
      float n = anisoWindNoiseLoop(ax * 3.0, v * 1.5, u_p1.z, S, -4.0, 0.0, 8);
      e = prof * (0.68 + 0.32 * n) * wingTaper * env;
      if (e < 0.14) discard;
      if (e < 0.30) { fragColor = vec4(u_glowMist * (e * 0.50), 0.0); return; }
      int idx = windIdx(clamp(e * 0.96, 0.22, 0.96));
      vec3 c = windColorAt(idx, u_C);
      if (idx <= 3) c += u_glowCore * (0.18 * env * 0.35);
      fragColor = vec4(c, 1.0); return;
    }
  }
  else if (u_mode == 4) {
    // aero-maelstrom 3D hollow wind cyclone: p0=(curH, widthScale, spinRate, shredK), p1=(wb, funnelVis, igniteFlash, ruptureFlash), p2=(pinchK, 0, 0, 0)
    float curH = max(1.0, u_p0.x), widthScale = u_p0.y, spinRate = u_p0.z, shredK = u_p0.w;
    float wb = u_p1.x, funnelVis = u_p1.y, igniteFlash = u_p1.z, ruptureFlash = u_p1.w, pinchK = u_p2.x;
    float v = -y / curH;
    if (v < -0.09 || v > 1.04) discard;
    float vc = clamp(v, 0.0, 1.0);
    float sway = (sin(vc * 3.3 - t * 6.4 + float(S) * 0.1) * (2.5 + vc * 7.5) + cos(vc * 5.1 - t * 9.6 + float(S) * 0.23) * (1.8 * vc * vc)) * (1.0 - shredK * 0.35);
    float dx = x - sway;
    float gustRipple = 1.0 + 0.09 * sin(vc * 7.2 - t * 11.5 + float(S)) + 0.05 * cos(vc * 11.0 + t * 8.2);
    float localR = (15.5 + 20.0 * exp(-max(0.0, vc) * 7.8) + 35.0 * pow(clamp((vc - 0.18) / 0.82, 0.0, 1.0), 1.48)) * widthScale * gustRipple * (0.95 + 0.05 * wb);
    if (localR < 2.0) discard;
    float u = dx / localR, uAbs = abs(u);
    if (uAbs > 1.15) discard;
    float footDepth = sqrt(max(0.0, 1.0 - min(1.0, u * u))) * 11.0;
    float footMask = y > footDepth * 0.25 ? clamp(1.0 - pow((y - footDepth * 0.25) / 10.0, 2.0), 0.0, 1.0) : 1.0;
    if (footMask <= 0.04) discard;
    if (uAbs > 0.995) {
      float wN = 0.5 + 0.5 * noise2(u * 3.8 + vc * 5.2 - t * 4.5, vc * 7.5 - t * 3.2, S + 79);
      float wCut = mix(0.48, 0.90, (uAbs - 0.995) / 0.155) + shredK * 0.42;
      if (wN < wCut) discard;
      float k = clamp((wN - wCut) * 0.72 * footMask * (1.0 - smoothstep(0.76, 0.98, vc)) * funnelVis, 0.0, 0.20);
      if (k > 0.03) { fragColor = vec4(u_glowMist * k, 0.0); return; }
      discard;
    }
    float cosT = sqrt(max(0.0, 1.0 - u * u));
    float perspShift = 0.082 * cosT * (localR / max(42.0, curH));
    float thetaFront = asin(clamp(u, -1.0, 1.0));
    vec3 chosen = evalFunnelWallGL(thetaFront, vc + perspShift, uAbs, t, S, spinRate, shredK, true);
    bool isFront = true;
    if (chosen.x < 0.0) {
      chosen = evalFunnelWallGL(3.14159265 - thetaFront, vc - perspShift, uAbs, t, S, spinRate, shredK, false);
      isFront = false;
    }
    if (chosen.x < 0.0) discard;
    if (chosen.x < 0.11) {
      float fK = clamp((chosen.x / 0.11) * (isFront ? 0.15 : 0.08) * footMask * funnelVis, 0.0, 0.16);
      if (fK > 0.025) { fragColor = vec4((isFront ? u_glowMist : u_glowDeep) * fK, 0.0); return; }
      discard;
    }
    float peakE = chosen.y * footMask * (0.84 + 0.16 * funnelVis) + (isFront ? (igniteFlash * 0.06 + ruptureFlash * 0.09 + pinchK * 0.06) : 0.0);
    int idx = windIdx(clamp(peakE, 0.10, 0.99));
    vec3 c = windColorAt(idx, u_C);
    if (isFront && idx <= 4) {
      float hot = clamp((peakE - 0.44) / 0.56, 0.0, 1.0);
      c += windColorAt(max(1, idx), u_C) * ((0.03 + 0.15 * hot * hot + 0.09 * chosen.z) * funnelVis * 0.35);
    }
    fragColor = vec4(c, 1.0); return;
  }
  else if (u_mode == 5) {
    // zephyr-lance supersonic wind-lance + 3 Mach cones: p0=(headX, tailX, coneScale, vis)
    float headX = u_p0.x, tailX = u_p0.y, coneScale = u_p0.z, vis = u_p0.w;
    float lanceLen = max(18.0, headX - tailX);
    float distBack = headX - x;
    if (distBack < -2.0 || distBack > lanceLen + 6.0) discard;
    float u = clamp(distBack / lanceLen, 0.0, 1.0), ay = abs(y);
    float coreHalfW = (u < 0.14 ? mix(0.8, 7.2, u / 0.14) : mix(7.2, 1.4, (u - 0.14) / 0.86)) * coneScale;
    float bestE = 0.0;
    bool isHotEdge = false;
    if (ay <= coreHalfW * 1.15 && distBack >= 0.0 && distBack <= lanceLen) {
      float yn = y / max(1.0, coreHalfW), ynAbs = abs(yn);
      if (ynAbs <= 1.0) {
        float spiral = 0.5 + 0.5 * sin(distBack * 0.28 - t * 24.0 + asin(clamp(yn, -1.0, 1.0)) * 2.0);
        float noseBoost = exp(-u * 6.5) * 0.34;
        float spine = exp(-ynAbs * ynAbs * 6.5) * (1.0 - u * 0.72);
        float e = (0.22 + 0.38 * spiral + 0.24 * spine + noseBoost) * (1.0 - smoothstep(0.68, 1.0, u)) * vis;
        if (e > bestE) { bestE = e; isHotEdge = spine > 0.55 || noseBoost > 0.20; }
      }
    }
    for (int ci = 0; ci < 3; ci++) {
      float fci = float(ci);
      float cd = distBack - fci * 28.0 * coneScale;
      float coneLen = (44.0 + fci * 10.0) * coneScale;
      if (cd < 0.0 || cd > coneLen) continue;
      float cu = cd / coneLen;
      float outerR = (3.5 + cu * (19.0 + fci * 7.5)) * coneScale;
      if (ay > outerR + 1.5) continue;
      float shellThick = mix(2.8, 7.2, cu) * coneScale;
      if (ay < max(0.0, outerR - shellThick) * 0.72) continue;
      float yn = clamp(y / max(1.0, outerR), -1.0, 1.0);
      float edgeProx = clamp(1.0 - abs(ay - (outerR - shellThick * 0.35)) / max(1.2, shellThick * 0.65), 0.0, 1.0);
      if (edgeProx <= 0.04) continue;
      float n = 0.5 + 0.5 * noise2(cd * 0.14 - t * 14.0 + fci * 4.3, y * 0.22, S + 17 + ci * 13);
      float shellVal = edgeProx * (0.62 + 0.44 * n) - smoothstep(0.56, 1.0, cu) * 0.65;
      if (shellVal <= 0.06) continue;
      float lipFlash = exp(-cu * 5.2) * 0.32 * (ci == 0 ? 1.15 : 0.85);
      float rimSharp = smoothstep(0.74, 0.98, abs(yn)) * 0.18;
      float coneE = (0.16 + clamp(shellVal * 0.54, 0.0, 0.46) + lipFlash + rimSharp) * (1.0 - fci * 0.12) * vis;
      if (coneE > bestE) { bestE = coneE; isHotEdge = lipFlash > 0.16 || rimSharp > 0.12; }
    }
    if (bestE <= 0.08) discard;
    if (bestE < 0.16) { fragColor = vec4(u_glowMist * (clamp((bestE - 0.08) * 1.4, 0.0, 0.12) * vis), 0.0); return; }
    int idx = windIdx(clamp(bestE, 0.14, 0.99));
    vec3 c = windColorAt(idx, u_C);
    if (idx <= 4) {
      float hot = clamp((bestE - 0.42) / 0.58, 0.0, 1.0);
      c += windColorAt(max(1, idx), u_C) * ((0.03 + (isHotEdge ? 0.18 : 0.10) * hot * hot) * vis * 0.35);
    }
    fragColor = vec4(c, 1.0); return;
  }
  else if (u_mode == 6) {
    // squall-surge breaking storm-front gale wave: p0=(frontX, waveH, breakK, vis), p1=(tailSpan, 0, 0, 0)
    float frontX = u_p0.x, waveH = max(12.0, u_p0.y), breakK = u_p0.z, vis = u_p0.w, tailSpan = u_p1.x;
    float hNorm = -y / waveH;
    if (hNorm < -0.14 || hNorm > 1.16) discard;
    float curlLean = sin(clamp(hNorm, 0.0, 1.0) * 3.14159265 * 0.92) * 20.0 - pow(clamp(hNorm - 0.65, 0.0, 0.5) / 0.35, 1.8) * 14.0;
    float behind = (frontX + curlLean) - x;
    if (behind < -3.0 || behind > tailSpan) discard;
    float hdx = (x - (frontX + 8.0)) / 24.0, hdy = (y + waveH * 0.42) / (waveH * 0.38);
    float hollowD2 = hdx * hdx + hdy * hdy;
    if (hollowD2 < 0.76 && behind < 18.0 && hNorm < 0.78) discard;
    float uBack = clamp(behind / tailSpan, 0.0, 1.0);
    float backCeil = (1.02 - pow(uBack, 0.72) * 0.88) * (1.0 + 0.08 * sin(uBack * 9.0 - t * 11.0));
    if (hNorm > backCeil + 0.08) discard;
    float n = 0.5 + 0.5 * noise2(x * 0.065 - t * 9.5 + hNorm * 1.8, y * 0.15 + uBack * 3.2, S + 23);
    float stria = 0.5 + 0.5 * sin((hNorm * 14.0 - uBack * 7.5 - t * 12.0) + n * 2.2);
    float topSoft = 1.0 - smoothstep(backCeil - 0.16, backCeil + 0.06, hNorm);
    float footSoft = y > 0.0 ? clamp(1.0 - pow(y / 11.0, 2.0), 0.0, 1.0) : 1.0;
    float density = (0.48 + 0.52 * stria) * (0.62 + 0.44 * n) * topSoft * footSoft * (0.35 + 0.65 * (1.0 - smoothstep(0.18, 0.96, uBack)));
    float cut = 0.24 + uBack * 0.34 + breakK * 0.48;
    if (density < cut) discard;
    if (density - cut < 0.07) { fragColor = vec4(u_glowMist * (clamp(((density - cut) / 0.07) * 0.14, 0.0, 0.14) * vis), 0.0); return; }
    float leadMask = exp(-max(0.0, behind) / 11.0) * smoothstep(0.18, 0.95, hNorm);
    float lipCrest = exp(-max(0.0, behind) / 5.5) * smoothstep(0.58, 0.96, hNorm) * (1.0 - smoothstep(0.96, 1.12, hNorm));
    float shadowUnder = hollowD2 < 1.35 && hNorm < 0.72 ? 0.58 : 1.0;
    float energy = (0.16 + clamp((density - cut) * 1.05, 0.0, 0.42) + leadMask * 0.20 + lipCrest * 0.30) * shadowUnder * (0.78 + 0.22 * vis);
    int idx = windIdx(clamp(energy, 0.12, 0.99));
    vec3 c = windColorAt(idx, u_C);
    if (idx <= 4) {
      float hot = clamp((energy - 0.44) / 0.56, 0.0, 1.0);
      c += windColorAt(max(1, idx), u_C) * ((0.03 + 0.15 * hot * hot + 0.09 * lipCrest) * vis * 0.35);
    }
    fragColor = vec4(c, 1.0); return;
  }
  else if (u_mode == 7) {
    // skybreak-downdraft shaft: p0=(topY, botY, halfW, vis), p1=(slamFlash, 0, 0, 0)
    float topY = u_p0.x, botY = u_p0.y, halfW = u_p0.z, vis = u_p0.w, slamFlash = u_p1.x;
    float v = (y - topY) / max(20.0, botY - topY);
    if (v < -0.06 || v > 1.08) discard;
    float localR = halfW * (1.0 + 0.62 * exp(-max(0.0, v) * 6.5)) * (1.0 + 1.15 * pow(clamp((v - 0.72) / 0.28, 0.0, 1.0), 2.1));
    float u = abs(x) / max(1.0, localR);
    if (u > 1.12) discard;
    float n = 0.5 + 0.5 * noise2(x * 0.14, y * 0.055 - t * 14.5, S + 31);
    float stria = 0.5 + 0.5 * sin(x * 0.62 + n * 2.4);
    float collarWave = pow(0.5 + 0.5 * sin(v * 11.0 - t * 18.0 + u * 2.4), 4.0) * smoothstep(0.12, 0.92, v);
    float density = (0.42 + 0.44 * stria + 0.34 * collarWave) * smoothstep(-0.04, 0.16, v) * (1.0 - smoothstep(0.92, 1.08, v)) * (1.0 - smoothstep(0.68, 1.10, u - (n - 0.5) * 0.24));
    if (density < 0.20) discard;
    if (density < 0.27) { fragColor = vec4(u_glowMist * (clamp(((density - 0.20) / 0.07) * 0.14, 0.0, 0.14) * vis), 0.0); return; }
    float energy = (0.16 + clamp((density - 0.18) * 0.66, 0.0, 0.40) + collarWave * 0.22 + slamFlash * 0.10) * (0.76 + 0.24 * vis);
    int idx = windIdx(clamp(energy, 0.12, 0.99));
    vec3 c = windColorAt(idx, u_C);
    if (idx <= 4) {
      float hot = clamp((energy - 0.44) / 0.56, 0.0, 1.0);
      c += windColorAt(max(1, idx), u_C) * ((0.03 + 0.15 * hot * hot) * vis * 0.35);
    }
    fragColor = vec4(c, 1.0); return;
  }
  else if (u_mode == 8 || u_mode == 13) {
    // Mode 8: drawCrescentGaleWave (gale-slice-cut); Mode 13: drawSweepingCrescentGale (squall-sweep)
    // p0=(cx, cy, rx, ry), p1=(tilt, a0, a1, maxThick), p2=(head, tail, fade, dir)
    float dx = x - u_p0.x, dy = y - u_p0.y, ct = cos(u_p1.x), st = sin(u_p1.x);
    float nx = (dx * ct + dy * st) / max(1.0, u_p0.z), ny = (-dx * st + dy * ct) / max(1.0, u_p0.w);
    float rNorm = length(vec2(nx, ny));
    if (rNorm < (u_mode == 8 ? 0.38 : 0.44) || rNorm > 1.18) discard;
    float a0 = u_p1.y, a1 = u_p1.z, lo = min(a0, a1), hi = max(a0, a1);
    float ang = atan(ny, nx);
    if (ang < lo - 3.14159265) ang += 6.283185307;
    if (ang > hi + 3.14159265) ang -= 6.283185307;
    if (ang < lo || ang > hi) discard;
    float s = (ang - a0) / (a1 - a0);
    if (s < u_p2.y || s > u_p2.x) discard;
    float f = (s - u_p2.y) / max(0.04, u_p2.x - u_p2.y), fade = u_p2.z;
    float avgR = (u_p0.z + u_p0.w) * 0.5;
    if (u_mode == 8) {
      float profile = pow(max(0.0, sin(f * 3.14159265)), 0.62) * (0.38 + 0.68 * f);
      float thickNorm = (u_p1.w / max(12.0, avgR)) * profile * (0.72 + 0.28 * fade);
      float dOuter = u_p2.w > 0.0 ? (1.02 - rNorm) : (rNorm - 0.96);
      if (dOuter < -0.04 || dOuter > thickNorm * 1.25) discard;
      float v = clamp(dOuter / max(0.015, thickNorm), -0.18, 1.25);
      float flow = anisoWindNoise(s * 14.0, v * 4.5, t, S, 11.0);
      float stria = 0.5 + 0.5 * sin(v * 18.0 - s * 14.0 + float(S));
      float wake = flow * 0.58 + stria * 0.42;
      if (v < 0.0 || v > 0.82) {
        float feather = v < 0.0 ? clamp(1.0 + v / 0.18, 0.0, 1.0) : clamp(1.0 - (v - 0.82) / 0.43, 0.0, 1.0);
        if (feather * wake > 0.20) { fragColor = vec4(u_glowMist * (0.24 * feather * fade), 0.0); return; }
        discard;
      }
      if (v > 0.34 && wake < mix(0.18, 0.72, (v - 0.34) / 0.48) + (1.0 - fade) * 0.20) {
        fragColor = vec4(u_glowDeep * (0.14 * fade), 0.0); return;
      }
      float energy = v < 0.14 ? (f > 0.35 ? 0.97 : 0.86)
        : v < 0.36 ? mix(0.80, 0.54, (v - 0.14) / 0.22) * (0.85 + 0.18 * stria)
        : mix(0.48, 0.14, (v - 0.36) / 0.46) * (0.72 + 0.36 * wake);
      int idx = windIdx(clamp(energy * (0.74 + 0.28 * fade), 0.10, 0.99));
      vec3 c = windColorAt(idx, u_C);
      if (idx <= 4) c += windColorAt(max(0, idx - 1), u_C) * ((idx == 0 ? 0.46 : (idx <= 2 ? 0.30 : 0.18)) * fade * 0.32);
      fragColor = vec4(c, 1.0); return;
    } else {
      float profile = pow(max(0.0, sin(f * 3.14159265)), 0.58) * (0.36 + 0.68 * f);
      float thickNorm = (u_p1.w / max(14.0, avgR)) * profile * (0.70 + 0.30 * fade);
      float dOuter = 1.02 - rNorm;
      if (dOuter < -0.05 || dOuter > thickNorm * 1.28) discard;
      float v = clamp(dOuter / max(0.016, thickNorm), -0.16, 1.28);
      float e = 0.0;
      if (v < 0.0) e = clamp((1.0 + v / 0.16) * 0.68 * fade, 0.0, 1.0);
      else if (v < 0.14) e = clamp((f > 0.34 ? 1.05 : 0.90) * (0.72 + 0.32 * fade), 0.0, 1.08);
      else {
        float turb = windTurbulence(s * 64.0, v * 28.0, t, S, 0.085, 0.135, -148.0, 22.0);
        float stria = 0.5 + 0.5 * sin(v * 16.0 - s * 13.0 + float(S));
        float wake = turb * 0.58 + stria * 0.42;
        if (v > 0.28 && wake < mix(0.18, 0.72, (v - 0.28) / 1.0) + (1.0 - fade) * 0.20) discard;
        float core = v < 0.36 ? mix(0.84, 0.52, (v - 0.14) / 0.22) : mix(0.48, 0.10, (v - 0.36) / 0.92) * (0.66 + 0.48 * wake);
        e = clamp(core * (0.70 + 0.34 * fade), 0.0, 1.08);
      }
      vec4 res = shadeLuminousSpirit(e, 0.56, u_C, u_glowMist, u_glowDeep);
      if (res.r + res.g + res.b + res.a <= 0.001) discard;
      fragColor = res; return;
    }
  }
  else if (u_mode == 9) {
    // drawMachChevron (hit-mach-pierce): p0=(apexX, len, spreadY, vis)
    float back = u_p0.x - x, len = max(6.0, u_p0.y), spreadY = u_p0.z, vis = u_p0.w;
    if (back < -1.0 || back > len) discard;
    float cu = clamp(back / len, 0.0, 1.0), ay = abs(y);
    float outerR = 2.0 + pow(cu, 0.78) * spreadY;
    float thick = mix(3.0, 8.2, cu) * (0.6 + 0.4 * vis);
    if (ay > outerR + 1.0 || ay < outerR - thick * 1.15) discard;
    float prox = clamp(1.0 - abs(ay - (outerR - thick * 0.35)) / max(1.2, thick * 0.65), 0.0, 1.0);
    float n = 0.5 + 0.5 * noise2(back * 0.16 - t * 18.0, y * 0.24, S + 17);
    float val = prox * (0.64 + 0.42 * n) - smoothstep(0.48, 1.0, cu) * 0.62;
    if (val <= 0.06) discard;
    if (val < 0.14) { fragColor = vec4(u_glowMist * (clamp(((val - 0.06) / 0.08) * 0.14, 0.0, 0.14) * vis), 0.0); return; }
    float energy = (0.18 + clamp(val * 0.54, 0.0, 0.44) + exp(-cu * 4.5) * 0.30) * vis;
    int idx = windIdx(clamp(energy, 0.14, 0.99));
    vec3 c = windColorAt(idx, u_C);
    if (idx <= 3) c += windColorAt(max(1, idx), u_C) * ((0.05 + 0.16 * (1.0 - cu)) * vis * 0.35);
    fragColor = vec4(c, 1.0); return;
  }
  else if (u_mode == 10) {
    // windbind-snare flat ground shockwave: p0=(cx, cy, rx, ry), p1=(bandW, intensity, 0, 0)
    float nx = (x - u_p0.x) / max(1.0, u_p0.z), ny = (y - u_p0.y) / max(1.0, u_p0.w);
    float radialPx = (length(vec2(nx, ny)) - 1.0) * min(u_p0.z, u_p0.w * 2.6);
    float bandW = u_p1.x, inten = u_p1.y;
    if (radialPx > bandW * 0.75 || radialPx < -bandW * 2.15) discard;
    float ang = atan(ny, nx), frontK = ny >= 0.0 ? 1.0 : 0.62;
    float turb = windTurbulence(ang * 18.0, radialPx * 1.8, t, S + 13, 0.09, 0.14, -120.0, 45.0);
    float radialProf = radialPx >= 0.0 ? exp(-pow(radialPx / (bandW * 0.36), 2.0)) : exp(-pow(-radialPx / (bandW * 1.15), 1.65));
    float spokes = 0.55 + 0.45 * sin(ang * 8.0 - t * 14.0 + turb * 3.0);
    float lipBoost = exp(-pow(radialPx / (bandW * 0.24), 2.0)) * 0.36;
    float e = (radialProf * (0.42 + 0.64 * turb) * spokes + lipBoost) * frontK * inten;
    if (e < 0.09) discard;
    vec4 res = shadeLuminousSpirit(clamp(e * 1.06, 0.0, 1.08), 0.58, u_C, u_glowMist, u_glowDeep);
    if (res.r + res.g + res.b + res.a <= 0.001) discard;
    fragColor = res; return;
  }
  else if (u_mode == 11) {
    // windbind-snare downdraft pillar: p0=(topY, botY, baseR, surgeK), p1=(fade, 0, 0, 0)
    float topY = u_p0.x, botY = u_p0.y, baseR = u_p0.z, surgeK = u_p0.w, fade = u_p1.x;
    float v = clamp((botY - y) / max(10.0, botY - topY), -0.05, 1.05);
    if (v < -0.04 || v > 1.03) discard;
    float localR = baseR * (0.78 + pow(max(0.0, v), 1.75) * 0.78 + exp(-max(0.0, v) * 9.0) * (0.48 + 0.34 * surgeK));
    float invR = 1.0 / max(2.0, localR);
    float sway = sin(v * 4.5 + t * 14.0 + float(S)) * (1.4 + v * 2.8);
    float envY = (1.0 - smoothstep(0.76, 1.02, v)) * (y > botY ? clamp(1.0 - (y - botY) / 6.0, 0.0, 1.0) : 1.0) * fade;
    if (envY <= 0.04) discard;
    float dx = x - sway, rNorm = abs(dx) * invR;
    if (rNorm > 1.38) discard;
    float cylCos = clamp(dx * invR, -1.0, 1.0);
    float turb = windTurbulence(dx * 1.15, y * 0.55, t, S + 19, 0.11, 0.065, -24.0, -225.0);
    float helix = pow(0.5 + 0.5 * sin(v * 15.0 + t * 22.0 + float(S) + cylCos * 2.6), 2.1);
    float downStreak = pow(0.5 + 0.5 * sin(dx * 0.52 + turb * 3.0), 2.4);
    float radial = 1.0 - smoothstep(0.35, 1.28, rNorm - (turb - 0.42) * 0.48);
    float spine = exp(-rNorm * rNorm * 4.8) * (0.42 + 0.36 * surgeK);
    float e = (radial * (0.24 + 0.76 * helix) * (0.52 + 0.48 * downStreak) * (0.58 + 0.54 * turb) + spine * (0.65 + 0.35 * turb)) * envY * (0.96 + 0.24 * surgeK);
    if (e < 0.09) discard;
    vec4 res = shadeLuminousSpirit(clamp(e, 0.0, 1.08), 0.58, u_C, u_glowMist, u_glowDeep);
    if (res.r + res.g + res.b + res.a <= 0.001) discard;
    fragColor = res; return;
  }
  else if (u_mode == 12) {
    // debuff-slow seamless looping floor seal: p0=(cy, rx, ry, bandW), p1=(phase, breath, 0, 0)
    float nx = x / max(1.0, u_p0.y), ny = (y - u_p0.x) / max(1.0, u_p0.z);
    float radialPx = (length(vec2(nx, ny)) - 1.0) * min(u_p0.y, u_p0.z * 2.4);
    float bandW = u_p0.w, phase = u_p1.x, breath = u_p1.y;
    if (abs(radialPx) > bandW * 1.5) discard;
    float ang = atan(ny, nx), frontK = ny >= 0.0 ? 1.0 : 0.54;
    float wave = 0.5 + 0.5 * sin(ang * 3.0 - phase * 6.283185307 + float(S));
    float turb = windTurbulenceLoop(ang * 3.5, radialPx * 1.6, phase, S + 13, 0.14, 0.18, -4.0, 0.0, 12);
    float dNorm = abs(radialPx) / max(1.2, bandW * (0.62 + 0.38 * wave));
    if (dNorm > 1.35) discard;
    float e = exp(-dNorm * dNorm * 2.0) * (0.36 + 0.64 * turb) * (0.66 + 0.34 * wave) * frontK * 0.78 * breath;
    if (e < 0.09) discard;
    vec4 res = shadeLuminousSpirit(clamp(e, 0.0, 0.94), 0.48, u_C, u_glowMist, u_glowDeep);
    if (res.r + res.g + res.b + res.a <= 0.001) discard;
    fragColor = res; return;
  }
  else if (u_mode == 14) {
    // squall-sweep shear blade: p0=(x0, y0, ux, uy), p1=(len, bow, maxW, head), p2=(tail, fade, 0, 0)
    float rx = x - u_p0.x, ry = y - u_p0.y, ux = u_p0.z, uy = u_p0.w, nx = -uy, ny = ux;
    float s = (rx * ux + ry * uy) / max(1.0, u_p1.x);
    if (s < u_p2.x || s > u_p1.w) discard;
    float bow = u_p1.y, maxW = u_p1.z, fade = u_p2.y, bowSign = bow >= 0.0 ? 1.0 : -1.0;
    float d = (sin(s * 3.14159265) * bow - (rx * nx + ry * ny)) * bowSign;
    if (d < -1.5 || d > maxW * 1.30) discard;
    float f = (s - u_p2.x) / max(0.04, u_p1.w - u_p2.x);
    float localW = maxW * pow(max(0.0, sin(f * 3.14159265)), 0.62) * (0.40 + 0.60 * f) * (0.68 + 0.32 * fade);
    if (localW < 0.9 || d > localW * 1.24) discard;
    float v = clamp(d / max(0.9, localW), -0.15, 1.24);
    float e = 0.0;
    if (v < 0.0) e = clamp((1.0 + v / 0.15) * 0.72 * fade, 0.0, 1.0);
    else if (v < 0.14) e = clamp((f > 0.35 ? 1.05 : 0.90) * (0.70 + 0.32 * fade), 0.0, 1.08);
    else {
      float turb = windTurbulence(s * 72.0, v * 24.0, t, S, 0.085, 0.14, -155.0, 20.0);
      float stria = 0.5 + 0.5 * sin(v * 14.0 - s * 11.0 + float(S));
      float wake = turb * 0.62 + stria * 0.38;
      if (v > 0.24 && wake < mix(0.18, 0.68, (v - 0.24) / 1.0) + (1.0 - fade) * 0.20) discard;
      float core = v < 0.36 ? mix(0.84, 0.52, (v - 0.14) / 0.22) : mix(0.48, 0.12, (v - 0.36) / 0.88) * (0.68 + 0.44 * wake);
      e = clamp(core * (0.70 + 0.34 * fade), 0.0, 1.08);
    }
    vec4 res = shadeLuminousSpirit(e, 0.56, u_C, u_glowMist, u_glowDeep);
    if (res.r + res.g + res.b + res.a <= 0.001) discard;
    fragColor = res; return;
  }
  else if (u_mode == 15) {
    // squall-sweep leaning helical vortex: p0=(cx, baseY, h, rBase), p1=(shiftX, fade, 0, 0)
    float cx = u_p0.x, baseY = u_p0.y, h = max(8.0, u_p0.z), rBase = u_p0.w, shiftX = u_p1.x, fade = u_p1.y;
    float v = clamp((baseY - y) / h, -0.06, 1.06);
    if (v < -0.05 || v > 1.03) discard;
    float sway = shiftX - v * 15.0 + sin(v * 4.4 - t * 12.5 + float(S)) * (2.2 + v * 4.4);
    float localR = rBase * (0.28 + exp(-max(0.0, v) * 8.0) * 0.22 + pow(max(0.0, v), 1.15) * 1.48);
    float invR = 1.0 / max(2.0, localR);
    float topFoot = (1.0 - smoothstep(0.74, 1.03, v)) * (y > baseY ? clamp(1.0 - (y - baseY) / 5.5, 0.0, 1.0) : 1.0) * fade * 1.08;
    if (topFoot <= 0.05) discard;
    float dx = x - (cx + sway), rNorm = abs(dx) * invR;
    if (rNorm > 1.34) discard;
    float cylCos = clamp(dx * invR, -1.0, 1.0);
    float spBase = v * 16.5 - t * 20.5 + float(S);
    float band1 = pow(0.5 + 0.5 * sin(spBase + cylCos * 2.7), 1.95);
    float band2 = pow(0.5 + 0.5 * sin(spBase * 0.58 - cylCos * 2.9 + 1.8), 2.5) * 0.62;
    float spiral = max(band1, band2);
    if (spiral < 0.09) discard;
    float turb = windTurbulence(dx * 0.9, y * 0.85 + dx * 0.5, t, S + 17, 0.085, 0.13, -135.0, 58.0);
    float radial = 1.0 - smoothstep(0.36, 1.24, rNorm - (turb - 0.42) * 0.46);
    float e = (radial * spiral * (0.60 + 0.52 * turb) + pow(clamp(band1 * radial, 0.0, 1.0), 1.5) * 0.36) * topFoot;
    if (e < 0.08) discard;
    vec4 res = shadeLuminousSpirit(clamp(e, 0.0, 1.08), 0.56, u_C, u_glowMist, u_glowDeep);
    if (res.r + res.g + res.b + res.a <= 0.001) discard;
    fragColor = res; return;
  }
  else if (u_mode == 16) {
    // ck-bench-gale-rend crescent wind blade: p0=(cx,cy,rx,ry), p1=(tilt,aStart,aEnd,maxWidth), p2=(head,tail,fade,breath)
    float dx = x - u_p0.x, dy = y - u_p0.y, ct = cos(u_p1.x), st = sin(u_p1.x);
    float ex = (dx * ct + dy * st) / max(1.0, u_p0.z), ey = (-dx * st + dy * ct) / max(1.0, u_p0.w);
    float er2 = ex * ex + ey * ey;
    if (er2 < 0.09 || er2 > 1.48) discard;
    float radialPx = (sqrt(er2) - 1.0) * (u_p0.z + u_p0.w) * 0.5;
    float maxW = u_p1.w;
    if (radialPx > 2.0 || radialPx < -maxW * 1.25) discard;
    float aSpan = u_p1.z - u_p1.y, signDir = aSpan >= 0.0 ? 1.0 : -1.0;
    float delta = (atan(ey, ex) - u_p1.y) * signDir;
    if (delta < -1.5707963) delta += 6.283185307;
    if (delta > 4.7123889) delta -= 6.283185307;
    float s = delta / max(0.01, abs(aSpan));
    if (s < u_p2.y || s > u_p2.x) discard;
    float f = (s - u_p2.y) / max(0.05, u_p2.x - u_p2.y), fade = u_p2.z, breath = u_p2.w;
    float localW = maxW * pow(max(0.0, sin(f * 3.14159265)), 0.72) * (0.35 + 0.65 * f) * (0.65 + 0.35 * fade);
    if (localW < 1.0 || radialPx < -localW * 1.20) discard;
    float v = clamp(-radialPx / max(1.0, localW), -0.15, 1.25);
    float streakWave = 0.5 + 0.5 * sin(v * 18.0 - s * 14.0 + float(S));
    float aeroN = anisoWindNoise(s * 6.5, v * 3.2, t, S, 8.2);
    if (v > 0.20) {
      float wakeCut = mix(0.18, 0.76, clamp((v - 0.20) / 0.95, 0.0, 1.0)) + (1.0 - fade) * 0.24;
      if (streakWave * 0.52 + aeroN * 0.48 < wakeCut) discard;
    }
    float inten = v < 0.08 ? mix(0.86, 1.02, f) * breath
      : v < 0.22 ? mix(0.72, 0.90, f) * breath
      : (0.14 + 0.58 * (1.0 - clamp((v - 0.22) / 0.95, 0.0, 1.0)) * (0.62 + 0.38 * aeroN)) * (0.65 + 0.35 * f);
    int idx = windIdx(clamp(inten * (0.45 + 0.55 * fade), 0.08, 1.04));
    vec3 c = windColorAt(idx, u_C);
    if (idx <= 3) c += (idx <= 1 ? u_glowCore : u_glowMist) * ((idx == 0 ? 0.34 : (idx == 1 ? 0.22 : 0.12)) * fade * 0.35);
    fragColor = vec4(c, 1.0); return;
  }
  discard;
}`,
};

// ============================================================================
// WindBatch: Pure-GPU Batch Engine (Fields + Mist + Instanced Pixel Segments)
// ============================================================================
const MAX_WIND_SEGS = 4096;

function getWindGpu(st, passes) {
  let res = st.customRes.windGpu;
  if (res) return res;
  const { gl } = st;
  const progs = {
    mist: passes.getOrCreateProgram(st, 'windMist', BOX_VS, WIND_SHADERS.mistFS),
    field: passes.getOrCreateProgram(st, 'windField', BOX_VS, WIND_SHADERS.fieldFS),
    seg: passes.getOrCreateProgram(st, 'windSeg', WIND_SHADERS.segVS, WIND_SHADERS.segFS),
  };

  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const data = new Float32Array(MAX_WIND_SEGS * 12);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  const stride = 12 * 4;
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, stride, 0);
  gl.vertexAttribDivisor(1, 1);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 16);
  gl.vertexAttribDivisor(2, 1);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 4, gl.FLOAT, false, stride, 32);
  gl.vertexAttribDivisor(3, 1);
  gl.bindVertexArray(null);

  res = { progs, segInst: { vao, buf, data, maxCount: MAX_WIND_SEGS } };
  st.customRes.windGpu = res;
  return res;
}

class WindBatch {
  constructor(st, passes, ox, oy, ramp, flipX = 1) {
    this.st = st;
    this.gl = st.gl;
    this.gpu = getWindGpu(st, passes);
    this.ox = Math.round(ox);
    this.oy = Math.round(oy);
    this.ramp = ramp;
    this.flipX = flipX;
    this.draw2d = new GpuDraw2D(st, passes, this.ox, this.oy, [-240, 240, -240, 130]);
    this.segCount = 0;
  }

  _drawBox(prog, x0, y0, x1, y1) {
    const { gl, st } = this;
    const sx0 = this.ox + (this.flipX > 0 ? x0 : -x1) - 1;
    const sx1 = this.ox + (this.flipX > 0 ? x1 : -x0) + 1;
    gl.uniform4f(prog.u.u_box, sx0, this.oy + y0 - 1, sx1, this.oy + y1 + 1);
    gl.bindVertexArray(st.quadVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);
  }

  drawAeroMistField(cx, cy, rx, ry, t, seed, intensity, swirlSpeed = 2.4) {
    const scaled = intensity * 0.52;
    if (scaled <= 0.010 || rx < 4 || ry < 4) return;
    this.flushSegments();
    const { gl, gpu, ramp } = this;
    const p = gpu.progs.mist;
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    gl.useProgram(p.prog);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform1f(p.u.u_flipX, this.flipX);
    gl.uniform1i(p.u.u_mode, 0);
    gl.uniform1i(p.u.u_seed, seed | 0);
    gl.uniform1f(p.u.u_time, t);
    gl.uniform4f(p.u.u_p0, cx, cy, rx, ry);
    gl.uniform4f(p.u.u_p1, scaled, swirlSpeed, 0, 0);
    gl.uniform3fv(p.u.u_glowCore, ramp.glowCore);
    gl.uniform3fv(p.u.u_glowMist, ramp.glowMist);
    gl.uniform3fv(p.u.u_glowDeep, ramp.glowDeep);
    this._drawBox(p, cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1);
  }

  drawAeroMistLoop(cx, cy, rx, ry, phase, seed, intensity, scrollX = 4, scrollY = 0, period = 12) {
    const scaled = intensity * 0.52;
    if (scaled <= 0.010 || rx < 4 || ry < 4) return;
    this.flushSegments();
    const { gl, gpu, ramp } = this;
    const p = gpu.progs.mist;
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    gl.useProgram(p.prog);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform1f(p.u.u_flipX, this.flipX);
    gl.uniform1i(p.u.u_mode, 1);
    gl.uniform1i(p.u.u_seed, seed | 0);
    gl.uniform1f(p.u.u_time, phase);
    gl.uniform4f(p.u.u_p0, cx, cy, rx, ry);
    gl.uniform4f(p.u.u_p1, scaled, scrollX, scrollY, period);
    gl.uniform3fv(p.u.u_glowCore, ramp.glowCore);
    gl.uniform3fv(p.u.u_glowMist, ramp.glowMist);
    gl.uniform3fv(p.u.u_glowDeep, ramp.glowDeep);
    this._drawBox(p, cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1);
  }

  drawGroundDraftPool(cx, cy, rx, ry, intensity) {
    if (intensity <= 0.005 || rx < 2 || ry < 1) return;
    this.flushSegments();
    const { gl, gpu, ramp } = this;
    const p = gpu.progs.mist;
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    gl.useProgram(p.prog);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform1f(p.u.u_flipX, this.flipX);
    gl.uniform1i(p.u.u_mode, 2);
    gl.uniform1i(p.u.u_seed, 0);
    gl.uniform1f(p.u.u_time, 0);
    gl.uniform4f(p.u.u_p0, cx, cy, rx, ry);
    gl.uniform4f(p.u.u_p1, intensity, 0, 0, 0);
    gl.uniform3fv(p.u.u_glowCore, ramp.glowCore);
    gl.uniform3fv(p.u.u_glowMist, ramp.glowMist);
    gl.uniform3fv(p.u.u_glowDeep, ramp.glowDeep);
    this._drawBox(p, cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1);
  }

  drawField(mode, x0, y0, x1, y1, t, seed, p0 = [0, 0, 0, 0], p1 = [0, 0, 0, 0], p2 = [0, 0, 0, 0], p3 = [0, 0, 0, 0]) {
    if (x1 <= x0 || y1 <= y0) return;
    this.flushSegments();
    const { gl, gpu, ramp } = this;
    const p = gpu.progs.field;
    // Premultiplied alpha: vec4(c, 1) writes opaque pixels, vec4(l*k, 0) adds light-buffer feather!
    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(p.prog);
    gl.uniform1i(p.u.u_mode, mode);
    gl.uniform1i(p.u.u_seed, seed | 0);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform1f(p.u.u_flipX, this.flipX);
    gl.uniform1f(p.u.u_time, t);
    gl.uniform4f(p.u.u_p0, p0[0] ?? 0, p0[1] ?? 0, p0[2] ?? 0, p0[3] ?? 0);
    gl.uniform4f(p.u.u_p1, p1[0] ?? 0, p1[1] ?? 0, p1[2] ?? 0, p1[3] ?? 0);
    gl.uniform4f(p.u.u_p2, p2[0] ?? 0, p2[1] ?? 0, p2[2] ?? 0, p2[3] ?? 0);
    gl.uniform4f(p.u.u_p3, p3[0] ?? 0, p3[1] ?? 0, p3[2] ?? 0, p3[3] ?? 0);
    gl.uniform4fv(p.u.u_C, ramp.cFlat);
    gl.uniform3fv(p.u.u_glowCore, ramp.glowCore);
    gl.uniform3fv(p.u.u_glowMist, ramp.glowMist);
    gl.uniform3fv(p.u.u_glowDeep, ramp.glowDeep);
    this._drawBox(p, x0, y0, x1, y1);
  }

  pushSeg(x0, y0, x1, y1, col, rad, bounds) {
    const inst = this.gpu.segInst;
    if (this.segCount >= inst.maxCount) this.flushSegments();
    const b = this.segCount * 12;
    const d = inst.data;
    d[b + 0] = x0; d[b + 1] = y0; d[b + 2] = x1; d[b + 3] = y1;
    d[b + 4] = col[0]; d[b + 5] = col[1]; d[b + 6] = col[2]; d[b + 7] = rad;
    d[b + 8] = bounds ? bounds[0] : -240;
    d[b + 9] = bounds ? bounds[1] : 240;
    d[b + 10] = bounds ? bounds[2] : -240;
    d[b + 11] = bounds ? bounds[3] : 130;
    this.segCount++;
  }

  flushSegments() {
    if (!this.segCount) return;
    const { gl, gpu } = this;
    const inst = gpu.segInst;
    const p = gpu.progs.seg;
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(p.prog);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform1f(p.u.u_flipX, this.flipX);
    gl.bindVertexArray(inst.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst.data.subarray(0, this.segCount * 12));
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.segCount);
    gl.bindVertexArray(null);
    this.segCount = 0;
  }

  px(x, y, col, bounds = null) {
    const rx = Math.round(x), ry = Math.round(y);
    if (bounds && (rx < bounds[0] || rx > bounds[1] || ry < bounds[2] || ry > bounds[3])) return;
    this.pushSeg(rx, ry, rx, ry, col, 0.51, bounds);
  }

  line(x0, y0, x1, y1, col, bounds = null) {
    this.pushSeg(x0, y0, x1, y1, col, 0.51, bounds);
  }

  glow(x, y, r, col, k) {
    if (r < 1 || k <= 0.004) return;
    this.draw2d.addGlow(x * this.flipX, y, r, col, k * 0.65);
  }

  drawWindBloom(cx, cy, rInner, rOuter, intensity) {
    if (intensity <= 0.01) return;
    this.glow(cx, cy, rOuter, this.ramp.glowDeep, 0.34 * intensity);
    this.glow(cx, cy, rInner, this.ramp.glowMist, 0.48 * intensity);
    this.glow(cx, cy, rInner * 0.48, this.ramp.glowCore, 0.36 * intensity);
  }

  drawWindShearSlash(x0, y0, x1, y1, bow, maxWidth, u01, t, seed, bounds) {
    if (u01 <= 0.01 || u01 >= 0.99) return;
    const head = ease.outExpo(clamp(u01 * 2.35, 0, 1));
    const tail = ease.inQuad(clamp((u01 - 0.16) / 0.84, 0, 1));
    if (head <= tail + 0.02) return;
    const fade = smooth(0.0, 0.07, u01) * (1 - smooth(0.54, 1.0, u01));
    if (fade <= 0.02) return;
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    if (len < 4) return;
    const ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
    const pad = Math.ceil(Math.abs(bow) + maxWidth * 1.4 + 4);
    const bx0 = Math.max(bounds[0], Math.floor(Math.min(x0, x1) - pad));
    const bx1 = Math.min(bounds[1], Math.ceil(Math.max(x0, x1) + pad));
    const by0 = Math.max(bounds[2], Math.floor(Math.min(y0, y1) - pad));
    const by1 = Math.min(bounds[3], Math.ceil(Math.max(y0, y1) + pad));
    this.drawField(0, bx0, by0, bx1, by1, t, seed, [x0, y0, ux, uy], [len, bow, maxWidth, head], [tail, fade, 0, 0]);
    const snap = Math.exp(-Math.pow((u01 - 0.14) / 0.09, 2));
    if (snap > 0.10) {
      const midS = lerp(tail, head, 0.62);
      const gx = x0 + ux * len * midS + nx * Math.sin(midS * Math.PI) * bow;
      const gy = y0 + uy * len * midS + ny * Math.sin(midS * Math.PI) * bow;
      if (gx > bounds[0] + 8 && gx < bounds[1] - 8 && gy > bounds[2] + 8 && gy < bounds[3] - 8) {
        this.glow(gx, gy, Math.min(22, maxWidth * 2.0 + 6), this.ramp.glowCore, 0.18 * snap);
      }
    }
  }

  drawSculptedAirRibbon(pts, cfg, bounds) {
    if (!pts || pts.length < 2) return;
    const { C } = this.ramp;
    const [minX, maxX, minY, maxY] = bounds;
    const maxW = cfg.width ?? 3.6, energy = clamp(cfg.energy ?? 1.0, 0, 1.08), sheen = (cfg.sheen ?? 0.22) * 0.48, headBias = cfg.headBias ?? 0.55;
    if (energy <= 0.04 || maxW < 0.4) return;
    const n = pts.length;
    for (let i = 0; i < n - 1; i++) {
      const a = pts[i], b = pts[i + 1], f = (i + 0.5) / (n - 1);
      const mx = (a.x + b.x) * 0.5, my = (a.y + b.y) * 0.5;
      if (mx < minX || mx > maxX || my < minY || my > maxY) continue;
      const arch = Math.pow(Math.sin(f * Math.PI), 0.76);
      const w = maxW * arch * lerp(1 - headBias * 0.48, 1 + headBias * 0.28, f) * (0.55 + 0.45 * Math.min(1, energy));
      if (w < 0.35) continue;
      const dx = b.x - a.x, dy = b.y - a.y, segLen = Math.hypot(dx, dy);
      if (segLen < 0.15) continue;
      const nx = -dy / segLen, ny = dx / segLen;
      const z = a.z !== undefined ? (a.z + (b.z ?? a.z)) * 0.5 : 1, front = z >= 0;
      const localE = energy * (front ? 0.82 + 0.16 * clamp(z, 0, 1) : 0.52 + 0.16 * clamp(1 + z, 0, 1)) * (0.68 + 0.30 * arch);
      const layers = w >= 2.8 ? 3 : w >= 1.2 ? 2 : 1;
      for (let li = 0; li < layers; li++) {
        const s = layers === 1 ? 0 : -1 + (2 * li) / (layers - 1);
        const ox = nx * s * w * 0.48, oy = ny * s * w * 0.48;
        const idx = windIdx(clamp(localE * lerp(0.36, 0.84, 1 - Math.abs(s) * 0.48), 0.18, 0.88));
        this.line(clamp(a.x + ox, minX, maxX), clamp(a.y + oy, minY, maxY), clamp(b.x + ox, minX, maxX), clamp(b.y + oy, minY, maxY), C[idx], bounds);
      }
      if (front && sheen > 0.015 && i % 3 === 0 && f > 0.22 && f < 0.86) {
        this.glow(mx, my, Math.max(4.0, w * 1.9), this.ramp.glowMist, sheen * localE);
      }
    }
  }

  drawAeroRibbon(x, y, vx, vy, len, width, curl, life01, bounds = null) {
    if (life01 <= 0.03 || len < 2.5) return;
    const { H } = this.ramp;
    const sp = Math.hypot(vx, vy) || 1, ux = vx / sp, uy = vy / sp, nx = -uy, ny = ux;
    const steps = Math.max(5, Math.ceil(len * 0.85));
    let px0 = x, py0 = y;
    for (let i = 1; i <= steps; i++) {
      const u = i / steps, bend = curl * Math.pow(u, 1.85);
      const px = x - ux * len * u + nx * bend, py = y - uy * len * u + ny * bend;
      const profile = u < 0.22 ? lerp(0.55, 1.0, u / 0.22) : 1 - (u - 0.22) / 0.78;
      const r = width * profile * (0.55 + 0.45 * life01);
      const e = clamp((1 - u * 0.68) * (0.48 + 0.52 * life01), 0, 1);
      this.pushSeg(px0, py0, px, py, H[windEnergyToIndex(e)], Math.max(0.51, r), bounds);
      if (r > 1.0) this.pushSeg(px0, py0, px, py, H[windEnergyToIndex(Math.min(1, e * 1.15))], Math.max(0.51, r * 0.52), bounds);
      px0 = px; py0 = py;
    }
    this.glow(x, y, width * 3.6 + 4.8, H[3], 0.38 * life01);
  }

  drawWindNeedle(x, y, vx, vy, len, life01, bounds, emit = 0.14) {
    if (life01 <= 0.04 || len < 1.5) return;
    const [minX, maxX, minY, maxY] = bounds;
    if (x < minX || x > maxX || y < minY || y > maxY) return;
    const { C } = this.ramp, sp = Math.hypot(vx, vy) || 1, ux = vx / sp, uy = vy / sp;
    const x0 = clamp(x - ux * len, minX, maxX), y0 = clamp(y - uy * len, minY, maxY);
    const xm = lerp(x0, x, 0.62), ym = lerp(y0, y, 0.62);
    this.line(x0, y0, xm, ym, life01 > 0.55 ? C[5] : C[6], bounds);
    this.line(xm, ym, x, y, life01 > 0.64 ? C[2] : C[4], bounds);
    if (life01 > 0.76) this.px(x, y, C[0], bounds);
    if (emit > 0.02 && life01 > 0.42) this.glow(x, y, 3.6 + len * 0.12, this.ramp.glowMist, emit * 0.55 * life01);
  }

  drawWindMote(x, y, vx, vy, heat, isGlint, twinkle, bounds) {
    if (heat <= 0.04 || twinkle <= 0.12) return;
    const [minX, maxX, minY, maxY] = bounds;
    if (x < minX || x > maxX || y < minY || y > maxY) return;
    const { C } = this.ramp, inten = clamp(heat * twinkle, 0, 1);
    if (isGlint && inten > 0.40) {
      const arm = inten > 0.76 ? 2 : 1;
      this.px(x, y, C[1], bounds);
      for (let d = 1; d <= arm; d++) {
        const col = d === 1 ? C[3] : C[5];
        this.px(x - d, y, col, bounds); this.px(x + d, y, col, bounds);
        this.px(x, y - d, col, bounds); this.px(x, y + d, col, bounds);
      }
      this.glow(x, y, 4.4 + arm * 1.2, this.ramp.glowMist, 0.18 * inten);
      return;
    }
    const sp = Math.hypot(vx, vy);
    if (sp > 48) {
      const tail = clamp(sp * 0.024, 1.2, 4.8);
      this.line(x - (vx / sp) * tail, y - (vy / sp) * tail, x, y, C[5], bounds);
    }
    this.px(x, y, inten > 0.72 ? C[1] : inten > 0.38 ? C[3] : C[5], bounds);
    this.glow(x, y, 3.0, this.ramp.glowMist, 0.13 * inten);
  }

  drawWindSpark(x, y, vx, vy, energy, size, twinkle = 1, bounds = null) {
    if (energy <= 0.04 || twinkle <= 0.1) return;
    const { H } = this.ramp;
    const idx = energy > 0.78 ? 0 : energy > 0.55 ? 2 : energy > 0.32 ? 4 : 6;
    const c = H[idx], tailC = H[Math.min(8, idx + 2)], sp = Math.hypot(vx, vy);
    if (size >= 2.0 && energy > 0.45) {
      this.px(x, y, H[Math.max(0, idx - 1)], bounds);
      this.px(x - 1, y, c, bounds); this.px(x + 1, y, c, bounds);
      this.px(x, y - 1, c, bounds); this.px(x, y + 1, tailC, bounds);
      if (sp > 24) {
        const ux = vx / sp, uy = vy / sp, len = clamp(sp * 0.036, 2.0, 7.5);
        this.line(x - ux * len, y - uy * len, x - ux * 1.4, y - uy * 1.4, tailC, bounds);
      }
      this.glow(x, y, 8.8, c, 0.54 * energy * twinkle);
    } else {
      if (sp > 22) {
        const len = clamp(sp * 0.038, 1.5, 7.2);
        this.line(x - (vx / sp) * len, y - (vy / sp) * len, x, y, tailC, bounds);
      }
      this.px(x, y, c, bounds);
      if (size > 1.35) this.px(x - 1, y, tailC, bounds);
      this.glow(x, y, 4.6 + size * 1.5, c, 0.44 * energy * twinkle);
    }
  }

  drawNaturalLeaf(x, y, rot, tumble, scaleK, variant, fade, bounds) {
    if (fade <= 0.08) return;
    const [minX, maxX, minY, maxY] = bounds;
    if (x < minX + 3 || x > maxX - 3 || y < minY + 3 || y > maxY - 3) return;
    const [darkC, midC, litC] = LEAF_PALETTES[Math.abs(variant) % 3];
    const ca = Math.cos(rot), sa = Math.sin(rot), s = clamp(scaleK, 0.72, 1.30) * (0.65 + 0.35 * fade);
    const squash = 0.32 + 0.68 * Math.abs(Math.cos(tumble));
    this.px(x - ca * 2.0 * s, y - sa * 2.0 * s, darkC, bounds);
    this.px(x - ca * 0.6 * s, y - sa * 0.6 * s, midC, bounds);
    this.px(x + ca * 0.8 * s, y + sa * 0.8 * s, litC, bounds);
    this.px(x + ca * 1.9 * s, y + sa * 1.9 * s, midC, bounds);
    if (squash > 0.46) this.px(x - sa * squash * 1.1 * s, y + ca * squash * 1.1 * s, litC, bounds);
  }

  drawPixelLeaf(x, y, ang, spin, leafScale, energy, bounds = null) {
    if (energy <= 0.06) return;
    const { H } = this.ramp, cosA = Math.cos(ang), sinA = Math.sin(ang), flip = Math.cos(spin), glint = Math.abs(Math.sin(spin));
    const halfL = clamp(2.2 * leafScale, 1.4, 3.6), halfW = Math.max(0.55, 1.15 * leafScale * (0.32 + 0.68 * Math.abs(flip)));
    const bodyIdx = clamp(Math.round(lerp(6, 2, energy * (0.65 + 0.35 * glint))), 1, 7);
    const edgeIdx = Math.max(0, bodyIdx - 2), darkIdx = Math.min(8, bodyIdx + 2);
    const steps = Math.max(3, Math.ceil(halfL * 2));
    for (let i = -steps; i <= steps; i++) {
      const u = i / steps, lu = u * halfL, wHere = halfW * (1 - u * u);
      const ix = Math.round(x + cosA * lu), iy = Math.round(y + sinA * lu);
      this.px(ix, iy, Math.abs(u) > 0.62 ? H[edgeIdx] : H[bodyIdx], bounds);
      if (wHere >= 0.72) {
        this.px(ix - sinA * wHere, iy + cosA * wHere, H[edgeIdx], bounds);
        this.px(ix + sinA * wHere, iy - cosA * wHere, H[darkIdx], bounds);
      }
    }
    if (glint > 0.55 && energy > 0.35) this.glow(x, y, 4.5 + leafScale * 1.4, H[2], 0.30 * energy * glint);
  }

  drawBarometricFlash(cx, cy, maxR, intensity, seed, bounds) {
    if (intensity <= 0.05) return;
    const { C } = this.ramp, [minX, maxX, minY, maxY] = bounds;
    for (let i = 0; i < 11; i++) {
      const r = rng(seed, i), ang = (i / 11) * TAU + r.range(-0.18, 0.18);
      const len = maxR * r.range(0.38, 1.02) * (0.65 + 0.55 * Math.abs(Math.cos(ang))) * intensity;
      const x1 = clamp(cx + Math.cos(ang) * len, minX, maxX), y1 = clamp(cy + Math.sin(ang) * len * 0.66, minY, maxY);
      this.line(cx, cy, lerp(cx, x1, 0.44), lerp(cy, y1, 0.44), C[1], bounds);
      this.line(lerp(cx, x1, 0.40), lerp(cy, y1, 0.40), x1, y1, C[4], bounds);
    }
    this.glow(cx, cy, maxR * 0.62, this.ramp.glowCore, 0.24 * intensity);
    this.glow(cx, cy, maxR * 1.05, this.ramp.glowMist, 0.16 * intensity);
  }

  drawWindScours(scours, t, energy01, bounds = null) {
    if (energy01 <= 0.02) return;
    const { H } = this.ramp;
    for (const s of scours) {
      const n = Math.floor(s.pts.length * clamp((t - s.t0) / s.grow, 0, 1));
      for (let i = 1; i < n; i++) {
        const u = i / s.pts.length, localE = clamp(energy01 * (1.06 - 0.56 * u), 0, 1);
        if (localE <= 0.05) continue;
        const [x0, y0] = s.pts[i - 1], [x1, y1] = s.pts[i], idx = windEnergyToIndex(localE);
        if (s.wide && u < 0.6 && localE > 0.24) this.line(x0, y0 + 1, x1, y1 + 1, H[Math.min(8, idx + 2)], bounds);
        this.line(x0, y0, x1, y1, H[idx], bounds);
        if (i % 4 === 0 && localE > 0.30) this.glow(x1, y1, 5.5 + 5.0 * localE, H[Math.max(1, idx)], 0.30 * localE);
      }
    }
  }

  flushAll() {
    this.flushSegments();
    this.draw2d.flushAll();
  }
}

function footBatch(st, passes, fx, cam, rampKey = 'wind') {
  const L = resolveUnitLayout(fx, cam);
  return new WindBatch(st, passes, L.tx + (fx?.ox ?? 0), L.ty + (fx?.oy ?? 0), resolveWindRamp(fx, rampKey), fx?.flip ? -1 : 1);
}
function midBatch(st, passes, fx, cam, rampKey = 'wind') {
  const L = resolveUnitLayout(fx, cam);
  const midY = L.anchors[0]?.midY ?? 0;
  return new WindBatch(st, passes, L.tx + (fx?.ox ?? 0), L.ty - midY + (fx?.oy ?? 0), resolveWindRamp(fx, rampKey), fx?.flip ? -1 : 1);
}

// ============================================================================
// COMBAT SPELLS, BUFFS & DEBUFFS (12)
// ============================================================================
function renderHasteTailwind(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam, 'haste');
  const S = ((fx?.seed ?? 137) | 0) * 29, BOUNDS = [-78, 77, -118, 37], T_END = 1.80;
  const endFade = 1 - smooth(1.36, T_END, t);
  if (endFade <= 0.01) return;
  const breath = windBreath(t, S + 3), uAll = seg(t, 0.0, T_END);

  const floorEnv = smooth(0.0, 0.20, t) * (1 - smooth(1.18, T_END, t));
  if (floorEnv > 0.02) {
    b.drawAeroMistField(0, 6, lerp(28, 52, ease.outQuad(seg(t, 0, 0.65))), 16, t, S + 5, 0.42 * floorEnv * breath, 5.2);
    b.drawAeroMistField(0, -34, lerp(22, 40, ease.outQuad(seg(t, 0.25, 0.95))), 46, t, S + 17, 0.26 * floorEnv, 4.4);
  }

  const ribbonEnv = smooth(0.04, 0.24, t) * (1 - smooth(1.18, 1.76, t));
  const buildRib = (idx, onlyFront) => {
    const spinAng = (idx / 4) * TAU + 0.45 + t * 5.8 + t * t * 5.2;
    const headY = lerp(8, -96, ease.outCubic(seg(t, 0.02 + idx * 0.04, 1.55))), tailY = headY + lerp(28, 56, smooth(0.0, 0.55, t));
    const flare = lerp(1.08, 0.78, smooth(0.0, 0.45, t)) + smooth(0.95, 1.72, t) * 0.55;
    const segPts = [], chunks = [];
    for (let k = 0; k <= 22; k++) {
      const f = k / 22, y = lerp(tailY, headY, f), yNorm = clamp((10 - y) / 108, 0, 1);
      const rad = lerp(24, 38, Math.sin(yNorm * Math.PI * 0.85)) * flare * (0.92 + 0.14 * Math.sin(f * 5 + idx));
      const ang = spinAng - (1 - f) * 2.55, z = Math.sin(ang);
      if ((z >= 0) === onlyFront) segPts.push({ x: Math.cos(ang) * rad, y: y + z * 5.5, z });
      else if (segPts.length >= 2) chunks.push(segPts.splice(0));
      else segPts.length = 0;
    }
    if (segPts.length >= 2) chunks.push(segPts);
    return chunks;
  };
  if (ribbonEnv > 0.03) {
    for (let i = 0; i < 4; i++) for (const pts of buildRib(i, false)) b.drawSculptedAirRibbon(pts, { width: 2.8, energy: 0.78 * ribbonEnv, sheen: 0.18, headBias: 0.65 }, BOUNDS);
  }

  const drawRing = (cy, rx, ry, tilt, bw, inten, sd) => {
    const pad = Math.ceil(bw + 6), exY = Math.ceil(ry + Math.abs(Math.sin(tilt)) * rx + pad);
    b.drawField(1, Math.max(BOUNDS[0], Math.floor(-rx - pad)), Math.max(BOUNDS[2], Math.floor(cy - exY)), Math.min(BOUNDS[1], Math.ceil(rx + pad)), Math.min(BOUNDS[3], Math.ceil(cy + exY)), t, sd, [0, cy, rx, ry], [tilt, bw, inten, 0]);
  };
  const r1 = seg(t, 0.34, 1.18);
  if (r1 > 0 && r1 < 1) drawRing(lerp(-24, -44, ease.outQuad(r1)), lerp(26, 56, ease.outExpo(r1)), lerp(9, 19, ease.outExpo(r1)), -0.18, lerp(4.6, 2.2, r1), smooth(0, 0.15, r1) * (1 - ease.inQuad(seg(r1, 0.38, 1))) * 1.02 * breath, S + 41);
  const r2 = seg(t, 0.74, 1.48);
  if (r2 > 0 && r2 < 1) drawRing(lerp(-14, -56, ease.outQuad(r2)), lerp(22, 50, ease.outExpo(r2)), lerp(8, 17, ease.outExpo(r2)), 0.14, lerp(3.8, 1.8, r2), smooth(0, 0.14, r2) * (1 - ease.inQuad(seg(r2, 0.34, 1))) * 0.88, S + 73);

  const chevStarts = [0.40, 0.64, 0.88];
  for (let ci = 0; ci < 3; ci++) {
    const cu = seg(t, chevStarts[ci], chevStarts[ci] + 0.62);
    if (cu <= 0 || cu >= 1) continue;
    const cFade = smooth(0, 0.14, cu) * (1 - ease.inQuad(seg(cu, 0.44, 1))), apexY = lerp(-4, -98, ease.outCubic(cu));
    const halfW = lerp(18, 28, ease.outQuad(cu)) * (ci === 1 ? 1.12 : 0.96), dropH = lerp(10, 15, cu), thick = lerp(3.4, 2.1, cu);
    b.drawField(2, Math.max(BOUNDS[0], Math.floor(-halfW - 5)), Math.max(BOUNDS[2], Math.floor(apexY - thick - 5)), Math.min(BOUNDS[1], Math.ceil(halfW + 5)), Math.min(BOUNDS[3], Math.ceil(apexY + dropH + thick * 1.8 + 5)), t, S + 97 + ci * 31, [0, apexY, halfW, dropH], [thick, cFade * 0.96, 0, 0]);
  }

  if (ribbonEnv > 0.03) {
    for (let i = 0; i < 4; i++) for (const pts of buildRib(i, true)) b.drawSculptedAirRibbon(pts, { width: 3.4, energy: 0.98 * ribbonEnv * breath, sheen: 0.28, headBias: 0.72 }, BOUNDS);
  }
  const snap1 = Math.exp(-Math.pow((t - 0.46) / 0.075, 2)), snap2 = Math.exp(-Math.pow((t - 0.88) / 0.075, 2));
  if (snap1 > 0.06) b.drawBarometricFlash(0, -28, 34, snap1 * 0.92, S + 151, BOUNDS);
  if (snap2 > 0.06) b.drawBarometricFlash(0, -38, 28, snap2 * 0.74, S + 179, BOUNDS);

  for (let i = 0; i < 30; i++) {
    const r = rng(S + 211, i);
    const born = r.range(0.14, 1.12), dur = r.range(0.28, 0.56), u = seg(t, born, born + dur);
    if (u <= 0 || u >= 1) continue;
    const xBase = r.range(-36, 36), sway = Math.sin(u * 5.0 + i) * 3.5, y = r.range(16, -6) - ease.outCubic(u) * r.range(68, 108);
    const life = smooth(0, 0.16, u) * (1 - smooth(0.54, 1.0, u)) * endFade;
    b.drawWindNeedle(xBase + sway, y, sway * 8, -140, r.range(9, 20) * (0.65 + 0.35 * life), life, BOUNDS, 0.22);
  }
  for (let i = 0; i < 34; i++) {
    const r = rng(S + 263, i), born = r.range(0.22, 1.24), dur = r.range(0.40, 0.70), mu = seg(t, born, Math.min(T_END, born + dur));
    if (mu <= 0 || mu >= 1) continue;
    const ang = r.range(0, TAU) + mu * r.range(2.2, 4.4), rad = lerp(r.range(10, 26), r.range(26, 54), ease.outQuad(mu));
    const heat = smooth(0, 0.14, mu) * (1 - ease.inQuad(seg(mu, 0.42, 1.0))) * endFade;
    b.drawWindMote(Math.cos(ang) * rad, r.range(8, -18) - ease.outQuad(mu) * r.range(48, 86), -Math.sin(ang) * 40, -76, heat, i % 3 === 0, 0.45 + 0.55 * Math.sin(t * r.range(14, 24) + i * 2.1), BOUNDS);
  }
  const auraPeak = smooth(0.28, 0.48, t) * (1 - smooth(0.95, 1.62, t));
  if (auraPeak > 0.03) b.glow(0, -30, 32 + uAll * 10, b.ramp.glowCore, 0.22 * auraPeak);
  b.flushAll();
}

function renderBuffHaste(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam, 'haste');
  const D = 1.50, S = ((fx?.seed ?? 211) | 0) * 19, phase = wrap(t, D) / D, breath = windLoopBreath(phase, S + 3);
  const BOUNDS = [-48, 47, -84, 15];
  b.drawAeroMistLoop(0, 2, 26, 9, phase, S + 7, 0.30 * breath, 6, 0, 12);
  const drawHelix = (onlyFront) => {
    for (let i = 0; i < 2; i++) {
      const baseAng = phase * TAU * 2 + i * Math.PI, segPts = [], chunks = [];
      for (let k = 0; k <= 18; k++) {
        const f = k / 18, y = lerp(6, -54, f), rad = lerp(22, 16, f) + Math.sin(f * Math.PI) * 3, ang = baseAng + f * 3.4, z = Math.sin(ang);
        if ((z >= 0) === onlyFront) segPts.push({ x: Math.cos(ang) * rad, y: y + z * 3.5, z });
        else if (segPts.length >= 2) chunks.push(segPts.splice(0));
        else segPts.length = 0;
      }
      if (segPts.length >= 2) chunks.push(segPts);
      for (const pts of chunks) b.drawSculptedAirRibbon(pts, { width: onlyFront ? 2.1 : 1.7, energy: (onlyFront ? 0.78 : 0.56) * breath, sheen: 0.16, headBias: 0.60 }, BOUNDS);
    }
  };
  drawHelix(false);
  const slots = [{ off: 0, x: -16 }, { off: 0.33, x: 15 }, { off: 0.67, x: -2 }];
  for (let ci = 0; ci < 3; ci++) {
    const u = wrap(phase + slots[ci].off, 1), env = smooth(0, 0.18, u) * (1 - smooth(0.56, 1, u)), apexY = lerp(-6, -66, ease.outQuad(u));
    if (env > 0.04) b.drawField(3, Math.max(BOUNDS[0], Math.floor(slots[ci].x - 12)), Math.max(BOUNDS[2], Math.floor(apexY - 5)), Math.min(BOUNDS[1], Math.ceil(slots[ci].x + 12)), Math.min(BOUNDS[3], Math.ceil(apexY + 12)), t, S + 41 + ci * 13, [slots[ci].x, apexY, 8.5, 5.5], [1.7, env * 0.88, phase, 0]);
  }
  drawHelix(true);
  loopedParticles(t, D, 14, S + 101, (r) => ({ life: r.range(0.32, 0.58), x0: r.range(-24, 24), y0: r.range(6, -12), travel: r.range(38, 66), len: r.range(6, 12), isMote: r.next() < 0.35 }), (q, age, idx) => {
    const u = age / q.life, y = q.y0 - ease.outCubic(u) * q.travel, x = q.x0 + Math.sin(u * 4 + idx) * 1.5;
    if (x < BOUNDS[0] + 3 || x > BOUNDS[1] - 3 || y < BOUNDS[2] + 3 || y > BOUNDS[3] - 3) return;
    const env = smooth(0, 0.18, u) * (1 - smooth(0.54, 1, u));
    if (q.isMote) b.drawWindMote(x, y, 0, -68, env * 0.86, idx % 2 === 0, 0.85, BOUNDS);
    else b.drawWindNeedle(x, y, 0, -130, q.len * (0.65 + 0.35 * env), env * 0.88, BOUNDS, 0.14);
  });
  b.flushAll();
}

const MAELSTROM_SHEARS = [
  [0.54, 0.34, -66, -34, 68, -72, -13, 6.8], [0.84, 0.32, 68, -60, -64, -104, 12, 6.5],
  [1.12, 0.32, -72, -88, 72, -48, 14, 7.0], [1.36, 0.30, 64, -120, -66, -74, -12, 6.6],
  [1.60, 0.44, -92, -38, 92, -116, -15, 9.0], [1.66, 0.44, 90, -42, -90, -118, 15, 8.6],
];
const maelstromSway = (v, t, S) => Math.sin(v * 3.3 - t * 6.4 + S * 0.1) * (2.5 + v * 7.5) + Math.cos(v * 5.1 - t * 9.6 + S * 0.23) * (1.8 * v * v);

function renderAeroMaelstrom(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam, 'wind');
  const S = ((fx?.seed ?? 37) | 0) * 19, HMAX = 144, BOUNDS = [-108, 107, -162, 31];
  const T_RISE = 0.16, T_PEAK = 0.66, T_PINCH = 1.44, T_RUPTURE = 1.60, T_SHRED_END = 2.08, T_END = 2.82;
  const wb = windBreath(t, S), endFade = 1 - smooth(2.18, T_END, t);
  if (endFade <= 0.01) return;

  const intakeU = seg(t, 0.0, 0.54), riseU = seg(t, T_RISE, T_PEAK), riseK = ease.outCubic(riseU);
  const pinchK = smooth(T_PINCH, T_RUPTURE, t) * (1 - smooth(T_RUPTURE, T_RUPTURE + 0.10, t));
  const ruptureU = seg(t, T_RUPTURE, T_SHRED_END + 0.28), shredK = ease.inQuad(seg(t, T_RUPTURE + 0.04, T_SHRED_END));
  const ruptureFlash = Math.exp(-Math.pow((t - (T_RUPTURE + 0.04)) / 0.10, 2)), igniteFlash = Math.exp(-Math.pow((t - 0.34) / 0.11, 2));
  const curH = HMAX * riseK * (1 + 0.06 * ease.outQuad(ruptureU));
  const funnelVis = smooth(T_RISE, T_RISE + 0.14, t) * (1 - shredK) * endFade;
  const widthScale = lerp(0.55, 1.0, ease.outQuad(riseU)) * (1 - 0.18 * pinchK + 0.28 * ease.outQuad(seg(t, T_RUPTURE, T_SHRED_END)));

  const baseRx = Math.min(94, lerp(28, 80, clamp(intakeU * 0.45 + riseK * 0.30 + ease.outQuad(ruptureU) * 0.45, 0, 1)));
  b.drawAeroMistField(0, 4, baseRx, Math.min(26, baseRx * 0.30), t, S + 7, smooth(0, 0.20, t) * (0.16 + 0.12 * riseK * (1 - shredK * 0.6) + 0.18 * ruptureFlash + 0.08 * igniteFlash) * wb * endFade, 3.6);
  if (t >= 0.30 && t < 2.60) {
    const ca = riseK * (0.12 + 0.14 * ruptureFlash) * (1 - smooth(T_RUPTURE + 0.28, 2.58, t)) * wb;
    if (ca > 0.015) b.drawAeroMistField(maelstromSway(0.70, t, S) * 0.45, -curH * 0.68, Math.min(82, lerp(34, 78, ease.outQuad(ruptureU))), Math.min(38, lerp(24, 36, ease.outQuad(ruptureU))), t, S + 31, ca, -3.0);
  }

  if (t < 0.60) {
    const bu = seg(t, 0, 0.54), bEnv = smooth(0, 0.10, t) * (1 - smooth(0.36, 0.58, t));
    if (bEnv > 0.02) {
      for (let i = 0; i < 6; i++) {
        const a0 = (i / 6) * TAU + bu * 4.4 + rand(S, i, 3) * 0.35, pts = [];
        for (let k = 0; k <= 16; k++) {
          const s = lerp(Math.max(0, bu - 0.46), Math.min(1, bu + 0.14), k / 16), rad = lerp(92, 12, ease.inQuad(s)), ang = a0 + s * 2.85;
          pts.push({ x: Math.cos(ang) * rad, y: 6 + Math.sin(ang) * rad * 0.28 - Math.pow(s, 2.2) * lerp(8, 52, riseK), z: Math.sin(ang) });
        }
        b.drawSculptedAirRibbon(pts, { width: lerp(3.4, 2.2, bu), energy: bEnv * 0.86, sheen: 0.20 }, BOUNDS);
      }
      b.glow(0, 2, lerp(12, 24, bu), b.ramp.glowMist, 0.14 * bEnv);
    }
  }

  if (t >= T_RISE + 0.06 && t < 2.24) {
    const collarEnv = smooth(T_RISE + 0.06, T_PEAK, t) * (1 - smooth(T_RUPTURE + 0.16, 2.20, t)) * endFade;
    if (collarEnv > 0.03) {
      const rad = lerp(34, 68, ease.outCubic(ruptureU)) * (1 - 0.14 * pinchK);
      for (let arm = 0; arm < 3; arm++) {
        const aBase = (arm / 3) * TAU - t * 8.4 + S * 0.1, pts = [];
        for (let k = 0; k <= 12; k++) {
          const f = k / 12, ang = aBase + f * 2.10, z = Math.sin(ang);
          if (z <= 0.14) pts.push({ x: Math.cos(ang) * rad, y: 5 + z * rad * 0.26 - f * 9, z });
        }
        if (pts.length >= 2) b.drawSculptedAirRibbon(pts, { width: 3.0, energy: collarEnv * 0.72, sheen: 0.12 }, BOUNDS);
      }
    }
  }

  if (curH > 10 && funnelVis > 0.02) {
    const spinRate = 11.4 + 4.0 * pinchK + 2.5 * ruptureU, maxR = Math.min(96, Math.ceil(58 * widthScale + 18));
    b.drawField(4, Math.max(BOUNDS[0], -maxR), Math.max(BOUNDS[2], -Math.ceil(curH + 10)), Math.min(BOUNDS[1], maxR), Math.min(BOUNDS[3], 16), t, S, [curH, widthScale, spinRate, shredK], [wb, funnelVis, igniteFlash, ruptureFlash], [pinchK, 0, 0, 0]);
    const ribVis = smooth(T_RISE + 0.06, T_PEAK, t) * (1 - shredK * 0.85) * endFade;
    if (ribVis > 0.03) {
      const rad = lerp(34, 68, ease.outCubic(ruptureU)) * (1 - 0.14 * pinchK);
      for (let arm = 0; arm < 3; arm++) {
        const aBase = (arm / 3) * TAU - t * 8.4 + S * 0.1, pts = [];
        for (let k = 0; k <= 12; k++) {
          const f = k / 12, ang = aBase + f * 2.10, z = Math.sin(ang);
          if (z >= -0.10) pts.push({ x: Math.cos(ang) * rad, y: 5 + z * rad * 0.26 - f * 9, z });
        }
        if (pts.length >= 2) b.drawSculptedAirRibbon(pts, { width: lerp(3.5, 2.0, ruptureU), energy: ribVis * 0.86, sheen: 0.20 }, BOUNDS);
      }
    }
    b.glow(maelstromSway(0.32, t, S) * 0.6, -curH * 0.30, 38, b.ramp.glowMist, (0.11 + 0.07 * pinchK) * funnelVis * wb);
    b.glow(maelstromSway(0.72, t, S) * 0.6, -curH * 0.70, 44, b.ramp.glowDeep, 0.12 * funnelVis * wb);
  }

  if (t >= T_RUPTURE && t < 2.44) {
    const wu = seg(t, T_RUPTURE, 2.38);
    for (let tier = 0; tier < 3; tier++) {
      const tu = clamp((wu - tier * 0.07) / (1 - tier * 0.07), 0, 1);
      if (tu <= 0 || tu >= 1) continue;
      const tf = smooth(0, 0.10, tu) * (1 - smooth(0.42, 1.0, tu)) * endFade;
      if (tf <= 0.02) continue;
      const rad = lerp(18 + tier * 10, 102 - tier * 6, ease.outCubic(tu)), cy = tier === 0 ? -16 : tier === 1 ? -68 : -118;
      for (let a = 0; a < 4; a++) {
        const a0 = (a / 4) * TAU - tu * (4.2 - tier * 0.8) + tier * 0.85, span = lerp(1.32, 0.70, tu), pts = [];
        for (let k = 0; k <= 12; k++) {
          const ang = a0 + (k / 12) * span;
          pts.push({ x: Math.cos(ang) * rad, y: cy + Math.sin(ang) * rad * 0.28 - tu * (tier * 12), z: Math.sin(ang) });
        }
        b.drawSculptedAirRibbon(pts, { width: lerp(4.2, 1.5, tu), energy: tf * (tier === 1 ? 0.90 : 0.80), sheen: 0.22 }, BOUNDS);
      }
    }
  }
  for (let i = 0; i < 6; i++) {
    const [t0, dur, sx0, sy0, sx1, sy1, bow, wid] = MAELSTROM_SHEARS[i], age = t - t0;
    if (age >= 0 && age <= dur) b.drawWindShearSlash(sx0, sy0, sx1, sy1, bow, wid, age / dur, t, S + 311 + i * 37, BOUNDS);
  }
  for (let i = 0; i < 38; i++) {
    const r = rng(S + 521, i), isR = i >= 18, age = t - (isR ? T_RUPTURE + r.range(-0.02, 0.16) : T_RISE + 0.14 + r.range(0, 1.15)), life = r.range(0.24, 0.50);
    if (age < 0 || age > life) continue;
    const u = age / life, lf = Math.sin(u * Math.PI) * endFade;
    if (isR) {
      const ang = r.range(-Math.PI * 0.96, 0.18), spd = r.range(108, 225), dist = spd * (1 - Math.exp(-age * 2.5)) / 2.5;
      b.drawWindNeedle(Math.cos(ang) * (14 + dist), -58 + Math.sin(ang) * (14 + dist) * 0.66, Math.cos(ang) * spd, Math.sin(ang) * spd * 0.66, lerp(19, 7, u), lf, BOUNDS, 0.16);
    } else {
      const vh = r.range(0.08, 0.90), ang = r.range(0, TAU) - age * r.range(8.5, 13.0), rad = (22 + 38 * Math.pow(vh, 1.3)) * (1 + 0.18 * r.next());
      b.drawWindNeedle(Math.cos(ang) * rad, -vh * HMAX + Math.sin(ang) * rad * 0.24, -Math.sin(ang) * rad * 10, Math.cos(ang) * rad * 2.4 - 32, lerp(14, 6, u), lf * 0.88, BOUNDS, 0.12);
    }
  }
  for (let i = 0; i < 28; i++) {
    const r = rng(S + 733, i), isB = i >= 14, born = isB ? T_RUPTURE + r.range(-0.04, 0.14) : r.range(0.04, 0.92), life = Math.min(r.range(0.85, 1.36), Math.max(0.18, T_END - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life, lf = smooth(0, 0.08, u) * (1 - smooth(0.72, 1.0, u)) * endFade;
    let px, py, rot;
    if (isB) {
      const ang = r.range(-Math.PI * 0.96, 0.22), spd = r.range(64, 158), tr = spd * (1 - Math.exp(-age * 2.1)) / 2.1;
      px = Math.cos(ang) * (12 + tr); py = -52 + Math.sin(ang) * (10 + tr) * 0.70 + age * age * 28 + Math.sin(age * 7 + i) * 3.5; rot = ang + age * r.sign() * r.range(5, 11);
    } else {
      const orbit = r.range(0, TAU) - ease.outQuad(u) * r.range(6.8, 12.2), vh = clamp(u * 0.92 + r.range(0, 0.16), 0, 1), rad = lerp(r.range(36, 70), r.range(24, 64), vh);
      px = Math.cos(orbit) * rad; py = lerp(8, -HMAX * 0.92, vh) + Math.sin(orbit) * rad * 0.22; rot = orbit + age * r.sign() * 8.5;
    }
    b.drawNaturalLeaf(px, py, rot, age * r.range(9, 16) + i, r.range(0.82, 1.24), i, lf, BOUNDS);
  }
  for (let i = 0; i < 66; i++) {
    const r = rng(S + 947, i), isA = i >= 26, born = isA ? T_RUPTURE + r.range(-0.02, 0.36) : T_RISE + 0.08 + r.range(0, 1.15), life = Math.min(r.range(0.72, 1.30), Math.max(0.18, T_END - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life, env = smooth(0, 0.10, u) * (1 - smooth(0.56, 1.0, u)) * endFade;
    if (env <= 0.03) continue;
    let px, py, vx, vy;
    if (isA) {
      const ang = r.range(-Math.PI * 0.98, 0.24), spd = r.range(40, 144), tr = spd * (1 - Math.exp(-age * 2.4)) / 2.4;
      px = Math.cos(ang) * (8 + tr) + r.range(-12, 12) * age; py = -56 + Math.sin(ang) * (8 + tr) * 0.70 + Math.sin(age * 4.5 + i) * 3.5 + age * r.range(-10, 16);
      vx = Math.cos(ang) * spd * Math.exp(-age * 2.4); vy = Math.sin(ang) * spd * Math.exp(-age * 2.4) * 0.70;
    } else {
      const orbit = r.range(0, TAU) - age * r.range(6.2, 10.6), rad = lerp(r.range(18, 44), r.range(32, 74), ease.outQuad(u));
      px = Math.cos(orbit) * rad; py = lerp(4, -HMAX * 0.92, ease.outQuad(u)) + Math.sin(orbit) * rad * 0.20; vx = -Math.sin(orbit) * rad * 7; vy = -82;
    }
    b.drawWindMote(px, py, vx, vy, env, r.chance(0.28), 0.45 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 22 + i * 2.9), 1.4), BOUNDS);
  }
  if (ruptureFlash > 0.08) b.drawBarometricFlash(0, -64, 48 * ruptureFlash + 8, ruptureFlash * 0.62, S + 1217, BOUNDS);
  b.flushAll();
}

const KAMAITACHI_CUTS = [
  [0.14, 0.36, -94, -56, 92, 44, -6, 7.6], [0.32, 0.34, 92, -62, -90, 48, 7, 7.4],
  [0.50, 0.34, -98, 14, 96, -24, -5, 7.2], [0.66, 0.34, -44, -80, 48, 66, 6, 7.4],
  [0.82, 0.36, 86, 52, -88, -68, -7, 8.2],
];

function renderKamaitachiCross(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam, 'wind');
  const { C } = b.ramp, S = ((fx?.seed ?? 53) | 0) * 23, wb = windBreath(t, S);
  const BOUNDS = [-108, 107, -92, 78], T_PINCH = 1.12, T_SNAP = 1.32, T_END = 2.14;
  const endFade = 1 - smooth(1.68, T_END, t);
  if (endFade <= 0.01) return;

  const pinchK = smooth(T_PINCH, T_SNAP, t) * (1 - smooth(T_SNAP, T_SNAP + 0.08, t));
  const snapFlash = Math.exp(-Math.pow((t - (T_SNAP + 0.04)) / 0.11, 2)), snapU = seg(t, T_SNAP, T_END - 0.14);
  b.drawAeroMistField(0, -4, lerp(44, 88, ease.outQuad(snapU)), lerp(36, 66, ease.outQuad(snapU)), t, S + 9, smooth(0.04, 0.28, t) * (0.14 + 0.14 * pinchK + 0.24 * snapFlash) * wb * endFade, 3.2);

  if (t < 0.22) {
    const bu = seg(t, 0, 0.18), bf = Math.sin(bu * Math.PI);
    for (let i = 0; i < 2; i++) {
      const [, , x0, y0, x1, y1] = KAMAITACHI_CUTS[i], u0 = lerp(0.5, 0.12, ease.outCubic(bu)), u1 = lerp(0.5, 0.88, ease.outCubic(bu));
      b.line(lerp(x0, x1, u0), lerp(y0, y1, u0), lerp(x0, x1, u1), lerp(y0, y1, u1), C[4], BOUNDS);
    }
    b.glow(0, -6, 18 * bf + 4, b.ramp.glowMist, 0.22 * bf);
  }

  if (t >= 0.20 && t < T_SNAP + 0.16) {
    const postFade = 1 - smooth(T_SNAP, T_SNAP + 0.15, t);
    for (let i = 0; i < 5; i++) {
      const [t0, , x0, y0, x1, y1, bow] = KAMAITACHI_CUTS[i], lifeFade = smooth(t0 + 0.06, t0 + 0.18, t) * postFade;
      if (lifeFade <= 0.04) continue;
      const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len;
      const shrink = lerp(0.06, 0.34, pinchK), jitAmp = 0.8 + 2.4 * pinchK;
      let pxP = 0, pyP = 0;
      for (let k = 0; k <= 22; k++) {
        const u = lerp(shrink, 1 - shrink, k / 22), env = Math.sin(((u - shrink) / Math.max(0.05, 1 - 2 * shrink)) * Math.PI);
        const jit = (noise1(k * 1.4 + t * 32, S + 101 + i * 29) * 2 - 1) * jitAmp * env;
        const bx = lerp(x0, x1, u) + nx * (Math.sin(u * Math.PI) * bow + jit), by = lerp(y0, y1, u) + ny * (Math.sin(u * Math.PI) * bow + jit);
        if (k > 0) {
          if (env > 0.35 && lifeFade > 0.3) {
            b.line(pxP + nx * 1.6, pyP + ny * 1.6, bx + nx * 1.6, by + ny * 1.6, C[7], BOUNDS);
            b.line(pxP - nx * 1.6, pyP - ny * 1.6, bx - nx * 1.6, by - ny * 1.6, C[6], BOUNDS);
          }
          b.line(pxP, pyP, bx, by, C[windIdx(clamp((0.36 + 0.44 * env + 0.24 * pinchK) * lifeFade, 0.08, 0.96))], BOUNDS);
          if (k % 5 === 0 && env > 0.5) b.glow(bx, by, 5.5 + 3.5 * pinchK, C[3], (0.16 + 0.16 * pinchK) * lifeFade);
        }
        pxP = bx; pyP = by;
      }
    }
  }

  for (let i = 0; i < 5; i++) {
    const [t0, dur, x0, y0, x1, y1, bow, wid] = KAMAITACHI_CUTS[i], age = t - t0;
    if (age >= 0 && age <= dur) b.drawWindShearSlash(x0, y0, x1, y1, bow, wid, age / dur, t, S + 211 + i * 37, BOUNDS);
  }

  if (t >= T_PINCH && t < T_SNAP + 0.10) {
    const pu = seg(t, T_PINCH, T_SNAP), pf = Math.sin(pu * Math.PI);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * TAU + pu * 0.9, rOuter = lerp(82, 16, ease.inCubic(pu)), rInner = Math.max(4, rOuter - 28), pts = [];
      for (let k = 0; k <= 8; k++) {
        const f = k / 8, r = lerp(rOuter, rInner, f), a = ang + f * 0.24 * (i % 2 === 0 ? 1 : -1);
        pts.push({ x: Math.cos(a) * r, y: -6 + Math.sin(a) * r * 0.72, z: 1 });
      }
      b.drawSculptedAirRibbon(pts, { width: 2.6, energy: pf * 0.85, sheen: 0.22 }, BOUNDS);
    }
  }
  if (t >= T_SNAP && t < T_SNAP + 0.56) {
    const fu = seg(t, T_SNAP, T_SNAP + 0.52);
    b.drawWindShearSlash(-102, -62, 102, 54, -9, 10.2, fu, t, S + 503, BOUNDS);
    b.drawWindShearSlash(102, -60, -102, 56, 9, 9.8, clamp(fu - 0.04, 0, 1), t, S + 547, BOUNDS);
    if (fu > 0.03 && fu < 0.88) {
      const rf = smooth(0, 0.10, fu) * (1 - smooth(0.45, 0.88, fu)), rad = lerp(16, 86, ease.outCubic(fu));
      for (let a = 0; a < 4; a++) {
        const a0 = (a / 4) * TAU + 0.4 + fu * 1.4, pts = [];
        for (let k = 0; k <= 10; k++) {
          const ang = a0 + (k / 10) * lerp(1.05, 0.58, fu);
          pts.push({ x: Math.cos(ang) * rad, y: -6 + Math.sin(ang) * rad * 0.72, z: 1 });
        }
        b.drawSculptedAirRibbon(pts, { width: lerp(4.2, 1.4, fu), energy: rf * 0.86, sheen: 0.26 }, BOUNDS);
      }
    }
  }

  for (let i = 0; i < 34; i++) {
    const r = rng(S + 701, i), isS = i >= 16, cut = KAMAITACHI_CUTS[i % 5];
    const age = t - (isS ? T_SNAP + r.range(0, 0.12) : cut[0] + r.range(0.02, 0.14)), life = r.range(0.22, 0.44);
    if (age < 0 || age > life) continue;
    const u = age / life, lf = Math.sin(u * Math.PI) * endFade;
    if (isS) {
      const ang = r.range(0, TAU), spd = r.range(115, 240), dist = spd * (1 - Math.exp(-age * 2.8)) / 2.8;
      b.drawWindNeedle(Math.cos(ang) * (10 + dist), -6 + Math.sin(ang) * (10 + dist) * 0.72, Math.cos(ang) * spd, Math.sin(ang) * spd * 0.72, lerp(20, 7, u), lf, BOUNDS, 0.22);
    } else {
      const dx = cut[4] - cut[2], dy = cut[5] - cut[3], len = Math.hypot(dx, dy) || 1, ux = dx / len, uy = dy / len, frac = r.range(0.15, 0.85), spd = r.range(105, 195);
      b.drawWindNeedle(lerp(cut[2], cut[4], frac) + ux * age * spd * 0.48 + r.range(-8, 8), lerp(cut[3], cut[5], frac) + uy * age * spd * 0.48 + r.range(-8, 8), ux * spd, uy * spd, lerp(16, 6, u), lf * 0.9, BOUNDS, 0.18);
    }
  }
  for (let i = 0; i < 16; i++) {
    const r = rng(S + 863, i), born = (i < 6 ? 0.24 : T_SNAP) + r.range(0, 0.22), life = Math.min(r.range(0.60, 0.95), Math.max(0.16, T_END - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life, ang = r.range(0, TAU), spd = r.range(58, 145), tr = spd * (1 - Math.exp(-age * 2.4)) / 2.4;
    b.drawNaturalLeaf(Math.cos(ang) * (8 + tr), -6 + Math.sin(ang) * (8 + tr) * 0.72 + age * age * 22, ang + age * r.sign() * 9, age * 14 + i, r.range(0.8, 1.2), i, smooth(0, 0.08, u) * (1 - smooth(0.68, 1, u)) * endFade, BOUNDS);
  }
  for (let i = 0; i < 42; i++) {
    const r = rng(S + 997, i), born = (i < 14 ? 0.22 : T_SNAP) + r.range(0, 0.34), life = Math.min(r.range(0.48, 0.90), Math.max(0.14, T_END - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life, ang = r.range(0, TAU), spd = r.range(38, 142), tr = spd * (1 - Math.exp(-age * 2.5)) / 2.5;
    b.drawWindMote(Math.cos(ang) * (6 + tr), -6 + Math.sin(ang) * (6 + tr) * 0.72 + Math.sin(age * 6 + i) * 2.5, Math.cos(ang) * spd * 0.4, Math.sin(ang) * spd * 0.3, smooth(0, 0.10, u) * (1 - smooth(0.55, 1, u)) * endFade, r.chance(0.32), 0.45 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 26 + i * 3.1), 1.5), BOUNDS);
  }
  if (snapFlash > 0.06) b.drawBarometricFlash(0, -6, 52 * snapFlash + 10, snapFlash * 0.76, S + 1153, BOUNDS);
  b.flushAll();
}

function renderZephyrLance(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam, 'wind');
  const S = ((fx?.seed ?? 67) | 0) * 19, wb = windBreath(t, S);
  const BOUNDS = [-30, 208, -70, 69], T_FIRE = 0.24, T_IMPACT = 1.16, T_END = 1.80;
  const endFade = 1 - smooth(1.42, T_END, t);
  if (endFade <= 0.01) return;

  const chargeU = seg(t, 0, T_FIRE + 0.06), flightU = seg(t, T_FIRE, T_IMPACT);
  const fireFlash = Math.exp(-Math.pow((t - (T_FIRE + 0.03)) / 0.08, 2)), boomFlash = Math.exp(-Math.pow((t - (T_IMPACT + 0.04)) / 0.10, 2));
  const headX = t < T_FIRE ? lerp(-6, 12, ease.inQuad(chargeU)) : lerp(12, 186, ease.outCubic(flightU));
  const tailX = t < T_FIRE ? -24 : lerp(-18, 92, ease.inQuad(clamp(flightU * 1.08, 0, 1)));
  const lanceVis = smooth(0.06, 0.24, t) * (1 - smooth(T_IMPACT - 0.04, T_IMPACT + 0.18, t));

  if (t >= 0.14 && t < T_END) b.drawAeroMistField(clamp(lerp(tailX, headX, 0.55), 8, 152), 0, 56, 26, t, S + 11, (0.14 * lanceVis + 0.24 * boomFlash + 0.12 * fireFlash) * wb * endFade, 4.2);

  if (t < 0.36) {
    const bu = seg(t, 0, 0.32), bf = smooth(0, 0.08, t) * (1 - smooth(0.22, 0.34, t));
    for (let i = 0; i < 4; i++) {
      const a0 = (i / 4) * TAU + bu * 5.2, pts = [];
      for (let k = 0; k <= 12; k++) {
        const f = k / 12, r = lerp(42, 4, ease.inQuad(f)) * (1 - bu * 0.45), a = a0 + f * 2.2;
        pts.push({ x: lerp(-22, 10, f) + Math.cos(a) * r * 0.32, y: Math.sin(a) * r, z: Math.cos(a) });
      }
      b.drawSculptedAirRibbon(pts, { width: 2.8, energy: bf * 0.88, sheen: 0.24 }, BOUNDS);
    }
    b.glow(4, 0, 18 * bf + 6, b.ramp.glowMist, 0.26 * bf);
  }
  if (t >= T_FIRE && t < 0.68) {
    const lu = seg(t, T_FIRE, 0.66), lf = smooth(0, 0.08, lu) * (1 - smooth(0.42, 1, lu)), rx = lerp(6, 16, ease.outQuad(lu)), ry = lerp(10, 44, ease.outCubic(lu));
    for (let a = 0; a < 2; a++) {
      const pts = [], aS = a * Math.PI - 0.7 + lu * 1.4;
      for (let k = 0; k <= 10; k++) { const ang = aS + (k / 10) * 1.5; pts.push({ x: 8 + Math.cos(ang) * rx, y: Math.sin(ang) * ry, z: Math.cos(ang) }); }
      b.drawSculptedAirRibbon(pts, { width: lerp(3.4, 1.2, lu), energy: lf * 0.84, sheen: 0.22 }, BOUNDS);
    }
  }
  if (lanceVis > 0.02) {
    const coneScale = lerp(0.55, 1.05, smooth(T_FIRE - 0.06, T_FIRE + 0.20, t)), maxY = Math.ceil(36 * coneScale + 10);
    b.drawField(5, Math.max(BOUNDS[0], Math.floor(tailX - 8)), Math.max(BOUNDS[2], -maxY), Math.min(BOUNDS[1], Math.ceil(headX + 6)), Math.min(BOUNDS[3], maxY), t, S + 41, [headX, tailX, coneScale, lanceVis]);
    for (let strand = 0; strand < 3; strand++) {
      const pts = [], p0 = (strand / 3) * TAU + t * 18.0;
      for (let k = 0; k <= 20; k++) {
        const f = k / 20, rad = lerp(24, 3.5, Math.pow(f, 0.75)) * coneScale, ang = p0 - f * 9.5;
        pts.push({ x: lerp(tailX, headX - 2, f), y: Math.sin(ang) * rad, z: Math.cos(ang) });
      }
      b.drawSculptedAirRibbon(pts, { width: strand === 0 ? 3.4 : 2.2, energy: lanceVis * (strand === 0 ? 0.90 : 0.72), sheen: 0.24 }, BOUNDS);
    }
    b.glow(clamp(headX - 8, -20, 194), 0, 26, b.ramp.glowCore, 0.30 * lanceVis * wb);
  }
  if (t >= T_IMPACT && t < T_END) {
    const iu = seg(t, T_IMPACT, T_END - 0.04);
    for (let ring = 0; ring < 2; ring++) {
      const ru = clamp((iu - ring * 0.08) / (1 - ring * 0.08), 0, 1);
      if (ru <= 0 || ru >= 1) continue;
      const rf = smooth(0, 0.10, ru) * (1 - smooth(0.42, 1, ru)), rx = lerp(8, 28 - ring * 6, ease.outCubic(ru)), ry = lerp(12, 60 - ring * 10, ease.outCubic(ru)), cx = 162 - ring * 18 + ru * 14;
      for (let a = 0; a < 3; a++) {
        const a0 = (a / 3) * TAU + ru * 2.4 + ring, pts = [];
        for (let k = 0; k <= 10; k++) { const ang = a0 + (k / 10) * lerp(1.35, 0.75, ru); pts.push({ x: cx + Math.cos(ang) * rx, y: Math.sin(ang) * ry, z: Math.cos(ang) }); }
        b.drawSculptedAirRibbon(pts, { width: lerp(4.2, 1.4, ru), energy: rf * 0.88, sheen: 0.28 }, BOUNDS);
      }
    }
    b.drawWindShearSlash(112, -2, 204, 2, -5, 8.2, clamp(iu * 1.5, 0, 1), t, S + 601, BOUNDS);
  }
  for (let i = 0; i < 34; i++) {
    const r = rng(S + 733, i), isB = i >= 18, age = t - (isB ? T_IMPACT + r.range(0, 0.10) : T_FIRE + r.range(0, 0.82)), life = r.range(0.20, 0.42);
    if (age < 0 || age > life) continue;
    const u = age / life, lf = Math.sin(u * Math.PI) * endFade;
    if (isB) {
      const ang = r.range(-1.15, 1.15), spd = r.range(110, 225), dist = spd * (1 - Math.exp(-age * 2.6)) / 2.6;
      b.drawWindNeedle(154 + Math.cos(ang) * dist, Math.sin(ang) * dist * 0.82, Math.cos(ang) * spd, Math.sin(ang) * spd * 0.82, lerp(18, 6, u), lf, BOUNDS, 0.22);
    } else {
      const sx = lerp(8, 146, r.next()), sy = r.range(-30, 30), spd = r.range(160, 270);
      b.drawWindNeedle(sx + age * spd * 0.55, sy + (sy >= 0 ? 1 : -1) * age * 26, spd, (sy >= 0 ? 1 : -1) * 26, lerp(20, 8, u), lf * 0.90, BOUNDS, 0.18);
    }
  }
  for (let i = 0; i < 16; i++) {
    const r = rng(S + 887, i), born = T_FIRE + r.range(0.04, 0.96), life = Math.min(r.range(0.45, 0.78), Math.max(0.14, T_END - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life, x0 = lerp(12, 152, r.next()), y0 = r.range(-26, 26);
    b.drawNaturalLeaf(x0 + age * r.range(85, 155), y0 + Math.sin(age * 12 + i) * 6 + (y0 >= 0 ? 1 : -1) * age * 18, age * r.sign() * 11, age * 16 + i, r.range(0.78, 1.15), i, smooth(0, 0.10, u) * (1 - smooth(0.65, 1, u)) * endFade, BOUNDS);
  }
  for (let i = 0; i < 42; i++) {
    const r = rng(S + 1019, i), isB = i >= 18, born = (isB ? T_IMPACT + r.range(0, 0.22) : T_FIRE + r.range(0, 0.88)), life = Math.min(r.range(0.40, 0.75), Math.max(0.14, T_END - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life, env = smooth(0, 0.10, u) * (1 - smooth(0.55, 1, u)) * endFade;
    let px, py, vx, vy;
    if (isB) { const ang = r.range(-1.4, 1.4), spd = r.range(48, 145), tr = spd * (1 - Math.exp(-age * 2.4)) / 2.4; px = 158 + Math.cos(ang) * tr; py = Math.sin(ang) * tr * 0.85; vx = Math.cos(ang) * spd * 0.4; vy = Math.sin(ang) * spd * 0.3; }
    else { px = lerp(6, 154, r.next()) + age * r.range(70, 130); py = r.range(-32, 32) + Math.sin(age * 9 + i) * 4; vx = 100; vy = 0; }
    b.drawWindMote(px, py, vx, vy, env, r.chance(0.28), 0.45 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 25 + i * 2.7), 1.4), BOUNDS);
  }
  if (fireFlash > 0.08) b.drawBarometricFlash(12, 0, 26 * fireFlash + 6, fireFlash * 0.60, S + 1117, BOUNDS);
  if (boomFlash > 0.06) b.drawBarometricFlash(166, 0, 44 * boomFlash + 10, boomFlash * 0.72, S + 1229, BOUNDS);
  b.flushAll();
}

function renderSquallSurge(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam, 'wind');
  const S = ((fx?.seed ?? 79) | 0) * 23, wb = windBreath(t, S);
  const BOUNDS = [-44, 195, -126, 31], T_CREST = 0.34, T_BREAK = 1.62, T_END = 2.34;
  const endFade = 1 - smooth(1.82, T_END, t);
  if (endFade <= 0.01) return;

  const surgeU = seg(t, 0, T_END - 0.12), riseK = ease.outCubic(seg(t, 0.04, T_CREST + 0.28)), breakK = ease.inQuad(seg(t, T_BREAK, T_END - 0.18));
  const waveVis = smooth(0.02, 0.20, t) * (1 - breakK) * endFade;
  const frontX = lerp(-24, 168, ease.outQuad(surgeU)), waveH = lerp(24, 88, riseK) * (1 - 0.18 * breakK) * (0.95 + 0.05 * wb);

  const mistInt = smooth(0, 0.22, t) * (0.18 + 0.14 * waveVis) * wb * endFade;
  b.drawAeroMistField(clamp(frontX - 24, 0, 134), -8, 66, 28, t, S + 7, mistInt, 3.6);
  if (waveVis > 0.1) b.drawAeroMistField(clamp(frontX - 4, 0, 146), -waveH * 0.56, 48, 36, t, S + 29, mistInt * 0.85, -2.8);

  if (t >= 0.10 && t < 2.18) {
    for (let strand = 0; strand < 4; strand++) {
      const su = seg(t, 0.10 + strand * 0.12, 1.90 + strand * 0.08);
      if (su <= 0 || su >= 1) continue;
      const sf = smooth(0, 0.14, su) * (1 - smooth(0.58, 1, su)) * endFade, pts = [], baseH = 4 + strand * 16;
      for (let k = 0; k <= 16; k++) {
        const f = k / 16, x = lerp(frontX - 102 + strand * 12, frontX + 10 - strand * 6, f);
        pts.push({ x, y: -baseH - Math.sin(f * Math.PI) * (14 + strand * 7) * (0.55 + 0.45 * riseK) + Math.sin(f * 6.5 - t * 10 + strand) * 3.5, z: 1 });
      }
      b.drawSculptedAirRibbon(pts, { width: lerp(3.4, 2.0, strand / 3), energy: sf * (0.86 - strand * 0.08), sheen: 0.22 }, BOUNDS);
    }
  }

  if (waveVis > 0.03 && waveH >= 8) {
    const tailSpan = lerp(96, 128, 1 - breakK * 0.3);
    b.drawField(6, Math.max(BOUNDS[0], Math.floor(frontX - tailSpan)), Math.max(BOUNDS[2], -Math.ceil(waveH + 22)), Math.min(BOUNDS[1], Math.ceil(frontX + 26)), Math.min(BOUNDS[3], 14), t, S + 43, [frontX, waveH, breakK, waveVis], [tailSpan, 0, 0, 0]);
  }
  if (t >= 0.24 && t < 2.16) {
    const lipVis = smooth(0.24, 0.48, t) * (1 - smooth(1.66, 2.14, t)) * endFade;
    for (let i = 0; i < 3; i++) {
      const cycle = (t * 1.45 + i * 0.34) % 1.0, cf = Math.sin(cycle * Math.PI) * lipVis;
      if (cf <= 0.04) continue;
      const pts = [], rx = lerp(16, 36, cycle) + i * 5, ry = lerp(14, 30, cycle) + i * 4;
      for (let k = 0; k <= 12; k++) {
        const ang = lerp(-2.35, 0.45, k / 12) + i * 0.14;
        pts.push({ x: frontX - 6 + Math.cos(ang) * rx + cycle * 16, y: -waveH * 0.66 + Math.sin(ang) * ry, z: 1 });
      }
      b.drawSculptedAirRibbon(pts, { width: 3.4 - i * 0.5, energy: cf * 0.90, sheen: 0.26 }, BOUNDS);
    }
  }
  if (t >= 0.42 && t < 0.92) b.drawWindShearSlash(-6, -18, 128, -58, -14, 7.0, seg(t, 0.42, 0.88), t, S + 311, BOUNDS);
  if (t >= 0.96 && t < 1.54) b.drawWindShearSlash(38, -68, 182, -16, 15, 7.6, seg(t, 0.96, 1.50), t, S + 359, BOUNDS);
  if (t >= 1.52 && t < 2.06) b.drawWindShearSlash(74, -26, 192, -88, -14, 6.8, seg(t, 1.52, 2.02), t, S + 401, BOUNDS);

  for (let i = 0; i < 36; i++) {
    const r = rng(S + 557, i), born = 0.08 + r.range(0, 1.55), life = r.range(0.24, 0.48), age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life, bx = lerp(-28, 134, clamp(born / 1.65, 0, 1)) + r.range(-18, 14), by = -r.range(4, 92), spd = r.range(135, 240), lift = r.range(-38, 16);
    b.drawWindNeedle(bx + age * spd * 0.52, by + age * lift, spd, lift, lerp(18, 7, u), Math.sin(u * Math.PI) * endFade, BOUNDS, 0.18);
  }
  for (let i = 0; i < 28; i++) {
    const r = rng(S + 719, i), born = 0.06 + r.range(0, 1.38), life = Math.min(r.range(0.65, 1.12), Math.max(0.16, T_END - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life, x0 = lerp(-30, 124, clamp(born / 1.48, 0, 1)) + r.range(-16, 16), y0 = r.range(-10, 14);
    b.drawNaturalLeaf(x0 + age * r.range(78, 148), y0 - Math.sin(u * Math.PI) * r.range(26, 78) + Math.sin(age * 11 + i) * 4, age * r.sign() * 10, age * 15 + i, r.range(0.82, 1.24), i, smooth(0, 0.08, u) * (1 - smooth(0.68, 1, u)) * endFade, BOUNDS);
  }
  for (let i = 0; i < 48; i++) {
    const r = rng(S + 911, i), born = 0.12 + r.range(0, 1.68), life = Math.min(r.range(0.46, 0.92), Math.max(0.14, T_END - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life, x0 = lerp(-26, 142, clamp(born / 1.75, 0, 1)) + r.range(-24, 18), y0 = -r.range(2, 86), vx = r.range(64, 130), vy = r.range(-26, 12);
    b.drawWindMote(x0 + age * vx * 0.56, y0 + age * vy * 0.56 + Math.sin(age * 7 + i) * 3, vx, vy, smooth(0, 0.10, u) * (1 - smooth(0.55, 1, u)) * endFade, r.chance(0.26), 0.45 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 24 + i * 3.1), 1.4), BOUNDS);
  }
  if (waveVis > 0.04) b.glow(clamp(frontX + 2, -26, 174), -waveH * 0.62, 34, b.ramp.glowMist, 0.24 * waveVis * wb);
  b.flushAll();
}

function renderSkybreakDowndraft(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam, 'wind');
  const S = ((fx?.seed ?? 91) | 0) * 19, wb = windBreath(t, S);
  const BOUNDS = [-108, 107, -162, 31], EYE_Y = -136, T_DROP = 0.50, T_SLAM = 0.70, T_RELEASE = 1.48, T_END = 2.44;
  const endFade = 1 - smooth(1.94, T_END, t);
  if (endFade <= 0.01) return;

  const eyeEnv = smooth(0, 0.24, t) * (1 - smooth(T_RELEASE, T_END - 0.22, t)), plungeU = seg(t, T_DROP, T_SLAM);
  const shaftVis = smooth(T_DROP, T_DROP + 0.08, t) * (1 - smooth(T_RELEASE - 0.10, T_RELEASE + 0.32, t)) * endFade;
  const slamFlash = Math.exp(-Math.pow((t - (T_SLAM + 0.04)) / 0.11, 2)), blastU = seg(t, T_SLAM, T_END - 0.18);

  if (eyeEnv > 0.02) b.drawAeroMistField(0, EYE_Y, 82, 24, t, S + 7, 0.20 * eyeEnv * wb, -4.0);
  if (t >= T_SLAM - 0.06 && t < T_END) {
    const floorRx = Math.min(102, lerp(28, 98, ease.outCubic(blastU)));
    b.drawAeroMistField(0, 4, floorRx, floorRx * 0.28, t, S + 23, smooth(T_SLAM - 0.06, T_SLAM + 0.08, t) * (0.22 + 0.22 * slamFlash) * wb * endFade, 3.8);
  }
  if (eyeEnv > 0.02) {
    for (let ring = 0; ring < 2; ring++) {
      const radBase = ring === 0 ? 74 : 42;
      for (let i = 0; i < 3; i++) {
        const a0 = (i / 3) * TAU + t * (ring === 0 ? 5.2 : 7.8) + ring * 1.1, pts = [];
        for (let k = 0; k <= 12; k++) {
          const f = k / 12, ang = a0 + f * 1.85, rad = lerp(radBase, radBase * 0.48, f);
          pts.push({ x: Math.cos(ang) * rad, y: EYE_Y + Math.sin(ang) * rad * 0.28 + f * 6, z: Math.sin(ang) });
        }
        b.drawSculptedAirRibbon(pts, { width: ring === 0 ? 3.8 : 2.8, energy: eyeEnv * (ring === 0 ? 0.84 : 0.92), sheen: 0.22 }, BOUNDS);
      }
    }
    b.glow(0, EYE_Y + 4, 24, b.ramp.glowMist, 0.22 * eyeEnv * wb);
  }
  if (shaftVis > 0.02) {
    const curBotY = lerp(EYE_Y + 12, 8, ease.inQuad(plungeU));
    const halfW = lerp(11, 20, ease.outQuad(seg(t, T_DROP, T_SLAM + 0.14))) * (1 - 0.35 * smooth(T_RELEASE - 0.10, T_RELEASE + 0.26, t));
    const maxR = Math.ceil(halfW * 2.15 + 14);
    b.drawField(7, Math.max(BOUNDS[0], -maxR), Math.max(BOUNDS[2], Math.floor(EYE_Y - 4)), Math.min(BOUNDS[1], maxR), Math.min(BOUNDS[3], Math.ceil(curBotY + 12)), t, S + 47, [EYE_Y + 2, curBotY, halfW, shaftVis], [slamFlash, 0, 0, 0]);
    for (let i = 0; i < 3; i++) {
      const pts = [], a0 = (i / 3) * TAU - t * 9.2;
      for (let k = 0; k <= 16; k++) {
        const f = k / 16, rad = lerp(38, 16, Math.sin(f * Math.PI * 0.72)) + Math.pow(f, 3) * 28, ang = a0 + f * 3.2;
        pts.push({ x: Math.cos(ang) * rad, y: lerp(EYE_Y + 8, curBotY - 2, f), z: Math.sin(ang) });
      }
      b.drawSculptedAirRibbon(pts, { width: i === 0 ? 3.2 : 2.3, energy: shaftVis * (i === 0 ? 0.88 : 0.74), sheen: 0.20 }, BOUNDS);
    }
  }
  if (t >= T_SLAM && t < 2.22) {
    for (let wave = 0; wave < 3; wave++) {
      const wt = t - (T_SLAM + wave * 0.22);
      if (wt < 0 || wt > 0.92) continue;
      const wu = wt / 0.92, wf = smooth(0, 0.08, wu) * (1 - smooth(0.42, 1, wu)) * endFade, rad = lerp(16, 102 - wave * 6, ease.outCubic(wu));
      for (let a = 0; a < 4; a++) {
        const a0 = (a / 4) * TAU + wu * (2.6 - wave * 0.5) + wave * 0.9, span = lerp(1.36, 0.72, wu), pts = [];
        for (let k = 0; k <= 12; k++) { const ang = a0 + (k / 12) * span; pts.push({ x: Math.cos(ang) * rad, y: 6 + Math.sin(ang) * rad * 0.27 - wu * (12 + wave * 5), z: Math.sin(ang) }); }
        b.drawSculptedAirRibbon(pts, { width: lerp(4.8 - wave * 0.6, 1.4, wu), energy: wf * (wave === 0 ? 0.94 : 0.82), sheen: 0.26 }, BOUNDS);
      }
    }
    if (t < T_SLAM + 0.48) {
      const su = seg(t, T_SLAM, T_SLAM + 0.44);
      b.drawWindShearSlash(-8, 12, -98, -42, 12, 8.0, su, t, S + 409, BOUNDS);
      b.drawWindShearSlash(8, 12, 98, -42, -12, 8.0, su, t, S + 439, BOUNDS);
    }
  }
  for (let i = 0; i < 36; i++) {
    const r = rng(S + 613, i), isP = i < 16, age = t - (isP ? 0.24 + r.range(0, 1.05) : T_SLAM + r.range(0, 0.52)), life = r.range(0.22, 0.44);
    if (age < 0 || age > life) continue;
    const u = age / life, lf = Math.sin(u * Math.PI) * endFade;
    if (isP) b.drawWindNeedle(r.range(-26, 26), lerp(EYE_Y + 8, 10, ease.inQuad(u)), 0, 220, lerp(18, 8, u), lf * 0.9, BOUNDS, 0.18);
    else {
      const side = i % 2 === 0 ? 1 : -1, spd = r.range(115, 225), rise = -r.range(18, 68), dist = spd * (1 - Math.exp(-age * 2.5)) / 2.5;
      b.drawWindNeedle(side * (12 + dist), 6 + rise * age * 0.85, side * spd, rise, lerp(18, 6, u), lf, BOUNDS, 0.20);
    }
  }
  for (let i = 0; i < 24; i++) {
    const r = rng(S + 797, i), born = T_SLAM + r.range(0, 0.48), life = Math.min(r.range(0.75, 1.25), Math.max(0.16, T_END - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life, side = i % 2 === 0 ? 1 : -1, spd = r.range(64, 154), tr = spd * (1 - Math.exp(-age * 2.2)) / 2.2;
    b.drawNaturalLeaf(side * (10 + tr), 8 - Math.sin(u * Math.PI) * r.range(18, 68) + Math.sin(age * 9 + i) * 3, age * side * 9.5, age * 15 + i, r.range(0.82, 1.22), i, smooth(0, 0.08, u) * (1 - smooth(0.70, 1, u)) * endFade, BOUNDS);
  }
  for (let i = 0; i < 50; i++) {
    const r = rng(S + 971, i), born = T_SLAM + r.range(-0.04, 0.62), life = Math.min(r.range(0.55, 1.15), Math.max(0.14, T_END - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life, ang = r.range(-Math.PI * 0.94, -0.06), spd = r.range(42, 148), tr = spd * (1 - Math.exp(-age * 2.4)) / 2.4;
    b.drawWindMote(Math.cos(ang) * (10 + tr), 6 + Math.sin(ang) * (8 + tr) * 0.56 + Math.sin(age * 5 + i) * 3, Math.cos(ang) * spd * 0.4, Math.sin(ang) * spd * 0.25, smooth(0, 0.10, u) * (1 - smooth(0.55, 1, u)) * endFade, r.chance(0.28), 0.45 + 0.65 * Math.pow(0.5 + 0.5 * Math.sin(t * 23 + i * 2.9), 1.4), BOUNDS);
  }
  if (slamFlash > 0.06) b.drawBarometricFlash(0, 2, 54 * slamFlash + 10, slamFlash * 0.74, S + 1181, BOUNDS);
  b.flushAll();
}

function renderGaleSliceCut(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam, 'gale');
  const S = ((fx?.seed ?? 27) | 0) * 29, br = windBreath(t, S);
  const BOUNDS = [-86, 85, -100, 44], T_ARC1 = 0.14, T_ARC2 = 0.38, T_END = 1.40;
  const endFade = 1 - smooth(1.02, T_END, t);
  if (endFade <= 0.01) return;

  const mistEnv = smooth(0, 0.12, t) * (1 - smooth(0.76, 1.32, t)) * endFade;
  if (mistEnv > 0.02) b.drawAeroMistField(-2, -20, lerp(28, 60, smooth(0, 0.48, t)), lerp(18, 38, smooth(0, 0.48, t)), t, S + 7, 0.68 * mistEnv * br, 4.4);

  const ribEnv = smooth(0, 0.14, t) * (1 - smooth(0.74, 1.28, t)) * endFade, ribbonSets = [];
  if (ribEnv > 0.03) {
    for (let rIdx = 0; rIdx < 3; rIdx++) {
      const pts = [], basePhase = rIdx * 2.1 + t * (8.4 + rIdx * 0.9), expand = smooth(0.04, 0.56, t);
      const radX = lerp(24, 54, expand) * (rIdx === 0 ? 1.04 : rIdx === 1 ? 0.88 : 0.72), radY = lerp(10, 20, expand) * (rIdx === 2 ? 0.85 : 1.0);
      const tilt = rIdx === 0 ? -0.26 : rIdx === 1 ? 0.28 : -0.10, ct = Math.cos(tilt), stT = Math.sin(tilt);
      const riseY = -8 - rIdx * 10 - smooth(0.32, 1.15, t) * (18 + rIdx * 8);
      for (let i = 0; i <= 22; i++) {
        const f = i / 22, a = basePhase + f * 3.6, lx = Math.cos(a) * radX, ly = Math.sin(a) * radY;
        pts.push({ x: -2 + lx * ct - ly * stT, y: riseY + lx * stT + ly * ct - f * 12, z: Math.sin(a) });
      }
      ribbonSets.push({ pts, rIdx });
    }
    for (const { pts, rIdx } of ribbonSets) b.drawSculptedAirRibbon(pts.filter((q) => q.z < 0.15), { width: rIdx === 0 ? 3.2 : 2.4, energy: 0.72 * ribEnv, sheen: 0.24, headBias: 0.55 }, BOUNDS);
  }

  const drawCrescent = (cx, cy, rx, ry, tilt, a0, a1, maxThick, u01, sd) => {
    const head = ease.outExpo(clamp(u01 * 2.15, 0, 1)), tail = ease.inQuad(clamp((u01 - 0.18) / 0.82, 0, 1));
    if (head <= tail + 0.02) return;
    const fade = smooth(0, 0.08, u01) * (1 - smooth(0.56, 1, u01));
    if (fade <= 0.02) return;
    const pad = Math.ceil(Math.max(rx, ry) + maxThick + 6);
    b.drawField(8, Math.max(BOUNDS[0], Math.floor(cx - pad)), Math.max(BOUNDS[2], Math.floor(cy - pad)), Math.min(BOUNDS[1], Math.ceil(cx + pad)), Math.min(BOUNDS[3], Math.ceil(cy + pad)), t, sd, [cx, cy, rx, ry], [tilt, a0, a1, maxThick], [head, tail, fade, 1]);
    const tipA = lerp(a0, a1, head), tlx = Math.cos(tipA) * rx, tly = Math.sin(tipA) * ry, ct = Math.cos(tilt), stT = Math.sin(tilt);
    const gx = cx + tlx * ct - tly * stT, gy = cy + tlx * stT + tly * ct;
    if (gx > BOUNDS[0] + 10 && gx < BOUNDS[1] - 10 && gy > BOUNDS[2] + 10 && gy < BOUNDS[3] - 10) b.glow(gx, gy, 15, b.ramp.glowCore, 0.38 * fade);
  };

  const u1 = seg(t, T_ARC1, T_ARC1 + 0.42);
  if (u1 > 0 && u1 < 1) drawCrescent(4, -16, 56, 34, -0.34, -0.35, -2.85, 12.5, u1, S + 17);
  const f1 = Math.exp(-Math.pow((t - 0.21) / 0.065, 2));
  if (f1 > 0.05) b.drawBarometricFlash(-2, -24, 26, f1 * 0.90, S + 23, BOUNDS);

  const u2 = seg(t, T_ARC2, T_ARC2 + 0.50);
  if (u2 > 0 && u2 < 1) {
    drawCrescent(-4, -24, 64, 38, 0.30, 0.45, 2.95, 14.5, u2, S + 41);
    const u2I = seg(t, T_ARC2 + 0.04, T_ARC2 + 0.48);
    if (u2I > 0 && u2I < 1) drawCrescent(-2, -22, 44, 25, 0.34, 0.35, 2.85, 8.5, u2I, S + 53);
  }
  const f2 = Math.exp(-Math.pow((t - 0.45) / 0.075, 2));
  if (f2 > 0.05) b.drawBarometricFlash(-4, -22, 32, f2 * 1.05, S + 59, BOUNDS);

  if (ribEnv > 0.03) {
    for (const { pts, rIdx } of ribbonSets) b.drawSculptedAirRibbon(pts.filter((q) => q.z >= -0.10), { width: rIdx === 0 ? 3.4 : 2.6, energy: 0.94 * ribEnv, sheen: 0.38, headBias: 0.68 }, BOUNDS);
  }
  for (let i = 0; i < 24; i++) {
    const r = rng(S + 83, i), isS = i >= 12, age = t - ((isS ? 0.40 : 0.16) + r.range(0, 0.12)), life = r.range(0.28, 0.62);
    if (age <= 0 || age >= life) continue;
    const u = age / life, ang = (isS ? 2.45 : -2.35) + r.range(-0.65, 0.65), spd = r.range(76, 152), vx = Math.cos(ang) * spd, vy = Math.sin(ang) * spd - 14;
    b.drawWindNeedle(r.range(-18, 28) + vx * age * 0.56, -22 + r.range(-20, 18) + vy * age * 0.56, vx, vy, r.range(8, 17), smooth(0, 0.12, u) * (1 - smooth(0.50, 1, u)) * endFade, BOUNDS, 0.26);
  }
  for (let i = 0; i < 18; i++) {
    const r = rng(S + 167, i), age = t - (0.06 + r.range(0, 0.40)), life = r.range(0.54, 0.96);
    if (age <= 0 || age >= life) continue;
    const u = age / life, orbit = r.range(0, TAU) + age * r.range(4.5, 8.2), rad = lerp(18, 62, ease.outCubic(u));
    b.drawNaturalLeaf(-2 + Math.cos(orbit) * rad - age * 18, -10 + Math.sin(orbit) * rad * 0.44 - age * r.range(24, 54), orbit + r.range(-1, 1), age * r.range(7, 13), r.range(0.85, 1.22), i, smooth(0, 0.12, u) * (1 - smooth(0.56, 1, u)) * endFade, BOUNDS);
  }
  for (let i = 0; i < 22; i++) {
    const r = rng(S + 257, i), age = t - (0.12 + r.range(0, 0.42)), life = r.range(0.38, 0.82);
    if (age <= 0 || age >= life) continue;
    const u = age / life, ang = r.range(0, TAU), spd = r.range(20, 56), vx = Math.cos(ang) * spd - 20, vy = Math.sin(ang) * spd - 16;
    b.drawWindMote(r.range(-22, 22) + vx * age * 0.62, -20 + r.range(-20, 18) + vy * age * 0.62, vx, vy, smooth(0, 0.12, u) * (1 - smooth(0.52, 1, u)) * endFade, i % 3 === 0, 0.55 + 0.45 * Math.sin(t * r.range(16, 28) + i * 2.9), BOUNDS);
  }
  b.flushAll();
}

function renderWindbindSnare(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam, 'spirit');
  const S = ((fx?.seed ?? 229) | 0) * 29, BOUNDS = [-82, 81, -156, 31], T_END = 1.72;
  const endFade = 1 - smooth(1.32, T_END, t);
  if (endFade <= 0.01) return;
  const pl = ckWindPulse(t, S + 3), slam1 = Math.exp(-Math.pow((t - 0.36) / 0.080, 2)), slam2 = Math.exp(-Math.pow((t - 0.78) / 0.092, 2));
  const inB = (x, y, pad = 4) => x >= BOUNDS[0] + pad && x <= BOUNDS[1] - pad && y >= BOUNDS[2] + pad && y <= BOUNDS[3] - pad;

  const drawShock = (cx, cy, rx, ry, bw, inten, sd) => {
    const px = Math.ceil(bw * 1.6 + 6), py = Math.ceil(bw * 0.8 + 5);
    b.drawField(10, Math.max(BOUNDS[0], Math.floor(cx - rx - px)), Math.max(BOUNDS[2], Math.floor(cy - ry - py)), Math.min(BOUNDS[1], Math.ceil(cx + rx + px)), Math.min(BOUNDS[3], Math.ceil(cy + ry + py)), t, sd, [cx, cy, rx, ry], [bw, inten, 0, 0]);
  };

  if (t > 0 && t < 0.56) {
    const eyeFade = smooth(0, 0.16, t) * (1 - smooth(0.32, 0.56, t)), eyeRx = lerp(42, 22, ease.inQuad(seg(t, 0, 0.34)));
    drawShock(0, -126, eyeRx, eyeRx * 0.30, 5.2, eyeFade * 0.86 * pl, S + 7);
    b.drawWindBloom(0, -126, 14, 28, 0.46 * eyeFade);
  }
  const floorEnv = smooth(0.10, 0.34, t) * (1 - smooth(1.24, T_END, t));
  if (floorEnv > 0.02) {
    const poolRx = lerp(24, 58, ease.outCubic(seg(t, 0.28, 0.86)));
    b.drawGroundDraftPool(0, 5, poolRx, poolRx * 0.34, (0.30 + 0.40 * slam1 + 0.46 * slam2) * floorEnv * pl);
    if (t >= 0.32) b.drawWindScours(makeWindScours(S, 8, 18, 46, 1), t - 0.30, clamp(floorEnv * (0.58 + 0.46 * slam2), 0, 1.05), BOUNDS);
  }
  const plunge = ease.inQuart(seg(t, 0.20, 0.35)), pillarFade = smooth(0.20, 0.27, t) * (1 - smooth(1.06, 1.48, t));
  if (pillarFade > 0.02 && plunge > 0.02) {
    const clearDown = ease.inQuad(seg(t, 1.02, 1.46)), topY = lerp(-148, -18, clearDown), botY = lerp(-128, 6, plunge);
    const surge = clamp(slam1 * 0.95 + slam2 * 1.15, 0, 1.2), colR = lerp(16, 22, surge) * (1 - clearDown * 0.45) * (0.94 + 0.06 * pl);
    const maxR = colR * 1.85;
    b.drawField(11, Math.max(BOUNDS[0], Math.floor(-maxR - 8)), Math.max(BOUNDS[2], Math.floor(topY - 6)), Math.min(BOUNDS[1], Math.ceil(maxR + 8)), Math.min(BOUNDS[3], Math.ceil(botY + 8)), t, S + 41, [topY, botY, colR, surge], [pillarFade, 0, 0, 0]);
  }
  const sw1 = seg(t, 0.34, 0.88);
  if (sw1 > 0 && sw1 < 1) { const rx = lerp(14, 72, ease.outExpo(sw1)); drawShock(0, 5, rx, rx * 0.32, lerp(8.4, 3.0, sw1), smooth(0, 0.08, sw1) * (1 - ease.inQuad(seg(sw1, 0.34, 1))) * 1.04 * pl, S + 83); }
  const sw2 = seg(t, 0.76, 1.44);
  if (sw2 > 0 && sw2 < 1) { const rx = lerp(16, 76, ease.outExpo(sw2)); drawShock(0, 5, rx, rx * 0.32, lerp(9.6, 3.2, sw2), smooth(0, 0.07, sw2) * (1 - ease.inQuad(seg(sw2, 0.36, 1))) * 1.08 * pl, S + 113); }
  const sw3 = seg(t, 0.86, 1.56);
  if (sw3 > 0 && sw3 < 1) { const rx = lerp(14, 46, ease.outCubic(sw3)); drawShock(0, 5, rx, rx * 0.33, lerp(6.2, 2.4, sw3), smooth(0, 0.12, sw3) * (1 - ease.inQuad(seg(sw3, 0.44, 1))) * 0.88 * pl, S + 149); }

  if (slam1 > 0.06) b.drawWindBloom(0, -4, 22, 46, 0.68 * slam1);
  if (slam2 > 0.06) b.drawWindBloom(0, -4, 26, 54, 0.82 * slam2);

  const drawSkimmers = (t0, count, sd) => {
    const u = seg(t, t0, t0 + 0.54);
    if (u <= 0 || u >= 1) return;
    const fade = smooth(0, 0.10, u) * (1 - ease.inQuad(seg(u, 0.42, 1)));
    for (let i = 0; i < count; i++) {
      const r = rng(S + sd, i), ang = (i / count) * TAU + r.range(-0.18, 0.18), distR = lerp(r.range(8, 15), r.range(48, 72), ease.outCubic(u));
      const px = Math.cos(ang) * distR, py = 5 + Math.sin(ang) * distR * 0.32 - u * r.range(2, 10);
      if (inB(px, py, 7)) b.drawAeroRibbon(px, py, Math.cos(ang) * 140 - Math.sin(ang) * 28, Math.sin(ang) * 44 - 8, lerp(r.range(12, 19), 6, u), lerp(2.4, 1.1, u), r.range(-3, 3), fade, BOUNDS);
    }
  };
  drawSkimmers(0.35, 10, 211); drawSkimmers(0.77, 12, 251);

  for (let i = 0; i < 16; i++) {
    const r = rng(S + 307, i), age = t - r.range(0.18, 0.92), life = r.range(0.22, 0.38);
    if (age <= 0 || age >= life) continue;
    const u = age / life, px = r.range(-26, 26) * (1 - u * 0.25), py = lerp(r.range(-146, -98), r.range(-12, 8), ease.inQuad(u));
    if (inB(px, py, 6)) b.drawAeroRibbon(px, py, r.range(-12, 12), 210, r.range(12, 20), r.range(1.4, 2.2), r.range(-1.6, 1.6), smooth(0, 0.18, u) * (1 - ease.inQuad(seg(u, 0.55, 1))) * endFade * 0.92, BOUNDS);
  }
  for (let i = 0; i < 16; i++) {
    const r = rng(S + 409, i), age = t - r.range(0.34, 0.92), life = r.range(0.62, 0.96);
    if (age <= 0 || age >= life) continue;
    const u = age / life, fade = smooth(0, 0.12, u) * (1 - smooth(0.66, 1, u)) * endFade;
    if (fade <= 0.06) continue;
    const ang = r.range(0, TAU) + age * r.range(1.2, 2.6) * r.sign(), rad = lerp(r.range(12, 22), r.range(44, 72), ease.outCubic(u));
    const px = Math.cos(ang) * rad, py = 4 + Math.sin(ang) * rad * 0.33 - Math.sin(u * Math.PI) * r.range(8, 22);
    if (inB(px, py, 5)) b.drawPixelLeaf(px, py, ang, age * r.range(8, 14) + i, r.range(0.84, 1.22), fade, BOUNDS);
  }
  for (let i = 0; i < 24; i++) {
    const r = rng(S + 521, i), isSlam = i < 14, age = t - (isSlam ? r.range(0.35, 0.88) : r.range(0.60, 1.18)), life = r.range(0.40, 0.68);
    if (age <= 0 || age >= life) continue;
    const u = age / life, energy = smooth(0, 0.14, u) * (1 - ease.inQuad(seg(u, 0.50, 1))) * endFade, ang = r.range(0, TAU);
    let px, py, vx, vy;
    if (isSlam) { const rad = lerp(r.range(10, 18), r.range(48, 76), ease.outCubic(u)); px = Math.cos(ang) * rad; py = 4 + Math.sin(ang) * rad * 0.34 - Math.sin(u * Math.PI) * r.range(6, 18); vx = Math.cos(ang) * 90; vy = Math.sin(ang) * 28; }
    else { px = r.range(-36, 36) + Math.sin(age * 4 + i) * 4; py = lerp(r.range(-92, -40), r.range(-6, 12), ease.outQuad(u)); vx = 0; vy = 42; }
    if (inB(px, py, 4)) b.drawWindSpark(px, py, vx, vy, energy * 0.94, i % 3 === 0 ? 2.1 : 1.25, 0.54 + 0.46 * Math.sin(t * 14 + i * 2.1), BOUNDS);
  }
  b.flushAll();
}

function renderDebuffSlow(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam, 'spirit');
  const { H } = b.ramp, D = 1.8, S = ((fx?.seed ?? 433) | 0) * 37, phase = wrap(t, D) / D, pa = phase * TAU, breath = ckWindLoopPulse(phase, S + 3);
  const BOUNDS = [-44, 43, -82, 16];
  b.drawGroundDraftPool(0, 3, 29, 9.5, 0.34 * breath);
  const rx = 26 + Math.sin(pa) * 1.5;
  b.drawField(12, Math.max(BOUNDS[0], Math.floor(-rx - 9)), Math.max(BOUNDS[2], -13), Math.min(BOUNDS[1], Math.ceil(rx + 9)), Math.min(BOUNDS[3], 19), t, S + 31, [3, rx, 8.5, 3.2], [phase, breath, 0, 0]);
  loopedParticles(t, D, 6, S + 113, (r) => ({ x0: r.range(-22, 22), y0: r.range(-66, -42), vy: r.range(28, 40), len: r.range(7, 12), life: r.range(0.75, 1.15), ph: r.range(0, TAU) }), (q, age) => {
    const env = Math.sin((age / q.life) * Math.PI);
    if (env <= 0.10) return;
    const px = q.x0 + Math.sin(pa + q.ph) * 2.0, py = q.y0 + age * q.vy;
    if (px < BOUNDS[0] + 4 || px > BOUNDS[1] - 4 || py < BOUNDS[2] + 8 || py > BOUNDS[3] - 4) return;
    const topY = Math.max(BOUNDS[2] + 3, py - q.len * (0.55 + 0.45 * env)), midY = (topY + py) * 0.5;
    b.line(px, topY, px, midY, H[5], BOUNDS); b.line(px, midY, px, py, env > 0.65 ? H[2] : H[3], BOUNDS); b.glow(px, py, 3.8, H[3], 0.24 * env);
  });
  loopedParticles(t, D, 6, S + 197, (r, i) => ({ a0: r.range(0, TAU), rad: r.range(16, 25), y0: r.range(-48, -22), vy: r.range(12, 20), spin: r.range(1.6, 2.6) * (i % 2 === 0 ? 1 : -1), tumble0: r.range(0, TAU), scaleK: r.range(0.78, 1.06), life: r.range(1.05, 1.60) }), (q, age) => {
    const env = Math.sin((age / q.life) * Math.PI);
    if (env <= 0.08) return;
    const a = q.a0 + age * q.spin, px = Math.cos(a) * q.rad, py = q.y0 + age * q.vy + Math.sin(a) * 4.0;
    if (px >= BOUNDS[0] + 4 && px <= BOUNDS[1] - 4 && py >= BOUNDS[2] + 4 && py <= BOUNDS[3] - 4) b.drawPixelLeaf(px, py, a + Math.PI * 0.5, q.tumble0 + age * 5.2, q.scaleK, env * 0.88, BOUNDS);
  });
  loopedParticles(t, D, 14, S + 431, (r, i) => ({ x0: r.range(-24, 24), y0: r.range(-56, -20), vy: r.range(14, 24), swayAmp: r.range(2.2, 4.8), swayFreq: r.int(1, 2), life: r.range(0.90, 1.50), glint: i % 4 === 0, ph: r.range(0, TAU) }), (q, age) => {
    const env = Math.sin((age / q.life) * Math.PI);
    if (env <= 0.06) return;
    const px = q.x0 + Math.sin(pa * q.swayFreq + q.ph) * q.swayAmp, py = q.y0 + age * q.vy;
    if (px >= BOUNDS[0] + 3 && px <= BOUNDS[1] - 3 && py >= BOUNDS[2] + 3 && py <= BOUNDS[3] - 3) b.drawWindSpark(px, py, 0, q.vy, env * 0.84, q.glint ? 2.0 : 1.2, clamp(0.55 + 0.45 * Math.sin(pa * 2 + q.ph), 0, 1), BOUNDS);
  });
  b.flushAll();
}

const SQ_CRESCENTS = [
  { t0: 0.16, dur: 0.62, cx0: 76, cx1: 28, cy: -36, rx: 46, ry: 40, tilt: 0.16, a0: Math.PI - 1.20, a1: Math.PI + 1.28, maxThick: 19, sd: 13 },
  { t0: 0.62, dur: 0.66, cx0: 20, cx1: -34, cy: -40, rx: 54, ry: 46, tilt: 0.12, a0: Math.PI - 1.28, a1: Math.PI + 1.32, maxThick: 22, sd: 41 },
  { t0: 1.12, dur: 0.72, cx0: -34, cx1: -90, cy: -42, rx: 58, ry: 50, tilt: 0.10, a0: Math.PI - 1.32, a1: Math.PI + 1.38, maxThick: 24, sd: 73 },
];
const SQ_VORTICES = [
  { cx: 40, cy: 6, t0: 0.26, t1: 1.34, h: 74, r: 15, peakT: 0.54, sd: 17 },
  { cx: -24, cy: 8, t0: 0.72, t1: 1.80, h: 86, r: 17, peakT: 1.04, sd: 53 },
  { cx: -90, cy: 6, t0: 1.18, t1: 2.22, h: 98, r: 19, peakT: 1.54, sd: 89 },
];
const SQ_SHEARS = [
  { t0: 0.36, dur: 0.42, x0: 84, y0: -68, x1: -12, y1: -14, bow: 13, w: 8.4, sd: 11 },
  { t0: 0.46, dur: 0.40, x0: 76, y0: -16, x1: -24, y1: -64, bow: -11, w: 7.2, sd: 23 },
  { t0: 0.84, dur: 0.44, x0: 36, y0: -78, x1: -86, y1: -14, bow: 15, w: 9.2, sd: 37 },
  { t0: 0.94, dur: 0.42, x0: 22, y0: -18, x1: -98, y1: -72, bow: -12, w: 8.0, sd: 47 },
  { t0: 1.32, dur: 0.50, x0: -6, y0: -86, x1: -148, y1: -14, bow: 16, w: 10.4, sd: 61 },
  { t0: 1.44, dur: 0.48, x0: 18, y0: -44, x1: -152, y1: -42, bow: -10, w: 9.4, sd: 79 },
];

function renderSquallSweep(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam, 'squall');
  const S = ((fx?.seed ?? 359) | 0) * 29, B = [-162, 97, -122, 19], T_END = 2.28;
  const endFade = 1 - smooth(1.86, T_END, t);
  if (endFade <= 0.01) return;
  const pl = ckWindPulse(t, S + 3);
  const inB = (x, y, pad = 4) => x >= B[0] + pad && x <= B[1] - pad && y >= B[2] + pad && y <= B[3] - pad;

  const frontU = seg(t, 0.04, 1.98), floorFade = smooth(0.04, 0.24, t) * (1 - smooth(1.66, 2.20, t));
  if (floorFade > 0.02) b.drawGroundDraftPool(lerp(66, -112, ease.outQuad(clamp(frontU * 1.04, 0, 1))), 6, 68, 14, 0.38 * floorFade * pl);

  for (let i = 0; i < 3; i++) {
    const ed = SQ_VORTICES[i], u = seg(t, ed.t0, ed.t1);
    if (u > 0 && u < 1) {
      const env = Math.sin(u * Math.PI), sx = ed.cx - u * 16;
      b.drawGroundDraftPool(sx, ed.cy, ed.r * 2.1, ed.r * 0.58, 0.34 * env * pl);
      const scours = makeWindScours(S * 11 + i, 6, 14, 34, i % 2 === 0 ? 1 : -1).map((sc) => ({ ...sc, pts: sc.pts.map(([px, py]) => [clamp(px + sx, B[0] + 4, B[1] - 4), clamp(py + ed.cy, B[2] + 4, B[3] - 4)]) }));
      b.drawWindScours(scours, t - ed.t0, env * 0.85, B);
      const rise = ease.outCubic(clamp(u * 2.5, 0, 1)), fade = smooth(0, 0.13, u) * (1 - ease.inQuad(seg(u, 0.52, 1)));
      if (fade > 0.02) {
        const h = ed.h * rise, rBase = ed.r * (0.72 + 0.28 * rise) * (1 - smooth(0.66, 1, u) * 0.45), shiftX = -u * 18;
        b.drawField(15, Math.max(B[0], Math.floor(ed.cx + shiftX - rBase * 2.0 - 18)), Math.max(B[2], Math.floor(ed.cy - h - 6)), Math.min(B[1], Math.ceil(ed.cx + shiftX + rBase * 1.8 + 8)), Math.min(B[3], Math.ceil(ed.cy + 6)), t, S + ed.sd, [ed.cx, ed.cy, h, rBase], [shiftX, fade, 0, 0]);
      }
    }
    const burst = Math.exp(-Math.pow((t - ed.peakT) / 0.095, 2));
    if (burst > 0.08) b.drawWindBloom(ed.cx - 8, ed.cy - ed.h * 0.42, 18, 40, 0.68 * burst);
  }
  for (const cr of SQ_CRESCENTS) {
    const u = seg(t, cr.t0, cr.t0 + cr.dur);
    if (u <= 0.01 || u >= 0.99) continue;
    const head = ease.outExpo(clamp(u * 2.10, 0, 1)), tail = ease.inQuad(clamp((u - 0.16) / 0.84, 0, 1)), fade = smooth(0, 0.09, u) * (1 - smooth(0.56, 1, u));
    if (head <= tail + 0.02 || fade <= 0.02) continue;
    const cx = lerp(cr.cx0, cr.cx1, ease.outQuad(u)), pad = Math.ceil(Math.max(cr.rx, cr.ry) + cr.maxThick + 6);
    b.drawField(13, Math.max(B[0], Math.floor(cx - pad)), Math.max(B[2], Math.floor(cr.cy - pad)), Math.min(B[1], Math.ceil(cx + pad)), Math.min(B[3], Math.ceil(cr.cy + pad)), t, S + cr.sd, [cx, cr.cy, cr.rx, cr.ry], [cr.tilt, cr.a0, cr.a1, cr.maxThick], [head, tail, fade, 1]);
  }
  for (const sh of SQ_SHEARS) {
    const u = seg(t, sh.t0, sh.t0 + sh.dur);
    if (u <= 0.01 || u >= 0.99) continue;
    const head = ease.outExpo(clamp(u * 2.25, 0, 1)), tail = ease.inQuad(clamp((u - 0.16) / 0.84, 0, 1)), fade = smooth(0, 0.08, u) * (1 - smooth(0.52, 1, u));
    if (head <= tail + 0.02 || fade <= 0.02) continue;
    const dx = sh.x1 - sh.x0, dy = sh.y1 - sh.y0, len = Math.hypot(dx, dy);
    if (len < 6) continue;
    const pad = Math.ceil(Math.abs(sh.bow) + sh.w * 1.4 + 4);
    b.drawField(14, Math.max(B[0], Math.floor(Math.min(sh.x0, sh.x1) - pad)), Math.max(B[2], Math.floor(Math.min(sh.y0, sh.y1) - pad)), Math.min(B[1], Math.ceil(Math.max(sh.x0, sh.x1) + pad)), Math.min(B[3], Math.ceil(Math.max(sh.y0, sh.y1) + pad)), t, S + sh.sd, [sh.x0, sh.y0, dx / len, dy / len], [len, sh.bow, sh.w, head], [tail, fade, 0, 0]);
  }
  for (let i = 0; i < 24; i++) {
    const r = rng(S + 211, i), age = t - r.range(0.04, 1.46), life = r.range(0.46, 0.78);
    if (age <= 0 || age >= life) continue;
    const u = age / life, env = smooth(0, 0.14, u) * (1 - ease.inQuad(seg(u, 0.56, 1))) * endFade;
    const px = lerp(r.range(58, 94), r.range(-154, -84), ease.outQuad(u)), py = r.range(-92, 0) + Math.sin(u * TAU * 1.25 + i) * r.range(7, 15) - u * 10;
    if (inB(px, py, 8)) b.drawAeroRibbon(px, py, -r.range(180, 260), -16 + Math.cos(u * TAU + i) * 28, r.range(20, 34) * (0.65 + 0.35 * env), r.range(1.9, 3.1), r.range(-5.5, 5.5), env, B);
  }
  for (let i = 0; i < 34; i++) {
    const r = rng(S + 331, i), age = t - r.range(0.08, 1.50), life = r.range(0.55, 0.92);
    if (age <= 0 || age >= life) continue;
    const u = age / life, fade = smooth(0, 0.12, u) * (1 - smooth(0.66, 1, u)) * endFade;
    if (fade <= 0.06) continue;
    const px = lerp(r.range(54, 92), r.range(-156, -74), ease.outQuad(u)), py = r.range(-94, 4) + Math.sin(age * r.range(6, 11) + i) * 11 - u * r.range(4, 18);
    if (inB(px, py, 5)) b.drawPixelLeaf(px, py, Math.PI + Math.sin(age * 5 + i) * 0.55, age * r.range(9, 15) + i, r.range(0.84, 1.24), fade, B);
  }
  for (let i = 0; i < 46; i++) {
    const r = rng(S + 463, i), age = t - r.range(0.08, 1.62), life = r.range(0.40, 0.72);
    if (age <= 0 || age >= life) continue;
    const u = age / life, px = lerp(r.range(48, 92), r.range(-156, -54), ease.outQuad(u)), py = r.range(-96, 8) + Math.sin(age * 7 + i * 1.7) * 9 - u * 12;
    if (inB(px, py, 4)) b.drawWindSpark(px, py, -r.range(120, 210), -14, smooth(0, 0.14, u) * (1 - ease.inQuad(seg(u, 0.52, 1))) * endFade * 0.94, i % 4 === 0 ? 2.1 : 1.25, 0.54 + 0.46 * Math.sin(t * 15 + i * 2.3), B);
  }
  b.flushAll();
}

function renderBenchGaleRend(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam, 'wind');
  const { C } = b.ramp, S = ((fx?.seed ?? 43) | 0) * 17, breath = windBreath(t, S);
  const T_C1 = 0.20, T_C2 = 0.48, T_C3 = 0.78, T_END = 1.80, BOUNDS = [-86, 86, -126, 36];
  const c1U = seg(t, T_C1, T_C1 + 0.72), c2U = seg(t, T_C2, T_C2 + 0.78), c3U = seg(t, T_C3, T_C3 + 0.82);
  const snap = Math.exp(-Math.pow((t - (T_C1 + 0.14)) / 0.12, 2)) + Math.exp(-Math.pow((t - (T_C2 + 0.14)) / 0.12, 2)) * 0.9 + Math.exp(-Math.pow((t - (T_C3 + 0.14)) / 0.14, 2)) * 0.8;

  const drawBlade = (cx, cy, rx, ry, tilt, aStart, aEnd, maxW, u01, sd) => {
    if (u01 <= 0.01 || u01 >= 0.99) return;
    const head = ease.outCubic(clamp(u01 * 1.48, 0, 1)), tail = ease.inQuad(clamp((u01 - 0.14) / 0.86, 0, 1)), fade = smooth(0, 0.08, u01) * (1 - smooth(0.62, 1, u01));
    if (head <= tail + 0.02 || fade <= 0.02) return;
    const ct = Math.abs(Math.cos(tilt)), stT = Math.abs(Math.sin(tilt)), mrx = rx + maxW * 0.6 + 6, mry = ry + maxW * 0.6 + 6;
    const ex = ct * mrx + stT * mry, ey = stT * mrx + ct * mry;
    b.drawField(16, Math.max(-86, Math.floor(cx - ex)), Math.max(-126, Math.floor(cy - ey)), Math.min(86, Math.ceil(cx + ex)), Math.min(36, Math.ceil(cy + ey)), t, sd, [cx, cy, rx, ry], [tilt, aStart, aEnd, maxW], [head, tail, fade, breath]);
  };
  const drawStream = (s0, s1, samples, wMax, fn, a01) => {
    if (s1 <= s0 + 0.02 || a01 <= 0.04) return;
    const pts = [];
    for (let i = 0; i <= samples; i++) { const f = i / samples; pts.push({ ...fn(lerp(s0, s1, f)), f }); }
    for (let i = 0; i < samples; i++) {
      const a = pts[i], bp = pts[i + 1], f = (a.f + bp.f) * 0.5, w = wMax * Math.pow(Math.sin(f * Math.PI), 0.75) * (0.4 + 0.6 * f) * a01;
      if (w < 0.35) continue;
      const dx = bp.x - a.x, dy = bp.y - a.y, len = Math.hypot(dx, dy) || 1, nx = -dy / len, ny = dx / len, front = a.z >= 0;
      if (w >= 1.5) { b.line(a.x - nx * w, a.y - ny * w, bp.x - nx * w, bp.y - ny * w, front ? C[6] : C[7], BOUNDS); b.line(a.x + nx * w * 0.85, a.y + ny * w * 0.85, bp.x + nx * w * 0.85, bp.y + ny * w * 0.85, front ? C[2] : C[5], BOUNDS); }
      if (w >= 0.8) b.line(a.x - nx * w * 0.45, a.y - ny * w * 0.45, bp.x - nx * w * 0.45, bp.y - ny * w * 0.45, front ? C[5] : C[6], BOUNDS);
      b.line(a.x, a.y, bp.x, bp.y, front ? (f > 0.65 ? C[1] : C[3]) : C[6], BOUNDS);
    }
  };

  if (t >= 0.04 && t < T_END) {
    const floorEnv = smooth(0.04, 0.22, t) * (1 - smooth(1.26, T_END, t));
    b.drawAeroMistField(0, 8, 64, 20, t, S + 31, (0.42 + 0.34 * snap) * floorEnv, 3.4);
    for (let ring = 0; ring < 2; ring++) {
      const rt = t - (0.14 + ring * 0.34);
      if (rt < 0 || rt > 0.88) continue;
      const ru = rt / 0.88, rf = Math.sin(ru * Math.PI), rad = lerp(22, 74 - ring * 8, ease.outCubic(ru));
      for (let arc = 0; arc < 2; arc++) {
        const a0 = arc * Math.PI + rt * (5.2 - ring) + ring * 1.2;
        drawStream(a0, a0 + lerp(2.1, 1.35, ru), 16, lerp(2.6, 1.1, ru), (s) => ({ x: Math.cos(s) * rad, y: 8 + Math.sin(s) * rad * 0.28, z: Math.sin(s) }), rf * 0.82);
      }
    }
  }
  if (t < 0.38) {
    const bu = seg(t, 0, 0.36), bf = Math.sin(bu * Math.PI);
    drawBlade(0, -22, lerp(64, 34, bu), lerp(24, 14, bu), -0.24, 2.9, -0.4, 10, bu, S + 111);
    for (let i = 0; i < 3; i++) {
      const a0 = (i / 3) * TAU + bu * 3.0, sEnd = bu * 1.1;
      drawStream(Math.max(0, sEnd - 0.55), sEnd, 14, 1.8, (s) => { const r = lerp(68, 16, ease.inQuad(clamp(s, 0, 1))), a = a0 + s * 2.2; return { x: Math.cos(a) * r, y: -14 + Math.sin(a) * r * 0.32 - s * 24, z: Math.sin(a) }; }, bf * 0.85);
    }
  }
  if (t >= 0.18 && t < 1.66) b.drawAeroMistField(0, -48, 66, 46, t, S + 157, 0.36 * smooth(0.18, 0.42, t) * (1 - smooth(1.16, 1.66, t)), 2.8);
  if (t >= T_C1 && t <= T_C1 + 0.74) {
    drawBlade(0, -34, 72, 26, -0.46, -2.95, 0.25, 22, c1U, S + 211);
    drawBlade(-4, -22, 60, 20, -0.34, -2.75, 0.15, 10, clamp(c1U - 0.08, 0, 1), S + 239);
  }
  if (t >= T_C2 && t <= T_C2 + 0.80) {
    drawBlade(2, -52, 74, 25, 0.44, -0.15, -3.25, 21, c2U, S + 307);
    drawBlade(6, -66, 58, 18, 0.32, -0.25, -3.05, 9.5, clamp(c2U - 0.09, 0, 1), S + 349);
  }
  if (t >= T_C3 && t <= T_C3 + 0.84) drawBlade(-2, -74, 66, 22, -0.18, -2.85, 0.45, 18, c3U, S + 409);

  if (t >= 0.16 && t < 1.72) {
    for (let strand = 0; strand < 3; strand++) {
      const su = clamp((t - (0.16 + strand * 0.14)) / 1.24, 0, 1);
      if (su <= 0 || su >= 1) continue;
      const head = ease.outQuad(clamp(su * 1.28, 0, 1)), tail = ease.inCubic(clamp((su - 0.28) / 0.72, 0, 1)), ts = strand % 2 === 0 ? 1 : -1, by = -14 - strand * 20;
      drawStream(tail, head, 24, strand === 0 ? 3.2 : 2.2, (s) => { const ang = -2.6 + s * TAU * 1.15 * ts + strand * 1.8; return { x: Math.cos(ang) * lerp(34, 66, s), y: by - s * 78 + Math.sin(ang) * lerp(12, 20, s), z: Math.sin(ang) }; }, Math.sin(su * Math.PI) * (strand === 0 ? 0.92 : 0.72));
    }
  }
  for (let i = 0; i < 20; i++) {
    const r = rng(S + 449, i), born = 0.14 + r.range(0, 1.05), life = Math.min(r.range(0.24, 0.48), Math.max(0.12, T_END - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const lu = age / life, lf = Math.sin(lu * Math.PI), dir = i % 2 === 0 ? 1 : -1, slope = (i % 3 - 1) * 0.28;
    const x = lerp(-66 * dir, 68 * dir, ease.outQuad(lu)), y = -r.range(8, 108) + x * slope * 0.35, sl = lerp(24, 10, lu) * lf;
    b.line(x - dir * sl, y - dir * sl * slope * 0.35, x, y, lf > 0.55 ? C[1] : C[4], BOUNDS);
    if (lf > 0.6) b.line(x - dir * sl * 0.55, y + 1, x, y + 1, C[6], BOUNDS);
  }
  for (let i = 0; i < 26; i++) {
    const r = rng(S + 601, i), born = 0.04 + r.range(0, 0.58), life = Math.min(r.range(0.82, 1.24), Math.max(0.16, 1.80 - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life, orbit = r.range(0, TAU) + ease.outQuad(u) * r.range(5.5, 10.5), rad = lerp(r.range(20, 48), r.range(38, 76), ease.outCubic(u));
    const x = Math.cos(orbit) * rad, y = lerp(r.range(-4, 12), -r.range(26, 114), ease.outQuad(u)) + Math.sin(orbit) * rad * 0.22;
    if (i < 15) b.drawNaturalLeaf(x, y, orbit + age * 8.5 * r.sign(), age * 11 + i, 1.12, i, 1.0, BOUNDS);
    else { const k = Math.sin(u * Math.PI); b.px(x, y, k > 0.55 ? C[2] : C[4], BOUNDS); if (i % 2 === 0 && k > 0.45) b.glow(x, y, 3.8, b.ramp.glowMist, 0.14 * k); }
  }
  if (snap > 0.06) b.glow(0, -48, 32, b.ramp.glowMist, 0.14 * Math.min(1, snap));
  b.flushAll();
}

// ============================================================================
// ON-HIT BURSTS (5)
// ============================================================================
function renderHitShearCut(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam, 'wind');
  const S = ((fx?.seed ?? 101) | 0) * 19, BOUNDS = [-64, 63, -64, 63], T_END = 0.58;
  const endFade = 1 - smooth(0.38, T_END, t);
  if (endFade <= 0.01) return;
  const u = seg(t, 0, T_END), snapFlash = Math.exp(-Math.pow((t - 0.05) / 0.065, 2));
  b.drawAeroMistField(0, 0, lerp(18, 46, ease.outQuad(u)), lerp(14, 34, ease.outQuad(u)), t, S + 7, (0.20 + 0.24 * snapFlash) * endFade, 4.5);
  b.drawWindShearSlash(-56, 36, 56, -38, -8, 9.2, clamp(u * 1.35, 0, 1), t, S + 23, BOUNDS);
  if (t >= 0.04) b.drawWindShearSlash(-44, 42, 48, -28, 7, 4.8, seg(t, 0.04, 0.46), t, S + 41, BOUNDS);
  if (t >= 0.03 && t < 0.48) {
    const su = seg(t, 0.03, 0.46), sf = smooth(0, 0.12, su) * (1 - smooth(0.45, 1, su)) * endFade, dist = lerp(6, 38, ease.outCubic(su));
    for (let side = -1; side <= 1; side += 2) {
      const pts = [];
      for (let k = 0; k <= 8; k++) { const a = (side > 0 ? -0.95 : 2.18) + (k / 8 - 0.5) * 1.15; pts.push({ x: Math.cos(a) * dist, y: Math.sin(a) * dist, z: 1 }); }
      b.drawSculptedAirRibbon(pts, { width: lerp(3.4, 1.1, su), energy: sf * 0.88, sheen: 0.28 }, BOUNDS);
    }
  }
  for (let i = 0; i < 16; i++) {
    const r = rng(S + 193, i), age = t - r.range(0, 0.12), life = r.range(0.18, 0.34);
    if (age < 0 || age > life) continue;
    const nu = age / life, ang = -0.58 + (i % 3 === 0 ? Math.PI : 0) + r.range(-0.32, 0.32), spd = r.range(120, 230), dist = spd * (1 - Math.exp(-age * 3.4)) / 3.4;
    b.drawWindNeedle(Math.cos(ang) * (4 + dist) + r.range(-6, 6), Math.sin(ang) * (4 + dist) + r.range(-6, 6), Math.cos(ang) * spd, Math.sin(ang) * spd, lerp(16, 5, nu), Math.sin(nu * Math.PI) * endFade, BOUNDS, 0.24);
  }
  for (let i = 0; i < 18; i++) {
    const r = rng(S + 311, i), born = r.range(0.02, 0.16), life = Math.min(r.range(0.26, 0.46), Math.max(0.12, T_END - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const ang = r.range(0, TAU), spd = r.range(45, 130), tr = spd * (1 - Math.exp(-age * 3.0)) / 3.0;
    b.drawWindMote(Math.cos(ang) * (4 + tr), Math.sin(ang) * (4 + tr), Math.cos(ang) * spd * 0.4, Math.sin(ang) * spd * 0.4, (1 - age / life) * endFade, r.chance(0.32), 0.7 + 0.3 * Math.sin(t * 32 + i), BOUNDS);
  }
  if (snapFlash > 0.08) b.drawBarometricFlash(0, 0, 32 * snapFlash + 6, snapFlash * 0.74, S + 419, BOUNDS);
  b.flushAll();
}

function renderHitVacuumSnap(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam, 'wind');
  const S = ((fx?.seed ?? 113) | 0) * 19, BOUNDS = [-64, 63, -64, 63], T_POP = 0.13, T_END = 0.62;
  const endFade = 1 - smooth(0.42, T_END, t);
  if (endFade <= 0.01) return;
  const pinchU = seg(t, 0, T_POP), popU = seg(t, T_POP, T_END), popFlash = Math.exp(-Math.pow((t - (T_POP + 0.03)) / 0.075, 2));
  if (t >= T_POP - 0.03) { const r = lerp(12, 52, ease.outCubic(popU)); b.drawAeroMistField(0, 0, r, r * 0.88, t, S + 7, (0.18 + 0.28 * popFlash) * endFade, 5.0); }
  if (t < T_POP + 0.05) {
    const pf = smooth(0, 0.03, t) * (1 - smooth(T_POP, T_POP + 0.05, t)), rOut = lerp(48, 12, ease.inCubic(pinchU)), rIn = Math.max(3, rOut - 20);
    for (let i = 0; i < 5; i++) {
      const a0 = (i / 5) * TAU + pinchU * 1.8, pts = [];
      for (let k = 0; k <= 8; k++) { const f = k / 8, r = lerp(rOut, rIn, f), a = a0 + f * 0.45; pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r, z: 1 }); }
      b.drawSculptedAirRibbon(pts, { width: 2.6, energy: pf * 0.90, sheen: 0.26 }, BOUNDS);
    }
  }
  if (t >= T_POP) {
    const rf = smooth(0, 0.08, popU) * (1 - smooth(0.45, 1, popU)) * endFade, radO = lerp(10, 54, ease.outCubic(popU)), radI = lerp(6, 36, ease.outQuad(popU));
    for (let a = 0; a < 4; a++) {
      const a0 = (a / 4) * TAU + popU * 2.2 + 0.3, pts = [];
      for (let k = 0; k <= 10; k++) { const ang = a0 + (k / 10) * lerp(1.18, 0.58, popU); pts.push({ x: Math.cos(ang) * radO, y: Math.sin(ang) * radO, z: 1 }); }
      b.drawSculptedAirRibbon(pts, { width: lerp(4.4, 1.2, popU), energy: rf * 0.92, sheen: 0.30 }, BOUNDS);
    }
    if (popU < 0.72) {
      const iF = (1 - popU / 0.72) * endFade;
      for (let a = 0; a < 3; a++) {
        const a0 = (a / 3) * TAU - popU * 3.1 + 1.0, pts = [];
        for (let k = 0; k <= 8; k++) { const ang = a0 + (k / 8) * 0.92; pts.push({ x: Math.cos(ang) * radI, y: Math.sin(ang) * radI, z: 1 }); }
        b.drawSculptedAirRibbon(pts, { width: lerp(3.0, 1.0, popU), energy: iF * 0.78, sheen: 0.22 }, BOUNDS);
      }
    }
    for (let i = 0; i < 16; i++) {
      const r = rng(S + 233, i), age = t - (T_POP + r.range(0, 0.08)), life = r.range(0.18, 0.34);
      if (age < 0 || age > life) continue;
      const nu = age / life, ang = (i / 16) * TAU + r.range(-0.16, 0.16), spd = r.range(110, 210), dist = spd * (1 - Math.exp(-age * 3.6)) / 3.6;
      b.drawWindNeedle(Math.cos(ang) * (6 + dist), Math.sin(ang) * (6 + dist), Math.cos(ang) * spd, Math.sin(ang) * spd, lerp(15, 5, nu), Math.sin(nu * Math.PI) * endFade, BOUNDS, 0.22);
    }
    for (let i = 0; i < 20; i++) {
      const r = rng(S + 389, i), born = T_POP + r.range(0, 0.12), life = Math.min(r.range(0.24, 0.44), Math.max(0.12, T_END - born)), age = t - born;
      if (age < 0 || age > life) continue;
      const ang = r.range(0, TAU), spd = r.range(48, 138), tr = spd * (1 - Math.exp(-age * 3.0)) / 3.0;
      b.drawWindMote(Math.cos(ang) * (5 + tr), Math.sin(ang) * (5 + tr), Math.cos(ang) * spd * 0.4, Math.sin(ang) * spd * 0.4, (1 - age / life) * endFade, r.chance(0.35), 0.6 + 0.4 * Math.sin(t * 30 + i), BOUNDS);
    }
  }
  if (popFlash > 0.08) b.drawBarometricFlash(0, 0, 34 * popFlash + 6, popFlash * 0.78, S + 509, BOUNDS);
  b.flushAll();
}

function renderHitGaleSpiral(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam, 'wind');
  const S = ((fx?.seed ?? 127) | 0) * 19, BOUNDS = [-64, 63, -64, 63], T_END = 0.66;
  const endFade = 1 - smooth(0.44, T_END, t);
  if (endFade <= 0.01) return;
  const u = seg(t, 0, T_END), snapFlash = Math.exp(-Math.pow((t - 0.06) / 0.08, 2)), mistR = lerp(14, 48, ease.outQuad(u));
  b.drawAeroMistField(0, 0, mistR, mistR * 0.85, t, S + 11, (0.18 + 0.22 * snapFlash) * endFade, 6.2);
  const armVis = smooth(0, 0.06, t) * (1 - smooth(0.38, T_END, t));
  if (armVis > 0.02) {
    const spin = ease.outQuad(u) * 5.8, maxR = lerp(14, 54, ease.outCubic(u));
    for (let arm = 0; arm < 3; arm++) {
      const a0 = (arm / 3) * TAU + spin, pts = [];
      for (let k = 0; k <= 16; k++) { const f = k / 16, rad = lerp(4, maxR, Math.pow(f, 0.82)), ang = a0 - f * 2.45; pts.push({ x: Math.cos(ang) * rad, y: Math.sin(ang) * rad * 0.82, z: Math.sin(ang + 0.6) }); }
      b.drawSculptedAirRibbon(pts, { width: lerp(5.0, 1.6, u), energy: armVis * 0.94, sheen: 0.28, headBias: 0.38 }, BOUNDS);
    }
    if (u < 0.75) {
      const iu = u / 0.75, iVis = Math.sin(iu * Math.PI) * endFade;
      for (let arm = 0; arm < 2; arm++) {
        const a0 = arm * Math.PI - spin * 1.15 + 0.8, pts = [];
        for (let k = 0; k <= 12; k++) { const f = k / 12, rad = lerp(5, 34 * ease.outQuad(iu), f), ang = a0 - f * 2.1; pts.push({ x: Math.cos(ang) * rad, y: Math.sin(ang) * rad * 0.82, z: 1 }); }
        b.drawSculptedAirRibbon(pts, { width: lerp(3.2, 1.0, iu), energy: iVis * 0.82, sheen: 0.24 }, BOUNDS);
      }
    }
  }
  for (let i = 0; i < 12; i++) {
    const r = rng(S + 263, i), age = t - r.range(0.02, 0.18), life = r.range(0.20, 0.36);
    if (age < 0 || age > life) continue;
    const nu = age / life, ang = (i / 12) * TAU + age * 7.5, rad = lerp(14, 52, ease.outQuad(nu));
    b.drawWindNeedle(Math.cos(ang) * rad, Math.sin(ang) * rad * 0.82, -Math.sin(ang) * 140 + Math.cos(ang) * 70, (Math.cos(ang) * 140 + Math.sin(ang) * 70) * 0.82, lerp(14, 5, nu), Math.sin(nu * Math.PI) * endFade, BOUNDS, 0.20);
  }
  for (let i = 0; i < 8; i++) {
    const r = rng(S + 419, i), born = r.range(0.02, 0.14), life = Math.min(r.range(0.36, 0.54), Math.max(0.14, T_END - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const lu = age / life, ang = (i / 8) * TAU + ease.outQuad(lu) * 3.8, rad = lerp(10, r.range(38, 56), ease.outCubic(lu));
    b.drawNaturalLeaf(Math.cos(ang) * rad, Math.sin(ang) * rad * 0.82, ang + age * 11, age * 16 + i, r.range(0.82, 1.18), i, (1 - lu * 0.7) * endFade, BOUNDS);
  }
  for (let i = 0; i < 18; i++) {
    const r = rng(S + 571, i), born = r.range(0.02, 0.18), life = Math.min(r.range(0.28, 0.48), Math.max(0.12, T_END - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const mu = age / life, ang = r.range(0, TAU) + age * 5.2, rad = lerp(8, r.range(32, 54), ease.outQuad(mu));
    b.drawWindMote(Math.cos(ang) * rad, Math.sin(ang) * rad * 0.82, -Math.sin(ang) * 70, Math.cos(ang) * 60, (1 - mu) * endFade, r.chance(0.30), 0.65 + 0.35 * Math.sin(t * 28 + i), BOUNDS);
  }
  if (snapFlash > 0.08) b.glow(0, 0, 20 * snapFlash + 5, b.ramp.glowCore, 0.22 * snapFlash);
  b.flushAll();
}

function renderHitMachPierce(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam, 'wind');
  const S = ((fx?.seed ?? 139) | 0) * 19, BOUNDS = [-48, 79, -64, 63], T_END = 0.56;
  const endFade = 1 - smooth(0.36, T_END, t);
  if (endFade <= 0.01) return;
  const u = seg(t, 0, T_END), flash = Math.exp(-Math.pow((t - 0.04) / 0.065, 2));
  b.drawAeroMistField(lerp(4, 28, ease.outQuad(u)), 0, lerp(16, 44, ease.outQuad(u)), lerp(12, 32, ease.outQuad(u)), t, S + 7, (0.18 + 0.22 * flash) * endFade, 4.8);

  const drawMach = (apexX, len, spreadY, u01, sd) => {
    const vis = smooth(0, 0.07, u01) * (1 - smooth(0.45, 1, u01));
    if (vis > 0.03) b.drawField(9, Math.max(BOUNDS[0], Math.floor(apexX - len - 6)), Math.max(BOUNDS[2], -Math.ceil(spreadY + 8)), Math.min(BOUNDS[1], Math.ceil(apexX + 6)), Math.min(BOUNDS[3], Math.ceil(spreadY + 8)), t, sd, [apexX, len, spreadY, vis]);
  };
  drawMach(lerp(8, 66, ease.outCubic(u)), lerp(24, 48, u), lerp(14, 44, ease.outCubic(u)), u, S + 31);
  if (t >= 0.04) { const u2 = seg(t, 0.04, T_END); drawMach(lerp(-4, 42, ease.outCubic(u2)), lerp(18, 36, u2), lerp(10, 32, ease.outCubic(u2)), u2, S + 67); }

  if (t < 0.44) {
    const ru = seg(t, 0, 0.42), rf = smooth(0, 0.08, ru) * (1 - smooth(0.45, 1, ru)) * endFade;
    for (let side = -1; side <= 1; side += 2) {
      const pts = [];
      for (let k = 0; k <= 10; k++) { const f = k / 10; pts.push({ x: -Math.sin(f * Math.PI * 0.85) * lerp(8, 26, ru) + (1 - f) * 6, y: side * lerp(4, 42 * ease.outCubic(ru), f), z: 1 }); }
      b.drawSculptedAirRibbon(pts, { width: lerp(3.6, 1.1, ru), energy: rf * 0.86, sheen: 0.24 }, BOUNDS);
    }
  }
  for (let i = 0; i < 16; i++) {
    const r = rng(S + 229, i), age = t - r.range(0, 0.10), life = r.range(0.16, 0.34);
    if (age < 0 || age > life) continue;
    const nu = age / life, ang = r.range(-0.68, 0.68), spd = r.range(150, 260), dist = spd * (1 - Math.exp(-age * 3.0)) / 3.0;
    b.drawWindNeedle(-6 + Math.cos(ang) * dist, Math.sin(ang) * dist * 0.86, Math.cos(ang) * spd, Math.sin(ang) * spd * 0.86, lerp(18, 6, nu), Math.sin(nu * Math.PI) * endFade, BOUNDS, 0.24);
  }
  for (let i = 0; i < 16; i++) {
    const r = rng(S + 397, i), born = r.range(0.02, 0.14), life = Math.min(r.range(0.24, 0.42), Math.max(0.12, T_END - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const ang = r.range(-0.95, 0.95), spd = r.range(60, 165), tr = spd * (1 - Math.exp(-age * 2.8)) / 2.8;
    b.drawWindMote(-4 + Math.cos(ang) * tr, Math.sin(ang) * tr * 0.85, Math.cos(ang) * spd * 0.4, Math.sin(ang) * spd * 0.3, (1 - age / life) * endFade, r.chance(0.32), 0.65 + 0.35 * Math.sin(t * 30 + i), BOUNDS);
  }
  if (flash > 0.08) b.drawBarometricFlash(2, 0, 28 * flash + 6, flash * 0.72, S + 523, BOUNDS);
  b.flushAll();
}

const GUST_CUTS = [[0.00, 0.30, -48, -16, 50, 14, -8, 6.2], [0.06, 0.30, 42, -36, -42, 34, 8, 5.8], [0.12, 0.32, -32, 42, 38, -40, -7, 5.6]];
function renderHitGustScatter(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam, 'wind');
  const S = ((fx?.seed ?? 151) | 0) * 19, BOUNDS = [-64, 63, -64, 63], T_END = 0.68;
  const endFade = 1 - smooth(0.46, T_END, t);
  if (endFade <= 0.01) return;
  const u = seg(t, 0, T_END), flash = Math.exp(-Math.pow((t - 0.08) / 0.085, 2));
  b.drawAeroMistField(0, 0, lerp(18, 54, ease.outCubic(u)), lerp(14, 44, ease.outCubic(u)), t, S + 7, (0.20 + 0.22 * flash) * endFade, 3.8);
  for (let i = 0; i < 3; i++) {
    const [t0, dur, x0, y0, x1, y1, bow, wid] = GUST_CUTS[i], age = t - t0;
    if (age >= 0 && age <= dur) b.drawWindShearSlash(x0, y0, x1, y1, bow, wid, age / dur, t, S + 37 + i * 29, BOUNDS);
  }
  for (let i = 0; i < 14; i++) {
    const r = rng(S + 211, i), age = t - r.range(0.02, 0.16), life = r.range(0.18, 0.34);
    if (age < 0 || age > life) continue;
    const nu = age / life, ang = r.range(0, TAU), spd = r.range(95, 185), dist = spd * (1 - Math.exp(-age * 3.2)) / 3.2;
    b.drawWindNeedle(Math.cos(ang) * (6 + dist), Math.sin(ang) * (6 + dist), Math.cos(ang) * spd, Math.sin(ang) * spd, lerp(13, 5, nu), Math.sin(nu * Math.PI) * endFade, BOUNDS, 0.18);
  }
  for (let i = 0; i < 16; i++) {
    const r = rng(S + 353, i), born = r.range(0, 0.12), life = Math.min(r.range(0.38, 0.58), Math.max(0.14, T_END - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const lu = age / life, ang = (i / 16) * TAU + r.range(-0.22, 0.22), spd = r.range(68, 158), tr = spd * (1 - Math.exp(-age * 2.8)) / 2.8;
    b.drawNaturalLeaf(Math.cos(ang) * (4 + tr) + Math.sin(age * 12 + i) * 3, Math.sin(ang) * (4 + tr) * 0.90 + age * age * 26, ang + age * r.sign() * 11, age * 17 + i, r.range(0.82, 1.24), i, smooth(0, 0.08, lu) * (1 - smooth(0.66, 1, lu)) * endFade, BOUNDS);
  }
  for (let i = 0; i < 22; i++) {
    const r = rng(S + 541, i), born = r.range(0.02, 0.18), life = Math.min(r.range(0.28, 0.48), Math.max(0.12, T_END - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const ang = r.range(0, TAU), spd = r.range(42, 132), tr = spd * (1 - Math.exp(-age * 2.8)) / 2.8;
    b.drawWindMote(Math.cos(ang) * (4 + tr), Math.sin(ang) * (4 + tr) + Math.sin(age * 9 + i) * 2.5, Math.cos(ang) * spd * 0.35, Math.sin(ang) * spd * 0.35, (1 - age / life) * endFade, r.chance(0.36), 0.55 + 0.45 * Math.sin(t * 28 + i * 2.3), BOUNDS);
  }
  if (flash > 0.08) b.drawBarometricFlash(0, 0, 26 * flash + 6, flash * 0.66, S + 683, BOUNDS);
  b.flushAll();
}

// ============================================================================
// AMBIENT & AFTER-EFFECTS (5)
// ============================================================================
function renderAfterSlipstreamWake(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam, 'wind');
  const S = ((fx?.seed ?? 211) | 0) * 19, BOUNDS = [-102, 101, -72, 60], T_END = 1.84;
  const endFade = 1 - smooth(1.22, T_END, t);
  if (endFade <= 0.01) return;
  const u = seg(t, 0, T_END);
  b.drawAeroMistField(lerp(-18, 26, u), -4, lerp(52, 84, ease.outQuad(u)), lerp(24, 38, ease.outQuad(u)), t, S + 7, 0.22 * smooth(0, 0.14, t) * (1 - smooth(0.62, T_END, t)), 2.0);
  for (let i = 0; i < 5; i++) {
    const r = rng(S + 43, i), age = t - i * 0.07, life = r.range(1.20, 1.56);
    if (age < 0 || age > life) continue;
    const lu = age / life, vis = smooth(0, 0.12, lu) * (1 - smooth(0.42, 1, lu)) * endFade;
    const head = ease.outQuad(clamp(lu * 1.35 + 0.22, 0, 1)), tail = ease.inQuad(clamp(lu * 0.92, 0, 0.94));
    if (vis <= 0.02 || head <= tail + 0.04) continue;
    const yBase = lerp(-42, 34, i / 4) + r.range(-5, 5), amp = lerp(r.range(10, 18), r.range(4, 8), lu) * (i % 2 === 0 ? 1 : -1), xS = r.range(-94, -56), xE = r.range(58, 96), pts = [];
    for (let k = 0; k <= 16; k++) { const f = lerp(tail, head, k / 16); pts.push({ x: lerp(xS, xE, f) + lu * 12, y: yBase + Math.sin(f * Math.PI * 1.85 - t * 3.8 + i * 1.4) * amp + Math.pow(f, 2.2) * (i % 2 === 0 ? -10 : 8), z: 1 }); }
    b.drawSculptedAirRibbon(pts, { width: lerp(3.4 - i * 0.2, 0.9, lu), energy: vis * (0.86 - i * 0.05), sheen: 0.18 }, BOUNDS);
  }
  for (let i = 0; i < 14; i++) {
    const r = rng(S + 197, i), born = r.range(0, 0.72), life = Math.min(r.range(0.32, 0.60), Math.max(0.14, T_END - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const nu = age / life, spd = r.range(64, 130);
    b.drawWindNeedle(r.range(-74, 24) + spd * (1 - Math.exp(-age * 2.2)) / 2.2, r.range(-48, 38) + Math.sin(age * 6 + i) * 4, spd, Math.cos(age * 6 + i) * 20, lerp(13, 4, nu), Math.sin(nu * Math.PI) * endFade * 0.8, BOUNDS, 0.12);
  }
  for (let i = 0; i < 32; i++) {
    const r = rng(S + 349, i), born = r.range(0, 0.65), life = Math.min(r.range(0.70, 1.25), Math.max(0.16, T_END - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const mu = age / life, spd = r.range(24, 68);
    b.drawWindMote(r.range(-78, 38) + spd * (1 - Math.exp(-age * 1.6)) / 1.6, r.range(-48, 42) + Math.sin(age * 4.5 + i) * 5 + age * r.range(-6, 10), spd * 0.35, 0, smooth(0, 0.12, mu) * (1 - smooth(0.54, 1, mu)) * endFade, r.chance(0.28), 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(t * 18 + i * 2.7)), BOUNDS);
  }
  b.flushAll();
}

function renderAfterSettlingLeaves(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam, 'wind');
  const S = ((fx?.seed ?? 223) | 0) * 19, BOUNDS = [-102, 101, -136, 21], T_END = 2.52;
  const endFade = 1 - smooth(1.88, T_END, t);
  if (endFade <= 0.01) return;
  b.drawAeroMistField(0, 6, 78, 18, t, S + 11, 0.16 * smooth(0, 0.25, t) * (1 - smooth(1.65, T_END, t)), 1.4);
  for (let i = 0; i < 3; i++) {
    const age = t - (0.08 + i * 0.34);
    if (age < 0 || age > 1.25) continue;
    const du = age / 1.25, y0 = -98 + i * 34, pts = [];
    for (let k = 0; k <= 14; k++) { const f = k / 14; pts.push({ x: lerp(-84, 84, lerp(du * 0.45, Math.min(1, du * 0.45 + 0.55), f)), y: y0 + Math.sin(f * Math.PI * 1.5 - t * 2.4 + i) * 12 + f * 18, z: 1 }); }
    b.drawSculptedAirRibbon(pts, { width: 2.1, energy: Math.sin(du * Math.PI) * endFade * 0.64, sheen: 0.14 }, BOUNDS);
  }
  for (let i = 0; i < 26; i++) {
    const r = rng(S + 109, i), born = r.range(0, 0.52), fallDur = r.range(1.25, 1.85), life = Math.min(fallDur + r.range(0.28, 0.52), Math.max(0.30, T_END - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life, fallT = Math.min(age, fallDur), fu = clamp(fallT / fallDur, 0, 1);
    const swayF = r.range(2.6, 4.4), px = r.range(-86, 68) + r.range(18, 44) * ease.outQuad(fu) + Math.sin(fallT * swayF + i * 1.7) * r.range(14, 28) * (1 - fu * 0.55);
    const py = lerp(-r.range(72, 128), r.range(-4, 15), ease.outQuad(fu)) + Math.cos(fallT * swayF * 2 + i) * 2.5 * (1 - fu);
    b.drawNaturalLeaf(px, py, Math.sin(fallT * swayF + i) * 0.85 * (1 - fu * 0.65) + r.range(-0.4, 0.4), fallT * r.range(4.2, 7.5) * (1 - fu * 0.72) + i, r.range(0.84, 1.24), i, smooth(0, 0.12, u) * (1 - smooth(0.74, 1, u)) * endFade, BOUNDS);
  }
  for (let i = 0; i < 30; i++) {
    const r = rng(S + 317, i), born = r.range(0, 0.78), life = Math.min(r.range(0.90, 1.55), Math.max(0.20, T_END - born)), age = t - born;
    if (age < 0 || age > life) continue;
    const mu = age / life;
    b.drawWindMote(r.range(-84, 78) + age * r.range(8, 22) + Math.sin(age * 3.5 + i) * 6, -r.range(16, 118) + age * r.range(14, 34), 14, 18, smooth(0, 0.14, mu) * (1 - smooth(0.58, 1, mu)) * endFade * 0.85, r.chance(0.30), 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 14 + i * 2.3)), BOUNDS);
  }
  b.flushAll();
}

function renderAfterBreezeCurrents(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam, 'wind');
  const D = 3.0, S = ((fx?.seed ?? 239) | 0) * 19, phase = wrap(t, D) / D, wb = windLoopBreath(phase, S), BOUNDS = [-110, 109, -66, 65];
  b.drawAeroMistLoop(0, 0, 98, 48, phase, S + 7, 0.22 * wb, -4, 0, 12);
  loopedParticles(t, D, 7, S + 53, (r, i) => ({ life: r.range(1.15, 1.75), y0: lerp(-50, 48, (i + 0.5) / 7) + r.range(-5, 5), xStart: r.range(-104, -76), xEnd: r.range(76, 104), amp: r.range(6, 14) * r.sign(), freq: r.range(1.4, 2.2), wid: r.range(2.0, 3.2), energy: r.range(0.68, 0.90), phaseOff: r.range(0, TAU) }), (q, age) => {
    const u = age / q.life, vis = smooth(0, 0.18, u) * (1 - smooth(0.62, 1, u)), head = clamp(u * 1.38, 0, 1), tail = clamp(u * 1.38 - 0.46, 0, 0.95);
    if (vis <= 0.02 || head <= tail + 0.04) return;
    const pts = [];
    for (let k = 0; k <= 14; k++) { const f = lerp(tail, head, k / 14); pts.push({ x: lerp(q.xStart, q.xEnd, f), y: q.y0 + Math.sin(f * Math.PI * q.freq + q.phaseOff) * q.amp, z: 1 }); }
    b.drawSculptedAirRibbon(pts, { width: q.wid, energy: q.energy * vis, sheen: 0.16 }, BOUNDS);
  });
  loopedParticles(t, D, 12, S + 157, (r) => ({ life: r.range(0.55, 0.95), y0: r.range(-54, 52), xStart: r.range(-102, -40), spd: r.range(105, 175), len: r.range(10, 18) }), (q, age) => {
    const u = age / q.life, vis = Math.sin(u * Math.PI);
    b.drawWindNeedle(q.xStart + age * q.spd, q.y0 + Math.sin(u * TAU) * 3, q.spd, 0, q.len * (0.6 + 0.4 * vis), vis * 0.78, BOUNDS, 0.10);
  });
  loopedParticles(t, D, 28, S + 271, (r) => ({ life: r.range(1.2, 2.2), x0: r.range(-102, 20), y0: r.range(-54, 54), spd: r.range(36, 78), bobA: r.range(3, 8), bobW: r.range(2.5, 5.0), glint: r.chance(0.28), ph: r.range(0, TAU) }), (q, age) => {
    const u = age / q.life;
    b.drawWindMote(q.x0 + age * q.spd, q.y0 + Math.sin(age * q.bobW + q.ph) * q.bobA, q.spd * 0.45, 0, smooth(0, 0.16, u) * (1 - smooth(0.68, 1, u)) * 0.85, q.glint, 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(age * 11 + q.ph)), BOUNDS);
  });
  b.flushAll();
}

function renderAfterGroundEddies(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam, 'wind');
  const D = 2.6, S = ((fx?.seed ?? 251) | 0) * 19, phase = wrap(t, D) / D, wb = windLoopBreath(phase, S), BOUNDS = [-94, 93, -68, 36];
  b.drawAeroMistLoop(0, 2, 74, 22, phase, S + 7, 0.24 * wb, 4, 0, 12);
  for (let pass = 0; pass < 2; pass++) {
    const isF = pass === 1;
    for (let arm = 0; arm < 3; arm++) {
      const a0 = (arm / 3) * TAU - phase * TAU + 0.3, rad = 52 + 6 * Math.sin(phase * TAU * 2 + arm * 2.1), pts = [];
      for (let k = 0; k <= 14; k++) { const f = k / 14, ang = a0 + f * 1.75, z = Math.sin(ang); if (isF ? z >= -0.08 : z <= 0.08) pts.push({ x: Math.cos(ang) * rad, y: 2 + z * rad * 0.30 - Math.sin(f * Math.PI) * 5, z }); }
      if (pts.length >= 2) b.drawSculptedAirRibbon(pts, { width: 3.0, energy: (isF ? 0.84 : 0.62) * wb, sheen: 0.16 }, BOUNDS);
    }
    for (let arm = 0; arm < 2; arm++) {
      const a0 = arm * Math.PI - phase * TAU * 2 + 1.2, pts = [];
      for (let k = 0; k <= 12; k++) { const f = k / 12, ang = a0 + f * 1.85, z = Math.sin(ang); if (isF ? z >= -0.08 : z <= 0.08) pts.push({ x: Math.cos(ang) * (30 + f * 8), y: 3 + z * 9.0 - f * 16, z }); }
      if (pts.length >= 2) b.drawSculptedAirRibbon(pts, { width: 2.2, energy: (isF ? 0.88 : 0.64) * wb, sheen: 0.16 }, BOUNDS);
    }
  }
  loopedParticles(t, D, 10, S + 163, (r) => ({ life: r.range(1.1, 1.8), a0: r.range(0, TAU), rad0: r.range(24, 62), rad1: r.range(38, 76), spin: r.range(2.8, 4.6), lift: r.range(18, 44), sc: r.range(0.78, 1.12) }), (q, age, i) => {
    const u = age / q.life, ang = q.a0 - age * q.spin, rad = lerp(q.rad0, q.rad1, u);
    b.drawNaturalLeaf(Math.cos(ang) * rad, 4 + Math.sin(ang) * rad * 0.29 - Math.sin(u * Math.PI * 0.85) * q.lift, ang + age * 6, age * 11 + i, q.sc, i, smooth(0, 0.14, u) * (1 - smooth(0.68, 1, u)), BOUNDS);
  });
  loopedParticles(t, D, 24, S + 313, (r) => ({ life: r.range(1.0, 1.9), a0: r.range(0, TAU), rad: r.range(20, 70), spin: r.range(2.2, 4.2), rise: r.range(14, 48), glint: r.chance(0.28), ph: r.range(0, TAU) }), (q, age) => {
    const u = age / q.life, ang = q.a0 - age * q.spin;
    b.drawWindMote(Math.cos(ang) * q.rad, 4 + Math.sin(ang) * q.rad * 0.29 - u * q.rise, -Math.sin(ang) * 45, -18, smooth(0, 0.14, u) * (1 - smooth(0.64, 1, u)) * 0.85, q.glint, 0.45 + 0.55 * (0.5 + 0.5 * Math.sin(age * 13 + q.ph)), BOUNDS);
  });
  b.flushAll();
}

function renderAfterWindChaff(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam, 'wind');
  const D = 3.2, S = ((fx?.seed ?? 269) | 0) * 19, phase = wrap(t, D) / D, wb = windLoopBreath(phase, S), BOUNDS = [-98, 97, -126, 30];
  b.drawAeroMistLoop(0, -44, 78, 66, phase, S + 7, 0.16 * wb, 0, 4, 12);
  loopedParticles(t, D, 10, S + 61, (r) => ({ life: r.range(0.75, 1.25), x0: r.range(-78, 78), y0: r.range(-12, 22), rise: r.range(64, 118), driftX: r.range(10, 26), len: r.range(8, 15), swayPh: r.range(0, TAU) }), (q, age) => {
    const u = age / q.life, vis = Math.sin(u * Math.PI);
    b.drawWindNeedle(q.x0 + u * q.driftX + Math.sin(u * TAU + q.swayPh) * 5, q.y0 - u * q.rise, q.driftX, -q.rise, q.len * (0.5 + 0.5 * vis), vis * 0.72, BOUNDS, 0.08);
  });
  loopedParticles(t, D, 12, S + 179, (r) => ({ life: r.range(1.6, 2.6), x0: r.range(-82, 62), y0: r.range(-6, 22), rise: r.range(72, 124), driftX: r.range(18, 42), swayA: r.range(8, 16), swayW: r.range(2.2, 3.8), sc: r.range(0.76, 1.14), ph: r.range(0, TAU) }), (q, age, i) => {
    const u = age / q.life;
    b.drawNaturalLeaf(q.x0 + u * q.driftX + Math.sin(age * q.swayW + q.ph) * q.swayA, q.y0 - u * q.rise, Math.sin(age * q.swayW + q.ph) * 0.9 - 0.35, age * 6.5 + i, q.sc, i, smooth(0, 0.14, u) * (1 - smooth(0.70, 1, u)), BOUNDS);
  });
  loopedParticles(t, D, 42, S + 331, (r) => ({ life: r.range(1.3, 2.5), x0: r.range(-88, 72), y0: r.range(-10, 26), rise: r.range(58, 128), driftX: r.range(12, 36), swayA: r.range(4, 12), swayW: r.range(2.0, 4.2), glint: r.chance(0.36), ph: r.range(0, TAU) }), (q, age) => {
    const u = age / q.life;
    b.drawWindMote(q.x0 + u * q.driftX + Math.sin(age * q.swayW + q.ph) * q.swayA, q.y0 - u * q.rise, q.driftX * 0.4, -q.rise * 0.4, smooth(0, 0.16, u) * (1 - smooth(0.64, 1, u)) * 0.90, q.glint, 0.42 + 0.58 * Math.pow(0.5 + 0.5 * Math.sin(age * 9.5 + q.ph), 1.4), BOUNDS);
  });
  b.flushAll();
}

// ============================================================================
// Synced Wind Atmospheric Lighting & Registration (ALL 22 Effects!)
// ============================================================================
function makeWindLighting(dur, peaks, yOff = -28, floorMax = 0.50, isHit = false, side = 'enemy', isAqua = false) {
  return (fx, t) => {
    if (t < 0 || t >= dur) return null;
    const L = resolveUnitLayout(fx, null);
    let flash = 0;
    for (const [pt, w, amp] of peaks) flash = Math.max(flash, Math.exp(-Math.pow((t - pt) / w, 2)) * amp);
    const env = smooth(0, Math.min(0.12, dur * 0.12), t) * (1 - smooth(dur * 0.72, dur, t));
    const power = clamp(env * 0.50 + flash * 0.55, 0, 1);
    const rgb = isAqua ? [0.30, 0.88, 0.88] : [0.32, 0.88, 0.68];
    return {
      mood: !isHit && floorMax >= 0.48 ? { tint: isAqua ? [0.14, 0.46, 0.52] : [0.14, 0.46, 0.36], dimBoost: 0.22, side, strength: clamp(env * 0.48, 0, 0.50), skyFlash: flash * 0.14 } : null,
      floorLights: [{ x: L.tx, y: L.ty + 4, radius: isHit ? 0.20 : 0.34, r: rgb[0], g: rgb[1], b: rgb[2], power: power * floorMax }],
      elementLight: { element: 'Wind', rgb, intensity: power * 0.72, heat: power * 0.72, x: L.tx, y: L.ty + yOff, radius: isHit ? 0.22 : 0.34, floor: power * floorMax, dim: 0, flash: flash * 0.14 },
      bloomBoost: 0.90 + flash * 0.14,
    };
  };
}

export function registerWindHybridVfx(register) {
  const bloomOpts = {
    pureGpu: true,
    brightThresh: 1.44,
    bloomTight: 0.64,
    bloomMed: 0.50,
    bloomWide: 0.40,
    exposure: 1.0,
  };

  const specs = [
    // Combat Spells, Buffs & Debuffs (12)
    ['haste-tailwind', 1.85, renderHasteTailwind, [[0.46, 0.08, 0.92], [0.88, 0.08, 0.74]], -34, 0.46, false, 'ally', true],
    ['buff-haste', 1.50, renderBuffHaste, [[0.75, 0.55, 0.42]], -22, 0.26, true, 'ally', true],
    ['aero-maelstrom', 2.90, renderAeroMaelstrom, [[0.66, 0.20, 0.75], [1.64, 0.10, 1.0]], -54, 0.60, false, 'enemy', false],
    ['kamaitachi-cross', 2.20, renderKamaitachiCross, [[0.50, 0.25, 0.68], [1.36, 0.11, 1.0]], -24, 0.56, false, 'enemy', false],
    ['zephyr-lance', 1.85, renderZephyrLance, [[0.27, 0.08, 0.72], [1.20, 0.10, 0.95]], -24, 0.54, false, 'enemy', false],
    ['squall-surge', 2.40, renderSquallSurge, [[0.90, 0.45, 0.82], [1.62, 0.20, 0.85]], -34, 0.56, false, 'enemy', false],
    ['skybreak-downdraft', 2.50, renderSkybreakDowndraft, [[0.74, 0.11, 1.0], [1.20, 0.30, 0.72]], -44, 0.60, false, 'enemy', false],
    ['gale-slice-cut', 1.45, renderGaleSliceCut, [[0.21, 0.07, 0.90], [0.45, 0.08, 1.0]], -24, 0.50, false, 'enemy', false],
    ['windbind-snare', 1.78, renderWindbindSnare, [[0.36, 0.08, 0.95], [0.78, 0.09, 1.0]], -44, 0.58, false, 'enemy', false],
    ['debuff-slow', 1.80, renderDebuffSlow, [[0.90, 0.60, 0.42]], -20, 0.26, true, 'enemy', false],
    ['squall-sweep', 2.35, renderSquallSweep, [[0.54, 0.10, 0.88], [1.04, 0.10, 0.94], [1.54, 0.10, 1.0]], -34, 0.60, false, 'enemy', false],
    ['ck-bench-gale-rend', 1.85, renderBenchGaleRend, [[0.34, 0.12, 0.92], [0.62, 0.12, 0.86], [0.92, 0.14, 0.78]], -42, 0.56, false, 'enemy', false],
    // On-Hit Bursts (5)
    ['hit-shear-cut', 0.62, renderHitShearCut, [[0.05, 0.06, 0.90]], 0, 0.36, true, 'enemy', false],
    ['hit-vacuum-snap', 0.66, renderHitVacuumSnap, [[0.16, 0.07, 0.92]], 0, 0.36, true, 'enemy', false],
    ['hit-gale-spiral', 0.70, renderHitGaleSpiral, [[0.06, 0.08, 0.88]], 0, 0.36, true, 'enemy', false],
    ['hit-mach-pierce', 0.60, renderHitMachPierce, [[0.04, 0.06, 0.90]], 0, 0.36, true, 'enemy', false],
    ['hit-gust-scatter', 0.72, renderHitGustScatter, [[0.08, 0.08, 0.88]], 0, 0.36, true, 'enemy', false],
    // Ambient & After-Effects (5)
    ['after-slipstream-wake', 1.90, renderAfterSlipstreamWake, [[0.45, 0.55, 0.35]], -16, 0.24, true, 'enemy', false],
    ['after-settling-leaves', 2.60, renderAfterSettlingLeaves, [[0.80, 0.90, 0.28]], -22, 0.22, true, 'enemy', false],
    ['after-breeze-currents', 3.00, renderAfterBreezeCurrents, [[1.50, 1.20, 0.28]], -18, 0.22, true, 'enemy', false],
    ['after-ground-eddies', 2.60, renderAfterGroundEddies, [[1.30, 1.00, 0.32]], -6, 0.26, true, 'enemy', false],
    ['after-wind-chaff', 3.20, renderAfterWindChaff, [[1.60, 1.20, 0.26]], -24, 0.22, true, 'enemy', false],
  ];

  for (const [id, dur, fn, peaks, yOff, floorMax, isHit, side, isAqua] of specs) {
    register(id, {
      duration: dur,
      side,
      ...bloomOpts,
      renderBack: null,
      renderFront: (ctx, layout, t) => fn(ctx.st, ctx.passes, layout.fx, t, layout.cam),
      getLighting: makeWindLighting(dur, peaks, yOff, floorMax, isHit, side, isAqua),
    });
  }
}
