import test from 'node:test';
import assert from 'node:assert/strict';
import { ABILITIES, ENEMY_TEMPLATES, GAME_TIME_SCALE } from '../src/data.js';
import {
  Battle,
  POISE_BASE_CHIP,
  POISE_BREAK_BOSS_SEC,
  POISE_BREAK_ELITE_SEC,
  POISE_EXPOSED_MULT,
  POISE_HEAVY_CHIP,
  POISE_PARRY_CHIP,
  POISE_SOUL_CHIP,
  POISE_WEAK_CHIP,
  isEliteOrBoss,
} from '../src/engine.js';

function makeBossRound(hp = 12500) {
  return {
    name: 'Test Boss',
    enemies: [{
      ...ENEMY_TEMPLATES.boss,
      name: 'Ignis Rex',
      hp,
      boss: true,
      loot: 5,
      weak: ['Ice'],
      ai: ['Claw Swipe'],
      ultimate: 'Inferno Breath',
    }],
  };
}

function makeEliteAndMobRound() {
  return {
    name: 'Mixed Round',
    enemies: [
      { ...ENEMY_TEMPLATES.imp, name: 'Regular Imp', hp: 900, loot: 1, boss: false, elite: false },
      { ...ENEMY_TEMPLATES.imp, name: 'Loot Elite', hp: 1800, loot: 3, boss: false },
      { ...ENEMY_TEMPLATES.imp, name: 'Flagged Elite', hp: 1800, loot: 1, elite: true, boss: false },
    ],
  };
}

// Guards: Pillar 2 Boss & Elite-only Poise initialization (regular mobs have 0 poise)
test('Only Bosses and Elites receive maxPoise > 0 and snapshot exposes poise fields', () => {
  const b1 = new Battle();
  b1.startSingleEncounter(makeEliteAndMobRound());
  const [mob, lootElite, flaggedElite] = b1.enemies;

  assert.equal(isEliteOrBoss(mob), false);
  assert.equal(mob.maxPoise, 0);
  assert.equal(mob.poise, 0);

  assert.equal(isEliteOrBoss(lootElite), true);
  assert.equal(lootElite.maxPoise, 65);
  assert.equal(lootElite.poise, 65);
  assert.equal(lootElite.brokenRemaining, 0);
  assert.equal(lootElite.brokenDuration, 0);
  assert.equal(lootElite.brokenAt, -10);
  assert.equal(lootElite.interruptedAt, -10);

  assert.equal(isEliteOrBoss(flaggedElite), true);
  assert.equal(flaggedElite.maxPoise, 65);
  assert.equal(flaggedElite.poise, 65);

  const b2 = new Battle();
  b2.startSingleEncounter(makeBossRound(10000));
  assert.equal(b2.enemies[0].maxPoise, 100);

  const b3 = new Battle();
  b3.startSingleEncounter(makeBossRound(12000));
  assert.equal(b3.enemies[0].maxPoise, 120);

  const snap = b3.snapshot();
  const snapBoss = snap.enemies[0];
  for (const key of ['poise', 'maxPoise', 'brokenRemaining', 'brokenDuration', 'brokenAt', 'interruptedAt']) {
    assert.ok(key in snapBoss, `snapshot enemy missing ${key}`);
  }
});

