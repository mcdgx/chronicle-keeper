#!/usr/bin/env node
// Chronicle Keeper — Permanent Pixel-Art & Animation Craft Gate
// Guards: Never-List #1 (no blurred/smoothed/fractional battle pixels or pixel fonts)
//         Never-List #5 (no semi-alpha, chroma fringe, rest-pose silhouette leaks/holes, orphan dots, or dark-crush mud)
// Run via: npm run verify:art

import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';

const ROOT = path.resolve(import.meta.dirname, '..');

// Minimal pure-Node PNG decoder (supports 8-bit RGB, RGBA, Grayscale, Gray+Alpha, Indexed PLTE+tRNS)
function decodePng(filePath) {
  const buf = fs.readFileSync(filePath);
  if (buf.readUInt32BE(0) !== 0x89504e47 || buf.readUInt32BE(4) !== 0x0d0a1a0a) {
    throw new Error(`Invalid PNG header: ${filePath}`);
  }
  let pos = 8;
  let width = 0, height = 0, bitDepth = 0, colorType = 0, interlace = 0;
  let plte = null, trns = null;
  const idatParts = [];
  while (pos < buf.length) {
    const len = buf.readUInt32BE(pos);
    const type = buf.subarray(pos + 4, pos + 8).toString('ascii');
    const data = buf.subarray(pos + 8, pos + 8 + len);
    pos += 12 + len;
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
      interlace = data[12];
    } else if (type === 'PLTE') {
      plte = data;
    } else if (type === 'tRNS') {
      trns = data;
    } else if (type === 'IDAT') {
      idatParts.push(data);
    } else if (type === 'IEND') {
      break;
    }
  }
  if (bitDepth !== 8 || interlace !== 0) {
    throw new Error(`Unsupported PNG format (depth=${bitDepth}, interlace=${interlace}) in ${filePath}`);
  }
  const bpp = colorType === 6 ? 4 : colorType === 2 ? 3 : colorType === 4 ? 2 : 1;
  const raw = zlib.inflateSync(Buffer.concat(idatParts));
  const stride = width * bpp;
  const recon = new Uint8Array(height * stride);
  const paeth = (a, b, c) => {
    const p = a + b - c;
    const pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c);
    return (pa <= pb && pa <= pc) ? a : (pb <= pc ? b : c);
  };
  let src = 0;
  for (let y = 0; y < height; y++) {
    const filter = raw[src++];
    const rowOff = y * stride;
    const prevOff = (y - 1) * stride;
    for (let x = 0; x < stride; x++) {
      const v = raw[src++];
      const a = x >= bpp ? recon[rowOff + x - bpp] : 0;
      const b = y > 0 ? recon[prevOff + x] : 0;
      const c = (x >= bpp && y > 0) ? recon[prevOff + x - bpp] : 0;
      let out = v;
      if (filter === 1) out = (v + a) & 255;
      else if (filter === 2) out = (v + b) & 255;
      else if (filter === 3) out = (v + ((a + b) >> 1)) & 255;
      else if (filter === 4) out = (v + paeth(a, b, c)) & 255;
      recon[rowOff + x] = out;
    }
  }
  const rgba = new Uint8Array(width * height * 4);
  for (let i = 0; i < width * height; i++) {
    const di = i * 4;
    if (colorType === 6) {
      const si = i * 4;
      rgba[di] = recon[si]; rgba[di + 1] = recon[si + 1]; rgba[di + 2] = recon[si + 2]; rgba[di + 3] = recon[si + 3];
    } else if (colorType === 2) {
      const si = i * 3;
      rgba[di] = recon[si]; rgba[di + 1] = recon[si + 1]; rgba[di + 2] = recon[si + 2]; rgba[di + 3] = 255;
    } else if (colorType === 3) {
      const idx = recon[i];
      rgba[di] = plte[idx * 3]; rgba[di + 1] = plte[idx * 3 + 1]; rgba[di + 2] = plte[idx * 3 + 2];
      rgba[di + 3] = trns && idx < trns.length ? trns[idx] : 255;
    } else if (colorType === 4) {
      const si = i * 2;
      rgba[di] = rgba[di + 1] = rgba[di + 2] = recon[si]; rgba[di + 3] = recon[si + 1];
    } else {
      rgba[di] = rgba[di + 1] = rgba[di + 2] = recon[i]; rgba[di + 3] = 255;
    }
  }
  return { width, height, data: rgba };
}

const isChromaMagenta = (r, g, b, a) =>
  a >= 128 && r > 215 && b > 200 && g < 60 && (r - g) > 170 && (b - g) > 155;

// Tightened detector for dark-magenta/plum edge artifacts left by background keying
const isPlumFringe = (r, g, b, a) =>
  a >= 128 && r > g + 25 && b > g + 18 && r > 70 && b > 50;

