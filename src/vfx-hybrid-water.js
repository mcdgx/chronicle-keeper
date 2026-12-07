// Pure-GPU 1:1 WebGL2 Fluid Water Magic Engine for Chronicle Keeper & Studio
// Exact mathematical GPU port of CK_WATER_LIB + all 5 heavy Water combat spells:
//   1. tidal-surge       (breaking ocean wave barrel + floor surf + crash crown)
//   2. maelstrom-vortex  (4-arm log-spiral whirlpool + trumpet hydro-cyclone + helical ribbons)
//   3. abyssal-geyser    (pressurized laminar geyser column + gravity umbrella fountain)
//   4. monsoon-deluge    (slanted torrential rain curtains + 68 rain lances + 28 splash crowns)
//   5. hydro-torrent     (pressurized nozzle orb + twin-helix braided horizontal water beam)

import {
  TAU, clamp, lerp, seg, smooth, ease, rng, noise1,
  hexToRgb01, mixRgb, invAcesRgb, scaleRgb, packRgbArray,
  resolveUnitLayout, GLSL_NOISE_CORE, BOX_VS, GpuDraw2D,
} from './vfx-gpu-core.js';

// ============================================================================
// Inverse-ACES Water Palette Calibration (Rich Sapphire/Aqua, Zero Whiteout!)
// ============================================================================
const CK_WATER_HEX = [
  '#f6ffff', // W[0]: crisp sunlit crest & spray specular white (<10%)
  '#d2fbfe', // W[1]: frothy aerated seafoam
  '#9ef0fa', // W[2]: pale seafoam caustic sheen
  '#66ddf5', // W[3]: bright aquamarine refraction
  '#38c0ec', // W[4]: luminous translucent turquoise
  '#23a1e0', // W[5]: sunlit clear cerulean-aqua
  '#1b82cc', // W[6]: vibrant ocean azure
  '#1564ad', // W[7]: rich pelagic cerulean
  '#114a8a', // W[8]: deep translucent ocean blue
];

const WATER_PAL = (() => {
  const raw = CK_WATER_HEX.map(hexToRgb01);
  // Exact inverse-ACES calibration preserves deep sapphire -> sunlit turquoise pixel-for-pixel
  const W = raw.map((c, i) => (i === 0 ? scaleRgb(c, 1.62) : i === 1 ? scaleRgb(c, 1.44) : invAcesRgb(c)));
  const wFlat = packRgbArray(W);
  const glowFoam = scaleRgb(mixRgb(raw[1], raw[2], 0.55), 1.55);
  const glowAqua = scaleRgb(mixRgb(raw[3], raw[4], 0.45), 1.42);
  const glowDeep = scaleRgb(mixRgb(raw[5], raw[6], 0.50), 1.25);
  return { W, wFlat, glowFoam, glowAqua, glowDeep };
})();

function waterShimmer(t, seed = 1) {
  return (
    0.97 +
    0.045 * Math.sin(t * 9.2 + seed * 1.9) +
    0.035 * Math.sin(t * 15.4 + seed * 3.7) +
    0.025 * noise1(t * 6.2, seed + 23)
  );
}

// ============================================================================
// Shared GLSL Water Shaders (1:1 Mathematical Port of CK_WATER_LIB)
// ============================================================================
const GLSL_WATER_COMMON = `
${GLSL_NOISE_CORE}
struct WaterFlow {
  float body;
  float caustic;
  float foam;
};
WaterFlow evalWaterFlow(float x, float y, float t, int seed, float freq, float flowX, float flowY) {
  float sx = (x + t * flowX) * freq;
  float sy = (y + t * flowY) * freq;
  float wx = noise2(sx * 0.85 + 6.4, sy * 0.95 - t * 0.65, seed + 13) * 1.35;
  float wy = noise2(sx * 0.95 - 4.8 + t * 0.40, sy * 0.85 + 9.1, seed + 47) * 1.15;
  float n1 = noise2(sx + wx, sy + wy, seed + 91);
  float n2 = noise2((sx + wx * 0.65) * 2.15 - t * 0.85, (sy + wy * 0.65) * 2.15 + t * 0.45, seed + 137);
  WaterFlow o;
  o.body = clamp(0.50 + 0.36 * n1 + 0.14 * n2, 0.0, 1.0);
  float r1 = 1.0 - abs(n1);
  float r2 = 1.0 - abs(n2);
  o.caustic = clamp(r1 * r1 * 0.46 + r2 * r2 * r2 * 0.68, 0.0, 1.0);
  o.foam = clamp(r2 * r2 * 0.58 + (0.5 + 0.5 * n1) * 0.42, 0.0, 1.0);
  return o;
}
int waterToneIdx(float v) {
  if (v >= 0.96) return 0;
  if (v >= 0.85) return 1;
  if (v >= 0.72) return 2;
  if (v >= 0.58) return 3;
  if (v >= 0.45) return 4;
  if (v >= 0.33) return 5;
  if (v >= 0.22) return 6;
  if (v >= 0.12) return 7;
  return 8;
}
vec3 waterShadeColor(float lum, float emit, float emitScale, vec4 W[9], vec3 gFoam, vec3 gAqua, vec3 gDeep) {
  int idx = waterToneIdx(lum);
  vec3 c = W[8].rgb;
  if (idx == 0) c = W[0].rgb;
  else if (idx == 1) c = W[1].rgb;
  else if (idx == 2) c = W[2].rgb;
  else if (idx == 3) c = W[3].rgb;
  else if (idx == 4) c = W[4].rgb;
  else if (idx == 5) c = W[5].rgb;
  else if (idx == 6) c = W[6].rgb;
  else if (idx == 7) c = W[7].rgb;
  float em = clamp(emit * emitScale, 0.0, 0.48);
  if (em > 0.015) {
    vec3 lc = idx <= 1 ? gFoam : idx <= 3 ? gAqua : gDeep;
    c += lc * (em * 0.72);
  }
  return c;
}
`;

