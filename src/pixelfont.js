// Crisp 16-bit pixel bitmap font (pure 1px full outline, zero spurs/notches/mixels) for animated battle popups.

const BIG_GLYPHS = {
  '0': ['.####.', '##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '##..##', '.####.'],
  '1': ['..##..', '.###..', '..##..', '..##..', '..##..', '..##..', '..##..', '..##..', '.####.'],
  '2': ['.####.', '##..##', '....##', '...##.', '..##..', '.##...', '##....', '##....', '######'],
  '3': ['.####.', '##..##', '....##', '....##', '..###.', '....##', '....##', '##..##', '.####.'],
  '4': ['...##.', '..###.', '.##.##', '##..##', '##..##', '######', '....##', '....##', '....##'],
  '5': ['######', '##....', '##....', '#####.', '....##', '....##', '....##', '##..##', '.####.'],
  '6': ['..###.', '.##...', '##....', '#####.', '##..##', '##..##', '##..##', '##..##', '.####.'],
  '7': ['######', '....##', '...##.', '...##.', '..##..', '..##..', '.##...', '.##...', '.##...'],
  '8': ['.####.', '##..##', '##..##', '##..##', '.####.', '##..##', '##..##', '##..##', '.####.'],
  '9': ['.####.', '##..##', '##..##', '##..##', '.#####', '....##', '...##.', '..##..', '.###..'],
  '+': ['.....', '.....', '..#..', '..#..', '#####', '..#..', '..#..', '.....', '.....'],
  '-': ['.....', '.....', '.....', '.....', '#####', '.....', '.....', '.....', '.....'],
  ',': ['..', '..', '..', '..', '..', '..', '##', '##', '.#'],
  '!': ['##', '##', '##', '##', '##', '##', '..', '##', '##'],
};

const SMALL_GLYPHS = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.###.', '#...#', '#....', '#....', '#....', '#...#', '.###.'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.###.', '#...#', '#....', '#..##', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['###', '.#.', '.#.', '.#.', '.#.', '.#.', '###'],
  J: ['..###', '...#.', '...#.', '...#.', '#..#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#...#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.###.', '#...#', '#....', '.###.', '....#', '#...#', '.###.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '.#.#.', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#...#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  '1': ['.#.', '##.', '.#.', '.#.', '.#.', '.#.', '###'],
  '2': ['.###.', '#...#', '....#', '..##.', '.#...', '#....', '#####'],
  '3': ['.###.', '#...#', '....#', '..##.', '....#', '#...#', '.###.'],
  '4': ['#..#.', '#..#.', '#..#.', '#####', '...#.', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '####.', '#...#', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '#...#', '.###.'],
  '!': ['##', '##', '##', '##', '##', '..', '##'],
  '+': ['.....', '.....', '..#..', '#####', '..#..', '.....', '.....'],
  '-': ['....', '....', '....', '####', '....', '....', '....'],
  '/': ['...#', '..#.', '..#.', '.#..', '.#..', '#...', '#...'],
  '.': ['..', '..', '..', '..', '..', '##', '##'],
  ':': ['..', '##', '..', '..', '..', '##', '..'],
  ',': ['..', '..', '..', '..', '##', '##', '.#'],
  '%': ['##..#', '##.#.', '..#..', '.#...', '.#.##', '#..##', '.....'],
  ' ': ['...', '...', '...', '...', '...', '...', '...'],
};

export const POPUP_PALETTES = {
  damage:   { top: '#ffffff', mid: '#ffea96', bot: '#d9882c', outline: '#120b06' },
  weak:     { top: '#ffffff', mid: '#74e2ff', bot: '#2480f0', outline: '#06132b' },
  crit:     { top: '#fff5fa', mid: '#ff529c', bot: '#a8186c', outline: '#1f0415' },
  resist:   { top: '#e2e8f2', mid: '#98a8be', bot: '#5c6b80', outline: '#0b0f18' },
  enemy:    { top: '#fff4f0', mid: '#ff7860', bot: '#c82432', outline: '#200508' },
  heal:     { top: '#f4fff8', mid: '#72ffae', bot: '#1ea45c', outline: '#061e12' },
  weakTag:  { top: '#ffffff', mid: '#88f0ff', bot: '#2b8cf5', outline: '#06132b' },
  critTag:  { top: '#fff6fb', mid: '#ff66ab', bot: '#b81c74', outline: '#1f0415' },
  guardTag: { top: '#e2e8f2', mid: '#98a8be', bot: '#5c6b80', outline: '#0b0f18' },
  aegisTag: { top: '#f2fbff', mid: '#88d6ff', bot: '#2c80cc', outline: '#081426' },
  breakTag: { top: '#fff7e8', mid: '#ffa44a', bot: '#d6382a', outline: '#200706' },
  buffTag:  { top: '#fffff4', mid: '#ffea6e', bot: '#d8941e', outline: '#181005' },
  white:    { top: '#ffffff', mid: '#f2f6ff', bot: '#b8c8e2', outline: '#0c1020' },
  gold:     { top: '#fffef2', mid: '#f9d875', bot: '#c98a26', outline: '#160d04' },
  parry:    { top: '#ffffff', mid: '#ffe878', bot: '#e08e1c', outline: '#180c04' },
  flash:    { top: '#ffffff', mid: '#ffffff', bot: '#f5f9ff', outline: '#100c14' },
};

const glyphCache = new Map();
const OUTLINE_DIRS = [[-1, 0], [1, 0], [0, -1], [0, 1], [-1, -1], [1, -1], [-1, 1], [1, 1]];

function buildGlyphSprite(rows, pal) {
  const h = rows.length;
  const w = rows[0].length;
  const off = document.createElement('canvas');
  off.width = w + 2;
  off.height = h + 2;
  const g = off.getContext('2d');
  g.imageSmoothingEnabled = false;

  const filled = (x, y) => y >= 0 && y < h && x >= 0 && x < w && rows[y][x] === '#';

  // Pure unbroken 1px 8-neighbor solid outline (zero spurs, zero notches, zero heavy bottom chin)
  g.fillStyle = pal.outline;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!filled(x, y)) continue;
      for (const [dx, dy] of OUTLINE_DIRS) {
        if (!filled(x + dx, y + dy)) g.fillRect(x + 1 + dx, y + 1 + dy, 1, 1);
      }
    }
  }

  // Crisp 3-band vertical metallic bevel fill
  const topBand = Math.max(1, Math.floor(h * 0.32));
  const midBand = Math.max(topBand + 1, Math.floor(h * 0.70));
  for (let y = 0; y < h; y++) {
    g.fillStyle = y < topBand ? pal.top : y < midBand ? pal.mid : pal.bot;
    for (let x = 0; x < w; x++) {
      if (filled(x, y)) g.fillRect(x + 1, y + 1, 1, 1);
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
    sprite = buildGlyphSprite(rows, POPUP_PALETTES[paletteKey] ?? POPUP_PALETTES.damage);
    glyphCache.set(key, sprite);
  }
  return sprite;
}

