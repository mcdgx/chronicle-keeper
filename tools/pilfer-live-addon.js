// ============================================================================
// Pilfer Live 240fps PIXELFX Renderer & Shared Trajectory
// ============================================================================
const PILFER_W = 480;
const PILFER_H = 270;

const PF_WHITE     = PIXELFX.WHITE;
const PF_VOID      = PIXELFX.hex('#1d1036');
const PF_UMBRAL_DK = PIXELFX.hex('#3a1654');
const PF_PLUM      = PIXELFX.hex('#7d2078');
const PF_MAGE_CRIM = PIXELFX.hex('#c62468');
const PF_BLAZE     = PIXELFX.hex('#ff2854');
const PF_ROSE      = PIXELFX.hex('#fff4f8');

const PF_CRIM_DEEP = PIXELFX.hex('#6a0824');
const PF_CRIM_DARK = PIXELFX.hex('#720a28');
const PF_CRIM_MID  = PIXELFX.hex('#b41038');
const PF_CRIMSON   = PIXELFX.hex('#d81642');
const PF_SCARLET   = PIXELFX.hex('#ff4268');
const PF_PINK_EDGE = PIXELFX.hex('#ff9eb4');
const PF_ROSE_CORE = PIXELFX.hex('#fff5f8');

const PF_GOLD_DARK = PIXELFX.hex('#b86810');
const PF_GOLD_AMBR = PIXELFX.hex('#e08e1c');
const PF_GOLD      = PIXELFX.hex('#ffd252');
const PF_GOLD_HOT  = PIXELFX.hex('#fff7cf');

const PF_RAMP_RIFT    = PIXELFX.ramp(['#1d1036', '#3a1654', '#7d2078', '#c62468', '#ff2854', '#fff4f8']);
const PF_RAMP_UMBRAL  = PIXELFX.ramp(['#1d1036', '#4c1868', '#942278', '#ff2854', '#ff96b4']);
const PF_RAMP_SLASH   = PIXELFX.ramp(['#720a28', '#b41038', '#d81642', '#ff4268', '#ff9cb4', '#fff5f8']);
const PF_RAMP_CRIMSON = PIXELFX.ramp(['#6a0824', '#9e0c30', '#d81642', '#ff4268', '#ff9eb4', '#fff5f8']);
const PF_RAMP_GOLD    = PIXELFX.ramp(['#7c3f08', '#b86810', '#e08e1c', '#ffd252', '#fff7cf', '#ffffff']);

const PF_STAR_CRIMSON = [PF_CRIM_MID, PF_CRIMSON, PF_SCARLET, PF_ROSE_CORE];
const PF_STAR_RIFT    = [PF_PLUM, PF_MAGE_CRIM, PF_BLAZE, PF_ROSE];
const PF_STAR_GOLD    = [PF_GOLD_DARK, PF_GOLD_AMBR, PF_GOLD, PF_GOLD_HOT];

const PF_SPIKES_RIFT_CLOSE = PIXELFX.spikes(new PIXELFX.Rng(1101), 8, 0.15, { len: [11, 17], w: [1.4, 2.2], fwd: 1.25, back: 0.7, jag: 0.45 });
const PF_SPIKES_BLADE_GLINT = PIXELFX.spikes(new PIXELFX.Rng(2202), 8, 0.0, { len: [14, 23], w: [1.5, 2.4], fwd: 1.45, back: 0.9, jag: 0.42 });
const PF_SPIKES_IMPACT_STAR = PIXELFX.spikes(new PIXELFX.Rng(3303), 10, -0.32, { len: [17, 30], w: [2.3, 3.8], fwd: 1.35, back: 0.65, jag: 0.44 });
const PF_SPIKES_LOOT_CATCH  = PIXELFX.spikes(new PIXELFX.Rng(5505), 8, 0.22, { len: [11, 17], w: [1.5, 2.3], fwd: 1.25, back: 0.75, jag: 0.45 });

function makePilferRingSegs(seed, count) {
  const R = new PIXELFX.Rng(seed);
  return Array.from({ length: count }, (_, i) => ({
    a: (i / count) * PIXELFX.TAU + R.range(-0.18, 0.18),
    gap: R.range(0.38, 0.72),
    dr: R.range(0.15, 0.75),
    w: R.range(0.75, 1.25),
  }));
}
const PF_SEGS_RIFT_1 = makePilferRingSegs(1024, 5);
const PF_SEGS_RIFT_2 = makePilferRingSegs(2048, 4);
const PF_SEGS_IMPACT = makePilferRingSegs(3072, 6);
const PF_SEGS_RIFT_3 = makePilferRingSegs(5096, 5);
const PF_SEGS_CATCH  = makePilferRingSegs(6144, 4);

