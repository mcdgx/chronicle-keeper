// Pure-GPU 1:1 WebGL2 Incandescent Fire Engine for Chronicle Keeper & Studio
// Exact mathematical GPU port of CK_FIRE_LIB + ALL 34 remaining Fire effects:
//   Combat Spells (13): inferno-pillar, cinder-orb, blazing-ring, dragon-jet, solar-brazier,
//     flame-cleave, blazing-cross-cut, meteor-slam, searing-thrust, ignite-detonation,
//     flame-vortex, fire-wave, fireball-cast
//   Active Sub-FX, Buffs & Debuffs (6): fireball-launch, fireball-impact, ember-valor-buff,
//     buff-valor, scorch-brand-hex, debuff-burn
//   On-Hit Bursts (10): ember-burst, hit-scorch-flare, hit-ember-shatter, hit-crimson-whip,
//     hit-magma-pop, hit-solar-snap, hit-ember-glint, hit-wave-flare-1, hit-wave-flare-2, hit-wave-flare-3
//   Ambient & After-Effects (5): cinder-dust, ember-updraft, magma-afterglow, ember-rain, ground-licks

import {
  TAU, clamp, lerp, seg, smooth, ease, rng, wrap, noise1, noise2,
  hexToRgb01, mixRgb, invAcesRgb, scaleRgb, packRgbArray,
  resolveUnitLayout, GLSL_NOISE_CORE, BOX_VS, GpuDraw2D,
} from './vfx-gpu-core.js';

const loopNoise = (u, rad = 1.8, seed = 0) => noise2(Math.cos(u * TAU) * rad, Math.sin(u * TAU) * rad, seed);

// ============================================================================
// Inverse-ACES Fire Palette Calibration (Citadel Brazier Crimson -> White-Hot Core)
// ============================================================================
const CK_FIRE_HEX = [
  '#b41608', '#d2240a', '#ea380c', '#ff5410', '#ff7c16',
  '#ffa822', '#ffd650', '#fff2a8', '#fffef8',
];
const VALOR_HEX = [
  '#b82008', '#d8340c', '#f05212', '#ff7818', '#ffa024',
  '#ffc43c', '#ffe06c', '#fff5b8', '#fffef8',
];

function buildCalibratedFireRamp(hexList) {
  // Hot-first H[0]=white-hot .. H[8]=deep crimson (exact match to CK_FIRE_LIB buildFireRamp)
  const rawF = hexList.map(hexToRgb01);
  const rawH = [...rawF].reverse();
  const H = rawH.map((c, i) => {
    if (i === 0) return scaleRgb(c, 1.72);
    if (i === 1) return scaleRgb(c, 1.38);
    if (i === 2) return scaleRgb(invAcesRgb(c), 1.08);
    return invAcesRgb(c);
  });
  const hFlat = packRgbArray(H);
  const glowHot = scaleRgb(mixRgb(rawH[1], rawH[2], 0.45), 1.62);
  const glowWarm = scaleRgb(mixRgb(rawH[3], rawH[4], 0.50), 1.48);
  const glowDeep = scaleRgb(mixRgb(rawH[5], rawH[6], 0.50), 1.36);
  return { H, hFlat, glowHot, glowWarm, glowDeep };
}

const FIRE_RAMPS = {
  fire: buildCalibratedFireRamp(CK_FIRE_HEX),
  valor: buildCalibratedFireRamp(VALOR_HEX),
};

function resolveFireRamp(fx, defaultKey = 'fire') {
  const p = fx?.palette;
  if (Array.isArray(p) && p.length >= 9 && typeof p[0] === 'string') {
    const key = p.join('|');
    if (!FIRE_RAMPS[key]) FIRE_RAMPS[key] = buildCalibratedFireRamp(p.slice(0, 9));
    return FIRE_RAMPS[key];
  }
  return FIRE_RAMPS[defaultKey] ?? FIRE_RAMPS.fire;
}

function ckFlicker(t, seed = 1) {
  return (
    0.93 +
    0.07 * Math.sin(t * 14.3 + seed * 1.7) +
    0.05 * Math.sin(t * 21.7 + seed * 3.1) +
    0.04 * noise1(t * 9.5, seed + 19)
  );
}

function ckLoopFlicker(phase, seed = 1) {
  const a = phase * TAU;
  return (
    0.93 +
    0.06 * Math.sin(a * 4 + seed * 1.7) +
    0.05 * Math.sin(a * 7 + seed * 3.1) +
    0.04 * loopNoise(phase, 2.2, seed + 19)
  );
}

function heatToRampIndex(heat) {
  if (heat >= 0.96) return 0;
  if (heat >= 0.86) return 1;
  if (heat >= 0.75) return 2;
  if (heat >= 0.62) return 3;
  if (heat >= 0.48) return 4;
  if (heat >= 0.35) return 5;
  if (heat >= 0.23) return 6;
  if (heat >= 0.14) return 7;
  return 8;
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

const MAGMA_CRACK_CACHE = new Map();
function makeMagmaCracks(seed, count = 8, minLen = 22, maxLen = 46) {
  const key = `${seed}|${count}|${minLen}|${maxLen}`;
  const cached = MAGMA_CRACK_CACHE.get(key);
  if (cached) return cached;
  const R = rng(seed, 409);
  const cracks = [];
  const addBranch = (x, y, a, len, t0, wide) => {
    const pts = [[x, y]];
    for (let d = 0; d < len; d += 2.2) {
      a += R.range(-0.48, 0.48);
      x += Math.cos(a) * 2.2;
      y += Math.sin(a) * 0.85;
      pts.push([x, y]);
    }
    cracks.push({ pts, t0, grow: R.range(0.18, 0.32), wide });
    if (wide && pts.length > 6) {
      const j = R.int(3, pts.length - 3);
      addBranch(pts[j][0], pts[j][1], a + R.sign() * R.range(0.45, 0.95), len * R.range(0.32, 0.55), t0 + R.range(0.08, 0.18), false);
    }
  };
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + R.range(-0.22, 0.22);
    addBranch(R.range(-2, 2), R.range(-1, 1), a, R.range(minLen, maxLen), R.range(0, 0.14), true);
  }
  if (MAGMA_CRACK_CACHE.size > 128) MAGMA_CRACK_CACHE.clear();
  MAGMA_CRACK_CACHE.set(key, cracks);
  return cracks;
}

// ============================================================================
// Shared GLSL Fire Shaders (1:1 Port of CK_FIRE_LIB)
// ============================================================================
const GLSL_FIRE_COMMON = `
${GLSL_NOISE_CORE}
float boilTurbulence(float x, float y, float t, int seed, float freq, float riseSpeed) {
  float sx = x * freq;
  float sy = (y + t * riseSpeed) * freq;
  float wx = noise2(sx + 11.3, sy * 0.85 - t * 0.95, seed + 13) * 1.55;
  float wy = noise2(sx - 7.1 + t * 0.45, sy * 0.9 + 5.2, seed + 47) * 1.45;
  float n1 = noise2(sx + wx, sy + wy, seed + 91);
  float n2 = noise2((sx + wx * 0.72) * 2.05, (sy + wy * 0.72) * 2.05 + t * 1.9, seed + 137);
  float billow = 0.5 + 0.36 * n1 + 0.14 * n2;
  float ridge = 1.0 - abs(n2);
  return clamp(billow * 0.66 + ridge * ridge * 0.34, 0.0, 1.0);
}
float boilTurbulenceLoop(float x, float y, float phase, int seed, float freq, float scrollX, float scrollY, int period) {
  int px = abs(scrollX) > 0.001 ? period : 0;
  int py = abs(scrollY) > 0.001 ? period : 0;
  float sx = x * freq + phase * scrollX;
  float sy = y * freq + phase * scrollY;
  float pa = phase * 6.283185307;
  float ox = cos(pa) * 0.65;
  float oy = sin(pa) * 0.65;
  float wx = tileNoise(sx + 5.3 + ox, sy + 2.1 + oy, px, py, seed + 13) * 1.45;
  float wy = tileNoise(sx - 3.7 - oy, sy + 6.4 + ox, px, py, seed + 47) * 1.35;
  float n1 = tileNoise(sx + wx, sy + wy, px, py, seed + 91);
  float n2 = tileNoise((sx + wx * 0.7) * 2.0, (sy + wy * 0.7) * 2.0, px * 2, py * 2, seed + 137);
  float billow = 0.5 + 0.36 * n1 + 0.14 * n2;
  float ridge = 1.0 - abs(n2);
  return clamp(billow * 0.66 + ridge * ridge * 0.34, 0.0, 1.0);
}
float loopNoise1(float u, float rad, int seed) {
  float a = fract(u) * 6.283185307;
  return noise2(cos(a) * rad + 7.1, sin(a) * rad - 3.7, seed);
}
int heatToIdx(float h) {
  if (h >= 0.96) return 0;
  if (h >= 0.86) return 1;
  if (h >= 0.75) return 2;
  if (h >= 0.62) return 3;
  if (h >= 0.48) return 4;
  if (h >= 0.35) return 5;
  if (h >= 0.23) return 6;
  if (h >= 0.14) return 7;
  return 8;
}
vec3 fireColorAt(int idx, vec4 H[9]) {
  if (idx <= 0) return H[0].rgb;
  if (idx == 1) return H[1].rgb;
  if (idx == 2) return H[2].rgb;
  if (idx == 3) return H[3].rgb;
  if (idx == 4) return H[4].rgb;
  if (idx == 5) return H[5].rgb;
  if (idx == 6) return H[6].rgb;
  if (idx == 7) return H[7].rgb;
  return H[8].rgb;
}
vec3 shadeFireHeat(float heat, float emitStrength, vec4 H[9]) {
  int idx = heatToIdx(heat);
  vec3 c = fireColorAt(idx, H);
  float hotness = clamp((heat - 0.08) / 0.92, 0.0, 1.0);
  float k = (0.18 + 0.82 * hotness * hotness) * emitStrength;
  vec3 emitC = fireColorAt(max(0, idx - 1), H);
  return c + emitC * (k * 0.42);
}
`;

