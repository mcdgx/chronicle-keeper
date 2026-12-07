// Pure-GPU 1:1 WebGL2 Abyssal Dark Magic Engine for Chronicle Keeper & Studio
// Exact mathematical GPU port of CK_DARK_SET_LIB + ALL 11 Dark combat spells & on-hit bursts:
//   Main Spells (6):
//     1. void-collapse        (gravitational singularity + Black-Flash bolts + spiral vortex)
//     2. umbral-rend          (crossed dimensional space-tear X-slashes + shear ribbons)
//     3. eclipse-judgment     (overhead total eclipse + roaring descending abyssal column)
//     4. nightfall-vortex     (14-band 3D depth-sorted dark-velvet cyclone + hollow core)
//     5. cataclysm-lance      (compression charge + horizontal abyssal spearhead + puncture)
//     6. shadow-needle-pierce (astral-umbra rift slit + 3 razor shadow needles + X-scar)
//   On-Hit Bursts (5):
//     7. hit-black-flash      (void core + 6 forked Black-Flash bolts + cross-glint)
//     8. hit-void-rend        (rapid 1-2 crossed dimensional cuts + whipping arcs)
//     9. hit-gravity-pinch    (inward implosion ribbons + shattered lensing crescent)
//    10. hit-umbra-shatter    (28 spinning faceted obsidian splinters + ink wake)
//    11. hit-eclipse-flare    (solid eclipse orb + expanding turbulent corona ring)

import {
  TAU, clamp, lerp, seg, smooth, ease, rng, noise1, noise2,
  hexToRgb01, mixRgb, invAcesRgb, scaleRgb, packRgbArray,
  resolveUnitLayout, GLSL_NOISE_CORE, BOX_VS, GpuDraw2D,
} from './vfx-gpu-core.js';

// ============================================================================
// Inverse-ACES Dark Palette Calibration (Stark Pitch-Black Void + Blazing Crimson/Violet!)
// ============================================================================
const CK_DARK_HEX = {
  abyssal: [
    '#040208', // D[0]: pitch abyssal void
    '#0d051a', // D[1]: velvet midnight obsidian
    '#1c0933', // D[2]: deep abyssal indigo-plum
    '#350f57', // D[3]: brooding royal violet
    '#5a1470', // D[4]: dark amethyst shadow shear
    '#961448', // D[5]: deep arterial crimson
    '#d91e48', // D[6]: searing blood-crimson energy vein
    '#ff668c', // D[7]: incandescent crimson-rose core streak
    '#fff0f4', // D[8]: pinpoint blinding rift-white spark (<5%)
  ],
  destinedDeath: [
    '#050203', '#120306', '#28060d', '#470a15', '#76101c',
    '#b01622', '#e8342e', '#ff8460', '#fff2e6',
  ],
  astralUmbra: [
    '#03030a', '#08091f', '#14123e', '#251966', '#422199',
    '#6e30c9', '#a44ef5', '#cf9cff', '#f5eeff',
  ],
  eclipseInk: [
    '#040408', '#0f0e19', '#201a32', '#362a54', '#543f7d',
    '#7e58ab', '#b47ee0', '#e2beff', '#faf2ff',
  ],
};

function buildCalibratedDarkRamp(hexList) {
  const raw = hexList.map(hexToRgb01);
  // Keep D[0..5] exact inverse-ACES (pitch black stays pitch black, shadows stay rich velvet).
  // Push D[6..8] into calibrated HDR so crimson/rose/lavender veins trigger lush Dual Kawase bloom!
  const D = raw.map((c, i) => {
    if (i <= 5) return invAcesRgb(c);
    if (i === 6) return scaleRgb(invAcesRgb(c), 1.12);
    if (i === 7) return scaleRgb(c, 1.46);
    return scaleRgb(c, 1.82);
  });
  const dFlat = packRgbArray(D);
  const glowAbyss = scaleRgb(mixRgb(raw[2], raw[3], 0.55), 1.35);
  const glowVein = scaleRgb(mixRgb(raw[4], raw[5], 0.60), 1.45);
  const glowFlare = scaleRgb(mixRgb(raw[5], raw[6], 0.55), 1.58);
  const glowCore = scaleRgb(mixRgb(raw[6], raw[7], 0.50), 1.68);
  return { D, dFlat, glowAbyss, glowVein, glowFlare, glowCore };
}

const DARK_PALETTES = {
  abyssal: buildCalibratedDarkRamp(CK_DARK_HEX.abyssal),
  destinedDeath: buildCalibratedDarkRamp(CK_DARK_HEX.destinedDeath),
  astralUmbra: buildCalibratedDarkRamp(CK_DARK_HEX.astralUmbra),
  eclipseInk: buildCalibratedDarkRamp(CK_DARK_HEX.eclipseInk),
};

function resolveDarkRamp(fx, defaultKey = 'abyssal') {
  const p = fx?.palette;
  if (typeof p === 'string' && DARK_PALETTES[p]) return DARK_PALETTES[p];
  if (Array.isArray(p) && p.length >= 9 && typeof p[0] === 'string') {
    const key = p.join('|');
    if (!DARK_PALETTES[key]) DARK_PALETTES[key] = buildCalibratedDarkRamp(p.slice(0, 9));
    return DARK_PALETTES[key];
  }
  return DARK_PALETTES[defaultKey] ?? DARK_PALETTES.abyssal;
}

function darkPulse(t, seed = 1) {
  return (
    0.97 +
    0.06 * Math.sin(t * 15.7 + seed * 1.9) +
    0.04 * Math.sin(t * 24.3 + seed * 3.4) +
    0.03 * noise1(t * 10.2, seed + 23)
  );
}

function buildRiftBolt(x0, y0, x1, y1, segments, jitter, seed, t = 0) {
  const pts = [[x0, y0]];
  const dx = x1 - x0;
  const dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len;
  const ny = dx / len;
  const R = rng(seed, 71);
  for (let i = 1; i < segments; i++) {
    const u = i / segments;
    const env = Math.sin(u * Math.PI);
    const kink = R.range(-1, 1) * jitter * env;
    const drift = Math.sin(t * 14 + i * 2.3 + seed) * (jitter * 0.14) * env;
    pts.push([
      lerp(x0, x1, u) + nx * (kink + drift),
      lerp(y0, y1, u) + ny * (kink + drift),
    ]);
  }
  pts.push([x1, y1]);
  return pts;
}

// ============================================================================
// Shared GLSL Dark Shaders (1:1 Mathematical Port of CK_DARK_SET_LIB)
// ============================================================================
const GLSL_DARK_COMMON = `
${GLSL_NOISE_CORE}
float darkShearNoise(float x, float y, float t, int seed, float freq, float vx, float vy) {
  float sx = (x + t * vx) * freq;
  float sy = (y + t * vy) * freq;
  float w = noise2(sx + 8.7 - t * 0.85, sy * 0.92 + 3.1, seed + 17);
  float wx = w * 1.55;
  float wy = -w * 1.25 + 0.55 * sin(sx * 0.9 - sy * 0.7 + t * 1.4);
  float n1 = noise2(sx + wx, sy + wy, seed + 97);
  float n2 = noise2((sx + wx * 0.72) * 2.1, (sy + wy * 0.72) * 2.1 - t * 1.75, seed + 149);
  float silk = 0.5 + 0.34 * n1 + 0.16 * n2;
  float ridge = 1.0 - abs(n2);
  return clamp(silk * 0.54 + ridge * ridge * 0.46, 0.0, 1.0);
}
int darkEnergyIndex(float e) {
  if (e >= 0.97) return 8;
  if (e >= 0.86) return 7;
  if (e >= 0.72) return 6;
  if (e >= 0.57) return 5;
  if (e >= 0.43) return 4;
  if (e >= 0.30) return 3;
  if (e >= 0.19) return 2;
  if (e >= 0.09) return 1;
  return 0;
}
vec3 darkColorAt(int idx, vec4 D[9]) {
  if (idx <= 0) return D[0].rgb;
  if (idx == 1) return D[1].rgb;
  if (idx == 2) return D[2].rgb;
  if (idx == 3) return D[3].rgb;
  if (idx == 4) return D[4].rgb;
  if (idx == 5) return D[5].rgb;
  if (idx == 6) return D[6].rgb;
  if (idx == 7) return D[7].rgb;
  return D[8].rgb;
}
vec3 writeDarkColor(int idx, float emitScale, vec4 D[9]) {
  vec3 c = darkColorAt(idx, D);
  if (idx >= 4) {
    float hot = (float(idx) - 3.2) / 4.8;
    float k = clamp((0.10 + 0.90 * hot * hot) * emitScale, 0.0, 0.72);
    c += c * (k * 0.72);
  }
  return c;
}
`;

