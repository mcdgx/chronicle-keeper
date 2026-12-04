#!/usr/bin/env node
/**
 * Modular Live 240fps pixelfx Bundler for Chronicle Keeper.
 * Reads verified pixelfx core + skill modules from E:\t3\tools\pixelfx\src\
 * and generates zero-dependency ES module src/pixelfx-live.js (also packable by pack-single-file.mjs).
 *
 * Adding a new live effect is a single entry in EFFECT_SPECS below.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PIXELFX_SRC = 'E:\\t3\\tools\\pixelfx\\src';
const CORE_DIR = join(PIXELFX_SRC, 'core');
const FX_DIR = join(PIXELFX_SRC, 'fx');
const OUT_FILE = resolve(ROOT, 'src', 'pixelfx-live.js');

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

const HELPER_LIBS = [
  {
    name: 'IMPACTS_LIB',
    file: 'impacts/_lib.js',
    exports: ['SOOT', 'OUTLINE', 'stone', 'spikes', 'star', 'brokenRing', 'makeCracks'],
  },
  {
    name: 'ANCIENT_HITS_LIB',
    file: 'skills/_ancient-hits.js',
    deps: { IMPACTS_LIB: ['spikes', 'star'] },
    exports: ['makeAncientHit'],
  },
  {
    name: 'FIRE_HITS_LIB',
    file: 'skills/_fire-hits.js',
    exports: ['FIRE_HIT_PAL', 'makeFireHitEffect'],
  },
  {
    name: 'BATTLE_MARGIN_LIB',
    custom: () => {
      const src = readFileSync(join(FX_DIR, 'skills/blossom-canopy.js'), 'utf8');
      const m = src.match(/const marginPainters[\s\S]*?export function battleMargin[\s\S]*?\n\}/);
      if (!m) throw new Error('Could not extract battleMargin from blossom-canopy.js');
      return stripModule(m[0]);
    },
    exports: ['battleMargin'],
  },
];

// Registry of live 240fps effects bundled into src/pixelfx-live.js.
// Adding any of the remaining effects is 1 line here!
const EFFECT_SPECS = [
  { id: 'ancient-magic', file: 'skills/ancient-magic.js', deps: { BATTLE_MARGIN_LIB: ['battleMargin'] }, layers: ['back', 'front'], splitBloom: false },
  { id: 'hit-ancient-1', file: 'skills/hit-ancient-1.js', deps: { ANCIENT_HITS_LIB: ['makeAncientHit'] }, splitBloom: false },
  { id: 'hit-ancient-2', file: 'skills/hit-ancient-2.js', deps: { ANCIENT_HITS_LIB: ['makeAncientHit'] }, splitBloom: false },
  { id: 'hit-ancient-3', file: 'skills/hit-ancient-3.js', deps: { ANCIENT_HITS_LIB: ['makeAncientHit'] }, splitBloom: false },
  { id: 'flame-pillar', file: 'skills/flame-pillar.js', splitBloom: true },
  { id: 'hit-fire-1', file: 'skills/hit-fire-1.js', deps: { FIRE_HITS_LIB: ['makeFireHitEffect'] }, splitBloom: true },
  { id: 'hit-fire-2', file: 'skills/hit-fire-2.js', deps: { FIRE_HITS_LIB: ['makeFireHitEffect'] }, splitBloom: true },
  { id: 'hit-fire-3', file: 'skills/hit-fire-3.js', deps: { FIRE_HITS_LIB: ['makeFireHitEffect'] }, splitBloom: true },
  { id: 'sword-slash', file: 'skills/sword-slash.js', splitBloom: true },
  { id: 'double-slash', file: 'skills/double-slash.js', splitBloom: true },
];

function stripModule(code) {
  return code
    .replace(/^\s*import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, '')
    .replace(/^\s*export\s+\{[^}]*\}(?:\s*from\s+["'][^"']+["'])?;?\s*$/gm, '')
    .replace(/^\s*export\s+\*\s+from\s+["'][^"']+["'];?\s*$/gm, '')
    .replace(/^\s*export\s+(?=(?:const|let|var|function|class)\b)/gm, '');
}

function depPrelude(deps) {
  if (!deps) return '';
  return Object.entries(deps)
    .map(([lib, syms]) => `    const { ${syms.join(', ')} } = ${lib};`)
    .join('\n');
}

function toVarId(id) {
  return 'MOD_' + id.replace(/[^a-z0-9]+/gi, '_').toUpperCase();
}

const coreBundle = CORE_FILES.map((file) => {
  let src = stripModule(readFileSync(join(CORE_DIR, file), 'utf8'));
  if (file === 'particles.js') src = src.replace(/\bclass Particles\b/g, 'class SimpleParticles');
  return `  // === core/${file} ===\n` + src;
}).join('\n\n');

const libBlocks = HELPER_LIBS.map((lib) => {
  const body = lib.custom ? lib.custom() : stripModule(readFileSync(join(FX_DIR, lib.file), 'utf8'));
  const prelude = depPrelude(lib.deps);
  return `  const ${lib.name} = (() => {
${prelude}
${body}
    return { ${lib.exports.join(', ')} };
  })();`;
}).join('\n\n');

const metaEntries = {};
const modBlocks = [];
const modMapEntries = [];
const exportedMods = [];

for (const spec of EFFECT_SPECS) {
  const fullPath = join(FX_DIR, spec.file);
  const loaded = await import(pathToFileURL(fullPath).href);
  const meta = loaded.meta ?? {};
  const w = meta.size?.[0] ?? 128;
  const h = meta.size?.[1] ?? 128;
  const pivot = meta.origin ?? [Math.floor(w / 2), Math.floor(h / 2)];
  const durationMs = Math.round((meta.duration ?? 1) * 1000);
  const hasCreate = typeof loaded.create === 'function';
  const hasDraw = typeof loaded.draw === 'function';
  const hasDrawBack = typeof loaded.drawBack === 'function';

  const varName = toVarId(spec.id);
  exportedMods.push(varName);
  modMapEntries.push(`  '${spec.id}': PIXELFX.${varName},`);

  const rawSrc = readFileSync(fullPath, 'utf8');
  let body = stripModule(rawSrc)
    .replace(/^\s*export\s+const\s+\{\s*meta\s*,\s*create\s*\}\s*=/gm, 'const { meta, create } =')
    .replace(/^\s*export\s+const\s+\{\s*meta\s*,\s*draw\s*\}\s*=/gm, 'const { meta, draw } =');
  const prelude = depPrelude(spec.deps);
  const retFields = ['meta', ...(hasCreate ? ['create'] : []), ...(hasDraw ? ['draw'] : []), ...(hasDrawBack ? ['drawBack'] : [])];

  modBlocks.push(`  const ${varName} = (() => {
${prelude}
${body}
    return { ${retFields.join(', ')} };
  })();`);

  if (spec.layers?.length) {
    for (const layer of spec.layers) {
      metaEntries[`${spec.id}-${layer}`] = {
        w, h, pivot, durationMs, layer, baseName: spec.id,
        ...(spec.splitBloom ? { splitBloom: true } : {}),
        stateless: !hasCreate,
      };
    }
  } else {
    metaEntries[spec.id] = {
      w, h, pivot, durationMs, layer: 'front', baseName: spec.id,
      ...(spec.splitBloom ? { splitBloom: true } : {}),
      stateless: !hasCreate,
    };
  }
}

const out = `// Chronicle Keeper — Zero-Dependency LIVE 240fps pixelfx Runtime
// Auto-generated by tools/build-pixelfx-live.mjs from verified pixelfx sources.
// Effects: ${EFFECT_SPECS.map((s) => s.id).join(', ')}

const PIXELFX = (() => {
  const stockActor = () => null;
  const BACKDROPS = ['dark', 'light', 'clear'];

${coreBundle}

${libBlocks}

${modBlocks.join('\n\n')}

  return {
    createFrame,
    clearFrame,
    createFx,
    painterFor,
${exportedMods.map((n) => `    ${n},`).join('\n')}
  };
})();

export const LIVE_PIXELFX_META = ${JSON.stringify(metaEntries, null, 2)};

export function isLivePixelfx(name) {
  return Object.hasOwn(LIVE_PIXELFX_META, name);
}

const MOD_BY_BASE = {
${modMapEntries.join('\n')}
};

const simCache = new Map();
const surfaceCache = new Map();
const MAX_SIM_CACHE = 32;
const MAX_SURFACE_CACHE = 36;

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

// Single-pass zero-alloc composite (color + light -> compU32) + premul light split (lightU32) for 3-band bloom pyramid.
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

function resolveSeed(mod, seed) {
  const defaultSeed = mod.meta?.options?.seed ?? 1;
  return seed === 1 ? defaultSeed : (defaultSeed + seed * 131);
}

function getOrAdvanceSim(baseName, pivot, seed, targetT) {
  const key = baseName + ':' + seed;
  let entry = simCache.get(key);
  if (!entry || targetT < entry.t - 1e-5) {
    if (!entry && simCache.size >= MAX_SIM_CACHE) {
      const oldest = simCache.keys().next().value;
      simCache.delete(oldest);
    }
    const mod = MOD_BY_BASE[baseName];
    const fx = PIXELFX.createFx(mod, { x: pivot[0], y: pivot[1], seed: resolveSeed(mod, seed) });
    fx.update(0);
    entry = { fx, t: 0 };
    simCache.set(key, entry);
  }
  const delta = targetT - entry.t;
  if (delta > 0) {
    if (delta <= 0.020) {
      entry.fx.update(delta);
    } else {
      const steps = Math.ceil(delta * 240);
      const stepDt = delta / steps;
      for (let i = 0; i < steps; i++) entry.fx.update(stepDt);
    }
    entry.t = targetT;
  }
  return entry.fx;
}

function getSurface(name, seed, w, h, needSplit) {
  const key = name + ':' + seed;
  let surf = surfaceCache.get(key);
  if (!surf) {
    if (surfaceCache.size >= MAX_SURFACE_CACHE) {
      const oldest = surfaceCache.keys().next().value;
      surfaceCache.delete(oldest);
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(w, h);
    const u32 = new Uint32Array(img.data.buffer);
    const frame = PIXELFX.createFrame(w, h);
    surf = {
      canvas, ctx, img, u32, frame,
      renderedT: -1,
      lightCanvas: null, lightCtx: null, lightImg: null, lightU32: null,
      splitRenderedT: -1,
    };
    surfaceCache.set(key, surf);
  }
  if (needSplit && !surf.lightCanvas) {
    const lc = document.createElement('canvas');
    lc.width = w;
    lc.height = h;
    const lctx = lc.getContext('2d');
    const limg = lctx.createImageData(w, h);
    surf.lightCanvas = lc;
    surf.lightCtx = lctx;
    surf.lightImg = limg;
    surf.lightU32 = new Uint32Array(limg.data.buffer);
  }
  return surf;
}

function drawFrameToSurface(meta, surf, targetT, seed) {
  PIXELFX.clearFrame(surf.frame);
  if (meta.stateless) {
    const mod = MOD_BY_BASE[meta.baseName];
    const p = PIXELFX.painterFor(surf.frame);
    p.place(meta.pivot[0], meta.pivot[1], false, 0);
    const fxSeed = resolveSeed(mod, seed);
    if (meta.layer === 'back' && mod.drawBack) mod.drawBack(p, targetT, { ...(mod.meta?.options ?? {}), seed: fxSeed });
    else mod.draw(p, targetT, { ...(mod.meta?.options ?? {}), seed: fxSeed });
  } else {
    const fx = getOrAdvanceSim(meta.baseName, meta.pivot, seed, targetT);
    if (meta.baseName === 'ancient-magic') {
      fx.draw(surf.frame, meta.layer);
    } else {
      fx.draw(surf.frame);
    }
  }
}

export function renderLivePixelfxCanvas(name, elapsedSec, seed = 1) {
  const meta = LIVE_PIXELFX_META[name];
  if (!meta) return null;
  const targetT = Math.max(0, Math.min(meta.durationMs / 1000, elapsedSec));
  const surf = getSurface(name, seed, meta.w, meta.h, false);
  if (surf.renderedT !== targetT) {
    drawFrameToSurface(meta, surf, targetT, seed);
    compositeFrameFast(surf.frame, surf.u32);
    surf.ctx.putImageData(surf.img, 0, 0);
    surf.renderedT = targetT;
  }
  return { canvas: surf.canvas, pivot: meta.pivot, w: meta.w, h: meta.h };
}

export function renderLivePixelfxSplit(name, elapsedSec, seed = 1) {
  const meta = LIVE_PIXELFX_META[name];
  if (!meta) return null;
  const targetT = Math.max(0, Math.min(meta.durationMs / 1000, elapsedSec));
  const surf = getSurface(name, seed, meta.w, meta.h, true);
  if (surf.splitRenderedT !== targetT) {
    drawFrameToSurface(meta, surf, targetT, seed);
    compositeAndSplitFast(surf.frame, surf.u32, surf.lightU32);
    surf.ctx.putImageData(surf.img, 0, 0);
    surf.lightCtx.putImageData(surf.lightImg, 0, 0);
    surf.splitRenderedT = targetT;
    surf.renderedT = targetT;
  }
  return {
    canvas: surf.canvas,
    lightCanvas: surf.lightCanvas,
    pivot: meta.pivot,
    w: meta.w,
    h: meta.h,
  };
}
`;

writeFileSync(OUT_FILE, out, 'utf8');
console.log(`Generated ${OUT_FILE} (${(Buffer.byteLength(out, 'utf8') / 1024).toFixed(1)} KB, ${Object.keys(metaEntries).length} live entries)`);
