// Bespoke Anti-Template Fire Hybrid VFX for Chronicle Keeper & Studio
// 6-layer HD-2D chiaroscuro fire: twilight mood -> tilted ground seal & magma fissures
// -> billowing dark charcoal smoke -> directional molten rim-lighting -> 240fps sculpted PixelFX
// ribbons & spinning fire-feathers (HDR Dual Kawase bloom) -> anamorphic cross-flares & heat rings.

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeInOutQuad = (t) => {
  const u = clamp(t, 0, 1);
  return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// 5-tone chiaroscuro flame ramps (no black outlines, solid o.a = 1)
const FIRE_TONGUE_PAL = ['#580a12', '#b21c10', '#ee5012', '#ffb01c', '#fff4b0'];
const FIRE_HOT_PAL = ['#680e12', '#c82410', '#f46214', '#ffc82c', '#fff9d8'];
const FIRE_FEATHER_PAL = ['#7a1210', '#d83814', '#ff9e24', '#fff4b0'];
const FIRE_EMBER_COOL_PAL = ['#4a0c10', '#961e12', '#e44e14', '#ffb01c'];

// Clear outer 1px border of 480x270 PixelFX frame so HDR bloom never bleeds an edge seam
function clearOuterBorder(frame) {
  const { w, h, color, light } = frame;
  for (let x = 0; x < w; x++) {
    color[x] = 0;
    light[x] = 0;
    const bot = (h - 1) * w + x;
    color[bot] = 0;
    light[bot] = 0;
  }
  for (let y = 1; y < h - 1; y++) {
    const left = y * w;
    const right = left + (w - 1);
    color[left] = 0;
    light[left] = 0;
    color[right] = 0;
    light[right] = 0;
  }
}

function drawSafeSparkNeedle(p, colInt, x0, y0, x1, y1, lightColInt = null, glowStr = 0.38) {
  const cx0 = clamp(x0, 2, 477), cy0 = clamp(y0, 2, 267);
  const cx1 = clamp(x1, 2, 477), cy1 = clamp(y1, 2, 267);
  p.line(cx0, cy0, cx1, cy1, colInt, 1);
  if (lightColInt && glowStr > 0.01) {
    p.glowLine(cx0, cy0, cx1, cy1, 2.4, lightColInt, glowStr);
  }
}

function resolveFireLayout(fx, cam = null) {
  const panX = Math.round(cam?.panX ?? 0);
  const panY = Math.round(cam?.panY ?? 0);
  const rawAnchors = fx?.anchors?.length ? fx.anchors : [{ x: fx?.x ?? 120, y: fx?.y ?? 202, midY: 24, boss: false }];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let sumX = 0, sumY = 0, sumCY = 0;
  const anchors = rawAnchors.map((a) => {
    const ax = a.x - panX;
    const ay = a.y - panY;
    const midY = a.midY ?? 24;
    const cy = ay - midY;
    if (ax < minX) minX = ax;
    if (ax > maxX) maxX = ax;
    if (ay < minY) minY = ay;
    if (ay > maxY) maxY = ay;
    sumX += ax;
    sumY += ay;
    sumCY += cy;
    return {
      ...a,
      x: ax,
      y: ay,
      cy,
      x2: ax * 2,
      y2: ay * 2,
      midY2: cy * 2,
    };
  });
  const n = anchors.length;
  const tx = sumX / n;
  const ty = sumY / n;
  const tcY = sumCY / n;
  const sx = (fx?.caster?.x ?? 340) - panX;
  const sy = (fx?.caster?.y ?? 204) - panY;

  // High right-center sky summon origin for Phoenix Sweep (safely inside 480x270)
  const skyX = clamp(Math.max(tx + 54, maxX + 36), 130, 312);
  const skyY = clamp(tcY - 76, 48, 86);
  const diveX = clamp(Math.max(tx + 24, maxX + 8), 84, 240);
  const diveY = clamp(ty - 14, 150, 224);
  const finX = clamp(Math.min(tx - 24, minX - 8), 44, 150);

  return {
    anchors,
    minX, maxX, minY, maxY,
    tx, ty, tcY,
    tx2: tx * 2, ty2: ty * 2, tcY2: tcY * 2,
    sx, sy, sx2: sx * 2, sy2: sy * 2,
    skyX, skyY, diveX, diveY, finX,
    cam,
    seed: fx?.seed ?? 1,
    fx,
  };
}

// ============================================================================
// 1. FIREBALL (key: 'ember-snap') — "Molten Swirling Fireball & Brazier Cinder Dust" (2.38s)
//    Authored directly for Octopath II x Citadel Brazier fire craft (ZERO smoke / ZERO vector spokes):
//      Beat 1 (0.00-0.66s): Rich swirling arcane ignition from 0px -> 7.8px + anticipation pullback
//      Beat 2 (0.66-0.90s): Dead-straight level fireball flight with buoyant tearing flame wake (arcH = 0)
//      Beat 3 (0.885-1.68s): Kinetic squash-slam -> sustained roaring molten fire vortex -> hollow-out licks
//      Beat 4 (0.89-2.38s): Lush luminous brazier-speed 1px cinder dust (136 motes) + radiant HDR bloom
// ============================================================================
const FIREBALL_DUR = 2.38;
const FIREBALL_CAST_END = 0.66;
const FIREBALL_IMPACT_T = 0.90;

// 6-tone molten Citadel Brazier x Octopath II fire ramp (rich fiery orange-red body, tight hot core, ZERO smoke)
const EMBER_FIRE_HEX = {
  core: '#fffef8',
  cream: '#fff2b0',
  gold: '#ffc93c',
  amber: '#ff6e12',
  orange: '#dc2e0a',
  crimson: '#981208',
  sparkHot: '#fffef8',
  sparkGold: '#ffc93c',
  sparkOrange: '#ff6e12',
  sparkDeep: '#981208',
};

const EMBER_LUT_N = 4096;
const EMBER_LUT_MASK = EMBER_LUT_N - 1;
const EMBER_LUT_K = EMBER_LUT_N / (Math.PI * 2);
const EMBER_LUT_BIAS = 67108864;
const EMBER_SIN_LUT = new Float32Array(EMBER_LUT_N);
for (let i = 0; i < EMBER_LUT_N; i++) EMBER_SIN_LUT[i] = Math.sin((i / EMBER_LUT_N) * Math.PI * 2);
const fsin = (x) => EMBER_SIN_LUT[((x * EMBER_LUT_K + EMBER_LUT_BIAS) | 0) & EMBER_LUT_MASK];
const fcos = (x) => EMBER_SIN_LUT[((x * EMBER_LUT_K + 1024 + EMBER_LUT_BIAS) | 0) & EMBER_LUT_MASK];

const EMBER_GLOW_LUT = new Float32Array(257);
for (let i = 0; i <= 256; i++) {
  const f = 1 - Math.sqrt(i / 256);
  EMBER_GLOW_LUT[i] = f * f;
}

const EMBER_ATTEN_LUT = new Float32Array(30);
for (let i = 0; i < 30; i++) EMBER_ATTEN_LUT[i] = smoothstep(0, 14, i * 0.5);

let _emberLut = null;
function getEmberLut(PIXELFX_CORE) {
  if (_emberLut) return _emberLut;
  const { hex } = PIXELFX_CORE;
  _emberLut = {
    core: hex(EMBER_FIRE_HEX.core),
    cream: hex(EMBER_FIRE_HEX.cream),
    gold: hex(EMBER_FIRE_HEX.gold),
    amber: hex(EMBER_FIRE_HEX.amber),
    orange: hex(EMBER_FIRE_HEX.orange),
    crimson: hex(EMBER_FIRE_HEX.crimson),
    sparkHot: hex(EMBER_FIRE_HEX.sparkHot),
    sparkGold: hex(EMBER_FIRE_HEX.sparkGold),
    sparkOrange: hex(EMBER_FIRE_HEX.sparkOrange),
    sparkDeep: hex(EMBER_FIRE_HEX.sparkDeep),
  };
  return _emberLut;
}

function evalFireballEnvelope(t) {
  const castEnv = smoothstep(0.00, 0.22, t) * (1 - smoothstep(0.64, 0.68, t));
  const flightEnv = smoothstep(0.64, 0.68, t) * (1 - smoothstep(0.89, 0.92, t));
  const impactFlash = (t < 0.885 || t > 1.18) ? 0
    : t <= 0.912 ? smoothstep(0.885, 0.912, t)
    : Math.pow(1 - smoothstep(0.912, 1.18, t), 1.55);
  const crownEnv = smoothstep(0.885, 0.93, t) * (1 - smoothstep(1.38, 1.68, t));
  const emberEnv = smoothstep(1.10, 1.35, t) * (1 - smoothstep(1.88, 2.36, t));
  return { castEnv, flightEnv, impactFlash, crownEnv, emberEnv };
}

function evalFireballPos(L, realT) {
  const launchX = L.sx - 18;
  const launchY = L.sy - 20;
  const impactX = L.tx;
  const impactY = L.tcY - 4;
  const dx = impactX - launchX;
  const dy = impactY - launchY;
  const fullDist = Math.hypot(dx, dy);
  const inv = 1 / (fullDist || 1);
  const dirX = dx * inv;
  const dirY = dy * inv;

  if (realT < FIREBALL_CAST_END) {
    // Organic anticipation pullback right before release (0.56-0.66s)
    const pull = realT > 0.56 ? Math.sin(clamp((realT - 0.56) / 0.10, 0, 1) * Math.PI) * 2.6 : 0;
    const x = launchX - dirX * pull;
    const y = launchY - dirY * pull;
    return { x, y, dirX, dirY, u: 0, distTraveled: 0, phase: 'cast', launchX, launchY, impactX, impactY };
  }
  if (realT < FIREBALL_IMPACT_T) {
    const u = clamp((realT - FIREBALL_CAST_END) / (FIREBALL_IMPACT_T - FIREBALL_CAST_END), 0, 1);
    // Dead-straight level shot (arcH = 0) with snappy ease-in acceleration
    const uMove = Math.pow(u, 1.36);
    const x = lerp(launchX, impactX, uMove);
    const y = lerp(launchY, impactY, uMove);
    const distTraveled = Math.hypot(x - launchX, y - launchY);
    return { x, y, dirX, dirY, u, distTraveled, phase: 'flight', launchX, launchY, impactX, impactY };
  }
  // Smooth kinetic carry-through into target torso (0.90-0.935s)
  const carry = clamp((realT - FIREBALL_IMPACT_T) / 0.035, 0, 1);
  const x = impactX + dirX * (carry * 2.2);
  const y = impactY + dirY * (carry * 2.2);
  return { x, y, dirX, dirY, u: 1, distTraveled: fullDist, phase: 'impact', launchX, launchY, impactX, impactY };
}

function getEmberSnapLighting(_fx, realT, L) {
  if (realT < 0 || realT >= FIREBALL_DUR) return null;
  const { castEnv, flightEnv, impactFlash, crownEnv, emberEnv } = evalFireballEnvelope(realT);
  const pos = evalFireballPos(L, realT);

  const startIn = smoothstep(0.00, 0.22, realT);
  const endOut = 1 - smoothstep(1.88, 2.36, realT);
  const skyFlashRaw = (realT < 0.885 || realT > 1.00) ? 0
    : realT <= 0.908 ? smoothstep(0.885, 0.908, realT)
    : Math.pow(1 - smoothstep(0.908, 1.00, realT), 1.80);
  const skyFlash = clamp(skyFlashRaw * 0.25, 0, 0.25);

  const dimBoost = 0.30 * startIn * endOut;
  const strength = clamp((0.22 * castEnv + 0.30 * flightEnv + 0.40 * impactFlash + 0.32 * crownEnv + 0.16 * emberEnv) * startIn * endOut, 0, 0.40);

  const flicker = 0.92 + 0.05 * fsin(realT * 24.0 + L.seed * 1.7) + 0.03 * fcos(realT * 36.0 - L.seed * 1.3);
  const intensity = clamp(castEnv * 0.82 + flightEnv * 1.04 + impactFlash * 1.38 + crownEnv * 0.96 + emberEnv * 0.42, 0, 1.38);

  const floorLights = [];
  const flFlick = 0.92 + 0.08 * fsin(realT * 18.0 + L.seed * 2.1);
  if (castEnv > 0.02 && realT < 0.68) {
    floorLights.push({
      x: pos.launchX,
      y: L.sy + 2,
      radius: 0.17,
      r: 1.0,
      g: 0.32,
      b: 0.02,
      power: clamp(castEnv * 0.44 * flFlick, 0, 0.44),
    });
  }
  if (flightEnv > 0.02) {
    floorLights.push({
      x: pos.x,
      y: lerp(L.sy, L.ty, pos.u) + 2,
      radius: 0.19,
      r: 1.0,
      g: 0.32,
      b: 0.02,
      power: clamp(flightEnv * 0.64 * flFlick, 0, 0.64),
    });
  }
  if (impactFlash > 0.02 || crownEnv > 0.02 || emberEnv > 0.02) {
    floorLights.push({
      x: L.tx,
      y: L.ty + 2,
      radius: 0.26,
      r: 1.0,
      g: 0.32,
      b: 0.02,
      power: clamp((impactFlash * 0.86 + crownEnv * 0.64 + emberEnv * 0.30) * endOut * flFlick, 0, 0.86),
    });
  }

  return {
    dimBoost,
    mood: {
      tint: [0.60, 0.19, 0.03],
      dimBoost,
      side: 'enemy',
      x: pos.x,
      y: clamp(pos.y * (214 / 270), 64, 165),
      radius: 138,
      strength,
      skyFlash,
    },
    floorLights,
    elementLight: {
      x: pos.x,
      y: pos.y,
      radius: 155,
      intensity,
      flash: skyFlash * 1.25,
      flicker,
      rimColor: [255, 200, 88],
      coreColor: [255, 112, 18],
      tintColor: [255, 122, 24],
    },
  };
}

function setEmberPx(frame, x, y, col, emitCol = 0, emitK = 0) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 2 || ix > 477 || iy < 2 || iy > 267) return;
  const idx = iy * 480 + ix;
  frame.color[idx] = col;
  if (emitCol && emitK > 0.004) {
    const er = Math.min(255, ((emitCol & 255) * emitK) | 0);
    const eg = Math.min(255, (((emitCol >>> 8) & 255) * emitK) | 0);
    const eb = Math.min(255, (((emitCol >>> 16) & 255) * emitK) | 0);
    frame.light[idx] = -16777216 | (eb << 16) | (eg << 8) | er;
  } else {
    frame.light[idx] = 0;
  }
}

function drawEmberPxLine(frame, x0, y0, x1, y1, col, emitCol = 0, emitK = 0) {
  let sx = Math.round(x0);
  let sy = Math.round(y0);
  const ex = Math.round(x1);
  const ey = Math.round(y1);
  const dx = Math.abs(ex - sx);
  const dy = -Math.abs(ey - sy);
  const stepx = sx < ex ? 1 : -1;
  const stepy = sy < ey ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    setEmberPx(frame, sx, sy, col, emitCol, emitK);
    if (sx === ex && sy === ey) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; sx += stepx; }
    if (e2 <= dx) { err += dx; sy += stepy; }
  }
}