// Guards: Pillar 2 Natural Poise Breakers (Parry -28, Weakness +18, Heavy/Soul Arts, Multi-Hit waves)
test('Parry, Weakness, Heavy/Soul Arts, and multi-hit waves chip poise accurately', () => {
  const battle = new Battle({ random: () => 0.5 });
  battle.startSingleEncounter(makeBossRound(15000));
  const boss = battle.enemies[0];
  const hero = battle.heroes[0];
  assert.equal(boss.maxPoise, 120);

  // 1. Perfect Parry chips POISE_PARRY_CHIP (28)
  assert.equal(battle.parry(hero.id), true);
  assert.equal(battle.tryParryHit(boss, hero), true);
  assert.equal(boss.poise, 120 - POISE_PARRY_CHIP);

  // 2. Normal mob is immune to poise chip
  const mobBattle = new Battle({ random: () => 0.5 });
  mobBattle.startSingleEncounter(makeEliteAndMobRound());
  const mob = mobBattle.enemies[0];
  assert.equal(mobBattle.chipPoise(mob, 50, 'parry'), false);
  assert.equal(mob.poise, 0);

  // 3. Single-hit Weakness + Base skill chips POISE_WEAK_CHIP + POISE_BASE_CHIP
  const iceWeakBoss = boss;
  const beforeWeak = iceWeakBoss.poise;
  hero.cast = { key: 'blizzara', targetId: iceWeakBoss.id, remaining: 0, duration: 0.5 };
  battle.resolveHero(hero);
  // Advance past hitDelay / waveTimes
  for (let i = 0; i < 120; i++) battle.tick(0.05);
  const blizzaraMove = ABILITIES.blizzara;
  const expectedHeavy = blizzaraMove.cost > 0
    ? POISE_SOUL_CHIP
    : (blizzaraMove.folder === 'Soul Arts' || blizzaraMove.folder === 'AoE' || (blizzaraMove.power ?? 0) >= 2.2)
      ? POISE_HEAVY_CHIP
      : POISE_BASE_CHIP;
  const expectedWeakChip = POISE_WEAK_CHIP + expectedHeavy;
  assert.ok(
    Math.abs((beforeWeak - iceWeakBoss.poise) - expectedWeakChip) < 1e-6,
    `expected poise chip ${expectedWeakChip}, got ${beforeWeak - iceWeakBoss.poise}`
  );

  // 4. Multi-hit Soul Break distributes poise chip across waves
  const sbBattle = new Battle({ random: () => 0.5 });
  sbBattle.startSingleEncounter(makeBossRound(15000));
  const sbBoss = sbBattle.enemies[0];
  const sbHero = sbBattle.heroes.find((h) => h.commands.includes('phoenix')) ?? sbBattle.heroes[0];
  if (sbHero.commands.includes('phoenix')) {
    sbHero.sb = 200;
    sbHero.cast = { key: 'phoenix', targetId: sbBoss.id, remaining: 0, duration: 0.5, shown: true };
    sbBattle.resolveHero(sbHero);
    sbBattle.spellFreeze = null;
    // Tick partway through waves: poise should be partially chipped before final wave
    for (let i = 0; i < 40; i++) sbBattle.tick(0.05);
    assert.ok(sbBoss.poise < sbBoss.maxPoise, 'multi-hit skill should chip poise on early waves');
    const midPoise = sbBoss.poise;
    for (let i = 0; i < 80; i++) sbBattle.tick(0.05);
    assert.ok(sbBoss.poise <= midPoise, 'subsequent waves should continue chipping poise');
  }
});

