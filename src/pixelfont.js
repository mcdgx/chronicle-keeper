// Crisp 32-bit Luminous Gem-Core pixel bitmap font (2C: tall 8x13 heroic numerals, 1px dark-ink rim, 2px drop-depth shadow, zero mixels).

const BIG_GLYPHS = {
  '0': ['..####..', '.######.', '###..###', '##....##', '##....##', '##...###', '##..####', '##.###.#', '###...##', '##....##', '##....##', '.######.', '..####..'],
  '1': ['...###..', '..####..', '.#####..', '...###..', '...###..', '...###..', '...###..', '...###..', '...###..', '...###..', '...###..', '.######.', '.######.'],
  '2': ['.######.', '########', '##....##', '......##', '......##', '.....###', '...####.', '..####..', '.###....', '###.....', '##......', '########', '########'],
  '3': ['.######.', '########', '##....##', '......##', '.....###', '..#####.', '..#####.', '.....###', '......##', '......##', '##....##', '########', '.######.'],
  '4': ['....###.', '...####.', '..#####.', '.###.##.', '###..##.', '##...##.', '##...##.', '########', '########', '.....##.', '.....##.', '.....##.', '....####'],
  '5': ['########', '########', '##......', '##......', '#######.', '########', '......##', '......##', '......##', '......##', '##....##', '########', '.######.'],
  '6': ['..#####.', '.######.', '###.....', '##......', '##......', '#######.', '########', '##....##', '##....##', '##....##', '##....##', '########', '.######.'],
  '7': ['########', '########', '##...###', '....###.', '....###.', '...###..', '...###..', '..###...', '..###...', '..###...', '..###...', '..###...', '..###...'],
  '8': ['.######.', '########', '##....##', '##....##', '###..###', '.######.', '.######.', '###..###', '##....##', '##....##', '##....##', '########', '.######.'],
  '9': ['.######.', '########', '##....##', '##....##', '##....##', '##....##', '########', '.#######', '......##', '......##', '.....###', '.######.', '.#####..'],
  '+': ['........', '........', '........', '...##...', '...##...', '.######.', '.######.', '...##...', '...##...', '........', '........', '........', '........'],
  '-': ['........', '........', '........', '........', '........', '.######.', '.######.', '........', '........', '........', '........', '........', '........'],
  ',': ['...', '...', '...', '...', '...', '...', '...', '...', '...', '...', '.##', '.##', '##.'],
  '!': ['###', '###', '###', '###', '###', '###', '###', '.#.', '.#.', '...', '###', '###', '###'],
};

