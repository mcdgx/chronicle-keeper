// Chronicle Keeper — Zero-Dependency LIVE 240fps pixelfx Runtime
// Generated from verified pixelfx sources (ancient-magic, hit-ancient-1/2/3).

const PIXELFX = (() => {
  const stockActor = () => null;
  // === core/math.js ===
// Numbers, easing, randomness and noise. Everything here is pure and deterministic,
// so an effect drawn at time t always looks the same.

const TAU = Math.PI * 2;

const clamp = (x, a = 0, b = 1) => (x < a ? a : x > b ? b : x);
const lerp = (a, b, t) => a + (b - a) * t;
const invLerp = (a, b, x) => (b === a ? 0 : (x - a) / (b - a));
const remap = (x, a0, a1, b0, b1) => lerp(b0, b1, invLerp(a0, a1, x));
const fract = (x) => x - Math.floor(x);
const wrap = (x, m) => ((x % m) + m) % m;
/** Progress 0..1 of t through the window [t0, t1]: 0 before it, 1 after it. */
const seg = (t, t0, t1) => clamp((t - t0) / (t1 - t0));
/** Hermite smoothstep of x between e0 and e1. */
const smooth = (e0, e1, x) => {
  const t = seg(x, e0, e1);
  return t * t * (3 - 2 * t);
};
/** 0 → 1 → 0 over the window [t0, t1] (sine bump). */
const bump = (t, t0, t1) => (t <= t0 || t >= t1 ? 0 : Math.sin(Math.PI * seg(t, t0, t1)));
const pingpong = (x) => 1 - Math.abs(wrap(x, 2) - 1);
const dist = (x0, y0, x1, y1) => Math.hypot(x1 - x0, y1 - y0);
const angleTo = (x0, y0, x1, y1) => Math.atan2(y1 - y0, x1 - x0);

/** Easing curves: input 0..1, output 0..1 (back and elastic overshoot). */
const ease = {
  linear: (t) => t,
  inQuad: (t) => t * t,
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  inCubic: (t) => t * t * t,
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  inQuart: (t) => t * t * t * t,
  outQuart: (t) => 1 - Math.pow(1 - t, 4),
  inExpo: (t) => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
  outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  inSine: (t) => 1 - Math.cos((t * Math.PI) / 2),
  outSine: (t) => Math.sin((t * Math.PI) / 2),
  inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  inBack: (t, s = 1.70158) => (t <= 0 ? 0 : t >= 1 ? 1 : (s + 1) * t * t * t - s * t * t),
  outBack: (t, s = 1.70158) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2)),
  outElastic: (t) => (t <= 0 ? 0 : t >= 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * ((2 * Math.PI) / 3)) + 1),
  outBounce: (t) => {
    const n = 7.5625, d = 2.75;
    if (t < 1 / d) return n * t * t;
    if (t < 2 / d) return n * (t -= 1.5 / d) * t + 0.75;
    if (t < 2.5 / d) return n * (t -= 2.25 / d) * t + 0.9375;
    return n * (t -= 2.625 / d) * t + 0.984375;
  },
};

/** 32-bit integer hash of any number of integers. */
function hash(...ns) {
  let h = 0x9e3779b9;
  for (const n of ns) {
    h = Math.imul(h ^ (n | 0), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return h >>> 0;
}
/** Deterministic random number in [0, 1) from integers (seed, particle index, which value...). */
const rand = (...ns) => hash(...ns) / 4294967296;

/** Seeded random generator (mulberry32). */
class Rng {
  constructor(seed = 1) {
    this.s = seed >>> 0 || 1;
  }
  next() {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) {
    return a + (b - a) * this.next();
  }
  int(a, b) {
    return Math.floor(this.range(a, b + 1));
  }
  chance(p) {
    return this.next() < p;
  }
  sign() {
    return this.next() < 0.5 ? -1 : 1;
  }
  pick(list) {
    return list[Math.floor(this.next() * list.length)];
  }
  /** Roughly normal, mean 0, sd 1. */
  gauss() {
    return (this.next() + this.next() + this.next() + this.next() - 2) * 1.732;
  }
}
/** A generator for one particle: rng(seed, i) gives the same numbers every frame. */
const rng = (...ns) => new Rng(hash(...ns));

/** Smooth 1D value noise in [-1, 1]. */
function noise(x, seed = 0) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(rand(i, seed), rand(i + 1, seed), u) * 2 - 1;
}
/** Smooth 2D value noise in [-1, 1]. */
function noise2(x, y, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = rand(ix, iy, seed), b = rand(ix + 1, iy, seed), c = rand(ix, iy + 1, seed), d = rand(ix + 1, iy + 1, seed);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy) * 2 - 1;
}
/** Fractal 2D noise in about [-1, 1]. */
function fbm(x, y, seed = 0, octaves = 3) {
  let s = 0, a = 0.5, n = 0;
  for (let o = 0; o < octaves; o++) {
    s += noise2(x, y, seed + o * 101) * a;
    n += a;
    x *= 2.03;
    y *= 2.03;
    a *= 0.5;
  }
  return s / n;
}
/**
 * 2D value noise whose lattice repeats every px cells in x and py cells in y (0: no repeat). Scroll it by
 * exactly py cells over a loop and the loop has no seam: tileNoise(x, y + phase * py, 0, py).
 */
function tileNoise(x, y, px = 0, py = 0, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const x0 = px ? wrap(ix, px) : ix, x1 = px ? wrap(ix + 1, px) : ix + 1;
  const y0 = py ? wrap(iy, py) : iy, y1 = py ? wrap(iy + 1, py) : iy + 1;
  const a = rand(x0, y0, seed), b = rand(x1, y0, seed), c = rand(x0, y1, seed), d = rand(x1, y1, seed);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy) * 2 - 1;
}
/** Fractal tileNoise: every octave keeps the repeat, so scrolled fields still loop. */
function tileFbm(x, y, px = 0, py = 0, seed = 0, octaves = 3) {
  let s = 0, a = 0.5, n = 0, k = 1;
  for (let o = 0; o < octaves; o++) {
    s += tileNoise(x * k, y * k, px * k, py * k, seed + o * 101) * a;
    n += a;
    a *= 0.5;
    k *= 2;
  }
  return s / n;
}
/** Noise that loops: the same value at phase 0 and phase 1 (for seamless loops). */
function loopNoise(phase, radius = 1, seed = 0) {
  const a = phase * TAU;
  return noise2(Math.cos(a) * radius + 50, Math.sin(a) * radius + 50, seed);
}


  // === core/color.js ===
// Colors are 32-bit integers laid out like ImageData bytes (R, G, B, A in memory),
// so a frame's color buffer can be shown with new ImageData(new Uint8ClampedArray(buf.buffer), w, h).
const rgb = (r, g, b) => (255 << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
const red = (c) => c & 255;
const green = (c) => (c >>> 8) & 255;
const blue = (c) => (c >>> 16) & 255;

/** "#rgb" or "#rrggbb" (or a color number, passed through) to a color number. */
function hex(h) {
  if (typeof h === "number") return h;
  let s = h.replace("#", "");
  if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
  const v = parseInt(s.slice(0, 6), 16);
  return rgb((v >> 16) & 255, (v >> 8) & 255, v & 255);
}
const toHex = (c) => "#" + [red(c), green(c), blue(c)].map((v) => v.toString(16).padStart(2, "0")).join("");

/** Linear mix of two colors. */
function mix(a, b, t) {
  t = clamp(t);
  return rgb(red(a) + (red(b) - red(a)) * t, green(a) + (green(b) - green(a)) * t, blue(a) + (blue(b) - blue(a)) * t);
}
/** Multiply a color's brightness by k. */
const scale = (c, k) => rgb(Math.min(255, red(c) * k), Math.min(255, green(c) * k), Math.min(255, blue(c) * k));
/** Perceived brightness 0..1. */
const luma = (c) => (0.299 * red(c) + 0.587 * green(c) + 0.114 * blue(c)) / 255;

/** A list of hex strings (dark to bright) to color numbers. */
const ramp = (list) => list.map(hex);
/**
 * Resample a ramp to exactly n steps, keeping its ends (the darkest and brightest stay put). Lets an effect
 * index steps by number (C[5]) whatever length of palette a caller passes.
 */
function fit(r, n) {
  r = r.map(hex);
  if (r.length === n) return r;
  return Array.from({ length: n }, (_, i) => r[Math.round((i * (r.length - 1)) / Math.max(1, n - 1))]);
}
/** The ramp step for t in 0..1, no blending: pixel art picks a color, it doesn't fade between two. */
const at = (r, t) => r[clamp(Math.floor(t * r.length), 0, r.length - 1)];
/** Blended color along a ramp (for light, where smooth is right). */
function blend(r, t) {
  const x = clamp(t) * (r.length - 1), i = Math.min(r.length - 2, Math.floor(x));
  return mix(r[i], r[i + 1], x - i);
}

// Hue-shifted ramps, dark to bright: shadows lean cool or deep, highlights lean warm or white.
// Effects take `palette` as an option, so any of these (or your own) can recolor them.
const PAL = {
  fire: ["#1f0b10", "#4a1118", "#8c1d1c", "#cc3a1a", "#f2701f", "#ffae35", "#ffe27a", "#fff8d6"],
  ember: ["#1a0a0e", "#3d1012", "#701a14", "#a8301a", "#e0561e", "#ff8a2a", "#ffc46a"],
  lava: ["#14060a", "#380a10", "#6e1210", "#ac2410", "#e8501a", "#ff8c2a", "#ffd25a"],
  smoke: ["#0e0c12", "#1d1a22", "#2e2a35", "#433e4b", "#5c5664", "#7b7484", "#a39cab"],
  dust: ["#1c1610", "#33281c", "#4f3f2c", "#6e5a40", "#927a58", "#b89f78", "#dcc8a2"],
  ice: ["#0c1430", "#162c5c", "#1f4f94", "#2f7fcc", "#58b4ec", "#9bdcff", "#d8f4ff", "#ffffff"],
  water: ["#081830", "#0e2e5a", "#14508c", "#1c76bc", "#36a2e0", "#78ccf4", "#c4ecff", "#ffffff"],
  electric: ["#0a0f2e", "#172a78", "#2550d0", "#3f8cff", "#7cc8ff", "#c8f0ff", "#ffffff"],
  volt: ["#24160a", "#5e3a0c", "#a8680f", "#e8a218", "#ffd23c", "#fff08a", "#ffffff"],
  poison: ["#0d1a0c", "#173a14", "#265e18", "#3f8a1e", "#6cb82a", "#a8e04a", "#e0ff8a"],
  holy: ["#2a1c08", "#5a3e10", "#9a6c18", "#d8a428", "#ffd84a", "#fff09a", "#fffbe6", "#ffffff"],
  heal: ["#08201a", "#0f3f2c", "#17663e", "#24924e", "#3ec466", "#7ee88a", "#c8ffc4", "#ffffff"],
  arcane: ["#140a26", "#2b1252", "#481c88", "#6b2cc0", "#9a48ec", "#c684ff", "#ecc8ff", "#ffffff"],
  shadow: ["#050308", "#0f0a18", "#1c1230", "#2c1a4a", "#432468", "#5e3290", "#8048b8", "#a970e0"],
  blood: ["#14040a", "#3a0a14", "#6a101c", "#a01824", "#d42a30", "#ff5a50", "#ff9a8a"],
  earth: ["#140e0a", "#2a1e14", "#47321e", "#69492a", "#8e6638", "#b88a52", "#dcb47c"],
  stone: ["#0e0e12", "#1c1c24", "#2c2c38", "#42424f", "#5c5c6b", "#7d7d8c", "#a4a4b2", "#d0d0da"],
  gold: ["#1e1206", "#4a2c08", "#86520c", "#c48412", "#f0b424", "#ffe066", "#fff6c4", "#ffffff"],
  leaf: ["#0c1a0e", "#163418", "#225224", "#357530", "#4f9a3a", "#7cc048", "#b4e070", "#e4ffb0"],
  wood: ["#160c06", "#2e1a0c", "#4a2c14", "#6a421e", "#8e5c2c", "#b47c40", "#d8a464"],
  metal: ["#0c0e14", "#1c2230", "#2e3648", "#4a5468", "#6e7a90", "#9aa6ba", "#d0d8e6", "#ffffff"],
  bone: ["#1a1814", "#3a352c", "#5e5648", "#8a806c", "#b8ad96", "#e4dcc8", "#fffaf0"],
  neon: ["#1a0516", "#3d0a33", "#701560", "#b0228f", "#f53cd1", "#ff86e6", "#ffd2f6", "#ffffff"],
  cyber: ["#041418", "#08303a", "#0c5260", "#108088", "#18b4b0", "#4ce8d8", "#b4fff0", "#ffffff"],
  matrix: ["#020a04", "#05200c", "#0a3c16", "#106624", "#1a9a34", "#3cd650", "#a4ffa8", "#e8ffe8"],
  candy: ["#ff4a5a", "#ff9a2a", "#ffe03c", "#5ad84a", "#3cc8ff", "#7a6cff", "#f53cd1"],
  night: ["#07060d", "#0c0a18", "#131026", "#1b1734", "#241f44", "#2f2956"],
};
/** The same ramps as color numbers. */
const RAMP = Object.fromEntries(Object.entries(PAL).map(([k, v]) => [k, ramp(v)]));

const WHITE = hex("#ffffff");
const BLACK = hex("#000000");
const INK = hex("#0b0a10");
const PATCH = hex("#f53cd1");


  // === core/particles.js ===
// Particles without a simulation: each one's position is a closed-form function of its age, so an effect
// can be drawn at any time t, scrubbed, looped and rendered to a sprite sheet frame by frame.
/**
 * Where a particle is after t seconds, launched from (x, y) at (vx, vy) px/s, under gravity g (px/s²,
 * positive is down) and linear drag (1/s). Returns [x, y].
 */
function fly(x, y, vx, vy, t, g = 0, drag = 0) {
  if (drag <= 0) return [x + vx * t, y + vy * t + 0.5 * g * t * t];
  const f = (1 - Math.exp(-drag * t)) / drag, vt = g / drag;
  return [x + vx * f, y + vt * t + (vy - vt) * f];
}
/** Its velocity at t, for streaks that point along the motion. Returns [vx, vy]. */
function flyV(vx, vy, t, g = 0, drag = 0) {
  if (drag <= 0) return [vx, vy + g * t];
  const e = Math.exp(-drag * t), vt = g / drag;
  return [vx * e, vt + (vy - vt) * e];
}

/**
 * n one-shot particles: fn(r, i) with a repeatable rng per particle (the same numbers every frame).
 */
function burst(n, seed, fn) {
  for (let i = 0; i < n; i++) fn(rng(seed, i), i);
}

/**
 * Particles that repeat every `period` seconds, for loops with no seam. Particle i is born at its own
 * phase in the period and lives `life` seconds (a number, or a function of an rng). For every live copy,
 * fn(age, life, r, i) is called; r is a fresh rng for particle i, the same each period.
 */
function cycle(t, period, count, seed, life, fn) {
  for (let i = 0; i < count; i++) {
    const g = rng(seed, i, 911);
    const born = g.next() * period;
    const L = typeof life === "function" ? life(g) : life;
    let age = (((t - born) % period) + period) % period;
    for (; age < L; age += period) fn(age, L, rng(seed, i), i);
  }
}

/**
 * Particles born at a steady rate between t0 and t1 (an emitter that stops): fn(age, life, r, i) for every
 * particle alive at t. rate is particles per second.
 */
function stream(t, t0, t1, rate, seed, life, fn) {
  const n = Math.floor((Math.min(t, t1) - t0) * rate);
  for (let i = 0; i <= n; i++) {
    const born = t0 + i / rate, g = rng(seed, i, 911), L = typeof life === "function" ? life(g) : life;
    const age = t - born;
    if (age >= 0 && age < L) fn(age, L, rng(seed, i), i);
  }
}

/** A simple simulated particle list, for effects that export create() and keep state. */
class _StatelessParticles {
  constructor() {
    this.list = [];
  }
  /** p: { x, y, vx, vy, life, g?, drag?, ground?, bounce? } plus anything you want to draw with. */
  add(p) {
    p.age = 0;
    p.g ??= 0;
    p.drag ??= 0;
    this.list.push(p);
    return p;
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      if ((p.age += dt) >= p.life) {
        this.list.splice(i, 1);
        continue;
      }
      p.vx -= p.vx * p.drag * dt;
      p.vy += p.g * dt - p.vy * p.drag * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      if (p.ground !== undefined && p.y > p.ground) {
        p.y = p.ground;
        p.vy = -Math.abs(p.vy) * (p.bounce ?? 0.3);
        p.vx *= 0.7;
      }
    }
  }
  /** Life left, 1 at birth to 0 at death. */
  static k(p) {
    return clamp(1 - p.age / p.life);
  }
}


  // === core/shapes.js ===