function addEmberGlow(frame, cx, cy, r, c, k, skipOpaque = false) {
  if (r < 1 || k <= 0.004) return;
  const x0 = Math.max(2, Math.floor(cx - r));
  const x1 = Math.min(477, Math.ceil(cx + r));
  const y0 = Math.max(2, Math.floor(cy - r));
  const y1 = Math.min(267, Math.ceil(cy + r));
  if (x1 < x0 || y1 < y0) return;

  const invR = 1 / r;
  const cr = c & 255;
  const cg = (c >>> 8) & 255;
  const cb = (c >>> 16) & 255;
  const L = frame.light;
  const C = frame.color;

  for (let sy = y0; sy <= y1; sy++) {
    const dy = (sy + 0.5 - cy) * invR;
    const dy2 = dy * dy;
    const iy = Math.min(sy - 1.5, 268.5 - sy);
    if (iy <= 0) continue;
    const my = iy >= 14 ? 1 : EMBER_ATTEN_LUT[(iy * 2 + 0.5) | 0];
    const rowOff = sy * 480;
    for (let sx = x0; sx <= x1; sx++) {
      const idx = rowOff + sx;
      if (skipOpaque && C[idx] !== 0) continue;
      const dx = (sx + 0.5 - cx) * invR;
      const d2 = dx * dx + dy2;
      if (d2 >= 1) continue;
      let kk = EMBER_GLOW_LUT[(d2 * 256) | 0] * k * my;
      const ix = Math.min(sx - 1.5, 478.5 - sx);
      if (ix <= 0) continue;
      if (ix < 14) kk *= EMBER_ATTEN_LUT[(ix * 2 + 0.5) | 0];
      if (kk <= 0.004) continue;
      const d = L[idx];
      const lr = Math.min(255, (d & 255) + cr * kk) | 0;
      const lg = Math.min(255, ((d >>> 8) & 255) + cg * kk) | 0;
      const lb = Math.min(255, ((d >>> 16) & 255) + cb * kk) | 0;
      L[idx] = -16777216 | (lb << 16) | (lg << 8) | lr;
    }
  }
}

function addEmberGlowLine(frame, ax, ay, bx, by, r, c, k, skipOpaque = false) {
  if (r < 1 || k <= 0.004) return;
  const dx = bx - ax;
  const dy = by - ay;
  const L2 = dx * dx + dy * dy || 1e-9;
  const invL2 = 1 / L2;
  const invR2 = 1 / (r * r);
  const x0 = Math.max(2, Math.floor(Math.min(ax, bx) - r));
  const x1 = Math.min(477, Math.ceil(Math.max(ax, bx) + r));
  const y0 = Math.max(2, Math.floor(Math.min(ay, by) - r));
  const y1 = Math.min(267, Math.ceil(Math.max(ay, by) + r));
  if (x1 < x0 || y1 < y0) return;

  const cr = c & 255;
  const cg = (c >>> 8) & 255;
  const cb = (c >>> 16) & 255;
  const L = frame.light;
  const C = frame.color;

  for (let sy = y0; sy <= y1; sy++) {
    const py = sy + 0.5;
    const pay = (py - ay) * dy;
    const iy = Math.min(sy - 1.5, 268.5 - sy);
    if (iy <= 0) continue;
    const my = iy >= 14 ? 1 : EMBER_ATTEN_LUT[(iy * 2 + 0.5) | 0];
    const rowOff = sy * 480;
    for (let sx = x0; sx <= x1; sx++) {
      const idx = rowOff + sx;
      if (skipOpaque && C[idx] !== 0) continue;
      const px = sx + 0.5;
      let u = ((px - ax) * dx + pay) * invL2;
      if (u < 0) u = 0;
      else if (u > 1) u = 1;
      const ex = ax + dx * u - px;
      const ey = ay + dy * u - py;
      const d2Norm = (ex * ex + ey * ey) * invR2;
      if (d2Norm >= 1) continue;
      let kk = EMBER_GLOW_LUT[(d2Norm * 256) | 0] * k * my;
      const ix = Math.min(sx - 1.5, 478.5 - sx);
      if (ix <= 0) continue;
      if (ix < 14) kk *= EMBER_ATTEN_LUT[(ix * 2 + 0.5) | 0];
      if (kk <= 0.004) continue;
      const d = L[idx];
      const lr = Math.min(255, (d & 255) + cr * kk) | 0;
      const lg = Math.min(255, ((d >>> 8) & 255) + cg * kk) | 0;
      const lb = Math.min(255, ((d >>> 16) & 255) + cb * kk) | 0;
      L[idx] = -16777216 | (lb << 16) | (lg << 8) | lr;
    }
  }
}

function sparkCoolColor(lut, cool) {
  if (cool < 0.24) return lut.sparkHot;
  if (cool < 0.54) return lut.sparkGold;
  if (cool < 0.82) return lut.sparkOrange;
  return lut.sparkDeep;
}

function drawEmberSparkStreak(frame, lut, hx, hy, ux, uy, lenPx, cool, tw, eCol, glowK) {
  const steps = Math.max(2, Math.round(lenPx));
  const invSteps = 1 / steps;
  const twBias = cool - tw * 0.14;
  for (let s = 0; s <= steps; s++) {
    const f = s * invSteps;
    const localCool = clamp(twBias + f * 0.58, 0, 1);
    const col = sparkCoolColor(lut, localCool);
    const k = glowK * (1 - f * 0.65);
    setEmberPx(frame, hx - ux * s, hy - uy * s, col, eCol, k);
  }
}

// Reusable arrays for jagged S-curving flame tongues (flame-pillar.js craft)
const EMBER_TONGUE_X = new Float32Array(17);
const EMBER_TONGUE_Y = new Float32Array(17);
const EMBER_TONGUE_HW = new Float32Array(17);
const EMBER_TONGUE_F = new Float32Array(17);

function drawJaggedFlameTongue(frame, lut, steps, showCream, emitScale = 1.0) {
  if (steps < 1) return;

  let minX = 480, maxX = -1, minY = 270, maxY = -1;
  let maxHw = 0;
  for (let s = 0; s <= steps; s++) {
    const x = EMBER_TONGUE_X[s];
    const y = EMBER_TONGUE_Y[s];
    const hw = EMBER_TONGUE_HW[s];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    if (hw > maxHw) maxHw = hw;
  }

  const pad = Math.ceil(maxHw + 2);
  const sx0 = Math.max(2, Math.floor(minX - pad));
  const sx1 = Math.min(477, Math.ceil(maxX + pad));
  const sy0 = Math.max(2, Math.floor(minY - pad));
  const sy1 = Math.min(267, Math.ceil(maxY + pad));
  if (sx1 < sx0 || sy1 < sy0) return;

  const C = frame.color;
  const L = frame.light;
  const ar = lut.amber & 255, ag = (lut.amber >>> 8) & 255, ab = (lut.amber >>> 16) & 255;
  const or = lut.orange & 255, og = (lut.orange >>> 8) & 255, ob = (lut.orange >>> 16) & 255;

  for (let sy = sy0; sy <= sy1; sy++) {
    const py = sy + 0.5;
    const rowOff = sy * 480;
    for (let sx = sx0; sx <= sx1; sx++) {
      const px = sx + 0.5;
      let bestQ = 99.0;
      let bestF = 1.0;

      for (let s = 0; s < steps; s++) {
        const x0 = EMBER_TONGUE_X[s];
        const y0 = EMBER_TONGUE_Y[s];
        const x1 = EMBER_TONGUE_X[s + 1];
        const y1 = EMBER_TONGUE_Y[s + 1];
        const dx = x1 - x0;
        const dy = y1 - y0;
        const len2 = dx * dx + dy * dy;
        let tSeg = 0;
        if (len2 > 1e-5) {
          tSeg = ((px - x0) * dx + (py - y0) * dy) / len2;
          if (tSeg < 0) tSeg = 0;
          else if (tSeg > 1) tSeg = 1;
        }
        const hwSeg = EMBER_TONGUE_HW[s] + (EMBER_TONGUE_HW[s + 1] - EMBER_TONGUE_HW[s]) * tSeg;
        if (hwSeg < 0.30) continue;
        const cx = x0 + dx * tSeg;
        const cy = y0 + dy * tSeg;
        const ddx = px - cx;
        const ddy = py - cy;
        const d2 = ddx * ddx + ddy * ddy;
        const qBound = hwSeg * 1.18;
        if (d2 > qBound * qBound) continue;
        const q = Math.sqrt(d2) / hwSeg;
        if (q < bestQ) {
          bestQ = q;
          bestF = EMBER_TONGUE_F[s] + (EMBER_TONGUE_F[s + 1] - EMBER_TONGUE_F[s]) * tSeg;
        }
      }

      if (bestQ > 1.14 || bestF > 0.98) continue;
      const edgeWobble = 0.12 * fsin(px * 0.92 + py * 0.74) * (0.35 + 0.65 * bestF);
      const qEff = bestQ + edgeWobble;
      if (qEff > 1.0) continue;

      let col, lr, lg, lb, lk;
      if (showCream && qEff <= 0.22 && bestF <= 0.36) {
        col = lut.cream; lr = ar; lg = ag; lb = ab; lk = 0.28 * emitScale;
      } else if (qEff <= 0.40 && bestF <= 0.56) {
        col = lut.gold; lr = ar; lg = ag; lb = ab; lk = 0.24 * emitScale;
      } else if (qEff <= 0.60 && bestF <= 0.76) {
        col = lut.amber; lr = or; lg = og; lb = ob; lk = 0.19 * emitScale;
      } else if (qEff <= 0.80 && bestF <= 0.90) {
        col = lut.orange; lr = or; lg = og; lb = ob; lk = 0.13 * emitScale;
      } else {
        col = lut.crimson; lr = or; lg = og; lb = ob; lk = 0.07 * emitScale;
      }

      const idx = rowOff + sx;
      C[idx] = col;
      if (lk > 0.004) {
        L[idx] = -16777216 | (((Math.min(255, lb * lk)) | 0) << 16) | (((Math.min(255, lg * lk)) | 0) << 8) | ((Math.min(255, lr * lk)) | 0);
      }
    }
  }
}

// Beat 1 & 2 (0.00-0.935s): Neon-Authored Swirling Molten Fireball (Rich Forming -> Buoyant Tearing Wake -> Kinetic Squash)
function drawUnifiedFireball(frame, lut, pos, realT, seed, isBack) {
  const { x: bx, y: by, dirX, dirY, distTraveled } = pos;
  const glowIn = smoothstep(0.00, 0.16, realT);
  const orbFade = realT < (FIREBALL_IMPACT_T - 0.01) ? 1.0 : 1.0 - smoothstep(FIREBALL_IMPACT_T - 0.01, FIREBALL_IMPACT_T + 0.035, realT);
  if (glowIn <= 0.01 || orbFade <= 0.01) return;

  const orbU = clamp((realT - 0.08) / 0.48, 0, 1);
  const castPulse = realT >= 0.46 && realT < FIREBALL_CAST_END
    ? 0.35 * fsin((realT - 0.46) * 20.0)
    : 0;
  const castR = realT < 0.08 ? 0 : lerp(0.5, isBack ? 7.0 : 7.8, easeOutCubic(orbU)) + castPulse;
  const flightR = lerp(isBack ? 7.0 : 7.8, isBack ? 7.5 : 8.5, smoothstep(FIREBALL_CAST_END, FIREBALL_CAST_END + 0.08, realT));
  const headR = realT < FIREBALL_CAST_END ? castR : flightR;

  // Kinetic impact squash right as it hits target (0.885-0.93s)
  const sqU = smoothstep(FIREBALL_IMPACT_T - 0.015, FIREBALL_IMPACT_T + 0.025, realT);
  const invSqX = 1 / lerp(1.0, 0.76, sqU);
  const invSqY = 1 / lerp(1.0, 1.24, sqU);

  const maxWake = isBack ? 28 : 36;
  const wakeLen = realT < FIREBALL_CAST_END ? 0 : Math.min(maxWake, distTraveled * 0.80);
  const glowTail = realT < FIREBALL_CAST_END ? 0 : Math.min(28, distTraveled * 0.62);

  if (glowTail > 1.2) {
    addEmberGlowLine(frame, bx, by, bx - dirX * glowTail, by - dirY * glowTail - glowTail * 0.12, isBack ? 18 : 23, lut.orange, (isBack ? 0.28 : 0.42) * glowIn * orbFade, true);
  } else {
    const haloR = Math.max(8.0, headR * 2.8 + 6.0);
    addEmberGlow(frame, bx, by, haloR, lut.orange, (isBack ? 0.28 : 0.40) * glowIn * orbFade, true);
    addEmberGlow(frame, bx, by, Math.max(5.0, headR * 1.5 + 3.0), lut.gold, (isBack ? 0.16 : 0.26) * glowIn * orbFade, true);
  }
  if (headR < 0.45) return;

  const perpX = -dirY;
  const perpY = dirX;
  const extrudeU = smoothstep(0, headR * 1.45, wakeLen);
  const tailReach = Math.max(headR * 1.30, wakeLen);
  const tailX = bx - dirX * tailReach;
  const tailY = by - dirY * tailReach - tailReach * 0.16;
  const pad = 16;
  const sx0 = Math.max(2, Math.floor(Math.min(bx, tailX) - pad));
  const sx1 = Math.min(477, Math.ceil(Math.max(bx, tailX) + pad));
  const sy0 = Math.max(2, Math.floor(Math.min(by, tailY) - pad));
  const sy1 = Math.min(267, Math.ceil(Math.max(by, tailY) + pad));
  if (sx1 < sx0 || sy1 < sy0) return;

  const C = frame.color;
  const L = frame.light;
  const ar = lut.amber & 255, ag = (lut.amber >>> 8) & 255, ab = (lut.amber >>> 16) & 255;
  const or = lut.orange & 255, og = (lut.orange >>> 8) & 255, ob = (lut.orange >>> 16) & 255;
  const tFlow = realT * 26.0 + seed * 1.3;
  const tSwirl = realT * 11.0 + seed * 0.7;
  const tLick = realT * 34.0;
  const orbRamp = smoothstep(0.6, 2.8, headR);
  const castHeatBoost = realT > 0.56 && realT < 0.67 ? Math.sin(clamp((realT - 0.56) / 0.11, 0, 1) * Math.PI) * 0.16 : 0;

  for (let sy = sy0; sy <= sy1; sy++) {
    const rawPy = sy + 0.5 - by;
    const rowOff = sy * 480;
    for (let sx = sx0; sx <= sx1; sx++) {
      const rawPx = sx + 0.5 - bx;
      const rawAlong = -(rawPx * dirX + rawPy * dirY);
      const along = rawAlong * invSqX;

      if (along < -headR * 1.35 || along > tailReach + 4) continue;

      const wf = wakeLen > 0.5 ? clamp(along / wakeLen, 0, 1) : 0;
      const whip = along > 0 && extrudeU > 0.01
        ? extrudeU * smoothstep(0, 10, along) * (fsin(along * 0.17 - tFlow) * (0.9 + wf * 2.6) + fcos(along * 0.31 + tLick * 0.6) * 0.8)
        : 0;
      const pyAdj = rawPy + (along > 0 ? along * 0.14 * extrudeU : 0);
      const latB = (rawPx * perpX + pyAdj * perpY) * invSqY - whip;

      const dHead = Math.hypot(along + 1.2 * extrudeU, latB);
      const angHead = Math.atan2(latB, -along);

      let hw, baseHeat;
      if (along < 0) {
        const na = clamp(-along / (headR * 1.08), 0, 1);
        const noseLick = 1.0 + 0.12 * fsin(angHead * 3.0 - tSwirl) * orbRamp;
        hw = headR * Math.sqrt(Math.max(0, 1 - na * na)) * noseLick;
        baseHeat = (1.04 - na * 0.22);
      } else {
        const naBack = clamp(along / (headR * 1.10), 0, 1);
        const crownLick = 1.0 + (rawPy < 0 ? 0.24 * (1 - extrudeU) * (0.5 + 0.5 * fsin(rawPx * 0.65 - tFlow * 0.8)) : 0);
        const hwOrb = headR * Math.sqrt(Math.max(0, 1 - naBack * naBack)) * crownLick;
        const heatOrb = 1.04 - naBack * 0.28;

        let hwWake = 0;
        let heatWake = 0;
        if (wakeLen > 0.5 && along <= wakeLen) {
          const taper = Math.pow(Math.max(0, 1 - wf), 0.72);
          const jagged = 0.82 + 0.32 * fsin(along * 0.28 - tFlow) + 0.16 * fcos(along * 0.52 - tLick);
          hwWake = headR * 1.06 * taper * jagged;
          heatWake = 0.96 * Math.pow(Math.max(0, 1 - wf), 0.88);
        }
        hw = lerp(hwOrb, hwWake, extrudeU);
        baseHeat = lerp(heatOrb, heatWake, extrudeU);
      }
      if (hw < 0.45) continue;

      const norm = Math.abs(latB) / (hw + 0.45);
      if (norm > 1.32) continue;

      const warpA = along + fsin(latB * 0.42 - tFlow * 0.7) * 2.4;
      const turb1 = fsin(warpA * 0.26 - tFlow) * fcos(latB * 0.48 + tSwirl);
      const turb2 = fsin(warpA * 0.52 + latB * 0.58 - tLick) * 0.52;
      const swirlBand = dHead < headR * 1.25
        ? fsin(angHead * 3.0 + dHead * 0.46 - tSwirl * 1.2) * 0.20 * (1 - dHead / (headR * 1.3))
        : 0;

      const rearTear = extrudeU > 0.30 && along > wakeLen * 0.36
        ? extrudeU * smoothstep(wakeLen * 0.36, wakeLen, along) * (0.36 + 0.44 * fsin(warpA * 0.38 - tLick + latB * 0.45))
        : 0;

      const dCore = Math.hypot(along + 1.4 * extrudeU, latB * 1.12) / Math.max(1.8, headR * 0.52);
      const corePeak = dCore < 1.0 ? (1.0 - dCore * dCore) * (0.48 + castHeatBoost) : 0;

      const heat = (0.72 - norm * norm * 0.74 + turb1 * 0.24 + turb2 * 0.14 + swirlBand + corePeak - rearTear) * baseHeat * orbFade;
      if (heat <= 0.14) continue;

      let col, lr, lg, lb, lk;
      if (isBack) {
        if (heat > 0.68) { col = lut.amber; lr = or; lg = og; lb = ob; lk = 0.26 * orbFade; }
        else if (heat > 0.38) { col = lut.orange; lr = or; lg = og; lb = ob; lk = 0.17 * orbFade; }
        else { col = lut.crimson; lr = or; lg = og; lb = ob; lk = 0.09 * orbFade; }
      } else {
        if (heat > 1.06 && headR > 2.2) { col = lut.core; lr = ar; lg = ag; lb = ab; lk = 0.42 * orbFade; }
        else if (heat > 0.90 && headR > 1.8) { col = lut.cream; lr = ar; lg = ag; lb = ab; lk = 0.36 * orbFade; }
        else if (heat > 0.68) { col = lut.gold; lr = ar; lg = ag; lb = ab; lk = 0.31 * orbFade; }
        else if (heat > 0.46) { col = lut.amber; lr = or; lg = og; lb = ob; lk = 0.25 * orbFade; }
        else if (heat > 0.27) { col = lut.orange; lr = or; lg = og; lb = ob; lk = 0.17 * orbFade; }
        else { col = lut.crimson; lr = or; lg = og; lb = ob; lk = 0.08 * orbFade; }
      }

      const idx = rowOff + sx;
      C[idx] = col;
      L[idx] = -16777216 | (((lb * lk) | 0) << 16) | (((lg * lk) | 0) << 8) | ((lr * lk) | 0);
    }
  }
}

