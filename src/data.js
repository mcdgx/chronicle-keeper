export const SPEEDS = [1, 2, 3, 5];

export let ABILITIES = {
  attack: { name: 'Attack', cast: .6, power: 1, effect: 'sword-slash', sound: 'slash' },
  defend: { name: 'Defend', cast: .6, kind: 'guard', target: 'self', sound: 'buff' },
  armor_break: {
    name: 'Armor Break', uses: 4, cast: .8, power: 1.35, status: 'armorBreak', duration: 15,
    effect: 'double-slash', sound: 'slash',
  },
  aegis_guard: {
    name: 'Aegis Guard', uses: 3, cast: .8, kind: 'buff', target: 'party', status: 'aegis',
    duration: 20, effect: 'heal-aoe', sound: 'buff',
  },
  blizzara: {
    name: 'Blizzara', uses: 6, cast: 1, power: 1.9, magic: true, elements: ['Ice'],
    effect: 'frost-nova', sound: 'ice',
  },
  thundara: {
    name: 'Thundara', uses: 6, cast: .9, power: 1.9, magic: true, elements: ['Lightning'],
    effect: 'thunderclap', sound: 'thunder',
  },
  frost_jump: {
    name: 'Frost Jump', uses: 6, cast: .85, power: 1.85, elements: ['Ice'], jump: true,
    effect: 'frost-nova', sound: 'ice',
  },
  power_break: {
    name: 'Power Break', uses: 4, cast: .75, power: 1.4, status: 'powerBreak', duration: 15,
    effect: 'double-slash', sound: 'slash',
  },
  curaga: {
    name: 'Curaga', uses: 6, cast: .8, kind: 'heal', target: 'ally', heal: 1650,
    effect: 'heal', sound: 'heal',
  },
  haste: {
    name: 'Haste', uses: 4, cast: .85, kind: 'buff', target: 'ally', status: 'haste',
    duration: 20, effect: 'heal', sound: 'buff',
  },
  sb_alden: {
    name: 'Cross-Blade Reckoning', label: 'Cross-Blade', cost: 100, cast: .8, power: 5.8,
    hits: 4, effect: 'double-slash', sound: 'slash',
  },
  sb_sera: {
    name: 'Astral Meteor', label: 'Meteor', cost: 100, cast: 1.3, power: 7.8,
    target: 'allEnemies', magic: true, elements: ['Fire'], effect: 'meteor', sound: 'thunder',
  },
  sb_kael: {
    name: 'Skybreaker Dive', label: 'Skybreaker', cost: 100, cast: 1.05, power: 5.1, hits: 3,
    elements: ['Ice', 'Wind'], jump: true, effect: 'double-slash', extra: 'frost-nova', sound: 'ice',
  },
  sb_lyra: {
    name: 'Sanctuary Hymn', label: 'Sanctuary', cost: 100, cast: 1, kind: 'heal',
    target: 'party', heal: 1400, status: 'regen', duration: 16, effect: 'heal-aoe', sound: 'heal',
  },
};

export const DOLL_CATALOG = {
  weapon: [
    { id: 'sword_knight_steel', label: 'Steel Sword' },
    { id: 'sword_flame_brand', label: 'Flame Brand' },
    { id: 'staff_sapphire_orb', label: 'Sapphire Staff' },
    { id: 'spear_dragoon_halberd', label: 'Dragoon Spear' },
    { id: 'staff_lunar_crescent', label: 'Lunar Staff' },
  ],
  outfit: [
    { id: 'knight_cobalt', label: 'Cobalt Knight' },
    { id: 'archmage_indigo', label: 'Indigo Mage' },
    { id: 'dragoon_emerald', label: 'Emerald Dragoon' },
    { id: 'cleric_ivory', label: 'Ivory Cleric' },
  ],
  headgear: [
    { id: 'none', label: 'None' },
    { id: 'hat_archmage_indigo', label: 'Wizard Hat' },
    { id: 'helm_dragoon_silver', label: 'Dragoon Helm' },
    { id: 'hood_cathedral_ivory', label: 'Cathedral Hood' },
    { id: 'helm_paladin_gold', label: 'Paladin Helm' },
  ],
  cape: [
    { id: 'none', label: 'No Cape' },
    { id: 'cape_crimson', label: 'Crimson Cape' },
    { id: 'scarf_emerald', label: 'Emerald Scarf' },
    { id: 'mantle_indigo', label: 'Indigo Mantle' },
  ],
  hair: [
    { id: 'alden_spiky', label: 'Spiky Brown' },
    { id: 'sera_auburn', label: 'Auburn' },
    { id: 'kael_dark', label: 'Dark Slate' },
    { id: 'lyra_blonde', label: 'Blonde' },
  ],
};

