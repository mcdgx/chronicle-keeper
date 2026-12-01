import { DOLL_CATALOG, HERO_ART, ICONS, MOB_ART, VFX, applyMobEdits } from './data.js';

const embedded = typeof packedAssets === 'undefined' ? null : packedAssets;
const sprites = ['battle_bg_vertical', ...HERO_ART, ...MOB_ART];
export const spritePath = (name) => embedded?.sprites[name] ?? './assets/sprites/' + name + '.png';
export const iconPath = (name) => embedded?.icons[name] ?? './assets/icons/' + name + '.png';
export const moveIcon = (key, move) => iconPath(move.icon ?? (ICONS.includes(key) ? key :
  ({ 'frost-nova': 'blizzara', thunderclap: 'thundara', meteor: 'sb_sera', 'flame-pillar': 'sb_sera',
    'double-slash': 'armor_break', heal: 'curaga', 'heal-aoe': 'sb_lyra' })[move.effect] ??
  (move.kind === 'guard' || move.kind === 'buff' ? 'defend' : 'attack')));
const dollPath = (group, name) => embedded?.doll[group][name] ?? './assets/doll/' + group + '/' + name + '.png';
const mobPath = (mob, part) => embedded?.mobs.parts[mob][part] ?? './assets/mobs/' + mob + '/' + part + '.png';

export const GAME_DRAFT_KEY = 'ck_studio_draft';
export const MOB_DRAFT_KEY = 'ck_studio_mob_draft';
export function readStudioDraft(key) {
  try {
    return JSON.parse(localStorage.getItem(key));
  } catch {
    return null;
  }
}

export async function loadSavedStudio() {
  if (embedded) return embedded.studio ?? (embedded.overrides ? { gameData: embedded.overrides, mobManifest: null } : null);
  const response = await fetch('./studio/overrides.json', { cache: 'no-store' });
  if (response.status === 204 || response.status === 404) return null;
  if (!response.ok) throw new Error('Could not load saved Studio edits.');
  const raw = await response.json();
  if (raw && typeof raw === 'object' && Object.hasOwn(raw, 'gameData')) {
    return { gameData: raw.gameData ?? null, mobManifest: raw.mobManifest ?? null };
  }
  return { gameData: raw, mobManifest: null };
}

export async function loadSavedGameData() {
  const saved = await loadSavedStudio();
  return saved?.gameData ?? null;
}

const DOLL_GROUPS = [
  ['capes', DOLL_CATALOG.cape],
  ['outfits', DOLL_CATALOG.outfit],
  ['hair', DOLL_CATALOG.hair],
  ['headgear', DOLL_CATALOG.headgear],
  ['weapons', DOLL_CATALOG.weapon],
];

function image(path) {
  return new Promise((resolve, reject) => {
    const asset = new Image();
    asset.onload = () => resolve(asset);
    asset.onerror = () => reject(new Error('Could not load ' + path));
    asset.src = path;
  });
}

async function json(path) {
  const response = await fetch(path, { cache: 'no-store' });
  if (!response.ok) throw new Error('Could not load ' + path);
  return response.json();
}

async function sheet(name) {
  const path = './assets/vfx/' + name;
  const [art, data] = await Promise.all([
    image(embedded?.vfxPng[name] ?? path + '.png'),
    embedded ? embedded.vfxJson[name] : json(path + '.json'),
  ]);
  const { fps, pivot } = data.meta.pixelfx;
  let duration = 0;
  const frames = data.frames.map(({ frame, duration: milliseconds }) => {
    duration += milliseconds ?? 1000 / fps;
    return { ...frame, until: duration };
  });
  if (!frames.length || pivot.length !== 2 || !duration) throw new Error('Invalid effect: ' + name);
  return { image: art, frames, duration, pivot };
}

export async function loadAssets(report = () => {}, mobEdits = null) {
  const results = {
    sprites: {},
    icons: {},
    effects: {},
    doll: { manifest: null, body: {}, capes: {}, outfits: {}, hair: {}, headgear: {}, weapons: {} },
    mobs: { manifest: null, parts: {} },
    hd2d: { a: {}, b: {}, aw: {}, bw: {} },
  };
  const mobManifest = embedded?.mobs.manifest ?? await json('./assets/mobs/manifest.json');
  results.mobs.manifest = applyMobEdits(mobManifest, mobEdits);
  for (const mobId of Object.keys(mobManifest)) results.mobs.parts[mobId] = {};

  const tasks = [
    ...sprites.map((name) => [results.sprites, name, () => image(spritePath(name))]),
    ...ICONS.map((name) => [results.icons, name, () => image(iconPath(name))]),
    ...VFX.map((name) => [results.effects, name, () => sheet(name)]),
    ...Object.entries({ a: 'a', b: 'b', aw: 'a_wide', bw: 'b_wide' }).flatMap(([key, stage]) => [
      [results.hd2d[key], 'rgb', () => image(embedded?.hd2d[key].rgb ?? './assets/hd2d/stage_' + stage + '.png')],
      [results.hd2d[key], 'depth', () => image(embedded?.hd2d[key].depth ?? './assets/hd2d/stage_' + stage + '_depth.png')],
    ]),
    [results.doll, 'manifest', () => embedded?.doll.manifest ?? json('./assets/doll/manifest.json')],
    [results.doll.body, 'base', () => image(dollPath('body', 'base'))],
    ...DOLL_GROUPS.flatMap(([group, items]) =>
      items.map(({ id }) => [results.doll[group], id, () => image(dollPath(group, id))])),
    ...Object.entries(mobManifest).flatMap(([mobId, cfg]) =>
      cfg.layers.map((part) => [results.mobs.parts[mobId], part, () => image(mobPath(mobId, part))])),
  ];
  let finished = 0;
  await Promise.all(tasks.map(async ([bucket, name, load]) => {
    bucket[name] = await load();
    report(++finished / tasks.length);
  }));
  return results;
}
