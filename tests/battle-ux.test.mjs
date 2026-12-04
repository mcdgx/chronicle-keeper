import test from 'node:test';
import assert from 'node:assert/strict';
import { ABILITIES, isArtAbility } from '../src/data.js';
import { Battle } from '../src/engine.js';

const EXPECTED_ARTS = [
  'sb_ronin', 'sb_rowan', 'sb_alden', 'sb_sera', 'sb_kael', 'sb_lyra',
  'triple_slash', 'holy_smite', 'ice_fang', 'pyre_cleave', 'windbreaker', 'comet_shower',
  'spear_pierce', 'staff_hit', 'blunt_strike', 'knife_slice',
  'armor_break', 'power_break', 'frost_jump', 'aegis_guard',
];

const EXPECTED_MAGIC = [
  'blizzara', 'thundara', 'curaga', 'haste',
  'ember_snap', 'spark_jolt', 'frost_shard', 'gale_slice', 'stone_jab',
  'glimmer_ray', 'shadow_needle', 'mend_dew', 'spring_mist',
  'blaze_burst', 'volt_surge', 'glacier_spike', 'tempest_cyclone',
  'quake_pillar', 'radiant_lance', 'umbral_rend', 'verdant_grace', 'tidal_surge',
  'phoenix_sweep', 'thunder_tempest', 'glacial_hailstorm', 'razor_gale',
  'titan_avalanche', 'eclipse_cataclysm', 'seraph_radiance',
  'soulblade_judgment', 'holy_revival', 'blossom_canopy', 'moonlit_rain',
];

// Guards: Arts vs Magic single-source-of-truth classification in isArtAbility
test('isArtAbility classifies all Arts and Magic abilities cleanly', () => {
  assert.equal(isArtAbility('attack'), false);
  assert.equal(isArtAbility('defend'), false);

  for (const key of EXPECTED_ARTS) {
    assert.equal(isArtAbility(key), true, `expected ${key} to be classified as Art`);
  }
  for (const key of EXPECTED_MAGIC) {
    assert.equal(isArtAbility(key), false, `expected ${key} to be classified as Magic`);
  }

  const covered = new Set(['attack', 'defend', ...EXPECTED_ARTS, ...EXPECTED_MAGIC]);
  for (const key of Object.keys(ABILITIES)) {
    assert.ok(covered.has(key), `ability ${key} must be covered in Arts/Magic test lists`);
  }
});

// Guards: Never List #2 (never strand a living, ready hero when switching active turn)
test('Battle.selectHero and Battle.skip switch cleanly among multiple ready heroes', () => {
  const battle = new Battle();
  battle.startBattle();
  assert.equal(battle.mode, 'battle');
  assert.ok(battle.heroes.length >= 2);

  // Force two heroes to be ready (full ATB, no cast, alive)
  for (const h of battle.heroes) {
    h.atb = 0;
    h.cast = null;
  }
  const [h0, h1, h2] = battle.heroes;
  h0.atb = 1;
  h1.atb = 1;
  if (h2) h2.atb = 0.4;

  battle.selectReady();
  assert.equal(battle.activeId, h0.id);

  // skip() cycles from h0 -> h1
  assert.equal(battle.skip(), true);
  assert.equal(battle.activeId, h1.id);
  assert.equal(battle.displayId, h1.id);

  // skip() cycles back h1 -> h0
  assert.equal(battle.skip(), true);
  assert.equal(battle.activeId, h0.id);

  // selectHero(h1.id) switches directly to h1
  assert.equal(battle.selectHero(h1.id), true);
  assert.equal(battle.activeId, h1.id);
  assert.equal(battle.displayId, h1.id);

  // selectHero rejects non-ready hero
  if (h2) {
    assert.equal(battle.selectHero(h2.id), false);
    assert.equal(battle.activeId, h1.id);
  }

  // selectHero rejects KO hero
  h0.hp = 0;
  assert.equal(battle.selectHero(h0.id), false);
  assert.equal(battle.activeId, h1.id);

  // selectHero rejects when auto is enabled
  h0.hp = h0.maxHp;
  battle.auto = true;
  assert.equal(battle.selectHero(h0.id), false);
});
