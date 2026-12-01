import { ABILITIES, ROUNDS } from './data.js';
import { Hd2dStage } from './hd2d.js';

const ACCELERATION = {
  'sword-slash': 1, 'double-slash': 1, 'frost-nova': 2.65, thunderclap: 1.55,
  heal: 1.55, 'heal-aoe': 2.1, meteor: 3.25, 'flame-pillar': 3.55,
};
const PALETTE = {
  hp: ['#36b2f8', '#a6eaff'], atb: ['#f29b34', '#ffd876'],
  cast: ['#a674fa', '#e6d2ff'], ready: ['#e6efff', '#fff'],
  enemy: ['#e44836', '#ffa276'],
};
const WIDE_HERO_POS = {
  alden: [306, 162],
  sera: [368, 176],
  kael: [318, 194],
  lyra: [384, 208],
};
const isActive = (unit, status, battle) => (unit.status[status] ?? 0) > battle.combatTime;
const clamp = (n, min, max) => Math.max(min, Math.min(n, max));

export class Renderer {
  constructor(canvas, assets, { bgCanvas = null, fgCanvas = null } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.assets = assets;
    this.bgCanvas = bgCanvas;
    this.fgCanvas = fgCanvas;
    this.wide = false;
    this.viewW = 270;
    this.viewH = 480;
    this.hd2dEnabled = Boolean(bgCanvas && assets.hd2d?.a?.rgb);
    this.hd2d = this.hd2dEnabled ? new Hd2dStage(bgCanvas, fgCanvas, assets.hd2d) : null;
    this.reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
    this.reset();
  }

  setLayout(isWide) {
    const next = Boolean(isWide);
    if (this.wide === next) return next;
    this.wide = next;
    this.viewW = next ? 480 : 270;
    this.viewH = next ? 270 : 480;
    this.canvas.width = this.viewW;
    this.canvas.height = this.viewH;
    this.ctx.imageSmoothingEnabled = false;
    this.hd2d?.setLayout(next);
    return next;
  }

  unitPos(unit, battle) {
    if (!this.wide) return [unit.x, unit.y];
    if (unit.commands) {
      const index = Math.max(0, battle.heroes.indexOf(unit));
      return WIDE_HERO_POS[unit.id] ?? [260 + (index % 3) * 48, 124 + Math.floor(index / 3) * 24];
    }
    return [unit.wideX, unit.wideY];
  }

  usesHd2d(battle) {
    return this.hd2dEnabled && battle.stage !== 'classic';
  }

  setHd2d(enabled) {
    this.hd2dEnabled = Boolean(enabled && this.hd2d);
    if (this.bgCanvas) this.bgCanvas.hidden = !this.hd2dEnabled;
    if (this.fgCanvas) this.fgCanvas.hidden = !this.hd2dEnabled;
    return this.hd2dEnabled;
  }

  reset() {
    this.effects = [];
    this.popups = [];
    this.bounds = new Map();
    this.shake = { since: -10, strength: 0 };
  }

  handle(event, now, battle = null) {
    if (event.type === 'round') this.reset();
    if (event.type === 'popup') {
      const start = now + (event.delay ?? 0);
      const overlap = this.popups.filter((p) => p.target === event.target && Math.abs(p.start - start) < 0.3).length;
      const offset = (event.offset ?? 0) + (event.offset ? 0 : overlap * 10);
      this.popups.push({ ...event, start, offset });
    }
    if (event.type === 'shake') this.shake = { since: now, strength: event.strength };
    if (event.type !== 'effect') return;

    const { actor, targets, effect, extra, group } = event;
    const push = (name, x, y, delay = 0, flip = false) =>
      this.effects.push({ name, x, y, flip, start: now + delay });
    if (group) {
      const pts = targets.map((t) => this.unitPos(t, battle));
      const x = pts.reduce((sum, pt) => sum + pt[0], 0) / pts.length;
      const y = pts.reduce((sum, pt) => sum + pt[1], 0) / pts.length;
      push(effect, x, y + (effect === 'meteor' && actor.boss ? 29 : 7));
    } else {
      const [target] = targets;
      const [ax] = this.unitPos(actor, battle);
      const [tx, ty] = this.unitPos(target, battle);
      const slash = effect.endsWith('slash');
      const shift = effect === 'double-slash' ? 57 : 45;
      const flip = slash && ax > tx;
      push(effect, tx + (slash ? (flip ? shift : -shift) : 0),
        ty - (effect === 'heal' ? 0 : 11), 0, flip);
      if (extra) push(extra, tx, ty - 13, .17);
    }
  }

