export const SPEEDS = [0.5, 1, 1.5];
export const GAME_TIME_SCALE = 0.5;
export const MAX_BATTLE_HEROES = 4;

export let ABILITIES = {
  sb_ronin: { name: 'Iaijutsu Gale', folder: 'Soul Breaks', label: 'Iaijutsu', cost: 100, cast: 0.80, power: 6.2,
    hits: 5, elements: ['Wind'], clip: 'iaijutsu_gale', effect: 'aero-maelstrom', sound: 'wind',
    sequentialHitFx: true,
    waveTimes: [0.54, 0.80, 1.06, 1.36, 2.38], waveWeights: [0.12, 0.13, 0.15, 0.18, 0.42],
    hitFx: ['hit-shear-cut', 'hit-mach-pierce', 'hit-gale-spiral', 'hit-shear-cut', 'hit-vacuum-snap'],
    shakes: [[0.54, 2.2], [0.80, 2.6], [1.06, 3.0], [1.36, 3.8], [2.38, 5.8]],
    fxSequence: [
      { t: 0.02, effect: 'after-breeze-currents', anchor: 'caster', dur: 0.68, fadeOut: 0.22 },
      { t: 0.42, effect: 'ck-crescent-cleave', anchor: 'target', ox: 6, oy: -4, palette: ['#1e6d61', '#2a8877', '#3aa68f', '#54c4a6', '#7de0c3', '#aff2dd', '#d5fbf0', '#f0fffa', '#ffffff'] },
      { t: 0.68, effect: 'ck-cross-rend', anchor: 'target', ox: 0, oy: -6, palette: ['#1e6d61', '#2a8877', '#3aa68f', '#54c4a6', '#7de0c3', '#aff2dd', '#d5fbf0', '#f0fffa', '#ffffff'] },
      { t: 0.94, effect: 'ck-sword-cleave', anchor: 'target', ox: -4, oy: -10, palette: ['#1e6d61', '#2a8877', '#3aa68f', '#54c4a6', '#7de0c3', '#aff2dd', '#d5fbf0', '#f0fffa', '#ffffff'] },
      { t: 1.22, effect: 'ck-piercing-lance', anchor: 'target', ox: 8, oy: -6, palette: ['#1e6d61', '#2a8877', '#3aa68f', '#54c4a6', '#7de0c3', '#aff2dd', '#d5fbf0', '#f0fffa', '#ffffff'] },
      { t: 2.16, effect: 'aero-maelstrom', anchor: 'target', ox: 0, oy: 8 },
      { t: 2.48, effect: 'after-sparks-steel', anchor: 'target', ox: 0, oy: -6 },
      { t: 2.50, effect: 'after-settling-leaves', anchor: 'target', ox: 0, oy: 4 },
    ] },
  sb_rowan: { name: 'Verdant Volley', folder: 'Soul Breaks', label: 'Volley', cost: 100, cast: .9, power: 5.4,
    hits: 4, elements: ['Wind'], effect: 'razor-gale', sound: 'wind',
    waveTimes: [1.18, 1.56, 1.98, 2.96], waveWeights: [0.20, 0.22, 0.24, 0.34],
    hitFx: ['hit-wind-1', 'hit-wind-2', 'hit-wind-3'],
    shakes: [[1.18, 1.6], [1.98, 2.0], [2.96, 3.8]] },
  sb_vex: {
    name: 'Phantom Twin-Fang', label: 'Twin-Fang', folder: 'Soul Breaks', cost: 100, cast: 0.75, power: 6.2,
    hits: 5, elements: ['Dark', 'Wind'], clip: 'triple_slash', effect: 'umbral-rend',
    waveTimes: [0.32, 0.56, 0.80, 1.06, 1.48], waveWeights: [0.15, 0.16, 0.17, 0.18, 0.34],
    hitFx: ['hit-dark-1', 'hit-dark-2', 'hit-dark-3'],
    shakes: [[0.32, 1.6], [0.56, 1.8], [0.80, 2.2], [1.06, 2.6], [1.48, 4.2]], sound: 'dark',
  },
  sb_lucian: {
    name: 'Sanctified Cross', label: 'Sanctified', folder: 'Soul Breaks', cost: 100, cast: 0.75, power: 6.3,
    hits: 4, elements: ['Light'], clip: 'sovereign_blade', effect: 'sovereign-blade-strike', chargeEffect: 'sovereign-blade-charge',
    effectDelay: 0.62, sequentialHitFx: true,
    waveTimes: [1.12, 1.34, 1.54, 1.76], waveWeights: [0.16, 0.24, 0.24, 0.36],
    hitFx: ['hit-sovereign-1', 'hit-sovereign-2', 'hit-sovereign-3'],
    shakes: [[1.12, 2.2], [1.34, 3.0], [1.54, 3.4], [1.76, 5.8]], sound: 'holy',
  },
  attack: { name: 'Attack', cast: .6, power: 1, effect: 'ck-sword-cleave', sound: 'slash', hitDelay: 0.13, hitFx: ['hit-sword-1', 'hit-sword-2'] },
  defend: { name: 'Defend', cast: .6, kind: 'guard', target: 'self', sound: 'buff' },
  armor_break: {
    name: 'Armor Break', uses: 4, mp: 18, cast: .8, power: 1.35, status: 'armorBreak', duration: 15,
    effect: 'armor-break-sunder', sound: 'heavy',
    waveTimes: [0.20], waveWeights: [1.0],
    hitFx: ['hit-blunt-2'],
    hitFxPalette: ['#0c3082', '#164ec2', '#2474ec', '#429cff', '#72c4ff', '#a8e0ff', '#d8f4ff', '#f0fbff', '#ffffff'],
    shakes: [[0.20, 4.6]],
    fxSequence: [
      { t: 0.00, effect: 'armor-break-sunder', anchor: 'target', ox: 0, oy: 4 },
      { t: 0.30, effect: 'after-sparks-heavy', anchor: 'target', ox: 0, oy: -4, palette: ['#0c3082', '#164ec2', '#2474ec', '#429cff', '#72c4ff', '#a8e0ff', '#d8f4ff', '#f0fbff', '#ffffff'] },
    ],
  },
  aegis_guard: {
    name: 'Aegis Guard', uses: 3, mp: 26, cast: .8, kind: 'buff', target: 'party', status: 'aegis',
    duration: 20, elements: ['Light'], effect: 'aegis-bastion-aoe', sound: 'holy',
    waveTimes: [0.58],
    hitFx: ['hit-holy-feathers'],
    hitFxPalette: ['#2e2882', '#423aa8', '#5a52d0', '#7670ea', '#9694ff', '#bac0ff', '#dce4ff', '#f0f5ff', '#ffffff'],
    shakes: [[0.58, 1.8]],
    fxSequence: [
      { t: 0.00, effect: 'aegis-bastion-aoe', anchor: 'target', ox: 0, oy: 4 },
      { t: 1.15, effect: 'after-halo-embers', anchor: 'target', ox: 0, oy: 4, palette: ['#2e2882', '#423aa8', '#5a52d0', '#7670ea', '#9694ff', '#bac0ff', '#dce4ff', '#f0f5ff', '#ffffff'] },
    ],
  },
  blizzara: {
    name: 'Frost Shatter', folder: 'Low-Level', uses: 6, mp: 22, cast: 0.90, power: 1.95, magic: true, elements: ['Ice'],
    status: 'frostbite', duration: 16,
    effect: 'frost-shard-dart', sound: 'ice', sequentialHitFx: true,
    waveTimes: [0.30, 0.56], waveWeights: [0.42, 0.58],
    hitFx: ['hit-ice-pierce', 'hit-ice-crack'],
    shakes: [[0.30, 2.8], [0.56, 4.0]],
    fxSequence: [
      { t: 0.00, effect: 'frost-shard-dart', anchor: 'target', ox: 0, oy: -4 },
      { t: 0.58, effect: 'after-frost-chill', anchor: 'target', ox: 0, oy: -4 },
    ],
  },
  ice_barrier: {
    name: 'Ice Barrier', folder: 'Low-Level', uses: 6, mp: 16, cast: 0.75, kind: 'buff', target: 'ally',
    status: 'iceBarrier', barrier: 650, duration: 20, elements: ['Ice'],
    effect: 'ice-barrier-buff', sound: 'buff',
    waveTimes: [0.52],
    hitFx: ['hit-ice-crack'],
    shakes: [[0.52, 1.6]],
    fxSequence: [
      { t: 0.00, effect: 'ice-barrier-buff', anchor: 'target', ox: 0, oy: 4 },
      { t: 0.85, effect: 'after-frost-chill', anchor: 'target', ox: 0, oy: -4, dur: 1.15, fadeOut: 0.42, scale: 0.60 },
    ],
  },
  blizzard_sweep: {
    name: 'Blizzard Sweep', folder: 'Low-Level', uses: 5, mp: 26, cast: 0.90, power: 1.85, magic: true,
    target: 'allEnemies', elements: ['Ice'],
    effect: 'blizzard-sweep-squall', sound: 'ice',
    waveTimes: [0.54, 1.04, 1.54], waveWeights: [0.28, 0.34, 0.38],
    hitFx: ['hit-ice-slash', 'hit-ice-crack', 'hit-ice-pierce'],
    shakes: [[0.54, 2.2], [1.04, 3.0], [1.54, 4.0]],
    fxSequence: [
      { t: 0.00, effect: 'blizzard-sweep-squall', anchor: 'target', ox: 36, oy: 10 },
      { t: 1.40, effect: 'after-frost-chill', anchor: 'target', ox: 0, oy: 4, dur: 1.25, fadeOut: 0.42, scale: 0.85 },
    ],
  },
  thundara: {
    name: 'Stormburst', uses: 6, mp: 22, cast: .9, power: 1.9, magic: true, elements: ['Lightning'],
    status: 'shock', duration: 16,
    effect: 'thundara-burst', sound: 'thunder', sequentialHitFx: true,
    waveTimes: [0.30, 0.62, 0.88], waveWeights: [0.28, 0.34, 0.38],
    hitFx: ['hit-arc-snap', 'hit-plasma-pop', 'hit-fork-lash'],
    shakes: [[0.30, 2.8], [0.62, 3.8], [0.88, 4.4]],
    fxSequence: [
      { t: 0.00, effect: 'thundara-burst', anchor: 'target', ox: 0, oy: 4 },
      { t: 0.88, effect: 'after-spark-settle', anchor: 'target', ox: 0, oy: -4 },
    ],
  },
  overcharge: {
    name: 'Overcharge', folder: 'Low-Level', uses: 6, mp: 16, cast: 0.75, kind: 'buff', target: 'ally',
    status: 'overcharge', duration: 18, elements: ['Lightning'],
    effect: 'overcharge-buff', sound: 'buff',
    waveTimes: [0.50],
    hitFx: ['hit-arc-snap'],
    shakes: [[0.50, 1.8]],
    fxSequence: [
      { t: 0.00, effect: 'overcharge-buff', anchor: 'target', ox: 0, oy: 4 },
      { t: 0.85, effect: 'after-spark-settle', anchor: 'target', ox: 0, oy: -4, scale: 0.60 },
    ],
  },
  chain_lightning: {
    name: 'Chain Lightning', folder: 'Low-Level', uses: 5, mp: 26, cast: 0.90, power: 2.35, magic: true,
    target: 'allEnemies', elements: ['Lightning'], chainHits: 6, hitDelay: 0.36,
    effect: 'chain-lightning-cast', sound: 'thunder',
    hitFx: ['hit-arc-snap', 'hit-plasma-pop', 'hit-fork-lash', 'hit-volt-shatter', 'hit-ground-jolt'],
    fxSequence: [
      { t: 0.00, effect: 'chain-lightning-cast', anchor: 'caster', ox: -14, oy: -26 },
      { t: 1.34, effect: 'after-spark-settle', anchor: 'target', ox: 0, oy: -4 },
    ],
  },
  frost_jump: {
    name: 'Frost Jump', uses: 6, mp: 20, cast: .85, power: 1.85, elements: ['Ice'], jump: true,
    effect: 'frost-nova', sound: 'ice',
    waveTimes: [0.56, 1.04], waveWeights: [0.42, 0.58],
    shakes: [[0.56, 2.4], [1.04, 3.8]], hitFx: [],
  },
  power_break: {
    name: 'Power Break', uses: 4, mp: 18, cast: .75, power: 1.4, status: 'powerBreak', duration: 15,
    effect: 'power-break-rend', sound: 'slash',
    waveTimes: [0.18], waveWeights: [1.0],
    hitFx: ['hit-sword-2'],
    hitFxPalette: ['#6c0c1c', '#9e142a', '#cc2038', '#ec3850', '#ff6274', '#ff98a4', '#ffc8d0', '#ffe8ec', '#ffffff'],
    shakes: [[0.18, 4.4]],
    fxSequence: [
      { t: 0.00, effect: 'power-break-rend', anchor: 'target', ox: 0, oy: -4 },
      { t: 0.28, effect: 'after-sparks-steel', anchor: 'target', ox: 0, oy: -6, palette: ['#6c0c1c', '#9e142a', '#cc2038', '#ec3850', '#ff6274', '#ff98a4', '#ffc8d0', '#ffe8ec', '#ffffff'] },
    ],
  },
  curaga: {
    name: 'Renewal', uses: 6, mp: 28, cast: .8, kind: 'heal', target: 'ally', heal: 1650,
    effect: 'renewal-chalice', sound: 'heal',
    waveTimes: [0.54, 1.22], waveWeights: [0.42, 0.58],
    hitFx: ['heal-burst-bloom', 'heal-burst-starlight', 'heal-burst-ribbon'],
    fxSequence: [
      { t: 0.00, effect: 'renewal-chalice', anchor: 'target', ox: 0, oy: -4 },
      { t: 1.25, effect: 'after-petal-settle', anchor: 'target', ox: 0, oy: 4 },
    ],
  },
  haste: {
    name: 'Haste', folder: 'Low-Level', uses: 4, mp: 22, cast: .85, kind: 'buff', target: 'ally', status: 'haste',
    duration: 20, elements: ['Wind'], effect: 'haste-tailwind', sound: 'buff', sequentialHitFx: true,
    waveTimes: [0.46, 0.88],
    hitFx: ['hit-gale-spiral', 'hit-vacuum-snap'],
    fxSequence: [
      { t: 0.00, effect: 'haste-tailwind', anchor: 'target', ox: 0, oy: 6 },
      { t: 0.72, effect: 'after-slipstream-wake', anchor: 'target', ox: 0, oy: -4, palette: ['#125d76', '#1c849c', '#2cb0be', '#4cd4d4', '#82eee2', '#b8faec', '#e4fff8', '#f0fffd', '#ffffff'] },
    ],
  },
  sb_alden: {
    folder: 'Soul Breaks', name: 'Cross-Blade Reckoning', label: 'Cross-Blade', cost: 100, cast: .8, power: 6.4,
    hits: 5, effect: 'lotus-reckoning', clip: 'cross_blade_reckoning', sound: 'heavy',
    waveTimes: [0.55, 0.80, 1.06, 1.34, 1.98],
    waveWeights: [0.12, 0.13, 0.15, 0.18, 0.42],
    waveHitFx: [
      ['hit-pyre-1', 'hit-pyre-2', 'hit-pyre-3'],
      ['hit-pyre-1', 'hit-pyre-2', 'hit-pyre-3'],
      ['hit-pyre-1', 'hit-pyre-2', 'hit-pyre-3'],
      ['hit-sovereign-1', 'hit-sovereign-2'],
      ['hit-sovereign-1', 'hit-sovereign-2'],
    ],
    hitFx: ['hit-pyre-1', 'hit-pyre-2', 'hit-pyre-3', 'hit-sovereign-1', 'hit-sovereign-2'],
    shakes: [[0.55, 2.0], [0.80, 2.3], [1.06, 2.8], [1.34, 3.4], [1.98, 5.8]],
  },
  sb_sera: {
    folder: 'Soul Breaks', name: 'Astral Meteor', label: 'Meteor', cost: 100, cast: 1.3, power: 7.8,
    target: 'allEnemies', magic: true, elements: ['Fire'], effect: 'meteor', sound: 'fire',
    hitDelay: 0.39, hitFx: ['hit-fire-1', 'hit-fire-2', 'hit-fire-3'],
  },
  sb_kael: {
    folder: 'Soul Breaks', name: 'Skybreaker Dive', label: 'Skybreaker', cost: 100, cast: 1.05, power: 5.1, hits: 3,
    elements: ['Ice', 'Wind'], jump: true, effect: 'double-slash', extra: 'frost-nova', sound: 'ice',
    waveTimes: [0.24, 0.56, 0.92], waveWeights: [0.28, 0.32, 0.40],
    hitFx: ['hit-frost-1', 'hit-frost-2', 'hit-frost-3'],
  },
  sb_lyra: {
    folder: 'Soul Breaks', name: 'Sanctuary Hymn', label: 'Sanctuary', cost: 100, cast: 1, kind: 'heal',
    target: 'party', heal: 1400, status: 'regen', duration: 16, effect: 'heal-aoe', sound: 'heal', hitDelay: 0.68,
  },
  ember_snap: {
    name: 'Fireball', folder: 'Low-Level', uses: 8, mp: 12, cast: .65, power: 1.35, magic: true,
    elements: ['Fire'], effect: 'fireball-impact', sound: 'fire',
    waveTimes: [0.78], waveWeights: [1.0],
    hitFx: ['hit-ember-glint'],
    shakes: [[0.78, 3.0]],
    projectile: { kind: 'fireball-orb', launch: 0.42, dur: 0.36, ox: -14, oy: -26, arcLift: 36 },
    fxSequence: [
      { t: 0.00, effect: 'fireball-launch', anchor: 'caster', ox: -14, oy: -26 },
      { t: 0.78, effect: 'fireball-impact', anchor: 'target', ox: 0, oy: 4 },
      { t: 0.90, effect: 'magma-afterglow', anchor: 'target', ox: -12, oy: 4, dur: 0.95, fadeOut: 0.45, scale: 0.44 },
    ],
  },
  ember_valor: {
    name: 'Ember Valor', folder: 'Low-Level', uses: 6, mp: 16, cast: 0.75, kind: 'buff',
    target: 'ally', status: 'valor', duration: 18, elements: ['Fire'],
    effect: 'ember-valor-buff', sound: 'buff',
    waveTimes: [0.52], hitFx: ['hit-ember-glint'],
    hitFxPalette: ['#b82008', '#d8340c', '#f05212', '#ff7818', '#ffa024', '#ffc43c', '#ffe06c', '#fff5b8', '#fffef8'],
    shakes: [[0.52, 1.8]],
    fxSequence: [
      { t: 0.00, effect: 'ember-valor-buff', anchor: 'target', ox: 0, oy: 4 },
      { t: 0.85, effect: 'cinder-dust', anchor: 'target', ox: 0, oy: -4, dur: 1.25, fadeOut: 0.45, scale: 0.60 },
    ],
  },
  scorch_brand: {
    name: 'Scorch Brand', folder: 'Low-Level', uses: 6, mp: 18, cast: 0.75, power: 1.45, magic: true,
    status: 'burn', duration: 16, elements: ['Fire'],
    effect: 'scorch-brand-hex', sound: 'fire',
    waveTimes: [0.34], waveWeights: [1.0],
    hitFx: ['hit-ember-glint'], shakes: [[0.34, 3.2]],
    fxSequence: [
      { t: 0.00, effect: 'scorch-brand-hex', anchor: 'target', ox: 0, oy: -4 },
      { t: 0.65, effect: 'magma-afterglow', anchor: 'target', ox: 0, oy: 4, dur: 1.25, fadeOut: 0.45, scale: 0.58 },
    ],
  },
  fire_wave: {
    name: 'Fire Wave', folder: 'Low-Level', uses: 5, mp: 24, cast: 0.90, power: 1.80, magic: true,
    target: 'allEnemies', elements: ['Fire'],
    effect: 'fire-wave-surge', sound: 'fire',
    waveTimes: [0.55, 1.05, 1.55], waveWeights: [0.28, 0.34, 0.38],
    hitFx: ['hit-wave-flare-1', 'hit-wave-flare-2', 'hit-wave-flare-3'],
    shakes: [[0.55, 2.2], [1.05, 3.0], [1.55, 4.0]],
  },
  spark_jolt: {
    name: 'Spark Jolt', folder: 'Low-Level', uses: 8, mp: 12, cast: .6, power: 1.35, magic: true,
    elements: ['Lightning'], effect: 'spark-jolt-arc', sound: 'thunder',
    sequentialHitFx: true,
    waveTimes: [0.18, 0.46], waveWeights: [0.64, 0.36],
    hitFx: ['hit-volt-shatter', 'hit-ground-jolt'],
    shakes: [[0.18, 3.0], [0.46, 2.0]],
    fxSequence: [
      { t: 0.00, effect: 'spark-jolt-arc', anchor: 'target', ox: 0, oy: 4 },
      { t: 0.60, effect: 'after-spark-settle', anchor: 'target', ox: 0, oy: -4 },
    ],
  },
  frost_shard: {
    name: 'Frost Shard', folder: 'Low-Level', uses: 8, mp: 12, cast: .65, power: 1.35, magic: true,
    elements: ['Ice'], effect: 'rime-shatter-cast', sound: 'ice', sequentialHitFx: true,
    waveTimes: [0.40, 1.10], waveWeights: [0.36, 0.64],
    hitFx: ['hit-ice-slash', 'hit-ice-crack', 'hit-ice-pierce'],
    shakes: [[0.40, 2.8], [1.10, 4.6]],
    fxSequence: [
      { t: 0.00, effect: 'rime-shatter-cast', anchor: 'target', ox: 0, oy: 4 },
      { t: 1.45, effect: 'after-frost-chill', anchor: 'target', ox: 0, oy: -4, dur: 1.25, fadeOut: 0.45, scale: 0.65 },
    ],
  },
  gale_slice: {
    name: 'Gale Slice', folder: 'Low-Level', uses: 8, mp: 12, cast: .6, power: 1.35, magic: true,
    elements: ['Wind'], effect: 'gale-slice-cut', sound: 'wind',
    sequentialHitFx: true,
    waveTimes: [0.20, 0.44], waveWeights: [0.45, 0.55],
    hitFx: ['hit-shear-cut', 'hit-gale-spiral'],
    shakes: [[0.20, 2.2], [0.44, 3.2]],
    fxSequence: [
      { t: 0.00, effect: 'gale-slice-cut', anchor: 'target', ox: 0, oy: -4 },
      { t: 0.56, effect: 'after-settling-leaves', anchor: 'target', ox: 0, oy: 4 },
    ],
  },
  windbind: {
    name: 'Windbind', folder: 'Low-Level', uses: 6, mp: 18, cast: 0.75, power: 1.55, magic: true,
    elements: ['Wind'], status: 'slow', duration: 16,
    effect: 'windbind-snare', sound: 'wind', sequentialHitFx: true,
    waveTimes: [0.36, 0.78], waveWeights: [0.42, 0.58],
    hitFx: ['hit-shear-cut', 'hit-vacuum-snap'],
    shakes: [[0.36, 3.0], [0.78, 4.4]],
    fxSequence: [
      { t: 0.00, effect: 'windbind-snare', anchor: 'target', ox: 0, oy: 4 },
      { t: 0.90, effect: 'after-settling-leaves', anchor: 'target', ox: 0, oy: 4, scale: 0.65 },
    ],
  },
  squall_sweep: {
    name: 'Squall Sweep', folder: 'Low-Level', uses: 5, mp: 26, cast: 0.90, power: 1.85, magic: true,
    target: 'allEnemies', elements: ['Wind'],
    effect: 'squall-sweep', sound: 'wind',
    waveTimes: [0.54, 1.04, 1.54], waveWeights: [0.28, 0.34, 0.38],
    hitFx: ['hit-shear-cut', 'hit-gale-spiral', 'hit-vacuum-snap'],
    shakes: [[0.54, 2.2], [1.04, 3.0], [1.54, 4.0]],
    fxSequence: [
      { t: 0.00, effect: 'squall-sweep', anchor: 'target', ox: 36, oy: 10 },
      { t: 1.40, effect: 'after-settling-leaves', anchor: 'target', ox: 0, oy: 4, scale: 0.85 },
    ],
  },
  stone_jab: {
    name: 'Stone Jab', folder: 'Low-Level', uses: 8, mp: 12, cast: .7, power: 1.4, magic: true,
    elements: ['Earth'], effect: 'stone-jab-spike', sound: 'earth',
    waveTimes: [0.24], waveWeights: [1.0],
    hitFx: ['hit-rock-slam', 'hit-shatter-burst'],
    shakes: [[0.24, 3.4]],
    fxSequence: [
      { t: 0.00, effect: 'stone-jab-spike', anchor: 'target', ox: 0, oy: 4 },
      { t: 0.55, effect: 'after-settling-rubble', anchor: 'target', ox: 0, oy: 4 },
    ],
  },
  glimmer_ray: {
    name: 'Glimmer Ray', folder: 'Low-Level', uses: 8, mp: 12, cast: .65, power: 1.35, magic: true,
    elements: ['Light'], effect: 'glimmer-ray-beam', sound: 'holy',
    waveTimes: [0.24], waveWeights: [1.0],
    hitFx: ['hit-holy-flare'],
    shakes: [[0.24, 2.6]],
    fxSequence: [
      { t: 0.00, effect: 'glimmer-ray-beam', anchor: 'target', ox: 0, oy: 4 },
      { t: 0.52, effect: 'after-benediction-rise', anchor: 'target', ox: 0, oy: 0, dur: 1.25, fadeOut: 0.45, scale: 0.60 },
    ],
  },
  shadow_needle: {
    name: 'Shadow Needle', folder: 'Low-Level', uses: 8, mp: 12, cast: .6, power: 1.35, magic: true,
    elements: ['Dark'], effect: 'shadow-needle-pierce', sound: 'dark',
    waveTimes: [0.26], waveWeights: [1.0],
    hitFx: ['hit-umbra-shatter'],
    hitFxPalette: ['#03030a', '#08091f', '#14123e', '#251966', '#422199', '#6e30c9', '#a44ef5', '#cf9cff', '#f5eeff'],
    shakes: [[0.26, 2.8]],
    fxSequence: [
      { t: 0.00, effect: 'shadow-needle-pierce', anchor: 'target', ox: 0, oy: -4 },
      { t: 0.48, effect: 'after-umbral-motes', anchor: 'target', ox: 0, oy: -4, dur: 1.25, fadeOut: 0.45, scale: 0.60, palette: ['#03030a', '#08091f', '#14123e', '#251966', '#422199', '#6e30c9', '#a44ef5', '#cf9cff', '#f5eeff'] },
    ],
  },
  mend_dew: {
    name: 'Mend Dew', folder: 'Low-Level', uses: 8, mp: 12, cast: .65, kind: 'heal',
    target: 'ally', heal: 750, effect: 'mend-dew-drop', sound: 'heal',
    waveTimes: [0.36], waveWeights: [1.0],
    hitFx: ['heal-burst-dew'],
    fxSequence: [
      { t: 0.00, effect: 'mend-dew-drop', anchor: 'target', ox: 0, oy: 4 },
      { t: 0.58, effect: 'after-dew-drift', anchor: 'target', ox: 0, oy: 4, dur: 1.25, fadeOut: 0.45, scale: 0.60 },
    ],
  },
  spring_mist: {
    name: 'Spring Mist', folder: 'Low-Level', uses: 8, mp: 12, cast: .7, kind: 'heal',
    target: 'ally', heal: 680, elements: ['Water'], status: 'regen', duration: 12,
    effect: 'spring-mist-veil', sound: 'heal',
    waveTimes: [0.38], waveWeights: [1.0],
    hitFx: ['heal-burst-dew'],
    hitFxPalette: ['#0e5478', '#14749c', '#1c96bc', '#2ab8d2', '#4ad8df', '#7ceee9', '#b4faf3', '#e2fffc', '#ffffff'],
    fxSequence: [
      { t: 0.00, effect: 'spring-mist-veil', anchor: 'target', ox: 0, oy: 4 },
      { t: 0.62, effect: 'after-drip-settle', anchor: 'target', ox: 0, oy: 4, scale: 0.60 },
    ],
  },
  spear_pierce: {
    name: 'Spear Pierce', folder: 'Weapon', uses: 8, mp: 10, cast: .6, power: 1.25,
    effect: 'ck-spear-pierce', sound: 'slash', hitDelay: 0.11, hitFx: ['hit-spear-1', 'hit-spear-2'],
    shakes: [[0.11, 2.2]],
  },
  staff_hit: {
    name: 'Staff Hit', folder: 'Weapon', uses: 8, mp: 10, cast: .55, power: .85, magic: true,
    effect: 'ck-staff-strike', sound: 'heavy', hitDelay: 0.15, hitFx: ['hit-staff-1', 'hit-staff-2'],
    shakes: [[0.15, 1.8]],
  },
  blunt_strike: {
    name: 'Blunt Strike', folder: 'Weapon', uses: 8, mp: 10, cast: .65, power: 1.3,
    effect: 'ck-blunt-crush', sound: 'heavy', hitDelay: 0.155, hitFx: ['hit-blunt-1', 'hit-blunt-2'],
    shakes: [[0.155, 3.2]],
  },
  knife_slice: {
    name: 'Knife Slice', folder: 'Weapon', uses: 8, mp: 10, cast: .5, power: 1.15,
    effect: 'ck-dagger-flurry', sound: 'slash',
    waveTimes: [0.045, 0.125, 0.205, 0.285, 0.375], waveWeights: [0.16, 0.16, 0.18, 0.18, 0.32],
    hitFx: ['hit-dagger-1', 'hit-dagger-2'], shakes: [[0.045, 1.2], [0.205, 1.4], [0.375, 2.6]],
  },
  claw_rend: {
    name: 'Claw Rend', folder: 'Weapon', uses: 8, mp: 12, cast: .55, power: 1.3,
    effect: 'ck-claw-rend', sound: 'slash',
    waveTimes: [0.11, 0.17], waveWeights: [0.46, 0.54],
    hitFx: ['hit-claw-1', 'hit-claw-2'], shakes: [[0.11, 1.8], [0.17, 2.4]],
  },
  bow_shot: {
    name: 'Bow Shot', folder: 'Weapon', uses: 8, mp: 12, cast: .55, power: 1.25,
    effect: 'ck-bow-shot', sound: 'slash', hitDelay: 0.11,
    hitFx: ['hit-bow-1', 'hit-bow-2'], shakes: [[0.11, 2.0]],
  },
  axe_cleave: {
    name: 'Axe Cleave', folder: 'Weapon', uses: 6, mp: 14, cast: .65, power: 1.45,
    effect: 'ck-axe-cleave', sound: 'heavy', hitDelay: 0.15,
    hitFx: ['hit-axe-1', 'hit-axe-2'], shakes: [[0.15, 3.4]],
  },
  whip_lash: {
    name: 'Whip Lash', folder: 'Weapon', uses: 8, mp: 12, cast: .55, power: 1.2,
    effect: 'ck-whip-lash', sound: 'slash', hitDelay: 0.165,
    hitFx: ['hit-whip-1', 'hit-whip-2'], shakes: [[0.165, 2.2]],
  },
  fist_combo: {
    name: 'Fist Combo', folder: 'Weapon', uses: 6, mp: 14, cast: .6, power: 1.4,
    effect: 'ck-fist-combo', sound: 'heavy',
    waveTimes: [0.025, 0.175, 0.335], waveWeights: [0.24, 0.28, 0.48],
    hitFx: ['hit-fist-1', 'hit-fist-2'], shakes: [[0.025, 1.6], [0.175, 2.0], [0.335, 3.2]],
  },
  crescent_cleave: {
    name: 'Crescent Cleave', folder: 'Weapon', uses: 6, mp: 18, cast: .7, power: 1.65,
    effect: 'ck-crescent-cleave', sound: 'slash', hitDelay: 0.145,
    hitFx: ['hit-sword-1', 'hit-sword-2'], shakes: [[0.145, 3.0]],
  },
  cross_rend: {
    name: 'Cross Rend', folder: 'Weapon', uses: 5, mp: 20, cast: .75, power: 1.85,
    effect: 'ck-cross-rend', sound: 'slash',
    waveTimes: [0.10, 0.33], waveWeights: [0.42, 0.58],
    hitFx: ['hit-sword-1', 'hit-sword-2'], shakes: [[0.10, 2.2], [0.33, 3.4]],
  },
  piercing_lance: {
    name: 'Piercing Lance', folder: 'Weapon', uses: 6, mp: 18, cast: .7, power: 1.7,
    effect: 'ck-piercing-lance', sound: 'slash', hitDelay: 0.14,
    hitFx: ['hit-spear-1', 'hit-spear-2'], shakes: [[0.14, 3.2]],
  },
  whirlwind_reap: {
    name: 'Whirlwind Reap', folder: 'Weapon', uses: 5, mp: 24, cast: .8, power: 1.75,
    target: 'allEnemies', effect: 'ck-whirlwind-reap', sound: 'slash',
    waveTimes: [0.18, 0.32, 0.46], waveWeights: [0.28, 0.34, 0.38],
    hitFx: ['hit-axe-1', 'hit-axe-2', 'hit-sword-1', 'hit-sword-2'], shakes: [[0.18, 2.2], [0.32, 2.6], [0.46, 3.4]],
  },
  heavy_sunder: {
    name: 'Heavy Sunder', folder: 'Weapon', uses: 5, mp: 22, cast: .8, power: 1.95,
    status: 'armorBreak', duration: 15, effect: 'ck-heavy-sunder', sound: 'heavy', hitDelay: 0.19,
    hitFx: ['hit-blunt-1', 'hit-blunt-2'], shakes: [[0.19, 4.4]],
  },
  blaze_burst: {
    name: 'Blaze Burst', folder: 'Medium', uses: 6, mp: 24, cast: .85, power: 1.85, magic: true,
    elements: ['Fire'], effect: 'blaze-burst', sound: 'fire',
    waveTimes: [0.10, 0.30, 0.54], waveWeights: [0.28, 0.32, 0.40],
  },
  volt_surge: {
    name: 'Volt Surge', folder: 'Medium', uses: 6, mp: 24, cast: .8, power: 1.85, magic: true,
    elements: ['Lightning'], effect: 'volt-surge', sound: 'thunder', hitDelay: 0.08,
  },
  sky_judgment: {
    name: 'Sky Judgment', folder: 'Medium', uses: 5, mp: 28, cast: 0.90, power: 2.65, magic: true,
    target: 'enemy', elements: ['Lightning'], effect: 'sky-judgment', sound: 'thunder',
    waveTimes: [0.50, 0.84, 1.18],
    waveWeights: [0.30, 0.30, 0.40],
    hitFx: ['hit-lightning-1', 'hit-lightning-2', 'hit-lightning-3'],
    shakes: [[0.50, 3.6], [0.84, 2.8], [1.18, 4.4]],
  },
  volt_orb: {
    name: 'Volt Orb', folder: 'Medium', uses: 6, mp: 24, cast: 0.75, power: 2.05, magic: true,
    target: 'enemy', elements: ['Lightning'], effect: 'volt-orb', sound: 'thunder',
    waveTimes: [0.34, 0.72],
    waveWeights: [0.45, 0.55],
    hitFx: ['spark-burst', 'hit-lightning-1', 'hit-lightning-2', 'hit-lightning-3'],
    shakes: [[0.34, 2.8], [0.72, 3.6]],
  },
  chain_surge: {
    name: 'Chain Surge', folder: 'Medium', uses: 5, mp: 28, cast: 0.85, power: 2.45, magic: true,
    target: 'enemy', elements: ['Lightning'], effect: 'chain-surge', sound: 'thunder',
    waveTimes: [0.34, 0.78, 1.24],
    waveWeights: [0.28, 0.32, 0.40],
    hitFx: ['spark-burst', 'hit-lightning-1', 'hit-lightning-2', 'hit-lightning-3'],
    shakes: [[0.34, 3.0], [0.78, 3.4], [1.24, 4.4]],
  },
  thunder_ring: {
    name: 'Thunder Ring', folder: 'AoE', uses: 4, mp: 34, cast: 0.90, power: 2.55, magic: true,
    target: 'allEnemies', elements: ['Lightning'], effect: 'thunder-ring', sound: 'thunder',
    waveTimes: [0.24, 0.62, 1.04],
    waveWeights: [0.28, 0.32, 0.40],
    hitFx: ['spark-burst', 'hit-lightning-1', 'hit-lightning-2', 'hit-lightning-3'],
    shakes: [[0.24, 3.2], [0.62, 3.6], [1.04, 4.6]],
  },
  glacier_spike: {
    name: 'Glacier Spike', folder: 'Medium', uses: 6, mp: 24, cast: .85, power: 1.85, magic: true,
    elements: ['Ice'], effect: 'glacier-spike', sound: 'ice',
    waveTimes: [0.20, 0.62], waveWeights: [0.40, 0.60],
  },
  tempest_cyclone: {
    name: 'Tempest Cyclone', folder: 'Medium', uses: 6, mp: 24, cast: .8, power: 1.85, magic: true,
    elements: ['Wind'], effect: 'tempest-cyclone', sound: 'wind',
    waveTimes: [0.16, 0.42, 0.68], waveWeights: [0.28, 0.32, 0.40],
  },
  quake_pillar: {
    name: 'Quake Pillar', folder: 'Medium', uses: 6, mp: 24, cast: .9, power: 1.9, magic: true,
    elements: ['Earth'], effect: 'quake-pillar', sound: 'earth',
    waveTimes: [0.08, 0.54, 0.92], waveWeights: [0.26, 0.30, 0.44],
  },
  radiant_lance: {
    name: 'Radiant Lance', folder: 'Medium', uses: 6, mp: 24, cast: .85, power: 1.85, magic: true,
    elements: ['Light'], effect: 'radiant-lance', sound: 'holy', hitDelay: 0.18,
  },
  umbral_rend: {
    name: 'Umbral Rend', folder: 'Medium', uses: 6, mp: 24, cast: .8, power: 1.85, magic: true,
    elements: ['Dark'], effect: 'umbral-rend', sound: 'dark', hitDelay: 0.44,
  },
  verdant_grace: {
    name: 'Verdant Grace', folder: 'Medium', uses: 6, mp: 24, cast: .85, kind: 'heal',
    target: 'ally', heal: 1250, effect: 'verdant-grace', sound: 'heal', hitDelay: 0.38,
  },
  tidal_surge: {
    name: 'Tidal Surge', folder: 'Medium', uses: 6, mp: 24, cast: .9, kind: 'heal',
    target: 'ally', heal: 1120, elements: ['Water'], status: 'regen', duration: 15,
    effect: 'tidal-surge', sound: 'heal', hitDelay: 0.32,
  },
  phoenix_sweep: {
    name: 'Phoenix Sweep', folder: 'AoE', uses: 4, mp: 36, cast: 1.05, power: 2.5, magic: true,
    target: 'allEnemies', elements: ['Fire'], effect: 'phoenix-sweep', sound: 'fire',
    waveTimes: [2.18, 2.52, 2.86, 3.22],
    waveWeights: [.20, .22, .23, .35],
    hitFx: ['hit-fire-1', 'hit-fire-2', 'hit-fire-3'],
    shakes: [[2.18, 3.2], [2.86, 2.2], [3.22, 4.2]],
  },
  thunder_tempest: {
    name: 'Thunder Tempest', folder: 'AoE', uses: 4, mp: 36, cast: 1.05, power: 2.45, magic: true,
    target: 'allEnemies', elements: ['Lightning'], effect: 'thunder-tempest', sound: 'thunder',
    waveTimes: [1.24, 1.58, 2.05, 2.45, 2.92],
    waveWeights: [.15, .16, .17, .18, .34],
    hitFx: ['hit-lightning-1', 'hit-lightning-2', 'hit-lightning-3'],
    shakes: [[1.24, 2.0], [1.58, 2.2], [2.45, 2.4], [2.92, 4.5]],
  },
  glacial_hailstorm: {
    name: 'Glacial Hailstorm', folder: 'AoE', uses: 4, mp: 36, cast: 1.05, power: 2.45, magic: true,
    target: 'allEnemies', elements: ['Ice'], effect: 'glacial-hailstorm', sound: 'ice',
    waveTimes: [1.28, 1.70, 2.18, 2.62, 3.06],
    waveWeights: [.16, .16, .18, .18, .32],
    hitFx: ['hit-frost-1', 'hit-frost-2', 'hit-frost-3'],
    shakes: [[1.28, 1.8], [2.18, 2.2], [3.06, 4.0]],
  },
  razor_gale: {
    name: 'Razor Gale', folder: 'AoE', uses: 4, mp: 36, cast: 1.0, power: 2.4, magic: true,
    target: 'allEnemies', elements: ['Wind'], effect: 'razor-gale', sound: 'wind',
    waveTimes: [1.18, 1.56, 1.98, 2.44, 2.96],
    waveWeights: [.15, .16, .17, .18, .34],
    hitFx: ['hit-wind-1', 'hit-wind-2', 'hit-wind-3'],
    shakes: [[1.18, 1.6], [1.98, 2.0], [2.96, 3.8]],
  },
  titan_avalanche: {
    name: 'Titan Avalanche', folder: 'AoE', uses: 4, mp: 36, cast: 1.1, power: 2.55, magic: true,
    target: 'allEnemies', elements: ['Earth'], effect: 'titan-avalanche', sound: 'earth',
    waveTimes: [1.33, 1.72, 2.20, 2.68, 3.16],
    waveWeights: [.15, .16, .17, .18, .34],
    hitFx: ['hit-earth-1', 'hit-earth-2', 'hit-earth-3'],
    shakes: [[.30, 1.2], [1.33, 2.6], [2.20, 3.0], [2.68, 3.2], [3.16, 5.0]],
  },
  eclipse_cataclysm: {
    name: 'Eclipse Cataclysm', folder: 'AoE', uses: 4, mp: 36, cast: 1.1, power: 2.55, magic: true,
    target: 'allEnemies', elements: ['Dark'], effect: 'eclipse-cataclysm', sound: 'dark',
    waveTimes: [1.48, 2.05, 2.60, 3.22],
    waveWeights: [.18, .22, .22, .38],
    hitFx: ['hit-dark-1', 'hit-dark-2', 'hit-dark-3'],
    shakes: [[1.48, 3.4], [2.60, 2.8], [3.22, 4.8]],
  },
  seraph_radiance: {
    name: 'Seraph Radiance', folder: 'AoE', uses: 4, mp: 36, cast: 1.05, power: 2.45, magic: true,
    target: 'allEnemies', elements: ['Light'], effect: 'seraph-radiance', sound: 'holy',
    waveTimes: [1.66, 2.05, 2.44, 2.92],
    waveWeights: [.20, .22, .24, .34],
    hitFx: ['hit-light-1', 'hit-light-2', 'hit-light-3'],
    shakes: [[1.66, 2.0], [2.44, 3.0], [2.92, 3.6]],
  },
  soulblade_judgment: {
    name: 'Soulblade Judgment', folder: 'Medium', uses: 5, mp: 28, cast: 0.95, power: 2.75, magic: true,
    target: 'enemy', elements: ['Light'], effect: 'soulblade-judgment', sound: 'holy',
    waveTimes: [2.30, 2.58, 2.93],
    waveWeights: [.26, .28, .46],
    hitFx: ['hit-soulblade-1', 'hit-soulblade-2', 'hit-soulblade-3'],
    shakes: [[2.30, 2.4], [2.58, 2.8], [2.93, 4.6]],
  },
  holy_revival: {
    name: 'Holy Revival', folder: 'Medium', uses: 4, mp: 32, cast: 0.95, kind: 'heal',
    target: 'ally', heal: 2200, revive: 70, elements: ['Light'], status: 'regen', duration: 16,
    effect: 'holy-revival', sound: 'holy',
    waveTimes: [2.20, 2.62],
    waveWeights: [.76, .24],
    hitFx: ['hit-revival-1', 'hit-revival-2', 'hit-revival-3'],
  },
  blossom_canopy: {
    name: 'Blossom Canopy', folder: 'AoE', uses: 4, mp: 36, cast: 1.0, kind: 'heal',
    target: 'party', heal: 1680, effect: 'blossom-canopy', sound: 'heal',
    waveTimes: [1.15, 1.95, 2.75],
    waveWeights: [.28, .32, .40],
    hitFx: ['hit-blossom-1', 'hit-blossom-2', 'hit-blossom-3'],
  },
  moonlit_rain: {
    name: 'Moonlit Rain', folder: 'AoE', uses: 4, mp: 36, cast: 1.0, kind: 'heal',
    target: 'party', heal: 1500, elements: ['Water'], status: 'regen', duration: 18,
    effect: 'moonlit-rain', sound: 'heal',
    waveTimes: [1.10, 1.90, 2.70],
    waveWeights: [.28, .32, .40],
    hitFx: ['hit-moonlit-1', 'hit-moonlit-2', 'hit-moonlit-3'],
  },
  shield_of_hope: {
    name: 'Shield of Hope', folder: 'AoE', uses: 3, mp: 34, cast: 1.0, kind: 'buff',
    target: 'party', elements: ['Light'], status: 'aegis', duration: 24,
    effect: 'shield-of-hope', sound: 'holy',
    waveTimes: [1.75, 2.15],
    hitFx: ['hit-hope-1', 'hit-hope-2', 'hit-hope-3'],
    shakes: [[1.42, 3.2]],
  },
  grand_trinity: {
    name: 'Grand Trinity', label: 'Grand Trinity', folder: 'AoE',
    uses: 4, mp: 40, cast: 0.75, power: 3.35, magic: true,
    target: 'allEnemies',
    elements: ['Fire', 'Ice', 'Lightning'],
    effect: 'grand-trinity',
    clip: 'grand_trinity',
    sound: 'thunder',
    waveTimes: [1.05, 2.25, 3.20],
    waveWeights: [0.28, 0.32, 0.40],
    waveHitFx: [
      ['hit-fire-1', 'hit-fire-2', 'hit-fire-3'],
      ['hit-frost-1', 'hit-frost-2', 'hit-frost-3'],
      ['hit-lightning-1', 'hit-lightning-2', 'hit-lightning-3'],
    ],
    hitFx: [
      'hit-fire-1', 'hit-fire-2', 'hit-fire-3',
      'hit-frost-1', 'hit-frost-2', 'hit-frost-3',
      'hit-lightning-1', 'hit-lightning-2', 'hit-lightning-3',
    ],
    shakes: [[1.05, 3.0], [2.25, 3.8], [3.20, 5.4]],
  },
  // Reusable Soul Arts (hero-agnostic & gear-agnostic motion + synced slash FX)
  triple_slash: {
    name: 'Triple Slash', label: 'Triple Slash', folder: 'Soul Arts',
    uses: 6, mp: 24, cast: .55, power: 2.35, target: 'enemy',
    elements: [], effect: 'triple-slash-fx', sound: 'slash',
    clip: 'triple_slash',
    waveTimes: [0.33, 0.66, 1.12],
    waveWeights: [0.26, 0.29, 0.45],
    shakes: [[0.33, 1.5], [0.66, 2.2], [1.12, 3.4]],
  },
  holy_smite: {
    name: 'Holy Smite', label: 'Holy Smite', folder: 'Soul Arts',
    uses: 6, mp: 24, cast: .55, power: 2.45, target: 'enemy',
    elements: ['Light'], effect: 'holy-smite-fx', sound: 'holy',
    clip: 'holy_smite',
    waveTimes: [0.62],
    waveWeights: [1.0],
    shakes: [[0.62, 3.6]],
  },
  ice_fang: {
    name: 'Ice Fang', label: 'Ice Fang', folder: 'Soul Arts',
    uses: 6, mp: 24, cast: .55, power: 2.65, target: 'enemy',
    elements: ['Ice'], effect: 'ice-fang-fx', sound: 'ice',
    clip: 'ice_fang',
    waveTimes: [2.18, 2.38, 2.56, 3.12],
    waveWeights: [0.22, 0.18, 0.22, 0.38],
    hitFx: ['hit-frost-1', 'hit-frost-2', 'hit-frost-3'],
    shakes: [[2.18, 3.4], [2.38, 2.4], [2.56, 3.6], [3.12, 5.0]],
  },
  pyre_cleave: {
    name: 'Pyre Cleave', label: 'Pyre Cleave', folder: 'Soul Arts',
    uses: 5, mp: 24, cast: .65, power: 2.75, target: 'allEnemies',
    elements: ['Fire'], effect: 'pyre-cleave-fx', sound: 'fire',
    clip: 'pyre_cleave', effectDelay: 0.625,
    waveTimes: [1.42, 1.85, 2.38],
    waveWeights: [0.26, 0.30, 0.44],
    hitFx: ['hit-pyre-1', 'hit-pyre-2', 'hit-pyre-3'],
    shakes: [[1.25, 2.4], [1.42, 3.2], [1.85, 2.8], [2.38, 4.6]],
  },
  windbreaker: {
    name: 'Windbreaker', label: 'Windbreaker', folder: 'Soul Arts',
    uses: 6, mp: 24, cast: .55, power: 2.70, target: 'enemy',
    elements: ['Wind'], effect: 'windbreaker-charge', sound: 'wind',
    clip: 'windbreaker', effectDelay: 0.66, sequentialHitFx: true,
    waveTimes: [0.72, 1.04, 2.16],
    waveWeights: [0.22, 0.26, 0.52],
    hitFx: ['hit-windbreaker-1', 'hit-windbreaker-2', 'hit-windbreaker-3'],
    shakes: [[0.72, 2.2], [1.04, 2.8], [2.16, 4.8]],
  },
  comet_shower: {
    name: 'Comet Shower', label: 'Comet Shower', folder: 'Soul Arts',
    uses: 5, mp: 26, cast: 0.65, power: 2.95, magic: true, target: 'allEnemies',
    randomMeteors: [5, 6],
    elements: [],
    effect: 'comet-shower-cast',
    meteorFx: ['comet-meteor-1', 'comet-meteor-2'],
    hitFx: ['hit-comet-1', 'hit-comet-2', 'hit-comet-3'],
    sound: 'thunder',
    clip: 'comet_shower',
  },
  ancient_magic: {
    name: 'Ancient Magic', label: 'Ancient Magic', folder: 'Soul Arts',
    uses: 4, mp: 36, cast: 0.70, power: 3.15, magic: true, target: 'allEnemies',
    elements: [],
    effect: 'ancient-magic',
    hitFx: ['hit-ancient-1', 'hit-ancient-2', 'hit-ancient-3'],
    sound: 'soul',
    clip: 'ancient_magic',
    waveTimes: [2.28, 2.48, 2.82],
    waveWeights: [0.20, 0.30, 0.50],
    shakes: [[2.28, 2.4], [2.48, 3.6], [2.82, 5.2]],
  },
  sovereign_blade: {
    name: 'Sovereign Blade', label: 'Sovereign Blade', folder: 'Soul Arts',
    uses: 5, mp: 32, cast: 0.60, power: 3.15, target: 'enemy',
    elements: ['Light'], effect: 'sovereign-blade-strike', chargeEffect: 'sovereign-blade-charge',
    sound: 'holy', clip: 'sovereign_blade', effectDelay: 0.62,
    waveTimes: [1.34, 1.74],
    waveWeights: [0.32, 0.68],
    hitFx: ['hit-sovereign-1', 'hit-sovereign-2', 'hit-sovereign-3'],
    shakes: [[1.34, 3.2], [1.74, 5.6]],
    sequentialHitFx: true,
  },
  pilfer: {
    name: 'Pilfer', label: 'Pilfer', folder: 'Soul Arts',
    uses: 5, mp: 28, cast: 0.45, power: 3.25, target: 'enemy',
    elements: ['Dark'], effect: 'pilfer-fx', sound: 'slash', clip: 'pilfer',
    waveTimes: [1.34], waveWeights: [1.0],
    hitFx: ['hit-pilfer-1', 'hit-pilfer-2', 'hit-pilfer-3'],
    shakes: [[1.34, 5.8]],
    stealsItem: true,
  },
  // 5 Earth Spells (ck-earth)
  gaia_cleave: {
    name: 'Gaia Cleave', folder: 'AoE', uses: 4, mp: 32, cast: 0.90, power: 2.75, magic: true,
    target: 'enemy', elements: ['Earth'], effect: 'gaia-cleave', sound: 'earth',
    waveTimes: [0.42, 0.92, 1.18],
    waveWeights: [0.18, 0.50, 0.32],
    hitFx: ['hit-rock-slam', 'hit-shatter-burst', 'hit-quake-cleave', 'hit-rune-fracture', 'hit-rubble-crush'],
    shakes: [[0.42, 2.2], [0.92, 5.2], [1.18, 3.0]],
  },
  meteor_crag: {
    name: 'Meteor Crag', folder: 'AoE', uses: 4, mp: 32, cast: 0.90, power: 2.70, magic: true,
    target: 'enemy', elements: ['Earth'], effect: 'meteor-crag', sound: 'earth',
    waveTimes: [0.58, 0.94],
    waveWeights: [0.68, 0.32],
    hitFx: ['hit-rubble-crush', 'hit-rock-slam', 'hit-shatter-burst'],
    shakes: [[0.58, 5.6], [0.94, 2.8]],
  },
  seismic_fissure: {
    name: 'Seismic Fissure', folder: 'AoE', uses: 4, mp: 36, cast: 1.0, power: 2.55, magic: true,
    target: 'allEnemies', elements: ['Earth'], effect: 'seismic-fissure', sound: 'earth',
    waveTimes: [0.20, 0.40, 0.62, 0.86],
    waveWeights: [0.16, 0.20, 0.26, 0.38],
    hitFx: ['hit-quake-cleave', 'hit-rock-slam', 'hit-rubble-crush'],
    shakes: [[0.20, 1.8], [0.40, 2.4], [0.62, 3.2], [0.86, 4.8]],
  },
  monolith_impale: {
    name: 'Monolith Impale', folder: 'Medium', uses: 5, mp: 26, cast: 0.85, power: 2.40, magic: true,
    target: 'enemy', elements: ['Earth'], effect: 'monolith-impale', sound: 'earth',
    waveTimes: [0.32, 0.54, 0.74, 1.08],
    waveWeights: [0.18, 0.20, 0.22, 0.40],
    hitFx: ['hit-shatter-burst', 'hit-quake-cleave', 'hit-rune-fracture'],
    shakes: [[0.32, 2.0], [0.54, 2.2], [0.74, 2.6], [1.08, 4.6]],
  },
  bedrock_bastion: {
    name: 'Bedrock Bastion', folder: 'Medium', uses: 4, mp: 28, cast: 0.85, kind: 'buff',
    target: 'party', elements: ['Earth'], status: 'aegis', duration: 20,
    effect: 'bedrock-bastion', sound: 'earth', hitDelay: 1.12,
  },
};