// Point lists for shapes effects keep reaching for: lightning paths, stars, polygons, trails.
/**
 * A jagged lightning path from (x0, y0) to (x1, y1) by midpoint displacement. jag is how far a midpoint
 * may move sideways, as a share of the segment's length. Returns [[x, y], ...].
 */
function bolt(r, x0, y0, x1, y1, { jag = 0.22, depth = 5 } = {}) {
  let pts = [[x0, y0], [x1, y1]];
  for (let d = 0; d < depth; d++) {
    const next = [pts[0]];
    for (let i = 1; i < pts.length; i++) {
      const [ax, ay] = pts[i - 1], [bx, by] = pts[i], dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy);
      const off = (r.next() * 2 - 1) * jag * L;
      next.push([(ax + bx) / 2 + (-dy / (L || 1)) * off, (ay + by) / 2 + (dx / (L || 1)) * off], pts[i]);
    }
    pts = next;
  }
  return pts;
}

/** Forks off a bolt path: count branches, each up to len px long. Returns a list of paths. */
function forks(r, path, { count = 3, len = 20, jag = 0.3, spread = 0.9 } = {}) {
  const out = [];
  for (let k = 0; k < count; k++) {
    const i = 1 + Math.floor(r.next() * (path.length - 2)), [x, y] = path[i], [px, py] = path[i - 1];
    const a = Math.atan2(y - py, x - px) + (r.next() < 0.5 ? -1 : 1) * spread * (0.4 + 0.6 * r.next());
    const l = len * (0.4 + 0.6 * r.next());
    out.push(bolt(r, x, y, x + Math.cos(a) * l, y + Math.sin(a) * l, { jag, depth: 3 }));
  }
  return out;
}

/** A star: n points between radii r1 (tips) and r0 (inner corners). */
function star(cx, cy, r0, r1, n = 5, rot = -Math.PI / 2) {
  const pts = [];
  for (let i = 0; i < n * 2; i++) {
    const a = rot + (i * Math.PI) / n, r = i % 2 ? r0 : r1;
    pts.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
  }
  return pts;
}

/** A regular polygon with n sides. */
function ngon(cx, cy, r, n = 6, rot = 0) {
  return Array.from({ length: n }, (_, i) => [cx + Math.cos(rot + (i * TAU) / n) * r, cy + Math.sin(rot + (i * TAU) / n) * r]);
}

/** Positions of pos(t - i * dt) for i = 0..n-1: a moving thing's trail, newest first. */
function trail(pos, t, n, dt) {
  const out = [];
  for (let i = 0; i < n; i++) out.push(pos(Math.max(0, t - i * dt)));
  return out;
}


  // === core/painter.js ===
// The painter draws into a frame's two buffers: `color` (opaque pixels, faded with ordered dither, never
// blended) and `light` (additive glow, composited on top). Effects draw in local coordinates around their
// origin; the painter places, mirrors and rotates them, so an effect never needs to know where it is.
// 4x4 ordered (Bayer) thresholds: a pixel at alpha a is drawn when a is above its cell's threshold.
const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
const OUT = { c: 0, a: 1, l: 0, k: 0 };
const sprites = new WeakMap();
const call = (v, ...args) => (typeof v === "function" ? v(...args) : v);

class Painter {
  constructor(frame) {
    this.frame = frame;
    this.reset();
  }

  /** Re-read the frame and clear placement, fade and light strength. */
  reset() {
    const f = this.frame;
    this.w = f.w; this.h = f.h; this.ox = f.ox | 0; this.oy = f.oy | 0; this.C = f.color; this.L = f.light;
    this.tx = 0; this.ty = 0; this.fx = 1; this.cs = 1; this.sn = 0;
    this.fade = 1; this.lightK = 1; this.layer = "front";
    return this;
  }

  /** Put the effect's origin at (x, y) in frame space, mirrored if flip, rotated by angle (radians). */
  place(x, y, flip = false, angle = 0) {
    this.tx = x; this.ty = y; this.fx = flip ? -1 : 1; this.cs = Math.cos(angle); this.sn = Math.sin(angle);
    return this;
  }

  // ---- transforms: local (effect) space <-> screen (frame) space
  toX(x, y) { return this.tx + x * this.fx * this.cs - y * this.sn; }
  toY(x, y) { return this.ty + x * this.fx * this.sn + y * this.cs; }
  fromX(sx, sy) { const dx = sx - this.tx, dy = sy - this.ty; return (dx * this.cs + dy * this.sn) * this.fx; }
  fromY(sx, sy) { const dx = sx - this.tx, dy = sy - this.ty; return -dx * this.sn + dy * this.cs; }
  // the screen pixel of the local pixel cell holding (x, y): mirrors and rotations land on whole cells
  cellX(x, y) { return Math.floor(this.toX(Math.floor(x) + 0.5, Math.floor(y) + 0.5)); }
  cellY(x, y) { return Math.floor(this.toY(Math.floor(x) + 0.5, Math.floor(y) + 0.5)); }

  // ---- raw writes, screen space, whole pixels. Color 0 means "nothing": it never erases what's there.
  put(sx, sy, c, a = 1) {
    if (!c) return;
    a *= this.fade;
    if (a < 1 && a <= BAYER[((sy & 3) << 2) | (sx & 3)]) return;
    const x = sx - this.ox, y = sy - this.oy;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    this.C[y * this.w + x] = c;
  }
  add(sx, sy, c, k = 1) {
    k *= this.fade * this.lightK;
    if (k <= 0.004) return;
    const x = sx - this.ox, y = sy - this.oy;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x, d = this.L[i];
    const r = Math.min(255, (d & 255) + (c & 255) * k) | 0;
    const g = Math.min(255, ((d >>> 8) & 255) + ((c >>> 8) & 255) * k) | 0;
    const b = Math.min(255, ((d >>> 16) & 255) + ((c >>> 16) & 255) * k) | 0;
    this.L[i] = (255 << 24) | (b << 16) | (g << 8) | r;
  }
  /**
   * Blend a color over what's there at alpha a (0..1), keeping the result's own alpha: soft smoke, vapour and
   * mist. Use dithered dot() for hard pixel fades and blend() for translucent volumes.
   */
  blendPx(sx, sy, c, a) {
    a *= this.fade;
    if (!c || a <= 0.004) return;
    const x = sx - this.ox, y = sy - this.oy;
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return;
    const i = y * this.w + x, d = this.C[i], da = (d >>> 24) / 255, oa = a + da * (1 - a), k = a / oa;
    const ch = (s) => ((((c >>> s) & 255) * k + ((d >>> s) & 255) * (1 - k)) & 255);
    this.C[i] = (((oa * 255) & 255) << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0);
  }
  /** Translucent pixel at a local point. */
  blend(x, y, c, a) { this.blendPx(this.cellX(x, y), this.cellY(x, y), c, a); }
  /** A translucent disc: puffs of smoke, vapour, dust. c and a may be functions of (d: 0 center..1 rim, angle). */
  disc(cx, cy, r, c, a) {
    if (r < 0.5) return this.blend(cx, cy, call(c, 0, 0), call(a, 0, 0));
    this.each(cx - r, cy - r, cx + r, cy + r, (x, y, sx, sy) => {
      const dx = x - cx, dy = y - cy, d2 = dx * dx + dy * dy;
      if (d2 > r * r) return;
      const d = Math.sqrt(d2) / r, ang = Math.atan2(dy, dx);
      this.blendPx(sx, sy, call(c, d, ang), call(a, d, ang));
    });
  }
  /** Read back the color under a local point (0 if empty). */
  get(x, y) {
    const sx = this.cellX(x, y) - this.ox, sy = this.cellY(x, y) - this.oy;
    return sx < 0 || sy < 0 || sx >= this.w || sy >= this.h ? 0 : this.C[sy * this.w + sx];
  }

  // ---- pixels
  /** One opaque pixel. */
  px(x, y, c) { this.put(this.cellX(x, y), this.cellY(x, y), c, 1); }
  /** One pixel at alpha a (0..1), faded by ordered dither. */
  dot(x, y, c, a = 1) { if (a > 0) this.put(this.cellX(x, y), this.cellY(x, y), c, a); }
  /** Add light to one pixel. */
  light(x, y, c, k = 1) { this.add(this.cellX(x, y), this.cellY(x, y), c, k); }

  /**
   * Visit every screen pixel whose center falls in the local box [x0, x1] x [y0, y1], with that center in
   * local space: fn(lx, ly, sx, sy). The basis of every filled shape, so shapes mirror and rotate exactly.
   */
  each(x0, y0, x1, y1, fn) {
    let ax = Infinity, bx = -Infinity, ay = Infinity, by = -Infinity;
    for (let k = 0; k < 4; k++) {
      const x = k & 1 ? x1 : x0, y = k & 2 ? y1 : y0, sx = this.toX(x, y), sy = this.toY(x, y);
      if (sx < ax) ax = sx; if (sx > bx) bx = sx; if (sy < ay) ay = sy; if (sy > by) by = sy;
    }
    const sx0 = Math.max(Math.floor(ax), this.ox), sx1 = Math.min(Math.ceil(bx), this.ox + this.w - 1);
    const sy0 = Math.max(Math.floor(ay), this.oy), sy1 = Math.min(Math.ceil(by), this.oy + this.h - 1);
    for (let sy = sy0; sy <= sy1; sy++)
      for (let sx = sx0; sx <= sx1; sx++) {
        const cx = sx + 0.5, cy = sy + 0.5;
        fn(this.fromX(cx, cy), this.fromY(cx, cy), sx, sy);
      }
  }

  /**
   * A pixel shader over a local box. fn(x, y, out) returns a color, or sets out.c (color), out.a (alpha),
   * out.l (light color, defaults to out.c) and out.k (light amount). Return nothing to leave the pixel alone.
   */
  shade(x0, y0, x1, y1, fn) {
    const o = OUT;
    this.each(x0, y0, x1, y1, (lx, ly, sx, sy) => {
      o.c = 0; o.a = 1; o.l = 0; o.k = 0;
      const c = fn(lx, ly, o) || o.c;
      if (c) this.put(sx, sy, c, o.a);
      if (o.k > 0) this.add(sx, sy, o.l || c, o.k);
    });
  }

  // ---- shapes. Colors (c) and alphas (a) can be numbers or functions of the shape's own coordinates.
  /** 1 px line. c and a may be functions of u (0 at the start, 1 at the end). */
  line(x0, y0, x1, y1, c, a = 1) {
    let sx = this.cellX(x0, y0), sy = this.cellY(x0, y0);
    const ex = this.cellX(x1, y1), ey = this.cellY(x1, y1);
    const dx = Math.abs(ex - sx), dy = -Math.abs(ey - sy), stepx = sx < ex ? 1 : -1, stepy = sy < ey ? 1 : -1;
    const n = Math.max(dx, -dy) || 1, fc = typeof c === "function", fa = typeof a === "function";
    let err = dx + dy, i = 0;
    for (;;) {
      const u = i++ / n;
      this.put(sx, sy, fc ? c(u) : c, fa ? a(u) : a);
      if (sx === ex && sy === ey) break;
      const e2 = 2 * err;
      if (e2 >= dy) { err += dy; sx += stepx; }
      if (e2 <= dx) { err += dx; sy += stepy; }
    }
  }
  /** Lines through a list of points [[x, y], ...]. */
  polyline(pts, c, a = 1) {
    for (let i = 1; i < pts.length; i++) this.line(pts[i - 1][0], pts[i - 1][1], pts[i][0], pts[i][1], c, a);
  }
  /** Thick segment with round ends. c and a may be functions of (u along, v across: 0 center, 1 edge). */
  beam(x0, y0, x1, y1, width, c, a = 1) {
    const r = width / 2, dx = x1 - x0, dy = y1 - y0, L2 = dx * dx + dy * dy || 1e-9;
    this.shade(Math.min(x0, x1) - r, Math.min(y0, y1) - r, Math.max(x0, x1) + r, Math.max(y0, y1) + r, (x, y, o) => {
      const u = clamp(((x - x0) * dx + (y - y0) * dy) / L2), px = x0 + dx * u - x, py = y0 + dy * u - y;
      const d2 = px * px + py * py;
      if (d2 > r * r) return;
      const v = Math.sqrt(d2) / r;
      o.c = call(c, u, v);
      o.a = call(a, u, v);
    });
  }
  /** Filled disc. c and a may be functions of (d: 0 center to 1 rim, angle). */
  circle(cx, cy, r, c, a = 1) {
    if (r < 0.6) return this.dot(cx, cy, call(c, 0, 0), call(a, 0, 0));
    this.shade(cx - r, cy - r, cx + r, cy + r, (x, y, o) => {
      const dx = x - cx, dy = y - cy, d2 = dx * dx + dy * dy;
      if (d2 > r * r) return;
      const d = Math.sqrt(d2) / r, ang = Math.atan2(dy, dx);
      o.c = call(c, d, ang);
      o.a = call(a, d, ang);
    });
  }
  /** Ellipse. c and a may be functions of (d: 0 center to 1 rim, angle). */
  ellipse(cx, cy, rx, ry, c, a = 1) {
    if (rx <= 0 || ry <= 0) return;
    this.shade(cx - rx, cy - ry, cx + rx, cy + ry, (x, y, o) => {
      const dx = (x - cx) / rx, dy = (y - cy) / ry, d2 = dx * dx + dy * dy;
      if (d2 > 1) return;
      const d = Math.sqrt(d2), ang = Math.atan2(dy, dx);
      o.c = call(c, d, ang);
      o.a = call(a, d, ang);
    });
  }
  /** Ring from radius r - w to r. c and a may be functions of (v: 0 inner to 1 outer, angle). */
  ring(cx, cy, r, w, c, a = 1) {
    const r0 = Math.max(0, r - w);
    this.shade(cx - r, cy - r, cx + r, cy + r, (x, y, o) => {
      const dx = x - cx, dy = y - cy, d2 = dx * dx + dy * dy;
      if (d2 > r * r || d2 < r0 * r0) return;
      const v = w > 0 ? (Math.sqrt(d2) - r0) / (r - r0 || 1) : 1, ang = Math.atan2(dy, dx);
      o.c = call(c, v, ang);
      o.a = call(a, v, ang);
    });
  }
  /**
   * Band of a ring from angle a0 to a1 (radians, a1 > a0), radius r - w to r: the slash and smear shape.
   * c and a may be functions of (u: 0 at a0 to 1 at a1, v: 0 inner to 1 outer). w can be a function of u
   * for a crescent that tapers at both ends.
   */
  arc(cx, cy, r, w, a0, a1, c, a = 1) {
    const span = a1 - a0, wf = typeof w === "function";
    this.shade(cx - r, cy - r, cx + r, cy + r, (x, y, o) => {
      const dx = x - cx, dy = y - cy, d = Math.sqrt(dx * dx + dy * dy);
      if (d > r) return;
      let ang = Math.atan2(dy, dx) - a0;
      ang -= Math.floor(ang / (Math.PI * 2)) * Math.PI * 2;
      if (ang > span) return;
      const u = ang / span, ww = wf ? w(u) : w;
      if (ww <= 0 || d < r - ww) return;
      const v = (d - (r - ww)) / ww;
      o.c = call(c, u, v);
      o.a = call(a, u, v);
    });
  }
  /** Filled rectangle. */
  rect(x, y, w, h, c, a = 1) {
    if (this.sn === 0) {
      const X0 = Math.round(x), Y0 = Math.round(y), X1 = Math.round(x + w), Y1 = Math.round(y + h);
      for (let yy = Y0; yy < Y1; yy++) for (let xx = X0; xx < X1; xx++) this.put(this.cellX(xx, yy), this.cellY(xx, yy), c, a);
      return;
    }
    this.shade(x, y, x + w, y + h, (lx, ly, o) => {
      if (lx < x || ly < y || lx >= x + w || ly >= y + h) return;
      o.c = c; o.a = a;
    });
  }
  /** Filled polygon from points [[x, y], ...] (even-odd rule). */
  poly(pts, c, a = 1) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [x, y] of pts) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
    const n = pts.length;
    this.shade(x0, y0, x1, y1, (x, y, o) => {
      let inside = false;
      for (let i = 0, j = n - 1; i < n; j = i++) {
        const [xi, yi] = pts[i], [xj, yj] = pts[j];
        if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
      }
      if (!inside) return;
      o.c = call(c, x, y);
      o.a = call(a, x, y);
    });
  }
  tri(x0, y0, x1, y1, x2, y2, c, a = 1) { this.poly([[x0, y0], [x1, y1], [x2, y2]], c, a); }

  // ---- light
  /** Radial glow into the light buffer: k at the center, falling to 0 at radius r. */
  glow(x, y, r, c, k = 0.5) {
    if (r < 1 || k <= 0.004) return;
    const cx = this.toX(x, y), cy = this.toY(x, y);
    const x0 = Math.floor(cx - r), x1 = Math.ceil(cx + r), y0 = Math.floor(cy - r), y1 = Math.ceil(cy + r);
    for (let sy = y0; sy <= y1; sy++) {
      const dy = (sy + 0.5 - cy) / r;
      for (let sx = x0; sx <= x1; sx++) {
        const dx = (sx + 0.5 - cx) / r, d = dx * dx + dy * dy;
        if (d >= 1) continue;
        const f = 1 - Math.sqrt(d);
        this.add(sx, sy, c, f * f * k);
      }
    }
  }
  /** Glow around a segment (a soft beam of light). */
  glowLine(x0, y0, x1, y1, r, c, k = 0.5) {
    if (r < 1 || k <= 0.004) return;
    const ax = this.toX(x0, y0), ay = this.toY(x0, y0), bx = this.toX(x1, y1), by = this.toY(x1, y1);
    const dx = bx - ax, dy = by - ay, L2 = dx * dx + dy * dy || 1e-9;
    const X0 = Math.floor(Math.min(ax, bx) - r), X1 = Math.ceil(Math.max(ax, bx) + r);
    const Y0 = Math.floor(Math.min(ay, by) - r), Y1 = Math.ceil(Math.max(ay, by) + r);
    for (let sy = Y0; sy <= Y1; sy++)
      for (let sx = X0; sx <= X1; sx++) {
        const px = sx + 0.5, py = sy + 0.5, u = clamp(((px - ax) * dx + (py - ay) * dy) / L2);
        const ex = ax + dx * u - px, ey = ay + dy * u - py, d = Math.sqrt(ex * ex + ey * ey) / r;
        if (d >= 1) continue;
        const f = 1 - d;
        this.add(sx, sy, c, f * f * k);
      }
  }
  /** Glow hugging a circle of radius R (a shockwave's light), falling off over width r. */
  glowRing(x, y, R, r, c, k = 0.5) {
    if (r < 1 || k <= 0.004) return;
    const cx = this.toX(x, y), cy = this.toY(x, y), E = R + r;
    for (let sy = Math.floor(cy - E); sy <= Math.ceil(cy + E); sy++)
      for (let sx = Math.floor(cx - E); sx <= Math.ceil(cx + E); sx++) {
        const d = Math.abs(Math.hypot(sx + 0.5 - cx, sy + 0.5 - cy) - R) / r;
        if (d >= 1) continue;
        const f = 1 - d;
        this.add(sx, sy, c, f * f * k);
      }
  }

  // ---- sprites, text, masks
  /**
   * A little sprite from strings: rows like ["..##..", ".#oo#."], pal maps characters to colors
   * ({ "#": "#222034", o: 0xff... }); "." and " " are empty. Top-left at (x, y).
   * opts: { scale, a, flip (mirror left-right), flipY (upside down), tint (draw every pixel in one color) }.
   */
  sprite(rows, pal, x, y, opts = {}) {
    let s = sprites.get(rows);
    if (!s) sprites.set(rows, (s = rows.map((r) => [...r])));
    const k = opts.scale ?? 1, a = opts.a ?? 1, W = s[0]?.length ?? 0, cache = {};
    for (let r = 0; r < s.length; r++)
      for (let q = 0; q < s[r].length; q++) {
        const ch = s[r][q];
        if (ch === "." || ch === " ") continue;
        let c = opts.tint;
        if (c === undefined) {
          c = cache[ch];
          if (c === undefined) c = cache[ch] = pal[ch] === undefined ? 0 : hex(pal[ch]);
        }
        if (!c) continue;
        const col = opts.flip ? W - 1 - q : q, row = opts.flipY ? s.length - 1 - r : r;
        if (k === 1) this.dot(x + col, y + row, c, a);
        else this.rect(x + col * k, y + row * k, k, k, c, a);
      }
  }
  /**
   * Pixel text. opts: { font: "mini" (3x5) | "big" (5x7), scale, align: "left" | "center" | "right",
   * outline: color, shadow: color, a }. (x, y) is the top of the text, at the left, center or right.
   */
  text(str, x, y, c, opts = {}) {
    const font = opts.font ?? "mini", k = opts.scale ?? 1, a = opts.a ?? 1, w = textWidth(str, font) * k;
    const left = Math.round(opts.align === "center" ? x - w / 2 : opts.align === "right" ? x - w : x), top = Math.round(y);
    const ol = opts.outline, sh = opts.shadow;
    if (ol !== undefined) rasterText(str, font, (gx, gy) => this.rect(left + gx * k - 1, top + gy * k - 1, k + 2, k + 2, ol, a));
    if (sh !== undefined) rasterText(str, font, (gx, gy) => this.rect(left + gx * k + 1, top + gy * k + 1, k, k, sh, a));
    rasterText(str, font, (gx, gy) => this.rect(left + gx * k, top + gy * k, k, k, call(c, gx, gy), a));
  }
  /** Size of text in pixels: [w, h]. */
  measure(str, opts = {}) {
    const k = opts.scale ?? 1;
    return [textWidth(str, opts.font ?? "mini") * k, FONTS[opts.font ?? "mini"].h * k];
  }
  /** Fill a mask ({ w, h, data }) with its top-left at (x, y). c may be a function of (mx, my). */
  mask(m, x, y, c, a = 1) {
    for (let my = 0; my < m.h; my++)
      for (let mx = 0; mx < m.w; mx++) if (m.data[my * m.w + mx]) this.dot(x + mx, y + my, call(c, mx, my), call(a, mx, my));
  }
  /** The 1 px outline just outside a mask. */
  outline(m, x, y, c, a = 1) {
    const at = (mx, my) => mx >= 0 && my >= 0 && mx < m.w && my < m.h && m.data[my * m.w + mx];
    for (let my = -1; my <= m.h; my++)
      for (let mx = -1; mx <= m.w; mx++)
        if (!at(mx, my) && (at(mx - 1, my) || at(mx + 1, my) || at(mx, my - 1) || at(mx, my + 1)))
          this.dot(x + mx, y + my, call(c, mx, my), call(a, mx, my));
  }
}


  // === core/sim.js ===