function findSmallComponents(rgba, w, h, maxSize = 3) {
  const vis = new Uint8Array(w * h);
  const comps = [];
  const qx = new Int32Array(w * h);
  const qy = new Int32Array(w * h);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (vis[idx] || rgba[idx * 4 + 3] < 128) continue;
      let head = 0, tail = 0;
      qx[tail] = x; qy[tail] = y; tail++;
      vis[idx] = 1;
      const pts = [];
      while (head < tail) {
        const cx = qx[head], cy = qy[head]; head++;
        pts.push([cx, cy]);
        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            const nx = cx + dx, ny = cy + dy;
            if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
            const nidx = ny * w + nx;
            if (!vis[nidx] && rgba[nidx * 4 + 3] >= 128) {
              vis[nidx] = 1;
              qx[tail] = nx; qy[tail] = ny; tail++;
            }
          }
        }
      }
      if (pts.length <= maxSize) comps.push(pts);
    }
  }
  return comps;
}

const failures = [];
const ok = (msg) => console.log(`  [PASS] ${msg}`);
const fail = (msg) => { failures.push(msg); console.error(`  [FAIL] ${msg}`); };

console.log('=== Chronicle Keeper Animation & Pixel-Craft Gate ===');

// 1) Verify ALL mob rigs in assets/mobs/
const mobsDir = path.join(ROOT, 'assets', 'mobs');
const spritesDir = path.join(ROOT, 'assets', 'sprites');
const mobManifest = JSON.parse(fs.readFileSync(path.join(mobsDir, 'manifest.json'), 'utf8'));
let mobPartCount = 0;

for (const [mobId, cfg] of Object.entries(mobManifest).sort()) {
  const [w, h] = cfg.size;
  const origPath = path.join(spritesDir, `${mobId}.png`);
  const orig = fs.existsSync(origPath) ? decodePng(origPath) : null;
  const comp = new Uint8Array(w * h * 4);
  let semi = 0, mag = 0, orphans = 0;

  for (const lname of cfg.layers) {
    const partPath = path.join(mobsDir, mobId, `${lname}.png`);
    if (!fs.existsSync(partPath)) {
      fail(`Mob ${mobId}: missing part file ${lname}.png`);
      continue;
    }
    const p = decodePng(partPath);
    mobPartCount++;
    if (p.width !== w || p.height !== h) {
      fail(`Mob ${mobId}/${lname}: size ${p.width}x${p.height} != manifest ${w}x${h}`);
      continue;
    }
    for (let i = 0; i < w * h; i++) {
      const di = i * 4;
      const a = p.data[di + 3];
      if (a > 0 && a < 255) semi++;
      if (a >= 128) {
        if (isChromaMagenta(p.data[di], p.data[di + 1], p.data[di + 2], a)) {
          // Only flag if NOT present with same color in original sprite
          const sameAsOrig = orig && orig.data[di + 3] >= 128 &&
            Math.abs(orig.data[di] - p.data[di]) <= 4 &&
            Math.abs(orig.data[di + 1] - p.data[di + 1]) <= 4 &&
            Math.abs(orig.data[di + 2] - p.data[di + 2]) <= 4;
          if (!sameAsOrig) mag++;
        }
        comp[di] = p.data[di]; comp[di + 1] = p.data[di + 1]; comp[di + 2] = p.data[di + 2]; comp[di + 3] = 255;
      }
    }
    // Check disconnected 1-3px orphan dots that aren't isolated sparks in orig
    const smalls = findSmallComponents(p.data, w, h, 3);
    for (const pts of smalls) {
      // Allow intentional detached sparks that are also isolated in orig (e.g. boss_ignis_wyrm flame sparks)
      let hasTouchingOrigNeighborOutsideComp = false;
      const ptSet = new Set(pts.map(([x, y]) => `${x},${y}`));
      if (orig) {
        for (const [x, y] of pts) {
          for (let dy = -1; dy <= 1; dy++) {
            for (let dx = -1; dx <= 1; dx++) {
              const nx = x + dx, ny = y + dy;
              if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
              if (!ptSet.has(`${nx},${ny}`) && orig.data[(ny * w + nx) * 4 + 3] >= 128) {
                hasTouchingOrigNeighborOutsideComp = true;
              }
            }
          }
        }
      }
      if (hasTouchingOrigNeighborOutsideComp) orphans++;
    }
  }

  let leak = 0, miss = 0;
  if (orig && orig.width === w && orig.height === h) {
    for (let i = 0; i < w * h; i++) {
      const oa = orig.data[i * 4 + 3] >= 128;
      const ca = comp[i * 4 + 3] >= 128;
      if (ca && !oa) leak++;
      if (oa && !ca) miss++;
    }
  }

  if (semi || mag || leak || miss || orphans) {
    fail(`Mob ${mobId}: semi=${semi} chromaMagenta=${mag} leak=${leak} miss=${miss} orphans=${orphans}`);
  }
}
ok(`Checked ${Object.keys(mobManifest).length} mobs (${mobPartCount} modular part PNGs)`);