export const DOLL_CATALOG = {
  weapon: [
    { id: 'ronin_katana', label: 'Ronin Katana', rigOnly: true },
    { id: 'bow_hunting_longbow', label: 'Hunting Bow', rigOnly: true },
    { id: 'daggers_scarlet_fangs', label: 'Scarlet Fangs', rigOnly: true },
    { id: 'daggers_shadow_twin', label: 'Shadow Twin Daggers', rigOnly: true },
    { id: 'sword_knight_steel', label: 'Steel Sword' },
    { id: 'sword_flame_brand', label: 'Flame Brand' },
    { id: 'sword_holy_blade', label: 'Holy Blade', rigOnly: true },
    { id: 'sword_sovereign_blade', label: 'Sovereign Greatsword', rigOnly: true },
    { id: 'sword_royal_oath', label: 'Royal Oath', rigOnly: true },
    { id: 'staff_sapphire_orb', label: 'Sapphire Staff' },
    { id: 'spear_dragoon_halberd', label: 'Dragoon Spear' },
    { id: 'spear_frostfang', label: 'Frostfang', rigOnly: true },
    { id: 'staff_lunar_crescent', label: 'Lunar Staff' },
    { id: 'staff_astral', label: 'Astral Staff', rigOnly: true },
  ],
  outfit: [
    { id: 'ronin_haori', label: 'Ronin Haori', rigOnly: true },
    { id: 'ranger_woodland', label: 'Woodland Ranger', rigOnly: true },
    { id: 'shadowblade_obsidian', label: 'Obsidian Shadowblade', rigOnly: true },
    { id: 'knight_cobalt', label: 'Cobalt Knight' },
    { id: 'paladin_silver', label: 'Royal Paladin', rigOnly: true },
    { id: 'archmage_indigo', label: 'Indigo Mage' },
    { id: 'dragoon_emerald', label: 'Emerald Dragoon' },
    { id: 'cleric_ivory', label: 'Ivory Cleric' },
  ],
  headgear: [
    { id: 'none', label: 'None' },
    { id: 'hood_ranger_amber', label: 'Ranger Hood', rigOnly: true },
    { id: 'hat_archmage_indigo', label: 'Wizard Hat' },
    { id: 'helm_dragoon_silver', label: 'Dragoon Helm' },
    { id: 'hood_cathedral_ivory', label: 'Cathedral Hood' },
    { id: 'helm_paladin_gold', label: 'Paladin Helm' },
  ],
  cape: [
    { id: 'none', label: 'No Cape' },
    { id: 'ronin_cape', label: 'Ronin Cloak', rigOnly: true },
    { id: 'cape_ranger_amber', label: 'Amber Cloak', rigOnly: true },
    { id: 'cape_shadowblade_plum', label: 'Shadowblade Half-Cape', rigOnly: true },
    { id: 'cobalt_cape', label: 'Cobalt Cloak', rigOnly: true },
    { id: 'cape_royal_blue', label: 'Royal Blue Cape', rigOnly: true },
    { id: 'cape_crimson', label: 'Crimson Cape' },
    { id: 'scarf_emerald', label: 'Emerald Scarf' },
    { id: 'mantle_indigo', label: 'Indigo Mantle' },
  ],
  gloves: [
    { id: 'gloves_knight_cobalt', label: 'Cobalt Plate Gauntlets' },
    { id: 'gloves_ronin_leather', label: 'Ronin Bracers & Wraps' },
    { id: 'gloves_archmage_indigo', label: 'Indigo Silk Cuffs' },
    { id: 'gloves_dragoon_emerald', label: 'Dragoon Scale Gauntlets' },
    { id: 'gloves_cleric_ivory', label: 'Cathedral Embroidered Cuffs' },
    { id: 'gloves_ranger_leather', label: 'Woodland Leather Bracers' },
    { id: 'gloves_shadowblade_obsidian', label: 'Obsidian Stealth Gloves' },
    { id: 'gloves_paladin_silver', label: 'Paladin Silver Gauntlets' },
  ],
  shoes: [
    { id: 'shoes_knight_cobalt', label: 'Cobalt Plate Sabatons' },
    { id: 'shoes_ronin_waraji', label: 'Ronin Greaves & Sandals' },
    { id: 'shoes_archmage_indigo', label: 'Indigo Arcane Boots' },
    { id: 'shoes_dragoon_emerald', label: 'Dragoon Armored Greaves' },
    { id: 'shoes_cleric_ivory', label: 'Cathedral Leather Boots' },
    { id: 'shoes_ranger_woodland', label: 'Woodland Ranger Boots' },
    { id: 'shoes_shadowblade_obsidian', label: 'Obsidian Stealth Boots' },
    { id: 'shoes_paladin_silver', label: 'Paladin Silver Sabatons' },
  ],
  hair: [
    { id: 'ronin_hair', label: 'Ronin Ponytail', rigOnly: true, cosmetic: true },
    { id: 'rowan_messy', label: 'Rowan Tousled', rigOnly: true, cosmetic: true },
    { id: 'vex_silver_mask', label: 'Vex Silver & Mask', rigOnly: true, cosmetic: true },
    { id: 'lucian_blonde', label: 'Lucian Blonde', rigOnly: true, cosmetic: true },
    { id: 'alden_spiky', label: 'Spiky Brown', cosmetic: true },
    { id: 'sera_auburn', label: 'Auburn', cosmetic: true },
    { id: 'kael_dark', label: 'Dark Slate', cosmetic: true },
    { id: 'lyra_blonde', label: 'Blonde', cosmetic: true },
  ],
};

const ORIGINAL_HERO_SKILLS = new Set([
  'armor_break', 'aegis_guard', 'blizzara', 'thundara',
  'frost_jump', 'power_break', 'curaga', 'haste',
]);
const FOLDER_ORDER = { 'Soul Arts': 0, 'Wide-Area': 0.5, AoE: 1, Medium: 2, Weapon: 3, 'Low-Level': 4 };
const sharedNewSkills = Object.keys(ABILITIES)
  .filter((key) => !['attack', 'defend'].includes(key) && !ABILITIES[key].cost && !ORIGINAL_HERO_SKILLS.has(key))
  .sort((a, b) => (FOLDER_ORDER[ABILITIES[a].folder] ?? 9) - (FOLDER_ORDER[ABILITIES[b].folder] ?? 9));

