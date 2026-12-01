import { ABILITIES, DOLL_CATALOG, ENEMY_MOVES, HEROES, ITEMS, ROUNDS, SPEEDS, moveKind, rateMedals } from './data.js';

const live = (units) => units.filter((unit) => unit.hp > 0);
const ready = (hero) => hero.hp > 0 && hero.atb >= 1 && !hero.cast;
const health = (unit) => unit.hp / unit.maxHp;
const weakest = (units) => live(units).reduce((lowest, unit) =>
  !lowest || health(unit) < health(lowest) ? unit : lowest, null);
const active = (unit, status, time) => (unit.status[status] ?? 0) > time;

function affinity(move, unit) {
  const elements = move.elements ?? [];
  if (elements.some((element) => unit.weak?.includes(element))) return ['WEAKNESS!', 1.7];
  if (elements.length && elements.every((element) => unit.resist?.includes(element))) return ['RESIST', .55];
  return ['', 1];
}

function makeUnit(spec, initialAtb) {
  return {
    ...spec, maxHp: spec.hp, atb: initialAtb, cast: null, status: {},
    hitAt: -10, actAt: -10, koAt: -10,
  };
}

export class Battle {
  constructor({ random = Math.random, emit = () => {} } = {}) {
    this.random = random;
    this.emit = emit;
    this.speed = 2;
    this.auto = false;
    this.reset();
  }

  reset() {
    this.mode = 'title';
    this.round = 0;
    this.paused = false;
    this.now = 0;
    this.combatTime = 0;
    this.hitStop = 0;
    this.nextWave = 0;
    this.cutIn = null;
    this.banner = { name: 'Citadel of Ash', until: 0 };
    this.stats = { actions: 0, damage: 0, bossIce: 0 };
    this.loot = 0;
    this.activeId = null;
    this.displayId = HEROES[0].id;
    this.items = Object.fromEntries(Object.values(ITEMS).map(({ id, qty }) => [id, qty]));
    this.targetId = null;
    this.allyId = null;
    this.heroes = HEROES.map((spec, index) => ({
      ...makeUnit(spec, [.62, .65, .72, .55][index % 4]),
      loadout: { ...spec.loadout },
      sb: 50,
      charges: Object.fromEntries(spec.commands.filter((key) => ABILITIES[key].uses !== undefined)
        .map((key) => [key, ABILITIES[key].uses])),
    }));
    this.enemies = [];
  }

  setHeroGear(heroId, slot, value) {
    const hero = this.heroes.find((unit) => unit.id === heroId);
    const list = DOLL_CATALOG[slot];
    if (!hero || !list?.some((item) => item.id === value)) return false;
    hero.loadout[slot] = value;
    return true;
  }

  startBattle() {
    this.reset();
    this.enterRound(1);
  }

  enterRound(round) {
    if (!Number.isInteger(round) || !ROUNDS[round - 1]) return false;
    this.round = round;
    this.mode = 'battle';
    this.paused = false;
    this.cutIn = null;
    this.hitStop = 0;
    this.nextWave = 0;
    this.enemies = ROUNDS[round - 1].enemies.map((spec, index) => ({
      ...makeUnit(spec, spec.boss ? .28 : .16 + index * .19),
      id: 'enemy-' + index, turn: 0, enraged: false, breatheNext: false,
      charges: Object.fromEntries(spec.ai.filter((key) => ENEMY_MOVES[key].uses !== undefined)
        .map((key) => [key, ENEMY_MOVES[key].uses])),
    }));
    this.targetId = this.enemies[0].id;
    this.setBanner(this.enemies.some((unit) => unit.boss) ? 'BOSS BATTLE' : 'ROUND ' + round + '/' + ROUNDS.length, 1.25, 'round');
    this.emit({ type: 'round' });
    this.selectReady();
    return true;
  }