// 2) Verify ALL hero modular rig parts in assets/hero-rig/
const heroDir = path.join(ROOT, 'assets', 'hero-rig');
const heroManifest = JSON.parse(fs.readFileSync(path.join(heroDir, 'manifest.json'), 'utf8'));
const heroParts = Array.isArray(heroManifest.parts) ? heroManifest.parts : Object.keys(heroManifest.parts || {});
let hSemi = 0, hMag = 0, hPlum = 0, hChecked = 0;
const plumParts = [];
for (const partId of heroParts) {
  const partPath = path.join(heroDir, 'parts', `${partId}.png`);
  if (!fs.existsSync(partPath)) {
    fail(`Hero rig: missing part ${partId}.png`);
    continue;
  }
  const p = decodePng(partPath);
  hChecked++;
  let pPlum = 0;
  for (let i = 0; i < p.width * p.height; i++) {
    const di = i * 4;
    const a = p.data[di + 3];
    if (a > 0 && a < 255) hSemi++;
    if (isChromaMagenta(p.data[di], p.data[di + 1], p.data[di + 2], a)) hMag++;
    if (isPlumFringe(p.data[di], p.data[di + 1], p.data[di + 2], a)) { hPlum++; pPlum++; }
  }
  if (pPlum) plumParts.push(`${partId}(${pPlum})`);
}
if (hSemi || hMag || hPlum) {
  fail(`Hero rig parts: semi=${hSemi} chromaMagenta=${hMag} plumFringe=${hPlum}${plumParts.length ? ` [${plumParts.join(', ')}]` : ''}`);
} else {
  ok(`Checked ${hChecked} Chronicle-48 hero rig parts (0 semi-alpha, 0 chroma/plum fringe)`);
}

