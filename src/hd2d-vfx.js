import { GAME_TIME_SCALE } from './data.js';

export const HD2D_VFX_IDS = ['lotus_reckoning', 'grand_trinity'];

const TAU = Math.PI * 2;
const clamp = (v, lo = 0, hi = 1) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / Math.max(1e-5, b - a));
  return t * t * (3 - 2 * t);
};
const easeOutCubic = (t) => 1 - Math.pow(1 - clamp(t), 3);
const easeOutBack = (t) => {
  const u = clamp(t);
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
};

function hash1(n) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

function rgba(rgb, a) {
  return `rgba(${rgb[0]},${rgb[1]},${rgb[2]},${clamp(a, 0, 1).toFixed(3)})`;
}

// ============================================================================
// REUSABLE 120FPS OCTOPATH HD-2D OPTICAL PRIMITIVES (960x540 space, ZERO BLUR)
// ============================================================================

/**
 * Razor-sharp tapered curved Bezier energy blade (narrow 4-7px white-hot core,
 * 18-32px glowing amber-gold flame edge, feathery fiery plume tail, 2 parallel
 * razor air-shear needles, leading star flare, and directional velocity sparks).
 */
export function drawSlashRibbon(ctx, p0, cp, p1, maxW, progress, palette, alpha = 1) {
  const u = clamp(progress, 0, 1);
  if (alpha <= 0.005 || u <= 0 || u >= 1) return;

  // Rapid carve (0..0.18), then long luminous razor decay (0.18..1.0) so slashes overlap
  const head = easeOutCubic(clamp(u / 0.18, 0, 1));
  const tail = smoothstep(0.14, 0.96, u) * 0.58;
  const s0 = clamp(tail, 0, Math.max(0, head - 0.04));
  const s1 = head;
  const lifeFade = (1 - smoothstep(0.28, 1.0, u)) * alpha;
  if (lifeFade <= 0.005) return;

  const evalQ = (t) => {
    const it = 1 - t;
    const x = it * it * p0[0] + 2 * it * t * cp[0] + t * t * p1[0];
    const y = it * it * p0[1] + 2 * it * t * cp[1] + t * t * p1[1];
    const tx = 2 * it * (cp[0] - p0[0]) + 2 * t * (p1[0] - cp[0]);
    const ty = 2 * it * (cp[1] - p0[1]) + 2 * t * (p1[1] - cp[1]);
    const len = Math.hypot(tx, ty) || 1;
    return [x, y, -ty / len, tx / len, tx / len, ty / len];
  };

  const STEPS = 28;
  const shrink = 1 - smoothstep(0.22, 1.0, u) * 0.52;
  const pts = new Array(STEPS + 1);
  for (let i = 0; i <= STEPS; i++) {
    const f = i / STEPS;
    const t = lerp(s0, s1, f);
    const q = evalQ(t);
    // Needle-sharp at both ends, lean swept power ridge near f=0.72
    const profile = Math.pow(Math.sin(f * Math.PI), 1.15) * (0.28 + 0.72 * f);
    const w = maxW * profile * shrink;
    pts[i] = [q[0], q[1], q[2], q[3], w, q[4], q[5]];
  }

  const traceHalf = (halfWScale, fixedCap = Infinity) => {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < STEPS; i++) {
      const [x, y, nx, ny, w] = pts[i];
      const hw = Math.min(fixedCap, w * halfWScale);
      ctx.lineTo(x + nx * hw, y + ny * hw);
    }
    ctx.lineTo(pts[STEPS][0], pts[STEPS][1]);
    for (let i = STEPS - 1; i >= 1; i--) {
      const [x, y, nx, ny, w] = pts[i];
      const hw = Math.min(fixedCap, w * halfWScale);
      ctx.lineTo(x - nx * hw, y - ny * hw);
    }
    ctx.closePath();
  };

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Pass 1: Soft wide fiery energy bloom wash (low opacity so there's zero banana-tube edge)
  traceHalf(1.95);
  ctx.fillStyle = rgba(palette.outer, lifeFade * 0.17);
  ctx.fill();

  // Pass 2: Glowing amber-gold flame edge (18-32px total width -> 9-16px half-width)
  traceHalf(1.0);
  ctx.fillStyle = rgba(palette.outer, lifeFade * 0.52);
  ctx.fill();

  // Pass 3: Vivid molten inner energy
  traceHalf(0.54);
  ctx.fillStyle = rgba(palette.mid, lifeFade * 0.84);
  ctx.fill();

  // Pass 4: Blinding white-hot razor core (4-7px total width -> 2.0-3.5px half-width)
  traceHalf(0.26, 3.4);
  ctx.fillStyle = rgba(palette.core ?? [255, 254, 245], lifeFade * 0.98);
  ctx.fill();

  // Feathery fiery energy plume tail trailing off the rear curve
  const plumeCount = 7;
  const seedBase = Math.round(p0[0] * 0.17 + p1[1] * 0.31);
  for (let i = 0; i < plumeCount; i++) {
    const r1 = hash1(seedBase + i * 3.91);
    const idx = Math.max(2, Math.min(STEPS - 3, Math.floor((0.12 + r1 * 0.48) * STEPS)));
    const [bx, by, nx, ny, , tx, ty] = pts[idx];
    const side = i % 2 === 0 ? 1 : -1;
    const plumeLen = (26 + r1 * 48) * (1 - u * 0.45);
    const driftN = side * (maxW * (0.85 + r1 * 1.15) + u * 16);
    const ex = bx - tx * plumeLen + nx * driftN;
    const ey = by - ty * plumeLen + ny * driftN;
    const mx = bx - tx * plumeLen * 0.45 + nx * driftN * 0.42;
    const my = by - ty * plumeLen * 0.45 + ny * driftN * 0.42;

    ctx.beginPath();
    ctx.moveTo(bx, by);
    ctx.quadraticCurveTo(mx, my, ex, ey);
    ctx.strokeStyle = rgba(palette.outer, lifeFade * 0.48);
    ctx.lineWidth = 3.2;
    ctx.stroke();
    ctx.strokeStyle = rgba(palette.mid, lifeFade * 0.72);
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }

  // 2 razor-thin parallel air-shear needles flanking the cut
  for (const offsetDir of [-1, 1]) {
    const echoFade = lifeFade * (offsetDir === 1 ? 0.64 : 0.46);
    const shift = maxW * (1.28 + u * 0.95) * offsetDir;
    ctx.beginPath();
    for (let i = 0; i <= STEPS; i++) {
      const [x, y, nx, ny] = pts[i];
      const pinch = Math.sin((i / STEPS) * Math.PI);
      const px = x + nx * shift * (0.45 + 0.55 * pinch);
      const py = y + ny * shift * (0.45 + 0.55 * pinch);
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.strokeStyle = rgba(palette.mid, echoFade * 0.52);
    ctx.lineWidth = 2.0;
    ctx.stroke();
    ctx.strokeStyle = rgba(palette.core ?? [255, 254, 245], echoFade * 0.88);
    ctx.lineWidth = 1.0;
    ctx.stroke();
  }

  // Leading tip optical 4-point star flare
  const tip = evalQ(s1);
  if (u < 0.72) {
    const tipFade = lifeFade * (1 - u / 0.72);
    const rFlare = maxW * 2.2;
    const g = ctx.createRadialGradient(tip[0], tip[1], 0, tip[0], tip[1], rFlare);
    g.addColorStop(0, rgba([255, 254, 245], tipFade * 0.98));
    g.addColorStop(0.28, rgba(palette.mid, tipFade * 0.62));
    g.addColorStop(1, rgba(palette.outer, 0));
    ctx.fillStyle = g;
    ctx.fillRect(tip[0] - rFlare, tip[1] - rFlare, rFlare * 2, rFlare * 2);

    // Crisp horizontal/vertical optical glint spikes at blade tip
    const spikeW = 28 * tipFade;
    const spikeH = 14 * tipFade;
    ctx.fillStyle = rgba([255, 254, 245], tipFade * 0.95);
    ctx.fillRect(tip[0] - spikeW, tip[1] - 1, spikeW * 2, 2);
    ctx.fillRect(tip[0] - 1, tip[1] - spikeH, 2, spikeH * 2);
  }

  // 18 flying directional velocity sparks shearing along the blade
  const sparkCount = 18;
  for (let i = 0; i < sparkCount; i++) {
    const r1 = hash1(seedBase + i * 3.17);
    const r2 = hash1(seedBase + i * 7.43 + 1.9);
    const sampleT = lerp(s0 + 0.08 * (s1 - s0), s1, r1);
    const q = evalQ(sampleT);
    const flyDist = (16 + r2 * 84) * smoothstep(0.03, 0.88, u);
    const sideJitter = (r2 - 0.5) * maxW * 2.4;
    const sx = q[0] + q[4] * flyDist + q[2] * sideJitter;
    const sy = q[1] + q[5] * flyDist + q[3] * sideJitter;
    const len = 12 + r1 * 26 * (1 - u * 0.45);
    ctx.strokeStyle = i % 3 === 0
      ? rgba([255, 254, 245], lifeFade * 0.94)
      : rgba(palette.mid, lifeFade * 0.78);
    ctx.lineWidth = i % 3 === 0 ? 2.0 : 1.3;
    ctx.beginPath();
    ctx.moveTo(sx - q[4] * len * 0.5, sy - q[5] * len * 0.5);
    ctx.lineTo(sx + q[4] * len * 0.5, sy + q[5] * len * 0.5);
    ctx.stroke();
  }

  ctx.restore();
}

/**
 * Radiant, dense, glowing 3D-foreshortened celestial disc / impact ring with
 * translucent radial nebula wash, thick luminous double rim rings with white-hot
 * inner edge, bold ornate concentric rune blocks, glowing 8-point star, and
 * 8 blazing orbiting optical star-flare nodes (plus optional radial shock rays).
 */
export function drawPerspectiveMagicCircle(ctx, cx, cy, rx, ry, rot, progress, palette, alpha = 1, opts = null) {
  const a = clamp(alpha, 0, 1);
  if (a <= 0.005 || rx <= 2 || ry <= 1) return;
  const appear = smoothstep(0, 0.16, progress);
  const scaleR = 0.78 + 0.22 * easeOutCubic(appear);
  const rX = rx * scaleR;
  const rY = ry * scaleR;
  const ratioY = rY / rX;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(cx, cy);
  ctx.scale(1, ratioY);

  // 1. Dense radiant translucent nebula wash filling the celestial disc + soft outer halo
  const haloG = ctx.createRadialGradient(0, 0, rX * 0.1, 0, 0, rX * 1.36);
  haloG.addColorStop(0, rgba(palette.core ?? [255, 254, 245], a * 0.34));
  haloG.addColorStop(0.45, rgba(palette.mid, a * 0.28));
  haloG.addColorStop(0.76, rgba(palette.outer, a * 0.42));
  haloG.addColorStop(0.92, rgba(palette.outer, a * 0.14));
  haloG.addColorStop(1, rgba(palette.outer, 0));
  ctx.fillStyle = haloG;
  ctx.beginPath();
  ctx.arc(0, 0, rX * 1.36, 0, TAU);
  ctx.fill();

  // Concentrated glowing ring-wash band inside the double rim
  const bandG = ctx.createRadialGradient(0, 0, rX * 0.62, 0, 0, rX * 1.05);
  bandG.addColorStop(0, rgba(palette.outer, 0));
  bandG.addColorStop(0.55, rgba(palette.mid, a * 0.32));
  bandG.addColorStop(0.84, rgba(palette.core ?? [255, 254, 245], a * 0.38));
  bandG.addColorStop(1, rgba(palette.outer, 0));
  ctx.fillStyle = bandG;
  ctx.beginPath();
  ctx.arc(0, 0, rX * 1.05, 0, TAU);
  ctx.fill();

  // Optional radial shock rays shooting out from the ring (used for Reime climax ring)
  if (opts?.shockRays) {
    const rayCount = 24;
    for (let i = 0; i < rayCount; i++) {
      const ang = rot * 0.4 + (i / rayCount) * TAU;
      const rIn = rX * 0.88;
      const rOut = rX * (1.28 + (i % 3) * 0.22);
      const halfA = i % 2 === 0 ? 0.042 : 0.022;
      const rg = ctx.createRadialGradient(0, 0, rIn, 0, 0, rOut);
      rg.addColorStop(0, rgba(palette.core ?? [255, 254, 245], a * 0.72));
      rg.addColorStop(0.4, rgba(palette.mid, a * 0.38));
      rg.addColorStop(1, rgba(palette.outer, 0));
      ctx.fillStyle = rg;
      ctx.beginPath();
      ctx.moveTo(Math.cos(ang - halfA) * rIn, Math.sin(ang - halfA) * rIn);
      ctx.lineTo(Math.cos(ang - halfA * 0.35) * rOut, Math.sin(ang - halfA * 0.35) * rOut);
      ctx.lineTo(Math.cos(ang + halfA * 0.35) * rOut, Math.sin(ang + halfA * 0.35) * rOut);
      ctx.lineTo(Math.cos(ang + halfA) * rIn, Math.sin(ang + halfA) * rIn);
      ctx.closePath();
      ctx.fill();
    }
  }

  const drawLuminousRing = (radius, outerW, midW, coreW, passAlpha) => {
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, TAU);
    ctx.strokeStyle = rgba(palette.outer, passAlpha * 0.34);
    ctx.lineWidth = outerW;
    ctx.stroke();
    ctx.strokeStyle = rgba(palette.mid, passAlpha * 0.78);
    ctx.lineWidth = midW;
    ctx.stroke();
    ctx.strokeStyle = rgba(palette.core ?? [255, 254, 245], passAlpha * 0.96);
    ctx.lineWidth = coreW;
    ctx.stroke();
  };

  // 2. Thick luminous double rim rings with bright white-hot inner edge
  drawLuminousRing(rX, 15, 6.2, 2.2, a);
  drawLuminousRing(rX * 0.84, 11, 4.4, 1.8, a * 0.94);

  // 3. Bold ornate concentric rune bands between 0.85 and 0.98 rX
  ctx.save();
  ctx.rotate(rot);
  const glyphCount = 24;
  for (let i = 0; i < glyphCount; i++) {
    const ang = (i / glyphCount) * TAU;
    const isMajor = i % 3 === 0;
    const spanA = isMajor ? 0.055 : 0.032;
    const rIn = rX * (isMajor ? 0.86 : 0.88);
    const rOut = rX * (isMajor ? 0.98 : 0.95);
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang - spanA) * rIn, Math.sin(ang - spanA) * rIn);
    ctx.lineTo(Math.cos(ang - spanA * 0.75) * rOut, Math.sin(ang - spanA * 0.75) * rOut);
    ctx.lineTo(Math.cos(ang + spanA * 0.75) * rOut, Math.sin(ang + spanA * 0.75) * rOut);
    ctx.lineTo(Math.cos(ang + spanA) * rIn, Math.sin(ang + spanA) * rIn);
    ctx.closePath();
    ctx.fillStyle = rgba(isMajor ? (palette.core ?? [255, 254, 245]) : palette.mid, a * (isMajor ? 0.78 : 0.44));
    ctx.fill();
  }

  // Glowing 8-point sacred star polygon (thick luminous strokes, zero thin wireframes)
  const starR = rX * 0.82;
  for (let sq = 0; sq < 2; sq++) {
    const baseOff = sq * (Math.PI / 4);
    ctx.beginPath();
    for (let v = 0; v < 4; v++) {
      const ang = baseOff + (v * Math.PI) / 2;
      const vx = Math.cos(ang) * starR;
      const vy = Math.sin(ang) * starR;
      if (v === 0) ctx.moveTo(vx, vy);
      else ctx.lineTo(vx, vy);
    }
    ctx.closePath();
    ctx.strokeStyle = rgba(palette.outer, a * 0.34);
    ctx.lineWidth = 11;
    ctx.stroke();
    ctx.strokeStyle = rgba(palette.mid, a * 0.76);
    ctx.lineWidth = 4.2;
    ctx.stroke();
    ctx.strokeStyle = rgba(palette.core ?? [255, 254, 245], a * 0.94);
    ctx.lineWidth = 1.7;
    ctx.stroke();
  }
  ctx.restore();

  // 4. Counter-rotating ornate inner filigree disc & central sun-sigil
  ctx.save();
  ctx.rotate(-rot * 1.45);
  drawLuminousRing(rX * 0.56, 8, 3.2, 1.4, a * 0.90);
  drawLuminousRing(rX * 0.34, 6, 2.4, 1.1, a * 0.82);

  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * TAU;
    const x1 = Math.cos(ang) * rX * 0.34;
    const y1 = Math.sin(ang) * rX * 0.34;
    const x2 = Math.cos(ang) * rX * 0.56;
    const y2 = Math.sin(ang) * rX * 0.56;
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = rgba(palette.outer, a * 0.42);
    ctx.lineWidth = 6.5;
    ctx.stroke();
    ctx.strokeStyle = rgba(palette.core ?? [255, 254, 245], a * 0.85);
    ctx.lineWidth = 2.0;
    ctx.stroke();
  }

  // Luminous core sigil flare
  const coreG = ctx.createRadialGradient(0, 0, 0, 0, 0, rX * 0.32);
  coreG.addColorStop(0, rgba(palette.core ?? [255, 254, 245], a * 0.72));
  coreG.addColorStop(0.5, rgba(palette.mid, a * 0.32));
  coreG.addColorStop(1, rgba(palette.outer, 0));
  ctx.fillStyle = coreG;
  ctx.beginPath();
  ctx.arc(0, 0, rX * 0.32, 0, TAU);
  ctx.fill();
  ctx.restore();

  // 5. 8 blazing star-flare nodes orbiting the rim (un-squashed optical spikes!)
  ctx.restore();
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const orbCount = 8;
  for (let i = 0; i < orbCount; i++) {
    const ang = rot * 1.45 + (i / orbCount) * TAU;
    const ox = cx + Math.cos(ang) * rX * 1.02;
    const oy = cy + Math.sin(ang) * rY * 1.02;
    const orbR = 20;
    const og = ctx.createRadialGradient(ox, oy, 0, ox, oy, orbR);
    og.addColorStop(0, rgba([255, 254, 245], a * 0.98));
    og.addColorStop(0.28, rgba(palette.mid, a * 0.76));
    og.addColorStop(0.65, rgba(palette.outer, a * 0.28));
    og.addColorStop(1, rgba(palette.outer, 0));
    ctx.fillStyle = og;
    ctx.fillRect(ox - orbR, oy - orbR, orbR * 2, orbR * 2);

    // Crisp 4-point optical star spike on each node
    const sx = 15 * a;
    const sy = 9 * a;
    ctx.fillStyle = rgba([255, 254, 245], a * 0.92);
    ctx.fillRect(ox - sx, oy - 0.8, sx * 2, 1.6);
    ctx.fillRect(ox - 0.8, oy - sy, 1.6, sy * 2);
  }
  ctx.restore();
}

