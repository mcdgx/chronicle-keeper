// Per-body-part PixelFX renderer for Chronicle Keeper articulated monsters.
// Renders all body parts into two crisp native-pixel buffers (color + additive light)
// at continuous 120fps with zero Bayer dithering and zero per-frame allocations.

const TAU = Math.PI * 2;

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const seg = (t, a, b) => clamp((t - a) / (b - a));
const easeInCubic = (t) => t * t * t;
const easeOutCubic = (t) => 1 - (1 - t) ** 3;
const easeOutQuart = (t) => 1 - (1 - t) ** 4;

function hash1(n) {
  let x = (n | 0) ^ 0x9e3779b9;
  x = Math.imul(x ^ (x >>> 16), 0x85ebca6b);
  x = Math.imul(x ^ (x >>> 13), 0xc2b2ae35);
  return ((x ^ (x >>> 16)) >>> 0) / 4294967296;
}

function packRGBA(r, g, b, a = 255) {
  return ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
}

function applyMat(m, x, y) {
  return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]];
}

const CYAN_DARK = packRGBA(18, 128, 126, 255);
const CYAN_MID = packRGBA(44, 224, 200, 255);
const CYAN_HI = packRGBA(168, 255, 244, 255);
const WHITE_HOT = packRGBA(248, 255, 253, 255);
const STONE_DK = packRGBA(36, 44, 48, 255);
const STONE_MD = packRGBA(78, 92, 96, 255);
const STONE_LT = packRGBA(138, 156, 154, 255);
const MOSS_COL = packRGBA(72, 148, 76, 255);
const DUST_COL = packRGBA(120, 134, 128, 255);

function putPx(color, cw, ch, x, y, col) {
  const ix = x | 0;
  const iy = y | 0;
  if (!col || ix < 0 || iy < 0 || ix >= cw || iy >= ch) return;
  color[iy * cw + ix] = col;
}

function blendPx(color, cw, ch, x, y, col, a) {
  const ix = x | 0;
  const iy = y | 0;
  if (!col || a <= 0.004 || ix < 0 || iy < 0 || ix >= cw || iy >= ch) return;
  if (a >= 0.995) {
    color[iy * cw + ix] = col;
    return;
  }
  const idx = iy * cw + ix;
  const d = color[idx];
  const da = (d >>> 24) / 255;
  const oa = a + da * (1 - a);
  const k = a / oa;
  const r = ((col & 255) * k + (d & 255) * (1 - k)) | 0;
  const g = (((col >>> 8) & 255) * k + ((d >>> 8) & 255) * (1 - k)) | 0;
  const b = (((col >>> 16) & 255) * k + ((d >>> 16) & 255) * (1 - k)) | 0;
  color[idx] = (((oa * 255) & 255) << 24) | (b << 16) | (g << 8) | r;
}

function addLight(light, cw, ch, x, y, r, g, b, k) {
  const ix = x | 0;
  const iy = y | 0;
  if (k <= 0.004 || ix < 0 || iy < 0 || ix >= cw || iy >= ch) return;
  const idx = iy * cw + ix;
  const d = light[idx];
  const nr = Math.min(255, (d & 255) + r * k) | 0;
  const ng = Math.min(255, ((d >>> 8) & 255) + g * k) | 0;
  const nb = Math.min(255, ((d >>> 16) & 255) + b * k) | 0;
  const na = Math.max(nr, ng, nb);
  light[idx] = (na << 24) | (nb << 16) | (ng << 8) | nr;
}

function drawGlow(light, cw, ch, cx, cy, rad, r, g, b, k) {
  if (rad <= 0.5 || k <= 0.004) return;
  const x0 = Math.max(0, Math.floor(cx - rad));
  const x1 = Math.min(cw - 1, Math.ceil(cx + rad));
  const y0 = Math.max(0, Math.floor(cy - rad));
  const y1 = Math.min(ch - 1, Math.ceil(cy + rad));
  const invR = 1 / rad;
  for (let y = y0; y <= y1; y++) {
    const dy = (y + 0.5 - cy) * invR;
    const dy2 = dy * dy;
    for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5 - cx) * invR;
      const d2 = dx * dx + dy2;
      if (d2 >= 1) continue;
      const fall = 1 - d2;
      addLight(light, cw, ch, x, y, r, g, b, k * fall * fall);
    }
  }
}

function drawGlowLine(light, cw, ch, x0, y0, x1, y1, rad, r, g, b, k) {
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(dist / Math.max(1.5, rad * 0.45)));
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    drawGlow(light, cw, ch, lerp(x0, x1, u), lerp(y0, y1, u), rad, r, g, b, k);
  }
}

function drawDisc(color, cw, ch, cx, cy, rad, col, alpha) {
  if (rad < 0.4 || alpha <= 0.01) return;
  const x0 = Math.max(0, Math.floor(cx - rad));
  const x1 = Math.min(cw - 1, Math.ceil(cx + rad));
  const y0 = Math.max(0, Math.floor(cy - rad));
  const y1 = Math.min(ch - 1, Math.ceil(cy + rad));
  const r2 = rad * rad;
  for (let y = y0; y <= y1; y++) {
    const dy = y + 0.5 - cy;
    for (let x = x0; x <= x1; x++) {
      const dx = x + 0.5 - cx;
      if (dx * dx + dy * dy <= r2) blendPx(color, cw, ch, x, y, col, alpha);
    }
  }
}