export let HEROES = [
  { id: 'alden', name: 'Alden', job: 'Knight', row: 'Front', hp: 3600, mp: 180, attack: 415,
    magic: 170, def: .22, res: .16, rate: 1, x: 198, y: 224, wideX: 316, wideY: 176, skills: ['armor_break', 'aegis_guard'],
    loadout: { cape: 'cape_crimson', outfit: 'knight_cobalt', hair: 'alden_spiky', headgear: 'none', gloves: 'gloves_knight_cobalt', shoes: 'shoes_knight_cobalt', weapon: 'sword_sovereign_blade' } },
  { id: 'sera', name: 'Sera', job: 'Black Mage', row: 'Back', hp: 2450, mp: 260, attack: 210,
    magic: 530, def: .12, res: .25, rate: .94, x: 228, y: 262, wideX: 368, wideY: 194, skills: ['blizzara', 'thundara'],
    loadout: { cape: 'mantle_indigo', outfit: 'archmage_indigo', hair: 'sera_auburn', headgear: 'hat_archmage_indigo', gloves: 'gloves_archmage_indigo', shoes: 'shoes_archmage_indigo', weapon: 'staff_astral' } },
  { id: 'kael', name: 'Kael', job: 'Dragoon', row: 'Front', hp: 3100, mp: 170, attack: 450,
    magic: 220, def: .18, res: .15, rate: 1.16, x: 192, y: 300, wideX: 334, wideY: 224, skills: ['frost_jump', 'power_break'],
    loadout: { cape: 'scarf_emerald', outfit: 'dragoon_emerald', hair: 'kael_dark', headgear: 'helm_dragoon_silver', gloves: 'gloves_dragoon_emerald', shoes: 'shoes_dragoon_emerald', weapon: 'spear_dragoon_halberd' } },
  { id: 'lyra', name: 'Lyra', job: 'White Mage', row: 'Back', hp: 2600, mp: 240, attack: 225,
    magic: 400, def: .13, res: .23, rate: 1.04, x: 230, y: 340, wideX: 382, wideY: 246, skills: ['curaga', 'haste'],
    loadout: { cape: 'none', outfit: 'cleric_ivory', hair: 'lyra_blonde', headgear: 'hood_cathedral_ivory', gloves: 'gloves_cleric_ivory', shoes: 'shoes_cleric_ivory', weapon: 'staff_lunar_crescent' } },
  { id: 'ronin', name: 'Ronin', job: 'Samurai', row: 'Front', hp: 3250, mp: 160, attack: 465,
    magic: 210, def: .17, res: .16, rate: 1.12, x: 212, y: 374, wideX: 316, wideY: 176, skills: ['armor_break', 'power_break'],
    sprite: 'hero_alden', portrait: 'portrait_alden',
    loadout: { cape: 'ronin_cape', outfit: 'ronin_haori', hair: 'ronin_hair', headgear: 'none', gloves: 'gloves_ronin_leather', shoes: 'shoes_ronin_waraji', weapon: 'ronin_katana' } },
  { id: 'rowan', name: 'Rowan', job: 'Ranger', row: 'Back', hp: 2950, mp: 190, attack: 445,
    magic: 240, def: .15, res: .18, rate: 1.18, x: 234, y: 242, wideX: 368, wideY: 194, skills: ['armor_break', 'power_break'],
    sprite: 'hero_alden', portrait: 'portrait_alden',
    loadout: { cape: 'cape_ranger_amber', outfit: 'ranger_woodland', hair: 'rowan_messy', headgear: 'none', gloves: 'gloves_ranger_leather', shoes: 'shoes_ranger_woodland', weapon: 'bow_hunting_longbow' } },
  { id: 'vex', name: 'Vex', job: 'Shadowblade', row: 'Front', hp: 2850, mp: 185, attack: 485,
    magic: 260, def: .14, res: .18, rate: 1.26, x: 204, y: 278, wideX: 334, wideY: 224, skills: ['armor_break', 'power_break'],
    sprite: 'hero_alden', portrait: 'portrait_alden',
    loadout: { cape: 'cape_shadowblade_plum', outfit: 'shadowblade_obsidian', hair: 'vex_silver_mask', headgear: 'none', gloves: 'gloves_shadowblade_obsidian', shoes: 'shoes_shadowblade_obsidian', weapon: 'daggers_scarlet_fangs' } },
  { id: 'lucian', name: 'Lucian', job: 'Paladin', row: 'Front', hp: 3750, mp: 200, attack: 425,
    magic: 260, def: .25, res: .22, rate: 1.02, x: 200, y: 260, wideX: 316, wideY: 176, skills: ['aegis_guard', 'armor_break'],
    sprite: 'hero_alden', portrait: 'portrait_alden',
    loadout: { cape: 'cape_royal_blue', outfit: 'paladin_silver', hair: 'lucian_blonde', headgear: 'none', gloves: 'gloves_paladin_silver', shoes: 'shoes_paladin_silver', weapon: 'sword_royal_oath' } },
].map((hero) => {
  const skills = [...new Set([...hero.skills, ...sharedNewSkills])];
  return {
    ...hero,
    skills,
    sprite: hero.sprite ?? 'hero_' + hero.id,
    portrait: hero.portrait ?? 'portrait_' + hero.id,
    commands: ['attack', 'defend', ...skills, 'sb_' + hero.id],
  };
});

export let ITEMS = {
  potion: { id: 'potion', name: 'Potion', qty: 5, kind: 'heal', power: 600, rarity: 'common', icon: 'potion', desc: 'Restore 600 HP to one ally.' },
  hi_potion: { id: 'hi_potion', name: 'Hi-Potion', qty: 3, kind: 'heal', power: 1500, rarity: 'common', icon: 'potion', desc: 'Restore 1,500 HP to one ally.' },
  ether: { id: 'ether', name: 'Ether', qty: 2, kind: 'restore', power: 2, rarity: 'uncommon', icon: 'mana', desc: 'Restore 50% MP and up to 2 uses to each skill.' },
  phoenix_down: { id: 'phoenix_down', name: 'Phoenix Down', qty: 2, kind: 'revive', power: 30, rarity: 'uncommon', icon: 'scroll', desc: 'Revive a fallen ally with 30% HP.' },
  aegis_tonic: { id: 'aegis_tonic', name: 'Aegis Tonic', qty: 2, kind: 'aegis', power: 16, rarity: 'uncommon', icon: 'scroll', desc: 'Protect the party for 16 seconds.' },
  glade_moss_shard: { id: 'glade_moss_shard', name: 'Glade Moss Shard', qty: 0, kind: 'material', power: 1, rarity: 'uncommon', icon: 'relic', desc: 'Refining material for forest gear.' },
  sunlit_relic: { id: 'sunlit_relic', name: 'Sunlit Relic', qty: 0, kind: 'material', power: 1, rarity: 'rare', icon: 'relic', desc: 'Ancient glade token. High trade value.' },
  ashen_ember: { id: 'ashen_ember', name: 'Ashen Ember', qty: 0, kind: 'material', power: 1, rarity: 'rare', icon: 'relic', desc: 'Cinder core forged in the Citadel.' },
};

const imp = {
  name: 'Cinder Imp', sprite: 'enemy_imp', hp: 1900, def: .13, res: .10, rate: .77,
  weak: ['Ice'], resist: ['Fire'], loot: 1, ai: ['Claw Swipe', 'Cinder Flame'],
};
const cinder_hound = {
  name: 'Cinder Hellhound', level: 'Lv. 6', sprite: 'enemy_cinder_hound', hp: 2550, def: .18, res: .14, rate: .92,
  weak: ['Ice'], resist: ['Fire'], loot: 2, ai: ['Magma Fang', 'Cinder Lunge'],
};
const gloom_mimic = {
  name: 'Reliquary Mimic', level: 'Lv. 7', sprite: 'enemy_gloom_mimic', hp: 3100, def: .26, res: .22, rate: .78,
  weak: ['Light', 'Lightning'], resist: ['Dark'], loot: 3, ai: ['Reliquary Chomp', 'Cursed Lash'],
};
const ashen_wraith = {
  name: 'Ashen Bell-Wraith', level: 'Lv. 8', sprite: 'enemy_ashen_wraith', hp: 2900, def: .15, res: .34, rate: .84,
  weak: ['Light', 'Fire'], resist: ['Dark'], loot: 3, ai: ['Soul Toll', 'Lantern Wisp'],
};
const pyre_gargoyle = {
  name: 'Pyre Gargoyle', level: 'Lv. 8', sprite: 'enemy_pyre_gargoyle', hp: 3350, def: .34, res: .22, rate: .86,
  weak: ['Ice', 'Lightning'], resist: ['Fire'], loot: 3, ai: ['Basalt Rend', 'Censer Pyre'],
};
const barrow_executioner = {
  name: 'Barrow Executioner', level: 'Lv. 8', sprite: 'enemy_barrow_executioner', hp: 3500, def: .32, res: .18, rate: .80,
  weak: ['Light', 'Ice'], resist: ['Dark', 'Fire'], loot: 3, ai: ['Twin Halberd', 'Executioner Slam'],
};
const sentinel = {
  name: 'Iron Sentinel', sprite: 'enemy_sentinel', hp: 3600, def: .43, res: .14, rate: .68,
  weak: ['Lightning'], resist: [], loot: 2, ai: ['Iron Cleave', 'Shield Bash'],
};
const boss = {
  name: 'Ignis Rex, the Ashen Overlord', sprite: 'boss_ignis_wyrm', hp: 14500,
  def: .24, res: .18, rate: .91, weak: ['Ice'], resist: ['Fire'], loot: 5, boss: true,
  ultimate: 'Pyre Cleave',
  ai: ['Ashen Cleave', 'Citadel Flame', 'Ashen Cleave'],
};

const meadow_hornet = {
  name: 'Meadow Hornet', level: 'Lv. 1', sprite: 'enemy_meadow_hornet', hp: 1150, def: .08, res: .08, rate: .78,
  weak: ['Fire', 'Ice'], resist: [], loot: 1, ai: ['Stinger Dart', 'Pollen Buzz'],
};
const woodland_badger = {
  name: 'Woodland Badger', level: 'Lv. 2', sprite: 'enemy_woodland_badger', hp: 1450, def: .34, res: .12, rate: .72,
  weak: ['Fire', 'Ice'], resist: [], loot: 1, ai: ['Badger Swipe', 'Bristle Guard'],
};
const spore_toad = {
  name: 'Spore Toad', level: 'Lv. 3', sprite: 'enemy_spore_toad', hp: 1650, def: .14, res: .18, rate: .74,
  weak: ['Ice', 'Fire'], resist: [], loot: 1, ai: ['Tongue Lash', 'Spore Puff'],
};
const canopy_hawk = {
  name: 'Canopy Hawk', level: 'Lv. 4', sprite: 'enemy_canopy_hawk', hp: 1700, def: .10, res: .12, rate: .96,
  weak: ['Ice', 'Lightning'], resist: [], loot: 1, ai: ['Talon Swoop', 'Hunting Screech'],
};
const lantern_firefly = {
  name: 'Lantern Firefly', level: 'Lv. 5', sprite: 'enemy_lantern_firefly', hp: 1800, def: .10, res: .24, rate: .90,
  weak: ['Ice', 'Wind'], resist: ['Fire'], loot: 2, ai: ['Lantern Flash', 'Sunburst Spark'],
};
const briarhorn_moose = {
  name: 'Briarhorn Moose', level: 'Lv. 6', sprite: 'enemy_briarhorn_moose', hp: 2500, def: .18, res: .14, rate: .92,
  weak: ['Fire', 'Ice'], resist: [], loot: 2, ai: ['Antler Gore', 'Grove Bellow'],
};
const leaf_mantis = {
  name: 'Leaf Mantis', level: 'Lv. 7', sprite: 'enemy_leaf_mantis', hp: 2450, def: .15, res: .14, rate: .98,
  weak: ['Fire', 'Ice'], resist: [], loot: 2, ai: ['Leaf Scythe', 'Gale Slash'],
};
const elder_rootling = {
  name: 'Elder Rootling', level: 'Lv. 7', sprite: 'enemy_elder_rootling', hp: 2950, def: .24, res: .18, rate: .72,
  weak: ['Fire', 'Ice'], resist: [], loot: 2, ai: ['Root Slam', 'Toadstool Mist'],
};
const stoneback_tortoise = {
  name: 'Stoneback Tortoise', level: 'Lv. 8', sprite: 'enemy_stoneback_tortoise', hp: 3400, def: .48, res: .18, rate: .62,
  weak: ['Lightning', 'Ice'], resist: [], loot: 3, ai: ['Boulder Charge', 'Shell Fortress'],
};
const thorn_treant = {
  name: 'Thorn Treant', level: 'Lv. 9', sprite: 'enemy_thorn_treant', hp: 3600, def: .22, res: .16, rate: .76,
  weak: ['Fire', 'Ice'], resist: [], loot: 3, ai: ['Thorn Rend', 'Bramble Barrage'],
};
const creeping_root = {
  name: 'Creeping Root', level: 'Lv. 9', sprite: 'enemy_creeping_root', hp: 3450, def: .18, res: .20, rate: .82,
  weak: ['Fire', 'Ice'], resist: [], loot: 3, ai: ['Maw Chomp', 'Vine Snare'],
};
const moss_golem = {
  name: 'Moss Golem, Glade Guardian', level: 'Lv. 10', sprite: 'enemy_moss_golem', hp: 13200,
  def: .32, res: .20, rate: .85, weak: ['Ice', 'Lightning'], resist: [], loot: 6, boss: true,
  ultimate: 'Earthsplitter',
  ai: ['Granite Crush', 'Runic Tremor', 'Granite Crush'],
};
const bog_leech = {
  name: 'Bog Leech', level: 'Lv. 11', sprite: 'enemy_bog_leech', hp: 3800, def: .14, res: .18, rate: .86,
  weak: ['Fire', 'Lightning'], resist: ['Water'], loot: 3, ai: ['Blood Siphon', 'Mire Spit'],
};
const will_o_wisp = {
  name: "Will-o'-Wisp", level: 'Lv. 11', sprite: 'enemy_will_o_wisp', hp: 3500, def: .12, res: .32, rate: .96,
  weak: ['Light', 'Wind'], resist: ['Dark'], loot: 3, ai: ['Marsh Spark', 'Phantom Chill'],
};
const mire_toadstool = {
  name: 'Mire Toadstool', level: 'Lv. 13', sprite: 'enemy_mire_toadstool', hp: 4200, def: .18, res: .24, rate: .78,
  weak: ['Fire', 'Ice'], resist: ['Earth'], loot: 3, ai: ['Cap Slam', 'Blight Spore'],
};
const fen_stalker = {
  name: 'Fen Stalker', level: 'Lv. 14', sprite: 'enemy_fen_stalker', hp: 4600, def: .20, res: .16, rate: .98,
  weak: ['Fire', 'Light'], resist: [], loot: 4, ai: ['Reed Rend', 'Bog Pounce'],
};
const drowned_acolyte = {
  name: 'Drowned Acolyte', level: 'Lv. 15', sprite: 'enemy_drowned_acolyte', hp: 4900, def: .20, res: .34, rate: .84,
  weak: ['Lightning', 'Light'], resist: ['Water', 'Dark'], loot: 4, ai: ['Censer Lash', 'Sunken Chant'],
};
const mire_crab = {
  name: 'Mire Crab', level: 'Lv. 16', sprite: 'enemy_mire_crab', hp: 5600, def: .44, res: .20, rate: .68,
  weak: ['Lightning', 'Ice'], resist: ['Water'], loot: 4, ai: ['Pincer Crush', 'Brine Spray'],
};
const plague_heron = {
  name: 'Plague Heron', level: 'Lv. 17', sprite: 'enemy_plague_heron', hp: 5400, def: .22, res: .24, rate: .94,
  weak: ['Fire', 'Wind'], resist: ['Dark'], loot: 4, ai: ['Beak Skewer', 'Miasma Gust'],
};
const bogbone_archer = {
  name: 'Bogbone Archer', level: 'Lv. 14', classification: 'Undead', sprite: 'enemy_bogbone_archer',
  hp: 4450, def: .18, res: .20, rate: .96, weak: ['Fire', 'Light'], resist: ['Dark'], loot: 4,
  ai: ['Mire Shot', 'Bog Hex Volley'],
};
const mirebone_raider = {
  name: 'Mirebone Raider', level: 'Lv. 16', classification: 'Undead', sprite: 'enemy_mirebone_raider',
  hp: 5350, def: .34, res: .18, rate: .84, weak: ['Fire', 'Light'], resist: ['Dark'], loot: 4,
  ai: ['Bog Cleave', 'Shield Bash & Rip'],
};
const rotting_knight = {
  name: 'Rotting Knight', level: 'Lv. 18', sprite: 'enemy_rotting_knight', hp: 6400, def: .38, res: .22, rate: .76,
  weak: ['Fire', 'Light'], resist: ['Dark'], loot: 5, ai: ['Rust Cleave', 'Dread Bastion'],
};
const crystal_mite = {
  name: 'Crystal Mite', level: 'Lv. 21', sprite: 'enemy_crystal_mite', hp: 6600, def: .30, res: .24, rate: .90,
  weak: ['Lightning', 'Earth'], resist: ['Ice'], loot: 4, ai: ['Crystal Bite', 'Shard Scatter'],
};
const cave_wisp = {
  name: 'Lantern Geode', level: 'Lv. 21', sprite: 'enemy_cave_wisp', hp: 6200, def: .18, res: .38, rate: .95,
  weak: ['Dark', 'Earth'], resist: ['Light', 'Lightning'], loot: 4, ai: ['Geode Flare', 'Echo Pulse'],
};
const shale_crawler = {
  name: 'Shale Crawler', level: 'Lv. 22', sprite: 'enemy_shale_crawler', hp: 7200, def: .42, res: .20, rate: .74,
  weak: ['Water', 'Ice'], resist: ['Earth'], loot: 4, ai: ['Mandible Snap', 'Slate Tremor'],
};
const obsidian_bat = {
  name: 'Obsidian Drake-Bat', level: 'Lv. 23', sprite: 'enemy_obsidian_bat', hp: 6900, def: .22, res: .26, rate: 1.02,
  weak: ['Ice', 'Light'], resist: ['Fire'], loot: 5, ai: ['Obsidian Swoop', 'Ember Screech'],
};
const mine_kobold = {
  name: 'Delver Gremlin', level: 'Lv. 24', sprite: 'enemy_mine_kobold', hp: 7400, def: .26, res: .22, rate: .92,
  weak: ['Water', 'Ice'], resist: ['Fire'], loot: 5, ai: ['Pickaxe Swing', 'Blasting Spark'],
};
const quartz_spider = {
  name: 'Quartz Weaver', level: 'Lv. 25', sprite: 'enemy_quartz_spider', hp: 7800, def: .28, res: .30, rate: .96,
  weak: ['Fire', 'Earth'], resist: ['Ice'], loot: 5, ai: ['Quartz Fang', 'Prism Snare'],
};
const fossil_ammonite = {
  name: 'Pyrite Ammonite', level: 'Lv. 27', sprite: 'enemy_fossil_ammonite', hp: 8800, def: .48, res: .28, rate: .68,
  weak: ['Lightning', 'Water'], resist: ['Earth'], loot: 5, ai: ['Spiral Ram', 'Gilded Quake'],
};
const deep_gargoyle = {
  name: 'Cavern Gargoyle', level: 'Lv. 28', sprite: 'enemy_deep_gargoyle', hp: 9200, def: .40, res: .30, rate: .86,
  weak: ['Light', 'Water'], resist: ['Dark', 'Earth'], loot: 6, ai: ['Granite Claw', 'Abyssal Gaze'],
};
const crystal_knight = {
  name: 'Amethyst Warden', level: 'Lv. 29', sprite: 'enemy_crystal_knight', hp: 10200, def: .44, res: .32, rate: .82,
  weak: ['Dark', 'Earth'], resist: ['Light', 'Ice'], loot: 6, ai: ['Amethyst Halberd', 'Prism Aegis'],
};
const runic_orrery = {
  name: 'Runic Orrery', level: 'Lv. 29', sprite: 'enemy_runic_orrery', hp: 9600, def: .30, res: .42, rate: .90,
  weak: ['Lightning', 'Dark'], resist: ['Light'], loot: 6, ai: ['Astral Beam', 'Runic Convergence'],
};
// Chaos Invasion enemy templates (Lv. 31–36)
const rift_skitterer = {
  name: 'Rift Skitterer', level: 'Lv. 31', classification: 'Chaos', color: '#d92b6b',
  sprite: 'enemy_rift_skitterer', hp: 10800, def: .28, res: .30, rate: 1.04,
  weak: ['Light', 'Lightning'], resist: ['Dark'], loot: 6, ai: ['Scythe Pincer', 'Prism Fracture'],
};
const phase_hound = {
  name: 'Phase Hound', level: 'Lv. 32', classification: 'Chaos', color: '#d92b6b',
  sprite: 'enemy_phase_hound', hp: 11400, def: .26, res: .28, rate: 1.08,
  weak: ['Light', 'Ice'], resist: ['Dark', 'Fire'], loot: 6, ai: ['Rift Mauling', 'Abyssal Howl'],
};
const fracture_zealot = {
  name: 'Fracture Zealot', level: 'Lv. 33', classification: 'Chaos', color: '#d92b6b',
  sprite: 'enemy_fracture_zealot', hp: 11800, def: .24, res: .44, rate: .94,
  weak: ['Light', 'Wind'], resist: ['Dark'], loot: 7, ai: ['Astrolabe Hex', 'Forbidden Verse'],
};
const null_husk = {
  name: 'Null Husk', level: 'Lv. 34', classification: 'Chaos', color: '#d92b6b',
  sprite: 'enemy_null_husk', hp: 13200, def: .42, res: .34, rate: .86,
  weak: ['Light', 'Fire'], resist: ['Dark', 'Ice'], loot: 7, ai: ['Severance Cleave', 'Void Singularity'],
};
const astral_watcher = {
  name: 'Astral Watcher', level: 'Lv. 35', classification: 'Chaos', color: '#d92b6b',
  sprite: 'enemy_astral_watcher', hp: 12600, def: .32, res: .48, rate: .96,
  weak: ['Earth', 'Lightning'], resist: ['Dark', 'Light'], loot: 7, ai: ['Ocular Rift', 'Seraphic Rupture'],
};
const chaos_ravager = {
  name: 'Chaos Ravager', level: 'Lv. 36', classification: 'Chaos', color: '#d92b6b',
  sprite: 'enemy_chaos_ravager', hp: 14400, def: .38, res: .32, rate: .98,
  weak: ['Light', 'Ice'], resist: ['Dark', 'Fire'], loot: 8, ai: ['Rift Rend', 'Cataclysm Slam'],
};
const rift_born_warden = {
  name: 'Rift-Born Warden', level: 'Lv. 38', classification: 'Chaos', color: '#d92b6b',
  sprite: 'enemy_rift_born_warden', hp: 18600, def: .46, res: .50, rate: .92,
  weak: ['Light', 'Lightning'], resist: ['Dark', 'Fire'], loot: 9, boss: true,
  ultimate: 'Rift Cataclysm',
  ai: ['Rift Guillotine', 'Void Impale', 'Rift Cataclysm'],
};
const rift_sovereign = {
  name: 'Rift Sovereign', level: 'Lv. 42', classification: 'Chaos', color: '#d92b6b',
  sprite: 'boss_rift_sovereign', hp: 34000, def: .50, res: .54, rate: .96,
  weak: ['Light', 'Lightning'], resist: ['Dark', 'Fire', 'Ice'], loot: 10, boss: true,
  ultimate: 'Sovereign Cataclysm',
  ai: ['Sovereign Severance', 'Imperial Rift Decree', 'Sovereign Cataclysm'],
};
// Darkstone Passage enemy templates (Lv. 11–18)
const tunnel_rat = {
  name: 'Tunnel Rat', level: 'Lv. 11', sprite: 'enemy_tunnel_rat', hp: 3700, def: .14, res: .16, rate: .94,
  weak: ['Fire', 'Ice'], resist: [], loot: 3, ai: ['Fang Lunge'],
};
const cave_goblin = {
  name: 'Cave Goblin', level: 'Lv. 13', sprite: 'enemy_cave_goblin', hp: 4300, def: .18, res: .18, rate: .92,
  weak: ['Ice', 'Light'], resist: ['Fire'], loot: 3, ai: ['Cleaver Rush', 'Torch Toss'],
};
const chasm_centipede = {
  name: 'Chasm Centipede', level: 'Lv. 15', sprite: 'enemy_chasm_centipede', hp: 4950, def: .32, res: .20, rate: .86,
  weak: ['Fire', 'Lightning'], resist: ['Earth'], loot: 4, ai: ['Venom Strike'],
};
const cave_lizard = {
  name: 'Cave Lizard', level: 'Lv. 16', sprite: 'enemy_cave_lizard', hp: 5600, def: .36, res: .22, rate: .82,
  weak: ['Ice', 'Water'], resist: ['Earth'], loot: 4, ai: ['Jaw Rend', 'Tail Whip'],
};
const cavern_basilisk = {
  name: 'Cavern Basilisk', level: 'Lv. 15', sprite: 'enemy_cavern_basilisk', hp: 14200, def: .34, res: .26, rate: .86,
  weak: ['Ice', 'Water'], resist: ['Fire', 'Earth'], loot: 6, boss: true, ultimate: 'Fire Breath',
  ai: ['Basilisk Fang', 'Crushing Maul', 'Basilisk Fang'],
};
const hollow_broodmother = {
  name: 'Hollow Broodmother', level: 'Lv. 10', region: 'Darkstone Passage',
  sprite: 'enemy_hollow_broodmother', hp: 11800, def: 0.28, res: 0.24, rate: 0.90,
  weak: ['Fire', 'Light'], resist: ['Dark', 'Earth'], loot: 6, boss: true,
  ultimate: 'Venom Brood Deluge',
  ai: ['Guillotine Cleave', 'Pounce Scissor', 'Venom Brood Deluge'],
};
const whispering_willow_hag = {
  name: 'Whispering Willow-Hag', level: 'Lv. 15', region: 'Mire of Whispers',
  sprite: 'enemy_whispering_willow_hag', hp: 16800, def: 0.28, res: 0.42, rate: 0.92,
  weak: ['Fire', 'Light'], resist: ['Dark', 'Water'], loot: 7, boss: true,
  ultimate: 'Choir of Drowned Lanterns',
  ai: ['Staff Toll', 'Fen Hex', 'Choir of Drowned Lanterns'],
};
const drowned_bell_keeper = {
  name: 'The Drowned Bell-Keeper', level: 'Lv. 16', region: 'Mire of Whispers',
  sprite: 'enemy_drowned_bell_keeper', hp: 18400, def: 0.44, res: 0.32, rate: 0.84,
  weak: ['Lightning', 'Light'], resist: ['Water', 'Dark'], loot: 7, boss: true,
  ultimate: 'Dirge of the Sunken Bell',
  ai: ['Drowned Halberd Cleave', 'Bell-Clapper Execution', 'Dirge of the Sunken Bell'],
};
const miremaw_bog_leviathan = {
  name: 'Miremaw, Bog Leviathan', level: 'Lv. 20', region: 'Mire of Whispers',
  sprite: 'enemy_miremaw_bog_leviathan', hp: 24500, def: 0.46, res: 0.30, rate: 0.86,
  weak: ['Ice', 'Lightning'], resist: ['Water', 'Earth'], loot: 8, boss: true,
  ultimate: 'Mirebreaker Deluge',
  ai: ['Apex Jaw Snap', 'Bog-Crusher Claw Slam', 'Mirebreaker Deluge'],
};
const shard_hulked_fiend = {
  name: 'Shard-Hulked Fiend', level: 'Lv. 30', region: 'Glimmerdeep Caverns',
  sprite: 'enemy_shard_hulked_fiend', hp: 26500, def: 0.44, res: 0.38, rate: 0.88,
  weak: ['Light', 'Earth'], resist: ['Dark', 'Ice'], loot: 8, boss: true,
  ultimate: 'Abyssal Shatter',
  ai: ['Shard Rend', 'Amethyst Pulverize', 'Abyssal Shatter'],
};
// Extra Quest: Bandit Trail enemy templates (Lv. 6–10)
const bandit_swordsman = {
  name: 'Sword Bandit', level: 'Lv. 6', sprite: 'enemy_bandit_swordsman', hp: 2250, def: .18, res: .12, rate: .94,
  weak: ['Fire', 'Lightning'], resist: [], loot: 2, ai: ['Brigand Slash', 'Twin Cutlass'],
};
const bandit_crossbowman = {
  name: 'Crossbow Bandit', level: 'Lv. 7', sprite: 'enemy_bandit_crossbowman', hp: 2050, def: .14, res: .16, rate: .98,
  weak: ['Ice', 'Wind'], resist: [], loot: 2, ai: ['Piercing Bolt', 'Ambush Signal'],
};
const bandit_captain = {
  name: 'Bandit Captain', level: 'Lv. 10', sprite: 'enemy_bandit_captain', hp: 11800, def: .28, res: .18, rate: .88,
  weak: ['Lightning', 'Ice'], resist: ['Dark'], loot: 5, boss: true, ultimate: 'Highway Raid',
  ai: ['Captain Cleave', 'Axe Smash', 'Captain Cleave'],
};

export let ENEMY_TEMPLATES = {
  imp, cinder_hound, gloom_mimic, ashen_wraith, pyre_gargoyle, sentinel, barrow_executioner, boss,
  meadow_hornet, woodland_badger, spore_toad, canopy_hawk, lantern_firefly,
  briarhorn_moose, leaf_mantis, elder_rootling, stoneback_tortoise,
  thorn_treant, creeping_root, moss_golem,
  bog_leech, will_o_wisp, mire_toadstool, fen_stalker,
  drowned_acolyte, mire_crab, bogbone_archer, mirebone_raider, plague_heron, rotting_knight,
  crystal_mite, cave_wisp, shale_crawler, obsidian_bat,
  mine_kobold, quartz_spider, fossil_ammonite, deep_gargoyle,
  crystal_knight, runic_orrery, shard_hulked_fiend,
  rift_skitterer, phase_hound, fracture_zealot, null_husk, astral_watcher, chaos_ravager, rift_born_warden, rift_sovereign,
  tunnel_rat, cave_goblin, chasm_centipede, cave_lizard, cavern_basilisk, hollow_broodmother,
  whispering_willow_hag, drowned_bell_keeper, miremaw_bog_leviathan,
  bandit_swordsman, bandit_crossbowman, bandit_captain,
};