const FIRE_SHADERS = {
  // Mode 0: drawGroundHeatPool (additive)
  // Mode 1: solar-brazier molten coal bed (alpha)
  // Mode 2: magma-afterglow center crucible (alpha)
  poolFS: `#version 300 es
precision highp float;
out vec4 fragColor;
uniform vec2 u_origin;
uniform float u_flipX;
uniform int u_mode;
uniform int u_seed;
uniform float u_time;
uniform vec4 u_p0;
uniform vec4 u_H[9];
uniform vec3 u_glowHot;
uniform vec3 u_glowWarm;
uniform vec3 u_glowDeep;
${GLSL_FIRE_COMMON}
void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = vec2((pix.x - u_origin.x) * u_flipX, pix.y - u_origin.y);
  if (u_mode == 0) {
    float dx = (p.x - u_p0.x) / u_p0.z;
    float dy = (p.y - u_p0.y) / u_p0.w;
    float d2 = dx * dx + dy * dy;
    if (d2 >= 1.0) discard;
    float f = 1.0 - sqrt(d2);
    float k = f * f * u_time;
    if (k < 0.005) discard;
    vec3 col = f > 0.58 ? u_glowHot : (f > 0.26 ? u_glowWarm : u_glowDeep);
    fragColor = vec4(col * k, 0.0);
    return;
  }
  if (u_mode == 1) {
    float WMAX = u_p0.x, phase = u_p0.y, fl = u_p0.z;
    float nx = p.x / (WMAX * 0.92);
    float ny = (p.y - 2.0) / 6.2;
    float d2 = nx * nx + ny * ny;
    if (d2 > 1.08) discard;
    float turb = boilTurbulenceLoop(p.x * 1.4, p.y * 1.8, phase, u_seed + 5, 0.14, 0.0, 2.0, 8);
    float crust = 1.0 - sqrt(min(1.0, d2));
    float heat = clamp((crust * 0.72 + turb * 0.42 - 0.18) * fl, 0.0, 0.92);
    if (heat < 0.08) discard;
    int idx = heatToIdx(heat);
    vec3 c = fireColorAt(idx, u_H);
    if (idx <= 5) c += fireColorAt(max(0, idx - 1), u_H) * (heat * 0.20);
    fragColor = vec4(c, 1.0);
    return;
  }
  // Mode 2: magma-afterglow crucible
  float breath = u_p0.x, fl = u_p0.y;
  float d = length(vec2(p.x / 15.0, p.y / 6.2));
  if (d > 1.0) discard;
  float h = clamp((1.0 - d) * (0.72 + 0.28 * breath) * fl, 0.0, 0.98);
  if (h < 0.14) discard;
  int idx = heatToIdx(h);
  vec3 c = fireColorAt(idx, u_H) + fireColorAt(max(0, idx - 1), u_H) * (h * 0.24);
  fragColor = vec4(c, 1.0);
}`,

  // Instanced Curling Flame Wisps & Magma Globules (1:1 port of drawCurlingWisp & drawMagmaGlobule)
  wispVS: `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad;
layout(location = 1) in vec4 a_posVel;   // x, y, ux, uy
layout(location = 2) in vec4 a_shape;    // len, width, curl, lifeOrHeat
layout(location = 3) in vec4 a_meta;     // kind (0=wisp, 1=globule), 0, 0, 0

uniform vec2 u_origin;
uniform float u_flipX;
out vec4 v_posVel;
out vec4 v_shape;
out float v_kind;

void main() {
  v_posVel = a_posVel;
  v_shape = a_shape;
  v_kind = a_meta.x;
  vec2 head = a_posVel.xy;
  vec2 dir = a_posVel.zw;
  vec2 nrm = vec2(-dir.y, dir.x);
  float len = a_shape.x;
  float w = a_shape.y;
  float curl = a_shape.z;
  float minAlong = -len - w - 2.0;
  float maxAlong = w + 2.0;
  float minPerp = min(0.0, curl) - w - 2.0;
  float maxPerp = max(0.0, curl) + w + 2.0;
  float along = mix(minAlong, maxAlong, a_quad.x * 0.5 + 0.5);
  float perp = mix(minPerp, maxPerp, a_quad.y * 0.5 + 0.5);
  vec2 loc = head + dir * along + nrm * perp;
  vec2 px = vec2(u_origin.x + loc.x * u_flipX, u_origin.y + loc.y);
  vec2 ndc = vec2((px.x / 480.0) * 2.0 - 1.0, 1.0 - (px.y / 270.0) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}`,

  wispFS: `#version 300 es
precision highp float;
in vec4 v_posVel;
in vec4 v_shape;
in float v_kind;
out vec4 fragColor;

uniform vec2 u_origin;
uniform float u_flipX;
uniform vec4 u_H[9];
${GLSL_FIRE_COMMON}

void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = vec2((pix.x - u_origin.x) * u_flipX, pix.y - u_origin.y);

  vec2 rel = p - v_posVel.xy;
  vec2 dir = v_posVel.zw;
  vec2 nrm = vec2(-dir.y, dir.x);
  float along = dot(rel, dir);
  float perp = dot(rel, nrm);
  float len = max(1.0, v_shape.x);
  float width = v_shape.y;
  float curl = v_shape.z;
  float life01 = v_shape.w;

  float u = clamp(-along / len, 0.0, 1.0);
  if (v_kind > 0.5) {
    // drawMagmaGlobule
    float cx = -u * len;
    float d = length(vec2(along - cx, perp));
    float rad = width * (1.0 - u * 0.85);
    if (d > max(0.55, rad)) discard;
    float localH = clamp(life01 * (1.06 - u * 0.58), 0.0, 1.08);
    float coreH = clamp(localH * (1.0 - (d / (rad + 0.45)) * 0.38), 0.0, 1.10);
    fragColor = vec4(fireColorAt(heatToIdx(coreH), u_H), 1.0);
    return;
  }

  // drawCurlingWisp
  float bend = curl * u * u;
  float dx = along - (-u * len);
  float dy = perp - bend;
  float d = length(vec2(dx, dy));
  float r = width * (1.0 - u * 0.88) * (0.55 + 0.45 * life01);
  if (d > max(0.55, r)) discard;
  float heat = clamp((1.0 - u * 0.72) * (0.45 + 0.55 * life01), 0.0, 1.0);
  float localHeat = r <= 0.65 ? heat : clamp(heat * (1.0 - (d / (r + 0.4)) * 0.42), 0.0, 1.0);
  fragColor = vec4(fireColorAt(heatToIdx(localHeat), u_H), 1.0);
}`,

  // Mega Unified Pure-GPU Fire Field Shader (All 32 CK_FIRE_LIB Field Modes!)
  fieldFS: `#version 300 es
precision highp float;
out vec4 fragColor;

uniform int u_mode;
uniform int u_seed;
uniform vec2 u_origin;
uniform float u_flipX;
uniform float u_time;
uniform float u_emit;
uniform vec4 u_p0;
uniform vec4 u_p1;
uniform vec4 u_p2;
uniform vec4 u_p3;
uniform vec4 u_H[9];
${GLSL_FIRE_COMMON}

float evalCrossSlashGash(float x, float y, float t, float t0, float ang, float halfLen, float curveAmt, int seedOff, int S) {
  float age = t - t0;
  if (age < 0.0 || age > 0.88) return 0.0;
  float hu = clamp(age / 0.16, 0.0, 1.0);
  float headU = hu >= 1.0 ? 1.0 : 1.0 - pow(2.0, -10.0 * hu);
  float dieK = smoothstep(0.22, 0.82, age);
  if (dieK >= 0.99) return 0.0;
  float ca = cos(ang), sa = sin(ang);
  float u = x * ca + y * sa;
  float v = -x * sa + y * ca;
  float minU = -halfLen;
  float maxU = mix(-halfLen, halfLen, headU);
  if (u < minU - 8.0 || u > maxU + 8.0) return 0.0;
  float uNorm = u / halfLen;
  float dv = v - curveAmt * (1.0 - uNorm * uNorm);
  float endTaper = sqrt(clamp(1.0 - uNorm * uNorm * 0.96, 0.0, 1.0));
  float flashBoost = 1.0 + 0.55 * exp(-age * 11.0);
  float halfW = (5.2 + 5.8 * endTaper) * flashBoost * (1.0 - dieK * 0.45);
  if (abs(dv) > halfW * 2.2) return 0.0;
  float turb = boilTurbulence(x * 0.96, y * 0.96 - age * 28.0, t, S + seedOff, 0.115, 98.0);
  float upLick = y < 0.0 ? 1.15 : 0.95;
  float edgeW = halfW * upLick * (0.68 + 0.72 * turb);
  float perpMask = clamp(1.04 - abs(dv) / max(1.2, edgeW), 0.0, 1.12);
  if (perpMask <= 0.04) return 0.0;
  float headMask = 1.0 - smoothstep(maxU - 6.0, maxU + 6.0, u);
  float tailMask = smoothstep(minU - 6.0, minU + 10.0, u);
  float breakup = dieK > 0.05 ? 1.0 - smoothstep(0.15, 0.85, dieK * 1.18 - turb * 0.68) : 1.0;
  float shape = perpMask * headMask * tailMask * breakup;
  if (shape <= 0.04) return 0.0;
  float spine = exp(-(dv * dv) / max(2.2, 7.5 * (1.0 - dieK * 0.65))) * (1.0 - dieK * 0.80) * endTaper;
  return shape * (0.30 + 0.58 * turb) + spine * 0.66;
}

void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = vec2((pix.x - u_origin.x) * u_flipX, pix.y - u_origin.y);
  float x = p.x, y = p.y;
  float t = u_time;
  int S = u_seed;
  float heat = 0.0;

  if (u_mode == 0) {
    // inferno-pillar / blazing-ring build-up core: p0=(coreR, fade, yOff, yScale), p1=(freq, rise, c0, c1)
    float coreR = u_p0.x, fade = u_p0.y, yOff = u_p0.z, yScale = u_p0.w;
    float d = length(vec2(x, (y + yOff) * yScale)) / max(1.0, coreR);
    if (d > 1.35) discard;
    float turb = boilTurbulence(x, y, t, S + int(u_p1.z), u_p1.x, u_p1.y);
    heat = clamp((1.15 - d) * (u_p1.w + (1.17 - u_p1.w) * turb) * fade * 1.25, 0.0, 1.10);
  }
  else if (u_mode == 1) {
    // inferno-pillar main column: p0=(colHeight, colWidth, collapseK, eruptFlash), p1=(fl, afterFade, 0, 0)
    float colHeight = u_p0.x, colWidth = u_p0.y, collapseK = u_p0.z, eruptFlash = u_p0.w;
    float fl = u_p1.x, afterFade = u_p1.y;
    float v = clamp(-y / max(1.0, colHeight), -0.12, 1.18);
    if (v < -0.10 || v > 1.14) discard;
    float sway = sin(v * 3.4 - t * 6.2 + float(S)) * (2.6 + v * 3.4) + noise1(v * 2.2 - t * 2.4, S + 7) * 2.5 * v;
    float dx = x - sway;
    float rootFlare = 1.0 + 0.68 * exp(-max(0.0, v) * 8.5);
    float waist = 1.0 + 0.16 * sin(v * 3.14159265);
    float crownTaper = 1.0 - smoothstep(0.64, 1.08, v) * 0.88;
    float localR = colWidth * rootFlare * waist * crownTaper;
    if (localR < 0.8) discard;
    float radialDist = abs(dx) / localR;
    if (radialDist > 1.88) discard;
    float turb = boilTurbulence(dx * 0.90, y * 0.78, t, S + 11, 0.082, 102.0);
    float edgePush = (turb - 0.40) * (0.82 + 0.62 * v);
    float footMask = y > 0.0 ? clamp(1.0 - pow(y / (8.5 * rootFlare), 2.0), 0.0, 1.0) : 1.0;
    float topMask = 1.0 - smoothstep(0.78, 1.12, v + (0.52 - turb) * 0.36);
    float collapseHole = collapseK > 0.02 ? smoothstep(0.14, 0.84, collapseK * 1.18 - turb * 0.68 - v * 0.25) : 0.0;
    float baseShape = clamp(1.04 - (radialDist - edgePush), 0.0, 1.15) * footMask * topMask * (1.0 - collapseHole);
    if (baseShape <= 0.05) discard;
    float helixPhase = v * 9.8 - t * 12.2 + dx * 0.13;
    float h1 = pow(0.5 + 0.5 * sin(helixPhase), 5.0);
    float h2 = pow(0.5 + 0.5 * cos(helixPhase * 0.72 - dx * 0.17 + 1.4), 5.0);
    float veinBoost = (h1 * 0.24 + h2 * 0.16) * clamp(1.0 - radialDist * 0.95, 0.0, 1.0);
    float baseHeart = exp(-radialDist * radialDist * 7.2) * exp(-max(0.0, v) * 2.4);
    float spineThread = exp(-radialDist * radialDist * 11.5) * (1.0 - v * 0.72) * (0.45 + 0.55 * turb);
    heat = (baseShape * (0.28 + 0.58 * turb) + baseHeart * (0.34 + 0.22 * eruptFlash) + spineThread * 0.24 + veinBoost + eruptFlash * 0.16 * clamp(1.0 - v * 0.7, 0.0, 1.0)) * (0.94 + 0.08 * fl) * afterFade;
  }
  else if (u_mode == 2) {
    // cinder-orb: p0=(R0, TAIL, phase, fl)
    float R0 = u_p0.x, TAIL = u_p0.y, phase = u_p0.z, fl = u_p0.w;
    float pa = phase * 6.283185307;
    float uTail = clamp(-x / TAIL, 0.0, 1.15);
    float waveY = sin(uTail * 7.2 - pa * 3.0 + float(S)) * (1.2 + uTail * 4.4) + loopNoise1(phase - uTail * 0.42, 1.8, S + 7) * 3.2 * uTail;
    float dy = y - waveY;
    float localHalfY;
    if (x >= 0.0) {
      float nx = x / (R0 * 1.18);
      if (nx > 1.38) discard;
      localHalfY = R0 * sqrt(max(0.02, 1.0 - min(1.0, nx * nx * 0.85)));
    } else {
      float taper = pow(max(0.0, 1.0 - uTail * 0.96), 0.72);
      localHalfY = R0 * taper * (1.0 + 0.12 * sin(uTail * 3.14159265));
    }
    if (localHalfY < 0.7) discard;
    float qY = abs(dy) / localHalfY;
    if (qY > 1.92) discard;
    float turb = boilTurbulenceLoop(x * 0.82, dy * 1.05, phase, S + 11, 0.088, 8.0, 0.0, 16);
    float edgePush = (turb - 0.40) * (0.68 + 0.78 * uTail);
    float frontCut = x > 0.0 ? smoothstep(R0 * 0.92, R0 * 1.38, x - (turb - 0.45) * 7.5) : 0.0;
    float tailCut = smoothstep(0.68, 1.06, uTail + (0.50 - turb) * 0.42);
    float body = clamp(1.06 - (qY - edgePush), 0.0, 1.18) * (1.0 - frontCut) * (1.0 - tailCut);
    if (body <= 0.05) discard;
    float headDist = length(vec2(x * 0.92, dy)) / R0;
    float ang = atan(dy, x);
    float swirl = pow(0.5 + 0.5 * sin(ang * 2.0 + headDist * 4.5 - pa * 3.0), 4.0);
    float tailRibbon = pow(0.5 + 0.5 * sin(dy * 0.34 - uTail * 10.0 + pa * 3.0), 4.0);
    float veins = (headDist < 1.2 ? swirl * 0.22 : tailRibbon * 0.18 * (1.0 - uTail * 0.6)) * clamp(1.0 - qY * 0.85, 0.0, 1.0);
    float core = exp(-headDist * headDist * 3.6) * (0.48 + 0.22 * turb);
    float spine = x < 0.0 ? exp(-qY * qY * 5.2) * (1.0 - uTail * 0.88) * 0.26 * (0.5 + 0.5 * turb) : 0.0;
    heat = (body * (0.28 + 0.54 * turb) * (1.0 - uTail * 0.32) + core + spine + veins) * (0.94 + 0.08 * fl);
  }
  else if (u_mode == 3) {
    // blazing-ring 3D wall: p0=(ringR, wallH, dieK, flashK), p1=(fl, afterFade, 0, 0)
    float rx = max(8.0, u_p0.x), wallH = u_p0.y, dieK = u_p0.z, flashK = u_p0.w;
    float fl = u_p1.x, afterFade = u_p1.y;
    float SQUASH = 0.36;
    if (abs(x) > rx) discard;
    float xn = clamp(x / rx, -0.999, 0.999);
    float yArc = rx * SQUASH * sqrt(max(0.0, 1.0 - xn * xn));
    float bestHeat = 0.0;
    for (int side = 0; side < 2; side++) {
      float baseY = side == 0 ? -yArc : yArc;
      float dyAbove = baseY - y;
      float localMaxH = wallH * (side == 0 ? 0.84 : 1.06);
      if (dyAbove < -5.0 || dyAbove > localMaxH * 1.30) continue;
      float v = clamp(dyAbove / max(1.0, localMaxH), -0.16, 1.28);
      float ang = atan(baseY / SQUASH, x);
      float crestWave = 0.62 + 0.32 * sin(ang * 7.0 + t * 4.2 + float(S)) + 0.22 * cos(ang * 13.0 - t * 6.5 + float(S * 2)) + 0.14 * sin(ang * 19.0 + t * 9.0);
      float vNorm = v / max(0.28, crestWave);
      if (vNorm > 1.18) continue;
      float turb = boilTurbulence(x * 0.88, (y - baseY) * 0.92, t, S + 23 + side * 41, 0.095, 102.0);
      float baseFoot = dyAbove < 0.0 ? clamp(1.0 - pow(-dyAbove / (4.5 + turb * 3.0), 2.0), 0.0, 1.0) : 1.0;
      float topCarve = 1.0 - smoothstep(0.46, 1.12, vNorm + (0.50 - turb) * 0.52);
      float sideTaper = 1.0 - smoothstep(0.92, 1.0, abs(xn));
      float collapseHole = dieK > 0.02 ? smoothstep(0.14, 0.82, dieK * 1.15 - turb * 0.65) : 0.0;
      float shape = baseFoot * topCarve * (0.45 + 0.55 * sideTaper) * (1.0 - collapseHole);
      if (shape <= 0.05) continue;
      float footPocket = exp(-max(0.0, v) * max(0.0, v) * 10.5) * (0.18 + 0.16 * flashK) * (0.40 + 0.75 * turb);
      float h = (shape * (0.24 + 0.62 * turb) + footPocket * shape) * (side == 0 ? 0.86 : 1.02);
      bestHeat = max(bestHeat, h);
    }
    heat = bestHeat * (0.94 + 0.08 * fl) * afterFade;
  }
  else if (u_mode == 4) {
    // dragon-jet: p0=(LEN, SPREAD, phase, fl)
    float LEN = u_p0.x, SPREAD = u_p0.y, phase = u_p0.z, fl = u_p0.w;
    if (x < -10.0 || x > LEN + 14.0) discard;
    float pa = phase * 6.283185307;
    float u = clamp(x / LEN, 0.0, 1.15);
    float liftY = -u * u * 13.5 + sin(u * 6.5 - pa * 4.0 + float(S)) * (1.2 + u * 4.5);
    float dy = y - liftY;
    float pulse = 1.0 + 0.16 * sin(u * 10.0 - pa * 4.0);
    float halfH;
    if (x < 0.0) {
      float nx = -x / 9.0;
      if (nx > 1.1) discard;
      halfH = 6.2 * sqrt(max(0.0, 1.0 - nx * nx));
    } else {
      halfH = mix(5.2, SPREAD, pow(min(1.0, u), 0.78)) * pulse;
    }
    if (halfH < 0.8) discard;
    float qY = abs(dy) / halfH;
    if (qY > 1.88) discard;
    float turb = boilTurbulenceLoop(x * 0.78, dy * 0.92, phase, S + 17, 0.086, -10.0, 0.0, 20);
    float edgePush = (turb - 0.38) * (0.42 + 0.95 * u);
    float tipCut = smoothstep(0.64, 1.06, u + (0.48 - turb) * 0.44);
    float body = clamp(1.06 - (qY - edgePush), 0.0, 1.16) * (1.0 - tipCut);
    if (body <= 0.05) discard;
    float shockWave = pow(0.5 + 0.5 * sin(u * 14.0 - pa * 4.0), 4.0);
    float nozzleCore = exp(-u * 6.2) * exp(-qY * qY * 3.8) * (0.42 + 0.16 * fl);
    float jetSpine = exp(-qY * qY * 7.5) * (1.0 - u * 0.84) * (0.20 + 0.22 * shockWave) * (0.45 + 0.55 * turb);
    heat = (body * (0.26 + 0.58 * turb) * (1.0 - u * 0.22) + nozzleCore + jetSpine) * (0.94 + 0.08 * fl);
  }
  else if (u_mode == 5) {
    // solar-brazier crown: p0=(HMAX, WMAX, phase, fl)
    float HMAX = u_p0.x, WMAX = u_p0.y, phase = u_p0.z, fl = u_p0.w;
    float pa = phase * 6.283185307;
    float v = clamp(-y / HMAX, -0.08, 1.18);
    if (v < -0.06 || v > 1.14) discard;
    float sway = sin(v * 3.8 - pa * 2.0 + float(S)) * (1.8 + v * 4.2) + loopNoise1(phase - v * 0.35, 1.6, S + 11) * 3.8 * v;
    float dx = x - sway;
    float localW = WMAX * pow(max(0.0, 1.0 - v * 0.92), 0.74) * (1.0 + 0.22 * sin(v * 3.14159265));
    if (localW < 0.7) discard;
    float radialDist = abs(dx) / localW;
    if (radialDist > 1.92) discard;
    float turb = boilTurbulenceLoop(dx * 0.95, y * 0.85, phase, S + 23, 0.092, 0.0, 8.0, 16);
    float edgePush = (turb - 0.38) * (0.68 + 0.78 * v);
    float footMask = y > 0.0 ? clamp(1.0 - pow(y / 6.5, 2.0), 0.0, 1.0) : 1.0;
    float tipMask = 1.0 - smoothstep(0.66, 1.12, v + (0.50 - turb) * 0.44);
    float body = clamp(1.06 - (radialDist - edgePush), 0.0, 1.16) * footMask * tipMask;
    if (body <= 0.05) discard;
    float swirl = pow(0.5 + 0.5 * sin(v * 8.5 - pa * 3.0 + dx * 0.16), 4.0);
    float lowHeart = exp(-radialDist * radialDist * 4.8) * exp(-max(0.0, v) * 3.1);
    float midVein = exp(-radialDist * radialDist * 7.5) * (1.0 - v * 0.75) * (0.45 + 0.55 * turb);
    heat = (body * (0.28 + 0.58 * turb) + lowHeart * 0.44 + midVein * 0.22 + swirl * 0.18 * clamp(1.0 - radialDist * 0.9, 0.0, 1.0)) * (0.94 + 0.08 * fl);
  }
  else if (u_mode == 6) {
    // ember-burst: p0=(outerR, innerHole, dieU, fadeK), p1=(slamEnv, fl, endFade, 0)
    float outerR = u_p0.x, innerHole = u_p0.y, dieU = u_p0.z, fadeK = u_p0.w;
    float slamEnv = u_p1.x, fl = u_p1.y, endFade = u_p1.z;
    float dist = length(p);
    if (dist > outerR * 1.46) discard;
    float ang = atan(y, x);
    float dirN1 = noise2(cos(ang) * 2.4 + float(S) * 0.3, sin(ang) * 2.4 - float(S) * 0.2, S + 19);
    float dirN2 = noise2(cos(ang) * 5.2 - 1.7, sin(ang) * 5.2 + 2.3, S + 61);
    float blastReach = outerR * (y < 0.0 ? 1.14 : 0.92) * (0.76 + 0.34 * dirN1 + 0.20 * dirN2);
    float turb = boilTurbulence(x * 0.96, y * 0.96 - t * 34.0, t, S + 13, 0.115, 108.0);
    float outerMask = clamp(1.06 - dist / max(2.0, blastReach * (0.70 + 0.56 * turb)), 0.0, 1.16);
    if (outerMask <= 0.04) discard;
    float hollowCut = innerHole > 0.0 ? smoothstep(innerHole * 0.45, innerHole * 1.12, dist + (turb - 0.42) * 18.0 + dirN2 * 8.0) : 1.0;
    float shape = outerMask * hollowCut * fadeK;
    if (shape <= 0.05) discard;
    float coreHeat = exp(-dist * dist / max(28.0, outerR * outerR * 0.18)) * (1.0 - dieU * 1.45) * 0.56;
    float shockRim = smoothstep(0.35, 0.85, dist / max(4.0, blastReach)) * (1.0 - dieU) * 0.22 * turb;
    heat = (shape * (0.28 + 0.62 * turb) + coreHeat + shockRim + slamEnv * exp(-dist * dist / 160.0) * 0.48) * (0.94 + 0.08 * fl) * endFade;
  }
  else if (u_mode == 7) {
    // ground-licks patch: p0=(cx, cy, hw, liveH), p1=(phase, ds, localFl, soff)
    float cx = u_p0.x, cy = u_p0.y, hw = u_p0.z, liveH = u_p0.w;
    float phase = u_p1.x, ds = u_p1.y, localFl = u_p1.z, soff = u_p1.w;
    float pa = phase * 6.283185307;
    float dy = cy - y;
    float v = clamp(dy / liveH, -0.14, 1.18);
    if (v < -0.12 || v > 1.15) discard;
    float sway = sin(v * 3.6 - pa * 2.0 + soff) * (1.2 + v * 3.2) + loopNoise1(phase - v * 0.4, 1.5, S + 5) * 2.4 * v;
    float dx = (x - cx) - sway;
    float localW = hw * pow(max(0.0, 1.0 - v * 0.90), 0.72);
    if (localW < 0.6) discard;
    float q = abs(dx) / localW;
    if (q > 1.85) discard;
    float turb = boilTurbulenceLoop(dx * 1.1, dy * 1.0, phase, S + 17, 0.115, 0.0, 6.0, 12);
    float edgePush = (turb - 0.38) * (0.68 + 0.78 * v);
    float foot = dy < 0.0 ? clamp(1.0 - pow(-dy / 4.2, 2.0), 0.0, 1.0) : 1.0;
    float tip = 1.0 - smoothstep(0.56, 1.12, v + (0.48 - turb) * 0.46);
    float body = clamp(1.04 - (q - edgePush), 0.0, 1.14) * foot * tip;
    if (body <= 0.05) discard;
    float heart = exp(-q * q * 5.0) * exp(-max(0.0, v) * 3.2) * 0.34;
    heat = (body * (0.26 + 0.60 * turb) + heart) * ds * (0.94 + 0.08 * localFl);
  }
  else if (u_mode == 8) {
    // flame-cleave: p0=(rx, ry, headA, tailA), p1=(dissolveK, fl, endFade, 0)
    float rx = u_p0.x, ry = u_p0.y, headA = u_p0.z, tailA = u_p0.w;
    float dissolveK = u_p1.x, fl = u_p1.y, endFade = u_p1.z;
    float ct = cos(-0.26), st = sin(-0.26);
    float ex = x * ct + y * st;
    float ey = -x * st + y * ct;
    float nx = ex / rx, ny = ey / ry;
    float rad = length(vec2(nx, ny));
    if (rad < 0.34 || rad > 1.48) discard;
    float ang = atan(ny, nx);
    if (ang < -1.98) ang += 6.283185307;
    if (ang > headA + 0.16 || ang < tailA - 0.24) discard;
    float u = clamp((ang - tailA) / max(0.18, headA - tailA), 0.0, 1.0);
    float tipPinch = smoothstep(0.0, 0.14, 1.0 - u);
    float tailPinch = smoothstep(0.0, 0.35, u);
    float bladeT = (0.14 + 0.36 * pow(u, 0.65) * tipPinch) * tailPinch * (1.0 - dissolveK * 0.42);
    if (bladeT <= 0.025) discard;
    float outerErr = rad - 1.0;
    if (outerErr > bladeT * 0.95 || outerErr < -bladeT * 1.95) discard;
    float turb = boilTurbulence(x * 0.92, y * 0.92 - t * 24.0, t, S + 11, 0.105, 92.0);
    float outerCut = outerErr > 0.0 ? clamp(1.0 - outerErr / (bladeT * (0.42 + 0.42 * turb)), 0.0, 1.0) : 1.0;
    float innerCut = outerErr < 0.0 ? clamp(1.0 - (-outerErr) / (bladeT * (0.95 + 1.05 * turb)), 0.0, 1.0) : 1.0;
    float headSoft = 1.0 - smoothstep(headA - 0.04, headA + 0.14, ang);
    float tailSoft = smoothstep(tailA - 0.18, tailA + 0.26, ang + (turb - 0.45) * 0.35);
    float breakup = dissolveK > 0.05 ? 1.0 - smoothstep(0.18, 0.86, dissolveK * 1.15 - turb * 0.65 - u * 0.28) : 1.0;
    float shape = outerCut * innerCut * headSoft * tailSoft * breakup;
    if (shape <= 0.05) discard;
    float spineDist = abs(rad - 0.96);
    float razorCore = exp(-(spineDist * spineDist) / 0.0045) * pow(u, 1.35) * (1.0 - dissolveK * 0.82);
    float streak = pow(0.5 + 0.5 * sin(ang * 9.0 - rad * 18.0 - t * 18.0), 4.0) * 0.20 * u;
    heat = (shape * (0.28 + 0.62 * turb) + razorCore * 0.62 + streak) * (0.94 + 0.08 * fl) * endFade;
  }
  else if (u_mode == 9) {
    // blazing-cross-cut: p0=(SPAN, crossBurst, crossFade, knotR), p1=(fl, endFade, 0, 0)
    float SPAN = u_p0.x, crossBurst = u_p0.y, crossFade = u_p0.z, knotR = u_p0.w;
    float fl = u_p1.x, endFade = u_p1.y;
    float h1 = evalCrossSlashGash(x, y, t, 0.02, 0.64, SPAN, -7.5, 13, S);
    float h2 = evalCrossSlashGash(x, y, t, 0.17, 2.48, SPAN, 7.5, 59, S);
    float hCross = 0.0;
    if (crossFade > 0.02) {
      float dist = length(p);
      if (dist < knotR * 1.55) {
        float turb = boilTurbulence(x, y - (t - 0.24) * 32.0, t, S + 97, 0.125, 110.0);
        float mask = clamp(1.08 - dist / (knotR * (0.72 + 0.56 * turb)), 0.0, 1.15);
        float hollow = smoothstep(knotR * 0.15, knotR * 0.92, dist + (turb - 0.35) * 14.0);
        float core = exp(-(dist * dist) / 140.0) * (1.0 - crossBurst * 1.25);
        hCross = (mask * mix(1.0, hollow, crossBurst * 0.85) * (0.34 + 0.60 * turb) + max(0.0, core) * 0.65) * crossFade;
      }
    }
    heat = (max(max(h1, h2), hCross) + min(h1, h2) * 0.42) * (0.94 + 0.08 * fl) * endFade;
  }
  else if (u_mode == 10) {
    // meteor-slam descending meteor: p0=(mx, my, ux, uy), p1=(headR, tailLen, meteorFade, fl)
    float mx = u_p0.x, my = u_p0.y, ux = u_p0.z, uy = u_p0.w;
    float headR = u_p1.x, tailLen = u_p1.y, meteorFade = u_p1.z, fl = u_p1.w;
    float rx = x - mx, ry = y - my;
    float along = rx * ux + ry * uy;
    float perp = abs(-rx * uy + ry * ux);
    if (along > headR * 1.35 || along < -tailLen - 10.0) discard;
    float radLimit;
    if (along >= 0.0) {
      float q = along / (headR * 1.15);
      radLimit = headR * sqrt(max(0.0, 1.0 - q * q));
    } else {
      float tu = clamp(-along / tailLen, 0.0, 1.0);
      radLimit = headR * (1.0 - tu * 0.78) * (1.0 + 0.22 * sin(tu * 3.14159265));
    }
    if (perp > radLimit * 1.85) discard;
    float turb = boilTurbulence(x * 0.9, y * 0.9, t, S + 31, 0.115, 115.0);
    float mask = clamp(1.06 - perp / max(1.2, radLimit * (0.68 + 0.65 * turb)), 0.0, 1.15);
    if (mask <= 0.05) discard;
    float tailFade = along < 0.0 ? 1.0 - smoothstep(0.55, 1.0, -along / tailLen) : 1.0;
    float headCore = exp(-(rx * rx + ry * ry) / (headR * headR * 0.42));
    heat = (mask * tailFade * (0.30 + 0.60 * turb) + headCore * 0.72) * meteorFade * (0.94 + 0.08 * fl);
  }
  else if (u_mode == 11) {
    // meteor-slam crater crown: p0=(crownR, crownH, cu, dieK), p1=(slamFlash, fl, endFade, 0)
    float crownR = u_p0.x, crownH = u_p0.y, cu = u_p0.z, dieK = u_p0.w;
    float slamFlash = u_p1.x, fl = u_p1.y, endFade = u_p1.z;
    float hFrac = clamp(-y / max(8.0, crownH), -0.22, 1.18);
    if (hFrac < -0.20 || hFrac > 1.14) discard;
    float flareR = crownR * (0.58 + 0.56 * pow(max(0.0, hFrac), 0.75));
    float absX = abs(x);
    if (absX > flareR * 1.42) discard;
    float turb = boilTurbulence(x * 0.88, y * 0.84, t, S + 71, 0.095, 108.0);
    float radialQ = absX / max(4.0, flareR);
    float rimBias = 1.0 - abs(radialQ - 0.66) * 1.28;
    float hollowCenter = smoothstep(0.10, 0.62, cu) * clamp(1.0 - radialQ * 1.45, 0.0, 1.0) * 0.72;
    float footMask = y > 0.0 ? clamp(1.0 - pow(y / 14.0, 2.0), 0.0, 1.0) : 1.0;
    float angleWave = noise2(x * 0.065 + float(S), t * 2.2, S + 83);
    float topCut = 1.0 - smoothstep(0.46 + 0.28 * angleWave, 1.04 + 0.22 * turb, hFrac + (0.48 - turb) * 0.38);
    float outerWall = clamp(1.06 - radialQ + (turb - 0.40) * 0.70, 0.0, 1.18);
    float bowl = clamp(outerWall * 0.75 + rimBias * 0.35 - hollowCenter, 0.0, 1.16);
    float breakup = dieK > 0.04 ? 1.0 - smoothstep(0.14, 0.86, dieK * 1.18 - turb * 0.65) : 1.0;
    float shape = bowl * footMask * topCut * breakup;
    if (shape <= 0.05) discard;
    float slamCore = exp(-(x * x + (y + 10.0) * (y + 10.0)) / 420.0) * (1.0 - smoothstep(0.0, 0.38, cu)) * 0.75;
    heat = (shape * (0.28 + 0.64 * turb) + slamCore + slamFlash * 0.24 * footMask) * (0.94 + 0.08 * fl) * endFade;
  }
  else if (u_mode == 12) {
    // searing-thrust: p0=(tipX, tailX, LEN, dissolveK), p1=(fl, endFade, 0, 0)
    float tipX = u_p0.x, tailX = u_p0.y, LEN = u_p0.z, dissolveK = u_p0.w;
    float fl = u_p1.x, endFade = u_p1.y;
    float absY = abs(y);
    if (absY > 48.0) discard;
    float hLance = 0.0;
    if (x >= tailX - 10.0 && x <= tipX + 10.0) {
      float u = clamp((x - tailX) / max(12.0, tipX - tailX), 0.0, 1.0);
      float tipCone = u > 0.72 ? clamp((1.0 - u) / 0.28, 0.0, 1.0) : 1.0;
      float halfH = (12.5 * pow(tipCone, 0.72) * smoothstep(0.0, 0.32, u) + 1.8) * (1.0 - dissolveK * 0.42);
      if (absY <= halfH * 2.15) {
        float turb = boilTurbulence((x - t * 210.0) * 0.75, y * 1.05, t, S + 11, 0.10, 32.0);
        float perpMask = clamp(1.06 - absY / max(1.2, halfH * (0.64 + 0.78 * turb)), 0.0, 1.15);
        float headMask = 1.0 - smoothstep(tipX - 5.0, tipX + 7.0, x);
        float tailMask = smoothstep(tailX - 8.0, tailX + 14.0, x + (turb - 0.45) * 18.0);
        float breakup = dissolveK > 0.05 ? 1.0 - smoothstep(0.14, 0.86, dissolveK * 1.18 - turb * 0.65) : 1.0;
        float shape = perpMask * headMask * tailMask * breakup;
        if (shape > 0.04) {
          float spine = exp(-(y * y) / max(2.0, 11.0 * tipCone)) * (0.55 + 0.45 * u) * (1.0 - dissolveK * 0.80);
          hLance = shape * (0.28 + 0.60 * turb) + spine * 0.68;
        }
      }
    }
    float hCollar = 0.0;
    float cFrac[3]; cFrac[0] = 0.20; cFrac[1] = 0.50; cFrac[2] = 0.78;
    float cT0[3];   cT0[0] = 0.12;   cT0[1] = 0.17;   cT0[2] = 0.22;
    float cRY[3];   cRY[0] = 22.0;   cRY[1] = 18.0;   cRY[2] = 14.0;
    for (int i = 0; i < 3; i++) {
      float cAge = t - cT0[i];
      if (cAge <= 0.0 || cAge > 0.56) continue;
      float cu = cAge / 0.56;
      float cuFade = clamp((cu - 0.22) / 0.78, 0.0, 1.0);
      float cFade = smoothstep(0.0, 0.08, cu) * (1.0 - cuFade * cuFade);
      if (cFade <= 0.02) continue;
      float dx = x - LEN * cFrac[i];
      float coneDist = abs(dx - (-absY * 0.62 - cu * 10.0));
      float curRY = mix(7.0, cRY[i], easeOutCubic(cu));
      if (coneDist > 12.0 || absY > curRY * 1.38 || absY < 2.5) continue;
      float turb = boilTurbulence((x - t * 140.0) * 0.85, y * 0.95, t, S + 41 + i * 19, 0.11, 24.0);
      float wall = clamp(1.0 - coneDist / max(1.2, mix(5.2, 2.2, cu) * (0.68 + 0.62 * turb)), 0.0, 1.1);
      float radMask = clamp(1.06 - absY / (curRY * (0.75 + 0.45 * turb)), 0.0, 1.1) * smoothstep(2.0, 7.0, absY);
      hCollar = max(hCollar, wall * radMask * (0.36 + 0.58 * turb) * cFade);
    }
    heat = (max(hLance, hCollar) + min(hLance, hCollar) * 0.35) * (0.94 + 0.08 * fl) * endFade;
  }
  else if (u_mode == 13) {
    // ignite-detonation phase 1: p0=(outerReach, pinchR, bu, fade), p1=(fl, 0, 0, 0)
    float outerReach = u_p0.x, pinchR = u_p0.y, bu = u_p0.z, fade = u_p0.w, fl = u_p1.x;
    float d2 = x * x + y * y;
    if (d2 > (outerReach + 6.0) * (outerReach + 6.0)) discard;
    float dist = sqrt(d2);
    float ribbon = 0.0;
    if (dist > 2.0 && dist < outerReach) {
      float ang = atan(y, x);
      float rNorm = dist / max(8.0, outerReach);
      float armWave = 0.5 + 0.5 * sin(ang * 5.0 + dist * 0.135 - t * 18.0);
      ribbon = armWave * armWave * armWave * (1.0 - rNorm * 0.78) * smoothstep(0.0, 0.22, 1.0 - rNorm) * 1.12;
    }
    float coreD = dist / max(2.0, pinchR);
    float coreEnv = coreD < 1.5 ? clamp(1.06 - coreD, 0.0, 1.15) : 0.0;
    if (ribbon <= 0.06 && coreEnv <= 0.05) discard;
    float invD = dist > 0.001 ? 1.0 / dist : 0.0;
    float turb = boilTurbulence(x + x * invD * t * 72.0, y + y * invD * t * 72.0, t, S + 17, 0.13, 45.0);
    float ribHeat = ribbon * (0.42 + 0.65 * turb);
    float heartHeat = coreEnv * (0.40 + 0.58 * turb) + exp(-coreD * coreD * 2.6) * (0.52 + 0.58 * bu);
    heat = max(ribHeat, heartHeat) * fade * (0.94 + 0.08 * fl);
  }
  else if (u_mode == 14) {
    // ignite-detonation phase 2: p0=(outerR, innerHole, dieU, slamK), p1=(radShift, fl, endFade, 0)
    float outerR = u_p0.x, innerHole = u_p0.y, dieU = u_p0.z, slamK = u_p0.w;
    float radShift = u_p1.x, fl = u_p1.y, endFade = u_p1.z;
    float d2 = x * x + y * y;
    float maxR = outerR * 1.42;
    if (d2 > maxR * maxR) discard;
    float dist = sqrt(d2);
    float invD = dist > 0.001 ? 1.0 / dist : 0.0;
    float ux = x * invD, uy = y * invD;
    float lobe1 = noise2(ux * 3.1 + float(S) * 0.1, uy * 3.1 - float(S) * 0.2, S + 43);
    float lobe2 = noise2(ux * 6.4 + 2.1, uy * 6.4 - 1.4, S + 79);
    float reachMult = 0.74 + 0.34 * lobe1 + 0.22 * lobe2;
    float reach = outerR * reachMult;
    if (dist > reach * 1.28) discard;
    float rx = dist > 0.5 ? x - ux * radShift : x;
    float ry = dist > 0.5 ? y - uy * radShift : y;
    float turb = boilTurbulence(rx * 0.92, ry * 0.92, t, S + 53, 0.11, 86.0);
    float outerMask = clamp(1.06 - dist / max(2.0, reach * (0.72 + 0.54 * turb)), 0.0, 1.16);
    if (outerMask <= 0.04) discard;
    float hollow = innerHole > 0.0 ? smoothstep(innerHole * 0.42, innerHole * 1.08, dist + (turb - 0.40) * 20.0 + lobe2 * 8.0) : 1.0;
    float breakup = dieU > 0.10 ? 1.0 - smoothstep(0.18, 0.88, dieU * 1.15 - turb * 0.62) : 1.0;
    float shape = outerMask * hollow * breakup;
    if (shape <= 0.04) discard;
    float coreHeat = exp(-d2 / max(32.0, outerR * outerR * 0.20)) * (1.0 - dieU * 1.5) * 0.68;
    float rimSurge = smoothstep(0.45, 0.88, (dist / max(2.0, outerR)) / reachMult) * (1.0 - dieU) * 0.28 * turb;
    heat = (shape * (0.30 + 0.62 * turb) + max(0.0, coreHeat) + rimSurge + slamK * exp(-d2 / 260.0) * 0.55) * (0.94 + 0.08 * fl) * endFade;
  }
  else if (u_mode == 15) {
    // flame-vortex build swirl: p0=(r0, fade, fl, 0)
    float r0 = u_p0.x, fade = u_p0.y, fl = u_p0.z;
    float d = length(vec2(x, y * 2.4)) / max(4.0, r0);
    if (d > 1.35) discard;
    float ang = atan(y * 2.4, x);
    float spiral = 0.5 + 0.5 * sin(ang * 3.0 + d * 6.0 - t * 18.0);
    float turb = boilTurbulence(x, y * 2.0, t, S + 7, 0.12, 80.0);
    float mask = clamp(1.06 - d / (0.78 + 0.42 * turb), 0.0, 1.15);
    heat = mask * (0.28 + 0.50 * turb + 0.32 * spiral) * fade * (0.94 + 0.08 * fl);
  }
  else if (u_mode == 16) {
    // flame-vortex funnel: p0=(vortexH, widthEnv, breakK, igniteFlash), p1=(fl, endFade, 0, 0)
    float vortexH = u_p0.x, widthEnv = u_p0.y, breakK = u_p0.z, igniteFlash = u_p0.w;
    float fl = u_p1.x, endFade = u_p1.y;
    float rV = clamp(-y / max(10.0, vortexH), -0.10, 1.14);
    if (rV < -0.08 || rV > 1.12) discard;
    float rSway = sin(rV * 4.2 - t * 5.8 + float(S)) * (4.5 + 9.5 * rV) + cos(rV * 2.4 + t * 3.1) * (2.5 + 4.0 * rV) + noise1(rV * 2.0 - t * 2.0, S + 19) * 4.5 * rV;
    float baseR = 13.5 + 46.0 * pow(max(0.0, rV), 1.28);
    float localR = baseR * (1.0 + 0.24 * smoothstep(0.68, 1.0, rV)) * widthEnv;
    if (localR < 1.2) discard;
    float dx = x - rSway;
    float q = abs(dx) / localR;
    if (q > 1.52) discard;
    float dxNorm = dx / max(6.0, localR);
    float helixA = rV * 16.5 - t * 15.5 + dxNorm * 3.6;
    float s1 = 0.5 + 0.5 * sin(helixA);
    float band1 = s1 * s1;
    float rotShift = dx * 0.72 + sin(rV * 6.0 - t * 11.0) * 8.0;
    float turb = boilTurbulence(rotShift - t * 92.0, y * 0.76, t, S + 37, 0.082, 118.0);
    float s2 = 0.5 + 0.5 * sin(helixA * 1.65 + 2.1 - dxNorm * 1.4);
    float band2 = s2 * s2 * s2;
    float ribbonRelief = 0.62 + 0.42 * band1 + 0.24 * band2;
    float edgePush = (turb - 0.42) * (0.58 + 0.50 * rV) + (band1 - 0.5) * 0.24;
    float topEyeCut = smoothstep(0.55, 0.98, rV) * 0.42 * clamp(1.0 - q * 2.2, 0.0, 1.0);
    float footMask = y > 0.0 ? clamp(1.0 - pow(y / 9.5, 2.0), 0.0, 1.0) : 1.0;
    float topMask = 1.0 - smoothstep(0.76, 1.10, rV + (0.48 - turb) * 0.34);
    float breakup = breakK > 0.04 ? 1.0 - smoothstep(0.14, 0.86, breakK * 1.18 - turb * 0.62 - band1 * 0.25) : 1.0;
    float body = clamp(1.06 - (q - edgePush) - topEyeCut, 0.0, 1.18) * footMask * topMask * breakup;
    if (body <= 0.05) discard;
    float footCore = exp(-q * q * 4.5) * exp(-max(0.0, rV) * 3.8) * 0.56;
    float b1sq = band1 * band1;
    float helixCrest = b1sq * b1sq * clamp(1.0 - q * 0.85, 0.0, 1.0) * (0.42 + 0.20 * turb);
    float rimGlow = smoothstep(0.45, 0.95, q) * clamp(1.15 - q, 0.0, 1.0) * 0.20 * band1;
    float rIgnite = igniteFlash * 0.22 * clamp(1.0 - rV * 0.8, 0.0, 1.0);
    heat = (body * (0.24 + 0.54 * turb) * ribbonRelief + footCore + helixCrest + rimGlow + rIgnite) * (0.94 + 0.08 * fl) * endFade;
  }
  else if (u_mode == 17) {
    // fire-wave wall + wake licks: p0=(waveX, waveH, swellK, waveAlive), p1=(crashK, TRAVEL, fl, endFade)
    float waveX = u_p0.x, waveH = u_p0.y, swellK = u_p0.z, waveAlive = u_p0.w;
    float crashK = u_p1.x, TRAVEL = u_p1.y, fl = u_p1.z, endFade = u_p1.w;
    float hWave = 0.0;
    if (waveH > 6.0 && waveAlive > 0.01 && x >= waveX - 88.0 && x <= waveX + 50.0) {
      float v = clamp(-y / max(8.0, waveH), -0.16, 1.26);
      if (v >= -0.14 && v <= 1.24) {
        float vc = clamp(v, 0.0, 1.0);
        float scoopIn = sin(vc * 3.14159265) * 14.0;
        float crestHook = smoothstep(0.54, 0.96, vc) * 26.0 * swellK;
        float frontX = waveX - scoopIn + crestHook;
        float backRamp = mix(74.0, 16.0, pow(vc, 0.72)) * (0.65 + 0.35 * swellK);
        float backX = waveX - backRamp + crestHook * 0.42;
        float underLipVoid = (vc > 0.38 && vc < 0.76 && x > waveX - 4.0 && x < frontX - 6.0)
          ? smoothstep(0.40, 0.58, vc) * (1.0 - smoothstep(0.64, 0.78, vc)) * 0.65 : 0.0;
        if (x >= backX - 16.0 && x <= frontX + 16.0) {
          float turb = boilTurbulence((x - t * 95.0) * 0.82, y * 0.84, t, S + 17, 0.088, 102.0);
          float frontDist = frontX - x;
          float uAcross = frontDist / max(10.0, frontX - backX);
          float frontMask = smoothstep(-5.0, 9.0, frontDist + (turb - 0.42) * 14.0);
          float backMask = smoothstep(-8.0, 20.0, (x - backX) + (turb - 0.38) * 24.0);
          float backHeightSlope = clamp(0.94 - max(0.0, (waveX - 10.0 - x) / 76.0) * 0.74, 0.20, 0.94);
          float lipCurlDrop = max(0.0, (x - (waveX + 8.0)) / 28.0) * 0.24;
          float topLimit = backHeightSlope - lipCurlDrop + noise1(x * 0.055 - t * 4.2, S + 41) * 0.13;
          float topMask = 1.0 - smoothstep(topLimit - 0.26, topLimit + 0.12, v + (0.48 - turb) * 0.34);
          float footMask = y > 0.0 ? clamp(1.0 - pow(y / 11.5, 2.0), 0.0, 1.0) : 1.0;
          float crashHole = crashK > 0.04 ? 1.0 - smoothstep(0.12, 0.84, crashK * 1.22 - turb * 0.65) : 1.0;
          float body = clamp(frontMask * backMask * topMask * footMask * crashHole - underLipVoid, 0.0, 1.15);
          if (body > 0.05) {
            float frontFace = exp(-pow((uAcross - 0.14) / 0.18, 2.0)) * waveAlive;
            float floorSurf = exp(-pow(vc / 0.22, 2.0)) * clamp(1.0 - uAcross * 0.75, 0.0, 1.0) * 0.34 * waveAlive;
            float crestFire = smoothstep(0.62, 0.96, vc) * frontFace * 0.44;
            float barrelStreak = pow(0.5 + 0.5 * sin(vc * 11.5 - uAcross * 9.0 - t * 15.0), 4.0) * 0.24;
            hWave = body * (0.28 + 0.58 * turb) + frontFace * 0.38 + crestFire + floorSurf + barrelStreak;
          }
        }
      }
    }
    float hWake = 0.0;
    float wakeFront = waveX - 10.0;
    if (x >= -26.0 && x <= wakeFront && y >= -52.0 && y <= 14.0) {
      float passT = mix(0.22, 2.18, clamp((x - 6.0) / max(1.0, TRAVEL - 6.0), 0.0, 1.0));
      float wakeAge = t - passT;
      if (wakeAge > 0.0 && wakeAge < 1.35) {
        float wu = wakeAge / 1.35;
        float wf = clamp((wu - 0.34) / 0.66, 0.0, 1.0);
        float wakeLife = smoothstep(0.0, 0.10, wu) * (1.0 - wf * wf);
        if (wakeLife > 0.04) {
          float lickH = (32.0 + 18.0 * (0.65 + 0.35 * sin(x * 0.16 - t * 5.2 + float(S)))) * wakeLife;
          float wy = -y / max(5.0, lickH);
          if (wy >= -0.30 && wy <= 1.15) {
            float turb = boilTurbulence(x * 0.92, y * 0.90, t, S + 67, 0.105, 94.0);
            float topCut = 1.0 - smoothstep(0.26, 1.04, wy + (0.50 - turb) * 0.58);
            float footCut = y > 0.0 ? clamp(1.0 - pow(y / 8.5, 2.0), 0.0, 1.0) : 1.0;
            float xFade = smoothstep(-26.0, -6.0, x) * (1.0 - smoothstep(wakeFront - 8.0, wakeFront + 2.0, x));
            float wShape = topCut * footCut * xFade;
            if (wShape > 0.05) hWake = (wShape * (0.30 + 0.62 * turb) + exp(-wy * wy * 4.5) * 0.32 * wakeLife) * wakeLife;
          }
        }
      }
    }
    heat = (max(hWave, hWake) + min(hWave, hWake) * 0.25) * (0.94 + 0.08 * fl) * endFade;
  }
  else if (u_mode == 18) {
    // fireball-cast comet head: p0=(headX, headY, ux, uy), p1=(R0, speedK, orbK, fl)
    float rx = x - u_p0.x, ry = y - u_p0.y, ux = u_p0.z, uy = u_p0.w;
    float R0 = u_p1.x, speedK = u_p1.y, orbK = u_p1.z, fl = u_p1.w;
    float along = rx * ux + ry * uy;
    float perp = -rx * uy + ry * ux;
    float aNorm = along >= 0.0 ? along / (R0 * (1.0 + 0.30 * speedK)) : -along / (R0 * (1.45 + 0.65 * speedK));
    float pNorm = abs(perp) / (R0 * (along < 0.0 ? max(0.35, 1.0 - aNorm * 0.45) : 1.0));
    float dist = length(vec2(aNorm, pNorm));
    if (dist > 1.55) discard;
    float turb = boilTurbulence((x - ux * t * 140.0) * 0.9, (y - uy * t * 140.0) * 0.9, t, S + 17, 0.105, 54.0);
    float body = clamp(1.06 - (dist - (turb - 0.40) * (0.72 + (along < 0.0 ? 0.40 : 0.0))), 0.0, 1.16);
    if (body <= 0.05) discard;
    heat = clamp((body * (0.30 + 0.56 * turb) + exp(-dist * dist * 4.2) * (0.50 + 0.22 * turb)) * orbK * fl, 0.0, 1.08);
  }
  else if (u_mode == 19) {
    // fireball-cast / fireball-impact smash-through blast: p0=(blastX, blastY, rx, ry), p1=(dissolveK, flashSnap, impAge, leftMin), p2=(fl, endFade, driftXSpd, driftYSpd)
    float blastX = u_p0.x, blastY = u_p0.y, rx = u_p0.z, ry = u_p0.w;
    float dissolveK = u_p1.x, flashSnap = u_p1.y, impAge = u_p1.z, leftMin = u_p1.w;
    float fl = u_p2.x, endFade = u_p2.y, spdX = u_p2.z, spdY = u_p2.w;
    float shearX = (x - blastX) + (y - blastY) * (0.28 + 0.38 * dissolveK);
    float sx = shearX / max(8.0, rx);
    float sy = (y - blastY) / max(6.0, ry);
    float dist = length(vec2(sx * (sx < 0.0 ? 0.72 : 1.32), sy * (sy < 0.0 ? 0.84 : 1.18)));
    if (dist > 1.55) discard;
    float turb = boilTurbulence((x + impAge * spdX) * 0.88, (y + impAge * spdY) * 0.88, t, S + 79, 0.098, 128.0);
    float backEat = smoothstep(-0.35, 0.85, sx) * dissolveK * 0.85;
    float dissolveHole = dissolveK > 0.02 ? smoothstep(0.06, 0.82, dissolveK * 1.18 + backEat - turb * 0.68) : 0.0;
    float leftSafe = smoothstep(leftMin, leftMin + 20.0, x);
    float body = clamp(1.06 - (dist - (turb - 0.40) * (0.86 + 0.35 * dissolveK)), 0.0, 1.18) * (1.0 - dissolveHole) * leftSafe;
    if (body <= 0.05) discard;
    float hitDist = length(vec2(x * 0.9, y + 34.0)) / 16.0;
    float core = exp(-hitDist * hitDist * 3.2) * (0.22 + 0.58 * flashSnap) * (1.0 - dissolveK);
    float streaks = pow(0.5 + 0.5 * sin((x + impAge * 110.0) * 0.22 + y * 0.24), 4.0) * 0.20 * body;
    heat = clamp((body * (0.28 + 0.58 * turb) + core + streaks) * fl * endFade, 0.0, 1.08);
  }
  else if (u_mode == 20) {
    // ember-valor-buff flank plumes: p0=(plumeIn, plumeK, dissolveK, fl)
    float plumeIn = u_p0.x, plumeK = u_p0.y, dissolveK = u_p0.z, fl = u_p0.w;
    float ax = abs(x);
    if (ax < 9.0 && y > -54.0) discard;
    float v = clamp((-y - 8.0) / (60.0 * max(0.25, plumeIn)), -0.1, 1.25);
    if (v < -0.08 || v > 1.20) discard;
    float vc = clamp(v, 0.0, 1.0);
    float centerX = mix(16.0, 26.0, pow(vc, 0.72));
    float localW = mix(7.5, 11.0, sin(vc * 3.14159265)) * (1.0 - smoothstep(0.68, 1.12, v) * 0.75);
    float qX = abs(ax - centerX) / max(2.0, localW);
    if (qX > 1.85) discard;
    float turb = boilTurbulence(x * 0.96, y * 0.88, t, S + 67, 0.105, 92.0);
    float topCut = 1.0 - smoothstep(0.55, 1.12, v + (0.48 - turb) * 0.48);
    float botCut = smoothstep(-0.08, 0.16, v);
    float dissolve = dissolveK > 0.03 ? smoothstep(0.12, 0.84, dissolveK * 1.22 - turb * 0.68) : 0.0;
    float body = clamp(1.0 - (qX - (turb - 0.42) * (0.85 + 0.55 * v)), 0.0, 1.12) * topCut * botCut * (1.0 - dissolve);
    if (body <= 0.06) discard;
    float inner = exp(-qX * qX * 3.8) * sin(vc * 3.14159265) * 0.24;
    heat = clamp((body * (0.26 + 0.56 * turb) + inner) * plumeK * fl * 0.90, 0.0, 0.96);
  }
  else if (u_mode == 21) {
    // scorch-brand-hex combustion: p0=(colH, baseR, dissolveK, flashSnap), p1=(fl, endFade, 0, 0)
    float colH = u_p0.x, baseR = u_p0.y, dissolveK = u_p0.z, flashSnap = u_p0.w;
    float fl = u_p1.x, endFade = u_p1.y;
    float v = clamp((-y + 2.0) / max(12.0, colH + 10.0), -0.15, 1.25);
    if (v < -0.12 || v > 1.22) discard;
    float sway = sin(v * 4.2 - t * 8.5 + float(S)) * (3.2 + v * 4.0);
    float dx = x - sway;
    float localR = baseR * (1.0 + 0.22 * sin(v * 3.14159265 * 1.1)) * (1.0 - smoothstep(0.54, 1.08, v) * 0.85);
    if (localR < 1.2) discard;
    float qX = abs(dx) / localR;
    if (qX > 1.92) discard;
    float turb = boilTurbulence(dx * 0.94, y * 0.84, t, S + 113, 0.098, 108.0);
    float footCut = y > 2.0 ? clamp(1.0 - pow((y - 2.0) / 9.0, 2.0), 0.0, 1.0) : 1.0;
    float topCut = 1.0 - smoothstep(0.62, 1.10, v + (0.50 - turb) * 0.44);
    float holeCut = dissolveK > 0.03 ? smoothstep(0.10, 0.82, dissolveK * 1.22 - turb * 0.70) : 0.0;
    float body = clamp(1.04 - (qX - (turb - 0.40) * (0.86 + 0.65 * v)), 0.0, 1.15) * footCut * topCut * (1.0 - holeCut);
    if (body <= 0.05) discard;
    float chestDist = length(vec2(x, y + 36.0)) / 14.0;
    float coreSear = exp(-chestDist * chestDist * 2.8) * (0.24 + 0.56 * flashSnap) * (1.0 - dissolveK);
    float veins = pow(0.5 + 0.5 * sin(dx * 0.28 + y * 0.22 - t * 11.0), 4.0) * 0.20 * body;
    heat = clamp((body * (0.26 + 0.56 * turb) + coreSear + veins) * fl * endFade, 0.0, 1.06);
  }
  else if (u_mode == 22) {
    // hit-scorch-flare: p0=(reach, coreR, dieK, slamK), p1=(fl, endFade, 0, 0)
    float reach = u_p0.x, coreR = u_p0.y, dieK = u_p0.z, slamK = u_p0.w;
    float fl = u_p1.x, endFade = u_p1.y;
    float dist = length(p);
    if (dist > reach * 1.25) discard;
    float ct = cos(-0.34), st = sin(-0.34);
    float rx = x * ct + y * st, ry = -x * st + y * ct;
    float armA = exp(-abs(ry) / (3.4 + 2.8 * (1.0 - dieK))) * clamp(1.0 - abs(rx) / (reach * 1.18), 0.0, 1.0);
    float armB = exp(-abs(rx) / (2.6 + 2.2 * (1.0 - dieK))) * clamp(1.0 - abs(ry) / (reach * 0.76), 0.0, 1.0);
    float env = max(max(armA * 1.15, armB * 0.95), clamp(1.0 - dist / max(4.0, coreR), 0.0, 1.0));
    if (env <= 0.04) discard;
    float turb = boilTurbulence(x * 1.05, y * 1.05 - t * 44.0, t, S + 13, 0.13, 118.0);
    float breakup = dieK > 0.06 ? 1.0 - smoothstep(0.14, 0.86, dieK * 1.18 - turb * 0.68) : 1.0;
    float shape = clamp(env * (0.72 + 0.56 * turb), 0.0, 1.18) * breakup;
    if (shape <= 0.06) discard;
    float hotCenter = exp(-(dist * dist) / 145.0) * (1.0 - dieK * 1.25) * 0.75;
    heat = (shape * (0.34 + 0.58 * turb) + max(0.0, hotCenter) + slamK * exp(-(dist * dist) / 200.0) * 0.55) * (0.94 + 0.08 * fl) * endFade;
  }
  else if (u_mode == 23) {
    // hit-ember-shatter: p0=(shellR, baseThick, spin, crackOpen), p1=(dieK, fl, endFade, 0)
    float shellR = u_p0.x, baseThick = u_p0.y, spin = u_p0.z, crackOpen = u_p0.w;
    float dieK = u_p1.x, fl = u_p1.y, endFade = u_p1.z;
    float dist = length(p);
    if (dist > shellR * 1.24 + baseThick * 2.0 || (dist < max(0.0, shellR * 0.62 - baseThick * 2.2) && (t > 0.14 || dist > 16.0))) discard;
    float ang = atan(y, x);
    if (ang < 0.0) ang += 6.283185307;
    float fa[5]; fa[0] = 0.18 + spin; fa[1] = 1.42 - spin * 0.6; fa[2] = 2.55 + spin * 0.8; fa[3] = 3.88 - spin * 0.7; fa[4] = 5.06 + spin * 0.5;
    float fsp[5]; fsp[0] = 0.76; fsp[1] = 0.58; fsp[2] = 0.84; fsp[3] = 0.62; fsp[4] = 0.72;
    float fro[5]; fro[0] = 1.08; fro[1] = 0.92; fro[2] = 1.04; fro[3] = 0.90; fro[4] = 1.00;
    float fsk[5]; fsk[0] = 1.1;  fsk[1] = -0.9; fsk[2] = 1.0;  fsk[3] = -1.1; fsk[4] = 0.8;
    float bestArc = 0.0, bestCore = 0.0;
    for (int i = 0; i < 5; i++) {
      float da = ang - fa[i];
      if (da > 3.14159265) da -= 6.283185307;
      if (da < -3.14159265) da += 6.283185307;
      float halfSpan = fsp[i] * mix(0.92, 0.56, crackOpen);
      if (abs(da) > halfSpan + 0.10) continue;
      float aNorm = da / max(0.08, halfSpan);
      float rErr = dist - (shellR * fro[i] + aNorm * fsk[i] * 4.5);
      float tipPinch = max(0.0, 1.0 - aNorm * aNorm);
      float localT = baseThick * (0.14 + 0.96 * tipPinch);
      if (rErr > localT * 1.15 || rErr < -localT * 1.95) continue;
      float outCut = rErr > 0.0 ? clamp(1.0 - rErr / (localT * 0.95), 0.0, 1.0) : 1.0;
      float inCut = rErr < 0.0 ? clamp(1.0 - (-rErr) / (localT * 1.75), 0.0, 1.0) : 1.0;
      float score = outCut * inCut * smoothstep(1.06, 0.72, abs(aNorm));
      if (score > bestArc) {
        bestArc = score;
        bestCore = max(bestCore, exp(-pow(rErr - localT * 0.15, 2.0) / max(1.2, localT * localT * 0.22)) * tipPinch);
      }
    }
    float slamCore = t < 0.15 ? exp(-(dist * dist) / 95.0) * (1.0 - t / 0.15) : 0.0;
    if (bestArc <= 0.04 && slamCore <= 0.04) discard;
    float turb = boilTurbulence(x * 1.04, y * 1.04 - t * 34.0, t, S + 29, 0.13, 108.0);
    float breakup = dieK > 0.06 ? 1.0 - smoothstep(0.14, 0.86, dieK * 1.18 - turb * 0.65) : 1.0;
    float arcHeat = (bestArc * (0.34 + 0.58 * turb) + bestCore * 0.68 * (1.0 - dieK * 0.75)) * breakup;
    heat = (max(arcHeat, slamCore * 0.95) + slamCore * 0.35) * (0.94 + 0.08 * fl) * endFade;
  }
  else if (u_mode == 24) {
    // hit-crimson-whip: p0=(minU, maxU, dieK, kr), p1=(knotFade, fl, endFade, 0)
    float minU = u_p0.x, maxU = u_p0.y, dieK = u_p0.z, kr = u_p0.w;
    float knotFade = u_p1.x, fl = u_p1.y, endFade = u_p1.z;
    float ca = cos(-0.58), sa = sin(-0.58);
    float u = x * ca + y * sa, v = -x * sa + y * ca;
    float dist = length(p);
    float hWhip = 0.0;
    if (u >= minU - 10.0 && u <= maxU + 10.0) {
      float uNorm = clamp(u / 58.0, -1.0, 1.0);
      float dv = v - sin(uNorm * 3.14159265 * 1.35 - t * 14.0) * (10.5 * (1.0 - 0.35 * uNorm * uNorm));
      float prog = clamp((u - minU) / max(12.0, maxU - minU), 0.0, 1.0);
      float tipTap = smoothstep(0.0, 0.18, 1.0 - prog) * smoothstep(0.0, 0.28, prog);
      float halfW = (2.8 + 8.4 * tipTap) * (1.0 - dieK * 0.45);
      if (abs(dv) <= halfW * 2.1) {
        float turb = boilTurbulence(x * 0.98, y * 0.98 - t * 38.0, t, S + 17, 0.12, 108.0);
        float perpMask = clamp(1.06 - abs(dv) / max(1.2, halfW * (0.65 + 0.72 * turb)), 0.0, 1.15);
        float headMask = 1.0 - smoothstep(maxU - 6.0, maxU + 6.0, u);
        float tailMask = smoothstep(minU - 6.0, minU + 12.0, u + (turb - 0.45) * 14.0);
        float breakup = dieK > 0.05 ? 1.0 - smoothstep(0.14, 0.86, dieK * 1.18 - turb * 0.65) : 1.0;
        float shape = perpMask * headMask * tailMask * breakup;
        if (shape > 0.04) {
          float spine = exp(-(dv * dv) / max(1.8, 7.5 * (1.0 - dieK * 0.72))) * tipTap * (1.0 - dieK * 0.75);
          hWhip = shape * (0.30 + 0.60 * turb) + spine * 0.68;
        }
      }
    }
    float hKnot = 0.0;
    if (knotFade > 0.02 && dist < 24.0) {
      float turb = boilTurbulence(x, y, t, S + 53, 0.14, 100.0);
      float kmask = clamp(1.06 - dist / (kr * (0.72 + 0.48 * turb)), 0.0, 1.15);
      hKnot = (kmask * (0.32 + 0.60 * turb) + exp(-(dist * dist) / 85.0) * 0.65) * knotFade;
    }
    heat = (max(hWhip, hKnot) + min(hWhip, hKnot) * 0.35) * (0.94 + 0.08 * fl) * endFade;
  }
  else if (u_mode == 25) {
    // hit-magma-pop: p0=(popR, dieK, slamK, fl), p1=(endFade, 0, 0, 0)
    float popR = u_p0.x, dieK = u_p0.y, slamK = u_p0.z, fl = u_p0.w, endFade = u_p1.x;
    float dist = length(p);
    if (dist > popR * 1.45) discard;
    float ang = atan(y, x);
    float lobe = noise2(cos(ang) * 2.8 + float(S) * 0.1, sin(ang) * 2.8, S + 23);
    float reach = popR * (0.82 + 0.34 * lobe);
    float turb = boilTurbulence(x * 1.05, y * 1.05 - t * 34.0, t, S + 11, 0.13, 98.0);
    float mask = clamp(1.06 - dist / max(2.0, reach * (0.72 + 0.52 * turb)), 0.0, 1.15);
    if (mask <= 0.04) discard;
    float breakup = dieK > 0.05 ? 1.0 - smoothstep(0.14, 0.86, dieK * 1.18 - turb * 0.65) : 1.0;
    float shape = mask * breakup;
    if (shape <= 0.05) discard;
    float hotCore = exp(-(dist * dist) / 135.0) * (1.0 - dieK * 1.35) * 0.72;
    heat = (shape * (0.34 + 0.60 * turb) + max(0.0, hotCore) + slamK * 0.45 * mask) * (0.94 + 0.08 * fl) * endFade;
  }
  else if (u_mode == 26) {
    // hit-solar-snap pinch: p0=(pr, pFade, 0, 0)
    float pr = u_p0.x, pFade = u_p0.y;
    float d = length(p) / max(2.0, pr);
    if (d > 1.35) discard;
    float turb = boilTurbulence(x, y, t, S + 7, 0.16, 110.0);
    float mask = clamp(1.06 - d / (0.80 + 0.36 * turb), 0.0, 1.15);
    heat = (mask * (0.45 + 0.50 * turb) + exp(-d * d * 2.4) * 0.70) * pFade;
  }
  else if (u_mode == 27) {
    // hit-solar-snap 7 spikes: p0=(maxReach, innerHole, hubR, dieK), p1=(snapFlash, fl, endFade, 0)
    float maxReach = u_p0.x, innerHole = u_p0.y, hubR = u_p0.z, dieK = u_p0.w;
    float snapFlash = u_p1.x, fl = u_p1.y, endFade = u_p1.z;
    float dist = length(p);
    if (dist > maxReach * 1.16) discard;
    float ang = atan(y, x);
    if (ang < 0.0) ang += 6.283185307;
    float sa[7]; sa[0] = 0.14; sa[1] = 0.92; sa[2] = 1.84; sa[3] = 2.66; sa[4] = 3.42; sa[5] = 4.46; sa[6] = 5.38;
    float sl[7]; sl[0] = 1.05; sl[1] = 0.72; sl[2] = 0.96; sl[3] = 0.68; sl[4] = 1.08; sl[5] = 0.80; sl[6] = 0.94;
    float sw[7]; sw[0] = 0.24; sw[1] = 0.18; sw[2] = 0.22; sw[3] = 0.19; sw[4] = 0.25; sw[5] = 0.20; sw[6] = 0.21;
    float spikeVal = 0.0;
    for (int i = 0; i < 7; i++) {
      float da = abs(ang - sa[i]);
      if (da > 3.14159265) da = 6.283185307 - da;
      float sLen = maxReach * sl[i];
      if (dist > sLen * 1.15) continue;
      float rFrac = dist / max(4.0, sLen);
      float halfA = sw[i] * pow(max(0.0, 1.0 - rFrac * 0.92), 0.75) * (1.0 - dieK * 0.38);
      if (da > halfA + 0.08) continue;
      spikeVal = max(spikeVal, clamp(1.06 - da / max(0.025, halfA), 0.0, 1.12) * clamp(1.06 - rFrac, 0.0, 1.10));
    }
    float env = max(spikeVal, clamp(1.0 - dist / max(3.0, hubR), 0.0, 1.0));
    if (env <= 0.04) discard;
    float turb = boilTurbulence(x * 1.04, y * 1.04 - t * 36.0, t, S + 43, 0.13, 108.0);
    float hollow = innerHole > 0.0 ? smoothstep(innerHole * 0.35, innerHole * 1.05, dist + (turb - 0.42) * 14.0) : 1.0;
    float breakup = dieK > 0.06 ? 1.0 - smoothstep(0.14, 0.86, dieK * 1.18 - turb * 0.66) : 1.0;
    float shape = clamp(env * (0.76 + 0.48 * turb), 0.0, 1.16) * hollow * breakup;
    if (shape <= 0.05) discard;
    float coreHeat = exp(-(dist * dist) / 130.0) * (1.0 - dieK * 1.45) * 0.76;
    heat = (shape * (0.34 + 0.60 * turb) + max(0.0, coreHeat) + snapFlash * 0.50 * exp(-(dist * dist) / 220.0)) * (0.94 + 0.08 * fl) * endFade;
  }
  else if (u_mode == 28) {
    // hit-wave-flare-1 & hit-wave-flare-3: p0=(rx, ry, ca, sa), p1=(driftX, dissK, flash, fl), p2=(fade, is3, 0, 0)
    float rx = u_p0.x, ry = u_p0.y, ca = u_p0.z, sa = u_p0.w;
    float driftX = u_p1.x, dissK = u_p1.y, flash = u_p1.z, fl = u_p1.w;
    float fade = u_p2.x;
    bool is3 = u_p2.y > 0.5;
    float dx = x - driftX;
    float lx = dx * ca - y * sa;
    float ly = dx * sa + y * ca;
    float d = length(vec2(lx / max(4.0, rx), ly / max(3.0, ry)));
    if (d > 1.55) discard;
    float turb = is3
      ? boilTurbulence((x + t * 110.0) * 1.1, y * 1.05, t, S + 53, 0.12, 108.0)
      : boilTurbulence((x + t * 90.0) * 1.1, (y - t * 60.0) * 1.1, t, S + 19, 0.12, 110.0);
    float hole = dissK > 0.03 ? smoothstep(0.08, 0.84, dissK * 1.24 - turb * 0.68) : 0.0;
    float body = clamp(1.04 - (d - (turb - 0.42) * (is3 ? 0.94 : 0.92)), 0.0, 1.14) * (1.0 - hole);
    if (body <= 0.06) discard;
    float core = exp(-(x * x + y * y) / (is3 ? 46.0 : 48.0)) * (is3 ? 0.50 : 0.52) * flash;
    heat = clamp((body * ((is3 ? 0.28 : 0.30) + 0.58 * turb) + core) * fl * fade, 0.0, 1.04);
  }
  else if (u_mode == 29) {
    // hit-wave-flare-2: p0=(rx, ry, liftY, dissK), p1=(flash, fl, fade, 0)
    float rx = u_p0.x, ry = u_p0.y, liftY = u_p0.z, dissK = u_p0.w;
    float flash = u_p1.x, fl = u_p1.y, fade = u_p1.z;
    float sy = (y - liftY) / max(4.0, ry);
    float taper = sy < 0.0 ? max(0.35, 1.0 + sy * 0.45) : 1.0;
    float d = length(vec2(x / max(4.0, rx * taper), sy));
    if (d > 1.55) discard;
    float turb = boilTurbulence(x * 1.08, (y + t * 90.0) * 1.0, t, S + 37, 0.12, 120.0);
    float hole = dissK > 0.03 ? smoothstep(0.08, 0.84, dissK * 1.24 - turb * 0.68) : 0.0;
    float body = clamp(1.04 - (d - (turb - 0.42) * 0.94), 0.0, 1.14) * (1.0 - hole);
    if (body <= 0.06) discard;
    float core = exp(-(x * x + y * y) / 44.0) * 0.50 * flash;
    heat = clamp((body * (0.28 + 0.58 * turb) + core) * fl * fade, 0.0, 1.04);
  }
  else if (u_mode == 30) {
    // fireball-launch growing orb: p0=(cx, R0, growK, holdU), p1=(handoffFade, fl, 0, 0)
    float cx = u_p0.x, R0 = u_p0.y, growK = u_p0.z, holdU = u_p0.w;
    float handoffFade = u_p1.x, fl = u_p1.y;
    float dx = (x - cx) / max(2.5, R0), dy = y / max(2.5, R0);
    float d = length(vec2(dx, dy));
    if (d > 1.55) discard;
    float turb = boilTurbulence((x - cx) * 1.05, y * 1.05, t, S + 29, 0.13, 86.0);
    float body = clamp(1.06 - (d - (turb - 0.40) * 0.78), 0.0, 1.15);
    if (body <= 0.05) discard;
    float ang = atan(dy, dx);
    float swirl = pow(0.5 + 0.5 * sin(ang * 2.0 + d * 4.0 - t * 18.0), 4.0) * 0.22;
    float core = exp(-d * d * 3.8) * (0.42 + 0.28 * holdU);
    heat = clamp((body * (0.28 + 0.56 * turb) + core + swirl) * growK * handoffFade * fl, 0.0, 1.08);
  }

  if (heat <= 0.08) discard;
  fragColor = vec4(shadeFireHeat(heat, u_emit, u_H), 1.0);
}`,
};

