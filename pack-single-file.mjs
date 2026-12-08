/**
 * Packs Chronicle Keeper: Citadel of Ash into a single zero-server standalone HTML file:
 *   E:\t3\.t3\projects\gamedev\chronicle-keeper.html
 * Works directly via file:// tap/double-click with zero server, zero npm, and zero external files.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { HERO_ART, MOB_ART } from './src/data.js';

const root = fileURLToPath(new URL('.', import.meta.url));

const modules = ['data', 'pixelfx-live', 'vfx-gpu-core', 'vfx-hybrid-fire', 'vfx-hybrid-ice', 'vfx-hybrid-earth', 'vfx-hybrid-water', 'vfx-hybrid-dark', 'vfx-hybrid-weapon', 'vfx-gpu-fire', 'vfx-hybrid-lightning', 'vfx-hybrid-wind', 'vfx-gpu-ice', 'vfx-gpu-holy-heal', 'vfx-gpu-special', 'webgl-vfx', 'assets', 'audio', 'engine', 'gpu-stage-fx', 'hd2d', 'pixelfont', 'mob-pixelfx', 'gpu-mob-renderer', 'hero-pixelfx', 'gpu-hero-renderer', 'loot-pixelfx', 'mob-ambient-fx', 'cutscene', 'renderer', 'overworld', 'camp-menu', 'main'];
const exportsByModule = {
  'pixelfx-live': 'LIVE_PIXELFX_META, isLivePixelfx, renderLivePixelfxCanvas, renderLivePixelfxSplit, extractPixelfxLightCanvas, samplePilferTrajectory, samplePilferActorState, renderPilferLive, PIXELFX_CORE, frameToHdrBuffers',
  'vfx-gpu-core': 'TAU, PIX_W, PIX_H, clamp, lerp, wrap, seg, smooth, bump, ease, hash, rand, Rng, rng, noise1, noise2, invAcesChan, hexToRgb01, mixRgb, invAcesRgb, scaleRgb, packRgbArray, resolveUnitLayout, GLSL_NOISE_CORE, BOX_VS, GpuDraw2D, CORE_SHADER_SPECS',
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
  assets: 'loadAssets, loadSavedStudio, loadSavedGameData, moveIcon, spritePath, readStudioDraft, GAME_DRAFT_KEY, MOB_DRAFT_KEY, GAME_BASE_KEY, MOB_BASE_KEY',
  audio: 'BattleAudio, BGM_TRACKS, SFX_CUES',
  engine: 'Battle',
  'gpu-stage-fx': 'createGpuStageFx',
  hd2d: 'Hd2dStage, wavePulse, computeFlameAtmoMetrics, paintFlameStageAtmosphere, computeLightningAtmoMetrics, paintLightningStageAtmosphere, computeSlashAtmoMetrics, paintSlashStageAtmosphere',
  pixelfont: 'POPUP_PALETTES, measurePixelText, drawPixelText, drawSparkle, drawAnimatedPopup',
  'mob-pixelfx': 'renderMobPixelFx, collectMobDrawOps',
  'gpu-mob-renderer': 'createGpuMobRenderer',
  'hero-pixelfx': 'HERO_RIG_FRAME, HERO_CLIP_DURATIONS, POSE_TEMPLATES, HEAD_PART_MAP, resolveHeroRigLoadout, getHeroWeaponGlowRGB, drawHeroPortrait, drawHeroGearPreview, renderHeroPixelFx, collectHeroDrawOps',
  'gpu-hero-renderer': 'createGpuHeroRenderer',
  'loot-pixelfx': 'createLootSystem, getLootSprites',
  'mob-ambient-fx': 'MOB_EMBER_STYLES, getMobEmberStyle, paintMobAmbientFx, paintChaosWholeBodyFx',
  cutscene: 'CUTSCENE_POSE_META, CUTSCENE_POSE_LABELS, CUTSCENE_SAMPLE_SCENES, loadCutsceneAssets, CutscenePlayer',
  renderer: 'Renderer, getEffectAcceleration, getEffectBloom',
  overworld: 'OVERWORLD_STORAGE_KEY, OVERWORLD_REGION, NODE_TYPE_META, TOWN_SERVICES, OVERWORLD_AREAS, createFullVitals, createDefaultOverworldState, getArea, getNode, findNodeArea, loadOverworldState, saveOverworldState, resetOverworldState, isNodeCleared, isNodeDiscovered, isNodeInvasion, getNodeCost, canAffordNode, restorePartyHpMp, switchArea, travelToNode, fastTravelToTown, activateShrine, spendNodeEntry, buildEncounterRound, resolveOverworldBattle, OverworldMapRenderer',
  'camp-menu': 'CAMP_STORAGE_KEY, createCampMenu',
};

// Fail-fast: verify every named import between local modules is exposed by exportsByModule before reading or compressing assets.
for (const name of modules) {
  const raw = readFileSync(join(root, 'src', name + '.js'), 'utf8');
  for (const match of raw.matchAll(/^import\s*\{([^}]+)\}\s*from\s*['"]\.\/([^'"]+)\.js(?:\?[^'"]*)?['"];/gm)) {
    const [, importedList, fromMod] = match;
    if (fromMod === 'data') continue;
    const exposed = new Set((exportsByModule[fromMod] ?? '').split(',').map((s) => s.trim()).filter(Boolean));
    for (const sym of importedList.split(',').map((s) => s.trim()).filter(Boolean)) {
      const localName = sym.split(/\s+as\s+/)[0].trim();
      if (!exposed.has(localName)) {
        throw new Error(`pack-single-file: "${localName}" imported by src/${name}.js is missing from exportsByModule["${fromMod}"]`);
      }
    }
  }
}

const WEBP_CACHE_TAG = 'v1-lossless-m4-q75';
const WEBP_CACHE_DIR = join(root, '.cache', 'pack-webp');

function collectLosslessWebpDirs(relDirs) {
  const resultsByDir = {};
  const misses = [];
  for (const relDir of relDirs) {
    const dir = join(root, relDir);
    const out = {};
    resultsByDir[relDir] = out;
    if (!existsSync(dir)) continue;
    const files = readdirSync(dir).filter((f) => f.endsWith('.png')).sort();
    for (const file of files) {
      const key = file.slice(0, -4);
      const filePath = join(dir, file);
      const raw = readFileSync(filePath);
      const sha = createHash('sha256').update(raw).digest('hex');
      const cachePath = join(WEBP_CACHE_DIR, `${sha}_${WEBP_CACHE_TAG}.uri`);
      if (existsSync(cachePath)) {
        out[key] = readFileSync(cachePath, 'utf8');
      } else {
        misses.push({ relDir, key, filePath, cachePath });
      }
    }
  }

  if (misses.length > 0) {
    mkdirSync(WEBP_CACHE_DIR, { recursive: true });
    const py = [
      'import base64, ctypes, io, json, os, sys',
      'from concurrent.futures import ThreadPoolExecutor',
      'from PIL import Image',
      'try:',
      '  ctypes.windll.kernel32.SetPriorityClass(-1, 0x4000)',
      'except Exception:',
      '  pass',
      'items = json.loads(sys.stdin.read())',
      'def encode_one(item):',
      '  p = item["filePath"]',
      '  cp = item["cachePath"]',
      '  with open(p, "rb") as fh:',
      '    raw = fh.read()',
      '  im = Image.open(io.BytesIO(raw))',
      '  buf = io.BytesIO()',
      '  im.save(buf, format="WEBP", lossless=True, quality=75, method=4)',
      '  wb = buf.getvalue()',
      '  if len(wb) < len(raw):',
      '    uri = "data:image/webp;base64," + base64.b64encode(wb).decode("ascii")',
      '  else:',
      '    uri = "data:image/png;base64," + base64.b64encode(raw).decode("ascii")',
      '  tmp = cp + ".tmp"',
      '  with open(tmp, "w", encoding="ascii") as fh:',
      '    fh.write(uri)',
      '  os.replace(tmp, cp)',
      '  return uri',
      'workers = min(8, os.cpu_count() or 4)',
      'with ThreadPoolExecutor(max_workers=workers) as ex:',
      '  uris = list(ex.map(encode_one, items))',
      'sys.stdout.write(json.dumps(uris))',
    ].join('\n');
    const res = spawnSync('python', ['-c', py], {
      input: JSON.stringify(misses),
      encoding: 'utf8',
      maxBuffer: 256 * 1024 * 1024,
    });
    if (res.status === 0 && res.stdout) {
      const uris = JSON.parse(res.stdout);
      misses.forEach((item, idx) => {
        resultsByDir[item.relDir][item.key] = uris[idx];
      });
    } else {
      for (const item of misses) {
        resultsByDir[item.relDir][item.key] = toDataUri(item.filePath);
      }
    }
  }
  return resultsByDir;
}

function toDataUri(filePath) {
  const ext = extname(filePath).toLowerCase();
  const mime = ext === '.svg' ? 'image/svg+xml'
    : (ext === '.jpg' || ext === '.jpeg') ? 'image/jpeg'
      : ext === '.mp3' ? 'audio/mpeg'
        : 'image/png';
  return `data:${mime};base64,${readFileSync(filePath).toString('base64')}`;
}

function collectDir(relDir, ext) {
  const dir = join(root, relDir);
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

const stageIds = ['woodlands', 'citadel_bridge', 'citadel_sanctum', 'mire', 'caverns', 'passage', 'ruins', 'sentinel_ruins'];
const mobManifest = JSON.parse(readFileSync(join(root, 'assets/mobs/manifest.json'), 'utf8'));
const heroRigManifest = JSON.parse(readFileSync(join(root, 'assets/hero-rig/manifest.json'), 'utf8'));
const cutsceneManifestPath = join(root, 'assets/cutscenes/manifest.json');
const cutsceneManifest = existsSync(cutsceneManifestPath)
  ? JSON.parse(readFileSync(cutsceneManifestPath, 'utf8'))
  : {};

const webpByDir = collectLosslessWebpDirs([
  ...Object.keys(mobManifest).map((mobId) => `assets/mobs/${mobId}`),
  ...Object.keys(cutsceneManifest).map((heroId) => `assets/cutscenes/${heroId}`),
  'assets/atlas',
  'assets/vfx',
  ...stageIds.flatMap((id) => [`assets/stages/${id}`, `assets/stages/${id}/parts`]),
  'assets/stages/fx',
]);

const embeddedMobs = {
  manifest: mobManifest,
  parts: Object.fromEntries(Object.keys(mobManifest).map((mobId) => [mobId, webpByDir[`assets/mobs/${mobId}`]])),
};
const embeddedHeroRig = {
  manifest: heroRigManifest,
  parts: collectDir('assets/hero-rig/parts', '.png'),
};
const embeddedCutscenes = {
  manifest: cutsceneManifest,
  heroes: Object.fromEntries(
    Object.entries(cutsceneManifest).map(([heroId, entry]) => {
      const sprites = webpByDir[`assets/cutscenes/${heroId}`];
      for (const key of [...(entry.poses || []), ...(entry.walk || []), ...(entry.run || [])]) {
        if (!sprites[key]) {
          throw new Error(`pack-single-file: missing cutscene sprite "${key}" for "${heroId}"`);
        }
      }
      return [heroId, sprites];
    })
  ),
};

let studio = null;
try {
  const raw = JSON.parse(readFileSync(join(root, 'studio/overrides.json'), 'utf8'));
  studio = raw && typeof raw === 'object' && Object.hasOwn(raw, 'gameData')
    ? { gameData: raw.gameData ?? null, mobManifest: raw.mobManifest ?? null }
    : { gameData: raw, mobManifest: null };
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const activeSpriteNames = new Set(['battle_bg_vertical', ...HERO_ART, ...MOB_ART]);
if (studio?.gameData?.ENEMY_TEMPLATES) {
  for (const t of Object.values(studio.gameData.ENEMY_TEMPLATES)) {
    if (t?.sprite) activeSpriteNames.add(t.sprite);
  }
}
const embeddedSprites = {};
for (const name of activeSpriteNames) {
  const filePath = join(root, 'assets/sprites', name + '.png');
  embeddedSprites[name] = toDataUri(filePath);
}

const embedded = {
  studio,
  sprites: embeddedSprites,
  icons: collectDir('assets/icons', '.png'),
  atlas: webpByDir['assets/atlas'],
  vfxPng: webpByDir['assets/vfx'],
  vfxJson: collectDir('assets/vfx', '.json'),
  doll: {
    manifest: JSON.parse(readFileSync(join(root, 'assets/doll/manifest.json'), 'utf8')),
    body: collectDir('assets/doll/body', '.png'),
    capes: collectDir('assets/doll/capes', '.png'),
    outfits: collectDir('assets/doll/outfits', '.png'),
    hair: collectDir('assets/doll/hair', '.png'),
    headgear: collectDir('assets/doll/headgear', '.png'),
    weapons: collectDir('assets/doll/weapons', '.png'),
  },
  heroRig: embeddedHeroRig,
  cutscenes: embeddedCutscenes,
  mobs: embeddedMobs,
  stages: Object.fromEntries(stageIds.map((id) => {
    const imgs = webpByDir[`assets/stages/${id}`];
    return [id, {
      manifest: JSON.parse(readFileSync(join(root, `assets/stages/${id}/stage.json`), 'utf8')),
      rig: JSON.parse(readFileSync(join(root, `assets/stages/${id}/rig.json`), 'utf8')),
      sky: imgs.sky,
      bg_far: imgs.bg_far,
      bg_mid: imgs.bg_mid,
      ground: imgs.ground,
      ground_normal: imgs.ground_normal,
      fg_frame: imgs.fg_frame,
      parts: webpByDir[`assets/stages/${id}/parts`],
    }];
  })),
  stageFxPng: webpByDir['assets/stages/fx'],
  stageFxJson: collectDir('assets/stages/fx', '.json'),
  audio: collectDir('assets/audio', '.mp3'),
  sfx: collectDir('assets/audio/sfx', '.mp3'),
};

const iconSvgUri = toDataUri(join(root, 'assets/icon.svg'));
const css = readFileSync(join(root, 'styles.css'), 'utf8');
const html = readFileSync(join(root, 'index.html'), 'utf8');

// Keep the data bindings in the enclosing scope so later modules see applied overrides.
const scopes = modules.map((name) => {
  const source = stripModuleSyntax(readFileSync(join(root, 'src', name + '.js'), 'utf8'));
  const bindings = exportsByModule[name];
  return name === 'data' ? source :
    bindings ? `const { ${bindings} } = (() => {
${source}
return { ${bindings} };
})();` :
      `(() => {
${source}
})();`;
});

const serializedAssets = JSON.stringify(embedded).replace(/</g, '\\u003c');
const bundleJs = `
(function() {
const packedAssets = ${serializedAssets};
${scopes.join('\n')}
})();
`;

let standalone = html
  .replace(/<link rel="icon" href="\.\/assets\/icon\.svg" type="image\/svg\+xml">/, `<link rel="icon" href="${iconSvgUri}" type="image/svg+xml">`)
  .replace(/<link rel="stylesheet" href="\.\/styles\.css(?:\?[^"]*)?">/, `<style>\n${css}\n  </style>`)
  .replace(/<script type="module" src="\.\/src\/main\.js(?:\?[^"]*)?"><\/script>/, '')
  .replace(/<\/body>/, () => `  <script>\n${bundleJs}\n  </script>\n</body>`);

const outPath = resolve(root, 'chronicle-keeper.html');
writeFileSync(outPath, standalone, 'utf8');
const mb = (Buffer.byteLength(standalone, 'utf8') / (1024 * 1024)).toFixed(2);
console.log(`Built standalone single-file game: ${outPath} (${mb} MB)`);