export let HEROES = [
  { id: 'alden', name: 'Alden', job: 'Knight', row: 'Front', hp: 3600, attack: 415,
    magic: 170, def: .22, res: .16, rate: 1, x: 198, y: 224, skills: ['armor_break', 'aegis_guard'],
    loadout: { cape: 'cape_crimson', outfit: 'knight_cobalt', hair: 'alden_spiky', headgear: 'none', weapon: 'sword_knight_steel' } },
  { id: 'sera', name: 'Sera', job: 'Black Mage', row: 'Back', hp: 2450, attack: 210,
    magic: 530, def: .12, res: .25, rate: .94, x: 228, y: 262, skills: ['blizzara', 'thundara'],
    loadout: { cape: 'mantle_indigo', outfit: 'archmage_indigo', hair: 'sera_auburn', headgear: 'hat_archmage_indigo', weapon: 'staff_sapphire_orb' } },
  { id: 'kael', name: 'Kael', job: 'Dragoon', row: 'Front', hp: 3100, attack: 450,
    magic: 220, def: .18, res: .15, rate: 1.16, x: 192, y: 300, skills: ['frost_jump', 'power_break'],
    loadout: { cape: 'scarf_emerald', outfit: 'dragoon_emerald', hair: 'kael_dark', headgear: 'helm_dragoon_silver', weapon: 'spear_dragoon_halberd' } },
  { id: 'lyra', name: 'Lyra', job: 'White Mage', row: 'Back', hp: 2600, attack: 225,
    magic: 400, def: .13, res: .23, rate: 1.04, x: 230, y: 340, skills: ['curaga', 'haste'],
    loadout: { cape: 'none', outfit: 'cleric_ivory', hair: 'lyra_blonde', headgear: 'hood_cathedral_ivory', weapon: 'staff_lunar_crescent' } },
].map((hero) => ({
  ...hero,
  sprite: 'hero_' + hero.id,
  portrait: 'portrait_' + hero.id,
  commands: ['attack', 'defend', ...hero.skills, 'sb_' + hero.id],
}));

export let ITEMS = {
  potion: { id: 'potion', name: 'Potion', qty: 5, kind: 'heal', power: 600, desc: 'Restore 600 HP to one ally.' },
  hi_potion: { id: 'hi_potion', name: 'Hi-Potion', qty: 3, kind: 'heal', power: 1500, desc: 'Restore 1,500 HP to one ally.' },
  ether: { id: 'ether', name: 'Ether', qty: 2, kind: 'restore', power: 2, desc: 'Restore up to 2 uses to each skill of one ally.' },
  phoenix_down: { id: 'phoenix_down', name: 'Phoenix Down', qty: 2, kind: 'revive', power: 30, desc: 'Revive a fallen ally with 30% HP.' },
  aegis_tonic: { id: 'aegis_tonic', name: 'Aegis Tonic', qty: 2, kind: 'aegis', power: 16, desc: 'Protect the party for 16 seconds.' },
};

const imp = {
  name: 'Cinder Imp', sprite: 'enemy_imp', hp: 1900, def: .13, res: .10, rate: .77,
  weak: ['Ice'], resist: ['Fire'], loot: 1, ai: ['Claw Swipe', 'Cinder Flame'],
};
const sentinel = {
  name: 'Iron Sentinel', sprite: 'enemy_sentinel', hp: 3600, def: .43, res: .14, rate: .68,
  weak: ['Lightning'], resist: [], loot: 2, ai: ['Iron Cleave', 'Shield Bash'],
};
const boss = {
  name: 'Ignis Rex, the Ashen Overlord', sprite: 'boss_ignis_wyrm', hp: 14500,
  def: .24, res: .18, rate: .91, weak: ['Ice'], resist: ['Fire'], loot: 5, boss: true,
  ai: ['Ashen Cleave', 'Citadel Flame', 'Ashen Cleave'],
};