function getFireGpu(st, passes) {
  let res = st.customRes.fireGpu;
  if (res) return res;
  const { gl } = st;
  const progs = {
    pool: passes.getOrCreateProgram(st, 'fireGpuPool', BOX_VS, FIRE_SHADERS.poolFS),
    wisp: passes.getOrCreateProgram(st, 'fireGpuWisp', FIRE_SHADERS.wispVS, FIRE_SHADERS.wispFS),
    field: passes.getOrCreateProgram(st, 'fireGpuField', BOX_VS, FIRE_SHADERS.fieldFS),
  };

  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);

  const MAX_WISPS = 256;
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const data = new Float32Array(MAX_WISPS * 12);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  const stride = 12 * 4;
  for (let i = 0; i < 3; i++) {
    gl.enableVertexAttribArray(i + 1);
    gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, stride, i * 16);
    gl.vertexAttribDivisor(i + 1, 1);
  }
  gl.bindVertexArray(null);

  res = { progs, wispInst: { vao, buf, data, maxCount: MAX_WISPS } };
  st.customRes.fireGpu = res;
  return res;
}

class FireBatch {
  constructor(st, passes, originX, originY, ramp, flipX = 1) {
    this.st = st;
    this.gl = st.gl;
    this.gpu = getFireGpu(st, passes);
    this.ox = Math.round(originX);
    this.oy = Math.round(originY);
    this.ramp = ramp;
    this.flipX = flipX < 0 ? -1 : 1;
    this.draw2d = new GpuDraw2D(st, passes, this.ox, this.oy, [-240, 240, -240, 120]);
    this.wispCount = 0;
  }

