#!/usr/bin/env node
/**
 * Modular Live 240fps pixelfx Bundler for Chronicle Keeper.
 * Reads verified pixelfx core + skill modules from E:\t3\tools\pixelfx\src\
 * and generates zero-dependency ES module src/pixelfx-live.js (also packable by pack-single-file.mjs).
 *
 * Adding a new live effect is a single entry in EFFECT_SPECS below.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PIXELFX_SRC = 'E:\\t3\\tools\\pixelfx\\src';
const CORE_DIR = join(PIXELFX_SRC, 'core');
const FX_DIR = join(PIXELFX_SRC, 'fx');
const OUT_FILE = resolve(ROOT, 'src', 'pixelfx-live.js');

const CORE_FILES = [
  'math.js',
  'color.js',
  'particles.js',
  'shapes.js',
  'font.js',
  'painter.js',
  'sim.js',
  'fx.js',
  'chain.js',
];

const HELPER_LIBS = [
  {
    name: 'IMPACTS_LIB',
    file: 'impacts/_lib.js',
    exports: ['SOOT', 'OUTLINE', 'stone', 'spikes', 'star', 'brokenRing', 'makeCracks'],
  },
  {
    name: 'MELEE_LIB',
    file: 'melee/_lib.js',
    exports: ['slash', 'sliver'],
  },
  {
    name: 'ANCIENT_HITS_LIB',
    file: 'skills/_ancient-hits.js',
    deps: { IMPACTS_LIB: ['spikes', 'star'] },
    exports: ['makeAncientHit'],
  },
  {
    name: 'FIRE_HITS_LIB',
    file: 'skills/_fire-hits.js',
    exports: ['FIRE_HIT_PAL', 'makeFireHitEffect'],
  },
  {
    name: 'CK_LIGHTNING_LIB',
    file: 'ck-lightning/_lib.js',
    exports: [
      'CK_LIGHTNING_PALETTE', 'buildVoltRamp', 'ckVoltFlicker', 'ckVoltLoopFlicker',
      'plasmaTurbulence', 'plasmaTurbulenceLoop', 'voltToRampIndex',
      'drawPlasmaField', 'drawVoltBloom', 'drawGroundArcPool',
      'makeBoltTree', 'writheBoltTree', 'inkBoltTree',
      'drawCrackleArc', 'drawVoltSpark', 'drawAnamorphicCross',
      'makeLichtenbergCracks', 'drawLichtenbergCracks', 'loopedParticles',
      'TAU', 'clamp', 'lerp', 'smooth', 'seg', 'ease', 'rand', 'rng', 'wrap',
      'noise', 'noise2', 'tileNoise', 'loopNoise', 'fbm', 'WHITE',
    ],
  },
  {
    name: 'CK_DARK_SET_LIB',
    file: 'ck-dark-set/_lib.js',
    exports: [
      'CK_DARK_PALETTE', 'CK_DARK_PALETTES', 'buildDarkRamp',
      'darkPulse', 'darkLoopPulse', 'darkShearNoise', 'darkShearNoiseLoop',
      'darkEnergyIndex', 'writeDarkPixel', 'drawHollowAbyssHalo', 'drawAbyssFloorGlow',
      'drawVoidRibbon', 'buildRiftBolt', 'drawBlackFlashBolt', 'drawVoidSpark',
      'drawObsidianShard', 'loopedParticles',
    ],
  },
  {
    name: 'CK_HOLY_RADIANCE_LIB',
    file: 'ck-holy/_radiance.js',
    exports: [
      'RADIANCE_PALETTE', 'buildRadianceRamp', 'radIdx', 'radianceBreath', 'radianceLoopBreath',
      'silkyLightWave', 'silkyLightWaveLoop', 'drawRadiantField', 'drawRadiantHaze', 'drawRadiantHazeLoop',
      'drawConsecratedPool', 'drawSculptedHaloRing', 'drawLightFeather', 'drawSeraphicWingPlume',
      'drawRadiantRibbon', 'drawCelestialFlare', 'drawBenedictionMote', 'loopedParticles',
    ],
  },
  {
    name: 'CK_WIND_SET_LIB',
    file: 'ck-wind-set/_lib.js',
    exports: [
      'CK_WIND_PALETTE', 'buildWindRamp', 'windIdx', 'windBreath', 'windLoopBreath',
      'anisoWindNoise', 'anisoWindNoiseLoop', 'drawAeroMistField', 'drawAeroMistLoop',
      'drawSculptedAirRibbon', 'drawWindShearSlash', 'drawWindNeedle', 'drawWindMote',
      'drawNaturalLeaf', 'drawBarometricFlash', 'loopedParticles',
    ],
  },
  {
    name: 'CK_SPIRIT_WIND_LIB',
    file: 'ck-spirit-wind/_lib.js',
    exports: [
      'CK_WIND_PALETTE', 'buildWindRamp', 'ckWindPulse', 'ckWindLoopPulse',
      'windTurbulence', 'windTurbulenceLoop', 'windEnergyToIndex',
      'drawWindField', 'drawWindBloom', 'drawGroundDraftPool',
      'drawWindSpark', 'drawAeroRibbon', 'drawPixelLeaf', 'loopedParticles',
      'makeWindScours', 'drawWindScours',
      'TAU', 'clamp', 'lerp', 'smooth', 'seg', 'ease', 'rand', 'rng', 'wrap',
      'noise', 'noise2', 'tileNoise', 'loopNoise', 'fbm', 'WHITE',
    ],
  },
  {
    name: 'CK_EARTH_LIB',
    file: 'ck-earth/_lib.js',
    exports: [
      'CK_EARTH_PALETTE', 'buildEarthRamp', 'earthPulse', 'stoneIdx',
      'drawTectonicSlab', 'drawTectonicMonolith', 'drawBoulderMass', 'drawStoneChunk',
      'drawGeomanticSeal', 'makeFaultLines', 'drawFaultLines', 'drawSweptDustWave',
      'drawEarthDustHaze', 'drawEarthDustHazeLoop', 'drawTexturedDustPlume',
      'drawMineralSpark', 'drawSeismicFlash', 'loopedParticles',
    ],
  },
  {
    name: 'CK_WATER_LIB',
    file: 'ck-water/_lib.js',
    exports: [
      'CK_WATER_PALETTE', 'buildWaterRamp', 'waterShimmer', 'waterLoopShimmer',
      'evalWaterFlow', 'evalWaterFlowLoop', 'waterToneIndex',
      'drawWaterField', 'drawAquaMist', 'drawAquaMistLoop',
      'drawCausticPool', 'drawSurfArc', 'drawLiquidRibbon',
      'drawWaterDroplet', 'drawFoamMote', 'loopedParticles',
    ],
  },
  {
    name: 'CK_FIRE_LIB',
    file: 'ck-fire/_lib.js',
    exports: [
      'CK_FIRE_PALETTE', 'buildFireRamp', 'ckFlicker', 'ckLoopFlicker',
      'boilTurbulence', 'boilTurbulenceLoop', 'heatToRampIndex',
      'drawFireField', 'drawFireBloom', 'drawGroundHeatPool',
      'drawCinderSpark', 'drawCurlingWisp', 'loopedParticles',
      'makeMagmaCracks', 'drawMagmaCracks',
    ],
  },
  {
    name: 'CK_ICE_OCTO_LIB',
    file: 'ck-ice/_octo_ice.js',
    exports: [
      'OCTO_ICE_PALETTE', 'buildOctoIceRamp', 'octoIdx',
      'drawRazorIceSpear', 'drawGlassSliver', 'drawColdMistField',
      'drawIceDustSpeck', 'drawGlacialFlashRays', 'drawColdMistLoop',
      'loopedParticles', 'drawGlacialPolygon', 'drawGlacialCrescent',
    ],
  },
  {
    name: 'CK_ICE_LIB',
    file: 'ck-ice/_lib.js',
    exports: [
      'CK_ICE_PALETTE', 'buildIceRamp', 'ckIceLoopShimmer', 'ckIceShimmer',
      'iceIdx', 'fillIceTri', 'drawCrystalDagger', 'drawCrystal3D',
      'drawGlassPane', 'drawDiamondSparkle', 'drawFrostSpark',
      'drawHexSnowflake', 'drawFrostFern', 'drawFrostPool',
      'drawIceBloom', 'loopedParticles',
    ],
  },
  {
    name: 'CK_HEALING_LIB',
    file: 'ck-healing/_lib.js',
    exports: [
      'CK_HEALING_PALETTE', 'CK_HEALING_GOLD', 'buildHealingRamp', 'healIdx', 'goldIdx',
      'healBreath', 'healLoopBreath', 'healTurbulence', 'healTurbulenceLoop',
      'drawSanctuaryMist', 'drawSanctuaryMistLoop', 'drawLotusFloorSeal', 'drawSilkRibbon3D',
      'drawLightPetal', 'drawDewMote', 'drawRenewalRays', 'loopedParticles',
    ],
  },
  {
    name: 'CK_WEAPON_LIB',
    file: 'ck-weapon/_lib.js',
    exports: [
      'CK_SPARK_PALETTE', 'CK_WEAPON_PALETTE', 'TAU', 'WHITE', 'bladeToRampIndex',
      'bladeTurbulence', 'bladeTurbulenceLoop', 'buildWeaponRamp', 'ckLoopShimmer', 'ckShimmer',
      'clamp', 'drawAnamorphicFlare', 'drawBladeShard', 'drawGroundEnergyPool', 'drawSlashCrescent',
      'drawSteelSpark', 'drawWeaponBloom', 'drawWeaponField', 'ease', 'fbm', 'lerp', 'loopNoise',
      'loopedParticles', 'makeGroundScars', 'noise', 'noise2', 'pointOnArc', 'rand', 'rng',
      'seg', 'smooth', 'tangentOnArc', 'tileNoise', 'wrap',
    ],
  },
  {
    name: 'CK_MELEE_LIB',
    file: 'ck-melee/_lib.js',
    exports: [
      'AXE_PALETTE', 'BLUNT_PALETTE', 'BOW_PALETTE', 'CLAW_PALETTE', 'DAGGER_PALETTE',
      'DUST_PALETTE', 'FIST_PALETTE', 'SPEAR_PALETTE', 'STAFF_PALETTE', 'SWORD_PALETTE',
      'TAU', 'WHIP_PALETTE', 'WHITE', 'WIND_PALETTE', 'buildWeaponKit', 'clamp',
      'drawBacklitDustBillow', 'drawBeveledBladeWave', 'drawCutSeam', 'drawDiamondGlint',
      'drawFacetShard', 'drawFloorLightWash', 'drawImpactSpikes', 'drawKineticShockRing',
      'drawRubbleChunk', 'drawSilkyWindRibbon', 'drawSparkStreak', 'ease', 'lerp', 'loopNoise',
      'loopedParticles', 'noise', 'noise2', 'pointOnArc', 'rampIdx9', 'rand', 'rng',
      'seg', 'smooth', 'tangentOnArc', 'tileNoise', 'wrap',
    ],
  },
  {
    name: 'CK_BENCHMARKS_MATH_LIB',
    file: 'ck-ice/_bench_math.js',
    exports: [
      'flowWarp', 'distToSeg', 'drawAnamorphicGlint', 'makeBoltPath', 'drawGlowingBolt', 'drawFloorLight',
      'TAU', 'clamp', 'lerp', 'smooth', 'seg', 'ease', 'rand', 'rng', 'wrap',
      'noise', 'noise2', 'fbm', 'fit', 'hex', 'mix', 'scale', 'WHITE',
    ],
  },
  {
    name: 'BATTLE_MARGIN_LIB',
    custom: () => {
      const src = readFileSync(join(FX_DIR, 'skills/blossom-canopy.js'), 'utf8');
      const m = src.match(/const marginPainters[\s\S]*?export function battleMargin[\s\S]*?\n\}/);
      if (!m) throw new Error('Could not extract battleMargin from blossom-canopy.js');
      return stripModule(m[0]);
    },
    exports: ['battleMargin'],
  },
  {
    name: 'PHOENIX_SPRITE_LIB',
    custom: () => {
      const spriteDataSrc = readFileSync(join(FX_DIR, 'skills/_sprite_data.js'), 'utf8');
      const m = spriteDataSrc.match(/export const SPRITE_DATA = (\{[\s\S]*\});?\s*$/);
      if (!m) throw new Error('Could not parse SPRITE_DATA');
      const allSprites = JSON.parse(m[1].replace(/;$/, ''));
      const subset = {
        phoenix_soar_fire: allSprites.phoenix_soar_fire,
        phoenix_dive_fire: allSprites.phoenix_dive_fire,
      };
      const spritesJs = stripModule(readFileSync(join(FX_DIR, 'skills/_sprites.js'), 'utf8'));
      return `const SPRITE_DATA = ${JSON.stringify(subset)};
${spritesJs}
const PHOENIX_SOAR_SPR = unpackSprite(SPRITE_DATA.phoenix_soar_fire);
const PHOENIX_DIVE_SPR = unpackSprite(SPRITE_DATA.phoenix_dive_fire);
function drawFirePhoenixSprite(p, which, cx, cy, opts = {}) {
  const spr = which === 'dive' ? PHOENIX_DIVE_SPR : PHOENIX_SOAR_SPR;
  const emit = opts.emit ?? 0.65;
  const sx = opts.sx ?? 1;
  const sy = opts.sy ?? 1;
  const alpha = opts.alpha ?? 1;
  if (Math.abs(sx) < 0.04 || Math.abs(sy) < 0.04 || alpha <= 0.01) return;
  const rot = opts.rot ?? 0;
  const flap = opts.flap ?? 0;
  const { w, h, data } = spr;
  const ox = w * (opts.ax ?? 0.5), oy = h * (opts.ay ?? 0.5);
  const halfW = Math.max(1, w * 0.5);
  const dw = w * Math.abs(sx), dh = h * Math.abs(sy);
  const cos = rot ? Math.cos(-rot) : 1;
  const sin = rot ? Math.sin(-rot) : 0;
  const rad = rot ? Math.hypot(dw, dh) * 0.55 : 0;
  const flapPad = Math.abs(flap) + 2;
  const x0 = rot ? cx - rad : cx - ox * Math.abs(sx) - 1;
  const x1 = rot ? cx + rad : cx + (w - ox) * Math.abs(sx) + 1;
  const y0 = rot ? cy - rad : cy - oy * Math.abs(sy) - flapPad;
  const y1 = rot ? cy + rad : cy + (h - oy) * Math.abs(sy) + flapPad;
  p.each(x0, y0, x1, y1, (lx, ly, sxPx, syPx) => {
    let dx = lx - cx, dy = ly - cy;
    if (rot) {
      const rx = dx * cos - dy * sin;
      const ry = dx * sin + dy * cos;
      dx = rx; dy = ry;
    }
    const ux = dx / sx;
    const wingFrac = clamp(Math.abs(ux) / halfW);
    const flapShift = flap ? flap * Math.pow(wingFrac, 1.45) : 0;
    const u = Math.floor(ux + ox);
    const v = Math.floor((dy - flapShift) / sy + oy);
    if (u < 0 || v < 0 || u >= w || v >= h) return;
    const c = data[v * w + u];
    if (!c) return;
    if (alpha >= 0.99) p.put(sxPx, syPx, c, 1);
    else p.blendPx(sxPx, syPx, c, alpha);
    if (emit > 0) {
      const r = c & 255, g = (c >>> 8) & 255;
      // Concentrate HDR light strictly in bright gold/white core (g >= 165)
      if (r >= 220 && g >= 165) {
        const k = g >= 230 ? 0.85 : 0.45;
        p.add(sxPx, syPx, c, emit * k * alpha);
      }
    }
  });
}`;
    },
    exports: ['drawFirePhoenixSprite'],
  },
];

const CK_LIGHTNING_EXPORTS = [
  'CK_LIGHTNING_PALETTE', 'buildVoltRamp', 'ckVoltFlicker', 'ckVoltLoopFlicker',
  'plasmaTurbulence', 'plasmaTurbulenceLoop', 'voltToRampIndex',
  'drawPlasmaField', 'drawVoltBloom', 'drawGroundArcPool',
  'makeBoltTree', 'writheBoltTree', 'inkBoltTree',
  'drawCrackleArc', 'drawVoltSpark', 'drawAnamorphicCross',
  'makeLichtenbergCracks', 'drawLichtenbergCracks', 'loopedParticles',
  'TAU', 'clamp', 'lerp', 'smooth', 'seg', 'ease', 'rand', 'rng', 'wrap',
  'noise', 'noise2', 'tileNoise', 'loopNoise', 'fbm', 'WHITE',
];

const CK_DARK_SET_EXPORTS = [
  'CK_DARK_PALETTE', 'CK_DARK_PALETTES', 'buildDarkRamp',
  'darkPulse', 'darkLoopPulse', 'darkShearNoise', 'darkShearNoiseLoop',
  'darkEnergyIndex', 'writeDarkPixel', 'drawHollowAbyssHalo', 'drawAbyssFloorGlow',
  'drawVoidRibbon', 'buildRiftBolt', 'drawBlackFlashBolt', 'drawVoidSpark',
  'drawObsidianShard', 'loopedParticles',
];

const CK_HOLY_RADIANCE_EXPORTS = [
  'RADIANCE_PALETTE', 'buildRadianceRamp', 'radIdx', 'radianceBreath', 'radianceLoopBreath',
  'silkyLightWave', 'silkyLightWaveLoop', 'drawRadiantField', 'drawRadiantHaze', 'drawRadiantHazeLoop',
  'drawConsecratedPool', 'drawSculptedHaloRing', 'drawLightFeather', 'drawSeraphicWingPlume',
  'drawRadiantRibbon', 'drawCelestialFlare', 'drawBenedictionMote', 'loopedParticles',
];

const CK_WIND_SET_EXPORTS = [
  'CK_WIND_PALETTE', 'buildWindRamp', 'windIdx', 'windBreath', 'windLoopBreath',
  'anisoWindNoise', 'anisoWindNoiseLoop', 'drawAeroMistField', 'drawAeroMistLoop',
  'drawSculptedAirRibbon', 'drawWindShearSlash', 'drawWindNeedle', 'drawWindMote',
  'drawNaturalLeaf', 'drawBarometricFlash', 'loopedParticles',
];

const CK_SPIRIT_WIND_EXPORTS = [
  'CK_WIND_PALETTE', 'buildWindRamp', 'ckWindPulse', 'ckWindLoopPulse',
  'windTurbulence', 'windTurbulenceLoop', 'windEnergyToIndex',
  'drawWindField', 'drawWindBloom', 'drawGroundDraftPool',
  'drawWindSpark', 'drawAeroRibbon', 'drawPixelLeaf', 'loopedParticles',
  'makeWindScours', 'drawWindScours',
  'TAU', 'clamp', 'lerp', 'smooth', 'seg', 'ease', 'rand', 'rng', 'wrap',
  'noise', 'noise2', 'tileNoise', 'loopNoise', 'fbm', 'WHITE',
];

const CK_EARTH_EXPORTS = [
  'CK_EARTH_PALETTE', 'buildEarthRamp', 'earthPulse', 'stoneIdx',
  'drawTectonicSlab', 'drawTectonicMonolith', 'drawBoulderMass', 'drawStoneChunk',
  'drawGeomanticSeal', 'makeFaultLines', 'drawFaultLines', 'drawSweptDustWave',
  'drawEarthDustHaze', 'drawEarthDustHazeLoop', 'drawTexturedDustPlume',
  'drawMineralSpark', 'drawSeismicFlash', 'loopedParticles',
];

const CK_WATER_EXPORTS = [
  'CK_WATER_PALETTE', 'buildWaterRamp', 'waterShimmer', 'waterLoopShimmer',
  'evalWaterFlow', 'evalWaterFlowLoop', 'waterToneIndex',
  'drawWaterField', 'drawAquaMist', 'drawAquaMistLoop',
  'drawCausticPool', 'drawSurfArc', 'drawLiquidRibbon',
  'drawWaterDroplet', 'drawFoamMote', 'loopedParticles',
];

const CK_FIRE_EXPORTS = [
  'CK_FIRE_PALETTE', 'buildFireRamp', 'ckFlicker', 'ckLoopFlicker',
  'boilTurbulence', 'boilTurbulenceLoop', 'heatToRampIndex',
  'drawFireField', 'drawFireBloom', 'drawGroundHeatPool',
  'drawCinderSpark', 'drawCurlingWisp', 'loopedParticles',
  'makeMagmaCracks', 'drawMagmaCracks',
];

const CK_ICE_OCTO_EXPORTS = [
  'OCTO_ICE_PALETTE', 'buildOctoIceRamp', 'octoIdx',
  'drawRazorIceSpear', 'drawGlassSliver', 'drawColdMistField',
  'drawIceDustSpeck', 'drawGlacialFlashRays', 'drawColdMistLoop',
  'loopedParticles', 'drawGlacialPolygon', 'drawGlacialCrescent',
];

const CK_ICE_EXPORTS = [
  'CK_ICE_PALETTE', 'buildIceRamp', 'ckIceLoopShimmer', 'ckIceShimmer',
  'iceIdx', 'fillIceTri', 'drawCrystalDagger', 'drawCrystal3D',
  'drawGlassPane', 'drawDiamondSparkle', 'drawFrostSpark',
  'drawHexSnowflake', 'drawFrostFern', 'drawFrostPool',
  'drawIceBloom', 'loopedParticles',
];

const CK_HEALING_EXPORTS = [
  'CK_HEALING_PALETTE', 'CK_HEALING_GOLD', 'buildHealingRamp', 'healIdx', 'goldIdx',
  'healBreath', 'healLoopBreath', 'healTurbulence', 'healTurbulenceLoop',
  'drawSanctuaryMist', 'drawSanctuaryMistLoop', 'drawLotusFloorSeal', 'drawSilkRibbon3D',
  'drawLightPetal', 'drawDewMote', 'drawRenewalRays', 'loopedParticles',
];

const CK_WEAPON_EXPORTS = [
  'CK_SPARK_PALETTE', 'CK_WEAPON_PALETTE', 'TAU', 'WHITE', 'bladeToRampIndex',
  'bladeTurbulence', 'bladeTurbulenceLoop', 'buildWeaponRamp', 'ckLoopShimmer', 'ckShimmer',
  'clamp', 'drawAnamorphicFlare', 'drawBladeShard', 'drawGroundEnergyPool', 'drawSlashCrescent',
  'drawSteelSpark', 'drawWeaponBloom', 'drawWeaponField', 'ease', 'fbm', 'lerp', 'loopNoise',
  'loopedParticles', 'makeGroundScars', 'noise', 'noise2', 'pointOnArc', 'rand', 'rng',
  'seg', 'smooth', 'tangentOnArc', 'tileNoise', 'wrap',
];

const CK_MELEE_EXPORTS = [
  'AXE_PALETTE', 'BLUNT_PALETTE', 'BOW_PALETTE', 'CLAW_PALETTE', 'DAGGER_PALETTE',
  'DUST_PALETTE', 'FIST_PALETTE', 'SPEAR_PALETTE', 'STAFF_PALETTE', 'SWORD_PALETTE',
  'TAU', 'WHIP_PALETTE', 'WHITE', 'WIND_PALETTE', 'buildWeaponKit', 'clamp',
  'drawBacklitDustBillow', 'drawBeveledBladeWave', 'drawCutSeam', 'drawDiamondGlint',
  'drawFacetShard', 'drawFloorLightWash', 'drawImpactSpikes', 'drawKineticShockRing',
  'drawRubbleChunk', 'drawSilkyWindRibbon', 'drawSparkStreak', 'ease', 'lerp', 'loopNoise',
  'loopedParticles', 'noise', 'noise2', 'pointOnArc', 'rampIdx9', 'rand', 'rng',
  'seg', 'smooth', 'tangentOnArc', 'tileNoise', 'wrap',
];

// Registry of live 240fps effects bundled into src/pixelfx-live.js.
// Adding any of the remaining effects is 1 line here!
const EFFECT_SPECS = [
  { id: 'ancient-magic', file: 'skills/ancient-magic.js', deps: { BATTLE_MARGIN_LIB: ['battleMargin'] }, layers: ['back', 'front'], splitBloom: false },
  { id: 'hit-ancient-1', file: 'skills/hit-ancient-1.js', deps: { ANCIENT_HITS_LIB: ['makeAncientHit'] }, splitBloom: false },
  { id: 'hit-ancient-2', file: 'skills/hit-ancient-2.js', deps: { ANCIENT_HITS_LIB: ['makeAncientHit'] }, splitBloom: false },
  { id: 'hit-ancient-3', file: 'skills/hit-ancient-3.js', deps: { ANCIENT_HITS_LIB: ['makeAncientHit'] }, splitBloom: false },
  { id: 'flame-pillar', file: 'skills/flame-pillar.js', splitBloom: true },
  { id: 'hit-fire-1', file: 'skills/hit-fire-1.js', deps: { FIRE_HITS_LIB: ['makeFireHitEffect'] }, splitBloom: true },
  { id: 'hit-fire-2', file: 'skills/hit-fire-2.js', deps: { FIRE_HITS_LIB: ['makeFireHitEffect'] }, splitBloom: true },
  { id: 'hit-fire-3', file: 'skills/hit-fire-3.js', deps: { FIRE_HITS_LIB: ['makeFireHitEffect'] }, splitBloom: true },
  { id: 'sword-slash', file: 'skills/sword-slash.js', splitBloom: true },
  { id: 'double-slash', file: 'skills/double-slash.js', splitBloom: true },
  {
    id: 'sky-judgment',
    file: 'ck-lightning/sky-judgment.js',
    deps: {
      CK_LIGHTNING_LIB: [
        'CK_LIGHTNING_PALETTE', 'buildVoltRamp', 'ckVoltFlicker', 'plasmaTurbulence',
        'drawPlasmaField', 'drawGroundArcPool', 'makeBoltTree', 'writheBoltTree', 'inkBoltTree',
        'drawCrackleArc', 'drawVoltSpark', 'drawAnamorphicCross',
        'makeLichtenbergCracks', 'drawLichtenbergCracks',
      ],
    },
    splitBloom: true,
  },
  // 16 Lightning VFX (ck-lightning)
  { id: 'spark-jolt-arc', file: 'ck-lightning/spark-jolt-arc.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'thundara-strike', file: 'ck-lightning/thundara-strike.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'thundara-burst', file: 'ck-lightning/thundara-burst.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'tempest-spear', file: 'ck-lightning/tempest-spear.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'storm-cage', file: 'ck-lightning/storm-cage.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'arc-whip', file: 'ck-lightning/arc-whip.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'fulgur-nova', file: 'ck-lightning/fulgur-nova.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'rail-surge', file: 'ck-lightning/rail-surge.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'hit-arc-snap', file: 'ck-lightning/hit-arc-snap.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'hit-plasma-pop', file: 'ck-lightning/hit-plasma-pop.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'hit-fork-lash', file: 'ck-lightning/hit-fork-lash.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'hit-volt-shatter', file: 'ck-lightning/hit-volt-shatter.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'hit-ground-jolt', file: 'ck-lightning/hit-ground-jolt.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'after-channel-fade', file: 'ck-lightning/after-channel-fade.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'after-scorch-veins', file: 'ck-lightning/after-scorch-veins.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'after-spark-settle', file: 'ck-lightning/after-spark-settle.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'after-corona-drift', file: 'ck-lightning/after-corona-drift.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'after-tesla-hum', file: 'ck-lightning/after-tesla-hum.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  // 9 Additional Lightning VFX (ck-lightning)
  { id: 'volt-orb', file: 'ck-lightning/volt-orb.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'chain-surge', file: 'ck-lightning/chain-surge.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'thunder-ring', file: 'ck-lightning/thunder-ring.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'spark-burst', file: 'ck-lightning/spark-burst.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'static-motes', file: 'ck-lightning/static-motes.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'ion-updraft', file: 'ck-lightning/ion-updraft.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'volt-afterglow', file: 'ck-lightning/volt-afterglow.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'storm-sparks', file: 'ck-lightning/storm-sparks.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'ground-arcs', file: 'ck-lightning/ground-arcs.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'overcharge-buff', file: 'ck-lightning/overcharge-buff.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'buff-overcharge', file: 'ck-lightning/buff-overcharge.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'debuff-shock', file: 'ck-lightning/debuff-shock.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  { id: 'chain-lightning-cast', file: 'ck-lightning/chain-lightning-cast.js', deps: { CK_LIGHTNING_LIB: CK_LIGHTNING_EXPORTS }, splitBloom: true },
  // 15 Dark / Void VFX (ck-dark-set)
  { id: 'void-collapse', file: 'ck-dark-set/void-collapse.js', deps: { CK_DARK_SET_LIB: CK_DARK_SET_EXPORTS }, splitBloom: true },
  { id: 'umbral-rend', file: 'ck-dark-set/umbral-rend.js', deps: { CK_DARK_SET_LIB: CK_DARK_SET_EXPORTS }, splitBloom: true },
  { id: 'eclipse-judgment', file: 'ck-dark-set/eclipse-judgment.js', deps: { CK_DARK_SET_LIB: CK_DARK_SET_EXPORTS }, splitBloom: true },
  { id: 'nightfall-vortex', file: 'ck-dark-set/nightfall-vortex.js', deps: { CK_DARK_SET_LIB: CK_DARK_SET_EXPORTS }, splitBloom: true },
  { id: 'cataclysm-lance', file: 'ck-dark-set/cataclysm-lance.js', deps: { CK_DARK_SET_LIB: CK_DARK_SET_EXPORTS }, splitBloom: true },
  { id: 'shadow-needle-pierce', file: 'ck-dark-set/shadow-needle-pierce.js', deps: { CK_DARK_SET_LIB: CK_DARK_SET_EXPORTS }, splitBloom: true },
  { id: 'hit-black-flash', file: 'ck-dark-set/hit-black-flash.js', deps: { CK_DARK_SET_LIB: CK_DARK_SET_EXPORTS }, splitBloom: true },
  { id: 'hit-void-rend', file: 'ck-dark-set/hit-void-rend.js', deps: { CK_DARK_SET_LIB: CK_DARK_SET_EXPORTS }, splitBloom: true },
  { id: 'hit-gravity-pinch', file: 'ck-dark-set/hit-gravity-pinch.js', deps: { CK_DARK_SET_LIB: CK_DARK_SET_EXPORTS }, splitBloom: true },
  { id: 'hit-umbra-shatter', file: 'ck-dark-set/hit-umbra-shatter.js', deps: { CK_DARK_SET_LIB: CK_DARK_SET_EXPORTS }, splitBloom: true },
  { id: 'hit-eclipse-flare', file: 'ck-dark-set/hit-eclipse-flare.js', deps: { CK_DARK_SET_LIB: CK_DARK_SET_EXPORTS }, splitBloom: true },
  { id: 'after-spatial-scar', file: 'ck-dark-set/after-spatial-scar.js', deps: { CK_DARK_SET_LIB: CK_DARK_SET_EXPORTS }, splitBloom: true },
  { id: 'after-ink-fallout', file: 'ck-dark-set/after-ink-fallout.js', deps: { CK_DARK_SET_LIB: CK_DARK_SET_EXPORTS }, splitBloom: true },
  { id: 'after-void-scorch', file: 'ck-dark-set/after-void-scorch.js', deps: { CK_DARK_SET_LIB: CK_DARK_SET_EXPORTS }, splitBloom: true },
  { id: 'after-umbral-motes', file: 'ck-dark-set/after-umbral-motes.js', deps: { CK_DARK_SET_LIB: CK_DARK_SET_EXPORTS }, splitBloom: true },
  { id: 'after-abyssal-drift', file: 'ck-dark-set/after-abyssal-drift.js', deps: { CK_DARK_SET_LIB: CK_DARK_SET_EXPORTS }, splitBloom: true },
  // 15 Holy / Light VFX (ck-holy)
  { id: 'lux-covenant', file: 'ck-holy/lux-covenant.js', deps: { CK_HOLY_RADIANCE_LIB: CK_HOLY_RADIANCE_EXPORTS }, splitBloom: true },
  { id: 'aegis-ward', file: 'ck-holy/aegis-ward.js', deps: { CK_HOLY_RADIANCE_LIB: CK_HOLY_RADIANCE_EXPORTS }, splitBloom: true },
  { id: 'aegis-bastion-aoe', file: 'ck-holy/aegis-bastion-aoe.js', deps: { CK_HOLY_RADIANCE_LIB: CK_HOLY_RADIANCE_EXPORTS }, splitBloom: true },
  { id: 'buff-aegis', file: 'ck-holy/buff-aegis.js', deps: { CK_HOLY_RADIANCE_LIB: CK_HOLY_RADIANCE_EXPORTS }, splitBloom: true },
  { id: 'radiant-corona', file: 'ck-holy/radiant-corona.js', deps: { CK_HOLY_RADIANCE_LIB: CK_HOLY_RADIANCE_EXPORTS }, splitBloom: true },
  { id: 'seraph-pinion-volley', file: 'ck-holy/seraph-pinion-volley.js', deps: { CK_HOLY_RADIANCE_LIB: CK_HOLY_RADIANCE_EXPORTS }, splitBloom: true },
  { id: 'sanctuary-chalice', file: 'ck-holy/sanctuary-chalice.js', deps: { CK_HOLY_RADIANCE_LIB: CK_HOLY_RADIANCE_EXPORTS }, splitBloom: true },
  { id: 'solstice-cross-rend', file: 'ck-holy/solstice-cross-rend.js', deps: { CK_HOLY_RADIANCE_LIB: CK_HOLY_RADIANCE_EXPORTS }, splitBloom: true },
  { id: 'glimmer-ray-beam', file: 'ck-holy/glimmer-ray-beam.js', deps: { CK_HOLY_RADIANCE_LIB: CK_HOLY_RADIANCE_EXPORTS }, splitBloom: true },
  { id: 'hit-holy-flare', file: 'ck-holy/hit-holy-flare.js', deps: { CK_HOLY_RADIANCE_LIB: CK_HOLY_RADIANCE_EXPORTS }, splitBloom: true },
  { id: 'hit-holy-feathers', file: 'ck-holy/hit-holy-feathers.js', deps: { CK_HOLY_RADIANCE_LIB: CK_HOLY_RADIANCE_EXPORTS }, splitBloom: true },
  { id: 'hit-holy-seal', file: 'ck-holy/hit-holy-seal.js', deps: { CK_HOLY_RADIANCE_LIB: CK_HOLY_RADIANCE_EXPORTS }, splitBloom: true },
  { id: 'hit-holy-spear', file: 'ck-holy/hit-holy-spear.js', deps: { CK_HOLY_RADIANCE_LIB: CK_HOLY_RADIANCE_EXPORTS }, splitBloom: true },
  { id: 'hit-holy-chime', file: 'ck-holy/hit-holy-chime.js', deps: { CK_HOLY_RADIANCE_LIB: CK_HOLY_RADIANCE_EXPORTS }, splitBloom: true },
  { id: 'after-holy-feathers', file: 'ck-holy/after-holy-feathers.js', deps: { CK_HOLY_RADIANCE_LIB: CK_HOLY_RADIANCE_EXPORTS }, splitBloom: true },
  { id: 'after-consecrated-floor', file: 'ck-holy/after-consecrated-floor.js', deps: { CK_HOLY_RADIANCE_LIB: CK_HOLY_RADIANCE_EXPORTS }, splitBloom: true },
  { id: 'after-halo-embers', file: 'ck-holy/after-halo-embers.js', deps: { CK_HOLY_RADIANCE_LIB: CK_HOLY_RADIANCE_EXPORTS }, splitBloom: true },
  { id: 'after-sunbeam-veil', file: 'ck-holy/after-sunbeam-veil.js', deps: { CK_HOLY_RADIANCE_LIB: CK_HOLY_RADIANCE_EXPORTS }, splitBloom: true },
  { id: 'after-benediction-rise', file: 'ck-holy/after-benediction-rise.js', deps: { CK_HOLY_RADIANCE_LIB: CK_HOLY_RADIANCE_EXPORTS }, splitBloom: true },
  // 15 Wind VFX (ck-wind-set)
  { id: 'haste-tailwind', file: 'ck-wind-set/haste-tailwind.js', deps: { CK_WIND_SET_LIB: CK_WIND_SET_EXPORTS }, splitBloom: true },
  { id: 'buff-haste', file: 'ck-wind-set/buff-haste.js', deps: { CK_WIND_SET_LIB: CK_WIND_SET_EXPORTS }, splitBloom: true },
  { id: 'aero-maelstrom', file: 'ck-wind-set/aero-maelstrom.js', deps: { CK_WIND_SET_LIB: CK_WIND_SET_EXPORTS }, splitBloom: true },
  { id: 'kamaitachi-cross', file: 'ck-wind-set/kamaitachi-cross.js', deps: { CK_WIND_SET_LIB: CK_WIND_SET_EXPORTS }, splitBloom: true },
  { id: 'zephyr-lance', file: 'ck-wind-set/zephyr-lance.js', deps: { CK_WIND_SET_LIB: CK_WIND_SET_EXPORTS }, splitBloom: true },
  { id: 'squall-surge', file: 'ck-wind-set/squall-surge.js', deps: { CK_WIND_SET_LIB: CK_WIND_SET_EXPORTS }, splitBloom: true },
  { id: 'skybreak-downdraft', file: 'ck-wind-set/skybreak-downdraft.js', deps: { CK_WIND_SET_LIB: CK_WIND_SET_EXPORTS }, splitBloom: true },
  { id: 'gale-slice-cut', file: 'ck-wind-set/gale-slice-cut.js', deps: { CK_WIND_SET_LIB: CK_WIND_SET_EXPORTS }, splitBloom: true },
  { id: 'hit-shear-cut', file: 'ck-wind-set/hit-shear-cut.js', deps: { CK_WIND_SET_LIB: CK_WIND_SET_EXPORTS }, splitBloom: true },
  { id: 'hit-vacuum-snap', file: 'ck-wind-set/hit-vacuum-snap.js', deps: { CK_WIND_SET_LIB: CK_WIND_SET_EXPORTS }, splitBloom: true },
  { id: 'hit-gale-spiral', file: 'ck-wind-set/hit-gale-spiral.js', deps: { CK_WIND_SET_LIB: CK_WIND_SET_EXPORTS }, splitBloom: true },
  { id: 'hit-mach-pierce', file: 'ck-wind-set/hit-mach-pierce.js', deps: { CK_WIND_SET_LIB: CK_WIND_SET_EXPORTS }, splitBloom: true },
  { id: 'hit-gust-scatter', file: 'ck-wind-set/hit-gust-scatter.js', deps: { CK_WIND_SET_LIB: CK_WIND_SET_EXPORTS }, splitBloom: true },
  { id: 'after-slipstream-wake', file: 'ck-wind-set/after-slipstream-wake.js', deps: { CK_WIND_SET_LIB: CK_WIND_SET_EXPORTS }, splitBloom: true },
  { id: 'after-settling-leaves', file: 'ck-wind-set/after-settling-leaves.js', deps: { CK_WIND_SET_LIB: CK_WIND_SET_EXPORTS }, splitBloom: true },
  { id: 'after-breeze-currents', file: 'ck-wind-set/after-breeze-currents.js', deps: { CK_WIND_SET_LIB: CK_WIND_SET_EXPORTS }, splitBloom: true },
  { id: 'after-ground-eddies', file: 'ck-wind-set/after-ground-eddies.js', deps: { CK_WIND_SET_LIB: CK_WIND_SET_EXPORTS }, splitBloom: true },
  { id: 'after-wind-chaff', file: 'ck-wind-set/after-wind-chaff.js', deps: { CK_WIND_SET_LIB: CK_WIND_SET_EXPORTS }, splitBloom: true },
  { id: 'windbind-snare', file: 'ck-wind-set/windbind-snare.js', deps: { CK_WIND_SET_LIB: CK_WIND_SET_EXPORTS }, splitBloom: true },
  { id: 'debuff-slow', file: 'ck-wind-set/debuff-slow.js', deps: { CK_WIND_SET_LIB: CK_WIND_SET_EXPORTS }, splitBloom: true },
  { id: 'spirit-windbind-snare', file: 'ck-spirit-wind/windbind-snare.js', deps: { CK_SPIRIT_WIND_LIB: CK_SPIRIT_WIND_EXPORTS }, splitBloom: true },
  { id: 'spirit-debuff-slow', file: 'ck-spirit-wind/debuff-slow.js', deps: { CK_SPIRIT_WIND_LIB: CK_SPIRIT_WIND_EXPORTS }, splitBloom: true },
  { id: 'squall-sweep', file: 'ck-spirit-wind/squall-sweep.js', deps: { CK_SPIRIT_WIND_LIB: CK_SPIRIT_WIND_EXPORTS }, splitBloom: true },
  // 15 Earth VFX (ck-earth)
  { id: 'gaia-cleave', file: 'ck-earth/gaia-cleave.js', deps: { CK_EARTH_LIB: CK_EARTH_EXPORTS }, splitBloom: true },
  { id: 'meteor-crag', file: 'ck-earth/meteor-crag.js', deps: { CK_EARTH_LIB: CK_EARTH_EXPORTS }, splitBloom: true },
  { id: 'seismic-fissure', file: 'ck-earth/seismic-fissure.js', deps: { CK_EARTH_LIB: CK_EARTH_EXPORTS }, splitBloom: true },
  { id: 'monolith-impale', file: 'ck-earth/monolith-impale.js', deps: { CK_EARTH_LIB: CK_EARTH_EXPORTS }, splitBloom: true },
  { id: 'bedrock-bastion', file: 'ck-earth/bedrock-bastion.js', deps: { CK_EARTH_LIB: CK_EARTH_EXPORTS }, splitBloom: true },
  { id: 'stone-jab-spike', file: 'ck-earth/stone-jab-spike.js', deps: { CK_EARTH_LIB: CK_EARTH_EXPORTS }, splitBloom: true },
  { id: 'hit-rock-slam', file: 'ck-earth/hit-rock-slam.js', deps: { CK_EARTH_LIB: CK_EARTH_EXPORTS }, splitBloom: true },
  { id: 'hit-shatter-burst', file: 'ck-earth/hit-shatter-burst.js', deps: { CK_EARTH_LIB: CK_EARTH_EXPORTS }, splitBloom: true },
  { id: 'hit-quake-cleave', file: 'ck-earth/hit-quake-cleave.js', deps: { CK_EARTH_LIB: CK_EARTH_EXPORTS }, splitBloom: true },
  { id: 'hit-rune-fracture', file: 'ck-earth/hit-rune-fracture.js', deps: { CK_EARTH_LIB: CK_EARTH_EXPORTS }, splitBloom: true },
  { id: 'hit-rubble-crush', file: 'ck-earth/hit-rubble-crush.js', deps: { CK_EARTH_LIB: CK_EARTH_EXPORTS }, splitBloom: true },
  { id: 'after-settling-rubble', file: 'ck-earth/settling-rubble.js', deps: { CK_EARTH_LIB: CK_EARTH_EXPORTS }, splitBloom: true },
  { id: 'after-cooling-fissures', file: 'ck-earth/cooling-fissures.js', deps: { CK_EARTH_LIB: CK_EARTH_EXPORTS }, splitBloom: true },
  { id: 'after-dust-plume', file: 'ck-earth/dust-plume.js', deps: { CK_EARTH_LIB: CK_EARTH_EXPORTS }, splitBloom: true },
  { id: 'after-tremor-pebbles', file: 'ck-earth/tremor-pebbles.js', deps: { CK_EARTH_LIB: CK_EARTH_EXPORTS }, splitBloom: true },
  { id: 'after-leyline-motes', file: 'ck-earth/leyline-motes.js', deps: { CK_EARTH_LIB: CK_EARTH_EXPORTS }, splitBloom: true },
  // 15 Water VFX (ck-water)
  { id: 'tidal-surge', file: 'ck-water/tidal-surge.js', deps: { CK_WATER_LIB: CK_WATER_EXPORTS }, splitBloom: true },
  { id: 'maelstrom-vortex', file: 'ck-water/maelstrom-vortex.js', deps: { CK_WATER_LIB: CK_WATER_EXPORTS }, splitBloom: true },
  { id: 'abyssal-geyser', file: 'ck-water/abyssal-geyser.js', deps: { CK_WATER_LIB: CK_WATER_EXPORTS }, splitBloom: true },
  { id: 'monsoon-deluge', file: 'ck-water/monsoon-deluge.js', deps: { CK_WATER_LIB: CK_WATER_EXPORTS }, splitBloom: true },
  { id: 'hydro-torrent', file: 'ck-water/hydro-torrent.js', deps: { CK_WATER_LIB: CK_WATER_EXPORTS }, splitBloom: true },
  { id: 'spring-mist-veil', file: 'ck-water/spring-mist-veil.js', deps: { CK_WATER_LIB: CK_WATER_EXPORTS }, splitBloom: true },
  { id: 'hit-splash-crown', file: 'ck-water/hit-splash-crown.js', deps: { CK_WATER_LIB: CK_WATER_EXPORTS }, splitBloom: true },
  { id: 'hit-hydro-cleave', file: 'ck-water/hit-hydro-cleave.js', deps: { CK_WATER_LIB: CK_WATER_EXPORTS }, splitBloom: true },
  { id: 'hit-bubble-rupture', file: 'ck-water/hit-bubble-rupture.js', deps: { CK_WATER_LIB: CK_WATER_EXPORTS }, splitBloom: true },
  { id: 'hit-riptide-whirl', file: 'ck-water/hit-riptide-whirl.js', deps: { CK_WATER_LIB: CK_WATER_EXPORTS }, splitBloom: true },
  { id: 'hit-pressure-jet', file: 'ck-water/hit-pressure-jet.js', deps: { CK_WATER_LIB: CK_WATER_EXPORTS }, splitBloom: true },
  { id: 'after-surf-recede', file: 'ck-water/after-surf-recede.js', deps: { CK_WATER_LIB: CK_WATER_EXPORTS }, splitBloom: true },
  { id: 'after-drip-settle', file: 'ck-water/after-drip-settle.js', deps: { CK_WATER_LIB: CK_WATER_EXPORTS }, splitBloom: true },
  { id: 'after-caustic-pool', file: 'ck-water/after-caustic-pool.js', deps: { CK_WATER_LIB: CK_WATER_EXPORTS }, splitBloom: true },
  { id: 'after-sea-spray', file: 'ck-water/after-sea-spray.js', deps: { CK_WATER_LIB: CK_WATER_EXPORTS }, splitBloom: true },
  { id: 'after-tide-eddies', file: 'ck-water/after-tide-eddies.js', deps: { CK_WATER_LIB: CK_WATER_EXPORTS }, splitBloom: true },
  // 27 Fire VFX (ck-fire)
  { id: 'inferno-pillar', file: 'ck-fire/inferno-pillar.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'cinder-orb', file: 'ck-fire/cinder-orb.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'blazing-ring', file: 'ck-fire/blazing-ring.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'dragon-jet', file: 'ck-fire/dragon-jet.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'solar-brazier', file: 'ck-fire/solar-brazier.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'ember-burst', file: 'ck-fire/ember-burst.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'cinder-dust', file: 'ck-fire/cinder-dust.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'ember-updraft', file: 'ck-fire/ember-updraft.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'magma-afterglow', file: 'ck-fire/magma-afterglow.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'ember-rain', file: 'ck-fire/ember-rain.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'ground-licks', file: 'ck-fire/ground-licks.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'flame-cleave', file: 'ck-fire/flame-cleave.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'blazing-cross-cut', file: 'ck-fire/blazing-cross-cut.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'meteor-slam', file: 'ck-fire/meteor-slam.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'searing-thrust', file: 'ck-fire/searing-thrust.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'ignite-detonation', file: 'ck-fire/ignite-detonation.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'flame-vortex', file: 'ck-fire/flame-vortex.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'fire-wave', file: 'ck-fire/fire-wave.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'fire-wave-surge', file: 'ck-fire/fire-wave-surge.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'fireball-cast', file: 'ck-fire/fireball-cast.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'ember-valor-buff', file: 'ck-fire/ember-valor-buff.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'buff-valor', file: 'ck-fire/buff-valor.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'scorch-brand-hex', file: 'ck-fire/scorch-brand-hex.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'debuff-burn', file: 'ck-fire/debuff-burn.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'hit-scorch-flare', file: 'ck-fire/hit-scorch-flare.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'hit-ember-shatter', file: 'ck-fire/hit-ember-shatter.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'hit-crimson-whip', file: 'ck-fire/hit-crimson-whip.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'hit-magma-pop', file: 'ck-fire/hit-magma-pop.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'hit-solar-snap', file: 'ck-fire/hit-solar-snap.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'hit-ember-glint', file: 'ck-fire/hit-ember-glint.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'hit-wave-flare-1', file: 'ck-fire/hit-wave-flare-1.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'hit-wave-flare-2', file: 'ck-fire/hit-wave-flare-2.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'hit-wave-flare-3', file: 'ck-fire/hit-wave-flare-3.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'fireball-launch', file: 'ck-fire/fireball-launch.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  { id: 'fireball-impact', file: 'ck-fire/fireball-impact.js', deps: { CK_FIRE_LIB: CK_FIRE_EXPORTS }, splitBloom: true },
  // 20 Ice VFX (ck-ice: 16 _octo_ice + 4 _lib)
  { id: 'glacies-burst', file: 'ck-ice/glacies-burst.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'glacial-fall', file: 'ck-ice/glacial-fall.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'cryo-vortex', file: 'ck-ice/cryo-vortex.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'frost-scythe', file: 'ck-ice/frost-scythe.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'glacier-impale', file: 'ck-ice/glacier-impale.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'subzero-collapse', file: 'ck-ice/subzero-collapse.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'rime-shatter', file: 'ck-ice/rime-shatter.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'frost-shard-dart', file: 'ck-ice/frost-shard-dart.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'ice-barrier-buff', file: 'ck-ice/ice-barrier-buff.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'buff-ice-barrier', file: 'ck-ice/buff-ice-barrier.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'rime-shatter-cast', file: 'ck-ice/rime-shatter-cast.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'debuff-frostbite', file: 'ck-ice/debuff-frostbite.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'blizzard-sweep-squall', file: 'ck-ice/blizzard-sweep-squall.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'hit-rime-slash', file: 'ck-ice/hit-rime-slash.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'hit-crystal-burst', file: 'ck-ice/hit-crystal-burst.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'hit-frost-snap', file: 'ck-ice/hit-frost-snap.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'after-frost-chill', file: 'ck-ice/after-frost-chill.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'hit-ice-slash', file: 'ck-ice/hit-ice-slash.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'hit-ice-crack', file: 'ck-ice/hit-ice-crack.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'hit-ice-pierce', file: 'ck-ice/hit-ice-pierce.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'hit-ice-bloom', file: 'ck-ice/hit-ice-bloom.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'arctic-haze', file: 'ck-ice/arctic-haze.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'shard-drift', file: 'ck-ice/shard-drift.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'frost-curtain', file: 'ck-ice/frost-curtain.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'glacier-vent', file: 'ck-ice/glacier-vent.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'rime-glint', file: 'ck-ice/rime-glint.js', deps: { CK_ICE_OCTO_LIB: CK_ICE_OCTO_EXPORTS }, splitBloom: true },
  { id: 'hail-barrage', file: 'ck-ice/hail-barrage.js', deps: { CK_ICE_LIB: CK_ICE_EXPORTS }, splitBloom: true },
  { id: 'aurora-prism', file: 'ck-ice/aurora-prism.js', deps: { CK_ICE_LIB: CK_ICE_EXPORTS }, splitBloom: true },
  { id: 'frost-dust', file: 'ck-ice/frost-dust.js', deps: { CK_ICE_LIB: CK_ICE_EXPORTS }, splitBloom: true },
  { id: 'snow-squall', file: 'ck-ice/snow-squall.js', deps: { CK_ICE_LIB: CK_ICE_EXPORTS }, splitBloom: true },
  // 15 Healing VFX (ck-healing)
  { id: 'sanctuary-bloom', file: 'ck-healing/sanctuary-bloom.js', deps: { CK_HEALING_LIB: CK_HEALING_EXPORTS }, splitBloom: true },
  { id: 'celestial-canopy', file: 'ck-healing/celestial-canopy.js', deps: { CK_HEALING_LIB: CK_HEALING_EXPORTS }, splitBloom: true },
  { id: 'verdant-fountain', file: 'ck-healing/verdant-fountain.js', deps: { CK_HEALING_LIB: CK_HEALING_EXPORTS }, splitBloom: true },
  { id: 'blossom-waltz', file: 'ck-healing/blossom-waltz.js', deps: { CK_HEALING_LIB: CK_HEALING_EXPORTS }, splitBloom: true },
  { id: 'renewal-chalice', file: 'ck-healing/renewal-chalice.js', deps: { CK_HEALING_LIB: CK_HEALING_EXPORTS }, splitBloom: true },
  { id: 'mend-dew-drop', file: 'ck-healing/mend-dew-drop.js', deps: { CK_HEALING_LIB: CK_HEALING_EXPORTS }, splitBloom: true },
  { id: 'buff-regen', file: 'ck-healing/buff-regen.js', deps: { CK_HEALING_LIB: CK_HEALING_EXPORTS }, splitBloom: true },
  { id: 'heal-burst-bloom', file: 'ck-healing/heal-burst-bloom.js', deps: { CK_HEALING_LIB: CK_HEALING_EXPORTS }, splitBloom: true },
  { id: 'heal-burst-ribbon', file: 'ck-healing/heal-burst-ribbon.js', deps: { CK_HEALING_LIB: CK_HEALING_EXPORTS }, splitBloom: true },
  { id: 'heal-burst-dew', file: 'ck-healing/heal-burst-dew.js', deps: { CK_HEALING_LIB: CK_HEALING_EXPORTS }, splitBloom: true },
  { id: 'heal-burst-starlight', file: 'ck-healing/heal-burst-starlight.js', deps: { CK_HEALING_LIB: CK_HEALING_EXPORTS }, splitBloom: true },
  { id: 'heal-burst-pulse', file: 'ck-healing/heal-burst-pulse.js', deps: { CK_HEALING_LIB: CK_HEALING_EXPORTS }, splitBloom: true },
  { id: 'after-petal-settle', file: 'ck-healing/after-petal-settle.js', deps: { CK_HEALING_LIB: CK_HEALING_EXPORTS }, splitBloom: true },
  { id: 'after-lotus-fade', file: 'ck-healing/after-lotus-fade.js', deps: { CK_HEALING_LIB: CK_HEALING_EXPORTS }, splitBloom: true },
  { id: 'after-dew-drift', file: 'ck-healing/after-dew-drift.js', deps: { CK_HEALING_LIB: CK_HEALING_EXPORTS }, splitBloom: true },
  { id: 'after-sanctuary-aura', file: 'ck-healing/after-sanctuary-aura.js', deps: { CK_HEALING_LIB: CK_HEALING_EXPORTS }, splitBloom: true },
  { id: 'after-sunbeam-motes', file: 'ck-healing/after-sunbeam-motes.js', deps: { CK_HEALING_LIB: CK_HEALING_EXPORTS }, splitBloom: true },
  // 10 Weapon Energy & Ambient VFX (ck-weapon)
  { id: 'ck-crescent-cleave', file: 'ck-weapon/crescent-cleave.js', deps: { CK_WEAPON_LIB: CK_WEAPON_EXPORTS }, splitBloom: true },
  { id: 'ck-cross-rend', file: 'ck-weapon/cross-rend.js', deps: { CK_WEAPON_LIB: CK_WEAPON_EXPORTS }, splitBloom: true },
  { id: 'ck-piercing-lance', file: 'ck-weapon/piercing-lance.js', deps: { CK_WEAPON_LIB: CK_WEAPON_EXPORTS }, splitBloom: true },
  { id: 'ck-whirlwind-reap', file: 'ck-weapon/whirlwind-reap.js', deps: { CK_WEAPON_LIB: CK_WEAPON_EXPORTS }, splitBloom: true },
  { id: 'ck-heavy-sunder', file: 'ck-weapon/heavy-sunder.js', deps: { CK_WEAPON_LIB: CK_WEAPON_EXPORTS }, splitBloom: true },
  { id: 'ck-blade-motes', file: 'ck-weapon/blade-motes.js', deps: { CK_WEAPON_LIB: CK_WEAPON_EXPORTS }, splitBloom: true },
  { id: 'ck-sword-aura', file: 'ck-weapon/sword-aura.js', deps: { CK_WEAPON_LIB: CK_WEAPON_EXPORTS }, splitBloom: true },
  { id: 'ck-steel-afterglow', file: 'ck-weapon/steel-afterglow.js', deps: { CK_WEAPON_LIB: CK_WEAPON_EXPORTS }, splitBloom: true },
  { id: 'ck-spark-shower', file: 'ck-weapon/spark-shower.js', deps: { CK_WEAPON_LIB: CK_WEAPON_EXPORTS }, splitBloom: true },
  { id: 'ck-phantom-cuts', file: 'ck-weapon/phantom-cuts.js', deps: { CK_WEAPON_LIB: CK_WEAPON_EXPORTS }, splitBloom: true },
  { id: 'armor-break-sunder', file: 'ck-weapon/armor-break-sunder.js', deps: { CK_WEAPON_LIB: CK_WEAPON_EXPORTS }, splitBloom: true },
  { id: 'power-break-rend', file: 'ck-weapon/power-break-rend.js', deps: { CK_WEAPON_LIB: CK_WEAPON_EXPORTS }, splitBloom: true },
  { id: 'debuff-armor-break', file: 'ck-weapon/debuff-armor-break.js', deps: { CK_WEAPON_LIB: CK_WEAPON_EXPORTS }, splitBloom: true },
  { id: 'debuff-power-break', file: 'ck-weapon/debuff-power-break.js', deps: { CK_WEAPON_LIB: CK_WEAPON_EXPORTS }, splitBloom: true },
  // 10 Physical Melee Strike VFX (ck-melee)
  { id: 'ck-sword-cleave', file: 'ck-melee/sword-cleave.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'ck-claw-rend', file: 'ck-melee/claw-rend.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'ck-blunt-crush', file: 'ck-melee/blunt-crush.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'ck-dagger-flurry', file: 'ck-melee/dagger-flurry.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'ck-spear-pierce', file: 'ck-melee/spear-pierce.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'ck-staff-strike', file: 'ck-melee/staff-strike.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'ck-bow-shot', file: 'ck-melee/bow-shot.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'ck-axe-cleave', file: 'ck-melee/axe-cleave.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'ck-whip-lash', file: 'ck-melee/whip-lash.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'ck-fist-combo', file: 'ck-melee/fist-combo.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  // 20 Physical Melee On-Hit Bursts (ck-melee)
  { id: 'hit-sword-1', file: 'ck-melee/hit-sword-1.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'hit-sword-2', file: 'ck-melee/hit-sword-2.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'hit-claw-1', file: 'ck-melee/hit-claw-1.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'hit-claw-2', file: 'ck-melee/hit-claw-2.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'hit-blunt-1', file: 'ck-melee/hit-blunt-1.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'hit-blunt-2', file: 'ck-melee/hit-blunt-2.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'hit-bow-1', file: 'ck-melee/hit-bow-1.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'hit-bow-2', file: 'ck-melee/hit-bow-2.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'hit-dagger-1', file: 'ck-melee/hit-dagger-1.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'hit-dagger-2', file: 'ck-melee/hit-dagger-2.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'hit-spear-1', file: 'ck-melee/hit-spear-1.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'hit-spear-2', file: 'ck-melee/hit-spear-2.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'hit-staff-1', file: 'ck-melee/hit-staff-1.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'hit-staff-2', file: 'ck-melee/hit-staff-2.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'hit-axe-1', file: 'ck-melee/hit-axe-1.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'hit-axe-2', file: 'ck-melee/hit-axe-2.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'hit-whip-1', file: 'ck-melee/hit-whip-1.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'hit-whip-2', file: 'ck-melee/hit-whip-2.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'hit-fist-1', file: 'ck-melee/hit-fist-1.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'hit-fist-2', file: 'ck-melee/hit-fist-2.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  // 4 Physical Melee Lingering After-Sparks (ck-melee)
  { id: 'after-sparks-steel', file: 'ck-melee/after-sparks-steel.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'after-sparks-glint', file: 'ck-melee/after-sparks-glint.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'after-sparks-heavy', file: 'ck-melee/after-sparks-heavy.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  { id: 'after-sparks-chime', file: 'ck-melee/after-sparks-chime.js', deps: { CK_MELEE_LIB: CK_MELEE_EXPORTS }, splitBloom: true },
  // 5 Elemental Benchmark VFX (distributed in their elemental packs)
  {
    id: 'ck-bench-rime-shatter',
    file: 'ck-ice/ice-glacier-burst.js',
    deps: {
      CK_ICE_OCTO_LIB: ['OCTO_ICE_PALETTE', 'buildOctoIceRamp', 'octoIdx', 'drawGlassSliver', 'drawColdMistField', 'drawIceDustSpeck'],
      CK_BENCHMARKS_MATH_LIB: ['drawAnamorphicGlint', 'TAU', 'clamp', 'lerp', 'smooth', 'seg', 'ease', 'rand', 'rng', 'noise', 'noise2', 'WHITE'],
    },
    splitBloom: true,
  },
  {
    id: 'ck-bench-volt-judgment',
    file: 'ck-lightning/lightning-judgment-arc.js',
    deps: {
      CK_LIGHTNING_LIB: [
        'CK_LIGHTNING_PALETTE', 'buildVoltRamp', 'ckVoltFlicker',
        'plasmaTurbulence', 'drawPlasmaField', 'drawVoltBloom', 'drawGroundArcPool',
        'makeBoltTree', 'writheBoltTree', 'inkBoltTree',
        'TAU', 'clamp', 'lerp', 'smooth', 'seg', 'ease', 'rand', 'rng', 'WHITE',
      ],
      CK_BENCHMARKS_MATH_LIB: ['drawAnamorphicGlint'],
    },
    splitBloom: true,
  },
  {
    id: 'ck-bench-gale-rend',
    file: 'ck-wind-set/wind-tempest-cleave.js',
    deps: {
      CK_WIND_SET_LIB: ['CK_WIND_PALETTE', 'buildWindRamp', 'windIdx', 'windBreath', 'anisoWindNoise', 'drawAeroMistField'],
      CK_BENCHMARKS_MATH_LIB: ['TAU', 'clamp', 'lerp', 'smooth', 'seg', 'ease', 'rng', 'hex'],
    },
    splitBloom: true,
  },
  {
    id: 'ck-bench-solstice-lance',
    file: 'ck-holy/holy-seraphic-lance.js',
    deps: {
      CK_HOLY_RADIANCE_LIB: ['RADIANCE_PALETTE', 'buildRadianceRamp', 'radIdx', 'radianceBreath', 'silkyLightWave', 'drawRadiantField', 'drawRadiantHaze'],
      CK_BENCHMARKS_MATH_LIB: ['drawAnamorphicGlint', 'TAU', 'clamp', 'lerp', 'smooth', 'seg', 'ease', 'rand', 'rng', 'WHITE'],
    },
    splitBloom: true,
  },
  {
    id: 'ck-bench-abyssal-rend',
    file: 'ck-dark-set/dark-crimson-eclipse.js',
    deps: {
      CK_DARK_SET_LIB: ['CK_DARK_PALETTE', 'buildDarkRamp', 'darkPulse', 'darkShearNoise', 'darkEnergyIndex', 'writeDarkPixel', 'drawHollowAbyssHalo', 'drawAbyssFloorGlow', 'drawVoidRibbon'],
      CK_BENCHMARKS_MATH_LIB: ['makeBoltPath', 'drawAnamorphicGlint', 'TAU', 'clamp', 'lerp', 'smooth', 'seg', 'ease', 'rng'],
    },
    splitBloom: true,
  },
];

function stripModule(code) {
  return code
    .replace(/^\s*import\s+[\s\S]*?from\s+["'][^"']+["'];?\s*$/gm, '')
    .replace(/^\s*export\s+\{[^}]*\}(?:\s*from\s+["'][^"']+["'])?;?\s*$/gm, '')
    .replace(/^\s*export\s+\*\s+from\s+["'][^"']+["'];?\s*$/gm, '')
    .replace(/^\s*export\s+(?=(?:const|let|var|function|class)\b)/gm, '');
}

function depPrelude(deps) {
  if (!deps) return '';
  return Object.entries(deps)
    .map(([lib, syms]) => `    const { ${syms.join(', ')} } = ${lib};`)
    .join('\n');
}

function toVarId(id) {
  return 'MOD_' + id.replace(/[^a-z0-9]+/gi, '_').toUpperCase();
}

const coreBundle = CORE_FILES.map((file) => {
  let src = stripModule(readFileSync(join(CORE_DIR, file), 'utf8'));
  if (file === 'particles.js') src = src.replace(/\bclass Particles\b/g, 'class SimpleParticles');
  return `  // === core/${file} ===\n` + src;
}).join('\n\n');

const libBlocks = HELPER_LIBS.map((lib) => {
  const body = lib.custom ? lib.custom() : stripModule(readFileSync(join(FX_DIR, lib.file), 'utf8'));
  const prelude = depPrelude(lib.deps);
  return `  const ${lib.name} = (() => {
${prelude}
${body}
    return { ${lib.exports.join(', ')} };
  })();`;
}).join('\n\n');

const metaEntries = {};
const modBlocks = [];
const modMapEntries = [];
const exportedMods = [];

for (const spec of EFFECT_SPECS) {
  const fullPath = join(FX_DIR, spec.file);
  const loaded = await import(pathToFileURL(fullPath).href);
  const meta = loaded.meta ?? {};
  const w = meta.size?.[0] ?? 128;
  const h = meta.size?.[1] ?? 128;
  const pivot = meta.origin ?? [Math.floor(w / 2), Math.floor(h / 2)];
  const durationMs = Math.round((meta.duration ?? 1) * 1000);
  const hasCreate = typeof loaded.create === 'function';
  const hasDraw = typeof loaded.draw === 'function';
  const hasDrawBack = typeof loaded.drawBack === 'function';

  const varName = toVarId(spec.id);
  exportedMods.push(varName);
  modMapEntries.push(`  '${spec.id}': PIXELFX.${varName},`);

  const rawSrc = readFileSync(fullPath, 'utf8');
  let body = stripModule(rawSrc)
    .replace(/^\s*export\s+const\s+\{\s*meta\s*,\s*create\s*\}\s*=/gm, 'const { meta, create } =')
    .replace(/^\s*export\s+const\s+\{\s*meta\s*,\s*draw\s*\}\s*=/gm, 'const { meta, draw } =');
  const prelude = depPrelude(spec.deps);
  const retFields = ['meta', ...(hasCreate ? ['create'] : []), ...(hasDraw ? ['draw'] : []), ...(hasDrawBack ? ['drawBack'] : [])];

  modBlocks.push(`  const ${varName} = (() => {
${prelude}
${body}
    return { ${retFields.join(', ')} };
  })();`);

  if (spec.layers?.length) {
    for (const layer of spec.layers) {
      metaEntries[`${spec.id}-${layer}`] = {
        w, h, pivot, durationMs, layer, baseName: spec.id,
        ...(spec.splitBloom ? { splitBloom: true } : {}),
        loop: Boolean(meta.loop),
        stateless: !hasCreate,
      };
    }
  } else {
    metaEntries[spec.id] = {
      w, h, pivot, durationMs, layer: 'front', baseName: spec.id,
      ...(spec.splitBloom ? { splitBloom: true } : {}),
      loop: Boolean(meta.loop),
      stateless: !hasCreate,
    };
  }
}

// Inject pilfer-fx & hit-pilfer-1/2/3 metadata so build-pixelfx-live.mjs preserves them
metaEntries['pilfer-fx'] = {
  w: 480, h: 270, pivot: [0, 0], durationMs: 3200, layer: 'front', baseName: 'pilfer-fx', splitBloom: true, stateless: true,
};
for (const v of [1, 2, 3]) {
  metaEntries[`hit-pilfer-${v}`] = {
    w: 128, h: 128, pivot: [64, 66], durationMs: 460, layer: 'front', baseName: `hit-pilfer-${v}`, splitBloom: true, stateless: false,
  };
}

const out = `// Chronicle Keeper — Zero-Dependency LIVE 240fps pixelfx Runtime
// Auto-generated by tools/build-pixelfx-live.mjs from verified pixelfx sources.
// Effects: ${EFFECT_SPECS.map((s) => s.id).join(', ')}

const PIXELFX = (() => {
  const stockActor = () => null;
  const BACKDROPS = ['dark', 'light', 'clear'];

${coreBundle}

${libBlocks}

${modBlocks.join('\n\n')}

  function brokenRingSolid(p, x, y, r, th, segs, brk, c, c2 = c, k = 1, sy = 1, maxY = Infinity) {
    if (r <= 0 || k <= 0) return;
    const full = TAU / segs.length;
    for (const s of segs) {
      const span = full * (1 - s.gap * brk) + 0.02, rr = r * (1 + s.dr * brk), m = Math.max(4, Math.ceil(rr * span * 1.8));
      for (let j = 0; j <= m; j++) {
        const u = j / m, ang = s.a + (u - 0.5) * span, w = Math.max(0.5, th * (s.w ?? 1) * (1 - brk * Math.pow(Math.abs(2 * u - 1), 1.6)));
        const ca = Math.cos(ang), sa = Math.sin(ang);
        for (let o = -w / 2; o <= w / 2 + 0.01; o += 0.5) {
          if (y + sa * (rr + o) * sy < maxY) {
            if (k >= 1) p.px(x + ca * (rr + o), y + sa * (rr + o) * sy, o > -0.26 ? c : c2);
            else p.dot(x + ca * (rr + o), y + sa * (rr + o) * sy, o > -0.26 ? c : c2, k);
          }
        }
      }
    }
  }
  const PILFER_HIT_PAL = ['#1d1036', '#6a0824', '#b41038', '#d81642', '#ff4268', '#ff9eb4', '#fff5f8', '#ffffff'];
  function makePilferHitEffect(variant) {
    const duration = 0.46;
    const meta = {
      name: 'Pilfer hit ' + variant,
      desc: 'Shadowblade crimson-umbral dagger impact burst ' + variant + '.',
      tags: ['skills', 'hit', 'dark', 'crimson', 'pilfer'],
      size: [128, 128],
      origin: [64, 66],
      duration,
      loop: false,
      fps: 30,
      bg: 'dark',
      options: { palette: PILFER_HIT_PAL, seed: 8300 + variant * 97 },
    };
    const { spikes: impSpikes, star: impStar } = IMPACTS_LIB;
    const { slash, sliver } = MELEE_LIB;
    function create(o) {
      const C = fit(o.palette, 8);
      const R = new Rng(o.seed);
      const RAMP_SL = [C[1], C[2], C[3], C[4], C[5], C[6]];
      const STAR_C = [C[2], C[3], C[4], C[6]];
      const C_PLUM = hex('#7d2078');
      const C_GOLD = hex('#ffd252');
      const ps = new Particles({ rng: R, ground: () => 999, sparks: [WHITE, C[6], C[4], C[2]] });
      const lights = new Lights();
      const sp8 = impSpikes(R, 8, variant === 1 ? -0.58 : variant === 2 ? 0.56 : 0, {
        len: [12, 22], w: [1.8, 3.0], fwd: 1.3, back: 0.6, jag: 0.46,
      });
      const ringSegs = Array.from({ length: 5 }, (_, i) => ({
        a: (i / 5) * TAU + R.range(-0.18, 0.18),
        gap: R.range(0.38, 0.72),
        dr: R.range(0.18, 0.72),
        w: R.range(0.8, 1.25),
      }));
      const slivers = Array.from({ length: 6 }, () => ({
        a: R.range(0, TAU),
        r0: R.range(8, 14),
        r1: R.range(24, 42),
        arc: R.range(0.28, 0.55),
        t0: R.range(0.02, 0.09),
        dur: R.range(0.20, 0.30),
        col: R.chance(0.45) ? C[6] : R.chance(0.5) ? C[4] : C_PLUM,
      }));
      let t = 0;
      let init = false;
      return {
        update(dt) {
          t += dt;
          if (!init) {
            init = true;
            lights.add(0, 0, 44, C[4], 0.86, 0.22);
            lights.add(0, 0, 22, WHITE, 0.96, 0.10);
            const cnt = variant === 3 ? 28 : 22;
            for (let i = 0; i < cnt; i++) {
              const a = (i / cnt) * TAU + R.range(-0.22, 0.22);
              const spd = R.range(55, 138);
              ps.spawn(
                P.SPARK, R.range(-4, 4), R.range(-4, 4),
                Math.cos(a) * spd, Math.sin(a) * spd,
                R.range(0.18, 0.38),
                i % 7 === 0 ? C_GOLD : i % 3 === 0 ? C[6] : i % 3 === 1 ? C[4] : C_PLUM
              );
            }
          }
          ps.update(dt);
          lights.update(dt);
        },
        draw(p, tt) {
          const u = clamp(tt / duration);
          if (u >= 1) return;
          if (tt < 0.028) {
            p.circle(0, 0, 9, WHITE);
            p.glow(0, 0, 26, WHITE, 0.65);
          }
          if (tt < 0.16) {
            const su = tt / 0.16;
            const sc = (1 - smooth(0.03, 0.16, tt)) * (variant === 3 ? 1.15 : 1.0);
            const th = Math.max(0.32, 1 - su * 0.72);
            if (sc > 0.08) impStar(p, 0, 0, sp8, sc, th, STAR_C, 1, 2.0);
          }
          const rotBase = variant === 1 ? -0.58 : variant === 2 ? 0.56 : 0.12;
          slash(p, {
            cx: 0, cy: 0, R: 28, sy: 0.85, rot: rotBase, a0: -0.9, dir: variant === 2 ? -1 : 1,
            span: 2.35, W: 7.5, t0: 0, sweep: 0.09, hold: 0.03, trail: 0.13, ramp: RAMP_SL, hot: 0.65, lens: true,
          }, tt);
          if (variant !== 2) {
            slash(p, {
              cx: 0, cy: 0, R: 24, sy: 0.85, rot: rotBase + 1.48, a0: -0.7, dir: -1,
              span: 2.1, W: 5.5, t0: 0.02, sweep: 0.08, hold: 0.02, trail: 0.11, ramp: RAMP_SL, hot: 0.45, lens: true,
            }, tt);
          }
          if (tt < 0.26) {
            const ru = tt / 0.26;
            const rr = 8 + 34 * ease.outCubic(ru);
            brokenRingSolid(p, 0, 0, rr, Math.max(0.7, 3.2 * (1 - ru * 0.8)), ringSegs, ru * 0.9, C[6], C[4], 1, 0.88);
            p.glowRing(0, 0, rr, 5, C[4], 0.34 * (1 - ru));
          }
          for (const sv of slivers) {
            const st = tt - sv.t0;
            if (st < 0 || st >= sv.dur) continue;
            const su = st / sv.dur;
            const rad = lerp(sv.r0, sv.r1, ease.outCubic(su));
            sliver(p, 0, 0, sv.a, rad, sv.arc * (1 - su * 0.6), sv.col, 1);
          }
          ps.draw(p, 'front');
          lights.draw(p);
        },
      };
    }
    return { meta, create };
  }
  const MOD_HIT_PILFER_1 = makePilferHitEffect(1);
  const MOD_HIT_PILFER_2 = makePilferHitEffect(2);
  const MOD_HIT_PILFER_3 = makePilferHitEffect(3);

  return {
    createFrame,
    clearFrame,
    createFx,
    painterFor,
    Painter,
    TAU,
    clamp,
    lerp,
    smooth,
    seg,
    wrap,
    ease,
    noise2,
    fbm,
    curl2D,
    projectGround,
    rng,
    Rng,
    hex,
    mix,
    rgb,
    WHITE,
    ramp,
    RAMP,
    Lights,
    sparkle,
    band,
    burst,
    fly,
    flyV,
    ...IMPACTS_LIB,
    ...MELEE_LIB,
    ...PHOENIX_SPRITE_LIB,
    sculptedFlameRibbon,
    volumetricFirePlume,
    facetedCrystalFang,
    specularShardPane,
    star,
    ngon,
    bolt,
    forks,
${exportedMods.map((n) => `    ${n},`).join('\n')}
    MOD_HIT_PILFER_1,
    MOD_HIT_PILFER_2,
    MOD_HIT_PILFER_3,
  };
})();

export const PIXELFX_CORE = PIXELFX;

export function frameToHdrBuffers(f, colorU8, emitU8) {
  const C = f.color;
  const L = f.light;
  const n = f.w * f.h;
  const dstC = new Uint32Array(colorU8.buffer, colorU8.byteOffset, n);
  const dstE = new Uint32Array(emitU8.buffer, emitU8.byteOffset, n);
  dstC.fill(0);
  dstE.fill(0);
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
      const la = lr > lg ? (lr > lb ? lr : lb) : (lg > lb ? lg : lb);
      dstE[i] = (255 << 24) | la;
      if (a < 255) {
        const pa = a / 255;
        const na = Math.min(1, Math.max(pa, la / 255));
        if (na > 0) {
          r = Math.min(255, ((r * pa + lr) / na) | 0);
          g = Math.min(255, ((g * pa + lg) / na) | 0);
          b = Math.min(255, ((b * pa + lb) / na) | 0);
          a = (na * 255) | 0;
        }
      } else {
        r = Math.min(255, r + lr);
        g = Math.min(255, g + lg);
        b = Math.min(255, b + lb);
      }
    }
    dstC[i] = ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
  }
}

export const LIVE_PIXELFX_META = ${JSON.stringify(metaEntries, null, 2)};

export function isLivePixelfx(name) {
  return Object.hasOwn(LIVE_PIXELFX_META, name);
}

const MOD_BY_BASE = {
${modMapEntries.join('\n')}
  'hit-pilfer-1': PIXELFX.MOD_HIT_PILFER_1,
  'hit-pilfer-2': PIXELFX.MOD_HIT_PILFER_2,
  'hit-pilfer-3': PIXELFX.MOD_HIT_PILFER_3,
};

const simCache = new Map();
const surfaceCache = new Map();
const MAX_SIM_CACHE = 32;
const MAX_SURFACE_CACHE = 36;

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

// Single-pass zero-alloc luminous bloom mask for Chronicle Keeper's 3-band bloom pyramid.
function computeCkLuminousBloomFast(compU32, lightU32, ckBloomU32) {
  ckBloomU32.fill(0);
  const n = compU32.length;
  for (let i = 0; i < n; i++) {
    const c = compU32[i];
    const l = lightU32 ? lightU32[i] : 0;
    const a = (c >>> 24) & 255;
    const la = (l >>> 24) & 255;
    if (a === 0 && la === 0) continue;
    if (a > 0) {
      const r = c & 255;
      const g = (c >>> 8) & 255;
      const b = (c >>> 16) & 255;
      const luma = r > g ? (r > b ? r : b) : (g > b ? g : b);
      const bright = luma > 105 ? Math.min(1, (luma - 105) / 145) : 0;
      const k = Math.max((la / 255) * 0.78, bright * bright * 0.52);
      if (k > 0) {
        ckBloomU32[i] = (Math.round(a * k) << 24) | (b << 16) | (g << 8) | r;
      }
    } else if (la > 0) {
      ckBloomU32[i] = l;
    }
  }
}

// Single-pass zero-alloc composite (color + light -> compU32) + premul light split (lightU32) for 3-band bloom pyramid.
function compositeAndSplitFast(f, compU32, lightU32) {
  compU32.fill(0);
  lightU32.fill(0);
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
      const la = lr > lg ? (lr > lb ? lr : lb) : (lg > lb ? lg : lb);
      const inv = 255 / la;
      const ur = Math.min(255, (lr * inv + 0.5) | 0);
      const ug = Math.min(255, (lg * inv + 0.5) | 0);
      const ub = Math.min(255, (lb * inv + 0.5) | 0);
      lightU32[i] = (la << 24) | (ub << 16) | (ug << 8) | ur;
      if (a < 255) {
        const pa = a / 255;
        const pr = r * pa + lr;
        const pg = g * pa + lg;
        const pb = b * pa + lb;
        const na = Math.min(1, Math.max(pa, la / 255));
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
    compU32[i] = ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);
  }
}

function resolveSeed(mod, seed) {
  const defaultSeed = mod.meta?.options?.seed ?? 1;
  return seed === 1 ? defaultSeed : (defaultSeed + seed * 131);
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
    const fx = PIXELFX.createFx(mod, { x: pivot[0], y: pivot[1], seed: resolveSeed(mod, seed) });
    fx.update(0);
    entry = { fx, t: 0 };
    simCache.set(key, entry);
  }
  const delta = targetT - entry.t;
  if (delta > 0) {
    if (delta <= 0.020) {
      entry.fx.update(delta);
    } else {
      const steps = Math.ceil(delta * 240);
      const stepDt = delta / steps;
      for (let i = 0; i < steps; i++) entry.fx.update(stepDt);
    }
    entry.t = targetT;
  }
  return entry.fx;
}

function getSurface(name, seed, w, h, needSplit, optKey = '') {
  const key = optKey ? name + ':' + seed + ':' + optKey : name + ':' + seed;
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
    surf = {
      canvas, ctx, img, u32, frame,
      renderedT: -1,
      lightCanvas: null, lightCtx: null, lightImg: null, lightU32: null,
      ckBloomCanvas: null, ckBloomCtx: null, ckBloomImg: null, ckBloomU32: null,
      splitRenderedT: -1,
    };
    surfaceCache.set(key, surf);
  }
  if (needSplit && !surf.lightCanvas) {
    const lc = document.createElement('canvas');
    lc.width = w;
    lc.height = h;
    const lctx = lc.getContext('2d');
    const limg = lctx.createImageData(w, h);
    surf.lightCanvas = lc;
    surf.lightCtx = lctx;
    surf.lightImg = limg;
    surf.lightU32 = new Uint32Array(limg.data.buffer);
  }
  if (needSplit && !surf.ckBloomCanvas) {
    const bc = document.createElement('canvas');
    bc.width = w;
    bc.height = h;
    const bctx = bc.getContext('2d');
    const bimg = bctx.createImageData(w, h);
    surf.ckBloomCanvas = bc;
    surf.ckBloomCtx = bctx;
    surf.ckBloomImg = bimg;
    surf.ckBloomU32 = new Uint32Array(bimg.data.buffer);
  }
  return surf;
}

function drawFrameToSurface(meta, surf, targetT, seed, opts = null) {
  PIXELFX.clearFrame(surf.frame);
  if (meta.stateless) {
    const mod = MOD_BY_BASE[meta.baseName];
    const p = PIXELFX.painterFor(surf.frame);
    p.place(meta.pivot[0], meta.pivot[1], false, 0);
    const fxSeed = resolveSeed(mod, seed);
    const mergedOpts = { ...(mod.meta?.options ?? {}), ...(opts ?? {}), seed: fxSeed };
    if (meta.layer === 'back' && mod.drawBack) mod.drawBack(p, targetT, mergedOpts);
    else mod.draw(p, targetT, mergedOpts);
  } else {
    const fx = getOrAdvanceSim(meta.baseName, meta.pivot, seed, targetT);
    if (meta.baseName === 'ancient-magic') {
      fx.draw(surf.frame, meta.layer);
    } else {
      fx.draw(surf.frame);
    }
  }
}

export function renderLivePixelfxCanvas(name, elapsedSec, seed = 1, opts = null) {
  if (name === 'pilfer-fx') {
    const res = renderPilferLive(elapsedSec, 360, 206, 120, 206, 140, seed);
    return { canvas: res.frontCanvas, pivot: [0, 0], w: 480, h: 270 };
  }
  const meta = LIVE_PIXELFX_META[name];
  if (!meta) return null;
  const durSec = meta.durationMs / 1000;
  const targetT = meta.loop
    ? (durSec > 0 ? ((elapsedSec % durSec) + durSec) % durSec : 0)
    : Math.max(0, Math.min(durSec, elapsedSec));
  const optKey = opts?.palette ? opts.palette.join(',') : '';
  const surf = getSurface(name, seed, meta.w, meta.h, false, optKey);
  if (surf.renderedT !== targetT) {
    drawFrameToSurface(meta, surf, targetT, seed, opts);
    compositeFrameFast(surf.frame, surf.u32);
    surf.ctx.putImageData(surf.img, 0, 0);
    surf.renderedT = targetT;
  }
  return { canvas: surf.canvas, pivot: meta.pivot, w: meta.w, h: meta.h };
}

export function renderLivePixelfxSplit(name, elapsedSec, seed = 1, opts = null) {
  if (name === 'pilfer-fx') {
    const res = renderPilferLive(elapsedSec, 360, 206, 120, 206, 140, seed);
    return { canvas: res.frontCanvas, lightCanvas: res.lightCanvas, pivot: [0, 0], w: 480, h: 270 };
  }
  const meta = LIVE_PIXELFX_META[name];
  if (!meta) return null;
  const durSec = meta.durationMs / 1000;
  const targetT = meta.loop
    ? (durSec > 0 ? ((elapsedSec % durSec) + durSec) % durSec : 0)
    : Math.max(0, Math.min(durSec, elapsedSec));
  const optKey = opts?.palette ? opts.palette.join(',') : '';
  const surf = getSurface(name, seed, meta.w, meta.h, true, optKey);
  if (surf.splitRenderedT !== targetT) {
    drawFrameToSurface(meta, surf, targetT, seed, opts);
    compositeAndSplitFast(surf.frame, surf.u32, surf.lightU32);
    computeCkLuminousBloomFast(surf.u32, surf.lightU32, surf.ckBloomU32);
    surf.ctx.putImageData(surf.img, 0, 0);
    surf.lightCtx.putImageData(surf.lightImg, 0, 0);
    surf.ckBloomCtx.putImageData(surf.ckBloomImg, 0, 0);
    surf.splitRenderedT = targetT;
    surf.renderedT = targetT;
  }
  return {
    canvas: surf.canvas,
    lightCanvas: surf.lightCanvas,
    ckBloomCanvas: surf.ckBloomCanvas,
    pivot: meta.pivot,
    w: meta.w,
    h: meta.h,
  };
}

${readFileSync(resolve(ROOT, 'tools', 'pilfer-live-addon.js'), 'utf8')}
`;

writeFileSync(OUT_FILE, out, 'utf8');
console.log(`Generated ${OUT_FILE} (${(Buffer.byteLength(out, 'utf8') / 1024).toFixed(1)} KB, ${Object.keys(metaEntries).length} live entries)`);