// Simulated particles, debris and lights, for effects that want real physics: sparks that streak and bounce
// off the floor, shards that tumble and settle, vapour and smoke that swell and thin, lights that flare and die.
// Adapted from Sprite Fusion's open-source pixel art VFX (https://www.spritefusion.com/pixel-art-vfx),
// MIT License, Copyright (c) 2026 Hugo Duprez. Units here are art pixels and seconds; draw through a Painter,
// so effects stay in local space and mirror or rotate like any other.
const GRAVITY = 950; // px/s²
const CROSS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const DIAG = [[1, 1], [1, -1], [-1, 1], [-1, -1]];
const HOT = ["#fff3a6", "#ffe26b", "#ff8a2a", "#f2561d"].map(hex);
/** Fire from white-hot to smouldering, and smoke from fresh to thin: the ramps FIRE puffs and SMOKE walk down. */
const FIRE_RAMP = ["#ffffff", "#fff3a6", "#ffe26b", "#ffc23d", "#ff8a2a", "#f2561d", "#c9281f", "#8a1f17", "#4a1712"].map(hex);
const SMOKE_RAMP = ["#7b6f72", "#5d5660", "#433d48", "#2b2630", "#1a171e"].map(hex);
const rampAt = (r, t) => r[Math.min(r.length - 1, Math.max(0, Math.floor(t * r.length)))];

/** Particle kinds. */
const P = { SPARK: 0, MOTE: 1, STREAK: 2, FLAKE: 3, VAPOUR: 4, DUST: 5, STAR: 6, EMBER: 7, SMOKE: 8, FIRE: 9, BRAND: 10, GRIT: 11 };
/** Particle flags: SMOKES (a FIRE puff leaves smoke when it dies), BIG (bigger, slower smoke), BACK (draw behind). */
const PF = { SMOKES: 1, BIG: 2, BACK: 4 };
const SOFT = new Set([P.VAPOUR, P.DUST, P.SMOKE]);

/**
 * A particle system. opts: { seed, ground: (x) => floor y (local px; sparks bounce on it), sparks: [head..tail]
 * colors for SPARK, haze: color vapour glows with }.
 * spawn(kind, x, y, vx, vy, life, color, size); update(dt); draw(p, layer): "back" draws the soft kinds
 * (vapour, dust, smoke), "front" the rest, nothing for both.
 */
class Particles {
  constructor(opts = {}) {
    this.R = opts.rng ?? new Rng(opts.seed ?? 1);
    this.list = [];
    this.t = 0;
    this.ground = opts.ground ?? (() => Infinity);
    this.sparks = (opts.sparks ?? HOT).map(hex);
    this.haze = opts.haze === undefined ? null : hex(opts.haze);
    this.onLand = opts.onLand ?? null; // (x, y) when a BRAND hits the floor
  }
  /** delay: seconds before it appears; flag: PF bits. col 0 lets FIRE and SMOKE use their own ramps. */
  spawn(k, x, y, vx, vy, life, col = WHITE, size = 1, delay = 0, flag = 0) {
    this.list.push({ k, x, y, vx, vy, life, max: life, col: col ? hex(col) : 0, size, seed: this.R.next() * 100, delay, flag });
  }
  get count() {
    return this.list.length;
  }
  update(dt) {
    this.t += dt;
    const R = this.R, t = this.t;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      if (p.delay > 0) {
        p.delay -= dt;
        continue;
      }
      if ((p.life -= dt) <= 0) {
        if (p.k === P.FIRE && p.flag & PF.SMOKES) {
          const big = p.flag & PF.BIG;
          this.spawn(P.SMOKE, p.x, p.y, p.vx * 0.6, p.vy * 0.6 - 6, big ? R.range(1.3, 2.3) : R.range(0.8, 1.4), 0, p.size * (big ? 0.85 : 0.7), 0, big ? PF.BIG : 0);
        }
        this.list.splice(i, 1);
        continue;
      }
      switch (p.k) {
        case P.FIRE:
          p.vy -= 95 * dt;
          p.vx += Math.sin(t * 17 + p.seed) * 30 * dt;
          p.vx -= p.vx * 5 * dt;
          p.vy -= p.vy * 3.2 * dt;
          break;
        case P.GRIT: {
          p.vy += GRAVITY * dt;
          p.vx -= p.vx * 0.8 * dt;
          const g = this.ground(p.x), ny = p.y + p.vy * dt;
          p.x += p.vx * dt;
          if (p.vy > 0 && p.y <= g && ny >= g) {
            p.y = g - 0.25;
            if (p.vy > 130 && R.chance(0.4)) (p.vy = -p.vy * 0.25), (p.vx = p.vx * 0.5 + R.range(-10, 10));
            else (p.vx = p.vy = 0), (p.life = Math.min(p.life, 0.5));
          } else p.y = ny;
          continue;
        }
        case P.BRAND: {
          // a burning chunk: arcs, trails flame, and starts a little fire where it lands
          p.vy += GRAVITY * 0.8 * dt;
          p.vx -= p.vx * 0.9 * dt;
          if (R.chance(0.9 * Math.min(1, dt * 60))) this.spawn(P.FIRE, p.x, p.y, p.vx * 0.1 + R.range(-7, 7), p.vy * 0.1 - 10, R.range(0.16, 0.32), 0, R.range(0.9, 1.7) * (0.5 + (p.life / p.max) * 0.6), 0, R.chance(0.4) ? PF.SMOKES : 0);
          const g = this.ground(p.x), ny = p.y + p.vy * dt;
          p.x += p.vx * dt;
          if (p.vy > 0 && p.y <= g && ny >= g) {
            this.onLand?.(p.x, g);
            this.list.splice(i, 1);
          } else p.y = ny;
          continue;
        }
        case P.SPARK: {
          p.vy += GRAVITY * 0.45 * dt;
          p.vx -= p.vx * 2.2 * dt;
          p.vy -= p.vy * 2.2 * dt;
          const g = this.ground(p.x), ny = p.y + p.vy * dt;
          p.x += p.vx * dt;
          if (p.vy > 0 && p.y <= g && ny >= g) (p.vy = -p.vy * 0.45), (p.vx *= 0.7), (p.y = g - 0.25);
          else p.y = ny;
          continue;
        }
        case P.STREAK: (p.vx += p.vx * 3 * dt), (p.vy += p.vy * 3 * dt); break;
        case P.FLAKE:
          p.vx -= p.vx * 2.2 * dt;
          p.vy -= p.vy * 2.2 * dt - 35 * dt;
          p.x += Math.sin(this.t * 2.5 + p.seed) * 7 * dt;
          break;
        case P.EMBER:
          p.vy += (-30 + Math.sin(t * 3 + p.seed) * 20) * dt;
          p.vx += Math.cos(t * 2.3 + p.seed) * 45 * dt;
          p.vx -= p.vx * 1.6 * dt;
          p.vy -= p.vy * 1.6 * dt;
          break;
        case P.SMOKE: {
          const big = p.flag & PF.BIG;
          p.vy -= (big ? 23 : 16) * dt;
          p.vx += Math.sin(t * 1.3 + p.seed) * 8 * dt;
          p.vx -= p.vx * 1.6 * dt;
          p.vy -= p.vy * 1.2 * dt;
          break;
        }
        case P.MOTE: p.vx -= p.vx * 0.6 * dt; p.vy -= p.vy * 0.6 * dt; break;
        default: {
          const drag = SOFT.has(p.k) ? 4 : 1.6;
          p.vx -= p.vx * drag * dt;
          p.vy -= p.vy * drag * dt + 5 * dt;
        }
      }
      p.x += p.vx * dt;
      p.y += p.vy * dt;
    }
  }
  draw(p, layer) {
    for (const q of this.list) {
      if (q.delay > 0) continue;
      if (layer && (SOFT.has(q.k) || q.flag & PF.BACK ? "back" : "front") !== layer) continue;
      const k = q.life / q.max, x = q.x, y = q.y, sp = Math.hypot(q.vx, q.vy) || 1, ux = q.vx / sp, uy = q.vy / sp;
      switch (q.k) {
        case P.SPARK: {
          const S = this.sparks, head = k > 0.6 ? S[0] : k > 0.3 ? S[1] : S[2], len = Math.min(9, 1 + sp * 0.022);
          p.line(x - ux * len, y - uy * len, x - ux * len * 0.4, y - uy * len * 0.4, k > 0.5 ? head : S[S.length - 1]);
          p.line(x - ux * len * 0.45, y - uy * len * 0.45, x, y, head);
          p.glow(x, y, 3, head, 0.45 * k);
          break;
        }
        case P.MOTE: {
          const len = Math.min(16, 0.5 + sp * 0.026) * q.size, a = k < 0.35 ? k / 0.35 : 1;
          p.line(x - ux * len, y - uy * len, x - ux * len * 0.35, y - uy * len * 0.35, scale(q.col, 0.55), a);
          p.line(x - ux * len * 0.4, y - uy * len * 0.4, x, y, q.col, a);
          p.glow(x, y, 2.5 + q.size, q.col, 0.4 * k);
          break;
        }
        case P.STREAK: {
          const L = clamp(sp / 30, 1, 7);
          for (let d = L; d >= 0; d -= 0.5) p.dot(x - ux * d, y - uy * d, d < 1 ? WHITE : d < L * 0.5 ? q.col : scale(q.col, 0.6), d < L * 0.5 ? 1 : 1.2 - d / L);
          p.glow(x, y, 4, q.col, 0.4);
          break;
        }
        case P.FLAKE: {
          const a = Math.min(1, k * 3);
          p.dot(x, y, q.col, a);
          if (q.size > 1.3) for (const [dx, dy] of CROSS) p.dot(x + dx, y + dy, scale(q.col, 0.8), a * 0.8);
          break;
        }
        case P.VAPOUR: {
          const r = q.size * (0.6 + (1 - k) * 0.9);
          p.disc(x, y, r, q.col, Math.pow(k, 1.3) * 0.45);
          if (this.haze) p.glow(x, y, r * 1.8, this.haze, 0.16 * k);
          break;
        }
        case P.DUST: p.disc(x, y, q.size * (0.6 + (1 - k) * 0.9), q.col, Math.pow(k, 1.3) * 0.7); break;
        case P.SMOKE: {
          // three soft discs: a body, a denser core sitting low, a lit cap while it's young
          const age = 1 - k, big = q.flag & PF.BIG;
          const r = q.size * (0.65 + Math.min(1, age * 2.5) * 0.45 + age * (big ? 0.5 : 0.4));
          const a = Math.min(1, age * 12) * Math.min(1, k * 2.4) * (big ? 0.7 : 0.58);
          const c = q.col ? mix(q.col, rampAt(SMOKE_RAMP, age), age) : rampAt(SMOKE_RAMP, age * 1.05);
          p.disc(x, y, r, c, a * 0.45);
          p.disc(x + r * 0.05, y + r * 0.06, r * 0.74, c, a * 0.62);
          if (age < 0.5) p.disc(x - r * 0.22, y - r * 0.3, r * 0.5, mix(c, WHITE, 0.12), a * 0.4 * (1 - age * 2));
          break;
        }
        case P.FIRE: {
          // a ball of flame that cools down the ramp as it rises: a darker rim, a lit core, a tongue on top
          const age = 1 - k, heat = Math.min(0.999, Math.pow(age, 0.62) + (q.seed % 1) * 0.1), F = FIRE_RAMP, n = F.length;
          const idx = Math.min(n - 2, Math.floor(heat * (n - 1)));
          const r = q.size * (0.55 + 0.45 * Math.min(1, age * 7)) * (1 - age * 0.55), c = F[idx];
          if (idx >= n - 2) p.disc(x, y, r, c, Math.min(1, k * 3) * 0.85);
          else {
            p.circle(x, y, r, F[Math.min(n - 1, idx + 2)]);
            p.circle(x - r * 0.16, y - r * 0.22, r * 0.78, c);
            if (r > 1.6) p.circle(x, y - r * 0.9, r * 0.42, c);
            if (idx <= 3 && r > 1.8) p.circle(x - r * 0.28, y - r * 0.34, r * 0.36, F[Math.max(0, idx - 1)]);
            if (idx < 6) p.glow(x, y, r * 2.4 + 2, c, 0.18 * k);
          }
          break;
        }
        case P.BRAND:
          p.circle(x, y, 1.6, HOT[3]);
          p.px(x, y, Math.sin(this.t * 40 + q.seed) > 0 ? HOT[0] : HOT[1]);
          p.px(x + 1, y, HOT[1]);
          p.glow(x, y, 7, HOT[2], 0.45);
          break;
        case P.GRIT:
          if (k > 0.25 || k * 4 > 0.5) {
            p.px(x, y, q.col);
            if (q.size >= 2) p.px(x + 1, y, q.col), p.px(x, y + 1, scale(q.col, 0.8)), p.px(x + 1, y + 1, scale(q.col, 0.7));
          }
          break;
        case P.EMBER: {
          const c = k > 0.6 ? this.sparks[0] : k > 0.3 ? this.sparks[1] : this.sparks[2];
          if (k < 0.25 && Math.sin(this.t * 40 + q.seed) < 0) break;
          p.px(x, y, c);
          if (q.size > 1.5) p.px(x, y + 1, this.sparks[this.sparks.length - 1]);
          p.glow(x, y, 3 + q.size, c, 0.35 * k);
          break;
        }
        default: {
          // STAR: a twinkling cross, arms set by size
          const tw = 0.6 + 0.4 * Math.sin(this.t * (8 + (q.seed % 5)) + q.seed);
          if (q.size < 1) {
            if (tw * k > 0.25) p.px(x, y, tw > 0.8 ? WHITE : q.col);
            p.glow(x, y, 3, q.col, 0.4 * k * tw);
            break;
          }
          sparkle(p, x, y, q.size * tw * Math.min(1, k * 3), q.col, scale(q.col, 0.75), 0.5 * k * tw);
        }
      }
    }
  }
}

