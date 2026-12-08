#!/usr/bin/env node
/**
 * Builds a 100% real-game, self-contained interactive HTML skill VFX preview
 * using the actual Chronicle Keeper Battle engine, Renderer, Hd2dStage,
 * live 240fps pixelfx, Chronicle-48 hero rig, rigged mobs, and 3D HD-2D stages.
 *
 * Usage:
 *   node tools/build-skill-preview.mjs --skills spark_jolt,chain_lightning,thundara,overcharge --out tmp/real-preview-test.html [--title "..."] [--stages sunlit_glade,citadel_of_ash] [--hero alden] [--mob cinder_hound]
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ABILITIES, ENEMY_TEMPLATES, HEROES } from '../src/data.js';

const ROOT = resolve(fileURLToPath(new URL('.', import.meta.url)), '..');

const STAGE_ALIASES = {
  sunlit_glade: { key: 'forest', assetId: 'woodlands', label: 'Sunlit Glade' },
  woodlands: { key: 'forest', assetId: 'woodlands', label: 'Sunlit Glade' },
  forest: { key: 'forest', assetId: 'woodlands', label: 'Sunlit Glade' },
  glade: { key: 'forest', assetId: 'woodlands', label: 'Sunlit Glade' },
  citadel_of_ash: { key: 'bridge', assetId: 'citadel_bridge', label: 'Citadel of Ash' },
  citadel_bridge: { key: 'bridge', assetId: 'citadel_bridge', label: 'Citadel of Ash' },
  citadel: { key: 'bridge', assetId: 'citadel_bridge', label: 'Citadel of Ash' },
  bridge: { key: 'bridge', assetId: 'citadel_bridge', label: 'Citadel of Ash' },
  citadel_sanctum: { key: 'sanctum', assetId: 'citadel_sanctum', label: 'Citadel Sanctum' },
  sanctum: { key: 'sanctum', assetId: 'citadel_sanctum', label: 'Citadel Sanctum' },
  mire: { key: 'mire', assetId: 'mire', label: 'Sunken Mire' },
  caverns: { key: 'caverns', assetId: 'caverns', label: 'Crystal Caverns' },
};

const STATUS_AURA_EFFECTS = {
  overcharge: 'buff-overcharge',
  shock: 'debuff-shock',
  burn: 'debuff-burn',
  frostbite: 'debuff-frostbite',
  armorBreak: 'debuff-armor-break',
  powerBreak: 'debuff-power-break',
  aegis: 'buff-aegis',
  haste: 'buff-haste',
  regen: 'buff-regen',
  valor: 'buff-valor',
  iceBarrier: 'buff-ice-barrier',
  slow: 'debuff-slow',
};

const STAGE_FX_BY_STAGE = {
  woodlands: ['stage-woodlands-lantern', 'stage-puddle-ripple'],
  citadel_bridge: ['stage-brazier-flame', 'stage-citadel-mist'],
  citadel_sanctum: ['stage-brazier-flame', 'stage-sanctum-embers'],
  mire: ['stage-citadel-mist', 'stage-puddle-ripple'],
  caverns: ['stage-citadel-mist'],
};

function parseArgs(argv) {
  const args = {
    skills: [],
    out: '',
    title: 'Chronicle Keeper — Real-Game Skill Preview',
    stages: ['sunlit_glade', 'citadel_of_ash'],
    hero: 'alden',
    mob: 'cinder_hound',
  };
  for (let i = 2; i < argv.length; i++) {
    const flag = argv[i];
    const next = argv[i + 1];
    if (flag === '--skills' && next) {
      args.skills = next.split(',').map((s) => s.trim()).filter(Boolean);
      i++;
    } else if (flag === '--out' && next) {
      args.out = next.trim();
      i++;
    } else if (flag === '--title' && next) {
      args.title = next.trim();
      i++;
    } else if (flag === '--stages' && next) {
      args.stages = next.split(',').map((s) => s.trim()).filter(Boolean);
      i++;
    } else if (flag === '--hero' && next) {
      args.hero = next.trim();
      i++;
    } else if (flag === '--mob' && next) {
      args.mob = next.trim();
      i++;
    } else if (flag === '--help' || flag === '-h') {
      console.log('Usage: node tools/build-skill-preview.mjs --skills <id1,id2,...> --out <path.html> [--title "..."] [--stages sunlit_glade,citadel_of_ash] [--hero alden] [--mob cinder_hound]');
      process.exit(0);
    }
  }
  if (!args.skills.length) throw new Error('Missing required --skills <id1,id2,...>');
  if (!args.out) throw new Error('Missing required --out <path.html>');
  return args;
}

function toDataUri(filePath) {
  const ext = extname(filePath).toLowerCase();
  const mime = ext === '.svg' ? 'image/svg+xml'
    : (ext === '.jpg' || ext === '.jpeg') ? 'image/jpeg'
      : ext === '.webp' ? 'image/webp'
        : 'image/png';
  return `data:${mime};base64,${readFileSync(filePath).toString('base64')}`;
}

function collectDir(relDir, ext) {
  const dir = join(ROOT, relDir);
  const out = {};
  if (!existsSync(dir)) return out;
  for (const file of readdirSync(dir)) {
    if (!file.endsWith(ext)) continue;
    const key = file.slice(0, -ext.length);
    out[key] = ext === '.json'
      ? JSON.parse(readFileSync(join(dir, file), 'utf8'))
      : toDataUri(join(dir, file));
  }
  return out;
}

function stripModuleSyntax(source) {
  return source
    .replace(/^import\s+[\s\S]*?from\s+['"][^'"]+['"];\s*$/gm, '')
    .replace(/^export\s+(?=(?:async\s+)?(?:function|const|let|var|class)\b)/gm, '');
}

function resolveStages(stageInputs) {
  const seen = new Set();
  const resolved = [];
  for (const raw of stageInputs) {
    const norm = raw.toLowerCase().replace(/\s+/g, '_');
    const info = STAGE_ALIASES[norm];
    if (!info) throw new Error(`Unknown stage "${raw}". Valid stages: ${Object.keys(STAGE_ALIASES).join(', ')}`);
    if (!seen.has(info.assetId)) {
      seen.add(info.assetId);
      resolved.push(info);
    }
  }
  return resolved;
}

function resolveHero(heroId) {
  const hero = HEROES.find((h) => h.id === heroId);
  if (!hero) throw new Error(`Unknown hero "${heroId}". Valid heroes: ${HEROES.map((h) => h.id).join(', ')}`);
  return hero;
}

function resolveMobTemplate(mobId) {
  if (ENEMY_TEMPLATES[mobId]) return { id: mobId, template: ENEMY_TEMPLATES[mobId] };
  const stripped = mobId.replace(/^enemy_/, '');
  if (ENEMY_TEMPLATES[stripped]) return { id: stripped, template: ENEMY_TEMPLATES[stripped] };
  if (mobId === 'goblin_raider' && ENEMY_TEMPLATES.cave_goblin) {
    return { id: 'cave_goblin', template: ENEMY_TEMPLATES.cave_goblin };
  }
  throw new Error(`Unknown mob "${mobId}". Valid mobs include: cinder_hound, cave_goblin, sentinel, imp, woodland_badger, meadow_hornet`);
}

function collectRequiredEffectNames(skillIds) {
  const fxNames = new Set([
    'hit-sword-1',
    'hit-sword-2',
  ]);
  for (const id of skillIds) {
    const move = ABILITIES[id];
    if (!move) throw new Error(`Unknown skill "${id}" in src/data.js ABILITIES`);
    if (move.effect) fxNames.add(move.effect);
    if (Array.isArray(move.hitFx)) {
      for (const h of move.hitFx) if (h) fxNames.add(h);
    }
    if (Array.isArray(move.fxSequence)) {
      for (const step of move.fxSequence) {
        if (step?.effect) fxNames.add(step.effect);
      }
    }
    if (move.summon?.effect) fxNames.add(move.summon.effect);
    if (move.projectile?.effect) fxNames.add(move.projectile.effect);
    if (move.status && STATUS_AURA_EFFECTS[move.status]) {
      fxNames.add(STATUS_AURA_EFFECTS[move.status]);
    }
  }
  // Expand -back / -front split variants
  for (const name of [...fxNames]) {
    fxNames.add(`${name}-back`);
    fxNames.add(`${name}-front`);
  }
  return fxNames;
}

/**
 * Prunes src/pixelfx-live.js down to only the MOD_* blocks needed for the
 * requested effects (plus any transitive MOD_* dependencies), shrinking the
 * embedded bundle from ~2.5 MB to ~150 KB while executing the exact real code.
 */
