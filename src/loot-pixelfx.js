// Chronicle Keeper — High-Dopamine Loot Drop Pixel FX System (Phase 1)
// Zero external dependencies. 120fps continuous dt physics + 32-bit Octopath-style pixel art.

const INK = '#080616';

const PALETTES = {
  coin: {
    '.': null,
    'K': INK,
    '1': '#6e3508', // deep bronze shadow
    '2': '#a85a0c', // warm amber shadow
    '3': '#d98a18', // rich mid gold
    '4': '#f7be38', // bright gold
    '5': '#ffe675', // highlight gold
    '6': '#fff7c2', // pale gold gleam
    'W': '#ffffff', // specular glint
  },
  bag: {
    '.': null,
    'K': INK,
    '1': '#33190e', // deep leather shadow
    '2': '#592e1a', // dark leather
    '3': '#7d4426', // mid leather
    '4': '#a35f36', // warm leather highlight
    '5': '#c9824f', // bright fold specular
    'S': '#422012', // stitch dark
    'B': '#b87b22', // brass shadow
    'G': '#f0bd48', // brass highlight
    'H': '#fff2a6', // brass glint
    'A': '#ff9d2e', // amber inner glow
    'Y': '#ffd966', // bright amber core
    'W': '#fff7cc', // white-gold core
  },
  box: {
    '.': null,
    'K': INK,
    '1': '#29170e', // dark oak crevice
    '2': '#4a2a18', // oak shadow
    '3': '#6b3f24', // oak mid
    '4': '#8f5732', // oak grain highlight
    '5': '#b07244', // oak rim catchlight
    'I': '#3c4657', // iron strap dark
    'M': '#627085', // iron strap mid
    'R': '#97a6bd', // iron rivet highlight
    'B': '#a86c16', // brass latch dark
    'G': '#f2be49', // brass latch bright
    'E': '#33cc80', // emerald interior glow
    'L': '#8cffb8', // emerald-gold bright
    'Y': '#ffe680', // warm gold core
    'W': '#ffffff', // specular
  },
  silver: {
    '.': null,
    'K': INK,
    '1': '#2b3447', // deep steel shadow
    '2': '#47556e', // slate steel
    '3': '#6b7e9c', // mid silver
    '4': '#98adc9', // bright silver
    '5': '#cad9ed', // polished specular
    '6': '#edf5ff', // crisp chrome edge
    'B': '#16528a', // sapphire bezel/shadow
    'C': '#33a6ff', // sapphire mid
    'A': '#8cd9ff', // sapphire bright
    'F': '#4dc4ff', // frost-sapphire glow
    'W': '#ffffff', // pure glint
  },
  gold: {
    '.': null,
    'K': INK,
    '1': '#421310', // mahogany shadow
    '2': '#6b201b', // mahogany mid
    '3': '#8f3126', // mahogany highlight
    'D': '#783f07', // deep gold shadow
    'O': '#b56812', // antique gold
    'G': '#e69f22', // rich gold
    'Y': '#ffd447', // bright gold
    'H': '#fff199', // pale gold filigree
    'R': '#b81438', // ruby shadow
    'P': '#ff335c', // ruby mid
    'Q': '#ff99ad', // ruby highlight
    'C': '#ffe680', // blazing gold core
    'W': '#ffffff', // white-hot core
  },
  icons: {
    '.': null,
    'K': INK,
    // Shared rich mini-icon palette
    'r': '#99182e', 'R': '#e62e4d', 'p': '#ff8599', // crimson potion
    'b': '#1c5ea8', 'B': '#38a3ff', 'c': '#9ee6ff', // azure mana
    's': '#8c6239', 'S': '#cfa670', 'P': '#f5deb3', // parchment scroll
    'd': '#a86513', 'G': '#f7c548', 'Y': '#fff2a6', // gold/brass
    'v': '#6936a8', 'V': '#a866ff', // arcane violet
    'W': '#ffffff',
  },
};

// 10x10 Gold Coin — 6-frame smooth 3D spin
const COIN_FRAMES_RAW = [
  // Frame 0: Full front face with embossed emblem
  [
    '..KKKKKK..',
    '.K565443K.',
    'K5W433432K',
    'K64356332K',
    'K54365322K',
    'K43355321K',
    'K43344321K',
    'K32222211K',
    '.K322111K.',
    '..KKKKKK..',
  ],
  // Frame 1: 3/4 turn
  [
    '...KKKK...',
    '..K5643K..',
    '.K5W4332K.',
    '.K545632K.',
    '.K446522K.',
    '.K435421K.',
    '.K334321K.',
    '.K322211K.',
    '..K2211K..',
    '...KKKK...',
  ],
  // Frame 2: Thin edge glint
  [
    '....KK....',
    '...KW5K...',
    '...K64K...',
    '...K63K...',
    '...K53K...',
    '...K52K...',
    '...K42K...',
    '...K31K...',
    '...K21K...',
    '....KK....',
  ],
  // Frame 3: 3/4 reverse
  [
    '...KKKK...',
    '..K4542K..',
    '.K453321K.',
    '.K434521K.',
    '.K335421K.',
    '.K324311K.',
    '.K323311K.',
    '.K222111K.',
    '..K2111K..',
    '...KKKK...',
  ],
  // Frame 4: Full reverse with diagonal specular sweep
  [
    '..KKKKKK..',
    '.K456W43K.',
    'K45W64332K',
    'K34654322K',
    'K34543321K',
    'K33433221K',
    'K23332211K',
    'K22222111K',
    '.K221111K.',
    '..KKKKKK..',
  ],
  // Frame 5: 3/4 turn returning
  [
    '...KKKK...',
    '..K5653K..',
    '.K5W5432K.',
    '.K544532K.',
    '.K435422K.',
    '.K434421K.',
    '.K323321K.',
    '.K322211K.',
    '..K2211K..',
    '...KKKK...',
  ],
];

// 18x18 Loot Bag — Closed
const BAG_CLOSED_RAW = [
  '......KKKKKK......',
  '.....K454321K.....',
  '.....K343221K.....',
  '......K3221K......',
  '.....KKGHGGKK.....',
  '....K21BBGB12K....',
  '...K45322G2321K...',
  '..K543321112321K..',
  '.K4533S32212S321K.',
  '.K43322S221S2221K.',
  'K4333222S2S222111K',
  'K3332222222222111K',
  'K3322222222221111K',
  'K2222222222211111K',
  '.K22222222111111K.',
  '.K12222111111111K.',
  '..KK1111111111KK..',
  '....KKKKKKKKKK....',
];