export let ZONES = {
  forest: {
    id: 'forest',
    title: 'Sunlit Glade',
    tag: 'Lv. 1–10',
    intro: 'Twelve woodland beasts across six sunlit trails. Stand fast against the Moss Golem.',
    bossName: 'Moss Golem',
    victoryTitle: 'Glade secured',
    victorySummary: 'The Moss Golem slumbers once more.',
    defeatSummary: 'The Sunlit Glade endures. Regroup and try again.',
    rounds: [
      { name: 'Dewy Meadow', stage: 'forest', enemies: [
        { template: 'meadow_hornet', x: 52, y: 244, wideX: 98, wideY: 162 },
        { template: 'woodland_badger', x: 102, y: 288, wideX: 172, wideY: 186 },
        { template: 'spore_toad', x: 56, y: 342, wideX: 112, wideY: 214 },
      ] },
      { name: 'Canopy Trail', stage: 'forest', enemies: [
        { template: 'canopy_hawk', x: 62, y: 256, wideX: 112, wideY: 168 },
        { template: 'lantern_firefly', x: 96, y: 318, wideX: 176, wideY: 204 },
      ] },
      { name: 'Bramble Clearing', stage: 'forest', enemies: [
        { template: 'briarhorn_moose', x: 64, y: 258, wideX: 112, wideY: 174 },
        { template: 'leaf_mantis', x: 94, y: 332, wideX: 178, wideY: 208 },
      ] },
      { name: 'Ancient Hollow', stage: 'forest', enemies: [
        { template: 'elder_rootling', x: 60, y: 262, wideX: 108, wideY: 174 },
        { template: 'stoneback_tortoise', x: 92, y: 336, wideX: 176, wideY: 210 },
      ] },
      { name: 'Briar Depths', stage: 'forest', enemies: [
        { template: 'thorn_treant', x: 60, y: 264, wideX: 106, wideY: 176 },
        { template: 'creeping_root', x: 94, y: 344, wideX: 178, wideY: 212 },
      ] },
      { name: 'Moss Golem', stage: 'ruins', enemies: [
        { template: 'moss_golem', x: 76, y: 320, wideX: 136, wideY: 210 },
      ] },
    ],
  },
  citadel: {
    id: 'citadel',
    title: 'Citadel of Ash',
    tag: 'Original',
    intro: 'Four heroes. Four gates. One last stand against Ignis Rex.',
    bossName: 'Ignis Rex',
    victoryTitle: 'Citadel secured',
    victorySummary: 'Ignis Rex has fallen.',
    defeatSummary: 'The Citadel still stands. Try the battle again.',
    rounds: [
      { name: 'Cinder Gate', stage: 'bridge', enemies: [
        { template: 'cinder_hound', x: 66, y: 248, wideX: 112, wideY: 176 },
        { template: 'imp', x: 90, y: 314, wideX: 172, wideY: 204 },
      ] },
      { name: 'Reliquary Cloister', stage: 'bridge', enemies: [
        { template: 'ashen_wraith', x: 64, y: 256, wideX: 108, wideY: 184 },
        { template: 'gloom_mimic', x: 92, y: 324, wideX: 176, wideY: 208 },
      ] },
      { name: 'Iron Rampart', stage: 'bridge', enemies: [
        { template: 'sentinel', x: 58, y: 248, wideX: 104, wideY: 164 },
        { template: 'pyre_gargoyle', x: 98, y: 292, wideX: 176, wideY: 190 },
        { template: 'barrow_executioner', x: 56, y: 342, wideX: 110, wideY: 216 },
      ] },
      { name: 'Ignis Rex', stage: 'sanctum', enemies: [
        { template: 'boss', x: 76, y: 312, wideX: 136, wideY: 208 },
      ] },
    ],
  },
  mire: {
    id: 'mire',
    title: 'Mire of Whispers',
    tag: 'Lv. 11–18',
    intro: 'Ten marsh horrors lurking beneath drowned lanterns and misted reeds.',
    bossName: 'Whispering Willow-Hag',
    victoryTitle: 'Mire cleared',
    victorySummary: 'The drowned marsh falls silent.',
    defeatSummary: 'The Mire of Whispers claims the trail. Regroup and press on.',
    rounds: [
      { name: 'Sunken Boardwalk', stage: 'mire', enemies: [
        { template: 'bog_leech', x: 56, y: 252, wideX: 106, wideY: 170 },
        { template: 'will_o_wisp', x: 96, y: 316, wideX: 176, wideY: 202 },
      ] },
      { name: 'Spore Fen', stage: 'mire', enemies: [
        { template: 'mire_toadstool', x: 58, y: 258, wideX: 108, wideY: 174 },
        { template: 'fen_stalker', x: 94, y: 326, wideX: 176, wideY: 206 },
      ] },
      { name: 'Drowned Cloister', stage: 'mire', enemies: [
        { template: 'drowned_acolyte', x: 60, y: 260, wideX: 110, wideY: 176 },
        { template: 'mire_crab', x: 96, y: 334, wideX: 178, wideY: 210 },
      ] },
      { name: 'Sunken Ossuary', stage: 'mire', enemies: [
        { template: 'bogbone_archer', x: 58, y: 256, wideX: 108, wideY: 174 },
        { template: 'mirebone_raider', x: 96, y: 328, wideX: 178, wideY: 208 },
      ] },
      { name: 'Gallows Causeway', stage: 'mire', enemies: [
        { template: 'plague_heron', x: 60, y: 258, wideX: 110, wideY: 176 },
        { template: 'rotting_knight', x: 96, y: 332, wideX: 178, wideY: 210 },
      ] },
      { name: 'Whispering Willow', stage: 'mire', enemies: [
        { template: 'whispering_willow_hag', x: 76, y: 314, wideX: 136, wideY: 208 },
      ] },
    ],
  },
  caverns: {
    id: 'caverns',
    title: 'Glimmerdeep Caverns',
    tag: 'Lv. 21–30',
    intro: 'Subterranean terrors guarding luminous geodes, amethyst vaults, and the Shard-Hulked Fiend.',
    bossName: 'Shard-Hulked Fiend',
    victoryTitle: 'Caverns conquered',
    victorySummary: 'The Shard-Hulked Fiend shatters and the crystal vaults echo with hard-won stillness.',
    defeatSummary: 'Glimmerdeep Caverns endure. Regroup and descend again.',
    rounds: [
      { name: 'Geode Threshold', stage: 'caverns', enemies: [
        { template: 'crystal_mite', x: 54, y: 248, wideX: 102, wideY: 168 },
        { template: 'cave_wisp', x: 98, y: 316, wideX: 176, wideY: 202 },
      ] },
      { name: 'Shale Gallery', stage: 'caverns', enemies: [
        { template: 'shale_crawler', x: 58, y: 256, wideX: 108, wideY: 174 },
        { template: 'obsidian_bat', x: 96, y: 324, wideX: 176, wideY: 204 },
      ] },
      { name: 'Delver Shaft', stage: 'caverns', enemies: [
        { template: 'mine_kobold', x: 60, y: 258, wideX: 110, wideY: 176 },
        { template: 'quartz_spider', x: 94, y: 330, wideX: 178, wideY: 208 },
      ] },
      { name: 'Pyrite Hollow', stage: 'caverns', enemies: [
        { template: 'fossil_ammonite', x: 60, y: 262, wideX: 108, wideY: 178 },
        { template: 'deep_gargoyle', x: 96, y: 332, wideX: 178, wideY: 210 },
      ] },
      { name: 'Amethyst Sanctum', stage: 'caverns', enemies: [
        { template: 'crystal_knight', x: 62, y: 262, wideX: 112, wideY: 178 },
        { template: 'runic_orrery', x: 96, y: 330, wideX: 180, wideY: 208 },
      ] },
      { name: 'Shard-Hulked Fiend', stage: 'caverns', enemies: [
        { template: 'shard_hulked_fiend', x: 76, y: 316, wideX: 138, wideY: 210 },
      ] },
    ],
  },
  invasion: {
    id: 'invasion',
    title: 'Rift Invasion',
    tag: 'Lv. 31–42',
    intro: 'Dimensional tears spill Chaos horrors across the Citadel bridgehead. Face the Rift Sovereign.',
    bossName: 'Rift Sovereign',
    victoryTitle: 'Rift contained',
    victorySummary: 'The Rift Sovereign falls and the dimensional incursion recoils into the void.',
    defeatSummary: 'The Rift Invasion overwhelms the vanguard. Regroup and push back.',
    rounds: [
      { name: 'Fracture Vanguard', stage: 'bridge', enemies: [
        { template: 'rift_skitterer', x: 56, y: 254, wideX: 106, wideY: 172 },
        { template: 'phase_hound', x: 96, y: 324, wideX: 176, wideY: 206 },
      ] },
      { name: 'Null Procession', stage: 'bridge', enemies: [
        { template: 'fracture_zealot', x: 58, y: 258, wideX: 108, wideY: 174 },
        { template: 'null_husk', x: 96, y: 328, wideX: 178, wideY: 208 },
      ] },
      { name: 'Abyssal Convergence', stage: 'bridge', enemies: [
        { template: 'astral_watcher', x: 58, y: 258, wideX: 108, wideY: 174 },
        { template: 'chaos_ravager', x: 96, y: 330, wideX: 178, wideY: 208 },
      ] },
      { name: 'Rift Bastion', stage: 'bridge', enemies: [
        { template: 'rift_born_warden', x: 76, y: 312, wideX: 136, wideY: 208 },
      ] },
      { name: 'Throne of the Rift', stage: 'sanctum', enemies: [
        { template: 'rift_sovereign', x: 60, y: 296, wideX: 96, wideY: 198 },
      ] },
    ],
  },
  passage: {
    id: 'passage',
    title: 'Darkstone Passage',
    tag: 'Lv. 11–18',
    intro: 'Subterranean horrors lurking in torchlit stone tunnels. Face the Hollow Broodmother and Cavern Basilisk.',
    bossName: 'Hollow Broodmother',
    victoryTitle: 'Passage cleared',
    victorySummary: 'The Hollow Broodmother and Cavern Basilisk fall silent.',
    defeatSummary: 'Darkstone Passage endures. Regroup and descend again.',
    rounds: [
      { name: 'Damp Threshold', stage: 'passage', enemies: [
        { template: 'tunnel_rat', x: 56, y: 254, wideX: 106, wideY: 172 },
        { template: 'cave_goblin', x: 96, y: 324, wideX: 176, wideY: 206 },
      ] },
      { name: 'Chasm Crawl', stage: 'passage', enemies: [
        { template: 'chasm_centipede', x: 58, y: 258, wideX: 108, wideY: 174 },
        { template: 'tunnel_rat', x: 96, y: 328, wideX: 176, wideY: 208 },
      ] },
      { name: 'Sunken Ledge', stage: 'passage', enemies: [
        { template: 'cave_lizard', x: 58, y: 258, wideX: 108, wideY: 174 },
        { template: 'cave_goblin', x: 96, y: 328, wideX: 178, wideY: 208 },
      ] },
      { name: 'Broodmother Nest', stage: 'caverns', enemies: [
        { template: 'hollow_broodmother', x: 76, y: 312, wideX: 136, wideY: 208 },
      ] },
      { name: 'Secret Lair: Basilisk Den', stage: 'passage', enemies: [
        { template: 'cavern_basilisk', x: 76, y: 312, wideX: 136, wideY: 208 },
      ] },
    ],
  },
  mire_depths: {
    id: 'mire_depths',
    title: 'Extra: Sunken Belfry & Mire Depths',
    tag: 'Lv. 16–20',
    intro: 'Descend into the flooded belfry and bog abyss to challenge The Drowned Bell-Keeper and Miremaw.',
    bossName: 'Miremaw, Bog Leviathan',
    victoryTitle: 'Mire Depths conquered',
    victorySummary: 'The Sunken Belfry falls silent and Miremaw sinks beneath the bog.',
    defeatSummary: 'The Mire Depths claim the expedition. Regroup and descend again.',
    rounds: [
      { name: 'Sunken Belfry', stage: 'mire', enemies: [
        { template: 'drowned_bell_keeper', x: 76, y: 314, wideX: 136, wideY: 208 },
      ] },
      { name: 'Secret Lair: Miremaw', stage: 'mire', enemies: [
        { template: 'miremaw_bog_leviathan', x: 82, y: 318, wideX: 142, wideY: 210 },
      ] },
    ],
  },
  bandit_trail: {
    id: 'bandit_trail',
    title: 'Extra Quest: Bandit Trail',
    tag: 'Lv. 6–10',
    intro: 'Track down the forest highwaymen and corner the Bandit Captain on the sunlit trail.',
    bossName: 'Bandit Captain',
    victoryTitle: 'Bandit camp cleared',
    victorySummary: 'The Bandit Captain and his highwaymen have been routed.',
    defeatSummary: 'The bandits still hold the forest trail. Regroup and strike back.',
    rounds: [
      { name: 'Roadside Ambush', stage: 'forest', enemies: [
        { template: 'bandit_swordsman', x: 62, y: 262, wideX: 112, wideY: 174 },
        { template: 'bandit_crossbowman', x: 96, y: 328, wideX: 176, wideY: 206 },
      ] },
      { name: 'Tollgate Skirmish', stage: 'forest', enemies: [
        { template: 'bandit_swordsman', x: 56, y: 248, wideX: 104, wideY: 164 },
        { template: 'bandit_swordsman', x: 98, y: 294, wideX: 174, wideY: 192 },
        { template: 'bandit_crossbowman', x: 58, y: 344, wideX: 112, wideY: 216 },
      ] },
      { name: 'Bandit Captain', stage: 'forest', enemies: [
        { template: 'bandit_crossbowman', x: 56, y: 248, wideX: 98, wideY: 164 },
        { template: 'bandit_captain', x: 84, y: 312, wideX: 152, wideY: 204 },
        { template: 'bandit_swordsman', x: 58, y: 350, wideX: 108, wideY: 222 },
      ] },
    ],
  },
};

export let activeZoneId = 'forest';
let roundSpecs = structuredClone(ZONES.forest.rounds);

export let ROUNDS;

export let ENEMY_MOVES = {
  'Claw Swipe': {
    power: 390, cast: 0.70, clip: 'claw_swipe', clipSpeed: 2, lunge: 'heavy',
    effect: 'sword-slash', sound: 'slash',
  },
  'Cinder Flame': {
    power: 490, magic: true, cast: 1.04, clip: 'cinder_flame', lunge: 'none',
    effect: 'flame-pillar', sound: 'fire',
  },
  'Magma Fang': {
    power: 540, cast: 0.78, clip: 'magma_fang', clipSpeed: 2, lunge: 'double',
    waveTimes: [0.24, 0.56], waveWeights: [0.45, 0.55],
    effect: 'double-slash', sound: 'slash',
  },
  'Cinder Lunge': {
    power: 620, magic: true, cast: 0.96, clip: 'cinder_lunge', clipSpeed: 2, lunge: 'heavy',
    effect: 'ember-snap', sound: 'fire',
  },
  'Reliquary Chomp': {
    power: 660, cast: 0.98, clip: 'reliquary_chomp', clipSpeed: 2, lunge: 'heavy',
    effect: 'double-slash', sound: 'slash',
  },
  'Cursed Lash': {
    power: 610, magic: true, cast: 0.88, clip: 'cursed_lash', clipSpeed: 2, lunge: 'none',
    waveTimes: [0.28, 0.62], waveWeights: [0.46, 0.54],
    effect: 'umbral-rend', sound: 'dark',
  },
  'Soul Toll': {
    power: 680, magic: true, cast: 1.10, clip: 'soul_toll', lunge: 'heavy',
    effect: 'shadow-needle', sound: 'dark',
  },
  'Lantern Wisp': {
    power: 640, magic: true, cast: 1.05, clip: 'lantern_cast', lunge: 'none',
    effect: 'frost-nova', sound: 'ice',
  },
  'Basalt Rend': {
    power: 690, cast: 0.76, clip: 'basalt_rend', clipSpeed: 2, lunge: 'double',
    waveTimes: [0.24, 0.56], waveWeights: [0.46, 0.54],
    effect: 'double-slash', sound: 'slash',
  },
  'Censer Pyre': {
    power: 650, magic: true, cast: 1.12, clip: 'censer_pyre', lunge: 'none',
    effect: 'blaze-burst', sound: 'fire',
  },
  'Iron Cleave': {
    power: 660, cast: 1.05, clip: 'heavy_cleave', lunge: 'heavy',
    effect: 'sword-slash', sound: 'heavy',
  },
  'Shield Bash': {
    power: 570, cast: 0.85, clip: 'shield_bash', lunge: 'heavy',
    effect: 'double-slash', sound: 'heavy',
  },
  'Executioner Slam': {
    power: 740, cast: 1.15, clip: 'heavy_slam', lunge: 'heavy',
    effect: 'sword-slash', sound: 'heavy',
  },
  'Twin Halberd': {
    power: 680, cast: 0.72, clip: 'double_strike', lunge: 'double',
    waveTimes: [0.22, 0.56], waveWeights: [0.45, 0.55],
    effect: 'double-slash', sound: 'slash',
  },
  'Ashen Cleave': {
    power: 1020, cast: 0.90, clip: 'ashen_cleave', clipSpeed: 2, lunge: 'double',
    waveTimes: [0.28, 0.66], waveWeights: [0.44, 0.56],
    effect: 'double-slash', sound: 'slash',
  },
  'Citadel Flame': {
    power: 1110, magic: true, cast: 1.15, clip: 'citadel_flame', lunge: 'none',
    effect: 'flame-pillar', sound: 'fire',
  },
  'Inferno Breath': { power: 1420, magic: true, party: true, effect: 'meteor', sound: 'fire' },
  'Pyre Cleave': {
    power: 1420, magic: true, party: true, cast: 1.25, clip: 'pyre_cleave', clipSpeed: 2, lunge: 'pyre_cleave',
    effect: 'pyre-cleave-fx', effectDelay: 0.625,
    waveTimes: [1.42, 1.85, 2.38], waveWeights: [0.26, 0.30, 0.44],
    hitFx: ['hit-pyre-1', 'hit-pyre-2', 'hit-pyre-3'],
    shakes: [[1.25, 2.4], [1.42, 3.2], [1.85, 2.8], [2.38, 4.6]],
    sound: 'fire',
  },
  'Stinger Dart': { power: 240, cast: 0.62, clip: 'stinger_dart', clipSpeed: 2, lunge: 'heavy', hit: 0.42, effect: 'sword-slash', sound: 'slash' },
  'Pollen Buzz': { power: 260, magic: true, cast: 0.62, clip: 'stinger_dart', clipSpeed: 2, lunge: 'none', hit: 0.42, effect: 'gale-slice', sound: 'wind' },
  'Badger Swipe': { power: 310, cast: 0.82, clip: 'badger_swipe', clipSpeed: 2, lunge: 'heavy', effect: 'sword-slash', sound: 'slash', hit: 0.49 },
  'Bristle Guard': { kind: 'guard', target: 'self', status: 'aegis', duration: 14, cast: 0.96, clip: 'bristle_guard', clipSpeed: 2, lunge: 'none', effect: 'guard-block', sound: 'block', hit: 0.48 },
  'Tongue Lash': { power: 340, cast: 0.68, clip: 'tongue_lash', clipSpeed: 2, lunge: 'heavy', effect: 'sword-slash', sound: 'slash' },
  'Spore Puff': { power: 380, magic: true, cast: 0.68, clip: 'tongue_lash', clipSpeed: 2, lunge: 'none', effect: 'thunderclap', sound: 'thunder' },
  'Talon Swoop': { power: 380, cast: 0.78, clip: 'talon_swoop', clipSpeed: 2, lunge: 'heavy', hit: 0.49, effect: 'double-slash', sound: 'slash' },
  'Hunting Screech': { power: 150, magic: true, status: 'armorBreak', duration: 14, cast: 1.04, clip: 'hunting_screech', clipSpeed: 2, lunge: 'none', hit: 0.52, effect: 'thunderclap', sound: 'wind' },
  'Lantern Flash': { power: 430, magic: true, status: 'armorBreak', duration: 12, cast: 0.86, clip: 'lantern_flash', clipSpeed: 2, lunge: 'none', hit: 0.52, effect: 'flame-pillar', sound: 'fire' },
  'Sunburst Spark': { kind: 'buff', target: 'party', status: 'haste', duration: 14, cast: 1.06, clip: 'sunburst_buff', clipSpeed: 2, lunge: 'none', hit: 0.50, effect: 'heal-aoe', sound: 'buff' },
  'Antler Gore': { power: 560, cast: 1.34, clip: 'antler_gore', clipSpeed: 2, lunge: 'heavy', hit: 0.56, effect: 'double-slash', sound: 'heavy' },
  'Grove Bellow': { kind: 'buff', target: 'party', status: 'aegis', duration: 16, cast: 1.22, clip: 'grove_bellow', clipSpeed: 2, lunge: 'none', hit: 0.52, effect: 'heal-aoe', sound: 'buff' },
  'Leaf Scythe': { power: 550, cast: 0.72, clip: 'leaf_scythe', clipSpeed: 2, lunge: 'double', waveTimes: [0.22, 0.52], waveWeights: [0.46, 0.54], effect: 'double-slash', sound: 'slash' },
  'Gale Slash': { power: 590, cast: 0.96, clip: 'gale_slash', lunge: 'heavy', effect: 'sword-slash', sound: 'wind' },
  'Root Slam': { power: 610, cast: 0.88, clip: 'root_slam', clipSpeed: 2, lunge: 'heavy', effect: 'sword-slash', sound: 'heavy' },
  'Toadstool Mist': { power: 640, magic: true, cast: 0.88, clip: 'root_slam', clipSpeed: 2, lunge: 'none', effect: 'frost-nova', sound: 'ice' },
  'Boulder Charge': { power: 680, cast: 1.38, clip: 'boulder_charge', clipSpeed: 2, lunge: 'heavy', hit: 0.565, effect: 'double-slash', sound: 'heavy' },
  'Shell Fortress': { kind: 'guard', target: 'self', status: 'aegis', duration: 18, cast: 1.12, clip: 'shell_fortress', clipSpeed: 2, lunge: 'none', effect: 'guard-block', sound: 'block', hit: 0.5 },
  'Thorn Rend': { power: 760, cast: 1.18, clip: 'thorn_rend', clipSpeed: 2, lunge: 'double', waveTimes: [0.24, 0.44, 0.84], waveWeights: [0.25, 0.25, 0.5], effect: 'double-slash', sound: 'slash' },
  'Bramble Barrage': { power: 790, magic: true, cast: 0.96, clip: 'bramble_barrage', clipSpeed: 2, lunge: 'none', effect: 'flame-pillar', sound: 'slash' },
  'Maw Chomp': { power: 780, cast: 0.94, clip: 'maw_chomp', clipSpeed: 2, lunge: 'heavy', effect: 'double-slash', sound: 'slash' },
  'Vine Snare': { power: 220, magic: true, status: 'armorBreak', duration: 16, cast: 1.08, clip: 'vine_snare', clipSpeed: 2, lunge: 'none', effect: 'shadow-needle', sound: 'dark', hit: 0.56 },
  'Granite Crush': { power: 940, effect: 'double-slash', sound: 'heavy' },
  'Runic Tremor': { power: 990, magic: true, effect: 'thunderclap', sound: 'earth' },
  'Earthsplitter': {
    power: 1320, magic: true, party: true, effect: 'earthsplitter', sound: 'earth',
    clip: 'special', effectDelay: 0.42,
    waveTimes: [2.29, 2.99, 3.59, 3.79],
    waveWeights: [.18, .22, .24, .36],
    hitFx: ['hit-earth-1', 'hit-earth-2', 'hit-earth-3'],
    shakes: [[.88, 3.6], [2.29, 2.2], [2.99, 2.8], [3.59, 3.4], [3.79, 5.2]],
  },
  // Mire of Whispers enemy moves
  'Blood Siphon': {
    power: 720, cast: 0.86, clip: 'blood_siphon', clipSpeed: 2, lunge: 'heavy',
    effect: 'umbral-rend', sound: 'dark',
  },
  'Mire Spit': {
    power: 680, magic: true, cast: 0.86, clip: 'blood_siphon', clipSpeed: 2, lunge: 'none',
    effect: 'frost-nova', sound: 'ice',
  },
  'Marsh Spark': {
    power: 710, magic: true, cast: 0.84, clip: 'marsh_spark', clipSpeed: 2, lunge: 'none',
    effect: 'spark-jolt', sound: 'thunder',
  },
  'Phantom Chill': {
    power: 750, magic: true, cast: 0.84, clip: 'marsh_spark', clipSpeed: 2, lunge: 'none',
    effect: 'shadow-needle', sound: 'dark',
  },
  'Cap Slam': { power: 780, cast: 0.98, clip: 'cap_slam', lunge: 'heavy', effect: 'blunt-strike', sound: 'heavy' },
  'Blight Spore': { power: 820, magic: true, cast: 1.12, clip: 'blight_spore', lunge: 'none', effect: 'umbral-rend', sound: 'dark' },
  'Reed Rend': {
    power: 860, cast: 0.74, clip: 'reed_rend', clipSpeed: 2, lunge: 'double',
    waveTimes: [0.23, 0.53], waveWeights: [0.44, 0.56],
    effect: 'double-slash', sound: 'slash',
  },
  'Bog Pounce': {
    power: 890, cast: 0.96, clip: 'bog_pounce', clipSpeed: 2, lunge: 'heavy',
    effect: 'sword-slash', sound: 'slash',
  },
  'Censer Lash': {
    power: 870, cast: 0.92, clip: 'censer_lash', lunge: 'heavy',
    effect: 'staff-hit', sound: 'slash',
  },
  'Sunken Chant': {
    power: 920, magic: true, cast: 1.15, clip: 'sunken_chant', lunge: 'none',
    effect: 'tidal-surge', sound: 'ice',
  },
  'Pincer Crush': {
    power: 950, cast: 0.84, clip: 'pincer_crush', clipSpeed: 2, lunge: 'double',
    waveTimes: [0.26, 0.6], waveWeights: [0.46, 0.54],
    effect: 'double-slash', sound: 'slash',
  },
  'Brine Spray': {
    power: 910, magic: true, cast: 0.94, clip: 'brine_spray', clipSpeed: 2, lunge: 'none',
    effect: 'frost-shard', sound: 'ice',
  },
  'Beak Skewer': { power: 970, cast: 0.78, clip: 'beak_skewer', clipSpeed: 2, lunge: 'double', waveTimes: [0.24, 0.56], waveWeights: [0.45, 0.55], effect: 'spear-pierce', sound: 'slash' },
  'Miasma Gust': { power: 940, magic: true, cast: 1.08, clip: 'miasma_gust', lunge: 'none', effect: 'tempest-cyclone', sound: 'wind' },
  'Rust Cleave': {
    power: 1050, cast: 0.78, clip: 'rust_cleave', clipSpeed: 2, lunge: 'double',
    waveTimes: [0.24, 0.58], waveWeights: [0.44, 0.56],
    effect: 'double-slash', sound: 'slash',
  },
  'Dread Bastion': {
    power: 980, magic: true, cast: 1.12, clip: 'dread_bastion', lunge: 'none',
    effect: 'umbral-rend', sound: 'dark',
  },
  'Mire Shot': {
    power: 840, cast: 0.90, clip: 'mire_shot', clipSpeed: 2, lunge: 'none',
    hitDelay: 0.46, effect: 'ck-bow-shot', hitFx: ['hit-bow-1', 'hit-bow-2'],
    shakes: [[0.46, 2.6]], sound: 'slash',
  },
  'Bog Hex Volley': {
    power: 890, magic: true, cast: 1.05, clip: 'bog_hex_volley', clipSpeed: 2, lunge: 'none',
    waveTimes: [0.48, 0.72], waveWeights: [0.44, 0.56], effect: 'shadow-needle-pierce',
    hitFx: ['hit-dark-1', 'hit-dark-2', 'hit-dark-3'], shakes: [[0.48, 2.2], [0.72, 3.2]], sound: 'dark',
  },
  'Bog Cleave': {
    power: 940, cast: 0.92, clip: 'bog_cleave', clipSpeed: 2, lunge: 'heavy',
    hitDelay: 0.46, effect: 'ck-axe-cleave', hitFx: ['hit-axe-1', 'hit-axe-2'],
    shakes: [[0.46, 3.6]], sound: 'heavy',
  },
  'Shield Bash & Rip': {
    power: 980, cast: 1.06, clip: 'mire_bash_rend', clipSpeed: 2, lunge: 'double',
    waveTimes: [0.36, 0.68], waveWeights: [0.42, 0.58], effect: 'ck-cross-rend',
    hitFx: ['hit-blunt-1', 'hit-sword-2'], shakes: [[0.36, 2.8], [0.68, 3.8]], sound: 'slash',
  },
  // Glimmerdeep Caverns enemy moves
  'Crystal Bite': {
    power: 1020, cast: 0.8, clip: 'crystal_bite', clipSpeed: 2, lunge: 'heavy',
    effect: 'knife-slice', sound: 'slash',
  },
  'Shard Scatter': {
    power: 1060, magic: true, cast: 0.8, clip: 'crystal_bite', clipSpeed: 2, lunge: 'none',
    effect: 'frost-shard', sound: 'ice',
  },
  'Geode Flare': {
    power: 1040, magic: true, cast: 0.86, clip: 'geode_flare', clipSpeed: 2, lunge: 'none',
    effect: 'glimmer-ray', sound: 'holy',
  },
  'Echo Pulse': {
    power: 1080, magic: true, cast: 0.86, clip: 'geode_flare', clipSpeed: 2, lunge: 'none',
    effect: 'volt-surge', sound: 'thunder',
  },
  'Mandible Snap': {
    power: 1120, cast: 0.84, clip: 'mandible_snap', clipSpeed: 2, lunge: 'heavy',
    effect: 'double-slash', sound: 'slash',
  },
  'Slate Tremor': {
    power: 1150, magic: true, cast: 0.84, clip: 'mandible_snap', clipSpeed: 2, lunge: 'none',
    effect: 'quake-pillar', sound: 'earth',
  },
  'Obsidian Swoop': { power: 1140, cast: 0.84, clip: 'obsidian_swoop', clipSpeed: 2, lunge: 'heavy', effect: 'gale-slice', sound: 'wind' },
  'Ember Screech': { power: 1180, magic: true, cast: 1.06, clip: 'ember_screech', lunge: 'none', effect: 'blaze-burst', sound: 'fire' },
  'Pickaxe Swing': { power: 1190, cast: 0.8, clip: 'pickaxe_swing', clipSpeed: 2, lunge: 'double', waveTimes: [0.25, 0.58], waveWeights: [0.44, 0.56], effect: 'blunt-strike', sound: 'heavy' },
  'Blasting Spark': { power: 1220, magic: true, cast: 1.04, clip: 'blasting_spark', lunge: 'none', effect: 'ember-snap', sound: 'fire' },
  'Quartz Fang': {
    power: 1230, cast: 0.76, clip: 'quartz_fang', clipSpeed: 2, lunge: 'double',
    waveTimes: [0.24, 0.54], waveWeights: [0.45, 0.55],
    effect: 'double-slash', sound: 'slash',
  },
  'Prism Snare': {
    power: 1260, magic: true, cast: 0.96, clip: 'prism_snare', clipSpeed: 2, lunge: 'none',
    effect: 'glacier-spike', sound: 'ice',
  },
  'Spiral Ram': {
    power: 1290, cast: 1, clip: 'spiral_ram', clipSpeed: 2, lunge: 'heavy',
    effect: 'stone-jab', sound: 'heavy',
  },
  'Gilded Quake': {
    power: 1320, magic: true, cast: 0.98, clip: 'gilded_quake', clipSpeed: 2, lunge: 'none',
    effect: 'quake-pillar', sound: 'earth',
  },
  'Granite Claw': {
    power: 1340, cast: 0.86, clip: 'granite_claw', clipSpeed: 2, lunge: 'double',
    waveTimes: [0.27, 0.62], waveWeights: [0.43, 0.57],
    effect: 'double-slash', sound: 'slash',
  },
  'Abyssal Gaze': {
    power: 1380, magic: true, cast: 1.16, clip: 'abyssal_gaze', lunge: 'none',
    effect: 'shadow-needle', sound: 'dark',
  },
  'Amethyst Halberd': {
    power: 1420, cast: 1.05, clip: 'amethyst_halberd', lunge: 'heavy',
    effect: 'spear-pierce', sound: 'slash',
  },
  'Prism Aegis': {
    power: 1400, magic: true, cast: 1.08, clip: 'prism_aegis', lunge: 'none',
    effect: 'radiant-lance', sound: 'holy',
  },
  'Astral Beam': {
    power: 1450, magic: true, cast: 0.95, clip: 'astral_beam', lunge: 'none',
    effect: 'glimmer-ray', sound: 'holy',
  },
  'Runic Convergence': {
    power: 1490, magic: true, cast: 1.05, clip: 'runic_convergence', clipSpeed: 2, lunge: 'none',
    waveTimes: [0.36, 0.78], waveWeights: [0.42, 0.58],
    effect: 'volt-surge', sound: 'thunder',
  },
  // Chaos Invasion enemy moves (240fps Dark/Void/Chaos VFX + randomized hitFx)
  'Scythe Pincer': {
    power: 1420, cast: 0.82, clip: 'scythe_pincer', clipSpeed: 2, lunge: 'double',
    waveTimes: [0.60, 0.68], waveWeights: [0.46, 0.54],
    effect: 'ck-claw-rend', hitFx: ['hit-void-rend', 'hit-black-flash', 'hit-umbra-shatter'],
    shakes: [[0.60, 2.8], [0.68, 3.8]], sound: 'slash', color: '#d92662', tintStrength: 0.35,
  },
  'Prism Fracture': {
    power: 1480, magic: true, cast: 0.92, clip: 'prism_fracture', clipSpeed: 2, lunge: 'none',
    effect: 'umbral-rend', hitDelay: 0.81,
    hitFx: ['hit-void-rend', 'hit-black-flash', 'hit-umbra-shatter', 'hit-gravity-pinch', 'hit-eclipse-flare'],
    shakes: [[0.81, 4.4]], sound: 'dark',
  },
  'Rift Mauling': {
    power: 1460, cast: 0.80, clip: 'rift_mauling', clipSpeed: 2, lunge: 'double',
    waveTimes: [0.62, 0.70], waveWeights: [0.38, 0.62],
    effect: 'ck-cross-rend', hitFx: ['hit-black-flash', 'hit-void-rend', 'hit-umbra-shatter'],
    shakes: [[0.62, 2.8], [0.70, 4.0]], sound: 'slash', color: '#d92662', tintStrength: 0.35,
  },
  'Abyssal Howl': {
    power: 1510, magic: true, cast: 0.90, clip: 'abyssal_howl', clipSpeed: 2, lunge: 'none',
    effect: 'shadow-needle', hitDelay: 0.84,
    hitFx: ['hit-dark-1', 'hit-dark-2', 'hit-dark-3'],
    shakes: [[0.84, 3.6]], sound: 'dark',
  },
  'Astrolabe Hex': {
    power: 1520, magic: true, cast: 0.88, clip: 'astrolabe_hex', clipSpeed: 2, lunge: 'none',
    effect: 'nightfall-vortex', hitDelay: 0.73,
    hitFx: ['hit-gravity-pinch', 'hit-void-rend', 'hit-umbra-shatter', 'hit-black-flash', 'hit-eclipse-flare'],
    shakes: [[0.73, 3.4]], sound: 'dark',
  },
  'Forbidden Verse': {
    power: 1580, magic: true, cast: 0.96, clip: 'forbidden_verse', clipSpeed: 2, lunge: 'none',
    waveTimes: [0.55, 0.84], waveWeights: [0.42, 0.58],
    effect: 'void-collapse', hitFx: ['hit-black-flash', 'hit-void-rend', 'hit-gravity-pinch', 'hit-umbra-shatter', 'hit-eclipse-flare'],
    shakes: [[0.55, 2.8], [0.84, 4.6]], sound: 'dark',
  },
  'Severance Cleave': {
    power: 1620, cast: 0.90, clip: 'severance_cleave', clipSpeed: 2, lunge: 'heavy',
    effect: 'ck-heavy-sunder', effectDelay: 0.27, hitDelay: 0.73,
    hitFx: ['hit-black-flash', 'hit-umbra-shatter', 'hit-void-rend'],
    shakes: [[0.73, 4.8]], sound: 'heavy', color: '#d92662', tintStrength: 0.35,
  },
  'Void Singularity': {
    power: 1660, magic: true, cast: 0.92, clip: 'void_singularity', clipSpeed: 2, lunge: 'none',
    effect: 'void-collapse', effectDelay: 0.06,
    waveTimes: [0.58, 0.84, 1.24, 1.66], waveWeights: [0.16, 0.36, 0.24, 0.24],
    hitFx: ['hit-black-flash', 'hit-void-rend', 'hit-gravity-pinch', 'hit-umbra-shatter', 'hit-eclipse-flare'],
    shakes: [[0.58, 2.4], [0.84, 5.2], [1.24, 3.2], [1.66, 2.6]], sound: 'dark',
  },
  'Ocular Rift': {
    power: 1640, magic: true, cast: 0.88, clip: 'ocular_rift', clipSpeed: 2, lunge: 'none',
    effect: 'cataclysm-lance', hitDelay: 0.73,
    hitFx: ['hit-black-flash', 'hit-umbra-shatter', 'hit-void-rend', 'hit-gravity-pinch', 'hit-eclipse-flare'],
    shakes: [[0.73, 4.6]], sound: 'dark',
  },
  'Seraphic Rupture': {
    power: 1720, magic: true, cast: 0.96, clip: 'seraphic_rupture', clipSpeed: 2, lunge: 'none',
    waveTimes: [0.48, 0.84], waveWeights: [0.45, 0.55],
    effect: 'eclipse-judgment', hitFx: ['hit-eclipse-flare', 'hit-black-flash', 'hit-gravity-pinch', 'hit-void-rend', 'hit-umbra-shatter'],
    shakes: [[0.48, 3.0], [0.84, 5.0]], sound: 'dark',
  },
  'Rift Rend': {
    power: 1740, cast: 0.84, clip: 'rift_rend', clipSpeed: 2, lunge: 'double',
    waveTimes: [0.42, 0.70], waveWeights: [0.44, 0.56],
    effect: 'ck-cross-rend', hitFx: ['hit-void-rend', 'hit-black-flash', 'hit-umbra-shatter'],
    shakes: [[0.42, 3.0], [0.70, 4.4]], sound: 'slash', color: '#d92662', tintStrength: 0.35,
  },
  'Cataclysm Slam': {
    power: 1820, cast: 0.98, clip: 'cataclysm_slam', clipSpeed: 2, lunge: 'heavy',
    effect: 'eclipse-cataclysm', hitDelay: 0.84,
    hitFx: ['hit-dark-1', 'hit-dark-2', 'hit-dark-3'],
    shakes: [[0.84, 5.4]], sound: 'heavy',
  },
  'Rift Guillotine': {
    power: 1920, cast: 0.96, clip: 'rift_guillotine', clipSpeed: 2, lunge: 'heavy',
    effect: 'ck-heavy-sunder', effectDelay: 0.59, hitDelay: 0.78,
    hitFx: ['hit-black-flash', 'hit-umbra-shatter', 'hit-void-rend'],
    shakes: [[0.78, 5.4]], sound: 'heavy', color: '#d92662', tintStrength: 0.35,
  },
  'Void Impale': {
    power: 2040, cast: 1.00, clip: 'void_impale', clipSpeed: 2, lunge: 'heavy',
    effect: 'cataclysm-lance', effectDelay: 0.12, hitDelay: 0.84,
    hitFx: ['hit-void-rend', 'hit-black-flash', 'hit-umbra-shatter', 'hit-gravity-pinch', 'hit-eclipse-flare'],
    shakes: [[0.84, 5.0]], sound: 'dark',
  },
  'Rift Cataclysm': {
    power: 2480, party: true, cast: 1.25, clip: 'cataclysm_descent', clipSpeed: 2, lunge: 'none',
    effect: 'void-collapse', effectDelay: 0.23,
    waveTimes: [0.95, 1.55], waveWeights: [0.46, 0.54],
    hitFx: ['hit-black-flash', 'hit-void-rend', 'hit-umbra-shatter', 'hit-gravity-pinch', 'hit-eclipse-flare'],
    shakes: [[0.95, 5.6], [1.55, 6.2]], sound: 'dark',
  },
  'Sovereign Severance': {
    power: 2240, cast: 0.98, clip: 'sovereign_cleave', clipSpeed: 2, lunge: 'heavy',
    effect: 'ck-heavy-sunder', effectDelay: 0.59, hitDelay: 0.78,
    hitFx: ['hit-black-flash', 'hit-void-rend', 'hit-umbra-shatter'],
    shakes: [[0.78, 5.2]], sound: 'heavy', color: '#d92662', tintStrength: 0.35,
  },
  'Imperial Rift Decree': {
    power: 2380, magic: true, party: true, cast: 1.05, clip: 'imperial_decree', clipSpeed: 2, lunge: 'none',
    effect: 'eclipse-judgment', effectDelay: 0.17, hitDelay: 0.87,
    hitFx: ['hit-eclipse-flare', 'hit-black-flash', 'hit-gravity-pinch', 'hit-void-rend', 'hit-umbra-shatter'],
    shakes: [[0.87, 5.0]], sound: 'dark',
    summon: {
      pool: ['rift_skitterer', 'phase_hound', 'fracture_zealot', 'null_husk', 'astral_watcher', 'chaos_ravager'],
      count: 1,
      maxAlive: 3,
      maxSummoned: 2,
      effect: 'hit-void-rend',
    },
  },
  'Sovereign Cataclysm': {
    power: 3100, party: true, cast: 1.30, clip: 'sovereign_cataclysm', clipSpeed: 2, lunge: 'none',
    effect: 'void-collapse', effectDelay: 0.36,
    waveTimes: [1.08, 1.50, 1.88], waveWeights: [0.28, 0.30, 0.42],
    hitFx: ['hit-black-flash', 'hit-void-rend', 'hit-umbra-shatter', 'hit-gravity-pinch', 'hit-eclipse-flare'],
    shakes: [[1.08, 4.8], [1.50, 5.2], [1.88, 6.8]], sound: 'dark',
  },
  'Fang Lunge': {
    power: 710, cast: 0.72, clip: 'fang_lunge', clipSpeed: 2, lunge: 'heavy',
    effect: 'sword-slash', sound: 'slash',
  },
  'Cleaver Rush': {
    power: 790, cast: 0.80, clip: 'cleaver_rush', clipSpeed: 2, lunge: 'double',
    waveTimes: [0.24, 0.56], waveWeights: [0.46, 0.54],
    effect: 'double-slash', sound: 'slash',
  },
  'Torch Toss': {
    power: 830, magic: true, elements: ['Fire'], cast: 0.94, clip: 'torch_toss', clipSpeed: 2, lunge: 'none',
    effect: 'blaze-burst', sound: 'fire',
  },
  'Venom Strike': {
    power: 880, cast: 0.82, clip: 'venom_strike', clipSpeed: 2, lunge: 'heavy',
    effect: 'knife-slice', sound: 'slash',
  },
  'Jaw Rend': {
    power: 940, cast: 0.86, clip: 'jaw_rend', clipSpeed: 2, lunge: 'heavy',
    effect: 'double-slash', sound: 'slash',
  },
  'Tail Whip': {
    power: 980, cast: 0.92, clip: 'tail_whip', clipSpeed: 2, lunge: 'heavy',
    effect: 'stone-jab', sound: 'heavy',
  },
  'Basilisk Fang': {
    power: 1080, cast: 0.82, clip: 'basilisk_fang', clipSpeed: 2, lunge: 'heavy',
    effect: 'double-slash', sound: 'slash',
  },
  'Crushing Maul': {
    power: 1260, cast: 1.08, clip: 'crushing_maul', clipSpeed: 2, lunge: 'heavy',
    effect: 'quake-pillar', sound: 'heavy',
  },
  'Fire Breath': {
    power: 1480, magic: true, party: true, elements: ['Fire'], cast: 1.15, clip: 'fire_breath', clipSpeed: 2, lunge: 'none',
    effect: 'basilisk-fire-breath', waveTimes: [0.76, 1.08, 1.42], waveWeights: [0.28, 0.32, 0.40],
    hitFx: ['hit-fire-1', 'hit-fire-2', 'hit-fire-3'],
    shakes: [[0.72, 3.0], [1.08, 3.4], [1.42, 4.8]], sound: 'fire',
  },
  // Hollow Broodmother (Darkstone Passage)
  'Guillotine Cleave': {
    power: 780, cast: 0.86, clip: 'attack', clipSpeed: 2, lunge: 'heavy',
    effect: 'ck-claw-rend', effectDelay: 0.25, hitDelay: 0.36,
    hitFx: ['hit-claw-1', 'hit-claw-2'], shakes: [[0.36, 4.2]], sound: 'slash',
  },
  'Pounce Scissor': {
    power: 860, cast: 0.92, clip: 'double_strike', clipSpeed: 2, lunge: 'double',
    effect: 'ck-cross-rend', effectDelay: 0.08,
    waveTimes: [0.18, 0.48], waveWeights: [0.44, 0.56],
    hitFx: ['hit-claw-1', 'hit-claw-2'], shakes: [[0.18, 3.0], [0.48, 4.0]], sound: 'slash',
  },
  'Venom Brood Deluge': {
    power: 1180, party: true, magic: true, elements: ['Dark'], cast: 1.12, clip: 'special', clipSpeed: 2, lunge: 'none',
    effect: 'nightfall-vortex', effectDelay: 0.08, hitDelay: 0.48,
    waveTimes: [0.48, 0.88, 1.28, 1.66], waveWeights: [0.22, 0.24, 0.26, 0.28],
    color: '#4be8a8', tintStrength: 0.45,
    hitFx: ['hit-void-rend', 'hit-umbra-shatter'],
    shakes: [[0.48, 3.2], [0.88, 3.6], [1.28, 4.0], [1.66, 4.8]], sound: 'dark',
  },
  // Whispering Willow-Hag (Mire of Whispers)
  'Staff Toll': {
    power: 960, cast: 0.88, clip: 'attack', clipSpeed: 2, lunge: 'heavy',
    effect: 'ck-staff-strike', effectDelay: 0.20, hitDelay: 0.35,
    hitFx: ['hit-staff-1', 'hit-staff-2'], shakes: [[0.35, 3.8]], sound: 'slash',
  },
  'Fen Hex': {
    power: 1120, magic: true, elements: ['Dark'], cast: 0.96, clip: 'spell_cast', clipSpeed: 2, lunge: 'none',
    effect: 'umbral-rend', effectDelay: 0.25, hitDelay: 0.39,
    color: '#6ef2d6', tintStrength: 0.45,
    hitFx: ['hit-void-rend', 'hit-umbra-shatter'], shakes: [[0.39, 4.2]], sound: 'dark',
  },
  'Choir of Drowned Lanterns': {
    power: 1380, party: true, magic: true, elements: ['Dark', 'Water'], cast: 1.16, clip: 'special', clipSpeed: 2, lunge: 'none',
    effect: 'nightfall-vortex', effectDelay: 0.08, hitDelay: 0.48,
    waveTimes: [0.48, 0.88, 1.28, 1.66], waveWeights: [0.22, 0.24, 0.26, 0.28],
    color: '#6ef2d6', tintStrength: 0.45,
    hitFx: ['hit-void-rend', 'hit-black-flash', 'hit-umbra-shatter'],
    shakes: [[0.48, 3.4], [0.88, 3.8], [1.28, 4.2], [1.66, 5.0]], sound: 'dark',
    summon: {
      pool: ['will_o_wisp', 'drowned_acolyte', 'rotting_knight'],
      count: 3,
      maxAlive: 4,
      maxSummoned: 6,
      effect: 'hit-void-rend',
    },
  },
  // The Drowned Bell-Keeper (Mire Depths)
  'Drowned Halberd Cleave': {
    power: 1080, cast: 0.90, clip: 'attack', clipSpeed: 2, lunge: 'heavy',
    effect: 'ck-axe-cleave', effectDelay: 0.20, hitDelay: 0.35,
    hitFx: ['hit-axe-1', 'hit-axe-2'], shakes: [[0.35, 4.4]], sound: 'heavy',
  },
  'Bell-Clapper Execution': {
    power: 1280, cast: 1.02, clip: 'heavy_strike', clipSpeed: 2, lunge: 'heavy',
    effect: 'ck-heavy-sunder', effectDelay: 0.26, hitDelay: 0.45,
    hitFx: ['hit-blunt-1', 'hit-blunt-2'], shakes: [[0.45, 5.2]], sound: 'heavy',
  },
  'Dirge of the Sunken Bell': {
    power: 1520, party: true, magic: true, elements: ['Dark', 'Water'], status: 'armorBreak', duration: 14,
    cast: 1.18, clip: 'special', clipSpeed: 2, lunge: 'none',
    effect: 'void-collapse', color: '#6ef2d6', tintStrength: 0.45,
    waveTimes: [0.28, 0.50], waveWeights: [0.38, 0.62],
    hitFx: ['hit-gravity-pinch', 'hit-void-rend', 'hit-eclipse-flare'],
    shakes: [[0.28, 4.6], [0.50, 6.0]], sound: 'dark',
  },
  // Miremaw, Bog Leviathan (Mire Depths)
  'Apex Jaw Snap': {
    power: 1340, cast: 0.88, clip: 'attack', clipSpeed: 2, lunge: 'heavy',
    effect: 'ck-claw-rend', effectDelay: 0.21, hitDelay: 0.32,
    hitFx: ['hit-claw-1', 'hit-claw-2'], shakes: [[0.32, 4.6]], sound: 'slash',
  },
  'Bog-Crusher Claw Slam': {
    power: 1560, cast: 1.04, clip: 'heavy_strike', clipSpeed: 2, lunge: 'heavy',
    effect: 'ck-heavy-sunder', effectDelay: 0.24, hitDelay: 0.43,
    hitFx: ['hit-rock-slam', 'hit-blunt-2'], shakes: [[0.43, 5.6]], sound: 'heavy',
  },
  'Mirebreaker Deluge': {
    power: 1860, party: true, magic: true, elements: ['Earth', 'Water'], status: 'armorBreak', duration: 16,
    cast: 1.22, clip: 'special', clipSpeed: 2, lunge: 'none',
    effect: 'monsoon-deluge', effectDelay: 0.12, color: '#4ec4a8', tintStrength: 0.35,
    waveTimes: [0.50, 0.84, 1.18], waveWeights: [0.28, 0.32, 0.40],
    hitFx: ['hit-splash-crown', 'hit-rock-slam', 'hit-hydro-cleave'],
    shakes: [[0.50, 4.6], [0.84, 5.0], [1.18, 6.0]], sound: 'earth',
  },
  // Shard-Hulked Fiend (Glimmerdeep Caverns Final Boss)
  'Shard Rend': {
    power: 1620, cast: 0.88, clip: 'attack', clipSpeed: 2, lunge: 'double',
    effect: 'umbral-rend', effectDelay: 0.43, color: '#a855f7', tintStrength: 0.35,
    waveTimes: [0.57, 1.01], waveWeights: [0.44, 0.56],
    hitFx: ['hit-void-rend', 'hit-umbra-shatter'],
    shakes: [[0.57, 4.2], [1.01, 5.2]], sound: 'slash',
  },
  'Amethyst Pulverize': {
    power: 1840, cast: 1.04, clip: 'heavy_strike', clipSpeed: 2, lunge: 'heavy',
    effect: 'seismic-fissure', effectDelay: 0.23, hitDelay: 0.85, color: '#a855f7', tintStrength: 0.40,
    hitFx: ['hit-umbra-shatter', 'hit-rock-slam'],
    shakes: [[0.85, 5.8]], sound: 'heavy',
  },
  'Abyssal Shatter': {
    power: 2180, party: true, magic: true, elements: ['Dark', 'Earth'], status: 'armorBreak', duration: 16,
    cast: 1.22, clip: 'special', clipSpeed: 2, lunge: 'none',
    effect: 'void-collapse', effectDelay: 0.30, color: '#a855f7', tintStrength: 0.42,
    waveTimes: [1.02, 1.42, 1.84], waveWeights: [0.40, 0.32, 0.28],
    hitFx: ['hit-shatter-burst', 'hit-umbra-shatter', 'hit-void-rend'],
    shakes: [[1.02, 5.8], [1.42, 4.4], [1.84, 3.8]], sound: 'dark',
  },
  'Captain Cleave': {
    power: 720, cast: 0.90, clip: 'captain_cleave', clipSpeed: 2, lunge: 'double',
    waveTimes: [0.24, 0.56], waveWeights: [0.45, 0.55],
    effect: 'double-slash', sound: 'heavy',
  },
  'Axe Smash': {
    power: 680, cast: 0.85, clip: 'attack', clipSpeed: 2, lunge: 'heavy',
    effect: 'sword-slash', sound: 'heavy',
  },
  'Highway Raid': {
    power: 1180, cast: 1.15, party: true, clip: 'highway_raid', clipSpeed: 2, lunge: 'heavy',
    effect: 'double-slash', sound: 'heavy',
  },
  'Brigand Slash': {
    power: 420, cast: 0.78, clip: 'brigand_slash', clipSpeed: 2, lunge: 'none', hit: 0.34,
    effect: 'sword-slash', sound: 'slash',
  },
  'Twin Cutlass': {
    power: 490, cast: 0.92, clip: 'twin_cutlass', clipSpeed: 2, lunge: 'none',
    waveTimes: [0.23, 0.49], waveWeights: [0.42, 0.58],
    effect: 'double-slash', sound: 'slash',
  },
  'Piercing Bolt': {
    power: 430, cast: 0.86, clip: 'piercing_bolt', clipSpeed: 2, lunge: 'none', hit: 0.35,
    effect: 'spear-pierce', sound: 'slash',
  },
  'Ambush Signal': {
    kind: 'buff', target: 'party', status: 'haste', duration: 16, cast: 0.90, clip: 'ambush_signal', clipSpeed: 2, lunge: 'none', hit: 0.45,
    effect: 'heal-aoe', sound: 'buff',
  },
};

