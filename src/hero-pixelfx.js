// Chronicle Keeper — 120fps+ Modular Multi-Part Chronicle-48 (Sample B) PixelFX Hero Engine
// Renders swappable weapons, armor, pauldrons, heads/helms, capes/scarves, and boots on a crisp
// 124×80 pixel-native canvas with EPX 4× inverse-affine blitting, continuous cloth wave physics,
// natural 3/4 arm IK, and 4 unique weapon choreographies + additive bloom emission.

const TAU = Math.PI * 2;
export const HERO_RIG_FRAME = { width: 124, height: 80, ox: 46, oy: 19, footY: 69, pivotX: 74 };
const FW = HERO_RIG_FRAME.width;
const FH = HERO_RIG_FRAME.height;
const OX = HERO_RIG_FRAME.ox;
const OY = HERO_RIG_FRAME.oy;
const FOOT_Y = HERO_RIG_FRAME.footY;

export const HERO_CLIP_DURATIONS = {
  idle: 1.85,
  ready: 1.40,
  attack: 0.94,
  triple_slash: 1.96,
  holy_smite: 1.55,
  ice_fang: 4.30,
  pyre_cleave: 2.65,
  pilfer: 3.20,
  sovereign_blade: 3.25,
  cross_blade_reckoning: 3.60,
  iaijutsu_gale: 4.00,
  windbreaker: 2.70,
  comet_shower: 2.55,
  ancient_magic: 3.20,
  grand_trinity: 3.80,
  cast: 1.25,
  defend: 0.90,
  hurt: 0.44,
  kneel: 1.75,
  ko: 0.65,
  victory: 2.20,
  // 10 Perspective-Shift Ronin Moves (Cloudia Archive Study)
  ronin_gran_ride: 1.65,
  ronin_void_draw: 1.65,
  ronin_blitz_gale: 1.35,
  ronin_crimson_spin: 1.45,
  ronin_rising_dragon: 1.55,
  ronin_cyclone_vortex: 1.75,
  ronin_xcross_fang: 1.60,
  ronin_inverted_moon: 1.70,
  ronin_sky_plunge: 1.80,
  ronin_ground_lunge: 1.40,
  ronin_heavens_verdict: 2.60,
};

const clamp = (v, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (a, b, x) => {
  const t = clamp((x - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const easeOutQuad = (x) => 1 - (1 - clamp(x)) * (1 - clamp(x));
const seg = (t, a, b) => clamp((t - a) / (b - a));
const packRGBA = (r, g, b, a = 255) => ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
const C_OUTLINE = packRGBA(8, 6, 22, 255);

export const HERO_SKIN_TONES = {
  alden: {
    skFD: packRGBA(134, 93, 83), skFM: packRGBA(180, 128, 103), skFL: packRGBA(235, 182, 141),
    skBD: packRGBA(108, 72, 58), skBM: packRGBA(154, 108, 84),  skBL: packRGBA(202, 146, 119),
  },
  ronin: {
    skFD: packRGBA(141, 100, 86), skFM: packRGBA(173, 121, 97), skFL: packRGBA(193, 139, 112),
    skBD: packRGBA(110, 66, 49),  skBM: packRGBA(148, 96, 76),  skBL: packRGBA(164, 108, 78),
  },
  sera: {
    skFD: packRGBA(148, 94, 73), skFM: packRGBA(224, 152, 108), skFL: packRGBA(247, 188, 143),
    skBD: packRGBA(114, 74, 58), skBM: packRGBA(162, 97, 68),   skBL: packRGBA(188, 128, 98),
  },
  kael: {
    skFD: packRGBA(136, 101, 83), skFM: packRGBA(182, 130, 102), skFL: packRGBA(232, 180, 145),
    skBD: packRGBA(105, 69, 58),  skBM: packRGBA(158, 112, 88),  skBL: packRGBA(202, 152, 122),
  },
  lyra: {
    skFD: packRGBA(189, 121, 91), skFM: packRGBA(203, 131, 97),  skFL: packRGBA(240, 172, 127),
    skBD: packRGBA(125, 79, 68),  skBM: packRGBA(189, 121, 91),  skBL: packRGBA(229, 168, 129),
  },
  rowan: {
    skFD: packRGBA(166, 114, 92), skFM: packRGBA(194, 133, 105), skFL: packRGBA(238, 178, 136),
    skBD: packRGBA(77, 50, 43),   skBM: packRGBA(108, 70, 57),   skBL: packRGBA(122, 77, 61),
  },
  vex: {
    skFD: packRGBA(101, 74, 73), skFM: packRGBA(134, 94, 84),   skFL: packRGBA(167, 116, 96),
    skBD: packRGBA(72, 53, 57),  skBM: packRGBA(114, 76, 67),   skBL: packRGBA(134, 92, 76),
  },
  lucian: {
    skFD: packRGBA(180, 124, 92), skFM: packRGBA(194, 131, 101), skFL: packRGBA(247, 201, 160),
    skBD: packRGBA(148, 100, 74), skBM: packRGBA(180, 124, 92),  skBL: packRGBA(224, 178, 148),
  },
};

export const GLOVE_PALETTES = {
  knight_cobalt: {
    forearmGlove: true,
    coveredHand: true,
    skinRatioNear: 0.08,
    skinRatioFar: 0.08,
    shCapNear: 0.14,
    shCapFar: 0.06,
    brFD: packRGBA(32, 46, 88),   brFM: packRGBA(62, 84, 132),  brF: packRGBA(126, 146, 174), brFL: packRGBA(182, 200, 224), brFL2: packRGBA(78, 112, 186),
    brBD: packRGBA(22, 30, 62),   brBM: packRGBA(46, 62, 102),  brB: packRGBA(96, 114, 142),  brBL: packRGBA(144, 162, 186),
    cuffTrim: packRGBA(78, 112, 186),
  },
  shadowblade_obsidian: {
    forearmGlove: true,
    coveredHand: false,
    skinRatioNear: 0.28,
    skinRatioFar: 0.24,
    shCapNear: 0.14,
    shCapFar: 0.06,
    brFD: packRGBA(14, 15, 22),   brFM: packRGBA(20, 22, 30),   brF: packRGBA(30, 33, 44),    brFL: packRGBA(46, 50, 66),    brFL2: packRGBA(186, 198, 218),
    brBD: packRGBA(12, 13, 20),   brBM: packRGBA(18, 20, 28),   brB: packRGBA(26, 28, 38),    brBL: packRGBA(40, 44, 58),
    cuffTrim: packRGBA(186, 198, 218),
  },
  paladin_silver: {
    forearmGlove: true,
    coveredHand: true,
    skinRatioNear: 0.08,
    skinRatioFar: 0.08,
    shCapNear: 0.14,
    shCapFar: 0.06,
    brFD: packRGBA(55, 58, 78),   brFM: packRGBA(124, 129, 142), brF: packRGBA(155, 160, 172), brFL: packRGBA(181, 186, 194), brFL2: packRGBA(171, 138, 82),
    brBD: packRGBA(37, 28, 28),   brBM: packRGBA(76, 78, 100),   brB: packRGBA(125, 131, 147), brBL: packRGBA(172, 178, 188),
    cuffTrim: packRGBA(171, 138, 82),
  },
  ranger_leather: {
    forearmGlove: false,
    coveredHand: false,
    exposedWristSkin: true,
    brFD: packRGBA(88, 54, 30),   brFM: packRGBA(136, 86, 44),  brF: packRGBA(178, 120, 62),  brFL: packRGBA(214, 158, 86),  brFL2: packRGBA(206, 168, 72),
    brBD: packRGBA(68, 42, 24),   brBM: packRGBA(108, 68, 36),  brB: packRGBA(142, 96, 50),   brBL: packRGBA(176, 130, 70),
    cuffTrim: packRGBA(206, 168, 72),
  },
  ronin_leather: {
    forearmGlove: false,
    coveredHand: false,
    brFD: packRGBA(72, 22, 26),   brFM: packRGBA(122, 38, 34),  brF: packRGBA(168, 62, 46),   brFL: packRGBA(206, 96, 68),   brFL2: packRGBA(184, 52, 48),
    brBD: packRGBA(52, 16, 20),   brBM: packRGBA(92, 28, 28),   brB: packRGBA(132, 48, 36),   brBL: packRGBA(166, 76, 54),
    cuffTrim: packRGBA(184, 52, 48),
  },
  archmage_indigo: {
    forearmGlove: false,
    coveredHand: true,
    brFD: packRGBA(28, 30, 74),   brFM: packRGBA(46, 54, 120),  brF: packRGBA(72, 86, 162),   brFL: packRGBA(116, 134, 208), brFL2: packRGBA(224, 180, 82),
    brBD: packRGBA(20, 22, 54),   brBM: packRGBA(36, 42, 92),   brB: packRGBA(56, 68, 128),   brBL: packRGBA(92, 108, 172),
    cuffTrim: packRGBA(224, 180, 82),
  },
  dragoon_emerald: {
    forearmGlove: false,
    coveredHand: true,
    brFD: packRGBA(18, 48, 42),   brFM: packRGBA(34, 88, 68),   brF: packRGBA(62, 134, 98),   brFL: packRGBA(172, 206, 198), brFL2: packRGBA(188, 204, 214),
    brBD: packRGBA(14, 36, 32),   brBM: packRGBA(26, 68, 54),   brB: packRGBA(48, 104, 78),   brBL: packRGBA(134, 162, 160),
    cuffTrim: packRGBA(188, 204, 214),
  },
  cleric_ivory: {
    forearmGlove: false,
    coveredHand: true,
    brFD: packRGBA(146, 126, 108), brFM: packRGBA(198, 178, 146), brF: packRGBA(234, 218, 186), brFL: packRGBA(252, 244, 224), brFL2: packRGBA(196, 142, 62),
    brBD: packRGBA(116, 98, 86),   brBM: packRGBA(162, 144, 118), brB: packRGBA(198, 182, 152), brBL: packRGBA(228, 214, 186),
    cuffTrim: packRGBA(154, 36, 62),
  },
};

export const SHOE_PALETTES = {
  knight_cobalt: {
    cuffTrim: [59, 69, 88],
    dark: [45, 50, 64],
    mid: [86, 92, 104],
    lit: [125, 133, 143],
    hi: [170, 179, 188],
  },
  ranger_woodland: {
    cuffTrim: [108, 73, 58],
    dark: [34, 22, 27],
    mid: [76, 48, 40],
    lit: [113, 76, 59],
    hi: [138, 96, 70],
  },
  shadowblade_obsidian: {
    cuffTrim: [64, 68, 80],
    dark: [18, 20, 32],
    mid: [36, 38, 50],
    lit: [54, 57, 66],
    hi: [78, 84, 96],
  },
  ronin_waraji: {
    cuffTrim: [139, 126, 111],
    dark: [27, 31, 47],
    mid: [58, 62, 81],
    lit: [112, 96, 79],
    hi: [159, 149, 131],
  },
  archmage_indigo: {
    cuffTrim: [88, 73, 64],
    dark: [28, 25, 34],
    mid: [57, 49, 49],
    lit: [79, 66, 59],
    hi: [96, 78, 66],
  },
  dragoon_emerald: {
    cuffTrim: [113, 129, 133],
    dark: [16, 33, 39],
    mid: [35, 72, 61],
    lit: [96, 117, 120],
    hi: [168, 180, 189],
  },
  cleric_ivory: {
    cuffTrim: [92, 71, 60],
    dark: [35, 27, 31],
    mid: [57, 42, 39],
    lit: [88, 67, 58],
    hi: [110, 87, 72],
  },
  paladin_silver: {
    cuffTrim: [171, 138, 82],
    dark: [45, 41, 63],
    mid: [113, 119, 138],
    lit: [155, 160, 172],
    hi: [208, 216, 218],
  },
};

const ARM_PALETTES = {
  ronin_haori: {
    fDark: packRGBA(20, 26, 60), fMid: packRGBA(39, 51, 93), fLit: packRGBA(50, 66, 109),
    bDark: packRGBA(20, 26, 58), bMid: packRGBA(28, 36, 74), bLit: packRGBA(39, 50, 90),
    brF: packRGBA(126, 75, 54), brFM: packRGBA(74, 47, 45), brFD: packRGBA(54, 36, 37), brFL: packRGBA(142, 91, 67),
    brB: packRGBA(106, 69, 52), brBM: packRGBA(73, 46, 39), brBD: packRGBA(36, 22, 27), brBL: packRGBA(138, 88, 64),
    skFD: packRGBA(141, 100, 86), skFM: packRGBA(173, 121, 97), skFL: packRGBA(193, 139, 112),
    skBD: packRGBA(110, 66, 49),  skBM: packRGBA(148, 96, 76), skBL: packRGBA(164, 108, 78),
  },
  alden_plate: {
    fDark: packRGBA(32, 38, 60), fMid: packRGBA(59, 69, 88), fLit: packRGBA(119, 125, 139),
    bDark: packRGBA(23, 26, 46), bMid: packRGBA(54, 62, 82), bLit: packRGBA(89, 94, 108),
    brF: packRGBA(109, 119, 130), brFM: packRGBA(59, 69, 88), brFD: packRGBA(34, 43, 74), brFL: packRGBA(125, 134, 146),
    brB: packRGBA(89, 94, 108), brBM: packRGBA(47, 50, 65), brBD: packRGBA(23, 26, 46), brBL: packRGBA(109, 119, 130),
    skFD: packRGBA(134, 93, 83), skFM: packRGBA(180, 128, 103), skFL: packRGBA(235, 182, 141),
    skBD: packRGBA(108, 72, 58), skBM: packRGBA(154, 108, 84), skBL: packRGBA(202, 146, 119),
  },
  sera_robes: {
    fDark: packRGBA(16, 33, 47), fMid: packRGBA(26, 46, 60), fLit: packRGBA(48, 95, 100),
    bDark: packRGBA(16, 33, 47), bMid: packRGBA(22, 40, 53), bLit: packRGBA(35, 69, 80),
    brF: packRGBA(98, 65, 56), brFM: packRGBA(48, 95, 100), brFD: packRGBA(32, 23, 37), brFL: packRGBA(123, 111, 75),
    brB: packRGBA(74, 59, 44), brBM: packRGBA(44, 44, 43), brBD: packRGBA(26, 46, 60), brBL: packRGBA(99, 82, 65),
    skFD: packRGBA(148, 94, 73), skFM: packRGBA(224, 152, 108), skFL: packRGBA(247, 188, 143),
    skBD: packRGBA(114, 74, 58), skBM: packRGBA(162, 97, 68), skBL: packRGBA(188, 128, 98),
  },
  kael_scale: {
    fDark: packRGBA(14, 31, 37), fMid: packRGBA(24, 51, 49), fLit: packRGBA(41, 70, 65),
    bDark: packRGBA(16, 31, 37), bMid: packRGBA(24, 39, 42), bLit: packRGBA(41, 71, 66),
    brF: packRGBA(146, 162, 172), brFM: packRGBA(85, 95, 105), brFD: packRGBA(53, 48, 54), brFL: packRGBA(213, 223, 229),
    brB: packRGBA(83, 90, 102), brBM: packRGBA(52, 59, 69), brBD: packRGBA(39, 38, 44), brBL: packRGBA(146, 162, 172),
    skFD: packRGBA(136, 101, 83), skFM: packRGBA(182, 130, 102), skFL: packRGBA(232, 180, 145),
    skBD: packRGBA(105, 69, 58), skBM: packRGBA(158, 112, 88), skBL: packRGBA(202, 152, 122),
  },
  lyra_vestments: {
    fDark: packRGBA(102, 92, 88), fMid: packRGBA(181, 160, 128), fLit: packRGBA(206, 189, 150),
    bDark: packRGBA(75, 63, 60), bMid: packRGBA(139, 118, 98), bLit: packRGBA(215, 200, 161),
    brF: packRGBA(168, 133, 88), brFM: packRGBA(89, 28, 45), brFD: packRGBA(54, 15, 41), brFL: packRGBA(191, 164, 115),
    brB: packRGBA(125, 79, 68), brBM: packRGBA(71, 22, 43), brBD: packRGBA(50, 19, 35), brBL: packRGBA(182, 137, 58),
    skFD: packRGBA(189, 121, 91), skFM: packRGBA(203, 131, 97), skFL: packRGBA(240, 172, 127),
    skBD: packRGBA(125, 79, 68), skBM: packRGBA(189, 121, 91), skBL: packRGBA(229, 168, 129),
  },
  rowan_leather: {
    fDark: packRGBA(34, 35, 36), fMid: packRGBA(50, 44, 55), fLit: packRGBA(65, 63, 56),
    bDark: packRGBA(36, 36, 33), bMid: packRGBA(62, 60, 51), bLit: packRGBA(91, 88, 70),
    brF: packRGBA(123, 82, 67), brFM: packRGBA(85, 53, 47), brFD: packRGBA(53, 34, 25), brFL: packRGBA(169, 119, 97),
    brB: packRGBA(119, 80, 66), brBM: packRGBA(77, 50, 43), brBD: packRGBA(45, 29, 31), brBL: packRGBA(132, 118, 96),
    skFD: packRGBA(166, 114, 92), skFM: packRGBA(194, 133, 105), skFL: packRGBA(238, 178, 136),
    skBD: packRGBA(77, 50, 43), skBM: packRGBA(108, 70, 57), skBL: packRGBA(122, 77, 61),
  },
  vex_stealth: {
    forearmGlove: true,
    skinRatioNear: 0.56,
    skinRatioFar: 0.46,
    shCapNear: 0.16,
    shCapFar: 0.05,
    fDark: packRGBA(114, 76, 66),  fMid: packRGBA(192, 133, 103), fLit: packRGBA(233, 176, 133),
    bDark: packRGBA(153, 97, 76),  bMid: packRGBA(210, 148, 113), bLit: packRGBA(232, 176, 135),
    brF: packRGBA(58, 60, 68),     brFM: packRGBA(36, 38, 49),    brFD: packRGBA(21, 22, 34),  brFL: packRGBA(124, 136, 151), brFL2: packRGBA(92, 95, 110),
    brB: packRGBA(56, 58, 72),     brBM: packRGBA(34, 36, 48),    brBD: packRGBA(19, 21, 36),  brBL: packRGBA(115, 125, 140),
    skFD: packRGBA(101, 74, 73),   skFM: packRGBA(134, 94, 84),   skFL: packRGBA(167, 116, 96),
    skBD: packRGBA(72, 53, 57),    skBM: packRGBA(114, 76, 67),   skBL: packRGBA(134, 92, 76),
  },
  paladin_silver: {
    fDark: packRGBA(55, 58, 78),   fMid: packRGBA(124, 129, 142), fLit: packRGBA(155, 160, 172),
    bDark: packRGBA(45, 41, 63),   bMid: packRGBA(115, 119, 133), bLit: packRGBA(172, 178, 188),
    brF: packRGBA(140, 145, 155),  brFM: packRGBA(76, 79, 94),    brFD: packRGBA(37, 28, 28),  brFL: packRGBA(181, 186, 194),
    brB: packRGBA(125, 131, 147),  brBM: packRGBA(76, 78, 100),   brBD: packRGBA(31, 21, 32),  brBL: packRGBA(172, 178, 188),
    skFD: packRGBA(129, 98, 71),  skFM: packRGBA(194, 131, 101), skFL: packRGBA(247, 201, 160),
    skBD: packRGBA(54, 47, 42),   skBM: packRGBA(125, 131, 147), skBL: packRGBA(172, 178, 188),
  },
  bare: {
    fDark: packRGBA(138, 86, 64), fMid: packRGBA(188, 132, 98), fLit: packRGBA(228, 176, 138),
    bDark: packRGBA(104, 64, 48), bMid: packRGBA(150, 102, 76), bLit: packRGBA(192, 140, 106),
    brF: packRGBA(188, 132, 98), brFL: packRGBA(228, 176, 138), brB: packRGBA(148, 100, 74), brBL: packRGBA(188, 132, 98),
    skFD: packRGBA(138, 86, 64), skFM: packRGBA(188, 132, 98), skFL: packRGBA(236, 186, 148),
    skBD: packRGBA(104, 64, 48), skBM: packRGBA(150, 102, 76), skBL: packRGBA(198, 148, 114),
  },
};

const WEAPON_META = {
  ronin_katana: {
    kind: 'sword', part: 'weapon_ronin_katana', bladeLen: 24, pivotX: 32, pivotY: 20, restDeg: 25.5,
    core: packRGBA(255, 253, 244), mid: packRGBA(248, 206, 124), outer: packRGBA(158, 198, 232), streak: packRGBA(232, 242, 255),
    glowRGB: [255, 212, 132], coolRGB: [130, 196, 255], sparkA: packRGBA(255, 248, 215), sparkB: packRGBA(242, 194, 112),
  },
  cobalt_sword: {
    kind: 'sword', part: 'weapon_cobalt_sword', bladeLen: 24, pivotX: 32, pivotY: 20, restDeg: 25.5,
    core: packRGBA(252, 254, 255), mid: packRGBA(158, 214, 255), outer: packRGBA(72, 126, 224), streak: packRGBA(224, 244, 255),
    glowRGB: [136, 206, 255], coolRGB: [88, 148, 255], sparkA: packRGBA(240, 250, 255), sparkB: packRGBA(126, 188, 255),
  },
  flame_brand: {
    kind: 'sword', part: 'weapon_flame_brand', bladeLen: 22, pivotX: 30, pivotY: 26, restDeg: 47.0, emissiveFire: true,
    core: packRGBA(255, 254, 232), mid: packRGBA(255, 168, 48), outer: packRGBA(224, 64, 28), streak: packRGBA(255, 224, 118),
    glowRGB: [255, 138, 44], coolRGB: [255, 86, 36], sparkA: packRGBA(255, 246, 178), sparkB: packRGBA(255, 118, 36),
  },
  holy_blade: {
    kind: 'sword', part: 'weapon_holy_blade', bladeLen: 27, pivotX: 30, pivotY: 26, restDeg: 45.0,
    core: packRGBA(255, 255, 246), mid: packRGBA(255, 224, 108), outer: packRGBA(224, 142, 24), streak: packRGBA(255, 246, 188),
    glowRGB: [255, 218, 88], coolRGB: [242, 162, 34], sparkA: packRGBA(255, 252, 220), sparkB: packRGBA(248, 190, 50),
  },
  sovereign_blade: {
    kind: 'sword', part: 'weapon_sovereign_blade', bladeLen: 31, pivotX: 34, pivotY: 31, restDeg: 45.0,
    core: packRGBA(255, 255, 248), mid: packRGBA(255, 218, 92), outer: packRGBA(82, 168, 255), streak: packRGBA(255, 248, 196),
    glowRGB: [255, 220, 96], coolRGB: [88, 178, 255], sparkA: packRGBA(255, 252, 224), sparkB: packRGBA(92, 188, 255),
  },
  royal_oath: {
    kind: 'sword', part: 'weapon_royal_oath', bladeLen: 26, pivotX: 32, pivotY: 20, restDeg: 46.5,
    core: packRGBA(255, 255, 248), mid: packRGBA(255, 228, 124), outer: packRGBA(188, 208, 238), streak: packRGBA(255, 248, 204),
    glowRGB: [255, 224, 112], coolRGB: [184, 212, 248], sparkA: packRGBA(255, 252, 232), sparkB: packRGBA(255, 212, 92),
  },
  frostfang: {
    kind: 'halberd', part: 'weapon_frostfang', bladeLen: 30, pivotX: 35, pivotY: 22, restDeg: 24.1, emissiveFrost: true,
    core: packRGBA(255, 255, 255), mid: packRGBA(120, 236, 255), outer: packRGBA(30, 130, 232), streak: packRGBA(212, 251, 255),
    glowRGB: [88, 224, 255], coolRGB: [36, 148, 245], sparkA: packRGBA(255, 255, 255), sparkB: packRGBA(120, 236, 255),
  },
  dragoon_halberd: {
    kind: 'halberd', part: 'weapon_dragoon_halberd', bladeLen: 29, pivotX: 35, pivotY: 22, restDeg: 24.1,
    core: packRGBA(246, 255, 252), mid: packRGBA(126, 246, 206), outer: packRGBA(36, 168, 126), streak: packRGBA(212, 255, 238),
    glowRGB: [104, 244, 192], coolRGB: [44, 186, 144], sparkA: packRGBA(236, 255, 246), sparkB: packRGBA(82, 232, 176),
  },
  sapphire_staff: {
    kind: 'arcane_staff', part: 'weapon_sapphire_staff', bladeLen: 20, pivotX: 30, pivotY: 22, restDeg: 24.7, emissiveOrb: 'sapphire',
    core: packRGBA(244, 252, 255), mid: packRGBA(108, 198, 255), outer: packRGBA(48, 108, 236), streak: packRGBA(210, 240, 255),
    glowRGB: [98, 186, 255], coolRGB: [58, 122, 255], sparkA: packRGBA(232, 248, 255), sparkB: packRGBA(92, 176, 255),
  },
  lunar_staff: {
    kind: 'lunar_staff', part: 'weapon_lunar_staff', bladeLen: 19, pivotX: 30, pivotY: 21, restDeg: 28.9, emissiveOrb: 'lunar',
    core: packRGBA(255, 254, 240), mid: packRGBA(255, 224, 128), outer: packRGBA(232, 158, 56), streak: packRGBA(255, 248, 204),
    glowRGB: [255, 218, 118], coolRGB: [255, 176, 78], sparkA: packRGBA(255, 252, 224), sparkB: packRGBA(255, 204, 96),
  },
  astral_staff: {
    kind: 'arcane_staff', part: 'weapon_astral_staff', bladeLen: 22, pivotX: 34, pivotY: 24, restDeg: 28.9, emissiveOrb: 'astral',
    core: packRGBA(255, 255, 255), mid: packRGBA(178, 210, 255), outer: packRGBA(114, 102, 214), streak: packRGBA(255, 238, 186),
    glowRGB: [188, 214, 255], coolRGB: [114, 102, 214], sparkA: packRGBA(255, 246, 204), sparkB: packRGBA(158, 196, 255),
  },
  hunting_bow: {
    kind: 'bow', part: 'weapon_hunting_bow', bladeLen: 18, pivotX: 10, pivotY: 23, restDeg: 0,
    topNock: [13, 6], botNock: [13, 37],
    core: packRGBA(255, 253, 232), mid: packRGBA(248, 204, 108), outer: packRGBA(142, 212, 112), streak: packRGBA(244, 252, 216),
    glowRGB: [255, 212, 112], coolRGB: [128, 208, 114], sparkA: packRGBA(255, 250, 214), sparkB: packRGBA(198, 228, 126),
  },
  scarlet_fangs: {
    kind: 'twin_daggers',
    part: 'weapon_scarlet_fangs_front', bladeLen: 18, pivotX: 18, pivotY: 20, restDeg: 48.0,
    offPart: 'weapon_scarlet_fangs_rear', offBladeLen: 18, offPivotX: 8, offPivotY: 9, offRestDeg: -180.0,
    core: packRGBA(255, 245, 248), mid: packRGBA(255, 66, 104), outer: packRGBA(168, 16, 54), streak: packRGBA(255, 198, 214),
    glowRGB: [255, 58, 96], coolRGB: [188, 20, 74], sparkA: packRGBA(255, 244, 248), sparkB: packRGBA(255, 76, 114),
  },
  shadow_daggers: {
    kind: 'twin_daggers',
    part: 'weapon_shadow_daggers_front', bladeLen: 14, pivotX: 16, pivotY: 14, restDeg: 36.0,
    offPart: 'weapon_shadow_daggers_rear', offBladeLen: 13, offPivotX: 8, offPivotY: 8, offRestDeg: -166.0,
    core: packRGBA(246, 250, 255), mid: packRGBA(186, 198, 224), outer: packRGBA(118, 86, 148), streak: packRGBA(232, 238, 255),
    glowRGB: [204, 184, 244], coolRGB: [132, 104, 188], sparkA: packRGBA(246, 242, 255), sparkB: packRGBA(192, 148, 232),
  },
};

const IDLE_ARM_MAP = {
  ronin_haori:    { kind: 'sword',   far: 'ronin_arm_far_idle', near: 'ronin_arm_near_idle' },
  alden_plate:    { kind: 'sword',   far: 'alden_arm_far_idle', near: 'alden_arm_near_idle' },
  sera_robes:     { kind: 'staff',   far: 'sera_arm_far_idle',  near: 'sera_arm_near_idle' },
  kael_scale:     { kind: 'halberd', far: 'kael_arm_far_idle',  near: 'kael_arm_near_idle' },
  lyra_vestments: { kind: 'staff',   far: 'lyra_arm_far_idle',  near: 'lyra_arm_near_idle' },
  rowan_leather:  { kind: 'bow',     far: 'rowan_arm_far_idle', near: 'rowan_arm_near_idle' },
  vex_stealth:    { kind: 'twin_daggers', far: 'vex_arm_far_idle', near: 'vex_arm_near_idle' },
  paladin_silver: { kind: 'sword',   tsuba: [-10, -8], far: 'lucian_arm_far_idle', near: 'lucian_arm_near_idle' },
};

const isStaffKind = (kind) => kind === 'arcane_staff' || kind === 'lunar_staff';
const isBowKind = (kind) => kind === 'bow';
const isDaggersKind = (kind) => kind === 'twin_daggers';

// ============================================================================
// EDITABLE POSE TEMPLATES — Tweak any pose values directly here!
// ============================================================================
export const POSE_TEMPLATES = {
  sword: {
    guard:       { hipDx: 0, hipDy: 0, torsoRot: 0, headRot: 0, ffX: OX + 19, ffLift: 0, bfX: OX + 39, bfLift: 0, cloakRot: 0, ribRot: 0, pauldFarRot: 0, pauldNearRot: 0, pauldDy: 0, tsubaX: -3.5, tsubaY: -7.0, bladeDeg: 25, farMode: 'far_outer_down', nearMode: 'near_back_down' },
    // Shared Sword "Before Attack" / Battle-Ready Stance (face & eyes clear!)
    ready:       { hipDx: 1.8, hipDy: 1.0, torsoRot: 4.8, headRot: -2.2, ffX: OX + 17.8, ffLift: 0, bfX: OX + 40.0, bfLift: 0, kneeDropF: 0.6, kneeDropB: 0.5, cloakRot: -12, ribRot: -17, pauldFarRot: 18, pauldNearRot: -14, pauldDy: -0.9, tsubaX: -10.8, tsubaY: -16.8, bladeDeg: 106, farMode: 'high_front', nearMode: 'near_back_down' },
    castChannel: { hipDx: 2.2, hipDy: 0.8, torsoRot: 6.2, headRot: -3.0, ffX: OX + 18.0, ffLift: 0, bfX: OX + 40.2, bfLift: 0, kneeDropF: 0.5, kneeDropB: 0.5, cloakRot: -18, ribRot: -24, pauldFarRot: 22, pauldNearRot: -16, pauldDy: -1.1, tsubaX: -11.4, tsubaY: -19.8, bladeDeg: 94, farMode: 'high_front', nearMode: 'near_back_down' },
    castRelease: { hipDx: -2.2, hipDy: 1.6, torsoRot: -6.5, headRot: 3.0, ffX: OX + 15.6, ffLift: 0, bfX: OX + 39.2, bfLift: 0, kneeDropF: 0.9, kneeDropB: 0.7, cloakRot: -24, ribRot: -30, pauldFarRot: -8, pauldNearRot: 6, pauldDy: 0, tsubaX: -13.5, tsubaY: -8.8, bladeDeg: 12, farMode: 'lunge_below', nearMode: 'near_back_down' },
    defend:      { hipDx: 1.5, hipDy: 2.9, torsoRot: -8.0, headRot: 3.8, ffX: OX + 15.6, ffLift: 0, bfX: OX + 39.4, bfLift: 0, kneeDropF: 1.4, kneeDropB: 1.2, cloakRot: 9, ribRot: 8, pauldFarRot: -6, pauldNearRot: 5, pauldDy: 0.4, tsubaX: -10.6, tsubaY: -8.6, bladeDeg: 78, farMode: 'far_outer_down', nearMode: 'near_back_down' },
    coil:        { hipDx: 2.2, hipDy: 1.4, torsoRot: 4.5, headRot: -2.0, ffX: OX + 19.2, ffLift: 0, bfX: OX + 40.0, bfLift: 0, kneeDropF: 0.7, kneeDropB: 0.9, cloakRot: 7, ribRot: 9, pauldFarRot: 8, pauldNearRot: -6, pauldDy: 0, tsubaX: -7.5, tsubaY: -12.8, bladeDeg: 58, farMode: 'far_outer_down', nearMode: 'near_back_down' },
    lift:        { hipDx: 3.0, hipDy: 1.2, torsoRot: 7.0, headRot: -2.6, ffX: OX + 19.0, ffLift: 0.6, bfX: OX + 40.2, bfLift: 0, kneeDropF: 0.5, kneeDropB: 0.8, cloakRot: 11, ribRot: 14, pauldFarRot: 20, pauldNearRot: -15, pauldDy: -1.1, tsubaX: -9.2, tsubaY: -20.8, bladeDeg: 102, farMode: 'high_front', nearMode: 'near_back_down' },
    high:        { hipDx: 3.8, hipDy: 1.1, torsoRot: 9.2, headRot: -3.4, ffX: OX + 18.2, ffLift: 1.4, bfX: OX + 40.4, bfLift: 0, kneeDropF: 0.3, kneeDropB: 0.8, cloakRot: 15, ribRot: 19, pauldFarRot: 28, pauldNearRot: -22, pauldDy: -1.8, tsubaX: -6.2, tsubaY: -26.2, bladeDeg: 138, farMode: 'high_front', nearMode: 'high_front' },
    flash:       { hipDx: -12.0, hipDy: 3.4, torsoRot: -15.5, headRot: 6.2, ffX: OX + 0.6, ffLift: 0, bfX: OX + 36.5, bfLift: 0, kneeDropF: 1.2, kneeDropB: 0.6, cloakRot: -29, ribRot: -38, pauldFarRot: -14, pauldNearRot: 12, pauldDy: 0, tsubaX: -16.0, tsubaY: -4.8, bladeDeg: -22.5, farMode: 'lunge_below', nearMode: 'lunge_below' },
    impact:      { hipDx: -13.8, hipDy: 3.8, torsoRot: -16.8, headRot: 7.2, ffX: OX - 0.8, ffLift: 0, bfX: OX + 36.5, bfLift: 0, kneeDropF: 1.4, kneeDropB: 0.7, cloakRot: -25, ribRot: -33, pauldFarRot: -16, pauldNearRot: 14, pauldDy: 0, tsubaX: -15.5, tsubaY: -4.0, bladeDeg: -25.5, farMode: 'lunge_below', nearMode: 'lunge_below' },
    hold:        { hipDx: -13.8, hipDy: 3.8, torsoRot: -14.8, headRot: 6.2, ffX: OX - 0.8, ffLift: 0, bfX: OX + 36.5, bfLift: 0, kneeDropF: 1.3, kneeDropB: 0.6, cloakRot: -10, ribRot: -14, pauldFarRot: -14, pauldNearRot: 10, pauldDy: 0, tsubaX: -14.8, tsubaY: -4.4, bladeDeg: -24.0, farMode: 'lunge_below', nearMode: 'lunge_below' },
    recoil:      { hipDx: -13.6, hipDy: 4.1, torsoRot: -15.8, headRot: 6.6, ffX: OX - 0.8, ffLift: 0, bfX: OX + 36.5, bfLift: 0, kneeDropF: 1.5, kneeDropB: 0.7, cloakRot: -5, ribRot: -7, pauldFarRot: -16, pauldNearRot: 12, pauldDy: 0.4, tsubaX: -14.8, tsubaY: -3.4, bladeDeg: -28.5, farMode: 'lunge_below', nearMode: 'lunge_below' },
    back:        { hipDx: -7.0, hipDy: 1.9, torsoRot: -6.0, headRot: 2.2, ffX: OX + 8.0, ffLift: 1.6, bfX: OX + 38.0, bfLift: 0, cloakRot: -5, ribRot: -7, pauldFarRot: -6, pauldNearRot: 4, pauldDy: 0, tsubaX: -9.8, tsubaY: -5.2, bladeDeg: -6, farMode: 'far_outer_down', nearMode: 'near_back_down' },
  },
  poleGuard: { hipDx: 0, hipDy: 0, torsoRot: 0, headRot: 0, ffX: OX + 19, ffLift: 0, bfX: OX + 39, bfLift: 0, cloakRot: 0, ribRot: 0, pauldFarRot: 0, pauldNearRot: 0, pauldDy: 0, tsubaX: -3.5, tsubaY: -7.0, bladeDeg: 22, farMode: 'far_outer_down', nearMode: 'near_back_down' },
  // Shared Staff-Wielder Mage Idle Pose (Sera & Lyra hold diagonal staves at exact restDeg!)
  staffGuard: {
    hipDx: 0, hipDy: 0, torsoRot: 0, headRot: 0,
    ffX: OX + 19, ffLift: 0, bfX: OX + 39, bfLift: 0,
    cloakRot: 0, ribRot: 0, pauldFarRot: 0, pauldNearRot: 0, pauldDy: 0,
    tsubaX: -3.5, tsubaY: -7.0, bladeDeg: 25,
    farMode: 'far_outer_down', nearMode: 'near_back_down',
  },
  // Shared Bow-Wielder Archer Idle Pose (zero-rotation 1:1 bow sharpness, quiver-ready right hand!)
  bowGuard: {
    hipDx: 0, hipDy: 0, torsoRot: 0, headRot: 0,
    ffX: OX + 19.0, ffLift: 0, bfX: OX + 39.0, bfLift: 0,
    cloakRot: 0, ribRot: 0, pauldFarRot: 0, pauldNearRot: 0, pauldDy: 0,
    tsubaX: -16.0, tsubaY: -10.5, bladeDeg: 0,
    handUpperOff: 0,
    nearHandPos: [-1.4, -7.2],
    farMode: 'far_outer_down', nearMode: 'near_back_down',
  },
  // Shared Twin-Dagger Idle & Combo Poses (exact 1:1 raw pixels at rest, razor-sharp cross-slashes!)
  daggerGuard: {
    hipDx: 0, hipDy: 0, torsoRot: 0, headRot: 0,
    ffX: OX + 19.0, ffLift: 0, bfX: OX + 39.0, bfLift: 0,
    cloakRot: 0, ribRot: 0, pauldFarRot: 0, pauldNearRot: 0, pauldDy: 0,
    tsubaX: -15.0, tsubaY: -9.0, bladeDeg: 36.0, handUpperOff: 0,
    offX: 13.0, offY: -1.0, offBladeDeg: -166.0, handLowerOff: 0,
    farMode: 'far_outer_down', nearMode: 'near_back_down',
  },
  daggers: {
    ready: {
      hipDx: 1.6, hipDy: 1.8, torsoRot: 3.5, headRot: -1.8,
      ffX: OX + 18.2, ffLift: 0, bfX: OX + 39.8, bfLift: 0,
      kneeDropF: 0.8, kneeDropB: 0.7,
      cloakRot: -12, ribRot: -16, pauldFarRot: 8, pauldNearRot: -6, pauldDy: -0.4,
      tsubaX: -13.2, tsubaY: -10.8, bladeDeg: 52, handUpperOff: 0,
      offX: 9.2, offY: -3.6, offBladeDeg: -158, handLowerOff: 0,
      farMode: 'far_outer_down', nearMode: 'near_back_down',
    },
    coil: {
      hipDx: 2.2, hipDy: 2.2, torsoRot: 5.5, headRot: -2.5,
      ffX: OX + 18.8, ffLift: 0, bfX: OX + 40.2, bfLift: 0,
      kneeDropF: 1.0, kneeDropB: 0.8,
      cloakRot: -10, ribRot: -14, pauldFarRot: 10, pauldNearRot: -8, pauldDy: -0.4,
      tsubaX: -8.5, tsubaY: -16.5, bladeDeg: 112, handUpperOff: 0,
      offX: 5.2, offY: -6.5, offBladeDeg: 42, handLowerOff: 0,
      farMode: 'high_front', nearMode: 'near_back_down',
    },
    slash1: {
      hipDx: -10.5, hipDy: 2.8, torsoRot: -14.0, headRot: 5.8,
      ffX: OX + 2.0, ffLift: 0, bfX: OX + 36.5, bfLift: 0,
      kneeDropF: 0.9, kneeDropB: 0.4,
      cloakRot: -28, ribRot: -36, pauldFarRot: -12, pauldNearRot: 12, pauldDy: 0,
      tsubaX: -14.5, tsubaY: -5.8, bladeDeg: -22, handUpperOff: 0,
      offX: 4.5, offY: -16.5, offBladeDeg: 108, handLowerOff: 0,
      farMode: 'lunge_below', nearMode: 'high_front',
    },
    cock2: {
      hipDx: -11.2, hipDy: 3.0, torsoRot: -13.0, headRot: 5.4,
      ffX: OX + 1.5, ffLift: 0, bfX: OX + 36.5, bfLift: 0,
      kneeDropF: 1.0, kneeDropB: 0.5,
      cloakRot: -24, ribRot: -30, pauldFarRot: -10, pauldNearRot: 14, pauldDy: 0,
      tsubaX: -12.5, tsubaY: -4.8, bladeDeg: -26, handUpperOff: 0,
      offX: 3.5, offY: -17.5, offBladeDeg: 118, handLowerOff: 0,
      farMode: 'lunge_below', nearMode: 'high_front',
    },
    slash2: {
      hipDx: -12.4, hipDy: 3.3, torsoRot: -15.5, headRot: 6.5,
      ffX: OX + 0.4, ffLift: 0, bfX: OX + 36.2, bfLift: 0,
      kneeDropF: 1.1, kneeDropB: 0.5,
      cloakRot: -31, ribRot: -40, pauldFarRot: -8, pauldNearRot: -14, pauldDy: 0,
      tsubaX: -4.5, tsubaY: -4.8, bladeDeg: -148, handUpperOff: 0,
      offX: -9.5, offY: -5.5, offBladeDeg: -28, handLowerOff: 0,
      farMode: 'near_back_down', nearMode: 'lunge_below',
    },
    zanshin: {
      hipDx: -12.4, hipDy: 3.4, torsoRot: -14.0, headRot: 5.8,
      ffX: OX + 0.4, ffLift: 0, bfX: OX + 36.2, bfLift: 0,
      kneeDropF: 1.1, kneeDropB: 0.5,
      cloakRot: -14, ribRot: -18, pauldFarRot: -6, pauldNearRot: -10, pauldDy: 0.2,
      tsubaX: -5.2, tsubaY: -4.6, bladeDeg: -152, handUpperOff: 0,
      offX: -9.2, offY: -4.8, offBladeDeg: -30, handLowerOff: 0,
      farMode: 'near_back_down', nearMode: 'lunge_below',
    },
    back: {
      hipDx: -6.0, hipDy: 1.7, torsoRot: -5.5, headRot: 2.0,
      ffX: OX + 9.5, ffLift: 1.5, bfX: OX + 38.0, bfLift: 0,
      cloakRot: -6, ribRot: -8, pauldFarRot: -4, pauldNearRot: 4, pauldDy: 0,
      tsubaX: -11.5, tsubaY: -6.8, bladeDeg: 14, handUpperOff: 0,
      offX: 7.5, offY: -3.2, offBladeDeg: -162, handLowerOff: 0,
      farMode: 'far_outer_down', nearMode: 'near_back_down',
    },
  },
  bow: {
    ready: {
      hipDx: 1.6, hipDy: 0.8, torsoRot: 4.5, headRot: -3.2,
      ffX: OX + 18.0, ffLift: 0, bfX: OX + 40.0, bfLift: 0,
      cloakRot: -11, ribRot: -15, pauldFarRot: 12, pauldNearRot: -10, pauldDy: -0.6,
      tsubaX: -17.4, tsubaY: -13.6, bladeDeg: 0,
      handUpperOff: 0,
      nearHandPos: [0.4, -13.6],
      farMode: 'high_front', nearMode: 'near_back_down',
    },
    draw: {
      hipDx: 2.4, hipDy: 1.1, torsoRot: 6.5, headRot: -4.4,
      ffX: OX + 17.5, ffLift: 0, bfX: OX + 40.4, bfLift: 0,
      cloakRot: -14, ribRot: -19, pauldFarRot: 16, pauldNearRot: -14, pauldDy: -0.9,
      tsubaX: -17.8, tsubaY: -13.8, bladeDeg: 0,
      handUpperOff: 0,
      nearHandPos: [2.2, -13.8],
      farMode: 'high_front', nearMode: 'near_back_down',
    },
    loose: {
      hipDx: -1.4, hipDy: 1.3, torsoRot: -3.5, headRot: 1.8,
      ffX: OX + 17.0, ffLift: 0, bfX: OX + 39.8, bfLift: 0,
      cloakRot: -24, ribRot: -32, pauldFarRot: -8, pauldNearRot: 8, pauldDy: 0,
      tsubaX: -17.0, tsubaY: -13.2, bladeDeg: 0,
      handUpperOff: 0,
      nearHandPos: [5.4, -12.6],
      farMode: 'high_front', nearMode: 'near_back_down',
    },
    follow: {
      hipDx: -0.6, hipDy: 0.9, torsoRot: -1.8, headRot: 0.8,
      ffX: OX + 17.8, ffLift: 0, bfX: OX + 39.4, bfLift: 0,
      cloakRot: -10, ribRot: -14, pauldFarRot: -3, pauldNearRot: 3, pauldDy: 0,
      tsubaX: -16.4, tsubaY: -12.2, bladeDeg: 0,
      handUpperOff: 0,
      nearHandPos: [3.2, -11.4],
      farMode: 'far_outer_down', nearMode: 'near_back_down',
    },
  },
  windbreaker: {
    prepRaise: {
      hipDx: 0.2, hipDy: 0.4, torsoRot: 1.5, headRot: -1.0,
      ffX: OX + 18.8, ffLift: 0, bfX: OX + 39.2, bfLift: 0,
      cloakRot: -4, ribRot: -6, pauldFarRot: 6, pauldNearRot: -6, pauldDy: -0.2,
      tsubaX: -16.8, tsubaY: -13.2, bladeDeg: 0,
      handUpperOff: 0,
      nearHandPos: [-0.6, -11.0],
      farMode: 'high_front', nearMode: 'near_back_down',
    },
    crouch: {
      hipDx: 0.5, hipDy: 3.8, torsoRot: -5.0, headRot: 3.0,
      ffX: OX + 18.5, ffLift: 0, bfX: OX + 39.5, bfLift: 0,
      kneeDropF: 1.6, kneeDropB: 1.6,
      cloakRot: 8, ribRot: 12, pauldFarRot: 6, pauldNearRot: -6, pauldDy: 0.4,
      tsubaX: -16.5, tsubaY: -11.8, bladeDeg: 0,
      handUpperOff: 0,
      nearHandPos: [-0.8, -11.5],
      farMode: 'high_front', nearMode: 'near_back_down',
    },
    airDraw: {
      hipDx: 1.4, hipDy: -4.4, torsoRot: 5.0, headRot: -3.0,
      ffX: OX + 18.0, ffLift: 1.0, bfX: OX + 40.5, bfLift: 6.5,
      airLegK: 1, airThighRotF: -2, airShinRotF: 24, airThighRotB: -56, airShinRotB: 60,
      cloakRot: -22, ribRot: -28, pauldFarRot: 14, pauldNearRot: -12, pauldDy: -0.7,
      tsubaX: -17.6, tsubaY: -13.6, bladeDeg: 0,
      handUpperOff: 0,
      nearHandPos: [2.2, -13.6],
      farMode: 'high_front', nearMode: 'near_back_down',
    },
    airLoose1: {
      hipDx: 2.0, hipDy: -4.0, torsoRot: -3.0, headRot: 2.0,
      ffX: OX + 18.4, ffLift: 1.0, bfX: OX + 40.8, bfLift: 6.8,
      airLegK: 1, airThighRotF: 1, airShinRotF: 20, airThighRotB: -60, airShinRotB: 64,
      cloakRot: -28, ribRot: -35, pauldFarRot: -6, pauldNearRot: 7, pauldDy: 0,
      tsubaX: -17.0, tsubaY: -13.2, bladeDeg: 0,
      handUpperOff: 0,
      nearHandPos: [5.2, -12.6],
      farMode: 'high_front', nearMode: 'near_back_down',
    },
    airDraw2: {
      hipDx: 1.6, hipDy: -4.2, torsoRot: 6.0, headRot: -3.8,
      ffX: OX + 18.0, ffLift: 1.0, bfX: OX + 40.6, bfLift: 6.5,
      airLegK: 1, airThighRotF: -3, airShinRotF: 25, airThighRotB: -57, airShinRotB: 61,
      cloakRot: -22, ribRot: -28, pauldFarRot: 15, pauldNearRot: -13, pauldDy: -0.8,
      tsubaX: -17.8, tsubaY: -13.7, bladeDeg: 0,
      handUpperOff: 0,
      nearHandPos: [2.4, -13.8],
      farMode: 'high_front', nearMode: 'near_back_down',
    },
    airLoose2: {
      hipDx: 2.6, hipDy: -3.7, torsoRot: -4.5, headRot: 2.8,
      ffX: OX + 18.8, ffLift: 1.0, bfX: OX + 41.2, bfLift: 6.8,
      airLegK: 1, airThighRotF: 1, airShinRotF: 20, airThighRotB: -61, airShinRotB: 65,
      cloakRot: -30, ribRot: -38, pauldFarRot: -8, pauldNearRot: 9, pauldDy: 0,
      tsubaX: -17.0, tsubaY: -13.1, bladeDeg: 0,
      handUpperOff: 0,
      nearHandPos: [5.4, -12.5],
      farMode: 'high_front', nearMode: 'near_back_down',
    },
    descendBrace: {
      hipDx: 1.0, hipDy: 0.4, torsoRot: -1.5, headRot: 1.0,
      ffX: OX + 18.8, ffLift: 0.8, bfX: OX + 40.0, bfLift: 0.8,
      airLegK: 0,
      cloakRot: -14, ribRot: -18, pauldFarRot: 4, pauldNearRot: -4, pauldDy: 0,
      tsubaX: -16.4, tsubaY: -11.4, bladeDeg: 0,
      handUpperOff: 0,
      nearHandPos: [1.5, -10.2],
      farMode: 'far_outer_down', nearMode: 'near_back_down',
    },
    landSquash: {
      hipDx: 0.6, hipDy: 3.2, torsoRot: -4.0, headRot: 2.5,
      ffX: OX + 18.2, ffLift: 0, bfX: OX + 40.2, bfLift: 0,
      kneeDropF: 1.4, kneeDropB: 1.4,
      cloakRot: 9, ribRot: 13, pauldFarRot: 5, pauldNearRot: -5, pauldDy: 0.4,
      tsubaX: -16.4, tsubaY: -11.2, bladeDeg: 0,
      handUpperOff: 0,
      nearHandPos: [0.2, -10.8],
      farMode: 'high_front', nearMode: 'near_back_down',
    },
    powerCharge: {
      hipDx: 2.2, hipDy: 1.6, torsoRot: 7.5, headRot: -4.8,
      ffX: OX + 18.4, ffLift: 0, bfX: OX + 42.2, bfLift: 0,
      kneeDropF: 0.8, kneeDropB: 0.6,
      cloakRot: -22, ribRot: -28, pauldFarRot: 18, pauldNearRot: -16, pauldDy: -0.9,
      tsubaX: -18.0, tsubaY: -13.8, bladeDeg: 0,
      handUpperOff: 0,
      nearHandPos: [3.2, -13.8],
      farMode: 'high_front', nearMode: 'near_back_down',
    },
    powerLoose: {
      hipDx: 3.0, hipDy: 1.5, torsoRot: -5.5, headRot: 2.8,
      ffX: OX + 19.4, ffLift: 0, bfX: OX + 42.6, bfLift: 0,
      kneeDropF: 0.7, kneeDropB: 0.6,
      cloakRot: -34, ribRot: -42, pauldFarRot: -10, pauldNearRot: 10, pauldDy: 0,
      tsubaX: -17.0, tsubaY: -13.0, bladeDeg: 0,
      handUpperOff: 0,
      nearHandPos: [6.0, -12.4],
      farMode: 'high_front', nearMode: 'near_back_down',
    },
    follow: {
      hipDx: -0.6, hipDy: 0.9, torsoRot: -1.8, headRot: 0.8,
      ffX: OX + 17.8, ffLift: 0, bfX: OX + 39.4, bfLift: 0,
      cloakRot: -10, ribRot: -14, pauldFarRot: -3, pauldNearRot: 3, pauldDy: 0,
      tsubaX: -16.4, tsubaY: -12.2, bladeDeg: 0,
      handUpperOff: 0,
      nearHandPos: [3.2, -11.4],
      farMode: 'far_outer_down', nearMode: 'near_back_down',
    },
  },
  halberd: {
    ready:       { hipDx: 3.8, hipDy: 1.6, torsoRot: 7.2, headRot: -3.2, ffX: OX + 19.8, ffLift: 0, bfX: OX + 40.8, bfLift: 0, kneeDropF: 0.6, kneeDropB: 0.5, cloakRot: -12, ribRot: -18, pauldFarRot: 6, pauldNearRot: -6, pauldDy: 0, tsubaX: 0.6, tsubaY: -6.4, bladeDeg: 4.5, farMode: 'far_outer_down', nearMode: 'near_back_down' },
    castChannel: { hipDx: 2.2, hipDy: 0.6, torsoRot: 5.5, headRot: -2.8, ffX: OX + 19.6, ffLift: 0, bfX: OX + 39.8, bfLift: 0, kneeDropF: 0.5, kneeDropB: 0.5, cloakRot: -18, ribRot: -26, pauldFarRot: 18, pauldNearRot: -14, pauldDy: -1.0, tsubaX: -8.8, tsubaY: -16.8, bladeDeg: 78, handUpperOff: 3.4, handLowerOff: -4.2, farMode: 'high_front', nearMode: 'near_back_down' },
    castRelease: { hipDx: -2.4, hipDy: 1.8, torsoRot: -6.5, headRot: 3.2, ffX: OX + 15.8, ffLift: 0, bfX: OX + 39.2, bfLift: 0, kneeDropF: 0.9, kneeDropB: 0.7, cloakRot: -26, ribRot: -34, pauldFarRot: -8, pauldNearRot: 8, pauldDy: 0, tsubaX: -11.5, tsubaY: -9.4, bladeDeg: 18, farMode: 'lunge_below', nearMode: 'near_back_down' },
    coil:        { hipDx: 4.5, hipDy: 1.8, torsoRot: 8.5, headRot: -3.5, ffX: OX + 20.5, ffLift: 0, bfX: OX + 41.0, bfLift: 0, kneeDropF: 0.7, kneeDropB: 1.0, cloakRot: 12, ribRot: 18, pauldFarRot: 6, pauldNearRot: -6, pauldDy: 0, tsubaX: 1.8, tsubaY: -5.8, bladeDeg: 8, farMode: 'far_outer_down', nearMode: 'near_back_down' },
    lift:        { hipDx: 4.8, hipDy: 1.2, torsoRot: 9.8, headRot: -4.2, ffX: OX + 19.5, ffLift: 0.7, bfX: OX + 41.0, bfLift: 0, kneeDropF: 0.4, kneeDropB: 0.9, cloakRot: 16, ribRot: 22, pauldFarRot: 16, pauldNearRot: -12, pauldDy: -0.9, tsubaX: 2.2, tsubaY: -10.5, bladeDeg: 26, farMode: 'high_front', nearMode: 'near_back_down' },
    thrust:      { hipDx: -13.5, hipDy: 3.4, torsoRot: -14.5, headRot: 6.5, ffX: OX + 0.5, ffLift: 0, bfX: OX + 37.0, bfLift: 0, kneeDropF: 1.2, kneeDropB: 0.6, cloakRot: -30, ribRot: -42, pauldFarRot: -12, pauldNearRot: 10, pauldDy: 0, tsubaX: -12.0, tsubaY: -8.2, bladeDeg: -3, farMode: 'lunge_below', nearMode: 'lunge_below' },
    extend:      { hipDx: -14.5, hipDy: 3.8, torsoRot: -15.5, headRot: 7.0, ffX: OX - 0.5, ffLift: 0, bfX: OX + 37.0, bfLift: 0, kneeDropF: 1.4, kneeDropB: 0.7, cloakRot: -22, ribRot: -32, pauldFarRot: -14, pauldNearRot: 12, pauldDy: 0, tsubaX: -12.8, tsubaY: -8.0, bladeDeg: -2, farMode: 'lunge_below', nearMode: 'lunge_below' },
    recoil:      { hipDx: -13.8, hipDy: 4.1, torsoRot: -16.0, headRot: 7.2, ffX: OX - 0.5, ffLift: 0, bfX: OX + 37.0, bfLift: 0, kneeDropF: 1.5, kneeDropB: 0.8, cloakRot: -10, ribRot: -14, pauldFarRot: -14, pauldNearRot: 12, pauldDy: 0.3, tsubaX: -12.2, tsubaY: -7.2, bladeDeg: -7, farMode: 'lunge_below', nearMode: 'lunge_below' },
    back:        { hipDx: -6.5, hipDy: 1.8, torsoRot: -5.5, headRot: 2.2, ffX: OX + 9.0, ffLift: 1.5, bfX: OX + 38.2, bfLift: 0, cloakRot: -6, ribRot: -9, pauldFarRot: -4, pauldNearRot: 4, pauldDy: 0, tsubaX: -6.5, tsubaY: -7.4, bladeDeg: 11, farMode: 'far_outer_down', nearMode: 'near_back_down' },
  },
  arcaneStaff: {
    ready:   { hipDx: 1.8, hipDy: 0.3, torsoRot: 5.5, headRot: -2.6, ffX: OX + 20.0, ffLift: 0, bfX: OX + 38.2, bfLift: 0, kneeDropF: 0.4, kneeDropB: 0.3, cloakRot: -15, ribRot: -18, pauldFarRot: 12, pauldNearRot: -9, pauldDy: -0.7, tsubaX: -5.4, tsubaY: -14.8, bladeDeg: 52, handUpperOff: 3.6, handLowerOff: -4.2, farMode: 'far_outer_down', nearMode: 'near_back_down' },
    channel: { hipDx: 2.0, hipDy: 0.0, torsoRot: 6.0, headRot: -3.0, ffX: OX + 19.6, ffLift: 0, bfX: OX + 39.2, bfLift: 0, kneeDropF: 0.4, kneeDropB: 0.4, cloakRot: -16, ribRot: -22, pauldFarRot: 18, pauldNearRot: -14, pauldDy: -1.0, tsubaX: -5.0, tsubaY: -17.6, bladeDeg: 78, handUpperOff: 3.4, handLowerOff: -4.2, farMode: 'high_front', nearMode: 'high_front' },
    charge:  { hipDx: 2.2, hipDy: 0.5, torsoRot: 5.5, headRot: -2.6, ffX: OX + 19.5, ffLift: 0, bfX: OX + 39.8, bfLift: 0, kneeDropF: 0.5, kneeDropB: 0.5, cloakRot: -10, ribRot: -14, pauldFarRot: 14, pauldNearRot: -10, pauldDy: -0.8, tsubaX: -4.2, tsubaY: -13.5, bladeDeg: 72, handUpperOff: 3.4, handLowerOff: -4.2, farMode: 'high_front', nearMode: 'near_back_down' },
    fire:    { hipDx: -6.5, hipDy: 1.8, torsoRot: -8.0, headRot: 4.0, ffX: OX + 11.5, ffLift: 0, bfX: OX + 38.5, bfLift: 0, kneeDropF: 0.8, kneeDropB: 0.5, cloakRot: -22, ribRot: -28, pauldFarRot: -8, pauldNearRot: 6, pauldDy: 0, tsubaX: -10.5, tsubaY: -9.5, bladeDeg: 8, farMode: 'lunge_below', nearMode: 'near_back_down' },
    recoil:  { hipDx: -6.0, hipDy: 2.0, torsoRot: -7.2, headRot: 3.6, ffX: OX + 11.8, ffLift: 0, bfX: OX + 38.5, bfLift: 0, kneeDropF: 0.9, kneeDropB: 0.5, cloakRot: -12, ribRot: -15, pauldFarRot: -7, pauldNearRot: 5, pauldDy: 0.2, tsubaX: -10.0, tsubaY: -8.6, bladeDeg: 5, farMode: 'lunge_below', nearMode: 'near_back_down' },
    settle:  { hipDx: -4.4, hipDy: 1.3, torsoRot: -5.0, headRot: 2.5, ffX: OX + 13.5, ffLift: 0.8, bfX: OX + 38.5, bfLift: 0, cloakRot: -8, ribRot: -10, pauldFarRot: -4, pauldNearRot: 3, pauldDy: 0, tsubaX: -8.4, tsubaY: -8.8, bladeDeg: 14, farMode: 'far_outer_down', nearMode: 'near_back_down' },
  },
  lunarStaff: {
    ready:   { hipDx: 1.0, hipDy: -0.4, torsoRot: 3.2, headRot: -1.6, ffX: OX + 21.5, ffLift: 0, bfX: OX + 36.8, bfLift: 0, kneeDropF: 0.3, kneeDropB: 0.3, cloakRot: -11, ribRot: -14, pauldFarRot: 12, pauldNearRot: -10, pauldDy: -0.8, tsubaX: -7.0, tsubaY: -13.8, bladeDeg: 84, handUpperOff: 3.2, handLowerOff: -4.0, farMode: 'high_front', nearMode: 'near_back_down' },
    channel: { hipDx: 1.4, hipDy: -0.6, torsoRot: 5.0, headRot: -2.4, ffX: OX + 20.6, ffLift: 0, bfX: OX + 37.8, bfLift: 0, kneeDropF: 0.3, kneeDropB: 0.3, cloakRot: -14, ribRot: -18, pauldFarRot: 18, pauldNearRot: -14, pauldDy: -1.1, tsubaX: -6.2, tsubaY: -16.8, bladeDeg: 88, handUpperOff: 3.2, handLowerOff: -4.0, farMode: 'high_front', nearMode: 'high_front' },
    raise:   { hipDx: 1.5, hipDy: -0.6, torsoRot: 5.5, headRot: -2.5, ffX: OX + 19.2, ffLift: 0, bfX: OX + 39.5, bfLift: 0, cloakRot: -12, ribRot: -16, pauldFarRot: 16, pauldNearRot: -12, pauldDy: -1.0, tsubaX: -5.0, tsubaY: -16.2, bladeDeg: 90, handUpperOff: 3.2, handLowerOff: -4.0, farMode: 'high_front', nearMode: 'near_back_down' },
    pulse:   { hipDx: -5.5, hipDy: 1.5, torsoRot: -6.5, headRot: 3.0, ffX: OX + 12.5, ffLift: 0, bfX: OX + 38.5, bfLift: 0, kneeDropF: 0.7, kneeDropB: 0.4, cloakRot: -20, ribRot: -24, pauldFarRot: -6, pauldNearRot: 5, pauldDy: 0, tsubaX: -9.5, tsubaY: -9.5, bladeDeg: 18, farMode: 'lunge_below', nearMode: 'near_back_down' },
    recoil:  { hipDx: -5.0, hipDy: 1.7, torsoRot: -5.8, headRot: 2.6, ffX: OX + 12.8, ffLift: 0, bfX: OX + 38.5, bfLift: 0, kneeDropF: 0.8, kneeDropB: 0.4, cloakRot: -10, ribRot: -12, pauldFarRot: -5, pauldNearRot: 4, pauldDy: 0.2, tsubaX: -9.0, tsubaY: -8.6, bladeDeg: 14, farMode: 'lunge_below', nearMode: 'near_back_down' },
    serene:  { hipDx: -3.6, hipDy: 1.0, torsoRot: -4.0, headRot: 1.8, ffX: OX + 14.5, ffLift: 0.7, bfX: OX + 38.5, bfLift: 0, cloakRot: -8, ribRot: -10, pauldFarRot: -4, pauldNearRot: 3, pauldDy: 0, tsubaX: -7.8, tsubaY: -8.8, bladeDeg: 20, farMode: 'far_outer_down', nearMode: 'near_back_down' },
  },
  tripleSlash: {
    iaidoLow:     { hipDx: 1.0,  hipDy: 2.0,  torsoRot: -9.5,  headRot: 4.5,  ffX: OX + 18.0, ffLift: 0,   bfX: OX + 40.0, bfLift: 0,   cloakRot: -22, ribRot: -30, pauldFarRot: -8,  pauldNearRot: 8,   pauldDy: 0.2,  tsubaX: -5.5,  tsubaY: -2.6,  bladeDeg: -20, farMode: 'lunge_below',    nearMode: 'near_back_down' },
    riseApex:     { hipDx: -2.8, hipDy: 0.2,  torsoRot: 6.5,   headRot: -2.8, ffX: OX + 14.5, ffLift: 0,   bfX: OX + 37.5, bfLift: 0,   cloakRot: -14, ribRot: -20, pauldFarRot: 24,  pauldNearRot: -18, pauldDy: -1.4, tsubaX: -6.5,  tsubaY: -24.0, bladeDeg: 138, farMode: 'high_front',     nearMode: 'high_front' },
    riseHold:     { hipDx: -2.0, hipDy: 0.5,  torsoRot: 7.5,   headRot: -3.0, ffX: OX + 15.2, ffLift: 0,   bfX: OX + 37.8, bfLift: 0,   cloakRot: -6,  ribRot: -9,  pauldFarRot: 26,  pauldNearRot: -20, pauldDy: -1.5, tsubaX: -5.8,  tsubaY: -24.8, bladeDeg: 142, farMode: 'high_front',     nearMode: 'high_front' },
    crossLow:     { hipDx: -5.5, hipDy: 2.4,  torsoRot: -14.0, headRot: 6.0,  ffX: OX + 11.2, ffLift: 0,   bfX: OX + 35.5, bfLift: 0,   cloakRot: -28, ribRot: -37, pauldFarRot: -14, pauldNearRot: 12,  pauldDy: 0,    tsubaX: -14.2, tsubaY: -4.8,  bladeDeg: -22, farMode: 'lunge_below',    nearMode: 'lunge_below' },
    crossHold:    { hipDx: -5.8, hipDy: 2.6,  torsoRot: -13.2, headRot: 5.5,  ffX: OX + 10.8, ffLift: 0,   bfX: OX + 35.2, bfLift: 0,   cloakRot: -11, ribRot: -15, pauldFarRot: -12, pauldNearRot: 10,  pauldDy: 0.2,  tsubaX: -13.8, tsubaY: -4.0,  bladeDeg: -25, farMode: 'lunge_below',    nearMode: 'lunge_below' },
    airApex:      { hipDx: 0.8,  hipDy: -0.4, torsoRot: 8.0,   headRot: -3.2, ffX: OX + 19.5, ffLift: 2.8, bfX: OX + 38.2, bfLift: 1.8, shinRotF: 6, shinRotB: -7, cloakRot: -18, ribRot: -25, pauldFarRot: 26, pauldNearRot: -20, pauldDy: -1.5, tsubaX: -5.2, tsubaY: -24.2, bladeDeg: 144, farMode: 'high_front', nearMode: 'high_front' },
    finisherLow:  { hipDx: -6.4, hipDy: 2.7,  torsoRot: -15.5, headRot: 6.8,  ffX: OX + 9.8,  ffLift: 0,   bfX: OX + 34.8, bfLift: 0,   cloakRot: -32, ribRot: -41, pauldFarRot: -16, pauldNearRot: 14,  pauldDy: 0,    tsubaX: -14.8, tsubaY: -4.6,  bladeDeg: -24, farMode: 'lunge_below',    nearMode: 'lunge_below' },
    finisherHold: { hipDx: -6.4, hipDy: 2.8,  torsoRot: -14.2, headRot: 6.0,  ffX: OX + 9.8,  ffLift: 0,   bfX: OX + 34.8, bfLift: 0,   cloakRot: -8,  ribRot: -12, pauldFarRot: -14, pauldNearRot: 10,  pauldDy: 0.2,  tsubaX: -14.2, tsubaY: -4.0,  bladeDeg: -27, farMode: 'lunge_below',    nearMode: 'lunge_below' },
    retreatAir:   { hipDx: -1.5, hipDy: 0.3,  torsoRot: -3.5,  headRot: 1.8,  ffX: OX + 17.8, ffLift: 2.6, bfX: OX + 37.2, bfLift: 1.6, shinRotF: 5, shinRotB: -6, cloakRot: 8, ribRot: 11, pauldFarRot: -4, pauldNearRot: 4, pauldDy: 0, tsubaX: -6.2, tsubaY: -6.8, bladeDeg: 15, farMode: 'far_outer_down', nearMode: 'near_back_down' },
  },
  iceFang: {
    crouch:       { hipDx: 2.0,  hipDy: 3.6,  torsoRot: -11.0, headRot: 5.5,  ffX: OX + 18.4, ffLift: 0,   bfX: OX + 40.5, bfLift: 0,   cloakRot: -18, ribRot: -24, pauldFarRot: -8,  pauldNearRot: 8,   pauldDy: 0.4,  tsubaX: 1.5,  tsubaY: -5.2,  bladeDeg: 18,  farMode: 'far_outer_down', nearMode: 'near_back_down' },
    skyLaunch:    { hipDx: -1.5, hipDy: -2.0, torsoRot: 11.0,  headRot: -5.0, ffX: OX + 17.5, ffLift: 5.0, bfX: OX + 36.8, bfLift: 3.2, shinRotF: 10, shinRotB: -12, cloakRot: 28, ribRot: 36, pauldFarRot: 18, pauldNearRot: -14, pauldDy: -1.2, tsubaX: -5.5, tsubaY: -18.5, bladeDeg: 64, farMode: 'high_front', nearMode: 'high_front' },
    diveThrust:   { hipDx: -3.2, hipDy: 0.4,  torsoRot: -20.0, headRot: 9.0,  ffX: OX + 14.5, ffLift: 3.8, bfX: OX + 36.2, bfLift: 1.8, shinRotF: 10, shinRotB: -12, cloakRot: 32, ribRot: 42, pauldFarRot: -14, pauldNearRot: 12, pauldDy: 0, tsubaX: -5.5, tsubaY: -12.0, bladeDeg: -54, farMode: 'lunge_below', nearMode: 'high_front' },
    groundImpale: { hipDx: -6.5, hipDy: 3.0,  torsoRot: -18.0, headRot: 8.5,  ffX: OX + 9.8,  ffLift: 0,   bfX: OX + 34.8, bfLift: 0,   cloakRot: -34, ribRot: -44, pauldFarRot: -16, pauldNearRot: 14, pauldDy: 0.2,  tsubaX: -7.8, tsubaY: -10.5, bladeDeg: -46, farMode: 'lunge_below', nearMode: 'high_front' },
    yankFree:     { hipDx: 1.5,  hipDy: 1.0,  torsoRot: 8.5,   headRot: -3.5, ffX: OX + 18.2, ffLift: 0,   bfX: OX + 40.2, bfLift: 0,   cloakRot: 12,  ribRot: 16,  pauldFarRot: 14,  pauldNearRot: -10, pauldDy: -0.6, tsubaX: 1.2,  tsubaY: -7.0,  bladeDeg: 10,  farMode: 'far_outer_down', nearMode: 'near_back_down' },
    retreatAir:   { hipDx: -1.5, hipDy: 0.2,  torsoRot: -4.0,  headRot: 2.0,  ffX: OX + 17.8, ffLift: 3.2, bfX: OX + 37.2, bfLift: 2.2, shinRotF: 6,  shinRotB: -8,  cloakRot: 12, ribRot: 16, pauldFarRot: -4, pauldNearRot: 4, pauldDy: 0, tsubaX: -5.2, tsubaY: -7.2, bladeDeg: 18, farMode: 'far_outer_down', nearMode: 'near_back_down' },
  },
  holySmite: {
    coil:        { hipDx: 1.8,  hipDy: 2.2,  torsoRot: -8.5,  headRot: 4.0,  ffX: OX + 18.6, ffLift: 0,   bfX: OX + 40.4, bfLift: 0,   cloakRot: -18, ribRot: -24, pauldFarRot: -6,  pauldNearRot: 6,   pauldDy: 0.2,  tsubaX: -6.0,  tsubaY: -4.2,  bladeDeg: -10, farMode: 'far_outer_down', nearMode: 'near_back_down' },
    skyBrandish: { hipDx: 2.4,  hipDy: -0.6, torsoRot: 10.5,  headRot: -4.0, ffX: OX + 19.2, ffLift: 1.8, bfX: OX + 39.8, bfLift: 0,   cloakRot: 16,  ribRot: 22,  pauldFarRot: 30,  pauldNearRot: -24, pauldDy: -1.8, tsubaX: -4.4,  tsubaY: -26.5, bladeDeg: 148, farMode: 'high_front',     nearMode: 'high_front' },
    smiteImpact: { hipDx: -6.5, hipDy: 2.8,  torsoRot: -16.2, headRot: 7.2,  ffX: OX + 9.6,  ffLift: 0,   bfX: OX + 34.8, bfLift: 0,   cloakRot: -34, ribRot: -44, pauldFarRot: -16, pauldNearRot: 14,  pauldDy: 0,    tsubaX: -15.0, tsubaY: -4.2,  bladeDeg: -26, farMode: 'lunge_below',    nearMode: 'lunge_below' },
    smiteHold:   { hipDx: -6.2, hipDy: 2.6,  torsoRot: -14.5, headRot: 6.2,  ffX: OX + 9.8,  ffLift: 0,   bfX: OX + 35.0, bfLift: 0,   cloakRot: -10, ribRot: -14, pauldFarRot: -14, pauldNearRot: 10,  pauldDy: 0.2,  tsubaX: -14.2, tsubaY: -3.8,  bladeDeg: -28, farMode: 'lunge_below',    nearMode: 'lunge_below' },
    retreatAir:  { hipDx: -1.5, hipDy: 0.3,  torsoRot: -3.5,  headRot: 1.8,  ffX: OX + 17.8, ffLift: 2.6, bfX: OX + 37.2, bfLift: 1.6, shinRotF: 5, shinRotB: -6, cloakRot: 8, ribRot: 11, pauldFarRot: -4, pauldNearRot: 4, pauldDy: 0, tsubaX: -6.2, tsubaY: -6.8, bladeDeg: 15, farMode: 'far_outer_down', nearMode: 'near_back_down' },
  },
  pyreCleave: {
    prep:       { hipDx: 2.4,  hipDy: 2.6,  torsoRot: 11.5,  headRot: -5.0, ffX: OX + 17.2, ffLift: 0,   bfX: OX + 40.6, bfLift: 0,   cloakRot: 14,  ribRot: 19,  pauldFarRot: 16,  pauldNearRot: -14, pauldDy: -0.4, tsubaX: 3.4,   tsubaY: -7.0,  bladeDeg: 164, farMode: 'far_outer_down', nearMode: 'near_back_down' },
    chargeHold: { hipDx: 2.8,  hipDy: 2.9,  torsoRot: 12.5,  headRot: -5.5, ffX: OX + 17.0, ffLift: 0,   bfX: OX + 40.8, bfLift: 0,   cloakRot: 18,  ribRot: 24,  pauldFarRot: 18,  pauldNearRot: -16, pauldDy: -0.5, tsubaX: 3.8,   tsubaY: -6.8,  bladeDeg: 168, farMode: 'far_outer_down', nearMode: 'near_back_down' },
    sweepMid:   { hipDx: -4.5, hipDy: 3.2,  torsoRot: -8.0,  headRot: 3.5,  ffX: OX + 12.0, ffLift: 0.8, bfX: OX + 37.2, bfLift: 0,   cloakRot: -16, ribRot: -22, pauldFarRot: -4,  pauldNearRot: 4,   pauldDy: 0,    tsubaX: -9.5,  tsubaY: -6.4,  bladeDeg: 38,  farMode: 'lunge_below',    nearMode: 'near_back_down' },
    sweepEnd:   { hipDx: -8.2, hipDy: 3.3,  torsoRot: -15.5, headRot: 6.8,  ffX: OX + 9.8,  ffLift: 0,   bfX: OX + 35.2, bfLift: 0,   cloakRot: -34, ribRot: -44, pauldFarRot: -16, pauldNearRot: 14,  pauldDy: 0,    tsubaX: -14.2, tsubaY: -5.2,  bladeDeg: -16, farMode: 'lunge_below',    nearMode: 'lunge_below' },
    followHold: { hipDx: -7.6, hipDy: 3.0,  torsoRot: -13.5, headRot: 5.8,  ffX: OX + 10.2, ffLift: 0,   bfX: OX + 35.4, bfLift: 0,   cloakRot: -14, ribRot: -19, pauldFarRot: -13, pauldNearRot: 11,  pauldDy: 0.2,  tsubaX: -13.4, tsubaY: -4.8,  bladeDeg: -21, farMode: 'lunge_below',    nearMode: 'lunge_below' },
    retreatAir: { hipDx: -1.8, hipDy: 0.4,  torsoRot: -3.5,  headRot: 1.8,  ffX: OX + 17.6, ffLift: 2.4, bfX: OX + 37.4, bfLift: 1.5, shinRotF: 5, shinRotB: -6, cloakRot: 9, ribRot: 12, pauldFarRot: -4, pauldNearRot: 4, pauldDy: 0, tsubaX: -6.0, tsubaY: -6.8, bladeDeg: 16, farMode: 'far_outer_down', nearMode: 'near_back_down' },
  },
  cometShower: {
    plant:   { hipDx: 1.2, hipDy: 0.4,  torsoRot: 3.5, headRot: -1.8, ffX: OX + 19.6, ffLift: 0, bfX: OX + 39.2, bfLift: 0, cloakRot: -10, ribRot: -14, pauldFarRot: 12, pauldNearRot: -10, pauldDy: -0.6, tsubaX: -5.0, tsubaY: -14.2, bladeDeg: 68, handUpperOff: 3.2, handLowerOff: -4.0, farMode: 'high_front', nearMode: 'near_back_down' },
    channel: { hipDx: 1.8, hipDy: -0.2, torsoRot: 6.2, headRot: -3.2, ffX: OX + 19.0, ffLift: 0, bfX: OX + 39.8, bfLift: 0, cloakRot: -16, ribRot: -22, pauldFarRot: 22, pauldNearRot: -18, pauldDy: -1.2, tsubaX: -5.4, tsubaY: -20.5, bladeDeg: 86, handUpperOff: 3.4, handLowerOff: -4.2, farMode: 'high_front', nearMode: 'high_front' },
    pulse:   { hipDx: 1.0, hipDy: 0.5,  torsoRot: 4.5, headRot: -2.2, ffX: OX + 19.2, ffLift: 0, bfX: OX + 39.6, bfLift: 0, cloakRot: -22, ribRot: -28, pauldFarRot: 18, pauldNearRot: -15, pauldDy: -0.9, tsubaX: -6.2, tsubaY: -18.5, bladeDeg: 78, handUpperOff: 3.2, handLowerOff: -4.0, farMode: 'high_front', nearMode: 'high_front' },
  },
  kneel: {
    hipDx: 1.0, hipDy: 6.2, torsoRot: -9.5, headRot: 5.5,
    ffX: OX + 17.0, ffLift: 0, bfX: OX + 38.5, bfLift: 0,
    cloakRot: 10, ribRot: 12, pauldFarRot: -6, pauldNearRot: 5, pauldDy: 0.4,
    tsubaX: -5.2, tsubaY: -4.6, bladeDeg: 32,
    farMode: 'far_outer_down', nearMode: 'near_back_down',
    kneeDropF: 1.2, kneeDropB: 5.5,
  },
  staffKneel: {
    hipDx: 1.2, hipDy: 5.4, torsoRot: -8.0, headRot: 4.5,
    ffX: OX + 18.5, ffLift: 0, bfX: OX + 37.5, bfLift: 0,
    cloakRot: 8, ribRot: 10, pauldFarRot: -4, pauldNearRot: 4, pauldDy: 0.3,
    tsubaX: -9.5, tsubaY: -9.5, bladeDeg: 78,
    handUpperOff: 3.0, handLowerOff: -3.2,
    farMode: 'far_outer_down', nearMode: 'near_back_down',
    kneeDropF: 1.0, kneeDropB: 5.2, shinRotB: 24,
    clipWeaponToFoot: true,
  },
  halberdKneel: {
    hipDx: 1.4, hipDy: 5.8, torsoRot: -8.5, headRot: 5.0,
    ffX: OX + 17.5, ffLift: 0, bfX: OX + 37.2, bfLift: 0,
    cloakRot: 10, ribRot: 12, pauldFarRot: -5, pauldNearRot: 5, pauldDy: 0.4,
    tsubaX: -10.0, tsubaY: -12.0, bladeDeg: 88,
    handUpperOff: 3.2, handLowerOff: -3.4,
    farMode: 'far_outer_down', nearMode: 'near_back_down',
    kneeDropF: 1.4, kneeDropB: 5.8, shinRotB: 28,
    clipWeaponToFoot: true,
  },
  ko: {
    stagger: {
      hipDx: 3.0, hipDy: 6.5, torsoRot: 18, headRot: -8,
      ffX: OX + 19.0, ffLift: 0, bfX: OX + 39.0, bfLift: 0,
      cloakRot: 20, ribRot: 26, pauldFarRot: 8, pauldNearRot: -6, pauldDy: 0.5,
      tsubaX: -2.0, tsubaY: -3.0, bladeDeg: 14,
      farMode: 'far_outer_down', nearMode: 'near_back_down',
      kneeDropF: 2.0, kneeDropB: 5.2,
    },
    down: {
      hipDx: 5.0, hipDy: 11.8, torsoRot: 74, headRot: 62,
      ffX: OX + 14.5, ffLift: 0, bfX: OX + 22.0, bfLift: 0,
      cloakRot: 68, ribRot: 76, pauldFarRot: 54, pauldNearRot: 56, pauldDy: 1.0,
      tsubaX: 0.5, tsubaY: -2.6, bladeDeg: 6,
      farMode: 'lunge_below', nearMode: 'near_back_down',
      kneeDropF: 6.5, kneeDropB: 7.2,
      shinRotF: 68, shinRotB: 76,
    },
  },
};

// ============================================================================
// LOADOUT MAPPER (DOLL_CATALOG -> Chronicle-48 Modular Rig Slots)
// ============================================================================
const WEAPON_ID_MAP = {
  sword_knight_steel: 'cobalt_sword',
  sword_flame_brand: 'flame_brand',
  sword_holy_blade: 'holy_blade',
  sword_sovereign_blade: 'sovereign_blade',
  sword_royal_oath: 'royal_oath',
  staff_sapphire_orb: 'sapphire_staff',
  spear_dragoon_halberd: 'dragoon_halberd',
  spear_frostfang: 'frostfang',
  staff_lunar_crescent: 'lunar_staff',
  staff_astral: 'astral_staff',
  ronin_katana: 'ronin_katana',
  bow_hunting_longbow: 'hunting_bow',
  daggers_scarlet_fangs: 'scarlet_fangs',
  daggers_shadow_twin: 'shadow_daggers',
};

const OUTFIT_ID_MAP = {
  knight_cobalt:        { armor: 'alden_plate',    pauldron: 'alden_pauldrons', legs: 'alden_greaves', defaultGloves: 'knight_cobalt',        defaultShoes: 'knight_cobalt' },
  archmage_indigo:      { armor: 'sera_robes',     pauldron: 'none',            legs: 'sera_boots',    defaultGloves: 'archmage_indigo',      defaultShoes: 'archmage_indigo' },
  dragoon_emerald:      { armor: 'kael_scale',     pauldron: 'kael_pauldron',   legs: 'kael_greaves',  defaultGloves: 'dragoon_emerald',      defaultShoes: 'dragoon_emerald' },
  cleric_ivory:         { armor: 'lyra_vestments', pauldron: 'lyra_mantle',     legs: 'lyra_boots',    defaultGloves: 'cleric_ivory',         defaultShoes: 'cleric_ivory' },
  ronin_haori:          { armor: 'ronin_haori',    pauldron: 'ronin_sode',      legs: 'ronin_hakama',  defaultGloves: 'ronin_leather',        defaultShoes: 'ronin_waraji' },
  ranger_woodland:      { armor: 'rowan_leather',  pauldron: 'none',            legs: 'rowan_boots',   defaultGloves: 'ranger_leather',       defaultShoes: 'ranger_woodland' },
  shadowblade_obsidian: { armor: 'vex_stealth',    pauldron: 'none',            legs: 'vex_boots',     defaultGloves: 'shadowblade_obsidian', defaultShoes: 'shadowblade_obsidian' },
  paladin_silver:       { armor: 'paladin_silver', pauldron: 'none',            legs: 'lucian_greaves', defaultGloves: 'paladin_silver',      defaultShoes: 'paladin_silver' },
};

export const GLOVE_ID_MAP = {
  gloves_knight_cobalt:        'knight_cobalt',
  gloves_ronin_leather:        'ronin_leather',
  gloves_ronin_haori:          'ronin_leather',
  gloves_archmage_indigo:      'archmage_indigo',
  gloves_dragoon_emerald:      'dragoon_emerald',
  gloves_cleric_ivory:         'cleric_ivory',
  gloves_ranger_leather:       'ranger_leather',
  gloves_shadowblade_obsidian: 'shadowblade_obsidian',
  gloves_paladin_silver:       'paladin_silver',
};

export const SHOE_ID_MAP = {
  shoes_knight_cobalt:        'knight_cobalt',
  shoes_ronin_waraji:         'ronin_waraji',
  shoes_ronin_haori:          'ronin_waraji',
  shoes_archmage_indigo:      'archmage_indigo',
  shoes_dragoon_emerald:      'dragoon_emerald',
  shoes_cleric_ivory:         'cleric_ivory',
  shoes_ranger_woodland:      'ranger_woodland',
  shoes_shadowblade_obsidian: 'shadowblade_obsidian',
  shoes_paladin_silver:       'paladin_silver',
};

const HEADGEAR_ID_MAP = {
  helm_paladin_gold: 'paladin_helm',
  hat_archmage_indigo: 'sera_hat',
  helm_dragoon_silver: 'kael_helm',
  hood_cathedral_ivory: 'lyra_hood',
  hood_ranger_amber: 'ranger_hood',
};

const HAIR_ID_MAP = {
  ronin_hair: 'ronin_hair',
  alden_spiky: 'alden_hair',
  kael_dark: 'ronin_hair',
  sera_auburn: 'sera_hat',
  lyra_blonde: 'lyra_hood',
  rowan_messy: 'rowan_hair',
  vex_silver_mask: 'vex_hair',
  lucian_blonde: 'lucian_hair',
};

export const HEAD_PART_MAP = {
  ronin_hair: 'ronin_head',
  alden_hair: 'alden_head',
  sera_hat: 'sera_head',
  kael_helm: 'kael_head',
  lyra_hood: 'lyra_head',
  rowan_hair: 'rowan_head',
  vex_hair: 'vex_head',
  lucian_hair: 'lucian_head',
  ranger_hood: 'head_ranger_hood',
  paladin_helm: 'head_paladin_helm',
  bald: 'head_bald',
};

export function getHeroWeaponGlowRGB(unit) {
  const loadout = resolveHeroRigLoadout(unit);
  const wMeta = WEAPON_META[loadout.weapon] || WEAPON_META.cobalt_sword;
  return wMeta.glowRGB;
}

const partBoundsCache = new WeakMap();
function getAlphaBounds(img) {
  if (!img) return null;
  let b = partBoundsCache.get(img);
  if (b !== undefined) return b;
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.drawImage(img, 0, 0);
  const data = g.getImageData(0, 0, w, h).data;
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (data[(y * w + x) * 4 + 3] >= 128) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  b = x1 < x0 ? null : {
    x: Math.max(0, x0 - 1),
    y: Math.max(0, y0 - 1),
    w: Math.min(w, x1 + 2) - Math.max(0, x0 - 1),
    h: Math.min(h, y1 + 2) - Math.max(0, y0 - 1),
  };
  partBoundsCache.set(img, b);
  return b;
}

function blitTightCropped(canvas, source, { bottomAlign = false, pad = 2 } = {}) {
  const bounds = getAlphaBounds(source);
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);
  if (!bounds) return false;
  const availW = Math.max(1, canvas.width - pad * 2);
  const availH = Math.max(1, canvas.height - pad * 2);
  const rawScale = Math.min(availW / bounds.w, availH / bounds.h);
  const scale = rawScale >= 1 ? Math.max(1, Math.floor(rawScale)) : rawScale;
  const dw = Math.max(1, Math.round(bounds.w * scale));
  const dh = Math.max(1, Math.round(bounds.h * scale));
  const dx = Math.round((canvas.width - dw) / 2);
  const dy = bottomAlign ? Math.max(0, canvas.height - dh) : Math.round((canvas.height - dh) / 2);
  ctx.drawImage(source, bounds.x, bounds.y, bounds.w, bounds.h, dx, dy, dw, dh);
  return true;
}

export function drawHeroPortrait(canvas, rigParts, unit, { bottomAlign = true, pad = 1 } = {}) {
  if (!canvas || !rigParts) return false;
  const headKey = resolveHeroRigLoadout(unit).head;
  const partName = HEAD_PART_MAP[headKey] || 'alden_head';
  const img = rigParts[partName];
  if (!img) return false;
  return blitTightCropped(canvas, img, { bottomAlign, pad });
}

export function drawHeroGearPreview(canvas, rigParts, slot, itemId) {
  if (!canvas || !rigParts) return false;
  const ctx = canvas.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.clearRect(0, 0, canvas.width, canvas.height);

  if (slot === 'weapon') {
    const wKey = WEAPON_ID_MAP[itemId];
    const meta = wKey ? WEAPON_META[wKey] : null;
    if (!meta) return false;
    if (meta.kind === 'twin_daggers' && meta.offPart && rigParts[meta.part] && rigParts[meta.offPart]) {
      const tmp = document.createElement('canvas');
      tmp.width = 40; tmp.height = 30;
      const g = tmp.getContext('2d');
      g.imageSmoothingEnabled = false;
      g.drawImage(rigParts[meta.part], 0, 0);
      g.drawImage(rigParts[meta.offPart], 12, 10);
      return blitTightCropped(canvas, tmp, { pad: 5 });
    }
    return rigParts[meta.part] ? blitTightCropped(canvas, rigParts[meta.part], { pad: 6 }) : false;
  }
  if (slot === 'headgear') {
    if (!itemId || itemId === 'none') return false;
    const hKey = HEADGEAR_ID_MAP[itemId];
    const partName = hKey ? HEAD_PART_MAP[hKey] : null;
    return partName && rigParts[partName] ? blitTightCropped(canvas, rigParts[partName], { pad: 6 }) : false;
  }
  if (slot === 'hair') {
    const hKey = HAIR_ID_MAP[itemId];
    const partName = hKey ? HEAD_PART_MAP[hKey] : null;
    if (!partName || !rigParts[partName]) return false;
    const layers = hKey === 'ronin_hair' && rigParts.ronin_ribbons ? [rigParts.ronin_ribbons, rigParts[partName]] : [rigParts[partName]];
    return compositeAndBlit(canvas, layers, 6);
  }
  if (slot === 'cape') {
    if (!itemId || itemId === 'none') return false;
    const map = {
      cape_crimson: ['alden_cloak'],
      scarf_emerald: ['kael_cloak', 'kael_scarf'],
      mantle_indigo: ['sera_cloak'],
      ronin_cape: ['ronin_cloak'],
      cape_ranger_amber: ['rowan_cloak'],
      cape_shadowblade_plum: ['vex_cloak'],
      cobalt_cape: ['cobalt_cloak'],
      cape_royal_blue: ['lucian_cloak'],
    };
    const names = map[itemId] ?? [];
    const layers = names.map((n) => rigParts[n]).filter(Boolean);
    return layers.length ? compositeAndBlit(canvas, layers, 6) : false;
  }
  if (slot === 'gloves') {
    const gKey = GLOVE_ID_MAP[itemId] || (GLOVE_PALETTES[itemId] ? itemId : null);
    const gPal = gKey ? GLOVE_PALETTES[gKey] : null;
    if (!gPal) return false;
    const tmp = document.createElement('canvas');
    tmp.width = 20;
    tmp.height = 20;
    const g = tmp.getContext('2d');
    g.imageSmoothingEnabled = false;
    const imgData = g.createImageData(20, 20);
    const px = new Uint32Array(imgData.data.buffer);
    const skin = HERO_SKIN_TONES.alden;
    const brD = gPal.brFD || gPal.brFM || gPal.brF;
    const brM = gPal.brFM || gPal.brF;
    const brL = gPal.brF;
    const brH = gPal.brFL || gPal.brF;
    const brT = gPal.brFL2 || gPal.brFL || gPal.brF;
    const mask = new Uint8Array(20 * 20);
    const col = new Uint32Array(20 * 20);
    // Pixel-art diagonal RPG gauntlet / bracer silhouette (0=empty, 1=cuff trim, 2=cuff dark, 3=mid, 4=lit, 5=hi, 6=fingers/hand)
    const art = [
      '..........',
      '.....54...',
      '....5432..',
      '...54332..',
      '..114322..',
      '..61132...',
      '.666642...',
      '.66663....',
      '..666.....',
      '..........',
    ];
    for (let ry = 0; ry < art.length; ry++) {
      for (let rx = 0; rx < art[ry].length; rx++) {
        const ch = art[ry][rx];
        if (ch === '.') continue;
        const x = rx + 5, y = ry + 5;
        const idx = y * 20 + x;
        mask[idx] = 1;
        if (ch === '1') col[idx] = brT;
        else if (ch === '2') col[idx] = brD;
        else if (ch === '3') col[idx] = brM;
        else if (ch === '4') col[idx] = brL;
        else if (ch === '5') col[idx] = brH;
        else if (ch === '6') col[idx] = (gPal.coveredHand ?? gPal.forearmGlove) ? ((rx + ry) % 2 === 0 ? brL : brM) : (rx <= 2 ? skin.skFL : skin.skFM);
      }
    }
    for (let y = 1; y < 19; y++) {
      for (let x = 1; x < 19; x++) {
        const i = y * 20 + x;
        if (mask[i]) px[i] = col[i];
        else if (mask[i - 1] || mask[i + 1] || mask[i - 20] || mask[i + 20]) px[i] = C_OUTLINE;
      }
    }
    g.putImageData(imgData, 0, 0);
    return blitTightCropped(canvas, tmp, { pad: 6 });
  }
  if (slot === 'shoes') {
    const sKey = SHOE_ID_MAP[itemId] || (SHOE_PALETTES[itemId] ? itemId : null);
    if (!sKey) return false;
    const shinPartMap = {
      knight_cobalt:        { part: 'alden_shin_f', cuffY: 41 },
      ronin_waraji:         { part: 'ronin_shin_f', cuffY: 41 },
      archmage_indigo:      { part: 'sera_shin_f',  cuffY: 41 },
      dragoon_emerald:      { part: 'kael_shin_f',  cuffY: 41 },
      cleric_ivory:         { part: 'lyra_shin_f',  cuffY: 42 },
      ranger_woodland:      { part: 'rowan_shin_f', cuffY: 40 },
      shadowblade_obsidian: { part: 'vex_shin_f',   cuffY: 41 },
      paladin_silver:       { part: 'lucian_shin_f', cuffY: 41 },
    };
    const spec = shinPartMap[sKey] || shinPartMap.knight_cobalt;
    const srcImg = rigParts[spec.part];
    if (!srcImg) return false;
    const w = srcImg.naturalWidth || srcImg.width;
    const h = srcImg.naturalHeight || srcImg.height;
    const tmp = document.createElement('canvas');
    tmp.width = w;
    tmp.height = h;
    const g = tmp.getContext('2d');
    g.imageSmoothingEnabled = false;
    g.drawImage(srcImg, 0, 0);
    g.clearRect(0, 0, w, Math.max(0, spec.cuffY - 1));
    return blitTightCropped(canvas, tmp, { pad: 6 });
  }
  if (slot === 'outfit') {
    const map = {
      knight_cobalt: ['alden_thigh_b', 'alden_shin_b', 'alden_thigh_f', 'alden_shin_f', 'alden_torso', 'alden_pauldron_far', 'alden_pauldron_near'],
      archmage_indigo: ['sera_thigh_b', 'sera_shin_b', 'sera_thigh_f', 'sera_shin_f', 'sera_torso'],
      dragoon_emerald: ['kael_thigh_b', 'kael_shin_b', 'kael_thigh_f', 'kael_shin_f', 'kael_torso', 'kael_pauldron_far'],
      cleric_ivory: ['lyra_thigh_b', 'lyra_shin_b', 'lyra_thigh_f', 'lyra_shin_f', 'lyra_torso', 'lyra_pauldron_near'],
      ronin_haori: ['ronin_thigh_b', 'ronin_shin_b', 'ronin_thigh_f', 'ronin_shin_f', 'ronin_torso', 'ronin_pauldron_far'],
      ranger_woodland: ['rowan_thigh_b', 'rowan_shin_b', 'rowan_thigh_f', 'rowan_shin_f', 'rowan_torso'],
      shadowblade_obsidian: ['vex_thigh_b', 'vex_shin_b', 'vex_thigh_f', 'vex_shin_f', 'vex_torso'],
      paladin_silver: ['lucian_thigh_b', 'lucian_shin_b', 'lucian_thigh_f', 'lucian_shin_f', 'lucian_torso'],
    };
    const names = map[itemId] ?? [];
    const layers = names.map((n) => rigParts[n]).filter(Boolean);
    return layers.length ? compositeAndBlit(canvas, layers, 6) : false;
  }
  return false;
}

function compositeAndBlit(canvas, layers, pad = 6) {
  const w = Math.max(...layers.map((img) => img.naturalWidth || img.width || 0));
  const h = Math.max(...layers.map((img) => img.naturalHeight || img.height || 0));
  if (!w || !h) return false;
  const tmp = document.createElement('canvas');
  tmp.width = w;
  tmp.height = h;
  const g = tmp.getContext('2d');
  g.imageSmoothingEnabled = false;
  for (const img of layers) g.drawImage(img, 0, 0);
  return blitTightCropped(canvas, tmp, { pad });
}

export function resolveHeroRigLoadout(unit) {
  const lo = unit?.loadout ?? {};
  const weapon = WEAPON_ID_MAP[lo.weapon]
    ?? (unit?.id === 'sera' ? 'sapphire_staff'
      : unit?.id === 'kael' ? 'dragoon_halberd'
      : unit?.id === 'lyra' ? 'lunar_staff'
      : unit?.id === 'rowan' ? 'hunting_bow'
      : unit?.id === 'vex' ? 'scarlet_fangs'
      : unit?.id === 'lucian' ? 'royal_oath' : 'cobalt_sword');

  const outfitKey = lo.outfit
    ?? (unit?.id === 'sera' ? 'archmage_indigo'
      : unit?.id === 'kael' ? 'dragoon_emerald'
      : unit?.id === 'lyra' ? 'cleric_ivory'
      : unit?.id === 'rowan' ? 'ranger_woodland'
      : unit?.id === 'vex' ? 'shadowblade_obsidian'
      : unit?.id === 'lucian' ? 'paladin_silver' : 'knight_cobalt');
  const outfitParts = OUTFIT_ID_MAP[outfitKey] ?? OUTFIT_ID_MAP.knight_cobalt;

  const head = (lo.headgear && lo.headgear !== 'none' && HEADGEAR_ID_MAP[lo.headgear])
    ? HEADGEAR_ID_MAP[lo.headgear]
    : (HAIR_ID_MAP[lo.hair] ?? (unit?.id === 'rowan' ? 'rowan_hair' : unit?.id === 'vex' ? 'vex_hair' : unit?.id === 'lucian' ? 'lucian_hair' : 'alden_hair'));

  let cape = 'none';
  if (lo.cape === 'cape_crimson') cape = outfitKey === 'ronin_haori' ? 'ronin_cape' : 'alden_cape';
  else if (lo.cape === 'scarf_emerald') cape = 'kael_cape';
  else if (lo.cape === 'mantle_indigo') cape = 'sera_cape';
  else if (lo.cape === 'ronin_cape') cape = 'ronin_cape';
  else if (lo.cape === 'cobalt_cape') cape = 'cobalt_cape';
  else if (lo.cape === 'cape_ranger_amber' || lo.cape === 'rowan_cape') cape = 'rowan_cape';
  else if (lo.cape === 'cape_shadowblade_plum' || lo.cape === 'vex_cape') cape = 'vex_cape';
  else if (lo.cape === 'cape_royal_blue' || lo.cape === 'lucian_cape') cape = 'lucian_cape';
  else if ((!lo.cape || lo.cape === 'none') && outfitKey === 'cleric_ivory') cape = 'lyra_cape';
  else if ((!lo.cape || lo.cape === 'none') && outfitKey === 'ranger_woodland') cape = 'rowan_cape';
  else if ((!lo.cape || lo.cape === 'none') && outfitKey === 'shadowblade_obsidian') cape = 'vex_cape';
  else if ((!lo.cape || lo.cape === 'none') && outfitKey === 'paladin_silver') cape = 'lucian_cape';

  const defaultGloves = outfitParts.defaultGloves || 'knight_cobalt';
  const gloves = (lo.gloves && lo.gloves !== 'none' && (GLOVE_ID_MAP[lo.gloves] || GLOVE_PALETTES[lo.gloves]))
    ? (GLOVE_ID_MAP[lo.gloves] || lo.gloves)
    : defaultGloves;

  const defaultShoes = outfitParts.defaultShoes || 'knight_cobalt';
  const shoes = (lo.shoes && lo.shoes !== 'none' && (SHOE_ID_MAP[lo.shoes] || SHOE_PALETTES[lo.shoes]))
    ? (SHOE_ID_MAP[lo.shoes] || lo.shoes)
    : defaultShoes;

  const skinTone = (lo.skinTone && HERO_SKIN_TONES[lo.skinTone])
    ? lo.skinTone
    : (unit?.id && HERO_SKIN_TONES[unit.id] ? unit.id : 'alden');

  return {
    weapon,
    head,
    armor: outfitParts.armor,
    pauldron: outfitParts.pauldron,
    cape,
    legs: outfitParts.legs,
    gloves,
    defaultGloves,
    shoes,
    defaultShoes,
    skinTone,
  };
}

// ============================================================================
// EPX 4× PIXEL-ART ENGINE & PIXELFX SHADERS
// ============================================================================
function samePx(u, v) {
  if (u === v) return true;
  if (((u >>> 24) >= 128) !== ((v >>> 24) >= 128)) return false;
  if ((u >>> 24) < 128) return true;
  const dr = (u & 255) - (v & 255);
  const dg = ((u >>> 8) & 255) - ((v >>> 8) & 255);
  const db = ((u >>> 16) & 255) - ((v >>> 16) & 255);
  return dr * dr + dg * dg + db * db < 650;
}

function epx2x(src, w, h) {
  const ow = w * 2;
  const oh = h * 2;
  const out = new Uint32Array(ow * oh);
  const get = (x, y) => (x < 0 || y < 0 || x >= w || y >= h ? 0 : src[y * w + x]);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const P = get(x, y);
      const A = get(x, y - 1);
      const B = get(x + 1, y);
      const C = get(x - 1, y);
      const D = get(x, y + 1);
      const ox = x * 2;
      const oy = y * 2;
      out[oy * ow + ox]           = samePx(C, A) && !samePx(C, D) && !samePx(A, B) ? A : P;
      out[oy * ow + ox + 1]       = samePx(A, B) && !samePx(A, C) && !samePx(B, D) ? B : P;
      out[(oy + 1) * ow + ox]     = samePx(D, C) && !samePx(D, B) && !samePx(C, A) ? C : P;
      out[(oy + 1) * ow + ox + 1] = samePx(B, D) && !samePx(B, A) && !samePx(D, C) ? D : P;
    }
  }
  return out;
}

function buildEpxFromRaw(src, w, h) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if ((src[y * w + x] >>> 24) >= 128) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  const e2 = epx2x(src, w, h);
  return { w, h, raw: src, w4: w * 4, h4: h * 4, epx4: epx2x(e2, w * 2, h * 2), x0, y0, x1, y1 };
}

function getHeroPartEpx(cache, img) {
  if (!img) return null;
  let entry = cache.get(img);
  if (entry) return entry;
  const w = img.naturalWidth || img.width;
  const h = img.naturalHeight || img.height;
  if (!w || !h) return null;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const g = c.getContext('2d', { willReadFrequently: true });
  g.imageSmoothingEnabled = false;
  g.drawImage(img, 0, 0);
  const src = new Uint32Array(g.getImageData(0, 0, w, h).data.buffer);
  entry = buildEpxFromRaw(src, w, h);
  cache.set(img, entry);
  return entry;
}

function remapLuminanceRamp(lum, dark, mid, lit, hi) {
  const t = clamp((lum - 30) / 128, 0, 1);
  let r, g, b;
  if (t < 0.42) {
    const k = t / 0.42;
    r = lerp(dark[0], mid[0], k); g = lerp(dark[1], mid[1], k); b = lerp(dark[2], mid[2], k);
  } else if (t < 0.80) {
    const k = (t - 0.42) / 0.38;
    r = lerp(mid[0], lit[0], k); g = lerp(mid[1], lit[1], k); b = lerp(mid[2], lit[2], k);
  } else {
    const k = (t - 0.80) / 0.20;
    r = lerp(lit[0], hi[0], k); g = lerp(lit[1], hi[1], k); b = lerp(lit[2], hi[2], k);
  }
  return packRGBA(Math.round(r), Math.round(g), Math.round(b), 255);
}

function unpackRGB(col) {
  return [col & 255, (col >>> 8) & 255, (col >>> 16) & 255];
}

function getShoeShinPartEpx(cache, img, shinKey, shoeKey, defaultShoeKey) {
  const base = getHeroPartEpx(cache, img);
  if (!base || !shoeKey || shoeKey === defaultShoeKey) return base;
  const sPal = SHOE_PALETTES[shoeKey];
  if (!sPal) return base;
  if (!base._shoeVariants) base._shoeVariants = new Map();
  const vKey = `${shinKey}|${shoeKey}`;
  const hit = base._shoeVariants.get(vKey);
  if (hit) return hit;

  const { w, h, raw } = base;
  const out = new Uint32Array(raw);
  const cuffY = shinKey.startsWith('rowan_') ? 40 : shinKey.startsWith('lyra_') ? 42 : 41;
  for (let y = cuffY; y < h; y++) {
    for (let x = 0; x < w; x++) {
      // Preserve skirt/cloak hem & quiver pixels baked into non-boot regions of shin parts
      if (shinKey === 'sera_shin_b' && (x <= 32 || (x >= 42 && y <= 44))) continue;
      if (shinKey === 'lyra_shin_b' && x >= 42 && y <= 45) continue;
      if (shinKey === 'lyra_shin_f' && x <= 14 && y <= 44) continue;
      if (shinKey === 'rowan_shin_f' && x >= 25) continue;
      if (shinKey === 'rowan_shin_b' && x <= 33) continue;
      const i = y * w + x;
      const col = raw[i];
      if ((col >>> 24) < 128) continue;
      const r = col & 255, g = (col >>> 8) & 255, b = (col >>> 16) & 255;
      if (r <= 24 && g <= 22 && b <= 45) {
        out[i] = C_OUTLINE;
        continue;
      }
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      if (y === cuffY && sPal.cuffTrim) {
        const trim = sPal.cuffTrim;
        const k = clamp((lum - 30) / 110, 0.45, 1.15);
        out[i] = packRGBA(
          Math.min(255, Math.round(trim[0] * k)),
          Math.min(255, Math.round(trim[1] * k)),
          Math.min(255, Math.round(trim[2] * k)),
          255,
        );
      } else {
        out[i] = remapLuminanceRamp(lum, sPal.dark, sPal.mid, sPal.lit, sPal.hi);
      }
    }
  }
  const built = buildEpxFromRaw(out, w, h);
  base._shoeVariants.set(vKey, built);
  return built;
}

function remapNormRamp(t, dark, mid, lit, hi) {
  const u = clamp(t, 0, 1);
  let r, g, b;
  if (u < 0.36) {
    const k = u / 0.36;
    r = lerp(dark[0], mid[0], k); g = lerp(dark[1], mid[1], k); b = lerp(dark[2], mid[2], k);
  } else if (u < 0.74) {
    const k = (u - 0.36) / 0.38;
    r = lerp(mid[0], lit[0], k); g = lerp(mid[1], lit[1], k); b = lerp(mid[2], lit[2], k);
  } else {
    const k = (u - 0.74) / 0.26;
    r = lerp(lit[0], hi[0], k); g = lerp(lit[1], hi[1], k); b = lerp(lit[2], hi[2], k);
  }
  return packRGBA(Math.round(r), Math.round(g), Math.round(b), 255);
}

const isIdleSkinPx = (r, g, b) => r > g + 12 && g > b && (0.299 * r + 0.587 * g + 0.114 * b) > 78;

const IDLE_GLOVE_MASKS = {
  alden_plate: {
    bootOverlapY: 41,
    lumRange: [22, 136],
    isNearHand: (x, y, r, g, b) => (
      ((x >= 26 && x <= 30 && y >= 28 && y <= 29) || (x >= 27 && x <= 28 && y === 26) || (x === 28 && y === 27) || (x >= 30 && x <= 31 && y >= 29 && y <= 30))
      && (isIdleSkinPx(r, g, b) || (x >= 26 && x <= 29 && y >= 28 && y <= 29))
    ),
    isNearForearm: (x, y, r, g, b) => (
      (x === 34 && y >= 25 && y <= 29) || (x === 35 && y === 26) ||
      (x === 31 && y >= 28 && y <= 29) || (x === 32 && y === 29) ||
      (x >= 26 && x <= 30 && y >= 30 && y <= 31 && !(x === 30 && y === 30 && isIdleSkinPx(r, g, b)))
    ),
    isFarHand: (x, y) => x === 24 && y >= 25 && y <= 26,
    isFarForearm: (x, y) => (
      (x >= 19 && x <= 22 && y >= 22 && y <= 24) ||
      (x >= 22 && x <= 24 && y >= 25 && y <= 26) ||
      (x >= 22 && x <= 23 && y >= 27 && y <= 30)
    ),
    isTorsoForearm: (x, y) => (
      (x >= 32 && x <= 33 && y >= 25 && y <= 29) ||
      (x >= 21 && x <= 23 && y >= 23 && y <= 29 && !(x === 23 && (y === 23 || y === 28)))
    ),
    isTorsoNear: (x) => x >= 31,
    isFarArmForearm: (x, y) => (x === 18 && y === 23) || (x === 21 && y === 29),
    isFarArmHand: () => false,
    isCuffTrim: (x, y) => (x === 32 && y === 29) || (x === 23 && y === 27) || (x === 34 && y === 26),
  },
  ronin_haori: {
    bootOverlapY: 42,
    lumRange: [18, 125],
    isNearHand: (x, y, r, g, b) => (
      ((x >= 26 && x <= 30 && y >= 28 && y <= 29) || (x >= 30 && x <= 31 && y === 30) || (x === 31 && y === 29) || (x >= 27 && x <= 29 && y === 26))
      && (isIdleSkinPx(r, g, b) || (x >= 26 && x <= 29 && y >= 28 && y <= 29))
    ),
    isNearForearm: (x, y) => (
      (x === 34 && y >= 25 && y <= 30) || (x === 35 && y === 30) ||
      (x >= 31 && x <= 32 && y >= 28 && y <= 29) ||
      (x >= 26 && x <= 29 && y >= 30 && y <= 31)
    ),
    isFarHand: (x, y) => x >= 24 && x <= 25 && y === 28,
    isFarForearm: (x, y) => x >= 22 && x <= 24 && y >= 23 && y <= 25,
    isTorsoForearm: (x, y) => (
      (x >= 31 && x <= 33 && y >= 28 && y <= 31) ||
      (x >= 22 && x <= 23 && y >= 24 && y <= 26)
    ),
    isTorsoNear: (x) => x >= 31,
    isFarArmForearm: () => false,
    isFarArmHand: () => false,
    isCuffTrim: (x, y) => (x === 32 && y === 30) || (x === 22 && y === 25) || (x === 34 && y === 26),
  },
  sera_robes: {
    bootOverlapY: 43,
    lumRange: [14, 78],
    isNearHand: (x, y, r, g, b) => x >= 31 && x <= 34 && y >= 28 && y <= 31 && (isIdleSkinPx(r, g, b) || (x >= 31 && x <= 33 && y >= 29 && y <= 31)),
    isNearForearm: (x, y, r, g, b) => x >= 33 && x <= 35 && y >= 26 && y <= 30 && !(x >= 32 && x <= 34 && y >= 28 && y <= 30 && isIdleSkinPx(r, g, b)),
    isFarHand: (x, y) => x >= 16 && x <= 18 && y >= 22 && y <= 23,
    isFarForearm: (x, y) => x >= 20 && x <= 24 && y >= 23 && y <= 25,
    isTorsoForearm: (x, y, r, g, b) => (
      (x >= 31 && x <= 34 && y >= 25 && y <= 31 && !(x >= 31 && x <= 32 && y >= 28 && y <= 29 && isIdleSkinPx(r, g, b))) ||
      (x >= 21 && x <= 23 && y >= 22 && y <= 25)
    ),
    isTorsoNear: (x) => x >= 31,
    isFarArmForearm: (x, y) => x >= 15 && x <= 19 && y >= 23 && y <= 25 && !(x >= 17 && x <= 18 && y === 24),
    isFarArmHand: (x, y) => x >= 17 && x <= 18 && y === 24,
    isCuffTrim: (x, y) => (x === 34 && y === 27) || (x === 31 && y === 26) || (x === 21 && y === 25),
  },
  kael_scale: {
    bootOverlapY: 42,
    lumRange: [12, 160],
    isNearHand: (x, y, r, g, b) => (x >= 30 && x <= 33 && y >= 27 && y <= 29) && (isIdleSkinPx(r, g, b) || (x === 32 && y === 27) || (x === 33 && y === 28) || (x === 31 && y >= 27 && y <= 28)),
    isNearForearm: (x, y) => x >= 33 && x <= 37 && y >= 28 && y <= 32 && !(x === 33 && y === 28) && !(x >= 36 && x <= 37 && y === 31),
    isFarHand: (x, y) => x >= 18 && x <= 20 && y >= 22 && y <= 24,
    isFarForearm: () => false,
    isTorsoForearm: (x, y) => (
      (x >= 32 && x <= 34 && y >= 27 && y <= 32 && !(x === 32 && y >= 27 && y <= 28) && !(x === 33 && y === 28) && !(x === 31 && y >= 27 && y <= 28)) ||
      (x >= 20 && x <= 23 && y >= 24 && y <= 25)
    ),
    isTorsoNear: (x) => x >= 31,
    isFarArmForearm: (x, y) => x >= 18 && x <= 19 && y >= 25 && y <= 26,
    isFarArmHand: () => false,
    isCuffTrim: (x, y) => (x === 33 && y === 29) || (x === 34 && y === 30) || (x === 18 && y === 25),
  },
  lyra_vestments: {
    bootOverlapY: 43,
    lumRange: [22, 155],
    isNearHand: (x, y, r, g, b) => x >= 31 && x <= 33 && y >= 29 && y <= 31 && (isIdleSkinPx(r, g, b) || (x === 32 && y === 31)),
    isNearForearm: (x, y) => (x >= 33 && x <= 35 && y >= 24 && y <= 30) || (x === 31 && y === 32),
    isFarHand: (x, y) => x >= 16 && x <= 18 && y >= 21 && y <= 23,
    isFarForearm: () => false,
    isTorsoForearm: (x, y) => (
      (x >= 31 && x <= 34 && y >= 24 && y <= 31) ||
      (x >= 21 && x <= 23 && y >= 22 && y <= 26)
    ),
    isTorsoNear: (x) => x >= 31,
    isFarArmForearm: (x, y) => x === 21 && y === 22,
    isFarArmHand: () => false,
    isCuffTrim: (x, y) => (x === 31 && y === 32) || (x === 33 && y === 28) || (x === 22 && y === 26),
  },
  rowan_leather: {
    bootOverlapY: 43,
    lumRange: [22, 118],
    isNearHand: (x, y, r, g, b) => x >= 29 && x <= 32 && y >= 19 && y <= 21 && (isIdleSkinPx(r, g, b) || (x === 29 && y === 19)),
    isNearForearm: (x, y) => (x >= 33 && x <= 38 && y >= 19 && y <= 22) || (x >= 30 && x <= 31 && y === 23),
    isFarHand: (x, y) => x >= 9 && x <= 11 && y >= 20 && y <= 23,
    isFarForearm: () => false,
    isTorsoForearm: (x, y) => x >= 31 && x <= 33 && y >= 22 && y <= 23,
    isTorsoNear: () => true,
    isFarArmForearm: (x, y) => (x >= 12 && x <= 19 && y >= 19 && y <= 22) || (x >= 12 && x <= 14 && y === 23),
    isFarArmHand: () => false,
    isCuffTrim: (x, y) => (x === 33 && y === 20) || (x === 15 && y === 23) || (x === 14 && y === 21),
  },
  vex_stealth: {
    bootOverlapY: 99,
    lumRange: [16, 70],
    isNearHand: (x, y) => x >= 39 && x <= 40 && y >= 31 && y <= 32,
    isNearForearm: (x, y, r, g, b) => (
      x >= 36 && x <= 40 && y >= 25 && y <= 31
      && !(x >= 39 && x <= 40 && y >= 31 && y <= 32)
      && !(r > g + 16 && b > g + 10)
      && !(x === 36 && y === 29)
      && !(x === 37 && y === 30)
    ),
    isFarHand: () => false,
    isFarForearm: () => false,
    isTorsoForearm: () => false,
    isTorsoNear: () => false,
    isFarArmForearm: (x, y) => x >= 14 && x <= 18 && y >= 21 && y <= 24,
    isFarArmHand: (x, y) => x >= 12 && x <= 14 && y >= 25 && y <= 26,
    isCuffTrim: (x, y) => (x === 38 && y === 29) || (x === 15 && y === 23),
  },
};

function getGloveIdlePartEpx(cache, img, partType, loadout) {
  const base = getHeroPartEpx(cache, img);
  if (!base) return base;
  const gloveDiffers = loadout.gloves && loadout.gloves !== loadout.defaultGloves;
  const shoeDiffers = loadout.shoes && loadout.shoes !== loadout.defaultShoes;
  if (!gloveDiffers && (!shoeDiffers || partType !== 'near_arm')) return base;
  const maskCfg = IDLE_GLOVE_MASKS[loadout.armor];
  if (!maskCfg) return base;

  const gPal = GLOVE_PALETTES[loadout.gloves];
  const sPal = HERO_SKIN_TONES[loadout.skinTone] || HERO_SKIN_TONES.alden;
  if (!gPal) return base;

  if (!base._gloveVariants) base._gloveVariants = new Map();
  const vKey = `${loadout.armor}|${partType}|${loadout.gloves}|${loadout.skinTone}|${shoeDiffers ? 1 : 0}`;
  const hit = base._gloveVariants.get(vKey);
  if (hit) return hit;

  const { w, h, raw } = base;
  const out = new Uint32Array(raw);
  const [minLum, maxLum] = maskCfg.lumRange || [20, 130];
  const lumSpan = Math.max(24, maxLum - minLum);

  const remapGlovePx = (i, r, g, b, isNear, isTrim = false) => {
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (isTrim && (gPal.cuffTrim || gPal.brFL2)) {
      out[i] = isNear ? (gPal.cuffTrim || gPal.brFL2) : (gPal.brBL || gPal.cuffTrim || gPal.brFL2);
      return;
    }
    const t = clamp((lum - minLum) / lumSpan, 0, 1);
    const d = unpackRGB(isNear ? (gPal.brFD || gPal.brFM || gPal.brF) : (gPal.brBD || gPal.brBM || gPal.brB));
    const m = unpackRGB(isNear ? (gPal.brFM || gPal.brF) : (gPal.brBM || gPal.brB));
    const l = unpackRGB(isNear ? gPal.brF : gPal.brB);
    const hi = unpackRGB(isNear ? gPal.brFL : gPal.brBL);
    out[i] = remapNormRamp(t, d, m, l, hi);
  };

  const applyHandPx = (i, r, g, b, isNear) => {
    const lum = 0.299 * r + 0.587 * g + 0.114 * b;
    if (gPal.coveredHand) {
      // Map hand luminance across glove ramp (boost slightly on dark-handed heroes so gloved fists read crisp)
      const t = clamp((lum - Math.min(minLum, 45)) / Math.max(45, maxLum - Math.min(minLum, 45)), 0.18, 1);
      const d = unpackRGB(isNear ? (gPal.brFD || gPal.brFM || gPal.brF) : (gPal.brBD || gPal.brBM || gPal.brB));
      const m = unpackRGB(isNear ? (gPal.brFM || gPal.brF) : (gPal.brBM || gPal.brB));
      const l = unpackRGB(isNear ? gPal.brF : gPal.brB);
      const hi = unpackRGB(isNear ? gPal.brFL : gPal.brBL);
      out[i] = remapNormRamp(t, d, m, l, hi);
    } else {
      out[i] = isNear
        ? (lum > 155 ? sPal.skFL : lum > 110 ? sPal.skFM : sPal.skFD)
        : (lum > 140 ? sPal.skBL : lum > 95 ? sPal.skBM : sPal.skBD);
    }
  };

  const isMidnightInk = (r, g, b) => r <= 14 && g <= 12 && b <= 28;

  if (partType === 'near_arm') {
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const i = y * w + x;
        const col = raw[i];
        if ((col >>> 24) < 128) continue;
        // Clear boot-cuff overlaps from near_arm when shoes are swapped
        if (shoeDiffers && y >= maskCfg.bootOverlapY) {
          out[i] = 0;
          continue;
        }
        if (!gloveDiffers) continue;
        const r = col & 255, g = (col >>> 8) & 255, b = (col >>> 16) & 255;
        if (isMidnightInk(r, g, b)) continue;
        if (maskCfg.isNearHand(x, y, r, g, b)) {
          applyHandPx(i, r, g, b, true);
          continue;
        }
        if (maskCfg.isFarHand(x, y, r, g, b)) {
          applyHandPx(i, r, g, b, false);
          continue;
        }
        const isFarF = maskCfg.isFarForearm(x, y, r, g, b);
        const isNearF = maskCfg.isNearForearm(x, y, r, g, b);
        if (isFarF || isNearF) {
          const isTrim = Boolean(maskCfg.isCuffTrim && maskCfg.isCuffTrim(x, y));
          remapGlovePx(i, r, g, b, isNearF, isTrim);
        }
      }
    }
  } else if (partType === 'torso' && gloveDiffers) {
    for (let y = 18; y <= 34; y++) {
      for (let x = 18; x <= 36; x++) {
        const i = y * w + x;
        const col = raw[i];
        if ((col >>> 24) < 128) continue;
        const r = col & 255, g = (col >>> 8) & 255, b = (col >>> 16) & 255;
        if (isMidnightInk(r, g, b)) continue;
        if (!maskCfg.isTorsoForearm(x, y, r, g, b)) continue;
        const isNear = maskCfg.isTorsoNear(x);
        const isTrim = Boolean(maskCfg.isCuffTrim && maskCfg.isCuffTrim(x, y));
        remapGlovePx(i, r, g, b, isNear, isTrim);
      }
    }
  } else if (partType === 'far_arm' && gloveDiffers) {
    for (let y = 18; y <= 32; y++) {
      for (let x = 11; x <= 24; x++) {
        const i = y * w + x;
        const col = raw[i];
        if ((col >>> 24) < 128) continue;
        const r = col & 255, g = (col >>> 8) & 255, b = (col >>> 16) & 255;
        if (isMidnightInk(r, g, b)) continue;
        if (maskCfg.isFarArmHand && maskCfg.isFarArmHand(x, y, r, g, b)) {
          applyHandPx(i, r, g, b, false);
          continue;
        }
        if (!maskCfg.isFarArmForearm(x, y, r, g, b)) continue;
        const isTrim = Boolean(maskCfg.isCuffTrim && maskCfg.isCuffTrim(x, y));
        remapGlovePx(i, r, g, b, false, isTrim);
      }
    }
  }

  const built = buildEpxFromRaw(out, w, h);
  base._gloveVariants.set(vKey, built);
  return built;
}

function ensureRigBuffers(renderer) {
  if (renderer._heroRigBuf) return renderer._heroRigBuf;
  const wc = document.createElement('canvas');
  wc.width = FW;
  wc.height = FH;
  const wg = wc.getContext('2d');
  wg.imageSmoothingEnabled = false;
  const wi = wg.createImageData(FW, FH);

  const lc = document.createElement('canvas');
  lc.width = FW;
  lc.height = FH;
  const lg = lc.getContext('2d');
  lg.imageSmoothingEnabled = false;
  const li = lg.createImageData(FW, FH);

  renderer._heroRigBuf = {
    wc, wg, wi, color: new Uint32Array(wi.data.buffer),
    lc, lg, li, light: new Uint32Array(li.data.buffer),
    maskA: new Uint8Array(FW * FH),
    maskB: new Uint8Array(FW * FH),
    maskC: new Uint8Array(FW * FH),
    maskD: new Uint8Array(FW * FH),
    epxCache: new WeakMap(),
  };
  return renderer._heroRigBuf;
}

let activeGpuSink = null;

function pointInQuadScanline(ix, iy, pts) {
  const py = iy + 0.5;
  let xMin = 1e9, xMax = -1e9, hits = 0;
  for (let i = 0, j = 3; i < 4; j = i++) {
    const yi = pts[i][1], yj = pts[j][1];
    if ((yi <= py && yj > py) || (yj <= py && yi > py)) {
      const x = pts[i][0] + ((py - yi) / (yj - yi)) * (pts[j][0] - pts[i][0]);
      if (x < xMin) xMin = x;
      if (x > xMax) xMax = x;
      hits++;
    }
  }
  if (hits < 2) return false;
  return ix >= Math.ceil(xMin - 0.5) && ix <= Math.floor(xMax - 0.5);
}

function putPx(color, cw, ch, x, y, col) {
  const ix = x | 0;
  const iy = y | 0;
  if (!col || ix < 0 || iy < 0 || ix >= cw || iy >= ch) return;
  if (activeGpuSink) {
    activeGpuSink.push({ type: 'px', x: ix, y: iy, col, a: 1 });
    return;
  }
  color[iy * cw + ix] = col;
}

function blendPx(color, cw, ch, x, y, col, a) {
  const ix = x | 0;
  const iy = y | 0;
  if (!col || a <= 0.004 || ix < 0 || iy < 0 || ix >= cw || iy >= ch) return;
  if (activeGpuSink) {
    activeGpuSink.push({ type: 'px', x: ix, y: iy, col, a: a >= 0.995 ? 1 : a });
    return;
  }
  if (a >= 0.995) {
    color[iy * cw + ix] = col;
    return;
  }
  const idx = iy * cw + ix;
  const d = color[idx];
  const da = (d >>> 24) / 255;
  const oa = a + da * (1 - a);
  const k = a / oa;
  color[idx] = (((oa * 255) & 255) << 24)
    | ((((col >>> 16) & 255) * k + ((d >>> 16) & 255) * (1 - k)) << 16)
    | ((((col >>> 8) & 255) * k + ((d >>> 8) & 255) * (1 - k)) << 8)
    | (((col & 255) * k + (d & 255) * (1 - k)) | 0);
}

function addLight(light, cw, ch, x, y, r, g, b, k) {
  const ix = x | 0;
  const iy = y | 0;
  if (k <= 0.004 || ix < 0 || iy < 0 || ix >= cw || iy >= ch) return;
  if (activeGpuSink) {
    activeGpuSink.push({ type: 'lightPx', x: ix, y: iy, r, g, b, k });
    return;
  }
  const idx = iy * cw + ix;
  const d = light[idx];
  const nr = Math.min(255, (d & 255) + r * k) | 0;
  const ng = Math.min(255, ((d >>> 8) & 255) + g * k) | 0;
  const nb = Math.min(255, ((d >>> 16) & 255) + b * k) | 0;
  light[idx] = (Math.max(nr, ng, nb) << 24) | (nb << 16) | (ng << 8) | nr;
}

function drawGlow(light, cw, ch, cx, cy, rad, r, g, b, k) {
  if (rad <= 0.5 || k <= 0.004) return;
  if (activeGpuSink) {
    activeGpuSink.push({ type: 'glow', cx, cy, rad, r, g, b, k });
    return;
  }
  const x0 = Math.max(0, Math.floor(cx - rad));
  const x1 = Math.min(cw - 1, Math.ceil(cx + rad));
  const y0 = Math.max(0, Math.floor(cy - rad));
  const y1 = Math.min(ch - 1, Math.ceil(cy + rad));
  const invR = 1 / rad;
  for (let y = y0; y <= y1; y++) {
    const dy = (y + 0.5 - cy) * invR;
    const dy2 = dy * dy;
    for (let x = x0; x <= x1; x++) {
      const dx = (x + 0.5 - cx) * invR;
      const d2 = dx * dx + dy2;
      if (d2 >= 1) continue;
      const fall = 1 - d2;
      addLight(light, cw, ch, x, y, r, g, b, k * fall * fall);
    }
  }
}

function drawPxLine(color, light, cw, ch, x0, y0, x1, y1, col, alpha, glowRGB, glowK) {
  let ix0 = Math.round(x0), iy0 = Math.round(y0);
  const ix1 = Math.round(x1), iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0), dy = Math.abs(iy1 - iy0);
  const sx = ix0 < ix1 ? 1 : -1, sy = iy0 < iy1 ? 1 : -1;
  let err = dx - dy;
  for (let s = 0; s < 120; s++) {
    if (iy0 >= 1 && iy0 <= FOOT_Y && ix0 >= 1 && ix0 < cw - 1) {
      blendPx(color, cw, ch, ix0, iy0, col, alpha);
      if (light && glowRGB && glowK > 0.01) addLight(light, cw, ch, ix0, iy0, glowRGB[0], glowRGB[1], glowRGB[2], glowK);
    }
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = err * 2;
    if (e2 > -dy) { err -= dy; ix0 += sx; }
    if (e2 < dx)  { err += dx; iy0 += sy; }
  }
}

function fillPolyMask(mask, cw, ch, pts) {
  let minY = ch, maxY = -1;
  for (let i = 0; i < pts.length; i++) {
    if (pts[i][1] < minY) minY = pts[i][1];
    if (pts[i][1] > maxY) maxY = pts[i][1];
  }
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(ch - 1, Math.ceil(maxY));
  const n = pts.length;
  for (let y = y0; y <= y1; y++) {
    const py = y + 0.5;
    const xs = [];
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const yi = pts[i][1], yj = pts[j][1];
      if ((yi <= py && yj > py) || (yj <= py && yi > py)) {
        xs.push(pts[i][0] + ((py - yi) / (yj - yi)) * (pts[j][0] - pts[i][0]));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.max(0, Math.ceil(xs[k] - 0.5));
      const xb = Math.min(cw - 1, Math.floor(xs[k + 1] - 0.5));
      for (let x = xa; x <= xb; x++) mask[y * cw + x] = 1;
    }
  }
}

function fillPolyColor(color, light, cw, ch, pts, col, alpha, glowRGB, glowK, maxClipY) {
  if (activeGpuSink) {
    if (pts && pts.length >= 3 && (alpha > 0.004 || (light && glowRGB && glowK > 0.01))) {
      activeGpuSink.push({
        type: 'poly',
        pts,
        col,
        alpha: alpha >= 0.995 ? 1 : alpha,
        hasLight: Boolean(light && glowRGB && glowK > 0.01),
        glowRGB,
        glowK,
        maxClipY: maxClipY == null ? ch - 1 : maxClipY,
      });
    }
    return;
  }
  let minY = ch, maxY = -1;
  for (let i = 0; i < pts.length; i++) {
    if (pts[i][1] < minY) minY = pts[i][1];
    if (pts[i][1] > maxY) maxY = pts[i][1];
  }
  const y0 = Math.max(0, Math.floor(minY));
  const y1 = Math.min(maxClipY, Math.min(ch - 1, Math.ceil(maxY)));
  const n = pts.length;
  for (let y = y0; y <= y1; y++) {
    const py = y + 0.5;
    const xs = [];
    for (let i = 0, j = n - 1; i < n; j = i++) {
      const yi = pts[i][1], yj = pts[j][1];
      if ((yi <= py && yj > py) || (yj <= py && yi > py)) {
        xs.push(pts[i][0] + ((py - yi) / (yj - yi)) * (pts[j][0] - pts[i][0]));
      }
    }
    xs.sort((a, b) => a - b);
    for (let k = 0; k + 1 < xs.length; k += 2) {
      const xa = Math.max(0, Math.ceil(xs[k] - 0.5));
      const xb = Math.min(cw - 1, Math.floor(xs[k + 1] - 0.5));
      for (let x = xa; x <= xb; x++) {
        blendPx(color, cw, ch, x, y, col, alpha);
        if (light && glowRGB && glowK > 0.01) addLight(light, cw, ch, x, y, glowRGB[0], glowRGB[1], glowRGB[2], glowK);
      }
    }
  }
}

function blitPartEpx(color, light, cw, ch, epx, pivotX, pivotY, destX, destY, rotDeg = 0, opts = {}) {
  if (!epx || epx.x1 < 0) return;
  if (activeGpuSink) {
    activeGpuSink.push({
      type: 'part',
      epx,
      pivotX,
      pivotY,
      destX,
      destY,
      rotDeg,
      opts,
      hasLight: Boolean(light),
    });
    return;
  }
  const { wave = null, flash = 0, glint = null, emissiveFire = false, emissiveFrost = false, emissiveOrb = null, extraPad = 4, maxClipY = FOOT_Y + 2, scaleX = 1, scaleY = 1 } = opts;
  const hasScale = Math.abs(scaleX - 1) > 0.005 || Math.abs(scaleY - 1) > 0.005;

  // Fast exact 1:1 native-pixel copy when unrotated, unscaled & non-waving (zero EPX blur on faces, helms, armor & boots!)
  if (!wave && !hasScale && Math.abs(rotDeg) < 0.85 && epx.raw) {
    const ox = Math.round(destX - pivotX);
    const oy = Math.round(destY - pivotY);
    const { w: sw, raw, x0, y0, x1, y1 } = epx;
    const ly0 = Math.max(y0, -oy);
    const ly1 = Math.min(y1, Math.min(maxClipY, ch - 1) - oy);
    const lx0 = Math.max(x0, -ox);
    const lx1 = Math.min(x1, cw - 1 - ox);
    const hasPerPixelFx = emissiveFire || emissiveFrost || Boolean(emissiveOrb) || Boolean(glint) || flash > 0.01;
    if (!hasPerPixelFx) {
      for (let ly = ly0; ly <= ly1; ly++) {
        const sRow = ly * sw;
        const dRow = (ly + oy) * cw + ox;
        for (let lx = lx0; lx <= lx1; lx++) {
          const col = raw[sRow + lx];
          if ((col >>> 24) >= 128) color[dRow + lx] = col | 0xff000000;
        }
      }
      return;
    }
    for (let ly = ly0; ly <= ly1; ly++) {
      const sRow = ly * sw;
      const dRow = (ly + oy) * cw + ox;
      for (let lx = lx0; lx <= lx1; lx++) {
        const col = raw[sRow + lx];
        if ((col >>> 24) < 128) continue;
        let r = col & 255, g = (col >>> 8) & 255, b = (col >>> 16) & 255;
        const sx = lx + ox;
        const sy = ly + oy;
        if (emissiveFire && light && r > 200 && g > 90 && b < 110) {
          addLight(light, cw, ch, sx, sy, 255, 130, 38, 0.44);
        }
        if (emissiveFrost && light && b > 175 && g > 130 && b > r + 30) {
          addLight(light, cw, ch, sx, sy, 88, 224, 255, 0.44);
        }
        if (emissiveOrb === 'sapphire' && light && b > 160 && b > r + 40) {
          addLight(light, cw, ch, sx, sy, 90, 188, 255, 0.52);
        }
        if (emissiveOrb === 'lunar' && light && r > 210 && g > 170 && lx < 18 && ly < 20) {
          addLight(light, cw, ch, sx, sy, 255, 218, 120, 0.48);
        }
        if (emissiveOrb === 'astral' && light && ((r > 180 && g > 195 && b > 225) || (r > 220 && g > 205 && b > 140)) && lx < 22 && ly < 22) {
          addLight(light, cw, ch, sx, sy, 188, 214, 255, 0.50);
        }
        if (glint) {
          const bu = ((glint.pivotX - lx) * (glint.ax ?? 1) + (glint.pivotY - ly) * (glint.ay ?? 0)) / glint.len;
          if (bu >= 0 && bu <= 1.05) {
            const dg = Math.abs(bu - glint.u);
            if (dg < glint.width) {
              const gk = 1 - dg / glint.width;
              const boost = gk * gk * glint.boost;
              r = Math.min(255, r + boost * glint.rgb[0] * 0.65) | 0;
              g = Math.min(255, g + boost * glint.rgb[1] * 0.65) | 0;
              b = Math.min(255, b + boost * glint.rgb[2] * 0.65) | 0;
              if (light && boost > 0.25) addLight(light, cw, ch, sx, sy, glint.rgb[0], glint.rgb[1], glint.rgb[2], boost * 0.46);
            }
          }
        }
        if (flash > 0.01) {
          r = lerp(r, 255, flash) | 0;
          g = lerp(g, 255, flash) | 0;
          b = lerp(b, 255, flash) | 0;
        }
        color[dRow + lx] = 0xff000000 | (b << 16) | (g << 8) | r;
      }
    }
    return;
  }

  const rad = rotDeg * Math.PI / 180;
  const cosA = Math.cos(rad), sinA = Math.sin(rad);
  const invSX = Math.abs(scaleX) > 0.05 ? (1 / scaleX) : 1;
  const invSY = Math.abs(scaleY) > 0.05 ? (1 / scaleY) : 1;
  const bx0 = epx.x0 - extraPad, bx1 = epx.x1 + extraPad, by0 = epx.y0 - extraPad, by1 = epx.y1 + extraPad;
  const corners = [[bx0, by0], [bx1, by0], [bx0, by1], [bx1, by1]];
  let sx0 = cw, sx1 = -1, sy0 = ch, sy1 = -1;
  for (const [cx, cy] of corners) {
    const lx = (cx - pivotX) * scaleX, ly = (cy - pivotY) * scaleY;
    const dx = lx * cosA - ly * sinA + destX;
    const dy = lx * sinA + ly * cosA + destY;
    if (dx < sx0) sx0 = dx; if (dx > sx1) sx1 = dx;
    if (dy < sy0) sy0 = dy; if (dy > sy1) sy1 = dy;
  }
  sx0 = Math.max(0, Math.floor(sx0)); sx1 = Math.min(cw - 1, Math.ceil(sx1));
  sy0 = Math.max(0, Math.floor(sy0)); sy1 = Math.min(maxClipY, Math.min(ch - 1, Math.ceil(sy1)));

  const { epx4, w4, h4 } = epx;
  for (let sy = sy0; sy <= sy1; sy++) {
    const dy = sy + 0.5 - destY;
    const dRow = sy * cw;
    for (let sx = sx0; sx <= sx1; sx++) {
      const dx = sx + 0.5 - destX;
      let lx = (dx * cosA + dy * sinA) * invSX + pivotX;
      let ly = (-dx * sinA + dy * cosA) * invSY + pivotY;
      if (wave) {
        const dist = Math.hypot((lx - wave.ax) * wave.sx, (ly - wave.ay) * wave.sy);
        const wMask = smoothstep(wave.minD, wave.maxD, dist);
        if (wMask > 0.001) {
          const travel = (lx - wave.ax) * wave.freqX + (ly - wave.ay) * wave.freqY;
          const w1 = Math.sin(wave.phase - travel);
          const w2 = Math.sin(wave.phase * 1.72 - travel * 1.48 + 1.1) * 0.40;
          const amp = wave.amp * wMask;
          lx -= (w1 * 0.42 + w2 * 0.22) * amp + wave.gustX * wMask;
          ly -= (w1 * 0.98 + w2 * 0.48) * amp + wave.gustY * wMask;
        }
      }
      const ex = Math.floor(lx * 4);
      const ey = Math.floor(ly * 4);
      if (ex < 0 || ey < 0 || ex >= w4 || ey >= h4) continue;
      const col = epx4[ey * w4 + ex];
      if ((col >>> 24) < 128) continue;

      let r = col & 255, g = (col >>> 8) & 255, b = (col >>> 16) & 255;
      if (emissiveFire && light && r > 200 && g > 90 && b < 110) {
        addLight(light, cw, ch, sx, sy, 255, 130, 38, 0.44);
      }
      if (emissiveFrost && light && b > 175 && g > 130 && b > r + 30) {
        addLight(light, cw, ch, sx, sy, 88, 224, 255, 0.44);
      }
      if (emissiveOrb === 'sapphire' && light && b > 160 && b > r + 40) {
        addLight(light, cw, ch, sx, sy, 90, 188, 255, 0.52);
      }
      if (emissiveOrb === 'lunar' && light && r > 210 && g > 170 && lx < 18 && ly < 20) {
        addLight(light, cw, ch, sx, sy, 255, 218, 120, 0.48);
      }
      if (emissiveOrb === 'astral' && light && ((r > 180 && g > 195 && b > 225) || (r > 220 && g > 205 && b > 140)) && lx < 22 && ly < 22) {
        addLight(light, cw, ch, sx, sy, 188, 214, 255, 0.50);
      }
      if (glint) {
        const bu = ((glint.pivotX - lx) * (glint.ax ?? 1) + (glint.pivotY - ly) * (glint.ay ?? 0)) / glint.len;
        if (bu >= 0 && bu <= 1.05) {
          const dg = Math.abs(bu - glint.u);
          if (dg < glint.width) {
            const gk = 1 - dg / glint.width;
            const boost = gk * gk * glint.boost;
            r = Math.min(255, r + boost * glint.rgb[0] * 0.65) | 0;
            g = Math.min(255, g + boost * glint.rgb[1] * 0.65) | 0;
            b = Math.min(255, b + boost * glint.rgb[2] * 0.65) | 0;
            if (light && boost > 0.25) addLight(light, cw, ch, sx, sy, glint.rgb[0], glint.rgb[1], glint.rgb[2], boost * 0.46);
          }
        }
      }
      if (flash > 0.01) {
        r = lerp(r, 255, flash) | 0;
        g = lerp(g, 255, flash) | 0;
        b = lerp(b, 255, flash) | 0;
      }
      color[dRow + sx] = 0xff000000 | (b << 16) | (g << 8) | r;
    }
  }
}

// ============================================================================
// PERSPECTIVE-SHIFT HELPERS: BACK-TURN HEAD, 3D WRAPPING SMEARS & BLITZ STREAKS
// ============================================================================
function getBackHeadPartEpx(epx) {
  if (!epx || !epx.raw) return epx;
  if (epx._backHeadVariant) return epx._backHeadVariant;
  const { w, h, raw, x0, y0, x1, y1 } = epx;
  const out = new Uint32Array(raw);
  // Sample the hero's authentic hair/helm palette from the upper/back crown (avoiding midnight ink & skin)
  const hairSamples = [];
  const crownY1 = Math.min(y1, y0 + Math.max(5, Math.floor((y1 - y0) * 0.55)));
  const backX0 = Math.max(x0, x0 + Math.floor((x1 - x0) * 0.42));
  for (let y = y0; y <= crownY1; y++) {
    for (let x = backX0; x <= x1; x++) {
      const col = raw[y * w + x];
      if ((col >>> 24) < 128) continue;
      const r = col & 255, g = (col >>> 8) & 255, b = (col >>> 16) & 255;
      if (r <= 18 && g <= 16 && b <= 34) continue; // outline
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      hairSamples.push({ col, lum });
    }
  }
  hairSamples.sort((a, b) => a.lum - b.lum);
  const pickHair = (t) => {
    if (!hairSamples.length) return packRGBA(44, 34, 48, 255);
    return hairSamples[Math.min(hairSamples.length - 1, Math.max(0, Math.floor(t * (hairSamples.length - 1))))].col;
  };
  const hDark = pickHair(0.18);
  const hMid  = pickHair(0.50);
  const hLit  = pickHair(0.82);

  // Replace front-lower face/eye pixels with layered back-of-head hair strands (zero eyes/skin showing!)
  const faceY0 = y0 + Math.max(4, Math.floor((y1 - y0) * 0.34));
  const faceX1 = x0 + Math.floor((x1 - x0) * 0.62);
  for (let y = faceY0; y <= y1; y++) {
    for (let x = x0; x <= faceX1; x++) {
      const i = y * w + x;
      const col = raw[i];
      if ((col >>> 24) < 128) continue;
      const r = col & 255, g = (col >>> 8) & 255, b = (col >>> 16) & 255;
      if (r <= 18 && g <= 16 && b <= 34) continue; // keep 1px midnight ink contour
      // Detect face skin / eye whites / iris pixels (warm skin or bright eye pixels in lower-front quadrant)
      const isSkinOrEye = (r > 115 && g > 70 && r >= g - 8 && (r - b) > 14) || (r > 180 && g > 180 && b > 175) || (y >= faceY0 + 2 && x <= faceX1 - 1);
      if (isSkinOrEye) {
        const strand = ((x * 3 + y) % 5);
        const ny = (y - faceY0) / Math.max(1, y1 - faceY0);
        out[i] = ny > 0.72 ? hDark : strand === 0 ? hLit : strand <= 2 ? hMid : hDark;
      }
    }
  }
  epx._backHeadVariant = buildEpxFromRaw(out, w, h);
  return epx._backHeadVariant;
}

function drawWrapSlashFX(color, light, cx, cy, spec, wMeta, pass) {
  if (!spec || !(spec.intensity > 0.02)) return;
  const style = spec.palette === 'void'
    ? { core: packRGBA(246, 252, 255), mid: packRGBA(118, 210, 255), outer: packRGBA(42, 74, 214), glowRGB: [96, 178, 255], sparkA: packRGBA(232, 248, 255), sparkB: packRGBA(112, 194, 255) }
    : spec.palette === 'crimson'
      ? { core: packRGBA(255, 250, 232), mid: packRGBA(255, 92, 52), outer: packRGBA(178, 24, 34), glowRGB: [255, 86, 44], sparkA: packRGBA(255, 236, 174), sparkB: packRGBA(255, 96, 48) }
      : spec.palette === 'silver'
        ? { core: packRGBA(252, 254, 255), mid: packRGBA(192, 224, 252), outer: packRGBA(92, 134, 196), glowRGB: [176, 216, 255], sparkA: packRGBA(255, 255, 255), sparkB: packRGBA(164, 206, 252) }
        : spec.palette === 'gold'
          ? { core: packRGBA(255, 254, 236), mid: packRGBA(255, 204, 72), outer: packRGBA(214, 108, 24), glowRGB: [255, 188, 56], sparkA: packRGBA(255, 246, 192), sparkB: packRGBA(255, 162, 42) }
          : wMeta;
  const inten = clamp(spec.intensity, 0, 1.35);
  const rgb = style.glowRGB || [255, 180, 96];

  if (spec.mode === 'ring') {
    const rings = spec.doubleRing ? [1.0, 0.68] : [1.0];
    const tilt = (spec.tiltDeg || 0) * Math.PI / 180;
    const cosT = Math.cos(tilt), sinT = Math.sin(tilt);
    const a0 = (spec.startDeg ?? -175) * Math.PI / 180;
    const a1 = (spec.endDeg ?? 175) * Math.PI / 180;
    const steps = 48;
    for (let ri = 0; ri < rings.length; ri++) {
      const sc = rings[ri];
      const rx = (spec.rx || 30) * sc;
      const ry = (spec.ry || 11) * sc;
      const maxThick = (spec.thick || 6.5) * (ri === 0 ? 1 : 0.62);
      const ptAt = (u) => {
        const ang = lerp(a0, a1, u);
        const sa = Math.sin(ang), ca = Math.cos(ang);
        const taper = Math.pow(Math.sin(u * Math.PI), 0.50) * (0.32 + 0.68 * Math.pow(u, 0.65));
        const th = Math.max(1.3, maxThick * taper);
        const lx = ca * rx, ly = sa * ry;
        const px = cx + lx * cosT - ly * sinT;
        const py = cy + lx * sinT + ly * cosT;
        const nx = (ca / Math.max(1, rx)) * cosT - (sa / Math.max(1, ry)) * sinT;
        const ny = (ca / Math.max(1, rx)) * sinT + (sa / Math.max(1, ry)) * cosT;
        const nL = Math.max(1e-4, Math.hypot(nx, ny));
        return { px, py, ux: nx / nL, uy: ny / nL, th, taper, isFront: sa >= 0 };
      };
      for (let i = 0; i < steps - 1; i++) {
        const p0 = ptAt(i / (steps - 1));
        const p1 = ptAt((i + 1) / (steps - 1));
        if ((pass === 'front') !== p0.isFront && (pass === 'front') !== p1.isFront) continue;
        const tap = (p0.taper + p1.taper) * 0.5;
        // 3 seamless solid ribbon bands: outer saturated aura -> mid bright body -> razor white-hot leading edge
        const bands = [
          { f0: -0.50, f1: 0.50, col: style.outer, a: 0.62 * inten * tap, g: 0.22 * inten * tap },
          { f0: -0.18, f1: 0.50, col: style.mid,   a: 0.88 * inten * tap, g: 0.36 * inten * tap },
          { f0:  0.22, f1: 0.50, col: style.core,  a: 0.98 * inten * tap, g: 0.58 * inten * tap },
        ];
        for (const b of bands) {
          fillPolyColor(color, light, FW, FH, [
            [p0.px + p0.ux * p0.th * b.f0, p0.py + p0.uy * p0.th * b.f0],
            [p0.px + p0.ux * p0.th * b.f1, p0.py + p0.uy * p0.th * b.f1],
            [p1.px + p1.ux * p1.th * b.f1, p1.py + p1.uy * p1.th * b.f1],
            [p1.px + p1.ux * p1.th * b.f0, p1.py + p1.uy * p1.th * b.f0],
          ], b.col, clamp(b.a, 0, 1), rgb, b.g, FOOT_Y);
        }
      }
    }
    if (pass === 'front' && spec.sparks) {
      const seed = spec.seed || 7;
      for (let s = 0; s < spec.sparks; s++) {
        const ang = lerp(a0, a1, ((s * 0.37 + seed * 0.13) % 1));
        const rMul = 0.85 + ((s * 0.29) % 0.42);
        const lx = Math.cos(ang) * (spec.rx || 30) * rMul;
        const ly = Math.sin(ang) * (spec.ry || 11) * rMul;
        const sx = Math.round(cx + lx * cosT - ly * sinT);
        const sy = Math.round(cy + lx * sinT + ly * cosT);
        if (sx >= 1 && sx < FW - 1 && sy >= 1 && sy <= FOOT_Y) {
          putPx(color, FW, FH, sx, sy, s % 2 ? style.sparkA : style.sparkB);
          if (light) drawGlow(light, FW, FH, sx, sy, 2.5, rgb[0], rgb[1], rgb[2], 0.45 * inten);
        }
      }
    }
    return;
  }

  if (spec.mode === 'cross' && pass === 'front') {
    const angles = [spec.angleA ?? -36, spec.angleB ?? 36];
    const halfLen = spec.len || 34;
    const thick = spec.thick || 4.8;
    for (let ai = 0; ai < angles.length; ai++) {
      const rad = angles[ai] * Math.PI / 180;
      const dx = Math.cos(rad), dy = Math.sin(rad);
      const nx = -dy, ny = dx;
      const steps = Math.ceil(halfLen * 2.2);
      for (let i = 0; i <= steps; i++) {
        const u = (i / steps) * 2 - 1; // -1..1
        const taper = Math.pow(Math.max(0, 1 - u * u), 0.55);
        const th = Math.max(1.0, thick * taper);
        const px = cx + dx * u * halfLen;
        const py = cy + dy * u * halfLen;
        const rHalf = Math.ceil(th * 0.55);
        for (let r = -rHalf; r <= rHalf; r++) {
          const k = 1 - Math.abs(r) / Math.max(1, rHalf + 0.4);
          const sx = Math.round(px + nx * r);
          const sy = Math.round(py + ny * r);
          if (sx < 1 || sx >= FW - 1 || sy < 1 || sy > FOOT_Y) continue;
          const col = k > 0.68 ? style.core : k > 0.34 ? style.mid : style.outer;
          blendPx(color, FW, FH, sx, sy, col, clamp(inten * (0.45 + 0.55 * k) * taper, 0, 1));
          if (light && (i % 2 === 0)) addLight(light, FW, FH, sx, sy, rgb[0], rgb[1], rgb[2], 0.48 * inten * k * taper);
        }
      }
    }
    if (light) drawGlow(light, FW, FH, cx, cy, 11, rgb[0], rgb[1], rgb[2], 0.55 * inten);
    return;
  }

  if (spec.mode === 'vertical' && pass === 'front') {
    // High-impact solid tapered vertical plunge / rising dragon crescent ribbon
    const rx = spec.rx || 22;
    const ry = spec.ry || 34;
    const a0 = (spec.startDeg ?? -110) * Math.PI / 180;
    const a1 = (spec.endDeg ?? 115) * Math.PI / 180;
    const maxThick = spec.thick || 9.0;
    const steps = 38;
    const ptAt = (u) => {
      const ang = lerp(a0, a1, u);
      const taper = Math.pow(Math.sin(u * Math.PI), 0.46) * (0.30 + 0.70 * u);
      const th = Math.max(1.4, maxThick * taper);
      const px = cx + Math.cos(ang) * rx;
      const py = cy + Math.sin(ang) * ry;
      return { px, py, ux: Math.cos(ang), uy: Math.sin(ang), th, taper };
    };
    for (let i = 0; i < steps - 1; i++) {
      const p0 = ptAt(i / (steps - 1));
      const p1 = ptAt((i + 1) / (steps - 1));
      const tap = (p0.taper + p1.taper) * 0.5;
      const bands = [
        { f0: -0.50, f1: 0.50, col: style.outer, a: 0.64 * inten * tap, g: 0.24 * inten * tap },
        { f0: -0.16, f1: 0.50, col: style.mid,   a: 0.90 * inten * tap, g: 0.38 * inten * tap },
        { f0:  0.22, f1: 0.50, col: style.core,  a: 0.98 * inten * tap, g: 0.60 * inten * tap },
      ];
      for (const b of bands) {
        fillPolyColor(color, light, FW, FH, [
          [p0.px + p0.ux * p0.th * b.f0, p0.py + p0.uy * p0.th * b.f0],
          [p0.px + p0.ux * p0.th * b.f1, p0.py + p0.uy * p0.th * b.f1],
          [p1.px + p1.ux * p1.th * b.f1, p1.py + p1.uy * p1.th * b.f1],
          [p1.px + p1.ux * p1.th * b.f0, p1.py + p1.uy * p1.th * b.f0],
        ], b.col, clamp(b.a, 0, 1), rgb, b.g, FOOT_Y);
      }
    }
  }
}

function drawBlitzStreakFX(color, light, cx, cy, spec, wMeta) {
  if (!spec || !(spec.intensity > 0.02)) return;
  const inten = clamp(spec.intensity, 0, 1.3);
  const dx = spec.dirX ?? 1;
  const dy = spec.dirY ?? 0;
  const L = Math.max(1e-4, Math.hypot(dx, dy));
  const ux = dx / L, uy = dy / L;
  const nx = -uy, ny = ux;
  const len = spec.len || 48;
  const spread = spec.spread || 10;
  const bands = spec.bands || 7;
  const isCrimson = spec.palette === 'crimson';
  const core = packRGBA(255, 252, 240);
  const mid = isCrimson ? packRGBA(255, 96, 56) : (wMeta.mid || packRGBA(192, 224, 255));
  const outer = isCrimson ? packRGBA(172, 24, 34) : (wMeta.outer || packRGBA(88, 128, 212));
  const rgb = isCrimson ? [255, 88, 46] : (wMeta.glowRGB || [180, 220, 255]);

  for (let b = 0; b < bands; b++) {
    const bf = bands === 1 ? 0 : (b / (bands - 1)) * 2 - 1; // -1..1
    const offN = bf * spread;
    const bandLen = len * (1 - Math.abs(bf) * 0.42);
    const steps = Math.ceil(bandLen * 1.15);
    for (let s = 0; s <= steps; s++) {
      const u = s / steps; // 0 = near hero, 1 = tail tip
      const fade = (1 - u) * (1 - Math.abs(bf) * 0.45);
      if (fade < 0.08) continue;
      const sx = Math.round(cx + ux * (u * bandLen) + nx * offN);
      const sy = Math.round(cy + uy * (u * bandLen) + ny * offN);
      if (sx < 1 || sx >= FW - 1 || sy < 1 || sy > FOOT_Y) continue;
      const col = (Math.abs(bf) < 0.34 && u < 0.55) ? core : (u < 0.65 ? mid : outer);
      blendPx(color, FW, FH, sx, sy, col, clamp(inten * fade * 0.92, 0, 1));
      if (light && (s % 2 === 0)) addLight(light, FW, FH, sx, sy, rgb[0], rgb[1], rgb[2], 0.42 * inten * fade);
    }
  }
}

// ============================================================================
// NATURAL 3/4 ARM IK + GROUNDED LEGS + 4 UNIQUE WEAPON PIXELFX
// ============================================================================
function solveNaturalElbow(sh, hd, maxL1, maxL2, mode) {
  const dx = hd[0] - sh[0], dy = hd[1] - sh[1], dist = Math.hypot(dx, dy);
  const foreshort = smoothstep(0.42, 0.86, clamp(dist / (maxL1 + maxL2), 0, 1));
  const L1 = lerp(Math.max(3.6, dist * 0.56), maxL1, foreshort);
  const L2 = lerp(Math.max(3.2, dist * 0.50), maxL2, foreshort);
  const d = clamp(dist, Math.abs(L1 - L2) + 0.25, L1 + L2 - 0.08);
  const base = Math.atan2(dy, dx);
  const off = Math.acos(clamp((L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), -1, 1));
  const ePlus = [sh[0] + Math.cos(base + off) * L1, sh[1] + Math.sin(base + off) * L1];
  const eMinus = [sh[0] + Math.cos(base - off) * L1, sh[1] + Math.sin(base - off) * L1];
  if (mode === 'far_outer_down') return ePlus[0] <= eMinus[0] ? ePlus : eMinus;
  if (mode === 'near_back_down') return ePlus[0] >= eMinus[0] ? ePlus : eMinus;
  if (mode === 'high_front')     return (ePlus[1] - ePlus[0] * 0.45) >= (eMinus[1] - eMinus[0] * 0.45) ? ePlus : eMinus;
  return ePlus[1] >= eMinus[1] ? ePlus : eMinus;
}

const ARMOR_DEFAULT_GLOVE = {
  alden_plate: 'knight_cobalt',
  sera_robes: 'archmage_indigo',
  kael_scale: 'dragoon_emerald',
  lyra_vestments: 'cleric_ivory',
  ronin_haori: 'ronin_leather',
  rowan_leather: 'ranger_leather',
  vex_stealth: 'shadowblade_obsidian',
  paladin_silver: 'paladin_silver',
};

function drawSleekArm(buf, sh, el, hd, isNear, armorKey, flash, gloveKey = null, skinKey = null) {
  const pal = ARM_PALETTES[armorKey] || ARM_PALETTES.ronin_haori;
  const defaultGloveKey = ARMOR_DEFAULT_GLOVE[armorKey] || null;
  const gloveDiffers = Boolean(gloveKey && GLOVE_PALETTES[gloveKey] && gloveKey !== defaultGloveKey);
  const gPal = gloveDiffers ? GLOVE_PALETTES[gloveKey] : pal;
  const sPal = (skinKey && HERO_SKIN_TONES[skinKey]) ? HERO_SKIN_TONES[skinKey] : pal;
  const isBareUpperGlove = Boolean(pal.forearmGlove);
  const isForearmGlove = gloveDiffers || Boolean(gPal.forearmGlove);
  const hasWristSkin = !gloveDiffers && Boolean(gPal.exposedWristSkin) && !isBareUpperGlove;
  const wrRatio = gloveDiffers && !isBareUpperGlove ? 0.84 : (isBareUpperGlove || isForearmGlove) ? 0.80 : 0.78;
  const wr = [lerp(el[0], hd[0], wrRatio), lerp(el[1], hd[1], wrRatio)];
  const midF = [lerp(el[0], wr[0], 0.52), lerp(el[1], wr[1], 0.52)];
  const makeSegQuad = (p0, p1, r0, r1) => {
    const vx = p1[0] - p0[0], vy = p1[1] - p0[1], L = Math.max(1e-5, Math.hypot(vx, vy));
    const nx = -vy / L, ny = vx / L;
    return [
      [p0[0] + nx * r0, p0[1] + ny * r0],
      [p1[0] + nx * r1, p1[1] + ny * r1],
      [p1[0] - nx * r1, p1[1] - ny * r1],
      [p0[0] - nx * r0, p0[1] - ny * r0],
    ];
  };
  if (activeGpuSink) {
    let shStart = sh;
    let split = el;
    let quadA, quadB1 = null, quadB2, quadC;
    let elbowInB = false;
    if (isBareUpperGlove) {
      const capR = isNear ? (pal.shCapNear ?? 0.16) : (pal.shCapFar ?? 0.05);
      const sr = isNear ? (pal.skinRatioNear ?? 0.56) : (pal.skinRatioFar ?? 0.46);
      shStart = [lerp(sh[0], el[0], capR), lerp(sh[1], el[1], capR)];
      split = [lerp(sh[0], el[0], sr), lerp(sh[1], el[1], sr)];
      quadA = makeSegQuad(shStart, split, 1.48, 1.40);
      quadB1 = makeSegQuad(split, el, 1.44, 1.42);
      elbowInB = true;
      quadB2 = makeSegQuad(el, midF, 1.42, 1.32);
      quadC = makeSegQuad(midF, wr, 1.32, 1.24);
    } else if (gloveDiffers) {
      const elStop = [lerp(sh[0], el[0], 0.85), lerp(sh[1], el[1], 0.85)];
      quadA = makeSegQuad(sh, elStop, 1.32, 1.20);
      elbowInB = true;
      quadB2 = makeSegQuad(el, midF, 1.40, 1.28);
      quadC = makeSegQuad(midF, wr, 1.28, 1.16);
    } else {
      quadA = makeSegQuad(sh, el, 1.32, 1.20);
      elbowInB = false;
      quadB2 = makeSegQuad(el, midF, 1.18, 1.04);
      quadC = makeSegQuad(midF, wr, 1.04, 0.94);
    }
    const ex = Math.round(el[0]), ey = Math.round(el[1]);
    const hx = Math.round(hd[0]), hy = Math.round(hd[1]);
    const cD = isNear ? pal.fDark : pal.bDark, cM = isNear ? pal.fMid : pal.bMid, cL = isNear ? pal.fLit : pal.bLit;
    const brRim = isNear ? gPal.brF : gPal.brB;
    const brMid = isNear ? (gPal.brFM || gPal.brF) : (gPal.brBM || gPal.brB);
    const brD = isNear ? (gPal.brFD || brMid) : (gPal.brBD || brMid);
    const brL = isNear ? gPal.brFL : gPal.brBL;
    const brTrim = isNear ? (gPal.cuffTrim || gPal.brFL2 || brL) : (gPal.brBL || gPal.cuffTrim || gPal.brFL2 || brL);
    const brFL2 = gPal.brFL2 || brL;
    const skD = isNear ? sPal.skFD : sPal.skBD, skM = isNear ? sPal.skFM : sPal.skBM, skL = isNear ? sPal.skFL : sPal.skBL;
    const useGloveForearm = isBareUpperGlove || isForearmGlove;
    const armVert = useGloveForearm && Math.abs(wr[1] - el[1]) > Math.abs(wr[0] - el[0]) * 1.1;
    const upVert = isBareUpperGlove && Math.abs(split[1] - shStart[1]) > Math.abs(split[0] - shStart[0]) * 1.1;
    let wristHi1 = [-99, -99];
    let wristHi2 = [-99, -99];
    if (useGloveForearm) {
      const wx = lerp(midF[0], wr[0], 0.42);
      const wy = lerp(midF[1], wr[1], 0.42) - (armVert ? 0 : 0.35);
      let bestD = 999, secD = 999;
      const x0 = Math.max(1, Math.floor(wx) - 2), x1 = Math.min(FW - 2, Math.ceil(wx) + 2);
      const y0 = Math.max(1, Math.floor(wy) - 2), y1 = Math.min(FOOT_Y, Math.ceil(wy) + 2);
      for (let yy = y0; yy <= y1; yy++) {
        for (let xx = x0; xx <= x1; xx++) {
          if (!pointInQuadScanline(xx, yy, quadC)) continue;
          const d2 = (xx - wx) * (xx - wx) + (yy - wy) * (yy - wy);
          if (d2 < bestD) {
            secD = bestD; wristHi2 = wristHi1;
            bestD = d2; wristHi1 = [xx, yy];
          } else if (d2 < secD) {
            secD = d2; wristHi2 = [xx, yy];
          }
        }
      }
    }
    activeGpuSink.push({
      type: 'arm',
      quadA, quadB1, quadB2, quadC,
      ex, ey, elbowInB, hx, hy,
      wristHi1, wristHi2,
      isNear, isBareUpperGlove, useGloveForearm, armVert, upVert,
      coveredHand: gloveDiffers && Boolean(gPal.coveredHand),
      hasWristSkin, flash,
      cD, cM, cL, brD, brMid, brRim, brL, brTrim, brFL2, skD, skM, skL,
    });
    return;
  }
  const { color, maskA, maskB, maskC, maskD } = buf;
  maskA.fill(0); maskB.fill(0); maskC.fill(0); maskD.fill(0);
  const segPoly = (mask, p0, p1, r0, r1) => {
    fillPolyMask(mask, FW, FH, makeSegQuad(p0, p1, r0, r1));
  };
  let shStart = sh;
  let split = el;
  if (isBareUpperGlove) {
    const capR = isNear ? (pal.shCapNear ?? 0.16) : (pal.shCapFar ?? 0.05);
    const sr = isNear ? (pal.skinRatioNear ?? 0.56) : (pal.skinRatioFar ?? 0.46);
    shStart = [lerp(sh[0], el[0], capR), lerp(sh[1], el[1], capR)];
    split = [lerp(sh[0], el[0], sr), lerp(sh[1], el[1], sr)];
    segPoly(maskA, shStart, split, 1.48, 1.40);
    segPoly(maskB, split, el, 1.44, 1.42);
    const ex = Math.round(el[0]), ey = Math.round(el[1]);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx * dx + dy * dy <= 2 && ex + dx >= 1 && ex + dx < FW - 1 && ey + dy >= 1 && ey + dy <= FOOT_Y) {
          maskB[(ey + dy) * FW + (ex + dx)] = 1;
        }
      }
    }
    segPoly(maskB, el, midF, 1.42, 1.32);
    segPoly(maskC, midF, wr, 1.32, 1.24);
  } else if (gloveDiffers) {
    // Swapped gloves own the full elbow-to-wrist gauntlet/bracer instead of losing the elbow to maskA
    const elStop = [lerp(sh[0], el[0], 0.85), lerp(sh[1], el[1], 0.85)];
    segPoly(maskA, sh, elStop, 1.32, 1.20);
    const ex = Math.round(el[0]), ey = Math.round(el[1]);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx * dx + dy * dy <= 2 && ex + dx >= 1 && ex + dx < FW - 1 && ey + dy >= 1 && ey + dy <= FOOT_Y) {
          maskB[(ey + dy) * FW + (ex + dx)] = 1;
        }
      }
    }
    segPoly(maskB, el, midF, 1.40, 1.28);
    segPoly(maskC, midF, wr, 1.28, 1.16);
  } else {
    segPoly(maskA, sh, el, 1.32, 1.20);
    const ex = Math.round(el[0]), ey = Math.round(el[1]);
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (dx * dx + dy * dy <= 2 && ex + dx >= 1 && ex + dx < FW - 1 && ey + dy >= 1 && ey + dy <= FOOT_Y) {
          maskA[(ey + dy) * FW + (ex + dx)] = 1;
        }
      }
    }
    segPoly(maskB, el, midF, 1.18, 1.04);
    segPoly(maskC, midF, wr, 1.04, 0.94);
  }
  const hx = Math.round(hd[0]), hy = Math.round(hd[1]);
  for (let dy = -1; dy <= 1; dy++) {
    for (let dx = -1; dx <= 1; dx++) {
      if (Math.abs(dx) + Math.abs(dy) <= 1 || (dx === -1 && dy === 0)) {
        const px = hx + dx, py = hy + dy;
        if (px >= 1 && px < FW - 1 && py >= 1 && py <= FOOT_Y) maskD[py * FW + px] = 1;
      }
    }
  }

  // Crisp full 1px dark ink outline around dynamic attack/cast arms so horizontal & raised arms always read bold & opaque!
  for (let y = 1; y <= FOOT_Y; y++) {
    const row = y * FW;
    for (let x = 1; x < FW - 1; x++) {
      if (maskA[row + x] | maskB[row + x] | maskC[row + x] | maskD[row + x]) continue;
      if ((maskA[row + x - 1] | maskB[row + x - 1] | maskC[row + x - 1] | maskD[row + x - 1])
        | (maskA[row + x + 1] | maskB[row + x + 1] | maskC[row + x + 1] | maskD[row + x + 1])
        | (maskA[row - FW + x] | maskB[row - FW + x] | maskC[row - FW + x] | maskD[row - FW + x])
        | (y < FOOT_Y && (maskA[row + FW + x] | maskB[row + FW + x] | maskC[row + FW + x] | maskD[row + FW + x]))) {
        color[row + x] = C_OUTLINE;
      }
    }
  }
  const cD = isNear ? pal.fDark : pal.bDark, cM = isNear ? pal.fMid : pal.bMid, cL = isNear ? pal.fLit : pal.bLit;
  const brRim = isNear ? gPal.brF : gPal.brB;
  const brMid = isNear ? (gPal.brFM || gPal.brF) : (gPal.brBM || gPal.brB);
  const brD = isNear ? (gPal.brFD || brMid) : (gPal.brBD || brMid);
  const brL = isNear ? gPal.brFL : gPal.brBL;
  const brTrim = isNear ? (gPal.cuffTrim || gPal.brFL2 || brL) : (gPal.brBL || gPal.cuffTrim || gPal.brFL2 || brL);
  const skD = isNear ? sPal.skFD : sPal.skBD, skM = isNear ? sPal.skFM : sPal.skBM, skL = isNear ? sPal.skFL : sPal.skBL;
  const applyF = (col) => (flash <= 0.01 ? col : packRGBA(
    lerp(col & 255, 255, flash) | 0,
    lerp((col >>> 8) & 255, 255, flash) | 0,
    lerp((col >>> 16) & 255, 255, flash) | 0,
  ));
  const useGloveForearm = isBareUpperGlove || isForearmGlove;
  const armVert = useGloveForearm && Math.abs(wr[1] - el[1]) > Math.abs(wr[0] - el[0]) * 1.1;
  const upVert = isBareUpperGlove && Math.abs(split[1] - shStart[1]) > Math.abs(split[0] - shStart[0]) * 1.1;
  let wristHiIdx = -1;
  let wristHiIdx2 = -1;
  if (useGloveForearm) {
    const wx = lerp(midF[0], wr[0], 0.42);
    const wy = lerp(midF[1], wr[1], 0.42) - (armVert ? 0 : 0.35);
    let bestD = 999;
    let secD = 999;
    const x0 = Math.max(1, Math.floor(wx) - 2), x1 = Math.min(FW - 2, Math.ceil(wx) + 2);
    const y0 = Math.max(1, Math.floor(wy) - 2), y1 = Math.min(FOOT_Y, Math.ceil(wy) + 2);
    for (let yy = y0; yy <= y1; yy++) {
      for (let xx = x0; xx <= x1; xx++) {
        const idx = yy * FW + xx;
        if (!maskC[idx]) continue;
        const d2 = (xx - wx) * (xx - wx) + (yy - wy) * (yy - wy);
        if (d2 < bestD) {
          secD = bestD; wristHiIdx2 = wristHiIdx;
          bestD = d2; wristHiIdx = idx;
        } else if (d2 < secD) {
          secD = d2; wristHiIdx2 = idx;
        }
      }
    }
  }
  const coveredHand = gloveDiffers && Boolean(gPal.coveredHand);
  for (let y = 1; y <= FOOT_Y; y++) {
    const row = y * FW;
    for (let x = 1; x < FW - 1; x++) {
      const i = row + x;
      if (maskD[i]) {
        if (coveredHand) {
          color[i] = applyF(y < hy ? brL : (y === hy && x <= hx ? brL : y === hy ? brRim : brMid));
        } else {
          color[i] = applyF(y < hy ? skL : (y === hy && x <= hx ? skL : y === hy ? skM : skD));
        }
      } else if (useGloveForearm && (isBareUpperGlove ? (maskB[i] || maskC[i]) : (maskC[i] || (maskB[i] && !maskA[i])))) {
        const gTop = !(maskB[i - FW] | maskC[i - FW]);
        const gSide = armVert && !(maskB[i + (isNear ? 1 : -1)] | maskC[i + (isNear ? 1 : -1)]);
        const gBot = y === FOOT_Y || !(maskB[i + FW] | maskC[i + FW]) || (armVert && !(maskB[i + (isNear ? -1 : 1)] | maskC[i + (isNear ? -1 : 1)]));
        const isWristHi = i === wristHiIdx;
        const isWristHi2 = isNear && i === wristHiIdx2;
        color[i] = applyF(isWristHi ? brTrim : isWristHi2 ? (gPal.brFL2 || brL) : (gTop || gSide) ? brRim : gBot ? brD : brMid);
      } else if (maskC[i]) color[i] = applyF(!maskC[i - FW] ? brL : brRim);
      else if (hasWristSkin && maskB[i]) {
        const wTop = !maskB[i - FW];
        const wBot = y === FOOT_Y || !maskB[i + FW];
        color[i] = applyF(wTop ? skL : wBot ? skD : skM);
      } else if (maskA[i] || maskB[i]) {
        const aTop = !(maskA[i - FW] | maskB[i - FW]) || (upVert && !(maskA[i + (isNear ? 1 : -1)] | maskB[i + (isNear ? 1 : -1)]));
        const aBot = y === FOOT_Y || !(maskA[i + FW] | maskB[i + FW]) || (upVert && !(maskA[i + (isNear ? -1 : 1)] | maskB[i + (isNear ? -1 : 1)]));
        color[i] = applyF(aTop ? cL : aBot ? cD : cM);
      }
    }
  }
}

function rotateOffset(ox, oy, dx, dy, rotDeg) {
  const rad = rotDeg * Math.PI / 180;
  const c = Math.cos(rad), s = Math.sin(rad);
  return [ox + dx * c - dy * s, oy + dx * s + dy * c];
}

function drawGroundedLegs(buf, light, hipX, hipY, sp, loadout, getPart, fxOn, getShoePart = null) {
  const { color } = buf;
  const frontSoleY = FOOT_Y - (sp.ffLift || 0);
  const backSoleY = FOOT_Y - (sp.bfLift || 0);
  const fLean = clamp((sp.ffX - (hipX - 9)) * 0.22, -4, 5);
  const bLean = clamp((sp.bfX - (hipX + 10)) * 0.25, -6, 6);
  const kneeDropF = sp.kneeDropF || 0;
  const kneeDropB = sp.kneeDropB || 0;
  const fKnee = [sp.ffX + 1.5 - fLean * 0.5, frontSoleY - 10 + kneeDropF];
  const bKnee = [sp.bfX - 3.5 - bLean * 0.4, backSoleY - 10 + kneeDropB];

  const legMap = {
    ronin_hakama:  ['ronin_shin_f', 'ronin_shin_b', 'ronin_thigh_f', 'ronin_thigh_b'],
    alden_greaves: ['alden_shin_f', 'alden_shin_b', 'alden_thigh_f', 'alden_thigh_b'],
    sera_boots:    ['sera_shin_f',  'sera_shin_b',  'sera_thigh_f',  'sera_thigh_b'],
    kael_greaves:  ['kael_shin_f',  'kael_shin_b',  'kael_thigh_f',  'kael_thigh_b'],
    lyra_boots:    ['lyra_shin_f',  'lyra_shin_b',  'lyra_thigh_f',  'lyra_thigh_b'],
    rowan_boots:   ['rowan_shin_f', 'rowan_shin_b', 'rowan_thigh_f', 'rowan_thigh_b'],
    vex_boots:     ['vex_shin_f',   'vex_shin_b',   'vex_thigh_f',   'vex_thigh_b'],
    lucian_greaves:['lucian_shin_f','lucian_shin_b','lucian_thigh_f','lucian_thigh_b'],
    bare_legs:     ['bare_shin_f',  'bare_shin_b',  'bare_thigh_f',  'bare_thigh_b'],
  };
  const [sfKey, sbKey, tfKey, tbKey] = legMap[loadout.legs] || legMap.alden_greaves;
  const resolveShin = getShoePart || getPart;
  const flash = sp.flash || 0;
  const gShinRotB = sp.lockLegs ? 0 : (sp.shinRotB != null ? sp.shinRotB : -bLean * 1.4);
  const gShinRotF = sp.lockLegs ? 0 : (sp.shinRotF != null ? sp.shinRotF : fLean * 1.1);

  // Authentic hip-to-knee thigh pivot angles (locked strictly to 0 deg during idle so legs stay 1:1 raw-pixel crisp!)
  const restAngF = Math.atan2(7.0, -5.0) * 180 / Math.PI;
  const restAngB = Math.atan2(7.0,  5.5) * 180 / Math.PI;
  const curAngF = Math.atan2(Math.max(1.5, fKnee[1] - hipY), fKnee[0] - (hipX - 2.5)) * 180 / Math.PI;
  const curAngB = Math.atan2(Math.max(1.5, bKnee[1] - hipY), bKnee[0] - (hipX + 2.0)) * 180 / Math.PI;
  const gThighRotF = sp.lockLegs ? 0 : clamp(curAngF - restAngF, -48, 52);
  const gThighRotB = sp.lockLegs ? 0 : clamp(curAngB - restAngB, -48, 52);
  const thighY = sp.lockLegs ? OY + 33 : hipY;

  const airK = sp.lockLegs ? 0 : clamp(sp.airLegK || 0, 0, 1);
  let thighRotF = gThighRotF, thighRotB = gThighRotB;
  let shinRotF = gShinRotF, shinRotB = gShinRotB;
  let useKneePivot = false;
  let kneePosF = null, kneePosB = null;
  if (airK > 0.001) {
    useKneePivot = true;
    thighRotF = lerp(gThighRotF, sp.airThighRotF ?? -6, airK);
    thighRotB = lerp(gThighRotB, sp.airThighRotB ?? -48, airK);
    shinRotF = lerp(gShinRotF, sp.airShinRotF ?? 17, airK);
    shinRotB = lerp(gShinRotB, sp.airShinRotB ?? 52, airK);
    const airKneeF = rotateOffset(hipX - 2.5, thighY, -5.0, 7.0, thighRotF);
    const airKneeB = rotateOffset(hipX + 2.0, thighY, 5.5, 7.0, thighRotB);
    const gKneeShinF = rotateOffset(sp.ffX, frontSoleY, 1.5, -10.0, gShinRotF);
    const gKneeShinB = rotateOffset(sp.bfX, backSoleY, -3.5, -10.0, gShinRotB);
    kneePosF = [lerp(gKneeShinF[0], airKneeF[0], airK), lerp(gKneeShinF[1], airKneeF[1], airK)];
    kneePosB = [lerp(gKneeShinB[0], airKneeB[0], airK), lerp(gKneeShinB[1], airKneeB[1], airK)];
  }
  const legPad = useKneePivot ? 4 : 2;
  const shinClipY = sp.isKo ? FOOT_Y + 2 : FOOT_Y;

  // 1. Back leg (authentic shin + authentic thigh)
  if (useKneePivot) {
    blitPartEpx(color, light, FW, FH, resolveShin(sbKey), 35.5, 40, kneePosB[0], kneePosB[1], shinRotB, { flash, extraPad: legPad, maxClipY: shinClipY });
  } else {
    blitPartEpx(color, light, FW, FH, resolveShin(sbKey), 39, 50, sp.bfX, backSoleY, shinRotB, { flash, extraPad: legPad, maxClipY: shinClipY });
  }
  blitPartEpx(color, light, FW, FH, getPart(tbKey), 30, 33, hipX + 2.0, thighY, thighRotB, { flash, extraPad: legPad, maxClipY: shinClipY });

  // 2. Inner cloak tail (for armored/cloaked heroes behind front leg)
  const hasFrontSkirt = loadout.armor === 'sera_robes' || loadout.armor === 'lyra_vestments';
  if (!hasFrontSkirt && loadout.cape !== 'none') {
    const inMap = {
      ronin_cape: 'ronin_cloak_inner',
      alden_cape: 'alden_cloak_inner',
      cobalt_cape: 'cobalt_cloak_inner',
      sera_cape: 'sera_cloak_inner',
      kael_cape: 'kael_cloak_inner',
      lyra_cape: 'lyra_cloak_inner',
      rowan_cape: 'rowan_cloak_inner',
      vex_cape: 'vex_cloak_inner',
      lucian_cape: 'lucian_cloak_inner',
    };
    blitPartEpx(color, light, FW, FH, getPart(inMap[loadout.cape] || 'alden_cloak_inner'), 28, 34, hipX, hipY + 1, sp.cloakRot * 0.35, { flash, extraPad: 2, maxClipY: shinClipY });
  }

  // 3. Front leg (authentic shin + authentic thigh with knee-guards!)
  if (useKneePivot) {
    blitPartEpx(color, light, FW, FH, resolveShin(sfKey), 20.5, 40, kneePosF[0], kneePosF[1], shinRotF, { flash, extraPad: legPad, maxClipY: shinClipY });
  } else {
    blitPartEpx(color, light, FW, FH, resolveShin(sfKey), 19, 50, sp.ffX, frontSoleY, shinRotF, { flash, extraPad: legPad, maxClipY: shinClipY });
  }
  blitPartEpx(color, light, FW, FH, getPart(tfKey), 25.5, 33, hipX - 2.5, thighY, thighRotF, { flash, extraPad: legPad, maxClipY: shinClipY });

  // 4. Authentic flowing split mage/cleric robe skirts in FRONT of boots (Sera & Lyra!)
  if (hasFrontSkirt) {
    const skirtKey = loadout.armor === 'sera_robes' ? 'sera_cloak_inner' : 'lyra_cloak_inner';
    const skirtWave = fxOn && !sp.isKo
      ? { amp: Math.min(1.0, (sp.wave?.amp ?? 1.0) * 0.62), phase: (sp.wave?.phase ?? 0) - 0.6, gustX: (sp.wave?.gustX ?? 0) * 0.45, gustY: (sp.wave?.gustY ?? 0) * 0.3, ax: 28, ay: 31, sx: 0.7, sy: 1.0, minD: 3.5, maxD: 14, freqX: 0.16, freqY: 0.28 }
      : null;
    blitPartEpx(color, light, FW, FH, getPart(skirtKey), 28, 33, hipX, hipY, sp.torsoRot * 0.35 + sp.cloakRot * 0.18, { wave: skirtWave, flash, extraPad: 4, maxClipY: shinClipY });
  }
}

function drawCrossStar(color, light, sx, sy, rad, rgb, k) {
  if (k <= 0.05) return;
  const r = Math.max(2, Math.round(rad * k));
  const cHot = packRGBA(255, 254, 245);
  const cMid = packRGBA(rgb[0], rgb[1], rgb[2]);
  for (let d = -r; d <= r; d++) {
    const col = Math.abs(d) <= Math.ceil(r * 0.45) ? cHot : cMid;
    if (sy <= FOOT_Y) putPx(color, FW, FH, sx + d, sy, col);
    if (sy + d <= FOOT_Y) putPx(color, FW, FH, sx, sy + d, col);
  }
  const rd = Math.max(1, Math.round(r * 0.45));
  for (let d = -rd; d <= rd; d++) {
    if (sy + d <= FOOT_Y) putPx(color, FW, FH, sx + d, sy + d, cMid);
    if (sy - d <= FOOT_Y) putPx(color, FW, FH, sx + d, sy - d, cMid);
  }
  if (light) drawGlow(light, FW, FH, sx, sy, r * 1.7, rgb[0], rgb[1], rgb[2], 0.68 * k);
}

// VFX 1: SWORD TAPERED 3-TONE CRESCENT SLASH
function drawSwordSlashFX(color, light, center, outerR, thickness, startDeg, endDeg, intensity, wStyle, sparksOn, seed) {
  const steps = 36, outer = [], core = [], mid = [], inner = [], streak = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps, deg = lerp(startDeg, endDeg, u), rad = deg * Math.PI / 180;
    const dx = -Math.cos(rad), dy = -Math.sin(rad);
    const band = thickness * Math.pow(u, 1.45) * (1 - 0.16 * Math.pow(u, 7));
    outer.push([center[0] + dx * outerR, center[1] + dy * outerR]);
    core.push([center[0] + dx * Math.max(3, outerR - band * 0.35), center[1] + dy * Math.max(3, outerR - band * 0.35)]);
    mid.push([center[0] + dx * Math.max(3, outerR - band * 0.72), center[1] + dy * Math.max(3, outerR - band * 0.72)]);
    inner.push([center[0] + dx * Math.max(3, outerR - band), center[1] + dy * Math.max(3, outerR - band)]);
    if (i >= 7 && i <= steps - 2) {
      const rs = outerR - thickness * 1.18 * Math.pow(u, 1.1) - 2.2;
      if (rs > 5) streak.push([center[0] + dx * rs, center[1] + dy * rs]);
    }
  }
  const a = clamp(intensity, 0, 1);
  fillPolyColor(color, light, FW, FH, outer.concat(inner.slice().reverse()), wStyle.outer, 0.78 * a, wStyle.coolRGB, 0.24 * a, FOOT_Y);
  fillPolyColor(color, light, FW, FH, outer.concat(mid.slice().reverse()),   wStyle.mid,   0.92 * a, wStyle.glowRGB, 0.38 * a, FOOT_Y);
  fillPolyColor(color, light, FW, FH, outer.concat(core.slice().reverse()),  wStyle.core,  0.98 * a, [255, 246, 215], 0.56 * a, FOOT_Y);
  for (let i = 1; i < streak.length; i++) {
    drawPxLine(color, light, FW, FH, streak[i - 1][0], streak[i - 1][1], streak[i][0], streak[i][1], wStyle.streak, 0.85 * a, wStyle.glowRGB, 0.32 * a);
  }
  if (light) {
    for (let i = 8; i <= steps; i += 3) {
      const f = i / steps;
      drawGlow(light, FW, FH, outer[i][0], outer[i][1], 3 + f * 3.8, wStyle.glowRGB[0], wStyle.glowRGB[1], wStyle.glowRGB[2], 0.30 * f * a);
    }
  }
  if (sparksOn) {
    for (const [f, dr] of [[0.40, 3], [0.58, 4.2], [0.74, -3], [0.86, 3.6], [0.95, 2.2]]) {
      const rad = lerp(startDeg, endDeg, f) * Math.PI / 180;
      const dx = -Math.cos(rad), dy = -Math.sin(rad);
      const px = center[0] + dx * (outerR + dr + seed * 2.5);
      const py = center[1] + dy * (outerR + dr + seed * 2.5);
      if (px >= 1 && px < FW - 1 && py >= 1 && py <= FOOT_Y) {
        putPx(color, FW, FH, px, py, wStyle.sparkA);
        if (light) drawGlow(light, FW, FH, px, py, 2.4, wStyle.glowRGB[0], wStyle.glowRGB[1], wStyle.glowRGB[2], 0.45 * a);
      }
    }
  }
}

// VFX 1B: BLADE FIRE CHARGE AURA (synced to any weapon's pivot, angle, and bladeLen!)
function drawBladeFireChargeFX(color, light, wPivot, bx, by, bladeLen, fc, wallTime) {
  const intensity = clamp(fc.intensity ?? 0, 0, 1);
  if (intensity <= 0.02) return;
  const prog = clamp(fc.prog ?? 0, 0, 1);
  const ignite = clamp(fc.ignite ?? 0, 0, 1);
  const nx = -by, ny = bx;
  const cCrim = packRGBA(214, 56, 14, 255);
  const cOrng = packRGBA(255, 118, 24, 255);
  const cGold = packRGBA(255, 212, 72, 255);
  const cHot  = packRGBA(255, 250, 218, 255);
  const count = Math.max(5, Math.round(5 + prog * 7));

  for (let i = 0; i < count; i++) {
    const f = 0.18 + (i / Math.max(1, count - 1)) * 0.88;
    const d = f * bladeLen;
    const flick = Math.sin(wallTime * 22 + i * 2.1);
    const jitter = Math.cos(wallTime * 17 + i * 1.7) * (1.1 + prog * 1.4);
    const px = wPivot[0] + bx * d + nx * jitter;
    const py = wPivot[1] + by * d + ny * jitter - (1.0 + prog * 2.8) * Math.max(0, flick * 0.5 + 0.5);
    if (px >= 1 && px < FW - 1 && py >= 1 && py <= FOOT_Y) {
      const col = ignite > 0.35 || (prog > 0.78 && i % 2 === 0)
        ? cHot
        : prog > 0.45 ? cGold : (i % 2 === 0 ? cOrng : cCrim);
      putPx(color, FW, FH, px, py, col);
      if (prog > 0.35 && py - 1 >= 1) {
        putPx(color, FW, FH, px, py - 1, prog > 0.75 ? cGold : cOrng);
      }
      if (light && i % 2 === 0) {
        drawGlow(light, FW, FH, px, py, 2.6 + prog * 2.2, 255, 132, 36, 0.34 * intensity * (0.45 + 0.55 * prog));
      }
    }
  }
  if (light) {
    const midX = wPivot[0] + bx * (bladeLen * 0.58);
    const midY = wPivot[1] + by * (bladeLen * 0.58);
    const tipX = wPivot[0] + bx * bladeLen;
    const tipY = wPivot[1] + by * bladeLen;
    drawGlow(light, FW, FH, midX, midY, 6.5 + prog * 5.0, 255, 118, 30, 0.38 * intensity * (0.35 + 0.65 * prog));
    drawGlow(light, FW, FH, tipX, tipY, 5.5 + ignite * 7.0, 255, 198, 78, 0.45 * intensity * (0.3 + 0.7 * Math.max(prog, ignite)));
  }
}

// VFX 2: DRAGOON HALBERD HORIZONTAL PIERCING WIND-LANCE CONE + TWIN CHEVRON FINS
function drawHalberdThrustFX(color, light, tip, bladeDeg, intensity, prog, wStyle) {
  const a = clamp(intensity, 0, 1);
  if (a <= 0.02) return;
  const rad = bladeDeg * Math.PI / 180;
  const bx = -Math.cos(rad), by = -Math.sin(rad), ex = -by, ey = bx;
  const coneLen = lerp(16, 26, prog);
  const nose = [tip[0] + bx * (5 + prog * 7), tip[1] + by * (5 + prog * 7)];
  const tail = [nose[0] - bx * coneLen, nose[1] - by * coneLen];
  const halfW = lerp(7.5, 4.8, prog);

  fillPolyColor(color, light, FW, FH, [
    nose,
    [tail[0] + ex * halfW, tail[1] + ey * halfW],
    [tail[0] + bx * 5, tail[1] + by * 5],
    [tail[0] - ex * halfW, tail[1] - ey * halfW],
  ], wStyle.outer, 0.80 * a, wStyle.coolRGB, 0.30 * a, FOOT_Y);

  fillPolyColor(color, light, FW, FH, [
    [nose[0] - bx * 1, nose[1] - by * 1],
    [tail[0] + bx * 4 + ex * (halfW * 0.58), tail[1] + by * 4 + ey * (halfW * 0.58)],
    [tail[0] + bx * 7, tail[1] + by * 7],
    [tail[0] + bx * 4 - ex * (halfW * 0.58), tail[1] + by * 4 - ey * (halfW * 0.58)],
  ], wStyle.mid, 0.92 * a, wStyle.glowRGB, 0.45 * a, FOOT_Y);

  fillPolyColor(color, light, FW, FH, [
    nose,
    [tail[0] + bx * 7 + ex * 1.5, tail[1] + by * 7 + ey * 1.5],
    [tail[0] + bx * 7 - ex * 1.5, tail[1] + by * 7 - ey * 1.5],
  ], wStyle.core, 0.98 * a, [245, 255, 250], 0.62 * a, FOOT_Y);

  const chevBase = [tip[0] - bx * (4 - prog * 5), tip[1] - by * (4 - prog * 5)];
  const chevSpan = 9.5 + prog * 3.5;
  drawPxLine(color, light, FW, FH, chevBase[0] + bx * 4, chevBase[1] + by * 4, chevBase[0] - bx * 5 + ex * chevSpan, chevBase[1] - by * 5 + ey * chevSpan, wStyle.streak, 0.90 * a, wStyle.glowRGB, 0.40 * a);
  drawPxLine(color, light, FW, FH, chevBase[0] + bx * 4, chevBase[1] + by * 4, chevBase[0] - bx * 5 - ex * chevSpan, chevBase[1] - by * 5 - ey * chevSpan, wStyle.streak, 0.90 * a, wStyle.glowRGB, 0.40 * a);
  for (const off of [-6.5, -3.8, 3.8, 6.5]) {
    const lx0 = tip[0] + bx * (2 + prog * 4) + ex * off;
    const ly0 = tip[1] + by * (2 + prog * 4) + ey * off;
    drawPxLine(color, light, FW, FH, lx0, ly0, lx0 - bx * 14, ly0 - by * 14, wStyle.streak, 0.68 * a, wStyle.glowRGB, 0.25 * a);
  }
  if (light) {
    drawGlow(light, FW, FH, nose[0], nose[1], 7.5, wStyle.glowRGB[0], wStyle.glowRGB[1], wStyle.glowRGB[2], 0.55 * a);
    drawGlow(light, FW, FH, tip[0], tip[1], 9.0, wStyle.coolRGB[0], wStyle.coolRGB[1], wStyle.coolRGB[2], 0.42 * a);
  }
}

// VFX 3: ARCHMAGE SERA TAPERED DIAMOND ARCANE LANCE FLARE + STARLIGHT RAYS
function drawArcaneBoltFX(color, light, orb, bladeDeg, intensity, prog, wStyle) {
  const a = clamp(intensity, 0, 1);
  if (a <= 0.02) return;
  const rad = bladeDeg * Math.PI / 180;
  const bx = -Math.cos(rad), by = -Math.sin(rad), ex = -by, ey = bx;
  const boltCenter = [orb[0] + bx * (3 + prog * 11), orb[1] + by * (3 + prog * 11)];
  const lenF = lerp(11, 17, prog), lenB = lerp(7, 11, prog), wBolt = lerp(6.2, 3.6, prog);

  fillPolyColor(color, light, FW, FH, [
    [boltCenter[0] + bx * lenF, boltCenter[1] + by * lenF],
    [boltCenter[0] + ex * wBolt, boltCenter[1] + ey * wBolt],
    [boltCenter[0] - bx * lenB, boltCenter[1] - by * lenB],
    [boltCenter[0] - ex * wBolt, boltCenter[1] - ey * wBolt],
  ], wStyle.outer, 0.82 * a, wStyle.coolRGB, 0.35 * a, FOOT_Y);
  fillPolyColor(color, light, FW, FH, [
    [boltCenter[0] + bx * (lenF * 0.78), boltCenter[1] + by * (lenF * 0.78)],
    [boltCenter[0] + ex * (wBolt * 0.58), boltCenter[1] + ey * (wBolt * 0.58)],
    [boltCenter[0] - bx * (lenB * 0.65), boltCenter[1] - by * (lenB * 0.65)],
    [boltCenter[0] - ex * (wBolt * 0.58), boltCenter[1] - ey * (wBolt * 0.58)],
  ], wStyle.mid, 0.94 * a, wStyle.glowRGB, 0.48 * a, FOOT_Y);
  fillPolyColor(color, light, FW, FH, [
    [boltCenter[0] + bx * (lenF * 0.52), boltCenter[1] + by * (lenF * 0.52)],
    [boltCenter[0] + ex * (wBolt * 0.26), boltCenter[1] + ey * (wBolt * 0.26)],
    [boltCenter[0] - bx * (lenB * 0.35), boltCenter[1] - by * (lenB * 0.35)],
    [boltCenter[0] - ex * (wBolt * 0.26), boltCenter[1] - ey * (wBolt * 0.26)],
  ], wStyle.core, 0.98 * a, [242, 252, 255], 0.65 * a, FOOT_Y);

  drawCrossStar(color, light, orb[0], orb[1], 7.0 * (1 - prog * 0.35), wStyle.glowRGB, a);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * TAU + prog * 1.4;
    const dist = 5 + prog * (9 + (i % 3) * 3);
    const px = orb[0] + bx * (prog * 6) + Math.cos(ang) * dist;
    const py = orb[1] + by * (prog * 6) + Math.sin(ang) * dist * 0.75;
    if (px >= 1 && px < FW - 1 && py >= 1 && py <= FOOT_Y) {
      putPx(color, FW, FH, px, py, i % 2 ? wStyle.sparkA : wStyle.sparkB);
      if (light) drawGlow(light, FW, FH, px, py, 2.5, wStyle.glowRGB[0], wStyle.glowRGB[1], wStyle.glowRGB[2], 0.45 * a);
    }
  }
  if (light) drawGlow(light, FW, FH, boltCenter[0], boltCenter[1], 9.5, wStyle.glowRGB[0], wStyle.glowRGB[1], wStyle.glowRGB[2], 0.56 * a);
}

// VFX 4: CLERIC LYRA GOLDEN-IVORY TAPERED RADIANT WAVE CRESCENT + SANCTUARY MOTES
function drawLunarWaveFX(color, light, orb, intensity, prog, wStyle) {
  const a = clamp(intensity, 0, 1);
  if (a <= 0.02) return;
  const cx = orb[0] - prog * 6.5, cy = orb[1] - prog * 1.5;
  const outerR = 7.5 + prog * 11.5;
  const thick = lerp(5.8, 2.8, prog);
  const steps = 28, outer = [], mid = [], core = [], inner = [];
  for (let i = 0; i <= steps; i++) {
    const f = i / steps, deg = lerp(-76, 76, f), rad = deg * Math.PI / 180;
    const dx = -Math.cos(rad), dy = Math.sin(rad);
    const taper = Math.sin(f * Math.PI);
    const b = thick * Math.pow(taper, 0.85);
    outer.push([cx + dx * outerR, cy + dy * outerR]);
    core.push([cx + dx * Math.max(2, outerR - b * 0.36), cy + dy * Math.max(2, outerR - b * 0.36)]);
    mid.push([cx + dx * Math.max(2, outerR - b * 0.72), cy + dy * Math.max(2, outerR - b * 0.72)]);
    inner.push([cx + dx * Math.max(2, outerR - b), cy + dy * Math.max(2, outerR - b)]);
  }
  fillPolyColor(color, light, FW, FH, outer.concat(inner.slice().reverse()), wStyle.outer, 0.78 * a, wStyle.coolRGB, 0.28 * a, FOOT_Y);
  fillPolyColor(color, light, FW, FH, outer.concat(mid.slice().reverse()),   wStyle.mid,   0.92 * a, wStyle.glowRGB, 0.44 * a, FOOT_Y);
  fillPolyColor(color, light, FW, FH, outer.concat(core.slice().reverse()),  wStyle.core,  0.98 * a, [255, 252, 226], 0.60 * a, FOOT_Y);

  drawCrossStar(color, light, orb[0], orb[1], 6.5 * (1 - prog * 0.3), wStyle.glowRGB, a);
  for (let i = 0; i < 7; i++) {
    const f = (i + 0.5) / 7, deg = lerp(-68, 68, f), rad = deg * Math.PI / 180;
    const px = cx - Math.cos(rad) * (outerR + 2 + (i % 2) * 2.5);
    const py = cy + Math.sin(rad) * (outerR + 2) - prog * 4.5;
    if (px >= 1 && px < FW - 1 && py >= 1 && py <= FOOT_Y) {
      putPx(color, FW, FH, px, py, i % 2 ? wStyle.sparkA : wStyle.sparkB);
      if (light) drawGlow(light, FW, FH, px, py, 2.6, wStyle.glowRGB[0], wStyle.glowRGB[1], wStyle.glowRGB[2], 0.48 * a);
    }
  }
  if (light) drawGlow(light, FW, FH, cx - outerR * 0.55, cy, 9.0, wStyle.glowRGB[0], wStyle.glowRGB[1], wStyle.glowRGB[2], 0.48 * a);
}

// ============================================================================
// POSE SAMPLER (8 BATTLE CLIPS AT CONTINUOUS 120FPS+)
// ============================================================================
function drawBowArrowFX(color, light, origin, intensity, prog, wStyle) {
  if (intensity <= 0.02) return;
  const ox = origin[0] - 3;
  const oy = origin[1];
  const p = clamp(prog, 0, 1);
  // Crisp bow-release air ripple shockwave right at the bow riser (no fake local arrow!)
  const ring1A = Math.sin(clamp(p / 0.72, 0, 1) * Math.PI) * intensity;
  if (ring1A > 0.05) {
    const rx1 = 1.6 + p * 3.8;
    const ry1 = 3.8 + p * 8.2;
    let prev = null;
    for (let i = 0; i <= 12; i++) {
      const ang = lerp(-1.35, 1.35, i / 12);
      const px = ox - 1.5 - Math.cos(ang) * rx1;
      const py = oy + Math.sin(ang) * ry1;
      if (prev) {
        drawPxLine(color, light, FW, FH, prev[0], prev[1], px, py, wStyle.core, 0.78 * ring1A, wStyle.glowRGB, 0.42 * ring1A);
      }
      prev = [px, py];
    }
  }
  // Secondary trailing emerald-gold wind ripple slightly behind the primary snap
  if (p > 0.14 && p < 0.92) {
    const p2 = seg(p, 0.14, 0.92);
    const ring2A = (1 - p2) * 0.72 * intensity;
    const rx2 = 1.2 + p2 * 2.8;
    const ry2 = 2.6 + p2 * 6.0;
    let prev = null;
    for (let i = 0; i <= 10; i++) {
      const ang = lerp(-1.2, 1.2, i / 10);
      const px = ox - 0.5 - Math.cos(ang) * rx2;
      const py = oy + Math.sin(ang) * ry2;
      if (prev) {
        drawPxLine(color, light, FW, FH, prev[0], prev[1], px, py, wStyle.outer, 0.65 * ring2A, wStyle.coolRGB, 0.30 * ring2A);
      }
      prev = [px, py];
    }
  }
  // Brief crisp release glint + 4 tiny wind sparks at the riser
  if (p < 0.42) {
    const fa = (1 - p / 0.42) * intensity;
    drawCrossStar(color, light, ox - 2, oy, 3.6, wStyle.glowRGB, 0.85 * fa);
    for (let i = 0; i < 4; i++) {
      const ang = lerp(-1.1, 1.1, i / 3) + Math.PI;
      const d = 2.5 + p * 15;
      const sx = ox + Math.cos(ang) * d;
      const sy = oy + Math.sin(ang) * d * 0.75;
      if (sx >= 1 && sx < FW - 1 && sy >= 1 && sy <= FOOT_Y) {
        putPx(color, FW, FH, sx, sy, i % 2 ? wStyle.sparkA : wStyle.sparkB);
        drawGlow(light, FW, FH, sx, sy, 2.0, wStyle.glowRGB[0], wStyle.glowRGB[1], wStyle.glowRGB[2], 0.32 * fa);
      }
    }
  }
}

function drawTwinCastFX(color, light, sealCenter, wPivot, tipPos, offPivot, offTipPos, fx, wStyle, wallTime) {
  if (!fx || fx.intensity <= 0.02) return;
  const cx = sealCenter[0], cy = sealCenter[1];

  // Phase 1->2: Converging moonlit-silver & twilight-plum spiral motes + blade-edge glints
  if (fx.charge > 0.02) {
    const ch = fx.charge * fx.intensity;
    for (let i = 0; i < 8; i++) {
      const ph = (wallTime * 1.45 + i * 0.125) % 1;
      const r = lerp(22.0, 3.0, easeOutQuad(ph));
      const ang = ph * TAU * 1.35 + (i / 8) * TAU;
      const mx = cx + Math.cos(ang) * r;
      const my = cy + Math.sin(ang) * r * 0.78;
      const fade = Math.sin(ph * Math.PI) * ch;
      if (fade > 0.14 && mx >= 1 && mx < FW - 1 && my >= 1 && my <= FOOT_Y) {
        putPx(color, FW, FH, mx, my, i % 2 === 0 ? wStyle.sparkA : wStyle.sparkB);
        drawGlow(light, FW, FH, mx, my, 2.2, wStyle.glowRGB[0], wStyle.glowRGB[1], wStyle.glowRGB[2], 0.36 * fade);
      }
    }
    // Pulsing edge glints running up both crossed blades
    const gT = (wallTime * 2.4) % 1;
    for (const [piv, tip, phaseOff] of [[wPivot, tipPos, 0], [offPivot, offTipPos, 0.35]]) {
      if (!piv || !tip) continue;
      const u = (gT + phaseOff) % 1;
      const gx = lerp(piv[0], tip[0], 0.25 + u * 0.75);
      const gy = lerp(piv[1], tip[1], 0.25 + u * 0.75);
      const ga = Math.sin(u * Math.PI) * ch;
      if (ga > 0.15 && gx >= 1 && gx < FW - 1 && gy >= 1 && gy <= FOOT_Y) {
        putPx(color, FW, FH, gx, gy, wStyle.core);
        drawGlow(light, FW, FH, gx, gy, 2.0, wStyle.glowRGB[0], wStyle.glowRGB[1], wStyle.glowRGB[2], 0.40 * ga);
      }
    }
    drawGlow(light, FW, FH, cx, cy - 3, 6.5, wStyle.glowRGB[0], wStyle.glowRGB[1], wStyle.glowRGB[2], 0.26 * ch);
  }

  // Phase 3: Explosive twin-blade release streak + 7 moonlit-silver/plum pixel sparks
  if (fx.release > 0.01 && tipPos) {
    const p = clamp(fx.release, 0, 1);
    const ra = Math.sin(clamp(p / 0.85, 0, 1) * Math.PI) * fx.intensity;
    if (ra > 0.05) {
      // Sleek forward-left release streak from lead dagger tip
      if (p < 0.65 && wPivot) {
        const sa = (1 - p / 0.65) * fx.intensity;
        const sx0 = lerp(wPivot[0], tipPos[0], 0.45);
        const sy0 = lerp(wPivot[1], tipPos[1], 0.45);
        const sx1 = tipPos[0] - (5.0 + p * 8.0);
        const sy1 = tipPos[1] - (1.2 + p * 1.6);
        drawPxLine(color, light, FW, FH, sx0, sy0, sx1, sy1, wStyle.outer, 0.72 * sa, wStyle.coolRGB, 0.34 * sa);
        drawPxLine(color, light, FW, FH, tipPos[0], tipPos[1], sx1 + 1.5, sy1, wStyle.core, 0.90 * sa, wStyle.glowRGB, 0.50 * sa);
      }
      // 7 crisp expanding pixel sparks
      for (let i = 0; i < 7; i++) {
        const ang = lerp(-1.25, 1.15, i / 6) + Math.PI;
        const d = 2.0 + easeOutQuad(p) * (10.5 + (i % 3) * 3.5);
        const px = tipPos[0] + Math.cos(ang) * d;
        const py = tipPos[1] + Math.sin(ang) * d * 0.72;
        if (px >= 1 && px < FW - 1 && py >= 1 && py <= FOOT_Y) {
          putPx(color, FW, FH, px, py, i % 2 === 0 ? wStyle.sparkA : wStyle.sparkB);
          drawGlow(light, FW, FH, px, py, 2.2, wStyle.glowRGB[0], wStyle.glowRGB[1], wStyle.glowRGB[2], 0.42 * ra);
        }
      }
      if (p < 0.55) {
        drawCrossStar(color, light, tipPos[0], tipPos[1], 4.6, wStyle.glowRGB, (1 - p / 0.55) * fx.intensity);
      }
    }
  }
}

function blendPose(a, b, t) {
  const out = {};
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const k of keys) {
    if (k === 'farMode' || k === 'nearMode') {
      out[k] = t >= 0.5 ? (b[k] ?? a[k]) : (a[k] ?? b[k]);
    } else if (k === 'nearHandPos' || k === 'farHandPos') {
      if (a[k] && b[k]) out[k] = [lerp(a[k][0], b[k][0], t), lerp(a[k][1], b[k][1], t)];
      else if (t >= 0.5 && b[k]) out[k] = b[k];
      else if (t < 0.5 && a[k]) out[k] = a[k];
    } else {
      out[k] = lerp(a[k] ?? 0, b[k] ?? 0, t);
    }
  }
  return out;
}

function sampleUniqueVictory(heroId, weaponKind, clipTime, dur, wallT, phaseShift, BASE) {
  const style = (weaponKind === 'bow' || heroId === 'rowan')
    ? 'rowan'
    : (weaponKind === 'twin_daggers' || heroId === 'vex')
      ? 'vex'
      : (heroId || (weaponKind === 'halberd' ? 'kael' : weaponKind === 'arcane_staff' ? 'sera' : weaponKind === 'lunar_staff' ? 'lyra' : 'alden'));
  const uRaw = Math.max(0, clipTime) / dur;
  const holdPhaseOf = (introFrac) => {
    const span = Math.max(0.1, 1 - introFrac);
    return (((uRaw - introFrac) % span) + span) % span / span;
  };

  // -1) VEX / TWIN DAGGERS — Shadowblade Twin-Dagger Cross-Flourish & Poised X-Stance
  if (style === 'vex') {
    const cross = {
      ...BASE,
      hipDx: -1.8, hipDy: 1.4, torsoRot: -6.5, headRot: 3.2,
      ffX: OX + 17.5, ffLift: 0, bfX: OX + 38.2, bfLift: 0,
      cloakRot: -22, ribRot: -30, pauldFarRot: -8, pauldNearRot: 8, pauldDy: 0,
      tsubaX: -10.0, tsubaY: -15.5, bladeDeg: 118, handUpperOff: 0,
      offX: -5.0, offY: -14.0, offBladeDeg: 46, handLowerOff: 0,
      farMode: 'high_front', nearMode: 'high_front',
    };
    const poise = {
      ...BASE,
      hipDx: 0.4, hipDy: -0.4, torsoRot: 2.5, headRot: -1.5,
      ffX: OX + 20.5, ffLift: 0, bfX: OX + 37.8, bfLift: 0,
      cloakRot: -18, ribRot: -24, pauldFarRot: 10, pauldNearRot: -10, pauldDy: -0.6,
      tsubaX: -13.5, tsubaY: -10.5, bladeDeg: 40, handUpperOff: 0,
      offX: 8.5, offY: -12.0, offBladeDeg: 132, handLowerOff: 0,
      farMode: 'far_outer_down', nearMode: 'high_front',
    };
    const introEnd = 0.44;
    const holdU = holdPhaseOf(introEnd);
    let p, smear = null, offSmear = null, star = 0, offStar = 0, glintBoost = 0.7;
    if (uRaw < 0.16) {
      p = blendPose(BASE, cross, smoothstep(0.0, 0.16, uRaw));
      glintBoost = 1.25;
      star = smoothstep(0.08, 0.16, uRaw) * 0.85;
      offStar = star;
    } else if (uRaw < 0.28) {
      const t = seg(uRaw, 0.16, 0.28);
      const snap = 1 - Math.pow(1 - t, 3);
      p = blendPose(cross, poise, snap);
      smear = { startDeg: lerp(118, 65, t), endDeg: p.bladeDeg - 2, thick: lerp(6.8, 2.5, t), intensity: 0.85 * (1 - t * 0.5), sparks: t < 0.6, seed: 5.1 };
      offSmear = { startDeg: lerp(46, 95, t), endDeg: p.offBladeDeg + 2, thick: lerp(6.5, 2.5, t), intensity: 0.85 * (1 - t * 0.5), sparks: t < 0.6, seed: 5.4 };
      glintBoost = 1.7;
      star = Math.sin(t * Math.PI) * 1.1;
      offStar = star;
    } else if (uRaw < introEnd) {
      p = blendPose(cross, poise, smoothstep(0.16, introEnd, uRaw));
      glintBoost = lerp(1.3, 0.75, seg(uRaw, 0.28, introEnd));
    } else {
      const s = Math.sin(holdU * TAU);
      p = {
        ...poise,
        hipDy: poise.hipDy + s * 0.45,
        torsoRot: poise.torsoRot + s * 0.8,
        cloakRot: poise.cloakRot + s * 5.2,
        ribRot: poise.ribRot + s * 7.0,
        tsubaY: poise.tsubaY + s * 0.45,
        bladeDeg: poise.bladeDeg + s * 1.6,
        offY: poise.offY + s * 0.45,
        offBladeDeg: poise.offBladeDeg - s * 1.6,
      };
      glintBoost = 0.65 + 0.85 * Math.pow(Math.max(0, Math.sin(holdU * TAU)), 2);
      star = 0.35 + 0.45 * Math.pow(Math.max(0, Math.sin(holdU * TAU * 1.5)), 2);
      offStar = 0.35 + 0.45 * Math.pow(Math.max(0, Math.cos(holdU * TAU * 1.5)), 2);
    }
    return {
      ...p,
      wave: { amp: 1.90, phase: wallT * 10.8 + phaseShift * TAU, gustX: -1.80, gustY: -0.78 },
      ribWave: { amp: 2.20, phase: wallT * 13.5 + phaseShift * TAU, gustX: -2.10, gustY: -0.90 },
      smear, offSmear, star, offStar,
      glintPhase: (uRaw * 2.0) % 1, glintBoost,
      flash: 0, shakeX: 0, shakeY: 0,
    };
  }

  // 0) ROWAN / BOW — Woodland Ranger Salute (lifts hunting bow proudly, amber cloak billowing, radiant arrow glint)
  if (style === 'rowan') {
    const salute = {
      ...BASE,
      hipDx: -0.4, hipDy: -0.7, torsoRot: 3.5, headRot: -2.0,
      ffX: OX + 20.5, ffLift: 0, bfX: OX + 37.8, bfLift: 0,
      cloakRot: -16, ribRot: -22, pauldFarRot: 14, pauldNearRot: -10, pauldDy: -0.8,
      tsubaX: -16.8, tsubaY: -16.4, bladeDeg: 12,
      handUpperOff: 0,
      nearHandPos: [0.6, -12.6],
      farMode: 'high_front', nearMode: 'near_back_down',
    };
    const introEnd = 0.28;
    const holdU = holdPhaseOf(introEnd);
    const s = Math.sin(holdU * TAU);
    const p = uRaw < introEnd ? blendPose(BASE, salute, smoothstep(0.0, introEnd, uRaw)) : {
      ...salute,
      hipDy: salute.hipDy + s * 0.45,
      torsoRot: salute.torsoRot + s * 0.8,
      cloakRot: salute.cloakRot + s * 4.8,
      ribRot: salute.ribRot + s * 6.2,
      tsubaY: salute.tsubaY + s * 0.55,
      bladeDeg: salute.bladeDeg + s * 1.6,
      nearHandPos: [salute.nearHandPos[0], salute.nearHandPos[1] + s * 0.4],
    };
    return {
      ...p,
      bowDraw: uRaw > 0.22 ? 0.35 : 0,
      bowNocked: uRaw > 0.22,
      wave: { amp: 1.80, phase: wallT * 9.8 + phaseShift * TAU, gustX: -1.60, gustY: -0.68 },
      ribWave: { amp: 2.05, phase: wallT * 12.2 + phaseShift * TAU, gustX: -1.85, gustY: -0.80 },
      glintPhase: (uRaw * 1.8) % 1, glintBoost: uRaw > 0.24 ? 1.45 : 0.7,
      star: uRaw > 0.24 ? (0.45 + 0.50 * Math.pow(Math.max(0, Math.sin(holdU * TAU * 1.5)), 2)) : 0,
      castMotes: uRaw > 0.24,
      flash: 0, shakeX: 0, shakeY: 0,
    };
  }

  // 1) ALDEN — Knight's Triumph Flourish (energetic sword spin/sweep -> held noble salute with billowing crimson cape)
  if (style === 'alden') {
    const coil = {
      ...BASE,
      hipDx: 1.6, hipDy: 2.0, torsoRot: -6.0, headRot: 2.8,
      ffX: OX + 18.8, ffLift: 0, bfX: OX + 39.6, bfLift: 0,
      kneeDropF: 1.0, kneeDropB: 0.9,
      cloakRot: 9, ribRot: 12, pauldFarRot: -8, pauldNearRot: 8, pauldDy: 0.3,
      tsubaX: -6.0, tsubaY: -4.2, bladeDeg: -22,
      farMode: 'lunge_below', nearMode: 'near_back_down',
    };
    const sweepApex = {
      ...BASE,
      hipDx: -1.4, hipDy: -1.2, torsoRot: 4.5, headRot: -2.0,
      ffX: OX + 19.6, ffLift: 0.8, bfX: OX + 37.8, bfLift: 0,
      cloakRot: -24, ribRot: -30, pauldFarRot: 22, pauldNearRot: -18, pauldDy: -1.4,
      tsubaX: -9.5, tsubaY: -20.5, bladeDeg: 132,
      farMode: 'high_front', nearMode: 'high_front',
    };
    const salute = {
      ...BASE,
      hipDx: -0.6, hipDy: -0.6, torsoRot: -1.5, headRot: 1.2,
      ffX: OX + 21.0, ffLift: 0, bfX: OX + 36.8, bfLift: 0,
      cloakRot: -16, ribRot: -20, pauldFarRot: 16, pauldNearRot: -12, pauldDy: -0.9,
      tsubaX: -11.5, tsubaY: -14.8, bladeDeg: 86,
      farMode: 'high_front', nearMode: 'near_back_down',
    };
    const introEnd = 0.46;
    const holdU = holdPhaseOf(introEnd);
    const s = Math.sin(holdU * TAU);
    let p, smear = null, star = 0, glintBoost = 0.7;
    if (uRaw < 0.14) {
      p = blendPose(BASE, coil, smoothstep(0.0, 0.14, uRaw));
      glintBoost = 0.9;
    } else if (uRaw < 0.32) {
      const t = seg(uRaw, 0.14, 0.32);
      const snap = 1 - Math.pow(1 - t, 2.6);
      p = blendPose(coil, sweepApex, snap);
      smear = { startDeg: lerp(-22, 52, t), endDeg: p.bladeDeg + 2, thick: lerp(7.8, 3.0, t), intensity: 0.82 * Math.sin(t * Math.PI), sparks: t < 0.65, seed: 3.2 };
      glintBoost = 1.75;
      star = Math.sin(t * Math.PI) * 1.1;
    } else if (uRaw < introEnd) {
      const t = seg(uRaw, 0.32, introEnd);
      p = blendPose(sweepApex, salute, smoothstep(0, 1, t));
      glintBoost = lerp(1.5, 1.35, t);
      star = 0.55 + 0.35 * t;
    } else {
      p = {
        ...salute,
        hipDy: salute.hipDy + s * 0.45,
        torsoRot: salute.torsoRot + s * 0.7,
        cloakRot: salute.cloakRot + s * 4.8,
        ribRot: salute.ribRot + s * 6.0,
        tsubaY: salute.tsubaY + s * 0.55,
        bladeDeg: salute.bladeDeg + s * 1.4,
      };
      glintBoost = 1.15 + 0.45 * Math.pow(Math.max(0, Math.sin(holdU * TAU)), 2);
      star = 0.45 + 0.55 * Math.pow(Math.max(0, Math.sin(holdU * TAU * 1.5)), 2);
    }
    return {
      ...p,
      wave: { amp: 1.85, phase: wallT * 10.2 + phaseShift * TAU, gustX: -1.65, gustY: -0.70 },
      ribWave: { amp: 2.10, phase: wallT * 12.6 + phaseShift * TAU, gustX: -1.9, gustY: -0.82 },
      smear,
      glintPhase: (uRaw * 1.8) % 1, glintBoost,
      star,
      flash: 0, shakeX: 0, shakeY: 0,
    };
  }

  // 2) SERA — Arcane Starlight Flourish (sweeps sapphire staff aloft, free hand raised conducting orbiting starlight)
  if (style === 'sera') {
    const flourish = {
      ...BASE,
      hipDx: 0.8, hipDy: -0.9, torsoRot: 5.0, headRot: -3.2,
      ffX: OX + 22.0, ffLift: 0, bfX: OX + 35.8, bfLift: 0,
      cloakRot: -18, ribRot: -22, pauldFarRot: 16, pauldNearRot: -14, pauldDy: -0.8,
      tsubaX: -8.6, tsubaY: -15.6, bladeDeg: 64,
      handUpperOff: 3.4, handLowerOff: -4.0,
      nearHandPos: [7.2, -16.5],
      farMode: 'high_front', nearMode: 'high_front',
    };
    const introEnd = 0.30;
    const holdU = holdPhaseOf(introEnd);
    const s = Math.sin(holdU * TAU);
    const p = uRaw < introEnd ? blendPose(BASE, flourish, smoothstep(0.0, introEnd, uRaw)) : {
      ...flourish,
      hipDy: flourish.hipDy + s * 0.55,
      torsoRot: flourish.torsoRot + s * 1.1,
      headRot: flourish.headRot - s * 0.6,
      cloakRot: flourish.cloakRot + s * 5.0,
      tsubaY: flourish.tsubaY + s * 0.75,
      bladeDeg: flourish.bladeDeg + s * 2.4,
      nearHandPos: [7.2 + Math.cos(holdU * TAU) * 0.9, -16.5 + s * 1.2],
    };
    return {
      ...p,
      wave: { amp: 1.85, phase: wallT * 10.5 + phaseShift * TAU, gustX: -1.45, gustY: -0.75 },
      ribWave: { amp: 2.0, phase: wallT * 13.0 + phaseShift * TAU, gustX: -1.7, gustY: -0.85 },
      glintPhase: (uRaw * 2.0) % 1, glintBoost: 1.35,
      star: uRaw > 0.25 ? (0.55 + 0.45 * Math.sin(holdU * TAU * 2)) : 0,
      victoryFx: uRaw > 0.24 ? { type: 'arcane_orbit', phase: wallT * 3.8 } : null,
      flash: 0, shakeX: 0, shakeY: 0,
    };
  }

  // 3) KAEL — Dragoon Halberd Ground-Plant (plants tall halberd beside boot with emerald sparks, hand on hip)
  if (style === 'kael') {
    const raise = {
      ...BASE,
      hipDx: -0.5, hipDy: -1.4, torsoRot: 2.5, headRot: -1.5,
      ffX: OX + 21.0, ffLift: 0, bfX: OX + 37.5, bfLift: 0,
      cloakRot: -14, ribRot: -22, pauldFarRot: 12, pauldNearRot: -8, pauldDy: -0.8,
      tsubaX: -11.2, tsubaY: -17.5, bladeDeg: 85,
      handUpperOff: 3.5, handLowerOff: -4.0,
      farMode: 'high_front', nearMode: 'near_back_down',
    };
    const plant = {
      ...BASE,
      hipDx: 0.4, hipDy: -0.5, torsoRot: -1.2, headRot: 1.0,
      ffX: OX + 21.5, ffLift: 0, bfX: OX + 37.0, bfLift: 0,
      cloakRot: -17, ribRot: -26, pauldFarRot: 8, pauldNearRot: -4, pauldDy: -0.4,
      tsubaX: -11.4, tsubaY: -14.0, bladeDeg: 87.5,
      handUpperOff: 3.2, handLowerOff: -4.0,
      nearHandPos: [4.2, -3.2],
      farMode: 'far_outer_down', nearMode: 'near_back_down',
    };
    const introEnd = 0.28;
    const holdU = holdPhaseOf(introEnd);
    let p, shakeY = 0, victoryFx = null;
    if (uRaw < 0.16) {
      p = blendPose(BASE, raise, smoothstep(0.0, 0.16, uRaw));
    } else if (uRaw < introEnd) {
      const t = seg(uRaw, 0.16, introEnd);
      const snap = 1 - Math.pow(1 - t, 3);
      p = blendPose(raise, plant, snap);
      if (t > 0.65) {
        shakeY = Math.sin((t - 0.65) * 28) * 0.9 * (1 - t);
        victoryFx = { type: 'ground_plant', prog: seg(t, 0.65, 1.0) * 0.45, x: OX + 28 - 11.4 + 1.5 };
      }
    } else {
      const s = Math.sin(holdU * TAU);
      p = {
        ...plant,
        hipDy: plant.hipDy + s * 0.45,
        cloakRot: plant.cloakRot + s * 5.0,
        ribRot: plant.ribRot + s * 7.5,
        tsubaY: plant.tsubaY + s * 0.15,
      };
      if (uRaw < introEnd + 0.18) {
        victoryFx = { type: 'ground_plant', prog: 0.45 + ((uRaw - introEnd) / 0.18) * 0.55, x: OX + 28 - 11.4 + 1.5 };
      }
    }
    return {
      ...p,
      wave: { amp: 1.8, phase: wallT * 10.5 + phaseShift * TAU, gustX: -1.7, gustY: -0.75 },
      ribWave: { amp: 2.2, phase: wallT * 13.5 + phaseShift * TAU, gustX: -2.2, gustY: -1.0 },
      glintPhase: (uRaw * 1.5) % 1, glintBoost: uRaw > introEnd ? 1.35 : 0.7,
      star: uRaw > 0.34 ? (0.4 + 0.5 * Math.pow(Math.max(0, Math.sin(holdU * TAU)), 2)) : 0,
      starPosT: 0.76,
      victoryFx, flash: 0, shakeX: 0, shakeY,
    };
  }

  // 4) LYRA — Sanctuary Prayer & Blessing (deep serene bow cradling lunar staff to heart, then lifts into golden motes)
  if (style === 'lyra') {
    const bow = {
      ...BASE,
      hipDx: 0.6, hipDy: 1.4, torsoRot: -8.5, headRot: -11.5,
      ffX: OX + 22.0, ffLift: 0, bfX: OX + 35.5, bfLift: 0,
      cloakRot: -5, ribRot: -7, pauldFarRot: 4, pauldNearRot: -4, pauldDy: 0.3,
      tsubaX: -6.2, tsubaY: -8.0, bladeDeg: 74,
      handUpperOff: 2.6, handLowerOff: -3.6,
      farMode: 'far_outer_down', nearMode: 'near_back_down',
    };
    const bless = {
      ...BASE,
      hipDx: 0.2, hipDy: -0.8, torsoRot: 3.8, headRot: 4.5,
      ffX: OX + 22.0, ffLift: 0, bfX: OX + 35.5, bfLift: 0,
      cloakRot: -14, ribRot: -17, pauldFarRot: 14, pauldNearRot: -11, pauldDy: -0.7,
      tsubaX: -8.0, tsubaY: -14.8, bladeDeg: 81,
      handUpperOff: 3.0, handLowerOff: -3.8,
      farMode: 'high_front', nearMode: 'near_back_down',
    };
    const introEnd = 0.50;
    const holdU = holdPhaseOf(introEnd);
    let p;
    if (uRaw < 0.26) {
      p = blendPose(BASE, bow, smoothstep(0.0, 0.26, uRaw));
    } else if (uRaw < introEnd) {
      p = blendPose(bow, bless, smoothstep(0.26, introEnd, uRaw));
    } else {
      const s = Math.sin(holdU * TAU);
      p = {
        ...bless,
        hipDy: bless.hipDy + s * 0.45,
        torsoRot: bless.torsoRot + s * 0.8,
        headRot: bless.headRot - s * 0.4,
        cloakRot: bless.cloakRot + s * 3.8,
        tsubaY: bless.tsubaY + s * 0.6,
        bladeDeg: bless.bladeDeg + s * 1.2,
      };
    }
    return {
      ...p,
      wave: { amp: 1.45, phase: wallT * 8.2 + phaseShift * TAU, gustX: -1.1, gustY: -0.55 },
      ribWave: { amp: 1.65, phase: wallT * 10.5 + phaseShift * TAU, gustX: -1.2, gustY: -0.6 },
      glintPhase: (uRaw * 1.5) % 1, glintBoost: uRaw > 0.35 ? 1.35 : 0.75,
      star: uRaw > 0.44 ? (0.45 + 0.45 * Math.sin(holdU * TAU * 1.5)) : 0,
      victoryFx: uRaw > 0.34 ? { type: 'sanctuary_motes', phase: wallT * 1.4 } : null,
      flash: 0, shakeX: 0, shakeY: 0,
    };
  }

  // 5) RONIN — Samurai Chiburi (blade flick) & Calm Zanshin (poised low katana rest + streaming ribbons)
  const prep = {
    ...BASE,
    hipDx: 1.4, hipDy: 0.4, torsoRot: 3.5, headRot: -1.5,
    ffX: OX + 20.0, ffLift: 0, bfX: OX + 38.2, bfLift: 0,
    cloakRot: -8, ribRot: -14, pauldFarRot: 8, pauldNearRot: -6, pauldDy: -0.4,
    tsubaX: -7.0, tsubaY: -13.0, bladeDeg: 58,
    farMode: 'far_outer_down', nearMode: 'near_back_down',
  };
  const flick = {
    ...BASE,
    hipDx: -1.8, hipDy: 1.2, torsoRot: -6.5, headRot: 3.2,
    ffX: OX + 19.5, ffLift: 0, bfX: OX + 38.0, bfLift: 0,
    cloakRot: -24, ribRot: -34, pauldFarRot: -8, pauldNearRot: 6, pauldDy: 0,
    tsubaX: -10.5, tsubaY: -5.8, bladeDeg: -16,
    farMode: 'lunge_below', nearMode: 'near_back_down',
  };
  const zanshin = {
    ...BASE,
    hipDx: 0.6, hipDy: -0.3, torsoRot: 1.5, headRot: -0.8,
    ffX: OX + 22.0, ffLift: 0, bfX: OX + 36.2, bfLift: 0,
    cloakRot: -14, ribRot: -22, pauldFarRot: 2, pauldNearRot: -2, pauldDy: 0,
    tsubaX: -5.8, tsubaY: -3.2, bladeDeg: -15,
    nearHandPos: [3.2, -3.4],
    farMode: 'far_outer_down', nearMode: 'near_back_down',
  };
  const introEnd = 0.48;
  const holdU = holdPhaseOf(introEnd);
  let p, victoryFx = null, star = 0, glintBoost = 0.6;
  if (uRaw < 0.16) {
    p = blendPose(BASE, prep, smoothstep(0.0, 0.16, uRaw));
    glintBoost = 1.1;
  } else if (uRaw < 0.28) {
    const t = seg(uRaw, 0.16, 0.28);
    const snap = 1 - Math.pow(1 - t, 3);
    p = blendPose(prep, flick, snap);
    victoryFx = { type: 'chiburi', prog: t };
    star = Math.sin(t * Math.PI) * 1.1;
    glintBoost = 1.7;
  } else if (uRaw < introEnd) {
    const t = seg(uRaw, 0.28, introEnd);
    p = blendPose(flick, zanshin, smoothstep(0, 1, t));
    if (t < 0.35) victoryFx = { type: 'chiburi', prog: 1.0 + t * 1.4 };
    glintBoost = lerp(1.3, 0.55, t);
  } else {
    const s = Math.sin(holdU * TAU);
    p = {
      ...zanshin,
      hipDy: zanshin.hipDy + s * 0.4,
      cloakRot: zanshin.cloakRot + s * 4.5,
      ribRot: zanshin.ribRot + s * 8.0,
      tsubaY: zanshin.tsubaY + s * 0.3,
      bladeDeg: zanshin.bladeDeg + s * 1.0,
    };
    glintBoost = 0.45 + 0.55 * Math.pow(Math.max(0, Math.sin(holdU * TAU)), 3);
  }
  return {
    ...p,
    wave: { amp: 1.85, phase: wallT * 10.2 + phaseShift * TAU, gustX: -1.75, gustY: -0.7 },
    ribWave: { amp: 2.35, phase: wallT * 14.2 + phaseShift * TAU, gustX: -2.4, gustY: -1.0 },
    glintPhase: (uRaw * 2.1) % 1, glintBoost,
    star, victoryFx, flash: 0, shakeX: 0, shakeY: 0,
  };
}

function withDaggerOffhand(p, BASE, isDaggers) {
  if (!isDaggers || p.offBladeDeg != null) return p;
  const tx = p.tsubaX ?? BASE.tsubaX;
  const ty = p.tsubaY ?? BASE.tsubaY;
  const bDeg = p.bladeDeg ?? BASE.bladeDeg;
  const offX = clamp(tx * 0.45 + 6.5, -10, 11);
  const offY = clamp(ty * 0.55 - 2.5, -19, 1);
  const offBladeDeg = bDeg > 60 ? lerp(35, 130, clamp((bDeg - 60) / 100, 0, 1))
    : bDeg < 0 ? clamp(bDeg * 0.8 - 10, -48, 25)
    : lerp(-155, 45, clamp(bDeg / 60, 0, 1));
  return { ...p, offX, offY, offBladeDeg, handUpperOff: 0, handLowerOff: 0 };
}

function sampleClipPose(clip, clipTime, wallT, weaponKind, phaseShift = 0, restDeg = 25.5, heroId = null, offRestDeg = -166.0) {
  const dur = HERO_CLIP_DURATIONS[clip] ?? HERO_CLIP_DURATIONS.idle;
  const looping = clip === 'idle' || clip === 'ready' || clip === 'cast' || clip === 'defend' || clip === 'kneel';
  const u = looping
    ? ((((clipTime % dur) + dur) % dur) / dur)
    : clamp(clipTime / dur, 0, 1);
  const uu = (u + phaseShift) % 1;
  const isStaff = isStaffKind(weaponKind);
  const isBow = isBowKind(weaponKind);
  const isDaggers = isDaggersKind(weaponKind);
  const isPole = weaponKind !== 'sword' && !isBow && !isDaggers;
  const SW = POSE_TEMPLATES.sword;
  const BASE = isBow
    ? { ...POSE_TEMPLATES.bowGuard }
    : isDaggers
      ? { ...POSE_TEMPLATES.daggerGuard, bladeDeg: restDeg, offBladeDeg: offRestDeg }
      : isStaff
        ? { ...POSE_TEMPLATES.staffGuard, bladeDeg: restDeg }
        : { ...(isPole ? POSE_TEMPLATES.poleGuard : SW.guard), bladeDeg: restDeg };

  if (clip === 'idle') {
    const breath = 0.5 - 0.5 * Math.cos(uu * TAU);
    if (isDaggers) {
      return {
        ...BASE,
        hipDy: BASE.hipDy + breath * 1.15, torsoRot: 0, headRot: 0, lockLegs: true,
        cloakRot: -5.8 * Math.sin(uu * TAU - 0.35), ribRot: -9.0 * Math.sin(uu * TAU + 0.45),
        tsubaY: BASE.tsubaY, bladeDeg: BASE.bladeDeg,
        offY: BASE.offY, offBladeDeg: BASE.offBladeDeg,
        wave: { amp: 1.55, phase: wallT * 6.2 + phaseShift * TAU, gustX: -0.45, gustY: -0.14 },
        ribWave: { amp: 1.85, phase: wallT * 8.6 + phaseShift * TAU, gustX: -0.50, gustY: -0.20 },
        glintPhase: 0, glintBoost: 0,
        flash: 0, shakeX: 0, shakeY: 0,
      };
    }
    if (isBow) {
      return {
        ...BASE,
        hipDy: BASE.hipDy + breath * 1.15, torsoRot: 0, headRot: 0, lockLegs: true,
        cloakRot: -5.5 * Math.sin(uu * TAU - 0.35), ribRot: -8.5 * Math.sin(uu * TAU + 0.45),
        tsubaY: BASE.tsubaY, bladeDeg: 0,
        nearHandPos: [BASE.nearHandPos[0], BASE.nearHandPos[1]],
        wave: { amp: 1.45, phase: wallT * 5.6 + phaseShift * TAU, gustX: -0.45, gustY: -0.12 },
        ribWave: { amp: 1.75, phase: wallT * 8.0 + phaseShift * TAU, gustX: -0.50, gustY: -0.18 },
        glintPhase: 0, glintBoost: 0,
        flash: 0, shakeX: 0, shakeY: 0,
      };
    }
    if (isStaff) {
      return {
        ...BASE,
        hipDy: BASE.hipDy + breath * 1.15, torsoRot: 0, headRot: 0, lockLegs: true,
        cloakRot: -4.8 * Math.sin(uu * TAU - 0.35), ribRot: -7.5 * Math.sin(uu * TAU + 0.45),
        tsubaY: BASE.tsubaY, bladeDeg: BASE.bladeDeg,
        wave: { amp: 1.35, phase: wallT * 5.2 + phaseShift * TAU, gustX: -0.35, gustY: -0.10 },
        ribWave: { amp: 1.60, phase: wallT * 7.4 + phaseShift * TAU, gustX: -0.40, gustY: -0.16 },
        glintPhase: 0, glintBoost: 0,
        flash: 0, shakeX: 0, shakeY: 0,
      };
    }
    return {
      ...BASE,
      hipDy: breath * 1.15, torsoRot: 0, headRot: 0, lockLegs: true,
      cloakRot: -5.5 * Math.sin(uu * TAU - 0.35), ribRot: -9.0 * Math.sin(uu * TAU + 0.45),
      tsubaY: BASE.tsubaY, bladeDeg: BASE.bladeDeg,
      wave: { amp: 1.45, phase: wallT * 5.6 + phaseShift * TAU, gustX: -0.40, gustY: -0.12 },
      ribWave: { amp: 1.75, phase: wallT * 8.2 + phaseShift * TAU, gustX: -0.45, gustY: -0.20 },
      glintPhase: 0, glintBoost: 0,
      flash: 0, shakeX: 0, shakeY: 0,
    };
  }

  if (clip === 'ready') {
    const s = Math.sin(uu * TAU);
    const R = isBow ? POSE_TEMPLATES.bow.ready
      : weaponKind === 'halberd' ? POSE_TEMPLATES.halberd.ready
      : weaponKind === 'arcane_staff' ? POSE_TEMPLATES.arcaneStaff.ready
      : weaponKind === 'lunar_staff' ? POSE_TEMPLATES.lunarStaff.ready
      : isDaggers ? POSE_TEMPLATES.daggers.ready
      : SW.ready;
    return {
      ...R,
      hipDy: (R.hipDy ?? 0) + s * 0.42,
      torsoRot: (R.torsoRot ?? 0) + s * 0.75,
      headRot: (R.headRot ?? 0) - s * 0.35,
      cloakRot: (R.cloakRot ?? 0) + s * 3.8,
      ribRot: (R.ribRot ?? 0) + s * 5.2,
      tsubaY: (R.tsubaY ?? BASE.tsubaY) + s * 0.40,
      bladeDeg: isBow ? 0 : (R.bladeDeg ?? BASE.bladeDeg) + s * 1.4,
      ...(isBow && R.nearHandPos ? {
        nearHandPos: [R.nearHandPos[0] + s * 0.35, R.nearHandPos[1] + s * 0.25],
        bowDraw: 0.28 + 0.06 * (0.5 + 0.5 * s),
        bowNocked: true,
      } : {}),
      ...(isDaggers ? {
        offY: (R.offY ?? BASE.offY) + s * 0.38,
        offBladeDeg: (R.offBladeDeg ?? BASE.offBladeDeg) - s * 1.4,
      } : {}),
      wave: { amp: 1.55, phase: wallT * 8.5 + phaseShift * TAU, gustX: -0.95, gustY: -0.36 },
      ribWave: { amp: 1.85, phase: wallT * 11.2 + phaseShift * TAU, gustX: -1.20, gustY: -0.45 },
      glintPhase: (uu * 1.4) % 1, glintBoost: 0.72 + 0.32 * (0.5 + 0.5 * s),
      flash: 0, shakeX: 0, shakeY: 0,
    };
  }

  if (clip === 'kneel') {
    const s = Math.sin(uu * TAU);
    if (isStaff) {
      const kn = POSE_TEMPLATES.staffKneel;
      return {
        ...kn,
        hipDy: kn.hipDy + s * 0.55,
        torsoRot: kn.torsoRot + s * 1.1,
        headRot: kn.headRot - s * 0.6,
        cloakRot: kn.cloakRot + s * 2.0,
        ribRot: kn.ribRot + s * 2.5,
        tsubaY: kn.tsubaY + s * 0.2,
        bladeDeg: kn.bladeDeg + s * 0.8,
        wave: { amp: 0.70, phase: wallT * 4.0 + phaseShift * TAU, gustX: -0.12, gustY: 0.05 },
        ribWave: { amp: 0.90, phase: wallT * 5.2 + phaseShift * TAU, gustX: -0.18, gustY: 0.05 },
        glintPhase: 0.4, glintBoost: 0.14,
        flash: 0, shakeX: 0, shakeY: 0,
      };
    }
    if (isBow) {
      const kn = POSE_TEMPLATES.kneel;
      return {
        ...kn,
        hipDy: kn.hipDy + s * 0.58,
        torsoRot: kn.torsoRot + s * 1.1,
        headRot: kn.headRot - s * 0.6,
        kneeDropF: 1.6, kneeDropB: 5.8, shinRotB: 28,
        cloakRot: kn.cloakRot + s * 2.0,
        ribRot: kn.ribRot + s * 2.5,
        tsubaX: -11.8, tsubaY: -6.8 + s * 0.35, bladeDeg: 0,
        handUpperOff: 0, nearHandPos: [-1.4, -3.4 + s * 0.3],
        clipWeaponToFoot: true,
        wave: { amp: 0.75, phase: wallT * 4.2 + phaseShift * TAU, gustX: -0.15, gustY: 0.05 },
        ribWave: { amp: 0.95, phase: wallT * 5.6 + phaseShift * TAU, gustX: -0.2, gustY: 0.05 },
        glintPhase: 0.4, glintBoost: 0.12,
        flash: 0, shakeX: 0, shakeY: 0,
      };
    }
    if (isDaggers) {
      const kn = POSE_TEMPLATES.kneel;
      return {
        ...kn,
        hipDy: kn.hipDy + s * 0.60,
        torsoRot: kn.torsoRot + s * 1.1,
        headRot: kn.headRot - s * 0.6,
        kneeDropF: 1.8, kneeDropB: 6.0, shinRotB: 28,
        cloakRot: kn.cloakRot + s * 2.0,
        ribRot: kn.ribRot + s * 2.6,
        tsubaX: -10.5, tsubaY: -5.2 + s * 0.35, bladeDeg: 28 + s * 1.1, handUpperOff: 0,
        offX: 8.5, offY: -1.5 + s * 0.35, offBladeDeg: -162 - s * 1.1, handLowerOff: 0,
        clipWeaponToFoot: true,
        wave: { amp: 0.75, phase: wallT * 4.2 + phaseShift * TAU, gustX: -0.15, gustY: 0.05 },
        ribWave: { amp: 0.95, phase: wallT * 5.6 + phaseShift * TAU, gustX: -0.2, gustY: 0.05 },
        glintPhase: 0.4, glintBoost: 0.12,
        flash: 0, shakeX: 0, shakeY: 0,
      };
    }
    if (weaponKind === 'halberd') {
      const kn = POSE_TEMPLATES.halberdKneel;
      return {
        ...kn,
        hipDy: kn.hipDy + s * 0.55,
        torsoRot: kn.torsoRot + s * 1.1,
        headRot: kn.headRot - s * 0.6,
        cloakRot: kn.cloakRot + s * 2.0,
        ribRot: kn.ribRot + s * 2.5,
        tsubaY: kn.tsubaY + s * 0.25,
        bladeDeg: kn.bladeDeg + s * 0.7,
        wave: { amp: 0.72, phase: wallT * 4.0 + phaseShift * TAU, gustX: -0.14, gustY: 0.06 },
        ribWave: { amp: 0.92, phase: wallT * 5.4 + phaseShift * TAU, gustX: -0.18, gustY: 0.06 },
        glintPhase: 0.4, glintBoost: 0.14,
        flash: 0, shakeX: 0, shakeY: 0,
      };
    }
    if (weaponKind === 'sword') {
      return {
        hipDx: 1.4, hipDy: 6.8 + s * 0.65,
        torsoRot: -10.5 + s * 1.2, headRot: 6.0 - s * 0.7,
        ffX: OX + 16.5, ffLift: 0, bfX: OX + 36.5, bfLift: 0,
        kneeDropF: 1.8, kneeDropB: 6.2, shinRotB: 30,
        cloakRot: 12 + s * 2.4, ribRot: 14 + s * 3.0,
        pauldFarRot: -6, pauldNearRot: 6, pauldDy: 0.5,
        tsubaX: -11.4, tsubaY: -12.6 + s * 0.35, bladeDeg: -78 + s * 0.8,
        handUpperOff: -1.4, handLowerOff: -4.2,
        farMode: 'far_outer_down', nearMode: 'near_back_down',
        clipWeaponToFoot: true,
        wave: { amp: 0.72, phase: wallT * 4.0 + phaseShift * TAU, gustX: -0.14, gustY: 0.08 },
        ribWave: { amp: 0.90, phase: wallT * 5.2 + phaseShift * TAU, gustX: -0.18, gustY: 0.08 },
        glintPhase: 0.4, glintBoost: 0.12,
        flash: 0, shakeX: 0, shakeY: 0,
      };
    }
    const kn = POSE_TEMPLATES.kneel;
    return {
      ...kn,
      hipDy: kn.hipDy + s * 0.65,
      torsoRot: kn.torsoRot + s * 1.2,
      headRot: kn.headRot - s * 0.7,
      cloakRot: kn.cloakRot + s * 2.2,
      ribRot: kn.ribRot + s * 3.0,
      tsubaY: kn.tsubaY + s * 0.45,
      bladeDeg: (isPole ? 38 : 30) + s * 1.2,
      clipWeaponToFoot: true,
      wave: { amp: 0.75, phase: wallT * 4.2 + phaseShift * TAU, gustX: -0.15, gustY: 0.05 },
      ribWave: { amp: 0.95, phase: wallT * 5.6 + phaseShift * TAU, gustX: -0.2, gustY: 0.05 },
      glintPhase: 0.4, glintBoost: 0.12,
      flash: 0, shakeX: 0, shakeY: 0,
    };
  }

  if (clip === 'ko') {
    const koT = POSE_TEMPLATES.ko;
    let p;
    if (u < 0.36) {
      p = blendPose(BASE, koT.stagger, smoothstep(0, 0.36, u));
    } else if (u < 0.84) {
      const t = seg(u, 0.36, 0.84);
      const ease = t * t * (3 - 2 * t);
      p = blendPose(koT.stagger, koT.down, ease);
    } else {
      const t = seg(u, 0.84, 1.0);
      const settle = Math.sin(t * Math.PI) * (1 - t) * 0.8;
      p = { ...koT.down, hipDy: koT.down.hipDy - settle };
    }
    const calm = 1 - smoothstep(0.65, 1.0, u);
    const out = {
      ...p,
      wave: { amp: 0.9 * calm, phase: wallT * 6.0, gustX: 0.4 * calm, gustY: 0.2 * calm },
      ribWave: { amp: 1.0 * calm, phase: wallT * 7.5, gustX: 0.5 * calm, gustY: 0.2 * calm },
      glintPhase: 0.5, glintBoost: 0,
      flash: 0, shakeX: 0, shakeY: 0,
      isKo: u >= 0.45,
    };
    if (isDaggers) {
      if (u < 0.36) {
        const k = smoothstep(0, 0.36, u);
        out.tsubaX = lerp(BASE.tsubaX, -10.0, k); out.tsubaY = lerp(BASE.tsubaY, -4.5, k); out.bladeDeg = lerp(BASE.bladeDeg, 16, k);
        out.offX = lerp(BASE.offX, 8.5, k); out.offY = lerp(BASE.offY, -0.5, k); out.offBladeDeg = lerp(BASE.offBladeDeg, -158, k);
      } else {
        const k = smoothstep(0.36, 0.84, u);
        out.hipDy = lerp(koT.stagger.hipDy, 8.8, k);
        out.torsoRot = lerp(koT.stagger.torsoRot, 70, k);
        out.headRot = lerp(koT.stagger.headRot, 52, k);
        out.tsubaX = lerp(-10.0, -4.5, k); out.tsubaY = lerp(-4.5, -2.5, k); out.bladeDeg = lerp(16, 10, k);
        out.offX = lerp(8.5, 5.5, k); out.offY = lerp(-0.5, -2.0, k); out.offBladeDeg = lerp(-158, -170, k);
      }
      out.handUpperOff = 0; out.handLowerOff = 0;
    }
    return out;
  }

  if (clip === 'triple_slash') {
    if (isDaggers) {
      const D = POSE_TEMPLATES.daggers;
      const coilLow = { ...D.coil, hipDx: -2.0, hipDy: 3.0, torsoRot: -8.0, headRot: 3.5, ffX: OX + 16.5, bfX: OX + 39.5, tsubaX: -9.5, tsubaY: -5.5, bladeDeg: -16, offX: 6.5, offY: -4.5, offBladeDeg: -148 };
      const upperA = { ...D.slash1, hipDx: -5.5, hipDy: 0.8, torsoRot: 5.5, headRot: -2.4, ffX: OX + 12.0, bfX: OX + 37.0, tsubaX: -7.5, tsubaY: -18.5, bladeDeg: 132, offX: 5.5, offY: -6.5, offBladeDeg: -145, farMode: 'high_front', nearMode: 'near_back_down' };
      const crossB = { ...D.slash2, hipDx: -7.5, hipDy: 2.2, torsoRot: -12.5, headRot: 5.5, ffX: OX + 8.5, bfX: OX + 35.8, tsubaX: -5.0, tsubaY: -5.2, bladeDeg: -148, offX: -9.5, offY: -5.5, offBladeDeg: -26, farMode: 'near_back_down', nearMode: 'lunge_below' };
      const snapC = { ...D.slash1, hipDx: -9.5, hipDy: 2.6, torsoRot: -14.5, headRot: 6.2, ffX: OX + 5.5, bfX: OX + 35.2, tsubaX: -14.0, tsubaY: -6.2, bladeDeg: -26, offX: 4.5, offY: -18.5, offBladeDeg: 128, farMode: 'lunge_below', nearMode: 'high_front' };
      const airTwin = { ...D.coil, hipDx: -4.0, hipDy: -1.8, torsoRot: 7.5, headRot: -3.2, ffX: OX + 15.5, ffLift: 3.2, bfX: OX + 37.5, bfLift: 2.0, shinRotF: 7, shinRotB: -8, cloakRot: -24, ribRot: -32, tsubaX: -6.5, tsubaY: -19.5, bladeDeg: 138, offX: 2.5, offY: -18.5, offBladeDeg: 122, farMode: 'high_front', nearMode: 'high_front' };
      const xFin = { ...D.slash2, hipDx: -12.5, hipDy: 3.4, torsoRot: -16.0, headRot: 6.8, ffX: OX + 0.5, bfX: OX + 35.0, cloakRot: -34, ribRot: -44, tsubaX: -14.5, tsubaY: -5.2, bladeDeg: -24, offX: -9.8, offY: -6.5, offBladeDeg: -34, farMode: 'lunge_below', nearMode: 'lunge_below' };
      const xHold = { ...xFin, torsoRot: -14.2, headRot: 6.0, cloakRot: -12, ribRot: -16, bladeDeg: -28, offBladeDeg: -38 };
      const retAir = { ...D.back, hipDx: -2.0, hipDy: 0.4, ffX: OX + 17.5, ffLift: 2.6, bfX: OX + 37.2, bfLift: 1.6, shinRotF: 5, shinRotB: -6, cloakRot: 8, ribRot: 11 };

      let p = BASE, smear = null, offSmear = null, star = 0, offStar = 0, glintBoost = 0.5, glintPhase = 0.5, shakeX = 0, shakeY = 0;
      let gust = 0, retreatGust = 0;

      if (u < 0.12) {
        const k = smoothstep(0.0, 0.12, u);
        p = blendPose(BASE, coilLow, k);
        gust = 0.75 * k; glintBoost = 0.6 + 0.5 * k; glintPhase = lerp(0.2, 0.75, k);
      } else if (u < 0.21) {
        const t = seg(u, 0.12, 0.21);
        const snap = 1 - Math.pow(1 - t, 3);
        p = blendPose(coilLow, upperA, snap);
        gust = 1.1;
        smear = { startDeg: lerp(-16, 40, Math.pow(t, 1.3)), endDeg: p.bladeDeg + 2, thick: lerp(6.8, 3.6, t), intensity: lerp(1.0, 0.72, t), sparks: true, seed: 1.1 };
        glintBoost = 1.6; glintPhase = lerp(0.15, 0.96, t);
        shakeX = Math.sin(u * 480) * 0.8 * (1 - t);
      } else if (u < 0.34) {
        const t = seg(u, 0.21, 0.34);
        const snap = 1 - Math.pow(1 - t, 2.8);
        p = blendPose(upperA, crossB, snap);
        gust = 1.2;
        offSmear = { startDeg: lerp(136, 48, Math.pow(t, 1.3)), endDeg: p.offBladeDeg - 3, thick: lerp(7.4, 3.8, t), intensity: lerp(1.0, 0.75, t), sparks: true, seed: 2.2 };
        glintBoost = 1.7; glintPhase = lerp(0.2, 0.96, t);
        shakeX = Math.sin(u * 520) * 1.0 * (1 - t); shakeY = Math.cos(u * 480) * 0.4 * (1 - t);
      } else if (u < 0.47) {
        const t = seg(u, 0.34, 0.47);
        const snap = 1 - Math.pow(1 - t, 2.8);
        p = blendPose(crossB, snapC, snap);
        gust = 1.25;
        smear = { startDeg: lerp(128, 36, Math.pow(t, 1.3)), endDeg: p.bladeDeg - 3, thick: lerp(7.8, 4.0, t), intensity: lerp(1.0, 0.78, t), sparks: true, seed: 3.1 };
        glintBoost = 1.75; glintPhase = lerp(0.15, 0.98, t);
        shakeX = Math.sin(u * 540) * 1.1 * (1 - t);
      } else if (u < 0.60) {
        const t = seg(u, 0.47, 0.60);
        p = blendPose(snapC, airTwin, smoothstep(0, 1, t));
        gust = 1.15;
        if (t > 0.30) {
          const st = seg(t, 0.30, 1.0);
          star = Math.sin(st * Math.PI) * 1.15;
          offStar = star;
        }
        glintBoost = 1.4 + star * 0.6; glintPhase = 0.92;
      } else if (u < 0.72) {
        const t = seg(u, 0.60, 0.72);
        const snap = 1 - Math.pow(1 - t, 3.2);
        p = blendPose(airTwin, xFin, snap);
        gust = 1.65;
        smear = { startDeg: lerp(142, 30, Math.pow(t, 1.3)), endDeg: p.bladeDeg - 4, thick: lerp(8.8, 4.6, t), intensity: 1.0, sparks: true, seed: 4.1 };
        offSmear = { startDeg: lerp(126, 20, Math.pow(t, 1.3)), endDeg: p.offBladeDeg - 4, thick: lerp(8.4, 4.4, t), intensity: 1.0, sparks: true, seed: 4.5 };
        glintBoost = 1.95; glintPhase = lerp(0.1, 0.99, t);
        shakeX = Math.sin(u * 600) * 1.4 * (1 - t); shakeY = Math.cos(u * 540) * 0.7 * (1 - t);
      } else if (u < 0.80) {
        const t = seg(u, 0.72, 0.80);
        p = blendPose(xFin, xHold, smoothstep(0, 0.65, t));
        gust = (1 - t) * 0.7;
        glintBoost = lerp(1.1, 0.45, t);
      } else if (u < 0.93) {
        const t = seg(u, 0.80, 0.93);
        p = t < 0.42
          ? blendPose(xHold, retAir, smoothstep(0, 0.42, t))
          : blendPose(retAir, BASE, smoothstep(0.42, 1.0, t));
        retreatGust = Math.sin(t * Math.PI);
        glintBoost = 0.35;
      } else {
        const t = seg(u, 0.93, 1.0);
        const cushion = Math.sin(t * Math.PI) * 1.1;
        p = { ...BASE, hipDy: BASE.hipDy + cushion, cloakRot: 2.5 * Math.sin(t * Math.PI) };
        glintBoost = 0.25;
      }

      return {
        ...p,
        wave: {
          amp: 1.25 + gust * 1.6 + retreatGust * 1.1,
          phase: wallT * (11.0 + gust * 4.0),
          gustX: retreatGust > 0.05 ? 1.5 * retreatGust : (-0.35 - gust * 2.4),
          gustY: -0.15 - gust * 1.0,
        },
        ribWave: {
          amp: 1.55 + gust * 1.9 + retreatGust * 1.3,
          phase: wallT * (13.5 + gust * 4.5),
          gustX: retreatGust > 0.05 ? 1.8 * retreatGust : (-0.45 - gust * 2.9),
          gustY: -0.2 - gust * 1.2,
        },
        smear, offSmear, star, offStar, glintPhase, glintBoost, flash: 0, shakeX, shakeY,
      };
    }
    const T = POSE_TEMPLATES.tripleSlash;
    const lowClamp = (pose) => isPole
      ? { ...pose, bladeDeg: Math.max(pose.bladeDeg, -13), tsubaY: Math.min(pose.tsubaY, -5.2) }
      : pose;
    const highClamp = (pose) => isPole
      ? { ...pose, tsubaY: Math.max(pose.tsubaY, -20.5) }
      : pose;
    const iaido = lowClamp(T.iaidoLow);
    const riseA = highClamp(T.riseApex);
    const riseH = highClamp(T.riseHold);
    const crossL = lowClamp(T.crossLow);
    const crossH = lowClamp(T.crossHold);
    const airA = highClamp(T.airApex);
    const finL = lowClamp(T.finisherLow);
    const finH = lowClamp(T.finisherHold);

    let p = BASE, smear = null, star = 0, glintBoost = 0.4, glintPhase = 0.5, shakeX = 0, shakeY = 0;
    let gust = 0, retreatGust = 0;

    if (u < 0.14) {
      const k = smoothstep(0.0, 0.14, u);
      p = blendPose(BASE, iaido, k);
      gust = 0.75 * k;
      glintBoost = 0.5 + 0.5 * k;
      glintPhase = lerp(0.2, 0.75, k);
    } else if (u < 0.195) {
      const t = seg(u, 0.14, 0.195);
      const snap = 1 - Math.pow(1 - t, 3);
      p = blendPose(iaido, riseA, snap);
      gust = 1.0;
      const tail = lerp(iaido.bladeDeg, 36, Math.pow(t, 1.35));
      smear = { startDeg: tail, endDeg: p.bladeDeg + 2, thick: lerp(8.8, 4.8, t), intensity: lerp(1.0, 0.75, t), sparks: true, seed: 1.0 };
      glintBoost = 1.55; glintPhase = lerp(0.1, 0.95, t);
      shakeX = Math.sin(u * 480) * 0.8 * (1 - t);
    } else if (u < 0.285) {
      const t = seg(u, 0.195, 0.285);
      p = blendPose(riseA, riseH, smoothstep(0, 1, t));
      gust = (1 - t) * 0.55;
      if (t < 0.24) {
        const ft = t / 0.24;
        smear = { startDeg: lerp(36, 72, ft), endDeg: riseA.bladeDeg + 2, thick: lerp(4.6, 1.8, ft), intensity: 0.65 * (1 - ft), sparks: false, seed: 1.4 };
      }
      glintBoost = lerp(1.1, 0.55, t); glintPhase = 0.88;
    } else if (u < 0.31) {
      const t = seg(u, 0.285, 0.31);
      p = { ...riseH, hipDx: riseH.hipDx + t * 1.4, bladeDeg: riseH.bladeDeg + t * 3.5, cloakRot: riseH.cloakRot + t * 4 };
      glintBoost = 1.15; glintPhase = 0.92;
    } else if (u < 0.365) {
      const t = seg(u, 0.31, 0.365);
      const snap = 1 - Math.pow(1 - t, 3);
      p = blendPose(riseH, crossL, snap);
      gust = 1.15;
      const tail = lerp(140, 48, Math.pow(t, 1.3));
      smear = { startDeg: tail, endDeg: p.bladeDeg - 3, thick: lerp(9.8, 5.4, t), intensity: lerp(1.0, 0.82, t), sparks: true, seed: 2.1 };
      glintBoost = 1.65; glintPhase = lerp(0.15, 0.96, t);
      shakeX = Math.sin(u * 520) * 1.1 * (1 - t); shakeY = Math.cos(u * 480) * 0.5 * (1 - t);
    } else if (u < 0.47) {
      const t = seg(u, 0.365, 0.47);
      p = blendPose(crossL, crossH, smoothstep(0, 1, t));
      gust = (1 - t) * 0.55;
      if (t < 0.22) {
        const ft = t / 0.22;
        smear = { startDeg: lerp(48, 22, ft), endDeg: crossL.bladeDeg - 3, thick: lerp(5.0, 1.8, ft), intensity: 0.68 * (1 - ft), sparks: false, seed: 2.5 };
      }
      glintBoost = lerp(1.0, 0.45, t);
    } else if (u < 0.545) {
      const t = seg(u, 0.47, 0.545);
      p = blendPose(crossH, airA, smoothstep(0, 1, t));
      gust = 0.65;
      if (t > 0.35) {
        const st = seg(t, 0.35, 1.0);
        star = Math.sin(st * Math.PI) * 1.18;
      }
      glintBoost = 1.0 + star * 0.8; glintPhase = 0.92;
    } else if (u < 0.61) {
      const t = seg(u, 0.545, 0.61);
      const snap = 1 - Math.pow(1 - t, 3.2);
      p = blendPose(airA, finL, snap);
      gust = 1.45;
      const tail = lerp(146, 32, Math.pow(t, 1.3));
      smear = { startDeg: tail, endDeg: p.bladeDeg - 4, thick: lerp(11.6, 6.4, t), intensity: 1.0, sparks: true, seed: 3.3 };
      glintBoost = 1.85; glintPhase = lerp(0.1, 0.99, t);
      shakeX = Math.sin(u * 560) * 1.4 * (1 - t); shakeY = Math.cos(u * 520) * 0.7 * (1 - t);
    } else if (u < 0.77) {
      const t = seg(u, 0.61, 0.77);
      p = blendPose(finL, finH, smoothstep(0, 0.55, t));
      gust = (1 - t) * 0.75;
      if (t < 0.18) {
        const ft = t / 0.18;
        smear = { startDeg: lerp(32, 12, ft), endDeg: finL.bladeDeg - 4, thick: lerp(5.8, 2.0, ft), intensity: 0.74 * (1 - ft), sparks: false, seed: 3.8 };
      }
      glintBoost = lerp(1.2, 0.45, t);
    } else if (u < 0.93) {
      const t = seg(u, 0.77, 0.93);
      p = t < 0.42
        ? blendPose(finH, T.retreatAir, smoothstep(0, 0.42, t))
        : blendPose(T.retreatAir, BASE, smoothstep(0.42, 1.0, t));
      retreatGust = Math.sin(t * Math.PI);
      glintBoost = 0.35;
    } else {
      const t = seg(u, 0.93, 1.0);
      const cushion = Math.sin(t * Math.PI) * 1.1;
      p = { ...BASE, hipDy: BASE.hipDy + cushion, cloakRot: 2.5 * Math.sin(t * Math.PI) };
      glintBoost = 0.25;
    }

    return {
      ...p,
      wave: {
        amp: 1.2 + gust * 1.6 + retreatGust * 1.1,
        phase: wallT * (10.5 + gust * 4.0),
        gustX: retreatGust > 0.05 ? 1.5 * retreatGust : (-0.35 - gust * 2.4),
        gustY: -0.15 - gust * 1.0,
      },
      ribWave: {
        amp: 1.5 + gust * 1.9 + retreatGust * 1.3,
        phase: wallT * (13.0 + gust * 4.5),
        gustX: retreatGust > 0.05 ? 1.8 * retreatGust : (-0.45 - gust * 2.9),
        gustY: -0.2 - gust * 1.2,
      },
      smear, star, glintPhase, glintBoost, flash: 0, shakeX, shakeY,
    };
  }

  if (clip === 'ice_fang') {
    const IF = POSE_TEMPLATES.iceFang;
    const realT = u * dur;
    let p = BASE, thrustFx = null, star = 0, glintBoost = 0.55, glintPhase = 0.6, shakeX = 0, shakeY = 0;
    let gust = 0, retreatGust = 0;

    if (realT < 0.16) {
      const k = smoothstep(0.0, 0.16, realT);
      p = blendPose(BASE, IF.crouch, k);
      gust = 0.6 * k;
      glintBoost = 0.8;
    } else if (realT < 0.44) {
      const t = seg(realT, 0.16, 0.44);
      p = blendPose(IF.crouch, IF.skyLaunch, easeOutQuad(t));
      gust = 1.6;
      glintBoost = 1.5;
      glintPhase = lerp(0.2, 0.9, t);
    } else if (realT < 2.05) {
      p = { ...IF.skyLaunch };
      gust = 1.2;
      glintBoost = 1.4;
    } else if (realT < 2.18) {
      const t = seg(realT, 2.05, 2.18);
      p = blendPose(IF.skyLaunch, IF.diveThrust, smoothstep(0, 0.35, t));
      gust = 2.1;
      star = t < 0.45 ? 1.0 - t : 0.4;
      thrustFx = { intensity: 1.0, prog: t * 0.65 };
      glintBoost = 2.0;
      glintPhase = lerp(0.15, 0.98, t);
    } else if (realT < 2.26) {
      const t = seg(realT, 2.18, 2.26);
      const snap = 1 - Math.pow(1 - t, 3.2);
      p = blendPose(IF.diveThrust, IF.groundImpale, snap);
      gust = 1.8 * (1 - t * 0.3);
      thrustFx = t < 0.72 ? { intensity: 0.9 * (1 - t / 0.72), prog: 0.65 + (t / 0.72) * 0.35 } : null;
      glintBoost = 1.8;
      shakeX = Math.sin(u * 760) * 1.4 * (1 - t);
      shakeY = Math.cos(u * 680) * 0.8 * (1 - t);
    } else if (realT < 2.88) {
      const t = seg(realT, 2.26, 2.88);
      const vib = realT > 2.74 ? Math.sin(realT * 92) * 0.35 : 0;
      p = { ...IF.groundImpale, tsubaX: IF.groundImpale.tsubaX + vib, cloakRot: IF.groundImpale.cloakRot + Math.sin(t * TAU) * 3.5 };
      gust = 0.75 * (1 - smoothstep(0, 0.55, t));
      glintBoost = 0.7 + (realT > 2.74 ? 0.9 : 0);
    } else if (realT < 3.15) {
      const t = seg(realT, 2.88, 3.15);
      p = blendPose(IF.groundImpale, IF.yankFree, smoothstep(0, 1, t));
      gust = 1.3;
      star = Math.sin(t * Math.PI) * 1.15;
      glintBoost = 1.6;
    } else if (realT < 3.88) {
      const t = seg(realT, 3.15, 3.88);
      p = t < 0.55
        ? blendPose(IF.yankFree, IF.retreatAir, smoothstep(0, 0.55, t))
        : blendPose(IF.retreatAir, BASE, smoothstep(0.55, 1.0, t));
      retreatGust = Math.sin(t * Math.PI);
      glintBoost = 0.65;
    } else {
      const t = seg(realT, 3.88, 4.30);
      const cushion = Math.sin(t * Math.PI) * 1.1;
      p = { ...BASE, hipDy: BASE.hipDy + cushion, cloakRot: 2.5 * Math.sin(t * Math.PI) };
      glintBoost = 0.45;
    }

    return withDaggerOffhand({
      ...p,
      wave: {
        amp: 1.2 + gust * 1.6 + retreatGust * 1.2,
        phase: wallT * (10.5 + gust * 4.2),
        gustX: retreatGust > 0.05 ? 1.6 * retreatGust : (-0.35 - gust * 2.5),
        gustY: -0.15 - gust * 1.1,
      },
      ribWave: {
        amp: 1.5 + gust * 1.9 + retreatGust * 1.4,
        phase: wallT * (13.0 + gust * 4.8),
        gustX: retreatGust > 0.05 ? 1.9 * retreatGust : (-0.45 - gust * 3.0),
        gustY: -0.2 - gust * 1.3,
      },
      thrustFx, star, glintPhase, glintBoost, flash: 0, shakeX, shakeY,
    }, BASE, isDaggers);
  }

  if (clip === 'holy_smite') {
    const H = POSE_TEMPLATES.holySmite;
    const lowClamp = (pose) => isPole
      ? { ...pose, bladeDeg: Math.max(pose.bladeDeg, -13), tsubaY: Math.min(pose.tsubaY, -5.2) }
      : pose;
    const highClamp = (pose) => isPole
      ? { ...pose, tsubaY: Math.max(pose.tsubaY, -21.0) }
      : pose;
    const coil = lowClamp(H.coil);
    const brandish = highClamp(H.skyBrandish);
    const impact = lowClamp(H.smiteImpact);
    const hold = lowClamp(H.smiteHold);

    let p = BASE, smear = null, star = 0, glintBoost = 0.45, glintPhase = 0.5, shakeX = 0, shakeY = 0;
    let gust = 0, retreatGust = 0;

    if (u < 0.12) {
      const k = smoothstep(0.0, 0.12, u);
      p = blendPose(BASE, coil, k);
      gust = 0.7 * k;
      glintBoost = 0.6 + 0.4 * k;
      glintPhase = lerp(0.2, 0.65, k);
    } else if (u < 0.26) {
      const t = seg(u, 0.12, 0.26);
      const over = t < 0.85 ? smoothstep(0, 0.85, t) * 1.04 : lerp(1.04, 1.0, (t - 0.85) / 0.15);
      p = blendPose(coil, brandish, over);
      gust = 1.1;
      glintBoost = lerp(1.0, 1.85, t);
      glintPhase = lerp(0.5, 0.95, t);
    } else if (u < 0.35) {
      const t = seg(u, 0.26, 0.35);
      p = { ...brandish, hipDx: brandish.hipDx + t * 1.3, bladeDeg: brandish.bladeDeg + t * 7.5, cloakRot: brandish.cloakRot + t * 6 };
      gust = 0.95;
      star = Math.sin(t * Math.PI) * 1.25;
      glintBoost = 1.7 + star * 0.5;
      glintPhase = 0.96;
    } else if (u < 0.405) {
      const t = seg(u, 0.35, 0.405);
      const snap = 1 - Math.pow(1 - t, 3.6);
      p = blendPose(brandish, impact, snap);
      gust = 1.9;
      smear = null;
      glintBoost = 2.0;
      glintPhase = lerp(0.15, 0.99, t);
      shakeX = Math.sin(u * 680) * 1.4 * (1 - t);
      shakeY = Math.cos(u * 620) * 0.8 * (1 - t);
    } else if (u < 0.465) {
      const t = seg(u, 0.405, 0.465);
      p = { ...impact, bladeDeg: impact.bladeDeg - 1.6 * Math.sin(t * Math.PI) };
      gust = 1.2 * (1 - t * 0.35);
      glintBoost = lerp(1.4, 0.8, t);
      shakeX = Math.sin(u * 820) * 1.0 * (1 - t);
      shakeY = Math.cos(u * 760) * 0.5 * (1 - t);
    } else if (u < 0.75) {
      const t = seg(u, 0.465, 0.75);
      p = blendPose(impact, hold, smoothstep(0, 0.30, t));
      gust = (1 - smoothstep(0, 0.45, t)) * 0.7;
      glintBoost = lerp(0.8, 0.35, t);
    } else if (u < 0.93) {
      const t = seg(u, 0.75, 0.93);
      p = t < 0.42
        ? blendPose(hold, H.retreatAir, smoothstep(0, 0.42, t))
        : blendPose(H.retreatAir, BASE, smoothstep(0.42, 1.0, t));
      retreatGust = Math.sin(t * Math.PI);
      glintBoost = 0.35;
    } else {
      const t = seg(u, 0.93, 1.0);
      const cushion = Math.sin(t * Math.PI) * 1.0;
      p = { ...BASE, hipDy: BASE.hipDy + cushion, cloakRot: 2.2 * Math.sin(t * Math.PI) };
      glintBoost = 0.25;
    }

    return withDaggerOffhand({
      ...p,
      wave: {
        amp: 1.2 + gust * 1.7 + retreatGust * 1.1,
        phase: wallT * (10.5 + gust * 4.2),
        gustX: retreatGust > 0.05 ? 1.5 * retreatGust : (-0.35 - gust * 2.5),
        gustY: -0.15 - gust * 1.1,
      },
      ribWave: {
        amp: 1.5 + gust * 2.0 + retreatGust * 1.3,
        phase: wallT * (13.0 + gust * 4.8),
        gustX: retreatGust > 0.05 ? 1.8 * retreatGust : (-0.45 - gust * 3.0),
        gustY: -0.2 - gust * 1.3,
      },
      smear, star, glintPhase, glintBoost, flash: 0, shakeX, shakeY,
    }, BASE, isDaggers);
  }

  if (clip === 'sovereign_blade') {
    const PC = POSE_TEMPLATES.pyreCleave;
    const realT = u * dur;
    const lowClamp = (pose) => isPole
      ? { ...pose, bladeDeg: Math.max(pose.bladeDeg, -12), tsubaY: Math.min(pose.tsubaY, -5.2) }
      : pose;
    const prep = lowClamp(PC.prep);
    const charge = lowClamp({
      ...PC.chargeHold,
      hipDx: 2.2, hipDy: 2.2, torsoRot: 7.5, headRot: -3.2,
      tsubaX: -8.6, tsubaY: -8.0, bladeDeg: 38,
    });
    const cleaveMid = lowClamp(PC.sweepMid);
    const cleaveEnd = lowClamp(PC.sweepEnd);
    const highFin = lowClamp({
      ...BASE,
      hipDx: 2.5, hipDy: 1.4, torsoRot: 8.0, headRot: -3.0,
      ffX: OX + 18.2, ffLift: 0.6, bfX: OX + 40.0, bfLift: 0,
      cloakRot: -14, ribRot: -18, pauldFarRot: 24, pauldNearRot: -20, pauldDy: -1.4,
      tsubaX: -6.2, tsubaY: -24.5, bladeDeg: 132,
      farMode: 'high_front', nearMode: 'high_front',
    });
    const zanshin = lowClamp({
      ...PC.followHold,
      hipDx: -10.5, hipDy: 3.4, torsoRot: -13.5, headRot: 5.5,
      ffX: OX + 0.2, ffLift: 0, bfX: OX + 36.8, bfLift: 0,
      tsubaX: -14.2, tsubaY: -5.4, bladeDeg: -16.0,
    });

    let p = BASE, smear = null, star = 0, glintBoost = 0.55, glintPhase = 0.5, shakeX = 0, shakeY = 0;
    let gust = 0, retreatGust = 0;

    if (realT < 0.46) {
      const k = smoothstep(0.0, 0.46, realT);
      p = blendPose(BASE, prep, k);
      p.cloakRot = lerp(0, -24, k);
      p.ribRot = lerp(0, -30, k);
      gust = 1.6 * k;
      glintBoost = 1.0 + 0.8 * k;
      glintPhase = lerp(0.1, 0.85, k);
    } else if (realT < 1.24) {
      const t = seg(realT, 0.46, 1.24);
      const tremor = t > 0.55 ? Math.sin(realT * 62) * 0.30 * (t - 0.55) : 0;
      const baseCharge = blendPose(prep, charge, smoothstep(0.0, 0.28, t));
      p = {
        ...baseCharge,
        tsubaX: baseCharge.tsubaX + tremor,
        cloakRot: -16 + Math.sin(t * TAU * 1.4) * 3.5,
        ribRot: -20 + Math.sin(t * TAU * 1.4) * 4.0,
      };
      gust = 1.3 + t * 0.9;
      star = t > 0.72 ? Math.sin(((t - 0.72) / 0.28) * Math.PI) * 1.35 : 0;
      glintBoost = lerp(1.2, 2.4, t);
      glintPhase = (realT * 2.4) % 1;
    } else if (realT < 1.38) {
      const t = seg(realT, 1.24, 1.38);
      const snap = 1 - Math.pow(1 - t, 2.8);
      p = t < 0.44
        ? blendPose(charge, cleaveMid, smoothstep(0, 0.44, t))
        : blendPose(cleaveMid, cleaveEnd, smoothstep(0.44, 1.0, snap));
      gust = 2.4;
      smear = { startDeg: lerp(142, 26, t), endDeg: p.bladeDeg - 3, thick: lerp(11.5, 5.5, t), intensity: 1.0, sparks: true, seed: 7.1 };
      glintBoost = 2.2;
      glintPhase = lerp(0.15, 0.99, t);
      shakeX = Math.sin(u * 660) * 1.3 * (1 - t);
    } else if (realT < 1.62) {
      const t = seg(realT, 1.38, 1.62);
      p = blendPose(cleaveEnd, highFin, smoothstep(0.0, 1.0, t));
      gust = 1.5;
      glintBoost = lerp(1.6, 2.2, t);
      glintPhase = (realT * 2.6) % 1;
    } else if (realT < 1.78) {
      const t = seg(realT, 1.62, 1.78);
      const snap = 1 - Math.pow(1 - t, 3.0);
      p = t < 0.42
        ? blendPose(highFin, cleaveMid, smoothstep(0, 0.42, t))
        : blendPose(cleaveMid, zanshin, smoothstep(0.42, 1.0, snap));
      gust = 2.6;
      smear = { startDeg: lerp(154, 18, t), endDeg: p.bladeDeg - 3, thick: lerp(13.0, 6.2, t), intensity: 1.0, sparks: true, seed: 9.4 };
      glintBoost = 2.5;
      glintPhase = lerp(0.2, 0.99, t);
      shakeX = Math.sin(u * 740) * 1.8 * (1 - t);
      shakeY = Math.cos(u * 680) * 1.0 * (1 - t);
    } else if (realT < 2.84) {
      const t = seg(realT, 1.78, 2.84);
      p = {
        ...zanshin,
        cloakRot: lerp(-22, -8, smoothstep(0, 0.4, t)) + Math.sin(t * Math.PI * 2) * 2.2,
      };
      gust = 1.1 * (1 - smoothstep(0.0, 0.65, t));
      glintBoost = lerp(1.4, 0.45, t);
    } else if (realT < 3.16) {
      const t = seg(realT, 2.84, 3.16);
      p = t < 0.45
        ? blendPose(zanshin, PC.retreatAir, smoothstep(0, 0.45, t))
        : blendPose(PC.retreatAir, BASE, smoothstep(0.45, 1.0, t));
      retreatGust = Math.sin(t * Math.PI);
      glintBoost = 0.35;
    } else {
      const t = seg(realT, 3.16, 3.25);
      const cushion = Math.sin(t * Math.PI) * 1.0;
      p = { ...BASE, hipDy: BASE.hipDy + cushion, cloakRot: 2.2 * Math.sin(t * Math.PI) };
      glintBoost = 0.25;
    }

    const ffLocal = p.ffX - (OX + 28 + p.hipDx);
    const bfLocal = p.bfX - (OX + 28 + p.hipDx);
    const clampedFf = (OX + 28 + p.hipDx) + Math.max(-12, Math.min(-7, ffLocal));
    const clampedBf = (OX + 28 + p.hipDx) + Math.max(9, Math.min(13.5, bfLocal));
    if (realT >= 1.24 && realT <= 2.84) {
      p.ffX = clampedFf;
      p.bfX = clampedBf;
    }

    return withDaggerOffhand({
      ...p,
      wave: {
        amp: 1.2 + gust * 1.7 + retreatGust * 1.1,
        phase: wallT * (10.5 + gust * 4.2),
        gustX: retreatGust > 0.05 ? 1.8 * retreatGust : (-0.45 - gust * 2.8),
        gustY: -0.2 - gust * 1.2,
      },
      ribWave: {
        amp: 1.5 + gust * 2.0 + retreatGust * 1.3,
        phase: wallT * (13.0 + gust * 4.8),
        gustX: retreatGust > 0.05 ? 2.0 * retreatGust : (-0.55 - gust * 3.2),
        gustY: -0.25 - gust * 1.4,
      },
      smear, star, glintPhase, glintBoost, flash: 0, shakeX, shakeY,
    }, BASE, isDaggers);
  }

  if (clip === 'pilfer') {
    const realT = u * dur;
    const adaptPilfer = (pose, ground = false) => {
      if (isDaggers) return pose;
      const out = { ...pose, handUpperOff: undefined, handLowerOff: undefined };
      if (isPole && ground) {
        out.bladeDeg = Math.max(out.bladeDeg, -18);
        out.tsubaY = Math.min(out.tsubaY, -5.0);
      } else if (isBow) {
        out.bladeDeg = clamp(out.bladeDeg, -22, 24);
      }
      return out;
    };
    const crouchThrow = adaptPilfer({
      ...BASE,
      hipDx: -2.0, hipDy: 5.8, torsoRot: -16.0, headRot: 8.0,
      ffX: OX + 14.0, ffLift: 0, bfX: OX + 41.0, bfLift: 0,
      cloakRot: -20, ribRot: -26, pauldFarRot: -8, pauldNearRot: 8, pauldDy: 0.6,
      tsubaX: -8.5, tsubaY: 4.5, bladeDeg: -34, handUpperOff: 0,
      offX: 12.5, offY: 1.5, offBladeDeg: -146, handLowerOff: 0,
      farMode: 'far_outer_down', nearMode: 'near_back_down',
    }, true);
    const ambushHover = adaptPilfer({
      ...BASE,
      hipDx: 1.0, hipDy: 3.2, torsoRot: -20.0, headRot: 10.0,
      ffX: OX + 16.0, ffLift: 6.0, bfX: OX + 35.5, bfLift: 4.8,
      cloakRot: 36, ribRot: 44, pauldFarRot: -14, pauldNearRot: 12, pauldDy: 0.4,
      tsubaX: -6.5, tsubaY: -15.5, bladeDeg: 138, handUpperOff: 0,
      offX: 9.5, offY: -12.0, offBladeDeg: 22, handLowerOff: 0,
      farMode: 'high_front', nearMode: 'high_front',
    }, false);
    const diveSlash = adaptPilfer({
      ...BASE,
      hipDx: -7.5, hipDy: 1.6, torsoRot: -24.0, headRot: 12.0,
      ffX: OX + 13.5, ffLift: 4.5, bfX: OX + 38.5, bfLift: 3.0,
      cloakRot: 42, ribRot: 48, pauldFarRot: -18, pauldNearRot: 16, pauldDy: 0.2,
      tsubaX: -16.5, tsubaY: -7.5, bladeDeg: -142, handUpperOff: 0,
      offX: -9.0, offY: -5.5, offBladeDeg: -36, handLowerOff: 0,
      farMode: 'far_outer_down', nearMode: 'high_front',
    }, false);
    const landPoise = adaptPilfer({
      ...BASE,
      hipDx: -1.0, hipDy: 3.6, torsoRot: -7.0, headRot: 3.5,
      ffX: OX + 18.0, ffLift: 0, bfX: OX + 39.5, bfLift: 0,
      cloakRot: -18, ribRot: -24, pauldFarRot: -4, pauldNearRot: 4, pauldDy: 0.4,
      tsubaX: -14.5, tsubaY: -7.5, bladeDeg: 32, handUpperOff: 0,
      offX: 12.5, offY: -0.5, offBladeDeg: -162, handLowerOff: 0,
      farMode: 'far_outer_down', nearMode: 'near_back_down',
    }, true);

    let p = BASE, smear = null, offSmear = null, star = 0, offStar = 0, glintBoost = 0.5, glintPhase = 0.5;
    let gustX = -0.5, gustY = -0.2, amp = 1.6;

    if (realT < 0.25) {
      const k = smoothstep(0.0, 0.16, realT);
      p = blendPose(BASE, crouchThrow, k);
      gustX = -2.2 * k; gustY = -0.9 * k; amp = 2.6;
      glintBoost = 0.9;
    } else if (realT < 0.82) {
      p = crouchThrow;
    } else if (realT < 1.24) {
      const k = smoothstep(0.82, 0.98, realT);
      const bob = Math.sin((realT - 0.82) * 14.0) * 0.9;
      p = blendPose(crouchThrow, ambushHover, k);
      p.hipDy += bob;
      p.cloakRot += Math.sin(realT * 22.0) * 7.5;
      p.ribRot += Math.cos(realT * 24.0) * 8.0;
      gustX = 1.2; gustY = -2.6; amp = 3.6;
      glintBoost = 2.4;
      glintPhase = ((realT - 0.82) / 0.42) % 1;
      star = smoothstep(0.86, 1.04, realT) * 1.15;
      offStar = star * 0.9;
    } else if (realT < 1.56) {
      const k = smoothstep(1.24, 1.38, realT);
      p = blendPose(ambushHover, diveSlash, k);
      gustX = 3.6; gustY = -2.4; amp = 3.8;
      glintBoost = 2.5;
      if (realT >= 1.24 && realT <= 1.40) {
        const st = seg(realT, 1.24, 1.40);
        smear = { startDeg: 138, endDeg: lerp(60, -142, st), thick: lerp(5.5, 2.0, st), intensity: 0.72, sparks: true, seed: 7.7 };
        offSmear = isDaggers
          ? { startDeg: 22, endDeg: lerp(-10, -36, st), thick: lerp(4.5, 1.6, st), intensity: 0.65, sparks: true, seed: 8.3 }
          : null;
      }
    } else if (realT < 2.66) {
      p = landPoise;
    } else {
      const k = smoothstep(2.66, 3.10, realT);
      p = blendPose(landPoise, BASE, k);
      gustX = lerp(-1.8, -0.45, k); gustY = lerp(-0.9, -0.14, k);
      amp = lerp(2.6, 1.55, k);
    }

    return {
      ...p,
      wave: { amp, phase: wallT * 13.5 + phaseShift * TAU, gustX, gustY },
      ribWave: { amp: amp * 1.28, phase: wallT * 16.0 + phaseShift * TAU, gustX: gustX * 1.15, gustY: gustY * 1.15 },
      smear, offSmear, star, offStar,
      glintPhase, glintBoost,
      flash: 0, shakeX: 0, shakeY: 0,
    };
  }

  if (clip === 'pyre_cleave') {
    const PC = POSE_TEMPLATES.pyreCleave;
    const realT = u * dur;
    const lowClamp = (pose) => isPole
      ? { ...pose, bladeDeg: Math.max(pose.bladeDeg, -12), tsubaY: Math.min(pose.tsubaY, -5.2) }
      : pose;
    const prep = lowClamp(PC.prep);
    const charge = lowClamp(PC.chargeHold);
    const mid = lowClamp(PC.sweepMid);
    const end = lowClamp(PC.sweepEnd);
    const hold = lowClamp(PC.followHold);

    let p = BASE, smear = null, fireCharge = null, star = 0, glintBoost = 0.45, glintPhase = 0.5, shakeX = 0, shakeY = 0;
    let gust = 0, retreatGust = 0;

    if (realT < 0.50) {
      // Phase 1: Heavy Side-Sweep Prep (0.00s -> 0.50s)
      const k = smoothstep(0.0, 0.50, realT);
      p = blendPose(BASE, prep, k);
      gust = 0.9 * k;
      glintBoost = 0.6 + 0.5 * k;
      glintPhase = lerp(0.2, 0.72, k);
    } else if (realT < 1.25) {
      // Phase 2: Blade Fire Charge (0.50s -> 1.25s)
      const t = seg(realT, 0.50, 1.25);
      const tremor = t > 0.25 ? Math.sin(realT * 68) * 0.35 * t : 0;
      const baseCharge = blendPose(prep, charge, smoothstep(0.0, 0.35, t));
      p = {
        ...baseCharge,
        tsubaX: baseCharge.tsubaX + tremor,
        cloakRot: baseCharge.cloakRot + Math.sin(t * TAU * 1.5) * 3.2,
      };
      gust = 1.0 + t * 1.25;
      const ignite = t > 0.86 ? Math.sin(((t - 0.86) / 0.14) * Math.PI) : 0;
      fireCharge = { prog: t, ignite, intensity: smoothstep(0.0, 0.15, t) };
      star = ignite * 1.35;
      glintBoost = lerp(1.1, 2.2, t);
      glintPhase = (realT * 2.2) % 1;
    } else if (realT < 1.38) {
      // Phase 3a: Explosive Wide Side Sweep (1.25s -> 1.38s)
      const t = seg(realT, 1.25, 1.38);
      const snap = 1 - Math.pow(1 - t, 3.0);
      p = t < 0.46
        ? blendPose(charge, mid, smoothstep(0, 0.46, t))
        : blendPose(mid, end, smoothstep(0.46, 1.0, snap));
      gust = 2.2;
      const tail = lerp(158, 34, Math.pow(t, 1.25));
      smear = { startDeg: tail, endDeg: p.bladeDeg - 3, thick: lerp(12.5, 6.8, t), intensity: 1.0, sparks: true, seed: 4.1, fire: true };
      fireCharge = { prog: 1.0, ignite: 0.75 * (1 - t), intensity: 1.0 };
      glintBoost = 2.2;
      glintPhase = lerp(0.15, 0.99, t);
      shakeX = Math.sin(u * 680) * 1.6 * (1 - t);
      shakeY = Math.cos(u * 620) * 0.9 * (1 - t);
    } else if (realT < 1.60) {
      // Phase 3b: Hit-stop punch & blazing follow-through (1.38s -> 1.60s)
      const t = seg(realT, 1.38, 1.60);
      p = blendPose(end, hold, smoothstep(0, 1, t));
      gust = 1.45 * (1 - t * 0.4);
      if (t < 0.65) {
        const ft = t / 0.65;
        smear = { startDeg: lerp(34, -4, ft), endDeg: end.bladeDeg - 3, thick: lerp(6.4, 2.0, ft), intensity: 0.80 * (1 - ft), sparks: false, seed: 4.4, fire: true };
      }
      fireCharge = { prog: 0.85, ignite: 0, intensity: 1.0 - t * 0.35 };
      glintBoost = lerp(1.6, 0.85, t);
      shakeX = Math.sin(u * 780) * 0.9 * (1 - t);
      shakeY = Math.cos(u * 720) * 0.45 * (1 - t);
    } else if (realT < 2.10) {
      // Phase 4a: Follow-through hold trailing fading embers (1.60s -> 2.10s)
      const t = seg(realT, 1.60, 2.10);
      p = { ...hold, cloakRot: hold.cloakRot + Math.sin(t * Math.PI) * 3.0 };
      gust = 0.85 * (1 - smoothstep(0, 0.7, t));
      fireCharge = t < 0.85 ? { prog: 0.45 * (1 - t), ignite: 0, intensity: 0.65 * (1 - t / 0.85) } : null;
      glintBoost = lerp(0.85, 0.38, t);
    } else if (realT < 2.52) {
      // Phase 4b: Smooth recovery step-back (2.10s -> 2.52s)
      const t = seg(realT, 2.10, 2.52);
      p = t < 0.45
        ? blendPose(hold, PC.retreatAir, smoothstep(0, 0.45, t))
        : blendPose(PC.retreatAir, BASE, smoothstep(0.45, 1.0, t));
      retreatGust = Math.sin(t * Math.PI);
      glintBoost = 0.35;
    } else {
      // Phase 4c: Landing cushion (2.52s -> 2.65s)
      const t = seg(realT, 2.52, 2.65);
      const cushion = Math.sin(t * Math.PI) * 1.1;
      p = { ...BASE, hipDy: BASE.hipDy + cushion, cloakRot: 2.4 * Math.sin(t * Math.PI) };
      glintBoost = 0.25;
    }

    return withDaggerOffhand({
      ...p,
      wave: {
        amp: 1.2 + gust * 1.7 + retreatGust * 1.1,
        phase: wallT * (10.5 + gust * 4.2),
        gustX: retreatGust > 0.05 ? 1.5 * retreatGust : (-0.35 - gust * 2.5),
        gustY: -0.15 - gust * 1.1,
      },
      ribWave: {
        amp: 1.5 + gust * 2.0 + retreatGust * 1.3,
        phase: wallT * (13.0 + gust * 4.8),
        gustX: retreatGust > 0.05 ? 1.8 * retreatGust : (-0.45 - gust * 3.0),
        gustY: -0.2 - gust * 1.3,
      },
      smear, fireCharge, star, glintPhase, glintBoost, flash: 0, shakeX, shakeY,
    }, BASE, isDaggers);
  }

  if (clip === 'windbreaker') {
    const WB = POSE_TEMPLATES.windbreaker;
    const realT = u * dur;
    let p = BASE, arrowFx = null, bowDraw = 0, bowNocked = false, bowTwang = 0;
    let star = 0, castMotes = false, glintBoost = 0.40, glintPhase = 0.5, shakeX = 0, shakeY = 0;
    let gust = 0, updraft = 0;

    if (realT < 0.24) {
      // 1. Bow Prep & Countermovement Crouch (0.00s -> 0.24s)
      if (realT < 0.08) {
        const k = smoothstep(0.0, 0.08, realT);
        p = blendPose(BASE, WB.prepRaise, k);
        gust = 0.35 * k;
      } else {
        const k = smoothstep(0.08, 0.24, realT);
        p = blendPose(WB.prepRaise, WB.crouch, k);
        gust = lerp(0.35, 0.65, k);
      }
      bowNocked = realT >= 0.14;
      bowDraw = bowNocked ? lerp(0.08, 0.25, seg(realT, 0.14, 0.24)) : 0;
      glintBoost = lerp(0.35, 0.70, seg(realT, 0.0, 0.24));
    } else if (realT < 0.50) {
      // 2. Explosive Jump Ascent (0.24s -> 0.50s)
      const t = seg(realT, 0.24, 0.50);
      const k = smoothstep(0.0, 0.82, t);
      p = blendPose(WB.crouch, WB.airDraw, k);
      p = {
        ...p,
        cloakRot: lerp(-18, -24, t),
      };
      bowNocked = true;
      bowDraw = lerp(0.25, 1.0, smoothstep(0.0, 0.90, t));
      gust = lerp(0.9, 1.8, t);
      updraft = smoothstep(0.0, 0.4, t);
      glintBoost = lerp(0.75, 1.45, t);
      glintPhase = lerp(0.2, 0.85, t);
    } else if (realT < 0.72) {
      // 3. Mid-Air Shot 1 (Release at 0.56s)
      if (realT < 0.56) {
        const t = seg(realT, 0.50, 0.56);
        p = { ...WB.airDraw, hipDy: WB.airDraw.hipDy - 0.2 * Math.sin(t * Math.PI), cloakRot: -24 };
        bowDraw = 1.0;
        bowNocked = true;
        star = 0.55 * Math.sin(t * Math.PI);
        glintBoost = 1.55;
        glintPhase = lerp(0.85, 0.99, t);
        gust = 1.8;
        updraft = 0.9;
      } else {
        const t = seg(realT, 0.56, 0.72);
        const snap = 1 - Math.pow(1 - clamp(t / 0.45), 3);
        p = blendPose(WB.airDraw, WB.airLoose1, snap);
        bowDraw = 0;
        bowNocked = false;
        bowTwang = lerp(1.0, 0.10, t);
        if (realT <= 0.68) {
          const ft = seg(realT, 0.56, 0.68);
          arrowFx = { intensity: lerp(1.05, 0.25, ft), prog: ft };
        }
        shakeX = Math.sin(u * 420) * 0.85 * (1 - t);
        gust = lerp(2.1, 1.4, t);
        updraft = 0.6 * (1 - t);
        glintBoost = lerp(1.6, 0.85, t);
      }
    } else if (realT < 1.04) {
      // 4. Mid-Air Rapid Nock & Shot 2 (Release at 0.88s)
      if (realT < 0.88) {
        const t = seg(realT, 0.72, 0.88);
        p = blendPose(WB.airLoose1, WB.airDraw2, smoothstep(0.0, 0.85, t));
        bowNocked = realT >= 0.76;
        bowDraw = bowNocked ? lerp(0.15, 1.0, seg(realT, 0.76, 0.88)) : 0;
        bowTwang = realT < 0.76 ? 0.10 * (1 - seg(realT, 0.72, 0.76)) : 0;
        star = realT > 0.82 ? 0.65 * Math.sin(seg(realT, 0.82, 0.88) * Math.PI) : 0;
        gust = lerp(1.4, 1.9, t);
        updraft = 0.45;
        glintBoost = lerp(0.85, 1.65, t);
        glintPhase = lerp(0.25, 0.96, t);
      } else {
        const t = seg(realT, 0.88, 1.04);
        const snap = 1 - Math.pow(1 - clamp(t / 0.45), 3);
        p = blendPose(WB.airDraw2, WB.airLoose2, snap);
        bowDraw = 0;
        bowNocked = false;
        bowTwang = lerp(1.0, 0.15, t);
        if (realT <= 1.00) {
          const ft = seg(realT, 0.88, 1.00);
          arrowFx = { intensity: lerp(1.12, 0.25, ft), prog: ft };
        }
        shakeX = Math.sin(u * 460) * 1.05 * (1 - t);
        gust = lerp(2.2, 1.4, t);
        updraft = 0.35 * (1 - t);
        glintBoost = lerp(1.75, 0.9, t);
      }
    } else if (realT < 1.32) {
      // 5. Descent & Grounded Landing Cushion (1.04s -> 1.32s)
      if (realT < 1.24) {
        const t = seg(realT, 1.04, 1.24);
        p = t < 0.65
          ? blendPose(WB.airLoose2, WB.descendBrace, smoothstep(0, 0.65, t))
          : blendPose(WB.descendBrace, WB.landSquash, smoothstep(0.65, 1.0, t));
        bowTwang = Math.max(0, 0.15 * (1 - t / 0.4));
        gust = lerp(1.4, 0.8, t);
        glintBoost = lerp(0.85, 0.45, t);
      } else {
        const t = seg(realT, 1.24, 1.32);
        const squashCurve = Math.sin(t * Math.PI) * 0.4;
        p = { ...WB.landSquash, hipDy: WB.landSquash.hipDy + squashCurve, ffLift: 0, bfLift: 0 };
        gust = 0.95;
        glintBoost = 0.55;
      }
    } else if (realT < 1.98) {
      // 6. Grounded Power Charge (1.32s -> 1.98s)
      const t = seg(realT, 1.32, 1.98);
      const baseP = blendPose(WB.landSquash, WB.powerCharge, smoothstep(0.0, 0.28, t));
      const tremor = t > 0.18 ? Math.sin(realT * 72) * 0.32 * t : 0;
      p = {
        ...baseP,
        ffLift: 0,
        bfLift: 0,
        tsubaX: baseP.tsubaX + tremor,
        nearHandPos: [baseP.nearHandPos[0] + tremor, baseP.nearHandPos[1]],
        cloakRot: baseP.cloakRot + Math.sin(t * TAU * 2.0) * 2.5,
      };
      bowNocked = true;
      bowDraw = lerp(0.55, 1.15, smoothstep(0.0, 0.88, t));
      castMotes = t > 0.28;
      gust = lerp(1.0, 2.45, t);
      const peak = realT >= 1.84 ? Math.sin(seg(realT, 1.84, 1.98) * Math.PI) : 0;
      star = peak * 1.45;
      glintBoost = lerp(1.0, 2.45, t);
      glintPhase = (realT * 2.5) % 1;
    } else if (realT < 2.22) {
      // 7. Shot 3: Charged Windbreaker Release (1.98s -> 2.22s)
      const t = seg(realT, 1.98, 2.22);
      const snap = 1 - Math.pow(1 - clamp(t / 0.35), 3);
      p = blendPose(WB.powerCharge, WB.powerLoose, snap);
      p = { ...p, ffLift: 0, bfLift: 0 };
      bowDraw = 0;
      bowNocked = false;
      bowTwang = lerp(1.25, 0.10, t);
      if (realT <= 2.14) {
        const ft = seg(realT, 1.98, 2.14);
        arrowFx = { intensity: 1.35 * (1 - ft * 0.52), prog: ft };
      }
      shakeX = Math.sin(u * 540) * 1.5 * (1 - t);
      shakeY = Math.cos(u * 480) * 0.8 * (1 - t);
      gust = lerp(2.55, 1.3, t);
      glintBoost = lerp(2.2, 0.95, t);
    } else if (realT < 2.42) {
      // 8a. Poised Follow-Through Hold (2.22s -> 2.42s)
      const t = seg(realT, 2.22, 2.42);
      p = blendPose(WB.powerLoose, WB.follow, smoothstep(0.0, 0.75, t));
      p = { ...p, ffLift: 0, bfLift: 0 };
      bowTwang = Math.max(0, 0.10 * (1 - t * 2));
      gust = lerp(1.2, 0.35, t);
      glintBoost = lerp(0.95, 0.40, t);
    } else {
      // 8b. Smooth Return to Guard (2.42s -> 2.70s)
      const t = seg(realT, 2.42, 2.70);
      p = blendPose(WB.follow, BASE, smoothstep(0.0, 1.0, t));
      p = { ...p, ffLift: 0, bfLift: 0 };
      gust = lerp(0.35, 0.0, t);
      glintBoost = lerp(0.40, 0.25, t);
    }

    return withDaggerOffhand({
      ...p,
      bowDraw, bowNocked, bowTwang, arrowFx, star, castMotes,
      wave: {
        amp: 1.3 + gust * 1.65,
        phase: wallT * (11.0 + gust * 4.0),
        gustX: -0.4 - gust * 2.4,
        gustY: -0.15 - gust * 0.95 - updraft * 1.25,
      },
      ribWave: {
        amp: 1.6 + gust * 1.95,
        phase: wallT * (13.5 + gust * 4.5),
        gustX: -0.5 - gust * 2.8,
        gustY: -0.2 - gust * 1.15 - updraft * 1.45,
      },
      glintPhase, glintBoost, flash: 0, shakeX, shakeY,
    }, BASE, isDaggers);
  }

  if (clip === 'attack') {
    if (isDaggers) {
      const D = POSE_TEMPLATES.daggers;
      let p = BASE, smear = null, offSmear = null, star = 0, offStar = 0, glintBoost = 0.45, glintPhase = 0.5, shakeX = 0, shakeY = 0;
      if (u < 0.16) {
        const t = smoothstep(0, 0.16, u);
        p = blendPose(BASE, D.coil, t);
        star = t > 0.60 ? Math.sin(seg(t, 0.60, 1.0) * Math.PI) * 0.95 : 0;
        glintBoost = lerp(0.4, 1.25, t);
        glintPhase = lerp(0.2, 0.85, t);
      } else if (u < 0.34) {
        const t = seg(u, 0.16, 0.34);
        const snap = 1 - Math.pow(1 - t, 3);
        p = blendPose(D.coil, D.slash1, snap);
        smear = { startDeg: lerp(112, 32, Math.pow(t, 1.3)), endDeg: p.bladeDeg - 3, thick: lerp(8.0, 4.2, t), intensity: lerp(1.0, 0.80, t), sparks: true, seed: 1.2 };
        shakeX = Math.sin(u * 420) * 1.0 * (1 - t);
        shakeY = Math.cos(u * 380) * 0.5 * (1 - t);
        glintBoost = 1.65; glintPhase = lerp(0.15, 0.95, t);
      } else if (u < 0.44) {
        const t = seg(u, 0.34, 0.44);
        p = blendPose(D.slash1, D.cock2, smoothstep(0, 1, t));
        if (t < 0.35) {
          const ft = t / 0.35;
          smear = { startDeg: lerp(32, -4, ft), endDeg: D.slash1.bladeDeg - 3, thick: lerp(4.0, 1.6, ft), intensity: 0.58 * (1 - ft), sparks: false, seed: 1.6 };
        }
        offStar = Math.sin(t * Math.PI) * 1.05;
        glintBoost = 1.35; glintPhase = 0.92;
      } else if (u < 0.62) {
        const t = seg(u, 0.44, 0.62);
        const snap = 1 - Math.pow(1 - t, 3.1);
        p = blendPose(D.cock2, D.slash2, snap);
        offSmear = { startDeg: lerp(136, 26, Math.pow(t, 1.3)), endDeg: p.offBladeDeg - 3, thick: lerp(8.4, 4.4, t), intensity: lerp(1.0, 0.84, t), sparks: true, seed: 2.3 };
        shakeX = Math.sin(u * 480) * 1.3 * (1 - t);
        shakeY = Math.cos(u * 440) * 0.65 * (1 - t);
        glintBoost = 1.80; glintPhase = lerp(0.15, 0.98, t);
      } else if (u < 0.79) {
        const t = seg(u, 0.62, 0.79);
        const dip = Math.sin(seg(t, 0.35, 1.0) * Math.PI);
        p = blendPose(D.slash2, D.zanshin, smoothstep(0, 0.60, t));
        p = { ...p, hipDy: (p.hipDy ?? 0) + dip * 0.45, offBladeDeg: (p.offBladeDeg ?? -30) - dip * 4.5 };
        if (t < 0.35) {
          const ft = t / 0.35;
          offSmear = { startDeg: lerp(26, -8, ft), endDeg: D.slash2.offBladeDeg - 3, thick: lerp(4.2, 1.8, ft), intensity: 0.62 * (1 - ft), sparks: false, seed: 2.7 };
        }
        glintBoost = lerp(1.0, 0.45, t);
      } else if (u < 0.91) {
        p = blendPose(D.zanshin, D.back, smoothstep(0.79, 0.91, u));
        glintBoost = 0.35;
      } else {
        const t = seg(u, 0.91, 1.0);
        p = blendPose(D.back, BASE, smoothstep(0, 1, t));
        p.hipDy = (p.hipDy ?? 0) + Math.sin(t * Math.PI) * 0.55;
        glintBoost = 0.25 * (1 - t);
      }
      const gust = u >= 0.16 && u <= 0.68 ? Math.sin(seg(u, 0.16, 0.68) * Math.PI) : 0;
      return {
        ...p,
        wave: { amp: 1.3 + gust * 1.75, phase: wallT * 12.2, gustX: -0.4 - gust * 2.4, gustY: -0.18 - gust * 0.95 },
        ribWave: { amp: 1.65 + gust * 2.05, phase: wallT * 15.0, gustX: -0.5 - gust * 2.9, gustY: -0.22 - gust * 1.15 },
        smear, offSmear, star, offStar, glintPhase, glintBoost, flash: 0, shakeX, shakeY,
      };
    }
    if (isBow) {
      // 5-beat kinetic archery sequence: Nock -> Full Draw -> Anchor Tension -> Snap Release -> Follow-Through Dip -> Grounded Settle
      const B = POSE_TEMPLATES.bow;
      let p, shakeX = 0, shakeY = 0, arrowFx = null, star = 0, castMotes = false, bowDraw = 0, bowNocked = false, bowTwang = 0;
      let glintBoost = 0.35, glintPhase = 0.5;
      if (u < 0.18) {
        const t = smoothstep(0, 0.18, u);
        p = blendPose(BASE, B.ready, t);
        bowDraw = t * 0.55;
        bowNocked = u > 0.06;
        glintBoost = lerp(0.3, 0.65, t);
      } else if (u < 0.34) {
        const t = seg(u, 0.18, 0.34);
        p = blendPose(B.ready, B.draw, smoothstep(0, 1, t));
        bowDraw = lerp(0.55, 1.0, t);
        bowNocked = true;
        castMotes = t > 0.3;
        glintBoost = lerp(0.65, 1.35, t);
        glintPhase = lerp(0.25, 0.85, t);
      } else if (u < 0.45) {
        const t = seg(u, 0.34, 0.45);
        const pull = Math.sin(t * Math.PI);
        p = {
          ...B.draw,
          hipDx: B.draw.hipDx + t * 0.4,
          torsoRot: B.draw.torsoRot + t * 0.9,
          nearHandPos: [B.draw.nearHandPos[0] + t * 0.5, B.draw.nearHandPos[1]],
        };
        bowDraw = 1.0;
        bowNocked = true;
        castMotes = true;
        star = 0.45 + 0.55 * pull;
        glintBoost = 1.55;
        glintPhase = 0.92;
      } else if (u < 0.55) {
        const t = seg(u, 0.45, 0.55), snap = 1 - Math.pow(1 - t, 3);
        p = blendPose(B.draw, B.loose, snap);
        bowDraw = 0;
        bowNocked = false;
        bowTwang = 1.0 - t * 0.32;
        shakeX = Math.sin(u * 400) * 1.05 * (1 - t);
        shakeY = Math.cos(u * 360) * 0.45 * (1 - t);
        arrowFx = { intensity: lerp(1.0, 0.92, t), prog: t * 0.48 };
        glintBoost = 1.65;
      } else if (u < 0.77) {
        const t = seg(u, 0.55, 0.77);
        const dip = Math.sin(seg(t, 0.25, 0.9) * Math.PI);
        p = blendPose(B.loose, B.follow, smoothstep(0, 0.65, t));
        p = { ...p, tsubaY: p.tsubaY + dip * 0.85, hipDy: p.hipDy + dip * 0.4 };
        bowTwang = Math.max(0, 0.68 * (1 - t / 0.65));
        if (t < 0.78) arrowFx = { intensity: 0.90 * (1 - t / 0.78), prog: 0.48 + (t / 0.78) * 0.52 };
        glintBoost = lerp(1.05, 0.35, t);
      } else {
        const t = seg(u, 0.77, 1.0);
        p = blendPose(B.follow, BASE, smoothstep(0, 1, t));
        p.hipDy = (p.hipDy ?? 0) + Math.sin(t * Math.PI) * 0.55;
        glintBoost = 0.25 * (1 - t);
      }
      const gust = u >= 0.42 && u <= 0.74 ? Math.sin(seg(u, 0.42, 0.74) * Math.PI) : 0;
      return {
        ...p,
        bowDraw, bowNocked, bowTwang, arrowFx, star, castMotes,
        wave: { amp: 1.25 + gust * 1.75, phase: wallT * 11.5, gustX: -0.35 - gust * 2.4, gustY: -0.15 - gust * 0.9 },
        ribWave: { amp: 1.60 + gust * 2.05, phase: wallT * 14.5, gustX: -0.45 - gust * 2.9, gustY: -0.2 - gust * 1.1 },
        glintPhase, glintBoost, flash: 0, shakeX, shakeY,
      };
    }

    if (weaponKind === 'halberd') {
      // 5-beat dragoon polearm choreography: Coil -> Lift/Apex Tension Hold -> Explosive Thrust & Cleave -> Recoil Dip -> Grounded Step-Back
      const H = POSE_TEMPLATES.halberd;
      let p, shakeX = 0, shakeY = 0, thrustFx = null, smear = null, star = 0, glintBoost = 0.35, glintPhase = 0.5;
      if (u < 0.16) {
        p = blendPose(POSE_TEMPLATES.poleGuard, H.coil, smoothstep(0, 0.16, u));
        glintBoost = 0.55;
      } else if (u < 0.35) {
        const t = seg(u, 0.16, 0.35);
        p = blendPose(H.coil, H.lift, smoothstep(0, 1, t));
        glintBoost = lerp(0.65, 1.25, t);
        glintPhase = seg(u, 0.16, 0.35);
      } else if (u < 0.45) {
        const t = seg(u, 0.35, 0.45);
        p = {
          ...H.lift,
          hipDx: H.lift.hipDx + t * 0.6,
          torsoRot: H.lift.torsoRot + t * 1.1,
          bladeDeg: H.lift.bladeDeg + t * 2.5,
          cloakRot: H.lift.cloakRot + t * 3.0,
          ribRot: H.lift.ribRot + t * 4.0,
        };
        star = Math.sin(t * Math.PI);
        glintBoost = 1.55;
        glintPhase = 0.92;
      } else if (u < 0.54) {
        const t = seg(u, 0.45, 0.54), snap = 1 - Math.pow(1 - t, 3);
        p = blendPose(H.thrust, H.extend, snap);
        shakeX = Math.sin(u * 410) * 1.25 * (1 - t);
        shakeY = Math.cos(u * 450) * 0.65 * (1 - t);
        thrustFx = { intensity: lerp(1.0, 0.90, t), prog: t * 0.55 };
        smear = { startDeg: lerp(38, 12, t), endDeg: p.bladeDeg - 1.5, thick: lerp(8.5, 4.2, t), intensity: lerp(0.86, 0.55, t), sparks: true, seed: t + 0.4 };
        glintBoost = 1.70;
        glintPhase = lerp(0.15, 0.98, t);
      } else if (u < 0.72) {
        const t = seg(u, 0.54, 0.72);
        p = t < 0.5
          ? blendPose(H.extend, H.recoil, smoothstep(0, 0.5, t))
          : blendPose(H.recoil, H.extend, smoothstep(0.5, 1.0, t) * 0.65);
        if (t < 0.65) thrustFx = { intensity: 0.85 * (1 - t / 0.65), prog: 0.55 + (t / 0.65) * 0.45 };
        glintBoost = lerp(1.05, 0.40, t);
      } else if (u < 0.88) {
        p = blendPose(H.extend, H.back, smoothstep(0.72, 0.88, u));
        glintBoost = 0.30;
      } else {
        const t = seg(u, 0.88, 1.0);
        p = blendPose(H.back, POSE_TEMPLATES.poleGuard, smoothstep(0, 1, t));
        p.hipDy = (p.hipDy ?? 0) + Math.sin(t * Math.PI) * 0.60;
        glintBoost = 0.15 * (1 - t);
      }
      const gust = u >= 0.44 && u <= 0.70 ? Math.sin(seg(u, 0.44, 0.70) * Math.PI) : 0;
      return {
        ...p,
        wave: { amp: 1.25 + gust * 1.85, phase: wallT * 12.0, gustX: -0.35 - gust * 2.55, gustY: -0.15 - gust * 1.0 },
        ribWave: { amp: 1.65 + gust * 2.15, phase: wallT * 15.0, gustX: -0.45 - gust * 3.1, gustY: -0.2 - gust * 1.2 },
        thrustFx, smear, star, glintPhase, glintBoost, flash: 0, shakeX, shakeY,
      };
    }

    if (weaponKind === 'arcane_staff') {
      // 5-beat arcane flourish & pulse strike: Gather -> Raise Aloft + Orb Charge -> Snap Pulse Release -> Wrist Recoil -> Grounded Settle
      const A = POSE_TEMPLATES.arcaneStaff;
      let p, shakeX = 0, shakeY = 0, boltFx = null, smear = null, star = 0, castMotes = false, glintBoost = 0.4, glintPhase = 0.85;
      if (u < 0.16) {
        p = blendPose(BASE, A.charge, smoothstep(0, 0.16, u));
        castMotes = u > 0.08;
        glintBoost = 0.85;
      } else if (u < 0.34) {
        const t = seg(u, 0.16, 0.34);
        p = blendPose(A.charge, A.channel, smoothstep(0, 1, t));
        castMotes = true;
        star = 0.35 + 0.45 * t;
        glintBoost = lerp(0.95, 1.45, t);
      } else if (u < 0.44) {
        const t = seg(u, 0.34, 0.44);
        p = { ...A.channel, hipDy: A.channel.hipDy - Math.sin(t * Math.PI) * 0.55, bladeDeg: A.channel.bladeDeg + Math.sin(t * Math.PI) * 4.5 };
        star = 0.65 + 0.35 * Math.sin(t * Math.PI);
        castMotes = true;
        glintBoost = 1.65;
      } else if (u < 0.55) {
        const t = seg(u, 0.44, 0.55), snap = 1 - Math.pow(1 - t, 3);
        p = blendPose(A.channel, A.fire, snap);
        if (t > 0.18) {
          const pt = seg(t, 0.18, 1.0);
          boltFx = { intensity: lerp(1.0, 0.92, pt), prog: pt * 0.48 };
          shakeX = Math.sin(u * 380) * 0.95 * (1 - pt);
          shakeY = Math.cos(u * 340) * 0.45 * (1 - pt);
        }
        smear = { startDeg: lerp(78, 32, t), endDeg: p.bladeDeg, thick: lerp(6.8, 3.0, t), intensity: lerp(0.75, 0.45, t), sparks: true, seed: t + 1.1 };
        glintBoost = 1.70;
      } else if (u < 0.74) {
        const t = seg(u, 0.55, 0.74);
        p = t < 0.45
          ? blendPose(A.fire, A.recoil, smoothstep(0, 0.45, t))
          : blendPose(A.recoil, A.settle, smoothstep(0.45, 1.0, t));
        if (t < 0.76) boltFx = { intensity: 0.88 * (1 - t / 0.76), prog: 0.48 + (t / 0.76) * 0.52 };
        glintBoost = lerp(1.15, 0.40, t);
      } else {
        const t = seg(u, 0.74, 1.0);
        p = blendPose(A.settle, BASE, smoothstep(0, 1, t));
        p.hipDy = (p.hipDy ?? 0) + Math.sin(t * Math.PI) * 0.5;
        glintBoost = 0.25 * (1 - t);
      }
      const gust = u >= 0.25 && u <= 0.68 ? Math.sin(seg(u, 0.25, 0.68) * Math.PI) : 0;
      return {
        ...p,
        wave: { amp: 1.2 + gust * 1.65, phase: wallT * 11.5, gustX: -0.4 - gust * 2.0, gustY: -0.2 - gust * 1.0 },
        ribWave: { amp: 1.5 + gust * 1.95, phase: wallT * 14.0, gustX: -0.5 - gust * 2.3, gustY: -0.25 - gust * 1.1 },
        boltFx, smear, star, castMotes, glintPhase, glintBoost, flash: 0, shakeX, shakeY,
      };
    }

    if (weaponKind === 'lunar_staff') {
      // 5-beat lunar staff flourish & radiant wave strike: Gather -> Raise Aloft -> Luminous Hold -> Wave Pulse -> Serene Recovery
      const L = POSE_TEMPLATES.lunarStaff;
      let p, shakeX = 0, shakeY = 0, lunarFx = null, smear = null, star = 0, castMotes = false, glintBoost = 0.45, glintPhase = 0.9;
      if (u < 0.17) {
        p = blendPose(BASE, L.raise, smoothstep(0, 0.17, u));
        castMotes = u > 0.08;
        glintBoost = 0.88;
      } else if (u < 0.35) {
        const t = seg(u, 0.17, 0.35);
        p = blendPose(L.raise, L.channel, smoothstep(0, 1, t));
        castMotes = true;
        star = 0.35 + 0.45 * t;
        glintBoost = lerp(0.95, 1.45, t);
      } else if (u < 0.45) {
        const t = seg(u, 0.35, 0.45);
        p = { ...L.channel, hipDy: L.channel.hipDy - Math.sin(t * Math.PI) * 0.6, bladeDeg: L.channel.bladeDeg + Math.sin(t * Math.PI) * 4 };
        star = 0.62 + 0.38 * Math.sin(t * Math.PI);
        castMotes = true;
        glintBoost = 1.60;
      } else if (u < 0.57) {
        const t = seg(u, 0.45, 0.57), snap = 1 - Math.pow(1 - t, 3);
        p = blendPose(L.channel, L.pulse, snap);
        if (t > 0.18) {
          const pt = seg(t, 0.18, 1.0);
          lunarFx = { intensity: lerp(1.0, 0.92, pt), prog: pt * 0.46 };
          shakeX = Math.sin(u * 350) * 0.75 * (1 - pt);
        }
        smear = { startDeg: lerp(88, 38, t), endDeg: p.bladeDeg, thick: lerp(6.4, 2.8, t), intensity: lerp(0.70, 0.40, t), sparks: true, seed: t + 2.2 };
        glintBoost = 1.65;
      } else if (u < 0.77) {
        const t = seg(u, 0.57, 0.77);
        p = t < 0.42
          ? blendPose(L.pulse, L.recoil, smoothstep(0, 0.42, t))
          : blendPose(L.recoil, L.serene, smoothstep(0.42, 1.0, t));
        if (t < 0.80) lunarFx = { intensity: 0.90 * (1 - t / 0.80), prog: 0.46 + (t / 0.80) * 0.54 };
        glintBoost = lerp(1.1, 0.45, t);
      } else {
        const t = seg(u, 0.77, 1.0);
        p = blendPose(L.serene, BASE, smoothstep(0, 1, t));
        p.hipDy = (p.hipDy ?? 0) + Math.sin(t * Math.PI) * 0.45;
        glintBoost = 0.25 * (1 - t);
      }
      const gust = u >= 0.28 && u <= 0.70 ? Math.sin(seg(u, 0.28, 0.70) * Math.PI) : 0;
      return {
        ...p,
        wave: { amp: 1.2 + gust * 1.45, phase: wallT * 10.5, gustX: -0.35 - gust * 1.7, gustY: -0.2 - gust * 0.95 },
        ribWave: { amp: 1.5 + gust * 1.65, phase: wallT * 13.0, gustX: -0.4 - gust * 2.0, gustY: -0.2 - gust * 1.05 },
        lunarFx, smear, star, castMotes, glintPhase, glintBoost, flash: 0, shakeX, shakeY,
      };
    }

    // SWORD OVERHEAD FLASH CUT (5-beat kinetic arc: Coil -> Lift/Apex -> Explosive Lunge -> Follow-Through Dip -> Zanshin Recovery)
    let p, shakeX = 0, shakeY = 0, smear = null, star = 0, glintBoost = 0.35, glintPhase = 0.5;
    if (u < 0.13) p = blendPose(SW.guard, SW.coil, smoothstep(0, 0.13, u));
    else if (u < 0.25) { p = blendPose(SW.coil, SW.lift, smoothstep(0.13, 0.25, u)); glintBoost = 0.78; glintPhase = seg(u, 0.13, 0.25); }
    else if (u < 0.36) { p = blendPose(SW.lift, SW.high, smoothstep(0.25, 0.36, u)); glintBoost = 1.15; glintPhase = 0.85; }
    else if (u < 0.46) {
      const t = seg(u, 0.36, 0.46);
      const breath = Math.sin(t * Math.PI);
      p = { ...SW.high, hipDx: SW.high.hipDx + t * 0.6, hipDy: SW.high.hipDy + t * 0.2, torsoRot: SW.high.torsoRot + t * 1.1, bladeDeg: SW.high.bladeDeg + t * 3.2, cloakRot: SW.high.cloakRot + t * 2.8, ribRot: SW.high.ribRot + t * 3.6 };
      star = breath; glintBoost = 1.48; glintPhase = 0.92;
    } else if (u < 0.52) {
      const t = seg(u, 0.46, 0.52), snap = 1 - Math.pow(1 - t, 3);
      p = blendPose(SW.flash, SW.impact, snap);
      shakeX = Math.sin(u * 380) * 1.15 * (1 - t); shakeY = Math.cos(u * 440) * 0.65 * (1 - t);
      smear = { startDeg: lerp(142, 64, t), endDeg: p.bladeDeg - 1.5, thick: lerp(12.5, 8.2, t), intensity: lerp(1.0, 0.86, t), sparks: true, seed: t };
      glintBoost = 1.68; glintPhase = lerp(0.1, 0.95, t);
    } else if (u < 0.62) {
      const t = seg(u, 0.52, 0.62);
      p = blendPose(SW.impact, SW.hold, smoothstep(0, 1, t));
      if (t < 0.58) {
        const ft = t / 0.58;
        smear = { startDeg: lerp(54, -4, ft), endDeg: p.bladeDeg - 1.5, thick: lerp(7.2, 2.4, ft), intensity: 0.66 * (1 - ft), sparks: t < 0.28, seed: 1 + t };
      }
      glintBoost = lerp(1.05, 0.46, t);
    } else if (u < 0.72) {
      const t = seg(u, 0.62, 0.72);
      p = blendPose(SW.hold, SW.recoil, smoothstep(0, 1, t));
      glintBoost = lerp(0.45, 0.35, t);
    } else if (u < 0.81) {
      const t = seg(u, 0.72, 0.81);
      p = blendPose(SW.recoil, SW.hold, smoothstep(0, 1, t) * 0.65);
      glintBoost = 0.32;
    } else if (u < 0.91) {
      p = blendPose(SW.hold, SW.back, smoothstep(0.81, 0.91, u));
      glintBoost = 0.25;
    } else {
      const t = seg(u, 0.91, 1.0);
      p = blendPose(SW.back, SW.guard, smoothstep(0, 1, t));
      const settle = Math.sin(t * Math.PI) * 0.65;
      p.hipDy = (p.hipDy ?? 0) + settle;
      glintBoost = 0.15 * (1 - t);
    }
    const gust = u >= 0.45 && u <= 0.68 ? Math.sin(seg(u, 0.45, 0.68) * Math.PI) : 0;
    return {
      ...p,
      wave: { amp: 1.25 + gust * 1.65, phase: wallT * 11.8, gustX: -0.35 - gust * 2.3, gustY: -0.15 - gust * 0.95 },
      ribWave: { amp: 1.60 + gust * 1.95, phase: wallT * 14.8, gustX: -0.45 - gust * 2.8, gustY: -0.2 - gust * 1.2 },
      smear, star, glintPhase, glintBoost, flash: 0, shakeX, shakeY,
    };
  }

  if (clip === 'comet_shower') {
    const CS = POSE_TEMPLATES.cometShower;
    const realT = clamp(u * 2.55, 0, 2.55);
    let p;
    let gust = 0;
    let star = 0;
    let castMotes = false;
    let glintPhase = -1;
    let glintBoost = 0.6;
    let shakeX = 0;
    let shakeY = 0;

    if (realT < 0.45) {
      // 0.00–0.45s: Plant stance, raise staff/weapon skyward, cloak/ribbons billow upward
      const t = seg(realT, 0.00, 0.45);
      p = t < 0.42
        ? blendPose(BASE, CS.plant, smoothstep(0, 0.42, t))
        : blendPose(CS.plant, CS.channel, smoothstep(0.42, 1.0, t));
      gust = lerp(0.3, 1.35, smoothstep(0.1, 1.0, t));
      star = smoothstep(0.35, 1.0, t) * 0.75;
      castMotes = t > 0.35;
      glintPhase = (realT * 1.4) % 1;
      glintBoost = lerp(0.5, 1.35, t);
    } else if (realT < 0.80) {
      // 0.45–0.80s: Dramatic channeling hold as the celestial rift opens overhead
      const t = seg(realT, 0.45, 0.80);
      const breath = Math.sin(t * Math.PI);
      p = {
        ...CS.channel,
        hipDy: CS.channel.hipDy - breath * 0.35,
        torsoRot: CS.channel.torsoRot + breath * 1.2,
        cloakRot: CS.channel.cloakRot - breath * 4.0,
        ribRot: CS.channel.ribRot - breath * 5.5,
        tsubaY: CS.channel.tsubaY - breath * 0.8,
      };
      gust = 1.4 + breath * 0.45;
      star = 0.75 + 0.35 * breath;
      castMotes = true;
      glintPhase = (realT * 2.1) % 1;
      glintBoost = 1.65;
      shakeX = Math.sin(u * 460) * 0.35 * t;
      shakeY = Math.cos(u * 410) * 0.25 * t;
    } else if (realT < 2.15) {
      // 0.80–2.15s: Rhythmic channeling pulses as the 5–6 comets rain down
      const t = seg(realT, 0.80, 2.15);
      const pulseOsc = 0.5 - 0.5 * Math.cos(t * TAU * 5);
      p = blendPose(CS.channel, CS.pulse, pulseOsc);
      gust = 1.35 + pulseOsc * 0.55;
      star = 0.65 + 0.45 * pulseOsc;
      castMotes = true;
      glintPhase = (realT * 2.4) % 1;
      glintBoost = 1.45 + 0.45 * pulseOsc;
      shakeX = Math.sin(u * 620) * 0.45 * pulseOsc;
      shakeY = Math.cos(u * 580) * 0.28 * pulseOsc;
    } else {
      // 2.15–2.55s: Smooth recovery back to guard/ready stance
      const t = seg(realT, 2.15, 2.55);
      const ease = smoothstep(0, 1, t);
      p = blendPose(CS.pulse, BASE, ease);
      gust = 1.2 * (1 - ease);
      star = 0.55 * (1 - ease);
      glintPhase = t < 0.6 ? (realT * 1.5) % 1 : -1;
      glintBoost = lerp(1.1, 0.25, ease);
    }

    const out = {
      ...p,
      wave: {
        amp: 1.35 + gust * 1.45,
        phase: wallT * (10.5 + gust * 3.5),
        gustX: -0.55 - gust * 1.65,
        gustY: -0.45 - gust * 1.35,
      },
      ribWave: {
        amp: 1.65 + gust * 1.75,
        phase: wallT * (13.0 + gust * 4.0),
        gustX: -0.75 - gust * 2.0,
        gustY: -0.55 - gust * 1.6,
      },
      castMotes,
      star,
      glintPhase,
      glintBoost,
      flash: 0,
      shakeX,
      shakeY,
    };
    if (isBow) {
      out.nearHandPos = [p.tsubaX + 4.0, p.tsubaY + 1.5];
      out.bowDraw = 0;
      out.bowNocked = false;
    }
    return withDaggerOffhand(out, BASE, isDaggers);
  }

  if (clip === 'ancient_magic' || clip === 'grand_trinity') {
    const CS = POSE_TEMPLATES.cometShower;
    const isTrinity = clip === 'grand_trinity';
    const totalDur = isTrinity ? 3.80 : 3.20;
    const realT = clamp(u * totalDur, 0, totalDur);
    let p;
    let gust = 0;
    let star = 0;
    let castMotes = false;
    let glintPhase = -1;
    let glintBoost = 0.6;
    let shakeX = 0;
    let shakeY = 0;

    if (realT < 0.50) {
      // 0.00–0.50s: Plant stance & raise weapon/staff skyward as the seal unfurls
      const t = seg(realT, 0.00, 0.50);
      p = t < 0.40
        ? blendPose(BASE, CS.plant, smoothstep(0, 0.40, t))
        : blendPose(CS.plant, CS.channel, smoothstep(0.40, 1.0, t));
      gust = lerp(0.35, 1.45, smoothstep(0.08, 1.0, t));
      star = smoothstep(0.32, 1.0, t) * 0.85;
      castMotes = t > 0.30;
      glintPhase = (realT * 1.4) % 1;
      glintBoost = lerp(0.5, 1.45, t);
    } else if (isTrinity && realT < 3.45) {
      // 0.50–3.45s: Channeling across Sky Seal, Fire (1.05s), Ice (2.25s), and Tempest Lightning (3.20s)
      const t = seg(realT, 0.50, 3.45);
      const hover = Math.sin(t * TAU * 3.0);
      const wavePulse =
        Math.exp(-Math.pow((realT - 1.05) / 0.16, 2)) * 0.65 +
        Math.exp(-Math.pow((realT - 2.25) / 0.16, 2)) * 0.80 +
        Math.exp(-Math.pow((realT - 3.20) / 0.20, 2)) * 1.00;
      p = blendPose(CS.channel, CS.pulse, clamp(wavePulse, 0, 1));
      p = {
        ...p,
        hipDy: p.hipDy - 0.8 - hover * 0.45,
        torsoRot: p.torsoRot + hover * 1.1,
        cloakRot: p.cloakRot - 4.0 - hover * 3.5 - wavePulse * 4.5,
        ribRot: p.ribRot - 5.5 - hover * 4.5 - wavePulse * 5.5,
        tsubaY: p.tsubaY - 0.8 - hover * 0.7,
      };
      gust = 1.45 + 0.35 * hover + wavePulse * 0.85;
      star = 0.85 + 0.22 * hover + wavePulse * 0.55;
      castMotes = true;
      glintPhase = (realT * (2.2 + wavePulse)) % 1;
      glintBoost = 1.55 + wavePulse * 0.65;
      shakeX = Math.sin(u * 620) * (0.25 + wavePulse * 0.48);
      shakeY = Math.cos(u * 560) * (0.18 + wavePulse * 0.32);
    } else if (!isTrinity && realT < 2.25) {
      // 0.50–2.25s: Deep levitation/channeling cadence as the 8 orbs spin & blend
      const t = seg(realT, 0.50, 2.25);
      const hover = Math.sin(t * TAU * 2.5);
      const surge = smoothstep(0.75, 1.0, t);
      p = {
        ...CS.channel,
        hipDy: CS.channel.hipDy - 0.8 - hover * 0.45 - surge * 0.4,
        torsoRot: CS.channel.torsoRot + hover * 1.1 + surge * 1.5,
        cloakRot: CS.channel.cloakRot - 4.0 - hover * 3.5 - surge * 4.0,
        ribRot: CS.channel.ribRot - 5.5 - hover * 4.5 - surge * 5.0,
        tsubaY: CS.channel.tsubaY - 0.8 - hover * 0.7,
      };
      gust = 1.45 + 0.35 * hover + surge * 0.5;
      star = 0.80 + 0.25 * hover + surge * 0.35;
      castMotes = true;
      glintPhase = (realT * 2.2) % 1;
      glintBoost = 1.55 + surge * 0.45;
      shakeX = Math.sin(u * 540) * (0.28 + surge * 0.35);
      shakeY = Math.cos(u * 490) * (0.20 + surge * 0.25);
    } else if (!isTrinity && realT < 2.85) {
      // 2.25–2.85s: Dramatic release thrust & recoil pulse synced to orb burst (2.48s) & pillar zenith (2.82s)
      const t = seg(realT, 2.25, 2.85);
      const pulseOsc = 0.5 - 0.5 * Math.cos(t * TAU * 2.5);
      p = blendPose(CS.channel, CS.pulse, pulseOsc);
      gust = 1.75 + pulseOsc * 0.65;
      star = 0.95 + 0.45 * pulseOsc;
      castMotes = true;
      glintPhase = (realT * 2.8) % 1;
      glintBoost = 1.85 + 0.45 * pulseOsc;
      shakeX = Math.sin(u * 680) * (0.45 + 0.35 * pulseOsc);
      shakeY = Math.cos(u * 620) * (0.30 + 0.25 * pulseOsc);
    } else {
      // Recovery back to guard/ready stance
      const recStart = isTrinity ? 3.45 : 2.85;
      const t = seg(realT, recStart, totalDur);
      const ease = smoothstep(0, 1, t);
      p = blendPose(CS.pulse, BASE, ease);
      gust = 1.25 * (1 - ease);
      star = 0.60 * (1 - ease);
      glintPhase = t < 0.6 ? (realT * 1.5) % 1 : -1;
      glintBoost = lerp(1.2, 0.25, ease);
    }

    const out = {
      ...p,
      wave: {
        amp: 1.40 + gust * 1.45,
        phase: wallT * (10.5 + gust * 3.5),
        gustX: -0.55 - gust * 1.65,
        gustY: -0.45 - gust * 1.35,
      },
      ribWave: {
        amp: 1.70 + gust * 1.75,
        phase: wallT * (13.0 + gust * 4.0),
        gustX: -0.75 - gust * 2.0,
        gustY: -0.55 - gust * 1.6,
      },
      castMotes,
      star,
      glintPhase,
      glintBoost,
      flash: 0,
      shakeX,
      shakeY,
    };
    if (isBow) {
      out.nearHandPos = [p.tsubaX + 4.0, p.tsubaY + 1.5];
      out.bowDraw = 0;
      out.bowNocked = false;
    }
    return withDaggerOffhand(out, BASE, isDaggers);
  }

  if (clip === 'cross_blade_reckoning') {
    const T = POSE_TEMPLATES.tripleSlash;
    const PC = POSE_TEMPLATES.pyreCleave;
    const realT = u * dur;
    const lowClamp = (pose) => isPole
      ? { ...pose, bladeDeg: Math.max(pose.bladeDeg, -13), tsubaY: Math.min(pose.tsubaY, -5.2) }
      : pose;
    const highClamp = (pose) => isPole
      ? { ...pose, tsubaY: Math.max(pose.tsubaY, -20.5) }
      : pose;

    const coiledDraw = lowClamp({
      ...BASE,
      hipDx: 2.2, hipDy: 3.2, torsoRot: -10.5, headRot: 4.8,
      ffX: OX + 16.5, ffLift: 0, bfX: OX + 40.8, bfLift: 0,
      kneeDropF: 1.4, kneeDropB: 1.4,
      cloakRot: -22, ribRot: -28, pauldFarRot: -8, pauldNearRot: 8, pauldDy: 0.2,
      tsubaX: 2.2, tsubaY: -5.4, bladeDeg: 158,
      farMode: 'far_outer_down', nearMode: 'near_back_down',
    });
    const dashPose = lowClamp({
      ...BASE,
      hipDx: -4.5, hipDy: 2.0, torsoRot: -16.5, headRot: 7.2,
      ffX: OX + 12.0, ffLift: 2.0, bfX: OX + 38.5, bfLift: 2.5,
      airLegK: 0.55, airThighRotF: -12, airThighRotB: -42, airShinRotF: 18, airShinRotB: 46,
      cloakRot: -34, ribRot: -42, pauldFarRot: -14, pauldNearRot: 12, pauldDy: 0,
      tsubaX: 1.8, tsubaY: -6.2, bladeDeg: 164,
      farMode: 'far_outer_down', nearMode: 'near_back_down',
    });
    const lowCutStart = lowClamp({
      ...BASE,
      hipDx: -2.0, hipDy: 2.4, torsoRot: -12.0, headRot: 5.0,
      ffX: OX + 14.0, ffLift: 0, bfX: OX + 37.5, bfLift: 0,
      cloakRot: -24, ribRot: -32, pauldFarRot: -10, pauldNearRot: 10, pauldDy: 0.2,
      tsubaX: -12.0, tsubaY: -3.8, bladeDeg: -26,
      farMode: 'lunge_below', nearMode: 'lunge_below',
    });
    const riseApex = highClamp({ ...T.riseApex, bladeDeg: 138 });
    const riseCarry = highClamp({
      ...T.riseApex,
      hipDx: T.riseApex.hipDx + 1.2, hipDy: T.riseApex.hipDy - 0.6,
      torsoRot: T.riseApex.torsoRot + 2.5, headRot: T.riseApex.headRot - 1.2,
      cloakRot: -12, ribRot: -18,
      tsubaX: T.riseApex.tsubaX + 1.5, tsubaY: T.riseApex.tsubaY - 1.2,
      bladeDeg: 150,
    });
    const slamLow = lowClamp({
      ...T.finisherLow,
      hipDx: -8.5, hipDy: 3.1, torsoRot: -15.8, headRot: 6.8,
      tsubaX: -14.8, tsubaY: -4.6, bladeDeg: -25,
    });
    const spinPrep = lowClamp({ ...PC.chargeHold });
    const spinMid = lowClamp({
      ...T.crossLow,
      hipDx: -9.5, hipDy: 2.8, torsoRot: -15.5, headRot: 6.5,
      cloakRot: -35, ribRot: -44,
      tsubaX: -14.2, tsubaY: -5.4, bladeDeg: -26,
    });
    const spinBack = lowClamp({
      ...BASE,
      hipDx: 1.8, hipDy: 2.2, torsoRot: 9.5, headRot: -3.8,
      ffX: OX + 16.5, ffLift: 0.5, bfX: OX + 38.5, bfLift: 0,
      cloakRot: -36, ribRot: -46, pauldFarRot: 14, pauldNearRot: -12, pauldDy: -0.4,
      tsubaX: 3.6, tsubaY: -6.2, bladeDeg: -165,
      farMode: 'far_outer_down', nearMode: 'near_back_down',
    });
    const crouchSpring = lowClamp({
      ...T.iaidoLow,
      hipDy: 3.6, kneeDropF: 1.5, kneeDropB: 1.5,
      tsubaX: -6.0, tsubaY: -2.8, bladeDeg: -24,
    });
    const leapApex = highClamp({
      ...T.airApex,
      hipDx: 0.5, hipDy: -1.0, torsoRot: 9.5, headRot: -3.8,
      airLegK: 0.85, airThighRotF: -10, airThighRotB: -44, airShinRotF: 18, airShinRotB: 50,
      tsubaX: -5.2, tsubaY: -24.5, bladeDeg: 144,
      cloakRot: -26, ribRot: -34,
    });
    const lotusCoil = lowClamp({
      ...PC.chargeHold,
      hipDx: 2.0, hipDy: 1.8, torsoRot: 11.2, headRot: -4.2,
      airLegK: 0.82, airThighRotF: -10, airThighRotB: -44, airShinRotF: 18, airShinRotB: 50,
      cloakRot: -30, ribRot: -38,
      tsubaX: 3.0, tsubaY: -7.5, bladeDeg: 162,
      farMode: 'far_outer_down', nearMode: 'near_back_down',
    });
    const zanshinFin = lowClamp({
      ...T.finisherLow,
      hipDx: -12.8, hipDy: 3.5, torsoRot: -15.8, headRot: 6.5,
      ffX: OX + 2.5, ffLift: 0, bfX: OX + 30.2, bfLift: 0,
      cloakRot: -34, ribRot: -44,
      tsubaX: -14.8, tsubaY: -4.4, bladeDeg: -25,
    });
    const retreatAir = {
      ...T.retreatAir,
      airLegK: 0.82, airThighRotF: -8, airThighRotB: -42, airShinRotF: 16, airShinRotB: 48,
    };
    const landCushion = {
      ...BASE,
      hipDx: -0.6, hipDy: BASE.hipDy + 1.6,
      torsoRot: -3.2, headRot: 1.4,
      kneeDropF: 0.9, kneeDropB: 0.9,
      cloakRot: 3.2, ribRot: 4.5,
      tsubaY: BASE.tsubaY + 0.8, bladeDeg: BASE.bladeDeg - 4,
    };

    let p = BASE, smear = null, fireCharge = null, star = 0, glintBoost = 0.7, glintPhase = 0.5, shakeX = 0, shakeY = 0;
    let gust = 0, retreatGust = 0;

    if (realT < 0.24) {
      // 1a. Coiled Draw inside Floor Seal (0.00-0.24s)
      const k = smoothstep(0.0, 0.22, realT);
      p = blendPose(BASE, coiledDraw, k);
      gust = 1.6 * k;
      fireCharge = { prog: 0.52 + 0.38 * k, ignite: 0.45 * k, intensity: smoothstep(0.02, 0.14, realT) };
      star = realT > 0.10 ? Math.sin(seg(realT, 0.10, 0.24) * Math.PI) * 0.95 : 0;
      glintBoost = 1.2 + 0.9 * k;
      glintPhase = lerp(0.15, 0.88, k);
    } else if (realT < 0.46) {
      // 1b. Explosive Dash Forward with smooth cubic acceleration/deceleration (0.24-0.46s)
      const t = seg(realT, 0.24, 0.46);
      p = t < 0.68
        ? blendPose(coiledDraw, dashPose, smoothstep(0.0, 0.42, t))
        : blendPose(dashPose, lowCutStart, smoothstep(0.68, 1.0, t));
      gust = lerp(1.6, 3.2, Math.sin(t * Math.PI * 0.75));
      fireCharge = { prog: 0.92, ignite: 0.75, intensity: 1.0 };
      glintBoost = 2.2;
      glintPhase = (realT * 3.0) % 1;
    } else if (realT < 0.70) {
      // 2a. Cut I: Rising Diagonal Upward Cleave (impact 0.55s) -> smooth overhead carry
      if (realT < 0.57) {
        const t = seg(realT, 0.46, 0.57);
        const snap = 1 - Math.pow(1 - t, 3.0);
        p = blendPose(lowCutStart, riseApex, snap);
        gust = 2.6;
        const tail = lerp(-24, 46, Math.pow(t, 1.2));
        smear = { startDeg: tail, endDeg: p.bladeDeg + 3, thick: lerp(11.5, 5.6, t), intensity: 1.0, sparks: true, seed: 1.2, fire: true };
        fireCharge = { prog: 0.95, ignite: 0.85, intensity: 1.0 };
        glintBoost = 2.4;
        glintPhase = lerp(0.15, 0.98, t);
        shakeX = Math.sin(u * 640) * 1.4 * (1 - t);
      } else {
        const t = seg(realT, 0.57, 0.70);
        p = blendPose(riseApex, riseCarry, smoothstep(0.0, 1.0, t));
        gust = lerp(2.2, 1.7, t);
        if (t < 0.42) {
          const ft = t / 0.42;
          smear = { startDeg: lerp(46, 86, ft), endDeg: p.bladeDeg + 2, thick: lerp(5.2, 1.8, ft), intensity: 0.72 * (1 - ft), sparks: false, seed: 1.5, fire: true };
        }
        fireCharge = { prog: 0.88, ignite: 0.35, intensity: 0.96 };
        glintBoost = 1.6;
      }
    } else if (realT < 0.96) {
      // 2b. Cut II: Overhead Downward Slam-Cut (impact 0.80s) -> connected Spin Cock
      if (realT < 0.82) {
        const t = seg(realT, 0.70, 0.82);
        const snap = 1 - Math.pow(1 - t, 3.1);
        p = blendPose(riseCarry, slamLow, snap);
        gust = 2.7;
        const tail = lerp(150, 32, Math.pow(t, 1.2));
        smear = { startDeg: tail, endDeg: p.bladeDeg - 3, thick: lerp(12.2, 6.0, t), intensity: 1.0, sparks: true, seed: 2.3, fire: true };
        fireCharge = { prog: 0.95, ignite: 0.88, intensity: 1.0 };
        glintBoost = 2.4;
        glintPhase = lerp(0.15, 0.99, t);
        shakeX = Math.sin(u * 680) * 1.6 * (1 - t);
        shakeY = Math.cos(u * 620) * 0.9 * (1 - t);
      } else {
        const t = seg(realT, 0.82, 0.96);
        p = blendPose(slamLow, spinPrep, smoothstep(0.0, 1.0, t));
        gust = lerp(2.4, 2.0, t);
        if (t < 0.40) {
          const ft = t / 0.40;
          smear = { startDeg: lerp(32, -2, ft), endDeg: slamLow.bladeDeg - 3, thick: lerp(5.4, 1.8, ft), intensity: 0.72 * (1 - ft), sparks: false, seed: 2.7, fire: true };
        }
        fireCharge = { prog: 0.92, ignite: 0.48, intensity: 0.96 };
        glintBoost = 1.65;
      }
    } else if (realT < 1.24) {
      // 2c. Cut III: High-Speed 360° Spinning Cross-Slash (impact 1.06s)
      if (realT < 1.06) {
        const t = seg(realT, 0.96, 1.06);
        const snap = 1 - Math.pow(1 - t, 2.8);
        p = blendPose(spinPrep, spinMid, snap);
        gust = 3.1;
        const tail = lerp(164, 24, Math.pow(t, 1.15));
        smear = { startDeg: tail, endDeg: p.bladeDeg - 4, thick: lerp(12.8, 6.6, t), intensity: 1.0, sparks: true, seed: 3.4, fire: true };
        fireCharge = { prog: 1.0, ignite: 0.92, intensity: 1.0 };
        glintBoost = 2.6;
        shakeX = Math.sin(u * 740) * 1.8 * (1 - t);
      } else if (realT < 1.15) {
        const t = seg(realT, 1.06, 1.15);
        p = blendPose(spinMid, spinBack, smoothstep(0.0, 1.0, t));
        gust = 3.2;
        smear = { startDeg: lerp(-20, -108, t), endDeg: p.bladeDeg - 4, thick: lerp(9.0, 3.2, t), intensity: 0.92 * (1 - t * 0.45), sparks: true, seed: 3.8, fire: true };
        fireCharge = { prog: 0.95, ignite: 0.75, intensity: 1.0 };
        glintBoost = 2.1;
      } else {
        const t = seg(realT, 1.15, 1.24);
        p = blendPose(spinBack, crouchSpring, smoothstep(0.0, 1.0, t));
        gust = lerp(3.0, 2.1, t);
        fireCharge = { prog: 0.92, ignite: 0.52, intensity: 0.96 };
        glintBoost = 1.75;
      }
    } else if (realT < 1.56) {
      // 2d. Cut IV: Rising Leap-Uppercut (impact 1.34s) -> Elevated Coiled Lotus Charge
      if (realT < 1.38) {
        const t = seg(realT, 1.24, 1.38);
        const snap = 1 - Math.pow(1 - t, 3.0);
        p = blendPose(crouchSpring, leapApex, snap);
        gust = 2.8;
        const tail = lerp(-20, 48, Math.pow(t, 1.2));
        smear = { startDeg: tail, endDeg: p.bladeDeg + 3, thick: lerp(13.2, 6.6, t), intensity: 1.0, sparks: true, seed: 4.5, fire: true };
        fireCharge = { prog: 1.0, ignite: 0.95, intensity: 1.0 };
        glintBoost = 2.6;
        shakeX = Math.sin(u * 760) * 1.9 * (1 - t);
        shakeY = Math.cos(u * 700) * 1.1 * (1 - t);
      } else {
        const t = seg(realT, 1.38, 1.56);
        p = blendPose(leapApex, lotusCoil, smoothstep(0.0, 1.0, t));
        gust = lerp(2.6, 2.3, t);
        if (t < 0.36) {
          const ft = t / 0.36;
          smear = { startDeg: lerp(48, 92, ft), endDeg: leapApex.bladeDeg + 3, thick: lerp(6.0, 1.8, ft), intensity: 0.75 * (1 - ft), sparks: false, seed: 4.8, fire: true };
        }
        fireCharge = { prog: 1.0, ignite: 0.62, intensity: 1.0 };
        glintBoost = 2.0;
      }
    } else if (realT < 1.90) {
      // 3. Elevated Coiled Lotus Charge (Crisp Apex Hang-Time, 1.56-1.90s)
      const t = seg(realT, 1.56, 1.90);
      const breath = Math.sin(t * Math.PI);
      const tremor = Math.sin(realT * 74) * (0.18 + 0.28 * t);
      p = {
        ...lotusCoil,
        hipDy: lotusCoil.hipDy - breath * 0.5,
        tsubaX: lotusCoil.tsubaX + tremor,
        cloakRot: lotusCoil.cloakRot + Math.sin(t * TAU * 1.6) * 3.0,
      };
      gust = 2.3 + t * 0.9;
      fireCharge = { prog: 1.0, ignite: 0.55 + 0.45 * t, intensity: 1.0 };
      star = 0.70 + 0.85 * Math.sin(t * Math.PI);
      glintBoost = lerp(2.0, 2.8, t);
      glintPhase = (realT * 3.2) % 1;
    } else if (realT < 2.48) {
      // 4. Colossal Cross-Dash X-Slash Finisher (impact 1.98s) & Dramatic Zanshin Hold (1.90-2.48s)
      if (realT < 2.02) {
        const t = seg(realT, 1.90, 2.02);
        const snap = 1 - Math.pow(1 - t, 3.2);
        p = blendPose(lotusCoil, zanshinFin, snap);
        gust = 3.6;
        const tail = lerp(158, 18, Math.pow(t, 1.2));
        smear = { startDeg: tail, endDeg: p.bladeDeg - 4, thick: lerp(14.0, 7.2, t), intensity: 1.0, sparks: true, seed: 5.9, fire: true };
        fireCharge = { prog: 1.0, ignite: 1.0, intensity: 1.0 };
        glintBoost = 2.8;
        glintPhase = lerp(0.15, 0.99, t);
        shakeX = Math.sin(u * 820) * 2.2 * (1 - t);
        shakeY = Math.cos(u * 760) * 1.2 * (1 - t);
      } else {
        const t = seg(realT, 2.02, 2.48);
        const settle = smoothstep(0, 0.72, t);
        p = {
          ...zanshinFin,
          cloakRot: lerp(-34, -14, settle) + Math.sin(t * TAU * 1.2) * 2.4 * (1 - t),
          ribRot: lerp(-44, -18, settle) + Math.sin(t * TAU * 1.2) * 2.8 * (1 - t),
        };
        gust = 2.4 * (1 - smoothstep(0.0, 0.85, t));
        if (t < 0.25) {
          const ft = t / 0.25;
          smear = { startDeg: lerp(18, -6, ft), endDeg: zanshinFin.bladeDeg - 4, thick: lerp(6.6, 1.8, ft), intensity: 0.78 * (1 - ft), sparks: false, seed: 6.2, fire: true };
        }
        const fcFade = 1 - smoothstep(0.15, 0.85, t);
        fireCharge = fcFade > 0.02 ? { prog: 0.85 * fcFade, ignite: 0.45 * fcFade, intensity: fcFade } : null;
        glintBoost = lerp(2.0, 0.55, t);
      }
    } else if (realT < 2.94) {
      // 5a. Agile Parabolic Back-Leap Return (2.48-2.94s)
      const t = seg(realT, 2.48, 2.94);
      p = t < 0.48
        ? blendPose(zanshinFin, retreatAir, smoothstep(0, 0.48, t))
        : blendPose(retreatAir, landCushion, smoothstep(0.48, 1.0, t));
      retreatGust = Math.sin(t * Math.PI);
      glintBoost = lerp(0.55, 0.35, t);
    } else {
      // 5b. Knee-Cushion Landing seamlessly blending back into idle BASE (2.94-3.60s)
      const t = seg(realT, 2.94, 3.46);
      const ease = smoothstep(0.0, 1.0, t);
      p = realT < 3.46 ? blendPose(landCushion, BASE, ease) : { ...BASE };
      retreatGust = 0.35 * (1 - ease);
      glintBoost = lerp(0.35, 0.20, ease);
    }

    if ((p.airLegK || 0) < 0.05 && realT >= 0.46 && realT < 2.48) {
      const ffLocal = p.ffX - (OX + 28 + p.hipDx);
      const bfLocal = p.bfX - (OX + 28 + p.hipDx);
      p.ffX = (OX + 28 + p.hipDx) + Math.max(-12, Math.min(-7, ffLocal));
      p.bfX = (OX + 28 + p.hipDx) + Math.max(9, Math.min(13.5, bfLocal));
    }

    const out = {
      ...p,
      wave: {
        amp: 1.2 + gust * 1.7 + retreatGust * 1.2,
        phase: wallT * (11.0 + gust * 4.2),
        gustX: retreatGust > 0.05 ? 1.8 * retreatGust : (-0.45 - gust * 2.8),
        gustY: -0.2 - gust * 1.2,
      },
      ribWave: {
        amp: 1.5 + gust * 2.0 + retreatGust * 1.4,
        phase: wallT * (13.5 + gust * 4.8),
        gustX: retreatGust > 0.05 ? 2.0 * retreatGust : (-0.55 - gust * 3.2),
        gustY: -0.25 - gust * 1.4,
      },
      smear, fireCharge, star, glintPhase, glintBoost, flash: 0, shakeX, shakeY,
    };
    if (isBow) {
      out.nearHandPos = [p.tsubaX + 4.0, p.tsubaY + 1.5];
      out.bowDraw = 0;
      out.bowNocked = false;
    }
    return withDaggerOffhand(out, BASE, isDaggers);
  }

  if (clip === 'iaijutsu_gale') {
    const T = POSE_TEMPLATES.tripleSlash;
    const realT = u * dur;
    const lowClamp = (pose) => isPole
      ? { ...pose, bladeDeg: Math.max(pose.bladeDeg, -13), tsubaY: Math.min(pose.tsubaY, -5.2) }
      : pose;
    const highClamp = (pose) => isPole
      ? { ...pose, tsubaY: Math.max(pose.tsubaY, -20.5) }
      : pose;

    // Deep, coiled Samurai battojutsu draw crouch (hand low at hip hilt, cloak whipped back)
    const iaiCoil = lowClamp({
      ...BASE,
      hipDx: 2.6, hipDy: 3.5, torsoRot: -11.5, headRot: 5.2,
      ffX: OX + 16.5, ffLift: 0, bfX: OX + 40.8, bfLift: 0,
      kneeDropF: 1.6, kneeDropB: 1.5,
      cloakRot: -24, ribRot: -32, pauldFarRot: -9, pauldNearRot: 9, pauldDy: 0.3,
      tsubaX: 3.2, tsubaY: -4.2, bladeDeg: 164,
      farMode: 'far_outer_down', nearMode: 'near_back_down',
    });
    // Low horizontal blink-through dash posture (mid flash-step across target)
    const flashDash = lowClamp({
      ...BASE,
      hipDx: -5.8, hipDy: 2.4, torsoRot: -17.5, headRot: 7.8,
      ffX: OX + 11.5, ffLift: 2.0, bfX: OX + 38.0, bfLift: 2.6,
      airLegK: 0.58, airThighRotF: -12, airThighRotB: -44, airShinRotF: 18, airShinRotB: 48,
      cloakRot: -38, ribRot: -48, pauldFarRot: -15, pauldNearRot: 14, pauldDy: 0,
      tsubaX: -12.6, tsubaY: -5.4, bladeDeg: -16,
      farMode: 'lunge_below', nearMode: 'lunge_below',
    });
    // Cut 1 follow-through (horizontal battojutsu extension past target)
    const drawFollow = lowClamp({
      ...T.finisherLow,
      hipDx: -9.8, hipDy: 3.0, torsoRot: -15.2, headRot: 6.4,
      cloakRot: -34, ribRot: -44,
      tsubaX: -14.4, tsubaY: -6.0, bladeDeg: -18,
    });
    // Cut 2 overhead diagonal coil -> low cross-step rip
    const crossHigh = highClamp({
      ...T.riseApex,
      hipDx: -1.8, hipDy: 0.6, torsoRot: 7.5, headRot: -3.2,
      cloakRot: -24, ribRot: -32,
      tsubaX: -4.2, tsubaY: -22.0, bladeDeg: 144,
    });
    const crossLow = lowClamp({
      ...T.crossLow,
      hipDx: -10.2, hipDy: 3.1, torsoRot: -16.0, headRot: 6.8,
      cloakRot: -36, ribRot: -46,
      tsubaX: -14.8, tsubaY: -4.4, bladeDeg: -26,
    });
    // Cut 3 rising gale-draw from low squat to high overhead apex
    const galeRiseApex = highClamp({
      ...T.riseApex,
      hipDx: -3.4, hipDy: -0.4, torsoRot: 10.2, headRot: -4.4,
      cloakRot: -30, ribRot: -40,
      tsubaX: -3.6, tsubaY: -23.5, bladeDeg: 136,
    });
    // Chiburi flick -> dead-calm zanshin sheathing stance
    const chiburiPose = lowClamp({
      ...BASE,
      hipDx: 0.8, hipDy: 1.8, torsoRot: 4.2, headRot: -1.8,
      cloakRot: -18, ribRot: -24,
      tsubaX: -7.2, tsubaY: -10.5, bladeDeg: 28,
      farMode: 'far_outer_down', nearMode: 'near_back_down',
    });
    const zanshinSheathe = lowClamp({
      ...BASE,
      hipDx: 2.0, hipDy: 2.8, torsoRot: -7.5, headRot: 3.4,
      ffX: OX + 16.0, ffLift: 0, bfX: OX + 40.0, bfLift: 0,
      kneeDropF: 1.2, kneeDropB: 1.1,
      cloakRot: -20, ribRot: -28, pauldFarRot: -7, pauldNearRot: 7, pauldDy: 0.2,
      tsubaX: 3.4, tsubaY: -4.6, bladeDeg: 166,
      farMode: 'far_outer_down', nearMode: 'near_back_down',
    });
    const retreatAir = {
      ...T.retreatAir,
      airLegK: 0.82, airThighRotF: -8, airThighRotB: -42, airShinRotF: 16, airShinRotB: 48,
    };
    const landCushion = {
      ...BASE,
      hipDx: -0.6, hipDy: BASE.hipDy + 1.5,
      torsoRot: -3.0, headRot: 1.3,
      kneeDropF: 0.9, kneeDropB: 0.9,
      cloakRot: 3.0, ribRot: 4.2,
      tsubaY: BASE.tsubaY + 0.8, bladeDeg: BASE.bladeDeg - 4,
    };

    let p = BASE, smear = null, star = 0, glintBoost = 0.6, glintPhase = 0.5, shakeX = 0, shakeY = 0;
    let gust = 0, retreatGust = 0;

    // Air leap apex pose for Strike 3 (front-facing leaping gale crescent)
    const airLeapApex = highClamp({
      ...T.airApex,
      hipDx: -1.5, hipDy: -1.0, torsoRot: 9.8, headRot: -4.0,
      airLegK: 0.85, airThighRotF: -10, airThighRotB: -44, airShinRotF: 18, airShinRotB: 50,
      tsubaX: -4.8, tsubaY: -24.0, bladeDeg: 146,
      cloakRot: -28, ribRot: -36,
    });

    if (realT < 0.36) {
      // 1a. Coiled Battojutsu Stance at formation (0.00-0.36s) + hilt glint @ 0.24-0.36s
      const k = smoothstep(0.0, 0.24, realT);
      p = blendPose(BASE, iaiCoil, k);
      gust = 1.5 * k + 0.35 * Math.sin(realT * 18);
      star = realT > 0.24 ? Math.sin(seg(realT, 0.24, 0.36) * Math.PI) * 1.25 : 0;
      glintBoost = 1.1 + 1.2 * k + star * 0.6;
      glintPhase = lerp(0.15, 0.94, k);
    } else if (realT < 0.48) {
      // 1b. Explosive Dash straight to front-flank of enemy (0.36-0.48s)
      const t = seg(realT, 0.36, 0.48);
      p = t < 0.65
        ? blendPose(iaiCoil, flashDash, smoothstep(0.0, 0.45, t))
        : blendPose(flashDash, drawFollow, smoothstep(0.65, 1.0, t));
      gust = 3.2;
      glintBoost = 2.0;
      glintPhase = (realT * 3.0) % 1;
    } else if (realT < 0.72) {
      // 2. Strike 1 (front-facing, hit @ 0.54s): Blistering rising gale-draw arc
      if (realT < 0.59) {
        const t = seg(realT, 0.48, 0.59);
        const snap = 1 - Math.pow(1 - t, 3.2);
        p = blendPose(drawFollow, galeRiseApex, snap);
        gust = 3.0;
        smear = {
          startDeg: lerp(-22, 52, Math.pow(t, 1.15)),
          endDeg: p.bladeDeg + 4,
          thick: lerp(11.6, 5.2, t),
          intensity: 1.0,
          sparks: true,
          seed: 1.8,
        };
        glintBoost = 2.4;
        glintPhase = lerp(0.12, 0.98, t);
        shakeX = Math.sin(u * 680) * 1.4 * (1 - t);
      } else {
        const t = seg(realT, 0.59, 0.72);
        p = blendPose(galeRiseApex, crossHigh, smoothstep(0, 1, t));
        gust = lerp(2.5, 1.9, t);
        glintBoost = lerp(1.9, 1.3, t);
      }
    } else if (realT < 0.96) {
      // 3. Strike 2 (front-facing, hit @ 0.80s): Fierce descending reverse cross-gale cleave
      if (realT < 0.84) {
        const t = seg(realT, 0.72, 0.84);
        const snap = 1 - Math.pow(1 - t, 3.0);
        p = blendPose(crossHigh, crossLow, snap);
        gust = 3.1;
        if (t > 0.22) {
          const st = seg(t, 0.22, 1.0);
          smear = {
            startDeg: lerp(140, 20, Math.pow(st, 1.2)),
            endDeg: p.bladeDeg - 4,
            thick: lerp(11.2, 4.8, st),
            intensity: 1.0,
            sparks: true,
            seed: 3.4,
          };
        }
        glintBoost = 2.4;
        glintPhase = lerp(0.15, 0.96, t);
        shakeX = Math.sin(u * 740) * 1.5 * (1 - t);
        shakeY = Math.cos(u * 640) * 0.7 * (1 - t);
      } else {
        const t = seg(realT, 0.84, 0.96);
        p = blendPose(crossLow, airLeapApex, smoothstep(0, 1, t));
        gust = 2.6;
        glintBoost = 1.8;
      }
    } else if (realT < 1.22) {
      // 4. Strike 3 (front-facing leaping overhead crescent, hit @ 1.06s)
      if (realT < 1.12) {
        const t = seg(realT, 0.96, 1.12);
        const snap = 1 - Math.pow(1 - t, 3.2);
        p = blendPose(airLeapApex, crossLow, snap);
        gust = 3.4;
        if (t > 0.20) {
          const st = seg(t, 0.20, 1.0);
          smear = {
            startDeg: lerp(146, 18, Math.pow(st, 1.18)),
            endDeg: p.bladeDeg - 5,
            thick: lerp(12.2, 5.4, st),
            intensity: 1.0,
            sparks: true,
            seed: 5.1,
          };
        }
        glintBoost = 2.6;
        glintPhase = lerp(0.10, 0.98, t);
        shakeX = Math.sin(u * 800) * 1.6 * (1 - t);
        shakeY = Math.cos(u * 720) * 0.9 * (1 - t);
      } else {
        const t = seg(realT, 1.12, 1.22);
        p = blendPose(crossLow, iaiCoil, smoothstep(0, 1, t));
        gust = 2.2;
        glintBoost = 1.6;
      }
    } else if (realT < 1.46) {
      // 5. Strike 4 — Iconic Flash-Step Blink STRAIGHT THROUGH Enemy (1.22-1.46s, hit @ 1.36s)
      if (realT < 1.30) {
        const t = seg(realT, 1.22, 1.30);
        p = blendPose(iaiCoil, iaiCoil, t);
        gust = 2.4;
        star = Math.sin(t * Math.PI) * 1.1;
        glintBoost = 2.2;
      } else {
        const t = seg(realT, 1.30, 1.46);
        const snap = 1 - Math.pow(1 - t, 3.2);
        p = t < 0.58
          ? blendPose(iaiCoil, flashDash, smoothstep(0, 0.58, t))
          : blendPose(flashDash, drawFollow, smoothstep(0.58, 1.0, t));
        gust = 3.8;
        smear = {
          startDeg: lerp(160, 26, Math.pow(snap, 1.12)),
          endDeg: p.bladeDeg - 4,
          thick: lerp(12.4, 5.2, t),
          intensity: 1.0,
          sparks: true,
          seed: 7.3,
        };
        glintBoost = 2.7;
        glintPhase = lerp(0.08, 0.99, t);
        shakeX = Math.sin(u * 860) * 1.8 * (1 - t);
      }
    } else if (realT < 3.35) {
      // 6. Back-Turned Chiburi -> Clean Pause -> Sword Halfway Sheathed @ 2.16s triggers Aero Maelstrom -> Click @ 2.36s -> Hit 5 @ 2.38s!
      if (realT < 1.86) {
        const t = seg(realT, 1.46, 1.86);
        p = blendPose(drawFollow, chiburiPose, smoothstep(0, 1, t));
        gust = lerp(2.2, 0.75, t);
        glintBoost = lerp(1.8, 1.0, t);
      } else if (realT < 2.38) {
        // Deliberate smooth sheathing motion: halfway there right at ~2.14-2.16s when Aero Maelstrom ignites!
        const t = seg(realT, 1.86, 2.38);
        p = blendPose(chiburiPose, zanshinSheathe, smoothstep(0.0, 0.92, t));
        gust = lerp(0.75, 0.45, t);
        glintBoost = lerp(1.0, 2.6, smoothstep(0.68, 1.0, t));
        glintPhase = lerp(0.25, 0.94, t);
        if (realT >= 2.26) {
          star = Math.sin(seg(realT, 2.26, 2.46) * Math.PI) * 1.65;
        }
      } else {
        // Dead-calm back-turned samurai stillness while Aero Maelstrom erupts behind him!
        const t = seg(realT, 2.38, 3.35);
        const blast = Math.exp(-Math.pow((realT - 2.42) / 0.24, 2));
        p = {
          ...zanshinSheathe,
          cloakRot: lerp(-20, -40, blast) + Math.sin(t * TAU * 3.0) * 3.4 * (1 - t * 0.4),
          ribRot: lerp(-28, -50, blast) + Math.sin(t * TAU * 3.2) * 4.0 * (1 - t * 0.4),
        };
        gust = 0.65 + 3.6 * blast + 1.2 * (1 - t);
        star = realT < 2.46 ? Math.sin(seg(realT, 2.26, 2.46) * Math.PI) * 1.65 : 0;
        glintBoost = lerp(2.6, 0.55, t);
        shakeX = blast > 0.14 ? Math.sin(u * 900) * 1.8 * blast : 0;
        shakeY = blast > 0.14 ? Math.cos(u * 820) * 0.9 * blast : 0;
      }
    } else if (realT < 3.78) {
      // 7. Agile Parabolic Back-Leap Return to Formation (3.35-3.78s)
      const t = seg(realT, 3.35, 3.78);
      p = t < 0.46
        ? blendPose(zanshinSheathe, retreatAir, smoothstep(0, 0.46, t))
        : blendPose(retreatAir, landCushion, smoothstep(0.46, 1.0, t));
      retreatGust = Math.sin(t * Math.PI);
      glintBoost = lerp(0.55, 0.35, t);
    } else {
      // 8. Soft Knee-Cushion Landing into Idle BASE (3.78-4.00s)
      const t = seg(realT, 3.78, 3.97);
      const easeK = smoothstep(0.0, 1.0, t);
      p = realT < 3.97 ? blendPose(landCushion, BASE, easeK) : { ...BASE };
      retreatGust = 0.32 * (1 - easeK);
      glintBoost = lerp(0.35, 0.20, easeK);
    }

    if ((p.airLegK || 0) < 0.05 && realT >= 0.48 && realT < 3.35) {
      const ffLocal = p.ffX - (OX + 28 + p.hipDx);
      const bfLocal = p.bfX - (OX + 28 + p.hipDx);
      p.ffX = (OX + 28 + p.hipDx) + Math.max(-12, Math.min(-7, ffLocal));
      p.bfX = (OX + 28 + p.hipDx) + Math.max(9, Math.min(13.5, bfLocal));
    }

    const out = {
      ...p,
      wave: {
        amp: 1.2 + gust * 1.75 + retreatGust * 1.2,
        phase: wallT * (11.5 + gust * 4.4),
        gustX: retreatGust > 0.05 ? 1.8 * retreatGust : (-0.45 - gust * 2.9),
        gustY: -0.2 - gust * 1.2,
      },
      ribWave: {
        amp: 1.5 + gust * 2.05 + retreatGust * 1.4,
        phase: wallT * (14.0 + gust * 5.0),
        gustX: retreatGust > 0.05 ? 2.0 * retreatGust : (-0.55 - gust * 3.4),
        gustY: -0.25 - gust * 1.4,
      },
      smear, star, glintPhase, glintBoost, flash: 0, shakeX, shakeY,
    };
    if (isBow) {
      out.nearHandPos = [p.tsubaX + 4.0, p.tsubaY + 1.5];
      out.bowDraw = 0;
      out.bowNocked = false;
    }
    return withDaggerOffhand(out, BASE, isDaggers);
  }

  // BEFORE ATTACK / READY-TO-STRIKE ('cast') — Weapon-Specific!
  // Swords (Alden & Ronin) share 1 sharp sword-ready coil; Halberd, Arcane Staff, and Lunar Staff each have their own!
  if (clip === 'cast') {
    const s = Math.sin(uu * TAU);
    if (isDaggers) {
      const guard = {
        ...BASE,
        kneeDropF: 0, kneeDropB: 0,
        cloakRot: -4, ribRot: -6,
        pauldFarRot: 0, pauldNearRot: 0, pauldDy: 0,
        handUpperOff: 0, handLowerOff: 0,
        farMode: 'down', nearMode: 'near_back_down',
      };
      const seal = {
        ...BASE,
        hipDx: 1.2, hipDy: 2.4, torsoRot: -6.5, headRot: 3.2,
        ffX: OX + 17.6, bfX: OX + 39.4,
        kneeDropF: 1.1, kneeDropB: 0.9,
        cloakRot: -18, ribRot: -24,
        pauldFarRot: 8, pauldNearRot: -8, pauldDy: -0.5,
        tsubaX: -5.5, tsubaY: -5.5, bladeDeg: 60, handUpperOff: 0,
        offX: -8.5, offY: -6.5, offBladeDeg: -234, handLowerOff: 0,
        farMode: 'far_outer_down', nearMode: 'down',
      };
      const release = {
        ...BASE,
        hipDx: -1.5, hipDy: 0.9, torsoRot: 3.5, headRot: -1.6,
        ffX: OX + 17.0, bfX: OX + 39.8,
        kneeDropF: 0.4, kneeDropB: 0.3,
        cloakRot: -26, ribRot: -34,
        pauldFarRot: 12, pauldNearRot: -10, pauldDy: -0.6,
        tsubaX: -16.5, tsubaY: -11.5, bladeDeg: 8, handUpperOff: 0,
        offX: 11.5, offY: -3.5, offBladeDeg: -158, handLowerOff: 0,
        farMode: 'down', nearMode: 'near_back_down',
      };
      let out, waveAmp = 1.85, gustX = -1.4, gustY = -0.65, star = 0, offStar = 0, glintBoost = 0.6, charge = 0, relProg = 0, castInt = 0;
      if (uu < 0.28) {
        const k = smoothstep(0.0, 0.28, uu);
        out = blendPose(guard, seal, k);
        waveAmp = lerp(1.60, 2.15, k);
        gustX = lerp(-0.6, -1.85, k);
        gustY = lerp(-0.2, -0.90, k);
        charge = smoothstep(0.14, 0.28, uu) * 0.75;
        castInt = smoothstep(0.12, 0.28, uu);
        glintBoost = lerp(0.3, 1.35, k);
        star = k * 0.35;
        offStar = k * 0.30;
      } else if (uu < 0.64) {
        const chU = (uu - 0.28) / 0.36;
        const pulse = Math.sin(chU * TAU * 1.5);
        out = {
          ...seal,
          hipDy: seal.hipDy + pulse * 0.32,
          torsoRot: seal.torsoRot + pulse * 0.7,
          headRot: seal.headRot - pulse * 0.35,
          cloakRot: seal.cloakRot + Math.sin(chU * TAU * 2) * 3.5,
          ribRot: seal.ribRot + Math.sin(chU * TAU * 2) * 5.0,
          tsubaY: seal.tsubaY + pulse * 0.25,
          offY: seal.offY + pulse * 0.25,
          bladeDeg: seal.bladeDeg + pulse * 1.6,
          offBladeDeg: seal.offBladeDeg - pulse * 1.6,
        };
        waveAmp = 2.35;
        gustX = -2.10;
        gustY = -1.05;
        charge = 0.75 + 0.25 * Math.sin(chU * Math.PI);
        castInt = 1.0;
        glintBoost = 1.65;
        star = 0.32 + 0.36 * Math.pow(Math.max(0, Math.sin(chU * TAU * 1.5)), 2);
        offStar = 0.32 + 0.36 * Math.pow(Math.max(0, Math.cos(chU * TAU * 1.5)), 2);
      } else if (uu < 0.86) {
        const rk = smoothstep(0.64, 0.72, uu);
        const holdWave = Math.sin(seg(uu, 0.72, 0.86) * Math.PI);
        out = blendPose(seal, release, rk);
        out.cloakRot -= holdWave * 4.0;
        out.ribRot -= holdWave * 5.5;
        waveAmp = lerp(2.35, 2.65, rk);
        gustX = lerp(-2.10, -2.55, rk);
        gustY = lerp(-1.05, -1.25, rk);
        relProg = seg(uu, 0.65, 0.86);
        castInt = 1.0;
        glintBoost = lerp(1.75, 0.9, seg(uu, 0.64, 0.86));
        star = uu < 0.78 ? 0.95 * (1 - seg(uu, 0.68, 0.78)) : 0;
        offStar = uu < 0.74 ? 0.55 * (1 - seg(uu, 0.64, 0.74)) : 0;
      } else {
        const rec = smoothstep(0.86, 1.00, uu);
        out = blendPose(release, guard, rec);
        waveAmp = lerp(2.30, 1.55, rec);
        gustX = lerp(-1.80, -0.45, rec);
        gustY = lerp(-0.85, -0.14, rec);
        glintBoost = lerp(0.8, 0.0, rec);
      }
      return {
        ...out,
        wave: { amp: waveAmp, phase: wallT * 13.5 + phaseShift * TAU, gustX, gustY },
        ribWave: { amp: waveAmp + 0.35, phase: wallT * 16.0 + phaseShift * TAU, gustX: gustX * 1.2, gustY: gustY * 1.2 },
        glintPhase: (uu * 2.2) % 1, glintBoost,
        star, offStar,
        castFx: castInt > 0.02 ? { charge, release: relProg, intensity: castInt } : null,
        castMotes: false, flash: 0, shakeX: 0, shakeY: 0,
      };
    }
    if (isBow) {
      // Skyward enchanted-arrow charge -> release surge -> smooth channel return (seamless 240fps)
      const skyCharge = {
        ...POSE_TEMPLATES.bow.draw,
        hipDx: 2.2, hipDy: 0.6, torsoRot: 7.5, headRot: -5.2,
        cloakRot: -18, ribRot: -24, pauldFarRot: 18, pauldNearRot: -14, pauldDy: -1.0,
        tsubaX: -17.6, tsubaY: -15.6, bladeDeg: 22,
        nearHandPos: [2.4, -10.8],
      };
      const skySurge = {
        ...skyCharge,
        hipDx: -0.6, hipDy: 1.1, torsoRot: 1.5, headRot: -1.5,
        cloakRot: -26, ribRot: -34,
        tsubaX: -17.2, tsubaY: -14.8, bladeDeg: 18,
        nearHandPos: [4.2, -10.2],
      };
      const pulse = Math.pow(Math.max(0, Math.sin(uu * TAU * 1.5)), 2);
      let p, waveAmp = 1.75, gustX = -1.35, gustY = -0.65, bowDraw = 0.86, glintBoost = 1.38 + 0.32 * pulse, star = 0.45 + 0.48 * pulse;
      if (uu < 0.62) {
        const chU = uu / 0.62;
        const th = Math.sin(chU * TAU);
        p = {
          ...skyCharge,
          hipDy: skyCharge.hipDy + th * 0.42,
          torsoRot: skyCharge.torsoRot + th * 0.9,
          headRot: skyCharge.headRot - th * 0.45,
          cloakRot: skyCharge.cloakRot + th * 4.2,
          ribRot: skyCharge.ribRot + th * 6.0,
          tsubaY: skyCharge.tsubaY + th * 0.45,
          bladeDeg: skyCharge.bladeDeg + th * 2.0,
          nearHandPos: [skyCharge.nearHandPos[0] + th * 0.5, skyCharge.nearHandPos[1] + th * 0.35],
        };
        bowDraw = 0.84 + 0.12 * (0.5 + 0.5 * th);
      } else if (uu < 0.80) {
        const t = seg(uu, 0.62, 0.80);
        const snap = 1 - Math.pow(1 - t, 2.4);
        p = blendPose(skyCharge, skySurge, snap);
        bowDraw = lerp(0.92, 0.65, snap);
        waveAmp = lerp(1.75, 2.35, snap);
        gustX = lerp(-1.35, -2.20, snap);
        gustY = lerp(-0.65, -1.10, snap);
        glintBoost = 1.72;
        star = 0.90 * (1 - t * 0.3);
      } else {
        const t = smoothstep(0.80, 1.0, uu);
        p = blendPose(skySurge, skyCharge, t);
        bowDraw = lerp(0.65, 0.84, t);
        waveAmp = lerp(2.35, 1.75, t);
        gustX = lerp(-2.20, -1.35, t);
        gustY = lerp(-1.10, -0.65, t);
        glintBoost = lerp(1.52, 1.38, t);
      }
      return {
        ...p,
        bowDraw, bowNocked: true,
        wave: { amp: waveAmp, phase: wallT * 10.6 + phaseShift * TAU, gustX, gustY },
        ribWave: { amp: waveAmp + 0.32, phase: wallT * 13.4 + phaseShift * TAU, gustX: gustX * 1.2, gustY: gustY * 1.15 },
        glintPhase: (uu * 1.8) % 1, glintBoost, castMotes: true, star,
        flash: 0, shakeX: s * 0.10, shakeY: 0,
      };
    }
    if (weaponKind === 'sword') {
      const CH = POSE_TEMPLATES.sword.castChannel;
      const RL = POSE_TEMPLATES.sword.castRelease;
      const surge = Math.sin(uu * TAU);
      const pulse = Math.pow(Math.max(0, Math.sin(uu * TAU * 1.5)), 2);
      // Seamless 240fps channel -> release thrust surge -> channel return
      let p;
      let waveAmp = 1.85;
      let gustX = -1.35;
      let gustY = -0.85;
      let glintBoost = 1.42 + 0.35 * pulse;
      let star = 0.42 + 0.55 * pulse;
      if (uu < 0.62) {
        const chU = uu / 0.62;
        const th = Math.sin(chU * TAU);
        p = {
          ...CH,
          hipDy: CH.hipDy + th * 0.48,
          torsoRot: CH.torsoRot + th * 1.1,
          headRot: CH.headRot - th * 0.5,
          cloakRot: CH.cloakRot + th * 4.5,
          ribRot: CH.ribRot + th * 6.5,
          tsubaY: CH.tsubaY + th * 0.55,
          bladeDeg: CH.bladeDeg + th * 2.0,
        };
      } else if (uu < 0.80) {
        const t = seg(uu, 0.62, 0.80);
        const snap = 1 - Math.pow(1 - t, 2.4);
        p = blendPose(CH, RL, snap * 0.68);
        waveAmp = lerp(1.85, 2.35, snap);
        gustX = lerp(-1.35, -2.10, snap);
        gustY = lerp(-0.85, -1.15, snap);
        glintBoost = 1.75;
        star = 0.85 * (1 - t * 0.35);
      } else {
        const t = smoothstep(0.80, 1.0, uu);
        p = blendPose(blendPose(CH, RL, 0.68), CH, t);
        waveAmp = lerp(2.35, 1.85, t);
        gustX = lerp(-2.10, -1.35, t);
        gustY = lerp(-1.15, -0.85, t);
        glintBoost = lerp(1.55, 1.42, t);
        star = lerp(0.55, 0.42, t);
      }
      return {
        ...p,
        wave: { amp: waveAmp, phase: wallT * 11.4 + phaseShift * TAU, gustX, gustY },
        ribWave: { amp: waveAmp + 0.35, phase: wallT * 14.2 + phaseShift * TAU, gustX: gustX * 1.2, gustY: gustY * 1.15 },
        glintPhase: (uu * 1.8) % 1, glintBoost,
        star,
        castMotes: true, flash: 0, shakeX: surge * 0.12, shakeY: 0,
      };
    }
    if (weaponKind === 'halberd') {
      const CH = POSE_TEMPLATES.halberd.castChannel;
      const RL = POSE_TEMPLATES.halberd.castRelease;
      const pulse = Math.pow(Math.max(0, Math.sin(uu * TAU * 1.5)), 2);
      let p, waveAmp = 1.85, gustX = -1.55, gustY = -0.75, glintBoost = 1.45 + 0.32 * pulse, star = 0.42 + 0.52 * pulse;
      if (uu < 0.62) {
        const chU = uu / 0.62;
        const th = Math.sin(chU * TAU);
        p = {
          ...CH,
          hipDy: CH.hipDy + th * 0.45,
          torsoRot: CH.torsoRot + th * 1.0,
          headRot: CH.headRot - th * 0.5,
          cloakRot: CH.cloakRot + th * 4.5,
          ribRot: CH.ribRot + th * 7.0,
          tsubaY: CH.tsubaY + th * 0.5,
          bladeDeg: CH.bladeDeg + th * 1.8,
        };
      } else if (uu < 0.80) {
        const t = seg(uu, 0.62, 0.80);
        const snap = 1 - Math.pow(1 - t, 2.4);
        p = blendPose(CH, RL, snap * 0.65);
        waveAmp = lerp(1.85, 2.40, snap);
        gustX = lerp(-1.55, -2.25, snap);
        gustY = lerp(-0.75, -1.10, snap);
        glintBoost = 1.75;
        star = 0.88 * (1 - t * 0.35);
      } else {
        const t = smoothstep(0.80, 1.0, uu);
        p = blendPose(blendPose(CH, RL, 0.65), CH, t);
        waveAmp = lerp(2.40, 1.85, t);
        gustX = lerp(-2.25, -1.55, t);
        gustY = lerp(-1.10, -0.75, t);
        glintBoost = lerp(1.55, 1.45, t);
      }
      return {
        ...p,
        wave: { amp: waveAmp, phase: wallT * 11.8 + phaseShift * TAU, gustX, gustY },
        ribWave: { amp: waveAmp + 0.4, phase: wallT * 14.8 + phaseShift * TAU, gustX: gustX * 1.25, gustY: gustY * 1.2 },
        glintPhase: (uu * 1.9) % 1, glintBoost, star,
        castMotes: true, flash: 0, shakeX: s * 0.10, shakeY: 0,
      };
    }
    if (weaponKind === 'arcane_staff' || weaponKind === 'lunar_staff') {
      const S = weaponKind === 'arcane_staff' ? POSE_TEMPLATES.arcaneStaff : POSE_TEMPLATES.lunarStaff;
      const CH = S.channel;
      const RL = weaponKind === 'arcane_staff' ? S.fire : S.pulse;
      const pulse = Math.pow(Math.max(0, Math.sin(uu * TAU * 1.5)), 2);
      let p, waveAmp = 1.85, gustX = -1.45, gustY = -0.82, glintBoost = 1.42 + 0.35 * pulse, star = 0.48 + 0.46 * pulse;
      if (uu < 0.62) {
        const chU = uu / 0.62;
        const th = Math.sin(chU * TAU);
        p = {
          ...CH,
          hipDy: CH.hipDy + th * 0.48,
          torsoRot: CH.torsoRot + th * 1.1,
          headRot: CH.headRot - th * 0.55,
          cloakRot: CH.cloakRot + th * 4.5,
          ribRot: CH.ribRot + th * 6.5,
          tsubaY: CH.tsubaY + th * 0.7,
          bladeDeg: CH.bladeDeg + th * 2.2,
        };
      } else if (uu < 0.80) {
        const t = seg(uu, 0.62, 0.80);
        const snap = 1 - Math.pow(1 - t, 2.4);
        p = blendPose(CH, RL, snap * 0.52);
        waveAmp = lerp(1.85, 2.35, snap);
        gustX = lerp(-1.45, -2.15, snap);
        gustY = lerp(-0.82, -1.15, snap);
        glintBoost = 1.75;
        star = 0.90 * (1 - t * 0.3);
      } else {
        const t = smoothstep(0.80, 1.0, uu);
        p = blendPose(blendPose(CH, RL, 0.52), CH, t);
        waveAmp = lerp(2.35, 1.85, t);
        gustX = lerp(-2.15, -1.45, t);
        gustY = lerp(-1.15, -0.82, t);
        glintBoost = lerp(1.55, 1.42, t);
      }
      return {
        ...p,
        wave: { amp: waveAmp, phase: wallT * 11.6 + phaseShift * TAU, gustX, gustY },
        ribWave: { amp: waveAmp + 0.32, phase: wallT * 14.2 + phaseShift * TAU, gustX: gustX * 1.18, gustY: gustY * 1.15 },
        glintPhase: (uu * 2.0) % 1, glintBoost, castMotes: true, star,
        flash: 0, shakeX: s * 0.08, shakeY: 0,
      };
    }
  }

  if (clip === 'defend') {
    const s = Math.sin(uu * TAU);
    if (isDaggers) {
      return {
        ...BASE,
        hipDx: 1.4, hipDy: 2.0 + s * 0.3, torsoRot: -6.0, headRot: 2.6,
        ffX: OX + 17.5, bfX: OX + 38.8,
        kneeDropF: 0.9, kneeDropB: 0.8,
        cloakRot: 7 + s * 1.5, ribRot: 6 + s * 2.5,
        pauldFarRot: -5, pauldNearRot: 4, pauldDy: 0.3,
        tsubaX: -9.5, tsubaY: -9.5 + s * 0.3, bladeDeg: 40, handUpperOff: 0,
        offX: -9.0, offY: -10.5 + s * 0.3, offBladeDeg: 132, handLowerOff: 0,
        farMode: 'far_outer_down', nearMode: 'high_front',
        wave: { amp: 0.85, phase: wallT * 5.2, gustX: 0.15, gustY: 0.12 },
        ribWave: { amp: 1.0, phase: wallT * 6.5, gustX: 0.15, gustY: 0.08 },
        glintPhase: (uu * 1.5) % 1, glintBoost: 0.85,
        star: 0.25 + 0.30 * (0.5 + 0.5 * s),
        offStar: 0.25 + 0.30 * (0.5 - 0.5 * s),
        flash: 0, shakeX: 0, shakeY: 0,
      };
    }
    if (isBow) {
      return {
        ...BASE,
        hipDx: 1.2, hipDy: 2.4 + s * 0.3, torsoRot: -6.5, headRot: 2.8,
        ffX: OX + 17.4, bfX: OX + 38.8,
        kneeDropF: 1.2, kneeDropB: 1.0,
        cloakRot: 8 + s * 1.5, ribRot: 7 + s * 2.2,
        pauldFarRot: -5, pauldNearRot: 4, pauldDy: 0.3,
        tsubaX: -12.0, tsubaY: -8.8 + s * 0.3, bladeDeg: 0,
        handUpperOff: 0, nearHandPos: [-3.5, -5.8 + s * 0.25],
        farMode: 'far_outer_down', nearMode: 'near_back_down',
        wave: { amp: 0.85, phase: wallT * 5.0, gustX: 0.15, gustY: 0.12 },
        ribWave: { amp: 1.0, phase: wallT * 6.5, gustX: 0.15, gustY: 0.08 },
        glintPhase: 0.55, glintBoost: 0.42, flash: 0, shakeX: 0, shakeY: 0,
      };
    }
    if (isStaff) {
      return {
        ...BASE,
        hipDx: 1.2, hipDy: 1.8 + s * 0.3, torsoRot: -4.8, headRot: 2.2,
        ffX: OX + 19.6, bfX: OX + 37.0,
        kneeDropF: 0.9, kneeDropB: 0.8,
        cloakRot: 6 + s * 1.5, ribRot: 5 + s * 2.2,
        pauldFarRot: -4, pauldNearRot: 3, pauldDy: 0.2,
        tsubaX: -10.8, tsubaY: -9.5 + s * 0.3, bladeDeg: 85,
        handUpperOff: 3.2, handLowerOff: -4.0,
        farMode: 'far_outer_down', nearMode: 'near_back_down',
        wave: { amp: 0.85, phase: wallT * 5.2, gustX: 0.1, gustY: 0.1 },
        ribWave: { amp: 1.0, phase: wallT * 6.5, gustX: 0.1, gustY: 0.08 },
        glintPhase: 0.65, glintBoost: 0.95, star: 0.32 + 0.18 * (0.5 + 0.5 * s),
        wardArc: 0.72 + 0.22 * (0.5 + 0.5 * s),
        flash: 0, shakeX: 0, shakeY: 0,
      };
    }
    if (weaponKind === 'sword') {
      const D = SW.defend;
      return {
        ...D,
        hipDy: D.hipDy + s * 0.32,
        torsoRot: D.torsoRot + s * 0.55,
        headRot: D.headRot - s * 0.30,
        cloakRot: D.cloakRot + s * 1.6,
        ribRot: D.ribRot + s * 2.4,
        tsubaY: D.tsubaY + s * 0.28,
        bladeDeg: D.bladeDeg + s * 1.2,
        wave: { amp: 0.78, phase: wallT * 5.2 + phaseShift * TAU, gustX: 0.14, gustY: 0.14 },
        ribWave: { amp: 0.95, phase: wallT * 6.6 + phaseShift * TAU, gustX: 0.14, gustY: 0.08 },
        glintPhase: (uu * 1.4) % 1, glintBoost: 0.78 + 0.32 * (0.5 + 0.5 * s),
        star: 0.18 + 0.24 * (0.5 + 0.5 * s),
        flash: 0, shakeX: 0, shakeY: 0,
      };
    }
    return {
      ...BASE,
      hipDx: 1.4, hipDy: 2.6 + s * 0.3, torsoRot: -7.5, headRot: 3.4,
      ffX: OX + 16.5, bfX: OX + 38.8,
      kneeDropF: 1.3, kneeDropB: 1.1,
      cloakRot: 8 + s * 1.5, ribRot: 7 + s * 2.5,
      pauldFarRot: -6, pauldNearRot: 5, pauldDy: 0.3,
      tsubaX: isPole ? -6.8 : -9.8, tsubaY: isPole ? -9.5 + s * 0.3 : -10.5 + s * 0.3, bladeDeg: isPole ? 64 : 68,
      farMode: 'far_outer_down', nearMode: 'near_back_down',
      wave: { amp: 0.8, phase: wallT * 5.0, gustX: 0.15, gustY: 0.15 },
      ribWave: { amp: 1.0, phase: wallT * 6.5, gustX: 0.15, gustY: 0.08 },
      glintPhase: 0.55, glintBoost: 0.58,
      star: isPole ? 0.18 + 0.20 * (0.5 + 0.5 * s) : 0,
      flash: 0, shakeX: 0, shakeY: 0,
    };
  }

  if (clip === 'hurt') {
    const k = u < 0.18
      ? easeOutQuad(seg(u, 0.0, 0.18))
      : u < 0.36
        ? 1.0 - seg(u, 0.18, 0.36) * 0.12
        : 0.88 * (1 - smoothstep(0.36, 1.0, u));
    const heelLift = u < 0.55 ? Math.sin(clamp(u / 0.55, 0, 1) * Math.PI) : 0;
    const settle = u > 0.72 ? Math.sin(seg(u, 0.72, 1.0) * Math.PI) * 0.65 : 0;
    return {
      ...BASE,
      hipDx: 4.5 * k, hipDy: 1.3 * k + settle, torsoRot: 14.5 * k, headRot: -6.8 * k,
      ffX: (isStaff ? OX + 22.5 : OX + 20.6) + 2.0 * k,
      ffLift: (isBow || isStaff) ? 0.6 * heelLift : 1.5 * heelLift,
      bfX: (isStaff ? OX + 36.5 : OX + 39.6) + 1.0 * k,
      kneeDropF: 0.5 * k, kneeDropB: 0.8 * k,
      cloakRot: 22 * k, ribRot: 28 * k, pauldFarRot: 11 * k, pauldNearRot: -7 * k, pauldDy: -0.5 * k,
      tsubaX: BASE.tsubaX + 2.4 * k, tsubaY: BASE.tsubaY + 1.8 * k,
      bladeDeg: isBow ? 0 : isDaggers ? (BASE.bladeDeg - 16 * k) : isStaff ? (BASE.bladeDeg - 16 * k) : lerp(BASE.bladeDeg, -6, k),
      ...(isBow && BASE.nearHandPos ? { nearHandPos: [BASE.nearHandPos[0] + 2.2 * k, BASE.nearHandPos[1] + 1.2 * k] } : {}),
      ...(isDaggers ? { offX: BASE.offX - 2.0 * k, offY: BASE.offY + 0.8 * k, offBladeDeg: BASE.offBladeDeg + 14 * k, handUpperOff: 0, handLowerOff: 0 } : {}),
      wave: { amp: 1.7, phase: wallT * 14.5, gustX: 2.0 * k, gustY: -0.45 * k },
      ribWave: { amp: 2.0, phase: wallT * 16.5, gustX: 2.4 * k, gustY: -0.65 * k },
      glintPhase: 0.4, glintBoost: 0.15,
      flash: u < 0.14 ? (1 - u / 0.14) * 0.44 : 0,
      shakeX: u < 0.28 ? Math.sin(u * 130) * 1.1 * (1 - u / 0.28) : 0, shakeY: 0,
    };
  }

  // 10 PERSPECTIVE-SHIFT RONIN MOVES (Cloudia Archive Study — 240fps Continuous + 3D Perspective Swaps)
  if (clip.startsWith('ronin_')) {
    return sampleRoninPerspectiveMove(clip, u, wallT, phaseShift, BASE, restDeg);
  }

  // UNIQUE VICTORY POSES (all 5 heroes!)
  return sampleUniqueVictory(heroId, weaponKind, clipTime, dur, wallT, phaseShift, BASE);
}

function sampleRoninPerspectiveMove(clip, u, wallT, phaseShift, BASE, restDeg) {
  const ph = wallT * 10.5 + phaseShift * TAU;
  const rph = wallT * 13.5 + phaseShift * TAU;
  const mkWave = (amp, gx, gy) => ({ amp, phase: ph, gustX: gx, gustY: gy });
  const mkRib = (amp, gx, gy) => ({ amp, phase: rph, gustX: gx * 1.15, gustY: gy * 1.1 });

  // 0. GRAN RIDE (Adel etc2 — TRUE 240fps Separated-Part Perspective Choreography + Real pixelfx!)
  // Every arm, leg, pauldron, ribbon, cloak, head-angle part, and real steel katana moves independently at 240fps.
  if (clip === 'ronin_gran_ride') {
    const P_STRIDE = {
      ...BASE,
      hipDx: -6.0, hipDy: 3.5, torsoRot: -18, headRot: 14, cloakRot: -22, ribRot: -16,
      pauldFarRot: -12, pauldNearRot: 8, pauldDy: 0.4,
      ffX: OX + 13.0, bfX: OX + 41.5, kneeDropF: 2.6, kneeDropB: 2.0,
      tsubaX: 5.5, tsubaY: 1.8, bladeDeg: -146,
      farMode: 'far_outer_down', nearMode: 'near_back_down',
    };
    const P_TWIST = {
      ...BASE,
      hipDx: -12.0, hipDy: 5.0, torsoRot: -24, headRot: 16, cloakRot: -34, ribRot: -26,
      pauldFarRot: -16, pauldNearRot: 12, pauldDy: 0.6,
      ffX: OX + 11.0, bfX: OX + 38.0, kneeDropF: 3.4, kneeDropB: 2.6,
      tsubaX: 3.5, tsubaY: -8.0, bladeDeg: 148,
      farMode: 'high_front', nearMode: 'near_back_down',
    };
    const P_WRAP_COIL = {
      ...BASE,
      hipDx: -15.5, hipDy: 7.5, torsoRot: -16, headRot: 8, cloakRot: -4, ribRot: -18,
      pauldFarRot: -10, pauldNearRot: 10, pauldDy: 0.8,
      ffX: OX + 11.5, bfX: OX + 34.5, kneeDropF: 4.5, kneeDropB: 4.0,
      tsubaX: 4.0, tsubaY: 2.5, bladeDeg: -158,
      farMode: 'far_outer_down', nearMode: 'near_back_down',
      headPart: 'ronin_head_back', cloakPart: 'ronin_cloak_wrap', capeInFront: true, weaponBehind: true,
    };
    const P_SKY_LAUNCH = {
      ...BASE,
      hipDx: -14.0, hipDy: -18.0, torsoRot: 8, headRot: -5, cloakRot: 62, ribRot: 48,
      pauldFarRot: -26, pauldNearRot: -22, pauldDy: -1.4,
      ffX: OX + 17.0, bfX: OX + 33.0, ffLift: 17, bfLift: 10,
      airLegK: 1.0, airThighRotF: 48, airShinRotF: -64, airThighRotB: -14, airShinRotB: 10,
      tsubaX: 0.5, tsubaY: -23.5, bladeDeg: 4,
      farMode: 'high_front', nearMode: 'high_front',
    };
    const P_AIR_COIL = {
      ...BASE,
      hipDx: -10.5, hipDy: -18.5, torsoRot: -16, headRot: 10, cloakRot: -26, ribRot: -20,
      pauldFarRot: -10, pauldNearRot: 12, pauldDy: 0.2,
      ffX: OX + 18.0, bfX: OX + 32.0, ffLift: 16, bfLift: 17,
      airLegK: 1.0, airThighRotF: 44, airShinRotF: -76, airThighRotB: 26, airShinRotB: -68,
      tsubaX: -9.5, tsubaY: -3.5, bladeDeg: -38,
      farMode: 'far_outer_down', nearMode: 'high_front',
    };
    const P_PLUNGE = {
      ...BASE,
      hipDx: -26.0, hipDy: -4.5, torsoRot: -46, headRot: 36, cloakRot: -18, ribRot: -42,
      pauldFarRot: -22, pauldNearRot: 16, pauldDy: 0.5,
      ffX: OX + 10.0, bfX: OX + 36.0, ffLift: 8, bfLift: 15,
      airLegK: 1.0, airThighRotF: -24, airShinRotF: 28, airThighRotB: -52, airShinRotB: 42,
      tsubaX: -13.5, tsubaY: 2.5, bladeDeg: -32,
      farMode: 'far_outer_down', nearMode: 'high_front',
      headPart: 'ronin_head_topdown', cloakPart: 'ronin_cloak_wings',
    };
    const P_DROP_RECOIL = {
      ...BASE,
      hipDx: -19.5, hipDy: -5.5, torsoRot: -4, headRot: 3, cloakRot: -8, ribRot: -58,
      pauldFarRot: -6, pauldNearRot: 8, pauldDy: -0.2,
      ffX: OX + 14.0, bfX: OX + 34.0, ffLift: 9, bfLift: 2,
      airLegK: 0.72, airThighRotF: 42, airShinRotF: -64, airThighRotB: -6, airShinRotB: 4,
      tsubaX: 5.5, tsubaY: -7.5, bladeDeg: 162,
      farMode: 'high_front', nearMode: 'near_back_down',
      cloakPart: 'ronin_cloak_wings',
    };
    const P_ZANSHIN = {
      ...BASE,
      hipDx: -16.0, hipDy: 4.0, torsoRot: -8, headRot: 6, cloakRot: -36, ribRot: -28,
      pauldFarRot: -6, pauldNearRot: 8, pauldDy: 0.4,
      ffX: OX + 10.5, bfX: OX + 40.5, kneeDropF: 2.8, kneeDropB: 2.4,
      tsubaX: 4.5, tsubaY: -6.5, bladeDeg: 168,
      farMode: 'high_front', nearMode: 'near_back_down',
    };

    let p, shakeX = 0, shakeY = 0, glintBoost = 0.65, glintPhase = (u * 2.2) % 1, wAmp = 1.6, gX = -1.6, gY = -0.5;
    if (u < 0.08) {
      // Beat 0: Low forward anticipation stride
      p = blendPose(BASE, P_STRIDE, easeOutQuad(seg(u, 0.00, 0.08)));
      wAmp = 1.4; gX = -1.8;
    } else if (u < 0.16) {
      // Beat 1: Cross-body twist wind-up (katana sweeps cleanly from low-right up behind shoulder!)
      p = blendPose(P_STRIDE, P_TWIST, smoothstep(0.08, 0.16, u));
      wAmp = 1.7; gX = -2.2;
    } else if (u < 0.31) {
      // Beat 2: Deep Crouching Back-Turn Cape-Wrap (head swaps to ronin_head_back, cloak swaps to ronin_cloak_wrap IN FRONT!)
      const k = seg(u, 0.16, 0.31);
      const settle = easeOutQuad(clamp(k * 2.2, 0, 1));
      p = blendPose(P_TWIST, P_WRAP_COIL, settle);
      p.headPart = settle > 0.32 ? 'ronin_head_back' : null;
      p.cloakPart = settle > 0.32 ? 'ronin_cloak_wrap' : null;
      p.capeInFront = settle > 0.32;
      p.weaponBehind = settle > 0.32;
      // Elastic tension compression + pre-launch tremble
      const coil = smoothstep(0.25, 0.95, k);
      p.hipDy += coil * 1.4;
      if (k > 0.72) shakeX = Math.sin(u * 380) * 0.65 * seg(k, 0.72, 1.0);
      wAmp = 2.0; gX = -2.4; gY = -0.4;
    } else if (u < 0.48) {
      // Beat 3: Explosive Tall Vertical Sky Launch — arms reach straight up overhead, katana slashes overhead arc!
      const k = seg(u, 0.31, 0.48);
      const launch = easeOutQuad(clamp(k * 1.45, 0, 1));
      p = blendPose(P_WRAP_COIL, P_SKY_LAUNCH, launch);
      p.headPart = null;
      p.cloakPart = null;
      p.capeInFront = false;
      p.weaponBehind = false;
      // Real continuous overhead katana sweep during takeoff!
      p.bladeDeg = lerp(155, 4, easeOutQuad(clamp(k * 1.7, 0, 1)));
      p.hipDy = lerp(7.5, -18.5, easeOutQuad(clamp(k * 1.35, 0, 1))) - Math.sin(k * Math.PI) * 2.0;
      if (k > 0.16 && k < 0.40) {
        shakeX = Math.sin(u * 420) * 0.85;
        shakeY = Math.cos(u * 370) * 0.60;
      }
      wAmp = 2.2; gX = -0.8; gY = 2.4; glintBoost = 1.45;
    } else if (u < 0.61) {
      // Beat 4: Tight Mid-Air Diagonal Coil — knees tucked high, katana slicing down-left across knees!
      const k = smoothstep(0.48, 0.61, u);
      p = blendPose(P_SKY_LAUNCH, P_AIR_COIL, k);
      p.hipDy = lerp(-21.5, -18.5, k) - Math.sin(k * Math.PI) * 2.0;
      wAmp = 1.8; gX = -1.4; gY = 0.8;
    } else if (u < 0.77) {
      // Beat 5: Top-Down Foreshortened Diving Plunge — ronin_head_topdown + ronin_cloak_wings + full-extension plunge thrust!
      const k = seg(u, 0.61, 0.77);
      const dive = easeOutQuad(clamp(k * 1.85, 0, 1));
      p = blendPose(P_AIR_COIL, P_PLUNGE, dive);
      p.headPart = dive > 0.25 ? 'ronin_head_topdown' : null;
      p.cloakPart = dive > 0.25 ? 'ronin_cloak_wings' : null;
      p.capeInFront = false;
      // Sharp 65ms impact hit-stop shiver at bottom of plunge
      if (k >= 0.42 && k <= 0.68) {
        const imp = 1 - seg(k, 0.42, 0.68);
        shakeX = Math.sin(u * 440) * 1.15 * imp;
        shakeY = Math.cos(u * 390) * 0.90 * imp;
      }
      wAmp = 2.6; gX = -2.2; gY = -2.6; glintBoost = 1.65;
    } else if (u < 0.87) {
      // Beat 6: Upright Air-Drop Recoil with Cloak Flared Straight UP (ronin_cloak_wings!) + blade swinging back to shoulder!
      const k = seg(u, 0.77, 0.87);
      p = blendPose(P_PLUNGE, P_DROP_RECOIL, easeOutQuad(k));
      p.headPart = k < 0.22 ? 'ronin_head_topdown' : null;
      p.cloakPart = 'ronin_cloak_wings';
      p.hipDy = lerp(-4.5, -1.0, k) - Math.sin(k * Math.PI) * 5.0;
      wAmp = 2.5; gX = -0.5; gY = -3.0;
    } else if (u < 0.95) {
      // Beat 7: Heroic Wide Landing Zanshin with cushioned knee impact absorption!
      const k = seg(u, 0.87, 0.95);
      p = blendPose(P_DROP_RECOIL, P_ZANSHIN, easeOutQuad(k));
      p.cloakPart = k < 0.20 ? 'ronin_cloak_wings' : null;
      const bounce = Math.sin(k * Math.PI) * 2.2;
      p.hipDy = P_ZANSHIN.hipDy + bounce;
      wAmp = 1.25; gX = -1.4; gY = -0.4;
    } else {
      // Beat 8: Snappy recovery back into exact 1:1 Idle Guard!
      const k = smoothstep(0.95, 1.00, u);
      p = blendPose(P_ZANSHIN, BASE, k);
      p.hipDy = lerp(P_ZANSHIN.hipDy, 0, k) - Math.sin(k * Math.PI) * 2.5;
      wAmp = 0.85; gX = -0.4;
    }
    return {
      ...p,
      flash: 0, shakeX, shakeY, glintBoost, glintPhase,
      wave: mkWave(wAmp, gX, gY),
      ribWave: mkRib(wAmp * 1.15, gX, gY),
    };
  }

  // 1. VOID DRAW (Vergil) — Deep crouch -> 360° horizontal ring smear wrapping torso -> calm sheath
  if (clip === 'ronin_void_draw') {
    const P_CROUCH = {
      ...BASE, hipDx: 4, hipDy: 7.5, torsoRot: -26, headRot: 18, cloakRot: -14, ribRot: -10,
      ffX: OX + 15.5, bfX: OX + 42.0, kneeDropF: 4.0, kneeDropB: 3.5,
      tsubaX: 7.5, tsubaY: 3.2, bladeDeg: -162, farMode: 'far_outer_down', nearMode: 'near_back_down',
      bodyScaleX: 1.06, bodyScaleY: 0.90,
    };
    const P_DRAW = {
      ...BASE, hipDx: -14, hipDy: 5.0, torsoRot: -34, headRot: 24, cloakRot: -44, ribRot: -38,
      ffX: OX + 11.0, bfX: OX + 41.0, kneeDropF: 3.2, kneeDropB: 2.2,
      tsubaX: -12.5, tsubaY: -2.0, bladeDeg: -8, farMode: 'far_outer_down', nearMode: 'high_front',
      bodyScaleX: 1.10, bodyScaleY: 0.92, weaponScaleX: 1.32, weaponScaleY: 0.80,
    };
    const P_SHEATH = {
      ...BASE, hipDx: -4, hipDy: 1.5, torsoRot: -6, headRot: 4, cloakRot: -10, ribRot: -8,
      ffX: OX + 19.0, bfX: OX + 38.0, kneeDropF: 0.8, kneeDropB: 0.6,
      tsubaX: 6.0, tsubaY: 2.0, bladeDeg: -158, farMode: 'far_outer_down', nearMode: 'near_back_down',
    };
    let p, wrapSmear = null, blitzStreak = null, flash = 0, glintBoost = 0.25, glintPhase = 0.5, shakeX = 0, shakeY = 0;
    if (u < 0.28) {
      p = blendPose(BASE, P_CROUCH, smoothstep(0, 0.28, u));
      glintBoost = 0.9 * seg(u, 0.12, 0.28); glintPhase = 0.15 + seg(u, 0.12, 0.28) * 0.7;
    } else if (u < 0.42) {
      p = { ...P_CROUCH };
      glintBoost = 1.8; glintPhase = 0.85;
    } else if (u < 0.58) {
      const k = easeOutQuad(seg(u, 0.42, 0.58));
      p = blendPose(P_CROUCH, P_DRAW, k);
      const sm = Math.sin(seg(u, 0.42, 0.58) * Math.PI);
      wrapSmear = { mode: 'ring', palette: 'void', rx: 38, ry: 12.5, tiltDeg: -7, thick: 7.5, startDeg: -170, endDeg: 175, intensity: 1.25 * sm, sparks: 10, seed: 11, ox: -2, oy: -4 };
      flash = sm * 0.08; shakeX = (Math.sin(u * 190) * 1.4) * sm;
    } else if (u < 0.74) {
      const k = seg(u, 0.58, 0.74);
      p = { ...P_DRAW };
      wrapSmear = { mode: 'ring', palette: 'void', rx: 40, ry: 12, tiltDeg: -7, thick: 5.0 * (1 - k), startDeg: -150, endDeg: 170, intensity: 0.72 * (1 - k), sparks: 6, seed: 12, ox: -2, oy: -4 };
      glintBoost = 1.4 * (1 - k);
    } else if (u < 0.88) {
      p = blendPose(P_DRAW, P_SHEATH, smoothstep(0.74, 0.88, u));
      glintBoost = 1.6 * Math.sin(seg(u, 0.74, 0.88) * Math.PI); glintPhase = seg(u, 0.74, 0.88);
    } else {
      p = blendPose(P_SHEATH, BASE, smoothstep(0.88, 1.0, u));
    }
    return { ...p, wrapSmear, blitzStreak, flash, glintBoost, glintPhase, shakeX, shakeY, wave: mkWave(1.6, -1.8, -0.5), ribWave: mkRib(1.9, -2.1, -0.6) };
  }

  // 2. BLITZ GALE (Blademaster Beyland / Adel) — Horizontal rocket-dash streak -> back-turned stop-cut
  if (clip === 'ronin_blitz_gale') {
    const P_COIL = {
      ...BASE, hipDx: 10, hipDy: 6.5, torsoRot: -28, headRot: 22, cloakRot: -22, ribRot: -18,
      ffX: OX + 22, bfX: OX + 46, kneeDropF: 3.5, kneeDropB: 3.0,
      tsubaX: 6.0, tsubaY: 1.0, bladeDeg: -170,
    };
    const P_BLITZ = {
      ...BASE, hipDx: -20, hipDy: 2.5, torsoRot: -58, headRot: 44, cloakRot: -62, ribRot: -58,
      ffX: OX + 10, bfX: OX + 39, ffLift: 3.5, bfLift: 5.0, airLegK: 0.65,
      tsubaX: -14.0, tsubaY: -4.0, bladeDeg: 4, farMode: 'far_outer_down', nearMode: 'high_front',
      bodyScaleX: 1.22, bodyScaleY: 0.78, weaponScaleX: 1.45, weaponScaleY: 0.72,
    };
    const P_STOP = {
      ...BASE, hipDx: -14, hipDy: 3.5, torsoRot: 14, headRot: -10, cloakRot: 28, ribRot: -26,
      ffX: OX + 12, bfX: OX + 36, kneeDropF: 2.4, kneeDropB: 1.8,
      tsubaX: 9.5, tsubaY: -1.5, bladeDeg: -162, backTurn: 1, capeInFront: true,
    };
    let p, wrapSmear = null, blitzStreak = null, flash = 0, shakeX = 0;
    if (u < 0.22) {
      p = blendPose(BASE, P_COIL, smoothstep(0, 0.22, u));
    } else if (u < 0.52) {
      const k = easeOutQuad(seg(u, 0.22, 0.52));
      p = blendPose(P_COIL, P_BLITZ, Math.min(1, k * 1.4));
      const strI = Math.sin(seg(u, 0.22, 0.52) * Math.PI);
      blitzStreak = { dirX: 1, dirY: 0.04, len: 56, spread: 9.5, bands: 9, intensity: 1.25 * strI, palette: 'silver', ox: 6, oy: -5 };
      flash = 0.07 * strI; shakeX = Math.sin(u * 210) * 1.3 * strI;
    } else if (u < 0.76) {
      const k = easeOutQuad(seg(u, 0.52, 0.64));
      p = blendPose(P_BLITZ, P_STOP, k);
      p.backTurn = k > 0.35 ? 1 : 0;
      p.capeInFront = k > 0.35;
      const sm = u < 0.68 ? Math.sin(seg(u, 0.52, 0.68) * Math.PI) : 0;
      if (sm > 0.05) wrapSmear = { mode: 'ring', palette: 'crimson', rx: 32, ry: 9, tiltDeg: 6, thick: 6.5, startDeg: -120, endDeg: 145, intensity: 1.1 * sm, sparks: 8, seed: 22, ox: -2, oy: -4 };
    } else {
      const k = smoothstep(0.76, 1.0, u);
      p = blendPose(P_STOP, BASE, k);
      p.backTurn = k < 0.42 ? 1 : 0;
      p.capeInFront = k < 0.42;
    }
    return { ...p, wrapSmear, blitzStreak, flash, shakeX, shakeY: 0, glintPhase: u, glintBoost: 0.85, wave: mkWave(2.2, 2.8, -0.6), ribWave: mkRib(2.5, 3.0, -0.7) };
  }

  // 3. CRIMSON SPIN (A2 / Adel) — Full 180° back-turn mid-swing with cloak sweeping IN FRONT of chest
  if (clip === 'ronin_crimson_spin') {
    const P_WIND = {
      ...BASE, hipDx: 6, hipDy: 3.0, torsoRot: 18, headRot: -12, cloakRot: -22, ribRot: -16,
      ffX: OX + 20, bfX: OX + 40, tsubaX: 8.5, tsubaY: -8.5, bladeDeg: 132,
    };
    const P_BACK = {
      ...BASE, hipDx: -10, hipDy: 4.5, torsoRot: -16, headRot: 8, cloakRot: 36, ribRot: 24,
      ffX: OX + 13, bfX: OX + 37, kneeDropF: 2.8, kneeDropB: 2.2,
      tsubaX: -12.5, tsubaY: -3.0, bladeDeg: -10, backTurn: 1, capeInFront: true,
    };
    const P_FOLLOW = {
      ...BASE, hipDx: -12, hipDy: 3.0, torsoRot: -22, headRot: 16, cloakRot: -48, ribRot: -42,
      ffX: OX + 12, bfX: OX + 39, kneeDropF: 2.2, kneeDropB: 1.6,
      tsubaX: -11.5, tsubaY: 1.5, bladeDeg: -26, backTurn: 0, capeInFront: false,
    };
    let p, wrapSmear = null, flash = 0, shakeX = 0;
    if (u < 0.24) {
      p = blendPose(BASE, P_WIND, smoothstep(0, 0.24, u));
    } else if (u < 0.56) {
      const k = easeOutQuad(seg(u, 0.24, 0.56));
      p = blendPose(P_WIND, P_BACK, k);
      p.backTurn = k > 0.28 ? 1 : 0;
      p.capeInFront = k > 0.28;
      p.weaponBehind = k > 0.25 && k < 0.52;
      const sm = Math.sin(seg(u, 0.28, 0.56) * Math.PI);
      wrapSmear = { mode: 'ring', palette: 'crimson', rx: 38, ry: 11, tiltDeg: -4, thick: 8.2, startDeg: -165, endDeg: 168, intensity: 1.25 * sm, sparks: 10, seed: 31, ox: -3, oy: -4 };
      flash = 0.07 * sm; shakeX = Math.sin(u * 180) * 1.4 * sm;
    } else if (u < 0.78) {
      const k = smoothstep(0.56, 0.78, u);
      p = blendPose(P_BACK, P_FOLLOW, k);
      p.backTurn = k < 0.45 ? 1 : 0;
      p.capeInFront = k < 0.45;
      if (k < 0.5) wrapSmear = { mode: 'ring', palette: 'crimson', rx: 36, ry: 10, tiltDeg: -4, thick: 4.5 * (1 - k * 2), startDeg: -130, endDeg: 150, intensity: 0.75 * (1 - k * 2), sparks: 5, seed: 32, ox: -3, oy: -4 };
    } else {
      p = blendPose(P_FOLLOW, BASE, smoothstep(0.78, 1.0, u));
    }
    return { ...p, wrapSmear, flash, shakeX, shakeY: 0, glintPhase: u, glintBoost: 1.0, wave: mkWave(2.1, -2.4, -0.5), ribWave: mkRib(2.4, -2.8, -0.6) };
  }

  // 4. RISING DRAGON (Nero / Genmusha Kyle) — Deep coil -> explosive leaping floor-to-sky crescent -> cape-up drop
  if (clip === 'ronin_rising_dragon') {
    const P_COIL = {
      ...BASE, hipDx: -4, hipDy: 7.5, torsoRot: -32, headRot: 22, cloakRot: -16, ribRot: -14,
      ffX: OX + 16, bfX: OX + 40, kneeDropF: 4.2, kneeDropB: 3.8,
      tsubaX: 6.5, tsubaY: 4.5, bladeDeg: -142, bodyScaleY: 0.90,
    };
    const P_APEX = {
      ...BASE, hipDx: -12, hipDy: -21.0, torsoRot: 22, headRot: -14, cloakRot: -88, ribRot: -82,
      ffX: OX + 16, bfX: OX + 33, ffLift: 16, bfLift: 19, airLegK: 0.88,
      tsubaX: -6.5, tsubaY: -14.5, bladeDeg: 98, farMode: 'high_front', nearMode: 'high_front',
      bodyScaleX: 0.94, bodyScaleY: 1.08,
    };
    const P_DROP = {
      ...BASE, hipDx: -8, hipDy: 4.5, torsoRot: -18, headRot: 12, cloakRot: -115, ribRot: -102,
      ffX: OX + 14, bfX: OX + 38, kneeDropF: 3.4, kneeDropB: 2.8,
      tsubaX: -9.5, tsubaY: -6.5, bladeDeg: 55, bodyScaleY: 0.88,
    };
    let p, wrapSmear = null, flash = 0, shakeY = 0;
    if (u < 0.22) {
      p = blendPose(BASE, P_COIL, smoothstep(0, 0.22, u));
    } else if (u < 0.56) {
      const k = easeOutQuad(seg(u, 0.22, 0.56));
      p = blendPose(P_COIL, P_APEX, k);
      const sm = Math.sin(seg(u, 0.24, 0.56) * Math.PI);
      wrapSmear = { mode: 'vertical', palette: 'crimson', rx: 24, ry: 34, startDeg: 135, endDeg: -105, thick: 9.2, intensity: 1.28 * sm, ox: -8, oy: 4 };
      flash = 0.08 * sm; shakeY = -1.2 * sm;
    } else if (u < 0.78) {
      const k = smoothstep(0.56, 0.78, u);
      p = blendPose(P_APEX, P_DROP, k * k);
      if (k < 0.45) wrapSmear = { mode: 'vertical', palette: 'gold', rx: 23, ry: 32, startDeg: 120, endDeg: -95, thick: 5.0 * (1 - k * 2), intensity: 0.65 * (1 - k * 2), ox: -8, oy: 4 };
    } else {
      p = blendPose(P_DROP, BASE, smoothstep(0.78, 1.0, u));
    }
    return { ...p, wrapSmear, flash, shakeX: 0, shakeY, glintPhase: u, glintBoost: 1.1, wave: mkWave(2.3, -1.6, -2.4), ribWave: mkRib(2.6, -1.8, -2.6) };
  }

  // 5. CYCLONE VORTEX (Levi / Godhunter Shin) — Tucked mid-air 360° beyblade spin + concentric double ring
  if (clip === 'ronin_cyclone_vortex') {
    const P_LAUNCH = {
      ...BASE, hipDx: -4, hipDy: 6.0, torsoRot: -22, headRot: 14, cloakRot: -18, ribRot: -14,
      ffX: OX + 17, bfX: OX + 39, kneeDropF: 3.2, kneeDropB: 2.8, tsubaX: -8, tsubaY: -3, bladeDeg: 12,
    };
    const P_LAND = {
      ...BASE, hipDx: -10, hipDy: 5.5, torsoRot: -24, headRot: 16, cloakRot: -58, ribRot: -52,
      ffX: OX + 13, bfX: OX + 39, kneeDropF: 3.4, kneeDropB: 2.6, tsubaX: -11, tsubaY: 1, bladeDeg: -22,
    };
    let p, wrapSmear = null, flash = 0, shakeX = 0;
    if (u < 0.16) {
      p = blendPose(BASE, P_LAUNCH, smoothstep(0, 0.16, u));
    } else if (u < 0.76) {
      const su = seg(u, 0.16, 0.76);
      const lift = Math.sin(su * Math.PI);
      const turns = su * 2.0; // 2 full 360° spins!
      const phase = turns % 1;
      const isBack = phase > 0.25 && phase < 0.75;
      p = {
        ...BASE,
        hipDx: lerp(-4, -14, su),
        hipDy: -16.5 * lift - 2,
        torsoRot: -22 + Math.sin(turns * TAU) * 28,
        headRot: -Math.sin(turns * TAU) * 14,
        cloakRot: isBack ? 42 : -62,
        ribRot: isBack ? 32 : -55,
        ffX: OX + 22, bfX: OX + 33, ffLift: 14 * lift, bfLift: 16 * lift, airLegK: 0.92,
        tsubaX: Math.cos(turns * TAU) * -12,
        tsubaY: -4 + Math.sin(turns * TAU) * 5,
        bladeDeg: (turns * 360) % 360,
        backTurn: isBack ? 1 : 0,
        capeInFront: isBack,
        weaponBehind: phase > 0.35 && phase < 0.65,
        bodyScaleX: 0.92, bodyScaleY: 0.88,
      };
      const sm = Math.sin(su * Math.PI);
      wrapSmear = { mode: 'ring', palette: 'void', rx: 34, ry: 13.5, tiltDeg: -10, thick: 7.0, startDeg: -178, endDeg: 178, doubleRing: true, intensity: 1.25 * (0.35 + 0.65 * sm), sparks: 12, seed: Math.floor(su * 12), ox: 0, oy: -4 };
      flash = 0.06 * sm; shakeX = Math.sin(u * 240) * 1.1 * sm;
    } else if (u < 0.88) {
      p = blendPose(P_LAUNCH, P_LAND, smoothstep(0.76, 0.88, u));
    } else {
      p = blendPose(P_LAND, BASE, smoothstep(0.88, 1.0, u));
    }
    return { ...p, wrapSmear, flash, shakeX, shakeY: 0, glintPhase: (u * 3) % 1, glintBoost: 1.2, wave: mkWave(2.4, -2.5, -1.0), ribWave: mkRib(2.6, -2.8, -1.2) };
  }

  // 6. X-CROSS FANG (Blazeblade Shin) — Airborne back-turn tuck -> blazing twin diagonal X-slash
  if (clip === 'ronin_xcross_fang') {
    const P_TUCK = {
      ...BASE, hipDx: -8, hipDy: -16.5, torsoRot: 12, headRot: -6, cloakRot: 34, ribRot: 26,
      ffX: OX + 22, bfX: OX + 34, ffLift: 15, bfLift: 17, airLegK: 0.90,
      tsubaX: -9, tsubaY: -8, bladeDeg: 42, backTurn: 1, capeInFront: true, bodyScaleY: 0.90,
    };
    const P_SPLIT = {
      ...BASE, hipDx: -14, hipDy: -14.0, torsoRot: -18, headRot: 12, cloakRot: -68, ribRot: -58,
      ffX: OX + 18, bfX: OX + 36, ffLift: 13, bfLift: 15, airLegK: 0.85,
      tsubaX: -12, tsubaY: 1, bladeDeg: -38, backTurn: 0, capeInFront: false,
    };
    const P_LAND = {
      ...BASE, hipDx: -10, hipDy: 5.5, torsoRot: -20, headRot: 14, cloakRot: -88, ribRot: -78,
      ffX: OX + 14, bfX: OX + 38, kneeDropF: 3.5, kneeDropB: 2.8, tsubaX: -10, tsubaY: 2, bladeDeg: -26,
    };
    let p, wrapSmear = null, flash = 0, shakeX = 0, shakeY = 0;
    if (u < 0.30) {
      const k = easeOutQuad(seg(u, 0, 0.30));
      p = blendPose(BASE, P_TUCK, k);
      p.backTurn = k > 0.35 ? 1 : 0;
      p.capeInFront = k > 0.35;
    } else if (u < 0.62) {
      const k = easeOutQuad(seg(u, 0.30, 0.62));
      p = blendPose(P_TUCK, P_SPLIT, k);
      p.backTurn = k < 0.45 ? 1 : 0;
      p.capeInFront = k < 0.45;
      const sm = Math.sin(seg(u, 0.32, 0.62) * Math.PI);
      wrapSmear = { mode: 'cross', palette: 'crimson', angleA: -38, angleB: 38, len: 36, thick: 5.8, intensity: 1.30 * sm, ox: -8, oy: -4 };
      flash = 0.09 * sm; shakeX = Math.sin(u * 200) * 1.5 * sm; shakeY = Math.cos(u * 180) * 1.2 * sm;
    } else if (u < 0.82) {
      p = blendPose(P_SPLIT, P_LAND, smoothstep(0.62, 0.82, u));
    } else {
      p = blendPose(P_LAND, BASE, smoothstep(0.82, 1.0, u));
    }
    return { ...p, wrapSmear, flash, shakeX, shakeY, glintPhase: u, glintBoost: 1.15, wave: mkWave(2.2, -2.0, -1.8), ribWave: mkRib(2.5, -2.2, -2.0) };
  }

  // 7. INVERTED MOON (Mikasa / Logia) — Genuine upside-down mid-air somersault flip + descending moon crescent
  if (clip === 'ronin_inverted_moon') {
    const P_VAULT = {
      ...BASE, hipDx: -4, hipDy: 5.5, torsoRot: -26, headRot: 18, cloakRot: -20, ribRot: -16,
      ffX: OX + 16, bfX: OX + 40, kneeDropF: 3.4, kneeDropB: 2.8, tsubaX: -8, tsubaY: -2, bladeDeg: 18,
    };
    const P_LAND = {
      ...BASE, hipDx: -14, hipDy: 5.0, torsoRot: -22, headRot: 16, cloakRot: -92, ribRot: -80,
      ffX: OX + 12, bfX: OX + 38, kneeDropF: 3.5, kneeDropB: 2.6, tsubaX: -12, tsubaY: 2, bladeDeg: -24,
    };
    let p, wrapSmear = null, flash = 0, shakeY = 0;
    if (u < 0.16) {
      p = blendPose(BASE, P_VAULT, smoothstep(0, 0.16, u));
    } else if (u < 0.72) {
      const su = seg(u, 0.16, 0.72);
      const lift = Math.sin(su * Math.PI);
      const flipDeg = -360 * smoothstep(0.04, 0.96, su); // Full inverted 180° at apex -> 360°!
      const isInverted = su > 0.25 && su < 0.75;
      p = {
        ...BASE,
        hipDx: lerp(-4, -14, su),
        hipDy: -18.0 * lift - 1,
        torsoRot: flipDeg,
        headRot: flipDeg * 0.92,
        cloakRot: flipDeg - 48,
        ribRot: flipDeg - 54,
        ffX: OX + 24, bfX: OX + 32, ffLift: 16 * lift, bfLift: 18 * lift, airLegK: 0.95,
        tsubaX: -9 * Math.cos(flipDeg * Math.PI / 180),
        tsubaY: -8 - 6 * Math.sin(flipDeg * Math.PI / 180),
        bladeDeg: flipDeg + 45,
        bodyScaleX: isInverted ? 0.94 : 1.0, bodyScaleY: isInverted ? 0.92 : 1.0,
      };
      if (su > 0.20 && su < 0.88) {
        const sm = Math.sin(seg(su, 0.20, 0.88) * Math.PI);
        wrapSmear = { mode: 'vertical', palette: 'gold', rx: 28, ry: 27, startDeg: -165, endDeg: 115, thick: 8.8, intensity: 1.25 * sm, ox: -4, oy: -4 };
        flash = 0.07 * sm;
      }
    } else if (u < 0.86) {
      p = blendPose(P_VAULT, P_LAND, smoothstep(0.72, 0.86, u));
      shakeY = 1.4 * Math.sin(seg(u, 0.72, 0.86) * Math.PI);
    } else {
      p = blendPose(P_LAND, BASE, smoothstep(0.86, 1.0, u));
    }
    return { ...p, wrapSmear, flash, shakeX: 0, shakeY, glintPhase: u, glintBoost: 1.0, wave: mkWave(2.4, -1.8, -2.5), ribWave: mkRib(2.8, -2.0, -2.8) };
  }

  // 8. SKY-PLUNGE SLAM (Adel / Garland) — High hang blade straight up -> vertical speed-ribbon drop -> top-down compressed slam
  if (clip === 'ronin_sky_plunge') {
    const P_HANG = {
      ...BASE, hipDx: -4, hipDy: -16.5, torsoRot: 10, headRot: -6, cloakRot: -45, ribRot: -40,
      ffX: OX + 20, bfX: OX + 34, ffLift: 13, bfLift: 15, airLegK: 0.85,
      tsubaX: -3.5, tsubaY: -10.5, bladeDeg: 90, farMode: 'high_front', nearMode: 'high_front',
      weaponScaleX: 0.85, weaponScaleY: 1.04,
    };
    const P_PLUNGE = {
      ...BASE, hipDx: -12, hipDy: -3.0, torsoRot: -36, headRot: 26, cloakRot: -118, ribRot: -108,
      ffX: OX + 16, bfX: OX + 36, ffLift: 5, bfLift: 8, airLegK: 0.65,
      tsubaX: -10.5, tsubaY: 2.5, bladeDeg: -82, weaponScaleX: 0.82, weaponScaleY: 1.18,
    };
    const P_SLAM = {
      ...BASE, hipDx: -14, hipDy: 8.5, torsoRot: -44, headRot: 32, cloakRot: -105, ribRot: -92,
      ffX: OX + 12, bfX: OX + 40, kneeDropF: 4.5, kneeDropB: 4.0,
      tsubaX: -12.0, tsubaY: 5.5, bladeDeg: -38, bodyScaleX: 1.12, bodyScaleY: 0.82, capeInFront: true,
    };
    let p, wrapSmear = null, blitzStreak = null, flash = 0, shakeY = 0, victoryFx = null;
    if (u < 0.26) {
      p = blendPose(BASE, P_HANG, easeOutQuad(seg(u, 0, 0.26)));
    } else if (u < 0.42) {
      p = { ...P_HANG, hipDy: P_HANG.hipDy + Math.sin(u * 40) * 0.6 };
    } else if (u < 0.60) {
      const k = seg(u, 0.42, 0.60);
      p = blendPose(P_HANG, P_PLUNGE, k * k);
      blitzStreak = { dirX: 0.12, dirY: -1, len: 42, spread: 9, bands: 8, intensity: 1.25, palette: 'crimson', ox: -2, oy: -10 };
      wrapSmear = { mode: 'vertical', palette: 'crimson', rx: 16, ry: 30, startDeg: -100, endDeg: 95, thick: 9.0, intensity: 1.15 * Math.sin(k * Math.PI), ox: -10, oy: 2 };
    } else if (u < 0.80) {
      const k = easeOutQuad(seg(u, 0.60, 0.70));
      p = blendPose(P_PLUNGE, P_SLAM, k);
      const imp = u < 0.74 ? Math.sin(seg(u, 0.60, 0.74) * Math.PI) : 0;
      flash = 0.08 * imp; shakeY = 2.2 * imp;
      victoryFx = { type: 'ground_plant', prog: seg(u, 0.60, 0.80), x: OX + 28 + p.hipDx - 14 };
    } else {
      p = blendPose(P_SLAM, BASE, smoothstep(0.80, 1.0, u));
    }
    return { ...p, wrapSmear, blitzStreak, flash, shakeX: 0, shakeY, victoryFx, glintPhase: u, glintBoost: 1.2, wave: mkWave(2.3, -1.2, -3.2), ribWave: mkRib(2.6, -1.4, -3.4) };
  }

  // 9. GROUND-HUG LUNGE (Samurai Megius / Kohaku) — Floor-skimming lunge + foreshortened lance blade + twin silver arcs
  if (clip === 'ronin_ground_lunge') {
    const P_LOW = {
      ...BASE, hipDx: 6, hipDy: 7.5, torsoRot: -34, headRot: 26, cloakRot: -26, ribRot: -22,
      ffX: OX + 17, bfX: OX + 43, kneeDropF: 4.2, kneeDropB: 3.6,
      tsubaX: 5.5, tsubaY: 2.0, bladeDeg: 10, bodyScaleY: 0.88,
    };
    const P_LUNGE = {
      ...BASE, hipDx: -20, hipDy: 6.0, torsoRot: -48, headRot: 36, cloakRot: -58, ribRot: -54,
      ffX: OX + 8, bfX: OX + 43, kneeDropF: 3.8, kneeDropB: 3.2,
      tsubaX: -14.5, tsubaY: -1.0, bladeDeg: 2, farMode: 'far_outer_down', nearMode: 'high_front',
      bodyScaleX: 1.18, bodyScaleY: 0.84, weaponScaleX: 1.52, weaponScaleY: 0.70,
    };
    let p, wrapSmear = null, blitzStreak = null, flash = 0, shakeX = 0;
    if (u < 0.24) {
      p = blendPose(BASE, P_LOW, smoothstep(0, 0.24, u));
    } else if (u < 0.56) {
      const k = easeOutQuad(seg(u, 0.24, 0.52));
      p = blendPose(P_LOW, P_LUNGE, k);
      const sm = Math.sin(seg(u, 0.26, 0.56) * Math.PI);
      blitzStreak = { dirX: 1, dirY: 0, len: 50, spread: 7, bands: 7, intensity: 1.15 * sm, palette: 'silver', ox: 4, oy: -2 };
      wrapSmear = { mode: 'ring', palette: 'silver', rx: 38, ry: 8, tiltDeg: 0, thick: 5.8, doubleRing: true, startDeg: -145, endDeg: 155, intensity: 1.18 * sm, sparks: 9, seed: 91, ox: -6, oy: -2 };
      flash = 0.08 * sm; shakeX = -1.6 * sm;
    } else if (u < 0.74) {
      p = { ...P_LUNGE };
    } else {
      p = blendPose(P_LUNGE, BASE, smoothstep(0.74, 1.0, u));
    }
    return { ...p, wrapSmear, blitzStreak, flash, shakeX, shakeY: 0, glintPhase: u, glintBoost: 1.3, wave: mkWave(2.1, 2.6, -0.4), ribWave: mkRib(2.4, 2.8, -0.5) };
  }

  // 10. HEAVEN'S VERDICT (Adel Ether Driver Ult) — Skyward vertical charge -> blink-dash -> back-turn pause -> top-down kneeling sheath
  const P_SKY = {
    ...BASE, hipDx: 2, hipDy: 3.0, torsoRot: 6, headRot: -10, cloakRot: -32, ribRot: -26,
    ffX: OX + 17, bfX: OX + 39, tsubaX: -2.0, tsubaY: -10.5, bladeDeg: 90,
    farMode: 'high_front', nearMode: 'high_front', weaponScaleY: 1.04,
  };
  const P_DASH = {
    ...BASE, hipDx: -20, hipDy: 3.0, torsoRot: -54, headRot: 40, cloakRot: -64, ribRot: -58,
    ffX: OX + 10, bfX: OX + 40, ffLift: 4, bfLift: 5, airLegK: 0.65,
    tsubaX: -14, tsubaY: -3, bladeDeg: 0, bodyScaleX: 1.22, bodyScaleY: 0.78, weaponScaleX: 1.48, weaponScaleY: 0.72,
  };
  const P_BACK_PAUSE = {
    ...BASE, hipDx: -14, hipDy: 2.0, torsoRot: 8, headRot: -4, cloakRot: 32, ribRot: 22,
    ffX: OX + 14, bfX: OX + 36, tsubaX: 8.5, tsubaY: -2.0, bladeDeg: -165,
    backTurn: 1, capeInFront: true,
  };
  const P_FINISHER = {
    ...BASE, hipDx: -10, hipDy: 8.5, torsoRot: -40, headRot: 28, cloakRot: -96, ribRot: -86,
    ffX: OX + 13, bfX: OX + 39, kneeDropF: 4.6, kneeDropB: 4.0,
    tsubaX: 6.5, tsubaY: 4.0, bladeDeg: -156, bodyScaleX: 1.12, bodyScaleY: 0.80, capeInFront: true,
  };
  let p, wrapSmear = null, blitzStreak = null, flash = 0, shakeX = 0, shakeY = 0, castMotes = false, fireCharge = null, victoryFx = null;
  if (u < 0.28) {
    p = blendPose(BASE, P_SKY, smoothstep(0, 0.16, u));
    castMotes = true;
    fireCharge = { intensity: 0.95 * smoothstep(0.08, 0.26, u) };
  } else if (u < 0.46) {
    const k = easeOutQuad(seg(u, 0.28, 0.42));
    p = blendPose(P_SKY, P_DASH, k);
    const sm = Math.sin(seg(u, 0.28, 0.46) * Math.PI);
    blitzStreak = { dirX: 1, dirY: 0, len: 58, spread: 10, bands: 9, intensity: 1.3 * sm, palette: 'crimson', ox: 6, oy: -4 };
    wrapSmear = { mode: 'ring', palette: 'gold', rx: 38, ry: 12, tiltDeg: -6, thick: 8.0, startDeg: -170, endDeg: 175, intensity: 1.25 * sm, sparks: 12, seed: 101, ox: -2, oy: -4 };
    flash = 0.09 * sm; shakeX = Math.sin(u * 210) * 1.6 * sm;
  } else if (u < 0.64) {
    p = blendPose(P_DASH, P_BACK_PAUSE, easeOutQuad(seg(u, 0.46, 0.54)));
    p.backTurn = 1; p.capeInFront = true;
  } else if (u < 0.86) {
    const k = easeOutQuad(seg(u, 0.64, 0.74));
    p = blendPose(P_BACK_PAUSE, P_FINISHER, k);
    p.backTurn = k < 0.35 ? 1 : 0;
    p.capeInFront = true;
    if (u < 0.76) {
      const sm = Math.sin(seg(u, 0.64, 0.76) * Math.PI);
      wrapSmear = { mode: 'cross', palette: 'gold', angleA: -34, angleB: 34, len: 38, thick: 6.2, intensity: 1.32 * sm, ox: -6, oy: -4 };
      flash = 0.10 * sm; shakeY = 2.0 * sm;
    } else {
      victoryFx = { type: 'chiburi', prog: seg(u, 0.76, 0.86) * 1.4 };
    }
  } else {
    p = blendPose(P_FINISHER, BASE, smoothstep(0.86, 1.0, u));
  }
  return { ...p, wrapSmear, blitzStreak, flash, shakeX, shakeY, castMotes, fireCharge, victoryFx, glintPhase: (u * 2.5) % 1, glintBoost: 1.35, wave: mkWave(2.2, -2.0, -1.6), ribWave: mkRib(2.5, -2.4, -1.8) };
}

// ============================================================================
// MAIN LIVE RENDER ENTRYPOINT (ZERO PER-FRAME ALLOCATION)
// ============================================================================
export function renderHeroPixelFx({
  renderer,
  rigParts,
  unit,
  clipName = 'idle',
  clipTime = 0,
  wallTime = 0,
  phaseShift = 0,
  fxOn = true,
  gpuSink = null,
}) {
  const isGpu = Boolean(gpuSink);
  let buf, color, light, epxCache;
  if (isGpu) {
    if (!renderer._heroEpxCache) renderer._heroEpxCache = renderer._heroRigBuf?.epxCache || new WeakMap();
    epxCache = renderer._heroEpxCache;
    color = true;
    light = true;
    buf = { color, light, epxCache };
  } else {
    buf = ensureRigBuffers(renderer);
    ({ color, light, epxCache } = buf);
    color.fill(0);
    light.fill(0);
  }

  const getPart = (name) => getHeroPartEpx(epxCache, rigParts?.[name]);
  const loadout = resolveHeroRigLoadout(unit);
  const getShoePart = (name) => getShoeShinPartEpx(epxCache, rigParts?.[name], name, loadout.shoes, loadout.defaultShoes);
  const getIdlePart = (name, partType) => getGloveIdlePartEpx(epxCache, rigParts?.[name], partType, loadout);
  const wMeta = WEAPON_META[loadout.weapon] || WEAPON_META.cobalt_sword;
  const isBow = isBowKind(wMeta.kind);
  const isDaggers = isDaggersKind(wMeta.kind);
  const isPole = wMeta.kind !== 'sword' && !isBow && !isDaggers;
  const restDeg = wMeta.restDeg ?? (isPole ? 24.5 : 25.5);
  const offRestDeg = wMeta.offRestDeg ?? -166.0;
  const sp = sampleClipPose(clipName, clipTime, wallTime, wMeta.kind, phaseShift, restDeg, unit?.id ?? null, offRestDeg);

  const hipX = OX + 28 + sp.hipDx + (sp.shakeX || 0);
  const hipY = OY + 33 + sp.hipDy + (sp.shakeY || 0);

  const canCachePose = !isGpu && Boolean(unit?.id)
    && !sp.castMotes
    && !(sp.wardArc > 0.05)
    && !(sp.star > 0.08)
    && !(sp.offStar > 0.08)
    && !sp.victoryFx
    && !sp.smear?.intensity
    && !sp.offSmear?.intensity
    && !sp.wrapSmear?.intensity
    && !sp.blitzStreak?.intensity
    && !sp.backTurn
    && !sp.headPart
    && !sp.cloakPart
    && !sp.capeInFront
    && !sp.weaponBehind
    && !(sp.bodyScaleX && Math.abs(sp.bodyScaleX - 1) > 0.005)
    && !(sp.bodyScaleY && Math.abs(sp.bodyScaleY - 1) > 0.005)
    && !(sp.weaponScaleX && Math.abs(sp.weaponScaleX - 1) > 0.005)
    && !(sp.weaponScaleY && Math.abs(sp.weaponScaleY - 1) > 0.005)
    && !sp.thrustFx?.intensity
    && !sp.boltFx?.intensity
    && !sp.lunarFx?.intensity
    && !sp.arrowFx?.intensity
    && !sp.castFx?.intensity
    && !(sp.fireCharge?.intensity > 0.05)
    && !(sp.glintBoost > 0.01)
    && !wMeta.emissiveFire
    && !wMeta.emissiveFrost
    && !wMeta.emissiveOrb;

  let heroCacheEntry = null;
  let heroCacheKey = null;
  if (canCachePose) {
    if (!renderer._heroFrameCache) renderer._heroFrameCache = new Map();
    heroCacheEntry = renderer._heroFrameCache.get(unit.id);
    heroCacheKey = [
      loadout.weapon, loadout.armor, loadout.head, loadout.cape, loadout.hair,
      loadout.gloves, loadout.shoes, loadout.skinTone,
      clipName, fxOn ? 1 : 0, sp.isKo ? 1 : 0,
      Math.round(hipX * 2), Math.round(hipY * 2),
      Math.round((sp.torsoRot || 0) * 10), Math.round((sp.headRot || 0) * 10),
      Math.round((sp.cloakRot || 0) * 10), Math.round((sp.ribRot || 0) * 10),
      Math.round((sp.bfX || 0) * 4), Math.round((sp.ffX || 0) * 4),
      Math.round((sp.flash || 0) * 20), Math.round((sp.bladeDeg || 0) * 10),
      Math.round((sp.offX || 0) * 4), Math.round((sp.offY || 0) * 4),
      Math.round((sp.offBladeDeg || 0) * 10),
      Math.round((sp.cloakWave || 0) * 20), Math.round((sp.headWave || 0) * 20),
      Math.round((sp.skirtWave || 0) * 20),
    ].join('|');
    if (heroCacheEntry && heroCacheEntry.key === heroCacheKey) {
      return {
        colorCanvas: heroCacheEntry.wc,
        lightCanvas: heroCacheEntry.lc,
        width: FW,
        height: FH,
        pivotX: HERO_RIG_FRAME.pivotX,
        footY: FOOT_Y,
        bloom: heroCacheEntry.bloom,
      };
    }
  }
  const tr = sp.torsoRot * Math.PI / 180;
  const cosT = Math.cos(tr), sinT = Math.sin(tr);
  const torsoPt = (lx, ly) => {
    const dx = lx - 28, dy = ly - 33;
    return [hipX + dx * cosT - dy * sinT, hipY + dx * sinT + dy * cosT];
  };

  const neckPos  = torsoPt(27, 17);
  const shFar    = torsoPt(21.8, 19.8);
  const shNear   = torsoPt(31.2, 19.6);
  const cloakPin = torsoPt(31, 16);
  const hRad = (sp.headRot || 0) * Math.PI / 180;
  const bSX = sp.bodyScaleX ?? 1;
  const bSY = sp.bodyScaleY ?? 1;
  const ribOffX = 5 * bSX, ribOffY = -8 * bSY;
  const ribPin   = [
    neckPos[0] + ribOffX * Math.cos(hRad) - ribOffY * Math.sin(hRad),
    neckPos[1] + ribOffX * Math.sin(hRad) + ribOffY * Math.cos(hRad),
  ];

  // 0. Cast / charge rising energy motes
  if (fxOn && sp.castMotes) {
    for (let i = 0; i < 8; i++) {
      const ph = (wallTime * 1.2 + i * 0.173) % 1;
      const mx = hipX - 4 + Math.sin(ph * TAU + i * 2.1) * 15;
      const my = FOOT_Y - 4 - ph * 48;
      const fade = Math.sin(ph * Math.PI);
      if (fade > 0.25) {
        putPx(color, FW, FH, mx, my, fade > 0.65 ? wMeta.sparkA : wMeta.sparkB);
        drawGlow(light, FW, FH, mx, my, 2.4, wMeta.glowRGB[0], wMeta.glowRGB[1], wMeta.glowRGB[2], 0.36 * fade);
      }
    }
  }

  // 0.5. Back-half of 3D body-wrapping slash smears + speed-blur dash streaks behind hero
  const bodySX = sp.bodyScaleX ?? 1;
  const bodySY = sp.bodyScaleY ?? 1;
  const wSX = sp.weaponScaleX ?? 1;
  const wSY = sp.weaponScaleY ?? 1;
  const isBackTurn = Boolean(sp.backTurn && sp.backTurn > 0.5);
  const capeInFront = Boolean(sp.capeInFront);
  const weaponBehind = Boolean(sp.weaponBehind);
  const capeMap = {
    ronin_cape: 'ronin_cloak', alden_cape: 'alden_cloak', cobalt_cape: 'cobalt_cloak',
    sera_cape: 'sera_cloak', kael_cape: 'kael_cloak', lyra_cape: 'lyra_cloak', rowan_cape: 'rowan_cloak',
    vex_cape: 'vex_cloak', lucian_cape: 'lucian_cloak',
  };
  const drawHeroCape = () => {
    if (loadout.cape === 'none') return;
    const capePartKey = (sp.cloakPart && getPart(sp.cloakPart)) ? sp.cloakPart : (capeMap[loadout.cape] || 'alden_cloak');
    const flipCape = capeInFront && !sp.cloakPart;
    blitPartEpx(color, fxOn ? light : null, FW, FH, getPart(capePartKey), 31, 16, cloakPin[0], cloakPin[1], sp.cloakRot, {
      wave: fxOn ? { ...sp.wave, ax: 31, ay: 16, sx: 0.95, sy: 0.85, minD: 2.5, maxD: 16, freqX: 0.24, freqY: 0.20 } : null,
      flash: sp.flash, extraPad: 6,
      maxClipY: sp.isKo ? FOOT_Y + 2 : FOOT_Y,
      scaleX: flipCape ? -bodySX : bodySX,
      scaleY: bodySY,
    });
  };
  if (fxOn && sp.blitzStreak) {
    drawBlitzStreakFX(color, light, hipX + (sp.blitzStreak.ox || 0), hipY + (sp.blitzStreak.oy || 0), sp.blitzStreak, wMeta);
  }
  if (fxOn && sp.wrapSmear) {
    drawWrapSlashFX(color, light, hipX + (sp.wrapSmear.ox || 0), hipY + (sp.wrapSmear.oy || 0), sp.wrapSmear, wMeta, 'back');
  }

  // 1. Ribbons / Kael Dragon Scarf
  if (loadout.head === 'ronin_hair') {
    blitPartEpx(color, fxOn ? light : null, FW, FH, getPart('ronin_ribbons'), 32, 9, ribPin[0], ribPin[1], sp.ribRot, {
      wave: fxOn ? { ...sp.ribWave, ax: 32, ay: 9, sx: 1.0, sy: 0.9, minD: 1.5, maxD: 11, freqX: 0.36, freqY: 0.22 } : null,
      flash: sp.flash, extraPad: 5,
    });
  }
  if (loadout.cape === 'kael_cape') {
    blitPartEpx(color, fxOn ? light : null, FW, FH, getPart('kael_scarf'), 34, 11, cloakPin[0] + 3, cloakPin[1] - 5, sp.ribRot * 0.85, {
      wave: fxOn ? { ...sp.ribWave, ax: 34, ay: 11, sx: 1.0, sy: 0.9, minD: 2, maxD: 15, freqX: 0.30, freqY: 0.20 } : null,
      flash: sp.flash, extraPad: 6,
    });
  }

  // 2. Flowing Cape (drawn behind torso normally; moved in front of chest/arms during back-turns when capeInFront=true)
  if (!capeInFront) drawHeroCape();

  // 3. Grounded authentic multi-part legs + flowing mage/cleric robe skirts
  drawGroundedLegs(buf, fxOn ? light : null, hipX, hipY, sp, loadout, getPart, fxOn, getShoePart);

  // Authentic artist-painted idle arms whenever resting with matching weapon class (zero clunky IK tubes in idle!)
  const idleArmEntry = IDLE_ARM_MAP[loadout.armor] || null;
  const idleArmMatch = idleArmEntry && (idleArmEntry.kind === 'staff' ? isStaffKind(wMeta.kind) : idleArmEntry.kind === wMeta.kind);
  const useIdleArms = clipName === 'idle' && idleArmMatch && Boolean(getPart(idleArmEntry.near));

  // 4. Solve Weapon Pivot(s) + Both Hand Grips (supports free-hand overrides & twin daggers!)
  const idleTsuba = useIdleArms && idleArmEntry?.tsuba ? idleArmEntry.tsuba : null;
  let wPivot = [hipX + (idleTsuba ? idleTsuba[0] : sp.tsubaX), Math.min(FOOT_Y - 2, hipY + (idleTsuba ? idleTsuba[1] : sp.tsubaY))];
  const radB = sp.bladeDeg * Math.PI / 180;
  const bx = -Math.cos(radB), by = -Math.sin(radB);
  const offBladeDeg = sp.offBladeDeg ?? offRestDeg;
  const offRadB = offBladeDeg * Math.PI / 180;
  const offBx = -Math.cos(offRadB), offBy = -Math.sin(offRadB);
  let offPivot = isDaggers ? [hipX + (sp.offX ?? 13.0), Math.min(FOOT_Y - 2, hipY + (sp.offY ?? -1.0))] : null;
  const upOff = sp.handUpperOff != null ? sp.handUpperOff : (isDaggers ? 0 : isPole ? 5.8 : -2.1);
  const loOff = sp.handLowerOff != null ? sp.handLowerOff : (isDaggers ? 0 : isPole ? -6.2 : -5.4);

  let handUpper = sp.farHandPos
    ? [hipX + sp.farHandPos[0], hipY + sp.farHandPos[1]]
    : [wPivot[0] + bx * upOff, wPivot[1] + by * upOff];
  let handLower = sp.nearHandPos
    ? [hipX + sp.nearHandPos[0], hipY + sp.nearHandPos[1]]
    : isDaggers
      ? [offPivot[0] + offBx * loOff, offPivot[1] + offBy * loOff]
      : [wPivot[0] + bx * loOff, wPivot[1] + by * loOff];

  if (!useIdleArms) {
    const distFar = Math.hypot(handUpper[0] - shFar[0], handUpper[1] - shFar[1]);
    const maxReach = isBow ? 15.2 : isPole ? 13.4 : 13.0;
    if (distFar > maxReach) {
      const k = maxReach / distFar;
      const sx = shFar[0] + (handUpper[0] - shFar[0]) * k - handUpper[0];
      const sy = shFar[1] + (handUpper[1] - shFar[1]) * k - handUpper[1];
      if (!sp.farHandPos) wPivot = [wPivot[0] + sx, wPivot[1] + sy];
      handUpper = [handUpper[0] + sx, handUpper[1] + sy];
      if (!sp.nearHandPos && !isDaggers) handLower = [handLower[0] + sx, handLower[1] + sy];
    }
    const distNear = Math.hypot(handLower[0] - shNear[0], handLower[1] - shNear[1]);
    if (distNear > 13.2) {
      const k = 13.2 / distNear;
      const sx = shNear[0] + (handLower[0] - shNear[0]) * k - handLower[0];
      const sy = shNear[1] + (handLower[1] - shNear[1]) * k - handLower[1];
      handLower = [handLower[0] + sx, handLower[1] + sy];
      if (isDaggers && offPivot && !sp.nearHandPos) offPivot = [offPivot[0] + sx, offPivot[1] + sy];
    }
  }

  const elFar  = solveNaturalElbow(shFar,  handUpper, 7.1, 6.1, sp.farMode);
  const elNear = solveNaturalElbow(shNear, handLower, 7.1, 6.1, sp.nearMode);

  const restRad = restDeg * Math.PI / 180;
  const wRotDeg = sp.bladeDeg - restDeg;
  const offRestRad = offRestDeg * Math.PI / 180;
  const offRotDeg = offBladeDeg - offRestDeg;

  // 4.8. Optional behind-torso weapon pass (for 360° spins where the blade sweeps behind the hero's back)
  if (weaponBehind && !isDaggers) {
    blitPartEpx(color, fxOn ? light : null, FW, FH, getPart(wMeta.part), wMeta.pivotX, wMeta.pivotY, wPivot[0], wPivot[1], wRotDeg, {
      emissiveFire: fxOn && !sp.isKo && Boolean(wMeta.emissiveFire),
      emissiveFrost: fxOn && !sp.isKo && Boolean(wMeta.emissiveFrost),
      emissiveOrb: fxOn && !sp.isKo ? wMeta.emissiveOrb : null,
      glint: fxOn && !sp.isKo && sp.glintBoost > 0.01 ? { pivotX: wMeta.pivotX, pivotY: wMeta.pivotY, ax: Math.cos(restRad), ay: Math.sin(restRad), len: wMeta.bladeLen, u: sp.glintPhase, width: 0.28, boost: sp.glintBoost, rgb: wMeta.glowRGB } : null,
      flash: sp.flash, extraPad: 3,
      maxClipY: sp.isKo ? FOOT_Y + 2 : FOOT_Y,
      scaleX: wSX, scaleY: wSY,
    });
  }

  // 5. Armor / Torso
  const torsoMap = {
    ronin_haori: 'ronin_torso', alden_plate: 'alden_torso', sera_robes: 'sera_torso',
    kael_scale: 'kael_torso', lyra_vestments: 'lyra_torso', rowan_leather: 'rowan_torso',
    vex_stealth: 'vex_torso', paladin_silver: 'lucian_torso', bare: 'torso_bare',
  };
  const torsoName = torsoMap[loadout.armor] || 'alden_torso';
  const torsoPart = useIdleArms ? getIdlePart(torsoName, 'torso') : getPart(torsoName);
  blitPartEpx(color, fxOn ? light : null, FW, FH, torsoPart, 28, 33, hipX, hipY, sp.torsoRot, { flash: sp.flash, extraPad: 2, scaleX: isBackTurn ? -bodySX : bodySX, scaleY: bodySY });

  // 6. Far/left arm + far/front twin dagger + far pauldron
  if (isDaggers) {
    blitPartEpx(color, fxOn ? light : null, FW, FH, getPart(wMeta.part), wMeta.pivotX, wMeta.pivotY, wPivot[0], wPivot[1], wRotDeg, {
      glint: fxOn && !sp.isKo && sp.glintBoost > 0.01 ? { pivotX: wMeta.pivotX, pivotY: wMeta.pivotY, ax: Math.cos(restRad), ay: Math.sin(restRad), len: wMeta.bladeLen, u: sp.glintPhase, width: 0.30, boost: sp.glintBoost, rgb: wMeta.glowRGB } : null,
      flash: sp.flash, extraPad: 3,
      maxClipY: sp.isKo ? FOOT_Y + 2 : FOOT_Y,
    });
  }
  if (useIdleArms) {
    const farPart = getIdlePart(idleArmEntry.far, 'far_arm');
    if (farPart) blitPartEpx(color, fxOn ? light : null, FW, FH, farPart, 28, 33, hipX, hipY, sp.torsoRot, { flash: sp.flash, extraPad: 2 });
  } else {
    drawSleekArm(buf, shFar, elFar, handUpper, false, loadout.armor, sp.flash, loadout.gloves, loadout.skinTone);
  }
  if (loadout.pauldron === 'ronin_sode' || loadout.pauldron === 'alden_pauldrons' || loadout.pauldron === 'kael_pauldron') {
    const pfKey = loadout.pauldron === 'alden_pauldrons' ? 'alden_pauldron_far' : loadout.pauldron === 'kael_pauldron' ? 'kael_pauldron_far' : 'ronin_pauldron_far';
    blitPartEpx(color, fxOn ? light : null, FW, FH, getPart(pfKey), 21, 18, shFar[0] - 0.8, shFar[1] - 1.8 + sp.pauldDy, sp.pauldFarRot, { flash: sp.flash, extraPad: 2 });
  }

  // 7. Counter-rotated Head / Hat / Helm / Hood
  const headMap = {
    ronin_hair: 'ronin_head', alden_hair: 'alden_head', sera_hat: 'sera_head',
    kael_helm: 'kael_head', lyra_hood: 'lyra_head', rowan_hair: 'rowan_head',
    vex_hair: 'vex_head', lucian_hair: 'lucian_head',
    ranger_hood: 'head_ranger_hood', paladin_helm: 'head_paladin_helm', bald: 'head_bald',
  };
  const headWave = fxOn && !sp.isKo && loadout.head === 'paladin_helm'
    ? { amp: 1.0, phase: wallTime * 8.5, gustX: sp.wave.gustX * 0.6, gustY: sp.wave.gustY * 0.5, ax: 27, ay: 7, sx: 1.0, sy: 0.8, minD: 4, maxD: 11, freqX: 0.35, freqY: 0.22 }
    : fxOn && !sp.isKo && loadout.head === 'sera_hat'
      ? { amp: 0.75, phase: wallTime * 7.2, gustX: sp.wave.gustX * 0.4, gustY: sp.wave.gustY * 0.3, ax: 27, ay: 12, sx: 1.0, sy: 0.7, minD: 5, maxD: 14, freqX: 0.32, freqY: 0.18 }
      : null;
  const rawHeadPart = (sp.headPart && getPart(sp.headPart)) ? getPart(sp.headPart) : getPart(headMap[loadout.head] || 'alden_head');
  const headPart = (!sp.headPart && isBackTurn) ? getBackHeadPartEpx(rawHeadPart) : rawHeadPart;
  blitPartEpx(color, fxOn ? light : null, FW, FH, headPart, 27, 17, neckPos[0], neckPos[1], sp.headRot, { wave: headWave, flash: sp.flash, extraPad: 3, scaleX: bodySX, scaleY: bodySY });

  // 8. Sword / Dagger crescent slash(es) behind blade tip
  if (fxOn && sp.smear) {
    const sCenter = [hipX - 11, hipY - 7.5];
    const rTip = Math.hypot((wPivot[0] + bx * wMeta.bladeLen) - sCenter[0], (wPivot[1] + by * wMeta.bladeLen) - sCenter[1]);
    const smearStyle = sp.smear.fire ? WEAPON_META.flame_brand : wMeta;
    drawSwordSlashFX(color, light, sCenter, Math.min(rTip + 1.0, sCenter[1] - 2.5), sp.smear.thick, sp.smear.startDeg, sp.smear.endDeg, sp.smear.intensity, smearStyle, sp.smear.sparks, sp.smear.seed);
  }
  if (fxOn && isDaggers && sp.offSmear && offPivot) {
    const oCenter = [hipX - 4, hipY - 8.5];
    const rTipOff = Math.hypot((offPivot[0] + offBx * wMeta.offBladeLen) - oCenter[0], (offPivot[1] + offBy * wMeta.offBladeLen) - oCenter[1]);
    const offStyle = sp.offSmear.fire ? WEAPON_META.flame_brand : wMeta;
    drawSwordSlashFX(color, light, oCenter, Math.min(rTipOff + 1.5, oCenter[1] - 2.5), sp.offSmear.thick, sp.offSmear.startDeg, sp.offSmear.endDeg, sp.offSmear.intensity, offStyle, sp.offSmear.sparks, sp.offSmear.seed);
  }

  // 9. Authentic Original Weapon (zero-rotation 1:1 verbatim pixels at idle, EPX 4× during swings!)
  // Dynamic 1px linen bowstring + nocked arrow rendered cleanly behind/through the bow limbs!
  let arrowTipPos = null;
  if (isBow && wMeta.topNock && wMeta.botNock) {
    const wr = wRotDeg * Math.PI / 180;
    const cosW = Math.cos(wr), sinW = Math.sin(wr);
    const bowPt = (lx, ly) => {
      const dx = lx - wMeta.pivotX, dy = ly - wMeta.pivotY;
      return [wPivot[0] + dx * cosW - dy * sinW, wPivot[1] + dx * sinW + dy * cosW];
    };
    const topN = bowPt(wMeta.topNock[0], wMeta.topNock[1]);
    const botN = bowPt(wMeta.botNock[0], wMeta.botNock[1]);
    const strCol = packRGBA(198, 188, 164, 255);
    const drawAmt = sp.bowDraw || 0;
    const twang = sp.bowTwang || 0;
    if (drawAmt > 0.04) {
      const mx = lerp((topN[0] + botN[0]) * 0.5, handLower[0], clamp(drawAmt, 0, 1));
      const my = lerp((topN[1] + botN[1]) * 0.5, handLower[1], clamp(drawAmt, 0, 1));
      drawPxLine(color, null, FW, FH, topN[0], topN[1], mx, my, strCol, 0.85, null, 0);
      drawPxLine(color, null, FW, FH, mx, my, botN[0], botN[1], strCol, 0.85, null, 0);
      if (sp.bowNocked) {
        const ax0 = mx;
        const ay0 = my;
        const ax1 = wPivot[0] - 6.5;
        const ay1 = wPivot[1] - 0.5;
        drawPxLine(color, null, FW, FH, ax0, ay0, ax1, ay1, packRGBA(146, 98, 52, 255), 1.0, null, 0);
        // White fletching at nock
        putPx(color, FW, FH, Math.round(ax0 + 1), Math.round(ay0 - 1), packRGBA(236, 236, 228, 255));
        putPx(color, FW, FH, Math.round(ax0 + 1), Math.round(ay0 + 1), packRGBA(218, 220, 212, 255));
        // Gleaming steel/gold arrowhead tip
        putPx(color, FW, FH, Math.round(ax1), Math.round(ay1), wMeta.core);
        putPx(color, FW, FH, Math.round(ax1 - 1), Math.round(ay1), wMeta.mid);
        if (fxOn) drawGlow(light, FW, FH, ax1 - 1, ay1, 3.2, wMeta.glowRGB[0], wMeta.glowRGB[1], wMeta.glowRGB[2], 0.48 * drawAmt);
        arrowTipPos = [ax1 - 1, ay1];
      }
    } else if (twang > 0.02) {
      const vib = Math.sin(wallTime * 88) * 2.4 * twang;
      const mx = (topN[0] + botN[0]) * 0.5 + vib;
      const my = (topN[1] + botN[1]) * 0.5;
      drawPxLine(color, null, FW, FH, topN[0], topN[1], mx, my, strCol, 0.82, null, 0);
      drawPxLine(color, null, FW, FH, mx, my, botN[0], botN[1], strCol, 0.82, null, 0);
    } else {
      drawPxLine(color, null, FW, FH, topN[0], topN[1], botN[0], botN[1], packRGBA(146, 134, 152, 255), 0.72, null, 0);
    }
  }
  if (!isDaggers && !weaponBehind) {
    blitPartEpx(color, fxOn ? light : null, FW, FH, getPart(wMeta.part), wMeta.pivotX, wMeta.pivotY, wPivot[0], wPivot[1], wRotDeg, {
      emissiveFire: fxOn && !sp.isKo && Boolean(wMeta.emissiveFire),
      emissiveFrost: fxOn && !sp.isKo && Boolean(wMeta.emissiveFrost),
      emissiveOrb: fxOn && !sp.isKo ? wMeta.emissiveOrb : null,
      glint: fxOn && !sp.isKo && sp.glintBoost > 0.01 ? { pivotX: wMeta.pivotX, pivotY: wMeta.pivotY, ax: Math.cos(restRad), ay: Math.sin(restRad), len: wMeta.bladeLen, u: sp.glintPhase, width: 0.28, boost: sp.glintBoost, rgb: wMeta.glowRGB } : null,
      flash: sp.flash, extraPad: 3,
      maxClipY: sp.isKo ? FOOT_Y + 2 : FOOT_Y,
      scaleX: wSX, scaleY: wSY,
    });
  }
  const tipPos = arrowTipPos || (isBow ? [wPivot[0] - 4, wPivot[1] - 1] : [wPivot[0] + bx * wMeta.bladeLen, wPivot[1] + by * wMeta.bladeLen]);
  const offTipPos = isDaggers && offPivot ? [offPivot[0] + offBx * wMeta.offBladeLen, offPivot[1] + offBy * wMeta.offBladeLen] : null;
  if (fxOn && !sp.isKo && sp.fireCharge) {
    drawBladeFireChargeFX(color, light, wPivot, bx, by, wMeta.bladeLen, sp.fireCharge, wallTime);
    if (isDaggers && offPivot) drawBladeFireChargeFX(color, light, offPivot, offBx, offBy, wMeta.offBladeLen, sp.fireCharge, wallTime);
  }

  // 10. Near/right dagger (twin_daggers) + Near/right camera-facing arm + near shoulder guard
  if (isDaggers && wMeta.offPart && offPivot) {
    blitPartEpx(color, fxOn ? light : null, FW, FH, getPart(wMeta.offPart), wMeta.offPivotX, wMeta.offPivotY, offPivot[0], offPivot[1], offRotDeg, {
      glint: fxOn && !sp.isKo && sp.glintBoost > 0.01 ? { pivotX: wMeta.offPivotX, pivotY: wMeta.offPivotY, ax: Math.cos(offRestRad), ay: Math.sin(offRestRad), len: wMeta.offBladeLen, u: sp.glintPhase, width: 0.30, boost: sp.glintBoost, rgb: wMeta.glowRGB } : null,
      flash: sp.flash, extraPad: 3,
      maxClipY: sp.isKo ? FOOT_Y + 2 : FOOT_Y,
    });
  }
  if (useIdleArms) {
    blitPartEpx(color, fxOn ? light : null, FW, FH, getIdlePart(idleArmEntry.near, 'near_arm'), 28, 33, hipX, hipY, sp.torsoRot, { flash: sp.flash, extraPad: 2 });
  } else {
    drawSleekArm(buf, shNear, elNear, handLower, true, loadout.armor, sp.flash, loadout.gloves, loadout.skinTone);
  }
  if (loadout.pauldron === 'alden_pauldrons') {
    blitPartEpx(color, fxOn ? light : null, FW, FH, getPart('alden_pauldron_near'), 32, 17, shNear[0] + 0.8, shNear[1] - 2.6 + sp.pauldDy, sp.pauldNearRot, { flash: sp.flash, extraPad: 2 });
  } else if (loadout.pauldron === 'lyra_mantle') {
    blitPartEpx(color, fxOn ? light : null, FW, FH, getPart('lyra_pauldron_near'), 33, 19, shNear[0] + 1.8, shNear[1] - 0.6 + sp.pauldDy, sp.pauldNearRot * 0.6, { flash: sp.flash, extraPad: 2 });
  }

  // 10.5. Foreground Cape (back-turn sweep) & Front-half of 3D body-wrapping slash smears
  if (capeInFront) drawHeroCape();
  if (fxOn && sp.wrapSmear) {
    drawWrapSlashFX(color, light, hipX + (sp.wrapSmear.ox || 0), hipY + (sp.wrapSmear.oy || 0), sp.wrapSmear, wMeta, 'front');
  }

  // 11. Unique Non-Sword Attack VFX
  if (fxOn && sp.thrustFx && tipPos) drawHalberdThrustFX(color, light, tipPos, sp.bladeDeg, sp.thrustFx.intensity, sp.thrustFx.prog, wMeta);
  if (fxOn && sp.boltFx   && tipPos) drawArcaneBoltFX(color, light, tipPos, sp.bladeDeg, sp.boltFx.intensity, sp.boltFx.prog, wMeta);
  if (fxOn && sp.lunarFx  && tipPos) drawLunarWaveFX(color, light, tipPos, sp.lunarFx.intensity, sp.lunarFx.prog, wMeta);
  if (fxOn && sp.arrowFx  && tipPos) drawBowArrowFX(color, light, wPivot, sp.arrowFx.intensity, sp.arrowFx.prog, wMeta);
  if (fxOn && sp.castFx   && tipPos) {
    const sealCenter = offPivot
      ? [(wPivot[0] + offPivot[0]) * 0.5, (wPivot[1] + offPivot[1]) * 0.5 - 4]
      : [wPivot[0], wPivot[1] - 4];
    drawTwinCastFX(color, light, sealCenter, wPivot, tipPos, offPivot, offTipPos, sp.castFx, wMeta, wallTime);
  }

  // 11.5. Unique Character Victory PixelFX (orbiting arcane starlight, halberd ground-plant sparks, sanctuary motes, chiburi flick)
  if (fxOn && sp.victoryFx && tipPos) {
    const vf = sp.victoryFx;
    if (vf.type === 'arcane_orbit') {
      for (let i = 0; i < 6; i++) {
        const ang = vf.phase + (i / 6) * TAU;
        const px = tipPos[0] + Math.cos(ang) * 9.5;
        const py = tipPos[1] + Math.sin(ang) * 4.2;
        if (px >= 1 && px < FW - 1 && py >= 1 && py <= FOOT_Y) {
          putPx(color, FW, FH, px, py, i % 2 ? wMeta.sparkA : wMeta.sparkB);
          drawGlow(light, FW, FH, px, py, 2.8, wMeta.glowRGB[0], wMeta.glowRGB[1], wMeta.glowRGB[2], 0.45);
        }
      }
    } else if (vf.type === 'ground_plant') {
      const a = 1 - clamp(vf.prog, 0, 1);
      if (a > 0.05) {
        const gx = vf.x;
        const spread = 3 + vf.prog * 11;
        for (const dir of [-1, 1]) {
          const sx = gx + dir * spread;
          const sy = FOOT_Y - 1 - Math.sin(clamp(vf.prog, 0, 1) * Math.PI) * 4.5;
          putPx(color, FW, FH, sx, sy, wMeta.sparkA);
          putPx(color, FW, FH, sx - dir * 2, FOOT_Y - 1, wMeta.sparkB);
          drawGlow(light, FW, FH, sx, sy, 3.0, wMeta.glowRGB[0], wMeta.glowRGB[1], wMeta.glowRGB[2], 0.52 * a);
        }
        drawGlow(light, FW, FH, gx, FOOT_Y - 1, 5.5, wMeta.glowRGB[0], wMeta.glowRGB[1], wMeta.glowRGB[2], 0.42 * a);
      }
    } else if (vf.type === 'sanctuary_motes') {
      for (let i = 0; i < 7; i++) {
        const ph = (vf.phase + i * 0.147) % 1;
        const px = hipX - 3 + Math.sin(ph * TAU + i * 1.9) * 13;
        const py = FOOT_Y - 3 - ph * 44;
        const fade = Math.sin(ph * Math.PI);
        if (fade > 0.2 && px >= 1 && px < FW - 1 && py >= 1 && py <= FOOT_Y) {
          putPx(color, FW, FH, px, py, fade > 0.65 ? wMeta.sparkA : wMeta.sparkB);
          drawGlow(light, FW, FH, px, py, 2.6, wMeta.glowRGB[0], wMeta.glowRGB[1], wMeta.glowRGB[2], 0.40 * fade);
        }
      }
    } else if (vf.type === 'chiburi') {
      const p = clamp(vf.prog, 0, 1.5);
      const a = p < 1 ? Math.sin(p * Math.PI) : Math.max(0, 1 - (p - 1) * 2);
      if (a > 0.05) {
        for (let i = 0; i < 4; i++) {
          const d = 2 + p * (7 + i * 3);
          const px = tipPos[0] - d * 0.9 - i * 1.2;
          const py = tipPos[1] + d * 0.45 + (i % 2 ? -1 : 1.5);
          if (px >= 1 && px < FW - 1 && py >= 1 && py <= FOOT_Y) {
            putPx(color, FW, FH, px, py, i < 2 ? wMeta.sparkA : wMeta.sparkB);
            drawGlow(light, FW, FH, px, py, 2.5, wMeta.glowRGB[0], wMeta.glowRGB[1], wMeta.glowRGB[2], 0.50 * a);
          }
        }
      }
    }
  }

  // 11.7. Staff Mystic Ward Barrier Arc (Guard / Parry for Sera & Lyra)
  if (fxOn && sp.wardArc > 0.05) {
    const wa = sp.wardArc;
    const wx = hipX - 18.0, wy = hipY - 10;
    const rx = 5.5, ry = 18.0;
    const steps = 14;
    let prev = null;
    for (let i = 0; i <= steps; i++) {
      const f = i / steps;
      const ang = lerp(-1.08, 1.08, f);
      const px = wx - Math.cos(ang) * rx;
      const py = wy + Math.sin(ang) * ry;
      const edgeA = Math.sin(f * Math.PI);
      if (prev && edgeA > 0.08) {
        drawPxLine(color, light, FW, FH, prev[0] + 1, prev[1], px + 1, py, wMeta.outer, 0.50 * wa * edgeA, wMeta.coolRGB, 0.22 * wa * edgeA);
        drawPxLine(color, light, FW, FH, prev[0], prev[1], px, py, edgeA > 0.55 ? wMeta.core : wMeta.mid, 0.85 * wa * edgeA, wMeta.glowRGB, 0.34 * wa * edgeA);
      }
      prev = [px, py];
    }
  }

  // 12. High-apex / Charge / Cast cross-star glint + ambient orb glow
  if (fxOn && sp.star > 0.08 && tipPos) {
    const stT = sp.starPosT != null ? sp.starPosT : (isPole ? 1.0 : 0.68);
    const gx = lerp(wPivot[0], tipPos[0], stT);
    const gy = Math.max(6, lerp(wPivot[1], tipPos[1], stT));
    drawCrossStar(color, light, gx, gy, 5.0, wMeta.glowRGB, sp.star);
  }
  if (fxOn && isDaggers && sp.offStar > 0.08 && offTipPos && offPivot) {
    const gx2 = lerp(offPivot[0], offTipPos[0], 0.70);
    const gy2 = Math.max(6, lerp(offPivot[1], offTipPos[1], 0.70));
    drawCrossStar(color, light, gx2, gy2, 4.6, wMeta.glowRGB, sp.offStar);
  }
  if (fxOn && sp.victoryFx?.type === 'arcane_orbit' && sp.nearHandPos) {
    drawCrossStar(color, light, handLower[0], handLower[1] - 2, 3.4, wMeta.glowRGB, 0.78);
  }
  if (fxOn && !sp.isKo && wMeta.emissiveOrb && tipPos) {
    const pulse = 0.72 + 0.28 * Math.sin(wallTime * 6.5);
    drawGlow(light, FW, FH, tipPos[0], tipPos[1], 6.0, wMeta.glowRGB[0], wMeta.glowRGB[1], wMeta.glowRGB[2], 0.32 * pulse);
  }

  if (!isGpu) {
    buf.wg.putImageData(buf.wi, 0, 0);
    buf.lg.putImageData(buf.li, 0, 0);
  }

  let bloom = null;
  if (fxOn && !sp.isKo && tipPos) {
    const activeFx = sp.smear?.intensity || sp.offSmear?.intensity || sp.thrustFx?.intensity || sp.boltFx?.intensity || sp.lunarFx?.intensity || sp.arrowFx?.intensity || 0;
    const fxTip = (sp.offSmear?.intensity && !sp.smear?.intensity && offTipPos) ? offTipPos : tipPos;
    if (activeFx > 0.05) {
      const rgb = sp.smear?.fire ? WEAPON_META.flame_brand.glowRGB : wMeta.glowRGB;
      bloom = { x: fxTip[0] - HERO_RIG_FRAME.pivotX, y: fxTip[1] - FOOT_Y, radius: 34, rgb, alpha: 0.22 * activeFx };
    } else if (sp.fireCharge && sp.fireCharge.intensity > 0.05) {
      bloom = { x: tipPos[0] - HERO_RIG_FRAME.pivotX, y: tipPos[1] - FOOT_Y, radius: 26 + 10 * sp.fireCharge.prog, rgb: [255, 138, 44], alpha: 0.24 * sp.fireCharge.intensity };
    } else if (sp.castFx && sp.castFx.intensity > 0.05) {
      const cx = sp.castFx.release > 0.01 || !offPivot ? tipPos[0] : (wPivot[0] + offPivot[0]) * 0.5;
      const cy = sp.castFx.release > 0.01 || !offPivot ? tipPos[1] : (wPivot[1] + offPivot[1]) * 0.5 - 5;
      const rad = sp.castFx.release > 0.01 ? 30 + 8 * sp.castFx.release : 24 + 8 * sp.castFx.charge;
      const al = sp.castFx.release > 0.01 ? 0.24 * (1 - sp.castFx.release * 0.6) : 0.12 + 0.14 * sp.castFx.charge;
      bloom = { x: cx - HERO_RIG_FRAME.pivotX, y: cy - FOOT_Y, radius: rad, rgb: wMeta.glowRGB, alpha: al * sp.castFx.intensity };
    } else if (clipName === 'cast' || clipName === 'victory' || sp.star > 0.25) {
      bloom = { x: tipPos[0] - HERO_RIG_FRAME.pivotX, y: tipPos[1] - FOOT_Y, radius: 26, rgb: wMeta.glowRGB, alpha: 0.14 };
    } else if (wMeta.emissiveFire || wMeta.emissiveFrost || wMeta.emissiveOrb) {
      const pulse = 0.8 + 0.2 * Math.sin(wallTime * 5.2);
      bloom = { x: tipPos[0] - HERO_RIG_FRAME.pivotX, y: tipPos[1] - FOOT_Y, radius: 18, rgb: wMeta.glowRGB, alpha: 0.10 * pulse };
    }
  }

  if (canCachePose && heroCacheKey) {
    if (!heroCacheEntry) {
      const wc = document.createElement('canvas');
      wc.width = FW; wc.height = FH;
      const lc = document.createElement('canvas');
      lc.width = FW; lc.height = FH;
      heroCacheEntry = {
        key: null,
        wc, wg: wc.getContext('2d'),
        lc, lg: lc.getContext('2d'),
        bloom: null,
      };
      heroCacheEntry.wg.imageSmoothingEnabled = false;
      heroCacheEntry.lg.imageSmoothingEnabled = false;
      renderer._heroFrameCache.set(unit.id, heroCacheEntry);
    }
    heroCacheEntry.wg.clearRect(0, 0, FW, FH);
    heroCacheEntry.wg.drawImage(buf.wc, 0, 0);
    heroCacheEntry.lg.clearRect(0, 0, FW, FH);
    heroCacheEntry.lg.drawImage(buf.lc, 0, 0);
    heroCacheEntry.key = heroCacheKey;
    heroCacheEntry.bloom = bloom;
  }

  if (isGpu) {
    return {
      ops: gpuSink,
      width: FW,
      height: FH,
      pivotX: HERO_RIG_FRAME.pivotX,
      footY: FOOT_Y,
      bloom,
    };
  }

  return {
    colorCanvas: buf.wc,
    lightCanvas: buf.lc,
    width: FW,
    height: FH,
    pivotX: HERO_RIG_FRAME.pivotX,
    footY: FOOT_Y,
    bloom,
  };
}

export function collectHeroDrawOps(params) {
  const ops = [];
  const prev = activeGpuSink;
  activeGpuSink = ops;
  try {
    return renderHeroPixelFx({ ...params, gpuSink: ops });
  } finally {
    activeGpuSink = prev;
  }
}