const DARK_SHADERS = {
  // Mode 0: drawHollowAbyssHalo (additive), Mode 1: drawAbyssFloorGlow (additive)
  haloFloorFS: `#version 300 es
precision highp float;
out vec4 fragColor;

uniform vec2 u_origin;
uniform float u_flipX;
uniform vec4 u_geom;    // mode 0: cx, cy, holeR, outerR | mode 1: cx, cy, rx, ry
uniform vec4 u_params;  // intensity, mode, 0, 0
uniform vec3 u_glowAbyss;
uniform vec3 u_glowVein;
uniform vec3 u_glowFlare;

void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = vec2((pix.x - u_origin.x) * u_flipX, pix.y - u_origin.y);

  float intensity = u_params.x;
  if (u_params.y > 0.5) {
    // drawAbyssFloorGlow
    float dx = (p.x - u_geom.x) / u_geom.z;
    float dy = (p.y - u_geom.y) / u_geom.w;
    float d2 = dx * dx + dy * dy;
    if (d2 >= 1.0) discard;
    float f = 1.0 - sqrt(d2);
    float k = f * f * intensity;
    if (k < 0.008) discard;
    vec3 col = f > 0.64 ? u_glowFlare : f > 0.30 ? u_glowVein : u_glowAbyss;
    fragColor = vec4(col * k, 0.0);
    return;
  }

  // drawHollowAbyssHalo
  float holeR = u_geom.z;
  float outerR = u_geom.w;
  float dx = p.x - u_geom.x;
  float dy = (p.y - u_geom.y) * 1.06;
  float r = length(vec2(dx, dy));
  if (r >= outerR || r <= holeR * 0.86) discard;
  float innerRamp = smoothstep(holeR * 0.86, holeR * 1.18 + 3.0, r);
  float outerFall = clamp(1.0 - (r - holeR) / max(4.0, outerR - holeR), 0.0, 1.0);
  float k = innerRamp * outerFall * outerFall * intensity;
  if (k < 0.015) discard;
  vec3 col = outerFall > 0.66 ? u_glowFlare : outerFall > 0.34 ? u_glowVein : u_glowAbyss;
  fragColor = vec4(col * k, 0.0);
}`,

  // Instanced Outline-Free Dark Energy Ribbons (1:1 port of drawVoidRibbon!)
  ribbonVS: `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad;
layout(location = 1) in vec4 a_seg;   // x0, y0, x1, y1 (local)
layout(location = 2) in vec4 a_ru;    // hw0, hw1, u0, u1
layout(location = 3) in vec4 a_meta;  // energy01, invertEdge, 0, 0

uniform vec2 u_origin;
uniform float u_flipX;
out vec4 v_seg;
out vec4 v_ru;
out vec4 v_meta;

void main() {
  v_seg = a_seg;
  v_ru = a_ru;
  v_meta = a_meta;
  vec2 p0 = a_seg.xy, p1 = a_seg.zw;
  vec2 d = p1 - p0;
  float len = length(d);
  float rMax = max(a_ru.x, a_ru.y) + 1.5;
  vec2 dir = len > 0.001 ? d / len : vec2(1.0, 0.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  vec2 mid = (p0 + p1) * 0.5;
  vec2 loc = mid + dir * (a_quad.x * (len * 0.5 + rMax)) + nrm * (a_quad.y * rMax);
  vec2 px = vec2(u_origin.x + loc.x * u_flipX, u_origin.y + loc.y);
  vec2 ndc = vec2((px.x / 480.0) * 2.0 - 1.0, 1.0 - (px.y / 270.0) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}`,

  ribbonFS: `#version 300 es
precision highp float;
in vec4 v_seg;
in vec4 v_ru;
in vec4 v_meta;
out vec4 fragColor;

uniform vec2 u_origin;
uniform float u_flipX;
uniform vec4 u_D[9];
${GLSL_DARK_COMMON}
void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = vec2((pix.x - u_origin.x) * u_flipX, pix.y - u_origin.y);

  vec2 a = v_seg.xy, b = v_seg.zw;
  vec2 ab = b - a;
  float ab2 = dot(ab, ab);
  float f = ab2 > 0.0001 ? clamp(dot(p - a, ab) / ab2, 0.0, 1.0) : 0.0;
  vec2 proj = a + ab * f;
  vec2 diff = p - proj;
  float dist = length(diff);
  float u = mix(v_ru.z, v_ru.w, f);
  float hw = mix(v_ru.x, v_ru.y, f);
  float energy01 = v_meta.x;

  if (hw < 0.62) {
    if (dist > 0.65) discard;
    int tipIdx = (u < 0.30 && energy01 > 0.55) ? 5 : (energy01 > 0.32 ? 3 : 2);
    fragColor = vec4(darkColorAt(tipIdx, u_D), 1.0);
    return;
  }

  float segLen = max(0.001, sqrt(ab2));
  vec2 nrm = vec2(-ab.y / segLen, ab.x / segLen);
  float kOff = dot(diff, nrm);
  float off = kOff / max(0.8, hw);
  float absO = abs(off);
  if (absO > 1.02) discard;

  bool inv = v_meta.y > 0.5;
  float veinPulse = 0.5 + 0.5 * sin(u * 13.0 + (inv ? 2.1 : 0.0));
  float headHeat = clamp((1.0 - u * 0.78) * (0.68 + 0.38 * veinPulse) * energy01, 0.0, 1.0);
  float signedO = inv ? -off : off;

  int idx;
  if (absO > 0.72) {
    idx = absO > 0.88 ? 1 : 2;
  } else if (signedO > -0.10 && signedO < 0.56) {
    if (headHeat > 0.76 && absO < 0.36) idx = 7;
    else if (headHeat > 0.54) idx = 6;
    else if (headHeat > 0.34) idx = 5;
    else idx = 4;
  } else if (signedO <= -0.10 && absO < 0.58) {
    idx = (absO < 0.32 && hw >= 1.8) ? 0 : 1;
  } else {
    idx = 3;
  }
  fragColor = vec4(darkColorAt(idx, u_D), 1.0);
}`,

  // Instanced Outline-Free Black-Flash Dimensional Fracture Bolts (1:1 port of drawBlackFlashBolt!)
  boltVS: `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad;
layout(location = 1) in vec4 a_seg;   // ax, ay, bx, by (local)
layout(location = 2) in vec4 a_meta;  // rBolt, segIdx, uMid, energy01

uniform vec2 u_origin;
uniform float u_flipX;
out vec4 v_seg;
out vec4 v_meta;

void main() {
  v_seg = a_seg;
  v_meta = a_meta;
  vec2 p0 = a_seg.xy, p1 = a_seg.zw;
  vec2 d = p1 - p0;
  float len = length(d);
  float rMax = a_meta.x + 1.5;
  vec2 dir = len > 0.001 ? d / len : vec2(1.0, 0.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  vec2 mid = (p0 + p1) * 0.5;
  vec2 loc = mid + dir * (a_quad.x * (len * 0.5 + rMax)) + nrm * (a_quad.y * rMax);
  vec2 px = vec2(u_origin.x + loc.x * u_flipX, u_origin.y + loc.y);
  vec2 ndc = vec2((px.x / 480.0) * 2.0 - 1.0, 1.0 - (px.y / 270.0) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}`,

  boltFS: `#version 300 es
precision highp float;
in vec4 v_seg;
in vec4 v_meta;
out vec4 fragColor;

uniform vec2 u_origin;
uniform float u_flipX;
uniform vec4 u_D[9];
${GLSL_DARK_COMMON}
void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = vec2((pix.x - u_origin.x) * u_flipX, pix.y - u_origin.y);

  vec2 a = v_seg.xy, b = v_seg.zw;
  vec2 ab = b - a;
  float ab2 = dot(ab, ab);
  float f = ab2 > 0.0001 ? clamp(dot(p - a, ab) / ab2, 0.0, 1.0) : 0.0;
  vec2 proj = a + ab * f;
  float d = length(p - proj);
  float rBolt = v_meta.x;
  float segIdx = v_meta.y;
  float uMid = v_meta.z;
  float energy01 = v_meta.w;

  if (rBolt <= 0.80) {
    if (d > 0.65) discard;
    fragColor = vec4(darkColorAt(energy01 > 0.58 ? 6 : 5, u_D), 1.0);
    return;
  }
  if (d > rBolt + 0.45) discard;
  float knot = sin((segIdx + f) * 5.2) * 0.5 + 0.5;
  float q = d / max(0.5, rBolt);
  int idx;
  if (q > 0.76) {
    idx = q > 0.92 ? 1 : 3;
  } else if (q < 0.36 && knot > 0.42 && uMid < 0.65) {
    idx = 0;
  } else if (q < 0.44) {
    idx = (energy01 > 0.68 && knot < 0.35) ? 8 : (energy01 > 0.55 ? 7 : 6);
  } else {
    idx = 5;
  }
  fragColor = vec4(darkColorAt(idx, u_D), 1.0);
}`,

  // Instanced Outline-Free Faceted Obsidian Spatial Shards (1:1 port of drawObsidianShard!)
  shardVS: `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad;
layout(location = 1) in vec4 a_p01;   // x0, y0, x1, y1 (local)
layout(location = 2) in vec4 a_p2lg;  // x2, y2, life01, glint

uniform vec2 u_origin;
uniform float u_flipX;
out vec4 v_p01;
out vec4 v_p2lg;

void main() {
  v_p01 = a_p01;
  v_p2lg = a_p2lg;
  vec2 mn = min(a_p01.xy, min(a_p01.zw, a_p2lg.xy)) - vec2(1.0);
  vec2 mx = max(a_p01.xy, max(a_p01.zw, a_p2lg.xy)) + vec2(1.0);
  vec2 loc = mix(mn, mx, a_quad * 0.5 + 0.5);
  vec2 px = vec2(u_origin.x + loc.x * u_flipX, u_origin.y + loc.y);
  vec2 ndc = vec2((px.x / 480.0) * 2.0 - 1.0, 1.0 - (px.y / 270.0) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}`,

  shardFS: `#version 300 es
precision highp float;
in vec4 v_p01;
in vec4 v_p2lg;
out vec4 fragColor;

uniform vec2 u_origin;
uniform float u_flipX;
uniform vec4 u_D[9];
${GLSL_DARK_COMMON}
void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = vec2((pix.x - u_origin.x) * u_flipX, pix.y - u_origin.y);

  vec2 p0 = v_p01.xy, p1 = v_p01.zw, p2 = v_p2lg.xy;
  float area = (p1.x - p0.x) * (p2.y - p0.y) - (p1.y - p0.y) * (p2.x - p0.x);
  if (abs(area) < 0.25) discard;
  float invA = 1.0 / area;
  float w0 = ((p1.x - p.x) * (p2.y - p.y) - (p1.y - p.y) * (p2.x - p.x)) * invA;
  if (w0 < -0.001) discard;
  float w1 = ((p2.x - p.x) * (p0.y - p.y) - (p2.y - p.y) * (p0.x - p.x)) * invA;
  if (w1 < -0.001) discard;
  float w2 = 1.0 - w0 - w1;
  if (w2 < -0.001) discard;

  float life01 = v_p2lg.z;
  float glint = v_p2lg.w;
  float litPlane = w1 * 0.75 + w0 * 0.45;
  float lum = clamp((0.12 + litPlane * 0.34 + glint * 0.48 * litPlane) * life01, 0.04, 0.94);
  int idx = darkEnergyIndex(lum);
  vec3 c = darkColorAt(idx, u_D);
  if (idx >= 5) c += c * (0.22 * glint * life01 * 0.72);
  fragColor = vec4(c, 1.0);
}`,

  // Unified Multi-Mode Dark Pixel-Field Shader (10 exact modes covering all p.shade passes in CK_DARK_SET_LIB!)
  darkFieldFS: `#version 300 es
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
uniform vec4 u_D[9];
${GLSL_DARK_COMMON}

void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = vec2((pix.x - u_origin.x) * u_flipX, pix.y - u_origin.y);
  float x = p.x, y = p.y;
  float t = u_time;

  // =========================================================================
  // MODE 0: void-collapse Event Horizon + Photon Flare + Spiral Void Vortex
  // u_p0 = (CX, CY, ehR, outerR)
  // u_p1 = (spinRate, isRuptured, ruptureBlend, ringBreak)
  // u_p2 = (photonAng, dissolveU, ruptureU, master)
  // u_p3 = (masterOut, ruptureFlash, echoFlash, pinchFlash)
  // =========================================================================
  if (u_mode == 0) {
    float CX = u_p0.x, CY = u_p0.y, ehR = u_p0.z, outerR = u_p0.w;
    float spinRate = u_p1.x, isRuptured = u_p1.y, ruptureBlend = u_p1.z, ringBreak = u_p1.w;
    float photonAng = u_p2.x, dissolveU = u_p2.y, ruptureU = u_p2.z, master = u_p2.w;
    float masterOut = u_p3.x, ruptureFlash = u_p3.y, echoFlash = u_p3.z, pinchFlash = u_p3.w;

    float dx = x - CX;
    float dy = (y - CY) * 1.08;
    float r2 = dx * dx + dy * dy;
    float outerLimit = outerR * 1.10;
    if (r2 > outerLimit * outerLimit) discard;

    float fastCoreR = ehR * 0.72;
    if (r2 < fastCoreR * fastCoreR && dissolveU < 0.25) {
      fragColor = vec4(u_D[0].rgb, 1.0);
      return;
    }

    float r = sqrt(r2);
    float ang = atan(dy, dx);
    float rupSign = isRuptured > 0.5 ? 1.0 : -1.0;
    float swirlTwist = ang + rupSign * (22.0 / (r + 11.0)) - t * spinRate * (0.45 + 0.55 * (1.0 - clamp(r / outerR, 0.0, 1.0)));
    float sampleX = cos(swirlTwist) * r;
    float sampleY = sin(swirlTwist) * r;

    float turb = darkShearNoise(sampleX, sampleY, t, u_seed + 17, 0.075, isRuptured > 0.5 ? -36.0 : 30.0, isRuptured > 0.5 ? -20.0 : 16.0);
    float spiralArms = sin(ang * 3.0 + r * 0.125 - t * 8.4 + turb * 2.6) * 0.5 + 0.5;
    float spiralRidge = spiralArms * spiralArms;

    float dissolveMask = dissolveU > 0.01
      ? 1.0 - smoothstep(0.08, 0.84, dissolveU * 1.28 - turb * 0.62 - spiralRidge * 0.25)
      : 1.0;
    if (dissolveMask <= 0.04) discard;

    float ehWarped = ehR * (0.86 + 0.26 * turb);
    if (r < ehWarped && dissolveU < 0.72) {
      float coreRatio = r / max(1.0, ehWarped);
      if (coreRatio < 0.74) {
        fragColor = vec4(u_D[0].rgb, 1.0);
        return;
      }
      float rimT = (coreRatio - 0.74) / 0.26;
      float doppler = pow(0.5 + 0.5 * cos(ang - photonAng + turb * 1.4), 1.8);
      float rimEnergy = clamp(rimT * rimT * (0.28 + 0.52 * turb) * (0.35 + 0.85 * doppler) * (0.95 + 0.25 * ruptureFlash + 0.20 * pinchFlash), 0.04, 1.02);
      fragColor = vec4(writeDarkColor(darkEnergyIndex(rimEnergy), 0.50 * masterOut, u_D), 1.0);
      return;
    }

    float ringDist = abs(r - ehWarped);
    float ringThick = mix(2.2, 3.6, ruptureFlash + pinchFlash * 0.5) * (1.0 - ringBreak * 0.45);
    if (ringDist < ringThick && ehR > 2.2) {
      float ringQ = 1.0 - ringDist / max(0.5, ringThick);
      float doppler = pow(0.5 + 0.5 * cos(ang - photonAng + turb * 1.3), 2.1);
      float photonEnergy = clamp(
        ringQ * (0.45 + 0.52 * turb) * doppler * (1.05 + 0.30 * ruptureFlash + 0.22 * pinchFlash) * (1.0 - ringBreak * 0.42),
        0.0, 1.04
      );
      if (photonEnergy > 0.26) {
        fragColor = vec4(writeDarkColor(darkEnergyIndex(photonEnergy), 0.58 * masterOut, u_D), 1.0);
        return;
      }
    }

    float invOuterSpan = 1.0 / max(4.0, outerR - ehR * 0.85);
    float radialNorm = clamp((r - ehWarped * 0.85) * invOuterSpan, 0.0, 1.3);
    float edgePush = (turb - 0.45) * 0.52 + (spiralRidge - 0.36) * 0.48 * ruptureBlend;
    float density = clamp((1.02 - radialNorm + edgePush) * dissolveMask, 0.0, 1.1);
    if (density <= 0.14) discard;

    float ridgeVein = smoothstep(0.72, 0.95, turb) * (0.42 + 0.58 * spiralRidge);
    float shockWave = isRuptured > 0.5
      ? exp(-pow((radialNorm - clamp(ruptureU * 1.42, 0.0, 1.15)) / 0.13, 2.0)) * (1.0 - ruptureU * 0.68)
      : 0.0;
    float voidPocket = smoothstep(0.20, 0.52, 1.0 - turb) * clamp(1.0 - radialNorm * 0.80, 0.0, 1.0);

    float energy;
    if (voidPocket > 0.50 && shockWave < 0.26 && ridgeVein < 0.30) {
      energy = mix(0.02, 0.19, turb * density);
    } else {
      energy = clamp(
        density * (0.12 + 0.32 * turb) +
        ridgeVein * (0.44 + 0.22 * ruptureFlash + 0.14 * echoFlash) +
        shockWave * 0.44 +
        spiralRidge * 0.14 * ruptureBlend,
        0.03, 0.96
      );
    }
    float cooled = energy * (1.0 - smoothstep(0.72, 1.10, radialNorm) * 0.48) * master;
    if (cooled < 0.035) discard;
    fragColor = vec4(writeDarkColor(darkEnergyIndex(cooled), 0.42 * masterOut, u_D), 1.0);
    return;
  }

  // =========================================================================
  // MODE 1: drawSpatialTear (umbral-rend) & drawCutTear (hit-void-rend)
  // u_p0 = (ax, ay, bx, by)
  // u_p1 = (halfOpen, open01, energy01, isHitCut)
  // =========================================================================
  if (u_mode == 1) {
    vec2 a = u_p0.xy, b = u_p0.zw;
    float halfOpen = u_p1.x, open01 = u_p1.y, energy01 = u_p1.z;
    bool isHit = u_p1.w > 0.5;
    vec2 d = b - a;
    float len = max(1.0, length(d));
    vec2 udir = d / len;
    vec2 nrm = vec2(-udir.y, udir.x);
    vec2 rel = p - a;
    float rawPerp = dot(rel, nrm);
    float maxReach = isHit ? (halfOpen + 8.5) : (halfOpen + 12.5);
    if (abs(rawPerp) > maxReach) discard;
    float along = dot(rel, udir);
    float padEnd = isHit ? 1.0 : 2.0;
    if (along < -padEnd || along > len + padEnd) discard;
    float u = clamp(along / len, 0.0, 1.0);
    float env = pow(max(0.0, sin(u * 3.14159265)), isHit ? 0.76 : 0.80);
    float fSeed = float(u_seed);
    float jag = isHit
      ? sin(u * 14.0 + fSeed) * 1.4 * env
      : (sin(u * 13.5 + fSeed) * 2.4 + sin(u * 27.0 - fSeed * 1.7 + t * 3.5) * 1.0) * env;
    float absP = abs(rawPerp - jag);

    float coreW = halfOpen * env;
    float smokeW = isHit
      ? (3.2 + 4.8 * env)
      : ((4.5 + 7.5 * env) * (0.65 + 0.35 * open01));
    if (absP > coreW + smokeW) discard;

    float turb = isHit
      ? darkShearNoise(x, y, t, u_seed + 17, 0.12, -24.0 * udir.x, -24.0 * udir.y)
      : darkShearNoise(x, y, t, u_seed + 41, 0.095, -28.0 * udir.x, -28.0 * udir.y);
    float totalW = coreW + smokeW * (0.45 + (isHit ? 0.80 : 0.85) * turb);
    if (absP > totalW) discard;

    float norm = absP / max(0.8, totalW);
    float coreGate = (isHit ? 0.36 : 0.42) * (coreW / max(1.0, totalW)) + (isHit ? 0.12 : 0.14);
    if (norm < coreGate && turb < (isHit ? 0.65 : 0.68)) {
      fragColor = vec4((!isHit && turb > 0.52) ? u_D[1].rgb : u_D[0].rgb, 1.0);
      return;
    }

    float innerBand = exp(-pow((norm - 0.38) / 0.24, 2.0));
    float outerCool = isHit
      ? clamp(1.0 - smoothstep(0.54, 0.98, norm) * 0.84, 0.08, 1.0)
      : clamp(1.0 - smoothstep(0.55, 0.98, norm) * 0.82, 0.10, 1.0);
    float e = isHit
      ? clamp((innerBand * (0.62 + 0.40 * turb) + (1.0 - norm) * 0.26 * turb) * outerCool * energy01, 0.04, 1.00)
      : clamp((innerBand * (0.58 + 0.48 * turb) * (0.75 + 0.25 * env) + (1.0 - norm) * 0.28 * turb) * outerCool * energy01, 0.03, 1.00);
    fragColor = vec4(writeDarkColor(darkEnergyIndex(e), (isHit ? 0.50 : 0.48) * energy01, u_D), 1.0);
    return;
  }

  // =========================================================================
  // MODE 2: eclipse-judgment Overhead Total Eclipse + Coronal Plumes
  // u_p0 = (SUN_Y, sunR, coronaR, moonShift)
  // u_p1 = (diamondAng, sunFade, totalityFlash, 0)
  // =========================================================================
  if (u_mode == 2) {
    float SUN_Y = u_p0.x, sunR = u_p0.y, coronaR = u_p0.z, moonShift = u_p0.w;
    float diamondAng = u_p1.x, sunFade = u_p1.y, totalityFlash = u_p1.z;
    float dx = x, dy = y - SUN_Y;
    float r2 = dx * dx + dy * dy;
    if (r2 > coronaR * coronaR) discard;

    float r = sqrt(r2);
    float ang = atan(dy, dx);
    float turb = darkShearNoise(x, y, t, u_seed + 19, 0.095, 0.0, -24.0);

    float mdx = dx - moonShift;
    float mdy = dy + moonShift * 0.30;
    float mr = length(vec2(mdx, mdy));
    float moonR = sunR * (0.94 + 0.08 * turb);
    if (mr < moonR) {
      float edgeRatio = mr / max(1.0, moonR);
      fragColor = vec4(edgeRatio < 0.72 ? u_D[0].rgb : (edgeRatio < 0.90 ? u_D[1].rgb : u_D[2].rgb), 1.0);
      return;
    }

    float distOut = r - sunR * 0.88;
    if (distOut < 0.0) {
      float e = clamp((0.62 + 0.34 * turb + 0.22 * totalityFlash) * sunFade, 0.1, 1.0);
      fragColor = vec4(writeDarkColor(darkEnergyIndex(e), 0.50 * sunFade, u_D), 1.0);
      return;
    }
    float plume = pow(0.5 + 0.5 * sin(ang * 5.0 - t * 3.2 + turb * 2.5), 1.8);
    float reach = (6.0 + 13.0 * plume + 5.0 * totalityFlash) * sunFade;
    float q = 1.0 - distOut / max(1.5, reach);
    if (q <= 0.08) discard;

    float diamond = exp(-pow(sin((ang - diamondAng) * 0.5) * 3.0, 2.0)) * (0.34 + 0.36 * totalityFlash);
    float e = clamp((q * q * (0.28 + 0.44 * turb) + diamond * q * 0.65) * sunFade, 0.04, 1.02);
    fragColor = vec4(writeDarkColor(darkEnergyIndex(e), 0.48 * sunFade, u_D), 1.0);
    return;
  }

  // =========================================================================
  // MODE 3: eclipse-judgment Roaring Descending Abyssal Judgment Column
  // u_p0 = (beamTop, beamBot, halfW, beamGrow)
  // u_p1 = (beamFade, impactFlash, FLOOR_Y, 0)
  // =========================================================================
  if (u_mode == 3) {
    float beamTop = u_p0.x, beamBot = u_p0.y, halfW = u_p0.z, beamGrow = u_p0.w;
    float beamFade = u_p1.x, impactFlash = u_p1.y, FLOOR_Y = u_p1.z;
    if (y < beamTop || y > beamBot + 4.0) discard;
    float v = clamp((y - beamTop) / max(8.0, beamBot - beamTop), 0.0, 1.0);
    float sway = sin(v * 4.5 - t * 11.5) * 2.4 * sin(v * 3.14159265);
    float dx = x - sway;
    float flare = 1.0 + 0.72 * exp(-max(0.0, 1.0 - v) * 8.2) * beamGrow;
    float localW = halfW * flare * (0.86 + 0.20 * sin(v * 3.14159265));
    float rNorm = abs(dx) / max(2.0, localW);
    if (rNorm > 1.68) discard;

    float turb = darkShearNoise(dx * 0.92, y * 0.68, t, u_seed + 73, 0.082, 0.0, -185.0);
    float edgePush = (turb - 0.44) * 0.78;
    float density = clamp((1.06 - rNorm + edgePush) * beamFade, 0.0, 1.12);
    if (density <= 0.14) discard;

    float endFeather = smoothstep(0.0, 0.08, v) * (y > FLOOR_Y + 1.0 ? clamp(1.0 - (y - FLOOR_Y) / 7.0, 0.0, 1.0) : 1.0);
    if (endFeather <= 0.05) discard;

    float helix1 = pow(0.5 + 0.5 * sin(v * 11.5 - t * 19.0 + dx * 0.18), 4.5);
    float helix2 = pow(0.5 + 0.5 * cos(v * 8.2 - t * 15.5 - dx * 0.16 + 1.1), 4.5);
    float innerMask = clamp(1.0 - rNorm * 1.15, 0.0, 1.0);
    float vein = (helix1 * 0.54 + helix2 * 0.36) * innerMask * (0.55 + 0.55 * turb);

    float outerCool = clamp(1.0 - smoothstep(0.52, 1.15, rNorm) * 0.78, 0.12, 1.0);
    float voidPocket = smoothstep(0.24, 0.58, 1.0 - turb) * innerMask;

    float e;
    if (voidPocket > 0.42 && vein < 0.26) {
      e = mix(0.01, 0.16, turb * density);
    } else {
      e = clamp(
        (density * (0.14 + 0.30 * turb) + vein * (0.76 + 0.30 * impactFlash) + impactFlash * 0.18 * v * innerMask) * outerCool * endFeather,
        0.02, 1.02
      );
    }
    fragColor = vec4(writeDarkColor(darkEnergyIndex(e), 0.50 * beamFade, u_D), 1.0);
    return;
  }

  // =========================================================================
  // MODE 4: nightfall-vortex Hollow-Eyed Dark-Velvet Cyclone Funnel Core
  // u_p0 = (funnelH, coreFade, swaySeed, 0)
  // =========================================================================
  if (u_mode == 4) {
    float funnelH = u_p0.x, coreFade = u_p0.y, swaySeed = u_p0.z;
    float v = clamp(-y / max(16.0, funnelH), 0.0, 1.05);
    float swayX = sin(v * 3.4 - t * 6.5 + swaySeed) * (4.5 + 5.5 * v);
    float dx = x - swayX;
    float maxR = mix(15.0, 48.0, pow(max(0.0, v), 0.78));
    float ax = abs(dx);
    if (ax > maxR * 1.18) discard;

    float rNorm = ax / max(4.0, maxR);
    float turb = darkShearNoise(dx * 0.85, y * 0.80, t, u_seed + 41, 0.072, -62.0, 48.0);
    float spiralBand = sin(v * 14.0 - t * 13.5 + dx * 0.12 + turb * 2.4) * 0.5 + 0.5;
    float bandMask = smoothstep(0.28, 0.82, spiralBand) * (1.0 - smoothstep(0.84, 1.12, rNorm + (0.45 - turb) * 0.42));
    if (bandMask <= 0.08) discard;

    float capMask = smoothstep(0.0, 0.14, v) * (1.0 - smoothstep(0.82, 1.05, v));
    float density = bandMask * capMask * coreFade;
    if (density <= 0.10) discard;

    float edgeBoost = smoothstep(0.42, 0.92, rNorm) * smoothstep(0.68, 0.94, turb);
    float e = clamp(density * (0.14 + 0.30 * turb) + edgeBoost * 0.54 * coreFade, 0.02, 0.94);
    fragColor = vec4(writeDarkColor(darkEnergyIndex(e), 0.40 * coreFade, u_D), 1.0);
    return;
  }

  // =========================================================================
  // MODE 5: cataclysm-lance Swirling Shadow Charge Core
  // u_p0 = (START_X, 0, rCore, chFade)
  // =========================================================================
  if (u_mode == 5) {
    float START_X = u_p0.x, rCore = u_p0.z, chFade = u_p0.w;
    float d = length(vec2(x - START_X, y));
    if (d > rCore + 3.0) discard;
    float turb = darkShearNoise(x, y, t, u_seed + 11, 0.16, 40.0, 0.0);
    float q = clamp(1.0 - d / (rCore * (0.75 + 0.45 * turb)), 0.0, 1.0);
    if (q <= 0.06) discard;
    float e = q > 0.70 ? mix(0.65, 0.98, (q - 0.70) / 0.30) : q * (0.28 + 0.42 * turb);
    fragColor = vec4(writeDarkColor(darkEnergyIndex(e * chFade), 0.46 * chFade, u_D), 1.0);
    return;
  }

  // =========================================================================
  // MODE 6: cataclysm-lance Horizontal Turbulent Abyssal Spearhead
  // u_p0 = (headX, tailX, maxHalfH, lanceFade)
  // =========================================================================
  if (u_mode == 6) {
    float headX = u_p0.x, tailX = u_p0.y, maxHalfH = u_p0.z, lanceFade = u_p0.w;
    if (x > headX + 1.0 || x < tailX) discard;
    float u = clamp((headX - x) / max(8.0, headX - tailX), 0.0, 1.0);
    float profile = u < 0.20
      ? pow(max(0.0, u / 0.20), 0.68)
      : pow(clamp(1.0 - (u - 0.20) / 0.80, 0.0, 1.0), 0.74);
    float localH = maxHalfH * profile;
    float ay = abs(y);
    if (ay > localH + 6.5) discard;

    float turb = darkShearNoise(x * 0.85, y * 1.12, t, u_seed + 29, 0.085, 200.0, 0.0);
    float raggedH = localH * (0.72 + 0.56 * turb);
    if (ay > raggedH) discard;

    float tailShred = u > 0.52 ? 1.0 - smoothstep(0.52, 1.0, u + (0.48 - turb) * 0.38) : 1.0;
    if (tailShred <= 0.06) discard;

    float yNorm = ay / max(1.2, raggedH);
    float outerCool = clamp(1.0 - smoothstep(0.45, 0.96, yNorm) * 0.82, 0.10, 1.0);
    float tipFire = exp(-u * 5.2) * (1.0 - yNorm * 0.75);
    float innerVein = exp(-yNorm * yNorm * 4.5) * smoothstep(0.45, 0.88, turb) * (1.0 - u * 0.55);
    float voidPocket = smoothstep(0.28, 0.60, 1.0 - turb) * (1.0 - yNorm) * smoothstep(0.10, 0.30, u);

    float e;
    if (voidPocket > 0.36 && tipFire < 0.30) {
      e = mix(0.01, 0.16, turb);
    } else {
      e = clamp(((1.0 - yNorm) * (0.18 + 0.36 * turb) + tipFire * 0.78 + innerVein * 0.64) * outerCool * tailShred * lanceFade, 0.03, 1.04);
    }
    fragColor = vec4(writeDarkColor(darkEnergyIndex(e), 0.52 * lanceFade, u_D), 1.0);
    return;
  }

  // =========================================================================
  // MODE 7: Radial Turbulent Void Core Burst
  // (cataclysm-lance puncture burst, hit-black-flash core, hit-gravity-pinch core)
  // u_p0 = (cx, dxScale, rCore, padAdd)
  // u_p1 = (freq, vx, coreNormCut, coreTurbCut)
  // u_p2 = (turbBase, turbScale, bandCenter, bandBase)
  // u_p3 = (bandExtra, outerStart, fade, emitBase)
  // =========================================================================
  if (u_mode == 7) {
    float cx = u_p0.x, dxScale = u_p0.y, rCore = u_p0.z, padAdd = u_p0.w;
    float freq = u_p1.x, vx = u_p1.y, coreNormCut = u_p1.z, coreTurbCut = u_p1.w;
    float turbBase = u_p2.x, turbScale = u_p2.y, bandCenter = u_p2.z, bandBase = u_p2.w;
    float bandExtra = u_p3.x, outerStart = u_p3.y, fade = u_p3.z, emitBase = u_p3.w;

    float r = length(vec2((x - cx) * dxScale, y));
    if (r > rCore + padAdd + 4.5) discard;
    float turb = darkShearNoise(x, y, t, u_seed, freq, vx, 0.0);
    float totalR = rCore * (turbBase + turbScale * turb) + padAdd;
    if (r >= totalR) discard;
    float norm = r / max(1.5, totalR);
    if (norm < coreNormCut && turb < coreTurbCut) {
      fragColor = vec4(u_D[0].rgb, 1.0);
      return;
    }
    float innerBand = exp(-pow((norm - bandCenter) / 0.22, 2.0));
    float outerCool = clamp(1.0 - smoothstep(outerStart, 0.98, norm) * 0.85, 0.08, 1.0);
    float bandMul = bandExtra >= 0.0 ? (bandBase + bandExtra) : (bandBase + 0.45 * turb);
    float e = clamp((innerBand * bandMul + (1.0 - norm) * 0.28 * turb) * outerCool * fade, 0.03, 1.04);
    fragColor = vec4(writeDarkColor(darkEnergyIndex(e), emitBase * fade, u_D), 1.0);
    return;
  }

  // =========================================================================
  // MODE 8: hit-eclipse-flare Expanding Turbulent Void Corona Ring + Core
  // u_p0 = (ringR, innerHole, solidCoreR, ringThick)
  // u_p1 = (dopplerAng, breakU, slam, endFade)
  // =========================================================================
  if (u_mode == 8) {
    float ringR = u_p0.x, innerHole = u_p0.y, solidCoreR = u_p0.z, ringThick = u_p0.w;
    float dopplerAng = u_p1.x, breakU = u_p1.y, slam = u_p1.z, endFade = u_p1.w;

    float r2 = x * x + y * y;
    float maxR = ringR + 9.0;
    if (r2 > maxR * maxR) discard;

    if (solidCoreR > 2.0 && r2 < solidCoreR * solidCoreR * 0.80) {
      fragColor = vec4(u_D[0].rgb, 1.0);
      return;
    }

    float r = sqrt(r2);
    if (r < innerHole * 0.82 && r > solidCoreR) discard;

    float ang = atan(y, x);
    float sw = ang - t * 6.5;
    float turb = darkShearNoise(cos(sw) * r, sin(sw) * r, t, u_seed + 23, 0.11, 0.0, 0.0);

    float dist = abs(r - ringR);
    float localThick = ringThick * (0.65 + 0.75 * turb);
    if (dist > localThick) discard;

    float hole = breakU > 0.02 ? smoothstep(0.10, 0.86, breakU * 1.24 - turb * 0.72) : 0.0;
    if (hole > 0.82) discard;

    float q = (1.0 - dist / max(1.2, localThick)) * (1.0 - hole);
    float doppler = 0.38 + 0.72 * pow(0.5 + 0.5 * cos(ang - dopplerAng + turb * 1.3), 1.7);
    float edgeSoft = pow(clamp(q, 0.0, 1.0), 1.35);
    float voidFold = smoothstep(0.24, 0.56, 1.0 - turb) * smoothstep(0.25, 0.75, q);
    if (voidFold > 0.38 && doppler < 0.65) {
      fragColor = vec4(edgeSoft > 0.45 ? u_D[0].rgb : u_D[1].rgb, 1.0);
      return;
    }
    float e = clamp(edgeSoft * (0.28 + 0.72 * turb) * doppler * (0.98 + 0.35 * slam) * endFade, 0.03, 1.02);
    fragColor = vec4(writeDarkColor(darkEnergyIndex(e), 0.50 * endFade, u_D), 1.0);
    return;
  }

  // =========================================================================
  // MODE 9: shadow-needle-pierce Razor-Thin Obsidian & Royal-Violet Shadow Needle
  // u_p0 = (tipX, tipY, ux, uy)
  // u_p1 = (len, halfW, fade, 0)
  // =========================================================================
  if (u_mode == 9) {
    vec2 tip = u_p0.xy;
    vec2 udir = u_p0.zw;
    vec2 nrm = vec2(-udir.y, udir.x);
    float len = u_p1.x, halfW = u_p1.y, fade = u_p1.z;
    if (x < -84.0 || x > 83.0 || y < -92.0 || y > 36.0) discard;
    vec2 rel = p - tip;
    float along = dot(rel, udir); // -len .. 0
    if (along < -len - 0.5 || along > 0.5) discard;
    float u = clamp(1.0 + along / len, 0.0, 1.0);
    float prof = u < 0.68
      ? pow(max(0.0, u / 0.68), 0.72)
      : pow(max(0.0, 1.0 - (u - 0.68) / 0.32), 0.78);
    float hw = halfW * prof * (0.65 + 0.35 * fade);
    float perp = dot(rel, nrm);
    float absP = abs(perp);
    if (absP > hw + 0.65) discard;

    int idx;
    if (absP <= 0.60) {
      idx = u > 0.86 ? 8 : (u > 0.74 ? 7 : (u > 0.25 ? 0 : 2));
    } else {
      float q = absP / (hw + 0.5);
      if (perp > 0.0) {
        idx = q > 0.62 ? 6 : (u > 0.58 ? 5 : 3);
      } else {
        idx = q > 0.62 ? 3 : 1;
      }
    }
    fragColor = vec4(darkColorAt(idx, u_D), 1.0);
    return;
  }

  discard;
}`,
};

