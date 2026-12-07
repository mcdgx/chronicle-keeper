import {
  ABILITIES, DOLL_CATALOG, ENEMY_MOVES, ENEMY_TEMPLATES, GAME_TIME_SCALE, HEROES, ITEMS, MAX_BATTLE_HEROES, ROUNDS, SPEEDS,
  abilityMpCost, expForNextLevel, formatStatDelta, getEnemyDrops, getEnemyExp, getEnemyMastery,
  getWeaponLabel, masteryForNextRank, moveKind, rateMedals, resolveMoveTiming, roleStatGrowth,
} from './data.js';

const live = (units) => units.filter((unit) => unit.hp > 0);
const ready = (hero) => hero.hp > 0 && hero.atb >= 1 && !hero.cast;
const health = (unit) => unit.hp / unit.maxHp;
const weakest = (units) => live(units).reduce((lowest, unit) =>
  !lowest || health(unit) < health(lowest) ? unit : lowest, null);
const active = (unit, status, time) => (unit.status[status] ?? 0) > time;
const isAreaOrSoulMove = (move) => Boolean(
  move && (move.cost > 0 || move.folder === 'AoE' || move.target === 'allEnemies' || move.target === 'party'
    || move.effect === 'pilfer-fx'
    || (move.waveTimes?.length && move.waveTimes[move.waveTimes.length - 1] >= 1.8))
);
const isEnemyAreaMove = (move) => Boolean(
  move && (move.party || move.target === 'allEnemies' || move.target === 'party')
);
export const PARRY_WARN_LEAD_SEC = 0.5;
export const PARRY_WARN_FLASH_SEC = 0.2;
export const PARRY_WINDOW_SEC = 0.2;
export const POISE_PARRY_CHIP = 28;
export const POISE_WEAK_CHIP = 18;
export const POISE_HEAVY_CHIP = 14;
export const POISE_SOUL_CHIP = 22;
export const POISE_BASE_CHIP = 4;
export const POISE_EXPOSED_MULT = 1.4;
export const POISE_BREAK_BOSS_SEC = 5.5;
export const POISE_BREAK_ELITE_SEC = 4.5;

export function isEliteOrBoss(unit) {
  return Boolean(unit && !unit.commands && (unit.boss === true || unit.elite === true || (unit.loot ?? 1) >= 3));
}

function computeMaxPoise(spec) {
  if (!isEliteOrBoss(spec)) return 0;
  if (spec.boss === true) return (spec.maxHp ?? spec.hp ?? 0) >= 12000 ? 120 : 100;
  return 65;
}

function computeSkillPoiseChip(move, affinityMult) {
  const weakBonus = affinityMult > 1 ? POISE_WEAK_CHIP : 0;
  const heavyBonus = move.cost > 0
    ? POISE_SOUL_CHIP
    : (move.folder === 'Soul Arts' || move.folder === 'AoE' || (move.power ?? 0) >= 2.2)
      ? POISE_HEAVY_CHIP
      : POISE_BASE_CHIP;
  return weakBonus + heavyBonus;
}

const PARRY_WARN_LEAD_B = PARRY_WARN_LEAD_SEC * GAME_TIME_SCALE;
const PARRY_WINDOW_B = PARRY_WINDOW_SEC * GAME_TIME_SCALE;
const PARRY_ARTS_GAIN = 20; // +1 full Arts bar segment (arts = sb / 20)
const FALLBACK_EFFECT_DURATION = {
  'phoenix-sweep': 2.1, 'thunder-tempest': 2.13, 'glacial-hailstorm': 2.05, 'razor-gale': 1.98,
  'titan-avalanche': 2.13, 'eclipse-cataclysm': 2.1, 'seraph-radiance': 2.05, 'soulblade-judgment': 2.0,
  'holy-revival': 1.95, 'ice-fang-fx': 2.15, 'pyre-cleave-fx': 1.95, 'sovereign-blade-strike': 1.80, 'pilfer-fx': 1.60, 'iaijutsu-gale': 1.75,
  'comet-shower-cast': 1.50,
  'ancient-magic': 2.10,
  'grand-trinity': 2.20,
  'lotus-reckoning': 1.80,
  'blossom-canopy': 1.95, 'moonlit-rain': 1.95, 'shield-of-hope': 1.75, 'earthsplitter': 2.45,
  meteor: 1.54, 'heal-aoe': 1.39, 'frost-nova': .70, 'double-slash': .48,
};

function fallbackFreezeDuration(action, move) {
  const main = FALLBACK_EFFECT_DURATION[action?.effect] ?? 0;
  const extra = action?.extra ? .17 + (FALLBACK_EFFECT_DURATION[action.extra] ?? 1.1) : 0;
  const fromEffect = Math.max(main, extra);
  if (fromEffect > 0) return fromEffect;
  if (move?.waveTimes?.length) return Math.max((move.waveTimes[move.waveTimes.length - 1] + .85) * GAME_TIME_SCALE, 1.95);
  return 1.25;
}

function basicAttackEffect(hero, fallback) {
  const weapon = hero.loadout?.weapon ?? '';
  if (weapon.startsWith('bow_')) return 'bow-arrow';
  if (weapon.startsWith('spear_')) return 'spear-pierce';
  if (weapon.startsWith('staff_')) return 'staff-hit';
  if (weapon.startsWith('blunt_') || weapon.startsWith('mace_') || weapon.startsWith('hammer_')) return 'blunt-strike';
  if (weapon.startsWith('knife_') || weapon.startsWith('dagger_')) return 'knife-slice';
  return fallback;
}

function affinity(move, unit) {
  const elements = move.elements ?? [];
  if (elements.some((element) => unit.weak?.includes(element))) return ['WEAKNESS!', 1.7];
  if (elements.length && elements.every((element) => unit.resist?.includes(element))) return ['RESIST', .55];
  return ['', 1];
}

function makeUnit(spec, initialAtb) {
  const maxMp = spec.mp ?? 180;
  return {
    ...spec, maxHp: spec.hp, maxMp, mp: maxMp, atb: initialAtb, arts: 0, atbPhase: 'attack',
    cast: null, status: {}, hitAt: -10, actAt: -10, koAt: -10,
    actClip: null, actClipSpeed: null, actLunge: null, actWaveTimes: null,
    parryAt: -10, parryUntil: -10, parrySucceededAt: -10, parryWarnAt: -10,
    parryLocked: false, parryHit: false, parryChain: 0,
  };
}

export class Battle {
  constructor({ random = Math.random, emit = () => {}, effectDuration = null, audio = null } = {}) {
    this.random = random;
    this.emit = emit;
    this.effectDuration = effectDuration;
    this.audio = audio ?? null;
    this.speed = 1;
    this.tacticalSlowMoEnabled = false;
    this.tacticalSlowMoActive = false;
    this.auto = false;
    this.reset();
  }

  reset(progression = null, context = null) {
    this.mode = 'title';
    this.customRounds = null;
    this.progression = progression ?? null;
    this.battleContext = context ?? {};
    this.round = 0;
    this.paused = false;
    this.tacticalSlowMoActive = false;
    this.now = 0;
    this.combatTime = 0;
    this.hitStop = 0;
    this.nextWave = 0;
    this.waveClearedAt = -10;
    this.roundEnteredAt = -10;
    this.victoryAt = -10;
    this.nextWaveCurtain = null;
    this.transition = null;
    this.cutIn = null;
    this.spellFreeze = null;
    this.pendingEvents = [];
    this._nextEnemyId = 0;
    this.battleLog = [];
    this.expEarned = 0;
    this.masteryBaseEarned = 0;
    this.heroActions = {};
    this.itemDrops = {};
    this.victorySummary = null;
    for (const hero of this.heroes ?? []) {
      hero.actClip = null;
      hero.actClipSpeed = null;
      hero.actLunge = null;
      hero.actWaveTimes = null;
      hero.actTargetId = null;
      hero.parryAt = -10;
      hero.parryUntil = -10;
      hero.parrySucceededAt = -10;
      hero.parryWarnAt = -10;
      hero.parryLocked = false;
      hero.parryHit = false;
      hero.parryChain = 0;
      hero.barrierHp = 0;
      hero.barrierMax = 0;
    }
    this.banner = { name: 'Citadel of Ash', until: 0 };
    this.stats = { actions: 0, damage: 0, bossIce: 0 };
    this.loot = 0;
    this.gold = 0;
    this.lootDrops = { bag: 0, box: 0, silver: 0, gold: 0, items: [] };
    this.activeId = null;
    this.items = Object.fromEntries(Object.values(ITEMS).map(({ id, qty }) => [id, qty]));
    this.targetId = null;
    this.allyId = null;
    this.heroes = HEROES.slice(0, MAX_BATTLE_HEROES).map((spec, index) => {
      const progHero = this.progression?.heroes?.[spec.id];
      const lvl = Math.max(1, progHero?.level ?? 1);
      const bonusLevels = lvl - 1;
      const g = roleStatGrowth(spec);
      const scaledSpec = bonusLevels > 0 ? {
        ...spec,
        hp: spec.hp + Math.round(g.hp * bonusLevels),
        attack: spec.attack + Math.round(g.attack * bonusLevels),
        magic: spec.magic + Math.round(g.magic * bonusLevels),
        def: Math.min(0.75, spec.def + g.def * bonusLevels),
        res: Math.min(0.75, spec.res + g.res * bonusLevels),
      } : spec;
      return {
        ...makeUnit(scaledSpec, [.62, .65, .72, .55][index % 4]),
        level: lvl,
        loadout: { ...spec.loadout },
        sb: 0,
        arts: 0,
        charges: Object.fromEntries(spec.commands.filter((key) => ABILITIES[key].uses !== undefined)
          .map((key) => [key, ABILITIES[key].uses])),
      };
    });
    this.displayId = this.heroes[0]?.id ?? HEROES[0].id;
    this.enemies = [];
    this.syncAtbPhases();
  }

  computeAtbPhase(unit) {
    if (!unit || unit.hp <= 0) return 'attack';
    if (unit.commands) {
      if (!unit.cast) return 'attack';
      const move = ABILITIES[unit.cast.key];
      if (move?.cost > 0 || move?.folder === 'Soul Arts') return 'ult';
      if (unit.cast.key === 'attack' || unit.cast.key === 'defend') return 'attack';
      return 'cast';
    }
    if (unit.cast) {
      if (unit.cast.inferno || unit.cast.key === unit.ultimate) return 'ult';
      if (ENEMY_MOVES[unit.cast.key]?.magic) return 'cast';
      return 'attack';
    }
    return unit.breatheNext ? 'ult' : 'attack';
  }

  syncAtbPhases() {
    for (const hero of this.heroes ?? []) hero.atbPhase = this.computeAtbPhase(hero);
    for (const enemy of this.enemies ?? []) enemy.atbPhase = this.computeAtbPhase(enemy);
  }

  setHeroGear(heroId, slot, value) {
    const hero = this.heroes.find((unit) => unit.id === heroId);
    const list = DOLL_CATALOG[slot];
    if (!hero || !list?.some((item) => item.id === value)) return false;
    hero.loadout[slot] = value;
    return true;
  }

  get rounds() {
    return this.customRounds ?? ROUNDS;
  }

  startBattle(progression = null, context = null) {
    this.reset(progression, context);
    this.enterRound(1);
  }

  startSingleEncounter(roundConfig, initialVitals = null, progression = null, context = null) {
    this.reset(progression, context);
    this.customRounds = [roundConfig];
    if (initialVitals) {
      for (const hero of this.heroes) {
        const v = initialVitals[hero.id];
        if (!v) continue;
        if (typeof v.hp === 'number') hero.hp = Math.max(1, Math.min(hero.maxHp, Math.round(v.hp)));
        if (typeof v.mp === 'number') hero.mp = Math.max(0, Math.min(hero.maxMp, Math.round(v.mp)));
        if (typeof v.sb === 'number') {
          hero.sb = Math.max(0, Math.min(100, Math.round(v.sb)));
          hero.arts = Math.floor(hero.sb / 20);
        }
        if (v.loadout) {
          hero.loadout = { ...hero.loadout, ...v.loadout };
        }
      }
    }
    return this.enterRound(1);
  }

  getVitals() {
    const out = {};
    for (const hero of this.heroes) {
      out[hero.id] = {
        hp: hero.hp,
        maxHp: hero.maxHp,
        mp: hero.mp,
        maxMp: hero.maxMp,
        sb: hero.sb,
        arts: hero.arts,
        loadout: { ...hero.loadout },
      };
    }
    return out;
  }

  enterRound(round) {
    if (!Number.isInteger(round) || !this.rounds[round - 1]) return false;
    const fromWave = this.mode === 'wave' && Boolean(this.nextWaveCurtain);
    this.round = round;
    this.mode = 'battle';
    this.paused = false;
    this.cutIn = null;
    this.spellFreeze = null;
    this.hitStop = 0;
    this.nextWave = 0;
    this.roundEnteredAt = this.now;
    this.pendingEvents = [];
    this.battleLog = [];
    for (const hero of this.heroes ?? []) {
      hero.actClip = null;
      hero.actClipSpeed = null;
      hero.actLunge = null;
      hero.actWaveTimes = null;
      hero.actTargetId = null;
      hero.parryAt = -10;
      hero.parryUntil = -10;
      hero.parrySucceededAt = -10;
      hero.parryWarnAt = -10;
      hero.parryLocked = false;
      hero.parryHit = false;
      hero.parryChain = 0;
      hero.barrierHp = 0;
      hero.barrierMax = 0;
    }
    this._nextEnemyId = this.rounds[round - 1].enemies.length;
    this.enemies = this.rounds[round - 1].enemies.map((spec, index) =>
      this.createEnemyUnit(spec, 'enemy-' + index, {
        initialAtb: spec.boss ? .28 : .16 + index * .19,
        spawnTime: null,
      }));
    this.targetId = this.enemies[0].id;
    const isBoss = this.enemies.some((unit) => unit.boss);
    const label = this.customRounds
      ? (this.rounds[round - 1].name ?? (isBoss ? 'BOSS ENCOUNTER' : 'ENCOUNTER'))
      : (isBoss ? 'BOSS ROUND' : 'ROUND ' + round + '/' + this.rounds.length);
    const transitionKind = (fromWave || round > 1) ? 'round' : 'entry';
    const transitionRealDur = transitionKind === 'entry' ? 0.75 : 0.65;
    this.transition = {
      kind: transitionKind,
      startedAt: this.now,
      duration: transitionRealDur * GAME_TIME_SCALE,
      realDuration: transitionRealDur,
      round,
      totalRounds: this.rounds.length,
      isBoss,
    };
    if (!fromWave) {
      // Crisp brief Dark Curtain lift when starting Round 1 or jumping to a round directly
      this.nextWaveCurtain = {
        startAt: this.now - 0.14,
        peakInAt: this.now - 0.04,
        swapAt: this.now,
        liftAt: this.now + 0.12,
        endAt: this.now + 0.34,
        label,
        isBoss,
        kind: transitionKind,
      };
    }
    this.setBanner(label, 1.25, 'round');
    this.emit({ type: 'round' });
    this.emit({ type: 'sound', name: 'transition' });
    this.audio?.play?.('transition');
    this.selectReady();
    this.syncAtbPhases();
    return true;
  }