/**
 * Little fires burning where something landed: add(x, y, life, power) feeds FIRE puffs (and the odd ember)
 * into a particle system, fading over its life. update(dt); drawBack(p) adds a hot pixel and a glow at its foot.
 */
class Blazes {
  constructor(ps) {
    this.ps = ps;
    this.list = [];
  }
  add(x, y, life, power) {
    this.list.push({ x, y, life, max: life, acc: this.ps.R.next(), power });
  }
  get count() {
    return this.list.length;
  }
  update(dt) {
    const ps = this.ps, R = ps.R;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      if ((b.life -= dt) <= 0) {
        this.list.splice(i, 1);
        continue;
      }
      const k = b.life / b.max, intensity = b.power * (k > 0.7 ? 1 : 0.35 + (k / 0.7) * 0.65);
      for (b.acc += dt * (6 + 16 * intensity); b.acc > 1; b.acc--) {
        const s = R.range(1.2, 2.8) * intensity;
        ps.spawn(P.FIRE, b.x + R.range(-1.5, 1.5), b.y - s * 0.6, R.range(-6, 6), R.range(-30, -12), R.range(0.28, 0.6), 0, s, 0, PF.BACK | (R.chance(0.3) ? PF.SMOKES : 0));
        if (R.chance(0.06)) ps.spawn(P.EMBER, b.x, b.y - 1.5, R.range(-15, 15), R.range(-45, -15), R.range(0.6, 1.4), HOT[2], 1, 0, PF.BACK);
      }
    }
  }
  drawBack(p) {
    for (const b of this.list) {
      const k = b.life / b.max;
      p.px(b.x, b.y, k > 0.4 ? (Math.sin(b.life * 31 + b.x) > 0 ? HOT[1] : HOT[2]) : HOT[3]);
      p.glow(b.x, b.y, 6 + 5 * k * b.power, HOT[2], 0.3 * k * b.power);
    }
  }
}

/** Debris kinds. */
const B = { SHARD: 0, CHUNK: 1, DRIP: 2 };

/**
 * Rigid debris that tumbles, bounces and settles. add({ kind, x, y, vx, vy, a, va, s (size), c (color), ramp
 * (chunk shading, dark to bright), g (gravity scale), drag, bounce, life }); update(dt); draw(p).
 */
class Bits {
  constructor(opts = {}) {
    this.list = [];
    this.ground = opts.ground ?? (() => Infinity);
  }
  add(b) {
    const life = b.life ?? 1;
    this.list.push({ kind: B.SHARD, vx: 0, vy: 0, a: 0, va: 0, s: 1, c: WHITE, g: 1, drag: 0, bounce: 0, rest: false, ...b, life, max: life });
  }
  get count() {
    return this.list.length;
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) {
      const b = this.list[i];
      if ((b.life -= dt) <= 0) {
        this.list.splice(i, 1);
        continue;
      }
      if (b.rest) continue;
      b.vy += GRAVITY * b.g * dt;
      b.vx -= b.vx * b.drag * dt;
      b.vy -= b.vy * b.drag * dt;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.a += b.va * dt;
      const floor = this.ground(b.x), sp = b.vy;
      if (b.g <= 0 || b.y < floor || sp <= 0) continue;
      b.y = floor - 0.01;
      if (b.kind === B.DRIP) b.life = 0;
      else if (b.bounce > 0 && sp > 70) (b.vy = -sp * b.bounce), (b.vx *= 0.7), (b.va *= 0.6);
      else (b.rest = true), (b.vx = b.vy = 0);
    }
  }
  draw(p) {
    for (const b of this.list) {
      const a = Math.min(1, b.life / 0.4), ca = Math.cos(b.a), sa = Math.sin(b.a);
      if (b.kind === B.SHARD) {
        for (let d = -b.s / 2; d <= b.s / 2; d += 0.5) p.dot(b.x + ca * d, b.y + sa * d, d > b.s / 2 - 0.6 ? WHITE : hex(b.c), a);
      } else if (b.kind === B.DRIP) {
        p.dot(b.x, b.y, hex(b.c), a);
        p.dot(b.x, b.y - 1, hex(b.c), a * 0.5);
      } else {
        // a shaded chunk: lit top-left, dark bottom-right, a dark rim
        const R = (b.ramp ?? ["#1c2030", "#3a4a66", "#6e86a8", "#a8c0dc", "#e8f2ff"]).map(hex), n = R.length;
        const x = Math.round(b.x), y = Math.round(b.y), r = Math.ceil(b.s) + 1;
        for (let py = -r; py <= r; py++)
          for (let px = -r; px <= r; px++) {
            const u = (px + 0.5) * ca + (py + 0.5) * sa, v = -(px + 0.5) * sa + (py + 0.5) * ca;
            const d = Math.abs(u) / b.s + Math.abs(v) / (b.s * 0.62);
            if (d > 1.3) continue;
            p.dot(x + px, y + py, d > 1 ? R[0] : v < 0 ? (u < 0 ? R[n - 1] : R[n - 2]) : u < 0 ? R[n - 3] : R[Math.max(1, n - 4)], a);
          }
      }
    }
  }
}

/** Lights that flare and die: add(x, y, r, color, k, life); update(dt); draw(p). */
class Lights {
  constructor() {
    this.list = [];
  }
  add(x, y, r, color, k, life) {
    this.list.push({ x, y, r, color: hex(color), k, life, max: life });
  }
  update(dt) {
    for (let i = this.list.length - 1; i >= 0; i--) if ((this.list[i].life -= dt) <= 0) this.list.splice(i, 1);
  }
  draw(p) {
    for (const l of this.list) {
      const k = l.life / l.max;
      p.glow(l.x, l.y, l.r * (0.55 + 0.45 * k), l.color, l.k * k * k);
    }
  }
}

/** A star glint: arms of length arm in color c with tips in tip, a white heart, light. */
function sparkle(p, x, y, arm, c, tip = c, k = 0.6) {
  const n = Math.round(arm);
  if (n < 1) return;
  const X = Math.floor(x), Y = Math.floor(y);
  for (let d = 1; d <= n; d++) {
    const cc = d > n * 0.6 ? tip : c;
    for (const [dx, dy] of CROSS) p.px(X + dx * d, Y + dy * d, cc);
  }
  if (n >= 3) for (const [dx, dy] of DIAG) p.px(X + dx, Y + dy, c);
  if (n >= 6) for (const [dx, dy] of DIAG) p.px(X + dx * 2, Y + dy * 2, tip);
  p.px(X, Y, WHITE);
  p.glow(x, y, 4 + n * 2, c, k);
}

/** An 8-ray flare: long rays on the axes, shorter between, fading out along their length. ramp dark to bright. */
function flare(p, x, y, L, k, ramp) {
  if (L < 1) return;
  const R = ramp.map(hex), n = R.length;
  for (let i = 0; i < 8; i++) {
    const an = (i * Math.PI) / 4, len = i % 4 === 0 ? L : i % 2 === 0 ? L * 0.6 : L * 0.3, ca = Math.cos(an), sa = Math.sin(an);
    for (let d = 0; d <= len; d += 0.5) {
      const u = d / len;
      p.dot(x + ca * d, y + sa * d, u < 0.35 ? WHITE : u < 0.7 ? R[n - 2] : R[n - 3], u < 0.6 ? 1 : k * 1.5 * (1 - u) + 0.2);
    }
  }
}

/**
 * A ring on a tilted plane (sy squashes it: 0.16 lies on the floor, 1 stands up), thickness th inward, alpha k,
 * colored by depth through the band with ramp (dark to bright). keep(angle) picks which part to draw, so the
 * far half can go behind things and the near half in front: (g) => Math.sin(g) < 0 is the far half.
 */
function band(p, cx, cy, r, sy, th, k, ramp, keep = () => true, hot = false) {
  if (r <= 0 || k <= 0) return;
  const R = ramp.map(hex), n = R.length;
  for (let j = 0, m = Math.ceil(r * TAU * 1.2); j < m; j++) {
    const ang = (j / m) * TAU, ca = Math.cos(ang), sa = Math.sin(ang);
    if (!keep(ang)) continue;
    for (let o = th; o >= 0; o -= 0.5) {
      const u = o / th, c = u < 0.15 ? (hot ? WHITE : R[n - 1]) : u < 0.4 ? R[n - 2] : u < 0.7 ? R[n - 3] : R[n - 4];
      p.dot(cx + ca * (r - o), cy + sa * (r - o) * sy, c, k * (u < 0.4 ? 1.2 : 1.15 - u));
    }
  }
}

/**
 * A faceted crystal spike standing on (x, base), height h, base width w, leaning lean px at the tip, shaded in
 * ramp (dark to bright, 6+ steps): a lit ridge, a bright left face, a darker right face, a dark rim.
 * opts: { a (alpha), white (flash it white), glint (0..1 height of a sweeping highlight, or -1) }.
 */
function crystal(p, x, base, h, w, lean, ramp, opts = {}) {
  if (h < 1.5) return;
  const R = ramp.map(hex), n = R.length, C = (i) => R[Math.max(0, n - 1 - i)];
  const a = opts.a ?? 1, top = base - h, ridge0 = x - w * 0.14, glint = opts.glint ?? -1;
  const inside = (px, py) => {
    const u = (base - (py + 0.5)) / h;
    return u >= 0 && u <= 1 && Math.abs(px + 0.5 - (x + lean * u)) <= (w / 2) * (1 - u) + 0.35;
  };
  for (let py = Math.floor(top) - 1; py < Math.ceil(base); py++)
    for (let px = Math.floor(x - w / 2 - Math.abs(lean) - 2); px <= Math.ceil(x + w / 2 + Math.abs(lean) + 2); px++) {
      if (!inside(px, py)) {
        if (inside(px - 1, py) || inside(px + 1, py) || inside(px, py + 1) || (inside(px, py - 1) && py < base - 1)) p.dot(px, py, R[0], a);
        continue;
      }
      if (opts.white) {
        p.dot(px, py, WHITE, a);
        continue;
      }
      const u = (base - (py + 0.5)) / h, rx = ridge0 + (x + lean - ridge0) * u, c = x + lean * u, hw = (w / 2) * (1 - u) + 0.35, fx = px + 0.5;
      let col = u > 0.9 ? WHITE : Math.abs(fx - rx) < 0.55 ? C(1)
        : fx < rx ? (fx - (c - hw) < 1 ? C(1) : (fx - (c - hw)) / Math.max(1, rx - (c - hw)) > 0.55 ? C(2) : C(3))
        : c + hw - fx < 1.2 ? C(Math.min(n - 2, 6)) : (fx - rx) / Math.max(1, c + hw - rx) > 0.5 ? C(5) : C(4);
      if (glint >= 0 && fx <= rx + 0.6) {
        const g = Math.abs(u - glint);
        if (g < 0.05) col = WHITE;
        else if (g < 0.1) col = C(1);
      }
      p.dot(px, py, col, a);
    }
}


  // === core/fx.js ===
// Frames and live effect instances.
/**
 * A frame: w x h pixels whose top-left sits at (ox, oy) in world space. `color` holds opaque pixels,
 * `light` additive glow; composite() puts them together. Same shape as Sprite Fusion's VFX frames.
 */
function createFrame(w, h, ox = 0, oy = 0) {
  return { w, h, ox, oy, color: new Uint32Array(w * h), light: new Uint32Array(w * h) };
}
function clearFrame(f) {
  f.color.fill(0);
  f.light.fill(0);
  return f;
}

const painters = new WeakMap();
/** The painter for a frame (one per frame, reused). */
function painterFor(frame) {
  let p = painters.get(frame);
  if (!p) painters.set(frame, (p = new Painter(frame)));
  return p.reset();
}

const FADE = 0.3;