export const LAYERED_VFX = [
  'thunder-tempest', 'razor-gale',
  'titan-avalanche', 'eclipse-cataclysm', 'seraph-radiance', 'soulblade-judgment', 'holy-revival', 'ice-fang-fx', 'blossom-canopy', 'moonlit-rain', 'shield-of-hope',
  'sovereign-blade-strike',
];

export const WEBGL_VFX = [
  'grand-trinity', 'lotus-reckoning', 'ember-snap', 'phoenix-sweep', 'basilisk-fire-breath',
  'frost-nova', 'glacial-hailstorm', 'fire-wave-surge',
  'gaia-cleave', 'meteor-crag', 'seismic-fissure', 'monolith-impale', 'bedrock-bastion', 'stone-jab-spike',
  'hit-rock-slam', 'hit-shatter-burst', 'hit-quake-cleave', 'hit-rune-fracture', 'hit-rubble-crush',
  'tidal-surge', 'maelstrom-vortex', 'abyssal-geyser', 'monsoon-deluge', 'hydro-torrent',
  'void-collapse', 'umbral-rend', 'eclipse-judgment', 'nightfall-vortex', 'cataclysm-lance', 'shadow-needle-pierce',
  'hit-black-flash', 'hit-void-rend', 'hit-gravity-pinch', 'hit-umbra-shatter', 'hit-eclipse-flare',
  'ck-crescent-cleave', 'ck-cross-rend', 'ck-piercing-lance', 'ck-whirlwind-reap', 'ck-heavy-sunder',
  'armor-break-sunder', 'power-break-rend', 'ck-sword-aura',
  'ck-sword-cleave', 'ck-claw-rend', 'ck-blunt-crush', 'ck-dagger-flurry', 'ck-spear-pierce',
  'ck-staff-strike', 'ck-bow-shot', 'ck-axe-cleave', 'ck-whip-lash', 'ck-fist-combo',
  'sword-slash', 'double-slash',
  // 34 Fire Pure-GPU FX (vfx-gpu-fire)
  'inferno-pillar', 'cinder-orb', 'blazing-ring', 'dragon-jet', 'solar-brazier',
  'flame-cleave', 'blazing-cross-cut', 'meteor-slam', 'searing-thrust', 'ignite-detonation',
  'flame-vortex', 'fire-wave', 'fireball-cast',
  'fireball-launch', 'fireball-impact', 'ember-valor-buff', 'buff-valor', 'scorch-brand-hex', 'debuff-burn',
  'ember-burst', 'hit-scorch-flare', 'hit-ember-shatter', 'hit-crimson-whip', 'hit-magma-pop', 'hit-solar-snap', 'hit-ember-glint',
  'hit-wave-flare-1', 'hit-wave-flare-2', 'hit-wave-flare-3',
  'cinder-dust', 'ember-updraft', 'magma-afterglow', 'ember-rain', 'ground-licks',
  // 33 Lightning Pure-GPU FX (vfx-hybrid-lightning)
  'sky-judgment', 'spark-jolt-arc', 'thundara-strike', 'thundara-burst',
  'tempest-spear', 'storm-cage', 'arc-whip', 'fulgur-nova', 'rail-surge',
  'volt-orb', 'chain-surge', 'thunder-ring', 'overcharge-buff', 'buff-overcharge',
  'debuff-shock', 'chain-lightning-cast', 'ck-bench-volt-judgment',
  'hit-arc-snap', 'hit-plasma-pop', 'hit-fork-lash', 'hit-volt-shatter', 'hit-ground-jolt', 'spark-burst',
  'after-channel-fade', 'after-scorch-veins', 'after-spark-settle', 'after-corona-drift', 'after-tesla-hum',
  'static-motes', 'ion-updraft', 'volt-afterglow', 'storm-sparks', 'ground-arcs',
  // 22 Wind Pure-GPU FX (vfx-hybrid-wind)
  'haste-tailwind', 'buff-haste', 'aero-maelstrom', 'kamaitachi-cross', 'zephyr-lance',
  'squall-surge', 'skybreak-downdraft', 'gale-slice-cut', 'windbind-snare', 'debuff-slow',
  'squall-sweep', 'ck-bench-gale-rend',
  'hit-shear-cut', 'hit-vacuum-snap', 'hit-gale-spiral', 'hit-mach-pierce', 'hit-gust-scatter',
  'after-slipstream-wake', 'after-settling-leaves', 'after-breeze-currents', 'after-ground-eddies', 'after-wind-chaff',
  // 11 Special & Remaining Hit Bursts Pure-GPU FX (vfx-gpu-special)
  'ancient-magic', 'pilfer-fx',
  'hit-ancient-1', 'hit-ancient-2', 'hit-ancient-3',
  'hit-pilfer-1', 'hit-pilfer-2', 'hit-pilfer-3',
  'hit-fire-1', 'hit-fire-2', 'hit-fire-3',
  // 14 Holy / Healing / Spring Mist Pure-GPU FX (vfx-gpu-holy-heal)
  'glimmer-ray-beam', 'renewal-chalice', 'mend-dew-drop', 'spring-mist-veil',
  'buff-regen', 'hit-holy-flare',
  'heal-burst-bloom', 'heal-burst-starlight', 'heal-burst-ribbon', 'heal-burst-dew',
  'after-benediction-rise', 'after-petal-settle', 'after-dew-drift', 'after-drip-settle',
  // 10 Ice Pure-GPU FX (vfx-gpu-ice)
  'frost-shard-dart', 'ice-barrier-buff', 'rime-shatter-cast', 'blizzard-sweep-squall',
  'buff-ice-barrier', 'debuff-frostbite', 'after-frost-chill',
  'hit-ice-slash', 'hit-ice-crack', 'hit-ice-pierce',
  // 4 Aegis Pure-GPU FX (vfx-gpu-holy-heal)
  'aegis-bastion-aoe', 'buff-aegis', 'hit-holy-feathers', 'after-halo-embers',
];

export const VFX = [
  ...WEBGL_VFX,
  'thunderclap',
  'heal', 'heal-aoe', 'meteor', 'flame-pillar',
  'spark-jolt', 'frost-shard', 'gale-slice',
  'stone-jab', 'glimmer-ray', 'shadow-needle', 'mend-dew', 'spring-mist',
  'spear-pierce', 'staff-hit', 'blunt-strike', 'knife-slice', 'guard-block',
  'blaze-burst', 'volt-surge', 'glacier-spike', 'tempest-cyclone',
  'quake-pillar', 'radiant-lance', 'verdant-grace',
  ...LAYERED_VFX.flatMap((id) => [id + '-back', id + '-front']),
  'triple-slash-fx',
  'holy-smite-fx',
  'pyre-cleave-fx',
  'comet-shower-cast', 'comet-meteor-1', 'comet-meteor-2',
  'windbreaker-charge', 'windbreaker-arrow', 'windbreaker-arrow-charged',
  'earthsplitter',
  'hit-pyre-1', 'hit-pyre-2', 'hit-pyre-3',
  'hit-lightning-1', 'hit-lightning-2', 'hit-lightning-3',
  'hit-frost-1', 'hit-frost-2', 'hit-frost-3',
  'hit-wind-1', 'hit-wind-2', 'hit-wind-3',
  'hit-windbreaker-1', 'hit-windbreaker-2', 'hit-windbreaker-3',
  'hit-earth-1', 'hit-earth-2', 'hit-earth-3',
  'hit-dark-1', 'hit-dark-2', 'hit-dark-3',
  'hit-light-1', 'hit-light-2', 'hit-light-3',
  'hit-soulblade-1', 'hit-soulblade-2', 'hit-soulblade-3',
  'hit-revival-1', 'hit-revival-2', 'hit-revival-3',
  'hit-hope-1', 'hit-hope-2', 'hit-hope-3',
  'hit-blossom-1', 'hit-blossom-2', 'hit-blossom-3',
  'hit-moonlit-1', 'hit-moonlit-2', 'hit-moonlit-3',
  'hit-comet-1', 'hit-comet-2', 'hit-comet-3',
  'sovereign-blade-charge',
  'hit-sovereign-1', 'hit-sovereign-2', 'hit-sovereign-3',
  'moss-rune-circle', 'moss-granite-cleave', 'moss-leaf-storm-back', 'moss-leaf-storm-front',
  // 5 Dark / Void After-Effects (ck-dark-set; main 6 spells + 5 hit bursts run pure-GPU in WEBGL_VFX)
  'after-spatial-scar', 'after-ink-fallout', 'after-void-scorch', 'after-umbral-motes', 'after-abyssal-drift',
  // 15 Holy / Light VFX (ck-holy; glimmer-ray-beam, aegis-bastion-aoe, buff-aegis, hit-holy-flare, hit-holy-feathers, after-benediction-rise, after-halo-embers run pure-GPU in WEBGL_VFX)
  'lux-covenant', 'aegis-ward', 'radiant-corona', 'seraph-pinion-volley', 'sanctuary-chalice', 'solstice-cross-rend',
  'hit-holy-seal', 'hit-holy-spear', 'hit-holy-chime',
  'after-holy-feathers', 'after-consecrated-floor', 'after-sunbeam-veil',
  // 5 Earth After-Effects (ck-earth; main 6 spells + 5 hit bursts run pure-GPU in WEBGL_VFX)
  'after-settling-rubble', 'after-cooling-fissures', 'after-dust-plume', 'after-tremor-pebbles', 'after-leyline-motes',
  // 10 Water VFX (ck-water; main 5 spells + spring-mist-veil + after-drip-settle run pure-GPU in WEBGL_VFX)
  'hit-splash-crown', 'hit-hydro-cleave', 'hit-bubble-rupture', 'hit-riptide-whirl', 'hit-pressure-jet',
  'after-surf-recede', 'after-caustic-pool', 'after-sea-spray', 'after-tide-eddies',
  // 28 Ice VFX (ck-ice; 10 Ice FX run pure-GPU in WEBGL_VFX)
  'glacies-burst', 'glacial-fall', 'cryo-vortex', 'frost-scythe', 'glacier-impale', 'subzero-collapse',
  'rime-shatter', 'hit-ice-bloom',
  'hit-rime-slash', 'hit-crystal-burst', 'hit-frost-snap',
  'arctic-haze', 'shard-drift', 'frost-curtain', 'glacier-vent', 'rime-glint',
  'hail-barrage', 'aurora-prism', 'frost-dust', 'snow-squall',
  // 15 Healing VFX (ck-healing; renewal-chalice, mend-dew-drop, buff-regen, heal-burst-*, after-petal-settle, after-dew-drift run pure-GPU in WEBGL_VFX)
  'sanctuary-bloom', 'celestial-canopy', 'verdant-fountain', 'blossom-waltz',
  'heal-burst-pulse',
  'after-lotus-fade', 'after-sanctuary-aura', 'after-sunbeam-motes',
  // Weapon Ambient & Debuff VFX (ck-weapon; main 8 weapon skills & 10 melee strikes run pure-GPU in WEBGL_VFX)
  'ck-blade-motes', 'ck-steel-afterglow', 'ck-spark-shower', 'ck-phantom-cuts',
  'debuff-armor-break', 'debuff-power-break',
  // 20 Physical Melee On-Hit Bursts (ck-melee)
  'hit-sword-1', 'hit-sword-2', 'hit-claw-1', 'hit-claw-2', 'hit-blunt-1', 'hit-blunt-2',
  'hit-bow-1', 'hit-bow-2', 'hit-dagger-1', 'hit-dagger-2', 'hit-spear-1', 'hit-spear-2',
  'hit-staff-1', 'hit-staff-2', 'hit-axe-1', 'hit-axe-2', 'hit-whip-1', 'hit-whip-2',
  'hit-fist-1', 'hit-fist-2',
  // 4 Physical Melee Lingering After-Sparks (ck-melee)
  'after-sparks-steel', 'after-sparks-glint', 'after-sparks-heavy', 'after-sparks-chime',
  // 3 Elemental Benchmark VFX (ck-benchmarks)
  'ck-bench-rime-shatter',
  'ck-bench-solstice-lance', 'ck-bench-abyssal-rend',
];