// ============================================================================
// Dark GPU Resource Pool & Batcher
// ============================================================================
const MAX_RIBBONS = 1024;
const MAX_BOLTS = 512;
const MAX_SHARDS = 128;

function getDarkGpu(st, passes) {
  let res = st.customRes.darkGpu;
  if (res) return res;
  const { gl } = st;
  const progs = {
    haloFloor: passes.getOrCreateProgram(st, 'darkHaloFloor', BOX_VS, DARK_SHADERS.haloFloorFS),
    ribbon: passes.getOrCreateProgram(st, 'darkRibbon', DARK_SHADERS.ribbonVS, DARK_SHADERS.ribbonFS),
    bolt: passes.getOrCreateProgram(st, 'darkBolt', DARK_SHADERS.boltVS, DARK_SHADERS.boltFS),
    shard: passes.getOrCreateProgram(st, 'darkShard', DARK_SHADERS.shardVS, DARK_SHADERS.shardFS),
    field: passes.getOrCreateProgram(st, 'darkField', BOX_VS, DARK_SHADERS.darkFieldFS),
  };

  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);

  const makeInst = (maxCount, floatsPer, sizes) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const data = new Float32Array(maxCount * floatsPer);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    const stride = floatsPer * 4;
    let off = 0;
    for (let i = 0; i < sizes.length; i++) {
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(i + 1, sizes[i], gl.FLOAT, false, stride, off);
      gl.vertexAttribDivisor(i + 1, 1);
      off += sizes[i] * 4;
    }
    gl.bindVertexArray(null);
    return { vao, buf, data, maxCount, floatsPer };
  };

  res = {
    progs,
    quadBuf,
    ribbonInst: makeInst(MAX_RIBBONS, 12, [4, 4, 4]),
    boltInst: makeInst(MAX_BOLTS, 8, [4, 4]),
    shardInst: makeInst(MAX_SHARDS, 8, [4, 4]),
  };
  st.customRes.darkGpu = res;
  return res;
}

class DarkBatch {
  constructor(st, passes, originX, originY, ramp, flipX = 1, clip = [-112, 112, -180, 68]) {
    this.st = st;
    this.gl = st.gl;
    this.passes = passes;
    this.gpu = getDarkGpu(st, passes);
    this.ox = Math.round(originX);
    this.oy = Math.round(originY);
    this.ramp = ramp;
    this.flipX = flipX < 0 ? -1 : 1;
    this.clip = clip;
    this.draw2d = new GpuDraw2D(st, passes, this.ox, this.oy, [-240, 240, -240, 120]);
    this.ribbonCount = 0;
    this.boltCount = 0;
    this.shardCount = 0;
  }

  _boxFromLocal(x0, y0, x1, y1) {
    const sx0 = this.ox + x0 * this.flipX;
    const sx1 = this.ox + x1 * this.flipX;
    return [
      clamp(Math.floor(Math.min(sx0, sx1)) - 1, 0, 480),
      clamp(Math.floor(this.oy + y0) - 1, 0, 270),
      clamp(Math.ceil(Math.max(sx0, sx1)) + 1, 0, 480),
      clamp(Math.ceil(this.oy + y1) + 1, 0, 270),
    ];
  }

  _drawBox(progObj, x0, y0, x1, y1, additive = false) {
    const [bx0, by0, bx1, by1] = this._boxFromLocal(x0, y0, x1, y1);
    if (bx1 <= bx0 || by1 <= by0) return;
    const { gl, st } = this;
    if (additive) gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    else gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform4f(progObj.u.u_box, bx0, by0, bx1, by1);
    gl.bindVertexArray(st.quadVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);
  }

  line(x0, y0, x1, y1, col, halfThick = 0.56) {
    this.draw2d.addLine(x0 * this.flipX, y0, x1 * this.flipX, y1, col, halfThick);
  }

  px(x, y, col) {
    this.draw2d.addPx(x * this.flipX, y, col);
  }

  glow(x, y, radius, col, k) {
    this.draw2d.addGlow(x * this.flipX, y, radius, col, k);
  }

  glowLine(x0, y0, x1, y1, radius, col, k) {
    if (k <= 0.004 || radius < 1) return;
    const dist = Math.hypot(x1 - x0, y1 - y0);
    const step = Math.max(4, radius * 0.65);
    const n = Math.max(1, Math.min(8, Math.ceil(dist / step)));
    const perK = k / Math.max(1, n * 0.52);
    for (let i = 0; i <= n; i++) {
      const f = n > 0 ? i / n : 0.5;
      this.glow(lerp(x0, x1, f), lerp(y0, y1, f), radius, col, perK);
    }
  }

  drawHollowAbyssHalo(cx, cy, holeR, outerR, intensity) {
    if (intensity <= 0.01 || outerR <= holeR + 2) return;
    const { gl, gpu, ramp } = this;
    const p = gpu.progs.haloFloor;
    gl.useProgram(p.prog);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform1f(p.u.u_flipX, this.flipX);
    gl.uniform4f(p.u.u_geom, cx, cy, holeR, outerR);
    gl.uniform4f(p.u.u_params, intensity, 0, 0, 0);
    gl.uniform3fv(p.u.u_glowAbyss, ramp.glowAbyss);
    gl.uniform3fv(p.u.u_glowVein, ramp.glowVein);
    gl.uniform3fv(p.u.u_glowFlare, ramp.glowFlare);
    this._drawBox(p, cx - outerR, cy - outerR * 0.96, cx + outerR, cy + outerR * 0.96, true);
  }

  drawAbyssFloorGlow(cx, cy, rx, ry, intensity) {
    if (intensity <= 0.008 || rx < 3 || ry < 2) return;
    const { gl, gpu, ramp } = this;
    const p = gpu.progs.haloFloor;
    gl.useProgram(p.prog);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform1f(p.u.u_flipX, this.flipX);
    gl.uniform4f(p.u.u_geom, cx, cy, rx, ry);
    gl.uniform4f(p.u.u_params, intensity, 1, 0, 0);
    gl.uniform3fv(p.u.u_glowAbyss, ramp.glowAbyss);
    gl.uniform3fv(p.u.u_glowVein, ramp.glowVein);
    gl.uniform3fv(p.u.u_glowFlare, ramp.glowFlare);
    this._drawBox(p, cx - rx, cy - ry, cx + rx, cy + ry, true);
  }

  drawField(mode, x0, y0, x1, y1, t, seed, p0, p1 = [0, 0, 0, 0], p2 = [0, 0, 0, 0], p3 = [0, 0, 0, 0]) {
    const { gl, gpu, ramp } = this;
    const p = gpu.progs.field;
    gl.useProgram(p.prog);
    gl.uniform1i(p.u.u_mode, mode);
    gl.uniform1i(p.u.u_seed, seed | 0);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform1f(p.u.u_flipX, this.flipX);
    gl.uniform1f(p.u.u_time, t);
    gl.uniform4f(p.u.u_p0, p0[0], p0[1], p0[2], p0[3]);
    gl.uniform4f(p.u.u_p1, p1[0], p1[1], p1[2], p1[3]);
    gl.uniform4f(p.u.u_p2, p2[0], p2[1], p2[2], p2[3]);
    gl.uniform4f(p.u.u_p3, p3[0], p3[1], p3[2], p3[3]);
    gl.uniform4fv(p.u.u_D, ramp.dFlat);
    this._drawBox(p, x0, y0, x1, y1, false);
  }

  addVoidRibbon(pts, maxHalfW, energy01, invertEdge = false, glowScale = 0.22) {
    if (pts.length < 2 || energy01 <= 0.03 || maxHalfW < 0.45) return;
    const segs = pts.length - 1;
    const inst = this.gpu.ribbonInst;
    for (let i = 0; i < segs; i++) {
      const [x0, y0] = pts[i];
      const [x1, y1] = pts[i + 1];
      if (Math.hypot(x1 - x0, y1 - y0) < 0.2) continue;
      if (this.ribbonCount >= inst.maxCount) this.flushRibbons();
      const u0 = i / segs;
      const u1 = (i + 1) / segs;
      const prof0 = Math.pow(Math.max(0, Math.sin(u0 * Math.PI)), 0.76) * (1.10 - 0.34 * u0);
      const prof1 = Math.pow(Math.max(0, Math.sin(u1 * Math.PI)), 0.76) * (1.10 - 0.34 * u1);
      const hw0 = maxHalfW * prof0 * (0.45 + 0.55 * energy01);
      const hw1 = maxHalfW * prof1 * (0.45 + 0.55 * energy01);
      const b = this.ribbonCount * 12;
      const d = inst.data;
      d[b + 0] = x0; d[b + 1] = y0; d[b + 2] = x1; d[b + 3] = y1;
      d[b + 4] = hw0; d[b + 5] = hw1; d[b + 6] = u0; d[b + 7] = u1;
      d[b + 8] = energy01; d[b + 9] = invertEdge ? 1 : 0; d[b + 10] = 0; d[b + 11] = 0;
      this.ribbonCount++;
    }
    if (glowScale > 0.01) {
      const [mx, my] = pts[Math.floor(pts.length * 0.28)];
      this.glow(mx, my, maxHalfW * 3.0 + 6, this.ramp.glowVein, glowScale * energy01);
    }
  }