  _drawBox(progObj, x0, y0, x1, y1, additive = false) {
    const sx0 = this.ox + x0 * this.flipX;
    const sx1 = this.ox + x1 * this.flipX;
    const bx0 = clamp(Math.floor(Math.min(sx0, sx1)) - 1, 0, 480);
    const by0 = clamp(Math.floor(this.oy + y0) - 1, 0, 270);
    const bx1 = clamp(Math.ceil(Math.max(sx0, sx1)) + 1, 0, 480);
    const by1 = clamp(Math.ceil(this.oy + y1) + 1, 0, 270);
    if (bx1 <= bx0 || by1 <= by0) return;
    const { gl, st } = this;
    if (additive) gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    else gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform4f(progObj.u.u_box, bx0, by0, bx1, by1);
    gl.bindVertexArray(st.quadVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);
  }

  px(x, y, col) { this.draw2d.addPx(x * this.flipX, y, col); }
  line(x0, y0, x1, y1, col, ht = 0.56) { this.draw2d.addLine(x0 * this.flipX, y0, x1 * this.flipX, y1, col, ht); }
  disc(cx, cy, rx, ry, col) { this.draw2d.addDisc(cx * this.flipX, cy, rx, ry, col, 0); }
  glow(x, y, r, col, k) { this.draw2d.addGlow(x * this.flipX, y, r, col, k); }

  drawFireBloom(cx, cy, rInner, rOuter, intensity) {
    if (intensity <= 0.01) return;
    this.glow(cx, cy, rOuter, this.ramp.glowDeep, 0.34 * intensity);
    this.glow(cx, cy, rInner, this.ramp.glowWarm, 0.48 * intensity);
    this.glow(cx, cy, rInner * 0.48, this.ramp.glowHot, 0.36 * intensity);
  }

  drawGroundHeatPool(cx, cy, rx, ry, intensity) {
    if (intensity <= 0.005 || rx < 2 || ry < 1) return;
    const { gl, gpu, ramp } = this;
    const p = gpu.progs.pool;
    gl.useProgram(p.prog);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform1f(p.u.u_flipX, this.flipX);
    gl.uniform1i(p.u.u_mode, 0);
    gl.uniform1f(p.u.u_time, intensity);
    gl.uniform4f(p.u.u_p0, cx, cy, rx, ry);
    gl.uniform3fv(p.u.u_glowHot, ramp.glowHot);
    gl.uniform3fv(p.u.u_glowWarm, ramp.glowWarm);
    gl.uniform3fv(p.u.u_glowDeep, ramp.glowDeep);
    this._drawBox(p, cx - rx, cy - ry, cx + rx, cy + ry, true);
  }

  drawPoolSpecial(mode, x0, y0, x1, y1, seed, p0) {
    const { gl, gpu, ramp } = this;
    const p = gpu.progs.pool;
    gl.useProgram(p.prog);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform1f(p.u.u_flipX, this.flipX);
    gl.uniform1i(p.u.u_mode, mode);
    gl.uniform1i(p.u.u_seed, seed | 0);
    gl.uniform4f(p.u.u_p0, p0[0], p0[1], p0[2], p0[3]);
    gl.uniform4fv(p.u.u_H, ramp.hFlat);
    this._drawBox(p, x0, y0, x1, y1, false);
  }

  drawField(mode, x0, y0, x1, y1, t, seed, emit, p0, p1 = [0, 0, 0, 0], p2 = [0, 0, 0, 0], p3 = [0, 0, 0, 0]) {
    const { gl, gpu, ramp } = this;
    const p = gpu.progs.field;
    gl.useProgram(p.prog);
    gl.uniform1i(p.u.u_mode, mode);
    gl.uniform1i(p.u.u_seed, seed | 0);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform1f(p.u.u_flipX, this.flipX);
    gl.uniform1f(p.u.u_time, t);
    gl.uniform1f(p.u.u_emit, emit);
    gl.uniform4f(p.u.u_p0, p0[0], p0[1], p0[2], p0[3]);
    gl.uniform4f(p.u.u_p1, p1[0], p1[1], p1[2], p1[3]);
    gl.uniform4f(p.u.u_p2, p2[0], p2[1], p2[2], p2[3]);
    gl.uniform4f(p.u.u_p3, p3[0], p3[1], p3[2], p3[3]);
    gl.uniform4fv(p.u.u_H, ramp.hFlat);
    this._drawBox(p, x0, y0, x1, y1, false);
  }

  addCurlingWisp(x, y, vx, vy, len, width, curl, life01) {
    if (life01 <= 0.03 || len < 2) return;
    const sp = Math.hypot(vx, vy) || 1;
    const inst = this.gpu.wispInst;
    if (this.wispCount >= inst.maxCount) this.flushWisps();
    const b = this.wispCount * 12;
    const d = inst.data;
    d[b + 0] = x; d[b + 1] = y; d[b + 2] = vx / sp; d[b + 3] = vy / sp;
    d[b + 4] = len; d[b + 5] = width; d[b + 6] = curl; d[b + 7] = life01;
    d[b + 8] = 0; d[b + 9] = 0; d[b + 10] = 0; d[b + 11] = 0;
    this.wispCount++;
    this.glow(x, y, width * 3.8 + 5, this.ramp.H[3], 0.42 * life01);
  }

  addMagmaGlobule(x, y, vx, vy, r, heat) {
    if (heat <= 0.05 || r < 0.7) return;
    const sp = Math.hypot(vx, vy) || 1;
    const stretch = clamp(sp * 0.022, 1.0, 3.4);
    const len = r * stretch * 1.65;
    const inst = this.gpu.wispInst;
    if (this.wispCount >= inst.maxCount) this.flushWisps();
    const b = this.wispCount * 12;
    const d = inst.data;
    d[b + 0] = x; d[b + 1] = y; d[b + 2] = vx / sp; d[b + 3] = vy / sp;
    d[b + 4] = len; d[b + 5] = r; d[b + 6] = 0; d[b + 7] = heat;
    d[b + 8] = 1; d[b + 9] = 0; d[b + 10] = 0; d[b + 11] = 0;
    this.wispCount++;
    this.glow(x, y, r * 3.6 + 5, this.ramp.H[heat > 0.65 ? 2 : 4], 0.54 * heat);
  }

  addCinderSpark(x, y, vx, vy, heat, size, twinkle = 1) {
    if (heat <= 0.04 || twinkle <= 0.1) return;
    const { H } = this.ramp;
    const idx = heat > 0.78 ? 0 : heat > 0.55 ? 2 : heat > 0.32 ? 4 : 6;
    const c = H[idx];
    const tailC = H[Math.min(8, idx + 2)];
    const sp = Math.hypot(vx, vy);
    if (size >= 2.0 && heat > 0.45) {
      this.px(x, y, H[Math.max(0, idx - 1)]);
      this.px(x - 1, y, c);
      this.px(x + 1, y, c);
      this.px(x, y - 1, c);
      this.px(x, y + 1, tailC);
      this.glow(x, y, 9.5, c, 0.58 * heat * twinkle);
    } else {
      if (sp > 28) {
        const len = clamp(sp * 0.032, 1.2, 5.2);
        this.line(x - (vx / sp) * len, y - (vy / sp) * len, x, y, tailC);
      }
      this.px(x, y, c);
      if (size > 1.35) this.px(x, y + 1, tailC);
      this.glow(x, y, 4.8 + size * 1.6, c, 0.46 * heat * twinkle);
    }
  }

  drawMagmaCracks(cracks, t, heat01) {
    if (heat01 <= 0.02) return;
    const { H } = this.ramp;
    for (let ci = 0; ci < cracks.length; ci++) {
      const c = cracks[ci];
      const n = Math.floor(c.pts.length * clamp((t - c.t0) / c.grow, 0, 1));
      for (let i = 1; i < n; i++) {
        const u = i / c.pts.length;
        const localHeat = clamp(heat01 * (1.05 - 0.55 * u), 0, 1);
        const idx = heatToRampIndex(localHeat);
        const [x0, y0] = c.pts[i - 1], [x1, y1] = c.pts[i];
        if (c.wide && u < 0.65 && localHeat > 0.25) this.line(x0, y0 + 1, x1, y1 + 1, H[Math.min(8, idx + 2)]);
        this.line(x0, y0, x1, y1, H[idx]);
        if (i % 4 === 0 && localHeat > 0.30) this.glow(x1, y1, 6 + 6 * localHeat, H[Math.max(1, idx)], 0.34 * localHeat);
      }
    }
  }

  flushWisps() {
    if (!this.wispCount) return;
    const { gl, gpu, ramp } = this;
    const inst = gpu.wispInst;
    const p = gpu.progs.wisp;
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(p.prog);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform1f(p.u.u_flipX, this.flipX);
    gl.uniform4fv(p.u.u_H, ramp.hFlat);
    gl.bindVertexArray(inst.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst.data.subarray(0, this.wispCount * 12));
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.wispCount);
    gl.bindVertexArray(null);
    this.wispCount = 0;
  }

  flushAll() {
    this.flushWisps();
    this.draw2d.flushAll();
  }
}

function footBatch(st, passes, fx, cam, defaultRamp = 'fire') {
  const L = resolveUnitLayout(fx, cam);
  return new FireBatch(st, passes, L.tx + (fx?.ox ?? 0), L.ty + (fx?.oy ?? 0), resolveFireRamp(fx, defaultRamp), fx?.flip ? -1 : 1);
}
function midBatch(st, passes, fx, cam, defaultRamp = 'fire') {
  const L = resolveUnitLayout(fx, cam);
  const midY = L.anchors[0]?.midY ?? 0;
  return new FireBatch(st, passes, L.tx + (fx?.ox ?? 0), L.ty - midY + (fx?.oy ?? 0), resolveFireRamp(fx, defaultRamp), fx?.flip ? -1 : 1);
}

// ============================================================================
// COMBAT SPELLS (13)
// ============================================================================
function renderInfernoPillar(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const S = ((fx?.seed ?? 11) | 0) * 17, HMAX = 158, RMAX = 20, fl = ckFlicker(t, S);
  const ERUPT = 0.44, PEAK_RISE = 0.62, HOLD_END = 2.22, COLLAPSE_END = 2.95;
  const buildHeat = smooth(0, ERUPT, t);
  const eruptFlash = Math.exp(-Math.pow((t - (ERUPT + 0.05)) / 0.11, 2));
  const riseK = t < ERUPT ? 0 : t < PEAK_RISE ? ease.outCubic(seg(t, ERUPT, PEAK_RISE)) : 1;
  const collapseK = smooth(HOLD_END, COLLAPSE_END, t);
  const afterFade = 1 - smooth(COLLAPSE_END - 0.15, 3.42, t);
  if (afterFade <= 0.01) return;

  const colHeight = HMAX * riseK * (1 - ease.inQuad(collapseK));
  const colWidth = RMAX * riseK * (1 + 0.36 * Math.exp(-Math.max(0, t - ERUPT) * 7.5)) * (1 - collapseK) * (0.95 + 0.06 * fl);
  const floorHeat = clamp(buildHeat * 0.72 + eruptFlash * 0.55 + (t >= ERUPT ? 0.28 * (1 - collapseK) : 0), 0, 1.1) * afterFade;

  const poolRx = 26 + 44 * clamp(buildHeat * 0.55 + riseK * 0.55, 0, 1) * (0.8 + 0.2 * afterFade);
  b.drawGroundHeatPool(0, 2, poolRx, poolRx * 0.38, (0.38 + 0.34 * eruptFlash + 0.22 * (1 - collapseK) * riseK) * fl * afterFade);
  b.drawMagmaCracks(makeMagmaCracks(S, 9, 20, 50), t, floorHeat);
  b.draw2d.flushLines();

  if (t >= ERUPT && t < ERUPT + 0.62) {
    const u = seg(t, ERUPT, ERUPT + 0.62), waveFade = (1 - u) * (1 - u * 0.35);
    for (let i = 0; i < 14; i++) {
      const r = rng(S + 881, i), ang = (i / 14) * TAU + r.range(-0.18, 0.18);
      const distR = lerp(r.range(6, 12), r.range(42, 68), ease.outCubic(u));
      const px = Math.cos(ang) * distR, py = Math.sin(ang) * distR * 0.35;
      if (px < -78 || px > 78 || py < -26 || py > 20) continue;
      b.addCurlingWisp(px, py, Math.cos(ang) * lerp(48, 12, u), Math.sin(ang) * 12 - lerp(12, 34, u), lerp(r.range(10, 17), r.range(4, 8), u), lerp(r.range(2.6, 4.2), 1.1, u), (Math.cos(ang) >= 0 ? -1 : 1) * r.range(2.2, 4.5), waveFade);
    }
  }
  if (t < ERUPT + 0.12) {
    const bu = seg(t, 0.02, ERUPT), fade = bu * (1 - smooth(ERUPT, ERUPT + 0.12, t));
    if (fade > 0.02) {
      for (let i = 0; i < 6; i++) {
        const a0 = (i / 6) * TAU + t * 5.8 + rng(S, i).next() * 0.6;
        const r = lerp(42, 5, ease.inQuad(bu));
        const px = Math.cos(a0) * r, py = Math.sin(a0) * r * 0.36 - bu * 10;
        b.addCurlingWisp(px, py, -Math.sin(a0) * 18 - px * 1.2, Math.cos(a0) * 18 * 0.36 - 14, lerp(12, 7, bu), lerp(2.2, 3.0, bu), 2.5, fade);
      }
      b.flushWisps();
      const coreR = lerp(2, 10, ease.inCubic(bu)) * fl;
      b.drawField(0, -coreR - 4, -coreR - 6, coreR + 4, coreR + 3, t, S, 0.52, [coreR, fade, 2, 1.35], [0.14, 65, 5, 0.72]);
    }
  }
  if (colHeight > 4 && colWidth > 1.2) {
    b.flushWisps();
    const padX = Math.ceil(colWidth * 2.15 + 16);
    b.drawField(1, Math.max(-84, -padX), Math.max(-198, -Math.ceil(colHeight + 20)), Math.min(84, padX), 12, t, S, 0.68, [colHeight, colWidth, collapseK, eruptFlash], [fl, afterFade, 0, 0]);
    const ci = clamp(riseK * (1 - collapseK * 0.85), 0, 1) * fl * afterFade;
    b.glow(0, -Math.max(44, colHeight * 0.24), Math.min(66, 52 + 14 * eruptFlash), b.ramp.glowWarm, (0.58 + 0.32 * eruptFlash) * ci);
    b.glow(0, -colHeight * 0.54, 68, b.ramp.glowWarm, 0.50 * ci);
    b.glow(0, -colHeight * 0.82, 48, b.ramp.glowDeep, 0.38 * ci);
  }
  if (t >= ERUPT) {
    for (let i = 0; i < 26; i++) {
      const r = rng(S + 211, i), age = t - (ERUPT + r.range(0, 2.20)), life = r.range(0.36, 0.66);
      if (age < 0 || age > life) continue;
      const k = 1 - age / life, side = i % 2 === 0 ? 1 : -1, sw = age * 4.8 * side + r.range(0, TAU);
      b.addCurlingWisp(side * r.range(RMAX * 0.5, RMAX * 1.15) + side * age * r.range(16, 38) + Math.sin(sw) * 5.5, -r.range(10, HMAX * 0.86) - age * r.range(58, 112), side * r.range(12, 28) + Math.cos(sw) * 14, -r.range(60, 112), r.range(8, 16) * (0.5 + 0.5 * k), r.range(1.7, 3.2), side * r.range(2.2, 5.8), k);
    }
  }
  for (let i = 0; i < 46; i++) {
    const r = rng(S + 503, i), age = t - (ERUPT - 0.10 + r.range(0, 2.05)), life = r.range(0.55, 1.05);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, orbitA = r.range(0, TAU) + age * r.range(3.2, 6.2) * r.sign();
    const orbitR = lerp(r.range(6, RMAX * 1.15), r.range(24, 62), ease.outQuad(age / life));
    const px = Math.cos(orbitA) * orbitR, py = -r.range(4, 36) - age * r.range(72, 138) + Math.sin(age * 5 + i) * 3;
    if (px < -84 || px > 84 || py < -198 || py > 22) continue;
    b.addCinderSpark(px, py, -Math.sin(orbitA) * orbitR * 2.4, -r.range(75, 135), k, r.chance(0.22) ? 2.1 : r.range(1.0, 1.6), 0.6 + 0.4 * Math.sin(t * 28 + i * 3.7));
  }
  if (eruptFlash > 0.04) {
    b.glow(0, -34, 46 * eruptFlash + 12, H[2], 0.56 * eruptFlash);
    b.glow(0, -28, 48 * eruptFlash + 14, H[4], 0.48 * eruptFlash);
  }
  b.flushAll();
}

function renderCinderOrb(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const D = 1.4, phase = wrap(t, D) / D, S = ((fx?.seed ?? 19) | 0) * 23, R0 = 17, TAIL = 96;
  const fl = ckLoopFlicker(phase, S);
  b.drawFireBloom(0, 0, R0 * 2.1, R0 * 2.6, 0.92 * fl);
  b.glow(-TAIL * 0.32, 0, 32, b.ramp.glowWarm, 0.44 * fl);
  b.glow(-TAIL * 0.62, 0, 24, b.ramp.glowDeep, 0.30 * fl);
  b.drawField(2, -110, -40, 42, 40, t, S, 0.66, [R0, TAIL, phase, fl]);
  loopedParticles(t, D, 16, S + 211, (r, i) => ({ side: i % 2 === 0 ? 1 : -1, x0: r.range(-18, 4), y0: (i % 2 === 0 ? 1 : -1) * r.range(R0 * 0.55, R0 * 0.98), vx: -r.range(78, 132), vy: (i % 2 === 0 ? 1 : -1) * r.range(10, 26), len: r.range(8, 16), w: r.range(1.5, 2.8), curl: (i % 2 === 0 ? 1 : -1) * r.range(2.4, 5.2), life: r.range(0.32, 0.56) }), (q, age) => {
    const k = 1 - age / q.life, px = q.x0 + q.vx * age, py = q.y0 + q.vy * age * (1 - age * 0.4);
    if (px < -112 || px > 42 || py < -38 || py > 38) return;
    b.addCurlingWisp(px, py, q.vx, q.vy, q.len * (0.55 + 0.45 * k), q.w, q.curl, k);
  });
  loopedParticles(t, D, 34, S + 503, (r) => ({ x0: r.range(-12, 10), y0: r.range(-R0 * 0.9, R0 * 0.9), vx: -r.range(92, 175), vy: r.range(-26, 26), amp: r.range(2, 6.5), freq: r.range(5, 11), ph: r.range(0, TAU), size: r.chance(0.24) ? 2.1 : r.range(1.0, 1.6), life: r.range(0.42, 0.78) }), (q, age) => {
    const k = 1 - age / q.life, px = q.x0 + q.vx * age, py = q.y0 + q.vy * age + Math.sin(age * q.freq + q.ph) * q.amp;
    if (px < -114 || px > 44 || py < -40 || py > 40) return;
    b.addCinderSpark(px, py, q.vx, q.vy, k, q.size, 0.65 + 0.35 * Math.sin(age * 32 + q.ph));
  });
  b.flushAll();
}

function renderBlazingRing(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 29) | 0) * 19, MAXR = 88, MAXH = 46, SQUASH = 0.36, IGNITE = 0.24, EXPAND_END = 1.85;
  const fl = ckFlicker(t, S);
  const preK = smooth(0, IGNITE, t), flashK = Math.exp(-Math.pow((t - (IGNITE + 0.04)) / 0.10, 2));
  const expU = seg(t, IGNITE, EXPAND_END);
  const ringR = t < IGNITE ? lerp(4, 14, ease.inQuad(preK)) : lerp(14, MAXR, ease.outCubic(expU));
  const dieK = smooth(1.70, 2.75, t), afterFade = 1 - smooth(2.55, 2.90, t);
  if (afterFade <= 0.01) return;
  const wallH = MAXH * smooth(IGNITE - 0.04, IGNITE + 0.24, t) * (1 - ease.inQuad(dieK)) * (0.94 + 0.07 * fl);

  const poolR = clamp(ringR + 18, 22, 104);
  b.drawGroundHeatPool(0, 2, poolR, poolR * SQUASH, (0.32 + 0.44 * flashK + 0.26 * (1 - dieK)) * fl * afterFade);
  b.drawMagmaCracks(makeMagmaCracks(S, 10, 26, Math.min(72, MAXR * 0.78)), t, clamp(preK * 0.65 + flashK * 0.55 + (t >= IGNITE ? 0.38 * (1 - dieK) : 0), 0, 1.05) * afterFade);
  b.draw2d.flushLines();

  if (t < IGNITE + 0.18) {
    const bu = preK * (1 - smooth(IGNITE, IGNITE + 0.18, t));
    if (bu > 0.02) {
      const cr = lerp(5, 22, ease.outQuad(preK));
      b.drawField(0, -cr - 6, -cr - 10, cr + 6, cr * 0.6 + 6, t, S, 0.68, [cr, bu, 3, 1.45], [0.13, 80, 3, 0.55]);
      b.drawFireBloom(0, -4, 34, 52, bu * 0.95);
    }
  }
  if (t >= IGNITE - 0.02 && wallH > 3) {
    const ringBand = lerp(11.5, 16.5, expU) * (1 - dieK * 0.42);
    const xPad = Math.min(110, Math.ceil(ringR + ringBand + 14));
    b.drawField(3, -xPad, Math.max(-100, -Math.ceil(ringR * SQUASH + wallH + 14)), xPad, Math.min(38, Math.ceil(ringR * SQUASH + 12)), t, S, 0.56, [ringR, wallH, dieK, flashK], [fl, afterFade, 0, 0]);
    const g = (1 - dieK * 0.85) * fl * afterFade;
    b.glow(0, -wallH * 0.35, Math.min(72, ringR * 0.72 + 24), b.ramp.glowWarm, 0.36 * g);
    b.glow(-ringR * 0.72, -wallH * 0.25, 34, b.ramp.glowWarm, 0.34 * g);
    b.glow(ringR * 0.72, -wallH * 0.25, 34, b.ramp.glowWarm, 0.34 * g);
    b.glow(0, ringR * SQUASH * 0.55 - 8, 36, b.ramp.glowHot, 0.36 * g);
  }
  if (t >= IGNITE) {
    for (let i = 0; i < 24; i++) {
      const r = rng(S + 311, i), born = IGNITE + r.range(0, 1.85), life = r.range(0.32, 0.62), age = t - born;
      if (age < 0 || age > life) continue;
      const k = 1 - age / life, rBorn = lerp(14, MAXR, ease.outCubic(seg(born, IGNITE, EXPAND_END))), ang = r.range(0, TAU);
      const px = Math.cos(ang) * (rBorn + age * r.range(16, 36)), py = Math.sin(ang) * rBorn * SQUASH - r.range(10, MAXH * 0.7) - age * r.range(48, 86);
      if (px < -108 || px > 108 || py < -96 || py > 34) continue;
      b.addCurlingWisp(px, py, Math.cos(ang) * 26, -r.range(54, 92), r.range(7, 14) * (0.5 + 0.5 * k), r.range(1.5, 2.8), (Math.cos(ang) >= 0 ? 1 : -1) * r.range(2.0, 4.8), k);
    }
  }
  for (let i = 0; i < 48; i++) {
    const r = rng(S + 617, i), born = IGNITE + r.range(0, 1.80), life = r.range(0.45, 0.92), age = t - born;
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, rBorn = lerp(12, MAXR, ease.outCubic(seg(born, IGNITE, EXPAND_END))), ang = r.range(0, TAU) + age * r.range(-1.6, 1.6);
    const px = Math.cos(ang) * (rBorn + age * r.range(10, 30)), py = Math.sin(ang) * rBorn * SQUASH - age * r.range(58, 112);
    if (px < -112 || px > 112 || py < -98 || py > 36) continue;
    b.addCinderSpark(px, py, Math.cos(ang) * 20, -80, k, r.chance(0.24) ? 2.1 : r.range(1.0, 1.6), 0.6 + 0.4 * Math.sin(t * 28 + i * 3.1));
  }
  if (flashK > 0.04) b.drawFireBloom(0, -10, 38 * flashK + 14, 58 * flashK + 18, flashK * 1.15);
  b.flushAll();
}

function renderDragonJet(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const D = 1.6, phase = wrap(t, D) / D, S = ((fx?.seed ?? 37) | 0) * 29, LEN = 158, SPREAD = 28;
  const fl = ckLoopFlicker(phase, S);
  b.drawFireBloom(8, 0, 22, 34, 0.95 * fl);
  b.glow(LEN * 0.34, -2, 42, b.ramp.glowWarm, 0.56 * fl);
  b.glow(LEN * 0.68, -6, 44, b.ramp.glowDeep, 0.42 * fl);
  b.drawField(4, -12, -54, 174, 44, t, S, 0.68, [LEN, SPREAD, phase, fl]);
  loopedParticles(t, D, 18, S + 313, (r, i) => ({ x0: r.range(18, LEN * 0.65), y0: (i % 2 === 0 ? 1 : -1) * r.range(6, SPREAD * 0.72), vx: r.range(72, 138), vy: (i % 2 === 0 ? 1 : -1) * r.range(12, 32) - r.range(12, 28), len: r.range(8, 16), w: r.range(1.6, 3.0), curl: (i % 2 === 0 ? -1 : 1) * r.range(2.5, 5.5), life: r.range(0.28, 0.52) }), (q, age) => {
    const k = 1 - age / q.life, px = q.x0 + q.vx * age, py = q.y0 + q.vy * age;
    if (px < -16 || px > 176 || py < -54 || py > 42) return;
    b.addCurlingWisp(px, py, q.vx, q.vy, q.len * (0.5 + 0.5 * k), q.w, q.curl, k);
  });
  loopedParticles(t, D, 36, S + 547, (r) => ({ x0: r.range(4, 34), y0: r.range(-7, 7), vx: r.range(135, 255), vy: r.range(-48, 38), amp: r.range(1.5, 5), freq: r.range(6, 12), ph: r.range(0, TAU), size: r.chance(0.24) ? 2.1 : r.range(1.0, 1.6), life: r.range(0.38, 0.68) }), (q, age) => {
    const k = 1 - age / q.life, px = q.x0 + q.vx * age, py = q.y0 + q.vy * age - age * age * 26 + Math.sin(age * q.freq + q.ph) * q.amp;
    if (px < -16 || px > 178 || py < -56 || py > 44) return;
    b.addCinderSpark(px, py, q.vx, q.vy, k, q.size, 0.65 + 0.35 * Math.sin(age * 34 + q.ph));
  });
  b.flushAll();
}

function renderSolarBrazier(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const D = 2.4, phase = wrap(t, D) / D, S = ((fx?.seed ?? 43) | 0) * 31, HMAX = 78, WMAX = 21;
  const fl = ckLoopFlicker(phase, S);
  b.drawGroundHeatPool(0, 4, 44, 15, 0.56 * fl);
  b.drawFireBloom(0, -HMAX * 0.34, 34, 48, 1.05 * fl);
  b.glow(0, -HMAX * 0.68, 32, b.ramp.glowWarm, 0.38 * fl);
  b.drawPoolSpecial(1, -WMAX - 4, -5, WMAX + 4, 9, S, [WMAX, phase, fl, 0]);
  b.drawField(5, -52, -98, 52, 6, t, S, 0.68, [HMAX, WMAX, phase, fl]);
  loopedParticles(t, D, 12, S + 229, (r) => ({ x0: r.range(-WMAX * 0.65, WMAX * 0.65), y0: -r.range(HMAX * 0.52, HMAX * 0.85), vx: r.range(-12, 12), vy: -r.range(36, 62), len: r.range(6, 12), w: r.range(1.4, 2.5), curl: r.sign() * r.range(2.0, 4.5), life: r.range(0.32, 0.55) }), (q, age) => {
    const k = 1 - age / q.life, px = q.x0 + q.vx * age + Math.sin(age * 6 + q.curl) * 2.5, py = q.y0 + q.vy * age;
    if (px < -52 || px > 52 || py < -108 || py > 8) return;
    b.addCurlingWisp(px, py, q.vx, q.vy, q.len * (0.5 + 0.5 * k), q.w, q.curl, k);
  });
  loopedParticles(t, D, 24, S + 571, (r) => ({ x0: r.range(-WMAX * 0.9, WMAX * 0.9), y0: -r.range(8, HMAX * 0.65), vx: r.range(-8, 8), vy: -r.range(22, 46), swayAmp: r.range(3.5, 9.5), swayFreq: r.range(2.4, 4.6), ph: r.range(0, TAU), size: r.chance(0.22) ? 2.1 : r.range(1.0, 1.5), life: r.range(1.1, 1.9) }), (q, age) => {
    const k = 1 - age / q.life, px = q.x0 + q.vx * age + Math.sin(age * q.swayFreq + q.ph) * q.swayAmp, py = q.y0 + q.vy * age;
    if (px < -54 || px > 54 || py < -110 || py > 18) return;
    b.addCinderSpark(px, py, q.vx, q.vy, k, q.size, 0.62 + 0.38 * Math.sin(age * 18 + q.ph));
  });
  b.flushAll();
}