// Reusable sub-pixel GPU HDR particle array (zero per-frame GC churn, 240fps smooth glide on 960x540 HDR layer)
const FIREBALL_GPU_PARTS = [];

function fireballHdrColor(cool) {
  if (cool < 0.24) return [3.05, 2.25, 0.90];
  if (cool < 0.54) return [2.75, 1.42, 0.22];
  if (cool < 0.82) return [2.30, 0.60, 0.08];
  return [1.60, 0.22, 0.04];
}

function pushCometGpuCinders(gpuParts, pos, realT, seed) {
  const { dirX, launchX, launchY, impactX, impactY } = pos;

  // 38 silky 240fps sub-pixel glowing cinder-dust motes shed along the fireball's passed flight path
  const rng = mulberry32((seed * 733) ^ 0x9e3779b9);
  for (let i = 0; i < 38; i++) {
    const uSpawn = clamp(0.04 + (i / 38) * 0.92 + (rng() - 0.5) * 0.04, 0.02, 0.97);
    const tSpawn = FIREBALL_CAST_END + uSpawn * (FIREBALL_IMPACT_T - FIREBALL_CAST_END);
    const age = realT - tSpawn;
    const life = 0.52 + rng() * 0.34;
    if (age <= 0 || age >= life) continue;

    const uMoveSpawn = Math.pow(uSpawn, 1.36);
    const sx0 = lerp(launchX, impactX, uMoveSpawn);
    const sy0 = lerp(launchY, impactY, uMoveSpawn) + (rng() - 0.5) * 8.0;

    const upSpeed = 14 + rng() * 12; // exact Citadel Brazier float speed (14-26 px/s)
    const backDrift = 4 + rng() * 6;
    const swayFreq = 2.1 + rng() * 1.5;
    const swayX = fsin(realT * swayFreq + i * 2.1) * (1.2 + age * 3.4);
    const px = clamp(sx0 - dirX * (age * backDrift) + swayX, 3, 476);
    const py = clamp(sy0 - age * upSpeed, 3, 265);

    const u = age / life;
    const tw = 0.5 + 0.5 * fsin(realT * (4.2 + rng() * 2.8) + i * 1.9);
    const fadeK = smoothstep(0.0, 0.10, u) * (1 - smoothstep(0.48, 1.0, u)) * (0.60 + 0.40 * tw);
    if (fadeK <= 0.02) continue;

    const cool = clamp(0.08 + u * 0.85 - tw * 0.10, 0, 1);
    const sz = (3.4 + rng() * 2.2) * (0.82 + 0.28 * tw) * (1 - u * 0.32);
    gpuParts.push({
      x: px * 2,
      y: py * 2,
      size: sz,
      rot: 0,
      stretch: 1.0,
      kind: 2,
      seed: i * 1.37,
      alpha: fadeK * 0.92,
      col: fireballHdrColor(cool),
    });
  }
}

// Beat 3 (0.885-1.68s): Sustained Rich Molten Swirling Fire Vortex (+0.40s longer roaring on-hit!)
function drawFireballDetonationVolume(frame, lut, cx, cy, realT, seed, isBack) {
  if (realT < 0.885 || realT > 1.68) return;

  const erupt = easeOutCubic(clamp((realT - 0.885) / 0.115, 0, 1));
  const swell = Math.sin(clamp((realT - 0.90) / 0.42, 0, 1) * Math.PI) * 1.8;
  const hollowK = smoothstep(1.22, 1.64, realT);
  const fadeIn = smoothstep(0.885, 0.91, realT);
  const fadeOut = 1 - smoothstep(1.44, 1.68, realT);
  const env = fadeIn * fadeOut;
  if (env <= 0.02) return;

  const liftY = -lerp(0, 10.5, smoothstep(1.06, 1.66, realT));
  const detY = cy + liftY;
  const baseR = (lerp(8.2, 21.5, erupt) + swell) * (1 - hollowK * 0.12) * (isBack ? 0.94 : 1.0);
  const maxBound = baseR * 1.54 + 4;

  const sx0 = Math.max(2, Math.floor(cx - maxBound));
  const sx1 = Math.min(477, Math.ceil(cx + maxBound));
  const sy0 = Math.max(2, Math.floor(detY - maxBound));
  const sy1 = Math.min(267, Math.ceil(detY + maxBound));
  if (sx1 < sx0 || sy1 < sy0) return;

  // Lush radiant HDR fire bloom halo around the vortex (warm orange + inner gold glow)
  const haloFade = fadeIn * (1 - hollowK * 0.55) * fadeOut;
  addEmberGlow(frame, cx, detY, isBack ? 32 : 44, lut.orange, (isBack ? 0.30 : 0.46) * haloFade, true);
  if (!isBack) {
    addEmberGlow(frame, cx, detY, 24, lut.gold, 0.28 * haloFade, true);
  }

  const C = frame.color;
  const L = frame.light;
  const ar = lut.amber & 255, ag = (lut.amber >>> 8) & 255, ab = (lut.amber >>> 16) & 255;
  const or = lut.orange & 255, og = (lut.orange >>> 8) & 255, ob = (lut.orange >>> 16) & 255;

  const ph1 = realT * 20.0 + seed * 1.3;
  const ph2 = realT * 29.0 - seed * 0.9;
  const ph3 = realT * 14.0 + seed * 2.1;
  const invBaseR = 1 / Math.max(1.5, baseR);

  const hollowBaseR = hollowK > 0.01 ? baseR * lerp(0.06, 0.90, Math.pow(hollowK, 0.80)) : 0;
  // Molten white-gold core flash sustains cleanly across the initial slam & roar (0.885-1.14s)
  const coreFlash = (1 - smoothstep(0.95, 1.16, realT)) * fadeIn;

  for (let sy = sy0; sy <= sy1; sy++) {
    const py = sy + 0.5;
    const dy = py - detY;
    const dy2 = dy * dy;
    const rowOff = sy * 480;

    for (let sx = sx0; sx <= sx1; sx++) {
      const px = sx + 0.5;
      const dx = px - cx;
      const d2 = dx * dx + dy2;
      if (d2 > maxBound * maxBound) continue;

      const d = Math.sqrt(d2);
      const ang = Math.atan2(dy, dx);

      const swirlAng = ang + 0.34 * fsin(d * 0.24 - ph1 * 0.65) + (dy < 0 ? 0.14 * fcos(ang * 2 - ph3) : 0);
      const lobe5 = fsin(swirlAng * 5.0 - ph1 * 0.85 + 0.55 * fsin(swirlAng * 2.0));
      const lobe7 = fcos(swirlAng * 7.0 + ph2 * 0.85);
      const lobe3 = fsin(swirlAng * 3.0 - ph3);
      const upLick = dy < 0 ? (-dy * invBaseR) * (0.22 + 0.16 * fsin(ang * 4.0 + ph1)) : 0;
      const radialMod = 1.0 + 0.18 * lobe5 + 0.13 * lobe7 + 0.09 * lobe3 + upLick;
      const rOuter = baseR * radialMod;
      if (d > rOuter) continue;

      let rimBoost = 0;
      if (hollowK > 0.01) {
        const hLobe = 1.0 + 0.22 * fsin(ang * 4.0 + ph2 * 0.75) + 0.16 * fcos(ang * 6.0 - ph1 * 0.8);
        const hR = hollowBaseR * hLobe;
        if (d < hR) continue;
        if (hollowK > 0.20) {
          const arcMask = fsin(ang * 3.0 + 0.7 * fsin(ang * 2.0 - ph3) + 0.9) + 0.38 * fcos(ang * 4.0 - ph1 * 0.45);
          const cutThresh = lerp(-0.82, 0.26, smoothstep(0.20, 0.88, hollowK));
          if (arcMask < cutThresh) continue;
        }
        const rimDist = (d - hR) * invBaseR;
        if (rimDist < 0.18) rimBoost = 0.16 * (1 - rimDist / 0.18) * (1 - hollowK * 0.5);
      }

      const normR = d / Math.max(1.2, rOuter);
      const warpX = dx + fsin(dy * 0.26 + ph1 * 0.85) * 4.2;
      const warpY = dy + fcos(dx * 0.26 - ph2 * 0.65) * 4.2;
      const spiralFilament = fsin(ang * 4.0 - d * 0.34 - ph1 * 0.75 + fsin(warpX * 0.22) * 1.4);
      const boil = fsin(warpX * 0.30 + warpY * 0.22 - ph1 * 0.80) * fcos(warpY * 0.32 - warpX * 0.24 + ph3 * 0.65);
      const filamentBoost = spiralFilament > 0.15 ? spiralFilament * spiralFilament * 0.30 * (1 - normR * 0.45) : -0.14 * (1 - normR * 0.35);

      const coreHot = coreFlash * Math.max(0, 1 - normR * 2.10) * 0.54;
      const coolFactor = lerp(1.0, 0.58, hollowK);
      const heat = (0.74 - normR * normR * 0.74 + boil * 0.26 + filamentBoost + coreHot + rimBoost) * coolFactor * env;
      if (heat <= 0.14) continue;

      let col, lr, lg, lb, lk;
      if (isBack) {
        if (heat > 0.68) { col = lut.amber; lr = or; lg = og; lb = ob; lk = 0.27; }
        else if (heat > 0.38) { col = lut.orange; lr = or; lg = og; lb = ob; lk = 0.18; }
        else { col = lut.crimson; lr = or; lg = og; lb = ob; lk = 0.09; }
      } else {
        if (heat > 1.06 && hollowK < 0.20) { col = lut.core; lr = ar; lg = ag; lb = ab; lk = 0.44; }
        else if (heat > 0.88 && hollowK < 0.38) { col = lut.cream; lr = ar; lg = ag; lb = ab; lk = 0.38; }
        else if (heat > 0.66 && hollowK < 0.72) { col = lut.gold; lr = ar; lg = ag; lb = ab; lk = 0.33; }
        else if (heat > 0.44) { col = lut.amber; lr = or; lg = og; lb = ob; lk = 0.26; }
        else if (heat > 0.26) { col = lut.orange; lr = or; lg = og; lb = ob; lk = 0.18; }
        else { col = lut.crimson; lr = or; lg = og; lb = ob; lk = 0.09; }
      }

      const idx = rowOff + sx;
      C[idx] = col;
      L[idx] = -16777216 | (((lb * lk) | 0) << 16) | (((lg * lk) | 0) << 8) | ((lr * lk) | 0);
    }
  }
}

function renderEmberSnapBack(ctx, L, realT) {
  if (realT < 0 || realT >= FIREBALL_DUR) return;
  const { pixFrame, PIXELFX_CORE } = ctx;
  const lut = getEmberLut(PIXELFX_CORE);
  let drewPix = false;
  const pos = evalFireballPos(L, realT);

  // Beat 1 & 2 (0.00-0.935s): Unified Swirling Fireball back volume
  if (realT < FIREBALL_IMPACT_T + 0.035) {
    drewPix = true;
    drawUnifiedFireball(pixFrame, lut, pos, realT, L.seed + 29, true);
  }

  // Beat 3 (0.885-1.68s): Back Molten Vortex Detonation (ZERO smoke!)
  if (realT >= 0.885 && realT < 1.68) {
    drewPix = true;
    const driftX = -4.5 * smoothstep(0.89, 1.18, realT);
    const detX = L.tx - 2 + driftX;
    const detY = L.tcY - 4;
    drawFireballDetonationVolume(pixFrame, lut, detX, detY, realT, L.seed + 101, true);
  }

  if (drewPix) {
    clearOuterBorder(pixFrame);
    ctx.uploadPixelfxFrame(pixFrame);
  }
}

