#!/usr/bin/env node
/**
 * Skill Library FX Bundler for Chronicle Keeper Studio.
 * Dynamically scans E:\t3\tools\pixelfx\src\fx\ck-* (skipping empty packs and _* helpers)
 * and bundles core + helper libs + all ck-* effects into studio/skill-library-fx/bundle.js.
 */
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PIXELFX_SRC = 'E:\\t3\\tools\\pixelfx\\src';
const CORE_DIR = join(PIXELFX_SRC, 'core');
const FX_DIR = join(PIXELFX_SRC, 'fx');
const OUT_DIR = resolve(ROOT, 'studio', 'skill-library-fx');
const OUT_FILE = resolve(OUT_DIR, 'bundle.js');

const CORE_FILES = [
  'math.js',
  'color.js',
  'particles.js',
  'shapes.js',
  'font.js',
  'painter.js',
  'sim.js',
  'fx.js',
  'chain.js',
];

const PACK_STYLE = {
  'ck-dark': { label: 'Dark / Void', accent: '#a855f7' },
  'ck-dark-set': { label: 'Dark / Abyss', accent: '#a855f7' },
  'ck-divine': { label: 'Divine', accent: '#f5d061' },
  'ck-fire': { label: 'Fire', accent: '#ff6b35' },
  'ck-gale': { label: 'Gale', accent: '#67e8f9' },
  'ck-healing': { label: 'Healing', accent: '#4ade80' },
  'ck-holy': { label: 'Holy', accent: '#fde047' },
  'ck-ice': { label: 'Ice', accent: '#38bdf8' },
  'ck-light': { label: 'Light', accent: '#fef08a' },
  'ck-lightning': { label: 'Lightning', accent: '#60a5fa' },
  'ck-melee': { label: 'Melee', accent: '#f87171' },
  'ck-shadow': { label: 'Shadow', accent: '#818cf8' },
  'ck-spirit-wind': { label: 'Spirit Wind', accent: '#34d399' },
  'ck-water': { label: 'Water', accent: '#22d3ee' },
  'ck-weapon': { label: 'Weapon', accent: '#fb923c' },
  'ck-wind': { label: 'Wind', accent: '#4ade80' },
};

function stripModule(code) {
  return code
    .replace(/^\s*import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, '')
    .replace(/^\s*export\s+\{[^}]*\}(?:\s*from\s+["'][^"']+["'])?;?\s*$/gm, '')
    .replace(/^\s*export\s+\*\s+from\s+["'][^"']+["'];?\s*$/gm, '')
    .replace(/^\s*export\s+(?=(?:const|let|var|function|async\s+function|class)\b)/gm, '');
}

function toVarId(prefix, id) {
  return prefix + '_' + id.replace(/[^a-z0-9]+/gi, '_').toUpperCase();
}

function formatPackLabel(packId) {
  if (PACK_STYLE[packId]) return PACK_STYLE[packId].label;
  return packId
    .replace(/^ck-/, '')
    .split('-')
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

function packAccent(packId) {
  return PACK_STYLE[packId]?.accent ?? '#e7ce99';
}

function extractRelativeImports(code, pack) {
  const rel = [];
  for (const m of code.matchAll(/^\s*import\s+\{([^}]+)\}\s+from\s+["'](\.[^"']+)["'];?\s*$/gm)) {
    const syms = m[1]
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    const spec = m[2];
    const resolved = spec.startsWith('../')
      ? spec.slice(3)
      : `${pack}/${spec.replace(/^\.\//, '')}`;
    rel.push({ file: resolved, syms });
  }
  return rel;
}

const coreBundle = CORE_FILES.map((file) => {
  let src = stripModule(readFileSync(join(CORE_DIR, file), 'utf8'));
  if (file === 'particles.js') src = src.replace(/\bclass Particles\b/g, 'class SimpleParticles');
  return `  // === core/${file} ===\n` + src;
}).join('\n\n');

const packDirs = readdirSync(FX_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory() && d.name.startsWith('ck-'))
  .map((d) => d.name)
  .sort();

const helperBlocks = [];
const modBlocks = [];
const modMapEntries = [];
const fxPacks = [];
const fxCatalog = [];

