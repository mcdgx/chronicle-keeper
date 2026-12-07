// Pure-GPU 1:1 WebGL2 Weapon & Physical Melee VFX Engine for Chronicle Keeper & Studio
// Exact mathematical GPU port of CK_WEAPON_LIB, CK_MELEE_LIB, sword-slash, and double-slash (20 FX):
//   Weapon Skills (8):
//     ck-crescent-cleave, ck-cross-rend, ck-piercing-lance, ck-whirlwind-reap,
//     ck-heavy-sunder, armor-break-sunder, power-break-rend, ck-sword-aura
//   Physical Melee Strikes (10):
//     ck-sword-cleave, ck-claw-rend, ck-blunt-crush, ck-dagger-flurry, ck-spear-pierce,
//     ck-staff-strike, ck-bow-shot, ck-axe-cleave, ck-whip-lash, ck-fist-combo
//   Universal Enemy & Basic Slashes (2 — powers 37+ enemy moves!):
//     sword-slash, double-slash

import {
  TAU, clamp, lerp, wrap, seg, smooth, ease, rng, noise1,
  hexToRgb01, mixRgb, invAcesRgb, scaleRgb, packRgbArray,
  resolveUnitLayout, GLSL_NOISE_CORE, BOX_VS, GpuDraw2D,
} from './vfx-gpu-core.js';

// ============================================================================
// Calibrated Weapon & Melee Palettes (Inverse-ACES Rich Chromatic + Crisp HDR Razor Lip)
// ============================================================================
const PAL_HEX = {
  weapon: ['#1d4ed8', '#2563eb', '#337cf5', '#489bff', '#68beff', '#99dcff', '#ccf0ff', '#eefaff', '#ffffff'],
  spark: ['#c93412', '#eb5817', '#ff8424', '#ffb838', '#ffe169', '#fff5b8', '#fffef8'],
  armorBreak: ['#0c3082', '#164ec2', '#2474ec', '#429cff', '#72c4ff', '#a8e0ff', '#d8f4ff', '#f0fbff', '#ffffff'],
  armorSpark: ['#184cb8', '#2c78ec', '#58b4ff', '#96d8ff', '#cef0ff', '#eefaff', '#ffffff'],
  powerBreak: ['#6c0c1c', '#9e142a', '#cc2038', '#ec3850', '#ff6274', '#ff98a4', '#ffc8d0', '#ffe8ec', '#ffffff'],
  powerSpark: ['#8e1022', '#c61e36', '#ee3c52', '#ff7082', '#ffacb6', '#ffe2e6', '#ffffff'],
  sword: ['#3864a8', '#4c7ec4', '#6699db', '#87b6ed', '#a9d0f7', '#c9e3fc', '#e2f1ff', '#f3f9ff', '#ffffff'],
  claw: ['#941b39', '#b82245', '#d93052', '#ed4c6a', '#f77289', '#ff9dab', '#ffc7d0', '#ffe8ec', '#ffffff'],
  blunt: ['#856638', '#a37f45', '#c29953', '#dbb463', '#edca78', '#f7de97', '#fceeba', '#fff7de', '#ffffff'],
  dagger: ['#1a7085', '#248ea3', '#34adc2', '#50cadb', '#7be0ed', '#a8eef7', '#d2f7fc', '#effcff', '#ffffff'],
  spear: ['#245db8', '#3076d9', '#4792ed', '#6bb0f7', '#94caff', '#bde0ff', '#dcf0ff', '#f2faff', '#ffffff'],
  staff: ['#966720', '#b88228', '#d49e35', '#e8ba4d', '#f5d26c', '#fae291', '#fcf0bd', '#fff8de', '#ffffff'],
  bow: ['#187a56', '#22996b', '#30b882', '#4fd49e', '#7ae8ba', '#a8f2d4', '#d4faec', '#f0fff9', '#ffffff'],
  axe: ['#94401f', '#b85327', '#d66b31', '#ed873e', '#f7a859', '#fcc77c', '#fde2ab', '#fff5db', '#ffffff'],
  whip: ['#5f2eb0', '#783fd1', '#9256e6', '#ae75f5', '#c596ff', '#dab8ff', '#ecd9ff', '#f8f0ff', '#ffffff'],
  fist: ['#9c521b', '#c26b23', '#de862f', '#f0a344', '#fabf64', '#fcd78a', '#fdeab8', '#fff7de', '#ffffff'],
  wind: ['#466c9e', '#5e86ba', '#7aa2d4', '#9ec0e8', '#c2dbf5', '#e0effc', '#f5faff'],
};

function calibrateHotFirst(hexList) {
  const rev = [...hexList].reverse().map(hexToRgb01);
  return rev.map((c, i) => {
    if (i === 0) return scaleRgb(c, 1.78);
    if (i === 1) return scaleRgb(c, 1.44);
    if (i === 2) return scaleRgb(invAcesRgb(c), 1.10);
    return invAcesRgb(c);
  });
}

function buildWeaponRampCal(palKey, sparkKey = 'spark') {
  const hexMain = Array.isArray(palKey) ? palKey : PAL_HEX[palKey];
  const hexSpark = Array.isArray(sparkKey) ? sparkKey : PAL_HEX[sparkKey];
  const rawMain = [...hexMain].reverse().map(hexToRgb01);
  const rawSpark = [...hexSpark].reverse().map(hexToRgb01);
  const H = calibrateHotFirst(hexMain);
  const SH = calibrateHotFirst(hexSpark);
  return {
    H,
    hFlat: packRgbArray(H),
    SH,
    glowHot: scaleRgb(mixRgb(rawMain[2], rawMain[3], 0.55), 1.45),
    glowMid: scaleRgb(mixRgb(rawMain[4], rawMain[5], 0.50), 1.38),
    glowDeep: scaleRgb(mixRgb(rawMain[6], rawMain[7] ?? rawMain[6], 0.45), 1.28),
    sparkGlow: scaleRgb(mixRgb(rawSpark[2], rawSpark[3], 0.50), 1.42),
  };
}

function buildMeleeKitCal(palKey) {
  const hexMain = Array.isArray(palKey) ? palKey : PAL_HEX[palKey];
  const raw = [...hexMain].reverse().map(hexToRgb01);
  const H = calibrateHotFirst(hexMain);
  const padded9 = H.length >= 9 ? H.slice(0, 9) : [...H, ...Array(9 - H.length).fill(H[H.length - 1])];
  return {
    H,
    hFlat: packRgbArray(padded9),
    glowHot: scaleRgb(mixRgb(raw[1], raw[2], 0.5), 1.45),
    glowMid: scaleRgb(mixRgb(raw[3], raw[4], 0.5), 1.35),
    glowDeep: scaleRgb(mixRgb(raw[5], raw[6] ?? raw[5], 0.5), 1.25),
  };
}

const RAMPS = {
  weapon: buildWeaponRampCal('weapon', 'spark'),
  armorBreak: buildWeaponRampCal('armorBreak', 'armorSpark'),
  powerBreak: buildWeaponRampCal('powerBreak', 'powerSpark'),
};

const KITS = {
  sword: buildMeleeKitCal('sword'),
  claw: buildMeleeKitCal('claw'),
  blunt: buildMeleeKitCal('blunt'),
  dagger: buildMeleeKitCal('dagger'),
  spear: buildMeleeKitCal('spear'),
  staff: buildMeleeKitCal('staff'),
  bow: buildMeleeKitCal('bow'),
  axe: buildMeleeKitCal('axe'),
  whip: buildMeleeKitCal('whip'),
  fist: buildMeleeKitCal('fist'),
  wind: buildMeleeKitCal('wind'),
};

// Calibrated palette for sword-slash & double-slash (0..11)
const SLASH_COLS = (() => {
  const h = (s, k = 0) => {
    const c = hexToRgb01(s);
    return k > 0 ? scaleRgb(c, k) : invAcesRgb(c);
  };
  const C = {
    CORE: h('#ffffff', 1.78),
    ICY: h('#d8f2ff', 1.36),
    STEEL: h('#6fa4db', 0),
    STEEL_MID: h('#456fa8', 0),
    INDIGO: h('#243256', 0),
    INDIGO_DEEP: h('#161d36', 0),
    GILD_CREAM: h('#fff6bc', 1.46),
    GILD_GOLD: h('#ffe498', 1.28),
    GILD_AMBER: h('#ff9d3b', 1.15),
    GOLD_HOT: h('#fffee8', 1.65),
    AMBER: h('#ffd868', 1.28),
    ORANGE: h('#ff8a28', 1.15),
    STEEL_WHITE: h('#dcf4ff', 1.40),
  };
  const arr = [C.CORE, C.ICY, C.STEEL, C.STEEL_MID, C.INDIGO, C.INDIGO_DEEP, C.GILD_CREAM, C.GILD_GOLD, C.GILD_AMBER];
  return { C, flat9: packRgbArray(arr) };
})();

function ckShimmer(t, seed = 1) {
  return 0.94 + 0.05 * Math.sin(t * 17.3 + seed * 1.9) + 0.04 * Math.sin(t * 27.1 + seed * 3.7) + 0.03 * noise1(t * 11.2, seed + 23);
}
function ckLoopShimmer(phase, seed = 1) {
  const a = phase * TAU;
  return 0.94 + 0.05 * Math.sin(a * 4 + seed * 1.9) + 0.04 * Math.sin(a * 7 + seed * 3.7) + 0.03 * Math.sin(a * 2 + seed * 0.7);
}
function bladeToRampIndex(val) {
  if (val >= 0.98) return 0;
  if (val >= 0.90) return 1;
  if (val >= 0.80) return 2;
  if (val >= 0.67) return 3;
  if (val >= 0.53) return 4;
  if (val >= 0.39) return 5;
  if (val >= 0.26) return 6;
  if (val >= 0.15) return 7;
  return 8;
}
function rampIdx9(val) {
  if (val >= 0.96) return 0;
  if (val >= 0.87) return 1;
  if (val >= 0.76) return 2;
  if (val >= 0.63) return 3;
  if (val >= 0.50) return 4;
  if (val >= 0.37) return 5;
  if (val >= 0.25) return 6;
  if (val >= 0.14) return 7;
  return 8;
}
function pointOnArc(cx, cy, R, sy, rot, a) {
  const lx = Math.cos(a) * R, ly = Math.sin(a) * R * sy;
  const c = Math.cos(rot), s = Math.sin(rot);
  return [cx + lx * c - ly * s, cy + lx * s + ly * c];
}
function tangentOnArc(R, sy, rot, a, dir = 1) {
  const tlx = -Math.sin(a) * R * dir, tly = Math.cos(a) * R * sy * dir;
  const c = Math.cos(rot), s = Math.sin(rot);
  const tx = tlx * c - tly * s, ty = tlx * s + tly * c;
  const len = Math.hypot(tx, ty) || 1;
  return [tx / len, ty / len];
}
function makeGroundScars(seed, count = 7, minLen = 20, maxLen = 52) {
  const R = rng(seed, 521);
  const scars = [];
  const addBranch = (x, y, a, len, t0, wide) => {
    const pts = [[x, y]];
    for (let d = 0; d < len; d += 2.4) {
      a += R.range(-0.34, 0.34);
      x += Math.cos(a) * 2.4;
      y += Math.sin(a) * 0.90;
      pts.push([x, y]);
    }
    scars.push({ pts, t0, grow: R.range(0.10, 0.22), wide });
    return pts;
  };
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + R.range(-0.26, 0.26);
    const pts = addBranch(R.range(-2, 2), R.range(-0.8, 0.8), a, R.range(minLen, maxLen), R.range(0, 0.08), true);
    if (pts.length > 6) {
      const j = R.int(2, pts.length - 3);
      addBranch(pts[j][0], pts[j][1], a + R.sign() * R.range(0.45, 0.88), R.range(8, 18), 0.08 + R.range(0, 0.09), false);
    }
  }
  return scars;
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

// ============================================================================
// Shared GLSL Weapon & Melee Shaders
// ============================================================================
const GLSL_WEAPON_COMMON = `
${GLSL_NOISE_CORE}
float bladeTurbulence(float x, float y, float t, int seed, float freq, float speedX, float speedY) {
  float sx = (x - t * speedX) * freq;
  float sy = (y - t * speedY) * freq;
  float wx = noise2(sx + 8.7, sy * 1.15 - t * 1.3, seed + 17) * 1.35;
  float wy = noise2(sx * 0.9 - 5.4, sy + t * 0.9 + 4.1, seed + 53) * 1.25;
  float n1 = noise2(sx + wx, sy + wy, seed + 97);
  float n2 = noise2((sx + wx * 0.65) * 2.15, (sy + wy * 0.65) * 2.15 + t * 2.1, seed + 149);
  float flow = 0.5 + 0.34 * n1 + 0.16 * n2;
  float streak = 1.0 - abs(n2);
  return clamp(flow * 0.56 + streak * streak * 0.44, 0.0, 1.0);
}
float bladeTurbulenceLoop(float x, float y, float phase, int seed, float freq, int scrollX, int scrollY, int period) {
  int px = scrollX != 0 ? period : 0;
  int py = scrollY != 0 ? period : 0;
  float sx = x * freq + phase * float(scrollX);
  float sy = y * freq + phase * float(scrollY);
  float pa = phase * 6.283185307;
  float ox = cos(pa) * 0.60;
  float oy = sin(pa) * 0.60;
  float wx = tileNoise(sx + 4.7 + ox, sy + 1.9 + oy, px, py, seed + 17) * 1.35;
  float wy = tileNoise(sx - 3.3 - oy, sy + 5.8 + ox, px, py, seed + 53) * 1.25;
  float n1 = tileNoise(sx + wx, sy + wy, px, py, seed + 97);
  float n2 = tileNoise((sx + wx * 0.65) * 2.0, (sy + wy * 0.65) * 2.0, px * 2, py * 2, seed + 149);
  float flow = 0.5 + 0.34 * n1 + 0.16 * n2;
  float streak = 1.0 - abs(n2);
  return clamp(flow * 0.56 + streak * streak * 0.44, 0.0, 1.0);
}
int bladeIdx(float val) {
  if (val >= 0.98) return 0;
  if (val >= 0.90) return 1;
  if (val >= 0.80) return 2;
  if (val >= 0.67) return 3;
  if (val >= 0.53) return 4;
  if (val >= 0.39) return 5;
  if (val >= 0.26) return 6;
  if (val >= 0.15) return 7;
  return 8;
}
int meleeIdx(float val) {
  if (val >= 0.96) return 0;
  if (val >= 0.87) return 1;
  if (val >= 0.76) return 2;
  if (val >= 0.63) return 3;
  if (val >= 0.50) return 4;
  if (val >= 0.37) return 5;
  if (val >= 0.25) return 6;
  if (val >= 0.14) return 7;
  return 8;
}
vec3 colAt9(int idx, vec4 H[9]) {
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
vec3 shadeWeapon(float val, float emit, vec4 H[9]) {
  int idx = bladeIdx(val);
  vec3 c = colAt9(idx, H);
  if (emit > 0.0 && idx <= 6) {
    float hot = clamp((val - 0.22) / 0.78, 0.0, 1.0);
    float k = (0.08 + 0.62 * hot * hot) * emit;
    c += colAt9(max(2, idx), H) * (k * 0.62);
  }
  return c;
}
vec3 shadeMelee(float val, float emit, vec4 H[9]) {
  int idx = meleeIdx(val);
  vec3 c = colAt9(idx, H);
  if (emit > 0.0 && idx <= 5) {
    float hot = clamp((val - 0.28) / 0.72, 0.0, 1.0);
    float k = (0.10 + 0.56 * hot * hot) * emit;
    c += colAt9(max(2, idx), H) * (k * 0.62);
  }
  return c;
}
`;