function renderEmberSnapFront(ctx, L, realT) {
  if (realT < 0 || realT >= FIREBALL_DUR) return;
  const { passes, pixFrame, PIXELFX_CORE } = ctx;
  const lut = getEmberLut(PIXELFX_CORE);
  let drewPix = false;
  const pos = evalFireballPos(L, realT);

  const gpuParts = FIREBALL_GPU_PARTS;
  gpuParts.length = 0;

  // Beat 1 (0.00-0.65s): 28 silky 240fps sub-pixel glowing cinder-dust motes spiraling into caster's palm
  if (realT < FIREBALL_CAST_END - 0.01) {
    const rngCast = mulberry32((L.seed * 389) ^ 0x51f1);
    for (let i = 0; i < 28; i++) {
      const baseAng = (i / 28) * Math.PI * 2 + rngCast() * 0.50;
      const tStart = rngCast() * 0.36;
      const dur = 0.24 + rngCast() * 0.12;
      const su = clamp((realT - tStart) / dur, 0, 1);
      if (su <= 0 || su >= 1) continue;
      const dist = lerp(22 + rngCast() * 6, 2.0, easeOutCubic(su));
      const ang = baseAng + su * 2.4;
      const mx = pos.x + Math.cos(ang) * dist;
      const my = pos.y + Math.sin(ang) * dist * 0.82;
      const mFade = Math.sin(su * Math.PI);
      const cool = clamp(0.70 - su * 0.62, 0, 1);
      gpuParts.push({
        x: mx * 2,
        y: my * 2,
        size: (3.6 + rngCast() * 2.0) * (0.75 + 0.35 * mFade),
        rot: 0,
        stretch: 1.0,
        kind: 2,
        seed: i * 1.13,
        alpha: mFade * 0.90,
        col: fireballHdrColor(cool),
      });
    }
  }

  // Beat 1 & 2 (0.00-0.935s): Unified Swirling Pixel Fireball (Forming -> Anticipation -> Straight Flight -> Squash)
  if (realT < FIREBALL_IMPACT_T + 0.035) {
    drewPix = true;
    drawUnifiedFireball(pixFrame, lut, pos, realT, L.seed + 53, false);
  }
  // Flight wake cinder dust glides smoothly on GPU even after impact (0.66-1.76s)
  if (realT >= FIREBALL_CAST_END && realT < 1.76) {
    pushCometGpuCinders(gpuParts, pos, realT, L.seed + 53);
  }

  // Beat 3 & 4 (0.885-2.38s): Sustained Swirling Molten Pixel Impact + Silky 240fps GPU Cinder Dust & Bloom
  if (realT >= 0.885) {
    const driftX = -4.5 * smoothstep(0.89, 1.18, realT);
    const detX = L.tx - 2 + driftX;
    const detY = L.tcY - 4;

    // Layer A: Sustained Swirling Molten Pixel Fire Vortex & Hollow-Out (0.885-1.68s)
    if (realT < 1.68) {
      drewPix = true;
      drawFireballDetonationVolume(pixFrame, lut, detX, detY, realT, L.seed + 307, false);

      // 8 Staggered Rising Curling Flame Tongues peeling organically off the roaring vortex & hollow-out (0.94-1.64s)
      if (realT >= 0.94 && realT <= 1.64) {
        const stepsP = 12;
        const arcAngs = [-2.60, -1.85, -1.15, -0.45, 0.30, -2.25, -0.80, 0.10];
        for (let tIdx = 0; tIdx < 8; tIdx++) {
          const birth = 0.94 + tIdx * 0.055;
          const age = realT - birth;
          const life = 0.34;
          if (age <= 0 || age >= life) continue;
          const u = age / life;
          const a0 = arcAngs[tIdx] + fsin(L.seed + tIdx * 1.7) * 0.16;
          const rStart = 12 + u * 7.5;
          const bx0 = detX + Math.cos(a0) * rStart;
          const by0 = detY + Math.sin(a0) * rStart - u * 7.0;
          const len = 12 + (tIdx % 3) * 2.5;
          const shrink = 1 - smoothstep(0.32, 1.0, u);
          if (shrink <= 0.08) continue;
          const side = (tIdx % 2 === 0) ? -1 : 1;
          for (let s = 0; s <= stepsP; s++) {
            const f = s / stepsP;
            const outX = side * fsin(f * Math.PI * 0.68) * (3.8 + u * 4.4) + fsin(f * 6.5 - u * 12 + tIdx) * 1.3;
            const upY = -len * f - u * 8.5 * f;
            EMBER_TONGUE_X[s] = bx0 + outX;
            EMBER_TONGUE_Y[s] = by0 + upY;
            EMBER_TONGUE_HW[s] = 2.8 * Math.pow(1 - f, 0.82) * shrink;
            EMBER_TONGUE_F[s] = f;
          }
          drawJaggedFlameTongue(pixFrame, lut, stepsP, u < 0.30, 0.92 * shrink);
        }
      }
    }

    // Layer B: 16 Silky Sub-Pixel Kinetic Contact Sparks flicking off impact rim (0.89-1.10s, kind 0 streaks)
    if (realT >= 0.89 && realT <= 1.11) {
      const rngK = mulberry32((L.seed * 521) ^ 0x7a31);
      for (let i = 0; i < 16; i++) {
        const age = realT - (0.89 + rngK() * 0.03);
        const life = 0.15 + rngK() * 0.05;
        if (age <= 0 || age >= life) continue;
        const u = age / life;
        const ang = (i / 16) * Math.PI * 2 + (rngK() - 0.5) * 0.35;
        const maxR = 28 + rngK() * 12;
        const dist = lerp(9, maxR, easeOutCubic(u));
        const px = clamp(detX + Math.cos(ang) * dist, 3, 476);
        const py = clamp(detY + Math.sin(ang) * dist * 0.82 - age * 14, 3, 265);
        const fade = smoothstep(0.0, 0.08, u) * (1 - smoothstep(0.35, 1.0, u));
        if (fade <= 0.02) continue;
        const vx = Math.cos(ang) * maxR;
        const vy = Math.sin(ang) * maxR * 0.82 - 14;
        gpuParts.push({
          x: px * 2,
          y: py * 2,
          size: (4.4 + rngK() * 1.8) * (1 - u * 0.35),
          rot: Math.atan2(vy, vx),
          stretch: 2.6 - u * 0.9,
          kind: 0,
          seed: i * 1.71,
          alpha: fade * 0.95,
          col: fireballHdrColor(0.12 + u * 0.65),
        });
      }
    }

    // Layer C: 148 Butter-Smooth 240fps Sub-Pixel Brazier-Speed CINDER DUST Motes (0.89-2.38s, GPU instanced!)
    //   - Floating-point 960x540 positions (ZERO integer grid snapping, ZERO CPU glow loops!)
    //   - Exact Citadel Brazier float speed (14-28 px/s rise), lazy sway (2.0-3.6 rad/s), calm breath (4.2-7.6 rad/s)
    const rngD = mulberry32((L.seed * 613) ^ 0x2c1b3c6d);
    for (let i = 0; i < 148; i++) {
      const birth = FIREBALL_IMPACT_T - 0.01 + rngD() * 0.45;
      const maxLife = 0.88 + rngD() * 0.44;
      const life = Math.min(maxLife, FIREBALL_DUR - 0.02 - birth);
      if (life <= 0.12) continue;
      const age = realT - birth;
      if (age <= 0 || age >= life) continue;

      const u = age / life;
      const ang = (i / 148) * Math.PI * 2 + (rngD() - 0.5) * 0.55;
      const maxSpread = 12 + rngD() * 28; // r: 4 -> 16..44px
      const rDist = 4 + maxSpread * (1 - Math.exp(-1.75 * age));

      const upSpeed = 14 + rngD() * 14; // exact Citadel Brazier rise (14-28 px/s)
      const liftUp = -upSpeed * age;
      const swayFreq = 2.0 + rngD() * 1.6;
      const swayAmp = (2.6 + rngD() * 2.8) * smoothstep(0.0, 0.35, u);
      const swayX = fsin(realT * swayFreq + i * 2.13) * swayAmp;
      const swayY = fcos(realT * (swayFreq * 0.8) + i * 1.57) * (swayAmp * 0.35);

      const px = clamp(detX + Math.cos(ang) * rDist + swayX, 4, 475);
      const py = clamp(detY + Math.sin(ang) * rDist * 0.80 + liftUp + swayY, 4, 264);

      const twFreq = 4.2 + rngD() * 3.4; // 4.2-7.6 rad/s calm brazier breath
      const tw = 0.5 + 0.5 * fsin(realT * twFreq + i * 1.93);
      const fadeK = smoothstep(0.0, 0.10, u) * (1 - smoothstep(0.56, 1.0, u)) * (0.58 + 0.42 * tw);
      if (fadeK <= 0.02) continue;

      const cool = clamp(0.04 + u * 0.88 - tw * 0.10, 0, 1);
      const baseSz = 3.2 + (i % 7) * 0.44; // fine jewel-like 3.2..5.8px on 960x540 HDR layer
      const sz = baseSz * (0.80 + 0.30 * tw) * (1 - u * 0.25);

      gpuParts.push({
        x: px * 2,
        y: py * 2,
        size: sz,
        rot: 0,
        stretch: 1.0,
        kind: 2,
        seed: i * 1.93,
        alpha: fadeK * 0.96,
        col: fireballHdrColor(cool),
      });
    }
  }

  // Upload sculpted pixel fire layer ONLY when active (0.00-1.68s) — skips texture upload completely during pure cinder fade!
  if (drewPix) {
    clearOuterBorder(pixFrame);
    ctx.uploadPixelfxFrame(pixFrame);
  }

  // Render all sub-pixel 240fps cinder dust & sparks in 1 hardware-instanced GPU draw call into HDR bloom buffer!
  if (gpuParts.length > 0 && typeof passes.drawInstancedParticles === 'function') {
    passes.drawInstancedParticles(ctx.st, gpuParts, 'add');
  }
}

// 2. PHOENIX SWEEP — "Sovereign Ash-Wing Inferno" (4.20s, Flagship AoE Fire)
//    Synced waveTimes: [2.18, 2.52, 2.86, 3.22]
// ============================================================================
const PHOENIX_DUR = 4.20;

function evalPhoenixTransform(L, t) {
  // Returns { x, y, dirAngle, wingSpread, wingStroke, fold, vis, dissolve } in 480x270 space
  if (t < 0.95) {
    return { x: L.skyX, y: L.skyY, dirAngle: -2.6, wingSpread: 0.35, wingStroke: 0, fold: 0, vis: smoothstep(0.65, 1.12, t), dissolve: 0 };
  }
  if (t < 1.95) {
    // Spread & Stall (1.15-1.95s), powerful downstroke at ~1.45s, fold into dive-spear 1.80-1.95s
    const hoverY = L.skyY + Math.sin((t - 1.15) * 4.5) * 3.5;
    const strokeU = clamp((t - 1.36) / 0.24, 0, 1);
    const wingStroke = strokeU > 0 && strokeU < 1 ? Math.sin(strokeU * Math.PI) : 0;
    const fold = smoothstep(1.78, 1.95, t);
    const dirAngle = lerp(-2.78, Math.atan2(L.diveY - hoverY, L.diveX - L.skyX), fold);
    return {
      x: lerp(L.skyX, L.skyX - 6, fold),
      y: lerp(hoverY, hoverY + 4, fold),
      dirAngle,
      wingSpread: lerp(1.0, 0.22, fold),
      wingStroke,
      fold,
      vis: smoothstep(0.92, 1.16, t),
      dissolve: 0,
    };
  }
  if (t < 2.22) {
    // Diagonal Dive into Wave 1 (1.95-2.18s)
    const u = easeInOutQuad(clamp((t - 1.95) / 0.23, 0, 1));
    const x = lerp(L.skyX - 6, L.diveX, u);
    const y = lerp(L.skyY + 4, L.diveY, u);
    const ang = Math.atan2(L.diveY - L.skyY, L.diveX - L.skyX);
    return { x, y, dirAngle: ang, wingSpread: lerp(0.22, 0.48, u), wingStroke: 0.4, fold: 1 - u * 0.4, vis: 1, dissolve: 0 };
  }
  if (t < 2.94) {
    // Low Right-to-Left Sweeping Tidal Inferno (Waves 2 & 3: 2.52s, 2.86s)
    const u = clamp((t - 2.22) / 0.72, 0, 1);
    const x = lerp(L.diveX, L.finX, easeInOutQuad(u));
    const y = L.ty - 18 - Math.sin(u * Math.PI) * 14;
    const ang = Math.PI + Math.cos(u * Math.PI) * 0.22;
    return { x, y, dirAngle: ang, wingSpread: 0.85 + 0.15 * Math.sin(u * 12), wingStroke: Math.sin(u * Math.PI * 2) * 0.45, fold: 0.25, vis: 1, dissolve: 0 };
  }
  // Wave 4 Finisher Corkscrew Ascent (2.94-3.75s)
  const u = easeOutCubic(clamp((t - 2.94) / 0.42, 0, 1));
  const x = L.finX + Math.sin(u * Math.PI * 3.0) * 14 * (1 - u * 0.5);
  const y = lerp(L.ty - 18, 56, u);
  const ang = -Math.PI * 0.5 + Math.cos(u * Math.PI * 3.0) * 0.38;
  const dissolve = smoothstep(3.32, 3.84, t);
  const vis = 1 - smoothstep(3.65, 3.92, t);
  return { x, y, dirAngle: ang, wingSpread: 1.05, wingStroke: Math.sin(t * 14) * 0.25, fold: 0.1, vis, dissolve };
}