export let ENEMY_TEMPLATES = { imp, sentinel, boss };

let roundSpecs = [
  { name: 'Cinder Gate', stage: 'bridge', enemies: [
    { template: 'imp', x: 66, y: 246, wideX: 112, wideY: 174 },
    { template: 'imp', x: 90, y: 314, wideX: 170, wideY: 204 },
  ] },
  { name: 'Iron Rampart', stage: 'bridge', enemies: [
    { template: 'sentinel', x: 66, y: 258, wideX: 112, wideY: 186 },
    { template: 'imp', hp: 2000, x: 92, y: 322, wideX: 178, wideY: 206 },
  ] },
  { name: 'Ignis Rex', stage: 'sanctum', enemies: [
    { template: 'boss', x: 76, y: 312, wideX: 136, wideY: 208 },
  ] },
];

export let ROUNDS;

export let ENEMY_MOVES = {
  'Claw Swipe': { power: 390, effect: 'sword-slash', sound: 'slash' },
  'Cinder Flame': { power: 490, magic: true, effect: 'flame-pillar', sound: 'thunder' },
  'Iron Cleave': { power: 660, effect: 'sword-slash', sound: 'slash' },
  'Shield Bash': { power: 570, effect: 'double-slash', sound: 'slash' },
  'Ashen Cleave': { power: 1020, effect: 'double-slash', sound: 'slash' },
  'Citadel Flame': { power: 1110, magic: true, effect: 'flame-pillar', sound: 'thunder' },
  'Inferno Breath': { power: 1420, magic: true, party: true, effect: 'meteor', sound: 'thunder' },
};

export const VFX = ['sword-slash', 'double-slash', 'frost-nova', 'thunderclap',
  'heal', 'heal-aoe', 'meteor', 'flame-pillar'];

export const SOUND_CUES = ['select', 'slash', 'ice', 'thunder', 'heal', 'buff', 'soul', 'warning', 'victory', 'defeat'];
export const ICONS = Object.keys(ABILITIES);
export const HERO_ART = [...new Set(HEROES.flatMap(({ sprite, portrait }) => [sprite, portrait]))];
export const MOB_ART = Object.values(ENEMY_TEMPLATES).map(({ sprite }) => sprite);
export const STATUS_NAMES = ['armorBreak', 'powerBreak', 'aegis', 'haste', 'regen', 'guard'];
export const ITEM_KINDS = ['heal', 'restore', 'revive', 'aegis'];
export const moveKind = (move) => move.kind ?? (move.magic ? 'magic' : 'damage');

const defaults = structuredClone({ HEROES, ABILITIES, ENEMY_MOVES, ROUNDS: roundSpecs, ITEMS, ENEMY_TEMPLATES });

export function exportGameData() {
  return structuredClone({ HEROES, ABILITIES, ENEMY_MOVES, ROUNDS: roundSpecs, ITEMS, ENEMY_TEMPLATES });
}

const isRecord = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
const idValid = (id) => typeof id === 'string' && /^[a-z][a-z0-9_-]{0,47}$/.test(id) &&
  !['constructor', 'prototype'].includes(id);
const known = (record, key) => typeof key === 'string' && Object.hasOwn(record, key);
const inRange = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const whole = (value, min, max) => Number.isInteger(value) && inRange(value, min, max);
const words = (value, max = 100) => typeof value === 'string' && value.length <= max;
const name = (value) => words(value) && Boolean(value.trim());
const optional = (value, check) => value === undefined || check(value);
const textList = (value) => Array.isArray(value) && value.length <= 100 && value.every(name);

function requireData(condition, message) {
  if (!condition) throw new Error(message);
}

