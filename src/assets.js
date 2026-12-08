import { DOLL_CATALOG, HERO_ART, ICONS, MOB_ART, VFX, applyMobEdits, sanitizeMobEdits } from './data.js';
import { LIVE_PIXELFX_META, isLivePixelfx } from './pixelfx-live.js';
import { getWebglVfxDuration, isWebglVfx } from './webgl-vfx.js';

const embedded = typeof packedAssets === 'undefined' ? null : packedAssets;
const sprites = ['battle_bg_vertical', ...HERO_ART, ...MOB_ART];
export const spritePath = (name) => embedded?.sprites[name] ?? './assets/sprites/' + name + '.png';
export const iconPath = (name) => embedded?.icons[name] ?? './assets/icons/' + name + '.png';
export const moveIcon = (key, move) => iconPath(move.icon ?? (key === 'sb_ronin' ? 'sb_kael' : key === 'sb_vex' ? 'armor_break' : key === 'sb_lucian' ? 'aegis_guard' : ICONS.includes(key) ? key :
  ({ 'frost-nova': 'blizzara', 'frost-shard': 'blizzara', 'glacier-spike': 'blizzara', 'glacial-hailstorm': 'blizzara',
    thunderclap: 'thundara', 'spark-jolt': 'thundara', 'volt-surge': 'thundara', 'thunder-tempest': 'thundara', 'sky-judgment': 'thundara',
    'volt-orb': 'thundara', 'chain-surge': 'thundara', 'thunder-ring': 'thundara',
    meteor: 'sb_sera', 'flame-pillar': 'sb_sera', 'ember-snap': 'sb_sera', 'blaze-burst': 'sb_sera', 'phoenix-sweep': 'sb_sera', 'basilisk-fire-breath': 'sb_sera', 'pyre-cleave-fx': 'sb_sera', 'comet-shower-cast': 'sb_sera', 'ancient-magic': 'sb_sera', 'grand-trinity': 'sb_sera',
    'double-slash': 'armor_break', 'triple-slash-fx': 'armor_break', 'gale-slice': 'sb_kael', 'gale-slice-cut': 'sb_kael', 'windbind-snare': 'sb_kael', 'squall-sweep': 'sb_kael', 'haste-tailwind': 'haste', 'tempest-cyclone': 'sb_kael', 'razor-gale': 'sb_kael', 'windbreaker-charge': 'sb_kael',
    'stone-jab': 'power_break', 'quake-pillar': 'power_break', 'titan-avalanche': 'power_break', earthsplitter: 'power_break',
    'gaia-cleave': 'power_break', 'meteor-crag': 'power_break', 'seismic-fissure': 'power_break', 'monolith-impale': 'power_break', 'bedrock-bastion': 'aegis_guard',
    'glimmer-ray': 'aegis_guard', 'radiant-lance': 'aegis_guard', 'seraph-radiance': 'aegis_guard', 'soulblade-judgment': 'aegis_guard', 'holy-smite-fx': 'aegis_guard', 'sovereign-blade-strike': 'aegis_guard', 'holy-revival': 'sb_lyra', 'lotus-reckoning': 'sb_alden',
    'shadow-needle': 'armor_break', 'umbral-rend': 'armor_break', 'eclipse-cataclysm': 'armor_break', 'pilfer-fx': 'armor_break',
    'spear-pierce': 'frost_jump', 'ice-fang-fx': 'frost_jump', 'staff-hit': 'haste', 'blunt-strike': 'power_break',
    'knife-slice': 'armor_break', 'guard-block': 'defend',
    'ck-sword-cleave': 'attack', 'ck-crescent-cleave': 'attack', 'ck-cross-rend': 'armor_break',
    'ck-piercing-lance': 'frost_jump', 'ck-whirlwind-reap': 'armor_break', 'ck-heavy-sunder': 'power_break',
    'ck-claw-rend': 'armor_break', 'ck-blunt-crush': 'power_break', 'ck-dagger-flurry': 'armor_break',
    'ck-spear-pierce': 'frost_jump', 'ck-staff-strike': 'haste', 'ck-bow-shot': 'sb_kael',
    'ck-axe-cleave': 'power_break', 'ck-whip-lash': 'armor_break', 'ck-fist-combo': 'power_break',
    'ck-bench-rime-shatter': 'blizzara', 'ck-bench-volt-judgment': 'thundara', 'ck-bench-gale-rend': 'sb_kael',
    'ck-bench-solstice-lance': 'aegis_guard', 'ck-bench-abyssal-rend': 'armor_break',
    heal: 'curaga', 'mend-dew': 'curaga', 'verdant-grace': 'curaga', 'blossom-canopy': 'sb_lyra',
    'heal-aoe': 'sb_lyra', 'spring-mist': 'sb_lyra', 'tidal-surge': 'sb_lyra', 'moonlit-rain': 'sb_lyra' })[move.effect] ??
  (move.kind === 'guard' || move.kind === 'buff' ? 'defend' : 'attack')));