const SMALL_GLYPHS = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#'],
  B: ['####.', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#..##', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '###'],
  J: ['..###', '...#.', '...#.', '#..#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '###..', '#..#.', '#...#', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '.###.', '....#', '#...#', '.###.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '.#.#.', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['.#.', '##.', '.#.', '.#.', '.#.', '###'],
  '2': ['.###.', '#...#', '..##.', '.#...', '#....', '#####'],
  '3': ['####.', '....#', '.###.', '....#', '#...#', '.###.'],
  '4': ['#..#.', '#..#.', '#####', '...#.', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '.####', '....#', '#...#', '.###.'],
  '!': ['##', '##', '##', '##', '..', '##'],
  '+': ['.....', '..#..', '#####', '..#..', '.....', '.....'],
  '-': ['....', '....', '####', '....', '....', '....'],
  '/': ['...#', '..#.', '.#..', '.#..', '#...', '#...'],
  '.': ['..', '..', '..', '..', '##', '##'],
  '\u00b7': ['..', '..', '##', '##', '..', '..'],
  ':': ['..', '##', '..', '..', '##', '..'],
  ',': ['..', '..', '..', '##', '##', '.#'],
  '%': ['##..#', '##.#.', '..#..', '.#.##', '#..##', '.....'],
  ' ': ['..', '..', '..', '..', '..', '..'],
};

export const POPUP_PALETTES = {
  damage:   { spec: '#ffffff', top: '#fff6d6', mid: '#f2c76e', bot: '#b87124', outline: '#120a05', rim: '#e0a94c', glow: 'rgba(255,204,102,0.48)', spark: '#ffe89c' },
  weak:     { spec: '#ffffff', top: '#d8fbff', mid: '#56dcff', bot: '#1b76eb', outline: '#051024', rim: '#48c8ff', glow: 'rgba(64,205,255,0.68)', spark: '#9cf2ff' },
  crit:     { spec: '#fffef2', top: '#ffd4e0', mid: '#ff487c', bot: '#ba124a', outline: '#1a030c', rim: '#ff4a7e', glow: 'rgba(255,66,126,0.74)', spark: '#ff9ebb' },
  resist:   { spec: '#f2f6fc', top: '#cfd9e8', mid: '#8e9eb5', bot: '#56657c', outline: '#0a0e16', rim: '#7e8fa8', glow: 'rgba(130,154,186,0.22)', spark: '#b8c6db' },
  enemy:    { spec: '#fff8f4', top: '#ffd8cc', mid: '#ff7054', bot: '#c42230', outline: '#200508', rim: '#ff6e54', glow: 'rgba(255,92,72,0.52)', spark: '#ffb09c' },
  heal:     { spec: '#ffffff', top: '#dcffeb', mid: '#56ffa6', bot: '#169c52', outline: '#04170d', rim: '#3ce88a', glow: 'rgba(64,255,152,0.58)', spark: '#a4ffd0' },
  weakTag:  { spec: '#ffffff', top: '#d8fbff', mid: '#56dcff', bot: '#1b76eb', outline: '#051024', rim: '#48c8ff', glow: 'rgba(64,205,255,0.62)', spark: '#9cf2ff' },
  critTag:  { spec: '#fffef2', top: '#ffd4e0', mid: '#ff487c', bot: '#ba124a', outline: '#1a030c', rim: '#ff4a7e', glow: 'rgba(255,66,126,0.68)', spark: '#ff9ebb' },
  guardTag: { spec: '#f2f6fc', top: '#cfd9e8', mid: '#8e9eb5', bot: '#56657c', outline: '#0a0e16', rim: '#7e8fa8', glow: 'rgba(130,154,186,0.22)', spark: '#b8c6db' },
  aegisTag: { spec: '#ffffff', top: '#dff6ff', mid: '#78d2ff', bot: '#2478cc', outline: '#071426', rim: '#62c4ff', glow: 'rgba(98,196,255,0.50)', spark: '#b8ebff' },
  breakTag: { spec: '#fffef4', top: '#ffe6b8', mid: '#ff9e3d', bot: '#d43224', outline: '#200605', rim: '#ff9e3d', glow: 'rgba(255,148,54,0.68)', spark: '#ffd28c' },
  buffTag:  { spec: '#ffffff', top: '#fff8cc', mid: '#ffe45e', bot: '#d48d1a', outline: '#181005', rim: '#f0be42', glow: 'rgba(255,218,86,0.50)', spark: '#fff0a4' },
  white:    { spec: '#ffffff', top: '#f4f8ff', mid: '#dce6f8', bot: '#a8b8d6', outline: '#0c1020', rim: '#b8c8e2', glow: 'rgba(220,235,255,0.35)', spark: '#ffffff' },
  gold:     { spec: '#ffffff', top: '#fff6d0', mid: '#f8d268', bot: '#c48220', outline: '#160d04', rim: '#e8b648', glow: 'rgba(255,212,96,0.58)', spark: '#ffe994' },
  parry:    { spec: '#ffffff', top: '#fff8d0', mid: '#ffe468', bot: '#dc8818', outline: '#180c04', rim: '#f5be3d', glow: 'rgba(255,224,96,0.68)', spark: '#fff0a0' },
  flash:    { spec: '#ffffff', top: '#ffffff', mid: '#ffffff', bot: '#f5f9ff', outline: '#100c14', rim: '#ffffff', glow: 'rgba(255,255,255,0.7)', spark: '#ffffff' },
};

const glyphCache = new Map();
const OUTLINE_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];

