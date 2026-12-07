import test from 'node:test';
import assert from 'node:assert/strict';
import { applyMobEdits, sanitizeMobEdits } from '../src/data.js';

function makeBaseManifest() {
  return {
    enemy_goblin: {
      size: [64, 64],
      layers: ['body', 'head', 'weapon'],
      bones: {
        root: { pivot: [32, 60] },
        head: { pivot: [32, 24] },
      },
      clips: {
        idle: { duration: 1.2 },
        attack: { duration: 0.8 },
      },
    },
    enemy_orc: {
      size: [96, 96],
      layers: ['body', 'club'],
      bones: {
        root: { pivot: [48, 90] },
      },
      clips: {
        idle: { duration: 1.4 },
      },
    },
  };
}

// Guards: stale ck_studio_mob_draft / saved.mobManifest entries (e.g. near_arm) never crash boot or Battle Test
test('sanitizeMobEdits strips stale bones, clips, unknown mobs, mismatched size/layers, and invalid pivots while preserving valid edits', () => {
  const source = makeBaseManifest();
  const edits = {
    enemy_removed_mob: {
      bones: { root: { pivot: [10, 10] } },
      clips: { idle: { duration: 1.0 } },
    },
    enemy_orc: {
      size: [64, 64],
      layers: ['body', 'club'],
      bones: { root: { pivot: [50, 88] } },
      clips: { idle: { duration: 1.5 } },
    },
    enemy_goblin: {
      size: [64, 64],
      layers: ['body', 'head', 'weapon'],
      bones: {
        near_arm: { pivot: [20, 30] },
        head: { pivot: [999, 24] },
        root: { pivot: [30, 58] },
      },
      clips: {
        stale_clip: { duration: 1.0 },
        idle: { duration: 0.01 },
        attack: { duration: 0.95 },
      },
      emberStyle: 'crimson',
    },
  };

  const sanitized = sanitizeMobEdits(source, edits);
  assert.deepEqual(sanitized, {
    enemy_goblin: {
      bones: {
        root: { pivot: [30, 58] },
      },
      clips: {
        attack: { duration: 0.95 },
      },
      emberStyle: 'crimson',
    },
  });

  const applied = applyMobEdits(source, sanitized);
  assert.deepEqual(applied.enemy_goblin.bones.root.pivot, [30, 58]);
  assert.deepEqual(applied.enemy_goblin.bones.head.pivot, [32, 24]);
  assert.equal(applied.enemy_goblin.clips.attack.duration, 0.95);
  assert.equal(applied.enemy_goblin.clips.idle.duration, 1.2);
  assert.equal(applied.enemy_goblin.emberStyle, 'crimson');
  assert.deepEqual(applied.enemy_orc.bones.root.pivot, [48, 90]);
});

// Guards: strict applyMobEdits validation remains intact for unsanitized invalid data
test('applyMobEdits still throws Invalid pivot: near_arm. when passed unsanitized invalid data', () => {
  const source = makeBaseManifest();
  assert.throws(
    () => applyMobEdits(source, {
      enemy_goblin: {
        bones: { near_arm: { pivot: [20, 30] } },
        clips: {},
      },
    }),
    /Invalid pivot: near_arm\./,
  );
});