const dollPath = (group, name) => embedded?.doll[group][name] ?? './assets/doll/' + group + '/' + name + '.png';
const mobPath = (mob, part) => embedded?.mobs.parts[mob][part] ?? './assets/mobs/' + mob + '/' + part + '.png';
export const atlasPath = (name) => embedded?.atlas?.[name] ?? './assets/atlas/' + name + '.png';

export const GAME_DRAFT_KEY = 'ck_studio_draft';
export const MOB_DRAFT_KEY = 'ck_studio_mob_draft';
export const GAME_BASE_KEY = 'ck_studio_base';
export const MOB_BASE_KEY = 'ck_studio_mob_base';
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
  const response = await fetch(path);
  if (!response.ok) throw new Error('Could not load ' + path);
  return response.json();
}

async function sheet(name) {
  if (isWebglVfx(name)) {
    return {
      webglVfx: true,
      name,
      duration: getWebglVfxDuration(name) * 1000,
      pivot: [0, 0],
    };
  }
  if (isLivePixelfx(name)) {
    const meta = LIVE_PIXELFX_META[name];
    return {
      livePixelfx: true,
      splitBloom: Boolean(meta.splitBloom),
      name,
      duration: meta.durationMs,
      pivot: meta.pivot,
      w: meta.w,
      h: meta.h,
    };
  }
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

async function stageSheet(name) {
  const path = './assets/stages/fx/' + name;
  const [art, data] = await Promise.all([
    image(embedded?.stageFxPng?.[name] ?? path + '.png'),
    embedded?.stageFxJson?.[name] ? embedded.stageFxJson[name] : json(path + '.json'),
  ]);
  const { fps, pivot } = data.meta.pixelfx;
  let duration = 0;
  const frames = data.frames.map(({ frame, duration: milliseconds }) => {
    duration += milliseconds ?? 1000 / fps;
    return { ...frame, until: duration };
  });
  if (!frames.length || pivot.length !== 2 || !duration) throw new Error('Invalid stage effect: ' + name);
  return { image: art, frames, duration, pivot };
}

export async function loadAssets(report = () => {}, mobEdits = null, options = {}) {
  const studioFast = Boolean(options?.fastBoot ?? options?.studioFast) && !embedded;
  const STAGE_IDS = ['woodlands', 'citadel_bridge', 'citadel_sanctum', 'mire', 'caverns', 'passage', 'ruins', 'sentinel_ruins'];
  const STAGE_LAYERS = ['sky', 'bg_far', 'bg_mid', 'ground', 'ground_normal', 'fg_frame'];
  const STAGE_FX = [
    'stage-brazier-flame', 'stage-woodlands-ambient', 'stage-woodlands-lantern',
    'stage-citadel-mist', 'stage-sanctum-embers', 'stage-puddle-ripple',
  ];
  const INITIAL_STAGE_ID = 'woodlands';
  const INITIAL_STAGE_FX = ['stage-brazier-flame', 'stage-woodlands-ambient', 'stage-woodlands-lantern'];
  const results = {
    sprites: {},
    icons: {},
    effects: {},
    vfxImages: {},
    webglTextures: {},
    stageFx: {},
    atlas: {},
    doll: { manifest: null, body: {}, capes: {}, outfits: {}, hair: {}, headgear: {}, weapons: {} },
    heroRig: { manifest: null, parts: {} },
    mobs: { manifest: null, parts: {} },
    stages: Object.fromEntries(STAGE_IDS.map((id) => [id, { parts: {} }])),
  };

  if (!studioFast) {
    const [mobManifest, heroRigManifest, ...stageRigs] = await Promise.all([
      embedded?.mobs.manifest ?? json('./assets/mobs/manifest.json?v=17'),
      embedded?.heroRig?.manifest ?? json('./assets/hero-rig/manifest.json?v=17'),
      ...STAGE_IDS.map((id) => embedded?.stages?.[id]?.rig ?? json('./assets/stages/' + id + '/rig.json')),
    ]);
    results.mobs.manifest = applyMobEdits(mobManifest, sanitizeMobEdits(mobManifest, mobEdits));
    results.heroRig.manifest = heroRigManifest;
    for (const mobId of Object.keys(mobManifest)) results.mobs.parts[mobId] = {};
    STAGE_IDS.forEach((id, idx) => { results.stages[id].rig = stageRigs[idx]; });

    const stagePartTasks = STAGE_IDS.flatMap((id) => {
      const rig = results.stages[id].rig;
      const hd3dParts = (rig?.hd2d3d?.layers ?? []).flatMap((l) => [l.part, l.normal]).filter(Boolean);
      const partNames = [...new Set([...(rig?.midRig?.layers ?? []), ...(rig?.fgRig?.layers ?? []), ...hd3dParts])];
      return partNames.map((part) => [
        results.stages[id].parts, part,
        () => image(embedded?.stages?.[id]?.parts?.[part] ?? './assets/stages/' + id + '/parts/' + part + '.png'),
      ]);
    });

    const tasks = [
      ...sprites.map((name) => [results.sprites, name, () => image(spritePath(name))]),
      ...['sunlit_glade', 'citadel_of_ash'].map((name) => [results.atlas, name, () => image(atlasPath(name))]),
      ...ICONS.map((name) => [results.icons, name, () => image(iconPath(name))]),
      ...VFX.map((name) => [results.effects, name, () => sheet(name)]),
      ...['sovereign-giant-sword-xl', 'sovereign-giant-sword-diag'].map((name) => [
        results.vfxImages, name,
        () => image(embedded?.vfxPng[name] ?? './assets/vfx/' + name + '.png'),
      ]),
      ...['webgl-noise-rgba', 'webgl-magic-circle'].map((name) => [
        results.webglTextures,
        name,
        () => image(embedded?.vfxPng?.[name] ?? './assets/vfx/' + name + '.png'),
      ]),
      ...STAGE_FX.map((name) => [results.stageFx, name, () => stageSheet(name)]),
      ...STAGE_IDS.flatMap((id) => [
        [results.stages[id], 'manifest', () => embedded?.stages?.[id]?.manifest ?? json('./assets/stages/' + id + '/stage.json')],
        ...STAGE_LAYERS.map((layer) => [
          results.stages[id], layer,
          () => image(embedded?.stages?.[id]?.[layer] ?? './assets/stages/' + id + '/' + layer + '.png'),
        ]),
      ]),
      ...stagePartTasks,
      [results.doll, 'manifest', () => embedded?.doll.manifest ?? json('./assets/doll/manifest.json')],
      [results.doll.body, 'base', () => image(dollPath('body', 'base'))],
      ...DOLL_GROUPS.flatMap(([group, items]) =>
        items.filter(({ rigOnly }) => !rigOnly).map(({ id }) => [results.doll[group], id, () => image(dollPath(group, id))])),
      ...(heroRigManifest?.parts ?? []).map((part) => [
        results.heroRig.parts, part,
        () => image(embedded?.heroRig?.parts?.[part] ?? './assets/hero-rig/parts/' + part + '.png?v=12'),
      ]),
      ...Object.entries(mobManifest).flatMap(([mobId, cfg]) =>
        cfg.layers.map((part) => [
          results.mobs.parts[mobId],
          part,
          () => image(mobPath(mobId, part)).catch(() => {
            console.warn('[assets] Missing mob part:', mobId, part);
            return null;
          }),
        ])),
    ];
    let finished = 0;
    await Promise.all(tasks.map(async ([bucket, name, load]) => {
      bucket[name] = await load();
      report(++finished / tasks.length);
    }));
    results.ensureEffect = async (name) => results.effects[name] ?? null;
    results.ensureStage = async (id) => results.stages[id] ?? null;
    results.ensureMob = async (id) => results.mobs.parts[id] ?? null;
    results.ensureAll = async () => results;
    return results;
  }

  const [mobManifest, heroRigManifest, woodlandsRig, dollManifest] = await Promise.all([
    json('./assets/mobs/manifest.json?v=17'),
    json('./assets/hero-rig/manifest.json?v=17'),
    json('./assets/stages/' + INITIAL_STAGE_ID + '/rig.json'),
    json('./assets/doll/manifest.json'),
  ]);
  results.mobs.manifest = applyMobEdits(mobManifest, sanitizeMobEdits(mobManifest, mobEdits));
  results.heroRig.manifest = heroRigManifest;
  results.doll.manifest = dollManifest;
  for (const mobId of Object.keys(mobManifest)) results.mobs.parts[mobId] = {};
  results.stages[INITIAL_STAGE_ID].rig = woodlandsRig;

  for (const name of VFX) {
    if (isWebglVfx(name) || isLivePixelfx(name)) {
      results.effects[name] = await sheet(name);
    }
  }

  const stagePartsFor = (id, rig) => {
    const hd3dParts = (rig?.hd2d3d?.layers ?? []).flatMap((l) => [l.part, l.normal]).filter(Boolean);
    const partNames = [...new Set([...(rig?.midRig?.layers ?? []), ...(rig?.fgRig?.layers ?? []), ...hd3dParts])];
    return partNames.map((part) => [
      results.stages[id].parts, part,
      () => image('./assets/stages/' + id + '/parts/' + part + '.png'),
    ]);
  };

  const initialSprites = ['battle_bg_vertical', ...HERO_ART];
  const initialTasks = [
    ...initialSprites.map((name) => [results.sprites, name, () => image(spritePath(name))]),
    ...['sunlit_glade', 'citadel_of_ash'].map((name) => [results.atlas, name, () => image(atlasPath(name))]),
    ...ICONS.map((name) => [results.icons, name, () => image(iconPath(name))]),
    ...['sovereign-giant-sword-xl', 'sovereign-giant-sword-diag'].map((name) => [
      results.vfxImages, name, () => image('./assets/vfx/' + name + '.png'),
    ]),
    ...['webgl-noise-rgba', 'webgl-magic-circle'].map((name) => [
      results.webglTextures, name, () => image('./assets/vfx/' + name + '.png'),
    ]),
    ...INITIAL_STAGE_FX.map((name) => [results.stageFx, name, () => stageSheet(name)]),
    [results.stages[INITIAL_STAGE_ID], 'manifest', () => json('./assets/stages/' + INITIAL_STAGE_ID + '/stage.json')],
    ...STAGE_LAYERS.map((layer) => [
      results.stages[INITIAL_STAGE_ID], layer, () => image('./assets/stages/' + INITIAL_STAGE_ID + '/' + layer + '.png'),
    ]),
    ...stagePartsFor(INITIAL_STAGE_ID, woodlandsRig),
    [results.doll.body, 'base', () => image(dollPath('body', 'base'))],
    ...DOLL_GROUPS.flatMap(([group, items]) =>
      items.filter(({ rigOnly }) => !rigOnly).map(({ id }) => [results.doll[group], id, () => image(dollPath(group, id))])),
    ...(heroRigManifest?.parts ?? []).map((part) => [
      results.heroRig.parts, part, () => image('./assets/hero-rig/parts/' + part + '.png?v=12'),
    ]),
  ];
  let finished = 0;
  await Promise.all(initialTasks.map(async ([bucket, name, load]) => {
    bucket[name] = await load();
    report(++finished / initialTasks.length);
  }));

  const effectPromises = new Map();
  const stagePromises = new Map();
  const stageFxPromises = new Map();
  const mobPromises = new Map();
  const mobArtSet = new Set(MOB_ART);
  const vfxSet = new Set(VFX);
  let allPromise = null;

  const ensureStageFx = (name) => {
    if (!name) return Promise.resolve(null);
    if (results.stageFx[name]) return Promise.resolve(results.stageFx[name]);
    if (!stageFxPromises.has(name)) {
      stageFxPromises.set(name, stageSheet(name).then((s) => {
        results.stageFx[name] = s;
        return s;
      }).catch(() => null));
    }
    return stageFxPromises.get(name);
  };

  results.ensureEffect = (name) => {
    if (!name) return Promise.resolve(null);
    if (results.effects[name]) return Promise.resolve(results.effects[name]);
    if (!vfxSet.has(name) && !isWebglVfx(name) && !isLivePixelfx(name)) return Promise.resolve(null);
    if (!effectPromises.has(name)) {
      effectPromises.set(name, sheet(name).then((s) => {
        results.effects[name] = s;
        return s;
      }).catch(() => null));
    }
    return effectPromises.get(name);
  };

  results.ensureStage = (stageId) => {
    if (!stageId || !STAGE_IDS.includes(stageId)) return Promise.resolve(null);
    const st = results.stages[stageId];
    if (st?.manifest && st?.ground && st?.rig) return Promise.resolve(st);
    if (!stagePromises.has(stageId)) {
      stagePromises.set(stageId, (async () => {
        if (!st.rig) st.rig = await json('./assets/stages/' + stageId + '/rig.json');
        const partTasks = stagePartsFor(stageId, st.rig);
        await Promise.all([
          st.manifest ? Promise.resolve() : json('./assets/stages/' + stageId + '/stage.json').then((m) => { st.manifest = m; }),
          ...STAGE_LAYERS.map((layer) => st[layer] ? Promise.resolve() : image('./assets/stages/' + stageId + '/' + layer + '.png').then((img) => { st[layer] = img; })),
          ...partTasks.map(([bucket, part, load]) => bucket[part] ? Promise.resolve() : load().then((img) => { bucket[part] = img; })),
          ...STAGE_FX.map((fx) => ensureStageFx(fx)),
        ]);
        return st;
      })().catch(() => st));
    }
    return stagePromises.get(stageId);
  };

  results.ensureMob = (mobId) => {
    if (!mobId) return Promise.resolve(null);
    const cfg = mobManifest[mobId];
    if (!cfg) return Promise.resolve(null);
    const parts = results.mobs.parts[mobId];
    const allLoaded = cfg.layers.every((part) => Object.hasOwn(parts, part)) && (!mobArtSet.has(mobId) || Object.hasOwn(results.sprites, mobId));
    if (allLoaded) return Promise.resolve(parts);
    if (!mobPromises.has(mobId)) {
      mobPromises.set(mobId, Promise.all([
        ...cfg.layers.map((part) => Object.hasOwn(parts, part)
          ? Promise.resolve()
          : image(mobPath(mobId, part)).then((img) => { parts[part] = img; }).catch(() => {
              console.warn('[assets] Missing mob part:', mobId, part);
              parts[part] = null;
            })),
        mobArtSet.has(mobId) && !Object.hasOwn(results.sprites, mobId)
          ? image(spritePath(mobId)).then((img) => { results.sprites[mobId] = img; }).catch(() => {
              console.warn('[assets] Missing mob sprite:', mobId);
              results.sprites[mobId] = null;
            })
          : Promise.resolve(),
      ]).then(() => parts));
    }
    return mobPromises.get(mobId);
  };

  results.ensureAll = ({ concurrency = 4 } = {}) => {
    if (allPromise) return allPromise;
    const queue = [
      ...Object.keys(mobManifest).map((id) => () => results.ensureMob(id)),
      ...STAGE_IDS.filter((id) => id !== INITIAL_STAGE_ID).map((id) => () => results.ensureStage(id)),
      ...STAGE_FX.filter((fx) => !INITIAL_STAGE_FX.includes(fx)).map((fx) => () => ensureStageFx(fx)),
      ...VFX.filter((name) => !results.effects[name]).map((name) => () => results.ensureEffect(name)),
      ...['sunlit_glade', 'citadel_of_ash'].map((name) => () => results.atlas[name] ? Promise.resolve() : image(atlasPath(name)).then((img) => { results.atlas[name] = img; }).catch(() => null)),
    ];
    let cursor = 0;
    const worker = async () => {
      while (cursor < queue.length) {
        const job = queue[cursor++];
        await job();
      }
    };
    allPromise = Promise.all(Array.from({ length: Math.min(concurrency, queue.length) }, worker)).then(() => results);
    return allPromise;
  };

  return results;
}