function buildGlyphSprite(rows, pal, isBig) {
  const h = rows.length;
  const w = rows[0].length;
  const off = document.createElement('canvas');
  off.width = w + 3;
  off.height = h + 4;
  const g = off.getContext('2d');
  g.imageSmoothingEnabled = false;

  const filled = (x, y) => y >= 0 && y < h && x >= 0 && x < w && rows[y][x] === '#';

  // 1) Crisp 2px solid cast drop-depth shadow (guarantees readability on both dark Citadel & bright Sunlit Glade)
  g.fillStyle = 'rgba(4, 5, 10, 0.92)';
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!filled(x, y)) continue;
      g.fillRect(x + 1, y + 3, 1, 1);
      g.fillRect(x + 2, y + 3, 1, 1);
      g.fillRect(x + 2, y + 2, 1, 1);
    }
  }

  // 2) Pure unbroken 1px 8-neighbor dark-ink outline
  g.fillStyle = pal.outline;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!filled(x, y)) continue;
      for (const [dx, dy] of OUTLINE_DIRS) {
        if (!filled(x + dx, y + dy)) g.fillRect(x + 1 + dx, y + 1 + dy, 1, 1);
      }
    }
  }

  // 3) 2C Luminous Gem-Core interior shading (bright top/inner core + rich jewel ramp)
  const spec = pal.spec ?? pal.top;
  for (let y = 0; y < h; y++) {
    const fy = y / Math.max(1, h - 1);
    for (let x = 0; x < w; x++) {
      if (!filled(x, y)) continue;
      if (!isBig) {
        g.fillStyle = fy < 0.38 ? spec : fy < 0.72 ? pal.top : pal.mid;
      } else {
        const topOpen = !filled(x, y - 1);
        const edge = topOpen || !filled(x, y + 1) || !filled(x - 1, y) || !filled(x + 1, y);
        if (topOpen) g.fillStyle = spec;
        else if (!edge && fy < 0.52) g.fillStyle = spec;
        else if (fy < 0.36) g.fillStyle = pal.top;
        else if (fy < 0.70) g.fillStyle = pal.mid;
        else g.fillStyle = pal.bot;
      }
      g.fillRect(x + 1, y + 1, 1, 1);
    }
  }

  return { canvas: off, w, h };
}

function getGlyph(setKey, ch, paletteKey) {
  const table = setKey === 'big' ? BIG_GLYPHS : SMALL_GLYPHS;
  const rows = table[ch] ?? (setKey === 'small' ? SMALL_GLYPHS[ch.toUpperCase()] : null);
  if (!rows) return null;
  const key = setKey + ':' + ch + ':' + paletteKey;
  let sprite = glyphCache.get(key);
  if (!sprite) {
    sprite = buildGlyphSprite(rows, POPUP_PALETTES[paletteKey] ?? POPUP_PALETTES.damage, setKey === 'big');
    glyphCache.set(key, sprite);
  }
  return sprite;
}

export function measurePixelText(text, setKey = 'small', scale = 1, tracking = 2) {
  const str = String(text);
  let total = 0;
  for (let i = 0; i < str.length; i++) {
    const sp = getGlyph(setKey, str[i], 'white');
    const w = sp ? sp.w : 3;
    total += (w + (i < str.length - 1 ? tracking : 0)) * scale;
  }
  return total;
}

export function drawPixelText(ctx, text, x, y, {
  set = 'small',
  palette = 'white',
  align = 'center',
  scale = 1,
  tracking = 2,
  shinePos = -99,
} = {}) {
  const str = String(text);
  const totalW = measurePixelText(str, set, scale, tracking);
  let cursor = align === 'left' ? x : align === 'right' ? x - totalW : x - totalW / 2;
  const h = (set === 'big' ? 13 : 6) * scale;
  const drawY = Math.round(y - h / 2);
  ctx.imageSmoothingEnabled = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    const pal = Math.abs(i - shinePos) < 0.85 ? 'flash' : palette;
    const sp = getGlyph(set, ch, pal);
    if (sp) {
      const dx = Math.round(cursor - scale);
      ctx.drawImage(sp.canvas, dx, drawY - scale, sp.canvas.width * scale, sp.canvas.height * scale);
      cursor += (sp.w + tracking) * scale;
    } else {
      cursor += (3 + tracking) * scale;
    }
  }
}