/**
 * Glassy dual-tone spherical shockwave dome (140..280px radius) with Fresnel
 * outer rim glow, warm inner shock ring, wide expanding ground reflection,
 * and edge-to-edge horizontal anamorphic lens flare.
 */
export function drawShockwaveDome(ctx, cx, cy, radius, progress, palette, alpha = 1) {
  const u = clamp(progress, 0, 1);
  if (alpha <= 0.005 || u <= 0 || u >= 1) return;
  const ease = easeOutCubic(u);
  const r = Math.max(12, radius * (0.44 + 0.56 * ease));
  const fade = (1 - smoothstep(0.32, 1.0, u)) * alpha;
  if (fade <= 0.005) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 1. Spherical Fresnel Dome (luminous cyan-gold rim, glowing translucent interior)
  const domeG = ctx.createRadialGradient(cx, cy, r * 0.12, cx, cy, r);
  domeG.addColorStop(0, rgba(palette.core ?? [255, 254, 245], fade * 0.18));
  domeG.addColorStop(0.45, rgba(palette.inner ?? palette.mid, fade * 0.14));
  domeG.addColorStop(0.76, rgba(palette.mid, fade * 0.42));
  domeG.addColorStop(0.91, rgba(palette.outer, fade * 0.72));
  domeG.addColorStop(0.96, rgba([255, 254, 245], fade * 0.94));
  domeG.addColorStop(1, rgba(palette.outer, 0));
  ctx.fillStyle = domeG;
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, TAU);
  ctx.fill();

  // Crisp Fresnel shell stroke
  ctx.beginPath();
  ctx.arc(cx, cy, r * 0.96, 0, TAU);
  ctx.strokeStyle = rgba(palette.outer, fade * 0.58);
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.strokeStyle = rgba([255, 254, 245], fade * 0.95);
  ctx.lineWidth = 2.6;
  ctx.stroke();

  // 2. Inner warm golden-white shock core & ring
  const innerR = r * 0.70;
  ctx.beginPath();
  ctx.arc(cx, cy, innerR, 0, TAU);
  ctx.strokeStyle = rgba(palette.inner ?? palette.mid, fade * 0.62);
  ctx.lineWidth = 6.5;
  ctx.stroke();
  ctx.strokeStyle = rgba([255, 250, 224], fade * 0.80);
  ctx.lineWidth = 1.8;
  ctx.stroke();

  // 3. Expanding perspective ground ellipse & wide golden floor bounce
  const groundY = cy + r * 0.18;
  drawGroundBounce(ctx, cx, groundY, r * 1.25, r * 0.42, palette.mid, fade * 0.92);
  ctx.save();
  ctx.translate(cx, groundY);
  ctx.scale(1, 0.34);
  ctx.beginPath();
  ctx.arc(0, 0, r * 1.18, 0, TAU);
  ctx.strokeStyle = rgba(palette.outer, fade * 0.48);
  ctx.lineWidth = 16;
  ctx.stroke();
  ctx.strokeStyle = rgba(palette.mid, fade * 0.82);
  ctx.lineWidth = 5.5;
  ctx.stroke();
  ctx.strokeStyle = rgba([255, 254, 245], fade * 0.94);
  ctx.lineWidth = 2.2;
  ctx.stroke();
  ctx.restore();

  // 4. Edge-to-edge horizontal anamorphic lens flare (peaks sharply across climax)
  const flarePow = (1 - smoothstep(0.0, 0.70, u)) * alpha;
  if (flarePow > 0.01) {
    const halfW = 640;
    const flareH = 30 * (0.45 + 0.55 * flarePow);
    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(1, flareH / halfW);
    const fg = ctx.createRadialGradient(0, 0, 0, 0, 0, halfW);
    fg.addColorStop(0, rgba([255, 255, 250], flarePow * 0.98));
    fg.addColorStop(0.22, rgba(palette.mid, flarePow * 0.68));
    fg.addColorStop(0.60, rgba(palette.outer, flarePow * 0.28));
    fg.addColorStop(1, rgba(palette.outer, 0));
    ctx.fillStyle = fg;
    ctx.fillRect(-halfW, -halfW, halfW * 2, halfW * 2);
    ctx.restore();

    // Tight razor-sharp edge-to-edge horizontal optical streak
    ctx.save();
    ctx.translate(480, cy);
    ctx.scale(1, 0.018);
    const cg = ctx.createRadialGradient(0, 0, 0, 0, 0, 560);
    cg.addColorStop(0, rgba([255, 255, 255], flarePow * 0.98));
    cg.addColorStop(0.45, rgba(palette.mid, flarePow * 0.65));
    cg.addColorStop(1, rgba(palette.outer, 0));
    ctx.fillStyle = cg;
    ctx.fillRect(-560, -560, 1120, 1120);
    ctx.restore();
  }

  ctx.restore();
}