  pick(clientX, clientY) {
    const rect = this.canvas.getBoundingClientRect();
    const x = (clientX - rect.left) * this.viewW / rect.width;
    const y = (clientY - rect.top) * this.viewH / rect.height;
    for (const [id, b] of [...this.bounds].reverse()) {
      if (x >= b.x && x < b.x + b.w && y >= b.y && y < b.y + b.h + 11) return id;
    }
    return null;
  }

  rect(x, y, w, h, color) {
    this.ctx.fillStyle = color;
    this.ctx.fillRect(Math.round(x), Math.round(y), w, h);
  }

  ellipse(x, y, width, height, color) {
    for (let dy = -height; dy <= height; dy++) {
      const radius = Math.floor(width * Math.sqrt(1 - (dy / (height + .35)) ** 2));
      this.rect(x - radius, y + dy, radius * 2 + 1, 1, color);
    }
  }

  text(value, x, y, size, color, align = 'center') {
    const { ctx } = this;
    ctx.font = 'bold ' + size + 'px Consolas, monospace';
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.lineWidth = size >= 13 ? 2.5 : 1.5;
    ctx.strokeStyle = '#080d19';
    ctx.strokeText(value, Math.round(x), Math.round(y));
    ctx.fillStyle = color;
    ctx.fillText(value, Math.round(x), Math.round(y));
  }

  bar(x, y, width, height, amount, palette) {
    this.rect(x - 1, y - 1, width + 2, height + 2, '#aabfe4');
    this.rect(x, y, width, height, '#101626');
    const fill = Math.round(width * clamp(amount, 0, 1));
    if (fill <= 0) return;
    this.rect(x, y, fill, height, palette[0]);
    this.rect(x, y, fill, 1, palette[1]);
  }

  torches(t) {
    for (const x of [66, 204]) {
      const seed = Math.floor(t * 13) + x;
      this.rect(x, 63 - seed % 4, 1, 5 + seed % 4, '#ffba60');
      this.rect(x - 1, 66, 3, 2, '#ffe397');
      this.rect(x + seed % 5 - 2, 59 - seed % 6, 1, 1, '#cc7537');
    }
  }

  aura(x, y, height, time, color) {
    const tick = Math.floor(time * 16);
    this.ellipse(x, y - height * .46, 18, Math.round(height * .48), color[0]);
    for (let i = 0; i < 10; i++) {
      const step = (tick * (2 + i % 3) + i * 9) % (height + 9);
      const dx = (i * 13 + Math.floor(step / 9) * (i % 2 ? 1 : -1)) % 37 - 17;
      this.rect(x + dx, y - step, i % 3 === 0 ? 2 : 1, 3 + i % 6, color[1]);
    }
  }

  pickDollFrame(unit, battle) {
    const { now } = battle;
    const alive = unit.hp > 0;
    if (!alive) return 'ko';
    if (battle.mode === 'victory') return Math.floor(now * 3.4) % 2 === 0 ? 'victory_0' : 'victory_1';
    const sinceHit = now - unit.hitAt;
    if (sinceHit >= 0 && sinceHit < .24) return 'hurt';
    const sinceAct = now - unit.actAt;
    if (sinceAct >= 0 && sinceAct < .44) {
      if (sinceAct < .09) return 'atk_windup';
      if (sinceAct < .22) return 'atk_swing';
      if (sinceAct < .34) return 'atk_follow';
      return 'atk_recover';
    }
    if (unit.cast) {
      const seq = ['cast_0', 'cast_1', 'cast_2', 'cast_1'];
      return seq[Math.floor(now * 5.2) % seq.length];
    }
    if (isActive(unit, 'guard', battle)) return 'defend';
    if (unit.hp / unit.maxHp <= .3) return 'kneel';
    const phase = Math.floor((now * 2.8 + unit.x * .03) % 4);
    return ['idle_0', 'idle_1', 'idle_2', 'idle_1'][phase];
  }

