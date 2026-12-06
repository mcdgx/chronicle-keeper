import test from 'node:test';
import assert from 'node:assert/strict';
import { GAME_TIME_SCALE } from '../src/data.js';
import { Battle, PARRY_WINDOW_SEC } from '../src/engine.js';

// Guards: Pillar 4 smooth battle speed (0.5x-1.5x, 1.0x center default), real-time parry lock, and Tactical Slow-Mo 0.25x pacing
test('Battle.setSpeed clamps [0.5, 1.5] in 0.1 steps and scales ATB proportionally', () => {
  const b1 = new Battle();
  assert.equal(b1.speed, 1);
  assert.equal(b1.setSpeed(0.2), 0.5);
  assert.equal(b1.setSpeed(5.0), 1.5);
  assert.equal(b1.setSpeed(1.24), 1.2);
  assert.equal(b1.setSpeed(1.26), 1.3);
  assert.equal(b1.setSpeed(Number.NaN), 1.3);

  assert.equal(b1.setSpeed(0.5), 0.5);
  assert.equal(b1.cycleSpeed(), 1.0);
  assert.equal(b1.cycleSpeed(), 1.5);
  assert.equal(b1.cycleSpeed(), 0.5);

  // Compare ATB gain at 0.5x vs 1.5x over identical real dt (3x ratio)
  const slow = new Battle();
  slow.startBattle();
  slow.setSpeed(0.5);
  for (const h of slow.heroes) h.atb = 0;
  for (const e of slow.enemies) e.atb = 0;

  const fast = new Battle();
  fast.startBattle();
  fast.setSpeed(1.5);
  for (const h of fast.heroes) h.atb = 0;
  for (const e of fast.enemies) e.atb = 0;

  for (let i = 0; i < 10; i++) {
    slow.tick(0.05);
    fast.tick(0.05);
  }

  const hSlow = slow.heroes[0].atb;
  const hFast = fast.heroes[0].atb;
  assert.ok(hSlow > 0, 'hero ATB should advance at 0.5x');
  assert.ok(Math.abs(hFast - hSlow * 3) < 1e-6, `1.5x ATB (${hFast}) should be 3x 0.5x ATB (${hSlow})`);
});

// Guards: Real-time 0.20s parry window invariance at 0.5x, 1.0x, and 1.5x battle speed
test('Parry window remains locked to 0.20s real time regardless of battle.speed', () => {
  for (const spd of [0.5, 1.0, 1.5]) {
    const battle = new Battle();
    battle.startBattle();
    battle.setSpeed(spd);
    const hero = battle.heroes[0];
    const startNow = battle.now;
    assert.equal(battle.parry(hero.id), true);

    const expectedUntil = startNow + PARRY_WINDOW_SEC * GAME_TIME_SCALE;
    assert.ok(Math.abs(hero.parryUntil - expectedUntil) < 1e-9);

    // Advance 0.15s real time: still inside 0.20s parry window
    for (let i = 0; i < 3; i++) battle.tick(0.05);
    assert.ok(hero.parryUntil > battle.now, `parry should stay active at 0.15s for speed=${spd}`);
    assert.equal(hero.parryLocked, false);

    // Advance another 0.10s real time (total 0.25s > 0.20s): parry window expires
    for (let i = 0; i < 2; i++) battle.tick(0.05);
    assert.equal(hero.parryUntil, -10, `parry should expire after 0.20s real time for speed=${spd}`);
    assert.equal(hero.parryLocked, true);
  }
});

// Guards: Tactical Slow-Mo paces ATB at 0.25x only when enabled and active without stranding heroes
test('Tactical Slow-Mo scales ATB to 0.25x while active and keeps warned parry telegraphs real-time', () => {
  const normal = new Battle();
  normal.startBattle();
  normal.setSpeed(1.4);
  for (const h of normal.heroes) h.atb = 0;
  for (const e of normal.enemies) e.atb = 0;

  const slowMo = new Battle();
  slowMo.startBattle();
  slowMo.setSpeed(1.4);
  slowMo.setTacticalSlowMoEnabled(true);
  assert.equal(slowMo.setTacticalSlowMoActive(true), true);
  for (const h of slowMo.heroes) h.atb = 0;
  for (const e of slowMo.enemies) e.atb = 0;

  for (let i = 0; i < 10; i++) {
    normal.tick(0.05);
    slowMo.tick(0.05);
  }

  const ratio = slowMo.heroes[0].atb / normal.heroes[0].atb;
  assert.ok(Math.abs(ratio - 0.25) < 1e-6, `expected 0.25x ATB ratio, got ${ratio}`);

  // Disabling Tactical Slow-Mo immediately clears tacticalSlowMoActive and resumes full speed
  assert.equal(slowMo.setTacticalSlowMoEnabled(false), false);
  assert.equal(slowMo.tacticalSlowMoActive, false);
  const snap = slowMo.snapshot();
  assert.equal(snap.tacticalSlowMoEnabled, false);
  assert.equal(snap.tacticalSlowMoActive, false);

  // Verify warned enemy cast continues in real time even during slow-mo
  const bWarn = new Battle();
  bWarn.startBattle();
  bWarn.setSpeed(1.5);
  bWarn.setTacticalSlowMoEnabled(true);
  bWarn.setTacticalSlowMoActive(true);
  const enemy = bWarn.enemies[0];
  enemy.cast = { key: 'attack', targetId: bWarn.heroes[0].id, remaining: 0.5, duration: 0.5, warned: true };
  bWarn.tick(0.05);
  const expectedRemaining = 0.5 - 0.05 * GAME_TIME_SCALE;
  assert.ok(Math.abs(enemy.cast.remaining - expectedRemaining) < 1e-9, 'warned enemy cast must tick in real time');
});