  createEnemyUnit(spec, id, { initialAtb = 0.15, spawnTime = null } = {}) {
    const baseUnit = makeUnit(spec, initialAtb);
    const maxPoise = computeMaxPoise(baseUnit);
    return {
      ...baseUnit,
      id,
      turn: 0,
      enraged: false,
      breatheNext: false,
      maxPoise,
      poise: maxPoise,
      brokenRemaining: 0,
      brokenDuration: 0,
      brokenAt: -10,
      interruptedAt: -10,
      spawnTime,
      charges: Object.fromEntries(
        (spec.ai ?? []).filter((key) => ENEMY_MOVES[key]?.uses !== undefined)
          .map((key) => [key, ENEMY_MOVES[key].uses]),
      ),
    };
  }

  findSummonSlot(caster = null) {
    const living = live(this.enemies);
    const isSlotOpen = (cand) => living.every((other) => {
      const minDist = other.boss ? 72 : 48;
      return Math.hypot(cand.wideX - other.wideX, (cand.wideY - other.wideY) * 1.4) >= minDist;
    });

    // 1) Reuse a defeated non-boss enemy's slot if unoccupied
    for (const dead of this.enemies) {
      if (dead.hp > 0 || dead.boss) continue;
      const cand = { x: dead.x, y: dead.y, wideX: dead.wideX, wideY: dead.wideY };
      if (isSlotOpen(cand)) return cand;
    }

    // 2) Pick a clean open flank/front slot relative to the caster within enemy formation bounds
    const cx = caster?.wideX ?? 96;
    const cy = caster?.wideY ?? 198;
    const px = caster?.x ?? 60;
    const py = caster?.y ?? 296;
    const clampWideX = (v) => Math.max(58, Math.min(244, Math.round(v)));
    const clampWideY = (v) => Math.max(156, Math.min(232, Math.round(v)));
    const clampX = (v) => Math.max(48, Math.min(118, Math.round(v)));
    const clampY = (v) => Math.max(244, Math.min(348, Math.round(v)));

    const candidates = [
      { wideX: clampWideX(Math.max(176, cx + 82)), wideY: clampWideY(cy - 32), x: clampX(px + 28), y: clampY(py - 48) },
      { wideX: clampWideX(Math.max(226, cx + 140)), wideY: clampWideY(cy + 26), x: clampX(px + 48), y: clampY(py + 44) },
      { wideX: 108, wideY: 168, x: 58, y: 254 },
      { wideX: 108, wideY: 224, x: 58, y: 340 },
      { wideX: 196, wideY: 198, x: 98, y: 300 },
      { wideX: 68, wideY: 182, x: 52, y: 274 },
      { wideX: 68, wideY: 222, x: 52, y: 332 },
    ];
    const open = candidates.find(isSlotOpen);
    if (open) return open;

    // Fallback: pick candidate with maximum clearance from all living enemies
    let best = candidates[0];
    let bestClearance = -1;
    for (const cand of candidates) {
      const clearance = living.reduce(
        (minD, other) => Math.min(minD, Math.hypot(cand.wideX - other.wideX, (cand.wideY - other.wideY) * 1.4)),
        Infinity,
      );
      if (clearance > bestClearance) {
        bestClearance = clearance;
        best = cand;
      }
    }
    return best;
  }

  summonEnemy(templateKey, opts = {}) {
    const tpl = ENEMY_TEMPLATES[templateKey];
    if (!tpl) return null;
    const living = live(this.enemies);
    const maxAlive = opts.maxAlive ?? 3;
    const maxSummoned = opts.maxSummoned ?? 2;
    if (living.length >= maxAlive || living.filter((e) => e.summoned).length >= maxSummoned) return null;
    const slot = opts.slot ?? this.findSummonSlot(opts.caster ?? null);
    const id = 'enemy-' + (this._nextEnemyId++);
    const spec = {
      ...tpl,
      ...(opts.hp !== undefined ? { hp: opts.hp } : {}),
      key: templateKey,
      x: slot.x,
      y: slot.y,
      wideX: slot.wideX,
      wideY: slot.wideY,
    };
    const unit = this.createEnemyUnit(spec, id, {
      initialAtb: opts.initialAtb ?? 0.15,
      spawnTime: this.now,
    });
    unit.summoned = true;
    this.enemies.push(unit);
    if (!live(this.enemies).some((enemy) => enemy.id === this.targetId)) {
      this.targetId = unit.id;
    }
    const fx = opts.effect;
    if (fx) {
      if (fx.startsWith('hit-')) {
        this.emit({ type: 'hitEffect', target: unit, effect: fx, ox: 0, oy: 0, flip: false, heavy: true });
      } else {
        this.showEffect(opts.caster ?? unit, [unit], { effect: fx });
      }
    }
    this.syncAtbPhases();
    this.emit({ type: 'summon', actor: opts.caster ?? null, target: unit });
    return unit;
  }

  resolveSummon(caster, summonCfg) {
    if (!caster || caster.hp <= 0 || this.mode !== 'battle' || !summonCfg?.pool?.length) return [];
    const count = summonCfg.count ?? 1;
    const maxAlive = summonCfg.maxAlive ?? 3;
    const maxSummoned = summonCfg.maxSummoned ?? 2;
    const spawned = [];
    for (let i = 0; i < count; i++) {
      const living = live(this.enemies);
      if (living.length >= maxAlive || living.filter((e) => e.summoned).length >= maxSummoned) {
        if (i === 0) {
          const fullMsg = `${caster.name}'s Rift surges — battlefield full!`;
          this.battleLog?.push(fullMsg);
          this.setBanner(fullMsg, 1.15, 'danger');
          this.emit({ type: 'log', message: fullMsg });
        }
        break;
      }
      const tplKey = summonCfg.pool[Math.floor(this.random() * summonCfg.pool.length)];
      const unit = this.summonEnemy(tplKey, {
        caster,
        maxAlive,
        maxSummoned,
        effect: summonCfg.effect,
      });
      if (!unit) break;
      spawned.push(unit);
      const msg = `${caster.name} summons ${unit.name} from the Rift!`;
      this.battleLog?.push(msg);
      this.setBanner(msg, 1.35, 'danger');
      this.emit({ type: 'log', message: msg });
    }
    return spawned;
  }

  triggerRound(round) {
    if (!Number.isInteger(round) || !this.rounds[round - 1]) return false;
    if (this.mode !== 'battle') this.reset();
    for (const hero of this.heroes) this.cancelCast(hero);
    return this.enterRound(round);
  }

  setSpeed(speed) {
    const n = Number(speed);
    if (!Number.isFinite(n)) return this.speed;
    const clamped = Math.max(0.5, Math.min(1.5, n));
    this.speed = Math.round(clamped * 10) / 10;
    return this.speed;
  }

  cycleSpeed() {
    const steps = SPEEDS.length ? SPEEDS : [0.5, 1, 1.5];
    const next = steps.find((s) => s > this.speed + 0.01) ?? steps[0];
    return this.setSpeed(next);
  }

  setTacticalSlowMoEnabled(value) {
    this.tacticalSlowMoEnabled = Boolean(value);
    if (!this.tacticalSlowMoEnabled) this.tacticalSlowMoActive = false;
    return this.tacticalSlowMoEnabled;
  }

  setTacticalSlowMoActive(value) {
    this.tacticalSlowMoActive = Boolean(value) &&
      this.tacticalSlowMoEnabled &&
      this.mode === 'battle' &&
      !this.paused &&
      !this.cutIn &&
      !this.spellFreeze;
    return this.tacticalSlowMoActive;
  }

  setPaused(value) {
    this.paused = Boolean(value) && ['battle', 'wave'].includes(this.mode);
    return this.paused;
  }

  toggleAuto() {
    this.auto = !this.auto;
    return this.auto;
  }

  get stage() {
    return this.rounds[Math.max(0, this.round - 1)].stage;
  }

  get activeHero() {
    return this.heroes.find((hero) => hero.id === this.activeId);
  }

  get displayHero() {
    return this.activeHero ?? this.heroes.find((hero) => hero.id === this.displayId);
  }

  selectReady(after, dir = 1) {
    const index = this.heroes.findIndex((hero) => hero.id === after);
    const len = this.heroes.length;
    if (!len) {
      this.activeId = null;
      return;
    }
    const step = dir >= 0 ? 1 : -1;
    const start = index >= 0 ? index : (step > 0 ? -1 : 0);
    for (let offset = 1; offset <= len; offset++) {
      const idx = ((start + offset * step) % len + len) % len;
      const hero = this.heroes[idx];
      if (!ready(hero)) continue;
      this.activeId = hero.id;
      this.displayId = hero.id;
      return;
    }
    this.activeId = null;
    if (this.displayHero?.hp <= 0) this.displayId = live(this.heroes)[0]?.id ?? this.displayId;
  }

  skip(dir = 1) {
    if (!this.interactive || !this.activeHero) return false;
    const previous = this.activeId;
    this.selectReady(previous, dir);
    return previous !== this.activeId;
  }

  selectHero(heroId) {
    if (!this.interactive || this.auto) return false;
    const hero = this.heroes.find((unit) => unit.id === heroId);
    if (!ready(hero)) return false;
    this.activeId = hero.id;
    this.displayId = hero.id;
    return true;
  }

  get interactive() {
    return this.mode === 'battle' && !this.paused && !this.cutIn && !this.spellFreeze;
  }

  startSpellFreeze(action, move) {
    let measured = 0;
    if (typeof this.effectDuration === 'function') {
      try { measured = Number(this.effectDuration(action)) || 0; } catch { measured = 0; }
    }
    const base = measured > 0 ? measured : fallbackFreezeDuration(action, move);
    const waveTail = move?.waveTimes?.length
      ? (move.waveTimes[move.waveTimes.length - 1] + .35) * GAME_TIME_SCALE
      : move?.randomMeteors?.length
        ? (0.66 + ((move.randomMeteors[1] ?? move.randomMeteors[0]) - 1) * 0.27 + 0.30 + 0.35) * GAME_TIME_SCALE
        : 0;
    const seqSteps = Array.isArray(action?.fxSequence) ? action.fxSequence : [];
    const mainSeqSteps = seqSteps.filter((s) => !String(s.effect || '').startsWith('after-'));
    const tailPool = mainSeqSteps.length ? mainSeqSteps : seqSteps;
    const seqTail = tailPool.length
      ? Math.max(...tailPool.map((s) => ((s.t ?? 0) + (s.dur ?? 1.0)) * GAME_TIME_SCALE))
      : 0;
    const duration = Math.min(5, Math.max(.4, base, waveTail, seqTail));
    const until = this.now + duration;
    if (!this.spellFreeze || until > this.spellFreeze.until) {
      this.spellFreeze = {
        start: this.now,
        until,
        duration,
        label: move?.name ?? '',
      };
    }
  }

  target(id) {
    if (!this.interactive) return false;
    if (live(this.enemies).some((unit) => unit.id === id)) {
      this.targetId = id;
      return true;
    }
    if (this.heroes.some((unit) => unit.id === id)) {
      this.allyId = this.allyId === id ? null : id;
      return true;
    }
    return false;
  }

  canParry(hero) {
    return Boolean(
      hero && this.mode === 'battle' && !this.paused && !this.cutIn &&
      hero.hp > 0 && !hero.parryLocked && hero.parryUntil <= this.now
    );
  }

  parry(heroId) {
    const hero = this.heroes.find((unit) => unit.id === heroId);
    if (!this.canParry(hero)) return false;
    hero.parryAt = this.now;
    hero.parryUntil = this.now + PARRY_WINDOW_B;
    hero.parryHit = false;
    this.emit({ type: 'sound', name: 'parry-stance' });
    return true;
  }

  warnParryTargets(targets) {
    for (const hero of targets) {
      if (hero && hero.hp > 0) hero.parryWarnAt = this.now;
    }
  }

  tryParryHit(enemy, hero) {
    if (!hero || hero.hp <= 0 || hero.parryUntil < this.now) return false;
    hero.parryHit = true;
    hero.parryUntil = -10;
    hero.parrySucceededAt = this.now;
    hero.parryLocked = false;
    hero.parryChain = (hero.parryChain ?? 0) + 1;
    this.gain(hero, PARRY_ARTS_GAIN);
    this.emit({
      type: 'popup',
      target: hero,
      value: 'PARRY!',
      tag: '+1 ARTS',
      parry: true,
      life: 0.72,
    });
    this.showEffect(enemy, [hero], { effect: 'guard-block' });
    this.emit({ type: 'sound', name: 'parry', chain: hero.parryChain });
    this.hitStop = Math.max(this.hitStop, 0.055);
    this.emit({ type: 'shake', strength: 1.6, dirX: 1, heavy: false, target: hero });
    this.chipPoise(enemy, POISE_PARRY_CHIP, 'parry');
    return true;
  }

  chipPoise(enemy, amount, source = '') {
    if (!enemy || enemy.hp <= 0 || !enemy.maxPoise || enemy.brokenRemaining > 0 || !(amount > 0)) return false;
    enemy.poise = Math.max(0, enemy.poise - amount);
    if (enemy.poise <= 0) {
      this.triggerPoiseBreak(enemy, source);
      return true;
    }
    return false;
  }