/**
 * Massive, wide, roaring volumetric fire pillar & explosion (200-320px high):
 * overlapping billowing radial fire plumes (deep molten red outer body -> blazing
 * fiery orange mid-plumes -> incandescent yellow-white core blasts) + ground
 * fire-wave shock rings. ZERO sine-wave noodle lines.
 */
export function drawFlamePillar(ctx, x, baseY, height, width, t, seed = 1, alpha = 1, eruptU = 0.5) {
  const a = clamp(alpha, 0, 1);
  if (a <= 0.005 || height <= 8) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // 1. Intense incandescent floor scorch-pool + ground fire-wave shock rings
  const baseRx = width * 1.85;
  const baseRy = width * 0.52;
  ctx.save();
  ctx.translate(x, baseY);
  ctx.scale(1, baseRy / baseRx);
  const bg = ctx.createRadialGradient(0, 0, 0, 0, 0, baseRx);
  bg.addColorStop(0, rgba([255, 252, 224], a * 0.92));
  bg.addColorStop(0.38, rgba([255, 134, 28], a * 0.68));
  bg.addColorStop(0.75, rgba([226, 36, 10], a * 0.34));
  bg.addColorStop(1, rgba([180, 18, 6], 0));
  ctx.fillStyle = bg;
  ctx.fillRect(-baseRx, -baseRx, baseRx * 2, baseRx * 2);

  // Expanding ground shock ring
  const shockR = baseRx * (0.65 + 0.55 * ((eruptU * 1.8) % 1));
  const shockA = a * (1 - ((eruptU * 1.8) % 1)) * 0.72;
  ctx.beginPath();
  ctx.arc(0, 0, shockR, 0, TAU);
  ctx.strokeStyle = rgba([255, 168, 56], shockA);
  ctx.lineWidth = 10;
  ctx.stroke();
  ctx.strokeStyle = rgba([255, 248, 200], shockA * 0.85);
  ctx.lineWidth = 3;
  ctx.stroke();
  ctx.restore();

  // Helper: draw stacked billowing radial fire clouds (organic churning plume silhouette)
  const drawBillowLayer = (count, wScale, hScale, stops, speedMul, jitterScale) => {
    for (let i = 0; i < count; i++) {
      const f = i / Math.max(1, count - 1);
      const r1 = hash1(seed * 17 + i * 3.71);
      const r2 = hash1(seed * 29 + i * 5.93);
      const churn = (t * (1.5 + r1 * 0.9) * speedMul + f + r2) % 1;
      const py = baseY - churn * height * hScale;
      const taper = Math.pow(1 - churn * 0.78, 0.55);
      const swayX = Math.sin(churn * 6.5 - t * 9.5 * speedMul + seed * 2.7 + i) * jitterScale * (0.3 + churn);
      const offsetX = (r1 - 0.5) * width * 0.72 * taper + swayX;
      const rad = width * wScale * (0.68 + 0.42 * Math.sin(churn * Math.PI)) * taper;
      const plumeA = a * smoothstep(0.0, 0.14, churn) * (1 - smoothstep(0.72, 1.0, churn));
      if (plumeA <= 0.01 || rad <= 3) continue;

      ctx.save();
      ctx.translate(x + offsetX, py);
      ctx.scale(1, 1.38);
      const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rad);
      for (const [stop, col, op] of stops) {
        g.addColorStop(stop, rgba(col, plumeA * op));
      }
      ctx.fillStyle = g;
      ctx.fillRect(-rad, -rad, rad * 2, rad * 2);
      ctx.restore();
    }
  };

  // Layer A: Deep molten crimson-red outer billowing fire body
  drawBillowLayer(10, 0.96, 1.02, [
    [0, [255, 92, 22], 0.58],
    [0.48, [226, 36, 12], 0.46],
    [0.82, [154, 16, 8], 0.18],
    [1, [120, 8, 4], 0],
  ], 0.95, 16);

  // Layer B: Blazing fiery orange mid-plumes churning upward
  drawBillowLayer(9, 0.68, 0.92, [
    [0, [255, 206, 72], 0.78],
    [0.45, [255, 114, 20], 0.62],
    [0.85, [228, 48, 12], 0.18],
    [1, [200, 32, 8], 0],
  ], 1.18, 12);

  // Layer C: Incandescent yellow-white core explosion blasts
  drawBillowLayer(7, 0.42, 0.74, [
    [0, [255, 254, 232], 0.95],
    [0.42, [255, 224, 108], 0.74],
    [0.82, [255, 138, 28], 0.22],
    [1, [255, 92, 16], 0],
  ], 1.42, 7);

  // Initial base detonation flash sphere when pillar erupts
  if (eruptU < 0.38) {
    const detA = a * (1 - eruptU / 0.38);
    const detR = width * (1.2 + eruptU * 2.4);
    const dg = ctx.createRadialGradient(x, baseY - 22, 0, x, baseY - 22, detR);
    dg.addColorStop(0, rgba([255, 255, 238], detA * 0.92));
    dg.addColorStop(0.35, rgba([255, 188, 62], detA * 0.62));
    dg.addColorStop(1, rgba([255, 64, 12], 0));
    ctx.fillStyle = dg;
    ctx.fillRect(x - detR, baseY - 22 - detR, detR * 2, detR * 2);
  }

  ctx.restore();
}

/**
 * Towering 3D-shaded crystalline ice spires (160-260px tall) split cleanly into
 * rear cathedral peaks (behind enemies) and foreground jagged shards + billowing
 * icy white frost-mist cloud + flying faceted ice diamonds.
 */