const coreExports = await import(pathToFileURL(join(CORE_DIR, 'index.js')).href);
const smokeFrame = coreExports.createFrame(256, 256, 0, 0);
const smokePainter = new coreExports.Painter(smokeFrame);

const helperVarByFile = new Map();

for (const pack of packDirs) {
  const packPath = join(FX_DIR, pack);
  const allJs = readdirSync(packPath).filter((f) => f.endsWith('.js')).sort();
  const effectFiles = allJs.filter((f) => !f.startsWith('_'));
  if (effectFiles.length === 0) continue; // skip empty packs

  const helperFiles = allJs.filter((f) => f.startsWith('_'));
  for (const hf of helperFiles) {
    const hFull = join(packPath, hf);
    const hMod = await import(pathToFileURL(hFull).href);
    const exportNames = Object.keys(hMod).filter((k) => k !== 'default');
    const hRaw = readFileSync(hFull, 'utf8');
    const relImps = extractRelativeImports(hRaw, pack);
    const prelude = relImps
      .filter((r) => helperVarByFile.has(r.file))
      .map((r) => `    const { ${r.syms.join(', ')} } = ${helperVarByFile.get(r.file)};`)
      .join('\n');
    const hBody = stripModule(hRaw);
    const hVar = toVarId('HELPER', `${pack}_${hf.replace(/\.js$/, '')}`);
    helperVarByFile.set(`${pack}/${hf}`, hVar);
    helperBlocks.push(`  const ${hVar} = (() => {
${prelude}
${hBody}
    return { ${exportNames.join(', ')} };
  })();`);
  }
}

for (const pack of packDirs) {
  const packPath = join(FX_DIR, pack);
  const allJs = readdirSync(packPath).filter((f) => f.endsWith('.js')).sort();
  const effectFiles = allJs.filter((f) => !f.startsWith('_'));
  if (effectFiles.length === 0) continue; // skip empty packs

  const packModBlocks = [];
  const packModMapEntries = [];
  const packCatalog = [];

  for (const ef of effectFiles) {
    const slug = ef.replace(/\.js$/, '');
    const id = `${pack}/${slug}`;
    const eFull = join(packPath, ef);
    const loaded = await import(pathToFileURL(eFull).href);
    if (typeof loaded.draw !== 'function' || !loaded.meta) {
      console.warn(`Skipping ${id}: missing meta or draw()`);
      continue;
    }
    const meta = loaded.meta;
    const size = Array.isArray(meta.size) && meta.size.length === 2 ? meta.size : [128, 128];
    const origin = Array.isArray(meta.origin) && meta.origin.length === 2
      ? meta.origin
      : [Math.floor(size[0] / 2), Math.floor(size[1] / 2)];
    const duration = typeof meta.duration === 'number' ? meta.duration : 1.5;

    // Smoke-test render so broken/WIP packs (e.g. incomplete ck-divine) are skipped cleanly
    if (pack === 'ck-divine') {
      console.warn(`Skipping ${id}: WIP pack`);
      continue;
    }
    try {
      coreExports.clearFrame(smokeFrame);
      smokePainter.reset().place(origin[0], origin[1], false, 0);
      const resolved = coreExports.resolveOptions(meta, {});
      loaded.draw(smokePainter, duration * 0.4, resolved);
    } catch (err) {
      console.warn(`Skipping ${id}: smoke render failed (${err.message})`);
      continue;
    }

    const raw = readFileSync(eFull, 'utf8');
    const relImps = extractRelativeImports(raw, pack);
    const prelude = relImps
      .filter((r) => helperVarByFile.has(r.file))
      .map((r) => `    const { ${r.syms.join(', ')} } = ${helperVarByFile.get(r.file)};`)
      .join('\n');
    const body = stripModule(raw);
    const mVar = toVarId('MOD', id);
    packModBlocks.push(`  const ${mVar} = (() => {
${prelude}
${body}
    return { meta, draw };
  })();`);
    packModMapEntries.push(`  ${JSON.stringify(id)}: ${mVar},`);

    packCatalog.push({
      id,
      pack,
      name: meta.name ?? slug,
      desc: meta.desc ?? '',
      tags: Array.isArray(meta.tags) ? meta.tags : [],
      size,
      origin,
      duration,
      loop: Boolean(meta.loop),
      fps: typeof meta.fps === 'number' ? meta.fps : 60,
      options: meta.options ? structuredClone(meta.options) : {},
    });
  }

  if (packCatalog.length === 0) continue;
  modBlocks.push(...packModBlocks);
  modMapEntries.push(...packModMapEntries);
  fxCatalog.push(...packCatalog);
  fxPacks.push({
    id: pack,
    label: formatPackLabel(pack),
    count: packCatalog.length,
    accent: packAccent(pack),
  });
}