const WEAPON_SHADERS = {
  // Additive perspective ground bounce pool (drawGroundEnergyPool / drawFloorLightWash)
  poolFS: `#version 300 es
precision highp float;
out vec4 fragColor;

uniform vec2 u_origin;
uniform float u_flipX;
uniform vec4 u_geom;    // cx, cy, rx, ry
uniform vec4 u_params;  // intensity, splitThresh, 0, 0
uniform vec3 u_glowMid;
uniform vec3 u_glowDeep;

void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = vec2((pix.x - u_origin.x) * u_flipX, pix.y - u_origin.y);
  float dx = (p.x - u_geom.x) / u_geom.z;
  float dy = (p.y - u_geom.y) / u_geom.w;
  float d2 = dx * dx + dy * dy;
  if (d2 >= 1.0) discard;
  float f = 1.0 - sqrt(d2);
  float k = f * f * u_params.x;
  if (k < 0.006) discard;
  vec3 col = f > u_params.y ? u_glowMid : u_glowDeep;
  fragColor = vec4(col * k, 0.0);
}`,

  // Unified Multi-Mode Weapon & Melee Field Shader (13 crisp modes)
  fieldFS: `#version 300 es
precision highp float;
out vec4 fragColor;

uniform int u_mode;
uniform int u_seed;
uniform vec2 u_origin;
uniform float u_flipX;
uniform float u_time;
uniform vec4 u_bounds; // minX, maxX, minY, maxY
uniform vec4 u_p0;
uniform vec4 u_p1;
uniform vec4 u_p2;
uniform vec4 u_p3;
uniform vec4 u_H[9];
${GLSL_WEAPON_COMMON}

void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = vec2((pix.x - u_origin.x) * u_flipX, pix.y - u_origin.y);
  float x = p.x, y = p.y;
  if (x < u_bounds.x || x > u_bounds.y || y < u_bounds.z || y > u_bounds.w) discard;
  float t = u_time;

  // =========================================================================
  // MODE 0: drawSlashCrescent (CK_WEAPON_LIB)
  // u_p0 = (cx, cy, R, sy), u_p1 = (rot, tailAng, span, dir)
  // u_p2 = (width, age01, fade01, emitStrength)
  // =========================================================================
  if (u_mode == 0) {
    float cx = u_p0.x, cy = u_p0.y, R = u_p0.z, sy = u_p0.w;
    float rot = u_p1.x, tailAng = u_p1.y, span = u_p1.z, dir = u_p1.w;
    float width = u_p2.x, age01 = u_p2.y, fade01 = u_p2.z, emitStrength = u_p2.w;

    float cosR = cos(rot), sinR = sin(rot);
    float dx = x - cx, dy = y - cy;
    float lx = dx * cosR + dy * sinR;
    float ly = (-dx * sinR + dy * cosR) / max(0.18, sy);
    float r = length(vec2(lx, ly));
    if (r > R + 3.5 || r < max(0.0, R - width * 1.48 - 4.0)) discard;

    float u = mod(dir * (atan(ly, lx) - tailAng), 6.283185307);
    if (u < 0.0) u += 6.283185307;
    if (u > span) discard;

    float v = u / span;
    float profile = clamp(pow(max(0.0, 1.0 - v), 0.56) * pow(max(0.0, v), 1.38) * 2.55, 0.0, 1.06);
    float localW = width * profile;
    if (localW < 0.45) discard;

    float q = (R - r) / localW;
    if (q < -0.10 || q > 1.38) discard;

    float turb = bladeTurbulence(u * R * 0.36, (R - r) * 1.75 * 1.55, t, u_seed, 0.115, 165.0, 0.0);
    float wakeEdge = 0.88 + (turb - 0.38) * (0.72 + 0.65 * (1.0 - v));
    float outerEdge = -0.02 + (turb - 0.5) * 0.10 * (1.0 - v * 0.8);
    if (q < outerEdge || q > wakeEdge) discard;

    float innerChannel = q > 0.38 ? smoothstep(0.18, 0.56, turb + (1.0 - q) * 0.42) : 1.0;
    float dissolve = age01 > 0.10 ? smoothstep(0.06, 0.84, age01 * 1.26 - turb * 0.68 - v * 0.34 + q * 0.28) : 0.0;
    float tailBreak = v < 0.26 ? smoothstep(0.0, 0.26, v + (turb - 0.46) * 0.24) : 1.0;
    float mask = (1.0 - dissolve) * tailBreak * innerChannel;
    if (mask <= 0.10) discard;

    float razorLip = exp(-pow(max(0.0, q) / 0.11, 2.0)) * smoothstep(0.42, 0.95, v) * (1.0 - age01 * 0.88);
    float rib = pow(0.5 + 0.5 * sin(q * 13.5 - v * 5.0 + turb * 4.0), 4.0) * 0.24 * (1.0 - q * 0.55);
    float body = pow(clamp(1.0 - q / max(0.22, wakeEdge), 0.0, 1.0), 1.15) * (0.24 + 0.46 * turb) * (0.48 + 0.52 * v);
    float val = (body + razorLip * 0.56 + rib - age01 * 0.45 * (0.35 + 0.65 * q)) * mask * fade01;
    if (val <= 0.07) discard;
    fragColor = vec4(shadeWeapon(clamp(val, 0.0, 1.04), emitStrength, u_H), 1.0);
    return;
  }

  // =========================================================================
  // MODE 1: drawBeveledBladeWave (CK_MELEE_LIB)
  // u_p0 = (cx, cy, R, sy), u_p1 = (rot, tailAng, span, dir)
  // u_p2 = (width, age01, fade01, emit), u_p3 = (scallop, 0, 0, 0)
  // =========================================================================
  if (u_mode == 1) {
    float cx = u_p0.x, cy = u_p0.y, R = u_p0.z, sy = u_p0.w;
    float rot = u_p1.x, tailAng = u_p1.y, span = u_p1.z, dir = u_p1.w;
    float width = u_p2.x, age01 = u_p2.y, fade01 = u_p2.z, emit = u_p2.w;
    float scallop = u_p3.x;

    float cosR = cos(rot), sinR = sin(rot);
    float dx = x - cx, dy = y - cy;
    float lx = dx * cosR + dy * sinR;
    float ly = (-dx * sinR + dy * cosR) / max(0.18, sy);
    float r = length(vec2(lx, ly));
    if (r > R + 3.0 || r < max(0.0, R - width * 1.45 - 4.0)) discard;

    float u = mod(dir * (atan(ly, lx) - tailAng), 6.283185307);
    if (u < 0.0) u += 6.283185307;
    if (u > span) discard;

    float v = u / span;
    float profile = clamp(pow(max(0.0, 1.0 - v), 0.42) * pow(max(0.0, v), 1.18) * 2.45, 0.0, 1.08);
    float localW = width * profile;
    if (localW < 0.6) discard;

    float q = (R - r) / localW;
    if (q < -0.04 || q > 1.18) discard;

    float fSeed = float(u_seed);
    float shearWave = sin(v * 22.0 - t * 24.0 + fSeed) * 0.5 + 0.5;
    float shearFine = sin(v * 46.0 + q * 8.0 + fSeed * 1.7) * 0.5 + 0.5;
    float innerEdge = 0.96 - scallop * (0.28 * (1.0 - shearWave) * (1.0 - v * 0.45));
    if (q > innerEdge) discard;

    float fuller = exp(-pow((q - 0.36) / 0.11, 2.0));
    float facet = pow(0.5 + 0.5 * sin(v * 14.0 - q * 5.2 - t * 18.0 + fSeed), 5.0);
    float speedLine = pow(0.5 + 0.5 * sin(q * 18.0 + shearFine * 0.8), 3.0);

    float ageDissolve = age01 > 0.16
      ? smoothstep(0.08, 0.82, (age01 - 0.16) * 1.38 - v * 0.35 + q * 0.42 - speedLine * 0.36)
      : 0.0;
    if (ageDissolve >= 0.78) discard;

    float razorRim = exp(-pow(max(0.0, q) / 0.11, 2.0)) * smoothstep(0.28, 0.94, v) * (1.0 - age01 * 0.78);
    float bevelLight = pow(clamp(1.0 - q / max(0.2, innerEdge), 0.0, 1.0), 0.92) * (0.36 + 0.46 * v);
    float val = (
      bevelLight
      - fuller * 0.22 * (1.0 - age01 * 0.5)
      + facet * 0.28 * (1.0 - q * 0.55)
      + speedLine * 0.12 * (1.0 - q * 0.3)
      + razorRim * 0.52
      - age01 * (0.28 + 0.34 * q)
    ) * fade01;
    if (val < 0.08) discard;
    fragColor = vec4(shadeMelee(clamp(val, 0.0, 1.02), emit * fade01, u_H), 1.0);
    return;
  }

  // =========================================================================
  // MODE 2: drawCutSeam (CK_MELEE_LIB)
  // u_p0 = (x0, y0, x1, y1), u_p1 = (maxHalfW, bow, life01, emit)
  // =========================================================================
  if (u_mode == 2) {
    vec2 a = u_p0.xy, b = u_p0.zw;
    float maxHalfW = u_p1.x, bow = u_p1.y, life01 = u_p1.z, emit = u_p1.w;
    vec2 d = b - a;
    float len = max(1.0, length(d));
    vec2 udir = d / len;
    vec2 nrm = vec2(-udir.y, udir.x);
    vec2 rel = p - a;
    float proj = dot(rel, udir);
    if (proj < -1.0 || proj > len + 1.0) discard;
    float u = clamp(proj / len, 0.0, 1.0);
    float curve = sin(u * 3.14159265) * bow;
    float perp = abs(dot(rel, nrm) - curve);
    float localW = maxHalfW * pow(max(0.0, sin(u * 3.14159265)), 0.75) * (0.40 + 0.60 * life01);
    if (localW < 0.35 || perp > localW) discard;
    float q = perp / localW;
    float val = clamp((1.0 - q * 0.85) * (0.55 + 0.48 * life01) + (q < 0.25 ? 0.24 * life01 : 0.0), 0.0, 1.02);
    int idx = meleeIdx(val);
    vec3 c = colAt9(idx, u_H);
    if (emit > 0.0 && idx <= 5) {
      c += colAt9(max(2, idx), u_H) * ((0.14 + 0.54 * (1.0 - q) * life01) * emit * 0.62);
    }
    fragColor = vec4(c, 1.0);
    return;
  }

  // =========================================================================
  // MODE 3: drawKineticShockRing (CK_MELEE_LIB)
  // u_p0 = (cx, cy, rx, ry), u_p1 = (thick, age01, fade, emit)
  // =========================================================================
  if (u_mode == 3) {
    float cx = u_p0.x, cy = u_p0.y, rx = u_p0.z, ry = u_p0.w;
    float thick = u_p1.x, age01 = u_p1.y, fade = u_p1.z, emit = u_p1.w;
    float dx = (x - cx) / rx, dy = (y - cy) / ry;
    float d = length(vec2(dx, dy));
    float normT = thick / max(4.0, min(rx, ry));
    float band = abs(d - 1.0);
    if (band > normT * 1.35) discard;
    float ang = atan(dy, dx);
    float fSeed = float(u_seed);
    float wave = 0.5 + 0.5 * sin(ang * 5.0 + fSeed) * 0.65 + 0.35 * cos(ang * 9.0 - fSeed * 1.4);
    float localT = normT * (0.58 + 0.72 * wave);
    float q = band / max(0.03, localT);
    if (q > 1.0) discard;
    float crack = age01 > 0.24 ? smoothstep(0.18, 0.85, age01 * 1.28 - wave * 0.82) : 0.0;
    if (crack > 0.72) discard;
    float outerRim = d >= 1.0 ? 1.08 : 0.84;
    float val = clamp((1.0 - q * 0.82) * (0.55 + 0.52 * fade) * outerRim * (1.0 - crack), 0.0, 1.02);
    if (val < 0.09) discard;
    fragColor = vec4(shadeMelee(val, emit * fade, u_H), 1.0);
    return;
  }

  // =========================================================================
  // MODE 4: drawEnergyTear (sub=0) & drawScarletTear (sub=1)
  // u_p0 = (x0, y0, x1, y1), u_p1 = (life01, sub, emit, 0)
  // =========================================================================
  if (u_mode == 4) {
    vec2 a = u_p0.xy, b = u_p0.zw;
    float life01 = u_p1.x, sub = u_p1.y, emit = u_p1.z;
    vec2 d = b - a;
    float len = max(1.0, length(d));
    vec2 udir = d / len;
    vec2 nrm = vec2(-udir.y, udir.x);
    vec2 rel = p - a;
    float proj = dot(rel, udir);
    if (sub > 0.5) {
      if (proj < 0.0 || proj > len) discard;
      float u = proj / len;
      float endTaper = sin(u * 3.14159265);
      if (endTaper < 0.05) discard;
      float rawP = dot(rel, nrm);
      float turb = bladeTurbulence(proj * 0.55, rawP * 1.4, t, u_seed, 0.14, 110.0, 0.0);
      float perp = abs(rawP - (turb - 0.5) * 4.4 * endTaper);
      float halfW = (1.6 + 4.2 * endTaper) * (0.45 + 0.55 * life01);
      if (perp > halfW * 1.45) discard;
      float dNorm = perp / max(0.8, halfW);
      float val = exp(-dNorm * dNorm * 2.2) * (0.58 + 0.42 * turb) * endTaper * life01 * 1.06;
      if (val <= 0.08) discard;
      fragColor = vec4(shadeWeapon(clamp(val, 0.0, 1.02), emit, u_H), 1.0);
      return;
    }
    if (proj < -2.0 || proj > len + 2.0) discard;
    float u = clamp(proj / len, 0.0, 1.0);
    float perp = abs(dot(rel, nrm));
    float halfW = (2.4 + 3.4 * sin(u * 3.14159265)) * (0.45 + 0.55 * life01);
    if (perp > halfW + 3.5) discard;
    float turb = bladeTurbulence(proj * 0.85, perp * 1.6, t, u_seed, 0.14, 95.0, 0.0);
    float dd = perp / max(0.4, halfW * (0.65 + 0.72 * turb));
    if (dd > 1.05) discard;
    float breakup = life01 < 0.55 ? smoothstep(0.05, 0.75, (0.55 - life01) * 1.9 - turb * 0.75) : 0.0;
    float v = (1.0 - dd) * (0.52 + 0.58 * turb) * (1.0 - breakup) * life01;
    if (v <= 0.07) discard;
    float val = clamp(v + (dd < 0.28 ? 0.30 * life01 : 0.0), 0.0, 1.04);
    fragColor = vec4(shadeWeapon(val, emit, u_H), 1.0);
    return;
  }

  // =========================================================================
  // MODE 5: drawShatterShockArc (sub=0) & drawSonicCollar (sub=1)
  // u_p0 = (cx, cy, rx, ry), u_p1 = (tilt, bandW, age01, env), u_p2 = (sub, emit, 0, 0)
  // =========================================================================
  if (u_mode == 5) {
    float cx = u_p0.x, cy = u_p0.y, rx = u_p0.z, ry = u_p0.w;
    float tilt = u_p1.x, bandW = u_p1.y, age01 = u_p1.z, env = u_p1.w;
    float sub = u_p2.x, emit = u_p2.y;
    if (sub > 0.5) {
      float dx = (x - cx) / max(2.0, rx), dy = (y - cy) / max(2.0, ry);
      float band = abs(length(vec2(dx, dy)) - 1.0);
      float normThick = bandW / max(4.0, ry);
      if (band > normThick * 1.9) discard;
      float turb = bladeTurbulence(x * 1.1, y * 0.95, t, u_seed, 0.125, 110.0, 0.0);
      float q = band / max(0.04, normThick * (0.52 + 0.95 * turb));
      if (q > 1.05) discard;
      float shred = smoothstep(0.18, 0.92, age01 * 1.15 - turb * 0.65);
      float mask = (1.0 - q) * (1.0 - shred);
      if (mask <= 0.07) discard;
      float val = clamp(mask * (0.48 + 0.56 * turb) * env * (x >= cx ? 1.08 : 0.72), 0.0, 1.02);
      fragColor = vec4(shadeWeapon(val, emit, u_H), 1.0);
      return;
    }
    float ct = cos(tilt), stT = sin(tilt);
    float dx = x - cx, dy = y - cy;
    float lx = dx * ct + dy * stT, ly = -dx * stT + dy * ct;
    float r = length(vec2(lx / max(4.0, rx), ly / max(4.0, ry)));
    float radialPx = (r - 1.0) * min(rx, ry * 1.8);
    if (abs(radialPx) > bandW * 1.5) discard;
    float ang = atan(ly, lx);
    float turb = bladeTurbulence(ang * 14.0, radialPx * 2.2, t, u_seed, 0.14, 70.0, 0.0);
    float gap = smoothstep(0.18, 0.56, turb + (1.0 - age01) * 0.36);
    if (gap <= 0.10) discard;
    float dNorm = abs(radialPx) / max(1.0, bandW * (0.65 + 0.35 * turb));
    if (dNorm > 1.35) discard;
    float val = exp(-dNorm * dNorm * 2.3) * (0.52 + 0.48 * turb) * gap * env * 1.04;
    if (val <= 0.09) discard;
    fragColor = vec4(shadeWeapon(clamp(val, 0.0, 1.02), emit, u_H), 1.0);
    return;
  }

  // =========================================================================
  // MODE 6: ck-piercing-lance Hypersonic Boiling Lance-Beam
  // u_p0 = (tailX, beamLen, maxHalfH, ageB), u_p1 = (sh, endFade, 0, 0)
  // =========================================================================
  if (u_mode == 6) {
    float tailX = u_p0.x, beamLen = u_p0.y, maxHalfH = u_p0.z, ageB = u_p0.w;
    float sh = u_p1.x, endFade = u_p1.y;
    float u = (x - tailX) / beamLen;
    if (u < -0.02 || u > 1.02) discard;
    float spearhead = u > 0.72
      ? pow(max(0.0, (1.0 - u) / 0.28), 0.72)
      : pow(clamp(u / 0.72, 0.0, 1.0), 0.55);
    float localH = maxHalfH * spearhead;
    if (localH < 0.5) discard;
    float q = abs(y) / localH;
    if (q > 1.55) discard;
    float turb = bladeTurbulence(x * 0.45, y * 1.45, t, u_seed + 17, 0.10, 210.0, 0.0);
    float edge = 0.95 + (turb - 0.42) * (0.72 + 0.45 * (1.0 - u));
    if (q > edge) discard;
    float dissolve = ageB > 0.14 ? smoothstep(0.08, 0.86, ageB * 1.24 - turb * 0.64 - u * 0.25 + q * 0.22) : 0.0;
    float mask = (1.0 - dissolve) * clamp(1.06 - q / max(0.25, edge), 0.0, 1.0);
    if (mask <= 0.06) discard;
    float spine = exp(-pow(q / 0.16, 2.0)) * smoothstep(0.22, 0.92, u) * (1.0 - ageB * 0.84);
    float rifle = pow(0.5 + 0.5 * sin(x * 0.24 - t * 28.0 + y * 0.42), 4.0) * 0.24 * (1.0 - q * 0.6);
    float val = (mask * (0.26 + 0.48 * turb) + spine * 0.56 + rifle) * (0.95 + 0.05 * sh) * endFade;
    if (val <= 0.07) discard;
    fragColor = vec4(shadeWeapon(clamp(val, 0.0, 1.04), 0.52, u_H), 1.0);
    return;
  }

  // =========================================================================
  // MODE 7: ck-heavy-sunder Erupting Upward Shockwave Crown Plume
  // u_p0 = (crownW, crownH, dieU, tImp), u_p1 = (sh, endFade, 0, 0)
  // =========================================================================
  if (u_mode == 7) {
    float crownW = u_p0.x, crownH = u_p0.y, dieU = u_p0.z, tImp = u_p0.w;
    float sh = u_p1.x, endFade = u_p1.y;
    float dx = x - 6.0, dy = -y;
    if (dy < -8.0 || dy > crownH + 6.0) discard;
    float v = clamp(dy / max(8.0, crownH), 0.0, 1.15);
    float fanR = crownW * (0.42 + 0.62 * pow(max(0.0, v), 0.62)) * (1.0 - smoothstep(0.76, 1.10, v) * 0.45);
    float q = abs(dx) / max(4.0, fanR);
    if (q > 1.48) discard;
    float turb = bladeTurbulence(dx * 0.82, dy * 0.62, tImp, u_seed + 131, 0.095, 0.0, -145.0);
    float innerCut = smoothstep(0.06, 0.58, q + (turb - 0.45) * 0.45 - dieU * 0.35);
    float outerEdge = 1.0 + (turb - 0.44) * (0.58 + 0.55 * v);
    if (q > outerEdge) discard;
    float topMask = 1.0 - smoothstep(0.68, 1.08, v + (0.48 - turb) * 0.38);
    float footMask = dy < 0.0 ? clamp(1.0 - pow(-dy / 7.0, 2.0), 0.0, 1.0) : 1.0;
    float collapse = dieU > 0.04 ? smoothstep(0.10, 0.85, dieU * 1.25 - turb * 0.68) : 0.0;
    float body = clamp(1.04 - q / max(0.25, outerEdge), 0.0, 1.0) * (0.45 + 0.55 * innerCut) * topMask * footMask * (1.0 - collapse);
    if (body <= 0.05) discard;
    float impactHeart = exp(-(dx * dx + dy * dy * 1.5) / 380.0) * (1.0 - dieU * 1.4) * 0.62;
    float val = (body * (0.30 + 0.62 * turb) + impactHeart) * (0.94 + 0.06 * sh) * endFade;
    if (val <= 0.06) discard;
    fragColor = vec4(shadeWeapon(clamp(val, 0.0, 1.08), 0.74, u_H), 1.0);
    return;
  }

  // =========================================================================
  // MODE 8: ck-sword-aura Seamless Looping Battle-Aura Spires
  // u_p0 = (SPREAD, HMAX, phase, sh)
  // =========================================================================
  if (u_mode == 8) {
    float SPREAD = u_p0.x, HMAX = u_p0.y, phase = u_p0.z, sh = u_p0.w;
    float dy = -y;
    float v = clamp(dy / (HMAX * 0.82), -0.10, 1.14);
    if (v < -0.08 || v > 1.10) discard;
    float nx = x / max(8.0, SPREAD);
    float spireProfile =
      0.58 * exp(-pow((nx + 0.34) / 0.42, 2.0)) +
      0.66 * exp(-pow((nx - 0.28) / 0.46, 2.0)) +
      0.42 * exp(-pow(nx / 0.72, 2.0));
    float localMaxV = clamp(0.28 + spireProfile * 0.78, 0.22, 1.08);
    if (v > localMaxV + 0.16) discard;
    float outerR = SPREAD * (1.18 * pow(max(0.05, 1.0 - v * 0.76), 0.65));
    float ax = abs(x);
    if (ax > outerR * 1.45) discard;
    float pa = phase * 6.283185307;
    float sway = sin(v * 3.8 - pa * 2.0 + float(u_seed)) * (1.8 + v * 3.4);
    float turb = bladeTurbulenceLoop((x - sway) * 1.12, dy * 0.68, phase, u_seed + 19, 0.098, 0, 8, 12);
    float q = ax / max(3.0, outerR);
    float edge = 0.92 + (turb - 0.42) * (0.68 + 0.58 * v);
    if (q > edge) discard;
    float centerHollow = v < 0.55 ? smoothstep(0.08, 0.58, q + (turb - 0.46) * 0.45 + v * 0.35) : 1.0;
    float footMask = dy < 0.0 ? clamp(1.0 - pow(-dy / 5.5, 2.0), 0.0, 1.0) : 1.0;
    float tipMask = 1.0 - smoothstep(localMaxV * 0.48, localMaxV + 0.08, v + (0.48 - turb) * 0.42);
    float body = clamp(1.04 - q / max(0.25, edge), 0.0, 1.1) * (0.42 + 0.58 * centerHollow) * footMask * tipMask;
    if (body <= 0.09) discard;
    float filament = pow(0.5 + 0.5 * sin(x * 0.38 + turb * 4.4), 4.0) * 0.26;
    float baseRim = exp(-max(0.0, v) * 6.5) * (1.0 - q * 0.65) * 0.28;
    float val = (body * (0.24 + 0.54 * turb) + filament * tipMask * footMask + baseRim) * (0.94 + 0.06 * sh);
    if (val <= 0.09) discard;
    fragColor = vec4(shadeWeapon(clamp(val, 0.0, 0.96), 0.46, u_H), 1.0);
    return;
  }

  // =========================================================================
  // MODE 9: ck-spear-pierce Beveled Spearhead (sub=0) & drawMachCone (sub=1)
  // sub=0: u_p0=(tailX, span, maxH, ageB), u_p1=(endFade, 0, 0, 0)
  // sub=1: u_p0=(apexX, cy, wingLen, spreadY), u_p1=(thick, age01, env, 1)
  // =========================================================================
  if (u_mode == 9) {
    if (u_p1.w > 0.5) {
      float apexX = u_p0.x, cy = u_p0.y, wingLen = u_p0.z, spreadY = u_p0.w;
      float thick = u_p1.x, age01 = u_p1.y, env = u_p1.z;
      float back = apexX - x;
      if (back < -1.0 || back > wingLen) discard;
      float u = clamp(back / max(4.0, wingLen), 0.0, 1.0);
      float wingY = spreadY * pow(max(0.0, u), 0.78);
      float dist = abs(abs(y - cy) - wingY);
      float localT = thick * sin(pow(max(0.0, u), 0.65) * 3.14159265) * (1.0 - age01 * 0.35);
      if (localT < 0.45 || dist > localT) discard;
      float q = dist / localT;
      float val = clamp((1.0 - q * 0.82) * (0.58 + 0.46 * (1.0 - u * 0.6)) * env, 0.0, 1.0);
      if (val < 0.09) discard;
      fragColor = vec4(shadeMelee(val, 0.44 * env, u_H), 1.0);
      return;
    }
    float tailX = u_p0.x, span = u_p0.y, maxH = u_p0.z, ageB = u_p0.w, endFade = u_p1.x;
    float u = (x - tailX) / span;
    if (u < 0.0 || u > 1.0) discard;
    float profile = u > 0.68 ? pow(max(0.0, (1.0 - u) / 0.32), 0.78) : (0.28 + 0.72 * pow(max(0.0, u / 0.68), 0.70));
    float localH = maxH * profile;
    if (localH < 0.45 || abs(y) > localH) discard;
    float q = abs(y) / localH;
    float facetSign = y < 0.0 ? 1.10 : 0.84;
    float spine = exp(-pow(q / 0.22, 2.0)) * (1.0 - ageB * 0.75) * 0.46;
    float spiral = pow(0.5 + 0.5 * sin(x * 0.22 - t * 32.0 + y * 0.35), 4.0) * 0.22;
    float val = clamp(((1.0 - q * 0.78) * 0.58 * facetSign + spine + spiral) * (1.0 - ageB * 0.62) * endFade, 0.0, 1.04);
    if (val < 0.08) discard;
    fragColor = vec4(shadeMelee(val, 0.46 * endFade, u_H), 1.0);
    return;
  }

  // =========================================================================
  // MODE 10: drawHarmonicPolygonRing (sub=0) & drawAirPalmCone (sub=1)
  // sub=0: u_p0=(cx, cy, R, sides), u_p1=(rot, thick, fade, 0)
  // sub=1: u_p0=(cx, cy, R, thick), u_p1=(tilt, fade, 0, 1)
  // =========================================================================
  if (u_mode == 10) {
    if (u_p1.w > 0.5) {
      float cx = u_p0.x, cy = u_p0.y, R = u_p0.z, thick = u_p0.w;
      float tilt = u_p1.x, fade = u_p1.y;
      float cosT = cos(tilt), sinT = sin(tilt);
      float dx = x - cx, dy = y - cy;
      float lx = dx * cosT + dy * sinT, ly = -dx * sinT + dy * cosT;
      if (lx < -R * 0.22) discard;
      float band = abs(length(vec2(lx * 1.18, ly)) - R);
      if (band > thick * 1.15) discard;
      float arcEnv = clamp(1.0 - abs(atan(ly, lx)) / 1.42, 0.0, 1.0);
      if (arcEnv <= 0.05) discard;
      float q = band / max(0.5, thick * pow(arcEnv, 0.55));
      if (q > 1.0) discard;
      float val = clamp((1.0 - q * 0.80) * (0.58 + 0.44 * arcEnv) * fade, 0.0, 1.02);
      if (val < 0.09) discard;
      fragColor = vec4(shadeMelee(val, 0.46 * fade, u_H), 1.0);
      return;
    }
    float cx = u_p0.x, cy = u_p0.y, R = u_p0.z, sides = u_p0.w;
    float rot = u_p1.x, thick = u_p1.y, fade = u_p1.z;
    float dx = x - cx, dy = y - cy;
    float r = length(vec2(dx, dy));
    if (r < R * 0.62 - thick || r > R + thick + 2.0) discard;
    float sector = 6.283185307 / sides;
    float halfSec = sector * 0.5;
    float a = mod(atan(dy, dx) - rot, sector) - halfSec;
    float band = abs(r * cos(a) - R * cos(halfSec));
    if (band > thick) discard;
    float q = band / max(0.5, thick);
    float cornerBoost = pow(abs(a) / halfSec, 3.0) * 0.28;
    float val = clamp(((1.0 - q * 0.80) * 0.72 + cornerBoost) * fade, 0.0, 1.0);
    if (val < 0.09) discard;
    fragColor = vec4(shadeMelee(val, 0.46 * fade, u_H), 1.0);
    return;
  }

  // =========================================================================
  // MODE 11: sword-slash & double-slash Crescent Cleave (1:1 with SLASH_COLS!)
  // u_H[0..8] = [CORE, ICY, STEEL, STEEL_MID, INDIGO, INDIGO_DEEP, GILD_CREAM, GILD_GOLD, GILD_AMBER]
  // u_p0 = (cx, cy, R, invSy), u_p1 = (cRot, sRot, a0, invSpan)
  // u_p2 = (tail, head, w, u), u_p3 = (midFrac, flags, goldFade, 0)
  // flags: bit0=isEcho, bit1=gilded, bit2=impactHot
  // =========================================================================
  if (u_mode == 11) {
    float cx = u_p0.x, cy = u_p0.y, R = u_p0.z, invSy = u_p0.w;
    float cRot = u_p1.x, sRot = u_p1.y, a0 = u_p1.z, invSpan = u_p1.w;
    float tail = u_p2.x, head = u_p2.y, w = u_p2.z, u = u_p2.w;
    float midFrac = u_p3.x;
    int flags = int(u_p3.y + 0.5);
    float goldFade = u_p3.z;
    bool isEcho = (flags & 1) != 0;
    bool gilded = (flags & 2) != 0;
    bool impactHot = (flags & 4) != 0;

    float rx = x - cx, ry = y - cy;
    float lx = rx * cRot + ry * sRot;
    float ly = (-rx * sRot + ry * cRot) * invSy;
    float d2 = lx * lx + ly * ly;
    float rMin = max(0.0, R - w - 4.0);
    float rMax = R + 4.0;
    if (d2 < rMin * rMin || d2 > rMax * rMax) discard;

    float da = atan(ly, lx) - a0;
    if (da > 3.14159265) da -= 6.283185307;
    if (da < -3.14159265) da += 6.283185307;
    float f = da * invSpan;
    if (f < tail || f > head) discard;

    float d = sqrt(d2);
    float along = (f - tail) / max(0.001, head - tail);
    float env = pow(max(0.0, along), 0.55) * pow(max(0.0, sin(along * 3.14159265)), 0.44);
    float u22 = u * 22.0;
    float fSeed = float(u_seed);
    float localW = w * env * (isEcho ? 1.0 : (0.88 + 0.16 * sin(f * 24.0 - u22 + fSeed)));
    if (localW < 0.35) discard;

    float distIn = R - d;
    if (distIn < -0.55 || distIn > localW + 1.1) discard;
    if (distIn > localW) {
      fragColor = vec4(u_H[4].rgb, 1.0); // INDIGO trailing wake
      return;
    }
    if (u > 0.52 && distIn > localW * 0.55 && sin(f * 32.0 + u22 + fSeed) < -0.18) discard;

    float q = distIn <= 0.0 ? 0.0 : distIn / localW;
    vec3 cEdge = gilded ? u_H[6].rgb : u_H[1].rgb;
    vec3 cBody = gilded ? u_H[7].rgb : u_H[2].rgb;
    vec3 cMid = gilded ? u_H[8].rgb : u_H[3].rgb;
    vec3 cGlow = gilded ? u_H[8].rgb : u_H[2].rgb;
    vec3 col;
    float lk = 0.0;

    if (impactHot && abs(f - midFrac) < 0.14 && q < 0.52 && goldFade > 0.1) {
      col = (q < 0.28 && goldFade > 0.45) ? u_H[0].rgb : (gilded ? u_H[6].rgb : u_H[7].rgb);
      lk = 0.44 * goldFade;
      cGlow = u_H[7].rgb;
    } else if (isEcho) {
      col = (q < 0.24 && u < 0.55) ? u_H[1].rgb : (q < 0.60 ? u_H[2].rgb : u_H[4].rgb);
      lk = q < 0.42 ? 0.16 * (1.0 - u) : 0.0;
    } else if (distIn <= 0.65 && along > 0.24 && u < 0.65) {
      col = u_H[0].rgb;
      lk = 0.36 * (1.0 - u * 0.42);
    } else if (q < 0.30 && u < 0.72) {
      col = cEdge;
      lk = 0.26 * (1.0 - u * 0.48);
    } else if (q < 0.62) {
      col = cBody;
      lk = 0.16 * (1.0 - u * 0.58);
    } else {
      col = q < 0.80 ? cMid : u_H[4].rgb;
    }
    fragColor = vec4(col + cGlow * (lk * 0.55), 1.0);
    return;
  }

  // =========================================================================
  // MODE 12: sword-slash & double-slash Helpers (sub 0=TaperedLance, 1=ShearWisp, 2=BrokenShockCrescents)
  // =========================================================================
  if (u_mode == 12) {
    int sub = int(u_p3.w + 0.5);
    if (sub == 0) {
      // TaperedSplitLance: u_p0=(x0,y0,ux,uy), u_p1=(curL,w,close,gilded)
      vec2 a = u_p0.xy, udir = u_p0.zw;
      vec2 nrm = vec2(-udir.y, udir.x);
      float curL = u_p1.x, w = u_p1.y, close = u_p1.z;
      bool gilded = u_p1.w > 0.5;
      vec2 rel = p - a;
      float along = dot(rel, udir);
      if (along < 0.0 || along > curL) discard;
      float f = along / max(1.0, curL);
      float halfW = w * 0.5 * pow(max(0.0, sin(f * 3.14159265)), 1.35);
      float perp = abs(dot(rel, nrm));
      if (perp > halfW) discard;
      float q = perp / max(0.25, halfW);
      vec3 midCol = gilded ? u_H[7].rgb : u_H[1].rgb;
      vec3 edgeCol = gilded ? u_H[8].rgb : u_H[2].rgb;
      vec3 col = q < 0.45 ? u_H[0].rgb : (q < 0.78 ? midCol : edgeCol);
      fragColor = vec4(col + edgeCol * (0.48 * (1.0 - close) * 0.5), 1.0);
      return;
    }
    if (sub == 1) {
      // ShearWispLobe: u_p0=(cx,cy,r,u), u_p1=(ph,dirX,dirY,0)
      float cx = u_p0.x, cy = u_p0.y, r = u_p0.z, u = u_p0.w;
      float ph = u_p1.x, dirX = u_p1.y, dirY = u_p1.z;
      float erode = smoothstep(0.54, 1.0, u);
      float rBase = r * (1.0 - erode * 0.70);
      float dx = x - cx, dy = y - cy;
      float d = length(vec2(dx, dy));
      if (d > rBase * 1.38) discard;
      float ang = atan(dy, dx);
      float lobe = 1.0 + 0.24 * sin(ang * 3.0 + ph) + 0.14 * cos(ang * 5.0 - ph * 1.6 + u * 5.2);
      float rMax = rBase * lobe;
      if (d > rMax) discard;
      if (erode > 0.22 && sin(x * 0.85 + y * 0.7 + ph) < erode * 1.28 - 0.62) discard;
      float dotCut = (dx * dirX + dy * dirY) / max(0.5, d);
      vec3 col = (u < 0.52 && dotCut > 0.35 && d > rMax * 0.56) ? u_H[3].rgb : (d < rMax * 0.55 ? u_H[4].rgb : u_H[5].rgb);
      fragColor = vec4(col, 1.0);
      return;
    }
    // sub == 2: BrokenShockCrescents (u_p0 = (r, maxW, progress, 0))
    float r = u_p0.x, maxW = u_p0.y, progress = u_p0.z;
    float d = length(p);
    if (d < max(0.0, r - maxW * 0.85 - 2.5) || d > r + maxW * 0.85 + 3.5) discard;
    float ang = atan(y, x);
    if (ang < 0.0) ang += 6.283185307;
    float sa[5]; sa[0] = 0.35; sa[1] = 1.52; sa[2] = 2.68; sa[3] = 3.92; sa[4] = 5.18;
    float ss[5]; ss[0] = 0.92; ss[1] = 0.78; ss[2] = 1.05; ss[3] = 0.84; ss[4] = 0.95;
    float sdr[5]; sdr[0] = 0.14; sdr[1] = 0.28; sdr[2] = 0.08; sdr[3] = 0.24; sdr[4] = 0.18;
    float swm[5]; swm[0] = 1.15; swm[1] = 0.92; swm[2] = 1.22; swm[3] = 0.98; swm[4] = 1.08;
    float halfSpanMul = (1.0 - progress * 0.50) * 0.5;
    float oneMinusP = 1.0 - progress;
    for (int si = 0; si < 5; si++) {
      float da = ang - sa[si];
      if (da > 3.14159265) da -= 6.283185307;
      if (da < -3.14159265) da += 6.283185307;
      float halfSpan = ss[si] * halfSpanMul;
      if (halfSpan <= 0.05 || abs(da) > halfSpan) continue;
      float uu = abs(da) / halfSpan;
      float taper = pow(max(0.0, 1.0 - uu * uu), 0.85);
      float localHalfW = maxW * 0.5 * swm[si] * taper * (1.0 + 0.18 * sin(ang * 12.0 - progress * 16.0 + sa[si]));
      float dist = abs(d - (r + sdr[si] * progress * 8.0));
      if (dist > localHalfW + 0.75) continue;
      if (dist > localHalfW) { fragColor = vec4(u_H[4].rgb, 1.0); return; }
      float q = dist / max(0.28, localHalfW);
      bool even = (si == 0 || si == 2 || si == 4);
      vec3 col;
      if (q < 0.34 && taper > 0.32 && progress < 0.48) col = u_H[0].rgb + u_H[7].rgb * (0.28 * oneMinusP);
      else if (q < 0.65) col = even ? (u_H[7].rgb + u_H[8].rgb * (0.20 * oneMinusP)) : (u_H[1].rgb + u_H[2].rgb * (0.18 * oneMinusP));
      else col = even ? u_H[8].rgb : u_H[2].rgb;
      fragColor = vec4(col, 1.0);
      return;
    }
    discard;
  }

  discard;
}`,
};