  triggerPoiseBreak(enemy, source = '') {
    if (!enemy || enemy.hp <= 0 || !enemy.maxPoise) return;
    enemy.poise = 0;
    enemy.brokenDuration = enemy.boss ? POISE_BREAK_BOSS_SEC : POISE_BREAK_ELITE_SEC;
    enemy.brokenRemaining = enemy.brokenDuration;
    enemy.brokenAt = this.now;
    let hadCast = false;
    if (enemy.cast) {
      hadCast = true;
      enemy.cast = null;
      enemy.interruptedAt = this.now;
    }
    enemy.breatheNext = false;
    enemy.atb = 0;
    this.hitStop = Math.max(this.hitStop, 0.095);
    this.emit({ type: 'shake', strength: 5.5, dirX: -1, heavy: true, target: enemy });
    this.emit({ type: 'sound', name: 'stagger-break' });
    this.emit({
      type: 'hitEffect',
      target: enemy,
      effect: 'hit-sovereign-1',
      ox: 0,
      oy: 0,
      flip: false,
      heavy: true,
    });
    this.setBanner(hadCast ? 'CAST INTERRUPTED \u00b7 POISE BROKEN!' : 'POISE BROKEN \u00b7 EXPOSED!', 1.35, 'break');
    this.emit({
      type: 'popup',
      target: enemy,
      value: 'BREAK!',
      tag: 'EXPOSED +40%',
      delay: 0.04,
      offset: 12,
      life: 0.95,
    });
  }

  cycleTarget() {
    if (!this.interactive) return;
    const enemies = live(this.enemies);
    const index = enemies.findIndex((enemy) => enemy.id === this.targetId);
    if (enemies.length) this.targetId = enemies[(index + 1) % enemies.length].id;
  }

  canUse(hero, key) {
    const move = ABILITIES[key];
    const mpCost = abilityMpCost(key, move);
    return !!move && !!hero && ready(hero) && hero.commands.includes(key) &&
      hero.mp >= mpCost &&
      (move.cost === undefined || hero.sb >= move.cost) &&
      (move.uses === undefined || hero.charges[key] > 0);
  }

  command(key) {
    if (!this.interactive || this.auto || !this.canUse(this.activeHero, key)) return false;
    this.queue(this.activeHero, key);
    return true;
  }

  itemTargets(item, hero) {
    const allies = live(this.heroes);
    if (item.kind === 'aegis') return allies;
    const eligible = item.kind === 'revive' ? this.heroes.filter((unit) => !unit.hp)
      : item.kind === 'restore' ? allies.filter((unit) =>
        unit.mp < unit.maxMp || Object.entries(unit.charges).some(([key, uses]) => uses < ABILITIES[key].uses))
      : allies.filter((unit) => unit.hp < unit.maxHp);
    const selected = eligible.find((unit) => unit.id === this.allyId);
    const fallback = item.kind === 'heal' ? weakest(eligible) : eligible.find((unit) => unit === hero) ?? eligible[0];
    return selected || fallback ? [selected ?? fallback] : [];
  }

  canUseItem(hero, key) {
    return Boolean(hero && this.interactive && !this.auto && ready(hero) && this.items[key] > 0 &&
      this.itemTargets(ITEMS[key], hero).length);
  }

  useItem(key) {
    const hero = this.activeHero;
    if (!this.canUseItem(hero, key)) return false;
    const item = ITEMS[key];
    const targets = this.itemTargets(item, hero);
    this.items[key]--;
    this.stats.actions++;
    this.heroActions[hero.id] = (this.heroActions[hero.id] ?? 0) + 1;
    this.allyId = null;
    hero.atb = 0;
    hero.actAt = this.now;
    hero.parryLocked = false;
    delete hero.status.guard;
    const effectName = item.kind === 'aegis' ? 'heal-aoe' : 'heal';
    const timing = resolveMoveTiming({ effect: effectName }, effectName);
    const hitDelay = timing.hitDelay ?? 0;
    const applyItem = () => {
      for (const target of targets) {
        if (item.kind === 'revive') {
          if (target.hp <= 0) {
            this.heal(target, Math.max(1, Math.round(target.maxHp * item.power / 100)));
            target.koAt = -10;
            target.parryLocked = false;
            target.parryUntil = -10;
            target.atb = Math.max(target.atb, 0.25);
          }
          continue;
        }
        if (target.hp <= 0) continue;
        if (item.kind === 'aegis') this.applyStatus(target, 'aegis', item.power);
        if (item.kind === 'heal') this.heal(target, item.power);
        if (item.kind === 'restore') {
          const mpGain = Math.max(60, Math.round(target.maxMp * 0.5));
          const restoredMp = Math.min(mpGain, target.maxMp - target.mp);
          target.mp += restoredMp;
          if (restoredMp > 0) this.emit({ type: 'popup', target, value: '+' + restoredMp + ' MP', heal: true });
          for (const cKey of Object.keys(target.charges)) {
            target.charges[cKey] = Math.min(ABILITIES[cKey].uses, target.charges[cKey] + item.power);
          }
        }
      }
    };
    this.setBanner(item.name);
    this.showEffect(hero, targets, { effect: effectName, sound: 'heal', party: item.kind === 'aegis' });
    if (hitDelay > 0) {
      this.pendingEvents.push({
        at: this.now + hitDelay * GAME_TIME_SCALE,
        run: applyItem,
      });
    } else {
      applyItem();
    }
    this.selectReady(hero.id);
    this.syncAtbPhases();
    return true;
  }

  queue(hero, key, chosen) {
    const move = ABILITIES[key];
    const mpCost = abilityMpCost(key, move);
    const fallen = move.revive ? this.heroes.filter((unit) => unit.hp <= 0) : [];
    const target = move.target === 'self' ? hero : move.target === 'ally'
      ? chosen
        ?? (move.revive ? fallen.find((unit) => unit.id === this.allyId) ?? fallen[0] : null)
        ?? live(this.heroes).find((unit) => unit.id === this.allyId)
        ?? weakest(this.heroes)
      : chosen ?? live(this.enemies).find((unit) => unit.id === this.targetId);
    if (move.target === 'ally' && !chosen) this.allyId = null;
    if (move.uses !== undefined) hero.charges[key]--;
    if (mpCost) hero.mp = Math.max(0, hero.mp - mpCost);
    if (move.cost) {
      hero.sb = Math.max(0, hero.sb - move.cost);
      hero.arts = Math.min(10, hero.sb / 20);
    }
    if (move.kind !== 'guard') delete hero.status.guard;
    hero.cast = { key, targetId: target?.id, remaining: move.cast, duration: move.cast };
    hero.atb = 0;
    hero.atbPhase = this.computeAtbPhase(hero);
    if (move.cost > 0) {
      this.emit({ type: 'sound', name: 'soul-charge' });
      this.audio?.play?.('soul-charge');
    }
    if (hero.id === this.activeId) this.selectReady(hero.id);
    this.emit({ type: 'sound', name: 'select' });
  }

  cancelCast(hero) {
    if (!hero.cast) return;
    const move = ABILITIES[hero.cast.key];
    const { uses, cost } = move;
    const mpCost = abilityMpCost(hero.cast.key, move);
    if (uses) hero.charges[hero.cast.key]++;
    if (mpCost) hero.mp = Math.min(hero.maxMp, hero.mp + mpCost);
    if (cost) this.gain(hero, cost);
    hero.cast = null;
    if (hero.hp > 0) hero.atb = 1;
    hero.atbPhase = this.computeAtbPhase(hero);
  }

  autoTurn(hero) {
    const use = (key) => this.canUse(hero, key);
    const allies = live(this.heroes);
    const wounded = weakest(allies);
    const enemies = live(this.enemies);
    const focus = enemies.find((unit) => unit.id === this.targetId) ?? enemies[0];
    const fallenAlly = this.heroes.find((unit) => unit.hp <= 0);
    if (fallenAlly && use('holy_revival')) return this.queue(hero, 'holy_revival', fallenAlly);
    if (hero.id === 'lyra') {
      if (use('sb_lyra') && (allies.filter((unit) => health(unit) < .7).length >= 2 ||
          health(wounded) < .3)) return this.queue(hero, 'sb_lyra');
      if (use('curaga') && health(wounded) < .55) return this.queue(hero, 'curaga', wounded);
      const recipient = [...allies].reverse().find((unit) =>
        ['sera', 'kael'].includes(unit.id) && !active(unit, 'haste', this.combatTime));
      if (use('haste') && recipient) return this.queue(hero, 'haste', recipient);
    }
    const soul = hero.souls.find(use);
    if (hero.id !== 'lyra' && use(soul) && (this.round === this.rounds.length || enemies.length > 1 || focus.hp > 1100)) {
      return this.queue(hero, soul, focus);
    }

    if (focus.enraged && use('power_break') && !active(focus, 'powerBreak', this.combatTime)) {
      return this.queue(hero, 'power_break', focus);
    }
    const counters = hero.skills.filter((key) => ABILITIES[key].elements?.length && use(key));
    for (const key of counters) {
      const target = [focus, ...enemies.filter((unit) => unit !== focus)]
        .find((unit) => affinity(ABILITIES[key], unit)[1] > 1);
      if (target) return this.queue(hero, key, target);
    }

    if (focus.boss && use('aegis_guard') &&
        !allies.every((unit) => active(unit, 'aegis', this.combatTime))) {
      return this.queue(hero, 'aegis_guard');
    }
    if (use('power_break') && !active(focus, 'powerBreak', this.combatTime) && (focus.boss || focus.hp > 2400)) {
      return this.queue(hero, 'power_break', focus);
    }
    if (use('armor_break') && !active(focus, 'armorBreak', this.combatTime) && focus.hp > 1550) {
      return this.queue(hero, 'armor_break', focus);
    }
    const conservingIce = this.round < this.rounds.length && counters.every((key) => ABILITIES[key].elements.includes('Ice'));
    const fallback = [counters.length && !conservingIce ? counters[0] : 'attack', ...hero.commands].find(use);
    if (fallback) return this.queue(hero, fallback, focus);
    hero.atb = 0;
    this.selectReady(hero.id);
  }

  setBanner(name, duration = 1.05, style = '') {
    this.banner = { name, until: this.now + duration, style };
  }

  gain(hero, amount) {
    hero.sb = Math.min(300, hero.sb + amount);
    hero.arts = Math.min(10, hero.sb / 20);
  }

  applyStatus(unit, status, duration = 15) {
    unit.status[status] = this.combatTime + duration;
    if (status === 'regen') unit.regenTick = this.combatTime + 2;
    if (status === 'burn') unit.burnTick = this.combatTime + 3.0;
  }

  absorbWithBarrier(hero, damage) {
    if (!active(hero, 'iceBarrier', this.combatTime) || (hero.barrierHp ?? 0) <= 0) return damage;
    const taken = Math.min(hero.barrierHp, damage);
    hero.barrierHp -= taken;
    const rem = damage - taken;
    if (rem === 0) {
      this.emit({ type: 'popup', target: hero, value: 'BARRIER', heal: true });
    }
    if (hero.barrierHp <= 0) {
      delete hero.status.iceBarrier;
      hero.barrierHp = 0;
      this.emit({ type: 'popup', target: hero, value: 'SHATTER!', delay: rem > 0 ? 0.16 : 0, offset: 14 });
      this.emit({ type: 'hitEffect', target: hero, effect: 'hit-ice-crack', ox: 0, oy: -4, flip: false, heavy: true });
    }
    return rem;
  }

  showEffect(actor, targets, action) {
    if (action.chargeEffect) this.emit({
      type: 'effect', actor, targets: [actor], effect: action.chargeEffect,
      isSingleTarget: true, delay: 0, group: false,
      color: action.color, tintStrength: action.tintStrength ?? 0, hueShift: action.hueShift ?? 0,
    });
    const hasSeq = Array.isArray(action.fxSequence) && action.fxSequence.length > 0;
    if (action.effect && (!hasSeq || !action.fxSequence.some((s) => s.effect === action.effect))) {
      this.emit({
        type: 'effect', actor, targets, effect: action.effect, extra: action.extra,
        isSingleTarget: action.target !== 'allEnemies' && action.target !== 'party' && targets.length <= 1,
        waveTimes: action.waveTimes,
        delay: action.effectDelay ?? action.delay ?? 0,
        group: action.party || action.target === 'party' || action.target === 'allEnemies',
        color: action.color,
        tintStrength: action.tintStrength ?? 0,
        hueShift: action.hueShift ?? 0,
      });
    }
    if (hasSeq) {
      for (const step of action.fxSequence) {
        const stepTargets = step.anchor === 'caster'
          ? [actor]
          : (targets?.length ? targets : [actor]);
        const targetGroups = step.perTarget ? stepTargets.map((t) => [t]) : [stepTargets];
        targetGroups.forEach((grp, idx) => {
          this.emit({
            type: 'effect',
            actor,
            targets: grp,
            effect: step.effect,
            isSingleTarget: Boolean(step.perTarget) || step.anchor === 'caster' || (action.target !== 'allEnemies' && action.target !== 'party' && grp.length <= 1),
            waveTimes: action.waveTimes,
            delay: ((step.t ?? 0) + (step.stagger ?? 0) * idx) * GAME_TIME_SCALE,
            ox: step.ox ?? 0,
            oy: step.oy ?? 0,
            flip: step.flip,
            scale: step.scale ?? 1,
            palette: step.palette,
            dur: step.dur,
            fadeOut: step.fadeOut,
            group: !step.perTarget && step.anchor !== 'caster' && (action.party || action.target === 'party' || action.target === 'allEnemies'),
            color: action.color,
            tintStrength: action.tintStrength ?? 0,
            hueShift: action.hueShift ?? 0,
          });
        });
      }
    }
    if (action.sound && !(action.clip && action.waveTimes?.length)) this.emit({ type: 'sound', name: action.sound });
  }

  heal(target, amount, tag = '') {
    const restored = Math.min(amount, target.maxHp - target.hp);
    target.hp += restored;
    if (restored) this.emit({ type: 'popup', target, value: '+' + restored, tag, heal: true });
  }

  hurt(target, amount, tag = '', hits = 1) {
    target.hp = Math.max(0, target.hp - amount);
    target.hitAt = this.now;
    if (hits > 1) {
      let rem = amount;
      for (let index = 0; index < hits; index++) {
        const isLast = index === hits - 1;
        const share = isLast
          ? rem
          : Math.max(1, Math.min(rem - (hits - 1 - index), Math.round((amount / hits) * (.88 + this.random() * .24))));
        rem -= share;
        this.emit({
          type: 'popup', target, value: share,
          tag: index === 0 ? tag : '', delay: index * .11, offset: index * 10,
        });
      }
      if (amount > 0) {
        this.emit({
          type: 'popup', target, value: amount, total: true,
          delay: (hits - 1) * .11 + .22,
        });
      }
    } else {
      this.emit({ type: 'popup', target, value: amount, tag, delay: 0, offset: 0 });
    }
    if (target.hp) return;
    target.koAt = this.now;
    target.atb = 0;
    if (target.commands) this.cancelCast(target);
    else {
      target.cast = null;
      target.brokenRemaining = 0;
      target.brokenDuration = 0;
      this.awardEnemyLoot(target);
    }
  }