const isRamp = (v) => Array.isArray(v) && v.length > 0 && v.every((c) => typeof c === "number" || /^#[0-9a-f]{3,8}$/i.test(c));

/**
 * An effect's options: its defaults with the caller's on top. Any color ramp (palette, or another ramp option
 * like dust or smoke) of a different length than its default is resampled to the default's length, so effects
 * can index steps by number whatever a caller passes.
 */
function resolveOptions(meta, o = {}) {
  const opts = { ...(meta.options ?? {}), ...o };
  for (const [k, def] of Object.entries(meta.options ?? {}))
    if (isRamp(def) && isRamp(o[k]) && o[k].length !== def.length) opts[k] = fit(o[k], def.length).map(toHex);
  if (meta.actor && !opts.actor) opts.actor = stockActor(meta.actor === 2 ? 2 : 1);
  return opts;
}

/**
 * A live instance of an effect module: { update(dt), draw(frame, layer), stop(), done() }.
 * o: { x, y, flip, angle, seed, palette, light (glow strength), actor, ...the effect's own options }.
 * draw(frame, "back") draws what goes behind a character, "front" what goes in front, nothing both.
 */
function createFx(mod, o = {}) {
  const meta = mod.meta ?? {};
  const opts = resolveOptions(meta, o);
  const impl = mod.create ? mod.create(opts) : mod;
  const D = meta.duration ?? 1;
  let t = 0, stopAt = Infinity;
  return {
    meta,
    options: opts,
    get t() {
      return t;
    },
    update(dt) {
      t += dt;
      if (!impl.update) return;
      // simulations step at 120 Hz or finer whatever the caller's frame rate, so they look the same everywhere
      const n = Math.max(1, Math.ceil(dt * 120 - 1e-9));
      for (let i = 0; i < n; i++) impl.update(dt / n, opts);
    },
    draw(frame, layer) {
      const p = painterFor(frame);
      p.place(opts.x ?? 0, opts.y ?? 0, !!opts.flip, opts.angle ?? 0);
      p.fade = stopAt === Infinity ? 1 : clamp(1 - (t - stopAt) / FADE);
      p.lightK = opts.light ?? 1;
      const tt = meta.loop ? t % D : Math.min(t, D);
      if (layer !== "front" && impl.drawBack) {
        p.layer = "back";
        impl.drawBack(p, tt, opts);
      }
      if (layer !== "back") {
        p.layer = "front";
        impl.draw(p, tt, opts);
      }
    },
    /** Let it end: loops fade out, one-shots cut short. */
    stop() {
      if (stopAt === Infinity) stopAt = t;
    },
    done() {
      return t - stopAt >= FADE || (!meta.loop && t >= D);
    },
  };
}

/**
 * Color over a background, plus light, into RGBA bytes (a Uint8ClampedArray or Buffer, w * h * 4).
 * bg: null for transparent, a color number, or a Uint32Array of the frame's size. Over transparency, light
 * becomes color with alpha (its brightest channel), which reads as additive over dark backgrounds.
 */
function composite(f, out, bg = null, lightK = 1) {
  const n = f.w * f.h, C = f.color, L = f.light, flat = typeof bg === "number";
  for (let i = 0; i < n; i++) {
    const c = C[i], l = L[i] & 0xffffff;
    let r, g, b, a;
    const ca = c >>> 24;
    if (ca === 255) {
      r = c & 255; g = (c >>> 8) & 255; b = (c >>> 16) & 255; a = 255;
    } else if (bg === null) {
      // translucent color over nothing keeps its alpha
      r = c & 255; g = (c >>> 8) & 255; b = (c >>> 16) & 255; a = ca;
    } else {
      const k = flat ? bg : bg[i], f = ca / 255;
      r = (c & 255) * f + (k & 255) * (1 - f); g = ((c >>> 8) & 255) * f + ((k >>> 8) & 255) * (1 - f);
      b = ((c >>> 16) & 255) * f + ((k >>> 16) & 255) * (1 - f); a = 255;
    }
    if (l) {
      const lr = (l & 255) * lightK, lg = ((l >>> 8) & 255) * lightK, lb = ((l >>> 16) & 255) * lightK;
      if (a < 255) {
        // over transparency: premultiply what's there, add the light, divide by the new alpha
        const pa = a / 255, pr = r * pa + lr, pg = g * pa + lg, pb = b * pa + lb;
        const na = Math.min(1, Math.max(pa, Math.max(lr, lg, lb) / 255));
        if (na > 0) { r = Math.min(255, pr / na); g = Math.min(255, pg / na); b = Math.min(255, pb / na); a = na * 255; }
      } else {
        r = Math.min(255, r + lr); g = Math.min(255, g + lg); b = Math.min(255, b + lb);
      }
    }
    const j = i * 4;
    out[j] = r; out[j + 1] = g; out[j + 2] = b; out[j + 3] = a;
  }
  return out;
}


  const marginPainters = new WeakMap();
function battleMargin(p) {
  if (marginPainters.has(p)) return marginPainters.get(p);
  const brush = Object.create(p);
  function strength(sx, sy) {
    const x = p.fromX(sx + 0.5, sy + 0.5);
    const y = p.fromY(sx + 0.5, sy + 0.5);
    const inset = Math.min(114.5 - Math.abs(x), y + 198, 56.5 - y);
    return smooth(0, 7, inset);
  }
  brush.add = (x, y, c, k = 1) => p.add(x, y, c, k * strength(x, y));
  brush.blendPx = (x, y, c, a) => p.blendPx(x, y, c, a * strength(x, y));
  brush.put = (x, y, c, a = 1) => {
    const k = strength(x, y);
    if (k === 1) p.put(x, y, c, a);
    else if (k > 0) p.blendPx(x, y, c, a * k);
  };
  marginPainters.set(p, brush);
  return brush;
}

// Shared by the impacts: the hit star, a ring that breaks into flying arcs, floor cracks that glow and cool,
// standing shock fronts, soft lumpy dust rings, faceted tumbling rocks, and the stone colors they share.
// The star and flying-arc recipes are adapted from Sprite Fusion's open-source impact
// (https://www.spritefusion.com/pixel-art-vfx/impact), and the stone colors from its explosion
// (https://www.spritefusion.com/pixel-art-vfx/explosion), MIT License, Copyright (c) 2026 Hugo Duprez.
// Files starting with _ are helpers, not effects.
const SOOT = hex("#0d0a12");
const OUTLINE = hex("#1a1422");
const LIGHT = Math.atan2(-1, -1); // light comes from the top left

/** Stone colors from one body color: light, body, shade, dust (lighter and greyer), lip (a lit broken edge). */
function stone(c) {
  c = hex(c);
  return { light: mix(scale(c, 1.35), WHITE, 0.08), body: c, shade: scale(c, 0.64), dust: mix(scale(c, 1.2), rgb(150, 140, 150), 0.3), lip: mix(scale(c, 1.55), WHITE, 0.12) };
}

/**
 * Spikes for a hit star: n of them round the circle, longer towards aim (fwd) and a little behind it (back).
 * len and w: [min, max] base length and root half-width; jag scales every other spike (short teeth between).
 */
function spikes(R, n, aim, { len = [7, 10], w = [1.5, 2.1], fwd = 1.8, back = 0.6, jag = 1, jit = 0.18 } = {}) {
  return Array.from({ length: n }, (_, i) => {
    const a = aim + (i / n) * TAU + R.range(-jit, jit), cb = Math.cos(a - aim);
    const L = R.range(len[0], len[1]) * (1 + fwd * Math.pow(Math.max(0, cb), 3) + back * Math.pow(Math.max(0, -cb), 3)) * (i % 2 ? jag : 1);
    return { a, len: L, w: R.range(w[0], w[1]) * (i % 2 ? Math.sqrt(jag) : 1) };
  });
}

/**
 * A hit star: tapered spikes in three passes (a rim, a body that's paler near the root, a hot core) round a
 * hot heart. sc stretches the spikes, th thins them, cols [rim, body, inner, core], a dithers it out.
 */
function star(p, x, y, list, sc, th, [rim, body, inner, core], a = 1, heart = 2.4) {
  for (let pass = 0; pass < 3; pass++)
    for (const s of list) {
      const c = Math.cos(s.a), sn = Math.sin(s.a), L = s.len * sc;
      for (let d = 0; d <= L; d += 0.5) {
        if (pass === 2 && d > L * 0.55) break;
        const hw0 = s.w * th * (1 - d / L) * Math.min(1, 0.5 + d / 3);
        const hw = pass === 0 ? hw0 + 0.8 : pass === 1 ? hw0 : hw0 * 0.45;
        const col = pass === 0 ? rim : pass === 1 ? (d < L * 0.35 ? inner : body) : core;
        for (let o = -hw; o <= hw; o += 0.5) p.dot(x + c * d - sn * o, y + sn * d + c * o, col, a);
      }
    }
  const r = heart * sc * Math.sqrt(th);
  p.circle(x, y, r + 0.8, inner, a);
  p.circle(x, y, r, core, a);
}

/**
 * A ring that breaks into arcs: segs [{ a (centre angle), gap (0..1), dr (how fast it flies out), w (thickness
 * scale, default 1) }] evenly round the ring. brk 0 draws a whole ring th thick; as brk grows each arc shrinks,
 * tapers at both ends into a crescent and drifts out at its own speed. c is the outer edge's color, c2 the
 * inner's; sy squashes it onto a plane; nothing is drawn below maxY (a floor).
 */


  const ANCIENT_MAGIC_MOD = (() => {


const meta = {
  name: "Ancient magic",
  desc: "Arcane AoE: a gleaming alabaster seal blooms a dome, detaches 8 orbs that spin, spiral inward, blend into a ground fusion core, and burst into a sky-piercing pillar.",
  tags: ["skills", "arcane", "ancient", "magic", "aoe", "offensive", "pillar", "seal", "one-shot"],
  size: [240, 270],
  origin: [120, 206],
  duration: 4.2,
  loop: false,
  fps: 30,
  bg: "dark",
  options: {
    seed: 907,
  },
};

// Authentic Octopath Traveler 0 Ancient Magic Palette:
// Incandescent Alabaster-Ivory / Pearl-Champagne + Soft Silver-Lavender + Subtle Royal Amethyst + Deep Indigo Etchings
const INDIGO = hex("#231347");
const AMETHYST_DEEP = hex("#522E9E");
const AMETHYST = hex("#7B52D1");
const SILVER_LAV = hex("#B69EEB");
const PALE_LAV = hex("#DCD0FA");
const PEARL_LAV = hex("#F4EEFF");
const CHAMPAGNE = hex("#FFF9EE");

const SEAL_PAL = [AMETHYST_DEEP, AMETHYST, SILVER_LAV, PALE_LAV, PEARL_LAV, CHAMPAGNE, WHITE];
const SHOCK_PAL = [AMETHYST_DEEP, AMETHYST, SILVER_LAV, PALE_LAV, WHITE];

// Key coordinates in pixelfx origin [120, 206] space:
// Sky seal cy ≈ 56 in image -> 56 - 206 = -150
// Ground center [120, 200] in image -> [0, -6]
const SEAL_Y = -150;
const SEAL_RX = 84;
const SEAL_SY = 23 / 84;
const GND_X = 0;
const GND_Y = -6;
const DOME_GND_Y = -2;

// 3D tilted orbital ellipse around enemy formation
const ORB_CY = -76;
const ORB_RX = 92;
const ORB_RY = 34;

// Continuous-time timeline cues (seconds)
const T_DOME0 = 0.06;
const T_DOME1 = 0.48;
const T_ORBS0 = 0.90;
const T_SEAL_COLLAPSE0 = 1.28;
const T_SEAL_COLLAPSE1 = 1.72;
const T_SPIRAL0 = 1.65;
const T_BLEND0 = 2.18;
const T_FUSE = 2.38;
const T_BURST0 = 2.42;
const T_PILLAR_WIDE0 = 2.56;
const T_AFTERMATH0 = 3.40;
const T_END_VIS = 4.12;

// Solid gleaming alabaster-ivory celestial disc with dark-indigo etched concentric rune bands & sacred geometry
function drawAncientSeal(p, cx, cy, rx, sy, rot, intensity) {
  if (rx < 5 || intensity <= 0.04) return;
  const ry = rx * sy;

  p.glow(cx, cy, rx * 1.05, AMETHYST, 0.34 * intensity);
  p.glow(cx, cy, rx * 0.62, PEARL_LAV, 0.30 * intensity);

  const cosR = Math.cos(rot);
  const sinR = Math.sin(rot);
  const x0 = Math.floor(cx - rx - 3);
  const x1 = Math.ceil(cx + rx + 3);
  const y0 = Math.floor(cy - ry - 3);
  const y1 = Math.ceil(cy + ry + 3);

  p.shade(x0, y0, x1, y1, (px, py, out) => {
    const ex = (px - cx) / rx;
    const ey = (py - cy) / ry;
    const r = Math.hypot(ex, ey);
    if (r > 1.02) return;

    const ax = ex * cosR + ey * sinR;
    const ay = -ex * sinR + ey * cosR;
    const ang = Math.atan2(ay, ax);
    const angNorm = ((ang % TAU) + TAU) % TAU;

    if (r >= 0.94) {
      const notchPhase = (angNorm / TAU) * 24;
      const inTooth = (notchPhase - Math.floor(notchPhase)) < 0.56;
      if (!inTooth && r > 0.97) return;
      out.a = 1;
      out.c = inTooth ? (intensity > 0.55 ? WHITE : CHAMPAGNE) : AMETHYST_DEEP;
      return;
    }

    out.a = 1;

    const onRingOuter = Math.abs(r - 0.92) < 0.025;
    const onRingBand = Math.abs(r - 0.77) < 0.025;
    const onRingMid = Math.abs(r - 0.55) < 0.022;
    const onRingInner = Math.abs(r - 0.34) < 0.022;
    const onRingCore = Math.abs(r - 0.17) < 0.020;

    if (onRingOuter || onRingBand || onRingMid || onRingInner || onRingCore) {
      out.c = INDIGO;
      return;
    }

    if (r > 0.77) {
      const sector = Math.floor((angNorm / TAU) * 24);
      const localA = ((angNorm / TAU) * 24) - sector;
      const localR = (r - 0.77) / 0.15;
      const hash = ((sector * 37 + 13) % 7);
      const onGlyph =
        (localA > 0.28 && localA < 0.42 && localR > 0.22 && localR < 0.80) ||
        (hash % 2 === 0 && localA > 0.42 && localA < 0.68 && Math.abs(localR - 0.50) < 0.12) ||
        (hash % 3 === 0 && localA > 0.54 && localA < 0.72 && localR > 0.22 && localR < 0.55) ||
        (hash % 3 === 1 && localA > 0.28 && localA < 0.66 && Math.abs(localR - 0.28) < 0.11);
      out.c = onGlyph ? INDIGO : (intensity > 0.6 ? CHAMPAGNE : PEARL_LAV);
      return;
    }

    let onStar = false;
    for (let sq = 0; sq < 2; sq++) {
      const aSq = angNorm + (sq === 0 ? rot * 0.25 : -rot * 0.25 + Math.PI / 4);
      const qA = ((aSq % (Math.PI / 2)) + Math.PI / 2) % (Math.PI / 2) - Math.PI / 4;
      const squareR = 0.54 / Math.cos(qA);
      if (Math.abs(r - squareR) < 0.024) {
        onStar = true;
        break;
      }
    }

    const spokeA = ((angNorm % (Math.PI / 4)) + Math.PI / 4) % (Math.PI / 4);
    const onSpoke = r > 0.34 && r < 0.77 && (spokeA < 0.045 || spokeA > Math.PI / 4 - 0.045);

    const innerSector = Math.floor((angNorm / TAU) * 12);
    const innerLocalA = ((angNorm / TAU) * 12) - innerSector;
    const onInnerGlyph = r > 0.19 && r < 0.32 && innerLocalA > 0.35 && innerLocalA < 0.55;

    if (onStar || onSpoke || onInnerGlyph) {
      out.c = r > 0.55 ? INDIGO : AMETHYST_DEEP;
      return;
    }

    if (r < 0.17) out.c = WHITE;
    else if (r < 0.34) out.c = intensity > 0.5 ? WHITE : CHAMPAGNE;
    else if (r < 0.55) out.c = intensity > 0.65 ? CHAMPAGNE : PEARL_LAV;
    else out.c = intensity > 0.7 ? PEARL_LAV : PALE_LAV;
  });
}

// 3D expanding arcane sphere dome (split back/front) in luminous alabaster-lavender
function drawEnergyDome(p, cx, cy, R, u, back) {
  if (R < 6 || u <= 0 || u >= 1) return;
  const fade = 1 - smooth(0.62, 1.0, u);
  const segs = 36;

  if (back) {
    p.glow(cx, cy, R * 1.18, AMETHYST, 0.34 * fade);
    p.glow(cx, cy, R * 0.85, PEARL_LAV, 0.24 * fade);
    p.glowRing(cx, cy, R, 10, SILVER_LAV, 0.44 * fade);
    for (let m = -1; m <= 1; m += 2) {
      let lx = cx, ly = cy - R;
      for (let i = 1; i <= 18; i++) {
        const th = -Math.PI / 2 + (i / 18) * Math.PI;
        const nx = cx + Math.cos(th) * R * 0.48 * m;
        const ny = cy + Math.sin(th) * R;
        if (i > 1) p.beam(lx, ly, nx, ny, 1.2, SILVER_LAV);
        lx = nx; ly = ny;
      }
    }
  } else {
    p.glowRing(cx, cy, R, 8, PALE_LAV, 0.52 * fade);
    for (let i = 0; i < segs; i++) {
      const a0 = (i / segs) * TAU;
      const a1 = ((i + 1) / segs) * TAU;
      const x0 = cx + Math.cos(a0) * R;
      const y0 = cy + Math.sin(a0) * R;
      const x1 = cx + Math.cos(a1) * R;
      const y1 = cy + Math.sin(a1) * R;
      if (y0 > -196 && y1 > -196 && y0 < 54 && y1 < 54) {
        const w = Math.sin(a0) > 0.15 ? 1.8 : 1.1;
        p.beam(x0, y0, x1, y1, w, Math.sin(a0) > 0.2 ? WHITE : CHAMPAGNE);
      }
    }
    for (let i = 0; i < 18; i++) {
      const a0 = (i / 18) * Math.PI;
      const a1 = ((i + 1) / 18) * Math.PI;
      p.beam(
        cx + Math.cos(a0) * R, cy + Math.sin(a0) * R * 0.24,
        cx + Math.cos(a1) * R, cy + Math.sin(a1) * R * 0.24,
        1.5, i % 3 === 0 ? WHITE : PEARL_LAV
      );
    }
  }
}

// Crisp pixel-art star-core orb with lavender corona + bloom
function drawArcaneOrb(p, x, y, r, pulse, blendGain = 1) {
  if (r < 1.1) return;
  const gMul = 0.65 * blendGain;
  p.glow(x, y, r * 3.8 * pulse, AMETHYST, Math.min(1, gMul));
  p.glow(x, y, r * 2.1 * pulse, PEARL_LAV, Math.min(1, gMul * 0.95));
  p.circle(x, y, r * 1.28, SILVER_LAV);
  p.circle(x, y, r * 0.96, PEARL_LAV);
  p.circle(x, y, Math.max(1.4, r * 0.62), WHITE);
  // Crisp 4-point star glint on orb core
  const arm = r * (1.55 + 0.25 * (pulse - 1));
  p.beam(x - arm, y, x + arm, y, 0.9, WHITE);
  p.beam(x, y - arm, x, y + arm, 0.9, WHITE);
}

// Radiant translucent alabaster-white HALF-DOME resting flat on the battlefield floor
function drawGroundHalfDome(p, cx, cy, R, u, t) {
  if (R < 4) return;
  const yFloor = cy + 4;

  p.glow(cx, cy - R * 0.28, R * 2.2, AMETHYST, 0.62);
  p.glow(cx, cy - R * 0.22, R * 1.5, PEARL_LAV, 0.68);
  p.glow(cx, cy - 4, R * 0.96, WHITE, 0.78);

  p.shade(cx - R - 3, cy - R - 3, cx + R + 3, yFloor, (px, py, out) => {
    if (py > yFloor) return;
    const dx = px - cx;
    const dy = py - cy;
    const d = Math.hypot(dx, dy);
    const shimmer = Math.sin(Math.atan2(dy, dx) * 6 + t * 24) * 0.8;
    const rEdge = R + shimmer;
    if (d > rEdge) return;
    out.a = 1;
    const q = d / Math.max(1, rEdge);
    if (q < 0.44) out.c = WHITE;
    else if (q < 0.68) out.c = CHAMPAGNE;
    else if (q < 0.86) out.c = PEARL_LAV;
    else out.c = PALE_LAV;
  });

  // Delicate curved white rib lines hugging the half-dome surface
  for (const m of [-0.62, -0.28, 0.28, 0.62]) {
    let lx = cx + m * R;
    let ly = cy;
    for (let i = 1; i <= 10; i++) {
      const th = (i / 10) * Math.PI;
      const nx = cx + Math.cos(th) * R * m;
      const ny = cy - Math.sin(th) * R * 0.96;
      if (ny <= yFloor && ly <= yFloor) p.beam(lx, ly, nx, ny, 0.9, WHITE);
      lx = nx; ly = ny;
    }
  }
  for (let i = 0; i < 18; i++) {
    const a0 = Math.PI + (i / 18) * Math.PI;
    const a1 = Math.PI + ((i + 1) / 18) * Math.PI;
    p.beam(
      cx + Math.cos(a0) * R, Math.min(yFloor, cy + Math.sin(a0) * R),
      cx + Math.cos(a1) * R, Math.min(yFloor, cy + Math.sin(a1) * R),
      1.1, PEARL_LAV
    );
  }

  // Continuous-time horizontal ground suction sparks
  for (let i = 0; i < 10; i++) {
    const side = i % 2 === 0 ? -1 : 1;
    const ph = ((t * 3.4 + i * 0.19) % 1);
    const rOut = lerp(R + 46, R * 0.45, ease.inQuad(ph));
    const len = 7 + (i % 3) * 4;
    const sy = cy - (i % 4) * 2.2 + Math.sin(t * 22 + i * 1.9) * 0.7;
    const x0 = clamp(cx + side * rOut, -108, 108);
    const x1 = clamp(cx + side * Math.max(4, rOut - len), -108, 108);
    p.glowLine(x0, sy, x1, sy, 3.5, PALE_LAV, 0.42);
    p.beam(x0, sy, x1, sy, 1.0, i % 3 === 0 ? PEARL_LAV : WHITE);
  }
}

// Fierce 24-ray starburst crown of sharp white needle spikes exploding radially from floor base
function drawBaseStarburst(p, cx, cy, intensity, t) {
  if (intensity <= 0.04) return;
  const rays = 24;
  const yFloor = cy + 4;
  for (let i = 0; i < rays; i++) {
    const baseA = -Math.PI + (i / (rays - 1)) * Math.PI;
    const jitter = Math.sin(t * 36 + i * 2.3) * 0.025;
    const a = baseA + jitter;
    const isMajor = i % 2 === 0;
    const lenVar = 0.82 + 0.18 * Math.sin(i * 4.7 + t * 24);
    const rLen = (isMajor ? 84 : 62) * lenVar * intensity;
    const x1 = clamp(cx + Math.cos(a) * rLen, -109, 109);
    const y1 = Math.min(yFloor, clamp(cy + Math.sin(a) * rLen, -192, yFloor));
    const xMid = lerp(cx, x1, 0.48);
    const yMid = lerp(cy, y1, 0.48);
    p.glowLine(cx, cy, x1, y1, 6.0, AMETHYST, 0.42 * intensity);
    p.glowLine(cx, cy, x1, y1, 3.2, PALE_LAV, 0.48 * intensity);
    p.beam(cx, cy, xMid, yMid, isMajor ? 3.2 : 2.2, WHITE);
    p.beam(xMid, yMid, x1, y1, 1.0, WHITE);
  }
}

function create(o) {
  const R = new Rng(o.seed);
  const ps = new Particles({
    rng: R,
    ground: () => 2,
    sparks: [WHITE, CHAMPAGNE, PEARL_LAV, SILVER_LAV],
    haze: AMETHYST,
  });
  const lights = new Lights();

  // 8 Arcane Orbs: peel from sky seal into a wide tilted 3D orbit, spin, spiral inward, and blend
  const orbs = Array.from({ length: 8 }, (_, i) => {
    const a0 = (i / 8) * TAU + 0.2;
    const a1 = (i / 8) * TAU + 0.35;
    return {
      a0,
      a1,
      detachDelay: (i % 4) * 0.04,
      swayPh: R.range(0, TAU),
      trailAcc: 0,
    };
  });

  const wisps = Array.from({ length: 14 }, () => ({
    x: R.range(-72, 72),
    y0: GND_Y + R.range(-36, 6),
    len: R.range(18, 36),
    w: R.range(1.6, 2.8),
    ph: R.range(0, TAU),
    curl: R.range(8, 16) * (R.chance(0.5) ? 1 : -1),
    rise: R.range(48, 92),
    tOff: R.range(0, 0.16),
  }));

  const afterGlints = Array.from({ length: 18 }, () => ({
    x: R.range(-76, 76),
    y: R.range(-156, 8),
    t0: T_AFTERMATH0 + R.range(0.02, 0.42),
    dur: R.range(0.18, 0.34),
    r: R.range(3.2, 6.4),
  }));

  const groundSpikes = Array.from({ length: 18 }, (_, i) => ({
    dir: i % 2 === 0 ? 1 : -1,
    y: GND_Y + R.range(-14, 18),
    len: R.range(68, 108),
    w: R.range(2.4, 5.2),
    t0: T_BURST0 + (i % 6) * 0.12,
    dur: R.range(0.16, 0.26),
  }));

  // Precomputed per-row arrays for fast pillar shading (< 0.5 ms/frame)
  const Y_TOP = -200;
  const Y_BOT = DOME_GND_Y + 6;
  const ROW_COUNT = Y_BOT - Y_TOP + 1;
  const rowBaseCurve = new Float32Array(ROW_COUNT);
  const rowSerrate = new Float32Array(ROW_COUNT);
  const rowSpiral1 = new Float32Array(ROW_COUNT);
  const rowSpiral2 = new Float32Array(ROW_COUNT);
  const rowPySin = new Float32Array(ROW_COUNT);

  let t = 0;
  let domeLit = false;
  let sealFlashLit = false;
  let blendLit = false;
  let burstLit = false;
  let wave3Lit = false;

  // Continuous C^1 orbital angle & radius as pure functions of continuous time `time`
  function orbOrbitState(orb, time) {
    const dtOrbit = Math.max(0, time - T_ORBS0);
    const spiralU = clamp((time - T_SPIRAL0) / (T_FUSE - T_SPIRAL0));
    // Smoothly accelerating angular velocity from slow spin (1.45 rad/s) to tighter swirl (+5.2 * u^2)
    const angle = orb.a1 + dtOrbit * 1.45 + (spiralU * spiralU * spiralU) * 3.8;
    const shrinkU = ease.inOutCubic(spiralU);
    const rx = lerp(ORB_RX, 2.5, shrinkU);
    const ry = lerp(ORB_RY, 1.5, shrinkU);
    const cy = lerp(ORB_CY, GND_Y, ease.inQuad(spiralU));
    const sway = Math.sin(time * 4.2 + orb.swayPh) * 3.5 * (1 - spiralU * 0.85);
    const tilt = Math.cos(angle) * -10 * (1 - shrinkU * 0.8);
    const tx = Math.cos(angle) * rx;
    const ty = cy + Math.sin(angle) * ry + tilt + sway;
    const z = Math.sin(angle);
    return { tx, ty, z, spiralU };
  }

  function orbPos(orb, time) {
    const sx = Math.cos(orb.a0) * (SEAL_RX * 0.88);
    const sy = SEAL_Y + Math.sin(orb.a0) * (SEAL_RX * SEAL_SY * 0.88);
    const st = orbOrbitState(orb, time);

    if (time < T_ORBS0 + orb.detachDelay) {
      return { x: sx, y: sy, back: Math.sin(orb.a0) < 0, spiralU: 0 };
    }

    const u = clamp((time - (T_ORBS0 + orb.detachDelay)) / 0.36);
    if (u < 1) {
      const k = ease.inOutCubic(u);
      const arc = Math.sin(u * Math.PI);
      return {
        x: lerp(sx, st.tx, k) + Math.cos(orb.a0) * 18 * arc,
        y: lerp(sy, st.ty, k) - 12 * arc,
        back: st.z < 0,
        spiralU: 0,
      };
    }

    return { x: st.tx, y: st.ty, back: st.z < 0, spiralU: st.spiralU };
  }

  function drawOrbWithWake(p, orb, time, r, pulse, blendGain, wantBack) {
    const pos = orbPos(orb, time);
    if (pos.back !== wantBack) return;

    // Continuous-time tapered comet wake from trailing sample positions
    const trailSteps = 6;
    const stepDt = 0.022;
    let lx = pos.x;
    let ly = pos.y;
    let gx = pos.x;
    let gy = pos.y;
    for (let s = 1; s <= trailSteps; s++) {
      const tt = Math.max(T_ORBS0, time - s * stepDt);
      const prev = orbPos(orb, tt);
      const frac = 1 - s / (trailSteps + 1);
      const w = Math.max(0.8, r * 0.88 * frac);
      if (s % 2 === 0) {
        p.glowLine(gx, gy, prev.x, prev.y, w + 4.5, AMETHYST, 0.32 * frac * blendGain);
        gx = prev.x;
        gy = prev.y;
      }
      p.beam(lx, ly, prev.x, prev.y, w, s <= 2 ? PEARL_LAV : SILVER_LAV);
      if (s <= 3) p.beam(lx, ly, prev.x, prev.y, Math.max(0.7, w * 0.45), WHITE);
      lx = prev.x;
      ly = prev.y;
    }

    drawArcaneOrb(p, pos.x, pos.y, r, pulse, blendGain);
  }

  return {
    update(dt) {
      t += dt;
      const rem = Math.max(0, T_END_VIS - t);

      if (!domeLit && t >= T_DOME0) {
        domeLit = true;
        lights.add(0, SEAL_Y, 108, AMETHYST, 0.80, 0.42);
        lights.add(0, SEAL_Y, 62, CHAMPAGNE, 0.94, 0.18);
      }

      if (!sealFlashLit && t >= T_SEAL_COLLAPSE1 - 0.04) {
        sealFlashLit = true;
        lights.add(0, SEAL_Y, 96, PEARL_LAV, 0.95, 0.24);
      }

      if (!blendLit && t >= T_BLEND0) {
        blendLit = true;
        lights.add(GND_X, GND_Y, 128, PALE_LAV, 1.0, 0.28);
        lights.add(GND_X, GND_Y, 82, WHITE, 1.0, 0.22);
      }

      if (!burstLit && t >= T_BURST0) {
        burstLit = true;
        lights.add(GND_X, -90, 162, PALE_LAV, 1.0, 0.98);
        lights.add(GND_X, GND_Y, 146, WHITE, 1.0, 0.65);
      }

      if (!wave3Lit && t >= 2.96) {
        wave3Lit = true;
        lights.add(GND_X, -96, 166, WHITE, 1.0, 0.48);
      }

      // Orb trailing stardust motes during spin & inward spiral (0.90s..2.36s)
      if (t >= T_ORBS0 && t < T_FUSE) {
        for (const orb of orbs) {
          orb.trailAcc += dt;
          if (orb.trailAcc >= 0.045 && rem > 0.12) {
            orb.trailAcc -= 0.045;
            const pos = orbPos(orb, t);
            ps.spawn(
              P.STAR,
              clamp(pos.x + R.range(-2.5, 2.5), -108, 108),
              clamp(pos.y + R.range(-2.5, 2.5), -194, 48),
              R.range(-10, 10), R.range(-14, 6),
              Math.min(R.range(0.22, 0.38), rem),
              R.chance(0.55) ? WHITE : PALE_LAV,
              R.range(0.85, 1.35),
              pos.back ? "back" : "front"
            );
          }
        }
      }

      // Blending / fusion suction sparks (2.05s..2.42s)
      if (t >= 2.05 && t < T_BURST0 && R.chance(60 * dt) && rem > 0.1) {
        const a = R.range(0, TAU);
        const d = R.range(36, 86);
        ps.spawn(
          P.SPARK,
          clamp(GND_X + Math.cos(a) * d, -108, 108),
          clamp(GND_Y + Math.sin(a) * d * 0.52, -194, 48),
          -Math.cos(a) * R.range(130, 210),
          -Math.sin(a) * R.range(78, 140),
          Math.min(0.22, T_BURST0 - t + 0.02),
          R.chance(0.55) ? WHITE : PEARL_LAV
        );
      }

      // Pillar rising star-ash & graceful aftermath drifting embers (2.44s..3.94s)
      if (t >= T_BURST0 + 0.02 && t < 3.94 && R.chance((t < T_AFTERMATH0 ? 48 : 34) * dt) && rem > 0.14) {
        const x = R.range(-78, 78);
        const y = t < T_AFTERMATH0 ? R.range(-145, 8) : R.range(-160, 12);
        ps.spawn(
          R.chance(0.5) ? P.STAR : P.MOTE,
          clamp(x, -106, 106),
          clamp(y, -192, 46),
          R.range(-22, 22),
          -R.range(24, 72),
          Math.min(R.range(0.35, 0.72), rem),
          R.chance(0.4) ? WHITE : R.chance(0.5) ? PEARL_LAV : SILVER_LAV,
          R.range(0.9, 1.9),
          R.chance(0.45) ? "back" : "front"
        );
      }

      ps.update(dt);
      lights.update(dt);
      for (const q of ps.list) {
        q.x = clamp(q.x, -108, 108);
        q.y = clamp(q.y, -194, 48);
        if (q.delay > rem) q.life = 0;
        else if (q.life > rem) q.life = rem;
      }
    },

    drawBack(painter) {
      const p = battleMargin(painter);
      if (t >= T_END_VIS) return;

      // Beat 1 & 2: Skyward Solid Etched Celestial Seal (cy = -150, rx = 84)
      if (t >= 0.02 && t < T_SEAL_COLLAPSE1) {
        const open = ease.outBack(seg(t, 0.02, 0.30), 1.08);
        const close = 1 - ease.inQuad(seg(t, T_SEAL_COLLAPSE0, T_SEAL_COLLAPSE1));
        const rx = SEAL_RX * open * close;
        const intensity = clamp(open * close * 1.1);
        drawAncientSeal(p, 0, SEAL_Y, rx, SEAL_SY, t * 0.55, intensity);
      }

      // Beat 1: Expanding Sphere Dome (back hemisphere)
      if (t >= T_DOME0 && t < T_DOME1) {
        const u = (t - T_DOME0) / (T_DOME1 - T_DOME0);
        const Rcur = 14 + 92 * ease.outCubic(u);
        const cy = lerp(SEAL_Y, -90, ease.outCubic(u));
        drawEnergyDome(p, 0, cy, Rcur, u, true);
      }

      // Beat 2 & 3: Back-layer Spinning -> Spiraling -> Blending Orbs
      if (t >= T_ORBS0 && t < T_FUSE + 0.04) {
        const pop = ease.outBack(seg(t, T_ORBS0, T_ORBS0 + 0.14), 1.15);
        const blendU = smooth(T_BLEND0, T_FUSE + 0.04, t);
        const rCur = lerp(5.4, 6.8, smooth(1.85, T_BLEND0, t)) * pop * (1 - blendU * 0.45);
        const pulse = 1 + 0.20 * Math.sin(t * 14);
        const blendGain = 1 + blendU * 0.6;
        for (const orb of orbs) {
          drawOrbWithWake(p, orb, t, rCur, pulse, blendGain, true);
        }
      }

      // Beat 5: Back ground shockwave rings during Burst & Pillar
      if (t >= T_BURST0 && t < T_BURST0 + 0.72) {
        const k = (t - T_BURST0) / 0.72;
        band(p, GND_X, GND_Y + 2, 18 + 94 * ease.outCubic(k), 0.20, Math.max(1.4, 8.0 * (1 - k)), 1, SHOCK_PAL, (a) => Math.sin(a) < 0);
      }
      if (t >= 2.96 && t < 2.96 + 0.65) {
        const k = (t - 2.96) / 0.65;
        band(p, GND_X, GND_Y + 2, 20 + 96 * ease.outCubic(k), 0.20, Math.max(1.4, 7.5 * (1 - k)), 1, SHOCK_PAL, (a) => Math.sin(a) < 0);
      }

      ps.draw(p, "back");
    },

    draw(painter) {
      const p = battleMargin(painter);
      if (t >= T_END_VIS) return;

      // Beat 1: Initial Star Flash at Seal Center & Seal Collapse Glint
      if (t < 0.22) {
        const k = Math.sin((t / 0.22) * Math.PI);
        flare(p, 0, SEAL_Y, 44 * k, k, SEAL_PAL);
        sparkle(p, 0, SEAL_Y, 26 * k, WHITE, CHAMPAGNE, k);
      }
      if (t >= T_SEAL_COLLAPSE1 - 0.06 && t < T_SEAL_COLLAPSE1 + 0.16) {
        const k = Math.sin(((t - (T_SEAL_COLLAPSE1 - 0.06)) / 0.22) * Math.PI);
        flare(p, 0, SEAL_Y, 48 * k, k, SEAL_PAL);
        sparkle(p, 0, SEAL_Y, 28 * k, WHITE, PEARL_LAV, k);
      }

      // Beat 1: Expanding Sphere Dome (front hemisphere)
      if (t >= T_DOME0 && t < T_DOME1) {
        const u = (t - T_DOME0) / (T_DOME1 - T_DOME0);
        const Rcur = 14 + 92 * ease.outCubic(u);
        const cy = lerp(SEAL_Y, -90, ease.outCubic(u));
        drawEnergyDome(p, 0, cy, Rcur, u, false);
      }

      // Beat 2 & 3: Front-layer Spinning -> Spiraling -> Blending Orbs
      if (t >= T_ORBS0 && t < T_FUSE + 0.04) {
        const pop = ease.outBack(seg(t, T_ORBS0, T_ORBS0 + 0.14), 1.15);
        const blendU = smooth(T_BLEND0, T_FUSE + 0.04, t);
        const rCur = lerp(5.6, 7.0, smooth(1.85, T_BLEND0, t)) * pop * (1 - blendU * 0.45);
        const pulse = 1 + 0.20 * Math.sin(t * 14);
        const blendGain = 1 + blendU * 0.6;
        for (const orb of orbs) {
          drawOrbWithWake(p, orb, t, rCur, pulse, blendGain, false);
        }
      }

      // Beat 4: Blending / Fusion Ground Half-Dome (2.18s..2.42s)
      if (t >= T_BLEND0 && t < T_BURST0) {
        const u = (t - T_BLEND0) / (T_BURST0 - T_BLEND0);
        const grow = ease.outBack(clamp(u / 0.45), 1.15);
        const compress = 1 - 0.22 * smooth(0.55, 1.0, u);
        const Rcur = 36 * grow * compress;
        drawGroundHalfDome(p, GND_X, DOME_GND_Y, Rcur, u, t);
      }

      // Beat 5a: Burst Ignition -> Razor Beam (2.42s..2.56s) -> Colossal Fluted Pillar (2.56s..3.40s)
      if (t >= T_BURST0 && t < T_AFTERMATH0) {
        const age = t - T_BURST0;
        const dur = T_AFTERMATH0 - T_BURST0;
        const u = age / dur;
        const collapse = 1 - smooth(0.76, 1.0, u);
        const zenithBoost = t >= 2.94 && t < 3.18 ? Math.sin(seg(t, 2.94, 3.18) * Math.PI) * 13 : 0;

        let hwBase;
        if (t < T_PILLAR_WIDE0) {
          hwBase = lerp(16, 26, (t - T_BURST0) / (T_PILLAR_WIDE0 - T_BURST0));
        } else if (t < 2.76) {
          hwBase = lerp(26, 76, ease.inOutCubic((t - T_PILLAR_WIDE0) / (2.76 - T_PILLAR_WIDE0)));
        } else {
          hwBase = 76 + zenithBoost;
        }
        const hwMax = hwBase * collapse;

        if (hwMax >= 2) {
          p.glowLine(GND_X, DOME_GND_Y, GND_X, -196, hwMax * 2.1 + 20, AMETHYST, 0.48 * collapse);
          p.glowLine(GND_X, DOME_GND_Y, GND_X, -196, hwMax * 1.2 + 10, PEARL_LAV, 0.46 * collapse);

          const isNarrow = t < T_PILLAR_WIDE0;
          for (let py = Y_TOP; py <= Y_BOT; py++) {
            const idx = py - Y_TOP;
            rowBaseCurve[idx] = py > DOME_GND_Y - 12
              ? Math.sqrt(Math.max(0, 1 - Math.pow((py - (DOME_GND_Y - 12)) / 20, 2)))
              : 1;
            const ser = isNarrow
              ? Math.sin(py * 0.24 + t * 38) * 1.4
              : Math.sin(py * 0.24 + t * 38) * 3.8 + Math.sin(py * 0.61 + t * 54) * 2.2;
            rowSerrate[idx] = (hwMax + ser * collapse) * rowBaseCurve[idx];
            rowPySin[idx] = Math.sin(py * 0.08 + t * 26) * 1.7;
            rowSpiral1[idx] = Math.sin(py * 0.044 + t * 22) * rowSerrate[idx] * 0.64;
            rowSpiral2[idx] = Math.sin(py * 0.044 + t * 22 + 1.8) * rowSerrate[idx] * 0.56;
          }

          p.shade(-hwMax - 8, Y_TOP, hwMax + 8, Y_BOT, (px, py, out) => {
            if (py < Y_TOP || py > Y_BOT) return;
            const idx = py - Y_TOP;
            const localHw = rowSerrate[idx];
            const ax = Math.abs(px - GND_X);
            if (ax > localHw) return;

            const q = ax / Math.max(1, localHw);
            const flute = 0.5 + 0.5 * Math.sin(px * 0.52 + rowPySin[idx]);
            const onSpiral = Math.abs(px - rowSpiral1[idx]) < 4.2 || Math.abs(px + rowSpiral2[idx]) < 3.2;

            out.a = 1;
            if (q < 0.42 || onSpiral) {
              out.c = q < 0.26 ? WHITE : CHAMPAGNE;
            } else if (q < 0.68) {
              out.c = flute > 0.5 ? WHITE : PEARL_LAV;
            } else if (q < 0.85) {
              out.c = flute > 0.48 ? PALE_LAV : SILVER_LAV;
            } else if (q < 0.94) {
              out.c = AMETHYST;
            } else {
              out.c = AMETHYST_DEEP;
            }
          });
        }

        // Fierce 24-ray starburst crown exploding from floor base (2.42s..2.62s)
        if (age < 0.20) {
          const starK = age < 0.035 ? ease.outExpo(age / 0.035) : 1 - smooth(0.05, 0.20, age);
          drawBaseStarburst(p, GND_X, DOME_GND_Y, starK, t);
        }

        // Horizontal needle-sharp ground speed spikes
        for (const sp of groundSpikes) {
          const sa = t - sp.t0;
          if (sa < 0 || sa > sp.dur) continue;
          const su = sa / sp.dur;
          const x1 = clamp(GND_X + sp.dir * sp.len * ease.outExpo(clamp(su / 0.42)), -110, 110);
          const x0 = clamp(GND_X + sp.dir * sp.len * ease.inQuad(clamp((su - 0.2) / 0.8)) * 0.55, -110, 110);
          const w = sp.w * (1 - su);
          if (w >= 0.7) {
            p.glowLine(x0, sp.y, x1, sp.y, w + 7, AMETHYST, 0.45 * (1 - su));
            p.beam(x0, sp.y, x1, sp.y, w, PALE_LAV);
            p.beam(x0, sp.y, x1, sp.y, w * 0.52, WHITE);
          }
        }
      }

      // Beat 5: Front ground shockwaves
      if (t >= T_BURST0 && t < T_BURST0 + 0.72) {
        const k = (t - T_BURST0) / 0.72;
        band(p, GND_X, GND_Y + 2, 18 + 94 * ease.outCubic(k), 0.20, Math.max(1.5, 8.5 * (1 - k)), 1, SHOCK_PAL, (a) => Math.sin(a) >= 0);
      }
      if (t >= 2.96 && t < 2.96 + 0.65) {
        const k = (t - 2.96) / 0.65;
        band(p, GND_X, GND_Y + 2, 20 + 96 * ease.outCubic(k), 0.20, Math.max(1.5, 8.0 * (1 - k)), 1, SHOCK_PAL, (a) => Math.sin(a) >= 0);
      }

      // Beat 5b: Graceful Aftermath — curling fading wisps & twinkling rune sparks
      if (t >= T_AFTERMATH0 && t < T_END_VIS) {
        const u = (t - T_AFTERMATH0) / (T_END_VIS - T_AFTERMATH0);
        const fade = 1 - smooth(0.10, 1.0, u);
        if (fade > 0.04) {
          p.glow(GND_X, -76, 62 * fade, AMETHYST, 0.24 * fade);
          for (const wi of wisps) {
            const wu = clamp((t - (T_AFTERMATH0 + wi.tOff)) / 0.58);
            if (wu <= 0 || wu >= 1) continue;
            const wFade = Math.sin(wu * Math.PI);
            const wCur = wi.w * wFade;
            if (wCur < 0.65) continue;
            const baseX = wi.x + Math.sin(wu * 3.5 + wi.ph) * 8;
            const baseY = wi.y0 - wu * wi.rise;
            let lx = baseX, ly = baseY;
            for (let s = 1; s <= 7; s++) {
              const fu = s / 7;
              const ny = baseY - fu * wi.len * wFade;
              const nx = baseX + Math.sin(fu * Math.PI * 1.4 + wi.ph + t * 5) * wi.curl * (0.4 + fu * 0.6);
              if (ny < -194) break;
              const sw = wCur * (1 - fu * 0.78);
              if (sw >= 0.6) p.beam(lx, ly, nx, ny, sw, s % 2 ? PALE_LAV : SILVER_LAV);
              if (sw > 1.1) p.beam(lx, ly, nx, ny, sw * 0.45, WHITE);
              lx = nx; ly = ny;
            }
          }
        }
      }

      for (const gl of afterGlints) {
        const age = t - gl.t0;
        if (age >= 0 && age < gl.dur && t < T_END_VIS - 0.04) {
          const k = Math.sin((age / gl.dur) * Math.PI);
          if (k > 0.16) sparkle(p, gl.x, gl.y, gl.r * k, WHITE, PALE_LAV, k);
        }
      }

      ps.draw(p, "front");
      lights.draw(p);
    },
  };
}

    return { meta, create };
  })();

  const ANCIENT_HIT_MODS = (() => {


// Authentic Octopath Traveler 0 Ancient Magic Palette
const ANCIENT_PAL = [
  "#231347", "#522E9E", "#7B52D1", "#B69EEB",
  "#DCD0FA", "#F4EEFF", "#FFF9EE", "#FFFFFF",
];

const STAR_KEYS = [
  [0.00, 1.08, 1.00, [5, 7, 7, 7]],
  [0.03, 1.34, 0.94, [3, 5, 6, 7]],
  [0.08, 1.10, 0.68, [2, 4, 5, 6]],
  [0.14, 1.20, 0.34, [1, 3, 4, 5]],
  [0.20],
];

// Thick-to-thin tapered shattering crescent arcs (out.a = 1, zero thin wireframe rings)
function drawTaperedCrescents(p, cx, cy, r, maxW, segs, progress, colCore, colMid, colRim) {
  if (r < 3 || maxW < 1.1 || progress >= 0.98) return;
  const pad = Math.ceil(r + maxW + 3);
  p.shade(cx - pad, cy - pad, cx + pad, cy + pad, (px, py, out) => {
    const dx = px - cx;
    const dy = py - cy;
    const d = Math.hypot(dx, dy);
    if (Math.abs(d - r) > maxW * 0.75 + 1) return;
    const ang = ((Math.atan2(dy, dx) % TAU) + TAU) % TAU;

    for (const seg of segs) {
      let da = ang - seg.a;
      if (da > Math.PI) da -= TAU;
      if (da < -Math.PI) da += TAU;
      const halfSpan = seg.span * (1 - progress * 0.55) * 0.5;
      if (halfSpan <= 0.04) continue;
      if (Math.abs(da) > halfSpan) continue;
      const u = Math.abs(da) / halfSpan; // 0 at center, 1 at tip
      const taper = Math.pow(1 - u * u, 0.85);
      const localHalfW = (maxW * 0.5) * seg.wMul * taper;
      const rLocal = r + seg.dr * progress * 8;
      const dist = Math.abs(d - rLocal);
      if (dist > localHalfW + 0.8) continue;
      out.a = 1;
      if (dist > localHalfW) {
        out.c = colRim;
      } else {
        const q = dist / Math.max(0.3, localHalfW);
        out.c = q < 0.42 && taper > 0.35 ? WHITE : q < 0.72 ? colCore : colMid;
      }
      return;
    }
  });
  p.glowRing(cx, cy, r, Math.max(4, maxW * 1.4), colMid, 0.46 * (1 - progress));
}

// Tapered luminous arcane lance / anamorphic flare (out.a = 1, zero rigid rectangular sticks)
function drawArcaneLance(p, x0, y0, x1, y1, maxW, u, pal) {
  if (u <= 0 || u >= 1) return;
  const reach = ease.outExpo(clamp(u / 0.20));
  const close = smooth(0.24, 1.0, u);
  const w = maxW * (1 - close);
  if (w < 0.65) return;
  const dx = x1 - x0, dy = y1 - y0;
  const L = Math.hypot(dx, dy) || 1;
  const ux = dx / L, uy = dy / L;
  const nx = -uy, ny = ux;
  const curL = L * reach;
  const ex = x0 + ux * curL, ey = y0 + uy * curL;
  const pad = w + 3;
  p.shade(
    Math.min(x0, ex) - pad, Math.min(y0, ey) - pad,
    Math.max(x0, ex) + pad, Math.max(y0, ey) + pad,
    (px, py, out) => {
      const rx = px - x0, ry = py - y0;
      const along = rx * ux + ry * uy;
      if (along < 0 || along > curL) return;
      const f = along / Math.max(1, curL);
      const env = Math.pow(Math.sin(Math.pow(f, 0.85) * Math.PI), 1.15);
      const half = (w * 0.5) * env;
      const perp = Math.abs(rx * nx + ry * ny);
      if (perp > half + 0.85) return;
      out.a = 1;
      if (perp > half) { out.c = pal[2]; return; }
      const q = perp / Math.max(0.25, half);
      out.c = q < 0.46 ? WHITE : q < 0.78 ? pal[5] : pal[3];
    }
  );
  p.glowLine(x0, y0, ex, ey, Math.max(4, w * 1.6), pal[3], 0.54 * (1 - close));
}

// Tapered 4-way anamorphic cross-flare (smoothly tapered blades, zero thin sticks)
function drawTaperedCrossFlare(p, x, y, L, maxW, u, pal, rot = 0) {
  if (L < 4 || u <= 0 || u >= 1) return;
  const c = Math.cos(rot), s = Math.sin(rot);
  drawArcaneLance(p, x - c * L, y - s * L, x + c * L, y + s * L, maxW, u, pal);
  drawArcaneLance(p, x + s * L * 0.62, y - c * L * 0.62, x - s * L * 0.62, y + c * L * 0.62, maxW * 0.72, u, pal);
}

// Sweeping curved implosion ribbon (for variant 2 — zero straight sticks)
function drawCurvedImplosionRibbon(p, a0, rStart, rEnd, wMax, u, pal) {
  const steps = 10;
  const sweep = 1.15;
  let lx = 0, ly = 0;
  for (let i = 0; i <= steps; i++) {
    const f = i / steps;
    const r = lerp(rStart, rEnd, f);
    const a = a0 + f * sweep + u * 1.8;
    const nx = Math.cos(a) * r;
    const ny = Math.sin(a) * r;
    if (i > 0) {
      const taper = Math.sin(f * Math.PI) * (1 - u * 0.4);
      const w = Math.max(0.8, wMax * taper);
      p.glowLine(lx, ly, nx, ny, w + 5, pal[2], 0.48 * (1 - u));
      p.beam(lx, ly, nx, ny, w * 1.2, pal[4]);
      p.beam(lx, ly, nx, ny, Math.max(0.9, w * 0.6), WHITE);
    }
    lx = nx;
    ly = ny;
  }
}

function makeAncientHit(variant, metaOverrides = {}) {
  const duration = 0.533;
  const meta = {
    name: metaOverrides.name ?? `Ancient hit ${variant}`,
    desc: metaOverrides.desc ?? `Ancient Magic non-elemental arcane on-hit burst ${variant}.`,
    tags: ["skills", "hit", "arcane", "ancient", "impact", "one-shot"],
    size: [128, 128],
    origin: [64, 66],
    duration,
    loop: false,
    fps: 30,
    bg: "dark",
    options: { palette: ANCIENT_PAL, seed: 4200 + variant * 73 },
  };

  function create(o) {
    const C = fit(o.palette, 8);
    const R = new Rng(o.seed);
    const ps = new Particles({ rng: R, ground: () => 999, sparks: [WHITE, C[6], C[4], C[3]] });
    const lights = new Lights();

    const sp8 = spikes(R, 8, variant === 1 ? 0 : variant === 2 ? Math.PI / 4 : -Math.PI / 2, {
      len: [13, 18], w: [2.0, 3.0], fwd: 1.15, back: 0.5, jag: 0.5,
    });

    const crescentSegs = Array.from({ length: 5 }, (_, i) => ({
      a: ((i / 5) * TAU + R.range(-0.18, 0.18) + TAU) % TAU,
      span: R.range(0.75, 1.15),
      dr: R.range(-0.2, 0.4),
      wMul: R.range(0.85, 1.2),
    }));

    const crescentSegsInner = Array.from({ length: 4 }, (_, i) => ({
      a: ((i / 4) * TAU + 0.35 + R.range(-0.15, 0.15) + TAU) % TAU,
      span: R.range(0.80, 1.20),
      dr: R.range(-0.15, 0.3),
      wMul: R.range(0.80, 1.15),
    }));

    // Faceted crystalline triangle shards flying outward (replaces thin 1px sticks)
    const shards = Array.from({ length: variant === 2 ? 10 : 8 }, (_, i) => ({
      a: (i / (variant === 2 ? 10 : 8)) * TAU + R.range(-0.14, 0.14),
      r0: R.range(5, 11),
      r1: R.range(26, variant === 3 ? 42 : 35),
      w: R.range(2.2, 3.6),
      t0: R.range(0.05, 0.14),
      dur: R.range(0.24, 0.31),
      col: i % 3 === 0 ? WHITE : i % 3 === 1 ? C[5] : C[3],
    }));

    const glints = Array.from({ length: 7 }, (_, i) => ({
      x: R.range(-30, 30),
      y: R.range(-30, 30),
      t0: 0.12 + (i % 3) * 0.06 + R.range(0, 0.04),
      dur: R.range(0.16, 0.22),
      r: R.range(3.8, 6.4),
      col: i % 2 === 0 ? C[5] : C[4],
    }));

    let t = 0;
    let init = false;

    return {
      update(dt) {
        t += dt;
        const rem = Math.max(0, duration - 0.045 - t);

        if (!init) {
          init = true;
          lights.add(0, 0, variant === 3 ? 64 : 54, C[2], 0.88, 0.24);
          lights.add(0, 0, variant === 3 ? 38 : 30, WHITE, 1.0, 0.14);

          const count = variant === 3 ? 30 : 24;
          for (let i = 0; i < count; i++) {
            const a = (i / count) * TAU + R.range(-0.18, 0.18);
            const sp = R.range(48, variant === 3 ? 130 : 112);
            ps.spawn(
              P.SPARK, R.range(-4, 4), R.range(-4, 4),
              Math.cos(a) * sp, Math.sin(a) * sp,
              Math.min(R.range(0.24, 0.44), rem),
              i % 3 === 0 ? WHITE : i % 3 === 1 ? C[5] : C[3]
            );
          }
        }

        ps.update(dt);
        lights.update(dt);
        for (const q of ps.list) {
          if (q.delay > rem) q.life = 0;
          else if (q.life > rem) q.life = rem;
        }
      },

      draw(p) {
        const u = clamp(t / (duration - 0.045));
        if (u >= 0.99) return;

        // Blinding alabaster-white slam frame on frame 0-1
        if (t < 0.04) {
          p.circle(0, 0, variant === 3 ? 19 : 15, WHITE);
          p.glow(0, 0, variant === 3 ? 48 : 38, WHITE, 0.90);
        }

        // Overshoot impact star (frames 0-6)
        for (let i = 0; i < STAR_KEYS.length - 1; i++) {
          if (t >= STAR_KEYS[i][0] && t < STAR_KEYS[i + 1][0]) {
            const [, sc, th, cols] = STAR_KEYS[i];
            star(p, 0, 0, sp8, sc * (variant === 3 ? 1.12 : 0.98), th, cols.map((j) => C[j]), 1, variant === 3 ? 3.2 : 2.8);
            break;
          }
        }

        if (variant === 1) {
          // 1: Arcane Starburst — tapered 4-way anamorphic cross-flare + thick-to-thin shattering crescent arcs
          if (u > 0.03 && u < 0.68) {
            const ru = (u - 0.03) / 0.65;
            const r = 9 + 27 * ease.outCubic(ru);
            drawTaperedCrescents(p, 0, 0, r, 5.4 * (1 - ru * 0.65), crescentSegs, ru, C[5], C[3], C[2]);
          }
          if (t < 0.36) {
            drawTaperedCrossFlare(p, 0, 0, 40, 7.5, t / 0.36, C, 0);
            drawTaperedCrossFlare(p, 0, 0, 22, 4.8, t / 0.32, C, Math.PI / 4);
          }
        } else if (variant === 2) {
          // 2: Curved Arc Implosion — 4 sweeping curved ribbons spiraling inward into diamond core flash + tapered crescents
          if (t < 0.18) {
            const iu = t / 0.18;
            const rStart = lerp(38, 10, ease.inQuad(iu));
            const rEnd = lerp(14, 2, ease.inQuad(iu));
            for (let k = 0; k < 4; k++) {
              drawCurvedImplosionRibbon(p, k * (Math.PI / 2), rStart, rEnd, 3.8, iu, C);
            }
          }
          if (t >= 0.08 && t < 0.34) {
            const du = (t - 0.08) / 0.26;
            const dk = Math.sin(du * Math.PI);
            p.tri(0, -18 * dk, 12 * dk, 0, 0, 18 * dk, C[4], 1);
            p.tri(0, -18 * dk, -12 * dk, 0, 0, 18 * dk, WHITE, 1);
            flare(p, 0, 0, 36 * dk, dk, C);
          }
          if (u > 0.14 && u < 0.74) {
            const ru = (u - 0.14) / 0.60;
            const r = 8 + 25 * ease.outCubic(ru);
            drawTaperedCrescents(p, 0, 0, r, 4.8 * (1 - ru * 0.65), crescentSegs, ru, C[6], C[4], C[2]);
          }
        } else {
          // 3: Vertical Ancient Light Surge — blazing tapered vertical & horizontal lances + double tapered crescents
          drawArcaneLance(p, 0, -46, 0, 40, 13.5, clamp(t / 0.38), C);
          drawArcaneLance(p, -36, 6, 36, 6, 8.2, clamp((t - 0.02) / 0.30), C);
          if (u < 0.66) {
            const ru = u / 0.66;
            const r = 10 + 27 * ease.outCubic(ru);
            drawTaperedCrescents(p, 0, 0, r, 5.2 * (1 - ru * 0.65), crescentSegs, ru, C[6], C[3], C[2]);
            drawTaperedCrescents(p, 0, 0, r * 0.64, 3.8 * (1 - ru * 0.65), crescentSegsInner, ru, WHITE, C[4], C[2]);
          }
          if (t < 0.34) {
            const k = 1 - t / 0.34;
            flare(p, 0, -4, 36 * k, 0.80 * k, C);
          }
        }

        // Faceted crystalline triangle shards flying outward (zero 1px sticks)
        for (const sh of shards) {
          const age = t - sh.t0;
          if (age >= 0 && age < sh.dur && t < duration - 0.055) {
            const su = age / sh.dur;
            const rHead = lerp(sh.r0, sh.r1, ease.outCubic(su));
            const rTail = lerp(sh.r0, sh.r1 * 0.76, Math.pow(su, 1.45));
            if (rHead - rTail > 2.2) {
              const cx = Math.cos(sh.a), cy = Math.sin(sh.a);
              const nx = -cy, ny = cx;
              const hw = sh.w * 0.5 * (1 - su * 0.7);
              const rMid = lerp(rTail, rHead, 0.35);
              p.tri(
                cx * rHead, cy * rHead,
                cx * rMid + nx * hw, cy * rMid + ny * hw,
                cx * rMid - nx * hw, cy * rMid - ny * hw,
                sh.col, 1
              );
              p.tri(
                cx * rTail, cy * rTail,
                cx * rMid + nx * hw, cy * rMid + ny * hw,
                cx * rMid - nx * hw, cy * rMid - ny * hw,
                C[3], 1
              );
              p.glowLine(cx * rTail, cy * rTail, cx * rHead, cy * rHead, 3.5, sh.col, 0.45 * (1 - su));
            }
          }
        }

        // Twinkling 4-point arcane sparkle star-glints
        for (const gl of glints) {
          const age = t - gl.t0;
          if (age >= 0 && age < gl.dur && t < duration - 0.055) {
            const k = Math.sin((age / gl.dur) * Math.PI);
            if (k > 0.15) sparkle(p, gl.x, gl.y, gl.r * k, WHITE, gl.col, k);
          }
        }

        ps.draw(p);
        lights.draw(p);
      },

      lights: () => lights.list,
    };
  }

  return { meta, create };
}

    return [1, 2, 3].map((v) => makeAncientHit(v));
  })();

  return {
    createFrame,
    clearFrame,
    createFx,
    ANCIENT_MAGIC_MOD,
    ANCIENT_HIT_MODS,
  };
})();