// Guards: Pillar 2 Cast Interrupt, ATB freeze, 1.4x Exposed damage, spellFreeze pause, recovery & mid-break KO
test('Breaking poise interrupts active boss cast, freezes ATB, applies 1.4x Exposed, pauses on spellFreeze, recovers, and handles KO', () => {
  const events = [];
  const battle = new Battle({ random: () => 0.5, emit: (e) => events.push(e) });
  battle.startSingleEncounter(makeBossRound(15000));
  const boss = battle.enemies[0];
  const hero = battle.heroes[0];

  // Put boss in active ultimate cast
  boss.cast = { key: 'Inferno Breath', targetId: hero.id, duration: 3.2, remaining: 2.0, inferno: true };
  boss.breatheNext = true;
  boss.atb = 0.75;

  // Chip poise to 0 to trigger break
  battle.chipPoise(boss, boss.maxPoise, 'parry');

  assert.equal(boss.poise, 0);
  assert.equal(boss.cast, null, 'active boss cast must be cancelled on poise break');
  assert.equal(boss.breatheNext, false);
  assert.equal(boss.atb, 0);
  assert.equal(boss.brokenDuration, POISE_BREAK_BOSS_SEC);
  assert.equal(boss.brokenRemaining, POISE_BREAK_BOSS_SEC);
  assert.equal(boss.interruptedAt, battle.now);
  assert.equal(battle.banner.name, 'CAST INTERRUPTED \u00b7 POISE BROKEN!');
  assert.equal(battle.banner.style, 'break');
  assert.ok(events.some((e) => e.type === 'sound' && e.name === 'stagger-break'), 'must emit stagger-break sound');
  assert.ok(events.some((e) => e.type === 'hitEffect' && e.target === boss), 'must emit hitEffect on break');
  assert.ok(events.some((e) => e.type === 'popup' && e.target === boss && e.value === 'BREAK!'), 'must emit BREAK! popup');

  // Verify Exposed 1.4x damage multiplier and EXPOSED! popup tag
  const unbrokenBattle = new Battle({ random: () => 0.5 });
  unbrokenBattle.startSingleEncounter(makeBossRound(15000));
  const uBoss = unbrokenBattle.enemies[0];
  const uHero = unbrokenBattle.heroes[0];
  uHero.cast = { key: 'attack', targetId: uBoss.id, remaining: 0, duration: 0.6 };
  unbrokenBattle.resolveHero(uHero);
  for (let i = 0; i < 20; i++) unbrokenBattle.tick(0.05);
  const normalDmg = uBoss.maxHp - uBoss.hp;

  const brokenEvents = [];
  const brokenBattle = new Battle({ random: () => 0.5, emit: (e) => brokenEvents.push(e) });
  brokenBattle.startSingleEncounter(makeBossRound(15000));
  const bBoss = brokenBattle.enemies[0];
  const bHero = brokenBattle.heroes[0];
  brokenBattle.chipPoise(bBoss, bBoss.maxPoise, 'parry');
  bHero.cast = { key: 'attack', targetId: bBoss.id, remaining: 0, duration: 0.6 };
  brokenBattle.resolveHero(bHero);
  for (let i = 0; i < 20; i++) brokenBattle.tick(0.05);
  const exposedDmg = bBoss.maxHp - bBoss.hp;

  assert.ok(
    Math.abs(exposedDmg / normalDmg - POISE_EXPOSED_MULT) < 0.05,
    `expected ~1.4x exposed damage (${normalDmg} -> ${exposedDmg})`
  );
  assert.ok(
    brokenEvents.some((e) => e.type === 'popup' && e.target === bBoss && e.tag === 'EXPOSED!'),
    'exposed hit must tag popup EXPOSED!'
  );

  // Verify ATB stays frozen and brokenRemaining pauses during spellFreeze
  bBoss.atb = 0;
  const remBeforeFreeze = bBoss.brokenRemaining;
  brokenBattle.spellFreeze = { until: brokenBattle.now + 1.0 * GAME_TIME_SCALE };
  brokenBattle.tick(0.25);
  assert.equal(bBoss.brokenRemaining, remBeforeFreeze, 'brokenRemaining must pause during spellFreeze');
  assert.equal(bBoss.atb, 0, 'broken boss ATB must stay frozen');

  // Clear spellFreeze and tick past recovery
  brokenBattle.spellFreeze = null;
  for (let i = 0; i < 120; i++) brokenBattle.tick(0.05);
  assert.equal(bBoss.brokenRemaining, 0);
  assert.equal(bBoss.poise, bBoss.maxPoise, 'poise must recover to maxPoise after break expires');

  // Verify Elite break duration (4.5s) and mid-break KO cleanup
  const eliteBattle = new Battle({ random: () => 0.5 });
  eliteBattle.startSingleEncounter(makeEliteAndMobRound());
  const elite = eliteBattle.enemies[1];
  eliteBattle.chipPoise(elite, elite.maxPoise, 'parry');
  assert.equal(elite.brokenDuration, POISE_BREAK_ELITE_SEC);
  assert.equal(elite.brokenRemaining, POISE_BREAK_ELITE_SEC);

  eliteBattle.hurt(elite, elite.hp + 500);
  assert.equal(elite.hp, 0);
  assert.equal(elite.brokenRemaining, 0, 'KO during break must clear brokenRemaining cleanly');
});