  awardEnemyLoot(enemy) {
    if (!enemy || enemy.lootAwarded) return;
    enemy.lootAwarded = true;
    const lootTier = enemy.loot ?? 1;
    this.loot += lootTier;

    let gold = 0;
    let tiers = [];
    if (enemy.boss) {
      gold = 260 + Math.floor(this.random() * 161);
      tiers = ['gold', 'silver', 'box'];
    } else if (lootTier >= 3) {
      gold = 95 + Math.floor(this.random() * 61);
      tiers = ['silver', 'box'];
      const roll = this.random();
      if (roll < 0.1) tiers[1] = 'gold';
      else if (roll < 0.2) tiers.push('bag');
    } else if (lootTier === 2) {
      gold = 48 + Math.floor(this.random() * 38);
      tiers = ['box', 'bag'];
      if (this.random() < 0.22) tiers[0] = 'silver';
    } else {
      gold = 22 + Math.floor(this.random() * 24);
      const roll = this.random();
      if (roll < 0.15) tiers = ['bag', 'bag'];
      else if (roll < 0.3) tiers = ['box'];
      else tiers = ['bag'];
    }

    const pickIcon = (pool) => pool[Math.floor(this.random() * pool.length)];
    const containers = tiers.map((tier) => {
      if (tier === 'gold') return { tier, label: 'ROYAL', itemIcon: 'relic' };
      if (tier === 'silver') return { tier, label: 'SILVER', itemIcon: pickIcon(['scroll', 'mana', 'relic']) };
      if (tier === 'box') return { tier, label: 'CHEST', itemIcon: pickIcon(['potion', 'mana', 'scroll']) };
      return { tier: 'bag', label: 'POUCH', itemIcon: pickIcon(['potion', 'mana']) };
    });

    this.gold += gold;
    this.expEarned += getEnemyExp(enemy);
    this.masteryBaseEarned += getEnemyMastery(enemy);
    for (const itemId of getEnemyDrops(enemy, () => this.random())) {
      this.itemDrops[itemId] = (this.itemDrops[itemId] ?? 0) + 1;
    }
    for (const c of containers) {
      this.lootDrops[c.tier] = (this.lootDrops[c.tier] ?? 0) + 1;
      this.lootDrops.items.push(c.itemIcon);
    }

    this.emit({
      type: 'loot',
      enemy,
      x: enemy.wideX ?? enemy.x ?? 120,
      y: enemy.wideY ?? enemy.y ?? 200,
      gold,
      containers,
    });
  }

  pickRandomHitFx(pool, lastPicked) {
    if (!pool?.length) return null;
    if (pool.length === 1) return pool[0];
    const choices = pool.filter((id) => id !== lastPicked);
    return choices[Math.floor(this.random() * choices.length)] ?? pool[0];
  }

  applySteal(actor, enemy) {
    if (!enemy) return;
    if (!enemy.pilfered) {
      enemy.pilfered = true;
      const tierPool = enemy.boss
        ? ['phoenix_down', 'ether', 'aegis_tonic']
        : ((enemy.maxHp || 0) >= 2800 || (enemy.loot || 0) >= 3)
          ? ['hi_potion', 'ether']
          : ['hi_potion', 'potion'];
      let key = tierPool[Math.floor(this.random() * tierPool.length)];
      if (!ITEMS[key] || ITEMS[key].kind === 'material') {
        key = Object.keys(ITEMS).find((id) => ITEMS[id]?.kind !== 'material');
      }
      if (key && ITEMS[key]) {
        this.items[key] = (this.items[key] || 0) + 1;
        this.itemDrops[key] = (this.itemDrops[key] ?? 0) + 1;
        this.emit({ type: 'steal', actor, target: enemy, itemKey: key, label: 'Stole ' + ITEMS[key].name + ' x1' });
        return;
      }
    }
    const amt = Math.min(400, Math.max(150, Math.round(140 + (enemy.maxHp || 1000) * 0.04)));
    this.gold += amt;
    this.emit({ type: 'steal', actor, target: enemy, gold: amt, label: 'Stole ' + amt + ' G' });
  }

  scheduleWaveHeal(hero, targets, move) {
    const times = move.waveTimes;
    const weights = move.waveWeights ?? times.map(() => 1 / times.length);
    const wSum = weights.reduce((s, w) => s + w, 0) || 1;
    const normW = weights.map((w) => w / wSum);
    const t0 = this.now;
    const states = targets.map((target) => ({ target, total: 0, hits: 0, lastFx: null, planned: move.heal ?? 0, revived: false }));

    times.forEach((sec, wi) => {
      const isLast = wi === times.length - 1;
      const at = t0 + sec * GAME_TIME_SCALE;
      this.pendingEvents.push({
        at,
        run: () => {
          let anyRestored = false;
          for (const st of states) {
            const { target } = st;
            if (target.hp <= 0) {
              if (!move.revive) continue;
              const reviveHp = Math.max(1, Math.round(target.maxHp * move.revive / 100));
              const restored = Math.min(reviveHp, target.maxHp - target.hp);
              target.hp += restored;
              target.koAt = -10;
              target.atb = Math.max(target.atb, 0.25);
              st.total += restored;
              st.hits++;
              st.revived = true;
              anyRestored = true;
              if (move.status) this.applyStatus(target, move.status, move.duration);
              if (restored > 0) {
                this.emit({ type: 'popup', target, value: '+' + restored, tag: 'REVIVE!', heal: true, offset: 0, life: .62 });
              }
              const fx = (wi === 0 && move.hitFx?.includes('hit-revival-3'))
                ? 'hit-revival-3'
                : this.pickRandomHitFx(move.hitFx, st.lastFx);
              if (fx) {
                st.lastFx = fx;
                this.emit({
                  type: 'hitEffect', target, effect: fx,
                  ox: Math.round((this.random() - .5) * 8),
                  oy: Math.round((this.random() - .5) * 6),
                  flip: this.random() < .5,
                  heavy: true,
                });
              }
              continue;
            }
            if (wi === 0 && move.status) this.applyStatus(target, move.status, move.duration);
            if (st.planned <= 0) continue;
            const rawShare = (!st.revived && isLast)
              ? Math.max(1, st.planned - st.total)
              : Math.max(1, Math.round(st.planned * normW[wi] * (.96 + this.random() * .08)));
            const restored = Math.min(rawShare, target.maxHp - target.hp);
            target.hp += restored;
            st.total += restored;
            st.hits++;
            anyRestored = true;
            if (restored > 0) {
              this.emit({ type: 'popup', target, value: '+' + restored, heal: true, offset: (wi % 3) * 10, life: .52 });
            }
            const wavePool = move.waveHitFx?.[wi]?.length
              ? move.waveHitFx[wi]
              : (move.hitFx?.length ? move.hitFx : null);
            const fx = move.sequentialHitFx && !move.waveHitFx?.[wi]?.length && wavePool?.length
              ? wavePool[Math.min(wi, wavePool.length - 1)]
              : this.pickRandomHitFx(wavePool, st.lastFx);
            if (fx) {
              st.lastFx = fx;
              this.emit({
                type: 'hitEffect', target, effect: fx,
                ox: Math.round((this.random() - .5) * 8),
                oy: Math.round((this.random() - .5) * 6),
                flip: this.random() < .5,
                heavy: isLast,
                palette: move.hitFxPalette,
              });
            }
          }
          if (move.sound && (wi > 0 || (move.revive && anyRestored))) this.emit({ type: 'sound', name: move.sound });
        },
      });
    });

    const totalAt = t0 + (times[times.length - 1] + .24) * GAME_TIME_SCALE;
    this.pendingEvents.push({
      at: totalAt,
      run: () => {
        for (const st of states) {
          if (st.hits >= 2 && st.total > 0 && st.target.hp > 0) {
            this.emit({ type: 'popup', target: st.target, value: '+' + st.total, heal: true, total: true });
          }
        }
      },
    });
  }

  scheduleWaveBuff(hero, targets, move) {
    const times = move.waveTimes;
    const t0 = this.now;
    const lastFx = new WeakMap();

    if (Array.isArray(move.shakes)) {
      for (const [sec, strength] of move.shakes) {
        this.pendingEvents.push({
          at: t0 + sec * GAME_TIME_SCALE,
          run: () => this.emit({ type: 'shake', strength, dirX: 1, heavy: strength >= 3, target: targets[0] }),
        });
      }
    }

    times.forEach((sec, wi) => {
      const isLast = wi === times.length - 1;
      this.pendingEvents.push({
        at: t0 + sec * GAME_TIME_SCALE,
        run: () => {
          let anyLiving = false;
          for (const target of targets) {
            if (target.hp <= 0) continue;
            anyLiving = true;
            if (wi === 0) {
              if (move.status) this.applyStatus(target, move.status, move.duration);
              if (move.status === 'iceBarrier') {
                const amt = move.barrier ?? 650;
                target.barrierHp = Math.max(target.barrierHp ?? 0, amt);
                target.barrierMax = amt;
              }
              const buffLabel = move.status === 'overcharge' ? 'OVERCHARGE!'
                : move.status === 'valor' ? 'VALOR!'
                : move.status === 'iceBarrier' ? 'ICE BARRIER'
                : move.status === 'haste' ? 'HASTE'
                : move.name === 'Aegis Guard' ? 'AEGIS' : 'SHIELD UP';
              this.emit({ type: 'popup', target, value: buffLabel, heal: true });
            }
            const fx = move.sequentialHitFx && move.hitFx?.length
              ? move.hitFx[Math.min(wi, move.hitFx.length - 1)]
              : this.pickRandomHitFx(move.hitFx, lastFx.get(target) ?? null);
            if (fx) {
              lastFx.set(target, fx);
              this.emit({
                type: 'hitEffect', target, effect: fx,
                ox: Math.round((this.random() - .5) * 8),
                oy: Math.round((this.random() - .5) * 6),
                flip: this.random() < .5,
                heavy: isLast,
                palette: move.hitFxPalette,
              });
            }
          }
          if (wi > 0 && anyLiving) this.emit({ type: 'sound', name: 'buff' });
        },
      });
    });
  }

  scheduleWaveAttack(hero, targets, move, magic) {
    const times = move.waveTimes;
    const weights = move.waveWeights ?? times.map(() => 1 / times.length);
    const wSum = weights.reduce((s, w) => s + w, 0) || 1;
    const normW = weights.map((w) => w / wSum);
    const t0 = this.now;
    const area = isAreaOrSoulMove(move);
    const shakeStrength = move.folder === 'AoE' ? 3.5 : 1.6;
    const states = targets.map((enemy) => ({
      enemy, total: 0, hits: 0, finalized: false, lastFx: null,
    }));

    if (Array.isArray(move.shakes)) {
      for (const [sec, strength] of move.shakes) {
        this.pendingEvents.push({
          at: t0 + sec * GAME_TIME_SCALE,
          run: () => this.emit({ type: 'shake', strength, dirX: -1, heavy: strength >= 3, target: targets[0] }),
        });
      }
    }

    times.forEach((sec, wi) => {
      const isLast = wi === times.length - 1;
      const at = t0 + sec * GAME_TIME_SCALE;
      this.pendingEvents.push({
        at,
        run: () => {
          if (wi === 0 && move.target !== 'allEnemies' && states.every((st) => st.enemy.hp <= 0)) {
            const replacement = live(this.enemies)[0];
            if (replacement) states[0] = { enemy: replacement, total: 0, hits: 0, finalized: false, lastFx: null };
          }
          let weakness = false;
          let anyCrit = false;
          let anyHit = false;
          for (const st of states) {
            const { enemy } = st;
            if (enemy.hp <= 0) continue;
            anyHit = true;
            const guarded = active(enemy, 'guard', this.combatTime);
            const [tag, multiplier] = affinity(move, enemy);
            const exposed = (enemy.brokenRemaining ?? 0) > 0;
            const exposedMult = exposed ? POISE_EXPOSED_MULT : 1;
            const overchargeHero = active(hero, 'overcharge', this.combatTime);
            const critChance = (isLast ? .20 : .14) + (overchargeHero ? .20 : 0);
            const critical = this.random() < critChance;
            const pierced = guarded && critical;
            if (pierced) delete enemy.status.guard;
            if (critical) anyCrit = true;
            const blocked = guarded && !pierced;
            const burnDefMult = active(enemy, 'burn', this.combatTime) ? .80 : 1;
            const frostbiteDefMult = !magic && active(enemy, 'frostbite', this.combatTime) ? .80 : 1;
            const shockResMult = magic && active(enemy, 'shock', this.combatTime) ? .80 : 1;
            const defense = (magic ? enemy.res : enemy.def *
              (active(enemy, 'armorBreak', this.combatTime) ? .65 : 1) * frostbiteDefMult) * burnDefMult * shockResMult;
            const valorMult = active(hero, 'valor', this.combatTime) && (!magic || move.elements?.includes('Fire')) ? 1.25 : 1;
            const overchargeMult = overchargeHero && magic ? 1.20 : 1;
            const base = magic ? hero.magic : hero.attack * (hero.row === 'Back' ? .87 : 1);
            const damage = Math.max(1, Math.round(base * move.power * normW[wi] * valorMult * overchargeMult * (1 - defense) * multiplier *
              exposedMult * (blocked ? .42 : 1) * (active(enemy, 'aegis', this.combatTime) ? .75 : 1) *
              (critical ? 1.5 : 1) * (.93 + this.random() * .14)));
            const exposedTag = exposed ? (multiplier > 1 ? 'WEAK \u00b7 EXPOSED!' : 'EXPOSED!') : '';
            const popupTag = pierced ? 'PIERCE!'
              : blocked ? 'GUARD'
              : (exposed && (wi === 0 || multiplier > 1)) ? exposedTag
              : (critical && multiplier > 1) ? 'WEAK CRIT!'
              : critical ? 'CRITICAL!'
              : (wi === 0 ? tag : '');

            enemy.hp = Math.max(0, enemy.hp - damage);
            enemy.hitAt = this.now;
            enemy.hitDir = -1;
            enemy.hitHeavy = isLast || critical || multiplier > 1;
            enemy.hitCrit = critical || multiplier > 1;
            st.total += damage;
            st.hits++;
            this.emit({
              type: 'popup', target: enemy, value: damage, tag: popupTag,
              offset: (wi % 3) * 11, life: .50,
            });
            if (enemy.hp > 0 && !exposed) {
              this.chipPoise(enemy, computeSkillPoiseChip(move, multiplier) * normW[wi], 'skill');
            }

            const wavePool = move.waveHitFx?.[wi]?.length
              ? move.waveHitFx[wi]
              : (move.hitFx?.length ? move.hitFx : null);
            const fx = move.sequentialHitFx && !move.waveHitFx?.[wi]?.length && wavePool?.length
              ? wavePool[Math.min(wi, wavePool.length - 1)]
              : this.pickRandomHitFx(wavePool, st.lastFx);
            if (fx) {
              st.lastFx = fx;
              this.emit({
                type: 'hitEffect', target: enemy, effect: fx,
                ox: Math.round((this.random() - .5) * 14),
                oy: Math.round((this.random() - .5) * 10),
                flip: this.random() < .5,
                heavy: isLast,
                palette: move.hitFxPalette,
              });
            }
            if (wi === 0 && move.stealsItem) {
              this.applySteal(hero, enemy);
            }
            if (blocked) this.showEffect(hero, [enemy], { effect: 'guard-block', sound: 'block' });
            if (wi === 0 && move.status && enemy.hp) {
              this.applyStatus(enemy, move.status, move.duration);
              const statusLabel = move.status === 'shock' ? 'SHOCK!' : move.status === 'burn' ? 'BURN!' : move.status === 'frostbite' ? 'FROSTBITE!' : move.status === 'slow' ? 'SLOW!' : 'BREAK!';
              this.emit({ type: 'popup', target: enemy, value: statusLabel, delay: .18, offset: 14 });
            }
            if (multiplier > 1) {
              weakness = true;
              if (wi === 0 && enemy.boss && move.elements?.includes('Ice')) this.stats.bossIce++;
            }
            if (enemy.hp <= 0) {
              enemy.koAt = this.now;
              enemy.atb = 0;
              enemy.cast = null;
              enemy.brokenRemaining = 0;
              enemy.brokenDuration = 0;
              this.awardEnemyLoot(enemy);
              if (st.hits >= 2 && !st.finalized) {
                st.finalized = true;
                this.emit({ type: 'popup', target: enemy, value: st.total, total: true, delay: area ? .16 : 0 });
              }
            }
          }
          if (anyHit) {
            const anyKo = states.some((st) => st.enemy.hp <= 0 && st.enemy.koAt === this.now);
            if (isLast || anyCrit || anyKo) this.hitStop = anyKo ? .085 : anyCrit ? .07 : isLast ? .05 : .025;
            if (!move.shakes?.length) {
              this.emit({
                type: 'shake',
                strength: isLast ? shakeStrength : shakeStrength * .48,
                dirX: -1,
                heavy: isLast || anyKo,
                crit: anyCrit,
                weakness,
                ko: anyKo,
                target: states.find((st) => st.hits > 0)?.enemy ?? targets[0],
              });
            } else if (anyCrit || weakness || anyKo) {
              this.emit({
                type: 'impact',
                crit: anyCrit,
                weakness,
                heavy: isLast || anyKo,
                ko: anyKo,
                target: states.find((st) => st.hits > 0)?.enemy ?? targets[0],
              });
            }
            if (move.sound && (wi > 0 || move.clip)) this.emit({ type: 'sound', name: move.sound });
            if (weakness && wi === 0) this.gain(hero, 19);
            this.updateOutcome();
            if (this.mode === 'battle') this.checkEnrage();
          }
        },
      });
    });

    const totalAt = t0 + (times[times.length - 1] + (area ? .24 : 0)) * GAME_TIME_SCALE;
    this.pendingEvents.push({
      at: totalAt,
      run: () => {
        for (const st of states) {
          if (!st.finalized && st.hits >= 2 && st.total > 0) {
            st.finalized = true;
            this.emit({ type: 'popup', target: st.enemy, value: st.total, total: true });
          }
        }
      },
    });
  }