  addBlackFlashBolt(pts, grow01, energy01, maxWidth) {
    if (pts.length < 2 || grow01 <= 0.02 || energy01 <= 0.03) return;
    const totalSegs = pts.length - 1;
    const activeF = clamp(grow01, 0, 1) * totalSegs;
    const fullSegs = Math.floor(activeF);
    const rem = activeF - fullSegs;
    const inst = this.gpu.boltInst;
    const pushSeg = (ax, ay, bx, by, segIdx, uMid) => {
      const dist = Math.hypot(bx - ax, by - ay);
      if (dist < 0.2) return;
      const taper = Math.pow(clamp(1 - uMid * 0.80, 0.14, 1), 0.72) * (0.48 + 0.52 * energy01);
      const rBolt = maxWidth * taper;
      if (this.boltCount >= inst.maxCount) this.flushBolts();
      const b = this.boltCount * 8;
      const d = inst.data;
      d[b + 0] = ax; d[b + 1] = ay; d[b + 2] = bx; d[b + 3] = by;
      d[b + 4] = rBolt; d[b + 5] = segIdx; d[b + 6] = uMid; d[b + 7] = energy01;
      this.boltCount++;

      // Asymmetric dark-ink spark fleck off thicker bends
      const knot = Math.sin((segIdx + 0.5) * 5.2) * 0.5 + 0.5;
      if (rBolt > 1.35 && knot > 0.55) {
        const nx = -(by - ay) / dist, ny = (bx - ax) / dist;
        const sgn = segIdx % 2 === 0 ? 1 : -1;
        this.px((ax + bx) * 0.5 + nx * sgn * (rBolt + 1.0), (ay + by) * 0.5 + ny * sgn * (rBolt + 1.0), this.ramp.D[1]);
      }

      const rootDamp = smooth(0.05, 0.30, uMid);
      this.glowLine(ax, ay, bx, by, Math.max(3.5, rBolt * 2.5 + 3), this.ramp.glowFlare, 0.20 * energy01 * rootDamp * (1 - uMid * 0.35));
    };

    for (let i = 0; i < fullSegs; i++) {
      pushSeg(pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], i, (i + 0.5) / totalSegs);
    }
    if (rem > 0.02 && fullSegs < totalSegs) {
      const a = pts[fullSegs], b = pts[fullSegs + 1];
      pushSeg(a[0], a[1], lerp(a[0], b[0], rem), lerp(a[1], b[1], rem), fullSegs, (fullSegs + rem * 0.5) / totalSegs);
    }
  }

  addObsidianShard(x, y, ang, tumble, len, wid, life01) {
    if (life01 <= 0.04 || len < 2) return;
    const { D } = this.ramp;
    const L = len * (0.50 + 0.50 * life01);
    const fAbs = Math.max(0.26, Math.abs(Math.cos(tumble)));
    const W = wid * fAbs * (0.55 + 0.45 * life01);
    const glint = Math.pow(Math.abs(Math.sin(tumble)), 3.2);

    const ux = Math.cos(ang), uy = Math.sin(ang);
    const nx = -uy, ny = ux;
    const x0 = x + ux * L * 0.68, y0 = y + uy * L * 0.68;
    const x1 = x - ux * L * 0.42 + nx * W, y1 = y - uy * L * 0.42 + ny * W;
    const x2 = x - ux * L * 0.30 - nx * W * 0.75, y2 = y - uy * L * 0.30 - ny * W * 0.75;

    const area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
    if (Math.abs(area) < 0.25) {
      this.line(x0, y0, x1, y1, glint > 0.45 ? D[6] : D[3]);
      if (glint > 0.50) this.glow(x, y, 4.2, this.ramp.glowFlare, 0.28 * glint * life01);
      return;
    }

    const inst = this.gpu.shardInst;
    if (this.shardCount >= inst.maxCount) this.flushShards();
    const b = this.shardCount * 8;
    const d = inst.data;
    d[b + 0] = x0; d[b + 1] = y0; d[b + 2] = x1; d[b + 3] = y1;
    d[b + 4] = x2; d[b + 5] = y2; d[b + 6] = life01; d[b + 7] = glint;
    this.shardCount++;

    if (glint > 0.50) {
      this.glow(x, y, L * 0.90 + 2.8, this.ramp.glowFlare, 0.26 * glint * life01);
    }
  }

  addVoidSpark(x, y, vx, vy, energy, size, isDarkCore, twinkle = 1) {
    if (energy <= 0.04 || twinkle <= 0.12) return;
    const { D } = this.ramp;
    const inten = clamp(energy * twinkle, 0, 1);
    const sp = Math.hypot(vx, vy);

    if (isDarkCore && size >= 1.5) {
      this.px(x, y, D[0]);
      this.px(x - 1, y, D[2]);
      this.px(x + 1, y, inten > 0.55 ? D[5] : D[3]);
      this.px(x, y - 1, inten > 0.62 ? D[6] : D[4]);
      this.px(x, y + 1, D[1]);
      this.glow(x, y, 4.5 + size * 1.5, this.ramp.glowVein, 0.30 * inten);
      return;
    }

    if (sp > 32) {
      const len = clamp(sp * 0.030, 1.4, 5.8);
      const ux = vx / sp, uy = vy / sp;
      this.line(x - ux * len, y - uy * len, x, y, inten > 0.52 ? D[4] : D[2]);
    }
    const coreIdx = inten > 0.80 ? 8 : inten > 0.54 ? 6 : inten > 0.28 ? 5 : 3;
    this.px(x, y, D[coreIdx]);
    if (size > 1.75 && inten > 0.58) {
      this.px(x - 1, y, D[4]);
      this.px(x + 1, y, D[4]);
      this.px(x, y - 1, D[5]);
      this.px(x, y + 1, D[3]);
    }
    this.glow(x, y, 4.0 + size * 1.5, inten > 0.55 ? this.ramp.glowFlare : this.ramp.glowVein, 0.28 * inten);
  }

  addVoidCutSeam(x0, y0, x1, y1, maxW, jitter, seed, fade) {
    if (fade <= 0.04) return;
    const { D } = this.ramp;
    const dx = x1 - x0, dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 3) return;
    const nx = -dy / len, ny = dx / len;
    const R = rng(seed, 41);
    const segs = 10;
    const pts = [];
    for (let i = 0; i <= segs; i++) {
      const u = i / segs;
      const env = Math.sin(u * Math.PI);
      const k = (i === 0 || i === segs) ? 0 : R.range(-1, 1) * jitter * env;
      pts.push([lerp(x0, x1, u) + nx * k, lerp(y0, y1, u) + ny * k]);
    }
    for (let i = 0; i < segs; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[i + 1];
      const uMid = (i + 0.5) / segs;
      const env = Math.sin(uMid * Math.PI);
      const hw = maxW * env * fade;
      if (hw >= 1.6) {
        this.line(ax + nx * 2, ay + ny * 2, bx + nx * 2, by + ny * 2, D[3]);
        this.line(ax - nx * 2, ay - ny * 2, bx - nx * 2, by - ny * 2, D[1]);
      }
      if (hw >= 0.7) {
        this.line(ax + nx, ay + ny, bx + nx, by + ny, env > 0.55 ? D[6] : D[4]);
        this.line(ax - nx, ay - ny, bx - nx, by - ny, D[2]);
      }
      this.line(ax, ay, bx, by, D[0]);
      if (i % 3 === 1) {
        this.glow(ax, ay, 7.0, this.ramp.glowVein, 0.16 * env * fade);
      }
    }
  }

  flushRibbons() {
    if (!this.ribbonCount) return;
    const { gl, gpu, ramp } = this;
    const inst = gpu.ribbonInst;
    const p = gpu.progs.ribbon;
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(p.prog);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform1f(p.u.u_flipX, this.flipX);
    gl.uniform4fv(p.u.u_D, ramp.dFlat);
    gl.bindVertexArray(inst.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst.data.subarray(0, this.ribbonCount * 12));
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.ribbonCount);
    gl.bindVertexArray(null);
    this.ribbonCount = 0;
  }

  flushBolts() {
    if (!this.boltCount) return;
    const { gl, gpu, ramp } = this;
    const inst = gpu.boltInst;
    const p = gpu.progs.bolt;
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(p.prog);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform1f(p.u.u_flipX, this.flipX);
    gl.uniform4fv(p.u.u_D, ramp.dFlat);
    gl.bindVertexArray(inst.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst.data.subarray(0, this.boltCount * 8));
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.boltCount);
    gl.bindVertexArray(null);
    this.boltCount = 0;
  }

  flushShards() {
    if (!this.shardCount) return;
    const { gl, gpu, ramp } = this;
    const inst = gpu.shardInst;
    const p = gpu.progs.shard;
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(p.prog);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform1f(p.u.u_flipX, this.flipX);
    gl.uniform4fv(p.u.u_D, ramp.dFlat);
    gl.bindVertexArray(inst.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst.data.subarray(0, this.shardCount * 8));
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.shardCount);
    gl.bindVertexArray(null);
    this.shardCount = 0;
  }

  flushAll() {
    this.flushRibbons();
    this.flushBolts();
    this.flushShards();
    this.draw2d.flushAll();
  }
}

// ============================================================================
// SPELL 1: VOID COLLAPSE (2.65s)
// ============================================================================
function renderVoidCollapse(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam);
  const ramp = resolveDarkRamp(fx, 'abyssal');
  const { D } = ramp;
  const S = ((fx?.seed ?? 19) | 0) * 29;
  const pulse = darkPulse(t, S);

  const PINCH_T = 0.46, RUPTURE_T = 0.72, ECHO_T = 0.96, DISSOLVE_T = 1.54, END_T = 2.54;
  const CX = 0, CY = -26;
  const masterIn = smooth(0.0, 0.08, t);
  const masterOut = 1 - smooth(2.08, END_T, t);
  const master = masterIn * masterOut;
  if (master <= 0.006) return;

  const pinchU = seg(t, 0.0, PINCH_T);
  const stallU = seg(t, PINCH_T, RUPTURE_T);
  const ruptureU = seg(t, RUPTURE_T, DISSOLVE_T);
  const dissolveU = smooth(DISSOLVE_T, 2.40, t);

  const ruptureFlash = Math.exp(-Math.pow((t - (RUPTURE_T + 0.03)) / 0.09, 2));
  const echoFlash = Math.exp(-Math.pow((t - (ECHO_T + 0.03)) / 0.08, 2));
  const pinchFlash = Math.exp(-Math.pow((t - (PINCH_T + 0.02)) / 0.07, 2));

  let ehR;
  if (t < PINCH_T) ehR = lerp(5.0, 14.5, ease.outCubic(pinchU));
  else if (t < RUPTURE_T) ehR = lerp(14.5, 9.2, ease.inOutQuad(stallU)) + Math.sin(t * 48) * 0.55 * stallU;
  else ehR = lerp(9.2, 22.0, ease.outExpo(seg(t, RUPTURE_T, RUPTURE_T + 0.20))) * (1 - ease.inQuad(dissolveU));

  const batch = new DarkBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty - 11 + (fx?.oy ?? 0), ramp, fx?.flip ? -1 : 1);

  // 1. Floor glow & hollow abyss halo
  const floorInt =
    (0.20 * smooth(0.02, 0.35, t) + 0.34 * ruptureFlash + 0.18 * echoFlash + 0.18 * (1 - dissolveU) * smooth(RUPTURE_T, RUPTURE_T + 0.14, t)) *
    pulse * masterOut;
  const floorRx = lerp(30, 68, ease.outCubic(seg(t, 0.05, 1.05)));
  batch.drawAbyssFloorGlow(0, 12, floorRx, floorRx * 0.28, floorInt * 0.58);

  const auraR = lerp(34, 68, ease.outCubic(seg(t, 0.0, 0.92))) * (1 - dissolveU * 0.30);
  const auraInt = (0.30 * masterIn + 0.28 * ruptureFlash + 0.18 * echoFlash + 0.14 * pinchFlash) * (1 - dissolveU * 0.78) * pulse;
  batch.drawHollowAbyssHalo(CX, CY, Math.max(4, ehR * 0.94), Math.min(74, auraR), auraInt);

  // 2. Inward accretion ribbons
  if (t < RUPTURE_T + 0.12) {
    const drawFade = smooth(0.0, 0.09, t) * (1 - smooth(RUPTURE_T - 0.02, RUPTURE_T + 0.10, t));
    if (drawFade > 0.02) {
      const armCount = 7;
      for (let i = 0; i < armCount; i++) {
        const r = rng(S + 109, i);
        const aBase = (i / armCount) * TAU + r.range(-0.22, 0.22) + t * (2.6 + pinchU * 3.4);
        const startR = lerp(r.range(66, 90), r.range(24, 38), ease.inQuad(pinchU));
        const endR = Math.max(ehR * 1.02, lerp(22, 10, ease.inCubic(clamp(pinchU + stallU * 0.45, 0, 1))));
        const pts = [];
        const twist = r.range(1.05, 1.65) * (1 + stallU * 0.35);
        for (let s = 0; s <= 9; s++) {
          const u = s / 9;
          const rad = lerp(endR, startR, Math.pow(u, 0.88));
          const ang = aBase - twist * u;
          const wob = Math.sin(u * 5.2 - t * 12 + i * 1.7) * 2.2 * u;
          const px = CX + Math.cos(ang) * rad + Math.cos(ang + 1.57) * wob;
          const py = CY + Math.sin(ang) * rad * 0.84 + Math.sin(ang + 1.57) * wob;
          pts.push([clamp(px, -98, 98), clamp(py, -116, 56)]);
        }
        batch.addVoidRibbon(pts, lerp(1.9, 3.6, pinchU) * (1 - stallU * 0.22), drawFade * (0.65 + 0.35 * pinchU), i % 2 === 1, 0.16);
      }
      batch.flushRibbons();
    }
  }

  // 3. Core event horizon & spiral abyssal vortex field
  if (t < 2.46) {
    const outerR = t < RUPTURE_T
      ? lerp(17, 34, ease.outCubic(pinchU)) * (1 - 0.12 * stallU)
      : lerp(28, 60, ease.outCubic(seg(t, RUPTURE_T, RUPTURE_T + 0.40))) * (1 - 0.14 * dissolveU);
    const boxR = Math.ceil(Math.min(72, outerR + 8));
    batch.drawField(
      0,
      Math.max(-100, CX - boxR), Math.max(-118, CY - Math.ceil(boxR * 0.92)),
      Math.min(100, CX + boxR), Math.min(62, CY + Math.ceil(boxR * 0.92)),
      t, S,
      [CX, CY, ehR, outerR],
      [t < RUPTURE_T ? 3.8 : 5.4, t >= RUPTURE_T ? 1 : 0, smooth(RUPTURE_T - 0.03, RUPTURE_T + 0.14, t), smooth(RUPTURE_T + 0.12, DISSOLVE_T + 0.30, t)],
      [-0.68 + t * 2.1, dissolveU, ruptureU, master],
      [masterOut, ruptureFlash, echoFlash, pinchFlash]
    );
  }

  // 4. Tilted 3D gravitational lensing crescents
  if (t >= 0.14 && t < 1.98) {
    const lensEnv = smooth(0.14, 0.40, t) * (1 - smooth(1.22, 1.96, t));
    if (lensEnv > 0.02) {
      const expand = t < RUPTURE_T
        ? lerp(22, 34, pinchU) * (1 - 0.18 * stallU)
        : lerp(28, 86, ease.outCubic(seg(t, RUPTURE_T, 1.44)));
      const rx = Math.min(92, expand);
      const ry = rx * 0.27;
      const tilt = -0.25, cosT = Math.cos(tilt), sinT = Math.sin(tilt);
      const arcSpin = t * (t < RUPTURE_T ? 4.4 : 6.0);
      for (let c = 0; c < 2; c++) {
        const aStart = arcSpin + c * Math.PI + (c === 1 ? 0.42 : 0);
        const arcSpan = lerp(2.05, 1.40, smooth(RUPTURE_T, 1.75, t));
        const pts = [];
        for (let s = 0; s <= 16; s++) {
          const a = aStart + (s / 16) * arcSpan;
          const wob = noise2(Math.cos(a) * 1.8 + t * 2.2, Math.sin(a) * 1.8, S + 211 + c * 17) * 3.0;
          const lx = Math.cos(a) * (rx + wob);
          const ly = Math.sin(a) * (ry + wob * 0.35);
          pts.push([clamp(CX + lx * cosT - ly * sinT, -98, 98), clamp(CY + lx * sinT + ly * cosT, -116, 58)]);
        }
        batch.addVoidRibbon(pts, lerp(2.2, 3.4, ruptureFlash) * lensEnv, lensEnv * (0.68 + 0.28 * ruptureFlash), c === 1, 0.20);
      }
    }
  }

  // 5. Black-Flash dimensional fracture bolts
  if (t >= PINCH_T - 0.02 && t < 1.62) {
    const boltSpecs = [
      { born: 0.45, life: 0.36, ang: -2.68, len: 56, width: 2.0, jit: 8.5, fork: true },
      { born: 0.49, life: 0.32, ang: -0.26, len: 42, width: 1.7, jit: 6.5, fork: false },
      { born: 0.54, life: 0.34, ang: 1.18, len: 50, width: 1.9, jit: 7.5, fork: true },
      { born: 0.59, life: 0.28, ang: 2.38, len: 34, width: 1.6, jit: 5.5, fork: false },
      { born: 0.72, life: 0.54, ang: -2.86, len: 90, width: 3.1, jit: 11.5, fork: true },
      { born: 0.72, life: 0.52, ang: -1.62, len: 80, width: 2.8, jit: 10.0, fork: true },
      { born: 0.73, life: 0.56, ang: -0.52, len: 92, width: 3.2, jit: 12.0, fork: true },
      { born: 0.74, life: 0.48, ang: 0.38, len: 82, width: 2.7, jit: 9.5, fork: true },
      { born: 0.75, life: 0.46, ang: 1.56, len: 68, width: 2.6, jit: 8.5, fork: false },
      { born: 0.76, life: 0.50, ang: 2.52, len: 80, width: 2.9, jit: 10.5, fork: true },
      { born: 0.95, life: 0.46, ang: -2.14, len: 76, width: 2.5, jit: 9.5, fork: true },
      { born: 0.97, life: 0.44, ang: -0.08, len: 82, width: 2.6, jit: 10.0, fork: true },
      { born: 0.98, life: 0.42, ang: 0.98, len: 66, width: 2.3, jit: 8.5, fork: false },
      { born: 1.00, life: 0.42, ang: 2.94, len: 74, width: 2.4, jit: 9.0, fork: true },
    ];
    for (let i = 0; i < boltSpecs.length; i++) {
      const b = boltSpecs[i];
      const age = t - b.born;
      if (age < 0 || age > b.life) continue;
      const u = age / b.life;
      const grow = ease.outExpo(clamp(u / 0.15, 0, 1));
      const fade = 1 - smooth(0.36, 1.0, u);
      const startDist = Math.max(9, ehR * 1.02);
      const sx = CX + Math.cos(b.ang) * startDist;
      const sy = CY + Math.sin(b.ang) * startDist * 0.88;
      const ex = clamp(CX + Math.cos(b.ang) * b.len, -98, 98);
      const ey = clamp(CY + Math.sin(b.ang) * b.len * 0.84, -116, 58);
      const pts = buildRiftBolt(sx, sy, ex, ey, 8, b.jit, S + 313 + i * 23, t);
      batch.addBlackFlashBolt(pts, grow, fade, b.width);
      if (b.fork && u > 0.08 && pts.length > 5) {
        const fRoot = pts[4];
        const fAng = b.ang + (i % 2 === 0 ? 1 : -1) * 0.62;
        const fLen = b.len * 0.40;
        const fxP = clamp(fRoot[0] + Math.cos(fAng) * fLen, -98, 98);
        const fyP = clamp(fRoot[1] + Math.sin(fAng) * fLen * 0.84, -116, 58);
        const fPts = buildRiftBolt(fRoot[0], fRoot[1], fxP, fyP, 5, b.jit * 0.52, S + 509 + i * 19, t);
        batch.addBlackFlashBolt(fPts, ease.outExpo(clamp((u - 0.08) / 0.18, 0, 1)), fade * 0.82, b.width * 0.64);
      }
    }
  }

  // 6. Whipping outward abyssal ribbons
  if (t >= RUPTURE_T && t < 2.40) {
    const whipCount = 10;
    for (let i = 0; i < whipCount; i++) {
      const r = rng(S + 701, i);
      const born = (i < 6 ? RUPTURE_T : ECHO_T) + r.range(0.0, 0.14);
      const life = r.range(0.76, 1.24);
      const age = t - born;
      if (age < 0 || age > life) continue;
      const u = age / life;
      const fade = smooth(0, 0.10, u) * (1 - smooth(0.48, 1.0, u)) * masterOut;
      if (fade <= 0.02) continue;
      const baseAng = (i / whipCount) * TAU + r.range(-0.24, 0.24);
      const spin = r.sign() * r.range(1.6, 2.8);
      const headR = lerp(18, r.range(68, 92), ease.outCubic(u));
      const tailLag = lerp(16, 40, ease.outQuad(u));
      const pts = [];
      for (let s = 0; s <= 8; s++) {
        const q = s / 8;
        const rad = Math.max(ehR * 0.95, headR - tailLag * q);
        const a = baseAng + spin * (u * 0.85 - q * 0.36);
        const curl = Math.sin(q * 4.5 - age * 11 + i) * 3.4 * q;
        pts.push([
          clamp(CX + Math.cos(a) * rad + Math.cos(a + 1.57) * curl, -98, 98),
          clamp(CY + Math.sin(a) * rad * 0.84 + Math.sin(a + 1.57) * curl, -116, 58),
        ]);
      }
      batch.addVoidRibbon(pts, r.range(2.2, 3.8) * (1 - u * 0.45), fade, i % 2 === 0, 0.20);
    }
  }

  // 7. Spinning obsidian shards
  if (t >= RUPTURE_T) {
    const shardCount = 24;
    for (let i = 0; i < shardCount; i++) {
      const r = rng(S + 911, i);
      const born = (i < 15 ? RUPTURE_T : ECHO_T) + r.range(0.0, 0.12);
      const life = r.range(0.62, 1.26);
      const age = t - born;
      if (age < 0 || age > life) continue;
      const k = (1 - age / life) * masterOut;
      const ang = (i / shardCount) * TAU + r.range(-0.22, 0.22);
      const spd = r.range(68, 165);
      const travel = spd * (1 - Math.exp(-age * 2.6)) / 2.6;
      const curveAng = ang + age * 0.65 * r.sign();
      const px = CX + Math.cos(curveAng) * (14 + travel);
      const py = CY + Math.sin(curveAng) * (14 + travel) * 0.84 + 14 * age * age;
      if (px < -100 || px > 100 || py < -118 || py > 62) continue;
      batch.addObsidianShard(px, py, curveAng + age * r.sign() * r.range(6, 13), r.range(0, TAU) + age * r.range(9, 17), r.range(4.2, 9.0), r.range(1.4, 2.9), k);
    }
  }

  // 8. Inward sparks & outward dark-core motes
  if (t < RUPTURE_T + 0.08) {
    const inFade = smooth(0, 0.08, t) * (1 - smooth(RUPTURE_T - 0.04, RUPTURE_T + 0.08, t));
    for (let i = 0; i < 24; i++) {
      const r = rng(S + 1103, i);
      const a0 = r.range(0, TAU);
      const u = clamp((t + r.range(0, 0.22)) / (RUPTURE_T + 0.12), 0, 1);
      const rad = lerp(r.range(64, 94), Math.max(9, ehR), ease.inCubic(u));
      const ang = a0 + ease.inQuad(u) * 1.9;
      const px = CX + Math.cos(ang) * rad;
      const py = CY + Math.sin(ang) * rad * 0.84;
      if (px < -100 || px > 100 || py < -118 || py > 62) continue;
      batch.addVoidSpark(px, py, -Math.cos(ang) * 145 - Math.sin(ang) * 70, -Math.sin(ang) * 120 + Math.cos(ang) * 58, inFade * (0.45 + 0.55 * u), r.range(1.0, 1.7), i % 4 === 0, 1);
    }
  }
  if (t >= RUPTURE_T - 0.02) {
    for (let i = 0; i < 50; i++) {
      const r = rng(S + 1301, i);
      const born = (i < 32 ? RUPTURE_T : ECHO_T) + r.range(0.0, 0.34);
      const life = r.range(0.72, 1.46);
      const age = t - born;
      if (age < 0 || age > life) continue;
      const u = age / life;
      const env = smooth(0, 0.08, u) * (1 - smooth(0.55, 1.0, u)) * masterOut;
      if (env <= 0.03) continue;
      const ang0 = r.range(0, TAU);
      const spd = r.range(42, 148);
      const travel = spd * (1 - Math.exp(-age * 2.7)) / 2.7;
      const orbit = ang0 + age * r.sign() * r.range(0.8, 2.2);
      const px = CX + Math.cos(orbit) * (14 + travel) + Math.sin(age * 4 + i) * 3.5;
      const py = CY + Math.sin(orbit) * (14 + travel) * 0.84 - age * r.range(4, 18);
      if (px < -100 || px > 100 || py < -118 || py > 62) continue;
      const decay = Math.exp(-age * 2.7);
      const isDarkCore = i % 3 === 0;
      batch.addVoidSpark(px, py, Math.cos(orbit) * spd * decay, Math.sin(orbit) * spd * 0.84 * decay, env, isDarkCore ? r.range(1.6, 2.1) : r.range(1.0, 1.8), isDarkCore, 0.55 + 0.45 * Math.sin(t * 22 + i * 3.3));
    }
  }

  // 9. Anamorphic horizon glint
  const glintInt = Math.max(pinchFlash * 0.65, ruptureFlash * 1.0, echoFlash * 0.58);
  if (glintInt > 0.08) {
    const innerGap = Math.max(7, ehR * 0.94);
    const armX = innerGap + (22 + 34 * glintInt) * pulse;
    const armY = innerGap * 0.88 + (10 + 16 * glintInt) * pulse;
    batch.line(CX - armX, CY, CX - innerGap, CY, D[6]);
    batch.line(CX - lerp(innerGap, armX, 0.45), CY, CX - innerGap, CY, D[8]);
    batch.line(CX + innerGap, CY, CX + armX, CY, D[6]);
    batch.line(CX + innerGap, CY, CX + lerp(innerGap, armX, 0.45), CY, D[8]);
    batch.line(CX, CY - armY, CX, CY - innerGap * 0.88, D[6]);
    batch.line(CX, CY + innerGap * 0.88, CX, CY + armY, D[6]);
  }

  batch.flushAll();
}