const WATER_SHADERS = {
  // Mode 0: drawAquaMist (additive humid sea spray), Mode 1: drawCausticPool (additive floor caustic lace)
  mistCausticFS: `#version 300 es
precision highp float;
out vec4 fragColor;

uniform vec2 u_origin;
uniform vec4 u_geom;    // cx, cy, rx, ry
uniform vec4 u_params;  // time, intensity, flowX, flowY
uniform float u_mode;   // 0=aquaMist, 1=causticPool
uniform int u_seed;
uniform vec3 u_glowFoam;
uniform vec3 u_glowAqua;
uniform vec3 u_glowDeep;
${GLSL_NOISE_CORE}
void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = pix - u_origin;
  float nx = (p.x - u_geom.x) / u_geom.z;
  float ny = (p.y - u_geom.y) / u_geom.w;
  float d2 = nx * nx + ny * ny;
  if (d2 >= 1.0) discard;
  float falloff = 1.0 - sqrt(d2);
  float t = u_params.x;
  float intensity = u_params.y;
  float flowX = u_params.z;
  float flowY = u_params.w;

  if (u_mode > 0.5) {
    float sx = p.x * 0.075 + t * flowX;
    float sy = p.y * 0.19;
    float n1 = noise2(sx, sy + sin(t * 1.4 + sx * 0.5) * 0.4, u_seed + 29);
    float n2 = noise2(sx * 1.8 - t * 1.1, sy * 1.8 + 4.1, u_seed + 71);
    float web = pow(clamp(1.0 - abs(n1 * 0.65 + n2 * 0.35), 0.0, 1.0), 2.8);
    float k = clamp(falloff * falloff * (0.28 + 0.84 * web) * intensity, 0.0, 0.44);
    if (k < 0.015) discard;
    vec3 col = web > 0.62 ? u_glowFoam : web > 0.28 ? u_glowAqua : u_glowDeep;
    fragColor = vec4(col * k, 0.0);
    return;
  }

  float n1 = noise2(p.x * 0.052 + t * flowX, p.y * 0.058 + t * flowY, u_seed + 17);
  float n2 = noise2(p.x * 0.115 - t * flowX * 0.6, p.y * 0.115 + t * 0.55, u_seed + 53);
  float wisp = clamp(0.50 + 0.34 * n1 + 0.20 * n2, 0.0, 1.0);
  float k = clamp(falloff * falloff * (0.28 + 0.78 * wisp) * intensity, 0.0, 0.36);
  if (k < 0.015) discard;
  vec3 col = wisp > 0.72 ? u_glowAqua : u_glowDeep;
  fragColor = vec4(col * k, 0.0);
}`,

  // Exact 1:1 port of drawSurfArc (broken tapered painterly wave-crescent ripples)
  surfArcFS: `#version 300 es
precision highp float;
out vec4 fragColor;

uniform vec2 u_origin;
uniform vec4 u_geom;    // cx, cy, rx, ry
uniform vec4 u_arc;     // aCenter, aSpan, fade, maxThick
uniform int u_seed;
uniform vec4 u_W[9];
uniform vec3 u_glowFoam;
uniform vec3 u_glowAqua;
${GLSL_NOISE_CORE}
void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = pix - u_origin;

  float rx = u_geom.z, ry = u_geom.w;
  float dx = (p.x - u_geom.x) / rx;
  float dy = (p.y - u_geom.y) / ry;
  float r = length(vec2(dx, dy));
  float relMax = u_arc.w / max(8.0, (rx + ry) * 0.5);
  float dist = abs(r - 1.0);
  if (dist > relMax * 1.4) discard;

  float da = atan(dy, dx) - u_arc.x;
  da = mod(da + 3.14159265, 6.2831853) - 3.14159265;
  if (abs(da) > u_arc.y) discard;

  float u = abs(da) / u_arc.y;
  float taper = pow(max(0.0, cos(u * 1.5707963)), 0.75);
  float jitter = 0.72 + 0.36 * noise1(da * 4.5, u_seed + 17);
  float localThick = relMax * taper * jitter;
  if (dist > localThick) discard;

  float q = dist / max(0.004, localThick);
  float outerSide = r >= 1.0 ? 0.14 : -0.06;
  float lum = clamp((0.88 - q * 0.44 + outerSide) * (0.58 + 0.44 * taper) * u_arc.z, 0.24, 0.98);
  int idx = 8;
  if (lum >= 0.96) idx = 0;
  else if (lum >= 0.85) idx = 1;
  else if (lum >= 0.72) idx = 2;
  else if (lum >= 0.58) idx = 3;
  else if (lum >= 0.45) idx = 4;
  else if (lum >= 0.33) idx = 5;
  else if (lum >= 0.22) idx = 6;
  else if (lum >= 0.12) idx = 7;

  vec3 c = u_W[8].rgb;
  if (idx == 0) c = u_W[0].rgb;
  else if (idx == 1) c = u_W[1].rgb;
  else if (idx == 2) c = u_W[2].rgb;
  else if (idx == 3) c = u_W[3].rgb;
  else if (idx == 4) c = u_W[4].rgb;
  else if (idx == 5) c = u_W[5].rgb;
  else if (idx == 6) c = u_W[6].rgb;
  else if (idx == 7) c = u_W[7].rgb;

  if (idx <= 4) {
    float k = clamp((1.0 - q) * 0.24 * u_arc.z * taper, 0.02, 0.26);
    c += (idx <= 1 ? u_glowFoam : u_glowAqua) * (k * 0.7);
  }
  fragColor = vec4(c, 1.0);
}`,

  // Instanced Painterly Liquid Ribbons (1:1 port of drawLiquidRibbon polyline strokes!)
  ribbonVS: `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad;  // [-1..1]
layout(location = 1) in vec4 a_seg;   // x0, y0, x1, y1 (local)
layout(location = 2) in vec4 a_ru;    // r0, r1, u0, u1
layout(location = 3) in vec4 a_meta;  // fade, seed, foamBias, 0

uniform vec2 u_origin;
out vec4 v_seg;
out vec4 v_ru;
out vec4 v_meta;

void main() {
  v_seg = a_seg;
  v_ru = a_ru;
  v_meta = a_meta;
  vec2 p0 = a_seg.xy, p1 = a_seg.zw;
  vec2 d = p1 - p0;
  float len = length(d);
  float rMax = max(a_ru.x, a_ru.y) + 1.5;
  vec2 dir = len > 0.001 ? d / len : vec2(1.0, 0.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  vec2 mid = (p0 + p1) * 0.5;
  vec2 loc = mid + dir * (a_quad.x * (len * 0.5 + rMax)) + nrm * (a_quad.y * rMax);
  vec2 px = u_origin + loc;
  vec2 ndc = vec2((px.x / 480.0) * 2.0 - 1.0, 1.0 - (px.y / 270.0) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}`,

  ribbonFS: `#version 300 es
precision highp float;
in vec4 v_seg;
in vec4 v_ru;
in vec4 v_meta;
out vec4 fragColor;

uniform vec2 u_origin;
uniform vec4 u_W[9];
${GLSL_NOISE_CORE}
void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = pix - u_origin;

  vec2 a = v_seg.xy, b = v_seg.zw;
  vec2 ab = b - a;
  float ab2 = dot(ab, ab);
  float f = ab2 > 0.0001 ? clamp(dot(p - a, ab) / ab2, 0.0, 1.0) : 0.0;
  vec2 proj = a + ab * f;
  vec2 diff = p - proj;
  float dist = length(diff);
  float u = mix(v_ru.z, v_ru.w, f);
  float r = mix(v_ru.x, v_ru.y, f);
  if (dist > max(0.55, r)) discard;

  float fade = v_meta.x;
  int seed = int(v_meta.y);
  float foamBias = v_meta.z;
  float lum;
  if (r <= 0.90) {
    lum = clamp((0.76 + 0.22 * u) * (0.55 + 0.45 * fade), 0.30, 0.97);
  } else {
    float segLen = max(0.001, sqrt(ab2));
    vec2 nrm = vec2(-ab.y / segLen, ab.x / segLen);
    float side = dot(diff, nrm) / max(0.5, r);
    float foamNoise = 0.5 + 0.5 * noise2(p.x * 0.20, p.y * 0.20, seed + 31);
    float tipFoam = smoothstep(0.56, 0.96, u) * 0.28;
    float crestLit = clamp((side * 0.30 + 0.56) + tipFoam + (foamNoise - 0.46) * 0.22 * foamBias, 0.28, 1.0);
    lum = clamp(crestLit * (0.62 + 0.40 * fade), 0.26, 0.98);
  }

  int idx = 8;
  if (lum >= 0.96) idx = 0;
  else if (lum >= 0.85) idx = 1;
  else if (lum >= 0.72) idx = 2;
  else if (lum >= 0.58) idx = 3;
  else if (lum >= 0.45) idx = 4;
  else if (lum >= 0.33) idx = 5;
  else if (lum >= 0.22) idx = 6;
  else if (lum >= 0.12) idx = 7;

  vec3 c = u_W[8].rgb;
  if (idx == 0) c = u_W[0].rgb;
  else if (idx == 1) c = u_W[1].rgb;
  else if (idx == 2) c = u_W[2].rgb;
  else if (idx == 3) c = u_W[3].rgb;
  else if (idx == 4) c = u_W[4].rgb;
  else if (idx == 5) c = u_W[5].rgb;
  else if (idx == 6) c = u_W[6].rgb;
  else if (idx == 7) c = u_W[7].rgb;
  fragColor = vec4(c, 1.0);
}`,

  // Unified Exact 1:1 GPU Liquid Field Shader (all 9 drawWaterField passes across all 5 Water spells!)
  fieldFS: `#version 300 es
precision highp float;
out vec4 fragColor;

uniform vec2 u_origin;
uniform int u_kind;      // 0..8
uniform float u_time;
uniform float u_sh;
uniform int u_seed;
uniform vec4 u_p0;
uniform vec4 u_p1;
uniform vec4 u_p2;
uniform vec4 u_p3;
uniform vec4 u_W[9];
uniform vec3 u_glowFoam;
uniform vec3 u_glowAqua;
uniform vec3 u_glowDeep;
${GLSL_WATER_COMMON}
void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = pix - u_origin;
  float x = p.x;
  float y = p.y;
  float t = u_time;
  float lum = 0.0;
  float emit = 0.0;
  float emitScale = 0.28;

  if (u_kind == 0) {
    // Tidal Surge: Floor Surf Sheet (u_p0: cxSurf, rxSurf, rySurf, sheetEnv; u_p1: dissolve, crashFlash, 0, 0)
    emitScale = 0.30;
    float nx = (x - u_p0.x) / max(8.0, u_p0.y);
    float ny = (y - 9.0) / max(4.0, u_p0.z);
    float rEll = length(vec2(nx, ny));
    if (rEll > 1.24) discard;
    WaterFlow fl = evalWaterFlow(x * 0.92, y * 2.15, t, u_seed + 313, 0.072, -88.0, 3.0);
    float dEff = rEll - (fl.foam - 0.46) * 0.46;
    if (dEff > 0.96) discard;
    float dissolve = u_p1.x;
    float recedeCut = dissolve > 0.02 ? smoothstep(0.08, 0.88, dissolve * 1.18 - fl.foam * 0.72 - max(0.0, nx) * 0.16) : 0.0;
    float mask = clamp((0.96 - dEff) / 0.24, 0.0, 1.0) * (1.0 - recedeCut) * u_p0.w;
    if (mask < 0.08) discard;
    float leadFoam = smoothstep(0.35, 0.95, nx) * smoothstep(0.55, 0.95, dEff) * 0.46;
    float rimFoam = smoothstep(0.68, 0.96, dEff) * (0.28 + 0.34 * fl.foam);
    float foamWeb = smoothstep(0.56, 0.88, fl.foam) * 0.36;
    float causticLift = fl.caustic * 0.28;
    lum = clamp(0.22 + fl.body * 0.24 + causticLift + foamWeb + leadFoam + rimFoam + u_p1.y * 0.08, 0.16, 0.99) * (0.80 + 0.22 * mask);
    emit = lum > 0.72 ? (lum - 0.56) * 0.88 * mask : lum > 0.42 ? 0.18 * mask : 0.06 * mask;
  } else if (u_kind == 1) {
    // Tidal Surge: Breaking Wave Barrel
    // u_p0: crestX, waveH, overhang, lipDrop; u_p1: wavePitch, waveCollapse, waveAlive, tailLen
    // u_p2: pocketX, pocketY, pocketRx, pocketRy
    emitScale = 0.30;
    float crestX = u_p0.x, waveH = u_p0.y, overhang = u_p0.z, lipDrop = u_p0.w;
    float wavePitch = u_p1.x, waveCollapse = u_p1.y, waveAlive = u_p1.z, tailLen = u_p1.w;
    float rx = x - crestX;
    float ry = -y;
    float topH;
    if (rx <= 0.0) {
      if (rx < -tailLen) discard;
      float backU = clamp(1.0 + rx / tailLen, 0.0, 1.0);
      topH = waveH * pow(backU, 1.85);
    } else {
      float frontSpan = max(10.0, overhang + 12.0);
      float frontU = rx / frontSpan;
      if (frontU > 1.02) discard;
      topH = waveH * (1.0 - 0.56 * pow(clamp(frontU, 0.0, 1.02), 1.85)) - lipDrop * pow(clamp(frontU, 0.0, 1.0), 1.45);
      float lipThick = mix(22.0, 7.5, pow(clamp(frontU, 0.0, 1.0), 0.75)) * (0.65 + 0.35 * waveAlive);
      float lowerLim = crestX + mix(12.0, -4.0, clamp(ry / max(12.0, waveH * 0.45), 0.0, 1.0));
      if (ry < topH - lipThick && x > lowerLim) discard;
    }
    if (ry > topH + 12.0) discard;
    float footSpanX = rx < 0.0 ? tailLen * 0.92 : max(18.0, overhang * 0.50 + 14.0);
    float footFrac = clamp(abs(rx) / footSpanX, 0.0, 1.0);
    float baseFootY = mix(10.5, -2.0, pow(footFrac, 1.65));
    if (y > baseFootY + 4.0) discard;

    float pdx = (x - u_p2.x) / max(6.0, u_p2.z);
    float pdy = (y - u_p2.y) / max(6.0, u_p2.w);
    float pDist = length(vec2(pdx - pdy * 0.24, pdy));
    float lowerFrontLimit = crestX + mix(12.0, -4.0, clamp(ry / max(12.0, waveH * 0.45), 0.0, 1.0));
    bool inUnderArch = rx > 0.0 && ry < topH - mix(12.0, 20.0, clamp(1.0 - rx / max(10.0, overhang + 10.0), 0.0, 1.0));
    if (x > crestX - 10.0 && pDist < 0.88 && ry > 3.0 && rx <= overhang * 0.72) discard;

    float slopeShift = rx < 0.0 ? rx * 0.30 : -rx * 0.52;
    WaterFlow fl = evalWaterFlow(x + slopeShift, y - rx * 0.16, t, u_seed + 431, 0.082, -78.0, 22.0);

    float nearTop = clamp(1.0 - (topH - ry) / max(10.0, waveH * 0.34), 0.0, 1.0);
    float topRough = (fl.foam - 0.42) * mix(5.0, 13.0, nearTop) * (rx > -20.0 ? 1.2 : 0.72);
    float signedTop = (topH + topRough) - ry;
    if (signedTop <= 0.0) discard;

    float footRough = (fl.foam - 0.45) * 4.5;
    float footMask = clamp((baseFootY + footRough - y) / 5.5, 0.0, 1.0);
    float pocketMask = (x > crestX - 10.0 && ry > 3.0) ? clamp((pDist - 0.88) / 0.32, 0.0, 1.0) : 1.0;
    float underMask = inUnderArch ? clamp((lowerFrontLimit + (fl.foam - 0.45) * 6.0 - x) / 6.0, 0.0, 1.0) : 1.0;
    float breakHole = waveCollapse > 0.05 ? smoothstep(0.16, 0.88, waveCollapse * 1.18 - fl.foam * 0.65 - (rx > 0.0 ? 0.18 : 0.0)) : 0.0;
    float shapeMask = clamp(signedTop / 5.5, 0.0, 1.0) * footMask * pocketMask * underMask * (1.0 - breakHole) * waveAlive;
    if (shapeMask <= 0.06) discard;

    float hFrac = clamp((ry + 4.0) / max(12.0, topH + 4.0), 0.0, 1.0);
    float streamPhase = (ry * 0.15 - rx * 0.095) + fl.body * 2.2 - t * 6.8;
    float streamRib = pow(0.5 + 0.5 * sin(streamPhase), 2.6);
    float windowZone = exp(-pow((hFrac - 0.70) / 0.24, 2.0)) * smoothstep(-54.0, 10.0, rx);
    float coreInterior = smoothstep(0.18, 0.72, shapeMask);
    float barrelDepth = (x > crestX - 12.0 && pDist < 1.32) ? (1.0 - clamp((pDist - 0.88) / 0.44, 0.0, 1.0)) * 0.18 * coreInterior : 0.0;
    float baseDepth = (1.0 - hFrac) * 0.22 * coreInterior;
    float crestBand = clamp(1.0 - signedTop / mix(5.0, 12.0, smoothstep(-32.0, 14.0, rx)), 0.0, 1.0);
    float lipBoost = (rx > -2.0 && hFrac > 0.50) ? smoothstep(0.50, 0.94, hFrac) * 0.36 : 0.0;
    float footRoller = (y > baseFootY - 7.0 && rx > -28.0) ? (1.0 - clamp((baseFootY - y) / 9.0, 0.0, 1.0)) * (0.30 + 0.34 * fl.foam) : 0.0;
    float foamLace = crestBand * (0.48 + 0.52 * fl.foam) + lipBoost * (0.46 + 0.48 * fl.foam) + footRoller;
    float rimLift = (1.0 - coreInterior) * 0.16;

    lum = clamp((0.34 - baseDepth - barrelDepth + rimLift + hFrac * 0.22 + streamRib * 0.13 + windowZone * (0.22 + 0.26 * fl.caustic) + fl.caustic * 0.16 + foamLace) * u_sh, 0.10, 1.02);
    float aquaGlow = windowZone * 0.32 + fl.caustic * 0.22 + (1.0 - coreInterior) * 0.12;
    float foamGlow = lum > 0.80 ? (lum - 0.66) * 1.02 : 0.0;
    emit = clamp((aquaGlow + foamGlow) * shapeMask, 0.06, 0.76);
  } else if (u_kind == 2) {
    // Maelstrom Vortex: Whirlpool Basin (u_p0: basinRx, basinRy, poolFade, funnelDrop; u_p1: funnelAlive, 0, 0, 0)
    float dx = x / max(8.0, u_p0.x);
    float dy = (y - 10.0) / max(4.0, u_p0.y);
    float r2 = dx * dx + dy * dy;
    if (r2 > 1.24 || r2 < 0.01) discard;
    float r = sqrt(r2);
    float ang = atan(dy, dx);
    float swirlAngle = ang * 4.0 + log(r + 0.14) * 5.8 - t * 8.6;
    float armWave = 0.5 + 0.5 * sin(swirlAngle);
    if (r > 1.08 - (0.52 - armWave) * 0.28) discard;
    float secondaryArm = 0.5 + 0.5 * sin(swirlAngle * 1.5 + 1.9);
    WaterFlow fl = evalWaterFlow(x * 0.85, y * 1.9, t, u_seed + 47, 0.072, -62.0, 16.0);
    float outerEdge = 1.0 - (0.52 - armWave) * 0.30 + (fl.foam - 0.46) * 0.24;
    if (r > outerEdge) discard;
    float eyeCut = smoothstep(0.14, 0.28, r);
    float funnelDrop = u_p0.w;
    float collapseHole = funnelDrop > 0.05 ? smoothstep(0.14, 0.86, funnelDrop * 1.15 - armWave * 0.52 - fl.foam * 0.42) : 0.0;
    float mask = clamp((outerEdge - r) / 0.22, 0.0, 1.0) * eyeCut * (1.0 - collapseHole) * u_p0.z;
    if (mask <= 0.06) discard;
    float armFoam = pow(armWave, 3.6) * (0.34 + 0.32 * fl.foam);
    float eyeRim = exp(-pow((r - 0.28) / 0.10, 2.0)) * 0.24 * u_p1.x;
    float rimLift = (1.0 - smoothstep(0.16, 0.65, mask)) * 0.12;
    lum = clamp((0.22 + rimLift + armWave * 0.20 + secondaryArm * 0.08 + fl.caustic * 0.18 + armFoam + eyeRim) * u_sh, 0.14, 0.98);
    emit = clamp((armFoam * 0.42 + fl.caustic * 0.18 + eyeRim * 0.38) * mask, 0.05, 0.62);
  } else if (u_kind == 3) {
    // Maelstrom Vortex: Funneling Hydro-Cyclone (u_p0: funnelH, topR, botR, funnelDrop; u_p1: funnelAlive, 0, 0, 0)
    float funnelH = u_p0.x, topR = u_p0.y, botR = u_p0.z, funnelDrop = u_p0.w;
    float v = clamp((10.0 - y) / max(12.0, funnelH), -0.06, 1.12);
    if (v < 0.0 || v > 1.06) discard;
    float sway = sin(v * 3.8 - t * 6.8 + float(u_seed)) * (2.2 + v * 5.2);
    float dx = x - sway;
    float flare = pow(v, 1.38);
    float waistR = mix(botR, topR, flare) * (1.0 + 0.10 * sin(v * 8.0 - t * 11.0));
    float rNorm = abs(dx) / max(3.0, waistR);
    if (rNorm > 1.18) discard;
    float surfX = asin(clamp(dx / max(4.0, waistR * 1.15), -0.98, 0.98)) * 18.0;
    WaterFlow fl = evalWaterFlow(surfX, y * 0.85, t, u_seed + 257, 0.088, -110.0, -44.0);
    float q = rNorm - (fl.foam - 0.45) * (0.24 + 0.20 * v);
    if (q > 1.00) discard;
    float topMask = 1.0 - smoothstep(0.84, 1.06, v + (0.48 - fl.foam) * 0.24);
    float collapseHole = funnelDrop > 0.05 ? smoothstep(0.14, 0.88, funnelDrop * 1.22 - fl.foam * 0.62 - v * 0.16) : 0.0;
    float mask = clamp((1.00 - q) / 0.24, 0.0, 1.0) * topMask * (1.0 - collapseHole) * u_p1.x;
    if (mask <= 0.06) discard;
    float spiralPhase = v * 12.5 - t * 14.5 + (dx / max(6.0, waistR)) * 3.4 + fl.body * 1.6;
    float band1 = pow(0.5 + 0.5 * sin(spiralPhase), 3.2);
    float band2 = pow(0.5 + 0.5 * cos(spiralPhase * 0.65 - 1.2), 3.6);
    float coreInterior = smoothstep(0.18, 0.72, mask);
    float centerDepth = exp(-rNorm * rNorm * 3.2) * (0.22 - 0.10 * v) * coreInterior;
    float edgeBacklight = smoothstep(0.52, 0.98, rNorm) * 0.20;
    float crownFoam = smoothstep(0.74, 0.98, v) * (0.28 + 0.34 * fl.foam);
    float collarFoam = exp(-pow((v - 0.08) / 0.10, 2.0)) * (0.22 + 0.26 * fl.foam);
    lum = clamp((0.26 - centerDepth + edgeBacklight + band1 * (0.24 + 0.20 * fl.foam) + band2 * 0.14 + fl.caustic * 0.18 + crownFoam + collarFoam) * u_sh, 0.14, 0.99);
    float foamGlow = lum > 0.82 ? (lum - 0.68) * 0.90 : 0.0;
    emit = clamp((edgeBacklight * 0.48 + band1 * 0.20 + fl.caustic * 0.16 + foamGlow) * mask, 0.05, 0.64);
  } else if (u_kind == 4) {
    // Abyssal Geyser: Base Splash Collar (u_p0: collarRx, collarRy, collarEnv, 0)
    float nx = x / u_p0.x, ny = (y - 6.0) / u_p0.y;
    float r = length(vec2(nx, ny));
    if (r > 1.22) discard;
    WaterFlow fl = evalWaterFlow(x * 0.9, y * 2.1, t, u_seed + 149, 0.085, 0.0, -56.0);
    float dEff = r - (fl.foam - 0.45) * 0.42;
    if (dEff > 0.96) discard;
    float mask = clamp((0.96 - dEff) / 0.26, 0.0, 1.0) * u_p0.z;
    if (mask < 0.08) discard;
    lum = clamp(0.28 + fl.body * 0.22 + fl.caustic * 0.26 + smoothstep(0.45, 0.94, dEff) * 0.34 + smoothstep(0.54, 0.88, fl.foam) * 0.32, 0.18, 0.99);
    emit = clamp((lum > 0.72 ? (lum - 0.54) * 0.85 : 0.16) * mask, 0.05, 0.66);
  } else if (u_kind == 5) {
    // Abyssal Geyser: Vertical Column + Crown (u_p0: colH, colR, canopyOpen, dropU; u_p1: jetAlive, eruptPop, 0, 0)
    float colH = u_p0.x, colR = u_p0.y, canopyOpen = u_p0.z, dropU = u_p0.w;
    float v = clamp((6.0 - y) / max(12.0, colH), -0.06, 1.12);
    if (v < 0.0 || v > 1.08) discard;
    float sway = sin(v * 4.2 - t * 11.5 + float(u_seed)) * (1.2 + v * 1.8);
    float dx = x - sway;
    float rootFlare = 1.0 + 0.55 * exp(-v * 9.0);
    float crownBloom = 1.0 + smoothstep(0.66, 1.0, v) * mix(0.25, 1.65, canopyOpen);
    float localR = colR * rootFlare * crownBloom;
    float rNorm = abs(dx) / max(2.0, localR);
    if (rNorm > 1.38) discard;
    WaterFlow fl = evalWaterFlow(dx * 1.15, y * 0.65, t, u_seed + 307, 0.082, 0.0, 145.0);
    float q = rNorm - (fl.foam - 0.45) * (0.28 + 0.34 * smoothstep(0.62, 1.0, v));
    if (q > 1.02) discard;
    float crownDomed = v > 0.82 ? smoothstep(0.82, 1.08, v + rNorm * rNorm * 0.16 + (0.48 - fl.foam) * 0.24) : 0.0;
    float collapseHole = dropU > 0.05 ? smoothstep(0.14, 0.88, dropU * 1.18 - fl.foam * 0.62 - (1.0 - v) * 0.22) : 0.0;
    float mask = clamp((1.02 - q) / 0.22, 0.0, 1.0) * (1.0 - crownDomed) * (1.0 - collapseHole) * u_p1.x;
    if (mask <= 0.06) discard;
    float jetStreak = pow(0.5 + 0.5 * sin(dx * 0.42 + fl.body * 2.2), 2.4);
    float coreInterior = smoothstep(0.18, 0.72, mask);
    float innerDepth = exp(-rNorm * rNorm * 3.8) * (1.0 - v * 0.55) * 0.18 * coreInterior;
    float rimTranslucent = smoothstep(0.42, 0.96, rNorm) * 0.24;
    float crownFoam = smoothstep(0.68, 0.98, v) * (0.36 + 0.44 * fl.foam);
    float rootFoam = exp(-v * 7.5) * (0.28 + 0.32 * fl.foam);
    lum = clamp((0.34 - innerDepth + rimTranslucent + jetStreak * 0.18 + fl.caustic * 0.24 + crownFoam + rootFoam + u_p1.y * 0.12) * u_sh, 0.16, 1.01);
    float foamGlow = lum > 0.80 ? (lum - 0.66) * 0.96 : 0.0;
    emit = clamp((rimTranslucent * 0.52 + fl.caustic * 0.22 + foamGlow) * mask, 0.06, 0.70);
  } else if (u_kind == 6) {
    // Monsoon Deluge: Flooded Lacy Floor Wash (u_p0: rxW, ryW, dissolve, floorWet)
    emitScale = 0.26;
    float nx = x / u_p0.x, ny = (y - 8.0) / u_p0.y;
    float r = length(vec2(nx, ny));
    if (r > 1.18) discard;
    WaterFlow fl = evalWaterFlow(x * 0.95, y * 2.3, t, u_seed + 113, 0.078, -94.0, 8.0);
    float dEff = r - (fl.foam - 0.46) * 0.38;
    if (dEff > 0.94) discard;
    float patchM = smoothstep(0.40, 0.80, fl.caustic * 0.65 + fl.foam * 0.55) * (1.0 - u_p0.z * 0.85);
    float mask = clamp((0.94 - dEff) / 0.24, 0.0, 1.0) * patchM * u_p0.w;
    if (mask < 0.10) discard;
    lum = clamp((0.28 + fl.caustic * 0.38 + fl.foam * 0.34) * u_sh, 0.20, 0.97);
    emit = clamp((fl.caustic * 0.32 + (lum > 0.78 ? 0.30 : 0.10)) * mask, 0.05, 0.60);
  } else if (u_kind == 7) {
    // Hydro Torrent: Pressurized Swirling Nozzle Orb (u_p0: startX, orbR, chargeFade, launchPop)
    float dx = x - u_p0.x, dy = y + 14.0;
    float r = length(vec2(dx, dy)) / u_p0.y;
    if (r > 1.24) discard;
    float ang = atan(dy, dx);
    float swirl = 0.5 + 0.5 * sin(ang * 3.0 + r * 4.5 - t * 14.0);
    WaterFlow fl = evalWaterFlow(dx * 1.1, dy * 1.1, t, u_seed + 43, 0.12, -90.0, 22.0);
    float dEff = r - (fl.foam - 0.45) * 0.28;
    if (dEff > 0.98) discard;
    float mask = clamp((0.98 - dEff) / 0.24, 0.0, 1.0) * u_p0.z;
    if (mask < 0.08) discard;
    float rimLit = smoothstep(0.42, 0.95, r) * 0.28;
    lum = clamp((0.32 + swirl * 0.24 + fl.caustic * 0.26 + rimLit + u_p0.w * 0.18) * u_sh, 0.18, 1.0);
    emit = clamp((rimLit * 0.55 + swirl * 0.20 + (lum > 0.80 ? 0.30 : 0.10)) * mask, 0.06, 0.68);
  } else {
    // Hydro Torrent: Main Braided Horizontal Stream (u_p0: tailX, headX, beamHalfH, shutU; u_p1: jetAlive, launchPop, 0, 0)
    float tailX = u_p0.x, headX = u_p0.y, beamHalfH = u_p0.z, shutU = u_p0.w;
    float span = max(10.0, headX - tailX);
    float u = (x - tailX) / span;
    if (u < -0.05 || u > 1.08) discard;
    float waveY = -14.0 + sin(x * 0.065 - t * 18.0 + float(u_seed)) * (2.0 + u * 2.4);
    float dy = y - waveY;
    float nozzleFlare = 1.0 + 0.28 * exp(-max(0.0, u) * 7.5);
    float noseTaper = u > 0.82 ? pow(clamp(1.0 - (u - 0.82) / 0.24, 0.0, 1.0), 0.72) : 1.0;
    float tailTaper = u < 0.10 ? smoothstep(-0.04, 0.10, u) : 1.0;
    float localH = beamHalfH * nozzleFlare * noseTaper * tailTaper;
    if (localH < 1.0) discard;
    float rNorm = abs(dy) / localH;
    if (rNorm > 1.42) discard;
    WaterFlow fl = evalWaterFlow(x * 0.58, dy * 1.25, t, u_seed + 173, 0.088, -185.0, 0.0);
    float q = rNorm - (fl.foam - 0.45) * 0.42;
    if (q > 1.02) discard;
    float shutHole = shutU > 0.05 ? smoothstep(0.14, 0.88, shutU * 1.18 - fl.foam * 0.65 - u * 0.18) : 0.0;
    float mask = clamp((1.02 - q) / 0.22, 0.0, 1.0) * (1.0 - shutHole) * u_p1.x;
    if (mask <= 0.06) discard;
    float helixA = sin(x * 0.11 - t * 22.0) * localH * 0.46;
    float dH1 = exp(-pow((dy - helixA) / max(2.2, localH * 0.26), 2.0));
    float dH2 = exp(-pow((dy + helixA) / max(2.2, localH * 0.26), 2.0));
    float braid = clamp(dH1 * 0.52 + dH2 * 0.36, 0.0, 0.65);
    float coreInterior = smoothstep(0.18, 0.72, mask);
    float centerDepth = exp(-rNorm * rNorm * 4.5) * 0.14 * coreInterior;
    float rimTranslucent = smoothstep(0.48, 0.96, rNorm) * 0.24;
    float noseFoam = smoothstep(0.76, 1.0, u) * (0.34 + 0.32 * fl.foam);
    lum = clamp((0.34 - centerDepth + rimTranslucent + braid * (0.42 + 0.28 * fl.foam) + fl.caustic * 0.20 + noseFoam + u_p1.y * 0.14) * u_sh, 0.16, 1.01);
    float foamGlow = lum > 0.80 ? (lum - 0.66) * 0.95 : 0.0;
    emit = clamp((braid * 0.34 + rimTranslucent * 0.48 + fl.caustic * 0.18 + foamGlow) * mask, 0.06, 0.68);
  }

  if (lum <= 0.04) discard;
  vec3 col = waterShadeColor(lum, emit, emitScale, u_W, u_glowFoam, u_glowAqua, u_glowDeep);
  fragColor = vec4(col, 1.0);
}`,
};