function prunePixelfxLive(source, requiredEffectNames) {
  // 1. Parse MOD_BY_BASE from source to map base effect name -> MOD_ symbol
  const modByBaseMatch = source.match(/const MOD_BY_BASE = \{([\s\S]*?)\n\};/);
  if (!modByBaseMatch) throw new Error('Could not locate MOD_BY_BASE in src/pixelfx-live.js');

  const baseToMod = new Map();
  for (const m of modByBaseMatch[1].matchAll(/'([^']+)':\s*PIXELFX\.(MOD_[A-Z0-9_]+)/g)) {
    baseToMod.set(m[1], m[2]);
  }

  // 2. Parse all `  const MOD_X = (() => { ...   })();` blocks
  const lines = source.split(/\r?\n/);
  const modBlocks = new Map(); // MOD_NAME -> { startLine, endLine, text }
  let curMod = null;
  let curStart = -1;
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!curMod) {
      const m = line.match(/^  const (MOD_[A-Z0-9_]+) = \(\(\) => \{/);
      if (m) {
        curMod = m[1];
        curStart = i;
      }
    } else if (line === '  })();') {
      modBlocks.set(curMod, {
        startLine: curStart,
        endLine: i,
        text: lines.slice(curStart, i + 1).join('\n'),
      });
      curMod = null;
      curStart = -1;
    }
  }
  if (curMod) throw new Error(`Unterminated MOD block in pixelfx-live.js: ${curMod}`);

  // 3. Find needed MOD_* symbols + transitive closure
  const neededMods = new Set();
  const queue = [];
  for (const fxName of requiredEffectNames) {
    const base = fxName.replace(/-(?:back|front)$/, '');
    const mod = baseToMod.get(fxName) || baseToMod.get(base);
    if (mod && !neededMods.has(mod)) {
      neededMods.add(mod);
      queue.push(mod);
    }
  }
  while (queue.length) {
    const mod = queue.shift();
    const block = modBlocks.get(mod);
    if (!block) continue;
    for (const ref of block.text.matchAll(/\b(MOD_[A-Z0-9_]+)\b/g)) {
      const dep = ref[1];
      if (dep !== mod && modBlocks.has(dep) && !neededMods.has(dep)) {
        neededMods.add(dep);
        queue.push(dep);
      }
    }
  }

  // 4. Filter lines: drop unused MOD_* blocks and unused return entries
  const dropLine = new Uint8Array(lines.length);
  for (const [mod, info] of modBlocks.entries()) {
    if (!neededMods.has(mod)) {
      for (let i = info.startLine; i <= info.endLine; i++) dropLine[i] = 1;
    }
  }

  // Locate PIXELFX return { ... }; block
  const returnStart = lines.findIndex((l, idx) => idx > 50000 && l === '  return {');
  const returnEnd = returnStart >= 0 ? lines.findIndex((l, idx) => idx > returnStart && l === '  };') : -1;
  if (returnStart >= 0 && returnEnd > returnStart) {
    for (let i = returnStart + 1; i < returnEnd; i++) {
      const m = lines[i].match(/^\s+(MOD_[A-Z0-9_]+),?\s*$/);
      if (m && !neededMods.has(m[1])) dropLine[i] = 1;
    }
  }

  let pruned = lines.filter((_, i) => !dropLine[i]).join('\n');

  // 5. Filter LIVE_PIXELFX_META to only kept effects
  const metaMatch = pruned.match(/export const LIVE_PIXELFX_META = (\{[\s\S]*?\n\});/);
  if (metaMatch) {
    const metaObj = JSON.parse(metaMatch[1]);
    const filteredMeta = {};
    for (const [key, val] of Object.entries(metaObj)) {
      const mod = baseToMod.get(val.baseName || key);
      if (mod && neededMods.has(mod)) filteredMeta[key] = val;
    }
    pruned = pruned.replace(metaMatch[0], `export const LIVE_PIXELFX_META = ${JSON.stringify(filteredMeta, null, 2)};`);
  }

  // 6. Filter MOD_BY_BASE to only kept MOD_*
  const filteredModEntries = [...baseToMod.entries()]
    .filter(([, mod]) => neededMods.has(mod))
    .map(([k, mod]) => `  '${k}': PIXELFX.${mod},`)
    .join('\n');
  pruned = pruned.replace(
    /const MOD_BY_BASE = \{[\s\S]*?\n\};/,
    `const MOD_BY_BASE = {\n${filteredModEntries}\n};`
  );

  return { prunedSource: pruned, keptCount: neededMods.size, totalCount: modBlocks.size };
}