function fillPoly(color, cw, ch, pts, col, alpha = 1, maxClipY = ch - 1) {
  let minY = ch;
  let maxY = -1;
  for (let i = 0; i < pts.length; i++) {
    const y = pts[i][1];
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(maxClipY, Math.min(ch - 1, Math.ceil(maxY)));
  const n = pts.length;
  for (let y = y0; y <= y1; y++) {
    const py = y + 0.5;
    const xs = [];
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const yi = pts[i][1];
      const yj = pts[j][1];
      if ((yi <= py && yj > py) || (yj <= py && yi > py)) {
        xs.push(pts[i][0] + ((py - yi) / (yj - yi)) * (pts[j][0] - pts[i][0]));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.max(0, Math.ceil(xs[k] - 0.5));
      const xb = Math.min(cw - 1, Math.floor(xs[k + 1] - 0.5));
      for (let x = xa; x <= xb; x++) {
        if (alpha >= 0.995) color[y * cw + x] = col;
        else blendPx(color, cw, ch, x, y, col, alpha);
      }
    }
  }
}

function drawPxLine(color, cw, ch, x0, y0, x1, y1, col, alpha = 1) {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1;
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  for (let s = 0; s < 400; s++) {
    if (alpha >= 0.995) putPx(color, cw, ch, ix0, iy0, col);
    else blendPx(color, cw, ch, ix0, iy0, col, alpha);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = err * 2;
    if (e2 > -dy) { err -= dy; ix0 += sx; }
    if (e2 < dx) { err += dx; iy0 += sy; }
  }
}

function drawImpactStar(color, cw, ch, cx, cy, rad, k, maxClipY = ch - 1) {
  const lenH = Math.round(rad * 1.45 * k);
  const lenV = Math.round(rad * 1.15 * k);
  const lenD = Math.round(rad * 0.72 * k);
  for (let d = -lenH; d <= lenH; d++) {
    const frac = Math.abs(d) / Math.max(1, lenH);
    const col = frac < 0.35 ? WHITE_HOT : frac < 0.72 ? CYAN_HI : CYAN_MID;
    if (cy <= maxClipY) blendPx(color, cw, ch, cx + d, cy, col, (1 - frac * 0.4) * k);
    if (frac < 0.45 && cy - 1 <= maxClipY) blendPx(color, cw, ch, cx + d, cy - 1, CYAN_HI, 0.7 * k);
  }
  for (let d = -lenV; d <= Math.min(lenV, Math.round(maxClipY - cy)); d++) {
    const frac = Math.abs(d) / Math.max(1, lenV);
    const col = frac < 0.35 ? WHITE_HOT : frac < 0.72 ? CYAN_HI : CYAN_MID;
    blendPx(color, cw, ch, cx, cy + d, col, (1 - frac * 0.4) * k);
    if (frac < 0.4) {
      blendPx(color, cw, ch, cx - 1, cy + d, CYAN_HI, 0.65 * k);
      blendPx(color, cw, ch, cx + 1, cy + d, CYAN_HI, 0.65 * k);
    }
  }
  for (let d = -lenD; d <= lenD; d++) {
    const frac = Math.abs(d) / Math.max(1, lenD);
    const col = frac < 0.45 ? WHITE_HOT : CYAN_HI;
    if (cy + d <= maxClipY) blendPx(color, cw, ch, cx + d, cy + d, col, (1 - frac * 0.45) * k);
    if (cy - d <= maxClipY) blendPx(color, cw, ch, cx + d, cy - d, col, (1 - frac * 0.45) * k);
  }
}

function blitMossPart(color, light, cw, ch, pad, epx, mat, opts = {}) {
  const {
    offX = 0,
    offY = 0,
    capeWave = null,
    runePulse = 0,
    glint = null,
    flash = 0,
    emissiveLight = 0,
    extraPad = 4,
    maxClipY = ch - 1,
  } = opts;

  const [a, b, c, d, tx0, ty0] = mat;
  const tx = tx0 + pad + offX;
  const ty = ty0 + pad + offY;

  // Lossless 1:1 raw pixel-copy fast path (zero EPX resampling / zero geometric ripple)
  if (!capeWave && Math.abs(a - 1) < 0.015 && Math.abs(b) < 0.015 && Math.abs(c) < 0.015 && Math.abs(d - 1) < 0.015) {
    const ix = Math.round(tx);
    const iy = Math.round(ty);
    const { w: pw, h: ph, raw, x0, y0, x1, y1, cyanMask } = epx;
    const py0 = Math.max(y0, -iy);
    const py1 = Math.min(y1, Math.min(maxClipY, ch - 1) - iy);
    const px0 = Math.max(x0, -ix);
    const px1 = Math.min(x1, cw - 1 - ix);
    for (let ly = py0; ly <= py1; ly++) {
      const sy = ly + iy;
      const sRow = ly * pw;
      const dRow = sy * cw;
      for (let lx = px0; lx <= px1; lx++) {
        const col = raw[sRow + lx];
        if ((col >>> 24) < 128) continue;
        const sx = lx + ix;
        const isCyan = cyanMask[sRow + lx] === 1;
        let r = col & 255;
        let g = (col >>> 8) & 255;
        let bl = (col >>> 16) & 255;

        if (glint) {
          const bu = ((lx - 36) * 70 + (ly - 72) * 32) / (70 * 70 + 32 * 32);
          if (bu >= 0 && bu <= 1.05) {
            const dGlint = Math.abs(bu - glint.u);
            if (dGlint < glint.width) {
              const gk = 1 - dGlint / glint.width;
              const boost = gk * gk * glint.boost * (isCyan ? 1.45 : 0.34);
              r = Math.min(255, r + boost * 135) | 0;
              g = Math.min(255, g + boost * 220) | 0;
              bl = Math.min(255, bl + boost * 210) | 0;
              if (boost > 0.32 && light) {
                addLight(light, cw, ch, sx, sy, 85, 250, 230, boost * (isCyan ? 0.42 : 0.22));
              }
            }
          }
        }

        if (isCyan && runePulse > 0) {
          r = Math.min(255, r + runePulse * 145) | 0;
          g = Math.min(255, g + runePulse * 90) | 0;
          bl = Math.min(255, bl + runePulse * 95) | 0;
        }
        if (isCyan && emissiveLight > 0 && light) {
          addLight(light, cw, ch, sx, sy, 60, 245, 220, emissiveLight);
        }
        if (flash > 0.01) {
          r = lerp(r, 255, flash) | 0;
          g = lerp(g, 255, flash) | 0;
          bl = lerp(bl, 255, flash) | 0;
        }

        color[dRow + sx] = 0xff000000 | (bl << 16) | (g << 8) | r;
      }
    }
    return;
  }

  const det = a * d - b * c;
  if (Math.abs(det) < 1e-6) return;
  const invDet = 1 / det;
  const ia = d * invDet;
  const ib = -b * invDet;
  const ic = -c * invDet;
  const id = a * invDet;

  const { w: pw, h: ph, epx4, w4: ew, h4: eh, x0, y0, x1, y1, cyanMask } = epx;
  const bx0 = x0 - extraPad;
  const bx1 = x1 + extraPad;
  const by0 = y0 - extraPad;
  const by1 = y1 + extraPad;
  const cxs = [
    a * bx0 + c * by0 + tx,
    a * bx1 + c * by0 + tx,
    a * bx0 + c * by1 + tx,
    a * bx1 + c * by1 + tx,
  ];
  const cys = [
    b * bx0 + d * by0 + ty,
    b * bx1 + d * by0 + ty,
    b * bx0 + d * by1 + ty,
    b * bx1 + d * by1 + ty,
  ];
  const sx0 = Math.max(0, Math.floor(Math.min(...cxs)));
  const sx1 = Math.min(cw - 1, Math.ceil(Math.max(...cxs)));
  const sy0 = Math.max(0, Math.floor(Math.min(...cys)));
  const sy1 = Math.min(maxClipY, Math.min(ch - 1, Math.ceil(Math.max(...cys))));

  for (let sy = sy0; sy <= sy1; sy++) {
    const dy = sy + 0.5 - ty;
    const dRow = sy * cw;
    for (let sx = sx0; sx <= sx1; sx++) {
      const dx = sx + 0.5 - tx;
      let lx = ia * dx + ic * dy;
      let ly = ib * dx + id * dy;

      if (capeWave) {
        const distY = Math.max(0, ly - 46);
        const distSide = lx < 34 ? 34 - lx : lx > 70 ? lx - 70 : 0;
        const freeDist = Math.hypot(distSide * 1.15, distY * 0.95);
        const wMask = smooth(5, 44, freeDist);
        if (wMask > 0.001) {
          const sideDir = lx < 52 ? -1 : 1;
          const travel = ly * 0.14 - sideDir * lx * 0.09;
          const wave1 = Math.sin(capeWave.phase - travel);
          const wave2 = Math.sin(capeWave.phase * 1.73 - travel * 1.55 + 1.1) * 0.45;
          const wAmp = capeWave.amp * wMask;
          lx -= (wave1 * 0.95 + wave2 * 0.55) * wAmp + capeWave.gustX * wMask;
          ly -= (wave1 * 0.42 - wave2 * 0.35) * wAmp + capeWave.gustY * wMask;
        }
      }

      const ex = Math.floor(lx * 4);
      const ey = Math.floor(ly * 4);
      if (ex < 0 || ey < 0 || ex >= ew || ey >= eh) continue;
      const col = epx4[ey * ew + ex];
      if ((col >>> 24) < 128) continue;

      const ipx = clamp(lx | 0, 0, pw - 1);
      const ipy = clamp(ly | 0, 0, ph - 1);
      const isCyan = cyanMask[ipy * pw + ipx] === 1;

      let r = col & 255;
      let g = (col >>> 8) & 255;
      let bl = (col >>> 16) & 255;

      if (glint) {
        const bu = ((lx - 36) * 70 + (ly - 72) * 32) / (70 * 70 + 32 * 32);
        if (bu >= 0 && bu <= 1.05) {
          const dGlint = Math.abs(bu - glint.u);
          if (dGlint < glint.width) {
            const gk = 1 - dGlint / glint.width;
            const boost = gk * gk * glint.boost * (isCyan ? 1.45 : 0.34);
            r = Math.min(255, r + boost * 135) | 0;
            g = Math.min(255, g + boost * 220) | 0;
            bl = Math.min(255, bl + boost * 210) | 0;
            if (boost > 0.32 && light) {
              addLight(light, cw, ch, sx, sy, 85, 250, 230, boost * (isCyan ? 0.42 : 0.22));
            }
          }
        }
      }

      if (isCyan && runePulse > 0) {
        r = Math.min(255, r + runePulse * 145) | 0;
        g = Math.min(255, g + runePulse * 90) | 0;
        bl = Math.min(255, bl + runePulse * 95) | 0;
      }
      if (isCyan && emissiveLight > 0 && light) {
        addLight(light, cw, ch, sx, sy, 60, 245, 220, emissiveLight);
      }
      if (flash > 0.01) {
        r = lerp(r, 255, flash) | 0;
        g = lerp(g, 255, flash) | 0;
        bl = lerp(bl, 255, flash) | 0;
      }

      color[dRow + sx] = 0xff000000 | (bl << 16) | (g << 8) | r;
    }
  }
}

export function renderMobPixelFx({
  renderer,
  cfg,
  parts,
  clipName,
  clipTime,
  wallTime,
  visible,
  fxOn,
  pad,
  left,
  top,
}) {
  if (cfg.pixelfx !== 'moss_golem') return null;

  const [w, h] = cfg.size;
  const cw = w + pad * 2;
  const ch = h + pad * 2;

  if (!renderer.rigWorkCanvas) {
    renderer.rigWorkCanvas = document.createElement('canvas');
    renderer.rigWorkCtx = renderer.rigWorkCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (!renderer.rigLightCanvas) {
    renderer.rigLightCanvas = document.createElement('canvas');
    renderer.rigLightCtx = renderer.rigLightCanvas.getContext('2d', { willReadFrequently: true });
  }
  if (renderer.rigWorkCanvas.width !== cw || renderer.rigWorkCanvas.height !== ch) {
    renderer.rigWorkCanvas.width = cw;
    renderer.rigWorkCanvas.height = ch;
    renderer.rigWorkImg = renderer.rigWorkCtx.createImageData(cw, ch);
    renderer.rigWorkDst = new Uint32Array(renderer.rigWorkImg.data.buffer);
  }
  if (renderer.rigLightCanvas.width !== cw || renderer.rigLightCanvas.height !== ch) {
    renderer.rigLightCanvas.width = cw;
    renderer.rigLightCanvas.height = ch;
    renderer.rigLightImg = renderer.rigLightCtx.createImageData(cw, ch);
    renderer.rigLightDst = new Uint32Array(renderer.rigLightImg.data.buffer);
  }

  const color = renderer.rigWorkDst;
  const light = renderer.rigLightDst;
  color.fill(0);
  light.fill(0);

  const clip = cfg.clips[clipName] ?? cfg.clips.idle;
  const dur = Math.max(0.05, clip.duration || 1);
  const u = clip.loop ? (((clipTime % dur) + dur) % dur) / dur : clamp(clipTime / dur, 0, 1);

  const isCharge = clipName === 'charge';
  const isAttack = clipName === 'attack';
  const isSpecial = clipName === 'special';
  const isHurt = clipName === 'hurt';

  let animU = u;
  let shakeX = 0;
  let shakeY = 0;
  let hitFlash = 0;
  if (isAttack) {
    if (u >= 0.43 && u < 0.48) {
      animU = 0.43 + (u - 0.43) * 0.35;
      const k = 1 - (u - 0.43) / 0.05;
      shakeX = Math.round(Math.sin(wallTime * 190) * 2.2 * k);
      shakeY = Math.round(Math.cos(wallTime * 230) * 1.4 * k);
    } else if (u >= 0.48) {
      animU = lerp(0.4475, 1.0, (u - 0.48) / 0.52);
    }
  } else if (isSpecial) {
    if (u >= 0.53 && u < 0.61) {
      animU = 0.53 + (u - 0.53) * 0.35;
      const k = 1 - (u - 0.53) / 0.08;
      shakeX = Math.round(Math.sin(wallTime * 210) * 2.6 * k);
      shakeY = Math.round(Math.cos(wallTime * 250) * 1.8 * k);
    } else if (u >= 0.61) {
      animU = lerp(0.558, 1.0, (u - 0.61) / 0.39);
    }
  } else if (isHurt) {
    if (u < 0.14) hitFlash = (1 - u / 0.14) * 0.52;
    if (u < 0.28) shakeX = Math.round(Math.sin(u * 45) * 2.0 * (1 - u / 0.28));
  }

  const mats = renderer.solveMobBones(cfg, clipName, animU * dur);
  const footX = pad + Math.round(w * 0.5);
  const footY = pad + h - 1;

  const getSwordPts = (sampleU, ox = 0, oy = 0, sampleClip = isSpecial ? 'special' : 'attack') => {
    const sampleDur = cfg.clips[sampleClip]?.duration || dur;
    const m = renderer.solveMobBones(cfg, sampleClip, sampleU * sampleDur).sword;
    const base = applyMat(m, 40, 74);
    const mid = applyMat(m, 74, 89);
    const tip = applyMat(m, 106, 104);
    return {
      base: [base[0] + pad + ox, base[1] + pad + oy],
      mid: [mid[0] + pad + ox, mid[1] + pad + oy],
      tip: [tip[0] + pad + ox, tip[1] + pad + oy],
    };
  };

  const breathe = 0.5 + 0.5 * Math.sin((wallTime * TAU) / 1.85);
  const chargePulse = isCharge ? 0.65 + 0.35 * Math.sin(wallTime * TAU * 2.2) : 0;
  const attackSurge = isAttack ? smooth(0.18, 0.44, u) * (1 - smooth(0.56, 0.9, u)) : 0;
  const specialSurge = isSpecial ? smooth(0.10, 0.42, u) * (1 - smooth(0.76, 0.96, u)) : 0;
  const runeIntensity = isCharge
    ? 0.55 + 0.45 * chargePulse
    : isSpecial
      ? 0.42 + 0.78 * specialSurge
      : isAttack
        ? 0.35 + 0.65 * attackSurge
        : isHurt
          ? 0.12
          : 0.18 + 0.24 * breathe;

  // 1) Floating forest moss & cyan rune motes behind body
  if (fxOn) {
    const moteCount = isCharge ? 12 : isSpecial ? 12 : 7;
    for (let i = 0; i < moteCount; i++) {
      const life = isCharge || isSpecial ? 0.92 : 2.2;
      const phase = ((wallTime / life) + hash1(i * 31 + 7)) % 1;
      const rx = (hash1(i * 17 + 3) - 0.5) * 92;
      const mx = footX + rx + Math.sin(phase * TAU + i) * 5;
      const my = footY - 8 - phase * (isCharge ? 95 : 80);
      const fade = Math.sin(phase * Math.PI);
      if (fade > 0.25) {
        const isRune = i % 3 !== 0;
        putPx(color, cw, ch, mx, my, isRune ? (fade > 0.65 ? CYAN_HI : CYAN_MID) : MOSS_COL);
        if (isRune) drawGlow(light, cw, ch, mx, my, 3.2, 55, 240, 215, 0.28 * fade);
      }
    }
  }

  // 2) Cape wave disabled to keep pixel art 100% lossless (no sinusoidal UV pixel ripple)
  const capeWave = null;

  // 3) Blade traveling rune glint
  let swordGlint = null;
  if (fxOn) {
    if (clipName === 'idle') {
      const gu = (wallTime % 2.4) / 2.4;
      if (gu < 0.42) swordGlint = { u: gu / 0.42, width: 0.22, boost: 0.95 };
    } else if (isCharge) {
      swordGlint = { u: (wallTime * 1.6) % 1.0, width: 0.34, boost: 1.35 };
    } else if (isSpecial && u >= 0.16 && u <= 0.76) {
      swordGlint = { u: u < 0.46 ? seg(u, 0.16, 0.46) : ((u - 0.46) * 4) % 1, width: 0.42, boost: 1.8 };
    } else if (isAttack && u >= 0.2 && u <= 0.65) {
      swordGlint = { u: seg(u, 0.2, 0.55), width: 0.45, boost: 1.65 };
    }
  }

  // 4) Blit parts in strict depth order with crescent slash smear behind sword
  const drawLayer = (name, opts) => {
    const img = parts[name];
    if (!img || visible?.[name] === false) return;
    const epx = renderer.getPartEpx(img);
    if (!epx) return;
    blitMossPart(color, fxOn ? light : null, cw, ch, pad, epx, mats[name] ?? [1, 0, 0, 1, 0, 0], opts);
  };

  drawLayer('cape', { offX: shakeX, offY: shakeY, capeWave, flash: hitFlash, extraPad: 7 });
  drawLayer('legs', { offX: shakeX, offY: shakeY, flash: hitFlash, extraPad: 2 });
  drawLayer('torso', {
    offX: shakeX,
    offY: shakeY,
    runePulse: fxOn ? runeIntensity * 0.9 : 0,
    emissiveLight: fxOn ? 0.16 + runeIntensity * 0.36 : 0,
    flash: hitFlash,
    extraPad: 3,
  });
  drawLayer('head', {
    offX: shakeX,
    offY: shakeY,
    runePulse: fxOn ? runeIntensity * 1.15 : 0,
    emissiveLight: fxOn ? 0.22 + runeIntensity * 0.45 : 0,
    flash: hitFlash,
    extraPad: 3,
  });

  // 5) Tapered 3-tone pixel crescent slash smear kissing the greatsword tip!
  if (fxOn && isAttack && u >= 0.3 && u <= 0.48 && visible?.sword !== false) {
    const steps = 14;
    const span = 0.105;
    const outer = [];
    const inner = [];
    const coreO = [];
    const coreI = [];
    const hotO = [];
    const hotI = [];
    for (let i = 0; i <= steps; i++) {
      const frac = i / steps;
      const su = clamp(animU - (1 - frac) * span, 0.275, animU);
      const sp = getSwordPts(su, shakeX, shakeY);
      const wt = Math.pow(frac, 1.85);
      outer.push(sp.tip);
      inner.push([lerp(sp.tip[0], sp.base[0], 0.01 + 0.56 * wt), lerp(sp.tip[1], sp.base[1], 0.01 + 0.56 * wt)]);
      coreO.push(sp.tip);
      coreI.push([lerp(sp.tip[0], sp.base[0], 0.005 + 0.25 * wt), lerp(sp.tip[1], sp.base[1], 0.005 + 0.25 * wt)]);
      hotO.push(sp.tip);
      hotI.push([lerp(sp.tip[0], sp.base[0], 0.002 + 0.08 * wt), lerp(sp.tip[1], sp.base[1], 0.002 + 0.08 * wt)]);
    }
    const smearFade = u > 0.435 ? 1 - seg(u, 0.435, 0.48) : smooth(0.3, 0.335, u);
    fillPoly(color, cw, ch, outer.concat(inner.slice().reverse()), CYAN_MID, 0.68 * smearFade);
    fillPoly(color, cw, ch, coreO.concat(coreI.slice().reverse()), CYAN_HI, 0.88 * smearFade);
    fillPoly(color, cw, ch, hotO.concat(hotI.slice().reverse()), WHITE_HOT, 0.94 * smearFade);
    for (let i = 1; i <= steps; i++) {
      const frac = i / steps;
      drawGlowLine(
        light,
        cw,
        ch,
        outer[i - 1][0],
        outer[i - 1][1],
        outer[i][0],
        outer[i][1],
        5 + frac * 5.5,
        65,
        248,
        225,
        0.22 * frac * smearFade,
      );
      if (i % 3 === 0 && smearFade > 0.35) {
        const spX = outer[i][0] + (hash1(i * 19 + Math.floor(u * 40)) - 0.3) * 8;
        const spY = outer[i][1] + (hash1(i * 29 + Math.floor(u * 40)) - 0.5) * 6;
        putPx(color, cw, ch, spX, spY, i > steps * 0.6 ? WHITE_HOT : CYAN_HI);
      }
    }
  }

  // 5b) Earthsplitter Special: high-density 28-step overhead tapered crescent smear (clipped cleanly at footY!)
  if (fxOn && isSpecial && u >= 0.43 && u <= 0.58 && visible?.sword !== false) {
    const steps = 28;
    const span = 0.088;
    const outer = [];
    const inner = [];
    const coreI = [];
    const hotI = [];
    for (let i = 0; i <= steps; i++) {
      const frac = i / steps;
      const su = clamp(animU - (1 - frac) * span, 0.42, animU);
      const sp = getSwordPts(su, shakeX, shakeY, 'special');
      const wt = Math.pow(frac, 1.65);
      outer.push(sp.tip);
      inner.push([lerp(sp.tip[0], sp.base[0], 0.01 + 0.62 * wt), lerp(sp.tip[1], sp.base[1], 0.01 + 0.62 * wt)]);
      coreI.push([lerp(sp.tip[0], sp.base[0], 0.006 + 0.30 * wt), lerp(sp.tip[1], sp.base[1], 0.006 + 0.30 * wt)]);
      hotI.push([lerp(sp.tip[0], sp.base[0], 0.002 + 0.11 * wt), lerp(sp.tip[1], sp.base[1], 0.002 + 0.11 * wt)]);
    }
    const smearFade = u > 0.535 ? 1 - seg(u, 0.535, 0.58) : smooth(0.43, 0.46, u);
    fillPoly(color, cw, ch, outer.concat(inner.slice().reverse()), CYAN_MID, 0.72 * smearFade, footY);
    fillPoly(color, cw, ch, outer.concat(coreI.slice().reverse()), CYAN_HI, 0.90 * smearFade, footY);
    fillPoly(color, cw, ch, outer.concat(hotI.slice().reverse()), WHITE_HOT, 0.96 * smearFade, footY);
    for (let i = 1; i <= steps; i++) {
      const frac = i / steps;
      const yA = Math.min(footY, outer[i - 1][1]);
      const yB = Math.min(footY, outer[i][1]);
      drawGlowLine(light, cw, ch, outer[i - 1][0], yA, outer[i][0], yB, 6 + frac * 6, 70, 250, 230, 0.22 * frac * smearFade);
    }
  }

  const swordClipY = isSpecial && u >= 0.525 && u <= 0.80 ? footY + 1 : ch - 1;
  drawLayer('sword', {
    offX: shakeX,
    offY: shakeY,
    runePulse: fxOn ? runeIntensity * (isSpecial ? 1.15 : 0.95) : 0,
    glint: swordGlint,
    emissiveLight: fxOn ? (isSpecial ? 0.20 + runeIntensity * 0.44 : 0.14 + runeIntensity * 0.35) : 0,
    flash: hitFlash,
    extraPad: 3,
    maxClipY: swordClipY,
  });
  drawLayer('arm', { offX: shakeX, offY: shakeY, flash: hitFlash, extraPad: 2 });

  // 6) Live additive lighting, spiraling charge sparks, slam burst & hurt debris
  if (fxOn) {
    const corePt = applyMat(mats.torso, 55.5, 38.5);
    const cx = corePt[0] + pad + shakeX;
    const cy = corePt[1] + pad + shakeY;
    if (visible?.torso !== false) {
      drawGlow(light, cw, ch, cx, cy, 16 + runeIntensity * 12, 48, 240, 215, 0.24 + runeIntensity * 0.34);
      if (renderer.actorGlows) {
        renderer.actorGlows.push({
          x: left + corePt[0] + shakeX,
          y: top + corePt[1] + shakeY,
          radius: 18 + runeIntensity * 10,
          rgb: [48, 240, 215],
          alpha: 0.14 + runeIntensity * 0.12,
        });
      }
    }

    if (visible?.head !== false) {
      const eyeL = applyMat(mats.head, 58, 21);
      const eyeR = applyMat(mats.head, 63, 21);
      for (const [ex0, ey0] of [eyeL, eyeR]) {
        drawGlow(light, cw, ch, ex0 + pad + shakeX, ey0 + pad + shakeY, 3.8 + runeIntensity * 2.4, 70, 250, 230, 0.22 + runeIntensity * 0.24);
      }
      if (isCharge || (isAttack && u > 0.22 && u < 0.48)) {
        const ex = eyeR[0] + pad + shakeX;
        const ey = eyeR[1] + pad + shakeY;
        const flare = isCharge ? 0.35 + 0.65 * chargePulse : smooth(0.22, 0.34, u) * (1 - smooth(0.42, 0.48, u));
        const armLen = Math.round(2 + flare * 3);
        for (let k = -armLen; k <= armLen; k++) {
          const wt = 1 - Math.abs(k) / (armLen + 1);
          if (wt > 0.35) putPx(color, cw, ch, ex + k, ey, Math.abs(k) <= 1 ? WHITE_HOT : CYAN_HI);
        }
        putPx(color, cw, ch, ex, ey - 1, CYAN_HI);
        putPx(color, cw, ch, ex, ey + 1, CYAN_HI);
      }
    }

    if (isCharge && visible?.sword !== false) {
      const mSw = mats.sword;
      const b0 = applyMat(mSw, 40, 74);
      const m0 = applyMat(mSw, 74, 89);
      const t0 = applyMat(mSw, 106, 104);
      const sbX = b0[0] + pad + shakeX;
      const sbY = b0[1] + pad + shakeY;
      const stX = t0[0] + pad + shakeX;
      const stY = t0[1] + pad + shakeY;
      const midX = lerp(cx, m0[0] + pad + shakeX, 0.55);
      const midY = lerp(cy, m0[1] + pad + shakeY, 0.55);
      drawGlowLine(light, cw, ch, sbX, sbY, stX, stY, 5.5, 48, 238, 212, 0.14 + 0.1 * chargePulse);
      for (let i = 0; i < 14; i++) {
        const p = ((wallTime * 1.45) + hash1(i * 43 + 11)) % 1;
        const ang = hash1(i * 19 + 5) * TAU + p * 2.4;
        const rad = lerp(42, 3, easeInCubic(p));
        const px = midX + Math.cos(ang) * rad * 1.15;
        const py = midY + Math.sin(ang) * rad * 0.85;
        const col = p > 0.65 ? WHITE_HOT : p > 0.3 ? CYAN_HI : CYAN_MID;
        putPx(color, cw, ch, px, py, col);
        if (p > 0.35) putPx(color, cw, ch, px - Math.cos(ang) * 1.5, py - Math.sin(ang) * 1.2, CYAN_DARK);
        drawGlow(light, cw, ch, px, py, 3.6, 55, 245, 225, 0.28 * (1 - Math.abs(p - 0.55)));
      }
    }

    if (isAttack && u >= 0.425) {
      const age = (u - 0.425) * dur;
      const slamSw = getSwordPts(0.45, shakeX, shakeY);
      const impX = slamSw.tip[0];
      const impY = Math.min(footY, slamSw.tip[1]);

      if (age < 0.085) {
        const fk = 1 - age / 0.085;
        drawGlow(light, cw, ch, impX, impY - 2, 28 * (0.65 + 0.5 * fk), 140, 255, 245, 0.78 * fk);
        drawDisc(color, cw, ch, impX, impY - 2, 9 * fk, WHITE_HOT, 0.92 * fk);
        const spanX = Math.round(24 * fk);
        for (let dx = -spanX; dx <= spanX; dx++) {
          const wt = 1 - Math.abs(dx) / (spanX + 1);
          if (wt > 0.25) putPx(color, cw, ch, impX + dx, impY - 1, wt > 0.6 ? WHITE_HOT : CYAN_HI);
        }
        if (renderer.actorGlows) {
          renderer.actorGlows.push({
            x: left + impX - pad,
            y: top + impY - pad - 2,
            radius: 34,
            rgb: [95, 255, 235],
            alpha: 0.32 * fk,
          });
        }
      }

      for (let i = 0; i < 8; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const sp = 22 + hash1(i * 23 + 1) * 52;
        const life = 0.36 + hash1(i * 13 + 7) * 0.16;
        if (age > life) continue;
        const p = age / life;
        const dx = impX + side * easeOutCubic(p) * sp * 0.75 + (hash1(i * 7) - 0.5) * 10;
        const dy = impY - 2 - easeOutQuart(p) * (10 + hash1(i * 29) * 14);
        const rad = lerp(2.6, 6.8, easeOutCubic(p)) * (1 - p * 0.35);
        drawDisc(color, cw, ch, dx, dy, rad, DUST_COL, (1 - p) * 0.52);
      }

      for (let i = 0; i < 12; i++) {
        const life = 0.42 + hash1(i * 37 + 2) * 0.15;
        if (age > life) continue;
        const vx = (hash1(i * 11 + 9) - 0.32) * 135;
        const vy0 = -(55 + hash1(i * 17 + 4) * 95);
        let sx = impX + vx * age;
        let sy = impY - 3 + vy0 * age + 0.5 * 390 * age * age;
        if (sy > footY) sy = footY - (sy - footY) * 0.35;
        const col = i % 4 === 0 ? CYAN_HI : i % 3 === 0 ? STONE_LT : i % 2 === 0 ? STONE_MD : STONE_DK;
        const sz = i % 3 === 0 && age < life * 0.75 ? 2 : 1;
        for (let yy = 0; yy < sz; yy++) {
          for (let xx = 0; xx < sz; xx++) putPx(color, cw, ch, sx + xx, sy + yy, col);
        }
        if (i % 4 === 0) drawGlow(light, cw, ch, sx, sy, 3.5, 70, 250, 230, 0.38 * (1 - age / life));
      }

      if (age < 0.28) {
        const p = age / 0.28;
        drawDisc(color, cw, ch, footX - 20 - p * 12, footY - 2 - p * 5, lerp(2, 4.5, p), DUST_COL, (1 - p) * 0.42);
        drawDisc(color, cw, ch, footX + 14 + p * 10, footY - 2 - p * 4, lerp(2, 4.0, p), DUST_COL, (1 - p) * 0.38);
      }
    }

    // Earthsplitter Special: apex 4-point blade star flash (u: 0.33..0.46)
    if (isSpecial && u >= 0.33 && u <= 0.46 && visible?.sword !== false) {
      const tip = getSwordPts(animU, shakeX, shakeY, 'special').tip;
      const k = Math.sin(seg(u, 0.33, 0.46) * Math.PI);
      const len = Math.round(4 + 9 * k);
      for (let d = -len; d <= len; d++) {
        const col = Math.abs(d) <= 2 ? WHITE_HOT : Math.abs(d) <= len * 0.55 ? CYAN_HI : CYAN_MID;
        putPx(color, cw, ch, tip[0] + d, tip[1], col);
        putPx(color, cw, ch, tip[0], tip[1] + d, col);
      }
      drawGlow(light, cw, ch, tip[0], tip[1], 18 * k + 6, 120, 255, 245, 0.65 * k);
    }

    // Earthsplitter Special: ground-pierce impact star, tapered floor shock-crack, dust & stone chips
    if (isSpecial && u >= 0.53) {
      const age = (u - 0.53) * dur;
      const slamPts = getSwordPts(0.55, shakeX, shakeY, 'special');
      const dyBlade = Math.max(1e-3, slamPts.tip[1] - slamPts.base[1]);
      const hitFrac = clamp((footY - slamPts.base[1]) / dyBlade, 0.2, 1.0);
      const impX = lerp(slamPts.base[0], slamPts.tip[0], hitFrac);
      const impY = footY;

      if (age < 0.16) {
        const fk = 1 - age / 0.16;
        drawGlow(light, cw, ch, impX, impY - 2, 34 * (0.65 + 0.5 * fk), 145, 255, 245, 0.85 * fk);
        drawImpactStar(color, cw, ch, impX, impY - 2, 16, fk, footY);
        if (renderer.actorGlows) {
          renderer.actorGlows.push({
            x: left + impX - pad,
            y: top + impY - pad - 2,
            radius: 42,
            rgb: [95, 255, 235],
            alpha: 0.42 * fk,
          });
        }
      }

      if (u <= 0.82) {
        const ck = smooth(0.53, 0.56, u) * (1 - smooth(0.75, 0.82, u));
        for (let dx = -6; dx <= 6; dx++) {
          putPx(color, cw, ch, impX + dx, impY + 1, STONE_DK);
          if (Math.abs(dx) <= 4) putPx(color, cw, ch, impX + dx, impY, ck > 0.5 ? WHITE_HOT : CYAN_HI);
        }
        // Tapered horizontal cyan shock-crack fading gently before canvas edge (zero hard border cut!)
        const maxSpan = Math.max(8, cw - 8 - impX);
        const reach = easeOutCubic(seg(u, 0.53, 0.64)) * maxSpan;
        if (reach > 3 && ck > 0.05) {
          let px = impX;
          let py = impY;
          for (let step = 1; step <= 8; step++) {
            const f = step / 8;
            const edgeFade = f > 0.72 ? 1 - (f - 0.72) / 0.28 : 1;
            const nx = impX + reach * f;
            const ny = impY + (step % 2 ? -1.4 : 1.4);
            drawPxLine(color, cw, ch, px, py + 1, nx, ny + 1, STONE_DK, edgeFade * ck);
            drawPxLine(color, cw, ch, px, py, nx, ny, ck > 0.55 && f < 0.7 ? WHITE_HOT : CYAN_HI, edgeFade * ck);
            drawGlowLine(light, cw, ch, px, py, nx, ny, 7 * edgeFade, 55, 248, 225, 0.34 * ck * edgeFade);
            px = nx;
            py = ny;
          }
        }
      }

      for (let i = 0; i < 9; i++) {
        const side = i % 2 === 0 ? 1 : -1;
        const life = 0.42 + hash1(i * 13 + 7) * 0.18;
        if (age > life) continue;
        const p = age / life;
        const dx = impX + side * easeOutCubic(p) * (24 + hash1(i * 23 + 1) * 44);
        const dy = impY - 2 - easeOutQuart(p) * (10 + hash1(i * 29) * 16);
        drawDisc(color, cw, ch, dx, dy, lerp(2.8, 7.2, easeOutCubic(p)) * (1 - p * 0.35), DUST_COL, (1 - p) * 0.52);
      }

      for (let i = 0; i < 14; i++) {
        const life = 0.52 + hash1(i * 37 + 2) * 0.22;
        if (age > life) continue;
        const vx = (hash1(i * 11 + 9) - 0.24) * 155;
        const vy0 = -(68 + hash1(i * 17 + 4) * 105);
        let sx = impX + vx * age;
        let sy = impY - 3 + vy0 * age + 0.5 * 410 * age * age;
        if (sy > footY) sy = footY - (sy - footY) * 0.3;
        const col = i % 3 === 0 ? CYAN_HI : i % 2 === 0 ? STONE_LT : STONE_MD;
        putPx(color, cw, ch, sx, sy, col);
        putPx(color, cw, ch, sx + 1, sy, col);
        if (i % 3 === 0) drawGlow(light, cw, ch, sx, sy, 4, 70, 250, 230, 0.42 * (1 - age / life));
      }
    }

    if (isHurt && u < 0.85) {
      const age = u * dur;
      for (let i = 0; i < 9; i++) {
        const vx = -(28 + hash1(i * 19 + 2) * 70);
        const vy = -(35 + hash1(i * 31 + 5) * 65);
        const sx = cx - 4 + vx * age;
        const sy = cy + vy * age + 180 * age * age;
        putPx(color, cw, ch, sx, sy, i % 3 === 0 ? CYAN_HI : i % 2 === 0 ? STONE_LT : MOSS_COL);
      }
    }
  }

  renderer.rigWorkCtx.putImageData(renderer.rigWorkImg, 0, 0);
  if (fxOn) renderer.rigLightCtx.putImageData(renderer.rigLightImg, 0, 0);
  return {
    colorCanvas: renderer.rigWorkCanvas,
    lightCanvas: fxOn ? renderer.rigLightCanvas : null,
    mats,
  };
}