  scheduleRandomMeteorAttack(hero, move, magic) {
    const [minC, maxC] = move.randomMeteors;
    const count = minC + Math.floor(this.random() * (maxC - minC + 1));
    const t0 = this.now;
    const states = new Map();
    const meteorPool = move.meteorFx?.length ? move.meteorFx : ['comet-meteor-1', 'comet-meteor-2'];
    let lastMeteor = null;
    const flushTotals = () => {
      for (const st of states.values()) {
        if (!st.finalized && st.hits >= 2 && st.total > 0) {
          st.finalized = true;
          this.emit({ type: 'popup', target: st.enemy, value: st.total, total: true });
        }
      }
    };

    for (let i = 0; i < count; i++) {
      const isLast = i === count - 1;
      const launchSec = 0.66 + i * 0.27;
      const impactSec = launchSec + 0.30;
      const slot = { target: null, jx: 0, jy: 0, aborted: false };

      this.pendingEvents.push({
        at: t0 + launchSec * GAME_TIME_SCALE,
        run: () => {
          const alive = live(this.enemies);
          if (!alive.length) {
            slot.aborted = true;
            flushTotals();
            return;
          }
          const enemy = alive[Math.floor(this.random() * alive.length)];
          slot.target = enemy;
          slot.jx = Math.round((this.random() - 0.5) * 14);
          slot.jy = Math.round((this.random() - 0.5) * 8);
          const meteorFx = this.pickRandomHitFx(meteorPool, lastMeteor) ?? meteorPool[0];
          lastMeteor = meteorFx;
          this.emit({
            type: 'effect',
            actor: hero,
            targets: [enemy],
            effect: meteorFx,
            ox: slot.jx,
            oy: slot.jy,
            flip: this.random() < 0.5,
          });
        },
      });

      this.pendingEvents.push({
        at: t0 + impactSec * GAME_TIME_SCALE,
        run: () => {
          if (slot.aborted) return;
          let target = slot.target;
          if (!target || target.hp <= 0) {
            const alive = live(this.enemies);
            if (!alive.length) {
              flushTotals();
              return;
            }
            target = alive[Math.floor(this.random() * alive.length)];
          }
          const guarded = active(target, 'guard', this.combatTime);
          const [, multiplier] = affinity(move, target);
          const exposed = (target.brokenRemaining ?? 0) > 0;
          const exposedMult = exposed ? POISE_EXPOSED_MULT : 1;
          const overchargeHero = active(hero, 'overcharge', this.combatTime);
          const critChance = (isLast ? .20 : .14) + (overchargeHero ? .20 : 0);
          const critical = this.random() < critChance;
          const pierced = guarded && critical;
          if (pierced) delete target.status.guard;
          const blocked = guarded && !pierced;
          const burnDefMult = active(target, 'burn', this.combatTime) ? .80 : 1;
          const frostbiteDefMult = !magic && active(target, 'frostbite', this.combatTime) ? .80 : 1;
          const shockResMult = magic && active(target, 'shock', this.combatTime) ? .80 : 1;
          const defense = (magic ? target.res : target.def *
            (active(target, 'armorBreak', this.combatTime) ? .65 : 1) * frostbiteDefMult) * burnDefMult * shockResMult;
          const overchargeMult = overchargeHero && magic ? 1.20 : 1;
          const base = magic ? hero.magic : hero.attack * (hero.row === 'Back' ? .87 : 1);
          const damage = Math.max(1, Math.round(base * (move.power / count) * overchargeMult * (1 - defense) * multiplier *
            exposedMult * (blocked ? .42 : 1) * (active(target, 'aegis', this.combatTime) ? .75 : 1) *
            (critical ? 1.5 : 1) * (.93 + this.random() * .14)));
          const exposedTag = exposed ? (multiplier > 1 ? 'WEAK \u00b7 EXPOSED!' : 'EXPOSED!') : '';
          const popupTag = pierced ? 'PIERCE!'
            : blocked ? 'GUARD'
            : exposed ? exposedTag
            : critical ? 'CRITICAL!' : '';

          target.hp = Math.max(0, target.hp - damage);
          target.hitAt = this.now;
          target.hitDir = -1;
          target.hitHeavy = isLast || critical;
          target.hitCrit = critical;

          let st = states.get(target.id);
          if (!st) {
            st = { enemy: target, total: 0, hits: 0, finalized: false, lastFx: null };
            states.set(target.id, st);
          }
          st.total += damage;
          st.hits++;

          this.emit({
            type: 'popup', target, value: damage, tag: popupTag,
            offset: (i % 3) * 11, life: .50,
          });
          if (target.hp > 0 && !exposed) {
            this.chipPoise(target, computeSkillPoiseChip(move, multiplier) / count, 'skill');
          }

          const fx = this.pickRandomHitFx(move.hitFx, st.lastFx);
          if (fx) {
            st.lastFx = fx;
            this.emit({
              type: 'hitEffect', target, effect: fx,
              ox: slot.jx,
              oy: slot.jy,
              flip: this.random() < .5,
              heavy: isLast,
            });
          }
          if (blocked) this.showEffect(hero, [target], { effect: 'guard-block', sound: 'block' });
          if (target.hp <= 0) {
            target.koAt = this.now;
            target.atb = 0;
            target.cast = null;
            target.brokenRemaining = 0;
            target.brokenDuration = 0;
            this.awardEnemyLoot(target);
            if (st.hits >= 2 && !st.finalized) {
              st.finalized = true;
              this.emit({ type: 'popup', target, value: st.total, total: true, delay: .16 });
            }
          }
          if (isLast || critical || target.hp <= 0) {
            this.hitStop = target.hp <= 0 ? .085 : critical ? .07 : .05;
          }
          this.emit({
            type: 'shake',
            strength: isLast ? 4.0 : 2.4,
            dirX: -1,
            heavy: isLast || critical || target.hp <= 0,
            crit: critical,
            ko: target.hp <= 0,
            target,
          });
          if (move.sound) this.emit({ type: 'sound', name: move.sound });
          this.updateOutcome();
          if (this.mode === 'battle') this.checkEnrage();
        },
      });
    }

    const totalAt = t0 + (0.66 + (count - 1) * 0.27 + 0.30 + 0.24) * GAME_TIME_SCALE;
    this.pendingEvents.push({
      at: totalAt,
      run: flushTotals,
    });
  }

  scheduleChainLightningAttack(hero, action, magic) {
    const N = action.chainHits || 6;
    const launchTimes = N === 6
      ? [0.28, 0.44, 0.60, 0.76, 0.92, 1.08]
      : Array.from({ length: N }, (_, i) => 0.28 + i * 0.16);
    const hitTimes = N === 6
      ? [0.35, 0.51, 0.67, 0.83, 0.99, 1.15]
      : Array.from({ length: N }, (_, i) => 0.35 + i * 0.16);
    const weights = N === 6
      ? [0.15, 0.15, 0.16, 0.16, 0.17, 0.21]
      : Array.from({ length: N }, () => 1 / N);
    const wSum = weights.reduce((s, w) => s + w, 0) || 1;
    const normW = weights.map((w) => w / wSum);
    const t0 = this.now;
    const perEnemy = new Map();
    let prevTarget = null;
    const initialTarget = live(this.enemies).find((e) => e.id === hero.actTargetId) ?? null;

    const flushTotals = () => {
      for (const st of perEnemy.values()) {
        if (!st.finalized && st.hits >= 2 && st.total > 0) {
          st.finalized = true;
          this.emit({ type: 'popup', target: st.enemy, value: st.total, total: true });
        }
      }
    };

    for (let i = 0; i < N; i++) {
      const isLast = i === N - 1;
      const launchSec = launchTimes[i];
      const hitSec = hitTimes[i];
      const slot = { target: null, aborted: false };

      this.pendingEvents.push({
        at: t0 + launchSec * GAME_TIME_SCALE,
        run: () => {
          const living = live(this.enemies);
          if (!living.length) {
            slot.aborted = true;
            flushTotals();
            return;
          }
          let target;
          let fromUnit;
          let fromOx;
          let fromOy;
          let selfArc = false;
          if (i === 0) {
            target = (initialTarget && initialTarget.hp > 0)
              ? initialTarget
              : living[Math.floor(this.random() * living.length)];
            fromUnit = hero;
            fromOx = -14;
            fromOy = -26;
          } else {
            const pool = living.length > 1 && prevTarget
              ? living.filter((e) => e !== prevTarget)
              : living;
            target = pool[Math.floor(this.random() * pool.length)];
            fromUnit = prevTarget ?? hero;
            fromOx = prevTarget ? 0 : -14;
            fromOy = prevTarget ? -22 : -26;
            selfArc = living.length === 1 && target === prevTarget;
          }
          prevTarget = target;
          slot.target = target;
          this.emit({
            type: 'chainArc',
            fromUnit,
            fromOx,
            fromOy,
            toUnit: target,
            toOx: Math.round((this.random() - 0.5) * 10),
            toOy: -22 + Math.round((this.random() - 0.5) * 10),
            dur: 0.46 * GAME_TIME_SCALE,
            heavy: isLast,
            selfArc,
            seed: Math.floor(this.random() * 1e6),
          });
        },
      });

      this.pendingEvents.push({
        at: t0 + hitSec * GAME_TIME_SCALE,
        run: () => {
          if (slot.aborted) return;
          let target = slot.target;
          if (!target || target.hp <= 0) {
            const living = live(this.enemies);
            if (!living.length) {
              flushTotals();
              return;
            }
            target = living[Math.floor(this.random() * living.length)];
          }
          const guarded = active(target, 'guard', this.combatTime);
          const [tag, multiplier] = affinity(action, target);
          const exposed = (target.brokenRemaining ?? 0) > 0;
          const exposedMult = exposed ? POISE_EXPOSED_MULT : 1;
          const overchargeHero = active(hero, 'overcharge', this.combatTime);
          const critChance = (isLast ? .20 : .14) + (overchargeHero ? .20 : 0);
          const critical = this.random() < critChance;
          const pierced = guarded && critical;
          if (pierced) delete target.status.guard;
          const blocked = guarded && !pierced;
          const burnDefMult = active(target, 'burn', this.combatTime) ? .80 : 1;
          const frostbiteDefMult = !magic && active(target, 'frostbite', this.combatTime) ? .80 : 1;
          const shockResMult = magic && active(target, 'shock', this.combatTime) ? .80 : 1;
          const defense = (magic ? target.res : target.def *
            (active(target, 'armorBreak', this.combatTime) ? .65 : 1) * frostbiteDefMult) * burnDefMult * shockResMult;
          const overchargeMult = overchargeHero && magic ? 1.20 : 1;
          const base = magic ? hero.magic : hero.attack * (hero.row === 'Back' ? .87 : 1);
          const damage = Math.max(1, Math.round(base * action.power * normW[i] * overchargeMult * (1 - defense) * multiplier *
            exposedMult * (blocked ? .42 : 1) * (active(target, 'aegis', this.combatTime) ? .75 : 1) *
            (critical ? 1.5 : 1) * (.93 + this.random() * .14)));
          const exposedTag = exposed ? (multiplier > 1 ? 'WEAK \u00b7 EXPOSED!' : 'EXPOSED!') : '';
          const popupTag = pierced ? 'PIERCE!'
            : blocked ? 'GUARD'
            : (exposed && (i === 0 || multiplier > 1)) ? exposedTag
            : (critical && multiplier > 1) ? 'WEAK CRIT!'
            : critical ? 'CRITICAL!'
            : (i === 0 ? tag : '');

          target.hp = Math.max(0, target.hp - damage);
          target.hitAt = this.now;
          target.hitDir = -1;
          target.hitHeavy = isLast || critical || multiplier > 1;
          target.hitCrit = critical || multiplier > 1;

          let st = perEnemy.get(target.id);
          if (!st) {
            st = { enemy: target, total: 0, hits: 0, finalized: false, lastFx: null };
            perEnemy.set(target.id, st);
          }
          st.total += damage;
          st.hits++;

          this.emit({
            type: 'popup', target, value: damage, tag: popupTag,
            offset: (i % 3) * 11, life: .50,
          });
          if (target.hp > 0 && !exposed) {
            this.chipPoise(target, computeSkillPoiseChip(action, multiplier) * normW[i], 'skill');
          }

          const fx = this.pickRandomHitFx(action.hitFx, st.lastFx);
          if (fx) {
            st.lastFx = fx;
            this.emit({
              type: 'hitEffect', target, effect: fx,
              ox: Math.round((this.random() - .5) * 14),
              oy: Math.round((this.random() - .5) * 10),
              flip: this.random() < .5,
              heavy: isLast,
            });
          }
          this.emit({ type: 'sound', name: 'thunder' });
          const shakeStrength = 2.2 + (i / Math.max(1, N - 1)) * 2.2;
          this.emit({ type: 'shake', strength: shakeStrength, dirX: -1, heavy: isLast || shakeStrength >= 3, target });

          if (target.hp <= 0) {
            target.koAt = this.now;
            target.atb = 0;
            target.cast = null;
            target.brokenRemaining = 0;
            target.brokenDuration = 0;
            if (st.hits >= 2 && !st.finalized && st.total > 0) {
              st.finalized = true;
              this.emit({ type: 'popup', target, value: st.total, total: true });
            }
          }
          if (isLast) {
            this.emit({
              type: 'effect',
              actor: hero,
              targets: [target],
              effect: 'after-spark-settle',
              ox: 0,
              oy: -4,
              dur: 1.1,
              fadeOut: 0.4,
              scale: 0.65,
            });
          }
          this.updateOutcome();
          if (this.mode === 'battle') this.checkEnrage();
        },
      });
    }

    this.pendingEvents.push({
      at: t0 + (hitTimes[N - 1] + 0.26) * GAME_TIME_SCALE,
      run: () => flushTotals(),
    });
  }