  drawDoll(unit, battle, x, y, frameName = this.pickDollFrame(unit, battle)) {
    const { ctx } = this;
    const doll = this.assets.doll;
    const manifest = doll.manifest;
    const [cw, ch] = manifest.frameSize;
    const [ww, wh] = manifest.weaponSize;
    const [wax, way] = manifest.weaponAnchor;
    const fi = manifest.frameNames.indexOf(frameName);
    const f = manifest.frames[frameName];
    const loadout = unit.loadout;
    const isSword = loadout.weapon.startsWith('sword_');
    const wpnBehind = Boolean(f.swordBehind && isSword);
    const hand = !isSword && f.poleHand ? f.poleHand : f.hand;
    const ox = Math.round(x - 43);
    const oy = Math.round(y - 41);
    const drawPart = (img) => {
      if (img) ctx.drawImage(img, fi * cw, 0, cw, ch, ox, oy, cw, ch);
    };
    const drawWeapon = () => {
      if (frameName === 'ko') return;
      const wImg = doll.weapons[loadout.weapon];
      if (!wImg) return;
      const mi = manifest.weaponModes.indexOf(f.wpnMode);
      ctx.drawImage(wImg, mi * ww, 0, ww, wh, ox + hand[0] - wax, oy + hand[1] - way, ww, wh);
    };
    if (wpnBehind) drawWeapon();
    drawPart(doll.capes[loadout.cape]);
    drawPart(doll.body.base);
    drawPart(doll.outfits[loadout.outfit]);
    drawPart(doll.hair[loadout.hair]);
    drawPart(doll.headgear[loadout.headgear]);
    if (!wpnBehind) drawWeapon();
  }

  sampleMobTrack(keys, u) {
    if (!keys || !keys.length) return [0, 0, 0, 1, 1];
    if (u <= keys[0][0]) return keys[0].slice(1);
    const last = keys[keys.length - 1];
    if (u >= last[0]) return last.slice(1);
    for (let i = 0; i < keys.length - 1; i++) {
      const a = keys[i];
      const b = keys[i + 1];
      if (u <= b[0]) {
        const span = Math.max(1e-5, b[0] - a[0]);
        const t = (u - a[0]) / span;
        const s = t * t * (3 - 2 * t);
        return [
          a[1] + (b[1] - a[1]) * s,
          a[2] + (b[2] - a[2]) * s,
          a[3] + (b[3] - a[3]) * s,
          a[4] + (b[4] - a[4]) * s,
          a[5] + (b[5] - a[5]) * s,
        ];
      }
    }
    return last.slice(1);
  }

  solveMobBones(cfg, clipName, clipTime) {
    const clip = cfg.clips[clipName] ?? cfg.clips.idle;
    const dur = Math.max(0.05, clip.duration || 1);
    const u = clip.loop ? (((clipTime % dur) + dur) % dur) / dur : clamp(clipTime / dur, 0, 1);
    const mats = {};
    const mul = (p, q) => [
      p[0] * q[0] + p[2] * q[1],
      p[1] * q[0] + p[3] * q[1],
      p[0] * q[2] + p[2] * q[3],
      p[1] * q[2] + p[3] * q[3],
      p[0] * q[4] + p[2] * q[5] + p[4],
      p[1] * q[4] + p[3] * q[5] + p[5],
    ];
    const resolve = (id) => {
      if (mats[id]) return mats[id];
      const bone = cfg.bones[id];
      if (!bone) return (mats[id] = [1, 0, 0, 1, 0, 0]);
      const [px, py] = bone.pivot;
      const [dx, dy, rotDeg, sx, sy] = this.sampleMobTrack(clip.tracks[id], u);
      const rad = rotDeg * Math.PI / 180;
      const c = Math.cos(rad);
      const s = Math.sin(rad);
      const a = c * sx;
      const b = s * sx;
      const cc = -s * sy;
      const d = c * sy;
      const tx = px + dx - (a * px + cc * py);
      const ty = py + dy - (b * px + d * py);
      const local = [a, b, cc, d, tx, ty];
      mats[id] = bone.parent ? mul(resolve(bone.parent), local) : local;
      return mats[id];
    };
    for (const id of cfg.layers) resolve(id);
    return mats;
  }