export function drawSparkle(ctx, x, y, size, color = '#ffffff') {
  const rx = Math.round(x);
  const ry = Math.round(y);
  ctx.fillStyle = color;
  if (size <= 1) {
    ctx.fillRect(rx, ry, 1, 1);
    return;
  }
  const arm = Math.round(size);
  ctx.fillRect(rx - arm, ry, arm * 2 + 1, 1);
  ctx.fillRect(rx, ry - arm, 1, arm * 2 + 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(rx, ry, 1, 1);
}

export function drawAnimatedPopup(ctx, popup, elapsed, x, y, reduceMotion = false) {
  if (popup.total) return false;
  const { value, tag, heal, isHeroTarget } = popup;
  const isNumeric = typeof value === 'number' || /^[+-]?\d/.test(String(value));
  const rawText = typeof value === 'number' ? value.toLocaleString('en-US') :
    (heal && /^\+\d+$/.test(String(value)) ? '+' + Number(String(value).slice(1)).toLocaleString('en-US') : String(value));

  const upperTag = String(tag ?? '').toUpperCase();
  const isWeak = upperTag === 'WEAKNESS!' || upperTag.includes('WEAK');
  const isWeakCrit = upperTag === 'WEAK CRIT!';
  const isPierce = upperTag === 'PIERCE!';
  const isCrit = upperTag === 'CRITICAL!' || isPierce || isWeakCrit;
  const isResist = upperTag === 'RESIST';
  const isGuardHit = upperTag === 'GUARD' && isNumeric;
  const isBreak = rawText === 'BREAK!';
  const isParry = Boolean(popup.parry) || rawText === 'PARRY!';
  const isBigHit = isWeak || isCrit || isParry || isBreak;
  const totalLife = popup.life ?? (isBigHit ? 1.38 : 1.18);
  if (elapsed < 0 || elapsed > totalLife) return false;

  const mainPal = isParry ? 'parry'
    : heal
      ? (rawText === 'GUARD' || rawText === 'AEGIS' || rawText === 'ICE BARRIER' || rawText === 'BARRIER' ? 'aegisTag'
        : rawText === 'HASTE' || rawText === 'VALOR!' || rawText === 'OVERCHARGE!' || rawText.startsWith('USES') ? 'buffTag' : 'heal')
    : isBreak ? 'breakTag'
    : isCrit ? 'crit'
    : isWeak ? 'weak'
    : (isResist || isGuardHit) ? 'resist'
    : isHeroTarget ? 'enemy'
    : 'damage';

  const tagPal = isParry ? 'gold'
    : isCrit ? 'critTag'
    : isWeak ? 'weakTag'
    : (isResist || isGuardHit) ? 'guardTag'
    : 'buffTag';

  const palObj = POPUP_PALETTES[mainPal] ?? POPUP_PALETTES.damage;
  const tagPalObj = POPUP_PALETTES[tagPal] ?? palObj;
  const setKey = isNumeric ? 'big' : 'small';
  const tracking = isNumeric ? 1 : 2;
  const fadeAlpha = Math.min(1, (totalLife - elapsed) / 0.25);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = Math.max(0, fadeAlpha);

  // 0a) Subtle HD-2D additive bloom halo behind big hits & heals
  if (!reduceMotion && (isBigHit || (heal && isNumeric)) && elapsed < 0.72) {
    const ga = (1 - elapsed / 0.72) * (isBigHit ? 0.44 : 0.28);
    const rad = isCrit ? 28 : 22;
    const rg = ctx.createRadialGradient(x, y, 1, x, y, rad);
    rg.addColorStop(0, palObj.glow);
    rg.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = ga * fadeAlpha;
    ctx.fillStyle = rg;
    ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    ctx.restore();
  }

  // 0b) Crisp 1px horizontal pixel lens-glint on frames 0..160ms for big hits
  if (!reduceMotion && isBigHit && elapsed < 0.16) {
    const ge = Math.sin((elapsed / 0.16) * Math.PI);
    const gw = Math.round((isCrit ? 32 : 24) * ge);
    if (gw > 1) {
      ctx.save();
      ctx.globalCompositeOperation = 'lighter';
      ctx.globalAlpha = Math.min(1, ge * 0.95) * fadeAlpha;
      ctx.fillStyle = palObj.spark;
      ctx.fillRect(Math.round(x - gw), Math.round(y), gw * 2, 1);
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(Math.round(x - gw * 0.55), Math.round(y), Math.round(gw * 1.1), 1);
      ctx.restore();
    }
  }

  // 1) Luminous Callout Tag with crisp 1px pixel underline accent cleanly above the numeral
  if (upperTag) {
    const tagSlide = reduceMotion ? 0 : elapsed < 0.10
      ? Math.round(-3 * (1 - elapsed / 0.10) ** 2) : 0;
    const tagLift = !reduceMotion && elapsed > totalLife - 0.25
      ? Math.round(-5 * ((elapsed - (totalLife - 0.25)) / 0.25)) : 0;
    const tagY = Math.round(y - (isBigHit ? 19 : 16) + tagSlide + tagLift);
    const tagW = measurePixelText(upperTag, 'small', 1, 2);

    // Crisp 1px metallic underline bar with 2px breathing room below tag glyphs
    const barX = Math.round(x - tagW / 2 - 2);
    const barW = Math.round(tagW + 4);
    ctx.fillStyle = tagPalObj.outline;
    ctx.fillRect(barX - 1, tagY + 5, barW + 2, 3);
    ctx.fillStyle = tagPalObj.rim;
    ctx.fillRect(barX, tagY + 6, barW, 1);

    const tagShine = !reduceMotion && isBigHit && elapsed > 0.14 && elapsed < 0.50
      ? ((elapsed - 0.14) / 0.36) * (upperTag.length + 1) - 0.5 : -99;
    drawPixelText(ctx, upperTag, x, tagY, {
      set: 'small',
      palette: tagPal,
      scale: 1,
      tracking: 2,
      shinePos: tagShine,
    });
  }

  // 2) Tall 8x13 Gem-Core 1:1 integer-snapped digits with traveling white-hot pixel sheen sweep
  const chars = [...rawText];
  const widths = chars.map((ch) => getGlyph(setKey, ch, mainPal)?.w ?? 3);
  const totalW = widths.reduce((sum, w) => sum + w, 0) + Math.max(0, chars.length - 1) * tracking;
  let cursor = Math.round(x - totalW / 2);
  const glyphH = setKey === 'big' ? 13 : 6;
  const sheenIdx = (!reduceMotion && isNumeric && elapsed > 0.16 && elapsed < 0.52)
    ? ((elapsed - 0.16) / 0.36) * (chars.length + 1) - 0.5 : -99;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const cw = widths[i];
    const stagger = reduceMotion ? 0 : i * (isNumeric ? 0.018 : 0.015);
    const t = elapsed - stagger;
    if (t >= 0) {
      let dy = 0;
      let useFlash = false;
      if (!reduceMotion) {
        if (heal || !isNumeric) {
          const rise = Math.min(1, t / 0.48);
          dy = Math.round(-11 * (1 - (1 - rise) ** 3));
          useFlash = t < 0.05;
        } else {
          const peak = isBigHit ? 10 : (isResist || isGuardHit) ? 4 : 7;
          if (t < 0.22) {
            dy = Math.round(-Math.sin((t / 0.22) * Math.PI) * peak);
            useFlash = t < 0.05;
          } else if (t > totalLife - 0.25) {
            dy = Math.round(-6 * ((t - (totalLife - 0.25)) / 0.25));
          }
        }
      }
      const isSheen = Math.abs(i - sheenIdx) < 0.65;
      const sp = getGlyph(setKey, ch, (useFlash || isSheen) ? 'flash' : mainPal);
      if (sp) ctx.drawImage(sp.canvas, cursor - 1, Math.round(y - glyphH / 2) + dy - 1);
    }
    cursor += cw + tracking;
  }

  // 3) 2-step animated pixel 4-point star flares on Crits, Weakness, Parry, Break & Heals
  if (!reduceMotion && (isBigHit || (heal && isNumeric)) && elapsed > 0.06 && elapsed < 0.60) {
    const f = Math.sin(((elapsed - 0.06) / 0.54) * Math.PI);
    const arm = f > 0.58 ? 2 : 1;
    if (f > 0.18) {
      drawSparkle(ctx, x - totalW / 2 - 5, y - 6, arm, palObj.spark);
      drawSparkle(ctx, x + totalW / 2 + 5, y + 4, Math.max(1, arm - 1), palObj.spark);
    }
  }

  ctx.restore();
  return true;
}