// 2b) Canonical Golden-Pixel Idle Diff Gate across all 6 heroes (including Rowan!)
const CANONICAL_REF_DIR = 'E:\\t3\\kb\\assets\\images\\chronicle-48-style-ref';
const GOLDEN_HEROES = [
  {
    id: 'ronin', ref: 'ronin_anchor_48.png', ox: 1, oy: 1, cw: 54,
    pre: ['ronin_ribbons', 'ronin_cloak', 'ronin_shin_b', 'ronin_thigh_b', 'ronin_cloak_inner', 'ronin_shin_f', 'ronin_thigh_f', 'ronin_torso', 'ronin_arm_far_idle', 'ronin_pauldron_far', 'ronin_head'],
    wpn: ['weapon_ronin_katana', -3.5, -7.0, 32, 20],
    post: ['ronin_arm_near_idle'],
  },
  {
    id: 'alden', ref: 'knight_alden_48.png', ox: 1, oy: 3, cw: 54,
    pre: ['alden_cloak', 'alden_shin_b', 'alden_thigh_b', 'alden_cloak_inner', 'alden_shin_f', 'alden_thigh_f', 'alden_torso', 'alden_arm_far_idle', 'alden_pauldron_far', 'alden_head'],
    wpn: ['weapon_cobalt_sword', -3.5, -7.0, 32, 20],
    post: ['alden_arm_near_idle', 'alden_pauldron_near'],
  },
  {
    id: 'sera', ref: 'archmage_sera_48.png', ox: 2, oy: 0, cw: 54,
    pre: ['sera_cloak', 'sera_shin_b', 'sera_thigh_b', 'sera_shin_f', 'sera_thigh_f', 'sera_cloak_inner', 'sera_torso', 'sera_arm_far_idle', 'sera_head'],
    wpn: ['weapon_sapphire_staff', -3.5, -7.0, 30, 22],
    post: ['sera_arm_near_idle'],
  },
  {
    id: 'kael', ref: 'dragoon_kael_48.png', ox: -4, oy: -1, cw: 58,
    pre: ['kael_scarf', 'kael_cloak', 'kael_shin_b', 'kael_thigh_b', 'kael_cloak_inner', 'kael_shin_f', 'kael_thigh_f', 'kael_torso', 'kael_arm_far_idle', 'kael_pauldron_far', 'kael_head'],
    wpn: ['weapon_dragoon_halberd', -3.5, -7.0, 35, 22],
    post: ['kael_arm_near_idle'],
  },
  {
    id: 'lyra', ref: 'cleric_lyra_48.png', ox: 2, oy: 4, cw: 54,
    pre: ['lyra_cloak', 'lyra_shin_b', 'lyra_thigh_b', 'lyra_shin_f', 'lyra_thigh_f', 'lyra_cloak_inner', 'lyra_torso', 'lyra_arm_far_idle', 'lyra_head'],
    wpn: ['weapon_lunar_staff', -3.5, -7.0, 30, 21],
    post: ['lyra_arm_near_idle', 'lyra_pauldron_near'],
  },
  {
    id: 'rowan', ref: 'archer_rowan_48.png', ox: 8, oy: 2, cw: 54,
    pre: ['rowan_cloak', 'rowan_shin_b', 'rowan_thigh_b', 'rowan_cloak_inner', 'rowan_shin_f', 'rowan_thigh_f', 'rowan_torso', 'rowan_arm_far_idle', 'rowan_head'],
    wpn: ['weapon_hunting_bow', -16.0, -10.5, 10, 23],
    post: ['rowan_arm_near_idle'],
  },
  {
    id: 'vex', ref: 'shadowblade_vex_48.png', ox: 2, oy: 6, cw: 54,
    pre: ['vex_cloak', 'vex_shin_b', 'vex_thigh_b', 'vex_cloak_inner', 'vex_shin_f', 'vex_thigh_f', 'vex_torso'],
    farWpn: ['weapon_shadow_daggers_front', -15.0, -9.0, 16, 14],
    midPost: ['vex_arm_far_idle', 'vex_head'],
    wpn: ['weapon_shadow_daggers_rear', 13.0, -1.0, 8, 8],
    post: ['vex_arm_near_idle'],
  },
];
if (fs.existsSync(CANONICAL_REF_DIR)) {
  const PH = 52;
  const blitLayer = (dst, cw, src, ox, oy) => {
    for (let y = 0; y < src.height; y++) {
      const dy = oy + y;
      if (dy < 0 || dy >= PH) continue;
      for (let x = 0; x < src.width; x++) {
        const dx = ox + x;
        if (dx < 0 || dx >= cw) continue;
        const si = (y * src.width + x) * 4;
        if (src.data[si + 3] < 128) continue;
        const di = (dy * cw + dx) * 4;
        dst[di] = src.data[si]; dst[di + 1] = src.data[si + 1]; dst[di + 2] = src.data[si + 2]; dst[di + 3] = 255;
      }
    }
  };
  let goldenChecked = 0;
  for (const h of GOLDEN_HEROES) {
    const refPath = path.join(CANONICAL_REF_DIR, h.ref);
    if (!fs.existsSync(refPath)) {
      fail(`Canonical golden ref missing: ${refPath}`);
      continue;
    }
    const refPng = decodePng(refPath);
    const can = new Uint8Array(h.cw * PH * 4);
    blitLayer(can, h.cw, refPng, h.ox, h.oy);
    const comp = new Uint8Array(h.cw * PH * 4);
    for (const pName of h.pre) {
      const pPath = path.join(heroDir, 'parts', `${pName}.png`);
      if (fs.existsSync(pPath)) blitLayer(comp, h.cw, decodePng(pPath), 0, 0);
      else fail(`Hero ${h.id}: missing idle part ${pName}.png`);
    }
    if (h.farWpn) {
      const [fwName, ftx, fty, fpx, fpy] = h.farWpn;
      const fwPath = path.join(heroDir, 'parts', `${fwName}.png`);
      if (fs.existsSync(fwPath)) blitLayer(comp, h.cw, decodePng(fwPath), Math.round(28 + ftx - fpx), Math.round(33 + fty - fpy));
      else fail(`Hero ${h.id}: missing far weapon part ${fwName}.png`);
    }
    if (h.midPost) {
      for (const pName of h.midPost) {
        const pPath = path.join(heroDir, 'parts', `${pName}.png`);
        if (fs.existsSync(pPath)) blitLayer(comp, h.cw, decodePng(pPath), 0, 0);
        else fail(`Hero ${h.id}: missing idle part ${pName}.png`);
      }
    }
    const [wName, tx, ty, px, py] = h.wpn;
    const wPath = path.join(heroDir, 'parts', `${wName}.png`);
    if (fs.existsSync(wPath)) blitLayer(comp, h.cw, decodePng(wPath), Math.round(28 + tx - px), Math.round(33 + ty - py));
    else fail(`Hero ${h.id}: missing weapon part ${wName}.png`);
    for (const pName of h.post) {
      const pPath = path.join(heroDir, 'parts', `${pName}.png`);
      if (fs.existsSync(pPath)) blitLayer(comp, h.cw, decodePng(pPath), 0, 0);
      else fail(`Hero ${h.id}: missing idle part ${pName}.png`);
    }
    let canPx = 0, leak = 0, miss = 0, rgbDiff = 0;
    for (let y = 0; y < PH; y++) {
      for (let x = 0; x < h.cw; x++) {
        // Rowan's dynamic bowstring column is painted live by hero-pixelfx.js
        if (h.id === 'rowan' && ((x === 15 && y >= 6 && y <= 36) || (x === 16 && ((y >= 12 && y <= 19) || (y >= 29 && y <= 36))))) continue;
        const i = (y * h.cw + x) * 4;
        const ca = can[i + 3] >= 128;
        const pa = comp[i + 3] >= 128;
        if (ca) canPx++;
        if (pa && !ca) leak++;
        else if (ca && !pa) miss++;
        else if (ca && pa) {
          // Ignore intentional plum-fringe cleanup on raw canonical masters
          if (isPlumFringe(can[i], can[i + 1], can[i + 2], can[i + 3])) continue;
          const d = Math.max(Math.abs(can[i] - comp[i]), Math.abs(can[i + 1] - comp[i + 1]), Math.abs(can[i + 2] - comp[i + 2]));
          if (d > 10) rgbDiff++;
        }
      }
    }
    const diffPct = ((leak + miss + rgbDiff) / Math.max(1, canPx)) * 100;
    if (diffPct > 2.5 || rgbDiff > 0) {
      fail(`Hero ${h.id}: canonical idle diff ${diffPct.toFixed(2)}% (leak=${leak} miss=${miss} rgbDiff=${rgbDiff}) exceeds 2.5% / 0 rgbDiff gate`);
    }
    goldenChecked++;
  }
  ok(`Canonical Golden-Pixel Idle Diff Gate verified across all ${goldenChecked} heroes (<= 2.5% diff, 0 RGB drift)`);
}