// 18x18 Loot Bag — Open (splayed lip + warm amber glow inside)
const BAG_OPEN_RAW = [
  '......KKKKKK......',
  '....KK345432KK....',
  '...K45AAYYWW43K...',
  '..K43AYWWYYAA21K..',
  '..K32AAYYYYAA21K..',
  '..K211AAYYAA111K..',
  '..KGHGB1111BGHG...',
  '..K543322222321K..',
  '.K4533S32212S321K.',
  '.K43322S221S2221K.',
  'K4333222S2S222111K',
  'K3332222222222111K',
  'K3322222222221111K',
  'K2222222222211111K',
  '.K22222222111111K.',
  '.K12222111111111K.',
  '..KK1111111111KK..',
  '....KKKKKKKKKK....',
];

// 20x20 Wooden Box — Closed
const BOX_CLOSED_RAW = [
  '..KKKKKKKKKKKKKKKK..',
  '.KRMM4433333333MMRK.',
  'KRM34443333333223MRK',
  'KI2333222222222222IK',
  'KI1111111111111111IK',
  'KMM344433GG333223MMK',
  'KRI333322GG222222IRK',
  'KI211111BGG1111112IK',
  'KI234433BKKB332222IK',
  'KI2333322BB2222211IK',
  'KI1111111111111111IK',
  'KI2344333333322211IK',
  'KI2333322222222111IK',
  'KMM22222222222111MMK',
  'KRI11111111111111IRK',
  'KI2344333333222211IK',
  'KI2233222222211111IK',
  'KRM11111111111111MRK',
  '.KIIIIIIIIIIIIIIIIK.',
  '..KKKKKKKKKKKKKKKK..',
];

// 20x22 Wooden Box — Open (hinged lid popped back + emerald/gold interior gleam)
const BOX_OPEN_RAW = [
  '..KKKKKKKKKKKKKKKK..',
  '.KRMM5544444443MMRK.',
  'KRM44433322222222MRK',
  'KII11111111111111IIK',
  '.KK23443322222211KK.',
  '.K1EELYYWWWWYYLEE1K.',
  'K1EELLYYWWWWYYLLEE1K',
  'K11EELLYYYYYYLLEE11K',
  'KMM111111GG111111MMK',
  'KRI34433BGG333222IRK',
  'KI233322BKKB222211IK',
  'KI1111111BB1111111IK',
  'KI2344333333322211IK',
  'KI2333322222222111IK',
  'KMM22222222222111MMK',
  'KRI11111111111111IRK',
  'KI2344333333222211IK',
  'KI2233222222211111IK',
  'KRM11111111111111MRK',
  '.KIIIIIIIIIIIIIIIIK.',
  '..KKKKKKKKKKKKKKKK..',
  '....................',
];

// 22x20 Silver Chest — Closed
const SILVER_CLOSED_RAW = [
  '....KKKKKKKKKKKKKK....',
  '..KK56544565445654KK..',
  '.K564332256433225643K.',
  'K45332211453322145321K',
  'K34322111343221134211K',
  'K2321111123AA11123111K',
  'K111111111BAWB1111111K',
  'K453322221BCCA1222234K',
  'K3432222111BB11222223K',
  'K23221111111111111112K',
  'K13443322111111223321K',
  'K12332221111111122211K',
  'K12222211111111111111K',
  'K45332211111111112234K',
  'K34322111111111111223K',
  'K23211111111111111112K',
  'K11111111111111111111K',
  '.K221111111111111112K.',
  '..KKKKKKKKKKKKKKKKKK..',
  '......................',
];

// 22x24 Silver Chest — Open (flung lid + bright frost-sapphire radiance)
const SILVER_OPEN_RAW = [
  '....KKKKKKKKKKKKKK....',
  '..KK66544565445654KK..',
  '.K564332245332245321K.',
  'K4533221134221134211K.',
  'K2321111111111111111K.',
  '.K11FFAAWWWWWWAAFF11K.',
  'K1FFAAWWWWWWWWWWAAFF1K',
  'K1FFCCAAWWWWWWAAFFFF1K',
  'K11FFCCCCAAAACCCCFF11K',
  'K45111111BAWB11111145K',
  'K34332221BCCA12222234K',
  'K232211111BB111111123K',
  'K11111111111111111111K',
  'K13443322111111223321K',
  'K12332221111111122211K',
  'K12222211111111111111K',
  'K45332211111111112234K',
  'K34322111111111111223K',
  'K23211111111111111112K',
  'K11111111111111111111K',
  '.K221111111111111112K.',
  '..KKKKKKKKKKKKKKKKKK..',
  '......................',
  '......................',
];

// 26x22 Gold Chest — Closed
const GOLD_CLOSED_RAW = [
  '.....KKKKKKKKKKKKKKKK.....',
  '...KKHYGGOHYGGOHYGGOHKK...',
  '..KHYG3322HYG3322HYG321K..',
  '.KHG332211HG332211HG2211K.',
  '.KYG322111YG322111YG2111K.',
  'KHY2221111HY222111HY21111K',
  'KGO2111111GO1PQ111GO11111K',
  'KOD1111111ODRPWR11OD11111K',
  'KHYGGOOOOOYYPPRYYYOOOOGGHK',
  'KYG3322211DDPRRDDD112223GK',
  'KOG32221111DDDDDD1111222OK',
  'KDO221111111111111111111DK',
  'KHY222111111111111111122HK',
  'KGO332211111111111111223GK',
  'KOD222111111111111111122DK',
  'KHYGGOOOOOOOOYYOOOOOOOGGHK',
  'KYG3322111111DD111112223GK',
  'KOG221111111111111111222OK',
  'KDO111111111111111111111DK',
  '.KDDDDDDDDDDDDDDDDDDDDDDK.',
  '..KKKKKKKKKKKKKKKKKKKKKK..',
  '..........................',
];

