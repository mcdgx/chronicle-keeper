// Pure-GPU 1:1 WebGL2 High-Voltage Lightning Engine for Chronicle Keeper & Studio
// Exact mathematical GPU port of CK_LIGHTNING_LIB + ALL 33 Lightning effects:
//   Combat Spells & Buffs/Debuffs (17): sky-judgment, spark-jolt-arc, thundara-strike,
//     thundara-burst, tempest-spear, storm-cage, arc-whip, fulgur-nova, rail-surge,
//     volt-orb, chain-surge, thunder-ring, overcharge-buff, buff-overcharge, debuff-shock,
//     chain-lightning-cast, ck-bench-volt-judgment
//   On-Hit Bursts (6): hit-arc-snap, hit-plasma-pop, hit-fork-lash, hit-volt-shatter,
//     hit-ground-jolt, spark-burst
//   Ambient & After-Effects (10): after-channel-fade, after-scorch-veins, after-spark-settle,
//     after-corona-drift, after-tesla-hum, static-motes, ion-updraft, volt-afterglow,
//     storm-sparks, ground-arcs

import {
  TAU, clamp, lerp, seg, smooth, ease, rand, rng, wrap, noise1, noise2,
  hexToRgb01, mixRgb, invAcesRgb, scaleRgb, packRgbArray,
  resolveUnitLayout, GLSL_NOISE_CORE, BOX_VS, GpuDraw2D,
} from './vfx-gpu-core.js';

const loopNoise = (u, rad = 1.8, seed = 0) => noise2(Math.cos(u * TAU) * rad, Math.sin(u * TAU) * rad, seed);

// ============================================================================
// Inverse-ACES High-Voltage Lightning Palette Calibration
// ============================================================================
const CK_LIGHTNING_HEX = [
  '#349cff', '#44b6ff', '#58ceff', '#70e0ff', '#8cedff',
  '#aef5ff', '#cffaff', '#ecfdff', '#ffffff',
];

function buildCalibratedVoltRamp(hexList) {
  const rawF = hexList.map(hexToRgb01);
  const rawH = [...rawF].reverse(); // hot-first: H[0]=#ffffff .. H[8]=#349cff
  const H = rawH.map((c, i) => {
    if (i === 0) return scaleRgb(c, 1.65);
    if (i === 1) return scaleRgb(c, 1.34);
    if (i === 2) return scaleRgb(invAcesRgb(c), 1.06);
    return invAcesRgb(c);
  });
  const hFlat = packRgbArray(H);
  const glowHot = scaleRgb(mixRgb(rawH[1], rawH[2], 0.45), 1.50);
  const glowMid = scaleRgb(mixRgb(rawH[3], rawH[4], 0.50), 1.38);
  const glowDeep = scaleRgb(mixRgb(rawH[5], rawH[6], 0.50), 1.24);
  return { H, hFlat, glowHot, glowMid, glowDeep };
}

const VOLT_RAMPS = {
  lightning: buildCalibratedVoltRamp(CK_LIGHTNING_HEX),
};

function resolveVoltRamp(fx) {
  const p = fx?.palette;
  if (Array.isArray(p) && p.length >= 9 && typeof p[0] === 'string') {
    const key = p.join('|');
    if (!VOLT_RAMPS[key]) VOLT_RAMPS[key] = buildCalibratedVoltRamp(p.slice(0, 9));
    return VOLT_RAMPS[key];
  }
  return VOLT_RAMPS.lightning;
}

function ckVoltFlicker(t, seed = 1) {
  return (
    0.94 +
    0.08 * Math.sin(t * 27.3 + seed * 1.9) +
    0.06 * Math.sin(t * 43.1 + seed * 3.7) +
    0.05 * noise1(t * 19.5, seed + 23)
  );
}

function ckVoltLoopFlicker(phase, seed = 1) {
  const a = phase * TAU;
  return (
    0.94 +
    0.07 * Math.sin(a * 6 + seed * 1.9) +
    0.05 * Math.sin(a * 11 + seed * 3.7) +
    0.05 * loopNoise(phase, 3.2, seed + 23)
  );
}

function voltToRampIndex(energy) {
  if (energy >= 0.95) return 0;
  if (energy >= 0.85) return 1;
  if (energy >= 0.73) return 2;
  if (energy >= 0.60) return 3;
  if (energy >= 0.47) return 4;
  if (energy >= 0.34) return 5;
  if (energy >= 0.23) return 6;
  if (energy >= 0.14) return 7;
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

function makeBoltTree(seed, x0, y0, x1, y1, opts = {}) {
  const R = typeof seed === 'number' ? rng(seed, 701) : seed;
  const jag = opts.jag ?? 0.24;
  const forks = opts.forks ?? 0.42;
  const maxDepth = opts.maxDepth ?? 2;
  const bow = opts.bow ?? 0;
  const segLen = opts.segLen ?? 3.6;
  const out = [];

  const buildBranch = (ax, ay, bx, by, w, depth, localBow) => {
    const L = Math.hypot(bx - ax, by - ay);
    if (L < 2) return;
    let pts;
    if (Math.abs(localBow) > 0.5) {
      const nx = -(by - ay) / L;
      const ny = (bx - ax) / L;
      pts = [[ax, ay], [(ax + bx) * 0.5 + nx * localBow, (ay + by) * 0.5 + ny * localBow], [bx, by]];
    } else {
      pts = [[ax, ay], [bx, by]];
    }
    let off = L * jag * (Math.abs(localBow) > 0.5 ? 0.65 : 1.0);
    const targetPts = Math.min(84, Math.max(4, Math.ceil(L / segLen) + 1));
    while (pts.length < targetPts) {
      const nxt = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const [px0, py0] = pts[i];
        const [px1, py1] = pts[i + 1];
        const dl = Math.hypot(px1 - px0, py1 - py0) || 1;
        const o = R.range(-off, off);
        nxt.push([
          (px0 + px1) * 0.5 + (-(py1 - py0) / dl) * o,
          (py0 + py1) * 0.5 + ((px1 - px0) / dl) * o,
        ]);
        nxt.push([px1, py1]);
      }
      pts = nxt;
      off *= 0.52;
    }
    out.push({ pts, w });

    if (depth < maxDepth && pts.length > 5) {
      const chance = forks / (1 + depth * 0.85) / Math.max(3.5, pts.length / 5.5);
      for (let i = 2; i < pts.length - 2; i++) {
        if (R.chance(chance)) {
          const [fx, fy] = pts[i];
          const [tx, ty] = pts[Math.min(pts.length - 1, i + 2)];
          const baseAng = Math.atan2(ty - fy, tx - fx);
          const ang = baseAng + R.sign() * R.range(0.32, 0.92);
          const flen = (L * (1 - (i / pts.length) * 0.65)) * R.range(0.24, 0.52);
          buildBranch(fx, fy, fx + Math.cos(ang) * flen, fy + Math.sin(ang) * flen, w * 0.56, depth + 1, 0);
        }
      }
    }
  };

  buildBranch(x0, y0, x1, y1, opts.w ?? 1, 0, bow);
  return out;
}

function writheBoltTree(tree, phaseOrTime, amp = 2.6, freq = 6.0, speed = 14.0, pinEnd = true, isLoopPhase = false) {
  const wt = isLoopPhase ? phaseOrTime * TAU * speed : phaseOrTime * speed;
  return tree.map((br, bi) => {
    const pts = br.pts;
    const n = pts.length;
    if (n < 2) return br;
    const [sx, sy] = pts[0];
    const [ex, ey] = pts[n - 1];
    const L = Math.hypot(ex - sx, ey - sy) || 1;
    const nx = -(ey - sy) / L;
    const ny = (ex - sx) / L;
    const moved = new Array(n);
    for (let i = 0; i < n; i++) {
      const u = i / (n - 1);
      const pin = pinEnd ? Math.sin(u * Math.PI) : smooth(0, 0.25, u);
      const wave =
        Math.sin(u * freq - wt + bi * 2.1) * 0.68 +
        Math.sin(u * freq * 2.0 + wt * 1.4 + bi * 4.3) * 0.32;
      const d = wave * amp * pin * (br.w >= 1 ? 1 : 0.72);
      moved[i] = [pts[i][0] + nx * d, pts[i][1] + ny * d];
    }
    return { pts: moved, w: br.w };
  });
}

const CRACK_CACHE = new Map();
function makeLichtenbergCracks(seed, count = 10, minLen = 22, maxLen = 58) {
  const key = `${seed}|${count}|${minLen}|${maxLen}`;
  const cached = CRACK_CACHE.get(key);
  if (cached) return cached;
  const R = rng(seed, 521);
  const cracks = [];
  const addBranch = (x, y, a, len, t0, wide, depth) => {
    const pts = [[x, y]];
    for (let d = 0; d < len; d += 2.3) {
      a += R.range(-0.56, 0.56);
      x += Math.cos(a) * 2.3;
      y += Math.sin(a) * 0.90;
      pts.push([x, y]);
    }
    cracks.push({ pts, t0, grow: R.range(0.14, 0.26), wide });
    if (depth < 1 && pts.length > 6) {
      const j = R.int(3, pts.length - 3);
      addBranch(
        pts[j][0], pts[j][1],
        a + R.sign() * R.range(0.45, 1.02),
        len * R.range(0.32, 0.56),
        t0 + R.range(0.06, 0.14),
        false,
        depth + 1
      );
    }
  };
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + R.range(-0.20, 0.20);
    addBranch(R.range(-1.8, 1.8), R.range(-0.6, 0.6), a, R.range(minLen, maxLen), R.range(0, 0.10), true, 0);
  }
  if (CRACK_CACHE.size > 128) CRACK_CACHE.clear();
  CRACK_CACHE.set(key, cracks);
  return cracks;
}

// ============================================================================
// Shared GLSL Lightning Shaders (1:1 Port of CK_LIGHTNING_LIB)
// ============================================================================
const GLSL_VOLT_COMMON = `
${GLSL_NOISE_CORE}
float plasmaTurbulence(float x, float y, float t, int seed, float freq, float vx, float vy) {
  float sx = (x + t * vx) * freq;
  float sy = (y + t * vy) * freq;
  float wx = noise2(sx + 9.4, sy * 0.9 - t * 1.35, seed + 17) * 1.65;
  float wy = noise2(sx - 6.3 + t * 0.85, sy * 0.9 + 4.7, seed + 53) * 1.55;
  float n1 = noise2(sx + wx, sy + wy, seed + 97);
  float n2 = noise2((sx + wx * 0.72) * 2.15, (sy + wy * 0.72) * 2.15 + t * 2.4, seed + 149);
  float billow = 0.5 + 0.34 * n1 + 0.16 * n2;
  float ridge = 1.0 - abs(n2);
  float filament = ridge * ridge * ridge;
  return clamp(billow * 0.54 + filament * 0.46, 0.0, 1.0);
}
float plasmaTurbulenceLoop(float x, float y, float phase, int seed, float freq, float scrollX, float scrollY, int period) {
  int px = abs(scrollX) > 0.001 ? period : 0;
  int py = abs(scrollY) > 0.001 ? period : 0;
  float sx = x * freq + phase * scrollX;
  float sy = y * freq + phase * scrollY;
  float pa = phase * 6.283185307;
  float ox = cos(pa) * 0.72;
  float oy = sin(pa) * 0.72;
  float wx = tileNoise(sx + 5.1 + ox, sy + 2.3 + oy, px, py, seed + 17) * 1.55;
  float wy = tileNoise(sx - 3.9 - oy, sy + 6.1 + ox, px, py, seed + 53) * 1.45;
  float n1 = tileNoise(sx + wx, sy + wy, px, py, seed + 97);
  float n2 = tileNoise((sx + wx * 0.7) * 2.0, (sy + wy * 0.7) * 2.0, px * 2, py * 2, seed + 149);
  float billow = 0.5 + 0.34 * n1 + 0.16 * n2;
  float ridge = 1.0 - abs(n2);
  float filament = ridge * ridge * ridge;
  return clamp(billow * 0.54 + filament * 0.46, 0.0, 1.0);
}
float loopNoise1(float u, float rad, int seed) {
  float a = fract(u) * 6.283185307;
  return noise2(cos(a) * rad, sin(a) * rad, seed);
}
int voltToIdx(float e) {
  if (e >= 0.95) return 0;
  if (e >= 0.85) return 1;
  if (e >= 0.73) return 2;
  if (e >= 0.60) return 3;
  if (e >= 0.47) return 4;
  if (e >= 0.34) return 5;
  if (e >= 0.23) return 6;
  if (e >= 0.14) return 7;
  return 8;
}
vec3 voltColorAt(int idx, vec4 H[9]) {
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
vec3 shadeVoltEnergy(float energy, float emitStrength, vec4 H[9]) {
  int idx = voltToIdx(energy);
  vec3 c = voltColorAt(idx, H);
  float hotness = clamp((energy - 0.12) / 0.88, 0.0, 1.0);
  float k = (0.14 + 0.86 * hotness * hotness) * emitStrength;
  vec3 emitC = voltColorAt(max(0, idx - 1), H);
  return c + emitC * (k * 0.36);
}
`;