export function drawGlacialSpireCluster(ctx, cx, baseY, scale, progress, alpha = 1, layer = 'front') {
  const u = clamp(progress, 0, 1);
  if (alpha <= 0.005 || u <= 0) return;

  const erupt = easeOutBack(clamp(u / 0.22, 0, 1));
  const fade = (1 - smoothstep(0.70, 1.0, u)) * alpha;
  if (fade <= 0.005) return;

  const shards = layer === 'back'
    ? [
        { dx: -36, tilt: -0.26, w: 30, h: 178, delay: 0.03 },
        { dx: 34,  tilt: 0.24,  w: 32, h: 192, delay: 0.05 },
        { dx: -14, tilt: -0.09, w: 38, h: 244, delay: 0.01 },
        { dx: 16,  tilt: 0.10,  w: 36, h: 224, delay: 0.04 },
        { dx: 0,   tilt: 0.01,  w: 44, h: 268, delay: 0.00 },
      ]
    : [
        { dx: -28, tilt: -0.38, w: 22, h: 118, delay: 0.05 },
        { dx: 26,  tilt: 0.34,  w: 23, h: 126, delay: 0.07 },
        { dx: -9,  tilt: -0.15, w: 26, h: 166, delay: 0.02 },
        { dx: 11,  tilt: 0.16,  w: 24, h: 152, delay: 0.04 },
      ];

  ctx.save();

  // Floor icy-cyan ground mist reflection (on back layer for depth)
  if (layer === 'back') {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const mistRx = 116 * scale;
    const mistRy = 38 * scale;
    ctx.translate(cx, baseY);
    ctx.scale(1, mistRy / mistRx);
    const mg = ctx.createRadialGradient(0, 0, 0, 0, 0, mistRx);
    mg.addColorStop(0, rgba([220, 252, 255], fade * 0.82));
    mg.addColorStop(0.45, rgba([62, 194, 255], fade * 0.56));
    mg.addColorStop(1, rgba([18, 72, 198], 0));
    ctx.fillStyle = mg;
    ctx.fillRect(-mistRx, -mistRx, mistRx * 2, mistRx * 2);
    ctx.restore();
  }

  // Draw crisp 3D-faceted translucent-looking crystal peaks
  for (const s of shards) {
    const localU = clamp((u - s.delay) / 0.19, 0, 1);
    if (localU <= 0) continue;
    const grow = easeOutBack(localU);
    const sh = s.h * scale * grow;
    const sw = s.w * scale;
    const sx = cx + s.dx * scale;

    ctx.save();
    ctx.globalAlpha = fade * (layer === 'back' ? 0.90 : 0.94);
    ctx.translate(sx, baseY + 8 * scale);
    ctx.rotate(s.tilt);

    const tipY = -sh;
    const shoulderY = -sh * 0.66;
    const ridgeX = -sw * 0.12;
    const midRidgeX = sw * 0.18;

    // 1. Left sunlit white-cyan facet
    const leftG = ctx.createLinearGradient(-sw * 0.58, tipY, ridgeX, 0);
    leftG.addColorStop(0, '#ffffff');
    leftG.addColorStop(0.32, '#adf2ff');
    leftG.addColorStop(1, '#3696f2');
    ctx.fillStyle = leftG;
    ctx.beginPath();
    ctx.moveTo(0, tipY);
    ctx.lineTo(-sw * 0.58, shoulderY);
    ctx.lineTo(-sw * 0.46, 0);
    ctx.lineTo(ridgeX, 0);
    ctx.lineTo(ridgeX * 0.65, shoulderY * 0.92);
    ctx.closePath();
    ctx.fill();

    // 2. Center translucent-look azure bevel facet
    const midG = ctx.createLinearGradient(ridgeX, tipY, midRidgeX, 0);
    midG.addColorStop(0, '#eefcff');
    midG.addColorStop(0.38, '#66d0ff');
    midG.addColorStop(1, '#1f6ae0');
    ctx.fillStyle = midG;
    ctx.beginPath();
    ctx.moveTo(0, tipY);
    ctx.lineTo(ridgeX * 0.65, shoulderY * 0.92);
    ctx.lineTo(ridgeX, 0);
    ctx.lineTo(midRidgeX, 0);
    ctx.lineTo(midRidgeX * 0.72, shoulderY * 0.95);
    ctx.closePath();
    ctx.fill();

    // 3. Right deep sapphire shadow facet
    const rightG = ctx.createLinearGradient(midRidgeX, tipY, sw * 0.58, 0);
    rightG.addColorStop(0, '#8ee4ff');
    rightG.addColorStop(0.36, '#1f58c4');
    rightG.addColorStop(1, '#0b1e5c');
    ctx.fillStyle = rightG;
    ctx.beginPath();
    ctx.moveTo(0, tipY);
    ctx.lineTo(midRidgeX * 0.72, shoulderY * 0.95);
    ctx.lineTo(midRidgeX, 0);
    ctx.lineTo(sw * 0.46, 0);
    ctx.lineTo(sw * 0.58, shoulderY);
    ctx.closePath();
    ctx.fill();

    // 4. Blinding bright specular crystal ridge + crisp outer ice rim
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = rgba([245, 254, 255], fade * 0.96);
    ctx.lineWidth = 2.4 * scale;
    ctx.beginPath();
    ctx.moveTo(0, tipY);
    ctx.lineTo(ridgeX * 0.65, shoulderY * 0.92);
    ctx.lineTo(ridgeX, 0);
    ctx.stroke();

    ctx.strokeStyle = rgba([168, 240, 255], fade * 0.82);
    ctx.lineWidth = 1.6 * scale;
    ctx.beginPath();
    ctx.moveTo(-sw * 0.58, shoulderY);
    ctx.lineTo(0, tipY);
    ctx.lineTo(sw * 0.58, shoulderY);
    ctx.stroke();

    // Internal angular fracture glints
    ctx.strokeStyle = rgba([230, 253, 255], fade * 0.56);
    ctx.lineWidth = 1.1 * scale;
    ctx.beginPath();
    ctx.moveTo(-sw * 0.34, shoulderY * 0.72);
    ctx.lineTo(midRidgeX * 0.6, shoulderY * 0.55);
    ctx.moveTo(ridgeX * 0.8, shoulderY * 0.44);
    ctx.lineTo(sw * 0.36, shoulderY * 0.32);
    ctx.stroke();

    ctx.restore();
  }

  if (layer === 'front') {
    ctx.globalCompositeOperation = 'lighter';

    // Billowing icy white frost-mist cloud churning at the base of the spires
    for (let i = 0; i < 6; i++) {
      const r1 = hash1(cx * 0.11 + i * 2.83);
      const px = cx + (r1 - 0.5) * 96 * scale;
      const py = baseY - 6 * scale + (hash1(i * 4.1) - 0.5) * 18 * scale;
      const mr = (34 + r1 * 24) * scale;
      ctx.save();
      ctx.translate(px, py);
      ctx.scale(1.4, 0.55);
      const fg = ctx.createRadialGradient(0, 0, 0, 0, 0, mr);
      fg.addColorStop(0, rgba([236, 253, 255], fade * 0.62));
      fg.addColorStop(0.5, rgba([118, 224, 255], fade * 0.34));
      fg.addColorStop(1, rgba([48, 160, 255], 0));
      ctx.fillStyle = fg;
      ctx.fillRect(-mr, -mr, mr * 2, mr * 2);
      ctx.restore();
    }

    // Flying faceted ice diamonds bursting outward
    const shatterU = smoothstep(0.14, 0.96, u);
    for (let i = 0; i < 14; i++) {
      const r1 = hash1(cx * 0.17 + i * 4.31);
      const r2 = hash1(cx * 0.23 + i * 8.19);
      const ang = -Math.PI * 0.12 - r1 * Math.PI * 0.76;
      const dist = (22 + r2 * 118 * scale) * erupt * (0.28 + 0.92 * shatterU);
      const px = cx + Math.cos(ang) * dist;
      const py = baseY - 40 * scale + Math.sin(ang) * dist * 0.95 + shatterU * shatterU * 42;
      const sz = (4.2 + r1 * 5.2) * scale;
      ctx.save();
      ctx.translate(px, py);
      ctx.rotate(ang + shatterU * 4.5);
      ctx.fillStyle = i % 2 === 0 ? rgba([245, 254, 255], fade * 0.94) : rgba([96, 214, 255], fade * 0.84);
      ctx.beginPath();
      ctx.moveTo(0, -sz);
      ctx.lineTo(sz * 0.58, 0);
      ctx.lineTo(0, sz);
      ctx.lineTo(-sz * 0.58, 0);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }
  }

  ctx.restore();
}

/**
 * Thick, jagged, multi-branch violet-white plasma lightning bolts + optional
 * screen-spanning golden-white & royal-violet radial starburst rays.
 */
export function drawLevinBoltAndStarburst(ctx, cx, cy, progress, seed = 1, alpha = 1, withStarburst = true) {
  const u = clamp(progress, 0, 1);
  if (alpha <= 0.005 || u <= 0 || u >= 1) return;
  const fade = (1 - smoothstep(0.32, 1.0, u)) * alpha;
  if (fade <= 0.005) return;

  // Snap-change jagged seed every ~65ms for crackling 120fps lightning
  const boltSeed = seed + Math.floor(u * 14) * 13.7;
  const buildBolt = (x0, y0, x1, y1, jitter, segs, bSeed) => {
    const pts = [[x0, y0]];
    for (let i = 1; i < segs; i++) {
      const f = i / segs;
      const env = Math.sin(f * Math.PI);
      const j = (hash1(bSeed + i * 5.91) - 0.5) * 2 * jitter * env;
      pts.push([lerp(x0, x1, f) + j, lerp(y0, y1, f)]);
    }
    pts.push([x1, y1]);
    return pts;
  };

  const drawBoltPath = (pts, widthScale) => {
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      if (i === 0) ctx.moveTo(pts[i][0], pts[i][1]);
      else ctx.lineTo(pts[i][0], pts[i][1]);
    }
    ctx.strokeStyle = rgba([136, 62, 255], fade * 0.48);
    ctx.lineWidth = 22 * widthScale;
    ctx.lineJoin = 'miter';
    ctx.stroke();

    ctx.strokeStyle = rgba([204, 168, 255], fade * 0.86);
    ctx.lineWidth = 8.5 * widthScale;
    ctx.stroke();

    ctx.strokeStyle = rgba([255, 254, 248], fade * 0.99);
    ctx.lineWidth = 3.0 * widthScale;
    ctx.stroke();
  };

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  // Main thick sky-to-ground bolt + 3 jagged sub-branches
  const startX = cx + (hash1(boltSeed) - 0.5) * 80;
  const mainPts = buildBolt(startX, -14, cx, cy, 44, 13, boltSeed);
  drawBoltPath(mainPts, 1.0);

  for (let b = 0; b < 3; b++) {
    const idx = 2 + b * 3;
    const origin = mainPts[Math.min(mainPts.length - 2, idx)];
    const dir = b % 2 === 0 ? -1 : 1;
    const branchPts = buildBolt(
      origin[0], origin[1],
      origin[0] + dir * (56 + hash1(boltSeed + b * 9) * 58),
      Math.min(cy + 20, origin[1] + 92 + b * 34),
      22, 6, boltSeed + 41 + b * 17,
    );
    drawBoltPath(branchPts, 0.58);
  }

  // Massive screen-spanning golden-white & royal-violet radial starburst rays
  if (withStarburst) {
    const rayFade = (1 - smoothstep(0.18, 0.90, u)) * alpha;
    if (rayFade > 0.01) {
      const rays = 26;
      for (let i = 0; i < rays; i++) {
        const ang = (i / rays) * TAU + seed * 0.37;
        const rLen = (360 + hash1(seed + i * 3.1) * 440) * (0.58 + 0.42 * easeOutCubic(clamp(u / 0.20, 0, 1)));
        const halfAng = (i % 2 === 0 ? 0.038 : 0.017) * (1 - u * 0.35);
        const isGold = i % 2 === 0;
        const g = ctx.createRadialGradient(cx, cy, 4, cx, cy, rLen);
        g.addColorStop(0, rgba([255, 254, 245], rayFade * 0.95));
        g.addColorStop(0.26, rgba(isGold ? [255, 214, 102] : [182, 118, 255], rayFade * 0.62));
        g.addColorStop(1, rgba(isGold ? [255, 158, 42] : [118, 52, 235], 0));
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(ang - halfAng) * rLen, cy + Math.sin(ang - halfAng) * rLen);
        ctx.lineTo(cx + Math.cos(ang + halfAng) * rLen, cy + Math.sin(ang + halfAng) * rLen);
        ctx.closePath();
        ctx.fill();
      }

      // Blinding central plasma core
      const coreR = 114 * (1 - u * 0.32);
      const cg = ctx.createRadialGradient(cx, cy, 0, cx, cy, coreR);
      cg.addColorStop(0, rgba([255, 255, 255], rayFade));
      cg.addColorStop(0.32, rgba([228, 198, 255], rayFade * 0.78));
      cg.addColorStop(1, rgba([142, 74, 255], 0));
      ctx.fillStyle = cg;
      ctx.fillRect(cx - coreR, cy - coreR, coreR * 2, coreR * 2);
    }
  }

  ctx.restore();
}