function getWeaponGpu(st, passes) {
  let res = st.customRes.weaponGpu;
  if (res) return res;
  res = {
    progs: {
      pool: passes.getOrCreateProgram(st, 'weaponPool', BOX_VS, WEAPON_SHADERS.poolFS),
      field: passes.getOrCreateProgram(st, 'weaponField', BOX_VS, WEAPON_SHADERS.fieldFS),
    },
  };
  st.customRes.weaponGpu = res;
  return res;
}

class WeaponBatch {
  constructor(st, passes, ox, oy, flipX = 1, bounds = [-110, 110, -140, 80]) {
    this.st = st;
    this.gl = st.gl;
    this.gpu = getWeaponGpu(st, passes);
    this.ox = Math.round(ox);
    this.oy = Math.round(oy);
    this.flipX = flipX < 0 ? -1 : 1;
    this.bounds = bounds;
    this.draw2d = new GpuDraw2D(st, passes, this.ox, this.oy, [-240, 240, -240, 120]);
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

  inBounds(x, y, pad = 2) {
    const b = this.bounds;
    return x >= b[0] + pad && x <= b[1] - pad && y >= b[2] + pad && y <= b[3] - pad;
  }

  line(x0, y0, x1, y1, col, ht = 0.56) { this.draw2d.addLine(x0 * this.flipX, y0, x1 * this.flipX, y1, col, ht); }
  px(x, y, col) { if (this.inBounds(x, y, 0)) this.draw2d.addPx(x * this.flipX, y, col); }
  disc(cx, cy, rx, ry, col) { this.draw2d.addDisc(cx * this.flipX, cy, rx, ry, col, 0); }
  glow(x, y, r, col, k) { this.draw2d.addGlow(x * this.flipX, y, r, col, k); }
  glowLine(x0, y0, x1, y1, r, col, k) {
    if (r < 1 || k <= 0.004) return;
    const n = Math.max(1, Math.min(7, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / Math.max(4, r * 0.7))));
    const pk = k / Math.max(1, n * 0.52);
    for (let i = 0; i <= n; i++) this.glow(lerp(x0, x1, i / n), lerp(y0, y1, i / n), r, col, pk);
  }
  glowRing(cx, cy, R, r, col, k) {
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * TAU;
      this.glow(cx + Math.cos(a) * R, cy + Math.sin(a) * R, r * 1.1, col, k * 0.42);
    }
  }

  drawPool(cx, cy, rx, ry, intensity, ramp, splitThresh = 0.64) {
    if (intensity <= 0.005 || rx < 2 || ry < 1) return;
    const { gl, gpu } = this;
    const p = gpu.progs.pool;
    gl.useProgram(p.prog);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform1f(p.u.u_flipX, this.flipX);
    gl.uniform4f(p.u.u_geom, cx, cy, rx, ry);
    gl.uniform4f(p.u.u_params, intensity, splitThresh, 0, 0);
    gl.uniform3fv(p.u.u_glowMid, ramp.glowMid);
    gl.uniform3fv(p.u.u_glowDeep, ramp.glowDeep);
    this._drawBox(p, cx - rx, cy - ry, cx + rx, cy + ry, true);
  }

  drawField(mode, x0, y0, x1, y1, t, seed, hFlat, p0, p1 = [0, 0, 0, 0], p2 = [0, 0, 0, 0], p3 = [0, 0, 0, 0], bounds = this.bounds) {
    const cx0 = Math.max(bounds[0], x0), cx1 = Math.min(bounds[1], x1);
    const cy0 = Math.max(bounds[2], y0), cy1 = Math.min(bounds[3], y1);
    if (cx0 >= cx1 || cy0 >= cy1) return;
    const { gl, gpu } = this;
    const p = gpu.progs.field;
    gl.useProgram(p.prog);
    gl.uniform1i(p.u.u_mode, mode);
    gl.uniform1i(p.u.u_seed, seed | 0);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform1f(p.u.u_flipX, this.flipX);
    gl.uniform1f(p.u.u_time, t);
    gl.uniform4f(p.u.u_bounds, bounds[0], bounds[1], bounds[2], bounds[3]);
    gl.uniform4f(p.u.u_p0, p0[0], p0[1], p0[2], p0[3]);
    gl.uniform4f(p.u.u_p1, p1[0], p1[1], p1[2], p1[3]);
    gl.uniform4f(p.u.u_p2, p2[0], p2[1], p2[2], p2[3]);
    gl.uniform4f(p.u.u_p3, p3[0], p3[1], p3[2], p3[3]);
    gl.uniform4fv(p.u.u_H, hFlat);
    this._drawBox(p, cx0, cy0, cx1, cy1, false);
  }

  drawSlashCrescent(cfg, ramp) {
    const { cx, cy, R, sy, rot, a0, a1, width, head01, tail01, age01, fade01, seed, t, emitStrength = 0.46, glowScale = 0.55 } = cfg;
    if (fade01 <= 0.02 || head01 <= tail01 + 0.015 || width < 0.8) return;
    const totalSpan = a1 - a0, dir = totalSpan >= 0 ? 1 : -1;
    const tailAng = a0 + totalSpan * tail01;
    const span = Math.abs(totalSpan) * (head01 - tail01);
    if (span < 0.04) return;
    const pad = Math.ceil(R + 10);
    this.drawField(0, cx - pad, cy - pad, cx + pad, cy + pad, t, seed, ramp.hFlat, [cx, cy, R, sy], [rot, tailAng, span, dir], [width, age01, fade01, emitStrength]);
    if (glowScale > 0.01) {
      const steps = Math.max(3, Math.min(6, Math.ceil(span * 1.9)));
      for (let i = 1; i <= steps; i++) {
        const f = i / steps;
        const [gx, gy] = pointOnArc(cx, cy, R - width * 0.30, sy, rot, tailAng + dir * span * f);
        if (!this.inBounds(gx, gy, 10)) continue;
        this.glow(gx, gy, (9 + width * 1.05) * (0.70 + 0.30 * f), f > 0.80 ? ramp.glowMid : ramp.glowDeep, (0.14 + 0.16 * f) * (1 - age01 * 0.70) * fade01 * glowScale);
      }
    }
  }

  drawBeveledBladeWave(cfg, kit) {
    const { cx, cy, R, sy, rot, a0, a1, width, head01, tail01, age01, fade01, t = 0, seed = 11, emit = 0.42, glowScale = 0.45, scallop = 0 } = cfg;
    if (fade01 <= 0.02 || head01 <= tail01 + 0.015 || width < 1.0) return;
    const totalSpan = a1 - a0, dir = totalSpan >= 0 ? 1 : -1;
    const tailAng = a0 + totalSpan * tail01;
    const span = Math.abs(totalSpan) * (head01 - tail01);
    if (span < 0.04) return;
    const pad = Math.ceil(R + 10);
    this.drawField(1, cx - pad, cy - pad, cx + pad, cy + pad, t, seed, kit.hFlat, [cx, cy, R, sy], [rot, tailAng, span, dir], [width, age01, fade01, emit], [scallop, 0, 0, 0]);
    if (glowScale > 0.01) {
      const steps = Math.max(3, Math.min(6, Math.ceil(span * 1.8)));
      for (let i = 1; i <= steps; i++) {
        const f = i / steps;
        const [gx, gy] = pointOnArc(cx, cy, R - width * 0.28, sy, rot, tailAng + dir * span * f);
        if (!this.inBounds(gx, gy, 10)) continue;
        this.glow(gx, gy, (10 + width * 0.95) * (0.68 + 0.32 * f), f > 0.78 ? kit.glowMid : kit.glowDeep, (0.14 + 0.15 * f) * (1 - age01 * 0.65) * fade01 * glowScale);
      }
    }
  }

  drawCutSeam(x0, y0, x1, y1, maxHalfW, bow, life01, kit, emit = 0.48) {
    if (life01 <= 0.04 || maxHalfW < 0.4) return;
    const pad = Math.ceil(maxHalfW + Math.abs(bow) + 4);
    this.drawField(2, Math.min(x0, x1) - pad, Math.min(y0, y1) - pad, Math.max(x0, x1) + pad, Math.max(y0, y1) + pad, 0, 0, kit.hFlat, [x0, y0, x1, y1], [maxHalfW, bow, life01, emit]);
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy) || 1;
    const mx = (x0 + x1) * 0.5 - (dy / len) * bow * 0.7, my = (y0 + y1) * 0.5 + (dx / len) * bow * 0.7;
    if (this.inBounds(mx, my, 10)) this.glow(mx, my, len * 0.36 + 8, kit.glowMid, 0.26 * life01);
  }

  drawKineticShockRing(cx, cy, rx, ry, thick, age01, seed, kit, emit = 0.48) {
    if (age01 <= 0 || age01 >= 1 || rx < 3 || ry < 2 || thick < 0.7) return;
    const fade = smooth(0, 0.12, age01) * (1 - ease.inQuad(seg(age01, 0.25, 1.0)));
    if (fade <= 0.04) return;
    this.drawField(3, cx - rx - thick - 4, cy - ry - thick - 4, cx + rx + thick + 4, cy + ry + thick + 4, 0, seed, kit.hFlat, [cx, cy, rx, ry], [thick, age01, fade, emit]);
  }

  drawImpactSpikes(cx, cy, count, rIn, rOut, maxW, rotOff, life01, seed, kit, emit = 0.50) {
    if (life01 <= 0.05 || rOut < 4) return;
    const R = rng(seed, 701);
    for (let i = 0; i < count; i++) {
      const baseA = (i / count) * TAU + rotOff + R.range(-0.24, 0.24);
      const lenMul = i % 3 === 0 ? R.range(0.88, 1.15) : R.range(0.42, 0.78);
      const wMul = i % 3 === 0 ? 1.0 : 0.62;
      const len = lerp(rIn, rOut * lenMul, 0.5 + 0.5 * life01);
      const r0 = rIn * R.range(0.5, 1.1);
      this.drawCutSeam(cx + Math.cos(baseA) * r0, cy + Math.sin(baseA) * r0, cx + Math.cos(baseA) * (r0 + len), cy + Math.sin(baseA) * (r0 + len), maxW * wMul * life01, 0, life01, kit, emit);
    }
    if (this.inBounds(cx, cy, 10)) this.glow(cx, cy, rOut * 0.58 + 8, kit.glowHot, 0.42 * life01);
  }

  drawAnamorphicFlare(cx, cy, lenX, lenY, tilt, intensity, ramp) {
    if (intensity <= 0.05 || lenX < 2) return;
    const { H } = ramp;
    const c = Math.cos(tilt), s = Math.sin(tilt);
    const axis = (len, ax, ay, hot) => {
      this.line(cx - ax * len, cy - ay * len, cx + ax * len, cy + ay * len, H[bladeToRampIndex(clamp(0.42 * intensity * hot, 0, 1))]);
      this.line(cx - ax * len * 0.55, cy - ay * len * 0.55, cx + ax * len * 0.55, cy + ay * len * 0.55, H[bladeToRampIndex(clamp(0.84 * intensity * hot, 0, 1))]);
      this.line(cx - ax * len * 0.22, cy - ay * len * 0.22, cx + ax * len * 0.22, cy + ay * len * 0.22, H[0], 0.85);
    };
    axis(lenX, c, s, 1.04);
    if (lenY >= 2) axis(lenY, -s, c, 0.90);
    this.px(cx, cy, H[0]);
    this.glow(cx, cy, clamp(lenX * 0.52 + 7, 8, 28), ramp.glowHot, 0.34 * intensity);
    this.glow(cx, cy, clamp(lenX * 0.85 + 12, 14, 38), ramp.glowDeep, 0.24 * intensity);
  }

  drawWeaponBloom(cx, cy, rIn, rOut, intensity, ramp) {
    if (intensity <= 0.01) return;
    this.glow(cx, cy, rOut, ramp.glowDeep, 0.26 * intensity);
    this.glow(cx, cy, rIn, ramp.glowMid, 0.30 * intensity);
    this.glow(cx, cy, rIn * 0.46, ramp.glowHot, 0.22 * intensity);
  }

  drawSteelSpark(x, y, vx, vy, heat, size, ramp, twinkle = 1, useSteel = false) {
    if (heat <= 0.05 || twinkle <= 0.12 || !this.inBounds(x, y, 2)) return;
    const R = useSteel ? ramp.H : ramp.SH;
    const maxI = R.length - 1;
    const idx = heat > 0.82 ? 0 : heat > 0.56 ? 1 : heat > 0.32 ? Math.min(maxI, 3) : Math.min(maxI, 4);
    const c = R[idx], tailC = R[Math.min(maxI, idx + 2)];
    const sp = Math.hypot(vx, vy);
    if (size >= 2.0 && heat > 0.48) {
      this.px(x, y, R[0]); this.px(x - 1, y, c); this.px(x + 1, y, c); this.px(x, y - 1, c); this.px(x, y + 1, tailC);
      this.glow(x, y, 7.5, c, 0.44 * heat * twinkle);
    } else {
      if (sp > 24) {
        const len = clamp(sp * 0.036, 1.5, 7.5);
        this.line(x - (vx / sp) * len, y - (vy / sp) * len, x, y, tailC);
      }
      this.px(x, y, c);
      this.glow(x, y, 4.2 + size * 1.4, c, 0.36 * heat * twinkle);
    }
  }

  drawBladeShard(x, y, vx, vy, len, width, curl, life01, ramp) {
    if (life01 <= 0.04 || len < 2 || !this.inBounds(x, y, 4)) return;
    const { H } = ramp;
    const sp = Math.hypot(vx, vy) || 1, ux = vx / sp, uy = vy / sp, nx = -uy, ny = ux;
    let px0 = x, py0 = y;
    for (let i = 1; i <= 5; i++) {
      const u = i / 5, bend = curl * u * u;
      const px1 = x - ux * len * u + nx * bend, py1 = y - uy * len * u + ny * bend;
      const r = width * (1 - u * 0.85) * (0.5 + 0.5 * life01);
      const val = clamp((1 - u * 0.72) * (0.44 + 0.48 * life01), 0, 0.94);
      this.line(px0, py0, px1, py1, H[bladeToRampIndex(val)], Math.max(0.55, r));
      px0 = px1; py0 = py1;
    }
    this.glow(x, y, width * 3.0 + 4.5, ramp.glowMid, 0.26 * life01);
  }

  drawSilkyWindRibbon(x0, y0, vx, vy, len, maxW, curl, life01, kit) {
    if (life01 <= 0.04 || len < 4) return;
    const { H } = kit;
    const sp = Math.hypot(vx, vy) || 1, ux = vx / sp, uy = vy / sp, nx = -uy, ny = ux;
    let px0 = x0, py0 = y0;
    for (let i = 1; i <= 6; i++) {
      const s = i / 6, env = Math.sin(s * Math.PI);
      const bend = Math.sin(s * Math.PI * 1.35) * curl;
      const px1 = x0 - ux * len * s + nx * bend, py1 = y0 - uy * len * s + ny * bend;
      if (env >= 0.08 && this.inBounds(px1, py1, 2)) {
        const val = clamp(env * (0.45 + 0.55 * life01), 0, 1);
        const coreIdx = val > 0.75 ? 1 : val > 0.52 ? 2 : val > 0.32 ? 3 : 4;
        const r = maxW * env * (0.55 + 0.45 * life01);
        this.line(px0, py0, px1, py1, H[coreIdx], Math.max(0.56, r * 0.65));
      }
      px0 = px1; py0 = py1;
    }
    const midX = x0 - ux * len * 0.45, midY = y0 - uy * len * 0.45;
    if (this.inBounds(midX, midY, 10)) this.glow(midX, midY, len * 0.32 + 6, kit.glowDeep, 0.16 * life01);
  }

  drawFacetShard(x, y, vx, vy, size, life01, kit) {
    if (life01 <= 0.05 || !this.inBounds(x, y, 2)) return;
    const { H } = kit;
    const idx = life01 > 0.72 ? 0 : life01 > 0.46 ? 2 : life01 > 0.24 ? 4 : 6;
    const sp = Math.hypot(vx, vy);
    if (sp > 28) {
      const len = clamp(sp * 0.032, 1.8, 7.0);
      this.line(x - (vx / sp) * len, y - (vy / sp) * len, x, y, H[Math.min(8, idx + 2)]);
    }
    this.px(x, y, H[idx]);
    if (size >= 1.6) { this.px(x + 1, y, H[Math.min(8, idx + 1)]); this.px(x, y + 1, H[Math.min(8, idx + 3)]); }
    if (size >= 2.2) { this.px(x - 1, y, H[Math.min(8, idx + 2)]); this.px(x, y - 1, H[Math.max(0, idx - 1)]); }
    this.glow(x, y, 5.0 + size * 1.4, kit.glowMid, 0.32 * life01);
  }

  drawSparkStreak(x, y, vx, vy, lenScale, heat, kit, warmKit = null) {
    if (heat <= 0.06 || !this.inBounds(x, y, 2)) return;
    const K = warmKit || kit, { H } = K;
    const idx = heat > 0.76 ? 0 : heat > 0.52 ? 1 : heat > 0.30 ? 3 : 5;
    const sp = Math.hypot(vx, vy);
    if (sp > 20) {
      const len = clamp(sp * 0.042 * lenScale, 2.0, 12.0), ux = vx / sp, uy = vy / sp;
      this.line(x - ux * len, y - uy * len, x - ux * len * 0.45, y - uy * len * 0.45, H[Math.min(8, idx + 3)]);
      this.line(x - ux * len * 0.45, y - uy * len * 0.45, x, y, H[Math.min(8, idx + 1)]);
    }
    this.px(x, y, H[idx]);
    if (heat > 0.55) {
      this.px(x - 1, y, H[Math.min(8, idx + 2)]); this.px(x + 1, y, H[Math.min(8, idx + 2)]);
      this.px(x, y - 1, H[Math.min(8, idx + 2)]); this.px(x, y + 1, H[Math.min(8, idx + 2)]);
    }
    this.glow(x, y, 5.5 + 4.5 * heat, K.glowMid, 0.34 * heat);
  }

  flush() { this.draw2d.flushAll(); }
}

