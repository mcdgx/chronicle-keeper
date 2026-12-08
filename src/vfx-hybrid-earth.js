// Pure-GPU 1:1 WebGL2 3D Polyhedral Sculpted Earth & Rock Engine for Chronicle Keeper & Studio
// Exact mathematical GPU port of CK_EARTH_LIB (drawTectonicSlab, drawBoulderMass, drawStoneChunk,
// drawSweptDustWave, drawEarthDustHaze, drawGeomanticSeal, drawFaultLines, drawMineralSpark, drawSeismicFlash)
// running on the native 480x270 HD-2D pixel grid with inverse-ACES stone color accuracy & selective HDR glow.

const TAU = Math.PI * 2;
const PIX_W = 480;
const PIX_H = 270;

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const seg = (t, t0, t1) => clamp((t - t0) / (t1 - t0), 0, 1);
const smooth = (e0, e1, x) => {
  const t = seg(x, e0, e1);
  return t * t * (3 - 2 * t);
};
const ease = {
  inQuad: (t) => t * t,
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  inCubic: (t) => t * t * t,
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  outExpo: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  outBack: (t, s = 1.70158) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2)),
};

function hash(...ns) {
  let h = 0x9e3779b9;
  for (const n of ns) {
    h = Math.imul(h ^ (n | 0), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return h >>> 0;
}
const rand = (...ns) => hash(...ns) / 4294967296;

class Rng {
  constructor(seed = 1) { this.s = seed >>> 0 || 1; }
  next() {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) { return a + (b - a) * this.next(); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  chance(p) { return this.next() < p; }
  sign() { return this.next() < 0.5 ? -1 : 1; }
}
const rng = (...ns) => new Rng(hash(...ns));

function earthPulse(t, seed = 1) {
  return (
    0.92 +
    0.06 * Math.sin(t * 12.2 + seed * 1.9) +
    0.04 * Math.sin(t * 20.1 + seed * 3.7)
  );
}

// ============================================================================
// Inverse-ACES Color Calibration (exact 1:1 SDR stone colors + selective HDR energy)
// ============================================================================
function invAcesChan(cRaw) {
  const c = clamp(cRaw, 0, 0.935);
  if (c <= 0.0001) return 0;
  const a = 2.51 - 2.43 * c;
  const b = 0.03 - 0.59 * c;
  const d = -0.14 * c;
  const disc = Math.max(0, b * b - 4 * a * d);
  const y = (-b + Math.sqrt(disc)) / (2 * a);
  return y / 1.08;
}

function hexToRgb01(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

function mixRgb(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

function invAcesRgb(rgb) {
  return [invAcesChan(rgb[0]), invAcesChan(rgb[1]), invAcesChan(rgb[2])];
}

function scaleRgb(rgb, k) {
  return [rgb[0] * k, rgb[1] * k, rgb[2] * k];
}

const CK_EARTH_HEX = [
  '#181b28', '#272b3d', '#3c4054', '#5a555b',
  '#7d6f61', '#a69072', '#ceb894', '#efe0be',
  '#e6d27a', '#fff2b6', '#fffef4',
];

const EARTH_PAL = (() => {
  const raw = CK_EARTH_HEX.map(hexToRgb01);
  // 8-tone painterly stone colors calibrated via exact inverse-ACES (all < 1.50 -> zero haze on rock!)
  const stoneHdr = raw.slice(0, 8).map(invAcesRgb);
  const stoneFlat = new Float32Array(32);
  for (let i = 0; i < 8; i++) {
    stoneFlat[i * 4 + 0] = stoneHdr[i][0];
    stoneFlat[i * 4 + 1] = stoneHdr[i][1];
    stoneFlat[i * 4 + 2] = stoneHdr[i][2];
    stoneFlat[i * 4 + 3] = 1.0;
  }
  // 4-tone swept dust colors calibrated via exact inverse-ACES
  const dShadow = invAcesRgb(mixRgb(raw[1], raw[2], 0.55));
  const dDark   = invAcesRgb(mixRgb(raw[2], raw[3], 0.60));
  const dMid    = invAcesRgb(mixRgb(raw[4], raw[5], 0.50));
  const dLit    = invAcesRgb(mixRgb(raw[5], raw[6], 0.65));
  const dustFlat = new Float32Array([
    ...dShadow, 1.0, ...dDark, 1.0, ...dMid, 1.0, ...dLit, 1.0,
  ]);
  // 4-tone clean pale-gold mineral leyline energy (ZERO red/orange shift under ACES!)
  const e0 = scaleRgb(raw[10], 2.35); // crisp mineral-white core
  const e1 = scaleRgb(raw[9], 1.95);  // pale mineral gold
  const e2 = scaleRgb(raw[8], 1.62);  // warm sandstone-gold (never red-orange)
  const e3 = invAcesRgb(mixRgb(raw[5], raw[8], 0.52));
  const energyFlat = new Float32Array([...e0, 1.0, ...e1, 1.0, ...e2, 1.0]);
  const glowDeep  = scaleRgb(mixRgb(raw[5], raw[8], 0.45), 1.15);
  const glowAmber = scaleRgb(raw[8], 1.38);
  const glowHot   = scaleRgb(mixRgb(raw[9], raw[10], 0.55), 1.90);
  return {
    S: stoneHdr,
    E: [e0, e1, e2, e3],
    stoneFlat,
    dustFlat,
    energyFlat,
    glowDeep,
    glowAmber,
    glowHot,
  };
})();

// ============================================================================
// Deterministic Facet & Fault Caches (zero per-frame alloc)
// ============================================================================
const _facetCache = new Map();
function getRockFacets(seed, count = 13) {
  const key = (seed * 31) ^ count;
  let cells = _facetCache.get(key);
  if (cells) return cells;

  const r = rng(seed, 79);
  cells = [];
  const cols = 3;
  const rows = Math.ceil(count / cols);
  for (let i = 0; i < count; i++) {
    const col = i % cols;
    const row = Math.floor(i / cols);
    const u = clamp((row + 0.22 + r.next() * 0.56) / rows, 0.05, 0.96);
    const p = clamp(((col + 0.18 + r.next() * 0.64) / cols) * 2 - 1, -0.88, 0.88);
    const tx = r.range(-0.48, 0.48);
    const ty = r.range(-0.44, 0.44);
    const tz = r.range(0.55, 0.95);
    const sx = r.range(0.82, 1.24);
    const sy = r.range(0.78, 1.22);
    const isTopCap = u > 0.78;
    const toneBias = r.range(-0.07, 0.07);
    const cellOrder = r.next();
    cells.push({ id: i, u, p, tx, ty, tz, sx, sy, isTopCap, toneBias, cellOrder });
  }
  if (_facetCache.size > 256) _facetCache.clear();
  _facetCache.set(key, cells);
  return cells;
}

const _faultCache = new Map();
function getFaultLines(seed, count = 8, minLen = 28, maxLen = 78) {
  const key = `${seed}:${count}:${minLen}:${maxLen}`;
  let cracks = _faultCache.get(key);
  if (cracks) return cracks;

  const R = rng(seed, 419);
  cracks = [];
  const addCrack = (x, y, a, len, t0, wide) => {
    const pts = [[x, y]];
    const step = 3.2;
    for (let d = 0; d < len; d += step) {
      a += R.range(-0.42, 0.42);
      x += Math.cos(a) * step;
      y += Math.sin(a) * step * 0.35;
      pts.push([x, y]);
    }
    cracks.push({ pts, t0, grow: R.range(0.14, 0.26), wide });
    return pts;
  };
  for (let i = 0; i < count; i++) {
    const a = (i / count) * TAU + R.range(-0.20, 0.20);
    const pts = addCrack(R.range(-3, 3), R.range(-1, 1), a, R.range(minLen, maxLen), R.range(0.0, 0.12), true);
    if (pts.length > 6) {
      const j = R.int(2, pts.length - 3);
      addCrack(
        pts[j][0], pts[j][1],
        a + R.sign() * R.range(0.42, 0.92),
        R.range(12, 26),
        0.10 + R.range(0, 0.12),
        false,
      );
    }
  }
  if (_faultCache.size > 64) _faultCache.clear();
  _faultCache.set(key, cracks);
  return cracks;
}

// ============================================================================
// Shared GLSL Shaders (1:1 Bit-Exact Port of CK_EARTH_LIB)
// ============================================================================
const GLSL_NOISE = `
uint hStep(uint h, int n) {
  h = (h ^ uint(n)) * 0x85ebca6bu;
  h ^= h >> 13u;
  h *= 0xc2b2ae35u;
  h ^= h >> 16u;
  return h;
}
float rand3(int a, int b, int c) {
  uint h = 0x9e3779b9u;
  h = hStep(h, a);
  h = hStep(h, b);
  h = hStep(h, c);
  return float(h) * (1.0 / 4294967296.0);
}
float noise2(float x, float y, int seed) {
  float flx = floor(x);
  float fly = floor(y);
  int ix = int(flx);
  int iy = int(fly);
  float fx = x - flx;
  float fy = y - fly;
  float ux = fx * fx * (3.0 - 2.0 * fx);
  float uy = fy * fy * (3.0 - 2.0 * fy);
  float a = rand3(ix, iy, seed);
  float b = rand3(ix + 1, iy, seed);
  float c = rand3(ix, iy + 1, seed);
  float d = rand3(ix + 1, iy + 1, seed);
  return mix(mix(a, b, ux), mix(c, d, ux), uy) * 2.0 - 1.0;
}
vec3 stoneColor(float lum, vec4 S[8]) {
  if (lum >= 0.90) return S[7].rgb;
  if (lum >= 0.77) return S[6].rgb;
  if (lum >= 0.63) return S[5].rgb;
  if (lum >= 0.49) return S[4].rgb;
  if (lum >= 0.36) return S[3].rgb;
  if (lum >= 0.24) return S[2].rgb;
  if (lum >= 0.13) return S[1].rgb;
  return S[0].rgb;
}
`;

const EARTH_SHADERS = {
  boxVS: `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_pos;
uniform vec4 u_box; // x0, y0, x1, y1 in 480x270 top-down pixels
void main() {
  vec2 uv = a_pos * 0.5 + 0.5;
  vec2 px = mix(u_box.xy, u_box.zw, uv);
  vec2 ndc = vec2((px.x / 480.0) * 2.0 - 1.0, 1.0 - (px.y / 270.0) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}`,

  slabFS: `#version 300 es
precision highp float;
out vec4 fragColor;

uniform vec2 u_origin;
uniform vec2 u_base;
uniform vec4 u_axis;      // ux, uy, nx, ny
uniform vec4 u_dims;      // len, halfW, topRatio, topTilt
uniform vec4 u_silL;      // kL1, wL1, kL2, wL2
uniform vec4 u_silR;      // kR1, wR1, kR2, wR2
uniform vec4 u_peak;      // peakShift, peakPeak, groundSink, depthDim
uniform vec4 u_fx;        // veinGlow, crushEdge, crushGlow, shatterU
uniform vec4 u_clip;      // minX, maxX, minY, maxY (local)
uniform float u_lp;
uniform int u_seed;
uniform int u_facetCount;
uniform vec4 u_facetsA[14]; // u, p, sx, sy
uniform vec4 u_facetsB[14]; // baseLit, cellOrder, 0, 0
uniform vec4 u_stone[8];
uniform vec4 u_energy[3];
${GLSL_NOISE}
void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = pix - u_origin;
  if (p.x < u_clip.x || p.x > u_clip.y || p.y < u_clip.z || p.y > u_clip.w) discard;

  float len = u_dims.x;
  float halfW = u_dims.y;
  float topRatio = u_dims.z;
  float topTilt = u_dims.w;
  float peakShift = u_peak.x;
  float peakPeak = u_peak.y;
  bool groundSink = u_peak.z > 0.5;
  float depthDim = u_peak.w;

  vec2 rel = p - u_base;
  float along = rel.x * u_axis.x + rel.y * u_axis.y;
  if (along < (groundSink ? -3.0 : -1.0) || along > len + peakPeak + halfW * 0.5 + 3.0) discard;
  float perp = rel.x * u_axis.z + rel.y * u_axis.w;
  if (abs(perp) > halfW * 1.42 + 2.0) discard;

  float invLen = 1.0 / max(1.0, len);
  float invHW = 1.0 / max(1.0, halfW);
  float aspect = len / max(4.0, halfW * 2.0);
  float u = clamp(along * invLen, 0.0, 1.2);

  float leftW;
  if (u < u_silL.x) leftW = mix(1.12, u_silL.y, u / u_silL.x);
  else if (u < u_silL.z) leftW = mix(u_silL.y, u_silL.w, (u - u_silL.x) / (u_silL.z - u_silL.x));
  else leftW = mix(u_silL.w, topRatio, clamp((u - u_silL.z) / max(0.08, 1.0 - u_silL.z), 0.0, 1.0));

  float rightW;
  if (u < u_silR.x) rightW = mix(1.08, u_silR.y, u / u_silR.x);
  else if (u < u_silR.z) rightW = mix(u_silR.y, u_silR.w, (u - u_silR.x) / (u_silR.z - u_silR.x));
  else rightW = mix(u_silR.w, topRatio * 0.96, clamp((u - u_silR.z) / max(0.08, 1.0 - u_silR.z), 0.0, 1.0));

  float notchL = floor(noise2(u * 5.2, 1.7, u_seed + 13) * 3.2) * 0.065 + noise2(u * 10.5, 4.1, u_seed + 29) * 0.06;
  float notchR = floor(noise2(u * 5.2, 8.3, u_seed + 43) * 3.2) * 0.065 + noise2(u * 10.5, 9.7, u_seed + 59) * 0.06;

  float leftLim = -halfW * (leftW + notchL);
  float rightLim = halfW * (rightW + notchR);
  if (perp < leftLim || perp > rightLim) discard;

  float pn = ((perp - leftLim) / max(1.0, rightLim - leftLim)) * 2.0 - 1.0;

  float crownSlope = pn < peakShift
    ? mix(-peakPeak * 0.52, peakPeak, (pn + 1.0) / max(0.15, peakShift + 1.0))
    : mix(peakPeak, -peakPeak * 0.68, (pn - peakShift) / max(0.15, 1.0 - peakShift));
  float crownChip = floor(noise2(pn * 3.8, 2.5, u_seed + 71) * 2.8) * 1.9 + noise2(pn * 8.5, 5.1, u_seed + 83) * 2.2;
  float crownY = len + perp * topTilt + crownSlope + crownChip;
  if (along > crownY) discard;

  if (groundSink) {
    float baseCurve = -2.4 + pn * pn * 3.4;
    if (along < baseCurve) discard;
  }

  float dLeft = perp - leftLim;
  float dRight = rightLim - perp;
  float dTop = crownY - along;

  float fu = along * invLen;
  float fp = perp * invHW;
  float wP = fp + noise2(fp * 2.8 + 3.1, fu * 3.2 + 1.4, u_seed + 101) * 0.28;
  float wU = fu + noise2(fp * 2.6 - 5.3, fu * 3.0 + 6.2, u_seed + 139) * 0.22;

  float d1 = 999.0;
  float d2 = 999.0;
  float lit1Base = u_facetsB[0].x;
  float lit2Base = u_facetsB[1].x;
  float order1 = u_facetsB[0].y;

  for (int i = 0; i < 14; i++) {
    if (i >= u_facetCount) break;
    vec4 fa = u_facetsA[i];
    vec4 fb = u_facetsB[i];
    float dp = (wP - fa.y) * fa.z;
    float du = (wU - fa.x) * aspect * fa.w;
    float dist = length(vec2(dp, du)) * 0.82 + (abs(dp) + abs(du)) * 0.18;
    if (dist < d1) {
      d2 = d1; lit2Base = lit1Base;
      d1 = dist; lit1Base = fb.x; order1 = fb.y;
    } else if (dist < d2) {
      d2 = dist; lit2Base = fb.x;
    }
  }

  float ridgeGap = d2 - d1;
  float veinGlow = u_fx.x;
  float crushEdge = u_fx.y;
  float crushGlow = u_fx.z;
  float shatterU = u_fx.w;

  if (shatterU > 0.01) {
    float crackOpen = shatterU * 0.24;
    float cellDrop = shatterU * 1.14 - (1.0 - clamp(fu, 0.0, 1.0)) * 0.14;
    if (ridgeGap < crackOpen || order1 < cellDrop) discard;
  }

  float fWarp = noise2(along * 0.08, perp * 0.09, u_seed + 173) * 5.2;
  float mainCrack1 = abs(perp - fWarp - (fu - 0.35) * halfW * 0.35) / max(4.0, halfW);
  float mainCrack2 = abs(perp + fWarp * 0.85 + halfW * 0.28 - fu * halfW * 0.45) / max(4.0, halfW);
  float fissureDist = min(mainCrack1, mainCrack2);
  float veinReach = clamp((1.04 - clamp(fu, 0.0, 1.0) * 0.62) * veinGlow, 0.0, 1.15);
  float veinW = 0.072 * clamp(veinReach, 0.0, 1.05);

  if (veinReach > 0.12 && fissureDist < veinW) {
    float hot = clamp((1.0 - fissureDist / max(0.01, veinW)) * veinReach, 0.0, 1.1);
    vec3 ec = hot > 0.78 ? u_energy[0].rgb : hot > 0.40 ? u_energy[1].rgb : u_energy[2].rgb;
    fragColor = vec4(ec, 1.0);
    return;
  }

  if (crushGlow > 0.08 && abs(crushEdge) > 0.5) {
    float dCrush = crushEdge < 0.0 ? dRight : dLeft;
    float hotBand = 1.6 + 2.4 * crushGlow;
    if (dCrush < hotBand) {
      float ch = clamp((1.0 - dCrush / hotBand) * crushGlow, 0.0, 1.1);
      vec3 ec = ch > 0.72 ? u_energy[0].rgb : ch > 0.36 ? u_energy[1].rgb : u_energy[2].rgb;
      fragColor = vec4(ec, 1.0);
      return;
    }
  }

  float uClamped = clamp(fu, 0.0, 1.0);
  float lit1 = clamp(lit1Base + (uClamped - 0.48) * 0.14, 0.05, 0.88);
  float lit2 = clamp(lit2Base + (uClamped - 0.48) * 0.14, 0.05, 0.88);

  float chipQ = noise2(floor(along * 0.42) * 0.48, floor(perp * 0.42) * 0.48, u_seed + 211);
  float chipStep = chipQ > 0.34 ? 0.09 : chipQ < -0.34 ? -0.10 : 0.0;
  float bedPhase = fu * 7.5 + fp * 0.45 + wU * 0.6;
  float bedF = bedPhase - floor(bedPhase);
  float bedStep = bedF < 0.11 ? -0.11 : bedF < 0.20 ? 0.08 : 0.0;

  float lum = lit1 + chipStep + bedStep;

  float topCapDepth = clamp(halfW * 0.18, 2.4, 4.8);
  if (dTop < topCapDepth) {
    float capK = 1.0 - dTop / topCapDepth;
    float capSide = pn < 0.25 ? 0.14 : -0.12;
    lum = max(lum, mix(0.52, 0.80, capK) + capSide + chipStep * 0.6);
  } else if (dTop < topCapDepth + 1.4 && pn < 0.35) {
    lum = min(0.95, lum + 0.18);
  }

  if (ridgeGap < 0.078) {
    if (lit1 > lit2 + 0.07) lum += 0.16;
    else if (lit1 < lit2 - 0.07) lum -= 0.19;
  }

  if (fissureDist < 0.042 && dTop > 3.0) lum -= 0.24;

  float edgeLightLeft = -u_lp;
  if (dTop < 1.3 && pn < 0.30) {
    lum = max(lum, 0.82);
  } else if (dLeft < 1.6 && edgeLightLeft > 0.1) {
    lum = min(0.94, lum + 0.17);
  } else if (dRight < 2.8 && edgeLightLeft > 0.1) {
    lum = max(0.04, lum - 0.18);
  }

  if (veinReach > 0.14 && fissureDist < veinW * 2.8) {
    lum += (1.0 - fissureDist / (veinW * 2.8)) * veinReach * 0.22;
  }
  if (crushGlow > 0.12 && abs(crushEdge) > 0.5) {
    float dCrush = crushEdge < 0.0 ? dRight : dLeft;
    if (dCrush < 11.0) lum += (1.0 - dCrush / 11.0) * crushGlow * 0.26;
  }
  if (groundSink && fu < 0.12) {
    lum -= (1.0 - fu / 0.12) * 0.18;
  }

  fragColor = vec4(stoneColor(clamp(lum * depthDim, 0.04, 0.96), u_stone), 1.0);
}`,

  boulderFS: `#version 300 es
precision highp float;
out vec4 fragColor;

uniform vec2 u_origin;
uniform vec4 u_geom;      // cx, cy, rx, ry
uniform vec4 u_rotFx;     // cosRot, sinRot, veinGlow, shatterU
uniform float u_depthDim;
uniform vec4 u_clip;
uniform int u_seed;
uniform int u_facetCount;
uniform float u_cuts[7];
uniform vec4 u_facetsA[14];
uniform vec4 u_facetsB[14]; // lit, cellOrder, 0, 0
uniform vec4 u_stone[8];
uniform vec4 u_energy[3];
${GLSL_NOISE}
void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = pix - u_origin;
  if (p.x < u_clip.x || p.x > u_clip.y || p.y < u_clip.z || p.y > u_clip.w) discard;

  float dx = p.x - u_geom.x;
  float dy = p.y - u_geom.y;
  float rx = u_geom.z;
  float ry = u_geom.w;
  float c0 = u_rotFx.x;
  float s0 = u_rotFx.y;
  float veinGlow = u_rotFx.z;
  float shatterU = u_rotFx.w;

  float lx = (dx * c0 + dy * s0) / rx;
  float ly = (-dx * s0 + dy * c0) / ry;
  if (lx * lx + ly * ly > 1.48) discard;

  float dMax = -9.0;
  for (int i = 0; i < 7; i++) {
    float fa = (float(i) / 7.0) * 6.2831853 + 0.25;
    float proj = (lx * cos(fa) + ly * sin(fa)) / u_cuts[i];
    if (proj > dMax) dMax = proj;
  }
  float edgeChip = noise2(lx * 3.8, ly * 3.8, u_seed + 17) * 0.10;
  if (dMax + edgeChip > 1.0) discard;

  float wP = lx + noise2(lx * 2.6 + 2.1, ly * 2.6 - 1.3, u_seed + 43) * 0.26;
  float wU = (ly * 0.5 + 0.5) + noise2(lx * 2.4 - 4.7, ly * 2.4 + 3.9, u_seed + 89) * 0.16;

  float d1 = 999.0, d2 = 999.0;
  float lit1 = u_facetsB[0].x, lit2 = u_facetsB[1].x, order1 = u_facetsB[0].y;
  for (int i = 0; i < 14; i++) {
    if (i >= u_facetCount) break;
    vec4 fa = u_facetsA[i];
    vec4 fb = u_facetsB[i];
    float dp = (wP - fa.y) * fa.z;
    float du = (wU - fa.x) * 1.9 * fa.w;
    float dist = length(vec2(dp, du)) * 0.82 + (abs(dp) + abs(du)) * 0.18;
    if (dist < d1) {
      d2 = d1; lit2 = lit1;
      d1 = dist; lit1 = fb.x; order1 = fb.y;
    } else if (dist < d2) {
      d2 = dist; lit2 = fb.x;
    }
  }
  float ridgeGap = d2 - d1;

  if (shatterU > 0.01) {
    if (ridgeGap < shatterU * 0.26 || order1 < shatterU * 1.12) discard;
  }

  float fW = noise2(lx * 3.2, ly * 3.2, u_seed + 131) * 0.24;
  float crack1 = abs(lx - ly * 0.55 - fW);
  float crack2 = abs(ly + lx * 0.45 + fW * 0.8 + 0.18);
  float fissure = min(crack1, crack2);
  float veinW = 0.085 * clamp(veinGlow, 0.0, 1.05);

  if (veinGlow > 0.10 && fissure < veinW) {
    float hot = clamp((1.0 - fissure / max(0.01, veinW)) * veinGlow, 0.0, 1.1);
    vec3 ec = hot > 0.78 ? u_energy[0].rgb : hot > 0.40 ? u_energy[1].rgb : u_energy[2].rgb;
    fragColor = vec4(ec, 1.0);
    return;
  }

  float chipQ = noise2(floor(lx * rx * 0.42) * 0.48, floor(ly * ry * 0.42) * 0.48, u_seed + 197);
  float chipStep = chipQ > 0.34 ? 0.09 : chipQ < -0.34 ? -0.10 : 0.0;
  float lum = lit1 + chipStep;

  if (ridgeGap < 0.085) {
    if (lit1 > lit2 + 0.07) lum += 0.17;
    else if (lit1 < lit2 - 0.07) lum -= 0.19;
  }
  if (fissure < 0.05) lum -= 0.24;

  float worldDot = (-dx * 0.66 - dy * 0.75) / max(4.0, (rx + ry) * 0.5);
  float rimDist = 1.0 - (dMax + edgeChip);
  if (rimDist < 0.12) {
    if (worldDot > 0.24) lum = min(0.95, lum + 0.18);
    else if (worldDot < -0.20) lum = max(0.04, lum - 0.18);
  }
  if (veinGlow > 0.14 && fissure < veinW * 2.6) {
    lum += (1.0 - fissure / (veinW * 2.6)) * veinGlow * 0.22;
  }

  fragColor = vec4(stoneColor(clamp(lum * u_depthDim, 0.04, 0.96), u_stone), 1.0);
}`,

  // Instanced 3D Polyhedral Tumbling Stone Chunks (handles 50+ boulders in 1 GPU draw call!)
  chunkVS: `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad;
layout(location = 1) in vec4 a_geo;    // cx, cy (local), rad, ang
layout(location = 2) in vec4 a_misc;   // asp, life01, hotRim, pad
layout(location = 3) in vec4 a_cutsA;  // c0, c1, c2, c3
layout(location = 4) in vec4 a_cutsB;  // c4, apexX, apexY, 0

uniform vec2 u_origin;
out vec4 v_geo;
out vec4 v_misc;
out vec4 v_cutsA;
out vec4 v_cutsB;

void main() {
  v_geo = a_geo;
  v_misc = a_misc;
  v_cutsA = a_cutsA;
  v_cutsB = a_cutsB;
  float pad = a_misc.w;
  vec2 px = u_origin + a_geo.xy + a_quad * pad;
  vec2 ndc = vec2((px.x / 480.0) * 2.0 - 1.0, 1.0 - (px.y / 270.0) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}`,

  chunkFS: `#version 300 es
precision highp float;
in vec4 v_geo;
in vec4 v_misc;
in vec4 v_cutsA;
in vec4 v_cutsB;
out vec4 fragColor;

uniform vec2 u_origin;
uniform vec4 u_clip;
uniform vec4 u_stone[8];
uniform vec4 u_energy[3];

vec3 stoneColor(float lum) {
  if (lum >= 0.90) return u_stone[7].rgb;
  if (lum >= 0.77) return u_stone[6].rgb;
  if (lum >= 0.63) return u_stone[5].rgb;
  if (lum >= 0.49) return u_stone[4].rgb;
  if (lum >= 0.36) return u_stone[3].rgb;
  if (lum >= 0.24) return u_stone[2].rgb;
  if (lum >= 0.13) return u_stone[1].rgb;
  return u_stone[0].rgb;
}

void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = pix - u_origin;
  if (p.x < u_clip.x || p.x > u_clip.y || p.y < u_clip.z || p.y > u_clip.w) discard;

  float rad = v_geo.z;
  float dx = p.x - v_geo.x;
  float dy = p.y - v_geo.y;

  // Tiny 1..2px stone chips
  if (rad < 2.2) {
    int ix = int(round(dx));
    int iy = int(round(dy));
    if (ix == 0 && iy == 0) {
      fragColor = vec4(v_misc.z > 0.45 ? u_energy[1].rgb : u_stone[6].rgb, 1.0);
      return;
    }
    if (ix == 1 && iy == 0) { fragColor = vec4(u_stone[3].rgb, 1.0); return; }
    if (ix == 0 && iy == 1) { fragColor = vec4(u_stone[1].rgb, 1.0); return; }
    discard;
  }

  float ang = v_geo.w;
  float asp = v_misc.x;
  float hotRim = v_misc.z;
  float c0 = cos(ang), s0 = sin(ang);
  float invR = 1.0 / rad;
  float lx = (dx * c0 + dy * s0) * invR;
  float ly = ((-dx * s0 + dy * c0) / asp) * invR;
  if (lx * lx + ly * ly > 1.35) discard;

  float dMax = -9.0, dSecond = -9.0;
  int faceId = 0;
  for (int i = 0; i < 5; i++) {
    float cut = i == 0 ? v_cutsA.x : i == 1 ? v_cutsA.y : i == 2 ? v_cutsA.z : i == 3 ? v_cutsA.w : v_cutsB.x;
    float fa = (float(i) / 5.0) * 6.2831853 + 0.35;
    float proj = (lx * cos(fa) + ly * sin(fa)) / cut;
    if (proj > dMax) {
      dSecond = dMax;
      dMax = proj;
      faceId = i;
    } else if (proj > dSecond) {
      dSecond = proj;
    }
  }
  if (dMax > 1.0) discard;

  float distApex = length(vec2(lx - v_cutsB.y, ly - v_cutsB.z));
  bool isTopFacet = distApex < 0.42;
  bool isCrownRidge = abs(distApex - 0.42) < 0.12;
  bool isSideRidge = (dMax - dSecond) < 0.14;

  float worldLight = (-dx * 0.66 - dy * 0.75) * invR;
  float facetAng = (float(faceId) / 5.0) * 6.2831853 + 0.35 + ang;
  float facetDot = -cos(facetAng) * 0.66 - sin(facetAng) * 0.75;

  float lum = isTopFacet
    ? (0.62 + 0.18 * worldLight)
    : (0.34 + 0.36 * facetDot + 0.16 * worldLight);

  if ((isCrownRidge || isSideRidge) && worldLight > -0.05) lum += 0.17;
  if (dMax > 1.0 - 1.35 * invR) {
    if (worldLight > 0.28) lum += 0.13;
    else if (worldLight < -0.22) lum -= 0.16;
  }

  if (hotRim > 0.25 && dMax > 0.72 && facetDot > 0.18) {
    lum = min(0.95, lum + hotRim * 0.22);
  }

  fragColor = vec4(stoneColor(clamp(lum, 0.06, 0.97)), 1.0);
}`,

  // Swept Rolling Dust Waves (mode 0, opaque 4-tone) & Additive Ground Dust Haze (mode 1, alpha 0)
  dustFS: `#version 300 es
precision highp float;
out vec4 fragColor;

uniform vec2 u_origin;
uniform vec4 u_geom;     // cx, cy, rx, ry
uniform vec4 u_params;   // dirX, time, lifeOrInt, mode (0=wave, 1=haze)
uniform vec4 u_clip;
uniform int u_seed;
uniform vec4 u_dust[4];  // shadow, dark, mid, lit
uniform vec3 u_glowDeep;
uniform vec3 u_glowAmber;
${GLSL_NOISE}
void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = pix - u_origin;
  if (p.x < u_clip.x || p.x > u_clip.y || p.y < u_clip.z || p.y > u_clip.w) discard;

  float nx = (p.x - u_geom.x) / u_geom.z;
  float ny = (p.y - u_geom.y) / u_geom.w;
  float t = u_params.y;

  if (u_params.w > 0.5) {
    // Mode 1: drawEarthDustHaze (pure additive warm-amber ground light haze)
    float d2 = nx * nx + ny * ny;
    if (d2 >= 1.0) discard;
    float falloff = 1.0 - sqrt(d2);
    float n1 = noise2(p.x * 0.055 + t * 0.85, p.y * 0.065 + t * 1.1, u_seed + 19);
    float n2 = noise2(p.x * 0.12 - t * 1.1, p.y * 0.11 + t * 0.7, u_seed + 59);
    float billow = clamp(0.48 + 0.36 * n1 + 0.22 * n2, 0.0, 1.0);
    float k = falloff * falloff * (0.28 + 0.82 * billow) * u_params.z;
    if (k < 0.015) discard;
    vec3 col = billow > 0.66 ? u_glowAmber : u_glowDeep;
    fragColor = vec4(col * k, 0.0);
    return;
  }

  // Mode 0: drawSweptDustWave (opaque 4-tone rolling dust billow)
  float dirX = u_params.x;
  float life01 = u_params.z;
  float shearX = nx - dirX * (-ny) * 0.34;
  float d = length(vec2(shearX, ny * (ny > 0.0 ? 1.45 : 0.95)));
  if (d > 1.18) discard;

  float n1 = noise2(p.x * 0.11 - dirX * t * 3.8, p.y * 0.15 + t * 1.4, u_seed + 17);
  float n2 = noise2(p.x * 0.24 - dirX * t * 5.2, p.y * 0.24 - t * 1.1, u_seed + 47);
  float billow = (1.0 - d) + n1 * 0.38 + n2 * 0.18;
  float cut = mix(0.56, 0.07, life01);
  if (billow < cut) discard;

  float lit = (-ny * 0.62 - nx * dirX * 0.18) + billow * 0.52;
  vec3 col = lit > 0.78 ? u_dust[3].rgb : lit > 0.50 ? u_dust[2].rgb : lit > 0.24 ? u_dust[1].rgb : u_dust[0].rgb;
  if (lit > 0.84 && life01 > 0.55) {
    col += u_glowDeep * (0.06 * life01);
  }
  fragColor = vec4(col, 1.0);
}`,

  // Instanced Crisp 1px Pixel-Snapped Lines & Dots (for Seals, Faults, Streaks, Flashes, Mineral Sparks)
  lineVS: `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad; // [-1..1]
layout(location = 1) in vec4 a_seg;  // x0, y0, x1, y1 (480x270 top-down px)
layout(location = 2) in vec4 a_col;  // r, g, b, halfThickPx

out vec3 v_col;
void main() {
  v_col = a_col.rgb;
  vec2 p0 = a_seg.xy;
  vec2 p1 = a_seg.zw;
  vec2 d = p1 - p0;
  float len = length(d);
  float ht = max(0.55, a_col.w);
  vec2 px;
  if (len < 0.25) {
    px = p0 + a_quad * ht;
  } else {
    vec2 dir = d / len;
    vec2 nrm = vec2(-dir.y, dir.x);
    vec2 mid = (p0 + p1) * 0.5;
    px = mid + dir * (a_quad.x * (len * 0.5 + 0.5)) + nrm * (a_quad.y * ht);
  }
  vec2 ndc = vec2((px.x / 480.0) * 2.0 - 1.0, 1.0 - (px.y / 270.0) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}`,

  lineFS: `#version 300 es
precision highp float;
in vec3 v_col;
out vec4 fragColor;
void main() {
  fragColor = vec4(v_col, 1.0);
}`,

  // Instanced Pure-Additive Soft Quadratic Glows (1:1 port of p.glow, alpha = 0 -> ZERO dark halos!)
  glowVS: `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad;
layout(location = 1) in vec4 a_posRK; // cx, cy (480x270 px), radius, k
layout(location = 2) in vec3 a_col;   // r, g, b

out vec2 v_uv;
out float v_k;
out vec3 v_col;
void main() {
  v_uv = a_quad;
  v_k = a_posRK.w;
  v_col = a_col;
  vec2 px = a_posRK.xy + a_quad * a_posRK.z;
  vec2 ndc = vec2((px.x / 480.0) * 2.0 - 1.0, 1.0 - (px.y / 270.0) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}`,

  glowFS: `#version 300 es
precision highp float;
in vec2 v_uv;
in float v_k;
in vec3 v_col;
out vec4 fragColor;
void main() {
  float d = length(v_uv);
  if (d >= 1.0) discard;
  float f = 1.0 - d;
  float inten = f * f * v_k;
  if (inten < 0.004) discard;
  fragColor = vec4(v_col * inten, 0.0);
}`,

  // Chunky Carved 3D-Beveled Hexagonal Stone Shield with Embedded Glowing Golden Mineral Cracks
  hexShieldFS: `#version 300 es
precision highp float;
out vec4 fragColor;

uniform vec2 u_origin;
uniform vec4 u_geom;    // cx, cy, rx, ry
uniform vec4 u_fx;      // phase, breath, sweepPos, sweepSin
uniform vec4 u_clip;    // minX, maxX, minY, maxY
uniform int u_seed;
uniform vec4 u_stone[8];
uniform vec4 u_energy[3];
uniform vec3 u_glowAmber;
${GLSL_NOISE}

float segDist(vec2 p, vec2 a, vec2 b) {
  vec2 pa = p - a, ba = b - a;
  float h = clamp(dot(pa, ba) / max(0.0001, dot(ba, ba)), 0.0, 1.0);
  return length(pa - ba * h);
}

void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = pix - u_origin;
  if (p.x < u_clip.x || p.x > u_clip.y || p.y < u_clip.z || p.y > u_clip.w) discard;

  float nx = (p.x - u_geom.x) / max(4.0, u_geom.z);
  float ny = (p.y - u_geom.y) / max(4.0, u_geom.w);
  float breath = u_fx.y;
  float sweepPos = u_fx.z;
  float sweepSin = u_fx.w;

  // Rugged bastion-shield hexagon (broad carved shoulders, subtly tapered lower point)
  float taper = 1.0 - max(0.0, ny) * 0.13;
  float sideHex = abs(nx) / taper;
  float diagHex = abs(nx) * 0.50 + abs(ny) * 0.87;
  float hex = max(sideHex, diagHex);

  // Subtle hand-chipped irregular rock silhouette (never a sterile CAD polygon)
  float edgeChip = noise2(nx * 4.8, ny * 4.8, u_seed + 17) * 0.048
                 + floor(noise2(nx * 2.6, ny * 2.6, u_seed + 41) * 2.2) * 0.018;
  float dHex = hex + edgeChip;
  if (dHex > 1.08) discard;

  // Soft warm golden-amber rim halo leaking just outside the carved rock edge
  if (dHex > 1.0) {
    float f = clamp(1.0 - (dHex - 1.0) / 0.08, 0.0, 1.0);
    fragColor = vec4(u_glowAmber * (f * f * 0.24 * breath), 0.0);
    return;
  }

  // Diagonal mineral shimmer wave sweeping across the carved stone every 2.0s
  float diagCoord = nx * 0.72 + ny * 0.72;
  float sheen = sweepSin > 0.001 ? exp(-pow((diagCoord - sweepPos) / 0.22, 2.0)) * sweepSin : 0.0;

  // Carved glowing Earth Sigil + 3 jagged branching mineral fissures radiating into the stone
  vec2 q = vec2(nx, ny);
  float w1 = noise2(nx * 5.2 + 1.3, ny * 5.2 - 2.1, u_seed + 79) * 0.068;
  float w2 = noise2(nx * 6.4 - 3.7, ny * 6.4 + 4.1, u_seed + 131) * 0.058;
  vec2 qw = q + vec2(w1, w2);

  // Central carved earth diamond-rune
  float runeRing = abs(abs(nx) * 1.18 + abs(ny + 0.03) * 0.94 - 0.30);
  float runeDot = length(vec2(nx * 1.15, (ny + 0.03) * 0.92));

  // 3 branching jagged mineral cracks from the central rune toward the rock bevels
  float c1 = segDist(qw, vec2(0.16, -0.14), vec2(0.84, -0.52));  // upper-right fissure
  float c2 = segDist(qw, vec2(-0.18, 0.10), vec2(-0.86, 0.38));  // lower-left fissure
  float c3 = segDist(qw, vec2(0.06, 0.24), vec2(0.46, 0.86));    // lower-right fissure
  float c4 = segDist(qw, vec2(-0.12, -0.22), vec2(-0.46, -0.78)); // upper-left crack
  float crackD = min(min(c1, c2), min(c3, c4));

  float runeW = 0.056 + 0.014 * sheen;
  float crackW = 0.050 * smoothstep(1.02, 0.22, dHex) + 0.012 * sheen;
  bool onRune = runeRing < runeW || runeDot < 0.115;
  bool onCrack = crackD < crackW && dHex < 0.93;

  if (onRune || onCrack) {
    float hotRune = onRune ? clamp(1.0 - min(runeRing / max(0.01, runeW), runeDot / 0.115), 0.0, 1.0) : 0.0;
    float hotCrack = onCrack ? clamp(1.0 - crackD / max(0.01, crackW), 0.0, 1.0) : 0.0;
    float hot = clamp((max(hotRune, hotCrack * 0.92) * 0.86 + 0.24 * sheen) * breath, 0.0, 1.15);
    vec3 ec = hot > 0.72 ? u_energy[0].rgb : hot > 0.36 ? u_energy[1].rgb : u_energy[2].rgb;
    fragColor = vec4(ec, 1.0);
    return;
  }

  // Sculpted 3D Bevel Frame vs Recessed Chiseled Inner Granite Slab
  bool isOuterRim = dHex > 0.905;
  bool isBevel = dHex > 0.675;
  bool isInnerCrease = abs(dHex - 0.675) < 0.058;

  // Directional top-left key light (-0.66, -0.75) across each of the 6 carved stone facets
  float lum;
  if (isBevel) {
    vec2 fn;
    if (sideHex >= diagHex) {
      fn = nx < 0.0 ? vec2(-0.92, -0.14) : vec2(0.92, 0.14);
    } else {
      fn = vec2(nx < 0.0 ? -0.54 : 0.54, ny < 0.0 ? -0.84 : 0.84);
    }
    float dotL = fn.x * (-0.66) + fn.y * (-0.75);
    lum = 0.46 + dotL * 0.40;
  } else {
    // Recessed inner stone face with subtle directional gradient & chiseled rock grain
    float gradL = (-nx * 0.56 - ny * 0.68) * 0.24;
    float facetN = noise2(floor(nx * 5.0) * 0.55, floor(ny * 6.0) * 0.55, u_seed + 199);
    lum = 0.44 + gradL + facetN * 0.14;
  }

  // Pixel-crisp rock chisel chips
  float chipQ = noise2(floor(p.x * 0.52) * 0.58, floor(p.y * 0.52) * 0.58, u_seed + 241);
  if (chipQ > 0.34) lum += 0.08;
  else if (chipQ < -0.34) lum -= 0.09;

  // Crisp inner bevel crease catchlight (top-left bright, bottom-right dark undercut)
  if (isInnerCrease) {
    float creaseDot = -nx * 0.66 - ny * 0.75;
    lum += creaseDot > 0.05 ? 0.18 : -0.22;
  }

  // Warm stone rim glow bouncing right beside the glowing mineral cracks & central rune
  float glowProx = min(runeRing, crackD);
  if (glowProx < 0.18) {
    lum += (1.0 - glowProx / 0.18) * (0.24 + 0.12 * sheen) * breath;
  }

  // Subtle diagonal specular gleam catching the top-left bevel during sweep
  if (sheen > 0.08 && (isBevel || isInnerCrease)) {
    lum += sheen * 0.22;
  }

  // Crisp dark-slate rock outline so carved stone reads cleanly on both bright Glade & dark Citadel
  if (isOuterRim) {
    float rimLight = -nx * 0.66 - ny * 0.75;
    lum = rimLight > 0.45 ? 0.30 : 0.06;
  }

  fragColor = vec4(stoneColor(clamp(lum, 0.04, 0.96), u_stone), 1.0);
}`,
};

// ============================================================================
// Context-Scoped GPU Resources & Draw Dispatchers
// ============================================================================
const MAX_CHUNKS = 128;
const MAX_LINES = 640;
const MAX_GLOWS = 160;

function getEarthGpu(st, passes) {
  let res = st.customRes.earthGpu;
  if (res) return res;

  const { gl } = st;
  const progs = {
    slab: passes.getOrCreateProgram(st, 'earthSlab', EARTH_SHADERS.boxVS, EARTH_SHADERS.slabFS),
    boulder: passes.getOrCreateProgram(st, 'earthBoulder', EARTH_SHADERS.boxVS, EARTH_SHADERS.boulderFS),
    chunk: passes.getOrCreateProgram(st, 'earthChunk', EARTH_SHADERS.chunkVS, EARTH_SHADERS.chunkFS),
    dust: passes.getOrCreateProgram(st, 'earthDust', EARTH_SHADERS.boxVS, EARTH_SHADERS.dustFS),
    line: passes.getOrCreateProgram(st, 'earthLine', EARTH_SHADERS.lineVS, EARTH_SHADERS.lineFS),
    glow: passes.getOrCreateProgram(st, 'earthGlow', EARTH_SHADERS.glowVS, EARTH_SHADERS.glowFS),
    hexShield: passes.getOrCreateProgram(st, 'earthHexShield', EARTH_SHADERS.boxVS, EARTH_SHADERS.hexShieldFS),
  };

  // Shared unit quad VBO
  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);

  const makeInstanced = (maxCount, floatsPerInst, attribSizes) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const data = new Float32Array(maxCount * floatsPerInst);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    const stride = floatsPerInst * 4;
    let off = 0;
    for (let i = 0; i < attribSizes.length; i++) {
      const sz = attribSizes[i];
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(i + 1, sz, gl.FLOAT, false, stride, off);
      gl.vertexAttribDivisor(i + 1, 1);
      off += sz * 4;
    }
    gl.bindVertexArray(null);
    return { vao, buf, data, maxCount, floatsPerInst };
  };

  res = {
    progs,
    chunkInst: makeInstanced(MAX_CHUNKS, 16, [4, 4, 4, 4]),
    lineInst: makeInstanced(MAX_LINES, 8, [4, 4]),
    glowInst: makeInstanced(MAX_GLOWS, 7, [4, 3]),
    facetsA: new Float32Array(14 * 4),
    facetsB: new Float32Array(14 * 4),
    cuts7: new Float32Array(7),
  };
  st.customRes.earthGpu = res;
  return res;
}

class EarthBatch {
  constructor(st, passes, originX, originY, clip) {
    this.st = st;
    this.gl = st.gl;
    this.gpu = getEarthGpu(st, passes);
    this.ox = originX;
    this.oy = originY;
    this.clip = clip;
    this.chunkCount = 0;
    this.lineCount = 0;
    this.glowCount = 0;
  }

  inClip(x, y, margin = 2) {
    return x >= this.clip[0] + margin && x <= this.clip[1] - margin &&
           y >= this.clip[2] + margin && y <= this.clip[3] - margin;
  }

  addLine(x0, y0, x1, y1, col, halfThick = 0.56) {
    const inst = this.gpu.lineInst;
    if (this.lineCount >= inst.maxCount) this.flushLines();
    const b = this.lineCount * 8;
    const d = inst.data;
    d[b + 0] = this.ox + x0;
    d[b + 1] = this.oy + y0;
    d[b + 2] = this.ox + x1;
    d[b + 3] = this.oy + y1;
    d[b + 4] = col[0];
    d[b + 5] = col[1];
    d[b + 6] = col[2];
    d[b + 7] = halfThick;
    this.lineCount++;
  }

  addPx(x, y, col) {
    this.addLine(Math.round(x), Math.round(y), Math.round(x), Math.round(y), col, 0.52);
  }

  addGlow(x, y, radius, col, k) {
    if (radius < 1 || k <= 0.004) return;
    const inst = this.gpu.glowInst;
    if (this.glowCount >= inst.maxCount) this.flushGlows();
    const b = this.glowCount * 7;
    const d = inst.data;
    d[b + 0] = this.ox + x;
    d[b + 1] = this.oy + y;
    d[b + 2] = radius;
    d[b + 3] = k;
    d[b + 4] = col[0];
    d[b + 5] = col[1];
    d[b + 6] = col[2];
    this.glowCount++;
  }

  addChunk(x, y, radius, ang, seed, life01, hotRim = 0) {
    const rad = radius * (0.50 + 0.50 * clamp(life01 * 1.4, 0, 1));
    if (life01 <= 0.04 || rad < 1.35) return;
    if (rad < 2.2) {
      if (!this.inClip(x, y, 1)) return;
      if (hotRim > 0.35) this.addGlow(x, y, 3.6, EARTH_PAL.E[2], 0.22 * hotRim * life01);
    }
    const inst = this.gpu.chunkInst;
    if (this.chunkCount >= inst.maxCount) this.flushChunks();
    const r = rng(seed, 53);
    const asp = rad < 2.2 ? 1.0 : r.range(0.66, 1.38);
    const c0 = rad < 2.2 ? 1 : r.range(0.74, 1.05);
    const c1 = rad < 2.2 ? 1 : r.range(0.70, 1.02);
    const c2 = rad < 2.2 ? 1 : r.range(0.76, 1.06);
    const c3 = rad < 2.2 ? 1 : r.range(0.68, 0.98);
    const c4 = rad < 2.2 ? 1 : r.range(0.72, 1.04);
    const apexX = rad < 2.2 ? 0 : r.range(-0.24, 0.18);
    const apexY = rad < 2.2 ? 0 : r.range(-0.26, 0.16);
    const pad = rad < 2.2 ? 2.5 : Math.ceil(rad * Math.max(1, asp) + 2.5);

    const b = this.chunkCount * 16;
    const d = inst.data;
    d[b + 0] = x; d[b + 1] = y; d[b + 2] = rad; d[b + 3] = ang;
    d[b + 4] = asp; d[b + 5] = life01; d[b + 6] = hotRim; d[b + 7] = pad;
    d[b + 8] = c0; d[b + 9] = c1; d[b + 10] = c2; d[b + 11] = c3;
    d[b + 12] = c4; d[b + 13] = apexX; d[b + 14] = apexY; d[b + 15] = 0;
    this.chunkCount++;
  }

  flushChunks() {
    if (!this.chunkCount) return;
    const { gl, gpu } = this;
    const inst = gpu.chunkInst;
    const p = gpu.progs.chunk;
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(p.prog);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform4f(p.u.u_clip, this.clip[0], this.clip[1], this.clip[2], this.clip[3]);
    gl.uniform4fv(p.u.u_stone, EARTH_PAL.stoneFlat);
    gl.uniform4fv(p.u.u_energy, EARTH_PAL.energyFlat);
    gl.bindVertexArray(inst.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst.data.subarray(0, this.chunkCount * 16));
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.chunkCount);
    gl.bindVertexArray(null);
    this.chunkCount = 0;
  }

  flushLines() {
    if (!this.lineCount) return;
    const { gl, gpu } = this;
    const inst = gpu.lineInst;
    const p = gpu.progs.line;
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(p.prog);
    gl.bindVertexArray(inst.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst.data.subarray(0, this.lineCount * 8));
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.lineCount);
    gl.bindVertexArray(null);
    this.lineCount = 0;
  }

  flushGlows() {
    if (!this.glowCount) return;
    const { gl, gpu } = this;
    const inst = gpu.glowInst;
    const p = gpu.progs.glow;
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    gl.useProgram(p.prog);
    gl.bindVertexArray(inst.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst.data.subarray(0, this.glowCount * 7));
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.glowCount);
    gl.bindVertexArray(null);
    this.glowCount = 0;
  }

  flushAll() {
    this.flushChunks();
    this.flushLines();
    this.flushGlows();
  }

  drawDust(cx, cy, rx, ry, dirX, t, seed, lifeOrInt, mode) {
    if (mode === 0 && (lifeOrInt <= 0.05 || rx < 4 || ry < 2.5)) return;
    if (mode === 1 && (lifeOrInt <= 0.012 || rx < 4 || ry < 3)) return;
    this.flushChunks();
    this.flushLines();
    const { gl, gpu, st } = this;
    const pad = mode === 0 ? 3 : 1;
    const x0 = Math.max(this.clip[0], Math.floor(cx - rx - pad));
    const x1 = Math.min(this.clip[1], Math.ceil(cx + rx + pad));
    const y0 = Math.max(this.clip[2], Math.floor(cy - ry - pad));
    const y1 = Math.min(this.clip[3], Math.ceil(cy + ry + pad));
    if (x0 >= x1 || y0 >= y1) return;

    if (mode === 1) gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    else gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const p = gpu.progs.dust;
    gl.useProgram(p.prog);
    gl.uniform4f(p.u.u_box, this.ox + x0 - 1, this.oy + y0 - 1, this.ox + x1 + 1, this.oy + y1 + 1);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform4f(p.u.u_geom, cx, cy, rx, ry);
    gl.uniform4f(p.u.u_params, dirX, t, lifeOrInt, mode);
    gl.uniform4f(p.u.u_clip, this.clip[0], this.clip[1], this.clip[2], this.clip[3]);
    gl.uniform1i(p.u.u_seed, seed | 0);
    gl.uniform4fv(p.u.u_dust, EARTH_PAL.dustFlat);
    gl.uniform3fv(p.u.u_glowDeep, EARTH_PAL.glowDeep);
    gl.uniform3fv(p.u.u_glowAmber, EARTH_PAL.glowAmber);
    gl.bindVertexArray(st.quadVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  drawTectonicSlab(opts) {
    const {
      bx, by, ang, len, halfW,
      topRatio = 0.72, topTilt = 0.18,
      seed = 1, veinGlow = 0, crushEdge = 0, crushGlow = 0,
      shatterU = 0, depthDim = 1.0, groundSink = true, facetCount = 13,
    } = opts;
    if (len < 4 || halfW < 3 || shatterU >= 0.99) return;
    this.flushAll();

    const { gl, gpu, st } = this;
    const ux = Math.cos(ang), uy = Math.sin(ang);
    const nx = -uy, ny = ux;
    const ex = bx + ux * len, ey = by + uy * len;

    const lwX = -0.66, lwY = -0.62, lwZ = 0.42;
    const lp = lwX * nx + lwY * ny;
    const lu = lwX * ux + lwY * uy;

    const r = rng(seed, 37);
    const kL1 = r.range(0.26, 0.44), wL1 = r.range(0.96, 1.18);
    const kL2 = r.range(0.58, 0.78), wL2 = r.range(0.76, 0.98);
    const kR1 = r.range(0.24, 0.46), wR1 = r.range(0.92, 1.14);
    const kR2 = r.range(0.56, 0.78), wR2 = r.range(0.72, 0.94);
    const peakShift = r.range(-0.32, 0.32);
    const peakPeak = r.range(0.06, 0.14) * len;

    const fc = Math.min(14, facetCount);
    const cells = getRockFacets(seed, fc);
    for (let i = 0; i < fc; i++) {
      const c = cells[i];
      const volNx = c.p * 0.85 + c.tx * 0.72;
      const volNy = (c.isTopCap ? 0.82 : (c.u - 0.42) * 0.45) + c.ty * 0.62;
      const volNz = c.tz * 0.68;
      const invM = 1 / Math.hypot(volNx, volNy, volNz);
      const dot = (volNx * lp + volNy * lu + volNz * lwZ) * invM;
      const baseLit = clamp(0.28 + dot * 0.56 + c.toneBias, 0.05, 0.86);
      gpu.facetsA[i * 4 + 0] = c.u;
      gpu.facetsA[i * 4 + 1] = c.p;
      gpu.facetsA[i * 4 + 2] = c.sx;
      gpu.facetsA[i * 4 + 3] = c.sy;
      gpu.facetsB[i * 4 + 0] = baseLit;
      gpu.facetsB[i * 4 + 1] = c.cellOrder;
      gpu.facetsB[i * 4 + 2] = 0;
      gpu.facetsB[i * 4 + 3] = 0;
    }

    const pad = Math.ceil(halfW * 1.45 + 6);
    const x0 = Math.max(this.clip[0], Math.floor(Math.min(bx, ex) - pad));
    const x1 = Math.min(this.clip[1], Math.ceil(Math.max(bx, ex) + pad));
    const y0 = Math.max(this.clip[2], Math.floor(Math.min(by, ey) - pad));
    const y1 = Math.min(this.clip[3], Math.ceil(Math.max(by, ey) + pad));
    if (x0 >= x1 || y0 >= y1) return;

    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const p = gpu.progs.slab;
    gl.useProgram(p.prog);
    gl.uniform4f(p.u.u_box, this.ox + x0 - 1, this.oy + y0 - 1, this.ox + x1 + 1, this.oy + y1 + 1);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform2f(p.u.u_base, bx, by);
    gl.uniform4f(p.u.u_axis, ux, uy, nx, ny);
    gl.uniform4f(p.u.u_dims, len, halfW, topRatio, topTilt);
    gl.uniform4f(p.u.u_silL, kL1, wL1, kL2, wL2);
    gl.uniform4f(p.u.u_silR, kR1, wR1, kR2, wR2);
    gl.uniform4f(p.u.u_peak, peakShift, peakPeak, groundSink ? 1 : 0, depthDim);
    gl.uniform4f(p.u.u_fx, veinGlow, crushEdge, crushGlow, shatterU);
    gl.uniform4f(p.u.u_clip, this.clip[0], this.clip[1], this.clip[2], this.clip[3]);
    gl.uniform1f(p.u.u_lp, lp);
    gl.uniform1i(p.u.u_seed, seed | 0);
    gl.uniform1i(p.u.u_facetCount, fc);
    gl.uniform4fv(p.u.u_facetsA, gpu.facetsA);
    gl.uniform4fv(p.u.u_facetsB, gpu.facetsB);
    gl.uniform4fv(p.u.u_stone, EARTH_PAL.stoneFlat);
    gl.uniform4fv(p.u.u_energy, EARTH_PAL.energyFlat);
    gl.bindVertexArray(st.quadVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  drawBoulderMass(opts) {
    const {
      cx, cy, rx, ry = rx * 0.88, rot = 0,
      seed = 1, veinGlow = 0, shatterU = 0, depthDim = 1.0, facetCount = 12,
    } = opts;
    if (rx < 4 || ry < 4 || shatterU >= 0.99) return;
    this.flushAll();

    const { gl, gpu, st } = this;
    const c0 = Math.cos(rot), s0 = Math.sin(rot);
    const lwX = -0.66, lwY = -0.62, lwZ = 0.42;
    const lxL = lwX * c0 + lwY * s0;
    const lyL = -lwX * s0 + lwY * c0;

    const r = rng(seed, 91);
    for (let i = 0; i < 7; i++) gpu.cuts7[i] = r.range(0.76, 1.06);

    const fc = Math.min(14, facetCount);
    const cells = getRockFacets(seed + 701, fc);
    for (let i = 0; i < fc; i++) {
      const c = cells[i];
      const nx = c.p * 0.86 + c.tx * 0.65;
      const ny = (c.u * 2 - 1) * 0.82 + c.ty * 0.60;
      const nz = c.tz * 0.72;
      const invM = 1 / Math.hypot(nx, ny, nz);
      const dot = (nx * lxL + ny * lyL + nz * lwZ) * invM;
      const lit = clamp(0.28 + dot * 0.58 + c.toneBias, 0.05, 0.88);
      gpu.facetsA[i * 4 + 0] = c.u;
      gpu.facetsA[i * 4 + 1] = c.p;
      gpu.facetsA[i * 4 + 2] = c.sx;
      gpu.facetsA[i * 4 + 3] = c.sy;
      gpu.facetsB[i * 4 + 0] = lit;
      gpu.facetsB[i * 4 + 1] = c.cellOrder;
      gpu.facetsB[i * 4 + 2] = 0;
      gpu.facetsB[i * 4 + 3] = 0;
    }

    const maxR = Math.max(rx, ry) * 1.24 + 3;
    const x0 = Math.max(this.clip[0], Math.floor(cx - maxR));
    const x1 = Math.min(this.clip[1], Math.ceil(cx + maxR));
    const y0 = Math.max(this.clip[2], Math.floor(cy - maxR));
    const y1 = Math.min(this.clip[3], Math.ceil(cy + maxR));
    if (x0 >= x1 || y0 >= y1) return;

    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const p = gpu.progs.boulder;
    gl.useProgram(p.prog);
    gl.uniform4f(p.u.u_box, this.ox + x0 - 1, this.oy + y0 - 1, this.ox + x1 + 1, this.oy + y1 + 1);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform4f(p.u.u_geom, cx, cy, rx, ry);
    gl.uniform4f(p.u.u_rotFx, c0, s0, veinGlow, shatterU);
    gl.uniform1f(p.u.u_depthDim, depthDim);
    gl.uniform4f(p.u.u_clip, this.clip[0], this.clip[1], this.clip[2], this.clip[3]);
    gl.uniform1i(p.u.u_seed, seed | 0);
    gl.uniform1i(p.u.u_facetCount, fc);
    gl.uniform1fv(p.u.u_cuts, gpu.cuts7);
    gl.uniform4fv(p.u.u_facetsA, gpu.facetsA);
    gl.uniform4fv(p.u.u_facetsB, gpu.facetsB);
    gl.uniform4fv(p.u.u_stone, EARTH_PAL.stoneFlat);
    gl.uniform4fv(p.u.u_energy, EARTH_PAL.energyFlat);
    gl.bindVertexArray(st.quadVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  drawHexStoneShield(cx, cy, rx, ry, phase, breath, sweepPos, sweepSin, seed) {
    this.flushAll();
    const { gl, gpu, st } = this;
    const padX = Math.ceil(rx * 1.18 + 3);
    const padY = Math.ceil(ry * 1.18 + 3);
    const x0 = Math.max(this.clip[0], Math.floor(cx - padX));
    const x1 = Math.min(this.clip[1], Math.ceil(cx + padX));
    const y0 = Math.max(this.clip[2], Math.floor(cy - padY));
    const y1 = Math.min(this.clip[3], Math.ceil(cy + padY));
    if (x0 >= x1 || y0 >= y1) return;

    gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const p = gpu.progs.hexShield;
    gl.useProgram(p.prog);
    gl.uniform4f(p.u.u_box, this.ox + x0 - 1, this.oy + y0 - 1, this.ox + x1 + 1, this.oy + y1 + 1);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform4f(p.u.u_geom, cx, cy, rx, ry);
    gl.uniform4f(p.u.u_fx, phase, breath, sweepPos, sweepSin);
    gl.uniform4f(p.u.u_clip, this.clip[0], this.clip[1], this.clip[2], this.clip[3]);
    gl.uniform1i(p.u.u_seed, seed | 0);
    gl.uniform4fv(p.u.u_stone, EARTH_PAL.stoneFlat);
    gl.uniform4fv(p.u.u_energy, EARTH_PAL.energyFlat);
    gl.uniform3fv(p.u.u_glowAmber, EARTH_PAL.glowAmber);
    gl.bindVertexArray(st.quadVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  drawGeomanticSeal(cx, cy, rx, ry, rot, intensity) {
    if (intensity <= 0.04 || rx < 8) return;
    const { S, E } = EARTH_PAL;
    const colCore = intensity > 0.72 ? E[0] : intensity > 0.38 ? E[1] : E[2];
    const colOuter = intensity > 0.55 ? E[2] : E[3];

    const drawPoly = (sides, sx, sy, aOff, col, withShadow) => {
      for (let i = 0; i < sides; i++) {
        const a0 = (i / sides) * TAU + aOff;
        const a1 = ((i + 1) / sides) * TAU + aOff;
        const x0 = cx + Math.cos(a0) * sx, y0 = cy + Math.sin(a0) * sy;
        const x1 = cx + Math.cos(a1) * sx, y1 = cy + Math.sin(a1) * sy;
        if (!this.inClip(x0, y0) || !this.inClip(x1, y1)) continue;
        if (withShadow) this.addLine(x0, y0 + 1, x1, y1 + 1, S[0], 0.55);
        this.addLine(x0, y0, x1, y1, col, 0.55);
        if (i % 2 === 0 && intensity > 0.30) {
          this.addPx(x0, y0, E[0]);
          this.addGlow(x0, y0, 4.5, E[2], 0.14 * intensity);
        }
      }
    };

    drawPoly(8, rx, ry, rot, colOuter, true);
    drawPoly(4, rx * 0.78, ry * 0.78, rot + Math.PI * 0.25, colCore, false);
    drawPoly(4, rx * 0.78, ry * 0.78, rot, colOuter, false);
    drawPoly(8, rx * 0.42, ry * 0.42, -rot * 0.6, colCore, false);

    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU + rot;
      const x0 = cx + Math.cos(a) * rx * 0.44, y0 = cy + Math.sin(a) * ry * 0.44;
      const x1 = cx + Math.cos(a) * rx * 0.96, y1 = cy + Math.sin(a) * ry * 0.96;
      if (this.inClip(x0, y0) && this.inClip(x1, y1)) {
        this.addLine(x0, y0, x1, y1, i % 2 === 0 ? colCore : colOuter, 0.55);
      }
    }
  }

  drawFaultLines(cracks, t, glow01, rockFade01) {
    if (rockFade01 <= 0.02 && glow01 <= 0.02) return;
    const { S, E } = EARTH_PAL;
    for (const c of cracks) {
      const n = Math.floor(c.pts.length * clamp((t - c.t0) / c.grow, 0, 1));
      for (let i = 1; i < n; i++) {
        const u = i / c.pts.length;
        const [x0, y0] = c.pts[i - 1];
        const [x1, y1] = c.pts[i];
        if (!this.inClip(x0, y0) || !this.inClip(x1, y1)) continue;

        const localGlow = clamp(glow01 * (1.12 - 0.62 * u), 0, 1.15);
        const localVis = clamp(rockFade01 * (1.06 - 0.45 * u), 0, 1);
        if (localVis <= 0.04 && localGlow <= 0.04) continue;

        if (c.wide && u < 0.72 && localVis > 0.16) {
          this.addLine(x0, y0 - 1, x1, y1 - 1, S[0], 0.55);
          this.addLine(x0, y0 + 1, x1, y1 + 1, localVis > 0.45 ? S[4] : S[1], 0.55);
        }
        if (localGlow > 0.14) {
          const col = localGlow > 0.84 ? E[0] : localGlow > 0.48 ? E[1] : E[2];
          this.addLine(x0, y0, x1, y1, col, 0.56);
          const distCenter = Math.hypot(x1, y1 * 2.2);
          if (i % 3 === 0 && distCenter > 14) {
            this.addGlow(x1, y1, 3.6 + 4.0 * localGlow, E[2], 0.08 * localGlow);
          }
        } else if (localVis > 0.10) {
          this.addLine(x0, y0, x1, y1, S[0], 0.55);
        }
      }
    }
    if (glow01 > 0.10) {
      this.addGlow(0, 1, 15 + 13 * clamp(glow01, 0, 1), EARTH_PAL.glowAmber, 0.18 * clamp(glow01, 0, 1));
    }
  }

  drawMineralSpark(x, y, vx, vy, heat, isCross, twinkle = 1) {
    if (heat <= 0.05 || twinkle <= 0.12) return;
    if (!this.inClip(x, y, 2)) return;
    const { E } = EARTH_PAL;
    const inten = clamp(heat * twinkle, 0, 1);

    if (isCross && inten > 0.38) {
      const arm = inten > 0.76 ? 2 : 1;
      this.addPx(x, y, E[0]);
      for (let d = 1; d <= arm; d++) {
        const col = d === 1 ? E[1] : E[2];
        this.addPx(x - d, y, col); this.addPx(x + d, y, col);
        this.addPx(x, y - d, col); this.addPx(x, y + d, col);
      }
      this.addGlow(x, y, 4.4 + arm * 1.4, E[1], 0.24 * inten);
      return;
    }

    const sp = Math.hypot(vx, vy);
    if (sp > 40) {
      const len = clamp(sp * 0.025, 1.2, 5.2);
      this.addLine(x - (vx / sp) * len, y - (vy / sp) * len, x, y, E[2], 0.52);
    }
    this.addPx(x, y, inten > 0.62 ? E[0] : inten > 0.32 ? E[1] : E[2]);
    this.addGlow(x, y, 3.2, E[2], 0.18 * inten);
  }

  drawSeismicFlash(cx, cy, maxR, intensity, seed) {
    if (intensity <= 0.05) return;
    const { E } = EARTH_PAL;
    const clX = (v) => clamp(v, this.clip[0] + 2, this.clip[1] - 2);
    const clY = (v) => clamp(v, this.clip[2] + 2, this.clip[3] - 2);

    const hLen = maxR * 1.38 * intensity;
    const vLen = maxR * 0.96 * intensity;
    this.addLine(clX(cx - hLen), cy, clX(cx + hLen), cy, E[2], 0.65);
    this.addLine(clX(cx - hLen * 0.62), cy, clX(cx + hLen * 0.62), cy, E[0], 0.72);
    this.addLine(cx, clY(cy - vLen), cx, clY(cy + vLen * 0.65), E[1], 0.62);
    this.addLine(cx, clY(cy - vLen * 0.55), cx, clY(cy + vLen * 0.38), E[0], 0.70);

    const rays = 10;
    for (let i = 0; i < rays; i++) {
      const r = rng(seed, i);
      const ang = (i / rays) * TAU + r.range(-0.16, 0.16);
      const len = maxR * r.range(0.35, 0.95) * intensity;
      const x1 = clX(cx + Math.cos(ang) * len);
      const y1 = clY(cy + Math.sin(ang) * len * 0.72);
      this.addLine(cx, cy, lerp(cx, x1, 0.50), lerp(cy, y1, 0.50), E[0], 0.58);
      this.addLine(lerp(cx, x1, 0.45), lerp(cy, y1, 0.45), x1, y1, E[2], 0.52);
    }
    this.addGlow(cx, cy, maxR * 0.62, EARTH_PAL.glowHot, 0.26 * intensity);
    this.addGlow(cx, cy, maxR * 1.08, EARTH_PAL.glowAmber, 0.17 * intensity);
  }
}

// ============================================================================
// Shared Layout Helper (Camera-Pan Locked 1:1 to Battle Stage)
// ============================================================================
function resolveEarthLayout(fx, cam = null) {
  const panX = Math.round(cam?.panX ?? 0);
  const panY = Math.round(cam?.panY ?? 0);
  const rawAnchors = fx?.anchors?.length ? fx.anchors : [{ x: fx?.x ?? 120, y: fx?.y ?? 202, midY: 24, boss: false }];
  let sumX = 0, sumY = 0, sumCY = 0;
  const anchors = rawAnchors.map((a) => {
    const x = a.x - panX;
    const y = a.y - panY;
    const cy = y - (a.midY ?? 24);
    sumX += x; sumY += y; sumCY += cy;
    return { ...a, x, y, cy };
  });
  const n = anchors.length;
  return {
    anchors,
    tx: sumX / n,
    ty: sumY / n,
    tcY: sumCY / n,
    seed: fx?.seed ?? 1,
    fx,
  };
}

// ============================================================================
// 1. GAIA CLEAVE (key: 'gaia-cleave') — 1:1 Pure-GPU Tectonic Plate Crush (2.75s)
// ============================================================================
const GAIA_DUR = 2.75;
const GAIA_HEAVE_T = 0.36;
const GAIA_SLAM_T = 0.92;
const GAIA_END_T = 2.66;
const GAIA_CLIP = [-122, 122, -138, 35];

function getGaiaCleaveLighting(_fx, realT, L) {
  if (realT < 0 || realT >= GAIA_DUR) return null;
  const endFade = 1 - smooth(2.12, GAIA_END_T, realT);
  if (endFade <= 0.01) return null;

  const heaveFlash = Math.exp(-Math.pow((realT - (GAIA_HEAVE_T + 0.04)) / 0.08, 2));
  const slamFlash = Math.exp(-Math.pow((realT - (GAIA_SLAM_T + 0.03)) / 0.11, 2));
  const afterFlash = Math.exp(-Math.pow((realT - 1.18) / 0.09, 2));
  const startIn = smooth(0.0, 0.22, realT);
  const fl = earthPulse(realT, 21 * 41);

  const skyFlash = clamp(heaveFlash * 0.12 + slamFlash * 0.28 + afterFlash * 0.12, 0, 0.28);
  const dimBoost = 0.22 * startIn * endFade;
  const strength = clamp((0.20 + 0.18 * slamFlash + 0.08 * heaveFlash) * startIn * endFade, 0, 0.38);

  return {
    dimBoost,
    mood: {
      tint: [0.64, 0.42, 0.16],
      dimBoost,
      side: 'enemy',
      x: L.tx,
      y: clamp((L.ty - 24) * (214 / 270), 64, 178),
      radius: 175,
      strength,
      skyFlash,
    },
    floorLights: [
      {
        x: L.tx,
        y: L.ty + 2,
        radius: 0.34,
        r: 1.0,
        g: 0.64,
        b: 0.18,
        power: clamp((0.36 + 0.52 * slamFlash + 0.24 * heaveFlash) * startIn * endFade * fl, 0, 0.92),
      },
    ],
    elementLight: {
      x: L.tx,
      y: L.ty - 32,
      radius: 175,
      intensity: clamp((0.55 + 0.65 * slamFlash + 0.30 * heaveFlash) * startIn * endFade, 0, 1.2),
      flash: skyFlash * 1.15,
      flicker: fl,
      rimColor: [255, 216, 128],
      coreColor: [232, 148, 36],
      tintColor: [224, 136, 32],
    },
  };
}

function evalGaiaParams(L, t) {
  const S0 = 21 * 41;
  const endFade = 1 - smooth(2.12, GAIA_END_T, t);
  const pulse = earthPulse(t, S0);
  const chargeU = seg(t, 0.0, GAIA_HEAVE_T);
  const heaveFlash = Math.exp(-Math.pow((t - (GAIA_HEAVE_T + 0.04)) / 0.08, 2));
  const slamFlash = Math.exp(-Math.pow((t - (GAIA_SLAM_T + 0.03)) / 0.11, 2));
  const riseU = ease.outBack(seg(t, GAIA_HEAVE_T, GAIA_HEAVE_T + 0.24), 0.22);
  const driveU = t < GAIA_SLAM_T ? ease.inCubic(seg(t, GAIA_HEAVE_T + 0.14, GAIA_SLAM_T)) : 1.0;
  const impactRattle = t >= GAIA_SLAM_T && t < GAIA_SLAM_T + 0.16
    ? Math.sin((t - GAIA_SLAM_T) * 140) * 2.2 * (1 - seg(t, GAIA_SLAM_T, GAIA_SLAM_T + 0.16))
    : 0;
  const shatterU = ease.inQuad(seg(t, GAIA_SLAM_T + 0.08, GAIA_SLAM_T + 0.38));
  const recoil = shatterU * 14;
  const veinGlow = clamp(
    heaveFlash * 0.55 +
    0.24 * smooth(GAIA_HEAVE_T + 0.12, 0.72, t) +
    ease.inQuad(seg(t, 0.62, GAIA_SLAM_T)) * 0.62 +
    slamFlash * 0.75,
    0, 1.05,
  );
  const crushGlow = clamp(
    ease.inQuad(seg(t, 0.72, GAIA_SLAM_T)) * 0.55 + slamFlash * 1.10,
    0, 1.15,
  );
  return {
    S0, endFade, pulse, chargeU, heaveFlash, slamFlash,
    riseU, driveU, impactRattle, shatterU, recoil, veinGlow, crushGlow,
  };
}

function renderGaiaCleaveBack(ctx, L, t) {
  const g = evalGaiaParams(L, t);
  if (g.endFade <= 0.01) return;

  const b = new EarthBatch(ctx.st, ctx.passes, L.tx, L.ty, GAIA_CLIP);

  // 1. Subtle Warm Atmospheric Dust Glow & Floor Bounce
  if (t >= 0.04) {
    const spreadU = ease.outCubic(seg(t, 0.08, 1.35));
    const hazeK =
      smooth(0.04, 0.26, t) *
      (0.045 + 0.08 * g.heaveFlash + 0.12 * g.slamFlash + 0.045 * (1 - smooth(1.30, 2.40, t))) *
      g.pulse * g.endFade;
    b.drawDust(0, 2, lerp(30, 108, spreadU), lerp(10, 26, spreadU), 0, t, g.S0 + 11, hazeK, 1);
  }

  // 2. Ancient Octagonal Earth-Rune Seal + Splitting Tectonic Fault Fissures
  if (t < 1.75) {
    const sealGrow = ease.outCubic(seg(t, 0.0, 0.30));
    const sealFade = smooth(0.0, 0.10, t) * (1 - smooth(GAIA_SLAM_T + 0.08, 1.65, t));
    const sealInt = clamp((0.68 + 0.35 * g.slamFlash) * sealFade, 0, 1);
    const rx = lerp(24, 72, sealGrow) + g.slamFlash * 10;
    b.drawGeomanticSeal(0, 3, rx, rx * 0.33, t * 0.35 + (t >= GAIA_SLAM_T ? 0.18 : 0), sealInt);
  }

  const faults = getFaultLines(g.S0 + 17, 10, 32, 92);
  const faultRockFade = smooth(0.06, 0.24, t) * (1 - smooth(1.85, 2.50, t));
  const faultGlow = clamp(
    smooth(0.06, GAIA_HEAVE_T, t) * 0.56 +
    g.heaveFlash * 0.32 +
    smooth(0.68, GAIA_SLAM_T, t) * 0.42 * (1 - smooth(GAIA_SLAM_T + 0.14, 1.78, t)) +
    g.slamFlash * 0.54,
    0, 0.96,
  ) * (1 - smooth(1.48, 2.20, t));
  b.drawFaultLines(faults, t, faultGlow, faultRockFade);
  b.flushAll();

  // 3. Back Ground-Hug Rolling Dust Surge (behind slabs during upheaval & collision)
  if (t >= GAIA_HEAVE_T - 0.02 && t < 2.20) {
    const waves = [
      { born: GAIA_HEAVE_T + 0.02, life: 0.68, x0: -52, x1: -88, y0: 4, y1: -8, rx0: 14, rx1: 30, ry0: 9, ry1: 18, dir: -1, s: 1 },
      { born: GAIA_HEAVE_T + 0.02, life: 0.68, x0:  52, x1:  88, y0: 4, y1: -8, rx0: 14, rx1: 30, ry0: 9, ry1: 18, dir:  1, s: 2 },
      { born: GAIA_SLAM_T - 0.01, life: 0.92, x0: -14, x1: -92, y0: 6, y1: -4, rx0: 18, rx1: 42, ry0: 12, ry1: 22, dir: -1, s: 3 },
      { born: GAIA_SLAM_T - 0.01, life: 0.92, x0:  14, x1:  92, y0: 6, y1: -4, rx0: 18, rx1: 42, ry0: 12, ry1: 22, dir:  1, s: 4 },
      { born: GAIA_SLAM_T + 0.04, life: 0.86, x0: -18, x1: -56, y0: -14, y1: -42, rx0: 14, rx1: 32, ry0: 12, ry1: 24, dir: -1, s: 5 },
      { born: GAIA_SLAM_T + 0.04, life: 0.86, x0:  18, x1:  56, y0: -14, y1: -42, rx0: 14, rx1: 32, ry0: 12, ry1: 24, dir:  1, s: 6 },
    ];
    for (const w of waves) {
      const age = t - w.born;
      if (age < 0 || age > w.life) continue;
      const u = age / w.life;
      const k = smooth(0, 0.10, u) * (1 - smooth(0.32, 1.0, u)) * g.endFade;
      b.drawDust(
        lerp(w.x0, w.x1, ease.outCubic(u)),
        lerp(w.y0, w.y1, ease.outQuad(u)),
        lerp(w.rx0, w.rx1, ease.outQuad(u)),
        lerp(w.ry0, w.ry1, ease.outQuad(u)),
        w.dir, t, g.S0 + 307 + w.s * 31, k, 0,
      );
    }
  }

  // 4. Back Jagged Bedrock Buttress Slabs (layered behind the enemy target!)
  if (t >= GAIA_HEAVE_T - 0.02 && t < GAIA_SLAM_T + 0.42) {
    const backRise = ease.outCubic(seg(t, GAIA_HEAVE_T + 0.05, GAIA_HEAVE_T + 0.26));
    if (backRise > 0.02) {
      b.drawTectonicSlab({
        bx: lerp(-72, -56, g.driveU) - g.recoil * 0.6,
        by: 5,
        ang: lerp(-Math.PI * 0.62, -Math.PI * 0.56, g.driveU),
        len: 56 * backRise,
        halfW: 21,
        topRatio: 0.74,
        topTilt: 0.22,
        seed: g.S0 + 401,
        veinGlow: g.veinGlow * 0.58,
        shatterU: clamp(g.shatterU * 1.15, 0, 1),
        depthDim: 0.74,
        groundSink: true,
        facetCount: 10,
      });
      b.drawTectonicSlab({
        bx: lerp(72, 58, g.driveU) + g.recoil * 0.6,
        by: 4,
        ang: lerp(-Math.PI * 0.38, -Math.PI * 0.44, g.driveU),
        len: 64 * backRise,
        halfW: 20,
        topRatio: 0.68,
        topTilt: -0.24,
        seed: g.S0 + 433,
        veinGlow: g.veinGlow * 0.58,
        shatterU: clamp(g.shatterU * 1.15, 0, 1),
        depthDim: 0.74,
        groundSink: true,
        facetCount: 10,
      });
    }
  }
  b.flushAll();
}

function renderGaiaCleaveFront(ctx, L, t) {
  const g = evalGaiaParams(L, t);
  if (g.endFade <= 0.01) return;

  const b = new EarthBatch(ctx.st, ctx.passes, L.tx, L.ty, GAIA_CLIP);

  // 1. Charge Beat: Tremor Pebbles & Upward Geomantic Draft (0.02 .. 0.48s)
  if (t < GAIA_HEAVE_T + 0.14) {
    const chFade = smooth(0.02, 0.12, t) * (1 - smooth(GAIA_HEAVE_T, GAIA_HEAVE_T + 0.14, t));
    for (let i = 0; i < 14; i++) {
      const r = rng(g.S0 + 131, i);
      const side = i % 2 === 0 ? -1 : 1;
      const px = side * r.range(24, 86);
      const hover = ease.outQuad(g.chargeU) * r.range(8, 28) + Math.sin(t * 52 + i * 2.3) * 1.5;
      const py = r.range(-6, 12) - hover;
      b.addChunk(px, py, r.range(2.4, 5.2), r.range(0, TAU) + t * r.range(4, 9), g.S0 + i * 23, chFade, g.chargeU * 0.4);
    }
    for (let i = 0; i < 16; i++) {
      const r = rng(g.S0 + 193, i);
      const px = r.range(-74, 74);
      const py = lerp(12, -38, ease.outQuad(g.chargeU)) + r.range(-8, 8);
      b.drawMineralSpark(px, py, r.range(-12, 12), -r.range(60, 120), chFade, i % 3 === 0, 1);
    }
    b.flushAll();
  }

  // 2. HERO: Twin Colossal 3D-Beveled Fractured Bedrock Cliff-Plates + Interlocking Shoulder Ledges
  if (t >= GAIA_HEAVE_T - 0.02 && t < GAIA_SLAM_T + 0.42) {
    const leftX = lerp(-56, -22, g.driveU) - g.recoil + g.impactRattle;
    const leftAng = lerp(-Math.PI * 0.59, -Math.PI * 0.485, g.driveU);
    b.drawTectonicSlab({
      bx: leftX, by: 5, ang: leftAng,
      len: 102 * g.riseU, halfW: 29,
      topRatio: 0.76, topTilt: 0.20,
      seed: g.S0 + 503, veinGlow: g.veinGlow,
      crushEdge: -1, crushGlow: g.crushGlow,
      shatterU: g.shatterU, depthDim: 1.03, groundSink: true, facetCount: 14,
    });

    const rightX = lerp(58, 22, g.driveU) + g.recoil - g.impactRattle;
    const rightAng = lerp(-Math.PI * 0.41, -Math.PI * 0.515, g.driveU);
    b.drawTectonicSlab({
      bx: rightX, by: 6, ang: rightAng,
      len: 95 * g.riseU, halfW: 28,
      topRatio: 0.72, topTilt: -0.22,
      seed: g.S0 + 547, veinGlow: g.veinGlow,
      crushEdge: 1, crushGlow: g.crushGlow,
      shatterU: g.shatterU, depthDim: 1.00, groundSink: true, facetCount: 14,
    });

    const ledgeRise = ease.outBack(seg(t, GAIA_HEAVE_T + 0.08, GAIA_HEAVE_T + 0.28), 0.2);
    if (ledgeRise > 0.04) {
      b.drawTectonicSlab({
        bx: leftX - 18, by: 11, ang: leftAng - 0.14,
        len: 44 * ledgeRise, halfW: 16,
        topRatio: 0.68, topTilt: 0.18,
        seed: g.S0 + 571, veinGlow: g.veinGlow * 0.5,
        shatterU: clamp(g.shatterU * 1.18, 0, 1), depthDim: 0.94, groundSink: true, facetCount: 8,
      });
      b.drawTectonicSlab({
        bx: rightX + 18, by: 11, ang: rightAng + 0.14,
        len: 40 * ledgeRise, halfW: 15,
        topRatio: 0.66, topTilt: -0.18,
        seed: g.S0 + 587, veinGlow: g.veinGlow * 0.5,
        shatterU: clamp(g.shatterU * 1.18, 0, 1), depthDim: 0.92, groundSink: true, facetCount: 8,
      });
    }

    // Floor-crust collar wedges torn up at the base of each moving plate
    const collarFade = smooth(GAIA_HEAVE_T, GAIA_HEAVE_T + 0.14, t) * (1 - g.shatterU);
    if (collarFade > 0.05) {
      for (let i = 0; i < 8; i++) {
        const r = rng(g.S0 + 601, i);
        const side = i < 4 ? -1 : 1;
        const baseX = (side < 0 ? leftX : rightX) + side * r.range(6, 26);
        const cy = r.range(4, 14);
        b.addChunk(baseX, cy, r.range(3.6, 6.4), r.range(-0.6, 0.6), g.S0 + 613 + i * 17, collarFade, 0);
      }
      b.flushChunks();
    }
  }

  // 3. High-Speed Horizontal Ground-Shearing Shockwave Streaks on Collision
  if (t >= GAIA_SLAM_T - 0.01 && t < GAIA_SLAM_T + 0.46) {
    for (let i = 0; i < 22; i++) {
      const r = rng(g.S0 + 733, i);
      const born = GAIA_SLAM_T + r.range(0.0, 0.08);
      const life = r.range(0.20, 0.36);
      const age = t - born;
      if (age < 0 || age > life) continue;
      const u = age / life;
      const side = i % 2 === 0 ? -1 : 1;
      const isGroundShear = i < 12;
      const ang = isGroundShear
        ? (side < 0 ? Math.PI : 0) + r.range(-0.22, 0.12) * side
        : r.range(-Math.PI * 0.92, -Math.PI * 0.08);
      const dist = lerp(8, r.range(72, 118), ease.outCubic(u));
      const len = lerp(r.range(18, 34), 6, u);
      const oy = isGroundShear ? r.range(-12, 10) : -38;
      const x0 = Math.cos(ang) * Math.max(0, dist - len);
      const y0 = oy + Math.sin(ang) * Math.max(0, dist - len) * (isGroundShear ? 0.38 : 0.80);
      const x1 = Math.cos(ang) * dist;
      const y1 = oy + Math.sin(ang) * dist * (isGroundShear ? 0.38 : 0.80);
      if (Math.abs(x1) > 120 || y1 < -134 || y1 > 33) continue;
      b.addLine(x0, y0, x1, y1, u < 0.45 ? EARTH_PAL.E[1] : EARTH_PAL.S[5], 0.56);
    }
    b.flushLines();
  }

  // 4. Heavy Ballistic Avalanche of 38 Faceted Slate & Sandstone Boulders (1 GPU Instanced Draw!)
  if (t >= GAIA_HEAVE_T + 0.02) {
    for (let i = 0; i < 38; i++) {
      const r = rng(g.S0 + 827, i);
      const isSlam = i >= 10;
      const born = isSlam ? GAIA_SLAM_T + r.range(0.0, 0.14) : GAIA_HEAVE_T + r.range(0.02, 0.18);
      const life = r.range(0.76, 1.44);
      const age = t - born;
      if (age < 0 || age > life) continue;
      const u = age / life;
      const k = 1 - smooth(0.66, 1.0, u);
      if (k <= 0.03) continue;

      const sx = isSlam ? r.range(-28, 28) : (i % 2 === 0 ? -1 : 1) * r.range(26, 62);
      const sy = isSlam ? r.range(-86, -10) : r.range(-14, 6);
      const ang = r.range(-Math.PI * 0.94, -Math.PI * 0.06);
      const vx0 = Math.cos(ang) * r.range(42, 148) + Math.sign(sx || r.sign()) * r.range(14, 38);
      const vy0 = Math.sin(ang) * r.range(74, 178) - (isSlam ? 34 : 40);
      const floorY = 4 + r.range(0, 22);
      let px = sx + vx0 * age * (1 - 0.16 * u);
      let py = sy + vy0 * age + 0.5 * 335 * age * age;
      let rot = r.range(0, TAU) + age * r.sign() * r.range(5, 13);

      if (py > floorY) {
        const over = py - floorY;
        const bounce = Math.abs(Math.sin(over * 0.072)) * Math.exp(-over * 0.020) * 16;
        py = floorY - bounce;
        px = sx + vx0 * age * 0.72;
        rot = r.range(0, TAU) + age * r.sign() * 2.2;
      }
      if (px < GAIA_CLIP[0] + 5 || px > GAIA_CLIP[1] - 5 || py < GAIA_CLIP[2] + 5 || py > GAIA_CLIP[3] - 4) continue;

      const isHeavy = isSlam && i % 4 === 0;
      const rad = isHeavy ? r.range(5.8, 9.2) : isSlam ? r.range(2.6, 5.6) : r.range(2.2, 4.8);
      const hotRim = isSlam ? clamp(1 - age * 2.8, 0, 0.95) : 0;
      b.addChunk(px, py, rad, rot, g.S0 + 911 + i * 29, k * g.endFade, hotRim);
    }
    b.flushChunks();
  }

  // 5. Foreground Swept Ground-Dust Plume
  if (t >= GAIA_SLAM_T + 0.02 && t < GAIA_SLAM_T + 0.88) {
    const age = t - (GAIA_SLAM_T + 0.02);
    const u = age / 0.86;
    const k = smooth(0, 0.12, u) * (1 - smooth(0.30, 1.0, u)) * g.endFade;
    b.drawDust(lerp(-12, -62, ease.outCubic(u)), lerp(12, 4, u), lerp(16, 36, ease.outQuad(u)), lerp(8, 15, u), -1, t, g.S0 + 1013, k, 0);
    b.drawDust(lerp(12, 62, ease.outCubic(u)), lerp(12, 4, u), lerp(16, 36, ease.outQuad(u)), lerp(8, 15, u), 1, t, g.S0 + 1039, k, 0);
  }

  // 6. 48 Golden Mineral Sparks
  if (t >= GAIA_HEAVE_T) {
    for (let i = 0; i < 48; i++) {
      const r = rng(g.S0 + 1117, i);
      const isCrush = i >= 16;
      const born = isCrush ? GAIA_SLAM_T + r.range(-0.02, 0.18) : GAIA_HEAVE_T + r.range(0.06, 0.48);
      const life = r.range(0.45, 1.15);
      const age = t - born;
      if (age < 0 || age > life) continue;
      const u = age / life;
      const env = smooth(0, 0.08, u) * (1 - smooth(0.50, 1.0, u)) * g.endFade;
      if (env <= 0.04) continue;

      const ang = isCrush ? r.range(-Math.PI * 0.96, -Math.PI * 0.04) : r.range(-Math.PI * 0.72, -Math.PI * 0.28);
      const spd = isCrush ? r.range(52, 165) : r.range(28, 86);
      const drag = 2.4;
      const travel = spd * (1 - Math.exp(-age * drag)) / drag;
      const px = (isCrush ? r.range(-12, 12) : r.range(-36, 36)) + Math.cos(ang) * travel;
      const py = (isCrush ? r.range(-56, -8) : r.range(-26, 4)) + Math.sin(ang) * travel + 24 * age * age;
      if (px < GAIA_CLIP[0] + 3 || px > GAIA_CLIP[1] - 3 || py < GAIA_CLIP[2] + 3 || py > GAIA_CLIP[3] - 3) continue;

      const vx = Math.cos(ang) * spd * Math.exp(-age * drag);
      const vy = Math.sin(ang) * spd * Math.exp(-age * drag);
      const tw = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(t * 22 + i * 3.1), 1.5);
      b.drawMineralSpark(px, py, vx, vy, env, r.chance(0.30), tw);
    }
  }

  // 7. Anisotropic Golden-Amber Seismic Collision Impact Flash (at SLAM_T!)
  if (g.slamFlash > 0.06) {
    b.drawSeismicFlash(0, -40, 58 * g.slamFlash + 14, g.slamFlash, g.S0 + 1301);
  }

  b.flushAll();
}

// ============================================================================
// 2. METEOR CRAG (key: 'meteor-crag') — 1:1 Pure-GPU Overhead Boulder Drop (2.65s)
// ============================================================================
const METEOR_DUR = 2.65;
const METEOR_DROP_START = 0.14;
const METEOR_IMPACT_T = 0.58;
const METEOR_END_T = 2.56;
const METEOR_CLIP = [-122, 122, -144, 36];

function getMeteorCragLighting(_fx, realT, L) {
  if (realT < 0 || realT >= METEOR_DUR) return null;
  const endFade = 1 - smooth(2.05, METEOR_END_T, realT);
  if (endFade <= 0.01) return null;

  const impactFlash = Math.exp(-Math.pow((realT - (METEOR_IMPACT_T + 0.02)) / 0.11, 2));
  const afterFlash = Math.exp(-Math.pow((realT - 0.94) / 0.10, 2));
  const startIn = smooth(0.0, 0.20, realT);
  const fl = earthPulse(realT, 31 * 43);

  const skyFlash = clamp(impactFlash * 0.28 + afterFlash * 0.12, 0, 0.28);
  const dimBoost = 0.20 * startIn * endFade;
  const strength = clamp((0.18 + 0.22 * impactFlash + 0.08 * afterFlash) * startIn * endFade, 0, 0.40);

  return {
    dimBoost,
    mood: {
      tint: [0.64, 0.42, 0.16],
      dimBoost,
      side: 'enemy',
      x: L.tx,
      y: clamp((L.ty - 24) * (214 / 270), 64, 178),
      radius: 175,
      strength,
      skyFlash,
    },
    floorLights: [
      {
        x: L.tx,
        y: L.ty + 2,
        radius: 0.34,
        r: 1.0,
        g: 0.64,
        b: 0.18,
        power: clamp((0.32 + 0.56 * impactFlash + 0.22 * afterFlash) * startIn * endFade * fl, 0, 0.92),
      },
    ],
    elementLight: {
      x: L.tx,
      y: L.ty - 28,
      radius: 175,
      intensity: clamp((0.48 + 0.70 * impactFlash + 0.28 * afterFlash) * startIn * endFade, 0, 1.2),
      flash: skyFlash * 1.15,
      flicker: fl,
      rimColor: [255, 216, 128],
      coreColor: [232, 148, 36],
      tintColor: [224, 136, 32],
    },
  };
}

function renderMeteorCragBack(ctx, L, t) {
  const endFade = 1 - smooth(2.05, METEOR_END_T, t);
  if (endFade <= 0.01) return;

  const S0 = 31 * 43;
  const pulse = earthPulse(t, S0);
  const dropU = seg(t, METEOR_DROP_START, METEOR_IMPACT_T);
  const impactFlash = Math.exp(-Math.pow((t - (METEOR_IMPACT_T + 0.02)) / 0.11, 2));
  const b = new EarthBatch(ctx.st, ctx.passes, L.tx, L.ty, METEOR_CLIP);

  // 1. Soft Warm Atmospheric Impact Glow
  if (t >= 0.06) {
    const spreadU = ease.outCubic(seg(t, METEOR_IMPACT_T - 0.04, 1.35));
    const hazeK =
      smooth(0.06, 0.30, t) *
      (0.035 + 0.13 * impactFlash + 0.045 * (1 - smooth(1.15, 2.30, t))) *
      pulse * endFade;
    b.drawDust(0, 2, lerp(24, 108, spreadU), lerp(9, 25, spreadU), 0, t, S0 + 13, hazeK, 1);
  }

  // 2. Ground Target Rune & Radial Crater Fault Fissures
  if (t < 1.25) {
    const lockU = ease.outCubic(seg(t, 0.0, 0.28));
    const lockFade = smooth(0.0, 0.08, t) * (1 - smooth(METEOR_IMPACT_T + 0.12, 1.18, t));
    const rx = lerp(46, 26, ease.inQuad(dropU)) + impactFlash * 32;
    b.drawGeomanticSeal(0, 3, rx * lockU, rx * lockU * 0.32, -t * 0.9, clamp((0.55 + 0.45 * impactFlash) * lockFade, 0, 1));
  }

  if (t >= METEOR_IMPACT_T - 0.03) {
    const faults = getFaultLines(S0 + 29, 10, 34, 96);
    const ft = t - (METEOR_IMPACT_T - 0.03);
    const rockFade = smooth(0.0, 0.10, ft) * (1 - smooth(1.25, 1.92, ft));
    const glow = clamp(0.88 * Math.exp(-ft * 1.45) + impactFlash * 0.45, 0, 1.0) * (1 - smooth(0.95, 1.65, ft));
    b.drawFaultLines(faults, ft, glow, rockFade);
  }
  b.flushAll();

  // 3. Back Crater Rim Upturned Bedrock Slabs
  if (t >= METEOR_IMPACT_T - 0.01 && t < 1.95) {
    const crU = seg(t, METEOR_IMPACT_T, METEOR_IMPACT_T + 0.16);
    const rise = ease.outBack(crU, 0.25);
    const shat = ease.inQuad(seg(t, 1.12, 1.88));
    const heaveOut = ease.outCubic(seg(t, METEOR_IMPACT_T, 1.15)) * 12;
    const vGlow = clamp(impactFlash * 0.95 + 0.22 * (1 - smooth(0.75, 1.45, t)), 0, 1.0);

    const rimSpecs = [
      { bx: -38 - heaveOut, by: 2, ang: -Math.PI * 0.68, len: 50, hw: 17, tilt: 0.24, s: 101, d: 0.80 },
      { bx:  40 + heaveOut, by: 2, ang: -Math.PI * 0.32, len: 54, hw: 18, tilt: -0.22, s: 137, d: 0.80 },
      { bx: -18 - heaveOut * 0.6, by: -4, ang: -Math.PI * 0.58, len: 42, hw: 16, tilt: 0.18, s: 173, d: 0.74 },
      { bx:  20 + heaveOut * 0.6, by: -3, ang: -Math.PI * 0.42, len: 44, hw: 16, tilt: -0.18, s: 211, d: 0.74 },
    ];
    for (const sp of rimSpecs) {
      b.drawTectonicSlab({
        bx: sp.bx, by: sp.by, ang: sp.ang,
        len: sp.len * rise,
        halfW: sp.hw,
        topRatio: 0.72,
        topTilt: sp.tilt,
        seed: S0 + sp.s,
        veinGlow: vGlow,
        shatterU: shat,
        depthDim: sp.d,
        groundSink: true,
        facetCount: 9,
      });
    }
  }

  // 4. Sweeping Horizontal Crater Shock-Dust Waves
  if (t >= METEOR_IMPACT_T - 0.02 && t < 2.25) {
    const waves = [
      { born: METEOR_IMPACT_T, life: 0.96, x0: -14, x1: -96, y0: 6, y1: -5, rx0: 18, rx1: 44, ry0: 11, ry1: 22, dir: -1, s: 1 },
      { born: METEOR_IMPACT_T, life: 0.96, x0:  14, x1:  96, y0: 6, y1: -5, rx0: 18, rx1: 44, ry0: 11, ry1: 22, dir:  1, s: 2 },
      { born: METEOR_IMPACT_T + 0.05, life: 0.88, x0: -20, x1: -62, y0: -10, y1: -36, rx0: 14, rx1: 30, ry0: 11, ry1: 22, dir: -1, s: 3 },
      { born: METEOR_IMPACT_T + 0.05, life: 0.88, x0:  20, x1:  62, y0: -10, y1: -36, rx0: 14, rx1: 30, ry0: 11, ry1: 22, dir:  1, s: 4 },
    ];
    for (const w of waves) {
      const age = t - w.born;
      if (age < 0 || age > w.life) continue;
      const u = age / w.life;
      const k = smooth(0, 0.08, u) * (1 - smooth(0.28, 1.0, u)) * endFade;
      b.drawDust(
        lerp(w.x0, w.x1, ease.outCubic(u)),
        lerp(w.y0, w.y1, ease.outQuad(u)),
        lerp(w.rx0, w.rx1, ease.outQuad(u)),
        lerp(w.ry0, w.ry1, ease.outQuad(u)),
        w.dir, t, S0 + 313 + w.s * 29, k, 0,
      );
    }
  }
  b.flushAll();
}

function renderMeteorCragFront(ctx, L, t) {
  const endFade = 1 - smooth(2.05, METEOR_END_T, t);
  if (endFade <= 0.01) return;

  const S0 = 31 * 43;
  const dropU = seg(t, METEOR_DROP_START, METEOR_IMPACT_T);
  const impactFlash = Math.exp(-Math.pow((t - (METEOR_IMPACT_T + 0.02)) / 0.11, 2));
  const b = new EarthBatch(ctx.st, ctx.passes, L.tx, L.ty, METEOR_CLIP);

  // 5. HERO: Colossal Sculpted 3D Meteor Crag Plummeting & Embedded Shatter
  if (t >= METEOR_DROP_START && t < 1.24) {
    const accel = ease.inQuad(dropU);
    const fallX = lerp(74, 0, accel);
    const fallY = lerp(-112, -14, accel);
    const entryFade = smooth(METEOR_DROP_START, METEOR_DROP_START + 0.08, t);
    const scaleR = lerp(0.55, 1.0, entryFade);
    const rattle = t >= METEOR_IMPACT_T && t < METEOR_IMPACT_T + 0.16
      ? Math.sin((t - METEOR_IMPACT_T) * 145) * 2.4 * (1 - seg(t, METEOR_IMPACT_T, METEOR_IMPACT_T + 0.16))
      : 0;
    const cragShatter = ease.inQuad(seg(t, METEOR_IMPACT_T + 0.14, 1.22));
    const cx = (t < METEOR_IMPACT_T ? fallX : 0) + rattle;
    const cy = (t < METEOR_IMPACT_T ? fallY : -12 + ease.outQuad(seg(t, METEOR_IMPACT_T, METEOR_IMPACT_T + 0.12)) * 4);
    const rot = (t < METEOR_IMPACT_T ? -0.6 + dropU * 1.45 : 0.85);
    const vGlow = clamp(0.35 + dropU * 0.55 + impactFlash * 0.70, 0, 1.15);

    if (t < METEOR_IMPACT_T + 0.06) {
      const trFade = entryFade * (1 - smooth(METEOR_IMPACT_T, METEOR_IMPACT_T + 0.06, t));
      for (let i = 0; i < 10; i++) {
        const r = rng(S0 + 409, i);
        const offP = r.range(-24, 24);
        const tailLen = r.range(22, 48) * (0.4 + 0.6 * dropU);
        const sx = cx + offP * 0.82;
        const sy = cy + offP * 0.55;
        const ex = clamp(sx + tailLen * 0.56, METEOR_CLIP[0] + 2, METEOR_CLIP[1] - 2);
        const ey = clamp(sy - tailLen * 0.83, METEOR_CLIP[2] + 2, METEOR_CLIP[3] - 2);
        b.addLine(clamp(sx, METEOR_CLIP[0] + 2, METEOR_CLIP[1] - 2), clamp(sy, METEOR_CLIP[2] + 2, METEOR_CLIP[3] - 2), ex, ey, i % 3 === 0 ? EARTH_PAL.E[1] : EARTH_PAL.S[5], 0.56);
      }
      for (let i = 0; i < 8; i++) {
        const r = rng(S0 + 461, i);
        const lag = r.range(16, 52) * dropU;
        const px = cx + lag * 0.56 + r.range(-14, 14);
        const py = cy - lag * 0.83 + r.range(-12, 12);
        if (px > METEOR_CLIP[0] + 4 && px < METEOR_CLIP[1] - 4 && py > METEOR_CLIP[2] + 4 && py < METEOR_CLIP[3] - 4) {
          b.addChunk(px, py, r.range(2.2, 4.6), t * 10 + i, S0 + 479 + i * 11, trFade, 0.55);
        }
      }
      b.flushAll();
    }

    b.drawBoulderMass({
      cx, cy,
      rx: 33 * scaleR,
      ry: 28 * scaleR,
      rot,
      seed: S0 + 521,
      veinGlow: vGlow,
      shatterU: cragShatter,
      depthDim: 1.03,
      facetCount: 14,
    });
  }

  // 6. High-Speed Radial & Horizontal Shock Streaks on Impact
  if (t >= METEOR_IMPACT_T - 0.01 && t < METEOR_IMPACT_T + 0.40) {
    for (let i = 0; i < 20; i++) {
      const r = rng(S0 + 613, i);
      const born = METEOR_IMPACT_T + r.range(0, 0.07);
      const life = r.range(0.18, 0.34);
      const age = t - born;
      if (age < 0 || age > life) continue;
      const u = age / life;
      const side = i % 2 === 0 ? -1 : 1;
      const isGround = i < 10;
      const ang = isGround
        ? (side < 0 ? Math.PI : 0) + r.range(-0.24, 0.10) * side
        : r.range(-Math.PI * 0.94, -Math.PI * 0.06);
      const dist = lerp(10, r.range(68, 118), ease.outCubic(u));
      const len = lerp(r.range(18, 34), 5, u);
      const oy = isGround ? r.range(-8, 10) : -14;
      const x0 = Math.cos(ang) * Math.max(0, dist - len);
      const y0 = oy + Math.sin(ang) * Math.max(0, dist - len) * (isGround ? 0.36 : 0.78);
      const x1 = Math.cos(ang) * dist;
      const y1 = oy + Math.sin(ang) * dist * (isGround ? 0.36 : 0.78);
      if (Math.abs(x1) > 120 || y1 < -140 || y1 > 34) continue;
      b.addLine(x0, y0, x1, y1, u < 0.45 ? EARTH_PAL.E[1] : EARTH_PAL.S[5], 0.56);
    }
    b.flushLines();
  }

  // 7. Ballistic Avalanche of 34 Outline-Free Faceted Boulders
  if (t >= METEOR_IMPACT_T) {
    for (let i = 0; i < 34; i++) {
      const r = rng(S0 + 739, i);
      const isSecond = i >= 18;
      const born = isSecond ? METEOR_IMPACT_T + 0.14 + r.range(0, 0.18) : METEOR_IMPACT_T + r.range(0, 0.08);
      const life = r.range(0.75, 1.48);
      const age = t - born;
      if (age < 0 || age > life) continue;
      const u = age / life;
      const k = 1 - smooth(0.65, 1.0, u);
      if (k <= 0.03) continue;

      const sx = r.range(-24, 24);
      const sy = r.range(-28, 2);
      const ang = r.range(-Math.PI * 0.94, -Math.PI * 0.06);
      const vx0 = Math.cos(ang) * r.range(48, 156);
      const vy0 = Math.sin(ang) * r.range(84, 195) - 24;
      const floorY = 4 + r.range(0, 22);
      let px = sx + vx0 * age * (1 - 0.16 * u);
      let py = sy + vy0 * age + 0.5 * 355 * age * age;
      let rot = r.range(0, TAU) + age * r.sign() * r.range(5, 13);

      if (py > floorY) {
        const over = py - floorY;
        py = floorY - Math.abs(Math.sin(over * 0.072)) * Math.exp(-over * 0.022) * 16;
        px = sx + vx0 * age * 0.74;
        rot = r.range(0, TAU) + age * r.sign() * 2.2;
      }
      if (px < METEOR_CLIP[0] + 5 || px > METEOR_CLIP[1] - 5 || py < METEOR_CLIP[2] + 5 || py > METEOR_CLIP[3] - 4) continue;

      const rad = i % 4 === 0 ? r.range(5.6, 8.8) : r.range(2.4, 5.4);
      const hotRim = clamp(1 - age * 2.8, 0, 0.95);
      b.addChunk(px, py, rad, rot, S0 + 821 + i * 23, k * endFade, hotRim);
    }
    b.flushChunks();
  }

  // 8. Golden Mineral Friction & Impact Sparks
  if (t >= METEOR_DROP_START + 0.04) {
    for (let i = 0; i < 42; i++) {
      const r = rng(S0 + 977, i);
      const isImpact = i >= 12;
      const born = isImpact ? METEOR_IMPACT_T + r.range(0, 0.20) : METEOR_DROP_START + r.range(0.04, 0.36);
      const life = r.range(0.42, 1.05);
      const age = t - born;
      if (age < 0 || age > life) continue;
      const u = age / life;
      const env = smooth(0, 0.08, u) * (1 - smooth(0.50, 1.0, u)) * endFade;
      if (env <= 0.04) continue;

      const ang = isImpact ? r.range(-Math.PI * 0.96, -Math.PI * 0.04) : r.range(-Math.PI * 0.35, 0.15);
      const spd = isImpact ? r.range(52, 168) : r.range(32, 84);
      const drag = 2.5;
      const travel = spd * (1 - Math.exp(-age * drag)) / drag;
      const sx = isImpact ? r.range(-18, 18) : lerp(64, 10, seg(born, METEOR_DROP_START, METEOR_IMPACT_T)) + r.range(-10, 10);
      const sy = isImpact ? r.range(-22, 4) : lerp(-102, -20, seg(born, METEOR_DROP_START, METEOR_IMPACT_T)) + r.range(-10, 10);
      const px = sx + Math.cos(ang) * travel;
      const py = sy + Math.sin(ang) * travel + 22 * age * age;
      if (px < METEOR_CLIP[0] + 3 || px > METEOR_CLIP[1] - 3 || py < METEOR_CLIP[2] + 3 || py > METEOR_CLIP[3] - 3) continue;

      const vx = Math.cos(ang) * spd * Math.exp(-age * drag);
      const vy = Math.sin(ang) * spd * Math.exp(-age * drag);
      const tw = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(t * 22 + i * 2.9), 1.5);
      b.drawMineralSpark(px, py, vx, vy, env, r.chance(0.32), tw);
    }
  }

  // 9. Anisotropic Golden Impact Star
  if (impactFlash > 0.06) {
    b.drawSeismicFlash(0, -14, 62 * impactFlash + 14, impactFlash, S0 + 1151);
  }
  b.flushAll();
}

// ============================================================================
// 3. SEISMIC FISSURE (key: 'seismic-fissure') — 1:1 Pure-GPU Fault Wave (2.60s)
// ============================================================================
const FISSURE_DUR = 2.60;
const FISSURE_END_T = 2.52;
const FISSURE_CLIP = [-126, 126, -132, 33];
const WAVE_RIDGES = [
  { t0: 0.14, bx: -80, by: 3, ang: -Math.PI * 0.44, len:  46, hw: 15, topR: 0.68, tilt: -0.22, s: 101 },
  { t0: 0.34, bx: -34, by: 5, ang: -Math.PI * 0.43, len:  66, hw: 19, topR: 0.72, tilt: -0.24, s: 211 },
  { t0: 0.56, bx:  16, by: 3, ang: -Math.PI * 0.41, len:  86, hw: 23, topR: 0.74, tilt: -0.26, s: 331 },
  { t0: 0.80, bx:  66, by: 5, ang: -Math.PI * 0.38, len: 102, hw: 26, topR: 0.76, tilt: -0.28, s: 449 },
];

function getSeismicFissureLighting(_fx, realT, L) {
  if (realT < 0 || realT >= FISSURE_DUR) return null;
  const endFade = 1 - smooth(1.98, FISSURE_END_T, realT);
  if (endFade <= 0.01) return null;

  const w0 = Math.exp(-Math.pow((realT - 0.20) / 0.08, 2));
  const w1 = Math.exp(-Math.pow((realT - 0.40) / 0.08, 2));
  const w2 = Math.exp(-Math.pow((realT - 0.62) / 0.09, 2));
  const w3 = Math.exp(-Math.pow((realT - 0.86) / 0.11, 2));
  const startIn = smooth(0.0, 0.16, realT);
  const fl = earthPulse(realT, 41 * 47);

  const skyFlash = clamp(w0 * 0.08 + w1 * 0.12 + w2 * 0.16 + w3 * 0.26, 0, 0.28);
  const dimBoost = 0.20 * startIn * endFade;
  const strength = clamp((0.18 + 0.10 * w1 + 0.14 * w2 + 0.20 * w3) * startIn * endFade, 0, 0.38);

  return {
    dimBoost,
    mood: {
      tint: [0.64, 0.42, 0.16],
      dimBoost,
      side: 'enemy',
      x: L.tx,
      y: clamp((L.ty - 24) * (214 / 270), 64, 178),
      radius: 175,
      strength,
      skyFlash,
    },
    floorLights: [
      {
        x: L.tx,
        y: L.ty + 2,
        radius: 0.34,
        r: 1.0,
        g: 0.64,
        b: 0.18,
        power: clamp((0.30 + 0.20 * w0 + 0.26 * w1 + 0.34 * w2 + 0.50 * w3) * startIn * endFade * fl, 0, 0.92),
      },
    ],
    elementLight: {
      x: L.tx,
      y: L.ty - 28,
      radius: 175,
      intensity: clamp((0.46 + 0.28 * w1 + 0.38 * w2 + 0.62 * w3) * startIn * endFade, 0, 1.2),
      flash: skyFlash * 1.15,
      flicker: fl,
      rimColor: [255, 216, 128],
      coreColor: [232, 148, 36],
      tintColor: [224, 136, 32],
    },
  };
}

function renderSeismicFissureBack(ctx, L, t) {
  const endFade = 1 - smooth(1.98, FISSURE_END_T, t);
  if (endFade <= 0.01) return;

  const S0 = 41 * 47;
  const pulse = earthPulse(t, S0);
  const headU = ease.outQuad(seg(t, 0.0, 0.96));
  const b = new EarthBatch(ctx.st, ctx.passes, L.tx, L.ty, FISSURE_CLIP);

  // 1. Subtle Tracking Golden-Amber Ground Light Haze
  if (t >= 0.04) {
    const hazeK = smooth(0.04, 0.25, t) * (1 - smooth(1.45, 2.38, t)) * 0.085 * pulse;
    b.drawDust(lerp(-68, 22, headU), 4, lerp(32, 114, headU), 20, 0, t, S0 + 11, hazeK, 1);
  }

  // 2. Racing Main Jagged Tectonic Fault Crack Left -> Right
  {
    const R = rng(S0 + 19, 1);
    const pts = [];
    let cx = -104, cy = 4;
    for (let i = 0; i <= 34; i++) {
      pts.push([cx, cy]);
      cx += 6.1;
      cy = 4 + R.range(-6.5, 6.5);
    }
    const visCount = Math.floor(pts.length * clamp(headU * 1.05, 0, 1));
    const rockVis = 1 - smooth(1.78, 2.46, t);

    for (let i = 1; i < visCount; i++) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const segFrac = i / pts.length;
      const segBorn = segFrac * 0.92;
      const segAge = Math.max(0, t - segBorn);
      const localGlow = clamp(1.05 - segAge * 0.65, 0, 1.05) * (1 - smooth(1.40, 2.15, t));

      if (rockVis > 0.12) {
        b.addLine(x0, y0 - 1, x1, y1 - 1, EARTH_PAL.S[0], 0.55);
        b.addLine(x0, y0 + 1, x1, y1 + 1, rockVis > 0.45 ? EARTH_PAL.S[4] : EARTH_PAL.S[1], 0.55);
      }
      if (localGlow > 0.14) {
        b.addLine(x0, y0, x1, y1, localGlow > 0.76 ? EARTH_PAL.E[0] : localGlow > 0.42 ? EARTH_PAL.E[1] : EARTH_PAL.E[2], 0.56);
        if (i % 4 === 0) {
          b.addGlow(x1, y1, 4.5 + 4.5 * localGlow, EARTH_PAL.E[2], 0.10 * localGlow);
        }
      } else if (rockVis > 0.08) {
        b.addLine(x0, y0, x1, y1, EARTH_PAL.S[0], 0.55);
      }

      if (i % 5 === 0 && rockVis > 0.10) {
        const dir = i % 10 === 0 ? -1 : 1;
        const bx1 = clamp(x1 + 10, FISSURE_CLIP[0] + 2, FISSURE_CLIP[1] - 2);
        const by1 = clamp(y1 + dir * 10, FISSURE_CLIP[2] + 2, FISSURE_CLIP[3] - 2);
        b.addLine(x1, y1, bx1, by1, localGlow > 0.25 ? EARTH_PAL.E[2] : EARTH_PAL.S[1], 0.55);
      }
    }
  }
  b.flushAll();

  // 3. Back Flank Rock Shoulders behind each wave ridge
  for (let i = 0; i < WAVE_RIDGES.length; i++) {
    const w = WAVE_RIDGES[i];
    const age = t - w.t0;
    if (age < -0.02 || age > 1.50) continue;

    const riseU = ease.outBack(seg(age, 0.0, 0.18), 0.26);
    const shatU = ease.inQuad(seg(age, 0.72, 1.24));
    const popFlash = Math.exp(-Math.pow((age - 0.04) / 0.08, 2));
    const vGlow = clamp(popFlash * 0.95 + 0.28 * (1 - smooth(0.30, 0.92, age)) + seg(age, 0.56, 0.76) * 0.45, 0, 1.05);

    if (riseU > 0.04 && shatU < 0.98) {
      b.drawTectonicSlab({
        bx: w.bx - 12,
        by: w.by - 4,
        ang: w.ang - 0.14,
        len: w.len * 0.62 * riseU,
        halfW: w.hw * 0.72,
        topRatio: 0.66,
        topTilt: -0.18,
        seed: S0 + w.s + 37,
        veinGlow: vGlow * 0.6,
        shatterU: clamp(shatU * 1.15, 0, 1),
        depthDim: 0.76,
        groundSink: true,
        facetCount: 8,
      });
    }
  }
  b.flushAll();
}

function renderSeismicFissureFront(ctx, L, t) {
  const endFade = 1 - smooth(1.98, FISSURE_END_T, t);
  if (endFade <= 0.01) return;

  const S0 = 41 * 47;
  const b = new EarthBatch(ctx.st, ctx.passes, L.tx, L.ty, FISSURE_CLIP);

  // 3b. Sweeping Dust Waves & Hero Tilted Wave Crag Ridges
  for (let i = 0; i < WAVE_RIDGES.length; i++) {
    const w = WAVE_RIDGES[i];
    const age = t - w.t0;
    if (age < -0.02 || age > 1.50) continue;

    const riseU = ease.outBack(seg(age, 0.0, 0.18), 0.26);
    const shatU = ease.inQuad(seg(age, 0.72, 1.24));
    const popFlash = Math.exp(-Math.pow((age - 0.04) / 0.08, 2));
    const vGlow = clamp(popFlash * 0.95 + 0.28 * (1 - smooth(0.30, 0.92, age)) + seg(age, 0.56, 0.76) * 0.45, 0, 1.05);

    if (age >= 0.0 && age < 0.85) {
      const du = age / 0.85;
      const dk = smooth(0, 0.10, du) * (1 - smooth(0.32, 1.0, du)) * endFade;
      b.drawDust(
        w.bx + lerp(4, 38, ease.outCubic(du)),
        lerp(8, -2, du),
        lerp(12 + i * 2, 26 + i * 3, ease.outQuad(du)),
        lerp(8 + i, 15 + i * 2, ease.outQuad(du)),
        1, t, S0 + 503 + i * 41, dk, 0,
      );
    }

    if (riseU > 0.02 && shatU < 0.99) {
      b.drawTectonicSlab({
        bx: w.bx + shatU * 8,
        by: w.by,
        ang: w.ang + shatU * 0.10,
        len: w.len * riseU,
        halfW: w.hw,
        topRatio: w.topR,
        topTilt: w.tilt,
        seed: S0 + w.s,
        veinGlow: vGlow,
        crushEdge: -1,
        crushGlow: popFlash * 0.75,
        shatterU: shatU,
        depthDim: 0.96 + i * 0.025,
        groundSink: true,
        facetCount: 11 + i,
      });
    }

    if (popFlash > 0.12) {
      b.drawSeismicFlash(w.bx + 4, -8 - i * 6, (22 + i * 10) * popFlash + 8, popFlash * (0.62 + i * 0.12), S0 + 617 + i * 19);
    }
  }
  b.flushAll();

  // 4. Forward-Arcing Faceted Stone Chunks From Every Wave Eruption
  for (let i = 0; i < 36; i++) {
    const r = rng(S0 + 733, i);
    const waveIdx = i % 4;
    const w = WAVE_RIDGES[waveIdx];
    const isShatter = i >= 16;
    const born = w.t0 + (isShatter ? 0.68 + r.range(0, 0.18) : r.range(0.02, 0.14));
    const life = r.range(0.66, 1.18);
    const age = t - born;
    if (age < 0 || age > life) continue;

    const u = age / life;
    const k = 1 - smooth(0.64, 1.0, u);
    if (k <= 0.03) continue;

    const sx = w.bx + r.range(-12, 16);
    const sy = isShatter ? r.range(-w.len * 0.75, -8) : r.range(-14, 4);
    const vx0 = r.range(18, 128) + (r.chance(0.22) ? -r.range(30, 68) : 0);
    const vy0 = -r.range(72, 172) - waveIdx * 10;
    const floorY = 4 + r.range(0, 20);
    let px = sx + vx0 * age * (1 - 0.15 * u);
    let py = sy + vy0 * age + 0.5 * 335 * age * age;
    let rot = r.range(0, TAU) + age * r.sign() * r.range(5, 13);

    if (py > floorY) {
      const over = py - floorY;
      py = floorY - Math.abs(Math.sin(over * 0.075)) * Math.exp(-over * 0.022) * 14;
      px = sx + vx0 * age * 0.76;
      rot = r.range(0, TAU) + age * r.sign() * 2.2;
    }
    if (px < FISSURE_CLIP[0] + 5 || px > FISSURE_CLIP[1] - 5 || py < FISSURE_CLIP[2] + 5 || py > FISSURE_CLIP[3] - 4) continue;

    const rad = (waveIdx >= 2 && i % 4 === 0) ? r.range(4.8, 7.6) : r.range(2.2, 5.0);
    b.addChunk(px, py, rad, rot, S0 + 827 + i * 19, k * endFade, clamp(1 - age * 2.8, 0, 0.8));
  }
  b.flushChunks();

  // 5. Racing Golden Mineral Sparks Ahead & Above the Wave
  for (let i = 0; i < 38; i++) {
    const r = rng(S0 + 991, i);
    const waveIdx = i % 4;
    const w = WAVE_RIDGES[waveIdx];
    const born = w.t0 + r.range(-0.04, 0.30);
    const life = r.range(0.42, 0.96);
    const age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const env = smooth(0, 0.08, u) * (1 - smooth(0.48, 1.0, u)) * endFade;
    if (env <= 0.04) continue;

    const vx = r.range(16, 118) + (r.chance(0.25) ? -48 : 0);
    const vy = -r.range(42, 132);
    const drag = 2.4;
    const tr = (1 - Math.exp(-age * drag)) / drag;
    const px = w.bx + r.range(-10, 12) + vx * tr;
    const py = r.range(-24, 4) + vy * tr + 18 * age * age;
    if (px < FISSURE_CLIP[0] + 3 || px > FISSURE_CLIP[1] - 3 || py < FISSURE_CLIP[2] + 3 || py > FISSURE_CLIP[3] - 3) continue;

    const tw = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(t * 22 + i * 2.7), 1.5);
    b.drawMineralSpark(px, py, vx * Math.exp(-age * drag), vy * Math.exp(-age * drag), env, r.chance(0.32), tw);
  }
  b.flushAll();
}

// ============================================================================
// 4. MONOLITH IMPALE (key: 'monolith-impale') — 1:1 Pure-GPU Cross-Cage (2.55s)
// ============================================================================
const IMPALE_DUR = 2.55;
const IMPALE_FIRST_T = 0.24;
const IMPALE_SHATTER_T = 1.06;
const IMPALE_END_T = 2.46;
const IMPALE_CLIP = [-118, 118, -138, 35];
const IMPALE_SLABS = [
  { t0: 0.24, bx: -66, by:  2, ang: -Math.PI * 0.28,  len: 108, hw: 14.5, topR: 0.34, tilt: -0.18, d: 0.78, s: 101 },
  { t0: 0.34, bx:  68, by:  1, ang: -Math.PI * 0.72,  len: 112, hw: 15.0, topR: 0.32, tilt:  0.18, d: 0.80, s: 173 },
  { t0: 0.46, bx: -40, by:  6, ang: -Math.PI * 0.36,  len: 102, hw: 15.5, topR: 0.36, tilt: -0.15, d: 0.94, s: 257 },
  { t0: 0.56, bx:  42, by:  6, ang: -Math.PI * 0.64,  len:  98, hw: 15.0, topR: 0.36, tilt:  0.15, d: 0.94, s: 349 },
  { t0: 0.68, bx: -14, by: 10, ang: -Math.PI * 0.455, len: 114, hw: 17.0, topR: 0.38, tilt: -0.22, d: 1.04, s: 461 },
];

function getMonolithImpaleLighting(_fx, realT, L) {
  if (realT < 0 || realT >= IMPALE_DUR) return null;
  const endFade = 1 - smooth(1.94, IMPALE_END_T, realT);
  if (endFade <= 0.01) return null;

  const p0 = Math.exp(-Math.pow((realT - 0.32) / 0.07, 2));
  const p1 = Math.exp(-Math.pow((realT - 0.54) / 0.07, 2));
  const p2 = Math.exp(-Math.pow((realT - 0.74) / 0.07, 2));
  const shatterFlash = Math.exp(-Math.pow((realT - (IMPALE_SHATTER_T + 0.03)) / 0.11, 2));
  const startIn = smooth(0.0, 0.18, realT);
  const fl = earthPulse(realT, 53 * 53);

  const skyFlash = clamp(p0 * 0.08 + p1 * 0.10 + p2 * 0.14 + shatterFlash * 0.28, 0, 0.28);
  const dimBoost = 0.22 * startIn * endFade;
  const strength = clamp((0.18 + 0.08 * p1 + 0.10 * p2 + 0.20 * shatterFlash) * startIn * endFade, 0, 0.38);

  return {
    dimBoost,
    mood: {
      tint: [0.64, 0.42, 0.16],
      dimBoost,
      side: 'enemy',
      x: L.tx,
      y: clamp((L.ty - 24) * (214 / 270), 64, 178),
      radius: 175,
      strength,
      skyFlash,
    },
    floorLights: [
      {
        x: L.tx,
        y: L.ty + 2,
        radius: 0.34,
        r: 1.0,
        g: 0.64,
        b: 0.18,
        power: clamp((0.32 + 0.22 * p0 + 0.24 * p1 + 0.28 * p2 + 0.54 * shatterFlash) * startIn * endFade * fl, 0, 0.92),
      },
    ],
    elementLight: {
      x: L.tx,
      y: L.ty - 32,
      radius: 175,
      intensity: clamp((0.48 + 0.24 * p1 + 0.30 * p2 + 0.65 * shatterFlash) * startIn * endFade, 0, 1.2),
      flash: skyFlash * 1.15,
      flicker: fl,
      rimColor: [255, 216, 128],
      coreColor: [232, 148, 36],
      tintColor: [224, 136, 32],
    },
  };
}

function renderMonolithImpaleBack(ctx, L, t) {
  const endFade = 1 - smooth(1.94, IMPALE_END_T, t);
  if (endFade <= 0.01) return;

  const S0 = 53 * 53;
  const pulse = earthPulse(t, S0);
  const shatterFlash = Math.exp(-Math.pow((t - (IMPALE_SHATTER_T + 0.03)) / 0.11, 2));
  const b = new EarthBatch(ctx.st, ctx.passes, L.tx, L.ty, IMPALE_CLIP);

  // 1. Soft Warm Atmospheric Glow
  if (t >= 0.04) {
    const hazeK = smooth(0.04, 0.24, t) * (0.04 + 0.11 * shatterFlash + 0.04 * (1 - smooth(1.15, 2.25, t))) * pulse * endFade;
    b.drawDust(0, -18, 92, 54, 0, t, S0 + 11, hazeK, 1);
  }

  // 2. Ground Fault Fissures
  const faults = getFaultLines(S0 + 17, 8, 30, 86);
  const faultVis = smooth(0.02, 0.16, t) * (1 - smooth(1.68, 2.34, t));
  const faultGlow = clamp(
    smooth(0.02, 0.24, t) * 0.55 +
    shatterFlash * 0.55 +
    0.30 * smooth(0.75, IMPALE_SHATTER_T, t),
    0, 0.92,
  ) * (1 - smooth(1.32, 2.02, t));
  b.drawFaultLines(faults, t, faultGlow, faultVis);
  b.flushAll();

  // 3. Swept Dust Collar From Flanking Entry Points & Final Shatter
  if (t >= IMPALE_FIRST_T && t < 2.05) {
    const waves = [
      { born: 0.24, life: 0.62, x0: -58, x1: -88, y0: 4, y1: -6, rx0: 12, rx1: 26, ry0: 8, ry1: 15, dir: -1, s: 1 },
      { born: 0.34, life: 0.62, x0:  58, x1:  88, y0: 4, y1: -6, rx0: 12, rx1: 26, ry0: 8, ry1: 15, dir:  1, s: 2 },
      { born: IMPALE_SHATTER_T, life: 0.88, x0: -16, x1: -76, y0: 4, y1: -10, rx0: 16, rx1: 38, ry0: 10, ry1: 20, dir: -1, s: 3 },
      { born: IMPALE_SHATTER_T, life: 0.88, x0:  16, x1:  76, y0: 4, y1: -10, rx0: 16, rx1: 38, ry0: 10, ry1: 20, dir:  1, s: 4 },
    ];
    for (const w of waves) {
      const age = t - w.born;
      if (age < 0 || age > w.life) continue;
      const u = age / w.life;
      const k = smooth(0, 0.10, u) * (1 - smooth(0.30, 1.0, u)) * endFade;
      b.drawDust(
        lerp(w.x0, w.x1, ease.outCubic(u)),
        lerp(w.y0, w.y1, ease.outQuad(u)),
        lerp(w.rx0, w.rx1, ease.outQuad(u)),
        lerp(w.ry0, w.ry1, ease.outQuad(u)),
        w.dir, t, S0 + 307 + w.s * 31, k, 0,
      );
    }
  }

  // 4a. Back Cross Pair of Obelisk Crags (indices 0 & 1 behind target)
  if (t >= IMPALE_FIRST_T - 0.02 && t < IMPALE_SHATTER_T + 0.36) {
    const preShat = seg(t, IMPALE_SHATTER_T - 0.24, IMPALE_SHATTER_T);
    const rattle = preShat > 0 ? Math.sin(t * 105) * 1.4 * preShat : 0;
    const shatU = ease.inQuad(seg(t, IMPALE_SHATTER_T, IMPALE_SHATTER_T + 0.32));
    const heave = shatU * 14;

    for (let i = 0; i < 2; i++) {
      const sp = IMPALE_SLABS[i];
      const growU = seg(t, sp.t0, sp.t0 + 0.12);
      if (growU <= 0) continue;
      const punch = ease.outBack(growU, 0.24);
      const popF = Math.exp(-Math.pow((t - (sp.t0 + 0.08)) / 0.06, 2));
      const vGlow = clamp(popF * 0.72 + 0.22 + ease.inQuad(preShat) * 0.72 + shatterFlash * 0.75, 0, 1.05);

      b.drawTectonicSlab({
        bx: sp.bx + rattle + Math.cos(sp.ang) * heave * 0.6,
        by: sp.by + Math.sin(sp.ang) * heave * 0.4,
        ang: sp.ang,
        len: sp.len * punch,
        halfW: sp.hw,
        topRatio: sp.topR,
        topTilt: sp.tilt,
        seed: S0 + sp.s,
        veinGlow: vGlow,
        shatterU: shatU,
        depthDim: sp.d,
        groundSink: true,
        facetCount: 11,
      });
    }
  }
  b.flushAll();
}

function renderMonolithImpaleFront(ctx, L, t) {
  const endFade = 1 - smooth(1.94, IMPALE_END_T, t);
  if (endFade <= 0.01) return;

  const S0 = 53 * 53;
  const shatterFlash = Math.exp(-Math.pow((t - (IMPALE_SHATTER_T + 0.03)) / 0.11, 2));
  const b = new EarthBatch(ctx.st, ctx.passes, L.tx, L.ty, IMPALE_CLIP);

  // 4b. Foreground Cross & Finisher Obelisk Crags (indices 2..4) + Clash Flashes
  if (t >= IMPALE_FIRST_T - 0.02 && t < IMPALE_SHATTER_T + 0.36) {
    const preShat = seg(t, IMPALE_SHATTER_T - 0.24, IMPALE_SHATTER_T);
    const rattle = preShat > 0 ? Math.sin(t * 105) * 1.4 * preShat : 0;
    const shatU = ease.inQuad(seg(t, IMPALE_SHATTER_T, IMPALE_SHATTER_T + 0.32));
    const heave = shatU * 14;

    for (let i = 0; i < IMPALE_SLABS.length; i++) {
      const sp = IMPALE_SLABS[i];
      const growU = seg(t, sp.t0, sp.t0 + 0.12);
      if (growU <= 0) continue;
      const punch = ease.outBack(growU, 0.24);
      const popF = Math.exp(-Math.pow((t - (sp.t0 + 0.08)) / 0.06, 2));
      const vGlow = clamp(popF * 0.72 + 0.22 + ease.inQuad(preShat) * 0.72 + shatterFlash * 0.75, 0, 1.05);

      if (i >= 2) {
        b.drawTectonicSlab({
          bx: sp.bx + rattle + Math.cos(sp.ang) * heave * 0.6,
          by: sp.by + Math.sin(sp.ang) * heave * 0.4,
          ang: sp.ang,
          len: sp.len * punch,
          halfW: sp.hw,
          topRatio: sp.topR,
          topTilt: sp.tilt,
          seed: S0 + sp.s,
          veinGlow: vGlow,
          shatterU: shatU,
          depthDim: sp.d,
          groundSink: true,
          facetCount: 11,
        });
      }

      if (popF > 0.16) {
        const ix = sp.bx + Math.cos(sp.ang) * sp.len * 0.68;
        const iy = sp.by + Math.sin(sp.ang) * sp.len * 0.68;
        b.drawSeismicFlash(ix, iy, 24 * popF + 8, popF * 0.72, S0 + 503 + i * 29);
      }
    }
    b.flushLines();
    b.flushGlows();
  }

  // 5. Shatter Shockwave Streaks
  if (t >= IMPALE_SHATTER_T - 0.01 && t < IMPALE_SHATTER_T + 0.36) {
    for (let i = 0; i < 18; i++) {
      const r = rng(S0 + 619, i);
      const age = t - (IMPALE_SHATTER_T + r.range(0, 0.06));
      const life = r.range(0.18, 0.30);
      if (age < 0 || age > life) continue;
      const u = age / life;
      const ang = (i / 18) * TAU + r.range(-0.14, 0.14);
      const dist = lerp(12, r.range(64, 108), ease.outCubic(u));
      const len = lerp(24, 6, u);
      const x0 = Math.cos(ang) * Math.max(0, dist - len);
      const y0 = -44 + Math.sin(ang) * Math.max(0, dist - len) * 0.78;
      const x1 = Math.cos(ang) * dist;
      const y1 = -44 + Math.sin(ang) * dist * 0.78;
      if (Math.abs(x1) > 116 || y1 < -134 || y1 > 33) continue;
      b.addLine(x0, y0, x1, y1, u < 0.45 ? EARTH_PAL.E[1] : EARTH_PAL.S[5], 0.56);
    }
    b.flushLines();
  }

  // 6. Ballistic Storm of 34 Faceted Rock Chunks
  if (t >= IMPALE_FIRST_T + 0.04) {
    for (let i = 0; i < 34; i++) {
      const r = rng(S0 + 751, i);
      const isShatter = i >= 10;
      const born = isShatter
        ? IMPALE_SHATTER_T + r.range(-0.02, 0.12)
        : IMPALE_FIRST_T + r.range(0.04, 0.50);
      const life = r.range(0.68, 1.30);
      const age = t - born;
      if (age < 0 || age > life) continue;

      const u = age / life;
      const k = 1 - smooth(0.65, 1.0, u);
      if (k <= 0.03) continue;

      const sx = isShatter ? r.range(-38, 38) : r.range(-56, 56);
      const sy = isShatter ? r.range(-84, -14) : r.range(-24, 4);
      const ang = r.range(-Math.PI * 0.96, -Math.PI * 0.04);
      const vx0 = Math.cos(ang) * r.range(48, 148);
      const vy0 = Math.sin(ang) * r.range(68, 162) - 24;
      const floorY = 4 + r.range(0, 20);
      let px = sx + vx0 * age * (1 - 0.16 * u);
      let py = sy + vy0 * age + 0.5 * 330 * age * age;
      let rot = r.range(0, TAU) + age * r.sign() * r.range(5, 14);

      if (py > floorY) {
        const over = py - floorY;
        py = floorY - Math.abs(Math.sin(over * 0.074)) * Math.exp(-over * 0.022) * 14;
        px = sx + vx0 * age * 0.72;
        rot = r.range(0, TAU) + age * r.sign() * 2.2;
      }
      if (px < IMPALE_CLIP[0] + 5 || px > IMPALE_CLIP[1] - 5 || py < IMPALE_CLIP[2] + 5 || py > IMPALE_CLIP[3] - 4) continue;

      const rad = (isShatter && i % 4 === 0) ? r.range(5.2, 8.2) : r.range(2.2, 5.2);
      b.addChunk(px, py, rad, rot, S0 + 839 + i * 23, k * endFade, isShatter ? clamp(1 - age * 2.8, 0, 0.9) : 0);
    }
    b.flushChunks();
  }

  // 7. Golden Sparks & Shatter Flash
  if (t >= IMPALE_FIRST_T) {
    for (let i = 0; i < 40; i++) {
      const r = rng(S0 + 997, i);
      const born = (i < 14 ? IMPALE_FIRST_T + r.range(0, 0.52) : IMPALE_SHATTER_T + r.range(0, 0.16));
      const life = r.range(0.42, 1.02);
      const age = t - born;
      if (age < 0 || age > life) continue;
      const u = age / life;
      const env = smooth(0, 0.08, u) * (1 - smooth(0.48, 1.0, u)) * endFade;
      if (env <= 0.04) continue;

      const ang = r.range(-Math.PI, 0.15);
      const spd = r.range(42, 152);
      const drag = 2.5;
      const travel = spd * (1 - Math.exp(-age * drag)) / drag;
      const px = r.range(-26, 26) + Math.cos(ang) * travel;
      const py = -42 + r.range(-18, 22) + Math.sin(ang) * travel + 20 * age * age;
      if (px < IMPALE_CLIP[0] + 3 || px > IMPALE_CLIP[1] - 3 || py < IMPALE_CLIP[2] + 3 || py > IMPALE_CLIP[3] - 3) continue;

      const tw = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(t * 22 + i * 3.1), 1.5);
      b.drawMineralSpark(px, py, Math.cos(ang) * spd * Math.exp(-age * drag), Math.sin(ang) * spd * Math.exp(-age * drag), env, r.chance(0.34), tw);
    }
  }

  if (shatterFlash > 0.06) {
    b.drawSeismicFlash(0, -44, 56 * shatterFlash + 14, shatterFlash, S0 + 1181);
  }
  b.flushAll();
}

// ============================================================================
// 5. BEDROCK BASTION (key: 'bedrock-bastion') — 1:1 Pure-GPU Orbit Aegis (2.80s)
// ============================================================================
const BASTION_DUR = 2.80;
const BASTION_RISE_T = 0.24;
const BASTION_LOCK_T = 1.12;
const BASTION_DISSOLVE_T = 1.94;
const BASTION_END_T = 2.72;
const BASTION_CLIP = [-114, 114, -128, 35];

function getBedrockBastionLighting(_fx, realT, L) {
  if (realT < 0 || realT >= BASTION_DUR) return null;
  const endFade = 1 - smooth(2.20, BASTION_END_T, realT);
  if (endFade <= 0.01) return null;

  const lockPulse = Math.exp(-Math.pow((realT - BASTION_LOCK_T) / 0.14, 2));
  const startIn = smooth(0.0, 0.24, realT);
  const fl = earthPulse(realT, 67 * 59);

  const skyFlash = clamp(lockPulse * 0.24, 0, 0.24);
  const dimBoost = 0.18 * startIn * endFade;
  const strength = clamp((0.16 + 0.18 * lockPulse) * startIn * endFade, 0, 0.34);

  return {
    dimBoost,
    mood: {
      tint: [0.64, 0.42, 0.16],
      dimBoost,
      side: 'ally',
      x: L.tx,
      y: clamp((L.ty - 24) * (214 / 270), 64, 178),
      radius: 175,
      strength,
      skyFlash,
    },
    floorLights: [
      {
        x: L.tx,
        y: L.ty + 2,
        radius: 0.34,
        r: 1.0,
        g: 0.68,
        b: 0.22,
        power: clamp((0.34 + 0.48 * lockPulse) * startIn * endFade * fl, 0, 0.90),
      },
    ],
    elementLight: {
      x: L.tx,
      y: L.ty - 28,
      radius: 175,
      intensity: clamp((0.50 + 0.60 * lockPulse) * startIn * endFade, 0, 1.15),
      flash: skyFlash * 1.15,
      flicker: fl,
      rimColor: [255, 216, 128],
      coreColor: [232, 148, 36],
      tintColor: [224, 136, 32],
    },
  };
}

function evalBastionOrbit(t) {
  const S0 = 67 * 59;
  const endFade = 1 - smooth(2.20, BASTION_END_T, t);
  const pulse = earthPulse(t, S0);
  const lockPulse = Math.exp(-Math.pow((t - BASTION_LOCK_T) / 0.14, 2));
  const riseEnv = ease.outBack(seg(t, BASTION_RISE_T, BASTION_RISE_T + 0.34), 0.20);
  const shatterU = ease.inQuad(seg(t, BASTION_DISSOLVE_T, 2.48));

  const slabCount = 5;
  const orbitRx = lerp(58, 66, ease.outCubic(seg(t, BASTION_RISE_T, 0.85))) + lockPulse * 5 + shatterU * 10;
  const orbitRy = orbitRx * 0.31;
  const orbitAng = t * 1.35;
  const hoverLift = lerp(0, 18, ease.outQuad(seg(t, BASTION_RISE_T + 0.10, 0.88))) + Math.sin(t * 4.2) * 2.5;
  const vGlow = clamp(0.28 + lockPulse * 0.88 + smooth(BASTION_DISSOLVE_T - 0.18, BASTION_DISSOLVE_T, t) * 0.45, 0, 1.05);

  const slabs = [];
  for (let i = 0; i < slabCount; i++) {
    const a = (i / slabCount) * TAU + orbitAng;
    const sinA = Math.sin(a);
    const cosA = Math.cos(a);
    const depth01 = (sinA + 1) * 0.5;
    const bx = cosA * orbitRx;
    const by = sinA * orbitRy - hoverLift * (0.7 + 0.3 * depth01) + Math.sin(t * 5.0 + i * 1.4) * 2.2;
    const scaleD = lerp(0.76, 1.06, depth01);
    const len = 56 * scaleD * riseEnv;
    const hw = 15.5 * scaleD;
    const tiltAng = -Math.PI * 0.5 + cosA * 0.12;
    slabs.push({ i, a, sinA, cosA, depth01, bx, by, len, hw, tiltAng, scaleD });
  }
  const sorted = [...slabs].sort((a, b) => a.sinA - b.sinA);
  const linkAlpha = smooth(BASTION_RISE_T + 0.18, BASTION_RISE_T + 0.44, t) * (1 - smooth(BASTION_DISSOLVE_T - 0.08, BASTION_DISSOLVE_T + 0.16, t));

  return { S0, endFade, pulse, lockPulse, riseEnv, shatterU, slabCount, slabs, sorted, linkAlpha, vGlow };
}

function drawBastionLinks(b, g, t, isFrontPass) {
  if (g.linkAlpha <= 0.05) return;
  for (let i = 0; i < g.slabCount; i++) {
    const A = g.slabs[i];
    const B = g.slabs[(i + 1) % g.slabCount];
    const avgSin = (A.sinA + B.sinA) * 0.5;
    if (isFrontPass ? avgSin < 0 : avgSin >= 0) continue;
    const x0 = clamp(A.bx, BASTION_CLIP[0] + 2, BASTION_CLIP[1] - 2);
    const y0 = clamp(A.by - A.len * 0.48, BASTION_CLIP[2] + 2, BASTION_CLIP[3] - 2);
    const x1 = clamp(B.bx, BASTION_CLIP[0] + 2, BASTION_CLIP[1] - 2);
    const y1 = clamp(B.by - B.len * 0.48, BASTION_CLIP[2] + 2, BASTION_CLIP[3] - 2);
    const mx = (x0 + x1) * 0.5;
    const my = (y0 + y1) * 0.5 - 3 * Math.sin(t * 8 + i);
    const col = g.lockPulse > 0.35 ? EARTH_PAL.E[0] : (avgSin > 0 ? EARTH_PAL.E[1] : EARTH_PAL.E[2]);
    b.addLine(x0, y0, mx, my, col, 0.56);
    b.addLine(mx, my, x1, y1, col, 0.56);
    b.addGlow(mx, my, 6 + 6 * g.lockPulse, EARTH_PAL.E[2], (0.14 + 0.22 * g.lockPulse) * g.linkAlpha);
  }
  b.flushLines();
  b.flushGlows();
}

function renderBedrockBastionBack(ctx, L, t) {
  const g = evalBastionOrbit(t);
  if (g.endFade <= 0.01) return;

  const b = new EarthBatch(ctx.st, ctx.passes, L.tx, L.ty, BASTION_CLIP);

  // 1. Subtle Warm Protective Ground Light
  if (t >= 0.04) {
    const hazeK = smooth(0.04, 0.30, t) * (0.045 + 0.08 * g.lockPulse) * (1 - smooth(1.90, 2.60, t)) * g.pulse;
    b.drawDust(0, -2, 84, 26, 0, t, g.S0 + 13, hazeK, 1);
  }

  // 2. Perspective Ancient Earth-Rune Bastion Seal
  {
    const sealGrow = ease.outCubic(seg(t, 0.0, 0.32));
    const sealFade = smooth(0.0, 0.12, t) * (1 - smooth(2.00, 2.66, t));
    const rx = lerp(24, 72, sealGrow) + g.lockPulse * 6;
    b.drawGeomanticSeal(0, 4, rx, rx * 0.33, t * 0.55, clamp((0.62 + 0.38 * g.lockPulse) * sealFade, 0, 1));
  }
  b.flushAll();

  // 3a. Back Leyline Links & Back Orbiting Bastion Slabs (sinA < 0)
  drawBastionLinks(b, g, t, false);
  if (g.riseEnv > 0.02 && g.shatterU < 0.99) {
    for (const s of g.sorted) {
      if (s.sinA >= 0) continue;
      b.drawTectonicSlab({
        bx: s.bx,
        by: s.by,
        ang: s.tiltAng,
        len: s.len,
        halfW: s.hw,
        topRatio: 0.78,
        topTilt: -s.cosA * 0.22,
        seed: g.S0 + 211 + s.i * 53,
        veinGlow: g.vGlow * lerp(0.75, 1.08, s.depth01),
        shatterU: g.shatterU,
        depthDim: lerp(0.70, 1.04, s.depth01),
        groundSink: false,
        facetCount: 9,
      });
    }
  }
  b.flushAll();
}

function renderBedrockBastionFront(ctx, L, t) {
  const g = evalBastionOrbit(t);
  if (g.endFade <= 0.01) return;

  const b = new EarthBatch(ctx.st, ctx.passes, L.tx, L.ty, BASTION_CLIP);

  // 3b. Front Orbiting Bastion Slabs (sinA >= 0) & Front Leyline Links
  if (g.riseEnv > 0.02 && g.shatterU < 0.99) {
    for (const s of g.sorted) {
      if (s.sinA < 0) continue;
      b.drawTectonicSlab({
        bx: s.bx,
        by: s.by,
        ang: s.tiltAng,
        len: s.len,
        halfW: s.hw,
        topRatio: 0.78,
        topTilt: -s.cosA * 0.22,
        seed: g.S0 + 211 + s.i * 53,
        veinGlow: g.vGlow * lerp(0.75, 1.08, s.depth01),
        shatterU: g.shatterU,
        depthDim: lerp(0.70, 1.04, s.depth01),
        groundSink: false,
        facetCount: 9,
      });
    }
  }
  drawBastionLinks(b, g, t, true);

  // 4. Orbiting Hovering Slate Shards & Crumbling Dissolution Gravel
  if (t >= BASTION_RISE_T + 0.08 && t < 2.38) {
    const satFade = smooth(BASTION_RISE_T + 0.08, BASTION_RISE_T + 0.30, t) * (1 - smooth(BASTION_DISSOLVE_T + 0.06, 2.38, t));
    for (let i = 0; i < 12; i++) {
      const r = rng(g.S0 + 491, i);
      const a = (i / 12) * TAU - t * r.range(1.6, 2.6);
      const radO = r.range(48, 86);
      const px = Math.cos(a) * radO;
      const py = -r.range(14, 72) + Math.sin(a) * radO * 0.24 + Math.sin(t * 5 + i) * 3;
      if (px < BASTION_CLIP[0] + 4 || px > BASTION_CLIP[1] - 4 || py < BASTION_CLIP[2] + 4 || py > BASTION_CLIP[3] - 4) continue;
      b.addChunk(px, py, r.range(2.0, 4.0), t * 4 + i, g.S0 + 521 + i * 17, satFade, g.lockPulse * 0.7);
    }
  }

  if (t >= BASTION_DISSOLVE_T - 0.04) {
    for (let i = 0; i < 24; i++) {
      const r = rng(g.S0 + 677, i);
      const s = g.slabs[i % g.slabCount];
      const born = BASTION_DISSOLVE_T + r.range(-0.02, 0.22);
      const life = r.range(0.48, 0.76);
      const age = t - born;
      if (age < 0 || age > life) continue;
      const u = age / life;
      const k = 1 - smooth(0.58, 1.0, u);
      if (k <= 0.03) continue;

      const sx = s.bx + r.range(-12, 12);
      const sy = s.by - r.range(8, 44);
      const px = sx + r.range(-26, 26) * age;
      const floorY = 6 + r.range(0, 18);
      let py = sy - r.range(10, 42) * age + 0.5 * 290 * age * age;
      if (py > floorY) {
        const over = py - floorY;
        py = floorY - Math.abs(Math.sin(over * 0.08)) * Math.exp(-over * 0.028) * 10;
      }
      if (px < BASTION_CLIP[0] + 4 || px > BASTION_CLIP[1] - 4 || py < BASTION_CLIP[2] + 4 || py > BASTION_CLIP[3] - 4) continue;
      b.addChunk(px, py, r.range(2.2, 4.8), r.range(0, TAU) + age * 6, g.S0 + 733 + i * 19, k * g.endFade, 0);
    }
  }
  b.flushChunks();

  // 5. Rising Protective Golden Mineral Motes
  for (let i = 0; i < 34; i++) {
    const r = rng(g.S0 + 881, i);
    const born = r.range(0.06, 1.75);
    const life = r.range(0.55, 1.15);
    const age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const env = smooth(0, 0.14, u) * (1 - smooth(0.55, 1.0, u)) * g.endFade;
    if (env <= 0.04) continue;

    const a = r.range(0, TAU) + age * 0.9;
    const d = r.range(24, 78);
    const px = Math.cos(a) * d;
    const py = Math.sin(a) * d * 0.30 - age * r.range(38, 86);
    if (px < BASTION_CLIP[0] + 3 || px > BASTION_CLIP[1] - 3 || py < BASTION_CLIP[2] + 3 || py > BASTION_CLIP[3] - 3) continue;

    const tw = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(t * 18 + i * 2.5), 1.5);
    b.drawMineralSpark(px, py, 0, -56, env, r.chance(0.42), tw);
  }
  b.flushAll();
}

// ============================================================================
// 6. STONE JAB (key: 'stone-jab-spike') — 1:1 Pure-GPU Tier 1 Granite Fang (1.45s)
// ============================================================================
const JAB_DUR = 1.45;
const JAB_ERUPT_T = 0.16;
const JAB_HIT_T = 0.24;
const JAB_CRUMBLE_T = 0.64;
const JAB_END_T = 1.40;
const JAB_CLIP = [-76, 75, -108, 24];

function getStoneJabLighting(_fx, realT, L) {
  if (realT < 0 || realT >= JAB_DUR) return null;
  const endFade = 1 - smooth(1.06, JAB_END_T, realT);
  if (endFade <= 0.01) return null;

  const hitFlash = Math.exp(-Math.pow((realT - JAB_HIT_T) / 0.075, 2));
  const startIn = smooth(0.0, 0.10, realT);
  const fl = earthPulse(realT, 33 * 19);

  const skyFlash = clamp(hitFlash * 0.18, 0, 0.18);
  const dimBoost = 0.12 * startIn * endFade;
  const strength = clamp((0.14 + 0.16 * hitFlash) * startIn * endFade, 0, 0.30);

  return {
    dimBoost,
    mood: {
      tint: [0.64, 0.42, 0.16],
      dimBoost,
      side: 'enemy',
      x: L.tx,
      y: clamp((L.ty - 20) * (214 / 270), 64, 178),
      radius: 145,
      strength,
      skyFlash,
    },
    floorLights: [
      {
        x: L.tx,
        y: L.ty + 2,
        radius: 0.26,
        r: 1.0,
        g: 0.64,
        b: 0.18,
        power: clamp((0.28 + 0.46 * hitFlash) * startIn * endFade * fl, 0, 0.80),
      },
    ],
    elementLight: {
      x: L.tx,
      y: L.ty - 24,
      radius: 145,
      intensity: clamp((0.42 + 0.58 * hitFlash) * startIn * endFade, 0, 1.05),
      flash: skyFlash * 1.15,
      flicker: fl,
      rimColor: [255, 216, 128],
      coreColor: [232, 148, 36],
      tintColor: [224, 136, 32],
    },
  };
}

function renderStoneJabBack(ctx, L, t) {
  const S = 33 * 19;
  const pulse = earthPulse(t, S);
  const endFade = 1 - smooth(1.06, JAB_END_T, t);
  if (endFade <= 0.01) return;

  const b = new EarthBatch(ctx.st, ctx.passes, L.tx, L.ty, JAB_CLIP);

  // 1. Ground warm-amber geomantic haze & compact floor fault cracks
  const cracks = getFaultLines(S + 5, 6, 16, 42);
  const crackRock = smooth(0.0, 0.10, t) * (1 - smooth(0.76, 1.24, t)) * endFade;
  const crackGlow = (
    smooth(0.0, 0.14, t) * 0.65 +
    Math.exp(-Math.pow((t - JAB_HIT_T) / 0.14, 2)) * 0.55
  ) * (1 - smooth(0.62, 1.10, t)) * pulse;

  if (crackGlow > 0.03) {
    b.drawDust(0, -4, 46, 16, 0, t, S + 11, 0.36 * crackGlow, 1);
  }
  if (crackRock > 0.02 || crackGlow > 0.02) {
    b.drawFaultLines(cracks, t, crackGlow, crackRock);
  }
  b.flushAll();

  // 2a. Back-left & back-right flanking support spurs
  const eruptU = seg(t, JAB_ERUPT_T, JAB_ERUPT_T + 0.14);
  const crumbleU = seg(t, JAB_CRUMBLE_T, JAB_CRUMBLE_T + 0.44);
  if (eruptU > 0 && crumbleU < 0.99) {
    const vein = (0.32 + 0.80 * Math.exp(-Math.pow((t - JAB_HIT_T) / 0.16, 2))) * (1 - crumbleU * 0.5) * pulse;
    const spurL = ease.outExpo(seg(t, JAB_ERUPT_T + 0.02, JAB_ERUPT_T + 0.18));
    if (spurL > 0.05) {
      b.drawTectonicSlab({
        bx: -14, by: 4,
        ang: -Math.PI * 0.58,
        len: 32 * spurL,
        halfW: 8.5,
        topRatio: 0.24,
        topTilt: -0.22,
        seed: S + 23,
        veinGlow: vein * 0.72,
        shatterU: clamp(crumbleU * 1.15, 0, 1),
        depthDim: 0.84,
        groundSink: true,
        facetCount: 9,
      });
    }
    const spurR = ease.outExpo(seg(t, JAB_ERUPT_T + 0.03, JAB_ERUPT_T + 0.19));
    if (spurR > 0.05) {
      b.drawTectonicSlab({
        bx: 17, by: 5,
        ang: -Math.PI * 0.42,
        len: 28 * spurR,
        halfW: 7.8,
        topRatio: 0.22,
        topTilt: 0.24,
        seed: S + 37,
        veinGlow: vein * 0.68,
        shatterU: clamp(crumbleU * 1.18, 0, 1),
        depthDim: 0.86,
        groundSink: true,
        facetCount: 9,
      });
    }
  }
  b.flushAll();
}

function renderStoneJabFront(ctx, L, t) {
  const S = 33 * 19;
  const pulse = earthPulse(t, S);
  const endFade = 1 - smooth(1.06, JAB_END_T, t);
  if (endFade <= 0.01) return;

  const b = new EarthBatch(ctx.st, ctx.passes, L.tx, L.ty, JAB_CLIP);

  // 2b. Hero foreground angled granite jab spire
  const eruptU = seg(t, JAB_ERUPT_T, JAB_ERUPT_T + 0.14);
  const crumbleU = seg(t, JAB_CRUMBLE_T, JAB_CRUMBLE_T + 0.44);
  if (eruptU > 0 && crumbleU < 0.99) {
    const rise = ease.outBack(eruptU);
    const vein = (0.32 + 0.80 * Math.exp(-Math.pow((t - JAB_HIT_T) / 0.16, 2))) * (1 - crumbleU * 0.5) * pulse;
    b.drawTectonicSlab({
      bx: 6, by: 6,
      ang: -Math.PI * 0.54,
      len: clamp(64 * rise, 5, 70),
      halfW: 13.5,
      topRatio: 0.20,
      topTilt: -0.28,
      seed: S + 13,
      veinGlow: vein,
      shatterU: crumbleU,
      depthDim: 1.04,
      groundSink: true,
      facetCount: 12,
    });
  }

  // 3. Ground-hugging multi-tone swept dust waves billowing left & right on eruption
  const dustAge = t - JAB_ERUPT_T;
  if (dustAge > 0 && dustAge < 0.86) {
    const du = dustAge / 0.86;
    const expand = ease.outCubic(clamp(dustAge / 0.48, 0, 1));
    const life01 = smooth(0, 0.14, du) * (1 - smooth(0.46, 1.0, du)) * endFade;
    if (life01 > 0.04) {
      b.drawDust(-lerp(8, 30, expand), 2, lerp(12, 24, expand), lerp(6, 11, expand), -1, t, S + 43, life01, 0);
      b.drawDust( lerp(10, 32, expand), 3, lerp(12, 23, expand), lerp(6, 10, expand),  1, t, S + 59, life01, 0);
    }
  }

  // 4. Crisp anisotropic golden-amber seismic impact star at spire peak
  const flashEnv = Math.exp(-Math.pow((t - JAB_HIT_T) / 0.075, 2));
  if (flashEnv > 0.06) {
    b.drawSeismicFlash(-2, -46, 26, flashEnv * 0.94, S + 71);
  }

  // 5. Tumbling 3D faceted rock chunks
  for (let i = 0; i < 16; i++) {
    const r = rng(S + 109, i);
    const isCrumble = i >= 10;
    const t0 = isCrumble ? (JAB_CRUMBLE_T + r.range(0.0, 0.14)) : (JAB_ERUPT_T + r.range(0.02, 0.10));
    const age = t - t0;
    const life = r.range(0.44, 0.74);
    if (age <= 0 || age >= life) continue;
    const u = age / life;
    const sx = isCrumble ? r.range(-12, 14) : r.range(-10, 12);
    const sy = isCrumble ? r.range(-48, -10) : r.range(-12, 2);
    const vx = r.range(-56, 56);
    const vy = isCrumble ? r.range(-48, -12) : r.range(-108, -54);
    const x = sx + vx * age;
    const y = sy + vy * age + 148 * age * age;
    const life01 = (1 - smooth(0.58, 1.0, u)) * endFade;
    const rad = r.range(2.2, 5.2);
    const hotRim = clamp((1 - u * 1.4) * (isCrumble ? 0.45 : 0.78), 0, 1);
    b.addChunk(x, y, rad, r.range(0, TAU) + age * r.range(6, 12) * r.sign(), S + 300 + i, life01, hotRim);
  }
  b.flushChunks();

  // 6. Rising golden-amber geomantic mineral sparks
  for (let i = 0; i < 18; i++) {
    const r = rng(S + 193, i);
    const t0 = JAB_ERUPT_T + r.range(0.02, 0.28);
    const age = t - t0;
    const life = r.range(0.40, 0.86);
    if (age <= 0 || age >= life) continue;
    const u = age / life;
    const vx = r.range(-36, 36);
    const vy = r.range(-68, -24);
    const x = r.range(-16, 18) + vx * age * 0.72;
    const y = r.range(-24, 4) + vy * age * 0.72 + 18 * age * age;
    const heat = smooth(0, 0.10, u) * (1 - smooth(0.55, 1.0, u)) * endFade;
    const twinkle = 0.55 + 0.45 * Math.sin(t * r.range(16, 26) + i * 2.9);
    b.drawMineralSpark(x, y, vx, vy, heat, i % 3 === 0, twinkle);
  }
  b.flushAll();
}

// ============================================================================
// 6B. STONE SHELL (key: 'stone-shell-buff') — 1:1 Pure-GPU Tier 1 Ally Carapace (1.85s)
//     & Persistent Looping Aura (key: 'buff-stone-shell', 2.40s seamless loop)
// ============================================================================
const SHELL_DUR = 1.85;
const SHELL_RISE_T = 0.14;
const SHELL_LOCK_T = 0.52;
const SHELL_DISSOLVE_T = 1.32;
const SHELL_END_T = 1.82;
const SHELL_CLIP = [-72, 72, -94, 26];

function getStoneShellLighting(_fx, realT, L) {
  if (realT < 0 || realT >= SHELL_DUR) return null;
  const endFade = 1 - smooth(1.44, SHELL_END_T, realT);
  if (endFade <= 0.01) return null;

  const lockPulse = Math.exp(-Math.pow((realT - SHELL_LOCK_T) / 0.095, 2));
  const startIn = smooth(0.0, 0.16, realT);
  const fl = earthPulse(realT, 71 * 37);

  const skyFlash = clamp(lockPulse * 0.11, 0, 0.11);
  const dimBoost = 0.10 * startIn * endFade;
  const strength = clamp((0.12 + 0.14 * lockPulse) * startIn * endFade, 0, 0.26);

  return {
    dimBoost,
    mood: {
      tint: [0.68, 0.48, 0.18],
      dimBoost,
      side: 'ally',
      x: L.tx,
      y: clamp((L.ty - 24) * (214 / 270), 64, 178),
      radius: 148,
      strength,
      skyFlash,
    },
    floorLights: [
      {
        x: L.tx,
        y: L.ty + 2,
        radius: 0.28,
        r: 1.0,
        g: 0.72,
        b: 0.24,
        power: clamp((0.28 + 0.42 * lockPulse) * startIn * endFade * fl, 0, 0.74),
      },
    ],
    elementLight: {
      x: L.tx,
      y: L.ty - 22,
      radius: 140,
      intensity: clamp((0.36 + 0.44 * lockPulse) * startIn * endFade, 0, 0.85),
      flash: skyFlash * 1.1,
      flicker: fl,
      rimColor: [255, 224, 140],
      coreColor: [238, 168, 48],
      tintColor: [228, 152, 38],
    },
  };
}

function evalStoneShellState(t) {
  const S0 = 71 * 37;
  const endFade = 1 - smooth(1.44, SHELL_END_T, t);
  const pulse = earthPulse(t, S0);
  const lockPulse = Math.exp(-Math.pow((t - SHELL_LOCK_T) / 0.095, 2));
  const riseU = seg(t, SHELL_RISE_T, SHELL_RISE_T + 0.26);
  const riseEnv = ease.outBack(riseU, 0.22);
  const clampIn = ease.outCubic(seg(t, SHELL_RISE_T + 0.10, SHELL_LOCK_T));
  const shatterU = ease.inQuad(seg(t, SHELL_DISSOLVE_T, 1.72));

  // 6 sculpted granite-slate bastion shields orbiting cleanly around ONE hero:
  // Back plates rise tall behind shoulders/cape; front plates stay low-slung knee/hip guards
  // so the hero's face, chest, and weapon stay 100% readable in every frame.
  const plateCount = 6;
  const baseRx = lerp(42, 31, clampIn) - lockPulse * 2.2 + shatterU * 8.0;
  const baseRy = baseRx * 0.34;
  const orbitAng = 0.22 + t * 1.28 + ease.outCubic(seg(t, SHELL_RISE_T, SHELL_LOCK_T)) * 0.52;
  // Restrained vein & edge glow so 8-tone chiseled stone NEVER bleaches into white!
  const vGlow = clamp(
    0.20 + lockPulse * 0.50 + smooth(SHELL_DISSOLVE_T - 0.14, SHELL_DISSOLVE_T + 0.04, t) * 0.24,
    0, 0.72,
  );
  const crushGlow = clamp(lockPulse * 0.34, 0, 0.36);

  const plates = [];
  for (let i = 0; i < plateCount; i++) {
    const isTall = i % 2 === 1;
    const a = (i / plateCount) * TAU + orbitAng;
    const sinA = Math.sin(a);
    const cosA = Math.cos(a);
    const depth01 = (sinA + 1) * 0.5;
    // Perspective foreshortening: plates look fuller facing camera, narrower edge-on at flanks
    const faceFactor = 0.64 + 0.36 * Math.abs(sinA);
    const bx = cosA * baseRx;
    const hoverBase = isTall
      ? lerp(2, 10, ease.outQuad(seg(t, SHELL_RISE_T + 0.04, SHELL_LOCK_T + 0.04)))
      : lerp(0, 4, ease.outQuad(seg(t, SHELL_RISE_T, SHELL_LOCK_T)));
    // Front plates sit lower so hero's chest & head stay completely clear
    const frontDrop = sinA > 0 ? sinA * 5.5 : 0;
    const bob = Math.sin(t * 5.0 + i * 1.15) * 1.2;
    const by = sinA * baseRy - hoverBase + frontDrop + bob;
    const scaleD = lerp(0.84, 1.04, depth01);
    const frontClear = sinA > 0.15 ? lerp(1.0, 0.62, smooth(0.15, 0.85, sinA)) : 1.0;
    const len = (isTall ? 32 : 25) * scaleD * frontClear * riseEnv;
    const hw = (isTall ? 9.6 : 9.0) * scaleD * faceFactor;
    // Subtle inward armored camber
    const tiltAng = -Math.PI * 0.5 - cosA * (sinA < 0 ? 0.16 : 0.22);
    plates.push({ i, isTall, a, sinA, cosA, depth01, bx, by, len, hw, tiltAng, scaleD });
  }
  const sorted = [...plates].sort((a, b) => a.sinA - b.sinA);

  return { S0, endFade, pulse, lockPulse, riseEnv, shatterU, plateCount, plates, sorted, vGlow, crushGlow, baseRx, baseRy };
}

function renderStoneShellBack(ctx, L, t) {
  const g = evalStoneShellState(t);
  if (g.endFade <= 0.01) return;

  const b = new EarthBatch(ctx.st, ctx.passes, L.tx, L.ty, SHELL_CLIP);

  // 1. Subtle Warm Protective Ground Haze (low alpha so rock & hero stay crisp)
  if (t >= 0.02) {
    const hazeK = smooth(0.02, 0.20, t) * (0.040 + 0.075 * g.lockPulse) * (1 - smooth(1.25, 1.78, t)) * g.pulse;
    b.drawDust(0, -2, 48, 15, 0, t, g.S0 + 13, hazeK, 1);
  }

  // 2. Perspective Ancient Earth-Rune Seal + Ground Faults + Lock-In Floor Ring Pulse
  {
    const sealGrow = ease.outCubic(seg(t, 0.0, 0.24));
    const sealFade = smooth(0.0, 0.08, t) * (1 - smooth(1.30, 1.78, t));
    const rx = lerp(12, 35, sealGrow) + g.lockPulse * 4.5;
    b.drawGeomanticSeal(0, 3, rx, rx * 0.34, t * 0.62, clamp((0.56 + 0.34 * g.lockPulse) * sealFade, 0, 0.90));
  }
  // Expanding ground-level rune shockwave on lock (perspective-flat on floor, zero vertical wireframe!)
  if (t >= SHELL_LOCK_T - 0.01 && t < SHELL_LOCK_T + 0.36) {
    const su = seg(t, SHELL_LOCK_T - 0.01, SHELL_LOCK_T + 0.36);
    const sf = smooth(0, 0.08, su) * (1 - smooth(0.32, 1.0, su));
    const rRing = lerp(28, 56, ease.outCubic(su));
    b.drawGeomanticSeal(0, 3, rRing, rRing * 0.34, -su * 0.45, sf * 0.58);
  }
  const cracks = getFaultLines(g.S0 + 29, 6, 14, 34);
  const crackRock = smooth(0.04, 0.16, t) * (1 - smooth(1.18, 1.66, t)) * g.endFade;
  const crackGlow = clamp(smooth(0.04, 0.24, t) * 0.46 + g.lockPulse * 0.44, 0, 0.85) * (1 - smooth(1.05, 1.58, t));
  b.drawFaultLines(cracks, t, crackGlow, crackRock);
  b.flushAll();

  // 3. Back Bastion Carapace Plates (behind hero shoulders & cape!)
  if (g.riseEnv > 0.02 && g.shatterU < 0.99) {
    for (const p of g.sorted) {
      if (p.sinA >= 0) continue;
      b.drawTectonicSlab({
        bx: p.bx,
        by: p.by,
        ang: p.tiltAng,
        len: p.len,
        halfW: p.hw,
        topRatio: p.isTall ? 0.62 : 0.74,
        topTilt: -p.cosA * 0.24,
        seed: g.S0 + 193 + p.i * 47,
        veinGlow: g.vGlow * lerp(0.76, 0.96, p.depth01),
        crushEdge: p.cosA < 0 ? -1 : 1,
        crushGlow: g.crushGlow * 0.65,
        shatterU: g.shatterU,
        depthDim: lerp(0.76, 0.94, p.depth01),
        groundSink: false,
        facetCount: 9,
      });
    }
  }
  b.flushAll();
}

function renderStoneShellFront(ctx, L, t) {
  const g = evalStoneShellState(t);
  if (g.endFade <= 0.01) return;

  const b = new EarthBatch(ctx.st, ctx.passes, L.tx, L.ty, SHELL_CLIP);

  // 1. Eruption & Lock-In Ground Swept Dust Waves (multi-tone painterly rock dust!)
  const dustAge = t - SHELL_RISE_T;
  if (dustAge > 0 && dustAge < 0.72) {
    const du = dustAge / 0.72;
    const expand = ease.outCubic(clamp(dustAge / 0.42, 0, 1));
    const life01 = smooth(0, 0.14, du) * (1 - smooth(0.42, 1.0, du)) * g.endFade;
    if (life01 > 0.04) {
      b.drawDust(-lerp(10, 38, expand), 4, lerp(10, 22, expand), lerp(5, 10, expand), -1, t, g.S0 + 41, life01, 0);
      b.drawDust( lerp(10, 38, expand), 4, lerp(10, 22, expand), lerp(5, 10, expand),  1, t, g.S0 + 53, life01, 0);
    }
  }

  // 2. Front Low-Slung Carapace Shield Plates (clean 8-tone chiseled granite, zero hero obstruction)
  if (g.riseEnv > 0.02 && g.shatterU < 0.99) {
    for (const p of g.sorted) {
      if (p.sinA < 0) continue;
      b.drawTectonicSlab({
        bx: p.bx,
        by: p.by,
        ang: p.tiltAng,
        len: p.len,
        halfW: p.hw,
        topRatio: p.isTall ? 0.64 : 0.76,
        topTilt: -p.cosA * 0.24,
        seed: g.S0 + 193 + p.i * 47,
        veinGlow: g.vGlow * lerp(0.80, 1.0, p.depth01),
        crushEdge: p.cosA < 0 ? -1 : 1,
        crushGlow: g.crushGlow * 0.75,
        shatterU: g.shatterU,
        depthDim: lerp(0.88, 1.00, p.depth01),
        groundSink: false,
        facetCount: 9,
      });
    }
  }

  // 3. Crisp Perimeter Seam-Lock Glints at Plate Interlocks (NO white-out blob & NO wireframe hex!)
  if (g.lockPulse > 0.06) {
    for (let i = 0; i < g.plateCount; i++) {
      const p = g.plates[i];
      if (p.sinA < -0.25) continue;
      const gx = p.bx;
      const gy = p.by - p.len * 0.56;
      if (!b.inClip(gx, gy, 3)) continue;
      b.drawMineralSpark(gx, gy, 0, -24, g.lockPulse * 0.95, true, 1);
      b.addGlow(gx, gy, 7 + 5 * g.lockPulse, EARTH_PAL.glowAmber, 0.24 * g.lockPulse);
    }
    // Restrained waist-low golden lock accent that never washes out the hero's face/armor
    b.drawSeismicFlash(0, -10, 17 * g.lockPulse + 4, g.lockPulse * 0.44, g.S0 + 311);
    b.flushAll();
  }

  // 4. Sculpted Chipped Slate Pebbles (pop on lock-in & tumble softly on dissolution)
  if (t >= SHELL_LOCK_T - 0.02) {
    for (let i = 0; i < 20; i++) {
      const r = rng(g.S0 + 547, i);
      const isDissolve = i >= 9;
      const born = isDissolve ? SHELL_DISSOLVE_T + r.range(-0.02, 0.16) : SHELL_LOCK_T + r.range(0.0, 0.07);
      const life = r.range(0.36, 0.58);
      const age = t - born;
      if (age < 0 || age > life) continue;
      const u = age / life;
      const k = (1 - smooth(0.55, 1.0, u)) * g.endFade;
      if (k <= 0.03) continue;

      const p = g.plates[i % g.plateCount];
      const sx = p.bx + r.range(-7, 7);
      const sy = p.by - r.range(4, Math.max(8, p.len * 0.85));
      const vx = isDissolve ? r.range(-28, 28) : Math.sign(p.bx || r.sign()) * r.range(28, 64);
      const vy = isDissolve ? r.range(-26, -6) : r.range(-66, -24);
      const px = sx + vx * age;
      const floorY = 4 + r.range(0, 12);
      let py = sy + vy * age + 0.5 * 245 * age * age;
      if (py > floorY) {
        const over = py - floorY;
        py = floorY - Math.abs(Math.sin(over * 0.09)) * Math.exp(-over * 0.032) * 8;
      }
      if (!b.inClip(px, py, 3)) continue;
      b.addChunk(px, py, r.range(1.8, 3.8), r.range(0, TAU) + age * 7 * r.sign(), g.S0 + 613 + i * 17, k, isDissolve ? 0.25 : 0.65 * (1 - u));
    }
    b.flushChunks();
  }

  // 5. Rising Golden-Amber Geomantic Mineral Motes
  for (let i = 0; i < 22; i++) {
    const r = rng(g.S0 + 733, i);
    const born = r.range(0.04, 1.18);
    const life = r.range(0.42, 0.82);
    const age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const env = smooth(0, 0.12, u) * (1 - smooth(0.52, 1.0, u)) * g.endFade;
    if (env <= 0.04) continue;
    const a = r.range(0, TAU) + age * 1.4;
    const d = r.range(18, 40);
    const px = Math.cos(a) * d;
    const py = Math.sin(a) * d * 0.34 - age * r.range(34, 70);
    if (!b.inClip(px, py, 3)) continue;
    const tw = 0.45 + 0.55 * Math.pow(0.5 + 0.5 * Math.sin(t * 20 + i * 2.7), 1.5);
    b.drawMineralSpark(px, py, 0, -48, env * 0.88, r.chance(0.40), tw);
  }
  b.flushAll();
}

// Persistent Looping Ally Buff Aura: buff-stone-shell
// Compact Carved Hex-Stone Shield + True 3D Circling Earth Aura (Back + Front, 2.00s seamless loop)
const BUFF_SHELL_DUR = 2.00;
const BUFF_SHELL_CLIP = [-54, 54, -76, 22];

function getBuffStoneShellLighting(_fx, realT, L) {
  const phase = (((realT % BUFF_SHELL_DUR) + BUFF_SHELL_DUR) % BUFF_SHELL_DUR) / BUFF_SHELL_DUR;
  const breath = 0.88 + 0.12 * Math.sin(phase * TAU * 2);
  const sweepU = seg(phase, 0.16, 0.56);
  const sweepSin = (sweepU > 0 && sweepU < 1) ? Math.sin(sweepU * Math.PI) : 0;
  return {
    floorLights: [
      { x: L.tx, y: L.ty + 2, radius: 0.17, r: 1.0, g: 0.72, b: 0.24, power: (0.24 + 0.12 * sweepSin) * breath },
    ],
    elementLight: {
      x: L.tx - 8,
      y: L.ty - 20,
      radius: 82,
      intensity: (0.22 + 0.14 * sweepSin) * breath,
      flash: sweepSin * 0.05,
      flicker: breath,
      rimColor: [255, 224, 140],
      coreColor: [232, 162, 46],
      tintColor: [224, 148, 36],
    },
  };
}

function drawCirclingEarthAuraPass(b, phase, breath, S0, isFrontPass) {
  const pa = phase * TAU;

  // 1. Twin 3D-orbiting warm amber-gold geomantic ribbons circling 360° around the hero
  //    (back half behind hero in renderBack, front half sweeping cleanly in front in renderFront!)
  const rx = 23.5;
  const ry = 7.4;
  for (let arm = 0; arm < 2; arm++) {
    const baseA = pa + arm * Math.PI;
    const span = 1.65; // ~95° sleek comet tail per circling arc
    const steps = 16;
    const baseY = arm === 0 ? -12 : -22;
    for (let k = 0; k < steps; k++) {
      const f0 = k / steps;
      const f1 = (k + 1) / steps;
      const a0 = baseA - f0 * span;
      const a1 = baseA - f1 * span;
      const midSin = Math.sin((a0 + a1) * 0.5);
      if (isFrontPass ? midSin < 0 : midSin >= 0) continue;

      const x0 = Math.cos(a0) * rx;
      const y0 = baseY + Math.sin(a0) * ry + Math.sin(a0 * 2 + pa) * 2.2;
      const x1 = Math.cos(a1) * rx;
      const y1 = baseY + Math.sin(a1) * ry + Math.sin(a1 * 2 + pa) * 2.2;
      if (!b.inClip(x0, y0, 2) || !b.inClip(x1, y1, 2)) continue;

      const headFade = 1 - f0;
      const depthBright = isFrontPass ? 1.0 : 0.72;
      const col = headFade > 0.76 ? EARTH_PAL.E[0] : headFade > 0.36 ? EARTH_PAL.E[1] : EARTH_PAL.E[2];
      b.addLine(x0, y0, x1, y1, col, 0.52 + 0.38 * headFade * depthBright);
      if (k === 0) {
        b.addGlow(x0, y0, 5.2, EARTH_PAL.glowHot, 0.24 * breath * depthBright);
      } else if (k % 4 === 0) {
        b.addGlow(x0, y0, 4.2, EARTH_PAL.glowAmber, 0.14 * headFade * breath * depthBright);
      }
    }
  }
  b.flushLines();
  b.flushGlows();

  // 2. Four tiny sculpted floating stone pebbles circling around the hero in true 3D depth
  for (let i = 0; i < 4; i++) {
    const a = pa + (i / 4) * TAU + 0.55;
    const sinA = Math.sin(a);
    if (isFrontPass ? sinA < 0 : sinA >= 0) continue;
    const radX = i % 2 === 0 ? 24.5 : 21.0;
    const radY = radX * 0.31;
    const px = Math.cos(a) * radX;
    const py = (i % 2 === 0 ? -10 : -23) + sinA * radY + Math.sin(pa * 2 + i * 1.7) * 1.6;
    if (!b.inClip(px, py, 3)) continue;
    const rad = i % 2 === 0 ? 2.4 : 1.9;
    b.addChunk(px, py, rad, a * 2.4 + i, S0 + 97 + i * 29, isFrontPass ? 1.0 : 0.85, 0.38 * breath);
  }
  b.flushChunks();
}

function renderBuffStoneShellBack(ctx, L, t) {
  const D = BUFF_SHELL_DUR;
  const phase = (((t % D) + D) % D) / D;
  const pa = phase * TAU;
  const S0 = ((L.seed ?? 83) | 0) * 41;
  const b = new EarthBatch(ctx.st, ctx.passes, L.tx + (L.fx?.ox ?? 0), L.ty + (L.fx?.oy ?? 0), BUFF_SHELL_CLIP);
  const breath = 0.90 + 0.10 * Math.sin(pa * 2 + 0.4);

  // Perspective rotating carved earth-rune ring at hero's feet (behind hero)
  b.drawGeomanticSeal(0, 2, 22, 7.2, pa * 0.5, 0.40 * breath);
  b.flushAll();

  // Back half of 3D circling Earth aura & orbiting pebbles (passes BEHIND hero)
  drawCirclingEarthAuraPass(b, phase, breath, S0, false);
}

function renderBuffStoneShellFront(ctx, L, t) {
  const D = BUFF_SHELL_DUR;
  const phase = (((t % D) + D) % D) / D;
  const pa = phase * TAU;
  const S0 = ((L.seed ?? 83) | 0) * 41;
  const b = new EarthBatch(ctx.st, ctx.passes, L.tx + (L.fx?.ox ?? 0), L.ty + (L.fx?.oy ?? 0), BUFF_SHELL_CLIP);

  const flip = L.fx?.flip ? -1 : 1;
  const breath = 0.90 + 0.10 * Math.sin(pa * 2 + 0.4);
  const sweepU = seg(phase, 0.16, 0.56);
  const sweepSin = (sweepU > 0 && sweepU < 1) ? Math.sin(sweepU * Math.PI) : 0;
  const sweepPos = lerp(-1.55, 1.55, ease.inOutQuad(sweepU));

  // 1. Front half of 3D circling Earth aura & orbiting pebbles (sweeps IN FRONT of hero)
  drawCirclingEarthAuraPass(b, phase, breath, S0, true);

  // 2. Compact Carved 3D-Beveled Hex-Stone Shield hovering cleanly in front of hero
  const cx = -15 * flip;
  const cy = -21 + Math.sin(pa) * 1.3;
  const rx = 8.4;
  const ry = 11.2;

  b.addGlow(cx, cy, 14 + 3.5 * sweepSin, EARTH_PAL.glowAmber, (0.14 + 0.10 * sweepSin) * breath);
  b.flushGlows();
  b.drawHexStoneShield(cx, cy, rx, ry, phase, breath, sweepPos, sweepSin, S0 + 19);

  // 3. 10 seamless looping warm mineral sparks rising around the circling aura & shield
  for (let i = 0; i < 10; i++) {
    const r = rng(S0 + 179, i);
    const born = r.next() * D;
    const life = r.range(0.78, 1.32);
    const a0 = r.range(0, TAU);
    const rad = r.range(14, 25);
    const x0 = Math.cos(a0) * rad;
    const y0 = 1 + Math.sin(a0) * rad * 0.30;
    const spin = r.range(1.1, 2.0);
    const rise = r.range(24, 46);
    const isCross = r.next() < 0.35;
    const twFreq = Math.round(r.range(2, 4));
    for (let age = (((t - born) % D) + D) % D; age < life; age += D) {
      const u = age / life;
      const a = a0 + u * spin;
      const mx = Math.cos(a) * rad;
      const my = y0 - rise * ease.outQuad(u);
      if (!b.inClip(mx, my, 2)) continue;
      const env = smooth(0.0, 0.18, u) * (1 - smooth(0.60, 1.0, u));
      const tw = 0.55 + 0.45 * Math.sin(u * TAU * twFreq + i);
      b.drawMineralSpark(mx, my, -Math.sin(a) * 18, -28, env * 0.84, isCross, tw);
    }
  }
  b.flushAll();
}

// ============================================================================
// 7..11. 5 Pure-GPU Earth On-Hit Bursts (pure slate/sandstone rock, ZERO red!)
// ============================================================================
const EARTH_HIT_CLIP = [-60, 60, -62, 58];
function renderEarthHitBurst(ctx, L, t, variant) {
  const D = 0.58;
  if (t < 0 || t >= D) return;
  const S0 = ((L.seed ?? 11) | 0) * 31 + variant * 137;
  const b = new EarthBatch(ctx.st, ctx.passes, L.tx, L.ty, EARTH_HIT_CLIP);
  const flash = Math.exp(-Math.pow((t - 0.03) / 0.075, 2));

  // Twin rolling shock-dust plumes
  if (t >= 0.02 && t < 0.52) {
    const du = seg(t, 0.02, 0.52);
    const dk = smooth(0, 0.14, du) * (1 - smooth(0.32, 1.0, du));
    b.drawDust(lerp(-6, -32, ease.outCubic(du)), lerp(6, -2, du), lerp(10, 22, ease.outQuad(du)), lerp(8, 14, du), -1, t, S0 + 17, dk, 0);
    b.drawDust(lerp(6, 32, ease.outCubic(du)), lerp(6, -2, du), lerp(10, 22, ease.outQuad(du)), lerp(8, 14, du), 1, t, S0 + 31, dk, 0);
  }

  // Crisp shock-shear lines & rune fracture ring
  if (t < 0.26) {
    const su = seg(t, 0.0, 0.26);
    const nLines = variant === 2 || variant === 3 ? 12 : 9;
    for (let i = 0; i < nLines; i++) {
      const r = rng(S0 + 71, i);
      const a = (i / nLines) * TAU + r.range(-0.18, 0.18);
      const r1 = lerp(8, r.range(32, 50), ease.outCubic(su));
      const r0 = Math.max(0, r1 - lerp(15, 4, su));
      b.addLine(Math.cos(a) * r0, Math.sin(a) * r0 * 0.85, Math.cos(a) * r1, Math.sin(a) * r1 * 0.85, su < 0.45 ? EARTH_PAL.E[1] : EARTH_PAL.S[5], 0.56);
    }
    if (variant === 3) {
      b.drawGeomanticSeal(0, 0, lerp(12, 34, ease.outCubic(su)), lerp(10, 26, ease.outCubic(su)), t * 2.2, (1 - su) * 0.88);
    }
    b.flushLines();
  }

  // 14 Pure sculpted slate/sandstone rock chunks blasting outward (ZERO red tint!)
  const chunkCount = variant === 4 ? 18 : 14;
  for (let i = 0; i < chunkCount; i++) {
    const r = rng(S0 + 131, i);
    const life = r.range(0.36, 0.56);
    if (t > life) continue;
    const lu = t / life;
    const k = 1 - smooth(0.58, 1.0, lu);
    const a = (i / chunkCount) * TAU + r.range(-0.24, 0.24);
    const spd = r.range(46, 126);
    const px = Math.cos(a) * spd * t * (1 - 0.22 * lu);
    const py = Math.sin(a) * spd * t * 0.85 - 24 * t + 0.5 * 240 * t * t;
    if (px < EARTH_HIT_CLIP[0] + 4 || px > EARTH_HIT_CLIP[1] - 4 || py < EARTH_HIT_CLIP[2] + 4 || py > EARTH_HIT_CLIP[3] - 4) continue;
    const rad = i % 3 === 0 ? r.range(4.2, 6.6) : r.range(2.2, 4.0);
    b.addChunk(px, py, rad, a + t * r.sign() * r.range(6, 14), S0 + 211 + i * 19, k, clamp(1 - lu * 2.4, 0, 0.70));
  }
  b.flushChunks();

  // Pale mineral-gold sparks & compact impact star
  for (let i = 0; i < 14; i++) {
    const r = rng(S0 + 349, i);
    const life = r.range(0.24, 0.48);
    if (t > life) continue;
    const lu = t / life;
    const a = r.range(0, TAU);
    const spd = r.range(66, 150);
    const drag = 3.2;
    const tr = (1 - Math.exp(-t * drag)) / drag;
    const px = Math.cos(a) * spd * tr;
    const py = Math.sin(a) * spd * tr + 28 * t * t;
    b.drawMineralSpark(px, py, Math.cos(a) * spd * Math.exp(-t * drag), Math.sin(a) * spd * Math.exp(-t * drag), 1 - lu, i % 3 === 0, 1);
  }
  if (flash > 0.08) {
    b.drawSeismicFlash(0, 0, 34 * flash + 8, flash, S0 + 503);
  }
  b.flushAll();
}

// ============================================================================
// Registration
// ============================================================================
export function registerEarthHybridVfx(registerHybridVfx) {
  registerHybridVfx.warmup?.('earthSlab', EARTH_SHADERS.boxVS, EARTH_SHADERS.slabFS, { back: true, front: true });
  registerHybridVfx.warmup?.('earthBoulder', EARTH_SHADERS.boxVS, EARTH_SHADERS.boulderFS, { back: true, front: true });
  registerHybridVfx.warmup?.('earthChunk', EARTH_SHADERS.chunkVS, EARTH_SHADERS.chunkFS, { back: true, front: true });
  registerHybridVfx.warmup?.('earthDust', EARTH_SHADERS.boxVS, EARTH_SHADERS.dustFS, { back: true, front: true });
  registerHybridVfx.warmup?.('earthLine', EARTH_SHADERS.lineVS, EARTH_SHADERS.lineFS, { back: true, front: true });
  registerHybridVfx.warmup?.('earthGlow', EARTH_SHADERS.glowVS, EARTH_SHADERS.glowFS, { back: true, front: true });
  registerHybridVfx.warmup?.('earthHexShield', EARTH_SHADERS.boxVS, EARTH_SHADERS.hexShieldFS, { back: false, front: true });
  const sharedBloom = {
    pureGpu: true,
    // High brightThresh (1.55) keeps all inverse-ACES stone colors crisp with ZERO haze,
    // while glowing geomantic cracks/sparks/flashes (HDR 1.62..2.35) feed clean golden bloom!
    bloomWide: 0.48,
    bloomTight: 0.22,
    backBloomWide: 0.42,
    backBloomTight: 0.16,
    brightThresh: 1.55,
    brightKnee: 0.35,
    resolveLayout: resolveEarthLayout,
  };

  registerHybridVfx('gaia-cleave', {
    name: 'Gaia Cleave',
    duration: GAIA_DUR,
    side: 'enemy',
    ...sharedBloom,
    getLighting: getGaiaCleaveLighting,
    renderBack: renderGaiaCleaveBack,
    renderFront: renderGaiaCleaveFront,
  });

  registerHybridVfx('meteor-crag', {
    name: 'Meteor Crag',
    duration: METEOR_DUR,
    side: 'enemy',
    ...sharedBloom,
    getLighting: getMeteorCragLighting,
    renderBack: renderMeteorCragBack,
    renderFront: renderMeteorCragFront,
  });

  registerHybridVfx('seismic-fissure', {
    name: 'Seismic Fissure',
    duration: FISSURE_DUR,
    side: 'enemy',
    ...sharedBloom,
    getLighting: getSeismicFissureLighting,
    renderBack: renderSeismicFissureBack,
    renderFront: renderSeismicFissureFront,
  });

  registerHybridVfx('monolith-impale', {
    name: 'Monolith Impale',
    duration: IMPALE_DUR,
    side: 'enemy',
    ...sharedBloom,
    getLighting: getMonolithImpaleLighting,
    renderBack: renderMonolithImpaleBack,
    renderFront: renderMonolithImpaleFront,
  });

  registerHybridVfx('bedrock-bastion', {
    name: 'Bedrock Bastion',
    duration: BASTION_DUR,
    side: 'ally',
    ...sharedBloom,
    getLighting: getBedrockBastionLighting,
    renderBack: renderBedrockBastionBack,
    renderFront: renderBedrockBastionFront,
  });

  registerHybridVfx('stone-jab-spike', {
    name: 'Stone Jab',
    duration: JAB_DUR,
    side: 'enemy',
    ...sharedBloom,
    getLighting: getStoneJabLighting,
    renderBack: renderStoneJabBack,
    renderFront: renderStoneJabFront,
  });

  registerHybridVfx('stone-shell-buff', {
    name: 'Stone Shell',
    duration: SHELL_DUR,
    side: 'ally',
    ...sharedBloom,
    bloomWide: 0.56,
    bloomTight: 0.28,
    backBloomWide: 0.48,
    backBloomTight: 0.22,
    getLighting: getStoneShellLighting,
    renderBack: renderStoneShellBack,
    renderFront: renderStoneShellFront,
  });

  registerHybridVfx('buff-stone-shell', {
    name: 'Stone Shell Ward',
    duration: BUFF_SHELL_DUR,
    side: 'ally',
    ...sharedBloom,
    bloomWide: 0.52,
    bloomTight: 0.26,
    backBloomWide: 0.42,
    backBloomTight: 0.18,
    getLighting: getBuffStoneShellLighting,
    renderBack: renderBuffStoneShellBack,
    renderFront: renderBuffStoneShellFront,
  });

  const earthHits = [
    ['hit-rock-slam', 'CK Hit Rock Slam', 0],
    ['hit-shatter-burst', 'CK Hit Shatter Burst', 1],
    ['hit-quake-cleave', 'CK Hit Quake Cleave', 2],
    ['hit-rune-fracture', 'CK Hit Rune Fracture', 3],
    ['hit-rubble-crush', 'CK Hit Rubble Crush', 4],
  ];
  for (const [id, name, variant] of earthHits) {
    registerHybridVfx(id, {
      name,
      duration: 0.62,
      side: 'enemy',
      ...sharedBloom,
      renderFront: (ctx, L, t) => renderEarthHitBurst(ctx, L, t, variant),
    });
  }
}