/**
 * Violent crackling electric plasma webs spreading across the enemy ground plane.
 */
export function drawFloorPlasmaWeb(ctx, pts, progress, seed = 1, alpha = 1) {
  const u = clamp(progress, 0, 1);
  if (alpha <= 0.005 || u <= 0 || u >= 1 || !pts?.length) return;
  const fade = (1 - smoothstep(0.26, 1.0, u)) * alpha;
  if (fade <= 0.005) return;

  const snapSeed = seed + Math.floor(u * 16) * 19.3;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';

  const drawGroundArc = (x0, y0, x1, y1, bSeed, wMul = 1) => {
    const segs = 7;
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    for (let i = 1; i < segs; i++) {
      const f = i / segs;
      const env = Math.sin(f * Math.PI);
      const jx = (hash1(bSeed + i * 3.7) - 0.5) * 26 * env;
      const jy = (hash1(bSeed + i * 7.1) - 0.5) * 14 * env;
      ctx.lineTo(lerp(x0, x1, f) + jx, lerp(y0, y1, f) + jy);
    }
    ctx.lineTo(x1, y1);
    ctx.strokeStyle = rgba([144, 72, 255], fade * 0.50);
    ctx.lineWidth = 10 * wMul;
    ctx.stroke();
    ctx.strokeStyle = rgba([212, 182, 255], fade * 0.85);
    ctx.lineWidth = 3.8 * wMul;
    ctx.stroke();
    ctx.strokeStyle = rgba([255, 254, 250], fade * 0.96);
    ctx.lineWidth = 1.4 * wMul;
    ctx.stroke();
  };

  // Connect adjacent enemy ground points + radial floor tendrils from each strike
  for (let i = 0; i < pts.length; i++) {
    const [x0, y0] = pts[i];
    if (i < pts.length - 1) {
      const [x1, y1] = pts[i + 1];
      drawGroundArc(x0, y0, x1, y1, snapSeed + i * 11.3, 1.0);
    }
    for (let k = 0; k < 3; k++) {
      const ang = (k / 3) * TAU + hash1(snapSeed + i * 5.2 + k) * 1.4;
      const dist = (65 + hash1(snapSeed + k * 9.7 + i) * 65) * (0.4 + 0.6 * easeOutCubic(u));
      drawGroundArc(x0, y0, x0 + Math.cos(ang) * dist, y0 + Math.sin(ang) * dist * 0.38, snapSeed + i * 31 + k * 7, 0.72);
    }
    // Impact node flash on floor
    const ng = ctx.createRadialGradient(x0, y0, 0, x0, y0, 38);
    ng.addColorStop(0, rgba([255, 254, 250], fade * 0.9));
    ng.addColorStop(0.4, rgba([188, 132, 255], fade * 0.52));
    ng.addColorStop(1, rgba([120, 48, 255], 0));
    ctx.fillStyle = ng;
    ctx.fillRect(x0 - 38, y0 - 20, 76, 40);
  }

  ctx.restore();
}

/**
 * Soft radial bokeh light orbs drifting across the darkened stage with optical ring-rims.
 */
export function drawBokehField(ctx, cx, cy, spreadX, spreadY, count, t, palette, alpha = 1) {
  const a = clamp(alpha, 0, 1);
  if (a <= 0.005 || count <= 0) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  const colors = Array.isArray(palette) ? palette : [palette.mid ?? [255, 224, 140], palette.outer ?? [255, 168, 64]];

  for (let i = 0; i < count; i++) {
    const r1 = hash1(i * 12.9898 + 1.3);
    const r2 = hash1(i * 78.233 + 4.7);
    const r3 = hash1(i * 39.425 + 9.1);
    const depth = 0.35 + r3 * 0.65;
    const bx = cx + (r1 - 0.5) * 2 * spreadX + Math.sin(t * (0.9 + r3) + i * 2.1) * 18 * depth;
    const driftY = ((r2 + t * (0.14 + r3 * 0.18)) % 1);
    const by = cy + (0.5 - driftY) * 2 * spreadY;
    const rad = (7 + r3 * 20) * (0.7 + 0.3 * Math.sin(t * 2.5 + i));
    const twinkle = 0.45 + 0.55 * Math.sin(t * (2.2 + r1 * 2.4) + i * 3.7);
    const col = colors[i % colors.length];
    const oa = a * twinkle * (0.18 + 0.22 * (1 - r3 * 0.5));

    const g = ctx.createRadialGradient(bx, by, 0, bx, by, rad);
    g.addColorStop(0, rgba(col, oa * 0.48));
    g.addColorStop(0.68, rgba(col, oa * 0.72));
    g.addColorStop(0.88, rgba([255, 254, 245], oa * 0.92));
    g.addColorStop(1, rgba(col, 0));
    ctx.fillStyle = g;
    ctx.fillRect(bx - rad, by - rad, rad * 2, rad * 2);
  }

  ctx.restore();
}

/**
 * Wide perspective-stretched element-colored light pool illuminating the ground plane.
 */
export function drawGroundBounce(ctx, cx, cy, rx, ry, color, intensity = 1) {
  const a = clamp(intensity, 0, 1);
  if (a <= 0.005 || rx <= 2 || ry <= 1) return;

  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.translate(cx, cy);
  ctx.scale(1, ry / rx);
  const g = ctx.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, rgba([255, 250, 230], a * 0.48));
  g.addColorStop(0.38, rgba(color, a * 0.60));
  g.addColorStop(0.75, rgba(color, a * 0.20));
  g.addColorStop(1, rgba(color, 0));
  ctx.fillStyle = g;
  ctx.fillRect(-rx, -rx, rx * 2, rx * 2);
  ctx.restore();
}

// ============================================================================
// PALETTES & EFFECT DEFINITIONS
// ============================================================================

const GOLD_PAL = {
  outer: [255, 162, 38],
  mid: [255, 224, 114],
  core: [255, 254, 245],
};

const CRIMSON_GOLD_PAL = {
  outer: [255, 68, 36],
  mid: [255, 196, 86],
  core: [255, 254, 245],
};

const DOME_CYANGOLD_PAL = {
  outer: [76, 214, 255],
  mid: [255, 214, 118],
  inner: [255, 152, 54],
  core: [255, 254, 245],
};

const TRINITY_SKY_PAL = {
  outer: [112, 146, 255],
  mid: [255, 218, 134],
  core: [255, 254, 245],
};

const LEVIN_DOME_PAL = {
  outer: [134, 72, 255],
  mid: [216, 174, 255],
  inner: [255, 212, 108],
  core: [255, 254, 245],
};

// Micro-hitstop time warp: freezes visual progress for ~55ms right at climax peak
function applyMicroHitstop(realT, hitAt, holdSec = 0.055) {
  if (realT < hitAt) return realT;
  if (realT < hitAt + holdSec) return hitAt;
  return realT - holdSec;
}

function getTargetPoints(fx, defaultX = 240, defaultY = 408) {
  const pts = fx.targetPts?.length ? fx.targetPts : [[fx.x * 2 || defaultX, fx.y * 2 || defaultY, fx.targetCenterOffset ?? 48]];
  return pts;
}

function getPrimaryTarget(fx) {
  if (fx.targetPts?.length) return fx.targetPts[0];
  return [fx.x * 2 || 240, fx.y * 2 || 408, fx.targetCenterOffset ?? 48];
}

function getFormationBounds(pts) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  let sumX = 0, sumY = 0;
  for (const [x, y] of pts) {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    sumX += x;
    sumY += y;
  }
  const n = pts.length || 1;
  return {
    cx: sumX / n,
    cy: sumY / n,
    minX, maxX, minY, maxY,
  };
}

// ============================================================================
// EFFECT A: lotus_reckoning (Single Target — Alden's Cross-Blade Reckoning, 3.10s)
// ============================================================================
// 5 dramatic crossing star-lattice slashes (-32°, +28°, -58°, +12°, +64°)
// spanning 740-920px across the screen with 0.62-0.72s luminous decay so 3-4 glow together.
const LOTUS_SLASHES = [
  { t0: 0.45, dur: 0.72, deg: -32, span: 840, bend: 34,  w: 11, pal: GOLD_PAL },
  { t0: 0.68, dur: 0.68, deg: 28,  span: 860, bend: -32, w: 12, pal: GOLD_PAL },
  { t0: 0.92, dur: 0.68, deg: -58, span: 760, bend: 28,  w: 12, pal: GOLD_PAL },
  { t0: 1.10, dur: 0.66, deg: 12,  span: 920, bend: -24, w: 13, pal: CRIMSON_GOLD_PAL },
  { t0: 1.26, dur: 0.62, deg: 64,  span: 740, bend: 24,  w: 13, pal: CRIMSON_GOLD_PAL },
];