  triggerRound(round) {
    if (!Number.isInteger(round) || !ROUNDS[round - 1]) return false;
    if (this.mode !== 'battle') this.reset();
    for (const hero of this.heroes) this.cancelCast(hero);
    return this.enterRound(round);
  }

  setSpeed(speed) {
    if (SPEEDS.includes(speed)) this.speed = speed;
    return this.speed;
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
    return ROUNDS[Math.max(0, this.round - 1)].stage;
  }

  get activeHero() {
    return this.heroes.find((hero) => hero.id === this.activeId);
  }

  get displayHero() {
    return this.activeHero ?? this.heroes.find((hero) => hero.id === this.displayId);
  }

  selectReady(after) {
    const index = this.heroes.findIndex((hero) => hero.id === after);
    for (let offset = 1; offset <= this.heroes.length; offset++) {
      const hero = this.heroes[(index + offset) % this.heroes.length];
      if (!ready(hero)) continue;
      this.activeId = hero.id;
      this.displayId = hero.id;
      return;
    }
    this.activeId = null;
    if (this.displayHero.hp <= 0) this.displayId = live(this.heroes)[0]?.id ?? this.displayId;
  }

  skip() {
    if (!this.interactive || !this.activeHero) return false;
    const previous = this.activeId;
    this.selectReady(previous);
    return previous !== this.activeId;
  }

  get interactive() {
    return this.mode === 'battle' && !this.paused && !this.cutIn;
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

  cycleTarget() {
    if (!this.interactive) return;
    const enemies = live(this.enemies);
    const index = enemies.findIndex((enemy) => enemy.id === this.targetId);
    if (enemies.length) this.targetId = enemies[(index + 1) % enemies.length].id;
  }

  canUse(hero, key) {
    const move = ABILITIES[key];
    return !!move && !!hero && ready(hero) && hero.commands.includes(key) &&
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
        Object.entries(unit.charges).some(([key, uses]) => uses < ABILITIES[key].uses))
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
    this.allyId = null;
    hero.atb = 0;
    delete hero.status.guard;
    for (const target of targets) {
      if (item.kind === 'aegis') this.applyStatus(target, 'aegis', item.power);
      if (item.kind === 'heal') this.heal(target, item.power);
      if (item.kind === 'revive') this.heal(target, Math.max(1, Math.round(target.maxHp * item.power / 100)));
      if (item.kind === 'restore') {
        for (const key of Object.keys(target.charges)) {
          target.charges[key] = Math.min(ABILITIES[key].uses, target.charges[key] + item.power);
        }
      }
    }
    this.setBanner(item.name);
    this.showEffect(hero, targets, { effect: item.kind === 'aegis' ? 'heal-aoe' : 'heal', sound: 'heal', party: item.kind === 'aegis' });
    this.selectReady(hero.id);
    return true;
  }

  queue(hero, key, chosen) {
    const move = ABILITIES[key];
    const target = move.target === 'self' ? hero : move.target === 'ally'
      ? chosen ?? live(this.heroes).find((unit) => unit.id === this.allyId) ?? weakest(this.heroes)
      : chosen ?? live(this.enemies).find((unit) => unit.id === this.targetId);
    if (move.target === 'ally' && !chosen) this.allyId = null;
    if (move.uses !== undefined) hero.charges[key]--;
    if (move.cost) hero.sb -= move.cost;
    if (move.kind !== 'guard') delete hero.status.guard;
    hero.cast = { key, targetId: target?.id, remaining: move.cast, duration: move.cast };
    hero.atb = 0;
    if (hero.id === this.activeId) this.selectReady(hero.id);
    this.emit({ type: 'sound', name: 'select' });
  }

  cancelCast(hero) {
    if (!hero.cast) return;
    const { uses, cost } = ABILITIES[hero.cast.key];
    if (uses) hero.charges[hero.cast.key]++;
    if (cost) this.gain(hero, cost);
    hero.cast = null;
    if (hero.hp > 0) hero.atb = 1;
  }