// ============================================================================
// SPELL 2: UMBRAL REND (2.15s)
// ============================================================================
function renderUmbralRend(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam);
  const ramp = resolveDarkRamp(fx, 'abyssal');
  const { D } = ramp;
  const S = ((fx?.seed ?? 27) | 0) * 31;
  const pulse = darkPulse(t, S);

  const CUT1_T = 0.04, CUT2_T = 0.28, BREACH_T = 0.44, CLOSE_T = 1.24, END_T = 2.04;
  const CX = 0, CY = -16;
  const endOut = 1 - smooth(1.68, END_T, t);
  if (endOut <= 0.008) return;

  const cut1Flash = Math.exp(-Math.pow((t - (CUT1_T + 0.05)) / 0.075, 2));
  const cut2Flash = Math.exp(-Math.pow((t - (CUT2_T + 0.05)) / 0.08, 2));
  const breachPulse = Math.exp(-Math.pow((t - (BREACH_T + 0.04)) / 0.14, 2));
  const snapFlash = Math.exp(-Math.pow((t - (CLOSE_T + 0.42)) / 0.07, 2));

  const batch = new DarkBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty + (fx?.oy ?? 0), ramp, fx?.flip ? -1 : 1);

  // 1. Floor underglow
  const floorInt = (0.18 * smooth(0.06, 0.35, t) + 0.28 * cut2Flash + 0.20 * breachPulse) * endOut * pulse;
  batch.drawAbyssFloorGlow(0, 32, 64, 18, floorInt * 0.55);

  // 2. Whipping shadow shear waves
  const slashWaves = [
    { t0: CUT1_T, ang: -0.64, side: 1 },
    { t0: CUT2_T, ang: -2.44, side: -1 },
  ];
  for (const sw of slashWaves) {
    const age = t - sw.t0;
    if (age < 0 || age > 0.62) continue;
    const u = age / 0.62;
    const env = smooth(0, 0.08, u) * (1 - smooth(0.45, 1.0, u));
    const ux = Math.cos(sw.ang), uy = Math.sin(sw.ang);
    const nx = -uy * sw.side, ny = ux * sw.side;
    for (let w = 0; w < 2; w++) {
      const pts = [];
      const headU = ease.outExpo(clamp(u * (w === 0 ? 2.4 : 1.9), 0, 1));
      const tailU = ease.outCubic(clamp((u - 0.14) * 1.45, 0, 1));
      for (let s = 0; s <= 12; s++) {
        const f = s / 12;
        const pos = lerp(headU, tailU, f) * 2 - 1;
        const arc = Math.sin(f * Math.PI) * (w === 0 ? 14 : -11) * (0.4 + 0.6 * u);
        pts.push([clamp(CX + ux * pos * 88 + nx * arc, -98, 98), clamp(CY + uy * pos * 88 * 0.86 + ny * arc, -106, 62)]);
      }
      batch.addVoidRibbon(pts, (w === 0 ? 3.8 : 2.5) * (1 - u * 0.45), env, w === 1, 0.18);
    }
  }
  batch.flushRibbons();

  // 3. Twin crossed dimensional space-tears
  const closeZip = smooth(CLOSE_T, CLOSE_T + 0.52, t);
  const drawTear = (ax, ay, bx, by, maxOpen, open01, energy01, seed) => {
    if (open01 <= 0.02 || energy01 <= 0.02 || maxOpen < 0.8) return;
    const halfOpen = maxOpen * open01;
    const pad = Math.ceil(halfOpen + 14);
    batch.drawField(
      1,
      Math.max(-102, Math.floor(Math.min(ax, bx) - pad)),
      Math.max(-108, Math.floor(Math.min(ay, by) - pad)),
      Math.min(102, Math.ceil(Math.max(ax, bx) + pad)),
      Math.min(68, Math.ceil(Math.max(ay, by) + pad)),
      t, seed,
      [ax, ay, bx, by],
      [halfOpen, open01, energy01, 0]
    );
    batch.glow((ax + bx) * 0.5, (ay + by) * 0.5, 20 + halfOpen * 1.4, ramp.glowVein, 0.26 * energy01);
  };

  if (t >= CUT1_T && t < CLOSE_T + 0.56) {
    const curHalfLen = lerp(0, 74, ease.outExpo(seg(t, CUT1_T, CUT1_T + 0.14))) * (1 - ease.inCubic(closeZip));
    const open1 = smooth(CUT1_T + 0.03, CUT1_T + 0.22, t) * (0.72 + 0.35 * breachPulse) * (1 - closeZip * 0.85);
    const ux = Math.cos(-0.66), uy = Math.sin(-0.66);
    if (curHalfLen > 4) {
      drawTear(CX - ux * curHalfLen, CY - uy * curHalfLen * 0.88, CX + ux * curHalfLen, CY + uy * curHalfLen * 0.88, 10.5 * pulse, open1, (0.85 + 0.22 * cut1Flash) * endOut, S + 101);
    }
  }
  if (t >= CUT2_T && t < CLOSE_T + 0.58) {
    const curHalfLen = lerp(0, 78, ease.outExpo(seg(t, CUT2_T, CUT2_T + 0.14))) * (1 - ease.inCubic(clamp((closeZip - 0.08) / 0.92, 0, 1)));
    const open2 = smooth(CUT2_T + 0.03, CUT2_T + 0.22, t) * (0.80 + 0.36 * breachPulse) * (1 - closeZip * 0.85);
    const ux = Math.cos(-2.46), uy = Math.sin(-2.46);
    if (curHalfLen > 4) {
      drawTear(CX - ux * curHalfLen, CY - uy * curHalfLen * 0.88, CX + ux * curHalfLen, CY + uy * curHalfLen * 0.88, 12.0 * pulse, open2, (0.90 + 0.25 * cut2Flash) * endOut, S + 211);
    }
  }

  // 4. Black-Flash cracks arcing off tips
  if (t >= CUT2_T + 0.02 && t < 1.56) {
    const crackSpecs = [
      { born: 0.30, life: 0.44, ox: -38, oy: -28, ang: -2.65, len: 46, w: 2.2 },
      { born: 0.32, life: 0.46, ox: 38, oy: -24, ang: -0.45, len: 50, w: 2.4 },
      { born: 0.36, life: 0.42, ox: -34, oy: 24, ang: 2.48, len: 44, w: 2.1 },
      { born: 0.38, life: 0.44, ox: 36, oy: 22, ang: 0.56, len: 48, w: 2.3 },
      { born: 0.62, life: 0.46, ox: 12, oy: -18, ang: -1.32, len: 54, w: 2.1 },
      { born: 0.78, life: 0.44, ox: -16, oy: 14, ang: 1.72, len: 48, w: 2.0 },
    ];
    for (let i = 0; i < crackSpecs.length; i++) {
      const c = crackSpecs[i];
      const age = t - c.born;
      if (age < 0 || age > c.life) continue;
      const u = age / c.life;
      const sx = CX + c.ox, sy = CY + c.oy;
      const ex = clamp(sx + Math.cos(c.ang) * c.len, -98, 98);
      const ey = clamp(sy + Math.sin(c.ang) * c.len * 0.86, -106, 62);
      batch.addBlackFlashBolt(buildRiftBolt(sx, sy, ex, ey, 6, 8.5, S + 349 + i * 29, t), ease.outExpo(clamp(u / 0.16, 0, 1)), (1 - smooth(0.38, 1.0, u)) * endOut, c.w);
    }
  }

  // 5. Curling shadow tendrils, shards & sparks
  if (t >= BREACH_T - 0.04 && t < 1.98) {
    for (let i = 0; i < 8; i++) {
      const r = rng(S + 601, i);
      const born = (i < 5 ? BREACH_T : CLOSE_T + 0.25) + r.range(0, 0.18);
      const life = r.range(0.55, 0.92);
      const age = t - born;
      if (age < 0 || age > life) continue;
      const u = age / life;
      const fade = smooth(0, 0.10, u) * (1 - smooth(0.45, 1.0, u)) * endOut;
      const a0 = r.range(0, TAU);
      const headR = lerp(14, r.range(54, 82), ease.outCubic(u));
      const pts = [];
      for (let s = 0; s <= 7; s++) {
        const q = s / 7;
        const rad = Math.max(4, headR - q * lerp(14, 30, u));
        const a = a0 + r.sign() * (0.55 * u - 0.30 * q);
        pts.push([clamp(CX + Math.cos(a) * rad, -98, 98), clamp(CY + Math.sin(a) * rad * 0.84, -106, 62)]);
      }
      batch.addVoidRibbon(pts, r.range(1.6, 2.9) * (1 - u * 0.45), fade, i % 2 === 0, 0.16);
    }
  }
  for (let i = 0; i < 20; i++) {
    const r = rng(S + 823, i);
    const born = (i < 10 ? CUT1_T + 0.04 : CUT2_T + 0.04) + r.range(0, 0.16);
    const life = r.range(0.54, 1.12);
    const age = t - born;
    if (age < 0 || age > life) continue;
    const k = (1 - age / life) * endOut;
    const ang = r.range(0, TAU);
    const spd = r.range(58, 155);
    const travel = spd * (1 - Math.exp(-age * 2.7)) / 2.7;
    const px = CX + Math.cos(ang) * (8 + travel);
    const py = CY + Math.sin(ang) * (8 + travel) * 0.84 + 22 * age * age;
    if (px < -98 || px > 98 || py < -108 || py > 64) continue;
    batch.addObsidianShard(px, py, ang + age * r.sign() * 8, r.range(0, TAU) + age * 14, r.range(4, 8.5), r.range(1.4, 2.8), k);
  }
  for (let i = 0; i < 44; i++) {
    const r = rng(S + 1019, i);
    const born = (i < 18 ? CUT1_T + 0.02 : i < 36 ? CUT2_T + 0.02 : CLOSE_T + 0.30) + r.range(0, 0.24);
    const life = r.range(0.48, 1.05);
    const age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const env = smooth(0, 0.08, u) * (1 - smooth(0.52, 1.0, u)) * endOut;
    const ang = r.range(0, TAU);
    const spd = r.range(45, 165);
    const travel = spd * (1 - Math.exp(-age * 2.9)) / 2.9;
    const px = CX + Math.cos(ang) * (6 + travel);
    const py = CY + Math.sin(ang) * (6 + travel) * 0.86 - age * r.range(2, 14);
    if (px < -98 || px > 98 || py < -108 || py > 64) continue;
    const decay = Math.exp(-age * 2.9);
    batch.addVoidSpark(px, py, Math.cos(ang) * spd * decay, Math.sin(ang) * spd * 0.86 * decay, env, i % 3 === 0 ? 1.8 : 1.3, i % 3 === 0, 0.55 + 0.45 * Math.sin(t * 24 + i * 2.9));
  }

  // 6. Razor slash-flash lines & snap-shut glint
  if (cut1Flash > 0.12) {
    const l = 84 * cut1Flash, ux = Math.cos(-0.66), uy = Math.sin(-0.66) * 0.88;
    batch.line(CX - ux * l, CY - uy * l, CX + ux * l, CY + uy * l, D[6]);
    batch.line(CX - ux * l * 0.45, CY - uy * l * 0.45, CX + ux * l * 0.45, CY + uy * l * 0.45, D[7]);
  }
  if (cut2Flash > 0.12) {
    const l = 88 * cut2Flash, ux = Math.cos(-2.46), uy = Math.sin(-2.46) * 0.88;
    batch.line(CX - ux * l, CY - uy * l, CX + ux * l, CY + uy * l, D[6]);
    batch.line(CX - ux * l * 0.45, CY - uy * l * 0.45, CX + ux * l * 0.45, CY + uy * l * 0.45, D[7]);
  }
  if (snapFlash > 0.10) {
    const ax = 34 * snapFlash, ay = 14 * snapFlash;
    batch.line(CX - ax, CY, CX + ax, CY, D[6]);
    batch.line(CX - ax * 0.44, CY, CX + ax * 0.44, CY, D[8]);
    batch.line(CX, CY - ay, CX, CY + ay, D[7]);
    batch.glow(CX, CY, 22, ramp.glowFlare, 0.34 * snapFlash);
  }

  batch.flushAll();
}

