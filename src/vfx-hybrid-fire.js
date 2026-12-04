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

function drawSafeSparkNeedle(p, hexColor, x0, y0, x1, y1, lightCol = null) {
  p.line(
    clamp(x0, 2, 477), clamp(y0, 2, 267),
    clamp(x1, 2, 477), clamp(y1, 2, 267),
    hexColor, lightCol,
  );
}

function resolveFireLayout(fx, cam = null) {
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
// 1. EMBER SNAP — "Kindle Ignition Snap" (1.35s, Single-Target Fire)
// ============================================================================
const EMBER_SNAP_DUR = 1.35;

function evalEmberSnapEnvelope(t) {
  const pinch = smoothstep(0.00, 0.06, t) * (1 - smoothstep(0.20, 0.27, t));
  const snapDt = t - 0.24;
  const snapPulse = snapDt >= -0.02 && snapDt < 0.14
    ? Math.sin(clamp((snapDt + 0.02) / 0.16, 0, 1) * Math.PI)
    : 0;
  const whipIn = smoothstep(0.22, 0.30, t);
  const whipOut = 1 - smoothstep(1.10, 1.32, t);
  const flameEnv = whipIn * whipOut;
  const dissolve = smoothstep(0.88, 1.24, t);
  const groundFade = smoothstep(0.02, 0.18, t) * (1 - smoothstep(0.95, 1.32, t));
  return { pinch, snapPulse, flameEnv, dissolve, groundFade };
}

function getEmberSnapLighting(_fx, realT, L) {
  if (realT < 0 || realT >= EMBER_SNAP_DUR) return null;
  const { pinch, snapPulse, flameEnv, groundFade } = evalEmberSnapEnvelope(realT);

  const dimIn = smoothstep(0.02, 0.14, realT);
  const dimOut = 1 - smoothstep(0.96, 1.32, realT);
  const strength = clamp((0.46 * dimIn + 0.22 * snapPulse) * dimOut, 0, 0.72);
  const skyFlash = snapPulse * 0.26;

  const flicker = 0.86 + 0.14 * Math.sin(realT * 42.0 + L.seed * 1.7);
  const intensity = clamp(pinch * 0.35 + snapPulse * 0.95 + flameEnv * 0.82, 0, 1.15);

  const floorLights = [];
  if (groundFade > 0.02 || snapPulse > 0.02) {
    floorLights.push({
      x: L.tx,
      y: L.ty + 2,
      radius: 0.22 + snapPulse * 0.08,
      r: 1.0,
      g: 0.44 + snapPulse * 0.18,
      b: 0.12,
      power: clamp(groundFade * 0.62 + snapPulse * 0.45, 0, 1.0),
    });
  }

  return {
    dimBoost: 0.24,
    mood: {
      tint: [0.42, 0.24, 0.20],
      dimBoost: 0.24,
      side: 'enemy',
      strength,
      skyFlash,
    },
    floorLights,
    elementLight: {
      x: L.tx,
      radius: 170,
      intensity,
      flash: snapPulse * 0.95,
      flicker,
      rimColor: [255, 186, 72],
      coreColor: [255, 96, 26],
      tintColor: [255, 130, 44],
    },
  };
}

function renderEmberSnapBack(ctx, L, realT) {
  const { passes, pixFrame, pixPainter, PIXELFX_CORE } = ctx;
  const { pinch, snapPulse, flameEnv, dissolve, groundFade } = evalEmberSnapEnvelope(realT);
  const s = L.seed * 13.7;

  // 1) Tilted glowing scorch rune & hairline magma fissure under target feet
  if (groundFade > 0.01) {
    passes.drawPerspectiveGroundSeal(ctx.st, {
      x: L.tx2,
      y: L.ty2 + 4,
      z: -36,
      rx: 1.04,
      radius: lerp(62, 84, smoothstep(0.00, 0.26, realT)),
      rotOuter: realT * 0.9 + s,
      rotInner: -realT * 1.4 - s,
      reveal: smoothstep(0.00, 0.20, realT),
      erode: smoothstep(0.92, 1.32, realT),
      alpha: groundFade * 0.72,
      outerCol: [1.85, 0.48, 0.12],
      innerCol: [2.4, 1.18, 0.26],
      nodeCol: [3.0, 2.0, 0.72],
      pulse: snapPulse,
    });

    passes.drawMagmaFissures(ctx.st, {
      cx: L.tx2,
      cy: L.ty2 + 6,
      amt: clamp(pinch * 0.36 + snapPulse * 0.65 + groundFade * 0.45, 0, 0.95),
      color: [1.65, 0.48, 0.11],
      time: realT,
    });
  }

  // 2) Chiaroscuro billowing dark charcoal smoke behind target
  const smokePre = smoothstep(0.03, 0.18, realT) * (1 - smoothstep(0.22, 0.34, realT)) * 0.36;
  const smokeBloom = smoothstep(0.23, 0.34, realT) * (1 - smoothstep(0.94, 1.32, realT));
  const smokeAlpha = Math.max(smokePre, smokeBloom * 0.88);
  if (smokeAlpha > 0.01) {
    passes.drawVolumetricSmokeOrMist(ctx.st, {
      cx: L.tx2 + 12,
      cy: L.tcY2 - 14,
      hw: lerp(78, 148, smoothstep(0.22, 0.62, realT)),
      hh: lerp(56, 118, smoothstep(0.22, 0.62, realT)),
      rot: -0.18,
      time: realT * 1.25,
      alpha: smokeAlpha,
      seed: 2.3 + L.seed * 0.41,
      darkCol: [0.05, 0.03, 0.04],
      rimCol: [0.55, 0.14, 0.03],
      riseSpeed: -0.48,
      erode: smoothstep(0.92, 1.32, realT),
    });
    if (smokeBloom > 0.05) {
      passes.drawVolumetricSmokeOrMist(ctx.st, {
        cx: L.tx2 - 18,
        cy: L.tcY2 + 6,
        hw: 108,
        hh: 82,
        rot: 0.24,
        time: realT * 1.1,
        alpha: smokeBloom * 0.68,
        seed: 5.9 + L.seed * 0.37,
        darkCol: [0.05, 0.03, 0.04],
        rimCol: [0.55, 0.14, 0.03],
        riseSpeed: -0.38,
        erode: smoothstep(0.94, 1.32, realT),
      });
    }
  }

  // 3) Back-wrap billowing fire plume & crooked flame lick behind target silhouette for 3D depth
  if (flameEnv > 0.02 && dissolve < 0.98) {
    const { sculptedFlameRibbon, volumetricFirePlume } = PIXELFX_CORE;
    const grow = easeOutCubic(smoothstep(0.22, 0.42, realT));
    const lift = smoothstep(0.24, 1.24, realT) * 14;
    volumetricFirePlume(pixPainter, L.tx - 8, L.ty - 4 - lift * 0.25, 34 * grow * flameEnv, 46 * grow * flameEnv, {
      time: realT * 2.8,
      seed: L.seed + 3,
      dir: -Math.PI / 2 + 0.22,
      tilt: 0.28,
      dissolve,
      pal: FIRE_TONGUE_PAL,
      emit: 0.72 * flameEnv,
      curl: 0.34,
      lobes: 4,
    });
    const backPts = [
      [L.tx - 16, L.ty - 4 - lift * 0.2, 13.5 * flameEnv],
      [L.tx - 22, L.tcY + 4 - lift * 0.5, 11.0 * flameEnv],
      [L.tx - 6, L.tcY - 18 * grow - lift * 0.8, 7.5 * flameEnv],
      [L.tx + 14, L.tcY - 34 * grow - lift, 3.2 * flameEnv],
    ];
    sculptedFlameRibbon(pixPainter, backPts, {
      width: 13.0,
      taper: 0.80,
      curl: 3.4,
      time: realT * 2.9,
      seed: L.seed + 7,
      dissolve,
      pal: FIRE_TONGUE_PAL,
      emit: 0.75 * flameEnv,
      asym: -0.38,
    });
    clearOuterBorder(pixFrame);
    ctx.uploadPixelfxFrame(pixFrame);
  }
}

function renderEmberSnapFront(ctx, L, realT) {
  const { passes, pixFrame, pixPainter, PIXELFX_CORE } = ctx;
  const { sculptedFlameRibbon, volumetricFirePlume, specularShardPane } = PIXELFX_CORE;
  const { pinch, snapPulse, flameEnv, dissolve } = evalEmberSnapEnvelope(realT);

  let drewPix = false;

  // Beat 1 (0.00-0.25s): Vacuum Pinch — 3 smooth, thick-to-tapered curling ember wisps spiraling cleanly into a tight pinch star
  if (realT < 0.26 && pinch > 0.01) {
    drewPix = true;
    const u = clamp(realT / 0.23, 0, 1);
    const pull = easeInOutQuad(u);
    const origins = [
      [-38, -26, -18, -26, -6, -12],
      [36, 12, 22, 18, 8, 10],
      [-26, 20, -18, 4, -8, -6],
    ];
    for (let i = 0; i < origins.length; i++) {
      const [ox, oy, c1x, c1y, c2x, c2y] = origins[i];
      const sc = 1 - pull * 0.84;
      const sx = L.tx + ox * sc;
      const sy = L.tcY + oy * sc;
      const m1x = L.tx + c1x * sc;
      const m1y = L.tcY + c1y * sc;
      const m2x = L.tx + c2x * sc;
      const m2y = L.tcY + c2y * sc;
      sculptedFlameRibbon(pixPainter, [
        [sx, sy, 6.8 * (1 - pull * 0.35)],
        [m1x, m1y, 5.4 * (1 - pull * 0.25)],
        [m2x, m2y, 3.8],
        [L.tx, L.tcY, 1.8],
      ], {
        width: 6.4,
        taper: 0.78,
        curl: 1.5 * (1 - pull * 0.6),
        time: realT * 3.0 + i,
        seed: L.seed + i * 11,
        pal: FIRE_HOT_PAL,
        emit: 0.82,
        asym: i % 2 ? 0.32 : -0.32,
      });
    }
    // Tight blazing white-gold pinch star at convergence
    const needleLen = lerp(5, 16, pull);
    drawSafeSparkNeedle(pixPainter, '#fff4b0', L.tx - needleLen, L.tcY + 2, L.tx + needleLen, L.tcY - 2, '#ffffff');
    drawSafeSparkNeedle(pixPainter, '#ffffff', L.tx - 2, L.tcY - needleLen * 0.55, L.tx + 2, L.tcY + needleLen * 0.55, '#fff4b0');
  }

  // Beat 3 & 4 (0.22-1.35s): Lush Whipping Flame Crown (volumetric billows + 3 broad S-curving painterly fire tongues)
  if (flameEnv > 0.01 && dissolve < 0.99) {
    drewPix = true;
    const grow = easeOutCubic(smoothstep(0.22, 0.38, realT));
    const lift = smoothstep(0.24, 1.28, realT) * 16;
    const sw = Math.sin(realT * 9.5 + L.seed) * 3.0;

    // Central asymmetric billowing flame crown base
    volumetricFirePlume(pixPainter, L.tx + 2, L.ty - 4 - lift * 0.25, 42 * grow * flameEnv, 58 * grow * flameEnv, {
      time: realT * 3.1,
      seed: L.seed + 13,
      dir: -Math.PI / 2 + 0.28,
      tilt: 0.32,
      dissolve,
      pal: FIRE_TONGUE_PAL,
      emit: 0.90 * flameEnv,
      curl: 0.36,
      lobes: 4,
    });

    // Tongue 1 (Primary broad S-curving diagonal whip upward-right)
    const t1 = [
      [L.tx - 16, L.ty - 4 - lift * 0.15, 17.5 * flameEnv],
      [L.tx - 4 + sw * 0.4, L.tcY + 10 - lift * 0.4, 14.5 * flameEnv],
      [L.tx + 14 * grow - sw * 0.3, L.tcY - 12 * grow - lift * 0.7, 10.2 * flameEnv],
      [L.tx + 36 * grow + sw * 0.6, L.tcY - 46 * grow - lift, 3.8 * flameEnv],
    ];
    sculptedFlameRibbon(pixPainter, t1, {
      width: 16.5,
      taper: 0.80,
      curl: 3.6,
      time: realT * 3.2,
      seed: L.seed + 19,
      dissolve,
      pal: FIRE_TONGUE_PAL,
      emit: 0.92 * flameEnv,
      asym: 0.44,
    });

    // Tongue 2 (Counter-curling inner hot whip)
    const t2 = [
      [L.tx + 12, L.ty - 8 - lift * 0.2, 13.5 * flameEnv],
      [L.tx - 10 * grow - sw * 0.4, L.tcY + 2 - lift * 0.5, 11.0 * flameEnv],
      [L.tx + 8 * grow, L.tcY - 22 * grow - lift * 0.8, 7.2 * flameEnv],
      [L.tx + 26 * grow - sw * 0.4, L.tcY - 40 * grow - lift, 3.0 * flameEnv],
    ];
    sculptedFlameRibbon(pixPainter, t2, {
      width: 13.0,
      taper: 0.82,
      curl: 3.2,
      time: realT * 3.5,
      seed: L.seed + 37,
      dissolve: clamp(dissolve * 1.06, 0, 1),
      pal: FIRE_HOT_PAL,
      emit: 0.88 * flameEnv,
      asym: -0.36,
    });

    // Tongue 3 (Low ground-hugging lick)
    const t3 = [
      [L.tx - 24 * grow, L.ty - 2, 11.5 * flameEnv],
      [L.tx + 2, L.ty - 9 - lift * 0.2, 9.6 * flameEnv],
      [L.tx + 26 * grow, L.tcY - 6 * grow - lift * 0.45, 6.4 * flameEnv],
      [L.tx + 42 * grow, L.tcY - 18 * grow - lift * 0.6, 2.8 * flameEnv],
    ];
    sculptedFlameRibbon(pixPainter, t3, {
      width: 11.0,
      taper: 0.80,
      curl: 2.8,
      time: realT * 2.9,
      seed: L.seed + 61,
      dissolve: clamp(dissolve * 1.12, 0, 1),
      pal: FIRE_TONGUE_PAL,
      emit: 0.82 * flameEnv,
      asym: 0.30,
    });
  }

  // Beat 4 (0.72-1.35s): Spinning pixel ember flakes & rising cinders cooling white -> gold -> crimson -> vanish
  if (realT >= 0.30 && realT < 1.33) {
    drewPix = true;
    const rng = mulberry32((L.seed * 997) ^ 0x517cc1b7);
    const count = 22;
    for (let i = 0; i < count; i++) {
      const birth = 0.28 + rng() * 0.62;
      const life = 0.36 + rng() * 0.38;
      const u = (realT - birth) / life;
      if (u <= 0 || u >= 1) continue;

      const ang = -Math.PI * 0.35 + (rng() - 0.5) * 1.45;
      const spd = 22 + rng() * 44;
      const px = L.tx + (rng() - 0.5) * 28 + Math.cos(ang) * spd * u + Math.sin(realT * 7 + i) * 4.5;
      const py = L.tcY + 8 - Math.abs(Math.sin(ang)) * spd * u - u * 28;
      const sz = (3.4 - u * 2.1) * (0.75 + rng() * 0.5);
      const spin = realT * (9 + rng() * 7) + i * 1.1;
      const pal = u < 0.45 ? FIRE_FEATHER_PAL : FIRE_EMBER_COOL_PAL;

      if (sz >= 1.6) {
        specularShardPane(pixPainter, px, py, ang + u * 0.8, spin, sz, pal, (1 - u) * 0.90);
      } else {
        const col = u < 0.35 ? '#fff4b0' : u < 0.7 ? '#ffb01c' : '#b21c10';
        pixPainter.dot(clamp(px, 2, 477), clamp(py, 2, 267), col, u < 0.6 ? '#ffb01c' : null);
      }
    }
  }

  if (drewPix) {
    clearOuterBorder(pixFrame);
    ctx.uploadPixelfxFrame(pixFrame);
  }

  // Beat 2 (0.22-0.42s): Razor-sharp white-gold anamorphic cross-flare + tight crisp heat shockwave ring (zero beach-ball!)
  if (snapPulse > 0.01 || (realT >= 0.22 && realT <= 0.42)) {
    const ringU = clamp((realT - 0.22) / 0.20, 0, 1);
    const ringAlpha = (1 - ringU) * (1 - ringU) * 0.85;
    passes.drawShockwaveAndFlares(ctx.st, {
      cx: L.tx2,
      cy: L.tcY2,
      rot: -0.18,
      flareSize: 225 * snapPulse,
      flareHeight: 11 * snapPulse,
      flareAlpha: snapPulse * 1.05,
      anamorphic: 6.4,
      flareCore: [3.4, 2.8, 1.7],
      flareRay: [2.2, 0.85, 0.22],
      ringSize: lerp(24, 165, easeOutCubic(ringU)),
      ringPos: 0.54,
      ringWidth: 0.042,
      ringAlpha,
      ringCore: [3.2, 2.4, 1.2],
      ringEdge: [2.1, 0.62, 0.16],
    });
  }
}

// ============================================================================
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
// Registration
// ============================================================================
export function registerFireHybridVfx(registerHybridVfx) {
  registerHybridVfx('ember-snap', {
    name: 'Ember Snap',
    duration: EMBER_SNAP_DUR,
    side: 'enemy',
    bloomWide: 0.48,
    bloomTight: 0.24,
    backBloomWide: 0.52,
    backBloomTight: 0.20,
    brightThresh: 0.90,
    brightKnee: 0.38,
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
}