function renderFlameCleave(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const S = ((fx?.seed ?? 101) | 0) * 19, R = 56, fl = ckFlicker(t, S);
  const endFade = 1 - smooth(0.80, 0.98, t);
  if (endFade <= 0.01) return;
  const a0 = -1.18, a1 = 2.42, tilt = -0.26, ct = Math.cos(tilt), stA = Math.sin(tilt);
  const rx = R * 1.18, ry = R * 0.74;
  const headU = ease.outExpo(seg(t, 0.03, 0.34)), tailU = ease.inOutQuad(seg(t, 0.16, 0.78));
  const headA = lerp(a0, a1, headU), tailA = lerp(a0, a1, tailU);

  const initFlash = Math.exp(-Math.pow((t - 0.045) / 0.042, 2));
  if (initFlash > 0.04) {
    const sx = Math.cos(a0) * rx, sy = Math.sin(a0) * ry;
    const ix = sx * ct - sy * stA, iy = sx * stA + sy * ct;
    b.glow(ix, iy, 28 * initFlash + 6, H[1], 0.72 * initFlash);
    b.glow(ix, iy, 42 * initFlash + 8, H[4], 0.45 * initFlash);
  }
  if (headU > 0.01 && tailU < 0.99) {
    const dissolveK = smooth(0.36, 0.90, t);
    b.drawField(8, -84, -72, 84, 72, t, S, 0.72, [rx, ry, headA, tailA], [dissolveK, fl, endFade, 0]);
    const ga = lerp(a0, a1, clamp(headU - 0.12, 0.05, 0.96));
    const gsx = Math.cos(ga) * rx, gsy = Math.sin(ga) * ry;
    const gx = gsx * ct - gsy * stA, gy = gsx * stA + gsy * ct;
    const arcAlive = Math.max(0, 1 - tailU * 1.18) * Math.max(0, 1 - dissolveK * 1.25);
    const sweepPow = Math.sin(clamp(headU, 0, 1) * Math.PI * 0.85) * arcAlive * arcAlive * endFade;
    if (sweepPow > 0.015) {
      b.glow(gx, gy, 36, b.ramp.glowHot, 0.54 * sweepPow * fl);
      b.glow(gx * 0.75, gy * 0.75, 48, b.ramp.glowWarm, 0.42 * sweepPow * fl);
      b.glow(0, 4, 52, b.ramp.glowDeep, 0.24 * sweepPow * fl);
    }
  }
  for (let i = 0; i < 16; i++) {
    const r = rng(S + 233, i), frac = (i + 0.3) / 16, age = t - (lerp(0.06, 0.30, frac) + r.range(-0.02, 0.03)), life = r.range(0.32, 0.56);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, ang = lerp(a0 + 0.15, a1 - 0.1, frac);
    const sx = Math.cos(ang) * rx * r.range(0.86, 1.04), sy = Math.sin(ang) * ry * r.range(0.86, 1.04);
    const bx = sx * ct - sy * stA, by = sx * stA + sy * ct;
    const tx0 = -Math.sin(ang) * rx, ty0 = Math.cos(ang) * ry, tlen = Math.hypot(tx0, ty0) || 1;
    const tx = (tx0 * ct - ty0 * stA) / tlen, ty = (tx0 * stA + ty0 * ct) / tlen;
    const blen = Math.hypot(bx, by) || 1, outX = bx / blen, outY = by / blen;
    const spd = r.range(38, 78), drag = (1 - Math.exp(-age * 3.4)) / 3.4, dec = Math.exp(-age * 3.4);
    const px = bx + (tx * 0.8 + outX * 0.45) * spd * drag, py = by + (ty * 0.8 + outY * 0.45) * spd * drag - age * age * 42;
    if (px < -84 || px > 84 || py < -74 || py > 64) continue;
    b.addCurlingWisp(px, py, (tx * 0.8 + outX * 0.45) * spd * dec, (ty * 0.8 + outY * 0.45) * spd * dec - age * 84, r.range(8, 15) * (0.45 + 0.55 * k), r.range(1.6, 2.9), r.sign() * r.range(2.0, 4.8), k * endFade);
  }
  for (let i = 0; i < 34; i++) {
    const r = rng(S + 521, i), frac = r.next(), age = t - lerp(0.05, 0.32, frac), life = r.range(0.28, 0.62);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, ang = lerp(a0 + 0.08, a1 - 0.05, frac);
    const sx = Math.cos(ang) * rx * r.range(0.92, 1.05), sy = Math.sin(ang) * ry * r.range(0.92, 1.05);
    const bx = sx * ct - sy * stA, by = sx * stA + sy * ct;
    const tx0 = -Math.sin(ang) * rx, ty0 = Math.cos(ang) * ry, tlen = Math.hypot(tx0, ty0) || 1;
    const tx = (tx0 * ct - ty0 * stA) / tlen, ty = (tx0 * stA + ty0 * ct) / tlen;
    const blen = Math.hypot(bx, by) || 1, outX = bx / blen, outY = by / blen;
    const spd = r.range(72, 168), drag = (1 - Math.exp(-age * 3.8)) / 3.8, dec = Math.exp(-age * 3.8);
    const px = bx + (tx * 0.72 + outX * 0.68) * spd * drag, py = by + (ty * 0.72 + outY * 0.68) * spd * drag + age * age * 36;
    if (px < -86 || px > 86 || py < -76 || py > 66) continue;
    b.addCinderSpark(px, py, (tx * 0.72 + outX * 0.68) * spd * dec, (ty * 0.72 + outY * 0.68) * spd * dec + age * 72, k * endFade, r.chance(0.24) ? 2.0 : r.range(1.0, 1.5), 0.6 + 0.4 * Math.sin(t * 36 + i * 3.1));
  }
  b.flushAll();
}

function renderBlazingCrossCut(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const S = ((fx?.seed ?? 107) | 0) * 23, SPAN = 62, fl = ckFlicker(t, S);
  const endFade = 1 - smooth(0.92, 1.09, t);
  if (endFade <= 0.01) return;
  const T1 = 0.02, T2 = 0.17, X_IGNITE = 0.24;
  const crossFlash = Math.exp(-Math.pow((t - (X_IGNITE + 0.04)) / 0.075, 2));
  const crossBurst = seg(t, X_IGNITE, 0.72);
  const crossFade = crossBurst > 0 ? (1 - ease.inQuad(crossBurst)) * smooth(X_IGNITE, X_IGNITE + 0.05, t) : 0;
  const knotR = lerp(8, 28, ease.outExpo(crossBurst));

  b.drawField(9, -78, -72, 78, 72, t, S, 0.72, [SPAN, crossBurst, crossFade, knotR], [fl, endFade, 0, 0]);
  const s1G = Math.exp(-Math.pow((t - 0.10) / 0.09, 2)), s2G = Math.exp(-Math.pow((t - 0.26) / 0.10, 2));
  b.drawFireBloom(0, 0, 28 + 16 * crossFlash, 46 + 14 * crossFlash, (0.35 * s1G + 0.78 * s2G + 0.60 * crossFade) * fl * endFade);

  if (crossFlash > 0.08) {
    const arm = Math.round(32 * crossFlash);
    for (const a of [0.64, 2.48]) {
      const ca = Math.cos(a), sa = Math.sin(a);
      b.line(-arm * ca, -arm * sa, arm * ca, arm * sa, H[4]);
      b.line(-arm * 0.68 * ca, -arm * 0.68 * sa, arm * 0.68 * ca, arm * 0.68 * sa, H[2]);
      b.line(-arm * 0.38 * ca, -arm * 0.38 * sa, arm * 0.38 * ca, arm * 0.38 * sa, H[0]);
    }
    b.glow(0, 0, 24 * crossFlash + 6, H[1], 0.76 * crossFlash);
  }
  const tipAngles = [0.64, 0.64 + Math.PI, 2.48, 2.48 + Math.PI];
  for (let i = 0; i < 12; i++) {
    const r = rng(S + 317, i), ax = i % 4, age = t - ((ax >= 2 ? T2 : T1) + r.range(0.06, 0.20)), life = r.range(0.30, 0.54);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, baseA = tipAngles[ax] + r.range(-0.22, 0.22), dist0 = r.range(10, SPAN * 0.78), spd = r.range(48, 108);
    const drag = (1 - Math.exp(-age * 3.8)) / 3.8, dec = Math.exp(-age * 3.8);
    const px = Math.cos(baseA) * (dist0 + spd * drag), py = Math.sin(baseA) * (dist0 + spd * drag) - age * age * 46;
    if (px < -78 || px > 78 || py < -72 || py > 68) continue;
    b.addCurlingWisp(px, py, Math.cos(baseA) * spd * dec, Math.sin(baseA) * spd * dec - age * 92, r.range(7, 14) * (0.45 + 0.55 * k), r.range(1.5, 2.7), r.sign() * r.range(2.0, 4.5), k * endFade);
  }
  for (let i = 0; i < 34; i++) {
    const r = rng(S + 613, i), age = t - (i < 12 ? T1 + r.range(0.02, 0.14) : X_IGNITE + r.range(0, 0.12)), life = r.range(0.26, 0.64);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, ang = r.range(0, TAU), spd = r.range(78, 185), drag = (1 - Math.exp(-age * 4.0)) / 4.0, dec = Math.exp(-age * 4.0);
    const px = Math.cos(ang) * (4 + spd * drag), py = Math.sin(ang) * (4 + spd * drag) + age * age * 42;
    if (px < -80 || px > 80 || py < -74 || py > 68) continue;
    b.addCinderSpark(px, py, Math.cos(ang) * spd * dec, Math.sin(ang) * spd * dec + age * 84, k * endFade, r.chance(0.25) ? 2.0 : r.range(1.0, 1.5), 0.6 + 0.4 * Math.sin(t * 36 + i * 2.7));
  }
  b.flushAll();
}

function renderMeteorSlam(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 113) | 0) * 29, HIT_T = 0.30, fl = ckFlicker(t, S);
  const endFade = 1 - smooth(1.18, 1.39, t);
  if (endFade <= 0.01) return;
  const preHeat = smooth(0.04, HIT_T, t) * 0.45, postU = seg(t, HIT_T, 1.32);
  const slamFlash = Math.exp(-Math.pow((t - (HIT_T + 0.03)) / 0.075, 2));
  const craterHeat = t >= HIT_T ? 1 - ease.inQuad(postU) : 0;
  const poolRx = t < HIT_T ? lerp(14, 32, smooth(0, HIT_T, t)) : lerp(34, 72, ease.outCubic(seg(t, HIT_T, HIT_T + 0.28)));
  b.drawGroundHeatPool(0, 2, poolRx, poolRx * 0.36, (preHeat + craterHeat * 0.72 + slamFlash * 0.50) * fl * endFade);
  if (t >= HIT_T - 0.02) {
    b.drawMagmaCracks(makeMagmaCracks(S + 17, 10, 22, 54), t - HIT_T + 0.02, clamp(craterHeat * 1.15 + slamFlash * 0.4, 0, 1.1) * endFade);
    b.draw2d.flushLines();
  }
  if (t < HIT_T + 0.08) {
    const fallU = ease.inQuad(seg(t, 0, HIT_T)), sx = -62, sy = -142;
    const mx = lerp(sx, 0, fallU), my = lerp(sy, -4, fallU);
    const dlen = Math.hypot(-sx, -sy), ux = -sx / dlen, uy = -sy / dlen;
    const mf = smooth(0, 0.05, t) * (1 - smooth(HIT_T, HIT_T + 0.07, t));
    const headR = lerp(10, 15, fallU), tailLen = lerp(34, 74, fallU);
    b.drawField(10, Math.max(-88, Math.floor(Math.min(mx, mx - ux * tailLen) - 22)), Math.max(-156, Math.floor(Math.min(my, my - uy * tailLen) - 20)), Math.min(88, Math.ceil(mx + 22)), Math.min(26, Math.ceil(my + 22)), t, S, 0.74, [mx, my, ux, uy], [headR, tailLen, mf, fl]);
    b.glow(mx, my, 36, b.ramp.glowHot, 0.72 * mf * fl);
    b.glow(mx - ux * 18, my - uy * 18, 44, b.ramp.glowWarm, 0.46 * mf * fl);
  }
  if (t >= HIT_T - 0.01 && t < 1.16) {
    const cu = seg(t, HIT_T, 1.08), dieK = smooth(0.32, 0.98, cu);
    const crownR = lerp(16, 68, ease.outExpo(seg(cu, 0, 0.46))), crownH = lerp(18, 86, ease.outCubic(seg(cu, 0, 0.36))) * (1 - ease.inQuad(dieK) * 0.78);
    const padX = Math.min(86, Math.ceil(crownR + 18)), topY = Math.max(-146, -Math.ceil(crownH + 22));
    b.drawField(11, -padX, topY, padX, 24, t, S, 0.70, [crownR, crownH, cu, dieK], [slamFlash, fl, endFade, 0]);
    b.drawFireBloom(0, -14, 34 + 16 * slamFlash, 54 + 14 * slamFlash, (craterHeat * 0.72 + slamFlash * 0.65) * fl * endFade);
  }
  if (t >= HIT_T) {
    for (let i = 0; i < 16; i++) {
      const r = rng(S + 347, i), age = t - (HIT_T + r.range(0, 0.14)), life = r.range(0.42, 0.84);
      if (age < 0 || age > life) continue;
      const k = 1 - age / life, side = i % 2 === 0 ? 1 : -1, vx0 = side * r.range(36, 118), vy0 = -r.range(95, 195);
      const px = vx0 * age, py = -4 + vy0 * age + 125 * age * age;
      if (px < -86 || px > 86 || py < -154 || py > 34) continue;
      b.addCurlingWisp(px, py, vx0, vy0 + 250 * age, r.range(8, 16) * (0.45 + 0.55 * k), r.range(1.7, 3.2), -side * r.range(2.2, 5.2), k * endFade);
    }
  }
  for (let i = 0; i < 42; i++) {
    const r = rng(S + 733, i), isTrail = i < 12, born = isTrail ? r.range(0.02, HIT_T - 0.04) : HIT_T + r.range(0, 0.16);
    const life = isTrail ? r.range(0.24, 0.44) : r.range(0.36, 0.86), age = t - born;
    if (age < 0 || age > life) continue;
    const k = 1 - age / life;
    let px, py, vx, vy;
    if (isTrail) {
      const fu = ease.inQuad(seg(born, 0, HIT_T));
      vx = -r.range(18, 52); vy = -r.range(32, 82);
      px = lerp(-62, 0, fu) + r.range(-6, 6) + vx * age; py = lerp(-142, -4, fu) + r.range(-6, 6) + vy * age;
    } else {
      vx = r.sign() * r.range(32, 165); const vy0 = -r.range(80, 215);
      px = vx * age; py = -2 + vy0 * age + 112.5 * age * age; vy = vy0 + 225 * age;
    }
    if (px < -88 || px > 88 || py < -156 || py > 36) continue;
    b.addCinderSpark(px, py, vx, vy, k * endFade, r.chance(0.25) ? 2.1 : r.range(1.0, 1.6), 0.6 + 0.4 * Math.sin(t * 36 + i * 2.5));
  }
  b.flushAll();
}

function renderSearingThrust(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const S = ((fx?.seed ?? 127) | 0) * 31, LEN = 146, LAUNCH = 0.08, fl = ckFlicker(t, S);
  const endFade = 1 - smooth(0.80, 0.99, t);
  if (endFade <= 0.01) return;
  const tipU = ease.outExpo(seg(t, LAUNCH, 0.30)), tailU = ease.inQuad(seg(t, 0.24, 0.84));
  const tipX = lerp(4, LEN, tipU), tailX = lerp(-8, LEN * 0.88, tailU), dissolveK = smooth(0.32, 0.90, t);

  const pf = Math.exp(-Math.pow((t - LAUNCH) / 0.055, 2));
  if (pf > 0.04) { b.glow(0, 0, 26 * pf + 8, H[1], 0.74 * pf); b.glow(4, 0, 38 * pf + 8, H[4], 0.44 * pf); }
  if (t >= LAUNCH - 0.02 && tipX > tailX + 4) {
    b.drawField(12, Math.max(-34, Math.floor(tailX - 18)), -54, Math.min(172, Math.ceil(tipX + 18)), 54, t, S, 0.72, [tipX, tailX, LEN, dissolveK], [fl, endFade, 0, 0]);
    const lanceAlive = Math.max(0, 1 - dissolveK * 1.22) * Math.max(0, 1 - tailU * 1.15);
    const gp = lanceAlive * lanceAlive * endFade * fl;
    if (gp > 0.015) {
      b.glow(Math.min(156, tipX - 6), 0, 32, b.ramp.glowHot, 0.68 * gp);
      b.glow(lerp(tailX, tipX, 0.58), 0, 44, b.ramp.glowWarm, 0.46 * gp);
    }
  }
  for (let i = 0; i < 14; i++) {
    const r = rng(S + 263, i), age = t - (LAUNCH + r.range(0.02, 0.24)), life = r.range(0.26, 0.52);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, side = i % 2 === 0 ? 1 : -1, bx = r.range(8, LEN * 0.85), by = side * r.range(4, 12);
    const vx0 = r.range(42, 118), vy0 = side * r.range(24, 62), drag = (1 - Math.exp(-age * 3.8)) / 3.8, dec = Math.exp(-age * 3.8);
    const px = bx + vx0 * drag, py = by + vy0 * drag - age * age * 28;
    if (px < -34 || px > 170 || py < -54 || py > 54) continue;
    b.addCurlingWisp(px, py, vx0 * dec, vy0 * dec - age * 56, r.range(8, 16) * (0.45 + 0.55 * k), r.range(1.5, 2.8), -side * r.range(2.0, 4.4), k * endFade);
  }
  for (let i = 0; i < 36; i++) {
    const r = rng(S + 619, i), age = t - (LAUNCH + r.range(0, 0.26)), life = r.range(0.24, 0.60);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, vx0 = r.range(95, 235), vy0 = r.range(-48, 48), drag = (1 - Math.exp(-age * 3.6)) / 3.6, dec = Math.exp(-age * 3.6);
    const px = r.range(2, LEN * 0.92) + vx0 * drag, py = r.range(-10, 10) + vy0 * drag;
    if (px < -34 || px > 172 || py < -54 || py > 54) continue;
    b.addCinderSpark(px, py, vx0 * dec, vy0 * dec, k * endFade, r.chance(0.24) ? 2.0 : r.range(1.0, 1.5), 0.6 + 0.4 * Math.sin(t * 36 + i * 2.3));
  }
  b.flushAll();
}

function renderIgniteDetonation(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const S = ((fx?.seed ?? 139) | 0) * 37, RMAX = 46, DETONATE = 0.38, fl = ckFlicker(t, S);
  const endFade = 1 - smooth(1.00, 1.19, t);
  if (endFade <= 0.01) return;

  if (t < DETONATE + 0.06) {
    const bu = seg(t, 0, DETONATE), fade = smooth(0, 0.05, t) * (1 - smooth(DETONATE - 0.02, DETONATE + 0.05, t));
    const outerReach = lerp(62, 16, ease.inQuad(bu));
    const pinchR = bu < 0.72 ? lerp(6, 15, ease.outQuad(bu / 0.72)) : lerp(15, 7.5, ease.inQuad((bu - 0.72) / 0.28));
    const pad = Math.min(68, Math.ceil(outerReach + 8));
    b.drawField(13, -pad, -pad, pad, pad, t, S, 0.72, [outerReach, pinchR, bu, fade], [fl, 0, 0, 0]);
    b.drawFireBloom(0, 0, lerp(16, 30, bu), lerp(28, 44, bu), (0.42 + 0.68 * bu) * fade * fl);
  }
  if (t >= DETONATE - 0.02) {
    const du = seg(t, DETONATE, 1.08), dieU = seg(du, 0.22, 0.96);
    const slamK = Math.exp(-Math.pow((t - (DETONATE + 0.03)) / 0.06, 2));
    const outerR = lerp(10, RMAX * 1.30, ease.outExpo(seg(du, 0, 0.50)));
    const innerHole = dieU > 0 ? lerp(0, RMAX * 1.18, ease.outQuad(dieU)) : 0;
    const pad = Math.min(74, Math.ceil(outerR + 14));
    if (dieU < 0.98) b.drawField(14, -pad, -pad, pad, pad, t, S, 0.72, [outerR, innerHole, dieU, slamK], [(t - DETONATE) * 58, fl, endFade, 0]);
    const blastAlive = Math.max(0, 1 - dieU * 1.18);
    if (blastAlive > 0.02 || slamK > 0.02) b.drawFireBloom(0, 0, lerp(28, 46, seg(du, 0, 0.28)), lerp(42, 58, seg(du, 0, 0.34)), (0.84 * blastAlive * blastAlive + 0.72 * slamK) * fl * endFade);
    for (let i = 0; i < 14; i++) {
      const r = rng(S + 401, i), age = t - (DETONATE + r.range(0, 0.08)), life = r.range(0.32, 0.62);
      if (age < 0 || age > life) continue;
      const k = 1 - age / life, ang = (i / 14) * TAU + r.range(-0.18, 0.18), spd = r.range(86, 165);
      const drag = (1 - Math.exp(-age * 3.8)) / 3.8, dec = Math.exp(-age * 3.8);
      const px = Math.cos(ang) * (8 + spd * drag), py = Math.sin(ang) * (8 + spd * drag) - age * age * 40;
      if (px < -74 || px > 74 || py < -74 || py > 72) continue;
      b.addCurlingWisp(px, py, Math.cos(ang) * spd * dec, Math.sin(ang) * spd * dec - age * 80, r.range(8, 16) * (0.45 + 0.55 * k), r.range(1.7, 3.1), r.sign() * r.range(2.2, 5.2), k * endFade);
    }
    if (slamK > 0.08) {
      const arm = Math.round(38 * slamK);
      b.line(-arm, 0, arm, 0, H[4]); b.line(-arm * 0.65, 0, arm * 0.65, 0, H[2]); b.line(-arm * 0.35, 0, arm * 0.35, 0, H[0]);
      b.line(0, -arm * 0.72, 0, arm * 0.72, H[2]); b.line(0, -arm * 0.35, 0, arm * 0.35, H[0]);
      b.glow(0, 0, 30 * slamK + 8, H[0], 0.76 * slamK);
    }
  }
  for (let i = 0; i < 40; i++) {
    const r = rng(S + 751, i);
    if (i < 12) {
      const born = r.range(0, 0.14), life = DETONATE - born, age = t - born;
      if (age < 0 || age > life || life <= 0.05) continue;
      const u = age / life, ang = r.range(0, TAU) + u * 1.4, dist = lerp(r.range(48, 66), 3, ease.inQuad(u));
      b.addCinderSpark(Math.cos(ang) * dist, Math.sin(ang) * dist, -Math.cos(ang) * 110, -Math.sin(ang) * 110, smooth(0, 0.2, u) * (1 - smooth(0.85, 1, u)), 1.4, 1);
    } else {
      const age = t - (DETONATE + r.range(0, 0.08)), life = r.range(0.30, 0.72);
      if (age < 0 || age > life) continue;
      const k = 1 - age / life, ang = r.range(0, TAU), spd = r.range(95, 225), drag = (1 - Math.exp(-age * 4.0)) / 4.0, dec = Math.exp(-age * 4.0);
      const px = Math.cos(ang) * (5 + spd * drag), py = Math.sin(ang) * (5 + spd * drag) + age * age * 46;
      if (px < -76 || px > 76 || py < -76 || py > 74) continue;
      b.addCinderSpark(px, py, Math.cos(ang) * spd * dec, Math.sin(ang) * spd * dec + age * 92, k * endFade, r.chance(0.26) ? 2.1 : r.range(1.0, 1.6), 0.6 + 0.4 * Math.sin(t * 38 + i * 2.9));
    }
  }
  b.flushAll();
}

function renderFlameVortex(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 211) | 0) * 23, HMAX = 170, IGNITE = 0.46, FULL_RISE = 0.88, HOLD_END = 2.55, BREAK_END = 3.24;
  const fl = ckFlicker(t, S);
  const endFade = 1 - smooth(BREAK_END - 0.14, 3.50, t);
  if (endFade <= 0.01) return;
  const buildU = smooth(0, IGNITE, t);
  const riseK = t < IGNITE ? 0 : t < FULL_RISE ? ease.outCubic(seg(t, IGNITE, FULL_RISE)) : 1;
  const breakK = smooth(HOLD_END, BREAK_END, t);
  const igniteFlash = Math.exp(-Math.pow((t - (IGNITE + 0.05)) / 0.11, 2));
  const vortexH = HMAX * riseK * (1 - ease.inQuad(breakK) * 0.65);
  const widthEnv = riseK * (1 - breakK * 0.85) * (0.95 + 0.06 * fl);

  const poolRx = lerp(22, 68, clamp(buildU * 0.55 + riseK * 0.55, 0, 1)) * (1 - breakK * 0.35);
  b.drawGroundHeatPool(0, 2, poolRx, poolRx * 0.34, (0.36 * buildU + 0.44 * widthEnv + 0.35 * igniteFlash) * fl * endFade);

  if (t < IGNITE + 0.22) {
    const bu = seg(t, 0, IGNITE), fade = smooth(0, 0.08, t) * (1 - smooth(IGNITE, IGNITE + 0.22, t));
    if (fade > 0.02) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * TAU + t * (7.5 + bu * 7.0), rad = lerp(56, 12, ease.inQuad(bu));
        const px = Math.cos(a) * rad, py = Math.sin(a) * rad * 0.34 - bu * 8;
        b.addCurlingWisp(px, py, -Math.sin(a) * 90 - px * 1.4, Math.cos(a) * 32 - 22, lerp(15, 9, bu), lerp(2.0, 3.2, bu), 3.4, fade);
      }
      b.flushWisps();
      const r0 = lerp(10, 24, bu);
      b.drawField(15, -r0 - 8, -16, r0 + 8, 12, t, S, 0.62, [r0, fade, fl, 0]);
    }
  }
  if (vortexH > 6 && widthEnv > 0.04) {
    b.drawField(16, -92, Math.max(-188, -Math.ceil(vortexH + 14)), 92, 12, t, S, 0.68, [vortexH, widthEnv, breakK, igniteFlash], [fl, endFade, 0, 0]);
    const bloomEnv = Math.max(0, 1 - breakK * 1.18), gPow = widthEnv * bloomEnv * bloomEnv * fl * endFade;
    if (gPow > 0.015) {
      b.glow(0, -18, 48, b.ramp.glowHot, (0.54 + 0.32 * igniteFlash) * gPow);
      b.glow(0, -vortexH * 0.48, 66, b.ramp.glowWarm, 0.48 * gPow);
      b.glow(0, -vortexH * 0.82, 74, b.ramp.glowDeep, 0.36 * gPow);
    }
  }
  if (t >= IGNITE) {
    for (let i = 0; i < 24; i++) {
      const r = rng(S + 307, i), age = t - (IGNITE + r.range(0, 2.25)), life = r.range(0.42, 0.78);
      if (age < 0 || age > life) continue;
      const u = age / life, k = 1 - u, climbV = clamp(r.range(0.05, 0.35) + u * r.range(0.55, 0.88), 0, 1.05);
      const ang = r.range(0, TAU) + age * r.range(7.0, 11.5), funnelR = (15 + 48 * Math.pow(climbV, 1.25)) * r.range(0.95, 1.26);
      const sway = Math.sin(climbV * 4.2 - t * 5.8 + S) * (4.5 + 9.5 * climbV);
      const px = sway + Math.cos(ang) * funnelR, py = -climbV * HMAX * riseK + Math.sin(ang) * funnelR * 0.22;
      if (px < -96 || px > 96 || py < -186 || py > 18) continue;
      b.addCurlingWisp(px, py, -Math.sin(ang) * funnelR * 6.5, -HMAX * 0.75 + Math.cos(ang) * funnelR * 1.6, r.range(9, 17) * (0.45 + 0.55 * k), r.range(1.6, 3.0), (Math.cos(ang) >= 0 ? 1 : -1) * r.range(2.4, 5.4), k * endFade);
    }
  }
  for (let i = 0; i < 52; i++) {
    const r = rng(S + 787, i), age = t - ((i < 10 ? 0.08 : IGNITE - 0.06) + r.range(0, 2.35)), life = r.range(0.55, 1.05);
    if (age < 0 || age > life) continue;
    const u = age / life, k = 1 - u, climbV = clamp(r.range(0, 0.22) + u * r.range(0.72, 1.05), 0, 1.08);
    const ang = r.range(0, TAU) + age * r.range(6.2, 11.8), orbR = (14 + 62 * Math.pow(climbV, 1.15)) * r.range(0.75, 1.35);
    const px = Math.cos(ang) * orbR, py = -climbV * HMAX * Math.max(0.25, riseK) + Math.sin(ang) * orbR * 0.22;
    if (px < -100 || px > 100 || py < -188 || py > 22) continue;
    b.addCinderSpark(px, py, -Math.sin(ang) * orbR * 5.2, -115, k * endFade, r.chance(0.22) ? 2.1 : r.range(1.0, 1.6), 0.6 + 0.4 * Math.sin(t * 32 + i * 3.1));
  }
  b.flushAll();
}