// ============================================================================
// SPELL 3: ECLIPSE JUDGMENT (2.85s)
// ============================================================================
function renderEclipseJudgment(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam);
  const ramp = resolveDarkRamp(fx, 'abyssal');
  const { D } = ramp;
  const S = ((fx?.seed ?? 43) | 0) * 37;
  const pulse = darkPulse(t, S);

  const TOTALITY_T = 0.56, BEAM_T = 0.62, IMPACT_T = 0.70, BEAM_END_T = 1.72, END_T = 2.74;
  const SUN_Y = -138, FLOOR_Y = 0;

  const masterIn = smooth(0.0, 0.10, t);
  const masterOut = 1 - smooth(2.24, END_T, t);
  if (masterIn * masterOut <= 0.008) return;

  const eclipseU = seg(t, 0.0, TOTALITY_T);
  const totalityFlash = Math.exp(-Math.pow((t - TOTALITY_T) / 0.085, 2));
  const impactFlash = Math.exp(-Math.pow((t - (IMPACT_T + 0.03)) / 0.11, 2));
  const beamGrow = ease.outExpo(seg(t, BEAM_T, IMPACT_T + 0.02));
  const beamFade = 1 - smooth(BEAM_END_T - 0.18, BEAM_END_T + 0.36, t);
  const beamActive = t >= BEAM_T && beamFade > 0.02;

  const batch = new DarkBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty + (fx?.oy ?? 0), ramp, fx?.flip ? -1 : 1);

  // 1. Ground underglow & overhead coronal halo
  const floorInt =
    (0.18 * smooth(0.10, 0.55, t) + 0.42 * impactFlash + 0.24 * beamFade * smooth(IMPACT_T, IMPACT_T + 0.14, t)) *
    pulse * masterOut;
  const floorRx = lerp(24, 78, ease.outCubic(seg(t, 0.12, 1.05)));
  batch.drawAbyssFloorGlow(0, FLOOR_Y + 4, floorRx, floorRx * 0.28, floorInt * 0.62);

  const sunFade = smooth(0.0, 0.18, t) * (1 - smooth(1.82, 2.52, t));
  const sunR = lerp(11, 17.5, ease.outCubic(eclipseU)) * (1 - smooth(1.90, 2.50, t) * 0.65);
  if (sunFade > 0.02) {
    batch.drawHollowAbyssHalo(0, SUN_Y, Math.max(8, sunR * 0.90), Math.min(46, sunR * 2.55), (0.32 + 0.34 * totalityFlash + 0.18 * beamFade) * sunFade * pulse);
  }

  // 2. Overhead Total Eclipse
  if (sunFade > 0.02 && sunR > 2.5) {
    const coronaR = sunR + 18;
    const moonShift = lerp(12, 0, ease.outCubic(eclipseU));
    const diamondAng = -0.35 + t * 0.75;
    batch.drawField(
      2,
      Math.max(-100, -Math.ceil(coronaR)), Math.max(-178, Math.floor(SUN_Y - coronaR)),
      Math.min(100, Math.ceil(coronaR)), Math.min(-88, Math.ceil(SUN_Y + coronaR)),
      t, S,
      [SUN_Y, sunR, coronaR, moonShift],
      [diamondAng, sunFade, totalityFlash, 0]
    );
    if (totalityFlash > 0.12) {
      const fxP = Math.cos(diamondAng) * (sunR + 1);
      const fyP = SUN_Y + Math.sin(diamondAng) * (sunR + 1);
      const l = 28 * totalityFlash;
      batch.line(fxP - l, fyP, fxP + l, fyP, D[6]);
      batch.line(fxP - l * 0.45, fyP, fxP + l * 0.45, fyP, D[8]);
      batch.line(fxP, fyP - l * 0.45, fxP, fyP + l * 0.45, D[7]);
    }
  }

  // 3. Descending Abyssal Judgment Column
  if (beamActive) {
    const beamTop = SUN_Y + sunR * 0.85;
    const beamBot = lerp(beamTop + 10, FLOOR_Y + 4, beamGrow);
    const halfW = lerp(19.5, 3.2, ease.inQuad(1 - beamFade)) * (1 + 0.42 * impactFlash) * pulse;
    const padX = Math.ceil(halfW * 1.65 + 12);
    batch.drawField(
      3,
      Math.max(-96, -padX), Math.max(-176, Math.floor(beamTop)),
      Math.min(96, padX), Math.min(20, Math.ceil(beamBot + 4)),
      t, S,
      [beamTop, beamBot, halfW, beamGrow],
      [beamFade, impactFlash, FLOOR_Y, 0]
    );

    for (let h = 0; h < 2; h++) {
      const pts = [];
      for (let s = 0; s <= 14; s++) {
        const u = s / 14;
        const y = lerp(beamTop + 4, beamBot, u);
        const a = u * 7.5 - t * 14.5 + h * Math.PI;
        const r = (halfW * 1.10 + 5) * (0.85 + 0.35 * u);
        pts.push([clamp(Math.cos(a) * r, -96, 96), clamp(y, -174, 18)]);
      }
      batch.addVoidRibbon(pts, 2.6 * beamFade, beamFade * 0.88, h === 1, 0.18);
    }
    batch.glow(0, (beamTop + beamBot) * 0.52, halfW * 2.2 + 22, ramp.glowVein, 0.28 * beamFade);
  }

  // 4. Ground surge ribbons & Black-Flash ground lightning
  if (t >= IMPACT_T - 0.04 && t < 2.36) {
    const ringU = seg(t, IMPACT_T - 0.02, 1.92);
    const ringFade = smooth(IMPACT_T - 0.04, IMPACT_T + 0.08, t) * (1 - smooth(1.42, 2.28, t));
    if (ringFade > 0.03) {
      const rx = lerp(18, 86, ease.outCubic(ringU)), ry = rx * 0.28;
      for (let c = 0; c < 3; c++) {
        const a0 = (c / 3) * TAU + t * 2.8 + c * 0.4;
        const pts = [];
        for (let s = 0; s <= 10; s++) {
          const a = a0 + (s / 10) * 1.38;
          pts.push([clamp(Math.cos(a) * rx, -98, 98), clamp(FLOOR_Y + 2 + Math.sin(a) * ry, -34, 28)]);
        }
        batch.addVoidRibbon(pts, lerp(2.8, 1.3, ringU), ringFade, c % 2 === 0, 0.16);
      }
    }
    const boltSpecs = [
      { born: 0.68, life: 0.56, ang: -2.96, len: 88, w: 2.8 },
      { born: 0.68, life: 0.58, ang: -0.18, len: 90, w: 2.9 },
      { born: 0.70, life: 0.52, ang: -2.42, len: 74, w: 2.4 },
      { born: 0.71, life: 0.52, ang: -0.72, len: 76, w: 2.4 },
      { born: 0.96, life: 0.48, ang: -2.74, len: 78, w: 2.2 },
      { born: 0.98, life: 0.48, ang: -0.40, len: 80, w: 2.2 },
    ];
    for (let i = 0; i < boltSpecs.length; i++) {
      const b = boltSpecs[i];
      const age = t - b.born;
      if (age < 0 || age > b.life) continue;
      const u = age / b.life;
      const sx = Math.cos(b.ang) * 14, sy = FLOOR_Y + Math.sin(b.ang) * 6;
      const ex = clamp(Math.cos(b.ang) * b.len, -98, 98);
      const ey = clamp(FLOOR_Y + Math.sin(b.ang) * b.len * 0.42 - 12 * Math.abs(Math.sin(b.ang)), -78, 26);
      batch.addBlackFlashBolt(buildRiftBolt(sx, sy, ex, ey, 7, 8.5, S + 409 + i * 31, t), ease.outExpo(clamp(u / 0.15, 0, 1)), (1 - smooth(0.36, 1.0, u)) * masterOut, b.w);
    }
  }

  // 5. Shards & rising sparks
  if (t >= IMPACT_T) {
    for (let i = 0; i < 20; i++) {
      const r = rng(S + 733, i);
      const born = IMPACT_T + r.range(0, 0.32);
      const life = r.range(0.58, 1.18);
      const age = t - born;
      if (age < 0 || age > life) continue;
      const side = i % 2 === 0 ? 1 : -1;
      const vx = side * r.range(42, 132), vy = -r.range(68, 152);
      const px = side * r.range(6, 16) + vx * age * 0.72;
      const py = FLOOR_Y + vy * age + 115 * age * age;
      if (px < -98 || px > 98 || py < -168 || py > 28) continue;
      batch.addObsidianShard(px, py, Math.atan2(vy + 230 * age, vx), r.range(0, TAU) + age * 14, r.range(4, 8.5), r.range(1.4, 2.7), (1 - age / life) * masterOut);
    }
  }
  for (let i = 0; i < 46; i++) {
    const r = rng(S + 997, i);
    const born = (i < 14 ? 0.08 : IMPACT_T) + r.range(0, 1.15);
    const life = r.range(0.62, 1.32);
    const age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const env = smooth(0, 0.10, u) * (1 - smooth(0.55, 1.0, u)) * masterOut;
    const px = r.range(-56, 56) + Math.sin(age * 4.2 + i) * 6;
    const py = (i < 14 ? SUN_Y + r.range(-18, 22) : FLOOR_Y + r.range(-10, 10)) - age * r.range(28, 86);
    if (px < -98 || px > 98 || py < -176 || py > 28) continue;
    batch.addVoidSpark(px, py, Math.cos(age * 4 + i) * 14, -54, env, i % 3 === 0 ? 1.8 : 1.25, i % 3 === 0, 0.55 + 0.45 * Math.sin(t * 20 + i * 3.1));
  }

  if (impactFlash > 0.10) {
    const armX = 64 * impactFlash * pulse;
    batch.line(-armX, FLOOR_Y - 2, armX, FLOOR_Y - 2, D[6]);
    batch.line(-armX * 0.42, FLOOR_Y - 2, armX * 0.42, FLOOR_Y - 2, D[8]);
  }

  batch.flushAll();
}

// ============================================================================
// SPELL 4: NIGHTFALL VORTEX (2.55s)
// ============================================================================
function renderNightfallVortex(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam);
  const ramp = resolveDarkRamp(fx, 'abyssal');
  const S = ((fx?.seed ?? 57) | 0) * 29;
  const pulse = darkPulse(t, S);

  const SURGE_T = 0.34, UNCOIL_T = 1.56, END_T = 2.46;
  const masterIn = smooth(0.0, 0.12, t);
  const masterOut = 1 - smooth(1.98, END_T, t);
  if (masterIn * masterOut <= 0.008) return;

  const surgeU = ease.outCubic(seg(t, 0.0, SURGE_T + 0.24));
  const uncoilU = smooth(UNCOIL_T, 2.34, t);
  const surgeFlash = Math.exp(-Math.pow((t - (SURGE_T + 0.06)) / 0.12, 2));
  const funnelH = lerp(24, 134, surgeU) * (1 - uncoilU * 0.18);

  const batch = new DarkBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty + (fx?.oy ?? 0), ramp, fx?.flip ? -1 : 1);

  // 1. Floor underglow
  const floorRx = lerp(28, 76, surgeU) * (1 + 0.15 * uncoilU);
  batch.drawAbyssFloorGlow(0, 6, floorRx, floorRx * 0.28, (0.34 + 0.24 * surgeFlash) * (1 - uncoilU * 0.78) * pulse * masterIn);

  // 2. Depth-sorted 14 vortex bands
  const bandCount = 14;
  const backBands = [], frontBands = [];
  for (let i = 0; i < bandCount; i++) {
    const r = rng(S + 131, i);
    const heightFrac = (i + 0.5) / bandCount;
    const baseY = -heightFrac * funnelH;
    const funnelR = lerp(19, 64, Math.pow(heightFrac, 0.78)) * (0.82 + 0.28 * r.next()) * (1 + uncoilU * 0.48);
    const spinSpeed = lerp(9.4, 5.2, heightFrac);
    const tilt = r.range(-0.18, 0.18);
    const startAng = r.range(0, TAU) + t * spinSpeed;
    const arcSpan = lerp(2.15, 1.35, uncoilU) * r.range(0.85, 1.15);
    const band = {
      i, baseY, funnelR, tilt, startAng, arcSpan, heightFrac,
      thick: r.range(2.2, 4.1) * (0.65 + 0.45 * heightFrac) * (1 - uncoilU * 0.55),
      invert: i % 2 === 1,
      delay: heightFrac * 0.22,
    };
    if (Math.sin(startAng + arcSpan * 0.5) >= 0) frontBands.push(band);
    else backBands.push(band);
  }
  const pushBand = (b, isFront) => {
    const env = smooth(b.delay, b.delay + 0.20, t) * (1 - smooth(UNCOIL_T + (1 - b.heightFrac) * 0.18, 2.38, t));
    if (env <= 0.03) return;
    const pts = [];
    const swayX = Math.sin(b.heightFrac * 3.4 - t * 6.5 + S) * (4.5 + 5.5 * b.heightFrac);
    for (let s = 0; s <= 12; s++) {
      const u = s / 12;
      const a = b.startAng + u * b.arcSpan;
      const rx = Math.min(92, b.funnelR + Math.sin(u * 3.8 + t * 9) * 3.5);
      const lx = Math.cos(a) * rx;
      const ly = Math.sin(a) * (rx * 0.29) - u * 12 * (1 - uncoilU * 0.5);
      pts.push([clamp(swayX + lx, -98, 98), clamp(b.baseY + ly + lx * b.tilt, -154, 26)]);
    }
    batch.addVoidRibbon(pts, b.thick * (isFront ? 1.0 : 0.84), env * (isFront ? 1.0 : 0.62), b.invert, isFront ? 0.22 : 0.09);
  };

  for (const b of backBands) pushBand(b, false);
  batch.flushRibbons();

  // 3. Hollow-eyed dark-velvet cyclone core
  if (funnelH > 18 && uncoilU < 0.94) {
    const coreFade = smooth(0.06, 0.34, t) * (1 - smooth(UNCOIL_T, 2.28, t));
    if (coreFade > 0.03) {
      const xLim = Math.min(72, Math.ceil(56 * (1 + uncoilU * 0.25)));
      batch.drawField(4, -xLim, Math.max(-152, -Math.ceil(funnelH + 8)), xLim, 12, t, S, [funnelH, coreFade, S, 0]);
    }
  }

  for (const b of frontBands) pushBand(b, true);
  batch.flushRibbons();

  // 4. Crackling Black-Flash shear arcs
  if (t >= SURGE_T && t < 2.02) {
    const arcSpecs = [
      { born: 0.36, life: 0.38, y0: -18, y1: -56, sx: -24, ex: 34, w: 2.3 },
      { born: 0.58, life: 0.40, y0: -44, y1: -98, sx: 36, ex: -42, w: 2.5 },
      { born: 0.84, life: 0.38, y0: -72, y1: -128, sx: -44, ex: 48, w: 2.4 },
      { born: 1.12, life: 0.36, y0: -26, y1: -82, sx: 32, ex: -36, w: 2.3 },
      { born: 1.38, life: 0.38, y0: -60, y1: -116, sx: -38, ex: 50, w: 2.2 },
    ];
    for (let i = 0; i < arcSpecs.length; i++) {
      const a = arcSpecs[i];
      const age = t - a.born;
      if (age < 0 || age > a.life) continue;
      const u = age / a.life;
      batch.addBlackFlashBolt(buildRiftBolt(a.sx, a.y0, a.ex, a.y1, 7, 10.5, S + 503 + i * 29, t), ease.outExpo(clamp(u / 0.18, 0, 1)), (1 - smooth(0.38, 1.0, u)) * masterOut, a.w);
    }
  }

  // 5. Orbiting shards & swirling motes
  for (let i = 0; i < 20; i++) {
    const r = rng(S + 787, i);
    const born = 0.14 + r.range(0, 1.25);
    const life = r.range(0.62, 1.15);
    const age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const k = smooth(0, 0.12, u) * (1 - smooth(0.55, 1.0, u)) * masterOut;
    const y = lerp(-6, -138, u) * r.range(0.75, 1.05);
    const rad = lerp(22, 74, u) * (1 + uncoilU * 0.35);
    const ang = r.range(0, TAU) + age * r.range(5.2, 8.8);
    const px = Math.cos(ang) * rad, py = y + Math.sin(ang) * rad * 0.28;
    if (px < -98 || px > 98 || py < -156 || py > 28) continue;
    batch.addObsidianShard(px, py, ang + 1.57, r.range(0, TAU) + age * 14, r.range(3.8, 8.0), r.range(1.3, 2.5), k);
  }
  for (let i = 0; i < 46; i++) {
    const r = rng(S + 1091, i);
    const born = 0.06 + r.range(0, 1.48);
    const life = r.range(0.62, 1.25);
    const age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const env = smooth(0, 0.10, u) * (1 - smooth(0.52, 1.0, u)) * masterOut;
    const y = lerp(4, -144, u) * r.range(0.70, 1.06);
    const rad = lerp(18, 80, Math.pow(u, 0.85));
    const ang = r.range(0, TAU) + age * r.range(4.6, 8.2);
    const px = Math.cos(ang) * rad, py = y + Math.sin(ang) * rad * 0.30;
    if (px < -98 || px > 98 || py < -156 || py > 28) continue;
    batch.addVoidSpark(px, py, -Math.sin(ang) * rad * 4.5, -75, env, i % 3 === 0 ? 1.8 : 1.25, i % 3 === 0, 0.55 + 0.45 * Math.sin(t * 22 + i * 3.7));
  }

  batch.flushAll();
}

// ============================================================================
// SPELL 5: CATACLYSM LANCE (1.85s)
// ============================================================================
function renderCataclysmLance(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam);
  const ramp = resolveDarkRamp(fx, 'abyssal');
  const { D } = ramp;
  const S = ((fx?.seed ?? 71) | 0) * 23;
  const pulse = darkPulse(t, S);

  const LAUNCH_T = 0.26, HIT_T = 0.72, END_T = 1.76;
  const START_X = -82, HIT_X = 64;
  const masterOut = 1 - smooth(1.38, END_T, t);
  if (masterOut <= 0.008) return;

  const chargeU = seg(t, 0.0, LAUNCH_T);
  const flightU = seg(t, LAUNCH_T, HIT_T);
  const launchFlash = Math.exp(-Math.pow((t - (LAUNCH_T + 0.02)) / 0.065, 2));
  const hitFlash = Math.exp(-Math.pow((t - (HIT_T + 0.03)) / 0.095, 2));

  const headX = t < LAUNCH_T
    ? START_X - 4 * Math.sin(chargeU * Math.PI)
    : t < HIT_T
      ? lerp(START_X, HIT_X, ease.inQuad(flightU) * 0.45 + flightU * 0.55)
      : HIT_X + ease.outCubic(seg(t, HIT_T, HIT_T + 0.24)) * 12;

  const batch = new DarkBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty - 11 + (fx?.oy ?? 0), ramp, fx?.flip ? -1 : 1);

  // 1. Left-side compression charge
  if (t < LAUNCH_T + 0.14) {
    const chFade = smooth(0.0, 0.08, t) * (1 - smooth(LAUNCH_T, LAUNCH_T + 0.12, t));
    if (chFade > 0.02) {
      batch.drawHollowAbyssHalo(START_X, 0, 5, 28, 0.34 * chFade * pulse);
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + t * 7.2;
        const r0 = lerp(28, 7, ease.inQuad(chargeU));
        const pts = [];
        for (let s = 0; s <= 5; s++) {
          const u = s / 5, rad = lerp(r0 * 0.45, r0, u);
          pts.push([clamp(START_X + Math.cos(a - u * 0.85) * rad, -108, 108), clamp(Math.sin(a - u * 0.85) * rad * 0.78, -66, 66)]);
        }
        batch.addVoidRibbon(pts, 1.9 * chFade, chFade, i % 2 === 0, 0.12);
      }
      batch.flushRibbons();
      const rCore = lerp(3.5, 9.0, ease.outCubic(chargeU));
      batch.drawField(5, START_X - 12, -12, START_X + 12, 12, t, S, [START_X, 0, rCore, chFade]);
    }
  }

  // 2. Horizontal abyssal spearhead + chevrons + double-helix wake
  const lanceFade = smooth(LAUNCH_T - 0.02, LAUNCH_T + 0.05, t) * (1 - smooth(HIT_T + 0.02, HIT_T + 0.34, t));
  if (t >= LAUNCH_T - 0.02 && lanceFade > 0.02) {
    const lanceLen = lerp(28, 102, ease.outCubic(seg(t, LAUNCH_T, LAUNCH_T + 0.22)));
    const tailX = Math.max(-106, headX - lanceLen);
    const maxHalfH = lerp(13, 17, launchFlash) * (0.7 + 0.3 * lanceFade);
    batch.drawField(
      6,
      Math.max(-108, Math.floor(tailX - 4)), -Math.ceil(maxHalfH + 8),
      Math.min(108, Math.ceil(headX + 6)), Math.ceil(maxHalfH + 8),
      t, S,
      [headX, tailX, maxHalfH, lanceFade]
    );

    for (let c = 0; c < 3; c++) {
      const cx = headX - 8 - c * 22;
      if (cx < -102 || cx > 104) continue;
      const spanX = 18 + c * 6, spanY = 14 + c * 6, cFade = lanceFade * (1 - c * 0.22);
      for (const sgn of [-1, 1]) {
        batch.addVoidRibbon([
          [clamp(cx, -106, 106), sgn * 3],
          [clamp(cx - spanX * 0.52, -106, 106), sgn * spanY * 0.62],
          [clamp(cx - spanX, -106, 106), sgn * spanY],
        ], 2.0 * cFade, cFade, sgn > 0, 0.12);
      }
    }
    for (let h = 0; h < 2; h++) {
      const pts = [];
      for (let s = 0; s <= 14; s++) {
        const u = s / 14;
        const px = lerp(headX - 4, Math.max(-108, headX - lanceLen * 1.12), u);
        const phase = u * 8.2 - t * 22 + h * Math.PI;
        const amp = (4.5 + 11.5 * Math.sin(u * Math.PI)) * lanceFade;
        pts.push([clamp(px, -108, 108), clamp(Math.sin(phase) * amp, -64, 64)]);
      }
      batch.addVoidRibbon(pts, 2.4 * lanceFade, lanceFade * 0.90, h === 1, 0.16);
    }
    batch.flushRibbons();
  }

  // 3. Black-Flash puncture burst
  if (t >= HIT_T - 0.02) {
    const impFade = smooth(HIT_T - 0.02, HIT_T + 0.04, t) * (1 - smooth(1.18, 1.68, t));
    const burstR = lerp(12, 28, ease.outExpo(seg(t, HIT_T, HIT_T + 0.20))) * (1 - smooth(1.05, 1.62, t));
    batch.drawHollowAbyssHalo(HIT_X, 0, Math.max(4, burstR * 0.45), 48, (0.36 * hitFlash + 0.22 * impFade) * pulse);

    if (burstR > 2.5) {
      const box = Math.ceil(burstR + 8);
      batch.drawField(
        7,
        Math.max(-106, Math.floor(HIT_X - box)), -box,
        Math.min(108, Math.ceil(HIT_X + box)), box,
        t, S + 89,
        [HIT_X, 1.15, burstR, 0],
        [0.11, -35.0, 0.36, 0.58],
        [0.72, 0.50, 0.44, 0.58],
        [-1.0, 0.45, impFade, 0.52]
      );
    }

    const bolts = [
      { born: 0.72, life: 0.44, ang: -0.34, len: 42, w: 2.4 },
      { born: 0.72, life: 0.44, ang: 0.38, len: 40, w: 2.3 },
      { born: 0.73, life: 0.48, ang: -2.42, len: 68, w: 2.6 },
      { born: 0.74, life: 0.48, ang: 2.46, len: 66, w: 2.5 },
      { born: 0.76, life: 0.42, ang: -1.48, len: 52, w: 2.2 },
    ];
    for (let i = 0; i < bolts.length; i++) {
      const b = bolts[i], age = t - b.born;
      if (age < 0 || age > b.life) continue;
      const u = age / b.life;
      const sx = HIT_X + Math.cos(b.ang) * 9, sy = Math.sin(b.ang) * 9;
      const ex = clamp(HIT_X + Math.cos(b.ang) * b.len, -106, 108);
      const ey = clamp(Math.sin(b.ang) * b.len, -64, 64);
      batch.addBlackFlashBolt(buildRiftBolt(sx, sy, ex, ey, 6, 8.5, S + 419 + i * 23, t), ease.outExpo(clamp(u / 0.14, 0, 1)), (1 - smooth(0.36, 1.0, u)) * masterOut, b.w);
    }

    for (let i = 0; i < 16; i++) {
      const r = rng(S + 853, i);
      const born = HIT_T + r.range(0, 0.10), life = r.range(0.45, 0.92), age = t - born;
      if (age < 0 || age > life) continue;
      const ang = r.chance(0.55) ? r.range(-0.95, 0.95) : r.range(2.2, 4.1);
      const spd = r.range(58, 165), travel = spd * (1 - Math.exp(-age * 3.0)) / 3.0;
      const px = HIT_X + Math.cos(ang) * (8 + travel), py = Math.sin(ang) * (8 + travel) + 18 * age * age;
      if (px < -108 || px > 108 || py < -66 || py > 66) continue;
      batch.addObsidianShard(px, py, ang + age * r.sign() * 9, r.range(0, TAU) + age * 15, r.range(3.8, 8.2), r.range(1.3, 2.6), (1 - age / life) * masterOut);
    }

    if (hitFlash > 0.10) {
      const armY = 38 * hitFlash, armX = 30 * hitFlash;
      batch.line(HIT_X, -armY, HIT_X, armY, D[6]);
      batch.line(HIT_X, -armY * 0.42, HIT_X, armY * 0.42, D[8]);
      batch.line(HIT_X - armX, 0, Math.min(108, HIT_X + armX), 0, D[7]);
    }
  }

  // 4. Slipstream & post-impact sparks
  for (let i = 0; i < 42; i++) {
    const r = rng(S + 1129, i);
    const isFlight = i < 20;
    const born = isFlight ? LAUNCH_T + r.range(0, 0.42) : HIT_T + r.range(0, 0.22);
    const life = r.range(0.36, 0.88), age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life, env = smooth(0, 0.08, u) * (1 - smooth(0.50, 1.0, u)) * masterOut;
    let px, py, vx, vy;
    if (isFlight) {
      const spawnX = lerp(START_X, HIT_X, clamp((born - LAUNCH_T) / (HIT_T - LAUNCH_T), 0, 1));
      px = spawnX - age * r.range(42, 108);
      py = r.range(-12, 12) + r.sign() * age * r.range(14, 42);
      vx = -80; vy = r.range(-20, 20);
    } else {
      const ang = r.range(0, TAU), spd = r.range(48, 148), travel = spd * (1 - Math.exp(-age * 2.8)) / 2.8;
      px = HIT_X + Math.cos(ang) * (8 + travel);
      py = Math.sin(ang) * (8 + travel);
      vx = Math.cos(ang) * spd * Math.exp(-age * 2.8);
      vy = Math.sin(ang) * spd * Math.exp(-age * 2.8);
    }
    if (px < -108 || px > 108 || py < -66 || py > 66) continue;
    batch.addVoidSpark(px, py, vx, vy, env, i % 3 === 0 ? 1.75 : 1.25, i % 3 === 0, 0.6 + 0.4 * Math.sin(t * 24 + i));
  }

  batch.flushAll();
}

