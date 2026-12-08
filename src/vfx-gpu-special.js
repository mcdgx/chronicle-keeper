// Pure-GPU 1:1 WebGL2 Faithful Port of Ancient Magic, Pilfer & Remaining Hit Bursts (11 FX):
//   ancient-magic, hit-ancient-1, hit-ancient-2, hit-ancient-3,
//   pilfer-fx, hit-pilfer-1, hit-pilfer-2, hit-pilfer-3,
//   hit-fire-1, hit-fire-2, hit-fire-3
// 100% Mobile-Safe WebGL2: precision highp int; + uniform vec4 arrays + gl.uniform4fv (zero vec3[]!).

import { samplePilferTrajectory } from './pixelfx-live.js';
import {
  TAU, PIX_W, PIX_H, clamp, lerp, wrap, seg, smooth, ease, rng, Rng,
  hexToRgb01, mixRgb, invAcesRgb, scaleRgb, packRgbArray,
  resolveUnitLayout, GLSL_NOISE_CORE, BOX_VS, GpuDraw2D,
} from './vfx-gpu-core.js';

// ============================================================================
// Exact Original Hex Palettes (Inverse-ACES body + true HDR top highlights)
// Index 0 = brightest .. 8 = deepest
// ============================================================================
function makeRamp(hexList, boosts = [2.65, 2.05, 1.56, 1.22]) {
  const raw = hexList.map(hexToRgb01);
  const C = raw.map((c, i) => (
    i === 0 ? scaleRgb(c, boosts[0])
      : i === 1 ? scaleRgb(c, boosts[1])
        : i === 2 ? scaleRgb(c, boosts[2])
          : i === 3 ? scaleRgb(c, boosts[3])
            : invAcesRgb(c)
  ));
  return {
    C,
    flat: packRgbArray(C), // 9 * 4 = 36 floats (vec4 aligned for Android Adreno/Mali!)
    glowHi: scaleRgb(raw[1], 2.25),
    glowMid: scaleRgb(mixRgb(raw[3], raw[4], 0.5), 1.75),
    glowLo: scaleRgb(mixRgb(raw[5], raw[6], 0.5), 1.32),
  };
}

// 0: Octopath Ancient Magic (exact hex colors from MOD_ANCIENT_MAGIC)
const ANCIENT_PAL = makeRamp([
  '#ffffff', '#fff9ee', '#f4eeff', '#dcd0fa', '#b69eeb', '#7b52d1', '#522e9e', '#351d6e', '#231347',
]);

// 1: Pilfer Crimson Slash (exact PF_RAMP_SLASH + PF_RAMP_CRIMSON)
const PILFER_SLASH_PAL = makeRamp([
  '#ffffff', '#fff5f8', '#ff9eb4', '#ff4268', '#d81642', '#b41038', '#720a28', '#4a061c', '#1d1036',
]);

// 2: Pilfer Umbral Rift (exact PF_RAMP_RIFT + PF_RAMP_UMBRAL)
const PILFER_RIFT_PAL = makeRamp([
  '#ffffff', '#fff4f8', '#ff96b4', '#ff2854', '#c62468', '#942278', '#7d2078', '#3a1654', '#1d1036',
]);

// 3: Pilfer Molten Gold Loot Siphon (exact PF_RAMP_GOLD)
const GOLD_PAL = makeRamp([
  '#ffffff', '#fff7cf', '#ffd252', '#f2b22e', '#e08e1c', '#b86810', '#7c3f08', '#4a2204', '#261002',
]);

// 4: Molten Fire Hit Bursts
const FIRE_HIT_PAL = makeRamp([
  '#ffffff', '#fff6c4', '#ffd85c', '#ff9e24', '#f45c14', '#cf2a0e', '#94160a', '#580c08', '#260606',
]);

// Physics helpers matching PIXELFX.fly / PIXELFX.flyV
function flyPos(x0, y0, vx, vy, dt, grav, drag) {
  const k = drag > 0.001 ? (1 - Math.exp(-drag * dt)) / drag : dt;
  const gTerm = drag > 0.001 ? (dt - k) / drag : 0.5 * dt * dt;
  return [x0 + vx * k, y0 + vy * k + grav * gTerm];
}
function flyVel(vx, vy, dt, grav, drag) {
  const e = drag > 0.001 ? Math.exp(-drag * dt) : 1;
  return [vx * e, vy * e + (drag > 0.001 ? (grav / drag) * (1 - e) : grav * dt)];
}

// Prebuilt deterministic spike & ring tables matching MOD_PILFER exact seeds
function makeSpikes(seed, count, rot0, { len: [l0, l1], w: [w0, w1], fwd = 1.25, back = 0.7, jag = 0.45 }) {
  const R = new Rng(seed);
  return Array.from({ length: count }, (_, i) => {
    const a = rot0 + (i / count) * TAU + R.range(-0.18, 0.18);
    const dirBias = 0.5 + 0.5 * Math.cos(a - rot0);
    return {
      a,
      len: R.range(l0, l1) * lerp(back, fwd, dirBias) * (i % 2 === 0 ? 1 : (1 - jag * 0.45)),
      w: R.range(w0, w1),
    };
  });
}
function makeRingSegs(seed, count) {
  const R = new Rng(seed);
  return Array.from({ length: count }, (_, i) => ({
    a: (i / count) * TAU + R.range(-0.18, 0.18),
    gap: R.range(0.38, 0.72),
    dr: R.range(0.15, 0.75),
    w: R.range(0.75, 1.25),
  }));
}
const PF_SPIKES_RIFT_CLOSE = makeSpikes(1101, 8, 0.15, { len: [11, 17], w: [1.4, 2.2], fwd: 1.25, back: 0.7, jag: 0.45 });
const PF_SPIKES_BLADE_GLINT = makeSpikes(2202, 8, 0.0, { len: [14, 23], w: [1.5, 2.4], fwd: 1.45, back: 0.9, jag: 0.42 });
const PF_SPIKES_IMPACT_STAR = makeSpikes(3303, 10, -0.32, { len: [17, 30], w: [2.3, 3.8], fwd: 1.35, back: 0.65, jag: 0.44 });
const PF_SPIKES_LOOT_CATCH = makeSpikes(5505, 8, 0.22, { len: [11, 17], w: [1.5, 2.3], fwd: 1.25, back: 0.75, jag: 0.45 });
const PF_SEGS_RIFT_1 = makeRingSegs(1024, 5);
const PF_SEGS_RIFT_2 = makeRingSegs(2048, 4);
const PF_SEGS_IMPACT = makeRingSegs(3072, 6);
const PF_SEGS_RIFT_3 = makeRingSegs(5096, 5);
const PF_SEGS_CATCH = makeRingSegs(6144, 4);