function renderFireWave(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 223) | 0) * 31, TRAVEL = 154, HMAX = 92, SWELL_END = 0.42, CRASH_T = 2.18, DIE_END = 3.06;
  const fl = ckFlicker(t, S);
  const endFade = 1 - smooth(DIE_END - 0.14, 3.30, t);
  if (endFade <= 0.01) return;
  const swellK = ease.outCubic(seg(t, 0, SWELL_END)), surgeU = seg(t, 0.22, CRASH_T);
  const crashK = smooth(CRASH_T - 0.08, CRASH_T + 0.56, t);
  const waveX = lerp(6, TRAVEL, ease.inOutQuad(surgeU));
  const waveH = HMAX * swellK * (0.86 + 0.20 * Math.sin(surgeU * Math.PI)) * (1 - ease.inQuad(crashK) * 0.88);
  const waveAlive = swellK * Math.max(0, 1 - crashK * 1.15);

  if (waveAlive > 0.02) b.drawGroundHeatPool(clamp(waveX - 28, -10, TRAVEL - 18), 4, clamp(34 + waveX * 0.36, 30, 88), 15, 0.44 * waveAlive * fl * endFade);
  if (swellK > 0.02) {
    b.drawField(17, Math.max(-34, Math.floor(Math.min(-22, waveX - 110))), -132, Math.min(204, Math.ceil(waveX + 52)), 16, t, S, 0.68, [waveX, waveH, swellK, waveAlive], [crashK, TRAVEL, fl, endFade]);
    if (waveAlive > 0.03) {
      const wp = waveAlive * waveAlive * fl * endFade;
      b.glow(clamp(waveX + 10, -16, 184), -waveH * 0.62, 46, b.ramp.glowHot, 0.58 * wp);
      b.glow(clamp(waveX - 10, -16, 178), -waveH * 0.32, 64, b.ramp.glowWarm, 0.46 * wp);
      b.glow(clamp(waveX - 36, -16, 166), -14, 52, b.ramp.glowDeep, 0.32 * wp);
    }
  }
  for (let i = 0; i < 24; i++) {
    const r = rng(S + 389, i), born = lerp(0.34, CRASH_T + 0.08, i / 24) + r.range(-0.04, 0.04), life = r.range(0.34, 0.62), age = t - born;
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, bx = lerp(8, TRAVEL, ease.inOutQuad(seg(born, 0.22, CRASH_T))) + r.range(6, 22), by = -r.range(HMAX * 0.48, HMAX * 0.96);
    const vx0 = r.range(54, 122), vy0 = r.range(-44, 24), px = bx + vx0 * age, py = by + vy0 * age + 77.5 * age * age;
    if (px < -34 || px > 200 || py < -132 || py > 20) continue;
    b.addCurlingWisp(px, py, vx0, vy0 + 155 * age, r.range(8, 16) * (0.45 + 0.55 * k), r.range(1.7, 3.1), r.range(2.2, 5.2), k * endFade);
  }
  for (let i = 0; i < 52; i++) {
    const r = rng(S + 811, i), born = r.range(0.24, CRASH_T + 0.22), life = r.range(0.40, 0.86), age = t - born;
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, bS = seg(born, 0.22, CRASH_T);
    let px, py, vx, vy;
    if (i % 2 === 0) {
      const bx = lerp(8, TRAVEL, ease.inOutQuad(bS)) + r.range(-2, 18), by = -r.range(18, HMAX * 0.94);
      vx = r.range(48, 138); vy = r.range(-62, 24) + age * 115;
      px = bx + vx * age; py = by + (vy - age * 57) * age;
    } else {
      const bx = r.range(-18, lerp(8, TRAVEL, ease.inOutQuad(bS)));
      vx = r.range(-12, 34); vy = -r.range(48, 108);
      px = bx + vx * age + Math.sin(age * 6 + i) * 4; py = -r.range(2, 18) + vy * age;
    }
    if (px < -36 || px > 202 || py < -134 || py > 22) continue;
    b.addCinderSpark(px, py, vx, vy, k * endFade, r.chance(0.24) ? 2.1 : r.range(1.0, 1.6), 0.6 + 0.4 * Math.sin(t * 34 + i * 2.7));
  }
  b.flushAll();
}

const FB_LAUNCH_X = 114, FB_LAUNCH_Y = -52, FB_HIT_X = 0, FB_HIT_Y = -34;
function fbBallPos(u) { const mu = 1 - u; return { x: mu * mu * FB_LAUNCH_X + 2 * mu * u * 56 + u * u * FB_HIT_X, y: mu * mu * FB_LAUNCH_Y + 2 * mu * u * -104 + u * u * FB_HIT_Y }; }
function fbBallTan(u) { const dx = 2 * (1 - u) * (56 - FB_LAUNCH_X) + 2 * u * (FB_HIT_X - 56), dy = 2 * (1 - u) * (-104 - FB_LAUNCH_Y) + 2 * u * (FB_HIT_Y - -104), l = Math.hypot(dx, dy) || 1; return { ux: dx / l, uy: dy / l }; }

function renderFireballCast(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const S = ((fx?.seed ?? 113) | 0) * 31, IMPACT_T = 0.44, fl = ckFlicker(t, S);
  const endFade = 1 - smooth(0.98, 1.26, t);
  if (endFade <= 0.01) return;

  if (t < IMPACT_T + 0.06) {
    const pos = fbBallPos(ease.inCubic(seg(t, 0.12, IMPACT_T)));
    const k = smooth(0, 0.10, t) * (1 - smooth(IMPACT_T, IMPACT_T + 0.06, t));
    b.drawGroundHeatPool(clamp(pos.x, -76, 118), 4, 24, 8, 0.26 * k * fl);
  }
  if (t >= IMPACT_T - 0.03) {
    const impIn = ease.outCubic(seg(t, IMPACT_T - 0.03, IMPACT_T + 0.12)), impOut = 1 - smooth(IMPACT_T + 0.30, 1.22, t), fk = impIn * impOut * endFade;
    if (fk > 0.02) { b.drawGroundHeatPool(-14, 4, 46 * impIn, 13 * impIn, 0.46 * fk * fl); b.drawMagmaCracks(makeMagmaCracks(S + 83, 6, 14, 34), Math.max(0, t - IMPACT_T), fk * fl); b.draw2d.flushLines(); }
  }
  if (t < 0.24) {
    const cu = seg(t, 0, 0.16), sf = smooth(0, 0.05, t) * (1 - smooth(0.14, 0.24, t));
    if (sf > 0.02) {
      for (let i = 0; i < 5; i++) {
        const a0 = (i / 5) * TAU + t * 11.5, r = lerp(24, 3, ease.inQuad(cu));
        b.addCurlingWisp(FB_LAUNCH_X + Math.cos(a0) * r, FB_LAUNCH_Y + Math.sin(a0) * r, -Math.sin(a0) * 32 - Math.cos(a0) * 28, Math.cos(a0) * 32 - Math.sin(a0) * 28, lerp(9, 5, cu), 1.5, 2.4, sf * fl);
      }
      const kick = Math.exp(-Math.pow((t - 0.14) / 0.045, 2));
      if (kick > 0.04) b.glow(FB_LAUNCH_X, FB_LAUNCH_Y, 22, b.ramp.glowHot, 0.52 * kick * fl);
    }
  }
  if (t <= IMPACT_T + 0.05) {
    const gatherK = ease.outCubic(seg(t, 0.02, 0.14)), flightU = ease.inCubic(seg(t, 0.12, IMPACT_T));
    const orbK = gatherK * (1 - smooth(IMPACT_T - 0.01, IMPACT_T + 0.05, t));
    if (orbK > 0.02) {
      const head = fbBallPos(flightU), tang = fbBallTan(flightU), R0 = lerp(6, 13, gatherK);
      const tailSpan = lerp(0.06, 0.58, smooth(0.12, 0.36, t));
      for (let s = 22; s >= 1; s--) {
        const frac = s / 22, uS = flightU - frac * tailSpan;
        if (uS < 0) continue;
        const sp = fbBallPos(uS), stT = fbBallTan(uS), cork = Math.sin(uS * 24 - t * 28) * (2.5 + frac * 6.0);
        const bx = sp.x - stT.uy * cork, by = sp.y + stT.ux * cork, rad = lerp(R0 * 0.72, 1.4, Math.pow(frac, 0.78)) * orbK;
        const loc = clamp((1 - frac * 0.78) * fl, 0, 1);
        b.disc(bx, by, rad, rad, H[loc >= 0.88 ? 0 : loc >= 0.72 ? 2 : loc >= 0.52 ? 4 : loc >= 0.32 ? 6 : 8]);
        if (s % 5 === 0) b.glow(bx, by, 10 + rad * 1.6, H[3], 0.24 * (1 - frac) * orbK * fl);
      }
      b.draw2d.flushDiscs();
      b.drawField(18, Math.max(-104, Math.floor(head.x - R0 * 2.2 - 6)), Math.max(-116, Math.floor(head.y - R0 * 2.2 - 6)), Math.min(138, Math.ceil(head.x + R0 * 2.4 + 6)), Math.min(34, Math.ceil(head.y + R0 * 2.2 + 6)), t, S, 0.68, [head.x, head.y, tang.ux, tang.uy], [R0, clamp(flightU * 1.4, 0, 1), orbK, fl]);
      b.glow(clamp(head.x, -88, 124), clamp(head.y, -100, 22), 26, b.ramp.glowWarm, 0.46 * orbK * fl);
      b.glow(clamp(head.x, -88, 124), clamp(head.y, -100, 22), 13, b.ramp.glowHot, 0.42 * orbK * fl);
    }
    for (let i = 0; i < 20; i++) {
      const r = rng(S + 233, i), born = r.range(0.12, IMPACT_T - 0.02), life = r.range(0.18, 0.38), age = t - born;
      if (age < 0 || age > life) continue;
      const fu = ease.inCubic(seg(born, 0.12, IMPACT_T)), bp = fbBallPos(fu), bt = fbBallTan(fu);
      const vx = -bt.ux * r.range(24, 64) + r.range(-22, 22), vy = -bt.uy * r.range(24, 64) + r.range(-26, 18);
      b.addCinderSpark(bp.x + vx * age, bp.y + vy * age, vx, vy, 1 - age / life, r.chance(0.3) ? 1.9 : 1.15, 0.85);
    }
  }
  if (t >= IMPACT_T - 0.02) {
    const impAge = Math.max(0, t - IMPACT_T), impU = seg(t, IMPACT_T, 1.24), slamIn = ease.outCubic(seg(t, IMPACT_T - 0.02, IMPACT_T + 0.13));
    const dissolveK = smooth(IMPACT_T + 0.18, 1.18, t), alive = (1 - dissolveK) * endFade, flashSnap = Math.exp(-Math.pow((t - (IMPACT_T + 0.025)) / 0.085, 2));
    if (alive > 0.02) {
      const blastX = -lerp(0, 62, ease.outQuad(impU)), blastY = FB_HIT_Y - lerp(0, 42, Math.pow(impU, 0.85));
      const rx = lerp(16, 48, slamIn) * (1 + 0.36 * dissolveK), ry = lerp(14, 34, slamIn) * (1 - 0.32 * dissolveK);
      b.drawField(19, Math.max(-106, Math.floor(blastX - rx * 1.45 - 8)), Math.max(-116, Math.floor(blastY - ry * 1.55 - 8)), Math.min(54, Math.ceil(blastX + rx * 1.15 + 8)), Math.min(18, Math.ceil(blastY + ry * 1.35 + 8)), t, S, 0.66, [blastX, blastY, rx, ry], [dissolveK, flashSnap, impAge, -106], [fl, endFade, 135, 58]);
      b.glow(clamp(blastX, -88, 42), clamp(blastY, -98, 14), 34, b.ramp.glowWarm, (0.30 * alive + 0.34 * flashSnap) * fl);
      if (flashSnap > 0.03) b.glow(FB_HIT_X, FB_HIT_Y, 20, b.ramp.glowHot, 0.54 * flashSnap * fl);
    }
    for (let i = 0; i < 18; i++) {
      const r = rng(S + 389, i), born = IMPACT_T + r.range(0, 0.34), life = r.range(0.28, 0.54), age = t - born;
      if (age < 0 || age > life) continue;
      const k = 1 - age / life, bAge = Math.max(0, born - IMPACT_T);
      let vx, vy, bx, by;
      if (i < 5) { vx = -r.range(64, 122); vy = -r.range(10, 28); bx = -r.range(0, 16); by = 2; }
      else { const a = r.range(Math.PI * 0.72, Math.PI * 1.28), sp = r.range(72, 138); vx = Math.cos(a) * sp; vy = Math.sin(a) * sp - r.range(16, 42); bx = -bAge * 68 + r.range(-6, 6); by = FB_HIT_Y - bAge * 36 + r.range(-10, 10); }
      b.addCurlingWisp(bx + vx * age, by + vy * age - 18 * age * age, vx, vy, r.range(8, 16) * (0.40 + 0.60 * k), r.range(1.2, 2.3), -r.range(2.4, 5.2), k * endFade);
    }
    for (let i = 0; i < 40; i++) {
      const r = rng(S + 701, i), born = IMPACT_T + r.range(0, 0.36), life = r.range(0.38, 0.78), age = t - born;
      if (age < 0 || age > life) continue;
      const k = 1 - age / life, a = i % 5 === 0 ? r.range(0, TAU) : r.range(Math.PI * 0.68, Math.PI * 1.36), sp = r.range(64, 162), bAge = Math.max(0, born - IMPACT_T);
      const vx = Math.cos(a) * sp, vy0 = Math.sin(a) * sp - r.range(16, 48);
      let py = FB_HIT_Y - bAge * 20 + vy0 * age + 82.5 * age * age, vyN = vy0 + 165 * age;
      if (py > 5) { py = 5 - (py - 5) * 0.45; vyN = -Math.abs(vyN) * 0.45; }
      b.addCinderSpark(-bAge * 44 + vx * age, py, vx, vyN, k * endFade, r.chance(0.28) ? 2.0 : r.range(1.0, 1.55), 0.58 + 0.42 * Math.sin(t * 36 + i * 2.1));
    }
  }
  b.flushAll();
}

// ============================================================================
// ACTIVE SUB-FX, BUFFS & DEBUFFS (6)
// ============================================================================
function renderFireballLaunch(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 127) | 0) * 31, SLING_T = 0.42, fl = ckFlicker(t, S);
  const endFade = 1 - smooth(0.48, 0.61, t);
  if (endFade <= 0.01) return;
  if (t < 0.40) {
    const cu = seg(t, 0, 0.32), cf = smooth(0, 0.06, t) * (1 - smooth(0.28, 0.40, t));
    if (cf > 0.02) {
      for (let i = 0; i < 6; i++) {
        const a0 = (i / 6) * TAU + t * 9.5, r = lerp(30, 5, ease.inQuad(cu));
        b.addCurlingWisp(Math.cos(a0) * r, Math.sin(a0) * r, -Math.sin(a0) * 34 - Math.cos(a0) * 28, Math.cos(a0) * 34 - Math.sin(a0) * 28, lerp(11, 5.5, cu), lerp(1.6, 2.2, cu), 2.6, cf * fl);
      }
      b.flushWisps();
    }
  }
  if (t >= 0.03 && t <= SLING_T + 0.04) {
    const growK = ease.outCubic(seg(t, 0.04, 0.26)), holdU = seg(t, 0.26, SLING_T);
    const coilX = Math.sin(holdU * Math.PI * 0.85) * 4.5 - ease.inQuad(seg(t, SLING_T - 0.04, SLING_T + 0.03)) * 10.0;
    const hf = 1 - smooth(SLING_T - 0.01, SLING_T + 0.04, t);
    const R0 = lerp(2.5, 11.2, growK) * (1 + 0.10 * Math.sin(holdU * TAU * 2.5) + 0.14 * smooth(0.32, SLING_T, t));
    const rb = Math.ceil(R0 * 1.9 + 6);
    b.drawField(30, Math.max(-44, Math.floor(coilX - rb)), Math.max(-44, -rb), Math.min(44, Math.ceil(coilX + rb)), Math.min(44, rb), t, S, 0.64, [coilX, R0, growK, holdU], [hf, fl, 0, 0]);
    b.glow(coilX, 0, lerp(10, 24, growK), b.ramp.glowWarm, 0.40 * growK * hf * fl);
    b.glow(coilX, 0, lerp(5, 12, growK), b.ramp.glowHot, 0.36 * growK * hf * fl);
  }
  if (t >= SLING_T - 0.02) {
    const sAge = t - SLING_T, kick = Math.exp(-Math.pow((sAge - 0.02) / 0.075, 2)), go = 1 - smooth(0.06, 0.19, sAge);
    if (kick > 0.03) { b.glow(-4, 0, 22, b.ramp.glowHot, 0.48 * kick * fl); b.glow(4, 0, 28, b.ramp.glowWarm, 0.34 * kick * fl); }
    for (let i = 0; i < 6; i++) {
      const r = rng(S + 311, i), life = r.range(0.12, 0.20);
      if (sAge < 0 || sAge > life) continue;
      const k = (1 - sAge / life) * go, a = r.range(-Math.PI * 0.44, Math.PI * 0.44), sp = r.range(54, 112);
      b.addCurlingWisp(Math.cos(a) * sp * sAge, Math.sin(a) * sp * sAge, Math.cos(a) * sp, Math.sin(a) * sp, r.range(7, 13) * (0.45 + 0.55 * k), r.range(1.2, 2.0), r.range(-3, 3), k);
    }
  }
  for (let i = 0; i < 18; i++) {
    const r = rng(S + 193, i);
    if (i < 8) {
      const age = t - r.range(0.04, SLING_T - 0.06), life = r.range(0.18, 0.32);
      if (age < 0 || age > life) continue;
      const a = r.range(0, TAU) + age * 6.5, rad = lerp(r.range(18, 30), 4, ease.inQuad(age / life));
      b.addCinderSpark(Math.cos(a) * rad, Math.sin(a) * rad, -Math.sin(a) * 24, Math.cos(a) * 24, 1 - age / life, 1.3, 0.85);
    } else {
      const age = t - (SLING_T + r.range(-0.01, 0.03)), life = r.range(0.14, 0.22);
      if (age < 0 || age > life) continue;
      const a = r.range(-Math.PI * 0.52, Math.PI * 0.52), sp = r.range(48, 126);
      b.addCinderSpark(Math.cos(a) * sp * age, Math.sin(a) * sp * age, Math.cos(a) * sp, Math.sin(a) * sp, (1 - age / life) * endFade, r.chance(0.3) ? 1.8 : 1.2, 0.9);
    }
  }
  b.flushAll();
}

function renderFireballImpact(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 113) | 0) * 31, fl = ckFlicker(t, S);
  const endFade = 1 - smooth(0.62, 0.88, t);
  if (endFade <= 0.01) return;
  const impIn = ease.outCubic(seg(t, 0, 0.12)), impOut = 1 - smooth(0.32, 0.86, t), fk = impIn * impOut * endFade;
  if (fk > 0.02) { b.drawGroundHeatPool(-14, 4, 46 * impIn, 13 * impIn, 0.44 * fk * fl); b.drawMagmaCracks(makeMagmaCracks(S + 83, 6, 14, 34), t, fk * fl); b.draw2d.flushLines(); }
  const impU = seg(t, 0, 0.86), slamIn = ease.outCubic(seg(t, 0, 0.13)), dissolveK = smooth(0.18, 0.82, t), alive = (1 - dissolveK) * endFade;
  const flashSnap = Math.exp(-Math.pow((t - 0.025) / 0.085, 2));
  if (alive > 0.02) {
    const blastX = -lerp(0, 64, ease.outQuad(impU)), blastY = -34 - lerp(0, 42, Math.pow(impU, 0.85));
    const rx = lerp(16, 48, slamIn) * (1 + 0.36 * dissolveK), ry = lerp(14, 34, slamIn) * (1 - 0.32 * dissolveK);
    b.drawField(19, Math.max(-124, Math.floor(blastX - rx * 1.45 - 8)), Math.max(-114, Math.floor(blastY - ry * 1.55 - 8)), Math.min(72, Math.ceil(blastX + rx * 1.15 + 8)), Math.min(20, Math.ceil(blastY + ry * 1.35 + 8)), t, S, 0.62, [blastX, blastY, rx, ry], [dissolveK, flashSnap, t, -124], [fl, endFade, 145, 62]);
    b.glow(clamp(blastX, -102, 56), clamp(blastY, -94, 14), 32, b.ramp.glowWarm, (0.28 * alive + 0.30 * flashSnap) * fl);
    if (flashSnap > 0.03) b.glow(0, -34, 18, b.ramp.glowHot, 0.46 * flashSnap * fl);
  }
  for (let i = 0; i < 18; i++) {
    const r = rng(S + 389, i), born = r.range(0, 0.32), life = r.range(0.28, 0.54), age = t - born;
    if (age < 0 || age > life) continue;
    const k = 1 - age / life;
    let vx, vy, bx, by;
    if (i < 5) { vx = -r.range(64, 122); vy = -r.range(10, 28); bx = -r.range(0, 16); by = 2; }
    else { const a = r.range(Math.PI * 0.72, Math.PI * 1.28), sp = r.range(72, 138); vx = Math.cos(a) * sp; vy = Math.sin(a) * sp - r.range(16, 42); bx = -born * 68 + r.range(-6, 6); by = -34 - born * 36 + r.range(-10, 10); }
    b.addCurlingWisp(bx + vx * age, by + vy * age - 18 * age * age, vx, vy, r.range(8, 16) * (0.40 + 0.60 * k), r.range(1.2, 2.3), -r.range(2.4, 5.2), k * endFade);
  }
  for (let i = 0; i < 40; i++) {
    const r = rng(S + 701, i), born = r.range(0, 0.34), life = r.range(0.36, 0.74), age = t - born;
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, a = i % 5 === 0 ? r.range(0, TAU) : r.range(Math.PI * 0.68, Math.PI * 1.36), sp = r.range(64, 162);
    const vx = Math.cos(a) * sp, vy0 = Math.sin(a) * sp - r.range(16, 48);
    let py = -34 - born * 20 + vy0 * age + 82.5 * age * age, vyN = vy0 + 165 * age;
    if (py > 5) { py = 5 - (py - 5) * 0.45; vyN = -Math.abs(vyN) * 0.45; }
    b.addCinderSpark(-born * 44 + vx * age, py, vx, vyN, k * endFade, r.chance(0.28) ? 2.0 : r.range(1.0, 1.55), 0.58 + 0.42 * Math.sin(t * 36 + i * 2.1));
  }
  b.flushAll();
}

function drawValorSpiralGpu(b, t, phaseOffset, frontPass, riseK, fadeK) {
  const { H } = b.ramp, maxY = lerp(8, 62, riseK);
  for (let i = 0; i <= 48; i++) {
    const u = i / 48, ang = phaseOffset + u * TAU * 1.25 - t * 6.0, depth = Math.sin(ang);
    if (frontPass ? depth < 0 : depth >= 0) continue;
    const taper = Math.sin(u * Math.PI), radius = lerp(22, 16, u) + Math.sin(u * 5 - t * 6) * 1.8;
    const px = Math.cos(ang) * radius, py = 2 - u * maxY + depth * 4.5;
    const heat = clamp((0.28 + 0.56 * taper) * (frontPass ? 1.0 : 0.70) * fadeK, 0, 1);
    const idx = heat >= 0.78 ? 1 : heat >= 0.58 ? 3 : heat >= 0.36 ? 5 : 7;
    b.px(px, py, H[idx]);
    if (taper > 0.55 && frontPass) b.px(px, py - 1, H[Math.min(8, idx + 2)]);
    if (i % 12 === 0 && taper > 0.5) b.glow(px, py, 6.5, H[3], 0.22 * taper * fadeK);
  }
}

function renderEmberValorBuff(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam, 'valor');
  const S = ((fx?.seed ?? 137) | 0) * 31, fl = ckFlicker(t, S), endFade = 1 - smooth(1.06, 1.42, t);
  if (endFade <= 0.01) return;
  const baseIn = ease.outCubic(seg(t, 0, 0.28)), baseOut = 1 - smooth(0.68, 1.20, t), baseK = baseIn * baseOut * endFade;
  const spiralIn = ease.outQuad(seg(t, 0.06, 0.52)), spiralK = spiralIn * (1 - smooth(0.70, 1.18, t)) * endFade;
  if (baseK > 0.02) {
    b.drawGroundHeatPool(0, 2, lerp(16, 30, baseIn), lerp(6, 10, baseIn), 0.38 * baseK * fl);
    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * TAU + t * 3.4, r = lerp(24, 15, baseIn);
      b.addCurlingWisp(Math.cos(a0) * r, 2 + Math.sin(a0) * r * 0.34, -Math.sin(a0) * 20, Math.cos(a0) * 7 - 12, lerp(5, 10, baseIn) * baseOut, 1.35, (i % 2 === 0 ? 1 : -1) * 2.2, baseK * 0.82);
    }
    b.flushWisps();
  }
  if (spiralK > 0.03) { drawValorSpiralGpu(b, t, 0, false, spiralIn, spiralK); drawValorSpiralGpu(b, t, Math.PI, false, spiralIn, spiralK); b.draw2d.flushLines(); }
  const plumeIn = ease.outCubic(seg(t, 0.36, 0.56)), plumeK = plumeIn * (1 - smooth(0.68, 1.18, t)) * endFade;
  if (plumeK > 0.03) {
    b.drawField(20, -44, -84, 44, -4, t, S, 0.52, [plumeIn, plumeK, smooth(0.66, 1.16, t), fl]);
    const glint = smooth(0.46, 0.52, t) * (1 - smooth(0.56, 0.76, t));
    if (glint > 0.02) { b.glow(0, -48, 22, b.ramp.glowWarm, 0.34 * glint * fl); b.glow(-18, -38, 16, b.ramp.glowWarm, 0.24 * plumeK * fl); b.glow(18, -38, 16, b.ramp.glowWarm, 0.24 * plumeK * fl); }
  }
  if (spiralK > 0.03) { drawValorSpiralGpu(b, t, 0, true, spiralIn, spiralK); drawValorSpiralGpu(b, t, Math.PI, true, spiralIn, spiralK); }
  for (let i = 0; i < 8; i++) {
    const r = rng(S + 211, i), age = t - r.range(0.24, 0.70), life = r.range(0.28, 0.50);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, side = i % 2 === 0 ? 1 : -1, vx = side * r.range(10, 22), vy = -r.range(46, 78);
    b.addCurlingWisp(side * r.range(13, 24) + vx * age, -r.range(16, 48) + vy * age, vx, vy, r.range(6, 10) * (0.45 + 0.55 * k), r.range(1.0, 1.6), side * r.range(2.0, 3.8), k * endFade);
  }
  for (let i = 0; i < 30; i++) {
    const r = rng(S + 433, i), age = t - r.range(0.06, 0.82), life = r.range(0.42, 0.76);
    if (age < 0 || age > life) continue;
    const a = r.range(0, TAU), rad = r.range(10, 28);
    b.addCinderSpark(Math.cos(a + age * 1.9) * rad, r.range(2, -48) - age * r.range(42, 82), -Math.sin(a) * 10, -60, (1 - age / life) * endFade, r.chance(0.24) ? 1.75 : r.range(1.0, 1.4), 0.55 + 0.45 * Math.sin(t * 28 + i * 2.3));
  }
  b.flushAll();
}

