/**
 * Chronicle Keeper — 10 Distinct 240fps Monster Ambient Particle & Bloom Styles
 * Pure, deterministic continuous-time renderer using only rect() and pushGlow().
 */

export const MOB_EMBER_STYLES = [
  {
    id: 'ember',
    label: 'Rising Embers',
    subtitle: 'Pyre Gargoyle · buoyant sparks',
    vibe: 'Forge fire sparks swaying upward & cooling gold to orange',
  },
  {
    id: 'spore',
    label: 'Drifting Spores',
    subtitle: 'Mire Toadstool · swelling puffs',
    vibe: 'Lazy figure-8 air currents swelling 1px → 2x2 → 1px',
  },
  {
    id: 'orbit',
    label: 'Orbiting Motes',
    subtitle: 'Runic Orrery · 3D tilted rings',
    vibe: '3 glowing orbs on tilted elliptical orbits with 2-dot tails',
  },
  {
    id: 'crystal',
    label: 'Crystal Glints',
    subtitle: 'Crystal Mite · static facet crosses',
    vibe: 'Zero-drift 4-point diamond sparkles twinkling on gem facets',
  },
  {
    id: 'wisp',
    label: 'Spectral Wisps',
    subtitle: 'Ashen Wraith · S-curve tails',
    vibe: 'Eerie curling 2px heads with 4 lagging curved tail pixels',
  },
  {
    id: 'crackle',
    label: 'Arcing Sparks',
    subtitle: 'Gloom Mimic · jagged micro-bolts',
    vibe: 'High-frequency jittering 3–4 segment pixel arcs & ticks',
  },
  {
    id: 'drip',
    label: 'Dripping Venom',
    subtitle: 'Fen Stalker · gravity splash',
    vibe: 'Swelling drops detaching under gravity & splashing below',
  },
  {
    id: 'vortex',
    label: 'Abyssal Vortex',
    subtitle: 'Deep Gargoyle · inward spiral',
    vibe: 'Outer motes spiraling inward and accelerating into the core',
  },
  {
    id: 'firefly',
    label: 'Wandering Fireflies',
    subtitle: 'Lantern Firefly · blinking glow',
    vibe: 'Warm darting golden fireflies blinking with micro-halos',
  },
  {
    id: 'flame_lick',
    label: 'Flame Tongues',
    subtitle: 'Cinder Hound · roaring lick',
    vibe: 'Tight layered flame tongues with dancing split tips & sparks',
  },
];

const VALID_EMBER_STYLE_IDS = new Set(MOB_EMBER_STYLES.map((s) => s.id));

/**
 * Resolve the ambient particle style id for a monster rig config.
 * Defaults to 'ember' if missing or unknown.
 * @param {object} [cfg]
 * @returns {string}
 */
export function getMobEmberStyle(cfg) {
  const id = cfg?.emberStyle;
  return typeof id === 'string' && VALID_EMBER_STYLE_IDS.has(id) ? id : 'ember';
}

function fract(x) {
  return x - Math.floor(x);
}

function hash1(n) {
  return fract(Math.sin(n * 127.1 + 311.7) * 43758.5453123);
}

/**
 * Render one anchor's 240fps ambient particle & bloom style.
 * @param {object} opts
 * @param {string} [opts.style='ember'] - One of MOB_EMBER_STYLES[].id
 * @param {number} opts.wx - Anchor world X (pixel space)
 * @param {number} opts.wy - Anchor world Y (pixel space)
 * @param {number} opts.now - Continuous time in seconds
 * @param {number} [opts.ei=0] - Anchor index
 * @param {number} [opts.countScale=1] - Multiplier for particle count
 * @param {boolean} [opts.boss=false]
 * @param {boolean} [opts.enraged=false]
 * @param {boolean} [opts.charging=false]
 * @param {string} [opts.cMain='#ff7a2b']
 * @param {string} [opts.cBright='#ffe082']
 * @param {number[]} [opts.emberRgb=[255,122,43]]
 * @param {Function} opts.rect - (x, y, w, h, color, alpha?) => void
 * @param {Function} [opts.pushGlow] - ({ x, y, radius, rgb, alpha }) => void
 */