// ============================================================================
// WEAPON SKILLS (8): Crescent Cleave, Cross Rend, Piercing Lance, Whirlwind Reap,
//                    Heavy Sunder, Armor Break Sunder, Power Break Rend, Sword Aura
// ============================================================================
function renderCkCrescentCleave(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam), ramp = RAMPS.weapon;
  const S = ((fx?.seed ?? 19) | 0) * 29, R = 66, sh = ckShimmer(t, S);
  const endFade = 1 - smooth(0.68, 0.91, t);
  if (endFade <= 0.01) return;
  const b = new WeaponBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty - 11 + (fx?.oy ?? 0), fx?.flip ? -1 : 1, [-88, 88, -64, 56]);
  const cx = -4, cy = 2, sy = 0.56, rot = -0.26, a0 = -2.48, a1 = 0.92, span = a1 - a0;

  if (t < 0.16) {
    const wu = smooth(0, 0.04, t) * (1 - smooth(0.07, 0.15, t));
    const [sx, sy0] = pointOnArc(cx, cy, R * 0.96, sy, rot, a0 + 0.12);
    b.drawAnamorphicFlare(sx, sy0, 18 * wu, 7 * wu, rot - 0.5, wu * 0.85, ramp);
  }
  const tEcho = t - 0.055;
  if (tEcho >= 0 && tEcho < 0.68) {
    const tailE = smooth(0.11, 0.56, tEcho);
    b.drawSlashCrescent({ cx: cx + 2, cy: cy + 3, R: R * 0.78, sy: sy * 0.96, rot: rot + 0.04, a0: a0 + span * 0.08, a1: a1 - span * 0.06, width: 9 * (1 - tailE * 0.45), head01: ease.outExpo(seg(tEcho, 0, 0.13)), tail01: tailE, age01: clamp(seg(tEcho, 0, 0.62) + 0.18, 0, 1), fade01: endFade * 0.78, seed: S + 71, t, emitStrength: 0.34, glowScale: 0.30 }, ramp);
  }
  const tMain = t - 0.03;
  if (tMain >= 0 && tMain < 0.78) {
    const head = ease.outExpo(seg(tMain, 0, 0.12)), tail = smooth(0.12, 0.64, tMain);
    b.drawSlashCrescent({ cx, cy, R, sy, rot, a0, a1, width: 17 * (1 - tail * 0.42), head01: head, tail01: tail, age01: seg(tMain, 0, 0.72), fade01: endFade * (0.95 + 0.05 * sh), seed: S + 13, t, emitStrength: 0.48, glowScale: 0.50 }, ramp);
    if (tMain < 0.15) {
      const [tx, ty] = pointOnArc(cx, cy, R - 2, sy, rot, a0 + span * head);
      if (b.inBounds(tx, ty, 8)) b.glow(tx, ty, 18, ramp.glowHot, 0.32 * (1 - tMain / 0.15));
    }
  }
  for (let i = 0; i < 15; i++) {
    const r = rng(S + 233, i), uArc = r.range(0.18, 0.96), age = t - (0.04 + uArc * 0.10 + r.range(0, 0.04)), life = r.range(0.28, 0.54);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, ang = a0 + span * uArc;
    const [bx, by] = pointOnArc(cx, cy, R - r.range(0, 8), sy, rot, ang);
    const [tx, ty] = tangentOnArc(R, sy, rot, ang, 1);
    const ol = Math.hypot(bx - cx, by - cy) || 1, spd = r.range(48, 118);
    const vx0 = tx * spd * 0.82 + ((bx - cx) / ol) * spd * 0.42, vy0 = ty * spd * 0.82 + ((by - cy) / ol) * spd * 0.42;
    const drag = (1 - Math.exp(-age * 4.2)) / 4.2;
    b.drawBladeShard(bx + vx0 * drag, by + vy0 * drag, vx0 * Math.exp(-age * 4.2), vy0 * Math.exp(-age * 4.2), r.range(6, 13) * (0.45 + 0.55 * k), r.range(1.1, 2.2), r.sign() * r.range(1.6, 3.8), k * endFade, ramp);
  }
  const [apexX, apexY] = pointOnArc(cx, cy, R - 4, sy, rot, a1 - 0.10);
  const flareK = Math.exp(-Math.pow((t - 0.145) / 0.068, 2));
  if (flareK > 0.06) {
    b.drawWeaponBloom(apexX, apexY, 22, 34, 0.85 * flareK, ramp);
    b.drawAnamorphicFlare(apexX, apexY, 34 * flareK, 14 * flareK, rot + 0.14, flareK * 1.05, ramp);
  }
  for (let i = 0; i < 34; i++) {
    const r = rng(S + 577, i), fromTip = i < 20, uArc = fromTip ? r.range(0.76, 1.0) : r.range(0.22, 0.85);
    const age = t - (0.05 + uArc * 0.09 + r.range(0, 0.05)), life = r.range(0.28, 0.64);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, ang = a0 + span * uArc;
    const [bx, by] = pointOnArc(cx, cy, R - r.range(0, 6), sy, rot, ang);
    const [tx, ty] = tangentOnArc(R, sy, rot, ang, 1);
    const baseAng = Math.atan2(ty, tx) + r.range(-0.62, 0.62), spd = fromTip ? r.range(115, 235) : r.range(60, 140);
    const drag = (1 - Math.exp(-age * 3.8)) / 3.8, dec = Math.exp(-age * 3.8);
    b.drawSteelSpark(bx + Math.cos(baseAng) * spd * drag, by + Math.sin(baseAng) * spd * drag + age * age * 52, Math.cos(baseAng) * spd * dec, Math.sin(baseAng) * spd * dec + age * 104, k * endFade, r.chance(0.22) ? 2.0 : r.range(1.0, 1.55), ramp, 0.62 + 0.38 * Math.sin(t * 36 + i * 3.1), !fromTip && r.chance(0.55));
  }
  b.flush();
}

function renderCkCrossRend(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam), ramp = RAMPS.weapon;
  const S = ((fx?.seed ?? 29) | 0) * 31, R = 56, sh = ckShimmer(t, S);
  const endFade = 1 - smooth(0.86, 1.10, t);
  if (endFade <= 0.01) return;
  const b = new WeaponBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty - 11 + (fx?.oy ?? 0), fx?.flip ? -1 : 1, [-78, 78, -70, 70]);

  const t1 = t - 0.02;
  if (t1 >= 0 && t1 < 0.74) {
    const tail1 = smooth(0.10, 0.60, t1);
    b.drawSlashCrescent({ cx: -8, cy: -6, R, sy: 0.44, rot: 0.76, a0: -2.18, a1: 0.92, width: 13 * (1 - tail1 * 0.45), head01: ease.outExpo(seg(t1, 0, 0.11)), tail01: tail1, age01: seg(t1, 0, 0.70), fade01: endFade, seed: S + 11, t, emitStrength: 0.44, glowScale: 0.42 }, ramp);
  }
  if (t >= 0.08 && t < 0.84) {
    const tear1 = smooth(0.08, 0.14, t) * (1 - smooth(0.36, 0.82, t));
    b.drawField(4, -54, -50, 54, 50, t, S + 41, ramp.hFlat, [-44, -40, 44, 40], [tear1 * 0.86, 0, 0.65, 0]);
  }
  const t2 = t - 0.23;
  if (t2 >= 0 && t2 < 0.78) {
    const tail2 = smooth(0.11, 0.62, t2);
    b.drawSlashCrescent({ cx: 8, cy: -4, R: R * 1.04, sy: 0.46, rot: -0.78, a0: 2.22, a1: -0.94, width: 15 * (1 - tail2 * 0.42), head01: ease.outExpo(seg(t2, 0, 0.11)), tail01: tail2, age01: seg(t2, 0, 0.72), fade01: endFade * (0.95 + 0.05 * sh), seed: S + 67, t, emitStrength: 0.48, glowScale: 0.45 }, ramp);
  }
  if (t >= 0.28 && t < 1.02) {
    const tear2 = smooth(0.28, 0.34, t) * (1 - smooth(0.56, 0.98, t));
    b.drawField(4, -56, -50, 56, 50, t, S + 89, ramp.hFlat, [-46, 40, 46, -40], [tear2 * 0.90, 0, 0.65, 0]);
  }
  const flash1 = Math.exp(-Math.pow((t - 0.10) / 0.055, 2)), nexusK = Math.exp(-Math.pow((t - 0.33) / 0.075, 2));
  if (flash1 > 0.08) b.drawAnamorphicFlare(0, 0, 20 * flash1, 8 * flash1, 0.76, flash1 * 0.75, ramp);
  if (nexusK > 0.05) {
    b.drawWeaponBloom(0, 0, 22, 38, 0.72 * nexusK, ramp);
    b.drawAnamorphicFlare(0, 0, 42 * nexusK, 38 * nexusK, 0.74, nexusK * 0.96, ramp);
    b.drawAnamorphicFlare(0, 0, 28 * nexusK, 10 * nexusK, 0.0, nexusK * 0.65, ramp);
  }
  for (let i = 0; i < 16; i++) {
    const r = rng(S + 311, i), second = i >= 8, age = t - ((second ? 0.26 : 0.05) + r.range(0, 0.09)), life = r.range(0.28, 0.56);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, ang = (second ? -0.74 : 0.74) + (i % 2 === 0 ? 0 : Math.PI) + r.range(-0.42, 0.42);
    const spd = r.range(68, 152), drag = (1 - Math.exp(-age * 4.0)) / 4.0, dec = Math.exp(-age * 4.0);
    b.drawBladeShard(Math.cos(ang) * (6 + spd * drag), Math.sin(ang) * (6 + spd * drag), Math.cos(ang) * spd * dec, Math.sin(ang) * spd * dec, r.range(6, 13) * (0.45 + 0.55 * k), r.range(1.1, 2.2), r.sign() * r.range(1.8, 4.0), k * endFade, ramp);
  }
  for (let i = 0; i < 40; i++) {
    const r = rng(S + 709, i), second = i >= 16, age = t - ((second ? 0.29 : 0.08) + r.range(0, 0.07)), life = r.range(0.28, 0.68);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, ang = r.range(0, TAU), spd = second ? r.range(105, 235) : r.range(75, 175);
    const drag = (1 - Math.exp(-age * 4.1)) / 4.1, dec = Math.exp(-age * 4.1);
    b.drawSteelSpark(Math.cos(ang) * (4 + spd * drag), Math.sin(ang) * (4 + spd * drag) + age * age * 48, Math.cos(ang) * spd * dec, Math.sin(ang) * spd * dec + age * 96, k * endFade, r.chance(0.24) ? 2.0 : r.range(1.0, 1.55), ramp, 0.62 + 0.38 * Math.sin(t * 38 + i * 2.7), r.chance(0.32));
  }
  b.flush();
}

function renderCkPiercingLance(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam), ramp = RAMPS.weapon;
  const S = ((fx?.seed ?? 37) | 0) * 37, LEN = 136, sh = ckShimmer(t, S);
  const endFade = 1 - smooth(0.68, 0.91, t);
  if (endFade <= 0.01) return;
  const b = new WeaponBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty - 11 + (fx?.oy ?? 0), fx?.flip ? -1 : 1, [-54, 148, -54, 54]);

  if (t < 0.18) {
    const wu = smooth(0, 0.05, t) * (1 - smooth(0.08, 0.17, t));
    b.drawAnamorphicFlare(-8, 0, 26 * wu, 11 * wu, 0, wu * 0.92, ramp);
    b.glow(-8, 0, 20, ramp.glowHot, 0.45 * wu);
  }
  const tBeam = t - 0.04;
  if (tBeam >= 0 && tBeam < 0.74) {
    const tipX = lerp(-6, LEN, ease.outExpo(seg(tBeam, 0, 0.10)));
    const tailX = lerp(-44, LEN * 0.85, smooth(0.12, 0.62, tBeam));
    const ageB = seg(tBeam, 0, 0.70), maxHalfH = lerp(16, 7.5, ageB);
    b.drawField(6, tailX - 6, -maxHalfH * 1.65 - 4, tipX + 6, maxHalfH * 1.65 + 4, t, S, ramp.hFlat, [tailX, Math.max(8, tipX - tailX), maxHalfH, ageB], [sh, endFade, 0, 0]);
    const glowEnv = (1 - smooth(0.28, 0.54, tBeam)) * endFade;
    if (glowEnv > 0.02 && tipX - tailX > 22) {
      for (let i = 0; i < 4; i++) b.glow(lerp(Math.max(-28, tailX + 12), Math.min(LEN - 4, tipX - 6), i / 3), 0, 16 + (i === 3 ? 8 : 0), i >= 2 ? ramp.glowMid : ramp.glowDeep, (0.20 + 0.07 * i) * glowEnv);
    }
  }
  for (const c of [{ cx: 12, born: 0.06, life: 0.48, rMin: 8, rMax: 36, thick: 5.5, seed: S + 101 }, { cx: 56, born: 0.10, life: 0.50, rMin: 7, rMax: 31, thick: 5.0, seed: S + 157 }, { cx: 102, born: 0.14, life: 0.46, rMin: 6, rMax: 24, thick: 4.5, seed: S + 211 }]) {
    const u = seg(t, c.born, c.born + c.life);
    if (u <= 0 || u >= 1) continue;
    const ry = lerp(c.rMin, c.rMax, ease.outCubic(u)), rx = ry * 0.34, thick = c.thick * (1 - u * 0.45);
    const env = smooth(0, 0.14, u) * (1 - ease.inQuad(seg(u, 0.25, 1.0)));
    if (env <= 0.04) continue;
    b.drawField(5, c.cx - rx - thick - 4, -ry - thick - 4, c.cx + rx + thick + 4, ry + thick + 4, t, c.seed, ramp.hFlat, [c.cx, 0, rx, ry], [0, thick, u, env], [1, 0.62, 0, 0]);
    if (c.cx > -42 && c.cx < 136) b.glow(c.cx, 0, ry * 0.95 + 10, ramp.glowMid, 0.34 * env);
  }
  const impactK = Math.exp(-Math.pow((t - 0.14) / 0.072, 2));
  if (impactK > 0.06) {
    const ix = Math.min(LEN * 0.72, 98);
    b.drawWeaponBloom(ix, 0, 24, 38, 0.85 * impactK, ramp);
    b.drawAnamorphicFlare(ix, 0, 42 * impactK, 18 * impactK, 0, impactK * 1.08, ramp);
  }
  for (let i = 0; i < 14; i++) {
    const r = rng(S + 349, i), age = t - (0.06 + r.range(0, 0.14)), life = r.range(0.24, 0.50);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, y0 = r.range(-18, 18), x0 = r.range(-12, 46), vx0 = r.range(160, 290), vy0 = y0 * r.range(0.8, 2.2);
    const drag = (1 - Math.exp(-age * 3.4)) / 3.4, dec = Math.exp(-age * 3.4);
    b.drawBladeShard(x0 + vx0 * drag, y0 + vy0 * drag, vx0 * dec, vy0 * dec, r.range(8, 16) * (0.45 + 0.55 * k), r.range(1.0, 2.0), r.sign() * r.range(0.8, 2.2), k * endFade, ramp);
  }
  for (let i = 0; i < 34; i++) {
    const r = rng(S + 613, i), age = t - (0.07 + r.range(0, 0.12)), life = r.range(0.26, 0.62);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, back = i < 10, ang = back ? Math.PI + r.range(-0.65, 0.65) : r.range(-0.46, 0.46);
    const spd = back ? r.range(85, 165) : r.range(130, 265), sx = back ? r.range(8, 34) : r.range(18, 84), sy = r.range(-8, 8);
    const drag = (1 - Math.exp(-age * 3.8)) / 3.8, dec = Math.exp(-age * 3.8);
    b.drawSteelSpark(sx + Math.cos(ang) * spd * drag, sy + Math.sin(ang) * spd * drag + age * age * 36, Math.cos(ang) * spd * dec, Math.sin(ang) * spd * dec + age * 72, k * endFade, r.chance(0.22) ? 2.0 : r.range(1.0, 1.5), ramp, 0.62 + 0.38 * Math.sin(t * 40 + i * 2.3), r.chance(0.38));
  }
  b.flush();
}

function renderCkWhirlwindReap(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam), ramp = RAMPS.weapon;
  const S = ((fx?.seed ?? 43) | 0) * 41, R = 76, sh = ckShimmer(t, S);
  const endFade = 1 - smooth(0.94, 1.20, t);
  if (endFade <= 0.01) return;
  const b = new WeaponBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty - 11 + (fx?.oy ?? 0), fx?.flip ? -1 : 1, [-98, 98, -76, 48]);

  const groundK = smooth(0.02, 0.16, t) * (1 - smooth(0.76, 1.16, t));
  if (groundK > 0.02) b.drawPool(0, 12, R * 0.96, R * 0.34, 0.30 * groundK * sh, ramp);
  const rings = [
    { cy: -2, R: R * 0.88, sy: 0.35, rot: -0.08, a0: -2.6, span: 6.9, w: 11, t0: 0.02, sweep: 0.34, hold: 0.12, trail: 0.44, seed: S + 11, emit: 0.40 },
    { cy: -16, R: R * 1.00, sy: 0.37, rot: 0.06, a0: 0.4, span: 7.4, w: 14, t0: 0.08, sweep: 0.36, hold: 0.14, trail: 0.48, seed: S + 53, emit: 0.48 },
    { cy: -31, R: R * 0.74, sy: 0.36, rot: -0.05, a0: -1.1, span: 6.4, w: 10, t0: 0.18, sweep: 0.32, hold: 0.12, trail: 0.42, seed: S + 97, emit: 0.42 },
  ];
  for (const ring of rings) {
    const u = t - ring.t0;
    if (u < 0 || u > ring.sweep + ring.hold + ring.trail + 0.05) continue;
    const head = ease.outCubic(seg(u, 0, ring.sweep)), tail = smooth(ring.sweep * 0.42, ring.sweep + ring.hold + ring.trail, u);
    const clampedTail = clamp(Math.max(tail, head - 4.2 / ring.span), 0, 1);
    b.drawSlashCrescent({ cx: 0, cy: ring.cy, R: ring.R, sy: ring.sy, rot: ring.rot, a0: ring.a0, a1: ring.a0 + ring.span, width: ring.w * (1 - tail * 0.48), head01: head, tail01: clampedTail, age01: seg(u, 0, ring.sweep + ring.hold + ring.trail), fade01: endFade * (0.94 + 0.06 * sh), seed: ring.seed, t, emitStrength: ring.emit, glowScale: 0.36 }, ramp);
  }
  const flareR = Math.exp(-Math.pow((t - 0.22) / 0.07, 2)), flareL = Math.exp(-Math.pow((t - 0.42) / 0.075, 2));
  if (flareR > 0.08) b.drawAnamorphicFlare(R * 0.94, -14, 30 * flareR, 12 * flareR, -0.08, flareR * 0.98, ramp);
  if (flareL > 0.08) b.drawAnamorphicFlare(-R * 0.92, -18, 32 * flareL, 12 * flareL, 0.08, flareL * 1.0, ramp);
  for (let i = 0; i < 18; i++) {
    const r = rng(S + 277, i), age = t - (0.06 + r.range(0, 0.42)), life = r.range(0.34, 0.62);
    if (age < 0 || age > life) continue;
    const u = age / life, k = 1 - u, ang = r.range(0, TAU) + age * r.range(6.8, 10.5);
    const rad = lerp(r.range(R * 0.45, R * 0.95), r.range(R * 0.85, R * 1.15), ease.outQuad(u));
    b.drawBladeShard(Math.cos(ang) * rad, Math.sin(ang) * rad * 0.36 - 4 - age * r.range(38, 72), -Math.sin(ang) * rad * 7.5, Math.cos(ang) * rad * 0.36 * 7.5 - 48, r.range(7, 15) * (0.45 + 0.55 * k), r.range(1.1, 2.1), r.sign() * r.range(1.8, 4.2), k * endFade, ramp);
  }
  for (let i = 0; i < 40; i++) {
    const r = rng(S + 641, i), age = t - (0.05 + r.range(0, 0.52)), life = r.range(0.32, 0.66);
    if (age < 0 || age > life) continue;
    const u = age / life, k = 1 - u, ang = r.range(0, TAU) + age * r.range(4.2, 7.6);
    const rad = lerp(r.range(R * 0.55, R * 0.95), r.range(R * 0.95, R * 1.24), ease.outQuad(u));
    b.drawSteelSpark(Math.cos(ang) * rad, Math.sin(ang) * rad * 0.36 - r.range(2, 26) - age * r.range(18, 42) + age * age * 46, -Math.sin(ang) * rad * 6.0, Math.cos(ang) * rad * 0.36 * 6.0 - 24 + age * 92, k * endFade, r.chance(0.24) ? 2.0 : r.range(1.0, 1.55), ramp, 0.62 + 0.38 * Math.sin(t * 36 + i * 2.9), r.chance(0.42));
  }
  b.flush();
}

