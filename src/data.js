export const SPEEDS = [1, 2, 3, 5];

export const ABILITIES = {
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

export const HEROES = [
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

export const ROUNDS = [
  { name: 'Cinder Gate', enemies: [{ ...imp, x: 66, y: 246 }, { ...imp, x: 90, y: 314 }] },
  { name: 'Iron Rampart', enemies: [{ ...sentinel, x: 66, y: 258 }, { ...imp, hp: 2000, x: 92, y: 322 }] },
  { name: 'Ignis Rex', enemies: [{ ...boss, x: 76, y: 312 }] },
];

export const ENEMY_MOVES = {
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

export function rateMedals({ actions, damage, bossIce }) {
  return [
    { label: 'Actions Taken', value: actions, medals: actions <= 27 ? 3 : actions <= 36 ? 2 : 1 },
    { label: 'Damage Taken', value: damage, medals: damage <= 6500 ? 3 : damage <= 10500 ? 2 : 1 },
    { label: 'Boss Ice Weakness', value: bossIce, medals: Math.min(3, bossIce) },
  ];
}