  pickMobClip(unit, battle, cfg) {
    const { now } = battle;
    const sinceHit = now - unit.hitAt;
    if (sinceHit >= 0 && sinceHit < (cfg.clips.hurt?.duration ?? .34)) return { name: 'hurt', time: sinceHit };
    const sinceAct = now - unit.actAt;
    if (sinceAct >= 0 && sinceAct < (cfg.clips.attack?.duration ?? .52)) return { name: 'attack', time: sinceAct };
    const phase = (unit.x * .037 + unit.y * .023);
    if (unit.cast) return { name: 'charge', time: now + phase };
    return { name: 'idle', time: now + phase };
  }

  drawMobRig(unit, battle, left, top, { clip: selectedClip, visible, pivots = false, embers } = {}) {
    const { ctx } = this;
    const mobs = this.assets.mobs;
    const cfg = mobs.manifest[unit.sprite];
    const parts = mobs.parts[unit.sprite];
    const clip = selectedClip ?? (this.reduceMotion.matches ? { name: 'idle', time: 0 } : this.pickMobClip(unit, battle, cfg));
    const mats = this.solveMobBones(cfg, clip.name, clip.time);
    for (const partName of cfg.layers) {
      const img = parts[partName];
      if (!img || visible?.[partName] === false) continue;
      const m = mats[partName] ?? [1, 0, 0, 1, 0, 0];
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.transform(m[0], m[1], m[2], m[3], left + m[4], top + m[5]);
      ctx.drawImage(img, 0, 0);
      ctx.restore();
    }
    // Live rising PixelFX-style crisp pixel embers spawned directly from bone-tracked weapon/core points!
    if (unit.hp > 0 && cfg.embers?.length && (embers ?? !this.reduceMotion.matches)) {
      const count = unit.enraged || unit.cast?.inferno ? 5 : clip.name === 'charge' ? 4 : 2;
      const [cMain, cBright] = cfg.emberColor ?? ['#ff8833', '#ffe494'];
      const tick = battle.now * (unit.boss ? 18 : 14);
      for (let ei = 0; ei < cfg.embers.length; ei++) {
        const em = cfg.embers[ei];
        if (visible?.[em.bone] === false) continue;
        const [ex0, ey0] = em.pos ?? em;
        const m = em.bone && mats[em.bone] ? mats[em.bone] : [1, 0, 0, 1, 0, 0];
        const wx = left + m[0] * ex0 + m[2] * ey0 + m[4];
        const wy = top + m[1] * ex0 + m[3] * ey0 + m[5];
        for (let k = 0; k < count; k++) {
          const life = (tick + ei * 7 + k * 5.3) % 16;
          const px = Math.round(wx + Math.sin(life * .7 + k * 2.1) * 3);
          const py = Math.round(wy - life * 1.2);
          this.rect(px, py, 1, life < 5 ? 2 : 1, life < 6 ? cBright : cMain);
        }
      }
    }
    if (pivots) {
      for (const [key, matrix] of Object.entries(mats)) {
        if (visible?.[key] === false) continue;
        const [px, py] = cfg.bones[key].pivot;
        const [a, b, c, d, tx, ty] = matrix;
        const x = left + a * px + c * py + tx;
        const y = top + b * px + d * py + ty;
        this.rect(x - 2, y, 5, 1, '#e4c17a');
        this.rect(x, y - 2, 1, 5, '#e4c17a');
      }
    }
  }

