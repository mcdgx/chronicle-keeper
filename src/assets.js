import { ABILITIES, DOLL_CATALOG, HEROES, ROUNDS, VFX } from './data.js';

const sprites = [...new Set([
  'battle_bg_vertical',
  ...HEROES.flatMap(({ sprite, portrait }) => [sprite, portrait]),
  ...ROUNDS.flatMap(({ enemies }) => enemies.map(({ sprite }) => sprite)),
])];

export const spritePath = (name) => './assets/sprites/' + name + '.png';
export const iconPath = (name) => './assets/icons/' + name + '.png';
const dollPath = (group, name) => './assets/doll/' + group + '/' + name + '.png';
const mobPath = (mob, part) => './assets/mobs/' + mob + '/' + part + '.png';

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
  const response = await fetch(path);
  if (!response.ok) throw new Error('Could not load ' + path);
  return response.json();
}

async function sheet(name) {
  const path = './assets/vfx/' + name;
  const [art, response] = await Promise.all([image(path + '.png'), fetch(path + '.json')]);
  if (!response.ok) throw new Error('Could not load ' + path + '.json');
  const data = await response.json();
  const { fps, pivot } = data.meta.pixelfx;
  let duration = 0;
  const frames = data.frames.map(({ frame, duration: milliseconds }) => {
    duration += milliseconds ?? 1000 / fps;
    return { ...frame, until: duration };
  });
  if (!frames.length || pivot.length !== 2 || !duration) throw new Error('Invalid effect: ' + name);
  return { image: art, frames, duration, pivot };
}

export async function loadAssets(report) {
  const results = {
    sprites: {},
    icons: {},
    effects: {},
    doll: { manifest: null, body: {}, capes: {}, outfits: {}, hair: {}, headgear: {}, weapons: {} },
    mobs: { manifest: null, parts: {} },
    hd2d: { a: {}, b: {}, aw: {}, bw: {} },
  };
  const mobManifest = await json('./assets/mobs/manifest.json');
  results.mobs.manifest = mobManifest;
  for (const mobId of Object.keys(mobManifest)) results.mobs.parts[mobId] = {};

  const tasks = [
    ...sprites.map((name) => [results.sprites, name, () => image(spritePath(name))]),
    ...Object.keys(ABILITIES).map((name) => [results.icons, name, () => image(iconPath(name))]),
    ...VFX.map((name) => [results.effects, name, () => sheet(name)]),
    [results.hd2d.a, 'rgb', () => image('./assets/hd2d/stage_a.png')],
    [results.hd2d.a, 'depth', () => image('./assets/hd2d/stage_a_depth.png')],
    [results.hd2d.b, 'rgb', () => image('./assets/hd2d/stage_b.png')],
    [results.hd2d.b, 'depth', () => image('./assets/hd2d/stage_b_depth.png')],
    [results.hd2d.aw, 'rgb', () => image('./assets/hd2d/stage_a_wide.png')],
    [results.hd2d.aw, 'depth', () => image('./assets/hd2d/stage_a_wide_depth.png')],
    [results.hd2d.bw, 'rgb', () => image('./assets/hd2d/stage_b_wide.png')],
    [results.hd2d.bw, 'depth', () => image('./assets/hd2d/stage_b_wide_depth.png')],
    [results.doll, 'manifest', () => json('./assets/doll/manifest.json')],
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