export function paintMobAmbientFx({
  style = 'ember',
  wx,
  wy,
  now,
  ei = 0,
  countScale = 1,
  boss = false,
  enraged = false,
  charging = false,
  cMain = '#ff7a2b',
  cBright = '#ffe082',
  emberRgb = [255, 122, 43],
  rect,
  pushGlow,
}) {
  const intense = enraged || charging;
  const baseAlpha = enraged ? 0.22 : charging ? 0.18 : 0.12;
  const baseRadius = (boss ? 15 : 10) * (intense ? 1.32 : 1.0);
  const t = now;

  switch (style) {
    case 'ember': {
      const flicker = 0.84 + 0.16 * Math.sin(t * 7.5 + ei * 1.9) * (0.9 + 0.1 * Math.cos(t * 13.1));
      pushGlow?.({
        x: wx,
        y: wy - 3,
        radius: baseRadius * 1.12,
        rgb: emberRgb,
        alpha: baseAlpha * 1.1 * flicker,
      });
      const n = Math.max(3, Math.round((intense ? 8 : 4) * countScale));
      const speed = intense ? 1.38 : 1.0;
      const maxH = intense ? 22 : 16;
      for (let k = 0; k < n; k++) {
        const seed = ei * 17.3 + k * 5.71;
        const life = fract((t * 0.95 * speed + hash1(seed)) % 1);
        const sway = Math.sin(life * 7.2 + seed) * (3.0 + hash1(seed + 1) * 2.0);
        const px = Math.round(wx + sway);
        const py = Math.round(wy - life * maxH);
        const isHot = life < 0.40;
        const h = life < 0.34 ? 2 : 1;
        const alpha = life > 0.78 ? 1 - (life - 0.78) / 0.22 : 1;
        rect(px, py, 1, h, isHot ? cBright : cMain, alpha);
        if (life < 0.18 && intense) rect(px, py, 1, 1, '#ffffff', 0.85);
      }
      break;
    }

    case 'spore': {
      const breath = 0.72 + 0.28 * Math.sin(t * 2.1 + ei * 1.3);
      pushGlow?.({
        x: wx,
        y: wy - 2,
        radius: baseRadius * 1.18,
        rgb: emberRgb,
        alpha: baseAlpha * 0.95 * breath,
      });
      const n = Math.max(2, Math.round((intense ? 7 : 4) * countScale));
      const maxR = intense ? 17 : 12.5;
      const speed = intense ? 0.52 : 0.34;
      for (let k = 0; k < n; k++) {
        const seed = ei * 23.1 + k * 7.13;
        const u = fract(t * speed + hash1(seed));
        const ang = -Math.PI * 0.94 + hash1(seed + 2) * Math.PI * 0.88;
        const dist = 1.5 + u * maxR;
        const fig8x = Math.sin(t * 1.6 + seed) * 2.6;
        const fig8y = Math.cos(t * 2.3 + seed * 1.4) * 1.6;
        const px = Math.round(wx + Math.cos(ang) * dist + fig8x);
        const py = Math.round(wy + Math.sin(ang) * dist + fig8y);
        const swell = u >= 0.22 && u <= 0.68;
        const size = swell ? 2 : 1;
        const col = u < 0.45 ? cBright : cMain;
        const alpha = u < 0.15 ? u / 0.15 : u > 0.72 ? (1 - u) / 0.28 : 0.92;
        rect(px - (size > 1 ? 1 : 0), py - (size > 1 ? 1 : 0), size, size, col, alpha);
      }
      break;
    }

    case 'orbit': {
      const harmonic = 0.88 + 0.12 * Math.sin(t * 4.0 + ei * 1.7);
      pushGlow?.({
        x: wx,
        y: wy,
        radius: baseRadius * 1.05,
        rgb: emberRgb,
        alpha: baseAlpha * harmonic,
      });
      const orbCount = Math.max(3, Math.round((intense ? 5 : 3) * countScale));
      const speed = intense ? 3.8 : 2.35;
      const tilts = [-0.42, 0.36, 0.88, -0.78, 0.12];
      for (let k = 0; k < orbCount; k++) {
        const tilt = tilts[k % tilts.length];
        const cosT = Math.cos(tilt);
        const sinT = Math.sin(tilt);
        const rx = (intense ? 14 : 11) + (k % 3) * 1.8;
        const ry = (intense ? 5.5 : 4.2) + (k % 2) * 1.0;
        const phase = ei * 1.9 + (k * Math.PI * 2) / orbCount;
        const dir = k % 2 === 0 ? 1 : -1;
        const theta = t * speed * dir + phase;

        for (let tail = 2; tail >= 1; tail--) {
          const th = theta - dir * tail * 0.26;
          const ox = Math.cos(th) * rx;
          const oy = Math.sin(th) * ry;
          const tx = Math.round(wx + ox * cosT - oy * sinT);
          const ty = Math.round(wy + ox * sinT + oy * cosT);
          rect(tx, ty, 1, 1, cMain, tail === 2 ? 0.42 : 0.72);
        }

        const ox = Math.cos(theta) * rx;
        const oy = Math.sin(theta) * ry;
        const px = Math.round(wx + ox * cosT - oy * sinT);
        const py = Math.round(wy + ox * sinT + oy * cosT);
        const front = Math.sin(theta) > 0;
        if (front) {
          rect(px - 1, py - 1, 2, 2, cBright, 1);
          pushGlow?.({
            x: px,
            y: py,
            radius: intense ? 6.5 : 4.5,
            rgb: emberRgb,
            alpha: intense ? 0.14 : 0.09,
          });
        } else {
          rect(px, py, 1, 1, cMain, 0.85);
        }
      }
      break;
    }

    case 'crystal': {
      const shimmer = 0.76 + 0.24 * Math.pow(Math.max(0, Math.sin(t * 6.3 + ei * 2.7)), 3);
      pushGlow?.({
        x: wx,
        y: wy,
        radius: baseRadius * 1.12,
        rgb: emberRgb,
        alpha: baseAlpha * shimmer,
      });
      const n = Math.max(4, Math.round((intense ? 10 : 6) * countScale));
      const spread = intense ? 14 : 11;
      const rate = intense ? 1.8 : 1.2;
      for (let k = 0; k < n; k++) {
        const seed = ei * 31.7 + k * 11.3;
        const cycle = t * rate + hash1(seed) * 3.0;
        const slot = Math.floor(cycle);
        const u = fract(cycle);
        const ox = Math.round((hash1(seed + slot * 3.1) * 2 - 1) * spread);
        const oy = Math.round((hash1(seed + slot * 5.7) * 2 - 1) * (spread * 0.82));
        const px = Math.round(wx + ox);
        const py = Math.round(wy + oy);
        const env = u < 0.25 ? u / 0.25 : Math.max(0, 1 - (u - 0.25) / 0.70);
        if (env <= 0.12) continue;
        if (env >= 0.62) {
          rect(px - 2, py, 5, 1, cMain, env);
          rect(px, py - 2, 1, 5, cMain, env);
          rect(px - 1, py, 3, 1, cBright, 1);
          rect(px, py - 1, 1, 3, cBright, 1);
          rect(px, py, 1, 1, '#ffffff', 1);
        } else if (env >= 0.30) {
          rect(px - 1, py, 3, 1, cBright, env);
          rect(px, py - 1, 1, 3, cBright, env);
        } else {
          rect(px, py, 1, 1, cMain, Math.min(1, env * 1.4));
        }
      }
      break;
    }

    case 'wisp': {
      const eerie = 0.75 + 0.25 * Math.sin(t * 3.1 + Math.cos(t * 1.7 + ei));
      pushGlow?.({
        x: wx,
        y: wy - 4,
        radius: baseRadius * 1.15,
        rgb: emberRgb,
        alpha: baseAlpha * eerie,
      });
      const n = Math.max(2, Math.round((intense ? 4 : 2) * countScale));
      const riseH = intense ? 22 : 16;
      const waveW = intense ? 5.2 : 3.8;
      const speed = intense ? 0.68 : 0.44;
      for (let k = 0; k < n; k++) {
        const seed = ei * 19.3 + k * 8.41;
        const uHead = fract(t * speed + hash1(seed));
        const dir = k % 2 === 0 ? 1 : -1;
        for (let seg = 4; seg >= 1; seg--) {
          const uTail = uHead - seg * 0.055;
          if (uTail < 0) continue;
          const tx = Math.round(wx + Math.sin(uTail * Math.PI * 2.2 + seed) * waveW * dir);
          const ty = Math.round(wy - uTail * riseH);
          const fade = (1 - seg / 5) * (uHead > 0.8 ? (1 - uHead) / 0.2 : 1);
          rect(tx, ty, 1, 1, seg <= 2 ? cBright : cMain, fade * 0.88);
        }
        const hx = Math.round(wx + Math.sin(uHead * Math.PI * 2.2 + seed) * waveW * dir);
        const hy = Math.round(wy - uHead * riseH);
        const headAlpha = uHead < 0.12 ? uHead / 0.12 : uHead > 0.8 ? (1 - uHead) / 0.2 : 1;
        rect(hx, hy - 1, 1, 2, cBright, headAlpha);
        if (headAlpha > 0.5) rect(hx, hy, 1, 1, '#ffffff', headAlpha * 0.8);
      }
      break;
    }

    case 'crackle': {
      const stutter = 0.70 + 0.30 * Math.max(0, Math.sin(t * 19.0 + ei) * Math.sin(t * 7.3 + 0.6));
      pushGlow?.({
        x: wx,
        y: wy,
        radius: baseRadius * 1.1,
        rgb: emberRgb,
        alpha: baseAlpha * 1.12 * stutter,
      });
      const boltCount = Math.max(2, Math.round((intense ? 4 : 2) * countScale));
      const freq = intense ? 11.5 : 7.5;
      for (let k = 0; k < boltCount; k++) {
        const slot = Math.floor(t * freq + k * 2.3 + ei * 5);
        const u = fract(t * freq + k * 2.3 + ei * 5);
        if (u > 0.68) continue;
        const seed = slot * 13.7 + k * 29.1 + ei * 7.3;
        const baseAng = hash1(seed) * Math.PI * 2;
        let cx = wx;
        let cy = wy;
        const segs = intense ? 4 : 3;
        const stepLen = intense ? 3.8 : 2.9;
        for (let s = 0; s < segs; s++) {
          const jitter = (hash1(seed + s * 4.1) - 0.5) * 1.5;
          const ang = baseAng + jitter;
          const nx = cx + Math.cos(ang) * stepLen;
          const ny = cy + Math.sin(ang) * stepLen;
          const steps = 3;
          for (let i = 1; i <= steps; i++) {
            const p = i / steps;
            const px = Math.round(cx + (nx - cx) * p);
            const py = Math.round(cy + (ny - cy) * p);
            rect(px, py, 1, 1, s === 0 ? '#ffffff' : s === 1 ? cBright : cMain, 1 - u * 0.45);
          }
          cx = nx;
          cy = ny;
        }
      }
      const ticks = intense ? 4 : 2;
      for (let m = 0; m < ticks; m++) {
        const slot = Math.floor(t * (freq * 1.3) + m * 4.7 + ei);
        const ang = hash1(slot * 19.3 + m) * Math.PI * 2;
        const rad = (intense ? 9 : 6) + hash1(slot * 7.1 + m) * 7;
        rect(Math.round(wx + Math.cos(ang) * rad), Math.round(wy + Math.sin(ang) * rad), 1, 1, cBright, 0.9);
      }
      break;
    }

    case 'drip': {
      const poolPulse = 0.85 + 0.15 * Math.sin(t * 3.4 + ei * 1.4);
      pushGlow?.({
        x: wx,
        y: wy + 7,
        radius: baseRadius * 1.1,
        rgb: emberRgb,
        alpha: baseAlpha * 1.08 * poolPulse,
      });
      const n = Math.max(3, Math.round((intense ? 5 : 3) * countScale));
      const fallDist = intense ? 18 : 15;
      const speed = intense ? 0.85 : 0.58;
      for (let k = 0; k < n; k++) {
        const seed = ei * 13.7 + k * 6.31;
        const u = fract(t * speed + hash1(seed));
        const ox = Math.round((hash1(seed + 1) - 0.5) * (intense ? 12 : 9));
        const ax = wx + ox;

        if (u < 0.34) {
          const sw = u / 0.34;
          if (sw > 0.45) {
            rect(Math.round(ax) - 1, Math.round(wy), 2, 2, cBright, 0.95);
            rect(Math.round(ax), Math.round(wy), 1, 1, '#ffffff', 0.8);
          } else {
            rect(Math.round(ax), Math.round(wy), 1, 1, cMain, 0.9);
          }
        } else if (u < 0.78) {
          const fallT = (u - 0.34) / 0.44;
          const dy = fallDist * fallT * fallT;
          const py = Math.round(wy + dy);
          rect(Math.round(ax), py - 2, 1, 3, fallT < 0.55 ? cBright : cMain, 1);
        } else {
          const spT = (u - 0.78) / 0.22;
          const spX = 1 + spT * 4.2;
          const spY = fallDist - Math.sin(spT * Math.PI) * 3.0;
          const alpha = 1 - spT;
          rect(Math.round(ax - spX), Math.round(wy + spY), 1, 1, cBright, alpha);
          rect(Math.round(ax + spX), Math.round(wy + spY), 1, 1, cMain, alpha);
          if (spT < 0.5) rect(Math.round(ax), Math.round(wy + fallDist - 2), 1, 1, cBright, alpha);
        }
      }
      break;
    }

    case 'vortex': {
      const gravPulse = 0.80 + 0.20 * Math.sin(t * 4.8 + ei * 1.5);
      pushGlow?.({
        x: wx,
        y: wy,
        radius: baseRadius * 1.15,
        rgb: emberRgb,
        alpha: baseAlpha * 1.12 * gravPulse,
      });
      const n = Math.max(6, Math.round((intense ? 12 : 7) * countScale));
      const maxR = intense ? 19 : 15;
      const speed = intense ? 1.12 : 0.76;
      for (let k = 0; k < n; k++) {
        const seed = ei * 29.1 + k * 4.87;
        const u = fract(t * speed + hash1(seed));
        const r = maxR * (1 - u * u);
        const baseAng = hash1(seed + 2) * Math.PI * 2;
        const theta = baseAng + u * (intense ? 4.6 : 3.6);
        const px = Math.round(wx + Math.cos(theta) * r);
        const py = Math.round(wy + Math.sin(theta) * r * 0.82);
        const alpha = u < 0.16 ? u / 0.16 : u > 0.90 ? (1 - u) / 0.10 : 0.98;
        const col = u > 0.52 ? cBright : cMain;
        const uPrev = Math.max(0, u - 0.08);
        const rPrev = maxR * (1 - uPrev * uPrev);
        const thPrev = baseAng + uPrev * (intense ? 4.6 : 3.6);
        rect(Math.round(wx + Math.cos(thPrev) * rPrev), Math.round(wy + Math.sin(thPrev) * rPrev * 0.82), 1, 1, cMain, alpha * 0.55);
        if (u > 0.65 && u < 0.92) {
          rect(px, py, 2, 1, col, alpha);
        } else {
          rect(px, py, 1, 1, col, alpha);
        }
      }
      break;
    }

    case 'firefly': {
      const lantern = 0.86 + 0.14 * Math.sin(t * 2.6 + ei * 1.2);
      pushGlow?.({
        x: wx,
        y: wy - 2,
        radius: baseRadius * 1.08,
        rgb: emberRgb,
        alpha: baseAlpha * lantern,
      });
      const n = Math.max(4, Math.round((intense ? 8 : 5) * countScale));
      const rx = intense ? 15 : 11;
      const ry = intense ? 10.5 : 8;
      const spd = intense ? 1.45 : 0.95;
      for (let k = 0; k < n; k++) {
        const seed = ei * 15.7 + k * 6.91;
        const ph = hash1(seed) * Math.PI * 2;
        const evalPos = (tt) => [
          wx + Math.sin(tt * (1.2 + (k % 3) * 0.35) * spd + ph) * rx + Math.sin(tt * 2.7 * spd + ph * 1.7) * 2.8,
          wy + Math.cos(tt * (1.0 + (k % 2) * 0.42) * spd + ph * 0.8) * ry + Math.cos(tt * 2.3 * spd + ph) * 2.2 - 2,
        ];
        const [x0, y0] = evalPos(t);
        const [xPrev, yPrev] = evalPos(t - 0.06);
        const px = Math.round(x0);
        const py = Math.round(y0);
        const blink = Math.sin(t * (3.2 + (k % 3) * 1.1) + ph * 2.1);
        if (blink > 0.05) {
          const bNorm = (blink - 0.05) / 0.95;
          rect(Math.round(xPrev), Math.round(yPrev), 1, 1, cMain, 0.45 * bNorm);
          rect(px, py, bNorm > 0.50 ? 2 : 1, 1, cBright, 0.8 + 0.2 * bNorm);
          if (bNorm > 0.55) rect(px, py, 1, 1, '#ffffff', 0.95);
          pushGlow?.({
            x: px,
            y: py,
            radius: intense ? 6.0 : 4.2,
            rgb: emberRgb,
            alpha: (intense ? 0.16 : 0.11) * bNorm,
          });
        } else if (blink > -0.35) {
          rect(px, py, 1, 1, cMain, 0.42);
        }
      }
      break;
    }

    case 'flame_lick': {
      const roar = 0.82 + 0.18 * Math.sin(t * 16.5 + ei) * Math.cos(t * 9.7 + 0.4);
      pushGlow?.({
        x: wx,
        y: wy - 4,
        radius: baseRadius * 1.18,
        rgb: emberRgb,
        alpha: baseAlpha * 1.15 * roar,
      });
      const flameH = Math.round((intense ? 14 : 9) * (0.85 + 0.15 * Math.sin(t * 18.0 + ei)));
      rect(Math.round(wx - 1), Math.round(wy - 2), 3, 2, cBright, 0.95);
      rect(Math.round(wx), Math.round(wy - 1), 1, 1, '#ffffff', 0.9);
      const sway1 = Math.round(Math.sin(t * 14.2 + ei) * 1.4);
      const sway2 = Math.round(Math.cos(t * 19.6 + ei * 2) * 1.8);
      for (let dy = 3; dy <= flameH; dy += 2) {
        const ratio = dy / flameH;
        const sx = ratio < 0.55 ? sway1 : sway2;
        const w = ratio < 0.45 ? 2 : 1;
        const col = ratio < 0.50 ? cBright : cMain;
        rect(Math.round(wx + sx - (w > 1 ? 1 : 0)), Math.round(wy - dy), w, 2, col, 1 - ratio * 0.28);
      }
      const splitTip = Math.sin(t * 22.0 + ei) > 0 ? 1 : -1;
      rect(Math.round(wx + sway2 + splitTip), Math.round(wy - flameH - 1), 1, 1, cMain, 0.85);
      const sparkN = intense ? 3 : 1;
      for (let k = 0; k < sparkN; k++) {
        const u = fract(t * (1.8 + k * 0.4) + hash1(ei * 7 + k * 3.1));
        const sx = Math.round(wx + Math.sin(u * 9 + k * 2) * 2.5);
        const sy = Math.round(wy - flameH - u * (intense ? 8 : 5));
        rect(sx, sy, 1, 1, u < 0.4 ? cBright : cMain, 1 - u);
      }
      break;
    }

    default: {
      paintMobAmbientFx({
        style: 'ember',
        wx, wy, now, ei, countScale, boss, enraged, charging,
        cMain, cBright, emberRgb, rect, pushGlow,
      });
    }
  }
}