  actor(unit, battle) {
    const { ctx } = this;
    const { now } = battle;
    const hero = Boolean(unit.commands);
    const alive = unit.hp > 0;
    const useDoll = hero && Boolean(this.assets.doll?.manifest && unit.loadout);
    const useMobRig = !hero && Boolean(this.assets.mobs?.manifest?.[unit.sprite]);
    const image = this.assets.sprites[unit.sprite];
    const sinceHit = now - unit.hitAt;
    const sinceAct = now - unit.actAt;
    const progress = unit.cast ? 1 - unit.cast.remaining / unit.cast.duration : 0;
    const jumping = hero && unit.cast && ABILITIES[unit.cast.key].jump;
    const motion = !this.reduceMotion.matches;
    const jog = motion && hero && alive && battle.mode === 'wave' && battle.round < ROUNDS.length;
    const step = unit.cast && hero ? -Math.min(8, progress * 22) : 0;
    const recoil = motion && sinceHit < .21 && alive ? Math.cos(sinceHit * 28) * 3 : 0;
    const attack = motion && sinceAct < .32 ? Math.sin(sinceAct / .32 * Math.PI) *
      (hero ? unit.jumped ? -22 : -10 : 6) : 0;
    const [ux, uy] = this.unitPos(unit, battle);
    const bob = motion && alive ? Math.round(Math.sin(now * (jog ? 24 : 3.5) + ux) * (jog ? 3 : (useDoll || useMobRig) ? 0 : 1)) : 0;
    const depthShift = this.usesHd2d(battle) && this.hd2d ? this.hd2d.spriteShift(uy) : 0;
    const x = Math.round(ux + depthShift + step + recoil + attack - (jog ? clamp((now - battle.nextWave + 1.4) * 9, 0, 10) : 0));
    const y = uy + bob - (jumping && motion ? Math.round(Math.sin(progress * Math.PI * .88) * 33) : 0);
    const mobSize = useMobRig ? this.assets.mobs.manifest[unit.sprite].size : null;
    const width = useDoll ? 36 : mobSize ? mobSize[0] : image.width;
    const height = useDoll ? (alive ? 36 : 16) : mobSize ? mobSize[1] : (!alive && hero ? Math.round(image.height * .64) : image.height);

    if (!alive && !hero && now - unit.koAt > .55) return;
    if (alive && battle.activeId === unit.id && battle.interactive && !battle.auto) {
      this.ellipse(x, uy - 1, 22, 5, '#fff1a0');
      this.ellipse(x, uy - 1, 19, 3, '#ac8b3c');
    }
    const shW = unit.boss ? 50 : hero ? (alive ? 16 : 20) : Math.round(width * .38);
    const shH = unit.boss ? 7 : 4;
    if (this.hd2dEnabled) {
      this.ellipse(x, uy, shW + 4, shH + 2, '#04081466');
      this.ellipse(x, uy - 1, shW, shH, '#050814c8');
    } else {
      this.ellipse(x, uy - 1, unit.boss ? 48 : hero ? (alive ? 15 : 19) : Math.round(width * .36), unit.boss ? 6 : 3, '#080d1c9c');
    }

    if (alive && unit.sb >= 100) this.aura(x, y, height, now, ['#2399f33a', '#71ceff95']);
    if (alive && unit.cast && hero) this.aura(x, y, height, now, ['#856cef36', '#d6b8ffbc']);
    if (alive && isActive(unit, 'guard', battle)) {
      this.rect(x - 17, y - 23, 2, 16, '#9fe1ffbc');
      this.rect(x - 14, y - 27, 2, 23, '#d1f2ff92');
    }
    if (alive && unit.enraged) {
      const pulse = unit.cast?.inferno && Math.floor(now * 8) % 2 === 0;
      this.aura(x, y, height, now, pulse ? ['#d7293a6a', '#ff7856dc'] : ['#a5192b44', '#f04a508c']);
    }

    const left = useDoll ? x - 18 : x - Math.floor(width / 2);
    const top = y - height;
    ctx.save();
    if (!alive && !useDoll) ctx.globalAlpha = hero ? .42 : Math.max(0, 1 - (now - unit.koAt) / .55);
    if (!alive && useDoll) ctx.globalAlpha = .82;
    if (alive && sinceHit < .16 && (!motion || Math.floor(sinceHit * 30) % 2 === 0)) {
      ctx.filter = 'sepia(1) saturate(3.6) hue-rotate(321deg) brightness(1.35)';
    }
    if (useDoll) this.drawDoll(unit, battle, x, y);
    else if (useMobRig) this.drawMobRig(unit, battle, left, top);
    else ctx.drawImage(image, left, top, image.width, height);
    ctx.restore();

    if (!alive && !hero) return;
    if (alive) this.bounds.set(unit.id, { x: left, y: top, w: width, h: height });
    if (!(this.wide && hero)) {
      const w = hero ? 34 : unit.boss ? (this.wide ? 74 : 86) : (this.wide ? 42 : 46);
      const barX = Math.round(ux + depthShift - Math.floor(w / 2));
      const barY = uy + (hero ? 3 : this.wide ? 4 : 6);
      if (this.wide) {
        this.rect(barX - 1, barY - 1, w + 2, 6, '#070a12');
        this.rect(barX, barY, w, 2, '#24141c');
        const fill = Math.round(w * clamp(unit.hp / unit.maxHp, 0, 1));
        if (fill > 0) {
          this.rect(barX, barY, fill, 2, PALETTE.enemy[0]);
          this.rect(barX, barY, fill, 1, PALETTE.enemy[1]);
        }
        this.rect(barX, barY + 3, w, 1, '#141722');
        const atbFill = Math.round(w * clamp(unit.cast ? progress : unit.atb, 0, 1));
        if (atbFill > 0) this.rect(barX, barY + 3, atbFill, 1, unit.cast ? PALETTE.cast[0] : PALETTE.atb[0]);
      } else {
        this.bar(barX, barY, w, hero ? 3 : 4, unit.hp / unit.maxHp, hero ? PALETTE.hp : PALETTE.enemy);
        if (hero) this.text('HP', barX - 3, barY + 1, 6, '#b9e6ff', 'right');
        this.bar(barX, barY + (hero ? 5 : 7), w, unit.boss ? 2 : 3, unit.cast ? progress : unit.atb,
          unit.cast ? PALETTE.cast : unit.atb >= 1 ? PALETTE.ready : PALETTE.atb);
      }
    }

    if (battle.targetId === unit.id || battle.allyId === unit.id) {
      const color = hero ? '#8af0db' : '#ff6e66';
      const topY = top - 7;
      this.rect(x - 4, topY, 9, 2, '#190e1b');
      this.rect(x - 3, topY, 7, 1, color);
      this.rect(x - 2, topY + 1, 5, 1, color);
      this.rect(x - 1, topY + 2, 3, 1, color);
      this.rect(x, topY + 3, 1, 1, color);
    }
  }

