import {
  ABILITIES,
  DOLL_CATALOG,
  ENEMY_TEMPLATES,
  HEROES,
  ITEMS,
  MAX_BATTLE_HEROES,
  ZONES,
  getEnemyDrops,
  loadProgression,
} from './data.js';
import {
  drawHeroGearPreview,
  drawHeroPortrait,
  renderHeroPixelFx,
} from './hero-pixelfx.js';
import {
  OVERWORLD_AREAS,
  createFullVitals,
  isNodeCleared,
  saveOverworldState,
} from './overworld.js';

export const CAMP_STORAGE_KEY = 'chronicle_keeper_camp_v1';

const COMMANDS = [
  { id: 'party', label: 'Party', cue: '1' },
  { id: 'equipment', label: 'Equipment', cue: '2' },
  { id: 'gems', label: 'Gems', cue: '3' },
  { id: 'arts', label: 'Arts', cue: '4' },
  { id: 'wardrobe', label: 'Wardrobe', cue: '5' },
  { id: 'forge', label: 'Forge', cue: '6' },
  { id: 'items', label: 'Items', cue: '7' },
  { id: 'quest', label: 'Quest', cue: '8' },
  { id: 'chronicle', label: 'Chronicle', cue: '9' },
  { id: 'atlas', label: 'Atlas', cue: '0' },
  { id: 'settings', label: 'Settings', cue: '-' },
];

const VIEW_TITLES = {
  party: 'Party',
  equipment: 'Equipment',
  gems: 'Gems',
  arts: 'Arts',
  wardrobe: 'Wardrobe',
  forge: 'Forge',
  items: 'Items',
  quest: 'Quest',
  chronicle: 'Chronicle',
  atlas: 'Atlas',
  settings: 'Settings',
};

const ROMAN = ['I', 'II', 'III', 'IV'];

const GEM_UPGRADE_COSTS = {
  1: { matId: 'ashen_dust', matName: 'Ashen Dust', need: 3, gil: 200 },
  2: { matId: 'runic_core', matName: 'Runic Core', need: 2, gil: 450 },
  3: { matId: 'ember_heart', matName: 'Ember Heart', need: 2, gil: 900 },
  4: { matId: 'sovereign_prism', matName: 'Sovereign Prism', need: 1, gil: 1600 },
};

const RARITY_MASTERY_XP = {
  Rare: 600,
  Epic: 1000,
  Legendary: 1500,
};

const AUGMENT_POOL = [
  ['+1 Gem Slot', '+18% Skill Crit', '+22 ATK'],
  ['+20% Break Damage', '+160 Max HP', '+14 SPD'],
  ['+14% Lifesteal', '+24 DEF', '+12% Fire Resist'],
  ['+1 Gem Slot', '+15% Guard Counter', '+20 ATK'],
];

const CRAFTABLE_GEMS = [
  { name: 'Blaze Burst', skillKey: 'blizzara', type: 'magic', shardCost: 4, coreCost: 2, icon: './assets/icons/blizzara.png', desc: 'Lv.1 +0 Arcane Ice Gem · Grants Blizzara spell.' },
  { name: 'Storm Bolt', skillKey: 'thundara', type: 'magic', shardCost: 4, coreCost: 2, icon: './assets/icons/thundara.png', desc: 'Lv.1 +0 Storm Gem · Grants Thundara spell.' },
  { name: 'Dawn Mend', skillKey: 'curaga', type: 'magic', shardCost: 4, coreCost: 2, icon: './assets/icons/curaga.png', desc: 'Lv.1 +0 Light Gem · Grants Curaga party heal.' },
  { name: 'Ironhide Quartz', type: 'stat', statBonus: { DEF: 24, HP: 120 }, shardCost: 3, coreCost: 1, desc: 'Lv.1 +0 Stat Gem · Raises DEF & Max HP.' },
  { name: 'Swift Amber', type: 'stat', statBonus: { SPD: 18, CRIT: 6 }, shardCost: 3, coreCost: 1, desc: 'Lv.1 +0 Stat Gem · Boosts SPD & Crit.' },
];

const LINE_ICONS = {
  Weapon: '<path d="M3 13l7-7 3-3 1 1-3 3-7 7zM8 5l3 3"/>',
  Helm: '<path d="M3 10a5 5 0 0 1 10 0v2H3zM6 8v4m4-4v4"/>',
  Armor: '<path d="M4 3l2 2h4l2-2 2 2-1 8H3L2 5z"/>',
  Gloves: '<path d="M5 13V7l2-3h2l2 2v4l1-2 1.5.5-1.5 4.5z"/>',
  Shoes: '<path d="M4 4h4v5l4 2v2H4z"/>',
  Cape: '<path d="M5 3h6l2 10-5-2-5 2z"/>',
  Hair: '<path d="M4 11a4 4 0 0 1 8 0c0 1.5-1 2.5-2 3H6c-1-.5-2-1.5-2-3zM5 5l3-2 3 2"/>',
  'Relic I': '<path d="M8 2l4 6-4 6-4-6z"/>',
  'Relic II': '<circle cx="8" cy="8" r="4.5"/><circle cx="8" cy="8" r="1.5"/>',
  Consumables: '<path d="M6 2h4v2l3 4v5H3V8l3-4zM5 10h6"/>',
  Materials: '<path d="M8 2l5 3v6l-5 3-5-3V5z"/>',
  'Gem Shards': '<path d="M8 1l5 7-5 7-5-7z"/>',
  'Key Items': '<circle cx="5.5" cy="8" r="2.5"/><path d="M8 8h6m-2 0v2.5"/>',
  Quest: '<path d="M4 2h8v12l-4-2.5L4 14z"/>',
  Art: '<path d="M8 2l2.5 4.5L15 8l-4.5 1.5L8 14l-2.5-4.5L1 8l4.5-1.5z"/>',
};

const SKILL_ICON_MAP = {
  blizzara: './assets/icons/blizzara.png',
  thundara: './assets/icons/thundara.png',
  curaga: './assets/icons/curaga.png',
  aegis_guard: './assets/icons/aegis_guard.png',
  armor_break: './assets/icons/armor_break.png',
  power_break: './assets/icons/power_break.png',
  haste: './assets/icons/haste.png',
  frost_jump: './assets/icons/frost_jump.png',
  attack: './assets/icons/attack.png',
  defend: './assets/icons/defend.png',
  sb_alden: './assets/icons/sb_alden.png',
  sb_kael: './assets/icons/sb_kael.png',
  sb_lyra: './assets/icons/sb_lyra.png',
  sb_sera: './assets/icons/sb_sera.png',
};

const HERO_EMBLEM_MAP = {
  alden: 'sword',
  sera: 'staff',
  kael: 'spear',
  lyra: 'heal',
  ronin: 'sword',
  rowan: 'bow',
  vex: 'dark',
  lucian: 'sword',
};

const HERO_WEAPON_TYPE_MAP = {
  alden: 'Greatsword',
  sera: 'Staff',
  kael: 'Lance',
  lyra: 'Staff',
  ronin: 'Katana',
  rowan: 'Longbow',
  vex: 'Twin Daggers',
  lucian: 'Longsword',
};

const EMBLEM_SVG = {
  sword: '<path d="M3 13l7-7 3-3 1 1-3 3-7 7zM8 5l3 3"/>',
  spear: '<path d="M2 14L13 3M10 3h3v3"/>',
  staff: '<circle cx="11" cy="5" r="2.5"/><path d="M3 13l6-6"/>',
  heal: '<path d="M8 3v10M3 8h10"/>',
  bow: '<path d="M4 2c5 2 5 10 0 12M4 2l8 6-8 6"/>',
  dark: '<path d="M11 3a5 5 0 1 0 0 10 3.5 3.5 0 0 1 0-10z"/>',
  fire: '<path d="M8 2c2 3 4 4 4 7a4 4 0 1 1-8 0c0-2 1.5-3.5 2.5-4.5.2 1.5 1 2 1.5 2.5z"/>',
  ice: '<path d="M8 2v12M3 5l10 6M13 5L3 11"/>',
  lightning: '<path d="M9 2L4 9h4l-1 5 5-7H8z"/>',
  wind: '<path d="M2 6h9a2 2 0 1 0-2-2M2 10h11a2 2 0 1 1-2 2"/>',
};

const STAGE_BG_PATHS = {
  sunlit_glade: './assets/stages/woodlands/bg_far.png',
  citadel_of_ash: './assets/stages/citadel_bridge/bg_far.png',
  mire: './assets/stages/mire/bg_far.png',
  caverns: './assets/stages/caverns/bg_far.png',
  passage: './assets/stages/passage/bg_far.png',
  ruins: './assets/stages/ruins/bg_far.png',
  sentinel_ruins: './assets/stages/sentinel_ruins/bg_far.png',
};

function lineIcon(key) {
  const d = LINE_ICONS[key] || LINE_ICONS.Materials;
  return `<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" style="flex:none;color:var(--brass);opacity:0.9;" aria-hidden="true">${d}</svg>`;
}

function renderEmblemSvg(name) {
  const d = EMBLEM_SVG[name] || EMBLEM_SVG.sword;
  return `<svg class="emblem" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" aria-hidden="true">${d}</svg>`;
}

function filigreeCorners(bright) {
  const cls = bright ? ' bright' : '';
  const svg = '<svg viewBox="0 0 10 10" fill="none" stroke="currentColor" stroke-width="1"><path d="M1 8.5V1h7.5M3.5 5.5V3.5h2"/><rect x="1.8" y="1.8" width="1.4" height="1.4" transform="rotate(45 2.5 2.5)" fill="currentColor" stroke="none"/></svg>';
  return `<i class="cf tl${cls}" aria-hidden="true">${svg}</i><i class="cf tr${cls}" aria-hidden="true">${svg}</i><i class="cf bl${cls}" aria-hidden="true">${svg}</i><i class="cf br${cls}" aria-hidden="true">${svg}</i>`;
}

const CLASS_CRESTS = {
  alden: '<svg class="alcove-crest" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M32 6l20 7v16c0 14-8.5 23-20 29C20.5 52 12 43 12 29V13z"/><path d="M32 10v42M22 25h20M27 16h10"/></svg>',
  kael: '<svg class="alcove-crest" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M14 50L50 14M40 12l12 2-2 12-6-6z"/><path d="M16 32c6-12 18-18 32-18-8 10-12 20-12 32-6-6-12-10-20-14z"/></svg>',
  sera: '<svg class="alcove-crest" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.4"><circle cx="32" cy="32" r="20"/><circle cx="32" cy="32" r="11"/><path d="M32 6l4 20 20 6-20 6-4 20-4-20-20-6 20-6z"/></svg>',
  lyra: '<svg class="alcove-crest" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M20 14h24c0 12-5 19-12 22-7-3-12-10-12-22z"/><path d="M32 36v14M22 52h20M32 4v6M18 8l4 4M46 8l-4 4"/></svg>',
  ronin: '<svg class="alcove-crest" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M16 48L48 16M38 14l12 2-2 12"/><circle cx="32" cy="32" r="18" stroke-dasharray="4 4"/></svg>',
  rowan: '<svg class="alcove-crest" viewBox="0 0 64 64" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M18 12c16 4 24 14 24 20s-8 16-24 20"/><path d="M18 12v40M10 32h40m-7-5 7 5-7 5"/></svg>',
};

const CMD_ICONS = {
  party: '<path d="M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm7 1a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5ZM3 19v-1a5 5 0 0 1 10 0v1m4 0v-1a4 4 0 0 0-3-3.8"/>',
  equipment: '<path d="M12 3l7 3v5c0 4.8-3 8.5-7 10-4-1.5-7-5.2-7-10V6l7-3Z"/>',
  gems: '<path d="M12 3l7 9-7 9-7-9 7-9Zm0 4l-3.5 5L12 17l3.5-5L12 7Z"/>',
  arts: '<path d="M5 19L19 5M14 4l6 1-1 6-5-7ZM7 13l4 4"/>',
  wardrobe: '<path d="M6 4l3 3h6l3-3 3 3-2 13H5L3 7l3-3Z"/>',
  forge: '<path d="M4 12h16v3H4v-3Zm3 3l-1 4h12l-1-4M8 8l3-4h6l-2 4"/>',
  items: '<path d="M6 7h12l1 13H5L6 7Zm3-2a3 3 0 0 1 6 0v2H9V5Z"/>',
  quest: '<path d="M6 4h11a2 2 0 0 1 2 2v13l-3-2-3 2-3-2-4 2V6a2 2 0 0 1 2-2Zm3 5h6m-6 4h4"/>',
  chronicle: '<path d="M4 5h7a2 2 0 0 1 2 2v12H5a1 1 0 0 1-1-1V5Zm16 0h-7a2 2 0 0 0-2 2v12h8a1 1 0 0 0 1-1V5Z"/>',
  atlas: '<path d="M12 3l7 4v10l-7 4-7-4V7l7-4Zm0 5v8m-4-4h8"/>',
  settings: '<circle cx="12" cy="12" r="3"/><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
};

function iconSlotHtml({ icon = '', fallbackKey = 'Materials', rarity = 'common', lg = false, id = '', gearSlot = '', gearId = '', heroId = '' } = {}) {
  const rCls = String(rarity || 'common').toLowerCase();
  const szCls = lg ? ' lg' : '';
  const idAttr = id ? ` id="${id}"` : '';
  let inner = '';
  if (gearSlot && gearId && gearId !== 'none') {
    inner = `<canvas class="px" width="32" height="32" data-gear-preview="${gearSlot}:${gearId}" data-fallback-key="${fallbackKey}"></canvas>`;
  } else if (heroId) {
    inner = `<canvas class="px" width="32" height="32" data-hero-thumb="${heroId}"></canvas>`;
  } else if (icon) {
    inner = `<img class="px" src="${icon}" alt="">`;
  } else {
    inner = lineIcon(fallbackKey);
  }
  return `<span class="icon-slot ${rCls}${szCls}"${idAttr}>${inner}</span>`;
}

function renderFacetedPip(type, sizePx, title) {
  const s = sizePx || 12;
  const tAttr = title ? ` title="${title}"` : '';
  if (type === 'magic') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 14 14"${tAttr}><polygon points="7,1 13,7 7,13 1,7" fill="#5ec2e8" stroke="#b6ebff" stroke-width="1"/><polygon points="7,3.6 10.4,7 7,10.4 3.6,7" fill="#a8e7ff" opacity="0.65"/></svg>`;
  }
  if (type === 'stat') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 14 14"${tAttr}><polygon points="7,1 13,7 7,13 1,7" fill="#67c99a" stroke="#b9f3d6" stroke-width="1"/><polygon points="7,3.6 10.4,7 7,10.4 3.6,7" fill="#c0fae0" opacity="0.6"/></svg>`;
  }
  if (type === 'locked') {
    return `<svg width="${s}" height="${s}" viewBox="0 0 14 14"${tAttr}><polygon points="7,1.4 12.6,7 7,12.6 1.4,7" fill="rgba(140,158,194,0.08)" stroke="#70788a" stroke-width="1"/><path d="M5 7h4v3H5zM5.8 7V5.6a1.2 1.2 0 0 1 2.4 0V7" fill="none" stroke="#8f96a6" stroke-width="1"/></svg>`;
  }
  return `<svg width="${s}" height="${s}" viewBox="0 0 14 14"${tAttr}><polygon points="7,1.4 12.6,7 7,12.6 1.4,7" fill="rgba(231,206,153,0.08)" stroke="#e7ce99" stroke-width="1.1"/></svg>`;
}

function renderPips(sockets, sizePx) {
  return sockets.map((sk) => renderFacetedPip(sk.type, sizePx || 12, sk.name)).join('');
}

function countSocketsShort(sockets) {
  const m = sockets.filter((s) => s.type === 'magic').length;
  const st = sockets.filter((s) => s.type === 'stat').length;
  return `${m}M · ${st}S`;
}

function countSocketsLong(sockets) {
  const m = sockets.filter((s) => s.type === 'magic').length;
  const open = sockets.filter((s) => s.type !== 'locked').length;
  return `${m}/3 Magic · ${open}/4 Slots`;
}

// Capture base snapshots of HEROES and formation slots (refreshed on createCampMenu after applyGameData)
let BASE_FORMATION = [];
let BASE_HERO_SPECS = new Map();

function captureBaseHeroSnapshots() {
  BASE_FORMATION = HEROES.slice(0, MAX_BATTLE_HEROES).map((h) => ({
    x: h.x,
    y: h.y,
    wideX: h.wideX,
    wideY: h.wideY,
  }));

  BASE_HERO_SPECS = new Map(HEROES.map((h) => [
    h.id,
    {
      hp: h.hp,
      mp: h.mp ?? 180,
      attack: h.attack,
      magic: h.magic,
      def: h.def,
      res: h.res,
      rate: h.rate,
      skills: [...h.skills],
      loadout: { ...h.loadout },
    },
  ]));
}

captureBaseHeroSnapshots();

const CAMP_SLOT_TO_DOLL = {
  Weapon: 'weapon',
  Armor: 'outfit',
  Gloves: 'gloves',
  Shoes: 'shoes',
  Helm: 'headgear',
  Cape: 'cape',
  Hair: 'hair',
};

const STARTER_GLOVE_GEAR = [
  { dollId: 'gloves_knight_cobalt', name: 'Cobalt Plate Gauntlets', rarity: 'Epic', enh: 10, statDelta: { HP: 40, ATK: 10, MAG: 0, DEF: 18, SPD: 2, CRIT: 2 }, augments: ['+12 DEF', '+6% Guard Power'] },
  { dollId: 'gloves_ronin_leather', name: 'Ronin Bracers & Wraps', rarity: 'Epic', enh: 9, statDelta: { HP: 20, ATK: 20, MAG: 4, DEF: 8, SPD: 10, CRIT: 8 }, augments: ['+12% Crit DMG', '+10 ATK'] },
  { dollId: 'gloves_archmage_indigo', name: 'Indigo Silk Cuffs', rarity: 'Epic', enh: 9, statDelta: { HP: 20, ATK: 2, MAG: 24, DEF: 8, SPD: 6, CRIT: 6 }, augments: ['+14% Spell Potency', '+12 MAG'] },
  { dollId: 'gloves_dragoon_emerald', name: 'Dragoon Scale Gauntlets', rarity: 'Rare', enh: 8, statDelta: { HP: 30, ATK: 18, MAG: 4, DEF: 14, SPD: 8, CRIT: 6 }, augments: ['+12% Jump Power', '+12 ATK'] },
  { dollId: 'gloves_cleric_ivory', name: 'Cathedral Embroidered Cuffs', rarity: 'Rare', enh: 8, statDelta: { HP: 40, ATK: 2, MAG: 20, DEF: 12, SPD: 8, CRIT: 4 }, augments: ['+16% Heal Power', '+10 MAG'] },
  { dollId: 'gloves_ranger_leather', name: 'Woodland Leather Bracers', rarity: 'Rare', enh: 8, statDelta: { HP: 20, ATK: 16, MAG: 4, DEF: 8, SPD: 14, CRIT: 10 }, augments: ['+10% Weakpoint Crit', '+10 SPD'] },
  { dollId: 'gloves_shadowblade_obsidian', name: 'Obsidian Stealth Gloves', rarity: 'Legendary', enh: 12, statDelta: { HP: 15, ATK: 22, MAG: 6, DEF: 6, SPD: 16, CRIT: 12 }, augments: ['+18% Backstab Crit', '+12 SPD'] },
];

const STARTER_SHOE_GEAR = [
  { dollId: 'shoes_knight_cobalt', name: 'Cobalt Plate Sabatons', rarity: 'Epic', enh: 10, statDelta: { HP: 60, ATK: 4, MAG: 0, DEF: 18, SPD: 6, CRIT: 2 }, augments: ['+14 DEF', '+60 Max HP'] },
  { dollId: 'shoes_ronin_waraji', name: 'Ronin Greaves & Sandals', rarity: 'Epic', enh: 9, statDelta: { HP: 25, ATK: 10, MAG: 2, DEF: 8, SPD: 18, CRIT: 6 }, augments: ['+14 SPD', '+6% Evade'] },
  { dollId: 'shoes_archmage_indigo', name: 'Indigo Arcane Boots', rarity: 'Rare', enh: 9, statDelta: { HP: 30, ATK: 2, MAG: 16, DEF: 10, SPD: 12, CRIT: 4 }, augments: ['+10 MAG', '+10 SPD'] },
  { dollId: 'shoes_dragoon_emerald', name: 'Dragoon Armored Greaves', rarity: 'Rare', enh: 8, statDelta: { HP: 45, ATK: 10, MAG: 4, DEF: 14, SPD: 16, CRIT: 4 }, augments: ['+14 SPD', '+10% Jump Recovery'] },
  { dollId: 'shoes_cleric_ivory', name: 'Cathedral Leather Boots', rarity: 'Rare', enh: 8, statDelta: { HP: 50, ATK: 2, MAG: 14, DEF: 12, SPD: 14, CRIT: 2 }, augments: ['+12 SPD', '+8% Ward'] },
  { dollId: 'shoes_ranger_woodland', name: 'Woodland Ranger Boots', rarity: 'Epic', enh: 9, statDelta: { HP: 30, ATK: 8, MAG: 2, DEF: 8, SPD: 22, CRIT: 8 }, augments: ['+18 SPD', '+8% Initiative'] },
  { dollId: 'shoes_shadowblade_obsidian', name: 'Obsidian Stealth Boots', rarity: 'Legendary', enh: 12, statDelta: { HP: 20, ATK: 12, MAG: 4, DEF: 6, SPD: 24, CRIT: 10 }, augments: ['+20 SPD', '+10% Crit Evade'] },
];

const STARTER_CAPE_GEAR = [
  { dollId: 'cape_crimson', name: 'Crimson Cape', rarity: 'Epic', enh: 9, statDelta: { HP: 60, ATK: 8, MAG: 6, DEF: 12, SPD: 6, CRIT: 4 }, augments: ['+10% Vanguard Valor'] },
  { dollId: 'mantle_indigo', name: 'Indigo Mantle', rarity: 'Epic', enh: 9, statDelta: { HP: 40, ATK: 2, MAG: 18, DEF: 8, SPD: 6, CRIT: 4 }, augments: ['+12% Elemental Ward'] },
  { dollId: 'scarf_emerald', name: 'Emerald Scarf', rarity: 'Rare', enh: 8, statDelta: { HP: 40, ATK: 10, MAG: 4, DEF: 10, SPD: 12, CRIT: 4 }, augments: ['+10 SPD'] },
  { dollId: 'ronin_cape', name: 'Ronin Cloak', rarity: 'Epic', enh: 8, statDelta: { HP: 35, ATK: 12, MAG: 4, DEF: 8, SPD: 12, CRIT: 6 }, augments: ['+10% Crit DMG'] },
  { dollId: 'cape_ranger_amber', name: 'Amber Cloak', rarity: 'Rare', enh: 8, statDelta: { HP: 35, ATK: 8, MAG: 4, DEF: 8, SPD: 14, CRIT: 6 }, augments: ['+12 SPD'] },
  { dollId: 'cape_shadowblade_plum', name: 'Shadowblade Half-Cape', rarity: 'Epic', enh: 10, statDelta: { HP: 25, ATK: 12, MAG: 6, DEF: 6, SPD: 16, CRIT: 8 }, augments: ['+8% Evade'] },
  { dollId: 'cobalt_cape', name: 'Cobalt Cloak', rarity: 'Rare', enh: 8, statDelta: { HP: 70, ATK: 6, MAG: 4, DEF: 16, SPD: 4, CRIT: 2 }, augments: ['+14 DEF'] },
  { dollId: 'none', name: 'No Cape', rarity: 'Common', enh: 1, statDelta: { HP: 15, ATK: 2, MAG: 4, DEF: 4, SPD: 8, CRIT: 2 }, augments: ['Unencumbered (+8 SPD)'] },
];

