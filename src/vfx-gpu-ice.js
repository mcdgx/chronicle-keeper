// Pure-GPU 1:1 Exact WebGL2 Port of CK_ICE_OCTO_LIB & All 10 Remaining Ice FX:
//   Combat Spells (4): frost-shard-dart (Blizzara / Frost Shatter), ice-barrier-buff (Ice Barrier),
//     rime-shatter-cast (Frost Shard), blizzard-sweep-squall (Blizzard Sweep)
//   Status Auras (2): buff-ice-barrier, debuff-frostbite (0.000-seam looping)
//   On-Hit Bursts (3): hit-ice-slash, hit-ice-crack, hit-ice-pierce
//   After-Effect (1): after-frost-chill
// 100% Mobile-Safe WebGL2: precision highp int; + uniform vec4 arrays + gl.uniform4fv (zero vec3[]!).

import {
  TAU, clamp, lerp, wrap, seg, smooth, ease, rng,
  hexToRgb01, mixRgb, invAcesRgb, scaleRgb, packRgbArray,
  resolveUnitLayout, GLSL_NOISE_CORE, BOX_VS, GpuDraw2D,
} from './vfx-gpu-core.js';

// ============================================================================
// Exact OCTO_ICE_PALETTE (Inverse-ACES shadow/mid facets + crisp HDR diamond glint)
// Hot-first C[0] = #ffffff (blinding ice specular core) .. C[8] = #132230 (deep arctic slate)
// ============================================================================
const OCTO_ICE_HEX_DARK_FIRST = [
  '#132230', '#233c50', '#3c637a', '#5d92ab', '#87bfd4',
  '#b4e1ec', '#d8f4f9', '#effcff', '#ffffff',
];

function buildCalibratedOctoIceRamp(hexDarkFirst = OCTO_ICE_HEX_DARK_FIRST) {
  const rawF = hexDarkFirst.map(hexToRgb01);
  const rawC = [...rawF].reverse(); // C[0]=white .. C[8]=deep arctic slate
  const C = rawC.map((c, i) => {
    if (i === 0) return scaleRgb(c, 2.16);
    if (i === 1) return scaleRgb(c, 1.74);
    if (i === 2) return scaleRgb(invAcesRgb(c), 1.24);
    return invAcesRgb(c);
  });
  return {
    C,
    flat: packRgbArray(C), // 9 * 4 floats (vec4 aligned for Android Adreno/Mali!)
    glowCore: scaleRgb(mixRgb(rawC[0], rawC[2], 0.45), 1.84),
    glowMist: scaleRgb(mixRgb(rawC[3], rawC[4], 0.50), 1.66),
    glowSlate: scaleRgb(mixRgb(rawC[5], rawC[6], 0.50), 1.38),
  };
}

const ICE_RAMPS = {
  octo: buildCalibratedOctoIceRamp(OCTO_ICE_HEX_DARK_FIRST),
};

function resolveOctoIceRamp(fx) {
  const p = fx?.palette;
  if (Array.isArray(p) && p.length >= 9 && typeof p[0] === 'string') {
    const key = p.join('|');
    if (!ICE_RAMPS[key]) ICE_RAMPS[key] = buildCalibratedOctoIceRamp(p.slice(0, 9));
    return ICE_RAMPS[key];
  }
  return ICE_RAMPS.octo;
}

function octoIdx(v) {
  if (v >= 0.93) return 0;
  if (v >= 0.81) return 1;
  if (v >= 0.68) return 2;
  if (v >= 0.54) return 3;
  if (v >= 0.41) return 4;
  if (v >= 0.29) return 5;
  if (v >= 0.19) return 6;
  if (v >= 0.11) return 7;
  return 8;
}

function loopedParticles(t, D, count, seed, make, drawFn) {
  for (let i = 0; i < count; i++) {
    const r = rng(seed, i);
    const born = r.next() * D;
    const q = make(r, i);
    for (let age = wrap(t - born, D); age < q.life; age += D) {
      drawFn(q, age, i);
    }
  }
}

// ============================================================================
// Exact 1:1 GLSL Fragment Shader for ALL CK_ICE_OCTO_LIB p.shade() Primitives
// Modes:
//   0 = drawColdMistField (one-shot additive)
//   1 = drawColdMistLoop  (0.000-seam tileNoise additive)
//   2 = drawRazorIceSpear (razor tapered translucent crystal needle)
//   3 = drawJaggedIceChunk / drawSquallChunk (noise-chipped asymmetric monolith slab)
//   4 = drawFrostedGlassVeil (curved concave frosted-glass barrier veil w/ cleavage veins)
//   5 = drawGlacialCrescent (hollow tapered razor ice-wind crescent)
//   6 = hit-ice-slash diagonal frost-cut tear
// ============================================================================
const OCTO_ICE_FS = `#version 300 es
precision highp float;
precision highp int;
out vec4 fragColor;

uniform vec2 u_origin;
uniform vec2 u_flipScale; // (flipX: +1/-1, scale: >0)
uniform int u_mode;
uniform float u_time;
uniform int u_seed;
uniform vec4 u_p0;
uniform vec4 u_p1;
uniform vec4 u_p2;
uniform vec4 u_C[9];
uniform vec3 u_glowCore;
uniform vec3 u_glowMist;
uniform vec3 u_glowSlate;
${GLSL_NOISE_CORE}

int octoIdx(float v) {
  if (v >= 0.93) return 0;
  if (v >= 0.81) return 1;
  if (v >= 0.68) return 2;
  if (v >= 0.54) return 3;
  if (v >= 0.41) return 4;
  if (v >= 0.29) return 5;
  if (v >= 0.19) return 6;
  if (v >= 0.11) return 7;
  return 8;
}

vec3 colC(int i) {
  return i <= 0 ? u_C[0].rgb : i == 1 ? u_C[1].rgb : i == 2 ? u_C[2].rgb :
         i == 3 ? u_C[3].rgb : i == 4 ? u_C[4].rgb : i == 5 ? u_C[5].rgb :
         i == 6 ? u_C[6].rgb : i == 7 ? u_C[7].rgb : u_C[8].rgb;
}

void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  float invS = 1.0 / max(0.05, u_flipScale.y);
  vec2 p = vec2((pix.x - u_origin.x) * u_flipScale.x * invS, (pix.y - u_origin.y) * invS);
  float x = p.x, y = p.y, t = u_time;

  // Mode 0: drawColdMistField (additive)
  // p0=(cx, cy, rx, ry), p1=(intensity, 0, 0, 0)
  if (u_mode == 0) {
    float nx = (x - u_p0.x) / max(4.0, u_p0.z);
    float ny = (y - u_p0.y) / max(4.0, u_p0.w);
    float d2 = nx * nx + ny * ny;
    if (d2 >= 1.0) discard;
    float falloff = 1.0 - sqrt(d2);
    float n1 = noise2(x * 0.048 - t * 1.4, y * 0.056 + t * 0.55, u_seed + 13);
    float n2 = noise2(x * 0.11 + t * 0.9, y * 0.11 - t * 0.7, u_seed + 47);
    float wisp = clamp(0.52 + 0.34 * n1 + 0.22 * n2, 0.0, 1.0);
    float k = falloff * falloff * (0.35 + 0.85 * wisp) * u_p1.x;
    if (k < 0.02) discard;
    vec3 lc = wisp > 0.62 ? u_glowCore : wisp > 0.32 ? u_glowMist : u_glowSlate;
    fragColor = vec4(lc * k, 0.0);
    return;
  }

  // Mode 1: drawColdMistLoop (0.000-seam tileNoise additive)
  // p0=(cx, cy, rx, ry), p1=(phase, intensity, scrollX, scrollY), p2=(period, 0, 0, 0)
  if (u_mode == 1) {
    float nx = (x - u_p0.x) / max(4.0, u_p0.z);
    float ny = (y - u_p0.y) / max(4.0, u_p0.w);
    float d2 = nx * nx + ny * ny;
    if (d2 >= 1.0) discard;
    float falloff = 1.0 - sqrt(d2);
    float phase = u_p1.x, inten = u_p1.y, scrollX = u_p1.z, scrollY = u_p1.w;
    int period = int(u_p2.x + 0.5);
    int px = abs(scrollX) > 0.5 ? period : 0;
    int py = abs(scrollY) > 0.5 ? period : 0;
    float pa = phase * 6.283185307;
    float ox = cos(pa) * 0.45, oy = sin(pa) * 0.45;
    float sx = x * 0.048 + phase * scrollX;
    float sy = y * 0.056 + phase * scrollY;
    float n1 = tileNoise(sx + ox, sy + oy, px, py, u_seed + 13);
    float n2 = tileNoise(sx * 2.0 - oy, sy * 2.0 + ox, px * 2, py * 2, u_seed + 47);
    float wisp = clamp(0.52 + 0.34 * n1 + 0.20 * n2, 0.0, 1.0);
    float k = falloff * falloff * (0.30 + 0.85 * wisp) * inten;
    if (k < 0.02) discard;
    vec3 lc = wisp > 0.64 ? u_glowCore : wisp > 0.32 ? u_glowMist : u_glowSlate;
    fragColor = vec4(lc * k, 0.0);
    return;
  }

  // Mode 2: drawRazorIceSpear (exact 1:1 port of CK_ICE_OCTO_LIB drawRazorIceSpear)
  // p0=(bx, by, ux, uy), p1=(len, halfW, glint, fade)
  if (u_mode == 2) {
    float bx = u_p0.x, by = u_p0.y, ux = u_p0.z, uy = u_p0.w;
    float nx = -uy, ny = ux;
    float len = u_p1.x, halfW = u_p1.y, glint = u_p1.z, fade = u_p1.w;
    float rx = x - bx, ry = y - by;
    float along = rx * ux + ry * uy;
    if (along < -1.5 || along > len + 0.5) discard;
    float u = along / max(1.0, len);
    float perp = rx * nx + ry * ny;

    float shoulder = u < 0.18
      ? mix(0.58, 1.0, clamp(u / 0.18, 0.0, 1.0))
      : pow(clamp(1.0 - (u - 0.18) / 0.82, 0.0, 1.0), 0.92);
    float chip = (u > 0.34 && u < 0.52) ? 0.86 : 1.0;
    float leftLim = -halfW * shoulder;
    float rightLim = halfW * shoulder * chip;
    if (perp < leftLim || perp > rightLim) discard;

    float pn = ((perp - leftLim) / max(0.5, rightLim - leftLim)) * 2.0 - 1.0;
    float spec = exp(-pow((u - glint) / 0.16, 2.0));

    float lum;
    float emit = 0.0;
    if (abs(pn + 0.12) < 0.18 || u > 0.84) {
      lum = 0.88 + 0.14 * u + 0.16 * spec;
      emit = (0.36 + 0.34 * spec) * fade;
    } else if (pn < -0.12) {
      bool isEdge = pn < -0.78;
      lum = isEdge ? 0.86 : (0.56 + 0.24 * u + 0.24 * spec);
      emit = (isEdge ? 0.30 : (0.16 + 0.24 * spec)) * fade;
    } else {
      bool isBackRim = pn > 0.80;
      lum = isBackRim ? 0.42 : (0.24 + 0.18 * u + 0.18 * spec);
      emit = (isBackRim ? 0.12 : (0.05 + 0.14 * spec)) * fade;
    }

    int idx = octoIdx(clamp(lum * fade, 0.08, 1.05));
    vec3 col = colC(idx);
    if (emit > 0.02) col += colC(max(0, idx - 1)) * (emit * 0.52);
    fragColor = vec4(col, 1.0);
    return;
  }

  // Mode 3: drawJaggedIceChunk & drawSquallChunk (exact 1:1 noise-chipped asymmetric monolith slab)
  // p0=(bx, by, ux, uy), p1=(len, halfW, crackK, fade), p2=(asym, tipSkew, isSquall, 0)
  if (u_mode == 3) {
    float bx = u_p0.x, by = u_p0.y, ux = u_p0.z, uy = u_p0.w;
    float nx = -uy, ny = ux;
    float len = u_p1.x, halfW = u_p1.y, crackK = u_p1.z, fade = u_p1.w;
    float asym = u_p2.x, tipSkew = u_p2.y;
    bool isSquall = u_p2.z > 0.5;
    float rx = x - bx, ry = y - by;
    float along = rx * ux + ry * uy;
    if (along < -2.0 || along > len + 1.0) discard;
    float u = clamp(along / max(1.0, len), 0.0, 1.0);
    float perp = rx * nx + ry * ny;

    float fSeed = float(u_seed);
    float notchL = 1.0 - (isSquall ? 0.25 : 0.24) * max(0.0, noise2(u * 4.5, fSeed * 0.7, u_seed + 11));
    float notchR = 1.0 - 0.28 * max(0.0, noise2(u * 4.2 + 3.1, fSeed * 0.9, u_seed + 29));
    float midU = isSquall ? 0.66 : 0.68;
    float baseProfile = u < 0.22
      ? mix(isSquall ? 0.74 : 0.76, isSquall ? 1.04 : 1.05, u / 0.22)
      : u < midU
        ? mix(isSquall ? 1.04 : 1.05, isSquall ? 0.72 : 0.74, (u - 0.22) / (midU - 0.22))
        : pow(clamp(1.0 - (u - midU) / (1.0 - midU), 0.0, 1.0), 0.72) * (isSquall ? 0.72 : 0.74);

    float leftLim = -halfW * baseProfile * notchL + tipSkew * halfW * u;
    float rightLim = halfW * baseProfile * notchR + tipSkew * halfW * u;
    if (perp < leftLim || perp > rightLim) discard;

    float pn = ((perp - leftLim) / max(1.0, rightLim - leftLim)) * 2.0 - 1.0;
    float facetN = noise2(rx * 0.14 + fSeed * 0.3, isSquall ? ry * 0.14 : (ry * 0.14 - fSeed * 0.2), u_seed + 53);
    float crackN = 1.0 - abs(noise2(rx * 0.22, ry * 0.22 + u * (isSquall ? 2.4 : 2.5), u_seed + 89));
    bool isCrack = crackN > (0.91 - crackK * 0.12);
    bool isRidge = abs(pn - asym) < 0.14;
    bool isLeftBevel = pn < (isSquall ? -0.76 : -0.78) || (u > (isSquall ? 0.85 : 0.86) && pn < 0.25);

    float lum;
    float emit = 0.0;
    if (isCrack) {
      lum = 0.86 + (isSquall ? 0.14 : 0.16) * crackK;
      emit = ((isSquall ? 0.30 : 0.32) + (isSquall ? 0.36 : 0.42) * crackK) * fade;
    } else if (isLeftBevel || isRidge) {
      lum = isLeftBevel ? (0.84 + 0.12 * u) : ((isSquall ? 0.76 : 0.78) + 0.16 * u);
      emit = ((isSquall ? 0.26 : 0.28) + (isSquall ? 0.18 : 0.22) * crackK) * fade;
    } else if (pn < asym) {
      float band = facetN > 0.18 ? 0.14 : (facetN < -0.22 ? -0.10 : 0.0);
      lum = 0.48 + 0.22 * u + band + (isSquall ? 0.0 : 0.12 * crackK);
      emit = (0.14 + (isSquall ? 0.0 : 0.16 * crackK)) * fade;
    } else {
      float band = facetN > (isSquall ? 0.24 : 0.25) ? 0.14 : (facetN < -0.15 ? -0.08 : 0.0);
      bool isRightRim = pn > 0.82;
      lum = isRightRim ? (0.36 + 0.10 * u) : (0.16 + 0.16 * u + band);
      emit = (isRightRim ? (isSquall ? 0.09 : 0.10) : 0.04) * fade;
    }

    int idx = octoIdx(clamp(lum * fade, 0.06, 1.04));
    vec3 col = colC(idx);
    if (emit > 0.02) col += colC(max(0, idx - 1)) * (emit * 0.48);
    fragColor = vec4(col, 1.0);
    return;
  }

  // Mode 4: drawFrostedGlassVeil (exact 1:1 concave curved crystal-glass shield veil!)
  // p0=(cx, cy, side, height), p1=(curveX, thick, glintY, fade), p2=(isBuffAura, 0, 0, 0)
  if (u_mode == 4) {
    float cx = u_p0.x, cy = u_p0.y, side = u_p0.z, height = u_p0.w;
    float curveX = u_p1.x, thick = u_p1.y, glintY = u_p1.z, fade = u_p1.w;
    bool isAura = u_p2.x > 0.5;
    float ny = (y - cy) / max(4.0, height * 0.5);
    if (abs(ny) > 1.0) discard;
    float archX = cx + side * curveX * (1.0 - ny * ny);
    float chip = isAura
      ? (1.0 - 0.18 * max(0.0, noise2(ny * 4.5, 2.3, u_seed + 17)))
      : (1.0 - 0.20 * max(0.0, noise2(ny * 4.2, float(u_seed) * 0.5, u_seed + 17)));
    float halfT = thick * pow(max(0.0, 1.0 - ny * ny), 0.45) * chip;
    if (halfT < (isAura ? 0.6 : 0.65)) discard;
    float dx = x - archX;
    if (abs(dx) > halfT) discard;
    float u = dx / halfT;

    float veinN = isAura
      ? (1.0 - abs(noise2(x * 0.26, y * 0.24, u_seed + 79)))
      : (1.0 - abs(noise2(x * 0.24 + ny * 1.4, y * 0.22, u_seed + 79)));
    bool isVein = veinN > (isAura ? 0.88 : 0.89);
    bool isOuter = isAura
      ? (u < -0.62 || abs(ny) > 0.86)
      : ((side < 0.0 ? u < -0.68 : u > 0.68) || abs(ny) > 0.88);
    float spec = exp(-pow((ny - glintY) / (isAura ? 0.30 : 0.28), 2.0));

    float lum;
    float emit = 0.0;
    if (isOuter) {
      lum = (isAura ? 0.84 : 0.86) + (isAura ? 0.16 : 0.14) * spec;
      emit = ((isAura ? 0.30 : 0.34) + 0.28 * spec) * fade;
    } else if (isVein) {
      lum = (isAura ? 0.76 : 0.78) + 0.20 * spec;
      emit = ((isAura ? 0.26 : 0.28) + (isAura ? 0.20 : 0.24) * spec) * fade;
    } else {
      bool litSide = isAura ? (u < 0.15) : (side < 0.0 ? (u < 0.15) : (u > -0.15));
      float band = 0.0;
      if (!isAura) {
        float facetN = noise2(x * 0.16, y * 0.14, u_seed + 41);
        band = facetN > 0.18 ? 0.12 : (facetN < -0.20 ? -0.09 : 0.0);
      }
      lum = (litSide ? 0.50 : 0.24) + band + (isAura ? 0.28 : 0.30) * spec;
      emit = ((litSide ? 0.14 : 0.05) + (isAura ? 0.22 : 0.24) * spec) * fade;
    }

    int idx = octoIdx(clamp(lum * (isAura ? 0.92 : fade), 0.08, 1.04));
    vec3 col = colC(idx);
    if (emit > 0.02) col += colC(max(0, idx - 1)) * (emit * (isAura ? 0.42 : 0.48));
    fragColor = vec4(col, 1.0);
    return;
  }

  // Mode 5: drawGlacialCrescent (exact 1:1 hollow curved glacial crescent / wind-ice slash arc)
  // p0=(cx, cy, rx, ry), p1=(a0, a1, maxThick, fade)
  if (u_mode == 5) {
    float cx = u_p0.x, cy = u_p0.y, rx = max(2.0, u_p0.z), ry = max(2.0, u_p0.w);
    float a0 = u_p1.x, a1 = u_p1.y, maxThick = u_p1.z, fade = u_p1.w;
    float dx = (x - cx) / rx, dy = (y - cy) / ry;
    float rNorm = length(vec2(dx, dy));
    if (rNorm < 0.55 || rNorm > 1.15) discard;
    float ang = atan(dy, dx);
    float tau = 6.283185307;
    float pi = 3.1415926535;
    // Unwrap ang cleanly near [a0, a1]
    float mid = 0.5 * (a0 + a1);
    ang = mid + mod(ang - mid + pi + tau * 4.0, tau) - pi;
    if (ang < a0 || ang > a1) discard;
    float u = (ang - a0) / max(0.02, a1 - a0);
    float thickNorm = (maxThick / max(8.0, (rx + ry) * 0.5)) * sin(u * pi) * (0.45 + 0.55 * u);
    float dOuter = 1.0 - rNorm;
    if (dOuter < 0.0 || dOuter > thickNorm) discard;
    float q = dOuter / max(0.01, thickNorm);
    float lum = clamp((0.96 - q * 0.68) * (0.55 + 0.50 * fade) * (0.5 + 0.5 * sin(u * pi)), 0.14, 1.0);
    int idx = octoIdx(lum);
    vec3 col = colC(idx);
    if (q < 0.45) {
      float em = clamp((1.0 - q * 2.0) * 0.44 * fade, 0.05, 0.44);
      col += colC(max(0, idx - 1)) * (em * 0.50);
    }
    fragColor = vec4(col, 1.0);
    return;
  }

  // Mode 6: hit-ice-slash diagonal frost-cut tear
  // p0=(ux, uy, s0, s1), p1=(fade, 0, 0, 0)
  if (u_mode == 6) {
    float ux = u_p0.x, uy = u_p0.y, nx = -uy, ny = ux;
    float s0 = u_p0.z, s1 = u_p0.w, fade = u_p1.x;
    float along = x * ux + y * uy;
    if (along < s0 || along > s1) discard;
    float u = (along - s0) / max(2.0, s1 - s0);
    float perp = abs(x * nx + y * ny);
    float maxW = 5.2 * sin(u * 3.14159265) * fade;
    if (perp > maxW) discard;
    float q = perp / max(0.5, maxW);
    int idx = q < 0.38 ? 0 : q < 0.72 ? 2 : 4;
    float em = clamp((1.0 - q) * 0.56 * fade, 0.08, 0.56);
    fragColor = vec4(colC(idx) + colC(max(0, idx - 1)) * (em * 0.50), 1.0);
    return;
  }

  discard;
}`;