  paintEffects(now) {
    const { ctx } = this;
    this.effects = this.effects.filter((effect) => {
      const sheet = this.assets.effects[effect.name];
      const elapsed = (now - effect.start) * 1000 * ACCELERATION[effect.name];
      if (elapsed < 0) return true;
      if (elapsed >= sheet.duration) return false;
      const frame = sheet.frames.find((part) => elapsed < part.until);
      const [px, py] = sheet.pivot;
      ctx.save();
      ctx.translate(Math.round(effect.x), Math.round(effect.y));
      if (effect.flip) ctx.scale(-1, 1);
      ctx.drawImage(sheet.image, frame.x, frame.y, frame.w, frame.h, -px, -py, frame.w, frame.h);
      ctx.restore();
      return true;
    });
  }

  paintPopups(now, battle) {
    const { ctx } = this;
    this.popups = this.popups.filter(({ target, start, value, tag, heal, offset = 0 }) => {
      const elapsed = now - start;
      if (elapsed < 0) return true;
      if (elapsed > 1.05) return false;
      const [tx, ty] = this.unitPos(target, battle);
      const x = clamp(tx + offset, 25, this.viewW - 25);
      const y = ty - (target.boss ? 47 : 33) - (this.reduceMotion.matches ? 0 : elapsed * 19) - offset;
      ctx.save();
      ctx.globalAlpha = Math.min(1, (1.05 - elapsed) * 5);
      if (tag) this.text(tag, x, y - 12, 8, tag === 'WEAKNESS!' ? '#87edff' : '#ffd1a3');
      this.text(value, x, y, typeof value === 'number' ? 15 : 11, heal ? '#9cffcb' : '#ffee9d');
      ctx.restore();
      return true;
    });
  }

  cutIn(battle) {
    const { ctx } = this;
    const cut = battle.cutIn;
    const hero = battle.heroes.find((unit) => unit.id === cut.heroId);
    const elapsed = cut.duration - cut.remaining;
    const vw = this.viewW;
    const vh = this.viewH;
    const slide = this.reduceMotion.matches ? 0 : elapsed < .16
      ? Math.round(-vw * (1 - elapsed / .16) ** 3)
      : elapsed > .72 ? Math.round(vw * ((elapsed - .72) / .18) ** 3) : 0;
    const bandY = Math.round(vh / 2 - 38);
    const leftPad = this.wide ? 86 : 7;
    this.rect(0, 0, vw, vh, '#05091c89');
    ctx.save();
    ctx.translate(slide, 0);
    this.rect(0, bandY, vw, 76, '#101d49');
    this.rect(0, bandY, vw, 1, '#fff1bc');
    this.rect(0, bandY + 2, vw, 2, '#749fe3');
    this.rect(0, bandY + 72, vw, 2, '#749fe3');
    this.rect(0, bandY + 75, vw, 1, '#fff1bc');
    this.rect(leftPad, bandY + 5, 66, 66, '#9fb9e7');
    ctx.drawImage(this.assets.sprites[hero.portrait], leftPad + 1, bandY + 6);
    this.text(hero.name.toUpperCase() + '  /  SOUL BREAK', leftPad + 75, bandY + 24, 8, '#f9d875', 'left');
    this.text(cut.title, leftPad + 75, bandY + 46, 12, '#fff', 'left');
    ctx.restore();
  }