function pilferPxHash(x, y, seed) {
  let h = Math.imul((x | 0) ^ ((seed * 131) | 0), 374761393) + Math.imul((y | 0) ^ ((seed * 977) | 0), 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

export function samplePilferTrajectory(casterX, casterY, targetX, targetY, enemyTopY) {
  const homeX = casterX;
  const homeY = casterY;
  const stepInX = casterX - 16;
  const stepInY = casterY;
  const eTop = Number.isFinite(enemyTopY) ? enemyTopY : (targetY - 66);
  const enemyH = Math.max(40, targetY - eTop);
  const hoverX = Math.min(448, targetX + 28);
  const hoverY = Math.max(52, Math.min(targetY - 56, eTop - 36));
  const impY = targetY - (enemyH > 80 ? Math.round(enemyH * 0.38) : 24);
  const diveExitX = Math.max(24, targetX - 88);
  const diveExitY = targetY - 10;

  const sampleDivePos = (u) => {
    const cu = PIXELFX.clamp(u);
    if (cu < 0.6667) {
      const s = cu / 0.6667;
      const inv = 1 - s;
      const p0x = hoverX, p0y = hoverY;
      const p1x = hoverX + 30, p1y = hoverY + 14;
      const p2x = targetX + 32, p2y = targetY - 38;
      const p3x = targetX, p3y = targetY - 14;
      return [
        inv * inv * inv * p0x + 3 * inv * inv * s * p1x + 3 * inv * s * s * p2x + s * s * s * p3x,
        inv * inv * inv * p0y + 3 * inv * inv * s * p1y + 3 * inv * s * s * p2y + s * s * s * p3y,
      ];
    }
    const s = (cu - 0.6667) / 0.3333;
    const inv = 1 - s;
    const p0x = targetX, p0y = targetY - 14;
    const p1x = targetX - 28, p1y = targetY + 8;
    const p2x = (targetX + diveExitX) * 0.5 - 20, p2y = targetY + 4;
    const p3x = diveExitX, p3y = diveExitY;
    return [
      inv * inv * inv * p0x + 3 * inv * inv * s * p1x + 3 * inv * s * s * p2x + s * s * s * p3x,
      inv * inv * inv * p0y + 3 * inv * inv * s * p1y + 3 * inv * s * s * p2y + s * s * s * p3y,
    ];
  };

  const sampleDiveTangent = (u) => {
    const eps = 0.008;
    const [x0, y0] = sampleDivePos(Math.max(0, u - eps));
    const [x1, y1] = sampleDivePos(Math.min(1, u + eps));
    const dx = x1 - x0, dy = y1 - y0;
    const l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l];
  };

  const sampleLootPos = (u) => {
    const cu = PIXELFX.ease.inOutSine(PIXELFX.clamp(u));
    const inv = 1 - cu;
    const p0x = targetX + 6, p0y = impY - 4;
    const p1x = targetX + 54, p1y = Math.min(92, impY - 88);
    const p2x = homeX - 38, p2y = Math.min(104, homeY - 110);
    const p3x = homeX - 10, p3y = homeY - 20;
    return [
      inv * inv * inv * p0x + 3 * inv * inv * cu * p1x + 3 * inv * cu * cu * p2x + cu * cu * cu * p3x,
      inv * inv * inv * p0y + 3 * inv * inv * cu * p1y + 3 * inv * cu * cu * p2y + cu * cu * cu * p3y,
    ];
  };

  return {
    homeX, homeY, stepInX, stepInY,
    targetX, targetY, enemyTopY: eTop,
    hoverX, hoverY, impY,
    sampleDivePos, sampleDiveTangent, sampleLootPos,
  };
}

export function samplePilferActorState(tSec, casterX, casterY, targetX, targetY, enemyTopY) {
  const traj = samplePilferTrajectory(casterX, casterY, targetX, targetY, enemyTopY);
  const t = Math.max(0, Math.min(3.20, tSec));
  if (t < 0.19) {
    const k = PIXELFX.smooth(0.0, 0.17, t);
    return {
      x: PIXELFX.lerp(traj.homeX, traj.stepInX, k),
      y: PIXELFX.lerp(traj.homeY, traj.stepInY, k),
      hidden: false,
      shadowFade: 1,
      sliceProgress: 0,
      diveU: -1,
    };
  }
  if (t < 0.275) {
    return {
      x: traj.stepInX,
      y: traj.stepInY,
      hidden: false,
      shadowFade: 0,
      sliceProgress: PIXELFX.smooth(0.19, 0.275, t),
      diveU: -1,
    };
  }
  if (t < 0.82) {
    return { x: traj.hoverX, y: traj.hoverY, hidden: true, shadowFade: 0, sliceProgress: 0, diveU: -1 };
  }
  const dropY = PIXELFX.lerp(-16, 0, PIXELFX.smooth(0.82, 1.02, t));
  if (t < 0.89) {
    return {
      x: traj.hoverX,
      y: traj.hoverY + dropY,
      hidden: false,
      shadowFade: 0,
      sliceProgress: 1 - PIXELFX.smooth(0.82, 0.89, t),
      diveU: -1,
    };
  }
  if (t < 1.24) {
    return {
      x: traj.hoverX,
      y: traj.hoverY + dropY,
      hidden: false,
      shadowFade: 0,
      sliceProgress: 0,
      diveU: -1,
    };
  }
  if (t < 1.44) {
    const u = PIXELFX.clamp((t - 1.24) / 0.15, 0, 1);
    const [vx, vy] = traj.sampleDivePos(u);
    return {
      x: vx,
      y: vy,
      hidden: false,
      shadowFade: 0,
      sliceProgress: t <= 1.39 ? 0 : PIXELFX.smooth(1.39, 1.44, t),
      diveU: u,
    };
  }
  if (t < 2.55) {
    return { x: traj.homeX, y: traj.homeY, hidden: true, shadowFade: 0, sliceProgress: 0, diveU: -1 };
  }
  if (t < 2.635) {
    return {
      x: traj.homeX,
      y: traj.homeY,
      hidden: false,
      shadowFade: 0,
      sliceProgress: 1 - PIXELFX.smooth(2.55, 2.635, t),
      diveU: -1,
    };
  }
  return {
    x: traj.homeX,
    y: traj.homeY,
    hidden: false,
    shadowFade: 1,
    sliceProgress: 0,
    diveU: -1,
  };
}

function drawPilferEnergyBlade(p, x0, y0, x1, y1, maxHalfW, rampList, hotBoost = 0) {
  if (maxHalfW < 0.35) return;
  const dx = x1 - x0, dy = y1 - y0;
  const L = Math.hypot(dx, dy);
  if (L < 2) return;
  const ux = dx / L, uy = dy / L;
  const nx = -uy, ny = ux;
  const pad = maxHalfW + 2;
  const n = rampList.length;
  p.shade(
    Math.min(x0, x1) - pad, Math.min(y0, y1) - pad,
    Math.max(x0, x1) + pad, Math.max(y0, y1) + pad,
    (px, py, out) => {
      const rx = px - x0, ry = py - y0;
      const along = rx * ux + ry * uy;
      if (along < 0 || along > L) return;
      const f = along / L;
      const env = Math.pow(Math.sin(f * Math.PI), 0.78);
      const hw = maxHalfW * env;
      if (hw < 0.3) return;
      const perp = Math.abs(rx * nx + ry * ny);
      if (perp > hw) return;
      const q = perp / hw;
      const ci = Math.round((1 - q) * (n - 1) + hotBoost * 1.6);
      out.c = rampList[PIXELFX.clamp(ci, 0, n - 1)];
      out.a = 1;
    }
  );
}

function drawPilferShadowRift(p, layer, cx, cy, t, t0, dur, scale = 1.0, tilt = -0.18, seed = 101, ringSegs = PF_SEGS_RIFT_1) {
  const dt = t - t0;
  if (dt < 0 || dt > dur) return;
  const u = dt / dur;

  const open = PIXELFX.ease.outBack(PIXELFX.seg(u, 0.0, 0.22), 1.25);
  const close = 1 - PIXELFX.ease.inExpo(PIXELFX.seg(u, 0.56, 0.92));
  const wScale = open * close;
  const hScale = (0.35 + 0.65 * open) * (1 - 0.62 * PIXELFX.ease.inQuad(PIXELFX.seg(u, 0.62, 0.92)));

  const halfH = 30 * scale * hScale;
  const halfW = 11.5 * scale * wScale;
  const cs = Math.cos(tilt), sn = Math.sin(tilt);

  if (layer === 'back') {
    if (halfW >= 0.6 && halfH >= 3) {
      const pad = Math.ceil(Math.max(halfH, halfW) + 4);
      p.shade(cx - pad, cy - pad, cx + pad, cy + pad, (px, py, out) => {
        const dx = px - cx, dy = py - cy;
        const lx = dx * cs + dy * sn;
        const ly = -dx * sn + dy * cs;
        const ny = ly / halfH;
        if (Math.abs(ny) >= 1) return;
        const jag = Math.sin(ly * 0.45 + t * 22 + seed) * 0.85 * wScale;
        const edgeW = halfW * Math.pow(1 - ny * ny, 0.72) + jag;
        if (edgeW <= 0.3) return;
        const q = Math.abs(lx) / edgeW;
        if (q > 1) return;
        out.a = 1;
        if (q < 0.56) {
          const swirl = Math.sin(ly * 0.36 - t * 26 + lx * 0.5);
          out.c = swirl > 0.42 ? PF_UMBRAL_DK : PF_VOID;
        } else if (q < 0.78) {
          out.c = PF_PLUM;
        } else if (q < 0.92) {
          out.c = PF_BLAZE;
        } else {
          out.c = (Math.abs(ny) < 0.50 || u < 0.22) ? PF_ROSE : PF_BLAZE;
        }
      });
      p.glow(cx, cy, 18 * scale * wScale + 4, PF_PLUM, 0.24 * wScale);
    }
    if (wScale > 0.08) {
      const spin = u * 4.5;
      const r1 = (32 - 20 * PIXELFX.ease.inQuad(u)) * scale;
      const r2 = (22 - 12 * PIXELFX.ease.inQuad(u)) * scale;
      PIXELFX.band(p, cx, cy, r1, 0.34, Math.max(1.2, 3.0 * wScale), 1, PF_RAMP_UMBRAL, (a) => Math.sin(a + spin) < 0);
      PIXELFX.band(p, cx, cy, r2, 0.38, Math.max(1.0, 2.2 * wScale), 1, PF_RAMP_RIFT, (a) => Math.sin(a - spin * 1.3) < 0);

      const ringR = (15 + 22 * PIXELFX.ease.outCubic(PIXELFX.seg(u, 0.04, 0.65))) * scale;
      const brk = PIXELFX.seg(u, 0.12, 0.85);
      PIXELFX.brokenRing(p, cx, cy, ringR, Math.max(0.8, 2.4 * (1 - brk * 0.65)), ringSegs, brk, PF_BLAZE, PF_PLUM, 1, 0.85);
    }
    return;
  }

  if (wScale > 0.06) {
    const spin = u * 4.5;
    const r1 = (32 - 20 * PIXELFX.ease.inQuad(u)) * scale;
    const r2 = (22 - 12 * PIXELFX.ease.inQuad(u)) * scale;
    PIXELFX.band(p, cx, cy, r1, 0.34, Math.max(1.2, 3.0 * wScale), 1, PF_RAMP_UMBRAL, (a) => Math.sin(a + spin) >= 0, false);
    PIXELFX.band(p, cx, cy, r2, 0.38, Math.max(1.0, 2.2 * wScale), 1, PF_RAMP_RIFT, (a) => Math.sin(a - spin * 1.3) >= 0, u < 0.18);

    const tx0 = cx + sn * halfH, ty0 = cy - cs * halfH;
    const tx1 = cx - sn * halfH, ty1 = cy + cs * halfH;
    p.glowLine(tx0, ty0, tx1, ty1, 6 * scale, PF_BLAZE, 0.30 * wScale);

    const crackLen = 14 * scale * wScale;
    if (crackLen >= 3) {
      PIXELFX.sliver(p, cx, cy, tilt - Math.PI * 0.5, halfH * 0.72, 0.55, PF_BLAZE, 1);
      PIXELFX.sliver(p, cx, cy, tilt + Math.PI * 0.5, halfH * 0.72, 0.55, PF_ROSE, 1);
      PIXELFX.sliver(p, cx, cy, tilt + 0.32, 16 * scale * (0.4 + 0.6 * wScale), 0.52, PF_MAGE_CRIM, 1);
      PIXELFX.sliver(p, cx, cy, tilt + Math.PI + 0.32, 16 * scale * (0.4 + 0.6 * wScale), 0.52, PF_MAGE_CRIM, 1);
    }

    const ringR = (15 + 22 * PIXELFX.ease.outCubic(PIXELFX.seg(u, 0.04, 0.65))) * scale;
    const brk = PIXELFX.seg(u, 0.12, 0.85);
    PIXELFX.brokenRing(p, cx, cy, ringR, Math.max(0.8, 2.4 * (1 - brk * 0.65)), ringSegs, brk, PF_BLAZE, PF_PLUM, 1, 0.85);
  }

  PIXELFX.burst(28, seed, (r, i) => {
    const delay = r.range(0.0, 0.32);
    const life = r.range(0.24, 0.44);
    const st = u - delay;
    if (st < 0 || st >= life) return;
    const su = st / life;
    const r0 = r.range(26, 46) * scale;
    const rad = r0 * (1 - PIXELFX.ease.inQuad(su));
    const a0 = r.range(0, PIXELFX.TAU);
    const ang = a0 + (i % 2 === 0 ? 1 : -1) * r.range(2.2, 3.8) * su;
    const px = cx + Math.cos(ang) * rad;
    const py = cy + Math.sin(ang) * rad * 0.82;
    const prevAng = ang - (i % 2 === 0 ? 1 : -1) * 0.24;
    const prevRad = rad + 3.5;
    const px0 = cx + Math.cos(prevAng) * prevRad;
    const py0 = cy + Math.sin(prevAng) * prevRad * 0.82;
    const col = su > 0.72 ? PF_ROSE : i % 3 === 0 ? PF_BLAZE : i % 3 === 1 ? PF_MAGE_CRIM : PF_PLUM;
    p.line(px0, py0, px, py, col, 1);
    p.px(px, py, su > 0.65 ? PF_ROSE : col);
    p.glow(px, py, 3.0, col, 0.28 * (1 - su * 0.3));
  });

  if (u >= 0.74 && u < 1.0) {
    const gu = (u - 0.74) / 0.26;
    const gk = Math.sin(gu * Math.PI);
    if (gk > 0.1) {
      PIXELFX.star(p, cx, cy, PF_SPIKES_RIFT_CLOSE, 0.85 * scale * gk, Math.max(0.45, gk), PF_STAR_RIFT, 1, 1.8);
      p.glow(cx, cy, 18 * scale * gk, PF_BLAZE, 0.58 * gk);
    }
  }
}

function drawPilferDiveRibbons(p, traj, t, t0, dur, seedBase) {
  const dt = t - t0;
  if (dt < 0 || dt > dur) return;
  const u = dt / dur;
  const head = PIXELFX.ease.outExpo(PIXELFX.seg(u, 0.0, 0.46));
  const tail = PIXELFX.smooth(0.24, 0.98, u);
  if (head - tail <= 0.01) return;

  const decay = PIXELFX.smooth(0.28, 0.98, u);
  const fadeScale = 1 - Math.pow(decay, 1.35);
  if (fadeScale <= 0.02) return;

  const STEPS = 320;
  for (let i = 0; i <= STEPS; i++) {
    const s = PIXELFX.lerp(tail, head, i / STEPS);
    const frac = i / STEPS;
    const [bx, by] = traj.sampleDivePos(s);
    const [tx, ty] = traj.sampleDiveTangent(s);
    const nx = ty, ny = -tx;

    const px = bx;
    const py = by - 20;

    const headTaper = Math.pow(1 - Math.pow(Math.max(0, frac - 0.78) / 0.22, 1.6), 0.75);
    const tailTaper = Math.pow(frac, 0.55 + decay * 0.45);
    const swell = 0.55 + 0.75 * Math.sin(s * Math.PI * 0.90);
    const jag = Math.sin(s * 34 + t * 28) * 1.1;
    const thick = (10.5 * swell * tailTaper * headTaper * fadeScale) + jag * 0.45 * fadeScale;

    if (thick >= 0.35) {
      const tailBreak = decay * (0.28 + 0.68 * (1 - frac));
      const coolShift = decay * 2.2 + (1 - frac) * decay * 1.1;

      for (let d = -thick * 0.28; d <= thick; d += 0.5) {
        const qx = Math.round(px + nx * d);
        const qy = Math.round(py + ny * d);
        const f = Math.abs(d) / Math.max(0.5, thick);
        if (tailBreak > 0.05 && pilferPxHash(qx, qy, 31 + ((u * 12) | 0)) < tailBreak + f * decay * 0.45) continue;

        let ci = 5;
        if (Math.abs(d) <= 1.2 && frac > 0.25 && decay < 0.62) ci = 5;
        else if (f < 0.35 && frac > 0.14) ci = 3;
        else if (f < 0.68) ci = 2;
        else ci = 0;
        ci = PIXELFX.clamp(Math.round(ci - coolShift), 0, PF_RAMP_SLASH.length - 1);
        p.px(qx, qy, PF_RAMP_SLASH[ci]);
      }

      const thick2 = thick * 0.52;
      if (thick2 >= 0.4 && frac > 0.10) {
        for (let d = -thick2; d <= thick2 * 0.3; d += 0.5) {
          const qx = Math.round(px - nx * (5.5 - d));
          const qy = Math.round(py - ny * (5.5 - d));
          if (tailBreak > 0.08 && pilferPxHash(qx, qy, 73 + ((u * 12) | 0)) < tailBreak * 1.1) continue;
          const c2 = Math.abs(d) < thick2 * 0.35 && decay < 0.55 ? PF_BLAZE : PF_PLUM;
          p.px(qx, qy, c2);
        }
      }
    }

    if (i % 10 === 0 && thick > 1.0) {
      p.glow(px, py, 7 + thick * 1.2, PF_SCARLET, 0.30 * fadeScale);
    }
  }

  PIXELFX.slash(p, {
    cx: traj.targetX - 18, cy: traj.targetY - 62,
    R: 62, sy: 0.78, rot: -0.38, a0: -0.65, dir: 1, span: 2.25,
    W: 8.5, t0: t0 + 0.01, sweep: 0.11, hold: 0.03, trail: 0.12,
    ramp: PF_RAMP_UMBRAL, hot: 0.45, lens: true,
  }, t);

  PIXELFX.burst(26, seedBase + 355, (r) => {
    const spawnS = r.range(0.15, 0.92);
    const spawnT = t0 + spawnS * 0.14;
    const age = t - spawnT;
    const life = r.range(0.18, 0.34);
    if (age < 0 || age >= life) return;
    const su = age / life;
    const [bx, by] = traj.sampleDivePos(spawnS);
    const [tx, ty] = traj.sampleDiveTangent(spawnS);
    const spd = r.range(35, 110);
    const ang = Math.atan2(-tx, ty) + r.range(-0.6, 0.6);
    const [fx, fy] = PIXELFX.fly(bx, by - 20, Math.cos(ang) * spd, Math.sin(ang) * spd, age, 45, 2.0);
    const col = su < 0.3 ? PF_ROSE_CORE : su < 0.65 ? PF_SCARLET : PF_CRIMSON;
    p.px(fx, fy, col);
    if (su < 0.5) p.px(fx - Math.cos(ang), fy - Math.sin(ang), PF_CRIM_DARK);
    p.glow(fx, fy, 4, col, 0.40 * (1 - su));
  });
}

function drawPilferImpactXRip(p, layer, cx, cy, groundY, t) {
  const t0 = 1.34;
  const dt = t - t0;
  if (dt < 0 || dt > 0.34) return;

  if (layer === 'back') {
    if (dt < 0.32) {
      const bu = dt / 0.32;
      const br = 14 + 62 * PIXELFX.ease.outCubic(bu);
      const bw = Math.max(1.0, 5.2 * (1 - bu));
      PIXELFX.band(p, cx, groundY + 1, br, 0.22, bw, 1, PF_RAMP_CRIMSON, (a) => Math.sin(a) < 0, bu < 0.3);
    }
    return;
  }

  if (dt < 0.26) {
    const xu = dt / 0.26;
    const reach = PIXELFX.ease.outExpo(PIXELFX.seg(xu, 0, 0.22));
    const thin = 1 - PIXELFX.smooth(0.32, 1.0, xu);
    const len1 = 62 * reach;
    const len2 = 54 * reach;
    const hw1 = 6.2 * thin;
    const hw2 = 5.2 * thin;
    const a1 = -0.61;
    drawPilferEnergyBlade(p, cx - Math.cos(a1) * len1, cy - Math.sin(a1) * len1, cx + Math.cos(a1) * len1, cy + Math.sin(a1) * len1, hw1, PF_RAMP_SLASH, Math.max(0, 1 - xu * 1.4));
    const a2 = 0.59;
    drawPilferEnergyBlade(p, cx - Math.cos(a2) * len2, cy - Math.sin(a2) * len2, cx + Math.cos(a2) * len2, cy + Math.sin(a2) * len2, hw2, PF_RAMP_SLASH, Math.max(0, 1 - xu * 1.4));
    p.glowLine(cx - Math.cos(a1) * len1, cy - Math.sin(a1) * len1, cx + Math.cos(a1) * len1, cy + Math.sin(a1) * len1, 8, PF_SCARLET, 0.42 * thin);
    p.glowLine(cx - Math.cos(a2) * len2, cy - Math.sin(a2) * len2, cx + Math.cos(a2) * len2, cy + Math.sin(a2) * len2, 8, PF_BLAZE, 0.40 * thin);
  }

  PIXELFX.slash(p, {
    cx: cx - 6, cy: cy + 8,
    R: 56, sy: 0.90, rot: -0.52, a0: 0.72, dir: -1, span: 2.55,
    W: 14.5, t0: 1.34, sweep: 0.10, hold: 0.06, trail: 0.16,
    ramp: PF_RAMP_SLASH, hot: 0.72, lens: true,
  }, t);

  if (dt < 0.14) {
    const su = dt / 0.14;
    if (dt < 0.025) {
      p.circle(cx, cy, 11, PF_WHITE);
      p.glow(cx, cy, 36, PF_WHITE, 0.70);
    }
    const sc = dt < 0.03 ? PIXELFX.lerp(1.0, 1.28, dt / 0.03) : 1.28 * (1 - PIXELFX.smooth(0.03, 0.14, dt));
    const th = dt < 0.03 ? 0.95 : Math.max(0.32, 1 - PIXELFX.smooth(0.03, 0.14, dt) * 0.75);
    if (sc > 0.08) {
      PIXELFX.star(p, cx, cy, PF_SPIKES_IMPACT_STAR, sc, th, PF_STAR_CRIMSON, 1, 2.2);
      p.glow(cx, cy, 28 * sc, PF_SCARLET, 0.55 * (1 - su * 0.6));
    }
    drawPilferEnergyBlade(p, cx - 56 * (1 - su * 0.35), cy, cx + 56 * (1 - su * 0.35), cy, 3.0 * (1 - su), PF_RAMP_CRIMSON, 1 - su);
  }

  if (dt < 0.28) {
    const ru = dt / 0.28;
    const r = 12 + 48 * PIXELFX.ease.outCubic(ru);
    const th = Math.max(0.7, 4.0 * (1 - ru * 0.82));
    PIXELFX.brokenRing(p, cx, cy, r, th, PF_SEGS_IMPACT, ru * 0.92, PF_ROSE_CORE, PF_SCARLET, 1, 0.90);
    p.glowRing(cx, cy, r, 6, PF_SCARLET, 0.34 * (1 - ru));
  }
  if (dt < 0.32) {
    const bu = dt / 0.32;
    const br = 14 + 62 * PIXELFX.ease.outCubic(bu);
    const bw = Math.max(1.0, 5.5 * (1 - bu));
    PIXELFX.band(p, cx, groundY + 1, br, 0.22, bw, 1, PF_RAMP_CRIMSON, (a) => Math.sin(a) >= 0, bu < 0.35);
  }
}

function drawPilferShatterFountain(p, ox, oy, groundY, t, seedBase) {
  const t0 = 1.35;
  if (t < t0 || t > 2.48) return;

  // A. 36 Tapered Razor Shards
  PIXELFX.burst(36, seedBase + 410, (r) => {
    const delay = r.range(0.0, 0.045);
    const life = r.range(0.55, 1.05);
    const dt = t - (t0 + delay);
    if (dt < 0 || dt >= life) return;
    const u = dt / life;
    const ang = r.range(-Math.PI * 0.96, 0.06);
    const spd = r.range(92, 245);
    const grav = r.range(85, 145);
    const drag = r.range(0.95, 1.55);
    const [x, y] = PIXELFX.fly(ox + r.range(-6, 6), oy + r.range(-6, 6), Math.cos(ang) * spd, Math.sin(ang) * spd, dt, grav, drag);
    if (y > groundY + 3) return;
    const [vx, vy] = PIXELFX.flyV(Math.cos(ang) * spd, Math.sin(ang) * spd, dt, grav, drag);
    const va = Math.atan2(vy, vx);
    const ux = Math.cos(va), uy = Math.sin(va);
    const nx = -uy, ny = ux;
    const len = r.range(7.0, 12.5) * (1 - u * 0.58);
    const hw = r.range(1.8, 3.0) * (1 - u * 0.65);
    if (len < 1.6) return;

    const cBright = u < 0.25 ? PF_ROSE_CORE : u < 0.52 ? PF_PINK_EDGE : u < 0.78 ? PF_SCARLET : PF_CRIMSON;
    const cDark   = u < 0.35 ? PF_SCARLET : u < 0.68 ? PF_CRIMSON : PF_CRIM_DEEP;
    p.tri(x + ux * len * 0.6, y + uy * len * 0.6, x + nx * hw, y + ny * hw, x - ux * len * 0.4, y - uy * len * 0.4, cBright, 1);
    p.tri(x + ux * len * 0.6, y + uy * len * 0.6, x - nx * hw, y - ny * hw, x - ux * len * 0.4, y - uy * len * 0.4, cDark, 1);
    p.glow(x, y, 5.0, cBright, 0.40 * (1 - u));
  });

  // B. 18 Shattering Crescent Arc Fragments (sliver)
  PIXELFX.burst(18, seedBase + 420, (r) => {
    const delay = r.range(0.0, 0.05);
    const life = r.range(0.36, 0.62);
    const dt = t - (t0 + delay);
    if (dt < 0 || dt >= life) return;
    const u = dt / life;
    const a = r.range(-Math.PI * 0.98, 0.10);
    const rad = 14 + r.range(36, 78) * PIXELFX.ease.outCubic(u);
    const arc = r.range(0.24, 0.54) * (1 - u * 0.62);
    const col = u < 0.24 ? PF_ROSE_CORE : u < 0.52 ? PF_SCARLET : u < 0.78 ? PF_CRIMSON : PF_CRIM_DEEP;
    PIXELFX.sliver(p, ox, oy, a, rad, arc, col, 1);
    const mx = ox + Math.cos(a) * rad, my = oy + Math.sin(a) * rad;
    p.glow(mx, my, 4.5, col, 0.36 * (1 - u));
  });

  // C. 44 Crisp Diamond Pixel Sparks
  PIXELFX.burst(44, seedBase + 430, (r, i) => {
    const delay = r.range(0.0, 0.06);
    const life = r.range(0.48, 1.08);
    const dt = t - (t0 + delay);
    if (dt < 0 || dt >= life) return;
    const u = dt / life;
    const ang = r.range(-Math.PI * 0.95, 0.05);
    const spd = r.range(72, 225);
    const grav = r.range(68, 132);
    const drag = r.range(0.85, 1.45);
    const [x, y] = PIXELFX.fly(ox + r.range(-8, 8), oy + r.range(-6, 6), Math.cos(ang) * spd, Math.sin(ang) * spd, dt, grav, drag);
    if (y > groundY + 4) return;
    const cCore = u < 0.26 ? PF_ROSE_CORE : u < 0.58 ? PF_SCARLET : u < 0.84 ? PF_CRIMSON : PF_CRIM_DEEP;
    const cArm  = u < 0.35 ? PF_SCARLET : PF_CRIMSON;
    p.px(x, y, cCore);
    if (u < 0.55 && i % 2 === 0) {
      p.px(x - 1, y, cArm); p.px(x + 1, y, cArm);
      p.px(x, y - 1, cArm); p.px(x, y + 1, cArm);
    }
    p.glow(x, y, 4.2, cCore, 0.40 * (1 - u));
  });

  // D. 38 Fast Ground-Skidding Crimson-Rose Embers
  PIXELFX.burst(38, seedBase + 440, (r, i) => {
    const delay = r.range(0.0, 0.04);
    const life = r.range(0.38, 0.82);
    const dt = t - (t0 + delay);
    if (dt < 0 || dt >= life) return;
    const u = dt / life;
    const dir = i % 2 === 0 ? -1 : 1;
    const spd = r.range(95, 240);
    const drag = r.range(1.9, 2.7);
    const [x] = PIXELFX.fly(ox + dir * r.range(2, 10), 0, dir * spd, 0, dt, 0, drag);
    const y = groundY + r.range(-2.5, 4.0) - Math.abs(Math.sin(dt * 18 + i)) * 2.5 * (1 - u);
    const col = u < 0.25 ? PF_ROSE_CORE : u < 0.55 ? PF_SCARLET : u < 0.82 ? PF_CRIMSON : PF_CRIM_DEEP;
    const len = Math.max(1, Math.round(3.8 * (1 - u * 0.72)));
    p.line(x, y, x - dir * len, y, col, 1);
    p.glow(x, y, 4.0, col, 0.36 * (1 - u));
  });
}

function drawPilferGoldenLootSiphon(p, traj, t, seedBase) {
  if (t >= 1.48 && t <= 2.60) {
    const dur = 2.60 - 1.48;
    const u = (t - 1.48) / dur;
    const [cx, cy] = traj.sampleLootPos(u);

    const TRAIL_N = 24;
    let px0 = cx, py0 = cy;
    for (let s = 1; s <= TRAIL_N; s++) {
      const prevU = Math.max(0, u - (s / TRAIL_N) * 0.28);
      const [nx, ny] = traj.sampleLootPos(prevU);
      const frac = 1 - s / (TRAIL_N + 1);
      const w = Math.max(0.8, 4.2 * frac);
      const col = frac > 0.72 ? PF_GOLD_HOT : frac > 0.38 ? PF_GOLD : PF_GOLD_AMBR;
      p.beam(px0, py0, nx, ny, w, col);
      if (s % 2 === 0) p.glowLine(px0, py0, nx, ny, w + 5.0, PF_GOLD, 0.40 * frac);
      px0 = nx; py0 = ny;
    }

    PIXELFX.band(p, cx, cy, 6.8, 0.58, 1.6, 1, PF_RAMP_GOLD, (a) => Math.sin(a + t * 14) > -0.2, true);
    p.circle(cx, cy, 3.8, PF_GOLD_AMBR);
    p.circle(cx, cy, 2.7, PF_GOLD);
    p.circle(cx, cy, 1.5, PF_GOLD_HOT);
    p.px(cx, cy, PF_WHITE);
    PIXELFX.sparkle(p, cx, cy, 4.5 + Math.sin(t * 24) * 1.4, PF_GOLD_HOT, PF_GOLD, 0.75);
    p.glow(cx, cy, 19, PF_GOLD, 0.85);

    PIXELFX.burst(32, seedBase + 608, (r, i) => {
      const spawnU = r.range(0.05, 0.94);
      const spawnT = 1.48 + spawnU * dur;
      const age = t - spawnT;
      const life = r.range(0.24, 0.45);
      if (age < 0 || age >= life) return;
      const su = age / life;
      const [sx, sy] = traj.sampleLootPos(spawnU);
      const [fx, fy] = PIXELFX.fly(
        sx + r.range(-3, 3), sy + r.range(-3, 3),
        r.range(-18, 18), r.range(-24, 14), age, 35, 1.5
      );
      const col = su < 0.35 ? PF_GOLD_HOT : su < 0.72 ? PF_GOLD : PF_GOLD_AMBR;
      p.px(fx, fy, col);
      if (su < 0.45 && i % 2 === 0) {
        p.px(fx - 1, fy, PF_GOLD); p.px(fx + 1, fy, PF_GOLD);
        p.px(fx, fy - 1, PF_GOLD); p.px(fx, fy + 1, PF_GOLD);
      }
      p.glow(fx, fy, 4.0, col, 0.45 * (1 - su));
    });
  }

  if (t >= 2.58 && t <= 2.88) {
    const dt = t - 2.58;
    const u = dt / 0.30;
    const hx = traj.homeX - 10;
    const hy = traj.homeY - 20;
    const gk = Math.sin(u * Math.PI);
    if (gk > 0.08) {
      PIXELFX.star(p, hx, hy, PF_SPIKES_LOOT_CATCH, 0.95 * gk, Math.max(0.45, gk), PF_STAR_GOLD, 1, 2.2);
      const rRing = 4 + 16 * PIXELFX.ease.outCubic(u);
      PIXELFX.brokenRing(p, hx, hy, rRing, Math.max(0.7, 2.4 * (1 - u)), PF_SEGS_CATCH, u, PF_GOLD_HOT, PF_GOLD, 1, 0.85);
      p.glow(hx, hy, 22 * gk, PF_GOLD, 0.88 * gk);
    }
  }
}

function drawPilferBattlefieldAtmosphere(p, groundY, t, seedBase) {
  if (t <= 0.04 || t >= 3.16) return;
  const env = PIXELFX.smooth(0.04, 0.28, t) * (1 - PIXELFX.smooth(2.70, 3.16, t));
  if (env <= 0.05) return;

  PIXELFX.burst(28, seedBase + 909, (r, i) => {
    const x0 = r.range(18, PILFER_W - 18);
    const y0 = r.range(24, groundY + 8);
    const vx = r.range(-10, 10);
    const vy = r.range(-18, -6);
    const ph = r.range(0, PIXELFX.TAU);
    const x = PIXELFX.wrap(x0 + vx * t + Math.sin(t * 2.2 + ph) * 6, PILFER_W);
    const y = PIXELFX.wrap(y0 + vy * t, groundY + 10);
    const blink = 0.5 + 0.5 * Math.sin(t * 6.5 + ph);
    if (blink < 0.25) return;
    const isUmbral = i % 2 === 0;
    const col = isUmbral ? (blink > 0.7 ? PF_PLUM : PF_UMBRAL_DK) : (blink > 0.75 ? PF_SCARLET : PF_CRIMSON);
    p.px(x, y, col);
    if (blink > 0.82 && env > 0.5) p.px(x + 1, y, col);
    p.glow(x, y, 3.5, isUmbral ? PF_PLUM : PF_SCARLET, 0.22 * env * blink);
  });
}

function blitCrispColorWithCoreLight(f, dstU32) {
  dstU32.fill(0);
  const C = f.color, L = f.light;
  const n = f.w * f.h;
  for (let i = 0; i < n; i++) {
    const c = C[i];
    if (!c) continue;
    const l = L[i] & 0xffffff;
    if (!l) {
      dstU32[i] = c;
      continue;
    }
    const r = Math.min(255, (c & 255) + ((l & 255) >> 2));
    const g = Math.min(255, ((c >>> 8) & 255) + (((l >>> 8) & 255) >> 2));
    const b = Math.min(255, ((c >>> 16) & 255) + (((l >>> 16) & 255) >> 2));
    dstU32[i] = (255 << 24) | (b << 16) | (g << 8) | r;
  }
}

export function extractPixelfxLightCanvas(frames, outCanvas = null) {
  const list = Array.isArray(frames) ? frames : [frames];
  const f0 = list[0];
  if (!f0) return null;
  const w = f0.w, h = f0.h;
  const canvas = outCanvas || document.createElement('canvas');
  if (canvas.width !== w) canvas.width = w;
  if (canvas.height !== h) canvas.height = h;
  let state = canvas._pfLightState;
  if (!state || state.w !== w || state.h !== h) {
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(w, h);
    const u32 = new Uint32Array(img.data.buffer);
    state = { ctx, img, u32, w, h };
    canvas._pfLightState = state;
  }
  const { ctx, img, u32 } = state;
  const n = w * h;
  if (list.length === 1) {
    const L = f0.light;
    for (let i = 0; i < n; i++) {
      const l = L[i] & 0xffffff;
      if (!l) { u32[i] = 0; continue; }
      const r = l & 255, g = (l >>> 8) & 255, b = (l >>> 16) & 255;
      const maxC = r > g ? (r > b ? r : b) : (g > b ? g : b);
      if (!maxC) { u32[i] = 0; continue; }
      const inv = 255 / maxC;
      u32[i] = (maxC << 24) | (Math.min(255, (b * inv) | 0) << 16) | (Math.min(255, (g * inv) | 0) << 8) | Math.min(255, (r * inv) | 0);
    }
  } else {
    const L0 = list[0].light;
    const L1 = list[1].light;
    for (let i = 0; i < n; i++) {
      const a = L0[i] & 0xffffff;
      const b = L1[i] & 0xffffff;
      if ((a | b) === 0) { u32[i] = 0; continue; }
      const r = Math.min(255, (a & 255) + (b & 255));
      const g = Math.min(255, ((a >>> 8) & 255) + ((b >>> 8) & 255));
      const bl = Math.min(255, ((a >>> 16) & 255) + ((b >>> 16) & 255));
      const maxC = r > g ? (r > bl ? r : bl) : (g > bl ? g : bl);
      if (!maxC) { u32[i] = 0; continue; }
      const inv = 255 / maxC;
      u32[i] = (maxC << 24) | (Math.min(255, (bl * inv) | 0) << 16) | (Math.min(255, (g * inv) | 0) << 8) | Math.min(255, (r * inv) | 0);
    }
  }
  ctx.putImageData(img, 0, 0);
  return canvas;
}

let pilferRuntime = null;
function ensurePilferRuntime() {
  if (pilferRuntime) return pilferRuntime;
  const makeSurf = () => {
    const canvas = document.createElement('canvas');
    canvas.width = PILFER_W;
    canvas.height = PILFER_H;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(PILFER_W, PILFER_H);
    const u32 = new Uint32Array(img.data.buffer);
    return { canvas, ctx, img, u32 };
  };
  const lightCanvas = document.createElement('canvas');
  lightCanvas.width = PILFER_W;
  lightCanvas.height = PILFER_H;
  pilferRuntime = {
    frameBack: PIXELFX.createFrame(PILFER_W, PILFER_H),
    frameFront: PIXELFX.createFrame(PILFER_W, PILFER_H),
    backSurf: makeSurf(),
    frontSurf: makeSurf(),
    lightCanvas,
    lights: new PIXELFX.Lights(),
    cacheKey: '',
  };
  return pilferRuntime;
}

export function renderPilferLive(tSec, casterX, casterY, targetX, targetY, enemyTopY, seed = 1) {
  const rt = ensurePilferRuntime();
  const t = Math.max(0, Math.min(3.20, tSec));
  const key = `${t.toFixed(4)}|${Math.round(casterX * 4)}|${Math.round(casterY * 4)}|${Math.round(targetX * 4)}|${Math.round(targetY * 4)}|${Math.round((enemyTopY ?? (targetY - 66)) * 4)}|${seed}`;
  if (rt.cacheKey === key) {
    return {
      backCanvas: rt.backSurf.canvas,
      frontCanvas: rt.frontSurf.canvas,
      lightCanvas: rt.lightCanvas,
      w: PILFER_W,
      h: PILFER_H,
    };
  }
  rt.cacheKey = key;

  const traj = samplePilferTrajectory(casterX, casterY, targetX, targetY, enemyTopY);
  const sOff = (seed | 0) * 131;

  PIXELFX.clearFrame(rt.frameBack);
  PIXELFX.clearFrame(rt.frameFront);
  const pBack = new PIXELFX.Painter(rt.frameBack);
  const pFront = new PIXELFX.Painter(rt.frameFront);

  const rift1X = traj.stepInX - 4, rift1Y = traj.stepInY - 24;
  const skyX   = traj.hoverX,      skyY   = traj.hoverY - 24;
  const impX   = traj.targetX,     impY   = traj.impY;
  const homeRX = traj.homeX,       homeRY = traj.homeY - 24;

  rt.lights.list.length = 0;
  const lightSpecs = [
    { t0: 0.15, dur: 0.45, x: rift1X, y: rift1Y, r: 34, color: PF_PLUM, k: 0.45 },
    { t0: 0.18, dur: 0.40, x: rift1X, y: rift1Y, r: 22, color: PF_BLAZE, k: 0.48 },
    { t0: 0.72, dur: 0.34, x: skyX,   y: skyY,   r: 28, color: PF_PLUM, k: 0.42 },
    { t0: 1.04, dur: 0.16, x: traj.hoverX - 20, y: traj.hoverY - 34, r: 22, color: PF_BLAZE, k: 0.58 },
    { t0: 1.34, dur: 0.24, x: impX,   y: impY,   r: 52, color: PF_SCARLET, k: 0.54 },
    { t0: 1.34, dur: 0.10, x: impX,   y: impY,   r: 26, color: PF_WHITE, k: 0.55 },
    { t0: 2.46, dur: 0.64, x: homeRX, y: homeRY, r: 32, color: PF_PLUM, k: 0.44 },
    { t0: 2.58, dur: 0.28, x: traj.homeX - 10, y: traj.homeY - 20, r: 24, color: PF_GOLD, k: 0.72 },
  ];
  for (const sp of lightSpecs) {
    const age = t - sp.t0;
    if (age >= 0 && age < sp.dur) {
      rt.lights.list.push({ x: sp.x, y: sp.y, r: sp.r, color: sp.color, k: sp.k, life: sp.dur - age, max: sp.dur });
    }
  }

  // --- BACK LAYER ---
  drawPilferBattlefieldAtmosphere(pBack, traj.targetY, t, sOff);
  drawPilferShadowRift(pBack, 'back', rift1X, rift1Y, t, 0.15, 0.47, 1.05, -0.22, sOff + 101, PF_SEGS_RIFT_1);
  drawPilferShadowRift(pBack, 'back', skyX, skyY, t, 0.72, 0.36, 0.85, 0.28, sOff + 202, PF_SEGS_RIFT_2);
  drawPilferImpactXRip(pBack, 'back', impX, impY, traj.targetY, t);
  drawPilferShadowRift(pBack, 'back', homeRX, homeRY, t, 2.46, 0.64, 1.0, 0.20, sOff + 505, PF_SEGS_RIFT_3);

  // --- FRONT LAYER ---
  PIXELFX.slash(pFront, {
    cx: rift1X + 2, cy: rift1Y + 2, R: 22, sy: 0.85, rot: 0.35, a0: -2.2, dir: 1, span: 2.1,
    W: 4.5, t0: 0.08, sweep: 0.08, hold: 0.02, trail: 0.07, ramp: PF_RAMP_SLASH, hot: 0.55, lens: true,
  }, t);
  PIXELFX.slash(pFront, {
    cx: rift1X - 2, cy: rift1Y + 2, R: 22, sy: 0.85, rot: -0.35, a0: -0.9, dir: -1, span: 2.1,
    W: 4.2, t0: 0.10, sweep: 0.08, hold: 0.02, trail: 0.07, ramp: PF_RAMP_UMBRAL, hot: 0.35, lens: true,
  }, t);
  drawPilferShadowRift(pFront, 'front', rift1X, rift1Y, t, 0.15, 0.47, 1.05, -0.22, sOff + 101, PF_SEGS_RIFT_1);

  drawPilferShadowRift(pFront, 'front', skyX, skyY, t, 0.72, 0.36, 0.85, 0.28, sOff + 202, PF_SEGS_RIFT_2);
  if (t >= 1.04 && t <= 1.20) {
    const gu = (t - 1.04) / 0.16;
    const gk = Math.sin(gu * Math.PI);
    const gx = traj.hoverX - 20;
    const gy = traj.hoverY - 34;
    if (gk > 0.08) {
      PIXELFX.star(pFront, gx, gy, PF_SPIKES_BLADE_GLINT, 0.72 * gk, Math.max(0.42, gk * 0.9), PF_STAR_RIFT, 1, 1.6);
      drawPilferEnergyBlade(pFront, gx - 18 * gk, gy, gx + 18 * gk, gy, 1.5 * gk, PF_RAMP_RIFT, gk);
      pFront.glow(gx, gy, 18 * gk, PF_BLAZE, 0.65 * gk);
    }
  }

  drawPilferDiveRibbons(pFront, traj, t, 1.24, 0.26, sOff);
  drawPilferImpactXRip(pFront, 'front', impX, impY, traj.targetY, t);
  drawPilferShatterFountain(pFront, impX, impY + 2, traj.targetY, t, sOff);
  drawPilferGoldenLootSiphon(pFront, traj, t, sOff);
  drawPilferShadowRift(pFront, 'front', homeRX, homeRY, t, 2.46, 0.64, 1.0, 0.16, sOff + 505, PF_SEGS_RIFT_3);

  rt.lights.draw(pFront);

  blitCrispColorWithCoreLight(rt.frameBack, rt.backSurf.u32);
  rt.backSurf.ctx.putImageData(rt.backSurf.img, 0, 0);

  blitCrispColorWithCoreLight(rt.frameFront, rt.frontSurf.u32);
  rt.frontSurf.ctx.putImageData(rt.frontSurf.img, 0, 0);

  extractPixelfxLightCanvas([rt.frameBack, rt.frameFront], rt.lightCanvas);

  return {
    backCanvas: rt.backSurf.canvas,
    frontCanvas: rt.frontSurf.canvas,
    lightCanvas: rt.lightCanvas,
    w: PILFER_W,
    h: PILFER_H,
  };
}