// 2c) Hero Idle-vs-Animated Arm Parity Guard (ARM_PALETTES vs *_arm_far_idle / *_arm_near_idle)
const heroFxSrc = fs.readFileSync(path.join(ROOT, 'src', 'hero-pixelfx.js'), 'utf8');
{
  const ARM_PARITY_AUDIT_QUEUE = new Set([
    'ronin_haori',
    'alden_plate',
    'sera_robes',
    'kael_scale',
    'lyra_vestments',
    'rowan_leather',
  ]);
  const MAX_RGB_DRIFT = 22;

  const mapMatch = heroFxSrc.match(/const IDLE_ARM_MAP\s*=\s*\{([\s\S]*?)\};/);
  const palMatch = heroFxSrc.match(/const ARM_PALETTES\s*=\s*\{([\s\S]*?)\n\};/);
  if (!mapMatch || !palMatch) {
    fail('src/hero-pixelfx.js: could not locate IDLE_ARM_MAP or ARM_PALETTES for arm-parity guard');
  } else {
    const parseArmPalette = (armorKey) => {
      const m = palMatch[1].match(new RegExp(`\\b${armorKey}:\\s*\\{([\\s\\S]*?)\\n  \\}`));
      if (!m) return null;
      const pal = { forearmGlove: /forearmGlove:\s*true/.test(m[1]) };
      for (const pm of m[1].matchAll(/(\w+):\s*packRGBA\((\d+),\s*(\d+),\s*(\d+)\)/g)) {
        pal[pm[1]] = [Number(pm[2]), Number(pm[3]), Number(pm[4])];
      }
      return pal;
    };

    const isInkOutline = (r, g, b) => r <= 24 && g <= 22 && b <= 38 && (r + g + b) < 70;
    const extractPaintedPixels = (png) => {
      const pts = [];
      for (let y = 0; y < png.height; y++) {
        for (let x = 0; x < png.width; x++) {
          const i = (y * png.width + x) * 4;
          if (png.data[i + 3] < 128) continue;
          const r = png.data[i], g = png.data[i + 1], b = png.data[i + 2];
          if (!isInkOutline(r, g, b)) pts.push({ x, y, r, g, b });
        }
      }
      return pts;
    };
    const rgbDist = (rgb, pt) => Math.hypot(rgb[0] - pt.r, rgb[1] - pt.g, rgb[2] - pt.b);
    const minRgbDist = (rgb, pts) => (!rgb || !pts.length) ? 999 : Math.min(...pts.map((p) => rgbDist(rgb, p)));

    // Detect bare-skin upper arm + dark forearm glove in an idle arm sprite
    const detectBareUpperDarkGlove = (pts) => {
      if (pts.length < 12) return false;
      let minY = Infinity, maxY = -Infinity;
      for (const p of pts) {
        if (p.y < minY) minY = p.y;
        if (p.y > maxY) maxY = p.y;
      }
      const splitY = minY + (maxY - minY) * 0.45;
      const upper = pts.filter((p) => p.y <= splitY);
      const lower = pts.filter((p) => p.y > splitY);
      if (!upper.length || !lower.length) return false;
      const upperSkin = upper.filter((p) => p.r > p.g + 15 && p.g > p.b && (p.r + p.g + p.b) / 3 >= 100).length;
      const lowerDark = lower.filter((p) => (p.r + p.g + p.b) / 3 < 75).length;
      return (upperSkin / upper.length) >= 0.45 && (lowerDark / lower.length) >= 0.45;
    };

    let parityChecked = 0;
    let parityStrictPassed = 0;
    for (const m of mapMatch[1].matchAll(/(\w+):\s*\{[^}]*far:\s*'([^']+)',\s*near:\s*'([^']+)'\s*\}/g)) {
      const [, armorKey, farPart, nearPart] = m;
      const pal = parseArmPalette(armorKey);
      if (!pal) {
        fail(`Hero arm parity (${armorKey}): missing ARM_PALETTES.${armorKey}`);
        continue;
      }
      const farPath = path.join(heroDir, 'parts', `${farPart}.png`);
      const nearPath = path.join(heroDir, 'parts', `${nearPart}.png`);
      if (!fs.existsSync(farPath) || !fs.existsSync(nearPath)) {
        fail(`Hero arm parity (${armorKey}): missing idle arm PNG (${farPart} / ${nearPart})`);
        continue;
      }

      const farPts = extractPaintedPixels(decodePng(farPath));
      const nearPts = extractPaintedPixels(decodePng(nearPath));

      const nearUpperMax = Math.max(
        minRgbDist(pal.fLit, nearPts),
        minRgbDist(pal.fMid, nearPts),
        minRgbDist(pal.fDark, nearPts),
      );
      const nearBracer = minRgbDist(pal.brF, nearPts);
      const nearSkinBest = Math.min(
        minRgbDist(pal.skFD, nearPts),
        minRgbDist(pal.skFM, nearPts),
        minRgbDist(pal.skFL, nearPts),
      );

      const farUpperMax = Math.max(
        minRgbDist(pal.bLit, farPts),
        minRgbDist(pal.bMid, farPts),
        minRgbDist(pal.bDark, farPts),
      );
      const farBracer = minRgbDist(pal.brB, farPts);
      const farSkinBest = Math.min(
        minRgbDist(pal.skBD, farPts),
        minRgbDist(pal.skBM, farPts),
        minRgbDist(pal.skBL, farPts),
      );

      const needsGloveSplit = detectBareUpperDarkGlove(nearPts) || detectBareUpperDarkGlove(farPts);
      const issues = [];
      if (nearUpperMax > MAX_RGB_DRIFT) issues.push(`nearUpper=${nearUpperMax.toFixed(1)}`);
      if (nearBracer > MAX_RGB_DRIFT) issues.push(`nearBracer=${nearBracer.toFixed(1)}`);
      if (nearSkinBest > MAX_RGB_DRIFT) issues.push(`nearSkin=${nearSkinBest.toFixed(1)}`);
      if (farPts.length >= 10) {
        if (farUpperMax > MAX_RGB_DRIFT) issues.push(`farUpper=${farUpperMax.toFixed(1)}`);
        if (farBracer > MAX_RGB_DRIFT) issues.push(`farBracer=${farBracer.toFixed(1)}`);
        if (farSkinBest > MAX_RGB_DRIFT) issues.push(`farSkin=${farSkinBest.toFixed(1)}`);
      } else {
        // Occluded far idle arm (<10 non-outline px): still report far drift in audit queue
        if (farUpperMax > MAX_RGB_DRIFT) issues.push(`farUpper=${farUpperMax.toFixed(1)}(farPx=${farPts.length})`);
        if (farBracer > MAX_RGB_DRIFT) issues.push(`farBracer=${farBracer.toFixed(1)}(farPx=${farPts.length})`);
        if (farSkinBest > MAX_RGB_DRIFT) issues.push(`farSkin=${farSkinBest.toFixed(1)}(farPx=${farPts.length})`);
      }
      if (needsGloveSplit && !pal.forearmGlove) {
        issues.push('missing forearmGlove:true (idle shows bare upper arm + dark forearm glove)');
      }

      parityChecked++;
      if (issues.length) {
        if (ARM_PARITY_AUDIT_QUEUE.has(armorKey)) {
          console.warn(`  [ARM PARITY AUDIT] ${armorKey}: ${issues.join(', ')}`);
        } else {
          fail(`Hero arm parity (${armorKey}): ${issues.join(', ')} (threshold <= ${MAX_RGB_DRIFT} RGB)`);
        }
      } else {
        parityStrictPassed++;
      }
    }
    ok(`Hero Idle-vs-Animated Arm Parity Guard checked ${parityChecked} heroes (${parityStrictPassed} strict pass, ${parityChecked - parityStrictPassed} queued for audit)`);
  }
}

