/**
 * Packs Chronicle Keeper: Citadel of Ash into a single zero-server standalone HTML file:
 *   E:\t3\.t3\projects\gamedev\chronicle-keeper.html
 * Works directly via file:// tap/double-click with zero server, zero npm, and zero external files.
 */
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { extname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));

function toDataUri(filePath) {
  const ext = extname(filePath).toLowerCase();
  const mime = ext === '.svg' ? 'image/svg+xml' : (ext === '.jpg' || ext === '.jpeg') ? 'image/jpeg' : 'image/png';
  return `data:${mime};base64,${readFileSync(filePath).toString('base64')}`;
}

function collectDir(relDir, ext) {
  const dir = join(root, relDir);
  const out = {};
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

const mobManifest = JSON.parse(readFileSync(join(root, 'assets/mobs/manifest.json'), 'utf8'));
const embeddedMobs = {
  manifest: mobManifest,
  parts: Object.fromEntries(Object.keys(mobManifest).map((mobId) => [mobId, collectDir(`assets/mobs/${mobId}`, '.png')])),
};

const embedded = {
  sprites: collectDir('assets/sprites', '.png'),
  icons: collectDir('assets/icons', '.png'),
  vfxPng: collectDir('assets/vfx', '.png'),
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
  mobs: embeddedMobs,
  hd2d: {
    a: { rgb: toDataUri(join(root, 'assets/hd2d/stage_a.png')), depth: toDataUri(join(root, 'assets/hd2d/stage_a_depth.png')) },
    b: { rgb: toDataUri(join(root, 'assets/hd2d/stage_b.png')), depth: toDataUri(join(root, 'assets/hd2d/stage_b_depth.png')) },
    aw: { rgb: toDataUri(join(root, 'assets/hd2d/stage_a_wide.png')), depth: toDataUri(join(root, 'assets/hd2d/stage_a_wide_depth.png')) },
    bw: { rgb: toDataUri(join(root, 'assets/hd2d/stage_b_wide.png')), depth: toDataUri(join(root, 'assets/hd2d/stage_b_wide_depth.png')) },
  },
};

const iconSvgUri = toDataUri(join(root, 'assets/icon.svg'));
const css = readFileSync(join(root, 'styles.css'), 'utf8');
const html = readFileSync(join(root, 'index.html'), 'utf8');

const dataSrc = stripModuleSyntax(readFileSync(join(root, 'src/data.js'), 'utf8'));
const audioSrc = stripModuleSyntax(readFileSync(join(root, 'src/audio.js'), 'utf8'));
const engineSrc = stripModuleSyntax(readFileSync(join(root, 'src/engine.js'), 'utf8'));
const hd2dSrc = stripModuleSyntax(readFileSync(join(root, 'src/hd2d.js'), 'utf8'));
const rendererSrc = stripModuleSyntax(readFileSync(join(root, 'src/renderer.js'), 'utf8'));
const mainSrc = stripModuleSyntax(readFileSync(join(root, 'src/main.js'), 'utf8'));

const assetsInlineSrc = `
const sprites = [...new Set([
  'battle_bg_vertical',
  ...HEROES.flatMap(({ sprite, portrait }) => [sprite, portrait]),
  ...ROUNDS.flatMap(({ enemies }) => enemies.map(({ sprite }) => sprite)),
])];

const spritePath = (name) => window.__EMBEDDED__.sprites[name];
const iconPath = (name) => window.__EMBEDDED__.icons[name];

function image(src, label) {
  return new Promise((resolve, reject) => {
    const asset = new Image();
    asset.onload = () => resolve(asset);
    asset.onerror = () => reject(new Error('Could not load ' + label));
    asset.src = src;
  });
}

async function sheet(name) {
  const art = await image(window.__EMBEDDED__.vfxPng[name], 'vfx/' + name + '.png');
  const data = window.__EMBEDDED__.vfxJson[name];
  if (!data) throw new Error('Could not load vfx/' + name + '.json');
  const { fps, pivot } = data.meta.pixelfx;
  let duration = 0;
  const frames = data.frames.map(({ frame, duration: milliseconds }) => {
    duration += milliseconds ?? 1000 / fps;
    return { ...frame, until: duration };
  });
  if (!frames.length || pivot.length !== 2 || !duration) throw new Error('Invalid effect: ' + name);
  return { image: art, frames, duration, pivot };
}

async function loadAssets(report) {
  const results = {
    sprites: {},
    icons: {},
    effects: {},
    doll: { manifest: window.__EMBEDDED__.doll.manifest, body: {}, capes: {}, outfits: {}, hair: {}, headgear: {}, weapons: {} },
    mobs: { manifest: window.__EMBEDDED__.mobs.manifest, parts: {} },
    hd2d: { a: {}, b: {}, aw: {}, bw: {} },
  };
  const dollGroups = ['body', 'capes', 'outfits', 'hair', 'headgear', 'weapons'];
  for (const mobId of Object.keys(window.__EMBEDDED__.mobs.manifest)) results.mobs.parts[mobId] = {};
  const tasks = [
    ...sprites.map((name) => [results.sprites, name, () => image(spritePath(name), 'sprites/' + name)]),
    ...Object.keys(ABILITIES).map((name) => [results.icons, name, () => image(iconPath(name), 'icons/' + name)]),
    ...VFX.map((name) => [results.effects, name, () => sheet(name)]),
    [results.hd2d.a, 'rgb', () => image(window.__EMBEDDED__.hd2d.a.rgb, 'hd2d/stage_a.png')],
    [results.hd2d.a, 'depth', () => image(window.__EMBEDDED__.hd2d.a.depth, 'hd2d/stage_a_depth.png')],
    [results.hd2d.b, 'rgb', () => image(window.__EMBEDDED__.hd2d.b.rgb, 'hd2d/stage_b.png')],
    [results.hd2d.b, 'depth', () => image(window.__EMBEDDED__.hd2d.b.depth, 'hd2d/stage_b_depth.png')],
    [results.hd2d.aw, 'rgb', () => image(window.__EMBEDDED__.hd2d.aw.rgb, 'hd2d/stage_a_wide.png')],
    [results.hd2d.aw, 'depth', () => image(window.__EMBEDDED__.hd2d.aw.depth, 'hd2d/stage_a_wide_depth.png')],
    [results.hd2d.bw, 'rgb', () => image(window.__EMBEDDED__.hd2d.bw.rgb, 'hd2d/stage_b_wide.png')],
    [results.hd2d.bw, 'depth', () => image(window.__EMBEDDED__.hd2d.bw.depth, 'hd2d/stage_b_wide_depth.png')],
    ...dollGroups.flatMap((group) =>
      Object.entries(window.__EMBEDDED__.doll[group]).map(([name, src]) =>
        [results.doll[group], name, () => image(src, 'doll/' + group + '/' + name)])),
    ...Object.entries(window.__EMBEDDED__.mobs.parts).flatMap(([mobId, parts]) =>
      Object.entries(parts).map(([part, src]) =>
        [results.mobs.parts[mobId], part, () => image(src, 'mobs/' + mobId + '/' + part)])),
  ];
  let finished = 0;
  await Promise.all(tasks.map(async ([bucket, name, load]) => {
    bucket[name] = await load();
    report(++finished / tasks.length);
  }));
  return results;
}
`;

// Safe scoped IIFE bundle (zero global collisions, zero ESM CORS restriction on file://)
const bundleJs = `
window.__EMBEDDED__ = ${JSON.stringify(embedded)};
(function() {
  const { SPEEDS, ABILITIES, DOLL_CATALOG, HEROES, ROUNDS, ENEMY_MOVES, VFX, rateMedals } = (function() {
${dataSrc}
    return { SPEEDS, ABILITIES, DOLL_CATALOG, HEROES, ROUNDS, ENEMY_MOVES, VFX, rateMedals };
  })();

  const { loadAssets, iconPath, spritePath } = (function() {
${assetsInlineSrc}
    return { loadAssets, iconPath, spritePath };
  })();

  const { BattleAudio } = (function() {
${audioSrc}
    return { BattleAudio };
  })();

  const { Battle } = (function() {
${engineSrc}
    return { Battle };
  })();

  const { Hd2dStage } = (function() {
${hd2dSrc}
    return { Hd2dStage };
  })();

  const { Renderer } = (function() {
${rendererSrc}
    return { Renderer };
  })();

  (function() {
${mainSrc}
  })();
})();
`.replace(/<\/script>/gi, '<\\/script>');

let standalone = html
  .replace(/<link rel="icon" href="\.\/assets\/icon\.svg" type="image\/svg\+xml">/, `<link rel="icon" href="${iconSvgUri}" type="image/svg+xml">`)
  .replace(/<link rel="stylesheet" href="\.\/styles\.css">/, `<style>\n${css}\n  </style>`)
  .replace(/<script type="module" src="\.\/src\/main\.js"><\/script>/, '')
  .replace(/<\/body>/, `  <script>\n${bundleJs}\n  </script>\n</body>`);

const outPath = resolve(root, 'chronicle-keeper.html');
writeFileSync(outPath, standalone, 'utf8');
const mb = (Buffer.byteLength(standalone, 'utf8') / (1024 * 1024)).toFixed(2);
console.log(`Built standalone single-file game: ${outPath} (${mb} MB)`);