function renderCkHeavySunder(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam), ramp = RAMPS.weapon, { H } = ramp;
  const S = ((fx?.seed ?? 59) | 0) * 47, R = 68, IMPACT = 0.16, sh = ckShimmer(t, S);
  const endFade = 1 - smooth(0.90, 1.16, t);
  if (endFade <= 0.01) return;
  const b = new WeaponBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty + (fx?.oy ?? 0), fx?.flip ? -1 : 1, [-92, 92, -126, 30]);

  if (t < 0.62) {
    const tail = smooth(IMPACT - 0.02, 0.52, t);
    b.drawSlashCrescent({ cx: -18, cy: -52, R: R * 1.02, sy: 0.72, rot: 0.12, a0: -2.42, a1: 0.88, width: 18 * (1 - tail * 0.45), head01: ease.outExpo(seg(t, 0, IMPACT + 0.02)), tail01: tail, age01: seg(t, 0, 0.56), fade01: endFade, seed: S + 13, t, emitStrength: 0.48, glowScale: 0.46 }, ramp);
  }
  const tImp = t - IMPACT;
  if (tImp >= 0) {
    const slamK = Math.exp(-Math.pow((tImp - 0.03) / 0.075, 2));
    const fissureFade = (1 - smooth(0.42, 0.96, tImp)) * endFade;
    const poolRx = lerp(22, 82, ease.outCubic(seg(tImp, 0, 0.24)));
    b.drawPool(6, 2, poolRx, poolRx * 0.34, (0.30 + 0.28 * slamK) * fissureFade * sh, ramp);
    for (const sc of makeGroundScars(S + 83, 10, 22, 70)) {
      const n = Math.floor(sc.pts.length * clamp((tImp - sc.t0) / sc.grow, 0, 1));
      for (let i = 1; i < n; i++) {
        const u = i / sc.pts.length, [x0, y0] = sc.pts[i - 1], [x1, y1] = sc.pts[i];
        const px0 = x0 + 6, py0 = y0 + 2, px1 = x1 + 6, py1 = y1 + 2;
        if (!b.inBounds(px1, py1, 4)) continue;
        const val = clamp((1.05 - 0.56 * u + slamK * 0.35) * fissureFade, 0, 1.05);
        if (val <= 0.08) continue;
        const idx = bladeToRampIndex(val);
        if (sc.wide && u < 0.62 && val > 0.22) b.line(px0, py0 + 1, px1, py1 + 1, H[Math.min(8, idx + 2)]);
        b.line(px0, py0, px1, py1, H[idx]);
        if (i % 3 === 0 && val > 0.30) b.glow(px1, py1, 5 + 6 * val, H[Math.max(1, idx)], 0.30 * val);
      }
    }
    b.draw2d.flushLines();
    if (tImp < 0.68) {
      const upU = seg(tImp, 0, 0.42), dieU = seg(tImp, 0.16, 0.64);
      const crownW = lerp(18, 66, ease.outCubic(upU)), crownH = lerp(16, 86, ease.outExpo(upU)) * (1 - ease.inQuad(dieU) * 0.28);
      b.drawField(7, 6 - crownW - 10, -crownH - 10, 6 + crownW + 10, 12, t, S, ramp.hFlat, [crownW, crownH, dieU, tImp], [sh, endFade, 0, 0]);
    }
    if (slamK > 0.06) {
      b.drawWeaponBloom(6, -4, 28, 48, 0.98 * slamK, ramp);
      b.drawAnamorphicFlare(6, -2, 54 * slamK, 24 * slamK, 0, slamK * 1.12, ramp);
    }
    for (let i = 0; i < 16; i++) {
      const r = rng(S + 389, i), age = tImp - r.range(0, 0.08), life = r.range(0.32, 0.62);
      if (age < 0 || age > life) continue;
      const k = 1 - age / life, ang = -r.range(0.18, Math.PI - 0.18), spd = r.range(85, 195);
      const drag = (1 - Math.exp(-age * 3.4)) / 3.4, dec = Math.exp(-age * 3.4);
      b.drawBladeShard(6 + Math.cos(ang) * spd * drag, -2 + Math.sin(ang) * spd * drag + age * age * 78, Math.cos(ang) * spd * dec, Math.sin(ang) * spd * dec + age * 156, r.range(7, 15) * (0.45 + 0.55 * k), r.range(1.4, 2.6), r.sign() * r.range(1.6, 4.0), k * endFade, ramp);
    }
    for (let i = 0; i < 42; i++) {
      const r = rng(S + 733, i), age = tImp - r.range(0, 0.09), life = r.range(0.38, 0.86);
      if (age < 0 || age > life) continue;
      const k = 1 - age / life, ang = -r.range(0.12, Math.PI - 0.12), spd = r.range(90, 230);
      const vx0 = Math.cos(ang) * spd, vy0 = Math.sin(ang) * spd;
      let py = -2 + vy0 * age + 120 * age * age, vy = vy0 + 240 * age;
      if (py > 6) { py = 6 - (py - 6) * 0.48; vy = -Math.abs(vy) * 0.48; }
      b.drawSteelSpark(6 + vx0 * age * 0.78, py, vx0 * 0.78, vy, k * endFade, r.chance(0.24) ? 2.0 : r.range(1.0, 1.55), ramp, 0.62 + 0.38 * Math.sin(t * 36 + i * 3.3), r.chance(0.34));
    }
  }
  b.flush();
}

function renderArmorBreakSunder(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam), ramp = RAMPS.armorBreak, { H } = ramp;
  const S = ((fx?.seed ?? 71) | 0) * 19, IMPACT_T = 0.20, T_END = 1.40;
  const endFade = 1 - smooth(1.08, T_END, t);
  if (endFade <= 0.01) return;
  const shim = ckShimmer(t, S + 3);
  const b = new WeaponBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty + (fx?.oy ?? 0), fx?.flip ? -1 : 1, [-88, 87, -122, 33]);

  if (t >= IMPACT_T - 0.02) {
    const poolFade = smooth(IMPACT_T - 0.02, IMPACT_T + 0.08, t) * (1 - smooth(0.55, 1.32, t));
    if (poolFade > 0.02) b.drawPool(0, 4, lerp(26, 68, ease.outExpo(seg(t, IMPACT_T, 0.70))), 18, 0.54 * poolFade * shim, ramp);
    const scarFade = 1 - smooth(0.62, 1.32, t);
    if (scarFade > 0.04) {
      for (const sc of makeGroundScars(S + 17, 7, 18, 48)) {
        const grow = ease.outExpo(seg(t, IMPACT_T + sc.t0, IMPACT_T + sc.t0 + sc.grow));
        const maxIdx = Math.floor((sc.pts.length - 1) * grow);
        for (let i = 0; i < maxIdx; i++) {
          const [ax, ay] = sc.pts[i], [bx, by] = sc.pts[i + 1];
          const hot = clamp((1 - (i / Math.max(1, sc.pts.length - 1)) * 0.65) * scarFade * (sc.wide ? 1 : 0.78), 0, 1);
          const x0 = clamp(ax, -88, 87), y0 = clamp(ay + 4, -122, 33), x1 = clamp(bx, -88, 87), y1 = clamp(by + 4, -122, 33);
          b.line(x0, y0, x1, y1, H[bladeToRampIndex(clamp(hot * 0.96, 0.20, 0.99))]);
          if (sc.wide && i % 2 === 0 && hot > 0.42) b.glow(x0, y0, 5.5, ramp.glowMid, 0.24 * hot);
        }
      }
      b.draw2d.flushLines();
    }
  }
  const slashU = seg(t, 0, 0.56);
  if (slashU > 0 && slashU < 1) {
    const fade01 = smooth(0, 0.05, slashU) * (1 - smooth(0.46, 1.0, slashU));
    b.drawSlashCrescent({ cx: 4, cy: -44, R: 60, sy: 0.90, rot: 0.14, a0: -0.78, a1: -4.18, width: 24, head01: ease.outExpo(clamp(slashU * 2.55, 0, 1)), tail01: ease.inQuad(clamp((slashU - 0.14) / 0.86, 0, 1)), age01: clamp((slashU - 0.18) / 0.82, 0, 1), fade01, seed: S + 29, t, emitStrength: 0.54, glowScale: 0.62 }, ramp);
  }
  if (t >= IMPACT_T - 0.02) {
    const flash = Math.exp(-Math.pow((t - IMPACT_T - 0.02) / 0.095, 2));
    if (flash > 0.05) {
      b.drawWeaponBloom(0, -20, 28, 56, flash * 1.05, ramp);
      b.drawAnamorphicFlare(0, -20, 52 * flash + 12, 34 * flash + 8, -0.22, flash * 1.08, ramp);
      b.drawAnamorphicFlare(0, -20, 32 * flash + 6, 18 * flash + 4, 0.62, flash * 0.84, ramp);
    }
    for (const shCfg of [[IMPACT_T, 0.42, -18, 14, 62, 8, 28, -0.32, 6.5, 2.2, S + 53], [IMPACT_T + 0.05, 0.48, -14, 12, 54, 7, 22, 0.36, 5.2, 1.8, S + 79]]) {
      const su = seg(t, shCfg[0], shCfg[0] + shCfg[1]);
      if (su <= 0 || su >= 1) continue;
      const k = ease.outExpo(su), rx = lerp(shCfg[3], shCfg[4], k), ry = lerp(shCfg[5], shCfg[6], k), bw = lerp(shCfg[8], shCfg[9], su);
      const env = smooth(0, 0.14, su) * (1 - ease.inQuad(seg(su, 0.28, 1.0)));
      if (env > 0.04) b.drawField(5, -rx - bw - 6, shCfg[2] - ry - Math.abs(Math.sin(shCfg[7])) * rx - bw - 6, rx + bw + 6, shCfg[2] + ry + Math.abs(Math.sin(shCfg[7])) * rx + bw + 6, t, shCfg[10], ramp.hFlat, [0, shCfg[2], rx, ry], [shCfg[7], bw, su, env], [0, 0.48, 0, 0]);
    }
  }
  if (t >= IMPACT_T) {
    for (let i = 0; i < 14; i++) {
      const r = rng(S + 109, i), dur = r.range(0.55, 1.05), su = seg(t, IMPACT_T + r.range(0, 0.04), IMPACT_T + dur);
      if (su <= 0 || su >= 1) continue;
      const ang = r.range(-Math.PI * 0.94, -Math.PI * 0.06), spd = r.range(64, 148), vx = Math.cos(ang) * spd, vy = Math.sin(ang) * spd, age = su * dur;
      const sx = vx * age * (1 - 0.25 * su), sy = Math.min(18, -20 + vy * age + 135 * age * age);
      const life = smooth(0, 0.06, su) * (1 - ease.inQuad(seg(su, 0.45, 1.0))) * endFade;
      if (i % 2 === 0 && b.inBounds(sx, sy, 4)) {
        const rot = ang + su * r.range(-7, 7), ca = Math.cos(rot), sa = Math.sin(rot), len = r.range(2.6, 4.4) * (0.65 + 0.35 * life);
        b.line(sx - ca * len, sy - sa * len, sx + ca * len, sy + sa * len, life > 0.55 ? H[1] : H[3]);
        b.line(sx - ca * len * 0.6 - sa * len * 0.55, sy - sa * len * 0.6 + ca * len * 0.55, sx + ca * len * 0.8, sy + sa * len * 0.8, H[4]);
        b.glow(sx, sy, 4.2 + len, ramp.glowMid, 0.28 * life);
      } else {
        b.drawBladeShard(clamp(sx, -82, 81), clamp(sy, -116, 27), vx, vy + 220 * age, r.range(6, 12), r.range(1.1, 1.8), r.range(-2.2, 2.2), life, ramp);
      }
    }
    for (let i = 0; i < 36; i++) {
      const r = rng(S + 163, i), born = IMPACT_T + r.range(0, 0.08), dur = r.range(0.45, 1.12);
      const su = seg(t, born, Math.min(T_END, born + dur));
      if (su <= 0 || su >= 1) continue;
      const ang = r.range(-Math.PI * 0.96, -Math.PI * 0.04), spd = r.range(42, 136), vx = Math.cos(ang) * spd, vy0 = Math.sin(ang) * spd, age = su * dur;
      let py = -18 + vy0 * age + 150 * age * age, vy = vy0 + 300 * age;
      if (py > 10) { py = 10 - (py - 10) * 0.42; vy = -Math.abs(vy) * 0.42; }
      b.drawSteelSpark(vx * age * (1 - 0.20 * su), py, vx, vy, (1 - ease.inQuad(su)) * endFade, i % 4 === 0 ? 2.1 : 1.1, ramp, 0.55 + 0.45 * Math.sin(t * r.range(16, 28) + i * 1.9), false);
    }
  }
  const impactU = seg(t, IMPACT_T, T_END);
  if (impactU > 0 && impactU < 0.35) b.glow(0, -18, 22, ramp.glowHot, (1 - impactU / 0.35) * 0.28);
  b.flush();
}

function renderPowerBreakRend(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam), ramp = RAMPS.powerBreak;
  const S = ((fx?.seed ?? 83) | 0) * 23, IMPACT_T = 0.18, T_END = 1.35;
  const endFade = 1 - smooth(1.04, T_END, t);
  if (endFade <= 0.01) return;
  const shim = ckShimmer(t, S + 7);
  const b = new WeaponBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty - 11 + (fx?.oy ?? 0), fx?.flip ? -1 : 1, [-94, 93, -82, 57]);

  const glintU = seg(t, 0, 0.16);
  if (glintU > 0 && glintU < 1) {
    const g = Math.sin(glintU * Math.PI);
    b.drawAnamorphicFlare(56, -26, 20 * g + 4, 11 * g + 2, -0.32, g * 0.92, ramp);
  }
  const slashU = seg(t, 0.03, 0.54);
  if (slashU > 0 && slashU < 1) {
    b.drawSlashCrescent({ cx: 4, cy: 8, R: 72, sy: 0.44, rot: -0.26, a0: -0.32, a1: -2.92, width: 24, head01: ease.outExpo(clamp(slashU * 2.75, 0, 1)), tail01: ease.inQuad(clamp((slashU - 0.14) / 0.86, 0, 1)), age01: clamp((slashU - 0.18) / 0.82, 0, 1), fade01: smooth(0, 0.05, slashU) * (1 - smooth(0.45, 1.0, slashU)), seed: S + 31, t, emitStrength: 0.54, glowScale: 0.62 }, ramp);
  }
  const echoU = seg(t, 0.10, 0.56);
  if (echoU > 0 && echoU < 1) {
    b.drawSlashCrescent({ cx: -2, cy: -2, R: 58, sy: 0.36, rot: -0.22, a0: -0.45, a1: -2.75, width: 13, head01: ease.outExpo(clamp(echoU * 2.45, 0, 1)), tail01: ease.inQuad(clamp((echoU - 0.16) / 0.84, 0, 1)), age01: clamp((echoU - 0.20) / 0.80, 0, 1), fade01: smooth(0, 0.06, echoU) * (1 - smooth(0.42, 1.0, echoU)) * 0.82, seed: S + 59, t, emitStrength: 0.44, glowScale: 0.42 }, ramp);
  }
  if (t >= IMPACT_T - 0.03) {
    const tearU = seg(t, IMPACT_T - 0.02, 0.92);
    if (tearU > 0 && tearU < 1) {
      const tearGrow = ease.outExpo(clamp(tearU * 4.5, 0, 1));
      const tearFade = smooth(0, 0.06, tearU) * (1 - ease.inQuad(seg(tearU, 0.32, 1.0)));
      const tx1 = lerp(58, -62, tearGrow), ty1 = lerp(-28, 12, tearGrow);
      b.drawField(4, Math.min(58, tx1) - 14, Math.min(-28, ty1) - 14, Math.max(58, tx1) + 14, Math.max(-28, ty1) + 14, t, S + 89, ramp.hFlat, [58, -28, tx1, ty1], [tearFade * shim, 1, 0.56, 0]);
    }
    const flash = Math.exp(-Math.pow((t - IMPACT_T - 0.015) / 0.085, 2));
    if (flash > 0.05) {
      b.drawWeaponBloom(-2, -10, 26, 54, flash * 1.04, ramp);
      b.drawAnamorphicFlare(-2, -10, 68 * flash + 12, 24 * flash + 6, -0.32, flash * 1.08, ramp);
    }
  }
  if (t >= IMPACT_T - 0.01) {
    for (let i = 0; i < 14; i++) {
      const r = rng(S + 131, i), born = IMPACT_T + r.range(0, 0.05), dur = r.range(0.38, 0.86), su = seg(t, born, born + dur);
      if (su <= 0 || su >= 1) continue;
      const ang = Math.PI - 0.28 + r.range(-0.62, 0.62), spd = r.range(68, 165), vx = Math.cos(ang) * spd, vy = Math.sin(ang) * spd, age = su * dur;
      b.drawBladeShard(r.range(-18, 22) + vx * age * (1 - 0.22 * su), -10 + r.range(-12, 12) + vy * age + 42 * age * age, vx, vy, r.range(7, 15), r.range(1.0, 1.9), r.range(-2.6, 2.6), smooth(0, 0.08, su) * (1 - ease.inQuad(seg(su, 0.40, 1.0))) * endFade, ramp);
    }
  }
  if (t >= IMPACT_T) {
    for (let i = 0; i < 34; i++) {
      const r = rng(S + 193, i), born = IMPACT_T + r.range(0, 0.09), dur = r.range(0.42, 1.08), su = seg(t, born, Math.min(T_END, born + dur));
      if (su <= 0 || su >= 1) continue;
      const ang = Math.PI - 0.26 + r.range(-1.15, 1.15), spd = r.range(40, 142), vx = Math.cos(ang) * spd, vy0 = Math.sin(ang) * spd, age = su * dur;
      b.drawSteelSpark(r.range(-14, 18) + vx * age * (1 - 0.24 * su), -10 + r.range(-12, 12) + vy0 * age + 68 * age * age, vx, vy0 + 136 * age, (1 - ease.inQuad(su)) * endFade, i % 4 === 0 ? 2.0 : 1.1, ramp, 0.52 + 0.48 * Math.sin(t * r.range(18, 30) + i * 2.3), false);
    }
  }
  b.flush();
}

function renderCkSwordAura(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam), ramp = RAMPS.weapon;
  const D = 3.0, phase = wrap(t, D) / D, S = ((fx?.seed ?? 67) | 0) * 37, SPREAD = 34, HMAX = 124;
  const sh = ckLoopShimmer(phase, S);
  const b = new WeaponBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty + (fx?.oy ?? 0), fx?.flip ? -1 : 1, [-76, 76, -144, 24]);

  b.drawPool(0, 2, SPREAD * 1.38, SPREAD * 0.42, 0.30 * sh, ramp);
  b.glow(0, -16, 30, ramp.glowDeep, 0.22 * sh);
  b.drawField(8, -Math.min(66, Math.ceil(SPREAD * 1.55)), -Math.min(134, Math.ceil(HMAX * 0.88)), Math.min(66, Math.ceil(SPREAD * 1.55)), 12, t, S, ramp.hFlat, [SPREAD, HMAX, phase, sh]);

  loopedParticles(t, D, 14, S + 149, (r) => ({ ang0: r.range(0, TAU), r0: r.range(SPREAD * 0.42, SPREAD * 0.96), spin: r.sign() * r.range(1.6, 3.2), vy: -r.range(46, 82), len: r.range(6, 12), w: r.range(1.0, 1.8), curl: r.sign() * r.range(1.4, 3.4), life: r.range(0.55, 1.05) }), (q, age) => {
    const u = age / q.life, env = smooth(0, 0.16, u) * (1 - smooth(0.58, 1, u));
    if (env <= 0.03) return;
    const ang = q.ang0 + age * q.spin, rad = q.r0 * (1 - u * 0.24);
    b.drawBladeShard(Math.cos(ang) * rad, Math.sin(ang) * rad * 0.34 + q.vy * age, -Math.sin(ang) * rad * q.spin, q.vy, q.len * (0.5 + 0.5 * env), q.w, q.curl, env, ramp);
  });
  loopedParticles(t, D, 44, S + 281, (r) => ({ ang0: r.range(0, TAU), r0: r.range(6, SPREAD * 0.92), r1: r.range(SPREAD * 0.55, SPREAD * 1.48), spin: r.sign() * r.range(1.6, 3.8), rise: r.range(HMAX * 0.55, HMAX * 1.02), wobA: r.range(1.2, 4.2), wobF: r.range(3.0, 6.2), ph: r.range(0, TAU), size: r.chance(0.24) ? 2.1 : r.range(1.0, 1.5), warm: r.chance(0.20), life: r.range(1.3, 2.4) }), (q, age) => {
    const u = age / q.life, env = smooth(0, 0.12, u) * (1 - smooth(0.68, 1, u));
    if (env <= 0.02) return;
    const ang = q.ang0 + age * q.spin, rad = lerp(q.r0, q.r1, ease.outQuad(u)), tw = 0.58 + 0.42 * Math.sin(age * 16 + q.ph);
    b.drawSteelSpark(Math.cos(ang) * rad + Math.sin(age * q.wobF + q.ph) * q.wobA, Math.sin(ang) * rad * 0.32 - q.rise * ease.outSine(u), -Math.sin(ang) * rad * q.spin * 0.45, -(q.rise / q.life) * 0.45, clamp((1 - u * 0.58) * env * (0.8 + 0.25 * tw), 0, 1), q.size, ramp, tw, !q.warm);
  });
  b.flush();
}