function renderBuffValor(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam, 'valor');
  const { H } = b.ramp, D = 1.8, S = ((fx?.seed ?? 191) | 0) * 31, phase = wrap(t, D) / D, fl = ckLoopFlicker(phase, S);
  b.drawGroundHeatPool(0, 2, 22, 7.5, 0.30 * (0.78 + 0.22 * Math.sin(phase * TAU * 2)) * fl);
  for (let arc = 0; arc < 2; arc++) {
    const baseA = phase * TAU + arc * Math.PI;
    for (let i = 0; i < 12; i++) {
      const u = i / 11, a = baseA + u * 1.15, env = Math.sin(u * Math.PI), x = Math.cos(a) * 19.5, y = 2 + Math.sin(a) * 6.2;
      if (env > 0.18) { b.px(x, y, env > 0.72 ? H[2] : H[4]); if (i === 5) b.glow(x, y, 6.5, H[3], 0.24 * fl); }
    }
  }
  for (let w = 0; w < 2; w++) {
    const headA = phase * TAU * 2 + w * Math.PI;
    for (let i = 0; i < 10; i++) {
      const u = i / 9, a = headA - u * 0.85, x = Math.cos(a) * (18.5 + Math.sin(a * 2) * 1.5);
      const y = -16 - (1 - u) * 12 + Math.sin(a) * 4.5 + Math.sin(phase * TAU * 2 + w * 2.1) * 3.0;
      const fade = (1 - u) * (0.75 + 0.25 * Math.sin(a)), idx = fade > 0.72 ? 1 : fade > 0.45 ? 3 : 5;
      b.px(x, y, H[idx]);
      if (i <= 2) { b.px(x, y - 1, H[Math.min(8, idx + 2)]); if (i === 0) b.glow(x, y, 7.5, H[2], 0.30 * fl); }
    }
  }
  loopedParticles(t, D, 14, S + 401, (r, i) => ({ a0: r.range(0, TAU), rad: r.range(10, 22), y0: r.range(-2, 4), vy: r.range(24, 44), life: r.range(0.75, 1.35), swirl: r.range(-1.4, 1.4), big: i % 5 === 0, ph: r.range(0, TAU) }), (q, age) => {
    const env = Math.sin((age / q.life) * Math.PI);
    if (env <= 0.05) return;
    const a = q.a0 + age * q.swirl;
    b.addCinderSpark(Math.cos(a) * q.rad, q.y0 - age * q.vy, Math.cos(a) * 4, -q.vy, env * 0.88, q.big ? 1.8 : 1.15, 0.62 + 0.38 * Math.sin(phase * TAU * 3 + q.ph));
  });
  b.flushAll();
}

function renderScorchBrandHex(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 263) | 0) * 31, IMPACT_T = 0.34, CY = -36, fl = ckFlicker(t, S);
  const endFade = 1 - smooth(1.06, 1.42, t);
  if (endFade <= 0.01) return;
  const floorIn = ease.outCubic(seg(t, 0.08, IMPACT_T + 0.14)), floorK = floorIn * (1 - smooth(0.84, 1.38, t)) * endFade;
  if (floorK > 0.02) { b.drawGroundHeatPool(0, 4, lerp(16, 40, floorIn), lerp(6, 13, floorIn), 0.44 * floorK * fl); b.drawMagmaCracks(makeMagmaCracks(S + 71, 7, 16, 38), Math.max(0, t - 0.10), floorK * fl); b.draw2d.flushLines(); }
  const coilU = seg(t, 0, IMPACT_T), coilFade = smooth(0, 0.07, t) * (1 - smooth(IMPACT_T, IMPACT_T + 0.10, t));
  if (coilFade > 0.02) {
    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * TAU + t * 5.2 + (i % 2) * 0.3, rad = lerp(42, 4, ease.inQuad(coilU));
      b.addCurlingWisp(Math.cos(a0) * rad, CY + Math.sin(a0) * rad * 0.82, -Math.sin(a0) * 28 - Math.cos(a0) * 36, Math.cos(a0) * 22 - Math.sin(a0) * 30, lerp(13, 8, coilU), lerp(1.6, 2.5, coilU), (i % 2 === 0 ? 1 : -1) * 3.0, coilFade * fl);
    }
    b.flushWisps();
  }
  if (t >= IMPACT_T - 0.04) {
    const surgeIn = ease.outCubic(seg(t, IMPACT_T - 0.04, IMPACT_T + 0.16)), dissolveK = smooth(IMPACT_T + 0.30, 1.18, t), alive = (1 - dissolveK) * endFade;
    if (alive > 0.02) {
      const flashSnap = Math.exp(-Math.pow((t - (IMPACT_T + 0.03)) / 0.09, 2));
      b.drawField(21, -46, -96, 46, 12, t, S, 0.62, [lerp(18, 66, surgeIn) * (1 - dissolveK * 0.45), lerp(12, 26, surgeIn) * (1 - dissolveK * 0.35), dissolveK, flashSnap], [fl, endFade, 0, 0]);
      b.glow(0, CY, 30, b.ramp.glowWarm, (0.30 * alive + 0.28 * flashSnap) * fl);
      if (flashSnap > 0.04) b.glow(0, CY, 16, b.ramp.glowHot, 0.44 * flashSnap * fl);
    }
    for (let i = 0; i < 12; i++) {
      const r = rng(S + 317, i), age = t - (IMPACT_T + r.range(0, 0.34)), life = r.range(0.28, 0.54);
      if (age < 0 || age > life) continue;
      const k = 1 - age / life, a = r.range(-Math.PI * 0.88, -Math.PI * 0.12), sp = r.range(36, 72);
      const vx = Math.cos(a) * sp, vy = Math.sin(a) * sp - 16;
      b.addCurlingWisp(r.range(-12, 12) + vx * age, CY + r.range(-8, 18) + vy * age - 16 * age * age, vx, vy, r.range(7, 13) * (0.45 + 0.55 * k), r.range(1.2, 2.1), r.range(-4.2, 4.2), k * endFade);
    }
    for (let i = 0; i < 30; i++) {
      const r = rng(S + 619, i), age = t - (IMPACT_T + r.range(-0.01, 0.34)), life = r.range(0.38, 0.78);
      if (age < 0 || age > life) continue;
      const a = r.range(0, TAU), sp = r.range(46, 114), vx = Math.cos(a) * sp, vy = Math.sin(a) * sp - r.range(18, 46);
      b.addCinderSpark(vx * age, CY + vy * age + 54 * age * age, vx, vy + 108 * age, (1 - age / life) * endFade, r.chance(0.26) ? 1.9 : r.range(1.0, 1.5), 0.55 + 0.45 * Math.sin(t * 32 + i * 2.1));
    }
  }
  b.flushAll();
}

function renderDebuffBurn(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const { H } = b.ramp, D = 1.6, S = ((fx?.seed ?? 311) | 0) * 31, phase = wrap(t, D) / D, fl = ckLoopFlicker(phase, S);
  b.drawGroundHeatPool(0, 2, 22, 7.0, 0.30 * (0.78 + 0.22 * Math.sin(phase * TAU * 2)) * fl);
  loopedParticles(t, D, 5, S + 227, (r, i) => ({ x0: (i % 2 === 0 ? -1 : 1) * r.range(10, 22) + r.range(-3, 3), y0: r.range(-38, -2), vy: r.range(14, 26), len: r.range(8, 14), sway: r.range(2.4, 4.6) * (i % 2 === 0 ? 1 : -1), life: r.range(0.55, 0.95), ph: r.range(0, TAU) }), (q, age) => {
    const env = Math.sin((age / q.life) * Math.PI);
    if (env <= 0.08) return;
    const len = q.len * (0.55 + 0.45 * env), steps = Math.max(8, Math.ceil(len * 1.4)), fade = env * fl * 0.92;
    const xBase = q.x0 + Math.sin(phase * TAU * 2 + q.ph) * 2.0, yBase = q.y0 - age * q.vy;
    for (let i = 0; i <= steps; i++) {
      const u = i / steps, px = xBase + Math.sin(phase * TAU * 2 + q.ph + u * 3.8) * q.sway * u, py = yBase - u * len;
      const taper = (1 - u * 0.85) * Math.sin(clamp(u * 1.15, 0.08, 1) * Math.PI);
      const heat = clamp((0.35 + 0.62 * (1 - u)) * fade, 0, 1);
      const idx = heat >= 0.82 ? 1 : heat >= 0.62 ? 3 : heat >= 0.42 ? 5 : 7;
      b.px(px, py, H[idx]);
      if (taper > 0.42) { b.px(px + 1, py, H[Math.min(8, idx + 2)]); b.px(px - 1, py, H[Math.min(8, idx + 2)]); }
      if (i === 2) b.glow(px, py, 6.5, H[3], 0.24 * fade);
    }
  });
  loopedParticles(t, D, 18, S + 509, (r, i) => ({ x0: r.range(-22, 22), y0: r.range(-44, 4), vx: r.range(-7, 7), vy: r.range(22, 46), life: r.range(0.60, 1.20), wob: r.range(2.0, 4.5), big: i % 5 === 0, ph: r.range(0, TAU) }), (q, age) => {
    const env = Math.sin((age / q.life) * Math.PI);
    if (env <= 0.05) return;
    b.addCinderSpark(q.x0 + q.vx * age + Math.sin(phase * TAU * 2 + q.ph) * q.wob, q.y0 - age * q.vy, q.vx, -q.vy, env * 0.92, q.big ? 1.8 : 1.15, 0.58 + 0.42 * Math.sin(phase * TAU * 3 + q.ph));
  });
  b.flushAll();
}

// ============================================================================
// FIRE ON-HIT BURSTS (10)
// ============================================================================
function renderEmberBurst(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const { H } = b.ramp, S = ((fx?.seed ?? 53) | 0) * 37, RMAX = 36, fl = ckFlicker(t, S);
  const endFade = 1 - smooth(0.64, 0.84, t);
  if (endFade <= 0.01) return;
  const slamK = Math.exp(-Math.pow((t - 0.03) / 0.055, 2)), bloomK = Math.exp(-t * 3.8) * endFade;
  b.drawFireBloom(0, 0, lerp(28, 44, seg(t, 0, 0.25)), lerp(42, 58, seg(t, 0, 0.28)), (0.95 * bloomK + 0.65 * slamK) * fl);
  if (t < 0.68) {
    const u = seg(t, 0, 0.50), dieU = seg(t, 0.16, 0.66), outerR = lerp(12, RMAX * 1.28, ease.outExpo(u));
    const innerHole = dieU > 0 ? lerp(0, RMAX * 1.12, ease.outQuad(dieU)) : 0, pad = Math.min(64, Math.ceil(outerR + 14));
    b.drawField(6, -pad, -pad, pad, pad, t, S, 0.68, [outerR, innerHole, dieU, 1 - ease.inQuad(seg(t, 0.22, 0.66))], [1 - smooth(0.05, 0.20, t), fl, endFade, 0]);
  }
  for (let i = 0; i < 14; i++) {
    const r = rng(S + 271, i), age = t - r.range(0.01, 0.10), life = r.range(0.28, 0.54);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, ang = (i / 14) * TAU + r.range(-0.22, 0.22), sp = r.range(72, 138), drag = (1 - Math.exp(-age * 3.8)) / 3.8, dec = Math.exp(-age * 3.8);
    b.addCurlingWisp(Math.cos(ang) * (5 + sp * drag), Math.sin(ang) * (5 + sp * drag) - age * age * 36, Math.cos(ang) * sp * dec, Math.sin(ang) * sp * dec - age * 72, r.range(7, 15) * (0.45 + 0.55 * k), r.range(1.6, 3.0), r.sign() * r.range(2.2, 5.2), k * endFade);
  }
  for (let i = 0; i < 34; i++) {
    const r = rng(S + 641, i), age = t - r.range(0, 0.08), life = r.range(0.26, 0.68);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, ang = r.range(0, TAU), sp = r.range(95, 225), drag = (1 - Math.exp(-age * 4.2)) / 4.2, dec = Math.exp(-age * 4.2);
    b.addCinderSpark(Math.cos(ang) * (4 + sp * drag), Math.sin(ang) * (4 + sp * drag) + age * age * 45, Math.cos(ang) * sp * dec, Math.sin(ang) * sp * dec + age * 90, k * endFade, r.chance(0.26) ? 2.1 : r.range(1.0, 1.6), 0.65 + 0.35 * Math.sin(t * 38 + i * 2.9));
  }
  if (slamK > 0.08) {
    const arm = Math.round(34 * slamK);
    b.line(-arm, 0, arm, 0, H[4]); b.line(-arm * 0.65, 0, arm * 0.65, 0, H[2]); b.line(-arm * 0.35, 0, arm * 0.35, 0, H[0]);
    b.line(0, -arm * 0.58, 0, arm * 0.58, H[2]); b.line(0, -arm * 0.32, 0, arm * 0.32, H[0]);
    b.glow(0, 0, 26 * slamK + 8, H[1], 0.72 * slamK);
  }
  b.flushAll();
}

function renderHitScorchFlare(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const { H } = b.ramp, S = ((fx?.seed ?? 307) | 0) * 19, fl = ckFlicker(t, S);
  const endFade = 1 - smooth(0.54, 0.71, t);
  if (endFade <= 0.01) return;
  const slamK = Math.exp(-Math.pow((t - 0.025) / 0.048, 2)), fa = Math.max(0, 1 - smooth(0.14, 0.48, t));
  if (fa > 0.02 || slamK > 0.02) b.drawFireBloom(0, 0, lerp(22, 34, seg(t, 0, 0.18)), lerp(34, 46, seg(t, 0, 0.22)), (0.86 * fa * fa + 0.72 * slamK) * fl * endFade);
  if (t < 0.58) {
    const u = seg(t, 0, 0.54), dieK = smooth(0.24, 0.96, u), reach = lerp(18, 44, ease.outExpo(seg(u, 0, 0.44))), coreR = lerp(16, 26, ease.outCubic(seg(u, 0, 0.45))) * (1 - dieK * 0.55);
    const pad = Math.min(62, Math.ceil(reach + 14));
    b.drawField(22, -pad, -pad, pad, pad, t, S, 0.74, [reach, coreR, dieK, slamK], [fl, endFade, 0, 0]);
  }
  if (slamK > 0.06) {
    const ct = Math.cos(-0.34), stA = Math.sin(-0.34), a1 = 46 * slamK, a2 = 28 * slamK;
    b.line(-a1 * ct, -a1 * stA, a1 * ct, a1 * stA, H[4]); b.line(-a1 * 0.6 * ct, -a1 * 0.6 * stA, a1 * 0.6 * ct, a1 * 0.6 * stA, H[0]);
    b.line(a2 * stA, -a2 * ct, -a2 * stA, a2 * ct, H[4]); b.line(a2 * 0.6 * stA, -a2 * 0.6 * ct, -a2 * 0.6 * stA, a2 * 0.6 * ct, H[0]);
    b.glow(0, 0, 24 * slamK + 6, H[0], 0.80 * slamK);
  }
  for (let i = 0; i < 8; i++) {
    const r = rng(S + 199, i), age = t - r.range(0.01, 0.09), life = r.range(0.24, 0.46);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, ang = -Math.PI * 0.5 + r.range(-1.45, 1.45), sp = r.range(64, 128), drag = (1 - Math.exp(-age * 4.2)) / 4.2, dec = Math.exp(-age * 4.2);
    b.addCurlingWisp(Math.cos(ang) * (4 + sp * drag), Math.sin(ang) * (4 + sp * drag) - age * age * 48, Math.cos(ang) * sp * dec, Math.sin(ang) * sp * dec - age * 96, r.range(7, 13) * (0.45 + 0.55 * k), r.range(1.4, 2.5), r.sign() * r.range(1.8, 4.2), k * endFade);
  }
  for (let i = 0; i < 24; i++) {
    const r = rng(S + 463, i), age = t - r.range(0, 0.06), life = r.range(0.22, 0.56);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, ang = r.range(0, TAU), sp = r.range(105, 235), drag = (1 - Math.exp(-age * 4.5)) / 4.5, dec = Math.exp(-age * 4.5);
    b.addCinderSpark(Math.cos(ang) * (3 + sp * drag), Math.sin(ang) * (3 + sp * drag) + age * age * 38, Math.cos(ang) * sp * dec, Math.sin(ang) * sp * dec + age * 76, k * endFade, r.chance(0.25) ? 2.0 : r.range(1.0, 1.5), 0.65 + 0.35 * Math.sin(t * 42 + i * 2.9));
  }
  b.flushAll();
}

function renderHitEmberShatter(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 317) | 0) * 23, fl = ckFlicker(t, S), endFade = 1 - smooth(0.62, 0.79, t);
  if (endFade <= 0.01) return;
  const u = seg(t, 0, 0.62), dieK = smooth(0.26, 0.96, u), slamK = Math.exp(-Math.pow((t - 0.03) / 0.05, 2)), sa = Math.max(0, 1 - dieK * 1.15);
  if (sa > 0.02 || slamK > 0.02) b.drawFireBloom(0, 0, lerp(22, 38, seg(t, 0, 0.24)), lerp(34, 48, seg(t, 0, 0.28)), (0.76 * sa * sa + 0.65 * slamK) * fl * endFade);
  if (t < 0.64) {
    const shellR = lerp(12, 48, ease.outExpo(seg(u, 0, 0.56))), baseThick = lerp(6.8, 3.0, ease.outQuad(u)) * (1 - dieK * 0.40);
    const pad = Math.min(62, Math.ceil(shellR + baseThick + 12));
    b.drawField(23, -pad, -pad, pad, pad, t, S, 0.74, [shellR, baseThick, u * 0.28, ease.outQuad(seg(u, 0.02, 0.52))], [dieK, fl, endFade, 0]);
  }
  const fAng = [0.18, 1.42, 2.55, 3.88, 5.06];
  for (let i = 0; i < 10; i++) {
    const r = rng(S + 257, i), age = t - r.range(0.03, 0.12), life = r.range(0.26, 0.50);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, ba = fAng[i % 5] + r.range(-0.32, 0.32), sp = r.range(86, 152), drag = (1 - Math.exp(-age * 3.8)) / 3.8, dec = Math.exp(-age * 3.8);
    b.addCurlingWisp(Math.cos(ba) * (10 + sp * drag), Math.sin(ba) * (10 + sp * drag) - age * age * 30, Math.cos(ba) * sp * dec, Math.sin(ba) * sp * dec - age * 60, r.range(7, 13) * (0.45 + 0.55 * k), r.range(1.3, 2.4), r.sign() * r.range(2.0, 4.4), k * endFade);
  }
  for (let i = 0; i < 36; i++) {
    const r = rng(S + 647, i), age = t - r.range(0, 0.08), life = r.range(0.26, 0.62);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, ang = r.range(0, TAU), sp = r.range(88, 218), drag = (1 - Math.exp(-age * 4.0)) / 4.0, dec = Math.exp(-age * 4.0);
    b.addCinderSpark(Math.cos(ang) * (5 + sp * drag), Math.sin(ang) * (5 + sp * drag) + age * age * 46, Math.cos(ang) * sp * dec, Math.sin(ang) * sp * dec + age * 92, k * endFade, r.chance(0.28) ? 2.0 : r.range(1.0, 1.6), 0.6 + 0.4 * Math.sin(t * 40 + i * 3.3));
  }
  b.flushAll();
}

function renderHitCrimsonWhip(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 331) | 0) * 29, fl = ckFlicker(t, S), endFade = 1 - smooth(0.58, 0.75, t);
  if (endFade <= 0.01) return;
  const slamK = Math.exp(-Math.pow((t - 0.05) / 0.05, 2)), wa = Math.max(0, 1 - smooth(0.16, 0.50, t));
  if (wa > 0.02 || slamK > 0.02) b.drawFireBloom(0, 0, 26, 42, (0.76 * wa * wa + 0.65 * slamK) * fl * endFade);
  const ang = -0.58, ca = Math.cos(ang), sa = Math.sin(ang);
  if (t < 0.70) {
    const minU = lerp(-58, 58 * 0.72, ease.inQuad(seg(t, 0.14, 0.66))), maxU = lerp(-58 * 0.65, 58, ease.outExpo(seg(t, 0, 0.22)));
    const dieK = smooth(0.26, 0.72, t), kr = lerp(9, 20, ease.outExpo(seg(t, 0, 0.22))), kf = (1 - smooth(0.16, 0.50, t)) * smooth(0, 0.04, t);
    b.drawField(24, -66, -62, 66, 62, t, S, 0.72, [minU, maxU, dieK, kr], [kf, fl, endFade, 0]);
  }
  for (let i = 0; i < 8; i++) {
    const r = rng(S + 271, i), age = t - r.range(0.04, 0.18), life = r.range(0.24, 0.48);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, u0 = r.range(-18, 42), dirA = ang + r.range(-0.55, 0.55), sp = r.range(72, 145), drag = (1 - Math.exp(-age * 4.0)) / 4.0, dec = Math.exp(-age * 4.0);
    b.addCurlingWisp(u0 * ca + Math.cos(dirA) * sp * drag, u0 * sa + Math.sin(dirA) * sp * drag - age * age * 40, Math.cos(dirA) * sp * dec, Math.sin(dirA) * sp * dec - age * 80, r.range(7, 14) * (0.45 + 0.55 * k), r.range(1.4, 2.6), r.sign() * r.range(2.0, 4.6), k * endFade);
  }
  for (let i = 0; i < 28; i++) {
    const r = rng(S + 683, i), age = t - r.range(0.01, 0.14), life = r.range(0.24, 0.58);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, u0 = r.range(-24, 34), dirA = ang + r.range(-0.68, 0.68), sp = r.range(95, 225), drag = (1 - Math.exp(-age * 4.2)) / 4.2, dec = Math.exp(-age * 4.2);
    b.addCinderSpark(u0 * ca + r.range(-4, 4) + Math.cos(dirA) * sp * drag, u0 * sa + r.range(-4, 4) + Math.sin(dirA) * sp * drag + age * age * 42, Math.cos(dirA) * sp * dec, Math.sin(dirA) * sp * dec + age * 84, k * endFade, r.chance(0.24) ? 2.0 : r.range(1.0, 1.5), 0.6 + 0.4 * Math.sin(t * 40 + i * 2.5));
  }
  b.flushAll();
}

function renderHitMagmaPop(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 347) | 0) * 31, fl = ckFlicker(t, S), endFade = 1 - smooth(0.64, 0.81, t);
  if (endFade <= 0.01) return;
  const slamK = Math.exp(-Math.pow((t - 0.025) / 0.05, 2)), pa = Math.max(0, 1 - smooth(0.14, 0.44, t));
  if (pa > 0.02 || slamK > 0.02) b.drawFireBloom(0, 0, lerp(22, 32, seg(t, 0, 0.22)), lerp(34, 46, seg(t, 0, 0.26)), (0.82 * pa * pa + 0.65 * slamK) * fl * endFade);
  if (t < 0.48) {
    const u = seg(t, 0, 0.46), dieK = smooth(0.32, 0.98, u), popR = lerp(10, 27, ease.outExpo(seg(u, 0, 0.48))) * (1 - dieK * 0.35), pad = Math.min(48, Math.ceil(popR + 12));
    b.drawField(25, -pad, -pad, pad, pad, t, S, 0.70, [popR, dieK, slamK, fl], [endFade, 0, 0, 0]);
  }
  for (let i = 0; i < 13; i++) {
    const r = rng(S + 281, i), age = t - r.range(0, 0.06), life = r.range(0.36, 0.72);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, ang = -Math.PI * 0.5 + r.range(-2.35, 2.35), sp = r.range(72, 162);
    const vx0 = Math.cos(ang) * sp, vy0 = Math.sin(ang) * sp - r.range(24, 62);
    const px = vx0 * age, py = vy0 * age + 160 * age * age;
    if (px < -62 || px > 62 || py < -66 || py > 58) continue;
    b.addMagmaGlobule(px, py, vx0, vy0 + 320 * age, r.range(1.8, 3.5) * (0.42 + 0.58 * k), clamp(k * 1.15, 0, 1.05) * endFade);
  }
  for (let i = 0; i < 24; i++) {
    const r = rng(S + 691, i), age = t - r.range(0.01, 0.10), life = r.range(0.28, 0.66);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, ang = r.range(0, TAU), sp = r.range(85, 195), vx0 = Math.cos(ang) * sp, vy0 = Math.sin(ang) * sp - 36;
    b.addCinderSpark(vx0 * age, vy0 * age + 120 * age * age, vx0, vy0 + 240 * age, k * endFade, r.range(1.0, 1.7), 0.65 + 0.35 * Math.sin(t * 36 + i * 2.9));
  }
  b.flushAll();
}

function renderHitSolarSnap(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const { H } = b.ramp, S = ((fx?.seed ?? 359) | 0) * 37, SNAP_T = 0.08, fl = ckFlicker(t, S);
  const endFade = 1 - smooth(0.56, 0.73, t);
  if (endFade <= 0.01) return;
  if (t < SNAP_T + 0.04) {
    const pu = seg(t, 0, SNAP_T), pFade = 1 - smooth(SNAP_T - 0.01, SNAP_T + 0.04, t);
    b.drawField(26, -22, -22, 22, 22, t, S, 0.72, [lerp(18, 5, ease.inCubic(pu)), pFade, 0, 0]);
    b.glow(0, 0, lerp(28, 16, pu), H[1], 0.75 * pFade);
  }
  if (t >= SNAP_T - 0.01 && t < 0.66) {
    const su = seg(t, SNAP_T, 0.64), dieK = smooth(0.26, 0.98, su), snapFlash = Math.exp(-Math.pow((t - (SNAP_T + 0.02)) / 0.048, 2));
    const maxReach = lerp(14, 54, ease.outExpo(seg(su, 0, 0.42))), innerHole = lerp(0, 26, ease.outQuad(seg(su, 0.14, 0.92)));
    const hubR = lerp(14, 22, ease.outQuad(seg(su, 0, 0.35))) * (1 - dieK * 0.65), pad = Math.min(64, Math.ceil(maxReach + 8));
    b.drawField(27, -pad, -pad, pad, pad, t, S, 0.74, [maxReach, innerHole, hubR, dieK], [snapFlash, fl, endFade, 0]);
    const sa = Math.max(0, 1 - dieK * 1.20);
    if (sa > 0.02 || snapFlash > 0.02) b.drawFireBloom(0, 0, 26, 44, (0.82 * sa * sa + 0.72 * snapFlash) * fl * endFade);
    const spA = [0.14, 0.92, 1.84, 2.66, 3.42, 4.46, 5.38], spL = [1.05, 0.72, 0.96, 0.68, 1.08, 0.80, 0.94];
    for (let i = 0; i < 7; i++) {
      const r = rng(S + 311, i), age = t - (SNAP_T + r.range(0.02, 0.08)), life = r.range(0.24, 0.46);
      if (age < 0 || age > life) continue;
      const k = 1 - age / life, sp = r.range(92, 165) * spL[i], drag = (1 - Math.exp(-age * 4.2)) / 4.2, dec = Math.exp(-age * 4.2);
      b.addCurlingWisp(Math.cos(spA[i]) * (12 + sp * drag), Math.sin(spA[i]) * (12 + sp * drag) - age * age * 26, Math.cos(spA[i]) * sp * dec, Math.sin(spA[i]) * sp * dec - age * 52, r.range(6, 12) * (0.45 + 0.55 * k), r.range(1.4, 2.4), r.sign() * r.range(1.8, 4.0), k * endFade);
    }
  }
  for (let i = 0; i < 32; i++) {
    const r = rng(S + 709, i), age = t - (SNAP_T + r.range(0, 0.06)), life = r.range(0.22, 0.56);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, ang = r.range(0, TAU), sp = r.range(108, 240), drag = (1 - Math.exp(-age * 4.5)) / 4.5, dec = Math.exp(-age * 4.5);
    b.addCinderSpark(Math.cos(ang) * (4 + sp * drag), Math.sin(ang) * (4 + sp * drag) + age * age * 36, Math.cos(ang) * sp * dec, Math.sin(ang) * sp * dec + age * 72, k * endFade, r.chance(0.28) ? 2.0 : r.range(1.0, 1.5), 0.55 + 0.45 * Math.sin(t * 48 + i * 3.7));
  }
  b.flushAll();
}

function renderHitEmberGlint(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 577) | 0) * 31, fl = ckFlicker(t, S), fade = 1 - smooth(0.32, 0.50, t);
  if (fade <= 0.01) return;
  const flash = Math.exp(-Math.pow((t - 0.04) / 0.08, 2));
  if (flash > 0.02) { b.glow(0, 0, 18, b.ramp.glowWarm, 0.36 * flash * fl); b.glow(0, 0, 9, b.ramp.glowHot, 0.30 * flash * fl); }
  for (let i = 0; i < 16; i++) {
    const r = rng(S + 199, i), a = (i / 16) * TAU + r.range(-0.22, 0.22), sp = r.range(36, 78), life = r.range(0.28, 0.48);
    if (t > life) continue;
    const u = t / life, dist = sp * ease.outCubic(u) * 0.42;
    b.addCinderSpark(Math.cos(a) * dist, Math.sin(a) * dist - u * 10, Math.cos(a) * sp * (1 - u), Math.sin(a) * sp * (1 - u) - 18, (1 - u) * fade, r.chance(0.25) ? 1.8 : r.range(1.0, 1.4), 0.62 + 0.38 * Math.sin(t * 36 + i * 2.5));
  }
  b.flushAll();
}

function renderHitWaveFlare1(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 401) | 0) * 31, fl = ckFlicker(t, S), fade = 1 - smooth(0.30, 0.54, t);
  if (fade <= 0.01) return;
  const expK = ease.outCubic(seg(t, 0, 0.14)), dissK = smooth(0.16, 0.50, t), flash = Math.exp(-Math.pow((t - 0.03) / 0.065, 2));
  b.drawField(28, -44, -44, 44, 44, t, S, 0.56, [lerp(10, 30, expK), lerp(6, 15, expK), Math.cos(-0.56), Math.sin(-0.56)], [0, dissK, flash, fl], [fade, 0, 0, 0]);
  if (flash > 0.04) b.glow(0, 0, 18, b.ramp.glowWarm, 0.36 * flash * fl);
  for (let i = 0; i < 6; i++) {
    const r = rng(S + 131, i), life = r.range(0.24, 0.46);
    if (t > life) continue;
    const k = (1 - t / life) * fade, a = (i % 2 === 0 ? -0.56 : Math.PI - 0.56) + r.range(-0.48, 0.48), sp = r.range(52, 98), vx = Math.cos(a) * sp, vy = Math.sin(a) * sp - 14;
    b.addCurlingWisp(vx * t, vy * t, vx, vy, r.range(6, 11) * (0.45 + 0.55 * k), r.range(1.1, 1.8), r.range(-3.5, 3.5), k);
  }
  for (let i = 0; i < 18; i++) {
    const r = rng(S + 257, i), life = r.range(0.26, 0.52);
    if (t > life) continue;
    const a = r.range(0, TAU), sp = r.range(54, 128), vx = Math.cos(a) * sp, vy = Math.sin(a) * sp - 18;
    b.addCinderSpark(vx * t, vy * t + 65 * t * t, vx, vy + 130 * t, (1 - t / life) * fade, r.chance(0.28) ? 1.8 : 1.2, 0.85);
  }
  b.flushAll();
}