const LAYERED_VFX_PARTS = new Set(LAYERED_VFX.flatMap((id) => [id + '-back', id + '-front']));
export const EFFECT_CHOICES = [
  ...VFX.filter((id) => !LAYERED_VFX_PARTS.has(id)),
  ...LAYERED_VFX,
];

// Universal real-time impact timings per VFX effect ID (seconds after VFX start).
// Moves with explicit waveTimes or hitDelay override these defaults; all other moves inherit them.
export const VFX_IMPACT_TIMES = {
  'flame-pillar': {
    waveTimes: [0.38, 0.64],
    waveWeights: [0.40, 0.60],
    hitFx: ['hit-fire-1', 'hit-fire-2', 'hit-fire-3'],
    shakes: [[0.38, 2.6], [0.64, 3.6]],
  },
  'basilisk-fire-breath': {
    waveTimes: [0.76, 1.08, 1.42],
    waveWeights: [0.28, 0.32, 0.40],
    hitFx: ['hit-fire-1', 'hit-fire-2', 'hit-fire-3'],
    shakes: [[0.72, 3.0], [1.08, 3.4], [1.42, 4.8]],
  },
  'sky-judgment': {
    waveTimes: [0.50, 0.84, 1.18],
    waveWeights: [0.30, 0.30, 0.40],
    hitFx: ['hit-lightning-1', 'hit-lightning-2', 'hit-lightning-3'],
    shakes: [[0.50, 3.6], [0.84, 2.8], [1.18, 4.4]],
  },
  'sword-slash': { hitDelay: 0.14, shakes: [[0.14, 1.8]] },
  'double-slash': { waveTimes: [0.22, 0.56], waveWeights: [0.45, 0.55], shakes: [[0.22, 2.0], [0.56, 3.0]] },
  'frost-nova': {
    waveTimes: [0.56, 1.04],
    waveWeights: [0.42, 0.58],
    shakes: [[0.56, 2.4], [1.04, 3.8]],
    hitFx: [],
  },
  thunderclap: { hitDelay: 0.21, hitFx: ['hit-lightning-1', 'hit-lightning-2', 'hit-lightning-3'] },
  heal: { hitDelay: 0.65 },
  'heal-aoe': { hitDelay: 0.68 },
  meteor: { hitDelay: 0.39, hitFx: ['hit-fire-1', 'hit-fire-2', 'hit-fire-3'] },
  'bow-arrow': { hitDelay: 0.61 },
  'moss-rune-circle': { hitDelay: 0.55 },
  'moss-granite-cleave': { hitDelay: 0.35 },
  'moss-leaf-storm': { hitDelay: 0.60 },
  'ember-snap': { hitDelay: 0.90, hitFx: [] },
  'spark-jolt': { hitDelay: 0.04, hitFx: ['hit-lightning-1', 'hit-lightning-2', 'hit-lightning-3'] },
  'frost-shard': { hitDelay: 0.23, hitFx: ['hit-frost-1', 'hit-frost-2', 'hit-frost-3'] },
  'gale-slice': { waveTimes: [0.09, 0.22], waveWeights: [0.46, 0.54], hitFx: ['hit-wind-1', 'hit-wind-2', 'hit-wind-3'] },
  'stone-jab': { hitDelay: 0.16, hitFx: ['hit-earth-1', 'hit-earth-2', 'hit-earth-3'] },
  'glimmer-ray': { hitDelay: 0.21, hitFx: ['hit-light-1', 'hit-light-2', 'hit-light-3'] },
  'shadow-needle': { hitDelay: 0.24, hitFx: ['hit-dark-1', 'hit-dark-2', 'hit-dark-3'] },
  'mend-dew': { hitDelay: 0.28 },
  'spring-mist': { hitDelay: 0.26 },
  'spear-pierce': { hitDelay: 0.05 },
  'staff-hit': { hitDelay: 0.02 },
  'blunt-strike': { hitDelay: 0.03 },
  'knife-slice': { waveTimes: [0.035, 0.135], waveWeights: [0.48, 0.52] },
  'guard-block': { hitDelay: 0.08 },
  'blaze-burst': { waveTimes: [0.10, 0.30, 0.54], waveWeights: [0.28, 0.32, 0.40], hitFx: ['hit-fire-1', 'hit-fire-2', 'hit-fire-3'] },
  'volt-surge': { hitDelay: 0.08, hitFx: ['hit-lightning-1', 'hit-lightning-2', 'hit-lightning-3'] },
  'glacier-spike': { waveTimes: [0.20, 0.62], waveWeights: [0.40, 0.60], hitFx: ['hit-frost-1', 'hit-frost-2', 'hit-frost-3'] },
  'tempest-cyclone': { waveTimes: [0.16, 0.42, 0.68], waveWeights: [0.28, 0.32, 0.40], hitFx: ['hit-wind-1', 'hit-wind-2', 'hit-wind-3'] },
  'quake-pillar': { waveTimes: [0.08, 0.54, 0.92], waveWeights: [0.26, 0.30, 0.44], hitFx: ['hit-earth-1', 'hit-earth-2', 'hit-earth-3'] },
  'radiant-lance': { hitDelay: 0.18, hitFx: ['hit-light-1', 'hit-light-2', 'hit-light-3'] },
  'verdant-grace': { hitDelay: 0.38 },
  'tidal-surge': { hitDelay: 0.32 },
  'phoenix-sweep': { waveTimes: [2.18, 2.52, 2.86, 3.22], waveWeights: [0.20, 0.22, 0.23, 0.35], hitFx: ['hit-fire-1', 'hit-fire-2', 'hit-fire-3'] },
  'thunder-tempest': { waveTimes: [1.24, 1.58, 2.05, 2.45, 2.92], waveWeights: [0.15, 0.16, 0.17, 0.18, 0.34], hitFx: ['hit-lightning-1', 'hit-lightning-2', 'hit-lightning-3'] },
  'glacial-hailstorm': { waveTimes: [1.28, 1.70, 2.18, 2.62, 3.06], waveWeights: [0.16, 0.16, 0.18, 0.18, 0.32], hitFx: ['hit-frost-1', 'hit-frost-2', 'hit-frost-3'] },
  'razor-gale': { waveTimes: [1.18, 1.56, 1.98, 2.44, 2.96], waveWeights: [0.15, 0.16, 0.17, 0.18, 0.34], hitFx: ['hit-wind-1', 'hit-wind-2', 'hit-wind-3'] },
  'titan-avalanche': { waveTimes: [1.33, 1.72, 2.20, 2.68, 3.16], waveWeights: [0.15, 0.16, 0.17, 0.18, 0.34], hitFx: ['hit-earth-1', 'hit-earth-2', 'hit-earth-3'] },
  'eclipse-cataclysm': { waveTimes: [1.48, 2.05, 2.60, 3.22], waveWeights: [0.18, 0.22, 0.22, 0.38], hitFx: ['hit-dark-1', 'hit-dark-2', 'hit-dark-3'] },
  'seraph-radiance': { waveTimes: [1.66, 2.05, 2.44, 2.92], waveWeights: [0.20, 0.22, 0.24, 0.34], hitFx: ['hit-light-1', 'hit-light-2', 'hit-light-3'] },
  'soulblade-judgment': { waveTimes: [2.30, 2.58, 2.93], waveWeights: [0.26, 0.28, 0.46], hitFx: ['hit-soulblade-1', 'hit-soulblade-2', 'hit-soulblade-3'] },
  'holy-revival': { waveTimes: [2.20, 2.62], waveWeights: [0.76, 0.24], hitFx: ['hit-revival-1', 'hit-revival-2', 'hit-revival-3'] },
  'blossom-canopy': { waveTimes: [1.15, 1.95, 2.75], waveWeights: [0.28, 0.32, 0.40], hitFx: ['hit-blossom-1', 'hit-blossom-2', 'hit-blossom-3'] },
  'moonlit-rain': { waveTimes: [1.10, 1.90, 2.70], waveWeights: [0.28, 0.32, 0.40], hitFx: ['hit-moonlit-1', 'hit-moonlit-2', 'hit-moonlit-3'] },
  'shield-of-hope': { waveTimes: [1.75, 2.15], hitFx: ['hit-hope-1', 'hit-hope-2', 'hit-hope-3'] },
  'grand-trinity': { waveTimes: [1.05, 2.25, 3.20], waveWeights: [0.28, 0.32, 0.40] },
  'lotus-reckoning': { waveTimes: [0.55, 0.80, 1.06, 1.34, 1.98], waveWeights: [0.12, 0.13, 0.15, 0.18, 0.42] },
  'triple-slash-fx': { waveTimes: [0.33, 0.66, 1.12], waveWeights: [0.26, 0.29, 0.45] },
  'holy-smite-fx': { waveTimes: [0.62], waveWeights: [1.0] },
  'ice-fang-fx': { waveTimes: [2.18, 2.38, 2.56, 3.12], waveWeights: [0.22, 0.18, 0.22, 0.38], hitFx: ['hit-frost-1', 'hit-frost-2', 'hit-frost-3'] },
  'pyre-cleave-fx': { waveTimes: [1.42, 1.85, 2.38], waveWeights: [0.26, 0.30, 0.44], hitFx: ['hit-pyre-1', 'hit-pyre-2', 'hit-pyre-3'] },
  'windbreaker-charge': { waveTimes: [0.72, 1.04, 2.16], waveWeights: [0.22, 0.26, 0.52], hitFx: ['hit-windbreaker-1', 'hit-windbreaker-2', 'hit-windbreaker-3'] },
  'comet-shower-cast': { hitDelay: 0.96 },
  'comet-meteor-1': { hitDelay: 0.30 },
  'comet-meteor-2': { hitDelay: 0.30 },
  'ancient-magic': { waveTimes: [2.28, 2.48, 2.82], waveWeights: [0.20, 0.30, 0.50], hitFx: ['hit-ancient-1', 'hit-ancient-2', 'hit-ancient-3'] },
  'sovereign-blade-strike': { waveTimes: [1.34, 1.74], waveWeights: [0.32, 0.68], hitFx: ['hit-sovereign-1', 'hit-sovereign-2', 'hit-sovereign-3'] },
  'pilfer-fx': { waveTimes: [1.34], waveWeights: [1.0], hitFx: ['hit-pilfer-1', 'hit-pilfer-2', 'hit-pilfer-3'], shakes: [[1.34, 5.8]] },
  earthsplitter: { waveTimes: [2.29, 2.99, 3.59, 3.79], waveWeights: [0.18, 0.22, 0.24, 0.36], hitFx: ['hit-earth-1', 'hit-earth-2', 'hit-earth-3'] },
  // 5 Main Lightning VFX (ck-lightning)
  'tempest-spear': {
    waveTimes: [0.44, 0.84, 1.18],
    waveWeights: [0.36, 0.30, 0.34],
    hitFx: ['hit-arc-snap', 'hit-plasma-pop', 'hit-fork-lash', 'hit-volt-shatter', 'hit-ground-jolt'],
    shakes: [[0.44, 4.6], [0.84, 3.2], [1.18, 4.0]],
  },
  'storm-cage': {
    waveTimes: [0.36, 0.50, 1.62],
    waveWeights: [0.18, 0.20, 0.62],
    hitFx: ['hit-arc-snap', 'hit-plasma-pop', 'hit-fork-lash', 'hit-volt-shatter', 'hit-ground-jolt'],
    shakes: [[0.36, 2.2], [0.50, 2.4], [1.62, 5.8]],
  },
  'arc-whip': {
    waveTimes: [0.34, 0.86],
    waveWeights: [0.58, 0.42],
    hitFx: ['hit-fork-lash', 'hit-arc-snap', 'hit-plasma-pop', 'hit-volt-shatter', 'hit-ground-jolt'],
    shakes: [[0.34, 4.2], [0.86, 3.0]],
  },
  'fulgur-nova': {
    waveTimes: [0.54, 0.98],
    waveWeights: [0.62, 0.38],
    hitFx: ['hit-plasma-pop', 'hit-volt-shatter', 'hit-arc-snap', 'hit-fork-lash', 'hit-ground-jolt'],
    shakes: [[0.54, 5.4], [0.98, 3.8]],
  },
  'rail-surge': {
    waveTimes: [0.42, 0.92],
    waveWeights: [0.56, 0.44],
    hitFx: ['hit-volt-shatter', 'hit-arc-snap', 'hit-plasma-pop', 'hit-fork-lash', 'hit-ground-jolt'],
    shakes: [[0.42, 4.8], [0.92, 3.4]],
  },
  // 4 Additional Main / Impact Lightning VFX (ck-lightning)
  'volt-orb': {
    waveTimes: [0.34, 0.72],
    waveWeights: [0.45, 0.55],
    hitFx: ['spark-burst', 'hit-lightning-1', 'hit-lightning-2', 'hit-lightning-3'],
    shakes: [[0.34, 2.8], [0.72, 3.6]],
  },
  'chain-surge': {
    waveTimes: [0.34, 0.78, 1.24],
    waveWeights: [0.28, 0.32, 0.40],
    hitFx: ['spark-burst', 'hit-lightning-1', 'hit-lightning-2', 'hit-lightning-3'],
    shakes: [[0.34, 3.0], [0.78, 3.4], [1.24, 4.4]],
  },
  'thunder-ring': {
    waveTimes: [0.24, 0.62, 1.04],
    waveWeights: [0.28, 0.32, 0.40],
    hitFx: ['spark-burst', 'hit-lightning-1', 'hit-lightning-2', 'hit-lightning-3'],
    shakes: [[0.24, 3.2], [0.62, 3.6], [1.04, 4.6]],
  },
  'spark-burst': {
    hitDelay: 0.10,
    shakes: [[0.10, 2.6]],
  },
  // 5 Main Dark / Void VFX (ck-dark-set)
  'void-collapse': {
    waveTimes: [0.46, 0.72, 1.12, 1.54],
    waveWeights: [0.16, 0.36, 0.24, 0.24],
    hitFx: ['hit-black-flash', 'hit-void-rend', 'hit-gravity-pinch', 'hit-umbra-shatter', 'hit-eclipse-flare'],
    shakes: [[0.46, 2.4], [0.72, 5.4], [1.12, 3.2], [1.54, 2.6]],
  },
  'umbral-rend': {
    waveTimes: [0.14, 0.38, 0.54, 1.18],
    waveWeights: [0.22, 0.22, 0.34, 0.22],
    hitFx: ['hit-void-rend', 'hit-black-flash', 'hit-umbra-shatter', 'hit-gravity-pinch', 'hit-eclipse-flare'],
    shakes: [[0.14, 2.4], [0.38, 2.6], [0.54, 4.4], [1.18, 3.0]],
  },
  'eclipse-judgment': {
    waveTimes: [0.70, 1.06, 1.42, 1.74],
    waveWeights: [0.34, 0.22, 0.22, 0.22],
    hitFx: ['hit-eclipse-flare', 'hit-black-flash', 'hit-gravity-pinch', 'hit-void-rend', 'hit-umbra-shatter'],
    shakes: [[0.70, 5.2], [1.06, 3.2], [1.42, 3.0], [1.74, 3.8]],
  },
  'nightfall-vortex': {
    waveTimes: [0.40, 0.82, 1.24, 1.62],
    waveWeights: [0.22, 0.24, 0.26, 0.28],
    hitFx: ['hit-gravity-pinch', 'hit-void-rend', 'hit-umbra-shatter', 'hit-black-flash', 'hit-eclipse-flare'],
    shakes: [[0.40, 2.6], [0.82, 3.0], [1.24, 3.4], [1.62, 4.0]],
  },
  'cataclysm-lance': {
    waveTimes: [0.72, 0.96, 1.22],
    waveWeights: [0.48, 0.28, 0.24],
    hitFx: ['hit-black-flash', 'hit-umbra-shatter', 'hit-void-rend', 'hit-gravity-pinch', 'hit-eclipse-flare'],
    shakes: [[0.72, 4.8], [0.96, 3.2], [1.22, 2.4]],
  },
  // 5 Main Wind VFX (ck-wind-set)
  'aero-maelstrom': {
    waveTimes: [0.54, 0.84, 1.12, 1.62],
    waveWeights: [0.18, 0.22, 0.24, 0.36],
    hitFx: ['hit-shear-cut', 'hit-vacuum-snap', 'hit-gale-spiral', 'hit-mach-pierce', 'hit-gust-scatter'],
    shakes: [[0.54, 2.2], [0.84, 2.6], [1.12, 3.0], [1.62, 4.2]],
  },
  'kamaitachi-cross': {
    waveTimes: [0.16, 0.50, 0.84, 1.34],
    waveWeights: [0.18, 0.22, 0.24, 0.36],
    hitFx: ['hit-shear-cut', 'hit-vacuum-snap', 'hit-gale-spiral', 'hit-mach-pierce', 'hit-gust-scatter'],
    shakes: [[0.16, 2.0], [0.50, 2.4], [0.84, 2.8], [1.34, 3.8]],
  },
  'zephyr-lance': {
    waveTimes: [0.30, 0.72, 1.18],
    waveWeights: [0.24, 0.30, 0.46],
    hitFx: ['hit-shear-cut', 'hit-vacuum-snap', 'hit-gale-spiral', 'hit-mach-pierce', 'hit-gust-scatter'],
    shakes: [[0.30, 2.2], [0.72, 2.8], [1.18, 3.8]],
  },
  'squall-surge': {
    waveTimes: [0.44, 0.98, 1.54],
    waveWeights: [0.24, 0.30, 0.46],
    hitFx: ['hit-shear-cut', 'hit-vacuum-snap', 'hit-gale-spiral', 'hit-mach-pierce', 'hit-gust-scatter'],
    shakes: [[0.44, 2.2], [0.98, 2.8], [1.54, 3.8]],
  },
  'skybreak-downdraft': {
    waveTimes: [0.72, 1.06, 1.44],
    waveWeights: [0.28, 0.32, 0.40],
    hitFx: ['hit-shear-cut', 'hit-vacuum-snap', 'hit-gale-spiral', 'hit-mach-pierce', 'hit-gust-scatter'],
    shakes: [[0.72, 3.4], [1.06, 2.8], [1.44, 4.2]],
  },
  // 5 Main Earth VFX (ck-earth)
  'gaia-cleave': {
    waveTimes: [0.42, 0.92, 1.18],
    waveWeights: [0.18, 0.50, 0.32],
    hitFx: ['hit-rock-slam', 'hit-shatter-burst', 'hit-quake-cleave', 'hit-rune-fracture', 'hit-rubble-crush'],
    shakes: [[0.42, 2.2], [0.92, 5.2], [1.18, 3.0]],
  },
  'meteor-crag': {
    waveTimes: [0.58, 0.94],
    waveWeights: [0.68, 0.32],
    hitFx: ['hit-rubble-crush', 'hit-rock-slam', 'hit-shatter-burst'],
    shakes: [[0.58, 5.6], [0.94, 2.8]],
  },
  'seismic-fissure': {
    waveTimes: [0.20, 0.40, 0.62, 0.86],
    waveWeights: [0.16, 0.20, 0.26, 0.38],
    hitFx: ['hit-quake-cleave', 'hit-rock-slam', 'hit-rubble-crush'],
    shakes: [[0.20, 1.8], [0.40, 2.4], [0.62, 3.2], [0.86, 4.8]],
  },
  'monolith-impale': {
    waveTimes: [0.32, 0.54, 0.74, 1.08],
    waveWeights: [0.18, 0.20, 0.22, 0.40],
    hitFx: ['hit-shatter-burst', 'hit-quake-cleave', 'hit-rune-fracture'],
    shakes: [[0.32, 2.0], [0.54, 2.2], [0.74, 2.6], [1.08, 4.6]],
  },
  'bedrock-bastion': {
    hitDelay: 1.12,
  },
  // 5 Main Water VFX (ck-water)
  'tidal-surge': {
    waveTimes: [0.46, 0.84, 1.18, 1.56],
    waveWeights: [0.18, 0.22, 0.34, 0.26],
    hitFx: ['hit-splash-crown', 'hit-hydro-cleave', 'hit-bubble-rupture', 'hit-riptide-whirl', 'hit-pressure-jet'],
    shakes: [[0.46, 2.2], [0.84, 2.8], [1.18, 4.4], [1.56, 3.0]],
  },
  'maelstrom-vortex': {
    waveTimes: [0.48, 0.88, 1.32, 1.72],
    waveWeights: [0.18, 0.22, 0.28, 0.32],
    hitFx: ['hit-splash-crown', 'hit-hydro-cleave', 'hit-bubble-rupture', 'hit-riptide-whirl', 'hit-pressure-jet'],
    shakes: [[0.48, 2.0], [0.88, 2.6], [1.32, 3.2], [1.72, 4.0]],
  },
  'abyssal-geyser': {
    waveTimes: [0.36, 0.66, 1.10, 1.58],
    waveWeights: [0.22, 0.32, 0.26, 0.20],
    hitFx: ['hit-splash-crown', 'hit-hydro-cleave', 'hit-bubble-rupture', 'hit-riptide-whirl', 'hit-pressure-jet'],
    shakes: [[0.36, 3.4], [0.66, 4.2], [1.10, 2.8], [1.58, 2.2]],
  },
  'monsoon-deluge': {
    waveTimes: [0.38, 0.85, 1.24, 1.58],
    waveWeights: [0.18, 0.28, 0.24, 0.30],
    hitFx: ['hit-splash-crown', 'hit-hydro-cleave', 'hit-bubble-rupture', 'hit-riptide-whirl', 'hit-pressure-jet'],
    shakes: [[0.38, 2.0], [0.85, 3.2], [1.24, 2.6], [1.58, 3.6]],
  },
  'hydro-torrent': {
    waveTimes: [0.46, 0.82, 1.26],
    waveWeights: [0.30, 0.32, 0.38],
    hitFx: ['hit-splash-crown', 'hit-hydro-cleave', 'hit-bubble-rupture', 'hit-riptide-whirl', 'hit-pressure-jet'],
    shakes: [[0.46, 3.2], [0.82, 3.4], [1.26, 4.2]],
  },
  // 5 Main Healing VFX (ck-healing)
  'sanctuary-bloom': {
    waveTimes: [0.68, 1.24, 1.88],
    waveWeights: [0.24, 0.34, 0.42],
    hitFx: ['heal-burst-bloom', 'heal-burst-ribbon', 'heal-burst-dew', 'heal-burst-starlight', 'heal-burst-pulse'],
  },
  'celestial-canopy': {
    waveTimes: [0.64, 1.18, 1.76],
    waveWeights: [0.26, 0.34, 0.40],
    hitFx: ['heal-burst-bloom', 'heal-burst-ribbon', 'heal-burst-dew', 'heal-burst-starlight', 'heal-burst-pulse'],
  },
  'verdant-fountain': {
    waveTimes: [0.54, 1.02, 1.56],
    waveWeights: [0.26, 0.34, 0.40],
    hitFx: ['heal-burst-bloom', 'heal-burst-ribbon', 'heal-burst-dew', 'heal-burst-starlight', 'heal-burst-pulse'],
  },
  'blossom-waltz': {
    waveTimes: [0.52, 1.00, 1.48],
    waveWeights: [0.28, 0.34, 0.38],
    hitFx: ['heal-burst-bloom', 'heal-burst-ribbon', 'heal-burst-dew', 'heal-burst-starlight', 'heal-burst-pulse'],
  },
  'renewal-chalice': {
    waveTimes: [0.56, 1.12, 1.68],
    waveWeights: [0.26, 0.34, 0.40],
    hitFx: ['heal-burst-bloom', 'heal-burst-ribbon', 'heal-burst-dew', 'heal-burst-starlight', 'heal-burst-pulse'],
  },
  // Combat Fire VFX (ck-fire)
  'inferno-pillar': {
    waveTimes: [0.46, 0.72, 1.18, 1.72],
    waveWeights: [0.22, 0.30, 0.24, 0.24],
    hitFx: ['ember-burst', 'hit-scorch-flare', 'hit-ember-shatter', 'hit-crimson-whip', 'hit-magma-pop', 'hit-solar-snap'],
    shakes: [[0.46, 3.8], [0.72, 4.4], [1.18, 3.0], [1.72, 2.8]],
  },
  'cinder-orb': {
    hitDelay: 0.24,
    hitFx: ['ember-burst', 'hit-scorch-flare', 'hit-ember-shatter', 'hit-magma-pop', 'hit-solar-snap'],
    shakes: [[0.24, 2.8]],
  },
  'blazing-ring': {
    waveTimes: [0.26, 0.64, 1.08, 1.54],
    waveWeights: [0.28, 0.26, 0.24, 0.22],
    hitFx: ['ember-burst', 'hit-scorch-flare', 'hit-crimson-whip', 'hit-magma-pop', 'hit-solar-snap'],
    shakes: [[0.26, 4.0], [0.64, 3.2], [1.08, 2.8], [1.54, 2.4]],
  },
  'dragon-jet': {
    waveTimes: [0.18, 0.52, 0.88, 1.24],
    waveWeights: [0.22, 0.26, 0.26, 0.26],
    hitFx: ['ember-burst', 'hit-scorch-flare', 'hit-ember-shatter', 'hit-crimson-whip', 'hit-solar-snap'],
    shakes: [[0.18, 2.2], [0.52, 2.6], [0.88, 2.6], [1.24, 2.8]],
  },
  'solar-brazier': {
    hitDelay: 0.30,
    hitFx: ['ember-burst', 'hit-scorch-flare', 'hit-solar-snap'],
  },
  'ember-burst': {
    hitDelay: 0.12,
    shakes: [[0.12, 2.6]],
  },
  'flame-cleave': {
    hitDelay: 0.22,
    hitFx: ['hit-crimson-whip', 'hit-scorch-flare', 'hit-ember-shatter', 'ember-burst'],
    shakes: [[0.22, 3.0]],
  },
  'blazing-cross-cut': {
    waveTimes: [0.18, 0.44],
    waveWeights: [0.44, 0.56],
    hitFx: ['hit-crimson-whip', 'hit-solar-snap', 'hit-scorch-flare', 'ember-burst'],
    shakes: [[0.18, 2.4], [0.44, 3.4]],
  },
  'meteor-slam': {
    waveTimes: [0.38, 0.68],
    waveWeights: [0.62, 0.38],
    hitFx: ['hit-magma-pop', 'hit-ember-shatter', 'hit-scorch-flare', 'ember-burst'],
    shakes: [[0.38, 4.6], [0.68, 2.6]],
  },
  'searing-thrust': {
    hitDelay: 0.18,
    hitFx: ['hit-solar-snap', 'hit-scorch-flare', 'hit-crimson-whip', 'ember-burst'],
    shakes: [[0.18, 3.2]],
  },
  'ignite-detonation': {
    waveTimes: [0.24, 0.56],
    waveWeights: [0.35, 0.65],
    hitFx: ['hit-magma-pop', 'hit-ember-shatter', 'hit-solar-snap', 'hit-scorch-flare'],
    shakes: [[0.24, 2.2], [0.56, 4.2]],
  },
  'flame-vortex': {
    waveTimes: [0.42, 0.96, 1.56, 2.24, 2.86],
    waveWeights: [0.16, 0.20, 0.22, 0.22, 0.20],
    hitFx: ['hit-scorch-flare', 'hit-ember-shatter', 'hit-crimson-whip', 'hit-magma-pop', 'hit-solar-snap'],
    shakes: [[0.42, 2.4], [0.96, 2.8], [1.56, 3.4], [2.24, 3.6], [2.86, 3.8]],
  },
  'fire-wave': {
    waveTimes: [0.44, 1.02, 1.66, 2.38],
    waveWeights: [0.22, 0.26, 0.28, 0.24],
    hitFx: ['hit-magma-pop', 'hit-scorch-flare', 'hit-crimson-whip', 'hit-ember-shatter', 'hit-solar-snap'],
    shakes: [[0.44, 2.8], [1.02, 3.4], [1.66, 3.8], [2.38, 3.2]],
  },
  'hit-scorch-flare': {
    hitDelay: 0.12,
    shakes: [[0.12, 2.6]],
  },
  'hit-ember-shatter': {
    hitDelay: 0.12,
    shakes: [[0.12, 2.6]],
  },
  'hit-crimson-whip': {
    hitDelay: 0.12,
    shakes: [[0.12, 2.6]],
  },
  'hit-magma-pop': {
    hitDelay: 0.12,
    shakes: [[0.12, 2.6]],
  },
  'hit-solar-snap': {
    hitDelay: 0.12,
    shakes: [[0.12, 2.6]],
  },
  // Combat Ice VFX (ck-ice)
  'glacies-burst': {
    waveTimes: [0.36, 0.68, 1.06, 1.48],
    waveWeights: [0.26, 0.22, 0.34, 0.18],
    hitFx: ['rime-shatter', 'hit-ice-slash', 'hit-ice-crack', 'hit-ice-pierce', 'hit-ice-bloom'],
    shakes: [[0.36, 3.4], [0.68, 2.4], [1.06, 4.4], [1.48, 2.2]],
  },
  'glacial-fall': {
    waveTimes: [0.52, 0.96, 1.44],
    waveWeights: [0.46, 0.30, 0.24],
    hitFx: ['rime-shatter', 'hit-ice-crack', 'hit-ice-pierce', 'hit-ice-bloom'],
    shakes: [[0.52, 4.8], [0.96, 3.0], [1.44, 2.4]],
  },
  'cryo-vortex': {
    waveTimes: [0.28, 0.72, 1.18, 1.66],
    waveWeights: [0.22, 0.26, 0.26, 0.26],
    hitFx: ['hit-ice-slash', 'hit-ice-crack', 'hit-ice-bloom', 'rime-shatter'],
    shakes: [[0.28, 2.2], [0.72, 2.6], [1.18, 2.8], [1.66, 3.2]],
  },
  'frost-scythe': {
    waveTimes: [0.20, 0.44],
    waveWeights: [0.42, 0.58],
    hitFx: ['hit-ice-slash', 'hit-ice-pierce', 'rime-shatter'],
    shakes: [[0.20, 2.4], [0.44, 3.6]],
  },
  'glacier-impale': {
    waveTimes: [0.28, 0.72, 1.12, 1.44],
    waveWeights: [0.24, 0.20, 0.24, 0.32],
    hitFx: ['hit-ice-pierce', 'hit-ice-crack', 'rime-shatter', 'hit-ice-bloom'],
    shakes: [[0.28, 3.2], [0.72, 2.2], [1.12, 3.0], [1.44, 4.6]],
  },
  'subzero-collapse': {
    waveTimes: [0.42, 0.72, 0.94],
    waveWeights: [0.20, 0.30, 0.50],
    hitFx: ['hit-ice-crack', 'rime-shatter', 'hit-ice-bloom'],
    shakes: [[0.42, 2.0], [0.72, 3.2], [0.94, 4.8]],
  },
  'hail-barrage': {
    waveTimes: [0.42, 0.78, 1.16, 1.54],
    waveWeights: [0.22, 0.26, 0.26, 0.26],
    hitFx: ['hit-ice-pierce', 'hit-ice-slash', 'hit-ice-crack', 'rime-shatter'],
    shakes: [[0.42, 2.2], [0.78, 2.6], [1.16, 2.8], [1.54, 3.4]],
  },
  'aurora-prism': {
    hitDelay: 0.36,
    hitFx: ['hit-ice-bloom', 'rime-shatter'],
    shakes: [[0.36, 2.4]],
  },
  // Weapon Energy & Physical Melee VFX (ck-weapon + ck-melee)
  'ck-sword-cleave': { hitDelay: 0.13, hitFx: ['hit-sword-1', 'hit-sword-2'], shakes: [[0.13, 2.0]] },
  'ck-spear-pierce': { hitDelay: 0.11, hitFx: ['hit-spear-1', 'hit-spear-2'], shakes: [[0.11, 2.2]] },
  'ck-staff-strike': { hitDelay: 0.15, hitFx: ['hit-staff-1', 'hit-staff-2'], shakes: [[0.15, 1.8]] },
  'ck-blunt-crush': { hitDelay: 0.155, hitFx: ['hit-blunt-1', 'hit-blunt-2'], shakes: [[0.155, 3.2]] },
  'ck-dagger-flurry': {
    waveTimes: [0.045, 0.125, 0.205, 0.285, 0.375], waveWeights: [0.16, 0.16, 0.18, 0.18, 0.32],
    hitFx: ['hit-dagger-1', 'hit-dagger-2'], shakes: [[0.045, 1.2], [0.205, 1.4], [0.375, 2.6]],
  },
  'ck-claw-rend': {
    waveTimes: [0.11, 0.17], waveWeights: [0.46, 0.54],
    hitFx: ['hit-claw-1', 'hit-claw-2'], shakes: [[0.11, 1.8], [0.17, 2.4]],
  },
  'ck-bow-shot': { hitDelay: 0.11, hitFx: ['hit-bow-1', 'hit-bow-2'], shakes: [[0.11, 2.0]] },
  'ck-axe-cleave': { hitDelay: 0.15, hitFx: ['hit-axe-1', 'hit-axe-2'], shakes: [[0.15, 3.4]] },
  'ck-whip-lash': { hitDelay: 0.165, hitFx: ['hit-whip-1', 'hit-whip-2'], shakes: [[0.165, 2.2]] },
  'ck-fist-combo': {
    waveTimes: [0.025, 0.175, 0.335], waveWeights: [0.24, 0.28, 0.48],
    hitFx: ['hit-fist-1', 'hit-fist-2'], shakes: [[0.025, 1.6], [0.175, 2.0], [0.335, 3.2]],
  },
  'ck-crescent-cleave': { hitDelay: 0.145, hitFx: ['hit-sword-1', 'hit-sword-2'], shakes: [[0.145, 3.0]] },
  'ck-cross-rend': {
    waveTimes: [0.10, 0.33], waveWeights: [0.42, 0.58],
    hitFx: ['hit-sword-1', 'hit-sword-2'], shakes: [[0.10, 2.2], [0.33, 3.4]],
  },
  'ck-piercing-lance': { hitDelay: 0.14, hitFx: ['hit-spear-1', 'hit-spear-2'], shakes: [[0.14, 3.2]] },
  'ck-whirlwind-reap': {
    waveTimes: [0.18, 0.32, 0.46], waveWeights: [0.28, 0.34, 0.38],
    hitFx: ['hit-axe-1', 'hit-axe-2', 'hit-sword-1', 'hit-sword-2'], shakes: [[0.18, 2.2], [0.32, 2.6], [0.46, 3.4]],
  },
  'ck-heavy-sunder': { hitDelay: 0.19, hitFx: ['hit-blunt-1', 'hit-blunt-2'], shakes: [[0.19, 4.4]] },
  // 5 Elemental Benchmark VFX (ck-benchmarks)
  'ck-bench-rime-shatter': {
    waveTimes: [0.34, 0.96, 1.28],
    waveWeights: [0.28, 0.28, 0.44],
    hitFx: ['rime-shatter', 'hit-ice-slash', 'hit-ice-crack', 'hit-ice-pierce', 'hit-ice-bloom'],
    shakes: [[0.34, 3.2], [0.96, 2.8], [1.28, 4.6]],
  },
  'ck-bench-volt-judgment': {
    waveTimes: [0.24, 0.48, 0.72],
    waveWeights: [0.30, 0.30, 0.40],
    hitFx: ['hit-arc-snap', 'hit-plasma-pop', 'hit-fork-lash', 'hit-volt-shatter', 'hit-ground-jolt'],
    shakes: [[0.24, 3.4], [0.48, 3.6], [0.72, 5.0]],
  },
  'ck-bench-gale-rend': {
    waveTimes: [0.20, 0.48, 0.78],
    waveWeights: [0.26, 0.30, 0.44],
    hitFx: ['hit-shear-cut', 'hit-vacuum-snap', 'hit-gale-spiral', 'hit-mach-pierce', 'hit-gust-scatter'],
    shakes: [[0.20, 2.4], [0.48, 3.0], [0.78, 4.2]],
  },
  'ck-bench-solstice-lance': {
    waveTimes: [0.36, 0.76, 1.18],
    waveWeights: [0.44, 0.28, 0.28],
    hitFx: ['hit-holy-flare', 'hit-holy-feathers', 'hit-holy-seal', 'hit-holy-spear', 'hit-holy-chime'],
    shakes: [[0.36, 4.4], [0.76, 2.8], [1.18, 3.6]],
  },
  'ck-bench-abyssal-rend': {
    waveTimes: [0.36, 0.78, 1.18],
    waveWeights: [0.44, 0.28, 0.28],
    hitFx: ['hit-black-flash', 'hit-void-rend', 'hit-gravity-pinch', 'hit-umbra-shatter', 'hit-eclipse-flare'],
    shakes: [[0.36, 4.6], [0.78, 3.0], [1.18, 3.8]],
  },
};