  collectFloorLights(battle) {
    const lights = [];
    const now = battle.now;
    const pulse = 0.88 + 0.12 * Math.sin(now * 8.4);
    for (const enemy of battle.enemies) {
      if (enemy.hp <= 0) continue;
      const [ex, ey] = this.unitPos(enemy, battle);
      if (enemy.boss) {
        lights.push({
          x: ex + 14 + this.hd2d.spriteShift(ey),
          y: ey - 4,
          radius: enemy.enraged ? (this.wide ? 0.27 : 0.34) : (this.wide ? 0.22 : 0.27),
          r: 1.0, g: 0.44, b: 0.12,
          power: (enemy.enraged ? 0.62 : 0.44) * pulse,
        });
      } else if (enemy.cast) {
        lights.push({
          x: ex + this.hd2d.spriteShift(ey),
          y: ey - 2,
          radius: this.wide ? 0.14 : 0.19,
          r: 1.0, g: 0.42, b: 0.14,
          power: 0.34 * pulse,
        });
      }
    }
    for (const hero of battle.heroes) {
      if (hero.hp <= 0 || lights.length >= 3) continue;
      const [hx, hy] = this.unitPos(hero, battle);
      const sx = hx + this.hd2d.spriteShift(hy);
      if (hero.cast) {
        lights.push({ x: sx, y: hy - 2, radius: this.wide ? 0.14 : 0.21, r: 0.68, g: 0.48, b: 1.0, power: 0.40 * pulse });
      } else if (battle.activeId === hero.id && battle.interactive && !battle.auto) {
        lights.push({ x: sx, y: hy - 1, radius: this.wide ? 0.13 : 0.20, r: 1.0, g: 0.86, b: 0.42, power: 0.36 });
      } else if (hero.sb >= 100) {
        lights.push({ x: sx, y: hy - 2, radius: this.wide ? 0.13 : 0.19, r: 0.32, g: 0.78, b: 1.0, power: 0.30 });
      }
    }
    return lights.slice(0, 3);
  }

  draw(battle) {
    const { ctx } = this;
    const hd = this.usesHd2d(battle);
    if (this.bgCanvas) this.bgCanvas.hidden = !hd;
    if (this.fgCanvas) this.fgCanvas.hidden = !hd;
    if (hd && this.hd2d) {
      this.hd2d.draw(battle, this.reduceMotion.matches, this.collectFloorLights(battle));
      ctx.clearRect(0, 0, this.viewW, this.viewH);
    } else if (this.wide) {
      const bg = this.assets.sprites.battle_bg_vertical;
      ctx.drawImage(bg, 0, 28, 270, 250, 0, 0, 480, 270);
    } else {
      ctx.drawImage(this.assets.sprites.battle_bg_vertical, 0, 0);
      this.torches(battle.now);
    }
    this.bounds.clear();
    ctx.save();
    const shakeTime = battle.now - this.shake.since;
    if (shakeTime < .23 && !this.reduceMotion.matches) {
      const force = (1 - shakeTime / .23) * this.shake.strength;
      ctx.translate(Math.round(Math.sin(shakeTime * 67) * force), Math.round(Math.cos(shakeTime * 56) * force));
    }
    const actors = [...battle.enemies, ...battle.heroes].sort((a, b) => this.unitPos(a, battle)[1] - this.unitPos(b, battle)[1]);
    for (const actor of actors) this.actor(actor, battle);
    this.paintEffects(battle.now);
    this.paintPopups(battle.now, battle);
    ctx.restore();
    if (battle.cutIn) this.cutIn(battle);
  }
}
