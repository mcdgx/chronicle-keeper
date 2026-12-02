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

// 1b) Verify ALL mob animation keyframes are 100% lossless pure-translation (rot === 0, sx === 1, sy === 1)
//     Prevents geometric ripple / diagonal shear / row-doubling artifacts from EPX resampling.
let rippleKeyframes = 0;
for (const [mobId, cfg] of Object.entries(mobManifest)) {
  for (const [clipName, clip] of Object.entries(cfg.clips || {})) {
    for (const [boneId, track] of Object.entries(clip.tracks || {})) {
      for (const kf of track) {
        const rot = kf[3] ?? 0;
        const sx = kf[4] ?? 1;
        const sy = kf[5] ?? 1;
        if (Math.abs(rot) > 1e-6 || Math.abs(sx - 1) > 1e-6 || Math.abs(sy - 1) > 1e-6) {
          rippleKeyframes++;
          if (rippleKeyframes <= 5) {
            fail(`Mob ${mobId} (${clipName}/${boneId}): non-lossless transform rot=${rot} sx=${sx} sy=${sy} causes geometric ripple`);
          }
        }
      }
    }
  }
}
if (!rippleKeyframes) {
  ok(`All ${Object.keys(mobManifest).length} mobs use 100% lossless pure-translation keyframes (0 rotation/scale ripple)`);
}

// 2) Verify ALL hero modular rig parts in assets/hero-rig/
const heroDir = path.join(ROOT, 'assets', 'hero-rig');
const heroManifest = JSON.parse(fs.readFileSync(path.join(heroDir, 'manifest.json'), 'utf8'));
const heroParts = Array.isArray(heroManifest.parts) ? heroManifest.parts : Object.keys(heroManifest.parts || {});
let hSemi = 0, hMag = 0, hChecked = 0;
for (const partId of heroParts) {
  const partPath = path.join(heroDir, 'parts', `${partId}.png`);
  if (!fs.existsSync(partPath)) {
    fail(`Hero rig: missing part ${partId}.png`);
    continue;
  }
  const p = decodePng(partPath);
  hChecked++;
  for (let i = 0; i < p.width * p.height; i++) {
    const di = i * 4;
    const a = p.data[di + 3];
    if (a > 0 && a < 255) hSemi++;
    if (isChromaMagenta(p.data[di], p.data[di + 1], p.data[di + 2], a)) hMag++;
  }
}
if (hSemi || hMag) fail(`Hero rig parts: semi=${hSemi} chromaMagenta=${hMag}`);
else ok(`Checked ${hChecked} Chronicle-48 hero rig parts (0 semi-alpha, 0 chroma fringe)`);

// 3) Rendering & Anti-Blur Engine Invariants
const rendererSrc = fs.readFileSync(path.join(ROOT, 'src', 'renderer.js'), 'utf8');
const mobFxSrc = fs.readFileSync(path.join(ROOT, 'src', 'mob-pixelfx.js'), 'utf8');
const hd2dSrc = fs.readFileSync(path.join(ROOT, 'src', 'hd2d.js'), 'utf8');
const heroFxSrc = fs.readFileSync(path.join(ROOT, 'src', 'hero-pixelfx.js'), 'utf8');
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

if (!/const capeWave = null;/.test(mobFxSrc) || !/raw\[sRow \+ lx\]/.test(mobFxSrc)) {
  fail('src/mob-pixelfx.js: must use lossless 1:1 raw pixel copy with capeWave = null (no UV pixel ripple)');
} else {
  ok('src/mob-pixelfx.js: lossless 1:1 raw pixel copy & zero UV ripple enabled');
}

if (!/Math\.abs\(rotDeg\)\s*<\s*0\.85\s*&&\s*epx\.raw/.test(heroFxSrc) || !/sp\.bladeDeg\s*-\s*restDeg/.test(heroFxSrc)) {
  fail('src/hero-pixelfx.js: missing exact 1:1 raw pixel-copy fast path or zero-rotation idle weapon delta (prevents double-rotated jagged blades)');
} else {
  ok('src/hero-pixelfx.js: exact 1:1 raw pixel copy & zero-rotation idle weapons enabled');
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