// ============================================================================
// SPELL 6: SHADOW NEEDLE PIERCE (1.30s — astralUmbra palette!)
// ============================================================================
function renderShadowNeedlePierce(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam);
  const ramp = resolveDarkRamp(fx, 'astralUmbra');
  const { D } = ramp;
  const S = ((fx?.seed ?? 73) | 0) * 23;
  const pulse = darkPulse(t, S);

  const SX = 58, SY = -56, TX = -4, TY = -28;
  const FLIGHT_ANG = Math.atan2(TY - SY, TX - SX);
  const T_HIT = 0.26, T_END = 1.25;
  const endFade = 1 - smooth(0.94, T_END, t);
  if (endFade <= 0.01) return;

  const ux = Math.cos(FLIGHT_ANG), uy = Math.sin(FLIGHT_ANG);
  const nx = -uy, ny = ux;
  const minX = -86, maxX = 85, minY = -94, maxY = 38;
  const inBounds = (x, y, pad = 3) => x >= minX + pad && x <= maxX - pad && y >= minY + pad && y <= maxY - pad;

  const batch = new DarkBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty - 11 + (fx?.oy ?? 0), ramp, fx?.flip ? -1 : 1);

  // 1. Dark spatial rift slit upper-right
  const slitGrow = ease.outBack(seg(t, 0.0, 0.11));
  const slitFade = smooth(0.0, 0.06, t) * (1 - smooth(0.24, 0.44, t));
  if (slitFade > 0.03) {
    const h = 15 * slitGrow;
    batch.addVoidCutSeam(SX - nx * h, SY - ny * h, SX + nx * h, SY + ny * h, 1.8, 2.2, S + 7, slitFade);
    batch.glow(SX, SY, 12 * slitGrow + 3, ramp.glowAbyss, 0.24 * slitFade);
  }
  batch.draw2d.flushLines();

  // 2. Three staggered razor-thin shadow needles
  const needles = [
    [0.03, 0.13, 0.24, -10, 32, 1.7],
    [0.05, 0.16, 0.28, 9, 30, 1.6],
    [0.00, 0.14, 0.26, 0, 46, 2.6],
  ];
  for (let ni = 0; ni < needles.length; ni++) {
    const [born, fireT, hitT, lat, maxLen, hw] = needles[ni];
    const vis = smooth(born, born + 0.06, t) * (1 - smooth(hitT + 0.01, hitT + 0.08, t));
    if (vis <= 0.02) continue;

    const len = lerp(12, maxLen, ease.outCubic(seg(t, born, fireT)));
    const flyU = ease.inQuad(seg(t, fireT, hitT));
    const tipX = lerp(SX + nx * lat + ux * 6, TX + nx * (lat * 0.32) - ux * 10, flyU);
    const tipY = lerp(SY + ny * lat + uy * 6, TY + ny * (lat * 0.32) - uy * 10, flyU);

    if (flyU > 0.04) {
      const tailX = tipX - ux * len, tailY = tipY - uy * len;
      const tr = (ni === 2 ? 32 : 20) * flyU;
      const ax = clamp(tailX, minX + 3, maxX - 3), ay = clamp(tailY, minY + 3, maxY - 3);
      const bx = clamp(tailX - ux * tr, minX + 3, maxX - 3), by = clamp(tailY - uy * tr, minY + 3, maxY - 3);
      batch.line(ax, ay, bx, by, D[4]);
      batch.line(clamp(ax + nx, minX + 3, maxX - 3), clamp(ay + ny, minY + 3, maxY - 3), clamp(bx + nx, minX + 3, maxX - 3), clamp(by + ny, minY + 3, maxY - 3), D[1]);
      batch.draw2d.flushLines();
    }

    const tailX = tipX - ux * len, tailY = tipY - uy * len;
    const pad = Math.ceil(hw + 2);
    batch.drawField(
      9,
      Math.floor(Math.min(tipX, tailX) - pad), Math.floor(Math.min(tipY, tailY) - pad),
      Math.ceil(Math.max(tipX, tailX) + pad), Math.ceil(Math.max(tipY, tailY) + pad),
      t, S,
      [tipX, tipY, ux, uy],
      [len, hw, vis, 0]
    );
    batch.glow(tipX - ux * len * 0.35, tipY - uy * len * 0.35, hw * 2.2 + 3.5, ramp.glowVein, 0.16 * vis);
    if (inBounds(tipX, tipY, 4)) batch.glow(tipX, tipY, 7.5, ramp.glowCore, 0.26 * vis);
  }

  // 3. Impact dark cross-scar, shards & sparks
  const hitAge = t - T_HIT;
  if (hitAge >= -0.01) {
    const a = Math.max(0, hitAge);
    const auraEnv = smooth(0.0, 0.04, a) * (1 - smooth(0.22, 0.68, a)) * endFade;
    if (auraEnv > 0.03) {
      batch.glow(TX, TY, 24, ramp.glowAbyss, 0.36 * auraEnv * pulse);
      batch.glow(TX, TY, 11, ramp.glowVein, 0.30 * auraEnv * pulse);
    }
    const scarEnv = smooth(0.0, 0.03, a) * (1 - smooth(0.20, 0.62, a)) * endFade;
    if (scarEnv > 0.04) {
      const g = ease.outExpo(clamp(a / 0.11, 0, 1));
      const len1 = 34 * g, len2 = 24 * g;
      batch.addVoidCutSeam(TX - ux * len1, TY - uy * len1, TX + ux * len1 * 0.72, TY + uy * len1 * 0.72, 2.2, 3.2, S + 41, scarEnv);
      batch.addVoidCutSeam(TX - nx * len2, TY - ny * len2, TX + nx * len2, TY + ny * len2, 1.7, 2.8, S + 59, scarEnv * 0.92);
      const fl = Math.exp(-Math.pow((a - 0.025) / 0.065, 2));
      if (fl > 0.08) {
        const arm = 9 * fl;
        batch.line(TX - arm, TY, TX + arm, TY, D[7]);
        batch.line(TX, TY - arm * 0.8, TX, TY + arm * 0.8, D[6]);
        batch.px(TX, TY, D[8]);
      }
    }
    for (let i = 0; i < 14; i++) {
      const r = rng(S + 127, i);
      const age = a - r.range(0.0, 0.05), life = r.range(0.38, 0.78);
      if (age <= 0 || age >= life) continue;
      const u = age / life, ang = FLIGHT_ANG + r.range(-1.45, 1.45), spd = r.range(36, 94);
      const drag = (1 - Math.exp(-age * 2.8)) / 2.8;
      const x = TX + Math.cos(ang) * spd * drag * 1.25 + r.range(-5, 5);
      const y = TY + Math.sin(ang) * spd * drag * 1.15 + 48 * age * age + r.range(-5, 5);
      if (!inBounds(x, y, 5)) continue;
      batch.addObsidianShard(x, y, ang + age * r.range(-2, 2), r.range(0, TAU) + age * r.range(9, 17) * r.sign(), r.range(4.2, 8.2), r.range(1.6, 2.8), (1 - smooth(0.55, 1.0, u)) * endFade);
    }
    for (let i = 0; i < 20; i++) {
      const r = rng(S + 233, i);
      const age = a - r.range(0.0, 0.12), life = r.range(0.36, 0.86);
      if (age <= 0 || age >= life) continue;
      const u = age / life, ang = r.range(0, TAU), spd = r.range(22, 70);
      const decay = Math.exp(-age * 2.0);
      const x = TX + Math.cos(ang) * spd * (1 - decay) * 0.56 + r.range(-8, 8);
      const y = TY + Math.sin(ang) * spd * (1 - decay) * 0.48 - 10 * age + r.range(-8, 10);
      if (!inBounds(x, y, 4)) continue;
      batch.addVoidSpark(x, y, Math.cos(ang) * spd * decay, Math.sin(ang) * spd * decay - 10, smooth(0, 0.10, u) * (1 - smooth(0.55, 1.0, u)) * endFade, r.range(1.1, 1.9), i % 2 === 0, 0.55 + 0.45 * Math.sin(t * r.range(16, 28) + i * 3.1));
    }
  }

  batch.flushAll();
}

// ============================================================================
// ON-HIT 1: HIT BLACK FLASH (0.60s)
// ============================================================================
function renderHitBlackFlash(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam);
  const ramp = resolveDarkRamp(fx, 'abyssal');
  const { D } = ramp;
  const S = ((fx?.seed ?? 101) | 0) * 19;
  const endFade = 1 - smooth(0.42, 0.57, t);
  if (endFade <= 0.01) return;

  const u = seg(t, 0.0, 0.56);
  const slam = Math.exp(-Math.pow((t - 0.035) / 0.055, 2));
  const coreR = lerp(13.5, 4.0, ease.outCubic(u)) * (1 - smooth(0.32, 0.52, t));
  const batch = new DarkBatch(st, passes, layout.tx, layout.ty, ramp, fx?.flip ? -1 : 1);

  batch.drawHollowAbyssHalo(0, 0, Math.max(4, coreR * 0.92), lerp(28, 52, ease.outCubic(u)), (0.44 * slam + 0.24 * (1 - u)) * endFade);

  if (coreR > 1.8) {
    const box = Math.ceil(coreR + 9);
    batch.drawField(7, -box, -box, box, box, t, S + 7, [0, 1.0, coreR, 4.0], [0.13, 0, 0.44, 0.62], [0.85, 0.48, 0.50, 0.64], [0.36 * slam, 0.58, endFade, 0.52]);
  }

  const bolts = [
    { ang: -2.78, len: 56, w: 2.8, fork: true },
    { ang: -1.52, len: 48, w: 2.4, fork: false },
    { ang: -0.44, len: 58, w: 2.9, fork: true },
    { ang: 0.48, len: 50, w: 2.5, fork: true },
    { ang: 1.72, len: 44, w: 2.2, fork: false },
    { ang: 2.56, len: 52, w: 2.6, fork: true },
  ];
  for (let i = 0; i < bolts.length; i++) {
    const b = bolts[i], delay = (i % 3) * 0.018, age = t - delay;
    if (age < 0) continue;
    const bu = clamp(age / (0.50 - delay), 0, 1);
    const grow = ease.outExpo(clamp(bu / 0.16, 0, 1));
    const fade = (1 - smooth(0.32, 1.0, bu)) * endFade;
    const sx = Math.cos(b.ang) * Math.max(6, coreR * 0.96);
    const sy = Math.sin(b.ang) * Math.max(6, coreR * 0.96);
    const pts = buildRiftBolt(sx, sy, clamp(Math.cos(b.ang) * b.len, -62, 62), clamp(Math.sin(b.ang) * b.len, -64, 58), 6, 8.0, S + 83 + i * 17, t);
    batch.addBlackFlashBolt(pts, grow, fade, b.w);
    if (b.fork && bu > 0.08 && pts.length > 4) {
      const fRoot = pts[3], fAng = b.ang + (i % 2 === 0 ? 0.58 : -0.58);
      const fPts = buildRiftBolt(fRoot[0], fRoot[1], clamp(fRoot[0] + Math.cos(fAng) * b.len * 0.42, -62, 62), clamp(fRoot[1] + Math.sin(fAng) * b.len * 0.42, -64, 58), 4, 4.5, S + 211 + i * 13, t);
      batch.addBlackFlashBolt(fPts, ease.outExpo(clamp((bu - 0.08) / 0.18, 0, 1)), fade * 0.80, b.w * 0.62);
    }
  }

  if (slam > 0.12) {
    const gap = Math.max(6, coreR * 0.94), armX = gap + 42 * slam, armY = gap + 24 * slam;
    batch.line(-armX, 0, -gap, 0, D[6]); batch.line(-lerp(gap, armX, 0.50), 0, -gap, 0, D[8]);
    batch.line(gap, 0, armX, 0, D[6]); batch.line(gap, 0, lerp(gap, armX, 0.50), 0, D[8]);
    batch.line(0, -armY, 0, -gap, D[7]);
    batch.line(0, gap, 0, armY, D[7]);
  }
  for (let i = 0; i < 24; i++) {
    const r = rng(S + 509, i);
    const ang = r.range(0, TAU), spd = r.range(65, 195), travel = spd * (1 - Math.exp(-t * 3.8)) / 3.8;
    const px = Math.cos(ang) * (8 + travel), py = Math.sin(ang) * (8 + travel);
    if (px < -62 || px > 62 || py < -64 || py > 58) continue;
    const sp = spd * Math.exp(-t * 3.8);
    batch.addVoidSpark(px, py, Math.cos(ang) * sp, Math.sin(ang) * sp, (1 - u) * endFade, i % 3 === 0 ? 1.7 : 1.25, i % 3 === 0, 0.6 + 0.4 * Math.sin(t * 28 + i));
  }
  batch.flushAll();
}

// ============================================================================
// ON-HIT 2: HIT VOID REND (0.58s)
// ============================================================================
function renderHitVoidRend(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam);
  const ramp = resolveDarkRamp(fx, 'abyssal');
  const { D } = ramp;
  const S = ((fx?.seed ?? 127) | 0) * 23;
  const endFade = 1 - smooth(0.40, 0.56, t);
  if (endFade <= 0.01) return;

  const batch = new DarkBatch(st, passes, layout.tx, layout.ty, ramp, fx?.flip ? -1 : 1);
  const cuts = [
    { t0: 0.00, ang: -0.72, len: 54, open: 5.8, seed: S + 11 },
    { t0: 0.07, ang: -2.40, len: 56, open: 6.4, seed: S + 37 },
  ];

  for (let c = 0; c < cuts.length; c++) {
    const ct = cuts[c], age = t - ct.t0;
    if (age < 0) continue;
    const u = clamp(age / (0.50 - ct.t0), 0, 1);
    const fade = (1 - smooth(0.42, 1.0, u)) * endFade;
    const ux = Math.cos(ct.ang), uy = Math.sin(ct.ang);
    const nx = -uy * (c === 0 ? 1 : -1), ny = ux * (c === 0 ? 1 : -1);

    const pts = [];
    const head = ease.outExpo(clamp(u * 2.5, 0, 1)), tail = ease.outCubic(clamp((u - 0.14) * 1.4, 0, 1));
    for (let s = 0; s <= 9; s++) {
      const f = s / 9, pos = lerp(head, tail, f) * 2 - 1, bow = Math.sin(f * Math.PI) * 14 * (0.35 + 0.65 * u);
      pts.push([clamp(ux * pos * 54 + nx * bow, -62, 62), clamp(uy * pos * 54 + ny * bow, -64, 58)]);
    }
    batch.addVoidRibbon(pts, 3.2 * (1 - u * 0.55), fade, c === 1, 0.16);
    batch.flushRibbons();

    const growLen = ct.len * ease.outExpo(clamp(u / 0.18, 0, 1)) * (1 - ease.inQuad(smooth(0.56, 1.0, u)));
    const open01 = smooth(0, 0.15, u) * (1 - smooth(0.45, 0.96, u));
    if (growLen >= 3 && open01 > 0.03 && fade > 0.03) {
      const ax = -ux * growLen, ay = -uy * growLen, bx = ux * growLen, by = uy * growLen;
      const hOpen = ct.open * open01, pad = Math.ceil(hOpen + 9);
      batch.drawField(
        1,
        Math.max(-62, Math.floor(Math.min(ax, bx) - pad)), Math.max(-64, Math.floor(Math.min(ay, by) - pad)),
        Math.min(62, Math.ceil(Math.max(ax, bx) + pad)), Math.min(58, Math.ceil(Math.max(ay, by) + pad)),
        t, ct.seed, [ax, ay, bx, by], [hOpen, open01, fade, 1]
      );
    }

    const flash = Math.exp(-Math.pow((age - 0.025) / 0.045, 2));
    if (flash > 0.12) {
      const fl = 56 * flash;
      batch.line(-ux * fl, -uy * fl, ux * fl, uy * fl, D[7]);
      batch.line(-ux * fl * 0.5, -uy * fl * 0.5, ux * fl * 0.5, uy * fl * 0.5, D[8]);
      batch.glow(nx * 10, ny * 10, 18, ramp.glowFlare, 0.30 * flash);
      batch.glow(-nx * 10, -ny * 10, 18, ramp.glowFlare, 0.30 * flash);
    }
  }

  for (let i = 0; i < 22; i++) {
    const r = rng(S + 311, i);
    const age = t - ((i < 11 ? 0.01 : 0.08) + r.range(0, 0.04));
    if (age < 0) continue;
    const u = clamp(age / 0.44, 0, 1);
    const ang = (i < 11 ? -0.72 : -2.40) + (i % 2 === 0 ? 0 : Math.PI) + r.range(-0.42, 0.42);
    const spd = r.range(72, 185), travel = spd * (1 - Math.exp(-age * 3.6)) / 3.6;
    const px = Math.cos(ang) * (4 + travel), py = Math.sin(ang) * (4 + travel);
    if (px < -62 || px > 62 || py < -64 || py > 58) continue;
    const sp = spd * Math.exp(-age * 3.6);
    batch.addVoidSpark(px, py, Math.cos(ang) * sp, Math.sin(ang) * sp, (1 - u) * endFade, i % 3 === 0 ? 1.7 : 1.2, i % 3 === 0, 1);
  }
  batch.flushAll();
}