// ============================================================================
// Context-Scoped GPU Resources & WaterBatch Helper
// ============================================================================
const MAX_RIBBON_SEGS = 256;

function getWaterGpu(st, passes) {
  let res = st.customRes.waterGpu;
  if (res) return res;
  const { gl } = st;
  const progs = {
    mist: passes.getOrCreateProgram(st, 'waterMistCaustic', BOX_VS, WATER_SHADERS.mistCausticFS),
    arc: passes.getOrCreateProgram(st, 'waterSurfArc', BOX_VS, WATER_SHADERS.surfArcFS),
    ribbon: passes.getOrCreateProgram(st, 'waterRibbon', WATER_SHADERS.ribbonVS, WATER_SHADERS.ribbonFS),
    field: passes.getOrCreateProgram(st, 'waterField', BOX_VS, WATER_SHADERS.fieldFS),
  };

  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);

  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  const data = new Float32Array(MAX_RIBBON_SEGS * 12);
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  const stride = 12 * 4;
  for (let i = 0; i < 3; i++) {
    gl.enableVertexAttribArray(i + 1);
    gl.vertexAttribPointer(i + 1, 4, gl.FLOAT, false, stride, i * 16);
    gl.vertexAttribDivisor(i + 1, 1);
  }
  gl.bindVertexArray(null);

  res = { progs, ribInst: { vao, buf, data, maxCount: MAX_RIBBON_SEGS } };
  st.customRes.waterGpu = res;
  return res;
}