const LIGHTNING_SHADERS = {
  // Mode 0: drawGroundArcPool (additive glow)
  // Mode 1: volt-afterglow center crucible (opaque stepped plasma)
  poolFS: `#version 300 es
precision highp float;
out vec4 fragColor;
uniform vec2 u_origin;
uniform float u_flipX;
uniform int u_mode;
uniform float u_time;
uniform vec4 u_p0;
uniform vec4 u_H[9];
uniform vec3 u_glowHot;
uniform vec3 u_glowMid;
uniform vec3 u_glowDeep;
${GLSL_VOLT_COMMON}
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
    if (k < 0.004) discard;
    vec3 col = f > 0.58 ? u_glowHot : (f > 0.25 ? u_glowMid : u_glowDeep);
    fragColor = vec4(col * k, 0.0);
    return;
  }
  // Mode 1: volt-afterglow center crucible core
  float breath = u_p0.x, fl = u_p0.y;
  float d = length(vec2(p.x / 15.0, p.y / 6.2));
  if (d > 1.0) discard;
  float e = clamp((1.0 - d) * (0.72 + 0.28 * breath) * fl, 0.0, 0.98);
  if (e < 0.14) discard;
  int idx = voltToIdx(e);
  vec3 c = voltColorAt(idx, u_H) + voltColorAt(max(0, idx - 1), u_H) * (e * 0.22);
  fragColor = vec4(c, 1.0);
}`,

  // Instanced Integer-Snapped Solid-Pixel Capsule Shader (Zero-Overdraw Bolt Trees!)
  boltSegVS: `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad;
layout(location = 1) in vec4 a_seg;     // ax, ay, bx, by in local coords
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
  float pad = max(1.0, a_colRad.w) + 1.6;
  float minX = min(a_seg.x, a_seg.z) - pad;
  float maxX = max(a_seg.x, a_seg.z) + pad;
  float minY = min(a_seg.y, a_seg.w) - pad;
  float maxY = max(a_seg.y, a_seg.w) + pad;
  vec2 loc = vec2(mix(minX, maxX, a_quad.x * 0.5 + 0.5), mix(minY, maxY, a_quad.y * 0.5 + 0.5));
  vec2 px = vec2(u_origin.x + loc.x * u_flipX, u_origin.y + loc.y);
  vec2 ndc = vec2((px.x / 480.0) * 2.0 - 1.0, 1.0 - (px.y / 270.0) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}`,

  boltSegFS: `#version 300 es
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
  vec2 a = v_seg.xy;
  vec2 b = v_seg.zw;
  vec2 pa = p - a;
  vec2 ba = b - a;
  float denom = dot(ba, ba);
  float h = denom > 0.0001 ? clamp(dot(pa, ba) / denom, 0.0, 1.0) : 0.0;
  float d = length(pa - ba * h);
  float rad = max(0.51, v_colRad.w);
  if (d > rad) discard;
  fragColor = vec4(v_colRad.rgb, 1.0);
}`,

  // Mega Unified Pure-GPU Plasma Field Shader (All 29 CK_LIGHTNING_LIB Field Modes!)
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
${GLSL_VOLT_COMMON}

vec2 whipCurveGL(float u, float t, float phase) {
  float x = u * 186.0;
  float waveTravel = sin(u * 5.2 - phase * 10.5) * mix(8.0, 34.0, pow(max(0.0, u), 0.85));
  float arcLift = -sin(u * 3.14159265) * 18.0;
  float micro = sin(u * 14.0 - t * 34.0) * 3.0 * u;
  return vec2(x, arcLift + waveTravel + micro);
}

void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = vec2((pix.x - u_origin.x) * u_flipX, pix.y - u_origin.y);
  float x = p.x, y = p.y;
  float t = u_time;
  int S = u_seed;
  float energy = 0.0;

  if (u_mode == 0) {
    // sky-judgment / thunder-ring pre-strike ignition core: p0=(coreR, fade, yScale, mult), p1=(freq, vy, seedOff, c0)
    float coreR = u_p0.x, fade = u_p0.y, yScale = u_p0.z, mult = u_p0.w;
    float d = length(vec2(x, (y + 1.0) * yScale)) / max(1.0, coreR);
    if (d > 1.25) discard;
    float turb = plasmaTurbulence(x, y, t, S + int(u_p1.z), u_p1.x, 0.0, u_p1.y);
    energy = clamp((u_p1.w - d) * (0.68 + 0.48 * turb) * fade * mult, 0.0, 1.08);
  }
  else if (u_mode == 1) {
    // sky-judgment cylindrical corona + helical discharge ribbon: p0=(coronaH, coronaR, topX, peakK)
    float coronaH = u_p0.x, coronaR = u_p0.y, topX = u_p0.z, peakK = u_p0.w;
    float v = clamp(-y / max(1.0, coronaH), 0.0, 1.0);
    float sway = topX * v * 0.85 + sin(v * 5.2 - t * 18.0) * 3.5 * sin(v * 3.14159265);
    float dx = abs(x - sway);
    float localR = coronaR * (1.28 - 0.72 * v);
    if (dx > localR * 1.45) discard;
    float q = dx / max(1.0, localR);
    float turb = plasmaTurbulence(x * 0.95, y * 0.85, t, S + 71, 0.11, 0.0, 140.0);
    float helix = pow(0.5 + 0.5 * sin(v * 13.5 - t * 24.0 + (x - sway) * 0.18), 5.0);
    float shape = clamp(1.0 - q + (turb - 0.44) * 0.85, 0.0, 1.1) * (1.0 - smoothstep(0.75, 1.0, v));
    if (shape <= 0.08) discard;
    energy = (shape * (0.24 + 0.50 * turb) + helix * 0.34 * clamp(1.0 - q, 0.0, 1.0)) * peakK;
  }
  else if (u_mode == 2) {
    // spark-jolt-arc contact starburst: p0=(TX, TY, coreEnv, 0)
    float dx = (x - u_p0.x) / 16.0, dy = (y - u_p0.y) / 14.0;
    float d = length(vec2(dx, dy));
    if (d > 1.30) discard;
    float n = plasmaTurbulence(x, y, t, S + 37, 0.13, -38.0, 52.0);
    energy = clamp((1.16 - d) * (0.48 + 0.76 * n) * u_p0.z * 0.94, 0.0, 1.02);
  }
  else if (u_mode == 3) {
    // thundara-strike / thundara-burst overhead knot or impact shell:
    // p0=(cy, rx, ry, env), p1=(sx, sy, freq, vx), p2=(vy, seedOff, baseOff, turbMul), p3=(dMax, c0, c1, minVal)
    float cy = u_p0.x, rx = max(4.0, u_p0.y), ry = max(4.0, u_p0.z), env = u_p0.w;
    float d = length(vec2(x / rx, (y - cy) / ry));
    if (d > u_p3.x) discard;
    float turb = plasmaTurbulence(x * u_p1.x, (y - cy) * u_p1.y, t, S + int(u_p2.y), u_p1.z, u_p1.w, u_p2.x);
    float val = clamp(u_p3.y - d + (turb - u_p2.z) * u_p2.w, 0.0, 1.16);
    if (val <= u_p3.w) discard;
    energy = val * (u_p3.z + 0.66 * turb) * env;
  }
  else if (u_mode == 4) {
    // tempest-spear sky forge vortex: p0=(SRC_X, SRC_Y, forgeR, fade), p1=(ux, uy, buildU, 0)
    float rx = x - u_p0.x, ry = y - u_p0.y;
    float ux = u_p1.x, uy = u_p1.y, nx = -uy, ny = ux;
    float along = rx * ux + ry * uy;
    float perp = rx * nx + ry * ny;
    float d = length(vec2(along * 0.65, perp * 1.25)) / max(2.0, u_p0.z);
    if (d > 1.35) discard;
    float turb = plasmaTurbulence(x, y, t, S + 41, 0.13, -ux * 85.0, -uy * 85.0);
    float shape = clamp(1.12 - d + (turb - 0.42) * 0.72, 0.0, 1.15);
    if (shape <= 0.06) discard;
    energy = shape * (0.38 + 0.72 * turb) * u_p0.w * (0.65 + 0.55 * u_p1.z);
  }
  else if (u_mode == 5) {
    // tempest-spear diagonal plasma wake: p0=(SRC_X, SRC_Y, axisLen, wakeRMax), p1=(ux, uy, peakK, 0)
    float rx = x - u_p0.x, ry = y - u_p0.y;
    float ux = u_p1.x, uy = u_p1.y, nx = -uy, ny = ux;
    float u = (rx * ux + ry * uy) / max(1.0, u_p0.z);
    if (u < -0.06 || u > 1.06) discard;
    float sway = sin(u * 5.8 - t * 20.0) * 3.0 * sin(clamp(u, 0.0, 1.0) * 3.14159265);
    float pCoord = rx * nx + ry * ny;
    float perp = abs(pCoord - sway);
    float tailPinch = smoothstep(-0.04, 0.22, u);
    float impactFlare = 0.62 + 0.78 * pow(clamp(u, 0.0, 1.0), 1.35);
    float localR = u_p0.w * (0.28 + 0.72 * tailPinch) * impactFlare;
    if (perp > localR * 1.48) discard;
    float q = perp / max(1.2, localR);
    float turb = plasmaTurbulence(x * 0.92, y * 0.92, t, S + 79, 0.108, -ux * 150.0, -uy * 150.0);
    float helix1 = pow(0.5 + 0.5 * sin(u * 14.5 - t * 28.0 + pCoord * 0.17), 5.0);
    float helix2 = pow(0.5 + 0.5 * cos(u * 11.0 - t * 22.0 - pCoord * 0.19), 5.0);
    float endMask = (1.0 - smoothstep(0.95, 1.06, u)) * smoothstep(-0.06, 0.06, u);
    float shape = clamp(1.0 - q + (turb - 0.43) * 0.86, 0.0, 1.12) * endMask;
    if (shape <= 0.07) discard;
    energy = (shape * (0.24 + 0.50 * turb) + (helix1 * 0.28 + helix2 * 0.18) * clamp(1.0 - q, 0.0, 1.0)) * u_p1.z;
  }
  else if (u_mode == 6) {
    // storm-cage vertical pylon sheath: p0=(cx, cy, topY, colR), p1=(pPow, 0, 0, 0)
    float cx = u_p0.x, cy = u_p0.y, topY = u_p0.z, colR = u_p0.w;
    float v = clamp((cy - y) / max(20.0, cy - topY), 0.0, 1.0);
    float dx = abs(x - cx);
    float lr = colR * (1.15 - 0.65 * v);
    if (dx > lr * 1.4) discard;
    float q = dx / max(1.0, lr);
    float turb = plasmaTurbulence(x, y, t, S, 0.125, 0.0, 130.0);
    float shape = clamp(1.0 - q + (turb - 0.44) * 0.80, 0.0, 1.1) * (1.0 - smoothstep(0.74, 1.0, v));
    if (shape <= 0.08) discard;
    energy = shape * (0.28 + 0.56 * turb) * u_p1.x * 0.82;
  }
  else if (u_mode == 7) {
    // storm-cage central implosion plasma column: p0=(burstR, burstH, impEnv, 0)
    float burstR = u_p0.x, burstH = u_p0.y, impEnv = u_p0.z;
    float v = clamp(-y / max(1.0, burstH), 0.0, 1.0);
    float dx = abs(x);
    float localR = burstR * (1.05 - 0.62 * v);
    if (dx > localR * 1.45) discard;
    float q = dx / max(1.0, localR);
    float turb = plasmaTurbulence(x * 0.9, y * 0.85, t, S + 601, 0.105, 0.0, 155.0);
    float shape = clamp(1.0 - q + (turb - 0.42) * 0.88, 0.0, 1.15) * (1.0 - smoothstep(0.70, 1.0, v));
    if (shape <= 0.08) discard;
    energy = shape * (0.28 + 0.58 * turb) * impEnv * 1.08;
  }
  else if (u_mode == 8) {
    // circular boiling node (arc-whip hand coil / rail-surge muzzle / chain-surge muzzle & target):
    // p0=(cx, cy, r, env), p1=(xScale, freq, vx, seedOff), p2=(heartBoost, c0, 0, 0)
    float dx = x - u_p0.x, dy = y - u_p0.y, r = max(2.0, u_p0.z);
    float d = length(vec2(dx * u_p1.x, dy)) / r;
    if (d > 1.42) discard;
    float turb = plasmaTurbulence(u_p2.z > 0.5 ? dx : x, dy, t, S + int(u_p1.w), u_p1.y, u_p1.z, 0.0);
    float sh = clamp(u_p2.y - (d - (turb - 0.42) * u_p2.w), 0.0, 1.12);
    if (sh <= 0.06) discard;
    float heart = u_p2.x > 0.001 ? exp(-(dx * dx + dy * dy) / max(8.0, r * r * 0.24)) * u_p2.x : 0.0;
    energy = (sh * (u_p2.x > 0.001 ? (0.28 + 0.58 * turb) : (0.40 + 0.68 * turb)) + heart) * u_p0.w;
  }
  else if (u_mode == 9) {
    // arc-whip sweeping plasma ribbon wake: p0=(tailU, headU, phase, lashPow), p1=(crackFlash, recoilFlash, xStart, xEnd)
    float tailU = u_p0.x, headU = u_p0.y, phase = u_p0.z, lashPow = u_p0.w;
    float uApprox = clamp(x / 186.0, tailU, headU);
    vec2 cp = whipCurveGL(uApprox, t, phase);
    float dy = abs(y - cp.y);
    float localR = mix(7.5, 13.5, sin(uApprox * 3.14159265)) * (0.72 + 0.38 * u_p1.x + 0.25 * u_p1.y);
    if (dy > localR * 1.48) discard;
    float dxEnd = max(0.0, max(u_p1.z - x, x - u_p1.w));
    float d = length(vec2(dxEnd * 1.3, dy));
    if (d > localR * 1.48) discard;
    float q = d / max(1.0, localR);
    float turb = plasmaTurbulence(x * 0.92, y * 0.96, t, S + 73, 0.115, -155.0, 18.0);
    float helix = pow(0.5 + 0.5 * sin(uApprox * 16.0 - t * 28.0 + (y - cp.y) * 0.22), 5.0);
    float shape = clamp(1.0 - q + (turb - 0.44) * 0.85, 0.0, 1.12);
    if (shape <= 0.08) discard;
    energy = (shape * (0.24 + 0.52 * turb) + helix * 0.30 * clamp(1.0 - q, 0.0, 1.0)) * lashPow * 0.92;
  }
  else if (u_mode == 10) {
    // fulgur-nova implosion core: p0=(coreR, cFade, stallU, 0)
    float d = length(vec2(x, y)) / max(2.0, u_p0.x);
    if (d > 1.38) discard;
    float ang = atan(y, x);
    float turb = plasmaTurbulence(x * 1.1, y * 1.1, t, S + 17, 0.14, cos(ang) * 70.0, sin(ang) * 70.0);
    float shape = clamp(1.12 - d + (turb - 0.42) * 0.76, 0.0, 1.15);
    if (shape <= 0.07) discard;
    energy = shape * (0.42 + 0.68 * turb) * u_p0.y * (0.75 + 0.45 * u_p0.z);
  }
  else if (u_mode == 11) {
    // fulgur-nova expanding spherical plasma wave shell: p0=(shellR, thickR, expU, peakK)
    float shellR = u_p0.x, thickR = u_p0.y, expU = u_p0.z, peakK = u_p0.w;
    float r = length(vec2(x, y * 1.12));
    float distToWave = abs(r - shellR);
    float coreMask = r < shellR * 0.52 ? clamp(1.0 - r / (shellR * 0.52), 0.0, 1.0) * (1.0 - expU * 0.78) : 0.0;
    if (distToWave > thickR * 1.55 && coreMask <= 0.05) discard;
    float turb = plasmaTurbulence(x * 0.88, y * 0.94, t, S + 173, 0.105, 0.0, 80.0);
    float waveShape = clamp(1.0 - distToWave / max(1.0, thickR) + (turb - 0.44) * 0.92, 0.0, 1.12);
    float combined = max(waveShape * 0.95, coreMask * (0.65 + 0.55 * turb));
    if (combined <= 0.08) discard;
    energy = combined * (0.28 + 0.58 * turb) * peakK;
  }
  else if (u_mode == 12) {
    // rail-surge horizontal plasma rail-beam: p0=(curX1, beamR, beamK, 0)
    float curX1 = u_p0.x, beamR = u_p0.y, beamK = u_p0.z;
    if (x < -4.0 || x > curX1 + 4.0) discard;
    float u = clamp(x / 204.0, 0.0, 1.0);
    float prof = (0.75 + 0.35 * sin(u * 3.14159265 * 0.85)) * smoothstep(-0.04, 0.06, u) * (1.0 - smoothstep(0.95, 1.04, u));
    float localR = beamR * prof;
    float dy = abs(y);
    if (dy > localR * 1.48) discard;
    float q = dy / max(1.2, localR);
    float turb = plasmaTurbulence(x * 0.82, y * 1.02, t, S + 83, 0.105, -240.0, 0.0);
    float helix1 = pow(0.5 + 0.5 * sin(u * 18.0 - t * 36.0 + y * 0.20), 5.0);
    float helix2 = pow(0.5 + 0.5 * cos(u * 14.0 - t * 28.0 - y * 0.22), 5.0);
    float shape = clamp(1.0 - q + (turb - 0.43) * 0.86, 0.0, 1.15);
    if (shape <= 0.08) discard;
    float coreBoost = exp(-q * q * 7.5) * 0.42;
    energy = (shape * (0.24 + 0.50 * turb) + coreBoost + (helix1 * 0.28 + helix2 * 0.18) * clamp(1.0 - q, 0.0, 1.0)) * beamK;
  }
  else if (u_mode == 13) {
    // hit-arc-snap central plasma cell: p0=(cellR, cellFade, heroMult, 0)
    float d = length(vec2(x, y)) / max(2.0, u_p0.x);
    if (d > 1.25) discard;
    float turb = plasmaTurbulence(x, y, t, S + 11, 0.14, 42.0, -56.0);
    float shape = clamp(1.06 - d + (turb - 0.44) * 0.78, 0.0, 1.12);
    if (shape <= 0.07) discard;
    energy = shape * (0.34 + 0.66 * turb) * u_p0.y * u_p0.z;
  }
  else if (u_mode == 14) {
    // hit-plasma-pop rupturing elliptical cell: p0=(maxR, holeIn, cellFade, heroFlag)
    float maxR = max(2.0, u_p0.x), holeIn = u_p0.y, cellFade = u_p0.z, hero = u_p0.w;
    float rx = x * 0.92 + y * 0.22;
    float ry = -x * 0.22 + y * 1.06;
    float r = length(vec2(rx, ry));
    if (r > maxR * 1.32) discard;
    float q = r / maxR;
    float turb = plasmaTurbulence(x * 1.08, y * 1.08, t, S + 17, 0.145, 0.0, 95.0);
    float hollow = holeIn > 0.001 ? smoothstep(0.18, 0.62, q + turb * 0.35) : 1.0;
    float shape = clamp(1.06 - q + (turb - 0.44) * 0.96, 0.0, 1.15) * mix(1.0, hollow, holeIn * 0.85);
    if (shape <= 0.09) discard;
    float coreHit = hero > 0.5 ? exp(-q * q * 4.5) * 0.45 : 0.0;
    energy = (shape * (0.24 + 0.58 * turb) + coreHit) * cellFade * (hero > 0.5 ? 1.15 : 0.92);
  }
  else if (u_mode == 15) {
    // hit-fork-lash diagonal cleave barbed wake: p0=(AX, AY, len, wakeR), p1=(ux, uy, sweepU, wakeFade)
    float rx = x - u_p0.x, ry = y - u_p0.y;
    float ux = u_p1.x, uy = u_p1.y, nx = -uy, ny = ux;
    float u = (rx * ux + ry * uy) / max(1.0, u_p0.z);
    if (u < -0.04 || u > u_p1.z + 0.04) discard;
    float perp = abs(rx * nx + ry * ny);
    float localR = u_p0.w * (0.45 + 0.55 * sin(clamp(u, 0.0, 1.0) * 3.14159265));
    if (perp > localR * 1.4) discard;
    float q = perp / max(1.2, localR);
    float turb = plasmaTurbulence(x, y, t, S + 13, 0.125, -ux * 130.0, -uy * 130.0);
    float barb = pow(0.5 + 0.5 * sin(u * 16.0 - perp * 0.45 - t * 24.0), 4.0) * 0.26;
    float shape = clamp(1.02 - q + (turb - 0.43) * 0.80, 0.0, 1.10);
    if (shape <= 0.07) discard;
    energy = (shape * (0.28 + 0.62 * turb) + barb * clamp(1.0 - q, 0.0, 1.0)) * u_p1.w;
  }
  else if (u_mode == 16) {
    // hit-volt-shatter central flash + twin curved crescents: p0=(rMax, sepX, arcSpanY, plasmaFade)
    float rMax = u_p0.x, sepX = u_p0.y, arcSpanY = max(6.0, u_p0.z), plasmaFade = u_p0.w;
    float dCenter = length(vec2(x, y)) / max(1.0, rMax);
    float yNorm = y / arcSpanY;
    float curveBend = (1.0 - yNorm * yNorm) * 12.0;
    float dLeft = abs(x + sepX + curveBend * 0.45);
    float dRight = abs(x - sepX - curveBend * 0.45);
    float dCres = min(dLeft, dRight) / 7.5 + max(0.0, abs(yNorm) - 0.85) * 2.5;
    float d = min(dCenter * 1.15, dCres);
    if (d > 1.25) discard;
    float turb = plasmaTurbulence(x, y, t, S + 19, 0.13, 0.0, 42.0);
    float shape = clamp(1.04 - d + (turb - 0.44) * 0.78, 0.0, 1.10);
    if (shape <= 0.07) discard;
    energy = shape * (0.32 + 0.68 * turb) * plasmaFade;
  }
  else if (u_mode == 17) {
    // hit-ground-jolt boiling lower plume: p0=(BASE_Y, plumeFade, 0, 0)
    float u = clamp((u_p0.x - y) / 44.0, 0.0, 1.15);
    if (u < 0.0 || u > 1.1) discard;
    float w = mix(18.0, 7.0, u);
    float q = abs(x) / max(2.0, w);
    if (q > 1.3) discard;
    float turb = plasmaTurbulence(x, y, t, S + 41, 0.13, 0.0, 120.0);
    float shape = clamp(1.04 - q + (turb - 0.43) * 0.80, 0.0, 1.10) * (1.0 - smoothstep(0.75, 1.1, u));
    if (shape <= 0.07) discard;
    energy = shape * (0.32 + 0.68 * turb) * u_p0.y;
  }
  else if (u_mode == 18) {
    // after-channel-fade 3 rising residual columns: p0=(riseY, uLife, fieldEnv, 0)
    float yy = y - u_p0.x;
    if (yy < -156.0 || yy > 6.0) discard;
    float vMask = smoothstep(-156.0, -124.0, yy) * (1.0 - smoothstep(-10.0, 6.0, yy));
    if (vMask <= 0.02) discard;
    float u0 = clamp((yy + 146.0) / 142.0, 0.0, 1.0);
    float u1 = clamp((yy + 156.0) / 158.0, 0.0, 1.0);
    float u2 = clamp((yy + 138.0) / 130.0, 0.0, 1.0);
    float d0 = abs(x - mix(-22.0, -16.0, u0));
    float d1 = abs(x - mix(3.0, 0.0, u1));
    float d2 = abs(x - mix(21.0, 18.0, u2));
    float minD = min(d0, min(d1, d2));
    float rCol = 10.5 * (1.0 - 0.35 * u_p0.y);
    if (minD > rCol * 1.4) discard;
    float turb = plasmaTurbulence(x, y, t, S + 103, 0.105, 0.0, 46.0);
    float q = minD / rCol;
    float shape = clamp(0.95 - q + (turb - 0.46) * 0.78, 0.0, 1.0) * vMask;
    if (shape <= 0.08) discard;
    energy = shape * (0.30 + 0.56 * turb) * u_p0.z * 0.78;
  }
  else if (u_mode == 19) {
    // after-corona-drift seamless looping storm mist: p0=(phase, fl, 0, 0)
    float dx = x / 78.0, dy = (y + 7.0) / 34.0;
    float d2 = dx * dx + dy * dy;
    if (d2 >= 1.0) discard;
    float env = pow(1.0 - d2, 1.35);
    float turb = plasmaTurbulenceLoop(x, y, u_p0.x, S + 19, 0.072, 4.0, 0.0, 12);
    float band = 0.72 + 0.28 * sin(y * 0.16 + x * 0.04 + u_p0.x * 6.283185307);
    float filament = max(0.0, turb * band - 0.30) * 1.55;
    float e = filament * env * 0.88 * u_p0.y;
    if (e <= 0.07) discard;
    energy = clamp(e, 0.0, 0.78);
  }
  else if (u_mode == 20) {
    // after-tesla-hum seamless looping hollow cylindrical aura: p0=(phase, fl, 0, 0)
    float v = clamp(-y / 88.0, 0.0, 1.0);
    float rx = 24.0 * (0.85 + 0.25 * sin(v * 3.14159265));
    float dx = abs(x) / rx;
    if (dx > 1.35) discard;
    float dRing = (dx - 0.62) / 0.34;
    float ringBand = exp(-dRing * dRing);
    float vMask = sin(v * 3.14159265);
    float turb = plasmaTurbulenceLoop(x * 0.95, y * 0.95, u_p0.x, S + 29, 0.105, 0.0, 6.0, 12);
    if (turb < 0.56) discard;
    float wisp = (turb - 0.56) / 0.44;
    float val = wisp * ringBand * vMask * 0.62 * u_p0.y;
    if (val <= 0.11) discard;
    energy = val;
  }
  else if (u_mode == 21) {
    // volt-orb seamless looping ball-lightning + ionized wake: p0=(ox, oy, RAD, phase), p1=(fl, 0, 0, 0)
    float dx = x - u_p0.x, dy = y - u_p0.y, RAD = u_p0.z, phase = u_p0.w, fl = u_p1.x;
    if (dx > RAD * 1.55 || dx < -94.0 || abs(dy) > RAD * 1.85) discard;
    float pa = phase * 6.283185307;
    float wakeU = dx < 0.0 ? clamp(-dx / 86.0, 0.0, 1.0) : 0.0;
    float waveY = dx < 0.0 ? sin(wakeU * 6.5 - pa * 3.0) * (3.5 * wakeU) : 0.0;
    float ldy = dy - waveY;
    float headD = length(vec2(dx * 0.92, dy)) / RAD;
    float wakeR = RAD * (0.92 * pow(max(0.0, 1.0 - wakeU), 0.92));
    float wakeD = (dx < 0.0 && wakeR > 0.7) ? abs(ldy) / wakeR : 9.0;
    if (headD > 1.52 && wakeD > 1.55) discard;
    float turb = plasmaTurbulenceLoop(dx * 0.9, ldy * 1.05, phase, S + 19, 0.095, -10.0, 0.0, 10);
    float headShape = headD < 1.52 ? clamp(1.08 - (headD - (turb - 0.42) * 0.48), 0.0, 1.15) : 0.0;
    float wakeShape = (dx < 0.0 && wakeD < 1.55)
      ? clamp(1.0 - (wakeD - (turb - 0.46) * 0.76), 0.0, 1.0) * (1.0 - smoothstep(0.45, 1.0, wakeU + (0.48 - turb) * 0.35)) * 0.78
      : 0.0;
    float body = max(headShape, wakeShape);
    if (body <= 0.06) discard;
    float heart = exp(-(dx * dx + dy * dy) / (RAD * RAD * 0.24)) * 0.52;
    float slipCore = dx < 0.0 ? exp(-(ldy * ldy) / max(3.0, wakeR * wakeR * 0.18)) * (1.0 - wakeU) * 0.22 : 0.0;
    energy = (body * (0.28 + 0.58 * turb) + heart + slipCore) * (0.94 + 0.08 * fl);
  }
  else if (u_mode == 22) {
    // chain-surge horizontal plasma slipstream sheath: p0=(tipX, LEN, sheathR, beamPower), p1=(dieU, 0, 0, 0)
    float tipX = u_p0.x, LEN = max(1.0, u_p0.y), sheathR = u_p0.z, beamPower = u_p0.w, dieU = u_p1.x;
    if (x < 0.0 || x > tipX + 8.0) discard;
    float u = x / LEN;
    float waveY = sin(u * 9.5 - t * 26.0) * 5.2 * sin(u * 3.14159265);
    float dy = abs(y - waveY);
    float localR = sheathR * (0.72 + 0.42 * sin(u * 3.14159265));
    if (dy > localR * 1.5) discard;
    float q = dy / max(1.0, localR);
    float turb = plasmaTurbulence(x * 0.82, y * 1.1, t, S + 47, 0.105, -160.0, 0.0);
    float shape = clamp(1.0 - q + (turb - 0.44) * 0.85, 0.0, 1.1);
    if (shape <= 0.10) discard;
    float pinch = dieU > 0.15 ? 1.0 - smoothstep(0.15, 0.92, dieU * 1.2 - turb * 0.55) : 1.0;
    energy = shape * (0.22 + 0.48 * turb) * beamPower * pinch;
  }
  else if (u_mode == 23) {
    // thunder-ring expanding perspective plasma shock-wall: p0=(waveR, bandW, wallH, expU), p1=(waveFade, fl, 0, 0)
    float waveR = u_p0.x, bandW = u_p0.y, wallH = u_p0.z, expU = u_p0.w;
    float rFloor = length(vec2(x, y / 0.38));
    float ringDist = abs(rFloor - waveR);
    float rWall = length(vec2(x, (y + wallH * 0.45) / 0.38));
    float wallDist = abs(rWall - waveR);
    if (ringDist > bandW * 1.75 && wallDist > bandW * 1.55) discard;
    float turb = plasmaTurbulence(x * 0.92, y * 1.15, t, S + 61, 0.115, 0.0, 125.0);
    float effectiveBand = bandW * (0.68 + 0.72 * turb);
    float floorBand = clamp(1.04 - ringDist / max(2.0, effectiveBand), 0.0, 1.12);
    float upCurtain = y < waveR * 0.38 ? clamp(1.0 - wallDist / max(2.0, effectiveBand * 0.85), 0.0, 1.0) * 0.78 : 0.0;
    float base = max(floorBand, upCurtain);
    if (base <= 0.08) discard;
    float hole = expU > 0.35 ? smoothstep(0.18, 0.88, expU * 1.15 - turb * 0.72) : 0.0;
    float coreRidge = exp(-(ringDist * ringDist) / max(8.0, bandW * bandW * 0.24)) * 0.36;
    energy = (base * (0.28 + 0.58 * turb) + coreRidge) * (1.0 - hole) * u_p1.x * (0.94 + 0.08 * u_p1.y);
  }
  else if (u_mode == 24) {
    // spark-burst asymmetric angular-noise plasma shatter: p0=(outerR, innerHole, dieU, fadeK), p1=(slamEnv, fl, endFade, 0)
    float outerR = u_p0.x, innerHole = u_p0.y, dieU = u_p0.z, fadeK = u_p0.w;
    float dist = length(vec2(x, y));
    if (dist > outerR * 1.42) discard;
    float ang = atan(y, x);
    float n1 = noise2(cos(ang) * 2.8 + float(S) * 0.2, sin(ang) * 2.8 - float(S) * 0.3, S + 17);
    float n2 = noise2(cos(ang) * 5.6 - 1.3, sin(ang) * 5.6 + 2.1, S + 53);
    float blastReach = outerR * (0.72 + 0.36 * n1 + 0.22 * n2);
    float turb = plasmaTurbulence(x * 1.05, y * 1.05, t, S + 13, 0.125, 0.0, 96.0);
    float radialEdge = blastReach * (0.68 + 0.56 * turb);
    float outerMask = clamp(1.06 - dist / max(2.0, radialEdge), 0.0, 1.15);
    if (outerMask <= 0.05) discard;
    float hollow = innerHole > 0.001 ? smoothstep(innerHole * 0.42, innerHole * 1.08, dist + (turb - 0.42) * 18.0 + n2 * 9.0) : 1.0;
    float shape = outerMask * hollow * fadeK;
    if (shape <= 0.06) discard;
    float coreE = exp(-dist * dist / max(24.0, outerR * outerR * 0.16)) * (1.0 - dieU * 1.55) * 0.58;
    energy = (shape * (0.28 + 0.62 * turb) + coreE + u_p1.x * exp(-dist * dist / 140.0) * 0.52) * (0.94 + 0.08 * u_p1.y) * u_p1.z;
  }
  else if (u_mode == 25) {
    // ground-arcs boiling miniature plasma tuft: p0=(cx, cy, hw, liveH), p1=(phase, ds, localFl, soff)
    float cx = u_p0.x, cy = u_p0.y, hw = u_p0.z, liveH = max(1.0, u_p0.w);
    float phase = u_p1.x, ds = u_p1.y, localFl = u_p1.z, soff = u_p1.w;
    float dy = cy - y;
    float v = clamp(dy / liveH, -0.14, 1.16);
    if (v < -0.12 || v > 1.14) discard;
    float pa = phase * 6.283185307;
    float sway = sin(v * 4.2 - pa * 3.0 + soff) * (1.2 + v * 3.0) + loopNoise1(phase - v * 0.35, 1.8, S + 5) * 2.2 * v;
    float dx = (x - cx) - sway;
    float localW = hw * pow(max(0.0, 1.0 - v * 0.90), 0.72);
    if (localW < 0.6) discard;
    float q = abs(dx) / localW;
    if (q > 1.80) discard;
    float turb = plasmaTurbulenceLoop(dx * 1.15, dy * 1.05, phase, S + 17, 0.12, 0.0, 6.0, 12);
    float edgePush = (turb - 0.38) * (0.72 + 0.78 * v);
    float foot = dy < 0.0 ? clamp(1.0 - pow(-dy / 4.0, 2.0), 0.0, 1.0) : 1.0;
    float tip = 1.0 - smoothstep(0.54, 1.10, v + (0.48 - turb) * 0.46);
    float body = clamp(1.04 - (q - edgePush), 0.0, 1.14) * foot * tip;
    if (body <= 0.06) discard;
    float heart = exp(-q * q * 5.2) * exp(-max(0.0, v) * 3.0) * 0.38;
    energy = (body * (0.26 + 0.60 * turb) + heart) * ds * (0.94 + 0.08 * localFl);
  }
  else if (u_mode == 26) {
    // overcharge-buff open-center flank plasma wisps: p0=(topY, botY, surgeEnv, fl)
    float topY = u_p0.x, botY = u_p0.y, surgeEnv = u_p0.z, fl = u_p0.w;
    float ny = clamp((botY - y) / max(18.0, botY - topY), 0.0, 1.0);
    float ax = abs(x);
    float targetR = mix(25.0, 19.0, ny * 0.72) + sin(ny * 5.2 - t * 9.5 + (x > 0.0 ? 0.0 : 1.7)) * 3.4;
    float radialDist = abs(ax - targetR);
    float bandW = mix(8.2, 4.6, ny);
    float band = max(0.0, 1.0 - radialDist / bandW);
    if (band <= 0.02) discard;
    float centerMask = smoothstep(15.0, 22.0, ax);
    float vertEnv = smoothstep(0.0, 0.18, ny) * (1.0 - smoothstep(0.68, 1.0, ny));
    float turb = plasmaTurbulence(x * 1.1, y * 0.9, t, S + 71, 0.105, 0.0, 96.0);
    energy = band * centerMask * vertEnv * (0.26 + 0.84 * turb) * surgeEnv * fl;
  }
  else if (u_mode == 27) {
    // chain-lightning-cast conduit core: p0=(r, coreEnv, fl, 0)
    float dist = length(vec2(x, y));
    float radial = max(0.0, 1.0 - dist / (u_p0.x + 3.0));
    if (radial <= 0.02) discard;
    float turb = plasmaTurbulence(x * 1.4, y * 1.4, t, S + 31, 0.14, -42.0, 0.0);
    energy = (radial * radial * 0.64 + radial * turb * 0.58) * u_p0.y * u_p0.z;
  }
  else if (u_mode == 28) {
    // ck-bench-volt-judgment touchdown plasma crater: p0=(prx, pry, peakEnergy, flick)
    float dx = x / max(1.0, u_p0.x), dy = (y - 2.0) / max(1.0, u_p0.y);
    float d2 = dx * dx + dy * dy;
    if (d2 >= 1.0) discard;
    float fall = 1.0 - sqrt(d2);
    float turb = plasmaTurbulence(x, y, t, S + 207, 0.11, 0.0, -48.0);
    energy = fall * (0.45 + 0.78 * turb) * u_p0.z * u_p0.w;
  }

  if (energy <= 0.06) discard;
  fragColor = vec4(shadeVoltEnergy(energy, u_emit, u_H), 1.0);
}`,
};

// ============================================================================
// LightningBatch: Pure-GPU Batch Engine (Fields + 4-Tier Zero-Overdraw Bolts + 2D)
// ============================================================================
const MAX_BOLT_SEGS = 4096;

function getLightningGpu(st, passes) {
  let res = st.customRes.lightningGpu;
  if (res) return res;
  const { gl } = st;
  const progs = {
    pool: passes.getOrCreateProgram(st, 'voltPool', BOX_VS, LIGHTNING_SHADERS.poolFS),
    field: passes.getOrCreateProgram(st, 'voltField', BOX_VS, LIGHTNING_SHADERS.fieldFS),
    boltSeg: passes.getOrCreateProgram(st, 'voltBoltSeg', LIGHTNING_SHADERS.boltSegVS, LIGHTNING_SHADERS.boltSegFS),
  };

  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const data = new Float32Array(MAX_BOLT_SEGS * 12);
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

  res = {
    progs,
    boltInst: { vao, buf, data, maxCount: MAX_BOLT_SEGS },
    tiers: [[], [], [], []],
  };
  st.customRes.lightningGpu = res;
  return res;
}

class LightningBatch {
  constructor(st, passes, ox, oy, ramp, flipX = 1) {
    this.st = st;
    this.gl = st.gl;
    this.gpu = getLightningGpu(st, passes);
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

  drawGroundArcPool(cx, cy, rx, ry, intensity) {
    if (intensity <= 0.005 || rx < 2 || ry < 1) return;
    this.flushSegments();
    const { gl, gpu, ramp } = this;
    const p = gpu.progs.pool;
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    gl.useProgram(p.prog);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform1f(p.u.u_flipX, this.flipX);
    gl.uniform1i(p.u.u_mode, 0);
    gl.uniform1f(p.u.u_time, intensity);
    gl.uniform4f(p.u.u_p0, cx, cy, rx, ry);
    gl.uniform3fv(p.u.u_glowHot, ramp.glowHot);
    gl.uniform3fv(p.u.u_glowMid, ramp.glowMid);
    gl.uniform3fv(p.u.u_glowDeep, ramp.glowDeep);
    this._drawBox(p, cx - rx - 1, cy - ry - 1, cx + rx + 1, cy + ry + 1);
  }

  drawCruciblePool(breath, fl) {
    this.flushSegments();
    const { gl, gpu, ramp } = this;
    const p = gpu.progs.pool;
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(p.prog);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform1f(p.u.u_flipX, this.flipX);
    gl.uniform1i(p.u.u_mode, 1);
    gl.uniform1f(p.u.u_time, 0);
    gl.uniform4f(p.u.u_p0, breath, fl, 0, 0);
    gl.uniform4fv(p.u.u_H, ramp.hFlat);
    this._drawBox(p, -17, -8, 17, 8);
  }

  drawField(mode, x0, y0, x1, y1, t, seed, emit, p0 = [0, 0, 0, 0], p1 = [0, 0, 0, 0], p2 = [0, 0, 0, 0], p3 = [0, 0, 0, 0]) {
    if (x1 <= x0 || y1 <= y0) return;
    this.flushSegments();
    const { gl, gpu, ramp } = this;
    const p = gpu.progs.field;
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(p.prog);
    gl.uniform1i(p.u.u_mode, mode);
    gl.uniform1i(p.u.u_seed, seed | 0);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform1f(p.u.u_flipX, this.flipX);
    gl.uniform1f(p.u.u_time, t);
    gl.uniform1f(p.u.u_emit, emit);
    gl.uniform4f(p.u.u_p0, p0[0] ?? 0, p0[1] ?? 0, p0[2] ?? 0, p0[3] ?? 0);
    gl.uniform4f(p.u.u_p1, p1[0] ?? 0, p1[1] ?? 0, p1[2] ?? 0, p1[3] ?? 0);
    gl.uniform4f(p.u.u_p2, p2[0] ?? 0, p2[1] ?? 0, p2[2] ?? 0, p2[3] ?? 0);
    gl.uniform4f(p.u.u_p3, p3[0] ?? 0, p3[1] ?? 0, p3[2] ?? 0, p3[3] ?? 0);
    gl.uniform4fv(p.u.u_H, ramp.hFlat);
    this._drawBox(p, x0, y0, x1, y1);
  }

  pushSeg(x0, y0, x1, y1, col, rad, bounds) {
    const inst = this.gpu.boltInst;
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
    const inst = gpu.boltInst;
    const p = gpu.progs.boltSeg;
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
    this.draw2d.addGlow(x * this.flipX, y, r, col, k * 0.62);
  }

  drawVoltBloom(cx, cy, rInner, rOuter, intensity) {
    if (intensity <= 0.01) return;
    this.glow(cx, cy, rOuter, this.ramp.glowDeep, 0.34 * intensity);
    this.glow(cx, cy, rInner, this.ramp.glowMid, 0.50 * intensity);
    this.glow(cx, cy, rInner * 0.46, this.ramp.glowHot, 0.40 * intensity);
  }

  // Zero-overdraw 4-tier solid-pixel lightning bolt tree (exact match to CK_LIGHTNING_LIB inkBoltTree)
  inkBoltTree(tree, power, opts = {}) {
    if (power <= 0.03) return;
    const { H } = this.ramp;
    const thick = opts.thick ?? 1.0;
    const bounds = opts.bounds ?? null;
    const upTo = opts.upTo ?? 1.0;
    const glowScale = opts.glow ?? 0.48;
    const heroFlash = opts.heroFlash ?? false;
    const glowBounds = opts.glowBounds ?? bounds;

    const cols = heroFlash
      ? [H[5], H[3], H[1], H[0]]
      : power > 0.55
        ? [H[6], H[4], H[2], H[0]]
        : [H[7], H[5], H[3], H[1]];

    const tiers = this.gpu.tiers;
    tiers[0].length = 0; tiers[1].length = 0; tiers[2].length = 0; tiers[3].length = 0;

    for (let bi = 0; bi < tree.length; bi++) {
      const br = tree[bi];
      const trunk = br.w >= 0.95;
      if (!trunk && power < 0.34) continue;
      const pts = trunk && upTo < 0.999
        ? br.pts.slice(0, Math.max(2, Math.ceil(br.pts.length * upTo)))
        : br.pts;
      if (pts.length < 2) continue;

      const pScale = clamp(0.42 + 0.58 * power, 0, 1.15);
      const rCorona = (trunk ? 1.85 : 0.95 * br.w) * thick * pScale;
      const rBody = (trunk ? 1.25 : 0.62 * br.w) * thick * pScale;
      const rInner = (trunk ? 0.78 : 0.0) * thick * pScale;
      const rCore = (trunk ? (heroFlash ? 0.95 : 0.45) : 0) * thick;

      for (let i = 0; i < pts.length - 1; i++) {
        const ax = pts[i][0], ay = pts[i][1];
        const bx = pts[i + 1][0], by = pts[i + 1][1];
        if (rCorona > 0.45) tiers[0].push(ax, ay, bx, by, rCorona);
        if (rBody > 0.35) tiers[1].push(ax, ay, bx, by, rBody);
        if (trunk && rInner > 0.35 && power > 0.32) tiers[2].push(ax, ay, bx, by, rInner);
        if (trunk && power > 0.48) {
          tiers[3].push(ax, ay, bx, by, rCore > 0.55 ? rCore : 0.51);
        } else if (!trunk && power > 0.68) {
          tiers[2].push(ax, ay, bx, by, 0.51);
        }
        if (glowScale > 0 && i % 2 === 0) {
          if (!glowBounds || (ax >= glowBounds[0] && ax <= glowBounds[1] && ay >= glowBounds[2] && ay <= glowBounds[3])) {
            const gr = (trunk ? 12 : 6.5) * thick * (0.65 + 0.35 * power);
            this.glow(ax, ay, gr, trunk ? this.ramp.glowMid : this.ramp.glowDeep, glowScale * power * br.w);
          }
        }
      }
    }

    // Strict back-to-front level priority: Corona(0) -> Body(1) -> Inner(2) -> Core(3)
    for (let lv = 0; lv < 4; lv++) {
      const arr = tiers[lv];
      const col = cols[lv];
      for (let i = 0; i < arr.length; i += 5) {
        this.pushSeg(arr[i], arr[i + 1], arr[i + 2], arr[i + 3], col, arr[i + 4], bounds);
      }
    }
  }

  drawCrackleArc(seed, x0, y0, x1, y1, power, bounds, opts = {}) {
    if (power <= 0.04) return;
    const tree = makeBoltTree(seed, x0, y0, x1, y1, {
      jag: opts.jag ?? 0.30,
      forks: opts.forks ?? 0.28,
      maxDepth: opts.maxDepth ?? 1,
      bow: opts.bow ?? 0,
      segLen: opts.segLen ?? 3.4,
      w: opts.w ?? 0.96,
    });
    this.inkBoltTree(tree, power, {
      thick: opts.thick ?? 0.62,
      bounds,
      glowBounds: opts.glowBounds ?? bounds,
      glow: opts.glow ?? 0.36,
      heroFlash: opts.heroFlash ?? false,
    });
  }

  drawVoltSpark(x, y, vx, vy, energy, size, twinkle = 1, bounds = null) {
    if (energy <= 0.04 || twinkle <= 0.12) return;
    if (bounds && (x < bounds[0] || x > bounds[1] || y < bounds[2] || y > bounds[3])) return;
    const { H } = this.ramp;
    const idx = energy > 0.76 ? 0 : energy > 0.52 ? 2 : energy > 0.30 ? 4 : 6;
    const c = H[idx];
    const tailC = H[Math.min(8, idx + 2)];
    const sp = Math.hypot(vx, vy);

    if (size >= 2.0 && energy > 0.45) {
      this.px(x, y, H[0], bounds);
      this.px(x - 1, y, c, bounds);
      this.px(x + 1, y, c, bounds);
      this.px(x, y - 1, c, bounds);
      this.px(x, y + 1, tailC, bounds);
      this.glow(x, y, 8.5, H[Math.min(4, idx + 1)], 0.55 * energy * twinkle);
    } else {
      if (sp > 24) {
        const len = clamp(sp * 0.036, 1.5, 6.8);
        const ux = vx / sp, uy = vy / sp;
        const tx = bounds ? clamp(x - ux * len, bounds[0], bounds[1]) : x - ux * len;
        const ty = bounds ? clamp(y - uy * len, bounds[2], bounds[3]) : y - uy * len;
        this.line(tx, ty, x, y, tailC, bounds);
      }
      this.px(x, y, c, bounds);
      if (size > 1.38) this.px(x, y + 1, tailC, bounds);
      this.glow(x, y, 4.6 + size * 1.6, H[Math.min(5, idx + 1)], 0.45 * energy * twinkle);
    }
  }

  drawAnamorphicCross(cx, cy, armX, armY, intensity, bounds = null) {
    if (intensity <= 0.05 || armX < 2) return;
    const { H } = this.ramp;
    const ax = Math.round(armX);
    const ay = Math.round(armY);
    const ix = Math.round(cx), iy = Math.round(cy);

    // Horizontal arms: outer cobalt -> mid cyan -> hot white core
    const xOuter = Math.max(1, ax);
    const xMid = Math.max(1, Math.round(ax * 0.62));
    const xCore = Math.max(1, Math.round(ax * 0.32));
    const xFlank = Math.max(1, Math.round(ax * 0.42));
    this.line(ix - xOuter, iy, ix + xOuter, iy, H[4], bounds);
    this.line(ix - xMid, iy, ix + xMid, iy, H[2], bounds);
    this.line(ix - xFlank, iy - 1, ix + xFlank, iy - 1, H[3], bounds);
    this.line(ix - xFlank, iy + 1, ix + xFlank, iy + 1, H[4], bounds);
    this.line(ix - xCore, iy, ix + xCore, iy, H[0], bounds);

    // Vertical arms
    const yOuter = Math.max(1, ay);
    const yMid = Math.max(1, Math.round(ay * 0.66));
    const yCore = Math.max(1, Math.round(ay * 0.38));
    this.line(ix, iy - yOuter, ix, iy + yOuter, H[5], bounds);
    this.line(ix, iy - yMid, ix, iy + yMid, H[2], bounds);
    this.line(ix, iy - yCore, ix, iy + yCore, H[0], bounds);

    this.glow(cx, cy, Math.min(34, armX * 0.72 + 8), H[2], 0.72 * intensity);
  }

  drawLichtenbergCracks(cracks, t, energy01, pulsePhase, bounds) {
    if (energy01 <= 0.02) return;
    const { H } = this.ramp;
    for (let ci = 0; ci < cracks.length; ci++) {
      const c = cracks[ci];
      const n = t === Infinity ? c.pts.length : Math.floor(c.pts.length * clamp((t - c.t0) / c.grow, 0, 1));
      for (let i = 1; i < n; i++) {
        const u = i / c.pts.length;
        const [x0, y0] = c.pts[i - 1];
        const [x1, y1] = c.pts[i];
        if (bounds && (x1 < bounds[0] || x1 > bounds[1] || y1 < bounds[2] || y1 > bounds[3])) continue;
        if (bounds && (x0 < bounds[0] || x0 > bounds[1] || y0 < bounds[2] || y0 > bounds[3])) continue;
        const wave = 0.5 + 0.5 * Math.sin(u * 5.8 - pulsePhase * TAU + ci * 1.1);
        const localE = clamp(energy01 * (1.06 - 0.54 * u) + wave * 0.22 * energy01, 0, 1.05);
        if (localE <= 0.06) continue;
        const idx = voltToRampIndex(localE);
        if (c.wide && u < 0.62 && localE > 0.22) {
          this.line(x0, y0 + 1, x1, y1 + 1, H[Math.min(8, idx + 2)], bounds);
        }
        this.line(x0, y0, x1, y1, H[idx], bounds);
        if (i % 3 === 0 && localE > 0.28) {
          this.glow(x1, y1, 5.5 + 6.5 * localE, H[Math.max(1, idx)], 0.32 * localE);
        }
      }
    }
  }

  flushAll() {
    this.flushSegments();
    this.draw2d.flushAll();
  }
}

function footBatch(st, passes, fx, cam) {
  const L = resolveUnitLayout(fx, cam);
  return new LightningBatch(st, passes, L.tx + (fx?.ox ?? 0), L.ty + (fx?.oy ?? 0), resolveVoltRamp(fx), fx?.flip ? -1 : 1);
}
function midBatch(st, passes, fx, cam) {
  const L = resolveUnitLayout(fx, cam);
  const midY = L.anchors[0]?.midY ?? 0;
  return new LightningBatch(st, passes, L.tx + (fx?.ox ?? 0), L.ty - midY + (fx?.oy ?? 0), resolveVoltRamp(fx), fx?.flip ? -1 : 1);
}

// ============================================================================
// COMBAT SPELLS, BUFFS & DEBUFFS (17)
// ============================================================================
function renderSkyJudgment(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const S = ((fx?.seed ?? 19) | 0) * 23;
  const TOP_Y = -196;
  const BOUNDS = [-86, 86, -206, 26];
  const GLOW_BOUNDS = [-64, 64, -176, 14];
  const S1 = 0.50, S2 = 0.84, S3 = 1.18;
  const fl = ckVoltFlicker(t, S);
  const endFade = 1 - smooth(2.55, 3.06, t);
  if (endFade <= 0.01) return;

  const strikeEnv = (t0, dur, amp) => {
    const a = t - t0;
    if (a < 0 || a > dur) return 0;
    const u = a / dur;
    return amp * smooth(0, 0.025, a) * Math.pow(1 - u, 1.35) * (0.72 + 0.28 * Math.sin(a * 74 + t0 * 11));
  };
  const k1 = strikeEnv(S1, 0.44, 1.0), k2 = strikeEnv(S2, 0.38, 0.86), k3 = strikeEnv(S3, 0.56, 0.74);
  const peakK = Math.max(k1, k2, k3);
  const activeStrikeIdx = k3 >= k2 && k3 >= k1 && k3 > 0 ? 2 : k2 >= k1 && k2 > 0 ? 1 : 0;

  const buildU = seg(t, 0.0, S1);
  const floorEnergy = clamp(buildU * 0.58 * (t < S1 + 0.1 ? 1 : 0.2) + peakK * 1.15 + (t >= S1 ? 0.42 * (1 - smooth(1.65, 2.95, t)) : 0), 0, 1.15) * endFade;
  const poolRx = 22 + 48 * clamp(buildU * 0.45 + (t >= S1 ? 0.62 : 0), 0, 1);
  b.drawGroundArcPool(0, 2, poolRx, poolRx * 0.34, (0.34 + 0.42 * peakK) * fl * endFade);

  if (t >= S1) {
    b.drawLichtenbergCracks(makeLichtenbergCracks(S + 13, 10, 22, 62), t - S1, floorEnergy * 0.92, t * 2.4, BOUNDS);
  }

  if (t < S1 + 0.04) {
    const fade = smooth(0.0, 0.14, t) * (1 - smooth(S1 - 0.01, S1 + 0.04, t));
    if (fade > 0.02) {
      const stepSlot = Math.floor(t * 22);
      for (let i = 0; i < 6; i++) {
        const ang = (i / 6) * TAU + t * 2.6 + rand(S, i, 2) * 0.5;
        const rOut = lerp(48, 12, ease.inQuad(buildU));
        const rIn = lerp(18, 2, ease.inQuad(buildU));
        b.drawCrackleArc(S + 100 + i * 17 + stepSlot * 7, Math.cos(ang) * rOut, Math.sin(ang) * rOut * 0.34, Math.cos(ang + 0.35) * rIn, Math.sin(ang + 0.35) * rIn * 0.34 - 2, (0.45 + 0.55 * buildU) * fade, BOUNDS, { thick: 0.58, forks: 0.18, glow: 0.28, glowBounds: GLOW_BOUNDS });
      }
      if (t >= 0.20) {
        const lu = seg(t, 0.20, S1);
        const topX = (rand(S, 9, 1) - 0.5) * 28;
        const leaderTree = makeBoltTree(S + 307, topX, TOP_Y, 0, -2, { jag: 0.18, forks: 0.52, maxDepth: 2 });
        b.inkBoltTree(leaderTree, 0.62 + 0.35 * lu, { thick: 0.64, upTo: clamp(ease.inQuad(lu), 0.08, 1.0), bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.32 });
        if (t >= 0.36) {
          const su = seg(t, 0.36, S1);
          b.drawCrackleArc(S + 409 + stepSlot * 11, 0, 0, (rand(S, stepSlot, 4) - 0.5) * 8, -lerp(6, 46, ease.outQuad(su)), 0.85 * fade, BOUNDS, { thick: 0.75, forks: 0.35, glow: 0.40, glowBounds: GLOW_BOUNDS });
        }
      }
      const coreR = lerp(3, 10, ease.inCubic(buildU));
      b.drawField(0, -coreR - 3, -coreR - 4, coreR + 3, coreR + 2, t, S, 0.55, [coreR, fade, 1.45, 1.15], [0.16, 70, 31, 1.12]);
    }
  }

  const topX = (rand(S, 9, 1) - 0.5) * 26;
  const baseTree = makeBoltTree(S + 503 + activeStrikeIdx * 37, topX + activeStrikeIdx * 3, TOP_Y, 0, -2, { jag: 0.17, forks: 0.58, maxDepth: 2, segLen: 3.4 });

  if (peakK > 0.04) {
    const heroFrame = (t >= S1 && t < S1 + 0.055) || (t >= S2 && t < S2 + 0.04) || (t >= S3 && t < S3 + 0.035);
    const liveTree = writheBoltTree(baseTree, t, 3.2, 5.2, 22.0, true, false);
    const coronaH = Math.min(165, Math.abs(TOP_Y) * 0.86);
    const coronaR = 13 + 12 * peakK;
    b.drawField(1, -34, -coronaH, 34, 8, t, S, 0.58, [coronaH, coronaR, topX, peakK]);
    b.inkBoltTree(liveTree, clamp(peakK * 1.15, 0, 1), { thick: heroFrame ? 1.55 : 1.18, heroFlash: heroFrame, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.56 });
    const splashStep = Math.floor(t * 28);
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      b.drawCrackleArc(S + 700 + i * 29 + splashStep * 13, 0, -2, side * (18 + rand(S, i, splashStep) * 44), -4 - rand(S, i + 9, splashStep) * 34, peakK * 0.9, BOUNDS, { thick: 0.68, forks: 0.32, glow: 0.34, glowBounds: GLOW_BOUNDS });
    }
    if (heroFrame || peakK > 0.58) {
      b.drawAnamorphicCross(0, -2, heroFrame ? 44 : 26 * peakK, heroFrame ? 18 : 10 * peakK, heroFrame ? 1.0 : peakK * 0.72, BOUNDS);
    }
    b.glow(0, -14, 52, b.ramp.glowMid, 0.62 * peakK);
    b.glow(topX * 0.4, TOP_Y * 0.52, 54, b.ramp.glowDeep, 0.44 * peakK);
  }

  if (t >= S3 + 0.34 && t < 2.98) {
    const u = seg(t, S3 + 0.34, 2.92);
    const trunk = baseTree[0].pts;
    for (let i = 0; i < trunk.length - 1; i++) {
      const pieceEnd = 0.25 + 0.75 * rand(S, i, 17);
      if (u > pieceEnd) continue;
      const k = 1 - u / pieceEnd;
      const dx = (rand(S, i, 23) - 0.5) * 14 * u, dy = -12 * u;
      const x0 = trunk[i][0] + dx, y0 = trunk[i][1] + dy;
      const x1 = trunk[i + 1][0] + dx, y1 = trunk[i + 1][1] + dy;
      b.line(x0, y0, x1, y1, k > 0.65 ? H[2] : k > 0.35 ? H[4] : H[6], BOUNDS);
      if (i % 4 === 0 && k > 0.3 && y0 > GLOW_BOUNDS[2]) b.glow(x0, y0, 6.5, H[4], 0.26 * k);
    }
  }

  const strikes = [S1, S2, S3];
  for (let si = 0; si < strikes.length; si++) {
    const t0 = strikes[si];
    if (t < t0) continue;
    const count = si === 0 ? 34 : 20;
    for (let i = 0; i < count; i++) {
      const r = rng(S + 900 + si * 131, i);
      const age = t - (t0 + r.range(0, 0.05)), life = r.range(0.32, 0.88);
      if (age < 0 || age > life) continue;
      const k = 1 - age / life, ang = -Math.PI * 0.5 + r.range(-1.38, 1.38), spd = r.range(85, 215);
      const dragT = (1 - Math.exp(-age * 3.4)) / 3.4;
      const px = Math.cos(ang) * spd * dragT;
      let py = Math.sin(ang) * spd * dragT + age * age * 145;
      if (py > 3) py = 3 - Math.abs(py - 3) * 0.45;
      b.drawVoltSpark(px, py, Math.cos(ang) * spd * Math.exp(-age * 3.4), Math.sin(ang) * spd * Math.exp(-age * 3.4) + age * 290, k * endFade, r.chance(0.24) ? 2.1 : r.range(1.0, 1.55), 0.55 + 0.45 * Math.sin(t * 44 + i * 3.1), BOUNDS);
    }
  }
  b.flushAll();
}

const SPARK_JOLT_CACHE = new Map();
function getSparkJoltTrees(seed) {
  let e = SPARK_JOLT_CACHE.get(seed);
  if (e) return e;
  const TX = -4, TY = -38, SX1 = 76, SY1 = -104, SX2 = 42, SY2 = -108;
  e = {
    main: makeBoltTree(seed + 11, SX1, SY1, TX, TY, { jag: 0.22, forks: 1.8, maxDepth: 2, bow: -11, segLen: 4.4, w: 1.0 }),
    mainBraid: makeBoltTree(seed + 19, SX1 - 4, SY1 + 4, TX + 3, TY - 2, { jag: 0.25, forks: 0.9, maxDepth: 1, bow: 9, segLen: 4.4, w: 0.96 }),
    groundL: makeBoltTree(seed + 29, TX, TY + 2, -40, 12, { jag: 0.26, forks: 0.9, maxDepth: 2, bow: -7, segLen: 4.0, w: 0.98 }),
    groundR: makeBoltTree(seed + 47, TX + 2, TY + 4, 34, 12, { jag: 0.26, forks: 0.8, maxDepth: 2, bow: 8, segLen: 4.0, w: 0.98 }),
    secondary: makeBoltTree(seed + 71, SX2, SY2, TX + 2, TY - 2, { jag: 0.24, forks: 1.5, maxDepth: 2, bow: 10, segLen: 4.4, w: 1.0 }),
    secondaryBraid: makeBoltTree(seed + 83, SX2 + 6, SY2 + 5, TX - 3, TY + 2, { jag: 0.26, forks: 0.6, maxDepth: 1, bow: -8, segLen: 4.4, w: 0.96 }),
    cracks: makeLichtenbergCracks(seed + 113, 9, 18, 46),
  };
  if (SPARK_JOLT_CACHE.size > 32) SPARK_JOLT_CACHE.clear();
  SPARK_JOLT_CACHE.set(seed, e);
  return e;
}

function renderSparkJoltArc(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 61) | 0) * 17;
  const BOUNDS = [-86, 85, -116, 32], GLOW_BOUNDS = [-68, 67, -96, 20];
  const T_STRIKE = 0.14, T_HIT = 0.18, T_SNAP2 = 0.43, T_END = 1.24;
  const TX = -4, TY = -38, SX1 = 76, SY1 = -104;
  const fl = ckVoltFlicker(t, S);
  const endFade = 1 - smooth(0.96, T_END, t);
  if (endFade <= 0.01) return;

  const trees = getSparkJoltTrees(S);
  const strikeAge = t - T_STRIKE;
  const mainEnv = strikeAge >= 0 && strikeAge < 0.46 ? smooth(0, 0.022, strikeAge) * Math.pow(1 - strikeAge / 0.46, 1.15) * (0.85 + 0.15 * Math.sin(strikeAge * 84)) : 0;
  const snap2Age = t - T_SNAP2;
  const snap2Env = snap2Age >= 0 && snap2Age < 0.42 ? smooth(0, 0.02, snap2Age) * Math.pow(1 - snap2Age / 0.42, 1.2) * (0.86 + 0.14 * Math.sin(snap2Age * 78)) : 0;
  const chargeEnv = smooth(0.0, 0.07, t) * (1 - smooth(0.15, 0.24, t));
  const hit1Flash = Math.sin(clamp(seg(t, T_HIT - 0.02, T_HIT + 0.14), 0, 1) * Math.PI);
  const hit2Flash = Math.sin(clamp(seg(t, T_SNAP2 + 0.02, T_SNAP2 + 0.18), 0, 1) * Math.PI);

  const groundPower = clamp((chargeEnv * 0.35 + mainEnv * 0.95 + snap2Env * 0.72) * endFade, 0, 1.05);
  if (groundPower > 0.03) {
    b.drawGroundArcPool(TX, 8, 50, 15, 0.48 * groundPower * fl);
    if (strikeAge > 0.02) b.drawLichtenbergCracks(trees.cracks, strikeAge * 1.45, groundPower * 0.92, t * 2.2, BOUNDS);
    const ringR = lerp(18, 42, ease.outCubic(clamp(Math.max(0, strikeAge) / 0.32, 0, 1)));
    for (let i = 0; i < 6; i++) {
      const a0 = (i / 6) * TAU + t * 2.8, a1 = a0 + 0.56;
      b.drawCrackleArc(S + 200 + i * 13, TX + Math.cos(a0) * ringR, 7 + Math.sin(a0) * ringR * 0.34, TX + Math.cos(a1) * ringR, 7 + Math.sin(a1) * ringR * 0.34, groundPower * 0.80, BOUNDS, { thick: 0.56, glow: 0.30, jag: 0.24, forks: 0, maxDepth: 0, segLen: 4.0 });
    }
  }

  if (chargeEnv > 0.04) {
    const grow = ease.outQuad(seg(t, 0.0, 0.14));
    b.drawCrackleArc(S + 310, SX1, SY1, lerp(SX1, TX, grow * 0.88), lerp(SY1, TY, grow * 0.88), chargeEnv * 0.92, BOUNDS, { thick: 0.78, glow: 0.40, jag: 0.28, forks: 0.65, maxDepth: 1, segLen: 4.2 });
    b.drawCrackleArc(S + 317, TX - 18 * grow, TY - 10 * grow, TX + 18 * grow, TY + 10 * grow, chargeEnv * 0.82, BOUNDS, { thick: 0.58, glow: 0.30, jag: 0.34, forks: 0, maxDepth: 0, segLen: 3.6 });
    b.drawVoltBloom(TX, TY, 10, 22, 0.32 * chargeEnv * grow);
  }

  if (mainEnv > 0.03) {
    const reach = ease.outExpo(seg(strikeAge, 0.0, 0.04));
    const snapSeed = Math.floor(t * 16);
    b.inkBoltTree(writheBoltTree(trees.main, t + snapSeed * 0.015, 3.2, 7.5, 24.0, true, false), mainEnv * fl, { thick: 1.68, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.56, upTo: reach, heroFlash: hit1Flash > 0.42 });
    b.inkBoltTree(writheBoltTree(trees.mainBraid, t + snapSeed * 0.025, 3.8, 9.0, 28.0, true, false), mainEnv * 0.86 * fl, { thick: 0.88, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.34, upTo: reach });
    if (reach > 0.72) {
      const gReach = ease.outExpo(seg(strikeAge, 0.02, 0.075));
      b.inkBoltTree(writheBoltTree(trees.groundL, t, 2.5, 8.0, 26.0, true, false), mainEnv * 0.94 * fl, { thick: 1.12, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.42, upTo: gReach, heroFlash: hit1Flash > 0.55 });
      b.inkBoltTree(writheBoltTree(trees.groundR, t, 2.5, 8.0, 24.0, true, false), mainEnv * 0.88 * fl, { thick: 1.04, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.38, upTo: gReach });
    }
    const coreEnv = mainEnv * Math.exp(-Math.pow((strikeAge - 0.045) / 0.14, 2));
    if (coreEnv > 0.04) {
      b.drawField(2, TX - 22, TY - 20, TX + 22, TY + 20, t, S, 0.56, [TX, TY, coreEnv, 0]);
      b.drawVoltBloom(TX, TY, 14, 30, 0.44 * coreEnv);
    }
    if (hit1Flash > 0.06) b.drawAnamorphicCross(TX, TY, 34 * hit1Flash, 15 * hit1Flash, hit1Flash * 0.95, BOUNDS);
  }

  if (snap2Env > 0.04) {
    const reach2 = ease.outExpo(seg(snap2Age, 0.0, 0.035));
    b.inkBoltTree(writheBoltTree(trees.secondary, t, 2.8, 8.5, 26.0, true, false), snap2Env * 0.96 * fl, { thick: 1.38, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.50, upTo: reach2, heroFlash: hit2Flash > 0.48 });
    b.inkBoltTree(writheBoltTree(trees.secondaryBraid, t, 3.2, 9.5, 30.0, true, false), snap2Env * 0.78 * fl, { thick: 0.74, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.30, upTo: reach2 });
    if (hit2Flash > 0.06) {
      b.drawAnamorphicCross(TX + 2, TY - 2, 26 * hit2Flash, 12 * hit2Flash, hit2Flash * 0.88, BOUNDS);
      b.drawVoltBloom(TX + 2, TY - 2, 13, 26, 0.44 * hit2Flash);
    }
  }

  const bodyEnv = smooth(T_HIT - 0.02, T_HIT + 0.04, t) * (1 - smooth(0.64, 1.02, t)) * endFade;
  if (bodyEnv > 0.04) {
    for (let i = 0; i < 5; i++) {
      const pulse = Math.pow(0.5 + 0.5 * Math.sin((t * (5.2 + i * 1.1) + i * 2.1) * 3.1), 1.4);
      if (pulse < 0.24) continue;
      const a0 = i * 1.26 + Math.sin(t * 5.6 + i) * 0.55, a1 = a0 + 1.55;
      const rx = 22 + (i % 2) * 9, ry = 23 + (i % 2) * 7;
      b.drawCrackleArc(S + 400 + i * 31 + Math.floor(t * 16), TX + Math.cos(a0) * rx, TY + Math.sin(a0) * ry, TX + Math.cos(a1) * rx, TY + Math.sin(a1) * ry, bodyEnv * pulse * 0.88, BOUNDS, { thick: 0.62, glow: 0.34, jag: 0.34, forks: 0.30, maxDepth: 1, segLen: 3.6 });
    }
  }

  for (let i = 0; i < 36; i++) {
    const r = rng(S + 521, i);
    const t0 = (i >= 22 ? T_SNAP2 : T_HIT) + r.range(0.0, 0.08);
    const age = t - t0, life = r.range(0.30, 0.68);
    if (age <= 0 || age >= life) continue;
    const u = age / life, ang = r.range(0, TAU), spd = r.range(48, 134);
    const vx = Math.cos(ang) * spd, vy0 = Math.sin(ang) * spd - 40;
    const x = TX + vx * age * 0.78;
    let y = TY + vy0 * age * 0.78 + 135 * age * age;
    let vy = vy0 + 270 * age;
    if (y > 10) { y = 10 - (y - 10) * 0.42; vy = -Math.abs(vy) * 0.45; }
    b.drawVoltSpark(x, y, vx, vy, smooth(0, 0.08, u) * (1 - smooth(0.48, 1.0, u)) * endFade, i % 4 === 0 ? 2.2 : 1.35, 0.55 + 0.45 * Math.sin(t * r.range(26, 44) + i * 3.7), BOUNDS);
  }
  b.flushAll();
}

function renderThundaraStrike(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const S = ((fx?.seed ?? 41) | 0) * 23;
  const BOUNDS = [-82, 82, -168, 28], GLOW_BOUNDS = [-60, 60, -142, 14];
  const S1 = 0.24, S2 = 0.54, END_T = 1.58;
  const fl = ckVoltFlicker(t, S);
  const endFade = 1 - smooth(1.20, END_T, t);
  if (endFade <= 0.01) return;

  const buildU = seg(t, 0.0, S1);
  const strikeEnv = (t0, dur, amp) => {
    const a = t - t0;
    if (a < 0 || a > dur) return 0;
    return amp * smooth(0, 0.020, a) * Math.pow(1 - a / dur, 1.38) * (0.76 + 0.24 * Math.sin(a * 74 + t0 * 17));
  };
  const k1 = strikeEnv(S1, 0.42, 1.0), k2 = strikeEnv(S2, 0.48, 0.92), peakK = Math.max(k1, k2);
  const floorE = clamp(buildU * 0.28 * (t < S1 + 0.06 ? 1 : 0.12) + peakK * 0.88 + (t >= S1 ? 0.24 * (1 - smooth(0.96, END_T, t)) : 0), 0, 1.05) * fl * endFade;
  if (floorE > 0.02) {
    const poolRx = lerp(22, 48, smooth(0.0, 0.58, t));
    b.drawGroundArcPool(0, 2, poolRx, poolRx * 0.28, floorE);
  }

  const knotFade = smooth(0.0, 0.10, t) * (1 - smooth(0.84, 1.24, t)) * endFade;
  if (knotFade > 0.02) {
    const knotRx = lerp(16, 30, ease.outCubic(clamp(t / 0.34, 0, 1))) * (0.92 + 0.16 * peakK);
    const knotRy = knotRx * 0.46, ky = -134;
    b.drawField(3, Math.max(BOUNDS[0], Math.floor(-knotRx - 6)), Math.max(BOUNDS[2], Math.floor(ky - knotRy - 6)), Math.min(BOUNDS[1], Math.ceil(knotRx + 6)), Math.min(BOUNDS[3], Math.ceil(ky + knotRy + 6)), t, S, 0.56, [ky, knotRx, knotRy, knotFade * (0.72 + 0.45 * peakK)], [1.15, 1.35, 0.13, 24], [34, 13, 0.44, 0.72], [1.32, 1.06, 0.38, 0.08]);
  }

  if (t >= 0.04 && t < S1 + 0.03) {
    const lu = seg(t, 0.04, S1), lf = smooth(0, 0.18, lu) * (1 - smooth(0.92, 1.0, lu)), slot = Math.floor(t * 28);
    b.drawCrackleArc(S + 71 + slot * 5, -4, -132, -2, lerp(-130, -8, ease.inQuad(lu)), (0.42 + 0.48 * lu) * lf, BOUNDS, { thick: 0.54, forks: 0.30, jag: 0.34, glow: 0.28, glowBounds: GLOW_BOUNDS });
    if (lu > 0.35) {
      const su = seg(lu, 0.35, 1.0);
      b.drawCrackleArc(S + 97 + slot * 7, 4, 0, -2, lerp(0, -34, su), 0.56 * su, BOUNDS, { thick: 0.46, forks: 0.18, jag: 0.30, glow: 0.22, glowBounds: GLOW_BOUNDS });
    }
  }

  if (k1 > 0.03) {
    const slot1 = Math.floor((t - S1) * 18);
    const t1 = makeBoltTree(S + 211 + slot1 * 3, -6, -136, -4, 0, { jag: 0.28, forks: 0.34, maxDepth: 2, bow: -4, segLen: 5.0, w: 1.0 });
    b.inkBoltTree(writheBoltTree(t1, t, 2.4, 7.5, 18.0, true), clamp(k1 * 1.05, 0, 1.08), { thick: 1.02, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.44, heroFlash: t >= S1 && t < S1 + 0.048 });
  }
  if (k2 > 0.03) {
    const slot2 = Math.floor((t - S2) * 18);
    const t2 = makeBoltTree(S + 349 + slot2 * 5, 10, -132, 8, -2, { jag: 0.30, forks: 0.30, maxDepth: 2, bow: 5, segLen: 5.2, w: 0.96 });
    b.inkBoltTree(writheBoltTree(t2, t + 0.31, 2.2, 8.0, 19.5, true), clamp(k2 * 0.98, 0, 1.02), { thick: 0.90, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.40, heroFlash: t >= S2 && t < S2 + 0.044 });
  }

  if (peakK > 0.08) {
    const slot = Math.floor(t * 24);
    for (let i = 0; i < 4; i++) {
      const r = rng(S + 503 + slot * 11, i);
      const a0 = r.range(0, TAU), a1 = a0 + r.range(0.7, 1.9) * r.sign(), rad = lerp(12, 32, peakK);
      b.drawCrackleArc(S + 601 + slot * 13 + i * 7, Math.cos(a0) * rad * 0.85, -18 + Math.sin(a0) * rad * 0.58, Math.cos(a1) * rad * 0.95, -16 + Math.sin(a1) * rad * 0.55, peakK * 0.72, BOUNDS, { thick: 0.52, forks: 0.16, jag: 0.34, glow: 0.24, glowBounds: GLOW_BOUNDS });
    }
  }

  const flash1 = Math.exp(-Math.pow((t - (S1 + 0.02)) / 0.068, 2));
  const flash2 = Math.exp(-Math.pow((t - (S2 + 0.02)) / 0.064, 2));
  if (flash1 > 0.06) b.drawAnamorphicCross(-4, -10, 44 * flash1 + 6, 16 * flash1 + 4, flash1 * 0.95, BOUNDS);
  if (flash2 > 0.06) b.drawAnamorphicCross(8, -12, 40 * flash2 + 6, 15 * flash2 + 4, flash2 * 0.90, BOUNDS);

  for (let i = 0; i < 34; i++) {
    const r = rng(S + 811, i), isSecond = i >= 16;
    const born = (isSecond ? S2 : S1) + r.range(0.0, 0.12), life = Math.min(r.range(0.32, 0.68), Math.max(0.14, END_T - born));
    const age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life, ang = r.range(-Math.PI * 0.92, -Math.PI * 0.08), spd = r.range(48, 138);
    const vx0 = Math.cos(ang) * spd, vy0 = Math.sin(ang) * spd, drag = (1 - Math.exp(-age * 2.4)) / 2.4;
    const sx = (isSecond ? 8 : -4) + vx0 * drag;
    let sy = -8 + vy0 * drag + 105 * age * age;
    if (sy > 4) sy = 4 - Math.abs(sy - 4) * 0.42;
    b.drawVoltSpark(sx, sy, vx0 * Math.exp(-age * 2.4), vy0 * Math.exp(-age * 2.4) + 210 * age, smooth(0, 0.06, u) * (1 - smooth(0.42, 1.0, u)) * endFade, r.range(1.0, 2.2), 0.45 + 0.55 * Math.sin(t * 32 + i * 2.9), BOUNDS);
  }

  if (t >= 0.84 && t < END_T) {
    for (let i = 0; i < 16; i++) {
      const r = rng(S + 977, i), born = 0.84 + r.range(0.0, 0.24), life = Math.min(r.range(0.34, 0.58), Math.max(0.12, END_T - born));
      const age = t - born;
      if (age < 0 || age > life) continue;
      const u = age / life, px = lerp(-6, 8, r.next()) + Math.sin(age * 9 + i) * 6, py = lerp(-128, -4, r.next()) - age * r.range(18, 42);
      const e = smooth(0, 0.14, u) * (1 - smooth(0.45, 1.0, u)) * endFade;
      if (e > 0.08) { b.px(px, py, e > 0.62 ? H[1] : e > 0.34 ? H[3] : H[5], BOUNDS); b.glow(px, py, 4.0, b.ramp.glowMid, 0.26 * e); }
    }
  }
  b.flushAll();
}

function renderThundaraBurst(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const S = ((fx?.seed ?? 59) | 0) * 23;
  const BOUNDS = [-98, 98, -182, 30], GLOW_BOUNDS = [-74, 74, -156, 16];
  const S1 = 0.28, S2 = 0.60, S3 = 0.86, END_T = 1.98;
  const fl = ckVoltFlicker(t, S);
  const endFade = 1 - smooth(1.52, END_T, t);
  if (endFade <= 0.01) return;

  const buildU = seg(t, 0.0, S1);
  const strikeEnv = (t0, dur, amp) => {
    const a = t - t0;
    if (a < 0 || a > dur) return 0;
    return amp * smooth(0, 0.020, a) * Math.pow(1 - a / dur, 1.30) * (0.76 + 0.24 * Math.sin(a * 76 + t0 * 19));
  };
  const k1 = strikeEnv(S1, 0.44, 0.96), k2 = strikeEnv(S2, 0.56, 1.08), k3 = strikeEnv(S3, 0.64, 1.00);
  const centerK = Math.max(k2, k3), peakK = Math.max(k1, centerK);
  const hero1 = t >= S1 && t < S1 + 0.048, hero2 = (t >= S2 && t < S2 + 0.054) || (t >= S3 && t < S3 + 0.050);

  const floorE = clamp(buildU * 0.36 * (t < S1 + 0.06 ? 1 : 0.14) + peakK * 1.06 + (t >= S1 ? 0.34 * (1 - smooth(1.22, END_T, t)) : 0), 0, 1.20) * fl * endFade;
  if (floorE > 0.02) {
    const poolRx = lerp(26, 74, smooth(0.0, 0.90, t));
    b.drawGroundArcPool(0, 2, poolRx, poolRx * 0.28, floorE);
  }
  if (t >= S2 && t < END_T) {
    const crackFade = smooth(S2, S2 + 0.06, t) * (1 - smooth(1.24, END_T, t));
    b.drawLichtenbergCracks(makeLichtenbergCracks(S + 313, 7, 18, 56), t - S2, crackFade * (0.65 + 0.45 * centerK), t * 2.4, BOUNDS);
  }

  const crownFade = smooth(0.0, 0.10, t) * (1 - smooth(1.12, 1.58, t)) * endFade;
  if (crownFade > 0.02) {
    const crownRx = lerp(24, 48, ease.outCubic(clamp(t / 0.42, 0, 1))) * (0.94 + 0.18 * peakK), crownRy = crownRx * 0.42, ky = -148;
    b.drawField(3, Math.max(BOUNDS[0], Math.floor(-crownRx - 8)), Math.max(BOUNDS[2], Math.floor(ky - crownRy - 8)), Math.min(BOUNDS[1], Math.ceil(crownRx + 8)), Math.min(BOUNDS[3], Math.ceil(ky + crownRy + 8)), t, S, 0.64, [ky, crownRx, crownRy, crownFade * (0.76 + 0.48 * peakK)], [1.05, 1.25, 0.12, 28], [36, 17, 0.42, 0.76], [1.32, 1.08, 0.42, 0.08]);
  }

  if (t >= 0.04 && t < S1 + 0.03) {
    const lu = seg(t, 0.04, S1), lf = smooth(0, 0.16, lu) * (1 - smooth(0.92, 1.0, lu)), slot = Math.floor(t * 28), yTip = lerp(-144, -6, ease.inQuad(lu));
    b.drawCrackleArc(S + 71 + slot * 5, -24, -146, lerp(-20, -4, lu), yTip, (0.48 + 0.50 * lu) * lf, BOUNDS, { thick: 0.62, forks: 0.28, jag: 0.32, glow: 0.32, glowBounds: GLOW_BOUNDS });
    b.drawCrackleArc(S + 89 + slot * 7, 24, -144, lerp(20, 4, lu), yTip, (0.48 + 0.50 * lu) * lf, BOUNDS, { thick: 0.62, forks: 0.28, jag: 0.32, glow: 0.32, glowBounds: GLOW_BOUNDS });
    const ringR = lerp(46, 20, ease.inQuad(lu));
    for (let i = 0; i < 4; i++) {
      const a0 = (i / 4) * TAU + t * 5.2, a1 = a0 + 1.15;
      b.drawCrackleArc(S + 113 + slot * 9 + i * 5, Math.cos(a0) * ringR, 2 + Math.sin(a0) * ringR * 0.32, Math.cos(a1) * ringR, 2 + Math.sin(a1) * ringR * 0.32, 0.58 * lf, BOUNDS, { thick: 0.48, forks: 0.14, jag: 0.26, glow: 0.24, glowBounds: GLOW_BOUNDS });
    }
  }

  if (k1 > 0.03) {
    const slot1 = Math.floor((t - S1) * 18);
    b.inkBoltTree(writheBoltTree(makeBoltTree(S + 211 + slot1 * 3, -32, -150, -3, 0, { jag: 0.28, forks: 0.36, maxDepth: 2, bow: -7, segLen: 5.0, w: 1.02 }), t, 2.5, 7.2, 18.0, true), clamp(k1 * 1.06, 0, 1.10), { thick: 1.18, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.46, heroFlash: hero1 });
    b.inkBoltTree(writheBoltTree(makeBoltTree(S + 257 + slot1 * 5, 32, -148, 3, 0, { jag: 0.28, forks: 0.34, maxDepth: 2, bow: 7, segLen: 5.0, w: 0.98 }), t + 0.23, 2.4, 7.6, 19.0, true), clamp(k1 * 1.02, 0, 1.08), { thick: 1.10, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.44, heroFlash: hero1 });
  }

  if (centerK > 0.03) {
    const shellR = lerp(24, 44, ease.outCubic(clamp((t - S2) / 0.34, 0, 1))) * (0.85 + 0.20 * centerK);
    b.drawField(3, Math.max(BOUNDS[0], Math.floor(-shellR - 6)), Math.max(BOUNDS[2], Math.floor(-24 - shellR * 0.72 - 6)), Math.min(BOUNDS[1], Math.ceil(shellR + 6)), Math.min(BOUNDS[3], Math.ceil(-24 + shellR * 0.65 + 6)), t, S, 0.66, [-24, shellR, shellR * 0.68, centerK * 0.92], [1.1, 1.1, 0.13, 0], [-64, 409, 0.40, 0.78], [1.28, 1.06, 0.44, 0.10]);
    const slotC = Math.floor((t - S2) * 18);
    const mainTree = makeBoltTree(S + 349 + slotC * 5, 0, -152, 0, 2, { jag: 0.26, forks: 0.44, maxDepth: 2, bow: slotC % 2 === 0 ? 4 : -4, segLen: 4.8, w: 1.15 });
    b.inkBoltTree(writheBoltTree(mainTree, t, 3.0, 6.8, 21.0, true), clamp(centerK * 1.12, 0, 1.15), { thick: 1.52, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.56, heroFlash: hero2 });
    for (let h = 0; h < 2; h++) {
      let prevX = 0, prevY = -146;
      for (let k = 0; k <= 12; k++) {
        const f = k / 12, ang = f * TAU * 1.85 - t * 14.0 + h * Math.PI;
        const r = lerp(18, 28, Math.sin(f * Math.PI)) * (0.78 + 0.28 * centerK);
        const cx = Math.cos(ang) * r, cy = lerp(-146, 0, f);
        if (k > 0) b.drawCrackleArc(S + 521 + h * 37 + k * 7 + slotC * 3, prevX, prevY, cx, cy, centerK * 0.82, BOUNDS, { thick: 0.62, forks: 0.16, jag: 0.22, glow: 0.28, glowBounds: GLOW_BOUNDS });
        prevX = cx; prevY = cy;
      }
    }
  }

  if (peakK > 0.08) {
    const slot = Math.floor(t * 24);
    for (let i = 0; i < 5; i++) {
      const r = rng(S + 641 + slot * 11, i);
      const a0 = r.range(0, TAU), a1 = a0 + r.range(0.8, 2.0) * r.sign(), rad = lerp(16, 46, peakK);
      b.drawCrackleArc(S + 701 + slot * 13 + i * 7, Math.cos(a0) * rad * 0.90, -20 + Math.sin(a0) * rad * 0.56, Math.cos(a1) * rad * 0.98, -16 + Math.sin(a1) * rad * 0.52, peakK * 0.78, BOUNDS, { thick: 0.58, forks: 0.20, jag: 0.34, glow: 0.26, glowBounds: GLOW_BOUNDS });
    }
  }

  const f1 = Math.exp(-Math.pow((t - (S1 + 0.02)) / 0.072, 2)), f2 = Math.exp(-Math.pow((t - (S2 + 0.02)) / 0.078, 2)), f3 = Math.exp(-Math.pow((t - (S3 + 0.02)) / 0.082, 2));
  if (f1 > 0.06) b.drawAnamorphicCross(0, -10, 56 * f1 + 8, 20 * f1 + 4, f1 * 0.96, BOUNDS);
  if (f2 > 0.06) b.drawAnamorphicCross(0, -14, 72 * f2 + 10, 26 * f2 + 5, f2 * 1.05, BOUNDS);
  if (f3 > 0.06) b.drawAnamorphicCross(0, -12, 68 * f3 + 8, 24 * f3 + 5, f3 * 1.00, BOUNDS);

  for (let i = 0; i < 58; i++) {
    const r = rng(S + 853, i), wIdx = i < 18 ? 0 : i < 38 ? 1 : 2;
    const born = (wIdx === 0 ? S1 : wIdx === 1 ? S2 : S3) + r.range(0.0, 0.14), life = Math.min(r.range(0.36, 0.78), Math.max(0.14, END_T - born));
    const age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life, ang = r.range(-Math.PI * 0.94, -Math.PI * 0.06), spd = r.range(62, 178);
    const vx0 = Math.cos(ang) * spd, vy0 = Math.sin(ang) * spd, drag = (1 - Math.exp(-age * 2.2)) / 2.2;
    let sy = -10 + vy0 * drag + 115 * age * age;
    if (sy > 5) sy = 5 - Math.abs(sy - 5) * 0.45;
    b.drawVoltSpark(vx0 * drag, sy, vx0 * Math.exp(-age * 2.2), vy0 * Math.exp(-age * 2.2) + 230 * age, smooth(0, 0.05, u) * (1 - smooth(0.42, 1.0, u)) * endFade, r.range(1.1, 2.4), 0.45 + 0.55 * Math.sin(t * 34 + i * 2.9), BOUNDS);
  }
  if (t >= 1.12 && t < END_T) {
    for (let i = 0; i < 24; i++) {
      const r = rng(S + 1013, i), born = 1.12 + r.range(0.0, 0.28), life = Math.min(r.range(0.36, 0.64), Math.max(0.14, END_T - born));
      const age = t - born;
      if (age < 0 || age > life) continue;
      const u = age / life, px = r.range(-18, 18) + Math.sin(age * 9 + i) * 7, py = lerp(-144, -2, r.next()) - age * r.range(20, 48);
      const e = smooth(0, 0.14, u) * (1 - smooth(0.46, 1.0, u)) * endFade;
      if (e > 0.08) { b.px(px, py, e > 0.62 ? H[1] : e > 0.34 ? H[3] : H[5], BOUNDS); b.glow(px, py, 4.4, b.ramp.glowMid, 0.28 * e); }
    }
  }
  b.flushAll();
}

function renderTempestSpear(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const S = ((fx?.seed ?? 29) | 0) * 23;
  const BOUNDS = [-102, 102, -190, 28], GLOW_BOUNDS = [-78, 78, -162, 14];
  const SRC_X = -62, SRC_Y = -168, HIT_X = 14, HIT_Y = -2;
  const S1 = 0.44, S2 = 0.84, S3 = 1.18;
  const fl = ckVoltFlicker(t, S);
  const endFade = 1 - smooth(2.36, 2.78, t);
  if (endFade <= 0.01) return;

  const dxAxis = HIT_X - SRC_X, dyAxis = HIT_Y - SRC_Y, axisLen = Math.hypot(dxAxis, dyAxis);
  const ux = dxAxis / axisLen, uy = dyAxis / axisLen, nx = -uy, ny = ux;
  const strikeEnv = (t0, dur, amp) => {
    const a = t - t0;
    if (a < 0 || a > dur) return 0;
    return amp * smooth(0, 0.022, a) * Math.pow(1 - a / dur, 1.32) * (0.74 + 0.26 * Math.sin(a * 72 + t0 * 13));
  };
  const k1 = strikeEnv(S1, 0.44, 1.0), k2 = strikeEnv(S2, 0.38, 0.88), k3 = strikeEnv(S3, 0.56, 0.80);
  const peakK = Math.max(k1, k2, k3);
  const activeIdx = k3 >= k2 && k3 >= k1 && k3 > 0 ? 2 : k2 >= k1 && k2 > 0 ? 1 : 0;
  const buildU = seg(t, 0.0, S1);

  const floorEnergy = clamp(buildU * 0.44 * (t < S1 + 0.08 ? 1 : 0.15) + peakK * 1.12 + (t >= S1 ? 0.40 * (1 - smooth(1.62, 2.68, t)) : 0), 0, 1.12) * endFade;
  const poolRx = 18 + 46 * clamp(buildU * 0.35 + (t >= S1 ? 0.68 : 0), 0, 1);
  b.drawGroundArcPool(HIT_X, HIT_Y + 3, poolRx, poolRx * 0.32, (0.28 + 0.38 * peakK) * fl * smooth(0.0, 0.08, t) * endFade);

  if (t >= S1) {
    const cracks = makeLichtenbergCracks(S + 17, 10, 22, 64).map((c) => ({ ...c, pts: c.pts.map(([cx, cy]) => [cx + HIT_X, cy + HIT_Y + 2]) }));
    b.drawLichtenbergCracks(cracks, t - S1, floorEnergy * 0.90, t * 2.5, BOUNDS);
  }

  if (t < S1 + 0.05) {
    const fade = smooth(0.0, 0.13, t) * (1 - smooth(S1 - 0.01, S1 + 0.05, t));
    if (fade > 0.02) {
      const forgeR = lerp(8, 22, ease.outCubic(buildU));
      b.drawField(4, SRC_X - forgeR - 6, SRC_Y - forgeR - 6, SRC_X + forgeR + 6, SRC_Y + forgeR + 6, t, S, 0.62, [SRC_X, SRC_Y, forgeR, fade], [ux, uy, buildU, 0]);
      const stepSlot = Math.floor(t * 22);
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * TAU + t * 3.4 + rand(S, i, 3) * 0.6, rOut = lerp(42, 16, ease.inQuad(buildU)), rIn = lerp(12, 3, ease.inQuad(buildU));
        b.drawCrackleArc(S + 113 + i * 19 + stepSlot * 7, SRC_X + Math.cos(ang) * rOut, SRC_Y + Math.sin(ang) * rOut, SRC_X + Math.cos(ang + 0.3) * rIn, SRC_Y + Math.sin(ang + 0.3) * rIn, (0.45 + 0.55 * buildU) * fade, BOUNDS, { thick: 0.56, forks: 0.20, glow: 0.26, glowBounds: GLOW_BOUNDS });
      }
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * TAU - t * 2.9 + rand(S, i, 7) * 0.5, rOut = lerp(40, 10, ease.inQuad(buildU)), rIn = lerp(14, 2, ease.inQuad(buildU));
        b.drawCrackleArc(S + 211 + i * 13 + stepSlot * 5, HIT_X + Math.cos(ang) * rOut, HIT_Y + Math.sin(ang) * rOut * 0.34, HIT_X + Math.cos(ang + 0.35) * rIn, HIT_Y + Math.sin(ang + 0.35) * rIn * 0.34, (0.38 + 0.52 * buildU) * fade, BOUNDS, { thick: 0.52, forks: 0.16, glow: 0.22, glowBounds: GLOW_BOUNDS });
      }
      if (t >= 0.18) {
        const lu = seg(t, 0.18, S1);
        b.inkBoltTree(makeBoltTree(S + 311, SRC_X, SRC_Y, HIT_X, HIT_Y, { jag: 0.15, forks: 0.46, maxDepth: 2, segLen: 3.4 }), 0.62 + 0.36 * lu, { thick: 0.64, upTo: clamp(ease.inQuad(lu), 0.10, 1.0), bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.30 });
        if (t >= 0.32) {
          const upDist = lerp(6, 44, ease.outQuad(seg(t, 0.32, S1)));
          b.drawCrackleArc(S + 419 + stepSlot * 11, HIT_X, HIT_Y, HIT_X - ux * upDist + (rand(S, stepSlot, 4) - 0.5) * 6, HIT_Y - uy * upDist, 0.84 * fade, BOUNDS, { thick: 0.72, forks: 0.30, glow: 0.36, glowBounds: GLOW_BOUNDS });
        }
      }
      b.glow(SRC_X, SRC_Y, 28, b.ramp.glowMid, 0.42 * fade);
    }
  }

  const baseTree = makeBoltTree(S + 521 + activeIdx * 43, SRC_X + activeIdx * 3, SRC_Y, HIT_X, HIT_Y, { jag: 0.14, forks: 0.56, maxDepth: 2, segLen: 3.4 });
  if (peakK > 0.04) {
    const heroFrame = (t >= S1 && t < S1 + 0.055) || (t >= S2 && t < S2 + 0.042) || (t >= S3 && t < S3 + 0.040);
    const wakeRMax = 14 + 13 * peakK;
    b.drawField(5, Math.max(BOUNDS[0], Math.floor(Math.min(SRC_X, HIT_X) - wakeRMax * 1.7)), Math.max(BOUNDS[2], Math.floor(Math.min(SRC_Y, HIT_Y) - 18)), Math.min(BOUNDS[1], Math.ceil(Math.max(SRC_X, HIT_X) + wakeRMax * 1.7)), Math.min(BOUNDS[3], Math.ceil(Math.max(SRC_Y, HIT_Y) + 12)), t, S, 0.60, [SRC_X, SRC_Y, axisLen, wakeRMax], [ux, uy, peakK, 0]);
    b.inkBoltTree(writheBoltTree(baseTree, t, 2.8, 5.4, 24.0, true, false), clamp(peakK * 1.16, 0, 1), { thick: heroFrame ? 1.50 : 1.15, heroFlash: heroFrame, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.52 });

    const barbStep = Math.floor(t * 24), barbPositions = [0.42, 0.66, 0.86];
    for (let bi = 0; bi < 3; bi++) {
      const bu = barbPositions[bi], bx = lerp(SRC_X, HIT_X, bu), by = lerp(SRC_Y, HIT_Y, bu);
      for (const side of [-1, 1]) {
        const sweepLen = lerp(24, 44, bu) * (0.72 + 0.28 * rand(S, bi * 3 + side, barbStep));
        b.drawCrackleArc(S + 641 + bi * 37 + (side > 0 ? 11 : 23) + barbStep * 13, bx, by, bx - ux * sweepLen * 0.62 + nx * side * sweepLen * 0.78, by - uy * sweepLen * 0.62 + ny * side * sweepLen * 0.78, peakK * (0.72 + 0.22 * bu), BOUNDS, { thick: 0.62, forks: 0.24, jag: 0.24, glow: 0.28, glowBounds: GLOW_BOUNDS });
      }
    }
    const splashStep = Math.floor(t * 28);
    for (let i = 0; i < 4; i++) {
      const side = i % 2 === 0 ? 1 : -1;
      b.drawCrackleArc(S + 761 + i * 29 + splashStep * 13, HIT_X, HIT_Y, HIT_X + side * (16 + rand(S, i, splashStep) * 48) + 8, HIT_Y - 3 - rand(S, i + 9, splashStep) * 32, peakK * 0.90, BOUNDS, { thick: 0.68, forks: 0.30, glow: 0.32, glowBounds: GLOW_BOUNDS });
    }
    if (heroFrame || peakK > 0.56) b.drawAnamorphicCross(HIT_X, HIT_Y, heroFrame ? 48 : 28 * peakK, heroFrame ? 20 : 11 * peakK, heroFrame ? 1.0 : peakK * 0.72, BOUNDS);
    b.glow(HIT_X, HIT_Y - 12, 48, b.ramp.glowMid, 0.58 * peakK);
    b.glow(lerp(SRC_X, HIT_X, 0.50), lerp(SRC_Y, HIT_Y, 0.50), 46, b.ramp.glowDeep, 0.38 * peakK);
  }

  if (t >= S3 + 0.32 && t < 2.76) {
    const u = seg(t, S3 + 0.32, 2.72), trunk = baseTree[0].pts;
    for (let i = 0; i < trunk.length - 1; i++) {
      const pieceEnd = 0.24 + 0.76 * rand(S, i, 17);
      if (u > pieceEnd) continue;
      const k = 1 - u / pieceEnd;
      const dx = (rand(S, i, 23) - 0.5) * 16 * u + nx * (rand(S, i, 31) - 0.5) * 10 * u, dy = -14 * u;
      b.line(trunk[i][0] + dx, trunk[i][1] + dy, trunk[i + 1][0] + dx, trunk[i + 1][1] + dy, k > 0.65 ? H[2] : k > 0.35 ? H[4] : H[6], BOUNDS);
      if (i % 4 === 0 && k > 0.3) b.glow(trunk[i][0] + dx, trunk[i][1] + dy, 6.2, H[4], 0.26 * k);
    }
  }

  const strikes = [S1, S2, S3];
  for (let si = 0; si < 3; si++) {
    const t0 = strikes[si];
    if (t < t0) continue;
    for (let i = 0; i < (si === 0 ? 32 : 18); i++) {
      const r = rng(S + 919 + si * 131, i), age = t - (t0 + r.range(0, 0.06)), life = r.range(0.32, 0.88);
      if (age < 0 || age > life) continue;
      const k = 1 - age / life, ang = -Math.PI * 0.44 + r.range(-1.32, 1.18), spd = r.range(85, 220), dragT = (1 - Math.exp(-age * 3.3)) / 3.3;
      const px = HIT_X + Math.cos(ang) * spd * dragT;
      let py = HIT_Y + Math.sin(ang) * spd * dragT + age * age * 145;
      if (py > 4) py = 4 - Math.abs(py - 4) * 0.45;
      b.drawVoltSpark(px, py, Math.cos(ang) * spd * Math.exp(-age * 3.3), Math.sin(ang) * spd * Math.exp(-age * 3.3) + age * 290, k * endFade, r.chance(0.24) ? 2.1 : r.range(1.0, 1.55), 0.55 + 0.45 * Math.sin(t * 44 + i * 3.1), BOUNDS);
    }
  }
  b.flushAll();
}

const CAGE_PILLARS = [
  { x: -46, y: -12, topY: -146, t0: 0.24, seed: 101 },
  { x: 46, y: -12, topY: -146, t0: 0.32, seed: 137 },
  { x: -62, y: 10, topY: -136, t0: 0.40, seed: 179 },
  { x: 62, y: 10, topY: -136, t0: 0.48, seed: 223 },
];

function renderStormCage(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 41) | 0) * 23;
  const BOUNDS = [-102, 102, -158, 32], GLOW_BOUNDS = [-78, 78, -132, 16];
  const IMPLODE_T = 1.62, END_T = 2.68;
  const fl = ckVoltFlicker(t, S);
  const endFade = 1 - smooth(2.26, END_T, t);
  if (endFade <= 0.01) return;

  const startIn = smooth(0.0, 0.12, t);
  const cageUp = smooth(0.24, 0.62, t) * (1 - smooth(IMPLODE_T, IMPLODE_T + 0.18, t));
  const impAge = t - IMPLODE_T;
  const impEnv = impAge >= 0 && impAge < 0.72 ? smooth(0, 0.025, impAge) * Math.pow(1 - impAge / 0.72, 1.35) : 0;
  const impHero = impAge >= 0 && impAge < 0.06;

  b.drawGroundArcPool(0, 0, lerp(34, 82, smooth(0.04, 0.58, t)), 26, (0.18 * startIn * (1 - smooth(0.55, 1.9, t)) + 0.28 * cageUp + 0.56 * impEnv) * fl * endFade);

  if (t < 0.56) {
    const stepSlot = Math.floor(t * 20);
    for (let i = 0; i < 4; i++) {
      const pl = CAGE_PILLARS[i];
      if (t >= pl.t0 + 0.06) continue;
      const u = seg(t, 0.02, pl.t0), f = smooth(0.02, 0.10, t) * (1 - smooth(pl.t0, pl.t0 + 0.06, t));
      if (f <= 0.02) continue;
      for (let k = 0; k < 2; k++) {
        const a = t * 4.5 + k * Math.PI + i, r = lerp(16, 4, u);
        b.drawCrackleArc(S + 40 + i * 29 + k * 13 + stepSlot * 5, pl.x + Math.cos(a) * r, pl.y + Math.sin(a) * r * 0.34, pl.x, pl.y, 0.65 * f, BOUNDS, { thick: 0.48, forks: 0.15, glow: 0.20, glowBounds: GLOW_BOUNDS });
      }
    }
  }
  if (t >= IMPLODE_T) {
    b.drawLichtenbergCracks(makeLichtenbergCracks(S + 89, 10, 24, 68), impAge, clamp(impEnv * 1.15 + (1 - smooth(2.05, END_T, t)) * 0.35, 0, 1.1) * endFade, t * 2.6, BOUNDS);
  }

  const pullIn = ease.inCubic(seg(t, IMPLODE_T - 0.26, IMPLODE_T));
  const curPos = CAGE_PILLARS.map((pl) => ({ ...pl, cx: lerp(pl.x, 0, pullIn), cy: lerp(pl.y, -2, pullIn) }));

  if (t >= 0.22 && t < IMPLODE_T + 0.16) {
    const pFadeOut = 1 - smooth(IMPLODE_T, IMPLODE_T + 0.16, t);
    for (let i = 0; i < 4; i++) {
      const pl = curPos[i];
      if (t < pl.t0 - 0.02) continue;
      const age = t - pl.t0, slam = smooth(0, 0.03, age), slamBurst = Math.exp(-Math.pow((age - 0.03) / 0.08, 2));
      const pPow = clamp((0.68 + 0.42 * slamBurst + 0.24 * pullIn) * slam * pFadeOut, 0, 1.15) * fl;
      if (pPow <= 0.04) continue;
      const colR = 7 + 5 * slamBurst + 4 * pullIn;
      b.drawField(6, Math.max(BOUNDS[0], Math.floor(pl.cx - colR * 1.6)), Math.max(BOUNDS[2], pl.topY + 18), Math.min(BOUNDS[1], Math.ceil(pl.cx + colR * 1.6)), Math.min(BOUNDS[3], Math.ceil(pl.cy + 6)), t, S + pl.seed, 0.52, [pl.cx, pl.cy, pl.topY, colR], [pPow, 0, 0, 0]);
      const tree = makeBoltTree(S + pl.seed + Math.floor(age * 4) * 7, pl.cx, pl.topY, pl.cx, pl.cy, { jag: 0.11, forks: 0.34, maxDepth: 1, segLen: 4.0 });
      b.inkBoltTree(writheBoltTree(tree, t + i * 0.4, 2.2, 5.5, 22.0, true, false), pPow, { thick: slamBurst > 0.4 ? 1.15 : 0.85, heroFlash: slamBurst > 0.65, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.36 });
      if (slamBurst > 0.45) b.drawAnamorphicCross(pl.cx, pl.cy, 22 * slamBurst, 9 * slamBurst, slamBurst * 0.85, BOUNDS);
    }
    if (t >= 0.48 && pFadeOut > 0.05) {
      const linkFade = smooth(0.48, 0.64, t) * pFadeOut;
      const pairs = [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2]], tick = Math.floor(t * 24), bands = [-18, -56, -98];
      for (let bi = 0; bi < 3; bi++) {
        for (let pi = 0; pi < 6; pi++) {
          if ((pi + bi + tick) % 3 === 0) continue;
          const a = curPos[pairs[pi][0]], bp = curPos[pairs[pi][1]], yOff = bands[bi] + Math.sin(t * 14 + bi * 2.1 + pi) * 8;
          b.drawCrackleArc(S + 400 + bi * 71 + pi * 19 + tick * 11, a.cx, a.cy + yOff, bp.cx, bp.cy + yOff, (0.62 + 0.38 * pullIn) * linkFade, BOUNDS, { thick: 0.56, forks: 0.22, jag: 0.24, glow: 0.26, glowBounds: GLOW_BOUNDS });
        }
      }
    }
  }

  if (impEnv > 0.04) {
    const burstR = lerp(16, 44, ease.outCubic(seg(t, IMPLODE_T, IMPLODE_T + 0.28)));
    const burstH = lerp(65, 134, ease.outCubic(seg(t, IMPLODE_T, IMPLODE_T + 0.24)));
    b.drawField(7, -burstR - 8, -burstH, burstR + 8, 12, t, S, 0.64, [burstR, burstH, impEnv, 0]);
    const tick = Math.floor(t * 26), reach = lerp(24, 82, ease.outExpo(seg(t, IMPLODE_T, IMPLODE_T + 0.16)));
    for (let i = 0; i < 6; i++) {
      const ang = -Math.PI * 0.92 + (i / 5) * Math.PI * 0.84 + (rand(S, i, tick) - 0.5) * 0.22;
      b.drawCrackleArc(S + 701 + i * 31 + tick * 7, 0, -28, Math.cos(ang) * reach, -28 + Math.sin(ang) * reach * 0.88, impEnv * 1.05, BOUNDS, { thick: impHero ? 1.15 : 0.78, forks: 0.36, jag: 0.26, heroFlash: impHero, glow: 0.38, glowBounds: GLOW_BOUNDS });
    }
    b.drawAnamorphicCross(0, -22, impHero ? 56 : 34 * impEnv, impHero ? 24 : 14 * impEnv, impHero ? 1.0 : impEnv * 0.85, BOUNDS);
    b.glow(0, -24, 52, b.ramp.glowMid, 0.60 * impEnv);
  }

  for (let i = 0; i < 62; i++) {
    const r = rng(S + 977, i), isImp = i >= 24, pIdx = i % 4;
    const age = t - (isImp ? IMPLODE_T + r.range(0, 0.08) : CAGE_PILLARS[pIdx].t0 + r.range(0, 0.06)), life = r.range(0.32, 0.84);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, sx = isImp ? r.range(-8, 8) : CAGE_PILLARS[pIdx].x, sy = isImp ? r.range(-36, -6) : CAGE_PILLARS[pIdx].y;
    const ang = -Math.PI * 0.5 + r.range(-1.42, 1.42), spd = isImp ? r.range(90, 225) : r.range(55, 135), dragT = (1 - Math.exp(-age * 3.2)) / 3.2;
    let py = sy + Math.sin(ang) * spd * dragT + age * age * 150;
    if (py > 12) py = 12 - Math.abs(py - 12) * 0.45;
    b.drawVoltSpark(sx + Math.cos(ang) * spd * dragT, py, Math.cos(ang) * spd * Math.exp(-age * 3.2), Math.sin(ang) * spd * Math.exp(-age * 3.2) + age * 300, k * endFade, r.chance(0.24) ? 2.0 : r.range(1.0, 1.55), 0.52 + 0.48 * Math.sin(t * 42 + i * 3.7), BOUNDS);
  }
  b.flushAll();
}

function whipCurve(u, t, phase) {
  return [u * 186, -Math.sin(u * Math.PI) * 18 + Math.sin(u * 5.2 - phase * 10.5) * lerp(8, 34, Math.pow(u, 0.85)) + Math.sin(u * 14 - t * 34) * 3.0 * u];
}

function renderArcWhip(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const S = ((fx?.seed ?? 53) | 0) * 23;
  const BOUNDS = [-32, 206, -98, 58], GLOW_BOUNDS = [-18, 184, -76, 40];
  const CRACK_T = 0.34, RECOIL_T = 0.86, END_T = 1.80;
  const fl = ckVoltFlicker(t, S);
  const endFade = 1 - smooth(1.42, END_T, t);
  if (endFade <= 0.01) return;

  const startIn = smooth(0.0, 0.10, t);
  const whipOut = ease.outExpo(seg(t, 0.16, CRACK_T + 0.06));
  const crackFlash = Math.exp(-Math.pow((t - (CRACK_T + 0.03)) / 0.085, 2));
  const recoilFlash = Math.exp(-Math.pow((t - (RECOIL_T + 0.03)) / 0.09, 2));
  const lashFade = smooth(0.14, 0.24, t) * (1 - smooth(1.06, 1.48, t));

  if (t < 0.46) {
    const cFade = startIn * (1 - smooth(0.28, 0.46, t)), cR = lerp(5, 16, seg(t, 0.0, 0.24));
    b.drawField(8, -cR - 4, -cR - 4, cR + 4, cR + 4, t, S, 0.58, [0, 0, cR, cFade], [1.0, 0.16, -90, 11], [0, 1.1, 0, 0.72]);
    const slot = Math.floor(t * 24);
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + t * 5.2;
      b.drawCrackleArc(S + 37 + i * 17 + slot * 7, Math.cos(a) * 22, Math.sin(a) * 22, 0, 0, 0.75 * cFade, BOUNDS, { thick: 0.52, forks: 0.18, glow: 0.24, glowBounds: GLOW_BOUNDS });
    }
  }

  if (t >= 0.14 && lashFade > 0.03) {
    const phase = seg(t, 0.14, 1.42), headU = clamp(whipOut, 0.06, 1.0), tailU = smooth(0.96, 1.42, t) * 0.65;
    const lashPow = clamp((0.76 + 0.40 * crackFlash + 0.34 * recoilFlash) * lashFade, 0, 1.18) * fl;
    const spine = [];
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    for (let i = 0; i <= 26; i++) {
      const pt = whipCurve(lerp(tailU, headU, i / 26), t, phase);
      spine.push(pt);
      if (pt[0] < minX) minX = pt[0]; if (pt[0] > maxX) maxX = pt[0];
      if (pt[1] < minY) minY = pt[1]; if (pt[1] > maxY) maxY = pt[1];
    }
    b.drawField(9, Math.max(BOUNDS[0], Math.floor(minX - 18)), Math.max(BOUNDS[2], Math.floor(minY - 18)), Math.min(BOUNDS[1], Math.ceil(maxX + 18)), Math.min(BOUNDS[3], Math.ceil(maxY + 18)), t, S, 0.58, [tailU, headU, phase, lashPow], [crackFlash, recoilFlash, spine[0][0], spine[26][0]]);

    const whipTree = [], tick = Math.floor(t * 20), hero = crackFlash > 0.65 || recoilFlash > 0.65;
    for (let i = 0; i < 26; i += 3) {
      const a = spine[i], bp = spine[Math.min(26, i + 3)];
      const sub = makeBoltTree(S + 211 + i * 19 + (tick % 3) * 7, a[0], a[1], bp[0], bp[1], { jag: 0.20, forks: 0.42, maxDepth: 1, segLen: 3.4 });
      for (const br of sub) whipTree.push(br);
    }
    b.inkBoltTree(writheBoltTree(whipTree, t, 2.0, 5.0, 26.0, true, false), clamp(lashPow * 1.12, 0, 1), { thick: hero ? 1.32 : 0.96, heroFlash: hero, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.42 });

    const tip = spine[26], tipFlash = Math.max(crackFlash, recoilFlash * 0.9);
    if (tipFlash > 0.12) {
      const bt = Math.floor(t * 28);
      for (let i = 0; i < 5; i++) {
        const ang = -1.35 + (i / 4) * 2.7 + (rand(S, i, bt) - 0.5) * 0.28, len = lerp(18, 48, tipFlash) * (0.7 + 0.3 * rand(S, i + 7, bt));
        b.drawCrackleArc(S + 601 + i * 23 + bt * 11, tip[0], tip[1], clamp(tip[0] + Math.cos(ang) * len, BOUNDS[0], BOUNDS[1]), clamp(tip[1] + Math.sin(ang) * len, BOUNDS[2], BOUNDS[3]), tipFlash * 1.05, BOUNDS, { thick: hero ? 1.05 : 0.72, forks: 0.34, heroFlash: hero, glow: 0.34, glowBounds: GLOW_BOUNDS });
      }
      b.drawAnamorphicCross(clamp(tip[0], -6, 180), clamp(tip[1], -74, 34), 38 * tipFlash, 16 * tipFlash, tipFlash, BOUNDS);
    }
  }

  if (t >= 1.16 && t < 1.78) {
    const u = seg(t, 1.16, 1.76);
    for (let i = 0; i < 24; i++) {
      const pieceEnd = 0.25 + 0.75 * rand(S, i, 29);
      if (u > pieceEnd) continue;
      const k = 1 - u / pieceEnd;
      const [ax, ay] = whipCurve(i / 24, 1.16, 0.85), [bx, by] = whipCurve((i + 1) / 24, 1.16, 0.85);
      const dx = (rand(S, i, 37) - 0.3) * 16 * u, dy = -12 * u + (rand(S, i, 41) - 0.5) * 12 * u;
      b.line(ax + dx, ay + dy, bx + dx, by + dy, k > 0.62 ? H[2] : k > 0.32 ? H[4] : H[6], BOUNDS);
      if (i % 4 === 0 && k > 0.3) b.glow(ax + dx, ay + dy, 5.8, H[4], 0.24 * k);
    }
  }

  for (let i = 0; i < 54; i++) {
    const r = rng(S + 907, i), isCrack = i < 30, born = (isCrack ? CRACK_T : RECOIL_T) + r.range(0, 0.08), life = r.range(0.28, 0.72);
    const age = t - born;
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, [sx, sy] = whipCurve(isCrack ? r.range(0.65, 1.0) : r.range(0.35, 1.0), born, seg(born, 0.14, 1.42));
    const ang = r.range(-1.6, 1.6), spd = r.range(65, 190), dragT = (1 - Math.exp(-age * 3.4)) / 3.4;
    b.drawVoltSpark(sx + Math.cos(ang) * spd * dragT, sy + Math.sin(ang) * spd * dragT + age * age * 120, Math.cos(ang) * spd * Math.exp(-age * 3.4), Math.sin(ang) * spd * Math.exp(-age * 3.4) + age * 240, k * endFade, r.chance(0.25) ? 2.0 : r.range(1.0, 1.55), 0.55 + 0.45 * Math.sin(t * 48 + i * 3.3), BOUNDS);
  }
  b.flushAll();
}

function renderFulgurNova(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const S = ((fx?.seed ?? 67) | 0) * 23;
  const BOUNDS = [-110, 110, -124, 80], GLOW_BOUNDS = [-84, 84, -98, 56];
  const DET_T = 0.54, ECHO_T = 0.98, END_T = 2.38;
  const fl = ckVoltFlicker(t, S);
  const endFade = 1 - smooth(1.94, END_T, t);
  if (endFade <= 0.01) return;

  const startIn = smooth(0.0, 0.12, t), implU = seg(t, 0.0, DET_T - 0.08), stallU = seg(t, DET_T - 0.08, DET_T);
  const detAge = t - DET_T, detEnv = detAge >= 0 && detAge < 0.72 ? smooth(0, 0.022, detAge) * Math.pow(1 - detAge / 0.72, 1.32) * (0.76 + 0.24 * Math.sin(detAge * 70)) : 0;
  const echoAge = t - ECHO_T, echoEnv = echoAge >= 0 && echoAge < 0.62 ? smooth(0, 0.025, echoAge) * Math.pow(1 - echoAge / 0.62, 1.40) * (0.78 + 0.22 * Math.sin(echoAge * 64)) : 0;
  const peakK = Math.max(detEnv, echoEnv * 0.85), hero = (detAge >= 0 && detAge < 0.055) || (echoAge >= 0 && echoAge < 0.042);

  b.drawGroundArcPool(0, 48, lerp(28, 78, smooth(0.06, 0.72, t)), 18, (0.14 * startIn + 0.36 * peakK) * fl * endFade);

  if (t < DET_T + 0.04) {
    const cFade = startIn * (1 - smooth(DET_T, DET_T + 0.04, t));
    const coreR = stallU > 0 ? lerp(16, 7, ease.inQuad(stallU)) : lerp(6, 17, ease.outCubic(implU));
    b.drawField(10, -coreR - 6, -coreR - 6, coreR + 6, coreR + 6, t, S, 0.64, [coreR, cFade, stallU, 0]);
    const slot = Math.floor(t * 22);
    for (let i = 0; i < 7; i++) {
      const ang = (i / 7) * TAU + t * 2.4 + rand(S, i, 2) * 0.4, rOut = lerp(74, 20, ease.inQuad(implU)), rIn = lerp(22, 4, ease.inQuad(implU));
      b.drawCrackleArc(S + 101 + i * 19 + slot * 7, Math.cos(ang) * rOut, Math.sin(ang) * rOut * 0.85, Math.cos(ang + 0.25) * rIn, Math.sin(ang + 0.25) * rIn * 0.85, (0.50 + 0.50 * implU) * cFade, BOUNDS, { thick: 0.56, forks: 0.22, glow: 0.26, glowBounds: GLOW_BOUNDS });
    }
    if (stallU > 0.1) b.drawAnamorphicCross(0, 0, 26 * stallU, 12 * stallU, stallU * 0.9, BOUNDS);
  }

  if (peakK > 0.04) {
    const expU = ease.outCubic(seg(t, DET_T, DET_T + 0.46)), shellR = lerp(18, 74, expU), thickR = lerp(18, 12, expU);
    const pad = Math.ceil(shellR + thickR + 8);
    b.drawField(11, Math.max(BOUNDS[0], -pad), Math.max(BOUNDS[2], -Math.ceil(pad * 0.90)), Math.min(BOUNDS[1], pad), Math.min(BOUNDS[3], Math.ceil(pad * 0.90)), t, S, 0.60, [shellR, thickR, expU, peakK]);
    const isEcho = echoEnv > detEnv, strikeSeed = isEcho ? S + 499 : S + 313;
    const reach = lerp(28, 96, ease.outExpo(seg(t, isEcho ? ECHO_T : DET_T, (isEcho ? ECHO_T : DET_T) + 0.14)));
    for (let i = 0; i < 8; i++) {
      const baseA = (i / 8) * TAU + (isEcho ? 0.38 : 0.14) + (rand(strikeSeed, i, 3) - 0.5) * 0.24;
      const ex = clamp(Math.cos(baseA) * reach, BOUNDS[0] + 4, BOUNDS[1] - 4), ey = clamp(Math.sin(baseA) * reach * 0.86, BOUNDS[2] + 4, BOUNDS[3] - 4);
      const tree = makeBoltTree(strikeSeed + i * 41, 0, 0, ex, ey, { jag: 0.22, forks: 0.46, maxDepth: 2, segLen: 3.6 });
      b.inkBoltTree(writheBoltTree(tree, t + i * 0.3, 2.4, 5.2, 24.0, false, false), clamp(peakK * 1.12, 0, 1), { thick: hero ? 1.24 : 0.92, heroFlash: hero, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.34 });
    }
    if (hero || peakK > 0.52) b.drawAnamorphicCross(0, 0, hero ? 62 : 34 * peakK, hero ? 42 : 22 * peakK, hero ? 1.0 : peakK * 0.78, BOUNDS);
    b.glow(0, 0, 56, b.ramp.glowMid, 0.58 * peakK);
  }

  if (t >= 1.42 && t < 2.32) {
    const u = seg(t, 1.42, 2.30), tick = Math.floor(t * 14);
    for (let i = 0; i < 8; i++) {
      const endU = 0.30 + 0.70 * rand(S, i, 59);
      if (u > endU) continue;
      const k = 1 - u / endU, a = (i / 8) * TAU + 0.38, r0 = lerp(34, 62, u) + (rand(S, i, tick) - 0.5) * 8, r1 = r0 + lerp(24, 10, u);
      const x0 = clamp(Math.cos(a) * r0, BOUNDS[0], BOUNDS[1]), y0 = clamp(Math.sin(a) * r0 * 0.85, BOUNDS[2], BOUNDS[3]);
      b.line(x0, y0, clamp(Math.cos(a + 0.16) * r1, BOUNDS[0], BOUNDS[1]), clamp(Math.sin(a + 0.16) * r1 * 0.85, BOUNDS[2], BOUNDS[3]), k > 0.6 ? H[2] : k > 0.3 ? H[4] : H[6], BOUNDS);
      if (k > 0.35) b.glow(x0, y0, 6, H[4], 0.24 * k);
    }
  }

  for (let i = 0; i < 68; i++) {
    const r = rng(S + 1009, i), age = t - ((i < 42 ? DET_T : ECHO_T) + r.range(0, 0.08)), life = r.range(0.36, 0.92);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, ang = r.range(0, TAU), spd = r.range(85, 225), dragT = (1 - Math.exp(-age * 3.1)) / 3.1;
    let py = Math.sin(ang) * spd * dragT * 0.88 + age * age * 115;
    if (py > 56) py = 56 - Math.abs(py - 56) * 0.45;
    b.drawVoltSpark(Math.cos(ang) * spd * dragT, py, Math.cos(ang) * spd * Math.exp(-age * 3.1), Math.sin(ang) * spd * Math.exp(-age * 3.1) * 0.88 + age * 230, k * endFade, r.chance(0.26) ? 2.1 : r.range(1.0, 1.55), 0.52 + 0.48 * Math.sin(t * 46 + i * 3.7), BOUNDS);
  }
  b.flushAll();
}

function renderRailSurge(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const S = ((fx?.seed ?? 79) | 0) * 23;
  const BOUNDS = [-26, 212, -70, 70], GLOW_BOUNDS = [-14, 190, -52, 52];
  const FIRE_T = 0.42, SURGE_T = 0.92, END_T = 2.10, BEAM_X1 = 204;
  const fl = ckVoltFlicker(t, S);
  const endFade = 1 - smooth(1.68, END_T, t);
  if (endFade <= 0.01) return;

  const startIn = smooth(0.0, 0.12, t), chargeU = seg(t, 0.0, FIRE_T);
  const beamIn = ease.outExpo(seg(t, FIRE_T, FIRE_T + 0.055));
  const f1 = t >= FIRE_T && t < 1.38 ? smooth(FIRE_T, FIRE_T + 0.025, t) * (1 - smooth(0.84, 1.38, t)) : 0;
  const surge = Math.exp(-Math.pow((t - (SURGE_T + 0.03)) / 0.12, 2));
  const firePop = Math.exp(-Math.pow((t - (FIRE_T + 0.025)) / 0.08, 2));
  const beamK = clamp((f1 * 0.88 + surge * 0.65 + firePop * 0.35) * (1 - smooth(1.22, 1.62, t)), 0, 1.18) * fl;
  const hero = (t >= FIRE_T && t < FIRE_T + 0.05) || (t >= SURGE_T && t < SURGE_T + 0.045);

  if (t < FIRE_T + 0.18) {
    const gFade = startIn * (1 - smooth(FIRE_T, FIRE_T + 0.18, t));
    const gates = [{ x: 6, ry: 28, t0: 0 }, { x: 56, ry: 24, t0: 0.10 }, { x: 110, ry: 20, t0: 0.20 }], slot = Math.floor(t * 24);
    for (let gi = 0; gi < 3; gi++) {
      const g = gates[gi], gu = seg(t, g.t0, FIRE_T);
      if (gu <= 0.01) continue;
      const curRy = lerp(g.ry * 1.15, g.ry * 0.65, ease.inQuad(gu));
      for (const side of [-1, 1]) {
        b.drawCrackleArc(S + 71 + gi * 37 + (side > 0 ? 11 : 23) + slot * 7, g.x + side * 6, -curRy, g.x + side * 6, curRy, (0.45 + 0.55 * gu) * gFade, BOUNDS, { thick: 0.56, forks: 0.18, jag: 0.16, bow: side * 8, glow: 0.26, glowBounds: GLOW_BOUNDS });
      }
      if (gi === 0) {
        const mr = lerp(5, 16, ease.inCubic(gu));
        b.drawField(8, g.x - mr - 4, -mr - 4, g.x + mr + 4, mr + 4, t, S, 0.60, [g.x, 0, mr, gFade], [1.0, 0.16, -110, 19], [0, 1.1, 0, 0.72]);
      }
    }
    if (chargeU > 0.55) {
      b.drawCrackleArc(S + 211 + slot * 9, 6, 0, lerp(16, BEAM_X1, ease.inQuad(seg(t, FIRE_T * 0.55, FIRE_T))), 0, 0.78 * gFade, BOUNDS, { thick: 0.58, forks: 0.22, jag: 0.12, glow: 0.28, glowBounds: GLOW_BOUNDS });
    }
  }

  if (beamK > 0.04) {
    const curX1 = lerp(18, BEAM_X1, beamIn);
    const beamR = lerp(8.5, 17.5, clamp(beamK * 0.85, 0, 1)) * (hero ? 1.25 : 1.0);
    const ySpan = Math.ceil(beamR * 1.55 + 6);
    b.drawField(12, -8, -ySpan, Math.ceil(curX1 + 6), ySpan, t, S, 0.62, [curX1, beamR, beamK, 0]);
    const mainTree = makeBoltTree(S + 401 + (surge > 0.4 ? 37 : 0), 2, 0, curX1, 0, { jag: 0.075, forks: 0.44, maxDepth: 2, segLen: 4.0 });
    b.inkBoltTree(writheBoltTree(mainTree, t, 2.2, 6.2, 28.0, true, false), clamp(beamK * 1.14, 0, 1), { thick: hero ? 1.42 : 1.08, heroFlash: hero, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.46 });
    const coilTick = Math.floor(t * 24);
    for (let c = 0; c < 2; c++) {
      const sign = c === 0 ? 1 : -1;
      for (let segI = 0; segI < 4; segI++) {
        b.drawCrackleArc(S + 563 + c * 97 + segI * 19 + coilTick * 7, lerp(12, curX1 - 24, segI / 4), Math.sin(segI * 2.4 - t * 24 + c * Math.PI) * beamR * 1.05 * sign, lerp(12, curX1 - 24, (segI + 1) / 4), Math.sin((segI + 1) * 2.4 - t * 24 + c * Math.PI) * beamR * 1.05 * sign, beamK * 0.85, BOUNDS, { thick: 0.56, forks: 0.18, jag: 0.22, glow: 0.24, glowBounds: GLOW_BOUNDS });
      }
    }
    const barbX = [18, 76, 138], barbTick = Math.floor(t * 26);
    for (let bi = 0; bi < 3; bi++) {
      const bx = barbX[bi];
      if (bx > curX1 - 12) continue;
      for (const side of [-1, 1]) {
        const len = lerp(22, 36, bi / 2) * (0.7 + 0.3 * rand(S, bi * 5 + side, barbTick));
        b.drawCrackleArc(S + 733 + bi * 41 + (side > 0 ? 13 : 29) + barbTick * 11, bx, side * 4, bx - len * 0.62, side * (len * 0.86 + 6), beamK * 0.82, BOUNDS, { thick: 0.58, forks: 0.20, glow: 0.24, glowBounds: GLOW_BOUNDS });
      }
    }
    if (hero || firePop > 0.25 || surge > 0.25) {
      const mf = Math.max(firePop, surge, hero ? 1 : 0);
      b.drawAnamorphicCross(8, 0, 28 * mf, 44 * mf, mf, BOUNDS);
    }
    b.glow(12, 0, 42, b.ramp.glowMid, 0.52 * beamK);
  }

  if (t >= 1.36 && t < 2.08) {
    const u = seg(t, 1.36, 2.06);
    for (let i = 0; i < 24; i++) {
      const endU = 0.24 + 0.76 * rand(S, i, 41);
      if (u > endU) continue;
      const k = 1 - u / endU, x0 = lerp(6, BEAM_X1 - 8, i / 24) + u * 18, x1 = x0 + lerp(10, 5, u);
      const y0 = (rand(S, i, 47) - 0.5) * 14 - u * 10, y1 = y0 + (rand(S, i, 53) - 0.5) * 8;
      b.line(x0, y0, x1, y1, k > 0.62 ? H[2] : k > 0.32 ? H[4] : H[6], BOUNDS);
      if (i % 4 === 0 && k > 0.3) b.glow(x0, y0, 5.5, H[4], 0.24 * k);
    }
  }

  for (let i = 0; i < 56; i++) {
    const r = rng(S + 1091, i), age = t - ((i < 32 ? FIRE_T : SURGE_T) + r.range(0, 0.14)), life = r.range(0.28, 0.74);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, sx = r.range(4, 155), sy = r.range(-10, 10), ang = r.range(-0.62, 0.62), spd = r.range(110, 260), dragT = (1 - Math.exp(-age * 2.8)) / 2.8;
    b.drawVoltSpark(sx + Math.cos(ang) * spd * dragT, sy + Math.sin(ang) * spd * dragT + age * age * 45, Math.cos(ang) * spd * Math.exp(-age * 2.8), Math.sin(ang) * spd * Math.exp(-age * 2.8) + age * 90, k * endFade, r.chance(0.24) ? 2.0 : r.range(1.0, 1.55), 0.55 + 0.45 * Math.sin(t * 48 + i * 3.1), BOUNDS);
  }
  b.flushAll();
}

function renderVoltOrb(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const D = 1.6, phase = wrap(t, D) / D, pa = phase * TAU, S = ((fx?.seed ?? 29) | 0) * 31, RAD = 17;
  const BOUNDS = [-104, 62, -56, 56], GLOW_BOUNDS = [-84, 44, -40, 40];
  const fl = ckVoltLoopFlicker(phase, S);
  const ox = Math.cos(pa * 3 + S) * 1.1, oy = Math.sin(pa * 4 + S * 0.7) * 1.4;

  b.drawVoltBloom(ox - 4, oy, RAD * 1.75, RAD * 2.55, 0.88 * fl);
  b.drawField(21, -96, -34, Math.ceil(RAD * 1.75), 34, t, S, 0.70, [ox, oy, RAD, phase], [fl, 0, 0, 0]);

  for (let i = 0; i < 4; i++) {
    const a0 = (i / 4) * TAU + pa * (i % 2 === 0 ? 2 : -2) + rand(S, i, 3) * 1.2;
    const span = 1.25 + 0.45 * Math.sin(pa * 3 + i * 1.7), rSurf = RAD * (0.96 + 0.22 * Math.sin(pa * 4 + i * 2.1));
    const tree = makeBoltTree(S + 211 + i * 43, ox + Math.cos(a0) * rSurf, oy + Math.sin(a0) * rSurf, ox + Math.cos(a0 + span) * rSurf * 1.08, oy + Math.sin(a0 + span) * rSurf * 1.08, { jag: 0.26, forks: 0.34, maxDepth: 1, bow: (i % 2 === 0 ? 1 : -1) * RAD * 0.42, segLen: 3.2 });
    b.inkBoltTree(writheBoltTree(tree, phase, 2.2, 5.0, 3, true, true), 0.55 + 0.45 * Math.sin(pa * 4 + i * 1.9), { thick: 0.68, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.38 });
  }
  for (let i = 0; i < 2; i++) {
    const side = i === 0 ? -1 : 1, tailLen = 58 + 14 * Math.sin(pa * 2 + i * 2.2);
    const tree = makeBoltTree(S + 419 + i * 67, ox - RAD * 0.35, oy + side * RAD * 0.52, ox - tailLen, oy + side * (12 + 8 * Math.sin(pa * 3 + i * 1.5)), { jag: 0.22, forks: 0.40, maxDepth: 1, bow: side * 8, segLen: 3.6 });
    b.inkBoltTree(writheBoltTree(tree, phase, 3.2, 7.0, 4, false, true), 0.72 + 0.24 * Math.sin(pa * 5 + i * 2.4), { thick: 0.74, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.34 });
  }
  loopedParticles(t, D, 34, S + 631, (r) => ({ x0: r.range(-6, RAD * 0.8), y0: r.range(-RAD * 0.95, RAD * 0.95), vx: -r.range(72, 148), vy: r.range(-26, 26), ampY: r.range(2.5, 7.5), freq: r.range(4.0, 9.0), ph: r.range(0, TAU), size: r.chance(0.24) ? 2.1 : r.range(1.0, 1.55), life: r.range(0.42, 0.88) }), (q, age) => {
    const u = age / q.life, env = smooth(0, 0.10, u) * (1 - smooth(0.62, 1, u));
    if (env <= 0.02) return;
    b.drawVoltSpark(ox + q.x0 + q.vx * age, oy + q.y0 + q.vy * age + Math.sin(age * q.freq + q.ph) * q.ampY, q.vx, q.vy, clamp((1 - u * 0.45) * env, 0, 1), q.size, 0.6 + 0.4 * Math.sin(age * 28 + q.ph), BOUNDS);
  });
  b.flushAll();
}

function renderChainSurge(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 37) | 0) * 29, LEN = 170;
  const BOUNDS = [-26, 200, -56, 56], GLOW_BOUNDS = [-14, 184, -40, 40];
  const FIRE_T = 0.22, PEAK_T = 0.34, FADE_START = 1.48, FADE_END = 2.06;
  const fl = ckVoltFlicker(t, S);
  const endFade = 1 - smooth(FADE_END - 0.14, 2.15, t);
  if (endFade <= 0.01) return;

  const chargeU = seg(t, 0.0, FIRE_T), extendU = t < FIRE_T ? 0 : ease.outExpo(seg(t, FIRE_T, PEAK_T));
  const dieU = smooth(FADE_START, FADE_END, t), beamPower = t < FIRE_T ? 0 : clamp((1 - dieU) * (0.86 + 0.18 * fl), 0, 1.1);
  const impactFlash = Math.exp(-Math.pow((t - (PEAK_T + 0.02)) / 0.085, 2));

  const muzzleEnergy = clamp(chargeU * 0.95 * (t < FIRE_T ? 1 : 0.3) + beamPower * 0.95, 0, 1.1) * endFade;
  if (muzzleEnergy > 0.04) {
    const mr = lerp(5, 16, clamp(chargeU + beamPower * 0.45, 0, 1));
    b.drawField(8, -Math.min(24, Math.ceil(mr * 1.4)), -Math.ceil(mr * 1.5), Math.ceil(mr * 1.8), Math.ceil(mr * 1.5), t, S, 0.62, [0, 0, mr, muzzleEnergy], [0.92, 0.14, -95, 11], [0.45, 1.06, 0, 0.55]);
    b.glow(2, 0, 26, b.ramp.glowMid, 0.52 * muzzleEnergy);
  }

  if (t < FIRE_T + 0.05) {
    const fade = smooth(0, 0.08, t) * (1 - smooth(FIRE_T, FIRE_T + 0.05, t)), slot = Math.floor(t * 24);
    for (let i = 0; i < 5; i++) {
      const ang = (i / 5) * TAU + t * 5.2 + i * 0.4, r0 = lerp(24, 5, ease.inQuad(chargeU));
      b.drawCrackleArc(S + 113 + i * 19 + slot * 7, Math.cos(ang) * r0, Math.sin(ang) * r0, 0, 0, 0.78 * fade, BOUNDS, { thick: 0.55, forks: 0.12, glow: 0.26, glowBounds: GLOW_BOUNDS });
    }
  }

  if (beamPower > 0.04) {
    const heroFrame = t >= FIRE_T + 0.05 && t < PEAK_T + 0.05, beatStep = Math.floor((t - FIRE_T) * 14), tipX = LEN * extendU;
    if (tipX > 16) {
      b.drawField(22, 0, -24, Math.min(194, Math.ceil(tipX + 14)), 24, t, S, 0.54, [tipX, LEN, (8 + 6 * beamPower) * (heroFrame ? 1.25 : 1.0), beamPower], [dieU, 0, 0, 0]);
    }
    const mainTree = makeBoltTree(S + 311 + (beatStep % 3) * 41, 0, 0, LEN, 0, { jag: 0.15, forks: 0.54, maxDepth: 2, segLen: 3.8 });
    b.inkBoltTree(writheBoltTree(mainTree, t, 5.5, 7.5, 24.0, true, false), clamp(beamPower * 1.15, 0, 1), { thick: heroFrame ? 1.48 : 1.15, upTo: clamp(extendU, 0.05, 1.0), heroFlash: heroFrame, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.54 });
    if (extendU > 0.35 && beamPower > 0.18) {
      const braidTree = makeBoltTree(S + 523 + beatStep * 17, 6, 0, LEN - 4, 0, { jag: 0.18, forks: 0.36, maxDepth: 1, bow: (beatStep % 2 === 0 ? 1 : -1) * (14 + 6 * Math.sin(t * 17)), segLen: 4.2 });
      b.inkBoltTree(writheBoltTree(braidTree, t, 4.2, 6.0, -20.0, true, false), beamPower * 0.84, { thick: 0.78, upTo: clamp(extendU, 0.05, 1.0), bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.36 });
    }
    if (extendU > 0.82) {
      const hitK = clamp(beamPower + impactFlash * 0.65, 0, 1.2), hr = lerp(10, 22, clamp(beamPower * 0.7 + impactFlash * 0.5, 0, 1));
      b.drawField(8, Math.floor(LEN - hr * 1.5), -Math.ceil(hr * 1.6), Math.min(198, Math.ceil(LEN + hr * 1.4)), Math.ceil(hr * 1.6), t, S, 0.66, [LEN, 0, hr, hitK], [1.0, 0.13, -75, 89], [0.52, 1.06, 1, 0.65]);
      const hitSlot = Math.floor(t * 26);
      for (let i = 0; i < 4; i++) {
        const ang = (i / 4) * TAU + hitSlot * 0.9 + rand(S, i, hitSlot) * 0.5, r = 18 + rand(S, i + 5, hitSlot) * 18;
        b.drawCrackleArc(S + 709 + i * 23 + hitSlot * 11, LEN, 0, clamp(LEN + Math.cos(ang) * r, 110, 196), clamp(Math.sin(ang) * r, -48, 48), hitK * 0.85, BOUNDS, { thick: 0.64, forks: 0.24, glow: 0.34, glowBounds: GLOW_BOUNDS });
      }
      if (impactFlash > 0.12) b.drawAnamorphicCross(LEN, 0, 26 * impactFlash + 8, 22 * impactFlash + 6, impactFlash, BOUNDS);
      b.drawVoltBloom(Math.min(176, LEN), 0, 22, 34, 0.85 * hitK);
    }
  }

  if (t >= FIRE_T) {
    for (let i = 0; i < 42; i++) {
      const r = rng(S + 857, i), fromTarget = i < 24, age = t - ((fromTarget ? PEAK_T - 0.03 : FIRE_T) + r.range(0, 1.22)), life = r.range(0.24, 0.64);
      if (age < 0 || age > life) continue;
      const k = 1 - age / life;
      let px, py, vx, vy;
      if (fromTarget) {
        const ang = Math.PI + r.range(-1.35, 1.35), spd = r.range(72, 175), dt = (1 - Math.exp(-age * 3.8)) / 3.8;
        px = LEN + Math.cos(ang) * spd * dt; py = Math.sin(ang) * spd * dt + age * age * 45;
        vx = Math.cos(ang) * spd * Math.exp(-age * 3.8); vy = Math.sin(ang) * spd * Math.exp(-age * 3.8) + age * 90;
      } else {
        const side = r.sign();
        vx = r.range(35, 95); vy = side * r.range(28, 82);
        px = r.range(8, LEN * 0.92) + vx * age; py = side * r.range(2, 8) + vy * age;
      }
      b.drawVoltSpark(px, py, vx, vy, k * endFade, r.chance(0.24) ? 2.1 : r.range(1.0, 1.55), 0.58 + 0.42 * Math.sin(t * 42 + i * 3.3), BOUNDS);
    }
  }
  b.flushAll();
}

function renderThunderRing(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 43) | 0) * 37, RMAX = 84;
  const BOUNDS = [-104, 104, -66, 42], GLOW_BOUNDS = [-84, 84, -46, 28];
  const BLAST_T = 0.22, END_T = 1.66;
  const fl = ckVoltFlicker(t, S);
  const endFade = 1 - smooth(END_T - 0.14, 1.76, t);
  if (endFade <= 0.01) return;

  const compU = seg(t, 0.0, BLAST_T), expU = t < BLAST_T ? 0 : seg(t, BLAST_T, END_T);
  const waveR = lerp(8, RMAX, ease.outCubic(expU)), blastFlash = Math.exp(-Math.pow((t - (BLAST_T + 0.03)) / 0.08, 2));
  const waveFade = t < BLAST_T ? 0 : 1 - smooth(0.42, 1.0, expU);

  const poolRx = t < BLAST_T ? lerp(42, 16, compU) : lerp(28, RMAX * 1.04, ease.outQuad(expU));
  b.drawGroundArcPool(0, 2, poolRx, poolRx * 0.38, (t < BLAST_T ? 0.35 * compU : 0.58 * waveFade + 0.42 * blastFlash) * fl * endFade);

  if (t >= BLAST_T) {
    b.drawLichtenbergCracks(makeLichtenbergCracks(S + 19, 12, RMAX * 0.42, RMAX * 0.96), (t - BLAST_T) * 1.4, clamp((0.92 * (1 - expU * 0.72) + blastFlash * 0.4) * endFade, 0, 1.1), t * 3.0, BOUNDS);
  }

  if (t < BLAST_T + 0.05) {
    const fade = smooth(0, 0.07, t) * (1 - smooth(BLAST_T, BLAST_T + 0.05, t)), slot = Math.floor(t * 24);
    for (let i = 0; i < 6; i++) {
      const ang = (i / 6) * TAU + t * 4.5, rOut = lerp(52, 8, ease.inQuad(compU));
      b.drawCrackleArc(S + 101 + i * 19 + slot * 7, Math.cos(ang) * rOut, Math.sin(ang) * rOut * 0.38, 0, -2, 0.82 * fade, BOUNDS, { thick: 0.62, forks: 0.16, glow: 0.30, glowBounds: GLOW_BOUNDS });
    }
    const cr = lerp(3, 12, ease.inCubic(compU));
    b.drawField(0, -cr - 4, -cr - 5, cr + 4, cr + 3, t, S, 0.60, [cr, fade, 1.5, 1.2], [0.16, 80, 23, 1.15]);
  }

  if (t >= BLAST_T && waveFade > 0.03) {
    const bandW = lerp(16, 8.5, expU), wallH = lerp(24, 10, expU);
    const padX = Math.min(100, Math.ceil(waveR + bandW + 8));
    b.drawField(23, -padX, Math.max(-62, -Math.ceil(waveR * 0.38 + wallH + 8)), padX, Math.min(38, Math.ceil(waveR * 0.38 + bandW * 0.6 + 6)), t, S, 0.64, [waveR, bandW, wallH, expU], [waveFade, fl, 0, 0]);
    const arcStep = Math.floor((t - BLAST_T) * 20);
    for (let i = 0; i < 12; i++) {
      if (expU > 0.52 && rand(S, i, arcStep) < (expU - 0.52) * 1.65) continue;
      const a0 = (i / 12) * TAU + expU * 0.9, a1 = ((i + 1) / 12) * TAU + expU * 0.9;
      const x0 = Math.cos(a0) * waveR, y0 = Math.sin(a0) * waveR * 0.38 - rand(S, i, arcStep + 3) * wallH * 0.65;
      const x1 = Math.cos(a1) * waveR, y1 = Math.sin(a1) * waveR * 0.38 - rand(S, (i + 1) % 12, arcStep + 3) * wallH * 0.65;
      b.drawCrackleArc(S + 307 + i * 29 + arcStep * 13, x0, y0, x1, y1, clamp(waveFade * 1.15, 0, 1), BOUNDS, { thick: lerp(1.05, 0.65, expU), forks: 0.34, jag: 0.26, glow: 0.38, glowBounds: GLOW_BOUNDS });
      if (i % 2 === 0 && expU < 0.78) {
        const crestH = lerp(28, 12, expU) * (0.7 + 0.5 * rand(S, i, arcStep + 19));
        b.drawCrackleArc(S + 601 + i * 31 + arcStep * 17, x0, y0 + 2, x0 + (rand(S, i + 7, arcStep) - 0.5) * 14, y0 - crestH, waveFade * 0.92, BOUNDS, { thick: 0.62, forks: 0.26, jag: 0.28, glow: 0.28, glowBounds: GLOW_BOUNDS });
      }
    }
    if (blastFlash > 0.10) b.drawAnamorphicCross(0, -4, 48 * blastFlash, 16 * blastFlash, blastFlash, BOUNDS);
  }

  if (t >= BLAST_T) {
    for (let i = 0; i < 42; i++) {
      const r = rng(S + 809, i), age = t - (BLAST_T + r.range(0, 0.22)), life = r.range(0.36, 0.96);
      if (age < 0 || age > life) continue;
      const k = 1 - age / life, ang = r.range(0, TAU), spd = r.range(78, 168), dragT = (1 - Math.exp(-age * 2.8)) / 2.8;
      b.drawVoltSpark(Math.cos(ang) * (8 + spd * dragT), Math.sin(ang) * (8 + spd * dragT) * 0.40 - r.range(18, 56) * age + age * age * 92, Math.cos(ang) * spd * Math.exp(-age * 2.8), Math.sin(ang) * spd * 0.40 * Math.exp(-age * 2.8) - 24 + age * 184, k * endFade, r.chance(0.24) ? 2.1 : r.range(1.0, 1.55), 0.58 + 0.42 * Math.sin(t * 40 + i * 2.9), BOUNDS);
    }
  }
  b.flushAll();
}

function renderOverchargeBuff(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const S = ((fx?.seed ?? 211) | 0) * 41;
  const B = [-68, 67, -124, 24], GB = [-56, 55, -112, 16];
  const fl = ckVoltFlicker(t, S);

  const groundEnv = smooth(0.00, 0.14, t) * (1 - smooth(0.95, 1.40, t));
  const surgeEnv = ease.outQuad(seg(t, 0.36, 0.56)) * (1 - ease.inQuad(seg(t, 0.78, 1.32)));
  const peakFlash = Math.sin(clamp(seg(t, 0.44, 0.66), 0, 1) * Math.PI);

  if (groundEnv > 0.01) {
    const rx = lerp(18, 40, ease.outQuad(seg(t, 0.00, 0.52)));
    b.drawGroundArcPool(0, 4, rx, rx * 0.30, (0.28 + 0.18 * peakFlash) * groundEnv * fl);
    b.drawLichtenbergCracks(makeLichtenbergCracks(S + 13, 8, 16, 38), t * 1.15, groundEnv * (0.62 + 0.32 * peakFlash), t * 1.4, B);
  }
  if (surgeEnv > 0.04) {
    const topY = lerp(-24, -88, ease.outQuad(seg(t, 0.38, 1.15)));
    b.drawField(26, -46, topY, 46, 8, t, S, 0.50, [topY, 8, surgeEnv, fl]);
  }
  const helixEnv = smooth(0.02, 0.16, t) * (1 - smooth(0.86, 1.30, t));
  if (helixEnv > 0.02) {
    const headProgress = ease.outQuad(seg(t, 0.00, 0.98));
    for (let s = 0; s < 2; s++) {
      for (let i = 0; i < 34; i++) {
        const u = i / 33, distFromHead = headProgress * 1.18 - u;
        if (distFromHead < 0 || distFromHead > 0.52) continue;
        const tailFade = (1 - distFromHead / 0.52) * helixEnv;
        const ang = u * TAU * 1.65 + t * 5.2 + s * Math.PI, rad = lerp(26, 17, u) + Math.sin(u * 9 - t * 12) * 2.2;
        const x = Math.cos(ang) * rad, y = lerp(6, -86, u) + Math.sin(ang) * 4.2;
        if (Math.sin(ang) > 0.15 && Math.abs(x) < 13 && y > -48 && y < -8) continue;
        const colIdx = tailFade > 0.74 ? 0 : tailFade > 0.48 ? 2 : tailFade > 0.26 ? 4 : 6;
        b.px(x, y, H[colIdx], B);
        if (tailFade > 0.62) b.px(x, y - 1, H[Math.min(7, colIdx + 2)], B);
        if (i % 6 === 0 && tailFade > 0.45) b.glow(x, y, 7.5, H[2], 0.34 * tailFade * fl);
      }
    }
  }
  if (surgeEnv > 0.06) {
    const arcPower = Math.sin(clamp(seg(t, 0.40, 0.96), 0, 1) * Math.PI) * (0.82 + 0.25 * peakFlash);
    const reach = ease.outQuad(seg(t, 0.40, 0.56));
    for (let side = -1; side <= 1; side += 2) {
      const tree = makeBoltTree(S + (side < 0 ? 301 : 409), side * 22, 4, side * lerp(26, 20, reach), lerp(-12, -88, reach), { jag: 0.24, forks: 0.36, maxDepth: 2, bow: side * 9, segLen: 4.2, w: 0.96 });
      b.inkBoltTree(writheBoltTree(tree, t, 2.8, 7.2, 16.0, false, false), arcPower, { thick: 0.76, bounds: B, glowBounds: GB, glow: 0.40, heroFlash: peakFlash > 0.55 });
    }
  }
  if (peakFlash > 0.04) {
    b.drawVoltBloom(-24, -34, 14, 26, 0.26 * peakFlash * fl);
    b.drawVoltBloom(24, -34, 14, 26, 0.26 * peakFlash * fl);
  }
  const R = rng(S + 811, 29);
  for (let i = 0; i < 30; i++) {
    const t0 = R.range(0.06, 0.74), life = R.range(0.45, 0.72), age = t - t0;
    const side = i % 2 === 0 ? 1 : -1, x0 = side * R.range(12, 34), y0 = R.range(-12, 8);
    const vxBase = side * R.range(-8, 14), vy = -R.range(46, 98);
    if (age <= 0 || age >= life) continue;
    const vx = vxBase + Math.sin(age * 16 + i) * 14;
    b.drawVoltSpark(x0 + vx * age, y0 + vy * age, vx, vy, Math.sin((age / life) * Math.PI) * 0.92, i % 5 === 0 ? 2.1 : 1.3, 0.58 + 0.42 * Math.sin(t * 28 + i * 2.1), B);
  }
  b.flushAll();
}

function renderBuffOvercharge(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const D = 1.6, S = ((fx?.seed ?? 223) | 0) * 37, phase = wrap(t, D) / D, fl = ckVoltLoopFlicker(phase, S);
  const B = [-44, 43, -82, 16], GB = [-36, 35, -72, 12];
  b.drawGroundArcPool(0, 2, 22, 7.2, 0.30 * (0.78 + 0.22 * Math.sin(phase * TAU * 2)) * fl);
  for (let arc = 0; arc < 2; arc++) {
    const baseA = phase * TAU + arc * Math.PI;
    for (let i = 0; i < 12; i++) {
      const u = i / 11, a = baseA + u * 1.12, env = Math.sin(u * Math.PI);
      const x = Math.cos(a) * (19.5 + Math.sin(u * 12 + phase * TAU * 4 + arc * 2) * 0.9), y = 2 + Math.sin(a) * 6.0;
      if (env > 0.16) {
        b.px(x, y, env > 0.70 ? H[0] : env > 0.42 ? H[2] : H[5], B);
        if (i === 5) b.glow(x, y, 6.2, H[2], 0.24 * fl);
      }
    }
  }
  for (let k = 0; k < 2; k++) {
    const localP = wrap(phase - k * 0.5, 1), activeWin = localP < 0.36 ? Math.sin((localP / 0.36) * Math.PI) : 0;
    if (activeWin > 0.08) {
      const side = k === 0 ? -1 : 1;
      const tree = makeBoltTree(S + 101 + k * 79, side * 19, -6, side * 16, -44, { jag: 0.26, forks: 0.22, maxDepth: 1, bow: side * 5.5, segLen: 4.5, w: 0.96 });
      b.inkBoltTree(writheBoltTree(tree, phase, 2.0, 5.0, 3.0, true, true), activeWin * 0.78, { thick: 0.46, bounds: B, glowBounds: GB, glow: 0.26 });
    }
  }
  loopedParticles(t, D, 14, S + 503, (r, i) => ({ a0: r.range(0, TAU), rad: r.range(11, 22), y0: r.range(-2, 4), vy: r.range(26, 46), life: r.range(0.65, 1.20), swirl: r.range(-1.6, 1.6), big: i % 5 === 0, phaseShift: r.range(0, TAU) }), (q, age) => {
    const env = Math.sin((age / q.life) * Math.PI);
    if (env <= 0.06) return;
    const a = q.a0 + age * q.swirl;
    b.drawVoltSpark(Math.cos(a) * q.rad, q.y0 - age * q.vy, Math.cos(a) * 6, -q.vy, env * 0.86, q.big ? 2.0 : 1.15, 0.58 + 0.42 * Math.sin(phase * TAU * 4 + q.phaseShift), B);
  });
  b.flushAll();
}

const SHOCK_SPASMS = [
  { p0: 0.00, dur: 0.26, x0: -22, y0: -38, x1: 20, y1: -24, bow: -7, seed: 11 },
  { p0: 0.24, dur: 0.24, x0: 22, y0: -48, x1: -18, y1: -14, bow: 8, seed: 29 },
  { p0: 0.52, dur: 0.26, x0: -24, y0: -18, x1: 24, y1: -44, bow: -6, seed: 47 },
  { p0: 0.76, dur: 0.24, x0: 18, y0: -12, x1: -22, y1: -46, bow: 7, seed: 73 },
];

function renderDebuffShock(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const D = 1.5, S = ((fx?.seed ?? 239) | 0) * 43, phase = wrap(t, D) / D, fl = ckVoltLoopFlicker(phase, S);
  const B = [-44, 43, -82, 16], GB = [-36, 35, -72, 12];
  b.drawGroundArcPool(0, 2, 23, 7.0, 0.26 * (0.72 + 0.28 * Math.sin(phase * TAU * 4)) * fl);
  for (let i = 0; i < 4; i++) {
    const sp = SHOCK_SPASMS[i], localP = wrap(phase - sp.p0, 1);
    if (localP >= sp.dur) continue;
    const u = localP / sp.dur, env = Math.sin(u * Math.PI) * (0.76 + 0.24 * Math.sin(u * TAU * 3));
    if (env <= 0.06) continue;
    const tree = makeBoltTree(S + sp.seed * 17, sp.x0, sp.y0, sp.x1, sp.y1, { jag: 0.34, forks: 0.32, maxDepth: 1, bow: sp.bow, segLen: 4.0, w: 0.96 });
    b.inkBoltTree(writheBoltTree(tree, phase, 2.6, 7.0, 4.0, true, true), env * 0.88, { thick: 0.50, bounds: B, glowBounds: GB, glow: 0.28, heroFlash: u < 0.28 });
  }
  loopedParticles(t, D, 16, S + 619, (r, i) => ({ x0: r.range(-18, 18), y0: r.range(-48, -6), ang: r.range(0, TAU), sp: r.range(18, 38), life: r.range(0.32, 0.62), big: i % 6 === 0, phaseShift: r.range(0, TAU) }), (q, age) => {
    const env = Math.sin((age / q.life) * Math.PI);
    if (env <= 0.08) return;
    const vx = Math.cos(q.ang) * q.sp, vy = Math.sin(q.ang) * q.sp - 8;
    b.drawVoltSpark(q.x0 + vx * age + Math.sin(age * 28 + q.phaseShift) * 2.2, q.y0 + vy * age + Math.cos(age * 24 + q.phaseShift) * 1.8, vx, vy, env * 0.88, q.big ? 2.0 : 1.15, 0.55 + 0.45 * Math.sin(phase * TAU * 5 + q.phaseShift), B);
  });
  b.flushAll();
}

function renderChainLightningCast(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 257) | 0) * 47, fl = ckVoltFlicker(t, S);
  const B = [-46, 45, -46, 45], GB = [-38, 37, -38, 37];
  const form = ease.outQuad(seg(t, 0.00, 0.26)), hold = 1 - ease.inQuad(seg(t, 0.28, 0.56));
  const launchPulse = Math.sin(clamp(seg(t, 0.24, 0.42), 0, 1) * Math.PI);
  const coreEnv = clamp(form * hold + launchPulse * 0.35, 0, 1.15);

  if (coreEnv > 0.04) {
    const r = lerp(4.5, 13.5, form) * (1 + 0.24 * launchPulse) * (0.45 + 0.55 * hold), pad = Math.ceil(r + 8);
    b.drawField(27, Math.max(B[0], -pad), Math.max(B[2], -pad), Math.min(B[1], pad), Math.min(B[3], pad), t, S, 0.62, [r, coreEnv, fl, 0]);
    b.drawVoltBloom(0, 0, r * 1.15, r * 2.0, 0.34 * coreEnv * fl);
  }
  const gatherEnv = smooth(0.00, 0.08, t) * (1 - smooth(0.24, 0.36, t));
  if (gatherEnv > 0.04) {
    const pull = ease.inQuad(seg(t, 0.00, 0.30));
    for (let i = 0; i < 4; i++) {
      const ang = (i / 4) * TAU + 0.42 + t * 2.6, rOut = lerp(34, 15, pull);
      const tree = makeBoltTree(S + 113 + i * 53, Math.cos(ang) * rOut, Math.sin(ang) * rOut, 0, 0, { jag: 0.28, forks: 0.22, maxDepth: 1, bow: (i % 2 === 0 ? 1 : -1) * 6, segLen: 3.8, w: 0.96 });
      b.inkBoltTree(writheBoltTree(tree, t, 2.0, 6.0, 18.0, true, false), gatherEnv * 0.85, { thick: 0.52, bounds: B, glowBounds: GB, glow: 0.30 });
    }
  }
  if (launchPulse > 0.04) {
    b.drawAnamorphicCross(-2, 0, 26 * launchPulse, 13 * launchPulse, launchPulse * 0.92, B);
    const spurs = [[-2, 0, -40, -2, 0.82, 0], [0, 0, -24, -22, 0.54, -5], [0, 0, -22, 20, 0.54, 5]];
    for (let i = 0; i < 3; i++) {
      const [sx0, sy0, sx1, sy1, th, bow] = spurs[i];
      const tree = makeBoltTree(S + 401 + i * 67, sx0, sy0, sx1, sy1, { jag: 0.30, forks: 0.30, maxDepth: 1, bow, segLen: 3.6, w: 0.96 });
      b.inkBoltTree(writheBoltTree(tree, t, 2.2, 7.0, 20.0, false, false), launchPulse * 0.96, { thick: th, bounds: B, glowBounds: GB, glow: 0.38, heroFlash: i === 0 && launchPulse > 0.62 });
    }
  }
  const R = rng(S + 907, 17);
  for (let i = 0; i < 20; i++) {
    const isRecoil = i >= 10, t0 = isRecoil ? R.range(0.25, 0.32) : R.range(0.00, 0.16), life = isRecoil ? R.range(0.16, 0.26) : R.range(0.20, 0.30);
    const ang0 = isRecoil ? R.range(-1.1, 1.1) + Math.PI : R.range(0, TAU);
    const val0 = isRecoil ? R.range(52, 118) : R.range(24, 38);
    const age = t - t0;
    if (age <= 0 || age >= life) continue;
    const u = age / life, env = Math.sin(u * Math.PI);
    let px, py, vx, vy;
    if (!isRecoil) {
      const ang = ang0 + age * 5.0, rad = lerp(val0, 4, ease.inQuad(u));
      px = Math.cos(ang) * rad; py = Math.sin(ang) * rad; vx = -Math.cos(ang) * 65; vy = -Math.sin(ang) * 65;
    } else {
      vx = Math.cos(ang0) * val0; vy = Math.sin(ang0) * val0; px = vx * age; py = vy * age;
    }
    b.drawVoltSpark(px, py, vx, vy, env * 0.92, i % 4 === 0 ? 2.0 : 1.2, 0.60 + 0.40 * Math.sin(t * 32 + i * 2.3), B);
  }
  b.flushAll();
}

function renderBenchVoltJudgment(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const S = ((fx?.seed ?? 31) | 0) * 19, flick = ckVoltFlicker(t, S);
  const T_STRIKE1 = 0.24, T_STRIKE2 = 0.48, T_STRIKE3 = 0.72;
  const BOUNDS = [-85, 85, -130, 38], GLOW_BOUNDS = [-74, 74, -120, 28];
  const strikeEnv = (t0, decay) => (t < t0 ? 0 : clamp((t - t0) / 0.018, 0, 1) * Math.exp(-(t - t0) / decay));
  const e1 = strikeEnv(T_STRIKE1, 0.19), e2 = strikeEnv(T_STRIKE2, 0.16) * 0.92, e3 = strikeEnv(T_STRIKE3, 0.25) * 0.80;
  const peakEnergy = clamp(e1 + e2 * 0.85 + e3 * 0.75, 0, 1.2);
  const afterIon = smooth(T_STRIKE1, T_STRIKE1 + 0.05, t) * (1 - smooth(1.22, 1.72, t));

  if (t < T_STRIKE1 + 0.08) {
    const bu = seg(t, 0.0, T_STRIKE1), fade = bu * (1 - smooth(T_STRIKE1, T_STRIKE1 + 0.08, t));
    b.drawGroundArcPool(0, 2, lerp(36, 22, bu), lerp(13, 8, bu), 0.42 * fade * flick);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * TAU + t * 2.1 + rand(S + i, 3) * 0.5, rOut = lerp(46, 16, ease.inQuad(bu)), rIn = lerp(16, 2, ease.inQuad(bu));
      const tree = makeBoltTree(S + 41 + i * 17, Math.cos(a) * rOut, Math.sin(a) * rOut * 0.36, Math.cos(a + 0.22) * rIn, Math.sin(a + 0.22) * rIn * 0.36, { jag: 0.26, forks: 0.18, maxDepth: 1, segLen: 4.5, w: 0.72 });
      b.inkBoltTree(writheBoltTree(tree, t, 2.2, 7.5, 22.0, true), 0.78 * fade * flick, { thick: 0.72, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.30 });
    }
    if (bu > 0.18) {
      const lProg = (bu - 0.18) / 0.82;
      const leader = makeBoltTree(S + 131, (rand(S, 1) - 0.5) * 14, -126, (rand(S, 2) - 0.5) * 12, lerp(-124, -18, ease.inCubic(lProg)), { jag: 0.25, forks: 0.45, maxDepth: 1, segLen: 4.2, w: 0.85 });
      b.inkBoltTree(writheBoltTree(leader, t, 2.6, 6.5, 20.0, false), 0.82 * fade * flick, { thick: 0.78, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.34 });
    }
    if (bu > 0.45) b.drawAnamorphicCross(0, 2, 14 * bu, 6 * bu, fade * 0.8, BOUNDS);
  }

  if (t >= T_STRIKE1) {
    b.drawGroundArcPool(0, 3, 62, 22, 0.56 * clamp(peakEnergy * 0.85 + afterIon * 0.28, 0, 1) * flick);
    if (peakEnergy > 0.14) {
      const prx = lerp(14, 30, clamp(peakEnergy, 0, 1)), pry = lerp(6, 12, clamp(peakEnergy, 0, 1));
      b.drawField(28, -Math.ceil(prx), Math.floor(2 - pry), Math.ceil(prx), Math.ceil(2 + pry), t, S, 0.62, [prx, pry, peakEnergy, flick]);
    }
    const waves = [{ t0: T_STRIKE1, dur: 0.44, count: 6, maxR: 70, seed: S + 211 }, { t0: T_STRIKE2, dur: 0.38, count: 5, maxR: 56, seed: S + 317 }];
    for (const w of waves) {
      if (t < w.t0 || t > w.t0 + w.dur) continue;
      const wu = (t - w.t0) / w.dur, wf = (1 - wu) * (1 - wu * 0.35);
      for (let i = 0; i < w.count; i++) {
        const r = rng(w.seed, i), ang = (i / w.count) * TAU + r.range(-0.24, 0.24), rStart = lerp(3, 22, wu), rEnd = lerp(18, w.maxR, ease.outCubic(wu));
        const tree = makeBoltTree(w.seed + i * 37, Math.cos(ang) * rStart, 2 + Math.sin(ang) * rStart * 0.35, Math.cos(ang) * rEnd, 2 + Math.sin(ang) * rEnd * 0.35, { jag: 0.25, forks: 0.48, maxDepth: 1, segLen: 4.2, w: 0.90 });
        b.inkBoltTree(writheBoltTree(tree, t, 2.4 * (1 - wu * 0.4), 7.0, 21.0, false), clamp(wf * 1.08, 0, 1) * flick, { thick: lerp(1.08, 0.65, wu), bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.38 });
      }
    }
  }

  const strikes = [{ t0: T_STRIKE1, env: e1, thick: 1.20, seed: S + 501, jag: 0.26, forks: 0.85 }, { t0: T_STRIKE2, env: e2, thick: 1.06, seed: S + 607, jag: 0.28, forks: 0.78 }, { t0: T_STRIKE3, env: e3, thick: 0.90, seed: S + 719, jag: 0.24, forks: 0.68 }];
  for (const s of strikes) {
    if (s.env <= 0.04) continue;
    const dt = t - s.t0, prog = clamp(dt / 0.032, 0, 1), topX = (rand(s.seed, 1) - 0.5) * 26;
    const mainTree = makeBoltTree(s.seed, topX, -128, 0, 2, { jag: s.jag, forks: s.forks, maxDepth: 2, segLen: 3.8, w: 1.0 });
    b.drawVoltBloom(topX * 0.35, -66, 22, 46, 0.68 * s.env * flick);
    b.drawVoltBloom(0, -4, 24, 50, 0.88 * s.env * flick);
    b.inkBoltTree(writheBoltTree(mainTree, dt, 3.0, 5.8, 18.0, true), s.env * flick, { thick: s.thick, upTo: prog, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.46, heroFlash: s.env > 0.72 });
    if (prog > 0.88 && s.env > 0.25) b.drawAnamorphicCross(0, 2, 44 * s.env, 15 * s.env, s.env, BOUNDS);
  }

  if (t >= T_STRIKE1 + 0.05 && t < 1.28) {
    const u = seg(t, T_STRIKE1 + 0.05, 1.28), env = smooth(T_STRIKE1 + 0.05, T_STRIKE1 + 0.14, t) * (1 - smooth(0.86, 1.28, t));
    for (let i = 0; i < 4; i++) {
      const a0 = i * 1.57 + t * 8.2, a1 = a0 + 1.35, y0 = -10 - i * 24 - u * 18, y1 = y0 - 16, rad = lerp(16, 30, u) + (i % 2) * 5;
      if (y1 < -124) continue;
      const whip = makeBoltTree(S + 901 + i * 29, Math.cos(a0) * rad, y0, Math.cos(a1) * rad, y1, { jag: 0.24, forks: 0.15, maxDepth: 1, segLen: 4.5, bow: i % 2 === 0 ? 5 : -5, w: 0.72 });
      b.inkBoltTree(writheBoltTree(whip, t, 2.0, 6.0, 19.0, false), 0.82 * env * flick, { thick: 0.68, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.28 });
    }
  }

  if (t >= T_STRIKE1) {
    for (let i = 0; i < 44; i++) {
      const r = rng(S + 1103, i), originStrike = i < 20 ? T_STRIKE1 : i < 32 ? T_STRIKE2 : T_STRIKE3;
      const age = t - (originStrike + r.range(0.0, 0.16)), life = r.range(0.36, 0.90);
      if (age < 0 || age > life) continue;
      const k = 1 - age / life, ang = -Math.PI * r.range(0.06, 0.94), spd = r.range(40, 114);
      const vx = Math.cos(ang) * spd, vy = Math.sin(ang) * spd - r.range(10, 42);
      const px = vx * age;
      let py = -r.range(0, 26) + vy * age + 110 * age * age;
      const floorY = r.range(4, 16);
      if (py > floorY) py = floorY - (py - floorY) * 0.45;
      if (px < -84 || px > 84 || py < -126 || py > 36 || Math.sin(t * 68 + i * 4.3) <= -0.35) continue;
      b.line(px - vx * 0.024, py - (vy + 220 * age) * 0.024, px, py, k > 0.55 ? H[2] : H[4], BOUNDS);
      b.px(px, py, k > 0.45 ? H[0] : H[2], BOUNDS);
      if (i % 3 === 0) b.glow(px, py, 5.0, b.ramp.glowMid, 0.38 * k);
    }
    if (t > 0.85 && t < 1.70) {
      const fade = 1 - seg(t, 0.85, 1.70), tick = Math.floor(t * 14);
      for (let i = 0; i < 4; i++) {
        const rf = rng(S + 1409 + tick * 19, i);
        if (rf.next() > fade * 1.25 + 0.15) continue;
        const y = -rf.range(4, 96), x = rf.range(-20, 20);
        b.inkBoltTree(makeBoltTree(S + 1500 + tick + i * 11, x, y, x + rf.range(-16, 16), y - rf.range(8, 22), { jag: 0.25, forks: 0.15, maxDepth: 1, segLen: 4.2, w: 0.65 }), 0.78 * fade * flick, { thick: 0.62, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.24 });
      }
    }
  }
  b.flushAll();
}

// ============================================================================
// ON-HIT BURSTS (6)
// ============================================================================
function renderHitArcSnap(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 41) | 0) * 19, fl = ckVoltFlicker(t, S);
  const BOUNDS = [-56, 56, -58, 54], GLOW_BOUNDS = [-38, 38, -40, 36];
  const endFade = 1 - smooth(0.42, 0.54, t);
  if (endFade <= 0.01) return;

  const heroFrame = t < 0.05;
  const power = clamp(smooth(0.0, 0.016, t) * Math.pow(clamp(1 - t / 0.54, 0, 1), 1.15) * (0.86 + 0.14 * Math.sin(t * 78)) * endFade, 0, 1);

  const cellFade = (1 - smooth(0.18, 0.44, t)) * endFade;
  if (cellFade > 0.03) {
    const cellR = heroFrame ? 23 : lerp(21, 10, seg(t, 0.05, 0.42));
    b.drawField(13, Math.max(BOUNDS[0], Math.floor(-cellR - 4)), Math.max(BOUNDS[2], Math.floor(-cellR - 4)), Math.min(BOUNDS[1], Math.ceil(cellR + 4)), Math.min(BOUNDS[3], Math.ceil(cellR + 4)), t, S, 0.66, [cellR, cellFade, heroFrame ? 1.12 : 0.88, 0]);
  }
  if (power > 0.05) {
    b.inkBoltTree(writheBoltTree(makeBoltTree(S + 31, -46, -42, 46, 40, { jag: 0.18, forks: 0.48, maxDepth: 2, segLen: 3.4 }), t, 2.4, 5.8, 28.0, true, false), clamp(power * 1.15, 0, 1), { thick: heroFrame ? 1.42 : 1.02, heroFlash: heroFrame, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.44 });
    b.inkBoltTree(writheBoltTree(makeBoltTree(S + 73, 46, -40, -46, 42, { jag: 0.18, forks: 0.48, maxDepth: 2, segLen: 3.4 }), t, 2.4, 5.4, 26.0, true, false), clamp(power * 1.10, 0, 1), { thick: heroFrame ? 1.36 : 0.96, heroFlash: heroFrame, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.42 });
    const arcStep = Math.floor(t * 28);
    for (let i = 0; i < 3; i++) {
      const a0 = rand(S + 101, i, arcStep) * TAU, r0 = lerp(12, 32, rand(S + 109, i, arcStep));
      const a1 = a0 + rand(S + 117, i, arcStep) * 1.2 + 0.4, r1 = lerp(16, 38, rand(S + 127, i, arcStep));
      b.drawCrackleArc(S + 151 + i * 17 + arcStep * 9, Math.cos(a0) * r0, Math.sin(a0) * r0, Math.cos(a1) * r1, Math.sin(a1) * r1, power * 0.78, BOUNDS, { thick: 0.56, forks: 0.20, glow: 0.24, glowBounds: GLOW_BOUNDS });
    }
  }
  if (heroFrame || power > 0.42) {
    const crossK = heroFrame ? 1.0 : clamp((power - 0.35) / 0.65, 0, 1);
    b.drawAnamorphicCross(0, 0, heroFrame ? 44 : 26 * crossK, heroFrame ? 18 : 10 * crossK, crossK * endFade, BOUNDS);
  }
  for (let i = 0; i < 22; i++) {
    const r = rng(S + 307, i), age = t - r.range(0.0, 0.045), life = r.range(0.24, 0.49);
    if (age < 0 || age > life) continue;
    const baseAng = r.chance(0.55) ? -Math.PI * 0.24 : Math.PI * 0.76, ang = baseAng + r.range(-0.95, 0.95), spd = r.range(95, 225), dragT = (1 - Math.exp(-age * 4.2)) / 4.2;
    b.drawVoltSpark(Math.cos(ang) * spd * dragT, Math.sin(ang) * spd * dragT + age * age * 80, Math.cos(ang) * spd * Math.exp(-age * 4.2), Math.sin(ang) * spd * Math.exp(-age * 4.2) + age * 160, (1 - age / life) * endFade, r.chance(0.28) ? 2.1 : r.range(1.0, 1.55), 0.52 + 0.48 * Math.sin(t * 52 + i * 2.7), BOUNDS);
  }
  b.glow(0, 0, 24, b.ramp.glowMid, 0.56 * power * fl);
  b.flushAll();
}

const POP_TENDRILS = [
  { ang: -2.55, len: 50, thick: 0.92, delay: 0.00 }, { ang: -1.72, len: 34, thick: 0.66, delay: 0.02 },
  { ang: -0.68, len: 52, thick: 0.96, delay: 0.00 }, { ang: 0.18, len: 36, thick: 0.68, delay: 0.03 },
  { ang: 0.94, len: 48, thick: 0.86, delay: 0.01 }, { ang: 2.05, len: 42, thick: 0.78, delay: 0.02 },
  { ang: 2.88, len: 30, thick: 0.60, delay: 0.04 },
];

function renderHitPlasmaPop(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 109) | 0) * 23, fl = ckVoltFlicker(t, S);
  const BOUNDS = [-56, 56, -58, 54], GLOW_BOUNDS = [-38, 38, -40, 36];
  const endFade = 1 - smooth(0.46, 0.60, t);
  if (endFade <= 0.01 || t >= 0.61) return;

  const u = clamp(t / 0.60, 0, 1), hero = t < 0.045, popEnv = smooth(0, 0.015, t) * Math.pow(1 - u, 1.35) * fl;
  if (t < 0.52) {
    const cellFade = smooth(0, 0.015, t) * (1 - smooth(0.24, 0.52, t)), maxR = lerp(11, 34, ease.outCubic(seg(t, 0.0, 0.34))), holeIn = smooth(0.10, 0.36, t);
    const pad = Math.min(54, Math.ceil(maxR + 10));
    b.drawField(14, -pad, -pad, pad, pad, t, S, 0.58, [maxR, holeIn, cellFade, hero ? 1 : 0]);
  }
  if (t < 0.54) {
    const tick = Math.floor(t * 28);
    for (let i = 0; i < 7; i++) {
      const td = POP_TENDRILS[i], age = t - td.delay;
      if (age < 0) continue;
      const reach = ease.outExpo(clamp(age / 0.10, 0, 1)), tFade = (1 - smooth(0.24, 0.52, age)) * endFade;
      if (tFade <= 0.04) continue;
      const tree = makeBoltTree(S + 131 + i * 37 + (tick % 2) * 5, 0, 0, clamp(Math.cos(td.ang) * td.len * reach, BOUNDS[0] + 2, BOUNDS[1] - 2), clamp(Math.sin(td.ang) * td.len * reach, BOUNDS[2] + 2, BOUNDS[3] - 2), { jag: 0.25, forks: 0.44, maxDepth: 2, segLen: 3.4 });
      b.inkBoltTree(writheBoltTree(tree, t + i * 0.25, 1.8, 5.4, 28.0, false, false), clamp(tFade * (hero ? 1.18 : 1.0), 0, 1), { thick: td.thick * (hero ? 1.25 : 0.92), heroFlash: hero, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.34 });
    }
  }
  if (t < 0.16) {
    const cf = 1 - smooth(0.03, 0.16, t);
    b.drawAnamorphicCross(0, 0, hero ? 38 : 22 * cf, hero ? 16 : 9 * cf, cf, BOUNDS);
  }
  if (popEnv > 0.08) b.glow(0, 0, 30, b.ramp.glowMid, 0.46 * popEnv);
  for (let i = 0; i < 26; i++) {
    const r = rng(S + 701, i), age = t - r.range(0, 0.04), life = r.range(0.24, 0.54);
    if (age < 0 || age > life) continue;
    const ang = r.range(0, TAU), spd = r.range(85, 220), dragT = (1 - Math.exp(-age * 3.8)) / 3.8;
    b.drawVoltSpark(Math.cos(ang) * spd * dragT, Math.sin(ang) * spd * dragT + age * age * 95, Math.cos(ang) * spd * Math.exp(-age * 3.8), Math.sin(ang) * spd * Math.exp(-age * 3.8) + age * 190, (1 - age / life) * endFade, r.chance(0.26) ? 2.0 : r.range(1.0, 1.55), 0.52 + 0.48 * Math.sin(t * 54 + i * 3.9), BOUNDS);
  }
  b.flushAll();
}

function renderHitForkLash(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const S = ((fx?.seed ?? 67) | 0) * 29, fl = ckVoltFlicker(t, S);
  const BOUNDS = [-56, 56, -58, 54], GLOW_BOUNDS = [-38, 38, -40, 36];
  const AX = -44, AY = -36, BX = 46, BY = 32;
  const endFade = 1 - smooth(0.40, 0.52, t);
  if (endFade <= 0.01) return;

  const dx = BX - AX, dy = BY - AY, len = Math.hypot(dx, dy), ux = dx / len, uy = dy / len, nx = -uy, ny = ux;
  const heroFrame = t < 0.05, sweepU = clamp(ease.outQuad(seg(t, 0.0, 0.11)), 0.25, 1.0);
  const power = clamp(smooth(0.0, 0.015, t) * Math.pow(1 - seg(t, 0.04, 0.52), 1.12) * endFade, 0, 1);

  const wakeFade = (1 - smooth(0.18, 0.45, t)) * endFade;
  if (wakeFade > 0.03) {
    b.drawField(15, BOUNDS[0], BOUNDS[2], BOUNDS[1], BOUNDS[3], t, S, 0.62, [AX, AY, len, heroFrame ? 14 : lerp(13, 6, seg(t, 0.05, 0.44))], [ux, uy, sweepU, wakeFade]);
  }
  if (power > 0.05) {
    const cleaveTree = makeBoltTree(S + 41, AX, AY, BX, BY, { jag: 0.12, forks: 0.38, maxDepth: 2, segLen: 3.4 });
    b.inkBoltTree(writheBoltTree(cleaveTree, t, 2.0, 5.2, 26.0, true, false), clamp(power * 1.15, 0, 1), { thick: heroFrame ? 1.44 : 1.04, upTo: sweepU, heroFlash: heroFrame, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.46 });
    const forkStep = Math.floor(t * 24), anchors = [0.28, 0.52, 0.76];
    for (let i = 0; i < 3; i++) {
      const au = anchors[i];
      if (sweepU < au) continue;
      const ox = lerp(AX, BX, au), oy = lerp(AY, BY, au);
      for (const side of [-1, 1]) {
        const flen = lerp(18, 28, rand(S + 83, i * 2 + side, forkStep));
        b.drawCrackleArc(S + 131 + i * 23 + (side > 0 ? 7 : 19) + forkStep * 11, ox, oy, ox - ux * flen * 0.65 + nx * side * flen * 0.76, oy - uy * flen * 0.65 + ny * side * flen * 0.76, power * 0.85, BOUNDS, { thick: 0.58, forks: 0.22, jag: 0.24, glow: 0.26, glowBounds: GLOW_BOUNDS });
      }
    }
  }
  const glintK = heroFrame ? 1.0 : clamp(power * 0.85, 0, 1);
  if (glintK > 0.18) {
    const gLen = heroFrame ? 36 : 22 * glintK;
    b.line(clamp(1 - ux * gLen, BOUNDS[0], BOUNDS[1]), clamp(-2 - uy * gLen, BOUNDS[2], BOUNDS[3]), clamp(1 + ux * gLen, BOUNDS[0], BOUNDS[1]), clamp(-2 + uy * gLen, BOUNDS[2], BOUNDS[3]), H[0], BOUNDS);
    if (heroFrame) b.drawAnamorphicCross(1, -2, 34, 14, 0.95, BOUNDS);
  }
  for (let i = 0; i < 20; i++) {
    const r = rng(S + 251, i), age = t - r.range(0.0, 0.06), life = r.range(0.22, 0.45);
    if (age < 0 || age > life) continue;
    const u0 = r.range(0.15, 0.88), side = r.sign(), spd = r.range(85, 205), dragT = (1 - Math.exp(-age * 4.0)) / 4.0;
    const vx0 = (-ux * 0.35 + nx * side * 0.85) * spd, vy0 = (-uy * 0.35 + ny * side * 0.85) * spd;
    b.drawVoltSpark(lerp(AX, BX, u0) + vx0 * dragT, lerp(AY, BY, u0) + vy0 * dragT, vx0 * Math.exp(-age * 4.0), vy0 * Math.exp(-age * 4.0), (1 - age / life) * endFade, r.chance(0.24) ? 2.05 : r.range(1.0, 1.5), 0.5 + 0.5 * Math.sin(t * 50 + i * 3.3), BOUNDS);
  }
  b.glow(1, -2, 24, b.ramp.glowMid, 0.54 * power * fl);
  b.flushAll();
}

function renderHitVoltShatter(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 79) | 0) * 31, fl = ckVoltFlicker(t, S);
  const BOUNDS = [-56, 56, -58, 54], GLOW_BOUNDS = [-38, 38, -40, 36];
  const endFade = 1 - smooth(0.50, 0.64, t);
  if (endFade <= 0.01) return;

  const heroFrame = t < 0.05, splitU = ease.outCubic(seg(t, 0.0, 0.42));
  const power = clamp(smooth(0.0, 0.015, t) * Math.pow(1 - seg(t, 0.04, 0.64), 1.12) * endFade, 0, 1);
  const sepX = lerp(7, 30, splitU), arcSpanY = lerp(24, 38, splitU);

  const plasmaFade = (1 - smooth(0.16, 0.46, t)) * endFade;
  if (plasmaFade > 0.03) {
    b.drawField(16, Math.max(BOUNDS[0], Math.floor(-sepX - 18)), Math.max(BOUNDS[2], Math.floor(-arcSpanY - 6)), Math.min(BOUNDS[1], Math.ceil(sepX + 18)), Math.min(BOUNDS[3], Math.ceil(arcSpanY + 6)), t, S, 0.62, [heroFrame ? 20 : 14, sepX, arcSpanY, plasmaFade]);
  }
  if (power > 0.04) {
    b.inkBoltTree(writheBoltTree(makeBoltTree(S + 43, -sepX + 4, -arcSpanY, -sepX + 4, arcSpanY, { bow: 16, jag: 0.16, forks: 0.44, maxDepth: 2, segLen: 3.4 }), t, 2.2, 5.5, 25.0, true, false), clamp(power * 1.14, 0, 1), { thick: heroFrame ? 1.36 : 0.98, heroFlash: heroFrame, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.40 });
    b.inkBoltTree(writheBoltTree(makeBoltTree(S + 89, sepX - 4, -arcSpanY, sepX - 4, arcSpanY, { bow: -16, jag: 0.16, forks: 0.44, maxDepth: 2, segLen: 3.4 }), t, 2.2, 5.5, 25.0, true, false), clamp(power * 1.14, 0, 1), { thick: heroFrame ? 1.36 : 0.98, heroFlash: heroFrame, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.40 });
    const bridgeStep = Math.floor(t * 26);
    for (let i = 0; i < 3; i++) {
      const yOff = (i - 1) * 14 + (rand(S + 131, i, bridgeStep) - 0.5) * 8;
      b.drawCrackleArc(S + 173 + i * 19 + bridgeStep * 11, -sepX - 4, yOff, sepX + 4, yOff + (rand(S + 179, i, bridgeStep) - 0.5) * 10, power * 0.72, BOUNDS, { thick: 0.54, forks: 0.18, glow: 0.22, glowBounds: GLOW_BOUNDS });
    }
  }
  if (heroFrame || power > 0.40) {
    const crossK = heroFrame ? 1.0 : clamp((power - 0.35) / 0.65, 0, 1);
    b.drawAnamorphicCross(0, 0, heroFrame ? 48 : 28 * crossK, heroFrame ? 16 : 9 * crossK, crossK * endFade, BOUNDS);
  }
  for (let i = 0; i < 26; i++) {
    const r = rng(S + 331, i), age = t - r.range(0.0, 0.05), life = r.range(0.28, 0.58);
    if (age < 0 || age > life) continue;
    const ang = (i % 2 === 0 ? 0 : Math.PI) + r.range(-0.92, 0.92), spd = r.range(100, 235), dragT = (1 - Math.exp(-age * 3.8)) / 3.8;
    let py = Math.sin(ang) * spd * dragT;
    if (age > life * 0.45) py += r.sign() * (age - life * 0.45) * 95;
    b.drawVoltSpark(Math.cos(ang) * spd * dragT, py, Math.cos(ang) * spd * Math.exp(-age * 3.8), Math.sin(ang) * spd * Math.exp(-age * 3.8), (1 - age / life) * endFade, r.chance(0.22) ? 2.05 : r.range(1.0, 1.5), 0.52 + 0.48 * Math.sin(t * 54 + i * 2.5), BOUNDS);
  }
  b.glow(0, 0, 24, b.ramp.glowMid, 0.56 * power * fl);
  b.flushAll();
}

function renderHitGroundJolt(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 97) | 0) * 37, fl = ckVoltFlicker(t, S);
  const BOUNDS = [-56, 56, -58, 54], GLOW_BOUNDS = [-38, 38, -40, 36];
  const FOOT_Y = 30, BASE_Y = 34, TOP_Y = -44;
  const endFade = 1 - smooth(0.44, 0.58, t);
  if (endFade <= 0.01) return;

  const heroFrame = t < 0.05;
  const power = clamp(smooth(0.0, 0.015, t) * Math.pow(1 - seg(t, 0.04, 0.58), 1.12) * endFade, 0, 1);

  b.drawGroundArcPool(0, FOOT_Y + 2, 32, 10, 0.44 * power * fl);
  const shifted = makeLichtenbergCracks(S + 23, 8, 14, 34).map((c) => ({ ...c, pts: c.pts.map(([cx, cy]) => [cx, cy + FOOT_Y]) }));
  b.drawLichtenbergCracks(shifted, t, power * 0.94, t * 3.0, BOUNDS);

  const plumeFade = (1 - smooth(0.20, 0.48, t)) * endFade;
  if (plumeFade > 0.03) b.drawField(17, -26, -12, 26, 40, t, S, 0.64, [BASE_Y, plumeFade, 0, 0]);
  if (power > 0.04) {
    const spikeTree = makeBoltTree(S + 59, 0, BASE_Y, 0, TOP_Y, { jag: 0.15, forks: 0.52, maxDepth: 2, segLen: 3.3 });
    b.inkBoltTree(writheBoltTree(spikeTree, t, 2.2, 5.6, 26.0, true, false), clamp(power * 1.16, 0, 1), { thick: heroFrame ? 1.44 : 1.04, upTo: clamp(ease.outCubic(seg(t, 0.0, 0.07)), 0.35, 1.0), heroFlash: heroFrame, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.44 });
  }
  if (heroFrame || power > 0.45) {
    const crossK = heroFrame ? 1.0 : clamp((power - 0.38) / 0.62, 0, 1);
    b.drawAnamorphicCross(0, FOOT_Y - 2, heroFrame ? 38 : 22 * crossK, heroFrame ? 16 : 9 * crossK, crossK * endFade, BOUNDS);
  }
  for (let i = 0; i < 24; i++) {
    const r = rng(S + 293, i), age = t - r.range(0.0, 0.05), life = r.range(0.26, 0.52);
    if (age < 0 || age > life) continue;
    const ang = -Math.PI * 0.5 + r.range(-0.78, 0.78), spd = r.range(105, 235), dragT = (1 - Math.exp(-age * 3.8)) / 3.8;
    b.drawVoltSpark(Math.cos(ang) * spd * dragT, FOOT_Y + Math.sin(ang) * spd * dragT + age * age * 65, Math.cos(ang) * spd * Math.exp(-age * 3.8), Math.sin(ang) * spd * Math.exp(-age * 3.8) + age * 130, (1 - age / life) * endFade, r.chance(0.26) ? 2.1 : r.range(1.0, 1.55), 0.52 + 0.48 * Math.sin(t * 52 + i * 2.9), BOUNDS);
  }
  b.glow(0, 10, 24, b.ramp.glowMid, 0.56 * power * fl);
  b.flushAll();
}

function renderSparkBurst(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const S = ((fx?.seed ?? 59) | 0) * 41, RMAX = 36, fl = ckVoltFlicker(t, S);
  const BOUNDS = [-64, 64, -64, 64], GLOW_BOUNDS = [-46, 46, -46, 46];
  const endFade = 1 - smooth(0.60, 0.80, t);
  if (endFade <= 0.01) return;

  const slamK = Math.exp(-Math.pow((t - 0.025) / 0.052, 2)), bloomK = Math.exp(-t * 4.2) * endFade;
  b.drawVoltBloom(0, 0, lerp(24, 38, seg(t, 0, 0.22)), lerp(36, 48, seg(t, 0, 0.25)), (0.95 * bloomK + 0.70 * slamK) * fl);

  if (t < 0.58) {
    const u = seg(t, 0.0, 0.42), dieU = seg(t, 0.12, 0.56);
    const outerR = lerp(10, RMAX * 1.18, ease.outExpo(u)), innerHole = dieU > 0 ? lerp(0, RMAX * 1.05, ease.outQuad(dieU)) : 0;
    const pad = Math.min(58, Math.ceil(outerR + 12));
    b.drawField(24, -pad, -pad, pad, pad, t, S, 0.72, [outerR, innerHole, dieU, 1 - ease.inQuad(seg(t, 0.18, 0.56))], [1 - smooth(0.04, 0.16, t), fl, endFade, 0]);
  }
  if (t < 0.56) {
    const whipStep = Math.floor(t * 24), whipFade = 1 - smooth(0.18, 0.54, t);
    for (let i = 0; i < 8; i++) {
      const r = rng(S + 313, i), ang = (i / 8) * TAU + r.range(-0.28, 0.28) + (whipStep % 2) * 0.12;
      const reach = lerp(12, RMAX * r.range(1.12, 1.56), ease.outExpo(seg(t, 0.0, 0.24))), innerStart = lerp(0, RMAX * 0.48, ease.inQuad(seg(t, 0.14, 0.52)));
      b.drawCrackleArc(S + 401 + i * 37 + Math.floor(whipStep * 0.5) * 19, Math.cos(ang) * innerStart, Math.sin(ang) * innerStart, clamp(Math.cos(ang) * reach, -60, 60), clamp(Math.sin(ang) * reach, -60, 60), clamp(whipFade * (0.9 + 0.25 * slamK), 0, 1), BOUNDS, { thick: t < 0.09 ? 1.15 : 0.76, forks: 0.44, jag: 0.28, heroFlash: t < 0.06, glow: 0.42, glowBounds: GLOW_BOUNDS });
    }
  }
  for (let i = 0; i < 34; i++) {
    const r = rng(S + 709, i), age = t - r.range(0.0, 0.07), life = r.range(0.24, 0.66);
    if (age < 0 || age > life) continue;
    const ang = r.range(0, TAU), spd = r.range(105, 240), dragT = (1 - Math.exp(-age * 4.4)) / 4.4;
    b.drawVoltSpark(Math.cos(ang) * (4 + spd * dragT), Math.sin(ang) * (4 + spd * dragT) + age * age * 42, Math.cos(ang) * spd * Math.exp(-age * 4.4), Math.sin(ang) * spd * Math.exp(-age * 4.4) + age * 84, (1 - age / life) * endFade, r.chance(0.26) ? 2.1 : r.range(1.0, 1.6), 0.62 + 0.38 * Math.sin(t * 46 + i * 3.1), BOUNDS);
  }
  if (slamK > 0.08) b.drawAnamorphicCross(0, 0, 42 * slamK, 22 * slamK, slamK, BOUNDS);
  b.flushAll();
}

// ============================================================================
// AMBIENT & AFTER-EFFECTS (10)
// ============================================================================
const CH_FADE_COLS = [
  { x0: -22, y0: -146, x1: -16, y1: -4, w: 0.96, seedOff: 11 },
  { x0: 3, y0: -156, x1: 0, y1: 2, w: 1.05, seedOff: 37 },
  { x0: 21, y0: -138, x1: 18, y1: -8, w: 0.92, seedOff: 67 },
];

function renderAfterChannelFade(st, passes, fx, t, cam) {
  if (t < 0 || t >= 2.12) return;
  const b = footBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const S = ((fx?.seed ?? 31) | 0) * 19, fl = ckVoltFlicker(t, S);
  const BOUNDS = [-68, 68, -166, 20], GLOW_BOUNDS = [-54, 54, -150, 8];
  const master = smooth(0.0, 0.08, t) * (1 - smooth(1.62, 2.12, t));
  if (master <= 0.01) return;
  const uLife = seg(t, 0.0, 2.12), riseY = -12 * uLife;

  const poolPower = master * (1 - smooth(0.45, 1.95, t)) * 0.42 * fl;
  if (poolPower > 0.01) b.drawGroundArcPool(0, 3, 44, 14, poolPower);

  const fieldEnv = master * (1 - smooth(0.28, 1.48, t));
  if (fieldEnv > 0.03) b.drawField(18, -38, -156, 38, 6, t, S, 0.50, [riseY, uLife, fieldEnv, 0]);

  const intactEnv = master * (1 - smooth(0.22, 0.92, t)), fragEnv = master * smooth(0.14, 0.36, t);
  for (let ci = 0; ci < 3; ci++) {
    const c = CH_FADE_COLS[ci];
    const baseTree = makeBoltTree(S + c.seedOff * 17, c.x0, c.y0, c.x1, c.y1, { jag: 0.22, forks: 0.34, maxDepth: 2, segLen: 3.5, w: c.w });
    if (intactEnv > 0.04) {
      const shifted = writheBoltTree(baseTree, t, 2.4, 5.2, 13.0, false, false).map((br) => ({ w: br.w, pts: br.pts.map(([px, py]) => [px, py + riseY * 0.75]) }));
      b.inkBoltTree(shifted, clamp(intactEnv * 0.92 * fl, 0, 1), { thick: 0.78, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.34 });
    }
    if (fragEnv > 0.02) {
      const liveTree = writheBoltTree(baseTree, t, 2.8, 4.6, 9.5, false, false);
      for (let bi = 0; bi < liveTree.length; bi++) {
        const pts = liveTree[bi].pts, isTrunk = liveTree[bi].w >= 0.95;
        for (let i = 0; i < pts.length - 1; i++) {
          if (!isTrunk && i % 2 === 1) continue;
          const p0 = 0.06 + 0.28 * rand(S + ci * 31, bi * 19 + i, 3), p1 = p0 + 0.42 + 0.44 * rand(S + ci * 31, bi * 19 + i, 7);
          if (uLife < p0 || uLife > p1) continue;
          const lu = (uLife - p0) / (p1 - p0), k = Math.sin(clamp(lu, 0, 1) * Math.PI) * (1 - lu * 0.45) * master;
          if (k <= 0.04) continue;
          const dx = (rand(S + ci * 31, i, 13) - 0.5) * 14 * lu, dy = riseY - 10 * lu * rand(S + ci * 31, i, 17);
          b.line(pts[i][0] + dx, pts[i][1] + dy, pts[i + 1][0] + dx, pts[i + 1][1] + dy, k > 0.72 ? H[2] : k > 0.48 ? H[4] : k > 0.26 ? H[6] : H[7], BOUNDS);
          if (isTrunk && i % 4 === 0 && k > 0.22) b.glow(pts[i][0] + dx, pts[i][1] + dy, 6.5, k > 0.5 ? b.ramp.glowMid : b.ramp.glowDeep, 0.28 * k);
        }
      }
    }
  }
  for (let i = 0; i < 20; i++) {
    const r = rng(S + 509, i), age = t - r.range(0.04, 0.65), life = r.range(0.75, 1.38);
    if (age < 0 || age > life) continue;
    const k = Math.sin((age / life) * Math.PI) * (1 - (age / life) * 0.35) * master;
    if (k <= 0.05) continue;
    b.drawVoltSpark(CH_FADE_COLS[i % 3].x0 + r.range(-16, 16) + Math.sin(age * 4.5 + i * 1.7) * 5.5, r.range(-132, -8) - age * r.range(18, 34), 0, -24, k * 0.78, r.range(0.95, 1.45), 0.55 + 0.45 * Math.sin(t * 28 + i * 2.3), BOUNDS);
  }
  b.flushAll();
}

function renderAfterScorchVeins(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const S = ((fx?.seed ?? 137) | 0) * 23, fl = ckVoltFlicker(t, S);
  const BOUNDS = [-96, 96, -54, 40], GLOW_BOUNDS = [-74, 74, -36, 24];
  const endFade = 1 - smooth(1.84, 2.32, t);
  if (endFade <= 0.01 || t >= 2.34) return;

  const fadeIn = smooth(0.0, 0.12, t);
  const pulse1 = Math.exp(-Math.pow((t - 0.24) / 0.22, 2)) * 0.24, pulse2 = Math.exp(-Math.pow((t - 1.04) / 0.24, 2)) * 0.20;
  const energy = clamp((0.52 * (1 - smooth(0.35, 2.28, t)) + pulse1 + pulse2) * fadeIn * endFade, 0, 0.78) * fl;
  b.drawGroundArcPool(0, 0, 76, 24, clamp(energy * 0.26, 0, 0.20));

  const cracks = makeLichtenbergCracks(S + 19, 12, 34, 86);
  for (let ci = 0; ci < cracks.length; ci++) {
    const c = cracks[ci], pts = c.pts;
    for (let i = 1; i < pts.length; i++) {
      const u = i / pts.length, [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
      const wave = 0.5 + 0.5 * Math.sin(u * 5.4 - t * 6.5 + ci * 1.3);
      const localE = clamp(energy * (0.96 - 0.54 * u) + wave * 0.20 * energy, 0, 0.88);
      if (localE <= 0.08) continue;
      const col = localE > 0.74 ? H[2] : localE > 0.54 ? H[3] : localE > 0.36 ? H[4] : localE > 0.22 ? H[5] : localE > 0.13 ? H[6] : H[7];
      b.line(x0, y0, x1, y1, col, BOUNDS);
      if (c.wide && i % 4 === 0 && localE > 0.28) b.glow(x1, y1, 4.5 + 3.5 * localE, b.ramp.glowMid, 0.14 * localE);
    }
  }
  if (t >= 0.08 && t < 1.92) {
    const arcEnv = fadeIn * (1 - smooth(1.45, 1.92, t));
    for (let i = 0; i < 4; i++) {
      const cyc = t * 5.4 + i * 1.41, gen = Math.floor(cyc), snap = Math.sin((cyc - gen) * Math.PI) * arcEnv;
      if (snap <= 0.18) continue;
      const r = rng(S + 311 + gen * 43, i), a = r.range(0, TAU), dist = r.range(16, 62), ax = Math.cos(a) * dist, ay = Math.sin(a) * dist * 0.34;
      b.drawCrackleArc(S + 409 + gen * 29 + i * 13, ax, ay, ax + r.range(-18, 18), ay + r.range(-9, 3), snap * 0.62, BOUNDS, { thick: 0.44, forks: 0.14, jag: 0.28, glow: 0.16, glowBounds: GLOW_BOUNDS });
    }
  }
  for (let i = 0; i < 24; i++) {
    const r = rng(S + 733, i), age = t - r.range(0.06, 1.48), life = r.range(0.28, 0.62);
    if (age < 0 || age > life) continue;
    const a = r.range(0, TAU), dist = r.range(10, 68), vx = r.range(-24, 24), vy = -r.range(24, 64);
    b.drawVoltSpark(Math.cos(a) * dist + vx * age, Math.sin(a) * dist * 0.34 + vy * age + 45 * age * age, vx, vy + 90 * age, (1 - age / life) * endFade * 0.82, r.chance(0.22) ? 1.9 : 1.1, 0.48 + 0.52 * Math.sin(t * 42 + i * 4.1), BOUNDS);
  }
  b.flushAll();
}

function renderAfterSparkSettle(st, passes, fx, t, cam) {
  if (t < 0 || t >= 2.02) return;
  const b = footBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const S = ((fx?.seed ?? 61) | 0) * 31, fl = ckVoltFlicker(t, S);
  const BOUNDS = [-84, 84, -116, 22], GLOW_BOUNDS = [-68, 68, -100, 12], SPARK_BOUNDS = [-72, 72, -104, 18];
  const master = smooth(0.0, 0.06, t) * (1 - smooth(1.52, 2.02, t));
  if (master <= 0.01) return;

  const poolPower = master * (1 - smooth(0.35, 1.85, t)) * 0.28 * fl;
  if (poolPower > 0.01) b.drawGroundArcPool(0, 11, 56, 14, poolPower);

  const active = [];
  for (let i = 0; i < 48; i++) {
    const r = rng(S + 109, i), age = t - r.range(0.0, 0.36), life = r.range(0.95, 1.66);
    if (age < 0 || age > life) continue;
    const u = age / life, k = Math.sin(clamp(u * 2.5, 0, 1) * Math.PI * 0.5) * Math.pow(1 - u, 1.15) * master;
    if (k <= 0.04) continue;
    const startX = r.range(-48, 48), startY = r.range(-98, -28), vx0 = r.range(-34, 34), vy0 = r.range(-10, 28), g = r.range(105, 145), floorY = r.range(6, 18);
    const dragT = (1 - Math.exp(-age * 1.4)) / 1.4, px = startX + vx0 * dragT + Math.sin(age * 5.5 + i) * 2.4, vx = vx0 * Math.exp(-age * 1.4);
    const tHit = (-vy0 + Math.sqrt(Math.max(0, vy0 * vy0 + 2 * g * (floorY - startY)))) / g;
    let py, vy, bounced = false;
    if (age < tHit) { py = startY + vy0 * age + 0.5 * g * age * age; vy = vy0 + g * age; }
    else {
      const dt = age - tHit, vBounce = -(vy0 + g * tHit) * r.range(0.36, 0.50);
      py = floorY + vBounce * dt + 0.5 * g * dt * dt; vy = vBounce + g * dt;
      if (py > floorY) { py = floorY - Math.abs(py - floorY) * 0.25; vy *= -0.25; }
      if (dt < 0.11) bounced = true;
    }
    if (px < BOUNDS[0] || px > BOUNDS[1] || py < BOUNDS[2] || py > BOUNDS[3]) continue;
    if (bounced && k > 0.15) {
      const skidDir = vx >= 0 ? 1 : -1, skidLen = clamp(Math.abs(vx) * 0.14 + 2.5, 2, 6);
      b.line(clamp(px - skidDir * skidLen, BOUNDS[0], BOUNDS[1]), floorY, px, floorY, k > 0.45 ? H[4] : H[6], BOUNDS);
    }
    b.drawVoltSpark(px, py, vx, vy, k, r.chance(0.22) ? 2.05 : r.range(0.95, 1.50), 0.55 + 0.45 * Math.sin(t * 36 + i * 2.9), SPARK_BOUNDS);
    active.push([px, py, k]);
  }
  const popSlot = Math.floor(t * 26);
  let pops = 0;
  for (let i = 0; i < active.length && pops < 3; i++) {
    for (let j = i + 1; j < active.length && pops < 3; j++) {
      const dx = active[j][0] - active[i][0], dy = active[j][1] - active[i][1], d2 = dx * dx + dy * dy;
      if (d2 > 36 && d2 < 324 && rand(S + 733, popSlot, i * 17 + j) < 0.12) {
        const pwr = Math.min(active[i][2], active[j][2]) * 0.85;
        if (pwr > 0.14) {
          b.drawCrackleArc(S + 811 + popSlot * 13 + pops * 7, active[i][0], active[i][1], active[j][0], active[j][1], pwr, BOUNDS, { thick: 0.46, forks: 0, maxDepth: 0, glow: 0.20, glowBounds: GLOW_BOUNDS });
          pops++;
        }
      }
    }
  }
  b.flushAll();
}

function renderAfterCoronaDrift(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const D = 2.4, S = ((fx?.seed ?? 73) | 0) * 23, phase = wrap(t, D) / D, fl = ckVoltLoopFlicker(phase, S);
  const BOUNDS = [-100, 100, -70, 50], GLOW_BOUNDS = [-80, 80, -52, 32];
  b.drawField(19, -80, -42, 80, 28, t, S, 0.44, [phase, fl, 0, 0]);
  loopedParticles(t, D, 28, S + 101, (r) => ({ x0: r.range(-78, 78), y0: r.range(-44, 28), vx: r.range(10, 24), ampY: r.range(2.5, 6.5), ph: r.range(0, TAU), life: r.range(1.1, 2.0), sz: r.chance(0.18) ? 2.05 : r.range(0.95, 1.45), twRate: r.int(3, 6), eMax: r.range(0.45, 0.82) }), (q, age, i) => {
    const u = age / q.life, k = Math.sin(u * Math.PI) * q.eMax;
    if (k <= 0.05) return;
    b.drawVoltSpark(q.x0 + q.vx * age, q.y0 + Math.sin(u * TAU + q.ph) * q.ampY, q.vx, 0, k, q.sz, 0.58 + 0.42 * Math.sin(u * TAU * q.twRate + i), GLOW_BOUNDS);
  });
  loopedParticles(t, D, 7, S + 211, (r, i) => {
    const x0 = r.range(-64, 48), y0 = r.range(-36, 20), ang = r.range(-0.45, 0.45), len = r.range(18, 36);
    return { x0, y0, x1: x0 + Math.cos(ang) * len, y1: y0 + Math.sin(ang) * len * 0.55, life: r.range(0.24, 0.38), seed: S + 311 + i * 37 };
  }, (q, age) => {
    const power = Math.sin((age / q.life) * Math.PI) * 0.68;
    if (power > 0.08) b.drawCrackleArc(q.seed, q.x0, q.y0, q.x1, q.y1, power, BOUNDS, { thick: 0.48, forks: 0.14, maxDepth: 1, glow: 0.24, glowBounds: GLOW_BOUNDS });
  });
  b.flushAll();
}

function renderAfterTeslaHum(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const D = 2.0, S = ((fx?.seed ?? 163) | 0) * 23, phase = wrap(t, D) / D, fl = ckVoltLoopFlicker(phase, S);
  const BOUNDS = [-62, 62, -108, 32], GLOW_BOUNDS = [-42, 42, -84, 16];
  b.drawGroundArcPool(0, 4, 42, 13, (0.22 + 0.06 * Math.sin(phase * TAU * 2)) * fl);
  b.drawField(20, -34, -92, 34, 6, t, S, 0.48, [phase, fl, 0, 0]);
  loopedParticles(t, D, 9, S + 211, (r, i) => ({ life: r.range(0.34, 0.56), ang0: r.range(0, TAU), angSpan: r.sign() * r.range(1.15, 1.85), y0: -r.range(10, 74), dy: r.range(-24, 18), rad: r.range(16, 34), seed: S + 317 + i * 53 }), (q, age) => {
    const u = age / q.life, env = Math.sin(u * Math.PI);
    if (env <= 0.12) return;
    const a0 = q.ang0 + u * 0.65, a1 = a0 + q.angSpan;
    const tree = makeBoltTree(q.seed, Math.cos(a0) * q.rad, q.y0 + Math.sin(a0) * q.rad * 0.26, Math.cos(a1) * q.rad, q.y0 + q.dy + Math.sin(a1) * q.rad * 0.26, { jag: 0.26, forks: 0.28, maxDepth: 1, segLen: 3.6 });
    b.inkBoltTree(writheBoltTree(tree, u, 1.8, 5.0, 2.0, true, true), env * 0.78 * fl, { thick: 0.52, bounds: BOUNDS, glowBounds: GLOW_BOUNDS, glow: 0.24 });
  });
  loopedParticles(t, D, 22, S + 601, (r) => ({ life: r.range(0.75, 1.35), ang0: r.range(0, TAU), angSpd: r.sign() * r.range(1.4, 3.2), rad0: r.range(12, 36), radDrift: r.range(-6, 8), y0: -r.range(0, 24), rise: r.range(48, 86), sz: r.chance(0.26) ? 2.0 : r.range(1.0, 1.45), twFreq: r.int(4, 9) }), (q, age, i) => {
    const u = age / q.life, env = smooth(0, 0.15, u) * (1 - smooth(0.68, 1.0, u));
    if (env <= 0.04) return;
    const ang = q.ang0 + q.angSpd * age, rad = q.rad0 + q.radDrift * u;
    b.drawVoltSpark(Math.cos(ang) * rad, q.y0 - q.rise * u + Math.sin(ang) * rad * 0.22, -Math.sin(ang) * rad * q.angSpd, -q.rise / q.life, env * 0.88, q.sz, 0.45 + 0.55 * Math.sin(u * TAU * q.twFreq + i * 2.1), BOUNDS);
  });
  b.flushAll();
}

function renderStaticMotes(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const D = 4.0, S = ((fx?.seed ?? 61) | 0) * 31, phase = wrap(t, D) / D, WIND = 12, fl = ckVoltLoopFlicker(phase, S);
  const BOUNDS = [-108, 108, -64, 64], GLOW_BOUNDS = [-86, 86, -46, 46];
  b.glow(0, 12, 46, b.ramp.glowDeep, 0.16 * fl);
  loopedParticles(t, D, 28, S + 101, (r) => ({ x0: r.range(-102, 102), y0: r.range(-48, 56), vx: WIND * r.range(0.35, 0.75) + r.range(-4, 4), vy: -r.range(6, 14), ampX: r.range(3, 8), freq: r.range(1.4, 2.8), ph: r.range(0, TAU), life: r.range(2.2, 3.6) }), (q, age) => {
    const u = age / q.life, env = smooth(0, 0.18, u) * (1 - smooth(0.72, 1, u));
    if (env <= 0.02) return;
    const px = q.x0 + q.vx * age + Math.sin(age * q.freq + q.ph) * q.ampX, py = q.y0 + q.vy * age;
    const pulse = 0.50 + 0.50 * Math.sin(age * 6.5 + q.ph);
    b.px(px, py, pulse > 0.70 ? H[3] : H[5], BOUNDS);
    b.glow(px, py, 5.5, H[4], 0.28 * env * pulse);
  });
  loopedParticles(t, D, 36, S + 211, (r) => ({ x0: r.range(-102, 102), y0: r.range(-44, 58), vx: WIND * r.range(0.65, 1.2) + r.range(-7, 7), vy: -r.range(11, 22), ampX: r.range(4, 10), ampY: r.range(1.5, 4), freq: r.range(1.8, 3.8), ph: r.range(0, TAU), hotBias: r.range(0.40, 0.94), size: r.range(1.0, 1.55), life: r.range(1.8, 3.2) }), (q, age) => {
    const u = age / q.life, env = smooth(0, 0.15, u) * (1 - smooth(0.68, 1, u));
    if (env <= 0.02) return;
    const buzz = 0.50 + 0.50 * Math.sin(age * 11.5 + q.ph);
    b.drawVoltSpark(q.x0 + q.vx * age + Math.sin(age * q.freq + q.ph) * q.ampX, q.y0 + q.vy * age + Math.cos(age * q.freq * 0.75 + q.ph) * q.ampY, q.vx * 0.65, q.vy * 0.65, clamp(q.hotBias * env * (0.72 + 0.38 * buzz), 0, 1), q.size, buzz, BOUNDS);
  });
  loopedParticles(t, D, 12, S + 443, (r) => {
    const cx = r.range(-82, 82), cy = r.range(-42, 44), ang = r.range(0, TAU), len = r.range(10, 22);
    return { x0: cx - Math.cos(ang) * len * 0.5, y0: cy - Math.sin(ang) * len * 0.5, x1: cx + Math.cos(ang) * len * 0.5, y1: cy + Math.sin(ang) * len * 0.5, vx: WIND * 0.5, vy: -r.range(6, 14), life: r.range(0.18, 0.34), arcSeed: r.int(1, 9999) };
  }, (q, age) => {
    const env = Math.sin((age / q.life) * Math.PI);
    if (env > 0.12) b.drawCrackleArc(S + q.arcSeed, q.x0 + q.vx * age, q.y0 + q.vy * age, q.x1 + q.vx * age, q.y1 + q.vy * age, env * 0.85, BOUNDS, { thick: 0.52, forks: 0.22, jag: 0.32, glow: 0.28, glowBounds: GLOW_BOUNDS });
  });
  loopedParticles(t, D, 14, S + 353, (r) => ({ x0: r.range(-94, 94), y0: r.range(-36, 52), vx: WIND * r.range(1.0, 1.55) + r.range(-9, 9), vy: -r.range(16, 32), ampX: r.range(5, 14), freq: r.range(2.2, 4.2), ph: r.range(0, TAU), size: r.chance(0.45) ? 2.1 : 1.5, life: r.range(1.6, 2.8) }), (q, age) => {
    const u = age / q.life, env = smooth(0, 0.14, u) * (1 - smooth(0.66, 1, u));
    if (env <= 0.02) return;
    const px = q.x0 + q.vx * age + Math.sin(age * q.freq + q.ph) * q.ampX, py = q.y0 + q.vy * age, flare = 0.55 + 0.45 * Math.sin(age * 16.0 + q.ph);
    b.drawVoltSpark(px, py, q.vx, q.vy, clamp((0.68 + 0.32 * flare) * env, 0, 1), q.size, flare, BOUNDS);
    b.glow(px, py, 9.5, b.ramp.glowMid, 0.30 * env * flare);
  });
  b.flushAll();
}

function renderIonUpdraft(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const D = 3.0, S = ((fx?.seed ?? 67) | 0) * 37, phase = wrap(t, D) / D, SPREAD = 34, HMAX = 126, fl = ckVoltLoopFlicker(phase, S);
  const BOUNDS = [-72, 72, -140, 20], GLOW_BOUNDS = [-52, 52, -120, 8];
  b.drawGroundArcPool(0, 2, SPREAD * 1.35, SPREAD * 0.44, 0.50 * fl);
  b.glow(0, -14, 34, b.ramp.glowMid, 0.26 * fl);
  loopedParticles(t, D, 12, S + 149, (r) => ({ ang0: r.range(0, TAU), r0: r.range(3, SPREAD * 0.72), spin: r.sign() * r.range(1.6, 3.2), vy: -r.range(38, 68), len: r.range(10, 20), tilt: r.range(-5, 5), life: r.range(0.32, 0.62), arcSeed: r.int(1, 9999) }), (q, age) => {
    const u = age / q.life, env = Math.sin(u * Math.PI);
    if (env <= 0.12) return;
    const ang = q.ang0 + age * q.spin, rad = q.r0 * (1 + u * 0.42), bx = Math.cos(ang) * rad, by = Math.sin(ang) * rad * 0.34 + q.vy * age;
    b.drawCrackleArc(S + q.arcSeed, bx, by, bx + q.tilt, by - q.len * (0.65 + 0.35 * env), env * 0.88, BOUNDS, { thick: 0.54, forks: 0.24, jag: 0.30, glow: 0.30, glowBounds: GLOW_BOUNDS });
  });
  loopedParticles(t, D, 48, S + 281, (r) => ({ ang0: r.range(0, TAU), r0: r.range(4, SPREAD * 0.80), r1: r.range(SPREAD * 0.68, SPREAD * 1.55), spin: r.sign() * r.range(1.6, 3.8), rise: r.range(HMAX * 0.56, HMAX * 1.02), wobA: r.range(1.5, 4.8), wobF: r.range(3.5, 7.5), ph: r.range(0, TAU), size: r.chance(0.24) ? 2.1 : r.range(1.0, 1.55), life: r.range(1.3, 2.4) }), (q, age) => {
    const u = age / q.life, env = smooth(0, 0.12, u) * (1 - smooth(0.68, 1, u));
    if (env <= 0.02) return;
    const ang = q.ang0 + age * q.spin, rad = lerp(q.r0, q.r1, ease.outQuad(u)), tw = 0.55 + 0.45 * Math.sin(age * 22 + q.ph);
    b.drawVoltSpark(Math.cos(ang) * rad + Math.sin(age * q.wobF + q.ph) * q.wobA, Math.sin(ang) * rad * 0.32 - q.rise * ease.outSine(u), -Math.sin(ang) * rad * q.spin * 0.5, -(q.rise / q.life) * 0.5, clamp((1 - u * 0.58) * env * (0.8 + 0.28 * tw), 0, 1), q.size, tw, BOUNDS);
  });
  b.flushAll();
}

function renderVoltAfterglow(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const D = 3.6, S = ((fx?.seed ?? 73) | 0) * 29, phase = wrap(t, D) / D, pa = phase * TAU, RAD = 74, fl = ckVoltLoopFlicker(phase, S);
  const BOUNDS = [-102, 102, -54, 32], GLOW_BOUNDS = [-84, 84, -38, 18];
  const breath = 0.78 + 0.22 * Math.sin(pa * 2) + 0.08 * Math.sin(pa * 3 + 1.1);
  b.drawGroundArcPool(0, 0, RAD * 1.04, RAD * 0.38, 0.56 * breath * fl);
  const cracks = makeLichtenbergCracks(S, 11, RAD * 0.42, RAD * 0.96);
  b.drawLichtenbergCracks(cracks, Infinity, clamp(0.86 * breath * fl, 0.2, 1.05), phase * 2, BOUNDS);
  b.drawCruciblePool(breath, fl);
  loopedParticles(t, D, 10, S + 313, (r, idx) => ({ crackIdx: idx % cracks.length, life: r.range(0.28, 0.52), arcSeed: r.int(1, 9999) }), (q, age) => {
    const c = cracks[q.crackIdx];
    if (!c || c.pts.length < 5) return;
    const u = age / q.life, env = Math.sin(u * Math.PI);
    if (env <= 0.14) return;
    const headIdx = Math.min(c.pts.length - 1, Math.max(2, Math.floor(u * (c.pts.length - 1)))), tailIdx = Math.max(0, headIdx - 4);
    b.drawCrackleArc(S + q.arcSeed, c.pts[tailIdx][0], c.pts[tailIdx][1] - 2, c.pts[headIdx][0], c.pts[headIdx][1] - 2, env * 0.92, BOUNDS, { thick: 0.56, forks: 0.18, jag: 0.26, glow: 0.34, glowBounds: GLOW_BOUNDS });
  });
  loopedParticles(t, D, 28, S + 419, (r) => {
    const ang = r.range(0, TAU), distR = r.range(4, RAD * 0.82);
    return { x0: Math.cos(ang) * distR, y0: Math.sin(ang) * distR * 0.36, vx: r.range(-12, 12), vy: -r.range(20, 46), ampX: r.range(2, 6), freq: r.range(3.0, 6.5), ph: r.range(0, TAU), size: r.chance(0.26) ? 2.1 : r.range(1.0, 1.5), life: r.range(0.75, 1.55) };
  }, (q, age) => {
    const u = age / q.life, env = smooth(0, 0.10, u) * (1 - smooth(0.65, 1, u));
    if (env <= 0.02) return;
    b.drawVoltSpark(q.x0 + q.vx * age + Math.sin(age * q.freq + q.ph) * q.ampX, q.y0 + q.vy * age, q.vx * 0.5, q.vy * 0.5, clamp((1 - u * 0.52) * env, 0, 1), q.size, 0.58 + 0.42 * Math.sin(age * 24 + q.ph), BOUNDS);
  });
  b.flushAll();
}

function renderStormSparks(st, passes, fx, t, cam) {
  const b = midBatch(st, passes, fx, cam);
  const { H } = b.ramp;
  const D = 4.0, S = ((fx?.seed ?? 79) | 0) * 41, phase = wrap(t, D) / D, WIND = -42, fl = ckVoltLoopFlicker(phase, S);
  const BOUNDS = [-108, 108, -64, 64], GLOW_BOUNDS = [-86, 86, -46, 46];
  const gust = 0.5 + 0.5 * Math.sin(phase * TAU * 2 + 0.5);
  b.glow(52, -24, 44, b.ramp.glowDeep, (0.14 + 0.12 * gust) * fl);
  loopedParticles(t, D, 28, S + 113, (r) => ({ x0: r.range(-78, 122), y0: r.range(-64, 34), vx: WIND * r.range(0.55, 0.90), vy: r.range(24, 44), len: r.range(4, 9), ph: r.range(0, TAU), life: r.range(1.4, 2.5) }), (q, age) => {
    const u = age / q.life, env = smooth(0, 0.12, u) * (1 - smooth(0.75, 1, u));
    if (env <= 0.02) return;
    const px = q.x0 + q.vx * age, py = q.y0 + q.vy * age;
    if (px < BOUNDS[0] + 6 || px > BOUNDS[1] - 6 || py < BOUNDS[2] + 6 || py > BOUNDS[3] - 6) return;
    const sp = Math.hypot(q.vx, q.vy) || 1, charge = 0.5 + 0.5 * Math.sin(age * 9.0 + q.ph) * (0.65 + 0.35 * gust);
    b.line(px - (q.vx / sp) * q.len, py - (q.vy / sp) * q.len, px, py, charge > 0.72 ? H[4] : H[6], BOUNDS);
    if (charge > 0.76) b.glow(px, py, 5.0, H[4], 0.24 * env * charge);
  });
  loopedParticles(t, D, 32, S + 257, (r) => ({ x0: r.range(-66, 124), y0: r.range(-64, 28), vx: WIND * r.range(0.95, 1.48), vy: r.range(18, 36), ampY: r.range(2.5, 7.0), freq: r.range(2.8, 5.2), ph: r.range(0, TAU), size: r.range(1.1, 1.65), life: r.range(1.4, 2.5) }), (q, age) => {
    const u = age / q.life, env = smooth(0, 0.12, u) * (1 - smooth(0.70, 1, u));
    if (env <= 0.02) return;
    const flare = clamp(0.45 + 0.55 * (0.5 + 0.5 * Math.sin(age * 12.0 + q.ph)) * (0.7 + 0.45 * gust), 0, 1);
    b.drawVoltSpark(q.x0 + q.vx * age, q.y0 + q.vy * age + Math.sin(age * q.freq + q.ph) * q.ampY, q.vx, q.vy, clamp(flare * env * 1.12, 0, 1), q.size, flare, BOUNDS);
  });
  loopedParticles(t, D, 6, S + 509, (r) => {
    const x0 = r.range(-82, 54), y0 = r.range(-54, -22), dx = r.range(28, 56) * -1, dy = r.range(-10, 14);
    return { x0, y0, x1: clamp(x0 + dx, -98, 98), y1: clamp(y0 + dy, -58, -10), life: r.range(0.20, 0.36), arcSeed: r.int(1, 9999) };
  }, (q, age) => {
    const u = age / q.life, env = Math.sin(u * Math.PI) * (0.55 + 0.45 * Math.sin(u * Math.PI * 5));
    if (env > 0.16) b.drawCrackleArc(S + q.arcSeed, q.x0, q.y0, q.x1, q.y1, env * 0.90, BOUNDS, { thick: 0.62, forks: 0.36, jag: 0.24, glow: 0.34, glowBounds: GLOW_BOUNDS });
  });
  loopedParticles(t, D, 14, S + 397, (r) => ({ x0: r.range(-56, 118), y0: r.range(-62, 22), vx: WIND * r.range(1.25, 1.75), vy: r.range(24, 42), ph: r.range(0, TAU), life: r.range(1.1, 2.0) }), (q, age) => {
    const u = age / q.life, env = smooth(0, 0.12, u) * (1 - smooth(0.68, 1, u));
    if (env <= 0.02) return;
    const flare = 0.55 + 0.45 * Math.sin(age * 18 + q.ph);
    b.drawVoltSpark(q.x0 + q.vx * age, q.y0 + q.vy * age + Math.sin(age * 4.5 + q.ph) * 4.5, q.vx, q.vy, clamp((0.68 + 0.32 * flare) * env, 0, 1), 2.1, flare, BOUNDS);
  });
  b.flushAll();
}

const GA_NODES = [[-56, -12, 10, 22, 0.82, 11], [44, -15, 9, 20, 0.78, 29], [-8, -4, 14, 30, 1.00, 47], [-70, 6, 11, 24, 0.94, 71], [60, 7, 12, 26, 0.96, 97]];
const GA_BRIDGES = [[0, 2], [1, 2], [3, 2], [4, 2], [0, 3], [1, 4]];

function renderGroundArcs(st, passes, fx, t, cam) {
  const b = footBatch(st, passes, fx, cam);
  const D = 2.6, S = ((fx?.seed ?? 83) | 0) * 23, phase = wrap(t, D) / D, pa = phase * TAU;
  const BOUNDS = [-104, 104, -76, 22], GLOW_BOUNDS = [-84, 84, -56, 10];
  for (let i = 0; i < 5; i++) {
    const [cx, cy, hw, , ds, soff] = GA_NODES[i];
    b.drawGroundArcPool(cx, cy + 2, hw * 2.35, hw * 0.80, 0.44 * ds * ckVoltLoopFlicker(phase, S + soff));
  }
  for (let i = 0; i < 5; i++) {
    const [cx, cy, hw, mh, ds, soff] = GA_NODES[i];
    const localFl = ckVoltLoopFlicker(phase, S + soff), pSeed = S + soff * 7;
    const liveH = mh * (0.84 + 0.20 * Math.sin(pa * 2 + soff) + 0.08 * Math.cos(pa * 3 - i));
    b.drawField(25, Math.max(-100, Math.floor(cx - hw * 1.8)), Math.max(-72, Math.floor(cy - liveH - 8)), Math.min(100, Math.ceil(cx + hw * 1.8)), Math.min(20, Math.ceil(cy + 5)), t, pSeed, 0.62, [cx, cy, hw, liveH], [phase, ds, localFl, soff]);
    b.glow(cx, cy - liveH * 0.30, hw * 2.0, b.ramp.glowMid, 0.36 * ds * localFl);
  }
  loopedParticles(t, D, 12, S + 311, (r, idx) => {
    const [aIdx, bIdx] = GA_BRIDGES[idx % 6];
    return { a: GA_NODES[aIdx], b: GA_NODES[bIdx], bow: -r.range(6, 15), life: r.range(0.22, 0.44), arcSeed: r.int(1, 9999) };
  }, (q, age) => {
    const env = Math.sin((age / q.life) * Math.PI);
    if (env > 0.14) b.drawCrackleArc(S + q.arcSeed, q.a[0], q.a[1] - 4, q.b[0], q.b[1] - 4, env * 0.92, BOUNDS, { thick: 0.62, forks: 0.24, jag: 0.28, bow: q.bow, glow: 0.34, glowBounds: GLOW_BOUNDS });
  });
  loopedParticles(t, D, 10, S + 467, (r, idx) => {
    const node = GA_NODES[idx % 5];
    return { x0: node[0] + r.range(-node[2] * 0.6, node[2] * 0.6), y0: node[1] - 3, dx: r.range(-10, 10), h: r.range(16, 30), life: r.range(0.18, 0.34), arcSeed: r.int(1, 9999) };
  }, (q, age) => {
    const env = Math.sin((age / q.life) * Math.PI);
    if (env > 0.14) b.drawCrackleArc(S + q.arcSeed, q.x0, q.y0, q.x0 + q.dx, q.y0 - q.h * (0.6 + 0.4 * env), env * 0.85, BOUNDS, { thick: 0.52, forks: 0.22, jag: 0.30, glow: 0.28, glowBounds: GLOW_BOUNDS });
  });
  loopedParticles(t, D, 34, S + 563, (r, idx) => {
    const node = GA_NODES[idx % 5];
    return { x0: node[0] + r.range(-node[2] * 1.1, node[2] * 1.1), y0: node[1] - r.range(2, node[3] * 0.65), vx: r.range(-9, 11), vy: -r.range(22, 46), ampX: r.range(2.5, 7.0), freq: r.range(2.6, 5.2), ph: r.range(0, TAU), size: r.chance(0.22) ? 2.0 : r.range(1.0, 1.5), life: r.range(1.0, 1.9) };
  }, (q, age) => {
    const u = age / q.life, env = smooth(0, 0.12, u) * (1 - smooth(0.68, 1, u));
    if (env <= 0.02) return;
    b.drawVoltSpark(q.x0 + q.vx * age + Math.sin(age * q.freq + q.ph) * q.ampX, q.y0 + q.vy * age, q.vx * 0.5, q.vy * 0.5, clamp((1 - u * 0.5) * env, 0, 1), q.size, 0.56 + 0.44 * Math.sin(age * 24 + q.ph), BOUNDS);
  });
  b.flushAll();
}

// ============================================================================
// Synced Lightning Atmospheric Lighting & Registration (ALL 33 Effects!)
// ============================================================================
function makeVoltLighting(dur, peaks, yOff = -28, floorMax = 0.58, isHit = false, side = 'enemy') {
  return (fx, t) => {
    if (t < 0 || t >= dur) return null;
    const L = resolveUnitLayout(fx, null);
    let flash = 0;
    for (const [pt, w, amp] of peaks) flash = Math.max(flash, Math.exp(-Math.pow((t - pt) / w, 2)) * amp);
    const env = smooth(0, Math.min(0.10, dur * 0.12), t) * (1 - smooth(dur * 0.72, dur, t));
    const power = clamp(env * 0.52 + flash * 0.62, 0, 1);
    const rgb = [0.35, 0.78, 1.0];
    return {
      mood: !isHit && floorMax >= 0.54 ? { tint: [0.16, 0.34, 0.62], dimBoost: 0.28, side, strength: clamp(env * 0.54, 0, 0.56), skyFlash: flash * 0.22 } : null,
      floorLights: [{ x: L.tx, y: L.ty + 4, radius: isHit ? 0.20 : 0.34, r: rgb[0], g: rgb[1], b: rgb[2], power: power * floorMax }],
      elementLight: { element: 'Lightning', rgb, intensity: power * 0.80, heat: power * 0.80, x: L.tx, y: L.ty + yOff, radius: isHit ? 0.22 : 0.34, floor: power * floorMax, dim: 0, flash: flash * 0.22 },
      bloomBoost: 0.94 + flash * 0.18,
    };
  };
}

export function registerLightningHybridVfx(register) {
  const bloomOpts = {
    pureGpu: true,
    brightThresh: 1.44,
    bloomTight: 0.68,
    bloomMed: 0.54,
    bloomWide: 0.44,
    exposure: 1.0,
  };

  const specs = [
    // Combat Spells, Buffs & Debuffs (17)
    ['sky-judgment', 3.20, renderSkyJudgment, [[0.52, 0.08, 1.0], [0.86, 0.08, 0.88], [1.20, 0.10, 0.78]], -56, 0.68, false, 'enemy'],
    ['spark-jolt-arc', 1.30, renderSparkJoltArc, [[0.18, 0.06, 0.95], [0.46, 0.07, 0.88]], -34, 0.56, false, 'enemy'],
    ['thundara-strike', 1.65, renderThundaraStrike, [[0.26, 0.07, 1.0], [0.56, 0.07, 0.92]], -44, 0.62, false, 'enemy'],
    ['thundara-burst', 2.05, renderThundaraBurst, [[0.30, 0.07, 0.96], [0.62, 0.08, 1.0], [0.88, 0.08, 0.95]], -48, 0.68, false, 'enemy'],
    ['tempest-spear', 2.90, renderTempestSpear, [[0.46, 0.08, 1.0], [0.86, 0.08, 0.88], [1.20, 0.09, 0.82]], -48, 0.66, false, 'enemy'],
    ['storm-cage', 2.80, renderStormCage, [[0.48, 0.10, 0.70], [1.65, 0.10, 1.0]], -44, 0.68, false, 'enemy'],
    ['arc-whip', 1.90, renderArcWhip, [[0.37, 0.08, 0.95], [0.89, 0.09, 0.88]], -24, 0.54, false, 'enemy'],
    ['fulgur-nova', 2.50, renderFulgurNova, [[0.56, 0.08, 1.0], [1.00, 0.08, 0.86]], -26, 0.66, false, 'enemy'],
    ['rail-surge', 2.20, renderRailSurge, [[0.45, 0.08, 1.0], [0.95, 0.10, 0.88]], -24, 0.60, false, 'enemy'],
    ['volt-orb', 1.60, renderVoltOrb, [[0.80, 0.60, 0.72]], -24, 0.44, false, 'enemy'],
    ['chain-surge', 2.20, renderChainSurge, [[0.36, 0.09, 1.0], [1.0, 0.55, 0.70]], -24, 0.56, false, 'enemy'],
    ['thunder-ring', 1.80, renderThunderRing, [[0.25, 0.08, 1.0], [0.80, 0.42, 0.62]], -16, 0.64, false, 'enemy'],
    ['overcharge-buff', 1.45, renderOverchargeBuff, [[0.52, 0.14, 0.88]], -34, 0.46, false, 'ally'],
    ['buff-overcharge', 1.60, renderBuffOvercharge, [[0.80, 0.55, 0.42]], -22, 0.28, true, 'ally'],
    ['debuff-shock', 1.50, renderDebuffShock, [[0.75, 0.50, 0.45]], -22, 0.28, true, 'enemy'],
    ['chain-lightning-cast', 0.62, renderChainLightningCast, [[0.30, 0.07, 0.92]], -24, 0.40, true, 'ally'],
    ['ck-bench-volt-judgment', 1.75, renderBenchVoltJudgment, [[0.26, 0.07, 1.0], [0.50, 0.07, 0.90], [0.74, 0.08, 0.80]], -44, 0.66, false, 'enemy'],
    // On-Hit Bursts (6)
    ['hit-arc-snap', 0.58, renderHitArcSnap, [[0.03, 0.05, 0.95]], 0, 0.40, true, 'enemy'],
    ['hit-plasma-pop', 0.64, renderHitPlasmaPop, [[0.03, 0.05, 0.95]], 0, 0.40, true, 'enemy'],
    ['hit-fork-lash', 0.56, renderHitForkLash, [[0.03, 0.05, 0.92]], 0, 0.38, true, 'enemy'],
    ['hit-volt-shatter', 0.68, renderHitVoltShatter, [[0.03, 0.05, 0.94]], 0, 0.40, true, 'enemy'],
    ['hit-ground-jolt', 0.62, renderHitGroundJolt, [[0.03, 0.05, 0.94]], 0, 0.40, true, 'enemy'],
    ['spark-burst', 0.85, renderSparkBurst, [[0.03, 0.06, 0.96]], 0, 0.42, true, 'enemy'],
    // Ambient & After-Effects (10)
    ['after-channel-fade', 2.20, renderAfterChannelFade, [[0.35, 0.65, 0.48]], -40, 0.36, true, 'enemy'],
    ['after-scorch-veins', 2.40, renderAfterScorchVeins, [[0.24, 0.24, 0.42], [1.04, 0.24, 0.36]], -4, 0.36, true, 'enemy'],
    ['after-spark-settle', 2.10, renderAfterSparkSettle, [[0.45, 0.55, 0.34]], -16, 0.28, true, 'enemy'],
    ['after-corona-drift', 2.40, renderAfterCoronaDrift, [[1.20, 0.90, 0.32]], -20, 0.26, true, 'enemy'],
    ['after-tesla-hum', 2.00, renderAfterTeslaHum, [[1.00, 0.75, 0.36]], -26, 0.30, true, 'enemy'],
    ['static-motes', 4.00, renderStaticMotes, [[2.00, 1.50, 0.26]], -18, 0.22, true, 'enemy'],
    ['ion-updraft', 3.00, renderIonUpdraft, [[1.50, 1.20, 0.38]], -28, 0.34, true, 'enemy'],
    ['volt-afterglow', 3.60, renderVoltAfterglow, [[1.80, 1.40, 0.44]], -4, 0.38, true, 'enemy'],
    ['storm-sparks', 4.00, renderStormSparks, [[2.00, 1.50, 0.30]], -18, 0.24, true, 'enemy'],
    ['ground-arcs', 2.60, renderGroundArcs, [[1.30, 1.00, 0.44]], -12, 0.36, true, 'enemy'],
  ];

  for (const [id, dur, fn, peaks, yOff, floorMax, isHit, side] of specs) {
    register(id, {
      duration: dur,
      side,
      ...bloomOpts,
      renderBack: null,
      renderFront: (ctx, layout, t) => fn(ctx.st, ctx.passes, layout.fx, t, layout.cam),
      getLighting: makeVoltLighting(dur, peaks, yOff, floorMax, isHit, side),
    });
  }
}