// 26x26 Gold Chest — Open (royal lid flung open + blazing golden-white core)
const GOLD_OPEN_RAW = [
  '.....KKKKKKKKKKKKKKKK.....',
  '...KKHYGGOHYGGOHYGGOHKK...',
  '..KHYG3322HYG3322HYG321K..',
  '.KHG332211HG332211HG2211K.',
  '.KOD11111111111111111111K.',
  '..K11CCWWWWWWWWWWWWCC11K..',
  '.K1CCWWWWWWWWWWWWWWWWCC1K.',
  'K1CCYYWWWWWWWWWWWWWWYYCC1K',
  'K1CYYYWWWWWWWWWWWWWWYYYC1K',
  'K11CYYYYWWWWWWWWWWYYYYC11K',
  'KHY111111111PQ111111111GHK',
  'KYG3322211DDPWRDDD112223GK',
  'KOG3222111DDPRRDDD111222OK',
  'KDO22111111DDDDDD1111111DK',
  'KHY222111111111111111122HK',
  'KGO332211111111111111223GK',
  'KOD222111111111111111122DK',
  'KHYGGOOOOOOOOYYOOOOOOOGGHK',
  'KYG3322111111DD111112223GK',
  'KOG221111111111111111222OK',
  'KDO111111111111111111111DK',
  '.KDDDDDDDDDDDDDDDDDDDDDDK.',
  '..KKKKKKKKKKKKKKKKKKKKKK..',
  '..........................',
  '..........................',
  '..........................',
];

// 10x10 Mini Pop-Out Loot Icons
const ICON_RAW = {
  potion: [
    '...KKKK...',
    '...KsSK...',
    '...KGGK...',
    '..KBBcBK..',
    '.KBRppRBK.',
    'KBRpWWpRRK',
    'KBRRRRRrrK',
    'KBRRrrrrrK',
    '.KrrrrrrK.',
    '..KKKKKK..',
  ],
  mana: [
    '....KK....',
    '...KcWK...',
    '..KcBBBK..',
    '.KcWBBBBK.',
    'KcBBBBbbBK',
    'KBBBBbbbbK',
    '.KBBbbbBK.',
    '..KbbbbK..',
    '...KbbK...',
    '....KK....',
  ],
  scroll: [
    '..KKKKKK..',
    '.KPPssPPK.',
    'KPWWSSPPPK',
    '.KPPSSPPK.',
    '.KPPPRPPK.',
    '.KPPGRPPK.',
    '.KPPSSPPK.',
    'KPSSSSPPPK',
    '.KssPPssK.',
    '..KKKKKK..',
  ],
  relic: [
    '....KK....',
    '...KYWK...',
    '..KYVVYK..',
    '.KYVWWVYK.',
    'KYVWGGWVVK',
    'KGVGGGGVVK',
    '.KGVVVVGK.',
    '..KGGGGK..',
    '...KddK...',
    '....KK....',
  ],
};

function bakeSprite(rows, palette) {
  const h = rows.length;
  const w = rows[0].length;
  if (typeof document === 'undefined') {
    return { width: w, height: h, rows };
  }
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  for (let y = 0; y < h; y++) {
    const row = rows[y];
    for (let x = 0; x < w; x++) {
      const ch = row[x];
      const hex = palette[ch];
      if (!hex) continue;
      ctx.fillStyle = hex;
      ctx.fillRect(x, y, 1, 1);
    }
  }
  return c;
}

let _cachedSprites = null;
export function getLootSprites() {
  if (_cachedSprites) return _cachedSprites;
  _cachedSprites = {
    coin: COIN_FRAMES_RAW.map((r) => bakeSprite(r, PALETTES.coin)),
    bag: {
      closed: bakeSprite(BAG_CLOSED_RAW, PALETTES.bag),
      open: bakeSprite(BAG_OPEN_RAW, PALETTES.bag),
    },
    box: {
      closed: bakeSprite(BOX_CLOSED_RAW, PALETTES.box),
      open: bakeSprite(BOX_OPEN_RAW, PALETTES.box),
    },
    silver: {
      closed: bakeSprite(SILVER_CLOSED_RAW, PALETTES.silver),
      open: bakeSprite(SILVER_OPEN_RAW, PALETTES.silver),
    },
    gold: {
      closed: bakeSprite(GOLD_CLOSED_RAW, PALETTES.gold),
      open: bakeSprite(GOLD_OPEN_RAW, PALETTES.gold),
    },
    icons: {
      potion: bakeSprite(ICON_RAW.potion, PALETTES.icons),
      mana: bakeSprite(ICON_RAW.mana, PALETTES.icons),
      scroll: bakeSprite(ICON_RAW.scroll, PALETTES.icons),
      relic: bakeSprite(ICON_RAW.relic, PALETTES.icons),
    },
  };
  return _cachedSprites;
}

const TIER_CONFIG = {
  bag: {
    hops: 2,
    gravity: 680,
    arcVy: -155,
    bounceDamp: 0.44,
    wobbleDur: 0.16,
    wobbleAmp: 0.08,
    shakeOnLand: 0,
    shakeOnOpen: 0,
    rgb: [1.0, 0.72, 0.25],
    openRgb: [1.0, 0.82, 0.35],
    beamHeight: 0,
    beamWidth: 0,
    flareOnOpen: 0,
    holdDur: 2.3,
  },
  box: {
    hops: 1,
    gravity: 740,
    arcVy: -175,
    bounceDamp: 0.32,
    wobbleDur: 0.26,
    wobbleAmp: 0.11,
    shakeOnLand: 1.4,
    shakeOnOpen: 1.8,
    rgb: [0.35, 0.92, 0.58],
    openRgb: [1.0, 0.85, 0.38],
    beamHeight: 28,
    beamWidth: 10,
    flareOnOpen: 0.4,
    holdDur: 2.6,
  },
  silver: {
    hops: 1,
    gravity: 780,
    arcVy: -205,
    bounceDamp: 0.28,
    wobbleDur: 0.56,
    wobbleAmp: 0.15,
    shakeOnLand: 2.5,
    shakeOnOpen: 3.4,
    rgb: [0.32, 0.78, 1.0],
    openRgb: [0.65, 0.92, 1.0],
    beamHeight: 92,
    beamWidth: 16,
    flareOnOpen: 0.85,
    holdDur: 3.1,
  },
  gold: {
    hops: 1,
    gravity: 820,
    arcVy: -235,
    bounceDamp: 0.24,
    wobbleDur: 0.86,
    wobbleAmp: 0.19,
    shakeOnLand: 4.4,
    shakeOnOpen: 6.0,
    rgb: [1.0, 0.82, 0.22],
    openRgb: [1.0, 0.95, 0.65],
    beamHeight: 158,
    beamWidth: 24,
    flareOnOpen: 1.25,
    holdDur: 3.8,
  },
};

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function easeOutCubic(t) {
  const u = 1 - clamp(t, 0, 1);
  return 1 - u * u * u;
}

function easeInOutQuad(t) {
  const x = clamp(t, 0, 1);
  return x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2;
}