  autoTurn(hero) {
    const use = (key) => this.canUse(hero, key);
    const allies = live(this.heroes);
    const wounded = weakest(allies);
    const enemies = live(this.enemies);
    const focus = enemies.find((unit) => unit.id === this.targetId) ?? enemies[0];
    if (hero.id === 'lyra') {
      if (use('sb_lyra') && (allies.filter((unit) => health(unit) < .7).length >= 2 ||
          health(wounded) < .3)) return this.queue(hero, 'sb_lyra');
      if (use('curaga') && health(wounded) < .55) return this.queue(hero, 'curaga', wounded);
      const recipient = [...allies].reverse().find((unit) =>
        ['sera', 'kael'].includes(unit.id) && !active(unit, 'haste', this.combatTime));
      if (use('haste') && recipient) return this.queue(hero, 'haste', recipient);
    }
    const soul = hero.souls.find(use);
    if (hero.id !== 'lyra' && use(soul) && (this.round === ROUNDS.length || enemies.length > 1 || focus.hp > 1100)) {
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
    const conservingIce = this.round < ROUNDS.length && counters.every((key) => ABILITIES[key].elements.includes('Ice'));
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
  }

  applyStatus(unit, status, duration = 15) {
    unit.status[status] = this.combatTime + duration;
    if (status === 'regen') unit.regenTick = this.combatTime + 2;
  }

  showEffect(actor, targets, action) {
    if (action.effect) this.emit({
      type: 'effect', actor, targets, effect: action.effect, extra: action.extra,
      group: action.party || action.target === 'party' || action.target === 'allEnemies',
    });
    if (action.sound) this.emit({ type: 'sound', name: action.sound });
  }

  heal(target, amount, tag = '') {
    const restored = Math.min(amount, target.maxHp - target.hp);
    target.hp += restored;
    if (restored) this.emit({ type: 'popup', target, value: '+' + restored, tag, heal: true });
  }

  hurt(target, amount, tag = '', hits = 1) {
    target.hp = Math.max(0, target.hp - amount);
    target.hitAt = this.now;
    const perHit = Math.floor(amount / hits);
    for (let index = 0; index < hits; index++) {
      this.emit({ type: 'popup', target, value: perHit + (index === hits - 1 ? amount % hits : 0),
        tag: index === 0 ? tag : '', delay: index * .11, offset: index * 9 });
    }
    if (target.hp) return;
    target.koAt = this.now;
    target.atb = 0;
    if (target.commands) this.cancelCast(target);
    else {
      target.cast = null;
      this.loot += target.loot;
    }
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
      return;
    }
    hero.cast = null;
    hero.actAt = this.now;
    hero.jumped = move.jump ?? false;
    this.stats.actions++;
    this.setBanner(move.name);
    if (kind === 'guard') {
      this.applyStatus(hero, 'guard', move.duration ?? 24);
      this.emit({ type: 'popup', target: hero, value: 'GUARD', heal: true });
      this.showEffect(hero, [hero], move);
    } else if (kind === 'heal' || kind === 'buff') {
      const allies = live(this.heroes);
      const single = move.target === 'self' ? hero : allies.find((ally) => ally.id === targetId) ?? weakest(allies);
      const targets = move.target === 'party' ? allies : [single];
      this.showEffect(hero, targets, move);
      for (const target of targets) {
        if (move.heal) this.heal(target, move.heal);
        if (move.status) this.applyStatus(target, move.status, move.duration);
        if (!move.heal) this.emit({ type: 'popup', target, value: move.name === 'Haste' ? 'HASTE' : 'AEGIS', heal: true });
      }
    } else {
      const enemies = live(this.enemies);
      const target = enemies.find((enemy) => enemy.id === targetId) ??
        enemies.find((enemy) => enemy.id === this.targetId) ?? enemies[0];
      const targets = move.target === 'allEnemies' ? enemies : [target];
      this.showEffect(hero, targets, move);
      let weakness = false;
      for (const enemy of targets) {
        const [tag, multiplier] = affinity(move, enemy);
        const critical = !magic && this.random() < .09;
        const defense = magic ? enemy.res : enemy.def *
          (active(enemy, 'armorBreak', this.combatTime) ? .65 : 1);
        const base = magic ? hero.magic : hero.attack * (hero.row === 'Back' ? .87 : 1);
        const damage = Math.round(base * move.power * (1 - defense) * multiplier *
          (active(enemy, 'guard', this.combatTime) ? .42 : 1) * (active(enemy, 'aegis', this.combatTime) ? .75 : 1) *
          (critical ? 1.45 : 1) * (.94 + this.random() * .12));
        this.hurt(enemy, damage, tag || (critical ? 'CRITICAL!' : ''), move.hits);
        if (move.status && enemy.hp) {
          this.applyStatus(enemy, move.status, move.duration);
          this.emit({ type: 'popup', target: enemy, value: 'BREAK!', delay: .24, offset: 14 });
        }
        if (multiplier > 1) {
          weakness = true;
          if (enemy.boss && move.elements.includes('Ice')) this.stats.bossIce++;
        }
      }
      this.hitStop = .055;
      this.emit({ type: 'shake', strength: move.cost ? 3 : 1 });
      if (weakness) this.gain(hero, 19);
    }
    if (!move.cost) this.gain(hero, kind === 'damage' || magic ? 28 : 25);
    this.updateOutcome();
    if (this.mode === 'battle') this.checkEnrage();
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
    const key = inferno ? 'Inferno Breath' : available.length ? available[enemy.turn++ % available.length] : null;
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

  resolveEnemy(enemy) {
    const { key, targetId } = enemy.cast;
    const move = ENEMY_MOVES[key];
    const kind = moveKind(move);
    const magic = kind === 'magic';
    enemy.cast = null;
    enemy.actAt = this.now;
    const group = move.target === 'allEnemies' || move.party;
    this.setBanner(move.name ?? key, 1.1, group ? 'danger' : '');
    if (['guard', 'heal', 'buff'].includes(kind)) {
      const living = live(this.enemies);
      const targets = kind === 'guard' || move.target === 'self' ? [enemy] :
        move.target === 'party' ? living : [weakest(living)];
      this.showEffect(enemy, targets, { ...move, party: targets.length > 1 });
      for (const target of targets) {
        if (kind === 'guard') this.applyStatus(target, 'guard', move.duration ?? 24);
        if (move.heal) this.heal(target, move.heal);
        if (move.status) this.applyStatus(target, move.status, move.duration);
      }
      return;
    }
    const allies = live(this.heroes);
    const target = allies.find((hero) => hero.id === targetId) ?? allies[0];
    const targets = group ? allies : [target];
    this.showEffect(enemy, targets, { ...move, party: group });
    for (const hero of targets) {
      const guard = active(hero, 'guard', this.combatTime) ? .42 : 1;
      const armor = Math.min(1, (magic ? hero.res : hero.def) *
        (active(hero, 'aegis', this.combatTime) ? 1.35 : 1) *
        (!magic && active(hero, 'armorBreak', this.combatTime) ? .65 : 1));
      const attack = active(enemy, 'powerBreak', this.combatTime) ? .65 : 1;
      const row = !magic && hero.row === 'Back' ? .82 : 1;
      const damage = Math.round(move.power * attack * (1 - armor) * guard * row *
        (enemy.enraged ? 1.1 : 1) * (.95 + this.random() * .10));
      this.stats.damage += Math.min(hero.hp, damage);
      this.hurt(hero, damage, guard < 1 ? 'GUARD' : '', move.hits);
      if (hero.hp && move.status) this.applyStatus(hero, move.status, move.duration);
      this.gain(hero, group ? 23 : 14);
    }
    this.hitStop = group ? .1 : .035;
    this.emit({ type: 'shake', strength: group ? 3 : 1 });
    this.updateOutcome();
  }

  updateOutcome() {
    if (!live(this.heroes).length) {
      this.mode = 'defeat';
      this.emit({ type: 'sound', name: 'defeat' });
    } else if (!live(this.enemies).length) {
      for (const hero of this.heroes) this.cancelCast(hero);
      this.nextWave = this.now + (this.round === ROUNDS.length ? 1.65 : 1.95);
      this.mode = 'wave';
      this.activeId = null;
      if (this.round < ROUNDS.length) this.setBanner('GATE CLEARED', 1.65, 'round');
    }
    if (!live(this.enemies).some((enemy) => enemy.id === this.targetId)) {
      this.targetId = live(this.enemies)[0]?.id ?? null;
    }
    if (this.allyId && !this.heroes.some((hero) => hero.id === this.allyId)) this.allyId = null;
    if (this.mode === 'battle' && !this.activeHero?.hp) this.selectReady();
  }

  tick(dt) {
    if (this.paused) return;
    this.now += dt;
    if (this.mode === 'wave' && this.now >= this.nextWave) {
      if (this.round < ROUNDS.length) this.enterRound(this.round + 1);
      else {
        this.mode = 'victory';
        this.emit({ type: 'sound', name: 'victory' });
      }
      return;
    }
    if (this.mode !== 'battle') return;
    if (this.hitStop > 0) {
      this.hitStop -= dt;
      return;
    }
    if (this.cutIn) {
      this.cutIn.remaining -= dt;
      if (this.cutIn.remaining <= 0) {
        const hero = this.heroes.find((unit) => unit.id === this.cutIn.heroId);
        this.cutIn = null;
        this.resolveHero(hero);
      }
      return;
    }

    this.combatTime += dt * this.speed;
    for (const hero of live(this.heroes)) {
      if (active(hero, 'regen', this.combatTime) && this.combatTime >= hero.regenTick) {
        this.heal(hero, 185);
        hero.regenTick += 2;
      }
      if (hero.cast) {
        hero.cast.remaining -= dt;
        if (hero.cast.remaining <= 0) this.resolveHero(hero);
        if (this.cutIn || this.mode !== 'battle') return;
      } else {
        const haste = active(hero, 'haste', this.combatTime) ? 1.55 : 1;
        hero.atb = Math.min(1, hero.atb + dt * this.speed * .19 * hero.rate * haste);
      }
    }

    for (const enemy of live(this.enemies)) {
      if (active(enemy, 'regen', this.combatTime) && this.combatTime >= enemy.regenTick) {
        this.heal(enemy, 185);
        enemy.regenTick += 2;
      }
      if (enemy.cast) {
        enemy.cast.remaining -= dt;
        if (enemy.cast.remaining <= 0) this.resolveEnemy(enemy);
        if (this.mode !== 'battle') return;
      } else if (enemy.breatheNext && this.now >= enemy.enrageUntil) {
        this.enemyCast(enemy, true);
      } else if (!enemy.breatheNext) {
        enemy.atb = Math.min(1, enemy.atb + dt * this.speed * .135 * enemy.rate *
          (active(enemy, 'haste', this.combatTime) ? 1.55 : 1) * (enemy.enraged ? 1.22 : 1));
        if (enemy.atb >= 1) {
          this.enemyCast(enemy, enemy.enraged && enemy.turn % 3 === 2);
          if (enemy.cast?.inferno) enemy.turn++;
        }
      }
    }

    if (!this.activeHero || !ready(this.activeHero)) this.selectReady();
    if (this.auto && this.activeHero) this.autoTurn(this.activeHero);
  }

  snapshot() {
    return structuredClone({
      mode: this.mode, round: this.round, speed: this.speed, paused: this.paused,
      auto: this.auto, heroes: this.heroes, enemies: this.enemies, activeId: this.activeId,
      targetId: this.targetId, allyId: this.allyId, banner: this.banner, cutIn: this.cutIn,
      stats: this.stats, loot: this.loot, items: this.items, medals: rateMedals(this.stats),
    });
  }
}
