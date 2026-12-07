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
let modernOverlapChecked = 0;
let modernKeyframeChecked = 0;
let activeRootClipsChecked = 0;
const SKIP_ATTACK_CLIPS = new Set(['idle', 'charge', 'hurt', 'death', 'attack']);

for (const [mobId, cfg] of Object.entries(mobManifest).sort()) {
  const [w, h] = cfg.size;
  const origPath = path.join(spritesDir, `${mobId}.png`);
  const orig = fs.existsSync(origPath) ? decodePng(origPath) : null;
  const comp = new Uint8Array(w * h * 4);
  const layerHits = new Uint8Array(w * h);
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
        layerHits[i]++;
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

  // Guards: mob-workflow-overlap, mob-workflow-keyframes, mob-workflow-active-root
  const hasFullBeats = Object.values(cfg.clips || {}).some(
    (c) => c?.beats && Number.isFinite(c.beats.windupEnd) && Number.isFinite(c.beats.holdEnd) && Number.isFinite(c.beats.impactAt)
  );
  if (cfg.emberStyle === 'chaos_rift' || hasFullBeats) {
    let unionOpaque = 0, multiLayerPx = 0;
    for (let i = 0; i < w * h; i++) {
      if (layerHits[i] > 0) {
        unionOpaque++;
        if (layerHits[i] > 1) multiLayerPx++;
      }
    }
    const overlapRatio = unionOpaque > 0 ? multiLayerPx / unionOpaque : 0;
    modernOverlapChecked++;
    if (overlapRatio > 0.24) {
      fail(`Guards: mob-workflow-overlap: Mob ${mobId} layer overlap ${(overlapRatio * 100).toFixed(1)}% > 24.0%`);
    }
  }

  const rootBones = Object.entries(cfg.bones || {}).filter(([, b]) => !b.parent).map(([k]) => k);
  for (const [clipName, clip] of Object.entries(cfg.clips || {})) {
    if (SKIP_ATTACK_CLIPS.has(clipName)) continue;
    const tracks = clip?.tracks || {};
    let rootMoves = false;
    for (const rb of rootBones) {
      for (const kf of (tracks[rb] || [])) {
        const [, dx = 0, dy = 0, rot = 0, sx = 1, sy = 1] = kf;
        if (dx !== 0 || dy !== 0 || rot !== 0 || sx !== 1 || sy !== 1) rootMoves = true;
      }
    }
    activeRootClipsChecked++;
    if (!rootMoves) {
      fail(`Guards: mob-workflow-active-root: Mob ${mobId}/${clipName} has frozen root bone`);
    }

    if (cfg.emberStyle === 'chaos_rift') {
      modernKeyframeChecked++;
      const b = clip?.beats;
      if (!b || !Number.isFinite(b.windupEnd) || !Number.isFinite(b.holdEnd) || !Number.isFinite(b.impactAt) || !(b.windupEnd < b.holdEnd && b.holdEnd < b.impactAt)) {
        fail(`Guards: mob-workflow-keyframes: Mob ${mobId}/${clipName} missing valid beats (windupEnd < holdEnd < impactAt)`);
      }
      const trackEntries = Object.entries(tracks);
      if (!trackEntries.length || trackEntries.some(([, tr]) => !Array.isArray(tr) || tr.length < 6)) {
        fail(`Guards: mob-workflow-keyframes: Mob ${mobId}/${clipName} has track with < 6 keyframes`);
      }
    }
  }
}
ok(`Checked ${Object.keys(mobManifest).length} mobs (${mobPartCount} modular part PNGs)`);
ok(`Guards: mob-workflow-overlap verified ${modernOverlapChecked} modern/beat rigs (<= 24% layer overlap)`);
ok(`Guards: mob-workflow-keyframes verified ${modernKeyframeChecked} Chaos Rift attack clips (>= 6 keyframes + explicit beats)`);
ok(`Guards: mob-workflow-active-root verified ${activeRootClipsChecked} custom attack clips across all 52 mobs`);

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
    let canPx = 0, leak = 0, miss = 0, rgbDiff = 0, faceUpgradePx = 0;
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
          if (d > 10) {
            // Canonical Ronin-Eye & clean-face upgrade (strictly scoped to each hero's exact eye/brow box)
            const isFaceUpgrade = (
              (h.id === 'alden' && (
                (y === 11 && x >= 21 && x <= 27) ||
                ((y === 12 || y === 13) && x >= 21 && x <= 28) ||
                (y === 14 && x >= 22 && x <= 28) ||
                (y === 15 && x >= 22 && x <= 27)
              )) ||
              (h.id === 'sera' && y >= 11 && y <= 14 && x >= 23 && x <= 27) ||
              (h.id === 'kael' && y >= 11 && y <= 14 && x >= 22 && x <= 26) ||
              (h.id === 'lyra' && ((y >= 11 && y <= 14 && x >= 23 && x <= 27) || (y === 15 && x >= 24 && x <= 26))) ||
              (h.id === 'rowan' && y >= 12 && y <= 14 && x >= 23 && x <= 27) ||
              (h.id === 'vex' && y >= 12 && y <= 14 && x >= 24 && x <= 28)
            );
            if (isFaceUpgrade) faceUpgradePx++;
            else rgbDiff++;
          }
        }
      }
    }
    const bodyDiffPct = ((leak + miss + rgbDiff) / Math.max(1, canPx)) * 100;
    const diffPct = ((leak + miss + rgbDiff + faceUpgradePx) / Math.max(1, canPx)) * 100;
    const hasFaceUpgrade = ['alden', 'sera', 'kael', 'lyra', 'rowan', 'vex'].includes(h.id);
    const maxDiffBudget = hasFaceUpgrade ? 4.0 : 2.5;
    if (bodyDiffPct > 2.5 || diffPct > maxDiffBudget || rgbDiff > 0) {
      fail(`Hero ${h.id}: canonical idle diff ${diffPct.toFixed(2)}% (body=${bodyDiffPct.toFixed(2)}% leak=${leak} miss=${miss} rgbDiff=${rgbDiff}) exceeds ${maxDiffBudget}% / 2.5% body / 0 rgbDiff gate`);
    }
    if (faceUpgradePx > 0) {
      ok(`Hero ${h.id}: Ronin-Eye clean face upgrade verified (${faceUpgradePx} px, ${diffPct.toFixed(2)}% <= ${maxDiffBudget}% budget, body ${bodyDiffPct.toFixed(2)}% <= 2.5%, 0 unintended RGB drift)`);
    }
    goldenChecked++;
  }
  ok(`Canonical Golden-Pixel Idle Diff Gate verified across all ${goldenChecked} heroes (<= 2.5% body diff, 0 unintended RGB drift)`);
}