  resolveHero(hero) {
    const { key, targetId } = hero.cast;
    const move = ABILITIES[key];
    const kind = moveKind(move);
    const magic = kind === 'magic';
    if (move.cost && !hero.cast.shown) {
      hero.cast.shown = true;
      this.cutIn = { heroId: hero.id, title: move.name, remaining: .9, duration: .9 };
      this.emit({ type: 'sound', name: 'soul' });
      this.emit({ type: 'sound', name: 'soul-charge' });
      this.audio?.play?.('soul-charge');
      return;
    }
    hero.cast = null;
    hero.actAt = this.now;
    hero.actClip = move.clip ?? null;
    hero.actTargetId = null;
    hero.jumped = move.jump ?? false;
    hero.parryLocked = false;
    this.stats.actions++;
    this.heroActions[hero.id] = (this.heroActions[hero.id] ?? 0) + 1;
    this.setBanner(move.name);
    let resolvedAction = move;
    let timedMove = move;
    let targets = [];
    let impact;
    if (kind === 'guard') {
      this.applyStatus(hero, 'guard', move.duration ?? 24);
      this.emit({ type: 'popup', target: hero, value: 'GUARD', heal: true });
      this.showEffect(hero, [hero], move);
    } else if (kind === 'heal' || kind === 'buff') {
      const timing = resolveMoveTiming(move);
      timedMove = { ...move, ...timing };
      resolvedAction = timedMove;
      const allies = live(this.heroes);
      const fallen = move.revive ? this.heroes.filter((unit) => unit.hp <= 0) : [];
      const single = move.target === 'self' ? hero
        : this.heroes.find((ally) => ally.id === targetId && (ally.hp > 0 || move.revive))
        ?? fallen[0]
        ?? weakest(allies);
      targets = move.target === 'party' ? (move.revive ? [...this.heroes] : allies) : single ? [single] : [];
      if (targets.length) this.showEffect(hero, targets, timedMove);
      if (timedMove.waveTimes?.length && (move.heal || move.revive)) {
        this.scheduleWaveHeal(hero, targets, timedMove);
      } else if (timedMove.waveTimes?.length && kind === 'buff') {
        this.scheduleWaveBuff(hero, targets, timedMove);
      } else impact = (impactTargets) => {
        for (const target of impactTargets) {
          if (target.hp <= 0 && !move.revive) continue;
          if (move.revive && target.hp <= 0) {
            const reviveHp = Math.max(1, Math.round(target.maxHp * move.revive / 100));
            const restored = Math.min(reviveHp, target.maxHp - target.hp);
            target.hp += restored;
            target.koAt = -10;
            target.atb = Math.max(target.atb, 0.25);
            this.emit({ type: 'popup', target, value: '+' + restored, tag: 'REVIVE!', heal: true });
          } else if (move.heal) {
            this.heal(target, move.heal);
          }
          if (move.status && target.hp > 0) {
            this.applyStatus(target, move.status, move.duration);
            if (move.status === 'iceBarrier') {
              const amt = move.barrier ?? 650;
              target.barrierHp = Math.max(target.barrierHp ?? 0, amt);
              target.barrierMax = amt;
            }
          }
          if (!move.heal && !move.revive) {
            const buffLabel = move.status === 'overcharge' ? 'OVERCHARGE!'
              : move.status === 'valor' ? 'VALOR!'
              : move.status === 'iceBarrier' ? 'ICE BARRIER'
              : move.name === 'Haste' ? 'HASTE' : 'AEGIS';
            this.emit({ type: 'popup', target, value: buffLabel, heal: true });
          }
          const fx = this.pickRandomHitFx(timedMove.hitFx, null);
          if (fx) {
            this.emit({
              type: 'hitEffect', target, effect: fx,
              ox: Math.round((this.random() - .5) * 8),
              oy: Math.round((this.random() - .5) * 6),
              flip: this.random() < .5,
            });
          }
        }
      };
    } else {
      const enemies = live(this.enemies);
      const target = enemies.find((enemy) => enemy.id === targetId) ??
        enemies.find((enemy) => enemy.id === this.targetId) ?? enemies[0];
      targets = move.target === 'allEnemies' ? enemies : target ? [target] : [];
      hero.actTargetId = targets[0]?.id ?? null;
      const baseAction = key === 'attack' ? { ...move, hitDelay: undefined, effect: basicAttackEffect(hero, move.effect) } : move;
      const timing = resolveMoveTiming(baseAction, baseAction.effect);
      const action = { ...baseAction, ...timing };
      timedMove = action;
      const isBowShot = action.effect === 'bow-arrow';
      const isWindbreaker = action.clip === 'windbreaker';
      resolvedAction = action;
      if (targets.length && !isBowShot && !isWindbreaker) this.showEffect(hero, targets, action);
      if (targets.length && isWindbreaker) {
        this.pendingEvents.push({
          at: this.now + 1.32 * GAME_TIME_SCALE,
          run: () => this.showEffect(hero, targets, { ...action, effectDelay: 0, delay: 0 }),
        });
        const shots = [
          { kind: 'windbreaker-arrow', launch: 0.56, dur: 0.16, ox: -14, oy: -70 },
          { kind: 'windbreaker-arrow', launch: 0.88, dur: 0.16, ox: -14, oy: -65 },
          { kind: 'windbreaker-arrow-charged', launch: 1.98, dur: 0.18, ox: -19, oy: -25 },
        ];
        for (const s of shots) {
          this.emit({
            type: 'projectile',
            kind: s.kind,
            actor: hero,
            target: targets[0],
            launchDelay: s.launch * GAME_TIME_SCALE,
            duration: s.dur * GAME_TIME_SCALE,
            ox: s.ox,
            oy: s.oy,
          });
        }
      }
      if (targets.length && isBowShot) {
        // Release at u=0.46 of 0.94s bow clip (0.43s real), very fast physical flight (0.18s real), impact right on arrival (0.61s real)!
        const releaseSec = 0.43;
        const flightSec = 0.18;
        this.emit({
          type: 'projectile',
          kind: 'bow-arrow',
          actor: hero,
          target: targets[0],
          launchDelay: releaseSec * GAME_TIME_SCALE,
          duration: flightSec * GAME_TIME_SCALE,
        });
      }
      if (targets.length && action.projectile) {
        this.emit({
          type: 'projectile',
          kind: action.projectile.kind,
          actor: hero,
          target: targets[0],
          launchDelay: (action.projectile.launch ?? 0.08) * GAME_TIME_SCALE,
          duration: (action.projectile.dur ?? 0.36) * GAME_TIME_SCALE,
          ox: action.projectile.ox ?? -14,
          oy: action.projectile.oy ?? -26,
          arcLift: action.projectile.arcLift ?? 36,
        });
      }
      if (move.randomMeteors?.length) {
        this.scheduleRandomMeteorAttack(hero, action, magic);
      } else if (action.chainHits > 0) {
        this.scheduleChainLightningAttack(hero, action, magic);
      } else if (action.waveTimes?.length) {
        this.scheduleWaveAttack(hero, targets, action, magic);
      } else impact = (impactTargets) => {
        if (!impactTargets.length) return;
        let weakness = false;
        let anyCrit = false;
        for (const enemy of impactTargets) {
          const guarded = active(enemy, 'guard', this.combatTime);
          const [tag, multiplier] = affinity(move, enemy);
          const exposed = (enemy.brokenRemaining ?? 0) > 0;
          const exposedMult = exposed ? POISE_EXPOSED_MULT : 1;
          const overchargeHero = active(hero, 'overcharge', this.combatTime);
          const critChance = (move.cost ? .16 : magic ? .14 : .16) + (overchargeHero ? .20 : 0);
          const critical = this.random() < critChance;
          const pierced = guarded && critical;
          if (pierced) delete enemy.status.guard;
          if (critical) anyCrit = true;
          const blocked = guarded && !pierced;
          const burnDefMult = active(enemy, 'burn', this.combatTime) ? .80 : 1;
          const frostbiteDefMult = !magic && active(enemy, 'frostbite', this.combatTime) ? .80 : 1;
          const shockResMult = magic && active(enemy, 'shock', this.combatTime) ? .80 : 1;
          const defense = (magic ? enemy.res : enemy.def *
            (active(enemy, 'armorBreak', this.combatTime) ? .65 : 1) * frostbiteDefMult) * burnDefMult * shockResMult;
          const isBow = (hero.loadout?.weapon ?? '').startsWith('bow_');
          const valorMult = active(hero, 'valor', this.combatTime) && (!magic || move.elements?.includes('Fire')) ? 1.25 : 1;
          const overchargeMult = overchargeHero && magic ? 1.20 : 1;
          const base = magic ? hero.magic : hero.attack * (hero.row === 'Back' && !isBow ? .87 : 1);
          const damage = Math.round(base * move.power * valorMult * overchargeMult * (1 - defense) * multiplier *
            exposedMult * (blocked ? .42 : 1) * (active(enemy, 'aegis', this.combatTime) ? .75 : 1) *
            (critical ? 1.5 : 1) * (.94 + this.random() * .12));
          const exposedTag = exposed ? (multiplier > 1 ? 'WEAK \u00b7 EXPOSED!' : 'EXPOSED!') : '';
          const popupTag = pierced ? 'PIERCE!'
            : blocked ? 'GUARD'
            : exposed ? exposedTag
            : (critical && multiplier > 1) ? 'WEAK CRIT!'
            : critical ? 'CRITICAL!' : tag;
          enemy.hitDir = -1;
          enemy.hitHeavy = Boolean(move.cost || critical || multiplier > 1 || move.hits > 1);
          enemy.hitCrit = critical || multiplier > 1;
          this.hurt(enemy, damage, popupTag, move.hits);
          if (enemy.hp > 0 && !exposed) {
            this.chipPoise(enemy, computeSkillPoiseChip(move, multiplier), 'skill');
          }
          if (move.stealsItem) this.applySteal(hero, enemy);
          const fx = this.pickRandomHitFx(action.hitFx, null);
          if (fx) {
            this.emit({
              type: 'hitEffect', target: enemy, effect: fx,
              ox: Math.round((this.random() - .5) * 14),
              oy: Math.round((this.random() - .5) * 10),
              flip: this.random() < .5,
              heavy: enemy.hitHeavy,
            });
          }
          if (isBowShot) {
            this.emit({ type: 'sound', name: 'slash' });
          }
          if (blocked) this.showEffect(hero, [enemy], { effect: 'guard-block', sound: 'block' });
          if (move.status && enemy.hp) {
            this.applyStatus(enemy, move.status, move.duration);
            const statusLabel = move.status === 'shock' ? 'SHOCK!' : move.status === 'burn' ? 'BURN!' : move.status === 'frostbite' ? 'FROSTBITE!' : move.status === 'slow' ? 'SLOW!' : 'BREAK!';
            this.emit({ type: 'popup', target: enemy, value: statusLabel, delay: .24, offset: 14 });
          }
          if (multiplier > 1) {
            weakness = true;
            if (enemy.boss && move.elements?.includes('Ice')) this.stats.bossIce++;
          }
        }
        const anyKo = impactTargets.some((enemy) => enemy.hp <= 0 && enemy.koAt === this.now);
        this.hitStop = anyKo ? .095 : anyCrit ? .085 : weakness ? .065 : .045;
        this.emit({
          type: 'shake',
          strength: move.cost || anyCrit || anyKo ? 3.2 : weakness ? 2.1 : 1.35,
          dirX: -1,
          heavy: Boolean(move.cost || anyCrit || anyKo),
          crit: anyCrit,
          weakness,
          ko: anyKo,
          target: impactTargets[0],
        });
        if (weakness) this.gain(hero, 19);
      };
    }
    const effectiveHitDelay = (resolvedAction?.effect === 'bow-arrow') ? 0.61 : (timedMove.hitDelay ?? 0);
    const delayed = Boolean(impact && effectiveHitDelay > 0);
    if (delayed) {
      this.pendingEvents.push({
        at: this.now + effectiveHitDelay * GAME_TIME_SCALE,
        run: () => {
          const livingTargets = (kind === 'heal' || kind === 'buff')
            ? (move.revive ? targets : live(targets))
            : live(targets);
          if (!livingTargets.length && (kind === 'damage' || magic) && move.target !== 'allEnemies') {
            const replacement = this.enemies.find((enemy) => enemy.hp > 0);
            if (replacement) livingTargets.push(replacement);
          }
          impact(livingTargets);
          this.updateOutcome();
          if (this.mode === 'battle') this.checkEnrage();
        },
      });
    } else {
      impact?.(targets);
    }
    if (isAreaOrSoulMove(timedMove)) this.startSpellFreeze(resolvedAction, timedMove);
    if (!move.cost) this.gain(hero, kind === 'damage' || magic ? 28 : 25);
    if (!delayed) {
      this.updateOutcome();
      if (this.mode === 'battle') this.checkEnrage();
    }
  }