export const LIVE_PIXELFX_META = {
  'ancient-magic-back': { w: 240, h: 270, pivot: [120, 206], durationMs: 4200, layer: 'back', baseName: 'ancient-magic' },
  'ancient-magic-front': { w: 240, h: 270, pivot: [120, 206], durationMs: 4200, layer: 'front', baseName: 'ancient-magic' },
  'hit-ancient-1': { w: 128, h: 128, pivot: [64, 66], durationMs: Math.round((16 / 30) * 1000), layer: 'front', baseName: 'hit-ancient-1' },
  'hit-ancient-2': { w: 128, h: 128, pivot: [64, 66], durationMs: Math.round((16 / 30) * 1000), layer: 'front', baseName: 'hit-ancient-2' },
  'hit-ancient-3': { w: 128, h: 128, pivot: [64, 66], durationMs: Math.round((16 / 30) * 1000), layer: 'front', baseName: 'hit-ancient-3' },
};

export function isLivePixelfx(name) {
  return Object.hasOwn(LIVE_PIXELFX_META, name);
}

const MOD_BY_BASE = {
  'ancient-magic': PIXELFX.ANCIENT_MAGIC_MOD,
  'hit-ancient-1': PIXELFX.ANCIENT_HIT_MODS[0],
  'hit-ancient-2': PIXELFX.ANCIENT_HIT_MODS[1],
  'hit-ancient-3': PIXELFX.ANCIENT_HIT_MODS[2],
};