function drawLivingFirePhoenix(p, PIXELFX_CORE, px, py, dirAngle, wingSpread, wingStroke, fold, vis, dissolve, time, seed, isDiving = false) {
  if (vis <= 0.02 || dissolve >= 0.99) return;
  const { sculptedFlameRibbon, volumetricFirePlume, specularShardPane, drawFirePhoenixSprite } = PIXELFX_CORE;

  const fx = Math.cos(dirAngle);
  const fy = Math.sin(dirAngle);
  const rx = -fy;
  const ry = fx;

  const toWorld = (fwd, side, w) => [
    px + fx * fwd + rx * side,
    py + fy * fwd + ry * side,
    w * vis,
  ];

  // 0) Living-fire solar aura behind the Phoenix body
  volumetricFirePlume(p, px, py + 8, 44 * vis, 54 * vis, {
    time: time * 3.0,
    seed: seed + 389,
    dir: -Math.PI / 2,
    tilt: 0.15,
    dissolve,
    pal: FIRE_TONGUE_PAL,
    emit: 0.42 * vis,
    curl: 0.30,
    lobes: 4,
  });

  // 1) Long S-curving fiery tail streamers (thick painterly billows)
  const tailSway = Math.sin(time * 9.5 + seed) * 6;
  const tailConfigs = [
    { len: 56, side: 4, wave: 11, w: 12.5, pal: FIRE_TONGUE_PAL },
    { len: 72, side: -5, wave: -14, w: 10.5, pal: FIRE_TONGUE_PAL },
    { len: 46, side: 11, wave: 8, w: 8.5, pal: FIRE_HOT_PAL },
  ];
  for (let i = 0; i < tailConfigs.length; i++) {
    const tc = tailConfigs[i];
    const pts = [
      toWorld(-8, tc.side * 0.4, tc.w),
      toWorld(-tc.len * 0.32, tc.side + tc.wave * 0.6 + tailSway * 0.4, tc.w * 0.85),
      toWorld(-tc.len * 0.68, tc.side - tc.wave * 0.5 - tailSway * 0.6, tc.w * 0.58),
      toWorld(-tc.len, tc.side + tc.wave * 0.4 + tailSway, 2.8),
    ];
    sculptedFlameRibbon(p, pts, {
      width: tc.w,
      taper: 0.82,
      curl: 3.2,
      time: time * 3.4 + i * 1.4,
      seed: seed + 101 + i * 17,
      dissolve,
      pal: tc.pal,
      emit: 0.44 * vis,
      asym: i % 2 ? 0.35 : -0.35,
    });
  }

  // 2) Live 240fps wing-tip flame extensions & flapping feather arcs flanking the Phoenix wings
  if (!isDiving) {
    const wingDown = wingStroke * 18;
    for (let sideSign of [-1, 1]) {
      const span = 64 * wingSpread;
      const tipPts = [
        toWorld(4, sideSign * 34 * wingSpread, 13.0),
        toWorld(-6, sideSign * span * 0.78 + wingDown * 0.55 * sideSign, 10.5),
        toWorld(-22, sideSign * span * 1.06 + wingDown * sideSign, 5.5),
        toWorld(-36, sideSign * span * 1.18 + wingDown * 1.15 * sideSign, 2.4),
      ];
      sculptedFlameRibbon(p, tipPts, {
        width: 12.5,
        taper: 0.82,
        curl: 2.8,
        time: time * 3.6 + (sideSign > 0 ? 1.1 : 0),
        seed: seed + (sideSign > 0 ? 210 : 310),
        dissolve,
        pal: FIRE_TONGUE_PAL,
        emit: 0.42 * vis,
        asym: sideSign * 0.38,
      });
      if (dissolve < 0.7) {
        const tip = tipPts[3];
        specularShardPane(p, tip[0], tip[1], dirAngle + sideSign * 0.9, time * 10 + sideSign, 4.0 * vis, FIRE_FEATHER_PAL, 0.75 * vis);
      }
    }
  }

  // 3) Iconic Crisp Pixel-Art Living-Fire Phoenix Silhouette (138x76 soar / 71x92 dive)
  const spriteAlpha = vis * (1 - dissolve);
  if (spriteAlpha > 0.02 && typeof drawFirePhoenixSprite === 'function') {
    if (isDiving) {
      drawFirePhoenixSprite(p, 'dive', px, py, {
        sx: 1.04,
        sy: 1.04,
        rot: dirAngle - Math.PI * 0.5,
        alpha: spriteAlpha,
        emit: 0.60,
      });
    } else {
      const bankRot = fold > 0.18 ? -0.22 : -0.10;
      const sc = 1.04 + wingSpread * 0.08;
      drawFirePhoenixSprite(p, 'soar', px, py, {
        sx: sc,
        sy: sc,
        rot: bankRot,
        flap: wingStroke * 14,
        alpha: spriteAlpha,
        emit: 0.56,
      });
    }
  }
}

function getPhoenixSweepLighting(_fx, realT, L) {
  if (realT < 0 || realT >= PHOENIX_DUR) return null;

  const dimIn = smoothstep(0.04, 0.42, realT);
  const dimOut = 1 - smoothstep(3.55, 4.16, realT);
  const strength = clamp(dimIn * dimOut * 0.90, 0, 0.90);

  // Synced wave flashes at [2.18, 2.52, 2.86, 3.22] + wing downstroke at 1.45
  let waveFlash = 0;
  for (const wt of [1.45, 2.18, 2.52, 2.86, 3.22]) {
    const dt = realT - wt;
    if (dt >= -0.02 && dt < 0.22) {
      const u = clamp((dt + 0.02) / 0.24, 0, 1);
      const amp = wt === 3.22 ? 1.0 : wt === 2.18 ? 0.90 : wt === 1.45 ? 0.45 : 0.72;
      waveFlash = Math.max(waveFlash, Math.sin(u * Math.PI) * amp);
    }
  }

  const skyFlash = clamp(waveFlash * 0.56, 0, 0.68);
  const bird = evalPhoenixTransform(L, realT);
  const sweepX = realT >= 2.22 && realT < 3.45 ? bird.x : L.tx;

  const flicker = 0.85 + 0.15 * Math.sin(realT * 38.0 + L.seed);
  const buildup = smoothstep(0.15, 1.35, realT) * 0.65;
  const inferno = smoothstep(1.98, 2.22, realT) * (1 - smoothstep(3.38, 4.12, realT)) * 1.15;
  const intensity = clamp(Math.max(buildup, inferno) + waveFlash * 0.35, 0, 1.3);

  const floorLights = [];
  const groundPow = smoothstep(0.08, 0.60, realT) * (1 - smoothstep(3.40, 4.15, realT));
  if (groundPow > 0.02) {
    floorLights.push({
      x: sweepX,
      y: L.ty + 4,
      radius: 0.42 + waveFlash * 0.12,
      r: 1.0,
      g: 0.42 + waveFlash * 0.18,
      b: 0.10,
      power: clamp(groundPow * 0.72 + waveFlash * 0.45, 0, 1.15),
    });
    if (bird.vis > 0.1) {
      floorLights.push({
        x: bird.x,
        y: L.ty + 6,
        radius: 0.28,
        r: 1.0,
        g: 0.54,
        b: 0.16,
        power: bird.vis * 0.55,
      });
    }
  }

  return {
    dimBoost: 0.42,
    mood: {
      tint: [0.36, 0.16, 0.14],
      dimBoost: 0.42,
      side: 'enemy',
      strength,
      skyFlash,
    },
    floorLights,
    elementLight: {
      x: sweepX,
      radius: 260,
      intensity,
      flash: waveFlash,
      flicker,
      rimColor: [255, 182, 64],
      coreColor: [255, 86, 20],
      tintColor: [255, 120, 36],
    },
  };
}

function renderPhoenixSweepBack(ctx, L, realT) {
  const { passes, pixFrame, pixPainter, PIXELFX_CORE } = ctx;
  const { sculptedFlameRibbon, volumetricFirePlume } = PIXELFX_CORE;

  // 1) Evolving Solar Seal (glows during build-up 0.00-2.18s, shatters/erodes away 2.18-2.95s)
  //    while jagged glowing magma fissures tear open across the floor and cool to dim ember cracks by 3.65s!
  const sealFade = smoothstep(0.02, 0.32, realT) * (1 - smoothstep(2.18, 2.95, realT));
  let pulse = 0;
  for (const wt of [2.18, 2.52, 2.86, 3.22]) {
    const dt = realT - wt;
    if (dt >= 0 && dt < 0.25) pulse = Math.max(pulse, (1 - dt / 0.25));
  }

  if (sealFade > 0.01) {
    passes.drawPerspectiveGroundSeal(ctx.st, {
      x: L.tx2,
      y: L.ty2 + 8,
      z: -42,
      rx: 1.02,
      radius: 215,
      rotOuter: realT * 0.55,
      rotInner: -realT * 0.92,
      reveal: smoothstep(0.02, 0.58, realT),
      erode: smoothstep(2.18, 2.95, realT),
      alpha: sealFade * 0.88,
      outerCol: [2.05, 0.52, 0.14],
      innerCol: [2.45, 1.25, 0.30],
      nodeCol: [3.1, 2.15, 0.85],
      pulse,
    });
  }

  const fissureCool = 1 - smoothstep(3.25, 3.92, realT) * 0.84;
  const fissureEndFade = 1 - smoothstep(3.92, 4.18, realT);
  const fissureAmt = clamp(
    smoothstep(0.18, 0.95, realT) * 0.38 + smoothstep(2.12, 2.28, realT) * 0.72,
    0, 1.05
  ) * fissureCool * fissureEndFade;
  if (fissureAmt > 0.01) {
    passes.drawMagmaFissures(ctx.st, {
      cx: L.tx2,
      cy: L.ty2 + 8,
      amt: fissureAmt,
      color: [1.75, 0.48, 0.11],
      time: realT,
    });
  }

  // 2) Chiaroscuro billowing dark charcoal smoke (sky coalescence -> cathedral smoke wall behind enemies)
  const skySmokeAlpha = smoothstep(0.16, 0.65, realT) * (1 - smoothstep(1.90, 2.45, realT)) * 0.72;
  if (skySmokeAlpha > 0.01) {
    passes.drawVolumetricSmokeOrMist(ctx.st, {
      cx: L.skyX * 2,
      cy: L.skyY * 2 + 12,
      hw: 185,
      hh: 120,
      rot: -0.14,
      time: realT * 1.15,
      alpha: skySmokeAlpha,
      seed: 3.1 + L.seed * 0.3,
      darkCol: [0.05, 0.03, 0.04],
      rimCol: [0.55, 0.14, 0.03],
      riseSpeed: -0.36,
    });
  }

  const wallSmokeAlpha = smoothstep(2.14, 2.38, realT) * (1 - smoothstep(3.40, 4.16, realT));
  if (wallSmokeAlpha > 0.01) {
    const erode = smoothstep(3.38, 4.16, realT);
    const lobes = [
      { cx: L.tx2 - 80, cy: L.tcY2 - 22, hw: 215, hh: 160, rot: -0.15, seed: 7.4 },
      { cx: L.tx2 + 45, cy: L.tcY2 - 36, hw: 240, hh: 175, rot: 0.12, seed: 11.2 },
      { cx: L.tx2 - 15, cy: L.tcY2 + 14, hw: 200, hh: 140, rot: 0.04, seed: 15.8 },
    ];
    for (const lb of lobes) {
      passes.drawVolumetricSmokeOrMist(ctx.st, {
        cx: lb.cx,
        cy: lb.cy,
        hw: lb.hw,
        hh: lb.hh,
        rot: lb.rot,
        time: realT * 1.15,
        alpha: wallSmokeAlpha * 0.86,
        seed: lb.seed + L.seed * 0.25,
        darkCol: [0.04, 0.02, 0.03],
        rimCol: [0.58, 0.15, 0.03],
        riseSpeed: -0.44,
        erode,
      });
    }
  }

  // 3) Back-layer PixelFX: lush billowing S-spiral updrafts coalescing in sky
  let drewPix = false;
  if (realT >= 0.08 && realT < 1.25) {
    drewPix = true;
    const u = smoothstep(0.08, 0.58, realT);
    const diss = smoothstep(0.86, 1.25, realT);
    volumetricFirePlume(pixPainter, L.skyX, L.skyY + 18, 46 * u, 58 * u, {
      time: realT * 2.8,
      seed: L.seed + 44,
      dir: -Math.PI / 2,
      tilt: 0.12,
      dissolve: diss,
      pal: FIRE_TONGUE_PAL,
      emit: 0.45 * u,
      curl: 0.38,
    });
    const roots = [
      { sx: L.tx - 68, sy: L.ty - 2, dir: -1, amp: 24 },
      { sx: L.tx + 64, sy: L.ty - 4, dir: 1, amp: 22 },
    ];
    for (let i = 0; i < roots.length; i++) {
      const rt = roots[i];
      const pts = [];
      const steps = 6;
      for (let k = 0; k <= steps; k++) {
        const f = k / steps;
        const reach = clamp((u * 1.25 - f * 0.28), 0, 1);
        const spiral = Math.sin(f * Math.PI * 2.2 + realT * 5.0 + i * Math.PI) * rt.amp * (1 - f * 0.55) * rt.dir;
        const bx = lerp(rt.sx, L.skyX, easeInOutQuad(f)) + spiral;
        const by = lerp(rt.sy, L.skyY, f) - Math.sin(f * Math.PI) * 14;
        pts.push([
          lerp(rt.sx, bx, reach),
          lerp(rt.sy, by, reach),
          lerp(13.5, 3.6, f) * u,
        ]);
      }
      sculptedFlameRibbon(pixPainter, pts, {
        width: 13.0,
        taper: 0.80,
        curl: 3.4,
        time: realT * 3.2 + i,
        seed: L.seed + 50 + i * 19,
        dissolve: diss,
        pal: FIRE_TONGUE_PAL,
        emit: 0.44 * u,
        asym: i ? 0.38 : -0.38,
      });
    }
  }

  if (drewPix) {
    clearOuterBorder(pixFrame);
    ctx.uploadPixelfxFrame(pixFrame);
  }
}

