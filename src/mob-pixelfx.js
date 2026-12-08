// Per-body-part High-Res Crisp PixelFX renderer for Chronicle Keeper articulated monsters.
// Draws original crisp pixel-art body parts & wavy cape directly at 4x display resolution (zero EPX ripple),
// while rasterizing ALL procedural attack VFX (sword smears, shockwaves, dust puffs, impact stars, cracks,
// sparks, and debris) onto a dedicated 1x pixel-art buffer blitted crisp at exact integer scale.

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

let _vfxDirty = false;
let _mobGpuSink = null;

function putPx(color, cw, ch, x, y, col, sz = 1) {
  const ix = Math.round(x);
  const iy = Math.round(y);
  if (!col) return;
  if (_mobGpuSink) {
    for (let dy = 0; dy < sz; dy++) {
      const py = iy + dy;
      if (py < 0 || py >= ch) continue;
      for (let dx = 0; dx < sz; dx++) {
        const px = ix + dx;
        if (px < 0 || px >= cw) continue;
        _mobGpuSink.push({ type: 'px', x: px, y: py, col, a: 1 });
      }
    }
    return;
  }
  for (let dy = 0; dy < sz; dy++) {
    const py = iy + dy;
    if (py < 0 || py >= ch) continue;
    const row = py * cw;
    for (let dx = 0; dx < sz; dx++) {
      const px = ix + dx;
      if (px < 0 || px >= cw) continue;
      color[row + px] = col;
      _vfxDirty = true;
    }
  }
}