  checkEnrage() {
    const boss = live(this.enemies).find((enemy) => enemy.boss);
    if (!boss || boss.enraged || health(boss) >= .55) return;
    boss.enraged = true;
    boss.breatheNext = true;
    boss.cast = null;
    boss.atb = 0;
    boss.enrageUntil = this.now + .82;
    this.setBanner(boss.name.toUpperCase() + ' ENRAGES!', .82, 'danger');
    this.emit({ type: 'sound', name: 'warning' });
  }

  enemyCast(enemy, inferno = false) {
    const available = enemy.ai.filter((key) => enemy.charges[key] === undefined || enemy.charges[key] > 0);
    const ultKey = enemy.ultimate && ENEMY_MOVES[enemy.ultimate] ? enemy.ultimate : 'Inferno Breath';
    const key = inferno ? ultKey : available.length ? available[enemy.turn++ % available.length] : null;
    enemy.atb = 0;
    if (!key) return;
    const move = ENEMY_MOVES[key];
    const duration = move.cast ?? (inferno ? 3.2 : .74);
    const allies = live(this.heroes);
    const front = allies.filter((hero) => hero.row === 'Front');
    const choices = front.length && this.random() < .66 ? front : allies;
    const target = choices[Math.floor(this.random() * choices.length)];
    enemy.cast = { key, targetId: target.id, duration, remaining: duration, inferno };
    if (!inferno && enemy.charges[key] !== undefined) enemy.charges[key]--;
    if (inferno) {
      enemy.breatheNext = false;
      this.emit({ type: 'sound', name: 'warning' });
    }
  }

  scheduleEnemyWaveAttack(enemy, targets, move, magic, warnedWave0 = false) {
    const times = move.waveTimes;
    const weights = move.waveWeights ?? times.map(() => 1 / times.length);
    const wSum = weights.reduce((s, w) => s + w, 0) || 1;
    const normW = weights.map((w) => w / wSum);
    const t0 = this.now;
    const states = targets.map((hero) => ({
      hero, total: 0, hits: 0, finalized: false, lastFx: null,
    }));

    if (Array.isArray(move.shakes)) {
      for (const [sec, strength] of move.shakes) {
        this.pendingEvents.push({
          at: t0 + sec * GAME_TIME_SCALE,
          run: () => this.emit({ type: 'shake', strength, dirX: 1, heavy: strength >= 3, target: targets[0] }),
        });
      }
    }

    times.forEach((sec, wi) => {
      const isLast = wi === times.length - 1;
      if (!(wi === 0 && warnedWave0)) {
        const warnAt = t0 + Math.max(0, sec - PARRY_WARN_LEAD_SEC) * GAME_TIME_SCALE;
        this.pendingEvents.push({
          at: warnAt,
          run: () => this.warnParryTargets(states.map((st) => st.hero)),
        });
      }
      const at = t0 + sec * GAME_TIME_SCALE;
      this.pendingEvents.push({
        at,
        run: () => {
          if (wi === 0 && !move.party && move.target !== 'allEnemies' && states.every((st) => st.hero.hp <= 0)) {
            const replacement = live(this.heroes)[0];
            if (replacement) states[0] = { hero: replacement, total: 0, hits: 0, finalized: false, lastFx: null };
          }
          let anyCrit = false;
          let anyHit = false;
          for (const st of states) {
            const { hero } = st;
            if (hero.hp <= 0) continue;
            if (this.tryParryHit(enemy, hero)) continue;
            anyHit = true;
            const guarded = active(hero, 'guard', this.combatTime);
            const critical = this.random() < (isLast ? .12 : .06);
            const pierced = guarded && critical;
            if (pierced) delete hero.status.guard;
            if (critical) anyCrit = true;
            const blocked = guarded && !pierced;
            const armor = Math.min(1, (magic ? hero.res : hero.def) *
              (active(hero, 'aegis', this.combatTime) ? 1.35 : 1) *
              (!magic && active(hero, 'armorBreak', this.combatTime) ? .65 : 1));
            const attack = (active(enemy, 'powerBreak', this.combatTime) ? .65 : 1) *
              (active(enemy, 'frostbite', this.combatTime) ? .80 : 1);
            const row = !magic && hero.row === 'Back' ? .82 : 1;
            const rawDamage = Math.max(1, Math.round(move.power * normW[wi] * attack * (1 - armor) *
              (blocked ? .42 : 1) * row * (critical ? 1.5 : 1) * (enemy.enraged ? 1.1 : 1) *
              (.93 + this.random() * .14)));
            const damage = this.absorbWithBarrier(hero, rawDamage);
            if (damage > 0) {
              this.stats.damage += Math.min(hero.hp, damage);
              hero.hp = Math.max(0, hero.hp - damage);
              hero.hitAt = this.now;
              hero.hitDir = 1;
              hero.hitHeavy = isLast || critical;
              hero.hitCrit = critical;
              st.total += damage;
              st.hits++;
              const popupTag = pierced ? 'PIERCE!' : blocked ? 'GUARD' : critical ? 'CRITICAL!' : '';
              this.emit({
                type: 'popup', target: hero, value: damage, tag: popupTag,
                offset: (wi % 3) * 11, life: .50,
              });
            }
            const wavePool = move.waveHitFx?.[wi]?.length
              ? move.waveHitFx[wi]
              : (move.hitFx?.length ? move.hitFx : null);
            const fx = move.sequentialHitFx && !move.waveHitFx?.[wi]?.length && wavePool?.length
              ? wavePool[Math.min(wi, wavePool.length - 1)]
              : this.pickRandomHitFx(wavePool, st.lastFx);
            if (fx) {
              st.lastFx = fx;
              this.emit({
                type: 'hitEffect', target: hero, effect: fx,
                ox: Math.round((this.random() - .5) * 12),
                oy: Math.round((this.random() - .5) * 8),
                flip: this.random() < .5,
                heavy: isLast,
              });
            }
            if (blocked) this.showEffect(enemy, [hero], { effect: 'guard-block', sound: 'block' });
            if (wi === 0 && hero.hp && move.status) this.applyStatus(hero, move.status, move.duration);
            if (wi === 0) this.gain(hero, 23);
            if (hero.hp <= 0) {
              hero.koAt = this.now;
              hero.atb = 0;
              this.cancelCast(hero);
              if (st.hits >= 2 && !st.finalized) {
                st.finalized = true;
                this.emit({ type: 'popup', target: hero, value: st.total, total: true, delay: .16 });
              }
            }
          }
          if (anyHit) {
            if (isLast || anyCrit) this.hitStop = anyCrit ? .085 : .055;
            if (!move.shakes?.length) {
              this.emit({
                type: 'shake',
                strength: isLast ? 4 : 2,
                dirX: 1,
                heavy: isLast || anyCrit,
                crit: anyCrit,
                target: states.find((st) => st.hits > 0)?.hero ?? targets[0],
              });
            }
            if (move.sound && (wi > 0 || move.clip)) this.emit({ type: 'sound', name: move.sound });
            this.updateOutcome();
          }
        },
      });
    });

    const totalAt = t0 + (times[times.length - 1] + .24) * GAME_TIME_SCALE;
    this.pendingEvents.push({
      at: totalAt,
      run: () => {
        for (const st of states) {
          if (st.hits >= 2 && !st.finalized) {
            st.finalized = true;
            this.emit({ type: 'popup', target: st.hero, value: st.total, total: true });
          }
        }
      },
    });
  }

  resolveEnemy(enemy) {
    const { key, targetId, warned } = enemy.cast;
    const move = ENEMY_MOVES[key];
    const kind = moveKind(move);
    const magic = kind === 'magic';
    const timing = resolveMoveTiming(move);
    const timedMove = { ...move, ...timing };
    enemy.cast = null;
    enemy.actAt = this.now;
    enemy.actClip = move.clip ?? 'attack';
    enemy.actClipSpeed = Number.isFinite(move.clipSpeed) && move.clipSpeed > 0 ? move.clipSpeed : null;
    enemy.actLunge = move.lunge ?? (timedMove.waveTimes?.length >= 2 ? 'double' : null);
    enemy.actWaveTimes = timedMove.waveTimes?.length ? timedMove.waveTimes : null;
    const group = move.target === 'allEnemies' || move.party;
    this.setBanner(move.name ?? key, 1.1, group ? 'danger' : '');
    if (['guard', 'heal', 'buff'].includes(kind)) {
      const living = live(this.enemies);
      const targets = kind === 'guard' || move.target === 'self' ? [enemy] :
        move.target === 'party' ? living : [weakest(living)];
      this.showEffect(enemy, targets, { ...timedMove, party: targets.length > 1 });
      const applySupport = () => {
        for (const target of targets) {
          if (target.hp <= 0) continue;
          if (kind === 'guard') this.applyStatus(target, 'guard', move.duration ?? 24);
          if (move.heal) this.heal(target, move.heal);
          if (move.status) this.applyStatus(target, move.status, move.duration);
        }
      };
      const supportDelay = timing.hitDelay ?? 0;
      if (supportDelay > 0) {
        this.pendingEvents.push({ at: this.now + supportDelay * GAME_TIME_SCALE, run: applySupport });
      } else {
        applySupport();
      }
      if (isEnemyAreaMove(timedMove)) this.startSpellFreeze(timedMove, timedMove);
      return;
    }
    const allies = live(this.heroes);
    const target = allies.find((hero) => hero.id === targetId) ?? allies[0];
    const targets = group ? allies : target ? [target] : [];
    this.showEffect(enemy, targets, { ...timedMove, party: group });
    if (isEnemyAreaMove(timedMove)) this.startSpellFreeze(timedMove, timedMove);
    if (timedMove.waveTimes?.length) {
      this.scheduleEnemyWaveAttack(enemy, targets, timedMove, magic, Boolean(warned));
      return;
    }
    const hitDelay = timing.hitDelay ?? 0;
    const t0 = this.now;
    if (!warned && targets.length) {
      const warnDelay = Math.max(0, hitDelay - PARRY_WARN_LEAD_SEC);
      if (warnDelay > 0) {
        this.pendingEvents.push({
          at: t0 + warnDelay * GAME_TIME_SCALE,
          run: () => this.warnParryTargets(live(targets)),
        });
      } else {
        this.warnParryTargets(targets);
      }
    }
    const applySingleEnemyHit = (impactTargets) => {
      if (!impactTargets.length) return;
      let anyCrit = false;
      let anyLanded = false;
      for (const hero of impactTargets) {
        if (this.tryParryHit(enemy, hero)) continue;
        anyLanded = true;
        const guarded = active(hero, 'guard', this.combatTime);
        const critical = this.random() < .08;
        const pierced = guarded && critical;
        if (pierced) delete hero.status.guard;
        if (critical) anyCrit = true;
        const blocked = guarded && !pierced;
        const armor = Math.min(1, (magic ? hero.res : hero.def) *
          (active(hero, 'aegis', this.combatTime) ? 1.35 : 1) *
          (!magic && active(hero, 'armorBreak', this.combatTime) ? .65 : 1));
        const attack = (active(enemy, 'powerBreak', this.combatTime) ? .65 : 1) *
          (active(enemy, 'frostbite', this.combatTime) ? .80 : 1);
        const row = !magic && hero.row === 'Back' ? .82 : 1;
        const rawDamage = Math.round(move.power * attack * (1 - armor) * (blocked ? .42 : 1) * row *
          (critical ? 1.5 : 1) * (enemy.enraged ? 1.1 : 1) * (.95 + this.random() * .10));
        const damage = this.absorbWithBarrier(hero, rawDamage);
        if (damage > 0) {
          this.stats.damage += Math.min(hero.hp, damage);
          const popupTag = pierced ? 'PIERCE!' : blocked ? 'GUARD' : critical ? 'CRITICAL!' : '';
          hero.hitDir = 1;
          hero.hitHeavy = group || critical;
          hero.hitCrit = critical;
          this.hurt(hero, damage, popupTag, move.hits);
        }
        const fx = this.pickRandomHitFx(timedMove.hitFx, null);
        if (fx) {
          this.emit({
            type: 'hitEffect', target: hero, effect: fx,
            ox: Math.round((this.random() - .5) * 12),
            oy: Math.round((this.random() - .5) * 8),
            flip: this.random() < .5,
            heavy: hero.hitHeavy,
          });
        }
        if (blocked) this.showEffect(enemy, [hero], { effect: 'guard-block', sound: 'block' });
        if (hero.hp && move.status) this.applyStatus(hero, move.status, move.duration);
        this.gain(hero, group ? 23 : 14);
      }
      if (anyLanded) {
        this.hitStop = group ? .1 : anyCrit ? .07 : .035;
        this.emit({
          type: 'shake',
          strength: group || anyCrit ? 3.2 : 1.35,
          dirX: 1,
          heavy: group || anyCrit,
          crit: anyCrit,
          target: impactTargets[0],
        });
      }
      this.updateOutcome();
    };
    if (hitDelay > 0) {
      this.pendingEvents.push({
        at: t0 + hitDelay * GAME_TIME_SCALE,
        run: () => {
          const livingTargets = live(targets);
          if (!livingTargets.length && !group) {
            const replacement = live(this.heroes)[0];
            if (replacement) livingTargets.push(replacement);
          }
          applySingleEnemyHit(livingTargets);
          if (move.summon?.pool?.length) this.resolveSummon(enemy, move.summon);
        },
      });
    } else {
      applySingleEnemyHit(targets);
      if (move.summon?.pool?.length) this.resolveSummon(enemy, move.summon);
    }
  }