function renderPhoenixSweepFront(ctx, L, realT) {
  const { passes, pixFrame, pixPainter, PIXELFX_CORE } = ctx;
  const { sculptedFlameRibbon, volumetricFirePlume, specularShardPane } = PIXELFX_CORE;

  let drewPix = false;
  const bird = evalPhoenixTransform(L, realT);

  // 1) Living-Fire Phoenix (0.92-3.92s)
  if (bird.vis > 0.02 && bird.dissolve < 0.99) {
    drewPix = true;
    const isDiving = realT >= 1.88 && realT < 2.22;
    drawLivingFirePhoenix(
      pixPainter, PIXELFX_CORE,
      bird.x, bird.y, bird.dirAngle, bird.wingSpread, bird.wingStroke,
      bird.fold, bird.vis, bird.dissolve, realT, L.seed, isDiving,
    );
  }

  // 2) Roaring Rolling Tidal Inferno (2.16-3.78s): Thick asymmetric billowing fire waves crashing right-to-left
  if (realT >= 2.16 && realT < 3.78) {
    drewPix = true;
    const sweepU = clamp((realT - 2.18) / 0.86, 0, 1);
    const waveDiss = smoothstep(3.24, 3.76, realT);
    const frontX = lerp(L.diveX + 18, L.finX - 18, easeInOutQuad(sweepU));

    // 5 staggered roaring volumetric fire billows + curling crest tongues carving right-to-left
    const crestCount = 5;
    for (let i = 0; i < crestCount; i++) {
      const f = i / (crestCount - 1);
      const triggerT = 2.16 + f * 0.66;
      const localIn = smoothstep(triggerT, triggerT + 0.14, realT);
      if (localIn <= 0.02) continue;

      const baseX = lerp(L.diveX + 18, L.finX - 10, f);
      const baseY = L.ty - 2 + ((i % 2) ? -5 : 4);
      const curlH = (44 + (i % 3) * 14) * localIn;
      const sway = Math.sin(realT * 9.5 + i * 1.9) * 4.5;

      // Thick billowing volumetric fire crest leaning diagonally left
      volumetricFirePlume(pixPainter, baseX + 6, baseY + 2, (36 + (i % 2) * 8) * localIn, (46 + (i % 3) * 12) * localIn, {
        time: realT * 3.2 + i * 0.7,
        seed: L.seed + 480 + i * 23,
        dir: -Math.PI / 2 - 0.38,
        tilt: 0.42,
        dissolve: waveDiss,
        pal: i % 2 === 0 ? FIRE_TONGUE_PAL : FIRE_HOT_PAL,
        emit: 0.85 * localIn,
        curl: 0.42,
        lobes: 4,
      });

      // Diagonal S-curving painterly fire crest sweeping left & curling back right at the tip
      const pts = [
        [baseX + 20, baseY + 2, 18.0 * localIn],
        [baseX - 4, baseY - curlH * 0.42, 15.0 * localIn],
        [baseX - 28 * localIn + sway * 0.4, baseY - curlH * 0.82, 10.5 * localIn],
        [baseX - 12 * localIn + sway, baseY - curlH, 4.0 * localIn],
      ];
      sculptedFlameRibbon(pixPainter, pts, {
        width: 17.5,
        taper: 0.78,
        curl: 3.8,
        time: realT * 3.4 + i * 0.8,
        seed: L.seed + 500 + i * 29,
        dissolve: waveDiss,
        pal: i % 2 === 0 ? FIRE_TONGUE_PAL : FIRE_HOT_PAL,
        emit: 0.90 * localIn,
        asym: 0.45,
      });
    }

    // Leading tidal surge wave following the Phoenix across the floor
    if (realT < 3.45) {
      const trailIn = smoothstep(2.16, 2.28, realT);
      const trailDiss = smoothstep(2.96, 3.45, realT);
      sculptedFlameRibbon(pixPainter, [
        [L.diveX + 24, L.ty - 6, 18.5 * trailIn],
        [lerp(L.diveX, frontX, 0.5), L.ty - 20, 15.5 * trailIn],
        [frontX, L.ty - 14, 11.0 * trailIn],
        [frontX - 22, L.ty - 32, 4.2 * trailIn],
      ], {
        width: 18.0,
        taper: 0.78,
        curl: 3.6,
        time: realT * 3.8,
        seed: L.seed + 610,
        dissolve: trailDiss,
        pal: FIRE_HOT_PAL,
        emit: 0.95,
        asym: -0.4,
      });
    }
  }

  // 3) Wave 4 Towering Thick Solar Inferno Vortex (3.00-3.78s)
  if (realT >= 3.00 && realT < 3.78) {
    drewPix = true;
    const corkIn = smoothstep(3.00, 3.24, realT);
    const corkDiss = smoothstep(3.32, 3.78, realT);
    volumetricFirePlume(pixPainter, L.finX, L.ty - 4, 58 * corkIn, 98 * corkIn, {
      time: realT * 3.6,
      seed: L.seed + 700,
      dir: -Math.PI / 2,
      tilt: 0.22,
      dissolve: corkDiss,
      pal: FIRE_HOT_PAL,
      emit: 0.95 * corkIn,
      curl: 0.45,
      lobes: 5,
    });
    for (let h = 0; h < 2; h++) {
      const pts = [];
      const steps = 6;
      for (let k = 0; k <= steps; k++) {
        const u = k / steps;
        const theta = u * Math.PI * 2.6 + realT * 9.5 + h * Math.PI;
        const rad = lerp(26, 10, u) * corkIn;
        const x = L.finX + Math.cos(theta) * rad;
        const y = lerp(L.ty - 6, 54, u * corkIn);
        pts.push([x, y, lerp(16.0, 4.2, u) * corkIn]);
      }
      sculptedFlameRibbon(pixPainter, pts, {
        width: 15.5,
        taper: 0.80,
        curl: 3.2,
        time: realT * 3.8 + h,
        seed: L.seed + 710 + h * 31,
        dissolve: corkDiss,
        pal: h === 0 ? FIRE_HOT_PAL : FIRE_TONGUE_PAL,
        emit: 0.92 * corkIn,
        asym: h ? 0.35 : -0.35,
      });
    }
  }

  // 4) Tumbling glowing fire-feathers & drifting embers (wing downstroke @ 1.45s + finisher burst @ 3.22s + aftermath)
  if (realT >= 1.38 && realT < 4.16) {
    drewPix = true;
    const rng = mulberry32((L.seed * 1337) ^ 0x9e3779b9);

    // Downstroke feather spray (1.40-2.15s)
    for (let i = 0; i < 12; i++) {
      const b = 1.40 + rng() * 0.14;
      const life = 0.65 + rng() * 0.35;
      const u = (realT - b) / life;
      if (u <= 0 || u >= 1) continue;
      const vx = -28 - rng() * 56;
      const vy = 16 + rng() * 36;
      const fx = L.skyX + (rng() - 0.5) * 42 + vx * u + Math.sin(realT * 6 + i) * 5;
      const fy = L.skyY + (rng() - 0.5) * 18 + vy * u;
      specularShardPane(pixPainter, fx, fy, 0.6 + u, realT * 9 + i, (4.2 - u * 2.2), FIRE_FEATHER_PAL, (1 - u) * 0.9);
    }

    // Finisher burst & smoldering cathedral aftermath (3.18-4.16s)
    for (let i = 0; i < 28; i++) {
      const b = 3.18 + rng() * 0.36;
      const life = 0.62 + rng() * 0.38;
      const u = (realT - b) / life;
      if (u <= 0 || u >= 1) continue;
      const ang = rng() * Math.PI * 2;
      const spd = 24 + rng() * 78;
      const fx = lerp(L.finX, L.tx, rng() * 0.65) + Math.cos(ang) * spd * u * 0.75 + Math.sin(realT * 4.5 + i) * 6;
      const fy = L.tcY - 12 + Math.sin(ang) * spd * u * 0.45 - u * 24 + u * u * 18;
      const sz = (4.6 - u * 2.8) * (0.7 + rng() * 0.5);
      const pal = u < 0.52 ? FIRE_FEATHER_PAL : FIRE_EMBER_COOL_PAL;
      if (sz >= 1.6) {
        specularShardPane(pixPainter, fx, fy, ang * 0.5 + u * 1.2, realT * (7 + rng() * 6) + i, sz, pal, (1 - u) * 0.95);
      } else {
        pixPainter.dot(clamp(fx, 2, 477), clamp(fy, 2, 267), u < 0.5 ? '#ffbc38' : '#b82414', u < 0.5 ? '#ff781c' : null);
      }
    }
  }

  if (drewPix) {
    clearOuterBorder(pixFrame);
    ctx.uploadPixelfxFrame(pixFrame);
  }

  // 5) Crisp anamorphic cross-flares & heat shockwave rings at key beats
  const flareEvents = [
    { t0: 1.45, dur: 0.24, cx: bird.x * 2, cy: bird.y * 2, flareMax: 165, ringMax: 270, rot: -0.14 },
    { t0: 2.18, dur: 0.32, cx: L.diveX * 2, cy: L.diveY * 2 - 20, flareMax: 340, ringMax: 380, rot: -0.32 },
    { t0: 2.52, dur: 0.26, cx: L.tx2 + 24, cy: L.tcY2, flareMax: 240, ringMax: 310, rot: -0.10 },
    { t0: 2.86, dur: 0.26, cx: L.tx2 - 36, cy: L.tcY2 - 8, flareMax: 260, ringMax: 325, rot: 0.12 },
    { t0: 3.22, dur: 0.38, cx: L.finX * 2, cy: L.tcY2 - 48, flareMax: 420, ringMax: 470, rot: -0.22 },
  ];
  for (const ev of flareEvents) {
    const dt = realT - ev.t0;
    if (dt < -0.02 || dt > ev.dur) continue;
    const u = clamp((dt + 0.02) / (ev.dur + 0.02), 0, 1);
    const fEnv = Math.sin(clamp(u / 0.55, 0, 1) * Math.PI) * (1 - u);
    const rAlpha = (1 - u) * (1 - u) * 0.92;
    passes.drawShockwaveAndFlares(ctx.st, {
      cx: ev.cx,
      cy: ev.cy,
      rot: ev.rot,
      flareSize: ev.flareMax * fEnv,
      flareHeight: ev.flareMax * 0.12 * fEnv,
      flareAlpha: fEnv * 1.25,
      anamorphic: 5.4,
      flareCore: [3.4, 2.6, 1.5],
      flareRay: [2.2, 0.72, 0.18],
      ringSize: lerp(38, ev.ringMax, easeOutCubic(u)),
      ringPos: 0.55,
      ringWidth: 0.085,
      ringAlpha: rAlpha,
      ringCore: [3.2, 2.3, 1.2],
      ringEdge: [2.1, 0.58, 0.14],
    });
  }
}

// ============================================================================
// 3. BASILISK FIRE BREATH (key: 'basilisk-fire-breath') — 2.05s Boss Party Ult
//    6-tone chiaroscuro molten torrent, swirling inward Charge vortex,
//    anamorphic ignition cross-flare, floor inferno waves, magma fissures,
//    and 110+ brazier cinder dust motes.
// ============================================================================
const BASILISK_DUR = 2.05;
const BASILISK_RANK = new Uint8Array(480 * 270);

function bFract(x) {
  return x - Math.floor(x);
}
function bHash1(n) {
  return bFract(Math.sin(n * 127.1 + 311.7) * 43758.5453123);
}
function bHash2(ix, iy, seed) {
  const h = Math.sin(ix * 127.1 + iy * 311.7 + seed * 74.7) * 43758.5453123;
  return h - Math.floor(h);
}
function bVnoise(x, y, seed) {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx);
  const uy = fy * fy * (3 - 2 * fy);
  const a = bHash2(ix, iy, seed);
  const b = bHash2(ix + 1, iy, seed);
  const c = bHash2(ix, iy + 1, seed);
  const d = bHash2(ix + 1, iy + 1, seed);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy);
}
function bFbmFire(x, y, seed) {
  const w1 = bVnoise(x * 0.85, y * 0.85, seed);
  const w2 = bVnoise(x * 0.85 + 5.2, y * 0.85 + 1.3, seed + 19);
  const wx = x + (w1 - 0.5) * 1.65;
  const wy = y + (w2 - 0.5) * 1.45;
  const n1 = bVnoise(wx, wy, seed + 41);
  const n2 = bVnoise(wx * 2.05 + 1.7, wy * 2.05 - 0.9, seed + 73);
  const n3 = bVnoise(wx * 4.1 - 2.3, wy * 4.1 + 3.1, seed + 109);
  return n1 * 0.54 + n2 * 0.31 + n3 * 0.15;
}

function bPutHot(frame, x, y, col, heatRank, emitHex = 0, emitK = 0) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (ix < 2 || ix > 477 || iy < 2 || iy > 267) return;
  const idx = iy * 480 + ix;
  if (frame.color[idx] === 0 || heatRank >= BASILISK_RANK[idx]) {
    frame.color[idx] = col;
    BASILISK_RANK[idx] = heatRank;
  }
  if (emitHex && emitK > 0.01) {
    const d = frame.light[idx];
    const er = Math.min(255, (d & 255) + ((emitHex & 255) * emitK) | 0);
    const eg = Math.min(255, ((d >>> 8) & 255) + (((emitHex >>> 8) & 255) * emitK) | 0);
    const eb = Math.min(255, ((d >>> 16) & 255) + (((emitHex >>> 16) & 255) * emitK) | 0);
    frame.light[idx] = -16777216 | (eb << 16) | (eg << 8) | er;
  }
}

function bHeatToTone(lut, heat, coreBoost = 0) {
  const h = heat + coreBoost;
  if (h >= 1.12) return [lut.core, 250, lut.gold, 0.92];
  if (h >= 0.94) return [lut.cream, 220, lut.amber, 0.78];
  if (h >= 0.74) return [lut.gold, 185, lut.amber, 0.62];
  if (h >= 0.54) return [lut.amber, 145, lut.orange, 0.45];
  if (h >= 0.36) return [lut.orange, 105, lut.orange, 0.28];
  if (h >= 0.22) return [lut.crimson, 65, lut.crimson, 0.14];
  return [lut.deep, 35, 0, 0];
}

function bDrawJaggedTongue(frame, lut, pts, hwStart, hwEnd, time, seed, intensity = 1, showCore = false) {
  const n = pts.length - 1;
  if (n < 1 || intensity <= 0.02) return;
  let minX = 480, maxX = 0, minY = 270, maxY = 0;
  const maxHw = Math.max(hwStart, hwEnd) * intensity + 3;
  for (let i = 0; i <= n; i++) {
    if (pts[i][0] < minX) minX = pts[i][0];
    if (pts[i][0] > maxX) maxX = pts[i][0];
    if (pts[i][1] < minY) minY = pts[i][1];
    if (pts[i][1] > maxY) maxY = pts[i][1];
  }
  const x0 = Math.max(2, Math.floor(minX - maxHw));
  const x1 = Math.min(477, Math.ceil(maxX + maxHw));
  const y0 = Math.max(2, Math.floor(minY - maxHw));
  const y1 = Math.min(267, Math.ceil(maxY + maxHw));

  for (let sy = y0; sy <= y1; sy++) {
    const py = sy + 0.5;
    for (let sx = x0; sx <= x1; sx++) {
      const px = sx + 0.5;
      let bestQ = 99;
      let bestF = 1;
      for (let s = 0; s < n; s++) {
        const ax = pts[s][0], ay = pts[s][1];
        const bx = pts[s + 1][0], by = pts[s + 1][1];
        const dx = bx - ax, dy = by - ay;
        const l2 = dx * dx + dy * dy;
        const t = l2 > 1e-5 ? clamp(((px - ax) * dx + (py - ay) * dy) / l2, 0, 1) : 0;
        const f = (s + t) / n;
        const hw = lerp(hwStart, hwEnd, Math.pow(f, 0.78)) * intensity;
        if (hw < 0.35) continue;
        const d2 = (px - (ax + dx * t)) ** 2 + (py - (ay + dy * t)) ** 2;
        if (d2 > hw * hw * 1.45) continue;
        const q = Math.sqrt(d2) / hw;
        if (q < bestQ) {
          bestQ = q;
          bestF = f;
        }
      }
      if (bestQ > 1.15 || bestF > 0.98) continue;
      const jag = 0.16 * fsin(px * 0.85 + py * 0.65 - time * 18 + seed) * (0.35 + 0.65 * bestF);
      const qEff = bestQ + jag;
      if (qEff > 1.0) continue;
      const heat = (1.0 - qEff * 0.78) * (1.0 - bestF * 0.48) * (0.85 + 0.22 * fcos(px * 0.5 - time * 24 + seed));
      const [col, rank, eCol, eK] = bHeatToTone(lut, heat, showCore && bestF < 0.32 && qEff < 0.25 ? 0.25 : -0.05);
      bPutHot(frame, sx, sy, col, rank, eCol, eK * intensity);
    }
  }
}

function bDrawSparkStreak(frame, lut, hx, hy, ux, uy, lenPx, cool, emitScale = 0.65) {
  const steps = Math.max(1, Math.round(lenPx));
  for (let s = 0; s <= steps; s++) {
    const f = steps > 0 ? s / steps : 0;
    const c = clamp(cool + f * 0.55, 0, 1);
    const col = c < 0.22 ? lut.core : c < 0.48 ? lut.gold : c < 0.76 ? lut.amber : lut.orange;
    const rank = c < 0.22 ? 245 : c < 0.48 ? 195 : c < 0.76 ? 150 : 100;
    const eCol = c < 0.48 ? lut.gold : lut.amber;
    bPutHot(frame, hx - ux * s, hy - uy * s, col, rank, eCol, emitScale * (1 - f * 0.65));
  }
}

