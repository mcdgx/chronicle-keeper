import { ABILITIES, GAME_TIME_SCALE, ROUNDS } from './data.js';
import { Hd2dStage, wavePulse, computeFlameAtmoMetrics, paintFlameStageAtmosphere, computeLightningAtmoMetrics, paintLightningStageAtmosphere, computeSlashAtmoMetrics, paintSlashStageAtmosphere } from './hd2d.js';
import { drawAnimatedPopup, drawPixelText } from './pixelfont.js';
import { renderMobPixelFx } from './mob-pixelfx.js';
import { createGpuMobRenderer } from './gpu-mob-renderer.js';
import { getMobEmberStyle, paintMobAmbientFx, paintChaosWholeBodyFx } from './mob-ambient-fx.js';
import { HERO_CLIP_DURATIONS, HERO_RIG_FRAME, getHeroWeaponGlowRGB, renderHeroPixelFx } from './hero-pixelfx.js?v=17';
import { createGpuHeroRenderer } from './gpu-hero-renderer.js';
import { createLootSystem } from './loot-pixelfx.js';
import { renderLivePixelfxCanvas, renderLivePixelfxSplit, renderPilferLive, samplePilferActorState } from './pixelfx-live.js';
import { createWebglVfxLayer, getWebglVfxDuration, getWebglVfxLighting, isWebglVfx } from './webgl-vfx.js';

const SOVEREIGN_EMBER_SPARKS = Array.from({ length: 28 }, (_, i) => ({
  x0: ((i * 37) % 110) - 55,
  y0: -((i * 19) % 24),
  vx: (((i * 53) % 80) - 40) * 1.1,
  vy: -24 - ((i * 29) % 48),
  t0: (i % 2 === 0 ? 1.34 : 1.74) + (i % 7) * 0.035,
  dur: 0.45 + (i % 5) * 0.12,
  size: i % 4 === 0 ? 2 : 1,
  sapphire: i % 6 === 0,
}));

const AOE_MOOD = {
  'ancient-magic': { tint: [0.46, 0.32, 0.80], dimBoost: 0.38, side: 'enemy' },
  'eclipse-cataclysm': { tint: [0.46, 0.14, 0.44], dimBoost: 0.42, side: 'enemy' },
  'phoenix-sweep': { tint: [0.95, 0.42, 0.14], dimBoost: 0.18, side: 'enemy' },
  'basilisk-fire-breath': { tint: [0.98, 0.42, 0.12], dimBoost: 0.24, side: 'ally' },
  'thunder-tempest': { tint: [0.24, 0.44, 0.84], dimBoost: 0.34, side: 'enemy' },
  'spark-jolt-arc': { tint: [0.18, 0.42, 0.86], dimBoost: 0.14, side: 'enemy' },
  'thundara-strike': { tint: [0.18, 0.40, 0.84], dimBoost: 0.14, side: 'enemy' },
  'frost-shard-dart': { tint: [0.22, 0.62, 0.92], dimBoost: 0.12, side: 'enemy' },
  'glacies-burst': { tint: [0.22, 0.66, 0.94], dimBoost: 0.18, side: 'enemy' },
  'rime-shatter-cast': { tint: [0.22, 0.64, 0.94], dimBoost: 0.16, side: 'enemy' },
  'blizzard-sweep-squall': { tint: [0.18, 0.58, 0.92], dimBoost: 0.22, side: 'enemy' },
  'glimmer-ray-beam': { tint: [1.0, 0.88, 0.46], dimBoost: 0.12, side: 'enemy' },
  'shadow-needle-pierce': { tint: [0.56, 0.28, 0.94], dimBoost: 0.16, side: 'enemy' },
  'mend-dew-drop': { tint: [0.40, 0.94, 0.68], dimBoost: 0.08, side: 'ally' },
  'spring-mist-veil': { tint: [0.24, 0.82, 0.90], dimBoost: 0.10, side: 'ally' },
  'gale-slice-cut': { tint: [0.20, 0.78, 0.60], dimBoost: 0.12, side: 'enemy' },
  'windbind-snare': { tint: [0.16, 0.76, 0.62], dimBoost: 0.16, side: 'enemy' },
  'squall-sweep': { tint: [0.16, 0.78, 0.64], dimBoost: 0.22, side: 'enemy' },
  'stone-jab-spike': { tint: [0.76, 0.52, 0.24], dimBoost: 0.14, side: 'enemy' },
  'thundara-burst':  { tint: [0.18, 0.40, 0.86], dimBoost: 0.18, side: 'enemy' },
  'tempest-spear': { tint: [0.20, 0.42, 0.86], dimBoost: 0.18, side: 'enemy' },
  'glacial-hailstorm': { tint: [0.18, 0.58, 0.94], dimBoost: 0.24, side: 'enemy' },
  'razor-gale': { tint: [0.18, 0.78, 0.58], dimBoost: 0.16, side: 'enemy' },
  'iaijutsu-gale': { tint: [0.16, 0.76, 0.62], dimBoost: 0.24, side: 'enemy' },
  'titan-avalanche': { tint: [0.76, 0.54, 0.26], dimBoost: 0.22, side: 'enemy' },
  'seraph-radiance': { tint: [1.0, 0.88, 0.46], dimBoost: 0.14, side: 'enemy' },
  'soulblade-judgment': { tint: [1.0, 0.85, 0.38], dimBoost: 0.16, side: 'enemy' },
  'ice-fang-fx': { tint: [0.18, 0.62, 0.96], dimBoost: 0.22, side: 'enemy' },
  'pyre-cleave-fx': { tint: [0.98, 0.42, 0.12], dimBoost: 0.22, side: 'enemy' },
  'sovereign-blade-strike': { tint: [1.0, 0.86, 0.36], dimBoost: 0.24, side: 'enemy' },
  'holy-revival': { tint: [1.0, 0.90, 0.56], dimBoost: 0.14, side: 'ally' },
  'blossom-canopy': { tint: [0.98, 0.62, 0.78], dimBoost: 0.08, side: 'ally' },
  'moonlit-rain': { tint: [0.28, 0.82, 0.86], dimBoost: 0.14, side: 'ally' },
  'shield-of-hope': { tint: [0.68, 0.94, 0.86], dimBoost: 0.24, side: 'ally' },
  'sanctuary-chalice': { tint: [1.0, 0.88, 0.50], dimBoost: 0.14, side: 'ally' },
  'aegis-bastion-aoe': { tint: [0.46, 0.44, 0.96], dimBoost: 0.14, side: 'ally' },
  'renewal-chalice': { tint: [0.44, 0.94, 0.66], dimBoost: 0.10, side: 'ally' },
  'haste-tailwind': { tint: [0.24, 0.84, 0.88], dimBoost: 0.10, side: 'ally' },
  'ember-valor-buff': { tint: [1.0, 0.72, 0.24], dimBoost: 0.10, side: 'ally' },
  'scorch-brand-hex': { tint: [0.96, 0.28, 0.08], dimBoost: 0.14, side: 'enemy' },
  'fire-wave': { tint: [0.98, 0.36, 0.10], dimBoost: 0.22, side: 'enemy' },
  'fire-wave-surge': { tint: [0.98, 0.36, 0.10], dimBoost: 0.22, side: 'enemy' },
  'fireball-cast': { tint: [0.98, 0.42, 0.12], dimBoost: 0.12, side: 'enemy' },
  'fireball-impact': { tint: [0.98, 0.42, 0.12], dimBoost: 0.14, side: 'enemy' },
  'chain-lightning-cast': { tint: [0.20, 0.44, 0.90], dimBoost: 0.16, side: 'enemy' },
};
const AOE_SPELLS = new Set(Object.keys(AOE_MOOD));
const AOE_ANCHORS = { enemy: [120, 206], ally: [338, 206] };
const ACCELERATION = {
  'sword-slash': 2, 'double-slash': 2, 'frost-nova': 2.65, thunderclap: 1.55,
  heal: 1.55, 'heal-aoe': 2.1, meteor: 3.25, 'flame-pillar': 2, 'sky-judgment': 2,
  // Offset the half-speed battle clock for these sheets.
  'ember-snap': 2, 'spark-jolt': 2, 'frost-shard': 2, 'gale-slice': 2, 'stone-jab': 2,
  'glimmer-ray': 2, 'shadow-needle': 2, 'mend-dew': 2, 'spring-mist': 2,
  'spear-pierce': 2, 'staff-hit': 2, 'blunt-strike': 2, 'knife-slice': 2, 'guard-block': 2,
  'blaze-burst': 2, 'volt-surge': 2, 'glacier-spike': 2, 'tempest-cyclone': 2, 'quake-pillar': 2,
  'radiant-lance': 2, 'verdant-grace': 2, 'tidal-surge': 2,
  'earthsplitter': 2,
  'triple-slash-fx': 2,
  'holy-smite-fx': 2,
  'comet-shower-cast': 2, 'comet-meteor-1': 2, 'comet-meteor-2': 2,
  'windbreaker-charge': 2, 'windbreaker-arrow': 2, 'windbreaker-arrow-charged': 2,
  'hit-windbreaker-1': 2, 'hit-windbreaker-2': 2, 'hit-windbreaker-3': 2,
  'sovereign-blade-charge': 2,
  'hit-sovereign-1': 2, 'hit-sovereign-2': 2, 'hit-sovereign-3': 2,
  'pilfer-fx': 2,
  'hit-pilfer-1': 2, 'hit-pilfer-2': 2, 'hit-pilfer-3': 2,
  'hit-fire-1': 2, 'hit-fire-2': 2, 'hit-fire-3': 2,
  'hit-pyre-1': 2, 'hit-pyre-2': 2, 'hit-pyre-3': 2,
  'hit-lightning-1': 2, 'hit-lightning-2': 2, 'hit-lightning-3': 2,
  'hit-frost-1': 2, 'hit-frost-2': 2, 'hit-frost-3': 2,
  'hit-wind-1': 2, 'hit-wind-2': 2, 'hit-wind-3': 2,
  'hit-earth-1': 2, 'hit-earth-2': 2, 'hit-earth-3': 2,
  'hit-dark-1': 2, 'hit-dark-2': 2, 'hit-dark-3': 2,
  'hit-light-1': 2, 'hit-light-2': 2, 'hit-light-3': 2,
  'hit-soulblade-1': 2, 'hit-soulblade-2': 2, 'hit-soulblade-3': 2,
  'hit-revival-1': 2, 'hit-revival-2': 2, 'hit-revival-3': 2,
  'hit-hope-1': 2, 'hit-hope-2': 2, 'hit-hope-3': 2,
  'hit-blossom-1': 2, 'hit-blossom-2': 2, 'hit-blossom-3': 2,
  'hit-moonlit-1': 2, 'hit-moonlit-2': 2, 'hit-moonlit-3': 2,
  'hit-comet-1': 2, 'hit-comet-2': 2, 'hit-comet-3': 2,
  'hit-ancient-1': 2, 'hit-ancient-2': 2, 'hit-ancient-3': 2,
  'grand-trinity': 2,
  'lotus-reckoning': 2,
  // 16 Lightning VFX (ck-lightning)
  'spark-jolt-arc': 2, 'thundara-strike': 2, 'thundara-burst': 2,
  'tempest-spear': 2, 'storm-cage': 2, 'arc-whip': 2, 'fulgur-nova': 2, 'rail-surge': 2,
  'hit-arc-snap': 2, 'hit-plasma-pop': 2, 'hit-fork-lash': 2, 'hit-volt-shatter': 2, 'hit-ground-jolt': 2,
  'after-channel-fade': 2, 'after-scorch-veins': 2, 'after-spark-settle': 2, 'after-corona-drift': 2, 'after-tesla-hum': 2,
  // 9 Additional Lightning VFX (ck-lightning)
  'volt-orb': 2, 'chain-surge': 2, 'thunder-ring': 2, 'spark-burst': 2,
  'static-motes': 2, 'ion-updraft': 2, 'volt-afterglow': 2, 'storm-sparks': 2, 'ground-arcs': 2,
  'overcharge-buff': 2, 'buff-overcharge': 2, 'debuff-shock': 2, 'chain-lightning-cast': 2,
  // 15 Dark / Void VFX (ck-dark-set)
  'void-collapse': 2, 'umbral-rend': 2, 'eclipse-judgment': 2, 'nightfall-vortex': 2, 'cataclysm-lance': 2, 'shadow-needle-pierce': 2,
  'hit-black-flash': 2, 'hit-void-rend': 2, 'hit-gravity-pinch': 2, 'hit-umbra-shatter': 2, 'hit-eclipse-flare': 2,
  'after-spatial-scar': 2, 'after-ink-fallout': 2, 'after-void-scorch': 2, 'after-umbral-motes': 2, 'after-abyssal-drift': 2,
  // 15 Holy / Light VFX (ck-holy)
  'lux-covenant': 2, 'aegis-ward': 2, 'aegis-bastion-aoe': 2, 'buff-aegis': 2, 'radiant-corona': 2, 'seraph-pinion-volley': 2, 'sanctuary-chalice': 2, 'solstice-cross-rend': 2, 'glimmer-ray-beam': 2,
  'hit-holy-flare': 2, 'hit-holy-feathers': 2, 'hit-holy-seal': 2, 'hit-holy-spear': 2, 'hit-holy-chime': 2,
  'after-holy-feathers': 2, 'after-consecrated-floor': 2, 'after-halo-embers': 2, 'after-sunbeam-veil': 2, 'after-benediction-rise': 2,
  // 16 Wind VFX (ck-wind-set)
  'iaijutsu-gale': 2, 'haste-tailwind': 2, 'buff-haste': 2,
  'aero-maelstrom': 2, 'kamaitachi-cross': 2, 'zephyr-lance': 2, 'squall-surge': 2, 'skybreak-downdraft': 2, 'gale-slice-cut': 2,
  'windbind-snare': 2, 'debuff-slow': 2, 'squall-sweep': 2,
  'hit-shear-cut': 2, 'hit-vacuum-snap': 2, 'hit-gale-spiral': 2, 'hit-mach-pierce': 2, 'hit-gust-scatter': 2,
  'after-slipstream-wake': 2, 'after-settling-leaves': 2, 'after-breeze-currents': 2, 'after-ground-eddies': 2, 'after-wind-chaff': 2,
  // 15 Earth VFX (ck-earth)
  'gaia-cleave': 2, 'meteor-crag': 2, 'seismic-fissure': 2, 'monolith-impale': 2, 'bedrock-bastion': 2, 'stone-jab-spike': 2,
  'hit-rock-slam': 2, 'hit-shatter-burst': 2, 'hit-quake-cleave': 2, 'hit-rune-fracture': 2, 'hit-rubble-crush': 2,
  'after-settling-rubble': 2, 'after-cooling-fissures': 2, 'after-dust-plume': 2, 'after-tremor-pebbles': 2, 'after-leyline-motes': 2,
  // 15 Water VFX (ck-water)
  'tidal-surge': 2, 'maelstrom-vortex': 2, 'abyssal-geyser': 2, 'monsoon-deluge': 2, 'hydro-torrent': 2, 'spring-mist-veil': 2,
  'hit-splash-crown': 2, 'hit-hydro-cleave': 2, 'hit-bubble-rupture': 2, 'hit-riptide-whirl': 2, 'hit-pressure-jet': 2,
  'after-surf-recede': 2, 'after-drip-settle': 2, 'after-caustic-pool': 2, 'after-sea-spray': 2, 'after-tide-eddies': 2,
  // 23 Fire VFX (ck-fire)
  'inferno-pillar': 2, 'cinder-orb': 2, 'blazing-ring': 2, 'dragon-jet': 2, 'solar-brazier': 2, 'ember-burst': 2,
  'cinder-dust': 2, 'ember-updraft': 2, 'magma-afterglow': 2, 'ember-rain': 2, 'ground-licks': 2,
  'flame-cleave': 2, 'blazing-cross-cut': 2, 'meteor-slam': 2, 'searing-thrust': 2, 'ignite-detonation': 2,
  'flame-vortex': 2, 'fire-wave': 2, 'fire-wave-surge': 2, 'fireball-cast': 2,
  'ember-valor-buff': 2, 'buff-valor': 2, 'scorch-brand-hex': 2, 'debuff-burn': 2,
  'hit-scorch-flare': 2, 'hit-ember-shatter': 2, 'hit-crimson-whip': 2, 'hit-magma-pop': 2, 'hit-solar-snap': 2, 'hit-ember-glint': 2,
  'hit-wave-flare-1': 2, 'hit-wave-flare-2': 2, 'hit-wave-flare-3': 2, 'fireball-launch': 2, 'fireball-impact': 2,
  // 28 Ice VFX (ck-ice)
  'glacies-burst': 2, 'glacial-fall': 2, 'cryo-vortex': 2, 'frost-scythe': 2, 'glacier-impale': 2, 'subzero-collapse': 2,
  'rime-shatter': 2, 'frost-shard-dart': 2, 'after-frost-chill': 2, 'hit-ice-slash': 2, 'hit-ice-crack': 2, 'hit-ice-pierce': 2, 'hit-ice-bloom': 2,
  'ice-barrier-buff': 2, 'buff-ice-barrier': 2, 'rime-shatter-cast': 2, 'debuff-frostbite': 2, 'blizzard-sweep-squall': 2,
  'hit-rime-slash': 2, 'hit-crystal-burst': 2, 'hit-frost-snap': 2,
  'arctic-haze': 2, 'shard-drift': 2, 'frost-curtain': 2, 'glacier-vent': 2, 'rime-glint': 2,
  'hail-barrage': 2, 'aurora-prism': 2, 'frost-dust': 2, 'snow-squall': 2,
  // 15 Healing VFX (ck-healing)
  'sanctuary-bloom': 2, 'celestial-canopy': 2, 'verdant-fountain': 2, 'blossom-waltz': 2, 'renewal-chalice': 2, 'mend-dew-drop': 2, 'buff-regen': 2,
  'heal-burst-bloom': 2, 'heal-burst-ribbon': 2, 'heal-burst-dew': 2, 'heal-burst-starlight': 2, 'heal-burst-pulse': 2,
  'after-petal-settle': 2, 'after-lotus-fade': 2, 'after-dew-drift': 2, 'after-sanctuary-aura': 2, 'after-sunbeam-motes': 2,
  // 10 Weapon Energy & Ambient VFX (ck-weapon)
  'ck-crescent-cleave': 2, 'ck-cross-rend': 2, 'ck-piercing-lance': 2, 'ck-whirlwind-reap': 2, 'ck-heavy-sunder': 2,
  'armor-break-sunder': 2, 'power-break-rend': 2, 'debuff-armor-break': 2, 'debuff-power-break': 2,
  'ck-blade-motes': 2, 'ck-sword-aura': 2, 'ck-steel-afterglow': 2, 'ck-spark-shower': 2, 'ck-phantom-cuts': 2,
  // 10 Physical Melee Strikes (ck-melee)
  'ck-sword-cleave': 2, 'ck-claw-rend': 2, 'ck-blunt-crush': 2, 'ck-dagger-flurry': 2, 'ck-spear-pierce': 2,
  'ck-staff-strike': 2, 'ck-bow-shot': 2, 'ck-axe-cleave': 2, 'ck-whip-lash': 2, 'ck-fist-combo': 2,
  // 20 Physical Melee On-Hit Bursts (ck-melee)
  'hit-sword-1': 2, 'hit-sword-2': 2, 'hit-claw-1': 2, 'hit-claw-2': 2, 'hit-blunt-1': 2, 'hit-blunt-2': 2,
  'hit-bow-1': 2, 'hit-bow-2': 2, 'hit-dagger-1': 2, 'hit-dagger-2': 2, 'hit-spear-1': 2, 'hit-spear-2': 2,
  'hit-staff-1': 2, 'hit-staff-2': 2, 'hit-axe-1': 2, 'hit-axe-2': 2, 'hit-whip-1': 2, 'hit-whip-2': 2,
  'hit-fist-1': 2, 'hit-fist-2': 2,
  // 4 Physical Melee Lingering After-Sparks (ck-melee)
  'after-sparks-steel': 2, 'after-sparks-glint': 2, 'after-sparks-heavy': 2, 'after-sparks-chime': 2,
  // 5 Elemental Benchmark VFX (ck-benchmarks)
  'ck-bench-rime-shatter': 2, 'ck-bench-volt-judgment': 2, 'ck-bench-gale-rend': 2,
  'ck-bench-solstice-lance': 2, 'ck-bench-abyssal-rend': 2,
};
for (const name of AOE_SPELLS) {
  ACCELERATION[name] = 2;
  ACCELERATION[name + '-back'] = 2;
  ACCELERATION[name + '-front'] = 2;
}
const FX_BLOOM = {
  'sword-slash':   { rgb: [0.68, 0.88, 1.0], bloom: 0.72, floor: 0.42, radius: 0.24, peak: 0.23, flare: 0.46, yOff: -24 },
  'double-slash':  { rgb: [1.0, 0.82, 0.48], bloom: 0.80, floor: 0.48, radius: 0.27, peak: 0.58, flare: 0.54, yOff: -24 },
  'frost-nova':    { rgb: [0.42, 0.86, 1.0], bloom: 0.78, floor: 0.48, radius: 0.26, peak: 0.28, flare: 0.46, yOff: -14 },
  thunderclap:     { rgb: [0.46, 0.80, 1.0], bloom: 0.84, floor: 0.52, radius: 0.26, peak: 0.22, flare: 0.56, yOff: -18 },
  heal:            { rgb: [0.44, 0.96, 0.68], bloom: 0.70, floor: 0.38, radius: 0.20, peak: 0.38, flare: 0.28, yOff: -20 },
  'heal-aoe':      { rgb: [0.48, 0.98, 0.72], bloom: 0.76, floor: 0.46, radius: 0.30, peak: 0.36, flare: 0.34, yOff: -12 },
  meteor:          { rgb: [1.0, 0.44, 0.14], bloom: 0.90, floor: 0.60, radius: 0.34, peak: 0.36, flare: 0.68, yOff: -18 },
  'flame-pillar':  { rgb: [1.0, 0.52, 0.16], bloom: 0.94, floor: 0.62, radius: 0.28, peak: 0.38, flare: 0.56, yOff: -34 },
  'ember-snap':    { rgb: [1.0, 0.46, 0.15], bloom: 0.76, floor: 0.42, radius: 0.20, peak: 0.20, flare: 0.40, yOff: -22 },
  'spark-jolt':    { rgb: [0.35, 0.71, 1.0], bloom: 0.78, floor: 0.44, radius: 0.20, peak: 0.15, flare: 0.46, yOff: -22 },
  'frost-shard':   { rgb: [0.43, 0.88, 1.0], bloom: 0.74, floor: 0.40, radius: 0.20, peak: 0.23, flare: 0.38, yOff: -22 },
  'gale-slice':    { rgb: [0.33, 0.92, 0.66], bloom: 0.72, floor: 0.36, radius: 0.20, peak: 0.28, flare: 0.36, yOff: -22 },
  'stone-jab':     { rgb: [0.95, 0.66, 0.31], bloom: 0.68, floor: 0.40, radius: 0.22, peak: 0.22, flare: 0.32, yOff: -16 },
  'glimmer-ray':   { rgb: [1.0, 0.87, 0.37], bloom: 0.82, floor: 0.48, radius: 0.22, peak: 0.20, flare: 0.50, yOff: -18 },
  'shadow-needle': { rgb: [0.70, 0.42, 1.0], bloom: 0.76, floor: 0.42, radius: 0.20, peak: 0.22, flare: 0.42, yOff: -22 },
  'mend-dew':      { rgb: [0.35, 0.93, 0.55], bloom: 0.72, floor: 0.38, radius: 0.20, peak: 0.38, flare: 0.28, yOff: -22 },
  'spring-mist':   { rgb: [0.28, 0.79, 1.0], bloom: 0.74, floor: 0.40, radius: 0.21, peak: 0.34, flare: 0.28, yOff: -20 },
  'spear-pierce':  { rgb: [0.68, 0.88, 1.0], bloom: 0.68, floor: 0.32, radius: 0.20, peak: 0.14, flare: 0.42, yOff: -24 },
  'staff-hit':     { rgb: [0.76, 0.54, 1.0], bloom: 0.60, floor: 0.28, radius: 0.17, peak: 0.12, flare: 0.30, yOff: -24 },
  'blunt-strike':  { rgb: [1.0, 0.78, 0.48], bloom: 0.66, floor: 0.38, radius: 0.21, peak: 0.12, flare: 0.38, yOff: -24 },
  'knife-slice':     { rgb: [0.74, 0.94, 1.0], bloom: 0.64, floor: 0.30, radius: 0.18, peak: 0.22, flare: 0.38, yOff: -24 },
  'guard-block':     { rgb: [1.0, 0.86, 0.44], bloom: 0.76, floor: 0.36, radius: 0.19, peak: 0.08, flare: 0.48, yOff: -22 },
  'blaze-burst':     { rgb: [1.0, 0.44, 0.12], bloom: 0.86, floor: 0.54, radius: 0.28, peak: 0.20, flare: 0.52, yOff: -28 },
  'volt-surge':      { rgb: [0.36, 0.74, 1.0], bloom: 0.88, floor: 0.56, radius: 0.28, peak: 0.16, flare: 0.58, yOff: -24 },
  'sky-judgment':    { rgb: [0.32, 0.78, 1.0], bloom: 0.96, floor: 0.66, radius: 0.32, peak: 0.20, flare: 0.68, yOff: -42 },
  'glacier-spike':   { rgb: [0.42, 0.88, 1.0], bloom: 0.84, floor: 0.50, radius: 0.27, peak: 0.34, flare: 0.50, yOff: -28 },
  'tempest-cyclone': { rgb: [0.30, 0.94, 0.66], bloom: 0.80, floor: 0.48, radius: 0.27, peak: 0.28, flare: 0.46, yOff: -30 },
  'quake-pillar':    { rgb: [0.96, 0.66, 0.28], bloom: 0.78, floor: 0.52, radius: 0.29, peak: 0.18, flare: 0.42, yOff: -18 },
  'radiant-lance':   { rgb: [1.0, 0.88, 0.36], bloom: 0.90, floor: 0.58, radius: 0.29, peak: 0.20, flare: 0.60, yOff: -26 },
  'verdant-grace':   { rgb: [0.36, 0.95, 0.56], bloom: 0.82, floor: 0.48, radius: 0.27, peak: 0.42, flare: 0.38, yOff: -28 },
  'tidal-surge':     { rgb: [0.24, 0.82, 1.0], bloom: 0.84, floor: 0.50, radius: 0.28, peak: 0.38, flare: 0.38, yOff: -26 },
  // 9 Wide-Area Multi-Wave AoE Spells
  'phoenix-sweep':     { rgb: [1.0, 0.48, 0.14], bloom: 0.92, floor: 0.62, radius: 0.36, peak: 0.55, flare: 0.62, yOff: -34 },
  'basilisk-fire-breath': { rgb: [1.0, 0.48, 0.14], bloom: 0.94, floor: 0.62, radius: 0.36, peak: 0.92, flare: 0.68, yOff: -32 },
  'thunder-tempest':   { rgb: [0.38, 0.74, 1.0], bloom: 0.92, floor: 0.60, radius: 0.36, peak: 0.68, flare: 0.64, yOff: -38 },
  'glacial-hailstorm': { rgb: [0.32, 0.84, 1.0], bloom: 0.88, floor: 0.56, radius: 0.35, peak: 0.70, flare: 0.54, yOff: -34 },
  'razor-gale':        { rgb: [0.28, 0.94, 0.66], bloom: 0.86, floor: 0.52, radius: 0.34, peak: 0.62, flare: 0.54, yOff: -30 },
  'titan-avalanche':   { rgb: [0.92, 0.68, 0.32], bloom: 0.84, floor: 0.56, radius: 0.35, peak: 0.74, flare: 0.48, yOff: -24 },
  'eclipse-cataclysm': { rgb: [0.88, 0.32, 0.92], bloom: 0.94, floor: 0.62, radius: 0.36, peak: 0.66, flare: 0.62, yOff: -38 },
  'seraph-radiance':   { rgb: [1.0, 0.88, 0.38], bloom: 0.94, floor: 0.62, radius: 0.36, peak: 0.58, flare: 0.66, yOff: -36 },
  'soulblade-judgment': { rgb: [1.0, 0.84, 0.34], bloom: 0.96, floor: 0.66, radius: 0.34, peak: 0.72, flare: 0.72, yOff: -34 },
  'holy-revival':      { rgb: [1.0, 0.90, 0.50], bloom: 0.94, floor: 0.60, radius: 0.34, peak: 0.56, flare: 0.64, yOff: -30 },
  'shield-of-hope':    { rgb: [0.76, 0.98, 0.88], bloom: 0.96, floor: 0.62, radius: 0.38, peak: 0.44, flare: 0.72, yOff: -30 },
  'blossom-canopy':    { rgb: [0.98, 0.54, 0.78], bloom: 0.84, floor: 0.50, radius: 0.34, peak: 0.58, flare: 0.42, yOff: -32 },
  'moonlit-rain':      { rgb: [0.36, 0.92, 0.86], bloom: 0.86, floor: 0.52, radius: 0.34, peak: 0.55, flare: 0.44, yOff: -32 },
  'earthsplitter':     { rgb: [0.18, 0.94, 0.84], bloom: 0.96, floor: 0.66, radius: 0.42, peak: 0.72, flare: 0.74, yOff: -32 },
  'triple-slash-fx':   { rgb: [0.58, 0.84, 1.00], bloom: 0.90, floor: 0.52, radius: 0.30, peak: 0.62, flare: 0.60, yOff: -26 },
  'holy-smite-fx':     { rgb: [1.00, 0.86, 0.36], bloom: 0.92, floor: 0.44, radius: 0.30, peak: 0.48, flare: 0.62, yOff: -34 },
  'ice-fang-fx':       { rgb: [0.34, 0.88, 1.00], bloom: 0.94, floor: 0.62, radius: 0.34, peak: 0.62, flare: 0.68, yOff: -44 },
  'pyre-cleave-fx':    { rgb: [1.00, 0.48, 0.14], bloom: 0.94, floor: 0.64, radius: 0.36, peak: 0.62, flare: 0.68, yOff: -32 },
  'comet-shower-cast': { rgb: [0.74, 0.84, 1.00], bloom: 0.94, floor: 0.56, radius: 0.34, peak: 0.52, flare: 0.64, yOff: -34 },
  'comet-meteor-1':    { rgb: [0.78, 0.86, 1.00], bloom: 0.92, floor: 0.50, radius: 0.28, peak: 0.35, flare: 0.58, yOff: -24 },
  'comet-meteor-2':    { rgb: [0.78, 0.86, 1.00], bloom: 0.92, floor: 0.50, radius: 0.28, peak: 0.35, flare: 0.58, yOff: -24 },
  'windbreaker-charge': { rgb: [0.34, 0.96, 0.68], bloom: 0.90, floor: 0.42, radius: 0.26, peak: 0.38, flare: 0.56, yOff: 0 },
  'hit-windbreaker-1':  { rgb: [0.34, 0.96, 0.68], bloom: 0.84, floor: 0.34, radius: 0.19, peak: 0.18, flare: 0.44, yOff: 0 },
  'hit-windbreaker-2':  { rgb: [0.34, 0.96, 0.68], bloom: 0.86, floor: 0.36, radius: 0.20, peak: 0.18, flare: 0.46, yOff: 0 },
  'hit-windbreaker-3':  { rgb: [0.42, 0.98, 0.74], bloom: 0.92, floor: 0.42, radius: 0.24, peak: 0.22, flare: 0.56, yOff: 0 },
  'sovereign-blade-charge': { rgb: [0.42, 0.78, 1.0], bloom: 0.90, floor: 0.46, radius: 0.28, peak: 0.55, flare: 0.58, yOff: -24 },
  'sovereign-blade-strike': { rgb: [1.0, 0.86, 0.36], bloom: 0.96, floor: 0.64, radius: 0.38, peak: 0.28, flare: 0.72, yOff: -34 },
  'hit-sovereign-1': { rgb: [1.0, 0.86, 0.38], bloom: 0.86, floor: 0.38, radius: 0.20, peak: 0.18, flare: 0.48, yOff: 0 },
  'hit-sovereign-2': { rgb: [0.54, 0.84, 1.0], bloom: 0.88, floor: 0.40, radius: 0.21, peak: 0.18, flare: 0.50, yOff: 0 },
  'hit-sovereign-3': { rgb: [1.0, 0.88, 0.44], bloom: 0.92, floor: 0.44, radius: 0.24, peak: 0.22, flare: 0.58, yOff: 0 },
  'pilfer-fx':       { rgb: [1.0, 0.24, 0.42], bloom: 0.96, floor: 0.64, radius: 0.36, peak: 0.28, flare: 0.72, yOff: -28 },
  'hit-pilfer-1':    { rgb: [1.0, 0.26, 0.44], bloom: 0.88, floor: 0.40, radius: 0.21, peak: 0.16, flare: 0.50, yOff: 0 },
  'hit-pilfer-2':    { rgb: [0.96, 0.22, 0.48], bloom: 0.88, floor: 0.40, radius: 0.21, peak: 0.16, flare: 0.50, yOff: 0 },
  'hit-pilfer-3':    { rgb: [1.0, 0.30, 0.46], bloom: 0.92, floor: 0.44, radius: 0.23, peak: 0.18, flare: 0.56, yOff: 0 },
  // 27 Randomized On-Hit & On-Heal Bursts
  'hit-fire-1':      { rgb: [1.0, 0.48, 0.14], bloom: 0.82, floor: 0.34, radius: 0.18, peak: 0.18, flare: 0.42, yOff: 0 },
  'hit-fire-2':      { rgb: [1.0, 0.48, 0.14], bloom: 0.82, floor: 0.34, radius: 0.18, peak: 0.18, flare: 0.42, yOff: 0 },
  'hit-fire-3':      { rgb: [1.0, 0.48, 0.14], bloom: 0.82, floor: 0.34, radius: 0.18, peak: 0.22, flare: 0.38, yOff: 0 },
  'hit-pyre-1':      { rgb: [1.0, 0.50, 0.14], bloom: 0.86, floor: 0.36, radius: 0.19, peak: 0.18, flare: 0.46, yOff: 0 },
  'hit-pyre-2':      { rgb: [1.0, 0.48, 0.14], bloom: 0.86, floor: 0.36, radius: 0.19, peak: 0.18, flare: 0.44, yOff: 0 },
  'hit-pyre-3':      { rgb: [1.0, 0.52, 0.16], bloom: 0.88, floor: 0.38, radius: 0.20, peak: 0.20, flare: 0.48, yOff: 0 },
  'hit-lightning-1': { rgb: [0.36, 0.76, 1.0], bloom: 0.86, floor: 0.36, radius: 0.19, peak: 0.18, flare: 0.48, yOff: 0 },
  'hit-lightning-2': { rgb: [0.36, 0.76, 1.0], bloom: 0.86, floor: 0.36, radius: 0.19, peak: 0.18, flare: 0.46, yOff: 0 },
  'hit-lightning-3': { rgb: [0.36, 0.76, 1.0], bloom: 0.86, floor: 0.36, radius: 0.19, peak: 0.18, flare: 0.48, yOff: 0 },
  'hit-frost-1':     { rgb: [0.34, 0.86, 1.0], bloom: 0.82, floor: 0.34, radius: 0.18, peak: 0.20, flare: 0.40, yOff: 0 },
  'hit-frost-2':     { rgb: [0.34, 0.86, 1.0], bloom: 0.82, floor: 0.34, radius: 0.18, peak: 0.20, flare: 0.42, yOff: 0 },
  'hit-frost-3':     { rgb: [0.34, 0.86, 1.0], bloom: 0.82, floor: 0.34, radius: 0.18, peak: 0.20, flare: 0.42, yOff: 0 },
  'hit-wind-1':      { rgb: [0.28, 0.94, 0.66], bloom: 0.80, floor: 0.32, radius: 0.18, peak: 0.18, flare: 0.42, yOff: 0 },
  'hit-wind-2':      { rgb: [0.28, 0.94, 0.66], bloom: 0.80, floor: 0.32, radius: 0.18, peak: 0.22, flare: 0.38, yOff: 0 },
  'hit-wind-3':      { rgb: [0.28, 0.94, 0.66], bloom: 0.80, floor: 0.32, radius: 0.18, peak: 0.18, flare: 0.42, yOff: 0 },
  'hit-earth-1':     { rgb: [0.92, 0.70, 0.34], bloom: 0.76, floor: 0.34, radius: 0.18, peak: 0.18, flare: 0.34, yOff: 0 },
  'hit-earth-2':     { rgb: [0.92, 0.70, 0.34], bloom: 0.80, floor: 0.36, radius: 0.19, peak: 0.18, flare: 0.38, yOff: 0 },
  'hit-earth-3':     { rgb: [0.92, 0.70, 0.34], bloom: 0.76, floor: 0.34, radius: 0.18, peak: 0.18, flare: 0.34, yOff: 0 },
  'hit-dark-1':      { rgb: [0.88, 0.30, 0.92], bloom: 0.86, floor: 0.36, radius: 0.19, peak: 0.20, flare: 0.44, yOff: 0 },
  'hit-dark-2':      { rgb: [0.88, 0.30, 0.92], bloom: 0.86, floor: 0.36, radius: 0.19, peak: 0.20, flare: 0.44, yOff: 0 },
  'hit-dark-3':      { rgb: [0.88, 0.30, 0.92], bloom: 0.86, floor: 0.36, radius: 0.19, peak: 0.22, flare: 0.40, yOff: 0 },
  'hit-light-1':     { rgb: [1.0, 0.88, 0.36], bloom: 0.88, floor: 0.38, radius: 0.20, peak: 0.18, flare: 0.50, yOff: 0 },
  'hit-light-2':     { rgb: [1.0, 0.88, 0.36], bloom: 0.86, floor: 0.36, radius: 0.19, peak: 0.20, flare: 0.46, yOff: 0 },
  'hit-light-3':     { rgb: [1.0, 0.88, 0.36], bloom: 0.86, floor: 0.36, radius: 0.19, peak: 0.20, flare: 0.46, yOff: 0 },
  'hit-soulblade-1': { rgb: [1.0, 0.84, 0.34], bloom: 0.90, floor: 0.40, radius: 0.21, peak: 0.16, flare: 0.54, yOff: 0 },
  'hit-soulblade-2': { rgb: [1.0, 0.84, 0.34], bloom: 0.90, floor: 0.40, radius: 0.21, peak: 0.16, flare: 0.54, yOff: 0 },
  'hit-soulblade-3': { rgb: [1.0, 0.86, 0.36], bloom: 0.94, floor: 0.44, radius: 0.24, peak: 0.16, flare: 0.62, yOff: 0 },
  'hit-revival-1':   { rgb: [1.0, 0.90, 0.50], bloom: 0.86, floor: 0.36, radius: 0.20, peak: 0.22, flare: 0.46, yOff: 0 },
  'hit-revival-2':   { rgb: [1.0, 0.90, 0.54], bloom: 0.86, floor: 0.36, radius: 0.20, peak: 0.22, flare: 0.44, yOff: 0 },
  'hit-revival-3':   { rgb: [1.0, 0.92, 0.58], bloom: 0.90, floor: 0.40, radius: 0.22, peak: 0.20, flare: 0.52, yOff: 0 },
  'hit-hope-1':      { rgb: [0.96, 0.92, 0.64], bloom: 0.88, floor: 0.36, radius: 0.20, peak: 0.22, flare: 0.48, yOff: 0 },
  'hit-hope-2':      { rgb: [0.58, 0.88, 1.00], bloom: 0.90, floor: 0.36, radius: 0.20, peak: 0.22, flare: 0.54, yOff: 0 },
  'hit-hope-3':      { rgb: [0.72, 0.98, 0.84], bloom: 0.90, floor: 0.38, radius: 0.22, peak: 0.22, flare: 0.52, yOff: 0 },
  'hit-blossom-1':   { rgb: [0.98, 0.54, 0.78], bloom: 0.76, floor: 0.32, radius: 0.18, peak: 0.28, flare: 0.30, yOff: 0 },
  'hit-blossom-2':   { rgb: [0.98, 0.54, 0.78], bloom: 0.76, floor: 0.32, radius: 0.18, peak: 0.32, flare: 0.28, yOff: 0 },
  'hit-blossom-3':   { rgb: [0.98, 0.54, 0.78], bloom: 0.76, floor: 0.32, radius: 0.18, peak: 0.30, flare: 0.28, yOff: 0 },
  'hit-moonlit-1':   { rgb: [0.36, 0.92, 0.86], bloom: 0.78, floor: 0.34, radius: 0.18, peak: 0.26, flare: 0.32, yOff: 0 },
  'hit-moonlit-2':   { rgb: [0.36, 0.92, 0.86], bloom: 0.80, floor: 0.34, radius: 0.18, peak: 0.30, flare: 0.34, yOff: 0 },
  'hit-moonlit-3':   { rgb: [0.36, 0.92, 0.86], bloom: 0.78, floor: 0.34, radius: 0.18, peak: 0.32, flare: 0.30, yOff: 0 },
  'hit-comet-1':     { rgb: [0.80, 0.88, 1.00], bloom: 0.88, floor: 0.38, radius: 0.21, peak: 0.18, flare: 0.50, yOff: 0 },
  'hit-comet-2':     { rgb: [0.80, 0.88, 1.00], bloom: 0.88, floor: 0.38, radius: 0.21, peak: 0.18, flare: 0.50, yOff: 0 },
  'hit-comet-3':     { rgb: [0.84, 0.90, 1.00], bloom: 0.90, floor: 0.40, radius: 0.23, peak: 0.18, flare: 0.54, yOff: 0 },
  'ancient-magic':   { rgb: [0.86, 0.78, 1.00], bloom: 0.98, floor: 0.68, radius: 0.42, peak: 0.68, flare: 0.78, yOff: -34 },
  'hit-ancient-1':   { rgb: [0.86, 0.78, 1.00], bloom: 0.90, floor: 0.40, radius: 0.22, peak: 0.16, flare: 0.52, yOff: 0 },
  'hit-ancient-2':   { rgb: [0.86, 0.78, 1.00], bloom: 0.90, floor: 0.40, radius: 0.22, peak: 0.16, flare: 0.52, yOff: 0 },
  'hit-ancient-3':   { rgb: [0.86, 0.78, 1.00], bloom: 0.92, floor: 0.42, radius: 0.24, peak: 0.16, flare: 0.56, yOff: 0 },
  'grand-trinity':   { rgb: [0.78, 0.52, 1.00], bloom: 1.00, floor: 0.85, radius: 0.44, peak: 0.72, flare: 0.84, yOff: -34 },
  'lotus-reckoning': { rgb: [1.00, 0.48, 0.14], bloom: 0.98, floor: 0.72, radius: 0.40, peak: 0.68, flare: 0.80, yOff: -28 },
  // 16 Lightning VFX (ck-lightning)
  'spark-jolt-arc': 2, 'thundara-strike': 2, 'thundara-burst': 2,
  'tempest-spear': 2, 'storm-cage': 2, 'arc-whip': 2, 'fulgur-nova': 2, 'rail-surge': 2,
  'hit-arc-snap': 2, 'hit-plasma-pop': 2, 'hit-fork-lash': 2, 'hit-volt-shatter': 2, 'hit-ground-jolt': 2,
  'after-channel-fade': 2, 'after-scorch-veins': 2, 'after-spark-settle': 2, 'after-corona-drift': 2, 'after-tesla-hum': 2,
  // 9 Additional Lightning VFX (ck-lightning)
  'volt-orb': 2, 'chain-surge': 2, 'thunder-ring': 2, 'spark-burst': 2,
  'static-motes': 2, 'ion-updraft': 2, 'volt-afterglow': 2, 'storm-sparks': 2, 'ground-arcs': 2,
  'overcharge-buff': 2, 'buff-overcharge': 2, 'debuff-shock': 2, 'chain-lightning-cast': 2,
  // 16 Lightning VFX (ck-lightning) — high-voltage indigo-cobalt-cyan HDR
  'spark-jolt-arc':          { rgb: [0.34, 0.82, 1.00], bloom: 0.88, floor: 0.48, radius: 0.28, peak: 0.30, flare: 0.56, yOff: -24 },
  'thundara-strike':         { rgb: [0.34, 0.80, 1.00], bloom: 0.88, floor: 0.46, radius: 0.28, peak: 0.34, flare: 0.56, yOff: -24 },
  'thundara-burst':          { rgb: [0.34, 0.80, 1.00], bloom: 0.94, floor: 0.56, radius: 0.34, peak: 0.44, flare: 0.64, yOff: -24 },
  'tempest-spear':           { rgb: [0.34, 0.80, 1.00], bloom: 0.94, floor: 0.62, radius: 0.34, peak: 0.44, flare: 0.66, yOff: -34 },
  'storm-cage':              { rgb: [0.32, 0.78, 1.00], bloom: 0.94, floor: 0.62, radius: 0.36, peak: 0.48, flare: 0.64, yOff: -28 },
  'arc-whip':                { rgb: [0.36, 0.84, 1.00], bloom: 0.88, floor: 0.48, radius: 0.30, peak: 0.34, flare: 0.56, yOff: -18 },
  'fulgur-nova':             { rgb: [0.36, 0.82, 1.00], bloom: 0.96, floor: 0.60, radius: 0.36, peak: 0.54, flare: 0.68, yOff: -24 },
  'rail-surge':              { rgb: [0.34, 0.82, 1.00], bloom: 0.92, floor: 0.52, radius: 0.34, peak: 0.42, flare: 0.62, yOff: -18 },
  'hit-arc-snap':            { rgb: [0.38, 0.86, 1.00], bloom: 0.86, floor: 0.36, radius: 0.21, peak: 0.18, flare: 0.52, yOff: 0 },
  'hit-plasma-pop':          { rgb: [0.36, 0.84, 1.00], bloom: 0.88, floor: 0.38, radius: 0.22, peak: 0.18, flare: 0.54, yOff: 0 },
  'hit-fork-lash':           { rgb: [0.38, 0.86, 1.00], bloom: 0.86, floor: 0.36, radius: 0.21, peak: 0.18, flare: 0.52, yOff: 0 },
  'hit-volt-shatter':        { rgb: [0.34, 0.82, 1.00], bloom: 0.86, floor: 0.36, radius: 0.22, peak: 0.18, flare: 0.52, yOff: 0 },
  'hit-ground-jolt':         { rgb: [0.34, 0.80, 1.00], bloom: 0.86, floor: 0.40, radius: 0.22, peak: 0.18, flare: 0.50, yOff: 0 },
  'after-channel-fade':      { rgb: [0.32, 0.78, 1.00], bloom: 0.70, floor: 0.34, radius: 0.26, peak: 0.40, flare: 0.36, yOff: -26 },
  'after-scorch-veins':      { rgb: [0.34, 0.80, 1.00], bloom: 0.72, floor: 0.46, radius: 0.28, peak: 0.42, flare: 0.36, yOff: -8 },
  'after-spark-settle':      { rgb: [0.36, 0.84, 1.00], bloom: 0.68, floor: 0.34, radius: 0.24, peak: 0.38, flare: 0.34, yOff: -16 },
  'after-corona-drift':      { rgb: [0.32, 0.78, 1.00], bloom: 0.66, floor: 0.34, radius: 0.26, peak: 0.48, flare: 0.32, yOff: -18 },
  'after-tesla-hum':         { rgb: [0.34, 0.80, 1.00], bloom: 0.68, floor: 0.34, radius: 0.24, peak: 0.46, flare: 0.34, yOff: -20 },
  // 9 Additional Lightning VFX (ck-lightning)
  'volt-orb':                { rgb: [0.36, 0.84, 1.00], bloom: 0.92, floor: 0.56, radius: 0.30, peak: 0.46, flare: 0.60, yOff: -22 },
  'chain-surge':             { rgb: [0.34, 0.82, 1.00], bloom: 0.94, floor: 0.58, radius: 0.34, peak: 0.44, flare: 0.64, yOff: -22 },
  'thunder-ring':            { rgb: [0.34, 0.80, 1.00], bloom: 0.94, floor: 0.64, radius: 0.36, peak: 0.42, flare: 0.64, yOff: -16 },
  'spark-burst':             { rgb: [0.38, 0.86, 1.00], bloom: 0.88, floor: 0.38, radius: 0.22, peak: 0.18, flare: 0.54, yOff: 0 },
  'static-motes':            { rgb: [0.36, 0.84, 1.00], bloom: 0.72, floor: 0.36, radius: 0.26, peak: 0.46, flare: 0.34, yOff: -22 },
  'ion-updraft':             { rgb: [0.34, 0.80, 1.00], bloom: 0.76, floor: 0.42, radius: 0.26, peak: 0.46, flare: 0.38, yOff: -26 },
  'volt-afterglow':          { rgb: [0.32, 0.78, 1.00], bloom: 0.78, floor: 0.48, radius: 0.28, peak: 0.48, flare: 0.36, yOff: -10 },
  'overcharge-buff':         { rgb: [0.34, 0.82, 1.00], bloom: 0.90, floor: 0.50, radius: 0.30, peak: 0.52, flare: 0.58, yOff: -24 },
  'buff-overcharge':         { rgb: [0.34, 0.82, 1.00], bloom: 0.74, floor: 0.42, radius: 0.24, peak: 0.44, flare: 0.38, yOff: -20 },
  'debuff-shock':            { rgb: [0.32, 0.80, 1.00], bloom: 0.76, floor: 0.44, radius: 0.24, peak: 0.44, flare: 0.40, yOff: -20 },
  'chain-lightning-cast':    { rgb: [0.38, 0.86, 1.00], bloom: 0.92, floor: 0.46, radius: 0.26, peak: 0.28, flare: 0.62, yOff: 0 },
  'storm-sparks':            { rgb: [0.36, 0.84, 1.00], bloom: 0.74, floor: 0.38, radius: 0.26, peak: 0.46, flare: 0.36, yOff: -22 },
  'ground-arcs':             { rgb: [0.34, 0.82, 1.00], bloom: 0.80, floor: 0.48, radius: 0.28, peak: 0.44, flare: 0.40, yOff: -10 },
  // 15 Dark / Void VFX (ck-dark-set) — abyssal violet + arterial crimson HDR
  'void-collapse':           { rgb: [0.84, 0.24, 0.56], bloom: 0.92, floor: 0.60, radius: 0.36, peak: 0.42, flare: 0.62, yOff: -28 },
  'umbral-rend':             { rgb: [0.82, 0.22, 0.64], bloom: 0.88, floor: 0.52, radius: 0.32, peak: 0.34, flare: 0.56, yOff: -24 },
  'eclipse-judgment':        { rgb: [0.92, 0.24, 0.48], bloom: 0.94, floor: 0.64, radius: 0.36, peak: 0.44, flare: 0.64, yOff: -34 },
  'nightfall-vortex':        { rgb: [0.74, 0.26, 0.86], bloom: 0.86, floor: 0.54, radius: 0.34, peak: 0.46, flare: 0.54, yOff: -30 },
  'cataclysm-lance':         { rgb: [0.90, 0.24, 0.46], bloom: 0.90, floor: 0.54, radius: 0.32, peak: 0.42, flare: 0.60, yOff: -22 },
  'shadow-needle-pierce':    { rgb: [0.56, 0.28, 0.94], bloom: 0.86, floor: 0.46, radius: 0.26, peak: 0.26, flare: 0.56, yOff: -18 },
  'hit-black-flash':         { rgb: [0.92, 0.22, 0.44], bloom: 0.88, floor: 0.38, radius: 0.22, peak: 0.18, flare: 0.54, yOff: 0 },
  'hit-void-rend':           { rgb: [0.86, 0.24, 0.58], bloom: 0.84, floor: 0.36, radius: 0.21, peak: 0.18, flare: 0.50, yOff: 0 },
  'hit-gravity-pinch':       { rgb: [0.76, 0.26, 0.86], bloom: 0.84, floor: 0.36, radius: 0.21, peak: 0.18, flare: 0.50, yOff: 0 },
  'hit-umbra-shatter':       { rgb: [0.84, 0.24, 0.56], bloom: 0.82, floor: 0.34, radius: 0.21, peak: 0.18, flare: 0.48, yOff: 0 },
  'hit-eclipse-flare':       { rgb: [0.92, 0.26, 0.48], bloom: 0.88, floor: 0.38, radius: 0.22, peak: 0.18, flare: 0.54, yOff: 0 },
  'after-spatial-scar':      { rgb: [0.84, 0.24, 0.58], bloom: 0.68, floor: 0.32, radius: 0.24, peak: 0.38, flare: 0.36, yOff: -20 },
  'after-ink-fallout':       { rgb: [0.68, 0.26, 0.80], bloom: 0.58, floor: 0.32, radius: 0.24, peak: 0.40, flare: 0.30, yOff: -16 },
  'after-void-scorch':       { rgb: [0.86, 0.24, 0.48], bloom: 0.72, floor: 0.46, radius: 0.26, peak: 0.42, flare: 0.36, yOff: -10 },
  'after-umbral-motes':      { rgb: [0.74, 0.28, 0.84], bloom: 0.64, floor: 0.34, radius: 0.26, peak: 0.46, flare: 0.32, yOff: -20 },
  'after-abyssal-drift':     { rgb: [0.66, 0.26, 0.78], bloom: 0.56, floor: 0.32, radius: 0.26, peak: 0.48, flare: 0.28, yOff: -18 },
  // 15 Holy / Light VFX (ck-holy)
  'lux-covenant':            { rgb: [1.00, 0.88, 0.42], bloom: 0.96, floor: 0.64, radius: 0.36, peak: 0.52, flare: 0.70, yOff: -34 },
  'aegis-ward':              { rgb: [0.58, 0.56, 1.00], bloom: 0.80, floor: 0.34, radius: 0.22, peak: 0.22, flare: 0.42, yOff: -24 },
  'aegis-bastion-aoe':       { rgb: [0.58, 0.56, 1.00], bloom: 0.90, floor: 0.52, radius: 0.38, peak: 0.35, flare: 0.58, yOff: -24 },
  'buff-aegis':              { rgb: [0.58, 0.56, 1.00], bloom: 0.72, floor: 0.24, radius: 0.18, peak: 0.50, flare: 0.28, yOff: -20 },
  'radiant-corona':          { rgb: [1.00, 0.90, 0.46], bloom: 0.94, floor: 0.58, radius: 0.32, peak: 0.44, flare: 0.66, yOff: -24 },
  'seraph-pinion-volley':    { rgb: [1.00, 0.90, 0.48], bloom: 0.94, floor: 0.60, radius: 0.34, peak: 0.56, flare: 0.66, yOff: -30 },
  'sanctuary-chalice':       { rgb: [1.00, 0.88, 0.44], bloom: 0.94, floor: 0.60, radius: 0.34, peak: 0.50, flare: 0.64, yOff: -32 },
  'solstice-cross-rend':     { rgb: [1.00, 0.90, 0.44], bloom: 0.94, floor: 0.56, radius: 0.32, peak: 0.46, flare: 0.68, yOff: -24 },
  'glimmer-ray-beam':        { rgb: [1.00, 0.90, 0.48], bloom: 0.90, floor: 0.50, radius: 0.28, peak: 0.24, flare: 0.58, yOff: -22 },
  'hit-holy-flare':          { rgb: [1.00, 0.90, 0.48], bloom: 0.88, floor: 0.38, radius: 0.21, peak: 0.18, flare: 0.52, yOff: 0 },
  'hit-holy-feathers':       { rgb: [1.00, 0.90, 0.50], bloom: 0.88, floor: 0.38, radius: 0.21, peak: 0.20, flare: 0.48, yOff: 0 },
  'hit-holy-seal':           { rgb: [1.00, 0.88, 0.44], bloom: 0.88, floor: 0.38, radius: 0.21, peak: 0.18, flare: 0.50, yOff: 0 },
  'hit-holy-spear':          { rgb: [1.00, 0.90, 0.46], bloom: 0.88, floor: 0.38, radius: 0.21, peak: 0.18, flare: 0.52, yOff: 0 },
  'hit-holy-chime':          { rgb: [1.00, 0.92, 0.54], bloom: 0.88, floor: 0.38, radius: 0.21, peak: 0.20, flare: 0.50, yOff: 0 },
  'after-holy-feathers':     { rgb: [1.00, 0.90, 0.52], bloom: 0.84, floor: 0.42, radius: 0.26, peak: 0.40, flare: 0.40, yOff: -24 },
  'after-consecrated-floor': { rgb: [1.00, 0.86, 0.40], bloom: 0.86, floor: 0.48, radius: 0.28, peak: 0.42, flare: 0.42, yOff: -12 },
  'after-halo-embers':       { rgb: [1.00, 0.88, 0.44], bloom: 0.84, floor: 0.40, radius: 0.24, peak: 0.40, flare: 0.42, yOff: -20 },
  'after-sunbeam-veil':      { rgb: [1.00, 0.92, 0.56], bloom: 0.84, floor: 0.44, radius: 0.28, peak: 0.50, flare: 0.42, yOff: -28 },
  'after-benediction-rise':  { rgb: [1.00, 0.90, 0.50], bloom: 0.84, floor: 0.44, radius: 0.26, peak: 0.50, flare: 0.40, yOff: -26 },
  // 16 Wind VFX (ck-wind-set) — restrained, airy jade-celadon glow
  'iaijutsu-gale':           { rgb: [0.46, 0.96, 0.82], bloom: 0.90, floor: 0.54, radius: 0.36, peak: 0.56, flare: 0.66, yOff: -22 },
  'haste-tailwind':          { rgb: [0.28, 0.90, 0.94], bloom: 0.86, floor: 0.44, radius: 0.24, peak: 0.30, flare: 0.52, yOff: -24 },
  'buff-haste':              { rgb: [0.28, 0.90, 0.94], bloom: 0.72, floor: 0.24, radius: 0.18, peak: 0.50, flare: 0.28, yOff: -20 },
  'aero-maelstrom':          { rgb: [0.32, 0.88, 0.72], bloom: 0.56, floor: 0.34, radius: 0.32, peak: 0.46, flare: 0.36, yOff: -34 },
  'gale-slice-cut':          { rgb: [0.36, 0.92, 0.74], bloom: 0.58, floor: 0.32, radius: 0.26, peak: 0.34, flare: 0.42, yOff: -18 },
  'windbind-snare':          { rgb: [0.30, 0.94, 0.76], bloom: 0.80, floor: 0.44, radius: 0.30, peak: 0.38, flare: 0.52, yOff: -22 },
  'debuff-slow':             { rgb: [0.26, 0.90, 0.74], bloom: 0.66, floor: 0.36, radius: 0.22, peak: 0.42, flare: 0.34, yOff: -14 },
  'squall-sweep':            { rgb: [0.32, 0.94, 0.78], bloom: 0.84, floor: 0.50, radius: 0.36, peak: 0.44, flare: 0.54, yOff: -24 },
  'kamaitachi-cross':        { rgb: [0.32, 0.88, 0.72], bloom: 0.54, floor: 0.30, radius: 0.28, peak: 0.40, flare: 0.36, yOff: -24 },
  'zephyr-lance':            { rgb: [0.32, 0.88, 0.72], bloom: 0.54, floor: 0.30, radius: 0.28, peak: 0.36, flare: 0.36, yOff: -22 },
  'squall-surge':            { rgb: [0.32, 0.88, 0.72], bloom: 0.54, floor: 0.32, radius: 0.30, peak: 0.42, flare: 0.34, yOff: -26 },
  'skybreak-downdraft':      { rgb: [0.32, 0.88, 0.72], bloom: 0.56, floor: 0.34, radius: 0.32, peak: 0.44, flare: 0.36, yOff: -34 },
  'hit-shear-cut':           { rgb: [0.32, 0.88, 0.72], bloom: 0.48, floor: 0.26, radius: 0.20, peak: 0.20, flare: 0.32, yOff: 0 },
  'hit-vacuum-snap':         { rgb: [0.32, 0.88, 0.72], bloom: 0.48, floor: 0.26, radius: 0.20, peak: 0.20, flare: 0.32, yOff: 0 },
  'hit-gale-spiral':         { rgb: [0.32, 0.88, 0.72], bloom: 0.48, floor: 0.26, radius: 0.20, peak: 0.22, flare: 0.30, yOff: 0 },
  'hit-mach-pierce':         { rgb: [0.32, 0.88, 0.72], bloom: 0.50, floor: 0.26, radius: 0.20, peak: 0.20, flare: 0.34, yOff: 0 },
  'hit-gust-scatter':        { rgb: [0.32, 0.88, 0.72], bloom: 0.46, floor: 0.24, radius: 0.20, peak: 0.22, flare: 0.28, yOff: 0 },
  'after-slipstream-wake':   { rgb: [0.32, 0.88, 0.72], bloom: 0.44, floor: 0.24, radius: 0.24, peak: 0.36, flare: 0.26, yOff: -22 },
  'after-settling-leaves':   { rgb: [0.32, 0.88, 0.72], bloom: 0.42, floor: 0.24, radius: 0.24, peak: 0.40, flare: 0.24, yOff: -24 },
  'after-breeze-currents':   { rgb: [0.32, 0.88, 0.72], bloom: 0.44, floor: 0.26, radius: 0.26, peak: 0.46, flare: 0.26, yOff: -22 },
  'after-ground-eddies':     { rgb: [0.32, 0.88, 0.72], bloom: 0.44, floor: 0.28, radius: 0.24, peak: 0.42, flare: 0.26, yOff: -12 },
  'after-wind-chaff':        { rgb: [0.32, 0.88, 0.72], bloom: 0.42, floor: 0.24, radius: 0.24, peak: 0.46, flare: 0.24, yOff: -24 },
  // 15 Earth VFX (ck-earth) — crisp sculpted stone + warm molten-amber/gold geomantic fissures
  'gaia-cleave':             { rgb: [1.00, 0.72, 0.28], bloom: 0.84, floor: 0.56, radius: 0.34, peak: 0.50, flare: 0.58, yOff: -28 },
  'stone-jab-spike':         { rgb: [1.00, 0.70, 0.26], bloom: 0.78, floor: 0.48, radius: 0.28, peak: 0.26, flare: 0.52, yOff: -18 },
  'meteor-crag':             { rgb: [1.00, 0.66, 0.24], bloom: 0.86, floor: 0.58, radius: 0.34, peak: 0.48, flare: 0.60, yOff: -30 },
  'seismic-fissure':         { rgb: [1.00, 0.70, 0.26], bloom: 0.84, floor: 0.60, radius: 0.36, peak: 0.46, flare: 0.54, yOff: -14 },
  'monolith-impale':         { rgb: [1.00, 0.74, 0.30], bloom: 0.82, floor: 0.54, radius: 0.32, peak: 0.46, flare: 0.54, yOff: -26 },
  'bedrock-bastion':         { rgb: [1.00, 0.76, 0.34], bloom: 0.82, floor: 0.52, radius: 0.32, peak: 0.48, flare: 0.52, yOff: -24 },
  'hit-rock-slam':           { rgb: [1.00, 0.72, 0.28], bloom: 0.76, floor: 0.34, radius: 0.20, peak: 0.20, flare: 0.42, yOff: 0 },
  'hit-shatter-burst':       { rgb: [1.00, 0.74, 0.30], bloom: 0.78, floor: 0.34, radius: 0.21, peak: 0.20, flare: 0.44, yOff: 0 },
  'hit-quake-cleave':        { rgb: [1.00, 0.70, 0.26], bloom: 0.78, floor: 0.36, radius: 0.21, peak: 0.20, flare: 0.44, yOff: 0 },
  'hit-rune-fracture':       { rgb: [1.00, 0.78, 0.36], bloom: 0.80, floor: 0.36, radius: 0.21, peak: 0.20, flare: 0.46, yOff: 0 },
  'hit-rubble-crush':        { rgb: [1.00, 0.68, 0.24], bloom: 0.74, floor: 0.34, radius: 0.20, peak: 0.22, flare: 0.40, yOff: 0 },
  'after-settling-rubble':   { rgb: [0.96, 0.68, 0.28], bloom: 0.56, floor: 0.28, radius: 0.24, peak: 0.36, flare: 0.28, yOff: -16 },
  'after-cooling-fissures':  { rgb: [1.00, 0.68, 0.24], bloom: 0.74, floor: 0.46, radius: 0.28, peak: 0.40, flare: 0.36, yOff: -10 },
  'after-dust-plume':        { rgb: [0.94, 0.72, 0.36], bloom: 0.50, floor: 0.26, radius: 0.26, peak: 0.36, flare: 0.24, yOff: -20 },
  'after-tremor-pebbles':    { rgb: [0.96, 0.70, 0.30], bloom: 0.58, floor: 0.30, radius: 0.24, peak: 0.38, flare: 0.28, yOff: -16 },
  'after-leyline-motes':     { rgb: [1.00, 0.78, 0.36], bloom: 0.74, floor: 0.40, radius: 0.26, peak: 0.44, flare: 0.36, yOff: -22 },
  // 15 Water VFX (ck-water) — sapphire-aqua-cyan HDR luminescence
  'tidal-surge':             { rgb: [0.22, 0.78, 1.00], bloom: 0.74, floor: 0.44, radius: 0.34, peak: 0.50, flare: 0.48, yOff: -28 },
  'maelstrom-vortex':        { rgb: [0.20, 0.76, 1.00], bloom: 0.72, floor: 0.44, radius: 0.34, peak: 0.52, flare: 0.46, yOff: -28 },
  'abyssal-geyser':          { rgb: [0.24, 0.82, 1.00], bloom: 0.76, floor: 0.46, radius: 0.34, peak: 0.48, flare: 0.50, yOff: -34 },
  'monsoon-deluge':          { rgb: [0.22, 0.78, 1.00], bloom: 0.70, floor: 0.42, radius: 0.34, peak: 0.48, flare: 0.42, yOff: -30 },
  'hydro-torrent':           { rgb: [0.26, 0.84, 1.00], bloom: 0.76, floor: 0.42, radius: 0.32, peak: 0.42, flare: 0.52, yOff: -22 },
  'spring-mist-veil':        { rgb: [0.26, 0.86, 0.96], bloom: 0.78, floor: 0.44, radius: 0.26, peak: 0.38, flare: 0.50, yOff: -20 },
  'hit-splash-crown':        { rgb: [0.26, 0.84, 1.00], bloom: 0.66, floor: 0.32, radius: 0.21, peak: 0.20, flare: 0.40, yOff: 0 },
  'hit-hydro-cleave':        { rgb: [0.28, 0.86, 1.00], bloom: 0.66, floor: 0.32, radius: 0.21, peak: 0.18, flare: 0.42, yOff: 0 },
  'hit-bubble-rupture':      { rgb: [0.24, 0.82, 1.00], bloom: 0.64, floor: 0.30, radius: 0.21, peak: 0.20, flare: 0.38, yOff: 0 },
  'hit-riptide-whirl':       { rgb: [0.22, 0.80, 1.00], bloom: 0.66, floor: 0.32, radius: 0.21, peak: 0.22, flare: 0.40, yOff: 0 },
  'hit-pressure-jet':        { rgb: [0.28, 0.86, 1.00], bloom: 0.68, floor: 0.32, radius: 0.21, peak: 0.18, flare: 0.44, yOff: 0 },
  'after-surf-recede':       { rgb: [0.24, 0.80, 1.00], bloom: 0.56, floor: 0.34, radius: 0.26, peak: 0.40, flare: 0.32, yOff: -12 },
  'after-drip-settle':       { rgb: [0.24, 0.82, 1.00], bloom: 0.54, floor: 0.30, radius: 0.24, peak: 0.38, flare: 0.30, yOff: -20 },
  'after-caustic-pool':      { rgb: [0.22, 0.80, 1.00], bloom: 0.58, floor: 0.36, radius: 0.28, peak: 0.46, flare: 0.34, yOff: -12 },
  'after-sea-spray':         { rgb: [0.26, 0.84, 1.00], bloom: 0.54, floor: 0.30, radius: 0.26, peak: 0.44, flare: 0.30, yOff: -22 },
  'after-tide-eddies':       { rgb: [0.22, 0.78, 1.00], bloom: 0.56, floor: 0.34, radius: 0.26, peak: 0.46, flare: 0.32, yOff: -12 },
  // 23 Fire VFX (ck-fire) — incandescent crimson-orange-gold HDR
  'inferno-pillar':          { rgb: [1.00, 0.50, 0.14], bloom: 0.96, floor: 0.66, radius: 0.34, peak: 0.44, flare: 0.66, yOff: -36 },
  'cinder-orb':              { rgb: [1.00, 0.52, 0.16], bloom: 0.90, floor: 0.54, radius: 0.28, peak: 0.46, flare: 0.58, yOff: -22 },
  'blazing-ring':            { rgb: [1.00, 0.48, 0.14], bloom: 0.94, floor: 0.64, radius: 0.36, peak: 0.42, flare: 0.62, yOff: -18 },
  'dragon-jet':              { rgb: [1.00, 0.52, 0.16], bloom: 0.92, floor: 0.58, radius: 0.32, peak: 0.46, flare: 0.60, yOff: -24 },
  'solar-brazier':           { rgb: [1.00, 0.56, 0.18], bloom: 0.88, floor: 0.52, radius: 0.28, peak: 0.48, flare: 0.52, yOff: -26 },
  'ember-burst':             { rgb: [1.00, 0.54, 0.16], bloom: 0.90, floor: 0.42, radius: 0.22, peak: 0.18, flare: 0.54, yOff: 0 },
  'cinder-dust':             { rgb: [1.00, 0.52, 0.18], bloom: 0.74, floor: 0.36, radius: 0.26, peak: 0.48, flare: 0.34, yOff: -22 },
  'ember-updraft':           { rgb: [1.00, 0.50, 0.16], bloom: 0.78, floor: 0.42, radius: 0.26, peak: 0.46, flare: 0.38, yOff: -26 },
  'magma-afterglow':         { rgb: [1.00, 0.44, 0.12], bloom: 0.80, floor: 0.50, radius: 0.28, peak: 0.48, flare: 0.38, yOff: -10 },
  'ember-rain':              { rgb: [1.00, 0.54, 0.18], bloom: 0.76, floor: 0.38, radius: 0.26, peak: 0.48, flare: 0.36, yOff: -24 },
  'ground-licks':            { rgb: [1.00, 0.50, 0.14], bloom: 0.82, floor: 0.48, radius: 0.26, peak: 0.46, flare: 0.40, yOff: -14 },
  'flame-cleave':            { rgb: [1.00, 0.52, 0.16], bloom: 0.92, floor: 0.48, radius: 0.30, peak: 0.26, flare: 0.58, yOff: -22 },
  'blazing-cross-cut':       { rgb: [1.00, 0.54, 0.16], bloom: 0.92, floor: 0.48, radius: 0.30, peak: 0.28, flare: 0.58, yOff: -22 },
  'meteor-slam':             { rgb: [1.00, 0.48, 0.14], bloom: 0.96, floor: 0.66, radius: 0.34, peak: 0.36, flare: 0.66, yOff: -30 },
  'searing-thrust':          { rgb: [1.00, 0.56, 0.18], bloom: 0.90, floor: 0.46, radius: 0.30, peak: 0.22, flare: 0.56, yOff: -22 },
  'ignite-detonation':       { rgb: [1.00, 0.50, 0.14], bloom: 0.94, floor: 0.56, radius: 0.32, peak: 0.44, flare: 0.62, yOff: -22 },
  'flame-vortex':            { rgb: [1.00, 0.48, 0.14], bloom: 0.96, floor: 0.64, radius: 0.36, peak: 0.46, flare: 0.64, yOff: -36 },
  'fire-wave':               { rgb: [1.00, 0.50, 0.14], bloom: 0.96, floor: 0.66, radius: 0.36, peak: 0.44, flare: 0.64, yOff: -28 },
  'fire-wave-surge':         { rgb: [1.00, 0.50, 0.14], bloom: 0.96, floor: 0.66, radius: 0.36, peak: 0.44, flare: 0.64, yOff: -28 },
  'fireball-cast':           { rgb: [1.00, 0.48, 0.14], bloom: 0.92, floor: 0.54, radius: 0.28, peak: 0.44, flare: 0.58, yOff: -24 },
  'fireball-launch':         { rgb: [1.00, 0.54, 0.16], bloom: 0.88, floor: 0.36, radius: 0.22, peak: 0.18, flare: 0.52, yOff: 0 },
  'fireball-impact':         { rgb: [1.00, 0.48, 0.14], bloom: 0.94, floor: 0.58, radius: 0.32, peak: 0.28, flare: 0.62, yOff: -24 },
  'ember-valor-buff':        { rgb: [1.00, 0.72, 0.24], bloom: 0.90, floor: 0.56, radius: 0.30, peak: 0.52, flare: 0.56, yOff: -26 },
  'buff-valor':              { rgb: [1.00, 0.70, 0.22], bloom: 0.76, floor: 0.42, radius: 0.22, peak: 0.50, flare: 0.38, yOff: -18 },
  'scorch-brand-hex':        { rgb: [1.00, 0.36, 0.10], bloom: 0.92, floor: 0.58, radius: 0.30, peak: 0.34, flare: 0.60, yOff: -34 },
  'debuff-burn':             { rgb: [1.00, 0.38, 0.10], bloom: 0.78, floor: 0.46, radius: 0.22, peak: 0.50, flare: 0.40, yOff: -16 },
  'hit-scorch-flare':        { rgb: [1.00, 0.54, 0.16], bloom: 0.88, floor: 0.40, radius: 0.21, peak: 0.18, flare: 0.52, yOff: 0 },
  'hit-ember-shatter':       { rgb: [1.00, 0.52, 0.16], bloom: 0.88, floor: 0.40, radius: 0.21, peak: 0.18, flare: 0.52, yOff: 0 },
  'hit-crimson-whip':        { rgb: [1.00, 0.48, 0.14], bloom: 0.88, floor: 0.40, radius: 0.21, peak: 0.18, flare: 0.52, yOff: 0 },
  'hit-magma-pop':           { rgb: [1.00, 0.46, 0.14], bloom: 0.88, floor: 0.42, radius: 0.21, peak: 0.18, flare: 0.52, yOff: 0 },
  'hit-solar-snap':          { rgb: [1.00, 0.56, 0.18], bloom: 0.90, floor: 0.42, radius: 0.21, peak: 0.18, flare: 0.54, yOff: 0 },
  'hit-ember-glint':         { rgb: [1.00, 0.56, 0.18], bloom: 0.90, floor: 0.42, radius: 0.21, peak: 0.18, flare: 0.54, yOff: 0 },
  'hit-wave-flare-1':        { rgb: [1.00, 0.52, 0.14], bloom: 0.90, floor: 0.42, radius: 0.22, peak: 0.18, flare: 0.54, yOff: 0 },
  'hit-wave-flare-2':        { rgb: [1.00, 0.52, 0.14], bloom: 0.90, floor: 0.42, radius: 0.22, peak: 0.18, flare: 0.54, yOff: 0 },
  'hit-wave-flare-3':        { rgb: [1.00, 0.54, 0.16], bloom: 0.92, floor: 0.44, radius: 0.23, peak: 0.18, flare: 0.56, yOff: 0 },
  // 20 Ice VFX (ck-ice) — glacial frost-cyan-silver HDR
  'glacies-burst':           { rgb: [0.44, 0.88, 1.00], bloom: 0.84, floor: 0.52, radius: 0.34, peak: 0.44, flare: 0.54, yOff: -28 },
  'frost-shard-dart':        { rgb: [0.48, 0.90, 1.00], bloom: 0.78, floor: 0.42, radius: 0.26, peak: 0.32, flare: 0.50, yOff: -16 },
  'ice-barrier-buff':        { rgb: [0.48, 0.92, 1.00], bloom: 0.78, floor: 0.44, radius: 0.26, peak: 0.42, flare: 0.48, yOff: -18 },
  'buff-ice-barrier':        { rgb: [0.46, 0.90, 1.00], bloom: 0.64, floor: 0.32, radius: 0.22, peak: 0.40, flare: 0.34, yOff: -18 },
  'rime-shatter-cast':       { rgb: [0.48, 0.92, 1.00], bloom: 0.84, floor: 0.48, radius: 0.30, peak: 0.44, flare: 0.54, yOff: -22 },
  'debuff-frostbite':        { rgb: [0.42, 0.86, 1.00], bloom: 0.66, floor: 0.34, radius: 0.22, peak: 0.40, flare: 0.34, yOff: -18 },
  'blizzard-sweep-squall':   { rgb: [0.46, 0.90, 1.00], bloom: 0.84, floor: 0.50, radius: 0.36, peak: 0.44, flare: 0.54, yOff: -26 },
  'hit-rime-slash':          { rgb: [0.48, 0.92, 1.00], bloom: 0.78, floor: 0.36, radius: 0.21, peak: 0.18, flare: 0.46, yOff: 0 },
  'hit-crystal-burst':       { rgb: [0.50, 0.92, 1.00], bloom: 0.80, floor: 0.36, radius: 0.22, peak: 0.18, flare: 0.48, yOff: 0 },
  'hit-frost-snap':          { rgb: [0.46, 0.90, 1.00], bloom: 0.76, floor: 0.34, radius: 0.21, peak: 0.18, flare: 0.44, yOff: 0 },
  'after-frost-chill':       { rgb: [0.46, 0.90, 1.00], bloom: 0.66, floor: 0.34, radius: 0.22, peak: 0.38, flare: 0.34, yOff: -16 },
  'glacial-fall':            { rgb: [0.46, 0.90, 1.00], bloom: 0.86, floor: 0.54, radius: 0.34, peak: 0.42, flare: 0.56, yOff: -32 },
  'cryo-vortex':             { rgb: [0.40, 0.86, 1.00], bloom: 0.80, floor: 0.48, radius: 0.32, peak: 0.48, flare: 0.48, yOff: -24 },
  'frost-scythe':            { rgb: [0.48, 0.90, 1.00], bloom: 0.82, floor: 0.44, radius: 0.30, peak: 0.36, flare: 0.52, yOff: -24 },
  'glacier-impale':          { rgb: [0.46, 0.90, 1.00], bloom: 0.84, floor: 0.52, radius: 0.32, peak: 0.42, flare: 0.54, yOff: -28 },
  'subzero-collapse':        { rgb: [0.42, 0.88, 1.00], bloom: 0.86, floor: 0.50, radius: 0.32, peak: 0.46, flare: 0.56, yOff: -24 },
  'rime-shatter':            { rgb: [0.48, 0.90, 1.00], bloom: 0.78, floor: 0.36, radius: 0.21, peak: 0.18, flare: 0.46, yOff: 0 },
  'hit-ice-slash':           { rgb: [0.48, 0.90, 1.00], bloom: 0.76, floor: 0.34, radius: 0.21, peak: 0.18, flare: 0.44, yOff: 0 },
  'hit-ice-crack':           { rgb: [0.44, 0.88, 1.00], bloom: 0.76, floor: 0.34, radius: 0.21, peak: 0.18, flare: 0.44, yOff: 0 },
  'hit-ice-pierce':          { rgb: [0.50, 0.92, 1.00], bloom: 0.78, floor: 0.34, radius: 0.21, peak: 0.18, flare: 0.46, yOff: 0 },
  'hit-ice-bloom':           { rgb: [0.48, 0.90, 1.00], bloom: 0.78, floor: 0.36, radius: 0.21, peak: 0.20, flare: 0.46, yOff: 0 },
  'arctic-haze':             { rgb: [0.40, 0.86, 1.00], bloom: 0.62, floor: 0.34, radius: 0.26, peak: 0.46, flare: 0.30, yOff: -14 },
  'shard-drift':             { rgb: [0.46, 0.90, 1.00], bloom: 0.64, floor: 0.32, radius: 0.26, peak: 0.46, flare: 0.32, yOff: -22 },
  'frost-curtain':           { rgb: [0.44, 0.88, 1.00], bloom: 0.66, floor: 0.34, radius: 0.28, peak: 0.48, flare: 0.34, yOff: -24 },
  'glacier-vent':            { rgb: [0.42, 0.88, 1.00], bloom: 0.68, floor: 0.38, radius: 0.26, peak: 0.46, flare: 0.34, yOff: -18 },
  'rime-glint':              { rgb: [0.48, 0.90, 1.00], bloom: 0.64, floor: 0.32, radius: 0.26, peak: 0.46, flare: 0.34, yOff: -16 },
  'hail-barrage':            { rgb: [0.42, 0.88, 1.00], bloom: 0.84, floor: 0.50, radius: 0.34, peak: 0.44, flare: 0.52, yOff: -30 },
  'aurora-prism':            { rgb: [0.48, 0.92, 1.00], bloom: 0.80, floor: 0.44, radius: 0.26, peak: 0.46, flare: 0.48, yOff: -24 },
  'frost-dust':              { rgb: [0.46, 0.90, 1.00], bloom: 0.64, floor: 0.32, radius: 0.26, peak: 0.48, flare: 0.32, yOff: -22 },
  'snow-squall':             { rgb: [0.44, 0.88, 1.00], bloom: 0.62, floor: 0.32, radius: 0.26, peak: 0.48, flare: 0.30, yOff: -22 },
  // 15 Healing VFX (ck-healing) — luminous emerald-mint & warm sanctuary gold HDR
  'sanctuary-bloom':         { rgb: [0.44, 0.98, 0.70], bloom: 0.88, floor: 0.58, radius: 0.36, peak: 0.50, flare: 0.58, yOff: -28 },
  'celestial-canopy':        { rgb: [0.56, 0.98, 0.66], bloom: 0.86, floor: 0.56, radius: 0.36, peak: 0.50, flare: 0.56, yOff: -30 },
  'verdant-fountain':        { rgb: [0.38, 0.96, 0.72], bloom: 0.84, floor: 0.54, radius: 0.34, peak: 0.46, flare: 0.54, yOff: -28 },
  'blossom-waltz':           { rgb: [0.50, 0.98, 0.72], bloom: 0.82, floor: 0.48, radius: 0.34, peak: 0.46, flare: 0.52, yOff: -24 },
  'renewal-chalice':         { rgb: [0.64, 0.98, 0.62], bloom: 0.86, floor: 0.52, radius: 0.32, peak: 0.46, flare: 0.56, yOff: -26 },
  'mend-dew-drop':           { rgb: [0.44, 0.98, 0.72], bloom: 0.80, floor: 0.44, radius: 0.26, peak: 0.36, flare: 0.50, yOff: -20 },
  'buff-regen':              { rgb: [0.42, 0.98, 0.74], bloom: 0.72, floor: 0.26, radius: 0.18, peak: 0.50, flare: 0.28, yOff: -20 },
  'heal-burst-bloom':        { rgb: [0.48, 0.98, 0.72], bloom: 0.76, floor: 0.36, radius: 0.21, peak: 0.20, flare: 0.44, yOff: 0 },
  'heal-burst-ribbon':       { rgb: [0.44, 0.96, 0.70], bloom: 0.76, floor: 0.36, radius: 0.21, peak: 0.20, flare: 0.44, yOff: 0 },
  'heal-burst-dew':          { rgb: [0.40, 0.96, 0.76], bloom: 0.74, floor: 0.34, radius: 0.21, peak: 0.20, flare: 0.42, yOff: 0 },
  'heal-burst-starlight':    { rgb: [0.72, 0.98, 0.64], bloom: 0.80, floor: 0.38, radius: 0.22, peak: 0.20, flare: 0.48, yOff: 0 },
  'heal-burst-pulse':        { rgb: [0.46, 0.98, 0.72], bloom: 0.76, floor: 0.36, radius: 0.21, peak: 0.20, flare: 0.44, yOff: 0 },
  'after-petal-settle':      { rgb: [0.52, 0.98, 0.72], bloom: 0.60, floor: 0.32, radius: 0.26, peak: 0.40, flare: 0.32, yOff: -20 },
  'after-lotus-fade':        { rgb: [0.54, 0.98, 0.68], bloom: 0.66, floor: 0.40, radius: 0.28, peak: 0.42, flare: 0.36, yOff: -12 },
  'after-dew-drift':         { rgb: [0.40, 0.96, 0.76], bloom: 0.60, floor: 0.32, radius: 0.26, peak: 0.46, flare: 0.32, yOff: -20 },
  'after-sanctuary-aura':    { rgb: [0.44, 0.98, 0.70], bloom: 0.66, floor: 0.38, radius: 0.28, peak: 0.46, flare: 0.36, yOff: -16 },
  'after-sunbeam-motes':     { rgb: [0.76, 0.98, 0.62], bloom: 0.68, floor: 0.38, radius: 0.28, peak: 0.48, flare: 0.38, yOff: -24 },
  // 10 Weapon Energy & Ambient VFX (ck-weapon) — honed azure-steel & hot forge gold HDR
  'ck-crescent-cleave':      { rgb: [0.46, 0.78, 1.00], bloom: 0.84, floor: 0.46, radius: 0.30, peak: 0.26, flare: 0.56, yOff: -24 },
  'ck-cross-rend':           { rgb: [0.48, 0.80, 1.00], bloom: 0.86, floor: 0.48, radius: 0.30, peak: 0.34, flare: 0.58, yOff: -24 },
  'ck-piercing-lance':       { rgb: [0.44, 0.78, 1.00], bloom: 0.84, floor: 0.44, radius: 0.28, peak: 0.22, flare: 0.56, yOff: -22 },
  'ck-whirlwind-reap':       { rgb: [0.48, 0.82, 1.00], bloom: 0.86, floor: 0.50, radius: 0.34, peak: 0.38, flare: 0.58, yOff: -22 },
  'ck-heavy-sunder':         { rgb: [0.50, 0.80, 1.00], bloom: 0.90, floor: 0.58, radius: 0.34, peak: 0.30, flare: 0.62, yOff: -18 },
  'armor-break-sunder':      { rgb: [0.24, 0.64, 1.00], bloom: 0.88, floor: 0.48, radius: 0.26, peak: 0.16, flare: 0.54, yOff: -20 },
  'power-break-rend':        { rgb: [0.96, 0.24, 0.36], bloom: 0.88, floor: 0.44, radius: 0.26, peak: 0.15, flare: 0.54, yOff: -18 },
  'debuff-armor-break':      { rgb: [0.24, 0.64, 1.00], bloom: 0.72, floor: 0.24, radius: 0.18, peak: 0.50, flare: 0.28, yOff: -20 },
  'debuff-power-break':      { rgb: [0.96, 0.24, 0.36], bloom: 0.72, floor: 0.24, radius: 0.18, peak: 0.50, flare: 0.28, yOff: -20 },
  'ck-blade-motes':          { rgb: [0.46, 0.78, 1.00], bloom: 0.62, floor: 0.32, radius: 0.26, peak: 0.48, flare: 0.30, yOff: -22 },
  'ck-sword-aura':           { rgb: [0.46, 0.78, 1.00], bloom: 0.70, floor: 0.40, radius: 0.24, peak: 0.46, flare: 0.36, yOff: -20 },
  'ck-steel-afterglow':      { rgb: [0.48, 0.80, 1.00], bloom: 0.68, floor: 0.42, radius: 0.28, peak: 0.46, flare: 0.34, yOff: -10 },
  'ck-spark-shower':         { rgb: [1.00, 0.72, 0.32], bloom: 0.74, floor: 0.38, radius: 0.26, peak: 0.46, flare: 0.38, yOff: -22 },
  'ck-phantom-cuts':         { rgb: [0.46, 0.78, 1.00], bloom: 0.72, floor: 0.36, radius: 0.26, peak: 0.46, flare: 0.40, yOff: -22 },
  // 10 Physical Melee Strikes (ck-melee)
  'ck-sword-cleave':         { rgb: [0.58, 0.84, 1.00], bloom: 0.76, floor: 0.42, radius: 0.26, peak: 0.20, flare: 0.48, yOff: -24 },
  'ck-claw-rend':            { rgb: [1.00, 0.42, 0.56], bloom: 0.80, floor: 0.44, radius: 0.26, peak: 0.20, flare: 0.50, yOff: -24 },
  'ck-blunt-crush':          { rgb: [1.00, 0.78, 0.44], bloom: 0.82, floor: 0.48, radius: 0.28, peak: 0.22, flare: 0.52, yOff: -18 },
  'ck-dagger-flurry':        { rgb: [0.56, 0.90, 1.00], bloom: 0.74, floor: 0.38, radius: 0.24, peak: 0.28, flare: 0.46, yOff: -24 },
  'ck-spear-pierce':         { rgb: [0.48, 0.82, 1.00], bloom: 0.78, floor: 0.40, radius: 0.26, peak: 0.18, flare: 0.50, yOff: -22 },
  'ck-staff-strike':         { rgb: [1.00, 0.80, 0.42], bloom: 0.76, floor: 0.40, radius: 0.24, peak: 0.20, flare: 0.46, yOff: -24 },
  'ck-bow-shot':             { rgb: [0.56, 0.96, 0.72], bloom: 0.76, floor: 0.38, radius: 0.24, peak: 0.18, flare: 0.48, yOff: -22 },
  'ck-axe-cleave':           { rgb: [1.00, 0.62, 0.28], bloom: 0.84, floor: 0.48, radius: 0.30, peak: 0.22, flare: 0.54, yOff: -24 },
  'ck-whip-lash':            { rgb: [0.96, 0.52, 0.96], bloom: 0.76, floor: 0.38, radius: 0.26, peak: 0.20, flare: 0.48, yOff: -22 },
  'ck-fist-combo':           { rgb: [1.00, 0.82, 0.48], bloom: 0.80, floor: 0.42, radius: 0.26, peak: 0.28, flare: 0.50, yOff: -24 },
  // 20 Physical Melee On-Hit Bursts (ck-melee)
  'hit-sword-1':             { rgb: [0.60, 0.86, 1.00], bloom: 0.74, floor: 0.32, radius: 0.20, peak: 0.14, flare: 0.44, yOff: 0 },
  'hit-sword-2':             { rgb: [0.60, 0.86, 1.00], bloom: 0.74, floor: 0.32, radius: 0.20, peak: 0.14, flare: 0.44, yOff: 0 },
  'hit-claw-1':              { rgb: [1.00, 0.44, 0.58], bloom: 0.76, floor: 0.34, radius: 0.20, peak: 0.14, flare: 0.46, yOff: 0 },
  'hit-claw-2':              { rgb: [1.00, 0.44, 0.58], bloom: 0.76, floor: 0.34, radius: 0.20, peak: 0.14, flare: 0.46, yOff: 0 },
  'hit-blunt-1':             { rgb: [1.00, 0.78, 0.46], bloom: 0.78, floor: 0.36, radius: 0.21, peak: 0.14, flare: 0.46, yOff: 0 },
  'hit-blunt-2':             { rgb: [1.00, 0.78, 0.46], bloom: 0.78, floor: 0.36, radius: 0.21, peak: 0.14, flare: 0.46, yOff: 0 },
  'hit-bow-1':               { rgb: [0.58, 0.96, 0.74], bloom: 0.74, floor: 0.32, radius: 0.20, peak: 0.14, flare: 0.44, yOff: 0 },
  'hit-bow-2':               { rgb: [0.58, 0.96, 0.74], bloom: 0.74, floor: 0.32, radius: 0.20, peak: 0.14, flare: 0.44, yOff: 0 },
  'hit-dagger-1':            { rgb: [0.58, 0.90, 1.00], bloom: 0.74, floor: 0.32, radius: 0.20, peak: 0.14, flare: 0.44, yOff: 0 },
  'hit-dagger-2':            { rgb: [0.58, 0.90, 1.00], bloom: 0.74, floor: 0.32, radius: 0.20, peak: 0.14, flare: 0.44, yOff: 0 },
  'hit-spear-1':             { rgb: [0.50, 0.84, 1.00], bloom: 0.76, floor: 0.34, radius: 0.20, peak: 0.14, flare: 0.46, yOff: 0 },
  'hit-spear-2':             { rgb: [0.50, 0.84, 1.00], bloom: 0.76, floor: 0.34, radius: 0.20, peak: 0.14, flare: 0.46, yOff: 0 },
  'hit-staff-1':             { rgb: [1.00, 0.82, 0.46], bloom: 0.74, floor: 0.32, radius: 0.20, peak: 0.14, flare: 0.44, yOff: 0 },
  'hit-staff-2':             { rgb: [1.00, 0.82, 0.46], bloom: 0.74, floor: 0.32, radius: 0.20, peak: 0.14, flare: 0.44, yOff: 0 },
  'hit-axe-1':               { rgb: [1.00, 0.64, 0.30], bloom: 0.78, floor: 0.36, radius: 0.21, peak: 0.14, flare: 0.48, yOff: 0 },
  'hit-axe-2':               { rgb: [1.00, 0.64, 0.30], bloom: 0.78, floor: 0.36, radius: 0.21, peak: 0.14, flare: 0.48, yOff: 0 },
  'hit-whip-1':              { rgb: [0.96, 0.54, 0.96], bloom: 0.76, floor: 0.34, radius: 0.20, peak: 0.14, flare: 0.46, yOff: 0 },
  'hit-whip-2':              { rgb: [0.96, 0.54, 0.96], bloom: 0.76, floor: 0.34, radius: 0.20, peak: 0.14, flare: 0.46, yOff: 0 },
  'hit-fist-1':              { rgb: [1.00, 0.84, 0.50], bloom: 0.76, floor: 0.34, radius: 0.20, peak: 0.14, flare: 0.46, yOff: 0 },
  'hit-fist-2':              { rgb: [1.00, 0.84, 0.50], bloom: 0.76, floor: 0.34, radius: 0.20, peak: 0.14, flare: 0.46, yOff: 0 },
  // 4 Physical Melee Lingering After-Sparks (ck-melee)
  'after-sparks-steel':      { rgb: [0.78, 0.88, 1.00], bloom: 0.64, floor: 0.32, radius: 0.24, peak: 0.40, flare: 0.32, yOff: -18 },
  'after-sparks-glint':      { rgb: [0.64, 0.92, 1.00], bloom: 0.64, floor: 0.30, radius: 0.24, peak: 0.40, flare: 0.32, yOff: -20 },
  'after-sparks-heavy':      { rgb: [1.00, 0.76, 0.42], bloom: 0.68, floor: 0.36, radius: 0.24, peak: 0.40, flare: 0.34, yOff: -16 },
  'after-sparks-chime':      { rgb: [1.00, 0.86, 0.52], bloom: 0.66, floor: 0.34, radius: 0.24, peak: 0.40, flare: 0.34, yOff: -18 },
  // 5 Elemental Benchmark VFX (ck-benchmarks)
  'ck-bench-rime-shatter':   { rgb: [0.44, 0.88, 1.00], bloom: 0.84, floor: 0.52, radius: 0.34, peak: 0.44, flare: 0.54, yOff: -28 },
  'ck-bench-volt-judgment':  { rgb: [0.34, 0.80, 1.00], bloom: 0.94, floor: 0.62, radius: 0.34, peak: 0.44, flare: 0.66, yOff: -34 },
  'ck-bench-gale-rend':      { rgb: [0.32, 0.88, 0.72], bloom: 0.56, floor: 0.34, radius: 0.32, peak: 0.42, flare: 0.36, yOff: -28 },
  'ck-bench-solstice-lance': { rgb: [1.00, 0.88, 0.42], bloom: 0.96, floor: 0.64, radius: 0.36, peak: 0.46, flare: 0.70, yOff: -34 },
  'ck-bench-abyssal-rend':   { rgb: [0.84, 0.24, 0.56], bloom: 0.92, floor: 0.60, radius: 0.36, peak: 0.42, flare: 0.62, yOff: -28 },
};
const DEFAULT_BLOOM = { rgb: [1.0, 0.92, 0.72], bloom: 0.68, floor: 0.35, radius: 0.2, peak: 0.28, flare: 0.32, yOff: -18 };
export const getEffectAcceleration = (name) => ACCELERATION[name] ?? 1;
export const getEffectBloom = (name) => FX_BLOOM[name] ?? DEFAULT_BLOOM;
const hexToRgb = (hex) => {
  const s = String(hex ?? '#ff8833').replace('#', '');
  const v = parseInt(s.length === 3 ? s.replace(/(.)/g, '$1$1') : s.slice(0, 6), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255];
};

function rgbToHsl(r, g, b) {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h / 6, s, l];
}

function hslToRgb(h, s, l) {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t) => {
    if (t < 0) t += 1;
    if (t > 1) t -= 1;
    if (t < 1 / 6) return p + (q - p) * 6 * t;
    if (t < 1 / 2) return q;
    if (t < 2 / 3) return p + (q - p) * (2 / 3 - t) * 6;
    return p;
  };
  return [
    Math.round(hue2rgb(h + 1 / 3) * 255),
    Math.round(hue2rgb(h) * 255),
    Math.round(hue2rgb(h - 1 / 3) * 255),
  ];
}

function colorizeRegion(renderer, slot, source, sx, sy, sw, sh, {
  color, tintStrength = 0, hueShift = 0, preserveDarkOutline = false, preserveHotCore = false,
}) {
  if (!sw || !sh) return null;
  let c = renderer[slot];
  if (!c) {
    c = document.createElement('canvas');
    renderer[slot] = c;
    renderer[slot + 'Ctx'] = c.getContext('2d', { willReadFrequently: true });
  }
  if (c.width !== sw || c.height !== sh) {
    c.width = sw;
    c.height = sh;
  }
  const g = renderer[slot + 'Ctx'];
  g.imageSmoothingEnabled = false;
  g.clearRect(0, 0, sw, sh);
  g.drawImage(source, sx, sy, sw, sh, 0, 0, sw, sh);
  const imgData = g.getImageData(0, 0, sw, sh);
  const d = imgData.data;
  const strength = clamp(tintStrength ?? 0, 0, 1);
  const hasTint = Boolean(color) && strength > 0.005;
  const hasHue = Math.abs(hueShift ?? 0) >= 1;
  const [tr, tg, tb] = hasTint ? hexToRgb(color) : [255, 255, 255];
  const [th, ts] = hasTint ? rgbToHsl(tr, tg, tb) : [0, 0];
  const hueDelta = ((hueShift ?? 0) / 360) % 1;

  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a < 8) continue;
    let r = d[i], gr = d[i + 1], b = d[i + 2];
    if (preserveDarkOutline && Math.max(r, gr, b) < 34) continue;
    if (preserveHotCore && Math.min(r, gr, b) > 236) continue;
    if (hasHue) {
      const [h, s, l] = rgbToHsl(r, gr, b);
      if (s > 0.04) {
        [r, gr, b] = hslToRgb((h + hueDelta + 1) % 1, s, l);
      }
    }
    if (hasTint) {
      const [, s, l] = rgbToHsl(r, gr, b);
      const targetSat = preserveHotCore ? Math.max(ts, s) : Math.min(1, ts * 0.72 + s * 0.45);
      const [cr, cg, cb] = hslToRgb(th, targetSat, l);
      r = Math.round(r + (cr - r) * strength);
      gr = Math.round(gr + (cg - gr) * strength);
      b = Math.round(b + (cb - b) * strength);
    }
    d[i] = r;
    d[i + 1] = gr;
    d[i + 2] = b;
  }
  g.putImageData(imgData, 0, 0);
  return c;
}

function tintBloomColor(baseBloom, color, tintStrength = 0, hueShift = 0) {
  const strength = clamp(tintStrength ?? 0, 0, 1);
  const hasTint = Boolean(color) && strength > 0.005;
  const hasHue = Math.abs(hueShift ?? 0) >= 1;
  if (!hasTint && !hasHue) return baseBloom;
  let [r, g, b] = baseBloom.rgb.map((v) => Math.round(clamp(v, 0, 1) * 255));
  if (hasHue) {
    const [h, s, l] = rgbToHsl(r, g, b);
    [r, g, b] = hslToRgb((h + (hueShift / 360) + 1) % 1, s, l);
  }
  if (hasTint) {
    const [tr, tg, tb] = hexToRgb(color);
    r = Math.round(r + (tr - r) * strength);
    g = Math.round(g + (tg - g) * strength);
    b = Math.round(b + (tb - b) * strength);
  }
  return { ...baseBloom, rgb: [r / 255, g / 255, b / 255] };
}
const PALETTE = {
  hp: ['#36b2f8', '#a6eaff'], atb: ['#f29b34', '#ffd876'],
  cast: ['#a674fa', '#e6d2ff'], ready: ['#e6efff', '#fff'],
  enemy: ['#e44836', '#ffa276'],
};
const WIDE_HERO_SLOTS = [
  [316, 176],
  [368, 194],
  [334, 224],
  [382, 246],
];
const WIDE_HERO_POS = {
  alden: [316, 176],
  sera: [368, 194],
  kael: [334, 224],
  lyra: [382, 246],
  ronin: [316, 176],
  rowan: [368, 194],
  vex: [334, 224],
  lucian: [316, 176],
};
const BUF_W = 236;
const BUF_H = 220;
const BUF_AX = 118;
const BUF_AY = 182;
const RIG_PAD = 56;
const RIG_STEP_FPS = 240;
const MOB_KO_DUR = 0.46;   // 0.92s real time (battle.now runs at GAME_TIME_SCALE = 0.5)
const BOSS_KO_DUR = 4.00;  // 8.00s real time slow bottom-to-top boss disintegration
const BOSS_CRACK_ANGLES = [-2.45, -0.72, 0.48, 2.25, -1.55];

function koHash2(x, y) {
  let n = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  n = (n ^ (n >>> 13)) >>> 0;
  n = Math.imul(n, 1274126177) >>> 0;
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}

const DISSOLVE_NOISE = (() => {
  const N = 128;
  const out = new Float32Array(N * N);
  const sample = (x, y, period) => {
    const ix = Math.floor(x);
    const iy = Math.floor(y);
    const fx = x - ix;
    const fy = y - iy;
    const ux = fx * fx * (3 - 2 * fx);
    const uy = fy * fy * (3 - 2 * fy);
    const x0 = ((ix % period) + period) % period;
    const y0 = ((iy % period) + period) % period;
    const x1 = (x0 + 1) % period;
    const y1 = (y0 + 1) % period;
    const a = koHash2(x0, y0);
    const b = koHash2(x1, y0);
    const c = koHash2(x0, y1);
    const d = koHash2(x1, y1);
    return a + (b - a) * ux + (c - a) * uy + (a - b - c + d) * ux * uy;
  };
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const n1 = sample(x * 0.125, y * 0.125, 16);
      const n2 = sample(x * 0.25 + 7, y * 0.25 + 3, 32);
      out[y * N + x] = n1 * 0.68 + n2 * 0.32;
    }
  }
  return out;
})();

function easeOutCubic(t) {
  const u = clamp(t, 0, 1);
  return 1 - (1 - u) * (1 - u) * (1 - u);
}

function easeInOutCubic(t) {
  const u = clamp(t, 0, 1);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

function samePx(u, v) {
  if (u === v) return true;
  const ua = u >>> 24;
  const va = v >>> 24;
  if ((ua >= 128) !== (va >= 128)) return false;
  if (ua < 128) return true;
  const ur = u & 255;
  const ug = (u >>> 8) & 255;
  const ub = (u >>> 16) & 255;
  const vr = v & 255;
  const vg = (v >>> 8) & 255;
  const vb = (v >>> 16) & 255;
  const dr = Math.abs(ur - vr);
  const dg = Math.abs(ug - vg);
  const db = Math.abs(ub - vb);
  if ((dr + dg + db) > 24) return false;
  return Math.abs((ur + ug + ub) - (vr + vg + vb)) <= 20;
}

function epxScale2x(src32, w, h) {
  const nw = w * 2;
  const nh = h * 2;
  const dst = new Uint32Array(nw * nh);
  for (let y = 0; y < h; y++) {
    const row = y * w;
    const up = y > 0 ? (y - 1) * w : -1;
    const dn = y + 1 < h ? (y + 1) * w : -1;
    const d0 = (y * 2) * nw;
    const d1 = d0 + nw;
    for (let x = 0; x < w; x++) {
      const p = src32[row + x];
      const a = up >= 0 ? src32[up + x] : 0;
      const d = dn >= 0 ? src32[dn + x] : 0;
      const c = x > 0 ? src32[row + x - 1] : 0;
      const b = x + 1 < w ? src32[row + x + 1] : 0;
      const dx = x * 2;
      const ca = samePx(c, a);
      const ab = samePx(a, b);
      const dc = samePx(d, c);
      const bd = samePx(b, d);
      const notAd = !samePx(a, d);
      const notCb = !samePx(c, b);
      dst[d0 + dx]     = (ca && notAd && notCb) ? a : p;
      dst[d0 + dx + 1] = (ab && notAd && notCb) ? b : p;
      dst[d1 + dx]     = (dc && notAd && notCb) ? c : p;
      dst[d1 + dx + 1] = (bd && notAd && notCb) ? d : p;
    }
  }
  return { data: dst, w: nw, h: nh };
}
const STAGE_LIGHT = {
  forest: {
    shadowColor: '#483218',
    shadowAlpha: 0.68,
    contactAlpha: 0.86,
    shadowShear: 0.56,
    shadowSquash: 0.30,
    // Deep warm espresso-umber outline floor (replaces harsh dead #000000 borders without washing out midtones)
    outlineFloor: 'rgb(44, 30, 18)',
    // Multiply ambient color (never lifts midtones to chalk)
    ambientTop: 'rgb(255, 250, 236)',
    ambientBot: 'rgb(228, 236, 224)',
    // Soft-light directional sunlight wash (illuminates midtones/highlights inside outlines cleanly without bleaching contrast)
    keyColor: 'rgba(255, 246, 200, 0.28)',
    shadeColor: 'rgba(20, 42, 30, 0.14)',
    keyDir: [-1, -1],
    depthTint: 'rgb(206, 226, 206)',
    depthStrength: 0.18,
  },
  ruins: {
    shadowColor: '#3a2c16',
    shadowAlpha: 0.68,
    contactAlpha: 0.86,
    shadowShear: 0.54,
    shadowSquash: 0.30,
    outlineFloor: 'rgb(40, 28, 18)',
    ambientTop: 'rgb(255, 248, 232)',
    ambientBot: 'rgb(224, 234, 220)',
    keyColor: 'rgba(255, 244, 196, 0.28)',
    shadeColor: 'rgba(22, 42, 30, 0.16)',
    keyDir: [-1, -1],
    depthTint: 'rgb(202, 222, 202)',
    depthStrength: 0.18,
  },
  sentinel_ruins: {
    shadowColor: '#16201c',
    shadowAlpha: 0.68,
    contactAlpha: 0.85,
    shadowShear: 0.22,
    shadowSquash: 0.30,
    outlineFloor: 'rgb(18, 26, 22)',
    ambientTop: 'rgb(240, 248, 232)',
    ambientBot: 'rgb(198, 214, 204)',
    keyColor: 'rgba(202, 238, 174, 0.24)',
    warmColor: 'rgba(255, 178, 92, 0.22)',
    shadeColor: 'rgba(14, 22, 20, 0.20)',
    keyDir: [0.12, -0.98],
    depthStrength: 0.17,
  },
  bridge: {
    shadowColor: '#1c2644',
    shadowAlpha: 0.60,
    contactAlpha: 0.78,
    shadowShear: 0.46,
    shadowSquash: 0.28,
    outlineFloor: 'rgb(20, 24, 44)',
    ambientTop: 'rgb(248, 250, 255)',
    ambientBot: 'rgb(214, 224, 244)',
    keyColor: 'rgba(206, 228, 255, 0.22)',
    warmColor: 'rgba(255, 184, 114, 0.18)',
    shadeColor: 'rgba(22, 32, 58, 0.16)',
    keyDir: [-1, -1],
    depthTint: 'rgb(196, 210, 236)',
    depthStrength: 0.12,
  },
  sanctum: {
    shadowColor: '#361620',
    shadowAlpha: 0.62,
    contactAlpha: 0.80,
    shadowShear: -0.34,
    shadowSquash: 0.28,
    outlineFloor: 'rgb(38, 18, 24)',
    ambientTop: 'rgb(255, 242, 228)',
    ambientBot: 'rgb(226, 198, 192)',
    keyColor: 'rgba(255, 198, 134, 0.26)',
    warmColor: 'rgba(196, 214, 255, 0.14)',
    shadeColor: 'rgba(42, 18, 28, 0.18)',
    keyDir: [1, -1],
    depthTint: 'rgb(224, 188, 182)',
    depthStrength: 0.14,
  },
  mire: {
    shadowColor: '#16302a',
    shadowAlpha: 0.64,
    contactAlpha: 0.82,
    shadowShear: 0.44,
    shadowSquash: 0.28,
    outlineFloor: 'rgb(16, 32, 28)',
    ambientTop: 'rgb(236, 252, 244)',
    ambientBot: 'rgb(206, 228, 218)',
    keyColor: 'rgba(156, 248, 214, 0.22)',
    shadeColor: 'rgba(14, 36, 32, 0.16)',
    keyDir: [-1, -1],
    depthTint: 'rgb(186, 220, 208)',
    depthStrength: 0.16,
  },
  caverns: {
    shadowColor: '#161838',
    shadowAlpha: 0.70,
    contactAlpha: 0.84,
    shadowShear: 0.20,
    shadowSquash: 0.31,
    outlineFloor: 'rgb(18, 20, 42)',
    ambientTop: 'rgb(228, 240, 255)',
    ambientBot: 'rgb(188, 198, 224)',
    keyColor: 'rgba(148, 226, 255, 0.28)',
    warmColor: 'rgba(255, 178, 92, 0.20)',
    shadeColor: 'rgba(12, 16, 40, 0.26)',
    keyDir: [0, -1],
    depthTint: 'rgb(176, 192, 228)',
    depthStrength: 0.18,
  },
  passage: {
    shadowColor: '#141e1c',
    shadowAlpha: 0.68,
    contactAlpha: 0.84,
    shadowShear: 0.28,
    shadowSquash: 0.30,
    outlineFloor: 'rgb(16, 24, 22)',
    ambientTop: 'rgb(228, 244, 236)',
    ambientBot: 'rgb(192, 208, 200)',
    keyColor: 'rgba(182, 236, 214, 0.24)',
    warmColor: 'rgba(255, 184, 102, 0.22)',
    shadeColor: 'rgba(12, 22, 20, 0.22)',
    keyDir: [0.35, -0.94],
    depthTint: 'rgb(172, 204, 194)',
    depthStrength: 0.17,
  },
  sentinel_ruins: {
    shadowColor: '#16201c',
    shadowAlpha: 0.68,
    contactAlpha: 0.85,
    shadowShear: 0.22,
    shadowSquash: 0.30,
    outlineFloor: 'rgb(18, 26, 22)',
    ambientTop: 'rgb(240, 248, 232)',
    ambientBot: 'rgb(198, 214, 204)',
    keyColor: 'rgba(202, 238, 174, 0.24)',
    warmColor: 'rgba(255, 178, 92, 0.22)',
    shadeColor: 'rgba(14, 22, 20, 0.20)',
    keyDir: [0.12, -0.98],
    depthTint: 'rgb(178, 206, 194)',
    depthStrength: 0.16,
  },
};
const isActive = (unit, status, battle) => (unit.status[status] ?? 0) > battle.combatTime;
const clamp = (n, min, max) => Math.max(min, Math.min(n, max));

let _sharedGpuHero = null;
let _sharedGpuHeroFailed = false;
let _sharedGpuMob = null;
let _sharedGpuMobFailed = false;

const _cssRgba01Cache = new Map();
function parseCssRgba01(str) {
  if (!str) return [0, 0, 0, 0];
  const cached = _cssRgba01Cache.get(str);
  if (cached) return cached;
  let res = [0, 0, 0, 1];
  if (str.startsWith('#')) {
    const hex = str.slice(1);
    if (hex.length === 3) {
      res = [
        parseInt(hex[0] + hex[0], 16) / 255,
        parseInt(hex[1] + hex[1], 16) / 255,
        parseInt(hex[2] + hex[2], 16) / 255,
        1,
      ];
    } else if (hex.length >= 6) {
      res = [
        parseInt(hex.slice(0, 2), 16) / 255,
        parseInt(hex.slice(2, 4), 16) / 255,
        parseInt(hex.slice(4, 6), 16) / 255,
        hex.length === 8 ? parseInt(hex.slice(6, 8), 16) / 255 : 1,
      ];
    }
  } else {
    const m = str.match(/rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+))?\s*\)/i);
    if (m) {
      res = [Number(m[1]) / 255, Number(m[2]) / 255, Number(m[3]) / 255, m[4] !== undefined ? Number(m[4]) : 1];
    }
  }
  _cssRgba01Cache.set(str, res);
  return res;
}

export class Renderer {
  constructor(canvas, assets, { bgCanvas = null, shadowCanvas = null, vfxBackCanvas = null, heroCanvas = null, vfxFrontCanvas = null, frameCanvas = null, fgCanvas = null, webglBackCanvas = null, webglFrontCanvas = null, webglMobsCanvas = null, webglHeroesCanvas = null, webglStageFxCanvas = null, onSound = null, onGoldCollect = null } = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.ctx.imageSmoothingEnabled = false;
    this.assets = assets;
    this.bgCanvas = bgCanvas;
    this.shadowCanvas = shadowCanvas;
    this.sctx = shadowCanvas?.getContext('2d') ?? null;
    this.vfxBackCanvas = vfxBackCanvas;
    this.vfxBackCtx = vfxBackCanvas?.getContext('2d') ?? null;
    if (this.vfxBackCtx) this.vfxBackCtx.imageSmoothingEnabled = false;
    this.heroCanvas = heroCanvas;
    this.heroCtx = heroCanvas?.getContext('2d') ?? null;
    if (this.heroCtx) this.heroCtx.imageSmoothingEnabled = false;
    this.vfxFrontCanvas = vfxFrontCanvas;
    this.vfxFrontCtx = vfxFrontCanvas?.getContext('2d') ?? null;
    if (this.vfxFrontCtx) this.vfxFrontCtx.imageSmoothingEnabled = false;
    this.frameCanvas = frameCanvas;
    this.fgCanvas = fgCanvas;
    this.webglMobsCanvas = webglMobsCanvas;
    this.webglHeroesCanvas = webglHeroesCanvas;
    this.webglStageFxCanvas = webglStageFxCanvas;
    this.footCache = new Map();
    this.epxCache = new WeakMap();
    this.rigPoseCache = new WeakMap();
    const isStage = Boolean(bgCanvas || shadowCanvas || frameCanvas || fgCanvas);
    const isHiResPreview = !isStage && (
      (canvas.width === 960 && canvas.height === 540) ||
      (canvas.width === 1440 && canvas.height === 810) ||
      (canvas.width === 1920 && canvas.height === 1080)
    );
    this.arenaScale = isStage ? 2 : (isHiResPreview ? Math.round(canvas.width / 480) : 1);
    this.wide = true;
    this.viewW = (isStage || isHiResPreview) ? 480 : canvas.width;
    this.viewH = (isStage || isHiResPreview) ? 270 : canvas.height;
    if (isStage) {
      this.canvas.width = 480 * this.arenaScale;
      this.canvas.height = 270 * this.arenaScale;
    }
    this.ctx.imageSmoothingEnabled = false;
    this.hd2dEnabled = Boolean(bgCanvas && (assets.stages?.woodlands?.ground || assets.stages?.citadel_bridge?.ground));
    this.hd2d = this.hd2dEnabled ? new Hd2dStage(bgCanvas, fgCanvas, assets.stages, frameCanvas, assets.stageFx, webglStageFxCanvas) : null;
    this.hd2d?.setLayout();
    this.reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
    this.lootCallbacks = {
      onSound,
      onGoldCollect,
    };
    this.lootSystem = createLootSystem({ floorY: 218, targetX: 158, targetY: 10 });
    this._lastLootMs = null;
    this.webglVfx = (webglBackCanvas || webglFrontCanvas)
      ? createWebglVfxLayer({
        backCanvas: webglBackCanvas,
        frontCanvas: webglFrontCanvas,
        noiseImg: assets.webglTextures?.['webgl-noise-rgba'] ?? null,
        circleImg: assets.webglTextures?.['webgl-magic-circle'] ?? null,
      })
      : null;
    this.reset();
  }

  setLayout() {
    this.wide = true;
    this.viewW = 480;
    this.viewH = 270;
    const bw = 480 * this.arenaScale;
    const bh = 270 * this.arenaScale;
    if (this.canvas.width !== bw || this.canvas.height !== bh) {
      this.canvas.width = bw;
      this.canvas.height = bh;
      this.ctx.imageSmoothingEnabled = false;
    }
    if (this.shadowCanvas && (this.shadowCanvas.width !== 320 || this.shadowCanvas.height !== 180)) {
      this.shadowCanvas.width = 320;
      this.shadowCanvas.height = 180;
    }
    this.hd2d?.setLayout();
    return true;
  }

  unitPos(unit, battle) {
    if (unit.commands) {
      const index = battle?.heroes ? battle.heroes.indexOf(unit) : -1;
      if (index >= 0 && index < WIDE_HERO_SLOTS.length) return WIDE_HERO_SLOTS[index];
      return WIDE_HERO_POS[unit.id] ?? [316 + (Math.max(0, index) % 2) * 52, 176 + Math.floor(Math.max(0, index) / 2) * 48];
    }
    return [unit.wideX, unit.wideY];
  }

  unitHeight(unit) {
    if (unit.commands && this.assets.heroRig?.manifest) {
      return this.assets.heroRig.manifest.heroHeights?.[unit.id] ?? 50;
    }
    if (unit.commands && this.assets.doll?.manifest && unit.loadout) return 36;
    const mob = !unit.commands ? this.assets.mobs?.manifest?.[unit.sprite] : null;
    return mob?.size?.[1] ?? this.assets.sprites[unit.sprite]?.height ?? 0;
  }

  usesHd2d(battle) {
    return this.hd2dEnabled && battle.stage !== 'classic';
  }

  getGpuHeroRenderer() {
    if (!this.webglHeroesCanvas) return null;
    if (typeof window !== 'undefined' && window.__CK_FORCE_CPU__ === true) return null;
    if (this._gpuHeroFailed) return null;
    if (!this._gpuHero) {
      try {
        this._gpuHero = createGpuHeroRenderer(this.webglHeroesCanvas);
      } catch (err) {
        this._gpuHeroFailed = true;
        return null;
      }
    }
    return this._gpuHero;
  }

  getGpuMobRenderer() {
    if (!this.webglMobsCanvas) return null;
    if (typeof window !== 'undefined' && window.__CK_FORCE_CPU__ === true) return null;
    if (this._gpuMobFailed) return null;
    if (!this._gpuMob) {
      try {
        this._gpuMob = createGpuMobRenderer(this.webglMobsCanvas);
      } catch (err) {
        this._gpuMobFailed = true;
        return null;
      }
    }
    return this._gpuMob;
  }

  destroy() {
    this._gpuHero?.destroy();
    this._gpuHero = null;
    this._gpuMob?.destroy();
    this._gpuMob = null;
  }

  setHd2d(enabled) {
    this.hd2dEnabled = Boolean(enabled && this.hd2d);
    if (this.bgCanvas) this.bgCanvas.hidden = !this.hd2dEnabled;
    if (this.shadowCanvas) this.shadowCanvas.hidden = !this.hd2dEnabled;
    if (this.frameCanvas) this.frameCanvas.hidden = !this.hd2dEnabled;
    if (this.fgCanvas) this.fgCanvas.hidden = !this.hd2dEnabled;
    return this.hd2dEnabled;
  }

  reset() {
    this.effects = [];
    this.sovereignCasts = [];
    this.pilferCasts = [];
    this.stealBanners = [];
    this.projectiles = [];
    this.chainArcs = [];
    this.popups = [];
    this.bounds = new Map();
    this.spriteTops = new WeakMap();
    this.shake = { since: -10, strength: 0, dirX: -1, dirY: 0, heavy: false };
    this.cam = {
      zoom: 1, panX: 0, panY: 0,
      zoomKick: 0,
      shakeSince: -10, shakeStrength: 0, shakeDirX: -1, shakeDirY: 0, shakeDur: 0.26,
      focus: null,
      impactFlash: null,
      lastMs: null,
    };
    this.frameCam = { zoom: 1, panX: 0, panY: 0 };
    this.targetAnim = { id: null, x: 0, y: 0, topY: 0, ringRx: 18, lastMs: null, switchAt: -10 };
    this.bgDim = 0;
    this._lastDimNow = null;
    this.allFrameLights = [];
    this._dynLightOut = {
      shadowShear: 0.46,
      shadowSquash: 0.28,
      shadowAlpha: 0.28,
      shadowRgb: [8, 12, 24],
      rimDirX: -0.7,
      rimDirY: -0.7,
      rimR: 255,
      rimG: 240,
      rimB: 178,
      rimAlpha: 0.26,
      rimPx: 1,
      spellPower: 0,
    };
    this.webglVfx?.clear();
  }

  setLootCallbacks({ onSound, onGoldCollect } = {}) {
    if (onSound !== undefined) this.lootCallbacks.onSound = onSound;
    if (onGoldCollect !== undefined) this.lootCallbacks.onGoldCollect = onGoldCollect;
  }

  setLootTarget(x, y) {
    this.lootSystem?.setDefaults({ targetX: x, targetY: y });
  }

  clearLoot() {
    this.lootSystem?.clear();
    this._lastLootMs = null;
  }

  addLoot(event, battle = null) {
    if (!this.lootSystem || !event) return;
    const hd = battle ? this.usesHd2d(battle) : this.hd2dEnabled;
    let [ex, ey] = event.enemy ? this.unitPos(event.enemy, battle) : [event.x ?? 120, event.y ?? 200];
    if (!Number.isFinite(ex)) ex = event.x ?? 120;
    if (!Number.isFinite(ey)) ey = event.y ?? 200;
    const shift = hd && this.hd2d ? this.hd2d.spriteShift(ey) : 0;
    const sx = ex + shift;
    const floorY = clamp(ey + 2, 175, 240);

    const onSound = (kind, arg) => {
      if (kind === 'coin_collect') this.lootCallbacks.onSound?.('coin');
      else if (kind === 'open' && arg) this.lootCallbacks.onSound?.(`loot-${arg}`);
    };
    const onShake = (strength, dur = 0.18) => {
      if (!battle) return;
      this.triggerCameraImpact({
        strength: clamp((strength ?? 2) * 0.35, 0.5, 2.2),
        dirX: 0,
        dirY: 1,
        heavy: (strength ?? 0) >= 3,
      }, battle);
    };
    const onGoldCollect = (val) => {
      this.lootCallbacks.onGoldCollect?.(val);
    };

    const totalGold = Math.max(0, Math.round(event.gold || 0));
    const list = Array.isArray(event.containers) ? event.containers : [];
    const directGold = list.length ? Math.round(totalGold * 0.4) : totalGold;
    const chestPool = Math.max(0, totalGold - directGold);

    if (directGold > 0) {
      this.lootSystem.spawnGold(sx, ey - 14, directGold, {
        floorY,
        onSound,
        onGoldCollect,
      });
    }

    if (list.length) {
      let rem = chestPool;
      const batch = list.map((c, idx) => {
        const share = idx === list.length - 1
          ? rem
          : Math.floor(chestPool / list.length);
        rem -= share;
        return {
          tier: c.tier,
          label: c.label,
          items: c.itemIcon ? [{ kind: c.itemIcon, label: c.label }] : [],
          gold: share,
        };
      });
      this.lootSystem.spawnBatch(sx, ey - 10, batch, {
        floorY,
        delay: 0.06,
        onSound,
        onShake,
        onGoldCollect,
      });
    }
  }

  updateTargetAnim(battle, hd) {
    const ta = this.targetAnim ??= { id: null, x: 0, y: 0, topY: 0, ringRx: 18, lastMs: null, switchAt: -10 };
    if (!['battle', 'wave'].includes(battle.mode) || this.frameCurtainAlpha > 0.35) {
      ta.id = null;
      return;
    }
    const targeted = battle.enemies?.find((e) => e.id === battle.targetId && e.hp > 0);
    if (!targeted) {
      ta.id = null;
      return;
    }
    const [tx, ty] = this.unitPos(targeted, battle);
    const depthShift = hd && this.hd2d ? this.hd2d.spriteShift(ty) : 0;
    const goalX = tx + depthShift;
    const goalY = ty;
    const goalTopY = ty - this.unitHeight(targeted);
    const mobW = this.assets.mobs?.manifest?.[targeted.sprite]?.size?.[0] ?? this.assets.sprites?.[targeted.sprite]?.width ?? 34;
    const goalRingRx = targeted.boss ? 26 : clamp(Math.round(mobW * 0.44), 12, 22);
    const nowSec = performance.now() * 0.001;
    const dt = ta.lastMs === null ? 0.008 : clamp(nowSec - ta.lastMs, 0.001, 0.05);
    ta.lastMs = nowSec;
    if (!ta.id || this.reduceMotion.matches) {
      ta.x = goalX;
      ta.y = goalY;
      ta.topY = goalTopY;
      ta.ringRx = goalRingRx;
    } else {
      const alpha = 1 - Math.exp(-dt * 20);
      ta.x += (goalX - ta.x) * alpha;
      ta.y += (goalY - ta.y) * alpha;
      ta.topY += (goalTopY - ta.topY) * alpha;
      ta.ringRx += (goalRingRx - ta.ringRx) * alpha;
    }
    if (ta.id !== targeted.id) {
      ta.id = targeted.id;
      ta.switchAt = nowSec;
    }
  }

  paintTargetGroundRing(battle) {
    const ta = this.targetAnim;
    if (!ta?.id || !['battle', 'wave'].includes(battle.mode) || this.frameCurtainAlpha > 0.35) return;
    const { ctx } = this;
    const nowSec = performance.now() * 0.001;
    const motion = !this.reduceMotion.matches;
    const switchAge = nowSec - ta.switchAt;
    const lockPop = motion && switchAge >= 0 && switchAge < 0.24 ? Math.sin((switchAge / 0.24) * Math.PI) * 2.5 : 0;
    const pulse = motion ? 0.72 + 0.28 * Math.sin(nowSec * 5.2) : 0.85;
    const cx = Math.round(ta.x);
    const cy = Math.round(ta.y + 1);
    const rx = Math.round(ta.ringRx + lockPop);
    const ry = Math.max(4, Math.round(rx * 0.32));

    ctx.save();
    ctx.imageSmoothingEnabled = false;
    // Pixel-stepped hollow ground ellipse (dark ink shadow + glowing brass/coral ring)
    for (let dy = -ry; dy <= ry; dy++) {
      const t = dy / (ry + 0.35);
      const span = Math.round(rx * Math.sqrt(Math.max(0, 1 - t * t)));
      const nextT = (Math.abs(dy) + 1) / (ry + 0.35);
      const innerSpan = Math.abs(dy) >= ry - 1 ? 0 : Math.round((rx - 2) * Math.sqrt(Math.max(0, 1 - nextT * nextT)));
      const segW = Math.max(1, span - innerSpan);
      ctx.fillStyle = `rgba(12, 8, 20, ${(0.42 * pulse).toFixed(3)})`;
      ctx.fillRect(cx - span - 1, cy + dy + 1, segW + 1, 1);
      ctx.fillRect(cx + innerSpan, cy + dy + 1, segW + 1, 1);
      ctx.fillStyle = dy > 0
        ? `rgba(246, 214, 113, ${(0.70 * pulse).toFixed(3)})`
        : `rgba(255, 134, 114, ${(0.56 * pulse).toFixed(3)})`;
      ctx.fillRect(cx - span, cy + dy, segW, 1);
      ctx.fillRect(cx + innerSpan, cy + dy, segW, 1);
    }
    // 4 crisp corner target brackets around feet
    const bx = rx + 2;
    const by = ry + 1;
    const bLen = 4;
    const drawBracket = (sx, sy) => {
      const ox = cx + sx * bx;
      const oy = cy + sy * by;
      ctx.fillStyle = 'rgba(12, 8, 20, 0.72)';
      ctx.fillRect(sx < 0 ? ox - 1 : ox - bLen, oy - (sy < 0 ? 1 : 0), bLen + 1, 2);
      ctx.fillStyle = `rgba(255, 240, 184, ${(0.92 * pulse).toFixed(3)})`;
      ctx.fillRect(sx < 0 ? ox : ox - bLen + 1, oy, bLen, 1);
      ctx.fillRect(ox, sy < 0 ? oy : oy - 2, 1, 3);
    };
    drawBracket(-1, -1);
    drawBracket(1, -1);
    drawBracket(-1, 1);
    drawBracket(1, 1);
    ctx.restore();
  }

  paintTargetChevron(battle) {
    const ta = this.targetAnim;
    if (!ta?.id || !['battle', 'wave'].includes(battle.mode) || this.frameCurtainAlpha > 0.35) return;
    const outCtx = this.vfxFrontCtx ?? this.ctx;
    const nowSec = performance.now() * 0.001;
    const motion = !this.reduceMotion.matches;
    const bob = motion ? Math.sin(nowSec * 6.0) * 1.4 : 0;
    const switchAge = nowSec - ta.switchAt;
    const pop = motion && switchAge >= 0 && switchAge < 0.20 ? Math.sin((switchAge / 0.20) * Math.PI) * -2.2 : 0;
    const x = Math.round(ta.x);
    const topY = Math.round(clamp(ta.topY - 8 + bob + pop, 8, this.viewH - 16));
    const ptrRect = (rx, ry, rw, rh, col) => {
      outCtx.fillStyle = col;
      outCtx.fillRect(Math.round(rx), Math.round(ry), rw, rh);
    };
    outCtx.save();
    outCtx.imageSmoothingEnabled = false;
    ptrRect(x - 4, topY - 1, 9, 2, '#0c0814');
    ptrRect(x - 3, topY + 1, 7, 1, '#0c0814');
    ptrRect(x - 2, topY + 2, 5, 1, '#0c0814');
    ptrRect(x - 1, topY + 3, 3, 1, '#0c0814');
    ptrRect(x, topY + 4, 1, 1, '#0c0814');
    ptrRect(x - 3, topY, 7, 1, '#fff3bf');
    ptrRect(x - 2, topY + 1, 5, 1, '#f6c958');
    ptrRect(x - 1, topY + 2, 3, 1, '#ff7866');
    ptrRect(x, topY + 3, 1, 1, '#ff6e66');
    outCtx.restore();
  }

  worldToScreen(wx, wy) {
    const cam = this.frameCam;
    if (!cam || (cam.zoom === 1 && cam.panX === 0 && cam.panY === 0)) return [wx, wy];
    return [
      (wx - 240 - cam.panX) * cam.zoom + 240,
      (wy - 135 - cam.panY) * cam.zoom + 135,
    ];
  }

  triggerCameraImpact(event, battle) {
    if (this.reduceMotion.matches) return;
    const nowSec = performance.now() * 0.001;
    const strength = event.strength ?? (event.ko ? 3.4 : event.crit ? 2.6 : event.weakness ? 2.0 : 1.4);
    const dirX = event.dirX ?? -1;
    const dirY = event.dirY ?? (event.heavy ? 0.35 : 0.15);
    const dur = event.ko ? 0.34 : event.heavy || event.crit ? 0.28 : 0.20;
    this.cam.shakeSince = nowSec;
    this.cam.shakeStrength = Math.max(this.cam.shakeStrength * 0.45, strength);
    this.cam.shakeDirX = dirX;
    this.cam.shakeDirY = dirY;
    this.cam.shakeDur = dur;

    // Snappy micro zoom-kick on heavy hits, crits, weaknesses, and KOs
    const kick = event.ko ? 0.026 : event.crit ? 0.020 : event.heavy ? 0.016 : event.weakness ? 0.014 : 0.007;
    this.cam.zoomKick = Math.min(0.032, Math.max(this.cam.zoomKick, kick));

    // Focus tracking onto the hit target + crisp radial impact glint
    if (event.target && battle) {
      const [tx, ty] = this.unitPos(event.target, battle);
      const sx = this.hd2d ? tx + this.hd2d.spriteShift(ty) : tx;
      this.cam.focus = {
        x: sx,
        y: ty - (event.target.boss ? 36 : 18),
        zoom: event.ko ? 1.060 : event.crit || event.heavy ? 1.050 : 1.036,
        until: nowSec + (event.ko ? 0.72 : event.heavy ? 0.56 : 0.42),
      };
      if (event.crit || event.weakness || event.ko || event.heavy) {
        this.cam.impactFlash = {
          x: sx,
          y: ty - (event.target.boss ? 40 : 20),
          radius: event.ko ? 62 : event.crit ? 48 : 38,
          rgb: event.ko ? [255, 196, 120] : event.crit ? [255, 224, 122] : event.weakness ? [126, 220, 255] : [255, 186, 118],
          since: nowSec,
          dur: event.ko ? 0.32 : 0.18,
          peak: event.ko ? 0.55 : event.crit ? 0.46 : 0.34,
        };
      }
    }
  }

  updateCamera(battle, mood) {
    const cam = this.cam;
    const nowMs = performance.now();
    const nowSec = nowMs * 0.001;
    const dt = cam.lastMs === null ? 0.008 : clamp((nowMs - cam.lastMs) * 0.001, 0.001, 0.05);
    cam.lastMs = nowMs;

    if (this.reduceMotion.matches || !['battle', 'wave', 'victory'].includes(battle.mode)) {
      cam.zoom = 1;
      cam.panX = 0;
      cam.panY = 0;
      cam.zoomKick = 0;
      cam.impactFlash = null;
      this.frameCam = { zoom: 1, panX: 0, panY: 0 };
      return this.frameCam;
    }

    // Keep pixel-native 1.000x zoom ALWAYS on 480x270 pixel art (fractional ctx.scale tears sprites & damage numbers!)
    // Use crisp integer-snapped impact shake + subtle tracking pan only!
    cam.zoom = 1;
    cam.zoomKick = 0;

    let targetPanX = 0;
    let targetPanY = 0;
    let rate = 5.5;

    if (mood && mood.strength > 0.08) {
      targetPanX = (mood.side === 'ally' ? 5 : -7) * mood.strength;
      targetPanY = -1 * mood.strength;
      rate = 4.2;
    } else if (cam.focus && nowSec < cam.focus.until) {
      targetPanX = clamp((cam.focus.x - 240) * 0.05, -7, 5);
      targetPanY = clamp((cam.focus.y - 148) * 0.025, -3, 3);
      rate = 9.5;
    }

    const alpha = 1 - Math.exp(-dt * rate);
    cam.panX += (targetPanX - cam.panX) * alpha;
    cam.panY += (targetPanY - cam.panY) * alpha;

    // Directional damped world impact shake (120fps smooth, integer-snapped so zero pixel distortion!)
    let shakeX = 0;
    let shakeY = 0;
    const shakeAge = nowSec - cam.shakeSince;
    if (shakeAge >= 0 && shakeAge < cam.shakeDur && cam.shakeStrength > 0.01) {
      const u = shakeAge / cam.shakeDur;
      const env = (1 - u) * (1 - u);
      const shove = Math.exp(-shakeAge * 26) * cam.shakeStrength * 1.45;
      const vib = Math.sin(shakeAge * 88) * env * cam.shakeStrength * 0.85;
      const vibY = Math.cos(shakeAge * 72 + 0.8) * env * cam.shakeStrength * 0.62;
      shakeX = cam.shakeDirX * shove + vib;
      shakeY = cam.shakeDirY * shove * 0.55 + vibY;
    }

    const zoom = 1;
    const panX = clamp(cam.panX + shakeX, -10, 10);
    const panY = clamp(cam.panY + shakeY, -6, 6);

    this.frameCam = { zoom, panX, panY };
    return this.frameCam;
  }

  effectSheets(name) {
    if (AOE_SPELLS.has(name)) {
      const back = name + '-back';
      const front = name + '-front';
      if (this.assets.effects[back] && this.assets.effects[front]) return [back, front];
      this.assets.ensureEffect?.(back);
      this.assets.ensureEffect?.(front);
    }
    return [name];
  }

  effectDuration(action) {
    if (!action) return 0;
    const durOf = (name) => {
      if (isWebglVfx(name)) return getWebglVfxDuration(name) * GAME_TIME_SCALE;
      const sheet = name ? this.assets.effects?.[name] : null;
      if (name && !sheet) this.assets.ensureEffect?.(name);
      return sheet ? sheet.duration / (1000 * (ACCELERATION[name] ?? 1)) : 0;
    };
    const main = Math.max(...this.effectSheets(action.effect).map(durOf));
    const extra = action.extra ? .17 + durOf(action.extra) : 0;
    const clipDur = action.clip && HERO_CLIP_DURATIONS[action.clip] ? HERO_CLIP_DURATIONS[action.clip] * GAME_TIME_SCALE : 0;
    const delay = action.effectDelay ?? action.delay ?? 0;
    const base = Math.max(main, extra, clipDur);
    return base > 0 ? base + delay : 0;
  }

  updateBgDim(battle, mood) {
    const pilferActive = this.pilferCasts?.some((c) => {
      const s = (battle.now - c.start) / GAME_TIME_SCALE;
      return s >= 0 && s <= 3.20;
    });
    const active = ['battle', 'wave'].includes(battle.mode) &&
      Boolean(battle.cutIn || (battle.spellFreeze && battle.now < battle.spellFreeze.until));
    const target = active ? (mood ? .54 : (pilferActive ? 0 : 1)) : 0;
    const now = battle.now ?? 0;
    if (this.reduceMotion.matches || this._lastDimNow === null || now < this._lastDimNow) {
      this.bgDim = target;
    } else {
      const dt = Math.min(.25, now - this._lastDimNow);
      if (dt > 0) {
        const rate = target > this.bgDim ? 10 : 6;
        const alpha = 1 - Math.exp(-dt * rate);
        this.bgDim += (target - this.bgDim) * alpha;
        if (Math.abs(target - this.bgDim) < .004) this.bgDim = target;
      }
    }
    this._lastDimNow = now;
    return this.bgDim;
  }

  handle(event, now, battle = null) {
    if (event.type === 'round') {
      this.reset();
      this.lootSystem?.fastCollect();
    }
    if (event.type === 'loot') {
      this.addLoot(event, battle);
      return;
    }
    if (event.type === 'popup') {
      if (event.total) return;
      const start = now + (event.delay ?? 0);
      const overlap = this.popups.filter((p) => p.target === event.target && Math.abs(p.start - start) < 0.7).length;
      const offsetY = (event.offset ?? 0) + (event.offset ? 0 : overlap * 16);
      const offsetX = event.offset ? Math.round((overlap % 2 ? -1 : 1) * 14) : (overlap ? (overlap % 2 ? 13 : -13) : 0);
      this.popups.push({ ...event, start, offsetX, offsetY });
    }
    if (event.type === 'shake') {
      this.shake = { since: now, strength: event.strength };
      this.triggerCameraImpact(event, battle);
    }
    if (event.type === 'impact') {
      this.triggerCameraImpact(event, battle);
      return;
    }
    if (event.type === 'projectile') {
      if (!this.projectiles) this.projectiles = [];
      this.projectiles.push({
        kind: event.kind ?? 'bow-arrow',
        actor: event.actor,
        target: event.target,
        startAt: now + (event.launchDelay ?? 0),
        duration: Math.max(0.04, event.duration ?? 0.09),
        ox: event.ox,
        oy: event.oy,
        arcLift: event.arcLift,
      });
      return;
    }
    if (event.type === 'chainArc') {
      if (!this.chainArcs) this.chainArcs = [];
      this.chainArcs.push({
        fromUnit: event.fromUnit,
        fromOx: event.fromOx ?? 0,
        fromOy: event.fromOy ?? -22,
        toUnit: event.toUnit,
        toOx: event.toOx ?? 0,
        toOy: event.toOy ?? -22,
        startAt: now,
        duration: Math.max(0.05, event.dur ?? 0.13),
        heavy: Boolean(event.heavy),
        selfArc: Boolean(event.selfArc),
        seed: event.seed ?? 1337,
      });
      return;
    }
    if (event.type === 'steal') {
      this.stealBanners.push({
        label: event.label || 'Stole Item x1',
        start: now + 0.08 * GAME_TIME_SCALE,
      });
      if (battle?.banner) battle.banner.until = now;
      return;
    }
    if (event.type === 'hitEffect') {
      const [tx, ty] = this.unitPos(event.target, battle);
      const midY = event.target.boss ? 42 : event.target.commands ? 20 : 24;
      if (isWebglVfx(event.effect)) {
        const hd = battle ? this.usesHd2d(battle) : this.hd2dEnabled;
        const shift = hd && this.hd2d ? this.hd2d.spriteShift(ty) : 0;
        const x = tx + shift + (event.ox ?? 0);
        const y = ty - midY + (event.oy ?? 0);
        this.effects.push({
          name: event.effect,
          baseName: event.effect,
          webglVfx: true,
          seed: (this._fxSeed = (this._fxSeed ?? 0) + 1),
          x,
          y,
          anchors: [{ x, y, midY: 0, boss: Boolean(event.target.boss) }],
          flip: Boolean(event.flip),
          start: now,
          palette: event.palette,
          color: event.color,
          tintStrength: event.tintStrength ?? 0,
          hueShift: event.hueShift ?? 0,
        });
        return;
      }
      this.effects.push({
        name: event.effect,
        seed: (this._fxSeed = (this._fxSeed ?? 0) + 1),
        x: tx + (event.ox ?? 0),
        y: ty - midY + (event.oy ?? 0),
        flip: Boolean(event.flip),
        start: now,
        palette: event.palette,
        color: event.color,
        tintStrength: event.tintStrength ?? 0,
        hueShift: event.hueShift ?? 0,
      });
      return;
    }
    if (event.type !== 'effect') return;

    const { actor, targets, effect, extra, group, delay = 0, color, tintStrength = 0, hueShift = 0 } = event;
    const fxTint = { color, tintStrength, hueShift };
    if (effect === 'pilfer-fx') {
      const target = targets?.[0] ?? battle?.enemies?.[0];
      const [ax, ay] = actor ? this.unitPos(actor, battle) : [360, 206];
      const [tx, ty] = target ? this.unitPos(target, battle) : [120, 206];
      const targetTopY = target ? (this.spriteTops.get(target) ?? (ty - this.unitHeight(target))) : (ty - 66);
      this.pilferCasts.push({
        start: now + delay,
        actor,
        target,
        ax, ay, tx, ty,
        enemyH: Math.max(40, ty - targetTopY),
        seed: (this._fxSeed = (this._fxSeed ?? 0) + 1),
      });
      return;
    }
    if (isWebglVfx(effect)) {
      const hd = battle ? this.usesHd2d(battle) : this.hd2dEnabled;
      const isUnitMid = effect === 'lotus-reckoning';
      const [ax, ay] = actor ? this.unitPos(actor, battle) : AOE_ANCHORS.ally;
      const actorShift = actor && hd && this.hd2d ? this.hd2d.spriteShift(ay) : 0;
      const pts = (targets?.length ? targets : battle?.enemies ?? []).map((t) => {
        const [tx, ty] = this.unitPos(t, battle);
        const shift = hd && this.hd2d ? this.hd2d.spriteShift(ty) : 0;
        const unitMidY = Math.max(22, Math.round(this.unitHeight(t) * 0.48));
        return {
          x: tx + shift,
          y: ty,
          midY: isUnitMid ? unitMidY : (t.boss ? 40 : (t.commands ? 20 : 24)),
          boss: Boolean(t.boss),
        };
      });
      const fallback = AOE_ANCHORS.enemy;
      const anchors = pts.length ? pts : [{ x: fallback[0], y: fallback[1], midY: 24, boss: false }];
      const enemyOffensive = Boolean(actor && !actor.commands && targets?.[0]?.commands);
      this.effects.push({
        name: effect,
        baseName: effect,
        webglVfx: true,
        seed: (this._fxSeed = (this._fxSeed ?? 0) + 1),
        x: anchors.reduce((s, p) => s + p.x, 0) / anchors.length,
        y: anchors.reduce((s, p) => s + p.y, 0) / anchors.length,
        anchors,
        caster: { x: ax + actorShift, y: ay },
        flip: Boolean(event.flip ?? enemyOffensive),
        ox: event.ox ?? 0,
        oy: event.oy ?? 0,
        scale: event.scale ?? 1,
        palette: event.palette,
        group: Boolean(group),
        start: now + delay,
        waveTimes: event.waveTimes,
        primary: true,
        ...fxTint,
      });
      return;
    }
    if (AOE_SPELLS.has(effect)) {
      const mood = AOE_MOOD[effect];
      const unitAnchored = !group && targets.length === 1;
      const enemyOffensive = Boolean(actor && !actor.commands && mood.side === 'enemy');
      const anchorSide = enemyOffensive ? 'ally' : mood.side;
      const [bx, by] = unitAnchored ? this.unitPos(targets[0], battle) : AOE_ANCHORS[anchorSide];
      const x = bx + (event.ox ?? 0);
      const y = by + (event.oy ?? 0);
      const sheets = this.assets.effects;
      const [first, front] = this.effectSheets(effect);
      const primary = front && sheets[front].duration >= sheets[first].duration ? front : first;
      const seed = (this._fxSeed = (this._fxSeed ?? 0) + 1);
      const pushLayer = (name, layer) => this.effects.push({
        name, baseName: effect, layer, seed, x, y, flip: event.flip ?? enemyOffensive, start: now + delay,
        scale: event.scale ?? 1, palette: event.palette, dur: event.dur, fadeOut: event.fadeOut,
        waveTimes: event.waveTimes, mood, unitAnchored, primary: name === primary, ...fxTint,
      });
      if (front) {
        pushLayer(first, 'back');
        pushLayer(front, 'front');
      } else if (sheets[first]) {
        pushLayer(first, 'front');
      }
      if (effect === 'sovereign-blade-strike') {
        this.sovereignCasts.push({ start: now, target: targets[0], x, y });
      }
      return;
    }

    const push = (name, x, y, d = 0, flip = false, waveTimes) =>
      this.effects.push({
        name, x, y, flip, start: now + d, waveTimes,
        scale: event.scale ?? 1, palette: event.palette, dur: event.dur, fadeOut: event.fadeOut,
        ...fxTint,
      });
    if (effect === 'sovereign-blade-charge') {
      const [ax, ay] = this.unitPos(actor, battle);
      this.effects.push({
        name: effect,
        layer: 'back',
        trackActor: actor,
        x: ax,
        y: ay,
        flip: false,
        unitAnchored: true,
        start: now + delay,
        waveTimes: event.waveTimes,
        ...fxTint,
      });
      return;
    }
    if (effect === 'comet-shower-cast') {
      const [ax, ay] = this.unitPos(actor, battle);
      this.effects.push({
        name: effect,
        x: ax - 16,
        y: ay - 2,
        flip: false,
        unitAnchored: true,
        start: now + delay,
        waveTimes: event.waveTimes,
        ...fxTint,
      });
      return;
    }
    if (effect === 'windbreaker-charge') {
      const [ax, ay] = this.unitPos(actor, battle);
      this.effects.push({
        name: effect,
        x: ax - 19,
        y: ay - 25,
        flip: false,
        unitAnchored: true,
        start: now + delay,
        waveTimes: event.waveTimes,
        ...fxTint,
      });
      return;
    }
    if (group) {
      if (effect === 'earthsplitter') {
        // Full right half-screen sweep: 320px wide from Moss Golem's buried sword slam (x~176) to far right edge (x~496)
        push(effect, 336, 202, delay);
      } else {
        const pts = targets.map((t) => this.unitPos(t, battle));
        const x = pts.reduce((sum, pt) => sum + pt[0], 0) / pts.length;
        const y = pts.reduce((sum, pt) => sum + pt[1], 0) / pts.length;
        const yPad = effect === 'meteor' && actor.boss ? 29 : 7;
        push(effect, x + (event.ox ?? 0), y + yPad + (event.oy ?? 0), delay);
      }
    } else {
      const [target] = targets;
      const [ax, ay] = this.unitPos(actor, battle);
      const [tx, ty] = this.unitPos(target, battle);
      if (effect === 'sword-slash' || effect === 'double-slash') {
        const flip = event.flip ?? (ax < tx);
        const targetH = Math.max(36, ty - (this.spriteTops.get(target) ?? (ty - this.unitHeight(target))));
        const midY = Math.round(targetH * 0.46);
        this.effects.push({
          name: effect,
          x: tx + (event.ox ?? 0),
          y: ty - midY + (event.oy ?? 0),
          footY: ty,
          actorX: ax,
          actorY: ay,
          flip,
          start: now + delay,
          waveTimes: event.waveTimes,
          ...fxTint,
        });
        if (extra) push(extra, tx, ty - 13, .17);
        return;
      }
      const slash = effect.endsWith('slash');
      const shift = effect === 'double-slash' ? 57 : 45;
      const directed = slash || effect === 'spear-pierce' || effect === 'knife-slice';
      const flip = event.flip ?? (effect === 'guard-block' ? ax < tx : (directed && ax > tx));
      const groundOrigin = new Set([
        'heal', 'flame-pillar', 'sky-judgment', 'ember-snap', 'spark-jolt', 'frost-shard', 'gale-slice',
        'stone-jab', 'glimmer-ray', 'shadow-needle', 'mend-dew', 'spring-mist',
        'spear-pierce', 'staff-hit', 'blunt-strike', 'knife-slice', 'guard-block',
        'blaze-burst', 'volt-surge', 'glacier-spike', 'tempest-cyclone',
        'quake-pillar', 'radiant-lance', 'umbral-rend', 'verdant-grace', 'tidal-surge',
        'triple-slash-fx',
        'holy-smite-fx',
        'comet-meteor-1', 'comet-meteor-2',
        'spark-jolt-arc', 'thundara-strike', 'thundara-burst', 'tempest-spear', 'storm-cage',
        'overcharge-buff', 'buff-overcharge', 'debuff-shock',
        'after-channel-fade', 'after-scorch-veins', 'after-spark-settle', 'after-tesla-hum',
        'thunder-ring', 'ion-updraft', 'volt-afterglow', 'ground-arcs',
        'eclipse-judgment', 'nightfall-vortex',
        'after-ink-fallout', 'after-void-scorch', 'after-umbral-motes', 'after-abyssal-drift',
        'lux-covenant', 'aegis-ward', 'aegis-bastion-aoe', 'seraph-pinion-volley', 'sanctuary-chalice', 'glimmer-ray-beam',
        'mend-dew-drop', 'spring-mist-veil', 'buff-regen',
        'after-holy-feathers', 'after-consecrated-floor', 'after-sunbeam-veil', 'after-benediction-rise',
        'aero-maelstrom', 'squall-surge', 'skybreak-downdraft', 'haste-tailwind',
        'windbind-snare', 'debuff-slow', 'squall-sweep',
        'after-settling-leaves', 'after-ground-eddies', 'after-wind-chaff',
        'gaia-cleave', 'meteor-crag', 'seismic-fissure', 'monolith-impale', 'bedrock-bastion', 'stone-jab-spike',
        'after-settling-rubble', 'after-cooling-fissures', 'after-dust-plume', 'after-tremor-pebbles', 'after-leyline-motes',
        'tidal-surge', 'maelstrom-vortex', 'abyssal-geyser', 'monsoon-deluge',
        'after-surf-recede', 'after-drip-settle', 'after-caustic-pool', 'after-sea-spray', 'after-tide-eddies',
        'inferno-pillar', 'blazing-ring', 'solar-brazier', 'ember-updraft', 'magma-afterglow', 'ground-licks',
        'meteor-slam', 'flame-vortex', 'fire-wave', 'fire-wave-surge', 'fireball-cast', 'fireball-impact', 'ember-valor-buff', 'buff-valor', 'scorch-brand-hex', 'debuff-burn',
        'glacies-burst', 'glacial-fall', 'cryo-vortex', 'glacier-impale',
        'ice-barrier-buff', 'buff-ice-barrier', 'rime-shatter-cast', 'debuff-frostbite', 'blizzard-sweep-squall',
        'arctic-haze', 'glacier-vent', 'rime-glint', 'hail-barrage',
        'ck-heavy-sunder', 'armor-break-sunder', 'ck-sword-aura', 'ck-steel-afterglow',
        'ck-blunt-crush', 'after-sparks-steel', 'after-sparks-heavy', 'after-sparks-chime',
        'ck-bench-rime-shatter', 'ck-bench-volt-judgment', 'ck-bench-gale-rend',
        'ck-bench-solstice-lance', 'ck-bench-abyssal-rend',
      ]);
      push(effect, tx + (event.ox ?? 0) + (slash ? (flip ? shift : -shift) : 0),
        ty + (event.oy ?? 0) - (groundOrigin.has(effect) ? 0 : 11), delay, flip, event.waveTimes);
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

  pickDollFrame(unit, battle) {
    const { now } = battle;
    const alive = unit.hp > 0;
    if (!alive) return 'ko';
    if (battle.mode === 'victory') return Math.floor(now * 3.4) % 2 === 0 ? 'victory_0' : 'victory_1';
    if (unit.parryUntil > now || (now - (unit.parrySucceededAt ?? -10) >= 0 && now - (unit.parrySucceededAt ?? -10) < .16)) return 'defend';
    const sinceHit = now - unit.hitAt;
    if (sinceHit >= 0 && sinceHit < .24) return isActive(unit, 'guard', battle) ? 'defend' : 'hurt';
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

  pickHeroRigClip(unit, battle) {
    const { now } = battle;
    const realScale = 1 / GAME_TIME_SCALE;
    const alive = unit.hp > 0;
    if (!alive) {
      const koElapsed = unit.koAt != null ? Math.max(0, (now - unit.koAt) * realScale) : 10;
      return { name: 'ko', time: koElapsed, phase: 0 };
    }
    if (battle.mode === 'victory') {
      const vicElapsed = battle.victoryAt != null && battle.victoryAt >= 0
        ? Math.max(0, (now - battle.victoryAt) * realScale)
        : now * realScale;
      return { name: 'victory', time: vicElapsed, phase: ((unit.x * 0.011) % 1 + 1) % 1 };
    }
    const sinceParryWin = now - (unit.parrySucceededAt ?? -10);
    if (unit.parryUntil > now) {
      return { name: 'defend', time: Math.max(0, (now - (unit.parryAt ?? now)) * realScale), phase: 0 };
    }
    if (sinceParryWin >= 0 && sinceParryWin < 0.16) {
      return { name: 'defend', time: sinceParryWin * realScale, phase: 0 };
    }
    const sinceHit = now - unit.hitAt;
    const hurtWindowBattle = HERO_CLIP_DURATIONS.hurt * GAME_TIME_SCALE;
    if (sinceHit >= 0 && sinceHit < hurtWindowBattle) {
      if (isActive(unit, 'guard', battle)) return { name: 'defend', time: sinceHit * realScale, phase: 0 };
      return { name: 'hurt', time: sinceHit * realScale, phase: 0 };
    }
    const sinceAct = now - unit.actAt;
    const actClipName = unit.actClip && HERO_CLIP_DURATIONS[unit.actClip] ? unit.actClip : 'attack';
    const actDurBattle = HERO_CLIP_DURATIONS[actClipName] * GAME_TIME_SCALE;
    if (sinceAct >= 0 && sinceAct < actDurBattle) {
      let clipTime = sinceAct * realScale;
      if (actClipName === 'pilfer' && clipTime > 1.39 && clipTime < 1.44) clipTime = 1.39;
      return { name: actClipName, time: clipTime, phase: 0 };
    }
    if (unit.cast) {
      return { name: 'cast', time: now * realScale, phase: ((unit.x * 0.009) % 1 + 1) % 1 };
    }
    if (isActive(unit, 'guard', battle)) {
      return { name: 'defend', time: now * realScale, phase: 0 };
    }
    if (unit.hp / unit.maxHp <= 0.3) {
      return { name: 'kneel', time: now * realScale, phase: ((unit.x * 0.015) % 1 + 1) % 1 };
    }
    return { name: 'idle', time: now * realScale, phase: ((unit.x * 0.013) % 1 + 1) % 1 };
  }

  sampleHeroSkillLocomotion(unit, battle, ux, uy, realT) {
    if (unit.actClip !== 'triple_slash' && unit.actClip !== 'holy_smite' && unit.actClip !== 'ice_fang' && unit.actClip !== 'pyre_cleave' && unit.actClip !== 'windbreaker' && unit.actClip !== 'sovereign_blade' && unit.actClip !== 'cross_blade_reckoning' && unit.actClip !== 'iaijutsu_gale' && unit.actClip !== 'pilfer') return null;
    const dur = HERO_CLIP_DURATIONS[unit.actClip];
    if (realT < 0 || realT >= dur) return null;
    const target = battle.enemies?.find((e) => e.id === unit.actTargetId) ?? battle.enemies?.[0];
    const [tx, ty] = target ? this.unitPos(target, battle) : [ux - 140, uy];
    const strikeX = tx + (target?.boss ? 72 : 54);
    const strikeY = ty;
    const u = clamp(realT / dur, 0, 1);
    const smooth = (a, b, x) => {
      const k = clamp((x - a) / (b - a), 0, 1);
      return k * k * (3 - 2 * k);
    };
    if (unit.actClip === 'pilfer') {
      const hd = this.usesHd2d(battle);
      const casterX = ux + (hd && this.hd2d ? this.hd2d.spriteShift(uy) : 0);
      const casterY = uy;
      const targetX = tx + (hd && this.hd2d ? this.hd2d.spriteShift(ty) : 0);
      const targetY = ty;
      const enemyTopY = target ? (this.spriteTops.get(target) ?? (ty - this.unitHeight(target))) : (ty - 66);
      const st = samplePilferActorState(realT, casterX, casterY, targetX, targetY, enemyTopY);
      const shiftOut = hd && this.hd2d ? this.hd2d.spriteShift(st.y) : 0;
      return {
        x: st.x - shiftOut,
        y: st.y,
        jumpY: 0,
        hidden: st.hidden,
        shadowFade: st.shadowFade,
        pilferSlice: st.sliceProgress,
        pilferDiveU: st.diveU,
        pilferCast: { casterX, casterY, targetX, targetY, enemyTopY },
        ghost: false,
      };
    }
    if (unit.actClip === 'cross_blade_reckoning') {
      const mx = tx + (target?.boss ? 68 : 56);
      const my = ty;
      const fx = clamp(tx - 44, 38, 430);
      const fy = clamp(ty + 24, 150, 252);
      if (realT < 0.24) {
        return { x: ux, y: uy, jumpY: 0, shadowFade: 1, ghost: false };
      }
      if (realT < 0.46) {
        const k = smooth(0.24, 0.46, realT);
        const jumpY = -Math.sin(k * Math.PI) * 9;
        return {
          x: ux + (mx - ux) * k,
          y: uy + (my - uy) * k,
          jumpY,
          shadowFade: clamp(1 - Math.abs(jumpY) / 48, 0.45, 1),
          ghost: true,
          ghostOffsets: [0.052, 0.026],
        };
      }
      if (realT < 1.24) {
        let sx = mx;
        if (realT >= 0.94 && realT < 1.16) {
          const su = smooth(0.94, 1.16, realT);
          sx = mx - Math.sin(su * Math.PI) * 12;
        }
        return { x: sx, y: my, jumpY: 0, shadowFade: 1, ghost: false };
      }
      if (realT < 1.56) {
        const k = smooth(1.24, 1.44, realT);
        const jumpY = -k * 22;
        return {
          x: mx + 16 * k,
          y: my - 2 * k,
          jumpY,
          shadowFade: clamp(1 - Math.abs(jumpY) / 48, 0.45, 1),
          ghost: false,
        };
      }
      if (realT < 1.90) {
        const k = clamp((realT - 1.56) / 0.34, 0, 1);
        const jumpY = -22 - Math.sin(k * Math.PI) * 1.5;
        return {
          x: mx + 16,
          y: my - 2,
          jumpY,
          shadowFade: 0.54,
          ghost: false,
        };
      }
      if (realT < 2.48) {
        const k = smooth(1.90, 2.02, realT);
        const jumpY = -22 * (1 - Math.pow(k, 0.78));
        return {
          x: (mx + 16) + (fx - (mx + 16)) * k,
          y: (my - 2) + (fy - (my - 2)) * k,
          jumpY,
          shadowFade: clamp(1 - Math.abs(jumpY) / 48, 0.45, 1),
          ghost: realT < 2.12,
          ghostOffsets: [0.044, 0.022],
        };
      }
      if (realT < 2.94) {
        const rt = smooth(2.48, 2.92, realT);
        const jumpY = -Math.sin(rt * Math.PI) * 28;
        return {
          x: fx + (ux - fx) * rt,
          y: fy + (uy - fy) * rt,
          jumpY,
          shadowFade: clamp(1 - Math.abs(jumpY) / 48, 0.35, 1),
          ghost: rt > 0.05 && rt < 0.90,
          ghostOffsets: [0.048, 0.024],
        };
      }
      return { x: ux, y: uy, jumpY: 0, shadowFade: 1, ghost: false };
    }
    if (unit.actClip === 'iaijutsu_gale') {
      const frontX = tx + (target?.boss ? 68 : 54);
      const frontY = ty;
      const behindX = clamp(tx - 46, 36, 424);
      const behindY = clamp(ty + 12, 150, 250);
      // 1a. Coiled battojutsu stance at formation (0.00-0.36s)
      if (realT < 0.36) {
        return { x: ux, y: uy, jumpY: 0, shadowFade: 1, ghost: false };
      }
      // 1b. Explosive dash straight to front-flank of target (0.36-0.48s)
      if (realT < 0.48) {
        const k = smooth(0.36, 0.48, realT);
        const jumpY = -Math.sin(k * Math.PI) * 8;
        return {
          x: ux + (frontX - ux) * k,
          y: uy + (frontY - uy) * k,
          jumpY,
          shadowFade: clamp(1 - Math.abs(jumpY) / 48, 0.5, 1),
          ghost: true,
          ghostOffsets: [0.044, 0.022],
        };
      }
      // 2. Front-flank Strikes 1 & 2 (0.48-0.96s)
      if (realT < 0.96) {
        let sx = frontX;
        if (realT >= 0.72 && realT < 0.88) {
          const su = smooth(0.72, 0.88, realT);
          sx = frontX - Math.sin(su * Math.PI) * 10;
        }
        return { x: sx, y: frontY, jumpY: 0, shadowFade: 1, ghost: false };
      }
      // 3. Agile leaping overhead Strike 3 right in front of target (0.96-1.22s)
      if (realT < 1.22) {
        const lu = smooth(0.96, 1.20, realT);
        const jumpY = -Math.sin(lu * Math.PI) * 22;
        return {
          x: frontX - Math.sin(lu * Math.PI) * 8,
          y: frontY,
          jumpY,
          shadowFade: clamp(1 - Math.abs(jumpY) / 48, 0.45, 1),
          ghost: false,
        };
      }
      // 4a. Low coil right before flash-step blink (1.22-1.30s)
      if (realT < 1.30) {
        return { x: frontX + 6, y: frontY, jumpY: 0, shadowFade: 1, ghost: false };
      }
      // 4b. Iconic Flash-Step Blink STRAIGHT THROUGH TARGET to behindX (1.30-1.42s)
      if (realT < 1.42) {
        const k = smooth(1.30, 1.42, realT);
        const jumpY = -Math.sin(k * Math.PI) * 5;
        return {
          x: (frontX + 6) + (behindX - (frontX + 6)) * k,
          y: frontY + (behindY - frontY) * k,
          jumpY,
          shadowFade: clamp(1 - Math.abs(jumpY) / 48, 0.5, 1),
          ghost: true,
          ghostOffsets: [0.048, 0.028, 0.014],
        };
      }
      // 5. Back-turned sheathing pause -> halfway @ 2.16s triggers Aero Maelstrom -> Click @ 2.36s -> Hit 5 @ 2.38s! (1.42-3.35s)
      if (realT < 3.35) {
        return { x: behindX, y: behindY, jumpY: 0, shadowFade: 1, ghost: false };
      }
      // 6. Agile parabolic back-leap return to formation (3.35-3.78s)
      if (realT < 3.78) {
        const rt = smooth(3.35, 3.76, realT);
        const jumpY = -Math.sin(rt * Math.PI) * 28;
        return {
          x: behindX + (ux - behindX) * rt,
          y: behindY + (uy - behindY) * rt,
          jumpY,
          shadowFade: clamp(1 - Math.abs(jumpY) / 48, 0.36, 1),
          ghost: rt > 0.05 && rt < 0.90,
          ghostOffsets: [0.046, 0.023],
        };
      }
      return { x: ux, y: uy, jumpY: 0, shadowFade: 1, ghost: false };
    }
    if (unit.actClip === 'windbreaker') {
      let x = ux;
      let jumpY = 0;
      let ghost = false;
      if (realT < 0.24) {
        jumpY = 0;
      } else if (realT < 0.50) {
        const k = clamp((realT - 0.24) / 0.26, 0, 1);
        const ease = 1 - Math.pow(1 - k, 3);
        jumpY = -46 * ease;
        x = ux + 4 * ease;
        ghost = true;
      } else if (realT < 0.72) {
        jumpY = -46;
        x = ux + 4;
        if (realT >= 0.56) {
          x += 3 * (1 - clamp((realT - 0.56) / 0.14, 0, 1));
        }
      } else if (realT < 1.04) {
        const k = clamp((realT - 0.72) / 0.32, 0, 1);
        jumpY = -46 + 8 * k;
        x = ux + 4;
        if (realT >= 0.88) {
          x += 4 * (1 - clamp((realT - 0.88) / 0.14, 0, 1));
        }
      } else if (realT < 1.24) {
        const k = clamp((realT - 1.04) / 0.20, 0, 1);
        jumpY = -38 * (1 - k * k);
        x = ux + 4 * (1 - k);
        ghost = true;
      } else {
        jumpY = 0;
        x = ux;
        if (realT >= 1.98 && realT < 2.18) {
          x += 3 * (1 - clamp((realT - 1.98) / 0.18, 0, 1));
        }
      }
      const shadowFade = clamp(1 - Math.abs(jumpY) / 56, 0, 1);
      return { x, y: uy, jumpY, shadowFade, ghost, ghostOffsets: [0.04, 0.02] };
    }
    if (unit.actClip === 'sovereign_blade') {
      const prepX = ux - 46;
      const cleaveX = ux - 76;
      if (realT < 0.46) {
        const k = smooth(0.0, 0.46, realT);
        return { x: ux + (prepX - ux) * k, y: uy, jumpY: -Math.sin(k * Math.PI) * 3.5, ghost: false };
      }
      if (realT < 1.24) {
        return { x: prepX, y: uy, jumpY: 0, ghost: false };
      }
      if (realT < 1.38) {
        const k = 1 - Math.pow(1 - smooth(1.24, 1.38, realT), 2.4);
        return { x: prepX + (cleaveX - prepX) * k, y: uy, jumpY: 0, ghost: true, ghostOffsets: [0.04, 0.02] };
      }
      if (realT < 2.84) {
        return { x: cleaveX, y: uy, jumpY: 0, ghost: false };
      }
      if (realT < 3.16) {
        const rt = clamp((realT - 2.84) / 0.32, 0, 1);
        const easeR = smooth(0, 1, rt);
        return { x: cleaveX + (ux - cleaveX) * easeR, y: uy, jumpY: -Math.sin(rt * Math.PI) * 6.0, ghost: true };
      }
      return { x: ux, y: uy, jumpY: 0, ghost: false };
    }
    if (unit.actClip === 'pyre_cleave') {
      const prepX = ux - 16;
      const cleaveX = ux - 34;
      if (realT < 0.50) {
        const k = smooth(0.0, 0.50, realT);
        return { x: ux + (prepX - ux) * k, y: uy, jumpY: 0, ghost: false };
      }
      if (realT < 1.25) {
        return { x: prepX, y: uy, jumpY: 0, ghost: false };
      }
      if (realT < 1.38) {
        const k = 1 - Math.pow(1 - smooth(1.25, 1.38, realT), 2.4);
        return { x: prepX + (cleaveX - prepX) * k, y: uy, jumpY: 0, ghost: true, ghostOffsets: [0.04, 0.02] };
      }
      if (realT < 2.10) {
        return { x: cleaveX, y: uy, jumpY: 0, ghost: false };
      }
      if (realT < 2.52) {
        const rt = clamp((realT - 2.10) / 0.42, 0, 1);
        const easeR = smooth(0, 1, rt);
        return { x: cleaveX + (ux - cleaveX) * easeR, y: uy, jumpY: -Math.sin(rt * Math.PI) * 5.5, ghost: true };
      }
      return { x: ux, y: uy, jumpY: 0, ghost: false };
    }
    if (unit.actClip === 'ice_fang') {
      const fangStrikeX = tx + (target?.boss ? 58 : 36);
      const fangStrikeY = ty;
      if (realT < 0.16) {
        return { x: ux, y: uy, jumpY: 0, hidden: false, shadowFade: 1, ghost: false };
      }
      if (realT < 0.44) {
        const lt = clamp((realT - 0.16) / 0.28, 0, 1);
        const jumpY = -Math.pow(lt, 1.35) * 310;
        const x = ux + 10 * lt;
        const shadowFade = clamp(1 - Math.abs(jumpY) / 36, 0, 1);
        return { x, y: uy, jumpY, hidden: uy + jumpY < -14, shadowFade, ghost: true, ghostOffsets: [0.045, 0.022] };
      }
      if (realT < 2.05) {
        return { x: fangStrikeX + 82, y: fangStrikeY, jumpY: -260, hidden: true, shadowFade: 0, ghost: false };
      }
      if (realT < 2.18) {
        const dt = clamp((realT - 2.05) / 0.13, 0, 1);
        const easeDive = Math.pow(dt, 0.85);
        const x = (fangStrikeX + 82) + (fangStrikeX - (fangStrikeX + 82)) * easeDive;
        const jumpY = -172 * (1 - easeDive);
        const shadowFade = clamp(1 - Math.abs(jumpY) / 56, 0, 1);
        return { x, y: fangStrikeY, jumpY, hidden: false, shadowFade, ghost: true, ghostOffsets: [0.042, 0.022] };
      }
      if (realT < 2.88) {
        return { x: fangStrikeX, y: fangStrikeY, jumpY: 0, hidden: false, shadowFade: 1, ghost: false };
      }
      if (realT < 3.15) {
        const yt = smooth(2.88, 3.15, realT);
        return { x: fangStrikeX + 8 * yt, y: fangStrikeY, jumpY: 0, hidden: false, shadowFade: 1, ghost: false };
      }
      if (realT < 3.88) {
        const rt = clamp((realT - 3.15) / 0.73, 0, 1);
        const easeR = smooth(0, 1, rt);
        const jumpY = -Math.sin(rt * Math.PI) * 38;
        return {
          x: (fangStrikeX + 8) + (ux - (fangStrikeX + 8)) * easeR,
          y: fangStrikeY + (uy - fangStrikeY) * easeR,
          jumpY,
          hidden: false,
          shadowFade: clamp(1 - Math.abs(jumpY) / 54, 0.2, 1),
          ghost: true,
          ghostOffsets: [0.055, 0.028],
        };
      }
      return { x: ux, y: uy, jumpY: 0, hidden: false, shadowFade: 1, ghost: false };
    }
    if (unit.actClip === 'holy_smite') {
      let x = ux, y = uy, jumpY = 0;
      if (u < 0.12) {
        const k = 1 - Math.pow(1 - smooth(0.0, 0.12, u), 2.2);
        x = ux + (strikeX - ux) * k;
        y = uy + (strikeY - uy) * k;
      } else if (u < 0.75) {
        const step = u > 0.35 ? smooth(0.35, 0.41, u) * 8 : 0;
        x = strikeX - step;
        y = strikeY;
      } else if (u < 0.93) {
        const rt = clamp((u - 0.75) / 0.18, 0, 1);
        const easeR = smooth(0, 1, rt);
        x = (strikeX - 8) + (ux - (strikeX - 8)) * easeR;
        y = strikeY + (uy - strikeY) * easeR;
        jumpY = -Math.sin(rt * Math.PI) * 8.5;
      }
      return { x, y, jumpY, ghost: (u > 0.02 && u < 0.13) || (u > 0.75 && u < 0.92) };
    }
    let x = ux, y = uy, jumpY = 0;
    if (u < 0.14) {
      const k = 1 - Math.pow(1 - smooth(0.0, 0.14, u), 2.2);
      x = ux + (strikeX - ux) * k;
      y = uy + (strikeY - uy) * k;
    } else if (u < 0.47) {
      const step1 = smooth(0.14, 0.195, u) * 3;
      const step2 = u > 0.31 ? smooth(0.31, 0.365, u) * 8 : 0;
      x = strikeX - step1 - step2;
      y = strikeY;
    } else if (u < 0.61) {
      const lt = clamp((u - 0.47) / 0.14, 0, 1);
      jumpY = -Math.sin(lt * Math.PI) * 10.5;
      x = strikeX - 11 + (lt < 0.5 ? lt * 8 : (1 - lt) * 8) - (lt > 0.5 ? clamp((lt - 0.5) / 0.5, 0, 1) * 7 : 0);
      y = strikeY;
    } else if (u < 0.77) {
      x = strikeX - 18;
      y = strikeY;
    } else if (u < 0.94) {
      const rt = clamp((u - 0.77) / 0.17, 0, 1);
      const easeR = smooth(0, 1, rt);
      x = (strikeX - 18) + (ux - (strikeX - 18)) * easeR;
      y = strikeY + (uy - strikeY) * easeR;
      jumpY = -Math.sin(rt * Math.PI) * 7.5;
    }
    return { x, y, jumpY, ghost: (realT > 0.03 && realT < 0.30) || (realT > 1.52 && realT < 1.88) };
  }

  drawHeroAfterimages(unit, battle, ux, uy, realT, depthShift, ghostOffsets = null) {
    const heroRig = this.assets.heroRig;
    if (!heroRig?.parts) return;
    const isDash = realT < 0.5;
    const offsets = ghostOffsets ?? (isDash ? [0.06, 0.035] : [0.055, 0.028]);
    const rgb = getHeroWeaponGlowRGB(unit);
    const gpuHero = this.getGpuHeroRenderer();
    if (gpuHero) {
      const ghostTint = [rgb[0] / 255, rgb[1] / 255, rgb[2] / 255];
      for (let i = 0; i < offsets.length; i++) {
        const gt = Math.max(0, realT - offsets[i]);
        const gloc = this.sampleHeroSkillLocomotion(unit, battle, ux, uy, gt);
        if (!gloc || gloc.hidden) continue;
        gpuHero.renderHeroToStage({
          renderer: this,
          rigParts: heroRig.parts,
          unit,
          clipName: unit.actClip,
          clipTime: gt,
          wallTime: gt,
          phaseShift: 0,
          fxOn: false,
        }, {
          x: Math.round(gloc.x + depthShift),
          y: Math.round(gloc.y + gloc.jumpY),
          alpha: i === 0 ? 0.22 : 0.36,
          lightScale: 0,
          cam: this.frameCam,
          ghostMode: true,
          ghostTint,
        });
      }
      return;
    }
    if (!this._heroGhostC) {
      this._heroGhostC = document.createElement('canvas');
      this._heroGhostC.width = 124;
      this._heroGhostC.height = 80;
      this._heroGhostG = this._heroGhostC.getContext('2d', { willReadFrequently: true });
    }
    const gc = this._heroGhostC, gg = this._heroGhostG;
    for (let i = 0; i < offsets.length; i++) {
      const gt = Math.max(0, realT - offsets[i]);
      const gloc = this.sampleHeroSkillLocomotion(unit, battle, ux, uy, gt);
      if (!gloc || gloc.hidden) continue;
      const gRes = renderHeroPixelFx({
        renderer: this, rigParts: heroRig.parts, unit,
        clipName: unit.actClip, clipTime: gt, wallTime: gt, phaseShift: 0, fxOn: false, scale: 1,
      });
      gg.clearRect(0, 0, gc.width, gc.height);
      gg.globalCompositeOperation = 'source-over';
      gg.drawImage(gRes.colorCanvas, 0, 0, gRes.colorCanvas.width, gRes.colorCanvas.height, 0, 0, gc.width, gc.height);
      gg.globalCompositeOperation = 'source-atop';
      gg.fillStyle = `rgb(${rgb[0]},${rgb[1]},${rgb[2]})`;
      gg.fillRect(0, 0, gc.width, gc.height);
      gg.globalCompositeOperation = 'source-over';
      const targetCtx = this.heroCtx ?? this.ctx;
      targetCtx.save();
      targetCtx.globalAlpha = i === 0 ? 0.22 : 0.36;
      targetCtx.imageSmoothingEnabled = false;
      targetCtx.drawImage(gc, Math.round(gloc.x + depthShift - gRes.pivotX), Math.round(gloc.y + gloc.jumpY - gRes.footY));
      targetCtx.restore();
    }
  }

  drawPilferDiveAfterimages(unit, battle, pCast, diveU, realT) {
    const heroRig = this.assets.heroRig;
    if (!heroRig?.parts) return;
    const clipT = Math.min(1.39, realT);
    const pals = [
      null,
      [255, 40, 84, 210],
      [198, 36, 104, 155],
      [125, 32, 120, 105],
    ];
    const gpuHero = this.getGpuHeroRenderer();
    if (gpuHero) {
      for (let g = 3; g >= 1; g--) {
        const gu = diveU - g * 0.16;
        if (gu <= 0.02 || gu >= 0.98) continue;
        const gt = 1.24 + gu * 0.15;
        const st = samplePilferActorState(gt, pCast.casterX, pCast.casterY, pCast.targetX, pCast.targetY, pCast.enemyTopY);
        const pal = pals[g];
        gpuHero.renderHeroToStage({
          renderer: this,
          rigParts: heroRig.parts,
          unit,
          clipName: 'pilfer',
          clipTime: Math.max(1.24, clipT - g * 0.02),
          wallTime: gt,
          phaseShift: 0,
          fxOn: false,
        }, {
          x: Math.round(st.x),
          y: Math.round(st.y),
          alpha: pal[3] / 255,
          lightScale: 0,
          cam: this.frameCam,
          ghostMode: true,
          ghostTint: [pal[0] / 255, pal[1] / 255, pal[2] / 255],
        });
      }
      return;
    }
    if (!this._heroGhostC) {
      this._heroGhostC = document.createElement('canvas');
      this._heroGhostC.width = 124;
      this._heroGhostC.height = 80;
      this._heroGhostG = this._heroGhostC.getContext('2d', { willReadFrequently: true });
    }
    const gc = this._heroGhostC;
    const gg = this._heroGhostG;
    const targetCtx = this.heroCtx ?? this.ctx;
    for (let g = 3; g >= 1; g--) {
      const gu = diveU - g * 0.16;
      if (gu <= 0.02 || gu >= 0.98) continue;
      const gt = 1.24 + gu * 0.15;
      const st = samplePilferActorState(gt, pCast.casterX, pCast.casterY, pCast.targetX, pCast.targetY, pCast.enemyTopY);
      const gRes = renderHeroPixelFx({
        renderer: this, rigParts: heroRig.parts, unit,
        clipName: 'pilfer', clipTime: Math.max(1.24, clipT - g * 0.02), wallTime: gt, phaseShift: 0, fxOn: false, scale: 1,
      });
      gg.clearRect(0, 0, gc.width, gc.height);
      gg.globalCompositeOperation = 'source-over';
      gg.drawImage(gRes.colorCanvas, 0, 0, gRes.colorCanvas.width, gRes.colorCanvas.height, 0, 0, gc.width, gc.height);
      const imgData = gg.getImageData(0, 0, gc.width, gc.height);
      const d = imgData.data;
      const pal = pals[g];
      for (let i = 0; i < d.length; i += 4) {
        if (d[i + 3] < 128) { d[i + 3] = 0; continue; }
        const lum = (d[i] + d[i + 1] + d[i + 2]) / 3;
        const hi = lum > 110;
        d[i]     = hi ? Math.min(255, pal[0] + 40) : (pal[0] >> 1);
        d[i + 1] = hi ? Math.min(255, pal[1] + 24) : (pal[1] >> 1);
        d[i + 2] = hi ? Math.min(255, pal[2] + 30) : (pal[2] >> 1);
        d[i + 3] = pal[3];
      }
      gg.putImageData(imgData, 0, 0);
      targetCtx.save();
      targetCtx.imageSmoothingEnabled = false;
      targetCtx.drawImage(gc, Math.round(st.x - gRes.pivotX), Math.round(st.y - gRes.footY));
      targetCtx.restore();
    }
  }

  drawPilferPhaseSlices(outCtx, finalSprite, bufW, bufH, bufAx, bufAy, scale, dstX, dstY, pk, actorAlpha) {
    if (!this._pilferSliceC || this._pilferSliceC.width !== bufW || this._pilferSliceC.height !== bufH) {
      this._pilferSliceC = document.createElement('canvas');
      this._pilferSliceC.width = bufW;
      this._pilferSliceC.height = bufH;
      this._pilferSliceG = this._pilferSliceC.getContext('2d', { willReadFrequently: true });
    }
    const sc = this._pilferSliceC;
    const sg = this._pilferSliceG;
    sg.setTransform(1, 0, 0, 1, 0, 0);
    sg.clearRect(0, 0, bufW, bufH);
    sg.imageSmoothingEnabled = false;
    sg.drawImage(finalSprite, 0, 0, bufW * scale, bufH * scale, 0, 0, bufW, bufH);
    const imgData = sg.getImageData(0, 0, bufW, bufH);
    const d = imgData.data;
    const tintAmt = clamp(pk * 1.25, 0, 1);
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] < 128) continue;
      const yRow = (i >> 2) / bufW | 0;
      if (pk > 0.72 && (yRow & 1) === 1) {
        d[i + 3] = 0;
        continue;
      }
      d[i]     = Math.round(d[i]     + (255 - d[i])     * (tintAmt * 0.75));
      d[i + 1] = Math.round(d[i + 1] + (40  - d[i + 1]) * (tintAmt * 0.65));
      d[i + 2] = Math.round(d[i + 2] + (128 - d[i + 2]) * (tintAmt * 0.80));
    }
    sg.putImageData(imgData, 0, 0);

    const bands = [
      { sy: 0, sh: bufAy - 35, shift: -12 * pk, wScale: 1 - pk * 0.55 },
      { sy: bufAy - 35, sh: 16, shift: 14 * pk, wScale: 1 - pk * 0.60 },
      { sy: bufAy - 19, sh: bufH - (bufAy - 19), shift: -10 * pk, wScale: 1 - pk * 0.52 },
    ];
    outCtx.globalAlpha = actorAlpha;
    for (const b of bands) {
      const dw = Math.max(1, Math.round(bufW * b.wScale));
      const bx = Math.round(dstX + (bufW - dw) * 0.5 + b.shift);
      outCtx.drawImage(sc, 0, b.sy, bufW, b.sh, bx, dstY + b.sy, dw, b.sh);
    }
  }

  drawHeroRig(unit, battle, x, y, clip, motion = true) {
    const heroRig = this.assets.heroRig;
    if (!heroRig?.parts || !clip) return;
    const gpuHero = this.getGpuHeroRenderer();
    if (gpuHero) {
      const res = gpuHero.renderHeroSplit({
        renderer: this,
        rigParts: heroRig.parts,
        unit,
        clipName: clip.name,
        clipTime: clip.time,
        wallTime: motion ? battle.now * (1 / GAME_TIME_SCALE) : 0,
        phaseShift: clip.phase ?? 0,
        fxOn: motion,
      });
      const dx = Math.round(x - res.pivotX);
      const dy = Math.round(y - res.footY);
      this.ctx.imageSmoothingEnabled = false;
      this.ctx.drawImage(res.canvas, res.colorSx, 0, res.width, res.height, dx, dy, res.width, res.height);
      this.pendingHeroGlow = motion ? { canvas: res.canvas, sx: res.lightSx, sy: 0, sw: res.width, sh: res.height, x: dx, y: dy } : null;
      if (this.actorGlows && res.bloom && unit.hp > 0) {
        this.actorGlows.push({
          x: x + res.bloom.x,
          y: y + res.bloom.y,
          radius: res.bloom.radius,
          rgb: res.bloom.rgb,
          alpha: res.bloom.alpha,
        });
      }
      return;
    }
    const res = renderHeroPixelFx({
      renderer: this,
      rigParts: heroRig.parts,
      unit,
      clipName: clip.name,
      clipTime: clip.time,
      wallTime: motion ? battle.now * (1 / GAME_TIME_SCALE) : 0,
      phaseShift: clip.phase ?? 0,
      fxOn: motion,
      scale: 1,
    });
    const dx = Math.round(x - res.pivotX);
    const dy = Math.round(y - res.footY);
    this.ctx.imageSmoothingEnabled = false;
    this.ctx.drawImage(res.colorCanvas, 0, 0, res.colorCanvas.width, res.colorCanvas.height, dx, dy, res.width, res.height);
    this.pendingHeroGlow = motion ? { canvas: res.lightCanvas, x: dx, y: dy } : null;
    if (this.actorGlows && res.bloom && unit.hp > 0) {
      this.actorGlows.push({
        x: x + res.bloom.x,
        y: y + res.bloom.y,
        radius: res.bloom.radius,
        rgb: res.bloom.rgb,
        alpha: res.bloom.alpha,
      });
    }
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
        const ease = b[6];
        const s = ease === 'out' ? 1 - (1 - t) * (1 - t) * (1 - t)
          : ease === 'in' ? t * t * t
          : ease === 'lin' ? t
          : t * t * (3 - 2 * t);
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

  getPartEpx(img) {
    let entry = this.epxCache.get(img);
    if (entry) return entry;
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) return null;
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const g = c.getContext('2d', { willReadFrequently: true });
    g.imageSmoothingEnabled = false;
    g.drawImage(img, 0, 0);
    const raw = new Uint32Array(g.getImageData(0, 0, w, h).data.buffer);
    let x0 = w;
    let y0 = h;
    let x1 = -1;
    let y1 = -1;
    const cyanMask = new Uint8Array(w * h);
    for (let py = 0; py < h; py++) {
      const row = py * w;
      for (let px = 0; px < w; px++) {
        const col = raw[row + px];
        if ((col >>> 24) < 128) continue;
        if (px < x0) x0 = px;
        if (px > x1) x1 = px;
        if (py < y0) y0 = py;
        if (py > y1) y1 = py;
        const r = col & 255;
        const gr = (col >>> 8) & 255;
        const bl = (col >>> 16) & 255;
        if (gr > 155 && bl > 135 && r < 145) cyanMask[row + px] = 1;
      }
    }
    if (x1 < x0) { x0 = 0; y0 = 0; x1 = w - 1; y1 = h - 1; }
    const s2 = epxScale2x(raw, w, h);
    const s4 = epxScale2x(s2.data, s2.w, s2.h);
    entry = { w, h, raw, epx4: s4.data, w4: s4.w, h4: s4.h, x0, y0, x1, y1, cyanMask };
    this.epxCache.set(img, entry);
    return entry;
  }

  quantizeMobClip(cfg, clipName, clipTime) {
    const clip = cfg.clips[clipName] ?? cfg.clips.idle;
    const dur = Math.max(0.05, clip.duration || 1);
    const steps = Math.max(2, Math.round(dur * RIG_STEP_FPS));
    const uRaw = clip.loop ? (((clipTime % dur) + dur) % dur) / dur : clamp(clipTime / dur, 0, 1);
    const frameIdx = clip.loop ? Math.floor(uRaw * steps) % steps : Math.min(steps, Math.round(uRaw * steps));
    const steppedTime = uRaw * dur;
    return { frameIdx, steppedTime };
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
      const [dx, dy, rawRot, rawSx, rawSy] = this.sampleMobTrack(clip.tracks[id], u);
      const sx = rawSx;
      const sy = rawSy;
      const rotDeg = rawRot;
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

  renderMobPoseCanvas(cfg, parts, mats, visible, scale = 1) {
    const gpuMob = this.getGpuMobRenderer();
    if (gpuMob) {
      const res = gpuMob.renderMobPose(cfg, parts, mats, visible, RIG_PAD, scale);
      if (res?.canvas) return res.canvas;
    }
    const [w, h] = cfg.size;
    const cw = w + RIG_PAD * 2;
    const ch = h + RIG_PAD * 2;
    const pw = cw * scale;
    const ph = ch * scale;
    if (!this.rigWorkCanvas) {
      this.rigWorkCanvas = document.createElement('canvas');
      this.rigWorkCtx = this.rigWorkCanvas.getContext('2d');
    }
    const outCanvas = this.rigWorkCanvas;
    const g = this.rigWorkCtx;
    if (outCanvas.width !== pw || outCanvas.height !== ph) {
      outCanvas.width = pw;
      outCanvas.height = ph;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, pw, ph);
    g.imageSmoothingEnabled = false;

    // Fallback crisp pixel blitting at 1x or when WebGL is unavailable
    for (const partName of cfg.layers) {
      const img = parts[partName];
      if (!img || visible?.[partName] === false) continue;
      const [a, b, c, d, tx, ty] = mats[partName] ?? [1, 0, 0, 1, 0, 0];
      g.setTransform(
        a * scale,
        b * scale,
        c * scale,
        d * scale,
        (tx + RIG_PAD) * scale,
        (ty + RIG_PAD) * scale,
      );
      g.drawImage(img, 0, 0);
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    return outCanvas;
  }

  pickMobClip(unit, battle, cfg) {
    const { now } = battle;
    if (unit.hp <= 0) {
      // Freeze defeated mob/boss in dramatic recoiled hurt pose while disintegrating
      const hurtDur = cfg.clips.hurt?.duration ?? .34;
      return { name: cfg.clips.hurt ? 'hurt' : 'idle', time: Math.min(Math.max(0, now - unit.koAt), hurtDur * 0.45) };
    }
    const sinceAct = now - unit.actAt;
    const actName = unit.actClip && cfg.clips[unit.actClip] ? unit.actClip : (cfg.clips.attack ? 'attack' : 'idle');
    const actRate = Number.isFinite(unit.actClipSpeed) && unit.actClipSpeed > 0 ? unit.actClipSpeed : (actName === 'special' ? 2 : 1);
    const actDur = cfg.clips[actName]?.duration ?? .52;
    if (actName === 'special' && sinceAct >= 0 && sinceAct * actRate < actDur) {
      return { name: 'special', time: sinceAct * actRate };
    }
    const sinceHit = now - unit.hitAt;
    if (sinceHit >= 0 && sinceHit < (cfg.clips.hurt?.duration ?? .34)) return { name: 'hurt', time: sinceHit };
    if (unit.brokenRemaining > 0) {
      if (cfg.clips.hurt) {
        const hurtDur = cfg.clips.hurt.duration ?? .34;
        return { name: 'hurt', time: hurtDur * 0.42 };
      }
      return { name: 'idle', time: (now * 0.15) + ((unit.x ?? 0) * .037 + (unit.y ?? 0) * .023) };
    }
    if (sinceAct >= 0 && sinceAct * actRate < actDur) return { name: actName, time: sinceAct * actRate };
    const phase = ((unit.x ?? 0) * .037 + (unit.y ?? 0) * .023);
    if (unit.cast) return { name: 'charge', time: now + phase };
    return { name: 'idle', time: now + phase };
  }

  drawMobRig(unit, battle, left, top, { clip: selectedClip, visible, pivots = false, embers, deferGlow = false } = {}) {
    const { ctx } = this;
    const mobs = this.assets.mobs;
    const cfg = mobs.manifest[unit.sprite];
    const parts = mobs.parts[unit.sprite];
    if (!cfg || !parts) return;
    if (cfg.layers.some((layer) => !Object.hasOwn(parts, layer))) {
      this.assets.ensureMob?.(unit.sprite);
      return;
    }
    const clip = selectedClip ?? (this.reduceMotion.matches ? { name: 'idle', time: 0 } : this.pickMobClip(unit, battle, cfg));
    const { steppedTime } = this.quantizeMobClip(cfg, clip.name, clip.time);
    const fxEnabled = embers ?? !this.reduceMotion.matches;
    let mats;
    let poseCanvas;
    let lightCanvas = null;

    const mobScale = this.arenaScale;
    let poseSx = 0;
    let poseSw = 0;
    let poseSh = 0;
    let lightSx = 0;
    let lightSw = 0;
    let lightSh = 0;
    if (cfg.pixelfx) {
      const wallTime = selectedClip ? clip.time : (battle.now * 2 + (unit.x || 0) * 0.037);
      const gpuMob = cfg.pixelfx === 'moss_golem' ? this.getGpuMobRenderer() : null;
      if (gpuMob) {
        const res = gpuMob.renderMossGolem({
          renderer: this,
          cfg,
          parts,
          clipName: clip.name,
          clipTime: steppedTime,
          wallTime,
          visible: visible ?? null,
          fxOn: fxEnabled,
          pad: RIG_PAD,
          left,
          top,
          scale: mobScale,
        });
        if (res) {
          poseCanvas = res.canvas;
          poseSx = res.colorSx;
          poseSw = res.pw;
          poseSh = res.ph;
          if (res.hasLight) {
            lightCanvas = res.canvas;
            lightSx = res.lightSx;
            lightSw = res.pw;
            lightSh = res.ph;
          }
          mats = res.mats;
        }
      }
      if (!poseCanvas) {
        const res = renderMobPixelFx({
          renderer: this,
          cfg,
          parts,
          clipName: clip.name,
          clipTime: steppedTime,
          wallTime,
          visible: visible ?? null,
          fxOn: fxEnabled,
          pad: RIG_PAD,
          left,
          top,
          scale: mobScale,
        });
        if (res) {
          poseCanvas = res.colorCanvas;
          lightCanvas = res.lightCanvas;
          mats = res.mats;
        }
      }
    }
    if (!poseCanvas) {
      mats = this.solveMobBones(cfg, clip.name, steppedTime);
      poseCanvas = this.renderMobPoseCanvas(cfg, parts, mats, visible ?? null, mobScale);
    }

    const [mw, mh] = cfg.size;
    const logicalW = mw + RIG_PAD * 2;
    const logicalH = mh + RIG_PAD * 2;
    const drawX = Math.round(left - RIG_PAD);
    const drawY = Math.round(top - RIG_PAD);
    const tintMob = (Boolean(unit.color) && (unit.tintStrength ?? 0) > 0.005) || Math.abs(unit.hueShift ?? 0) >= 1;
    const style = getMobEmberStyle(cfg);
    const isChaosWholeBody = unit.hp > 0 && style === 'chaos_rift' && fxEnabled;
    const copySplitRegion = (key, src, sx, sw, sh) => {
      let c = this[key];
      if (!c) {
        c = this[key] = document.createElement('canvas');
      }
      if (c.width !== sw || c.height !== sh) {
        c.width = sw;
        c.height = sh;
      }
      const g = c.getContext('2d');
      g.setTransform(1, 0, 0, 1, 0, 0);
      g.clearRect(0, 0, sw, sh);
      g.imageSmoothingEnabled = false;
      g.drawImage(src, sx, 0, sw, sh, 0, 0, sw, sh);
      return c;
    };
    const needFullPose = (tintMob || isChaosWholeBody) && (poseSw > 0 && (poseSx !== 0 || poseSw !== poseCanvas.width));
    const isolatedPose = needFullPose ? copySplitRegion('_mobSplitScratch', poseCanvas, poseSx, poseSw, poseSh) : poseCanvas;
    const finalPose = tintMob
      ? colorizeRegion(this, '_mobTintCanvas', isolatedPose, 0, 0, isolatedPose.width, isolatedPose.height, {
        color: unit.color,
        tintStrength: unit.tintStrength ?? 0,
        hueShift: unit.hueShift ?? 0,
        preserveDarkOutline: true,
      }) ?? isolatedPose
      : isolatedPose;
    const finalPoseSx = finalPose === poseCanvas ? poseSx : 0;
    const finalPoseSw = finalPose === poseCanvas && poseSw > 0 ? poseSw : finalPose.width;
    const finalPoseSh = finalPose === poseCanvas && poseSh > 0 ? poseSh : finalPose.height;

    const needFullLight = tintMob && lightCanvas && (lightSw > 0 && (lightSx !== 0 || lightSw !== lightCanvas.width));
    const isolatedLight = needFullLight ? copySplitRegion('_mobGlowSplitScratch', lightCanvas, lightSx, lightSw, lightSh) : lightCanvas;
    const finalLight = (tintMob && isolatedLight)
      ? colorizeRegion(this, '_mobGlowTintCanvas', isolatedLight, 0, 0, isolatedLight.width, isolatedLight.height, {
        color: unit.color,
        tintStrength: unit.tintStrength ?? 0,
        hueShift: unit.hueShift ?? 0,
        preserveHotCore: true,
      }) ?? isolatedLight
      : isolatedLight;
    const finalLightSx = finalLight === lightCanvas ? lightSx : 0;
    const finalLightSw = finalLight === lightCanvas && lightSw > 0 ? lightSw : (finalLight?.width ?? 0);
    const finalLightSh = finalLight === lightCanvas && lightSh > 0 ? lightSh : (finalLight?.height ?? 0);

    const [cMain, cBright] = cfg.emberColor ?? ['#ff8833', '#ffe494'];
    const emberRgb = hexToRgb(cMain);
    const pushGlow = this.actorGlows ? (glow) => this.actorGlows.push(glow) : undefined;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    if (isChaosWholeBody) {
      const actDur = cfg.clips[clip.name]?.duration ?? 0.88;
      paintChaosWholeBodyFx({
        ctx,
        poseCanvas: finalPose,
        drawX,
        drawY,
        logicalW,
        logicalH,
        now: battle.now * 2 + (unit.x || 0) * 0.037,
        clipName: clip.name,
        clipU: clamp(clip.time / Math.max(0.05, actDur), 0, 1),
        charging: clip.name === 'charge',
        enraged: !!(unit.enraged || unit.cast?.inferno),
        cMain,
        cBright,
        emberRgb,
        scratch: this,
        pushGlow,
      });
    } else {
      ctx.drawImage(finalPose, finalPoseSx, 0, finalPoseSw, finalPoseSh, drawX, drawY, logicalW, logicalH);
    }
    if (finalLight && !deferGlow) {
      ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(finalLight, finalLightSx, 0, finalLightSw, finalLightSh, drawX, drawY, logicalW, logicalH);
    }
    ctx.restore();
    if (deferGlow) {
      this.pendingMobGlow = finalLight
        ? { canvas: finalLight, sx: finalLightSx, sy: 0, sw: finalLightSw, sh: finalLightSh, x: drawX, y: drawY, w: logicalW, h: logicalH }
        : null;
    }
    // Live 240fps PixelFX-style ambient particles & bloom spawned directly from bone-tracked weapon/core points!
    if (unit.hp > 0 && cfg.embers?.length && (embers ?? !this.reduceMotion.matches)) {
      const drawPx = (x, y, w, h, color, alpha = 1) => {
        if (alpha <= 0.02) return;
        if (alpha < 0.99) {
          ctx.save();
          ctx.globalAlpha *= alpha;
          this.rect(x, y, w, h, color);
          ctx.restore();
        } else {
          this.rect(x, y, w, h, color);
        }
      };
      for (let ei = 0; ei < cfg.embers.length; ei++) {
        const em = cfg.embers[ei];
        if (visible?.[em.bone] === false) continue;
        const [ex0, ey0] = em.pos ?? em;
        const m = em.bone && mats[em.bone] ? mats[em.bone] : [1, 0, 0, 1, 0, 0];
        const wx = left + m[0] * ex0 + m[2] * ey0 + m[4];
        const wy = top + m[1] * ex0 + m[3] * ey0 + m[5];
        const isChaosAttack = style === 'chaos_rift' && !['idle', 'charge', 'hurt', 'death'].includes(clip.name);
        paintMobAmbientFx({
          style,
          wx,
          wy,
          now: battle.now * 2,
          ei,
          boss: !!unit.boss,
          enraged: !!(unit.enraged || unit.cast?.inferno),
          charging: clip.name === 'charge' || isChaosAttack,
          cMain,
          cBright,
          emberRgb,
          rect: drawPx,
          pushGlow,
        });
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

  ensureLightBuffers() {
    const s = this.arenaScale;
    const bw = BUF_W * s;
    const bh = BUF_H * s;
    const make = (w, h) => {
      const c = document.createElement('canvas');
      c.width = w;
      c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.imageSmoothingEnabled = false;
      return [c, g];
    };
    if (!this.actorBuf || this.actorBuf.width !== bw || this.actorBuf.height !== bh) {
      [this.actorBuf, this.actorCtx] = make(bw, bh);
      [this.shadowBuf, this.shadowCtx] = make(bw, bh);
      [this.rimBuf, this.rimCtx] = make(bw, bh);
      [this.rimEdgeBuf, this.rimEdgeCtx] = make(bw, bh);
    }
    if (!this.heroActorBuf || this.heroActorBuf.width !== BUF_W || this.heroActorBuf.height !== BUF_H) {
      [this.heroActorBuf, this.heroActorCtx] = make(BUF_W, BUF_H);
      [this.heroShadowBuf, this.heroShadowCtx] = make(BUF_W, BUF_H);
      [this.heroRimBuf, this.heroRimCtx] = make(BUF_W, BUF_H);
      [this.heroRimEdgeBuf, this.heroRimEdgeCtx] = make(BUF_W, BUF_H);
    }
    if (!this.outlineBuf || this.outlineBuf.width !== BUF_W || this.outlineBuf.height !== BUF_H) {
      [this.outlineBuf, this.outlineCtx] = make(BUF_W, BUF_H);
      [this.outlineMaskBuf, this.outlineMaskCtx] = make(BUF_W, BUF_H);
    }
  }

  stageLight(battle) {
    return STAGE_LIGHT[battle.stage] ?? STAGE_LIGHT.bridge;
  }

  measureFootOffset(cacheKey, useHeroLayer = false) {
    if (this.footCache.has(cacheKey)) return this.footCache.get(cacheKey);
    const s = useHeroLayer ? 1 : this.arenaScale;
    const bw = BUF_W * s;
    const bh = BUF_H * s;
    const aCtx = useHeroLayer ? this.heroActorCtx : this.actorCtx;
    const data = aCtx.getImageData(0, 0, bw, bh).data;
    let bottom = BUF_AY;
    outer: for (let row = bh - 1; row >= 0; row -= s) {
      const base = row * bw * 4;
      for (let col = 0; col < bw; col += s) {
        if (data[base + col * 4 + 3] > 24) {
          bottom = row / s;
          break outer;
        }
      }
    }
    const offset = clamp(bottom - BUF_AY, -24, 16);
    this.footCache.set(cacheKey, offset);
    return offset;
  }

  computeActorDynamicLight(x, groundY, height, battle, light, hd = false) {
    const out = this._dynLightOut ?? (this._dynLightOut = {});
    const stageId = battle?.stage ?? 'bridge';
    const kdx = light.keyDir?.[0] ?? -1;
    const kdy = light.keyDir?.[1] ?? -1;
    const klen = Math.hypot(kdx, kdy) || 1;
    const kx = kdx / klen;
    const ky = kdy / klen;

    const keyRgb = stageId === 'forest' ? [255, 240, 178]
      : stageId === 'sanctum' ? [255, 194, 126]
      : stageId === 'mire' ? [164, 242, 206]
      : stageId === 'caverns' ? [162, 224, 255]
      : stageId === 'passage' ? [194, 235, 214]
      : [188, 214, 255];

    const baseW = 0.36;
    let vecX = kx * baseW;
    let vecY = ky * baseW;
    let colR = keyRgb[0] * baseW;
    let colG = keyRgb[1] * baseW;
    let colB = keyRgb[2] * baseW;
    let colW = baseW;

    let spellPower = 0;
    const midY = groundY - height * 0.5;

    if (hd && this.hd2d && stageId !== 'forest' && this.hd2d.torch > 0.05) {
      const st = this.hd2d.stages?.[this.hd2d.resolveStageId(stageId)];
      const braziers = st?.manifest?.lighting?.braziers;
      if (Array.isArray(braziers)) {
        for (let i = 0; i < braziers.length; i++) {
          const b = braziers[i];
          const bx = b[0] * 480;
          const by = b[1] * 270;
          const dx = bx - x;
          const dy = (by - 12) - midY;
          const dist = Math.hypot(dx, dy) || 1;
          const atten = 0.36 * this.hd2d.torch * clamp(1 - dist / 300, 0.12, 1.0);
          vecX += (dx / dist) * atten;
          vecY += (dy / dist) * atten;
          colR += 255 * atten;
          colG += 162 * atten;
          colB += 72 * atten;
          colW += atten;
        }
      }
      if (stageId === 'caverns') {
        const crystals = [
          { x: 168, y: 90, rgb: [212, 108, 255] },
          { x: 452, y: 92, rgb: [78, 232, 255] },
        ];
        for (const cr of crystals) {
          const dx = cr.x - x;
          const dy = cr.y - midY;
          const dist = Math.hypot(dx, dy) || 1;
          const atten = 0.44 * clamp(1 - dist / 285, 0.10, 1.0);
          vecX += (dx / dist) * atten;
          vecY += (dy / dist) * atten;
          colR += cr.rgb[0] * atten;
          colG += cr.rgb[1] * atten;
          colB += cr.rgb[2] * atten;
          colW += atten;
        }
      }
    }

    const flList = this.allFrameLights;
    if (flList?.length) {
      for (let i = 0; i < flList.length; i++) {
        const l = flList[i];
        if (!l || l.power <= 0.03) continue;
        const dx = l.x - x;
        const dy = (l.y - 14) - midY;
        const dist = Math.hypot(dx, dy) || 1;
        const effRad = Math.max(180, (l.radius ?? 0.20) * 950);
        const atten = l.power * clamp(1 - dist / effRad, 0.16, 1.0) * 1.45;
        const colBoost = atten * 2.6;
        vecX += (dx / dist) * atten * 1.6;
        vecY += (dy / dist) * atten * 1.6;
        colR += (l.r * 255) * colBoost;
        colG += (l.g * 255) * colBoost;
        colB += (l.b * 255) * colBoost;
        colW += colBoost;
        spellPower += atten;
      }
    }

    const elLight = this._frameElementLight;
    const elPow = elLight ? (elLight.intensity ?? elLight.heat ?? 0) : 0;
    if (elLight && elPow > 0.04) {
      const elY = elLight.y ?? (groundY - 12);
      const dx = elLight.x - x;
      const dy = (elY - 14) - midY;
      const dist = Math.hypot(dx, dy) || 1;
      const prox = clamp(1 - dist / (elLight.radius ?? 300), 0.22, 1.0);
      const atten = (0.55 * elPow + (elLight.flash ?? 0) * 0.45) * (elLight.flicker ?? 1) * prox;
      const colBoost = atten * 2.6;
      const [er, eg, eb] = elLight.rimColor ?? elLight.rgb1 ?? [255, 168, 56];
      vecX += (dx / dist) * atten * 1.6;
      vecY += (dy / dist) * atten * 1.6;
      colR += er * colBoost;
      colG += eg * colBoost;
      colB += eb * colBoost;
      colW += colBoost;
      spellPower += atten;
    }

    const imp = this.cam?.impactFlash;
    if (imp) {
      const age = performance.now() * 0.001 - imp.since;
      if (age >= 0 && age < imp.dur) {
        const u = age / imp.dur;
        const fPow = imp.peak * (1 - u) * (1 - u) * 1.3;
        const dx = imp.x - x;
        const dy = imp.y - midY;
        const dist = Math.hypot(dx, dy) || 1;
        const atten = fPow * clamp(1 - dist / 280, 0.2, 1.0);
        const colBoost = atten * 2.6;
        vecX += (dx / dist) * atten * 1.6;
        vecY += (dy / dist) * atten * 1.6;
        colR += imp.rgb[0] * colBoost;
        colG += imp.rgb[1] * colBoost;
        colB += imp.rgb[2] * colBoost;
        colW += colBoost;
        spellPower += atten;
      }
    }

    const vlen = Math.hypot(vecX, vecY) || 1;
    out.rimDirX = vecX / vlen;
    out.rimDirY = vecY / vlen;
    out.rimR = Math.round(clamp(colR / colW, 0, 255));
    out.rimG = Math.round(clamp(colG / colW, 0, 255));
    out.rimB = Math.round(clamp(colB / colW, 0, 255));
    out.rimAlpha = clamp(0.42 + spellPower * 0.62, 0.40, 0.98);
    out.rimPx = spellPower >= 0.25 ? 2 : 1;
    out.spellPower = spellPower;

    out.shadowShear = light.shadowShear;
    out.shadowSquash = light.shadowSquash;
    out.shadowAlpha = light.shadowAlpha ?? 0.58;
    out.shadowRgb = hexToRgb(light.shadowColor);
    return out;
  }

  drawCastShadow(x, uy, lift, height, footOffset, light, alphaScale = 1, hd = false, width = 32, useHeroLayer = false, dyn = null, skipSilhouette = false) {
    const { ctx, sctx, shadowCanvas } = this;
    const actorBuf = useHeroLayer ? this.heroActorBuf : this.actorBuf;
    const shadowBuf = useHeroLayer ? this.heroShadowBuf : this.shadowBuf;
    const shadowCtx = useHeroLayer ? this.heroShadowCtx : this.shadowCtx;
    const s = useHeroLayer ? 1 : this.arenaScale;
    const footBufY = BUF_AY + footOffset;
    const groundY = uy + footOffset;
    const fadeSpan = Math.min(Math.max(34, height * 0.96), 72);
    const topY = Math.max(0, Math.floor(footBufY - fadeSpan - 2));
    const hBox = Math.min(BUF_H - topY, Math.ceil(footBufY - topY + 4));

    const shear = dyn ? dyn.shadowShear : light.shadowShear;
    const squash = dyn ? dyn.shadowSquash : light.shadowSquash;
    const shAlpha = dyn ? dyn.shadowAlpha : clamp(light.shadowAlpha * 0.78, 0.36, 0.48);
    const [sr, sg, sb] = dyn ? dyn.shadowRgb : hexToRgb(light.shadowColor);

    // Single-pass silhouette tint + vertical distance fade using source-in gradient (half the GPU flushes!)
    if (!skipSilhouette) {
      shadowCtx.save();
      shadowCtx.setTransform(s, 0, 0, s, 0, 0);
      shadowCtx.imageSmoothingEnabled = false;
      shadowCtx.globalCompositeOperation = 'source-over';
      shadowCtx.clearRect(0, topY, BUF_W, hBox);
      shadowCtx.drawImage(actorBuf, 0, topY * s, BUF_W * s, hBox * s, 0, topY, BUF_W, hBox);
      shadowCtx.globalCompositeOperation = 'source-in';
      const fade = shadowCtx.createLinearGradient(0, footBufY - fadeSpan, 0, footBufY + 2);
      fade.addColorStop(0, `rgba(${sr},${sg},${sb},0.24)`);
      fade.addColorStop(0.35, `rgba(${sr},${sg},${sb},0.72)`);
      fade.addColorStop(0.75, `rgba(${sr},${sg},${sb},0.95)`);
      fade.addColorStop(1, `rgba(${sr},${sg},${sb},1)`);
      shadowCtx.fillStyle = fade;
      shadowCtx.fillRect(0, topY, BUF_W, hBox);
      shadowCtx.restore();
    }

    const airScale = clamp(1 - lift * 0.011, 0.52, 1);
    const shiftX = lift * shear * 0.32;

    if (hd && sctx && shadowCanvas) {
      const sx = shadowCanvas.width / 480;
      const sy = shadowCanvas.height / 270;
      const gx = (x + shiftX) * sx;
      const gy = groundY * sy;
      sctx.save();
      this.hd2d?.applyCamTransform(sctx, shadowCanvas.width, shadowCanvas.height, this.frameCam);
      sctx.imageSmoothingEnabled = false;

      // Grounded boot-sole & belly contact occlusion (two-tier: soft ambient pool + tight dark sole-contact core)
      const contactRx = clamp(width * 0.42, 10, 42) * airScale * sx;
      const contactRy = clamp(width * 0.13, 3.5, 11) * airScale * sy;
      const contactA = (light.contactAlpha ?? 0.78) * alphaScale * clamp(1 - lift * 0.032, 0.20, 1);
      if (contactA > 0.01) {
        // Outer soft ambient ground occlusion pool
        sctx.save();
        sctx.translate(gx, gy + 0.6 * sy);
        sctx.scale(1, contactRy / Math.max(0.5, contactRx));
        const cg = sctx.createRadialGradient(0, 0, 0, 0, 0, contactRx);
        cg.addColorStop(0, `rgba(${sr},${sg},${sb},${(contactA * 0.76).toFixed(3)})`);
        cg.addColorStop(0.58, `rgba(${sr},${sg},${sb},${(contactA * 0.44).toFixed(3)})`);
        cg.addColorStop(1, `rgba(${sr},${sg},${sb},0)`);
        sctx.fillStyle = cg;
        sctx.fillRect(-contactRx, -contactRx, contactRx * 2, contactRx * 2);
        sctx.restore();

        // Tight, dark foot-sole contact core right along the ground line
        const coreRx = contactRx * 0.72;
        const coreRy = contactRy * 0.48;
        sctx.save();
        sctx.translate(gx, gy + 0.35 * sy);
        sctx.scale(1, coreRy / Math.max(0.5, coreRx));
        const coreG = sctx.createRadialGradient(0, 0, 0, 0, 0, coreRx);
        coreG.addColorStop(0, `rgba(${sr},${sg},${sb},${Math.min(0.96, contactA * 0.96).toFixed(3)})`);
        coreG.addColorStop(0.55, `rgba(${sr},${sg},${sb},${(contactA * 0.68).toFixed(3)})`);
        coreG.addColorStop(1, `rgba(${sr},${sg},${sb},0)`);
        sctx.fillStyle = coreG;
        sctx.fillRect(-coreRx, -coreRx, coreRx * 2, coreRx * 2);
        sctx.restore();
      }

      if (!skipSilhouette) {
        sctx.globalAlpha = shAlpha * alphaScale;
        sctx.translate(gx, gy + 0.4 * sy);
        sctx.transform(airScale * sx, 0, -shear * airScale * sx, squash * airScale * sy, 0, 0);
        sctx.drawImage(shadowBuf, 0, topY * s, BUF_W * s, hBox * s, -BUF_AX, topY - footBufY, BUF_W, hBox);
      } else {
        const projRx = clamp(width * 0.36, 9, 36) * airScale * sx;
        const projRy = clamp(height * 0.44, 10, 40) * squash * airScale * sy;
        sctx.globalAlpha = shAlpha * 0.48 * alphaScale;
        sctx.translate(gx - shear * projRy * 0.8, gy + 0.4 * sy - projRy * 0.15);
        sctx.transform(1, 0, -shear * 0.7, 1, 0, 0);
        sctx.fillStyle = `rgb(${sr},${sg},${sb})`;
        sctx.beginPath();
        sctx.ellipse(0, 0, projRx, projRy, 0, 0, Math.PI * 2);
        sctx.fill();
      }
      sctx.restore();
      return;
    }

    if (!skipSilhouette) {
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = shAlpha * 0.85 * alphaScale;
      ctx.translate(x + shiftX, groundY);
      ctx.transform(airScale, 0, -shear * airScale, squash * airScale, 0, 0);
      ctx.drawImage(shadowBuf, 0, topY * s, BUF_W * s, hBox * s, -BUF_AX, topY - footBufY, BUF_W, hBox);
      ctx.restore();
    }
  }

  applyActorLighting(x, uy, width, height, light, alive, hitFlash, hitFlashSpec = false, koDissolve = 0, koOpts = null, useHeroLayer = false, dyn = null, skipLighting = false) {
    // Tight-box black-preserving lighting (minimizes Skia GPU raster flushes & fill area!)
    const actorBuf = useHeroLayer ? this.heroActorBuf : this.actorBuf;
    const r = useHeroLayer ? this.heroRimCtx : this.rimCtx;
    const rimBuf = useHeroLayer ? this.heroRimBuf : this.rimBuf;
    const s = useHeroLayer ? 1 : this.arenaScale;
    const padX = Math.max(28, Math.round(width * 0.9));
    const bx = Math.max(0, BUF_AX - padX);
    const bw = Math.min(BUF_W - bx, padX * 2);
    const topY = Math.max(0, Math.floor(BUF_AY - height - 18));
    const bh = Math.min(BUF_H - topY, Math.ceil(BUF_AY - topY + 20));
    const halfW = Math.max(18, Math.round(width * 0.55));
    const midY = BUF_AY - height * 0.5;

    r.save();
    r.setTransform(s, 0, 0, s, 0, 0);
    r.imageSmoothingEnabled = false;
    r.globalCompositeOperation = 'source-over';
    r.clearRect(bx, topY, bw, bh);
    r.drawImage(actorBuf, bx * s, topY * s, bw * s, bh * s, bx, topY, bw, bh);

    if (!skipLighting) {
    // 1) Multiply ambient sky-to-ground grading
    r.globalCompositeOperation = 'multiply';
    const amb = r.createLinearGradient(0, topY, 0, BUF_AY + 4);
    amb.addColorStop(0, light.ambientTop);
    amb.addColorStop(1, light.ambientBot);
    r.fillStyle = amb;
    r.fillRect(bx, topY, bw, bh);

    // 2) Single directional soft-light key illumination
    if (alive) {
      r.globalCompositeOperation = 'soft-light';
      const kx = light.keyDir[0] * halfW;
      const ky = light.keyDir[1] * height * 0.5;
      const keyGrad = r.createLinearGradient(BUF_AX + kx, midY + ky, BUF_AX - kx, midY - ky);
      keyGrad.addColorStop(0, light.keyColor);
      keyGrad.addColorStop(0.52, 'rgba(128, 128, 128, 0)');
      keyGrad.addColorStop(1, light.shadeColor);
      r.fillStyle = keyGrad;
      r.fillRect(bx, topY, bw, bh);

      const elLight = this._frameElementLight;
      const elPower = elLight ? (elLight.intensity ?? elLight.heat ?? 0) : 0;
      if (elLight && elPower > 0.04 && elLight.tintColor) {
        const dist = Math.abs(x - elLight.x);
        const prox = Math.max(0.24, Math.min(1.0, 1 - dist / (elLight.radius ?? 280)));
        const tintA = Math.min(0.14, (0.10 * elPower + (elLight.flash ?? 0) * 0.08) * (elLight.flicker ?? 1) * prox);
        if (tintA > 0.015) {
          r.globalCompositeOperation = 'source-atop';
          const [tr, tg, tb] = elLight.tintColor;
          r.fillStyle = `rgba(${tr}, ${tg}, ${tb}, ${tintA.toFixed(3)})`;
          r.fillRect(bx, topY, bw, bh);
        }
      }

      // 2.2) Crisp 1-2px directional pixel rim highlight strictly on the light-facing outer silhouette edge
      const rimEdgeBuf = useHeroLayer ? this.heroRimEdgeBuf : this.rimEdgeBuf;
      const eCtx = useHeroLayer ? this.heroRimEdgeCtx : this.rimEdgeCtx;
      if (dyn && rimEdgeBuf && eCtx && dyn.rimAlpha > 0.02) {
        const px = dyn.rimPx ?? 1;
        let ox = -Math.round(dyn.rimDirX * px);
        let oy = -Math.round(dyn.rimDirY * px);
        if (ox === 0 && oy === 0) {
          ox = (light.keyDir?.[0] ?? -1) < 0 ? 1 : -1;
          oy = 1;
        }
        eCtx.save();
        eCtx.setTransform(s, 0, 0, s, 0, 0);
        eCtx.imageSmoothingEnabled = false;
        eCtx.globalCompositeOperation = 'source-over';
        eCtx.clearRect(bx, topY, bw, bh);
        eCtx.drawImage(rimBuf, bx * s, topY * s, bw * s, bh * s, bx, topY, bw, bh);
        eCtx.globalCompositeOperation = 'destination-out';
        eCtx.drawImage(rimBuf, bx * s, topY * s, bw * s, bh * s, bx + ox, topY + oy, bw, bh);
        eCtx.globalCompositeOperation = 'source-in';
        eCtx.fillStyle = `rgb(${dyn.rimR},${dyn.rimG},${dyn.rimB})`;
        eCtx.fillRect(bx, topY, bw, bh);
        eCtx.restore();

        const isSpellPeak = dyn.spellPower >= 0.25;
        r.globalCompositeOperation = 'source-atop';
        r.globalAlpha = clamp(dyn.rimAlpha * (isSpellPeak ? 0.65 : 0.45), 0, 1);
        r.drawImage(rimEdgeBuf, bx * s, topY * s, bw * s, bh * s, bx, topY, bw, bh);
        r.globalCompositeOperation = 'lighter';
        r.globalAlpha = clamp(dyn.rimAlpha * (isSpellPeak ? 0.88 : 0.42), 0, 1);
        r.drawImage(rimEdgeBuf, bx * s, topY * s, bw * s, bh * s, bx, topY, bw, bh);
        r.globalAlpha = 1;
        r.globalCompositeOperation = 'source-over';
      }

      // 2.3) Stage-matched outline ink tint: lifts harsh dead #000000 borders into warm/cool stage ink; midtones untouched
      if (light.outlineFloor && koDissolve <= 0) {
        r.globalCompositeOperation = 'lighten';
        r.fillStyle = light.outlineFloor;
        r.fillRect(bx, topY, bw, bh);
        r.globalCompositeOperation = 'destination-in';
        r.drawImage(actorBuf, bx * s, topY * s, bw * s, bh * s, bx, topY, bw, bh);
        r.globalCompositeOperation = 'source-over';
      }
    }
    }

    if (hitFlashSpec) {
      r.globalCompositeOperation = 'source-atop';
      r.fillStyle = 'rgba(255, 248, 218, 0.86)';
      r.fillRect(bx, topY, bw, bh);
    } else if (hitFlash) {
      r.globalCompositeOperation = 'source-atop';
      r.fillStyle = 'rgba(255, 118, 82, 0.56)';
      r.fillRect(bx, topY, bw, bh);
    }

    // 2.5) Distinct high-craft pixel disintegration for regular mobs vs 8-second bottom-to-top bosses
    if (koDissolve > 0) {
      const isBoss = Boolean(koOpts?.boss);
      const isForest = koOpts?.stage === 'forest';
      const pbX = bx * s;
      const pbY = topY * s;
      const pbW = bw * s;
      const pbH = bh * s;
      if (!this.koDissolveCanvas) {
        this.koDissolveCanvas = document.createElement('canvas');
        this.koDissolveCtx = this.koDissolveCanvas.getContext('2d', { willReadFrequently: true });
      }
      if (this.koDissolveCanvas.width < pbW || this.koDissolveCanvas.height < pbH) {
        this.koDissolveCanvas.width = Math.max(this.koDissolveCanvas.width, pbW);
        this.koDissolveCanvas.height = Math.max(this.koDissolveCanvas.height, pbH);
      }
      const kd = this.koDissolveCtx;
      kd.setTransform(1, 0, 0, 1, 0, 0);
      kd.imageSmoothingEnabled = false;
      kd.clearRect(0, 0, pbW, pbH);
      kd.drawImage(rimBuf, pbX, pbY, pbW, pbH, 0, 0, pbW, pbH);
      const imgData = kd.getImageData(0, 0, pbW, pbH);
      const data = imgData.data;
      const effH = Math.max(16, height);
      const effW = Math.max(16, width);
      const centerCol = BUF_AX - bx;
      const centerRow = (BUF_AY - effH * 0.5) - topY;
      const footRow = BUF_AY - topY;

      if (isBoss) {
        // Boss: 8-second slow bottom-to-top disintegration
        // Measure exact opaque top/bottom rows so the 8s burn spans strictly from feet (ny=0) to actual crown (ny=1)!
        let minOpaqueRow = bh;
        let maxOpaqueRow = 0;
        for (let row = 0; row < pbH; row++) {
          const rowOff = row * pbW * 4;
          for (let col = 0; col < pbW; col++) {
            if (data[rowOff + col * 4 + 3] >= 24) {
              const lRow = row / s;
              if (lRow < minOpaqueRow) minOpaqueRow = lRow;
              if (lRow > maxOpaqueRow) maxOpaqueRow = lRow;
              break;
            }
          }
        }
        const opaqueSpan = Math.max(12, maxOpaqueRow - minOpaqueRow);
        const crackP = clamp(koDissolve / 0.16, 0, 1);
        const erodeP = clamp((koDissolve - 0.10) / 0.82, 0, 1);
        const flashInit = koDissolve < 0.04 ? (1 - koDissolve / 0.04) * 0.72 : 0;
        const crackMaxR = crackP * Math.hypot(effW * 0.52, opaqueSpan * 0.54) * 1.15;
        const crackThick = 0.8 + crackP * 1.15;
        const outerR = isForest ? 114 : 244;
        const outerG = isForest ? 236 : 86;
        const outerB = isForest ? 154 : 38;
        const sweep = erodeP * 1.16 - 0.08;
        const phaseWave = koDissolve * 26;
        const bodyCenterRow = (minOpaqueRow + maxOpaqueRow) * 0.5;

        for (let row = 0; row < pbH; row++) {
          const lRow = row / s;
          const ny = clamp((maxOpaqueRow - lRow) / opaqueSpan, 0, 1); // 0 = actual feet, 1 = actual crown
          const rowOff = row * pbW * 4;
          const nRow = ((Math.floor(lRow) + topY) & 127) * 128;
          const dy = lRow - bodyCenterRow;
          for (let col = 0; col < pbW; col++) {
            const idx = rowOff + col * 4;
            const a = data[idx + 3];
            if (a < 24) continue;
            const lCol = col / s;

            const nVal = DISSOLVE_NOISE[nRow + ((Math.floor(lCol) + bx) & 127)];
            // Strictly bottom-to-top ascending frontier with undulating organic pixel-fire wave
            const wave = (nVal - 0.5) * 0.18 + Math.sin(lCol * 0.13 + phaseWave) * 0.022;
            const diff = (ny + wave) - sweep;
            if (erodeP > 0 && diff < 0) {
              data[idx + 3] = 0;
              continue;
            }

            let cr = data[idx];
            let cg = data[idx + 1];
            let cb = data[idx + 2];

            // Dramatic obsidian-slate darkening so glowing fissures & rising flame line pop in daylight
            const shellDark = clamp(crackP * 0.44 + erodeP * 0.24, 0, 0.62);
            cr = cr * (1 - shellDark) + 14 * shellDark;
            cg = cg * (1 - shellDark) + 10 * shellDark;
            cb = cb * (1 - shellDark) + 20 * shellDark;

            // Razor-sharp glowing fracture fissures across the boss's core
            if (crackP > 0.02) {
              const dx = lCol - centerCol;
              const distC = Math.hypot(dx, dy);
              if (distC < crackMaxR) {
                const ang = Math.atan2(dy, dx);
                let minD = 999;
                for (let k = 0; k < BOSS_CRACK_ANGLES.length; k++) {
                  let da = Math.abs(ang - BOSS_CRACK_ANGLES[k]);
                  if (da > Math.PI) da = Math.PI * 2 - da;
                  const jag = (DISSOLVE_NOISE[((Math.floor(distC * 2) + k * 19) & 127) * 128 + ((k * 23) & 127)] - 0.5) * 0.30;
                  const perp = Math.abs(da + jag) * distC;
                  if (perp < minD) minD = perp;
                }
                if (minD < crackThick + 1.8) {
                  if (minD < crackThick * 0.52) {
                    cr = 255; cg = 253; cb = 230;
                  } else if (minD < crackThick) {
                    cr = 255; cg = 208; cb = 96;
                  } else {
                    cr = Math.min(255, cr * 0.25 + outerR * 0.75);
                    cg = Math.min(255, cg * 0.25 + outerG * 0.75);
                    cb = Math.min(255, cb * 0.25 + outerB * 0.75);
                  }
                }
              }
            }

            // Slow ascending 4-tier blazing ember frontier right above the vanished pixels
            if (erodeP > 0.005 && diff < 0.16) {
              if (diff < 0.026) {
                cr = 255; cg = 252; cb = 226;
              } else if (diff < 0.064) {
                cr = 255; cg = 186; cb = 64;
              } else if (diff < 0.108) {
                cr = outerR; cg = outerG; cb = outerB;
              } else {
                // Dark charred crust right above the rising ember band
                cr *= 0.36; cg *= 0.28; cb *= 0.40;
              }
            }

            if (flashInit > 0.01) {
              cr += (255 - cr) * flashInit;
              cg += (246 - cg) * flashInit;
              cb += (214 - cb) * flashInit;
            }

            data[idx] = cr;
            data[idx + 1] = cg;
            data[idx + 2] = cb;
          }
        }
      } else {
        // Regular Mob: Soul-Ash Cleave & Clustered Ember-Edge Unravel (~0.92s real time)
        const flash = koDissolve < 0.12 ? 1 - (koDissolve / 0.12) * 0.25 : Math.max(0, (0.26 - koDissolve) / 0.14) * 0.40;
        const erodeP = clamp((koDissolve - 0.12) / 0.84, 0, 1);
        const rimWidth = 0.20;
        const charWidth = 0.30;
        const sweep = erodeP * (1.06 + rimWidth * 0.25);

        for (let row = 0; row < pbH; row++) {
          const lRow = row / s;
          const ny = clamp((footRow - lRow) / effH, 0, 1);
          const rowOff = row * pbW * 4;
          const nRow = ((Math.floor(lRow) + topY) & 127) * 128;
          const ry = (lRow - centerRow) / Math.max(1, effH * 0.5);
          for (let col = 0; col < pbW; col++) {
            const idx = rowOff + col * 4;
            const a = data[idx + 3];
            if (a < 24) continue;
            const lCol = col / s;

            const rx = (lCol - centerCol) / Math.max(1, effW * 0.5);
            const rNorm = Math.min(1.15, Math.hypot(rx, ry));
            const nVal = DISSOLVE_NOISE[nRow + ((Math.floor(lCol) + bx) & 127)];
            const field = ny * 0.48 + (1 - Math.min(1, rNorm)) * 0.18 + nVal * 0.42;
            const diff = field - sweep;
            if (erodeP > 0 && diff < 0) {
              data[idx + 3] = 0;
              continue;
            }

            let cr = data[idx];
            let cg = data[idx + 1];
            let cb = data[idx + 2];

            // Darken into charred spirit husk so the blazing golden rim pops on sunlit stages
            const drain = clamp(0.26 + erodeP * 0.45, 0, 0.72);
            cr = cr * (1 - drain) + 20 * drain;
            cg = cg * (1 - drain) + 12 * drain;
            cb = cb * (1 - drain) + 24 * drain;

            if (erodeP > 0.01 && diff < charWidth) {
              if (diff < rimWidth) {
                const u = 1 - diff / rimWidth;
                if (u > 0.66) {
                  cr = 255; cg = 252; cb = 224;
                } else if (u > 0.30) {
                  cr = 255; cg = 176; cb = 58;
                } else {
                  cr = 218; cg = 62; cb = 34;
                }
              } else {
                cr *= 0.42; cg *= 0.34; cb *= 0.46;
              }
            }

            if (flash > 0.01) {
              cr += (255 - cr) * flash;
              cg += (246 - cg) * flash;
              cb += (214 - cb) * flash;
            }

            data[idx] = cr;
            data[idx + 1] = cg;
            data[idx + 2] = cb;
          }
        }
      }
      kd.putImageData(imgData, 0, 0);
      r.globalCompositeOperation = 'copy';
      r.drawImage(this.koDissolveCanvas, 0, 0, pbW, pbH, bx, topY, bw, bh);
    }

    // 3) Clip strictly back to exact sprite alpha
    r.globalCompositeOperation = 'destination-in';
    r.drawImage(actorBuf, bx * s, topY * s, bw * s, bh * s, bx, topY, bw, bh);
    r.restore();
    return rimBuf;
  }

  actor(unit, battle) {
    const { ctx } = this;
    const rawNow = battle.now;
    const isHitStopped = (battle.hitStop ?? 0) > 0;
    if (!isHitStopped) this._lastUnfrozenPoseNow = rawNow;
    const now = isHitStopped ? (this._lastUnfrozenPoseNow ?? rawNow) : rawNow;
    const hero = Boolean(unit.commands);
    const alive = unit.hp > 0;
    const useHeroRig = hero && Boolean(this.assets.heroRig?.manifest && this.assets.heroRig?.parts);
    const useDoll = !useHeroRig && hero && Boolean(this.assets.doll?.manifest && unit.loadout);
    const useMobRig = !hero && Boolean(this.assets.mobs?.manifest?.[unit.sprite]);
    const image = this.assets.sprites[unit.sprite];
    const sinceHit = now - unit.hitAt;
    const sinceAct = now - unit.actAt;
    const progress = unit.cast ? 1 - unit.cast.remaining / unit.cast.duration : 0;
    const jumping = hero && unit.cast && ABILITIES[unit.cast.key].jump;
    const motion = !this.reduceMotion.matches;
    const isActiveHero = hero && alive && battle.activeId === unit.id && battle.interactive && !battle.auto;
    const step = unit.cast && hero ? -Math.min(8, progress * 22) : isActiveHero ? -5 : 0;
    // Directional damped hit knockback (snappy pushback + spring settle instead of floaty wiggle)
    let recoil = 0;
    if (motion && sinceHit >= 0 && sinceHit < .24 && alive) {
      const hDir = unit.hitDir ?? (hero ? 1 : -1);
      const mag = unit.hitHeavy ? 8.5 : 4.5;
      const push = Math.exp(-sinceHit * 18) * mag;
      const rattle = Math.sin(sinceHit * 64) * Math.exp(-sinceHit * 14) * (unit.hitHeavy ? 1.8 : 0.9);
      recoil = hDir * push + rattle;
    }
    const [ux, uy] = this.unitPos(unit, battle);
    const skillRealT = hero && motion && alive && unit.actClip && sinceAct >= 0 ? sinceAct * (1 / GAME_TIME_SCALE) : -1;
    const skillLoc = skillRealT >= 0 ? this.sampleHeroSkillLocomotion(unit, battle, ux, uy, skillRealT) : null;
    // Crisp anticipation pull-back -> explosive snap lunge -> firm follow-through (skipped during full custom skill choreography)
    let attack = 0;
    let attackJumpY = 0;
    if (!skillLoc && motion && sinceAct >= 0) {
      const lungeProfile = !hero ? unit.actLunge : null;
      if (lungeProfile === 'none') {
        attack = 0;
      } else if (lungeProfile === 'pyre_cleave') {
        const realT = sinceAct / GAME_TIME_SCALE;
        const sm = (a, b, v) => {
          const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
          return t * t * (3 - 2 * t);
        };
        if (realT < 0.50) {
          attack = 16 * sm(0, 0.50, realT);
        } else if (realT < 1.25) {
          attack = 16;
        } else if (realT < 1.38) {
          const k = 1 - Math.pow(1 - sm(1.25, 1.38, realT), 2.4);
          attack = 16 + 18 * k;
        } else if (realT < 2.10) {
          attack = 34;
        } else if (realT < 2.52) {
          const rt = Math.max(0, Math.min(1, (realT - 2.10) / 0.42));
          attack = 34 * (1 - sm(0, 1, rt));
          attackJumpY = -Math.sin(rt * Math.PI) * 5.5;
        }
      } else if (lungeProfile === 'heavy') {
        const dur = .56;
        if (sinceAct < dur) {
          const u = sinceAct / dur;
          const reach = 13;
          if (u < 0.28) attack = -reach * 0.32 * (u / 0.28);
          else if (u < 0.52) {
            const t = (u - 0.28) / 0.24;
            attack = reach * (-0.32 + 1.32 * (1 - (1 - t) * (1 - t) * (1 - t)));
          } else {
            const t = (u - 0.52) / 0.48;
            attack = reach * (1 - t * t * (3 - 2 * t));
          }
        }
      } else if (lungeProfile === 'double') {
        const beats = unit.actWaveTimes?.length >= 2
          ? unit.actWaveTimes.slice(0, 2).map((s) => s * GAME_TIME_SCALE)
          : [.18, .44];
        const dur = Math.max(.62, beats[1] + .18);
        if (sinceAct < dur) {
          const reach = 9;
          for (const bt of beats) {
            const lo = Math.max(0, bt - .14);
            const hi = bt + .16;
            if (sinceAct >= lo && sinceAct < hi) {
              const u = (sinceAct - lo) / (hi - lo);
              let pulse = 0;
              if (u < 0.24) pulse = -reach * 0.2 * (u / 0.24);
              else if (u < 0.52) {
                const t = (u - 0.24) / 0.28;
                pulse = reach * (-0.2 + 1.2 * (1 - (1 - t) * (1 - t) * (1 - t)));
              } else {
                const t = (u - 0.52) / 0.48;
                pulse = reach * (1 - t * t * (3 - 2 * t));
              }
              if (Math.abs(pulse) > Math.abs(attack)) attack = pulse;
            }
          }
        }
      } else if (sinceAct < .34) {
        const u = sinceAct / .34;
        const isBowWpn = hero && (unit.loadout?.weapon ?? '').startsWith('bow_');
        const reach = useHeroRig ? (unit.jumped ? -18 : isBowWpn ? -2 : -5) : hero ? (unit.jumped ? -24 : -13) : 9;
        if (u < 0.16) attack = -reach * 0.22 * (u / 0.16);
        else if (u < 0.42) {
          const t = (u - 0.16) / 0.26;
          attack = reach * (-0.22 + 1.22 * (1 - (1 - t) * (1 - t) * (1 - t)));
        } else {
          const t = (u - 0.42) / 0.58;
          attack = reach * (1 - t * t * (3 - 2 * t));
        }
      }
    }
    const bob = motion && alive && !(useHeroRig || useDoll || useMobRig) ? Math.round(Math.sin(now * 3.5 + ux)) : 0;
    const hd = this.usesHd2d(battle);
    const groundY = skillLoc ? skillLoc.y : uy;
    const depthShift = hd && this.hd2d ? this.hd2d.spriteShift(groundY) : 0;
    const x = skillLoc ? Math.round(skillLoc.x + depthShift) : Math.round(ux + depthShift + step + recoil + attack);
    const y = skillLoc ? Math.round(skillLoc.y + skillLoc.jumpY) : (uy + bob + Math.round(attackJumpY) - (jumping && motion ? Math.round(Math.sin(progress * Math.PI * .88) * 33) : 0));
    if (skillLoc?.ghost && useHeroRig) {
      this.drawHeroAfterimages(unit, battle, ux, uy, skillRealT, depthShift, skillLoc.ghostOffsets);
    }
    if (skillLoc?.pilferDiveU >= 0 && skillLoc?.pilferCast && useHeroRig) {
      this.drawPilferDiveAfterimages(unit, battle, skillLoc.pilferCast, skillLoc.pilferDiveU, skillRealT);
    }
    if (skillLoc?.hidden) return;
    if (!hero && !useMobRig && !image) {
      this.assets.ensureMob?.(unit.sprite);
      return;
    }
    const heroRigH = useHeroRig ? (this.assets.heroRig.manifest.heroHeights?.[unit.id] ?? 50) : null;
    const mobSize = useMobRig ? this.assets.mobs.manifest[unit.sprite].size : null;
    const width = useHeroRig ? 48 : useDoll ? 36 : mobSize ? mobSize[0] : (image?.width ?? 48);
    const height = useHeroRig ? (alive ? heroRigH : 16) : useDoll ? (alive ? 36 : 16) : mobSize ? mobSize[1] : (image ? (!alive && hero ? Math.round(image.height * .64) : image.height) : 48);

    const koDur = unit.boss ? BOSS_KO_DUR : MOB_KO_DUR;
    const koAge = !alive && !hero ? (now - unit.koAt) : -1;
    if (!alive && !hero && koAge > koDur) return;
    const koDissolve = !alive && !hero ? clamp(koAge / koDur, 0, 1) : 0;

    // Smooth entrance stride & fade when a new wave emerges, heroes step in, or a Chaos summon materializes
    let enterOffsetX = 0;
    let enterAlpha = 1;
    const spawnAge = !hero && alive && unit.spawnTime != null ? (now - unit.spawnTime) : -1;
    if (spawnAge >= 0 && spawnAge < 0.35) {
      enterAlpha = motion ? easeOutCubic(spawnAge / 0.35) : 1;
    } else if (alive && motion && battle.roundEnteredAt >= 0) {
      const sinceEnter = now - battle.roundEnteredAt;
      if (!hero && sinceEnter >= 0 && sinceEnter < 0.34) {
        const eu = easeOutCubic(sinceEnter / 0.34);
        enterOffsetX = Math.round(-(1 - eu) * 20);
        enterAlpha = eu;
      } else if (hero && battle.transition?.kind === 'entry' && sinceEnter >= 0 && sinceEnter < 0.32) {
        const eu = easeOutCubic(sinceEnter / 0.32);
        enterOffsetX = Math.round((1 - eu) * 8);
      }
    }

    // Crisp KO tremor & subtle spirit lift while disintegrating
    let koJitterX = 0;
    let koJitterY = 0;
    let koLiftY = 0;
    if (koDissolve > 0 && motion) {
      if (unit.boss) {
        // Boss: heavy staggered tremor during fractures, softening into slow deep rumble during 8s bottom-to-top ascent
        const tremorAmp = koDissolve < 0.18
          ? 2.2 * (0.55 + (koDissolve / 0.18) * 0.45)
          : koDissolve < 0.90
            ? (1 - (koDissolve - 0.18) / 0.72) * 1.15
            : 0;
        if (tremorAmp > 0.08) {
          koJitterX = Math.round(Math.sin(koAge * 92 + ux) * tremorAmp);
          koJitterY = Math.round(Math.cos(koAge * 116 + uy) * tremorAmp * 0.35);
        }
      } else {
        if (koDissolve < 0.24) {
          koJitterX = Math.round(Math.sin(koDissolve * 115 + ux) * (1 - koDissolve / 0.24) * 2.4);
        }
        const erodeP = clamp((koDissolve - 0.12) / 0.84, 0, 1);
        koLiftY = Math.round(erodeP * erodeP * 5);
      }
    }

    const stunDropY = (!hero && alive && (unit.brokenRemaining ?? 0) > 0) ? 2 : 0;
    const drawX = x + enterOffsetX + koJitterX;
    const drawY = y + koJitterY - koLiftY + stunDropY;

    if (alive && unit.cast && !hero) {
      const mRgb = unit.cast.inferno ? [255, 92, 42] : [255, 136, 56];
      this.actorGlows?.push({ x: drawX, y: drawY - height * 0.48, radius: unit.boss ? 34 : 20, rgb: mRgb, alpha: unit.cast.inferno ? 0.2 : 0.14 });
    }
    if (spawnAge >= 0 && spawnAge < 0.35) {
      this.actorGlows?.push({
        x: drawX,
        y: drawY - height * 0.46,
        radius: 32,
        rgb: [236, 68, 152],
        alpha: 0.44 * (1 - spawnAge / 0.35),
      });
    }
    if (koDissolve > 0) {
      if (unit.boss) {
        const isForest = battle.stage === 'forest';
        const erodeP = clamp((koDissolve - 0.13) / 0.78, 0, 1);
        const burnWorldY = y - erodeP * height;
        const pulse = 0.84 + 0.16 * Math.sin(koAge * 11.5);
        const bossRgb = isForest ? [168, 244, 152] : [255, 148, 62];
        if (koDissolve < 0.92) {
          const env = koDissolve < 0.12 ? (koDissolve / 0.12) : 1;
          this.actorGlows?.push({
            x: drawX,
            y: burnWorldY,
            radius: 56 + Math.sin(koDissolve * Math.PI) * 24,
            rgb: bossRgb,
            alpha: 0.34 * env * pulse,
          });
          this.actorGlows?.push({
            x: drawX,
            y: burnWorldY - 4,
            radius: 34,
            rgb: [255, 242, 186],
            alpha: 0.24 * env * pulse,
          });
        } else {
          // Final crown burst bloom as the very top of the boss dissolves away
          const finU = (koDissolve - 0.92) / 0.08;
          this.actorGlows?.push({
            x: drawX,
            y: y - height * 0.88,
            radius: 68 + easeOutCubic(finU) * 58,
            rgb: [255, 246, 204],
            alpha: Math.max(0, (1 - finU) * 0.62),
          });
        }
      } else if (koDissolve < 0.88) {
        const burstA = koDissolve < 0.14 ? (koDissolve / 0.14) * 0.46 : (1 - (koDissolve - 0.14) / 0.74) * 0.32;
        this.actorGlows?.push({
          x: drawX, y: drawY - height * 0.48,
          radius: 36 + koDissolve * 26,
          rgb: koDissolve < 0.22 ? [255, 240, 185] : [255, 152, 72],
          alpha: Math.max(0, burstA),
        });
      }
    }

    const left = useHeroRig ? drawX - 24 : useDoll ? drawX - 18 : drawX - Math.floor(width / 2);
    const top = drawY - height;
    if (alive) this.spriteTops.set(unit, top);
    const actorAlpha = !alive && !useDoll && !useHeroRig
      ? (hero ? .42 : unit.boss ? (koDissolve < 0.94 ? 1 : Math.max(0, 1 - (koDissolve - 0.94) / 0.06)) : (koDissolve < 0.96 ? 1 : 0))
      : !alive && (useDoll || useHeroRig) ? .88 : enterAlpha;
    const hitFlashSpec = alive && sinceHit >= 0 && sinceHit < (unit.hitCrit ? .065 : .038);
    const hitFlash = alive && sinceHit >= 0 && sinceHit < .16 && (!motion || Math.floor(sinceHit * 30) % 2 === 0);

    const light = this.stageLight(battle);
    const useHeroLayer = hero && Boolean(this.heroCtx);
    const outCtx = useHeroLayer ? this.heroCtx : ctx;
    let renderedDirectGpu = false;

    const gpuHero = (useHeroRig && koDissolve <= 0) ? this.getGpuHeroRenderer() : null;
    if (gpuHero) {
      const heroClip = motion
        ? this.pickHeroRigClip(unit, battle)
        : { name: alive ? 'idle' : 'ko', time: alive ? 0 : 10, phase: 0 };
      const wallTime = motion ? battle.now * (1 / GAME_TIME_SCALE) : 0;
      const dynLight = this.computeActorDynamicLight(drawX, groundY, height, battle, light, hd);
      const shadowAlpha = actorAlpha * (skillLoc?.shadowFade ?? 1);
      if (shadowAlpha > 0.01) {
        this.drawCastShadow(drawX, groundY, Math.max(0, groundY - drawY), height, 0, light, shadowAlpha, hd, width, true, dynLight, true);
      }

      const dx = Math.round(drawX - HERO_RIG_FRAME.pivotX);
      const dy = Math.round(drawY - HERO_RIG_FRAME.footY);
      let lighting = null;
      if (hd) {
        const ambTop = parseCssRgba01(light.ambientTop);
        const ambBot = parseCssRgba01(light.ambientBot);
        const keyCol = parseCssRgba01(light.keyColor);
        const shadeCol = parseCssRgba01(light.shadeColor);
        const outFloor = light.outlineFloor ? parseCssRgba01(light.outlineFloor) : [0, 0, 0, 1];
        const halfW = Math.max(18, Math.round(width * 0.55));
        const elLight = this._frameElementLight;
        const elPower = elLight ? (elLight.intensity ?? elLight.heat ?? 0) : 0;
        let elTint = [0, 0, 0, 0];
        if (alive && elLight && elPower > 0.04 && elLight.tintColor) {
          const dist = Math.abs(drawX - elLight.x);
          const prox = Math.max(0.24, Math.min(1.0, 1 - dist / (elLight.radius ?? 280)));
          const tintA = Math.min(0.14, (0.10 * elPower + (elLight.flash ?? 0) * 0.08) * (elLight.flicker ?? 1) * prox);
          if (tintA > 0.015) {
            const [tr, tg, tb] = elLight.tintColor;
            elTint = [tr / 255, tg / 255, tb / 255, tintA];
          }
        }
        // Match CPU applyActorLighting 1:1: CPU's soft-light pass fills rimBuf alpha across the box so rimEdgeBuf
        // never paints a solid bright 1-2px rim over the hero's 1px #080616 outline. Keep rimAtop/rimAdd at 0 here.
        const rimOx = 0;
        const rimOy = 0;
        const rimAtop = 0;
        const rimAdd = 0;
        const rimColor = [0, 0, 0];
        lighting = {
          topY: (drawY - height - 2) - dy,
          botY: (drawY + 4) - dy,
          ambientTop: [ambTop[0], ambTop[1], ambTop[2]],
          ambientBot: [ambBot[0], ambBot[1], ambBot[2]],
          keyCenter: [drawX - dx, (drawY - height * 0.5) - dy],
          keyVec: [light.keyDir[0] * halfW, light.keyDir[1] * height * 0.5],
          keyColor: keyCol,
          shadeColor: shadeCol,
          elTint,
          rimOffset: [rimOx, rimOy],
          rimColor,
          rimAtop,
          rimAdd,
          outlineFloor: [outFloor[0], outFloor[1], outFloor[2]],
        };
      }

      let overlay = null;
      if (hitFlashSpec) overlay = [1, 248 / 255, 218 / 255, 0.86];
      else if (hitFlash) overlay = [1, 118 / 255, 82 / 255, 0.56];

      let hasParryOverlay = false;
      if (alive) {
        const sinceWarn = now - (unit.parryWarnAt ?? -10);
        const isParryWarn = sinceWarn >= 0 && sinceWarn < (0.20 * GAME_TIME_SCALE);
        const isParrying = (unit.parryUntil ?? -10) > now;
        const sinceParryOk = now - (unit.parrySucceededAt ?? -10);
        const isParryOkFlash = sinceParryOk >= 0 && sinceParryOk < (0.22 * GAME_TIME_SCALE);
        if (isParryOkFlash || isParrying || isParryWarn) {
          hasParryOverlay = true;
          if (isParryOkFlash) {
            overlay = [1, 240 / 255, 152 / 255, 0.72 * (1 - sinceParryOk / (0.22 * GAME_TIME_SCALE))];
            this.actorGlows?.push({ x: drawX, y: drawY - height * 0.52, radius: 28, rgb: [255, 230, 118], alpha: 0.34 });
          } else if (isParrying) {
            overlay = [182 / 255, 232 / 255, 1, 0.36];
            this.actorGlows?.push({ x: drawX, y: drawY - height * 0.50, radius: 22, rgb: [164, 228, 255], alpha: 0.22 });
          } else {
            const pulse = 0.58 + 0.24 * Math.sin((sinceWarn / (0.20 * GAME_TIME_SCALE)) * Math.PI);
            overlay = [1, 36 / 255, 44 / 255, pulse];
            this.actorGlows?.push({ x: drawX, y: drawY - height * 0.50, radius: 24, rgb: [255, 48, 56], alpha: 0.30 });
          }
        }
      }
      if (spawnAge >= 0 && spawnAge < 0.26 && motion) {
        overlay = [248 / 255, 134 / 255, 212 / 255, 0.62 * (1 - spawnAge / 0.26)];
      }

      const isAtbReady = Boolean(alive && !unit.cast && unit.atb >= 1);
      const isSelectedHero = Boolean(isAtbReady && battle.activeId === unit.id && battle.interactive && !battle.auto);
      const isOtherReadyHero = Boolean(isAtbReady && !isSelectedHero);
      const showReadyOutline = Boolean((isSelectedHero || isOtherReadyHero) && !hasParryOverlay && !hitFlash && !hitFlashSpec);
      let atb = null;
      if (showReadyOutline) {
        const nowSec = performance.now() * 0.001;
        const breathRaw = 0.5 + 0.5 * Math.sin(nowSec * (isSelectedHero ? 2.6 : 2.1) + (isSelectedHero ? 0 : ux * 0.035));
        const atbBreath = motion ? breathRaw * breathRaw * (3 - 2 * breathRaw) : 0.65;
        const sweepPhase = motion
          ? ((nowSec * (isSelectedHero ? 0.75 : 0.55) + (isSelectedHero ? 0 : ux * 0.01)) % 1)
          : 0.42;
        atb = {
          col: isSelectedHero ? [232 / 255, 244 / 255, 1] : [245 / 255, 184 / 255, 46 / 255],
          glintCol: isSelectedHero ? [1, 1, 1] : [1, 243 / 255, 168 / 255],
          glintA: isSelectedHero ? 1.0 : 0.95,
          breath: atbBreath,
          sweep: sweepPhase,
          coreA: isSelectedHero ? (0.06 + 0.19 * atbBreath) : (0.05 + 0.17 * atbBreath),
          popA: isSelectedHero ? (0.010 + 0.050 * atbBreath) : (0.008 + 0.042 * atbBreath),
          diagA: isSelectedHero ? (0.010 + 0.040 * atbBreath) : (0.008 + 0.034 * atbBreath),
          card2A: isSelectedHero ? (0.006 + 0.024 * atbBreath) : (0.005 + 0.020 * atbBreath),
          knightA: isSelectedHero ? (0.002 + 0.010 * atbBreath) : (0.002 + 0.008 * atbBreath),
          gradBox: [drawX - 28 - dx, drawY - height - 6 - dy, drawX + 28 - dx, drawY + 4 - dy],
        };
      }

      const heroRes = gpuHero.renderHeroToStage({
        renderer: this,
        rigParts: this.assets.heroRig.parts,
        unit,
        clipName: heroClip.name,
        clipTime: heroClip.time,
        wallTime,
        phaseShift: heroClip.phase ?? 0,
        fxOn: motion,
      }, {
        x: drawX,
        y: drawY,
        alpha: actorAlpha,
        lightScale: (motion && alive) ? 1 : 0,
        cam: this.frameCam,
        pilferSlice: skillLoc?.pilferSlice ?? 0,
        lighting,
        overlay,
        atb,
      });
      if (this.actorGlows && heroRes?.bloom && alive) {
        this.actorGlows.push({
          x: drawX + heroRes.bloom.x,
          y: drawY + heroRes.bloom.y,
          radius: heroRes.bloom.radius,
          rgb: heroRes.bloom.rgb,
          alpha: heroRes.bloom.alpha,
        });
      }
      renderedDirectGpu = true;
    } else if (!hero && koDissolve <= 0) {
      const gpuMob = this.getGpuMobRenderer();
      if (gpuMob) {
        const mobCfg = useMobRig ? this.assets.mobs.manifest[unit.sprite] : null;
        const mobParts = useMobRig ? this.assets.mobs.parts[unit.sprite] : null;
        const mobReady = Boolean(mobCfg && mobParts && !mobCfg.layers.some((layer) => !Object.hasOwn(mobParts, layer)));
        const hasColorize = (Boolean(unit.color) && (unit.tintStrength ?? 0) > 0.005) || Math.abs(unit.hueShift ?? 0) >= 1;
        const mobStyle = mobCfg ? getMobEmberStyle(mobCfg) : 'none';
        const hasChaosFx = Boolean(useMobRig && alive && mobStyle === 'chaos_rift' && motion);
        const canDirectMob = !hasChaosFx && !hasColorize && (!useMobRig || (mobReady && (!mobCfg.pixelfx || mobCfg.pixelfx === 'moss_golem')));
        if (canDirectMob) {
          const mobClip = useMobRig
            ? (motion ? this.pickMobClip(unit, battle, mobCfg) : { name: 'idle', time: 0 })
            : null;
          const footOffset = this.footCache.get(unit.sprite) ?? 0;
          const dynLight = this.computeActorDynamicLight(drawX, groundY + footOffset, height, battle, light, hd);
          const shadowAlpha = actorAlpha * (skillLoc?.shadowFade ?? 1);
          if (shadowAlpha > 0.01) {
            this.drawCastShadow(drawX, groundY, Math.max(0, groundY - drawY), height, footOffset, light, shadowAlpha, hd, width, false, dynLight, true);
          }

          let overlay = null;
          if (hitFlashSpec) overlay = [1, 248 / 255, 218 / 255, 0.85];
          else if (hitFlash) overlay = [1, 104 / 255, 76 / 255, 0.55];
          if (alive && (unit.brokenRemaining ?? 0) > 0) {
            const pulse = motion ? (0.5 + 0.5 * Math.sin(now * 9.0)) : 0.7;
            overlay = [86 / 255, 196 / 255, 245 / 255, 0.14 + 0.10 * pulse];
            this.actorGlows?.push({
              x: drawX,
              y: drawY - height * 0.48,
              radius: unit.boss ? 36 : 22,
              rgb: pulse > 0.5 ? [86, 196, 245] : [230, 184, 76],
              alpha: 0.14 + 0.08 * pulse,
            });
          }
          if (spawnAge >= 0 && spawnAge < 0.26 && motion) {
            overlay = [248 / 255, 134 / 255, 212 / 255, 0.62 * (1 - spawnAge / 0.26)];
          }

          const aura = useMobRig && alive ? mobCfg?.auraFx : null;
          const auraAllowed = aura && (!aura.clips || (mobClip && aura.clips.includes(mobClip.name)));
          const auraFx = auraAllowed ? this.assets.effects?.[aura.effect] : null;
          if (auraFx && (aura.layer ?? 'back') === 'back') {
            const elapsed = motion ? (((now + (ux * 0.017)) * 1000) % auraFx.duration) : 0;
            const frame = auraFx.frames.find((f) => elapsed < f.until) ?? auraFx.frames[0];
            const ax = Math.round(drawX + (aura.offset?.[0] ?? 0) - auraFx.pivot[0]);
            const ay = Math.round(drawY + (aura.offset?.[1] ?? 0) - auraFx.pivot[1]);
            const auraCtx = this.vfxBackCtx ?? ctx;
            auraCtx.save();
            auraCtx.imageSmoothingEnabled = false;
            auraCtx.globalAlpha = (aura.alpha ?? 0.9) * actorAlpha;
            if (aura.additive) auraCtx.globalCompositeOperation = 'lighter';
            auraCtx.drawImage(auraFx.image, frame.x, frame.y, frame.w, frame.h, ax, ay, frame.w, frame.h);
            auraCtx.restore();
            if (this.actorGlows && aura.bloomColor) {
              const pulse = 0.85 + 0.15 * Math.sin(now * 3.8 + ux * 0.1);
              this.actorGlows.push({
                x: drawX + (aura.offset?.[0] ?? 0),
                y: drawY + (aura.offset?.[1] ?? 0) - 4,
                radius: aura.bloomRadius ?? 42,
                rgb: aura.bloomColor,
                alpha: 0.16 * pulse * actorAlpha,
              });
            }
          }

          let mats = null;
          if (useMobRig) {
            const { steppedTime } = this.quantizeMobClip(mobCfg, mobClip.name, mobClip.time);
            const mobLeft = drawX - Math.floor(width / 2);
            const mobTop = drawY - height;
            const destOpts = {
              destX: mobLeft - RIG_PAD,
              destY: mobTop - RIG_PAD,
              destW: width + RIG_PAD * 2,
              destH: height + RIG_PAD * 2,
              cam: this.frameCam,
              alpha: actorAlpha,
              overlay,
            };
            if (mobCfg.pixelfx === 'moss_golem') {
              const res = gpuMob.renderMossGolemToStage({
                renderer: this,
                cfg: mobCfg,
                parts: mobParts,
                clipName: mobClip.name,
                clipTime: steppedTime,
                wallTime: motion ? battle.now * (1 / GAME_TIME_SCALE) + (unit.x || 0) * 0.037 : 0,
                visible: null,
                fxOn: motion,
                pad: RIG_PAD,
                left: mobLeft,
                top: mobTop,
                scale: this.arenaScale,
              }, { ...destOpts, alive });
              mats = res?.mats ?? null;
            } else {
              mats = this.solveMobBones(mobCfg, mobClip.name, steppedTime);
              gpuMob.renderMobPoseToStage(mobCfg, mobParts, mats, null, RIG_PAD, this.arenaScale, destOpts);
            }
            if (alive && mobCfg.embers?.length && motion && mats) {
              const [cMain, cBright] = mobCfg.emberColor ?? ['#ff8833', '#ffe494'];
              const emberRgb = hexToRgb(cMain);
              const pushGlow = this.actorGlows ? (glow) => this.actorGlows.push(glow) : undefined;
              const drawPx = (px, py, pw, ph, color, alpha = 1) => {
                if (alpha <= 0.02) return;
                if (alpha < 0.99) {
                  ctx.save();
                  ctx.globalAlpha *= alpha;
                  this.rect(px, py, pw, ph, color);
                  ctx.restore();
                } else {
                  this.rect(px, py, pw, ph, color);
                }
              };
              const isChaosAttack = mobStyle === 'chaos_rift' && !['idle', 'charge', 'hurt', 'death'].includes(mobClip.name);
              for (let ei = 0; ei < mobCfg.embers.length; ei++) {
                const em = mobCfg.embers[ei];
                const [ex0, ey0] = em.pos ?? em;
                const m = em.bone && mats[em.bone] ? mats[em.bone] : [1, 0, 0, 1, 0, 0];
                const wx = mobLeft + m[0] * ex0 + m[2] * ey0 + m[4];
                const wy = mobTop + m[1] * ex0 + m[3] * ey0 + m[5];
                paintMobAmbientFx({
                  style: mobStyle,
                  wx,
                  wy,
                  now: battle.now * 2,
                  ei,
                  boss: !!unit.boss,
                  enraged: !!(unit.enraged || unit.cast?.inferno),
                  charging: mobClip.name === 'charge' || isChaosAttack,
                  cMain,
                  cBright,
                  emberRgb,
                  rect: drawPx,
                  pushGlow,
                });
              }
            }
          } else if (image) {
            gpuMob.renderStaticSpriteToStage(image, {
              destX: drawX - Math.floor(width / 2),
              destY: drawY - height,
              destW: image.width,
              destH: height,
              cam: this.frameCam,
              alpha: actorAlpha,
              overlay,
            });
          }
          renderedDirectGpu = true;
        }
      }
    }

    if (!renderedDirectGpu) {
    // Render crisp actor into scratch buffer so we can project its real silhouette shadow + apply HD-2D rim/air lighting
    this.ensureLightBuffers();
    const s = useHeroLayer ? 1 : this.arenaScale;
    const aBuf = useHeroLayer ? this.heroActorBuf : this.actorBuf;
    const aCtx = useHeroLayer ? this.heroActorCtx : this.actorCtx;
    const prevCtx = this.ctx;
    const glowStart = this.actorGlows?.length ?? 0;
    aCtx.save();
    aCtx.setTransform(s, 0, 0, s, 0, 0);
    aCtx.globalCompositeOperation = 'source-over';
    aCtx.clearRect(0, 0, BUF_W, BUF_H);
    aCtx.imageSmoothingEnabled = false;
    this.ctx = aCtx;
    const mobCfg = useMobRig ? this.assets.mobs.manifest[unit.sprite] : null;
    const mobClip = useMobRig
      ? (motion ? this.pickMobClip(unit, battle, mobCfg) : { name: 'idle', time: 0 })
      : null;
    this.pendingMobGlow = null;
    this.pendingHeroGlow = null;
    if (useHeroRig) {
      const heroClip = motion
        ? this.pickHeroRigClip(unit, battle)
        : { name: alive ? 'idle' : 'ko', time: alive ? 0 : 10, phase: 0 };
      this.drawHeroRig(unit, battle, BUF_AX, BUF_AY, heroClip, motion);
    }
    else if (useDoll) this.drawDoll(unit, battle, BUF_AX, BUF_AY);
    else if (useMobRig) {
      this.drawMobRig(unit, battle, BUF_AX - Math.floor(width / 2), BUF_AY - height, {
        clip: mobClip,
        deferGlow: true,
      });
    }
    else aCtx.drawImage(image, BUF_AX - Math.floor(width / 2), BUF_AY - height, image.width, height);
    this.ctx = prevCtx;
    aCtx.restore();

    if (this.actorGlows && this.actorGlows.length > glowStart) {
      const ox = drawX - BUF_AX;
      const oy = drawY - BUF_AY;
      for (let i = glowStart; i < this.actorGlows.length; i++) {
        this.actorGlows[i].x += ox;
        this.actorGlows[i].y += oy;
      }
    }

    // 1) Octopath-style soft projected ground shadow + grounded boot contact occlusion
    const footKey = useHeroRig ? (alive ? 'herorig_' + unit.id : 'herorig_ko') : useDoll ? (alive ? 'doll' : 'doll_ko') : unit.sprite;
    const footOffset = useHeroRig ? 0 : this.measureFootOffset(footKey, useHeroLayer);
    const dynLight = this.computeActorDynamicLight(drawX, groundY + footOffset, height, battle, light, hd);
    const shadowAlpha = (koDissolve > 0
      ? (unit.boss ? Math.max(0, 1 - Math.max(0, koDissolve - 0.10) / 0.45) : Math.max(0, 1 - koDissolve * 1.45))
      : actorAlpha) * (skillLoc?.shadowFade ?? 1);
    if (shadowAlpha > 0.01) {
      this.drawCastShadow(drawX, groundY, Math.max(0, groundY - drawY), height, footOffset, light, shadowAlpha, hd, width, useHeroLayer, dynLight);
    }

    // 2) Black-preserving multiply + soft-light character lighting (heroes only; mobs render pure original art + hit-flash/KO dissolve)
    let finalSprite = aBuf;
    const lightW = useHeroRig ? 86 : width;
    const lightH = useHeroRig ? 74 : height;
    const koOpts = koDissolve > 0 ? { boss: Boolean(unit.boss), stage: battle.stage } : null;
    if (hero && hd) {
      finalSprite = this.applyActorLighting(drawX, groundY, lightW, lightH, light, alive, hitFlash, hitFlashSpec, koDissolve, koOpts, useHeroLayer, dynLight, false);
    } else if (koDissolve > 0) {
      finalSprite = this.applyActorLighting(drawX, groundY, lightW, lightH, light, alive, hitFlash, hitFlashSpec, koDissolve, koOpts, useHeroLayer, dynLight, !hero);
    } else {
      if (hero) {
        const elLight = this._frameElementLight;
        const elPower = elLight ? (elLight.intensity ?? elLight.heat ?? 0) : 0;
        if (alive && elLight && elPower > 0.04) {
          const dist = Math.abs(drawX - elLight.x);
          const radius = elLight.radius ?? 280;
          const prox = Math.max(0.24, Math.min(1.0, 1 - dist / radius));
          const flash = elLight.flash ?? 0;
          const flicker = elLight.flicker ?? 1;
          const rimAlpha = Math.min(0.58, (0.38 * elPower + flash * 0.30) * flicker * prox);
          if (rimAlpha > 0.03) {
            aCtx.save();
            aCtx.setTransform(s, 0, 0, s, 0, 0);
            aCtx.globalCompositeOperation = 'source-atop';
            const [r1, g1, b1] = elLight.rimColor ?? elLight.rgb1 ?? [255, 138, 42];
            aCtx.fillStyle = `rgba(${r1}, ${g1}, ${b1}, ${rimAlpha.toFixed(3)})`;
            aCtx.fillRect(0, 0, BUF_W, BUF_H);
            aCtx.restore();
          }
        }
      }
      if (hitFlashSpec || hitFlash) {
        aCtx.save();
        aCtx.setTransform(s, 0, 0, s, 0, 0);
        aCtx.globalCompositeOperation = 'source-atop';
        aCtx.fillStyle = hitFlashSpec ? 'rgba(255, 248, 218, 0.85)' : 'rgba(255, 104, 76, 0.55)';
        aCtx.fillRect(0, 0, BUF_W, BUF_H);
        aCtx.restore();
      }
    }

    // 2.2) Guard Parry visual feedback: 0.20s red incoming-attack flash, active parry stance sheen, golden deflect flash
    let hasParryOverlay = false;
    if (hero && alive) {
      const sinceWarn = now - (unit.parryWarnAt ?? -10);
      const isParryWarn = sinceWarn >= 0 && sinceWarn < (0.20 * GAME_TIME_SCALE);
      const isParrying = (unit.parryUntil ?? -10) > now;
      const sinceParryOk = now - (unit.parrySucceededAt ?? -10);
      const isParryOkFlash = sinceParryOk >= 0 && sinceParryOk < (0.22 * GAME_TIME_SCALE);
      if (isParryOkFlash || isParrying || isParryWarn) {
        hasParryOverlay = true;
        const fCtx = finalSprite.getContext('2d');
        fCtx.save();
        fCtx.setTransform(1, 0, 0, 1, 0, 0);
        fCtx.globalCompositeOperation = 'source-atop';
        if (isParryOkFlash) {
          const a = 0.72 * (1 - sinceParryOk / (0.22 * GAME_TIME_SCALE));
          fCtx.fillStyle = `rgba(255, 240, 152, ${a.toFixed(3)})`;
        } else if (isParrying) {
          fCtx.fillStyle = 'rgba(182, 232, 255, 0.36)';
        } else {
          // Crisp vivid red telegraph flash (0.20s real time)
          const pulse = 0.58 + 0.24 * Math.sin((sinceWarn / (0.20 * GAME_TIME_SCALE)) * Math.PI);
          fCtx.fillStyle = `rgba(255, 36, 44, ${pulse.toFixed(3)})`;
        }
        fCtx.fillRect(0, 0, finalSprite.width, finalSprite.height);
        fCtx.restore();
        if (this.actorGlows) {
          if (isParryOkFlash) {
            this.actorGlows.push({ x: drawX, y: drawY - height * 0.52, radius: 28, rgb: [255, 230, 118], alpha: 0.34 });
          } else if (isParrying) {
            this.actorGlows.push({ x: drawX, y: drawY - height * 0.50, radius: 22, rgb: [164, 228, 255], alpha: 0.22 });
          } else if (isParryWarn) {
            this.actorGlows.push({ x: drawX, y: drawY - height * 0.50, radius: 24, rgb: [255, 48, 56], alpha: 0.30 });
          }
        }
      }
    }

    if (!hero && alive && (unit.brokenRemaining ?? 0) > 0) {
      const fCtx = finalSprite.getContext('2d');
      const pulse = motion ? (0.5 + 0.5 * Math.sin(now * 9.0)) : 0.7;
      fCtx.save();
      fCtx.setTransform(1, 0, 0, 1, 0, 0);
      fCtx.globalCompositeOperation = 'source-atop';
      fCtx.fillStyle = `rgba(86, 196, 245, ${(0.14 + 0.10 * pulse).toFixed(3)})`;
      fCtx.fillRect(0, 0, finalSprite.width, finalSprite.height);
      fCtx.restore();
      if (this.actorGlows) {
        this.actorGlows.push({
          x: drawX,
          y: drawY - height * 0.48,
          radius: unit.boss ? 36 : 22,
          rgb: pulse > 0.5 ? [86, 196, 245] : [230, 184, 76],
          alpha: 0.14 + 0.08 * pulse,
        });
      }
    }

    if (spawnAge >= 0 && spawnAge < 0.26 && motion) {
      const flashA = 0.62 * (1 - spawnAge / 0.26);
      const fCtx = finalSprite.getContext('2d');
      fCtx.save();
      fCtx.setTransform(1, 0, 0, 1, 0, 0);
      fCtx.globalCompositeOperation = 'source-atop';
      fCtx.fillStyle = `rgba(248, 134, 212, ${flashA.toFixed(3)})`;
      fCtx.fillRect(0, 0, finalSprite.width, finalSprite.height);
      fCtx.restore();
    }

    // 2.3) ATB-ready / Selected hero crisp 1px outer silhouette shining outline (drawn behind finalSprite)
    const isAtbReady = Boolean(hero && alive && !unit.cast && unit.atb >= 1 && koDissolve <= 0);
    const isSelectedHero = Boolean(isAtbReady && battle.activeId === unit.id && battle.interactive && !battle.auto);
    const isOtherReadyHero = Boolean(isAtbReady && !isSelectedHero);
    const showReadyOutline = Boolean((isSelectedHero || isOtherReadyHero) && !hasParryOverlay && !hitFlash && !hitFlashSpec);
    let atbBreath = 0;
    if (showReadyOutline) {
      const nowSec = performance.now() * 0.001;
      const breathRaw = 0.5 + 0.5 * Math.sin(nowSec * (isSelectedHero ? 2.6 : 2.1) + (isSelectedHero ? 0 : ux * 0.035));
      atbBreath = motion ? breathRaw * breathRaw * (3 - 2 * breathRaw) : 0.65;
      const maskCtx = this.outlineMaskCtx;
      const olCtx = this.outlineCtx;
      // Build solid silhouette in base outline color at native 1:1 battle pixel resolution
      maskCtx.save();
      maskCtx.setTransform(1, 0, 0, 1, 0, 0);
      maskCtx.imageSmoothingEnabled = false;
      maskCtx.globalCompositeOperation = 'source-over';
      maskCtx.clearRect(0, 0, BUF_W, BUF_H);
      maskCtx.drawImage(finalSprite, 0, 0, BUF_W * s, BUF_H * s, 0, 0, BUF_W, BUF_H);
      maskCtx.globalCompositeOperation = 'source-in';
      maskCtx.fillStyle = isSelectedHero ? '#e8f4ff' : '#f5b82e';
      maskCtx.fillRect(0, 0, BUF_W, BUF_H);
      maskCtx.restore();

      // Dilate by 1px in 4 cardinal directions, cut out interior, then apply traveling specular glint strictly to the 1px ring
      olCtx.save();
      olCtx.setTransform(1, 0, 0, 1, 0, 0);
      olCtx.imageSmoothingEnabled = false;
      olCtx.globalCompositeOperation = 'source-over';
      olCtx.clearRect(0, 0, BUF_W, BUF_H);
      olCtx.drawImage(this.outlineMaskBuf, -1, 0);
      olCtx.drawImage(this.outlineMaskBuf, 1, 0);
      olCtx.drawImage(this.outlineMaskBuf, 0, -1);
      olCtx.drawImage(this.outlineMaskBuf, 0, 1);

      olCtx.globalCompositeOperation = 'destination-out';
      olCtx.drawImage(finalSprite, 0, 0, BUF_W * s, BUF_H * s, 0, 0, BUF_W, BUF_H);

      const sweepPhase = motion
        ? ((nowSec * (isSelectedHero ? 0.75 : 0.55) + (isSelectedHero ? 0 : ux * 0.01)) % 1)
        : 0.42;
      const sx0 = BUF_AX - 28;
      const sx1 = BUF_AX + 28;
      const sy0 = BUF_AY - height - 6;
      const sy1 = BUF_AY + 4;
      const grad = olCtx.createLinearGradient(sx0, sy0, sx1, sy1);
      const c0 = clamp(sweepPhase - 0.18, 0, 1);
      const c1 = clamp(sweepPhase, 0, 1);
      const c2 = clamp(sweepPhase + 0.18, 0, 1);
      const glintCol = isSelectedHero ? 'rgba(255, 255, 255, 1)' : 'rgba(255, 243, 168, 0.95)';
      const glintZero = isSelectedHero ? 'rgba(255, 255, 255, 0)' : 'rgba(255, 243, 168, 0)';
      grad.addColorStop(0, glintZero);
      if (c0 > 0) grad.addColorStop(c0, glintZero);
      grad.addColorStop(c1, glintCol);
      if (c2 < 1) grad.addColorStop(c2, glintZero);
      grad.addColorStop(1, glintZero);
      olCtx.globalCompositeOperation = 'source-atop';
      olCtx.fillStyle = grad;
      olCtx.fillRect(0, 0, BUF_W, BUF_H);
      olCtx.restore();
    }

    // 2.5) Optional looping PixelFX mob floor/back aura (e.g., Moss Golem's rune circle during Charge)
    const aura = useMobRig && alive ? mobCfg?.auraFx : null;
    const auraAllowed = aura && (!aura.clips || (mobClip && aura.clips.includes(mobClip.name)));
    const auraFx = auraAllowed ? this.assets.effects?.[aura.effect] : null;
    if (auraFx && (aura.layer ?? 'back') === 'back') {
      const elapsed = motion ? (((now + (ux * 0.017)) * 1000) % auraFx.duration) : 0;
      const frame = auraFx.frames.find((f) => elapsed < f.until) ?? auraFx.frames[0];
      const ax = Math.round(drawX + (aura.offset?.[0] ?? 0) - auraFx.pivot[0]);
      const ay = Math.round(drawY + (aura.offset?.[1] ?? 0) - auraFx.pivot[1]);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.globalAlpha = (aura.alpha ?? 0.9) * actorAlpha;
      if (aura.additive) ctx.globalCompositeOperation = 'lighter';
      ctx.drawImage(auraFx.image, frame.x, frame.y, frame.w, frame.h, ax, ay, frame.w, frame.h);
      ctx.restore();
      if (this.actorGlows && aura.bloomColor) {
        const pulse = 0.85 + 0.15 * Math.sin(now * 3.8 + ux * 0.1);
        this.actorGlows.push({
          x: drawX + (aura.offset?.[0] ?? 0),
          y: drawY + (aura.offset?.[1] ?? 0) - 4,
          radius: aura.bloomRadius ?? 42,
          rgb: aura.bloomColor,
          alpha: 0.16 * pulse * actorAlpha,
        });
      }
    }

    // 3) Blit crisp lit actor at exact integer coordinates (+ 1px ATB-ready shining outline behind sprite + deferred additive PixelFX glow overlay!)
    outCtx.save();
    outCtx.imageSmoothingEnabled = false;
    const dstX = Math.round(drawX - BUF_AX);
    const dstY = Math.round(drawY - BUF_AY);
    if (showReadyOutline) {
      outCtx.save();
      // Core 1px outline (true ~48%/42% combined peak opacity after additive halo, breathing down to ~10%/8%)
      outCtx.globalAlpha = actorAlpha * (isSelectedHero ? (0.06 + 0.19 * atbBreath) : (0.05 + 0.17 * atbBreath));
      outCtx.drawImage(this.outlineBuf, 0, 0, BUF_W, BUF_H, dstX, dstY, BUF_W, BUF_H);

      // Radiant outer glow (additive, drawn strictly behind finalSprite, calibrated so overlapping passes never saturate)
      outCtx.globalCompositeOperation = 'lighter';
      outCtx.globalAlpha = actorAlpha * (isSelectedHero ? (0.010 + 0.040 * atbBreath) : (0.008 + 0.034 * atbBreath));
      outCtx.drawImage(this.outlineMaskBuf, 0, 0, BUF_W, BUF_H, dstX - 1, dstY - 1, BUF_W, BUF_H);
      outCtx.drawImage(this.outlineMaskBuf, 0, 0, BUF_W, BUF_H, dstX + 1, dstY - 1, BUF_W, BUF_H);
      outCtx.drawImage(this.outlineMaskBuf, 0, 0, BUF_W, BUF_H, dstX - 1, dstY + 1, BUF_W, BUF_H);
      outCtx.drawImage(this.outlineMaskBuf, 0, 0, BUF_W, BUF_H, dstX + 1, dstY + 1, BUF_W, BUF_H);

      outCtx.globalAlpha = actorAlpha * (isSelectedHero ? (0.006 + 0.024 * atbBreath) : (0.005 + 0.020 * atbBreath));
      outCtx.drawImage(this.outlineMaskBuf, 0, 0, BUF_W, BUF_H, dstX - 2, dstY, BUF_W, BUF_H);
      outCtx.drawImage(this.outlineMaskBuf, 0, 0, BUF_W, BUF_H, dstX + 2, dstY, BUF_W, BUF_H);
      outCtx.drawImage(this.outlineMaskBuf, 0, 0, BUF_W, BUF_H, dstX, dstY - 2, BUF_W, BUF_H);
      outCtx.drawImage(this.outlineMaskBuf, 0, 0, BUF_W, BUF_H, dstX, dstY + 2, BUF_W, BUF_H);

      outCtx.globalAlpha = actorAlpha * (isSelectedHero ? (0.002 + 0.010 * atbBreath) : (0.002 + 0.008 * atbBreath));
      outCtx.drawImage(this.outlineMaskBuf, 0, 0, BUF_W, BUF_H, dstX - 2, dstY - 1, BUF_W, BUF_H);
      outCtx.drawImage(this.outlineMaskBuf, 0, 0, BUF_W, BUF_H, dstX + 2, dstY - 1, BUF_W, BUF_H);
      outCtx.drawImage(this.outlineMaskBuf, 0, 0, BUF_W, BUF_H, dstX - 2, dstY + 1, BUF_W, BUF_H);
      outCtx.drawImage(this.outlineMaskBuf, 0, 0, BUF_W, BUF_H, dstX + 2, dstY + 1, BUF_W, BUF_H);
      outCtx.drawImage(this.outlineMaskBuf, 0, 0, BUF_W, BUF_H, dstX - 1, dstY - 2, BUF_W, BUF_H);
      outCtx.drawImage(this.outlineMaskBuf, 0, 0, BUF_W, BUF_H, dstX + 1, dstY - 2, BUF_W, BUF_H);
      outCtx.drawImage(this.outlineMaskBuf, 0, 0, BUF_W, BUF_H, dstX - 1, dstY + 2, BUF_W, BUF_H);
      outCtx.drawImage(this.outlineMaskBuf, 0, 0, BUF_W, BUF_H, dstX + 1, dstY + 2, BUF_W, BUF_H);

      // Core 1px additive pop pass
      outCtx.globalAlpha = actorAlpha * (isSelectedHero ? (0.010 + 0.050 * atbBreath) : (0.008 + 0.042 * atbBreath));
      outCtx.drawImage(this.outlineBuf, 0, 0, BUF_W, BUF_H, dstX, dstY, BUF_W, BUF_H);
      outCtx.restore();
    }
    if (skillLoc?.pilferSlice > 0.005) {
      this.drawPilferPhaseSlices(outCtx, finalSprite, BUF_W, BUF_H, BUF_AX, BUF_AY, s, dstX, dstY, skillLoc.pilferSlice, actorAlpha);
    } else {
      outCtx.globalAlpha = actorAlpha;
      outCtx.drawImage(finalSprite, 0, 0, BUF_W * s, BUF_H * s, dstX, dstY, BUF_W, BUF_H);
    }
    if (this.pendingHeroGlow && alive) {
      const hg = this.pendingHeroGlow;
      outCtx.globalCompositeOperation = 'lighter';
      const gx = Math.round(drawX - BUF_AX + hg.x);
      const gy = Math.round(drawY - BUF_AY + hg.y);
      if (hg.sw) {
        outCtx.drawImage(hg.canvas, hg.sx ?? 0, hg.sy ?? 0, hg.sw, hg.sh, gx, gy, hg.sw, hg.sh);
      } else {
        outCtx.drawImage(hg.canvas, gx, gy);
      }
    }
    if (this.pendingMobGlow && alive) {
      ctx.globalCompositeOperation = 'lighter';
      const mg = this.pendingMobGlow;
      const sx = mg.sx ?? 0;
      const sy = mg.sy ?? 0;
      const sw = mg.sw ?? mg.canvas.width;
      const sh = mg.sh ?? mg.canvas.height;
      ctx.drawImage(
        mg.canvas,
        sx, sy, sw, sh,
        Math.round(drawX - BUF_AX + mg.x),
        Math.round(drawY - BUF_AY + mg.y),
        mg.w ?? sw,
        mg.h ?? sh,
      );
    }

    // 3.5) Distinct disintegration particle choreography (Regular Mob vs 8-Second Bottom-to-Top Boss!)
    if (koDissolve > 0.01 && motion) {
      if (unit.boss) {
        const isForest = battle.stage === 'forest';
        const erodeP = clamp((koDissolve - 0.13) / 0.78, 0, 1);
        const burnY = y - erodeP * height;
        const accentHex = isForest ? '#8ef0a8' : '#ff7438';

        // Subtle rising shimmer wisps directly along the ascending burn line (0.14..0.92)
        if (koDissolve > 0.12 && koDissolve < 0.94) {
          const beamEnv = koDissolve < 0.22 ? (koDissolve - 0.12) / 0.10 : koDissolve > 0.86 ? (0.94 - koDissolve) / 0.08 : 1;
          for (let b = 0; b < 5; b++) {
            const rSpan = (b - 2) * (width * 0.16);
            const flicker = 0.45 + 0.55 * Math.sin(koAge * (9 + b * 2.3) + b * 1.9);
            const bx = Math.round(drawX + rSpan + Math.sin(koAge * 4 + b) * 3);
            const bhBeam = Math.round((16 + (b % 3) * 14) * flicker * beamEnv);
            ctx.globalAlpha = 0.38 * flicker * beamEnv;
            ctx.fillStyle = b % 2 === 0 ? '#fff6cf' : accentHex;
            ctx.fillRect(bx, Math.round(burnY - bhBeam), b === 2 ? 2 : 1, bhBeam);
          }
        }

        // Continuous rising stream of 56 pixel embers, dark-rimmed molten chunks & 4-point stars peeling off burnY!
        if (koDissolve > 0.08) {
          const streamCount = 56;
          for (let i = 0; i < streamCount; i++) {
            const r1 = koHash2(i + 13, 31);
            const r2 = koHash2(i + 47, 73);
            const cycleDur = 0.95 + r2 * 0.65; // Real-ish staggered particle lifetime in battle-sec
            const rawCycle = (koAge - 0.16 + r1 * 2.8) / cycleDur;
            if (rawCycle < 0) continue;
            const cycleIdx = Math.floor(rawCycle);
            const local = rawCycle - cycleIdx;
            const spawnAge = koAge - local * cycleDur;
            const spawnDissolve = clamp(spawnAge / koDur, 0, 1);
            // Stop spawning once crown has finished vanishing
            if (spawnDissolve > 0.92) continue;

            const spawnErode = clamp((spawnDissolve - 0.13) / 0.78, 0, 1);
            const spawnY = y - spawnErode * height;
            const rx = koHash2(i + cycleIdx * 17, 53);
            const sway = Math.sin(local * 5.5 + i * 1.3) * (3 + rx * 4) + local * (5 + r2 * 9);
            const px = Math.round(drawX + (rx - 0.5) * width * 0.84 + sway);
            const py = Math.round(spawnY - easeOutCubic(local) * (32 + r2 * 44));
            const alpha = Math.sin(Math.min(1, local * 4) * Math.PI * 0.5) * (1 - local * local);
            if (alpha <= 0.03) continue;

            ctx.globalAlpha = alpha * 0.96;
            if (i % 9 === 0 && local < 0.72) {
              // Crisp 4-point pixel star glint
              ctx.fillStyle = '#fffbe2';
              ctx.fillRect(px - 2, py, 5, 1);
              ctx.fillRect(px, py - 2, 1, 5);
            } else if (i % 7 === 0 && local < 0.55) {
              // Dark-rimmed glowing ash chunk
              ctx.fillStyle = '#1a141e';
              ctx.fillRect(px - 1, py - 1, 3, 3);
              ctx.fillStyle = local < 0.28 ? '#fff4c8' : '#ffb84c';
              ctx.fillRect(px, py, 1, 1);
            } else {
              const sz = local < 0.25 ? 2 : (i % 4 === 0 && local < 0.55 ? 2 : 1);
              ctx.fillStyle = local < 0.24 ? '#fff9dc' : local < 0.58 ? '#ffc258' : accentHex;
              ctx.fillRect(px, py, sz, sz);
            }
          }
        }

        // Phase 3: Final crown star-flare burst when the top of the boss finishes disintegrating (0.88..1.00)
        if (koDissolve > 0.88) {
          const fu = clamp((koDissolve - 0.88) / 0.12, 0, 1);
          const crownY = y - height * 0.90;
          const fa = Math.sin(fu * Math.PI);
          if (fa > 0.02) {
            ctx.globalAlpha = fa * 0.95;
            ctx.fillStyle = '#fffce4';
            const ax = Math.round(fa * 46 + 8);
            const ay = Math.round(fa * 26 + 4);
            ctx.fillRect(Math.round(drawX - ax), Math.round(crownY - 1), ax * 2, 2);
            ctx.fillRect(Math.round(drawX - 1), Math.round(crownY - ay), 2, ay * 2);
          }
          // Final spray of 20 buoyant golden pixel stars
          for (let i = 0; i < 20; i++) {
            const r1 = koHash2(i + 5, 97);
            const r2 = koHash2(i + 29, 43);
            const ang = (i / 20) * Math.PI * 2;
            const dist = easeOutCubic(fu) * (18 + r2 * 44);
            const sx = Math.round(drawX + Math.cos(ang) * dist);
            const sy = Math.round(crownY + Math.sin(ang) * dist * 0.65 - fu * (14 + r1 * 18));
            ctx.globalAlpha = (1 - fu) * 0.95;
            ctx.fillStyle = i % 3 === 0 ? '#fffbe2' : i % 2 === 0 ? '#ffc85c' : accentHex;
            if (i % 4 === 0) {
              ctx.fillRect(sx - 1, sy, 3, 1);
              ctx.fillRect(sx, sy - 1, 1, 3);
            } else {
              ctx.fillRect(sx, sy, fu < 0.45 ? 2 : 1, fu < 0.45 ? 2 : 1);
            }
          }
        }
      } else {
        // Regular Mob: Beat 1 crisp diagonal soul-cleave spark streak (0.00..0.26)
        if (koDissolve < 0.26) {
          const su = koDissolve / 0.26;
          const len = 18 + easeOutCubic(su) * 26;
          const sa = Math.sin(su * Math.PI);
          const sx = drawX;
          const sy = drawY - height * 0.52;
          ctx.globalAlpha = sa * 0.95;
          ctx.strokeStyle = '#fff8d6';
          ctx.lineWidth = su < 0.45 ? 2 : 1;
          ctx.beginPath();
          ctx.moveTo(Math.round(sx - len * 0.7), Math.round(sy + len * 0.38));
          ctx.lineTo(Math.round(sx + len * 0.7), Math.round(sy - len * 0.38));
          ctx.stroke();
        }
        // Regular Mob: 28 swirling ember-ash & soul-motes peeling off the sprite
        const moteCount = 28;
        const seed = Math.round(ux * 3 + uy);
        for (let i = 0; i < moteCount; i++) {
          const r1 = koHash2(i + 11, seed * 7 + 3);
          const r2 = koHash2(i + 37, seed * 13 + 9);
          const startP = 0.08 + r2 * 0.46;
          const local = clamp((koDissolve - startP) / 0.52, 0, 1);
          if (local <= 0 || local >= 1) continue;
          const curl = Math.sin(local * 6.5 + i * 1.4) * (3 + r1 * 5) + local * (6 + r2 * 10);
          const px = Math.round(drawX + (r1 - 0.5) * width * 0.76 + curl);
          const py = Math.round(y - height * (0.14 + r2 * 0.72) - easeOutCubic(local) * (24 + r1 * 28));
          const sz = local < 0.25 ? 2 : (i % 4 === 0 && local < 0.6 ? 2 : 1);
          ctx.globalAlpha = (1 - local * local) * 0.96;
          ctx.fillStyle = local < 0.24 ? '#fff8dc' : local < 0.56 ? '#ffbe5c' : (i % 3 === 0 ? '#9be8c2' : '#d94d34');
          ctx.fillRect(px, py, sz, sz);
        }
      }
    }
    outCtx.restore();
    this.pendingMobGlow = null;
    this.pendingHeroGlow = null;
    }

    if (!alive && !hero) return;
    if (alive) {
      const [bx0, by0] = this.worldToScreen(left, top);
      const [bx1, by1] = this.worldToScreen(left + width, top + height);
      this.bounds.set(unit.id, { x: bx0, y: by0, w: bx1 - bx0, h: by1 - by0 });
    }
    if (this.wide && hero) {
      if (alive && this.frameCurtainAlpha <= 0.35) {
        const barCx = ux + depthShift;
        const barY = uy + 1;
        const [scx, sby] = this.worldToScreen(barCx, barY);
        this.heroBars?.push({
          id: unit.id,
          cx: scx,
          y: sby,
          atbRatio: clamp(unit.cast ? progress : unit.atb, 0, 1),
          phase: unit.atbPhase ?? (unit.cast ? 'cast' : 'attack'),
          parrying: (unit.parryUntil ?? -10) > now,
          active: battle.activeId === unit.id && battle.interactive && !battle.auto,
          ready: !unit.cast && unit.atb >= 1 && unit.hp > 0,
        });
      }
    } else if (this.frameCurtainAlpha <= 0.35) {
      const w = hero ? 34 : unit.boss ? (this.wide ? 74 : 86) : (this.wide ? 42 : 46);
      const barCx = ux + depthShift + enterOffsetX;
      const barY = uy + (hero ? 3 : this.wide ? 5 : 6);
      if (this.wide) {
        const [scx, sby] = this.worldToScreen(barCx, barY);
        this.enemyBars?.push({
          id: unit.id,
          cx: scx,
          y: sby,
          w,
          hpRatio: clamp(unit.hp / unit.maxHp, 0, 1),
          atbRatio: clamp(unit.cast ? progress : unit.atb, 0, 1),
          casting: Boolean(unit.cast),
          phase: unit.atbPhase ?? (unit.cast ? 'cast' : 'attack'),
          boss: Boolean(unit.boss),
          targeted: battle.targetId === unit.id,
          maxPoise: unit.maxPoise ?? 0,
          poise: unit.poise ?? 0,
          brokenRemaining: unit.brokenRemaining ?? 0,
          brokenDuration: unit.brokenDuration ?? 0,
        });
      } else {
        const barX = Math.round(barCx - Math.floor(w / 2));
        this.bar(barX, barY, w, hero ? 3 : 4, unit.hp / unit.maxHp, hero ? PALETTE.hp : PALETTE.enemy);
        if (hero) this.text('HP', barX - 3, barY + 1, 6, '#b9e6ff', 'right');
        this.bar(barX, barY + (hero ? 5 : 7), w, unit.boss ? 2 : 3, unit.cast ? progress : unit.atb,
          unit.cast ? PALETTE.cast : unit.atb >= 1 ? PALETTE.ready : PALETTE.atb);
      }
    }

    if (hero && battle.allyId === unit.id) {
      const color = '#8af0db';
      const hi = '#dcfff6';
      const bobPtr = motion ? Math.round(Math.sin(now * 6) * 1) : 0;
      const topY = clamp(top - 7 + bobPtr, 8, this.viewH - 16);
      const ptrRect = (rx, ry, rw, rh, col) => {
        outCtx.fillStyle = col;
        outCtx.fillRect(Math.round(rx), Math.round(ry), rw, rh);
      };
      ptrRect(x - 4, topY - 1, 9, 2, '#0c0814');
      ptrRect(x - 3, topY + 1, 7, 1, '#0c0814');
      ptrRect(x - 2, topY + 2, 5, 1, '#0c0814');
      ptrRect(x - 1, topY + 3, 3, 1, '#0c0814');
      ptrRect(x, topY + 4, 1, 1, '#0c0814');
      ptrRect(x - 3, topY, 7, 1, hi);
      ptrRect(x - 2, topY + 1, 5, 1, color);
      ptrRect(x - 1, topY + 2, 3, 1, color);
      ptrRect(x, topY + 3, 1, 1, color);
    }
  }

  paintPilferMood(now, hd, targetCtx = null) {
    if (!this.pilferCasts?.length) return;
    const ctx = targetCtx ?? this.vfxBackCtx ?? this.ctx;
    this.pilferCasts = this.pilferCasts.filter((cast) => (now - cast.start) / GAME_TIME_SCALE <= 3.25);
    const smooth = (a, b, v) => {
      const k = clamp((v - a) / (b - a), 0, 1);
      return k * k * (3 - 2 * k);
    };
    for (const cast of this.pilferCasts) {
      const t = (now - cast.start) / GAME_TIME_SCALE;
      if (t < 0 || t > 3.20) continue;
      const ex = cast.tx + (hd && this.hd2d ? this.hd2d.spriteShift(cast.ty) : 0);
      const ey = cast.ty;

      let dim = 0;
      if (t < 0.22) dim = smooth(0.0, 0.22, t) * 0.50;
      else if (t < 2.65) dim = 0.50;
      else dim = (1 - smooth(2.65, 3.20, t)) * 0.50;

      if (dim > 0.005) {
        ctx.fillStyle = `rgba(14, 7, 16, ${dim.toFixed(3)})`;
        ctx.fillRect(0, 0, 480, 270);
        const washK = dim / 0.50;
        const wg = ctx.createRadialGradient(236, 175, 18, 236, 175, 210);
        wg.addColorStop(0, `rgba(128, 20, 68, ${(0.18 * washK).toFixed(3)})`);
        wg.addColorStop(0.55, `rgba(68, 14, 72, ${(0.10 * washK).toFixed(3)})`);
        wg.addColorStop(1, 'rgba(14, 7, 16, 0)');
        ctx.fillStyle = wg;
        ctx.fillRect(0, 0, 480, 270);
      }

      if (t >= 1.34 && t < 1.48) {
        const fu = (t - 1.34) / 0.14;
        const fa = Math.sin(fu * Math.PI) * (1 - fu) * 0.28;
        ctx.fillStyle = `rgba(255, 58, 92, ${fa.toFixed(3)})`;
        ctx.fillRect(0, 0, 480, 270);
      }

      if (t >= 1.34 && t <= 2.30) {
        const dt = t - 1.34;
        const floorFade = dt < 0.08 ? smooth(0, 0.08, dt) : 1 - smooth(0.16, 0.96, dt);
        if (floorFade > 0.01) {
          ctx.save();
          ctx.globalCompositeOperation = 'lighter';
          const gx = ex, gy = ey + 2;
          const grad = ctx.createRadialGradient(gx, gy, 2, gx, gy, 112);
          grad.addColorStop(0, `rgba(255, 48, 82, ${(0.72 * floorFade).toFixed(3)})`);
          grad.addColorStop(0.42, `rgba(205, 16, 52, ${(0.44 * floorFade).toFixed(3)})`);
          grad.addColorStop(1, 'rgba(90, 6, 28, 0)');
          ctx.translate(gx, gy);
          ctx.scale(1.48, 0.34);
          ctx.translate(-gx, -gy);
          ctx.fillStyle = grad;
          ctx.fillRect(gx - 118, gy - 118, 236, 236);
          ctx.restore();
        }
      }
    }
  }

  resolvePilferCastCoords(cast, hd) {
    const battle = this._currentBattle;
    const [ax, ay] = (cast.actor && battle) ? this.unitPos(cast.actor, battle) : [cast.ax, cast.ay];
    const [tx, ty] = (cast.target && battle) ? this.unitPos(cast.target, battle) : [cast.tx, cast.ty];
    const shiftA = hd && this.hd2d ? this.hd2d.spriteShift(ay) : 0;
    const shiftT = hd && this.hd2d ? this.hd2d.spriteShift(ty) : 0;
    const topY = cast.target
      ? (this.spriteTops.get(cast.target) ?? (ty - (cast.enemyH ?? this.unitHeight(cast.target))))
      : (ty - (cast.enemyH ?? 66));
    return {
      casterX: ax + shiftA,
      casterY: ay,
      targetX: tx + shiftT,
      targetY: ty,
      enemyTopY: topY,
    };
  }

  paintPilferBack(now, hd, targetCtx = null) {
    if (!this.pilferCasts?.length) return;
    if (!targetCtx && hd && this.webglVfx?.supported && isWebglVfx('pilfer-fx')) {
      if (!this._gpuAuraEffects) this._gpuAuraEffects = [];
      for (const cast of this.pilferCasts) {
        const t = (now - cast.start) / GAME_TIME_SCALE;
        if (t < 0 || t > 3.20) continue;
        const c = this.resolvePilferCastCoords(cast, hd);
        this._gpuAuraEffects.push({
          name: 'pilfer-fx',
          webglVfx: true,
          start: cast.start,
          seed: cast.seed,
          pilferCoords: c,
        });
      }
      return;
    }
    const useGpu = !targetCtx && hd && this.webglVfx?.supported && this._gpuExtraBack;
    const ctx = targetCtx ?? this.vfxBackCtx ?? this.ctx;
    if (!useGpu) ctx.imageSmoothingEnabled = false;
    for (const cast of this.pilferCasts) {
      const t = (now - cast.start) / GAME_TIME_SCALE;
      if (t < 0 || t > 3.20) continue;
      const c = this.resolvePilferCastCoords(cast, hd);
      const res = renderPilferLive(t, c.casterX, c.casterY, c.targetX, c.targetY, c.enemyTopY, cast.seed);
      if (useGpu) {
        this._gpuExtraBack.push({
          colorCanvas: res.backCanvas,
          lightCanvas: null,
          pivot: [0, 0],
          w: res.w ?? res.backCanvas.width,
          h: res.h ?? res.backCanvas.height,
          x: 0,
          y: 0,
          flip: false,
          scale: 1,
          alpha: 1,
          splitBloom: false,
        });
      } else {
        ctx.drawImage(res.backCanvas, 0, 0);
      }
    }
  }

  paintPilferFront(now, hd, targetCtx = null) {
    if (!this.pilferCasts?.length) return [];
    if (!targetCtx && hd && this.webglVfx?.supported && isWebglVfx('pilfer-fx')) return [];
    const useGpu = !targetCtx && hd && this.webglVfx?.supported && this._gpuExtraFront;
    const ctx = targetCtx ?? this.vfxFrontCtx ?? this.ctx;
    if (!useGpu) ctx.imageSmoothingEnabled = false;
    const bloomList = [];
    for (const cast of this.pilferCasts) {
      const t = (now - cast.start) / GAME_TIME_SCALE;
      if (t < 0 || t > 3.20) continue;
      const c = this.resolvePilferCastCoords(cast, hd);
      const res = renderPilferLive(t, c.casterX, c.casterY, c.targetX, c.targetY, c.enemyTopY, cast.seed);
      if (useGpu) {
        this._gpuExtraFront.push({
          colorCanvas: res.frontCanvas,
          lightCanvas: res.lightCanvas,
          pivot: [0, 0],
          w: res.w ?? res.frontCanvas.width,
          h: res.h ?? res.frontCanvas.height,
          x: 0,
          y: 0,
          flip: false,
          scale: 1,
          alpha: 1,
          splitBloom: true,
        });
      } else {
        ctx.drawImage(res.frontCanvas, 0, 0);
        bloomList.push({
          name: 'pilfer-fx',
          splitBloom: true,
          lightCanvas: res.lightCanvas,
          seed: cast.seed,
          stage: this._currentBattle?.stage ?? 'citadel',
          sheet: { pivot: [0, 0], image: res.frontCanvas },
          frame: { x: 0, y: 0, w: 480, h: 270 },
          flip: false,
          x: 0,
          y: 0,
          elapsed: t,
          duration: 3.20,
          primary: true,
          bloom: FX_BLOOM['pilfer-fx'],
        });
      }
    }
    return bloomList;
  }

  paintStealBanners(now, targetCtx = null) {
    if (!this.stealBanners?.length) return;
    const ctx = targetCtx ?? this.vfxFrontCtx ?? this.ctx;
    const smooth = (a, b, v) => {
      const k = clamp((v - a) / (b - a), 0, 1);
      return k * k * (3 - 2 * k);
    };
    const next = [];
    for (const b of this.stealBanners) {
      const age = (now - b.start) / GAME_TIME_SCALE;
      if (age > 1.43) continue;
      next.push(b);
      if (age < 0) continue;
      const fadeIn = smooth(0.0, 0.12, age);
      const fadeOut = 1 - smooth(1.18, 1.43, age);
      const alpha = fadeIn * fadeOut;
      if (alpha <= 0.04) continue;
      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.font = '600 9px Georgia, serif';
      ctx.textBaseline = 'middle';
      const tw = Math.ceil(ctx.measureText(b.label).width);
      const bw = tw + 26;
      const bh = 16;
      const bx = Math.round(this.viewW / 2 - bw / 2);
      const by = this.wide ? 22 : 18;
      ctx.fillStyle = 'rgba(10, 9, 18, 0.88)';
      ctx.fillRect(bx, by, bw, bh);
      ctx.fillStyle = 'rgba(216, 174, 86, 0.72)';
      ctx.fillRect(bx, by, bw, 1);
      ctx.fillRect(bx, by + bh - 1, bw, 1);
      ctx.fillStyle = '#e8c060';
      ctx.fillRect(bx + 7, by + 6, 4, 4);
      ctx.fillStyle = '#fff6dc';
      ctx.fillRect(bx + 8, by + 7, 2, 2);
      ctx.fillStyle = '#f4ecd8';
      ctx.textAlign = 'left';
      ctx.fillText(b.label, bx + 15, by + Math.round(bh / 2) + 0.5);
      ctx.restore();
    }
    this.stealBanners = next;
  }

  paintSovereignMood(now, hd, targetCtx = null) {
    if (!this.sovereignCasts?.length) return;
    const ctx = targetCtx ?? this.vfxBackCtx ?? this.ctx;
    this.sovereignCasts = this.sovereignCasts.filter((cast) => (now - cast.start) / GAME_TIME_SCALE <= 3.30);
    for (const cast of this.sovereignCasts) {
      const sec = (now - cast.start) / GAME_TIME_SCALE;
      if (sec < 0 || sec > 3.25) continue;
      const ex = cast.x + (hd && this.hd2d ? this.hd2d.spriteShift(cast.y) : 0);
      const ey = cast.y;
      const moodIn = Math.min(1, sec / 0.22);
      const moodOut = sec <= 2.48 ? 1 : Math.max(0, 1 - (sec - 2.48) / 0.72);
      const moodEnv = moodIn * moodOut;
      const flash2 = Math.max(0, 1 - Math.abs(sec - 1.74) / 0.22);
      const darkAlpha = (this._currentBattle?.zone === 'citadel' ? 0.38 : 0.48) * moodEnv;
      if (darkAlpha > 0.01) {
        const vig = ctx.createRadialGradient(220, 165, 65, 240, 135, 310);
        vig.addColorStop(0, `rgba(6, 10, 22, ${(darkAlpha * 0.85).toFixed(3)})`);
        vig.addColorStop(1, `rgba(4, 7, 16, ${Math.min(0.72, darkAlpha * 1.15).toFixed(3)})`);
        ctx.fillStyle = vig;
        ctx.fillRect(0, 0, 480, 270);
      }
      const floorIn = sec >= 1.24 ? Math.min(1, (sec - 1.24) / 0.16) : 0;
      const floorOut = sec <= 2.15 ? 1 : Math.max(0, 1 - (sec - 2.15) / 0.45);
      const floorEnv = floorIn * floorOut;
      if (floorEnv > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const fg = ctx.createRadialGradient(ex + 28, ey - 4, 8, ex + 28, ey - 4, 150);
        const fa = (0.34 * floorEnv + 0.16 * flash2).toFixed(3);
        fg.addColorStop(0, `rgba(255, 196, 72, ${fa})`);
        fg.addColorStop(0.55, `rgba(235, 120, 28, ${(0.18 * floorEnv).toFixed(3)})`);
        fg.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = fg;
        ctx.fillRect(0, 110, 480, 160);
        ctx.restore();
      }
      const shaftAlpha = 0.17 * moodEnv + 0.10 * flash2;
      if (shaftAlpha > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const shafts = [
          [42, 0, 168, 270, 38],
          [148, 0, 272, 270, 52],
          [338, 0, 232, 270, 42],
        ];
        for (const [x0, y0, x1, y1, w] of shafts) {
          const g = ctx.createLinearGradient(x0, y0, x1, y1);
          g.addColorStop(0, `rgba(218, 236, 255, ${shaftAlpha.toFixed(3)})`);
          g.addColorStop(0.7, `rgba(255, 224, 150, ${(shaftAlpha * 0.62).toFixed(3)})`);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.moveTo(x0, y0);
          ctx.lineTo(x0 + w, y0);
          ctx.lineTo(x1 + w * 1.4, y1);
          ctx.lineTo(x1, y1);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }
    }
  }

  paintSpellStageAtmosphere(now, battle, hd, targetCtx = null) {
    const ctx = targetCtx ?? this.vfxBackCtx ?? this.ctx;
    const flameItems = [];
    const lightningItems = [];
    const slashItems = [];
    for (const effect of this.effects) {
      const isFlame = effect.name === 'flame-pillar';
      const isLightning = effect.name === 'sky-judgment' || effect.name === 'volt-orb' || effect.name === 'chain-surge' || effect.name === 'thunder-ring'
        || effect.name === 'spark-jolt-arc' || effect.name === 'thundara-burst' || effect.name === 'overcharge-buff' || effect.name === 'chain-lightning-cast';
      const isSlash = effect.name === 'sword-slash' || effect.name === 'double-slash';
      if (!isFlame && !isLightning && !isSlash) continue;
      const sheet = this.assets.effects[effect.name];
      if (!sheet) { this.assets.ensureEffect?.(effect.name); continue; }
      const elapsedSec = ((now - effect.start) * (ACCELERATION[effect.name] ?? 1));
      const durSec = sheet.duration / 1000;
      if (elapsedSec < 0 || elapsedSec >= durSec) continue;
      const drawX = effect.x + ((!effect.mood || effect.unitAnchored) && hd && this.hd2d ? this.hd2d.spriteShift(effect.y) : 0);
      const item = { name: effect.name, x: drawX, y: effect.y, footY: effect.footY, elapsed: elapsedSec, waveTimes: effect.waveTimes };
      if (isFlame) flameItems.push(item);
      else if (isLightning) lightningItems.push(item);
      else slashItems.push(item);
    }
    const stageId = battle?.stage ?? 'citadel';
    const flameLight = flameItems.length
      ? paintFlameStageAtmosphere(ctx, flameItems, performance.now() * 0.001, stageId)
      : null;
    const lightningLight = lightningItems.length
      ? paintLightningStageAtmosphere(ctx, lightningItems, performance.now() * 0.001, stageId)
      : null;
    const slashLight = slashItems.length
      ? paintSlashStageAtmosphere(ctx, slashItems, stageId)
      : null;
    let bestLight = null;
    for (const cand of [flameLight, lightningLight, slashLight]) {
      if (!cand) continue;
      if (!bestLight || cand.heat > bestLight.heat) bestLight = cand;
    }
    for (const effect of this.effects) {
      if (!effect.webglVfx) continue;
      const realT = (now - effect.start) / GAME_TIME_SCALE;
      const info = getWebglVfxLighting(effect, realT);
      const el = info?.elementLight;
      if (!el) continue;
      const elPow = el.intensity ?? el.heat ?? 0;
      const bestPow = bestLight ? (bestLight.intensity ?? bestLight.heat ?? 0) : 0;
      if (!bestLight || elPow > bestPow) bestLight = el;
    }
    this._frameElementLight = bestLight;
  }

  paintSovereignSwordsAndSparks(now, hd, targetCtx = null, bloomCtx = null) {
    if (!this.sovereignCasts?.length) return;
    const ctx = targetCtx ?? this.vfxFrontCtx ?? this.ctx;
    const bctx = bloomCtx ?? (hd && this.hd2d ? this.hd2d.fctx : null);
    const bScale = bctx ? (bctx.canvas.width / 480) : 2;
    const diagImg = this.assets.vfxImages?.['sovereign-giant-sword-diag'];
    const xlImg = this.assets.vfxImages?.['sovereign-giant-sword-xl'];
    ctx.imageSmoothingEnabled = false;

    for (const cast of this.sovereignCasts) {
      const sec = (now - cast.start) / GAME_TIME_SCALE;
      if (sec < 1.24 || sec > 3.10) continue;
      const ex = cast.x + (hd && this.hd2d ? this.hd2d.spriteShift(cast.y) : 0);
      const ey = cast.y;

      // Beat 3: Diagonal Sovereign Greatsword + 2 Flanking Spectral Echoes (1.24s -> 1.57s)
      if (diagImg && sec >= 1.24 && sec <= 1.57) {
        const ux = -0.3746, uy = 0.9272;
        const tipX = 4, tipY = 112;
        const echoes = [
          { landX: ex - 28, landY: ey + 2, t0: 1.24, tHit: 1.31, tEnd: 1.46 },
          { landX: ex + 26, landY: ey + 2, t0: 1.25, tHit: 1.33, tEnd: 1.48 },
        ];
        for (const e of echoes) {
          if (sec < e.t0 || sec > e.tEnd) continue;
          const fall = Math.min(1, (sec - e.t0) / (e.tHit - e.t0));
          const travel = sec < e.tHit ? 210 * (1 - Math.pow(fall, 1.35)) : 0;
          const fadeOut = sec >= e.tHit ? 1 - (sec - e.tHit) / (e.tEnd - e.tHit) : 1;
          const sc = 0.58;
          const dx = e.landX - ux * travel - tipX * sc;
          const dy = e.landY - uy * travel - tipY * sc;
          const w = Math.round(diagImg.width * sc);
          const h = Math.round(diagImg.height * sc);
          ctx.save();
          ctx.globalAlpha = 0.62 * fadeOut;
          ctx.drawImage(diagImg, Math.round(dx), Math.round(dy), w, h);
          ctx.restore();
          if (bctx) {
            bctx.save();
            bctx.globalCompositeOperation = 'lighter';
            bctx.globalAlpha = 0.28 * fadeOut;
            bctx.drawImage(diagImg, dx * bScale, dy * bScale, w * bScale, h * bScale);
            bctx.restore();
          }
        }

        const landX = ex - 2;
        const landY = ey + 2;
        const tHit1 = 1.34;
        if (sec < tHit1) {
          const fall = Math.min(1, (sec - 1.24) / (tHit1 - 1.24));
          const travel = 230 * (1 - Math.pow(fall, 1.25));
          for (let g = 3; g >= 1; g--) {
            const gFall = Math.max(0, fall - g * 0.075);
            const gTravel = 230 * (1 - Math.pow(gFall, 1.25));
            const gx = Math.round(landX - ux * gTravel - tipX);
            const gy = Math.round(landY - uy * gTravel - tipY);
            ctx.save();
            ctx.globalAlpha = [0, 0.38, 0.22, 0.11][g];
            ctx.drawImage(diagImg, gx, gy);
            ctx.restore();
          }
          const dx = Math.round(landX - ux * travel - tipX);
          const dy = Math.round(landY - uy * travel - tipY);
          ctx.drawImage(diagImg, dx, dy);
          if (bctx) {
            bctx.save();
            bctx.globalCompositeOperation = 'lighter';
            bctx.globalAlpha = 0.34;
            bctx.drawImage(diagImg, dx * bScale, dy * bScale, diagImg.width * bScale, diagImg.height * bScale);
            bctx.restore();
          }
        } else if (sec <= 1.56) {
          const age = sec - tHit1;
          const vib = age < 0.18 ? Math.sin(age * 280) * 2.0 * Math.exp(-age * 14) : 0;
          const shatterFade = sec > 1.53 ? Math.max(0, 1 - (sec - 1.53) / 0.03) : 1;
          const dx = Math.round(landX + vib - tipX);
          const dy = Math.round(landY - tipY);
          ctx.save();
          ctx.globalAlpha = shatterFade;
          ctx.drawImage(diagImg, dx, dy);
          if (age < 0.05 || sec >= 1.53) {
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = sec >= 1.53 ? 0.9 * shatterFade : 0.72 * (1 - age / 0.05);
            ctx.drawImage(diagImg, dx, dy);
          }
          ctx.restore();
          if (bctx) {
            bctx.save();
            bctx.globalCompositeOperation = 'lighter';
            bctx.globalAlpha = 0.38 * shatterFade;
            bctx.drawImage(diagImg, dx * bScale, dy * bScale, diagImg.width * bScale, diagImg.height * bScale);
            bctx.restore();
          }
        }
      }

      // Beat 4: Colossal Sovereign Greatsword XL (116x186, 1.64s -> 2.40s)
      if (xlImg && sec >= 1.64 && sec <= 2.40) {
        const tipX = 57, tipY = 183;
        const landX = ex;
        const landY = ey + 4;
        const tHit2 = 1.74;
        if (sec < tHit2) {
          const fall = Math.min(1, (sec - 1.64) / (tHit2 - 1.64));
          const travel = 260 * (1 - Math.pow(fall, 1.55));
          for (let g = 4; g >= 1; g--) {
            const gFall = Math.max(0, fall - g * 0.065);
            const gTravel = 260 * (1 - Math.pow(gFall, 1.55));
            const gx = Math.round(landX - tipX);
            const gy = Math.round(landY - gTravel - tipY);
            ctx.save();
            ctx.globalAlpha = [0, 0.42, 0.28, 0.16, 0.08][g];
            ctx.drawImage(xlImg, gx, gy);
            ctx.restore();
          }
          const dx = Math.round(landX - tipX);
          const dy = Math.round(landY - travel - tipY);
          ctx.drawImage(xlImg, dx, dy);
          if (bctx) {
            bctx.save();
            bctx.globalCompositeOperation = 'lighter';
            bctx.globalAlpha = 0.42;
            bctx.drawImage(xlImg, dx * bScale, dy * bScale, xlImg.width * bScale, xlImg.height * bScale);
            bctx.restore();
          }
        } else if (sec <= 2.18) {
          const age = sec - tHit2;
          const vib = age < 0.24 ? Math.sin(age * 260) * 2.4 * Math.exp(-age * 10) : 0;
          const dx = Math.round(landX + vib - tipX);
          const dy = Math.round(landY - tipY);
          ctx.drawImage(xlImg, dx, dy);
          if (age < 0.09) {
            ctx.save();
            ctx.globalCompositeOperation = 'lighter';
            ctx.globalAlpha = 0.85 * (1 - age / 0.09);
            ctx.drawImage(xlImg, dx, dy);
            ctx.restore();
          }
          if (bctx) {
            const pulse = 0.38 + 0.12 * Math.sin(age * 18);
            bctx.save();
            bctx.globalCompositeOperation = 'lighter';
            bctx.globalAlpha = pulse;
            bctx.drawImage(xlImg, dx * bScale, dy * bScale, xlImg.width * bScale, xlImg.height * bScale);
            const starX = (landX + vib) * bScale;
            const starY = (landY - 122) * bScale;
            const r = 44 * (bScale / 2);
            const sg = bctx.createRadialGradient(starX, starY, 2, starX, starY, r);
            sg.addColorStop(0, 'rgba(130, 224, 255, 0.65)');
            sg.addColorStop(0.5, 'rgba(255, 224, 112, 0.28)');
            sg.addColorStop(1, 'rgba(0,0,0,0)');
            bctx.fillStyle = sg;
            bctx.fillRect(starX - r, starY - r, r * 2, r * 2);
            bctx.restore();
          }
        } else {
          const u = (sec - 2.18) / 0.22;
          const fade = Math.max(0, 1 - u);
          const lift = Math.round(u * 28);
          const dx = Math.round(landX - tipX);
          const dy = Math.round(landY - lift - tipY);
          const visH = Math.max(1, Math.round(xlImg.height * (1 - u * 0.85)));
          ctx.save();
          ctx.globalAlpha = fade;
          ctx.drawImage(xlImg, 0, 0, xlImg.width, visH, dx, dy, xlImg.width, visH);
          ctx.globalCompositeOperation = 'lighter';
          for (let s = -3; s <= 3; s++) {
            const sx = landX + s * 10;
            const sh = Math.round(38 + (Math.abs(s) % 2) * 24);
            const sy = landY - 30 - lift * (1.2 + Math.abs(s) * 0.15);
            ctx.fillStyle = s % 2 === 0 ? `rgba(255, 246, 190, ${(0.65 * fade).toFixed(2)})` : `rgba(128, 220, 255, ${(0.55 * fade).toFixed(2)})`;
            ctx.fillRect(Math.round(sx), Math.round(sy - sh), 2, sh);
          }
          ctx.restore();
          if (bctx) {
            bctx.save();
            bctx.globalCompositeOperation = 'lighter';
            bctx.globalAlpha = 0.40 * fade;
            bctx.drawImage(xlImg, 0, 0, xlImg.width, visH, dx * bScale, dy * bScale, xlImg.width * bScale, visH * bScale);
            bctx.restore();
          }
        }
      }

      // 240Hz Ember Sparks (1.34s -> 3.05s)
      if (sec >= 1.34 && sec <= 3.05) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        for (const sp of SOVEREIGN_EMBER_SPARKS) {
          const age = sec - sp.t0;
          if (age < 0 || age > sp.dur) continue;
          const u = age / sp.dur;
          const drag = (1 - Math.exp(-2.8 * age)) / 2.8;
          const px = ex + sp.x0 + sp.vx * drag;
          const py = ey + sp.y0 + sp.vy * drag + 16 * age * age;
          const alpha = Math.max(0, 1 - u * u);
          ctx.fillStyle = sp.sapphire
            ? `rgba(128, 224, 255, ${alpha.toFixed(3)})`
            : `rgba(255, 228, 120, ${alpha.toFixed(3)})`;
          ctx.fillRect(Math.round(px), Math.round(py), sp.size, sp.size);
        }
        ctx.restore();
      }
    }
  }

  buildCkLuminousBloomCanvas(colorCanvas, lightCanvas, poolIdx = 0) {
    if (!colorCanvas) return lightCanvas;
    const w = colorCanvas.width, h = colorCanvas.height;
    if (!this._ckBloomPool) this._ckBloomPool = [];
    let slot = this._ckBloomPool[poolIdx];
    if (!slot) {
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      const ctx = c.getContext('2d', { willReadFrequently: true });
      slot = { c, ctx, w, h };
      this._ckBloomPool[poolIdx] = slot;
    } else if (slot.w !== w || slot.h !== h) {
      slot.c.width = w; slot.c.height = h;
      slot.w = w; slot.h = h;
    }
    const cctx = colorCanvas.getContext('2d', { willReadFrequently: true });
    const px = cctx.getImageData(0, 0, w, h).data;
    const lx = lightCanvas ? lightCanvas.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data : null;
    const out = slot.ctx.createImageData(w, h);
    const od = out.data;
    for (let i = 0, n = w * h * 4; i < n; i += 4) {
      const a = px[i + 3];
      const la = lx ? lx[i + 3] : 0;
      if (a === 0 && la === 0) continue;
      if (a > 0) {
        const r = px[i], g = px[i + 1], b = px[i + 2];
        const luma = r > g ? (r > b ? r : b) : (g > b ? g : b);
        const bright = luma > 105 ? Math.min(1, (luma - 105) / 145) : 0;
        const k = Math.max((la / 255) * 0.78, bright * bright * 0.52);
        if (k > 0) {
          od[i] = r;
          od[i + 1] = g;
          od[i + 2] = b;
          od[i + 3] = Math.round(a * k);
        }
      } else if (la > 0) {
        od[i] = lx[i];
        od[i + 1] = lx[i + 1];
        od[i + 2] = lx[i + 2];
        od[i + 3] = la;
      }
    }
    slot.ctx.putImageData(out, 0, 0);
    return slot.c;
  }

  paintEffects(now, hd, layer, targetCtx = null) {
    const ctx = targetCtx ?? (layer === 'back' ? this.vfxBackCtx : this.vfxFrontCtx) ?? this.ctx;
    ctx.imageSmoothingEnabled = false;
    const active = [];
    let ckBloomPoolIdx = 0;
    this.effects = this.effects.filter((effect) => {
      if (effect.webglVfx) {
        if (layer !== 'front') return true;
        const realT = (now - effect.start) / GAME_TIME_SCALE;
        return realT < getWebglVfxDuration(effect.name);
      }
      if ((effect.layer ?? 'front') !== layer) return true;
      const sheet = this.assets.effects[effect.name];
      if (!sheet) { this.assets.ensureEffect?.(effect.name); return false; }
      const elapsed = (now - effect.start) * 1000 * (ACCELERATION[effect.name] ?? 1);
      if (elapsed < 0) return true;
      const maxDurMs = effect.dur != null ? Math.min(sheet.duration, effect.dur * 1000) : sheet.duration;
      if (elapsed >= maxDurMs) return false;
      const fadeOutMs = (effect.fadeOut ?? 0) * 1000;
      const fadeAlpha = fadeOutMs > 0 && elapsed > maxDurMs - fadeOutMs
        ? Math.max(0, Math.min(1, (maxDurMs - elapsed) / fadeOutMs))
        : 1;
      let ex = effect.x, ey = effect.y;
      if (effect.trackActor && this._currentBattle) {
        const [ux, uy] = this.unitPos(effect.trackActor, this._currentBattle);
        const sinceAct = now - (effect.trackActor.actAt ?? -10);
        const realT = sinceAct >= 0 ? sinceAct * (1 / GAME_TIME_SCALE) : -1;
        const loc = realT >= 0 ? this.sampleHeroSkillLocomotion(effect.trackActor, this._currentBattle, ux, uy, realT) : null;
        if (loc) { ex = loc.x; ey = loc.y + (loc.jumpY ?? 0); }
        else { ex = ux; ey = uy; }
      }
      const drawX = ex + ((!effect.mood || effect.unitAnchored) && hd && this.hd2d ? this.hd2d.spriteShift(ey) : 0);
      const drawY = ey;
      const hasTint = (Boolean(effect.color) && (effect.tintStrength ?? 0) > 0.005) || Math.abs(effect.hueShift ?? 0) >= 1;
      const baseBloom = FX_BLOOM[effect.baseName ?? effect.name] ?? DEFAULT_BLOOM;
      if (sheet.livePixelfx) {
        const fxOpts = effect.palette ? { palette: effect.palette } : null;
        const rendered = sheet.splitBloom
          ? renderLivePixelfxSplit(effect.name, elapsed / 1000, effect.seed ?? 1, fxOpts)
          : renderLivePixelfxCanvas(effect.name, elapsed / 1000, effect.seed ?? 1, fxOpts);
        if (!rendered) return false;
        const { canvas, lightCanvas = null, ckBloomCanvas: prebuiltCkBloom = null, pivot, w, h } = rendered;
        const [px, py] = pivot;
        const fxScale = effect.scale ?? 1;
        const tinted = hasTint
          ? colorizeRegion(this, '_fxTintCanvas', canvas, 0, 0, w, h, {
            color: effect.color,
            tintStrength: effect.tintStrength ?? 0,
            hueShift: effect.hueShift ?? 0,
            preserveHotCore: true,
          })
          : null;
        if (!targetCtx && hd && this.webglVfx?.supported) {
          const gpuBucket = layer === 'back' ? this._gpuExtraBack : this._gpuExtraFront;
          if (gpuBucket) {
            gpuBucket.push({
              colorCanvas: tinted ?? canvas,
              lightCanvas,
              pivot,
              w,
              h,
              x: drawX,
              y: drawY,
              flip: Boolean(effect.flip),
              scale: fxScale,
              alpha: fadeAlpha,
              splitBloom: Boolean(sheet.splitBloom),
            });
            if ((effect.baseName ?? effect.name) === 'ancient-magic' && (effect.primary ?? true)) {
              active.push({
                name: 'ancient-magic',
                primary: true,
                elapsed: elapsed / 1000,
                skipBloom: true,
              });
            }
            return true;
          }
        }
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        if (fadeAlpha < 1) ctx.globalAlpha = fadeAlpha;
        ctx.translate(Math.round(drawX), Math.round(drawY));
        if (effect.flip) ctx.scale(-1, 1);
        if (fxScale !== 1) ctx.scale(fxScale, fxScale);
        ctx.drawImage(tinted ?? canvas, -px, -py);
        ctx.restore();
        const ckBloomCanvas = sheet.splitBloom
          ? (tinted
            ? this.buildCkLuminousBloomCanvas(tinted, lightCanvas, ckBloomPoolIdx++)
            : (prebuiltCkBloom ?? this.buildCkLuminousBloomCanvas(canvas, lightCanvas, ckBloomPoolIdx++)))
          : lightCanvas;
        active.push({
          name: effect.baseName ?? effect.name,
          splitBloom: Boolean(sheet.splitBloom && ckBloomCanvas),
          ckBloom: Boolean(sheet.splitBloom),
          lightCanvas: ckBloomCanvas,
          alpha: fadeAlpha,
          scale: fxScale,
          seed: effect.seed ?? 1,
          stage: this._currentBattle?.stage ?? 'citadel',
          sheet: { pivot, image: canvas },
          frame: { x: 0, y: 0, w, h },
          flip: effect.flip,
          x: drawX,
          y: drawY,
          footY: effect.footY,
          actorX: effect.actorX != null ? effect.actorX + (hd && this.hd2d ? this.hd2d.spriteShift(effect.actorY ?? drawY) : 0) : null,
          actorY: effect.actorY,
          elapsed: elapsed / 1000,
          duration: maxDurMs / 1000,
          waveTimes: effect.waveTimes,
          area: Boolean(effect.mood),
          primary: effect.primary ?? true,
          bloom: tintBloomColor(baseBloom, effect.color, effect.tintStrength, effect.hueShift),
        });
        return true;
      }
      const frame = sheet.frames.find((part) => elapsed < part.until);
      if (!frame) return false;
      const [px, py] = sheet.pivot;
      const tinted = hasTint
        ? colorizeRegion(this, '_fxTintCanvas', sheet.image, frame.x, frame.y, frame.w, frame.h, {
          color: effect.color,
          tintStrength: effect.tintStrength ?? 0,
          hueShift: effect.hueShift ?? 0,
          preserveHotCore: true,
        })
        : null;
      ctx.save();
      ctx.translate(Math.round(drawX), Math.round(drawY));
      if (effect.flip) ctx.scale(-1, 1);
      if (tinted) ctx.drawImage(tinted, -px, -py);
      else ctx.drawImage(sheet.image, frame.x, frame.y, frame.w, frame.h, -px, -py, frame.w, frame.h);
      ctx.restore();
      active.push({
        sheet,
        frame,
        flip: effect.flip,
        x: drawX,
        y: drawY,
        elapsed: elapsed / 1000,
        duration: sheet.duration / 1000,
        waveTimes: effect.waveTimes,
        area: Boolean(effect.mood),
        primary: effect.primary ?? true,
        bloom: tintBloomColor(baseBloom, effect.color, effect.tintStrength, effect.hueShift),
      });
      return true;
    });
    return active;
  }

  paintStatusAuras(battle, hd, targetCtx = null) {
    const active = [];
    if (!battle || this.frameCurtainAlpha > 0.35) return active;
    const ctx = targetCtx ?? this.vfxFrontCtx ?? this.ctx;
    ctx.imageSmoothingEnabled = false;
    const realT = (battle.now ?? 0) / GAME_TIME_SCALE;
    const statusMap = [
      ['aegis', 'buff-aegis'],
      ['iceBarrier', 'buff-ice-barrier'],
      ['haste', 'buff-haste'],
      ['regen', 'buff-regen'],
      ['valor', 'buff-valor'],
      ['overcharge', 'buff-overcharge'],
      ['burn', 'debuff-burn'],
      ['shock', 'debuff-shock'],
      ['frostbite', 'debuff-frostbite'],
      ['slow', 'debuff-slow'],
      ['armorBreak', 'debuff-armor-break'],
      ['powerBreak', 'debuff-power-break'],
    ];
    const units = [...(battle.enemies ?? []), ...(battle.heroes ?? [])];
    let poolIdx = 20;
    for (let ui = 0; ui < units.length; ui++) {
      const unit = units[ui];
      if (!unit || unit.hp <= 0) continue;
      let hasAny = false;
      for (let si = 0; si < statusMap.length; si++) {
        if (isActive(unit, statusMap[si][0], battle)) { hasAny = true; break; }
      }
      if (!hasAny) continue;
      const [ux, uy] = this.unitPos(unit, battle);
      const drawX = ux + (hd && this.hd2d ? this.hd2d.spriteShift(uy) : 0);
      const drawY = uy;
      for (let si = 0; si < statusMap.length; si++) {
        const [statusKey, fxName] = statusMap[si];
        if (!isActive(unit, statusKey, battle)) continue;
        if (!targetCtx && hd && this.webglVfx?.supported && isWebglVfx(fxName)) {
          const tLoop = this.reduceMotion.matches ? 0 : (realT + ui * 0.27);
          const dur = Math.max(0.05, getWebglVfxDuration(fxName) || 2.0);
          const loopT = ((tLoop % dur) + dur) % dur;
          if (!this._gpuAuraEffects) this._gpuAuraEffects = [];
          this._gpuAuraEffects.push({
            name: fxName,
            webglVfx: true,
            x: drawX,
            y: drawY,
            anchors: [{ x: drawX, y: drawY, midY: 24, boss: Boolean(unit.boss) }],
            start: (battle.now ?? 0) - loopT * GAME_TIME_SCALE,
            seed: 500 + ui * 13 + si * 7,
            flip: !unit.commands,
            alpha: 0.78,
            scale: 1,
          });
          continue;
        }
        const sheet = this.assets.effects?.[fxName];
        if (!sheet?.livePixelfx) { this.assets.ensureEffect?.(fxName); continue; }
        const tLoop = this.reduceMotion.matches ? 0 : (realT + ui * 0.27);
        const rendered = renderLivePixelfxSplit(fxName, tLoop, 500 + ui * 13 + si * 7);
        if (!rendered?.canvas) continue;
        const { canvas, lightCanvas = null, ckBloomCanvas: prebuiltCkBloom = null, pivot, w, h } = rendered;
        const [px, py] = pivot;
        const flipAura = !unit.commands;
        if (!targetCtx && hd && this.webglVfx?.supported && this._gpuExtraFront) {
          this._gpuExtraFront.push({
            colorCanvas: canvas,
            lightCanvas,
            pivot,
            w,
            h,
            x: drawX,
            y: drawY,
            flip: flipAura,
            scale: 1,
            alpha: 0.78,
            splitBloom: true,
          });
          continue;
        }
        ctx.save();
        ctx.imageSmoothingEnabled = false;
        ctx.translate(Math.round(drawX), Math.round(drawY));
        if (flipAura) ctx.scale(-1, 1);
        ctx.drawImage(canvas, -px, -py);
        ctx.restore();
        const ckBloomCanvas = prebuiltCkBloom ?? this.buildCkLuminousBloomCanvas(canvas, lightCanvas, poolIdx++);
        const baseBloom = FX_BLOOM[fxName] ?? DEFAULT_BLOOM;
        active.push({
          name: fxName,
          splitBloom: Boolean(ckBloomCanvas),
          ckBloom: true,
          lightCanvas: ckBloomCanvas,
          alpha: 0.78,
          scale: 1,
          seed: 500 + ui * 13 + si * 7,
          stage: battle.stage ?? 'citadel',
          sheet: { pivot, image: canvas },
          frame: { x: 0, y: 0, w, h },
          flip: flipAura,
          x: drawX,
          y: drawY,
          elapsed: tLoop,
          duration: (sheet.duration ?? 2000) / 1000,
          area: false,
          primary: false,
          bloom: baseBloom,
        });
      }
    }
    return active;
  }

  paintExposedLabels(targetCtx = null) {
    if (!this.enemyBars?.length) return;
    const ctx = targetCtx ?? this.vfxFrontCtx ?? this.ctx;
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    for (const bar of this.enemyBars) {
      if (bar.boss || (bar.maxPoise ?? 0) <= 0 || (bar.brokenRemaining ?? 0) <= 0) continue;
      const x = Math.round(clamp(bar.cx, 30, this.viewW - 30));
      const y = Math.round(clamp(bar.y + 14, 10, this.viewH - 8));
      drawPixelText(ctx, 'EXPOSED', x, y, {
        set: 'small',
        palette: 'weakTag',
        align: 'center',
        scale: 1,
        tracking: 3,
      });
    }
    ctx.restore();
  }

  paintPopups(now, battle, hd = false, targetCtx = null) {
    const ctx = targetCtx ?? this.vfxFrontCtx ?? this.ctx;
    ctx.imageSmoothingEnabled = false;
    const reduce = this.reduceMotion.matches;
    const panX = Math.round(this.frameCam?.panX ?? 0);
    const panY = Math.round(this.frameCam?.panY ?? 0);
    const drawOne = (popup) => {
      if (popup.total) return false;
      const { target, start, offsetX = 0, offsetY = 0 } = popup;
      const elapsed = now - start;
      if (elapsed < 0) return true;
      const [tx, ty] = this.unitPos(target, battle);
      const shift = hd && this.hd2d ? this.hd2d.spriteShift(ty) : 0;
      const x = Math.round(clamp(tx + shift + offsetX - panX, 34, this.viewW - 34));
      const y = Math.round(clamp(ty - (target.boss ? 42 : 26) - offsetY - panY, 30, this.viewH - 26));
      return drawAnimatedPopup(ctx, { ...popup, isHeroTarget: Boolean(target.commands) }, elapsed, x, y, reduce);
    };
    this.popups = this.popups.filter(drawOne);
  }

  cutIn(battle) {
    const prevCtx = this.ctx;
    const outCtx = this.vfxFrontCtx ?? prevCtx;
    this.ctx = outCtx;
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
    outCtx.save();
    if (this.vfxFrontCtx) {
      outCtx.setTransform(1, 0, 0, 1, 0, 0);
      outCtx.imageSmoothingEnabled = false;
    }
    this.rect(0, 0, vw, vh, '#05091c89');
    outCtx.translate(slide, 0);
    this.rect(0, bandY, vw, 76, '#101d49');
    this.rect(0, bandY, vw, 1, '#fff1bc');
    this.rect(0, bandY + 2, vw, 2, '#749fe3');
    this.rect(0, bandY + 72, vw, 2, '#749fe3');
    this.rect(0, bandY + 75, vw, 1, '#fff1bc');
    this.rect(leftPad, bandY + 5, 66, 66, '#9fb9e7');
    outCtx.drawImage(this.assets.sprites[hero.portrait], leftPad + 1, bandY + 6);
    drawPixelText(outCtx, hero.name.toUpperCase() + ' / SOUL BREAK', leftPad + 76, bandY + 24, {
      set: 'small', palette: 'gold', align: 'left', scale: 1,
    });
    drawPixelText(outCtx, cut.title.toUpperCase(), leftPad + 76, bandY + 46, {
      set: 'small', palette: 'white', align: 'left', scale: cut.title.length > 16 ? 1 : 2,
    });
    outCtx.restore();
    this.ctx = prevCtx;
  }

  paintWebglEffects(battle, cam = null) {
    if (!this.webglVfx) return false;
    const allEffects = this._gpuAuraEffects?.length
      ? [...this.effects, ...this._gpuAuraEffects]
      : this.effects;
    this._gpuAuraEffects = [];
    return this.webglVfx.render(allEffects, battle.now, cam, {
      back: this._gpuExtraBack,
      front: this._gpuExtraFront,
    });
  }

  activeAoEMood(now) {
    let strongest = null;
    for (const effect of this.effects) {
      if (effect.webglVfx) {
        const realT = (now - effect.start) / GAME_TIME_SCALE;
        const info = getWebglVfxLighting(effect, realT);
        if (info?.mood && (!strongest || info.mood.strength > strongest.strength)) {
          strongest = info.mood;
        }
        continue;
      }
      if (!effect.mood || !effect.primary) continue;
      const sheet = this.assets.effects[effect.name];
      if (!sheet) { this.assets.ensureEffect?.(effect.name); continue; }
      const elapsed = (now - effect.start) * (ACCELERATION[effect.name] ?? 1);
      const duration = sheet.duration / 1000;
      if (elapsed < 0 || elapsed >= duration) continue;
      const strength = clamp(Math.min(elapsed / .5, (duration - elapsed) / .7), 0, 1);
      const skyFlash = effect.baseName === 'thunder-tempest' && !this.reduceMotion.matches
        ? wavePulse(effect.waveTimes, elapsed) * strength : 0;
      if (!strongest || strength > strongest.strength) strongest = { ...effect.mood, strength, skyFlash };
    }
    if (this._currentBattle?.heroes) {
      for (const h of this._currentBattle.heroes) {
        if (h.actClip !== 'iaijutsu_gale') continue;
        const elapsed = (now - (h.actAt ?? -10)) / GAME_TIME_SCALE;
        if (elapsed >= 0 && elapsed < 3.50) {
          const strength = clamp(Math.min(elapsed / 0.35, (3.50 - elapsed) / 0.50), 0, 1);
          const mood = AOE_MOOD['iaijutsu-gale'];
          if (mood && (!strongest || strength > strongest.strength)) {
            strongest = { ...mood, strength, skyFlash: 0 };
          }
        }
      }
    }
    return strongest;
  }

  collectFloorLights(battle) {
    const lights = [];
    const now = battle.now;
    const pulse = 0.88 + 0.12 * Math.sin(now * 8.4);
    for (const effect of this.effects) {
      if (lights.length >= 6) break;
      if (effect.webglVfx) {
        const realT = (now - effect.start) / GAME_TIME_SCALE;
        const info = getWebglVfxLighting(effect, realT);
        if (info?.floorLights?.length) {
          for (const fl of info.floorLights) {
            if (lights.length >= 6) break;
            lights.push(fl);
          }
        }
        continue;
      }
      if (effect.primary === false) continue;
      const sheet = this.assets.effects[effect.name];
      if (!sheet) { this.assets.ensureEffect?.(effect.name); continue; }
      const elapsed = (now - effect.start) * 1000 * (ACCELERATION[effect.name] ?? 1);
      if (elapsed < 0 || elapsed >= sheet.duration) continue;
      const bloom = FX_BLOOM[effect.baseName ?? effect.name] ?? DEFAULT_BLOOM;
      let env;
      if (effect.name === 'flame-pillar') {
        const m = computeFlameAtmoMetrics(elapsed / 1000, performance.now() * 0.001, effect.waveTimes);
        env = Math.min(1.25, (m.fireHeat * 0.85 + m.skyFlash * 0.45) * m.fireFlicker);
      } else if (effect.name === 'sky-judgment' || effect.name === 'volt-orb' || effect.name === 'chain-surge' || effect.name === 'thunder-ring') {
        const m = computeLightningAtmoMetrics(elapsed / 1000, performance.now() * 0.001, effect.waveTimes);
        env = Math.min(1.30, (m.voltHeat * 0.85 + m.skyFlash * 0.50) * m.voltFlicker);
      } else if (effect.name === 'sword-slash' || effect.name === 'double-slash') {
        const m = computeSlashAtmoMetrics(effect.name, elapsed / 1000, effect.waveTimes);
        env = m.impactEnv * 1.15;
      } else {
        const progress = clamp(elapsed / sheet.duration, 0, 1);
        env = Math.max(0, 1 - Math.abs(progress - bloom.peak) * 2.1) * (1 - Math.max(0, (progress - 0.82) / 0.18));
      }
      if (env <= 0.04) continue;
      const [r, g, b] = bloom.rgb;
      lights.push({
        x: effect.x + (!effect.mood || effect.unitAnchored ? this.hd2d.spriteShift(effect.y) : 0),
        y: effect.y + 4,
        radius: this.wide ? bloom.radius * 0.85 : bloom.radius,
        r, g, b,
        power: bloom.floor * env,
      });
    }
    for (const enemy of battle.enemies) {
      if (lights.length >= 3) break;
      const [ex, ey] = this.unitPos(enemy, battle);
      if (enemy.hp <= 0) {
        if (enemy.boss) {
          const koAge = now - enemy.koAt;
          if (koAge >= 0 && koAge < BOSS_KO_DUR) {
            const p = koAge / BOSS_KO_DUR;
            const forestBoss = battle.stage === 'forest';
            const env = p < 0.12 ? p / 0.12 : Math.max(0, 1 - Math.max(0, p - 0.78) / 0.22);
            lights.push({
              x: ex + this.hd2d.spriteShift(ey),
              y: ey - 2,
              radius: 0.22 + Math.sin(p * Math.PI) * 0.06,
              r: forestBoss ? 0.45 : 1.0,
              g: forestBoss ? 0.92 : 0.62,
              b: forestBoss ? 0.56 : 0.22,
              power: 0.34 * env * pulse,
            });
          }
        }
        continue;
      }
      if (enemy.boss) {
        const forestBoss = battle.stage === 'forest';
        lights.push({
          x: ex + 14 + this.hd2d.spriteShift(ey),
          y: ey - 4,
          radius: forestBoss ? (enemy.enraged ? 0.19 : 0.15) : (enemy.enraged ? 0.25 : 0.20),
          r: forestBoss ? 0.14 : 1.0, g: forestBoss ? 0.78 : 0.42, b: forestBoss ? 0.68 : 0.11,
          power: (forestBoss ? (enemy.enraged ? 0.24 : 0.15) : (enemy.enraged ? 0.44 : 0.30)) * pulse,
        });
      } else if (enemy.cast) {
        const forestCast = battle.stage === 'forest';
        lights.push({
          x: ex + this.hd2d.spriteShift(ey),
          y: ey - 2,
          radius: this.wide ? 0.14 : 0.19,
          r: forestCast ? 0.95 : 1.0, g: forestCast ? 0.84 : 0.42, b: forestCast ? 0.26 : 0.14,
          power: 0.30 * pulse,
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
        lights.push({ x: sx, y: hy - 1, radius: this.wide ? 0.10 : 0.15, r: 0.96, g: 0.98, b: 1.0, power: 0.18 });
      } else if (hero.atb >= 1) {
        lights.push({ x: sx, y: hy - 1, radius: this.wide ? 0.08 : 0.12, r: 1.0, g: 0.84, b: 0.34, power: 0.12 });
      } else if (hero.sb >= 100) {
        lights.push({ x: sx, y: hy - 2, radius: this.wide ? 0.13 : 0.19, r: 0.32, g: 0.78, b: 1.0, power: 0.30 });
      }
    }
    this.allFrameLights = lights.slice(0, 8);
    return lights.slice(0, 3);
  }

  curtainState(battle) {
    const c = battle.nextWaveCurtain;
    if (!c) return null;
    const t = battle.now;
    if (t < c.startAt || t >= c.endAt) return null;
    const maxAlpha = 0.88;
    let alpha = 0;
    if (t < c.peakInAt) {
      alpha = easeOutCubic((t - c.startAt) / Math.max(0.01, c.peakInAt - c.startAt)) * maxAlpha;
    } else if (t < c.liftAt) {
      alpha = maxAlpha;
    } else {
      alpha = (1 - easeInOutCubic((t - c.liftAt) / Math.max(0.01, c.endAt - c.liftAt))) * maxAlpha;
    }
    const titleIn = c.startAt + 0.04;
    const titleOut = c.endAt - 0.06;
    let titleAlpha = 0;
    let ruleScale = 1;
    let offsetY = 0;
    if (t >= titleIn && t < titleOut) {
      if (t < titleIn + 0.10) {
        const u = easeOutCubic((t - titleIn) / 0.10);
        titleAlpha = u;
        ruleScale = 0.22 + 0.78 * u;
        offsetY = (1 - u) * 5;
      } else if (t > titleOut - 0.12) {
        const u = easeInOutCubic((t - (titleOut - 0.12)) / 0.12);
        titleAlpha = 1 - u;
        offsetY = -u * 3;
      } else {
        titleAlpha = 1;
      }
    }
    return { alpha, titleAlpha, ruleScale, offsetY, label: c.label, isBoss: Boolean(c.isBoss) };
  }

  paintRoundCurtain(state, hd) {
    if (!state || state.alpha <= 0.004) return;
    const targetCtx = hd && this.hd2d?.frctx ? this.hd2d.frctx : this.ctx;
    const w = targetCtx.canvas.width;
    const h = targetCtx.canvas.height;
    if (hd && this.hd2d?.fctx) {
      const dim = Math.min(1, state.alpha / 0.88);
      this.hd2d.fctx.save();
      this.hd2d.fctx.setTransform(1, 0, 0, 1, 0, 0);
      this.hd2d.fctx.globalCompositeOperation = 'destination-out';
      this.hd2d.fctx.fillStyle = `rgba(0, 0, 0, ${dim.toFixed(3)})`;
      this.hd2d.fctx.fillRect(0, 0, this.hd2d.fgCanvas.width, this.hd2d.fgCanvas.height);
      this.hd2d.fctx.restore();
    }
    const scale = w / 480;
    const cx = w * 0.5;
    const cy = h * 0.49;

    targetCtx.save();
    targetCtx.globalCompositeOperation = 'source-over';
    targetCtx.fillStyle = `rgba(6, 9, 15, ${state.alpha.toFixed(3)})`;
    targetCtx.fillRect(0, 0, w, h);

    // Subtle brass / crimson top & bottom curtain edge hairlines
    const rimA = Math.min(1, state.alpha / 0.88) * 0.26;
    targetCtx.fillStyle = state.isBoss
      ? `rgba(216, 86, 62, ${rimA.toFixed(3)})`
      : `rgba(212, 168, 79, ${rimA.toFixed(3)})`;
    targetCtx.fillRect(0, 0, w, Math.max(1, Math.round(scale)));
    targetCtx.fillRect(0, h - Math.max(1, Math.round(scale)), w, Math.max(1, Math.round(scale)));

    if (state.titleAlpha > 0.01 && state.label) {
      const ty = Math.round(cy + state.offsetY * scale);
      const halfRule = Math.round((state.isBoss ? 86 : 74) * scale * state.ruleScale);
      const ruleGap = Math.round(18 * scale);
      const ruleH = Math.max(1, Math.round(scale * 0.85));

      targetCtx.globalAlpha = state.titleAlpha;
      const drawRule = (ry) => {
        if (halfRule < 2) return;
        const grad = targetCtx.createLinearGradient(cx - halfRule, ry, cx + halfRule, ry);
        if (state.isBoss) {
          grad.addColorStop(0, 'rgba(200, 75, 54, 0)');
          grad.addColorStop(0.2, 'rgba(200, 75, 54, 0.92)');
          grad.addColorStop(0.5, 'rgba(244, 183, 122, 1)');
          grad.addColorStop(0.8, 'rgba(200, 75, 54, 0.92)');
          grad.addColorStop(1, 'rgba(200, 75, 54, 0)');
        } else {
          grad.addColorStop(0, 'rgba(201, 159, 72, 0)');
          grad.addColorStop(0.22, 'rgba(201, 159, 72, 0.92)');
          grad.addColorStop(0.5, 'rgba(244, 223, 162, 1)');
          grad.addColorStop(0.78, 'rgba(201, 159, 72, 0.92)');
          grad.addColorStop(1, 'rgba(201, 159, 72, 0)');
        }
        targetCtx.fillStyle = grad;
        targetCtx.fillRect(Math.round(cx - halfRule), Math.round(ry), halfRule * 2, ruleH);
      };

      drawRule(ty - ruleGap);
      drawRule(ty + ruleGap);

      // Minimal single-line serif encounter label (ROUND X/Y or BOSS ROUND) — zero slop text
      const fontSize = Math.round(20 * scale);
      targetCtx.font = `600 ${fontSize}px Georgia, "Times New Roman", serif`;
      targetCtx.textAlign = 'center';
      targetCtx.textBaseline = 'middle';
      const spaced = state.label.split('').join('\u200A');
      targetCtx.fillStyle = 'rgba(0, 0, 0, 0.82)';
      targetCtx.fillText(spaced, Math.round(cx), ty + Math.max(1, Math.round(scale * 1.2)));
      targetCtx.fillStyle = state.isBoss ? '#ffe3d4' : '#f6f0e1';
      targetCtx.fillText(spaced, Math.round(cx), ty);
    }
    targetCtx.restore();
  }

  paintProjectiles(now, battle, hd) {
    if (!this.projectiles?.length) return;
    const ctx = this.vfxFrontCtx ?? this.ctx;
    ctx.imageSmoothingEnabled = false;
    const bowImpactDur = 0.15; // 0.30s real-time luminous arrow-pierce impact burst
    this.projectiles = this.projectiles.filter((proj) => {
      const dur = (proj.kind.startsWith('windbreaker-arrow') || proj.kind === 'fireball-orb') ? 0 : bowImpactDur;
      return now <= proj.startAt + proj.duration + dur;
    });
    for (const proj of this.projectiles) {
      if (now < proj.startAt) continue;
      const [ax, ay] = this.unitPos(proj.actor, battle);
      const [tx, ty] = this.unitPos(proj.target, battle);
      const depthA = hd && this.hd2d ? this.hd2d.spriteShift(ay) : 0;
      const depthT = hd && this.hd2d ? this.hd2d.spriteShift(ty) : 0;
      const sx = ax + depthA + (proj.ox ?? -16);
      const sy = ay + (proj.oy ?? -26);
      const midY = proj.target.boss ? 42 : 22;
      const ex = tx + depthT + 6;
      const ey = ty - midY;
      const dx = ex - sx;
      const dy = ey - sy;
      const ang = Math.atan2(dy, dx);
      const u = (now - proj.startAt) / proj.duration;

      if (proj.kind === 'fireball-orb') {
        if (u <= 1) {
          const cx = (sx + ex) * 0.5;
          const cy = Math.min(sy, ey) - (proj.arcLift ?? 36);
          const ue = u * (0.42 + 0.58 * u);
          const mt = 1 - ue;
          const px = mt * mt * sx + 2 * mt * ue * cx + ue * ue * ex;
          const py = mt * mt * sy + 2 * mt * ue * cy + ue * ue * ey;
          const tanX = 2 * mt * (cx - sx) + 2 * ue * (ex - cx);
          const tanY = 2 * mt * (cy - sy) + 2 * ue * (ey - cy);
          const rot = Math.atan2(tanY, tanX);
          if (hd && this.webglVfx?.supported && isWebglVfx('cinder-orb')) {
            const dur = Math.max(0.05, getWebglVfxDuration('cinder-orb') || 1.4);
            const rawT = Math.max(0, (now - proj.startAt) / GAME_TIME_SCALE);
            const loopT = rawT % dur;
            if (!this._gpuAuraEffects) this._gpuAuraEffects = [];
            this._gpuAuraEffects.push({
              name: 'cinder-orb',
              webglVfx: true,
              x: px,
              y: py,
              anchors: [{ x: px, y: py, midY: 0, boss: false }],
              rot,
              scale: 0.72,
              start: now - loopT * GAME_TIME_SCALE,
              seed: 19,
            });
            this.actorGlows.push({ x: px, y: py, radius: 26, rgb: [255, 138, 42], alpha: 0.36 });
          } else {
            const rendered = renderLivePixelfxSplit('cinder-orb', (now - proj.startAt) / GAME_TIME_SCALE, 19);
            if (rendered?.canvas) {
              const [pivX, pivY] = rendered.pivot;
              ctx.save();
              ctx.imageSmoothingEnabled = false;
              ctx.translate(Math.round(px), Math.round(py));
              ctx.rotate(rot);
              ctx.scale(0.72, 0.72);
              ctx.drawImage(rendered.canvas, -pivX, -pivY);
              ctx.restore();
              if (hd) {
                this.actorGlows.push({ x: px, y: py, radius: 26, rgb: [255, 138, 42], alpha: 0.36 });
              }
            }
          }
        }
        continue;
      }

      if (proj.kind === 'windbreaker-arrow' || proj.kind === 'windbreaker-arrow-charged') {
        if (u <= 1) {
          const sheet = this.assets.effects[proj.kind];
          if (sheet) {
            const px = sx + dx * u;
            const py = sy + dy * u;
            const elapsed = (now - proj.startAt) * 1000 * (ACCELERATION[proj.kind] ?? 2);
            const modElapsed = elapsed % sheet.duration;
            const frame = sheet.frames.find((part) => modElapsed < part.until) ?? sheet.frames[0];
            const [pivX, pivY] = sheet.pivot;
            ctx.save();
            ctx.imageSmoothingEnabled = false;
            ctx.translate(Math.round(px), Math.round(py));
            ctx.rotate(ang - Math.PI);
            ctx.drawImage(sheet.image, frame.x, frame.y, frame.w, frame.h, -pivX, -pivY, frame.w, frame.h);
            ctx.restore();
            if (hd) {
              const charged = proj.kind === 'windbreaker-arrow-charged';
              this.actorGlows.push({
                x: px, y: py,
                radius: charged ? 32 : 22,
                rgb: [90, 245, 175],
                alpha: charged ? 0.42 : 0.28,
              });
            }
          }
        }
        continue;
      }

      const impactDur = bowImpactDur;

      if (u <= 1) {
        const px = sx + dx * u;
        const py = sy + dy * u;
        ctx.save();
        ctx.translate(Math.round(px), Math.round(py));
        ctx.rotate(ang);
        // Fast physical wind-gold speed trail behind the arrow
        const trailLen = Math.min(34, Math.hypot(dx, dy) * u + 8);
        ctx.fillStyle = 'rgba(142, 212, 112, 0.35)';
        ctx.fillRect(-trailLen, -2, trailLen - 4, 4);
        ctx.fillStyle = 'rgba(255, 224, 136, 0.72)';
        ctx.fillRect(-trailLen * 0.72, -1, trailLen * 0.72 - 2, 2);
        // Crisp pixel arrow shaft + white fletching + gleaming barbed head
        ctx.fillStyle = '#080616';
        ctx.fillRect(-13, -1, 15, 3);
        ctx.fillStyle = '#9b6738';
        ctx.fillRect(-11, 0, 10, 1);
        ctx.fillStyle = '#f2f2ea';
        ctx.fillRect(-13, -1, 3, 1);
        ctx.fillRect(-13, 1, 3, 1);
        ctx.fillStyle = '#fffde8';
        ctx.fillRect(0, 0, 4, 1);
        ctx.fillStyle = '#f8cc6c';
        ctx.fillRect(-1, -1, 2, 1);
        ctx.fillRect(-1, 1, 2, 1);
        ctx.restore();
        if (hd) {
          this.actorGlows.push({ x: px, y: py, radius: 18, rgb: [255, 218, 122], alpha: 0.24 });
        }
      } else {
        // Pure luminous arrow-pierce impact star, shattering arc, shards & brief arrow stick (zero dark outlines!)
        const iu = clamp((now - (proj.startAt + proj.duration)) / impactDur, 0, 1);
        const fade = Math.max(0, 1 - iu);
        ctx.save();
        ctx.translate(Math.round(ex), Math.round(ey));

        // 1. Brief vibrating arrow tail on impact
        if (iu < 0.48) {
          const vib = Math.sin(iu * 75) * (1 - iu / 0.48) * 0.18;
          ctx.save();
          ctx.rotate(ang + vib);
          ctx.fillStyle = '#9b6738';
          ctx.fillRect(-9, 0, 9, 1);
          ctx.fillStyle = '#f2f2ea';
          ctx.fillRect(-10, -1, 3, 1);
          ctx.fillRect(-10, 1, 3, 1);
          ctx.restore();
        }

        // 2. Luminous 4-point impact star + diagonal emerald-gold flares (no dark outline)
        if (iu < 0.55) {
          const su = iu / 0.55;
          const sa = 1 - su * su;
          const rMain = Math.round(14 + Math.sin(su * Math.PI) * 10);
          const rCross = Math.round(7 + Math.sin(su * Math.PI) * 6);
          ctx.fillStyle = `rgba(248, 204, 108, ${(0.95 * sa).toFixed(3)})`;
          ctx.fillRect(-rMain, -1, rMain * 2, 3);
          ctx.fillRect(-1, -rMain, 3, rMain * 2);
          ctx.fillStyle = `rgba(255, 253, 236, ${sa.toFixed(3)})`;
          ctx.fillRect(-Math.round(rMain * 0.65), 0, Math.round(rMain * 1.3), 1);
          ctx.fillRect(0, -Math.round(rMain * 0.65), 1, Math.round(rMain * 1.3));
          ctx.fillRect(-3, -3, 7, 7);
          for (let d = -rCross; d <= rCross; d += 2) {
            ctx.fillStyle = Math.abs(d) < 4
              ? `rgba(255, 253, 236, ${sa.toFixed(2)})`
              : `rgba(142, 212, 112, ${(0.85 * sa).toFixed(2)})`;
            ctx.fillRect(d, d, 2, 2);
            ctx.fillRect(d, -d, 2, 2);
          }
        }

        // 3. Shattering directional arc + 8 luminous bursting shards (no dark outline)
        const arcR = 6 + iu * 16;
        ctx.save();
        ctx.rotate(ang);
        for (let i = -3; i <= 3; i++) {
          const a = i * 0.32;
          const axp = Math.round(Math.cos(a) * arcR * 0.65);
          const ayp = Math.round(Math.sin(a) * arcR);
          ctx.fillStyle = `rgba(255, 246, 206, ${(0.92 * fade).toFixed(3)})`;
          ctx.fillRect(axp - 1, ayp - 1, 3, 2);
        }
        ctx.restore();

        for (let i = 0; i < 8; i++) {
          const spread = (i - 3.5) * 0.42 + (i % 2 ? 0.14 : -0.10);
          const sa = ang + (i < 5 ? 0 : Math.PI) + spread;
          const dist = 4 + iu * (18 + (i % 3) * 7);
          const sxp = Math.round(Math.cos(sa) * dist);
          const syp = Math.round(Math.sin(sa) * dist);
          ctx.fillStyle = i % 3 === 0
            ? `rgba(255, 253, 232, ${fade.toFixed(3)})`
            : i % 3 === 1
              ? `rgba(248, 204, 108, ${fade.toFixed(3)})`
              : `rgba(142, 212, 112, ${fade.toFixed(3)})`;
          ctx.fillRect(sxp, syp, 2, 2);
        }
        ctx.restore();
        if (hd) {
          this.actorGlows.push({ x: ex, y: ey, radius: 32, rgb: [255, 224, 134], alpha: 0.42 * fade });
        }
      }
    }
  }

  _subdivideChainBolt(sx, sy, ex, ey, seed, jagScale, depth, bow = 0) {
    const hash = (n) => {
      let h = ((seed ^ Math.imul(n + 1, 374761393)) >>> 0);
      h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };
    const dx = ex - sx;
    const dy = ey - sy;
    const dist = Math.max(8, Math.hypot(dx, dy));
    let pts;
    if (Math.abs(bow) > 0.5) {
      const nx = -dy / dist;
      const ny = dx / dist;
      pts = [[sx, sy], [(sx + ex) * 0.5 + nx * bow, (sy + ey) * 0.5 + ny * bow], [ex, ey]];
    } else {
      pts = [[sx, sy], [ex, ey]];
    }
    let amp = dist * jagScale;
    let hi = 1;
    for (let d = 0; d < depth; d++) {
      const next = [pts[0]];
      for (let i = 0; i < pts.length - 1; i++) {
        const [ax, ay] = pts[i];
        const [bx, by] = pts[i + 1];
        const sdx = bx - ax;
        const sdy = by - ay;
        const sl = Math.max(1, Math.hypot(sdx, sdy));
        // Bold angular Z-bends: push away from 0 on coarse levels so lightning forms sharp elbows!
        let r = hash(hi++) * 2 - 1;
        if (d <= 1 && Math.abs(r) < 0.36) r = r < 0 ? -0.58 : 0.58;
        const off = r * amp;
        next.push([
          (ax + bx) * 0.5 + (-sdy / sl) * off,
          (ay + by) * 0.5 + (sdx / sl) * off,
        ]);
        next.push([bx, by]);
      }
      pts = next;
      amp *= 0.54;
    }
    return pts;
  }

  _buildChainBoltTree(sx, sy, ex, ey, seed, realT, heavy, selfArc) {
    const hash = (n) => {
      let h = ((seed ^ Math.imul(n + 1, 2654435761)) >>> 0);
      h = Math.imul(h ^ (h >>> 13), 1274126177) >>> 0;
      return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
    };
    const dx = ex - sx;
    const dy = ey - sy;
    const dist = Math.max(12, Math.hypot(dx, dy));
    // Crisp high-voltage electric re-snap (14Hz main spine, 22Hz braided arcs) + continuous 240fps writhe
    const mainSnap = Math.floor(realT * 14);
    const braidSnap = Math.floor(realT * 22);
    const dirSign = (seed & 1) ? 1 : -1;
    const mainBow = selfArc
      ? -34 * dirSign
      : ((hash(3 + mainSnap * 7) - 0.5) * 2 * Math.min(16, dist * 0.12));
    const mainPts = this._subdivideChainBolt(
      sx, sy, ex, ey,
      seed + mainSnap * 97,
      selfArc ? 0.18 : (heavy ? 0.18 : 0.16),
      dist > 90 ? 4 : 3,
      mainBow,
    );
    // Subtle continuous 240fps plasma hum along interior vertices
    const nx = -dy / dist;
    const ny = dx / dist;
    for (let i = 1; i < mainPts.length - 1; i++) {
      const f = i / (mainPts.length - 1);
      const env = Math.sin(f * Math.PI);
      const hum = Math.sin(realT * 52 + i * 2.3 + seed * 0.17) * 1.8 * env;
      mainPts[i][0] += nx * hum;
      mainPts[i][1] += ny * hum;
    }

    // Two tight crackling braided plasma ribbons weaving closely around the main trunk (zero loose loops!)
    const braids = [];
    for (let b = 0; b < 2; b++) {
      const side = b === 0 ? 1 : -1;
      const bPts = mainPts.map(([px, py], i) => {
        if (i === 0 || i === mainPts.length - 1) return [px, py];
        const f = i / (mainPts.length - 1);
        const env = Math.sin(f * Math.PI);
        const weave = Math.sin(f * Math.PI * 3.5 + side * 1.5 + braidSnap * 0.7) * 6.5 * env;
        const snapJit = (hash(i * 23 + b * 197 + braidSnap * 53) - 0.5) * 9.5 * env;
        const off = weave + snapJit;
        return [px + nx * off, py + ny * off];
      });
      braids.push(bPts);
    }

    // 4-6 aggressive recursive branching lightning forks shooting outward from bold main elbows
    const forks = [];
    const forkCount = heavy ? 6 : 4;
    const baseAng = Math.atan2(dy, dx);
    for (let f = 0; f < forkCount; f++) {
      const tIdx = clamp(Math.floor(((f + 0.7) / (forkCount + 0.6)) * (mainPts.length - 1)), 1, mainPts.length - 2);
      const [fx0, fy0] = mainPts[tIdx];
      const side = (f % 2 === 0 ? 1 : -1) * dirSign;
      const ang = baseAng + side * (0.48 + hash(f * 19 + mainSnap * 11) * 0.78);
      const len = (heavy ? 24 : 18) + hash(f * 37 + mainSnap * 13) * 24;
      const fx1 = fx0 + Math.cos(ang) * len;
      const fy1 = fy0 + Math.sin(ang) * len;
      const fPts = this._subdivideChainBolt(fx0, fy0, fx1, fy1, seed + 907 + f * 71 + mainSnap * 43, 0.28, 2, 0);
      forks.push({ pts: fPts, major: true });
      // Secondary sub-twig branching off mid-fork
      if (fPts.length >= 3) {
        const [mx, my] = fPts[Math.floor(fPts.length * 0.5)];
        const subAng = ang + side * (0.38 + hash(f * 53 + braidSnap * 7) * 0.52);
        const subLen = len * 0.48;
        const subPts = this._subdivideChainBolt(
          mx, my,
          mx + Math.cos(subAng) * subLen,
          my + Math.sin(subAng) * subLen,
          seed + 1409 + f * 89 + braidSnap * 29,
          0.26, 1, 0,
        );
        forks.push({ pts: subPts, major: false });
      }
    }

    return { mainPts, braids, forks };
  }

  _stampChainGrid(grid, touched, w, h, x, y, r, lvl) {
    const ix0 = Math.max(0, Math.floor(x - r));
    const ix1 = Math.min(w - 1, Math.ceil(x + r));
    const iy0 = Math.max(0, Math.floor(y - r));
    const iy1 = Math.min(h - 1, Math.ceil(y + r));
    const r2 = r * r;
    for (let py = iy0; py <= iy1; py++) {
      const dy = py - y;
      const row = py * w;
      for (let px = ix0; px <= ix1; px++) {
        const dx = px - x;
        if (dx * dx + dy * dy <= r2) {
          const idx = row + px;
          const prev = grid[idx];
          if (!prev) touched.push(idx);
          if (lvl > prev) grid[idx] = lvl;
        }
      }
    }
  }

  _traceChainSegment(grid, touched, w, h, x0, y0, x1, y1, r1, r2, r3, r4, r5) {
    const segL = Math.max(1, Math.hypot(x1 - x0, y1 - y0));
    const steps = Math.ceil(segL * 1.25);
    for (let s = 0; s <= steps; s++) {
      const f = s / steps;
      const x = x0 + (x1 - x0) * f;
      const y = y0 + (y1 - y0) * f;
      if (r1 > 0.35) this._stampChainGrid(grid, touched, w, h, x, y, r1, 1);
      if (r2 > 0.35) this._stampChainGrid(grid, touched, w, h, x, y, r2, 2);
      if (r3 > 0.35) this._stampChainGrid(grid, touched, w, h, x, y, r3, 3);
      if (r4 > 0.35) this._stampChainGrid(grid, touched, w, h, x, y, r4, 4);
      if (r5 > 0.25) {
        if (r5 <= 0.55) {
          const px = Math.round(x);
          const py = Math.round(y);
          if (px >= 0 && px < w && py >= 0 && py < h) {
            const idx = py * w + px;
            if (!grid[idx]) touched.push(idx);
            if (5 > grid[idx]) grid[idx] = 5;
          }
        } else {
          this._stampChainGrid(grid, touched, w, h, x, y, r5, 5);
        }
      }
    }
  }

  paintChainArcs(now, battle, hd) {
    if (!this.chainArcs?.length) return [];
    const ctx = this.vfxFrontCtx ?? this.ctx;
    ctx.imageSmoothingEnabled = false;
    const w = this.viewW;
    const h = this.viewH;
    if (!this._chainGrid || this._chainGrid.length !== w * h) {
      this._chainGrid = new Uint8Array(w * h);
      this._chainTouched = [];
    }
    const grid = this._chainGrid;
    const touched = this._chainTouched;
    touched.length = 0;

    const realT = (battle.now ?? 0) / GAME_TIME_SCALE;
    this.chainArcs = this.chainArcs.filter((arc) => now <= arc.startAt + arc.duration);
    const active = [];

    for (const arc of this.chainArcs) {
      if (now < arc.startAt) continue;
      const u = clamp((now - arc.startAt) / arc.duration, 0, 1);
      const [fx, fy] = this.unitPos(arc.fromUnit, battle);
      const [tx, ty] = this.unitPos(arc.toUnit, battle);
      const depthA = hd && this.hd2d ? this.hd2d.spriteShift(fy) : 0;
      const depthT = hd && this.hd2d ? this.hd2d.spriteShift(ty) : 0;
      const sx = fx + depthA + arc.fromOx;
      const sy = fy + arc.fromOy;
      const ex = tx + depthT + arc.toOx;
      const ey = ty + arc.toOy;

      const { mainPts, braids, forks } = this._buildChainBoltTree(sx, sy, ex, ey, arc.seed, realT, arc.heavy, arc.selfArc);
      // Rapid zip-out (0..18%), blazing high-voltage surge (18..62%), crackling taper decay (62..100%)
      const zipFrac = u < 0.18 ? clamp(u / 0.18, 0.08, 1) : 1;
      const maxIdx = Math.max(1, Math.ceil(zipFrac * (mainPts.length - 1)));
      const fade = u > 0.62 ? clamp(1 - (u - 0.62) / 0.38, 0, 1) : 1;
      if (fade <= 0.04) continue;

      const flashBoost = u < 0.30 ? 1.18 : 1.0;
      const thickness = (arc.heavy ? 1.24 : 1.0) * flashBoost * (0.35 + 0.65 * fade);

      // 1. Sleek high-voltage main plasma trunk (swelling at sharp elbows, zero thick dark border!)
      for (let i = 0; i < maxIdx; i++) {
        const segU = (i + 0.5) / (mainPts.length - 1);
        const swell = (0.76 + 0.36 * Math.sin(segU * Math.PI) + (i % 3 === 1 ? 0.18 : 0)) * thickness;
        this._traceChainSegment(
          grid, touched, w, h,
          mainPts[i][0], mainPts[i][1], mainPts[i + 1][0], mainPts[i + 1][1],
          3.4 * swell,
          2.3 * swell,
          1.6 * swell,
          1.15 * swell,
          (fade > 0.25 ? 0.80 : 0) * swell,
        );
      }

      // 2. Two wild braided secondary voltage strands wrapping around the main trunk
      if (u >= 0.08) {
        const bScale = thickness * 0.56;
        for (const bPts of braids) {
          const bMax = Math.max(1, Math.ceil(zipFrac * (bPts.length - 1)));
          for (let i = 0; i < bMax; i++) {
            this._traceChainSegment(
              grid, touched, w, h,
              bPts[i][0], bPts[i][1], bPts[i + 1][0], bPts[i + 1][1],
              2.6 * bScale,
              1.6 * bScale,
              0.95 * bScale,
              fade > 0.40 ? 0.55 * bScale : 0,
              fade > 0.60 ? 0.45 : 0,
            );
          }
        }
      }

      // 3. Aggressive recursive jagged side-forks bursting outward from sharp elbows
      if (u >= 0.14) {
        const fFade = fade * clamp((u - 0.14) / 0.12, 0, 1);
        for (const fk of forks) {
          const fPts = fk.pts;
          const base = (fk.major ? 0.56 : 0.36) * (0.4 + 0.6 * fFade) * (arc.heavy ? 1.15 : 1);
          for (let i = 0; i < fPts.length - 1; i++) {
            const taper = 1 - (i / fPts.length) * 0.62;
            const s = base * taper;
            this._traceChainSegment(
              grid, touched, w, h,
              fPts[i][0], fPts[i][1], fPts[i + 1][0], fPts[i + 1][1],
              2.5 * s,
              1.5 * s,
              0.85 * s,
              fk.major && i === 0 && fFade > 0.45 ? 0.50 : 0,
              0,
            );
          }
        }
      }

      // 4. Crackling High-Voltage Conduit Junction Starburst at target impact + entry point
      if (u >= 0.16) {
        const jEnv = clamp((u - 0.16) / 0.10, 0, 1) * fade;
        const jRad = (arc.heavy ? 8.5 : 6.5) * (0.45 + 0.55 * jEnv);
        // Spiky irregular junction crown on the hit enemy
        this._stampChainGrid(grid, touched, w, h, ex, ey, jRad * 0.92, 1);
        this._stampChainGrid(grid, touched, w, h, ex, ey, jRad * 0.66, 2);
        this._stampChainGrid(grid, touched, w, h, ex, ey, jRad * 0.44, 3);
        this._stampChainGrid(grid, touched, w, h, ex, ey, jRad * 0.28, 4);
        this._stampChainGrid(grid, touched, w, h, ex, ey, Math.max(1.2, jRad * 0.18), 5);
        // Crisp horizontal & vertical anamorphic cross glint at the junction
        const crossArm = Math.round((arc.heavy ? 18 : 13) * jEnv);
        const crossV = Math.round(crossArm * 0.55);
        for (let d = -crossArm; d <= crossArm; d++) {
          const f = 1 - Math.abs(d) / (crossArm + 1);
          const lvl = f > 0.58 ? 5 : f > 0.28 ? 3 : 2;
          const px = Math.round(ex + d);
          const py = Math.round(ey);
          if (px >= 0 && px < w && py >= 0 && py < h) {
            const idx = py * w + px;
            if (!grid[idx]) touched.push(idx);
            if (lvl > grid[idx]) grid[idx] = lvl;
          }
        }
        for (let d = -crossV; d <= crossV; d++) {
          const f = 1 - Math.abs(d) / (crossV + 1);
          const lvl = f > 0.55 ? 5 : f > 0.25 ? 3 : 2;
          const px = Math.round(ex);
          const py = Math.round(ey + d);
          if (px >= 0 && px < w && py >= 0 && py < h) {
            const idx = py * w + px;
            if (!grid[idx]) touched.push(idx);
            if (lvl > grid[idx]) grid[idx] = lvl;
          }
        }
      }

      // 5. Detached sparkling pixel flecks snapping off along the blazing bolt
      const sparkCount = arc.heavy ? 16 : 12;
      for (let sp = 0; sp < sparkCount; sp++) {
        const spIdx = Math.min(maxIdx, Math.floor(((sp + 0.5) / sparkCount) * maxIdx));
        const [bx, by] = mainPts[spIdx];
        const ang = ((arc.seed + sp * 73) % 360) * (Math.PI / 180) + realT * 2.5;
        const spread = (4 + (sp % 4) * 3.5) + u * (10 + (sp % 3) * 6);
        const px = Math.round(bx + Math.cos(ang) * spread);
        const py = Math.round(by + Math.sin(ang) * spread);
        if (px >= 1 && px < w - 1 && py >= 1 && py < h - 1) {
          const lvl = sp % 3 === 0 ? 5 : sp % 3 === 1 ? 4 : 3;
          const idx = py * w + px;
          if (!grid[idx]) touched.push(idx);
          if (lvl > grid[idx]) grid[idx] = lvl;
          if (sp % 4 === 0 && fade > 0.35) {
            const idx2 = py * w + (px + 1);
            if (!grid[idx2]) touched.push(idx2);
            if (3 > grid[idx2]) grid[idx2] = 3;
          }
        }
      }

      active.push({ mainPts, braids, maxIdx, ex, ey, u, alpha: fade, heavy: arc.heavy });
    }

    // Flush zero-overdraw luminous pixel lightning buffer (feathered electric sky outer rim + pure cyan/white core, zero dark-blue outline!)
    if (touched.length) {
      const palette = ['', '#38a8ff', '#5cd4ff', '#96eeff', '#d4faff', '#ffffff'];
      const lvlAlpha = [0, 0.56, 0.88, 1, 1, 1];
      const buckets = [[], [], [], [], [], []];
      for (let i = 0; i < touched.length; i++) {
        const idx = touched[i];
        const lvl = grid[idx];
        grid[idx] = 0;
        if (lvl >= 1 && lvl <= 5) buckets[lvl].push(idx);
      }
      touched.length = 0;
      ctx.save();
      for (let lvl = 1; lvl <= 5; lvl++) {
        const list = buckets[lvl];
        if (!list.length) continue;
        ctx.globalAlpha = lvlAlpha[lvl];
        ctx.fillStyle = palette[lvl];
        for (let i = 0; i < list.length; i++) {
          const idx = list[i];
          ctx.fillRect(idx % w, (idx / w) | 0, 1, 1);
        }
      }
      ctx.restore();
    }
    return active;
  }

  paintChainArcBloom(arcs, cam) {
    const fctx = this.hd2d?.fctx;
    if (!fctx || !arcs?.length) return;
    const fw = fctx.canvas.width;
    const fh = fctx.canvas.height;
    const sxScale = fw / this.viewW;
    const syScale = fh / this.viewH;
    fctx.save();
    this.hd2d.applyCamTransform(fctx, fw, fh, cam);
    fctx.globalCompositeOperation = 'lighter';
    fctx.lineCap = 'round';
    fctx.lineJoin = 'round';
    for (const arc of arcs) {
      const { mainPts, braids, maxIdx, ex, ey, u, alpha, heavy } = arc;
      if (maxIdx < 1) continue;
      fctx.beginPath();
      fctx.moveTo(mainPts[0][0] * sxScale, mainPts[0][1] * syScale);
      for (let i = 1; i <= maxIdx; i++) fctx.lineTo(mainPts[i][0] * sxScale, mainPts[i][1] * syScale);
      fctx.strokeStyle = `rgba(42, 118, 255, ${(alpha * 0.44).toFixed(3)})`;
      fctx.lineWidth = heavy ? 30 : 24;
      fctx.stroke();
      fctx.strokeStyle = `rgba(88, 214, 255, ${(alpha * 0.52).toFixed(3)})`;
      fctx.lineWidth = heavy ? 15 : 12;
      fctx.stroke();
      fctx.strokeStyle = `rgba(220, 252, 255, ${(alpha * 0.38).toFixed(3)})`;
      fctx.lineWidth = heavy ? 6 : 4.5;
      fctx.stroke();

      // Subtle bloom along braided strands
      for (const bPts of braids) {
        const bMax = Math.min(bPts.length - 1, maxIdx);
        if (bMax < 1) continue;
        fctx.beginPath();
        fctx.moveTo(bPts[0][0] * sxScale, bPts[0][1] * syScale);
        for (let i = 1; i <= bMax; i++) fctx.lineTo(bPts[i][0] * sxScale, bPts[i][1] * syScale);
        fctx.strokeStyle = `rgba(56, 180, 255, ${(alpha * 0.22).toFixed(3)})`;
        fctx.lineWidth = 8;
        fctx.stroke();
      }

      // Glowing impact junction starburst halo
      if (u >= 0.16) {
        const gx = ex * sxScale;
        const gy = ey * syScale;
        const gr = (heavy ? 44 : 34) * (0.5 + 0.5 * alpha);
        const grad = fctx.createRadialGradient(gx, gy, 2, gx, gy, gr);
        grad.addColorStop(0, `rgba(220, 252, 255, ${(alpha * 0.56).toFixed(3)})`);
        grad.addColorStop(0.45, `rgba(64, 192, 255, ${(alpha * 0.32).toFixed(3)})`);
        grad.addColorStop(1, 'rgba(38, 72, 204, 0)');
        fctx.fillStyle = grad;
        fctx.fillRect(gx - gr, gy - gr, gr * 2, gr * 2);
      }
    }
    fctx.restore();
  }

  paintTransitionOverlay(battle, hd) {
    const tr = battle.transition;
    if (!tr) return;
    const elapsed = battle.now - tr.startedAt;
    const dur = Math.max(0.05, tr.duration || 0.35);
    if (elapsed < 0) return;
    if (tr.kind !== 'victory' && elapsed >= dur) return;

    const u = clamp(elapsed / dur, 0, 1);
    const targetCtx = hd && this.hd2d?.fctx ? this.hd2d.fctx : this.ctx;
    const w = targetCtx.canvas.width;
    const h = targetCtx.canvas.height;
    const reduce = this.reduceMotion.matches;

    targetCtx.save();
    targetCtx.setTransform(1, 0, 0, 1, 0, 0);

    if (tr.kind === 'entry') {
      if (reduce) {
        const a = (1 - u) * 0.28;
        if (a > 0.005) {
          targetCtx.fillStyle = `rgba(6, 9, 15, ${a.toFixed(3)})`;
          targetCtx.fillRect(0, 0, w, h);
        }
      } else {
        const sweepA = Math.sin(u * Math.PI) * 0.22;
        if (sweepA > 0.005) {
          targetCtx.globalCompositeOperation = 'lighter';
          const grad = targetCtx.createLinearGradient(0, h * 0.2, w, h * 0.8);
          grad.addColorStop(0, `rgba(255, 232, 168, ${(sweepA * 0.3).toFixed(3)})`);
          grad.addColorStop(0.5, `rgba(255, 240, 196, ${sweepA.toFixed(3)})`);
          grad.addColorStop(1, 'rgba(255, 232, 168, 0)');
          targetCtx.fillStyle = grad;
          targetCtx.fillRect(0, 0, w, h);
        }
      }
    } else if (tr.kind === 'round') {
      if (reduce) {
        const a = (1 - u) * 0.24;
        if (a > 0.005) {
          targetCtx.fillStyle = `rgba(6, 9, 15, ${a.toFixed(3)})`;
          targetCtx.fillRect(0, 0, w, h);
        }
      } else {
        const e = easeOutCubic(u);
        const cx = (-0.18 + 1.36 * e) * w;
        const bandW = w * 0.34;
        const shear = h * 0.14;
        const env = Math.sin(u * Math.PI);
        if (env > 0.01) {
          targetCtx.globalCompositeOperation = 'source-over';
          const veil = targetCtx.createLinearGradient(cx - bandW, 0, cx + bandW * 0.5, 0);
          veil.addColorStop(0, 'rgba(6, 9, 15, 0)');
          veil.addColorStop(0.45, `rgba(8, 12, 22, ${(0.52 * env).toFixed(3)})`);
          veil.addColorStop(0.82, `rgba(228, 201, 142, ${(0.24 * env).toFixed(3)})`);
          veil.addColorStop(1, 'rgba(255, 242, 196, 0)');
          targetCtx.fillStyle = veil;
          targetCtx.beginPath();
          targetCtx.moveTo(cx - bandW, 0);
          targetCtx.lineTo(cx + bandW * 0.65, 0);
          targetCtx.lineTo(cx + bandW * 0.65 - shear, h);
          targetCtx.lineTo(cx - bandW - shear, h);
          targetCtx.closePath();
          targetCtx.fill();

          targetCtx.globalCompositeOperation = 'lighter';
          const rim = targetCtx.createLinearGradient(cx - bandW * 0.1, 0, cx + bandW * 0.4, 0);
          rim.addColorStop(0, 'rgba(255, 224, 148, 0)');
          rim.addColorStop(0.55, `rgba(255, 232, 168, ${(0.28 * env).toFixed(3)})`);
          rim.addColorStop(1, 'rgba(255, 232, 168, 0)');
          targetCtx.fillStyle = rim;
          targetCtx.beginPath();
          targetCtx.moveTo(cx - bandW * 0.1, 0);
          targetCtx.lineTo(cx + bandW * 0.45, 0);
          targetCtx.lineTo(cx + bandW * 0.45 - shear, h);
          targetCtx.lineTo(cx - bandW * 0.1 - shear, h);
          targetCtx.closePath();
          targetCtx.fill();
        }
      }
    } else if (tr.kind === 'victory' && battle.mode === 'victory') {
      const e = reduce ? 1 : easeOutCubic(u);
      targetCtx.globalCompositeOperation = 'lighter';
      const sx = w * 0.72;
      const sy = h * 0.68;
      const beam = targetCtx.createRadialGradient(sx, sy, w * 0.04, sx, sy, w * 0.56);
      beam.addColorStop(0, `rgba(255, 234, 170, ${(0.18 * e).toFixed(3)})`);
      beam.addColorStop(0.45, `rgba(244, 200, 112, ${(0.10 * e).toFixed(3)})`);
      beam.addColorStop(1, 'rgba(244, 200, 112, 0)');
      targetCtx.fillStyle = beam;
      targetCtx.fillRect(0, 0, w, h);
    }

    targetCtx.restore();
  }

  draw(battle) {
    this._currentBattle = battle;
    const { ctx } = this;
    ctx.setTransform(this.arenaScale, 0, 0, this.arenaScale, 0, 0);
    ctx.imageSmoothingEnabled = false;
    const hd = this.usesHd2d(battle);
    const curtain = this.curtainState(battle);
    this.frameCurtainAlpha = curtain?.alpha ?? 0;
    if (this.bgCanvas) this.bgCanvas.hidden = !hd;
    if (this.shadowCanvas) this.shadowCanvas.hidden = !hd;
    if (this.frameCanvas) this.frameCanvas.hidden = !hd;
    if (this.fgCanvas) this.fgCanvas.hidden = !hd;
    if (this.webglStageFxCanvas) {
      const forceCpu = typeof window !== 'undefined' && window.__CK_FORCE_CPU__ === true;
      this.webglStageFxCanvas.hidden = !hd || forceCpu;
    }
    const gpuMobFrame = this.getGpuMobRenderer();
    if (gpuMobFrame) {
      this.webglMobsCanvas.hidden = false;
      gpuMobFrame.beginStageFrame(this.canvas.width, this.canvas.height);
    } else if (this.webglMobsCanvas) {
      this.webglMobsCanvas.hidden = true;
      if (this._gpuMob) this._gpuMob.beginStageFrame(this.canvas.width, this.canvas.height);
    }
    const gpuHeroFrame = this.getGpuHeroRenderer();
    if (gpuHeroFrame) {
      this.webglHeroesCanvas.hidden = false;
      gpuHeroFrame.beginStageFrame(480, 270);
    } else if (this.webglHeroesCanvas) {
      this.webglHeroesCanvas.hidden = true;
      if (this._gpuHero) this._gpuHero.beginStageFrame(480, 270);
    }
    if (this.sctx && this.shadowCanvas) this.sctx.clearRect(0, 0, this.shadowCanvas.width, this.shadowCanvas.height);
    if (this.vfxBackCtx) {
      this.vfxBackCtx.setTransform(1, 0, 0, 1, 0, 0);
      this.vfxBackCtx.clearRect(0, 0, 480, 270);
      this.vfxBackCtx.imageSmoothingEnabled = false;
    }
    if (this.heroCtx) {
      this.heroCtx.setTransform(1, 0, 0, 1, 0, 0);
      this.heroCtx.clearRect(0, 0, 480, 270);
      this.heroCtx.imageSmoothingEnabled = false;
    }
    if (this.vfxFrontCtx) {
      this.vfxFrontCtx.setTransform(1, 0, 0, 1, 0, 0);
      this.vfxFrontCtx.clearRect(0, 0, 480, 270);
      this.vfxFrontCtx.imageSmoothingEnabled = false;
    }
    const mood = hd ? this.activeAoEMood(battle.now) : null;
    const bgDim = clamp(this.updateBgDim(battle, mood) + (mood ? mood.dimBoost * mood.strength : 0), 0, 1);
    const cam = this.updateCamera(battle, mood);
    this.frameLights = hd && this.hd2d ? this.collectFloorLights(battle) : [];
    if (hd && this.hd2d) {
      this.hd2d.draw(battle, this.reduceMotion.matches, this.frameLights, bgDim, cam);
      this.hd2d.paintAoEMood(mood, cam);
      this.hd2d.drawGroundEffects(this.sctx, battle, this.reduceMotion.matches, cam);
      ctx.clearRect(0, 0, this.viewW, this.viewH);
    } else if (this.wide) {
      const bg = this.assets.sprites.battle_bg_vertical;
      ctx.drawImage(bg, 0, 28, 270, 250, 0, 0, 480, 270);
      if (bgDim > .005) {
        ctx.fillStyle = `rgba(8, 12, 26, ${(bgDim * .36).toFixed(3)})`;
        ctx.fillRect(0, 0, this.viewW, this.viewH);
      }
    } else {
      ctx.drawImage(this.assets.sprites.battle_bg_vertical, 0, 0);
      this.torches(battle.now);
      if (bgDim > .005) {
        ctx.fillStyle = `rgba(8, 12, 26, ${(bgDim * .36).toFixed(3)})`;
        ctx.fillRect(0, 0, this.viewW, this.viewH);
      }
    }
    this.bounds.clear();
    ctx.save();
    ctx.imageSmoothingEnabled = false;
    const arenaPanX = Math.round(cam.panX * this.arenaScale) / this.arenaScale;
    const arenaPanY = Math.round(cam.panY * this.arenaScale) / this.arenaScale;
    if (arenaPanX !== 0 || arenaPanY !== 0) {
      ctx.translate(-arenaPanX, -arenaPanY);
    }
    const panX = Math.round(cam.panX);
    const panY = Math.round(cam.panY);
    if (this.vfxBackCtx) {
      this.vfxBackCtx.save();
      if (panX !== 0 || panY !== 0) this.vfxBackCtx.translate(-panX, -panY);
    }
    if (this.heroCtx) {
      this.heroCtx.save();
      if (panX !== 0 || panY !== 0) this.heroCtx.translate(-panX, -panY);
    }
    if (this.vfxFrontCtx) {
      this.vfxFrontCtx.save();
      if (panX !== 0 || panY !== 0) this.vfxFrontCtx.translate(-panX, -panY);
    }
    this.frameShakeX = 0;
    this.frameShakeY = 0;
    const actors = [...battle.enemies, ...battle.heroes].sort((a, b) => this.unitPos(a, battle)[1] - this.unitPos(b, battle)[1]);
    this.actorGlows = [];
    this.enemyBars = [];
    this.heroBars = [];
    this._gpuExtraBack = [];
    this._gpuExtraFront = [];
    this._gpuAuraEffects = [];
    this.updateTargetAnim(battle, hd);
    this.paintSovereignMood(battle.now, hd);
    this.paintPilferMood(battle.now, hd);
    this.paintSpellStageAtmosphere(battle.now, battle, hd);
    const backFx = this.paintEffects(battle.now, hd, 'back');
    this.paintPilferBack(battle.now, hd);
    this.paintTargetGroundRing(battle);
    for (const actor of actors) this.actor(actor, battle);
    this.paintProjectiles(battle.now, battle, hd);
    this.paintSovereignSwordsAndSparks(battle.now, hd);
    const statusFx = this.paintStatusAuras(battle, hd);
    const frontFx = this.paintEffects(battle.now, hd, 'front');
    const activeChainArcs = this.paintChainArcs(battle.now, battle, hd);
    const pilferFrontFx = this.paintPilferFront(battle.now, hd);
    this.paintWebglEffects(battle, cam);
    if (this.lootSystem) {
      const nowMs = performance.now() * 0.001;
      const lootDt = this._lastLootMs === null ? 0.008 : clamp(nowMs - this._lastLootMs, 0.001, 0.05);
      this._lastLootMs = nowMs;
      if (!battle.paused) this.lootSystem.update(lootDt);
      const lootCtx = this.vfxFrontCtx ?? ctx;
      this.lootSystem.render(lootCtx);
    }
    this.paintTargetChevron(battle);
    if (this.vfxBackCtx) this.vfxBackCtx.restore();
    if (this.heroCtx) this.heroCtx.restore();
    if (this.vfxFrontCtx) this.vfxFrontCtx.restore();
    if (hd && this.hd2d) {
      this.hd2d.paintActorGlows(this.actorGlows, cam);
      this.hd2d.paintEffectBloom([...backFx, ...statusFx, ...frontFx, ...pilferFrontFx].filter((f) => !f.skipBloom), cam, this.reduceMotion.matches);
      if (activeChainArcs.length && this.hd2d.fctx) this.paintChainArcBloom(activeChainArcs, cam);
      if (this.lootSystem) this.hd2d.paintLootBloom(this.lootSystem.getBloomLights(), cam);
      if (this.cam.impactFlash) {
        const fl = this.cam.impactFlash;
        const age = performance.now() * 0.001 - fl.since;
        if (age >= 0 && age < fl.dur) {
          const u = age / fl.dur;
          this.hd2d.paintImpactFlash({
            x: fl.x, y: fl.y,
            radius: fl.radius * (0.75 + u * 0.65),
            rgb: fl.rgb,
            alpha: fl.peak * (1 - u) * (1 - u),
          }, cam);
        } else {
          this.cam.impactFlash = null;
        }
      }
      if (this.hd2d.fctx) {
        if (!this.reduceMotion.matches) {
          for (const fx of frontFx) {
            if (fx.name === 'ancient-magic' && fx.primary && fx.elapsed >= 2.42 && fx.elapsed <= 3.16) {
              const burstFlash = fx.elapsed <= 2.54 ? Math.sin(((fx.elapsed - 2.42) / 0.12) * Math.PI) * 0.30 : 0;
              const zenithFlash = fx.elapsed >= 2.74 && fx.elapsed <= 3.16 ? Math.sin(((fx.elapsed - 2.74) / 0.42) * Math.PI) * 0.18 : 0;
              const alpha = Math.max(burstFlash, zenithFlash);
              if (alpha > 0.01) {
                const fc = this.hd2d.fctx;
                fc.save();
                fc.setTransform(1, 0, 0, 1, 0, 0);
                fc.fillStyle = `rgba(248, 242, 255, ${alpha.toFixed(3)})`;
                fc.fillRect(0, 0, fc.canvas.width, fc.canvas.height);
                fc.restore();
              }
            }
          }
        }
      }
      this.hd2d.flushGpuStageFx?.();
    }
    ctx.restore();
    // Draw damage numbers & callout tags strictly at 1:1 integer pixel coordinates outside camera transforms!
    this.paintExposedLabels();
    this.paintPopups(battle.now, battle, hd);
    this.paintStealBanners(battle.now);
    if (battle.cutIn) this.cutIn(battle);
    this.paintTransitionOverlay(battle, hd);
    if (curtain) this.paintRoundCurtain(curtain, hd);
  }
}