  updateOutcome() {
    if (!live(this.heroes).length) {
      this.mode = 'defeat';
      this.emit({ type: 'sound', name: 'defeat' });
    } else if (!live(this.enemies).length) {
      for (const hero of this.heroes) this.cancelCast(hero);
      const hadBoss = this.enemies.some((enemy) => enemy.boss);
      this.waveClearedAt = this.now;
      this.mode = 'wave';
      this.activeId = null;
      if (this.round < this.rounds.length) {
        const nextSpec = this.rounds[this.round];
        const nextIsBoss = nextSpec.enemies.some((enemy) => enemy.boss);
        const nextLabel = nextIsBoss ? 'BOSS ROUND' : 'ROUND ' + (this.round + 1) + '/' + this.rounds.length;
        // Wait for full regular mob unravel (0.46 = 0.92s real) or full 8s boss disintegration (4.00 = 8.00s real) before curtain sweeps in
        const curtainStart = this.now + (hadBoss ? 4.08 : 0.50);
        const swapAt = curtainStart + 0.30;
        this.nextWave = swapAt;
        this.nextWaveCurtain = {
          startAt: curtainStart,
          peakInAt: curtainStart + 0.14,
          swapAt,
          liftAt: swapAt + 0.14,
          endAt: swapAt + 0.34,
          label: nextLabel,
          isBoss: nextIsBoss,
        };
      } else {
        // Final round cleared: hold 8.3s real time on a Boss so the full 8s bottom-to-top dissolve plays out
        this.nextWave = this.now + (hadBoss ? 4.15 : 0.65);
        this.nextWaveCurtain = null;
      }
    }
    if (!live(this.enemies).some((enemy) => enemy.id === this.targetId)) {
      this.targetId = live(this.enemies)[0]?.id ?? null;
    }
    if (this.allyId && !this.heroes.some((hero) => hero.id === this.allyId)) this.allyId = null;
    if (this.mode === 'battle' && !this.activeHero?.hp) this.selectReady();
  }

  tick(dt) {
    if (this.paused) return;
    const step = dt * GAME_TIME_SCALE;
    this.now += step;
    if (this.mode !== 'battle') {
      if (this.hitStop > 0) this.hitStop = Math.max(0, this.hitStop - step);
      if (this.spellFreeze && this.now >= this.spellFreeze.until) this.spellFreeze = null;
    }
    if (this.mode === 'wave' && this.now >= this.nextWave) {
      if (this.round < this.rounds.length) this.enterRound(this.round + 1);
      else {
        this.mode = 'victory';
        this.victoryAt = this.now;
        this.transition = {
          kind: 'victory',
          startedAt: this.now,
          duration: 1.1 * GAME_TIME_SCALE,
          realDuration: 1.1,
          round: this.round,
          totalRounds: this.rounds.length,
        };
        this.victorySummary = this.buildVictorySummary();
        this.emit({ type: 'sound', name: 'victory' });
      }
      return;
    }
    if (this.mode !== 'battle') return;
    for (const hero of this.heroes) {
      if (hero.parryUntil > 0 && hero.parryUntil < this.now) {
        if (!hero.parryHit && hero.hp > 0) {
          hero.parryLocked = true;
          hero.parryChain = 0;
          this.emit({ type: 'sound', name: 'parry-miss' });
        }
        hero.parryUntil = -10;
        hero.parryHit = false;
      }
    }
    if (this.pendingEvents.length) {
      const due = [];
      const rest = [];
      for (const item of this.pendingEvents) {
        if (item.at <= this.now) due.push(item);
        else rest.push(item);
      }
      if (due.length) {
        this.pendingEvents = rest;
        due.sort((a, b) => a.at - b.at);
        for (const item of due) {
          if (this.mode !== 'battle') break;
          item.run();
        }
        if (this.mode !== 'battle') return;
      }
    }
    if (this.hitStop > 0) {
      this.hitStop -= step;
      return;
    }
    if (this.cutIn) {
      this.cutIn.remaining -= step;
      if (this.cutIn.remaining <= 0) {
        const hero = this.heroes.find((unit) => unit.id === this.cutIn.heroId);
        this.cutIn = null;
        this.resolveHero(hero);
      }
      return;
    }
    if (this.spellFreeze) {
      if (this.now < this.spellFreeze.until) return;
      this.spellFreeze = null;
    }

    const slowMo = this.tacticalSlowMoEnabled &&
      this.tacticalSlowMoActive &&
      this.mode === 'battle' &&
      !this.paused &&
      !this.cutIn &&
      !this.spellFreeze;
    const pace = this.speed * (slowMo ? 0.25 : 1);

    this.combatTime += step * pace;
    for (const hero of live(this.heroes)) {
      if ((hero.barrierHp ?? 0) > 0 && !active(hero, 'iceBarrier', this.combatTime)) {
        hero.barrierHp = 0;
        hero.barrierMax = 0;
      }
      if (active(hero, 'regen', this.combatTime) && this.combatTime >= hero.regenTick) {
        this.heal(hero, 185);
        hero.regenTick += 2;
      }
      if (hero.cast) {
        hero.cast.remaining -= step * pace;
        if (hero.cast.remaining <= 0) this.resolveHero(hero);
        if (this.cutIn || this.spellFreeze || this.mode !== 'battle') return;
      } else if (hero.parryUntil <= this.now) {
        const haste = active(hero, 'haste', this.combatTime) ? 1.55 : 1;
        const slow = active(hero, 'slow', this.combatTime) ? .65 : 1;
        hero.atb = Math.min(1, hero.atb + step * pace * .18525 * hero.rate * haste * slow);
      }
    }

    for (const enemy of live(this.enemies)) {
      if (active(enemy, 'regen', this.combatTime) && this.combatTime >= enemy.regenTick) {
        this.heal(enemy, 185);
        enemy.regenTick += 2;
      }
      if (active(enemy, 'burn', this.combatTime) && this.combatTime >= (enemy.burnTick ?? Infinity)) {
        const burnDmg = Math.max(45, Math.round(enemy.maxHp * 0.035));
        enemy.burnTick += 3.0;
        this.hurt(enemy, burnDmg, 'BURN');
        this.emit({ type: 'hitEffect', target: enemy, effect: 'hit-scorch-flare', ox: 0, oy: 0, flip: this.random() < .5 });
        if (enemy.hp <= 0) {
          enemy.koAt = this.now;
          enemy.atb = 0;
          enemy.cast = null;
          enemy.brokenRemaining = 0;
          this.updateOutcome();
          if (this.mode !== 'battle') return;
          continue;
        }
      }
      if (enemy.brokenRemaining > 0) {
        enemy.brokenRemaining = Math.max(0, enemy.brokenRemaining - dt * (slowMo ? 0.25 : 1));
        if (enemy.brokenRemaining <= 0) {
          enemy.poise = enemy.maxPoise;
          enemy.brokenDuration = 0;
          enemy.brokenAt = -10;
        }
        continue;
      }
      if (enemy.cast) {
        enemy.cast.remaining -= enemy.cast.warned ? step : step * pace;
        if (!enemy.cast.warned) {
          const move = ENEMY_MOVES[enemy.cast.key];
          const kind = move ? moveKind(move) : 'damage';
          if (move && !['guard', 'heal', 'buff'].includes(kind)) {
            const timing = resolveMoveTiming(move);
            const firstImpactSec = timing.waveTimes?.length ? timing.waveTimes[0] : (timing.hitDelay ?? 0);
            const preCastWarnLeadB = Math.max(0, PARRY_WARN_LEAD_SEC - firstImpactSec) * GAME_TIME_SCALE;
            if (preCastWarnLeadB > 0 && enemy.cast.remaining <= preCastWarnLeadB) {
              enemy.cast.warned = true;
              const allies = live(this.heroes);
              const group = move.target === 'allEnemies' || move.party;
              const target = allies.find((hero) => hero.id === enemy.cast.targetId) ?? allies[0];
              this.warnParryTargets(group ? allies : target ? [target] : []);
            }
          }
        }
        if (enemy.cast.remaining <= 0) this.resolveEnemy(enemy);
        if (this.spellFreeze || this.mode !== 'battle') return;
      } else if (enemy.breatheNext && this.now >= enemy.enrageUntil) {
        this.enemyCast(enemy, true);
      } else if (!enemy.breatheNext) {
        enemy.atb = Math.min(1, enemy.atb + step * pace * .131625 * enemy.rate *
          (active(enemy, 'haste', this.combatTime) ? 1.55 : 1) *
          (active(enemy, 'slow', this.combatTime) ? .65 : 1) *
          (active(enemy, 'shock', this.combatTime) ? .75 : 1) *
          (enemy.enraged ? 1.22 : 1));
        if (enemy.atb >= 1) {
          this.enemyCast(enemy, enemy.enraged && enemy.turn % 3 === 2);
          if (enemy.cast?.inferno) enemy.turn++;
        }
      }
    }

    if (!this.activeHero || !ready(this.activeHero)) this.selectReady();
    if (this.auto && this.activeHero) this.autoTurn(this.activeHero);
    this.syncAtbPhases();
  }

  buildVictorySummary() {
    const wavesCleared = this.rounds.length;
    const finalRound = this.rounds[wavesCleared - 1];
    const bossEnemy = finalRound?.enemies?.find((e) => e.boss);
    const bossName = bossEnemy
      ? `${bossEnemy.name.split(',')[0]} defeated`
      : `${finalRound?.name ?? 'Encounter'} cleared`;
    const ratings = rateMedals(this.stats);
    const totalMedalPts = ratings.reduce((sum, r) => sum + r.medals, 0);
    const medals = Math.min(3, Math.max(1, Math.round(totalMedalPts / 3)));
    const durationSec = Math.max(1, Math.round(this.now / GAME_TIME_SCALE));
    const waveBonus = wavesCleared * 40;
    const goldEarned = this.gold + waveBonus;
    const treasuryBefore = this.progression?.gold ?? 0;
    const treasuryTotal = treasuryBefore + goldEarned;

    const rarityRank = { rare: 0, uncommon: 1, common: 2 };
    const items = Object.entries(this.itemDrops)
      .filter(([id, qty]) => qty > 0 && ITEMS[id])
      .map(([id, qty]) => {
        const spec = ITEMS[id];
        return {
          id: spec.id,
          name: spec.name,
          qty,
          rarity: spec.rarity ?? 'common',
          icon: spec.icon ?? 'potion',
          desc: spec.desc ?? '',
        };
      })
      .sort((a, b) => (rarityRank[a.rarity] ?? 9) - (rarityRank[b.rarity] ?? 9) || b.qty - a.qty || a.name.localeCompare(b.name));

    if (!items.length && ITEMS.potion) {
      items.push({
        id: 'potion',
        name: ITEMS.potion.name,
        qty: 1,
        rarity: ITEMS.potion.rarity ?? 'common',
        icon: ITEMS.potion.icon ?? 'potion',
        desc: ITEMS.potion.desc,
      });
    }

    const expGain = Math.max(40, this.expEarned);
    const baseMastery = Math.max(12, this.masteryBaseEarned);

    const heroes = this.heroes.map((hero) => {
      const progHero = this.progression?.heroes?.[hero.id] ?? { level: 1, exp: 0, weaponMastery: {} };
      const lvlBefore = Math.max(1, progHero.level ?? 1);
      const expBefore = Math.max(0, progHero.exp ?? 0);
      const expMaxBefore = expForNextLevel(lvlBefore);

      let lvlAfter = lvlBefore;
      let remExp = expBefore + expGain;
      while (remExp >= expForNextLevel(lvlAfter)) {
        remExp -= expForNextLevel(lvlAfter);
        lvlAfter++;
      }
      const expAfter = remExp;
      const expMaxAfter = expForNextLevel(lvlAfter);
      const statDelta = formatStatDelta(hero, lvlAfter - lvlBefore);

      const weaponId = hero.loadout?.weapon ?? 'sword_knight_steel';
      const weaponName = getWeaponLabel(weaponId);
      const progMast = progHero.weaponMastery?.[weaponId] ?? { rank: 1, xp: 0 };
      const rankBefore = Math.max(1, progMast.rank ?? 1);
      const mastBefore = Math.max(0, progMast.xp ?? 0);
      const mastMaxBefore = masteryForNextRank(rankBefore);
      const mastGain = baseMastery + (this.heroActions[hero.id] ?? 0) * 4;

      let rankAfter = rankBefore;
      let remMast = mastBefore + mastGain;
      while (remMast >= masteryForNextRank(rankAfter)) {
        remMast -= masteryForNextRank(rankAfter);
        rankAfter++;
      }
      const mastAfter = remMast;
      const mastMaxAfter = masteryForNextRank(rankAfter);

      return {
        id: hero.id,
        name: hero.name,
        role: hero.job,
        weaponId,
        weaponName,
        lvlBefore,
        lvlAfter,
        expBefore,
        expMaxBefore,
        expAfter,
        expMaxAfter,
        expGain,
        statDelta,
        rankBefore,
        rankAfter,
        mastBefore,
        mastMaxBefore,
        mastAfter,
        mastMaxAfter,
        mastGain,
      };
    });

    return {
      zoneName: this.battleContext?.zoneTitle ?? null,
      bossName,
      wavesCleared,
      medals,
      durationSec,
      goldEarned,
      waveBonus,
      treasuryBefore,
      treasuryTotal,
      items,
      heroes,
    };
  }

  snapshot() {
    this.syncAtbPhases();
    return structuredClone({
      mode: this.mode, round: this.round, speed: this.speed, paused: this.paused,
      tacticalSlowMoEnabled: this.tacticalSlowMoEnabled,
      tacticalSlowMoActive: this.tacticalSlowMoActive,
      auto: this.auto, heroes: this.heroes, enemies: this.enemies, activeId: this.activeId,
      targetId: this.targetId, allyId: this.allyId, banner: this.banner, cutIn: this.cutIn,
      spellFreeze: this.spellFreeze, transition: this.transition,
      stats: this.stats, loot: this.loot, gold: this.gold, lootDrops: this.lootDrops,
      items: this.items, medals: rateMedals(this.stats),
      victorySummary: this.victorySummary,
    });
  }
}