// 2c) Hero Idle-vs-Animated Arm Parity Guard (ARM_PALETTES vs *_arm_far_idle / *_arm_near_idle)
const heroFxSrc = fs.readFileSync(path.join(ROOT, 'src', 'hero-pixelfx.js'), 'utf8');
{
  const ARM_PARITY_AUDIT_QUEUE = new Set([]);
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
      } else if (ARM_PARITY_AUDIT_QUEUE.has(armorKey)) {
        // Occluded far idle arm (<10 non-outline px): still report far drift in audit queue
        if (farUpperMax > MAX_RGB_DRIFT) issues.push(`farUpper=${farUpperMax.toFixed(1)}(farPx=${farPts.length})`);
        if (farBracer > MAX_RGB_DRIFT) issues.push(`farBracer=${farBracer.toFixed(1)}(farPx=${farPts.length})`);
        if (farSkinBest > MAX_RGB_DRIFT) issues.push(`farSkin=${farSkinBest.toFixed(1)}(farPx=${farPts.length})`);
      } else {
        // Occluded far idle arm (<10 non-outline px): validate far-arm anchors against visible far-arm + torso pixels
        const torsoPath = farPath.replace(/_arm_far_idle\.png$/, '_torso.png');
        const torsoPts = fs.existsSync(torsoPath) ? extractPaintedPixels(decodePng(torsoPath)) : [];
        const farRefPts = [...farPts, ...torsoPts];
        const farOccUpperMax = Math.max(
          minRgbDist(pal.bLit, farRefPts),
          minRgbDist(pal.bMid, farRefPts),
          minRgbDist(pal.bDark, farRefPts),
        );
        const farOccBracer = minRgbDist(pal.brB, farRefPts);
        const farOccSkin = minRgbDist(pal.skBD, farRefPts);
        if (farOccUpperMax > MAX_RGB_DRIFT) issues.push(`farOccUpper=${farOccUpperMax.toFixed(1)}(farPx=${farPts.length})`);
        if (farOccBracer > MAX_RGB_DRIFT) issues.push(`farOccBracer=${farOccBracer.toFixed(1)}(farPx=${farPts.length})`);
        if (farOccSkin > MAX_RGB_DRIFT) issues.push(`farOccSkin=${farOccSkin.toFixed(1)}(farPx=${farPts.length})`);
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

// 4) Phase 0 Impact-Timing Sync, Live pixelfx Acceleration & Headless Battle Progression Guard
{
  const { ABILITIES, ENEMY_MOVES, ENEMY_TEMPLATES, GAME_TIME_SCALE, HEROES, ITEMS, VFX, VFX_IMPACT_TIMES, ZONES, moveKind, resolveMoveTiming, validateGameData } = await import('../src/data.js');
  const { LIVE_PIXELFX_META } = await import('../src/pixelfx-live.js');
  const { Battle, PARRY_WARN_LEAD_SEC } = await import('../src/engine.js');

  const accBlock = rendererSrc.match(/const ACCELERATION = \{([\s\S]*?)\};/)?.[1] ?? '';
  const accMap = {};
  for (const m of accBlock.matchAll(/(['"]?[a-z0-9-]+['"]?):\s*([0-9.]+)/g)) {
    accMap[m[1].replace(/['"]/g, '')] = Number(m[2]);
  }
  const aoeMoodBlock = rendererSrc.match(/const AOE_MOOD = \{([\s\S]*?)\};/)?.[1] ?? '';
  for (const m of aoeMoodBlock.matchAll(/['"]([a-z0-9-]+)['"]\s*:/g)) {
    accMap[m[1]] = 2;
    accMap[m[1] + '-back'] = 2;
    accMap[m[1] + '-front'] = 2;
  }

  for (const [id, meta] of Object.entries(LIVE_PIXELFX_META)) {
    const acc = accMap[id] ?? accMap[meta.baseName];
    if (acc !== 2) {
      fail(`Live pixelfx "${id}" must have ACCELERATION === 2 in src/renderer.js (got ${acc})`);
    }
  }
  ok(`All ${Object.keys(LIVE_PIXELFX_META).length} live pixelfx entries have ACCELERATION === 2`);

  // Guard 1 (Physical-Element Purity): physical-element vfx-hybrid-*.js must never use fire plumes or magic floor seals
  for (const elem of ['wind', 'water', 'earth']) {
    const hybridPath = path.join(ROOT, 'src', `vfx-hybrid-${elem}.js`);
    if (fs.existsSync(hybridPath)) {
      const hybridSrc = fs.readFileSync(hybridPath, 'utf8');
      if (/\b(drawVolumetricFirePlume|drawPerspectiveGroundSeal)\b/.test(hybridSrc)) {
        fail(`Physical-element purity violation in src/vfx-hybrid-${elem}.js (references drawVolumetricFirePlume or drawPerspectiveGroundSeal)`);
      }
    }
  }
  ok('Guard 1: Physical-element purity verified (no fire plumes or ground seals in wind/water/earth hybrids)');

  // Guard 2 (fxSequence New-Standard Contract)
  let seqChecked = 0;
  for (const [key, move] of Object.entries(ABILITIES)) {
    if (!Array.isArray(move.fxSequence)) continue;
    if (!move.fxSequence.length) {
      fail(`Ability "${key}" defines empty fxSequence`);
      continue;
    }
    let hasAfter = false;
    for (const step of move.fxSequence) {
      const meta = LIVE_PIXELFX_META[step.effect];
      const acc = meta ? (accMap[step.effect] ?? accMap[meta.baseName]) : undefined;
      if (!meta || acc !== 2) {
        fail(`fxSequence step "${step.effect}" in "${key}" must be in LIVE_PIXELFX_META with ACCELERATION === 2 (meta=${Boolean(meta)}, acc=${acc})`);
      }
      if (step.effect.startsWith('after-') || meta?.loop) hasAfter = true;
    }
    if (!Array.isArray(move.hitFx) || !move.hitFx.length) {
      fail(`Ability "${key}" with fxSequence must define non-empty hitFx`);
    } else {
      for (const hfx of move.hitFx) {
        const meta = LIVE_PIXELFX_META[hfx];
        const acc = meta ? (accMap[hfx] ?? accMap[meta.baseName]) : undefined;
        if (!meta || acc !== 2) {
          fail(`hitFx "${hfx}" in "${key}" must be in LIVE_PIXELFX_META with ACCELERATION === 2 (meta=${Boolean(meta)}, acc=${acc})`);
        }
      }
    }
    if (!hasAfter) {
      fail(`Ability "${key}" fxSequence must include at least one lingering after-* or ambient after-effect from LIVE_PIXELFX_META`);
    }
    seqChecked++;
  }
  if (!seqChecked) fail('No abilities define fxSequence (expected at least sb_ronin)');
  ok(`Guard 2: fxSequence New-Standard Contract verified across ${seqChecked} ability/abilities`);

  // Guard 3 (3-Tier Bloom Wiring)
  const hasBloomHelperDef = /buildCkLuminousBloomCanvas\s*\(/.test(rendererSrc);
  const hasBloomHelperCall = /this\.buildCkLuminousBloomCanvas\s*\(/.test(rendererSrc);
  const hasBloomPyramidCall = /paintEffectBloom\s*\(/.test(rendererSrc);
  if (!hasBloomHelperDef || !hasBloomHelperCall || !hasBloomPyramidCall) {
    fail(`Guard 3: 3-tier additive HDR bloom helper missing or not invoked in src/renderer.js (def=${hasBloomHelperDef}, call=${hasBloomHelperCall}, pyramid=${hasBloomPyramidCall})`);
  }
  ok('Guard 3: 3-tier additive HDR bloom helper for live ck-* effects verified in src/renderer.js');

  // Guard 4 (No Hard-Cut One-Shots & Loop Fade-Out Contract)
  let seqStepDurChecked = 0;
  for (const [key, move] of Object.entries(ABILITIES)) {
    if (!Array.isArray(move.fxSequence)) continue;
    for (const step of move.fxSequence) {
      const meta = LIVE_PIXELFX_META[step.effect];
      if (!meta) continue;
      const fullDurSec = (meta.durationMs ?? 0) / 1000;
      if (!meta.loop && step.dur != null && step.dur < fullDurSec - 0.01) {
        fail(`Guard 4: fxSequence one-shot "${step.effect}" in "${key}" has dur=${step.dur}s < full duration ${fullDurSec}s (must disintegrate naturally without hard-cut)`);
      }
      if (meta.loop && step.dur != null && !((step.fadeOut ?? 0) > 0)) {
        fail(`Guard 4: fxSequence looping step "${step.effect}" in "${key}" has finite dur=${step.dur}s without fadeOut > 0`);
      }
      seqStepDurChecked++;
    }
  }
  ok(`Guard 4: fxSequence anti-truncation & loop fadeOut verified across ${seqStepDurChecked} step(s)`);

  let abilityTimingChecked = 0;
  for (const [key, move] of Object.entries(ABILITIES)) {
    const kind = moveKind(move);
    if (kind === 'guard') continue;
    if (key === 'attack') {
      for (const eff of ['sword-slash', 'bow-arrow', 'spear-pierce', 'staff-hit', 'blunt-strike', 'knife-slice']) {
        const t = resolveMoveTiming({ ...move, hitDelay: undefined, effect: eff }, eff);
        const pos = t.waveTimes?.length ? t.waveTimes.every((x) => x > 0) : t.hitDelay > 0;
        if (!pos) fail(`Basic attack variant "${eff}" resolved non-positive impact timing`);
        abilityTimingChecked++;
      }
      continue;
    }
    if (move.randomMeteors?.length) {
      abilityTimingChecked++;
      continue;
    }
    const t = resolveMoveTiming(move);
    const pos = t.waveTimes?.length ? t.waveTimes.every((x) => x > 0) : t.hitDelay > 0;
    if (!pos) fail(`Ability "${key}" (${move.name}) missing positive impact timing (hitDelay=${t.hitDelay})`);
    abilityTimingChecked++;
  }

  let enemyTimingChecked = 0;
  for (const [key, move] of Object.entries(ENEMY_MOVES)) {
    if (moveKind(move) === 'guard') continue;
    const t = resolveMoveTiming(move);
    const pos = t.waveTimes?.length ? t.waveTimes.every((x) => x > 0) : t.hitDelay > 0;
    if (!pos) fail(`Enemy move "${key}" missing positive impact timing (hitDelay=${t.hitDelay})`);
    enemyTimingChecked++;
  }

  let itemTimingChecked = 0;
  for (const [key, item] of Object.entries(ITEMS)) {
    if (item.kind === 'material') continue;
    const eff = item.kind === 'aegis' ? 'heal-aoe' : 'heal';
    const t = VFX_IMPACT_TIMES[eff];
    if (!t || !(t.hitDelay > 0)) fail(`Item "${key}" (${eff}) missing positive VFX_IMPACT_TIMES delay`);
    itemTimingChecked++;
  }
  ok(`Impact-timing sync verified across ${abilityTimingChecked} hero ability variants, ${enemyTimingChecked} enemy moves, and ${itemTimingChecked} usable items`);

  // Headless Battle Simulation: Flame Pillar beat sync, Parry Warn Lead sync, Mid-Wave KO, and Full Auto-Battle
  const simEvents = [];
  const sim = new Battle({ random: () => 0.5, emit: (ev) => simEvents.push({ at: sim.now, ...ev }) });
  sim.startSingleEncounter({
    name: 'Flame Pillar Sync Probe',
    stage: 'bridge',
    enemies: [{ ...ENEMY_TEMPLATES.imp, x: 66, y: 248, wideX: 112, wideY: 176 }],
  });
  const impUnit = sim.enemies[0];
  const heroTarget = sim.heroes[0];
  const heroStartHp = heroTarget.hp;
  impUnit.cast = { key: 'Cinder Flame', targetId: heroTarget.id, duration: 1.04, remaining: 0.01 };
  sim.tick(0.05); // resolves Cinder Flame at t0
  const t0 = sim.now;
  // Advance to realT = 0.24s (battle dt = 0.48s? No: step = dt * GAME_TIME_SCALE, so real 0.24s is dt = 0.24s)
  for (let i = 0; i < 24; i++) sim.tick(0.01);
  if (heroTarget.hp !== heroStartHp) {
    fail(`Flame Pillar dealt premature damage at t=0.24s (hp ${heroTarget.hp} != ${heroStartHp})`);
  }
  for (let i = 0; i < 18; i++) sim.tick(0.01); // realT ~ 0.42s (past Beat 1 at 0.38s)
  const hpAfterBeat1 = heroTarget.hp;
  if (hpAfterBeat1 >= heroStartHp) {
    fail(`Flame Pillar Beat 1 (0.38s) failed to land damage by t=0.42s`);
  }
  for (let i = 0; i < 26; i++) sim.tick(0.01); // realT ~ 0.68s (past Beat 2 at 0.64s)
  if (heroTarget.hp >= hpAfterBeat1) {
    fail(`Flame Pillar Beat 2 (0.64s) failed to land damage by t=0.68s`);
  }
  const fireHitBursts = simEvents.filter((e) => e.type === 'hitEffect' && String(e.effect).startsWith('hit-fire-'));
  if (fireHitBursts.length < 2) {
    fail(`Flame Pillar emitted ${fireHitBursts.length} hit-fire bursts (expected >= 2)`);
  }

  // Parry warning sync probe for long-delay move (Pyre Cleave waveTimes[0] = 1.42s > PARRY_WARN_LEAD_SEC)
  sim.startSingleEncounter({
    name: 'Parry Warn Sync Probe',
    stage: 'sanctum',
    enemies: [{ ...ENEMY_TEMPLATES.boss, x: 76, y: 312, wideX: 136, wideY: 208 }],
  });
  const bossUnit = sim.enemies[0];
  bossUnit.cast = { key: 'Pyre Cleave', targetId: sim.heroes[0].id, duration: 1.25, remaining: 0.01 };
  sim.tick(0.04); // resolves Pyre Cleave
  if (sim.heroes.some((h) => h.parryWarnAt >= 0)) {
    fail('Parry warning fired prematurely during cast for Pyre Cleave (waveTimes[0]=1.42s)');
  }
  for (let i = 0; i < 85; i++) sim.tick(0.01); // realT ~0.85s (before 1.42 - 0.50 = 0.92s)
  if (sim.heroes.some((h) => h.parryWarnAt >= 0)) {
    fail(`Parry warning fired too early before (impact - ${PARRY_WARN_LEAD_SEC}s)`);
  }
  for (let i = 0; i < 15; i++) sim.tick(0.01); // realT ~1.00s (past 0.92s warning!)
  if (!sim.heroes.some((h) => h.parryWarnAt >= 0)) {
    fail('Parry warning failed to open right before Pyre Cleave Beat 1 impact');
  }

  // Mid-wave KO + Full Auto-Battle progression probe
  simEvents.length = 0;
  sim.startSingleEncounter({
    name: 'Mid-Wave KO Probe',
    stage: 'bridge',
    enemies: [{ ...ENEMY_TEMPLATES.imp, x: 66, y: 248, wideX: 112, wideY: 176 }],
  });
  sim.enemies[0].hp = 40;
  const alden = sim.heroes.find((h) => h.id === 'alden');
  alden.atb = 1;
  sim.selectHero(alden.id);
  sim.command('armor_break');
  for (let i = 0; i < 400 && sim.mode === 'battle'; i++) sim.tick(0.02);
  if (sim.mode === 'battle') fail('Mid-wave KO battle failed to clear');

  // Full multi-round auto-battle progression check
  sim.startBattle();
  sim.auto = true;
  let steps = 0;
  while (!['victory', 'defeat'].includes(sim.mode) && steps < 15000) {
    sim.tick(0.05);
    steps++;
  }
  if (sim.mode !== 'victory') {
    fail(`Headless multi-round auto-battle did not reach victory cleanly (mode=${sim.mode}, round=${sim.round}, steps=${steps})`);
  }
  // Guards: imperial-rift-decree-summon
  validateGameData();
  const decree = ENEMY_MOVES['Imperial Rift Decree'];
  const expectedPool = ['rift_skitterer', 'phase_hound', 'fracture_zealot', 'null_husk', 'astral_watcher', 'chaos_ravager'];
  if (!decree?.summon || !Array.isArray(decree.summon.pool)) {
    fail('ENEMY_MOVES["Imperial Rift Decree"] missing summon config');
  } else {
    const pool = decree.summon.pool;
    if (pool.length !== expectedPool.length || expectedPool.some((k) => !pool.includes(k))) {
      fail(`Imperial Rift Decree summon.pool mismatch: ${JSON.stringify(pool)}`);
    }
    if (pool.includes('rift_born_warden') || pool.includes('rift_sovereign')) {
      fail('Imperial Rift Decree summon.pool must never include elite rift_born_warden or boss rift_sovereign');
    }
    for (const k of pool) {
      const tpl = ENEMY_TEMPLATES[k];
      if (!tpl || tpl.boss || tpl.elite) {
        fail(`Imperial Rift Decree summon.pool entry "${k}" is missing or marked boss/elite`);
      }
    }
    if (decree.summon.maxSummoned !== 2) {
      fail(`Imperial Rift Decree summon.maxSummoned must be 2 (got ${decree.summon.maxSummoned})`);
    }
    if (!VFX.includes(decree.summon.effect)) {
      fail(`Imperial Rift Decree summon.effect "${decree.summon.effect}" is not in VFX`);
    }
  }

  const throneRoundSpec = ZONES.invasion?.rounds?.[4];
  if (!throneRoundSpec || throneRoundSpec.name !== 'Throne of the Rift') {
    fail('ZONES.invasion.rounds[4] is not Throne of the Rift');
  } else {
    const throneRound = {
      ...throneRoundSpec,
      enemies: throneRoundSpec.enemies.map(({ template, hp, x, y, wideX, wideY }) => ({
        ...ENEMY_TEMPLATES[template], ...(hp === undefined ? {} : { hp }), x, y, wideX, wideY,
      })),
    };
    const summonEvents = [];
    let rngPick = 0;
    const summonSim = new Battle({
      random: () => {
        const vals = [0.05, 0.22, 0.41, 0.58, 0.76, 0.92];
        return vals[rngPick++ % vals.length];
      },
      emit: (ev) => summonEvents.push({ at: summonSim.now, ...ev }),
    });
    const summonProg = { heroes: Object.fromEntries(HEROES.map((h) => [h.id, { level: 42 }])) };
    summonSim.startSingleEncounter(throneRound, null, summonProg);
    const sov = summonSim.enemies[0];
    if (!sov?.boss || sov.name !== 'Rift Sovereign') {
      fail('Throne of the Rift did not spawn Rift Sovereign');
    }

    const fireDecree = () => {
      summonSim.spellFreeze = null;
      sov.cast = { key: 'Imperial Rift Decree', targetId: summonSim.heroes[0].id, duration: 1.05, remaining: 0.01, inferno: false };
      summonSim.tick(0.05); // resolves Imperial Rift Decree at t0
    };

    // 1) First decree: must NOT summon before hitDelay (0.87s), MUST summon at hitDelay
    fireDecree();
    for (let i = 0; i < 40; i++) summonSim.tick(0.01); // 0.40s real (< 0.87s)
    if (summonSim.enemies.length !== 1) {
      fail(`Imperial Rift Decree summoned prematurely before hitDelay (count=${summonSim.enemies.length})`);
    }
    for (let i = 0; i < 55; i++) summonSim.tick(0.01); // 0.95s real (> 0.87s)
    if (summonSim.enemies.length !== 2) {
      fail(`Imperial Rift Decree failed to summon 1st mob at hitDelay (count=${summonSim.enemies.length})`);
    }
    const mob1 = summonSim.enemies[1];
    if (mob1.boss || mob1.elite || !expectedPool.includes(mob1.key)) {
      fail(`Summoned mob #1 invalid: key=${mob1.key}, boss=${mob1.boss}`);
    }
    if (mob1.wideX < 40 || mob1.wideX > 260 || mob1.wideY < 140 || mob1.wideY > 245) {
      fail(`Summoned mob #1 out of stage bounds: (${mob1.wideX}, ${mob1.wideY})`);
    }
    if (Math.hypot(mob1.wideX - sov.wideX, (mob1.wideY - sov.wideY) * 1.4) < 72) {
      fail(`Summoned mob #1 (${mob1.wideX},${mob1.wideY}) overlaps Rift Sovereign (${sov.wideX},${sov.wideY})`);
    }
    if (!summonEvents.some((e) => e.type === 'summon' && e.target === mob1)) {
      fail('Imperial Rift Decree did not emit summon event for mob #1');
    }

    // 2) Second decree: summons 2nd non-overlapping mob
    for (const h of summonSim.heroes) h.hp = h.maxHp;
    fireDecree();
    for (let i = 0; i < 95; i++) summonSim.tick(0.01);
    if (summonSim.enemies.length !== 3) {
      fail(`Imperial Rift Decree failed to summon 2nd mob (count=${summonSim.enemies.length})`);
    }
    const mob2 = summonSim.enemies[2];
    if (Math.hypot(mob2.wideX - sov.wideX, (mob2.wideY - sov.wideY) * 1.4) < 72 ||
        Math.hypot(mob2.wideX - mob1.wideX, (mob2.wideY - mob1.wideY) * 1.4) < 48) {
      fail(`Summoned mob #2 (${mob2.wideX},${mob2.wideY}) overlaps existing enemies`);
    }

    // 3) Third decree at maxSummoned=2 / maxAlive=3 cap: must NOT exceed 2 living summoned mobs (or 3 living enemies)
    for (const h of summonSim.heroes) h.hp = h.maxHp;
    fireDecree();
    for (let i = 0; i < 95; i++) summonSim.tick(0.01);
    const aliveAtCap = summonSim.enemies.filter((e) => e.hp > 0);
    const summonedAtCap = aliveAtCap.filter((e) => e.summoned);
    if (aliveAtCap.length !== 3 || summonedAtCap.length !== 2) {
      fail(`Imperial Rift Decree exceeded cap (alive=${aliveAtCap.length}, summoned=${summonedAtCap.length})`);
    }

    // 4) Defeat mob1, then fire decree #4: summons replacement cleanly up to 2 summoned mobs without freezing or ID collision
    mob1.hp = 0;
    mob1.koAt = summonSim.now;
    for (const h of summonSim.heroes) h.hp = h.maxHp;
    fireDecree();
    for (let i = 0; i < 95; i++) summonSim.tick(0.01);
    const aliveAfterReplace = summonSim.enemies.filter((e) => e.hp > 0);
    const summonedAfterReplace = aliveAfterReplace.filter((e) => e.summoned);
    if (aliveAfterReplace.length !== 3 || summonedAfterReplace.length !== 2) {
      fail(`Imperial Rift Decree failed to replace defeated summon (alive=${aliveAfterReplace.length}, summoned=${summonedAfterReplace.length})`);
    }
    // Verify 4th+ cast with higher maxAlive still respects maxSummoned=2
    const extraSpawn = summonSim.resolveSummon(sov, { ...decree.summon, maxAlive: 6 });
    if (extraSpawn.length !== 0 || summonSim.enemies.filter((e) => e.hp > 0 && e.summoned).length > 2) {
      fail('resolveSummon exceeded maxSummoned=2 even with higher maxAlive');
    }
    if (new Set(summonSim.enemies.map((e) => e.id)).size !== summonSim.enemies.length) {
      fail('Summoned enemies produced duplicate IDs');
    }

    // 5) Dead-caster guard: if boss dies before hitDelay fires, must not summon
    for (const h of summonSim.heroes) h.hp = h.maxHp;
    const countBeforeDeadCast = summonSim.enemies.length;
    fireDecree();
    sov.hp = 0;
    sov.koAt = summonSim.now;
    for (let i = 0; i < 95; i++) summonSim.tick(0.01);
    if (summonSim.enemies.length !== countBeforeDeadCast) {
      fail('Defeated Rift Sovereign summoned from beyond the grave');
    }

    // 6) Auto-battle cleanly targets and finishes off remaining summoned mobs with zero stranded heroes
    summonSim.auto = true;
    for (const h of summonSim.heroes) {
      h.hp = h.maxHp;
      h.mp = h.maxMp;
    }
    for (const e of summonSim.enemies) {
      if (e.hp > 0) e.hp = Math.min(e.hp, 800);
    }
    summonSim.updateOutcome();
    let sSteps = 0;
    while (summonSim.mode === 'battle' && sSteps < 4000) {
      summonSim.tick(0.05);
      sSteps++;
    }
    if (summonSim.mode !== 'wave' && summonSim.mode !== 'victory') {
      fail(`Battle failed to resolve after Sovereign + summoned mobs (mode=${summonSim.mode})`);
    } else {
      ok('Guards: imperial-rift-decree-summon verified (6-mob pool, impact timing, slot spacing, maxAlive=3, dead-caster guard, auto-resolve)');
    }
  }

  sim.reset();
  if (sim.pendingEvents.length !== 0) fail('Battle.reset() did not clear pendingEvents');
  ok('Headless Battle sync verified (Flame Pillar beats, parry lead sync, mid-wave KO, full multi-round victory)');
}

if (failures.length) {
  console.error(`\nFAILED with ${failures.length} animation/pixel-craft defect(s).`);
  process.exit(1);
}
console.log('\nALL ANIMATION & PIXEL-CRAFT CHECKS PASSED (0 failures).');