function checkMove(key, move, enemy) {
  const label = 'Move "' + key + '"';
  requireData(isRecord(move) && (enemy ? name(key) && !['__proto__', 'constructor', 'prototype'].includes(key) : idValid(key)), label + ' has an invalid ID.');
  const kind = moveKind(move);
  requireData(['damage', 'magic', 'heal', 'buff', 'guard'].includes(kind) &&
    optional(move.name, name) && (enemy || name(move.name)) && optional(move.label, (v) => words(v, 48)) &&
    inRange(move.cast ?? (enemy ? .74 : NaN), .05, 30) &&
    optional(move.power, (v) => inRange(v, 0, 100000)) && optional(move.heal, (v) => whole(v, 0, 100000)) &&
    (!['damage', 'magic'].includes(kind) || move.power !== undefined) &&
    (kind !== 'heal' || move.heal !== undefined) &&
    optional(move.uses, (v) => whole(v, 0, 999)) && optional(move.cost, (v) => !enemy && whole(v, 1, 300)) &&
    !(move.uses !== undefined && move.cost !== undefined) &&
    optional(move.hits, (v) => whole(v, 1, 30)) && optional(move.elements, textList) &&
    optional(move.target, (v) => ['enemy', 'allEnemies', 'self', 'ally', 'party'].includes(v)) &&
    optional(move.status, (v) => STATUS_NAMES.includes(v)) &&
    optional(move.duration, (v) => inRange(v, 0, 300)) &&
    optional(move.effect, (v) => VFX.includes(v)) && optional(move.extra, (v) => VFX.includes(v)) &&
    optional(move.sound, (v) => SOUND_CUES.includes(v)) && optional(move.icon, (v) => ICONS.includes(v)) &&
    optional(move.jump, (v) => typeof v === 'boolean') && optional(move.magic, (v) => typeof v === 'boolean') &&
    optional(move.party, (v) => typeof v === 'boolean'), label + ' has an invalid name, effect, target or value.');
}

function checkUnit(unit) {
  return isRecord(unit) && name(unit.name) && whole(unit.hp, 1, 1000000) &&
    inRange(unit.def, 0, 1) && inRange(unit.res, 0, 1) && inRange(unit.rate, .05, 10);
}

export function validateGameData(overrides = {}) {
  requireData(isRecord(overrides) && Object.keys(overrides).every((key) => known(defaults, key)), 'Unknown game data section.');
  const data = structuredClone({ ...defaults, ...overrides });
  const { HEROES: heroes, ABILITIES: abilities, ENEMY_MOVES: moves, ROUNDS: rounds,
    ITEMS: items, ENEMY_TEMPLATES: templates } = data;

  requireData(isRecord(abilities) && known(abilities, 'attack') && known(abilities, 'defend') &&
    isRecord(moves) && known(moves, 'Inferno Breath'), 'Basic actions and Inferno Breath are required.');
  requireData(abilities.attack.uses === undefined && abilities.attack.cost === undefined &&
    abilities.defend.uses === undefined && abilities.defend.cost === undefined,
  'Attack and Defend must stay unlimited so heroes can never run out of actions.');
  for (const [key, move] of Object.entries(abilities)) checkMove(key, move, false);
  for (const [key, move] of Object.entries(moves)) checkMove(key, move, true);

  requireData(Array.isArray(heroes) && heroes.length >= 1 && heroes.length <= 12 &&
    new Set(heroes.map((hero) => hero?.id)).size === heroes.length, 'Use 1?12 heroes with unique IDs.');
  for (const hero of heroes) {
    requireData(checkUnit(hero) && idValid(hero.id) && name(hero.job) && ['Front', 'Back'].includes(hero.row) &&
      whole(hero.attack, 0, 100000) && whole(hero.magic, 0, 100000) && inRange(hero.x, 0, 270) && inRange(hero.y, 0, 480) &&
      HERO_ART.includes(hero.sprite) && HERO_ART.includes(hero.portrait) &&
      isRecord(hero.loadout) && Object.entries(DOLL_CATALOG).every(([slot, options]) =>
        options.some(({ id }) => id === hero.loadout[slot])) &&
      Array.isArray(hero.skills) && hero.skills.every((key) => known(abilities, key) && !abilities[key].cost) &&
      Array.isArray(hero.souls ?? []) && (hero.souls ?? []).every((key) => known(abilities, key) && abilities[key].cost),
    'Invalid hero: ' + (hero?.id ?? 'missing ID') + '.');
    hero.souls ??= (Array.isArray(hero.commands) ? hero.commands : []).filter((key) => known(abilities, key) && abilities[key].cost);
    hero.commands = [...new Set(['attack', 'defend', ...hero.skills, ...hero.souls])];
  }

  requireData(isRecord(templates) && Object.keys(templates).length, 'At least one monster template is required.');
  for (const [key, enemy] of Object.entries(templates)) {
    requireData(idValid(key) && checkUnit(enemy) && MOB_ART.includes(enemy.sprite) && whole(enemy.loot, 0, 999) &&
      textList(enemy.weak) && textList(enemy.resist) && optional(enemy.boss, (v) => typeof v === 'boolean') &&
      Array.isArray(enemy.ai) && enemy.ai.length > 0 && enemy.ai.length <= 100 &&
      enemy.ai.every((move) => known(moves, move)), 'Invalid monster: ' + key + '. Choose at least one AI move.');
  }

  requireData(Array.isArray(rounds) && rounds.length > 0 && rounds.length <= 30, 'Use 1?30 rounds.');
  for (const round of rounds) {
    requireData(isRecord(round) && name(round.name) && ['bridge', 'sanctum', 'classic'].includes(round.stage) &&
      Array.isArray(round.enemies) && round.enemies.length > 0 && round.enemies.length <= 12, 'Each round needs a name, a stage and 1?12 monsters.');
    for (const enemy of round.enemies) {
      requireData(isRecord(enemy) && known(templates, enemy.template) && optional(enemy.hp, (v) => whole(v, 1, 1000000)) &&
        inRange(enemy.x, 0, 270) && inRange(enemy.y, 0, 480) &&
        inRange(enemy.wideX, 0, 480) && inRange(enemy.wideY, 0, 270), 'Invalid monster placement in ' + round.name + '.');
    }
  }

  requireData(isRecord(items), 'Items must be an item catalog.');
  for (const [key, item] of Object.entries(items)) {
    requireData(idValid(key) && isRecord(item) && item.id === key && name(item.name) && words(item.desc, 240) &&
      ITEM_KINDS.includes(item.kind) && whole(item.qty, 0, 999) &&
      whole(item.power, 1, item.kind === 'revive' ? 100 : item.kind === 'aegis' ? 300 : 100000), 'Invalid item: ' + key + '.');
  }
  return data;
}