const simCache = new Map();
const surfaceCache = new Map();
const MAX_SIM_CACHE = 24;
const MAX_SURFACE_CACHE = 28;

function compositeFrameFast(f, dstU32) {
  dstU32.fill(0);
  const C = f.color;
  const L = f.light;
  const n = f.w * f.h;
  for (let i = 0; i < n; i++) {
    const c = C[i];
    const l = L[i] & 0xffffff;
    if ((c | l) === 0) continue;
    let r = c & 255;
    let g = (c >>> 8) & 255;
    let b = (c >>> 16) & 255;
    let a = c >>> 24;
    if (l) {
      const lr = l & 255;
      const lg = (l >>> 8) & 255;
      const lb = (l >>> 16) & 255;
      if (a < 255) {
        const pa = a / 255;
        const pr = r * pa + lr;
        const pg = g * pa + lg;
        const pb = b * pa + lb;
        const na = Math.min(1, Math.max(pa, Math.max(lr, lg, lb) / 255));
        if (na > 0) {
          r = Math.min(255, (pr / na) | 0);
          g = Math.min(255, (pg / na) | 0);
          b = Math.min(255, (pb / na) | 0);
          a = (na * 255) | 0;
        }
      } else {
        r = Math.min(255, r + lr);
        g = Math.min(255, g + lg);
        b = Math.min(255, b + lb);
      }
    }
    dstU32[i] = ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
  }
}