function buildHtml(args) {
  const stages = resolveStages(args.stages);
  const hero = resolveHero(args.hero);
  const primaryMob = resolveMobTemplate(args.mob);
  const requiredFx = collectRequiredEffectNames(args.skills);

  // Collect mob IDs (primary + up to 2 stage-appropriate companions for multi-target/chain skills)
  const mobTemplatesNeeded = new Set([primaryMob.id]);
  if (ENEMY_TEMPLATES.imp) mobTemplatesNeeded.add('imp');
  if (ENEMY_TEMPLATES.ashen_wraith) mobTemplatesNeeded.add('ashen_wraith');

  const mobManifest = JSON.parse(readFileSync(join(ROOT, 'assets/mobs/manifest.json'), 'utf8'));
  const neededMobAssetIds = new Set();
  for (const tplId of mobTemplatesNeeded) {
    const spriteId = ENEMY_TEMPLATES[tplId]?.sprite;
    if (spriteId && mobManifest[spriteId]) neededMobAssetIds.add(spriteId);
  }
  const filteredMobManifest = {};
  const embeddedMobParts = {};
  for (const spriteId of neededMobAssetIds) {
    filteredMobManifest[spriteId] = mobManifest[spriteId];
    embeddedMobParts[spriteId] = collectDir(`assets/mobs/${spriteId}`, '.png');
  }

  const heroRigManifest = JSON.parse(readFileSync(join(ROOT, 'assets/hero-rig/manifest.json'), 'utf8'));
  const embeddedHeroRig = {
    manifest: heroRigManifest,
    parts: collectDir('assets/hero-rig/parts', '.png'),
  };

  const embeddedStages = {};
  const neededStageFx = new Set();
  for (const st of stages) {
    const id = st.assetId;
    embeddedStages[id] = {
      manifest: JSON.parse(readFileSync(join(ROOT, `assets/stages/${id}/stage.json`), 'utf8')),
      rig: JSON.parse(readFileSync(join(ROOT, `assets/stages/${id}/rig.json`), 'utf8')),
      sky: toDataUri(join(ROOT, `assets/stages/${id}/sky.png`)),
      bg_far: toDataUri(join(ROOT, `assets/stages/${id}/bg_far.png`)),
      bg_mid: toDataUri(join(ROOT, `assets/stages/${id}/bg_mid.png`)),
      ground: toDataUri(join(ROOT, `assets/stages/${id}/ground.png`)),
      ground_normal: toDataUri(join(ROOT, `assets/stages/${id}/ground_normal.png`)),
      fg_frame: toDataUri(join(ROOT, `assets/stages/${id}/fg_frame.png`)),
      parts: collectDir(`assets/stages/${id}/parts`, '.png'),
    };
    for (const fx of STAGE_FX_BY_STAGE[id] ?? []) neededStageFx.add(fx);
  }

  const stageFxPng = {};
  const stageFxJson = {};
  for (const fx of neededStageFx) {
    const pngPath = join(ROOT, `assets/stages/fx/${fx}.png`);
    const jsonPath = join(ROOT, `assets/stages/fx/${fx}.json`);
    if (existsSync(pngPath) && existsSync(jsonPath)) {
      stageFxPng[fx] = toDataUri(pngPath);
      stageFxJson[fx] = JSON.parse(readFileSync(jsonPath, 'utf8'));
    }
  }

  const webglTextures = {};
  for (const tex of ['webgl-noise-rgba', 'webgl-magic-circle']) {
    const p = join(ROOT, `assets/vfx/${tex}.png`);
    if (existsSync(p)) webglTextures[tex] = toDataUri(p);
  }

  // Non-live fallback sheets if any requested skill references one
  const vfxPng = {};
  const vfxJson = {};
  for (const fx of requiredFx) {
    const pngPath = join(ROOT, `assets/vfx/${fx}.png`);
    const jsonPath = join(ROOT, `assets/vfx/${fx}.json`);
    if (existsSync(pngPath) && existsSync(jsonPath)) {
      vfxPng[fx] = toDataUri(pngPath);
      vfxJson[fx] = JSON.parse(readFileSync(jsonPath, 'utf8'));
    }
  }

  const embedded = {
    heroRig: embeddedHeroRig,
    mobs: { manifest: filteredMobManifest, parts: embeddedMobParts },
    stages: embeddedStages,
    stageFxPng,
    stageFxJson,
    webglTextures,
    vfxPng,
    vfxJson,
  };

  // Prune pixelfx-live.js
  const rawPixelfx = readFileSync(join(ROOT, 'src/pixelfx-live.js'), 'utf8');
  const { prunedSource: prunedPixelfx, keptCount, totalCount } = prunePixelfxLive(rawPixelfx, requiredFx);

  const exportsByModule = {
    'pixelfx-live': 'LIVE_PIXELFX_META, isLivePixelfx, renderLivePixelfxCanvas, renderLivePixelfxSplit, extractPixelfxLightCanvas, samplePilferTrajectory, samplePilferActorState, renderPilferLive, PIXELFX_CORE, frameToHdrBuffers',
    'vfx-gpu-core': 'TAU, PIX_W, PIX_H, clamp, lerp, wrap, seg, smooth, bump, ease, hash, rand, Rng, rng, noise1, noise2, invAcesChan, hexToRgb01, mixRgb, invAcesRgb, scaleRgb, packRgbArray, resolveUnitLayout, GLSL_NOISE_CORE, BOX_VS, GpuDraw2D',
    'vfx-hybrid-fire': 'registerFireHybridVfx',
    'vfx-hybrid-ice': 'registerIceHybridVfx',
    'vfx-hybrid-earth': 'registerEarthHybridVfx',
    'vfx-hybrid-water': 'registerWaterHybridVfx',
    'vfx-hybrid-dark': 'registerDarkHybridVfx',
    'vfx-hybrid-weapon': 'registerWeaponHybridVfx',
    'vfx-gpu-fire': 'registerFireGpuVfx',
    'vfx-hybrid-lightning': 'registerLightningHybridVfx',
    'vfx-hybrid-wind': 'registerWindHybridVfx',
    'vfx-gpu-ice': 'registerIceGpuVfx',
    'vfx-gpu-holy-heal': 'registerHolyHealGpuVfx',
    'vfx-gpu-special': 'registerSpecialGpuVfx',
    'webgl-vfx': 'WEBGL_VFX_META, HYBRID_VFX_RECIPES, registerHybridVfx, isHybridVfx, isWebglVfx, getWebglVfxDuration, getWebglVfxLighting, HYBRID_PASSES, drawPerspectiveGroundSeal, drawMagmaFissures, drawFrostCarpet, drawVolumetricSmokeOrMist, drawPixelFxHdrLayer, drawShockwaveAndFlares, createWebglVfxLayer',
    engine: 'Battle',
    hd2d: 'Hd2dStage, wavePulse, computeFlameAtmoMetrics, paintFlameStageAtmosphere, computeLightningAtmoMetrics, paintLightningStageAtmosphere, computeSlashAtmoMetrics, paintSlashStageAtmosphere',
    pixelfont: 'POPUP_PALETTES, measurePixelText, drawPixelText, drawSparkle, drawAnimatedPopup',
    'mob-pixelfx': 'renderMobPixelFx',
    'hero-pixelfx': 'HERO_RIG_FRAME, HERO_CLIP_DURATIONS, POSE_TEMPLATES, HEAD_PART_MAP, resolveHeroRigLoadout, getHeroWeaponGlowRGB, drawHeroPortrait, drawHeroGearPreview, renderHeroPixelFx',
    'loot-pixelfx': 'createLootSystem, getLootSprites',
    'mob-ambient-fx': 'MOB_EMBER_STYLES, getMobEmberStyle, paintMobAmbientFx, paintChaosWholeBodyFx',
    renderer: 'Renderer, getEffectAcceleration, getEffectBloom',
  };

  const modules = [
    'data',
    'pixelfx-live',
    'vfx-gpu-core',
    'vfx-hybrid-fire',
    'vfx-hybrid-ice',
    'vfx-hybrid-earth',
    'vfx-hybrid-water',
    'vfx-hybrid-dark',
    'vfx-hybrid-weapon',
    'vfx-gpu-fire',
    'vfx-hybrid-lightning',
    'vfx-hybrid-wind',
    'vfx-gpu-ice',
    'vfx-gpu-holy-heal',
    'vfx-gpu-special',
    'webgl-vfx',
    'engine',
    'hd2d',
    'pixelfont',
    'mob-pixelfx',
    'hero-pixelfx',
    'loot-pixelfx',
    'mob-ambient-fx',
    'renderer',
  ];

  const scopes = modules.map((name) => {
    const raw = name === 'pixelfx-live' ? prunedPixelfx : readFileSync(join(ROOT, 'src', `${name}.js`), 'utf8');
    const source = stripModuleSyntax(raw);
    const bindings = exportsByModule[name];
    return name === 'data'
      ? source
      : `const { ${bindings} } = (() => {\n${source}\nreturn { ${bindings} };\n})();`;
  });

  // Minimal silent BattleAudio + assets helpers expected by engine/renderer
  const audioStub = `
const BattleAudio = class { play() {} setMuted() {} };
const BGM_TRACKS = {};
const SFX_CUES = {};
const spritePath = (n) => './assets/sprites/' + n + '.png';
const moveIcon = () => null;
`;

  const previewConfig = {
    title: args.title,
    skills: args.skills.map((id) => ({
      id,
      name: ABILITIES[id].name,
      target: ABILITIES[id].target || 'enemy',
      kind: ABILITIES[id].kind || 'damage',
      elements: ABILITIES[id].elements || [],
    })),
    stages,
    heroId: hero.id,
    primaryMobId: primaryMob.id,
  };

  const serializedAssets = JSON.stringify(embedded).replace(/</g, '\\u003c');
  const serializedConfig = JSON.stringify(previewConfig).replace(/</g, '\\u003c');

  const bootScript = `
(async function() {
  const packedAssets = ${serializedAssets};
  const PREVIEW_CFG = ${serializedConfig};
  ${audioStub}
  ${scopes.join('\n')}

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error('Failed to load image'));
      img.src = src;
    });
  }

  function buildStageSheet(name) {
    const imgPromise = loadImage(packedAssets.stageFxPng[name]);
    const data = packedAssets.stageFxJson[name];
    return imgPromise.then((art) => {
      const { fps, pivot } = data.meta.pixelfx;
      let duration = 0;
      const frames = data.frames.map(({ frame, duration: ms }) => {
        duration += ms ?? 1000 / fps;
        return { ...frame, until: duration };
      });
      return { image: art, frames, duration, pivot };
    });
  }

  const assets = {
    sprites: {},
    icons: {},
    effects: {},
    vfxImages: {},
    webglTextures: {},
    stageFx: {},
    atlas: {},
    doll: { manifest: null, body: {}, capes: {}, outfits: {}, hair: {}, headgear: {}, weapons: {} },
    heroRig: { manifest: packedAssets.heroRig.manifest, parts: {} },
    mobs: { manifest: packedAssets.mobs.manifest, parts: {} },
    stages: {},
  };

  const tasks = [];
  for (const [part, uri] of Object.entries(packedAssets.heroRig.parts)) {
    tasks.push(loadImage(uri).then((img) => { assets.heroRig.parts[part] = img; }));
  }
  for (const [mobId, partsObj] of Object.entries(packedAssets.mobs.parts)) {
    assets.mobs.parts[mobId] = {};
    for (const [part, uri] of Object.entries(partsObj)) {
      tasks.push(loadImage(uri).then((img) => { assets.mobs.parts[mobId][part] = img; }));
    }
  }
  for (const [stageId, st] of Object.entries(packedAssets.stages)) {
    assets.stages[stageId] = { manifest: st.manifest, rig: st.rig, parts: {} };
    for (const layer of ['sky', 'bg_far', 'bg_mid', 'ground', 'ground_normal', 'fg_frame']) {
      if (st[layer]) tasks.push(loadImage(st[layer]).then((img) => { assets.stages[stageId][layer] = img; }));
    }
    for (const [part, uri] of Object.entries(st.parts)) {
      tasks.push(loadImage(uri).then((img) => { assets.stages[stageId].parts[part] = img; }));
    }
  }
  for (const name of Object.keys(packedAssets.stageFxPng)) {
    tasks.push(buildStageSheet(name).then((s) => { assets.stageFx[name] = s; }));
  }
  for (const [name, uri] of Object.entries(packedAssets.webglTextures)) {
    tasks.push(loadImage(uri).then((img) => { assets.webglTextures[name] = img; }));
  }
  for (const name of Object.keys(LIVE_PIXELFX_META)) {
    const meta = LIVE_PIXELFX_META[name];
    assets.effects[name] = {
      livePixelfx: true,
      splitBloom: Boolean(meta.splitBloom),
      name,
      duration: meta.durationMs,
      pivot: meta.pivot,
      w: meta.w,
      h: meta.h,
    };
  }
  for (const name of Object.keys(WEBGL_VFX_META)) {
    assets.effects[name] = {
      webglVfx: true,
      name,
      duration: getWebglVfxDuration(name) * 1000,
      pivot: [0, 0],
    };
  }
  for (const name of Object.keys(packedAssets.vfxPng)) {
    if (assets.effects[name]) continue;
    const data = packedAssets.vfxJson[name];
    tasks.push(loadImage(packedAssets.vfxPng[name]).then((art) => {
      const { fps, pivot } = data.meta.pixelfx;
      let duration = 0;
      const frames = data.frames.map(({ frame, duration: ms }) => {
        duration += ms ?? 1000 / fps;
        return { ...frame, until: duration };
      });
      assets.effects[name] = { image: art, frames, duration, pivot };
    }));
  }

  await Promise.all(tasks);

  const stageEl = document.getElementById('ck-stage');
  const bgCanvas = document.getElementById('hd2d-bg');
  const shadowCanvas = document.getElementById('hd2d-shadow');
  const vfxBackCanvas = document.getElementById('vfx-back');
  const webglBackCanvas = document.getElementById('webgl-vfx-back');
  const canvas = document.getElementById('arena');
  const heroCanvas = document.getElementById('heroes');
  const webglFrontCanvas = document.getElementById('webgl-vfx-front');
  const vfxFrontCanvas = document.getElementById('vfx-front');
  const frameCanvas = document.getElementById('hd2d-frame');
  const fgCanvas = document.getElementById('hd2d-fg');

  let renderer = null;
  const battle = new Battle({
    emit(event) {
      if (event.type !== 'sound') renderer?.handle(event, battle.now, battle);
    },
  });
  renderer = new Renderer(canvas, assets, {
    bgCanvas, shadowCanvas, vfxBackCanvas, heroCanvas, vfxFrontCanvas,
    frameCanvas, fgCanvas, webglBackCanvas, webglFrontCanvas,
  });
  battle.effectDuration = (action) => renderer?.effectDuration(action) ?? 0;
  battle.setTacticalSlowMoEnabled(false);

  let currentStageIdx = 0;
  let currentSkillIdx = 0;
  let bloomOn = true;
  let slowMode = false;

  function setupEncounter() {
    const st = PREVIEW_CFG.stages[currentStageIdx];
    const companions = [];
    if (ENEMY_TEMPLATES.imp && PREVIEW_CFG.primaryMobId !== 'imp') {
      companions.push({ ...ENEMY_TEMPLATES.imp, x: 56, y: 248, wideX: 74, wideY: 162 });
    }
    if (ENEMY_TEMPLATES.ashen_wraith && PREVIEW_CFG.primaryMobId !== 'ashen_wraith') {
      companions.push({ ...ENEMY_TEMPLATES.ashen_wraith, x: 58, y: 332, wideX: 84, wideY: 212 });
    }
    const roundCfg = {
      name: st.label,
      stage: st.key,
      enemies: [
        { ...ENEMY_TEMPLATES[PREVIEW_CFG.primaryMobId], x: 92, y: 288, wideX: 126, wideY: 186 },
        ...companions,
      ],
    };
    battle.startSingleEncounter(roundCfg);
    // Keep only the requested hero so composition stays crisp and focused
    battle.heroes = battle.heroes.filter((h) => h.id === PREVIEW_CFG.heroId);
    if (!battle.heroes.length) battle.heroes = [battle.heroes[0]];
    const h = battle.heroes[0];
    h.wideX = 336;
    h.wideY = 186;
    h.mp = h.maxMp = 9999;
    h.sb = 100;
    h.arts = 5;
    for (const sk of PREVIEW_CFG.skills) {
      if (!h.skills.includes(sk.id)) h.skills.push(sk.id);
      h.charges[sk.id] = 99;
    }
    battle.interactive = true;
    battle.auto = false;
    battle.activeId = h.id;
    battle.targetId = battle.enemies[0]?.id ?? null;
    battle.roundEnteredAt = -10;
    battle.transition = null;
    renderer.reset();
    renderer.draw(battle);
  }

  function playSkill(skillId) {
    const idx = PREVIEW_CFG.skills.findIndex((s) => s.id === skillId);
    if (idx >= 0) currentSkillIdx = idx;
    const h = battle.heroes[0];
    if (!h) return;
    h.hp = h.maxHp;
    h.mp = h.maxMp = 9999;
    h.charges[skillId] = 99;
    h.cast = null;
    h.atb = 1;
    h.actAt = -10;
    for (const e of battle.enemies) {
      e.hp = e.maxHp = 99999;
      e.atb = 0;
      e.cast = null;
    }
    const move = ABILITIES[skillId];
    const target = move?.target === 'ally' || move?.target === 'self' ? h : battle.enemies[0];
    battle.queue(h, skillId, target);
    if (h.cast) {
      h.cast.remaining = Math.min(h.cast.remaining, 0.16);
      h.cast.duration = h.cast.remaining;
    }
    updateButtons();
  }

  function setStage(stageIndex) {
    currentStageIdx = stageIndex;
    setupEncounter();
    playSkill(PREVIEW_CFG.skills[currentSkillIdx].id);
  }

  function setBloom(on) {
    bloomOn = Boolean(on);
    fgCanvas.style.display = bloomOn ? '' : 'none';
    renderer.webglVfx?.setBloomEnabled?.(bloomOn);
    updateButtons();
  }

  function setSlow(on) {
    slowMode = Boolean(on);
    updateButtons();
  }

  const skillBtnsEl = document.getElementById('ck-skill-btns');
  const stageBtnsEl = document.getElementById('ck-stage-btns');
  const bloomBtn = document.getElementById('ck-bloom-btn');
  const replayBtn = document.getElementById('ck-replay-btn');
  const slowBtn = document.getElementById('ck-slow-btn');

  PREVIEW_CFG.skills.forEach((sk, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ck-btn';
    btn.textContent = sk.name;
    btn.dataset.skillId = sk.id;
    btn.addEventListener('click', () => playSkill(sk.id));
    skillBtnsEl.appendChild(btn);
  });

  PREVIEW_CFG.stages.forEach((st, idx) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'ck-btn';
    btn.textContent = st.label;
    btn.dataset.stageKey = st.key;
    btn.addEventListener('click', () => setStage(idx));
    stageBtnsEl.appendChild(btn);
  });

  bloomBtn.addEventListener('click', () => setBloom(!bloomOn));
  replayBtn.addEventListener('click', () => playSkill(PREVIEW_CFG.skills[currentSkillIdx].id));
  slowBtn.addEventListener('click', () => setSlow(!slowMode));

  function updateButtons() {
    const activeSkill = PREVIEW_CFG.skills[currentSkillIdx]?.id;
    for (const b of skillBtnsEl.children) {
      b.classList.toggle('is-active', b.dataset.skillId === activeSkill);
    }
    const activeStage = PREVIEW_CFG.stages[currentStageIdx]?.key;
    for (const b of stageBtnsEl.children) {
      b.classList.toggle('is-active', b.dataset.stageKey === activeStage);
    }
    bloomBtn.textContent = 'Bloom: ' + (bloomOn ? 'ON' : 'OFF');
    bloomBtn.classList.toggle('is-active', bloomOn);
    slowBtn.textContent = slowMode ? 'Slow 0.35×' : 'Speed 1×';
    slowBtn.classList.toggle('is-active', slowMode);
  }

  window.__CK_PREVIEW__ = {
    playSkill,
    setStage: (idxOrKey) => {
      const idx = typeof idxOrKey === 'number'
        ? idxOrKey
        : PREVIEW_CFG.stages.findIndex((s) => s.key === idxOrKey || s.assetId === idxOrKey);
      if (idx >= 0) setStage(idx);
    },
    setBloom,
    setSlow,
    getState: () => ({
      stage: PREVIEW_CFG.stages[currentStageIdx],
      skill: PREVIEW_CFG.skills[currentSkillIdx],
      bloomOn,
      slowMode,
      now: battle.now,
      activeEffects: renderer.effects.length,
      enemies: battle.enemies.map((e) => ({
        id: e.id,
        sprite: e.sprite,
        hp: e.hp,
        pos: renderer.unitPos(e, battle),
        hasManifest: Boolean(assets.mobs.manifest[e.sprite]),
        partCount: Object.keys(assets.mobs.parts[e.sprite] || {}).length,
      })),
    }),
  };

  setupEncounter();
  playSkill(PREVIEW_CFG.skills[0].id);

  let lastMs = performance.now();
  function frame(nowMs) {
    const rawDt = Math.min(0.05, Math.max(0.001, (nowMs - lastMs) / 1000));
    lastMs = nowMs;
    const h = battle.heroes[0];
    if (h) { h.hp = h.maxHp; h.mp = h.maxMp; }
    for (const e of battle.enemies) { e.hp = e.maxHp; e.atb = 0; }
    battle.tick(rawDt * (slowMode ? 0.35 : 1));
    renderer.draw(battle);
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
})();
`;

  const html = `<!doctype html>
<!-- CK-REAL-GAME-PREVIEW v1 | builder=tools/build-skill-preview.mjs | skills=${args.skills.join(',')} | pixelfx=${keptCount}/${totalCount} -->
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${args.title.replace(/</g, '&lt;')}</title>
<style>
  *, *::before, *::after { box-sizing: border-box; }
  html, body {
    margin: 0;
    padding: 0;
    background: transparent;
    color: var(--foreground, #eef2ff);
    font-family: var(--font-sans, system-ui, -apple-system, Segoe UI, sans-serif);
    font-size: 13px;
  }
  .ck-preview-wrap {
    width: 100%;
    max-width: 728px;
    margin: 0 auto;
    display: flex;
    flex-direction: column;
    gap: 8px;
  }
  .stage {
    position: relative;
    isolation: isolate;
    width: 100%;
    aspect-ratio: 16 / 9;
    background: #070912;
    border-radius: var(--radius, 8px);
    overflow: hidden;
    border: 1px solid var(--border, rgba(218, 190, 134, 0.24));
  }
  #hd2d-bg, #hd2d-shadow, #vfx-back, #webgl-vfx-back, #arena, #heroes, #webgl-vfx-front, #vfx-front, #hd2d-frame, #hd2d-fg {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    display: block;
    pointer-events: none;
  }
  #hd2d-bg, #hd2d-frame, #vfx-back, #heroes, #vfx-front, #arena {
    image-rendering: pixelated;
  }
  #hd2d-shadow {
    mix-blend-mode: multiply;
  }
  #hd2d-fg {
    mix-blend-mode: screen;
  }
  .ck-controls {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    justify-content: space-between;
    gap: 6px;
    padding: 8px 10px;
    background: var(--card, rgba(16, 19, 30, 0.88));
    border: 1px solid var(--border, rgba(255, 255, 255, 0.12));
    border-radius: var(--radius, 8px);
  }
  .ck-group {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 5px;
  }
  .ck-btn {
    appearance: none;
    border: 1px solid var(--border, rgba(255, 255, 255, 0.16));
    background: var(--secondary, rgba(255, 255, 255, 0.06));
    color: var(--foreground, #eef2ff);
    font: inherit;
    font-size: 12px;
    font-weight: 500;
    line-height: 1;
    padding: 6px 10px;
    border-radius: calc(var(--radius, 8px) - 2px);
    cursor: pointer;
    transition: background 120ms ease, border-color 120ms ease;
  }
  .ck-btn:hover {
    border-color: var(--primary, #f5c451);
  }
  .ck-btn.is-active {
    background: var(--primary, #f5c451);
    color: var(--primary-foreground, #11131c);
    border-color: var(--primary, #f5c451);
  }
</style>
</head>
<body>
<div class="ck-preview-wrap">
  <div class="stage" id="ck-stage" data-layout="wide">
    <canvas id="hd2d-bg" width="960" height="540"></canvas>
    <canvas id="hd2d-shadow" width="960" height="540"></canvas>
    <canvas id="vfx-back" width="480" height="270"></canvas>
    <canvas id="webgl-vfx-back" width="960" height="540"></canvas>
    <canvas id="arena" width="960" height="540"></canvas>
    <canvas id="heroes" width="480" height="270"></canvas>
    <canvas id="webgl-vfx-front" width="960" height="540"></canvas>
    <canvas id="vfx-front" width="480" height="270"></canvas>
    <canvas id="hd2d-frame" width="960" height="540"></canvas>
    <canvas id="hd2d-fg" width="960" height="540"></canvas>
  </div>
  <div class="ck-controls">
    <div class="ck-group" id="ck-skill-btns"></div>
    <div class="ck-group">
      <div class="ck-group" id="ck-stage-btns"></div>
      <button type="button" class="ck-btn is-active" id="ck-bloom-btn">Bloom: ON</button>
      <button type="button" class="ck-btn" id="ck-replay-btn">Replay</button>
      <button type="button" class="ck-btn" id="ck-slow-btn">Speed 1×</button>
    </div>
  </div>
</div>
<script>
${bootScript}
</script>
</body>
</html>
`;

  const outAbs = resolve(ROOT, args.out);
  mkdirSync(dirname(outAbs), { recursive: true });
  writeFileSync(outAbs, html, 'utf8');
  const kb = (Buffer.byteLength(html, 'utf8') / 1024).toFixed(1);
  console.log(`Built real-game skill preview: ${outAbs} (${kb} KB, pixelfx ${keptCount}/${totalCount})`);
}

const args = parseArgs(process.argv);
buildHtml(args);
