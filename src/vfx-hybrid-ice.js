// Bespoke Anti-Template Ice Hybrid VFX for Chronicle Keeper & Studio
// 6-layer HD-2D chiaroscuro ice: moonlit blizzard indigo mood -> asymmetrical frost carpet & cold seal
// -> deep freezing abyssal mist -> sapphire-white directional rim-lighting -> 240fps sculpted PixelFX
// crooked jewel-faceted fangs, slanted lances & spinning crystal panes -> diamond cross-flares & cryo rings.

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t, 0, 1), 3);
const easeInQuad = (t) => {
  const u = clamp(t, 0, 1);
  return u * u;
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

// 5-tone chiaroscuro crystal ramps (1px midnight-indigo rim -> deep glacial sapphire -> arctic blue -> vivid cyan -> ice-white ridge)
const ICE_FANG_PAL = ['#050a1e', '#0a2254', '#1b5ec0', '#5ed8ff', '#ffffff'];
const ICE_LANCE_PAL = ['#050a1e', '#0a2254', '#226cd0', '#70e2ff', '#ffffff'];
const ICE_SHARD_PAL = ['#0a2254', '#246ec4', '#76e6ff', '#ffffff'];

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

function drawSafeSparkNeedle(p, hexColor, x0, y0, x1, y1, lightCol = null) {
  p.line(
    clamp(x0, 2, 477), clamp(y0, 2, 267),
    clamp(x1, 2, 477), clamp(y1, 2, 267),
    hexColor, lightCol,
  );
}

function drawSafeDot(p, x, y, hexColor, lightCol = null) {
  p.dot(clamp(x, 2, 477), clamp(y, 2, 267), hexColor, lightCol);
}

function resolveIceLayout(fx, cam = null) {
  const rawAnchors = fx?.anchors?.length ? fx.anchors : [{ x: fx?.x ?? 120, y: fx?.y ?? 202, midY: 24, boss: false }];
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let sumX = 0, sumY = 0, sumCY = 0;
  const anchors = rawAnchors.map((a) => {
    const midY = a.midY ?? 24;
    const cy = a.y - midY;
    if (a.x < minX) minX = a.x;
    if (a.x > maxX) maxX = a.x;
    if (a.y < minY) minY = a.y;
    if (a.y > maxY) maxY = a.y;
    sumX += a.x;
    sumY += a.y;
    sumCY += cy;
    return {
      ...a,
      cy,
      x2: a.x * 2,
      y2: a.y * 2,
      midY2: cy * 2,
    };
  });
  const n = anchors.length;
  const tx = sumX / n;
  const ty = sumY / n;
  const tcY = sumCY / n;
  const sx = fx?.caster?.x ?? 340;
  const sy = fx?.caster?.y ?? 204;

  return {
    anchors,
    minX, maxX, minY, maxY,
    tx, ty, tcY,
    tx2: tx * 2, ty2: ty * 2, tcY2: tcY * 2,
    sx, sy, sx2: sx * 2, sy2: sy * 2,
    cam,
    seed: fx?.seed ?? 1,
    fx,
  };
}

// ============================================================================
// 1. FROST NOVA — "Glacial Fang Shatter" (1.40s, Single-Target Ice)
// ============================================================================
const FROST_NOVA_DUR = 1.40;

// 6 asymmetrical, crooked, multi-faceted jewel fangs (3 back, 3 front) — chunky 1.35x silhouette
const NOVA_FANGS = [
  // Back fangs (behind target)
  { layer: 'back', dx: -25, dy: 2, angle: -Math.PI / 2 + 0.24, len: 56, width: 20, crook: -0.24, delay: 0.00, seedOff: 3 },
  { layer: 'back', dx: 20, dy: 1, angle: -Math.PI / 2 - 0.28, len: 64, width: 23, crook: 0.22, delay: 0.018, seedOff: 11 },
  { layer: 'back', dx: -3, dy: -2, angle: -Math.PI / 2 + 0.09, len: 48, width: 17, crook: -0.18, delay: 0.032, seedOff: 19 },
  // Front fangs (wrapping in front of target)
  { layer: 'front', dx: -17, dy: 7, angle: -Math.PI / 2 + 0.36, len: 45, width: 18, crook: 0.21, delay: 0.012, seedOff: 29 },
  { layer: 'front', dx: 26, dy: 6, angle: -Math.PI / 2 - 0.38, len: 50, width: 19, crook: -0.25, delay: 0.025, seedOff: 37 },
  { layer: 'front', dx: 5, dy: 8, angle: -Math.PI / 2 - 0.11, len: 35, width: 15, crook: 0.17, delay: 0.038, seedOff: 47 },
];

function evalFrostNovaEnvelope(t) {
  const dropEnv = smoothstep(0.00, 0.08, t) * (1 - smoothstep(0.28, 0.36, t));
  const impactDt = t - 0.34;
  const impactPulse = impactDt >= -0.02 && impactDt < 0.16
    ? Math.sin(clamp((impactDt + 0.02) / 0.18, 0, 1) * Math.PI)
    : 0;
  const shatterDt = t - 0.68;
  const shatterPulse = shatterDt >= -0.02 && shatterDt < 0.18
    ? Math.sin(clamp((shatterDt + 0.02) / 0.20, 0, 1) * Math.PI)
    : 0;
  const fangVis = smoothstep(0.30, 0.36, t) * (1 - smoothstep(0.84, 0.92, t));
  const crackAmt = smoothstep(0.56, 0.70, t);
  const dissolveAmt = smoothstep(0.68, 0.89, t);
  const carpetAmt = smoothstep(0.02, 0.26, t) * (1 - smoothstep(0.95, 1.38, t));
  return { dropEnv, impactPulse, shatterPulse, fangVis, crackAmt, dissolveAmt, carpetAmt };
}

function getFrostNovaLighting(_fx, realT, L) {
  if (realT < 0 || realT >= FROST_NOVA_DUR) return null;
  const { dropEnv, impactPulse, shatterPulse, fangVis, carpetAmt } = evalFrostNovaEnvelope(realT);

  const dimIn = smoothstep(0.02, 0.16, realT);
  const dimOut = 1 - smoothstep(0.96, 1.38, realT);
  const strength = clamp((0.48 * dimIn + 0.18 * impactPulse + 0.16 * shatterPulse) * dimOut, 0, 0.72);
  const skyFlash = clamp(impactPulse * 0.24 + shatterPulse * 0.28, 0, 0.42);

  const shimmer = 0.88 + 0.12 * Math.sin(realT * 38.0 + L.seed * 1.9);
  const intensity = clamp(dropEnv * 0.42 + impactPulse * 0.95 + fangVis * 0.65 + shatterPulse * 0.90, 0, 1.15);

  const floorLights = [];
  if (carpetAmt > 0.02 || impactPulse > 0.02) {
    floorLights.push({
      x: L.tx,
      y: L.ty + 2,
      radius: 0.24 + impactPulse * 0.08 + shatterPulse * 0.06,
      r: 0.24 + shatterPulse * 0.25,
      g: 0.74 + impactPulse * 0.18,
      b: 1.0,
      power: clamp(carpetAmt * 0.62 + impactPulse * 0.44 + shatterPulse * 0.35, 0, 1.0),
    });
  }

  return {
    dimBoost: 0.24,
    mood: {
      tint: [0.16, 0.28, 0.48],
      dimBoost: 0.24,
      side: 'enemy',
      strength,
      skyFlash,
    },
    floorLights,
    elementLight: {
      x: L.tx,
      radius: 175,
      intensity,
      flash: clamp(impactPulse * 0.92 + shatterPulse * 0.95, 0, 1.0),
      flicker: shimmer,
      rimColor: [158, 242, 255],
      coreColor: [255, 255, 255],
      tintColor: [42, 120, 200],
    },
  };
}

function drawNovaFangsLayer(ctx, L, realT, layerName) {
  const { pixPainter, PIXELFX_CORE } = ctx;
  const { facetedCrystalFang } = PIXELFX_CORE;
  const { fangVis, crackAmt, dissolveAmt } = evalFrostNovaEnvelope(realT);
  if (fangVis <= 0.01 || dissolveAmt >= 0.99) return false;

  let drew = false;
  for (const f of NOVA_FANGS) {
    if (f.layer !== layerName) continue;
    const grow = easeOutCubic(clamp((realT - (0.31 + f.delay)) / 0.085, 0, 1));
    if (grow <= 0.02) continue;
    drew = true;
    const bx = L.tx + f.dx;
    const by = L.ty + f.dy;
    const curLen = f.len * grow;
    const curWid = f.width * (0.62 + 0.38 * grow);
    facetedCrystalFang(pixPainter, bx, by, f.angle, curLen, curWid, {
      pal: ICE_FANG_PAL,
      crook: f.crook,
      crack: 0.16 + crackAmt * 0.84,
      dissolve: dissolveAmt,
      seed: L.seed + f.seedOff,
      emit: 0.48,
    });

    // Peak-emission specular ridge glint & internal fracture veins just before shatter
    if (grow > 0.85 && dissolveAmt < 0.55) {
      const cs = Math.cos(f.angle);
      const sn = Math.sin(f.angle);
      const tipX = bx + cs * curLen * 0.92;
      const tipY = by + sn * curLen * 0.92;
      drawSafeDot(pixPainter, tipX, tipY, '#ffffff', '#ffffff');
      if (crackAmt > 0.25) {
        const midX = bx + cs * curLen * 0.52;
        const midY = by + sn * curLen * 0.52;
        const px = -sn * curWid * 0.24;
        const py = cs * curWid * 0.24;
        drawSafeSparkNeedle(pixPainter, '#d8faff', midX - px, midY - py, midX + px * 0.7, midY + py * 0.7, '#ffffff');
      }
    }
  }
  return drew;
}

function renderFrostNovaBack(ctx, L, realT) {
  const { passes, pixFrame } = ctx;
  const { dropEnv, impactPulse, carpetAmt } = evalFrostNovaEnvelope(realT);

  // 1) Asymmetrical jagged frost-vein spiderweb racing flat across the floor
  if (carpetAmt > 0.01) {
    const rad = lerp(64, 175, easeOutCubic(smoothstep(0.00, 0.35, realT))) + impactPulse * 18;
    passes.drawFrostCarpet(ctx.st, {
      cx: L.tx2,
      cy: L.ty2 + 6,
      amt: clamp(carpetAmt * 0.92 + impactPulse * 0.25, 0, 1.05),
      radius: rad,
      color: [0.16, 0.62, 1.28],
      coreCol: [1.35, 2.35, 3.05],
      time: realT,
    });
  }

  // 2) Deep freezing abyssal indigo mist hugging the floor behind target for stark Sunlit Glade contrast
  const mistPre = dropEnv * 0.52;
  const mistMain = smoothstep(0.28, 0.42, realT) * (1 - smoothstep(0.95, 1.38, realT)) * 0.92;
  const mistAlpha = Math.max(mistPre, mistMain);
  if (mistAlpha > 0.01) {
    const erode = smoothstep(0.95, 1.38, realT);
    passes.drawVolumetricSmokeOrMist(ctx.st, {
      cx: L.tx2 - 8,
      cy: L.ty2 - 22,
      hw: lerp(78, 158, smoothstep(0.26, 0.74, realT)),
      hh: lerp(42, 92, smoothstep(0.26, 0.74, realT)),
      rot: -0.14,
      time: realT * 1.05,
      alpha: mistAlpha,
      seed: 3.7 + L.seed * 0.33,
      darkCol: [0.02, 0.05, 0.14],
      rimCol: [0.14, 0.48, 0.82],
      riseSpeed: 0.18,
      erode,
    });
    passes.drawVolumetricSmokeOrMist(ctx.st, {
      cx: L.tx2 + 22,
      cy: L.ty2 - 12,
      hw: 106,
      hh: 64,
      rot: 0.18,
      time: realT * 0.95,
      alpha: mistAlpha * 0.74,
      seed: 8.2 + L.seed * 0.29,
      darkCol: [0.02, 0.05, 0.14],
      rimCol: [0.14, 0.48, 0.82],
      riseSpeed: 0.14,
      erode,
    });
  }

  // 3) 3 crooked jewel ice fangs behind target
  if (drawNovaFangsLayer(ctx, L, realT, 'back')) {
    clearOuterBorder(pixFrame);
    ctx.uploadPixelfxFrame(pixFrame);
  }
}

function renderFrostNovaFront(ctx, L, realT) {
  const { passes, pixFrame, pixPainter, PIXELFX_CORE } = ctx;
  const { specularShardPane } = PIXELFX_CORE;
  const { impactPulse } = evalFrostNovaEnvelope(realT);

  let drewPix = false;

  // Beat 1 (0.00-0.32s): Sub-zero drop converging frost needles
  if (realT < 0.34) {
    drewPix = true;
    const u = clamp(realT / 0.32, 0, 1);
    const pull = easeInQuad(u);
    const rng = mulberry32(L.seed * 89 + 7);
    for (let i = 0; i < 8; i++) {
      const ang = (i / 8) * Math.PI * 2 + (rng() - 0.5) * 0.45;
      const dist = lerp(42 + rng() * 14, 3, pull);
      const sx = L.tx + Math.cos(ang) * dist;
      const sy = L.tcY + Math.sin(ang) * dist * 0.62;
      const ex = L.tx + Math.cos(ang) * Math.max(2, dist - 7 * (1 - pull * 0.5));
      const ey = L.tcY + Math.sin(ang) * Math.max(2, dist - 7 * (1 - pull * 0.5)) * 0.62;
      drawSafeSparkNeedle(pixPainter, i % 2 === 0 ? '#8ef0ff' : '#ffffff', sx, sy, ex, ey, '#ffffff');
    }
  }

  // Beat 2 (0.31-0.89s): 3 crooked jewel ice fangs wrapping in front of target
  if (drawNovaFangsLayer(ctx, L, realT, 'front')) {
    drewPix = true;
  }

  // Beat 3 (0.68-1.38s): Diamond shatter — 20 tumbling spinning flat crystal panes + diamond dust
  if (realT >= 0.67 && realT <= 1.38) {
    drewPix = true;
    const u = clamp((realT - 0.67) / 0.70, 0, 1);
    const rng = mulberry32(L.seed * 149 + 23);
    for (let i = 0; i < 20; i++) {
      const baseAng = -Math.PI * 0.92 + rng() * Math.PI * 1.84;
      const speed = 26 + rng() * 52;
      const ox = (rng() - 0.5) * 26;
      const oy = -4 - rng() * 28;
      const px = L.tx + ox + Math.cos(baseAng) * speed * easeOutCubic(u);
      const py = L.ty + oy + Math.sin(baseAng) * speed * 0.58 * easeOutCubic(u) + 18 * u * u;
      const sz = (3.4 + rng() * 2.8) * (1 - u * 0.72);
      const spin = realT * (10 + rng() * 11) + i * 1.3;
      if (sz >= 1.55) {
        specularShardPane(pixPainter, px, py, baseAng * 0.4 + u * 1.4, spin, sz, ICE_SHARD_PAL, (1 - u) * 0.74);
      } else if (u < 0.94) {
        drawSafeDot(pixPainter, px, py, i % 3 === 0 ? '#ffffff' : '#72e8ff', i % 3 === 0 ? '#ffffff' : null);
      }
    }
  }

  if (drewPix) {
    clearOuterBorder(pixFrame);
    ctx.uploadPixelfxFrame(pixFrame);
  }

  // Cryo-pressure shockwave at 0.34s eruption & blinding diamond cross-flare at 0.68s shatter
  if (impactPulse > 0.01) {
    const u = clamp((realT - 0.32) / 0.22, 0, 1);
    passes.drawShockwaveAndFlares(ctx.st, {
      cx: L.tx2,
      cy: L.ty2 - 12,
      rot: -0.14,
      flareSize: 155 * impactPulse,
      flareHeight: 16 * impactPulse,
      flareAlpha: impactPulse * 0.90,
      anamorphic: 5.2,
      flareCore: [2.6, 3.0, 3.6],
      flareRay: [0.45, 1.7, 2.9],
      ringSize: lerp(26, 185, easeOutCubic(u)),
      ringPos: 0.52,
      ringWidth: 0.055,
      ringAlpha: (1 - u) * (1 - u) * 0.56,
      ringCore: [1.8, 2.6, 3.4],
      ringEdge: [0.32, 1.25, 2.50],
    });
  }

  const shDt = realT - 0.67;
  if (shDt >= 0 && shDt < 0.30) {
    const u = clamp(shDt / 0.30, 0, 1);
    const fEnv = Math.sin(clamp(u / 0.45, 0, 1) * Math.PI) * (1 - u * 0.6);
    passes.drawShockwaveAndFlares(ctx.st, {
      cx: L.tx2,
      cy: L.tcY2 - 8,
      rot: 0.08,
      flareSize: 295 * fEnv,
      flareHeight: 26 * fEnv,
      flareAlpha: fEnv * 1.15,
      anamorphic: 5.6,
      flareCore: [3.2, 3.5, 4.0],
      flareRay: [0.58, 2.0, 3.3],
      ringSize: lerp(30, 225, easeOutCubic(u)),
      ringPos: 0.54,
      ringWidth: 0.055,
      ringAlpha: (1 - u) * (1 - u) * 0.60,
      ringCore: [1.9, 2.7, 3.5],
      ringEdge: [0.35, 1.35, 2.60],
    });
    // Vertical cross-ray for true 4-point diamond star
    passes.drawShockwaveAndFlares(ctx.st, {
      cx: L.tx2,
      cy: L.tcY2 - 8,
      rot: Math.PI * 0.5 + 0.08,
      flareSize: 195 * fEnv,
      flareHeight: 18 * fEnv,
      flareAlpha: fEnv * 0.92,
      anamorphic: 4.5,
      flareCore: [3.0, 3.4, 3.9],
      flareRay: [0.50, 1.8, 3.1],
    });
  }
}

// ============================================================================
// 2. GLACIAL HAILSTORM — "Absolute Zero Tempest" (4.10s, Flagship AoE Ice)
//    Synced waveTimes: [1.28, 1.70, 2.18, 2.62, 3.06]
// ============================================================================
const HAILSTORM_DUR = 4.10;
const HAIL_WAVE_TIMES = [1.28, 1.70, 2.18, 2.62, 3.06];

// Slanted blizzard lances for Waves 1-4 (split back & front so lances surround enemies)
const HAIL_LANCES = [
  // Wave 1 (1.28s)
  { hitT: 1.28, layer: 'back', dx: -44, dy: -4, angle: 1.98, len: 42, width: 13, crook: -0.18, seed: 101 },
  { hitT: 1.31, layer: 'front', dx: 14, dy: 4, angle: 2.04, len: 46, width: 14, crook: 0.21, seed: 107 },
  { hitT: 1.34, layer: 'front', dx: -16, dy: 7, angle: 1.95, len: 36, width: 12, crook: -0.16, seed: 113 },
  // Wave 2 (1.70s)
  { hitT: 1.70, layer: 'back', dx: 34, dy: -6, angle: 2.05, len: 48, width: 15, crook: 0.22, seed: 127 },
  { hitT: 1.73, layer: 'front', dx: -32, dy: 5, angle: 1.96, len: 44, width: 13, crook: -0.20, seed: 131 },
  { hitT: 1.76, layer: 'back', dx: -6, dy: -3, angle: 2.01, len: 38, width: 12, crook: 0.17, seed: 137 },
  // Wave 3 (2.18s)
  { hitT: 2.18, layer: 'front', dx: 42, dy: 3, angle: 2.06, len: 50, width: 15, crook: -0.22, seed: 149 },
  { hitT: 2.21, layer: 'back', dx: -24, dy: -5, angle: 1.97, len: 46, width: 14, crook: 0.19, seed: 157 },
  { hitT: 2.24, layer: 'front', dx: 4, dy: 8, angle: 2.02, len: 40, width: 13, crook: -0.18, seed: 163 },
  // Wave 4 (2.62s)
  { hitT: 2.62, layer: 'back', dx: -40, dy: -2, angle: 1.99, len: 52, width: 16, crook: 0.23, seed: 173 },
  { hitT: 2.65, layer: 'front', dx: 24, dy: 6, angle: 2.05, len: 48, width: 14, crook: -0.21, seed: 181 },
  { hitT: 2.68, layer: 'front', dx: -8, dy: 5, angle: 2.00, len: 42, width: 13, crook: 0.18, seed: 191 },
];

function getHailstormLighting(_fx, realT, L) {
  if (realT < 0 || realT >= HAILSTORM_DUR) return null;

  const dimIn = smoothstep(0.02, 0.36, realT);
  const dimOut = 1 - smoothstep(3.45, 4.08, realT);
  const shadowDrop = smoothstep(2.84, 2.98, realT) * (1 - smoothstep(3.04, 3.22, realT));

  let waveFlash = 0;
  let nearestImpactX = L.tx;
  for (let i = 0; i < HAIL_WAVE_TIMES.length; i++) {
    const wt = HAIL_WAVE_TIMES[i];
    const dt = realT - wt;
    if (dt >= -0.02 && dt < 0.22) {
      const p = Math.sin(clamp((dt + 0.02) / 0.24, 0, 1) * Math.PI);
      const scale = i === 4 ? 1.0 : 0.72;
      if (p * scale > waveFlash) {
        waveFlash = p * scale;
        nearestImpactX = L.tx + (i === 0 ? -18 : i === 1 ? 14 : i === 2 ? 22 : i === 3 ? -12 : 0);
      }
    }
  }

  const strength = clamp((0.56 * dimIn + 0.22 * shadowDrop + 0.14 * waveFlash) * dimOut, 0, 0.78);
  const skyFlash = clamp(waveFlash * 0.36, 0, 0.42);
  const shimmer = 0.88 + 0.12 * Math.sin(realT * 34.0 + L.seed * 1.3);
  const floorBase = smoothstep(0.08, 0.85, realT) * (1 - smoothstep(3.45, 4.08, realT));
  const intensity = clamp(floorBase * 0.58 + waveFlash * 0.95, 0, 1.18);

  const floorLights = [];
  if (floorBase > 0.02 || waveFlash > 0.02) {
    floorLights.push({
      x: L.tx,
      y: L.ty + 6,
      radius: 0.38 + waveFlash * 0.09,
      r: 0.22 + waveFlash * 0.28,
      g: 0.72 + waveFlash * 0.22,
      b: 1.0,
      power: clamp(floorBase * 0.58 + waveFlash * 0.48, 0, 1.0),
    });
  }

  return {
    dimBoost: 0.28,
    mood: {
      tint: [0.14, 0.24, 0.44],
      dimBoost: 0.28,
      side: 'enemy',
      strength,
      skyFlash,
    },
    floorLights,
    elementLight: {
      x: nearestImpactX,
      radius: 265,
      intensity,
      flash: waveFlash,
      flicker: shimmer,
      rimColor: [158, 242, 255],
      coreColor: [255, 255, 255],
      tintColor: [42, 120, 200],
    },
  };
}

function drawImpalingLance(ctx, lance, L, realT) {
  const { pixPainter, PIXELFX_CORE } = ctx;
  const { facetedCrystalFang, specularShardPane } = PIXELFX_CORE;

  const flightStart = lance.hitT - 0.15;
  const embedEnd = lance.hitT + 0.17;
  const shatterEnd = lance.hitT + 0.44;
  if (realT < flightStart || realT > shatterEnd) return false;

  const impX = L.tx + lance.dx;
  const impY = L.ty + lance.dy;
  const cs = Math.cos(lance.angle);
  const sn = Math.sin(lance.angle);
  // Tip sits slightly embedded at (impX, impY); base is up-right along -angle
  const endBaseX = impX - cs * lance.len * 0.90;
  const endBaseY = impY - sn * lance.len * 0.90;

  if (realT < lance.hitT) {
    // Screaming downward plunge along slanted blizzard vector
    const u = clamp((realT - flightStart) / 0.15, 0, 1);
    const travel = lerp(128, 0, easeInQuad(u));
    const bx = endBaseX - cs * travel;
    const by = endBaseY - sn * travel;
    facetedCrystalFang(pixPainter, bx, by, lance.angle, lance.len, lance.width, {
      pal: ICE_LANCE_PAL,
      crook: lance.crook,
      crack: 0.12,
      dissolve: 0,
      seed: lance.seed,
      emit: 0.56,
    });
    // Velocity streak & cold sonic wake behind lance tail
    drawSafeSparkNeedle(pixPainter, '#9ef2ff', bx, by, bx - cs * 28, by - sn * 28, '#ffffff');
    drawSafeSparkNeedle(pixPainter, '#4eb8ff', bx - sn * 4, by + cs * 4, bx - cs * 18 - sn * 4, by - sn * 18 + cs * 4, null);
    return true;
  }

  if (realT <= embedEnd + 0.14) {
    // Impaled in frozen ground -> crack -> shatter
    const crack = smoothstep(lance.hitT + 0.05, embedEnd + 0.04, realT);
    const dissolve = smoothstep(embedEnd - 0.01, embedEnd + 0.14, realT);
    if (dissolve < 0.98) {
      facetedCrystalFang(pixPainter, endBaseX, endBaseY, lance.angle, lance.len, lance.width, {
        pal: ICE_LANCE_PAL,
        crook: lance.crook,
        crack: 0.18 + crack * 0.82,
        dissolve,
        seed: lance.seed,
        emit: 0.56,
      });
      if (crack > 0.2 && dissolve < 0.6) {
        const midX = endBaseX + cs * lance.len * 0.52;
        const midY = endBaseY + sn * lance.len * 0.52;
        drawSafeDot(pixPainter, midX, midY, '#ffffff', '#ffffff');
      }
    }
  }

  // Directional frost shatter burst (spinning crystal panes)
  if (realT >= lance.hitT && realT <= shatterEnd) {
    const su = clamp((realT - lance.hitT) / 0.44, 0, 1);
    const rng = mulberry32(lance.seed * 37);
    for (let i = 0; i < 6; i++) {
      const ang = -Math.PI * 0.85 + rng() * Math.PI * 1.4;
      const spd = 16 + rng() * 28;
      const sx = impX + Math.cos(ang) * spd * easeOutCubic(su);
      const sy = impY - 4 + Math.sin(ang) * spd * 0.6 * easeOutCubic(su) + 10 * su * su;
      const sz = (2.8 + rng() * 2.0) * (1 - su * 0.65);
      if (sz >= 1.55) {
        specularShardPane(pixPainter, sx, sy, ang + su, realT * 12 + i, sz, ICE_SHARD_PAL, (1 - su) * 0.72);
      }
    }
  }

  return true;
}

function renderHailstormBack(ctx, L, realT) {
  const { passes, pixFrame, pixPainter, PIXELFX_CORE } = ctx;
  const { facetedCrystalFang } = PIXELFX_CORE;

  // 1) Wide tilted 3D-perspective frozen glacier floor + cold rune seal
  const floorFade = smoothstep(0.04, 0.45, realT) * (1 - smoothstep(3.48, 4.08, realT));
  let pulse = 0;
  for (const wt of HAIL_WAVE_TIMES) {
    const dt = realT - wt;
    if (dt >= 0 && dt < 0.24) pulse = Math.max(pulse, 1 - dt / 0.24);
  }

  if (floorFade > 0.01) {
    passes.drawFrostCarpet(ctx.st, {
      cx: L.tx2,
      cy: L.ty2 + 10,
      amt: clamp(floorFade * (0.72 + pulse * 0.35), 0, 1.08),
      radius: lerp(150, 295, smoothstep(0.04, 1.05, realT)),
      color: [0.16, 0.60, 1.25],
      coreCol: [1.35, 2.35, 3.05],
      time: realT,
    });

    passes.drawPerspectiveGroundSeal(ctx.st, {
      x: L.tx2,
      y: L.ty2 + 10,
      z: -44,
      rx: 1.04,
      radius: 210,
      rotOuter: realT * 0.48,
      rotInner: -realT * 0.85,
      reveal: smoothstep(0.04, 0.65, realT),
      erode: smoothstep(3.45, 4.08, realT),
      alpha: floorFade * 0.24,
      outerCol: [0.16, 0.50, 1.15],
      innerCol: [0.32, 0.95, 1.65],
      nodeCol: [0.95, 1.85, 2.45],
      pulse,
    });
  }

  // 2) Howling diagonal wind-driven freezing mist sheets (zero flat overhead ovals!)
  const stormMist = smoothstep(0.06, 0.55, realT) * (1 - smoothstep(3.42, 4.08, realT));
  if (stormMist > 0.01) {
    const erode = smoothstep(3.42, 4.08, realT);
    const mistSheets = [
      { cx: L.tx2 - 65, cy: L.tcY2 - 42, hw: 235, hh: 118, rot: -0.34, seed: 4.1, a: 0.78 },
      { cx: L.tx2 + 48, cy: L.tcY2 - 14, hw: 215, hh: 108, rot: -0.28, seed: 9.6, a: 0.68 },
      { cx: L.tx2 - 12, cy: L.ty2 - 22, hw: 250, hh: 88, rot: -0.20, seed: 14.3, a: 0.74 },
    ];
    for (const m of mistSheets) {
      passes.drawVolumetricSmokeOrMist(ctx.st, {
        cx: m.cx,
        cy: m.cy,
        hw: m.hw,
        hh: m.hh,
        rot: m.rot,
        time: realT * 1.45,
        alpha: stormMist * m.a,
        seed: m.seed + L.seed * 0.27,
        darkCol: [0.04, 0.08, 0.16],
        rimCol: [0.18, 0.55, 0.85],
        riseSpeed: 0.22,
        erode,
      });
    }
  }

  // 3) Back-layer slanted ice lances + rear shoulder spire of Cathedral Glacier Monolith
  let drewPix = false;
  for (const lance of HAIL_LANCES) {
    if (lance.layer !== 'back') continue;
    if (drawImpalingLance(ctx, lance, L, realT)) drewPix = true;
  }

  // Monolith rear-left shoulder spire (2.94 - 3.38s): slams at 3.06s, fractures intensely, SHATTERS COMPLETELY by 3.38s
  if (realT >= 2.94 && realT <= 3.38) {
    const u = clamp((realT - 2.94) / 0.12, 0, 1);
    const crack = smoothstep(3.10, 3.28, realT);
    const dissolve = smoothstep(3.22, 3.38, realT);
    if (dissolve < 0.98) {
      drewPix = true;
      const ang = 2.02;
      const len = 74;
      const impX = L.tx - 26;
      const impY = L.ty + 2;
      const travel = lerp(155, 0, easeInQuad(u));
      const bx = impX - Math.cos(ang) * (len * 0.88 + travel);
      const by = impY - Math.sin(ang) * (len * 0.88 + travel);
      facetedCrystalFang(pixPainter, bx, by, ang, len, 24, {
        pal: ICE_FANG_PAL,
        crook: -0.20,
        crack: 0.18 + crack * 0.82,
        dissolve,
        seed: L.seed + 313,
        emit: 0.46,
      });
    }
  }

  if (drewPix) {
    clearOuterBorder(pixFrame);
    ctx.uploadPixelfxFrame(pixFrame);
  }
}

function renderHailstormFront(ctx, L, realT) {
  const { passes, pixFrame, pixPainter, PIXELFX_CORE } = ctx;
  const { facetedCrystalFang, specularShardPane } = PIXELFX_CORE;

  let drewPix = false;

  // 1) Diagonal blizzard wind-streaks & snow needles tearing across sky (0.04 - 3.92s)
  if (realT >= 0.04 && realT <= 3.92) {
    drewPix = true;
    const windFade = smoothstep(0.04, 0.35, realT) * (1 - smoothstep(3.45, 3.92, realT));
    const rng = mulberry32(L.seed * 61 + 19);
    const count = realT < 3.40 ? 22 : 12;
    const dx = Math.cos(2.02);
    const dy = Math.sin(2.02);
    for (let i = 0; i < count; i++) {
      const phase = rng();
      const speed = 155 + rng() * 140;
      const tLoop = (realT * (speed / 240) + phase) % 1;
      const startX = L.tx + 95 - (rng() - 0.35) * 190;
      const startY = 18 + rng() * 36;
      const px = startX + dx * tLoop * 220;
      const py = startY + dy * tLoop * 220;
      if (px < 8 || px > 470 || py < 8 || py > 260) continue;
      if (windFade < 0.15 && i % 2 === 1) continue;
      const len = (7 + rng() * 11) * windFade;
      if (len >= 2) {
        drawSafeSparkNeedle(
          pixPainter,
          i % 3 === 0 ? '#e4fbff' : '#74dcff',
          px, py, px - dx * len, py - dy * len,
          i % 4 === 0 ? '#ffffff' : null,
        );
      }
    }
  }

  // 2) Front-layer slanted ice lances (Waves 1-4)
  for (const lance of HAIL_LANCES) {
    if (lance.layer !== 'front') continue;
    if (drawImpalingLance(ctx, lance, L, realT)) drewPix = true;
  }

  // 3) Wave 5 (3.06s): Colossal Crooked Cathedral-Spire Glacier Monolith — fractures 3.12-3.30s & SHATTERS COMPLETELY by 3.38s!
  if (realT >= 2.94 && realT <= 3.38) {
    const u = clamp((realT - 2.94) / 0.12, 0, 1);
    const crack = smoothstep(3.10, 3.28, realT);
    const dissolve = smoothstep(3.22, 3.38, realT);
    if (dissolve < 0.98) {
      drewPix = true;
      const travel = lerp(165, 0, easeInQuad(u));
      const spires = [
        // Main colossal crooked spire
        { dx: 2, dy: 6, angle: 2.00, len: 108, width: 36, crook: 0.19, seed: 401 },
        // Foreground-right jagged shoulder spire
        { dx: 26, dy: 9, angle: 2.07, len: 64, width: 21, crook: -0.22, seed: 409 },
      ];
      for (const sp of spires) {
        const cs = Math.cos(sp.angle);
        const sn = Math.sin(sp.angle);
        const bx = (L.tx + sp.dx) - cs * (sp.len * 0.88 + travel);
        const by = (L.ty + sp.dy) - sn * (sp.len * 0.88 + travel);
        facetedCrystalFang(pixPainter, bx, by, sp.angle, sp.len, sp.width, {
          pal: ICE_FANG_PAL,
          crook: sp.crook,
          crack: 0.18 + crack * 0.82,
          dissolve,
          seed: L.seed + sp.seed,
          emit: 0.48,
        });

        // Internal aurora glint veins & specular tip highlight
        if (dissolve < 0.55) {
          const tipX = bx + cs * sp.len * 0.92;
          const tipY = by + sn * sp.len * 0.92;
          drawSafeDot(pixPainter, tipX, tipY, '#ffffff', '#ffffff');
          const v0x = bx + cs * sp.len * 0.35;
          const v0y = by + sn * sp.len * 0.35;
          const v1x = bx + cs * sp.len * 0.68 - sn * 4;
          const v1y = by + sn * sp.len * 0.68 + cs * 4;
          drawSafeSparkNeedle(pixPainter, '#b8f6ff', v0x, v0y, v1x, v1y, '#ffffff');
        }
      }
    }
  }

  // 4) Monolith radial shatter explosion (3.06-4.08s): 38 tumbling spinning specular diamond panes + sparkling diamond dust
  if (realT >= 3.06 && realT <= 4.08) {
    drewPix = true;
    const u = clamp((realT - 3.06) / 1.02, 0, 1);
    const rng = mulberry32(L.seed * 211 + 59);
    for (let i = 0; i < 38; i++) {
      const ang = -Math.PI * 0.95 + rng() * Math.PI * 1.9;
      const spd = 28 + rng() * 76;
      const ox = (rng() - 0.5) * 48;
      const oy = -8 - rng() * 38;
      const px = L.tx + ox + Math.cos(ang) * spd * easeOutCubic(u);
      const py = L.ty + oy + Math.sin(ang) * spd * 0.56 * easeOutCubic(u) + 18 * u * u;
      const sz = (3.8 + rng() * 3.2) * (1 - u * 0.72);
      const spin = realT * (9 + rng() * 11) + i * 1.1;
      if (sz >= 1.55) {
        specularShardPane(pixPainter, px, py, ang * 0.45 + u * 1.2, spin, sz, ICE_SHARD_PAL, (1 - u) * 0.78);
      } else if (u < 0.95) {
        drawSafeDot(pixPainter, px, py, i % 3 === 0 ? '#ffffff' : '#8cf0ff', i % 3 === 0 ? '#ffffff' : null);
      }
    }
  }

  if (drewPix) {
    clearOuterBorder(pixFrame);
    ctx.uploadPixelfxFrame(pixFrame);
  }

  // 5) Crisp diamond cross-flares & cryo shockwave rings on all 5 synced waves
  const flareEvents = [
    { t0: 1.28, dur: 0.24, cx: L.tx2 - 22, cy: L.ty2 - 8, flareMax: 155, ringMax: 185, rot: -0.18, cross: false },
    { t0: 1.70, dur: 0.24, cx: L.tx2 + 24, cy: L.ty2 - 12, flareMax: 175, ringMax: 205, rot: 0.14, cross: false },
    { t0: 2.18, dur: 0.26, cx: L.tx2 + 32, cy: L.ty2 - 6, flareMax: 195, ringMax: 225, rot: -0.12, cross: false },
    { t0: 2.62, dur: 0.26, cx: L.tx2 - 28, cy: L.ty2 - 10, flareMax: 205, ringMax: 240, rot: 0.16, cross: false },
    { t0: 3.06, dur: 0.40, cx: L.tx2, cy: L.ty2 - 22, flareMax: 390, ringMax: 340, rot: -0.10, cross: true },
  ];
  for (const ev of flareEvents) {
    const dt = realT - ev.t0;
    if (dt < -0.02 || dt > ev.dur) continue;
    const u = clamp((dt + 0.02) / (ev.dur + 0.02), 0, 1);
    const fEnv = Math.sin(clamp(u / 0.50, 0, 1) * Math.PI) * (1 - u * 0.75);
    const rAlpha = (1 - u) * (1 - u) * (ev.cross ? 0.58 : 0.48);
    passes.drawShockwaveAndFlares(ctx.st, {
      cx: ev.cx,
      cy: ev.cy,
      rot: ev.rot,
      flareSize: ev.flareMax * fEnv,
      flareHeight: ev.flareMax * 0.095 * fEnv,
      flareAlpha: fEnv * 1.18,
      anamorphic: 5.8,
      flareCore: [3.2, 3.5, 4.0],
      flareRay: [0.55, 1.95, 3.25],
      ringSize: lerp(28, ev.ringMax, easeOutCubic(u)),
      ringPos: 0.54,
      ringWidth: 0.055,
      ringAlpha: rAlpha,
      ringCore: [1.9, 2.7, 3.5],
      ringEdge: [0.35, 1.35, 2.60],
    });
    if (ev.cross) {
      passes.drawShockwaveAndFlares(ctx.st, {
        cx: ev.cx,
        cy: ev.cy,
        rot: Math.PI * 0.5 + ev.rot,
        flareSize: ev.flareMax * 0.68 * fEnv,
        flareHeight: ev.flareMax * 0.075 * fEnv,
        flareAlpha: fEnv * 0.95,
        anamorphic: 4.6,
        flareCore: [3.0, 3.4, 3.9],
        flareRay: [0.48, 1.80, 3.05],
      });
    }
  }
}

// ============================================================================
// Registration
// ============================================================================
export function registerIceHybridVfx(registerHybridVfx) {
  registerHybridVfx('frost-nova', {
    name: 'Frost Nova',
    duration: FROST_NOVA_DUR,
    side: 'enemy',
    bloomWide: 0.46,
    bloomTight: 0.22,
    backBloomWide: 0.50,
    backBloomTight: 0.20,
    brightThresh: 0.90,
    brightKnee: 0.38,
    resolveLayout: resolveIceLayout,
    getLighting: getFrostNovaLighting,
    renderBack: renderFrostNovaBack,
    renderFront: renderFrostNovaFront,
  });

  registerHybridVfx('glacial-hailstorm', {
    name: 'Glacial Hailstorm',
    duration: HAILSTORM_DUR,
    side: 'enemy',
    bloomWide: 0.48,
    bloomTight: 0.24,
    backBloomWide: 0.52,
    backBloomTight: 0.22,
    brightThresh: 0.90,
    brightKnee: 0.38,
    resolveLayout: resolveIceLayout,
    getLighting: getHailstormLighting,
    renderBack: renderHailstormBack,
    renderFront: renderHailstormFront,
  });
}