function getOrAdvanceSim(baseName, pivot, seed, targetT) {
  const key = baseName + ':' + seed;
  let entry = simCache.get(key);
  if (!entry || targetT < entry.t - 1e-5) {
    if (!entry && simCache.size >= MAX_SIM_CACHE) {
      const oldest = simCache.keys().next().value;
      simCache.delete(oldest);
    }
    const mod = MOD_BY_BASE[baseName];
    const defaultSeed = mod.meta?.options?.seed ?? 1;
    const fxSeed = seed === 1 ? defaultSeed : (defaultSeed + seed * 131);
    entry = {
      fx: PIXELFX.createFx(mod, { x: pivot[0], y: pivot[1], seed: fxSeed }),
      t: 0,
    };
    simCache.set(key, entry);
  }
  const delta = targetT - entry.t;
  if (delta > 0) {
    if (delta <= 0.05) {
      entry.fx.update(delta);
    } else {
      const steps = Math.ceil(delta * 120);
      const stepDt = delta / steps;
      for (let i = 0; i < steps; i++) entry.fx.update(stepDt);
    }
    entry.t = targetT;
  }
  return entry.fx;
}

function getSurface(name, seed, w, h) {
  const key = name + ':' + seed;
  let surf = surfaceCache.get(key);
  if (!surf) {
    if (surfaceCache.size >= MAX_SURFACE_CACHE) {
      const oldest = surfaceCache.keys().next().value;
      surfaceCache.delete(oldest);
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(w, h);
    const u32 = new Uint32Array(img.data.buffer);
    const frame = PIXELFX.createFrame(w, h);
    surf = { canvas, ctx, img, u32, frame, renderedT: -1 };
    surfaceCache.set(key, surf);
  }
  return surf;
}

export function renderLivePixelfxCanvas(name, elapsedSec, seed = 1) {
  const meta = LIVE_PIXELFX_META[name];
  if (!meta) return null;
  const targetT = Math.max(0, Math.min(meta.durationMs / 1000, elapsedSec));
  const fx = getOrAdvanceSim(meta.baseName, meta.pivot, seed, targetT);
  const surf = getSurface(name, seed, meta.w, meta.h);
  if (surf.renderedT !== targetT) {
    PIXELFX.clearFrame(surf.frame);
    if (meta.baseName === 'ancient-magic') {
      fx.draw(surf.frame, meta.layer);
    } else {
      fx.draw(surf.frame);
    }
    compositeFrameFast(surf.frame, surf.u32);
    surf.ctx.putImageData(surf.img, 0, 0);
    surf.renderedT = targetT;
  }
  return { canvas: surf.canvas, pivot: meta.pivot, w: meta.w, h: meta.h };
}