function makeAngledSlashPts(cx, cy, deg, span, bend) {
  const rad = (deg * Math.PI) / 180;
  const dx = Math.cos(rad);
  const dy = Math.sin(rad);
  const nx = -dy;
  const ny = dx;
  const half = span * 0.5;
  return [
    [cx - dx * half, cy - dy * half],
    [cx + nx * bend, cy + ny * bend],
    [cx + dx * half, cy + dy * half],
  ];
}

function getLiveActorPos(fx) {
  const ax = (fx.liveActorX ?? fx.actorX ?? 316) * 2;
  const ay = (fx.liveActorY ?? fx.actorY ?? 176) * 2;
  const agy = (fx.liveActorGroundY ?? fx.actorY ?? 176) * 2;
  return [ax, ay, agy];
}

function paintLotusBack(ctx, fx, realT) {
  const [tx, gy, cOff] = getPrimaryTarget(fx);
  const ty = gy - (cOff || 48);
  const [ax, , agy] = getLiveActorPos(fx);
  const dur = 3.10;

  // Deep obsidian twilight backdrop veil (0.78 peak dim behind all characters)
  const veilIn = smoothstep(0.0, 0.22, realT);
  const veilOut = 1 - smoothstep(2.45, dur, realT);
  const veilAlpha = veilIn * veilOut * 0.68;
  if (veilAlpha > 0.005) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = `rgba(5, 7, 16, ${veilAlpha.toFixed(3)})`;
    ctx.fillRect(0, 0, 960, 540);
    // Warm golden ambient horizon gradient behind the clash
    const hg = ctx.createRadialGradient(tx, ty, 30, tx, ty, 540);
    hg.addColorStop(0, rgba([168, 92, 22], veilIn * veilOut * 0.28));
    hg.addColorStop(1, rgba([16, 12, 28], 0));
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = hg;
    ctx.fillRect(0, 0, 960, 540);
    ctx.restore();
  }

  // Beat 0 (0.00–0.46s): Bright golden floor reflection anchored to Alden's live position
  if (realT < 0.48) {
    const a0 = smoothstep(0.0, 0.10, realT) * (1 - smoothstep(0.32, 0.46, realT));
    if (a0 > 0.005) {
      drawGroundBounce(ctx, ax, agy + 6, 136, 44, [255, 198, 72], a0 * 1.0);
      drawGroundBounce(ctx, ax, agy + 4, 72, 22, [255, 246, 198], a0 * 0.85);
    }
  }

  // Beat 1–2: Target ground bounce & molten fire-bloom wash during star lattice & climax
  if (realT >= 0.42 && realT <= 2.95) {
    let hitBounce = 0;
    for (const s of LOTUS_SLASHES) {
      const lu = (realT - s.t0) / 0.30;
      if (lu >= 0 && lu <= 1) hitBounce = Math.max(hitBounce, Math.sin(lu * Math.PI));
    }
    const finU = clamp((realT - 1.83) / 0.55, 0, 1);
    const finBounce = realT >= 1.83 ? (1 - finU) : 0;
    const bouncePower = Math.max(0.36 * veilOut, hitBounce * 0.88, finBounce * 1.0);
    drawGroundBounce(ctx, tx, gy + 6, 195 + finBounce * 145, 62 + finBounce * 46, [255, 186, 64], bouncePower * veilOut);

    // Molten orange fire-bloom wash behind the criss-crossing star lattice (0.65–1.84s)
    if (realT >= 0.65 && realT <= 1.86) {
      const bloomEnv = smoothstep(0.65, 1.08, realT) * (1 - smoothstep(1.62, 1.86, realT));
      if (bloomEnv > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const fg = ctx.createRadialGradient(tx, ty, 12, tx, ty, 290);
        fg.addColorStop(0, rgba([255, 232, 152], bloomEnv * 0.42));
        fg.addColorStop(0.35, rgba([255, 128, 32], bloomEnv * 0.34));
        fg.addColorStop(0.75, rgba([224, 58, 18], bloomEnv * 0.14));
        fg.addColorStop(1, rgba([180, 24, 8], 0));
        ctx.fillStyle = fg;
        ctx.fillRect(tx - 290, ty - 290, 580, 580);
        ctx.restore();
      }
    }
  }

  // Beat 2 Climax (1.83–2.45s): Radiant tilted golden-white arcane impact ring + radial shock rays
  if (realT >= 1.82 && realT <= 2.46) {
    const cu = clamp((realT - 1.82) / 0.64, 0, 1);
    const cFade = smoothstep(0, 0.05, cu) * (1 - smoothstep(0.42, 1.0, cu));
    const expand = 0.72 + 0.58 * easeOutCubic(cu);
    drawPerspectiveMagicCircle(ctx, tx, gy - 6, 228 * expand, 80 * expand, 0.35 + cu * 2.4, cu, GOLD_PAL, cFade * 0.96, { shockRays: true });
  }
}

function paintLotusFront(ctx, fx, realT) {
  const [tx, gy, cOff] = getPrimaryTarget(fx);
  const ty = gy - (cOff || 48);
  const [ax, ay, agy] = getLiveActorPos(fx);
  const t = applyMicroHitstop(realT, 1.84, 0.055);

  // Beat 0 (0.00–0.46s): Lush swirling golden-white mist/aura column + 30 bokeh orbs around Alden
  if (t < 0.47) {
    const u0 = clamp(t / 0.45, 0, 1);
    const fade0 = smoothstep(0.0, 0.10, t) * (1 - smoothstep(0.32, 0.46, t));
    if (fade0 > 0.005) {
      // Soft volumetric swirling mist column around Alden (zero wireframe rings!)
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 6; i++) {
        const f = i / 5;
        const swirlX = Math.sin(t * 10 + f * 3.8) * (18 * (1 - f * 0.4));
        const mx = ax + swirlX;
        const my = agy - 18 - f * 106;
        const mrx = (44 - f * 12) * (0.9 + 0.15 * Math.sin(t * 8 + i));
        const mry = 26;
        ctx.save();
        ctx.translate(mx, my);
        ctx.scale(1, mry / mrx);
        const mg = ctx.createRadialGradient(0, 0, 0, 0, 0, mrx);
        mg.addColorStop(0, rgba([255, 250, 224], fade0 * (0.48 - f * 0.20)));
        mg.addColorStop(0.45, rgba(GOLD_PAL.mid, fade0 * (0.42 - f * 0.16)));
        mg.addColorStop(1, rgba(GOLD_PAL.outer, 0));
        ctx.fillStyle = mg;
        ctx.fillRect(-mrx, -mrx, mrx * 2, mrx * 2);
        ctx.restore();
      }
      // Core radiant aura column halo
      const colG = ctx.createRadialGradient(ax, ay - 36, 4, ax, ay - 36, 84);
      colG.addColorStop(0, rgba([255, 254, 240], fade0 * 0.54));
      colG.addColorStop(0.45, rgba(GOLD_PAL.mid, fade0 * 0.34));
      colG.addColorStop(1, rgba(GOLD_PAL.outer, 0));
      ctx.fillStyle = colG;
      ctx.fillRect(ax - 84, ay - 120, 168, 168);
      ctx.restore();

      // 30 soft drifting golden bokeh orbs swirling around Alden's live position
      drawBokehField(ctx, ax, ay - 36, 94 * (1 - u0 * 0.3), 82 * (1 - u0 * 0.25), 30, t * 2.1, [GOLD_PAL.core, GOLD_PAL.mid, GOLD_PAL.outer], fade0 * 0.98);
    }
  }

  // Beat 1 (0.45–1.88s): Criss-crossing star-slash lattice (3-4 overlapping blades glowing simultaneously)
  for (let i = 0; i < LOTUS_SLASHES.length; i++) {
    const s = LOTUS_SLASHES[i];
    if (t >= s.t0 && t < s.t0 + s.dur) {
      const su = (t - s.t0) / s.dur;
      const [p0, cp, p1] = makeAngledSlashPts(tx, ty, s.deg, s.span, s.bend);
      drawSlashRibbon(ctx, p0, cp, p1, s.w, su, s.pal, 1.0);
    }
  }

  // Pre-climax convergence glint (1.56–1.84s)
  if (t >= 1.56 && t < 1.85) {
    const gu = (t - 1.56) / 0.29;
    const rad = 116 * (1 - gu * 0.62);
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const cg = ctx.createRadialGradient(tx, ty, 0, tx, ty, rad);
    cg.addColorStop(0, rgba([255, 255, 250], gu * 0.98));
    cg.addColorStop(0.35, rgba(GOLD_PAL.mid, gu * 0.62));
    cg.addColorStop(1, rgba(GOLD_PAL.outer, 0));
    ctx.fillStyle = cg;
    ctx.fillRect(tx - rad, ty - rad, rad * 2, rad * 2);
    ctx.restore();
  }

  // Beat 2 Climax (1.83–2.42s): Blinding flash + horizontal lens flare + tilted arcane ring + shockwave dome + ember surge
  if (t >= 1.83 && t < 2.44) {
    const fu = (t - 1.83) / 0.60;

    // 1-frame blinding impact flash on climax hit (1.83–1.93s)
    if (realT >= 1.83 && realT < 1.93) {
      const fl = 1 - (realT - 1.83) / 0.10;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = rgba([255, 248, 224], fl * 0.62);
      ctx.fillRect(0, 0, 960, 540);
      ctx.restore();
    }

    // Decisive sovereign horizontal-tilt crimson-gold finisher cleave
    const [sp0, scp, sp1] = makeAngledSlashPts(tx, ty, -6, 980, 26);
    drawSlashRibbon(ctx, sp1, scp, sp0, 15, clamp(fu / 0.72, 0, 1), CRIMSON_GOLD_PAL, 1.0);

    // Radiant tilted golden-white arcane impact ring & huge dual-tone shockwave dome (140..280px)
    const ringFade = (1 - smoothstep(0.42, 1.0, fu)) * 0.92;
    drawPerspectiveMagicCircle(ctx, tx, ty + 14, 196 * (0.72 + 0.44 * easeOutCubic(fu)), 68 * (0.72 + 0.44 * easeOutCubic(fu)), -0.35 + fu * 2.2, fu, GOLD_PAL, ringFade, { shockRays: true });
    drawShockwaveDome(ctx, tx, ty, 280, fu, DOME_CYANGOLD_PAL, 1.0);

    // Fiery outward ember surge
    const emberFade = (1 - smoothstep(0.28, 1.0, fu));
    if (emberFade > 0.01) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 34; i++) {
        const r1 = hash1(i * 5.71 + 2.3);
        const r2 = hash1(i * 11.13 + 7.1);
        const ang = (i / 34) * TAU + r1 * 0.25;
        const dist = (32 + r2 * 240) * easeOutCubic(fu);
        const ex = tx + Math.cos(ang) * dist;
        const ey = ty + Math.sin(ang) * dist * 0.78;
        const len = 10 + r1 * 18 * (1 - fu * 0.5);
        ctx.strokeStyle = i % 3 === 0 ? rgba([255, 254, 232], emberFade * 0.95) : rgba([255, 148, 42], emberFade * 0.85);
        ctx.lineWidth = i % 2 === 0 ? 2.4 : 1.5;
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex - Math.cos(ang) * len, ey - Math.sin(ang) * len * 0.78);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  // Beat 3 Aftermath (2.25–3.10s): Lush drifting golden bokeh orbs & embers fading cleanly to 0
  if (t >= 2.22 && t <= 3.10) {
    const au = (t - 2.22) / 0.88;
    const aFade = smoothstep(0, 0.16, au) * (1 - smoothstep(0.45, 1.0, au));
    drawBokehField(ctx, tx + 60, ty - 20, 340, 200, 44, t * 0.95, [GOLD_PAL.core, GOLD_PAL.mid, CRIMSON_GOLD_PAL.outer], aFade * 0.94);
  }
}