// Crisp 4x6 pixel bitmap font for compact loot labels (never blurry)
const MINI_FONT = {
  '0': ['111', '101', '101', '101', '111'],
  '1': ['010', '110', '010', '010', '111'],
  '2': ['111', '001', '111', '100', '111'],
  '3': ['111', '001', '111', '001', '111'],
  '4': ['101', '101', '111', '001', '001'],
  '5': ['111', '100', '111', '001', '111'],
  '6': ['111', '100', '111', '101', '111'],
  '7': ['111', '001', '001', '010', '010'],
  '8': ['111', '101', '111', '101', '111'],
  '9': ['111', '101', '111', '001', '111'],
  '+': ['000', '010', '111', '010', '000'],
  'G': ['111', '100', '101', '101', '111'],
  'X': ['101', '101', '010', '101', '101'],
  '!': ['010', '010', '010', '000', '010'],
  'A': ['010', '101', '111', '101', '101'],
  'B': ['110', '101', '110', '101', '110'],
  'C': ['111', '100', '100', '100', '111'],
  'D': ['110', '101', '101', '101', '110'],
  'E': ['111', '100', '110', '100', '111'],
  'F': ['111', '100', '110', '100', '100'],
  'H': ['101', '101', '111', '101', '101'],
  'I': ['111', '010', '010', '010', '111'],
  'K': ['101', '101', '110', '101', '101'],
  'L': ['100', '100', '100', '100', '111'],
  'M': ['101', '111', '111', '101', '101'],
  'N': ['101', '111', '111', '111', '101'],
  'O': ['111', '101', '101', '101', '111'],
  'P': ['111', '101', '111', '100', '100'],
  'R': ['110', '101', '110', '101', '101'],
  'S': ['111', '100', '111', '001', '111'],
  'T': ['111', '010', '010', '010', '010'],
  'U': ['101', '101', '101', '101', '111'],
  'V': ['101', '101', '101', '101', '010'],
  'W': ['101', '101', '111', '111', '101'],
  'Y': ['101', '101', '010', '010', '010'],
  ' ': ['000', '000', '000', '000', '000'],
};

function drawPixelLabel(ctx, text, cx, cy, color, alpha = 1) {
  const str = String(text).toUpperCase();
  const totalW = str.length * 4 - 1;
  const startX = Math.round(cx - totalW / 2);
  const startY = Math.round(cy);
  ctx.save();
  ctx.globalAlpha = clamp(alpha, 0, 1);

  // 1px dark-ink outline pass
  ctx.fillStyle = INK;
  for (let i = 0; i < str.length; i++) {
    const glyph = MINI_FONT[str[i]] || MINI_FONT[' '];
    const gx = startX + i * 4;
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 3; c++) {
        if (glyph[r][c] === '1') {
          ctx.fillRect(gx + c - 1, startY + r, 3, 1);
          ctx.fillRect(gx + c, startY + r - 1, 1, 3);
        }
      }
    }
  }
  // Crisp foreground fill
  ctx.fillStyle = color;
  for (let i = 0; i < str.length; i++) {
    const glyph = MINI_FONT[str[i]] || MINI_FONT[' '];
    const gx = startX + i * 4;
    for (let r = 0; r < 5; r++) {
      for (let c = 0; c < 3; c++) {
        if (glyph[r][c] === '1') {
          ctx.fillRect(gx + c, startY + r, 1, 1);
        }
      }
    }
  }
  ctx.restore();
}