export function resolveMoveTiming(move, effectOverride = null) {
  const eff = effectOverride ?? move?.effect;
  const def = eff ? VFX_IMPACT_TIMES[eff] : null;
  if (move?.waveTimes?.length) {
    return {
      waveTimes: move.waveTimes,
      waveWeights: move.waveWeights ?? (def?.waveTimes?.length === move.waveTimes.length ? def.waveWeights : undefined),
      hitFx: move.hitFx ?? def?.hitFx,
      shakes: move.shakes ?? def?.shakes,
      hitDelay: move.hitDelay ?? 0,
    };
  }
  if (move?.hitDelay !== undefined) {
    return {
      waveTimes: null,
      waveWeights: null,
      hitFx: move.hitFx ?? def?.hitFx,
      shakes: move.shakes,
      hitDelay: move.hitDelay,
    };
  }
  if (def?.waveTimes?.length) {
    return {
      waveTimes: def.waveTimes,
      waveWeights: def.waveWeights,
      hitFx: move?.hitFx ?? def.hitFx,
      shakes: move?.shakes ?? def.shakes,
      hitDelay: def.waveTimes[0],
    };
  }
  return {
    waveTimes: null,
    waveWeights: null,
    hitFx: move?.hitFx ?? def?.hitFx,
    shakes: move?.shakes ?? def?.shakes,
    hitDelay: def?.hitDelay ?? 0,
  };
}

export const SOUND_CUES = [
  'select', 'cancel', 'slash', 'heavy', 'crit', 'block', 'parry', 'parry-stance', 'parry-miss',
  'fire', 'ice', 'thunder', 'wind', 'earth', 'holy', 'dark',
  'heal', 'buff', 'soul', 'soul-charge', 'stagger-break', 'warning', 'transition',
  'victory', 'defeat', 'coin', 'loot-bag', 'loot-box', 'loot-silver', 'loot-gold',
];
export const ICONS = [
  'attack', 'defend', 'armor_break', 'aegis_guard', 'blizzara', 'thundara',
  'frost_jump', 'power_break', 'curaga', 'haste',
  'sb_alden', 'sb_sera', 'sb_kael', 'sb_lyra',
];
export const HERO_ART = [...new Set(HEROES.flatMap(({ sprite, portrait }) => [sprite, portrait]))];
export const MOB_ART = Object.values(ENEMY_TEMPLATES).map(({ sprite }) => sprite);
export const STATUS_NAMES = ['armorBreak', 'powerBreak', 'aegis', 'haste', 'slow', 'regen', 'guard', 'valor', 'burn', 'overcharge', 'shock', 'iceBarrier', 'frostbite'];
export const ITEM_KINDS = ['heal', 'restore', 'revive', 'aegis', 'material'];
export const ITEM_RARITIES = ['common', 'uncommon', 'rare'];
export const ITEM_ICONS = ['potion', 'mana', 'scroll', 'relic'];
export const moveKind = (move) => move.kind ?? (move.magic ? 'magic' : 'damage');
export function abilityMpCost(key, move = ABILITIES[key]) {
  if (!move || key === 'attack' || key === 'defend' || move.cost) return 0;
  if (move.mp !== undefined) return move.mp;
  if (move.folder === 'AoE') return 36;
  if (move.folder === 'Medium' || move.folder === 'Soul Arts') return 24;
  if (move.folder === 'Low-Level') return 12;
  if (move.folder === 'Weapon') return 10;
  return 20;
}

export function isArtAbility(key, move = ABILITIES[key]) {
  if (!move || key === 'attack' || key === 'defend') return false;
  if ((move.cost ?? 0) > 0 || move.folder === 'Soul Breaks') return true;
  if (move.folder === 'Soul Arts' || move.folder === 'Weapon') return true;
  if (key === 'haste' || move.kind === 'heal' || move.kind === 'buff' || move.magic) return false;
  return true;
}

export const MAGIC_GEMS = {
  ember_gem: { id: 'ember_gem', name: 'Ember Gem', tier: 'T1', element: 'Fire', color: '#ff7b47', textColor: '#ffb494', skills: ['ember_snap', 'ember_valor', 'scorch_brand', 'fire_wave'] },
  inferno_gem: { id: 'inferno_gem', name: 'Inferno Gem', tier: 'T2', element: 'Fire', color: '#ff5a36', textColor: '#ff9d82', skills: ['blaze_burst', 'phoenix_sweep'] },
  spark_gem: { id: 'spark_gem', name: 'Spark Gem', tier: 'T1', element: 'Lightning', color: '#f7d054', textColor: '#ffe48a', skills: ['spark_jolt', 'overcharge', 'thundara', 'chain_lightning'] },
  tempest_gem: { id: 'tempest_gem', name: 'Tempest Gem', tier: 'T2', element: 'Lightning', color: '#ffe074', textColor: '#ffeda6', skills: ['volt_surge', 'volt_orb', 'chain_surge', 'thunder_ring', 'sky_judgment', 'thunder_tempest'] },
  frost_gem: { id: 'frost_gem', name: 'Frost Gem', tier: 'T1', element: 'Ice', color: '#6bd4ff', textColor: '#a8e4ff', skills: ['frost_shard', 'ice_barrier', 'blizzara', 'blizzard_sweep'] },
  glacial_gem: { id: 'glacial_gem', name: 'Glacial Gem', tier: 'T2', element: 'Ice', color: '#8be2ff', textColor: '#c2f0ff', skills: ['glacier_spike', 'glacial_hailstorm'] },
  zephyr_gem: { id: 'zephyr_gem', name: 'Zephyr Gem', tier: 'T1', element: 'Wind', color: '#52e0a8', textColor: '#9cf2cc', skills: ['gale_slice', 'haste', 'windbind', 'squall_sweep'] },
  stone_gem: { id: 'stone_gem', name: 'Terran Gem', tier: 'T1', element: 'Earth', color: '#dfa75c', textColor: '#f0cb90', skills: ['stone_jab', 'bedrock_bastion', 'quake_pillar', 'monolith_impale'] },
  titan_gem: { id: 'titan_gem', name: 'Titan Gem', tier: 'T2', element: 'Earth', color: '#e8b870', textColor: '#f5d7a6', skills: ['seismic_fissure', 'gaia_cleave', 'meteor_crag', 'titan_avalanche'] },
  dawn_gem: { id: 'dawn_gem', name: 'Dawn Gem', tier: 'T1', element: 'Light', color: '#ffe68a', textColor: '#fff1b8', skills: ['glimmer_ray', 'aegis_guard', 'radiant_lance', 'shield_of_hope'] },
  seraph_gem: { id: 'seraph_gem', name: 'Seraph Gem', tier: 'T2', element: 'Light', color: '#fff0a8', textColor: '#fff6cc', skills: ['soulblade_judgment', 'holy_revival', 'seraph_radiance'] },
  umbra_gem: { id: 'umbra_gem', name: 'Umbra Gem', tier: 'T1', element: 'Dark', color: '#b88cff', textColor: '#d8beff', skills: ['shadow_needle', 'umbral_rend', 'eclipse_cataclysm'] },
  spring_gem: { id: 'spring_gem', name: 'Spring Gem', tier: 'T1', element: 'Water', color: '#54ccf5', textColor: '#9be4ff', skills: ['spring_mist', 'tidal_surge', 'moonlit_rain'] },
  verdant_gem: { id: 'verdant_gem', name: 'Verdant Gem', tier: 'T1', element: 'Healing', color: '#5ce898', textColor: '#9cf5c2', skills: ['mend_dew', 'verdant_grace', 'curaga', 'blossom_canopy'] },
  prismatic_gem: { id: 'prismatic_gem', name: 'Prismatic Gem', tier: 'T3', element: 'Arcane', color: '#f2b6ff', textColor: '#f7d4ff', skills: ['grand_trinity'] },
};

const SKILL_TO_GEM = new Map();
for (const gem of Object.values(MAGIC_GEMS)) {
  for (const skillKey of gem.skills) SKILL_TO_GEM.set(skillKey, gem);
}

export function getAbilityGem(key) {
  return SKILL_TO_GEM.get(key) ?? null;
}

export function groupMagicSkillsByGem(keys) {
  const keySet = new Set(keys);
  const groups = [];
  const used = new Set();
  for (const gem of Object.values(MAGIC_GEMS)) {
    const matched = gem.skills.filter((k) => keySet.has(k));
    if (!matched.length) continue;
    for (const k of matched) used.add(k);
    groups.push({
      id: gem.id,
      name: gem.name,
      tier: gem.tier,
      element: gem.element,
      color: gem.color,
      textColor: gem.textColor,
      skills: matched,
    });
  }
  const unmapped = keys.filter((k) => !used.has(k));
  if (unmapped.length) {
    groups.push({
      id: 'other_magic',
      name: 'Arcane Magic',
      tier: '',
      element: 'Arcane',
      color: '#c4cee4',
      textColor: '#e6ecf8',
      skills: unmapped,
    });
  }
  return groups;
}

export const SKILL_CLASSIFICATIONS = {
  Fire: '#f06a38',
  Ice: '#4fc3f7',
  Lightning: '#f4c842',
  Wind: '#3dd697',
  Earth: '#d19a52',
  Light: '#ffe27a',
  Dark: '#a970ff',
  Water: '#39b4f0',
  Healing: '#4be08a',
  Support: '#7fa6ff',
  Physical: '#c9d2e3',
  'Soul Break': '#e4c17a',
  Boss: '#f25c6b',
};

export const MONSTER_CLASSES = {
  Weak: '#94a3b8',
  Strong: '#4ade80',
  Elite: '#c084fc',
  Boss: '#f87171',
  GrandBoss: '#fbbf24',
};

export const MONSTER_CLASSIFICATIONS = {
  Woodland: '#52c47a',
  Beast: '#d98c4a',
  Slime: '#4bd49c',
  Construct: '#68c8c0',
  Fiend: '#e85d4a',
  Undead: '#a478f0',
  Sentinel: '#8aa6cc',
  Outlaw: '#d48248',
  Elite: '#e4b856',
  Boss: '#f25c6b',
};

const HEX_COLOR_RE = /^#[0-9a-f]{6}$/i;
export const isHexColor = (value) => typeof value === 'string' && HEX_COLOR_RE.test(value);

export function inferSkillClassification(move) {
  if (move?.classification) return move.classification;
  if (move?.cost) return 'Soul Break';
  const el = move?.elements?.[0];
  if (el && Object.hasOwn(SKILL_CLASSIFICATIONS, el)) return el;
  const kind = moveKind(move ?? {});
  if (kind === 'heal') return 'Healing';
  if (kind === 'buff' || kind === 'guard') return 'Support';
  if (move?.party) return 'Boss';
  return 'Physical';
}

export function inferMonsterClass(unit) {
  if (unit?.monsterClass && Object.hasOwn(MONSTER_CLASSES, unit.monsterClass)) {
    return unit.monsterClass;
  }
  if (unit?.grandBoss) return 'GrandBoss';
  if (unit?.boss) return 'Boss';
  const count = Array.isArray(unit?.moves)
    ? unit.moves.length
    : Array.isArray(unit?.ai)
      ? new Set(unit.ai).size
      : 1;
  if (count >= 3) return 'Elite';
  if (count === 2) return 'Strong';
  return 'Weak';
}

export function monsterClassColor(cls) {
  return MONSTER_CLASSES[cls] ?? MONSTER_CLASSES.Weak;
}

const REGION_FOLDER_ALIASES = [
  ['woodlands', 'Sunlit Glade'],
  ['sunlit glade', 'Sunlit Glade'],
  ['glade', 'Sunlit Glade'],
  ['citadel', 'Citadel of Ash'],
  ['mire', 'Mire of Whispers'],
  ['caverns', 'Glimmerdeep Caverns'],
  ['glimmerdeep', 'Glimmerdeep Caverns'],
  ['rift', 'Rift Invasion'],
  ['invasion', 'Rift Invasion'],
  ['darkstone', 'Darkstone Passage'],
  ['passage', 'Darkstone Passage'],
  ['bandit', 'Extra Quest: Bandit Trail'],
];

export function inferMonsterRegion(unit, templateKey = '', zones = ZONES) {
  if (typeof unit?.region === 'string' && unit.region.trim()) {
    return unit.region.trim();
  }
  const folder = typeof unit?.folder === 'string' ? unit.folder.trim() : '';
  if (folder) {
    const low = folder.toLowerCase();
    for (const [needle, label] of REGION_FOLDER_ALIASES) {
      if (low.includes(needle)) return label;
    }
    return folder;
  }
  let key = templateKey;
  if (!key && unit) {
    key = Object.keys(ENEMY_TEMPLATES).find((k) => ENEMY_TEMPLATES[k] === unit || ENEMY_TEMPLATES[k]?.sprite === unit.sprite) ?? '';
  }
  if (key && zones && typeof zones === 'object') {
    for (const zone of Object.values(zones)) {
      if (Array.isArray(zone?.rounds) && zone.rounds.some((r) => Array.isArray(r?.enemies) && r.enemies.some((e) => e?.template === key))) {
        return zone.title || zone.id;
      }
    }
  }
  return 'Unassigned';
}

export function inferMonsterClassification(monster) {
  if (monster?.classification) return monster.classification;
  if (monster?.boss) return 'Boss';
  const s = String(monster?.sprite ?? '');
  if (s.includes('slime')) return 'Slime';
  if (s.includes('wraith')) return 'Undead';
  if (s.includes('golem') || s.includes('mimic')) return 'Construct';
  if (s.includes('sentinel')) return 'Sentinel';
  if (s.includes('bandit')) return 'Outlaw';
  if (s.includes('imp') || s.includes('hound')) return 'Fiend';
  if (s.includes('wolf') || s.includes('bat') || s.includes('toad') || s.includes('snail') || s.includes('mantis') || s.includes('tortoise')) return 'Beast';
  return 'Woodland';
}

export function classificationColor(type, classification, customColor) {
  if (isHexColor(customColor)) return customColor;
  const map = type === 'monster' ? MONSTER_CLASSIFICATIONS : SKILL_CLASSIFICATIONS;
  return map[classification] ?? '#c9d2e3';
}

export let GEAR_FOLDERS = {};
let FOLDERS = {};
let STUDIO_REMOVED = {};

const defaults = structuredClone({ HEROES, ABILITIES, ENEMY_MOVES, ROUNDS: roundSpecs, ZONES, ITEMS, ENEMY_TEMPLATES, GEAR_FOLDERS, FOLDERS, STUDIO_REMOVED });

export function exportGameData() {
  return structuredClone({ HEROES, ABILITIES, ENEMY_MOVES, ROUNDS: roundSpecs, ZONES, ITEMS, ENEMY_TEMPLATES, GEAR_FOLDERS, FOLDERS, STUDIO_REMOVED });
}

export function dataFingerprint(value) {
  const text = JSON.stringify(value);
  let hash = 2166136261;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return (hash >>> 0).toString(36) + ':' + text.length;
}

const sameValue = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function mergeObject3Way(latestObj, draftObj, prevObj) {
  if (!isRecord(latestObj) || !isRecord(draftObj) || !isRecord(prevObj)) {
    return structuredClone(sameValue(draftObj, prevObj) ? latestObj : draftObj);
  }
  const out = {};
  const keys = new Set([...Object.keys(latestObj), ...Object.keys(draftObj)]);
  for (const k of keys) {
    const inLatest = Object.hasOwn(latestObj, k);
    const inDraft = Object.hasOwn(draftObj, k);
    const inPrev = Object.hasOwn(prevObj, k);
    if (inLatest && !inPrev) {
      out[k] = structuredClone(inDraft ? draftObj[k] : latestObj[k]);
    } else if (inLatest && !inDraft) {
      if (!sameValue(latestObj[k], prevObj[k])) out[k] = structuredClone(latestObj[k]);
    } else if (!inLatest && inDraft) {
      if (!inPrev || !sameValue(draftObj[k], prevObj[k])) out[k] = structuredClone(draftObj[k]);
    } else if (inLatest && inDraft) {
      if (sameValue(draftObj[k], prevObj[k])) {
        out[k] = structuredClone(latestObj[k]);
      } else if (sameValue(latestObj[k], prevObj[k])) {
        out[k] = structuredClone(draftObj[k]);
      } else if (isRecord(latestObj[k]) && isRecord(draftObj[k]) && isRecord(prevObj[k])) {
        out[k] = mergeObject3Way(latestObj[k], draftObj[k], prevObj[k]);
      } else {
        out[k] = structuredClone(draftObj[k]);
      }
    }
  }
  return out;
}

function mergeMap3Way(latestMap, draftMap, prevMap) {
  if (!isRecord(draftMap)) return structuredClone(latestMap);
  if (!isRecord(prevMap)) {
    const out = structuredClone(latestMap);
    for (const [key, draftVal] of Object.entries(draftMap)) {
      if (Object.hasOwn(out, key) && isRecord(out[key]) && isRecord(draftVal)) {
        out[key] = { ...out[key], ...structuredClone(draftVal) };
      } else {
        out[key] = structuredClone(draftVal);
      }
    }
    return out;
  }
  const out = {};
  for (const [key, latestVal] of Object.entries(latestMap)) {
    const hadDraft = Object.hasOwn(draftMap, key);
    const hadPrev = Object.hasOwn(prevMap, key);
    if (!hadPrev) {
      out[key] = structuredClone(hadDraft ? draftMap[key] : latestVal);
    } else if (!hadDraft) {
      if (!sameValue(latestVal, prevMap[key])) out[key] = structuredClone(latestVal);
    } else if (sameValue(draftMap[key], prevMap[key])) {
      out[key] = structuredClone(latestVal);
    } else if (isRecord(latestVal) && isRecord(draftMap[key]) && isRecord(prevMap[key])) {
      out[key] = mergeObject3Way(latestVal, draftMap[key], prevMap[key]);
    } else {
      out[key] = structuredClone(draftMap[key]);
    }
  }
  for (const [key, draftVal] of Object.entries(draftMap)) {
    if (!Object.hasOwn(out, key) && !Object.hasOwn(prevMap, key)) {
      out[key] = structuredClone(draftVal);
    }
  }
  return out;
}

function mergeHeroes3Way(latestList, draftList, prevList) {
  if (!Array.isArray(draftList) || !draftList.length) return structuredClone(latestList);
  if (!Array.isArray(prevList)) {
    const draftById = new Map(draftList.filter((h) => isRecord(h) && h.id).map((h) => [h.id, h]));
    const out = latestList.map((latestHero) => {
      const draftHero = draftById.get(latestHero.id);
      if (!draftHero) return structuredClone(latestHero);
      return {
        ...structuredClone(latestHero),
        ...structuredClone(draftHero),
        loadout: { ...latestHero.loadout, ...(isRecord(draftHero.loadout) ? draftHero.loadout : {}) },
      };
    });
    for (const draftHero of draftList) {
      if (isRecord(draftHero) && draftHero.id && !out.some((h) => h.id === draftHero.id)) {
        out.push(structuredClone(draftHero));
      }
    }
    return out;
  }
  const prevById = new Map(prevList.map((h) => [h.id, h]));
  const draftById = new Map(draftList.map((h) => [h.id, h]));
  const out = [];
  for (const latestHero of latestList) {
    const prevHero = prevById.get(latestHero.id);
    const draftHero = draftById.get(latestHero.id);
    if (!prevHero) {
      out.push(structuredClone(draftHero ?? latestHero));
    } else if (!draftHero) {
      if (!sameValue(latestHero, prevHero)) out.push(structuredClone(latestHero));
    } else if (sameValue(draftHero, prevHero)) {
      out.push(structuredClone(latestHero));
    } else {
      out.push(mergeObject3Way(latestHero, draftHero, prevHero));
    }
  }
  for (const draftHero of draftList) {
    if (!out.some((h) => h.id === draftHero.id) && !prevById.has(draftHero.id)) {
      out.push(structuredClone(draftHero));
    }
  }
  const surviving = new Map(out.map((hero) => [hero.id, hero]));
  const previousOrder = prevList.filter((hero) => draftById.has(hero.id)).map((hero) => hero.id);
  const draftOrder = draftList.filter((hero) => prevById.has(hero.id)).map((hero) => hero.id);
  if (sameValue(previousOrder, draftOrder)) return out.length ? out : structuredClone(latestList);
  const ordered = draftList.map((hero) => surviving.get(hero.id)).filter(Boolean);
  return [...ordered, ...out.filter((hero) => !draftById.has(hero.id))];
}

const REPLACED_ENEMY_TEMPLATES = {
  leaf_slime: 'meadow_hornet',
  mud_snail: 'woodland_badger',
  needle_bat: 'canopy_hawk',
  forest_wolf: 'briarhorn_moose',
};

function pruneReplacedEnemyTemplates(mergedTemplates, latestTemplates) {
  for (const [key, tpl] of Object.entries(mergedTemplates)) {
    if (!Object.hasOwn(latestTemplates, key) &&
        (Object.hasOwn(REPLACED_ENEMY_TEMPLATES, key) || !MOB_ART.includes(tpl?.sprite))) {
      delete mergedTemplates[key];
    }
  }
}

function migrateReplacedRoundEnemies(rounds, latestRounds, mergedTemplates, draftTemplates, prevTemplates) {
  if (!Array.isArray(rounds)) return;
  const fallbackTemplate = Object.keys(mergedTemplates)[0];
  rounds.forEach((round, roundIndex) => {
    if (!Array.isArray(round?.enemies)) return;
    const latestRound = Array.isArray(latestRounds)
      ? (latestRounds.find((r) => r?.name === round.name) ?? latestRounds[roundIndex])
      : null;
    round.enemies.forEach((enemy, enemyIndex) => {
      if (!isRecord(enemy) || Object.hasOwn(mergedTemplates, enemy.template)) return;
      const oldTemplate = enemy.template;
      const oldDefaultHp = draftTemplates?.[oldTemplate]?.hp ?? prevTemplates?.[oldTemplate]?.hp;
      const mapped = REPLACED_ENEMY_TEMPLATES[oldTemplate];
      const latestSlotTemplate = latestRound?.enemies?.[enemyIndex]?.template;
      if (mapped && Object.hasOwn(mergedTemplates, mapped)) {
        enemy.template = mapped;
      } else if (latestSlotTemplate && Object.hasOwn(mergedTemplates, latestSlotTemplate)) {
        enemy.template = latestSlotTemplate;
      } else if (fallbackTemplate) {
        enemy.template = fallbackTemplate;
      }
      if (enemy.hp !== undefined && oldDefaultHp !== undefined && enemy.hp === oldDefaultHp) {
        delete enemy.hp;
      }
    });
  });
}

function migrateMergedZonesAndRounds(merged, latestBase, draftData, previousBase) {
  pruneReplacedEnemyTemplates(merged.ENEMY_TEMPLATES, latestBase.ENEMY_TEMPLATES);
  const draftTemplates = draftData?.ENEMY_TEMPLATES;
  const prevTemplates = previousBase?.ENEMY_TEMPLATES;
  if (isRecord(merged.ZONES)) {
    for (const [zoneId, zone] of Object.entries(merged.ZONES)) {
      migrateReplacedRoundEnemies(
        zone?.rounds,
        latestBase.ZONES?.[zoneId]?.rounds,
        merged.ENEMY_TEMPLATES,
        draftTemplates,
        prevTemplates,
      );
    }
  }
  migrateReplacedRoundEnemies(
    merged.ROUNDS,
    latestBase.ROUNDS,
    merged.ENEMY_TEMPLATES,
    draftTemplates,
    prevTemplates,
  );
  if (merged.ZONES?.[activeZoneId]?.rounds && Array.isArray(merged.ROUNDS)) {
    merged.ZONES[activeZoneId].rounds = structuredClone(merged.ROUNDS);
  }
}

export function mergeGameUpdate(latestBase, draftData, previousBase) {
  if (!isRecord(draftData)) {
    return { data: structuredClone(latestBase), synced: false, resetLegacy: false };
  }
  if (!isRecord(previousBase)) {
    const mergedZones = mergeMap3Way(latestBase.ZONES, draftData.ZONES, null);
    const draftRounds = Array.isArray(draftData.ROUNDS) && draftData.ROUNDS.length
      ? structuredClone(draftData.ROUNDS)
      : structuredClone(mergedZones[activeZoneId]?.rounds ?? latestBase.ROUNDS);
    if (mergedZones[activeZoneId] && (!isRecord(draftData.ZONES) || !draftData.ZONES[activeZoneId])) {
      mergedZones[activeZoneId].rounds = structuredClone(draftRounds);
    }
    const merged = {
      HEROES: mergeHeroes3Way(latestBase.HEROES, draftData.HEROES, null),
      ABILITIES: mergeMap3Way(latestBase.ABILITIES, draftData.ABILITIES, null),
      ENEMY_MOVES: mergeMap3Way(latestBase.ENEMY_MOVES, draftData.ENEMY_MOVES, null),
      ENEMY_TEMPLATES: mergeMap3Way(latestBase.ENEMY_TEMPLATES, draftData.ENEMY_TEMPLATES, null),
      ITEMS: mergeMap3Way(latestBase.ITEMS, draftData.ITEMS, null),
      ZONES: mergedZones,
      ROUNDS: draftRounds,
      FOLDERS: mergeMap3Way(latestBase.FOLDERS ?? {}, draftData.FOLDERS ?? {}, null),
      STUDIO_REMOVED: mergeMap3Way(latestBase.STUDIO_REMOVED ?? {}, draftData.STUDIO_REMOVED ?? {}, null),
      GEAR_FOLDERS: mergeMap3Way(latestBase.GEAR_FOLDERS ?? {}, draftData.GEAR_FOLDERS ?? {}, null),
    };
    migrateMergedZonesAndRounds(merged, latestBase, draftData, null);
    return { data: merged, synced: true, resetLegacy: true };
  }
  if (sameValue(latestBase, previousBase)) {
    return { data: structuredClone(draftData), synced: false, resetLegacy: false };
  }
  const mergedZones = mergeMap3Way(latestBase.ZONES, draftData.ZONES, previousBase.ZONES);
  const mergedRounds = sameValue(draftData.ROUNDS, previousBase.ROUNDS)
    ? structuredClone(mergedZones[activeZoneId]?.rounds ?? latestBase.ROUNDS)
    : structuredClone(draftData.ROUNDS);
  if (mergedZones[activeZoneId]) mergedZones[activeZoneId].rounds = structuredClone(mergedRounds);
  const merged = {
    HEROES: mergeHeroes3Way(latestBase.HEROES, draftData.HEROES, previousBase.HEROES),
    ABILITIES: mergeMap3Way(latestBase.ABILITIES, draftData.ABILITIES, previousBase.ABILITIES),
    ENEMY_MOVES: mergeMap3Way(latestBase.ENEMY_MOVES, draftData.ENEMY_MOVES, previousBase.ENEMY_MOVES),
    ENEMY_TEMPLATES: mergeMap3Way(latestBase.ENEMY_TEMPLATES, draftData.ENEMY_TEMPLATES, previousBase.ENEMY_TEMPLATES),
    ITEMS: mergeMap3Way(latestBase.ITEMS, draftData.ITEMS, previousBase.ITEMS),
    ZONES: mergedZones,
    ROUNDS: mergedRounds,
    FOLDERS: mergeMap3Way(latestBase.FOLDERS ?? {}, draftData.FOLDERS ?? {}, previousBase.FOLDERS ?? {}),
    STUDIO_REMOVED: mergeMap3Way(latestBase.STUDIO_REMOVED ?? {}, draftData.STUDIO_REMOVED ?? {}, previousBase.STUDIO_REMOVED ?? {}),
    GEAR_FOLDERS: mergeMap3Way(latestBase.GEAR_FOLDERS ?? {}, draftData.GEAR_FOLDERS ?? {}, previousBase.GEAR_FOLDERS ?? {}),
  };
  migrateMergedZonesAndRounds(merged, latestBase, draftData, previousBase);
  return { data: merged, synced: true, resetLegacy: false };
}