function blendPx(color, cw, ch, x, y, col, a) {
  const ix = x | 0;
  const iy = y | 0;
  if (!col || a <= 0.004 || ix < 0 || iy < 0 || ix >= cw || iy >= ch) return;
  if (_mobGpuSink) {
    _mobGpuSink.push({ type: 'px', x: ix, y: iy, col, a: a >= 0.995 ? 1 : a });
    return;
  }
  _vfxDirty = true;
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

function drawDiscPx(color, cw, ch, cx, cy, rad, col, alpha) {
  if (rad < 0.4 || alpha <= 0.01) return;
  if (_mobGpuSink) {
    _mobGpuSink.push({ type: 'disc', cx, cy, rad, col, alpha });
    return;
  }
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

function fillPolyPx(color, cw, ch, pts, col, alpha = 1, maxClipY = ch - 1) {
  if (!pts.length || alpha <= 0.01) return;
  if (_mobGpuSink) {
    _mobGpuSink.push({ type: 'poly', pts, col, alpha: alpha >= 0.995 ? 1 : alpha, maxClipY });
    return;
  }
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
        if (alpha >= 0.995) {
          color[y * cw + x] = col;
          _vfxDirty = true;
        } else {
          blendPx(color, cw, ch, x, y, col, alpha);
        }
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

function drawImpactStarPx(color, cw, ch, cx, cy, rad, k, maxClipY = ch - 1) {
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

function getCyanOverlay(renderer, img) {
  if (!renderer._mobCyanCache) renderer._mobCyanCache = new WeakMap();
  let cached = renderer._mobCyanCache.get(img);
  if (cached !== undefined) return cached;
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0);
  const src = new Uint32Array(g.getImageData(0, 0, w, h).data.buffer);
  const outImg = g.createImageData(w, h);
  const dst = new Uint32Array(outImg.data.buffer);
  let hasCyan = false;
  for (let i = 0; i < src.length; i++) {
    const col = src[i];
    if ((col >>> 24) < 128) continue;
    const r = col & 255;
    const gr = (col >>> 8) & 255;
    const bl = (col >>> 16) & 255;
    if (gr > 155 && bl > 135 && r < 145) {
      dst[i] = 0xffeedd66;
      hasCyan = true;
    }
  }
  if (!hasCyan) {
    renderer._mobCyanCache.set(img, null);
    return null;
  }
  g.putImageData(outImg, 0, 0);
  renderer._mobCyanCache.set(img, c);
  return c;
}

function drawGlow(lctx, cx, cy, rad, r, g, b, k) {
  if (!lctx || rad <= 0.5 || k <= 0.004) return;
  if (_mobGpuSink) {
    _mobGpuSink.push({ type: 'glow', cx, cy, rad, r, g, b, k: clamp(k, 0, 1) });
    return;
  }
  const grad = lctx.createRadialGradient(cx, cy, 0, cx, cy, rad);
  grad.addColorStop(0, `rgba(${r},${g},${b},${clamp(k, 0, 1).toFixed(3)})`);
  grad.addColorStop(1, `rgba(${r},${g},${b},0)`);
  lctx.fillStyle = grad;
  lctx.beginPath();
  lctx.arc(cx, cy, rad, 0, TAU);
  lctx.fill();
}

function drawGlowLine(lctx, x0, y0, x1, y1, rad, r, g, b, k) {
  if (!lctx || rad <= 0.5 || k <= 0.004) return;
  const dist = Math.hypot(x1 - x0, y1 - y0);
  const steps = Math.max(1, Math.ceil(dist / Math.max(2, rad * 0.55)));
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    drawGlow(lctx, lerp(x0, x1, u), lerp(y0, y1, u), rad, r, g, b, k);
  }
}

function drawHighResCape(ctx, img, mat, scale, pad, offX, offY, capeWave) {
  if (_mobGpuSink) {
    _mobGpuSink.push({ type: 'cape', img, mat, pad, offX, offY, capeWave });
    return;
  }
  const [a, b, c, d, tx0, ty0] = mat;
  const tx = tx0 + pad + offX;
  const ty = ty0 + pad + offY;
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(a * scale, b * scale, c * scale, d * scale, tx * scale, ty * scale);
  for (let ly = 0; ly < h; ly++) {
    const distY = Math.max(0, ly - 46);
    const wMask = smooth(4, 42, distY);
    let dx = 0;
    let dy = 0;
    if (capeWave && wMask > 0.001) {
      const travel = ly * 0.14;
      const w1 = Math.sin(capeWave.phase - travel);
      const w2 = Math.sin(capeWave.phase * 1.73 - travel * 1.55 + 1.1) * 0.45;
      dx = (w1 * 0.95 + w2 * 0.55) * capeWave.amp * wMask + capeWave.gustX * wMask;
      dy = (w1 * 0.25) * capeWave.amp * wMask + capeWave.gustY * wMask * 0.5;
    }
    ctx.drawImage(img, 0, ly, w, 1, dx, ly + dy, w, 1.04);
  }
  ctx.restore();
}

function drawHighResPart(ctx, lctx, renderer, img, mat, scale, pad, opts = {}) {
  if (_mobGpuSink) {
    _mobGpuSink.push({ type: 'part', img, mat, pad, opts, hasLight: Boolean(lctx) });
    return;
  }
  const {
    offX = 0,
    offY = 0,
    runePulse = 0,
    emissiveLight = 0,
    maxClipY = null,
  } = opts;
  const [a, b, c, d, tx0, ty0] = mat;
  const tx = tx0 + pad + offX;
  const ty = ty0 + pad + offY;

  ctx.save();
  if (maxClipY !== null) {
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.beginPath();
    ctx.rect(0, 0, 9999, maxClipY + 1);
    ctx.clip();
  }
  ctx.imageSmoothingEnabled = false;
  ctx.setTransform(a * scale, b * scale, c * scale, d * scale, tx * scale, ty * scale);
  ctx.drawImage(img, 0, 0);

  const cyanOverlay = (runePulse > 0.02 || emissiveLight > 0.02) ? getCyanOverlay(renderer, img) : null;
  if (cyanOverlay && runePulse > 0.02) {
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = clamp(runePulse * 0.55, 0, 0.85);
    ctx.drawImage(cyanOverlay, 0, 0);
  }
  ctx.restore();

  if (lctx && cyanOverlay && emissiveLight > 0.02) {
    lctx.save();
    if (maxClipY !== null) {
      lctx.setTransform(scale, 0, 0, scale, 0, 0);
      lctx.beginPath();
      lctx.rect(0, 0, 9999, maxClipY + 1);
      lctx.clip();
    }
    lctx.imageSmoothingEnabled = false;
    lctx.globalCompositeOperation = 'lighter';
    lctx.globalAlpha = clamp(emissiveLight * 0.7, 0, 0.75);
    lctx.setTransform(a * scale, b * scale, c * scale, d * scale, tx * scale, ty * scale);
    lctx.drawImage(cyanOverlay, 0, 0);
    lctx.restore();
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
  scale = 1,
  gpuSink = null,
}) {
  if (cfg.pixelfx !== 'moss_golem') return null;

  const isGpu = Boolean(gpuSink);
  const [w, h] = cfg.size;
  const cw = w + pad * 2;
  const ch = h + pad * 2;
  const pw = cw * scale;
  const ph = ch * scale;

  let ctx = null;
  let lctx = fxOn ? true : null;
  let vfxCanvas = null;
  let vfxCtx = null;
  let vfxImg = null;
  let vfxColor = true;

  if (!isGpu) {
    if (!renderer.rigWorkCanvas) {
      renderer.rigWorkCanvas = document.createElement('canvas');
      renderer.rigWorkCtx = renderer.rigWorkCanvas.getContext('2d');
    }
    if (!renderer.rigLightCanvas) {
      renderer.rigLightCanvas = document.createElement('canvas');
      renderer.rigLightCtx = renderer.rigLightCanvas.getContext('2d');
    }
    if (!renderer.rigVfxCanvas) {
      renderer.rigVfxCanvas = document.createElement('canvas');
      renderer.rigVfxCtx = renderer.rigVfxCanvas.getContext('2d');
    }
    if (renderer.rigWorkCanvas.width !== pw || renderer.rigWorkCanvas.height !== ph) {
      renderer.rigWorkCanvas.width = pw;
      renderer.rigWorkCanvas.height = ph;
    }
    if (renderer.rigLightCanvas.width !== pw || renderer.rigLightCanvas.height !== ph) {
      renderer.rigLightCanvas.width = pw;
      renderer.rigLightCanvas.height = ph;
    }
    if (renderer.rigVfxCanvas.width !== cw || renderer.rigVfxCanvas.height !== ch) {
      renderer.rigVfxCanvas.width = cw;
      renderer.rigVfxCanvas.height = ch;
      renderer.rigVfxCtx.imageSmoothingEnabled = false;
      renderer.rigVfxImg = renderer.rigVfxCtx.createImageData(cw, ch);
      renderer.rigVfxColor = new Uint32Array(renderer.rigVfxImg.data.buffer);
    }

    ctx = renderer.rigWorkCtx;
    lctx = fxOn ? renderer.rigLightCtx : null;
    vfxCanvas = renderer.rigVfxCanvas;
    vfxCtx = renderer.rigVfxCtx;
    vfxImg = renderer.rigVfxImg;
    vfxColor = renderer.rigVfxColor;
    vfxColor.fill(0);
    _vfxDirty = false;
  }

  const flushVfxPx = () => {
    if (isGpu || !_vfxDirty) return;
    vfxCtx.putImageData(vfxImg, 0, 0);
    ctx.save();
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(vfxCanvas, 0, 0);
    ctx.restore();
    vfxColor.fill(0);
    _vfxDirty = false;
  };

  if (!isGpu) {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, pw, ph);
    ctx.imageSmoothingEnabled = false;
    if (lctx) {
      lctx.setTransform(1, 0, 0, 1, 0, 0);
      lctx.clearRect(0, 0, pw, ph);
      lctx.imageSmoothingEnabled = false;
    }
  }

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
      shakeX = Math.sin(wallTime * 190) * 2.2 * k;
      shakeY = Math.cos(wallTime * 230) * 1.4 * k;
    } else if (u >= 0.48) {
      animU = lerp(0.4475, 1.0, (u - 0.48) / 0.52);
    }
  } else if (isSpecial) {
    if (u >= 0.53 && u < 0.61) {
      animU = 0.53 + (u - 0.53) * 0.35;
      const k = 1 - (u - 0.53) / 0.08;
      shakeX = Math.sin(wallTime * 210) * 2.6 * k;
      shakeY = Math.cos(wallTime * 250) * 1.8 * k;
    } else if (u >= 0.61) {
      animU = lerp(0.558, 1.0, (u - 0.61) / 0.39);
    }
  } else if (isHurt) {
    if (u < 0.14) hitFlash = (1 - u / 0.14) * 0.52;
    if (u < 0.28) shakeX = Math.sin(u * 45) * 2.0 * (1 - u / 0.28);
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

  // 1) Floating forest moss & cyan rune motes behind body (crisp 1x pixel buffer)
  if (fxOn) {
    if (!isGpu && lctx) {
      lctx.setTransform(scale, 0, 0, scale, 0, 0);
      lctx.globalCompositeOperation = 'lighter';
    }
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
        putPx(vfxColor, cw, ch, mx, my, isRune ? (fade > 0.65 ? CYAN_HI : CYAN_MID) : MOSS_COL, 1);
        if (isRune) drawGlow(lctx, mx, my, 3.2, 55, 240, 215, 0.28 * fade);
      }
    }
    flushVfxPx();
  }

  // 2) Cape wind-wave parameters (silky high-res horizontal ribbons, zero EPX ripple)
  const capeWave = fxOn
    ? isCharge
      ? { phase: wallTime * 11.5, amp: 2.75, gustX: -2.4, gustY: -1.1 }
      : isSpecial
        ? {
            phase: wallTime * 13.5,
            amp: 2.0 + 2.4 * smooth(0.28, 0.58, u) * (1 - smooth(0.78, 1, u)),
            gustX: u > 0.45 && u < 0.78 ? -3.8 * Math.sin(seg(u, 0.45, 0.78) * Math.PI) : 1.1 * Math.sin(u * Math.PI),
            gustY: u > 0.45 && u < 0.78 ? -1.8 * Math.sin(seg(u, 0.45, 0.78) * Math.PI) : 0,
          }
        : isAttack
          ? {
              phase: wallTime * 13.0,
              amp: 2.2 + 1.8 * smooth(0.25, 0.55, u) * (1 - smooth(0.7, 1, u)),
              gustX: u > 0.34 && u < 0.7 ? -3.0 * Math.sin(seg(u, 0.34, 0.7) * Math.PI) : 0.8 * Math.sin(u * Math.PI),
              gustY: u > 0.34 && u < 0.7 ? -1.4 * Math.sin(seg(u, 0.34, 0.7) * Math.PI) : 0,
            }
          : isHurt
            ? { phase: wallTime * 14.0, amp: 2.6 * (1 - u * 0.6), gustX: 2.6 * Math.sin(u * Math.PI), gustY: -0.6 }
            : { phase: wallTime * 4.4, amp: 1.55, gustX: -0.55, gustY: -0.2 }
    : null;

  // 3) Draw crisp 4x high-res body layers in strict depth order
  const drawLayer = (name, opts) => {
    const img = parts[name];
    if (!img || visible?.[name] === false) return;
    drawHighResPart(ctx, lctx, renderer, img, mats[name] ?? [1, 0, 0, 1, 0, 0], scale, pad, opts);
  };

  if (parts.cape && visible?.cape !== false) {
    drawHighResCape(ctx, parts.cape, mats.cape ?? [1, 0, 0, 1, 0, 0], scale, pad, shakeX, shakeY, capeWave);
  }
  drawLayer('legs', { offX: shakeX, offY: shakeY });
  drawLayer('torso', {
    offX: shakeX,
    offY: shakeY,
    runePulse: fxOn ? runeIntensity * 0.9 : 0,
    emissiveLight: fxOn ? 0.16 + runeIntensity * 0.36 : 0,
  });
  drawLayer('head', {
    offX: shakeX,
    offY: shakeY,
    runePulse: fxOn ? runeIntensity * 1.15 : 0,
    emissiveLight: fxOn ? 0.22 + runeIntensity * 0.45 : 0,
  });

  if (!isGpu && lctx) {
    lctx.setTransform(scale, 0, 0, scale, 0, 0);
    lctx.globalCompositeOperation = 'lighter';
  }

  // 4) Tapered 3-tone crescent slash smear kissing the greatsword tip (crisp 1x pixel buffer)
  if (fxOn && isAttack && u >= 0.3 && u <= 0.48 && visible?.sword !== false) {
    const steps = 14;
    const span = 0.105;
    const outer = [];
    const inner = [];
    const coreI = [];
    const hotI = [];
    for (let i = 0; i <= steps; i++) {
      const frac = i / steps;
      const su = clamp(animU - (1 - frac) * span, 0.275, animU);
      const sp = getSwordPts(su, shakeX, shakeY);
      const wt = Math.pow(frac, 1.85);
      outer.push(sp.tip);
      inner.push([lerp(sp.tip[0], sp.base[0], 0.01 + 0.56 * wt), lerp(sp.tip[1], sp.base[1], 0.01 + 0.56 * wt)]);
      coreI.push([lerp(sp.tip[0], sp.base[0], 0.005 + 0.25 * wt), lerp(sp.tip[1], sp.base[1], 0.005 + 0.25 * wt)]);
      hotI.push([lerp(sp.tip[0], sp.base[0], 0.002 + 0.08 * wt), lerp(sp.tip[1], sp.base[1], 0.002 + 0.08 * wt)]);
    }
    const smearFade = u > 0.435 ? 1 - seg(u, 0.435, 0.48) : smooth(0.3, 0.335, u);
    fillPolyPx(vfxColor, cw, ch, outer.concat(inner.slice().reverse()), CYAN_MID, 0.68 * smearFade);
    fillPolyPx(vfxColor, cw, ch, outer.concat(coreI.slice().reverse()), CYAN_HI, 0.88 * smearFade);
    fillPolyPx(vfxColor, cw, ch, outer.concat(hotI.slice().reverse()), WHITE_HOT, 0.94 * smearFade);
    for (let i = 1; i <= steps; i++) {
      const frac = i / steps;
      drawGlowLine(lctx, outer[i - 1][0], outer[i - 1][1], outer[i][0], outer[i][1], 5 + frac * 5.5, 65, 248, 225, 0.22 * frac * smearFade);
      if (i % 3 === 0 && smearFade > 0.35) {
        const spX = outer[i][0] + (hash1(i * 19 + Math.floor(u * 40)) - 0.3) * 8;
        const spY = outer[i][1] + (hash1(i * 29 + Math.floor(u * 40)) - 0.5) * 6;
        putPx(vfxColor, cw, ch, spX, spY, i > steps * 0.6 ? WHITE_HOT : CYAN_HI, 1);
      }
    }
    flushVfxPx();
  }

  // 4b) Earthsplitter Special: high-density 28-step overhead tapered crescent smear (crisp 1x pixel buffer)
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
    fillPolyPx(vfxColor, cw, ch, outer.concat(inner.slice().reverse()), CYAN_MID, 0.72 * smearFade, footY);
    fillPolyPx(vfxColor, cw, ch, outer.concat(coreI.slice().reverse()), CYAN_HI, 0.90 * smearFade, footY);
    fillPolyPx(vfxColor, cw, ch, outer.concat(hotI.slice().reverse()), WHITE_HOT, 0.96 * smearFade, footY);
    for (let i = 1; i <= steps; i++) {
      const frac = i / steps;
      const yA = Math.min(footY, outer[i - 1][1]);
      const yB = Math.min(footY, outer[i][1]);
      drawGlowLine(lctx, outer[i - 1][0], yA, outer[i][0], yB, 6 + frac * 6, 70, 250, 230, 0.22 * frac * smearFade);
    }
    flushVfxPx();
  }

  const swordClipY = isSpecial && u >= 0.525 && u <= 0.80 ? footY + 1 : null;
  drawLayer('sword', {
    offX: shakeX,
    offY: shakeY,
    runePulse: fxOn ? runeIntensity * (isSpecial ? 1.15 : 0.95) : 0,
    emissiveLight: fxOn ? (isSpecial ? 0.20 + runeIntensity * 0.44 : 0.14 + runeIntensity * 0.35) : 0,
    maxClipY: swordClipY,
  });
  drawLayer('arm', { offX: shakeX, offY: shakeY });

  if (!isGpu && lctx) {
    lctx.setTransform(scale, 0, 0, scale, 0, 0);
    lctx.globalCompositeOperation = 'lighter';
  }

  // 5) Live additive lighting, spiraling charge sparks, slam burst & hurt debris (crisp 1x pixel buffer)
  if (fxOn) {
    const corePt = applyMat(mats.torso, 55.5, 38.5);
    const cx = corePt[0] + pad + shakeX;
    const cy = corePt[1] + pad + shakeY;
    if (visible?.torso !== false) {
      drawGlow(lctx, cx, cy, 16 + runeIntensity * 12, 48, 240, 215, 0.24 + runeIntensity * 0.34);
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
        drawGlow(lctx, ex0 + pad + shakeX, ey0 + pad + shakeY, 3.8 + runeIntensity * 2.4, 70, 250, 230, 0.22 + runeIntensity * 0.24);
      }
      if (isCharge || (isAttack && u > 0.22 && u < 0.48)) {
        const ex = eyeR[0] + pad + shakeX;
        const ey = eyeR[1] + pad + shakeY;
        const flare = isCharge ? 0.35 + 0.65 * chargePulse : smooth(0.22, 0.34, u) * (1 - smooth(0.42, 0.48, u));
        const armLen = Math.round(2 + flare * 3);
        for (let k = -armLen; k <= armLen; k++) {
          const wt = 1 - Math.abs(k) / (armLen + 1);
          if (wt > 0.35) putPx(vfxColor, cw, ch, ex + k, ey, Math.abs(k) <= 1 ? WHITE_HOT : CYAN_HI, 1);
        }
        putPx(vfxColor, cw, ch, ex, ey - 1, CYAN_HI, 1);
        putPx(vfxColor, cw, ch, ex, ey + 1, CYAN_HI, 1);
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
      drawGlowLine(lctx, sbX, sbY, stX, stY, 5.5, 48, 238, 212, 0.14 + 0.1 * chargePulse);
      for (let i = 0; i < 14; i++) {
        const p = ((wallTime * 1.45) + hash1(i * 43 + 11)) % 1;
        const ang = hash1(i * 19 + 5) * TAU + p * 2.4;
        const rad = lerp(42, 3, easeInCubic(p));
        const px = midX + Math.cos(ang) * rad * 1.15;
        const py = midY + Math.sin(ang) * rad * 0.85;
        const col = p > 0.65 ? WHITE_HOT : p > 0.3 ? CYAN_HI : CYAN_MID;
        putPx(vfxColor, cw, ch, px, py, col, 1);
        if (p > 0.35) putPx(vfxColor, cw, ch, px - Math.cos(ang) * 1.5, py - Math.sin(ang) * 1.2, CYAN_DARK, 1);
        drawGlow(lctx, px, py, 3.6, 55, 245, 225, 0.28 * (1 - Math.abs(p - 0.55)));
      }
    }

    if (isAttack && u >= 0.425) {
      const age = (u - 0.425) * dur;
      const slamSw = getSwordPts(0.45, shakeX, shakeY);
      const impX = slamSw.tip[0];
      const impY = Math.min(footY, slamSw.tip[1]);

      if (age < 0.085) {
        const fk = 1 - age / 0.085;
        drawGlow(lctx, impX, impY - 2, 28 * (0.65 + 0.5 * fk), 140, 255, 245, 0.78 * fk);
        drawDiscPx(vfxColor, cw, ch, impX, impY - 2, 9 * fk, WHITE_HOT, 0.92 * fk);
        const spanX = Math.round(24 * fk);
        for (let dx = -spanX; dx <= spanX; dx++) {
          const wt = 1 - Math.abs(dx) / (spanX + 1);
          if (wt > 0.25) putPx(vfxColor, cw, ch, impX + dx, impY - 1, wt > 0.6 ? WHITE_HOT : CYAN_HI, 1);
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
        drawDiscPx(vfxColor, cw, ch, dx, dy, rad, DUST_COL, (1 - p) * 0.52);
      }

      for (let i = 0; i < 12; i++) {
        const life = 0.42 + hash1(i * 37 + 2) * 0.15;
        if (age > life) continue;
        const vx = (hash1(i * 11 + 9) - 0.32) * 135;
        const vy0 = -(55 + hash1(i * 17 + 4) * 95);
        const sx = impX + vx * age;
        let sy = impY - 3 + vy0 * age + 0.5 * 390 * age * age;
        if (sy > footY) sy = footY - (sy - footY) * 0.35;
        const col = i % 4 === 0 ? CYAN_HI : i % 3 === 0 ? STONE_LT : i % 2 === 0 ? STONE_MD : STONE_DK;
        const sz = i % 3 === 0 && age < life * 0.75 ? 2 : 1;
        putPx(vfxColor, cw, ch, sx, sy, col, sz);
        if (i % 4 === 0) drawGlow(lctx, sx, sy, 3.5, 70, 250, 230, 0.38 * (1 - age / life));
      }

      if (age < 0.28) {
        const p = age / 0.28;
        drawDiscPx(vfxColor, cw, ch, footX - 20 - p * 12, footY - 2 - p * 5, lerp(2, 4.5, p), DUST_COL, (1 - p) * 0.42);
        drawDiscPx(vfxColor, cw, ch, footX + 14 + p * 10, footY - 2 - p * 4, lerp(2, 4.0, p), DUST_COL, (1 - p) * 0.38);
      }
    }

    if (isSpecial && u >= 0.33 && u <= 0.46 && visible?.sword !== false) {
      const tip = getSwordPts(animU, shakeX, shakeY, 'special').tip;
      const k = Math.sin(seg(u, 0.33, 0.46) * Math.PI);
      const len = Math.round(4 + 9 * k);
      for (let d = -len; d <= len; d++) {
        const col = Math.abs(d) <= 2 ? WHITE_HOT : Math.abs(d) <= len * 0.55 ? CYAN_HI : CYAN_MID;
        putPx(vfxColor, cw, ch, tip[0] + d, tip[1], col, 1);
        putPx(vfxColor, cw, ch, tip[0], tip[1] + d, col, 1);
      }
      drawGlow(lctx, tip[0], tip[1], 18 * k + 6, 120, 255, 245, 0.65 * k);
    }

    if (isSpecial && u >= 0.53) {
      const age = (u - 0.53) * dur;
      const slamPts = getSwordPts(0.55, shakeX, shakeY, 'special');
      const dyBlade = Math.max(1e-3, slamPts.tip[1] - slamPts.base[1]);
      const hitFrac = clamp((footY - slamPts.base[1]) / dyBlade, 0.2, 1.0);
      const impX = lerp(slamPts.base[0], slamPts.tip[0], hitFrac);
      const impY = footY;

      if (age < 0.16) {
        const fk = 1 - age / 0.16;
        drawGlow(lctx, impX, impY - 2, 34 * (0.65 + 0.5 * fk), 145, 255, 245, 0.85 * fk);
        drawImpactStarPx(vfxColor, cw, ch, impX, impY - 2, 16, fk, footY);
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
          putPx(vfxColor, cw, ch, impX + dx, impY + 1, STONE_DK, 1);
          if (Math.abs(dx) <= 4) putPx(vfxColor, cw, ch, impX + dx, impY, ck > 0.5 ? WHITE_HOT : CYAN_HI, 1);
        }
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
            drawPxLine(vfxColor, cw, ch, px, py + 1, nx, ny + 1, STONE_DK, edgeFade * ck);
            drawPxLine(vfxColor, cw, ch, px, py, nx, ny, ck > 0.55 && f < 0.7 ? WHITE_HOT : CYAN_HI, edgeFade * ck);
            drawGlowLine(lctx, px, py, nx, ny, 7 * edgeFade, 55, 248, 225, 0.34 * ck * edgeFade);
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
        drawDiscPx(vfxColor, cw, ch, dx, dy, lerp(2.8, 7.2, easeOutCubic(p)) * (1 - p * 0.35), DUST_COL, (1 - p) * 0.52);
      }

      for (let i = 0; i < 14; i++) {
        const life = 0.52 + hash1(i * 37 + 2) * 0.22;
        if (age > life) continue;
        const vx = (hash1(i * 11 + 9) - 0.24) * 155;
        const vy0 = -(68 + hash1(i * 17 + 4) * 105);
        const sx = impX + vx * age;
        let sy = impY - 3 + vy0 * age + 0.5 * 410 * age * age;
        if (sy > footY) sy = footY - (sy - footY) * 0.3;
        const col = i % 3 === 0 ? CYAN_HI : i % 2 === 0 ? STONE_LT : STONE_MD;
        putPx(vfxColor, cw, ch, sx, sy, col, 2);
        if (i % 3 === 0) drawGlow(lctx, sx, sy, 4, 70, 250, 230, 0.42 * (1 - age / life));
      }
    }

    if (isHurt && u < 0.85) {
      const age = u * dur;
      for (let i = 0; i < 9; i++) {
        const vx = -(28 + hash1(i * 19 + 2) * 70);
        const vy = -(35 + hash1(i * 31 + 5) * 65);
        const sx = cx - 4 + vx * age;
        const sy = cy + vy * age + 180 * age * age;
        putPx(vfxColor, cw, ch, sx, sy, i % 3 === 0 ? CYAN_HI : i % 2 === 0 ? STONE_LT : MOSS_COL, 1);
      }
    }

    flushVfxPx();
  }

  if (isGpu) {
    return {
      ops: gpuSink,
      cw,
      ch,
      pw,
      ph,
      scale,
      hitFlash,
      hasLight: Boolean(fxOn),
      mats,
    };
  }

  if (hitFlash > 0.01) {
    ctx.save();
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.globalCompositeOperation = 'source-atop';
    ctx.fillStyle = `rgba(255,255,255,${hitFlash.toFixed(3)})`;
    ctx.fillRect(0, 0, pw, ph);
    ctx.restore();
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  if (lctx) lctx.setTransform(1, 0, 0, 1, 0, 0);
  return {
    colorCanvas: renderer.rigWorkCanvas,
    lightCanvas: fxOn ? renderer.rigLightCanvas : null,
    mats,
  };
}

export function collectMobDrawOps(params) {
  const ops = [];
  const prev = _mobGpuSink;
  _mobGpuSink = ops;
  try {
    return renderMobPixelFx({ ...params, gpuSink: ops });
  } finally {
    _mobGpuSink = prev;
  }
}