export function createLootSystem(defaults = {}) {
  const coins = [];
  const containers = [];
  const popItems = [];
  const particles = [];
  const shockwaves = [];
  const labels = [];

  let defaultFloorY = defaults.floorY ?? 218;
  let defaultTargetX = defaults.targetX ?? 42;
  let defaultTargetY = defaults.targetY ?? 22;

  function emitParticle(p) {
    particles.push({
      x: p.x,
      y: p.y,
      vx: p.vx ?? 0,
      vy: p.vy ?? 0,
      gravity: p.gravity ?? 0,
      drag: p.drag ?? 0.96,
      life: 0,
      maxLife: p.maxLife ?? 0.45,
      size: p.size ?? 1,
      color: p.color ?? '#ffe675',
      kind: p.kind ?? 'pixel', // 'pixel' | 'star' | 'chip'
      glowRgb: p.glowRgb ?? null,
    });
  }

  function emitBurst(x, y, count, opts = {}) {
    const colors = opts.colors || ['#ffffff', '#ffe675', '#f7be38'];
    const speedMin = opts.speedMin ?? 24;
    const speedMax = opts.speedMax ?? 88;
    const angleBase = opts.angleBase ?? -Math.PI / 2;
    const spread = opts.spread ?? Math.PI * 2;
    for (let i = 0; i < count; i++) {
      const a = angleBase + (Math.random() - 0.5) * spread;
      const spd = speedMin + Math.random() * (speedMax - speedMin);
      emitParticle({
        x: x + (Math.random() - 0.5) * 4,
        y: y + (Math.random() - 0.5) * 4,
        vx: Math.cos(a) * spd,
        vy: Math.sin(a) * spd + (opts.vyBias ?? -18),
        gravity: opts.gravity ?? 210,
        drag: opts.drag ?? 0.96,
        maxLife: (opts.life ?? 0.42) * (0.7 + Math.random() * 0.6),
        size: opts.size ?? (Math.random() < 0.25 ? 2 : 1),
        color: colors[i % colors.length],
        kind: opts.kind ?? 'pixel',
        glowRgb: opts.glowRgb ?? null,
      });
    }
  }

  function spawnGold(x, y, amount, opts = {}) {
    const total = Math.max(1, Math.round(amount || 0));
    const count = clamp(opts.count ?? Math.ceil(total / 8), 4, 26);
    const floorY = opts.floorY ?? defaultFloorY;
    const targetX = opts.targetX ?? defaultTargetX;
    const targetY = opts.targetY ?? defaultTargetY;
    const baseDelay = opts.delay ?? 0;

    let remaining = total;
    for (let i = 0; i < count; i++) {
      const val = i === count - 1 ? remaining : Math.max(1, Math.floor(remaining / (count - i)));
      remaining -= val;

      const spread = (i / Math.max(1, count - 1) - 0.5) * 2;
      const vx = spread * (42 + Math.random() * 34) + (Math.random() - 0.5) * 18;
      const vy = -(135 + Math.random() * 75);
      const landY = floorY + (Math.random() - 0.5) * 14;

      coins.push({
        x,
        y,
        vx,
        vy,
        floorY: landY,
        targetX,
        targetY,
        val,
        delay: baseDelay + i * 0.024,
        age: 0,
        phase: 'wait', // 'wait' -> 'arc' -> 'settle' -> 'fly'
        bounces: 0,
        spinPhase: Math.random() * 6,
        spinSpeed: 13 + Math.random() * 6,
        squashX: 1,
        squashY: 1,
        settleDur: 0.2 + Math.random() * 0.22,
        flyT: 0,
        flyDur: 0.44 + Math.random() * 0.12,
        flyStartX: 0,
        flyStartY: 0,
        flyCtrlX: 0,
        flyCtrlY: 0,
        trailTimer: 0,
        onCollect: opts.onGoldCollect ?? null,
        onSound: opts.onSound ?? null,
      });
    }
  }

  function spawnItemPop(x, y, iconKind, label, opts = {}) {
    const dir = opts.dir ?? (Math.random() < 0.5 ? -1 : 1);
    popItems.push({
      x,
      y: y - 6,
      vx: dir * (16 + Math.random() * 18),
      vy: -(118 + Math.random() * 28),
      gravity: 340,
      floorY: (opts.floorY ?? y) - 4,
      kind: ICON_RAW[iconKind] ? iconKind : 'relic',
      label: label || '',
      age: 0,
      holdDur: opts.holdDur ?? 1.35,
      color: opts.color ?? '#fff2a6',
      glowRgb: opts.glowRgb ?? [1, 0.85, 0.4],
      landed: false,
    });
  }

  function spawnBatch(x, y, list, opts = {}) {
    const items = Array.isArray(list) ? list : [list];
    const floorY = opts.floorY ?? defaultFloorY;
    const count = items.length;
    const spacing = count <= 2 ? 42 : count <= 3 ? 38 : 34;

    items.forEach((entry, idx) => {
      const spec = typeof entry === 'string' ? { tier: entry } : { ...entry };
      const tier = TIER_CONFIG[spec.tier] ? spec.tier : 'bag';
      const cfg = TIER_CONFIG[tier];

      const offsetIdx = idx - (count - 1) / 2;
      const targetFloorX = clamp(
        x + offsetIdx * spacing + (Math.random() - 0.5) * 6,
        56,
        424
      );
      const targetFloorY = clamp(
        floorY + (idx % 2 === 0 ? -4 : 5) + (Math.random() - 0.5) * 4,
        175,
        242
      );

      const delay = (opts.delay ?? 0) + idx * 0.085;
      const airTime = (2 * Math.abs(cfg.arcVy)) / cfg.gravity;
      const vx = (targetFloorX - x) / Math.max(0.28, airTime);

      containers.push({
        tier,
        cfg,
        x,
        y: y - 10,
        vx,
        vy: cfg.arcVy,
        floorY: targetFloorY,
        delay,
        age: 0,
        phase: 'wait', // 'wait' -> 'arc' -> 'wobble' -> 'open' -> 'fade'
        hopsLeft: cfg.hops,
        squashX: 1,
        squashY: 1,
        rot: 0,
        wobbleTimer: 0,
        openTimer: 0,
        alpha: 1,
        items: spec.items || [],
        gold: spec.gold || 0,
        label: spec.label || '',
        targetX: opts.targetX ?? defaultTargetX,
        targetY: opts.targetY ?? defaultTargetY,
        onGoldCollect: opts.onGoldCollect ?? null,
        onShake: opts.onShake ?? null,
        onSound: opts.onSound ?? null,
        onOpen: opts.onOpen ?? null,
      });
    });
  }

  function update(rawDt) {
    const dt = clamp(rawDt || 0.016, 0.001, 0.05);

    // 1. Update Coins
    for (let i = coins.length - 1; i >= 0; i--) {
      const c = coins[i];
      c.age += dt;
      if (c.phase === 'wait') {
        if (c.age >= c.delay) {
          c.phase = 'arc';
          c.age = 0;
        }
        continue;
      }

      c.spinPhase = (c.spinPhase + c.spinSpeed * dt) % 6;
      c.squashX += (1 - c.squashX) * Math.min(1, dt * 16);
      c.squashY += (1 - c.squashY) * Math.min(1, dt * 16);

      if (c.phase === 'arc') {
        c.vy += 620 * dt;
        c.x += c.vx * dt;
        c.y += c.vy * dt;

        if (c.y >= c.floorY && c.vy > 0) {
          c.y = c.floorY;
          c.bounces += 1;
          c.squashX = 1.28;
          c.squashY = 0.72;
          emitBurst(c.x, c.y + 3, 3, {
            colors: ['#ffe675', '#d98a18', '#b89f82'],
            speedMin: 12,
            speedMax: 34,
            gravity: 160,
            life: 0.24,
          });
          if (c.onSound) c.onSound('coin_bounce', c.bounces);

          if (c.bounces < 2) {
            c.vy = -Math.abs(c.vy) * 0.45;
            c.vx *= 0.55;
          } else {
            c.vy = 0;
            c.vx = 0;
            c.phase = 'settle';
            c.age = 0;
          }
        }
      } else if (c.phase === 'settle') {
        if (c.age >= c.settleDur) {
          c.phase = 'fly';
          c.flyT = 0;
          c.flyStartX = c.x;
          c.flyStartY = c.y;
          const midX = (c.x + c.targetX) * 0.5;
          const midY = (c.y + c.targetY) * 0.5;
          c.flyCtrlX = midX + (Math.random() - 0.5) * 90;
          c.flyCtrlY = Math.min(c.y, c.targetY) - 42 - Math.random() * 35;
          c.spinSpeed = 24;
        }
      } else if (c.phase === 'fly') {
        c.flyT += dt / c.flyDur;
        const t = easeInOutQuad(c.flyT);
        const u = 1 - t;
        c.x = u * u * c.flyStartX + 2 * u * t * c.flyCtrlX + t * t * c.targetX;
        c.y = u * u * c.flyStartY + 2 * u * t * c.flyCtrlY + t * t * c.targetY;

        c.trailTimer += dt;
        if (c.trailTimer >= 0.022) {
          c.trailTimer = 0;
          emitParticle({
            x: c.x,
            y: c.y,
            vx: (Math.random() - 0.5) * 14,
            vy: (Math.random() - 0.5) * 14,
            gravity: 0,
            maxLife: 0.24,
            size: 1,
            color: Math.random() < 0.4 ? '#ffffff' : '#ffe675',
            glowRgb: [1, 0.85, 0.3],
          });
        }

        if (c.flyT >= 1) {
          if (c.onCollect) c.onCollect(c.val);
          if (c.onSound) c.onSound('coin_collect');
          emitBurst(c.targetX, c.targetY, 4, {
            colors: ['#ffffff', '#fff7c2', '#f7be38'],
            speedMin: 18,
            speedMax: 48,
            gravity: 0,
            life: 0.22,
          });
          coins.splice(i, 1);
        }
      }
    }

    // 2. Update Containers
    for (let i = containers.length - 1; i >= 0; i--) {
      const b = containers[i];
      const cfg = b.cfg;
      b.age += dt;

      if (b.phase === 'wait') {
        if (b.age >= b.delay) {
          b.phase = 'arc';
          b.age = 0;
        }
        continue;
      }

      b.squashX += (1 - b.squashX) * Math.min(1, dt * 15);
      b.squashY += (1 - b.squashY) * Math.min(1, dt * 15);

      if (b.phase === 'arc') {
        b.vy += cfg.gravity * dt;
        b.x += b.vx * dt;
        b.y += b.vy * dt;

        if (b.y >= b.floorY && b.vy > 0) {
          b.y = b.floorY;
          b.squashX = 1.24;
          b.squashY = 0.76;

          if (b.hopsLeft > 0) {
            b.hopsLeft -= 1;
            b.vy = cfg.arcVy * cfg.bounceDamp;
            b.vx *= 0.22;
            emitBurst(b.x, b.y + 4, b.tier === 'bag' ? 5 : 8, {
              colors: ['#d4bfa0', '#9c8668', '#ffe675'],
              speedMin: 16,
              speedMax: 46,
              gravity: 140,
              life: 0.28,
            });
            if (b.onSound) b.onSound('land', b.tier);
          } else {
            b.vy = 0;
            b.vx = 0;
            b.phase = 'wobble';
            b.wobbleTimer = 0;
            if (cfg.shakeOnLand && b.onShake) b.onShake(cfg.shakeOnLand, 0.18);
            if (b.onSound) b.onSound('slam', b.tier);

            if (b.tier === 'silver' || b.tier === 'gold') {
              shockwaves.push({
                x: b.x,
                y: b.floorY + 2,
                rx: 4,
                maxRx: b.tier === 'gold' ? 38 : 24,
                life: 0,
                maxLife: b.tier === 'gold' ? 0.36 : 0.28,
                color: b.tier === 'gold' ? '#ffe675' : '#8cd9ff',
              });
            }
            emitBurst(b.x, b.y + 4, b.tier === 'gold' ? 16 : 9, {
              colors: b.tier === 'silver'
                ? ['#ffffff', '#8cd9ff', '#33a6ff']
                : b.tier === 'gold'
                  ? ['#ffffff', '#fff7c2', '#ffd447']
                  : ['#e6c896', '#a35f36', '#ffe675'],
              speedMin: 22,
              speedMax: b.tier === 'gold' ? 92 : 55,
              gravity: 190,
              life: 0.36,
            });
          }
        }
      } else if (b.phase === 'wobble') {
        b.wobbleTimer += dt;
        const p = clamp(b.wobbleTimer / cfg.wobbleDur, 0, 1);
        const freq = b.tier === 'gold' ? 28 + p * 26 : 22 + p * 14;
        b.rot = Math.sin(b.wobbleTimer * freq) * cfg.wobbleAmp * (1 - p * 0.25);
        b.squashX = 1 + Math.sin(b.wobbleTimer * freq * 0.5) * 0.08 * (1 + p);
        b.squashY = 1 / b.squashX;

        // Rising anticipation motes for silver & gold
        if ((b.tier === 'silver' || b.tier === 'gold') && Math.random() < dt * 26) {
          emitParticle({
            x: b.x + (Math.random() - 0.5) * 18,
            y: b.y + 2,
            vx: (Math.random() - 0.5) * 10,
            vy: -(28 + Math.random() * 44),
            gravity: -15,
            maxLife: 0.45,
            size: 1,
            color: b.tier === 'gold' ? '#fff7c2' : '#8cd9ff',
            glowRgb: cfg.rgb,
          });
        }

        if (b.wobbleTimer >= cfg.wobbleDur) {
          b.phase = 'open';
          b.openTimer = 0;
          b.rot = 0;
          b.squashX = 1.32;
          b.squashY = 0.72;

          if (cfg.shakeOnOpen && b.onShake) b.onShake(cfg.shakeOnOpen, 0.26);
          if (b.onSound) b.onSound('open', b.tier);
          if (b.onOpen) b.onOpen(b);

          // Explosive celebratory burst on open
          const burstColors = b.tier === 'bag'
            ? ['#fff7cc', '#ffd966', '#ff9d2e']
            : b.tier === 'box'
              ? ['#ffffff', '#8cffb8', '#ffe680']
              : b.tier === 'silver'
                ? ['#ffffff', '#b8eeff', '#33a6ff']
                : ['#ffffff', '#fff7c2', '#ffd447', '#ff335c'];

          const burstCount = b.tier === 'gold' ? 38 : b.tier === 'silver' ? 24 : 14;
          emitBurst(b.x, b.y - 8, burstCount, {
            colors: burstColors,
            speedMin: 28,
            speedMax: b.tier === 'gold' ? 128 : 84,
            gravity: b.tier === 'gold' ? 185 : 210,
            life: b.tier === 'gold' ? 0.65 : 0.46,
            glowRgb: cfg.openRgb,
          });

          if (b.tier === 'silver' || b.tier === 'gold') {
            shockwaves.push({
              x: b.x,
              y: b.floorY + 2,
              rx: 6,
              maxRx: b.tier === 'gold' ? 52 : 34,
              life: 0,
              maxLife: b.tier === 'gold' ? 0.44 : 0.32,
              color: b.tier === 'gold' ? '#ffffff' : '#b8eeff',
            });
          }

          // Pop out item icons
          const popList = b.items.length ? b.items : [{ kind: 'relic', label: b.label }];
          popList.forEach((it, idx) => {
            const spec = typeof it === 'string' ? { kind: it } : it;
            const dir = popList.length === 1 ? (idx % 2 === 0 ? 1 : -1) : (idx - (popList.length - 1) / 2);
            spawnItemPop(b.x, b.y - 8, spec.kind || 'relic', spec.label || b.label, {
              dir: dir === 0 ? 0.35 : dir,
              floorY: b.floorY,
              color: b.tier === 'silver' ? '#b8eeff' : b.tier === 'box' ? '#8cffb8' : '#fff2a6',
              glowRgb: cfg.openRgb,
            });
          });

          // Bonus gold fountain from container
          if (b.gold > 0) {
            spawnGold(b.x, b.y - 10, b.gold, {
              floorY: b.floorY + 2,
              targetX: b.targetX,
              targetY: b.targetY,
              onGoldCollect: b.onGoldCollect,
              onSound: b.onSound,
            });
          }

          // Tier label
          if (b.label) {
            labels.push({
              x: b.x,
              y: b.y - 24,
              vy: -14,
              text: b.label,
              color: b.tier === 'silver' ? '#9ee6ff' : b.tier === 'box' ? '#8cffb8' : '#ffe675',
              life: 0,
              maxLife: 1.35,
            });
          }
        }
      } else if (b.phase === 'open') {
        b.openTimer += dt;
        if (b.tier === 'gold' && b.openTimer < 0.55 && Math.random() < dt * 28) {
          emitParticle({
            x: b.x + (Math.random() - 0.5) * 14,
            y: b.y - 12,
            vx: (Math.random() - 0.5) * 44,
            vy: -(48 + Math.random() * 58),
            gravity: 160,
            maxLife: 0.48,
            size: Math.random() < 0.35 ? 2 : 1,
            color: Math.random() < 0.4 ? '#ffffff' : '#ffd447',
            glowRgb: [1, 0.9, 0.45],
          });
        }
        if (b.openTimer >= cfg.holdDur) {
          b.phase = 'fade';
          b.openTimer = 0;
        }
      } else if (b.phase === 'fade') {
        b.openTimer += dt;
        b.alpha = clamp(1 - b.openTimer / 0.35, 0, 1);
        if (b.alpha <= 0) {
          containers.splice(i, 1);
        }
      }
    }

    // 3. Update Pop-Out Items
    for (let i = popItems.length - 1; i >= 0; i--) {
      const it = popItems[i];
      it.age += dt;
      if (!it.landed) {
        it.vy += it.gravity * dt;
        it.x += it.vx * dt;
        it.y += it.vy * dt;
        if (it.y >= it.floorY - 12 && it.vy > 0) {
          it.y = it.floorY - 12;
          it.vy = -it.vy * 0.32;
          it.vx *= 0.45;
          if (Math.abs(it.vy) < 28) {
            it.vy = 0;
            it.vx = 0;
            it.landed = true;
            it.age = 0;
          }
        }
      } else if (it.age >= it.holdDur) {
        emitBurst(it.x, it.y, 5, {
          colors: ['#ffffff', it.color],
          speedMin: 10,
          speedMax: 32,
          gravity: -20,
          life: 0.25,
          glowRgb: it.glowRgb,
        });
        popItems.splice(i, 1);
      }
    }

    // 4. Update Particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.life += dt;
      if (p.life >= p.maxLife) {
        particles.splice(i, 1);
        continue;
      }
      p.vy += p.gravity * dt;
      const damp = Math.pow(p.drag, dt * 60);
      p.vx *= damp;
      p.vy *= damp;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }

    // 5. Update Shockwaves
    for (let i = shockwaves.length - 1; i >= 0; i--) {
      const s = shockwaves[i];
      s.life += dt;
      if (s.life >= s.maxLife) {
        shockwaves.splice(i, 1);
      }
    }

    // 6. Update Labels
    for (let i = labels.length - 1; i >= 0; i--) {
      const l = labels[i];
      l.life += dt;
      l.y += l.vy * dt;
      l.vy *= Math.pow(0.92, dt * 60);
      if (l.life >= l.maxLife) {
        labels.splice(i, 1);
      }
    }
  }

  function render(ctx) {
    const sprites = getLootSprites();
    ctx.save();
    ctx.imageSmoothingEnabled = false;

    // 1. Ground shadows & shockwaves
    for (const c of coins) {
      if (c.phase === 'wait' || c.phase === 'fly') continue;
      const h = Math.max(0, c.floorY - c.y);
      const sw = Math.max(4, Math.round(8 - h * 0.08));
      ctx.fillStyle = 'rgba(8, 6, 22, 0.42)';
      ctx.fillRect(Math.round(c.x - sw / 2), Math.round(c.floorY + 3), sw, 2);
    }
    for (const b of containers) {
      if (b.phase === 'wait') continue;
      const h = Math.max(0, b.floorY - b.y);
      const baseW = b.tier === 'gold' ? 22 : b.tier === 'silver' ? 18 : b.tier === 'box' ? 16 : 14;
      const sw = Math.max(6, Math.round(baseW - h * 0.12));
      ctx.save();
      ctx.globalAlpha = 0.48 * b.alpha;
      ctx.fillStyle = INK;
      ctx.fillRect(Math.round(b.x - sw / 2), Math.round(b.floorY + 2), sw, 3);
      ctx.restore();
    }
    for (const s of shockwaves) {
      const p = easeOutCubic(s.life / s.maxLife);
      const rx = Math.round(4 + (s.maxRx - 4) * p);
      const ry = Math.max(2, Math.round(rx * 0.28));
      ctx.save();
      ctx.globalAlpha = clamp(1 - p, 0, 1) * 0.9;
      ctx.fillStyle = s.color;
      // Crisp stepped pixel ellipse ring
      for (let a = 0; a < 32; a++) {
        const ang = (a / 32) * Math.PI * 2;
        const px = Math.round(s.x + Math.cos(ang) * rx);
        const py = Math.round(s.y + Math.sin(ang) * ry);
        ctx.fillRect(px, py, 2, 1);
      }
      ctx.restore();
    }

    // 2. Containers (sorted by floorY)
    const sortedContainers = [...containers].sort((a, b) => a.floorY - b.floorY);
    for (const b of sortedContainers) {
      if (b.phase === 'wait') continue;
      const set = sprites[b.tier];
      const img = (b.phase === 'open' || b.phase === 'fade') ? set.open : set.closed;
      const w = img.width;
      const h = img.height;

      ctx.save();
      ctx.globalAlpha = b.alpha;
      const isUpright = Math.abs(b.rot) < 0.015 && Math.abs(b.squashX - 1) < 0.03 && Math.abs(b.squashY - 1) < 0.03;
      if (isUpright) {
        ctx.drawImage(img, Math.round(b.x - w / 2), Math.round(b.y - h + 3));
      } else {
        ctx.translate(Math.round(b.x), Math.round(b.y + 3));
        if (Math.abs(b.rot) >= 0.015) ctx.rotate(b.rot);
        ctx.scale(b.squashX, b.squashY);
        ctx.drawImage(img, Math.round(-w / 2), -h);
      }
      ctx.restore();
    }

    // 3. Coins
    for (const c of coins) {
      if (c.phase === 'wait') continue;
      const frame = sprites.coin[Math.floor(c.spinPhase) % 6];
      const w = frame.width;
      const h = frame.height;
      const isUpright = Math.abs(c.squashX - 1) < 0.04 && Math.abs(c.squashY - 1) < 0.04;
      if (isUpright) {
        ctx.drawImage(frame, Math.round(c.x - w / 2), Math.round(c.y - h / 2));
      } else {
        ctx.save();
        ctx.translate(Math.round(c.x), Math.round(c.y + 4));
        ctx.scale(c.squashX, c.squashY);
        ctx.drawImage(frame, Math.round(-w / 2), -h + 1);
        ctx.restore();
      }
    }

    // 4. Pop-Out Loot Icons
    for (const it of popItems) {
      const img = sprites.icons[it.kind] || sprites.icons.relic;
      const bob = it.landed ? Math.round(Math.sin(it.age * 6.5) * 1.5) : 0;
      const alpha = it.landed && it.age > it.holdDur - 0.25
        ? clamp((it.holdDur - it.age) / 0.25, 0, 1)
        : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.drawImage(img, Math.round(it.x - img.width / 2), Math.round(it.y - img.height / 2 + bob));
      ctx.restore();
    }

    // 5. Crisp Pixel Particles
    for (const p of particles) {
      const t = p.life / p.maxLife;
      const alpha = t > 0.72 ? clamp(1 - (t - 0.72) / 0.28, 0, 1) : 1;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.fillStyle = p.color;
      const px = Math.round(p.x);
      const py = Math.round(p.y);
      ctx.fillRect(px, py, p.size, p.size);
      ctx.restore();
    }

    // 6. Crisp 1:1 Pixel Labels
    for (const l of labels) {
      const t = l.life / l.maxLife;
      const alpha = t > 0.7 ? clamp(1 - (t - 0.7) / 0.3, 0, 1) : 1;
      drawPixelLabel(ctx, l.text, l.x, l.y, l.color, alpha);
    }

    ctx.restore();
  }

  function getBloomLights() {
    const lights = [];

    for (const b of containers) {
      if (b.phase === 'wait') continue;
      const cfg = b.cfg;
      if (b.phase === 'wobble') {
        const p = clamp(b.wobbleTimer / cfg.wobbleDur, 0, 1);
        const pulse = 0.75 + 0.25 * Math.sin(b.wobbleTimer * 18);
        lights.push({
          x: b.x,
          y: b.y - 6,
          rgb: cfg.rgb,
          intensity: (0.35 + 0.65 * p) * pulse,
          radius: b.tier === 'gold' ? 54 : b.tier === 'silver' ? 40 : 22,
          pillarHeight: cfg.beamHeight * (0.45 + 0.55 * p),
          pillarWidth: cfg.beamWidth * (0.75 + 0.25 * p),
          flare: p > 0.7 ? (p - 0.7) * 1.4 : 0,
        });
      } else if (b.phase === 'open' || b.phase === 'fade') {
        const fade = b.phase === 'fade' ? b.alpha : clamp(1 - b.openTimer / (cfg.holdDur * 0.9), 0.18, 1);
        const flash = b.phase === 'open' && b.openTimer < 0.28 ? 1 - b.openTimer / 0.28 : 0;
        lights.push({
          x: b.x,
          y: b.y - 10,
          rgb: cfg.openRgb,
          intensity: (0.55 + flash * 0.9) * fade,
          radius: (b.tier === 'gold' ? 76 : b.tier === 'silver' ? 54 : 32) * (1 + flash * 0.35),
          pillarHeight: cfg.beamHeight * (0.65 + flash * 0.5) * fade,
          pillarWidth: cfg.beamWidth * (1 + flash * 0.6),
          flare: cfg.flareOnOpen * (0.25 + flash * 1.1) * fade,
        });
      }
    }

    for (const c of coins) {
      if (c.phase === 'fly') {
        lights.push({
          x: c.x,
          y: c.y,
          rgb: [1.0, 0.86, 0.32],
          intensity: 0.42,
          radius: 14,
          pillarHeight: 0,
          pillarWidth: 0,
          flare: 0,
        });
      }
    }

    for (const it of popItems) {
      lights.push({
        x: it.x,
        y: it.y,
        rgb: it.glowRgb,
        intensity: 0.52,
        radius: 18,
        pillarHeight: 0,
        pillarWidth: 0,
        flare: 0.22,
      });
    }

    return lights;
  }

  function fastCollect() {
    for (let i = containers.length - 1; i >= 0; i--) {
      const b = containers[i];
      if (b.gold > 0) {
        spawnGold(b.x, b.y - 6, b.gold, {
          floorY: b.floorY,
          targetX: b.targetX,
          targetY: b.targetY,
          onGoldCollect: b.onGoldCollect,
          onSound: b.onSound,
        });
        b.gold = 0;
      }
      if (b.phase === 'wait') {
        containers.splice(i, 1);
      } else {
        b.phase = 'fade';
        b.openTimer = Math.max(b.openTimer, 0.15);
      }
    }
    for (const c of coins) {
      if (c.phase !== 'fly') {
        c.phase = 'fly';
        c.flyT = 0;
        c.flyStartX = c.x;
        c.flyStartY = c.y;
        c.flyCtrlX = (c.x + c.targetX) * 0.5;
        c.flyCtrlY = Math.min(c.y, c.targetY) - 24;
        c.flyDur = 0.22 + Math.random() * 0.08;
        c.spinSpeed = 26;
      }
    }
    for (const it of popItems) {
      it.landed = true;
      it.age = Math.max(it.age, it.holdDur - 0.22);
    }
  }

  function clear() {
    coins.length = 0;
    containers.length = 0;
    popItems.length = 0;
    particles.length = 0;
    shockwaves.length = 0;
    labels.length = 0;
  }

  function setDefaults(next = {}) {
    if (next.floorY != null) defaultFloorY = next.floorY;
    if (next.targetX != null) defaultTargetX = next.targetX;
    if (next.targetY != null) defaultTargetY = next.targetY;
  }

  return {
    spawnGold,
    spawnBatch,
    update,
    render,
    getBloomLights,
    fastCollect,
    clear,
    setDefaults,
    get activeCount() {
      return coins.length + containers.length + popItems.length + particles.length;
    },
  };
}