export function measurePixelText(text, setKey = 'small', scale = 1, tracking = 3) {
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
  tracking = 3,
  shinePos = -99,
} = {}) {
  const str = String(text);
  const totalW = measurePixelText(str, set, scale, tracking);
  let cursor = align === 'left' ? x : align === 'right' ? x - totalW : x - totalW / 2;
  const h = (set === 'big' ? 9 : 7) * scale;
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
  const { value, tag, heal, isHeroTarget, total } = popup;
  const isNumeric = typeof value === 'number' || /^[+-]?\d/.test(String(value));
  const rawText = typeof value === 'number' ? value.toLocaleString('en-US') :
    (heal && /^\+\d+$/.test(String(value)) ? '+' + Number(String(value).slice(1)).toLocaleString('en-US') : String(value));

  if (total) {
    const totalLife = 1.42;
    if (elapsed < 0 || elapsed > totalLife) return false;
    const fadeAlpha = Math.min(1, (totalLife - elapsed) / 0.28);
    const popY = !reduceMotion && elapsed < 0.18
      ? Math.round(-Math.sin((elapsed / 0.18) * Math.PI) * 6)
      : !reduceMotion && elapsed > totalLife - 0.28
        ? Math.round(-4 * ((elapsed - (totalLife - 0.28)) / 0.28)) : 0;
    const py = Math.round(y) + popY;
    const tracking = 3;
    const numW = measurePixelText(rawText, 'big', 1, tracking);
    const lblW = measurePixelText('TOTAL', 'small', 1, 2);
    const sparkleOffset = Math.max(numW, lblW) / 2 + 6;
    const palette = !reduceMotion && elapsed < 0.07 ? 'flash' : (heal ? 'heal' : 'gold');

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    ctx.globalAlpha = Math.max(0, fadeAlpha);
    drawPixelText(ctx, 'TOTAL', x, py - 9, {
      set: 'small', palette, scale: 1, tracking: 2,
    });
    drawPixelText(ctx, rawText, x, py + 4, {
      set: 'big',
      palette,
      scale: 1,
      tracking,
    });
    if (!reduceMotion && elapsed > 0.05 && elapsed < 0.56) {
      const spCol = heal ? '#7effba' : '#ffe470';
      drawSparkle(ctx, x - sparkleOffset, py - 4, elapsed < 0.30 ? 2 : 1, spCol);
      drawSparkle(ctx, x + sparkleOffset, py + 3, elapsed < 0.36 ? 2 : 1, spCol);
    }
    ctx.restore();
    return true;
  }

  const upperTag = String(tag ?? '').toUpperCase();
  const isWeak = upperTag === 'WEAKNESS!';
  const isWeakCrit = upperTag === 'WEAK CRIT!';
  const isPierce = upperTag === 'PIERCE!';
  const isCrit = upperTag === 'CRITICAL!' || isPierce || isWeakCrit;
  const isResist = upperTag === 'RESIST';
  const isGuardHit = upperTag === 'GUARD' && isNumeric;
  const isBreak = rawText === 'BREAK!';
  const isParry = Boolean(popup.parry) || rawText === 'PARRY!';
  const isBigHit = isWeak || isCrit || isParry;
  const totalLife = popup.life ?? (isBigHit ? 1.32 : 1.18);
  if (elapsed < 0 || elapsed > totalLife) return false;

  // Color rules:
  // - Weakness hits -> Electric Blue
  // - Critical / Pierce / Weak Crit hits -> Vivid Purple-Red
  // - Resist & Guarded hits -> Greyed-out Muted Steel
  // - Normal hero hits -> Warm Ivory-Gold; enemy hits -> Crimson-Orange; heals -> Mint Emerald
  const mainPal = isParry ? 'parry'
    : heal
      ? (rawText === 'GUARD' || rawText === 'AEGIS' ? 'aegisTag'
        : rawText === 'HASTE' || rawText.startsWith('USES') ? 'buffTag' : 'heal')
    : isBreak ? 'breakTag'
    : isCrit ? 'crit'
    : isWeak ? 'weak'
    : (isResist || isGuardHit) ? 'resist'
    : isHeroTarget ? 'enemy'
    : 'damage';

  const tagPal = isParry ? 'gold'
    : isWeak ? 'weakTag'
    : isWeakCrit ? 'weakTag'
    : isCrit ? 'critTag'
    : (isResist || isGuardHit) ? 'guardTag'
    : 'buffTag';

  const setKey = isNumeric ? 'big' : 'small';
  const tracking = 3; // Clean 1px open breathing room between neighboring 1px outlines
  const fadeAlpha = Math.min(1, (totalLife - elapsed) / 0.24);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.globalAlpha = Math.max(0, fadeAlpha);

  // 1) Animated Callout Tag cleanly above the bounce apex
  if (upperTag) {
    const tagSlide = reduceMotion ? 0 : elapsed < 0.13
      ? Math.round(-4 * (1 - elapsed / 0.13) ** 2) : 0;
    const tagLift = !reduceMotion && elapsed > totalLife - 0.24
      ? Math.round(-4 * ((elapsed - (totalLife - 0.24)) / 0.24)) : 0;
    const shinePos = !reduceMotion && isBigHit && elapsed > 0.15 && elapsed < 0.56
      ? ((elapsed - 0.15) / 0.41) * (upperTag.length + 2) - 1 : -99;
    const tagY = y - (isBigHit ? 21 : 17) + tagSlide + tagLift;
    drawPixelText(ctx, upperTag, x, tagY, {
      set: 'small',
      palette: tagPal,
      scale: 1,
      tracking: 3,
      shinePos,
    });
  }

  // 2) Crisp 1:1 integer-snapped per-character animation (zero fractional scaling mixels!)
  const chars = [...rawText];
  const widths = chars.map((ch) => getGlyph(setKey, ch, mainPal)?.w ?? 3);
  const totalW = widths.reduce((sum, w) => sum + w, 0) + Math.max(0, chars.length - 1) * tracking;
  let cursor = Math.round(x - totalW / 2);
  const glyphH = setKey === 'big' ? 9 : 7;

  for (let i = 0; i < chars.length; i++) {
    const ch = chars[i];
    const cw = widths[i];
    const stagger = reduceMotion ? 0 : i * (isNumeric ? 0.034 : 0.022);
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
          const peak = isBigHit ? 11 : (isResist || isGuardHit) ? 5 : 9;
          if (t < 0.26) {
            dy = Math.round(-Math.sin((t / 0.26) * Math.PI) * peak);
            useFlash = t < 0.055;
          } else if (t < 0.42) {
            dy = Math.round(-Math.sin(((t - 0.26) / 0.16) * Math.PI) * Math.round(peak * 0.35));
          } else if (t > totalLife - 0.24) {
            dy = Math.round(-4 * ((t - (totalLife - 0.24)) / 0.24));
          }
        }
      }
      const sp = getGlyph(setKey, ch, useFlash ? 'flash' : mainPal);
      if (sp) ctx.drawImage(sp.canvas, cursor - 1, Math.round(y - glyphH / 2) + dy - 1);
    }
    cursor += cw + tracking;
  }

  // 3) Crisp pixel sparkles for Weakness, Critical, Pierce, and Heals
  if (!reduceMotion && (isBigHit || (heal && isNumeric)) && elapsed > 0.05 && elapsed < 0.56) {
    const spColor = heal ? '#7effba' : isCrit ? '#ff6eb8' : '#7ceeff';
    const phase1 = Math.sin(((elapsed - 0.05) / 0.46) * Math.PI);
    const phase2 = Math.sin(Math.max(0, (elapsed - 0.15) / 0.42) * Math.PI);
    if (phase1 > 0.2) drawSparkle(ctx, x - totalW / 2 - 5, y - 7 - elapsed * 6, phase1 > 0.65 ? 2 : 1, spColor);
    if (phase2 > 0.2) drawSparkle(ctx, x + totalW / 2 + 5, y - 2 - elapsed * 5, phase2 > 0.65 ? 2 : 1, spColor);
  }

  ctx.restore();
  return true;
}