// ============================================================================
// EFFECT B: grand_trinity (All Targets — Fire + Ice + Levin Climax, 4.15s)
// ============================================================================
function getTrinityTargets(fx) {
  const pts = getTargetPoints(fx, 240, 408);
  const bounds = getFormationBounds(pts);
  const slots = [];
  if (pts.length >= 3) {
    for (const pt of pts) slots.push(pt);
  } else {
    const cx = bounds.cx;
    const cy = bounds.cy;
    slots.push(
      [cx - 115, cy - 18, 48],
      [cx - 48, cy + 20, 48],
      [cx + 12, cy - 8, 48],
      [cx + 68, cy + 26, 48],
      [cx + 122, cy - 14, 48],
    );
  }
  return { pts, bounds, slots };
}

function paintTrinityBack(ctx, fx, realT) {
  const dur = 4.15;
  const { bounds, slots } = getTrinityTargets(fx);
  const skyX = clamp(bounds.cx, 175, 360);
  const skyY = 104;

  // Stage drops cleanly per beat: 0.78 Fire, 0.82 Glacial indigo, 0.88 near-black Levin
  const veilIn = smoothstep(0.0, 0.28, realT);
  const veilOut = 1 - smoothstep(3.45, dur, realT);
  let baseVeil = 0.66;
  let veilTint = [5, 7, 18];
  if (realT >= 0.78 && realT < 1.62) {
    baseVeil = 0.70;
    veilTint = [18, 6, 4]; // Volcanic crimson-amber dark
  } else if (realT >= 1.60 && realT < 2.46) {
    baseVeil = 0.76;
    veilTint = [6, 12, 34]; // Deep midnight indigo
  } else if (realT >= 2.45 && realT < 3.45) {
    baseVeil = 0.84;
    veilTint = [4, 4, 12]; // Near-black climax
  }
  const veilAlpha = veilIn * veilOut * baseVeil;
  if (veilAlpha > 0.005) {
    ctx.save();
    ctx.globalCompositeOperation = 'source-over';
    ctx.fillStyle = rgba(veilTint, veilAlpha);
    ctx.fillRect(0, 0, 960, 540);
    ctx.restore();
  }

  // Phase atmospheric horizon washes + intense wide element floor bounce
  let moodCol = [96, 132, 255];
  let moodAlpha = 0;
  let floorCol = [132, 172, 255];
  let floorAlpha = 0;

  if (realT < 0.86) {
    moodCol = [96, 128, 255];
    moodAlpha = smoothstep(0, 0.28, realT) * (1 - smoothstep(0.68, 0.86, realT)) * 0.24;
    floorCol = [148, 184, 255];
    floorAlpha = moodAlpha * 1.45;
  } else if (realT < 1.64) {
    const u1 = clamp((realT - 0.80) / 0.82, 0, 1);
    const e1 = smoothstep(0, 0.14, u1) * (1 - smoothstep(0.76, 1.0, u1));
    moodCol = [255, 76, 18];
    moodAlpha = e1 * 0.38;
    floorCol = [255, 112, 24];
    floorAlpha = e1 * 1.0;
  } else if (realT < 2.48) {
    const u2 = clamp((realT - 1.60) / 0.86, 0, 1);
    const e2 = smoothstep(0, 0.12, u2) * (1 - smoothstep(0.78, 1.0, u2));
    moodCol = [34, 124, 255];
    moodAlpha = e2 * 0.34;
    floorCol = [86, 214, 255];
    floorAlpha = e2 * 1.0;
  } else if (realT < 3.48) {
    const u3 = clamp((realT - 2.45) / 1.0, 0, 1);
    const e3 = smoothstep(0, 0.16, u3) * (1 - smoothstep(0.70, 1.0, u3));
    moodCol = [148, 72, 255];
    moodAlpha = e3 * 0.40;
    floorCol = [212, 162, 255];
    floorAlpha = e3 * 1.0;
  }

  if (moodAlpha > 0.005) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const mg = ctx.createRadialGradient(skyX, 240, 20, skyX, 240, 580);
    mg.addColorStop(0, rgba(moodCol, moodAlpha));
    mg.addColorStop(1, rgba(moodCol, 0));
    ctx.fillStyle = mg;
    ctx.fillRect(0, 0, 960, 540);
    ctx.restore();
  }

  if (floorAlpha > 0.005) {
    drawGroundBounce(ctx, bounds.cx, bounds.cy + 14, 290, 84, floorCol, floorAlpha);
  }

  // Beat 0–3: Radiant, dense, glowing celestial sky disc overhead (rx: 210, ry: 58)
  if (realT < 3.42) {
    const circleIn = smoothstep(0.0, 0.28, realT);
    const circleOut = 1 - smoothstep(3.05, 3.42, realT);
    const circlePal = realT < 0.84 ? TRINITY_SKY_PAL
      : realT < 1.62 ? CRIMSON_GOLD_PAL
      : realT < 2.45 ? { outer: [46, 152, 255], mid: [172, 242, 255], core: [255, 254, 255] }
      : LEVIN_DOME_PAL;
    drawPerspectiveMagicCircle(
      ctx, skyX, skyY, 210, 58, realT * 0.95, clamp(realT / 0.50), circlePal, circleIn * circleOut * 0.96,
    );

    // Beat 0 (0.00–0.88s): Soft shimmering light motes cascading down (ZERO vertical marionette tether lines!)
    if (realT < 0.90) {
      const moteA = smoothstep(0.12, 0.36, realT) * (1 - smoothstep(0.68, 0.90, realT));
      if (moteA > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (let i = 0; i < 34; i++) {
          const r1 = hash1(i * 7.31 + 1.1);
          const r2 = hash1(i * 13.47 + 4.9);
          const r3 = hash1(i * 23.19 + 8.3);
          const cycle = (realT * (0.85 + r2 * 0.65) + r3) % 1;
          const mx = skyX + (r1 - 0.5) * 340 + Math.sin(realT * 4 + i) * 12;
          const my = lerp(skyY + 12, bounds.cy - 10, cycle);
          const ma = moteA * Math.sin(cycle * Math.PI);
          const rad = 5 + r2 * 9;
          const g = ctx.createRadialGradient(mx, my, 0, mx, my, rad);
          g.addColorStop(0, rgba([255, 254, 248], ma * 0.95));
          g.addColorStop(0.4, rgba(i % 2 === 0 ? [168, 204, 255] : [255, 218, 134], ma * 0.55));
          g.addColorStop(1, rgba([120, 146, 255], 0));
          ctx.fillStyle = g;
          ctx.fillRect(mx - rad, my - rad, rad * 2, rad * 2);
        }
        ctx.restore();
      }
    }
  }

  // Beat 2 Rear Layer (1.60–2.46s): Towering 180-260px faceted ice spires bursting behind enemies
  if (realT >= 1.60 && realT <= 2.46) {
    for (let i = 0; i < slots.length; i++) {
      const [px, py] = slots[i];
      const stagger = i * 0.026;
      const iu = clamp((realT - (1.60 + stagger)) / 0.80, 0, 1);
      if (iu > 0 && iu < 1) {
        const sc = 0.84 + (i === Math.floor(slots.length / 2) ? 0.22 : (i % 2) * 0.10);
        drawGlacialSpireCluster(ctx, px, py + 4, sc, iu, 0.96, 'back');
      }
    }
  }
}