export function applyGameData(overrides) {
  const data = validateGameData(overrides);
  ({ HEROES, ABILITIES, ENEMY_MOVES, ITEMS, ENEMY_TEMPLATES, ROUNDS: roundSpecs } = data);
  ROUNDS = roundSpecs.map((round) => ({
    ...round,
    enemies: round.enemies.map(({ template, hp, x, y, wideX, wideY }) => ({
      ...ENEMY_TEMPLATES[template], ...(hp === undefined ? {} : { hp }), x, y, wideX, wideY,
    })),
  }));
}

applyGameData();

export function applyMobEdits(source, edits) {
  if (edits === undefined || edits === null) return source;
  requireData(isRecord(edits) && Object.keys(edits).every((key) => known(source, key)), 'Unknown monster rig.');
  const manifest = structuredClone(source);
  for (const [id, changes] of Object.entries(edits)) {
    const { bones, clips } = manifest[id];
    requireData(isRecord(changes) && isRecord(changes.bones) && isRecord(changes.clips), 'Invalid monster rig: ' + id + '.');
    for (const [key, change] of Object.entries(changes.bones)) {
      const pivot = change?.pivot;
      requireData(known(bones, key) && Array.isArray(pivot) && pivot.length === 2 &&
        pivot.every((value) => inRange(value, -256, 512)), 'Invalid pivot: ' + key + '.');
      bones[key].pivot = pivot.slice();
    }
    for (const [key, change] of Object.entries(changes.clips)) {
      requireData(known(clips, key) && inRange(change?.duration, .05, 30), 'Invalid clip duration: ' + key + '.');
      clips[key].duration = change.duration;
    }
  }
  return manifest;
}

export function rateMedals({ actions, damage, bossIce }) {
  return [
    { label: 'Actions Taken', value: actions, medals: actions <= 27 ? 3 : actions <= 36 ? 2 : 1 },
    { label: 'Damage Taken', value: damage, medals: damage <= 6500 ? 3 : damage <= 10500 ? 2 : 1 },
    { label: 'Boss Ice Weakness', value: bossIce, medals: Math.min(3, bossIce) },
  ];
}