// ============================================================================
// ON-HIT 3: HIT GRAVITY PINCH (0.64s)
// ============================================================================
function renderHitGravityPinch(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam);
  const ramp = resolveDarkRamp(fx, 'abyssal');
  const { D } = ramp;
  const S = ((fx?.seed ?? 149) | 0) * 29;
  const SNAP_T = 0.16;
  const endFade = 1 - smooth(0.46, 0.61, t);
  if (endFade <= 0.01) return;

  const pinchU = seg(t, 0.0, SNAP_T), rebU = seg(t, SNAP_T, 0.60);
  const snapFlash = Math.exp(-Math.pow((t - (SNAP_T + 0.02)) / 0.06, 2));
  const coreR = t < SNAP_T
    ? lerp(10.5, 4.5, ease.inQuad(pinchU))
    : lerp(5.0, 14.5, ease.outExpo(seg(t, SNAP_T, SNAP_T + 0.14))) * (1 - smooth(0.32, 0.56, t));

  const batch = new DarkBatch(st, passes, layout.tx, layout.ty, ramp, fx?.flip ? -1 : 1);
  batch.drawHollowAbyssHalo(0, 0, Math.max(4, coreR * 0.92), t < SNAP_T ? lerp(42, 20, pinchU) : lerp(22, 54, ease.outCubic(rebU)), (0.28 + 0.36 * snapFlash) * endFade);

  if (t < SNAP_T + 0.06) {
    const fade = 1 - smooth(SNAP_T - 0.02, SNAP_T + 0.06, t);
    for (let i = 0; i < 5; i++) {
      const a0 = (i / 5) * TAU + t * 9.5 + 0.3;
      const rOut = lerp(52, 12, ease.inCubic(pinchU)), rIn = lerp(24, 5, ease.inCubic(pinchU));
      const pts = [];
      for (let s = 0; s <= 6; s++) {
        const q = s / 6, rad = lerp(rIn, rOut, q), a = a0 - q * 1.15;
        pts.push([clamp(Math.cos(a) * rad, -62, 62), clamp(Math.sin(a) * rad * 0.86, -64, 58)]);
      }
      batch.addVoidRibbon(pts, 2.4 * fade, fade, i % 2 === 0, 0.14);
    }
    batch.flushRibbons();
  }

  if (coreR > 1.8) {
    const box = Math.ceil(coreR + 8);
    batch.drawField(7, -box, -box, box, box, t, S + 17, [0, 1.0, coreR, 3.5], [0.14, 0, 0.46, 0.60], [0.85, 0.45, 0.52, 0.58], [0.38 * snapFlash, 0.58, endFade, 0.50]);
  }

  if (t >= SNAP_T - 0.01) {
    const rx = lerp(14, 56, ease.outExpo(rebU)), ry = rx * 0.34;
    const cosT = Math.cos(-0.32), sinT = Math.sin(-0.32);
    const ringFade = (1 - smooth(0.32, 1.0, rebU)) * endFade;
    for (let c = 0; c < 3; c++) {
      const a0 = (c / 3) * TAU + t * 5.2, pts = [];
      for (let s = 0; s <= 8; s++) {
        const a = a0 + (s / 8) * lerp(1.55, 0.95, rebU);
        const lx = Math.cos(a) * rx, ly = Math.sin(a) * ry;
        pts.push([clamp(lx * cosT - ly * sinT, -62, 62), clamp(lx * sinT + ly * cosT, -64, 58)]);
      }
      batch.addVoidRibbon(pts, lerp(3.1, 1.2, rebU), ringFade, c % 2 === 1, 0.16);
    }
    const age = Math.max(0, t - SNAP_T);
    for (let i = 0; i < 14; i++) {
      const r = rng(S + 233, i);
      const ang = (i / 14) * TAU + r.range(-0.22, 0.22), spd = r.range(78, 192), travel = spd * (1 - Math.exp(-age * 3.5)) / 3.5;
      const px = Math.cos(ang) * (8 + travel), py = Math.sin(ang) * (8 + travel) * 0.86;
      if (px < -62 || px > 62 || py < -64 || py > 58) continue;
      batch.addObsidianShard(px, py, ang + age * r.sign() * 10, r.range(0, TAU) + age * 16, r.range(3.6, 7.6), r.range(1.2, 2.4), (1 - rebU) * endFade);
    }
    for (let i = 0; i < 18; i++) {
      const r = rng(S + 461, i);
      const ang = r.range(0, TAU), spd = r.range(60, 178), travel = spd * (1 - Math.exp(-age * 3.4)) / 3.4;
      const px = Math.cos(ang) * (7 + travel), py = Math.sin(ang) * (7 + travel);
      if (px < -62 || px > 62 || py < -64 || py > 58) continue;
      const sp = spd * Math.exp(-age * 3.4);
      batch.addVoidSpark(px, py, Math.cos(ang) * sp, Math.sin(ang) * sp, (1 - rebU) * endFade, i % 3 === 0 ? 1.7 : 1.2, i % 3 === 0, 1);
    }
  }
  if (snapFlash > 0.12) {
    const gap = Math.max(5, coreR * 0.94), arm = gap + 38 * snapFlash;
    batch.line(-arm, 0, -gap, 0, D[6]); batch.line(-lerp(gap, arm, 0.48), 0, -gap, 0, D[8]);
    batch.line(gap, 0, arm, 0, D[6]); batch.line(gap, 0, lerp(gap, arm, 0.48), 0, D[8]);
  }
  batch.flushAll();
}

// ============================================================================
// ON-HIT 4: HIT UMBRA SHATTER (0.62s)
// ============================================================================
function renderHitUmbraShatter(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam);
  const ramp = resolveDarkRamp(fx, 'abyssal');
  const { D } = ramp;
  const S = ((fx?.seed ?? 173) | 0) * 31;
  const endFade = 1 - smooth(0.44, 0.59, t);
  if (endFade <= 0.01) return;

  const u = seg(t, 0.0, 0.58);
  const slam = Math.exp(-Math.pow((t - 0.03) / 0.055, 2));
  const batch = new DarkBatch(st, passes, layout.tx, layout.ty, ramp, fx?.flip ? -1 : 1);

  batch.drawHollowAbyssHalo(0, 0, lerp(5, 16, ease.outCubic(u)), lerp(26, 56, ease.outCubic(u)), (0.42 * slam + 0.20 * (1 - u)) * endFade);

  for (let i = 0; i < 5; i++) {
    const r = rng(S + 41, i);
    const ang = (i / 5) * TAU + r.range(-0.24, 0.24);
    const headR = lerp(8, r.range(44, 58), ease.outExpo(u)), tailR = lerp(2, r.range(16, 26), ease.outQuad(u));
    const pts = [];
    for (let s = 0; s <= 6; s++) {
      const q = s / 6, rad = lerp(headR, tailR, q), a = ang + r.sign() * 0.22 * q;
      pts.push([clamp(Math.cos(a) * rad, -62, 62), clamp(Math.sin(a) * rad, -64, 58)]);
    }
    batch.addVoidRibbon(pts, lerp(2.8, 1.1, u), (1 - smooth(0.36, 1.0, u)) * endFade, i % 2 === 0, 0.14);
  }
  for (let i = 0; i < 28; i++) {
    const r = rng(S + 193, i), isHero = i < 10;
    const ang = (i / 28) * TAU + r.range(-0.18, 0.18);
    const spd = isHero ? r.range(88, 196) : r.range(115, 240);
    const drag = isHero ? 3.2 : 4.0, travel = spd * (1 - Math.exp(-t * drag)) / drag;
    const px = Math.cos(ang) * (4 + travel), py = Math.sin(ang) * (4 + travel) + (isHero ? 36 : 22) * t * t;
    if (px < -62 || px > 62 || py < -64 || py > 58) continue;
    batch.addObsidianShard(px, py, ang + t * r.sign() * r.range(6, 14), r.range(0, TAU) + t * r.range(11, 20), isHero ? r.range(6.8, 11.5) : r.range(3.2, 6.2), isHero ? r.range(2.2, 3.8) : r.range(1.1, 2.0), (1 - u * 0.85) * endFade);
  }
  for (let i = 0; i < 20; i++) {
    const r = rng(S + 521, i);
    const ang = r.range(0, TAU), spd = r.range(72, 205), travel = spd * (1 - Math.exp(-t * 3.8)) / 3.8;
    const px = Math.cos(ang) * (5 + travel), py = Math.sin(ang) * (5 + travel);
    if (px < -62 || px > 62 || py < -64 || py > 58) continue;
    const sp = spd * Math.exp(-t * 3.8);
    batch.addVoidSpark(px, py, Math.cos(ang) * sp, Math.sin(ang) * sp, (1 - u) * endFade, i % 3 === 0 ? 1.7 : 1.2, i % 3 === 0, 1);
  }
  if (slam > 0.12) {
    const ax = 44 * slam, ay = 28 * slam;
    batch.line(-ax, 0, ax, 0, D[6]);
    batch.line(-ax * 0.45, 0, ax * 0.45, 0, D[8]);
    batch.line(0, -ay, 0, ay, D[7]);
    batch.px(0, 0, D[0]); batch.px(-1, 0, D[0]); batch.px(1, 0, D[0]); batch.px(0, -1, D[0]); batch.px(0, 1, D[0]);
  }
  batch.flushAll();
}

// ============================================================================
// ON-HIT 5: HIT ECLIPSE FLARE (0.66s)
// ============================================================================
function renderHitEclipseFlare(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam);
  const ramp = resolveDarkRamp(fx, 'abyssal');
  const S = ((fx?.seed ?? 199) | 0) * 23;
  const endFade = 1 - smooth(0.48, 0.63, t);
  if (endFade <= 0.01) return;

  const u = seg(t, 0.0, 0.62);
  const slam = Math.exp(-Math.pow((t - 0.04) / 0.065, 2));
  const ringR = lerp(11, 46, ease.outCubic(u));
  const innerHole = lerp(0, 34, smooth(0.16, 0.88, u));
  const solidCoreR = lerp(11.5, 4.0, smooth(0.0, 0.42, u)) * (1 - smooth(0.28, 0.48, u));
  const dopplerAng = -0.55 + t * 5.5;
  const ringThick = lerp(7.5, 3.8, u);
  const breakU = smooth(0.32, 0.96, u);

  const batch = new DarkBatch(st, passes, layout.tx, layout.ty, ramp, fx?.flip ? -1 : 1);
  batch.drawHollowAbyssHalo(0, 0, Math.max(5, ringR * 0.72), Math.min(60, ringR + 14), (0.38 * slam + 0.24 * (1 - u)) * endFade);

  const box = Math.min(60, Math.ceil(ringR + 11));
  batch.drawField(8, -box, -box, box, box, t, S, [ringR, innerHole, solidCoreR, ringThick], [dopplerAng, breakU, slam, endFade]);

  for (let i = 0; i < 4; i++) {
    const a0 = (i / 4) * TAU + dopplerAng + 0.4, pts = [];
    for (let s = 0; s <= 7; s++) {
      const q = s / 7, rad = ringR + q * lerp(4, 15, u), a = a0 - q * 0.78;
      pts.push([clamp(Math.cos(a) * rad, -62, 62), clamp(Math.sin(a) * rad, -64, 58)]);
    }
    batch.addVoidRibbon(pts, lerp(2.5, 1.0, u), (1 - smooth(0.35, 1.0, u)) * endFade, i % 2 === 0, 0.14);
  }
  for (let i = 0; i < 20; i++) {
    const r = rng(S + 439, i);
    const ang = r.range(0, TAU) + t * r.sign() * 2.4, rad = lerp(10, r.range(38, 58), ease.outCubic(u));
    const px = Math.cos(ang) * rad, py = Math.sin(ang) * rad;
    if (px < -62 || px > 62 || py < -64 || py > 58) continue;
    batch.addVoidSpark(px, py, -Math.sin(ang) * 75, Math.cos(ang) * 75, (1 - u) * endFade, i % 3 === 0 ? 1.75 : 1.25, i % 3 === 0, 0.6 + 0.4 * Math.sin(t * 26 + i));
  }
  batch.flushAll();
}

// ============================================================================
// Synced Dark Stage Atmospheric Lighting & Registration
// ============================================================================
function makeDarkLighting(dur, peaks, rgb = [0.84, 0.24, 0.56], yOff = -28, floorMax = 0.62, isHit = false) {
  return (fx, t) => {
    if (t < 0 || t >= dur) return null;
    const layout = resolveUnitLayout(fx, null);
    let flash = 0;
    for (const [pt, w, amp] of peaks) {
      flash = Math.max(flash, Math.exp(-Math.pow((t - pt) / w, 2)) * amp);
    }
    const env = smooth(0.0, isHit ? 0.04 : 0.12, t) * (1 - smooth(dur * 0.72, dur, t));
    const power = clamp(env * (isHit ? 0.42 : 0.65) + flash * (isHit ? 0.40 : 0.60), 0, 1);
    return {
      elementLight: {
        element: 'Dark',
        rgb,
        intensity: power * (isHit ? 0.52 : 0.84),
        heat: power * (isHit ? 0.52 : 0.84),
        x: layout.tx,
        y: layout.ty + yOff,
        radius: isHit ? 0.22 : 0.36,
        floor: power * floorMax,
        dim: isHit ? 0 : env * 0.24,
        flash: isHit ? 0 : flash * 0.16,
      },
      bloomBoost: 0.92 + flash * 0.18,
    };
  };
}

export function registerDarkHybridVfx(register) {
  const bloomOpts = {
    pureGpu: true,
    brightThresh: 1.48,
    bloomTight: 0.72,
    bloomMed: 0.58,
    bloomWide: 0.48,
    exposure: 1.0,
  };

  register('void-collapse', {
    duration: 2.65,
    ...bloomOpts,
    renderBack: null,
    renderFront: (ctx, layout, t) => renderVoidCollapse(ctx.st, ctx.passes, layout.fx, t, layout.cam),
    getLighting: makeDarkLighting(2.65, [[0.48, 0.09, 0.55], [0.75, 0.11, 1.0], [0.99, 0.10, 0.65]], [0.84, 0.24, 0.56], -28, 0.62, false),
  });

  register('umbral-rend', {
    duration: 2.15,
    ...bloomOpts,
    renderBack: null,
    renderFront: (ctx, layout, t) => renderUmbralRend(ctx.st, ctx.passes, layout.fx, t, layout.cam),
    getLighting: makeDarkLighting(2.15, [[0.09, 0.08, 0.65], [0.33, 0.09, 0.95], [0.48, 0.14, 0.72]], [0.82, 0.22, 0.64], -24, 0.54, false),
  });

  register('eclipse-judgment', {
    duration: 2.85,
    ...bloomOpts,
    renderBack: null,
    renderFront: (ctx, layout, t) => renderEclipseJudgment(ctx.st, ctx.passes, layout.fx, t, layout.cam),
    getLighting: makeDarkLighting(2.85, [[0.56, 0.09, 0.70], [0.73, 0.12, 1.0], [1.15, 0.25, 0.65]], [0.86, 0.22, 0.52], -44, 0.66, false),
  });

  register('nightfall-vortex', {
    duration: 2.55,
    ...bloomOpts,
    renderBack: null,
    renderFront: (ctx, layout, t) => renderNightfallVortex(ctx.st, ctx.passes, layout.fx, t, layout.cam),
    getLighting: makeDarkLighting(2.55, [[0.40, 0.14, 0.85], [1.00, 0.35, 0.70]], [0.76, 0.22, 0.74], -48, 0.58, false),
  });

  register('cataclysm-lance', {
    duration: 1.85,
    ...bloomOpts,
    renderBack: null,
    renderFront: (ctx, layout, t) => renderCataclysmLance(ctx.st, ctx.passes, layout.fx, t, layout.cam),
    getLighting: makeDarkLighting(1.85, [[0.28, 0.08, 0.60], [0.75, 0.11, 1.0]], [0.88, 0.24, 0.50], -18, 0.52, false),
  });

  register('shadow-needle-pierce', {
    duration: 1.30,
    ...bloomOpts,
    renderBack: null,
    renderFront: (ctx, layout, t) => renderShadowNeedlePierce(ctx.st, ctx.passes, layout.fx, t, layout.cam),
    getLighting: makeDarkLighting(1.30, [[0.28, 0.08, 0.82]], [0.64, 0.30, 0.96], -24, 0.44, false),
  });

  register('hit-black-flash', {
    duration: 0.60,
    ...bloomOpts,
    renderBack: null,
    renderFront: (ctx, layout, t) => renderHitBlackFlash(ctx.st, ctx.passes, layout.fx, t, layout.cam),
    getLighting: makeDarkLighting(0.60, [[0.04, 0.06, 0.90]], [0.88, 0.26, 0.56], 0, 0.36, true),
  });

  register('hit-void-rend', {
    duration: 0.58,
    ...bloomOpts,
    renderBack: null,
    renderFront: (ctx, layout, t) => renderHitVoidRend(ctx.st, ctx.passes, layout.fx, t, layout.cam),
    getLighting: makeDarkLighting(0.58, [[0.03, 0.05, 0.85], [0.10, 0.06, 0.90]], [0.86, 0.24, 0.62], 0, 0.36, true),
  });

  register('hit-gravity-pinch', {
    duration: 0.64,
    ...bloomOpts,
    renderBack: null,
    renderFront: (ctx, layout, t) => renderHitGravityPinch(ctx.st, ctx.passes, layout.fx, t, layout.cam),
    getLighting: makeDarkLighting(0.64, [[0.18, 0.06, 0.92]], [0.82, 0.24, 0.66], 0, 0.36, true),
  });

  register('hit-umbra-shatter', {
    duration: 0.62,
    ...bloomOpts,
    renderBack: null,
    renderFront: (ctx, layout, t) => renderHitUmbraShatter(ctx.st, ctx.passes, layout.fx, t, layout.cam),
    getLighting: makeDarkLighting(0.62, [[0.03, 0.06, 0.88]], [0.86, 0.24, 0.54], 0, 0.36, true),
  });

  register('hit-eclipse-flare', {
    duration: 0.66,
    ...bloomOpts,
    renderBack: null,
    renderFront: (ctx, layout, t) => renderHitEclipseFlare(ctx.st, ctx.passes, layout.fx, t, layout.cam),
    getLighting: makeDarkLighting(0.66, [[0.04, 0.07, 0.90]], [0.88, 0.26, 0.52], 0, 0.36, true),
  });
}