// ============================================================================
// Unified Mobile-Safe WebGL2 Special Field Shader (10 Exact 1:1 Modes)
// ============================================================================
const SPECIAL_FIELD_FS = `#version 300 es
precision highp float;
precision highp int;
out vec4 fragColor;

uniform vec2 u_origin;
uniform int u_mode;
// 0 = Ancient Celestial Etched Disc Seal (exact dual-square star, 24 outer + 12 inner glyphs, 8 spokes, 5 rings)
// 1 = Ancient Ground Fusion Half-Dome (exact alabaster dome flat on yFloor)
// 2 = Ancient Colossal Fluted Sky Pillar (exact rowBaseCurve, serration, fluting, counter-spirals)
// 3 = Perspective Shockwave Ring Band (back/front split)
// 4 = Pilfer Shadow Rift Tear (exact dark void swirl, plum, crimson-blaze, rose jagged seam)
// 5 = Pilfer Tapered Energy Blade (exact drawPilferEnergyBlade math)
// 6 = PIXELFX.slash Sweeping Elliptical Crescent Blade (exact 1:1 port for Pilfer slashes!)
// 7 = Boiling Molten Fire Detonation / Plume (hit-fire-1/2/3)
// 8 = Additive Radiant Glow / Floor Wash Pool
// 9 = Ancient Expanding Sphere Dome Soft Shell + Glow Ring (exact drawEnergyDome glow)
uniform float u_time;
uniform int u_seed;
uniform vec4 u_p0;
uniform vec4 u_p1;
uniform vec4 u_p2;
uniform vec4 u_C[9];
uniform vec3 u_glowHi;
uniform vec3 u_glowMid;
uniform vec3 u_glowLo;
${GLSL_NOISE_CORE}

vec3 colC(int idx) {
  if (idx <= 0) return u_C[0].rgb;
  if (idx == 1) return u_C[1].rgb;
  if (idx == 2) return u_C[2].rgb;
  if (idx == 3) return u_C[3].rgb;
  if (idx == 4) return u_C[4].rgb;
  if (idx == 5) return u_C[5].rgb;
  if (idx == 6) return u_C[6].rgb;
  if (idx == 7) return u_C[7].rgb;
  return u_C[8].rgb;
}

int rampIdx(float v) {
  if (v >= 0.92) return 0;
  if (v >= 0.80) return 1;
  if (v >= 0.68) return 2;
  if (v >= 0.56) return 3;
  if (v >= 0.44) return 4;
  if (v >= 0.34) return 5;
  if (v >= 0.24) return 6;
  if (v >= 0.14) return 7;
  return 8;
}

void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 1.0 || pix.x > 478.0 || pix.y < 1.0 || pix.y > 268.0) discard;
  vec2 p = pix - u_origin;
  float x = p.x, y = p.y, t = u_time;

  if (u_mode == 0) {
    // 0: Exact drawAncientSeal (p0=cx,cy,rx,ry; p1=rot,intensity,0,0)
    float rx = max(5.0, u_p0.z), ry = max(2.0, u_p0.w);
    float ex = (x - u_p0.x) / rx, ey = (y - u_p0.y) / ry;
    float r = length(vec2(ex, ey));
    if (r > 1.02) discard;
    float rot = u_p1.x, inten = u_p1.y;
    float cs = cos(rot), sn = sin(rot);
    float ax = ex * cs + ey * sn;
    float ay = -ex * sn + ey * cs;
    float ang = mod(atan(ay, ax) + 6.2831853, 6.2831853);

    if (r >= 0.94) {
      float tooth = fract((ang / 6.2831853) * 24.0);
      bool inTooth = tooth < 0.56;
      if (!inTooth && r > 0.97) discard;
      fragColor = vec4(inTooth ? (inten > 0.55 ? u_C[0].rgb : u_C[1].rgb) : u_C[6].rgb, 1.0);
      return;
    }

    if (abs(r - 0.92) < 0.025 || abs(r - 0.77) < 0.025 || abs(r - 0.55) < 0.022 || abs(r - 0.34) < 0.022 || abs(r - 0.17) < 0.020) {
      fragColor = vec4(u_C[8].rgb, 1.0);
      return;
    }

    if (r > 0.77) {
      float secF = floor((ang / 6.2831853) * 24.0);
      float localA = (ang / 6.2831853) * 24.0 - secF;
      float localR = (r - 0.77) / 0.15;
      int h = int(mod(secF * 37.0 + 13.0, 7.0));
      bool glyph = (localA > 0.28 && localA < 0.42 && localR > 0.22 && localR < 0.80)
                || ((h == 0 || h == 2 || h == 4 || h == 6) && localA > 0.42 && localA < 0.68 && abs(localR - 0.50) < 0.12)
                || ((h == 0 || h == 3 || h == 6) && localA > 0.54 && localA < 0.72 && localR > 0.22 && localR < 0.55)
                || ((h == 1 || h == 4) && localA > 0.28 && localA < 0.66 && abs(localR - 0.28) < 0.11);
      fragColor = vec4(glyph ? u_C[8].rgb : (inten > 0.60 ? u_C[1].rgb : u_C[2].rgb), 1.0);
      return;
    }

    // Exact dual-rotated 8-point square star from drawAncientSeal
    float aSq0 = ang + rot * 0.25;
    float qA0 = mod(aSq0 + 6.2831853, 1.5707963) - 0.78539816;
    float sqR0 = 0.54 / max(0.35, cos(qA0));
    float aSq1 = ang - rot * 0.25 + 0.78539816;
    float qA1 = mod(aSq1 + 6.2831853, 1.5707963) - 0.78539816;
    float sqR1 = 0.54 / max(0.35, cos(qA1));
    bool onStar = abs(r - sqR0) < 0.024 || abs(r - sqR1) < 0.024;
    float spokeA = mod(ang, 0.78539816);
    bool onSpoke = r > 0.34 && r < 0.77 && (spokeA < 0.045 || spokeA > 0.78539816 - 0.045);
    float innerLocalA = fract((ang / 6.2831853) * 12.0);
    bool onInnerGlyph = r > 0.19 && r < 0.32 && innerLocalA > 0.35 && innerLocalA < 0.55;
    if (onStar || onSpoke || onInnerGlyph) {
      fragColor = vec4(r > 0.55 ? u_C[8].rgb : u_C[6].rgb, 1.0);
      return;
    }

    vec3 body = r < 0.17 ? u_C[0].rgb
      : r < 0.34 ? (inten > 0.5 ? u_C[0].rgb : u_C[1].rgb)
      : r < 0.55 ? (inten > 0.65 ? u_C[1].rgb : u_C[2].rgb)
      : (inten > 0.7 ? u_C[2].rgb : u_C[3].rgb);
    fragColor = vec4(body, 1.0);
    return;
  }

  if (u_mode == 1) {
    // 1: Exact drawGroundHalfDome (p0=cx,cy,R,yFloor)
    float dx = x - u_p0.x, dy = y - u_p0.y, R = max(4.0, u_p0.z), yFloor = u_p0.w;
    if (y > yFloor) discard;
    float d = length(vec2(dx, dy));
    float shimmer = sin(atan(dy, dx) * 6.0 + t * 24.0) * 0.8;
    float rEdge = R + shimmer;
    if (d > rEdge) discard;
    float q = d / max(1.0, rEdge);
    vec3 c = q < 0.44 ? u_C[0].rgb : q < 0.68 ? u_C[1].rgb : q < 0.86 ? u_C[2].rgb : u_C[3].rgb;
    fragColor = vec4(c + u_glowHi * 0.22, 1.0);
    return;
  }

  if (u_mode == 2) {
    // 2: Exact Ancient Colossal Fluted Sky Pillar (p0=cx,gndY,hwMax,collapse; p1=isNarrow,yTop,0,0)
    float cx = u_p0.x, gndY = u_p0.y, hwMax = u_p0.z, collapse = u_p0.w;
    float yTop = u_p1.y;
    if (y < yTop || y > gndY + 6.0) discard;
    float baseCurve = y > gndY - 12.0
      ? sqrt(max(0.0, 1.0 - pow((y - (gndY - 12.0)) / 20.0, 2.0)))
      : 1.0;
    float ser = u_p1.x > 0.5
      ? sin(y * 0.24 + t * 38.0) * 1.4
      : sin(y * 0.24 + t * 38.0) * 3.8 + sin(y * 0.61 + t * 54.0) * 2.2;
    float localHw = (hwMax + ser * collapse) * baseCurve;
    float ax = abs(x - cx);
    if (ax > localHw + 22.0) discard;
    if (ax > localHw) {
      float f = clamp(1.0 - (ax - localHw) / 22.0, 0.0, 1.0);
      fragColor = vec4(u_glowMid * (f * f * 0.58 * collapse), 0.0);
      return;
    }
    float q = ax / max(1.0, localHw);
    float flute = 0.5 + 0.5 * sin((x - cx) * 0.52 + sin(y * 0.08 + t * 26.0) * 1.7);
    float sp1 = sin(y * 0.044 + t * 22.0) * localHw * 0.64;
    float sp2 = sin(y * 0.044 + t * 22.0 + 1.8) * localHw * 0.56;
    bool onSpiral = abs((x - cx) - sp1) < 4.2 || abs((x - cx) + sp2) < 3.2;
    vec3 c;
    if (q < 0.42 || onSpiral) c = q < 0.26 ? u_C[0].rgb : u_C[1].rgb;
    else if (q < 0.68) c = flute > 0.50 ? u_C[0].rgb : u_C[2].rgb;
    else if (q < 0.85) c = flute > 0.48 ? u_C[3].rgb : u_C[4].rgb;
    else if (q < 0.94) c = u_C[5].rgb;
    else c = u_C[6].rgb;
    fragColor = vec4(c + u_glowHi * ((q < 0.52 || onSpiral ? 0.28 : 0.12) * collapse), 1.0);
    return;
  }

  if (u_mode == 3) {
    // 3: Perspective Shockwave Band (p0=cx,cy,rx,ry; p1=thick,fade,halfMode,0)
    float rx = max(6.0, u_p0.z), ry = max(2.0, u_p0.w);
    float dx = x - u_p0.x, dy = y - u_p0.y;
    if (u_p1.z < -0.5 && dy >= 0.0) discard;
    if (u_p1.z >  0.5 && dy <  0.0) discard;
    float r = length(vec2(dx / rx, dy / ry));
    float relTh = max(0.03, u_p1.x / max(8.0, rx));
    float d = abs(r - 1.0) / relTh;
    if (d > 1.35) discard;
    float f = exp(-d * d * 2.2) * u_p1.y;
    if (f < 0.12) discard;
    if (f < 0.28) { fragColor = vec4(u_glowMid * (f * 0.90), 0.0); return; }
    int idx = rampIdx(clamp(f, 0.22, 0.98));
    fragColor = vec4(colC(idx) + u_glowHi * (0.24 * f), 1.0);
    return;
  }

  if (u_mode == 4) {
    // 4: Exact drawPilferShadowRift tear (p0=cx,cy,halfW,halfH; p1=tilt,wScale,u,0)
    float dx = x - u_p0.x, dy = y - u_p0.y;
    float halfW = max(0.6, u_p0.z), halfH = max(3.0, u_p0.w);
    float cs = cos(u_p1.x), sn = sin(u_p1.x);
    float lx = dx * cs + dy * sn;
    float ly = -dx * sn + dy * cs;
    float ny = ly / halfH;
    if (abs(ny) >= 1.0) discard;
    float jag = sin(ly * 0.45 + t * 22.0 + float(u_seed)) * 0.85 * u_p1.y;
    float edgeW = halfW * pow(max(0.0, 1.0 - ny * ny), 0.72) + jag;
    if (edgeW <= 0.3) discard;
    float q = abs(lx) / edgeW;
    if (q > 1.0) discard;
    vec3 c;
    if (q < 0.56) {
      float swirl = sin(ly * 0.36 - t * 26.0 + lx * 0.5);
      c = swirl > 0.42 ? u_C[7].rgb : u_C[8].rgb;
    } else if (q < 0.78) c = u_C[6].rgb;
    else if (q < 0.92) c = u_C[3].rgb;
    else c = (abs(ny) < 0.50 || u_p1.z < 0.22) ? u_C[1].rgb : u_C[3].rgb;
    fragColor = vec4(c + (q > 0.80 ? u_glowHi * 0.26 : vec3(0.0)), 1.0);
    return;
  }

  if (u_mode == 5) {
    // 5: Exact drawPilferEnergyBlade (p0=x0,y0,x1,y1; p1=maxHalfW,hotBoost,0,0)
    vec2 a = u_p0.xy, b = u_p0.zw;
    vec2 ab = b - a;
    float L = length(ab);
    if (L < 2.0) discard;
    vec2 udir = ab / L;
    vec2 rel = p - a;
    float along = dot(rel, udir);
    if (along < 0.0 || along > L) discard;
    float f = along / L;
    float env = pow(sin(f * 3.14159265), 0.78);
    float hw = u_p1.x * env;
    if (hw < 0.3) discard;
    float perp = abs(rel.x * (-udir.y) + rel.y * udir.x);
    if (perp > hw + 5.0) discard;
    if (perp > hw) {
      float g = clamp(1.0 - (perp - hw) / 5.0, 0.0, 1.0);
      fragColor = vec4(u_glowMid * (g * g * 0.55 * env), 0.0);
      return;
    }
    float q = perp / hw;
    float lum = clamp((1.0 - q) * 0.82 + u_p1.y * 0.32, 0.22, 1.0);
    int idx = rampIdx(lum);
    fragColor = vec4(colC(idx) + u_glowHi * (0.28 * lum), 1.0);
    return;
  }

  if (u_mode == 6) {
    // 6: Exact 1:1 PIXELFX.slash Sweeping Elliptical Crescent Blade!
    // p0=(cx, cy, R, sy), p1=(rot, a0, dirSpan, W), p2=(headFrac, tailFrac, hot, fade)
    float dx = x - u_p0.x, dy = y - u_p0.y;
    float cs = cos(u_p1.x), sn = sin(u_p1.x);
    float lx = dx * cs + dy * sn;
    float ly = (-dx * sn + dy * cs) / max(0.2, u_p0.w);
    float r = length(vec2(lx, ly));
    float R = u_p0.z, W = u_p1.w;
    if (r < R - W * 1.45 || r > R + W * 1.45) discard;
    float ang = atan(ly, lx);
    float dir = u_p1.z >= 0.0 ? 1.0 : -1.0;
    float span = abs(u_p1.z);
    float dAng = mod((ang - u_p1.y) * dir + 6.2831853 * 4.0, 6.2831853);
    float s = dAng / max(0.05, span);
    float headF = u_p2.x, tailF = u_p2.y;
    if (s < tailF || s > headF || headF - tailF < 0.01) discard;
    float loc = (s - tailF) / max(0.01, headF - tailF); // 0=tail .. 1=leading tip
    // Asymmetric crescent lens taper (sharp leading point, lush thick body, wispy tail)
    float lens = pow(clamp(loc, 0.0, 1.0), 0.55) * pow(clamp(1.0 - max(0.0, loc - 0.72) / 0.28, 0.0, 1.0), 0.75);
    float localW = W * (0.18 + 0.92 * lens) * u_p2.w;
    if (localW < 0.35) discard;
    float dr = r - R;
    // Outer edge is sharp razor crest; inner wake trails softly inward
    float distN = dr >= 0.0 ? (dr / max(0.5, localW * 0.42)) : (-dr / max(0.5, localW * 0.92));
    if (distN > 1.35) discard;
    if (distN > 1.0) {
      float g = clamp(1.0 - (distN - 1.0) / 0.35, 0.0, 1.0);
      fragColor = vec4(u_glowMid * (g * g * 0.62 * u_p2.w * lens), 0.0);
      return;
    }
    float lum = clamp((1.0 - distN * 0.72) * (0.45 + 0.55 * loc) + u_p2.z * 0.36 * (1.0 - distN), 0.18, 1.0);
    int idx = rampIdx(lum);
    fragColor = vec4(colC(idx) + u_glowHi * (0.30 * lum * u_p2.w), 1.0);
    return;
  }

  if (u_mode == 7) {
    // 7: Organic Boiling Molten Fire Detonation / Plume (hit-fire-1/2/3)
    float dx = x - u_p0.x, dy = y - u_p0.y, R = max(4.0, u_p0.z), u = u_p0.w;
    float r = length(vec2(dx, dy));
    if (r > R * 1.35) discard;
    float rn = r / R;
    float turb = boilTurbulence(dx * 0.95, dy * 0.95, t, u_seed + 19, 0.105, 118.0);
    float ang = atan(dy, dx);
    float lobes = u_p1.x > 1.5
      ? 0.5 + 0.5 * sin(ang * 4.0 + rn * 5.0 - t * 14.0)
      : 0.5 + 0.5 * sin(ang * 5.0 + float(u_seed));
    float warpR = rn - (turb - 0.44) * 0.48 - lobes * 0.14;
    if (warpR > 1.02) discard;
    float body = clamp(1.0 - smoothstep(0.35, 1.02, warpR), 0.0, 1.0);
    float fade = smoothstep(0.0, 0.10, u) * (1.0 - smoothstep(0.45, 1.0, u + (0.48 - turb) * 0.35));
    float heat = clamp((body * (0.46 + 0.58 * turb) + exp(-rn * rn * 5.5) * 0.55) * fade * u_p1.y, 0.0, 1.0);
    if (heat < 0.14) discard;
    int idx = rampIdx(heat);
    fragColor = vec4(colC(idx) + u_glowHi * (0.34 * heat), 1.0);
    return;
  }

  if (u_mode == 8) {
    // 8: Additive Radiant Glow / Floor Wash Pool (p0=cx,cy,rx,ry; p1=inten,hotMix,0,0)
    float nx = (x - u_p0.x) / max(4.0, u_p0.z), ny = (y - u_p0.y) / max(3.0, u_p0.w);
    float d2 = nx * nx + ny * ny;
    if (d2 >= 1.0) discard;
    float f = 1.0 - sqrt(d2);
    vec3 col = mix(u_glowMid, u_glowHi, clamp(u_p1.y + f * 0.45, 0.0, 1.0));
    fragColor = vec4(col * (f * f * u_p1.x), 0.0);
    return;
  }

  if (u_mode == 9) {
    // 9: Ancient Expanding Sphere Dome Soft Glow Shell + Rim (p0=cx,cy,R,fade; p1=ringW,0,0,0)
    float dx = x - u_p0.x, dy = y - u_p0.y, R = max(6.0, u_p0.z), fade = u_p0.w;
    float r = length(vec2(dx, dy));
    if (r > R + u_p1.x * 1.4) discard;
    float rim = exp(-pow((r - R) / max(2.0, u_p1.x * 0.45), 2.0)) * 0.58 * fade;
    float fill = r < R ? pow(r / R, 2.2) * 0.18 * fade : 0.0;
    float k = rim + fill;
    if (k < 0.01) discard;
    vec3 col = mix(u_glowMid, u_glowHi, clamp(rim * 1.4, 0.0, 1.0));
    fragColor = vec4(col * k, 0.0);
    return;
  }

  discard;
}`;