function renderHitWaveFlare2(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 443) | 0) * 31, fl = ckFlicker(t, S), fade = 1 - smooth(0.30, 0.54, t);
  if (fade <= 0.01) return;
  const expK = ease.outCubic(seg(t, 0, 0.14)), dissK = smooth(0.16, 0.50, t), flash = Math.exp(-Math.pow((t - 0.03) / 0.065, 2));
  b.drawField(29, -42, -52, 42, 34, t, S, 0.56, [lerp(9, 22, expK), lerp(12, 32, expK), -t * 28, dissK], [flash, fl, fade, 0]);
  if (flash > 0.04) b.glow(0, -4, 18, b.ramp.glowWarm, 0.36 * flash * fl);
  for (let i = 0; i < 6; i++) {
    const r = rng(S + 173, i), life = r.range(0.24, 0.46);
    if (t > life) continue;
    const k = (1 - t / life) * fade, a = r.range(-Math.PI * 0.88, -Math.PI * 0.12), sp = r.range(48, 94), vx = Math.cos(a) * sp, vy = Math.sin(a) * sp - 16;
    b.addCurlingWisp(vx * t, vy * t, vx, vy, r.range(6, 11) * (0.45 + 0.55 * k), r.range(1.1, 1.8), r.range(-3.8, 3.8), k);
  }
  for (let i = 0; i < 18; i++) {
    const r = rng(S + 311, i), life = r.range(0.26, 0.52);
    if (t > life) continue;
    const a = r.range(-Math.PI * 0.95, -Math.PI * 0.05), sp = r.range(52, 124), vx = Math.cos(a) * sp, vy = Math.sin(a) * sp - 16;
    b.addCinderSpark(vx * t, vy * t + 72 * t * t, vx, vy + 144 * t, (1 - t / life) * fade, r.chance(0.28) ? 1.8 : 1.2, 0.85);
  }
  b.flushAll();
}

function renderHitWaveFlare3(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 487) | 0) * 31, fl = ckFlicker(t, S), fade = 1 - smooth(0.30, 0.54, t);
  if (fade <= 0.01) return;
  const expK = ease.outCubic(seg(t, 0, 0.14)), dissK = smooth(0.16, 0.50, t), flash = Math.exp(-Math.pow((t - 0.03) / 0.065, 2)), driftX = -t * 28;
  b.drawField(28, -46, -42, 42, 42, t, S, 0.56, [lerp(11, 30, expK), lerp(6, 14, expK), Math.cos(0.42), Math.sin(0.42)], [driftX, dissK, flash, fl], [fade, 1, 0, 0]);
  if (flash > 0.04) b.glow(driftX * 0.4, 0, 18, b.ramp.glowWarm, 0.36 * flash * fl);
  for (let i = 0; i < 6; i++) {
    const r = rng(S + 197, i), life = r.range(0.24, 0.46);
    if (t > life) continue;
    const k = (1 - t / life) * fade, a = r.range(Math.PI * 0.65, Math.PI * 1.45), sp = r.range(56, 104), vx = Math.cos(a) * sp, vy = Math.sin(a) * sp - 10;
    b.addCurlingWisp(vx * t, vy * t, vx, vy, r.range(6, 11) * (0.45 + 0.55 * k), r.range(1.1, 1.8), -r.range(2.0, 4.2), k);
  }
  for (let i = 0; i < 18; i++) {
    const r = rng(S + 349, i), life = r.range(0.26, 0.52);
    if (t > life) continue;
    const a = r.range(0, TAU), sp = r.range(54, 126), vx = Math.cos(a) * sp - 16, vy = Math.sin(a) * sp - 14;
    b.addCinderSpark(vx * t, vy * t + 65 * t * t, vx, vy + 130 * t, (1 - t / life) * fade, r.chance(0.28) ? 1.8 : 1.2, 0.85);
  }
  b.flushAll();
}

// ============================================================================
// AMBIENT & AFTER-EFFECTS (5)
// ============================================================================
function renderCinderDust(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const { H } = b.ramp, D = 4.0, phase = wrap(t, D) / D, S = ((fx?.seed ?? 61) | 0) * 31, WIND = 14, fl = ckLoopFlicker(phase, S);
  b.glow(0, 18, 48, b.ramp.glowDeep, 0.16 * fl);
  loopedParticles(t, D, 28, S + 101, (r) => ({ x0: r.range(-104, 104), y0: r.range(-48, 56), vx: WIND * r.range(0.4, 0.8) + r.range(-4, 4), vy: -r.range(7, 15), ampX: r.range(3, 8), freq: r.range(1.2, 2.6), ph: r.range(0, TAU), life: r.range(2.2, 3.6) }), (q, age) => {
    const u = age / q.life, env = smooth(0, 0.18, u) * (1 - smooth(0.72, 1, u));
    if (env <= 0.02) return;
    const px = q.x0 + q.vx * age + Math.sin(age * q.freq + q.ph) * q.ampX, py = q.y0 + q.vy * age;
    if (px < -108 || px > 108 || py < -64 || py > 64) return;
    const pulse = 0.55 + 0.45 * Math.sin(age * 4.5 + q.ph);
    b.px(px, py, pulse > 0.72 ? H[4] : H[6]); b.glow(px, py, 5.5, H[5], 0.28 * env * pulse);
  });
  loopedParticles(t, D, 36, S + 211, (r) => ({ x0: r.range(-104, 104), y0: r.range(-44, 58), vx: WIND * r.range(0.7, 1.25) + r.range(-7, 7), vy: -r.range(12, 24), ampX: r.range(4, 11), ampY: r.range(1.5, 4), freq: r.range(1.6, 3.4), ph: r.range(0, TAU), hb: r.range(0.35, 0.92), size: r.range(1.0, 1.55), life: r.range(1.8, 3.2) }), (q, age) => {
    const u = age / q.life, env = smooth(0, 0.15, u) * (1 - smooth(0.68, 1, u));
    if (env <= 0.02) return;
    const px = q.x0 + q.vx * age + Math.sin(age * q.freq + q.ph) * q.ampX, py = q.y0 + q.vy * age + Math.cos(age * q.freq * 0.7 + q.ph) * q.ampY;
    if (px < -108 || px > 108 || py < -64 || py > 64) return;
    const br = 0.55 + 0.45 * Math.sin(age * 6.2 + q.ph);
    b.addCinderSpark(px, py, q.vx * 0.6, q.vy * 0.6, clamp(q.hb * env * (0.75 + 0.35 * br), 0, 1), q.size, br);
  });
  loopedParticles(t, D, 14, S + 353, (r) => ({ x0: r.range(-98, 98), y0: r.range(-36, 54), vx: WIND * r.range(1.1, 1.65) + r.range(-9, 9), vy: -r.range(18, 34), ampX: r.range(6, 15), freq: r.range(2.0, 3.8), ph: r.range(0, TAU), size: r.chance(0.45) ? 2.1 : 1.5, life: r.range(1.6, 2.8) }), (q, age) => {
    const u = age / q.life, env = smooth(0, 0.14, u) * (1 - smooth(0.66, 1, u));
    if (env <= 0.02) return;
    const px = q.x0 + q.vx * age + Math.sin(age * q.freq + q.ph) * q.ampX, py = q.y0 + q.vy * age;
    if (px < -104 || px > 104 || py < -60 || py > 60) return;
    const flare = 0.62 + 0.38 * Math.sin(age * 9.5 + q.ph);
    b.addCinderSpark(px, py, q.vx, q.vy, clamp((0.68 + 0.32 * flare) * env, 0, 1), q.size, flare);
    b.glow(px, py, 10.5, b.ramp.glowWarm, 0.32 * env * flare);
  });
  b.flushAll();
}

function renderEmberUpdraft(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const D = 3.0, phase = wrap(t, D) / D, S = ((fx?.seed ?? 67) | 0) * 37, SPREAD = 34, HMAX = 126, fl = ckLoopFlicker(phase, S);
  b.drawGroundHeatPool(0, 2, SPREAD * 1.35, SPREAD * 0.44, 0.48 * fl);
  b.glow(0, -14, 34, b.ramp.glowWarm, 0.24 * fl);
  loopedParticles(t, D, 12, S + 149, (r) => ({ ang0: r.range(0, TAU), r0: r.range(3, SPREAD * 0.65), spin: r.sign() * r.range(1.6, 3.2), vy: -r.range(34, 58), len: r.range(4.5, 8.5), w: r.range(1.0, 1.7), curl: r.sign() * r.range(1.6, 3.8), life: r.range(0.55, 1.05) }), (q, age) => {
    const u = age / q.life, env = smooth(0, 0.16, u) * (1 - smooth(0.55, 1, u));
    if (env <= 0.03) return;
    const ang = q.ang0 + age * q.spin, rad = q.r0 * (1 + u * 0.45);
    b.addCurlingWisp(Math.cos(ang) * rad, Math.sin(ang) * rad * 0.34 + q.vy * age, -Math.sin(ang) * rad * q.spin, q.vy, q.len * (0.5 + 0.5 * env), q.w, q.curl, env);
  });
  loopedParticles(t, D, 48, S + 281, (r) => ({ ang0: r.range(0, TAU), r0: r.range(4, SPREAD * 0.82), r1: r.range(SPREAD * 0.7, SPREAD * 1.65), spin: r.sign() * r.range(1.4, 3.6), rise: r.range(HMAX * 0.55, HMAX * 1.02), wobA: r.range(1.5, 5.0), wobF: r.range(3.0, 6.5), ph: r.range(0, TAU), size: r.chance(0.22) ? 2.1 : r.range(1.0, 1.55), life: r.range(1.4, 2.5) }), (q, age) => {
    const u = age / q.life, env = smooth(0, 0.12, u) * (1 - smooth(0.68, 1, u));
    if (env <= 0.02) return;
    const ang = q.ang0 + age * q.spin, rad = lerp(q.r0, q.r1, ease.outQuad(u)), tw = 0.58 + 0.42 * Math.sin(age * 16 + q.ph);
    b.addCinderSpark(Math.cos(ang) * rad + Math.sin(age * q.wobF + q.ph) * q.wobA, Math.sin(ang) * rad * 0.32 - q.rise * ease.outSine(u), -Math.sin(ang) * rad * q.spin * 0.45, -(q.rise / q.life) * 0.45, clamp((1 - u * 0.62) * env * (0.8 + 0.25 * tw), 0, 1), q.size, tw);
  });
  b.flushAll();
}

function renderMagmaAfterglow(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const { H } = b.ramp, D = 3.6, phase = wrap(t, D) / D, pa = phase * TAU, S = ((fx?.seed ?? 73) | 0) * 29, RAD = 74, fl = ckLoopFlicker(phase, S);
  const breath = 0.78 + 0.22 * Math.sin(pa) + 0.08 * Math.sin(pa * 2 + 1.2);
  b.drawGroundHeatPool(0, 0, RAD * 1.05, RAD * 0.38, 0.54 * breath * fl);
  const cracks = makeMagmaCracks(S, 11, RAD * 0.42, RAD * 0.96);
  for (let ci = 0; ci < cracks.length; ci++) {
    const c = cracks[ci], pts = c.pts;
    for (let i = 1; i < pts.length; i++) {
      const u = i / pts.length, [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      if (Math.abs(x1) > 100 || y1 < -48 || y1 > 30) continue;
      const localH = clamp(((0.88 - 0.58 * u) * breath + (0.5 + 0.5 * Math.sin(u * 4.8 - pa * 2 + ci * 0.9)) * 0.24) * fl, 0.08, 1.02);
      const idx = heatToRampIndex(localH);
      if (c.wide && u < 0.68) { b.line(x0, y0 + 1, x1, y1 + 1, H[Math.min(8, idx + 2)]); if (u < 0.35) b.line(x0, y0 - 1, x1, y1 - 1, H[Math.min(8, idx + 3)]); }
      b.line(x0, y0, x1, y1, H[idx]);
      if (i % 3 === 0 && localH > 0.32) b.glow(x1, y1, 5.5 + 7.5 * localH, H[Math.max(1, idx)], 0.30 * localH);
    }
  }
  b.draw2d.flushLines();
  b.drawPoolSpecial(2, -16, -7, 16, 7, S, [breath, fl, 0, 0]);
  loopedParticles(t, D, 28, S + 419, (r) => { const a = r.range(0, TAU), d = r.range(4, RAD * 0.82); return { x0: Math.cos(a) * d, y0: Math.sin(a) * d * 0.36, vx: r.range(-10, 10), vy: -r.range(18, 42), ampX: r.range(2, 6), freq: r.range(2.5, 5.5), ph: r.range(0, TAU), size: r.chance(0.24) ? 2.1 : r.range(1.0, 1.5), life: r.range(0.85, 1.75) }; }, (q, age) => {
    const u = age / q.life, env = smooth(0, 0.10, u) * (1 - smooth(0.65, 1, u));
    if (env <= 0.02) return;
    b.addCinderSpark(q.x0 + q.vx * age + Math.sin(age * q.freq + q.ph) * q.ampX, q.y0 + q.vy * age, q.vx * 0.5, q.vy * 0.5, clamp((1 - u * 0.55) * env, 0, 1), q.size, 0.6 + 0.4 * Math.sin(age * 18 + q.ph));
  });
  b.flushAll();
}

function renderEmberRain(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const { H } = b.ramp, D = 4.0, phase = wrap(t, D) / D, pa = phase * TAU, S = ((fx?.seed ?? 79) | 0) * 41, WIND = -36, fl = ckLoopFlicker(phase, S);
  const gust = 0.5 + 0.5 * Math.sin(pa * 2 + 0.6);
  b.glow(54, -22, 46, b.ramp.glowDeep, (0.14 + 0.10 * gust) * fl);
  loopedParticles(t, D, 30, S + 113, (r) => ({ x0: r.range(-88, 118), y0: r.range(-66, 36), vx: WIND * r.range(0.42, 0.72), vy: r.range(10, 20), ampY: r.range(2, 5.5), freq: r.range(1.5, 3.0), ph: r.range(0, TAU), life: r.range(2.2, 3.6) }), (q, age) => {
    const u = age / q.life, env = smooth(0, 0.15, u) * (1 - smooth(0.75, 1, u));
    if (env <= 0.02) return;
    const px = q.x0 + q.vx * age, py = q.y0 + q.vy * age + Math.sin(age * q.freq + q.ph) * q.ampY;
    if (px < -108 || px > 108 || py < -64 || py > 64) return;
    const fan = 0.5 + 0.5 * Math.sin(age * 5.2 + q.ph) * (0.65 + 0.35 * gust);
    b.px(px, py, fan > 0.68 ? H[4] : H[6]); b.glow(px, py, 5.0, H[5], 0.24 * env * fan);
  });
  loopedParticles(t, D, 32, S + 257, (r) => ({ x0: r.range(-74, 124), y0: r.range(-66, 28), vx: WIND * r.range(0.85, 1.35), vy: r.range(16, 30), ampY: r.range(3, 8), freq: r.range(2.2, 4.2), ph: r.range(0, TAU), size: r.range(1.1, 1.65), life: r.range(1.6, 2.8) }), (q, age) => {
    const u = age / q.life, env = smooth(0, 0.12, u) * (1 - smooth(0.70, 1, u));
    if (env <= 0.02) return;
    const px = q.x0 + q.vx * age + Math.sin(age * q.freq * 0.6 + q.ph) * 3.5, py = q.y0 + q.vy * age + Math.sin(age * q.freq + q.ph) * q.ampY;
    if (px < -108 || px > 108 || py < -64 || py > 64) return;
    const flare = clamp(0.45 + 0.55 * (0.5 + 0.5 * Math.sin(age * 7.5 + q.ph)) * (0.7 + 0.45 * gust), 0, 1);
    b.addCinderSpark(px, py, q.vx, q.vy, clamp(flare * env * 1.1, 0, 1), q.size, flare);
  });
  loopedParticles(t, D, 14, S + 397, (r) => ({ x0: r.range(-60, 118), y0: r.range(-64, 18), vx: WIND * r.range(1.15, 1.65), vy: r.range(22, 38), tf: r.range(4.5, 9.0), ph: r.range(0, TAU), life: r.range(1.4, 2.4) }), (q, age) => {
    const u = age / q.life, env = smooth(0, 0.14, u) * (1 - smooth(0.68, 1, u));
    if (env <= 0.02) return;
    const px = q.x0 + q.vx * age, py = q.y0 + q.vy * age + Math.sin(age * 3.2 + q.ph) * 5.5;
    if (px < -104 || px > 104 || py < -60 || py > 60) return;
    const flip = Math.cos(age * q.tf + q.ph), hot = clamp((0.55 + 0.45 * Math.abs(flip)) * (0.75 + 0.35 * gust) * env, 0, 1);
    const cCore = hot > 0.72 ? H[1] : hot > 0.48 ? H[3] : H[5], cEdge = hot > 0.58 ? H[4] : H[7];
    b.px(px, py, cCore);
    if (Math.abs(flip) > 0.35) { b.px(px + (flip > 0 ? 1 : -1), py, cEdge); b.px(px, py + 1, cEdge); }
    else b.px(px, py - 1, cEdge);
    b.glow(px, py, 9.5, b.ramp.glowWarm, 0.36 * env * hot);
  });
  b.flushAll();
}

const GL_PATCHES = [[-56, -12, 11, 24, 0.82, 11], [44, -15, 10, 22, 0.78, 29], [-10, -4, 15, 34, 1.00, 47], [-70, 6, 12, 26, 0.94, 71], [62, 7, 13, 28, 0.96, 97]];
function renderGroundLicks(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const D = 2.6, phase = wrap(t, D) / D, pa = phase * TAU, S = ((fx?.seed ?? 83) | 0) * 23;
  for (let i = 0; i < GL_PATCHES.length; i++) {
    const [cx, cy, hw, , ds, soff] = GL_PATCHES[i];
    b.drawGroundHeatPool(cx, cy + 2, hw * 2.4, hw * 0.82, 0.42 * ds * ckLoopFlicker(phase, S + soff));
  }
  for (let i = 0; i < GL_PATCHES.length; i++) {
    const [cx, cy, hw, mh, ds, soff] = GL_PATCHES[i];
    const localFl = ckLoopFlicker(phase, S + soff), pSeed = S + soff * 7;
    const liveH = mh * (0.86 + 0.18 * Math.sin(pa * 2 + soff) + 0.08 * Math.cos(pa * 3 - i));
    b.drawField(7, Math.max(-102, Math.floor(cx - hw * 1.9)), Math.max(-74, Math.floor(cy - liveH - 10)), Math.min(102, Math.ceil(cx + hw * 1.9)), Math.min(22, Math.ceil(cy + 6)), t, pSeed, 0.60, [cx, cy, hw, liveH], [phase, ds, localFl, soff]);
    b.glow(cx, cy - liveH * 0.32, hw * 2.1, b.ramp.glowWarm, 0.36 * ds * localFl);
  }
  loopedParticles(t, D, 15, S + 311, (r, idx) => { const pt = GL_PATCHES[idx % GL_PATCHES.length]; return { x0: pt[0] + r.range(-pt[2] * 0.6, pt[2] * 0.6), y0: pt[1] - r.range(pt[3] * 0.45, pt[3] * 0.85), vx: r.range(-9, 11), vy: -r.range(26, 48), len: r.range(5, 10), w: r.range(1.1, 2.0), curl: r.sign() * r.range(1.8, 4.2), life: r.range(0.40, 0.72) }; }, (q, age) => {
    const k = 1 - age / q.life;
    b.addCurlingWisp(q.x0 + q.vx * age + Math.sin(age * 6 + q.curl) * 2.2, q.y0 + q.vy * age, q.vx, q.vy, q.len * (0.5 + 0.5 * k), q.w, q.curl, k);
  });
  loopedParticles(t, D, 34, S + 563, (r, idx) => { const pt = GL_PATCHES[idx % GL_PATCHES.length]; return { x0: pt[0] + r.range(-pt[2] * 1.1, pt[2] * 1.1), y0: pt[1] - r.range(2, pt[3] * 0.65), vx: r.range(-8, 12), vy: -r.range(20, 44), ampX: r.range(2.5, 7.5), freq: r.range(2.2, 4.8), ph: r.range(0, TAU), size: r.chance(0.20) ? 2.0 : r.range(1.0, 1.5), life: r.range(1.1, 2.0) }; }, (q, age) => {
    const u = age / q.life, env = smooth(0, 0.12, u) * (1 - smooth(0.68, 1, u));
    if (env <= 0.02) return;
    b.addCinderSpark(q.x0 + q.vx * age + Math.sin(age * q.freq + q.ph) * q.ampX, q.y0 + q.vy * age, q.vx * 0.5, q.vy * 0.5, clamp((1 - u * 0.5) * env, 0, 1), q.size, 0.6 + 0.4 * Math.sin(age * 20 + q.ph));
  });
  b.flushAll();
}

// ============================================================================
// Synced Fire Atmospheric Lighting & Registration (ALL 34 Effects!)
// ============================================================================
function makeFireLighting(dur, peaks, yOff = -26, floorMax = 0.58, isHit = false, side = 'enemy') {
  return (fx, t) => {
    if (t < 0 || t >= dur) return null;
    const L = resolveUnitLayout(fx, null);
    let flash = 0;
    for (const [pt, w, amp] of peaks) flash = Math.max(flash, Math.exp(-Math.pow((t - pt) / w, 2)) * amp);
    const env = smooth(0, Math.min(0.12, dur * 0.12), t) * (1 - smooth(dur * 0.70, dur, t));
    const power = clamp(env * 0.55 + flash * 0.55, 0, 1);
    const rgb = [1.0, 0.42, 0.10];
    return {
      mood: !isHit && floorMax >= 0.54 ? { tint: [0.68, 0.24, 0.10], dimBoost: 0.24, side, strength: clamp(env * 0.52, 0, 0.55), skyFlash: flash * 0.16 } : null,
      floorLights: [{ x: L.tx, y: L.ty + 4, radius: isHit ? 0.20 : 0.34, r: rgb[0], g: rgb[1], b: rgb[2], power: power * floorMax }],
      elementLight: { element: 'Fire', rgb, intensity: power * 0.78, heat: power * 0.78, x: L.tx, y: L.ty + yOff, radius: isHit ? 0.22 : 0.34, floor: power * floorMax, dim: 0, flash: flash * 0.16 },
      bloomBoost: 0.94 + flash * 0.16,
    };
  };
}

export function registerFireGpuVfx(register) {
  const bloomOpts = {
    pureGpu: true,
    brightThresh: 1.46,
    bloomTight: 0.68,
    bloomMed: 0.54,
    bloomWide: 0.44,
    exposure: 1.0,
  };

  const specs = [
    // Combat Spells (13)
    ['inferno-pillar', 3.60, renderInfernoPillar, [[0.49, 0.12, 1.0], [1.4, 0.55, 0.72]], -52, 0.68, false, 'enemy'],
    ['cinder-orb', 1.40, renderCinderOrb, [[0.70, 0.55, 0.75]], -24, 0.42, false, 'enemy'],
    ['blazing-ring', 3.10, renderBlazingRing, [[0.28, 0.11, 1.0], [1.1, 0.55, 0.70]], -18, 0.66, false, 'enemy'],
    ['dragon-jet', 1.60, renderDragonJet, [[0.80, 0.60, 0.78]], -26, 0.52, false, 'enemy'],
    ['solar-brazier', 2.40, renderSolarBrazier, [[1.20, 0.80, 0.65]], -30, 0.46, false, 'enemy'],
    ['flame-cleave', 1.05, renderFlameCleave, [[0.14, 0.08, 0.95]], -26, 0.48, false, 'enemy'],
    ['blazing-cross-cut', 1.15, renderBlazingCrossCut, [[0.10, 0.06, 0.65], [0.28, 0.08, 1.0]], -26, 0.52, false, 'enemy'],
    ['meteor-slam', 1.45, renderMeteorSlam, [[0.33, 0.09, 1.0]], -24, 0.64, false, 'enemy'],
    ['searing-thrust', 1.05, renderSearingThrust, [[0.18, 0.08, 0.95]], -24, 0.48, false, 'enemy'],
    ['ignite-detonation', 1.25, renderIgniteDetonation, [[0.41, 0.08, 1.0]], -26, 0.58, false, 'enemy'],
    ['flame-vortex', 3.60, renderFlameVortex, [[0.51, 0.12, 0.95], [1.55, 0.65, 0.76]], -58, 0.68, false, 'enemy'],
    ['fire-wave', 3.40, renderFireWave, [[0.45, 0.16, 0.80], [1.45, 0.65, 0.85]], -34, 0.66, false, 'enemy'],
    ['fireball-cast', 1.28, renderFireballCast, [[0.47, 0.09, 1.0]], -30, 0.56, false, 'enemy'],
    // Active Sub-FX, Buffs & Debuffs (6)
    ['fireball-launch', 0.62, renderFireballLaunch, [[0.43, 0.08, 0.90]], -26, 0.38, true, 'ally'],
    ['fireball-impact', 0.90, renderFireballImpact, [[0.03, 0.09, 1.0]], -30, 0.56, false, 'enemy'],
    ['ember-valor-buff', 1.45, renderEmberValorBuff, [[0.50, 0.18, 0.88]], -34, 0.48, false, 'ally'],
    ['buff-valor', 1.80, renderBuffValor, [[0.90, 0.60, 0.45]], -22, 0.28, true, 'ally'],
    ['scorch-brand-hex', 1.45, renderScorchBrandHex, [[0.37, 0.10, 0.95]], -34, 0.54, false, 'enemy'],
    ['debuff-burn', 1.60, renderDebuffBurn, [[0.80, 0.55, 0.45]], -22, 0.28, true, 'enemy'],
    // On-Hit Bursts (10)
    ['ember-burst', 0.90, renderEmberBurst, [[0.03, 0.06, 0.95]], 0, 0.42, true, 'enemy'],
    ['hit-scorch-flare', 0.76, renderHitScorchFlare, [[0.03, 0.05, 0.95]], 0, 0.40, true, 'enemy'],
    ['hit-ember-shatter', 0.84, renderHitEmberShatter, [[0.03, 0.05, 0.95]], 0, 0.40, true, 'enemy'],
    ['hit-crimson-whip', 0.80, renderHitCrimsonWhip, [[0.05, 0.05, 0.90]], 0, 0.38, true, 'enemy'],
    ['hit-magma-pop', 0.86, renderHitMagmaPop, [[0.03, 0.05, 0.92]], 0, 0.40, true, 'enemy'],
    ['hit-solar-snap', 0.78, renderHitSolarSnap, [[0.10, 0.05, 0.95]], 0, 0.42, true, 'enemy'],
    ['hit-ember-glint', 0.52, renderHitEmberGlint, [[0.04, 0.07, 0.75]], 0, 0.30, true, 'enemy'],
    ['hit-wave-flare-1', 0.56, renderHitWaveFlare1, [[0.03, 0.06, 0.88]], 0, 0.36, true, 'enemy'],
    ['hit-wave-flare-2', 0.56, renderHitWaveFlare2, [[0.03, 0.06, 0.88]], 0, 0.36, true, 'enemy'],
    ['hit-wave-flare-3', 0.56, renderHitWaveFlare3, [[0.03, 0.06, 0.88]], 0, 0.36, true, 'enemy'],
    // Ambient & After-Effects (5)
    ['cinder-dust', 4.00, renderCinderDust, [[2.0, 1.5, 0.35]], -20, 0.24, true, 'enemy'],
    ['ember-updraft', 3.00, renderEmberUpdraft, [[1.5, 1.2, 0.42]], -28, 0.32, true, 'enemy'],
    ['magma-afterglow', 3.60, renderMagmaAfterglow, [[1.8, 1.4, 0.50]], -6, 0.40, true, 'enemy'],
    ['ember-rain', 4.00, renderEmberRain, [[2.0, 1.5, 0.35]], -20, 0.24, true, 'enemy'],
    ['ground-licks', 2.60, renderGroundLicks, [[1.3, 1.0, 0.48]], -14, 0.38, true, 'enemy'],
  ];

  for (const [id, dur, fn, peaks, yOff, floorMax, isHit, side] of specs) {
    register(id, {
      duration: dur,
      side,
      ...bloomOpts,
      renderBack: null,
      renderFront: (ctx, layout, t) => fn(ctx.st, ctx.passes, layout.fx, t, layout.cam),
      getLighting: makeFireLighting(dur, peaks, yOff, floorMax, isHit, side),
    });
  }
}