// ============================================================================
// OctoIceBatch — Exact 1:1 GPU Port of Every CK_ICE_OCTO_LIB Drawing Helper
// ============================================================================
class OctoIceBatch {
  constructor(st, passes, ox, oy, ramp, flipX = 1, scale = 1) {
    this.st = st;
    this.gl = st.gl;
    this.ox = ox;
    this.oy = oy;
    this.ramp = ramp;
    this.flipX = flipX;
    this.scale = scale;
    this.d2 = new GpuDraw2D(st, passes, ox, oy);
    this.prog = passes.getOrCreateProgram(st, 'octoIceGpuV1', BOX_VS, OCTO_ICE_FS);
  }

  _tx(x) { return x * this.flipX * this.scale; }
  _ty(y) { return y * this.scale; }

  _field(mode, x0, y0, x1, y1, t, seed, p0, p1, p2 = [0, 0, 0, 0], additive = false) {
    if (x1 <= x0 || y1 <= y0) return;
    this.d2.flushAll();
    const { gl, st, prog, ramp } = this;
    const bx0 = this.ox + Math.min(this._tx(x0), this._tx(x1)) - 2;
    const bx1 = this.ox + Math.max(this._tx(x0), this._tx(x1)) + 2;
    const by0 = this.oy + Math.min(this._ty(y0), this._ty(y1)) - 2;
    const by1 = this.oy + Math.max(this._ty(y0), this._ty(y1)) + 2;
    if (additive) gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    else gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(prog.prog);
    gl.uniform4f(prog.u.u_box, bx0, by0, bx1, by1);
    gl.uniform2f(prog.u.u_origin, this.ox, this.oy);
    gl.uniform2f(prog.u.u_flipScale, this.flipX, this.scale);
    gl.uniform1i(prog.u.u_mode, mode);
    gl.uniform1f(prog.u.u_time, t);
    gl.uniform1i(prog.u.u_seed, seed | 0);
    gl.uniform4f(prog.u.u_p0, p0[0], p0[1], p0[2], p0[3]);
    gl.uniform4f(prog.u.u_p1, p1[0], p1[1], p1[2], p1[3]);
    gl.uniform4f(prog.u.u_p2, p2[0], p2[1], p2[2], p2[3]);
    gl.uniform4fv(prog.u.u_C, ramp.flat);
    gl.uniform3fv(prog.u.u_glowCore, ramp.glowCore);
    gl.uniform3fv(prog.u.u_glowMist, ramp.glowMist);
    gl.uniform3fv(prog.u.u_glowSlate, ramp.glowSlate);
    gl.bindVertexArray(st.quadVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  line(x0, y0, x1, y1, col, halfThick = 0.56) {
    this.d2.line(this._tx(x0), this._ty(y0), this._tx(x1), this._ty(y1), col, halfThick * this.scale);
  }
  px(x, y, col) {
    this.d2.px(this._tx(x), this._ty(y), col);
  }
  glow(x, y, r, col, k) {
    this.d2.glow(this._tx(x), this._ty(y), r * this.scale, col, k);
  }
  tri(x0, y0, x1, y1, x2, y2, col) {
    this.d2.tri(this._tx(x0), this._ty(y0), this._tx(x1), this._ty(y1), this._tx(x2), this._ty(y2), col);
  }

  drawColdMistField(cx, cy, rx, ry, t, seed, intensity) {
    if (intensity <= 0.015 || rx < 4 || ry < 4) return;
    this._field(0, cx - rx, cy - ry, cx + rx, cy + ry, t, seed, [cx, cy, rx, ry], [intensity, 0, 0, 0], [0, 0, 0, 0], true);
  }

  drawColdMistLoop(cx, cy, rx, ry, phase, seed, intensity, scrollX = 4, scrollY = 0, period = 12) {
    if (intensity <= 0.015 || rx < 4 || ry < 4) return;
    this._field(1, cx - rx, cy - ry, cx + rx, cy + ry, 0, seed, [cx, cy, rx, ry], [phase, intensity, scrollX, scrollY], [period, 0, 0, 0], true);
  }

  drawRazorIceSpear(bx, by, ang, len, halfW, seed, glint = 0.5, fade = 1) {
    if (len < 3 || halfW < 0.6 || fade <= 0.05) return;
    const ux = Math.cos(ang), uy = Math.sin(ang);
    const ex = bx + ux * len, ey = by + uy * len;
    const pad = Math.ceil(halfW * 1.5 + 3);
    this._field(2, Math.min(bx, ex) - pad, Math.min(by, ey) - pad, Math.max(bx, ex) + pad, Math.max(by, ey) + pad, 0, seed, [bx, by, ux, uy], [len, halfW, glint, fade]);
  }

  drawJaggedIceChunk(bx, by, ang, len, halfW, seed, crackK = 0, fade = 1, isSquall = false, bounds = null) {
    if (len < 6 || halfW < (isSquall ? 2.2 : 2.5) || fade <= 0.05) return;
    const ux = Math.cos(ang), uy = Math.sin(ang);
    const ex = bx + ux * len, ey = by + uy * len;
    const pad = Math.ceil(halfW * 1.6 + 4);
    let x0 = Math.floor(Math.min(bx, ex) - pad);
    let x1 = Math.ceil(Math.max(bx, ex) + pad);
    let y0 = Math.floor(Math.min(by, ey) - pad);
    let y1 = Math.ceil(Math.max(by, ey) + pad);
    if (bounds) {
      x0 = Math.max(bounds[0], x0); x1 = Math.min(bounds[1], x1);
      y0 = Math.max(bounds[2], y0); y1 = Math.min(bounds[3], y1);
    }
    const asym = ((seed % 7) - 3) * 0.08;
    const tipSkew = ((seed % 5) - 2) * 0.14;
    this._field(3, x0, y0, x1, y1, 0, seed, [bx, by, ux, uy], [len, halfW, crackK, fade], [asym, tipSkew, isSquall ? 1 : 0, 0]);
  }

  drawFrostedGlassVeil(cx, cy, side, height, curveX, thick, glintY, seed, fade, isAura = false, bounds = null) {
    if (fade <= 0.04 || height < 8) return;
    let x0 = Math.floor(cx - thick - Math.abs(curveX) - 6);
    let x1 = Math.ceil(cx + thick + Math.abs(curveX) + 6);
    let y0 = Math.floor(cy - height * 0.56 - 4);
    let y1 = Math.ceil(cy + height * 0.56 + 4);
    if (bounds) {
      x0 = Math.max(bounds[0], x0); x1 = Math.min(bounds[1], x1);
      y0 = Math.max(bounds[2], y0); y1 = Math.min(bounds[3], y1);
    }
    this._field(4, x0, y0, x1, y1, 0, seed, [cx, cy, side, height], [curveX, thick, glintY, fade], [isAura ? 1 : 0, 0, 0, 0]);
  }

  drawGlacialCrescent(cx, cy, rx, ry, a0, a1, maxThick, fade) {
    if (fade <= 0.04 || a1 <= a0 + 0.03) return;
    const padX = Math.ceil(rx + maxThick + 4);
    const padY = Math.ceil(ry + maxThick + 4);
    this._field(5, cx - padX, cy - padY, cx + padX, cy + padY, 0, 0, [cx, cy, rx, ry], [a0, a1, maxThick, fade]);
  }

  drawGlacialPolygon(pts, lumBase, spec, fade) {
    if (pts.length < 3 || fade <= 0.04) return;
    const { C } = this.ramp;
    const idx = octoIdx(clamp((lumBase + spec * 0.36) * fade, 0.08, 0.96));
    const emit = spec > 0.25 ? clamp(spec * 0.44 * fade, 0, 0.44) : (idx <= 2 ? 0.14 * fade : 0);
    const base = C[idx];
    const emC = C[Math.max(0, idx - 1)];
    const col = emit > 0.02
      ? [base[0] + emC[0] * emit * 0.42, base[1] + emC[1] * emit * 0.42, base[2] + emC[2] * emit * 0.42]
      : base;
    for (let i = 1; i < pts.length - 1; i++) {
      this.tri(pts[0][0], pts[0][1], pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1], col);
    }
  }

  drawGlassSliver(x, y, ang, tumble, len, wid, life01) {
    if (life01 <= 0.04 || len < 1.5) return;
    const { C } = this.ramp;
    const L = len * (0.52 + 0.48 * life01);
    const fAbs = Math.max(0.24, Math.abs(Math.cos(tumble)));
    const W = wid * fAbs * (0.55 + 0.45 * life01);
    const spec = Math.pow(Math.abs(Math.sin(tumble)), 3.5);
    const ux = Math.cos(ang), uy = Math.sin(ang);
    const nx = -uy, ny = ux;
    const x0 = x + ux * L * 0.65, y0 = y + uy * L * 0.65;
    const x1 = x - ux * L * 0.45 + nx * W, y1 = y - uy * L * 0.45 + ny * W;
    const x2 = x - ux * L * 0.30 - nx * W * 0.72, y2 = y - uy * L * 0.30 - ny * W * 0.72;
    const area = (x1 - x0) * (y2 - y0) - (y1 - y0) * (x2 - x0);
    if (Math.abs(area) < 0.2) {
      this.line(x0, y0, x1, y1, spec > 0.4 ? C[0] : C[2]);
      if (spec > 0.5) this.glow(x, y, 5, C[1], 0.38 * spec * life01);
      return;
    }
    const bodyIdx = octoIdx(clamp((0.36 + 0.30 * fAbs + 0.42 * spec) * life01, 0.14, 1.0));
    const emit = (0.14 + 0.48 * spec) * life01;
    const base = C[bodyIdx], emC = C[Math.max(0, bodyIdx - 1)];
    const col = emit > 0.04
      ? [base[0] + emC[0] * emit * 0.42, base[1] + emC[1] * emit * 0.42, base[2] + emC[2] * emit * 0.42]
      : base;
    this.tri(x0, y0, x1, y1, x2, y2, col);
    this.line(x0, y0, x1, y1, C[octoIdx(clamp((0.78 + 0.24 * spec) * life01, 0.28, 1.0))]);
    if (spec > 0.55) this.glow(x, y, L * 1.1 + 3, C[1], 0.38 * spec * life01);
  }

  drawBrokenIceBit(cx, cy, size, rot, life01) {
    if (life01 <= 0.05 || size < 1.8) return;
    const { C } = this.ramp;
    const s = size * (0.6 + 0.4 * life01);
    const c = Math.cos(rot), sn = Math.sin(rot);
    const pt = (lx, ly) => [cx + lx * c - ly * sn, cy + lx * sn + ly * c];
    const p0 = pt(s * 0.9, -s * 0.3);
    const p1 = pt(-s * 0.2, -s * 0.85);
    const p2 = pt(-s * 0.9, s * 0.25);
    const p3 = pt(s * 0.35, s * 0.78);
    const litCol = C[octoIdx(clamp(0.72 * life01, 0.22, 0.95))];
    const shdCol = C[octoIdx(clamp(0.28 * life01, 0.10, 0.70))];
    this.tri(p0[0], p0[1], p1[0], p1[1], p2[0], p2[1], litCol);
    this.tri(p0[0], p0[1], p2[0], p2[1], p3[0], p3[1], shdCol);
    this.line(p0[0], p0[1], p1[0], p1[1], C[0]);
  }

  drawIceDustSpeck(x, y, vx, vy, heat, isStar, twinkle = 1) {
    if (heat <= 0.04 || twinkle <= 0.12) return;
    const { C } = this.ramp;
    const inten = clamp(heat * twinkle, 0, 1);
    if (isStar && inten > 0.35) {
      const arm = inten > 0.72 ? 2 : 1;
      this.px(x, y, C[0]);
      for (let d = 1; d <= arm; d++) {
        const col = d === 1 ? C[1] : C[3];
        this.px(x - d, y, col); this.px(x + d, y, col);
        this.px(x, y - d, col); this.px(x, y + d, col);
      }
      this.glow(x, y, 5.5 + arm * 1.8, C[2], 0.44 * inten);
      return;
    }
    const sp = Math.hypot(vx, vy);
    if (sp > 55) {
      const len = clamp(sp * 0.024, 1.2, 5.5);
      this.line(x - (vx / sp) * len, y - (vy / sp) * len, x, y, C[3]);
    }
    this.px(x, y, inten > 0.62 ? C[0] : inten > 0.32 ? C[2] : C[4]);
    this.glow(x, y, 3.6, C[2], 0.30 * inten);
  }

  drawGlacialFlashRays(cx, cy, maxR, intensity, seed) {
    if (intensity <= 0.05) return;
    const { C, glowCore, glowMist } = this.ramp;
    const rays = 14;
    for (let i = 0; i < rays; i++) {
      const r = rng(seed, i);
      const ang = (i / rays) * TAU + r.range(-0.14, 0.14);
      const len = maxR * r.range(0.42, 1.06) * intensity;
      const x1 = cx + Math.cos(ang) * len;
      const y1 = cy + Math.sin(ang) * len * 0.78;
      this.line(cx, cy, lerp(cx, x1, 0.55), lerp(cy, y1, 0.55), C[0]);
      this.line(lerp(cx, x1, 0.50), lerp(cy, y1, 0.50), x1, y1, C[2]);
    }
    this.glow(cx, cy, maxR * 0.95, glowCore, 0.58 * intensity);
    this.glow(cx, cy, maxR * 1.35, glowMist, 0.40 * intensity);
  }

  drawFrostDiamondSigil(cx, cy, rad, rot, fade) {
    if (fade <= 0.04 || rad < 3) return;
    const { C, glowSlate, glowMist } = this.ramp;
    const rx = rad * 0.72, ry = rad * 1.05;
    const c0 = Math.cos(rot), s0 = Math.sin(rot);
    const pt = (lx, ly) => [cx + lx * c0 - ly * s0, cy + lx * s0 + ly * c0];
    const outer = [pt(0, -ry), pt(rx, 0), pt(0, ry), pt(-rx, 0)];
    const inner = [pt(0, -ry * 0.52), pt(rx * 0.52, 0), pt(0, ry * 0.52), pt(-rx * 0.52, 0)];
    for (let i = 0; i < 4; i++) {
      const a = outer[i], b = outer[(i + 1) % 4];
      this.line(a[0], a[1], b[0], b[1], i % 2 === 0 ? C[1] : C[4]);
      const ia = inner[i], ib = inner[(i + 1) % 4];
      this.line(ia[0], ia[1], ib[0], ib[1], C[2]);
      const vx = a[0] - cx, vy = a[1] - cy;
      this.line(a[0], a[1], a[0] + vx * 0.24, a[1] + vy * 0.24, C[0]);
    }
    this.glow(cx, cy, rad * 1.15, glowSlate, 0.28 * fade);
    this.glow(cx, cy, rad * 0.62, glowMist, 0.34 * fade);
  }

  flush() { this.d2.flushAll(); }
}

function iceLighting(L, t, dur, side, peaks, rgb = [0.64, 0.92, 1.00]) {
  if (t < 0 || t >= dur) return null;
  const endFade = 1 - smooth(dur * 0.76, dur, t);
  if (endFade <= 0.01) return null;
  const startIn = smooth(0, 0.12, t);
  let flash = 0;
  for (let i = 0; i < peaks.length; i++) {
    flash = Math.max(flash, Math.exp(-Math.pow((t - peaks[i]) / 0.12, 2)));
  }
  return {
    dimBoost: 0.16 * startIn * endFade,
    mood: {
      tint: [rgb[0] * 0.60, rgb[1] * 0.68, rgb[2] * 0.78],
      dimBoost: 0.16 * startIn * endFade,
      side,
      x: L.tx,
      y: clamp((L.ty - 24) * (214 / 270), 64, 178),
      radius: 175,
      strength: clamp((0.18 + 0.20 * flash) * startIn * endFade, 0, 0.38),
      skyFlash: flash * 0.16,
    },
    floorLights: [{
      x: L.tx, y: L.ty + 2, radius: 0.34,
      r: rgb[0], g: rgb[1], b: rgb[2],
      power: clamp((0.30 + 0.44 * flash) * startIn * endFade, 0, 0.78),
    }],
    elementLight: {
      x: L.tx, y: L.ty - 26, radius: 175,
      intensity: clamp((0.42 + 0.50 * flash) * startIn * endFade, 0, 1.0),
      flash: flash * 0.22,
      flicker: 0.96 + 0.04 * Math.sin(t * 16),
      rimColor: [Math.round(rgb[0] * 255), Math.round(rgb[1] * 255), Math.round(rgb[2] * 255)],
      coreColor: [215, 246, 255],
      tintColor: [148, 212, 238],
    },
  };
}

// ============================================================================
// 1. BLIZZARA / FROST SHATTER (`frost-shard-dart`, 1.45s) — Exact 1:1 Port
// ============================================================================
function renderFrostShardDart(ctx, L, t) {
  const BOUNDS = [-86, 85, -106, 38];
  const T_HIT = 0.30, T_SHATTER = 0.56, T_END = 1.40;
  const TX = -4, TY = -24, SX = 60, SY = -68;
  const FLIGHT_ANG = Math.atan2(TY - SY, TX - SX);
  const endFade = 1 - smooth(1.04, T_END, t);
  if (endFade <= 0.01) return;

  const ramp = resolveOctoIceRamp(L.fx);
  const { C, glowSlate, glowMist } = ramp;
  const S = ((L.seed ?? 19) | 0) * 31;
  const b = new OctoIceBatch(ctx.st, ctx.passes, L.tx + (L.fx?.ox ?? 0), L.ty + (L.fx?.oy ?? 0), ramp, L.fx?.flip ? -1 : 1, L.fx?.scale ?? 1);
  const [minX, maxX, minY, maxY] = BOUNDS;
  const inBounds = (x, y, pad = 3) => x >= minX + pad && x <= maxX - pad && y >= minY + pad && y <= maxY - pad;
  const ux = Math.cos(FLIGHT_ANG), uy = Math.sin(FLIGHT_ANG);
  const nx = -uy, ny = ux;

  // 1. Glacial Diamond Conjuration Sigil upper-right (0.00 - 0.38s)
  const sigilIn = ease.outBack(seg(t, 0.0, 0.12));
  const sigilOut = 1 - smooth(0.24, 0.42, t);
  const sigilFade = sigilIn * sigilOut;
  if (sigilFade > 0.03) {
    b.drawColdMistField(SX - 4, SY + 4, 24, 22, t, S + 3, 0.26 * sigilFade);
    b.drawFrostDiamondSigil(SX, SY, 17 * sigilIn, FLIGHT_ANG + Math.PI * 0.5, sigilFade);
  }

  // 2. Three staggered faceted crystal spears conjuring & snap-firing into the target
  const spears = [
    [0.02, 0.16, 0.26, -12, 34, 3.4, 11],
    [0.04, 0.20, 0.30,  11, 32, 3.2, 23],
    [0.00, 0.18, 0.30,   0, 50, 5.8,  5],
  ];
  for (const [born, fireT, hitT, lat, maxLen, hw, soff] of spears) {
    const formU = seg(t, born, fireT);
    if (formU <= 0) continue;
    const vis = smooth(born, born + 0.07, t) * (1 - smooth(hitT + 0.02, hitT + 0.09, t));
    if (vis <= 0.02) continue;

    const flyU = ease.inQuad(seg(t, fireT, hitT));
    const grow = ease.outCubic(formU);
    const len = lerp(12, maxLen, grow);
    const startX = SX + nx * lat - ux * (lat === 0 ? 4 : 10);
    const startY = SY + ny * lat - uy * (lat === 0 ? 4 : 10);
    const endX = TX + nx * (lat * 0.35);
    const endY = TY + ny * (lat * 0.35);
    const tipX = lerp(startX + ux * 10, endX, flyU);
    const tipY = lerp(startY + uy * 10, endY, flyU);
    const baseX = tipX - ux * len;
    const baseY = tipY - uy * len;

    if (flyU > 0.05) {
      const trLen = (lat === 0 ? 36 : 24) * flyU;
      const ax = clamp(baseX, minX + 4, maxX - 4);
      const ay = clamp(baseY, minY + 4, maxY - 4);
      const bx = clamp(baseX - ux * trLen, minX + 4, maxX - 4);
      const by = clamp(baseY - uy * trLen, minY + 4, maxY - 4);
      b.line(ax, ay, bx, by, C[3]);
      b.line(
        clamp(ax + nx * 2.2, minX + 4, maxX - 4), clamp(ay + ny * 2.2, minY + 4, maxY - 4),
        clamp(bx + nx * 2.2, minX + 4, maxX - 4), clamp(by + ny * 2.2, minY + 4, maxY - 4),
        C[5]
      );
      if (inBounds(baseX, baseY, 10)) b.glow(baseX, baseY, 9, glowSlate, 0.26 * vis);
    }

    b.drawRazorIceSpear(baseX, baseY, FLIGHT_ANG, len, hw, S + soff, clamp(0.28 + flyU * 0.58, 0.2, 0.9), vis);
  }

  // 3. Impaled 3-fang glacial crystal cluster gripping the strike zone (0.28 - 0.72s)
  const hitAge = t - T_HIT;
  if (hitAge >= -0.02) {
    const a = Math.max(0, hitAge);
    const mistEnv = smooth(0.0, 0.08, a) * (1 - smooth(0.34, 0.96, a)) * endFade;
    if (mistEnv > 0.02) {
      const ex = ease.outCubic(clamp(a / 0.50, 0, 1));
      b.drawColdMistField(TX - 2, TY + 6, lerp(16, 42, ex), lerp(12, 26, ex), t, S + 41, 0.26 * mistEnv);
    }

    const arcU = seg(a, 0.0, 0.28);
    if (arcU > 0 && arcU < 1) {
      const rGrow = ease.outExpo(arcU);
      const rFade = 1 - smooth(0.42, 1.0, arcU);
      b.drawGlacialCrescent(TX, TY, lerp(10, 34, rGrow), lerp(9, 26, rGrow), FLIGHT_ANG - 1.55, FLIGHT_ANG + 1.55, 3.2, rFade * 0.88);
      b.drawGlacialCrescent(TX, TY, lerp(8, 24, rGrow), lerp(7, 18, rGrow), FLIGHT_ANG + Math.PI - 1.1, FLIGHT_ANG + Math.PI + 1.1, 2.4, rFade * 0.65);
    }

    const impaleGrow = ease.outBack(seg(t, T_HIT - 0.02, T_HIT + 0.09));
    const shatterOut = 1 - smooth(T_SHATTER - 0.04, T_SHATTER + 0.10, t);
    const clusterVis = impaleGrow * shatterOut;
    if (clusterVis > 0.04) {
      const bScale = 0.72 + 0.28 * impaleGrow;
      const basePolyL = [
        [TX - 10 * bScale, TY + 10 * bScale],
        [TX - 16 * bScale, TY - 2 * bScale],
        [TX - 2 * bScale, TY - 8 * bScale],
        [TX + 2 * bScale, TY + 8 * bScale],
      ];
      const basePolyR = [
        [TX + 2 * bScale, TY + 8 * bScale],
        [TX - 2 * bScale, TY - 8 * bScale],
        [TX + 12 * bScale, TY - 4 * bScale],
        [TX + 14 * bScale, TY + 9 * bScale],
      ];
      b.drawGlacialPolygon(basePolyL, 0.24, 0.10, clusterVis);
      b.drawGlacialPolygon(basePolyR, 0.56, 0.28, clusterVis);

      const fangs = [
        [TX + 6, TY - 4, FLIGHT_ANG - 0.28, 30 * impaleGrow, 3.8, 71],
        [TX + 4, TY + 2, FLIGHT_ANG + 0.32, 26 * impaleGrow, 3.4, 79],
        [TX - 6, TY + 4, FLIGHT_ANG + Math.PI - 0.35, 22 * impaleGrow, 3.2, 83],
        [TX + 10, TY - 6, FLIGHT_ANG + 0.02, 42 * impaleGrow, 5.2, 89],
      ];
      for (const [fx, fy, ang, len, hw, fseed] of fangs) {
        b.drawRazorIceSpear(fx, fy, ang, len, hw, S + fseed, 0.62, clusterVis);
      }

      const spPulse = Math.exp(-Math.pow((a - 0.04) / 0.09, 2)) + 0.55 * Math.exp(-Math.pow((t - T_SHATTER) / 0.06, 2));
      if (spPulse > 0.08) {
        const arm = 12 * clamp(spPulse, 0, 1.1);
        b.line(TX - arm, TY, TX + arm, TY, C[0]);
        b.line(TX, TY - arm * 0.78, TX, TY + arm * 0.78, C[1]);
        b.glow(TX, TY, 14, glowMist, 0.34 * clamp(spPulse, 0, 1));
      }
    }

    // 4. 24 bold spinning glass-ice shatter slivers
    for (let i = 0; i < 24; i++) {
      const r = rng(S + 131, i);
      const isSecondWave = i >= 10;
      const t0 = (isSecondWave ? T_SHATTER : T_HIT) + r.range(0.0, 0.06);
      const age = t - t0;
      const life = r.range(0.42, 0.80);
      if (age <= 0 || age >= life) continue;
      const u = age / life;
      const ang = isSecondWave ? r.range(0, TAU) : (FLIGHT_ANG + r.range(-1.35, 1.35));
      const spd = r.range(36, 98);
      const drag = (1 - Math.exp(-age * 2.8)) / 2.8;
      const x = TX + Math.cos(ang) * spd * drag * 1.25 + r.range(-6, 6);
      const y = TY + Math.sin(ang) * spd * drag * 1.15 + 56 * age * age + r.range(-6, 6);
      if (!inBounds(x, y, 5)) continue;
      const life01 = (1 - smooth(0.56, 1.0, u)) * endFade;
      const tumble = r.range(0, TAU) + age * r.range(10, 19) * r.sign();
      b.drawGlassSliver(x, y, ang + age * r.range(-2.5, 2.5), tumble, r.range(5.2, 10.5), r.range(2.0, 3.6), life01);
    }

    // 5. 24 crisp sparkling frost-dust specks & micro-stars
    for (let i = 0; i < 24; i++) {
      const r = rng(S + 241, i);
      const t0 = T_HIT + r.range(0.0, 0.28);
      const age = t - t0;
      const life = r.range(0.38, 0.88);
      if (age <= 0 || age >= life) continue;
      const u = age / life;
      const ang = r.range(0, TAU);
      const spd = r.range(20, 66);
      const vx = Math.cos(ang) * spd * Math.exp(-age * 2.0);
      const vy = Math.sin(ang) * spd * Math.exp(-age * 2.0) - 12;
      const x = TX + Math.cos(ang) * spd * (1 - Math.exp(-age * 2.0)) * 0.56 + r.range(-10, 10);
      const y = TY + Math.sin(ang) * spd * (1 - Math.exp(-age * 2.0)) * 0.46 - 10 * age + r.range(-8, 12);
      if (!inBounds(x, y, 4)) continue;
      const heat = smooth(0, 0.10, u) * (1 - smooth(0.55, 1.0, u)) * endFade;
      const twinkle = 0.55 + 0.45 * Math.sin(t * r.range(18, 30) + i * 3.1);
      b.drawIceDustSpeck(x, y, vx, vy, heat, i % 3 === 0, twinkle);
    }
  }

  b.flush();
}

// ============================================================================
// 2. ICE BARRIER (`ice-barrier-buff`, 1.45s) — Exact 1:1 Port (Open Center!)
// ============================================================================
function renderIceBarrierBuff(ctx, L, t) {
  const B = [-66, 65, -120, 22];
  const inB = (x, y, pad = 4) => x >= B[0] + pad && x <= B[1] - pad && y >= B[2] + pad && y <= B[3] - pad;
  const endFade = 1 - smooth(1.06, 1.42, t);
  if (endFade <= 0.01) return;

  const ramp = resolveOctoIceRamp(L.fx);
  const { C, glowCore, glowMist } = ramp;
  const S = ((L.seed ?? 311) | 0) * 37;
  const b = new OctoIceBatch(ctx.st, ctx.passes, L.tx + (L.fx?.ox ?? 0), L.ty + (L.fx?.oy ?? 0), ramp, L.fx?.flip ? -1 : 1, L.fx?.scale ?? 1);

  const mistEnv = smooth(0.00, 0.14, t) * (1 - smooth(0.88, 1.38, t));
  const veilIn = ease.outBack(seg(t, 0.14, 0.48), 0.25);
  const veilFade = smooth(0.10, 0.24, t) * (1 - smooth(0.92, 1.36, t));
  const lockPulse = Math.sin(clamp(seg(t, 0.42, 0.68), 0, 1) * Math.PI);

  // 1. Silky Silver-Mint Cold Mist & Hairline Ground Frost Fractures
  if (mistEnv > 0.02) {
    const rx = lerp(18, 44, ease.outCubic(seg(t, 0.00, 0.52)));
    b.drawColdMistField(0, 2, rx, rx * 0.34, t, S + 7, 0.34 * mistEnv);

    const fGrow = ease.outExpo(seg(t, 0.00, 0.44));
    for (let i = 0; i < 8; i++) {
      const r = rng(S + 131, i);
      const a = (i / 8) * TAU + r.range(-0.22, 0.22);
      const len = r.range(18, 36) * fGrow;
      const mx = Math.cos(a) * len * 0.54;
      const my = 3 + Math.sin(a) * len * 0.54 * 0.32;
      const ex = Math.cos(a) * len;
      const ey = 3 + Math.sin(a) * len * 0.32;
      b.line(Math.cos(a) * 8, 3 + Math.sin(a) * 2.5, mx, my, mistEnv > 0.45 ? C[1] : C[3]);
      b.line(mx, my, ex, ey, C[4]);
      const ba = a + r.sign() * 0.62;
      b.line(mx, my, mx + Math.cos(ba) * len * 0.28, my + Math.sin(ba) * len * 0.09, C[3]);
    }
  }

  // 2. Twin Spiraling Razor Frost-Wind Crescents Rising Around the Hero
  const swirlU = seg(t, 0.02, 0.86);
  if (swirlU > 0 && swirlU < 1) {
    const swFade = smooth(0.0, 0.16, swirlU) * (1 - smooth(0.62, 1.0, swirlU));
    const yRise = lerp(2, -58, ease.outQuad(swirlU));
    const rSwirl = lerp(36, 24, ease.outCubic(swirlU));
    const aBase = swirlU * TAU * 1.45;
    b.drawGlacialCrescent(0, yRise, rSwirl, rSwirl * 0.36, aBase, aBase + 1.95, 2.8, swFade * 0.84);
    b.drawGlacialCrescent(0, yRise + 12, rSwirl * 0.88, rSwirl * 0.32, aBase + Math.PI, aBase + Math.PI + 1.75, 2.2, swFade * 0.68);
  }

  // 3. Sculpted Concave Frosted Crystal-Glass Guard Veils (Open Center!)
  if (veilFade > 0.04) {
    const pull = clamp(veilIn, 0, 1.05);
    const glintY = lerp(1.1, -1.1, seg(t, 0.24, 0.96));
    const fx = lerp(-34, -20, pull);
    b.drawFrostedGlassVeil(fx, -30, -1, 48 * pull, 9.5, 4.4, glintY, S + 211, veilFade, false, B);
    const rx = lerp(34, 21, pull);
    b.drawFrostedGlassVeil(rx, -32, 1, 40 * pull, 8.0, 3.4, -glintY * 0.8, S + 263, veilFade * 0.84, false, B);

    if (lockPulse > 0.06) {
      const rLock = lerp(20, 36, seg(t, 0.42, 0.68));
      b.drawGlacialCrescent(0, -30, rLock, rLock * 0.80, -0.95, 0.95, 2.4, lockPulse * 0.78);
      b.drawGlacialCrescent(0, -30, rLock, rLock * 0.80, Math.PI - 0.95, Math.PI + 0.95, 2.4, lockPulse * 0.78);
      b.glow(fx - 6, -32, 16, glowCore, 0.34 * lockPulse);
      b.glow(rx + 6, -32, 14, glowMist, 0.28 * lockPulse);
    }
  }

  // 4. Delicate Orbiting Micro Glass Slivers & Glittering Silver Ice Dust
  for (let i = 0; i < 12; i++) {
    const r = rng(S + 349, i);
    const t0 = 0.24 + r.range(0.0, 0.42);
    const age = t - t0;
    const life = r.range(0.42, 0.68);
    if (age <= 0 || age >= life) continue;
    const u = age / life;
    const ang = r.range(0, TAU) + age * 3.8;
    const rad = lerp(22, 34, u);
    const x = Math.cos(ang) * rad;
    const y = -28 + Math.sin(ang) * 14 - age * 28;
    if (!inB(x, y, 6)) continue;
    b.drawGlassSliver(x, y, ang + Math.PI * 0.5, age * 14, r.range(3.6, 6.2), r.range(1.2, 2.2), Math.sin(u * Math.PI) * endFade);
  }

  for (let i = 0; i < 28; i++) {
    const r = rng(S + 419, i);
    const t0 = r.range(0.06, 0.76);
    const age = t - t0;
    const life = r.range(0.44, 0.64);
    if (age <= 0 || age >= life) continue;
    const u = age / life;
    const ang = r.range(0, TAU) + age * 2.0;
    const rad = r.range(14, 34);
    const x = Math.cos(ang) * rad;
    const y = r.range(-6, 4) - age * r.range(36, 68);
    if (!inB(x, y, 4)) continue;
    const heat = smooth(0, 0.14, u) * (1 - smooth(0.55, 1.0, u)) * endFade;
    const twinkle = 0.55 + 0.45 * Math.sin(t * 24 + i * 2.7);
    b.drawIceDustSpeck(x, y, Math.cos(ang) * 8, -48, heat, i % 3 === 0, twinkle);
  }

  b.flush();
}

// ============================================================================
// 3. FROST SHARD / RIME SHATTER (`rime-shatter-cast`, 2.55s) — Exact 1:1 Port
// ============================================================================
function renderRimeShatterCast(ctx, L, t) {
  const ERUPT_T = 0.36, SHATTER_T = 1.06, END_T = 2.45;
  const B = [-94, 93, -124, 36];
  const endFade = 1 - smooth(1.94, END_T, t);
  if (endFade <= 0.01) return;

  const ramp = resolveOctoIceRamp(L.fx);
  const { C } = ramp;
  const S = ((L.seed ?? 29) | 0) * 31;
  const b = new OctoIceBatch(ctx.st, ctx.passes, L.tx + (L.fx?.ox ?? 0), L.ty + (L.fx?.oy ?? 0), ramp, L.fx?.flip ? -1 : 1, L.fx?.scale ?? 1);

  const chargeU = seg(t, 0.0, ERUPT_T);
  const eruptFlash = Math.exp(-Math.pow((t - (ERUPT_T + 0.04)) / 0.11, 2));
  const shatterFlash = Math.exp(-Math.pow((t - (SHATTER_T + 0.04)) / 0.12, 2));
  const crackK = smooth(0.64, SHATTER_T - 0.02, t) * (1 - smooth(SHATTER_T - 0.02, SHATTER_T + 0.10, t));

  // 1. Billowing Sub-Zero Silver-Slate Frost Vapor Focused Around Target
  if (t >= 0.04) {
    const mistGrow = ease.outCubic(seg(t, 0.06, 0.88));
    const mistAlpha =
      smooth(0.04, 0.26, t) *
      (0.26 + 0.36 * eruptFlash + 0.28 * shatterFlash + 0.20 * (1 - smooth(1.22, 2.30, t))) *
      endFade;
    b.drawColdMistField(-2, -2, lerp(20, 56, mistGrow), lerp(10, 22, mistGrow), t, S + 11, mistAlpha);

    if (t >= ERUPT_T - 0.04 && t < 2.02) {
      const plumeU = seg(t, ERUPT_T - 0.04, 1.30);
      const plumeAlpha =
        smooth(ERUPT_T - 0.04, ERUPT_T + 0.12, t) *
        (1 - smooth(1.12, 2.02, t)) *
        (0.36 + 0.24 * eruptFlash + 0.18 * shatterFlash);
      b.drawColdMistField(2, -34, lerp(22, 52, ease.outQuad(plumeU)), lerp(22, 52, ease.outQuad(plumeU)), t, S + 73, plumeAlpha);
    }
  }

  // 2. Crooked Asymmetric Ground Frost Fractures
  if (t >= 0.04 && t < 1.92) {
    const fGrow = ease.outExpo(seg(t, 0.04, 0.52));
    const fFade = 1 - smooth(1.14, 1.88, t);
    for (let i = 0; i < 9; i++) {
      const r = rng(S + 199, i);
      const a = (i / 9) * TAU + r.range(-0.32, 0.32);
      const len = r.range(18, 46) * fGrow;
      const mx = Math.cos(a) * len * 0.48 + r.range(-5, 5);
      const my = Math.sin(a) * len * 0.48 * 0.34 + r.range(-2, 2);
      const ex = Math.cos(a) * len + r.range(-4, 4);
      const ey = Math.sin(a) * len * 0.34;
      b.line(0, 2, mx, 2 + my, fFade > 0.5 ? C[1] : C[4]);
      b.line(mx, 2 + my, ex, 2 + ey, fFade > 0.5 ? C[3] : C[6]);
      if (len > 16) {
        const ba = a + r.sign() * r.range(0.45, 0.82);
        const bl = len * 0.34;
        b.line(mx, 2 + my, mx + Math.cos(ba) * bl, 2 + my + Math.sin(ba) * bl * 0.34, C[4]);
      }
    }
  }

  // 3. Pre-Freeze Whipping Frost-Wind Vortex Crescents (0.00 - 0.44s)
  if (t < ERUPT_T + 0.14) {
    const vU = seg(t, 0.0, ERUPT_T + 0.12);
    const vFade = smooth(0.0, 0.14, vU) * (1 - smooth(0.68, 1.0, vU));
    const vr = lerp(46, 16, ease.inQuad(vU));
    const va = vU * TAU * 1.35;
    b.drawGlacialCrescent(0, -24, vr, vr * 0.46, va, va + 2.0, 3.0, vFade * 0.85);
    b.drawGlacialCrescent(0, -32, vr * 0.84, vr * 0.40, va + Math.PI + 0.4, va + Math.PI + 2.1, 2.2, vFade * 0.72);
    for (let i = 0; i < 14; i++) {
      const r = rng(S + 307, i);
      const a = (i / 14) * TAU + r.range(-0.24, 0.24);
      const d = lerp(r.range(34, 58), 4, ease.inCubic(chargeU));
      b.drawIceDustSpeck(Math.cos(a) * d, -22 + Math.sin(a) * d * 0.70, -Math.cos(a) * 140, -Math.sin(a) * 100, vFade, i % 3 === 0, 1);
    }
  }

  // 4. MULTI-SCALE ASYMMETRIC GLACIAL CLUSTER (Chunks + Varied Fangs + Wrapping Wind!)
  if (t >= ERUPT_T - 0.02 && t < SHATTER_T + 0.14) {
    const holdFade = 1 - smooth(SHATTER_T - 0.04, SHATTER_T + 0.14, t);
    const shiver = t > SHATTER_T - 0.24 ? Math.sin(t * 98) * 1.4 * seg(t, SHATTER_T - 0.24, SHATTER_T) : 0;
    const popOut = smooth(SHATTER_T - 0.06, SHATTER_T + 0.12, t) * 8;
    const glintSweep = wrap((t - ERUPT_T) * 1.45, 1.3) - 0.1;

    // 4A. Back-layer dark-refracted tall crooked fangs
    const backFangs = [
      { bx: -14, by: 2, ang: -1.86, len: 68, hw: 4.4, delay: 0.02, sd: 17 },
      { bx:  10, by: 4, ang: -1.24, len: 56, hw: 3.8, delay: 0.06, sd: 31 },
      { bx:  -3, by: 0, ang: -1.64, len: 86, hw: 5.8, delay: 0.00, sd: 47 },
    ];
    for (const sp of backFangs) {
      const gU = seg(t, ERUPT_T + sp.delay, ERUPT_T + sp.delay + 0.14);
      if (gU <= 0) continue;
      const curLen = sp.len * ease.outBack(gU, 0.35);
      b.drawRazorIceSpear(
        sp.bx + shiver + Math.cos(sp.ang) * popOut, sp.by + Math.sin(sp.ang) * popOut,
        sp.ang, curLen, sp.hw, S + sp.sd, glintSweep, holdFade * 0.86
      );
    }

    // 4B. Five HEAVY JAGGED BROKEN GLACIER CHUNKS
    const chunks = [
      { bx: -20, by: 6, ang: -2.08, len: 34, hw: 8.8, delay: 0.03, sd: 101 },
      { bx:  22, by: 5, ang: -1.04, len: 38, hw: 9.2, delay: 0.05, sd: 113 },
      { bx: -10, by: 7, ang: -1.72, len: 54, hw: 10.8, delay: 0.01, sd: 127 },
      { bx:  11, by: 8, ang: -1.38, len: 64, hw: 12.2, delay: 0.04, sd: 139 },
      { bx:  -2, by: 9, ang: -1.52, len: 30, hw: 9.6, delay: 0.07, sd: 151 },
    ];
    for (const ch of chunks) {
      const gU = seg(t, ERUPT_T + ch.delay, ERUPT_T + ch.delay + 0.15);
      if (gU <= 0) continue;
      const curLen = ch.len * ease.outBack(gU, 0.25);
      b.drawJaggedIceChunk(
        ch.bx + shiver + Math.cos(ch.ang) * popOut * 0.85, ch.by + Math.sin(ch.ang) * popOut * 0.85,
        ch.ang, curLen, ch.hw, S + ch.sd, crackK, holdFade, false, B
      );
    }

    // 4C. Six WILD ASYMMETRIC FOREGROUND SPLINTERS & CROSS-SLASHING ICE SHARDS
    const wildSplinters = [
      { bx: -24, by: -6, ang: -2.42, len: 28, hw: 2.4, delay: 0.08, sd: 211 },
      { bx:  24, by: -10, ang: -0.68, len: 32, hw: 2.6, delay: 0.09, sd: 223 },
      { bx: -16, by: -26, ang: -0.52, len: 38, hw: 2.8, delay: 0.11, sd: 239 },
      { bx:  18, by: -32, ang: -2.58, len: 34, hw: 2.5, delay: 0.12, sd: 251 },
      { bx:   6, by: 4, ang: -1.46, len: 76, hw: 4.2, delay: 0.04, sd: 263 },
      { bx: -11, by: 5, ang: -1.96, len: 46, hw: 3.1, delay: 0.06, sd: 277 },
    ];
    for (const sp of wildSplinters) {
      const gU = seg(t, ERUPT_T + sp.delay, ERUPT_T + sp.delay + 0.12);
      if (gU <= 0) continue;
      const curLen = sp.len * ease.outBack(gU, 0.40);
      b.drawRazorIceSpear(
        sp.bx + shiver + Math.cos(sp.ang) * popOut * 1.1, sp.by + Math.sin(sp.ang) * popOut * 1.1,
        sp.ang, curLen, sp.hw, S + sp.sd, glintSweep, holdFade * 1.02
      );
    }

    // 4D. Whipping Asymmetric Frost-Wind Crescents Orbiting Around the Encased Crystal Mass
    const orbitU = seg(t, ERUPT_T, SHATTER_T + 0.08);
    if (orbitU > 0 && orbitU < 1) {
      const oa = orbitU * TAU * 1.8;
      b.drawGlacialCrescent(0, -28, 34, 15, oa, oa + 1.85, 3.0, holdFade * 0.78);
      b.drawGlacialCrescent(0, -44, 26, 11, -oa + 1.1, -oa + 2.7, 2.2, holdFade * 0.62);
    }
  }

  // 5. CHAOTIC MULTI-SCALE SHATTER (Chunky Broken Blocks + Shear Shockwave!)
  if (t >= SHATTER_T - 0.02) {
    const shU = seg(t, SHATTER_T - 0.02, SHATTER_T + 0.34);
    if (shU > 0 && shU < 1) {
      const sr = lerp(14, 62, ease.outExpo(shU));
      const sf = 1 - smooth(0.36, 1.0, shU);
      b.drawGlacialCrescent(0, -30, sr, sr * 0.68, -1.5, 1.3, 3.4, sf * 0.90);
      b.drawGlacialCrescent(0, -30, sr * 0.88, sr * 0.58, Math.PI - 1.2, Math.PI + 1.4, 2.6, sf * 0.76);
    }

    for (let i = 0; i < 14; i++) {
      const r = rng(S + 557, i);
      const born = SHATTER_T + r.range(-0.02, 0.06);
      const age = t - born;
      const life = r.range(0.46, 0.84);
      if (age < 0 || age > life) continue;
      const k = 1 - age / life;
      const ang = r.range(-Math.PI * 0.92, -0.08);
      const spd = r.range(48, 128);
      const drag = 2.4;
      const tr = spd * (1 - Math.exp(-age * drag)) / drag;
      const px = r.range(-16, 16) + Math.cos(ang) * tr;
      const rawY = -24 + r.range(-14, 12) + Math.sin(ang) * tr + 150 * age * age;
      const floorY = 6 + r.range(0, 12);
      const py = rawY > floorY ? floorY - Math.abs(rawY - floorY) * 0.28 : rawY;
      if (px < B[0] + 6 || px > B[1] - 6 || py < B[2] + 6 || py > B[3] - 4) continue;
      b.drawBrokenIceBit(px, py, r.range(3.2, 6.2), r.range(0, TAU) + age * r.range(6, 13) * r.sign(), k * endFade);
    }
  }

  // 48 Spinning Razor Glass-Ice Slivers
  if (t >= ERUPT_T + 0.04) {
    for (let i = 0; i < 48; i++) {
      const r = rng(S + 643, i);
      const isMainShatter = i >= 14;
      const born = isMainShatter ? SHATTER_T + r.range(-0.04, 0.10) : ERUPT_T + r.range(0.02, 0.14);
      const life = r.range(0.46, 0.94);
      const age = t - born;
      if (age < 0 || age > life) continue;
      const k = 1 - age / life;
      const ang = r.range(-Math.PI * 0.94, 0.10);
      const startR = isMainShatter ? r.range(6, 32) : r.range(4, 14);
      const spd = isMainShatter ? r.range(58, 165) : r.range(66, 160);
      const drag = 2.7;
      const travel = spd * (1 - Math.exp(-age * drag)) / drag;
      const px = Math.cos(ang) * (startR + travel);
      const rawY = -20 + Math.sin(ang) * (startR + travel) * 0.90 + 0.5 * 140 * age * age;
      const floorY = 6 + r.range(0, 14);
      const py = rawY > floorY ? floorY - Math.abs(rawY - floorY) * 0.25 : rawY;
      if (px < B[0] + 6 || px > B[1] - 6 || py < B[2] + 6 || py > B[3] - 4) continue;
      b.drawGlassSliver(px, py, ang + age * r.sign() * r.range(5, 14), r.range(0, TAU) + age * r.range(10, 20), r.range(3.6, 10.4), r.range(1.3, 3.2), k * endFade);
    }
  }

  // 6. 72 Glittering Silver-White Ice Dust & Diamond Micro-Stars
  for (let i = 0; i < 72; i++) {
    const r = rng(S + 1013, i);
    const born = (i < 24 ? ERUPT_T + 0.06 : SHATTER_T + 0.02) + r.range(0.0, 0.36);
    const life = r.range(0.60, 1.22);
    const age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const env = smooth(0, 0.10, u) * (1 - smooth(0.58, 1, u)) * endFade;
    if (env <= 0.03) continue;
    const ang = r.range(-Math.PI * 0.94, 0.18);
    const spd = r.range(34, 124);
    const drag = 2.9;
    const travel = spd * (1 - Math.exp(-age * drag)) / drag;
    const px = Math.cos(ang) * (6 + travel) + r.range(-10, 10) * age;
    const py = -22 + Math.sin(ang) * (6 + travel) * 0.88 + r.range(-10, 12) * age;
    if (px < B[0] + 4 || px > B[1] - 4 || py < B[2] + 4 || py > B[3] - 4) continue;
    const vx = Math.cos(ang) * spd * Math.exp(-age * drag);
    const vy = Math.sin(ang) * spd * Math.exp(-age * drag);
    const tw = Math.pow(0.5 + 0.5 * Math.sin(t * 24 + i * 3.1), 1.6);
    b.drawIceDustSpeck(px, py, vx, vy, env, r.chance(0.30), 0.45 + 0.65 * tw);
  }

  // 7. Crisp Silver-White Impact Flash Rays
  if (eruptFlash > 0.06) b.drawGlacialFlashRays(0, -24, 44 * eruptFlash + 10, eruptFlash * 0.88, S + 1201);
  if (shatterFlash > 0.06) b.drawGlacialFlashRays(0, -30, 52 * shatterFlash + 12, shatterFlash * 0.88, S + 1307);

  b.flush();
}

// ============================================================================
// 4. BLIZZARD SWEEP (`blizzard-sweep-squall`, 2.35s) — Exact 1:1 Port
// ============================================================================
const SQUALL_CLUSTERS = [
  {
    cx: 38, cy: 6, t0: 0.20, tEnd: 1.48, sd: 17,
    chunks: [[-10, 2, -2.02, 34, 7.8, 3], [8, 4, -1.64, 52, 9.6, 11]],
    splinters: [[-16, -2, -2.30, 26, 2.4, 21], [2, 2, -1.82, 66, 4.0, 29], [16, -6, -1.32, 30, 2.6, 37]],
  },
  {
    cx: -16, cy: 8, t0: 0.46, tEnd: 1.74, sd: 41,
    chunks: [[-14, 3, -1.94, 48, 9.2, 5], [12, 4, -1.42, 36, 8.2, 13], [-2, 6, -1.74, 28, 8.0, 19]],
    splinters: [[-8, 0, -2.14, 58, 3.6, 23], [6, -2, -1.68, 76, 4.6, 31], [-22, -14, -0.58, 30, 2.5, 43]],
  },
  {
    cx: -72, cy: 8, t0: 0.74, tEnd: 2.00, sd: 67,
    chunks: [[-12, 4, -1.84, 58, 10.6, 7], [14, 3, -1.28, 40, 8.6, 15]],
    splinters: [[-20, -4, -2.38, 34, 2.8, 25], [2, 2, -1.72, 74, 4.4, 33], [16, -18, -2.52, 32, 2.6, 47]],
  },
  {
    cx: -122, cy: 6, t0: 1.00, tEnd: 2.18, sd: 89,
    chunks: [[-10, 3, -2.06, 42, 8.6, 9], [10, 4, -1.58, 50, 9.4, 17]],
    splinters: [[-14, 0, -2.26, 36, 2.8, 27], [0, 2, -1.80, 64, 3.8, 35]],
  },
];

function renderBlizzardSweepSquall(ctx, L, t) {
  const B = [-162, 98, -122, 20];
  const inB = (x, y, pad = 4) => x >= B[0] + pad && x <= B[1] - pad && y >= B[2] + pad && y <= B[3] - pad;
  const endFade = 1 - smooth(1.92, 2.30, t);
  if (endFade <= 0.01) return;

  const ramp = resolveOctoIceRamp(L.fx);
  const { C } = ramp;
  const S = ((L.seed ?? 397) | 0) * 31;
  const panX = Math.round(L.cam?.panX ?? 0), panY = Math.round(L.cam?.panY ?? 0);
  const baseX = L.fx?.group ? (120 - panX) : L.tx;
  const baseY = L.fx?.group ? (206 - panY) : L.ty;
  const b = new OctoIceBatch(ctx.st, ctx.passes, baseX + (L.fx?.ox ?? 0), baseY + (L.fx?.oy ?? 0), ramp, L.fx?.flip ? -1 : 1, L.fx?.scale ?? 1);

  const sweepU = ease.outQuad(seg(t, 0.00, 1.52));
  const headX = lerp(80, -134, sweepU);
  const tailX = lerp(90, -142, ease.inQuad(seg(t, 0.42, 2.18)));
  const squallEnv = smooth(0.00, 0.14, t) * (1 - smooth(1.78, 2.26, t));

  // 1. Billowing Sub-Zero Silver-Mint Cold Mist Front
  if (squallEnv > 0.02) {
    const midX = clamp((headX + tailX) * 0.5, -88, 34);
    const spanR = clamp(Math.abs(tailX - headX) * 0.44 + 24, 26, 62);
    b.drawColdMistField(midX, -32, spanR, 44, t, S + 7, 0.38 * squallEnv);
    b.drawColdMistField(clamp(headX + 24, -104, 52), -8, 46, 18, t, S + 19, 0.32 * squallEnv);
  }

  // 2. Roaring Chest-High Sweeping Frost-Wind Gale Arcs & Slashing Ice Needles
  if (squallEnv > 0.03) {
    for (let r = 0; r < 10; r++) {
      const rOff = r * 0.13;
      const localU = seg(t, rOff, rOff + 1.05);
      if (localU <= 0 || localU >= 1) continue;
      const rFade = smooth(0.0, 0.14, localU) * (1 - smooth(0.60, 1.0, localU)) * endFade;
      const cx = lerp(74, -124, ease.outQuad(localU)) + (r % 2 === 0 ? 6 : -6);
      const cy = -14 - (r % 3) * 26 + Math.sin(localU * 9 + r * 2.1) * 7;
      const rx = 28 + (r % 3) * 10;
      const ry = 10 + (r % 2) * 6;
      if (!inB(cx, cy, rx * 0.72)) continue;
      b.drawGlacialCrescent(cx, cy, rx, ry, Math.PI - 1.12, Math.PI + 1.12, 3.2, rFade * 0.88);
    }

    for (let n = 0; n < 14; n++) {
      const rn = rng(S + 233, n);
      const t0 = rn.range(0.06, 1.28);
      const life = rn.range(0.28, 0.54);
      const age = t - t0;
      if (age <= 0 || age >= life) continue;
      const u = age / life;
      const nx = lerp(78, -138, ease.outQuad(u)) + rn.range(-10, 10);
      const ny = rn.range(-86, -12) + u * 18;
      if (!inB(nx, ny, 16)) continue;
      const nv = smooth(0, 0.14, u) * (1 - smooth(0.64, 1.0, u)) * endFade;
      b.drawRazorIceSpear(nx + 14, ny - 3, Math.PI - rn.range(0.08, 0.28), rn.range(18, 34), rn.range(1.8, 3.0), S + 311 + n, 0.65, nv);
    }

    for (let s = 0; s < 18; s++) {
      const rr = rng(S + 131, s);
      const t0 = rr.range(0.04, 1.24);
      const life = rr.range(0.28, 0.56);
      const age = t - t0;
      if (age <= 0 || age >= life) continue;
      const u = age / life;
      const sx = lerp(82, -142, ease.outQuad(u)) + rr.range(-12, 12);
      const sy = rr.range(-94, 4) + Math.sin(u * 9 + s) * 3;
      const len = rr.range(20, 44) * Math.sin(u * Math.PI);
      const x0 = clamp(sx, B[0] + 3, B[1] - 3);
      const x1 = clamp(sx + len, B[0] + 3, B[1] - 3);
      if (Math.abs(x1 - x0) < 2) continue;
      b.line(x0, sy, x1, sy + 2, s % 3 === 0 ? C[0] : s % 3 === 1 ? C[2] : C[4]);
    }
  }

  // 3. Four Uniquely Varied Asymmetric Jagged Glacier Clusters Erupting Right-to-Left
  for (const cl of SQUALL_CLUSTERS) {
    if (t < cl.t0 || t > cl.tEnd) continue;
    const grow = ease.outBack(seg(t, cl.t0, cl.t0 + 0.16), 0.28);
    const fade = 1 - smooth(cl.tEnd - 0.34, cl.tEnd, t);
    const crackK = smooth(cl.tEnd - 0.56, cl.tEnd - 0.24, t);
    const vis = clamp(grow, 0, 1.05) * fade * endFade;
    if (vis <= 0.04) continue;

    const fg = ease.outExpo(seg(t, cl.t0, cl.t0 + 0.22));
    for (let fi = 0; fi < 5; fi++) {
      const a = (fi / 5) * TAU + cl.sd * 0.17;
      const fx1 = clamp(cl.cx + Math.cos(a) * 26 * fg, B[0] + 3, B[1] - 3);
      const fy1 = clamp(cl.cy + Math.sin(a) * 9 * fg, B[2] + 3, B[3] - 3);
      b.line(cl.cx, cl.cy, fx1, fy1, vis > 0.5 ? C[2] : C[4]);
    }

    for (const [ox, oy, ang, len, hw, so] of cl.chunks) {
      b.drawJaggedIceChunk(cl.cx + ox, cl.cy + oy, ang, len * clamp(grow, 0, 1.04), hw, S + cl.sd + so, crackK, vis, true, B);
    }
    for (const [ox, oy, ang, len, hw, so] of cl.splinters) {
      b.drawRazorIceSpear(cl.cx + ox, cl.cy + oy, ang, len * clamp(grow, 0, 1.06), hw, S + cl.sd + so, 0.56, vis);
    }

    const popU = seg(t, cl.t0, cl.t0 + 0.28);
    if (popU > 0 && popU < 1) {
      const pr = lerp(12, 38, ease.outExpo(popU));
      const pf = 1 - smooth(0.35, 1.0, popU);
      b.drawGlacialCrescent(cl.cx, cl.cy - 24, pr, pr * 0.46, -2.6, -0.5, 2.8, pf * 0.86);
    }
  }

  // 4. 48 Wind-Whipped Spinning Glass-Ice Slivers Streaking Leftward
  for (let i = 0; i < 48; i++) {
    const r = rng(S + 521, i);
    const t0 = r.range(0.06, 1.50);
    const age = t - t0;
    const life = r.range(0.40, 0.72);
    if (age <= 0 || age >= life) continue;
    const u = age / life;
    const x0 = lerp(68, -88, (i % 7) / 6) + r.range(-14, 14);
    const y0 = r.range(-78, 2);
    const vx = -r.range(100, 205);
    const vy = r.range(-48, 18) + 52 * age;
    const x = x0 + vx * age * 0.65;
    const y = y0 + vy * age * 0.65;
    if (!inB(x, y, 7)) continue;
    const life01 = smooth(0, 0.10, u) * (1 - smooth(0.56, 1.0, u)) * endFade;
    const tumble = r.range(0, TAU) + age * r.range(12, 22) * r.sign();
    b.drawGlassSliver(x, y, Math.atan2(vy, vx), tumble, r.range(4.8, 10.6), r.range(1.7, 3.4), life01);
  }

  // 5. 54 Glittering Diamond Snow-Dust Specks
  for (let i = 0; i < 54; i++) {
    const r = rng(S + 809, i);
    const t0 = r.range(0.04, 1.58);
    const age = t - t0;
    const life = r.range(0.38, 0.68);
    if (age <= 0 || age >= life) continue;
    const u = age / life;
    const x0 = r.range(-104, 78);
    const y0 = r.range(-98, 6);
    const vx = -r.range(70, 160);
    const vy = r.range(-24, 24);
    const x = x0 + vx * age * 0.62;
    const y = y0 + vy * age * 0.62;
    if (!inB(x, y, 4)) continue;
    const heat = smooth(0, 0.12, u) * (1 - smooth(0.55, 1.0, u)) * endFade;
    const twinkle = 0.55 + 0.45 * Math.sin(t * 28 + i * 2.5);
    b.drawIceDustSpeck(x, y, vx, vy, heat, i % 3 === 0, twinkle);
  }

  b.flush();
}

// ============================================================================
// 5. STATUS AURAS (`buff-ice-barrier` 2.0s loop, `debuff-frostbite` 1.8s loop)
// ============================================================================
function renderBuffIceBarrier(ctx, L, t) {
  const D = 2.0, B = [-44, 43, -82, 16];
  const ramp = resolveOctoIceRamp(L.fx);
  const S = ((L.seed ?? 331) | 0) * 41;
  const phase = wrap(t, D) / D, pa = phase * TAU;
  const b = new OctoIceBatch(ctx.st, ctx.passes, L.tx + (L.fx?.ox ?? 0), L.ty + (L.fx?.oy ?? 0), ramp, L.fx?.flip ? -1 : 1, L.fx?.scale ?? 1);

  const pulse = 0.80 + 0.20 * Math.sin(pa * 2);
  b.drawColdMistLoop(0, 2, 24, 8, phase, S + 11, 0.28 * pulse, 3, 0, 12);

  const cx = -18.5, cy = -28 + Math.sin(pa) * 1.8, glintY = Math.sin(pa) * 0.92;
  b.drawFrostedGlassVeil(cx, cy, -1, 38, 7.5, 3.4, glintY, S, 1.0, true, [-34, -10, -52, -4]);
  b.glow(cx - 7.5 * 0.7, cy + glintY * 14, 10, ramp.glowMist, 0.24 * pulse);

  b.drawGlacialCrescent(0, 2, 21, 6.2, pa, pa + 1.15, 1.6, 0.62);
  b.drawGlacialCrescent(0, 2, 21, 6.2, pa + Math.PI, pa + Math.PI + 1.15, 1.6, 0.62);

  loopedParticles(t, D, 6, S + 211, (r) => ({
    a0: r.range(0, TAU), rad: r.range(18, 25), y0: r.range(-44, -14),
    spin: r.range(2.4, 3.6), len: r.range(3.0, 4.8), wid: r.range(1.1, 1.7),
    tumble0: r.range(0, TAU), life: r.range(1.0, 1.6),
  }), (q, age) => {
    const env = Math.sin((age / q.life) * Math.PI);
    if (env <= 0.10) return;
    const a = q.a0 + age * q.spin;
    const px = Math.cos(a) * q.rad, py = q.y0 + Math.sin(a) * 4.0;
    if (Math.sin(a) > 0.2 && Math.abs(px) < 11 && py < -16) return;
    if (px < B[0] + 5 || px > B[1] - 5 || py < B[2] + 5 || py > B[3] - 5) return;
    b.drawGlassSliver(px, py, a + Math.PI * 0.5, q.tumble0 + age * 12, q.len, q.wid, env * 0.72);
  });

  loopedParticles(t, D, 14, S + 509, (r, i) => ({
    a0: r.range(0, TAU), rad: r.range(12, 24), y0: r.range(-4, 4),
    vy: r.range(18, 34), life: r.range(0.85, 1.45), swirl: r.range(-1.1, 1.1),
    star: i % 3 === 0, ph: r.range(0, TAU),
  }), (q, age) => {
    const env = Math.sin((age / q.life) * Math.PI);
    if (env <= 0.06) return;
    const a = q.a0 + age * q.swirl;
    const px = Math.cos(a) * q.rad, py = q.y0 - age * q.vy;
    if (px < B[0] + 3 || px > B[1] - 3 || py < B[2] + 3 || py > B[3] - 3) return;
    const twinkle = 0.56 + 0.44 * Math.sin(pa * 3 + q.ph);
    b.drawIceDustSpeck(px, py, Math.cos(a) * 4, -q.vy, env * 0.84, q.star, twinkle);
  });

  b.flush();
}

const FROSTBITE_FLOOR_FRACTURES = [
  { a: -2.80, len: 24, side: 1 }, { a: -2.05, len: 20, side: -1 },
  { a: -1.10, len: 22, side: 1 }, { a: -0.35, len: 25, side: -1 },
  { a:  0.48, len: 21, side: 1 }, { a:  2.42, len: 23, side: -1 },
];

function renderDebuffFrostbite(ctx, L, t) {
  const D = 1.8, B = [-44, 43, -82, 16];
  const ramp = resolveOctoIceRamp(L.fx);
  const { C } = ramp;
  const S = ((L.seed ?? 373) | 0) * 43;
  const phase = wrap(t, D) / D, pa = phase * TAU;
  const b = new OctoIceBatch(ctx.st, ctx.passes, L.tx + (L.fx?.ox ?? 0), L.ty + (L.fx?.oy ?? 0), ramp, L.fx?.flip ? -1 : 1, L.fx?.scale ?? 1);

  const mistPulse = 0.80 + 0.20 * Math.sin(pa * 2);
  b.drawColdMistLoop(0, 2, 30, 10, phase, S + 17, 0.36 * mistPulse, -3, 0, 12);

  for (let i = 0; i < FROSTBITE_FLOOR_FRACTURES.length; i++) {
    const f = FROSTBITE_FLOOR_FRACTURES[i];
    const shimmer = 0.5 + 0.5 * Math.sin(pa * 2 + i * 1.1);
    const mx = Math.cos(f.a) * (f.len * 0.54), my = 3 + Math.sin(f.a) * (f.len * 0.54) * 0.32;
    const ex = Math.cos(f.a) * f.len, ey = 3 + Math.sin(f.a) * f.len * 0.32;
    b.line(Math.cos(f.a) * 6, 3 + Math.sin(f.a) * 2, mx, my, shimmer > 0.55 ? C[1] : C[3]);
    b.line(mx, my, ex, ey, shimmer > 0.55 ? C[3] : C[5]);
    const ba = f.a + f.side * 0.58, bl = f.len * 0.28;
    b.line(mx, my, mx + Math.cos(ba) * bl, my + Math.sin(ba) * bl * 0.32, C[4]);
  }

  loopedParticles(t, D, 8, S + 271, (r) => ({
    a0: r.range(0, TAU), rad: r.range(16, 26), y0: r.range(-36, -8),
    spin: r.range(2.2, 3.8) * r.sign(), len: r.range(3.2, 5.2), wid: r.range(1.1, 1.8),
    tumble0: r.range(0, TAU), life: r.range(0.95, 1.55),
  }), (q, age) => {
    const env = Math.sin((age / q.life) * Math.PI);
    if (env <= 0.08) return;
    const a = q.a0 + age * q.spin;
    const px = Math.cos(a) * q.rad, py = q.y0 + Math.sin(a) * 5.0 + age * 6;
    if (px < B[0] + 5 || px > B[1] - 5 || py < B[2] + 5 || py > B[3] - 5) return;
    b.drawGlassSliver(px, py, a + Math.PI * 0.5, q.tumble0 + age * 10, q.len, q.wid, env * 0.78);
  });

  loopedParticles(t, D, 18, S + 613, (r, i) => ({
    x0: r.range(-25, 25), y0: r.range(-58, -22), vy: r.range(16, 30),
    swayAmp: r.range(2.5, 5.5), swayFreq: r.int(1, 2), life: r.range(0.85, 1.50),
    star: i % 3 === 0, ph: r.range(0, TAU),
  }), (q, age) => {
    const env = Math.sin((age / q.life) * Math.PI);
    if (env <= 0.06) return;
    const px = q.x0 + Math.sin(pa * q.swayFreq + q.ph) * q.swayAmp;
    const py = q.y0 + age * q.vy;
    if (px < B[0] + 3 || px > B[1] - 3 || py < B[2] + 3 || py > B[3] - 3) return;
    const twinkle = 0.54 + 0.46 * Math.sin(pa * 3 + q.ph);
    b.drawIceDustSpeck(px, py, 0, q.vy, env * 0.88, q.star, twinkle);
  });

  b.flush();
}

// ============================================================================
// 6. AFTER-EFFECT (`after-frost-chill`, 1.10s) — Exact 1:1 Port
// ============================================================================
function renderAfterFrostChill(ctx, L, t) {
  const BOUNDS = [-48, 47, -62, 28];
  const T_END = 1.06;
  const env = smooth(0.0, 0.12, t) * (1 - smooth(0.56, T_END, t));
  if (env <= 0.01) return;

  const ramp = resolveOctoIceRamp(L.fx);
  const S = ((L.seed ?? 43) | 0) * 23;
  const b = new OctoIceBatch(ctx.st, ctx.passes, L.tx + (L.fx?.ox ?? 0), L.ty + (L.fx?.oy ?? 0), ramp, L.fx?.flip ? -1 : 1, L.fx?.scale ?? 1);
  const inBounds = (x, y, pad = 3) => x >= BOUNDS[0] + pad && x <= BOUNDS[1] - pad && y >= BOUNDS[2] + pad && y <= BOUNDS[3] - pad;

  b.drawColdMistField(0, -14, 28, 20, t, S + 7, 0.18 * env);

  for (let i = 0; i < 6; i++) {
    const r = rng(S + 71, i);
    const life = r.range(0.58, 0.96), delay = r.range(0.0, 0.10), age = t - delay;
    if (age <= 0 || age >= life) continue;
    const u = age / life;
    const x = r.range(-24, 24) + r.range(-10, 10) * age;
    const y = r.range(-36, 4) + r.range(6, 16) * age;
    if (!inBounds(x, y, 4)) continue;
    const life01 = smooth(0, 0.14, u) * (1 - smooth(0.55, 1.0, u)) * env;
    b.drawGlassSliver(x, y, r.range(0, TAU) + age * 2.2, r.range(0, TAU) + age * 8.0, r.range(2.6, 4.4), r.range(1.1, 1.8), life01);
  }

  for (let i = 0; i < 12; i++) {
    const r = rng(S + 149, i);
    const life = r.range(0.50, 0.98), delay = r.range(0.0, 0.14), age = t - delay;
    if (age <= 0 || age >= life) continue;
    const u = age / life;
    const vx = r.range(-8, 8), vy = r.range(4, 14);
    const x = r.range(-28, 28) + vx * age;
    const y = r.range(-44, 10) + vy * age;
    if (!inBounds(x, y, 3)) continue;
    const heat = smooth(0, 0.14, u) * (1 - smooth(0.55, 1.0, u)) * env;
    const twinkle = 0.50 + 0.50 * Math.sin(t * r.range(14, 24) + i * 2.7);
    b.drawIceDustSpeck(x, y, vx, vy, heat * 0.85, i % 3 === 0, twinkle);
  }

  b.flush();
}

// ============================================================================
// 7. ON-HIT BURSTS (`hit-ice-slash`, `hit-ice-crack`, `hit-ice-pierce`) — Exact 1:1 Ports
// ============================================================================
function renderHitIceSlash(ctx, L, t) {
  const endFade = 1 - smooth(0.50, 0.72, t);
  if (endFade <= 0.01) return;
  const ramp = resolveOctoIceRamp(L.fx);
  const S = ((L.seed ?? 71) | 0) * 31;
  const b = new OctoIceBatch(ctx.st, ctx.passes, L.tx + (L.fx?.ox ?? 0), L.tcY + (L.fx?.oy ?? 0), ramp, L.fx?.flip ? -1 : 1, L.fx?.scale ?? 1);

  const slam = Math.exp(-Math.pow((t - 0.03) / 0.055, 2));
  const CUT_ANG = -0.64, UX = Math.cos(CUT_ANG), UY = Math.sin(CUT_ANG);

  const mU = ease.outCubic(seg(t, 0, 0.36));
  b.drawColdMistField(0, 0, lerp(18, 56, mU), lerp(16, 48, mU), t, S + 11, (0.40 * Math.exp(-t * 3.4) + 0.30 * slam) * endFade);

  if (t < 0.30) {
    const hu = ease.outExpo(seg(t, 0.0, 0.14));
    const tu = ease.inQuad(seg(t, 0.10, 0.28));
    const fade = 1 - smooth(0.14, 0.29, t);
    b._field(6, -64, -64, 64, 64, t, S, [UX, UY, lerp(-56, 56, tu), lerp(-56, 56, hu)], [fade, 0, 0, 0]);
  }

  for (let i = 0; i < 26; i++) {
    const r = rng(S + 311, i);
    const age = t - r.range(0.0, 0.07), life = r.range(0.28, 0.62);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, isAlong = i < 16;
    const a = isAlong ? (i % 2 === 0 ? CUT_ANG : CUT_ANG + Math.PI) + r.range(-0.42, 0.42) : r.range(0, TAU);
    const spd = isAlong ? r.range(95, 225) : r.range(56, 138);
    const tr = spd * (1 - Math.exp(-age * 3.6)) / 3.6;
    const px = Math.cos(a) * (3 + tr), py = Math.sin(a) * (3 + tr) + 0.5 * 68 * age * age;
    if (px < -68 || px > 68 || py < -68 || py > 68) continue;
    b.drawGlassSliver(px, py, a + age * r.sign() * 14, r.range(0, TAU) + age * 20, r.range(3.2, 8.8), r.range(1.1, 2.6), k * endFade);
  }

  for (let i = 0; i < 30; i++) {
    const r = rng(S + 617, i);
    const age = t - r.range(0, 0.08), life = r.range(0.24, 0.58);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life;
    const a = (i % 2 === 0 ? CUT_ANG : CUT_ANG + Math.PI) + r.range(-0.65, 0.65);
    const d = r.range(84, 215) * (1 - Math.exp(-age * 3.8)) / 3.8;
    const px = Math.cos(a) * d, py = Math.sin(a) * d;
    if (px < -70 || px > 70 || py < -70 || py > 70) continue;
    const tw = 0.5 + 0.5 * Math.sin(t * 34 + i * 2.7);
    b.drawIceDustSpeck(px, py, Math.cos(a) * 85, Math.sin(a) * 85, k * endFade, r.chance(0.32), 0.45 + 0.6 * tw);
  }

  if (slam > 0.06) b.drawGlacialFlashRays(0, 0, 44 * slam + 8, slam * 0.92, S + 907);
  b.flush();
}

function renderHitIceCrack(ctx, L, t) {
  const endFade = 1 - smooth(0.56, 0.78, t);
  if (endFade <= 0.01) return;
  const ramp = resolveOctoIceRamp(L.fx);
  const { C } = ramp;
  const S = ((L.seed ?? 79) | 0) * 37;
  const b = new OctoIceBatch(ctx.st, ctx.passes, L.tx + (L.fx?.ox ?? 0), L.tcY + (L.fx?.oy ?? 0), ramp, L.fx?.flip ? -1 : 1, L.fx?.scale ?? 1);

  const slam = Math.exp(-Math.pow((t - 0.03) / 0.055, 2));
  const shatPop = Math.exp(-Math.pow((t - 0.16) / 0.06, 2));

  const mU = ease.outCubic(seg(t, 0, 0.42));
  b.drawColdMistField(0, 0, lerp(16, 60, mU), lerp(16, 56, mU), t, S + 11, (0.38 * Math.exp(-t * 3.0) + 0.28 * shatPop) * endFade);

  if (t < 0.32) {
    const grow = ease.outExpo(seg(t, 0.0, 0.14));
    const fade = 1 - smooth(0.16, 0.31, t);
    const R = rng(S, 211);
    const spokeN = 9;
    const spokes = [];
    for (let i = 0; i < spokeN; i++) {
      const a0 = (i / spokeN) * TAU + R.range(-0.20, 0.20);
      const len = R.range(34, 58) * grow;
      const a1 = a0 + R.range(-0.22, 0.22);
      const mx = Math.cos(a0) * len * 0.52, my = Math.sin(a0) * len * 0.52;
      const ex = Math.cos(a1) * len, ey = Math.sin(a1) * len;
      spokes.push([mx, my, ex, ey]);
      b.line(0, 0, mx, my, fade > 0.5 ? C[0] : C[3]);
      b.line(mx, my, ex, ey, fade > 0.5 ? C[2] : C[5]);
    }
    for (let i = 0; i < spokeN; i++) {
      if (i % 3 === 1) continue;
      const a = spokes[i], bb = spokes[(i + 1) % spokeN];
      b.line(a[0], a[1], bb[0], bb[1], fade > 0.5 ? C[1] : C[4]);
    }
  }

  for (let i = 0; i < 32; i++) {
    const r = rng(S + 443, i);
    const age = t - r.range(0.08, 0.16), life = r.range(0.32, 0.64);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life;
    const a = (i / 32) * TAU + r.range(-0.18, 0.18);
    const startR = r.range(6, 26), spd = r.range(62, 185);
    const tr = spd * (1 - Math.exp(-age * 3.4)) / 3.4;
    const px = Math.cos(a) * (startR + tr), py = Math.sin(a) * (startR + tr) + 0.5 * 95 * age * age;
    if (px < -68 || px > 68 || py < -68 || py > 68) continue;
    b.drawGlassSliver(px, py, a + age * r.sign() * 14, r.range(0, TAU) + age * 19, r.range(3.4, 9.4), r.range(1.2, 2.8), k * endFade);
  }

  for (let i = 0; i < 32; i++) {
    const r = rng(S + 733, i);
    const age = t - r.range(0.02, 0.18), life = r.range(0.28, 0.62);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, a = r.range(0, TAU);
    const d = r.range(48, 165) * (1 - Math.exp(-age * 3.6)) / 3.6;
    const px = Math.cos(a) * (4 + d), py = Math.sin(a) * (4 + d) + age * 14;
    if (px < -70 || px > 70 || py < -70 || py > 70) continue;
    const tw = 0.5 + 0.5 * Math.sin(t * 32 + i * 2.9);
    b.drawIceDustSpeck(px, py, Math.cos(a) * 60, Math.sin(a) * 60, k * endFade, r.chance(0.32), 0.45 + 0.6 * tw);
  }

  if (slam > 0.06) b.drawGlacialFlashRays(0, 0, 38 * slam + 6, slam * 0.85, S + 991);
  if (shatPop > 0.08) b.drawGlacialFlashRays(0, 0, 46 * shatPop + 8, shatPop * 0.85, S + 1091);
  b.flush();
}

function renderHitIcePierce(ctx, L, t) {
  const endFade = 1 - smooth(0.50, 0.72, t);
  if (endFade <= 0.01) return;
  const ramp = resolveOctoIceRamp(L.fx);
  const S = ((L.seed ?? 83) | 0) * 37;
  const b = new OctoIceBatch(ctx.st, ctx.passes, L.tx + (L.fx?.ox ?? 0), L.tcY + (L.fx?.oy ?? 0), ramp, L.fx?.flip ? -1 : 1, L.fx?.scale ?? 1);

  const slam = Math.exp(-Math.pow((t - 0.03) / 0.055, 2));
  const mU = ease.outCubic(seg(t, 0, 0.36));
  b.drawColdMistField(lerp(8, 38, mU), 0, lerp(18, 66, mU), lerp(14, 42, mU), t, S + 11, (0.38 * Math.exp(-t * 3.4) + 0.30 * slam) * endFade);

  if (t < 0.30) {
    const ru = t / 0.30, rFade = 1 - ru, ry = lerp(12, 48, ease.outExpo(ru)), rx = ry * 0.38;
    b.drawGlacialCrescent(0, 0, rx, ry, -1.4, 1.4, lerp(4.8, 1.2, ru), rFade);
    b.drawGlacialCrescent(0, 0, rx, ry, 1.8, 4.5, lerp(4.8, 1.2, ru), rFade * 0.78);
  }

  if (t < 0.26) {
    const u = ease.outExpo(seg(t, 0, 0.14)), fade = 1 - smooth(0.11, 0.25, t);
    for (let i = 0; i < 7; i++) {
      const r = rng(S + 199, i);
      const a = lerp(-0.72, 0.72, i / 6) + r.range(-0.08, 0.08);
      const len = (i === 3 ? 52 : r.range(24, 44)) * u;
      const hw = i === 3 ? 3.8 : r.range(1.8, 3.0);
      const off = lerp(0, 18, seg(t, 0.06, 0.25));
      b.drawRazorIceSpear(Math.cos(a) * off, Math.sin(a) * off, a, len, hw, S + i * 13, u, fade);
    }
  }

  for (let i = 0; i < 28; i++) {
    const r = rng(S + 431, i);
    const age = t - r.range(0.0, 0.07), life = r.range(0.28, 0.64);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, a = r.range(-0.92, 0.92), spd = r.range(115, 290);
    const tr = spd * (1 - Math.exp(-age * 3.4)) / 3.4;
    const px = Math.cos(a) * (4 + tr), py = Math.sin(a) * (4 + tr) + 0.5 * 70 * age * age;
    if (px < -48 || px > 112 || py < -64 || py > 64) continue;
    b.drawGlassSliver(px, py, a + age * r.sign() * 14, r.range(0, TAU) + age * 20, r.range(3.2, 9.2), r.range(1.1, 2.8), k * endFade);
  }

  for (let i = 0; i < 32; i++) {
    const r = rng(S + 757, i);
    const age = t - r.range(0, 0.08), life = r.range(0.24, 0.58);
    if (age < 0 || age > life) continue;
    const k = 1 - age / life, a = r.range(-1.05, 1.05);
    const d = r.range(105, 280) * (1 - Math.exp(-age * 3.6)) / 3.6;
    const px = Math.cos(a) * d, py = Math.sin(a) * d;
    if (px < -48 || px > 114 || py < -66 || py > 66) continue;
    const tw = 0.5 + 0.5 * Math.sin(t * 36 + i * 2.5);
    b.drawIceDustSpeck(px, py, Math.cos(a) * 110, Math.sin(a) * 110, k * endFade, r.chance(0.28), 0.45 + 0.6 * tw);
  }

  if (slam > 0.06) b.drawGlacialFlashRays(2, 0, 42 * slam + 8, slam * 0.92, S + 1013);
  b.flush();
}

// ============================================================================
// Registration (10 Pure-GPU Octopath Ice FX)
// ============================================================================
export function registerIceGpuVfx(registerHybridVfx) {
  const shared = {
    pureGpu: true,
    bloomWide: 0.88,
    bloomTight: 0.44,
    brightThresh: 0.72,
    brightKnee: 0.42,
    resolveLayout: resolveUnitLayout,
  };
  registerHybridVfx('frost-shard-dart', {
    name: 'CK Frost Shard', duration: 1.45, side: 'enemy', ...shared,
    getLighting: (_f, t, L) => iceLighting(L, t, 1.45, 'enemy', [0.30, 0.56]),
    renderFront: renderFrostShardDart,
  });
  registerHybridVfx('ice-barrier-buff', {
    name: 'CK Ice Barrier Buff', duration: 1.45, side: 'ally', ...shared,
    getLighting: (_f, t, L) => iceLighting(L, t, 1.45, 'ally', [0.52]),
    renderFront: renderIceBarrierBuff,
  });
  registerHybridVfx('rime-shatter-cast', {
    name: 'CK Rime Shatter', duration: 2.55, side: 'enemy', ...shared,
    getLighting: (_f, t, L) => iceLighting(L, t, 2.55, 'enemy', [0.40, 1.10]),
    renderFront: renderRimeShatterCast,
  });
  registerHybridVfx('blizzard-sweep-squall', {
    name: 'CK Blizzard Sweep Squall', duration: 2.35, side: 'enemy', ...shared,
    getLighting: (_f, t, L) => iceLighting(L, t, 2.35, 'enemy', [0.54, 1.04, 1.54]),
    renderFront: renderBlizzardSweepSquall,
  });
  registerHybridVfx('buff-ice-barrier', {
    name: 'CK Buff Ice Barrier Aura', duration: 2.0, side: 'ally', ...shared,
    bloomWide: 0.62, bloomTight: 0.28,
    renderFront: renderBuffIceBarrier,
  });
  registerHybridVfx('debuff-frostbite', {
    name: 'CK Debuff Frostbite Aura', duration: 1.8, side: 'enemy', ...shared,
    bloomWide: 0.62, bloomTight: 0.28,
    renderFront: renderDebuffFrostbite,
  });
  registerHybridVfx('after-frost-chill', {
    name: 'CK After: Frost Chill', duration: 1.10, side: 'enemy', ...shared,
    bloomWide: 0.56, bloomTight: 0.26,
    renderFront: renderAfterFrostChill,
  });
  registerHybridVfx('hit-ice-slash', {
    name: 'CK Hit: Ice Slash', duration: 0.78, side: 'enemy', ...shared,
    renderFront: renderHitIceSlash,
  });
  registerHybridVfx('hit-ice-crack', {
    name: 'CK Hit: Ice Crack', duration: 0.84, side: 'enemy', ...shared,
    renderFront: renderHitIceCrack,
  });
  registerHybridVfx('hit-ice-pierce', {
    name: 'CK Hit: Ice Pierce', duration: 0.78, side: 'enemy', ...shared,
    renderFront: renderHitIcePierce,
  });
}