// ============================================================================
// PHYSICAL MELEE STRIKES (10): Sword, Claw, Blunt, Dagger, Spear, Staff, Bow, Axe, Whip, Fist
// ============================================================================
function renderCkSwordCleave(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam), kit = KITS.sword, windKit = KITS.wind;
  const S = ((fx?.seed ?? 13) | 0) * 29, R = 68, endFade = 1 - smooth(0.64, 0.84, t);
  if (endFade <= 0.01) return;
  const b = new WeaponBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty - 11 + (fx?.oy ?? 0), fx?.flip ? -1 : 1, [-92, 92, -66, 58]);
  const cx = -6, cy = 2, sy = 0.56, rot = -0.24, a0 = -2.46, a1 = 0.94, span = a1 - a0;

  const washK = smooth(0.03, 0.14, t) * (1 - smooth(0.36, 0.74, t));
  if (washK > 0.02) b.drawPool(4, 34, 62, 16, 0.24 * washK, kit, 0.60);
  if (t < 0.13) {
    const wu = smooth(0, 0.035, t) * (1 - smooth(0.06, 0.12, t));
    const [sx, sy0] = pointOnArc(cx, cy, R * 0.94, sy, rot, a0 + 0.12);
    b.drawAnamorphicFlare(sx, sy0, 18 * wu, 7 * wu, rot - 0.45, wu * 0.92, kit);
  }
  const tWind = t - 0.04;
  if (tWind >= 0 && tWind < 0.62) {
    const tlW = smooth(0.10, 0.54, tWind);
    b.drawBeveledBladeWave({ cx: cx + 3, cy: cy + 4, R: R * 0.84, sy: sy * 0.96, rot: rot + 0.04, a0: a0 + span * 0.10, a1: a1 - span * 0.04, width: 14 * (1 - tlW * 0.48), head01: ease.outExpo(seg(tWind, 0, 0.13)), tail01: tlW, age01: clamp(seg(tWind, 0, 0.58) + 0.18, 0, 1), fade01: endFade * 0.76, t, seed: S + 41, emit: 0.22, glowScale: 0.24, scallop: 0.9 }, kit);
  }
  const tMain = t - 0.02;
  if (tMain >= 0 && tMain < 0.68) {
    const tail = smooth(0.11, 0.58, tMain);
    b.drawBeveledBladeWave({ cx, cy, R, sy, rot, a0, a1, width: 24 * (1 - tail * 0.42), head01: ease.outExpo(seg(tMain, 0, 0.10)), tail01: tail, age01: seg(tMain, 0, 0.64), fade01: endFade, t, seed: S + 11, emit: 0.44, glowScale: 0.44, scallop: 0.65 }, kit);
  }
  if (t >= 0.08 && t < 0.56) {
    const halfL = lerp(10, 56, ease.outExpo(seg(t, 0.08, 0.14))), sa = -0.32;
    const seamLife = smooth(0.08, 0.12, t) * (1 - smooth(0.24, 0.54, t));
    b.drawCutSeam(12 - Math.cos(sa) * halfL, 4 - Math.sin(sa) * halfL, 12 + Math.cos(sa) * halfL, 4 + Math.sin(sa) * halfL, lerp(4.2, 1.4, seg(t, 0.08, 0.54)), 3.5, seamLife * endFade, kit, 0.52);
  }
  for (let i = 0; i < 10; i++) {
    const r = rng(S + 227, i), uArc = r.range(0.22, 0.96), age = t - (0.03 + uArc * 0.09 + r.range(0, 0.04)), life = r.range(0.32, 0.58);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, ang = a0 + span * uArc, [bx, by] = pointOnArc(cx, cy, R - r.range(-3, 8), sy, rot, ang), [tx, ty] = tangentOnArc(R, sy, rot, ang, 1);
    const spd = r.range(56, 130), drag = (1 - Math.exp(-age * 3.8)) / 3.8;
    b.drawSilkyWindRibbon(bx + tx * spd * drag, by + ty * spd * drag, tx * spd, ty * spd, r.range(12, 24) * (0.45 + 0.55 * k), r.range(1.2, 2.2), r.sign() * r.range(2.0, 5.0), k * endFade, windKit);
  }
  const [apexX, apexY] = pointOnArc(cx, cy, R - 3, sy, rot, a1 - 0.08);
  const flashK = Math.exp(-Math.pow((t - 0.13) / 0.055, 2));
  if (flashK > 0.06) b.drawAnamorphicFlare(apexX, apexY, 34 * flashK, 14 * flashK, rot + 0.12, flashK * 1.05, kit);
  for (let i = 0; i < 24; i++) {
    const r = rng(S + 523, i), uArc = i < 14 ? r.range(0.74, 1.0) : r.range(0.26, 0.82), age = t - (0.04 + uArc * 0.08 + r.range(0, 0.04)), life = r.range(0.24, 0.56);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, ang = a0 + span * uArc, [bx, by] = pointOnArc(cx, cy, R - r.range(0, 6), sy, rot, ang), [tx, ty] = tangentOnArc(R, sy, rot, ang, 1);
    const dirA = Math.atan2(ty, tx) + r.range(-0.58, 0.58), spd = r.range(95, 215), drag = (1 - Math.exp(-age * 4.2)) / 4.2, dec = Math.exp(-age * 4.2);
    b.drawFacetShard(bx + Math.cos(dirA) * spd * drag, by + Math.sin(dirA) * spd * drag + age * age * 44, Math.cos(dirA) * spd * dec, Math.sin(dirA) * spd * dec + age * 88, r.chance(0.28) ? 2.2 : r.range(1.0, 1.6), k * endFade, kit);
  }
  b.flush();
}

function renderCkClawRend(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam), kit = KITS.claw;
  const S = ((fx?.seed ?? 23) | 0) * 31, R = 58, endFade = 1 - smooth(0.66, 0.86, t);
  if (endFade <= 0.01) return;
  const b = new WeaponBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty - 11 + (fx?.oy ?? 0), fx?.flip ? -1 : 1, [-84, 84, -70, 70]);
  const TALONS = [[-20, -20, 0.92, 7.5, 0], [-7, -7, 1.0, 9.5, 0.025], [7, 7, 1.02, 9.5, 0.048], [20, 20, 0.90, 7.2, 0.072]];

  for (let i = 0; i < 4; i++) {
    const [ox, oy, rMul, w, delay] = TALONS[i], u = t - delay;
    if (u >= 0 && u <= 0.60) {
      const tail = smooth(0.09, 0.50, u);
      b.drawBeveledBladeWave({ cx: -14 + ox, cy: -10 + oy, R: R * rMul, sy: 0.44, rot: 0.72, a0: -1.85, a1: 0.72, width: w * (1 - tail * 0.40), head01: ease.outExpo(seg(u, 0, 0.11)), tail01: tail, age01: seg(u, 0, 0.56), fade01: endFade, t, seed: S + i * 29, emit: 0.44, glowScale: i === 1 || i === 2 ? 0.34 : 0.20, scallop: 0.85 }, kit);
    }
    const gStart = delay + 0.06;
    if (t >= gStart && t <= gStart + 0.62) {
      const gLife = smooth(gStart, gStart + 0.05, t) * (1 - smooth(gStart + 0.24, gStart + 0.58, t));
      const halfL = lerp(6, i === 1 || i === 2 ? 44 : 35, ease.outExpo(seg(t, gStart, gStart + 0.08))), ang = -0.78;
      const cx = ox * 0.72, cy = oy * 0.72;
      b.drawCutSeam(cx - Math.cos(ang) * halfL, cy - Math.sin(ang) * halfL, cx + Math.cos(ang) * halfL, cy + Math.sin(ang) * halfL, (w * 0.26) * gLife, 4.5, gLife * endFade, kit, 0.48);
    }
  }
  const snap1 = Math.exp(-Math.pow((t - 0.11) / 0.045, 2)), snap2 = Math.exp(-Math.pow((t - 0.17) / 0.055, 2));
  if (snap1 > 0.06) b.drawAnamorphicFlare(-8, -8, 28 * snap1, 10 * snap1, -0.78, snap1, kit);
  if (snap2 > 0.06) b.drawAnamorphicFlare(10, 10, 32 * snap2, 12 * snap2, -0.78, snap2 * 1.05, kit);
  for (let i = 0; i < 26; i++) {
    const r = rng(S + 479, i), talon = TALONS[i % 4], age = t - (talon[4] + 0.04 + r.range(0, 0.07)), life = r.range(0.24, 0.56);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, dirA = 2.36 + r.range(-0.55, 0.55), spd = r.range(95, 210), drag = (1 - Math.exp(-age * 4.2)) / 4.2, dec = Math.exp(-age * 4.2);
    b.drawFacetShard(talon[0] * 0.6 + r.range(-14, 14) + Math.cos(dirA) * spd * drag, talon[1] * 0.6 + r.range(-14, 14) + Math.sin(dirA) * spd * drag + age * age * 40, Math.cos(dirA) * spd * dec, Math.sin(dirA) * spd * dec + age * 80, r.chance(0.28) ? 2.1 : r.range(1.0, 1.6), k * endFade, kit);
  }
  b.flush();
}

function renderCkBluntCrush(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam), kit = KITS.blunt, steelKit = KITS.sword, { H } = kit;
  const S = ((fx?.seed ?? 57) | 0) * 41, R = 62, IMPACT = 0.13, endFade = 1 - smooth(0.58, 0.78, t);
  if (endFade <= 0.01) return;
  const b = new WeaponBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty + (fx?.oy ?? 0), fx?.flip ? -1 : 1, [-92, 92, -104, 44]);

  if (t < 0.38) {
    const tail = smooth(IMPACT - 0.03, 0.34, t);
    b.drawBeveledBladeWave({ cx: -18, cy: -44, R: R * 0.98, sy: 0.72, rot: 0.08, a0: -2.35, a1: 0.86, width: 24 * (1 - tail * 0.45), head01: ease.outExpo(seg(t, 0, IMPACT + 0.015)), tail01: tail, age01: seg(t, 0, 0.36), fade01: endFade, t, seed: S + 11, emit: 0.32, glowScale: 0.28, scallop: 0.25 }, kit);
  }
  const ti = t - IMPACT;
  if (ti >= 0) {
    const ix = 10, iy = -4, crunchK = Math.exp(-Math.pow((ti - 0.025) / 0.055, 2));
    if (ti < 0.28) {
      const spK = smooth(0, 0.02, ti) * (1 - smooth(0.08, 0.26, ti));
      b.drawImpactSpikes(ix, iy, 9, lerp(3, 18, seg(ti, 0, 0.22)), lerp(16, 48, ease.outExpo(seg(ti, 0, 0.14))), 3.6, 0.26, spK * endFade, S + 71, kit, 0.44);
    }
    for (const w of [{ delay: 0, life: 0.32, r0: 12, r1: 58, sy: 0.72, rot: -0.18, a0: -2.35, a1: 0.55, thick: 2.6 }, { delay: 0.03, life: 0.36, r0: 10, r1: 70, sy: 0.36, rot: 0, a0: -2.85, a1: 0.25, thick: 2.2 }, { delay: 0.06, life: 0.34, r0: 14, r1: 64, sy: 0.58, rot: 0.14, a0: -0.65, a1: 1.95, thick: 1.8 }]) {
      const u = seg(ti, w.delay, w.delay + w.life);
      if (u <= 0 || u >= 1) continue;
      const rr = lerp(w.r0, w.r1, ease.outExpo(u)), life = (1 - ease.inQuad(u)) * endFade, th = w.thick * (1 - u * 0.5), cy = iy + (w.sy < 0.4 ? 10 : 0);
      let prev = null;
      for (let i = 0; i <= 18; i++) {
        const f = i / 18, bell = Math.sin(f * Math.PI), pt = pointOnArc(ix, cy, rr, w.sy, w.rot, lerp(w.a0, w.a1, f));
        if (prev && bell >= 0.08 && b.inBounds(pt[0], pt[1], 2)) {
          const val = bell * life, idx = val > 0.72 ? 1 : val > 0.45 ? 3 : 5;
          b.line(prev[0], prev[1], pt[0], pt[1], H[idx], Math.max(0.6, th * 0.45));
        }
        prev = pt;
      }
    }
    if (ti < 0.34) {
      const crackLife = smooth(0, 0.02, ti) * (1 - smooth(0.14, 0.33, ti)), hl = lerp(8, 52, ease.outExpo(seg(ti, 0, 0.07)));
      b.drawCutSeam(ix - hl, iy + 6, ix + hl, iy + 6, 3.2 * crackLife, -3.5, crackLife * endFade, kit, 0.40);
    }
    if (crunchK > 0.06) b.drawAnamorphicFlare(ix, iy, 46 * crunchK, 22 * crunchK, -0.14, crunchK * 1.02, kit);
    for (let i = 0; i < 30; i++) {
      const r = rng(S + 419, i), age = ti - r.range(0, 0.04), life = r.range(0.22, 0.56);
      if (age < 0 || age > life) continue;
      const k = 1 - age / life, ang = r.range(-Math.PI + 0.14, -0.14), spd = r.range(125, 285), drag = (1 - Math.exp(-age * 4.0)) / 4.0, dec = Math.exp(-age * 4.0);
      let py = iy + Math.sin(ang) * (5 + spd * drag) + age * age * 125, vy = Math.sin(ang) * spd * dec + age * 250;
      if (py > 14) { py = 14 - (py - 14) * 0.45; vy = -Math.abs(vy) * 0.45; }
      b.drawSparkStreak(ix + Math.cos(ang) * (5 + spd * drag), py, Math.cos(ang) * spd * dec, vy, 1.15, k * endFade, kit, i % 3 === 0 ? steelKit : kit);
    }
    for (let i = 0; i < 12; i++) {
      const r = rng(S + 683, i), age = ti - r.range(0, 0.04), life = r.range(0.26, 0.58);
      if (age < 0 || age > life) continue;
      const k = 1 - age / life, ang = -r.range(0.20, Math.PI - 0.20), spd = r.range(90, 210), drag = (1 - Math.exp(-age * 3.4)) / 3.4, dec = Math.exp(-age * 3.4);
      b.drawFacetShard(ix + Math.cos(ang) * (6 + spd * drag), iy + Math.sin(ang) * (6 + spd * drag) + age * age * 135, Math.cos(ang) * spd * dec, Math.sin(ang) * spd * dec + age * 270, r.chance(0.4) ? 2.2 : 1.5, k * endFade, i % 2 === 0 ? steelKit : kit);
    }
  }
  b.flush();
}

function renderCkDaggerFlurry(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam), kit = KITS.dagger, steelKit = KITS.sword;
  const S = ((fx?.seed ?? 71) | 0) * 31, endFade = 1 - smooth(0.66, 0.85, t);
  if (endFade <= 0.01) return;
  const b = new WeaponBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty - 11 + (fx?.oy ?? 0), fx?.flip ? -1 : 1, [-84, 84, -66, 66]);
  const CUTS = [[-16, -18, 62, -0.52, 5.5, 0, 44, -0.45, 1], [14, -4, 66, 2.55, -5.5, 0.08, 46, 0.42, -1], [-8, 14, 68, -0.22, 6.0, 0.16, 48, -0.20, 1], [18, -14, 64, 2.22, -5.0, 0.24, 45, 0.65, -1], [0, 0, 86, -0.64, 4.0, 0.33, 56, -0.58, 1]];

  for (let i = 0; i < 5; i++) {
    const [cx, cy, len, ang, bow, delay, arcR, arcRot, dir] = CUTS[i], u = t - delay;
    if (u < 0 || u > 0.48) continue;
    const isFin = i === 4;
    if (u < 0.30) {
      const tl = smooth(0.055, 0.26, u);
      b.drawBeveledBladeWave({ cx: cx * 0.5, cy: cy * 0.5, R: arcR, sy: 0.36, rot: arcRot, a0: dir > 0 ? -1.85 : 1.85, a1: dir > 0 ? 0.75 : -0.75, width: (isFin ? 11.5 : 8.5) * (1 - tl * 0.45), head01: ease.outExpo(seg(u, 0, 0.065)), tail01: tl, age01: seg(u, 0, 0.28), fade01: endFade, t, seed: S + i * 29, emit: 0.42, glowScale: isFin ? 0.36 : 0.20, scallop: 0.55 }, kit);
    }
    const cLife = smooth(0.01, 0.035, u) * (1 - smooth(0.16, 0.44, u)), hl = lerp(10, len * 0.5, ease.outExpo(seg(u, 0.01, 0.07)));
    b.drawCutSeam(cx - Math.cos(ang) * hl, cy - Math.sin(ang) * hl, cx + Math.cos(ang) * hl, cy + Math.sin(ang) * hl, (isFin ? 3.4 : 2.3) * cLife, bow, cLife * endFade, kit, 0.50);
    const glK = Math.exp(-Math.pow((u - 0.045) / 0.036, 2));
    if (glK > 0.08) b.drawAnamorphicFlare(cx, cy, (isFin ? 36 : 22) * glK, (isFin ? 14 : 8) * glK, ang, glK, kit);
  }
  for (let i = 0; i < 30; i++) {
    const r = rng(S + 491, i), cut = CUTS[i % 5], age = t - (cut[5] + 0.02 + r.range(0, 0.04)), life = r.range(0.18, 0.42);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, dirA = cut[3] + (i % 2 === 0 ? 0 : Math.PI) + r.range(-0.45, 0.45), spd = r.range(120, 260), drag = (1 - Math.exp(-age * 4.8)) / 4.8, dec = Math.exp(-age * 4.8);
    b.drawSparkStreak(cut[0] + Math.cos(dirA) * (4 + spd * drag), cut[1] + Math.sin(dirA) * (4 + spd * drag) + age * age * 40, Math.cos(dirA) * spd * dec, Math.sin(dirA) * spd * dec + age * 80, 1.05, k * endFade, kit, i % 4 === 0 ? steelKit : kit);
  }
  b.flush();
}

function renderCkSpearPierce(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam), kit = KITS.spear, steelKit = KITS.sword;
  const S = ((fx?.seed ?? 83) | 0) * 37, LEN = 140, endFade = 1 - smooth(0.58, 0.79, t);
  if (endFade <= 0.01) return;
  const b = new WeaponBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty - 11 + (fx?.oy ?? 0), fx?.flip ? -1 : 1, [-54, 152, -54, 54]);

  if (t < 0.13) {
    const wu = smooth(0, 0.03, t) * (1 - smooth(0.06, 0.12, t));
    b.drawAnamorphicFlare(-10, 0, 26 * wu, 10 * wu, 0, wu * 0.95, kit);
  }
  const tb = t - 0.025;
  if (tb >= 0 && tb < 0.56) {
    const tipX = lerp(-4, LEN, ease.outExpo(seg(tb, 0, 0.085))), tailX = lerp(-44, LEN * 0.82, smooth(0.09, 0.48, tb));
    const ageB = seg(tb, 0, 0.52), maxH = lerp(12.5, 4.5, ageB);
    b.drawField(9, tailX - 4, -maxH - 4, tipX + 4, maxH + 4, t, S, kit.hFlat, [tailX, Math.max(8, tipX - tailX), maxH, ageB], [endFade, 0, 0, 0]);
    const glEnv = (1 - smooth(0.22, 0.42, tb)) * endFade;
    if (glEnv > 0.03 && tipX - tailX > 26) b.glow(lerp(tailX + 18, tipX - 6, 0.75), 0, 22, kit.glowMid, 0.34 * glEnv);
  }
  for (const c of [{ apex: 48, born: 0.05, life: 0.38, len0: 14, len1: 42, sp0: 8, sp1: 36, thick: 5.5 }, { apex: 108, born: 0.09, life: 0.36, len0: 12, len1: 34, sp0: 7, sp1: 28, thick: 4.5 }]) {
    const u = seg(t, c.born, c.born + c.life);
    if (u <= 0 || u >= 1) continue;
    const easeU = ease.outExpo(u), wl = lerp(c.len0, c.len1, easeU), spY = lerp(c.sp0, c.sp1, easeU), th = lerp(c.thick, 1.4, u);
    const env = smooth(0, 0.14, u) * (1 - ease.inQuad(seg(u, 0.24, 1.0)));
    if (env > 0.04) b.drawField(9, c.apex + u * 16 - wl - 6, -spY - th - 4, c.apex + u * 16 + 6, spY + th + 4, t, S, kit.hFlat, [c.apex + u * 16, 0, wl, spY], [th, u, env, 1]);
  }
  const impK = Math.exp(-Math.pow((t - 0.11) / 0.052, 2));
  if (impK > 0.06) b.drawAnamorphicFlare(Math.min(LEN * 0.78, 108), 0, 44 * impK, 18 * impK, 0, impK * 1.06, kit);
  for (let i = 0; i < 8; i++) {
    const r = rng(S + 271, i), age = t - (0.05 + r.range(0, 0.10)), life = r.range(0.24, 0.46);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, y0 = r.range(-18, 18), x0 = r.range(-10, 46), vx0 = r.range(190, 310), drag = (1 - Math.exp(-age * 3.5)) / 3.5;
    b.drawSilkyWindRibbon(x0 + vx0 * drag, y0 + y0 * age * 0.8, vx0, y0 * 0.8, r.range(14, 26) * (0.45 + 0.55 * k), 1.3, r.sign() * 1.4, k * endFade, kit);
  }
  for (let i = 0; i < 24; i++) {
    const r = rng(S + 563, i), age = t - (0.06 + r.range(0, 0.09)), life = r.range(0.20, 0.48);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, back = i < 8, ang = back ? Math.PI + r.range(-0.55, 0.55) : r.range(-0.38, 0.38);
    const spd = back ? r.range(95, 185) : r.range(150, 290), sx = back ? r.range(14, 42) : r.range(36, 98), drag = (1 - Math.exp(-age * 4.2)) / 4.2, dec = Math.exp(-age * 4.2);
    b.drawSparkStreak(sx + Math.cos(ang) * spd * drag, r.range(-6, 6) + Math.sin(ang) * spd * drag + age * age * 34, Math.cos(ang) * spd * dec, Math.sin(ang) * spd * dec + age * 68, 1.15, k * endFade, kit, i % 3 === 0 ? steelKit : kit);
  }
  b.flush();
}

function renderCkStaffStrike(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam), kit = KITS.staff;
  const S = ((fx?.seed ?? 97) | 0) * 29, IMPACT = 0.12, endFade = 1 - smooth(0.66, 0.87, t);
  if (endFade <= 0.01) return;
  const b = new WeaponBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty - 11 + (fx?.oy ?? 0), fx?.flip ? -1 : 1, [-84, 84, -66, 66]);

  if (t < 0.38) {
    const tail = smooth(IMPACT - 0.02, 0.34, t);
    b.drawBeveledBladeWave({ cx: -14, cy: 4, R: 50, sy: 0.62, rot: -0.34, a0: -2.25, a1: 0.68, width: 13 * (1 - tail * 0.46), head01: ease.outExpo(seg(t, 0, IMPACT + 0.02)), tail01: tail, age01: seg(t, 0, 0.36), fade01: endFade, t, seed: S + 11, emit: 0.38, glowScale: 0.32, scallop: 0.2 }, kit);
  }
  const ti = t - IMPACT;
  if (ti >= 0) {
    const ix = 14, iy = -2, chimeK = Math.exp(-Math.pow((ti - 0.03) / 0.062, 2));
    for (const [d0, dur, r0, r1, sides, rot, t0, t1, easeFn] of [[0, 0.52, 8, 52, 8, ti * 0.9, 4.2, 1.3, ease.outExpo], [0.04, 0.58, 6, 36, 4, Math.PI * 0.25 - ti * 1.4, 3.6, 1.1, ease.outCubic]]) {
      const ru = seg(ti, d0, d0 + dur);
      if (ru <= 0 || ru >= 1) continue;
      const rr = lerp(r0, r1, easeFn(ru)), th = lerp(t0, t1, ru), fade = smooth(0, 0.14, ru) * (1 - ease.inQuad(seg(ru, 0.28, 1.0)));
      if (fade > 0.04) b.drawField(10, ix - rr - th - 4, iy - rr - th - 4, ix + rr + th + 4, iy + rr + th + 4, t, S, kit.hFlat, [ix, iy, rr, sides], [rot, th, fade, 0]);
    }
    if (chimeK > 0.06) b.drawAnamorphicFlare(ix, iy, 38 * chimeK, 36 * chimeK, 0, chimeK * 1.04, kit);
    if (ti < 0.52) {
      const orbU = seg(ti, 0.02, 0.50), orbFade = smooth(0, 0.14, orbU) * (1 - smooth(0.55, 1.0, orbU)), orbR = lerp(10, 44, ease.outCubic(orbU));
      for (let k = 0; k < 4; k++) {
        const a = (k / 4) * TAU + Math.PI * 0.25 + ti * 1.6;
        b.drawAnamorphicFlare(ix + Math.cos(a) * orbR, iy + Math.sin(a) * orbR, 10 * orbFade, 10 * orbFade, 0, orbFade * 0.90, kit);
      }
    }
    for (let i = 0; i < 26; i++) {
      const r = rng(S + 521, i), age = ti - r.range(0, 0.08), life = r.range(0.28, 0.66);
      if (age < 0 || age > life) continue;
      const k = 1 - age / life, ang = (i / 26) * TAU + r.range(-0.24, 0.24), spd = r.range(65, 175), drag = (1 - Math.exp(-age * 3.8)) / 3.8, dec = Math.exp(-age * 3.8);
      const px = ix + Math.cos(ang) * (5 + spd * drag), py = iy + Math.sin(ang) * (5 + spd * drag) - age * 28, tw = 0.6 + 0.4 * Math.sin(t * 28 + i * 2.5);
      if (i % 2 === 0) b.drawFacetShard(px, py, Math.cos(ang) * spd * dec * 0.4, (Math.sin(ang) * spd * dec - 28) * 0.4, r.chance(0.4) ? 2.1 : 1.4, k * tw * endFade, kit);
      else b.drawSparkStreak(px, py, Math.cos(ang) * spd * dec, Math.sin(ang) * spd * dec - 28, 0.9, k * tw * endFade, kit);
    }
  }
  b.flush();
}