// ============================================================================
// SpecialBatch Helper (GpuDraw2D + Unified 10-Mode Shader)
// ============================================================================
class SpecialBatch {
  constructor(st, passes, ox, oy, pal) {
    this.st = st;
    this.gl = st.gl;
    this.ox = ox;
    this.oy = oy;
    this.pal = pal;
    this.d2 = new GpuDraw2D(st, passes, ox, oy);
    this.prog = passes.getOrCreateProgram(st, 'specialGpuFieldV2', BOX_VS, SPECIAL_FIELD_FS);
  }

  _field(mode, x0, y0, x1, y1, t, seed, p0, p1, p2 = [0, 0, 0, 0], additive = false, palOverride = null) {
    if (x1 <= x0 || y1 <= y0) return;
    this.d2.flushAll();
    const { gl, st, prog } = this;
    const pal = palOverride ?? this.pal;
    if (additive) gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    else gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(prog.prog);
    gl.uniform4f(prog.u.u_box, this.ox + x0 - 1, this.oy + y0 - 1, this.ox + x1 + 1, this.oy + y1 + 1);
    gl.uniform2f(prog.u.u_origin, this.ox, this.oy);
    gl.uniform1i(prog.u.u_mode, mode);
    gl.uniform1f(prog.u.u_time, t);
    gl.uniform1i(prog.u.u_seed, seed | 0);
    gl.uniform4f(prog.u.u_p0, p0[0], p0[1], p0[2], p0[3]);
    gl.uniform4f(prog.u.u_p1, p1[0], p1[1], p1[2], p1[3]);
    if (prog.u.u_p2) gl.uniform4f(prog.u.u_p2, p2[0], p2[1], p2[2], p2[3]);
    gl.uniform4fv(prog.u.u_C, pal.flat);
    gl.uniform3fv(prog.u.u_glowHi, pal.glowHi);
    gl.uniform3fv(prog.u.u_glowMid, pal.glowMid);
    gl.uniform3fv(prog.u.u_glowLo, pal.glowLo);
    gl.bindVertexArray(st.quadVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  // Exact PIXELFX.slash port on GPU
  slash(cfg, t, pal = this.pal) {
    const dt = t - cfg.t0;
    const tot = cfg.sweep + cfg.hold + cfg.trail;
    if (dt < 0 || dt > tot) return;
    const head = ease.outCubic(clamp(dt / cfg.sweep, 0, 1));
    const tail = dt <= cfg.sweep + cfg.hold
      ? smooth(0, cfg.sweep + cfg.hold, dt) * 0.22
      : lerp(0.22, 1.0, ease.inQuad(clamp((dt - cfg.sweep - cfg.hold) / cfg.trail, 0, 1)));
    const fade = dt <= cfg.sweep + cfg.hold ? 1.0 : 1.0 - smooth(0, cfg.trail, dt - cfg.sweep - cfg.hold) * 0.55;
    if (head - tail < 0.015 || fade <= 0.04) return;
    const pad = cfg.R + cfg.W * 2 + 8;
    this._field(6, cfg.cx - pad, cfg.cy - pad, cfg.cx + pad, cfg.cy + pad, t, 17,
      [cfg.cx, cfg.cy, cfg.R, cfg.sy],
      [cfg.rot, cfg.a0, cfg.dir * cfg.span, cfg.W],
      [head, tail, cfg.hot ?? 0.5, fade], false, pal);
  }

  // Exact PIXELFX.star jagged spike star on GPU triangles
  spikeStar(cx, cy, spikes, scale, thickScale, pal = this.pal) {
    if (scale <= 0.06) return;
    const R = pal.C;
    for (let i = 0; i < spikes.length; i++) {
      const sp = spikes[i];
      const len = sp.len * scale;
      const hw = Math.max(0.6, sp.w * 0.5 * thickScale * scale);
      const ux = Math.cos(sp.a), uy = Math.sin(sp.a);
      const nx = -uy, ny = ux;
      const tx = cx + ux * len, ty = cy + uy * len;
      const bx0 = cx + nx * hw, by0 = cy + ny * hw;
      const bx1 = cx - nx * hw, by1 = cy - ny * hw;
      this.d2.tri(tx, ty, bx0, by0, bx1, by1, i % 2 === 0 ? R[3] : R[4]);
      const inLen = len * 0.62, inHw = hw * 0.48;
      this.d2.tri(cx + ux * inLen, cy + uy * inLen, cx + nx * inHw, cy + ny * inHw, cx - nx * inHw, cy - ny * inHw, R[1]);
    }
    this.d2.disc(cx, cy, 4.0 * scale, 4.0 * scale, R[0]);
  }

  // Exact PIXELFX.brokenRing segmented shattering ring
  brokenRing(cx, cy, r, th, segs, brk, pal = this.pal) {
    if (th < 0.5 || r < 2) return;
    const R = pal.C;
    for (let i = 0; i < segs.length; i++) {
      const sg = segs[i];
      const span = ((TAU / segs.length) - sg.gap * (0.35 + 0.65 * brk));
      if (span <= 0.08) continue;
      const rr = r + sg.dr * brk * 8;
      const a0 = sg.a + brk * 0.6;
      const steps = 8;
      let px = cx + Math.cos(a0) * rr, py = cy + Math.sin(a0) * rr;
      for (let k = 1; k <= steps; k++) {
        const a = a0 + (k / steps) * span;
        const nx = cx + Math.cos(a) * rr, ny = cy + Math.sin(a) * rr;
        const tap = Math.sin((k / steps) * Math.PI);
        const w = Math.max(0.55, th * sg.w * 0.5 * (0.35 + 0.65 * tap));
        this.d2.line(px, py, nx, ny, tap > 0.55 ? R[1] : R[3], w);
        px = nx; py = ny;
      }
    }
  }

  // Exact PIXELFX.sliver thin crescent fragment
  sliver(cx, cy, ang, rad, arcSpan, col, w = 0.85) {
    if (arcSpan < 0.05) return;
    const steps = 6;
    let px = cx + Math.cos(ang - arcSpan * 0.5) * rad;
    let py = cy + Math.sin(ang - arcSpan * 0.5) * rad;
    for (let k = 1; k <= steps; k++) {
      const a = ang - arcSpan * 0.5 + (k / steps) * arcSpan;
      const nx = cx + Math.cos(a) * rad, ny = cy + Math.sin(a) * rad;
      this.d2.line(px, py, nx, ny, col, w * Math.max(0.45, Math.sin((k / steps) * Math.PI)));
      px = nx; py = ny;
    }
  }

  // Exact PIXELFX.band half-filtered orbital ellipse band
  band(cx, cy, rx, sy, thick, pal, filterFn, hot = false) {
    const ry = rx * sy;
    const steps = 28;
    const R = pal.C;
    for (let i = 0; i < steps; i++) {
      const a0 = (i / steps) * TAU, a1 = ((i + 1) / steps) * TAU;
      const am = (a0 + a1) * 0.5;
      if (filterFn && !filterFn(am)) continue;
      const x0 = cx + Math.cos(a0) * rx, y0 = cy + Math.sin(a0) * ry;
      const x1 = cx + Math.cos(a1) * rx, y1 = cy + Math.sin(a1) * ry;
      this.d2.line(x0, y0, x1, y1, hot ? R[2] : R[4], thick * 0.5);
      if (thick >= 1.6) this.d2.line(x0, y0, x1, y1, hot ? R[0] : R[2], thick * 0.24);
    }
  }

  sparkle(cx, cy, r, colCore, colEdge, inten = 1) {
    if (r < 1.2 || inten <= 0.05) return;
    this.d2.line(cx - r, cy, cx + r, cy, colEdge, 0.72);
    this.d2.line(cx, cy - r, cx, cy + r, colEdge, 0.72);
    this.d2.line(cx - r * 0.65, cy, cx + r * 0.65, cy, colCore, 0.55);
    this.d2.line(cx, cy - r * 0.65, cx, cy + r * 0.65, colCore, 0.55);
    this.d2.glow(cx, cy, r * 1.6, colCore, 0.36 * inten);
  }

  flush() {
    this.d2.flushAll();
  }
}

// ============================================================================
// 1. EXACT 1:1 ANCIENT MAGIC (`ancient-magic`, 4.20s, Back + Front layers)
// ============================================================================
function resolveAncientLayout(fx, cam) {
  const panX = cam?.panX ?? 0;
  const panY = cam?.panY ?? 0;
  const anchors = fx?.anchors?.length ? fx.anchors : [{ x: fx?.x ?? 120, y: fx?.y ?? 198, midY: 36 }];
  let sumX = 0, maxY = -999;
  for (const a of anchors) {
    sumX += a.x - panX;
    if (a.y - panY > maxY) maxY = a.y - panY;
  }
  const cx = clamp(sumX / anchors.length, 68, 412);
  const gy = clamp(maxY + 2, 166, 224);
  return { tx: cx, ty: gy, seed: fx?.seed ?? 907, fx };
}

function ancientLighting(L, t) {
  if (t < 0 || t >= 4.20) return null;
  const env = smooth(0.0, 0.35, t) * (1 - smooth(3.45, 4.12, t));
  if (env <= 0.01) return null;
  const burstFlash = Math.exp(-Math.pow((t - 2.46) / 0.18, 2)) + 0.65 * Math.exp(-Math.pow((t - 2.98) / 0.16, 2));
  return {
    dimBoost: 0.38 * env,
    mood: {
      tint: [0.46, 0.32, 0.80],
      dimBoost: 0.38 * env,
      side: 'enemy',
      x: L.tx,
      y: clamp((L.ty - 48) * (214 / 270), 56, 170),
      radius: 215,
      strength: clamp((0.26 + 0.24 * burstFlash) * env, 0, 0.48),
      skyFlash: clamp(burstFlash * 0.34, 0, 0.42),
    },
    floorLights: [{
      x: L.tx, y: L.ty + 2, radius: 0.44,
      r: 0.82, g: 0.68, b: 1.0,
      power: clamp((0.40 + 0.65 * burstFlash) * env, 0, 1.05),
    }],
    elementLight: {
      x: L.tx, y: L.ty - 52, radius: 225,
      intensity: clamp((0.48 + 0.62 * burstFlash) * env, 0, 1.15),
      flash: clamp(burstFlash * 0.38, 0, 0.48),
      flicker: 0.96 + 0.04 * Math.sin(t * 18),
      rimColor: [244, 232, 255],
      coreColor: [255, 248, 234],
      tintColor: [182, 152, 245],
    },
  };
}

// Exact orb orbit math from MOD_ANCIENT_MAGIC (L10908-10947)
function evalAncientOrbExact(i, time, swayPh) {
  const SEAL_Y = -150, SEAL_RX = 84, SEAL_SY = 23 / 84;
  const GND_Y = -6, ORB_CY = -76, ORB_RX = 92, ORB_RY = 34;
  const T_ORBS0 = 0.90, T_SPIRAL0 = 1.65, T_FUSE = 2.38;
  const a0 = (i / 8) * TAU + 0.2;
  const a1 = (i / 8) * TAU + 0.35;
  const detachDelay = (i % 4) * 0.04;
  const sx = Math.cos(a0) * (SEAL_RX * 0.88);
  const sy = SEAL_Y + Math.sin(a0) * (SEAL_RX * SEAL_SY * 0.88);

  const dtOrbit = Math.max(0, time - T_ORBS0);
  const spiralU = clamp((time - T_SPIRAL0) / (T_FUSE - T_SPIRAL0), 0, 1);
  const angle = a1 + dtOrbit * 1.45 + (spiralU * spiralU * spiralU) * 3.8;
  const shrinkU = ease.inOutCubic(spiralU);
  const rx = lerp(ORB_RX, 2.5, shrinkU);
  const ry = lerp(ORB_RY, 1.5, shrinkU);
  const cy = lerp(ORB_CY, GND_Y, ease.inQuad(spiralU));
  const sway = Math.sin(time * 4.2 + swayPh) * 3.5 * (1 - spiralU * 0.85);
  const tilt = Math.cos(angle) * -10 * (1 - shrinkU * 0.8);
  const tx = Math.cos(angle) * rx;
  const ty = cy + Math.sin(angle) * ry + tilt + sway;
  const z = Math.sin(angle);

  if (time < T_ORBS0 + detachDelay) {
    return { x: sx, y: sy, back: Math.sin(a0) < 0 };
  }
  const u = clamp((time - (T_ORBS0 + detachDelay)) / 0.36, 0, 1);
  if (u < 1) {
    const k = ease.inOutCubic(u);
    const arc = Math.sin(u * Math.PI);
    return {
      x: lerp(sx, tx, k) + Math.cos(a0) * 18 * arc,
      y: lerp(sy, ty, k) - 12 * arc,
      back: z < 0,
    };
  }
  return { x: tx, y: ty, back: z < 0 };
}

function drawAncientOrbGpu(b, i, t, rCur, pulse, blendGain, wantBack, swayPh) {
  const pos = evalAncientOrbExact(i, t, swayPh);
  if (pos.back !== wantBack) return;
  const { C } = ANCIENT_PAL;
  let lx = pos.x, ly = pos.y;
  for (let s = 1; s <= 6; s++) {
    const prev = evalAncientOrbExact(i, Math.max(0.90, t - s * 0.022), swayPh);
    const frac = 1 - s / 7;
    const w = Math.max(0.8, rCur * 0.88 * frac);
    b.d2.line(lx, ly, prev.x, prev.y, s <= 2 ? C[2] : C[4], w * 0.5);
    if (s <= 3) b.d2.line(lx, ly, prev.x, prev.y, C[0], Math.max(0.55, w * 0.26));
    if (s % 2 === 0) b.d2.glow(prev.x, prev.y, w * 2.2 + 4, ANCIENT_PAL.glowMid, 0.24 * frac * blendGain);
    lx = prev.x; ly = prev.y;
  }
  b.d2.glow(pos.x, pos.y, rCur * 3.8 * pulse, ANCIENT_PAL.glowMid, Math.min(0.65, 0.42 * blendGain));
  b.d2.glow(pos.x, pos.y, rCur * 2.1 * pulse, ANCIENT_PAL.glowHi, Math.min(0.65, 0.46 * blendGain));
  b.d2.disc(pos.x, pos.y, rCur * 1.28, rCur * 1.28, C[4]);
  b.d2.disc(pos.x, pos.y, rCur * 0.96, rCur * 0.96, C[2]);
  b.d2.disc(pos.x, pos.y, Math.max(1.4, rCur * 0.62), Math.max(1.4, rCur * 0.62), C[0]);
  const arm = rCur * (1.55 + 0.25 * (pulse - 1));
  b.d2.line(pos.x - arm, pos.y, pos.x + arm, pos.y, C[0], 0.55);
  b.d2.line(pos.x, pos.y - arm, pos.x, pos.y + arm, C[0], 0.55);
}

function renderAncientMagicLayer(ctx, L, t, isBack) {
  const SEAL_Y = -150, SEAL_RX = 84, SEAL_RY = 23;
  const GND_Y = -6, DOME_GND_Y = -2;
  const T_DOME0 = 0.06, T_DOME1 = 0.48, T_ORBS0 = 0.90;
  const T_SEAL_COLLAPSE0 = 1.28, T_SEAL_COLLAPSE1 = 1.72;
  const T_BLEND0 = 2.18, T_FUSE = 2.38, T_BURST0 = 2.42, T_PILLAR_WIDE0 = 2.56, T_AFTERMATH0 = 3.40, T_END_VIS = 4.12;
  if (t < 0 || t >= T_END_VIS) return;

  const S = ((L.seed ?? 907) | 0) * 19;
  const b = new SpecialBatch(ctx.st, ctx.passes, L.tx, L.ty, ANCIENT_PAL);
  const { C } = ANCIENT_PAL;
  const swayPhs = [0.4, 1.9, 3.1, 4.5, 0.9, 2.6, 3.9, 5.4];

  if (isBack) {
    // Beat 1 & 2: Skyward Solid Etched Celestial Seal (cy = -150, rx = 84)
    if (t >= 0.02 && t < T_SEAL_COLLAPSE1) {
      const open = ease.outBack(seg(t, 0.02, 0.30), 1.08);
      const close = 1 - ease.inQuad(seg(t, T_SEAL_COLLAPSE0, T_SEAL_COLLAPSE1));
      const rx = SEAL_RX * open * close;
      const ry = SEAL_RY * open * close;
      const inten = clamp(open * close * 1.1, 0, 1.1);
      if (rx >= 5 && inten > 0.04) {
        b._field(8, -rx * 1.2, SEAL_Y - ry * 1.8, rx * 1.2, SEAL_Y + ry * 1.8, t, S + 3, [0, SEAL_Y, rx * 1.15, ry * 1.65], [0.42 * inten, 0.35, 0, 0], [0, 0, 0, 0], true);
        b._field(0, -rx - 4, SEAL_Y - ry - 4, rx + 4, SEAL_Y + ry + 4, t, S + 7, [0, SEAL_Y, rx, ry], [t * 0.55, inten, 0, 0]);
      }
    }
    // Beat 1: Expanding Sphere Dome (back hemisphere — exact drawEnergyDome back!)
    if (t >= T_DOME0 && t < T_DOME1) {
      const u = (t - T_DOME0) / (T_DOME1 - T_DOME0);
      const Rcur = 14 + 92 * ease.outCubic(u);
      const cy = lerp(SEAL_Y, -90, ease.outCubic(u));
      const fade = 1 - smooth(0.62, 1.0, u);
      b._field(9, -Rcur - 16, cy - Rcur - 16, Rcur + 16, cy + Rcur + 16, t, S + 11, [0, cy, Rcur, fade], [10, 0, 0, 0], [0, 0, 0, 0], true);
      for (const m of [-1, 1]) {
        let lx = 0, ly = cy - Rcur;
        for (let i = 1; i <= 18; i++) {
          const th = -Math.PI / 2 + (i / 18) * Math.PI;
          const nx = Math.cos(th) * Rcur * 0.48 * m, ny = cy + Math.sin(th) * Rcur;
          if (i > 1) b.d2.line(lx, ly, nx, ny, C[4], 0.65);
          lx = nx; ly = ny;
        }
      }
    }
    // Beat 2 & 3: Back-layer 8 Orbiting Orbs
    if (t >= T_ORBS0 && t < T_FUSE + 0.04) {
      const pop = ease.outBack(seg(t, T_ORBS0, T_ORBS0 + 0.14), 1.15);
      const blendU = smooth(T_BLEND0, T_FUSE + 0.04, t);
      const rCur = lerp(5.4, 6.8, smooth(1.85, T_BLEND0, t)) * pop * (1 - blendU * 0.45);
      const pulse = 1 + 0.20 * Math.sin(t * 14);
      const blendGain = 1 + blendU * 0.6;
      for (let i = 0; i < 8; i++) drawAncientOrbGpu(b, i, t, rCur, pulse, blendGain, true, swayPhs[i]);
    }
    // Beat 5: Back ground shockwave rings
    for (const sw of [{ t0: T_BURST0, dur: 0.72, w: 8.0 }, { t0: 2.96, dur: 0.65, w: 7.5 }]) {
      if (t >= sw.t0 && t < sw.t0 + sw.dur) {
        const k = (t - sw.t0) / sw.dur;
        const rx = 18 + 94 * ease.outCubic(k), ry = rx * 0.20;
        b._field(3, -rx - 8, GND_Y + 2 - ry - 8, rx + 8, GND_Y + 6, t, S + 21, [0, GND_Y + 2, rx, ry], [Math.max(1.4, sw.w * (1 - k)), 1 - k * 0.85, -1, 0]);
      }
    }
    b.flush();
    return;
  }

  // --- FRONT LAYER ---
  // Beat 1: Seal ignition & collapse star glints
  if (t < 0.22) {
    const k = Math.sin((t / 0.22) * Math.PI);
    b.sparkle(0, SEAL_Y, 44 * k, C[0], C[2], k);
  }
  if (t >= T_SEAL_COLLAPSE1 - 0.06 && t < T_SEAL_COLLAPSE1 + 0.16) {
    const k = Math.sin(((t - (T_SEAL_COLLAPSE1 - 0.06)) / 0.22) * Math.PI);
    b.sparkle(0, SEAL_Y, 48 * k, C[0], C[2], k);
  }
  // Beat 1: Expanding Sphere Dome (front — exact outer circle + equatorial arc!)
  if (t >= T_DOME0 && t < T_DOME1) {
    const u = (t - T_DOME0) / (T_DOME1 - T_DOME0);
    const Rcur = 14 + 92 * ease.outCubic(u);
    const cy = lerp(SEAL_Y, -90, ease.outCubic(u));
    const fade = 1 - smooth(0.62, 1.0, u);
    b._field(9, -Rcur - 14, cy - Rcur - 14, Rcur + 14, cy + Rcur + 14, t, S + 13, [0, cy, Rcur, fade], [8, 0, 0, 0], [0, 0, 0, 0], true);
    for (let i = 0; i < 36; i++) {
      const a0 = (i / 36) * TAU, a1 = ((i + 1) / 36) * TAU;
      const y0 = cy + Math.sin(a0) * Rcur, y1 = cy + Math.sin(a1) * Rcur;
      if (y0 > -196 && y1 > -196 && y0 < 54 && y1 < 54) {
        b.d2.line(Math.cos(a0) * Rcur, y0, Math.cos(a1) * Rcur, y1, Math.sin(a0) > 0.2 ? C[0] : C[1], Math.sin(a0) > 0.15 ? 0.95 : 0.60);
      }
    }
    for (let i = 0; i < 18; i++) {
      const a0 = (i / 18) * Math.PI, a1 = ((i + 1) / 18) * Math.PI;
      b.d2.line(Math.cos(a0) * Rcur, cy + Math.sin(a0) * Rcur * 0.24, Math.cos(a1) * Rcur, cy + Math.sin(a1) * Rcur * 0.24, i % 3 === 0 ? C[0] : C[2], 0.80);
    }
  }
  // Beat 2 & 3: Front-layer 8 Orbiting Orbs
  if (t >= T_ORBS0 && t < T_FUSE + 0.04) {
    const pop = ease.outBack(seg(t, T_ORBS0, T_ORBS0 + 0.14), 1.15);
    const blendU = smooth(T_BLEND0, T_FUSE + 0.04, t);
    const rCur = lerp(5.6, 7.0, smooth(1.85, T_BLEND0, t)) * pop * (1 - blendU * 0.45);
    const pulse = 1 + 0.20 * Math.sin(t * 14);
    const blendGain = 1 + blendU * 0.6;
    for (let i = 0; i < 8; i++) drawAncientOrbGpu(b, i, t, rCur, pulse, blendGain, false, swayPhs[i]);
  }
  // Beat 4: Exact Ground Fusion Half-Dome + 4 curved meridian ribs + 10 horizontal suction streaks
  if (t >= T_BLEND0 && t < T_BURST0) {
    const u = (t - T_BLEND0) / (T_BURST0 - T_BLEND0);
    const grow = ease.outBack(clamp(u / 0.45, 0, 1), 1.15);
    const compress = 1 - 0.22 * smooth(0.55, 1.0, u);
    const Rcur = 36 * grow * compress;
    const yFloor = DOME_GND_Y + 4;
    b._field(8, -Rcur * 2.2, DOME_GND_Y - Rcur * 1.9, Rcur * 2.2, yFloor + 16, t, S + 27, [0, DOME_GND_Y - Rcur * 0.25, Rcur * 2.0, Rcur * 1.5], [0.58, 0.55, 0, 0], [0, 0, 0, 0], true);
    b._field(1, -Rcur - 4, DOME_GND_Y - Rcur - 4, Rcur + 4, yFloor + 2, t, S + 29, [0, DOME_GND_Y, Rcur, yFloor], [0, 0, 0, 0]);
    for (const m of [-0.62, -0.28, 0.28, 0.62]) {
      let lx = m * Rcur, ly = DOME_GND_Y;
      for (let i = 1; i <= 10; i++) {
        const th = (i / 10) * Math.PI;
        const nx = Math.cos(th) * Rcur * m, ny = DOME_GND_Y - Math.sin(th) * Rcur * 0.96;
        if (ny <= yFloor && ly <= yFloor) b.d2.line(lx, ly, nx, ny, C[0], 0.55);
        lx = nx; ly = ny;
      }
    }
    for (let i = 0; i < 10; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const ph = (t * 3.4 + i * 0.19) % 1;
      const rOut = lerp(Rcur + 46, Rcur * 0.45, ease.inQuad(ph));
      const len = 7 + (i % 3) * 4;
      const sy = DOME_GND_Y - (i % 4) * 2.2 + Math.sin(t * 22 + i * 1.9) * 0.7;
      b.d2.line(side * rOut, sy, side * Math.max(4, rOut - len), sy, i % 3 === 0 ? C[2] : C[0], 0.60);
    }
  }
  // Beat 5a: Razor Beam -> Colossal Fluted Sky Pillar + 24-ray Starburst Crown + 18 Ground Spikes
  if (t >= T_BURST0 && t < T_AFTERMATH0) {
    const age = t - T_BURST0, u = age / (T_AFTERMATH0 - T_BURST0);
    const collapse = 1 - smooth(0.76, 1.0, u);
    const zenithBoost = t >= 2.94 && t < 3.18 ? Math.sin(seg(t, 2.94, 3.18) * Math.PI) * 13 : 0;
    const hwBase = t < T_PILLAR_WIDE0
      ? lerp(16, 26, (t - T_BURST0) / (T_PILLAR_WIDE0 - T_BURST0))
      : t < 2.76 ? lerp(26, 76, ease.inOutCubic((t - T_PILLAR_WIDE0) / (2.76 - T_PILLAR_WIDE0)))
        : 76 + zenithBoost;
    const hwMax = hwBase * collapse;
    const yTop = -L.ty + 2;
    if (hwMax >= 2) {
      b._field(8, -hwMax * 1.75, yTop, hwMax * 1.75, DOME_GND_Y + 18, t, S + 37, [0, (yTop + DOME_GND_Y) * 0.5, hwMax * 1.65, (DOME_GND_Y - yTop) * 0.62], [0.38 * collapse, 0.25, 0, 0], [0, 0, 0, 0], true);
      b._field(2, -hwMax - 24, yTop, hwMax + 24, DOME_GND_Y + 8, t, S + 41, [0, DOME_GND_Y, hwMax, collapse], [t < T_PILLAR_WIDE0 ? 1 : 0, yTop, 0, 0]);
    }
    if (age < 0.20) {
      const starK = age < 0.035 ? ease.outExpo(age / 0.035) : 1 - smooth(0.05, 0.20, age);
      for (let i = 0; i < 24; i++) {
        const a = -Math.PI + (i / 23) * Math.PI + Math.sin(t * 36 + i * 2.3) * 0.025;
        const isMajor = i % 2 === 0;
        const rLen = (isMajor ? 84 : 62) * (0.82 + 0.18 * Math.sin(i * 4.7 + t * 24)) * starK;
        const x1 = Math.cos(a) * rLen, y1 = Math.min(DOME_GND_Y + 4, DOME_GND_Y + Math.sin(a) * rLen);
        const xm = x1 * 0.48, ym = lerp(DOME_GND_Y, y1, 0.48);
        b.d2.line(0, DOME_GND_Y, xm, ym, C[0], isMajor ? 1.6 : 1.1);
        b.d2.line(xm, ym, x1, y1, C[0], 0.55);
      }
    }
    for (let i = 0; i < 18; i++) {
      const r = rng(S + 83, i);
      const st0 = T_BURST0 + (i % 6) * 0.12, sdur = r.range(0.16, 0.26);
      const sa = t - st0;
      if (sa < 0 || sa > sdur) continue;
      const su = sa / sdur, dir = i % 2 === 0 ? 1 : -1;
      const len = r.range(68, 108), sy = GND_Y + r.range(-14, 18);
      const x1 = dir * len * ease.outExpo(clamp(su / 0.42, 0, 1));
      const x0 = dir * len * ease.inQuad(clamp((su - 0.2) / 0.8, 0, 1)) * 0.55;
      const w = r.range(2.4, 5.2) * (1 - su);
      if (w >= 0.7) {
        b.d2.line(x0, sy, x1, sy, C[3], w * 0.5);
        b.d2.line(x0, sy, x1, sy, C[0], w * 0.26);
      }
    }
  }
  // Beat 5: Front ground shockwave rings
  for (const sw of [{ t0: T_BURST0, dur: 0.72, w: 8.5 }, { t0: 2.96, dur: 0.65, w: 8.0 }]) {
    if (t >= sw.t0 && t < sw.t0 + sw.dur) {
      const k = (t - sw.t0) / sw.dur;
      const rx = 18 + 94 * ease.outCubic(k), ry = rx * 0.20;
      b._field(3, -rx - 8, GND_Y - 2, rx + 8, GND_Y + 2 + ry + 8, t, S + 23, [0, GND_Y + 2, rx, ry], [Math.max(1.5, sw.w * (1 - k)), 1 - k * 0.85, 1, 0]);
    }
  }
  // Beat 5b: Graceful Aftermath — 14 curling rising wisps & 18 glints
  if (t >= T_AFTERMATH0 && t < T_END_VIS) {
    const u = (t - T_AFTERMATH0) / (T_END_VIS - T_AFTERMATH0);
    const fade = 1 - smooth(0.10, 1.0, u);
    if (fade > 0.04) {
      b._field(8, -72, -138, 72, 4, t, S + 61, [0, -76, 62 * fade, 56 * fade], [0.28 * fade, 0.30, 0, 0], [0, 0, 0, 0], true);
      for (let i = 0; i < 14; i++) {
        const r = rng(S + 109, i);
        const wu = clamp((t - (T_AFTERMATH0 + r.range(0, 0.16))) / 0.58, 0, 1);
        if (wu <= 0 || wu >= 1) continue;
        const wFade = Math.sin(wu * Math.PI);
        const wCur = r.range(1.6, 2.8) * wFade;
        const ph = r.range(0, TAU), curl = r.range(8, 16) * (i % 2 === 0 ? 1 : -1), len = r.range(18, 36);
        const baseX = r.range(-72, 72) + Math.sin(wu * 3.5 + ph) * 8;
        const baseY = GND_Y + r.range(-36, 6) - wu * r.range(48, 92);
        let lx = baseX, ly = baseY;
        for (let s = 1; s <= 7; s++) {
          const fu = s / 7;
          const ny = baseY - fu * len * wFade;
          const nx = baseX + Math.sin(fu * Math.PI * 1.4 + ph + t * 5) * curl * (0.4 + fu * 0.6);
          const sw = wCur * (1 - fu * 0.78);
          if (sw >= 0.6) b.d2.line(lx, ly, nx, ny, s % 2 ? C[3] : C[4], sw * 0.5);
          if (sw > 1.1) b.d2.line(lx, ly, nx, ny, C[0], sw * 0.25);
          lx = nx; ly = ny;
        }
      }
    }
  }
  for (let i = 0; i < 18; i++) {
    const r = rng(S + 157, i);
    const gt0 = T_AFTERMATH0 + r.range(0.02, 0.42), gdur = r.range(0.18, 0.34);
    const age = t - gt0;
    if (age >= 0 && age < gdur && t < T_END_VIS - 0.04) {
      const k = Math.sin((age / gdur) * Math.PI);
      if (k > 0.16) b.sparkle(r.range(-76, 76), r.range(-156, 8), r.range(3.2, 6.4) * k, C[0], C[3], k);
    }
  }
  b.flush();
}

// ============================================================================
// 2. EXACT 1:1 PILFER (`pilfer-fx`, 3.20s, Back + Front layers)
// ============================================================================
function resolvePilferLayout(fx, cam) {
  const panX = cam?.panX ?? 0;
  const panY = cam?.panY ?? 0;
  const casterX = (fx?.pilferCoords?.casterX ?? fx?.caster?.x ?? 336) - panX;
  const casterY = (fx?.pilferCoords?.casterY ?? fx?.caster?.y ?? 186) - panY;
  const tgt = fx?.anchors?.[0] ?? { x: fx?.x ?? 126, y: fx?.y ?? 186, midY: 36 };
  const targetX = (fx?.pilferCoords?.targetX ?? tgt.x) - panX;
  const targetY = (fx?.pilferCoords?.targetY ?? tgt.y) - panY;
  const enemyTopY = (fx?.pilferCoords?.enemyTopY ?? (targetY - (tgt.midY ?? 36) * 1.85)) - panY;
  return { tx: 0, ty: 0, casterX, casterY, targetX, targetY, enemyTopY, seed: fx?.seed ?? 1, fx };
}

function pilferLighting(L, t) {
  if (t < 0 || t >= 3.20) return null;
  const env = smooth(0.06, 0.24, t) * (1 - smooth(2.68, 3.16, t));
  if (env <= 0.01) return null;
  const impFlash = Math.exp(-Math.pow((t - 1.36) / 0.14, 2));
  const catchFlash = Math.exp(-Math.pow((t - 2.68) / 0.16, 2));
  const isGold = catchFlash > impFlash && t > 2.2;
  return {
    dimBoost: 0.22 * env,
    mood: {
      tint: isGold ? [0.88, 0.68, 0.24] : [0.58, 0.14, 0.34],
      dimBoost: 0.22 * env,
      side: isGold ? 'ally' : 'enemy',
      x: isGold ? L.casterX : L.targetX,
      y: clamp(((isGold ? L.casterY : L.targetY) - 24) * (214 / 270), 64, 178),
      radius: 190,
      strength: clamp((0.20 + 0.26 * Math.max(impFlash, catchFlash)) * env, 0, 0.44),
      skyFlash: impFlash * 0.26,
    },
    floorLights: [{
      x: isGold ? L.casterX : L.targetX,
      y: (isGold ? L.casterY : L.targetY) + 2,
      radius: 0.38,
      r: isGold ? 1.0 : 0.96, g: isGold ? 0.78 : 0.20, b: isGold ? 0.28 : 0.38,
      power: clamp((0.32 + 0.68 * Math.max(impFlash, catchFlash)) * env, 0, 1.0),
    }],
    elementLight: {
      x: isGold ? L.casterX : L.targetX,
      y: (isGold ? L.casterY : L.targetY) - 28,
      radius: 185,
      intensity: clamp((0.42 + 0.68 * Math.max(impFlash, catchFlash)) * env, 0, 1.10),
      flash: impFlash * 0.32,
      flicker: 0.96 + 0.04 * Math.sin(t * 20),
      rimColor: isGold ? [255, 224, 112] : [255, 90, 128],
      coreColor: [255, 238, 220],
      tintColor: isGold ? [232, 168, 56] : [188, 36, 92],
    },
  };
}

function drawPilferShadowRiftGpu(b, isBack, cx, cy, t, t0, dur, scale, tilt, seed, ringSegs) {
  const dt = t - t0;
  if (dt < 0 || dt > dur) return;
  const u = dt / dur;
  const open = ease.outBack(seg(u, 0.0, 0.22), 1.25);
  const close = 1 - ease.inExpo(seg(u, 0.56, 0.92));
  const wScale = open * close;
  const hScale = (0.35 + 0.65 * open) * (1 - 0.62 * ease.inQuad(seg(u, 0.62, 0.92)));
  const halfH = 30 * scale * hScale;
  const halfW = 11.5 * scale * wScale;
  const { C } = PILFER_RIFT_PAL;

  if (isBack) {
    if (halfW >= 0.6 && halfH >= 3) {
      const pad = Math.ceil(Math.max(halfH, halfW) + 6);
      b._field(4, cx - pad, cy - pad, cx + pad, cy + pad, t, seed, [cx, cy, halfW, halfH], [tilt, wScale, u, 0], [0, 0, 0, 0], false, PILFER_RIFT_PAL);
      b.d2.glow(cx, cy, 18 * scale * wScale + 4, PILFER_RIFT_PAL.glowMid, 0.32 * wScale);
    }
    if (wScale > 0.08) {
      const spin = u * 4.5;
      const r1 = (32 - 20 * ease.inQuad(u)) * scale;
      const r2 = (22 - 12 * ease.inQuad(u)) * scale;
      b.band(cx, cy, r1, 0.34, Math.max(1.2, 3.0 * wScale), PILFER_RIFT_PAL, (a) => Math.sin(a + spin) < 0);
      b.band(cx, cy, r2, 0.38, Math.max(1.0, 2.2 * wScale), PILFER_SLASH_PAL, (a) => Math.sin(a - spin * 1.3) < 0);
      const ringR = (15 + 22 * ease.outCubic(seg(u, 0.04, 0.65))) * scale;
      const brk = seg(u, 0.12, 0.85);
      b.brokenRing(cx, cy, ringR, Math.max(0.8, 2.4 * (1 - brk * 0.65)), ringSegs, brk, PILFER_RIFT_PAL);
    }
    return;
  }

  if (wScale > 0.06) {
    const spin = u * 4.5;
    const r1 = (32 - 20 * ease.inQuad(u)) * scale;
    const r2 = (22 - 12 * ease.inQuad(u)) * scale;
    b.band(cx, cy, r1, 0.34, Math.max(1.2, 3.0 * wScale), PILFER_RIFT_PAL, (a) => Math.sin(a + spin) >= 0, false);
    b.band(cx, cy, r2, 0.38, Math.max(1.0, 2.2 * wScale), PILFER_SLASH_PAL, (a) => Math.sin(a - spin * 1.3) >= 0, u < 0.18);
    const cs = Math.cos(tilt), sn = Math.sin(tilt);
    b.d2.glow(cx, cy, halfH * 0.75 + 6, PILFER_RIFT_PAL.glowHi, 0.28 * wScale);
    if (14 * scale * wScale >= 3) {
      b.sliver(cx, cy, tilt - Math.PI * 0.5, halfH * 0.72, 0.55, C[3], 1.1);
      b.sliver(cx, cy, tilt + Math.PI * 0.5, halfH * 0.72, 0.55, C[1], 1.1);
      b.sliver(cx, cy, tilt + 0.32, 16 * scale * (0.4 + 0.6 * wScale), 0.52, C[4], 1.0);
      b.sliver(cx, cy, tilt + Math.PI + 0.32, 16 * scale * (0.4 + 0.6 * wScale), 0.52, C[4], 1.0);
    }
    const ringR = (15 + 22 * ease.outCubic(seg(u, 0.04, 0.65))) * scale;
    const brk = seg(u, 0.12, 0.85);
    b.brokenRing(cx, cy, ringR, Math.max(0.8, 2.4 * (1 - brk * 0.65)), ringSegs, brk, PILFER_RIFT_PAL);
  }
  // 28 inward-sucking shards
  for (let i = 0; i < 28; i++) {
    const r = rng(seed, i);
    const delay = r.range(0.0, 0.32), life = r.range(0.24, 0.44);
    const st = u - delay;
    if (st < 0 || st >= life) continue;
    const su = st / life;
    const rad = r.range(26, 46) * scale * (1 - ease.inQuad(su));
    const ang = r.range(0, TAU) + (i % 2 === 0 ? 1 : -1) * r.range(2.2, 3.8) * su;
    const px = cx + Math.cos(ang) * rad, py = cy + Math.sin(ang) * rad * 0.82;
    const prevA = ang - (i % 2 === 0 ? 1 : -1) * 0.24;
    const col = su > 0.72 ? C[1] : i % 3 === 0 ? C[3] : i % 3 === 1 ? C[4] : C[6];
    b.d2.line(cx + Math.cos(prevA) * (rad + 3.5), cy + Math.sin(prevA) * (rad + 3.5) * 0.82, px, py, col, 0.65);
    b.d2.glow(px, py, 3.5, col, 0.28 * (1 - su * 0.3));
  }
  if (u >= 0.74 && u < 1.0) {
    const gk = Math.sin(((u - 0.74) / 0.26) * Math.PI);
    if (gk > 0.1) {
      b.spikeStar(cx, cy, PF_SPIKES_RIFT_CLOSE, 0.85 * scale * gk, Math.max(0.45, gk), PILFER_RIFT_PAL);
      b.d2.glow(cx, cy, 18 * scale * gk, PILFER_RIFT_PAL.glowHi, 0.52 * gk);
    }
  }
}

function drawPilferDiveRibbonsGpu(b, traj, t, t0, dur, seedBase) {
  const dt = t - t0;
  if (dt < 0 || dt > dur) return;
  const u = dt / dur;
  const head = ease.outExpo(seg(u, 0.0, 0.46));
  const tail = smooth(0.24, 0.98, u);
  if (head - tail <= 0.01) return;
  const decay = smooth(0.28, 0.98, u);
  const fadeScale = 1 - Math.pow(decay, 1.35);
  if (fadeScale <= 0.02) return;

  const { C: CS } = PILFER_SLASH_PAL;
  const { C: CR } = PILFER_RIFT_PAL;
  const STEPS = 56;
  let prevPts = null;
  for (let i = 0; i <= STEPS; i++) {
    const frac = i / STEPS;
    const s = lerp(tail, head, frac);
    const [bx, by] = traj.sampleDivePos(s);
    const [tx, ty] = traj.sampleDiveTangent(s);
    const nx = ty, ny = -tx;
    const px = bx, py = by - 20;
    const headTaper = Math.pow(1 - Math.pow(Math.max(0, frac - 0.78) / 0.22, 1.6), 0.75);
    const tailTaper = Math.pow(frac, 0.55 + decay * 0.45);
    const swell = 0.55 + 0.75 * Math.sin(s * Math.PI * 0.90);
    const jag = Math.sin(s * 34 + t * 28) * 1.1;
    const thick = (10.5 * swell * tailTaper * headTaper * fadeScale) + jag * 0.45 * fadeScale;
    const cur = {
      px, py, nx, ny, thick, frac,
      o0x: px - nx * thick * 0.28, o0y: py - ny * thick * 0.28,
      o1x: px + nx * thick,        o1y: py + ny * thick,
      m0x: px - nx * thick * 0.16, m0y: py - ny * thick * 0.16,
      m1x: px + nx * thick * 0.48, m1y: py + ny * thick * 0.48,
      c0x: px - nx * 1.2,          c0y: py - ny * 1.2,
      c1x: px + nx * 1.2,          c1y: py + ny * 1.2,
      p0x: px - nx * (5.5 + thick * 0.52), p0y: py - ny * (5.5 + thick * 0.52),
      p1x: px - nx * (5.5 - thick * 0.16), p1y: py - ny * (5.5 - thick * 0.16),
    };
    if (prevPts && (thick >= 0.4 || prevPts.thick >= 0.4)) {
      const p = prevPts;
      // Outer crimson wake quad (2 tris)
      b.d2.tri(p.o0x, p.o0y, p.o1x, p.o1y, cur.o1x, cur.o1y, CS[5]);
      b.d2.tri(p.o0x, p.o0y, cur.o1x, cur.o1y, cur.o0x, cur.o0y, CS[5]);
      // Bright scarlet mid-ribbon
      b.d2.tri(p.m0x, p.m0y, p.m1x, p.m1y, cur.m1x, cur.m1y, CS[3]);
      b.d2.tri(p.m0x, p.m0y, cur.m1x, cur.m1y, cur.m0x, cur.m0y, CS[3]);
      // White-rose hot spine
      if (frac > 0.22 && decay < 0.65) {
        b.d2.tri(p.c0x, p.c0y, p.c1x, p.c1y, cur.c1x, cur.c1y, CS[1]);
        b.d2.tri(p.c0x, p.c0y, cur.c1x, cur.c1y, cur.c0x, cur.c0y, CS[1]);
      }
      // Parallel offset umbral-plum / blaze secondary ribbon
      if (frac > 0.10) {
        const col2 = decay < 0.55 ? CR[3] : CR[6];
        b.d2.tri(p.p0x, p.p0y, p.p1x, p.p1y, cur.p1x, cur.p1y, col2);
        b.d2.tri(p.p0x, p.p0y, cur.p1x, cur.p1y, cur.p0x, cur.p0y, col2);
      }
    }
    if (i % 5 === 0 && thick > 1.0) {
      b.d2.glow(px, py, 7 + thick * 1.2, PILFER_SLASH_PAL.glowMid, 0.32 * fadeScale);
    }
    prevPts = cur;
  }

  // Exact curved umbral dive slash (L61731-61736)
  b.slash({
    cx: traj.targetX - 18, cy: traj.targetY - 62,
    R: 62, sy: 0.78, rot: -0.38, a0: -0.65, dir: 1, span: 2.25,
    W: 8.5, t0: t0 + 0.01, sweep: 0.11, hold: 0.03, trail: 0.12, hot: 0.45,
  }, t, PILFER_RIFT_PAL);

  // 26 Dive sparks
  for (let i = 0; i < 26; i++) {
    const r = rng(seedBase + 355, i);
    const spawnS = r.range(0.15, 0.92), spawnT = t0 + spawnS * 0.14;
    const age = t - spawnT, life = r.range(0.18, 0.34);
    if (age < 0 || age >= life) continue;
    const su = age / life;
    const [bx, by] = traj.sampleDivePos(spawnS);
    const [tx, ty] = traj.sampleDiveTangent(spawnS);
    const spd = r.range(35, 110), ang = Math.atan2(-tx, ty) + r.range(-0.6, 0.6);
    const [fx, fy] = flyPos(bx, by - 20, Math.cos(ang) * spd, Math.sin(ang) * spd, age, 45, 2.0);
    const col = su < 0.3 ? CS[1] : su < 0.65 ? CS[3] : CS[4];
    b.d2.px(fx, fy, col);
    b.d2.glow(fx, fy, 4.5, col, 0.40 * (1 - su));
  }
}

function renderPilferLayer(ctx, L, t, isBack) {
  if (t < 0 || t > 3.20) return;
  const traj = samplePilferTrajectory(L.casterX, L.casterY, L.targetX, L.targetY, L.enemyTopY);
  const S = ((L.seed ?? 1) | 0) * 131;
  const b = new SpecialBatch(ctx.st, ctx.passes, 0, 0, PILFER_SLASH_PAL);
  const { C: CS } = PILFER_SLASH_PAL;
  const { C: CR } = PILFER_RIFT_PAL;

  const rift1X = traj.stepInX - 4, rift1Y = traj.stepInY - 24;
  const skyX = traj.hoverX, skyY = traj.hoverY - 24;
  const impX = traj.targetX, impY = traj.impY;
  const homeRX = traj.homeX, homeRY = traj.homeY - 24;

  if (isBack) {
    // Drifting crimson-umbral battlefield embers (exact drawPilferBattlefieldAtmosphere)
    const env = smooth(0.04, 0.28, t) * (1 - smooth(2.70, 3.16, t));
    if (env > 0.05) {
      for (let i = 0; i < 28; i++) {
        const r = rng(S + 909, i);
        const ph = r.range(0, TAU);
        const x = wrap(r.range(18, PIX_W - 18) + r.range(-10, 10) * t + Math.sin(t * 2.2 + ph) * 6, PIX_W);
        const y = wrap(r.range(24, traj.targetY + 8) + r.range(-18, -6) * t, traj.targetY + 10);
        const blink = 0.5 + 0.5 * Math.sin(t * 6.5 + ph);
        if (blink < 0.25) continue;
        const isUmbral = i % 2 === 0;
        const col = isUmbral ? (blink > 0.7 ? CR[6] : CR[7]) : (blink > 0.75 ? CS[3] : CS[4]);
        b.d2.px(x, y, col);
        b.d2.glow(x, y, 4.0, isUmbral ? PILFER_RIFT_PAL.glowMid : PILFER_SLASH_PAL.glowMid, 0.24 * env * blink);
      }
    }
    drawPilferShadowRiftGpu(b, true, rift1X, rift1Y, t, 0.15, 0.47, 1.05, -0.22, S + 101, PF_SEGS_RIFT_1);
    drawPilferShadowRiftGpu(b, true, skyX, skyY, t, 0.72, 0.36, 0.85, 0.28, S + 202, PF_SEGS_RIFT_2);
    // Back impact ground shockwave (1.34..1.66s)
    if (t >= 1.34 && t < 1.66) {
      const bu = (t - 1.34) / 0.32;
      const br = 14 + 62 * ease.outCubic(bu);
      b.band(impX, traj.targetY + 1, br, 0.22, Math.max(1.0, 5.2 * (1 - bu)), PILFER_SLASH_PAL, (a) => Math.sin(a) < 0, bu < 0.3);
    }
    drawPilferShadowRiftGpu(b, true, homeRX, homeRY, t, 2.46, 0.64, 1.0, 0.20, S + 505, PF_SEGS_RIFT_3);
    b.flush();
    return;
  }

  // --- FRONT LAYER ---
  // Entry twin curved cross-slashes tearing open Rift 1
  b.slash({ cx: rift1X + 2, cy: rift1Y + 2, R: 22, sy: 0.85, rot: 0.35, a0: -2.2, dir: 1, span: 2.1, W: 4.5, t0: 0.08, sweep: 0.08, hold: 0.02, trail: 0.07, hot: 0.55 }, t, PILFER_SLASH_PAL);
  b.slash({ cx: rift1X - 2, cy: rift1Y + 2, R: 22, sy: 0.85, rot: -0.35, a0: -0.9, dir: -1, span: 2.1, W: 4.2, t0: 0.10, sweep: 0.08, hold: 0.02, trail: 0.07, hot: 0.35 }, t, PILFER_RIFT_PAL);
  drawPilferShadowRiftGpu(b, false, rift1X, rift1Y, t, 0.15, 0.47, 1.05, -0.22, S + 101, PF_SEGS_RIFT_1);
  drawPilferShadowRiftGpu(b, false, skyX, skyY, t, 0.72, 0.36, 0.85, 0.28, S + 202, PF_SEGS_RIFT_2);

  // Sky ambush blade glint telegraph (1.04..1.20s)
  if (t >= 1.04 && t <= 1.20) {
    const gk = Math.sin(((t - 1.04) / 0.16) * Math.PI);
    const gx = traj.hoverX - 20, gy = traj.hoverY - 34;
    if (gk > 0.08) {
      b.spikeStar(gx, gy, PF_SPIKES_BLADE_GLINT, 0.72 * gk, Math.max(0.42, gk * 0.9), PILFER_RIFT_PAL);
      b._field(5, gx - 24, gy - 6, gx + 24, gy + 6, t, S + 241, [gx - 18 * gk, gy, gx + 18 * gk, gy], [1.5 * gk, gk, 0, 0], [0, 0, 0, 0], false, PILFER_RIFT_PAL);
      b.d2.glow(gx, gy, 18 * gk, PILFER_RIFT_PAL.glowHi, 0.65 * gk);
    }
  }

  // Exact swooping curved dive ribbons + curved umbral dive slash + sparks (1.24..1.50s)
  drawPilferDiveRibbonsGpu(b, traj, t, 1.24, 0.26, S);

  // Exact Impact X-Rip + Colossal Sweeping Crimson Crescent Slash (1.34..1.68s)
  if (t >= 1.34 && t <= 1.68) {
    const dt = t - 1.34;
    if (dt < 0.26) {
      const xu = dt / 0.26;
      const reach = ease.outExpo(seg(xu, 0, 0.22));
      const thin = 1 - smooth(0.32, 1.0, xu);
      const len1 = 62 * reach, len2 = 54 * reach;
      const a1 = -0.61, a2 = 0.59;
      b._field(5, impX - 72, impY - 56, impX + 72, impY + 56, t, S + 331,
        [impX - Math.cos(a1) * len1, impY - Math.sin(a1) * len1, impX + Math.cos(a1) * len1, impY + Math.sin(a1) * len1],
        [6.2 * thin, Math.max(0, 1 - xu * 1.4), 0, 0], [0, 0, 0, 0], false, PILFER_SLASH_PAL);
      b._field(5, impX - 66, impY - 52, impX + 66, impY + 52, t, S + 333,
        [impX - Math.cos(a2) * len2, impY - Math.sin(a2) * len2, impX + Math.cos(a2) * len2, impY + Math.sin(a2) * len2],
        [5.2 * thin, Math.max(0, 1 - xu * 1.4), 0, 0], [0, 0, 0, 0], false, PILFER_SLASH_PAL);
    }
    // THE ICONIC GIANT SWEEPING CRIMSON CRESCENT SLASH (L61788-61793)!
    b.slash({
      cx: impX - 6, cy: impY + 8, R: 56, sy: 0.90, rot: -0.52, a0: 0.72, dir: -1, span: 2.55,
      W: 14.5, t0: 1.34, sweep: 0.10, hold: 0.06, trail: 0.16, hot: 0.72,
    }, t, PILFER_SLASH_PAL);

    if (dt < 0.14) {
      const su = dt / 0.14;
      if (dt < 0.025) {
        b.d2.disc(impX, impY, 11, 11, CS[0]);
        b.d2.glow(impX, impY, 36, PILFER_SLASH_PAL.glowHi, 0.72);
      }
      const sc = dt < 0.03 ? lerp(1.0, 1.28, dt / 0.03) : 1.28 * (1 - smooth(0.03, 0.14, dt));
      const th = dt < 0.03 ? 0.95 : Math.max(0.32, 1 - smooth(0.03, 0.14, dt) * 0.75);
      if (sc > 0.08) {
        b.spikeStar(impX, impY, PF_SPIKES_IMPACT_STAR, sc, th, PILFER_SLASH_PAL);
        b.d2.glow(impX, impY, 28 * sc, PILFER_SLASH_PAL.glowMid, 0.58 * (1 - su * 0.6));
      }
      b._field(5, impX - 64, impY - 10, impX + 64, impY + 10, t, S + 339,
        [impX - 56 * (1 - su * 0.35), impY, impX + 56 * (1 - su * 0.35), impY], [3.0 * (1 - su), 1 - su, 0, 0], [0, 0, 0, 0], false, PILFER_SLASH_PAL);
    }
    if (dt < 0.28) {
      const ru = dt / 0.28;
      const r = 12 + 48 * ease.outCubic(ru);
      b.brokenRing(impX, impY, r, Math.max(0.7, 4.0 * (1 - ru * 0.82)), PF_SEGS_IMPACT, ru * 0.92, PILFER_SLASH_PAL);
    }
    if (dt < 0.32) {
      const bu = dt / 0.32;
      const br = 14 + 62 * ease.outCubic(bu);
      b.band(impX, traj.targetY + 1, br, 0.22, Math.max(1.0, 5.5 * (1 - bu)), PILFER_SLASH_PAL, (a) => Math.sin(a) >= 0, bu < 0.35);
    }
  }

  // Exact Shatter Fountain: 36 2-tone razor shards + 18 crescent slivers + 44 diamond sparks + 38 ground skidders (1.35..2.48s)
  if (t >= 1.35 && t <= 2.48) {
    const ox = impX, oy = impY + 2, gY = traj.targetY;
    for (let i = 0; i < 36; i++) {
      const r = rng(S + 410, i);
      const delay = r.range(0.0, 0.045), life = r.range(0.55, 1.05);
      const dt = t - (1.35 + delay);
      if (dt < 0 || dt >= life) continue;
      const u = dt / life;
      const ang = r.range(-Math.PI * 0.96, 0.06), spd = r.range(92, 245), grav = r.range(85, 145), drag = r.range(0.95, 1.55);
      const [x, y] = flyPos(ox + r.range(-6, 6), oy + r.range(-6, 6), Math.cos(ang) * spd, Math.sin(ang) * spd, dt, grav, drag);
      if (y > gY + 3) continue;
      const [vx, vy] = flyVel(Math.cos(ang) * spd, Math.sin(ang) * spd, dt, grav, drag);
      const va = Math.atan2(vy, vx), ux = Math.cos(va), uy = Math.sin(va), nx = -uy, ny = ux;
      const len = r.range(7.0, 12.5) * (1 - u * 0.58), hw = r.range(1.8, 3.0) * (1 - u * 0.65);
      if (len < 1.6) continue;
      const cB = u < 0.25 ? CS[1] : u < 0.52 ? CS[2] : u < 0.78 ? CS[3] : CS[4];
      const cD = u < 0.35 ? CS[3] : u < 0.68 ? CS[4] : CS[6];
      b.d2.tri(x + ux * len * 0.6, y + uy * len * 0.6, x + nx * hw, y + ny * hw, x - ux * len * 0.4, y - uy * len * 0.4, cB);
      b.d2.tri(x + ux * len * 0.6, y + uy * len * 0.6, x - nx * hw, y - ny * hw, x - ux * len * 0.4, y - uy * len * 0.4, cD);
      b.d2.glow(x, y, 5.0, cB, 0.36 * (1 - u));
    }
    for (let i = 0; i < 18; i++) {
      const r = rng(S + 420, i);
      const dt = t - (1.35 + r.range(0.0, 0.05)), life = r.range(0.36, 0.62);
      if (dt < 0 || dt >= life) continue;
      const u = dt / life, a = r.range(-Math.PI * 0.98, 0.10), rad = 14 + r.range(36, 78) * ease.outCubic(u);
      const col = u < 0.24 ? CS[1] : u < 0.52 ? CS[3] : u < 0.78 ? CS[4] : CS[6];
      b.sliver(ox, oy, a, rad, r.range(0.24, 0.54) * (1 - u * 0.62), col, 0.95);
    }
    for (let i = 0; i < 44; i++) {
      const r = rng(S + 430, i);
      const dt = t - (1.35 + r.range(0.0, 0.06)), life = r.range(0.48, 1.08);
      if (dt < 0 || dt >= life) continue;
      const u = dt / life, ang = r.range(-Math.PI * 0.95, 0.05), spd = r.range(72, 225), grav = r.range(68, 132), drag = r.range(0.85, 1.45);
      const [x, y] = flyPos(ox + r.range(-8, 8), oy + r.range(-6, 6), Math.cos(ang) * spd, Math.sin(ang) * spd, dt, grav, drag);
      if (y > gY + 4) continue;
      const cCore = u < 0.26 ? CS[1] : u < 0.58 ? CS[3] : u < 0.84 ? CS[4] : CS[6];
      b.d2.px(x, y, cCore);
      if (u < 0.55 && i % 2 === 0) {
        const cArm = u < 0.35 ? CS[3] : CS[4];
        b.d2.line(x - 1.4, y, x + 1.4, y, cArm, 0.52);
        b.d2.line(x, y - 1.4, x, y + 1.4, cArm, 0.52);
      }
      b.d2.glow(x, y, 4.2, cCore, 0.34 * (1 - u));
    }
    for (let i = 0; i < 38; i++) {
      const r = rng(S + 440, i);
      const dt = t - (1.35 + r.range(0.0, 0.04)), life = r.range(0.38, 0.82);
      if (dt < 0 || dt >= life) continue;
      const u = dt / life, dir = i % 2 === 0 ? -1 : 1, spd = r.range(95, 240), drag = r.range(1.9, 2.7);
      const [x] = flyPos(ox + dir * r.range(2, 10), 0, dir * spd, 0, dt, 0, drag);
      const y = gY + r.range(-2.5, 4.0) - Math.abs(Math.sin(dt * 18 + i)) * 2.5 * (1 - u);
      const col = u < 0.25 ? CS[1] : u < 0.55 ? CS[3] : u < 0.82 ? CS[4] : CS[6];
      const len = Math.max(1, 3.8 * (1 - u * 0.72));
      b.d2.line(x, y, x - dir * len, y, col, 0.60);
    }
  }

  // Exact Golden Loot Siphon along traj.sampleLootPos(u) + 32 gold sparks + catch starburst (1.48..2.88s)
  if (t >= 1.48 && t <= 2.60) {
    const dur = 2.60 - 1.48, u = (t - 1.48) / dur;
    const [cx, cy] = traj.sampleLootPos(u);
    const { C: CG } = GOLD_PAL;
    let px0 = cx, py0 = cy;
    for (let s = 1; s <= 24; s++) {
      const prevU = Math.max(0, u - (s / 24) * 0.28);
      const [nx, ny] = traj.sampleLootPos(prevU);
      const frac = 1 - s / 25;
      const w = Math.max(0.8, 4.2 * frac);
      b.d2.line(px0, py0, nx, ny, frac > 0.72 ? CG[1] : frac > 0.38 ? CG[2] : CG[4], w * 0.5);
      if (s % 3 === 0) b.d2.glow(nx, ny, w + 5.0, GOLD_PAL.glowHi, 0.34 * frac);
      px0 = nx; py0 = ny;
    }
    b.band(cx, cy, 6.8, 0.58, 1.6, GOLD_PAL, (a) => Math.sin(a + t * 14) > -0.2, true);
    b.d2.disc(cx, cy, 3.8, 3.8, CG[4]);
    b.d2.disc(cx, cy, 2.7, 2.7, CG[2]);
    b.d2.disc(cx, cy, 1.5, 1.5, CG[1]);
    b.d2.px(cx, cy, CG[0]);
    b.sparkle(cx, cy, 4.5 + Math.sin(t * 24) * 1.4, CG[1], CG[2], 0.85);
    b.d2.glow(cx, cy, 19, GOLD_PAL.glowHi, 0.78);
    for (let i = 0; i < 32; i++) {
      const r = rng(S + 608, i);
      const spawnU = r.range(0.05, 0.94), age = t - (1.48 + spawnU * dur), life = r.range(0.24, 0.45);
      if (age < 0 || age >= life) continue;
      const su = age / life;
      const [sx, sy] = traj.sampleLootPos(spawnU);
      const [fx, fy] = flyPos(sx + r.range(-3, 3), sy + r.range(-3, 3), r.range(-18, 18), r.range(-24, 14), age, 35, 1.5);
      const col = su < 0.35 ? CG[1] : su < 0.72 ? CG[2] : CG[4];
      b.d2.px(fx, fy, col);
      b.d2.glow(fx, fy, 4.0, col, 0.38 * (1 - su));
    }
  }
  if (t >= 2.58 && t <= 2.88) {
    const u = (t - 2.58) / 0.30, gk = Math.sin(u * Math.PI);
    const hx = traj.homeX - 10, hy = traj.homeY - 20;
    if (gk > 0.08) {
      b.spikeStar(hx, hy, PF_SPIKES_LOOT_CATCH, 0.95 * gk, Math.max(0.45, gk), GOLD_PAL);
      b.brokenRing(hx, hy, 4 + 16 * ease.outCubic(u), Math.max(0.7, 2.4 * (1 - u)), PF_SEGS_CATCH, u, GOLD_PAL);
      b.d2.glow(hx, hy, 22 * gk, GOLD_PAL.glowHi, 0.82 * gk);
    }
  }

  drawPilferShadowRiftGpu(b, false, homeRX, homeRY, t, 2.46, 0.64, 1.0, 0.16, S + 505, PF_SEGS_RIFT_3);
  b.flush();
}

// ============================================================================
// 3. NINE EXACT ON-HIT BURSTS (hit-ancient-1/2/3, hit-pilfer-1/2/3, hit-fire-1/2/3)
// ============================================================================
function renderAncientHit(ctx, L, t, variant) {
  const dur = 0.56;
  if (t < 0 || t >= dur) return;
  const u = t / dur;
  const S = ((L.seed ?? (9100 + variant * 67)) | 0) * 29;
  const b = new SpecialBatch(ctx.st, ctx.passes, L.tx, L.ty - 24, ANCIENT_PAL);
  const { C } = ANCIENT_PAL;
  const fade = 1 - smooth(0.35, 1.0, u);
  if (t < 0.08) b.d2.glow(0, 0, 34 * (1 - t / 0.08), ANCIENT_PAL.glowHi, 0.82);
  if (variant === 1) {
    b.sparkle(0, 0, 32 * ease.outExpo(clamp(u / 0.35, 0, 1)) * fade, C[0], C[2], fade);
    const rr = 8 + 30 * ease.outCubic(u);
    b.sliver(0, 0, u * 1.5, rr, 2.0, C[2], 2.0 * fade);
    b.sliver(0, 0, Math.PI + u * 1.5, rr * 0.88, 2.0, C[3], 1.8 * fade);
  } else if (variant === 2) {
    const rr = u < 0.25 ? lerp(32, 6, ease.inQuad(u / 0.25)) : lerp(6, 36, ease.outCubic((u - 0.25) / 0.75));
    b.brokenRing(0, 0, rr, 2.4 * fade, PF_SEGS_IMPACT, u, ANCIENT_PAL);
    if (u >= 0.20) b.sparkle(0, 0, 34 * Math.sin(clamp((u - 0.20) / 0.45, 0, 1) * Math.PI), C[0], C[1], fade);
  } else {
    const h = 42 * ease.outExpo(clamp(u / 0.30, 0, 1));
    b._field(5, -12, -h - 8, 12, h + 8, t, S + 7, [0, -h, 0, h], [4.0 * fade, fade, 0, 0]);
    const w = 36 * ease.outExpo(clamp(u / 0.28, 0, 1));
    b._field(5, -w - 8, -10, w + 8, 10, t, S + 11, [-w, 0, w, 0], [2.4 * fade, fade, 0, 0]);
    const rr = 10 + 32 * ease.outCubic(u);
    b._field(3, -rr - 8, -rr * 0.4 - 8, rr + 8, rr * 0.4 + 8, t, S + 13, [0, 8, rr, rr * 0.34], [3.0 * fade, fade, 0, 0]);
  }
  for (let i = 0; i < 16; i++) {
    const r = rng(S + 53, i);
    const a = (i / 16) * TAU + r.range(-0.18, 0.18), d = ease.outCubic(u) * r.range(18, 42);
    const px = Math.cos(a) * d, py = Math.sin(a) * d * 0.85;
    b.d2.line(px, py, px - Math.cos(a) * 4 * fade, py - Math.sin(a) * 4 * fade, i % 2 === 0 ? C[0] : C[3], 0.85);
    b.d2.glow(px, py, 5, ANCIENT_PAL.glowHi, 0.30 * fade);
  }
  b.flush();
}

function renderPilferHit(ctx, L, t, variant) {
  const dur = 0.46;
  if (t < 0 || t >= dur) return;
  const u = t / dur;
  const S = ((L.seed ?? (8300 + variant * 97)) | 0) * 31;
  const b = new SpecialBatch(ctx.st, ctx.passes, L.tx, L.ty - 24, PILFER_SLASH_PAL);
  const { C: CS } = PILFER_SLASH_PAL;
  const fade = 1 - smooth(0.32, 1.0, u);
  if (t < 0.028) { b.d2.disc(0, 0, 9, 9, CS[0]); b.d2.glow(0, 0, 26, PILFER_SLASH_PAL.glowHi, 0.65); }
  if (t < 0.16) {
    const sc = (1 - smooth(0.03, 0.16, t)) * (variant === 3 ? 1.15 : 1.0);
    if (sc > 0.08) b.spikeStar(0, 0, PF_SPIKES_RIFT_CLOSE, sc, Math.max(0.32, 1 - (t / 0.16) * 0.72), PILFER_SLASH_PAL);
  }
  const rotBase = variant === 1 ? -0.58 : variant === 2 ? 0.56 : 0.12;
  b.slash({ cx: 0, cy: 0, R: 28, sy: 0.85, rot: rotBase, a0: -0.9, dir: variant === 2 ? -1 : 1, span: 2.35, W: 7.5, t0: 0, sweep: 0.09, hold: 0.03, trail: 0.13, hot: 0.65 }, t, PILFER_SLASH_PAL);
  if (variant !== 2) {
    b.slash({ cx: 0, cy: 0, R: 24, sy: 0.85, rot: rotBase + 1.48, a0: -0.7, dir: -1, span: 2.1, W: 5.5, t0: 0.02, sweep: 0.08, hold: 0.02, trail: 0.11, hot: 0.45 }, t, PILFER_SLASH_PAL);
  }
  if (t < 0.26) {
    const ru = t / 0.26;
    b.brokenRing(0, 0, 8 + 34 * ease.outCubic(ru), Math.max(0.7, 3.2 * (1 - ru * 0.8)), PF_SEGS_RIFT_1, ru * 0.9, PILFER_SLASH_PAL);
  }
  for (let i = 0; i < 22; i++) {
    const r = rng(S + 71, i);
    const a = (i / 22) * TAU + r.range(-0.22, 0.22), d = ease.outCubic(u) * r.range(16, 46);
    const px = Math.cos(a) * d, py = Math.sin(a) * d * 0.9;
    const col = i % 7 === 0 ? GOLD_PAL.C[2] : i % 3 === 0 ? CS[1] : i % 3 === 1 ? CS[3] : PILFER_RIFT_PAL.C[6];
    b.d2.line(px, py, px - Math.cos(a) * 4 * fade, py - Math.sin(a) * 4 * fade, col, 0.85);
    b.d2.glow(px, py, 4.5, col, 0.28 * fade);
  }
  b.flush();
}

function renderFireHit(ctx, L, t, variant) {
  const dur = 0.54;
  if (t < 0 || t >= dur) return;
  const u = t / dur;
  const S = ((L.seed ?? (7100 + variant * 83)) | 0) * 37;
  const b = new SpecialBatch(ctx.st, ctx.passes, L.tx, L.ty - 24, FIRE_HIT_PAL);
  const { C } = FIRE_HIT_PAL;
  const fade = 1 - smooth(0.38, 1.0, u);
  const R = lerp(16, 36, ease.outCubic(u));
  b._field(8, -R * 1.4, -R * 1.4, R * 1.4, R * 1.4, t, S + 1, [0, 0, R * 1.35, R * 1.35], [0.55 * fade, 0.55, 0, 0], [0, 0, 0, 0], true);
  b._field(7, -R * 1.35, -R * 1.35, R * 1.35, R * 1.35, t, S + 5, [0, 0, R, u], [variant, 1.15, 0, 0]);
  if (variant === 2) {
    b.slash({ cx: 0, cy: 0, R: 28, sy: 0.85, rot: -0.4, a0: -1.6, dir: 1, span: 2.3, W: 7.2, t0: 0, sweep: 0.10, hold: 0.04, trail: 0.16, hot: 0.7 }, t, FIRE_HIT_PAL);
  } else if (u < 0.52) {
    b.brokenRing(0, 0, 8 + 30 * ease.outCubic(u / 0.52), 3.0 * (1 - u / 0.52), PF_SEGS_RIFT_1, u / 0.52, FIRE_HIT_PAL);
  }
  if (u < 0.28) b.sparkle(0, 0, 28 * (1 - u / 0.28), C[0], C[2], 1 - u / 0.28);
  for (let i = 0; i < 18; i++) {
    const r = rng(S + 97, i);
    const a = r.range(0, TAU), d = ease.outCubic(u) * r.range(16, 44);
    const px = Math.cos(a) * d, py = Math.sin(a) * d - u * 14;
    b.d2.line(px, py, px - Math.cos(a) * 4 * fade, py - Math.sin(a) * 4 * fade + 1.5, i % 2 === 0 ? C[1] : C[3], 0.9);
    b.d2.glow(px, py, 5, FIRE_HIT_PAL.glowHi, 0.32 * fade);
  }
  b.flush();
}

// ============================================================================
// Registration (11 Exact 1:1 Pure-GPU FX)
// ============================================================================
export function registerSpecialGpuVfx(registerHybridVfx) {
  const shared = {
    pureGpu: true,
    bloomWide: 0.86,
    bloomTight: 0.42,
    brightThresh: 0.72,
    brightKnee: 0.42,
    resolveLayout: resolveUnitLayout,
  };

  registerHybridVfx('ancient-magic', {
    name: 'CK Ancient Magic', duration: 4.20, side: 'enemy', ...shared,
    backBloomWide: 0.80, backBloomTight: 0.36,
    resolveLayout: resolveAncientLayout,
    getLighting: (_fx, t, L) => ancientLighting(L, t),
    renderBack: (ctx, L, t) => renderAncientMagicLayer(ctx, L, t, true),
    renderFront: (ctx, L, t) => renderAncientMagicLayer(ctx, L, t, false),
  });

  registerHybridVfx('pilfer-fx', {
    name: 'CK Pilfer', duration: 3.20, side: 'enemy', ...shared,
    backBloomWide: 0.80, backBloomTight: 0.36,
    resolveLayout: resolvePilferLayout,
    getLighting: (_fx, t, L) => pilferLighting(L, t),
    renderBack: (ctx, L, t) => renderPilferLayer(ctx, L, t, true),
    renderFront: (ctx, L, t) => renderPilferLayer(ctx, L, t, false),
  });

  registerHybridVfx('hit-ancient-1', { name: 'CK Hit Ancient 1', duration: 0.56, side: 'enemy', ...shared, renderFront: (c, L, t) => renderAncientHit(c, L, t, 1) });
  registerHybridVfx('hit-ancient-2', { name: 'CK Hit Ancient 2', duration: 0.56, side: 'enemy', ...shared, renderFront: (c, L, t) => renderAncientHit(c, L, t, 2) });
  registerHybridVfx('hit-ancient-3', { name: 'CK Hit Ancient 3', duration: 0.56, side: 'enemy', ...shared, renderFront: (c, L, t) => renderAncientHit(c, L, t, 3) });

  registerHybridVfx('hit-pilfer-1', { name: 'CK Hit Pilfer 1', duration: 0.46, side: 'enemy', ...shared, renderFront: (c, L, t) => renderPilferHit(c, L, t, 1) });
  registerHybridVfx('hit-pilfer-2', { name: 'CK Hit Pilfer 2', duration: 0.46, side: 'enemy', ...shared, renderFront: (c, L, t) => renderPilferHit(c, L, t, 2) });
  registerHybridVfx('hit-pilfer-3', { name: 'CK Hit Pilfer 3', duration: 0.46, side: 'enemy', ...shared, renderFront: (c, L, t) => renderPilferHit(c, L, t, 3) });

  registerHybridVfx('hit-fire-1', { name: 'CK Hit Fire 1', duration: 0.54, side: 'enemy', ...shared, renderFront: (c, L, t) => renderFireHit(c, L, t, 1) });
  registerHybridVfx('hit-fire-2', { name: 'CK Hit Fire 2', duration: 0.54, side: 'enemy', ...shared, renderFront: (c, L, t) => renderFireHit(c, L, t, 2) });
  registerHybridVfx('hit-fire-3', { name: 'CK Hit Fire 3', duration: 0.54, side: 'enemy', ...shared, renderFront: (c, L, t) => renderFireHit(c, L, t, 3) });
}