function buildDefaultHeroCampData(spec) {
  const weaponLabel = DOLL_CATALOG.weapon.find((w) => w.id === spec.loadout.weapon)?.label ?? 'Steel Blade';
  const outfitLabel = DOLL_CATALOG.outfit.find((o) => o.id === spec.loadout.outfit)?.label ?? 'Vanguard Plate';
  const helmLabel = DOLL_CATALOG.headgear.find((g) => g.id === spec.loadout.headgear)?.label ?? 'Traveler Circlet';
  const hairLabel = DOLL_CATALOG.hair.find((h) => h.id === spec.loadout.hair)?.label ?? 'Default Hair';
  const gloveSpec = STARTER_GLOVE_GEAR.find((g) => g.dollId === spec.loadout.gloves) ?? STARTER_GLOVE_GEAR[0];
  const shoeSpec = STARTER_SHOE_GEAR.find((s) => s.dollId === spec.loadout.shoes) ?? STARTER_SHOE_GEAR[0];
  const capeSpec = STARTER_CAPE_GEAR.find((c) => c.dollId === (spec.loadout.cape || 'none')) ?? STARTER_CAPE_GEAR[STARTER_CAPE_GEAR.length - 1];
  const wType = HERO_WEAPON_TYPE_MAP[spec.id] || 'Greatsword';

  const weaponAltsByHero = {
    alden: [
      { name: 'Steel Sword', dollSlot: 'weapon', dollId: 'sword_knight_steel', rarity: 'Common', enh: 5, maxEnh: 15, statDelta: { HP: 20, ATK: 42, MAG: 8, DEF: 6, SPD: 2, CRIT: 4 }, art: 'Armor Break', skillKey: 'armor_break', artMastery: 50, weaponType: 'Greatsword', augments: ['+8 ATK'] },
      { name: 'Flame Brand', dollSlot: 'weapon', dollId: 'sword_flame_brand', rarity: 'Epic', enh: 10, maxEnh: 15, statDelta: { HP: 40, ATK: 68, MAG: 14, DEF: 10, SPD: 4, CRIT: 8 }, art: 'Solar Cleave', skillKey: 'armor_break', artMastery: 70, weaponType: 'Greatsword', augments: ['+16% Fire Damage', '+14 ATK'] },
      { name: 'Holy Blade', dollSlot: 'weapon', dollId: 'sword_holy_blade', rarity: 'Legendary', enh: 15, maxEnh: 15, statDelta: { HP: 100, ATK: 92, MAG: 20, DEF: 22, SPD: 6, CRIT: 10 }, art: 'Aegis Stance', skillKey: 'aegis_guard', artMastery: 100, weaponType: 'Greatsword', augments: ['+1 Gem Slot', '+18 DEF'] },
    ],
    kael: [
      { name: 'Frostfang', dollSlot: 'weapon', dollId: 'spear_frostfang', rarity: 'Epic', enh: 12, maxEnh: 15, statDelta: { HP: 30, ATK: 76, MAG: 18, DEF: 8, SPD: 12, CRIT: 10 }, art: 'Frost Jump', skillKey: 'frost_jump', artMastery: 85, weaponType: 'Lance', augments: ['+18% Ice Potency', '+12 SPD'] },
    ],
    sera: [
      { name: 'Sapphire Staff', dollSlot: 'weapon', dollId: 'staff_sapphire_orb', rarity: 'Rare', enh: 15, maxEnh: 15, statDelta: { HP: 30, ATK: 12, MAG: 64, DEF: 6, SPD: 8, CRIT: 6 }, art: 'Blizzara', skillKey: 'blizzara', artMastery: 100, weaponType: 'Staff', augments: ['+14% Ice Potency', '+16 MAG'] },
    ],
    lyra: [
      { name: 'Sapphire Staff', dollSlot: 'weapon', dollId: 'staff_sapphire_orb', rarity: 'Rare', enh: 10, maxEnh: 15, statDelta: { HP: 40, ATK: 10, MAG: 52, DEF: 8, SPD: 10, CRIT: 4 }, art: 'Haste', skillKey: 'haste', artMastery: 80, weaponType: 'Staff', augments: ['+15% Heal Power', '+10 SPD'] },
    ],
    ronin: [
      { name: 'Flame Brand', dollSlot: 'weapon', dollId: 'sword_flame_brand', rarity: 'Epic', enh: 8, maxEnh: 15, statDelta: { HP: 20, ATK: 64, MAG: 10, DEF: 8, SPD: 10, CRIT: 10 }, art: 'Power Break', skillKey: 'power_break', artMastery: 60, weaponType: 'Katana', augments: ['+16% Crit DMG', '+14 ATK'] },
    ],
    rowan: [
      { name: 'Hunting Bow', dollSlot: 'weapon', dollId: 'bow_hunting_longbow', rarity: 'Rare', enh: 12, maxEnh: 15, statDelta: { HP: 20, ATK: 58, MAG: 8, DEF: 6, SPD: 14, CRIT: 12 }, art: 'Armor Break', skillKey: 'armor_break', artMastery: 90, weaponType: 'Longbow', augments: ['+14% Weakpoint Crit', '+10 SPD'] },
    ],
    vex: [
      { name: 'Shadow Twin Daggers', dollSlot: 'weapon', dollId: 'daggers_shadow_twin', rarity: 'Epic', enh: 10, maxEnh: 15, statDelta: { HP: 20, ATK: 72, MAG: 14, DEF: 6, SPD: 16, CRIT: 14 }, art: 'Armor Break', skillKey: 'armor_break', artMastery: 80, weaponType: 'Twin Daggers', augments: ['+18% Crit DMG', '+14 SPD'] },
    ],
    lucian: [
      { name: 'Holy Blade', dollSlot: 'weapon', dollId: 'sword_holy_blade', rarity: 'Epic', enh: 10, maxEnh: 15, statDelta: { HP: 40, ATK: 62, MAG: 28, DEF: 12, SPD: 6, CRIT: 8 }, art: 'Aegis Guard', skillKey: 'aegis_guard', artMastery: 85, weaponType: 'Longsword', augments: ['+15% Light Potency', '+12 DEF'] },
    ],
  };

  const defaultSkill = spec.skills[0] || 'armor_break';
  const secondSkill = spec.skills[1] || 'power_break';
  const weaponSkill = spec.id === 'vex' && ABILITIES.pilfer ? 'pilfer' : defaultSkill;

  const gear = [
    {
      slot: 'Weapon',
      name: weaponLabel,
      dollSlot: 'weapon',
      dollId: spec.loadout.weapon,
      rarity: spec.id === 'vex' ? 'Legendary' : (spec.id === 'alden' || spec.id === 'sera' ? 'Epic' : 'Rare'),
      enh: (spec.id === 'alden' || spec.id === 'vex') ? 15 : 8,
      maxEnh: 15,
      statDelta: { HP: 40, ATK: Math.round(spec.attack * 0.14), MAG: Math.round(spec.magic * 0.14), DEF: 8, SPD: 4, CRIT: 6 },
      art: ABILITIES[weaponSkill]?.name ?? 'Vanguard Strike',
      skillKey: weaponSkill,
      artMastery: (spec.id === 'alden' || spec.id === 'vex') ? 100 : 75,
      weaponType: wType,
      augments: spec.id === 'vex' ? ['+20% Crit DMG', '+14 ATK'] : ['+12 ATK', '+8% Break Damage'],
    },
    {
      slot: 'Armor',
      name: outfitLabel,
      dollSlot: 'outfit',
      dollId: spec.loadout.outfit,
      rarity: 'Epic',
      enh: spec.id === 'alden' ? 15 : 9,
      maxEnh: 15,
      statDelta: { HP: 140, ATK: 6, MAG: 6, DEF: 28, SPD: 0, CRIT: 0 },
      art: null,
      artMastery: 0,
      weaponType: 'Armor',
      augments: ['+18 DEF', '+10% Resist'],
    },
    {
      slot: 'Gloves',
      name: gloveSpec.name,
      dollSlot: 'gloves',
      dollId: gloveSpec.dollId,
      rarity: gloveSpec.rarity,
      enh: spec.id === 'alden' ? 15 : gloveSpec.enh,
      maxEnh: 15,
      statDelta: { ...gloveSpec.statDelta },
      art: null,
      artMastery: 0,
      weaponType: 'Gloves',
      augments: [...gloveSpec.augments],
    },
    {
      slot: 'Shoes',
      name: shoeSpec.name,
      dollSlot: 'shoes',
      dollId: shoeSpec.dollId,
      rarity: shoeSpec.rarity,
      enh: spec.id === 'alden' ? 15 : shoeSpec.enh,
      maxEnh: 15,
      statDelta: { ...shoeSpec.statDelta },
      art: null,
      artMastery: 0,
      weaponType: 'Shoes',
      augments: [...shoeSpec.augments],
    },
    {
      slot: 'Helm',
      name: spec.loadout.headgear && spec.loadout.headgear !== 'none' ? helmLabel : 'Vanguard Circlet',
      dollSlot: 'headgear',
      dollId: spec.loadout.headgear || 'none',
      rarity: 'Rare',
      enh: 6,
      maxEnh: 15,
      statDelta: { HP: 80, ATK: 6, MAG: 8, DEF: 16, SPD: 2, CRIT: 2 },
      art: null,
      artMastery: 0,
      weaponType: 'Helm',
      augments: ['+80 Max HP'],
    },
    {
      slot: 'Cape',
      name: capeSpec.name,
      dollSlot: 'cape',
      dollId: capeSpec.dollId,
      rarity: capeSpec.rarity,
      enh: capeSpec.enh,
      maxEnh: 15,
      statDelta: { ...capeSpec.statDelta },
      art: null,
      artMastery: 0,
      weaponType: 'Cape',
      augments: [...capeSpec.augments],
    },
    {
      slot: 'Relic I',
      name: 'Ashen Crest',
      rarity: 'Rare',
      enh: 5,
      maxEnh: 15,
      statDelta: { HP: 40, ATK: 12, MAG: 12, DEF: 10, SPD: 4, CRIT: 4 },
      art: null,
      artMastery: 0,
      weaponType: 'Relic',
      augments: ['+10% Stagger'],
    },
    {
      slot: 'Relic II',
      name: 'Silver Spurs',
      rarity: 'Rare',
      enh: 4,
      maxEnh: 15,
      statDelta: { HP: 0, ATK: 4, MAG: 4, DEF: 4, SPD: 14, CRIT: 4 },
      art: null,
      artMastery: 0,
      weaponType: 'Relic',
      augments: ['+10 SPD'],
    },
  ];

  const baseMagicSkill = ABILITIES[secondSkill];
  const sockets = [
    {
      type: 'magic',
      name: baseMagicSkill?.name ?? 'Aegis Guard',
      skillKey: secondSkill,
      icon: SKILL_ICON_MAP[secondSkill] || '',
      lv: 2,
      enh: 3,
      slotSrc: 'Hero Base',
      source: 'Vanguard Initiation',
      desc: baseMagicSkill?.desc ?? 'Grants active combat spell.',
    },
    {
      type: 'stat',
      name: 'Ironhide Quartz',
      statBonus: { DEF: 24, HP: 120 },
      lv: 2,
      enh: 4,
      slotSrc: outfitLabel,
      source: 'Sunlit Glade · Moss Golem',
      desc: '+24 DEF and +120 Max HP passive fortification.',
    },
    {
      type: 'empty',
      name: 'Open Slot',
      lv: 0,
      enh: 0,
      slotSrc: 'Accessory Socket',
      source: 'Ready for Gem',
      desc: 'Ready for a Stat or Magic Gem.',
    },
    {
      type: 'locked',
      name: 'Locked Slot',
      lv: 0,
      enh: 0,
      slotSrc: 'Weapon Augment',
      source: 'Forge Augment',
      desc: 'Roll +1 Gem Slot via Prism Cube Augment in the Forge.',
    },
  ];

  const arts = spec.skills.slice(0, 6).map((skKey, idx) => {
    const ab = ABILITIES[skKey] || { name: skKey, folder: 'Weapon', desc: 'Combat technique.' };
    const isMagic = ab.magic || ab.kind === 'magic';
    return {
      key: skKey,
      name: ab.name,
      kind: idx === 0 ? 'Weapon Art' : (isMagic ? 'Magic Art' : 'General Art'),
      weapon: idx === 0 ? wType : 'Any Weapon',
      rarity: idx === 0 ? 'Epic' : 'Rare',
      emblem: HERO_EMBLEM_MAP[spec.id] || 'sword',
      icon: SKILL_ICON_MAP[skKey] || '',
      hits: ab.hits || 1,
      target: ab.target === 'all' || ab.aoe ? 'All Foes' : 'Single',
      soul: ab.cost ? `-${ab.cost}` : '+14',
      el: ab.elements?.[0] || (isMagic ? 'Magic' : 'Physical'),
      mastery: idx === 0 ? 100 : 75,
      equipped: idx < 3,
      desc: ab.desc || `${ab.name} combat technique.`,
    };
  });

  const gearEnh = (slot) => gear.find((item) => item.slot === slot)?.enh ?? 0;
  const armorEnh = gearEnh('Armor');
  const helmName = gear.find((item) => item.slot === 'Helm')?.name ?? helmLabel;

  const wardrobe = [
    ...DOLL_CATALOG.hair.map((hairOpt) => ({
      slot: 'Hair',
      item: hairOpt.label,
      dollId: hairOpt.id,
      weaponType: 'Cosmetic Hair',
      enh: 15,
      maxEnh: 15,
      unlocked: true,
    })),
    { slot: 'Weapon', item: weaponLabel, dollId: spec.loadout.weapon, weaponType: wType, enh: gearEnh('Weapon'), maxEnh: 15, unlocked: gearEnh('Weapon') >= 15 },
    { slot: 'Armor', item: outfitLabel, dollId: spec.loadout.outfit, weaponType: 'Armor', enh: armorEnh, maxEnh: 15, unlocked: armorEnh >= 15 },
    { slot: 'Gloves', item: gloveSpec.name, dollId: gloveSpec.dollId, weaponType: 'Gloves', enh: gearEnh('Gloves'), maxEnh: 15, unlocked: gearEnh('Gloves') >= 15 },
    { slot: 'Shoes', item: shoeSpec.name, dollId: shoeSpec.dollId, weaponType: 'Shoes', enh: gearEnh('Shoes'), maxEnh: 15, unlocked: gearEnh('Shoes') >= 15 },
    { slot: 'Helm', item: 'Paladin Helm', dollId: 'helm_paladin_gold', weaponType: 'Helm', enh: 15, maxEnh: 15, unlocked: true },
    { slot: 'Helm', item: 'Dragoon Helm', dollId: 'helm_dragoon_silver', weaponType: 'Helm', enh: 15, maxEnh: 15, unlocked: true },
    { slot: 'Cape', item: capeSpec.name, dollId: capeSpec.dollId, weaponType: 'Cape', enh: 15, maxEnh: 15, unlocked: true },
  ];

  const gloveAlts = STARTER_GLOVE_GEAR
    .filter((item) => item.dollId !== gloveSpec.dollId)
    .map((item) => ({
      name: item.name,
      dollSlot: 'gloves',
      dollId: item.dollId,
      rarity: item.rarity,
      enh: item.enh,
      maxEnh: 15,
      statDelta: { ...item.statDelta },
      art: null,
      artMastery: 0,
      weaponType: 'Gloves',
      augments: [...item.augments],
    }));

  const shoeAlts = STARTER_SHOE_GEAR
    .filter((item) => item.dollId !== shoeSpec.dollId)
    .map((item) => ({
      name: item.name,
      dollSlot: 'shoes',
      dollId: item.dollId,
      rarity: item.rarity,
      enh: item.enh,
      maxEnh: 15,
      statDelta: { ...item.statDelta },
      art: null,
      artMastery: 0,
      weaponType: 'Shoes',
      augments: [...item.augments],
    }));

  const capeAlts = STARTER_CAPE_GEAR
    .filter((item) => item.dollId !== capeSpec.dollId)
    .map((item) => ({
      name: item.name,
      dollSlot: 'cape',
      dollId: item.dollId,
      rarity: item.rarity,
      enh: item.enh,
      maxEnh: 15,
      statDelta: { ...item.statDelta },
      art: null,
      artMastery: 0,
      weaponType: 'Cape',
      augments: [...item.augments],
    }));

  return {
    gear,
    altGear: {
      Weapon: weaponAltsByHero[spec.id] ?? [],
      Armor: [
        { name: 'Cobalt Knight', dollSlot: 'outfit', dollId: 'knight_cobalt', rarity: 'Rare', enh: 9, maxEnh: 15, statDelta: { HP: 110, ATK: 8, MAG: 4, DEF: 24, SPD: 2, CRIT: 2 }, art: null, artMastery: 0, weaponType: 'Armor', augments: ['+12% Fire Resist'] },
      ],
      Gloves: gloveAlts,
      Shoes: shoeAlts,
      Helm: [
        { name: 'Paladin Helm', dollSlot: 'headgear', dollId: 'helm_paladin_gold', rarity: 'Legendary', enh: 15, maxEnh: 15, statDelta: { HP: 140, ATK: 14, MAG: 12, DEF: 34, SPD: 4, CRIT: 4 }, art: null, artMastery: 0, weaponType: 'Helm', augments: ['+140 Max HP'] },
      ],
      Cape: capeAlts,
      'Relic I': [
        { name: 'Vanguard Seal', rarity: 'Epic', enh: 10, maxEnh: 15, statDelta: { HP: 60, ATK: 20, MAG: 10, DEF: 16, SPD: 4, CRIT: 6 }, art: null, artMastery: 0, weaponType: 'Relic', augments: ['+16% Guard Counter'] },
      ],
      'Relic II': [
        { name: 'Hawk Signet', rarity: 'Epic', enh: 11, maxEnh: 15, statDelta: { HP: 20, ATK: 12, MAG: 6, DEF: 6, SPD: 22, CRIT: 8 }, art: null, artMastery: 0, weaponType: 'Relic', augments: ['+18 SPD'] },
      ],
    },
    sockets,
    arts,
    wardrobe,
    glamour: {
      Weapon: '',
      Armor: '',
      Gloves: '',
      Shoes: '',
      Helm: '',
      Cape: '',
      Hair: '',
    },
  };
}

function createDefaultCampPersistence() {
  const byHero = {};
  for (const spec of HEROES) {
    byHero[spec.id] = buildDefaultHeroCampData(spec);
  }
  return {
    version: 1,
    partyOrder: HEROES.map((h) => h.id),
    byHero,
    gemPouch: [
      { name: 'Blizzara', skillKey: 'blizzara', icon: './assets/icons/blizzara.png', type: 'magic', lv: 2, enh: 4, source: 'Sunlit Glade · Shrine', desc: 'Channels crystalline ice shards onto a target.' },
      { name: 'Thundara', skillKey: 'thundara', icon: './assets/icons/thundara.png', type: 'magic', lv: 2, enh: 5, source: 'Citadel · Bell-Wraith', desc: 'Calls down high-voltage lightning.' },
      { name: 'Curaga', skillKey: 'curaga', icon: './assets/icons/curaga.png', type: 'magic', lv: 3, enh: 6, source: 'Cathedral Choir', desc: 'Restores party HP with radiant light.' },
      { name: 'Ironhide Quartz', type: 'stat', statBonus: { DEF: 28, HP: 120 }, lv: 3, enh: 6, source: 'Sunlit Glade · Moss Golem', desc: '+28 DEF and +120 Max HP.' },
      { name: 'Swift Amber', type: 'stat', statBonus: { SPD: 20, CRIT: 6 }, lv: 3, enh: 5, source: 'Sunlit Glade · Forest Wolf', desc: '+20 SPD and +6% Crit.' },
    ],
    materials: {
      ash_shard: 18,
      ashen_dust: 12,
      runic_core: 7,
      ember_heart: 5,
      sovereign_prism: 3,
      prism_cube: 6,
      glade_sigil: 1,
    },
    quests: [
      {
        id: 'q1', ch: 'Chapter IV', status: 'Active', tracked: true, zone: 'Citadel of Ash', lv: 'Lv. 38+', title: 'Ashen Bastion Vanguard',
        objectives: [
          { text: 'Reach Iron Rampart in Citadel of Ash', done: true },
          { text: 'Break Pyre Gargoyle Ice shield twice', done: true },
          { text: 'Defeat Ignis Rex, the Ashen Overlord', done: false },
        ],
        rewards: ['6,500 Gil', '4 Prism Cubes', 'Ignis Crest Relic'],
        desc: 'Push through the final gate of the Citadel and extinguish Ignis Rex before Inferno Breath consumes the vanguard.',
      },
      {
        id: 'q2', ch: 'Chapter III', status: 'Active', tracked: false, zone: 'Sunlit Glade', lv: 'Lv. 10', title: 'Secrets of the Ancient Hollow',
        objectives: [
          { text: 'Harvest 3 Runic Cores from Stoneback Tortoises', done: true },
          { text: 'Unlock +15 Wardrobe look on any weapon', done: false },
        ],
        rewards: ['3,200 Gil', '6 Ash Shards'],
        desc: 'Forge masters at the Glade camp seek proof of a fully tempered blade.',
      },
      {
        id: 'q3', ch: 'Chapter II', status: 'Completed', tracked: false, zone: 'Sunlit Glade', lv: 'Lv. 10', title: 'Slumber of the Moss Golem',
        objectives: [
          { text: 'Clear Briar Depths trail', done: true },
          { text: 'Defeat Moss Golem, Glade Guardian', done: true },
        ],
        rewards: ['4,000 Gil', 'Glade Warden Sigil'],
        desc: 'Restored peace to the ancient glade trails and opened the mountain pass.',
      },
    ],
    settings: {
      uiAudio: true,
      reducedMotion: false,
    },
  };
}