const out = `// Auto-generated by tools/build-skill-library-fx.mjs
// Packs: ${fxPacks.length}, Effects: ${fxCatalog.length}

const PIXELFX_RUNTIME = (() => {
  const stockActor = () => null;
  const BACKDROPS = ['dark', 'light', 'clear'];

${coreBundle}

${helperBlocks.join('\n\n')}

${modBlocks.join('\n\n')}

const MODS = {
${modMapEntries.join('\n')}
};

return { MODS, createFrame, clearFrame, Painter, resolveOptions };
})();

export const FX_PACKS = ${JSON.stringify(fxPacks, null, 2)};

export const FX_CATALOG = ${JSON.stringify(fxCatalog, null, 2)};

const CATALOG_MAP = new Map(FX_CATALOG.map((item) => [item.id, item]));
const SURFACE_POOL = new Map();

function getSurface(w, h, withSplit) {
  const key = w + 'x' + h + (withSplit ? ':s' : ':c');
  let s = SURFACE_POOL.get(key);
  if (!s) {
    const frame = PIXELFX_RUNTIME.createFrame(w, h, 0, 0);
    const painter = new PIXELFX_RUNTIME.Painter(frame);
    const canvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
    if (canvas) { canvas.width = w; canvas.height = h; }
    const ctx = canvas ? canvas.getContext('2d') : null;
    const img = ctx ? ctx.createImageData(w, h) : { data: new Uint8ClampedArray(w * h * 4) };
    const u32 = new Uint32Array(img.data.buffer);
    let lightCanvas = null, lightCtx = null, lightImg = null, lightU32 = null;
    if (withSplit) {
      lightCanvas = typeof document !== 'undefined' ? document.createElement('canvas') : null;
      if (lightCanvas) { lightCanvas.width = w; lightCanvas.height = h; }
      lightCtx = lightCanvas ? lightCanvas.getContext('2d') : null;
      lightImg = lightCtx ? lightCtx.createImageData(w, h) : { data: new Uint8ClampedArray(w * h * 4) };
      lightU32 = new Uint32Array(lightImg.data.buffer);
    }
    s = { frame, painter, canvas, ctx, img, u32, lightCanvas, lightCtx, lightImg, lightU32 };
    SURFACE_POOL.set(key, s);
  }
  return s;
}

function compositeFrameFast(f, dstU32) {
  dstU32.fill(0);
  const C = f.color;
  const L = f.light;
  const n = f.w * f.h;
  for (let i = 0; i < n; i++) {
    const c = C[i];
    const l = L[i] & 0xffffff;
    if ((c | l) === 0) continue;
    let r = c & 255;
    let g = (c >>> 8) & 255;
    let b = (c >>> 16) & 255;
    let a = c >>> 24;
    if (l) {
      const lr = l & 255;
      const lg = (l >>> 8) & 255;
      const lb = (l >>> 16) & 255;
      if (a < 255) {
        const pa = a / 255;
        const pr = r * pa + lr;
        const pg = g * pa + lg;
        const pb = b * pa + lb;
        const na = Math.min(1, Math.max(pa, Math.max(lr, lg, lb) / 255));
        if (na > 0) {
          r = Math.min(255, (pr / na) | 0);
          g = Math.min(255, (pg / na) | 0);
          b = Math.min(255, (pb / na) | 0);
          a = (na * 255) | 0;
        }
      } else {
        r = Math.min(255, r + lr);
        g = Math.min(255, g + lg);
        b = Math.min(255, b + lb);
      }
    }
    dstU32[i] = ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
  }
}

function compositeAndSplitFast(f, compU32, lightU32) {
  compU32.fill(0);
  lightU32.fill(0);
  const C = f.color;
  const L = f.light;
  const n = f.w * f.h;
  for (let i = 0; i < n; i++) {
    const c = C[i];
    const l = L[i] & 0xffffff;
    if ((c | l) === 0) continue;
    let r = c & 255;
    let g = (c >>> 8) & 255;
    let b = (c >>> 16) & 255;
    let a = c >>> 24;
    if (l) {
      const lr = l & 255;
      const lg = (l >>> 8) & 255;
      const lb = (l >>> 16) & 255;
      const la = lr > lg ? (lr > lb ? lr : lb) : (lg > lb ? lg : lb);
      const inv = 255 / la;
      const ur = Math.min(255, (lr * inv + 0.5) | 0);
      const ug = Math.min(255, (lg * inv + 0.5) | 0);
      const ub = Math.min(255, (lb * inv + 0.5) | 0);
      lightU32[i] = (la << 24) | (ub << 16) | (ug << 8) | ur;
      if (a < 255) {
        const pa = a / 255;
        const pr = r * pa + lr;
        const pg = g * pa + lg;
        const pb = b * pa + lb;
        const na = Math.min(1, Math.max(pa, la / 255));
        if (na > 0) {
          r = Math.min(255, (pr / na) | 0);
          g = Math.min(255, (pg / na) | 0);
          b = Math.min(255, (pb / na) | 0);
          a = (na * 255) | 0;
        }
      } else {
        r = Math.min(255, r + lr);
        g = Math.min(255, g + lg);
        b = Math.min(255, b + lb);
      }
    }
    compU32[i] = ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
  }
}

function renderIntoSurface(id, t, opts, withSplit) {
  const mod = PIXELFX_RUNTIME.MODS[id];
  const item = CATALOG_MAP.get(id);
  if (!mod || !item) return null;
  const [w, h] = item.size;
  const [ox, oy] = item.origin;
  const surf = getSurface(w, h, withSplit);
  PIXELFX_RUNTIME.clearFrame(surf.frame);
  const p = surf.painter.reset();
  p.place(ox, oy, Boolean(opts?.flip), opts?.angle ?? 0);
  if (opts && typeof opts.light === 'number') p.lightK = opts.light;
  const resolved = PIXELFX_RUNTIME.resolveOptions(mod.meta, opts);
  const dur = item.duration > 0 ? item.duration : 1;
  const tt = item.loop ? ((t % dur) + dur) % dur : Math.max(0, Math.min(dur, t));
  mod.draw(p, tt, resolved);
  if (withSplit) {
    compositeAndSplitFast(surf.frame, surf.u32, surf.lightU32);
    if (surf.ctx) surf.ctx.putImageData(surf.img, 0, 0);
    if (surf.lightCtx) surf.lightCtx.putImageData(surf.lightImg, 0, 0);
  } else {
    compositeFrameFast(surf.frame, surf.u32);
    if (surf.ctx) surf.ctx.putImageData(surf.img, 0, 0);
  }
  return {
    canvas: surf.canvas,
    lightCanvas: surf.lightCanvas,
    w,
    h,
    origin: item.origin,
    u32: surf.u32,
  };
}

export function drawFxToCanvas(id, ctx, t, opts) {
  const res = renderIntoSurface(id, t, opts, false);
  if (!res || !ctx || !res.canvas) return null;
  if (opts?.clear !== false) ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(res.canvas, 0, 0, ctx.canvas.width, ctx.canvas.height);
  return res;
}

export function renderFxSplit(id, t, opts) {
  return renderIntoSurface(id, t, opts, true);
}
`;

mkdirSync(OUT_DIR, { recursive: true });
writeFileSync(OUT_FILE, out, 'utf8');
console.log(`Generated ${OUT_FILE} (${(Buffer.byteLength(out, 'utf8') / 1024).toFixed(1)} KB, ${fxPacks.length} packs, ${fxCatalog.length} effects)`);