class WaterBatch {
  constructor(st, passes, ox, oy) {
    this.st = st;
    this.gl = st.gl;
    this.gpu = getWaterGpu(st, passes);
    this.draw2d = new GpuDraw2D(st, passes, ox, oy);
    this.ox = ox;
    this.oy = oy;
    this.ribCount = 0;
  }

  flushRibbons() {
    if (!this.ribCount) return;
    const { gl, gpu } = this;
    const inst = gpu.ribInst;
    const p = gpu.progs.ribbon;
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(p.prog);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform4fv(p.u.u_W, WATER_PAL.wFlat);
    gl.bindVertexArray(inst.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst.data.subarray(0, this.ribCount * 12));
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.ribCount);
    gl.bindVertexArray(null);
    this.ribCount = 0;
  }

  flushAll() {
    this.flushRibbons();
    this.draw2d.flushAll();
  }

  drawMistOrCaustic(cx, cy, rx, ry, t, seed, intensity, flowX, flowY, mode) {
    if (intensity <= 0.01 || rx < 4 || ry < 2) return;
    this.flushAll();
    const { gl, gpu, st } = this;
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    const p = gpu.progs.mist;
    gl.useProgram(p.prog);
    gl.uniform4f(p.u.u_box, this.ox + cx - rx - 1, this.oy + cy - ry - 1, this.ox + cx + rx + 1, this.oy + cy + ry + 1);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform4f(p.u.u_geom, cx, cy, rx, ry);
    gl.uniform4f(p.u.u_params, t, intensity, flowX, flowY);
    gl.uniform1f(p.u.u_mode, mode);
    gl.uniform1i(p.u.u_seed, seed | 0);
    gl.uniform3fv(p.u.u_glowFoam, WATER_PAL.glowFoam);
    gl.uniform3fv(p.u.u_glowAqua, WATER_PAL.glowAqua);
    gl.uniform3fv(p.u.u_glowDeep, WATER_PAL.glowDeep);
    gl.bindVertexArray(st.quadVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  drawSurfArc(cx, cy, rx, ry, aCenter, aSpan, fade, seed, maxThick = 2.6) {
    if (fade <= 0.04 || rx < 4 || ry < 1.5 || aSpan < 0.08) return;
    this.flushAll();
    const { gl, gpu, st } = this;
    const padX = Math.ceil(rx + maxThick + 3);
    const padY = Math.ceil(ry + maxThick + 3);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const p = gpu.progs.arc;
    gl.useProgram(p.prog);
    gl.uniform4f(p.u.u_box, this.ox + cx - padX, this.oy + cy - padY, this.ox + cx + padX, this.oy + cy + padY);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform4f(p.u.u_geom, cx, cy, rx, ry);
    gl.uniform4f(p.u.u_arc, aCenter, aSpan, fade, maxThick);
    gl.uniform1i(p.u.u_seed, seed | 0);
    gl.uniform4fv(p.u.u_W, WATER_PAL.wFlat);
    gl.uniform3fv(p.u.u_glowFoam, WATER_PAL.glowFoam);
    gl.uniform3fv(p.u.u_glowAqua, WATER_PAL.glowAqua);
    gl.bindVertexArray(st.quadVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  drawField(x0, y0, x1, y1, kind, t, sh, seed, p0, p1 = [0, 0, 0, 0], p2 = [0, 0, 0, 0]) {
    if (x0 >= x1 || y0 >= y1) return;
    this.flushAll();
    const { gl, gpu, st } = this;
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    const p = gpu.progs.field;
    gl.useProgram(p.prog);
    gl.uniform4f(p.u.u_box, this.ox + x0 - 1, this.oy + y0 - 1, this.ox + x1 + 1, this.oy + y1 + 1);
    gl.uniform2f(p.u.u_origin, this.ox, this.oy);
    gl.uniform1i(p.u.u_kind, kind);
    gl.uniform1f(p.u.u_time, t);
    gl.uniform1f(p.u.u_sh, sh);
    gl.uniform1i(p.u.u_seed, seed | 0);
    gl.uniform4f(p.u.u_p0, p0[0], p0[1], p0[2], p0[3]);
    gl.uniform4f(p.u.u_p1, p1[0], p1[1], p1[2], p1[3]);
    gl.uniform4f(p.u.u_p2, p2[0], p2[1], p2[2], p2[3]);
    gl.uniform4fv(p.u.u_W, WATER_PAL.wFlat);
    gl.uniform3fv(p.u.u_glowFoam, WATER_PAL.glowFoam);
    gl.uniform3fv(p.u.u_glowAqua, WATER_PAL.glowAqua);
    gl.uniform3fv(p.u.u_glowDeep, WATER_PAL.glowDeep);
    gl.bindVertexArray(st.quadVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  addLiquidRibbon(pts, baseW, tipW, fade, seed, foamBias = 0.58) {
    if (!pts || pts.length < 2 || fade <= 0.04) return;
    const inst = this.gpu.ribInst;
    const n = pts.length;
    for (let i = 0; i < n - 1; i++) {
      const u0 = i / (n - 1);
      const u1 = (i + 1) / (n - 1);
      const r0 = lerp(baseW, tipW, Math.pow(u0, 0.88)) * (1 + 0.14 * Math.sin(u0 * Math.PI * 2.5 + seed)) * (0.52 + 0.48 * fade);
      const r1 = lerp(baseW, tipW, Math.pow(u1, 0.88)) * (1 + 0.14 * Math.sin(u1 * Math.PI * 2.5 + seed)) * (0.52 + 0.48 * fade);
      if (r0 < 0.45 && r1 < 0.45) continue;
      if (this.ribCount >= inst.maxCount) this.flushRibbons();
      const b = this.ribCount * 12;
      const d = inst.data;
      d[b + 0] = pts[i][0]; d[b + 1] = pts[i][1];
      d[b + 2] = pts[i + 1][0]; d[b + 3] = pts[i + 1][1];
      d[b + 4] = r0; d[b + 5] = r1; d[b + 6] = u0; d[b + 7] = u1;
      d[b + 8] = fade; d[b + 9] = seed; d[b + 10] = foamBias; d[b + 11] = 0;
      this.ribCount++;
      if (i % 2 === 0) {
        this.draw2d.addGlow(pts[i + 1][0], pts[i + 1][1], r1 * 2.2 + 4, u1 > 0.65 ? WATER_PAL.glowFoam : WATER_PAL.glowAqua, (0.09 + 0.08 * u1) * fade);
      }
    }
  }

  addWaterDroplet(x, y, vx, vy, size, fade, glint = 0.65) {
    if (fade <= 0.05) return;
    const { W } = WATER_PAL;
    const sp = Math.hypot(vx, vy);
    const ux = sp > 4 ? vx / sp : 0;
    const uy = sp > 4 ? vy / sp : 1;
    if (sp > 42) {
      const tailLen = clamp(sp * 0.025 * size * 0.72, 1.5, 6.2);
      this.draw2d.addLine(x - ux * tailLen, y - uy * tailLen, x, y, fade > 0.55 ? W[3] : W[4], 0.52);
    }
    if (size >= 1.85 && fade > 0.35) {
      this.draw2d.addPx(x, y + 1, W[5]);
      this.draw2d.addPx(x + 1, y + 1, W[5]);
      this.draw2d.addPx(x - 1, y, W[3]);
      this.draw2d.addPx(x + 1, y, W[4]);
      this.draw2d.addPx(x, y, W[2]);
      this.draw2d.addPx(x, y - 1, W[1]);
      this.draw2d.addPx(x - 1, y - 1, glint > 0.42 ? W[0] : W[1]);
      this.draw2d.addGlow(x, y, 4.8 + size * 1.1, WATER_PAL.glowAqua, (0.16 + 0.12 * glint) * fade);
    } else if (size >= 1.25) {
      this.draw2d.addPx(x, y + 1, W[4]);
      this.draw2d.addPx(x, y, glint > 0.48 ? W[0] : W[2]);
      this.draw2d.addGlow(x, y, 3.8, WATER_PAL.glowAqua, 0.15 * fade);
    } else {
      this.draw2d.addPx(x, y, glint > 0.58 ? W[0] : W[2]);
      if (glint > 0.52) this.draw2d.addGlow(x, y, 3.0, WATER_PAL.glowFoam, 0.14 * fade);
    }
  }

  addFoamMote(x, y, vx, vy, life01, isGlint, twinkle = 1) {
    if (life01 <= 0.04 || twinkle <= 0.14) return;
    const { W } = WATER_PAL;
    const inten = clamp(life01 * twinkle, 0, 1);
    if (isGlint && inten > 0.42) {
      const arm = inten > 0.80 ? 2 : 1;
      this.draw2d.addPx(x, y, W[0]);
      for (let d = 1; d <= arm; d++) {
        const col = d === 1 ? W[2] : W[4];
        this.draw2d.addPx(x - d, y, col); this.draw2d.addPx(x + d, y, col);
        this.draw2d.addPx(x, y - d, col); this.draw2d.addPx(x, y + d, col);
      }
      this.draw2d.addGlow(x, y, 4.4 + arm * 1.2, WATER_PAL.glowAqua, 0.22 * inten);
      return;
    }
    const sp = Math.hypot(vx, vy);
    if (sp > 52) {
      const len = clamp(sp * 0.022, 1.1, 4.0);
      this.draw2d.addLine(x - (vx / sp) * len, y - (vy / sp) * len, x, y, W[4], 0.52);
    }
    this.draw2d.addPx(x, y, inten > 0.65 ? W[0] : inten > 0.35 ? W[2] : W[4]);
    this.draw2d.addGlow(x, y, 3.2, WATER_PAL.glowAqua, 0.15 * inten);
  }
}

// Shared Water Chiaroscuro Stage Lighting Helper
function makeWaterLighting(dur, endFadeFn, waveTimes, side = 'enemy') {
  return (_fx, realT, L) => {
    if (realT < 0 || realT >= dur) return null;
    const endFade = endFadeFn(realT);
    if (endFade <= 0.01) return null;
    const startIn = smooth(0.0, 0.22, realT);
    const sh = waterShimmer(realT, 19);
    let skyFlash = 0;
    for (const wt of waveTimes) {
      const dt = realT - wt;
      if (dt >= -0.02 && dt < 0.16) {
        const p = dt < 0.02 ? smooth(-0.02, 0.02, dt) : Math.pow(1 - smooth(0.02, 0.16, dt), 1.6);
        skyFlash = Math.max(skyFlash, p * 0.16);
      }
    }
    const dimBoost = 0.20 * startIn * endFade;
    return {
      dimBoost,
      mood: {
        tint: [0.16, 0.52, 0.86],
        dimBoost,
        side,
        x: L.tx,
        y: clamp((L.ty - 24) * (214 / 270), 64, 178),
        radius: 175,
        strength: clamp((0.24 + skyFlash * 0.6) * startIn * endFade, 0, 0.36),
        skyFlash,
      },
      floorLights: [
        {
          x: L.tx,
          y: L.ty + 4,
          radius: 0.34,
          r: 0.22,
          g: 0.78,
          b: 1.0,
          power: clamp((0.46 + skyFlash * 1.4) * startIn * endFade * sh, 0, 0.82),
        },
      ],
      elementLight: {
        x: L.tx,
        y: L.ty - 28,
        radius: 175,
        intensity: clamp((0.68 + skyFlash * 1.6) * startIn * endFade, 0, 1.15),
        flash: skyFlash * 1.1,
        flicker: sh,
        rimColor: [142, 236, 255],
        coreColor: [42, 186, 238],
        tintColor: [38, 168, 228],
      },
    };
  };
}

// ============================================================================
// 1. TIDAL SURGE (key: 'tidal-surge', 2.6s)
// ============================================================================
function renderTidalSurgeBack(ctx, L, t) {
  const S = 19 * 29;
  const endFade = 1 - smooth(2.02, 2.48, t);
  if (endFade <= 0.01) return;
  const sh = waterShimmer(t, S);
  const buildU = seg(t, 0.0, 0.38);
  const waveRise = smooth(0.12, 0.56, t);
  const wavePitch = smooth(0.56, 1.14, t);
  const waveCollapse = smooth(0.96, 1.46, t);
  const waveAlive = waveRise * (1 - ease.inQuad(waveCollapse));
  const crashFlash = Math.exp(-Math.pow((t - 1.06) / 0.14, 2));
  const washRise = ease.outCubic(seg(t, 0.84, 1.54));
  const washFade = 1 - smooth(1.66, 2.42, t);
  const marchU = seg(t, 0.18, 1.48);
  const crestX = lerp(-82, 32, ease.outQuad(marchU) * 0.65 + marchU * 0.35);
  const waveH = lerp(18, 78, ease.outCubic(seg(t, 0.18, 0.84))) * (1 - ease.inQuad(waveCollapse) * 0.88);
  const overhang = lerp(5, 34, ease.outQuad(wavePitch)) * (1 - waveCollapse * 0.45);

  const b = new WaterBatch(ctx.st, ctx.passes, L.tx, L.ty);

  // Floor caustic pool
  const poolCx = lerp(-44, 14, ease.outQuad(seg(t, 0.04, 1.50)));
  const poolRx = lerp(28, 84, clamp(buildU * 0.45 + washRise * 0.58, 0, 1)) * (0.76 + 0.24 * endFade);
  const poolInt = (smooth(0.0, 0.22, t) * 0.26 + crashFlash * 0.16 + washRise * 0.22 * washFade) * sh * endFade;
  b.drawMistOrCaustic(poolCx, 8, poolRx, poolRx * 0.27, t, S + 11, poolInt, -2.5, 0, 1);

  // Surf-arcs
  for (let i = 0; i < 4; i++) {
    const r = rng(S + 41, i);
    const age = t - (0.02 + i * 0.11);
    if (age < 0 || age > 0.64) continue;
    const u = age / 0.64;
    const rx = lerp(10, 52 + i * 7, ease.outCubic(u));
    b.drawSurfArc(-52 + i * 8, 8, rx, rx * 0.27, r.range(-0.3, Math.PI + 0.3), r.range(0.55, 0.95), (1 - u) * 0.80 * endFade, S + 55 + i * 11, lerp(2.6, 1.1, u));
  }
  for (let i = 0; i < 6; i++) {
    const r = rng(S + 97, i);
    const age = t - (1.00 + (i % 3) * 0.14 + r.range(0, 0.06));
    if (age < 0 || age > 0.90) continue;
    const u = age / 0.90;
    const rx = Math.min(82, lerp(14, 72 + (i % 3) * 8, ease.outCubic(u)));
    const aCenter = (i % 2 === 0 ? 0.35 : Math.PI - 0.35) + r.range(-0.45, 0.45);
    b.drawSurfArc(16 + (i % 2) * 14, 9, rx, rx * 0.26, aCenter, r.range(0.50, 0.90), smooth(0, 0.08, u) * (1 - u) * endFade * 0.86, S + 123 + i * 13, lerp(3.0, 1.1, u));
  }

  // Undertow pulling current streaks
  if (t < 0.56) {
    const utFade = smooth(0.02, 0.12, t) * (1 - smooth(0.32, 0.54, t));
    if (utFade > 0.03) {
      for (let i = 0; i < 6; i++) {
        const r = rng(S + 151, i);
        const u = seg(t, r.range(0.0, 0.10), r.range(0.34, 0.52));
        if (u <= 0 || u >= 1) continue;
        const yBase = r.range(-2, 16);
        const headX = lerp(r.range(38, 76), r.range(-66, -42), ease.inQuad(u));
        const len = lerp(20, 32, Math.sin(u * Math.PI));
        const pts = [];
        for (let k = 0; k <= 5; k++) {
          const f = k / 5;
          pts.push([clamp(headX + f * len, -108, 108), yBase - (1 - f) * (1 - f) * lerp(0, 15, u) + Math.sin(f * 3.5 + i) * 1.4]);
        }
        b.addLiquidRibbon(pts, 2.3, 0.65, utFade * Math.sin(u * Math.PI), S + 170 + i, 0.55);
      }
    }
  }

  // Back sea-spray mist
  const mistA = (waveAlive * 0.18 + crashFlash * 0.22 + washRise * washFade * 0.12) * sh * endFade;
  if (mistA > 0.015) {
    b.drawMistOrCaustic(clamp(crestX + overhang * 0.35, -70, 56), -waveH * 0.44 - 8, 56, 40, t, S + 211, mistA, -2.4, -0.5, 0);
  }

  // Floor surf sheet
  if (t >= 0.26 && washFade > 0.02) {
    const sheetLeft = lerp(-94, -76, seg(t, 0.30, 2.25));
    const sheetRight = clamp(lerp(crestX + 18, 96, ease.outCubic(seg(t, 0.82, 1.66))), -68, 98);
    const sheetEnv = smooth(0.26, 0.56, t) * washFade * endFade;
    const dissolve = smooth(1.42, 2.40, t);
    if (sheetRight > sheetLeft + 14 && sheetEnv > 0.02) {
      const cxSurf = (sheetLeft + sheetRight) * 0.5;
      const rxSurf = (sheetRight - sheetLeft) * 0.5;
      const rySurf = lerp(12, 18, clamp(washRise + waveRise * 0.4, 0, 1));
      b.drawField(
        Math.max(-114, Math.floor(sheetLeft - 6)), Math.floor(8 - rySurf - 6),
        Math.min(114, Math.ceil(sheetRight + 6)), Math.min(34, Math.ceil(8 + rySurf + 6)),
        0, t, sh, S, [cxSurf, rxSurf, rySurf, sheetEnv], [dissolve, crashFlash, 0, 0],
      );
    }
  }
  b.flushAll();
}

function renderTidalSurgeFront(ctx, L, t) {
  const S = 19 * 29;
  const endFade = 1 - smooth(2.02, 2.48, t);
  if (endFade <= 0.01) return;
  const sh = waterShimmer(t, S);
  const waveRise = smooth(0.12, 0.56, t);
  const wavePitch = smooth(0.56, 1.14, t);
  const waveCollapse = smooth(0.96, 1.46, t);
  const waveAlive = waveRise * (1 - ease.inQuad(waveCollapse));
  const crashFlash = Math.exp(-Math.pow((t - 1.06) / 0.14, 2));
  const marchU = seg(t, 0.18, 1.48);
  const crestX = lerp(-82, 32, ease.outQuad(marchU) * 0.65 + marchU * 0.35);
  const waveH = lerp(18, 78, ease.outCubic(seg(t, 0.18, 0.84))) * (1 - ease.inQuad(waveCollapse) * 0.88);
  const overhang = lerp(5, 34, ease.outQuad(wavePitch)) * (1 - waveCollapse * 0.45);
  const lipDrop = ease.inQuad(smooth(0.76, 1.18, t)) * 28;

  const b = new WaterBatch(ctx.st, ctx.passes, L.tx, L.ty);

  // Main breaking ocean wave barrel
  if (waveAlive > 0.03 && waveH > 8) {
    const tailLen = 80;
    const pocketX = crestX + overhang * 0.56 + 6;
    const pocketY = -waveH * 0.40 + lipDrop * 0.35;
    const pocketRx = lerp(12, 25, wavePitch);
    const pocketRy = Math.max(9, waveH * lerp(0.28, 0.36, wavePitch));
    b.drawField(
      Math.max(-114, Math.floor(crestX - tailLen - 8)), Math.max(-124, Math.floor(-waveH - 18)),
      Math.min(112, Math.ceil(crestX + overhang + 24)), 20,
      1, t, sh, S,
      [crestX, waveH, overhang, lipDrop],
      [wavePitch, waveCollapse, waveAlive, tailLen],
      [pocketX, pocketY, pocketRx, pocketRy],
    );

    for (let i = 0; i < 5; i++) {
      const r = rng(S + 577, i);
      const spanU = lerp(0.18, 0.94, i / 4);
      const frontSpan = Math.max(10, overhang + 12);
      const localArchH = waveH * (1.0 - 0.56 * Math.pow(spanU, 1.85)) - lipDrop * Math.pow(spanU, 1.45);
      const startX = crestX + spanU * frontSpan - 2 + r.range(-1.5, 1.5);
      const startY = -localArchH + 3 + r.range(-2, 3);
      const whipLen = lerp(8, 20, wavePitch) * r.range(0.78, 1.18) * waveAlive;
      if (whipLen < 5) continue;
      const pts = [];
      for (let k = 0; k <= 5; k++) {
        const f = k / 5;
        const ang = lerp(0.15 + spanU * 0.55, 1.25 + spanU * 0.45, f);
        pts.push([clamp(startX + Math.cos(ang * 0.65) * whipLen * f + f * f * 5, -110, 110), clamp(startY + Math.sin(ang) * whipLen * f * 0.78, -120, 24)]);
      }
      b.addLiquidRibbon(pts, r.range(2.2, 3.2), 0.65, waveAlive * (0.68 + 0.30 * wavePitch), S + 601 + i * 7, 0.76);
    }
    b.draw2d.addGlow(clamp(crestX + overhang * 0.20, -76, 70), -waveH * 0.54, 46, WATER_PAL.glowDeep, 0.26 * waveAlive * sh);
    b.draw2d.addGlow(clamp(crestX + overhang * 0.55, -72, 76), -waveH * 0.70, 30, WATER_PAL.glowAqua, 0.22 * waveAlive * wavePitch * sh);
  }

  // Crash crown plume
  if (t >= 0.94 && t < 1.88) {
    for (let i = 0; i < 9; i++) {
      const r = rng(S + 733, i);
      const age = t - (0.96 + r.range(0.0, 0.14));
      const life = r.range(0.46, 0.76);
      if (age < 0 || age > life) continue;
      const u = age / life;
      const fade = smooth(0, 0.10, u) * (1 - smooth(0.54, 1.0, u)) * endFade;
      if (fade <= 0.04) continue;
      const frac = i / 8;
      const ang = lerp(-Math.PI * 0.76, -Math.PI * 0.10, frac) + r.range(-0.08, 0.08);
      const spd = r.range(72, 138);
      const bx = 24 + lerp(-14, 18, frac);
      const by = 6 + r.range(-4, 4);
      const pts = [];
      for (let k = 0; k <= 6; k++) {
        const sampleAge = Math.max(0, age - (1 - k / 6) * 0.13);
        const tr = spd * (1 - Math.exp(-sampleAge * 1.65)) / 1.65;
        pts.push([clamp(bx + Math.cos(ang) * tr + sampleAge * 22, -110, 110), clamp(by + Math.sin(ang) * tr + 110 * sampleAge * sampleAge, -120, 24)]);
      }
      b.addLiquidRibbon(pts, r.range(3.0, 4.8) * (1 - u * 0.45), 0.75, fade, S + 761 + i * 11, 0.84);
    }
    if (crashFlash > 0.04) {
      b.drawMistOrCaustic(34, -20, 52 * (0.65 + 0.35 * crashFlash), 36 * (0.65 + 0.35 * crashFlash), t, S + 809, 0.24 * crashFlash, -2.0, -1.2, 0);
      b.draw2d.addGlow(32, -14, 40 * crashFlash + 12, WATER_PAL.glowAqua, 0.26 * crashFlash);
      b.draw2d.addGlow(28, -8, 52 * crashFlash + 14, WATER_PAL.glowDeep, 0.22 * crashFlash);
    }
  }

  // Teardrop spray droplets & floor micro-splashes
  for (let i = 0; i < 58; i++) {
    const r = rng(S + 911, i);
    const isCrashDrop = i >= 20;
    const born = isCrashDrop ? 1.00 + r.range(-0.02, 0.24) : 0.30 + r.range(0.0, 0.76);
    const life = r.range(0.50, 1.04);
    const age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const fade = smooth(0, 0.06, u) * (1 - smooth(0.68, 1.0, u)) * endFade;
    if (fade <= 0.04) continue;
    let sx, sy, vx0, vy0;
    if (isCrashDrop) {
      const ang = r.range(-Math.PI * 0.86, -Math.PI * 0.08);
      const spd = r.range(68, 168);
      sx = 22 + r.range(-16, 20); sy = -6 + r.range(-10, 8);
      vx0 = Math.cos(ang) * spd + 20; vy0 = Math.sin(ang) * spd;
    } else {
      const bMarch = seg(born, 0.18, 1.48);
      const bCrestX = lerp(-82, 32, ease.outQuad(bMarch) * 0.65 + bMarch * 0.35);
      const bWaveH = lerp(18, 78, ease.outCubic(seg(born, 0.18, 0.84)));
      sx = bCrestX + r.range(-8, 22); sy = -bWaveH * r.range(0.55, 0.98);
      vx0 = r.range(36, 114); vy0 = r.range(-84, -18);
    }
    const px = sx + vx0 * age * (1 - 0.18 * age);
    const rawY = sy + vy0 * age + 112.5 * age * age;
    const floorY = 6 + r.range(-2, 16);
    if (px < -112 || px > 112 || rawY < -122) continue;
    if (rawY > floorY) {
      const hitAge = (rawY - floorY) / Math.max(30, Math.abs(vy0 + 225 * age));
      if (hitAge < 0.16 && floorY < 30) {
        const popU = hitAge / 0.16;
        const rPop = lerp(1.5, 4.8, popU);
        const col = popU < 0.45 ? WATER_PAL.W[0] : WATER_PAL.W[2];
        b.draw2d.addPx(px - rPop, floorY, col);
        b.draw2d.addPx(px + rPop, floorY, col);
        b.draw2d.addPx(px, floorY - (1 - popU) * 3.0, WATER_PAL.W[0]);
        if (popU < 0.55) b.draw2d.addGlow(px, floorY, 4.0, WATER_PAL.glowAqua, 0.16 * (1 - popU) * fade);
      }
      continue;
    }
    b.addWaterDroplet(px, rawY, vx0 * (1 - 0.36 * age), vy0 + 225 * age, r.range(1.0, 2.2), fade, 0.45 + 0.55 * Math.sin(t * 20 + i * 2.9));
  }

  // Sea-spray motes
  for (let i = 0; i < 44; i++) {
    const r = rng(S + 1103, i);
    const born = (i < 16 ? 0.38 : 1.04) + r.range(0.0, 0.56);
    const life = r.range(0.66, 1.28);
    const age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const env = smooth(0, 0.12, u) * (1 - smooth(0.54, 1.0, u)) * endFade;
    if (env <= 0.04) continue;
    const sx = i < 16 ? r.range(-56, 18) : r.range(-8, 62);
    const sy = i < 16 ? r.range(-68, -12) : r.range(-52, 12);
    const px = sx + r.range(12, 42) * age;
    const py = sy + r.range(-16, 12) * age + Math.sin(age * 4.5 + i) * 3.2;
    if (px < -112 || px > 112 || py < -120 || py > 30) continue;
    b.addFoamMote(px, py, r.range(12, 42), r.range(-12, 12), env, r.chance(0.30), 0.42 + 0.58 * Math.pow(0.5 + 0.5 * Math.sin(t * 18 + i * 3.3), 1.6));
  }
  b.flushAll();
}

// ============================================================================
// 2. MAELSTROM VORTEX (key: 'maelstrom-vortex', 2.8s)
// ============================================================================
function renderMaelstromBack(ctx, L, t) {
  const S = 29 * 31;
  const endFade = 1 - smooth(2.18, 2.68, t);
  if (endFade <= 0.01) return;
  const sh = waterShimmer(t, S);
  const spinBuild = ease.outCubic(seg(t, 0.02, 0.56));
  const funnelRise = ease.outCubic(seg(t, 0.34, 1.05));
  const funnelDrop = smooth(1.68, 2.38, t);
  const funnelAlive = funnelRise * (1 - ease.inQuad(funnelDrop));
  const poolFade = smooth(0.02, 0.24, t) * (1 - smooth(2.05, 2.68, t));
  const funnelH = lerp(12, 92, funnelRise) * (1 - ease.inQuad(funnelDrop) * 0.88);

  const b = new WaterBatch(ctx.st, ctx.passes, L.tx, L.ty);
  if (poolFade > 0.02) {
    const basinRx = lerp(26, 92, spinBuild) * (0.76 + 0.24 * (1 - funnelDrop * 0.45));
    const basinRy = basinRx * 0.32;
    b.drawMistOrCaustic(0, 10, basinRx * 0.96, basinRy * 1.04, t, S + 13, 0.24 * poolFade * sh, -2.2, 0, 1);
    b.drawField(
      Math.max(-112, Math.floor(-basinRx - 6)), Math.max(-36, Math.floor(10 - basinRy - 6)),
      Math.min(112, Math.ceil(basinRx + 6)), Math.min(44, Math.ceil(10 + basinRy + 6)),
      2, t, sh, S, [basinRx, basinRy, poolFade, funnelDrop], [funnelAlive, 0, 0, 0],
    );
    for (let i = 0; i < 6; i++) {
      const r = rng(S + 109, i);
      const rx = basinRx * r.range(0.76, 1.04);
      if (rx > 102) continue;
      b.drawSurfArc(0, 10, rx, rx * 0.32, (i / 6) * TAU + t * (2.6 + (i % 2) * 0.7), r.range(0.45, 0.78), 0.76 * poolFade, S + 131 + i * 9, 2.2);
    }
  }
  if (funnelAlive > 0.04) {
    b.drawMistOrCaustic(0, -funnelH * 0.48, 52, 42, t, S + 181, 0.18 * funnelAlive * sh, -2.0, -0.8, 0);
  }
  b.flushAll();
}

function renderMaelstromFront(ctx, L, t) {
  const S = 29 * 31;
  const endFade = 1 - smooth(2.18, 2.68, t);
  if (endFade <= 0.01) return;
  const sh = waterShimmer(t, S);
  const funnelRise = ease.outCubic(seg(t, 0.34, 1.05));
  const funnelDrop = smooth(1.68, 2.38, t);
  const funnelAlive = funnelRise * (1 - ease.inQuad(funnelDrop));
  const spoutBurst = smooth(0.88, 1.18, t) * (1 - smooth(1.62, 2.15, t));
  const funnelH = lerp(12, 92, funnelRise) * (1 - ease.inQuad(funnelDrop) * 0.88);

  const b = new WaterBatch(ctx.st, ctx.passes, L.tx, L.ty);
  if (funnelAlive > 0.03 && funnelH > 10) {
    const topR = lerp(18, 48, funnelRise) * (1 - funnelDrop * 0.35);
    const botR = lerp(8, 16, funnelRise);
    b.drawField(
      Math.max(-108, -Math.ceil(topR + 20)), Math.max(-120, -Math.ceil(funnelH + 16)),
      Math.min(108, Math.ceil(topR + 20)), 18,
      3, t, sh, S, [funnelH, topR, botR, funnelDrop], [funnelAlive, 0, 0, 0],
    );
    for (let i = 0; i < 5; i++) {
      const r = rng(S + 401, i);
      const baseV = lerp(0.12, 0.76, i / 4);
      const ang0 = (i / 5) * TAU + t * (5.8 + (i % 2) * 1.4);
      const pts = [];
      for (let k = 0; k <= 6; k++) {
        const f = k / 6;
        const v = clamp(baseV + f * 0.24, 0.05, 1.02);
        const a = ang0 + f * 1.65;
        const rad = lerp(botR + 4, topR + 10, Math.pow(v, 1.32)) * (0.94 + 0.12 * Math.sin(f * Math.PI));
        const sway = Math.sin(v * 3.8 - t * 6.8 + S) * (2.2 + v * 5.2);
        pts.push([clamp(sway + Math.cos(a) * rad, -108, 108), clamp(10 - v * funnelH + Math.sin(a) * rad * 0.24, -118, 30)]);
      }
      b.addLiquidRibbon(pts, r.range(2.2, 3.4), 0.65, funnelAlive * 0.86, S + 439 + i * 11, 0.75);
    }
    if (spoutBurst > 0.04) {
      for (let i = 0; i < 6; i++) {
        const r = rng(S + 541, i);
        const side = (i / 5) * 2 - 1;
        const topY = -funnelH - r.range(4, 18) * spoutBurst;
        const pts = [];
        for (let k = 0; k <= 5; k++) {
          const f = k / 5;
          pts.push([clamp(side * (6 + f * f * r.range(22, 46)), -108, 108), clamp(lerp(-funnelH * 0.68, topY, Math.sin(f * Math.PI * 0.72)) + f * f * 26, -118, 22)]);
        }
        b.addLiquidRibbon(pts, r.range(2.2, 3.2), 0.6, spoutBurst * 0.88, S + 563 + i * 7, 0.84);
      }
    }
    b.draw2d.addGlow(0, -funnelH * 0.46, 44, WATER_PAL.glowDeep, 0.22 * funnelAlive * sh);
    b.draw2d.addGlow(0, -funnelH * 0.76, 36, WATER_PAL.glowAqua, 0.20 * funnelAlive * sh);
  }
  for (let i = 0; i < 46; i++) {
    const r = rng(S + 701, i);
    const age = t - (0.26 + r.range(0.0, 1.72));
    const life = r.range(0.48, 0.92);
    if (age < 0 || age > life) continue;
    const u = age / life;
    const fade = smooth(0, 0.08, u) * (1 - smooth(0.65, 1.0, u)) * endFade;
    if (fade <= 0.04) continue;
    const ang = r.range(0, TAU) + age * r.range(3.5, 6.2);
    const rad = lerp(r.range(16, 42), r.range(48, 92), ease.outQuad(u));
    const px = Math.cos(ang) * rad;
    const py = 6 - r.range(24, 86) + Math.sin(ang) * rad * 0.22 - age * r.range(18, 42) + 72.5 * age * age;
    if (px < -112 || px > 112 || py < -120 || py > 38) continue;
    b.addWaterDroplet(px, py, -Math.sin(ang) * rad * 3.8, -30 + 145 * age, r.range(1.0, 2.0), fade, 0.45 + 0.55 * Math.sin(t * 20 + i * 2.7));
  }
  for (let i = 0; i < 34; i++) {
    const r = rng(S + 853, i);
    const age = t - (0.35 + r.range(0.0, 1.75));
    const life = r.range(0.62, 1.15);
    if (age < 0 || age > life) continue;
    const u = age / life;
    const env = smooth(0, 0.14, u) * (1 - smooth(0.56, 1.0, u)) * endFade;
    if (env <= 0.04) continue;
    const ang = r.range(0, TAU) + age * 2.4;
    const rad = r.range(18, 84);
    const px = Math.cos(ang) * rad;
    const py = -r.range(8, 92) + Math.sin(age * 4 + i) * 4;
    if (px < -112 || px > 112 || py < -120 || py > 34) continue;
    b.addFoamMote(px, py, -Math.sin(ang) * 32, -12, env, r.chance(0.32), 0.42 + 0.58 * Math.pow(0.5 + 0.5 * Math.sin(t * 18 + i * 3.1), 1.6));
  }
  b.flushAll();
}

// ============================================================================
// 3. ABYSSAL GEYSER (key: 'abyssal-geyser', 2.6s)
// ============================================================================
function renderAbyssalGeyserBack(ctx, L, t) {
  const S = 37 * 23;
  const endFade = 1 - smooth(2.02, 2.48, t);
  if (endFade <= 0.01) return;
  const sh = waterShimmer(t, S);
  const buildU = seg(t, 0.0, 0.34);
  const riseU = t < 0.34 ? 0 : ease.outCubic(seg(t, 0.34, 0.62));
  const dropU = smooth(1.68, 2.26, t);
  const jetAlive = riseU * (1 - ease.inQuad(dropU));
  const eruptPop = Math.exp(-Math.pow((t - 0.39) / 0.12, 2));
  const canopyOpen = ease.outCubic(seg(t, 0.46, 0.92)) * (1 - ease.inQuad(dropU) * 0.85);
  const colH = 136 * riseU * (1 - ease.inQuad(dropU) * 0.82);

  const b = new WaterBatch(ctx.st, ctx.passes, L.tx, L.ty);
  const poolRx = lerp(18, 78, clamp(buildU * 0.4 + riseU * 0.62, 0, 1)) * (0.76 + 0.24 * endFade);
  b.drawMistOrCaustic(0, 6, poolRx, poolRx * 0.28, t, S + 11, (smooth(0.0, 0.20, t) * 0.24 + eruptPop * 0.14 + jetAlive * 0.14) * sh * endFade, -1.8, 0, 1);
  for (let i = 0; i < 6; i++) {
    const r = rng(S + 59, i);
    const born = i < 2 ? 0.02 + i * 0.14 : 0.34 + (i - 2) * 0.26;
    const age = t - born;
    if (age < 0 || age > 0.84) continue;
    const u = age / 0.84;
    const rx = Math.min(84, lerp(10, 74 + (i % 2) * 8, ease.outCubic(u)));
    b.drawSurfArc(0, 7, rx, rx * 0.28, r.range(0, TAU), r.range(0.55, 0.95), smooth(0, 0.08, u) * (1 - u) * 0.84 * endFade, S + 83 + i * 11, lerp(2.8, 1.1, u));
  }
  if (t >= 0.08 && endFade > 0.04) {
    const collarRx = lerp(14, 52, clamp(buildU * 0.35 + riseU * 0.65, 0, 1)) * (1 - dropU * 0.35);
    const collarRy = collarRx * 0.30;
    const collarEnv = smooth(0.08, 0.32, t) * (1 - smooth(1.88, 2.44, t));
    if (collarEnv > 0.03 && collarRx > 6) {
      b.drawField(
        Math.floor(-collarRx - 4), Math.floor(6 - collarRy - 4),
        Math.ceil(collarRx + 4), Math.ceil(6 + collarRy + 4),
        4, t, sh, S, [collarRx, collarRy, collarEnv, 0],
      );
    }
  }
  if (jetAlive > 0.04) {
    b.drawMistOrCaustic(0, -colH * 0.75, 58 * (0.5 + 0.5 * canopyOpen), 36, t, S + 211, 0.20 * jetAlive * sh, 0, -1.6, 0);
  }
  b.flushAll();
}

function renderAbyssalGeyserFront(ctx, L, t) {
  const S = 37 * 23;
  const endFade = 1 - smooth(2.02, 2.48, t);
  if (endFade <= 0.01) return;
  const sh = waterShimmer(t, S);
  const riseU = t < 0.34 ? 0 : ease.outCubic(seg(t, 0.34, 0.62));
  const dropU = smooth(1.68, 2.26, t);
  const jetAlive = riseU * (1 - ease.inQuad(dropU));
  const eruptPop = Math.exp(-Math.pow((t - 0.39) / 0.12, 2));
  const canopyOpen = ease.outCubic(seg(t, 0.46, 0.92)) * (1 - ease.inQuad(dropU) * 0.85);
  const colH = 136 * riseU * (1 - ease.inQuad(dropU) * 0.82);
  const colR = lerp(11, 17, riseU) * (1 + 0.24 * eruptPop) * (1 - dropU * 0.65);

  const b = new WaterBatch(ctx.st, ctx.passes, L.tx, L.ty);
  if (jetAlive > 0.03 && colH > 10) {
    b.drawField(
      Math.max(-98, -Math.ceil(colR * 2.4 + 26)), Math.max(-166, -Math.ceil(colH + 22)),
      Math.min(98, Math.ceil(colR * 2.4 + 26)), 14,
      5, t, sh, S, [colH, colR, canopyOpen, dropU], [jetAlive, eruptPop, 0, 0],
    );
    if (canopyOpen > 0.05) {
      for (let i = 0; i < 10; i++) {
        const r = rng(S + 467, i);
        const side = i % 2 === 0 ? -1 : 1;
        const tier = Math.floor(i / 2) / 4;
        const spreadX = side * lerp(24, 78, tier) * (0.75 + 0.25 * canopyOpen);
        const startY = -colH * r.range(0.84, 0.98);
        const wavePhase = (t * 2.8 + i * 0.37) % 1;
        const pts = [];
        for (let k = 0; k <= 7; k++) {
          const f = k / 7;
          pts.push([
            clamp(side * 6 + spreadX * Math.pow(f, 0.82) + Math.sin(f * 5 - t * 9 + i) * 1.8, -98, 98),
            clamp(startY - Math.sin(f * Math.PI * 0.55) * 14 + f * f * (colH * 0.82 + 12), -164, 18),
          ]);
        }
        b.addLiquidRibbon(pts, r.range(2.6, 4.0) * (1 - tier * 0.25), 0.7, canopyOpen * (0.68 + 0.24 * Math.sin(wavePhase * Math.PI)), S + 503 + i * 9, 0.78);
      }
    }
    b.draw2d.addGlow(0, -colH * 0.82, 42, WATER_PAL.glowAqua, 0.24 * jetAlive * sh);
    b.draw2d.addGlow(0, -colH * 0.38, 34, WATER_PAL.glowDeep, 0.20 * jetAlive * sh);
  }
  for (let i = 0; i < 62; i++) {
    const r = rng(S + 683, i);
    const age = t - (0.42 + r.range(0.0, 1.48));
    const life = r.range(0.56, 1.02);
    if (age < 0 || age > life) continue;
    const u = age / life;
    const fade = smooth(0, 0.06, u) * (1 - smooth(0.72, 1.0, u)) * endFade;
    if (fade <= 0.04) continue;
    const side = r.sign();
    const vx0 = side * r.range(22, 108);
    const vy0 = r.range(-74, -18);
    const sx = side * r.range(2, 14);
    const sy = -lerp(96, 138, r.next());
    const px = sx + vx0 * age * (1 - 0.14 * age);
    const rawY = sy + vy0 * age + 125 * age * age;
    const floorY = 4 + r.range(-4, 18);
    if (px < -100 || px > 100 || rawY < -168) continue;
    if (rawY > floorY) {
      const hitAge = (rawY - floorY) / Math.max(40, Math.abs(vy0 + 250 * age));
      if (hitAge < 0.15 && floorY < 26) {
        const popU = hitAge / 0.15;
        const rp = lerp(1.5, 4.8, popU);
        const col = popU < 0.45 ? WATER_PAL.W[0] : WATER_PAL.W[2];
        b.draw2d.addPx(px - rp, floorY, col);
        b.draw2d.addPx(px + rp, floorY, col);
        b.draw2d.addPx(px, floorY - (1 - popU) * 3.2, WATER_PAL.W[0]);
      }
      continue;
    }
    b.addWaterDroplet(px, rawY, vx0 * (1 - 0.28 * age), vy0 + 250 * age, r.range(1.0, 2.1), fade, 0.45 + 0.55 * Math.sin(t * 20 + i * 2.5));
  }
  for (let i = 0; i < 30; i++) {
    const r = rng(S + 887, i);
    const age = t - (0.50 + r.range(0.0, 1.54));
    const life = r.range(0.60, 1.14);
    if (age < 0 || age > life) continue;
    const u = age / life;
    const env = smooth(0, 0.14, u) * (1 - smooth(0.55, 1.0, u)) * endFade;
    if (env <= 0.04) continue;
    const px = r.range(-78, 78) + r.range(-12, 12) * age;
    const py = r.range(-148, 8) + r.range(-14, 16) * age;
    if (px < -100 || px > 100 || py < -164 || py > 26) continue;
    b.addFoamMote(px, py, r.range(-12, 12), 18, env, r.chance(0.32), 0.42 + 0.58 * Math.pow(0.5 + 0.5 * Math.sin(t * 18 + i * 3.3), 1.6));
  }
  b.flushAll();
}

// ============================================================================
// 4. MONSOON DELUGE (key: 'monsoon-deluge', 2.7s)
// ============================================================================
function renderMonsoonBack(ctx, L, t) {
  const S = 43 * 37;
  const endFade = 1 - smooth(2.08, 2.58, t);
  if (endFade <= 0.01) return;
  const sh = waterShimmer(t, S);
  const onset = smooth(0.0, 0.34, t);
  const squall1 = Math.exp(-Math.pow((t - 0.85) / 0.42, 2));
  const squall2 = Math.exp(-Math.pow((t - 1.56) / 0.42, 2));
  const rainPower = clamp(onset * (0.68 + 0.36 * squall1 + 0.40 * squall2), 0, 1.15) * (1 - smooth(1.88, 2.54, t));
  const floorWet = smooth(0.14, 0.56, t) * (1 - smooth(2.00, 2.58, t));

  const b = new WaterBatch(ctx.st, ctx.passes, L.tx, L.ty);
  if (rainPower > 0.03) {
    b.drawMistOrCaustic(-12, -88, 92, 36, t, S + 17, 0.20 * rainPower * sh, -3.2, 1.4, 0);
    b.drawMistOrCaustic(8, -14, 96, 28, t, S + 41, 0.22 * floorWet * sh, -2.6, -0.5, 0);
  }
  if (floorWet > 0.02) {
    b.drawMistOrCaustic(0, 8, 96, 26, t, S + 73, 0.24 * floorWet * sh, -2.8, 0, 1);
    const rxW = 88 * (0.65 + 0.35 * floorWet);
    const ryW = 20 * (0.65 + 0.35 * floorWet);
    const dissolve = smooth(1.86, 2.54, t);
    b.drawField(
      Math.floor(-rxW - 4), Math.floor(8 - ryW - 4),
      Math.ceil(rxW + 4), Math.ceil(8 + ryW + 4),
      6, t, sh, S, [rxW, ryW, dissolve, floorWet],
    );
  }
  b.flushAll();
}

function renderMonsoonFront(ctx, L, t) {
  const S = 43 * 37;
  const endFade = 1 - smooth(2.08, 2.58, t);
  if (endFade <= 0.01) return;
  const onset = smooth(0.0, 0.34, t);
  const squall1 = Math.exp(-Math.pow((t - 0.85) / 0.42, 2));
  const squall2 = Math.exp(-Math.pow((t - 1.56) / 0.42, 2));
  const rainPower = clamp(onset * (0.68 + 0.36 * squall1 + 0.40 * squall2), 0, 1.15) * (1 - smooth(1.88, 2.54, t));
  const slantX = 0.34, slantY = 0.94;

  const b = new WaterBatch(ctx.st, ctx.passes, L.tx, L.ty);
  if (rainPower > 0.04) {
    for (let i = 0; i < 12; i++) {
      const r = rng(S + 223, i);
      const cycle = r.range(0.32, 0.48);
      const phase = ((t + r.range(0, cycle)) % cycle) / cycle;
      const baseX = r.range(-98, 66);
      const headDist = lerp(16, 152, ease.inQuad(phase));
      const len = r.range(26, 48);
      const x0 = baseX + Math.max(0, headDist - len) * slantX;
      const y0 = -134 + Math.max(0, headDist - len) * slantY;
      const x1 = baseX + headDist * slantX;
      const y1 = -134 + headDist * slantY;
      if (x1 < -114 || x1 > 114 || y1 > 22) continue;
      b.addLiquidRibbon([
        [clamp(x0, -112, 112), clamp(y0, -134, 20)],
        [clamp(lerp(x0, x1, 0.5) + 1.5, -112, 112), clamp(lerp(y0, y1, 0.5), -134, 20)],
        [clamp(x1, -112, 112), clamp(y1, -134, 20)],
      ], r.range(1.6, 2.5), 0.6, Math.sin(phase * Math.PI) * rainPower * 0.84, S + 263 + i * 7, 0.62);
    }
    for (let i = 0; i < 68; i++) {
      const r = rng(S + 419, i);
      const born0 = r.range(0.0, 0.36);
      const fallDur = r.range(0.18, 0.30);
      const stepIdx = Math.floor((t - born0) / fallDur);
      if (t < born0 || stepIdx < 0) continue;
      if (born0 + stepIdx * fallDur > 2.08) continue;
      const u = ((t - born0) - stepIdx * fallDur) / fallDur;
      const r2 = rng(S + 521 + stepIdx * 17, i);
      const floorY = r2.range(-4, 22);
      const landX = r2.range(-92, 92);
      const distBack = (1 - u) * 138;
      const hx = landX - distBack * slantX;
      const hy = floorY - distBack * slantY;
      const streakLen = r2.range(11, 24) * (0.72 + 0.28 * rainPower);
      const tx = hx - streakLen * slantX;
      const ty = hy - streakLen * slantY;
      if (hx < -114 || hx > 114 || hy < -136 || hy > 28) continue;
      const depthBright = i % 3 === 0 ? 0 : i % 3 === 1 ? 2 : 4;
      const alphaEnv = smooth(0, 0.14, u) * rainPower;
      if (alphaEnv < 0.08) continue;
      const mx = lerp(tx, hx, 0.68);
      const my = lerp(ty, hy, 0.68);
      b.draw2d.addLine(tx, clamp(ty, -138, 28), mx, clamp(my, -138, 28), WATER_PAL.W[Math.min(6, depthBright + 2)], 0.54);
      b.draw2d.addLine(mx, clamp(my, -138, 28), hx, hy, WATER_PAL.W[depthBright], 0.54);
      if (depthBright === 0) b.draw2d.addGlow(hx, hy, 4.0, WATER_PAL.glowAqua, 0.16 * alphaEnv);
    }
  }
  b.flushAll();

  for (let i = 0; i < 28; i++) {
    const r = rng(S + 739, i);
    const born = 0.18 + (i / 28) * 1.92 + r.range(-0.04, 0.04);
    const life = r.range(0.32, 0.48);
    const age = t - born;
    if (age < 0 || age > life) continue;
    const u = age / life;
    const fade = smooth(0, 0.08, u) * (1 - u) * endFade;
    if (fade <= 0.05) continue;
    const cx = r.range(-84, 84);
    const cy = r.range(-2, 20);
    const rx = lerp(3, r.range(10, 22), ease.outCubic(u));
    const ry = rx * 0.32;
    b.drawSurfArc(cx, cy, rx, ry, r.range(0, TAU), 0.95, fade * 0.88, S + 787 + i, lerp(2.0, 0.9, u));
    b.drawSurfArc(cx, cy, rx, ry, r.range(0, TAU) + Math.PI, 0.85, fade * 0.72, S + 811 + i, lerp(1.8, 0.8, u));
    for (let k = 0; k < 4; k++) {
      const ang = lerp(-Math.PI * 0.84, -Math.PI * 0.16, k / 3) + r.range(-0.12, 0.12);
      const spd = r.range(36, 72);
      const px = cx + Math.cos(ang) * spd * age;
      const py = cy + Math.sin(ang) * spd * age + 110 * age * age;
      if (py > cy + 2 || px < -114 || px > 114 || py < -130) continue;
      const prev = Math.max(0, age - 0.05);
      b.draw2d.addLine(cx + Math.cos(ang) * spd * prev, cy + Math.sin(ang) * spd * prev + 110 * prev * prev, px, py, u < 0.35 ? WATER_PAL.W[1] : WATER_PAL.W[3], 0.52);
      b.draw2d.addPx(px, py, u < 0.45 ? WATER_PAL.W[0] : WATER_PAL.W[2]);
    }
    if (u < 0.38) b.draw2d.addGlow(cx, cy - 3, 7.5, WATER_PAL.glowAqua, 0.18 * (1 - u / 0.38) * fade);
  }
  for (let i = 0; i < 40; i++) {
    const r = rng(S + 971, i);
    const age = t - (0.24 + r.range(0.0, 1.82));
    const life = r.range(0.45, 0.88);
    if (age < 0 || age > life) continue;
    const u = age / life;
    const env = smooth(0, 0.12, u) * (1 - smooth(0.58, 1.0, u)) * endFade;
    if (env <= 0.04) continue;
    const vx = r.range(10, 44);
    const vy = r.range(-48, -14);
    const px = r.range(-88, 88) + vx * age;
    const py = r.range(-4, 20) + vy * age + 31 * age * age;
    if (px < -114 || px > 114 || py < -132 || py > 28) continue;
    if (i % 2 === 0) b.addWaterDroplet(px, py, vx, vy + 62 * age, r.range(1.0, 1.7), env, 0.65);
    else b.addFoamMote(px, py, vx, vy, env, r.chance(0.32), 0.42 + 0.58 * Math.pow(0.5 + 0.5 * Math.sin(t * 18 + i * 2.9), 1.6));
  }
  b.flushAll();
}

// ============================================================================
// 5. HYDRO TORRENT (key: 'hydro-torrent', 2.2s)
// ============================================================================
function renderHydroTorrentBack(ctx, L, t) {
  const S = 53 * 29;
  const endFade = 1 - smooth(1.66, 2.08, t);
  if (endFade <= 0.01) return;
  const sh = waterShimmer(t, S);
  const extendU = t < 0.30 ? 0 : ease.outExpo(seg(t, 0.30, 0.52));
  const shutU = smooth(1.44, 1.92, t);
  const jetAlive = extendU * (1 - ease.inQuad(shutU));
  const headX = lerp(-76, 96, extendU);
  const tailX = lerp(-86, 56, ease.inQuad(shutU));

  const b = new WaterBatch(ctx.st, ctx.passes, L.tx, L.ty);
  if (jetAlive > 0.04) {
    b.drawMistOrCaustic(lerp(tailX, headX, 0.55), -14, (headX - tailX) * 0.52 + 18, 30, t, S + 19, 0.18 * jetAlive * sh, -4.2, 0, 0);
  }
  b.flushAll();
}

function renderHydroTorrentFront(ctx, L, t) {
  const S = 53 * 29;
  const endFade = 1 - smooth(1.66, 2.08, t);
  if (endFade <= 0.01) return;
  const sh = waterShimmer(t, S);
  const chargeU = seg(t, 0.0, 0.36);
  const chargeFade = smooth(0.0, 0.12, t) * (1 - smooth(1.44, 1.88, t));
  const extendU = t < 0.30 ? 0 : ease.outExpo(seg(t, 0.30, 0.52));
  const shutU = smooth(1.44, 1.92, t);
  const jetAlive = extendU * (1 - ease.inQuad(shutU));
  const launchPop = Math.exp(-Math.pow((t - 0.34) / 0.11, 2));
  const startX = -86;
  const headX = lerp(startX + 10, 96, extendU);
  const tailX = lerp(startX, 56, ease.inQuad(shutU));
  const beamHalfH = lerp(8, 15.5, extendU) * (1 + 0.24 * launchPop) * (1 - shutU * 0.72);

  const b = new WaterBatch(ctx.st, ctx.passes, L.tx, L.ty);
  if (chargeFade > 0.03) {
    const orbR = lerp(5, 19, ease.outBack(clamp(chargeU, 0, 1), 0.35)) * (1 - shutU * 0.82);
    if (orbR > 2.5) {
      b.drawField(
        Math.floor(startX - orbR - 5), Math.floor(-14 - orbR - 5),
        Math.ceil(startX + orbR + 5), Math.ceil(-14 + orbR + 5),
        7, t, sh, S, [startX, orbR, chargeFade, launchPop],
      );
      b.draw2d.addGlow(startX, -14, orbR * 2.1 + 8, WATER_PAL.glowAqua, 0.22 * chargeFade * sh);
    }
    if (t < 0.42) {
      const inFade = smooth(0.0, 0.10, t) * (1 - smooth(0.30, 0.42, t));
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU + t * 5.2;
        const r0 = lerp(34, 8, ease.inQuad(clamp(chargeU, 0, 1)));
        const r1 = Math.max(4, r0 - 12);
        b.addLiquidRibbon([
          [clamp(startX + Math.cos(a) * r0, -116, 116), clamp(-14 + Math.sin(a) * r0 * 0.85, -86, 48)],
          [clamp(startX + Math.cos(a + 0.25) * r1, -116, 116), clamp(-14 + Math.sin(a + 0.25) * r1 * 0.85, -86, 48)],
        ], 1.8, 0.6, inFade * 0.85, S + 79 + i, 0.7);
      }
    }
  }
  if (jetAlive > 0.03 && headX > tailX + 8 && beamHalfH > 1.8) {
    b.drawField(
      Math.max(-116, Math.floor(tailX - 6)), Math.max(-84, Math.floor(-14 - beamHalfH * 2.2 - 10)),
      Math.min(116, Math.ceil(headX + 14)), Math.min(46, Math.ceil(-14 + beamHalfH * 2.2 + 10)),
      8, t, sh, S, [tailX, headX, beamHalfH, shutU], [jetAlive, launchPop, 0, 0],
    );
    for (let strand = 0; strand < 2; strand++) {
      const pts = [];
      for (let k = 0; k <= 11; k++) {
        const f = k / 11;
        const x = lerp(tailX + 4, headX - 4, f);
        const phase = x * 0.105 - t * 21.0 + strand * Math.PI;
        const amp = beamHalfH * (1.12 + 0.18 * Math.sin(f * Math.PI)) * (1 - smooth(0.84, 1.0, f) * 0.65);
        pts.push([clamp(x, -114, 114), clamp(-14 + Math.sin(phase) * amp, -82, 46)]);
      }
      b.addLiquidRibbon(pts, 2.2, 0.8, jetAlive * 0.88, S + 311 + strand * 19, 0.82);
    }
    b.flushRibbons();
    for (let i = 0; i < 3; i++) {
      const u = (t * 2.4 + i / 3) % 1;
      const cx = lerp(tailX + 12, headX - 8, u);
      if (cx < tailX + 6 || cx > headX - 4) continue;
      const ry = beamHalfH * lerp(1.15, 1.55, u);
      b.drawSurfArc(cx, -14, ry * 0.36, ry, Math.PI, 1.15, Math.sin(u * Math.PI) * jetAlive * 0.84, S + 419 + i * 13, 2.2);
    }
    if (headX > 56 && jetAlive > 0.05) {
      const sprayEnv = smooth(56, 86, headX) * jetAlive;
      for (let i = 0; i < 6; i++) {
        const r = rng(S + 547, i);
        const side = i % 2 === 0 ? -1 : 1;
        const ang = Math.PI + side * lerp(0.32, 1.18, Math.floor(i / 2) / 2) + r.range(-0.1, 0.1);
        const len = lerp(16, 36, sprayEnv) * r.range(0.75, 1.2);
        const pts = [];
        for (let k = 0; k <= 4; k++) {
          const f = k / 4;
          pts.push([clamp(headX - 4 + Math.cos(ang) * len * f, -114, 114), clamp(-14 + Math.sin(ang) * len * f + f * f * 8, -82, 46)]);
        }
        b.addLiquidRibbon(pts, 2.4, 0.65, sprayEnv * 0.82, S + 587 + i * 7, 0.86);
      }
      b.draw2d.addGlow(headX - 6, -14, 34, WATER_PAL.glowAqua, 0.24 * sprayEnv * sh);
    }
    b.draw2d.addGlow(lerp(tailX, headX, 0.5), -14, 42, WATER_PAL.glowDeep, 0.20 * jetAlive * sh);
  }
  for (let i = 0; i < 48; i++) {
    const r = rng(S + 733, i);
    const age = t - (0.30 + r.range(0.02, 1.22));
    const life = r.range(0.38, 0.78);
    if (age < 0 || age > life) continue;
    const u = age / life;
    const fade = smooth(0, 0.08, u) * (1 - smooth(0.66, 1.0, u)) * endFade;
    if (fade <= 0.04) continue;
    let sx, sy, vx0, vy0;
    if (i >= 26) {
      const ang = Math.PI + r.sign() * r.range(0.28, 1.38);
      const spd = r.range(64, 152);
      sx = 90 + r.range(-8, 6); sy = -14 + r.range(-8, 8);
      vx0 = Math.cos(ang) * spd; vy0 = Math.sin(ang) * spd - 16;
    } else {
      sx = r.range(-70, 76); sy = -14 + r.sign() * r.range(8, 16);
      vx0 = r.range(52, 128); vy0 = r.sign() * r.range(18, 64) - 18;
    }
    const px = sx + vx0 * age * (1 - 0.20 * age);
    const py = sy + vy0 * age + 90 * age * age;
    if (px < -116 || px > 116 || py < -84 || py > 48) continue;
    b.addWaterDroplet(px, py, vx0 * (1 - 0.4 * age), vy0 + 180 * age, r.range(1.0, 2.0), fade, 0.45 + 0.55 * Math.sin(t * 22 + i * 2.9));
  }
  for (let i = 0; i < 26; i++) {
    const r = rng(S + 881, i);
    const age = t - (0.36 + r.range(0.0, 1.26));
    const life = r.range(0.52, 0.96);
    if (age < 0 || age > life) continue;
    const u = age / life;
    const env = smooth(0, 0.14, u) * (1 - smooth(0.56, 1.0, u)) * endFade;
    if (env <= 0.04) continue;
    const px = r.range(-72, 94) + r.range(14, 42) * age;
    const py = -14 + r.range(-36, 36) + Math.sin(age * 5 + i) * 3;
    if (px < -116 || px > 116 || py < -84 || py > 46) continue;
    b.addFoamMote(px, py, 28, 0, env, r.chance(0.35), 0.42 + 0.58 * Math.pow(0.5 + 0.5 * Math.sin(t * 18 + i * 3.1), 1.6));
  }
  b.flushAll();
}

// ============================================================================
// Registration (All 5 Heavy Water Combat Spells on Pure-GPU Water Engine)
// ============================================================================
export function registerWaterHybridVfx(registerHybridVfx) {
  const sharedBloom = {
    pureGpu: true,
    bloomWide: 0.46,
    bloomTight: 0.20,
    backBloomWide: 0.42,
    backBloomTight: 0.16,
    brightThresh: 1.38,
    brightKnee: 0.36,
    resolveLayout: resolveUnitLayout,
  };

  registerHybridVfx('tidal-surge', {
    ...sharedBloom,
    name: 'Tidal Surge',
    duration: 2.6,
    side: 'enemy',
    getLighting: makeWaterLighting(2.6, (t) => 1 - smooth(2.02, 2.48, t), [0.46, 0.84, 1.18, 1.56]),
    renderBack: renderTidalSurgeBack,
    renderFront: renderTidalSurgeFront,
  });

  registerHybridVfx('maelstrom-vortex', {
    ...sharedBloom,
    name: 'Maelstrom Vortex',
    duration: 2.8,
    side: 'enemy',
    getLighting: makeWaterLighting(2.8, (t) => 1 - smooth(2.18, 2.68, t), [0.48, 0.88, 1.32, 1.72]),
    renderBack: renderMaelstromBack,
    renderFront: renderMaelstromFront,
  });

  registerHybridVfx('abyssal-geyser', {
    ...sharedBloom,
    name: 'Abyssal Geyser',
    duration: 2.6,
    side: 'enemy',
    getLighting: makeWaterLighting(2.6, (t) => 1 - smooth(2.02, 2.48, t), [0.36, 0.66, 1.10, 1.58]),
    renderBack: renderAbyssalGeyserBack,
    renderFront: renderAbyssalGeyserFront,
  });

  registerHybridVfx('monsoon-deluge', {
    ...sharedBloom,
    name: 'Monsoon Deluge',
    duration: 2.7,
    side: 'enemy',
    getLighting: makeWaterLighting(2.7, (t) => 1 - smooth(2.08, 2.58, t), [0.38, 0.85, 1.24, 1.58]),
    renderBack: renderMonsoonBack,
    renderFront: renderMonsoonFront,
  });

  registerHybridVfx('hydro-torrent', {
    ...sharedBloom,
    name: 'Hydro Torrent',
    duration: 2.2,
    side: 'enemy',
    getLighting: makeWaterLighting(2.2, (t) => 1 - smooth(1.66, 2.08, t), [0.46, 0.82, 1.26]),
    renderBack: renderHydroTorrentBack,
    renderFront: renderHydroTorrentFront,
  });
}