export function mergeMobUpdate(latestManifest, draftManifest, previousManifest) {
  if (!isRecord(draftManifest)) {
    return { manifest: structuredClone(latestManifest), synced: false };
  }
  if (isRecord(previousManifest) && sameValue(latestManifest, previousManifest)) {
    return { manifest: structuredClone(draftManifest), synced: false };
  }
  const hasPrev = isRecord(previousManifest);
  const out = structuredClone(latestManifest);
  for (const [id, latestRig] of Object.entries(out)) {
    const draftRig = draftManifest[id];
    const prevRig = hasPrev ? previousManifest[id] : null;
    if (!isRecord(draftRig)) continue;
    if (hasPrev && !isRecord(prevRig)) continue;
    if (Array.isArray(draftRig.size) && (draftRig.size[0] !== latestRig.size[0] || draftRig.size[1] !== latestRig.size[1])) continue;
    if (Array.isArray(draftRig.layers) && draftRig.layers.join('|') !== latestRig.layers.join('|')) continue;
    if (isRecord(draftRig.bones)) {
      for (const [bKey, bVal] of Object.entries(latestRig.bones)) {
        const dp = draftRig.bones[bKey]?.pivot;
        const pp = hasPrev ? prevRig.bones?.[bKey]?.pivot : bVal.pivot;
        if (Array.isArray(dp) && dp.length === 2 && !sameValue(dp, pp) &&
            dp.every((v) => inRange(v, -256, 512))) {
          bVal.pivot = dp.slice();
        }
      }
    }
    if (isRecord(draftRig.clips)) {
      for (const [cKey, cVal] of Object.entries(latestRig.clips)) {
        const dd = draftRig.clips[cKey]?.duration;
        const pd = hasPrev ? prevRig.clips?.[cKey]?.duration : cVal.duration;
        if (inRange(dd, .05, 30) && dd !== pd) {
          cVal.duration = dd;
        }
      }
    }
    const de = draftRig.emberStyle;
    const pe = hasPrev ? prevRig.emberStyle : latestRig.emberStyle;
    if (typeof de === 'string' && de && de !== pe) {
      latestRig.emberStyle = de;
    }
  }
  return { manifest: out, synced: true };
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
    optional(move.revive, (v) => inRange(v, 0, 100)) &&
    (!['damage', 'magic'].includes(kind) || move.power !== undefined) &&
    (kind !== 'heal' || move.heal !== undefined) &&
    optional(move.uses, (v) => whole(v, 0, 999)) && optional(move.mp, (v) => whole(v, 0, 999)) &&
    optional(move.cost, (v) => !enemy && whole(v, 1, 300)) &&
    !(move.uses !== undefined && move.cost !== undefined) &&
    optional(move.hits, (v) => whole(v, 1, 30)) && optional(move.chainHits, (v) => whole(v, 1, 20)) && optional(move.elements, textList) &&
    optional(move.target, (v) => ['enemy', 'allEnemies', 'self', 'ally', 'party'].includes(v)) &&
    optional(move.status, (v) => STATUS_NAMES.includes(v)) &&
    optional(move.barrier, (v) => whole(v, 1, 50000)) &&
    optional(move.duration, (v) => inRange(v, 0, 300)) &&
    optional(move.effect, (v) => VFX.includes(v) || LAYERED_VFX.includes(v)) && optional(move.extra, (v) => VFX.includes(v) || LAYERED_VFX.includes(v)) &&
    optional(move.chargeEffect, (v) => VFX.includes(v) || LAYERED_VFX.includes(v)) &&
    optional(move.hitFx, (v) => Array.isArray(v) && v.length <= 12 && v.every((id) => VFX.includes(id))) &&
    optional(move.waveHitFx, (v) => Array.isArray(v) && v.length <= 20 && v.every((pool) => Array.isArray(pool) && pool.length <= 12 && pool.every((id) => VFX.includes(id)))) &&
    optional(move.meteorFx, (v) => Array.isArray(v) && v.length <= 12 && v.every((id) => VFX.includes(id))) &&
    optional(move.randomMeteors, (v) => Array.isArray(v) && v.length === 2 && whole(v[0], 1, 20) && whole(v[1], v[0], 20)) &&
    optional(move.hitDelay, (v) => inRange(v, 0, 5)) &&
    optional(move.waveTimes, (v) => Array.isArray(v) && v.length <= 20 && v.every((t) => inRange(t, 0, 15))) &&
    optional(move.waveWeights, (v) => Array.isArray(v) && v.length <= 20 && v.every((w) => inRange(w, 0, 10))) &&
    optional(move.shakes, (v) => Array.isArray(v) && v.length <= 20 && v.every((s) => Array.isArray(s) && s.length === 2 && inRange(s[0], 0, 15) && inRange(s[1], 0, 12))) &&
    optional(move.sound, (v) => SOUND_CUES.includes(v)) && optional(move.icon, (v) => ICONS.includes(v)) &&
    optional(move.clip, (v) => words(v, 48)) && optional(move.clipSpeed, (v) => inRange(v, .1, 10)) &&
    optional(move.lunge, (v) => ['none', 'heavy', 'double', 'pyre_cleave'].includes(v)) &&
    optional(move.effectDelay, (v) => inRange(v, 0, 5)) &&
    optional(move.jump, (v) => typeof v === 'boolean') && optional(move.magic, (v) => typeof v === 'boolean') &&
    optional(move.party, (v) => typeof v === 'boolean') && optional(move.folder, (v) => words(v, 48)) &&
    optional(move.classification, (v) => words(v, 32)) && optional(move.color, isHexColor) &&
    optional(move.tintStrength, (v) => inRange(v, 0, 1)) && optional(move.hueShift, (v) => inRange(v, -180, 180)) &&
    optional(move.summon, (s) => isRecord(s) && Array.isArray(s.pool) && s.pool.length > 0 && s.pool.length <= 24 &&
      s.pool.every(idValid) && optional(s.count, (n) => whole(n, 1, 6)) &&
      optional(s.maxAlive, (n) => whole(n, 1, 12)) &&
      optional(s.maxSummoned, (n) => whole(n, 1, 12)) &&
      optional(s.effect, (fx) => VFX.includes(fx))) &&
    optional(move.projectile, (p) => isRecord(p) && words(p.kind, 48) &&
      optional(p.launch, (n) => inRange(n, 0, 5)) &&
      optional(p.dur, (n) => inRange(n, 0.01, 5)) &&
      optional(p.ox, (n) => inRange(n, -200, 200)) &&
      optional(p.oy, (n) => inRange(n, -200, 200)) &&
      optional(p.arcLift, (n) => inRange(n, -200, 200))),
  label + ' has an invalid name, effect, target or value.');
}

function checkUnit(unit) {
  return isRecord(unit) && name(unit.name) && whole(unit.hp, 1, 1000000) &&
    inRange(unit.def, 0, 1) && inRange(unit.res, 0, 1) && inRange(unit.rate, .05, 10) &&
    optional(unit.folder, (v) => words(v, 48)) &&
    optional(unit.monsterClass, (v) => Object.hasOwn(MONSTER_CLASSES, v)) &&
    optional(unit.region, (v) => words(v, 48)) &&
    optional(unit.race, (v) => words(v, 48)) &&
    optional(unit.grandBoss, (v) => typeof v === 'boolean') &&
    optional(unit.classification, (v) => words(v, 32)) && optional(unit.color, isHexColor) &&
    optional(unit.tintStrength, (v) => inRange(v, 0, 1)) && optional(unit.hueShift, (v) => inRange(v, -180, 180));
}

export function validateGameData(overrides = {}) {
  requireData(isRecord(overrides) && Object.keys(overrides).every((key) => known(defaults, key)), 'Unknown game data section.');
  const data = structuredClone({ ...defaults, ...overrides });
  const removed = data.STUDIO_REMOVED;
  requireData(isRecord(removed) && Object.entries(removed).every(([key, value]) => value === true &&
    (key === 'HEROES:ronin' || key === 'HEROES:rowan' || key === 'HEROES:vex' || key === 'HEROES:lucian' || /^(ABILITIES|ENEMY_MOVES|ITEMS):.{1,100}$/.test(key))),
  'Invalid removed Studio entries.');
  for (const autoHeroId of ['ronin', 'rowan', 'vex', 'lucian']) {
    if (Array.isArray(data.HEROES) && data.HEROES.length > 0 && data.HEROES.length < 12 &&
        !data.HEROES.some((hero) => hero?.id === autoHeroId) && !removed['HEROES:' + autoHeroId]) {
      data.HEROES.push(structuredClone(defaults.HEROES.find((hero) => hero.id === autoHeroId)));
    }
  }
  if (isRecord(overrides.ABILITIES)) {
    for (const [key, move] of Object.entries(defaults.ABILITIES)) {
      if (!Object.hasOwn(data.ABILITIES, key)) {
        if (!removed['ABILITIES:' + key]) data.ABILITIES[key] = structuredClone(move);
        continue;
      }
      const saved = data.ABILITIES[key];
      if (isRecord(saved) && saved.mp === undefined && move.mp !== undefined) saved.mp = move.mp;
      if (key === 'sb_alden' && isRecord(saved) && saved.effect === 'double-slash') {
        Object.assign(saved, structuredClone(move));
        continue;
      }
      if (isRecord(saved) && saved.effect === move.effect && saved.waveHitFx === undefined && move.waveHitFx) {
        saved.waveHitFx = structuredClone(move.waveHitFx);
      }
      // Older Studio saves store whole moves without the new single-target timing fields.
      if (!isRecord(saved) || saved.effect !== move.effect ||
          saved.hitDelay !== undefined || saved.waveTimes !== undefined) continue;
      if (move.hitDelay !== undefined) saved.hitDelay = move.hitDelay;
      if (move.waveTimes) {
        saved.waveTimes = [...move.waveTimes];
        if (move.waveWeights) saved.waveWeights ??= [...move.waveWeights];
        if (move.hitFx) saved.hitFx ??= [...move.hitFx];
        if (move.shakes) saved.shakes ??= structuredClone(move.shakes);
        if (key === 'knife_slice' && saved.hits === 2) delete saved.hits;
      } else if (move.hitFx && saved.hitFx === undefined) {
        saved.hitFx = [...move.hitFx];
      }
    }
  }
  if (isRecord(overrides.ENEMY_MOVES)) {
    for (const [key, move] of Object.entries(defaults.ENEMY_MOVES)) {
      if (!Object.hasOwn(data.ENEMY_MOVES, key) && !removed['ENEMY_MOVES:' + key]) data.ENEMY_MOVES[key] = structuredClone(move);
    }
  }
  if (isRecord(overrides.ENEMY_TEMPLATES)) {
    for (const [key, enemy] of Object.entries(defaults.ENEMY_TEMPLATES)) {
      if (!Object.hasOwn(data.ENEMY_TEMPLATES, key)) data.ENEMY_TEMPLATES[key] = structuredClone(enemy);
    }
  }
  if (isRecord(overrides.ITEMS)) {
    for (const [key, item] of Object.entries(defaults.ITEMS)) {
      if (!Object.hasOwn(data.ITEMS, key) && !removed['ITEMS:' + key]) data.ITEMS[key] = structuredClone(item);
    }
  }
  if (isRecord(overrides.ZONES)) {
    for (const [key, zone] of Object.entries(defaults.ZONES)) {
      if (!Object.hasOwn(data.ZONES, key)) data.ZONES[key] = structuredClone(zone);
    }
  }
  const { HEROES: heroes, ABILITIES: abilities, ENEMY_MOVES: moves, ROUNDS: rounds, ZONES: zones,
    ITEMS: items, ENEMY_TEMPLATES: templates, GEAR_FOLDERS: gearFolders } = data;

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
    const defHero = defaults.HEROES.find((h) => h.id === hero?.id);
    if (isRecord(hero?.loadout)) {
      if (hero.loadout.gloves === 'gloves_ronin_haori') hero.loadout.gloves = 'gloves_ronin_leather';
      if (hero.loadout.shoes === 'shoes_ronin_haori') hero.loadout.shoes = 'shoes_ronin_waraji';
      hero.loadout.gloves ??= defHero?.loadout?.gloves ?? 'gloves_knight_cobalt';
      hero.loadout.shoes ??= defHero?.loadout?.shoes ?? 'shoes_knight_cobalt';
    }
    requireData(checkUnit(hero) && idValid(hero.id) && name(hero.job) && ['Front', 'Back'].includes(hero.row) &&
      whole(hero.attack, 0, 100000) && whole(hero.magic, 0, 100000) &&
      optional(hero.mp, (v) => whole(v, 1, 9999)) &&
      inRange(hero.x, 0, 270) && inRange(hero.y, 0, 480) &&
      optional(hero.wideX, (v) => inRange(v, 0, 480)) && optional(hero.wideY, (v) => inRange(v, 0, 270)) &&
      HERO_ART.includes(hero.sprite) && HERO_ART.includes(hero.portrait) &&
      isRecord(hero.loadout) && Object.entries(DOLL_CATALOG).every(([slot, options]) =>
        options.some(({ id }) => id === hero.loadout[slot])) &&
      optional(hero.unequipped, (keys) => Array.isArray(keys) && keys.every(idValid)) &&
      Array.isArray(hero.skills) && hero.skills.every((key) => known(abilities, key) && !abilities[key].cost) &&
      Array.isArray(hero.souls ?? []) && (hero.souls ?? []).every((key) => known(abilities, key) && abilities[key].cost),
    'Invalid hero: ' + (hero?.id ?? 'missing ID') + '.');
    hero.mp ??= defHero?.mp ?? 180;
    if (defHero?.wideX !== undefined && hero.wideX === undefined) hero.wideX = defHero.wideX;
    if (defHero?.wideY !== undefined && hero.wideY === undefined) hero.wideY = defHero.wideY;
    hero.souls ??= (Array.isArray(hero.commands) ? hero.commands : []).filter((key) => known(abilities, key) && abilities[key].cost);
    const missingShared = sharedNewSkills.filter((key) => known(abilities, key) && !abilities[key].cost &&
      !hero.skills.includes(key) && !hero.unequipped?.includes(key));
    if (missingShared.length) hero.skills = [...hero.skills, ...missingShared];
    hero.commands = [...new Set(['attack', 'defend', ...hero.skills, ...hero.souls])];
  }

  requireData(isRecord(templates) && Object.keys(templates).length, 'At least one monster template is required.');
  for (const [key, enemy] of Object.entries(templates)) {
    requireData(idValid(key) && checkUnit(enemy) && MOB_ART.includes(enemy.sprite) && whole(enemy.loot, 0, 999) &&
      textList(enemy.weak) && textList(enemy.resist) && optional(enemy.boss, (v) => typeof v === 'boolean') &&
      optional(enemy.level, (v) => words(v, 24)) &&
      optional(enemy.ultimate, (v) => known(moves, v)) &&
      Array.isArray(enemy.ai) && enemy.ai.length > 0 && enemy.ai.length <= 100 &&
      enemy.ai.every((move) => known(moves, move)), 'Invalid monster: ' + key + '. Choose at least one AI move.');
  }
  for (const [key, move] of Object.entries(moves)) {
    if (move.summon) {
      requireData(move.summon.pool.every((tplId) => known(templates, tplId)),
        'Move "' + key + '" references an unknown summoned monster template.');
    }
  }

  const checkRoundsList = (list) => {
    requireData(Array.isArray(list) && list.length > 0 && list.length <= 30, 'Use 1?30 rounds.');
    for (const round of list) {
      requireData(isRecord(round) && name(round.name) && ['bridge', 'sanctum', 'forest', 'mire', 'caverns', 'passage', 'ruins', 'sentinel_ruins', 'classic'].includes(round.stage) &&
        optional(round.folder, (v) => words(v, 48)) &&
        Array.isArray(round.enemies) && round.enemies.length > 0 && round.enemies.length <= 12, 'Each round needs a name, a stage and 1?12 monsters.');
      for (const enemy of round.enemies) {
        requireData(isRecord(enemy) && known(templates, enemy.template) && optional(enemy.hp, (v) => whole(v, 1, 1000000)) &&
          inRange(enemy.x, 0, 270) && inRange(enemy.y, 0, 480) &&
          inRange(enemy.wideX, 0, 480) && inRange(enemy.wideY, 0, 270), 'Invalid monster placement in ' + round.name + '.');
      }
    }
  };
  checkRoundsList(rounds);
  requireData(isRecord(zones) && Object.keys(zones).length > 0, 'At least one zone is required.');
  for (const [zKey, zone] of Object.entries(zones)) {
    requireData(idValid(zKey) && isRecord(zone) && zone.id === zKey && name(zone.title), 'Invalid zone: ' + zKey + '.');
    checkRoundsList(zone.rounds);
  }
  if (!isRecord(overrides.ZONES) && overrides.ROUNDS && zones[activeZoneId]) {
    zones[activeZoneId].rounds = structuredClone(rounds);
  }

  requireData(isRecord(items), 'Items must be an item catalog.');
  for (const [key, item] of Object.entries(items)) {
    requireData(idValid(key) && isRecord(item) && item.id === key && name(item.name) && words(item.desc, 240) &&
      optional(item.folder, (v) => words(v, 48)) &&
      optional(item.rarity, (v) => ITEM_RARITIES.includes(v)) &&
      optional(item.icon, (v) => ITEM_ICONS.includes(v)) &&
      ITEM_KINDS.includes(item.kind) && whole(item.qty, 0, 999) &&
      whole(item.power, 1, item.kind === 'revive' ? 100 : item.kind === 'aegis' ? 300 : 100000), 'Invalid item: ' + key + '.');
  }

  requireData(isRecord(data.FOLDERS) && Object.entries(data.FOLDERS).every(([key, folders]) =>
    /^(Heroes|Skills|Monsters|Items|Gear:(weapon|outfit|headgear|cape|gloves|shoes|hair)|Rounds:.+)$/.test(key) &&
      Array.isArray(folders) && folders.every((folder) => words(folder, 48)) &&
      new Set(folders).size === folders.length), 'Invalid Studio folders.');
  requireData(isRecord(gearFolders), 'Gear folders must be a folder map.');
  for (const [key, folder] of Object.entries(gearFolders)) {
    const parts = key.split(':');
    requireData(parts.length === 2 && known(DOLL_CATALOG, parts[0]) &&
      DOLL_CATALOG[parts[0]].some(({ id }) => id === parts[1]) && words(folder, 48),
    'Invalid gear folder: ' + key + '.');
  }
  return data;
}

export function applyGameData(overrides) {
  const data = validateGameData(overrides);
  ({ HEROES, ABILITIES, ENEMY_MOVES, ITEMS, ENEMY_TEMPLATES, ZONES, ROUNDS: roundSpecs, GEAR_FOLDERS, FOLDERS, STUDIO_REMOVED } = data);
  if (ZONES[activeZoneId]) roundSpecs = structuredClone(ZONES[activeZoneId].rounds);
  rebuildRounds();
}

function rebuildRounds() {
  ROUNDS = roundSpecs.map((round) => ({
    ...round,
    enemies: round.enemies.map(({ template, hp, x, y, wideX, wideY }) => ({
      ...ENEMY_TEMPLATES[template], ...(hp === undefined ? {} : { hp }), x, y, wideX, wideY,
    })),
  }));
}

export function selectZone(zoneId) {
  const zone = ZONES[zoneId];
  if (!zone) return false;
  activeZoneId = zone.id;
  roundSpecs = structuredClone(zone.rounds);
  rebuildRounds();
  return true;
}

applyGameData();

/**
 * Filters mob rig edits against `source` so stale mob IDs, mismatched dimensions/layers,
 * unknown bone/clip keys, and out-of-range pivots/durations are stripped before applying.
 */
export function sanitizeMobEdits(source, edits) {
  if (edits === undefined || edits === null || !isRecord(edits) || !isRecord(source)) return null;
  const filtered = {};
  for (const [id, changes] of Object.entries(edits)) {
    const base = known(source, id) ? source[id] : null;
    if (!isRecord(base) || !isRecord(changes)) continue;
    if (changes.size !== undefined && (!Array.isArray(changes.size) || !Array.isArray(base.size) ||
        changes.size.length !== base.size.length || changes.size.some((value, i) => value !== base.size[i]))) continue;
    if (changes.layers !== undefined && (!Array.isArray(changes.layers) || !Array.isArray(base.layers) ||
        changes.layers.join('|') !== base.layers.join('|'))) continue;
    const bones = {};
    if (isRecord(changes.bones) && isRecord(base.bones)) {
      for (const [key, change] of Object.entries(changes.bones)) {
        const pivot = change?.pivot;
        if (known(base.bones, key) && Array.isArray(pivot) && pivot.length === 2 &&
            pivot.every((value) => inRange(value, -256, 512))) {
          bones[key] = { pivot: pivot.slice() };
        }
      }
    }
    const clips = {};
    if (isRecord(changes.clips) && isRecord(base.clips)) {
      for (const [key, change] of Object.entries(changes.clips)) {
        if (known(base.clips, key) && inRange(change?.duration, .05, 30)) {
          clips[key] = { duration: change.duration };
        }
      }
    }
    filtered[id] = {
      bones,
      clips,
      ...(typeof changes.emberStyle === 'string' && changes.emberStyle ? { emberStyle: changes.emberStyle } : {}),
    };
  }
  return filtered;
}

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
    if (typeof changes.emberStyle === 'string' && changes.emberStyle) {
      manifest[id].emberStyle = changes.emberStyle;
    }
  }
  return manifest;
}

export function rateMedals({ actions, damage, bossIce }) {
  const scale = Math.max(1, ROUNDS.length / 3);
  return [
    { label: 'Actions Taken', value: actions, medals: actions <= Math.round(27 * scale) ? 3 : actions <= Math.round(36 * scale) ? 2 : 1 },
    { label: 'Damage Taken', value: damage, medals: damage <= Math.round(6500 * scale) ? 3 : damage <= Math.round(10500 * scale) ? 2 : 1 },
    { label: 'Boss Ice Weakness', value: bossIce, medals: Math.min(3, bossIce) },
  ];
}

export const PROGRESSION_STORAGE_KEY = 'chronicle_keeper_progression_v1';

export function expForNextLevel(level) {
  const lv = Math.max(1, Math.floor(level || 1));
  return Math.round(180 + (lv - 1) * 100 + Math.pow(lv - 1, 1.4) * 30);
}

export function masteryForNextRank(rank) {
  const r = Math.max(1, Math.floor(rank || 1));
  return 80 + (r - 1) * 40;
}

const ROLE_STAT_GROWTH = {
  Knight: { hp: 160, attack: 18, magic: 6, def: 0.004, res: 0.002 },
  Paladin: { hp: 165, attack: 18, magic: 12, def: 0.005, res: 0.004 },
  'Black Mage': { hp: 95, attack: 8, magic: 24, def: 0.002, res: 0.004 },
  Dragoon: { hp: 135, attack: 22, magic: 10, def: 0.003, res: 0.002 },
  'White Mage': { hp: 105, attack: 9, magic: 20, def: 0.002, res: 0.004 },
  Samurai: { hp: 140, attack: 23, magic: 9, def: 0.003, res: 0.002 },
  Ranger: { hp: 125, attack: 21, magic: 11, def: 0.002, res: 0.003 },
};

export function roleStatGrowth(hero) {
  return ROLE_STAT_GROWTH[hero?.job] ?? { hp: 120, attack: 16, magic: 12, def: 0.003, res: 0.003 };
}

export function formatStatDelta(hero, levelsGained) {
  if (!levelsGained || levelsGained <= 0) return null;
  const g = roleStatGrowth(hero);
  const hp = Math.round(g.hp * levelsGained);
  const atk = Math.round(g.attack * levelsGained);
  const mag = Math.round(g.magic * levelsGained);
  if (mag > atk) return `+${hp} HP · +${mag} MAG`;
  return `+${hp} HP · +${atk} ATK`;
}

export function getWeaponLabel(weaponId) {
  return DOLL_CATALOG.weapon.find((w) => w.id === weaponId)?.label ?? weaponId ?? 'Weapon';
}

function parseEnemyLevelNum(enemy) {
  if (typeof enemy?.level === 'string') {
    const m = enemy.level.match(/\d+/);
    if (m) return Number(m[0]);
  }
  return Math.max(1, Math.round((enemy?.hp ?? 1500) / 380));
}

export function getEnemyExp(enemy) {
  const lvl = parseEnemyLevelNum(enemy);
  const loot = enemy?.loot ?? 1;
  return Math.round(28 + lvl * 8 + loot * 10 + (enemy?.boss ? 140 : 0));
}

export function getEnemyMastery(enemy) {
  const loot = enemy?.loot ?? 1;
  return Math.round(6 + loot * 3 + (enemy?.boss ? 16 : 0));
}

export function getEnemyDrops(enemy, random = Math.random) {
  const drops = [];
  const lootTier = enemy?.loot ?? 1;
  const sprite = String(enemy?.sprite ?? '');
  const isAsh = sprite.includes('imp') || sprite.includes('cinder') || sprite.includes('ignis') || sprite.includes('pyre') || sprite.includes('ashen');
  if (enemy?.boss) {
    drops.push(isAsh ? 'ashen_ember' : 'sunlit_relic');
    drops.push('hi_potion');
    if (random() < 0.75) drops.push(random() < 0.5 ? 'ether' : 'phoenix_down');
    return drops;
  }
  if (lootTier >= 3) {
    if (random() < 0.55) drops.push('hi_potion');
    if (random() < 0.45) drops.push(isAsh ? 'ashen_ember' : 'glade_moss_shard');
    if (random() < 0.25) drops.push(random() < 0.5 ? 'ether' : 'aegis_tonic');
  } else if (lootTier === 2) {
    if (random() < 0.55) drops.push('potion');
    if (random() < 0.35) drops.push(isAsh ? 'ashen_ember' : 'glade_moss_shard');
    if (random() < 0.18) drops.push('ether');
  } else {
    if (random() < 0.5) drops.push('potion');
    if (random() < 0.2) drops.push('glade_moss_shard');
  }
  return drops;
}

export function defaultProgression() {
  const heroes = {};
  for (const h of HEROES) {
    const weaponId = h.loadout?.weapon;
    heroes[h.id] = {
      level: 1,
      exp: 0,
      weaponMastery: weaponId ? { [weaponId]: { rank: 1, xp: 0 } } : {},
    };
  }
  const inventory = {};
  for (const item of Object.values(ITEMS)) {
    inventory[item.id] = item.qty ?? 0;
  }
  return { gold: 0, inventory, heroes };
}

export function loadProgression() {
  const fallback = defaultProgression();
  if (typeof localStorage === 'undefined') return fallback;
  try {
    const raw = localStorage.getItem(PROGRESSION_STORAGE_KEY);
    if (!raw) return fallback;
    const parsed = JSON.parse(raw);
    if (!isRecord(parsed)) return fallback;
    const out = {
      gold: typeof parsed.gold === 'number' && Number.isFinite(parsed.gold) && parsed.gold >= 0 ? Math.floor(parsed.gold) : 0,
      inventory: { ...fallback.inventory },
      heroes: { ...fallback.heroes },
    };
    if (isRecord(parsed.inventory)) {
      for (const [id, qty] of Object.entries(parsed.inventory)) {
        if (typeof qty === 'number' && Number.isFinite(qty) && qty >= 0) {
          out.inventory[id] = Math.floor(qty);
        }
      }
    }
    if (isRecord(parsed.heroes)) {
      for (const [id, h] of Object.entries(parsed.heroes)) {
        if (!isRecord(h)) continue;
        const level = typeof h.level === 'number' && h.level >= 1 ? Math.floor(h.level) : 1;
        const exp = typeof h.exp === 'number' && h.exp >= 0 ? Math.floor(h.exp) : 0;
        const weaponMastery = {};
        if (isRecord(h.weaponMastery)) {
          for (const [wId, wm] of Object.entries(h.weaponMastery)) {
            if (isRecord(wm)) {
              weaponMastery[wId] = {
                rank: typeof wm.rank === 'number' && wm.rank >= 1 ? Math.floor(wm.rank) : 1,
                xp: typeof wm.xp === 'number' && wm.xp >= 0 ? Math.floor(wm.xp) : 0,
              };
            }
          }
        }
        out.heroes[id] = { level, exp, weaponMastery };
      }
    }
    return out;
  } catch {
    return fallback;
  }
}

export function saveProgression(prog) {
  if (typeof localStorage === 'undefined' || !prog) return;
  try {
    localStorage.setItem(PROGRESSION_STORAGE_KEY, JSON.stringify(prog));
  } catch {
    // Ignore storage quota errors cleanly
  }
}

export function resetProgression() {
  const fresh = defaultProgression();
  saveProgression(fresh);
  return fresh;
}

export function applyVictoryProgression(prog, summary) {
  const next = prog ? structuredClone(prog) : defaultProgression();
  if (!summary) return next;
  next.gold = (next.gold ?? 0) + (summary.goldEarned ?? 0);
  next.inventory ??= {};
  for (const drop of summary.items ?? []) {
    next.inventory[drop.id] = (next.inventory[drop.id] ?? 0) + (drop.qty ?? 1);
  }
  next.heroes ??= {};
  for (const h of summary.heroes ?? []) {
    const entry = next.heroes[h.id] ?? { level: 1, exp: 0, weaponMastery: {} };
    entry.level = h.lvlAfter;
    entry.exp = h.expAfter;
    if (h.weaponId) {
      entry.weaponMastery ??= {};
      entry.weaponMastery[h.weaponId] = { rank: h.rankAfter, xp: h.mastAfter };
    }
    next.heroes[h.id] = entry;
  }
  saveProgression(next);
  return next;
}