function renderCkBowShot(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam), kit = KITS.bow, steelKit = KITS.sword, { H } = kit;
  const S = ((fx?.seed ?? 103) | 0) * 31, LEN = 148, endFade = 1 - smooth(0.56, 0.75, t);
  if (endFade <= 0.01) return;
  const b = new WeaponBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty - 11 + (fx?.oy ?? 0), fx?.flip ? -1 : 1, [-46, 160, -54, 54]);

  if (t < 0.18) {
    const tw = smooth(0, 0.025, t) * (1 - smooth(0.06, 0.16, t));
    b.drawCutSeam(-26, -28, -26, 28, 2.6 * tw, Math.sin(t * 95) * 3.5 * tw, tw * endFade, kit, 0.44);
    b.drawAnamorphicFlare(-20, 0, 22 * tw, 12 * tw, 0, tw * 0.90, kit);
  }
  const tf = t - 0.02;
  if (tf >= 0 && tf < 0.50) {
    const tipX = lerp(-18, LEN, ease.outExpo(seg(tf, 0, 0.09))), tailX = lerp(-32, LEN - 4, smooth(0.08, 0.42, tf));
    const life = (1 - smooth(0.24, 0.48, tf)) * endFade;
    if (tipX - tailX > 6) {
      b.drawCutSeam(tailX, 0, tipX, 0, lerp(4.8, 1.4, seg(tf, 0, 0.42)), 0, life, kit, 0.52);
      const segs = Math.max(16, Math.min(36, Math.ceil((tipX - tailX) * 0.55))), amp = lerp(11, 3, seg(tf, 0, 0.44));
      for (let strand = 0; strand < 2; strand++) {
        const phaseOff = strand * Math.PI;
        for (let i = 1; i <= segs; i++) {
          const u0 = (i - 1) / segs, u1 = i / segs, x0 = lerp(tailX, tipX - 4, u0), x1 = lerp(tailX, tipX - 4, u1);
          const e0 = Math.sin(u0 * Math.PI), e1 = Math.sin(u1 * Math.PI);
          const y0 = Math.sin(x0 * 0.14 - t * 38 + phaseOff) * amp * e0, y1 = Math.sin(x1 * 0.14 - t * 38 + phaseOff) * amp * e1;
          if (b.inBounds(x1, y1, 2)) b.line(x0, y0, x1, y1, H[e1 > 0.65 ? 2 : e1 > 0.35 ? 4 : 6]);
        }
      }
    }
  }
  const ti = t - 0.08;
  if (ti >= 0) {
    const ix = LEN - 6, hitK = Math.exp(-Math.pow((ti - 0.025) / 0.052, 2));
    if (hitK > 0.06) {
      b.drawAnamorphicFlare(ix, 0, 44 * hitK, 26 * hitK, 0, hitK * 1.08, kit);
      b.drawAnamorphicFlare(ix, 0, 22 * hitK, 22 * hitK, 0.78, hitK * 0.72, kit);
    }
    const ringU = seg(ti, 0, 0.32);
    if (ringU > 0 && ringU < 1) {
      const ry = lerp(7, 34, ease.outExpo(ringU));
      b.drawKineticShockRing(ix, 0, ry * 0.42, ry, lerp(5.0, 1.4, ringU), ringU, S + 23, kit, 0.46);
    }
    for (let i = 0; i < 24; i++) {
      const r = rng(S + 449, i), age = ti - r.range(0, 0.05), life = r.range(0.18, 0.46);
      if (age < 0 || age > life) continue;
      const k = 1 - age / life, back = i < 10, ang = back ? Math.PI + r.range(-0.78, 0.78) : r.range(-0.62, 0.62), spd = r.range(115, 250);
      const drag = (1 - Math.exp(-age * 4.5)) / 4.5, dec = Math.exp(-age * 4.5);
      b.drawSparkStreak(ix + Math.cos(ang) * (4 + spd * drag), Math.sin(ang) * (4 + spd * drag) + age * age * 42, Math.cos(ang) * spd * dec, Math.sin(ang) * spd * dec + age * 84, 1.1, k * endFade, kit, i % 3 === 0 ? steelKit : kit);
    }
  }
  b.flush();
}

function renderCkAxeCleave(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam), kit = KITS.axe, steelKit = KITS.sword;
  const S = ((fx?.seed ?? 113) | 0) * 37, R = 74, endFade = 1 - smooth(0.68, 0.90, t);
  if (endFade <= 0.01) return;
  const b = new WeaponBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty - 11 + (fx?.oy ?? 0), fx?.flip ? -1 : 1, [-96, 96, -72, 64]);
  const cx = -8, cy = 6, sy = 0.62, rot = 0.18, a0 = -2.52, a1 = 0.98, span = a1 - a0;

  const tIn = t - 0.045;
  if (tIn >= 0 && tIn < 0.64) {
    const tl = smooth(0.11, 0.54, tIn);
    b.drawBeveledBladeWave({ cx: cx + 4, cy: cy + 4, R: R * 0.78, sy: sy * 0.95, rot: rot - 0.05, a0: a0 + span * 0.08, a1: a1 - span * 0.04, width: 17 * (1 - tl * 0.46), head01: ease.outExpo(seg(tIn, 0, 0.14)), tail01: tl, age01: clamp(seg(tIn, 0, 0.60) + 0.16, 0, 1), fade01: endFade * 0.80, t, seed: S + 43, emit: 0.28, glowScale: 0.26, scallop: 1.0 }, steelKit);
  }
  const tMain = t - 0.015;
  if (tMain >= 0 && tMain < 0.70) {
    const tail = smooth(0.12, 0.60, tMain);
    b.drawBeveledBladeWave({ cx, cy, R, sy, rot, a0, a1, width: 30 * (1 - tail * 0.40), head01: ease.outExpo(seg(tMain, 0, 0.13)), tail01: tail, age01: seg(tMain, 0, 0.66), fade01: endFade, t, seed: S + 11, emit: 0.44, glowScale: 0.42, scallop: 0.95 }, kit);
  }
  if (t >= 0.10 && t < 0.58) {
    const hl = lerp(12, 68, ease.outExpo(seg(t, 0.10, 0.17))), life = smooth(0.10, 0.14, t) * (1 - smooth(0.28, 0.56, t));
    b.drawCutSeam(8 - hl, 4 + hl * 0.18, 8 + hl, 4 - hl * 0.18, lerp(5.4, 1.5, seg(t, 0.10, 0.56)), 4.5, life * endFade, kit, 0.52);
  }
  const [apexX, apexY] = pointOnArc(cx, cy, R - 4, sy, rot, a1 - 0.14), hitK = Math.exp(-Math.pow((t - 0.15) / 0.062, 2));
  if (hitK > 0.06) {
    b.drawImpactSpikes(apexX, apexY, 7, 4, 34 * hitK, 3.0, 0.35, hitK * endFade, S + 91, kit, 0.46);
    b.drawAnamorphicFlare(apexX, apexY, 40 * hitK, 18 * hitK, 0.18, hitK * 1.06, kit);
  }
  for (let i = 0; i < 32; i++) {
    const r = rng(S + 523, i), uArc = i < 18 ? r.range(0.68, 1.0) : r.range(0.20, 0.78), age = t - (0.05 + uArc * 0.10 + r.range(0, 0.04)), life = r.range(0.26, 0.62);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, ang = a0 + span * uArc, [bx, by] = pointOnArc(cx, cy, R - r.range(0, 8), sy, rot, ang), [tx, ty] = tangentOnArc(R, sy, rot, ang, 1);
    const dirA = Math.atan2(ty, tx) + r.range(-0.62, 0.62), spd = r.range(105, 250), drag = (1 - Math.exp(-age * 3.9)) / 3.9, dec = Math.exp(-age * 3.9);
    const px = bx + Math.cos(dirA) * spd * drag, py = by + Math.sin(dirA) * spd * drag + age * age * 72, vx = Math.cos(dirA) * spd * dec, vy = Math.sin(dirA) * spd * dec + age * 144;
    if (i % 4 === 0) b.drawFacetShard(px, py, vx, vy, r.chance(0.4) ? 2.3 : 1.6, k * endFade, kit);
    else b.drawSparkStreak(px, py, vx, vy, 1.15, k * endFade, kit, i % 3 === 0 ? steelKit : kit);
  }
  b.flush();
}

function renderCkWhipLash(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam), kit = KITS.whip, steelKit = KITS.sword, { H } = kit;
  const S = ((fx?.seed ?? 127) | 0) * 29, LEN = 144, CRACK_T = 0.14, endFade = 1 - smooth(0.60, 0.81, t);
  if (endFade <= 0.01) return;
  const b = new WeaponBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty - 11 + (fx?.oy ?? 0), fx?.flip ? -1 : 1, [-52, 152, -58, 58]);

  if (t < 0.58) {
    const xStart = lerp(-40, LEN * 0.58, smooth(CRACK_T + 0.04, 0.54, t)), xEnd = lerp(-24, LEN, ease.outExpo(seg(t, 0, CRACK_T)));
    const waveLife = (1 - smooth(0.24, 0.56, t)) * endFade;
    if (xEnd - xStart > 6 && waveLife > 0.03) {
      const travel = seg(t, 0, CRACK_T * 1.15), whipAmp = lerp(24, 5, ease.outCubic(seg(t, 0.06, 0.36)));
      let prevX = null, prevY = null;
      for (let i = 0; i <= 48; i++) {
        const u = i / 48, px = lerp(xStart, xEnd, u), bulge = Math.exp(-Math.pow((u - travel) / 0.34, 2));
        const py = Math.sin(u * Math.PI * 2.2 - t * 26.0) * whipAmp * (0.35 + 0.65 * bulge) * Math.sin(u * Math.PI);
        if (!b.inBounds(px, py, 4)) { prevX = null; continue; }
        const halfW = lerp(3.0, 0.8, u) * (0.45 + 0.55 * waveLife) * (0.7 + 0.45 * bulge);
        const val = clamp((0.46 + 0.44 * u + 0.25 * bulge) * waveLife, 0, 1.02), idx = rampIdx9(val);
        if (prevX !== null) {
          b.line(prevX, prevY, px, py, H[Math.min(8, idx + 2)], Math.max(0.7, halfW));
          b.line(prevX, prevY, px, py, H[idx], Math.max(0.55, halfW * 0.5));
        }
        prevX = px; prevY = py;
        if (i % 6 === 0 && val > 0.35) b.glow(px, py, 9 + halfW * 2, kit.glowMid, 0.22 * waveLife);
      }
    }
  }
  const tc = t - CRACK_T;
  if (tc >= 0) {
    const cx = LEN - 4, popK = Math.exp(-Math.pow((tc - 0.025) / 0.052, 2));
    const r1U = seg(tc, 0, 0.34);
    if (r1U > 0 && r1U < 1) { const r = lerp(7, 40, ease.outExpo(r1U)); b.drawKineticShockRing(cx, 0, r * 0.56, r, lerp(5.5, 1.4, r1U), r1U, S + 17, kit, 0.48); }
    const r2U = seg(tc, 0.04, 0.40);
    if (r2U > 0 && r2U < 1) { const r = lerp(5, 28, ease.outCubic(r2U)); b.drawKineticShockRing(cx - 10, 0, r * 0.48, r * 0.85, lerp(4.2, 1.2, r2U), r2U, S + 59, kit, 0.42); }
    if (tc < 0.24) {
      const spK = smooth(0, 0.02, tc) * (1 - smooth(0.08, 0.23, tc));
      b.drawImpactSpikes(cx, 0, 8, lerp(3, 12, seg(tc, 0, 0.18)), lerp(14, 38, ease.outExpo(seg(tc, 0, 0.13))), 2.6, 0.32, spK * endFade, S + 97, kit, 0.48);
    }
    if (popK > 0.06) b.drawAnamorphicFlare(cx, 0, 44 * popK, 26 * popK, 0, popK * 1.08, kit);
    for (let i = 0; i < 26; i++) {
      const r = rng(S + 461, i), age = tc - r.range(0, 0.05), life = r.range(0.20, 0.50);
      if (age < 0 || age > life) continue;
      const k = 1 - age / life, ang = (i / 26) * TAU + r.range(-0.24, 0.24), spd = r.range(100, 245), drag = (1 - Math.exp(-age * 4.4)) / 4.4, dec = Math.exp(-age * 4.4);
      b.drawSparkStreak(cx + Math.cos(ang) * (4 + spd * drag), Math.sin(ang) * (4 + spd * drag) + age * age * 44, Math.cos(ang) * spd * dec, Math.sin(ang) * spd * dec + age * 88, 1.1, k * endFade, kit, i % 4 === 0 ? steelKit : kit);
    }
  }
  b.flush();
}

function renderCkFistCombo(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam), kit = KITS.fist, steelKit = KITS.sword;
  const S = ((fx?.seed ?? 137) | 0) * 31, endFade = 1 - smooth(0.72, 0.93, t);
  if (endFade <= 0.01) return;
  const b = new WeaponBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty - 11 + (fx?.oy ?? 0), fx?.flip ? -1 : 1, [-92, 92, -66, 66]);
  const HITS = [[-28, -14, 0.00, 0.78, -0.22], [22, 14, 0.15, 0.86, 0.20], [6, -2, 0.31, 1.18, -0.05]];

  for (let i = 0; i < 3; i++) {
    const [cx, cy, delay, sc, tilt] = HITS[i], u = t - delay;
    if (u < 0 || u > 0.52) continue;
    const coneU = seg(u, 0, 0.32);
    if (coneU > 0 && coneU < 1) {
      const r = lerp(8 * sc, 42 * sc, ease.outExpo(coneU)), th = lerp(6.8, 1.8, coneU) * sc;
      const fade = smooth(0, 0.12, coneU) * (1 - ease.inQuad(seg(coneU, 0.25, 1.0)));
      const ccx = cx + coneU * 14 * sc, pad = Math.ceil(r + th + 6);
      if (fade > 0.04) b.drawField(10, ccx - pad, cy - pad, ccx + pad, cy + pad, t, S, kit.hFlat, [ccx, cy, r, th], [tilt, fade, 0, 1]);
    }
    const ringU = seg(u, 0.02, 0.36);
    if (ringU > 0 && ringU < 1) { const ry = lerp(6 * sc, 34 * sc, ease.outCubic(ringU)); b.drawKineticShockRing(cx, cy, ry * 0.46, ry, lerp(4.8, 1.3, ringU) * sc, ringU, S + i * 37, kit, 0.46); }
    if (u < 0.24) {
      const spK = smooth(0, 0.02, u) * (1 - smooth(0.08, 0.22, u));
      b.drawImpactSpikes(cx, cy, i === 2 ? 9 : 6, 3 * sc, lerp(12, 34, ease.outExpo(seg(u, 0, 0.14))) * sc, 2.6 * sc, tilt + i * 0.5, spK * endFade, S + i * 71, kit, 0.48);
    }
    const popK = Math.exp(-Math.pow((u - 0.025) / 0.048, 2));
    if (popK > 0.06) b.drawAnamorphicFlare(cx, cy, 34 * sc * popK, 16 * sc * popK, tilt, popK * 1.06, kit);
  }
  for (let i = 0; i < 30; i++) {
    const r = rng(S + 577, i), hit = HITS[i % 3], age = t - (hit[2] + 0.015 + r.range(0, 0.04)), life = r.range(0.18, 0.44);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, ang = hit[4] + (i % 3 === 0 ? r.range(0, TAU) : r.range(-0.68, 0.68)), spd = r.range(115, 255) * hit[3];
    const drag = (1 - Math.exp(-age * 4.5)) / 4.5, dec = Math.exp(-age * 4.5);
    b.drawSparkStreak(hit[0] + Math.cos(ang) * (4 + spd * drag), hit[1] + Math.sin(ang) * (4 + spd * drag) + age * age * 45, Math.cos(ang) * spd * dec, Math.sin(ang) * spd * dec + age * 90, 1.1, k * endFade, kit, i % 4 === 0 ? steelKit : kit);
  }
  b.flush();
}

// ============================================================================
// UNIVERSAL ENEMY & BASIC SLASHES (2): sword-slash & double-slash (37+ enemy moves!)
// ============================================================================
function makeSlashArc(tx, ty, R, sy, rot, aStart, aMid, aEnd) {
  const c = Math.cos(rot), s = Math.sin(rot);
  const lx = Math.cos(aMid) * R, ly = Math.sin(aMid) * R * sy;
  return { cx: tx - (lx * c - ly * s), cy: ty - (lx * s + ly * c), R, sy, rot, c, s, aStart, aMid, aEnd, aSpan: aEnd - aStart, midFrac: (aMid - aStart) / (aEnd - aStart) };
}
function evalSlashArc(arc, frac, rOff = 0) {
  const ang = arc.aStart + arc.aSpan * frac, r = arc.R + rOff;
  const lx = Math.cos(ang) * r, ly = Math.sin(ang) * r * arc.sy;
  return [arc.cx + lx * arc.c - ly * arc.s, arc.cy + lx * arc.s + ly * arc.c];
}

const SW_MAIN_ARC = makeSlashArc(0, 0, 64, 0.54, -0.74, 0.55, 1.55, 2.55);
const SW_ECHO_ARC = makeSlashArc(-4, -3, 52, 0.52, -0.74, 0.62, 1.55, 2.46);
const DS_CUT1_ARC = makeSlashArc(0, 0, 68, 0.52, -0.76, 0.55, 1.55, 2.55);
const DS_CUT2_ARC = makeSlashArc(0, 0, 72, 0.52, 0.76, -0.55, -1.55, -2.55);
const DS_CUT2_ECHO = makeSlashArc(3, 4, 58, 0.50, 0.76, -0.62, -1.55, -2.46);

function drawSlashCrescentGpu(b, arc, t, t0, dur, maxW, gilded, isEcho, seed, impactHot, goldFade) {
  const u = (t - t0) / dur;
  if (u <= 0 || u >= 1) return;
  const head = ease.outExpo(clamp(u / (gilded || isEcho ? 0.24 : 0.26), 0, 1));
  const tail = smooth(0.18, 1.0, u);
  if (head - tail <= 0.025) return;
  const w = maxW * (1 - smooth(0.32, 1.0, u) * 0.80);
  if (w < 0.6) return;
  const pad = arc.R + w + 6;
  const flags = (isEcho ? 1 : 0) | (gilded ? 2 : 0) | (impactHot ? 4 : 0);
  b.drawField(11, arc.cx - pad, arc.cy - pad, arc.cx + pad, arc.cy + pad, t, seed, SLASH_COLS.flat9, [arc.cx, arc.cy, arc.R, 1 / arc.sy], [arc.c, arc.s, arc.aStart, 1 / arc.aSpan], [tail, head, w, u], [arc.midFrac, flags, goldFade, 0]);
  const { C } = SLASH_COLS;
  const gk = (isEcho ? 0.14 : (gilded ? 0.28 : 0.24)) * (1 - u * 0.55), gw = Math.max(3.5, w * 0.9);
  const gCol = isEcho ? C.STEEL_MID : (gilded ? C.GILD_AMBER : C.STEEL);
  for (let i = 0; i < 6; i++) {
    const [x0, y0] = evalSlashArc(arc, lerp(tail, head, i / 6), -w * 0.25);
    const [x1, y1] = evalSlashArc(arc, lerp(tail, head, (i + 1) / 6), -w * 0.25);
    b.glowLine(x0, y0, x1, y1, gw, gCol, gk);
  }
}

function drawTaperedLanceGpu(b, x0, y0, x1, y1, maxW, u, gilded) {
  if (u <= 0 || u >= 1) return;
  const reach = ease.outExpo(clamp(u / 0.22, 0, 1)), close = smooth(0.24, 1.0, u), w = maxW * (1 - close);
  if (w < 0.45) return;
  const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, curL = L * reach;
  const ex = x0 + ux * curL, ey = y0 + uy * curL, pad = w + 3;
  b.drawField(12, Math.min(x0, ex) - pad, Math.min(y0, ey) - pad, Math.max(x0, ex) + pad, Math.max(y0, ey) + pad, 0, 0, SLASH_COLS.flat9, [x0, y0, ux, uy], [curL, w, close, gilded ? 1 : 0], [0, 0, 0, 0], [0, 0, 0, 0]);
  b.glowLine(x0, y0, ex, ey, Math.max(4, w * 1.6), gilded ? SLASH_COLS.C.GILD_AMBER : SLASH_COLS.C.STEEL, 0.42 * (1 - close));
}

function drawShearWispGpu(b, cx, cy, r, u, ph, dirX, dirY) {
  if (r < 1.1 || u <= 0 || u >= 1) return;
  const pad = Math.ceil(r * 1.42 + 2);
  b.drawField(12, cx - pad, cy - pad, cx + pad, cy + pad, 0, 0, SLASH_COLS.flat9, [cx, cy, r, u], [ph, dirX, dirY, 0], [0, 0, 0, 0], [0, 0, 0, 1]);
}