function paintTrinityFront(ctx, fx, realT) {
  const { bounds, slots } = getTrinityTargets(fx);
  const t = applyMicroHitstop(realT, 2.69, 0.055);
  const skyX = clamp(bounds.cx, 175, 360);
  const skyY = 104;

  // Beat 1 (0.80–1.62s): Volumetric Inferno — 5 massive roaring fire pillars (200-320px high) + 50 embers
  if (t >= 0.78 && t <= 1.64) {
    const fProg = (t - 0.78) / 0.86;
    const fEnv = smoothstep(0, 0.12, fProg) * (1 - smoothstep(0.76, 1.0, fProg));
    for (let i = 0; i < slots.length; i++) {
      const [px, py] = slots[i];
      const stagger = i * 0.028;
      const localU = clamp((t - (0.79 + stagger)) / 0.80, 0, 1);
      const localGrow = easeOutCubic(clamp((t - (0.79 + stagger)) / 0.16, 0, 1));
      const h = (235 + (i % 2) * 52 + (i === 2 ? 32 : 0)) * localGrow;
      const w = 68 + (i % 2) * 14;
      drawFlamePillar(ctx, px, py + 8, h, w, t, i + 1.4, fEnv * 0.98, localU);
    }

    // 50 violent rising fire sparks/embers across the formation
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 50; i++) {
      const r1 = hash1(i * 9.13 + 3.7);
      const r2 = hash1(i * 15.71 + 1.9);
      const r3 = hash1(i * 27.43 + 6.1);
      const cycle = (t * (1.45 + r1 * 1.1) + r2) % 1;
      const ex = bounds.cx + (r1 - 0.5) * 340 + Math.sin(t * 9 + i * 1.7) * 14;
      const ey = bounds.cy + 38 - cycle * (240 + r3 * 120);
      const ef = Math.sin(cycle * Math.PI) * fEnv;
      const len = 10 + r3 * 16;
      ctx.strokeStyle = i % 3 === 0 ? rgba([255, 252, 224], ef * 0.98) : rgba([255, 138, 32], ef * 0.88);
      ctx.lineWidth = i % 2 === 0 ? 2.6 : 1.7;
      ctx.beginPath();
      ctx.moveTo(ex, ey);
      ctx.lineTo(ex + (r2 - 0.5) * 8, ey + len);
      ctx.stroke();
    }
    ctx.restore();
  }

  // Beat 2 Foreground Layer (1.60–2.46s): Foreground crystal shards + billowing frost mist + diamond burst
  if (t >= 1.60 && t <= 2.46) {
    for (let i = 0; i < slots.length; i++) {
      const [px, py] = slots[i];
      const stagger = i * 0.026;
      const iu = clamp((t - (1.60 + stagger)) / 0.80, 0, 1);
      if (iu > 0 && iu < 1) {
        const sc = 0.82 + (i === Math.floor(slots.length / 2) ? 0.22 : (i % 2) * 0.10);
        drawGlacialSpireCluster(ctx, px, py + 8, sc, iu, 0.98, 'front');
      }
    }
  }

  // Beat 3 (2.45–3.45s): Levin Plasma Bolts + Floor Electric Webs + Screen-Spanning Starburst Climax
  if (t >= 2.45 && t <= 3.45) {
    // Charge convergence beneath sky disc (2.45–2.68s)
    if (t < 2.70) {
      const cu = (t - 2.45) / 0.25;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      const sg = ctx.createRadialGradient(skyX, skyY, 0, skyX, skyY, 145 * cu);
      sg.addColorStop(0, rgba([255, 254, 248], cu * 0.98));
      sg.addColorStop(0.38, rgba([202, 142, 255], cu * 0.68));
      sg.addColorStop(1, rgba([120, 62, 255], 0));
      ctx.fillStyle = sg;
      ctx.fillRect(skyX - 150, skyY - 150, 300, 300);
      ctx.restore();
    }

    // 1-frame blinding impact flash on climax hit (2.67–2.78s)
    if (realT >= 2.67 && realT < 2.79) {
      const fl = 1 - (realT - 2.67) / 0.12;
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = rgba([240, 232, 255], fl * 0.64);
      ctx.fillRect(0, 0, 960, 540);
      ctx.restore();
    }

    // Multi-branch plasma lightning bolts into every enemy + crackling floor electric webs + starburst + dome
    if (t >= 2.66) {
      const bu = (t - 2.66) / 0.78;
      // Violent crackling electric plasma webs across the enemy ground plane
      drawFloorPlasmaWeb(ctx, slots, bu, 9.4, 1.0);

      // Primary central climax starburst + expanding electric shockwave dome + wide horizontal lens flare
      drawLevinBoltAndStarburst(ctx, bounds.cx, bounds.cy - 24, bu, 7.2, 1.0, true);
      drawShockwaveDome(ctx, bounds.cx, bounds.cy - 18, 380, bu, LEVIN_DOME_PAL, 1.0);

      // Multi-branch violet-white plasma lightning bolts striking EVERY target slot
      for (let i = 0; i < slots.length; i++) {
        const [bx, by] = slots[i];
        const offsetU = clamp((t - (2.67 + i * 0.032)) / 0.56, 0, 1);
        if (offsetU > 0 && offsetU < 1) {
          drawLevinBoltAndStarburst(ctx, bx, by - 14, offsetU, 15.1 + i * 4.3, 0.82, false);
        }
      }
    }
  }

  // Beat 4 Aftermath (3.38–4.15s): 50 dreamy soft-focus tri-color bokeh orbs
  if (t >= 3.36 && t <= 4.15) {
    const au = (t - 3.36) / 0.79;
    const aFade = smoothstep(0, 0.18, au) * (1 - smoothstep(0.45, 1.0, au));
    drawBokehField(
      ctx, bounds.cx + 40, bounds.cy - 40, 350, 210, 50, t * 0.85,
      [[255, 174, 72], [110, 224, 255], [202, 148, 255], [255, 246, 194]],
      aFade * 0.96,
    );
  }
}

// ============================================================================
// REGISTRY & RENDERER HOOKS
// ============================================================================

export const HD2D_VFX = {
  lotus_reckoning: {
    duration: 3.10,
    back: paintLotusBack,
    front: paintLotusFront,
    lighting(fx, realT) {
      const [tx, ty] = getPrimaryTarget(fx);
      const ax = fx.liveActorX ?? fx.actorX ?? 316;
      const ay = fx.liveActorGroundY ?? fx.actorY ?? 176;
      const dimEnv = smoothstep(0, 0.18, realT) * (1 - smoothstep(2.45, 3.10, realT));
      const floorLights = [];
      if (realT < 0.46) {
        const p0 = smoothstep(0, 0.10, realT) * (1 - smoothstep(0.32, 0.46, realT));
        floorLights.push({ x: ax, y: ay + 2, radius: 0.24, r: 1.0, g: 0.80, b: 0.28, power: 0.72 * p0 });
      }
      if (realT >= 0.42 && realT <= 2.65) {
        const fin = realT >= 1.82 && realT <= 2.35 ? (1 - (realT - 1.82) / 0.53) : 0;
        floorLights.push({
          x: tx * 0.5, y: ty * 0.5 + 2,
          radius: 0.30 + fin * 0.14,
          r: 1.0, g: 0.72 + fin * 0.18, b: 0.22 + fin * 0.24,
          power: (0.52 + fin * 0.58) * dimEnv,
        });
      }
      return { dim: 0.78 * dimEnv, floorLights };
    },
  },
  grand_trinity: {
    duration: 4.15,
    back: paintTrinityBack,
    front: paintTrinityFront,
    lighting(fx, realT) {
      const { bounds } = getTrinityTargets(fx);
      const cx = bounds.cx * 0.5;
      const cy = bounds.cy * 0.5;
      const dimEnv = smoothstep(0, 0.26, realT) * (1 - smoothstep(3.45, 4.15, realT));
      let targetDim = 0.74;
      let rgb = [0.46, 0.64, 1.0];
      let pwr = 0.50;
      if (realT >= 0.78 && realT < 1.62) {
        targetDim = 0.78;
        rgb = [1.0, 0.42, 0.10];
        pwr = 0.86;
      } else if (realT >= 1.60 && realT < 2.46) {
        targetDim = 0.82;
        rgb = [0.24, 0.84, 1.0];
        pwr = 0.90;
      } else if (realT >= 2.45 && realT < 3.48) {
        targetDim = 0.88;
        rgb = [0.76, 0.46, 1.0];
        pwr = 0.96;
      }
      return {
        dim: clamp(targetDim * dimEnv, 0, 0.92),
        floorLights: [{ x: cx, y: cy + 4, radius: 0.42, r: rgb[0], g: rgb[1], b: rgb[2], power: pwr * dimEnv }],
      };
    },
  },
};

export function getHd2dVfxDuration(id) {
  return HD2D_VFX[id]?.duration ?? 0;
}

export function getHd2dVfxLighting(effects, now) {
  if (!effects?.length) return { dim: 0, floorLights: [] };
  let maxDim = 0;
  const floorLights = [];
  for (const fx of effects) {
    if (!fx.hd2dVfx) continue;
    const def = HD2D_VFX[fx.hd2dVfx];
    if (!def) continue;
    const realT = (now - fx.start) / GAME_TIME_SCALE;
    if (realT < 0 || realT >= def.duration) continue;
    const l = def.lighting?.(fx, realT);
    if (!l) continue;
    if (l.dim > maxDim) maxDim = l.dim;
    if (l.floorLights?.length) floorLights.push(...l.floorLights);
  }
  return { dim: maxDim, floorLights };
}

export function paintHd2dVfxBack(ctx, effects, now, cam = null, applyCamFn = null) {
  if (!ctx || !effects?.length) return;
  let drew = false;
  for (const fx of effects) {
    if (!fx.hd2dVfx) continue;
    const def = HD2D_VFX[fx.hd2dVfx];
    if (!def?.back) continue;
    const realT = (now - fx.start) / GAME_TIME_SCALE;
    if (realT < 0 || realT >= def.duration) continue;
    if (!drew) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (applyCamFn && cam) applyCamFn(ctx, ctx.canvas.width, ctx.canvas.height, cam);
      drew = true;
    }
    def.back(ctx, fx, realT);
  }
  if (drew) ctx.restore();
}

export function paintHd2dVfxFront(ctx, effects, now, cam = null, applyCamFn = null) {
  if (!ctx || !effects?.length) return;
  let drew = false;
  for (const fx of effects) {
    if (!fx.hd2dVfx) continue;
    const def = HD2D_VFX[fx.hd2dVfx];
    if (!def?.front) continue;
    const realT = (now - fx.start) / GAME_TIME_SCALE;
    if (realT < 0 || realT >= def.duration) continue;
    if (!drew) {
      ctx.save();
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      if (applyCamFn && cam) applyCamFn(ctx, ctx.canvas.width, ctx.canvas.height, cam);
      drew = true;
    }
    def.front(ctx, fx, realT);
  }
  if (drew) ctx.restore();
}