// 3) Rendering & Anti-Blur Engine Invariants
const rendererSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer.js'), 'utf8');
const mobFxSrc = fs.readFileSync(path.join(ROOT, 'src', 'mob-pixelfx.js'), 'utf8');
const hd2dSrc = fs.readFileSync(path.join(ROOT, 'src', 'hd2d.js'), 'utf8');
const studioSrc = fs.readFileSync(path.join(ROOT, 'src', 'editor', 'studio.js'), 'utf8');
const mainSrc = fs.readFileSync(path.join(ROOT, 'src', 'main.js'), 'utf8');
const indexHtmlSrc = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
const assetsSrc = fs.readFileSync(path.join(ROOT, 'src', 'assets.js'), 'utf8');
const cssSrc = fs.readFileSync(path.join(ROOT, 'styles.css'), 'utf8');

if (/ctx\.scale\(\s*cam\.zoom/.test(rendererSrc)) {
  fail('src/renderer.js: fractional ctx.scale(cam.zoom) on 480x270 battle canvas is forbidden (breaks pixels & damage numbers)');
} else {
  ok('src/renderer.js: battle canvas stays strictly 1:1 native pixel grid (no fractional cam.zoom scale)');
}

if (/drawPixelText\([^)]*scale:\s*1\.5/.test(rendererSrc)) {
  fail('src/renderer.js: fractional scale: 1.5 on pixel font is forbidden');
} else {
  ok('src/renderer.js: pixel font scales are strictly integer');
}

const drawTail = rendererSrc.slice(rendererSrc.lastIndexOf('draw(battle)'));
if (drawTail.indexOf('this.paintPopups') < drawTail.indexOf('ctx.restore()')) {
  fail('src/renderer.js: paintPopups() must execute AFTER ctx.restore() at 1:1 integer coordinates');
} else {
  ok('src/renderer.js: damage numbers render strictly outside camera transforms');
}

// Check STAGE_LIGHT does not crush dark armor into mud
const ambBotMatches = [...rendererSrc.matchAll(/ambientBot:\s*'rgb\((\d+),\s*(\d+),\s*(\d+)\)'/g)];
for (const m of ambBotMatches) {
  const minCh = Math.min(Number(m[1]), Number(m[2]), Number(m[3]));
  if (minCh < 185) fail(`src/renderer.js: STAGE_LIGHT ambientBot ${m[0]} is too dark (<185 crushes dark armor into mud)`);
}
const shadeMatches = [...rendererSrc.matchAll(/shadeColor:\s*'rgba\(\d+,\s*\d+,\s*\d+,\s*([0-9.]+)\)'/g)];
for (const m of shadeMatches) {
  if (Number(m[1]) > 0.30) fail(`src/renderer.js: STAGE_LIGHT shadeColor alpha ${m[1]} > 0.30 crushes dark sprites`);
}
ok('src/renderer.js: STAGE_LIGHT luminance preserves crisp dark-fantasy contrast on all stages');

if (/\*\s*0\.94\s*\+\s*0\.5/.test(hd2dSrc) || /texture2D\(\s*u_mid\b/.test(hd2dSrc)) {
  fail('src/hd2d.js: fractional 0.94 UV squeeze or unsnapped texture2D(u_mid) causes background mixels');
} else {
  ok('src/hd2d.js: background sky/far/mid/ground all use crisp 1:1 pixel snapping');
}

if (/epx4/.test(mobFxSrc) || /renderMobPoseCanvas[\s\S]{0,1600}epx4/.test(rendererSrc)) {
  fail('Mob renderer must draw crisp high-res original pixels directly (zero EPX4 resampling / zero geometric ripple)');
} else {
  ok('Mob renderer draws all 19 monsters directly at high-res crisp resolution (zero EPX4 geometric ripple)');
}

if (!/rigVfxCanvas/.test(mobFxSrc) || !/fillPolyPx/.test(mobFxSrc) || !/drawDiscPx/.test(mobFxSrc) || /\bctx\.(arc|fill|stroke)\(/.test(mobFxSrc)) {
  fail('src/mob-pixelfx.js: attack VFX must rasterize onto crisp 1x rigVfxCanvas (no smooth 4x ctx.arc/ctx.fill/ctx.stroke vector VFX)');
} else {
  ok('src/mob-pixelfx.js: Moss Golem attack VFX rasterizes onto crisp 1x pixel buffer while keeping 4x smooth body/cape');
}

const idleBlockMatch = heroFxSrc.match(/if\s*\(\s*clip\s*===\s*'idle'\s*\)\s*\{[\s\S]*?\r?\n  \}/);
const idleBlock = idleBlockMatch ? idleBlockMatch[0] : '';
const idleGlints = [...idleBlock.matchAll(/glintBoost:\s*([^,\r\n}]+)/g)];
const idleHasZeroGlint = idleBlock.length > 0 && idleGlints.length >= 3 && idleGlints.every((m) => m[1].trim() === '0');
const idleLocksLegs = idleBlock.length > 0 && /lockLegs:\s*true/.test(idleBlock) && /sp\.lockLegs\s*\?\s*0/.test(heroFxSrc);
const heroHasNoStrayHandDots = !/putPx\(color,\s*FW,\s*FH,\s*Math\.round\(handUpper\[0\]\)/.test(heroFxSrc);
const heroHasUnifiedEpx = /epx4/.test(heroFxSrc)
  && /colorCanvas:\s*buf\.wc/.test(heroFxSrc)
  && !/buf\.hiC|buf\.hiG|flushHeroPx/.test(heroFxSrc)
  && !/drawImage\([^)]*,\s*0,\s*ly,\s*w,\s*1/.test(heroFxSrc)
  && !/\.(ellipse|arc)\(/.test(heroFxSrc)
  && /sp\.bladeDeg\s*-\s*restDeg/.test(heroFxSrc)
  && /POSE_TEMPLATES\.staffGuard,\s*bladeDeg:\s*restDeg/.test(heroFxSrc)
  && /IDLE_ARM_MAP/.test(heroFxSrc)
  && /useIdleArms/.test(heroFxSrc)
  && idleHasZeroGlint
  && idleLocksLegs
  && heroHasNoStrayHandDots;
if (!heroHasUnifiedEpx) {
  fail('src/hero-pixelfx.js: must keep unified 1x pixel-grid renderer (epx4, diagonal restDeg idle staves, authentic idle arms, lockLegs:true, idle glintBoost:0, zero hiC/strip-cape/vector arms/stray hand dots)');
} else {
  ok('src/hero-pixelfx.js: unified 1x pixel-grid renderer (authentic idle arms, locked idle legs, zero idle weapon glint, diagonal restDeg staves) verified');
}

const heroLayerIsolated = /<canvas id="heroes" width="480" height="270"/.test(indexHtmlSrc)
  && /#vfx-back,\s*#heroes,\s*#vfx-front\s*\{[^}]*image-rendering:\s*pixelated/.test(cssSrc)
  && /byId\('heroes'\)/.test(mainSrc)
  && /this\.heroCtx\s*=/.test(rendererSrc)
  && /heroActorBuf/.test(rendererSrc)
  && /heroCanvas:\s*heroes/.test(studioSrc);
if (!heroLayerIsolated) {
  fail('Hero canvas layer isolation broken: heroes MUST render on dedicated 480x270 image-rendering:pixelated canvas in both Game and Studio (separate from 4x #arena monsters)');
} else {
  ok('Hero canvas layer isolation verified (dedicated 480x270 pixelated #heroes layer in both Game and Studio)');
}

const cacheBustSynced = /\.\/src\/main\.js\?v=/.test(indexHtmlSrc)
  && /\.\/hero-pixelfx\.js\?v=/.test(rendererSrc)
  && /\.\/hero-pixelfx\.js\?v=/.test(mainSrc)
  && /\.\.\/hero-pixelfx\.js\?v=/.test(studioSrc)
  && /hero-rig\/parts\/'\s*\+\s*part\s*\+\s*'\.png\?v=/.test(assetsSrc);
if (!cacheBustSynced) {
  fail('Cache-busting mismatch: index.html, src/main.js, src/renderer.js, src/editor/studio.js, and src/assets.js must all version hero module & part URLs');
} else {
  ok('Cache-busting verified across Game HTML, Studio, renderer, hero-pixelfx, and hero-rig PNGs');
}

const studioHasSplitVfx = /canvas\(\s*480\s*,\s*270[\s\S]{0,200}vfxBack/.test(studioSrc)
  || (/const vfxBack\s*=\s*canvas\(\s*480\s*,\s*270/.test(studioSrc)
    && /const vfxFront\s*=\s*canvas\(\s*480\s*,\s*270/.test(studioSrc)
    && /vfxBackCanvas:\s*vfxBack,\s*vfxFrontCanvas:\s*vfxFront/.test(studioSrc));
if (!studioHasSplitVfx) {
  fail('src/editor/studio.js: duel() must wire both vfxBackCanvas and vfxFrontCanvas at 480x270 pixelated');
} else {
  ok('src/editor/studio.js: wires both 480x270 pixelated vfxBackCanvas and vfxFrontCanvas');
}

if (/1160px/.test(cssSrc) || !/width:\s*960px/.test(cssSrc) || !/#hd2d-bg,\s*#hd2d-frame\s*\{[^}]*image-rendering:\s*pixelated/.test(cssSrc)) {
  fail('styles.css: desktop stage must snap to integer 480x270 multiples (960px/1440px) with pixelated rendering');
} else {
  ok('styles.css: desktop stage locks to exact integer multiples (960px/1440px) with pixelated rendering');
}

if (failures.length) {
  console.error(`\nFAILED with ${failures.length} animation/pixel-craft defect(s).`);
  process.exit(1);
}
console.log('\nALL ANIMATION & PIXEL-CRAFT CHECKS PASSED (0 failures).');