function loadCampPersistence() {
  const def = createDefaultCampPersistence();
  try {
    const raw = localStorage.getItem(CAMP_STORAGE_KEY);
    if (!raw) return def;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return def;
    const mergedOrder = Array.isArray(parsed.partyOrder)
      ? parsed.partyOrder.filter((id) => BASE_HERO_SPECS.has(id))
      : [];
    for (const h of HEROES) {
      if (!mergedOrder.includes(h.id)) mergedOrder.push(h.id);
    }
    const byHero = {};
    for (const id of mergedOrder) {
      const savedHero = parsed.byHero?.[id];
      const defHero = def.byHero[id];
      if (!savedHero || !defHero) {
        byHero[id] = defHero;
        continue;
      }
      const normalizeGear = (g) => {
        if (!g) return g;
        if (g.dollId === 'gloves_ronin_haori') return { ...g, dollId: 'gloves_ronin_leather', name: 'Ronin Bracers & Wraps' };
        if (g.dollId === 'shoes_ronin_haori') return { ...g, dollId: 'shoes_ronin_waraji', name: 'Ronin Greaves & Sandals' };
        return g;
      };
      const savedBySlot = new Map((savedHero.gear || []).map((g) => [g.slot, normalizeGear(g)]));
      const mergedGear = defHero.gear.map((defItem) => savedBySlot.get(defItem.slot) || defItem);
      const mergedAltGear = { ...defHero.altGear };
      if (savedHero.altGear && typeof savedHero.altGear === 'object') {
        for (const [slotName, list] of Object.entries(savedHero.altGear)) {
          if (Array.isArray(list) && list.length) {
            mergedAltGear[slotName] = list.map(normalizeGear);
          }
        }
      }
      const existingWardKeys = new Set((savedHero.wardrobe || []).map((w) => `${w.slot}:${w.dollId || w.item}`));
      const mergedWardrobe = [
        ...(Array.isArray(savedHero.wardrobe) ? savedHero.wardrobe : []),
        ...defHero.wardrobe.filter((w) => !existingWardKeys.has(`${w.slot}:${w.dollId || w.item}`)),
      ];
      byHero[id] = {
        ...defHero,
        ...savedHero,
        gear: mergedGear,
        altGear: mergedAltGear,
        wardrobe: mergedWardrobe,
        glamour: { ...defHero.glamour, ...(savedHero.glamour || {}) },
      };
    }
    return {
      version: 1,
      partyOrder: mergedOrder,
      byHero,
      gemPouch: Array.isArray(parsed.gemPouch) ? parsed.gemPouch : def.gemPouch,
      materials: { ...def.materials, ...(parsed.materials || {}) },
      quests: Array.isArray(parsed.quests) ? parsed.quests : def.quests,
      settings: { ...def.settings, ...(parsed.settings || {}) },
    };
  } catch {
    return def;
  }
}