function drawSlashSparksGpu(b, t, tStart, maxEnd, count, seed, arc, baseAng, isBeat2, isSingle = false) {
  if (t < tStart || t >= maxEnd) return;
  const { C } = SLASH_COLS;
  for (let i = 0; i < count; i++) {
    const r = rng(seed, i);
    const delay = r.range(0, isBeat2 ? 0.055 : 0.038);
    const maxLife = Math.min(r.range(isBeat2 ? 0.24 : 0.18, isBeat2 ? 0.37 : (isSingle ? 0.42 : 0.30)), maxEnd - (tStart + delay) - 0.004);
    if (maxLife <= 0.04) continue;
    const age = t - (tStart + delay);
    if (age <= 0 || age >= maxLife) continue;
    const u = age / maxLife, tw = 0.5 + 0.5 * Math.sin(t * r.range(26, 48) + i * 2.3);
    if (u > 0.76 && tw < 0.32) continue;
    const alongArc = isSingle ? (i < 24) : (i < count * 0.65);
    const [ox, oy] = evalSlashArc(arc, alongArc ? r.range(0.22, 0.90) : r.range(0.38, 0.62), r.range(-4, 4));
    const ang = alongArc ? (baseAng + r.range(-0.62, 0.62)) : (isSingle ? (-0.78 + r.range(-0.65, 0.65)) : r.range(0, TAU));
    const sp = alongArc ? r.range(105, isBeat2 ? 235 : 220) : r.range(60, 155);
    const vx0 = Math.cos(ang) * sp, vy0 = Math.sin(ang) * sp - r.range(8, 30);
    const drag = r.range(2.1, 3.4), grav = r.range(48, 108), e = Math.exp(-drag * age), f = (1 - e) / drag, vt = grav / drag;
    const px = ox + vx0 * f, py = oy + vt * age + (vy0 - vt) * f;
    if (!b.inBounds(px, py, 2)) continue;
    const vxNow = vx0 * e, vyNow = vt + (vy0 - vt) * e, spd = Math.hypot(vxNow, vyNow) || 1;
    const isSteel = isSingle ? (i % 3 === 1) : (isBeat2 ? (i % 4 === 1) : (i % 2 === 0));
    const cool = clamp(u * 0.88 - tw * 0.22, 0, 1);
    const headCol = isSteel ? (cool < 0.34 ? C.CORE : cool < 0.66 ? C.STEEL_WHITE : C.STEEL) : (cool < 0.24 ? C.GOLD_HOT : cool < 0.58 ? C.AMBER : C.ORANGE);
    if (u < 0.66 && i % 4 !== 3) {
      const lenPx = lerp(r.range(3.0, 5.2), 1.8, u);
      const tailCol = isSteel ? C.STEEL : C.ORANGE;
      b.line(px - (vxNow / spd) * lenPx, py - (vyNow / spd) * lenPx, px, py, tailCol);
    }
    b.px(px, py, headCol);
    if (tw > 0.42 && (u < 0.55 || i % 2 === 0)) b.glow(px, py, tw > 0.72 ? 4.2 : 2.8, isSteel ? C.STEEL : C.AMBER, 0.28 * (1 - u * 0.75) * tw);
  }
}

function renderSwordSlash(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam), { C } = SLASH_COLS;
  const T_HIT = 0.14, T_END = 0.595;
  if (t >= T_END) return;
  const S = (fx?.seed ?? 311) | 0;
  // Matches renderer.js: sword-slash is anchored at target chest (ty - midY)
  const midY = layout.anchors[0]?.midY ?? 24;
  const flip = fx?.flip != null ? Boolean(fx.flip) : (layout.sx < layout.tx);
  const b = new WeaponBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty - midY + (fx?.oy ?? 0), flip ? -1 : 1, [-78, 77, -74, 65]);

  if (t >= T_HIT && t < 0.36) {
    b.glow(0, 0, 36, C.STEEL, 0.36 * (1 - smooth(T_HIT, 0.36, t)));
    if (t < 0.23) b.glow(0, 0, 18, C.GILD_GOLD, 0.48 * (1 - smooth(T_HIT, 0.23, t)));
  }
  if (t >= 0 && t <= 0.132) {
    const k = seg(t, 0, 0.125), env = Math.sin(k * Math.PI * 0.92 + 0.08), lead = ease.outQuad(clamp(k / 0.85, 0, 1));
    const f1 = lerp(-0.18, 0.34, lead), f0 = Math.max(-0.26, f1 - 0.36 * (0.4 + 0.6 * k));
    let px0 = 0, py0 = 0;
    for (let i = 0; i <= 14; i++) {
      const u = i / 14, [nx, ny] = evalSlashArc(SW_MAIN_ARC, lerp(f0, f1, u), -1.5 * (1 - u));
      if (i > 0) b.line(px0, py0, nx, ny, u > 0.78 ? C.ICY : u > 0.42 ? C.STEEL : C.INDIGO);
      px0 = nx; py0 = ny;
    }
    const [gx, gy] = evalSlashArc(SW_MAIN_ARC, f1, 0), gl = (3.5 + 5.5 * Math.sin(k * Math.PI)) * (t > 0.04 ? 1 : 0.6);
    if (gl >= 1.5) {
      b.line(gx - gl, gy, gx + gl, gy, C.ICY); b.line(gx, gy - gl * 0.75, gx, gy + gl * 0.75, C.ICY);
      b.px(gx, gy, C.CORE); b.glow(gx, gy, 11 * env, C.STEEL, 0.42 * env);
    }
  }
  b.draw2d.flushLines();

  if (t >= 0.145 && t <= 0.47) {
    for (let i = 0; i < 7; i++) {
      const r = rng(S + 173, i), f = 0.25 + (i / 6) * 0.68, [sx0, sy0] = evalSlashArc(SW_MAIN_ARC, f, -6);
      const age = t - (0.145 + f * 0.045), life = r.range(0.18, 0.28);
      if (age <= 0 || age >= life) continue;
      const k = age / life, ang = 2.35 + r.range(-0.45, 0.45), sp = r.range(24, 52);
      drawShearWispGpu(b, clamp(sx0 + Math.cos(ang) * sp * ease.outCubic(k), -72, 71), clamp(sy0 + Math.sin(ang) * sp * ease.outCubic(k) - k * 5, -68, 59), r.range(3.2, 5.4) * Math.sin(Math.min(1, k * 1.25) * Math.PI * 0.65), k, i * 1.9 + S, -Math.cos(ang), -Math.sin(ang));
    }
  }
  drawSlashCrescentGpu(b, SW_ECHO_ARC, t, 0.145, 0.185, 5.0, false, true, S + 17, false, 0);
  const goldOn = t >= 0.132 && t <= 0.215;
  drawSlashCrescentGpu(b, SW_MAIN_ARC, t, 0.126, 0.225, 11.8, false, false, S, goldOn, goldOn ? 1 - smooth(0.165, 0.215, t) : 0);

  const dt = t - T_HIT;
  if (dt >= 0 && dt < 0.068) {
    const u = dt / 0.068, env = Math.sin(u * Math.PI * 0.85 + 0.15);
    if (dt < 0.036) { const rC = 5.4 - u * 3.0; b.disc(0, 0, rC * 1.15, rC * 0.75, C.GILD_GOLD); b.disc(0, 0, rC * 0.65, rC * 0.45, C.CORE); }
    drawTaperedLanceGpu(b, 0.74 * 28, -0.67 * 28, -0.74 * 28, 0.67 * 28, 3.6, u, true);
    drawTaperedLanceGpu(b, 0.67 * 14, 0.74 * 14, -0.67 * 14, -0.74 * 14, 2.2, u, false);
    b.glow(0, 0, 22 * env, C.GILD_GOLD, 0.48 * env);
    b.glow(0, 0, 36 * env, C.STEEL, 0.32 * env);
  }
  drawSlashSparksGpu(b, t, T_HIT, T_END, 34, S + 521, SW_MAIN_ARC, 2.32, false, true);
  b.flush();
}

function renderDoubleSlash(st, passes, fx, t, cam) {
  const layout = resolveUnitLayout(fx, cam), { C } = SLASH_COLS;
  const T_BEAT1 = 0.22, T_BEAT2 = 0.56, T_END = 0.93;
  if (t >= T_END) return;
  const S = (fx?.seed ?? 419) | 0;
  const midY = layout.anchors[0]?.midY ?? 24;
  const flip = fx?.flip != null ? Boolean(fx.flip) : (layout.sx < layout.tx);
  const b = new WeaponBatch(st, passes, layout.tx + (fx?.ox ?? 0), layout.ty - midY + (fx?.oy ?? 0), flip ? -1 : 1, [-86, 85, -82, 73]);

  if (t >= 0 && t <= 0.21) {
    const k = seg(t, 0, 0.205), env = Math.sin(k * Math.PI * 0.90 + 0.10), lead = ease.outQuad(clamp(k / 0.88, 0, 1));
    for (let band = 0; band < 2; band++) {
      const f1 = lerp(-0.18, 0.28, lead) - band * 0.08, f0 = f1 - 0.34 * (0.35 + 0.65 * k);
      let px0 = 0, py0 = 0;
      for (let i = 0; i <= 12; i++) {
        const u = i / 12, [nx, ny] = evalSlashArc(DS_CUT1_ARC, lerp(f0, f1, u), band === 0 ? 0 : -6);
        if (i > 0) b.line(px0, py0, nx, ny, u > 0.76 ? C.ICY : u > 0.40 ? C.STEEL : C.INDIGO);
        px0 = nx; py0 = ny;
      }
    }
    const [gx, gy] = evalSlashArc(DS_CUT1_ARC, lerp(-0.14, 0.24, lead), 0), gl = 3 + 5.5 * Math.sin(k * Math.PI);
    b.line(gx - gl, gy, gx + gl, gy, C.ICY); b.line(gx, gy - gl * 0.75, gx, gy + gl * 0.75, C.ICY);
    b.px(gx, gy, C.CORE); b.glow(gx, gy, 12 * env, C.STEEL, 0.42 * env);
  }
  if (t >= 0.37 && t <= 0.555) {
    const k = seg(t, 0.37, 0.55), env = Math.sin(k * Math.PI), head = ease.outCubic(clamp(k / 0.85, 0, 1)), tail = smooth(0.25, 1.0, k) * 0.65;
    let px0 = 0, py0 = 0;
    for (let i = 0; i <= 18; i++) {
      const f = i / 18, u = lerp(tail, head, f), x = lerp(-42, 46, u) + Math.sin(u * Math.PI) * 8, y = lerp(30, 28, u) + Math.sin(u * Math.PI) * 18;
      if (i > 0) b.line(px0, py0, x, y, f > 0.80 ? C.CORE : f > 0.52 ? C.GILD_GOLD : f > 0.25 ? C.STEEL : C.INDIGO);
      px0 = x; py0 = y;
    }
    const tx = lerp(-42, 46, head) + Math.sin(head * Math.PI) * 8, ty = lerp(30, 28, head) + Math.sin(head * Math.PI) * 18;
    const gl = 3 + 6 * Math.sin(seg(t, 0.44, 0.55) * Math.PI);
    b.line(tx - gl, ty, tx + gl, ty, C.GILD_GOLD); b.line(tx, ty - gl * 0.7, tx, ty + gl * 0.7, C.GILD_GOLD);
    b.px(tx, ty, C.CORE); b.glow(tx, ty, 14 * env, C.GILD_AMBER, 0.48 * env);
  }
  b.draw2d.flushLines();

  // Shear smoke wisps
  if (t >= 0.22 && t <= 0.48) {
    for (let i = 0; i < 5; i++) {
      const r = rng(S + 211, i), f = 0.25 + (i / 4) * 0.65, [sx0, sy0] = evalSlashArc(DS_CUT1_ARC, f, -6);
      const age = t - (0.22 + f * 0.04), life = r.range(0.16, 0.24);
      if (age <= 0 || age >= life) continue;
      const k = age / life, ang = 2.38 + r.range(-0.4, 0.4), sp = r.range(20, 44);
      drawShearWispGpu(b, clamp(sx0 + Math.cos(ang) * sp * ease.outCubic(k), -80, 79), clamp(sy0 + Math.sin(ang) * sp * ease.outCubic(k), -76, 67), r.range(3.0, 4.8) * Math.sin(Math.min(1, k * 1.25) * Math.PI * 0.65), k, i * 1.8 + S, -Math.cos(ang), -Math.sin(ang));
    }
  }
  if (t >= 0.56 && t <= 0.88) {
    for (let i = 0; i < 8; i++) {
      const r = rng(S + 317, i), f = 0.18 + (i / 7) * 0.74, [sx0, sy0] = evalSlashArc(DS_CUT2_ARC, f, -7);
      const age = t - (0.56 + f * 0.045), life = r.range(0.20, 0.30);
      if (age <= 0 || age >= life) continue;
      const k = age / life, ang = -2.35 + r.range(-0.55, 0.55), sp = r.range(24, 54);
      drawShearWispGpu(b, clamp(sx0 + Math.cos(ang) * sp * ease.outCubic(k), -79, 78), clamp(sy0 + Math.sin(ang) * sp * ease.outCubic(k) - k * 6, -75, 66), r.range(3.4, 5.8) * Math.sin(Math.min(1, k * 1.25) * Math.PI * 0.65), k, i * 2.1 + S, -Math.cos(ang), -Math.sin(ang));
    }
  }

  // Crescents
  drawSlashCrescentGpu(b, DS_CUT1_ARC, t, 0.205, 0.22, 11.2, false, false, S, t >= T_BEAT1 && t <= T_BEAT1 + 0.065, 1.0);
  drawSlashCrescentGpu(b, DS_CUT2_ECHO, t, 0.565, 0.21, 5.4, false, true, S + 31, false, 0);
  drawSlashCrescentGpu(b, DS_CUT2_ARC, t, 0.545, 0.26, 13.5, true, false, S + 71, t >= T_BEAT2 && t <= T_BEAT2 + 0.075, 1.0);

  // Beat 1 etch scar
  if (t >= 0.30 && t <= 0.74) {
    const reflash = t >= T_BEAT2 && t <= 0.66 ? Math.sin(seg(t, T_BEAT2, 0.66) * Math.PI) : 0;
    const fade = t < T_BEAT2 ? (1 - smooth(0.30, 0.56, t) * 0.35) : (1 - smooth(0.60, 0.74, t));
    if (fade > 0.04 || reflash > 0.05) {
      let px0 = 0, py0 = 0;
      for (let i = 0; i <= 20; i++) {
        const u = i / 20, [nx, ny] = evalSlashArc(DS_CUT1_ARC, lerp(0.12, 0.90, u), 0);
        if (i > 0) {
          const midEnv = Math.sin(u * Math.PI);
          if (reflash > 0.12) {
            b.line(px0, py0, nx, ny, midEnv > 0.42 ? C.CORE : C.ICY);
            if (midEnv > 0.35) { b.line(px0 - 1, py0 - 1, nx - 1, ny - 1, C.STEEL); b.line(px0 + 1, py0 + 1, nx + 1, ny + 1, C.INDIGO); }
          } else {
            b.line(px0, py0, nx, ny, midEnv > 0.55 && fade > 0.45 ? C.STEEL : C.INDIGO);
          }
        }
        px0 = nx; py0 = ny;
      }
      if (reflash > 0.1) b.glowLine(26, -24, -28, 26, 7, C.ICY, 0.42 * reflash);
    }
  }

  // Beat 1 & Beat 2 intersection flares
  const dt1 = t - T_BEAT1;
  if (dt1 >= 0 && dt1 < 0.065) {
    const u = dt1 / 0.065, env = Math.sin(u * Math.PI * 0.85 + 0.15);
    if (dt1 < 0.032) { const r = 4.8 - u * 2.5; b.disc(0, 0, r * 1.15, r * 0.75, C.ICY); b.disc(0, 0, r * 0.65, r * 0.45, C.CORE); }
    drawTaperedLanceGpu(b, 0.66 * 26, -0.75 * 26, -0.66 * 26, 0.75 * 26, 3.8, u, false);
    drawTaperedLanceGpu(b, 0.75 * 12, 0.66 * 12, -0.75 * 12, -0.66 * 12, 2.2, u, false);
    b.glow(0, 0, 24 * env, C.ICY, 0.52 * env);
  }
  const dt2 = t - T_BEAT2;
  if (dt2 > 0 && dt2 < 0.23) {
    const prog = dt2 / 0.23, r = 12 + 34 * ease.outCubic(prog), maxW = 5.4 * (1 - prog * 0.65);
    if (maxW >= 0.85) {
      const pad = Math.ceil(r + maxW + 5);
      b.drawField(12, -pad, -pad, pad, pad, t, 0, SLASH_COLS.flat9, [r, maxW, prog, 0], [0, 0, 0, 0], [0, 0, 0, 0], [0, 0, 0, 2]);
      b.glowRing(0, 0, r, Math.max(4, maxW * 1.4), C.GILD_AMBER, 0.32 * (1 - prog));
    }
  }
  if (dt2 >= 0 && dt2 < 0.085) {
    const u = dt2 / 0.085, env = Math.sin(u * Math.PI * 0.82 + 0.18);
    if (dt2 < 0.042) { const r = 7.2 - u * 3.8; b.disc(0, 0, r * 1.25, r * 0.90, C.GILD_CREAM); b.disc(0, 0, r * 0.78, r * 0.58, C.CORE); }
    drawTaperedLanceGpu(b, 30, -28, -30, 28, 4.0, u, false);
    drawTaperedLanceGpu(b, 32, 28, -32, -28, 4.6, u, true);
    drawTaperedLanceGpu(b, -24, 0, 24, 0, 2.4, u, true);
    b.glow(0, 0, 28 * env, C.GILD_GOLD, 0.56 * env);
    b.glow(0, 0, 44 * env, C.GILD_AMBER, 0.36 * env);
  }

  // Sparks
  drawSlashSparksGpu(b, t, T_BEAT1, 0.56, 22, S + 503, DS_CUT1_ARC, 2.38, false, false);
  drawSlashSparksGpu(b, t, T_BEAT2, T_END, 38, S + 739, DS_CUT2_ARC, -2.35, true, false);
  if (t >= 0.66 && t < T_END) {
    for (let i = 0; i < 22; i++) {
      const r = rng(S + 887, i), start = r.range(0.66, 0.76), life = Math.min(r.range(0.14, 0.24), T_END - start - 0.005);
      if (life <= 0.04) continue;
      const age = t - start;
      if (age <= 0 || age >= life) continue;
      const u = age / life, tw = 0.5 + 0.5 * Math.sin(t * r.range(22, 42) + i * 2.5);
      if (u > 0.62 && tw < 0.36) continue;
      const px = clamp(r.range(-48, 48) + r.range(-18, 18) * age + Math.sin(t * 7 + i) * 3.5, -84, 83);
      const py = clamp(r.range(-44, 34) + r.range(-10, 22) * age + 18 * age * age, -80, 71);
      b.px(px, py, u < 0.35 && tw > 0.6 ? C.AMBER : u < 0.72 ? C.ORANGE : C.STEEL_MID);
      if (tw > 0.55) b.glow(px, py, 3.2, C.AMBER, 0.22 * (1 - u) * tw);
    }
  }
  b.flush();
}

// ============================================================================
// Synced Weapon & Melee Atmospheric Lighting & Registration (20 Effects!)
// ============================================================================
function makeWeaponLighting(dur, peaks, rgb, yOff = -22, floorMax = 0.46) {
  return (fx, t) => {
    if (t < 0 || t >= dur) return null;
    const layout = resolveUnitLayout(fx, null);
    let flash = 0;
    for (const [pt, w, amp] of peaks) flash = Math.max(flash, Math.exp(-Math.pow((t - pt) / w, 2)) * amp);
    const env = smooth(0, 0.06, t) * (1 - smooth(dur * 0.68, dur, t));
    const power = clamp(env * 0.48 + flash * 0.55, 0, 1);
    return {
      elementLight: {
        element: 'Physical',
        rgb,
        intensity: power * 0.66,
        heat: power * 0.66,
        x: layout.tx,
        y: layout.ty + yOff,
        radius: 0.28,
        floor: power * floorMax,
        dim: 0,
        flash: flash * 0.12,
      },
      bloomBoost: 0.90 + flash * 0.16,
    };
  };
}

export function registerWeaponHybridVfx(register) {
  const bloomOpts = {
    pureGpu: true,
    brightThresh: 1.46,
    bloomTight: 0.70,
    bloomMed: 0.54,
    bloomWide: 0.42,
    exposure: 1.0,
  };

  const specs = [
    ['ck-crescent-cleave', 0.95, renderCkCrescentCleave, [[0.14, 0.07, 1.0]], [0.46, 0.78, 1.00], -24, 0.46],
    ['ck-cross-rend', 1.15, renderCkCrossRend, [[0.10, 0.06, 0.7], [0.33, 0.08, 1.0]], [0.48, 0.80, 1.00], -24, 0.48],
    ['ck-piercing-lance', 0.95, renderCkPiercingLance, [[0.14, 0.07, 1.0]], [0.44, 0.78, 1.00], -22, 0.44],
    ['ck-whirlwind-reap', 1.25, renderCkWhirlwindReap, [[0.22, 0.10, 0.9], [0.42, 0.10, 0.95]], [0.48, 0.82, 1.00], -22, 0.50],
    ['ck-heavy-sunder', 1.20, renderCkHeavySunder, [[0.19, 0.08, 1.0]], [0.50, 0.80, 1.00], -18, 0.58],
    ['armor-break-sunder', 1.45, renderArmorBreakSunder, [[0.22, 0.10, 1.0]], [0.24, 0.64, 1.00], -20, 0.48],
    ['power-break-rend', 1.40, renderPowerBreakRend, [[0.20, 0.09, 1.0]], [0.96, 0.24, 0.36], -18, 0.44],
    ['ck-sword-aura', 3.00, renderCkSwordAura, [[1.50, 0.90, 0.55]], [0.46, 0.78, 1.00], -20, 0.40],
    ['ck-sword-cleave', 0.88, renderCkSwordCleave, [[0.13, 0.06, 1.0]], [0.58, 0.84, 1.00], -24, 0.42],
    ['ck-claw-rend', 0.90, renderCkClawRend, [[0.11, 0.05, 0.85], [0.17, 0.06, 1.0]], [1.00, 0.42, 0.56], -24, 0.44],
    ['ck-blunt-crush', 0.82, renderCkBluntCrush, [[0.15, 0.06, 1.0]], [1.00, 0.78, 0.44], -18, 0.48],
    ['ck-dagger-flurry', 0.88, renderCkDaggerFlurry, [[0.04, 0.04, 0.6], [0.20, 0.04, 0.7], [0.37, 0.06, 1.0]], [0.56, 0.90, 1.00], -24, 0.38],
    ['ck-spear-pierce', 0.82, renderCkSpearPierce, [[0.11, 0.06, 1.0]], [0.48, 0.82, 1.00], -22, 0.40],
    ['ck-staff-strike', 0.90, renderCkStaffStrike, [[0.15, 0.06, 1.0]], [1.00, 0.80, 0.42], -24, 0.40],
    ['ck-bow-shot', 0.78, renderCkBowShot, [[0.10, 0.06, 1.0]], [0.56, 0.96, 0.72], -22, 0.38],
    ['ck-axe-cleave', 0.94, renderCkAxeCleave, [[0.15, 0.07, 1.0]], [1.00, 0.62, 0.28], -24, 0.48],
    ['ck-whip-lash', 0.84, renderCkWhipLash, [[0.16, 0.06, 1.0]], [0.96, 0.52, 0.96], -22, 0.38],
    ['ck-fist-combo', 0.96, renderCkFistCombo, [[0.02, 0.05, 0.7], [0.17, 0.05, 0.8], [0.33, 0.06, 1.0]], [1.00, 0.82, 0.48], -24, 0.42],
    ['sword-slash', 0.62, renderSwordSlash, [[0.14, 0.06, 0.95]], [0.58, 0.84, 1.00], -24, 0.36],
    ['double-slash', 0.96, renderDoubleSlash, [[0.22, 0.06, 0.85], [0.56, 0.08, 1.0]], [0.88, 0.82, 0.62], -24, 0.44],
  ];

  for (const [id, dur, fn, peaks, rgb, yOff, floorMax] of specs) {
    register(id, {
      duration: dur,
      ...bloomOpts,
      renderBack: null,
      renderFront: (ctx, layout, t) => fn(ctx.st, ctx.passes, layout.fx, t, layout.cam),
      getLighting: makeWeaponLighting(dur, peaks, rgb, yOff, floorMax),
    });
  }
}