function bPaintChargingVortex(frame, lut, mx, my, time, strength, seedBase) {
  if (strength <= 0.02) return;
  const pulse = 0.88 + 0.14 * fsin(time * 22.0 + seedBase);
  const coreR = lerp(2.6, 8.2, strength) * pulse;
  const arms = 6;
  for (let i = 0; i < arms; i++) {
    const baseAng = (i / arms) * Math.PI * 2 + time * 3.4 + seedBase * 0.3;
    const reach = (16 + (i % 2) * 8) * (0.65 + 0.45 * strength);
    const pts = [];
    const segs = 5;
    for (let k = 0; k <= segs; k++) {
      const f = k / segs;
      const r = lerp(reach, coreR * 0.35, Math.pow(f, 0.82));
      const ang = baseAng + (1 - f) * 1.45 + fsin(time * 10 + i * 2.1 + f * 5) * 0.18;
      pts.push([mx + Math.cos(ang) * r, my + Math.sin(ang) * r * 0.86]);
    }
    bDrawJaggedTongue(frame, lut, pts.reverse(), 2.9 * strength, 0.55, time * 1.3, seedBase + i * 17, 0.96 * strength, true);
  }
  const pad = Math.ceil(coreR + 5);
  const x0 = Math.max(2, Math.floor(mx - pad));
  const x1 = Math.min(477, Math.ceil(mx + pad));
  const y0 = Math.max(2, Math.floor(my - pad));
  const y1 = Math.min(267, Math.ceil(my + pad));
  for (let sy = y0; sy <= y1; sy++) {
    const dy = sy + 0.5 - my;
    for (let sx = x0; sx <= x1; sx++) {
      const dx = sx + 0.5 - mx;
      const dist = Math.hypot(dx, dy);
      if (dist > coreR * 1.35) continue;
      const ang = Math.atan2(dy, dx);
      const swirl = fsin(ang * 3.0 + dist * 0.55 - time * 14.0 + seedBase);
      const q = dist / (coreR * (1.0 + 0.16 * swirl));
      if (q > 1.05) continue;
      const heat = (1.16 - q * 0.88) + swirl * 0.12;
      const [col, rank, eCol, eK] = bHeatToTone(lut, heat, q < 0.38 ? 0.22 * strength : 0);
      bPutHot(frame, sx, sy, col, rank, eCol, eK * strength);
    }
  }
  for (let i = 0; i < 26; i++) {
    const s = seedBase * 37 + i * 13.7;
    const u = bFract(time * (1.35 + bHash1(s) * 0.8) + bHash1(s + 3));
    const ang = bHash1(s + 7) * Math.PI * 2 + (1 - u) * 0.9;
    const r0 = 24 + bHash1(s + 11) * 24;
    const r = lerp(r0, 2.0, Math.pow(u, 1.45));
    const px = mx + Math.cos(ang) * r;
    const py = my + Math.sin(ang) * r * 0.82;
    const vx = -Math.cos(ang) - Math.sin(ang) * 0.35;
    const vy = -Math.sin(ang) * 0.82 + Math.cos(ang) * 0.35;
    const len = 2.0 + u * 4.5;
    bDrawSparkStreak(frame, lut, px, py, vx, vy, len, clamp(0.85 - u * 0.78, 0, 1), 0.75 * strength);
  }
}

function resolveBasiliskGeometry(L) {
  const mx = clamp(L.sx + 44, 48, 250);
  const my = clamp(L.sy - 56, 48, 210);
  const targetX = clamp(L.tx + 12, mx + 90, 440);
  const targetY = clamp(L.ty - 22, 70, 235);
  const aimAngle = Math.atan2(targetY - my, targetX - mx);
  const maxLen = clamp(Math.hypot(targetX - mx, targetY - my), 150, 225);
  const floorY = clamp(L.ty + 6, 175, 245);
  return { mx, my, aimAngle, maxLen, floorY };
}

function getBasiliskFireBreathLighting(_fx, realT, L) {
  if (realT < 0 || realT >= BASILISK_DUR) return null;
  const uClip = clamp(realT / BASILISK_DUR, 0, 1);
  const { mx, my, aimAngle, maxLen, floorY } = resolveBasiliskGeometry(L);
  const chargeEnv = smoothstep(0.04, 0.16, uClip) * (1 - smoothstep(0.35, 0.41, uClip));
  const jetExtend = smoothstep(0.35, 0.45, uClip);
  const jetCut = smoothstep(0.77, 0.89, uClip);
  const jetEnv = jetExtend * (1 - jetCut);
  const impactFlash = uClip < 0.34 || uClip > 0.56 ? 0
    : uClip < 0.39 ? smoothstep(0.34, 0.39, uClip)
    : Math.pow(1 - smoothstep(0.39, 0.56, uClip), 1.7);
  const fissureAmt = smoothstep(0.38, 0.52, uClip) * (1 - smoothstep(0.84, 0.99, uClip));

  const startIn = smoothstep(0.00, 0.18, realT);
  const endOut = 1 - smoothstep(1.70, BASILISK_DUR, realT);
  const dimBoost = 0.28 * startIn * endOut;
  const flicker = 0.90 + 0.06 * fsin(realT * 24.0 + L.seed * 1.7) + 0.04 * fcos(realT * 34.0 - L.seed * 1.1);
  const curLen = lerp(18, maxLen, easeOutCubic(jetExtend));
  const lightX = jetEnv > 0.05 ? mx + Math.cos(aimAngle) * curLen * 0.62 : mx;
  const lightY = jetEnv > 0.05 ? my + Math.sin(aimAngle) * curLen * 0.62 : my;

  const floorLights = [];
  if (chargeEnv > 0.02) {
    floorLights.push({
      x: mx,
      y: L.sy + 2,
      radius: 0.20,
      r: 1.0, g: 0.36, b: 0.04,
      power: clamp(chargeEnv * 0.55 * flicker, 0, 0.55),
    });
  }
  if (jetEnv > 0.02 || fissureAmt > 0.02) {
    floorLights.push({
      x: lerp(mx + 60, L.tx, 0.65),
      y: floorY + 2,
      radius: 0.34,
      r: 1.0, g: 0.34, b: 0.02,
      power: clamp((jetEnv * 0.85 + fissureAmt * 0.45) * flicker, 0, 0.90),
    });
  }

  return {
    dimBoost,
    mood: {
      tint: [0.64, 0.20, 0.03],
      dimBoost,
      side: 'ally',
      x: lightX,
      y: clamp(lightY * (214 / 270), 64, 175),
      radius: 175,
      strength: clamp((chargeEnv * 0.26 + jetEnv * 0.44 + impactFlash * 0.30) * endOut, 0, 0.48),
      skyFlash: clamp(impactFlash * 0.26, 0, 0.26),
    },
    floorLights,
    elementLight: {
      x: lightX,
      y: lightY,
      radius: 185,
      intensity: clamp((chargeEnv * 0.75 + jetEnv * 1.32 + impactFlash * 0.45 + fissureAmt * 0.35) * endOut, 0, 1.45),
      flash: clamp(impactFlash * 1.25, 0, 1.25),
      flicker,
      rimColor: [255, 205, 92],
      coreColor: [255, 110, 18],
      tintColor: [255, 122, 24],
    },
  };
}

function renderBasiliskFireBreathBack(ctx, L, realT) {
  if (realT < 0 || realT >= BASILISK_DUR) return;
  const uClip = clamp(realT / BASILISK_DUR, 0, 1);
  const fissureAmt = smoothstep(0.38, 0.52, uClip) * (1 - smoothstep(0.84, 0.99, uClip));
  if (fissureAmt <= 0.02) return;
  const { passes } = ctx;
  const { mx, maxLen, floorY } = resolveBasiliskGeometry(L);
  if (typeof passes.drawMagmaFissures === 'function') {
    passes.drawMagmaFissures(ctx.st, {
      cx: (mx + maxLen * 0.68) * 2,
      cy: (floorY + 1) * 2,
      radius: 240,
      amt: fissureAmt * 0.85,
      time: realT,
    });
  }
}

function renderBasiliskFireBreathFront(ctx, L, realT) {
  if (realT < 0 || realT >= BASILISK_DUR) return;
  const { passes, pixFrame, PIXELFX_CORE } = ctx;
  const lut = getEmberLut(PIXELFX_CORE);
  BASILISK_RANK.fill(0);

  const uClip = clamp(realT / BASILISK_DUR, 0, 1);
  const time = realT;
  const { mx, my, aimAngle, maxLen, floorY } = resolveBasiliskGeometry(L);

  const chargeEnv = smoothstep(0.04, 0.16, uClip) * (1 - smoothstep(0.35, 0.41, uClip));
  const jetExtend = smoothstep(0.35, 0.45, uClip);
  const jetCut = smoothstep(0.77, 0.89, uClip);
  const jetEnv = jetExtend * (1 - jetCut);
  const impactFlash = uClip < 0.34 || uClip > 0.56 ? 0
    : uClip < 0.39 ? smoothstep(0.34, 0.39, uClip)
    : Math.pow(1 - smoothstep(0.39, 0.56, uClip), 1.7);

  if (chargeEnv > 0.01) {
    bPaintChargingVortex(pixFrame, lut, mx, my, time, chargeEnv * 1.15, 29);
  }

  const dirX = Math.cos(aimAngle);
  const dirY = Math.sin(aimAngle);
  const perpX = -dirY;
  const perpY = dirX;
  const curLen = lerp(18, maxLen, easeOutCubic(jetExtend));

  if (jetEnv > 0.02) {
    const startX = lerp(0, maxLen * 0.55, jetCut * jetCut);
    const pad = 42;
    const endX = mx + dirX * curLen;
    const endY = my + dirY * curLen;
    const x0 = Math.max(2, Math.floor(Math.min(mx, endX) - 18));
    const x1 = Math.min(477, Math.ceil(Math.max(mx, endX) + pad));
    const y0 = Math.max(2, Math.floor(Math.min(my, endY) - pad));
    const y1 = Math.min(267, Math.ceil(Math.max(my, endY) + pad));

    const scrollX = -time * 16.5;
    const pulsePhase = time * 24.0;

    for (let sy = y0; sy <= y1; sy++) {
      const rdy = sy + 0.5 - my;
      for (let sx = x0; sx <= x1; sx++) {
        const rdx = sx + 0.5 - mx;
        const along = rdx * dirX + rdy * dirY;
        if (along < -7 || along > curLen + 14) continue;
        if (along < startX - 8) continue;

        const u = clamp(along / maxLen, 0, 1.15);
        const wave = Math.sin(u * 9.5 - pulsePhase * 0.65) * (1.2 + u * 5.2);
        const lift = -u * u * 12.0;
        const lat = (rdx * perpX + rdy * perpY) - wave - lift;

        const breathPulse = 1.0 + 0.18 * Math.sin(u * 13.0 - pulsePhase);
        let halfH;
        if (along < 0) {
          const nx = -along / 7.5;
          if (nx > 1.05) continue;
          halfH = 5.4 * Math.sqrt(Math.max(0, 1 - nx * nx));
        } else {
          halfH = lerp(4.6, 26.5, Math.pow(Math.min(1, u), 0.74)) * breathPulse;
        }
        if (halfH < 0.7) continue;

        const qY = Math.abs(lat) / halfH;
        if (qY > 1.72) continue;

        const turb = bFbmFire(along * 0.072 + scrollX, lat * 0.088, 47);
        const fineLick = fsin(along * 0.28 - pulsePhase * 1.1 + lat * 0.34) * 0.14;
        const edgeCarve = (turb - 0.42) * (0.55 + 1.05 * u) + fineLick;
        const tipCut = smoothstep(0.66, 1.04, along / Math.max(24, curLen) + (0.46 - turb) * 0.42);
        const tailCut = startX > 1 ? smoothstep(startX - 8, startX + 18, along) : 1.0;
        const body = clamp(1.04 - (qY - edgeCarve), 0, 1.18) * (1 - tipCut) * tailCut;
        if (body <= 0.16) continue;

        const shock = Math.pow(0.5 + 0.5 * Math.sin(u * 18.0 - pulsePhase * 1.15), 4);
        const nozzleCore = Math.exp(-u * 6.8) * Math.exp(-qY * qY * 4.5) * (1 - jetCut) * 0.58;
        const spineCore = Math.exp(-qY * qY * 8.5) * (1 - u * 0.85) * (0.20 + 0.28 * shock) * (0.45 + 0.55 * turb);
        const heat = body * (0.22 + 0.72 * turb) * (1 - u * 0.16) + nozzleCore + spineCore;
        const [col, rank, eCol, eK] = bHeatToTone(lut, heat, 0);
        bPutHot(pixFrame, sx, sy, col, rank, eCol, eK * jetEnv);
      }
    }

    // Sculpted jagged S-curving flame tongues whipping off the torrent
    for (let i = 0; i < 9; i++) {
      const s = 211 + i * 31;
      const life = bFract(time * (1.85 + bHash1(s) * 0.65) + bHash1(s + 4));
      const along0 = lerp(18, curLen * 0.82, life);
      if (along0 < startX) continue;
      const side = i % 2 === 0 ? -1 : 1;
      const bx = mx + dirX * along0 + perpX * (side * lerp(4, 15, along0 / maxLen));
      const by = my + dirY * along0 + perpY * (side * lerp(4, 15, along0 / maxLen));
      const len = (14 + bHash1(s + 9) * 14) * (1 - life * 0.35);
      const curlY = -10 - bHash1(s + 13) * 14;
      const pts = [
        [bx, by],
        [bx + dirX * len * 0.48, by + dirY * len * 0.48 + curlY * 0.45],
        [bx + dirX * len * 0.92, by + dirY * len * 0.92 + curlY],
      ];
      bDrawJaggedTongue(pixFrame, lut, pts, 3.6 * jetEnv, 0.5, time * 1.4, s, jetEnv * (1 - life * 0.45), false);
    }

    // Floor-crash inferno waves
    const impactEnv = smoothstep(0.42, 0.50, uClip) * (1 - smoothstep(0.78, 0.93, uClip));
    if (impactEnv > 0.02) {
      const hitX = clamp(mx + curLen * 0.74, mx + 70, 446);
      for (let w = 0; w < 4; w++) {
        const wx = hitX + (w - 1.5) * 26 + fsin(time * 9 + w * 2.1) * 4;
        const h = (26 + (w % 2) * 14) * impactEnv * (0.85 + 0.18 * fsin(time * 16 + w * 3.1));
        const pts = [
          [wx - 4, floorY + 1],
          [wx + 8, floorY - h * 0.45],
          [wx + 18 + fsin(time * 12 + w) * 5, floorY - h],
        ];
        bDrawJaggedTongue(pixFrame, lut, pts, 7.2 * impactEnv, 1.2, time * 1.5, 401 + w * 23, impactEnv * 0.95, w === 1);
      }
    }
  }

  // Beat 4: 112 Brazier-speed 1px cinder dust motes & high-speed needle sparks
  const sparkEnv = smoothstep(0.35, 0.42, uClip) * (1 - smoothstep(0.84, 0.99, uClip));
  if (sparkEnv > 0.01) {
    for (let i = 0; i < 112; i++) {
      const s = 613 + i * 17.3;
      const speed = 1.05 + bHash1(s) * 1.15;
      const u = bFract(time * speed + bHash1(s + 5));
      const isFastNeedle = i < 42;
      if (isFastNeedle && jetEnv <= 0.05) continue;
      if (isFastNeedle) {
        const dist = u * (curLen + 36);
        const spread = (bHash1(s + 9) - 0.5) * lerp(8, 48, u);
        const px = mx + dirX * dist + perpX * spread;
        const py = my + dirY * dist + perpY * spread - u * u * 16;
        bDrawSparkStreak(pixFrame, lut, px, py, dirX, dirY, 2.2 + bHash1(s + 13) * 3.6, u * 0.78, 0.85 * jetEnv);
      } else {
        const bx = mx + 24 + bHash1(s + 17) * (maxLen + 14);
        const by = floorY - 2 - bHash1(s + 21) * 14;
        const driftX = fsin(time * (3.2 + bHash1(s + 25) * 2.5) + s) * 8 + u * 18;
        const driftY = -u * (28 + bHash1(s + 29) * 34);
        const tw = 0.5 + 0.5 * fsin(time * 24 + s);
        const cool = clamp(u * 0.92 - tw * 0.14, 0, 1);
        const col = cool < 0.22 ? lut.core : cool < 0.50 ? lut.gold : cool < 0.78 ? lut.amber : lut.orange;
        bPutHot(pixFrame, bx + driftX, by + driftY, col, 215 - (cool * 100 | 0), lut.amber, sparkEnv * (1 - u) * 0.72);
      }
    }
  }

  // Pixel-crisp glowing scorched magma floor veins
  const fissureAmt = smoothstep(0.38, 0.52, uClip) * (1 - smoothstep(0.84, 0.99, uClip));
  if (fissureAmt > 0.02) {
    for (let c = 0; c < 18; c++) {
      const s = 907 + c * 23.1;
      const fx = mx + 36 + bHash1(s) * (maxLen - 8);
      const fy = floorY - 0.5 + (bHash1(s + 3) - 0.5) * 2.5;
      const len = 3 + bHash1(s + 7) * 6;
      const pulse = 0.72 + 0.28 * fsin(time * 9.5 + s);
      const col = (fissureAmt * pulse) > 0.62 ? lut.gold : (fissureAmt * pulse) > 0.34 ? lut.amber : lut.orange;
      const rank = (fissureAmt * pulse) > 0.62 ? 175 : 120;
      for (let k = 0; k < len; k++) {
        bPutHot(pixFrame, fx + k, fy + (bHash1(s + k * 5) - 0.5) * 1.4, col, rank, lut.orange, 0.45 * fissureAmt * pulse);
      }
    }
  }

  clearOuterBorder(pixFrame);
  ctx.uploadPixelfxFrame(pixFrame);

  // Anamorphic molten cross-flare on ignition
  if (impactFlash > 0.01 && typeof passes.drawShockwaveAndFlares === 'function') {
    const fEnv = impactFlash;
    passes.drawShockwaveAndFlares(ctx.st, {
      cx: mx * 2,
      cy: my * 2,
      rot: -0.06,
      flareSize: (184 + 68 * (1 - fEnv)) * fEnv,
      flareHeight: 13 * fEnv,
      flareAlpha: fEnv * 1.25,
      anamorphic: 5.8,
      flareCore: [3.4, 2.6, 1.5],
      flareRay: [2.2, 0.72, 0.18],
      ringSize: 0,
      ringAlpha: 0,
    });
  }
}