function saveCampPersistence(data) {
  try {
    localStorage.setItem(CAMP_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage quota errors
  }
}

export function createCampMenu(deps = {}) {
  const overlay = document.getElementById('camp-menu-overlay');
  if (!overlay) return null;

  captureBaseHeroSnapshots();
  const isSandbox = Boolean(deps.studioSandbox);
  const persistCamp = (data) => {
    if (!isSandbox) saveCampPersistence(data);
  };
  const persistOverworld = (ow) => {
    if (!isSandbox && ow) saveOverworldState(ow);
  };

  const stageEl = document.getElementById('camp-stage');
  const bgCanvas = document.getElementById('cm-bg-canvas');
  const bgCtx = bgCanvas.getContext('2d', { alpha: false });
  const topLeftEl = document.getElementById('cm-top-left');
  const cmdListEl = document.getElementById('cm-cmd-list');
  const cmdCursorEl = document.getElementById('cm-cmd-cursor');
  const wsEl = document.getElementById('cm-workspace');
  const wsStageEl = document.getElementById('cm-workspace-stage');
  const dragGhostEl = document.getElementById('cm-drag-ghost');

  const persist = isSandbox ? createDefaultCampPersistence() : loadCampPersistence();
  const state = {
    open: false,
    view: 'party',
    focusZone: 'workspace',
    tabFocus: {
      party: 0, equipment: 0, gems: 0, arts: 0, wardrobe: 0,
      forge: 0, items: 0, quest: 0, chronicle: 0, atlas: 0, settings: 0,
    },
    swapPickPos: null,
    heroIdx: 0,
    gearIdx: 0,
    previewAltIdx: null,
    socketIdx: 0,
    pouchIdx: 0,
    pouchFilter: 'all',
    artIdx: 0,
    wardFilter: 'All',
    wardMode: 'glamour',
    forgeTab: 'enhance',
    forgeGearIdx: 0,
    itemCat: 'All',
    itemIdx: 0,
    questFilter: 'Active',
    questIdx: 0,
    chronIdx: 0,
    atlasId: deps.getOverworldState?.()?.selectedNodeId || 'oakhaven',
    toast: '',
    pendingAugment: null,
    reelSpinning: false,
    onCloseCallback: null,
  };

  let assetsRef = deps.assets || null;
  let rafId = 0;
  let lastFrameTs = performance.now();
  let lastWorkMs = 0;
  let bgDpr = 1;
  let parallaxPhase = 0;
  let stageFade = 1;
  let currentStageKey = 'sunlit_glade';
  let prevStageKey = null;
  const stageCache = {};
  const campRigRenderer = { _heroRigBuf: null };
  const cursorSpring = { y: 0, vy: 0, targetY: 0, ready: false };
  const activeFlips = [];
  const activeStatTweens = [];
  const activeReelAnim = { running: false, t: 0, elRefs: [], counts: [0, 0, 0], isLeg: [false, false, false], landed: [false, false, false] };
  const padState = { prevButtons: [], repeatTimer: 0, lastDir: '' };
  let dragState = null;

  // Offscreen ember/mote sprites
  function makeParticleSprite(rgb, r) {
    const c = document.createElement('canvas');
    c.width = r * 2;
    c.height = r * 2;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(r, r, 0, r, r, r);
    gr.addColorStop(0, `rgba(${rgb}, 0.9)`);
    gr.addColorStop(0.45, `rgba(${rgb}, 0.35)`);
    gr.addColorStop(1, `rgba(${rgb}, 0)`);
    g.fillStyle = gr;
    g.fillRect(0, 0, r * 2, r * 2);
    return c;
  }
  const emberSprite = makeParticleSprite('255, 198, 112', 14);
  const moteSprite = makeParticleSprite('210, 224, 255', 10);
  const PARTICLES = Array.from({ length: 22 }, (_, i) => ({
    x: ((i * 197) % 1280),
    y: ((i * 113) % 720),
    vx: 6 + (i % 5) * 3.2,
    vy: 14 + (i % 6) * 4.5,
    size: 12 + (i % 4) * 7,
    phase: i * 0.7,
    alpha: 0.16 + (i % 5) * 0.08,
    ember: i % 3 !== 0,
  }));

  function ensureStageImage(key) {
    if (stageCache[key]) return stageCache[key];
    const src = STAGE_BG_PATHS[key] || STAGE_BG_PATHS.sunlit_glade;
    const img = new Image();
    img.onload = () => {
      const off = document.createElement('canvas');
      off.width = 1420;
      off.height = 800;
      const g = off.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.drawImage(img, 0, 0, 1420, 800);
      g.fillStyle = 'rgba(5, 6, 10, 0.78)';
      g.fillRect(0, 0, 1420, 800);
      stageCache[key] = off;
    };
    img.src = src;
    return null;
  }
  Object.keys(STAGE_BG_PATHS).forEach(ensureStageImage);

  // Subtle WebAudio UI ticks
  let uiAudioCtx = null;
  function isSoundEnabled() {
    const ga = deps.gameAudio;
    if (ga && ga.muted) return false;
    return persist.settings.uiAudio;
  }
  function playUiSound(kind) {
    if (!isSoundEnabled()) return;
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!uiAudioCtx) uiAudioCtx = new AC();
      if (uiAudioCtx.state === 'suspended') uiAudioCtx.resume();
      const t = uiAudioCtx.currentTime;
      const osc = uiAudioCtx.createOscillator();
      const g = uiAudioCtx.createGain();
      osc.connect(g);
      g.connect(uiAudioCtx.destination);
      if (kind === 'move') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(620, t);
        osc.frequency.exponentialRampToValueAtTime(740, t + 0.032);
        g.gain.setValueAtTime(0.035, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.042);
        osc.start(t);
        osc.stop(t + 0.045);
      } else if (kind === 'confirm') {
        osc.type = 'sine';
        osc.frequency.setValueAtTime(520, t);
        osc.frequency.exponentialRampToValueAtTime(880, t + 0.065);
        g.gain.setValueAtTime(0.055, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.08);
        osc.start(t);
        osc.stop(t + 0.085);
      } else if (kind === 'back') {
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(420, t);
        osc.frequency.exponentialRampToValueAtTime(260, t + 0.06);
        g.gain.setValueAtTime(0.045, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.075);
        osc.start(t);
        osc.stop(t + 0.08);
      } else if (kind === 'reel') {
        osc.type = 'square';
        osc.frequency.setValueAtTime(760, t);
        osc.frequency.exponentialRampToValueAtTime(1040, t + 0.04);
        g.gain.setValueAtTime(0.03, t);
        g.gain.exponentialRampToValueAtTime(0.0001, t + 0.05);
        osc.start(t);
        osc.stop(t + 0.055);
      } else if (kind === 'flourish') {
        [523.25, 659.25, 783.99, 1046.5].forEach((freq, idx) => {
          const o = uiAudioCtx.createOscillator();
          const gn = uiAudioCtx.createGain();
          o.type = 'sine';
          o.frequency.setValueAtTime(freq, t + idx * 0.045);
          gn.gain.setValueAtTime(0.042, t + idx * 0.045);
          gn.gain.exponentialRampToValueAtTime(0.0001, t + idx * 0.045 + 0.16);
          o.connect(gn);
          gn.connect(uiAudioCtx.destination);
          o.start(t + idx * 0.045);
          o.stop(t + idx * 0.045 + 0.17);
        });
      }
    } catch {
      // Ignore audio errors
    }
  }

  function isReducedMotion() {
    return Boolean(persist.settings.reducedMotion);
  }
  function syncReducedMotionClass() {
    overlay.classList.toggle('reduced-motion', isReducedMotion());
  }

  // Sync live HEROES array & stats with camp persistence
  function computeHeroStats(heroId, overrideGearIdx, overrideAlt) {
    const base = BASE_HERO_SPECS.get(heroId);
    const cd = persist.byHero[heroId];
    if (!base || !cd) return { HP: 1000, ATK: 100, MAG: 100, DEF: 100, SPD: 100, CRIT: 10 };
    const prog = loadProgression();
    const lvl = Math.max(1, prog?.heroes?.[heroId]?.level ?? 1);
    const bonusLvl = lvl - 1;
    let hp = base.hp + bonusLvl * 110;
    let atk = base.attack + bonusLvl * 14;
    let mag = base.magic + bonusLvl * 14;
    let def = Math.round(base.def * 400) + bonusLvl * 8;
    let spd = Math.round(base.rate * 120) + bonusLvl * 2;
    let crit = 14;

    cd.gear.forEach((g, idx) => {
      const piece = (overrideAlt && idx === overrideGearIdx) ? overrideAlt : g;
      const mult = 1 + (piece.enh || 0) * 0.025;
      hp += Math.round((piece.statDelta?.HP || 0) * mult);
      atk += Math.round((piece.statDelta?.ATK || 0) * mult);
      mag += Math.round((piece.statDelta?.MAG || 0) * mult);
      def += Math.round((piece.statDelta?.DEF || 0) * mult);
      spd += Math.round((piece.statDelta?.SPD || 0) * mult);
      crit += Math.round(piece.statDelta?.CRIT || 0);
    });

    for (const sk of cd.sockets) {
      if (sk.type === 'stat' && sk.statBonus) {
        const gm = 1 + (sk.lv - 1) * 0.25 + (sk.enh || 0) * 0.05;
        hp += Math.round((sk.statBonus.HP || 0) * gm);
        atk += Math.round((sk.statBonus.ATK || 0) * gm);
        mag += Math.round((sk.statBonus.MAG || 0) * gm);
        def += Math.round((sk.statBonus.DEF || 0) * gm);
        spd += Math.round((sk.statBonus.SPD || 0) * gm);
        crit += Math.round((sk.statBonus.CRIT || 0) * gm);
      }
    }
    return { HP: hp, ATK: atk, MAG: mag, DEF: def, SPD: spd, CRIT: crit };
  }

  function resolveHeroLoadoutForCamp(heroId) {
    const base = BASE_HERO_SPECS.get(heroId);
    const cd = persist.byHero[heroId];
    if (!base || !cd) return {};
    const out = { ...base.loadout };
    for (const g of cd.gear) {
      if (g.dollSlot && g.dollId) out[g.dollSlot] = g.dollId;
    }
    // Apply wardrobe glamour overrides if unlocked (including cosmetic Hair)
    for (const [slotName, dollSlot] of Object.entries(CAMP_SLOT_TO_DOLL)) {
      const glamName = cd.glamour?.[slotName];
      if (!glamName) continue;
      const match = cd.wardrobe?.find((w) => w.slot === slotName && w.item === glamName && w.unlocked);
      if (match?.dollId) {
        out[dollSlot] = match.dollId;
      }
    }
    return out;
  }

  function applyCampToLiveGame() {
    // Reorder HEROES in-place according to persist.partyOrder
    const byId = new Map(HEROES.map((h) => [h.id, h]));
    const ordered = persist.partyOrder.map((id) => byId.get(id)).filter(Boolean);
    for (const h of HEROES) {
      if (!ordered.includes(h)) ordered.push(h);
    }
    HEROES.splice(0, HEROES.length, ...ordered);

    const ow = deps.getOverworldState?.();
    const activeBattle = deps.getBattle?.();

    HEROES.forEach((hero, index) => {
      if (index < MAX_BATTLE_HEROES && BASE_FORMATION[index]) {
        hero.x = BASE_FORMATION[index].x;
        hero.y = BASE_FORMATION[index].y;
        hero.wideX = BASE_FORMATION[index].wideX;
        hero.wideY = BASE_FORMATION[index].wideY;
      }
      const base = BASE_HERO_SPECS.get(hero.id);
      const cd = persist.byHero[hero.id];
      if (!base || !cd) return;

      const stats = computeHeroStats(hero.id);
      hero.hp = stats.HP;
      hero.attack = stats.ATK;
      hero.magic = stats.MAG;
      hero.def = Math.min(0.75, stats.DEF / 500);
      hero.rate = Math.max(0.65, stats.SPD / 120);
      hero.loadout = resolveHeroLoadoutForCamp(hero.id);

      // Merge base skills + socketed Magic Gem skills
      const gemSkills = cd.sockets
        .filter((s) => s.type === 'magic' && s.skillKey && ABILITIES[s.skillKey])
        .map((s) => s.skillKey);
      const equippedArts = cd.arts
        .filter((a) => a.equipped && a.key && ABILITIES[a.key])
        .map((a) => a.key);
      hero.skills = [...new Set([...base.skills, ...gemSkills, ...equippedArts])];
      hero.commands = ['attack', 'defend', ...hero.skills, 'sb_' + hero.id];

      if (ow?.vitals) {
        const cur = ow.vitals[hero.id];
        if (!cur) {
          ow.vitals[hero.id] = {
            hp: hero.hp,
            maxHp: hero.hp,
            mp: hero.mp ?? 180,
            maxMp: hero.mp ?? 180,
            sb: 0,
            arts: 0,
            loadout: { ...hero.loadout },
          };
        } else {
          cur.maxHp = hero.hp;
          cur.hp = Math.min(cur.hp, cur.maxHp);
          cur.loadout = { ...hero.loadout };
        }
      }

      if (activeBattle?.heroes) {
        const bHero = activeBattle.heroes.find((u) => u.id === hero.id);
        if (bHero) {
          bHero.loadout = { ...hero.loadout };
        }
      }
    });

    if (ow) persistOverworld(ow);
    persistCamp(persist);
  }

  function getGil() {
    return deps.getOverworldState?.()?.gold ?? 0;
  }
  function addGil(delta) {
    const ow = deps.getOverworldState?.();
    if (!ow) return;
    ow.gold = Math.max(0, (ow.gold || 0) + delta);
    persistOverworld(ow);
  }

  function getHeroViewModel(idx) {
    const spec = HEROES[idx] || HEROES[0];
    const cd = persist.byHero[spec.id];
    const prog = loadProgression();
    const ph = prog?.heroes?.[spec.id] || { level: 1, exp: 0 };
    const ow = deps.getOverworldState?.();
    const v = ow?.vitals?.[spec.id];
    const stats = computeHeroStats(spec.id);
    const maxHp = stats.HP;
    const hp = v ? Math.min(maxHp, v.hp) : maxHp;
    const loadout = resolveHeroLoadoutForCamp(spec.id);

    // Unlock socket IV if any gear has +1 Gem Slot augment
    const hasExtraAug = cd.gear.some((g) => (g.augments || []).some((a) => a.includes('+1 Gem Slot')));
    if (hasExtraAug && cd.sockets[3]?.type === 'locked') {
      cd.sockets[3] = {
        type: 'empty',
        name: 'Open Slot',
        lv: 0,
        enh: 0,
        slotSrc: 'Weapon Augment',
        source: 'Ready for Gem',
        desc: 'Unlocked via +1 Gem Slot augment. Ready for a Stat or 3rd Magic Gem.',
      };
    }

    return {
      id: spec.id,
      name: spec.name,
      role: spec.job,
      lv: ph.level,
      hp,
      maxHp,
      xpPct: Math.min(99, Math.round(((ph.exp || 0) % 1000) / 10)),
      weaponType: HERO_WEAPON_TYPE_MAP[spec.id] || 'Greatsword',
      emblem: HERO_EMBLEM_MAP[spec.id] || 'sword',
      loadout,
      stats,
      gear: cd.gear,
      altGear: cd.altGear,
      sockets: cd.sockets,
      arts: cd.arts,
      wardrobe: cd.wardrobe,
      glamour: cd.glamour,
    };
  }

  function activeHeroVm() {
    return getHeroViewModel(state.heroIdx);
  }

  function getItemsList() {
    const out = [];
    for (const item of Object.values(ITEMS)) {
      out.push({
        id: item.id,
        cat: item.kind === 'material' ? 'Materials' : 'Consumables',
        name: item.name,
        qty: item.qty,
        kind: item.kind === 'material' ? 'mat' : 'heal',
        power: item.power || 0,
        source: 'Campaign Drops',
        desc: item.desc,
      });
    }
    const campMats = [
      { id: 'ash_shard', cat: 'Gem Shards', name: 'Ash Shard', kind: 'mat', source: 'Citadel Elites', desc: 'Spent in Camp Forge for Gear Enhance (+0→+15) & Gem Enhance.' },
      { id: 'ashen_dust', cat: 'Materials', name: 'Ashen Dust', kind: 'mat', source: 'Glade & Citadel Packs', desc: 'Upgrades Gems from Lv.1 to Lv.2.' },
      { id: 'runic_core', cat: 'Materials', name: 'Runic Core', kind: 'mat', source: 'Moss Golem / Tortoise', desc: 'Upgrades Gems from Lv.2 to Lv.3.' },
      { id: 'ember_heart', cat: 'Materials', name: 'Ember Heart', kind: 'mat', source: 'Pyre Gargoyle / Hellhound', desc: 'Upgrades Gems from Lv.3 to Lv.4 and crafts Magic Gems.' },
      { id: 'sovereign_prism', cat: 'Materials', name: 'Sovereign Prism', kind: 'mat', source: 'Boss Strongholds', desc: 'Upgrades Gems from Lv.4 to Lv.5 MAX.' },
      { id: 'prism_cube', cat: 'Materials', name: 'Prism Cube', kind: 'mat', source: 'Boss Strongholds', desc: 'Rerolls Augment lines safely with Keep Old vs Take New.' },
      { id: 'glade_sigil', cat: 'Key Items', name: 'Glade Warden Sigil', kind: 'key', source: 'Moss Golem, Glade Guardian', desc: 'Proves mastery over Sunlit Glade; unlocks Citadel trail.' },
    ];
    for (const m of campMats) {
      out.push({ ...m, qty: persist.materials[m.id] ?? 0 });
    }
    return out;
  }

  function getChronicleEntries() {
    return Object.entries(ENEMY_TEMPLATES).map(([key, t]) => {
      const dropIds = [...new Set(getEnemyDrops(t, () => 0.1))];
      const drops = dropIds.map((id) => ({
        item: ITEMS[id]?.name || id,
        rate: ITEMS[id]?.rarity === 'rare' ? 'Rare' : 'Common',
      }));
      return {
        id: key,
        zone: key.includes('imp') || key.includes('cinder') || key.includes('ashen') || key.includes('pyre') || key.includes('sentinel') || key.includes('barrow') || key === 'boss'
          ? 'Citadel of Ash'
          : (key.includes('bog') || key.includes('mire') || key.includes('fen') || key.includes('drowned') || key.includes('plague') || key.includes('rotting') || key.includes('wisp')
            ? 'Mire of Whispers'
            : 'Sunlit Glade'),
        name: t.name,
        sprite: t.sprite,
        tag: t.boss ? 'Boss' : (t.hp >= 3000 ? 'Elite' : 'Beast'),
        lv: t.level ? Number(String(t.level).replace(/\D/g, '')) || 8 : (t.boss ? 40 : 5),
        hp: Number(t.hp).toLocaleString('en-US'),
        def: `${Math.round((t.def || 0) * 100)}%`,
        spd: String(Math.round((t.rate || 0.8) * 100)),
        weak: (t.weak || []).map((w) => w.toLowerCase()),
        drops: drops.length ? drops : [{ item: 'Ashen Dust', rate: 'Common' }],
        lore: t.ai?.length ? `Signature moves: ${t.ai.join(', ')}.` : 'Field encounter specimen.',
      };
    });
  }

  // Paint real Chronicle-48 heroes and gear previews onto canvases in workspace
  function paintWorkspaceCanvases(nowMs = performance.now()) {
    const rigParts = assetsRef?.heroRig?.parts;
    if (!rigParts) return;

    wsStageEl.querySelectorAll('canvas[data-hero-stage]').forEach((cv) => {
      const heroId = cv.dataset.heroStage;
      const vm = getHeroViewModel(HEROES.findIndex((h) => h.id === heroId));
      const res = renderHeroPixelFx({
        renderer: campRigRenderer,
        rigParts,
        unit: { id: vm.id, loadout: vm.loadout },
        clipName: 'idle',
        clipTime: 0,
        wallTime: nowMs / 1000,
        phaseShift: HEROES.findIndex((h) => h.id === heroId) * 0.7,
        fxOn: true,
      });
      if (!res?.colorCanvas) return;
      const ctx = cv.getContext('2d');
      ctx.imageSmoothingEnabled = false;
      ctx.clearRect(0, 0, cv.width, cv.height);
      const scale = Math.max(1, Math.floor(Math.min(cv.width / 64, cv.height / 64)));
      const sx = Math.max(0, res.pivotX - 30);
      const sy = Math.max(0, res.footY - 56);
      const sw = 60;
      const sh = 60;
      const dw = sw * scale;
      const dh = sh * scale;
      const dx = Math.round((cv.width - dw) / 2);
      const dy = Math.round(cv.height - dh - 4);
      ctx.drawImage(res.colorCanvas, sx, sy, sw, sh, dx, dy, dw, dh);
    });

    wsStageEl.querySelectorAll('canvas[data-hero-portrait], canvas[data-hero-thumb]').forEach((cv) => {
      const heroId = cv.dataset.heroPortrait || cv.dataset.heroThumb;
      const idx = HEROES.findIndex((h) => h.id === heroId);
      const vm = getHeroViewModel(idx >= 0 ? idx : 0);
      drawHeroPortrait(cv, rigParts, { id: vm.id, loadout: vm.loadout }, { bottomAlign: true, pad: 1 });
    });

    wsStageEl.querySelectorAll('canvas[data-gear-preview]').forEach((cv) => {
      const [slot, itemId] = (cv.dataset.gearPreview || '').split(':');
      if (!slot || !itemId || itemId === 'none') return;
      drawHeroGearPreview(cv, rigParts, slot, itemId);
    });
  }

  function resizeStage() {
    if (!state.open) return;
    const scale = Math.min(window.innerWidth / 1280, window.innerHeight / 720);
    stageEl.style.transform = `translate3d(-50%, -50%, 0) scale(${scale.toFixed(6)})`;

    bgDpr = Math.min(window.devicePixelRatio || 1, 2);
    const targetW = Math.round(1280 * bgDpr);
    const targetH = Math.round(720 * bgDpr);
    if (bgCanvas.width !== targetW || bgCanvas.height !== targetH) {
      bgCanvas.width = targetW;
      bgCanvas.height = targetH;
    }
  }

  function setCursorTarget(viewId, snap) {
    const btn = cmdListEl.querySelector(`.cmd-item[data-view="${viewId}"]`);
    if (!btn) return;
    const y = btn.offsetTop;
    cursorSpring.targetY = y;
    if (snap || !cursorSpring.ready || isReducedMotion()) {
      cursorSpring.y = y;
      cursorSpring.vy = 0;
      cursorSpring.ready = true;
      cmdCursorEl.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
    }
  }

  function launchStatTweens(pairs) {
    activeStatTweens.length = 0;
    const reduced = isReducedMotion();
    pairs.forEach((p) => {
      if (reduced || p.from === p.to) {
        p.el.textContent = p.fmt(p.to);
      } else {
        activeStatTweens.push({ ...p, elapsed: 0, dur: 0.24 });
      }
    });
  }

  function updateHeaderCounts() {
    const gilEl = document.getElementById('cm-gil-count');
    const shardEl = document.getElementById('cm-shard-count');
    const cubeEl = document.getElementById('cm-cube-count');
    if (gilEl) gilEl.textContent = getGil().toLocaleString('en-US');
    if (shardEl) shardEl.textContent = String(persist.materials.ash_shard ?? 0);
    if (cubeEl) cubeEl.textContent = String(persist.materials.prism_cube ?? 0);

    const pill = document.getElementById('cm-btn-audio-pill');
    const lbl = document.getElementById('cm-audio-pill-lbl');
    if (pill && lbl) {
      const on = isSoundEnabled();
      pill.classList.toggle('on', on);
      lbl.textContent = on ? 'Sound On' : 'Sound Off';
    }
  }

  function renderTopLeft() {
    const ow = deps.getOverworldState?.();
    const areaName = ow ? (OVERWORLD_AREAS[ow.areaId]?.title ?? 'Sunlit Glade') : 'Sunlit Glade';
    const crumb = VIEW_TITLES[state.view] || 'Party';
    const toastHtml = state.toast ? `<span class="inline-toast">${state.toast}</span>` : '';
    topLeftEl.innerHTML = `
      <i class="emblem-diamond" aria-hidden="true"></i>
      <span class="screen-title">${crumb}</span>
      <span class="sep-dot">&middot;</span>
      <span class="camp-loc">${areaName}</span>
      ${toastHtml}
    `;
  }

  function renderHeroStrip() {
    return `
      <div class="hero-underline-strip">
        <div class="hero-utabs">
          ${HEROES.map((h, i) => {
            const isRes = i >= MAX_BATTLE_HEROES;
            return `
              <button type="button" class="hero-utab ${i === state.heroIdx ? 'active' : ''}" data-pick-hero="${i}">
                <span class="hero-utab-port"><canvas class="px" width="26" height="26" data-hero-portrait="${h.id}"></canvas></span>
                <span>${h.name}</span>
                ${isRes ? '<span class="res-tag">Reserve</span>' : ''}
              </button>
            `;
          }).join('')}
        </div>
        <div class="qe-hint"><kbd class="kcap">[ / ]</kbd><span>Hero</span></div>
      </div>
    `;
  }

  function buildCmdColOnce() {
    const existing = cmdListEl.querySelectorAll('.cmd-item');
    existing.forEach((n) => n.remove());
    COMMANDS.forEach((cmd) => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'cmd-item';
      btn.dataset.view = cmd.id;
      const iconPath = CMD_ICONS[cmd.id] || CMD_ICONS.party;
      btn.innerHTML = `<span class="cmd-left"><svg class="cmd-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${iconPath}</svg><span>${cmd.label}</span></span><span class="cmd-key">${cmd.cue}</span>`;
      btn.addEventListener('click', () => {
        playUiSound('confirm');
        state.focusZone = 'workspace';
        switchView(cmd.id);
      });
      cmdListEl.appendChild(btn);
    });
  }

  function updateCmdColActive() {
    cmdListEl.querySelectorAll('.cmd-item').forEach((btn) => {
      const isCur = btn.dataset.view === state.view;
      btn.classList.toggle('active', isCur);
      btn.classList.toggle('rail-focus', isCur && state.focusZone === 'rail');
    });
    setCursorTarget(state.view, false);
  }

  function switchView(nextView) {
    state.view = nextView;
    state.swapPickPos = null;
    state.previewAltIdx = null;
    state.toast = '';
    if (nextView === 'atlas') {
      const ow = deps.getOverworldState?.();
      if (ow?.areaId === 'citadel_of_ash') currentStageKey = 'citadel_of_ash';
      else currentStageKey = 'sunlit_glade';
      stageFade = 0;
    }
    updateCmdColActive();
    renderTopLeft();
    renderWorkspaceImmediate();
  }

  function renderParty() {
    const active = HEROES.slice(0, MAX_BATTLE_HEROES).map((_, i) => getHeroViewModel(i));
    const reserves = HEROES.slice(MAX_BATTLE_HEROES).map((_, i) => getHeroViewModel(MAX_BATTLE_HEROES + i));
    const partyAtk = active.reduce((acc, h) => acc + h.stats.ATK, 0);
    const magicEquipped = active.reduce((acc, h) => acc + h.sockets.filter((s) => s.type === 'magic').length, 0);
    const masteredArts = active.reduce((acc, h) => acc + h.arts.filter((a) => a.mastery >= 100).length, 0);
    const diagCoords = [
      { x: 18, y: 16, r: 'I' },
      { x: 42, y: 31, r: 'II' },
      { x: 66, y: 46, r: 'III' },
      { x: 90, y: 61, r: 'IV' },
    ];

    return `
      <div class="party-shell">
        <div class="vanguard-grid">
          ${active.map((h, pos) => {
            const hpPct = Math.max(0, Math.min(100, Math.round((h.hp / Math.max(1, h.maxHp)) * 100)));
            const wpn = h.gear[0];
            const isMax = wpn && wpn.enh >= wpn.maxEnh;
            const isPicked = state.swapPickPos === pos;
            const isKb = state.focusZone === 'workspace' && state.tabFocus.party === pos;
            const legCls = wpn?.rarity === 'Legendary' ? ' legendary-sweep' : '';
            return `
              <div class="arch-plate hero-banner${legCls} ${isPicked ? 'swap-src' : ''} ${isKb ? 'kb-focus' : ''}" data-party-pos="${pos}" data-flip-id="${h.id}">
                ${filigreeCorners(isPicked)}
                <div class="hb-top">
                  <span class="hb-roman">${ROMAN[pos]}</span>
                  <span class="hb-lv">Lv. ${h.lv}</span>
                </div>
                <div class="hb-id">
                  <span class="hb-name">${h.name}</span>
                  <span class="hb-role">${h.role}</span>
                </div>
                <div class="alcove">
                  ${CLASS_CRESTS[h.id] || ''}
                  <canvas class="px sprite-bob" width="128" height="128" data-hero-stage="${h.id}" data-bob="${(pos * 1.1).toFixed(1)}"></canvas>
                  <div class="alcove-shadow"></div>
                  <div class="alcove-floor"></div>
                </div>
                <div class="hb-bars">
                  <div class="hb-hp-meta"><span class="lbl">HP</span><span class="val">${h.hp.toLocaleString('en-US')} / ${h.maxHp.toLocaleString('en-US')}</span></div>
                  <div class="hp-track"><div class="hp-fill" style="transform:scaleX(${(hpPct / 100).toFixed(3)})"></div></div>
                  <div class="xp-track"><div class="xp-fill" style="transform:scaleX(${(h.xpPct / 100).toFixed(3)})"></div></div>
                </div>
                <div class="hb-foot">
                  <div class="hb-pips-row">
                    <div class="svg-pips">${renderPips(h.sockets, 11)}</div>
                    <span class="gem-sum">${countSocketsShort(h.sockets)}</span>
                  </div>
                  <div class="hb-wpn-row">
                    <span class="hb-wpn-name">${wpn ? wpn.name : h.weaponType}</span>
                    <span class="hb-wpn-enh">${wpn ? `+${wpn.enh}${isMax ? ' ◆' : ''}` : ''}</span>
                  </div>
                </div>
              </div>
            `;
          }).join('')}
        </div>

        <div class="reserve-zone">
          <div class="reserve-divider">
            <span class="res-heading">Reserve Bench</span>
            <span class="res-subhint">Click or press Enter to swap formation</span>
          </div>
          <div class="reserve-split">
            <div class="reserve-bench-list" style="grid-template-columns:repeat(${Math.max(1, reserves.length)}, minmax(0, 1fr));">
              ${reserves.map((res, rIdx) => {
                const pos = MAX_BATTLE_HEROES + rIdx;
                const resWpn = res.gear[0];
                const resHpPct = Math.max(0, Math.min(100, Math.round((res.hp / Math.max(1, res.maxHp)) * 100)));
                const isPicked = state.swapPickPos === pos;
                const isKb = state.focusZone === 'workspace' && state.tabFocus.party === pos;
                return `
                  <div class="arch-plate reserve-plate ${isPicked ? 'swap-src' : ''} ${isKb ? 'kb-focus' : ''}" data-party-pos="${pos}" data-flip-id="${res.id}">
                    ${filigreeCorners(isPicked)}
                    <div class="reserve-spr-box" data-bob="${(pos * 1.1).toFixed(1)}">
                      <canvas class="px" width="76" height="76" data-hero-stage="${res.id}"></canvas>
                    </div>
                    <div class="res-mid">
                      <div class="res-top-line">
                        <span class="res-name">${res.name}</span>
                        <span class="res-meta">Lv.${res.lv} · ${res.role}</span>
                      </div>
                      <div class="hp-track"><div class="hp-fill" style="transform:scaleX(${(resHpPct / 100).toFixed(3)})"></div></div>
                      <div class="res-wpn">${resWpn ? `${resWpn.name} <strong style="color:var(--brass);">+${resWpn.enh}</strong>` : res.weaponType}</div>
                    </div>
                    <div class="res-right">
                      <div class="svg-pips">${renderPips(res.sockets, 10)}</div>
                      <button type="button" class="btn-sm pri" data-swap-btn="${pos}">${state.swapPickPos !== null ? (isPicked ? 'Cancel' : 'Swap Here') : 'Swap'}</button>
                    </div>
                  </div>
                `;
              }).join('')}
            </div>

            <div class="arch-plate formation-ledger" id="formation-ledger">
              ${filigreeCorners(false)}
              <svg class="form-svg" viewBox="0 0 124 82" aria-label="Battle Formation">
                <line x1="18" y1="16" x2="90" y2="61" stroke="rgba(231,206,153,0.34)" stroke-width="1.2" stroke-dasharray="3 3"/>
                ${diagCoords.map((pt, idx) => {
                  const h = active[idx];
                  return `
                    <g class="form-node-g">
                      <polygon points="${pt.x},${pt.y - 8} ${pt.x + 8},${pt.y} ${pt.x},${pt.y + 8} ${pt.x - 8},${pt.y}"
                        fill="rgba(246,214,113,0.18)" stroke="#e7ce99" stroke-width="1.2"/>
                      <text x="${pt.x + 12}" y="${pt.y + 4}" fill="#f5f1e8" font-size="10.5" font-family="Geist Serif, serif">${pt.r} · ${h ? h.name[0] : '?'}</text>
                    </g>
                  `;
                }).join('')}
              </svg>
              <div class="form-stats">
                <div class="form-kv"><span>Party ATK</span><strong>${partyAtk.toLocaleString('en-US')}</strong></div>
                <div class="form-kv"><span>Magic Gems</span><strong>${magicEquipped} / 12</strong></div>
                <div class="form-kv"><span>Mastered Arts</span><strong>${masteredArts}</strong></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function performPartySwap(posA, posB) {
    if (posA === posB || posA < 0 || posB < 0 || posA >= persist.partyOrder.length || posB >= persist.partyOrder.length) return;
    const beforeRects = new Map();
    wsStageEl.querySelectorAll('[data-flip-id]').forEach((el) => {
      beforeRects.set(el.dataset.flipId, el.getBoundingClientRect());
    });

    const tmp = persist.partyOrder[posA];
    persist.partyOrder[posA] = persist.partyOrder[posB];
    persist.partyOrder[posB] = tmp;
    state.swapPickPos = null;
    applyCampToLiveGame();
    playUiSound('flourish');
    state.toast = 'Party formation updated';
    renderTopLeft();
    renderWorkspaceImmediate();

    if (!isReducedMotion()) {
      wsStageEl.querySelectorAll('[data-flip-id]').forEach((el) => {
        const b = beforeRects.get(el.dataset.flipId);
        if (!b) return;
        const a = el.getBoundingClientRect();
        const dx = b.left - a.left;
        const dy = b.top - a.top;
        if (Math.abs(dx) > 1 || Math.abs(dy) > 1) {
          el.style.zIndex = '5';
          activeFlips.push({
            el,
            dx,
            dy,
            sx: b.width / Math.max(1, a.width),
            sy: b.height / Math.max(1, a.height),
            arcH: 18,
            t: 0,
            dur: 0.3,
          });
        }
      });
    }
  }

  function renderEquipment() {
    const h = activeHeroVm();
    const g = h.gear[state.gearIdx] || h.gear[0];
    const alts = h.altGear[g.slot] || [];
    const preview = state.previewAltIdx !== null ? alts[state.previewAltIdx] : null;
    const shown = preview || g;
    const rCls = String(shown.rarity || 'Rare').toLowerCase();
    const previewStats = preview ? computeHeroStats(h.id, state.gearIdx, preview) : h.stats;

    const statKeys = ['HP', 'ATK', 'MAG', 'DEF', 'SPD', 'CRIT'];
    return `
      ${renderHeroStrip()}
      <div class="grid-eq">
        <div class="arch-plate">
          ${filigreeCorners(false)}
          <div class="plate-pad" style="gap:10px;">
            <div class="plate-head"><span class="plate-title">${h.name}</span><span class="plate-meta">Lv.${h.lv} · ${h.role}</span></div>
            <div class="eq-alcove">
              <canvas class="px sprite-bob" width="144" height="144" data-hero-stage="${h.id}" data-bob="0.4"></canvas>
              <div class="alcove-shadow"></div>
              <div class="alcove-floor"></div>
            </div>
            <div class="stat-ledger">
              ${statKeys.map((k) => {
                const cur = h.stats[k];
                const nxt = previewStats[k];
                const diff = nxt - cur;
                const fmt = (v) => (k === 'CRIT' ? `${v}%` : v.toLocaleString('en-US'));
                const dCls = diff > 0 ? 'up show' : diff < 0 ? 'dn show' : 'up';
                const dTxt = diff > 0 ? `+${diff}` : diff < 0 ? `${diff}` : '';
                return `
                  <div class="stat-row">
                    <span class="stat-k">${k}</span>
                    <span class="stat-right">
                      <span class="stat-v" data-stat-key="${k}">${fmt(nxt)}</span>
                      <span class="delta-chip ${dCls}">${dTxt}</span>
                    </span>
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>

        <div class="arch-plate">
          ${filigreeCorners(false)}
          <div class="plate-pad" style="gap:8px;overflow:hidden;">
            <div class="plate-head"><span class="plate-title">Equipped Gear (${h.gear.length} Slots)</span><span class="plate-meta">${h.weaponType}</span></div>
            <div class="h-list" style="overflow-y:auto;max-height:268px;gap:2px;">
              ${h.gear.map((item, idx) => `
                <div class="h-row ${idx === state.gearIdx ? 'selected' : ''}" data-eq-slot="${idx}" style="min-height:30px;padding:3px 8px;">
                  <span class="row-l">
                    <i class="r-bar ${String(item.rarity).toLowerCase()}"></i>
                    ${iconSlotHtml({ gearSlot: item.dollSlot || '', gearId: item.dollId || '', fallbackKey: item.slot, rarity: item.rarity })}
                    <span class="slot-k">${item.slot}</span>
                    <span class="row-title">${item.name}</span>
                  </span>
                  <span class="row-r">
                    <span class="row-val gold">+${item.enh}${item.enh >= item.maxEnh ? ' ◆' : ''}</span>
                  </span>
                </div>
              `).join('')}
            </div>
            <div class="sec-block" style="margin-top:auto;">
              <div class="sec-lbl">Swap Bag · ${g.slot}</div>
              ${alts.length ? `
                <div class="h-list" style="overflow-y:auto;max-height:132px;gap:4px;">
                  ${alts.map((alt, aIdx) => `
                    <div class="h-row ${state.previewAltIdx === aIdx ? 'selected' : ''}" data-preview-alt="${aIdx}" style="min-height:32px;padding:4px 8px;">
                      <span class="row-l">
                        <i class="r-bar ${String(alt.rarity).toLowerCase()}"></i>
                        ${iconSlotHtml({ gearSlot: alt.dollSlot || '', gearId: alt.dollId || '', fallbackKey: g.slot, rarity: alt.rarity })}
                        <span class="row-title">${alt.name}</span>
                        <span class="row-val">+${alt.enh}</span>
                      </span>
                      <button type="button" class="btn-sm pri" data-equip-alt="${aIdx}">Equip</button>
                    </div>
                  `).join('')}
                </div>
              ` : `<div class="sec-copy">No spare ${g.slot} in satchel.</div>`}
            </div>
          </div>
        </div>

        <div class="arch-plate hi" id="cm-eq-inspector">
          ${filigreeCorners(true)}
          <div class="plate-pad">
            <div class="insp-head">
              ${iconSlotHtml({ gearSlot: shown.dollSlot || '', gearId: shown.dollId || '', fallbackKey: shown.slot, rarity: shown.rarity, lg: true })}
              <div style="flex:1;min-width:0;">
                <div class="plate-title lg">${shown.name}</div>
                <div class="row-sub"><span class="rarity-${rCls}">${shown.rarity}</span> · ${shown.slot} · Enh +${shown.enh} / +${shown.maxEnh}</div>
                <div class="row-sub">${shown.dollSlot ? 'Appears live on Chronicle-48 sprite' : 'Accessory Slot · Stats & Passives Only'}</div>
              </div>
              ${preview ? `<button type="button" class="btn-sm pri" data-equip-alt="${state.previewAltIdx}">Equip</button>` : ''}
            </div>
            <div class="sec-block">
              <div class="sec-kv"><span class="sec-lbl">Enhance Tier</span><span class="row-val gold">+${shown.enh} / +${shown.maxEnh}</span></div>
              <div class="xp-track"><div class="xp-fill" style="transform:scaleX(${(shown.enh / Math.max(1, shown.maxEnh)).toFixed(3)})"></div></div>
            </div>
            ${shown.art ? `
              <div class="sec-block">
                <div class="sec-kv"><span class="sec-lbl">Weapon Art: ${shown.art}</span><span class="row-val">${shown.artMastery}%</span></div>
                <div class="xp-track"><div class="xp-fill" style="transform:scaleX(${(shown.artMastery / 100).toFixed(3)})"></div></div>
              </div>
            ` : ''}
            <div class="sec-block">
              <div class="sec-lbl">Augments (${(shown.augments || []).length})</div>
              <div class="aug-list">
                ${(shown.augments || []).map((a) => `<div class="aug-chip">${a}</div>`).join('')}
              </div>
            </div>
            <div class="btn-row">
              <button type="button" class="btn-arch pri" id="cm-eq-open-forge">Forge Gear</button>
              <button type="button" class="btn-arch" id="cm-eq-open-ward">Wardrobe</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderGems() {
    const h = activeHeroVm();
    const sk = h.sockets[state.socketIdx] || h.sockets[0];
    const filteredPouch = persist.gemPouch.filter((g) => state.pouchFilter === 'all' || g.type === state.pouchFilter);
    const activePouch = filteredPouch[state.pouchIdx] || filteredPouch[0] || persist.gemPouch[0];
    const inspectingSocket = sk.lv > 0;
    const activeGem = inspectingSocket ? sk : (activePouch || sk);
    const upgCost = activeGem.lv >= 1 && activeGem.lv < 5 ? GEM_UPGRADE_COSTS[activeGem.lv] : null;
    const matHave = upgCost ? (persist.materials[upgCost.matId] ?? 0) : 0;
    const shardHave = persist.materials.ash_shard ?? 0;
    const gil = getGil();
    const matReady = upgCost ? (matHave >= upgCost.need && gil >= upgCost.gil) : false;

    const cxList = [60, 174, 288, 402];
    const constNodes = h.sockets.map((s, idx) => {
      const cx = cxList[idx];
      const cy = 54;
      const sel = idx === state.socketIdx;
      const fill = s.type === 'magic' ? '#5ec2e8' : s.type === 'stat' ? '#67c99a' : 'rgba(14,15,22,0.94)';
      const stroke = sel ? '#f6d671' : s.type === 'magic' ? '#9de2ff' : s.type === 'stat' ? '#a6f2cb' : s.type === 'locked' ? '#6c7385' : '#e7ce99';
      const lbl = s.lv > 0 ? (s.name.length > 13 ? `${s.name.slice(0, 12)}…` : s.name) : s.type === 'locked' ? 'Locked' : 'Open Slot';
      return `
        <g class="const-node" data-socket-idx="${idx}" data-drop-slot="${idx}">
          ${sel ? `<polygon points="${cx},${cy - 23} ${cx + 23},${cy} ${cx},${cy + 23} ${cx - 23},${cy}" fill="none" stroke="#f6d671" stroke-width="1.3"/>` : ''}
          <polygon class="sock-poly" points="${cx},${cy - 17} ${cx + 17},${cy} ${cx},${cy + 17} ${cx - 17},${cy}"
            fill="${fill}" fill-opacity="${s.lv > 0 ? '0.26' : '0.92'}" stroke="${stroke}" stroke-width="${sel ? '1.8' : '1.2'}"/>
          ${s.lv > 0 ? `<polygon points="${cx},${cy - 8} ${cx + 8},${cy} ${cx},${cy + 8} ${cx - 8},${cy}" fill="${fill}"/>` : ''}
          ${s.type === 'locked' ? `<path d="M${cx - 5} ${cy - 2}h10v7h-10zM${cx - 3} ${cy - 2}v-3a3 3 0 0 1 6 0v3" fill="none" stroke="#8f96a6" stroke-width="1.3"/>` : ''}
          <text x="${cx}" y="18" text-anchor="middle" fill="${sel ? '#f6d671' : '#8f96a6'}" font-size="13" font-family="Geist, sans-serif">Slot ${ROMAN[idx]}</text>
          <text x="${cx}" y="98" text-anchor="middle" fill="${s.lv > 0 ? '#f5f1e8' : '#8f96a6'}" font-size="13" font-family="Geist, sans-serif">${lbl}</text>
        </g>
      `;
    }).join('');

    return `
      ${renderHeroStrip()}
      <div class="grid-gems">
        <div class="arch-plate">
          ${filigreeCorners(false)}
          <div class="plate-pad" style="gap:10px;">
            <div class="plate-head"><span class="plate-title">Socket Constellation</span><span class="plate-meta">${countSocketsLong(h.sockets)}</span></div>
            <div class="constellation-box" id="constellation-box">
              <svg class="constellation-svg" viewBox="0 0 460 116" preserveAspectRatio="xMidYMid meet">
                <line x1="60" y1="54" x2="402" y2="54" stroke="rgba(231,206,153,0.34)" stroke-width="1.2"/>
                ${constNodes}
              </svg>
            </div>
            <div class="plate-head" style="padding-bottom:8px;">
              <span class="plate-title">Gem Pouch</span>
              <div style="display:flex;gap:5px;">
                ${['all', 'magic', 'stat'].map((f) => `<button type="button" class="filter-chip ${state.pouchFilter === f ? 'active' : ''}" data-pouch-filter="${f}">${f}</button>`).join('')}
              </div>
            </div>
            <div class="h-list" style="overflow-y:auto;">
              ${filteredPouch.map((g, idx) => `
                <div class="h-row ${!inspectingSocket && idx === state.pouchIdx ? 'selected' : ''}" data-pouch-idx="${idx}">
                  <span class="row-l">
                    ${iconSlotHtml({ icon: g.icon || '', fallbackKey: 'Gem Shards', rarity: g.type })}
                    <span class="row-main">
                      <span class="row-title">${g.name}</span>
                      <span class="row-sub">${g.type === 'magic' ? 'Magic' : 'Stat'} · Lv.${g.lv} +${g.enh}</span>
                    </span>
                  </span>
                  <button type="button" class="btn-sm pri" data-socket-pouch="${idx}">Socket</button>
                </div>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="arch-plate hi">
          ${filigreeCorners(true)}
          <div class="plate-pad" style="gap:12px;">
            <div class="insp-head">
              ${iconSlotHtml({ icon: activeGem.icon || '', fallbackKey: 'Gem Shards', rarity: activeGem.type === 'locked' ? 'common' : activeGem.type, lg: true })}
              <div style="flex:1;min-width:0;">
                <div class="plate-title lg">${activeGem.name}</div>
                <div class="row-sub"><span class="rarity-${activeGem.type === 'magic' ? 'magic' : 'stat'}">${activeGem.type === 'magic' ? 'Magic Gem' : activeGem.type === 'stat' ? 'Stat Gem' : 'Socket'}</span> · ${activeGem.lv > 0 ? `Lv.${activeGem.lv} +${activeGem.enh}` : (sk.slotSrc || 'Equipment')}</div>
              </div>
              <span class="badge-tag brass">Slot ${ROMAN[state.socketIdx]}</span>
            </div>
            <p class="sec-copy">${activeGem.desc || sk.desc || ''}</p>
            <div class="sec-block">
              <div class="sec-kv">
                <span class="sec-lbl">Track I · Upgrade (${activeGem.lv < 5 ? `Lv.${activeGem.lv} → Lv.${activeGem.lv + 1}` : 'Lv.5 Max'})</span>
                <span class="row-val ${upgCost ? (matReady ? 'emerald' : 'danger') : 'gold'}">${upgCost ? `${upgCost.matName} ${matHave}/${upgCost.need} · ${upgCost.gil} Gil` : (activeGem.lv >= 5 ? 'Max Tier' : 'Select Socketed Gem')}</span>
              </div>
              <div class="track-gauge">
                ${[1, 2, 3, 4, 5].map((step) => `<div class="track-pip ${step <= (activeGem.lv || 0) ? (activeGem.type === 'magic' ? 'on-magic' : 'on-stat') : ''}"></div>`).join('')}
              </div>
              ${inspectingSocket && upgCost ? `<button type="button" class="btn-arch" id="cm-btn-gem-upg">Upgrade to Lv.${sk.lv + 1} (${upgCost.need} ${upgCost.matName} · ${matHave})</button>` : ''}
            </div>
            <div class="sec-block">
              <div class="sec-kv">
                <span class="sec-lbl">Track II · Enhance (+${activeGem.enh || 0} → +${Math.min(10, (activeGem.enh || 0) + 1)})</span>
                <span class="row-val emerald">${shardHave} Ash Shards</span>
              </div>
              <div class="xp-track"><div class="xp-fill" style="transform:scaleX(${((activeGem.enh || 0) / 10).toFixed(2)})"></div></div>
              ${inspectingSocket && sk.enh < 10 ? `<button type="button" class="btn-arch" id="cm-btn-gem-enh">Enhance to +${sk.enh + 1} (2 Shards)</button>` : ''}
            </div>
            <div class="sec-block">
              <div class="sec-kv"><span class="sec-lbl">Slot Source</span><span class="row-val">${sk.slotSrc || 'Equipment'}</span></div>
              <div class="sec-kv"><span class="sec-lbl">Gem Origin</span><span class="row-val">${activeGem.source || 'Camp Pouch'}</span></div>
            </div>
            <div class="btn-row">
              ${inspectingSocket
                ? `<button type="button" class="btn-arch danger" id="cm-btn-gem-unsocket">Remove from Slot ${ROMAN[state.socketIdx]}</button>`
                : (activePouch ? `<button type="button" class="btn-arch pri" data-socket-pouch="${state.pouchIdx}">Socket ${activePouch.name} into Slot ${ROMAN[state.socketIdx]}</button>` : '')}
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderArts() {
    const h = activeHeroVm();
    const art = h.arts[state.artIdx] || h.arts[0];
    const eqArts = h.arts.filter((a) => a.equipped);
    const reqXp = RARITY_MASTERY_XP[art?.rarity] || 600;
    const curXp = Math.round(((art?.mastery || 0) / 100) * reqXp);

    return `
      ${renderHeroStrip()}
      <div class="grid-arts">
        <div class="arch-plate">
          ${filigreeCorners(false)}
          <div class="plate-pad" style="gap:10px;">
            <div class="plate-head"><span class="plate-title">${h.name}'s Arts</span><span class="plate-meta">${eqArts.length} Equipped</span></div>
            <div class="h-list" style="overflow-y:auto;">
              ${h.arts.map((a, idx) => `
                <div class="h-row ${idx === state.artIdx ? 'selected' : ''}" data-art-idx="${idx}">
                  <span class="row-l">
                    ${iconSlotHtml({ icon: a.icon || '', fallbackKey: 'Art', rarity: a.rarity })}
                    <span class="row-main">
                      <span class="row-title">${a.name}</span>
                      <span class="row-sub">${a.kind} · ${a.weapon} · ${a.mastery}%</span>
                    </span>
                  </span>
                  <span class="row-val ${a.equipped ? 'gold' : ''}">${a.equipped ? 'Active' : 'Ready'}</span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="arch-plate hi">
          ${filigreeCorners(true)}
          <div class="plate-pad" style="gap:10px;">
            ${art ? `
              <div class="insp-head">
                ${iconSlotHtml({ icon: art.icon || '', fallbackKey: 'Art', rarity: art.rarity, lg: true })}
                <div style="flex:1;min-width:0;">
                  <div class="plate-title lg">${art.name}</div>
                  <div class="row-sub"><span class="rarity-${String(art.rarity).toLowerCase()}">${art.rarity}</span> · ${art.kind} · ${art.weapon}</div>
                </div>
                <button type="button" class="btn-sm ${art.equipped ? 'danger' : 'pri'}" id="cm-btn-toggle-art">${art.equipped ? 'Unequip' : 'Equip'}</button>
              </div>
              <p class="sec-copy">${art.desc}</p>
              <div class="tag-row">
                <span class="intel-tag">${art.hits} Hit</span>
                <span class="intel-tag">${art.target}</span>
                <span class="intel-tag">${art.el}</span>
                <span class="intel-tag good">+${art.soul} Soul</span>
              </div>
              <div class="sec-block">
                <div class="sec-kv"><span class="sec-lbl">Mastery (${art.rarity} · ${reqXp} XP cap)</span><span class="row-val gold">${curXp} / ${reqXp} XP (${art.mastery}%)</span></div>
                <div class="xp-track"><div class="xp-fill" style="transform:scaleX(${(art.mastery / 100).toFixed(3)})"></div></div>
              </div>
            ` : ''}
            <div class="sec-block">
              <div class="sec-lbl">Active Battle Arts Loadout (${eqArts.length}/4)</div>
              <div class="h-list">
                ${eqArts.map((a) => `
                  <div class="h-row" style="min-height:38px;padding:4px 8px;">
                    <span class="row-l">
                      ${iconSlotHtml({ icon: a.icon || '', fallbackKey: 'Art', rarity: a.rarity })}
                      <span class="row-title">${a.name}</span>
                    </span>
                    <span class="row-val gold">+${a.soul} Soul</span>
                  </div>
                `).join('')}
              </div>
            </div>
            <div class="sec-block" style="margin-top:auto;">
              <div class="sec-lbl">Mastery Carryover Rules</div>
              <div class="sec-copy">Arts on equipped gear can be used immediately. Reaching 100% Mastery permanently banks the Art for ${h.name} across matching weapon classes.</div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderWardrobe() {
    const h = activeHeroVm();
    const list = h.wardrobe.filter((w) => state.wardFilter === 'All' || w.slot === state.wardFilter);
    return `
      ${renderHeroStrip()}
      <div class="grid-ward">
        <div class="arch-plate">
          ${filigreeCorners(false)}
          <div class="plate-pad" style="gap:10px;">
            <div class="plate-head" style="flex-wrap:wrap;gap:6px;">
              <span class="plate-title">Glamour &amp; Cosmetics</span>
              <div style="display:flex;gap:4px;flex-wrap:wrap;">
                ${['All', 'Hair', 'Weapon', 'Armor', 'Gloves', 'Shoes', 'Helm', 'Cape'].map((f) => `<button type="button" class="filter-chip ${state.wardFilter === f ? 'active' : ''}" data-ward-filter="${f}">${f}</button>`).join('')}
              </div>
            </div>
            <div class="h-list" style="overflow-y:auto;">
              ${list.map((w, idx) => {
                const isEquipped = h.glamour?.[w.slot] === w.item;
                const wrongType = w.slot === 'Weapon' && w.weaponType !== h.weaponType;
                const dollSlot = CAMP_SLOT_TO_DOLL[w.slot] || 'outfit';
                const statusLabel = w.slot === 'Hair'
                  ? 'Cosmetic Hair (Unlocked)'
                  : (w.unlocked ? 'Unlocked (+15)' : `Unlock +${w.maxEnh} (Now +${w.enh})`);
                return `
                  <div class="h-row ${isEquipped ? 'selected' : ''}">
                    <span class="row-l">
                      ${iconSlotHtml({ gearSlot: dollSlot, gearId: w.dollId || '', fallbackKey: w.slot, rarity: w.unlocked ? 'epic' : 'common' })}
                      <span class="row-main">
                        <span class="row-title">${w.item}</span>
                        <span class="row-sub">${w.slot} · ${statusLabel}</span>
                      </span>
                    </span>
                    ${w.unlocked && !wrongType
                      ? `<button type="button" class="btn-sm ${isEquipped ? '' : 'pri'}" data-apply-glam="${idx}">${isEquipped ? 'Active' : 'Apply'}</button>`
                      : `<span class="row-val">${wrongType ? 'Type Lock' : 'Locked'}</span>`}
                  </div>
                `;
              }).join('')}
            </div>
          </div>
        </div>

        <div class="arch-plate hi">
          ${filigreeCorners(true)}
          <div class="plate-pad" style="gap:12px;">
            <div class="plate-head"><span class="plate-title">Live Chronicle-48 Dais</span><span class="plate-meta">${h.name} · ${h.role}</span></div>
            <div class="ward-dais">
              <canvas class="px sprite-bob" width="192" height="192" data-hero-stage="${h.id}" data-bob="0.6"></canvas>
              <div class="alcove-shadow" style="width:120px;"></div>
              <div class="alcove-floor"></div>
            </div>
            <div class="aug-list" style="display:grid;grid-template-columns:1fr 1fr;gap:5px;">
              <div class="aug-chip">Hair: ${h.glamour?.Hair || 'Default'}</div>
              <div class="aug-chip">Weapon: ${h.glamour?.Weapon || 'Equipped'}</div>
              <div class="aug-chip">Armor: ${h.glamour?.Armor || 'Equipped'}</div>
              <div class="aug-chip">Gloves: ${h.glamour?.Gloves || 'Equipped'}</div>
              <div class="aug-chip">Shoes: ${h.glamour?.Shoes || 'Equipped'}</div>
              <div class="aug-chip">Helm: ${h.glamour?.Helm || 'Equipped'}</div>
              <div class="aug-chip">Cape: ${h.glamour?.Cape || 'Equipped'}</div>
            </div>
            <div class="btn-row">
              <button type="button" class="btn-arch" id="cm-btn-reset-glamour">Reset to Equipped Look</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderForge() {
    const h = activeHeroVm();
    const g = h.gear[state.forgeGearIdx] || h.gear[0];
    const rCls = String(g.rarity || 'Rare').toLowerCase();
    const gil = getGil();
    const shards = persist.materials.ash_shard ?? 0;
    const cubes = persist.materials.prism_cube ?? 0;
    const cores = persist.materials.runic_core ?? 0;
    const isMax = g.enh >= g.maxEnh;

    let rightHtml = '';
    if (state.forgeTab === 'enhance') {
      rightHtml = `
        <div class="insp-head">
          ${iconSlotHtml({ gearSlot: g.dollSlot || '', gearId: g.dollId || '', fallbackKey: g.slot, rarity: g.rarity, lg: true })}
          <div style="flex:1;min-width:0;">
            <div class="plate-title lg">${g.name}</div>
            <div class="row-sub"><span class="rarity-${rCls}">${g.rarity}</span> · ${g.slot} · Enh +${g.enh} / +${g.maxEnh}</div>
          </div>
          <span class="badge-tag brass">${isMax ? 'Max +15' : `+${g.enh} → +${g.enh + 1}`}</span>
        </div>
        <p class="sec-copy">Raises base stats +2.5% per temper level. Reaching +15 permanently unlocks ${g.name} in ${h.name}'s Wardrobe.</p>
        <div class="sec-block">
          <div class="sec-kv"><span class="sec-lbl">Temper Progress</span><span class="row-val gold">${g.enh} / ${g.maxEnh}</span></div>
          <div class="xp-track" style="height:6px;"><div class="xp-fill" style="transform:scaleX(${(g.enh / g.maxEnh).toFixed(3)})"></div></div>
        </div>
        <div class="sec-block">
          <div class="sec-kv"><span class="sec-lbl">Material Cost</span><span class="row-val ${shards >= 2 ? 'emerald' : 'danger'}">2 Ash Shards (${shards} owned)</span></div>
        </div>
        <div class="btn-row">
          ${isMax
            ? '<span class="badge-tag brass">Max Enhance (+15) Reached — Wardrobe Appearance Unlocked!</span>'
            : `<button type="button" class="btn-arch pri" id="cm-btn-forge-enhance">Enhance to +${g.enh + 1} (2 Ash Shards)</button>`}
        </div>
      `;
    } else if (state.forgeTab === 'augment') {
      const curLines = g.augments || [];
      const newLines = state.pendingAugment || [];
      rightHtml = `
        <div class="insp-head">
          ${iconSlotHtml({ gearSlot: g.dollSlot || '', gearId: g.dollId || '', fallbackKey: g.slot, rarity: g.rarity, lg: true })}
          <div style="flex:1;min-width:0;">
            <div class="plate-title lg">Prism Cube Augment · ${g.name}</div>
            <div class="row-sub"><span class="rarity-${rCls}">${g.rarity}</span> · Enh +${g.enh} · Safe Cubing (Keep Old vs Take New)</div>
          </div>
          <span class="badge-tag brass">${cubes} Cubes</span>
        </div>
        <div class="aug-grid">
          <div class="aug-slab">
            <div class="sec-lbl">Current Lines</div>
            ${[0, 1, 2].map((i) => {
              const a = curLines[i];
              if (!a) return '<div class="reel-window"><div class="reel-item" style="color:var(--muted-stone);">— Empty Line —</div></div>';
              const isLeg = a.includes('Gem Slot');
              return `<div class="reel-window ${isLeg ? 'leg-line' : ''}"><div class="reel-item ${isLeg ? 'leg' : 'cur'}">◆ ${a}</div></div>`;
            }).join('')}
            <div style="margin-top:auto;">
              <button type="button" class="btn-arch" id="cm-btn-keep-aug" style="width:100%;" ${state.pendingAugment ? '' : 'disabled'}>Keep Old</button>
            </div>
          </div>
          <div class="aug-bridge">
            <i class="emblem-diamond" aria-hidden="true"></i>
          </div>
          <div class="aug-slab new-slab">
            <div class="sec-lbl" style="color:var(--brass-bright);">New Roll</div>
            ${[0, 1, 2].map((rIdx) => {
              const a = newLines[rIdx] || 'Roll Prism Cube to preview';
              const isLeg = a.includes('Gem Slot');
              return `
                <div class="reel-window ${state.pendingAugment && !state.reelSpinning && isLeg ? 'leg-line' : ''}" data-reel-win="${rIdx}">
                  <div class="reel-track" data-reel-track="${rIdx}">
                    <div class="reel-item ${state.pendingAugment ? (isLeg ? 'leg' : 'std') : ''}" style="${state.pendingAugment ? '' : 'color:var(--muted-stone);'}">${state.pendingAugment ? `◆ ${a}` : a}</div>
                  </div>
                </div>
              `;
            }).join('')}
            <div style="margin-top:auto;">
              <button type="button" class="btn-arch pri" id="cm-btn-take-aug" style="width:100%;" ${state.pendingAugment ? '' : 'disabled'}>Take New</button>
            </div>
          </div>
        </div>
        <div class="btn-row">
          <button type="button" class="btn-arch pri" id="cm-btn-roll-cube" ${cubes <= 0 ? 'disabled' : ''}>Roll Prism Cube (1 Cube · ${cubes} owned)</button>
        </div>
      `;
    } else {
      rightHtml = `
        <div class="plate-head"><span class="plate-title lg">Gem Craft · Lv.1 +0</span><span class="plate-meta">${shards} Shards · ${cores} Cores</span></div>
        <div class="h-list" style="overflow-y:auto;">
          ${CRAFTABLE_GEMS.map((cg, idx) => `
            <div class="h-row">
              <span class="row-l">
                ${iconSlotHtml({ icon: cg.icon || '', fallbackKey: 'Gem Shards', rarity: cg.type })}
                <span class="row-main">
                  <span class="row-title">${cg.name}</span>
                  <span class="row-sub">${cg.desc} · ${cg.shardCost} Shards, ${cg.coreCost} Cores</span>
                </span>
              </span>
              <button type="button" class="btn-sm pri" data-craft-idx="${idx}">Craft</button>
            </div>
          `).join('')}
        </div>
      `;
    }

    return `
      ${renderHeroStrip()}
      <div class="grid-forge">
        <div class="arch-plate">
          ${filigreeCorners(false)}
          <div class="plate-pad" style="gap:10px;">
            <div class="plate-head"><span class="plate-title">Target Gear</span><span class="plate-meta">${gil.toLocaleString('en-US')} Gil</span></div>
            <div class="h-list" style="overflow-y:auto;">
              ${h.gear.map((item, idx) => `
                <div class="h-row ${idx === state.forgeGearIdx ? 'selected' : ''}" data-forge-slot="${idx}">
                  <span class="row-l">
                    ${iconSlotHtml({ gearSlot: item.dollSlot || '', gearId: item.dollId || '', fallbackKey: item.slot, rarity: item.rarity })}
                    <span class="row-main">
                      <span class="row-title">${item.name}</span>
                      <span class="row-sub">${item.slot}</span>
                    </span>
                  </span>
                  <span class="row-val gold">+${item.enh}</span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>
        <div class="arch-plate hi">
          ${filigreeCorners(true)}
          <div class="plate-pad" style="gap:12px;">
            <div class="forge-modes" style="border-bottom:1px solid var(--hairline-quiet);">
              <button type="button" class="forge-mode-btn ${state.forgeTab === 'enhance' ? 'active' : ''}" data-ftab="enhance">Enhance (+0&rarr;+15)</button>
              <button type="button" class="forge-mode-btn ${state.forgeTab === 'augment' ? 'active' : ''}" data-ftab="augment">Augment (Prism Cube)</button>
              <button type="button" class="forge-mode-btn ${state.forgeTab === 'craft' ? 'active' : ''}" data-ftab="craft">Gem Craft</button>
            </div>
            ${rightHtml}
          </div>
        </div>
      </div>
    `;
  }

  function renderItems() {
    const items = getItemsList();
    const filtered = items.filter((it) => state.itemCat === 'All' || it.cat === state.itemCat);
    const cur = filtered[state.itemIdx] || filtered[0];
    const active = HEROES.slice(0, MAX_BATTLE_HEROES).map((_, i) => getHeroViewModel(i));

    return `
      <div class="grid-items">
        <div class="arch-plate">
          ${filigreeCorners(false)}
          <div class="plate-pad" style="gap:10px;">
            <div class="plate-head">
              <span class="plate-title">Satchel</span>
              <div style="display:flex;gap:5px;flex-wrap:wrap;">
                ${['All', 'Consumables', 'Materials', 'Gem Shards', 'Key Items'].map((c) => `<button type="button" class="filter-chip ${state.itemCat === c ? 'active' : ''}" data-item-cat="${c}">${c}</button>`).join('')}
              </div>
            </div>
            <div class="h-list" style="overflow-y:auto;">
              ${filtered.map((it, idx) => `
                <div class="h-row ${idx === state.itemIdx ? 'selected' : ''}" data-item-idx="${idx}">
                  <span class="row-l">
                    ${iconSlotHtml({ fallbackKey: it.cat, rarity: it.kind === 'key' ? 'legendary' : 'common' })}
                    <span class="row-main">
                      <span class="row-title">${it.name}</span>
                      <span class="row-sub">${it.cat} · ${it.source}</span>
                    </span>
                  </span>
                  <span class="row-val">&times;${it.qty}</span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="arch-plate hi">
          ${filigreeCorners(true)}
          <div class="plate-pad" style="gap:12px;">
            ${cur ? `
              <div class="insp-head">
                ${iconSlotHtml({ fallbackKey: cur.cat, rarity: cur.kind === 'key' ? 'legendary' : 'common', lg: true })}
                <div style="flex:1;min-width:0;">
                  <div class="plate-title lg">${cur.name} (&times;${cur.qty})</div>
                  <div class="row-sub">${cur.cat} · ${cur.source}</div>
                </div>
                <span class="badge-tag">${cur.kind === 'heal' ? 'Consumable' : 'Material'}</span>
              </div>
              <p class="sec-copy">${cur.desc}</p>
            ` : ''}
            <div class="sec-block">
              <div class="sec-lbl">Camp Triage (Use Heal on Vanguard)</div>
              <div class="h-list">
                ${active.map((h) => `
                  <div class="h-row">
                    <span class="row-l" style="flex:1;">
                      ${iconSlotHtml({ heroId: h.id, rarity: 'rare' })}
                      <span class="row-main" style="flex:1;">
                        <span class="row-title">${h.name} <span class="row-sub">(${h.hp.toLocaleString('en-US')} / ${h.maxHp.toLocaleString('en-US')} HP)</span></span>
                        <span class="hp-track" style="margin-top:4px;display:block;"><span class="hp-fill" style="display:block;transform:scaleX(${(h.hp / Math.max(1, h.maxHp)).toFixed(3)})"></span></span>
                      </span>
                    </span>
                    <button type="button" class="btn-sm pri" data-triage-hero="${h.id}" ${!cur || cur.kind !== 'heal' || cur.qty <= 0 ? 'disabled' : ''}>Heal</button>
                  </div>
                `).join('')}
              </div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderQuest() {
    const filtered = persist.quests.filter((q) => q.status === state.questFilter);
    const cur = filtered[state.questIdx] || filtered[0];
    const rewardKey = (label) => {
      const l = label.toLowerCase();
      if (l.includes('cube') || l.includes('prism') || l.includes('gem')) return 'Gem Shards';
      if (l.includes('relic') || l.includes('crest') || l.includes('sigil')) return 'Key Items';
      if (l.includes('gil') || l.includes('gold')) return 'Consumables';
      return 'Materials';
    };
    return `
      <div class="grid-quest">
        <div class="arch-plate">
          ${filigreeCorners(false)}
          <div class="plate-pad" style="gap:10px;">
            <div class="plate-head">
              <span class="plate-title">Chronicle Quests</span>
              <div style="display:flex;gap:5px;">
                ${['Active', 'Completed'].map((f) => `<button type="button" class="filter-chip ${state.questFilter === f ? 'active' : ''}" data-q-filter="${f}">${f}</button>`).join('')}
              </div>
            </div>
            <div class="h-list" style="overflow-y:auto;">
              ${filtered.map((q, idx) => `
                <div class="h-row ${idx === state.questIdx ? 'selected' : ''}" data-q-idx="${idx}">
                  <span class="row-l">
                    ${iconSlotHtml({ fallbackKey: 'Quest', rarity: q.tracked ? 'legendary' : 'rare' })}
                    <span class="row-main">
                      <span class="row-title">${q.title}</span>
                      <span class="row-sub">${q.ch} · ${q.zone} · ${q.lv}</span>
                    </span>
                  </span>
                  ${q.tracked ? '<span class="row-val gold">Tracked</span>' : ''}
                </div>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="arch-plate hi">
          ${filigreeCorners(true)}
          <div class="plate-pad" style="gap:10px;">
            ${cur ? `
              <div class="insp-head">
                ${iconSlotHtml({ fallbackKey: 'Quest', rarity: cur.tracked ? 'legendary' : 'rare', lg: true })}
                <div style="flex:1;min-width:0;">
                  <div class="plate-title lg">${cur.title}</div>
                  <div class="row-sub">${cur.ch} · ${cur.zone} · ${cur.lv}</div>
                </div>
                <span class="badge-tag ${cur.tracked ? 'brass' : ''}">${cur.tracked ? 'Tracked' : cur.status}</span>
              </div>
              <p class="sec-copy">${cur.desc}</p>
              <div class="sec-block">
                <div class="sec-lbl">Route &amp; Area Intel</div>
                <div class="tag-row">
                  <span class="intel-tag">${cur.zone}</span>
                  <span class="intel-tag">${cur.lv}</span>
                  <span class="intel-tag warn">${cur.zone.includes('Citadel') ? 'Fire / Dark Hazard' : 'Briar / Poison Hazard'}</span>
                </div>
              </div>
              <div class="sec-block">
                <div class="sec-lbl">Objectives</div>
                <div class="quest-obj-list">
                  ${cur.objectives.map((o) => `
                    <div class="quest-obj-item" style="color:${o.done ? 'var(--emerald)' : 'var(--ivory)'};">
                      <i class="quest-pip ${o.done ? 'done' : ''}" aria-hidden="true"></i>
                      <span>${o.text}</span>
                    </div>
                  `).join('')}
                </div>
              </div>
              <div class="sec-block">
                <div class="sec-lbl">Rewards</div>
                <div class="reward-grid">
                  ${cur.rewards.map((r) => `
                    <div class="reward-card">
                      ${iconSlotHtml({ fallbackKey: rewardKey(r), rarity: r.toLowerCase().includes('relic') || r.toLowerCase().includes('cube') ? 'epic' : 'rare' })}
                      <span class="row-title">${r}</span>
                    </div>
                  `).join('')}
                </div>
              </div>
              <div class="btn-row">
                <button type="button" class="btn-arch pri" id="cm-btn-track-quest">${cur.tracked ? 'Untrack Quest' : 'Track Quest'}</button>
                <button type="button" class="btn-arch" id="cm-btn-quest-atlas">Open on Atlas</button>
              </div>
            ` : ''}
          </div>
        </div>
      </div>
    `;
  }

  function renderChronicle() {
    const entries = getChronicleEntries();
    const cur = entries[state.chronIdx] || entries[0];
    return `
      <div class="grid-chron">
        <div class="arch-plate">
          ${filigreeCorners(false)}
          <div class="plate-pad" style="gap:10px;">
            <div class="plate-head"><span class="plate-title">Bestiary (${entries.length})</span><span class="plate-meta">Live</span></div>
            <div class="h-list" style="overflow-y:auto;">
              ${entries.map((e, idx) => `
                <div class="h-row ${idx === state.chronIdx ? 'selected' : ''}" data-chron-idx="${idx}">
                  <span class="row-l">
                    ${iconSlotHtml({ icon: `./assets/sprites/${e.sprite}.png`, rarity: e.tag === 'Boss' ? 'legendary' : e.tag === 'Elite' ? 'epic' : 'common' })}
                    <span class="row-main">
                      <span class="row-title">${e.name}</span>
                      <span class="row-sub">${e.zone} · ${e.tag} · Lv.${e.lv}</span>
                    </span>
                  </span>
                </div>
              `).join('')}
            </div>
          </div>
        </div>

        <div class="arch-plate hi">
          ${filigreeCorners(true)}
          <div class="plate-pad" style="gap:10px;">
            ${cur ? `
              <div class="insp-head">
                ${iconSlotHtml({ icon: `./assets/sprites/${cur.sprite}.png`, rarity: cur.tag === 'Boss' ? 'legendary' : cur.tag === 'Elite' ? 'epic' : 'rare', lg: true })}
                <div style="flex:1;min-width:0;">
                  <div class="plate-title lg">${cur.name}</div>
                  <div class="row-sub">${cur.zone} · ${cur.tag} · Lv.${cur.lv}</div>
                </div>
                <span class="badge-tag ${cur.tag === 'Boss' ? 'brass' : ''}">${cur.tag}</span>
              </div>
              <div class="chron-alcove">
                <img class="px" src="./assets/sprites/${cur.sprite}.png" width="96" height="96" style="object-fit:contain;" alt="${cur.name}">
              </div>
              <div class="chron-stat-strip">
                <div class="chron-stat-cell"><span class="k">HP</span><span class="v">${cur.hp}</span></div>
                <div class="chron-stat-cell"><span class="k">DEF</span><span class="v">${cur.def}</span></div>
                <div class="chron-stat-cell"><span class="k">SPD</span><span class="v">${cur.spd}</span></div>
                <div class="chron-stat-cell"><span class="k">Stagger</span><span class="v">${cur.tag === 'Boss' ? '6' : cur.tag === 'Elite' ? '4' : '2'}</span></div>
              </div>
              <div class="sec-block">
                <div class="sec-lbl">Weaknesses</div>
                <div class="tag-row">
                  ${cur.weak.length ? cur.weak.map((w) => `<span class="intel-tag" style="display:inline-flex;align-items:center;gap:6px;">${renderEmblemSvg(w)} ${w}</span>`).join('') : '<span class="sec-copy">None recorded</span>'}
                </div>
              </div>
              <div class="sec-copy">${cur.lore}</div>
              <div class="sec-block" style="margin-top:auto;">
                <div class="sec-lbl">Drop Sources</div>
                <div class="reward-grid">
                  ${cur.drops.map((d) => `
                    <div class="reward-card">
                      ${iconSlotHtml({ fallbackKey: d.rate === 'Rare' ? 'Gem Shards' : 'Materials', rarity: d.rate === 'Rare' ? 'rare' : 'common' })}
                      <span class="row-main">
                        <span class="row-title">${d.item}</span>
                        <span class="row-sub">${d.rate} Drop</span>
                      </span>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}
          </div>
        </div>
      </div>
    `;
  }

  function renderAtlas() {
    const ow = deps.getOverworldState?.();
    const area = OVERWORLD_AREAS[ow?.areaId || 'sunlit_glade'] || OVERWORLD_AREAS.sunlit_glade;
    const nodes = area.nodes || [];
    const edges = area.edges || [];
    const cur = nodes.find((n) => n.id === state.atlasId) || nodes[0];
    const cleared = ow ? isNodeCleared(ow, cur.id) : false;
    const nodeColor = (type) => {
      if (type === 'town') return '#5ec2e8';
      if (type === 'camp') return '#67c99a';
      if (type === 'stronghold' || type === 'boss') return '#e8bd63';
      if (type === 'bounty') return '#f48e82';
      if (type === 'shrine') return '#b78bfa';
      return '#9b9fa9';
    };
    const hexPts = (x, y, r) => [0, 1, 2, 3, 4, 5].map((i) => {
      const a = (Math.PI / 3) * i - Math.PI / 6;
      return `${(x + r * Math.cos(a)).toFixed(1)},${(y + r * Math.sin(a)).toFixed(1)}`;
    }).join(' ');
    const curEnemies = (cur.enemies || []).map((e) => ENEMY_TEMPLATES[e.template]).filter(Boolean);
    const curDrops = [...new Set(curEnemies.flatMap((t) => getEnemyDrops(t, () => 0.1)))].slice(0, 4);

    return `
      <div class="grid-atlas">
        <div class="arch-plate">
          ${filigreeCorners(false)}
          <div class="plate-pad" style="gap:10px;">
            <div class="plate-head"><span class="plate-title">${area.title}</span><span class="plate-meta">${ow?.streak || 0}&times; Streak</span></div>
            <svg class="atlas-svg" viewBox="40 30 890 460" preserveAspectRatio="xMidYMid meet">
              <g stroke="rgba(231,206,153,0.07)" stroke-width="1" fill="none">
                <path d="M40 120c180-30 340 40 520-10s220 30 370 10"/>
                <path d="M40 260c150 35 290-30 480 20s240-35 410-15"/>
                <path d="M40 400c190-25 350 30 540-20s200 20 350 8"/>
              </g>
              ${edges.map((ed) => {
                const a = nodes.find((n) => n.id === ed.a);
                const b = nodes.find((n) => n.id === ed.b);
                if (!a || !b) return '';
                const d = ed.cx !== undefined ? `M${a.x} ${a.y} Q${ed.cx} ${ed.cy} ${b.x} ${b.y}` : `M${a.x} ${a.y} L${b.x} ${b.y}`;
                return `<path d="${d}" fill="none" stroke="rgba(231,206,153,0.34)" stroke-width="2" stroke-dasharray="6 5"/>`;
              }).join('')}
              ${nodes.map((n) => {
                const active = n.id === cur.id;
                const isHere = ow?.currentNodeId === n.id;
                const isClr = ow ? isNodeCleared(ow, n.id) : false;
                const col = nodeColor(n.type);
                return `
                  <g class="hex-node" data-atlas-node="${n.id}">
                    <polygon class="hex-poly" points="${hexPts(n.x, n.y, 28)}"
                      fill="${col}" fill-opacity="${active ? '0.26' : isClr ? '0.14' : '0.08'}"
                      stroke="${col}" stroke-width="${active ? '2.4' : '1.4'}" />
                    ${active ? `<polygon points="${hexPts(n.x, n.y, 34)}" fill="none" stroke="#f6d671" stroke-width="1.3" stroke-dasharray="4 3"/>` : ''}
                    <text x="${n.x}" y="${n.y + 44}" text-anchor="middle" fill="${active ? '#f6d671' : '#f5f1e8'}" font-size="14" font-family="Geist, sans-serif" font-weight="500">${n.name}</text>
                    ${isHere ? `<polygon points="${n.x},${n.y - 8} ${n.x + 7},${n.y} ${n.x},${n.y + 8} ${n.x - 7},${n.y}" fill="#f6d671" stroke="#000" stroke-width="1"/>` : ''}
                  </g>
                `;
              }).join('')}
            </svg>
            <div class="atlas-legend">
              <span class="atlas-leg"><i class="leg-dia" style="background:#5ec2e8;"></i>Town</span>
              <span class="atlas-leg"><i class="leg-dia" style="background:#67c99a;"></i>Camp</span>
              <span class="atlas-leg"><i class="leg-dia" style="background:#9b9fa9;"></i>Battle</span>
              <span class="atlas-leg"><i class="leg-dia" style="background:#f48e82;"></i>Bounty</span>
              <span class="atlas-leg"><i class="leg-dia" style="background:#e8bd63;"></i>Stronghold</span>
            </div>
          </div>
        </div>

        <div class="arch-plate hi">
          ${filigreeCorners(true)}
          <div class="plate-pad" style="gap:10px;">
            <div class="insp-head">
              ${iconSlotHtml({ fallbackKey: cur.type === 'stronghold' ? 'Key Items' : 'Quest', rarity: cur.type === 'stronghold' ? 'legendary' : 'rare', lg: true })}
              <div style="flex:1;min-width:0;">
                <div class="plate-title lg">${cur.name}</div>
                <div class="row-sub">${area.title} · ${cur.type}</div>
              </div>
              <span class="badge-tag ${cleared ? 'brass' : ''}">${cleared ? 'Cleared' : 'Frontier'}</span>
            </div>
            <p class="sec-copy">${cur.summary || ''}</p>
            <div class="sec-block">
              <div class="sec-kv"><span class="sec-lbl">Expedition Streak</span><span class="row-val gold">${ow?.streak || 0}&times;</span></div>
              <div class="sec-kv"><span class="sec-lbl">War Chest</span><span class="row-val">${(ow?.gold || 0).toLocaleString('en-US')} G · ${ow?.seals || 0} Seals · ${ow?.crests || 0} Crests</span></div>
              ${curEnemies.length ? `<div class="sec-kv"><span class="sec-lbl">Hostiles</span><span class="row-val">${curEnemies.map((t) => t.name).join(', ')}</span></div>` : ''}
            </div>
            ${curDrops.length ? `
              <div class="sec-block">
                <div class="sec-lbl">Notable Drops</div>
                <div class="reward-grid">
                  ${curDrops.map((id) => `
                    <div class="reward-card">
                      ${iconSlotHtml({ fallbackKey: 'Materials', rarity: ITEMS[id]?.rarity === 'rare' ? 'rare' : 'common' })}
                      <span class="row-title">${ITEMS[id]?.name || id}</span>
                    </div>
                  `).join('')}
                </div>
              </div>
            ` : ''}
            <div class="btn-row">
              <button type="button" class="btn-arch pri" id="cm-btn-open-atlas">Open Interactive World Atlas</button>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function renderSettings() {
    const b = deps.getBattle?.();
    const ga = deps.gameAudio;
    const rend = deps.getRenderer?.();
    const ow = deps.getOverworldState?.();
    const areaName = ow ? (OVERWORLD_AREAS[ow.areaId]?.title ?? 'Sunlit Glade') : 'Sunlit Glade';
    const curSpeed = Math.max(0.5, Math.min(1.5, Number(b?.speed ?? 1)));
    const speedPct = Math.round(((curSpeed - 0.5) / 1.0) * 100);
    const slowMoOn = Boolean(b?.tacticalSlowMoEnabled);
    const sfxOn = ga ? !ga.muted : persist.settings.uiAudio;
    const bgmOn = ga ? ga.music : true;
    const hd2dOn = rend ? rend.hd2dEnabled : true;

    return `
      <div class="grid-settings">
        <div class="arch-plate">
          ${filigreeCorners(false)}
          <div class="plate-pad" style="gap:12px;">
            <div class="plate-head"><span class="plate-title">Battle &amp; Presentation</span><span class="plate-meta">240fps+</span></div>
            <div class="sec-kv sec-kv-stack">
              <div class="speed-head">
                <span class="row-title">Battle Speed</span>
                <output id="cm-speed-val" class="speed-readout" for="cm-speed-slider">${curSpeed.toFixed(1)}&times;</output>
              </div>
              <div class="ck-speed-slider-wrap">
                <input id="cm-speed-slider" class="ck-speed-slider" type="range" min="0.5" max="1.5" step="0.1" value="${curSpeed.toFixed(1)}" style="--pct:${speedPct}%" aria-label="Battle speed">
                <div class="ck-speed-ticks" aria-hidden="true">
                  <span>0.5&times;</span>
                  <span>1.0&times;</span>
                  <span>1.5&times;</span>
                </div>
              </div>
              <span class="row-sub">Parry timing stays locked at 0.20s in real time</span>
            </div>
            <div class="sec-kv">
              <span class="row-main"><span class="row-title">Tactical Slow-Mo</span><span class="row-sub">Slows battle to 0.25&times; while browsing Skills or Items</span></span>
              <div id="cm-slowmo-seg" class="ck-slowmo-seg" role="group" aria-label="Tactical Slow-Mo">
                <button type="button" data-slowmo="false" aria-pressed="${!slowMoOn}">Off</button>
                <button type="button" data-slowmo="true" aria-pressed="${slowMoOn}">On</button>
              </div>
            </div>
            <div class="sec-kv">
              <span class="row-main"><span class="row-title">HD-2D Stage Lighting</span><span class="row-sub">Dynamic shadows, bloom, and parallax</span></span>
              <button type="button" class="switch-btn ${hd2dOn ? 'on' : ''}" id="cm-set-hd2d">${hd2dOn ? 'HD-2D' : '2D'}</button>
            </div>
            <div class="sec-kv">
              <span class="row-main"><span class="row-title">Reduced Motion</span><span class="row-sub">Minimizes menu transitions and particle drift</span></span>
              <button type="button" class="switch-btn ${persist.settings.reducedMotion ? 'on' : ''}" id="cm-set-motion">${persist.settings.reducedMotion ? 'ON' : 'OFF'}</button>
            </div>
            <div class="sec-block">
              <div class="sec-lbl">Audio Mix</div>
              <div class="sec-kv">
                <span class="row-main"><span class="row-title">Sound Effects &amp; UI Ticks</span><span class="row-sub">Battle SFX and Camp Menu audio</span></span>
                <button type="button" class="switch-btn ${sfxOn ? 'on' : ''}" id="cm-set-sfx">${sfxOn ? 'ON' : 'OFF'}</button>
              </div>
              <div class="sec-kv">
                <span class="row-main"><span class="row-title">Background Music</span><span class="row-sub">Overworld, battle, and boss themes</span></span>
                <button type="button" class="switch-btn ${bgmOn ? 'on' : ''}" id="cm-set-bgm">${bgmOn ? 'ON' : 'OFF'}</button>
              </div>
            </div>
          </div>
        </div>

        <div class="arch-plate hi">
          ${filigreeCorners(true)}
          <div class="plate-pad" style="gap:12px;">
            <div class="plate-head"><span class="plate-title">Controls &amp; Keybinds</span><span class="plate-meta">Gamepad Ready</span></div>
            <div class="stat-ledger" style="flex:none;">
              <div class="stat-row"><span class="stat-k">Navigate</span><span class="kcap">Arrows / WASD / D-Pad</span></div>
              <div class="stat-row"><span class="stat-k">Switch Tabs</span><span class="kcap">Q / E or 1–9, 0, -</span></div>
              <div class="stat-row"><span class="stat-k">Switch Hero</span><span class="kcap">[ / ]</span></div>
              <div class="stat-row"><span class="stat-k">Confirm / Back</span><span class="kcap">Enter / Esc</span></div>
            </div>
            <div class="sec-block" style="margin-top:auto;">
              <div class="sec-lbl">Campaign Auto-Save Summary</div>
              <div class="sec-kv"><span>Active Region</span><span class="row-val gold">${areaName}</span></div>
              <div class="sec-kv"><span>Party Roster</span><span class="row-val">${HEROES.length} Heroes (${MAX_BATTLE_HEROES} Vanguard)</span></div>
              <div class="sec-kv"><span>War Chest</span><span class="row-val">${getGil().toLocaleString('en-US')} G · ${ow?.seals || 0} Seals</span></div>
              <div class="sec-kv"><span>Sync Status</span><span class="row-val emerald">Active (Battle &amp; Atlas)</span></div>
            </div>
          </div>
        </div>
      </div>
    `;
  }

  function bindWorkspaceEvents() {
    wsStageEl.querySelectorAll('[data-pick-hero]').forEach((btn) => {
      btn.onclick = () => {
        state.heroIdx = Number(btn.dataset.pickHero);
        state.gearIdx = 0;
        state.forgeGearIdx = 0;
        state.socketIdx = 0;
        state.artIdx = 0;
        state.previewAltIdx = null;
        state.pendingAugment = null;
        playUiSound('move');
        renderWorkspaceImmediate();
      };
    });

    // Party swap
    wsStageEl.querySelectorAll('[data-party-pos]').forEach((card) => {
      card.onclick = (e) => {
        if (e.target.closest('[data-swap-btn]')) return;
        const pos = Number(card.dataset.partyPos);
        if (state.swapPickPos === null) {
          state.swapPickPos = pos;
          playUiSound('move');
          renderWorkspaceImmediate();
        } else if (state.swapPickPos === pos) {
          state.swapPickPos = null;
          playUiSound('back');
          renderWorkspaceImmediate();
        } else {
          performPartySwap(state.swapPickPos, pos);
        }
      };
    });
    wsStageEl.querySelectorAll('[data-swap-btn]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const pos = Number(btn.dataset.swapBtn);
        if (state.swapPickPos === null) {
          state.swapPickPos = pos;
          playUiSound('move');
          renderWorkspaceImmediate();
        } else if (state.swapPickPos === pos) {
          state.swapPickPos = null;
          playUiSound('back');
          renderWorkspaceImmediate();
        } else {
          performPartySwap(state.swapPickPos, pos);
        }
      };
    });

    // Equipment
    wsStageEl.querySelectorAll('[data-eq-slot]').forEach((row) => {
      row.onclick = () => {
        state.gearIdx = Number(row.dataset.eqSlot);
        state.previewAltIdx = null;
        playUiSound('move');
        renderWorkspaceImmediate();
      };
    });
    wsStageEl.querySelectorAll('[data-preview-alt]').forEach((row) => {
      row.onclick = (e) => {
        if (e.target.closest('[data-equip-alt]')) return;
        const idx = Number(row.dataset.previewAlt);
        state.previewAltIdx = state.previewAltIdx === idx ? null : idx;
        playUiSound('move');
        renderWorkspaceImmediate();
      };
    });
    wsStageEl.querySelectorAll('[data-equip-alt]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        const hSpec = HEROES[state.heroIdx];
        const cd = persist.byHero[hSpec.id];
        const curGear = cd.gear[state.gearIdx];
        const alts = cd.altGear[curGear.slot] || [];
        const altIdx = Number(btn.dataset.equipAlt);
        const alt = alts[altIdx];
        if (!alt) return;
        const prevStats = computeHeroStats(hSpec.id);
        const swappedOut = { ...curGear };
        cd.gear[state.gearIdx] = { ...alt, slot: curGear.slot };
        alts[altIdx] = swappedOut;
        state.previewAltIdx = null;
        applyCampToLiveGame();
        playUiSound('flourish');
        state.toast = `Equipped ${alt.name}`;
        renderTopLeft();
        renderWorkspaceImmediate();
        const nextStats = computeHeroStats(hSpec.id);
        const pairs = Object.keys(nextStats).map((k) => ({
          el: wsStageEl.querySelector(`[data-stat-key="${k}"]`),
          from: prevStats[k],
          to: nextStats[k],
          fmt: (v) => (k === 'CRIT' ? `${Math.round(v)}%` : Math.round(v).toLocaleString('en-US')),
        })).filter((p) => p.el);
        launchStatTweens(pairs);
      };
    });

    const eqForgeBtn = document.getElementById('cm-eq-open-forge');
    if (eqForgeBtn) {
      eqForgeBtn.onclick = () => {
        state.forgeGearIdx = state.gearIdx;
        state.pendingAugment = null;
        playUiSound('confirm');
        switchView('forge');
      };
    }
    const eqWardBtn = document.getElementById('cm-eq-open-ward');
    if (eqWardBtn) {
      eqWardBtn.onclick = () => {
        playUiSound('confirm');
        switchView('wardrobe');
      };
    }

    // Gems
    wsStageEl.querySelectorAll('[data-socket-idx]').forEach((row) => {
      row.onclick = () => {
        state.socketIdx = Number(row.dataset.socketIdx);
        playUiSound('move');
        renderWorkspaceImmediate();
      };
    });
    wsStageEl.querySelectorAll('[data-pouch-filter]').forEach((btn) => {
      btn.onclick = () => {
        state.pouchFilter = btn.dataset.pouchFilter;
        state.pouchIdx = 0;
        playUiSound('move');
        renderWorkspaceImmediate();
      };
    });
    wsStageEl.querySelectorAll('[data-pouch-idx]').forEach((row) => {
      row.onclick = (e) => {
        if (e.target.closest('[data-socket-pouch]')) return;
        state.pouchIdx = Number(row.dataset.pouchIdx);
        playUiSound('move');
        renderWorkspaceImmediate();
      };
      row.onpointerdown = (e) => {
        if (e.button !== 0 || e.target.closest('button')) return;
        const filtered = persist.gemPouch.filter((g) => state.pouchFilter === 'all' || g.type === state.pouchFilter);
        const gem = filtered[Number(row.dataset.pouchIdx)];
        if (gem) dragState = { idx: Number(row.dataset.pouchIdx), gem, startX: e.clientX, startY: e.clientY, active: false };
      };
    });
    wsStageEl.querySelectorAll('[data-socket-pouch]').forEach((btn) => {
      btn.onclick = (e) => {
        e.stopPropagation();
        socketGemFromPouch(Number(btn.dataset.socketPouch), state.socketIdx);
      };
    });
    const upgBtn = document.getElementById('cm-btn-gem-upg');
    if (upgBtn) {
      upgBtn.onclick = () => {
        const hSpec = HEROES[state.heroIdx];
        const sk = persist.byHero[hSpec.id].sockets[state.socketIdx];
        const cost = GEM_UPGRADE_COSTS[sk?.lv];
        if (!sk || !cost) return;
        if ((persist.materials[cost.matId] ?? 0) < cost.need) {
          playUiSound('back');
          state.toast = `Need ${cost.need} ${cost.matName}`;
          renderTopLeft();
          return;
        }
        persist.materials[cost.matId] -= cost.need;
        sk.lv += 1;
        applyCampToLiveGame();
        playUiSound('flourish');
        state.toast = `Upgraded ${sk.name} to Lv.${sk.lv}`;
        renderTopLeft();
        renderWorkspaceImmediate();
      };
    }
    const enhGemBtn = document.getElementById('cm-btn-gem-enh');
    if (enhGemBtn) {
      enhGemBtn.onclick = () => {
        const hSpec = HEROES[state.heroIdx];
        const sk = persist.byHero[hSpec.id].sockets[state.socketIdx];
        if (!sk || sk.enh >= 10) return;
        if ((persist.materials.ash_shard ?? 0) < 2) {
          playUiSound('back');
          state.toast = 'Need 2 Ash Shards';
          renderTopLeft();
          return;
        }
        persist.materials.ash_shard -= 2;
        sk.enh += 1;
        applyCampToLiveGame();
        playUiSound('confirm');
        state.toast = `Enhanced ${sk.name} to +${sk.enh}`;
        updateHeaderCounts();
        renderTopLeft();
        renderWorkspaceImmediate();
      };
    }
    const unBtn = document.getElementById('cm-btn-gem-unsocket');
    if (unBtn) {
      unBtn.onclick = () => {
        const hSpec = HEROES[state.heroIdx];
        const cd = persist.byHero[hSpec.id];
        const sk = cd.sockets[state.socketIdx];
        if (!sk || sk.lv <= 0) return;
        const removed = { ...sk };
        delete removed.slotSrc;
        persist.gemPouch.unshift(removed);
        cd.sockets[state.socketIdx] = {
          type: 'empty', name: 'Open Slot', lv: 0, enh: 0,
          slotSrc: sk.slotSrc || 'Equipment', source: 'Ready for Gem', desc: 'Ready for a Stat or Magic Gem.',
        };
        applyCampToLiveGame();
        playUiSound('back');
        state.toast = `Removed ${removed.name} to Pouch`;
        renderTopLeft();
        renderWorkspaceImmediate();
      };
    }

    // Arts
    wsStageEl.querySelectorAll('[data-art-idx]').forEach((row) => {
      row.onclick = () => {
        state.artIdx = Number(row.dataset.artIdx);
        playUiSound('move');
        renderWorkspaceImmediate();
      };
    });
    const toggleArtBtn = document.getElementById('cm-btn-toggle-art');
    if (toggleArtBtn) {
      toggleArtBtn.onclick = () => {
        const hSpec = HEROES[state.heroIdx];
        const cd = persist.byHero[hSpec.id];
        const art = cd.arts[state.artIdx];
        if (!art) return;
        if (!art.equipped && cd.arts.filter((a) => a.equipped).length >= 4) {
          playUiSound('back');
          state.toast = 'Max 4 Active Arts';
          renderTopLeft();
          return;
        }
        art.equipped = !art.equipped;
        applyCampToLiveGame();
        playUiSound('confirm');
        state.toast = `${art.equipped ? 'Equipped' : 'Unequipped'} ${art.name}`;
        renderTopLeft();
        renderWorkspaceImmediate();
      };
    }

    // Wardrobe
    wsStageEl.querySelectorAll('[data-ward-filter]').forEach((btn) => {
      btn.onclick = () => {
        state.wardFilter = btn.dataset.wardFilter;
        playUiSound('move');
        renderWorkspaceImmediate();
      };
    });
    wsStageEl.querySelectorAll('[data-apply-glam]').forEach((btn) => {
      btn.onclick = () => {
        const hSpec = HEROES[state.heroIdx];
        const cd = persist.byHero[hSpec.id];
        const list = cd.wardrobe.filter((w) => state.wardFilter === 'All' || w.slot === state.wardFilter);
        const w = list[Number(btn.dataset.applyGlam)];
        if (!w || !w.unlocked) return;
        cd.glamour[w.slot] = w.item;
        applyCampToLiveGame();
        playUiSound('flourish');
        state.toast = `Applied ${w.item} glamour`;
        renderTopLeft();
        renderWorkspaceImmediate();
      };
    });

    const resetGlamBtn = document.getElementById('cm-btn-reset-glamour');
    if (resetGlamBtn) {
      resetGlamBtn.onclick = () => {
        const hSpec = HEROES[state.heroIdx];
        const cd = persist.byHero[hSpec.id];
        cd.glamour = { Weapon: '', Armor: '', Gloves: '', Shoes: '', Helm: '', Cape: '', Hair: '' };
        applyCampToLiveGame();
        playUiSound('back');
        state.toast = `Reset ${hSpec.name} to equipped look`;
        renderTopLeft();
        renderWorkspaceImmediate();
      };
    }

    // Forge
    wsStageEl.querySelectorAll('[data-ftab]').forEach((btn) => {
      btn.onclick = () => {
        state.forgeTab = btn.dataset.ftab;
        state.pendingAugment = null;
        playUiSound('move');
        renderWorkspaceImmediate();
      };
    });
    wsStageEl.querySelectorAll('[data-forge-slot]').forEach((row) => {
      row.onclick = () => {
        state.forgeGearIdx = Number(row.dataset.forgeSlot);
        state.pendingAugment = null;
        playUiSound('move');
        renderWorkspaceImmediate();
      };
    });
    const fEnhBtn = document.getElementById('cm-btn-forge-enhance');
    if (fEnhBtn) {
      fEnhBtn.onclick = () => {
        const hSpec = HEROES[state.heroIdx];
        const cd = persist.byHero[hSpec.id];
        const g = cd.gear[state.forgeGearIdx];
        if (!g || g.enh >= g.maxEnh) return;
        if ((persist.materials.ash_shard ?? 0) < 2) {
          playUiSound('back');
          state.toast = 'Need 2 Ash Shards';
          renderTopLeft();
          return;
        }
        persist.materials.ash_shard -= 2;
        g.enh += 1;
        if (g.enh >= g.maxEnh) {
          const wEntry = cd.wardrobe.find((w) => w.item === g.name);
          if (wEntry) { wEntry.enh = g.enh; wEntry.unlocked = true; }
        }
        applyCampToLiveGame();
        playUiSound('flourish');
        state.toast = `Enhanced ${g.name} to +${g.enh}`;
        updateHeaderCounts();
        renderTopLeft();
        renderWorkspaceImmediate();
      };
    }
    const rollBtn = document.getElementById('cm-btn-roll-cube');
    if (rollBtn) {
      rollBtn.onclick = () => {
        if ((persist.materials.prism_cube ?? 0) < 1) {
          playUiSound('back');
          state.toast = 'No Prism Cubes remaining';
          renderTopLeft();
          return;
        }
        persist.materials.prism_cube -= 1;
        const poolIdx = Math.floor(Math.random() * AUGMENT_POOL.length);
        state.pendingAugment = [...AUGMENT_POOL[poolIdx]];
        updateHeaderCounts();
        renderWorkspaceImmediate();
        // Run slot-reel animation
        activeReelAnim.running = true;
        activeReelAnim.t = 0;
        activeReelAnim.landed = [false, false, false];
        activeReelAnim.elRefs = [0, 1, 2].map((i) => wsStageEl.querySelector(`[data-reel-track="${i}"]`));
        activeReelAnim.counts = [5, 7, 9];
        activeReelAnim.isLeg = state.pendingAugment.map((l) => l.includes('+1 Gem Slot'));
        activeReelAnim.elRefs.forEach((tr, i) => {
          if (!tr) return;
          const finalTxt = state.pendingAugment[i] || '—';
          const decoys = ['+10 ATK', '+12 DEF', '+8 SPD', '+120 HP', '+10% Crit', '+14 MAG', '+15% Resist', '+1 Gem Slot'];
          const cells = [];
          for (let c = 0; c < activeReelAnim.counts[i] - 1; c++) {
            cells.push(`<div class="reel-item std">◆ ${decoys[(c + i * 3) % decoys.length]}</div>`);
          }
          const isLegLine = finalTxt.includes('Gem Slot');
          cells.push(`<div class="reel-item ${isLegLine ? 'leg' : 'std'}">◆ ${finalTxt}</div>`);
          tr.innerHTML = cells.join('');
        });
        state.reelSpinning = true;
        playUiSound('reel');
      };
    }
    const takeAugBtn = document.getElementById('cm-btn-take-aug');
    if (takeAugBtn) {
      takeAugBtn.onclick = () => {
        const hSpec = HEROES[state.heroIdx];
        const cd = persist.byHero[hSpec.id];
        const g = cd.gear[state.forgeGearIdx];
        if (!g || !state.pendingAugment) return;
        g.augments = [...state.pendingAugment];
        state.pendingAugment = null;
        applyCampToLiveGame();
        playUiSound('flourish');
        state.toast = `Applied new Augments to ${g.name}`;
        renderTopLeft();
        renderWorkspaceImmediate();
      };
    }
    const keepAugBtn = document.getElementById('cm-btn-keep-aug');
    if (keepAugBtn) {
      keepAugBtn.onclick = () => {
        state.pendingAugment = null;
        playUiSound('back');
        state.toast = 'Kept previous Augments';
        renderTopLeft();
        renderWorkspaceImmediate();
      };
    }
    wsStageEl.querySelectorAll('[data-craft-idx]').forEach((btn) => {
      btn.onclick = () => {
        const cg = CRAFTABLE_GEMS[Number(btn.dataset.craftIdx)];
        if (!cg) return;
        if ((persist.materials.ash_shard ?? 0) < cg.shardCost || (persist.materials.runic_core ?? 0) < cg.coreCost) {
          playUiSound('back');
          state.toast = 'Insufficient Shards or Runic Cores';
          renderTopLeft();
          return;
        }
        persist.materials.ash_shard -= cg.shardCost;
        persist.materials.runic_core -= cg.coreCost;
        persist.gemPouch.unshift({
          name: cg.name,
          skillKey: cg.skillKey,
          statBonus: cg.statBonus,
          icon: cg.icon || '',
          type: cg.type,
          lv: 1,
          enh: 0,
          source: 'Camp Craft',
          desc: cg.desc,
        });
        persistCamp(persist);
        playUiSound('flourish');
        state.toast = `Crafted ${cg.name} Lv.1 +0`;
        updateHeaderCounts();
        renderTopLeft();
        renderWorkspaceImmediate();
      };
    });

    // Items & Triage
    wsStageEl.querySelectorAll('[data-item-cat]').forEach((btn) => {
      btn.onclick = () => {
        state.itemCat = btn.dataset.itemCat;
        state.itemIdx = 0;
        playUiSound('move');
        renderWorkspaceImmediate();
      };
    });
    wsStageEl.querySelectorAll('[data-item-idx]').forEach((row) => {
      row.onclick = () => {
        state.itemIdx = Number(row.dataset.itemIdx);
        playUiSound('move');
        renderWorkspaceImmediate();
      };
    });
    wsStageEl.querySelectorAll('[data-triage-hero]').forEach((btn) => {
      btn.onclick = () => {
        const items = getItemsList().filter((it) => state.itemCat === 'All' || it.cat === state.itemCat);
        const cur = items[state.itemIdx];
        if (!cur || cur.kind !== 'heal' || cur.qty <= 0) return;
        const ow = deps.getOverworldState?.();
        const heroId = btn.dataset.triageHero;
        if (ITEMS[cur.id]) ITEMS[cur.id].qty = Math.max(0, ITEMS[cur.id].qty - 1);
        if (ow?.vitals?.[heroId]) {
          const v = ow.vitals[heroId];
          v.hp = Math.min(v.maxHp, v.hp + (cur.power || 600));
          persistOverworld(ow);
        }
        playUiSound('flourish');
        state.toast = `Used ${cur.name} on ${HEROES.find((h) => h.id === heroId)?.name || heroId}`;
        renderTopLeft();
        renderWorkspaceImmediate();
      };
    });

    // Quest
    wsStageEl.querySelectorAll('[data-q-filter]').forEach((btn) => {
      btn.onclick = () => {
        state.questFilter = btn.dataset.qFilter;
        state.questIdx = 0;
        playUiSound('move');
        renderWorkspaceImmediate();
      };
    });
    wsStageEl.querySelectorAll('[data-q-idx]').forEach((row) => {
      row.onclick = () => {
        state.questIdx = Number(row.dataset.qIdx);
        playUiSound('move');
        renderWorkspaceImmediate();
      };
    });
    const trackBtn = document.getElementById('cm-btn-track-quest');
    if (trackBtn) {
      trackBtn.onclick = () => {
        const filtered = persist.quests.filter((q) => q.status === state.questFilter);
        const cur = filtered[state.questIdx];
        if (!cur) return;
        const was = cur.tracked;
        persist.quests.forEach((q) => { q.tracked = false; });
        cur.tracked = !was;
        persistCamp(persist);
        playUiSound('confirm');
        renderWorkspaceImmediate();
      };
    }

    const questAtlasBtn = document.getElementById('cm-btn-quest-atlas');
    if (questAtlasBtn) {
      questAtlasBtn.onclick = () => {
        playUiSound('confirm');
        switchView('atlas');
      };
    }

    // Chronicle
    wsStageEl.querySelectorAll('[data-chron-idx]').forEach((row) => {
      row.onclick = () => {
        state.chronIdx = Number(row.dataset.chronIdx);
        playUiSound('move');
        renderWorkspaceImmediate();
      };
    });

    // Atlas
    wsStageEl.querySelectorAll('[data-atlas-node]').forEach((row) => {
      row.onclick = () => {
        state.atlasId = row.dataset.atlasNode;
        playUiSound('move');
        renderWorkspaceImmediate();
      };
    });
    const openAtlasBtn = document.getElementById('cm-btn-open-atlas');
    if (openAtlasBtn) {
      openAtlasBtn.onclick = () => {
        playUiSound('confirm');
        close(true);
        deps.openOverworld?.();
      };
    }

    // Settings
    const cmSpeedSlider = document.getElementById('cm-speed-slider');
    const cmSpeedVal = document.getElementById('cm-speed-val');
    if (cmSpeedSlider) {
      cmSpeedSlider.oninput = () => {
        const val = deps.setSpeed?.(Number(cmSpeedSlider.value)) ?? Number(cmSpeedSlider.value);
        const pct = Math.round(((val - 0.5) / 1.0) * 100);
        cmSpeedSlider.style.setProperty('--pct', `${pct}%`);
        if (cmSpeedVal) cmSpeedVal.textContent = `${val.toFixed(1)}\u00d7`;
      };
      cmSpeedSlider.onchange = () => {
        playUiSound('confirm');
      };
    }
    wsStageEl.querySelectorAll('#cm-slowmo-seg [data-slowmo]').forEach((btn) => {
      btn.onclick = () => {
        deps.setTacticalSlowMo?.(btn.dataset.slowmo === 'true');
        playUiSound('confirm');
        renderWorkspaceImmediate();
      };
    });
    const sfxBtn = document.getElementById('cm-set-sfx');
    if (sfxBtn) {
      sfxBtn.onclick = () => {
        if (deps.gameAudio) deps.gameAudio.setMuted(!deps.gameAudio.muted);
        persist.settings.uiAudio = !(deps.gameAudio ? deps.gameAudio.muted : !persist.settings.uiAudio);
        persistCamp(persist);
        updateHeaderCounts();
        playUiSound('confirm');
        renderWorkspaceImmediate();
      };
    }
    const bgmBtn = document.getElementById('cm-set-bgm');
    if (bgmBtn) {
      bgmBtn.onclick = () => {
        if (deps.gameAudio) deps.gameAudio.setMusic(!deps.gameAudio.music);
        playUiSound('confirm');
        renderWorkspaceImmediate();
      };
    }
    const hd2dBtn = document.getElementById('cm-set-hd2d');
    if (hd2dBtn) {
      hd2dBtn.onclick = () => {
        const r = deps.getRenderer?.();
        if (r) r.setHd2d(!r.hd2dEnabled);
        playUiSound('confirm');
        renderWorkspaceImmediate();
      };
    }
    const motBtn = document.getElementById('cm-set-motion');
    if (motBtn) {
      motBtn.onclick = () => {
        persist.settings.reducedMotion = !persist.settings.reducedMotion;
        syncReducedMotionClass();
        persistCamp(persist);
        playUiSound('confirm');
        renderWorkspaceImmediate();
      };
    }
  }

  function socketGemFromPouch(pouchIdx, explicitSlotIdx) {
    const hSpec = HEROES[state.heroIdx];
    const cd = persist.byHero[hSpec.id];
    const filtered = persist.gemPouch.filter((g) => state.pouchFilter === 'all' || g.type === state.pouchFilter);
    const gem = filtered[pouchIdx] || persist.gemPouch[0];
    if (!gem) return;
    let targetIdx = explicitSlotIdx !== null && explicitSlotIdx !== undefined ? explicitSlotIdx : state.socketIdx;
    if (!cd.sockets[targetIdx] || cd.sockets[targetIdx].type === 'locked') {
      targetIdx = cd.sockets.findIndex((s) => s.type === 'empty');
    }
    if (targetIdx < 0 || cd.sockets[targetIdx].type === 'locked') {
      playUiSound('back');
      state.toast = 'Select an unlocked socket';
      renderTopLeft();
      return;
    }
    const magicCount = cd.sockets.filter((s, i) => s.type === 'magic' && i !== targetIdx).length;
    if (gem.type === 'magic' && magicCount >= 3) {
      playUiSound('back');
      state.toast = 'Max 3 Magic Gems per hero';
      renderTopLeft();
      return;
    }
    const oldSrc = cd.sockets[targetIdx].slotSrc || 'Equipment';
    cd.sockets[targetIdx] = { ...gem, slotSrc: oldSrc };
    state.pouchIdx = pouchIdx;
    state.socketIdx = targetIdx;
    applyCampToLiveGame();
    playUiSound('flourish');
    state.toast = `Socketed ${gem.name} into Slot ${ROMAN[targetIdx]}`;
    renderTopLeft();
    renderWorkspaceImmediate();
  }

  function renderWorkspaceImmediate() {
    let html = '';
    if (state.view === 'party') html = renderParty();
    else if (state.view === 'equipment') html = renderEquipment();
    else if (state.view === 'gems') html = renderGems();
    else if (state.view === 'arts') html = renderArts();
    else if (state.view === 'wardrobe') html = renderWardrobe();
    else if (state.view === 'forge') html = renderForge();
    else if (state.view === 'items') html = renderItems();
    else if (state.view === 'quest') html = renderQuest();
    else if (state.view === 'chronicle') html = renderChronicle();
    else if (state.view === 'atlas') html = renderAtlas();
    else if (state.view === 'settings') html = renderSettings();

    wsStageEl.innerHTML = html;
    bindWorkspaceEvents();
    paintWorkspaceCanvases(performance.now());
  }

  function stepFrame(now) {
    if (!state.open) {
      rafId = 0;
      return;
    }
    const workT0 = performance.now();
    const dt = Math.min(0.05, Math.max(0.0005, (now - lastFrameTs) / 1000));
    lastFrameTs = now;
    const reduced = isReducedMotion();

    // 1. Living Canvas Backdrop
    bgCtx.setTransform(bgDpr, 0, 0, bgDpr, 0, 0);
    if (!reduced) parallaxPhase += dt * 0.26;
    const px = Math.sin(parallaxPhase) * 28 - 64;
    const py = Math.cos(parallaxPhase * 0.72) * 14 - 36;
    const curImg = stageCache[currentStageKey];
    const prevImg = prevStageKey ? stageCache[prevStageKey] : null;
    if (curImg) {
      if (stageFade < 1 && prevImg && !reduced) {
        stageFade = Math.min(1, stageFade + dt * 2.4);
        bgCtx.globalAlpha = 1;
        bgCtx.drawImage(prevImg, px, py);
        bgCtx.globalAlpha = stageFade;
        bgCtx.drawImage(curImg, px, py);
        bgCtx.globalAlpha = 1;
      } else {
        stageFade = 1;
        bgCtx.drawImage(curImg, px, py);
      }
    } else {
      bgCtx.fillStyle = '#05060a';
      bgCtx.fillRect(0, 0, 1280, 720);
    }

    // Deep obsidian radial vignette + subtle warm campfire glow (kills teal fog wash)
    const vig = bgCtx.createRadialGradient(740, 340, 120, 640, 360, 780);
    vig.addColorStop(0, 'rgba(5, 6, 10, 0.24)');
    vig.addColorStop(0.55, 'rgba(5, 6, 10, 0.68)');
    vig.addColorStop(1, 'rgba(4, 5, 9, 0.92)');
    bgCtx.fillStyle = vig;
    bgCtx.fillRect(0, 0, 1280, 720);

    const campGlow = bgCtx.createRadialGradient(240, 560, 10, 240, 560, 360);
    campGlow.addColorStop(0, 'rgba(246, 182, 92, 0.11)');
    campGlow.addColorStop(0.5, 'rgba(231, 152, 72, 0.04)');
    campGlow.addColorStop(1, 'rgba(0, 0, 0, 0)');
    bgCtx.fillStyle = campGlow;
    bgCtx.fillRect(0, 0, 1280, 720);

    if (!reduced) {
      for (let i = 0; i < PARTICLES.length; i++) {
        const pt = PARTICLES[i];
        pt.y -= pt.vy * dt;
        pt.x += (pt.vx + Math.sin(parallaxPhase * 2 + pt.phase) * 9) * dt;
        if (pt.y < -36) { pt.y = 756; pt.x = (pt.x + 193) % 1280; }
        if (pt.x < -36) pt.x = 1316;
        if (pt.x > 1316) pt.x = -36;
        const pulse = 0.7 + 0.3 * Math.sin(now * 0.003 + pt.phase);
        bgCtx.globalAlpha = pt.alpha * pulse;
        bgCtx.drawImage(pt.ember ? emberSprite : moteSprite, pt.x, pt.y, pt.size, pt.size);
      }
      bgCtx.globalAlpha = 1;
    }

    // 2. Hero Idle Breathe/Bob (transform only)
    if (!reduced) {
      const bobs = wsStageEl.querySelectorAll('[data-bob]');
      for (let i = 0; i < bobs.length; i++) {
        const el = bobs[i];
        const ph = Number(el.dataset.bob) || 0;
        const y = Math.sin(now * 0.0032 + ph) * 2.0;
        el.style.transform = `translate3d(0, ${y.toFixed(2)}px, 0)`;
      }
    }

    // 3. Critically-Damped Spring Command Cursor
    if (cursorSpring.ready) {
      const diff = cursorSpring.targetY - cursorSpring.y;
      if (Math.abs(diff) > 0.05 || Math.abs(cursorSpring.vy) > 0.2) {
        const k = 720;
        const c = 2 * Math.sqrt(k);
        const subSteps = dt > 0.01 ? 2 : 1;
        const h = dt / subSteps;
        for (let s = 0; s < subSteps; s++) {
          const acc = k * (cursorSpring.targetY - cursorSpring.y) - c * cursorSpring.vy;
          cursorSpring.vy += acc * h;
          cursorSpring.y += cursorSpring.vy * h;
        }
        cmdCursorEl.style.transform = `translate3d(0, ${cursorSpring.y.toFixed(2)}px, 0)`;
      } else if (cursorSpring.y !== cursorSpring.targetY) {
        cursorSpring.y = cursorSpring.targetY;
        cursorSpring.vy = 0;
        cmdCursorEl.style.transform = `translate3d(0, ${cursorSpring.y.toFixed(2)}px, 0)`;
      }
    }

    // 4. FLIP Party Swap Arc Flights
    for (let i = activeFlips.length - 1; i >= 0; i--) {
      const f = activeFlips[i];
      f.t += dt / f.dur;
      if (f.t >= 1) {
        f.el.style.transform = '';
        f.el.style.zIndex = '';
        activeFlips.splice(i, 1);
      } else {
        const u = 1 - Math.pow(1 - f.t, 3);
        const x = f.dx * (1 - u);
        const arc = -Math.sin(f.t * Math.PI) * f.arcH;
        const y = f.dy * (1 - u) + arc;
        const sx = 1 + (f.sx - 1) * (1 - u);
        const sy = 1 + (f.sy - 1) * (1 - u);
        f.el.style.transform = `translate3d(${x.toFixed(2)}px, ${y.toFixed(2)}px, 0) scale(${sx.toFixed(4)}, ${sy.toFixed(4)})`;
      }
    }

    // 5. Stat Tweens
    for (let i = activeStatTweens.length - 1; i >= 0; i--) {
      const st = activeStatTweens[i];
      st.elapsed += dt;
      const t = Math.min(1, st.elapsed / st.dur);
      const u = 1 - Math.pow(1 - t, 3);
      st.el.textContent = st.fmt(Math.round(st.from + (st.to - st.from) * u));
      if (t >= 1) activeStatTweens.splice(i, 1);
    }

    // 6. Forge Slot-Reel Animation
    if (activeReelAnim.running) {
      activeReelAnim.t += dt;
      const landTimes = [0.34, 0.56, 0.78];
      let allDone = true;
      for (let i = 0; i < 3; i++) {
        const track = activeReelAnim.elRefs[i];
        if (!track) continue;
        const dur = landTimes[i];
        if (activeReelAnim.t < dur) {
          allDone = false;
          const p = activeReelAnim.t / dur;
          const ease = 1 - Math.pow(1 - p, 3);
          const totalH = (activeReelAnim.counts[i] - 1) * 30;
          track.style.transform = `translate3d(0, ${(-totalH * ease).toFixed(2)}px, 0)`;
        } else if (!activeReelAnim.landed[i]) {
          activeReelAnim.landed[i] = true;
          const totalH = (activeReelAnim.counts[i] - 1) * 30;
          track.style.transform = `translate3d(0, ${-totalH}px, 0)`;
          playUiSound(activeReelAnim.isLeg[i] ? 'flourish' : 'reel');
          const win = track.parentElement;
          if (win && activeReelAnim.isLeg[i]) win.classList.add('leg-line');
        }
      }
      if (allDone) {
        activeReelAnim.running = false;
        state.reelSpinning = false;
      }
    }

    // 7. Gamepad Polling
    pollGamepad(dt);

    lastWorkMs = performance.now() - workT0;
    rafId = requestAnimationFrame(stepFrame);
  }

  function pollGamepad(dt) {
    if (!navigator.getGamepads) return;
    const pads = navigator.getGamepads();
    let pad = null;
    for (let i = 0; i < pads.length; i++) {
      if (pads[i] && pads[i].connected) { pad = pads[i]; break; }
    }
    const pill = document.getElementById('cm-gamepad-pill');
    if (!pad) {
      if (pill && pill.style.display !== 'none') pill.style.display = 'none';
      return;
    }
    if (pill && pill.style.display === 'none') pill.style.display = 'inline-flex';
    const btns = pad.buttons.map((b) => b.pressed);
    const justPressed = (idx) => btns[idx] && !padState.prevButtons[idx];
    if (justPressed(0)) handleAction('confirm');
    if (justPressed(1)) handleAction('back');
    if (justPressed(4)) cycleTab(-1);
    if (justPressed(5)) cycleTab(1);
    if (justPressed(6)) cycleHero(-1);
    if (justPressed(7)) cycleHero(1);

    const ax = pad.axes[0] || 0;
    const ay = pad.axes[1] || 0;
    let dir = '';
    if (btns[12] || ay < -0.55) dir = 'up';
    else if (btns[13] || ay > 0.55) dir = 'down';
    else if (btns[14] || ax < -0.55) dir = 'left';
    else if (btns[15] || ax > 0.55) dir = 'right';

    if (dir) {
      if (dir !== padState.lastDir) {
        handleMove(dir);
        padState.repeatTimer = 0.28;
      } else {
        padState.repeatTimer -= dt;
        if (padState.repeatTimer <= 0) {
          handleMove(dir);
          padState.repeatTimer = 0.11;
        }
      }
    }
    padState.lastDir = dir;
    padState.prevButtons = btns;
  }

  function cycleTab(delta) {
    const order = COMMANDS.map((c) => c.id);
    const idx = order.indexOf(state.view);
    const next = (idx + delta + order.length) % order.length;
    playUiSound('move');
    switchView(order[next]);
  }

  function cycleHero(delta) {
    state.heroIdx = (state.heroIdx + delta + HEROES.length) % HEROES.length;
    state.gearIdx = 0;
    state.forgeGearIdx = 0;
    state.socketIdx = 0;
    state.artIdx = 0;
    state.previewAltIdx = null;
    state.pendingAugment = null;
    state.toast = '';
    playUiSound('move');
    renderTopLeft();
    renderWorkspaceImmediate();
  }

  function handleMove(dir) {
    if (state.focusZone === 'rail') {
      if (dir === 'up') cycleTab(-1);
      else if (dir === 'down') cycleTab(1);
      else if (dir === 'right') {
        state.focusZone = 'workspace';
        updateCmdColActive();
        playUiSound('move');
      }
      return;
    }

    if (state.view === 'party') {
      let p = state.tabFocus.party;
      if (dir === 'left') {
        if (p === 0) {
          state.focusZone = 'rail';
          updateCmdColActive();
          playUiSound('move');
          return;
        }
        p = Math.max(0, p - 1);
      } else if (dir === 'right') p = Math.min(HEROES.length - 1, p + 1);
      else if (dir === 'down') p = Math.min(HEROES.length - 1, p + 4);
      else if (dir === 'up' && p >= 4) p = p - 4;
      state.tabFocus.party = p;
      playUiSound('move');
      renderWorkspaceImmediate();
      return;
    }

    if (dir === 'left') {
      state.focusZone = 'rail';
      updateCmdColActive();
      playUiSound('move');
      return;
    }

    const delta = (dir === 'down' || dir === 'right') ? 1 : -1;
    playUiSound('move');
    const h = activeHeroVm();
    if (state.view === 'equipment') {
      state.gearIdx = (state.gearIdx + delta + h.gear.length) % h.gear.length;
      state.previewAltIdx = null;
      renderWorkspaceImmediate();
    } else if (state.view === 'gems') {
      state.socketIdx = (state.socketIdx + delta + 4) % 4;
      renderWorkspaceImmediate();
    } else if (state.view === 'arts') {
      state.artIdx = (state.artIdx + delta + h.arts.length) % h.arts.length;
      renderWorkspaceImmediate();
    } else if (state.view === 'forge') {
      state.forgeGearIdx = (state.forgeGearIdx + delta + h.gear.length) % h.gear.length;
      state.pendingAugment = null;
      renderWorkspaceImmediate();
    } else if (state.view === 'items') {
      const filtered = getItemsList().filter((it) => state.itemCat === 'All' || it.cat === state.itemCat);
      if (filtered.length) state.itemIdx = (state.itemIdx + delta + filtered.length) % filtered.length;
      renderWorkspaceImmediate();
    } else if (state.view === 'quest') {
      const filtered = persist.quests.filter((q) => q.status === state.questFilter);
      if (filtered.length) state.questIdx = (state.questIdx + delta + filtered.length) % filtered.length;
      renderWorkspaceImmediate();
    } else if (state.view === 'chronicle') {
      const entries = getChronicleEntries();
      state.chronIdx = (state.chronIdx + delta + entries.length) % entries.length;
      renderWorkspaceImmediate();
    } else if (state.view === 'atlas') {
      const ow = deps.getOverworldState?.();
      const area = OVERWORLD_AREAS[ow?.areaId || 'sunlit_glade'] || OVERWORLD_AREAS.sunlit_glade;
      const idx = area.nodes.findIndex((n) => n.id === state.atlasId);
      state.atlasId = area.nodes[(idx + delta + area.nodes.length) % area.nodes.length].id;
      renderWorkspaceImmediate();
    }
  }

  function handleAction(act) {
    if (act === 'confirm') {
      if (state.focusZone === 'rail') {
        state.focusZone = 'workspace';
        updateCmdColActive();
        playUiSound('confirm');
        return;
      }
      if (state.view === 'party') {
        const pos = state.tabFocus.party;
        if (state.swapPickPos === null) {
          state.swapPickPos = pos;
          playUiSound('move');
          renderWorkspaceImmediate();
        } else if (state.swapPickPos === pos) {
          state.swapPickPos = null;
          playUiSound('back');
          renderWorkspaceImmediate();
        } else {
          performPartySwap(state.swapPickPos, pos);
        }
      } else if (state.view === 'atlas') {
        document.getElementById('cm-btn-open-atlas')?.click();
      }
    } else if (act === 'back') {
      if (state.swapPickPos !== null) {
        state.swapPickPos = null;
        playUiSound('back');
        renderWorkspaceImmediate();
        return;
      }
      if (state.view !== 'party') {
        playUiSound('back');
        switchView('party');
      } else if (state.focusZone !== 'rail') {
        playUiSound('back');
        state.focusZone = 'rail';
        updateCmdColActive();
      } else {
        playUiSound('back');
        close(false);
      }
    }
  }

  // Global pointer drag-and-drop for Gems
  window.addEventListener('pointermove', (e) => {
    if (!state.open || !dragState) return;
    const dx = e.clientX - dragState.startX;
    const dy = e.clientY - dragState.startY;
    if (!dragState.active && (dx * dx + dy * dy > 36)) {
      dragState.active = true;
      dragGhostEl.innerHTML = `${renderFacetedPip(dragState.gem.type, 14)}<span>${dragState.gem.name}</span>`;
      dragGhostEl.style.opacity = '1';
    }
    if (dragState.active) {
      dragGhostEl.style.transform = `translate3d(${e.clientX + 12}px, ${e.clientY + 12}px, 0)`;
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const dropNode = el ? el.closest('[data-drop-slot]') : null;
      wsStageEl.querySelectorAll('[data-drop-slot]').forEach((n) => n.classList.toggle('drop-hover', n === dropNode));
    }
  });

  window.addEventListener('pointerup', (e) => {
    if (!dragState) return;
    if (state.open && dragState.active) {
      const el = document.elementFromPoint(e.clientX, e.clientY);
      const dropNode = el ? el.closest('[data-drop-slot]') : null;
      dragGhostEl.style.opacity = '0';
      wsStageEl.querySelectorAll('[data-drop-slot]').forEach((n) => n.classList.remove('drop-hover'));
      if (dropNode) socketGemFromPouch(dragState.idx, Number(dropNode.dataset.dropSlot));
    }
    dragState = null;
  });

  window.addEventListener('resize', resizeStage);

  // Capture-phase keyboard handler: active ONLY when camp menu is open
  window.addEventListener('keydown', (e) => {
    if (!state.open) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    e.stopImmediatePropagation();
    const k = e.key.toLowerCase();
    if (e.key === 'ArrowUp' || k === 'w') { e.preventDefault(); handleMove('up'); }
    else if (e.key === 'ArrowDown' || k === 's') { e.preventDefault(); handleMove('down'); }
    else if (e.key === 'ArrowLeft' || k === 'a') { e.preventDefault(); handleMove('left'); }
    else if (e.key === 'ArrowRight' || k === 'd') { e.preventDefault(); handleMove('right'); }
    else if (e.key === 'Enter' || e.key === ' ') {
      if (document.activeElement && document.activeElement.tagName === 'BUTTON') return;
      e.preventDefault();
      handleAction('confirm');
    } else if (e.key === 'Escape' || e.key === 'Backspace') {
      e.preventDefault();
      handleAction('back');
    } else if (k === 'q') { e.preventDefault(); cycleTab(-1); }
    else if (k === 'e') { e.preventDefault(); cycleTab(1); }
    else if (k === '[') { e.preventDefault(); cycleHero(-1); }
    else if (k === ']') { e.preventDefault(); cycleHero(1); }
    else if (/^[1-9]$/.test(k)) {
      const idx = Number(k) - 1;
      if (COMMANDS[idx]) {
        e.preventDefault();
        playUiSound('confirm');
        state.focusZone = 'workspace';
        switchView(COMMANDS[idx].id);
      }
    } else if (k === '0') {
      e.preventDefault();
      playUiSound('confirm');
      state.focusZone = 'workspace';
      switchView('atlas');
    } else if (k === '-') {
      e.preventDefault();
      playUiSound('confirm');
      state.focusZone = 'workspace';
      switchView('settings');
    }
  }, true);

  document.getElementById('cm-btn-audio-pill')?.addEventListener('click', () => {
    if (deps.gameAudio) deps.gameAudio.setMuted(!deps.gameAudio.muted);
    persist.settings.uiAudio = !persist.settings.uiAudio;
    persistCamp(persist);
    updateHeaderCounts();
    if (isSoundEnabled()) playUiSound('confirm');
    if (state.view === 'settings') renderWorkspaceImmediate();
  });

  document.getElementById('cm-btn-exit')?.addEventListener('click', () => {
    playUiSound('back');
    close(false);
  });

  function open(opts = {}) {
    if (state.open) return;
    state.open = true;
    state.onCloseCallback = opts.onClose || null;
    if (opts.view && VIEW_TITLES[opts.view]) state.view = opts.view;
    state.focusZone = 'workspace';
    state.swapPickPos = null;
    state.previewAltIdx = null;
    state.pendingAugment = null;
    state.toast = '';

    const ow = deps.getOverworldState?.();
    if (ow?.areaId === 'citadel_of_ash') currentStageKey = 'citadel_of_ash';
    else currentStageKey = 'sunlit_glade';

    overlay.hidden = false;
    overlay.inert = false;
    syncReducedMotionClass();
    resizeStage();
    buildCmdColOnce();
    updateHeaderCounts();
    renderTopLeft();
    renderWorkspaceImmediate();
    updateCmdColActive();
    setCursorTarget(state.view, true);

    const curtain = document.getElementById('cm-intro-curtain');
    const topRib = document.getElementById('cm-top-ribbon');
    const cmdCol = document.getElementById('cm-cmd-col');
    const botRib = document.getElementById('cm-bottom-ribbon');
    curtain?.classList.remove('gone');
    topRib?.classList.remove('in');
    cmdCol?.classList.remove('in');
    botRib?.classList.remove('in');
    requestAnimationFrame(() => {
      curtain?.classList.add('gone');
      topRib?.classList.add('in');
      cmdCol?.classList.add('in');
      botRib?.classList.add('in');
    });

    lastFrameTs = performance.now();
    if (!rafId) rafId = requestAnimationFrame(stepFrame);
    playUiSound('confirm');
  }

  function close(skipCallback = false) {
    if (!state.open) return;
    state.open = false;
    if (rafId) {
      cancelAnimationFrame(rafId);
      rafId = 0;
    }
    dragState = null;
    dragGhostEl.style.opacity = '0';
    overlay.hidden = true;
    overlay.inert = true;
    applyCampToLiveGame();
    const cb = state.onCloseCallback;
    state.onCloseCallback = null;
    if (!skipCallback && typeof cb === 'function') cb();
  }

  function setAssets(nextAssets) {
    assetsRef = nextAssets;
    if (state.open) paintWorkspaceCanvases(performance.now());
  }

  // Apply persisted camp loadout & party order immediately on startup (skipped in Studio Battle Test sandbox)
  if (!isSandbox) applyCampToLiveGame();

  return {
    open,
    close,
    isOpen: () => state.open,
    setAssets,
    switchView: (v, opts) => {
      if (opts?.forgeTab) state.forgeTab = opts.forgeTab;
      switchView(v);
    },
    getState: () => ({
      open: state.open,
      view: state.view,
      partyOrder: [...persist.partyOrder],
      heroIdx: state.heroIdx,
      forgeTab: state.forgeTab,
      reelSpinning: state.reelSpinning,
      rafActive: Boolean(rafId),
      frameWorkMs: +lastWorkMs.toFixed(3),
    }),
  };
}
