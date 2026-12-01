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

let studio = null;
try {
  const raw = JSON.parse(readFileSync(join(root, 'studio/overrides.json'), 'utf8'));
  studio = raw && typeof raw === 'object' && Object.hasOwn(raw, 'gameData')
    ? { gameData: raw.gameData ?? null, mobManifest: raw.mobManifest ?? null }
    : { gameData: raw, mobManifest: null };
} catch (error) {
  if (error.code !== 'ENOENT') throw error;
}

const embedded = {
  studio,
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

const modules = ['data', 'assets', 'audio', 'engine', 'hd2d', 'renderer', 'main'];
const exportsByModule = {
  assets: 'loadAssets, loadSavedStudio, loadSavedGameData, moveIcon, spritePath, readStudioDraft, GAME_DRAFT_KEY, MOB_DRAFT_KEY',
  audio: 'BattleAudio',
  engine: 'Battle',
  hd2d: 'Hd2dStage',
  renderer: 'Renderer',
};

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
  .replace(/<link rel="stylesheet" href="\.\/styles\.css">/, `<style>\n${css}\n  </style>`)
  .replace(/<script type="module" src="\.\/src\/main\.js"><\/script>/, '')
  .replace(/<\/body>/, () => `  <script>\n${bundleJs}\n  </script>\n</body>`);

const outPath = resolve(root, 'chronicle-keeper.html');
writeFileSync(outPath, standalone, 'utf8');
const mb = (Buffer.byteLength(standalone, 'utf8') / (1024 * 1024)).toFixed(2);
console.log(`Built standalone single-file game: ${outPath} (${mb} MB)`);