// ============================================================================
// 4. FIRE WAVE (key: 'fire-wave-surge') — Pure-GPU 240fps Cellular Fire Wall (2.45s)
//    100% WebGL2 GPU shader (zero CPU pixel loops!):
//      - Back layer: rolling molten ground heat wash + trailing magma cracks + rear engulfing flame halo
//      - Front layer: 480x270 native pixel-quantized 2-stage domain-warped cellular fire wall
//        sweeping right-to-left + roaring ground wake licks + 86 GPU instanced wisps & embers
//      - Full synced chiaroscuro lighting + sweeping floor lights + wave-hit sky pulse [0.55, 1.05, 1.55]
// ============================================================================
const FIRE_WAVE_DUR = 2.45;
const FIRE_WAVE_SWELL_END = 0.30;
const FIRE_WAVE_SWEEP_END = 1.66;
const FIRE_WAVE_DIE_END = 2.38;

function evalFireWaveState(t) {
  const endFade = 1 - smoothstep(1.92, FIRE_WAVE_DIE_END, t);
  const swellK = easeOutCubic(clamp(t / FIRE_WAVE_SWELL_END, 0, 1));
  const sweepRaw = clamp((t - 0.04) / (FIRE_WAVE_SWEEP_END - 0.04), 0, 1);
  const sweepU = 1 - Math.pow(1 - sweepRaw, 1.85);
  const dieK = smoothstep(FIRE_WAVE_SWEEP_END - 0.14, FIRE_WAVE_DIE_END - 0.08, t);
  const frontX = lerp(102, -84, sweepU);
  const wallWidth = lerp(40, 86, swellK) * (1 - dieK * 0.28);
  const wallH = lerp(34, 94, swellK) * (0.90 + 0.14 * Math.sin(sweepU * Math.PI)) * (1 - dieK * dieK * 0.82);
  const wallAlive = swellK * (1 - dieK);
  return { endFade, swellK, sweepU, dieK, frontX, wallWidth, wallH, wallAlive };
}

function getFireWaveSurgeLighting(_fx, realT, L) {
  if (realT < 0 || realT >= FIRE_WAVE_DUR) return null;
  const st = evalFireWaveState(realT);
  if (st.endFade <= 0.006) return null;

  const originX = L.tx + 36;
  const originY = L.ty + 10;
  const waveX = clamp(originX + st.frontX + st.wallWidth * 0.36, 48, 340);
  const waveY = clamp(originY - st.wallH * 0.35, 64, 210);

  const startIn = smoothstep(0.0, 0.22, realT);
  const endOut = st.endFade;
  const fl = 0.91 + 0.055 * fsin(realT * 23.0 + L.seed * 1.7) + 0.035 * fcos(realT * 37.0 - L.seed * 2.3);

  let skyFlash = 0;
  for (const wt of [0.55, 1.05, 1.55]) {
    const dt = realT - wt;
    if (dt >= -0.02 && dt < 0.14) {
      const p = dt < 0.02 ? smoothstep(-0.02, 0.02, dt) : Math.pow(1 - smoothstep(0.02, 0.14, dt), 1.7);
      skyFlash = Math.max(skyFlash, p * 0.18);
    }
  }

  const dimBoost = 0.24 * startIn * endOut;
  const strength = clamp((0.30 * st.wallAlive + 0.14 * (1 - st.wallAlive) * startIn) * endOut, 0, 0.36);

  const floorLights = [];
  if (st.wallAlive > 0.02) {
    floorLights.push({
      x: waveX,
      y: originY - 4,
      radius: 0.30,
      r: 1.0,
      g: 0.34,
      b: 0.04,
      power: clamp(st.wallAlive * 0.94 * fl * endOut, 0, 0.94),
    });
  }
  const wakeGlow = smoothstep(0.45, 0.95, realT) * endOut;
  if (wakeGlow > 0.02) {
    floorLights.push({
      x: L.tx,
      y: L.ty + 4,
      radius: 0.34,
      r: 1.0,
      g: 0.24,
      b: 0.03,
      power: clamp(wakeGlow * 0.56 * fl, 0, 0.56),
    });
  }

  return {
    dimBoost,
    mood: {
      tint: [0.68, 0.20, 0.03],
      dimBoost,
      side: 'enemy',
      x: waveX,
      y: clamp(waveY * (214 / 270), 64, 175),
      radius: 175,
      strength,
      skyFlash,
    },
    floorLights,
    elementLight: {
      x: waveX,
      y: waveY,
      radius: 190,
      intensity: clamp((st.wallAlive * 1.18 + wakeGlow * 0.42) * endOut, 0, 1.25),
      flash: skyFlash * 1.2,
      flicker: fl,
      rimColor: [255, 198, 84],
      coreColor: [255, 108, 18],
      tintColor: [255, 118, 22],
    },
  };
}

function renderFireWaveSurgeBack(ctx, L, realT) {
  const { passes } = ctx;
  const st = evalFireWaveState(realT);
  if (st.endFade <= 0.006) return;

  const originX = L.tx + 36;
  const originY = L.ty + 10;
  const seed = 229;

  // GPU back pass: exact rolling ground heat pool + tracked warm inner glow + soft trailing floor embers
  passes.drawFireWaveWall(ctx.st, {
    originX,
    originY,
    time: realT,
    seed,
    layer: 0,
  });
}

function renderFireWaveSurgeFront(ctx, L, realT) {
  const { passes } = ctx;
  const st = evalFireWaveState(realT);
  if (st.endFade <= 0.006) return;

  const originX = L.tx + 36;
  const originY = L.ty + 10;
  const seed = 229;

  // 1. Exact 1:1 GPU port of MOD_FIRE_WAVE_SURGE cellular flame wall + blazing ground wake licks
  passes.drawFireWaveWall(ctx.st, {
    originX,
    originY,
    time: realT,
    seed,
    layer: 1,
  });

  // 2. Crisp GPU instanced fiery flame streaks & tiny ember sparks (ZERO dark ovals, ZERO starburst flash!)
  const gpuParts = [];

  // 20 sleek fiery flame-tongue darts tearing forward off the leading breaking crest
  const rngW = mulberry32((seed * 389) ^ 0x4b21);
  for (let i = 0; i < 20; i++) {
    const born = lerp(0.18, FIRE_WAVE_SWEEP_END, i / 20) + (rngW() - 0.5) * 0.08;
    const life = lerp(0.28, 0.50, rngW());
    const rBx = lerp(-12, 16, rngW());
    const rBy = -lerp(22, 82, rngW());
    const vx = -lerp(56, 114, rngW());
    const vy = lerp(-42, 14, rngW());
    const sz = lerp(3.6, 5.8, rngW());
    const stretch = lerp(2.2, 3.2, rngW());
    const age = realT - born;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const k = 1 - u;
    const bRaw = clamp((born - 0.04) / (FIRE_WAVE_SWEEP_END - 0.04), 0, 1);
    const bSweep = 1 - Math.pow(1 - bRaw, 1.85);
    const bx = originX + lerp(102, -84, bSweep) + rBx;
    const by = originY + rBy;
    const px = bx + vx * age;
    const py = by + vy * age - 12 * age * age;
    if (px < 4 || px > 475 || py < 4 || py > 265) continue;
    const curVy = vy - 24 * age;
    const fade = smoothstep(0.0, 0.14, u) * k * st.endFade;
    gpuParts.push({
      x: px * 2,
      y: py * 2,
      size: sz * (0.45 + 0.55 * k),
      rot: Math.atan2(curVy, vx),
      stretch,
      kind: 0,
      seed: i * 1.93,
      alpha: fade * 0.85,
      col: u < 0.28 ? [2.0, 1.05, 0.16] : u < 0.65 ? [1.7, 0.45, 0.06] : [1.1, 0.16, 0.03],
    });
  }

  // 52 crisp forward-blowing ember sparks & rising buoyant wake cinders
  const rngE = mulberry32((seed * 811) ^ 0x91e3);
  for (let i = 0; i < 52; i++) {
    const born = lerp(0.14, FIRE_WAVE_SWEEP_END + 0.16, rngE());
    const life = lerp(0.36, 0.80, rngE());
    const isSpray = i % 2 === 0;
    const r1 = rngE(), r2 = rngE(), r3 = rngE(), r4 = rngE(), r5 = rngE();
    const age = realT - born;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const k = 1 - u;
    const bRaw = clamp((born - 0.04) / (FIRE_WAVE_SWEEP_END - 0.04), 0, 1);
    const bSweep = 1 - Math.pow(1 - bRaw, 1.85);
    let px, py, vx, vy;
    if (isSpray) {
      const bx = originX + lerp(102, -84, bSweep) + lerp(-12, 16, r1);
      const by = originY - lerp(14, 82, r2);
      vx = -lerp(54, 132, r3);
      vy = lerp(-48, 16, r4);
      px = bx + vx * age;
      py = by + vy * age + 42 * age * age;
    } else {
      const bx = originX + lerp(lerp(102, -84, bSweep), 116, r1);
      vx = -lerp(6, 28, r3);
      vy = -lerp(42, 92, r4);
      px = bx + vx * age + fsin(age * 6.0 + i) * 3.5;
      py = originY - lerp(2, 16, r2) + vy * age;
    }
    if (px < 4 || px > 475 || py < 4 || py > 265) continue;
    const twinkle = 0.58 + 0.42 * fsin(realT * 34.0 + i * 2.7);
    const fade = smoothstep(0.0, 0.10, u) * k * st.endFade * twinkle;
    const hot = r5 < 0.20 && u < 0.40;
    gpuParts.push({
      x: px * 2,
      y: py * 2,
      size: hot ? 3.8 : lerp(2.0, 3.2, r5) * (0.55 + 0.45 * k),
      rot: Math.atan2(vy, vx),
      stretch: isSpray ? 2.2 : 1.15,
      kind: isSpray ? 0 : 3,
      seed: i * 2.31,
      alpha: fade * 0.90,
      col: hot ? [2.2, 1.45, 0.45] : u < 0.48 ? [1.9, 0.78, 0.12] : [1.4, 0.28, 0.04],
    });
  }

  if (gpuParts.length) {
    passes.drawInstancedParticles(ctx.st, gpuParts, 'add');
  }
}

// ============================================================================
// Registration
// ============================================================================
export function registerFireHybridVfx(registerHybridVfx) {
  registerHybridVfx('fire-wave-surge', {
    name: 'Fire Wave',
    duration: FIRE_WAVE_DUR,
    side: 'enemy',
    pureGpu: true,
    bloomWide: 0.40,
    bloomTight: 0.20,
    backBloomWide: 0.38,
    backBloomTight: 0.16,
    brightThresh: 0.96,
    brightKnee: 0.34,
    resolveLayout: resolveFireLayout,
    getLighting: getFireWaveSurgeLighting,
    renderBack: renderFireWaveSurgeBack,
    renderFront: renderFireWaveSurgeFront,
  });

  registerHybridVfx('ember-snap', {
    name: 'Fireball',
    duration: FIREBALL_DUR,
    side: 'enemy',
    bloomWide: 0.96,
    bloomTight: 0.36,
    backBloomWide: 0.76,
    backBloomTight: 0.28,
    brightThresh: 0.56,
    brightKnee: 0.46,
    resolveLayout: resolveFireLayout,
    getLighting: getEmberSnapLighting,
    renderBack: renderEmberSnapBack,
    renderFront: renderEmberSnapFront,
  });

  registerHybridVfx('phoenix-sweep', {
    name: 'Phoenix Sweep',
    duration: PHOENIX_DUR,
    side: 'enemy',
    bloomWide: 0.50,
    bloomTight: 0.24,
    backBloomWide: 0.54,
    backBloomTight: 0.22,
    brightThresh: 0.90,
    brightKnee: 0.38,
    resolveLayout: resolveFireLayout,
    getLighting: getPhoenixSweepLighting,
    renderBack: renderPhoenixSweepBack,
    renderFront: renderPhoenixSweepFront,
  });

  registerHybridVfx('basilisk-fire-breath', {
    name: 'Fire Breath',
    duration: BASILISK_DUR,
    side: 'ally',
    bloomWide: 0.72,
    bloomTight: 0.34,
    backBloomWide: 0.60,
    backBloomTight: 0.24,
    brightThresh: 0.62,
    brightKnee: 0.44,
    resolveLayout: resolveFireLayout,
    getLighting: getBasiliskFireBreathLighting,
    renderBack: renderBasiliskFireBreathBack,
    renderFront: renderBasiliskFireBreathFront,
  });
}
