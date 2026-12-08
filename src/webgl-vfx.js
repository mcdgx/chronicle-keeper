// WebGL2 HDR Volumetric VFX Overlay Engine for Chronicle Keeper & Studio
import { GAME_TIME_SCALE } from './data.js';
import { PIXELFX_CORE, frameToHdrBuffers } from './pixelfx-live.js';
import { registerFireHybridVfx } from './vfx-hybrid-fire.js';
import { registerIceHybridVfx } from './vfx-hybrid-ice.js';
import { registerEarthHybridVfx } from './vfx-hybrid-earth.js';
import { registerWaterHybridVfx } from './vfx-hybrid-water.js';
import { registerDarkHybridVfx } from './vfx-hybrid-dark.js';
import { registerWeaponHybridVfx } from './vfx-hybrid-weapon.js';
import { registerFireGpuVfx } from './vfx-gpu-fire.js';
import { registerLightningHybridVfx } from './vfx-hybrid-lightning.js';
import { registerWindHybridVfx } from './vfx-hybrid-wind.js';
import { registerIceGpuVfx } from './vfx-gpu-ice.js';
import { registerHolyHealGpuVfx } from './vfx-gpu-holy-heal.js';
import { registerSpecialGpuVfx } from './vfx-gpu-special.js';

const W = 960;
const H = 540;
const PIX_W = 480;
const PIX_H = 270;
const CAM_DIST = 900.0;

export const WEBGL_VFX_META = {
  'grand-trinity': {
    id: 'grand-trinity',
    name: 'Grand Trinity',
    duration: 4.40,
    side: 'enemy',
  },
  'lotus-reckoning': {
    id: 'lotus-reckoning',
    name: 'Cross-Blade Reckoning',
    duration: 3.60,
    side: 'enemy',
  },
};

export const HYBRID_VFX_RECIPES = {};

export function registerHybridVfx(id, recipe) {
  if (!id || !recipe) return null;
  const entry = {
    id,
    name: recipe.name ?? id,
    duration: recipe.duration ?? 3.5,
    side: recipe.side ?? 'enemy',
    hybrid: true,
    bloomWide: recipe.bloomWide ?? 0.50,
    bloomTight: recipe.bloomTight ?? 0.26,
    brightThresh: recipe.brightThresh ?? 0.85,
    brightKnee: recipe.brightKnee ?? 0.40,
    ...recipe,
  };
  HYBRID_VFX_RECIPES[id] = entry;
  WEBGL_VFX_META[id] = {
    id,
    name: entry.name,
    duration: entry.duration,
    side: entry.side,
    hybrid: true,
  };
  return entry;
}

export const isHybridVfx = (name) => Boolean(name && Object.hasOwn(HYBRID_VFX_RECIPES, name));
export const isWebglVfx = (name) => Boolean(name && Object.hasOwn(WEBGL_VFX_META, name));
export const getWebglVfxDuration = (name) => WEBGL_VFX_META[name]?.duration ?? 0;

registerFireHybridVfx(registerHybridVfx);
registerIceHybridVfx(registerHybridVfx);
registerEarthHybridVfx(registerHybridVfx);
registerWaterHybridVfx(registerHybridVfx);
registerDarkHybridVfx(registerHybridVfx);
registerWeaponHybridVfx(registerHybridVfx);
registerFireGpuVfx(registerHybridVfx);
registerLightningHybridVfx(registerHybridVfx);
registerWindHybridVfx(registerHybridVfx);
registerIceGpuVfx(registerHybridVfx);
registerHolyHealGpuVfx(registerHybridVfx);
registerSpecialGpuVfx(registerHybridVfx);

const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
const lerp = (a, b, t) => a + (b - a) * t;
const smoothstep = (e0, e1, x) => {
  const t = clamp((x - e0) / (e1 - e0), 0, 1);
  return t * t * (3 - 2 * t);
};

function mulberry32(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function mat4Mul(a, b) {
  const out = new Float32Array(16);
  for (let c = 0; c < 4; c++) {
    for (let r = 0; r < 4; r++) {
      out[c * 4 + r] =
        a[0 * 4 + r] * b[c * 4 + 0] +
        a[1 * 4 + r] * b[c * 4 + 1] +
        a[2 * 4 + r] * b[c * 4 + 2] +
        a[3 * 4 + r] * b[c * 4 + 3];
    }
  }
  return out;
}

const VIEW_PROJ = (() => {
  const sx = CAM_DIST / (W * 0.5);
  const sy = CAM_DIST / (H * 0.5);
  return new Float32Array([
    sx, 0, 0, 0,
    0, sy, 0, 0,
    0, 0, -1.4, -1.0,
    -480 * sx, -270 * sy, 0, CAM_DIST,
  ]);
})();

function buildModel(sx, syTopDown, zOff, rx, ry, rz, kx, ky, kz) {
  const wy = H - syTopDown;
  const cx = Math.cos(rx), sxr = Math.sin(rx);
  const cy = Math.cos(ry), syr = Math.sin(ry);
  const cz = Math.cos(rz), szr = Math.sin(rz);

  const r00 = cz * cy, r01 = szr * cy, r02 = -syr;
  const r10 = cz * syr * sxr - szr * cx, r11 = szr * syr * sxr + cz * cx, r12 = cy * sxr;
  const r20 = cz * syr * cx + szr * sxr, r21 = szr * syr * cx - cz * sxr, r22 = cy * cx;

  const model = new Float32Array([
    r00 * kx, r01 * kx, r02 * kx, 0,
    r10 * ky, r11 * ky, r12 * ky, 0,
    r20 * kz, r21 * kz, r22 * kz, 0,
    sx, wy, zOff, 1,
  ]);

  const ikx = 1 / (kx || 1), iky = 1 / (ky || 1), ikz = 1 / (kz || 1);
  const normalMat = new Float32Array([
    r00 * ikx, r01 * ikx, r02 * ikx,
    r10 * iky, r11 * iky, r12 * iky,
    r20 * ikz, r21 * ikz, r22 * ikz,
  ]);
  return { model, normalMat, mvp: mat4Mul(VIEW_PROJ, model) };
}

const SHADERS = {
  quadVS: `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_pos;
out vec2 v_uv;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = vec4(a_pos, 0.0, 1.0);
}`,

  // Transparent-alpha ground Voronoi magma/plasma fissures (rendered behind units)
  fissureFS: `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_noiseTex;
uniform vec2 u_res;
uniform float u_fissureAmt;
uniform vec2 u_fissureCenter; // 960x540 top-down px
uniform vec3 u_fissureColor;
uniform float u_time;

void main() {
  if (u_fissureAmt <= 0.001) discard;
  vec2 px = vec2(v_uv.x * u_res.x, (1.0 - v_uv.y) * u_res.y);
  vec2 fd = (px - u_fissureCenter) * vec2(1.0, 2.35);
  float fDist = length(fd);
  float mask = smoothstep(255.0, 36.0, fDist);
  if (mask <= 0.002) discard;

  vec2 fuv = fd * 0.0042 + vec2(0.13, -0.07);
  float nWarp = texture(u_noiseTex, fuv * 1.4 + vec2(u_time * 0.03, 0.0)).g;
  float vein = texture(u_noiseTex, fuv + (nWarp - 0.5) * 0.06).a;
  float crack = smoothstep(0.55, 0.88, vein) * mask * u_fissureAmt;
  float hotCore = smoothstep(0.76, 0.97, vein) * mask * u_fissureAmt;
  float scorch = smoothstep(0.42, 0.72, vein) * mask * u_fissureAmt * 0.68;
  vec3 col = u_fissureColor * crack * 2.45 + vec3(3.4, 2.65, 1.95) * hotCore * 1.95;
  float alpha = clamp(scorch + crack * 0.75, 0.0, 0.92);
  if (alpha < 0.005 && max(col.r, max(col.g, col.b)) < 0.005) discard;
  fragColor = vec4(col, alpha);
}`,

  // Tilted 2.5D jagged frost-vein spiderweb + crystalline sheen (rendered behind units)
  frostCarpetFS: `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_noiseTex;
uniform vec2 u_res;
uniform float u_amt;
uniform float u_radius;
uniform vec2 u_center;
uniform vec3 u_color;
uniform vec3 u_coreCol;
uniform float u_time;

void main() {
  if (u_amt <= 0.001) discard;
  vec2 px = vec2(v_uv.x * u_res.x, (1.0 - v_uv.y) * u_res.y);
  vec2 fd = (px - u_center) * vec2(1.0, 2.35);
  float fDist = length(fd);
  float rMax = max(60.0, u_radius);
  float ang = atan(fd.y, fd.x);
  float jag = 1.0 + 0.16 * sin(ang * 7.0 + 1.1) + 0.10 * cos(ang * 13.0 - 0.7);
  float mask = smoothstep(rMax * jag, rMax * 0.14, fDist);
  if (mask <= 0.002) discard;

  vec2 fuv = fd * 0.0046 + vec2(-0.09, 0.21);
  float nWarp = texture(u_noiseTex, fuv * 1.35 + vec2(u_time * 0.02, -u_time * 0.015)).g;
  float vein1 = texture(u_noiseTex, fuv + (nWarp - 0.5) * 0.08).a;
  float vein2 = texture(u_noiseTex, fuv * 1.85 - (nWarp - 0.5) * 0.05).a;
  float spider = smoothstep(0.56, 0.89, max(vein1, vein2 * 0.85)) * mask * u_amt;
  float iceSheen = smoothstep(0.32, 0.75, nWarp) * mask * u_amt * 0.42;
  float glint = pow(smoothstep(0.78, 0.98, vein2) * (0.6 + 0.4 * sin(u_time * 6.5 + fDist * 0.12)), 2.0) * mask * u_amt;

  vec3 col = u_color * (iceSheen + spider * 1.95) + u_coreCol * glint * 1.45;
  float alpha = clamp(iceSheen * 0.75 + spider * 0.82, 0.0, 0.90);
  if (alpha < 0.005 && max(col.r, max(col.g, col.b)) < 0.005) discard;
  fragColor = vec4(col, alpha);
}`,

  magicCircleVS: `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_pos;
out vec2 v_uv;
uniform mat4 u_mvp;
void main() {
  v_uv = a_pos * 0.5 + 0.5;
  gl_Position = u_mvp * vec4(a_pos.x, a_pos.y, 0.0, 1.0);
}`,

  magicCircleFS: `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_circleTex;
uniform sampler2D u_noiseTex;
uniform float u_rotOuter;
uniform float u_rotInner;
uniform float u_reveal;
uniform float u_erode;
uniform float u_alpha;
uniform vec3 u_outerCol;
uniform vec3 u_innerCol;
uniform vec3 u_nodeCol;
uniform float u_pulse;

vec2 rotUV(vec2 uv, float ang) {
  vec2 p = uv - 0.5;
  float c = cos(ang), s = sin(ang);
  return vec2(p.x * c - p.y * s, p.x * s + p.y * c) + 0.5;
}

void main() {
  vec2 p = v_uv - 0.5;
  float r = length(p) * 2.0;
  if (r > 1.0) discard;

  vec2 uvOut = rotUV(v_uv, u_rotOuter);
  vec2 uvIn = rotUV(v_uv, u_rotInner);

  float rCh = texture(u_circleTex, uvOut).r;
  float gCh = texture(u_circleTex, uvIn).g;
  float bOut = texture(u_circleTex, uvOut).b;
  float bIn = texture(u_circleTex, uvIn).b;

  float n = texture(u_noiseTex, v_uv * 2.5 + vec2(u_rotOuter * 0.15, -u_rotInner * 0.12)).g;
  float revealEdge = u_reveal * 1.25 - r * 0.92 + (n - 0.5) * 0.22 - u_erode * (0.68 + (1.0 - r) * 0.48);
  float mask = smoothstep(0.0, 0.14, revealEdge);

  float ang = atan(p.y, p.x);
  float shimmer = 0.85 + 0.28 * sin(ang * 4.0 + u_rotOuter * 3.0);

  vec3 hdr = u_outerCol * rCh * shimmer
           + u_innerCol * gCh * (0.95 + 0.28 * u_pulse)
           + u_nodeCol * (bOut * 0.72 + bIn * 0.82) * (1.0 + 0.55 * u_pulse);

  float aura = exp(-pow((r - 0.72) * 4.2, 2.0)) * 0.24 + exp(-r * 3.2) * 0.20;
  hdr += mix(u_innerCol, u_outerCol, 0.5) * aura * (0.65 + 0.35 * n);

  hdr *= mask * u_alpha;
  fragColor = vec4(hdr, 1.0);
}`,

  volQuadVS: `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_pos;
out vec2 v_uv;
uniform vec4 u_rect;
uniform float u_rot;
uniform vec2 u_res;
void main() {
  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
  float c = cos(u_rot), s = sin(u_rot);
  vec2 local = a_pos * u_rect.zw;
  vec2 rot = vec2(local.x * c - local.y * s, local.x * s + local.y * c);
  vec2 px = u_rect.xy + rot;
  vec2 ndc = vec2((px.x / u_res.x) * 2.0 - 1.0, 1.0 - (px.y / u_res.y) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}`,

  smokeFS: `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_noiseTex;
uniform float u_time;
uniform float u_alpha;
uniform float u_seed;
uniform vec3 u_darkCol;
uniform vec3 u_rimCol;
uniform float u_riseSpeed;
uniform float u_erode;

void main() {
  vec2 p = v_uv * 2.0 - 1.0;
  float dist = length(p * vec2(1.0, 1.08));
  float env = smoothstep(1.0, 0.22, dist);
  if (env < 0.005) discard;

  vec2 uv1 = v_uv * vec2(1.35, 1.25) + vec2(u_seed * 0.31, u_time * u_riseSpeed);
  float curl = texture(u_noiseTex, uv1 * 0.8 + vec2(0.0, u_time * 0.14)).g;
  vec2 uv2 = uv1 + (curl - 0.5) * vec2(0.18, 0.22);
  float fbm = texture(u_noiseTex, uv2).r;
  float detail = texture(u_noiseTex, uv2 * 2.1 - vec2(u_time * 0.08, 0.0)).g;

  float cloud = mix(fbm, detail, 0.30) * env;
  float cut = smoothstep(0.16 + u_erode * 0.58, 0.52 + u_erode * 0.42, cloud);
  float alpha = cut * u_alpha;
  if (alpha < 0.01) discard;

  float rim = smoothstep(0.32, 0.78, fbm) * (0.45 + 0.55 * (1.0 - v_uv.y));
  vec3 col = mix(u_darkCol, u_rimCol, rim * 0.55);
  fragColor = vec4(col, clamp(alpha, 0.0, 0.88));
}`,

  fireFS: `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_noiseTex;
uniform float u_time;
uniform float u_alpha;
uniform float u_seed;
uniform float u_erode;
uniform vec3 u_hotCol;
uniform vec3 u_midCol;
uniform vec3 u_deepCol;

void main() {
  float x = v_uv.x * 2.0 - 1.0;
  float y = v_uv.y;

  float halfW = mix(0.86, 0.24, pow(y, 0.72));
  float horiz = 1.0 - smoothstep(halfW * 0.22, halfW, abs(x));
  float vert = smoothstep(0.0, 0.14, y) * (1.0 - smoothstep(0.48, 0.98, y));

  vec2 nUV1 = vec2(v_uv.x * 1.65 + u_seed, y * 1.45 - u_time * 2.45);
  vec2 nUV2 = vec2(v_uv.x * 3.20 - u_seed * 0.6, y * 2.75 - u_time * 3.85);

  float warpX = (texture(u_noiseTex, nUV1 * 0.85).r - 0.5) * 0.52 * (0.35 + y);
  float flame1 = texture(u_noiseTex, nUV1 + vec2(warpX, 0.0)).g;
  float flame2 = texture(u_noiseTex, nUV2 + vec2(-warpX * 0.75, 0.0)).g;
  float flame = pow(clamp(flame1 * 0.62 + flame2 * 0.38, 0.0, 1.0), 1.45);

  float thresh = mix(0.18, 0.66, y) + u_erode * 0.55;
  float shape = flame * (0.42 + 0.92 * horiz) * (0.52 + 0.48 * vert);
  float mask = smoothstep(thresh - 0.10, thresh + 0.16, shape);
  float density = mask * horiz * vert * u_alpha;
  if (density < 0.006) discard;

  float temp = clamp(flame * 0.85 + (1.0 - y) * 0.38 + (1.0 - abs(x)) * 0.22 - u_erode * 0.32, 0.0, 1.15);
  vec3 col = mix(u_deepCol, u_midCol, smoothstep(0.16, 0.56, temp));
  col = mix(col, u_hotCol, smoothstep(0.72, 1.02, temp));

  fragColor = vec4(col * density * 0.88, 1.0);
}`,

  // 4-octave ridged/billowed photographic blackbody combustion shader with built-in soot & HD-2D pixel grain
  volFirePlumeFS: `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_noiseTex;
uniform float u_time;
uniform float u_alpha;
uniform float u_seed;
uniform float u_erode;
uniform float u_bend;
uniform float u_whip;
uniform float u_flicker;
uniform vec3 u_hotCol;
uniform vec3 u_midCol;
uniform vec3 u_deepCol;

void main() {
  float y = v_uv.y;
  float xRaw = v_uv.x * 2.0 - 1.0;

  // 480x270 native HD-2D pixel coordinate for subtle crisp heat-grain integration
  vec2 pixXY = floor(gl_FragCoord.xy * 0.5);

  // Crooked asymmetric torch-blast spine + traveling wave
  float bendOff = u_bend * pow(y, 1.24)
                + u_whip * sin(y * 5.8 - u_time * 10.6 + u_seed) * (0.14 + 0.72 * y);
  float x = xRaw - bendOff;

  float halfW = mix(0.66, 0.30, pow(y, 0.74))
              * (0.94 + 0.22 * sin(y * 6.6 - u_time * 9.8 + u_seed * 1.3));

  // 2-level domain warp scrolling rapidly upward (u_time * 3.8..7.2)
  vec2 wUV1 = vec2(x * 1.15 + u_seed, y * 1.12 - u_time * 3.8);
  vec2 w1 = texture(u_noiseTex, wUV1).rg - 0.5;
  vec2 w2 = texture(u_noiseTex, wUV1 * 2.35 + w1 * 0.38 + vec2(0.0, -u_time * 2.2)).ba - 0.5;
  float wx = (w1.r * 0.65 + w2.r * 0.35) * (0.34 + 0.92 * y);
  float wy = (w1.g * 0.55 + w2.g * 0.45) * (0.20 + 0.40 * y);

  // 4-octave ridged/billowed turbulence: wispy shredded filaments + crisp pixel heat grain
  float o1 = texture(u_noiseTex, vec2(x * 1.08 + u_seed, y * 1.06 - u_time * 3.8) + vec2(wx * 0.72, wy * 0.52)).g;
  float o2 = texture(u_noiseTex, vec2(x * 2.35 - u_seed * 0.63, y * 2.15 - u_time * 5.1) + vec2(-wx * 0.85, wy * 0.65)).r;
  float n3 = texture(u_noiseTex, vec2(x * 4.45 + u_seed * 1.31, y * 3.70 - u_time * 6.4) + vec2(wx * 0.58, -wy * 0.48)).g;
  float r3 = 1.0 - abs(n3 * 2.0 - 1.0);
  float n4 = texture(u_noiseTex, vec2(pixXY.x * 0.024 + wx * 0.28 + u_seed * 0.71, pixXY.y * 0.014 - u_time * 7.2)).r;
  float r4 = 1.0 - abs(n4 * 2.0 - 1.0);

  float billow = o1 * 0.42 + o2 * 0.34 + r3 * 0.24;
  float shred = pow(r3, 1.45) * 0.60 + pow(r4, 1.75) * 0.40;
  float comb = clamp(billow * 0.62 + shred * 0.50, 0.0, 1.35);

  float radial = abs(x + wx * 0.28) / max(0.08, halfW);
  float radialEnv = exp(-radial * radial * 1.85) * (1.0 - smoothstep(0.84, 1.44, radial));
  float vertEnv = smoothstep(0.0, 0.08, y) * (1.0 - smoothstep(0.38, 0.98, y));
  float fuel = comb * (0.28 + 1.15 * radialEnv) * (0.42 + 0.68 * vertEnv);

  // Built-in dark charcoal smoke integration along cooling upper/outer combustion edges
  float smokeNoise = o1 * 0.56 + o2 * 0.44;
  float smokeEnv = exp(-radial * radial * 1.08) * (1.0 - smoothstep(0.95, 1.52, radial))
                 * smoothstep(0.03, 0.20, y) * (1.0 - smoothstep(0.56, 1.0, y));
  float smokeFuel = smokeNoise * (0.38 + 0.90 * smokeEnv);
  float smokeThresh = 0.26 + u_erode * 0.54;
  float smokeMask = smoothstep(smokeThresh - 0.12, smokeThresh + 0.20, smokeFuel) * u_alpha;

  float fireThresh = mix(0.26, 0.68, pow(y, 0.84)) + u_erode * 0.58;
  float fireMask = smoothstep(fireThresh - 0.06, fireThresh + 0.12, fuel) * u_alpha;
  if (max(smokeMask, fireMask) < 0.004) discard;

  float fl = u_flicker * (0.85 + 0.15 * sin(u_time * 22.0 + u_seed * 2.7 + y * 4.2 + r4 * 1.6));
  float temp = clamp((fuel - fireThresh) * 1.38 + shred * 0.28 + (1.0 - y) * 0.16 * radialEnv - u_erode * 0.30, 0.0, 1.30);

  // Continuous blackbody photographic ramp: dark charcoal soot -> charred crimson -> burnt copper -> molten orange -> tight cream-white core
  vec3 sootCol = vec3(0.048, 0.018, 0.018) * (0.65 + 0.35 * (1.0 - y));
  vec3 emberCol = u_deepCol;
  vec3 copperCol = u_midCol;
  vec3 moltenCol = mix(u_midCol, u_hotCol, 0.32) * vec3(1.08, 0.72, 0.36);
  vec3 coreCol = u_hotCol;

  vec3 fireCol = mix(emberCol, copperCol, smoothstep(0.05, 0.34, temp));
  fireCol = mix(fireCol, moltenCol, smoothstep(0.34, 0.74, temp));
  fireCol = mix(fireCol, coreCol, smoothstep(0.84, 1.18, temp));
  fireCol *= fl;

  float sA = clamp(smokeMask * 0.78, 0.0, 0.84);
  float fA = clamp(fireMask, 0.0, 1.0);
  float outA = clamp(sA * (1.0 - fA * 0.85) + fA * 0.74, 0.0, 1.0);
  vec3 outRgb = sootCol * sA * (1.0 - fA * 0.92) + fireCol * fA * 0.82;
  fragColor = vec4(outRgb, outA);
}`,

  iceVS: `#version 300 es
precision highp float;
layout(location = 0) in vec3 a_pos;
layout(location = 1) in vec3 a_normal;
layout(location = 2) in vec3 a_local;
out vec3 v_normal;
out vec3 v_viewDir;
out vec3 v_local;
uniform mat4 u_mvp;
uniform mat4 u_model;
uniform mat3 u_normalMat;
uniform vec3 u_camPos;
void main() {
  vec4 wp = u_model * vec4(a_pos, 1.0);
  v_normal = normalize(u_normalMat * a_normal);
  v_viewDir = normalize(u_camPos - wp.xyz);
  v_local = a_local;
  gl_Position = u_mvp * vec4(a_pos, 1.0);
}`,

  iceFS: `#version 300 es
precision highp float;
in vec3 v_normal;
in vec3 v_viewDir;
in vec3 v_local;
out vec4 fragColor;

uniform sampler2D u_noiseTex;
uniform float u_alpha;
uniform float u_flash;
uniform float u_seed;

void main() {
  vec3 N = normalize(v_normal);
  vec3 V = normalize(v_viewDir);
  if (!gl_FrontFacing) N = -N;

  vec3 L1 = normalize(vec3(-0.42, 0.76, 0.55));
  vec3 L2 = normalize(vec3(0.55, -0.25, 0.65));
  float ndotl1 = max(dot(N, L1), 0.0);
  float ndotl2 = max(dot(N, L2), 0.0);

  vec3 H1 = normalize(L1 + V);
  float spec = pow(max(dot(N, H1), 0.0), 36.0);

  float ndotv = max(dot(N, V), 0.0);
  float fresnel = pow(1.0 - ndotv, 2.35);

  vec3 refractDir = refract(-V, N, 0.76);
  vec2 crackUV1 = v_local.xy * 0.95 + refractDir.xy * 0.24 + vec2(u_seed, v_local.z * 0.45);
  vec2 crackUV2 = v_local.yz * 1.25 - refractDir.xy * 0.16 + vec2(u_seed * 0.7, 0.33);
  float vein1 = texture(u_noiseTex, crackUV1).a;
  float vein2 = texture(u_noiseTex, crackUV2).a;
  float veins = pow(smoothstep(0.45, 0.93, max(vein1, vein2 * 0.85)), 1.5);

  vec3 deepSapphire = vec3(0.015, 0.055, 0.24);
  vec3 glacialCyan  = vec3(0.14, 0.74, 1.32);
  vec3 frostWhite   = vec3(2.05, 2.70, 3.25);

  float facetLit = pow(ndotl1, 1.35) * 0.88 + ndotl2 * 0.24;
  vec3 col = mix(deepSapphire, glacialCyan, clamp(0.08 + facetLit, 0.0, 1.0));
  float baseFrost = smoothstep(0.24, 0.0, v_local.y);
  col = mix(col, vec3(0.45, 1.05, 1.55), baseFrost * 0.36);

  col += vec3(0.50, 1.55, 2.35) * veins * 0.92;
  col += frostWhite * fresnel * 0.90;
  col += frostWhite * spec * 1.18;
  col += vec3(1.5, 2.1, 2.9) * u_flash;

  float alpha = clamp((0.76 + 0.22 * fresnel + 0.18 * veins + 0.14 * baseFrost) * u_alpha, 0.0, 0.96);
  fragColor = vec4(col, alpha);
}`,

  boltVS: `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_uv;
layout(location = 1) in vec2 a_pos;
out vec2 v_uv;
uniform vec2 u_res;
void main() {
  v_uv = a_uv;
  vec2 ndc = vec2((a_pos.x / u_res.x) * 2.0 - 1.0, 1.0 - (a_pos.y / u_res.y) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}`,

  boltFS: `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_noiseTex;
uniform float u_time;
uniform float u_alpha;
uniform vec3 u_coreCol;
uniform vec3 u_coronaCol;
uniform float u_seed;

void main() {
  float u = v_uv.x;
  float d = abs(v_uv.y);

  vec2 nUV = vec2(u * 2.4 - u_time * 4.5 + u_seed, v_uv.y * 0.85 + u_seed * 0.4);
  float plasma = texture(u_noiseTex, nUV).g;
  float fiber = texture(u_noiseTex, nUV * vec2(1.8, 2.2)).b;

  float core = exp(-d * 13.5) * (0.85 + 0.30 * fiber);
  float sheath = exp(-d * 3.0) * (0.34 + 0.98 * plasma);
  float endFade = smoothstep(0.0, 0.05, u) * (1.0 - smoothstep(0.92, 1.0, u));

  vec3 col = u_coronaCol * sheath * 0.96 + u_coreCol * core * 1.55;
  col *= endFade * u_alpha;
  fragColor = vec4(col, 1.0);
}`,

  particleVS: `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad;
layout(location = 1) in vec4 a_posSizeRot;
layout(location = 2) in vec4 a_stretchKind;
layout(location = 3) in vec3 a_color;

out vec2 v_uv;
out float v_kind;
out float v_seed;
out float v_alpha;
out vec3 v_color;

uniform vec2 u_res;

void main() {
  v_uv = a_quad;
  v_kind = a_stretchKind.y;
  v_seed = a_stretchKind.z;
  v_alpha = a_stretchKind.w;
  v_color = a_color;

  float sz = a_posSizeRot.z;
  float rot = a_posSizeRot.w;
  float c = cos(rot), s = sin(rot);
  vec2 local = vec2(a_quad.x * sz * a_stretchKind.x, a_quad.y * sz);
  vec2 px = a_posSizeRot.xy + vec2(local.x * c - local.y * s, local.x * s + local.y * c);
  vec2 ndc = vec2((px.x / u_res.x) * 2.0 - 1.0, 1.0 - (px.y / u_res.y) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}`,

  particleFS: `#version 300 es
precision highp float;
in vec2 v_uv;
in float v_kind;
in float v_seed;
in float v_alpha;
in vec3 v_color;
out vec4 fragColor;

void main() {
  vec2 p = v_uv;
  float inten = 0.0;
  vec3 col = v_color;

  if (v_kind < 0.5) {
    float d = length(vec2(p.x * 0.95, p.y * 1.45));
    inten = exp(-d * 4.2) * smoothstep(1.0, 0.25, d);
    col = mix(v_color, vec3(3.4, 3.0, 2.5), smoothstep(0.4, 0.95, inten));
  } else if (v_kind < 1.5) {
    float x = p.x;
    float y = p.y * 1.45;
    float petal = abs(y) / max(0.001, (1.0 - x * x) * 0.65);
    float body = 1.0 - smoothstep(0.68, 1.0, abs(x) * 0.45 + petal * 0.72);
    float rim = smoothstep(0.45, 0.85, abs(x) * 0.45 + petal * 0.72) * body;
    inten = body * 0.85 + rim * 0.95;
    col = mix(v_color, vec3(3.2, 2.3, 1.4), rim * 0.75 + smoothstep(0.5, 1.0, x) * 0.35);
  } else if (v_kind < 2.5) {
    float d = length(p);
    inten = exp(-d * 3.5) * smoothstep(1.0, 0.15, d);
    col = mix(v_color, vec3(3.5, 2.4, 1.0), smoothstep(0.45, 0.98, inten));
  } else if (v_kind < 3.5) {
    float ax = abs(p.x), ay = abs(p.y);
    float core = exp(-length(p) * 4.8);
    float spike = exp(-ax * 8.5) * exp(-ay * 1.8) + exp(-ay * 8.5) * exp(-ax * 1.8);
    inten = (core + spike * 0.9) * smoothstep(1.0, 0.2, length(p));
    col = mix(v_color, vec3(3.2, 3.5, 4.0), smoothstep(0.4, 1.0, inten));
  } else if (v_kind < 4.5) {
    float d = length(p);
    inten = exp(-d * 3.5) * smoothstep(1.0, 0.15, d);
    col = mix(v_color, vec3(2.8, 3.5, 4.2), smoothstep(0.45, 0.98, inten));
  } else {
    float d = length(vec2(p.x * 0.92, p.y * 1.65));
    inten = exp(-d * 4.4) * smoothstep(1.0, 0.22, d);
    col = mix(v_color, vec3(2.9, 3.6, 4.2), smoothstep(0.4, 0.95, inten));
  }

  inten *= v_alpha;
  if (inten < 0.006) discard;
  fragColor = vec4(col * inten, 1.0);
}`,

  starburstFS: `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform float u_alpha;
uniform float u_anamorphic;
uniform vec3 u_coreCol;
uniform vec3 u_rayCol;

void main() {
  vec2 p = v_uv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  float core = exp(-r * 6.0);
  float halo = exp(-r * 2.4) * 0.56;
  float hSpike = exp(-abs(p.y) * 13.5) * exp(-abs(p.x) * (2.5 / max(1.0, u_anamorphic)));
  float vSpike = exp(-abs(p.x) * 14.5) * exp(-abs(p.y) * 4.2);
  float d1 = exp(-abs(p.x + p.y) * 10.0) * exp(-r * 3.6) * 0.58;
  float d2 = exp(-abs(p.x - p.y) * 10.0) * exp(-r * 3.6) * 0.58;

  float env = smoothstep(1.0, 0.12, r);
  vec3 col = u_coreCol * (core * 2.45 + (hSpike + vSpike) * 1.45)
           + u_rayCol * (halo + (d1 + d2) * 1.28 + hSpike * 0.92);
  fragColor = vec4(col * env * u_alpha, 1.0);
}`,

  shockRingFS: `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform float u_ringPos;
uniform float u_ringWidth;
uniform float u_alpha;
uniform vec3 u_coreCol;
uniform vec3 u_edgeCol;

void main() {
  vec2 p = v_uv * 2.0 - 1.0;
  float r = length(p);
  if (r > 1.0) discard;

  float d = (r - u_ringPos) / max(u_ringWidth, 0.02);
  float band = exp(-d * d * 2.4);
  float crest = exp(-d * d * 11.0);
  vec3 col = (u_edgeCol * band * 1.15 + u_coreCol * crest * 1.85) * u_alpha * smoothstep(1.0, 0.72, r);
  fragColor = vec4(col, 1.0);
}`,

  brightFS: `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D u_sceneTex;
uniform float u_thresh;
uniform float u_knee;

void main() {
  vec3 col = texture(u_sceneTex, v_uv).rgb;
  float br = max(col.r, max(col.g, col.b));
  float rq = clamp(br - u_thresh + u_knee, 0.0, 2.0 * u_knee);
  rq = (rq * rq) / max(4.0 * u_knee, 0.0001);
  float w = max(rq, br - u_thresh) / max(br, 0.0001);
  fragColor = vec4(col * max(w, 0.0), 1.0);
}`,

  kawaseDownFS: `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D u_tex;
uniform vec2 u_halfPixel;
void main() {
  vec4 sum = texture(u_tex, v_uv) * 4.0;
  sum += texture(u_tex, v_uv - u_halfPixel);
  sum += texture(u_tex, v_uv + u_halfPixel);
  sum += texture(u_tex, v_uv + vec2(u_halfPixel.x, -u_halfPixel.y));
  sum += texture(u_tex, v_uv - vec2(u_halfPixel.x, -u_halfPixel.y));
  fragColor = sum / 8.0;
}`,

  kawaseUpFS: `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;
uniform sampler2D u_tex;
uniform vec2 u_halfPixel;
void main() {
  vec4 sum = texture(u_tex, v_uv + vec2(-u_halfPixel.x * 2.0, 0.0));
  sum += texture(u_tex, v_uv + vec2(-u_halfPixel.x, u_halfPixel.y)) * 2.0;
  sum += texture(u_tex, v_uv + vec2(0.0, u_halfPixel.y * 2.0));
  sum += texture(u_tex, v_uv + vec2(u_halfPixel.x, u_halfPixel.y)) * 2.0;
  sum += texture(u_tex, v_uv + vec2(u_halfPixel.x * 2.0, 0.0));
  sum += texture(u_tex, v_uv + vec2(u_halfPixel.x, -u_halfPixel.y)) * 2.0;
  sum += texture(u_tex, v_uv + vec2(0.0, -u_halfPixel.y * 2.0));
  sum += texture(u_tex, v_uv + vec2(-u_halfPixel.x, -u_halfPixel.y)) * 2.0;
  fragColor = sum / 12.0;
}`,

  // Pure-GPU 1:1 port of CK Fire Wave (MOD_FIRE_WAVE_SURGE + CK_FIRE_LIB) on native 480x270 HD-2D pixel grid
  fireWaveFS: `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_noiseTex;
uniform vec2 u_origin;
uniform float u_time;
uniform float u_seed;
uniform float u_layer;

uint hStep(uint h, int n) {
  h = (h ^ uint(n)) * 0x85ebca6bu;
  h ^= h >> 13u;
  h *= 0xc2b2ae35u;
  h ^= h >> 16u;
  return h;
}

float rand2(int a, int b) {
  uint h = 0x9e3779b9u;
  h = hStep(h, a);
  h = hStep(h, b);
  return float(h) * (1.0 / 4294967296.0);
}

float rand3(int a, int b, int c) {
  uint h = 0x9e3779b9u;
  h = hStep(h, a);
  h = hStep(h, b);
  h = hStep(h, c);
  return float(h) * (1.0 / 4294967296.0);
}

float noise1(float x, int seed) {
  float fl = floor(x);
  int i = int(fl);
  float f = x - fl;
  float u = f * f * (3.0 - 2.0 * f);
  return mix(rand2(i, seed), rand2(i + 1, seed), u) * 2.0 - 1.0;
}

float noise2(float x, float y, int seed) {
  float flx = floor(x);
  float fly = floor(y);
  int ix = int(flx);
  int iy = int(fly);
  float fx = x - flx;
  float fy = y - fly;
  float ux = fx * fx * (3.0 - 2.0 * fx);
  float uy = fy * fy * (3.0 - 2.0 * fy);
  float a = rand3(ix, iy, seed);
  float b = rand3(ix + 1, iy, seed);
  float c = rand3(ix, iy + 1, seed);
  float d = rand3(ix + 1, iy + 1, seed);
  return mix(mix(a, b, ux), mix(c, d, ux), uy) * 2.0 - 1.0;
}

float boilTurbulence(float x, float y, float t, int seed, float freq, float riseSpeed) {
  float sx = x * freq;
  float sy = (y + t * riseSpeed) * freq;
  float wx = noise2(sx + 11.3, sy * 0.85 - t * 0.95, seed + 13) * 1.55;
  float wy = noise2(sx - 7.1 + t * 0.45, sy * 0.9 + 5.2, seed + 47) * 1.45;
  float n1 = noise2(sx + wx, sy + wy, seed + 91);
  float n2 = noise2((sx + wx * 0.72) * 2.05, (sy + wy * 0.72) * 2.05 + t * 1.9, seed + 137);
  float billow = 0.5 + 0.36 * n1 + 0.14 * n2;
  float ridge = 1.0 - abs(n2);
  return clamp(billow * 0.66 + ridge * ridge * 0.34, 0.0, 1.0);
}

float ckFlicker(float t, int seed) {
  return 0.93
    + 0.07 * sin(t * 14.3 + float(seed) * 1.7)
    + 0.05 * sin(t * 21.7 + float(seed) * 3.1)
    + 0.04 * noise1(t * 9.5, seed + 19);
}

float easeOutCubic(float u) {
  float k = 1.0 - clamp(u, 0.0, 1.0);
  return 1.0 - k * k * k;
}

float easeInOutQuad(float u) {
  float k = clamp(u, 0.0, 1.0);
  return k < 0.5 ? 2.0 * k * k : 1.0 - pow(-2.0 * k + 2.0, 2.0) * 0.5;
}

vec3 invAcesFire(vec3 cRaw) {
  vec3 c = clamp(cRaw, 0.0, 0.935);
  vec3 a = 2.51 - 2.43 * c;
  vec3 b = 0.03 - 0.59 * c;
  vec3 d = -0.14 * c;
  vec3 disc = max(vec3(0.0), b * b - 4.0 * a * d);
  return ((-b + sqrt(disc)) / max(vec3(0.001), 2.0 * a)) / 1.08;
}

vec3 ckFirePaletteHdr(float heat) {
  // Classic bright fiery orange -> solar amber -> molten gold flame (crimson ONLY on thin outer tips!)
  vec3 c;
  if (heat >= 0.93)      c = vec3(1.000, 0.992, 0.930); // #fffded tight white-hot heart
  else if (heat >= 0.82) c = vec3(1.000, 0.945, 0.620); // #fff19e bright pale gold
  else if (heat >= 0.68) c = vec3(1.000, 0.835, 0.290); // #ffd54a molten gold
  else if (heat >= 0.52) c = vec3(1.000, 0.655, 0.125); // #ffa720 vivid solar amber
  else if (heat >= 0.36) c = vec3(1.000, 0.485, 0.080); // #ff7c14 fiery orange
  else if (heat >= 0.22) c = vec3(0.980, 0.335, 0.055); // #fa550e hot orange-red
  else                   c = vec3(0.840, 0.165, 0.038); // #d62a0a thin crimson outer rim

  vec3 base = invAcesFire(c);
  float hot = clamp((heat - 0.52) / 0.48, 0.0, 1.0);
  return base * (1.04 + hot * hot * 0.72);
}

void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;

  vec2 p = pix - u_origin;
  if (p.x < -165.0 || p.x > 165.0 || p.y < -136.0 || p.y > 26.0) discard;

  const float SWELL_END = 0.30;
  const float SWEEP_END = 1.66;
  const float DIE_END = 2.38;

  float endFade = 1.0 - smoothstep(1.92, DIE_END, u_time);
  if (endFade <= 0.01) discard;

  int S = int(u_seed) * 31;
  float fl = ckFlicker(u_time, S);

  float swellK = easeOutCubic(clamp(u_time / SWELL_END, 0.0, 1.0));
  float sweepRaw = clamp((u_time - 0.04) / (SWEEP_END - 0.04), 0.0, 1.0);
  // Fast explosive launch from in front of hero (+102), hitting front enemy at 0.55s (+2), back enemy at 1.55s (-82)!
  float sweepU = 1.0 - pow(1.0 - sweepRaw, 1.85);
  float dieK = smoothstep(SWEEP_END - 0.14, DIE_END - 0.08, u_time);

  float frontX = mix(102.0, -84.0, sweepU);
  float wallWidth = mix(40.0, 86.0, swellK) * (1.0 - dieK * 0.28);
  float wallH = mix(34.0, 94.0, swellK) * (0.90 + 0.14 * sin(sweepU * 3.14159265)) * (1.0 - dieK * dieK * 0.82);
  float wallAlive = swellK * (1.0 - dieK);

  float x = p.x;
  float y = p.y;

  // --- BACK LAYER: Rolling ground heat pool + warm tracked inner glow + organic trailing floor glow ---
  if (u_layer < 0.5) {
    vec3 backHdr = vec3(0.0);

    if (wallAlive > 0.02 && y > -14.0 && y < 22.0) {
      float washCx = clamp(frontX + wallWidth * 0.38, -76.0, 118.0);
      float washRx = clamp(wallWidth * 0.80 + 18.0, 34.0, 92.0);
      vec2 gd = vec2((x - washCx) / washRx, (y - 4.0) / 14.0);
      float gDist = length(gd);
      if (gDist < 1.0) {
        float f = 1.0 - gDist;
        float k = f * f * 0.38 * wallAlive * fl * endFade;
        vec3 poolCol = f > 0.62 ? vec3(1.00, 0.72, 0.22) : f > 0.28 ? vec3(0.96, 0.38, 0.06) : vec3(0.75, 0.14, 0.03);
        backHdr += poolCol * k * 1.15;
      }
    }

    if (wallAlive > 0.03) {
      float wPow = wallAlive * wallAlive * fl * endFade;
      float d1 = length(vec2(x - clamp(frontX + wallWidth * 0.32, -76.0, 118.0), y - (-wallH * 0.38))) / 48.0;
      if (d1 < 1.0) {
        float f1 = 1.0 - d1;
        backHdr += vec3(1.00, 0.42, 0.07) * (f1 * f1 * 0.36 * wPow);
      }
      float d2 = length(vec2(x - clamp(frontX + wallWidth * 0.52, -72.0, 122.0), y - (-22.0))) / 58.0;
      if (d2 < 1.0) {
        float f2 = 1.0 - d2;
        backHdr += vec3(0.84, 0.16, 0.03) * (f2 * f2 * 0.26 * wPow);
      }
    }

    float wakeLeft = frontX + 8.0;
    if (x >= wakeLeft && x <= 140.0 && y >= -8.0 && y <= 14.0) {
      float crack = 0.5 + 0.5 * noise2(x * 0.11, y * 0.22, S + 173);
      float passFrac = (122.0 - x) / 186.0;
      float passT = mix(0.06, SWEEP_END, passFrac);
      float age = u_time - passT;
      if (age > 0.0 && age < 1.05) {
        float au = age / 1.05;
        float life = smoothstep(0.0, 0.14, au) * (1.0 - smoothstep(0.28, 1.0, au + (0.5 - crack) * 0.26));
        float yEll = exp(-pow((y - 3.0) / 6.5, 2.0));
        float xFade = smoothstep(wakeLeft, wakeLeft + 14.0, x) * (1.0 - smoothstep(92.0, 136.0, x - (crack - 0.5) * 26.0));
        float bed = crack * life * yEll * xFade * endFade * fl * 0.42;
        backHdr += mix(vec3(0.82, 0.16, 0.03), vec3(1.15, 0.48, 0.08), crack) * bed;
      }
    }

    float peakB = max(backHdr.r, max(backHdr.g, backHdr.b));
    if (peakB < 0.008) discard;
    fragColor = vec4(backHdr, 0.0);
    return;
  }

  // --- FRONT LAYER: Towering Forward-Curling Tsunami Wall of Fire + Seamless Roaring Ground Wake ---
  float hWall = 0.0;
  float backX = frontX + wallWidth;
  if (swellK > 0.02 && wallH > 5.0 && wallAlive > 0.01 && x >= frontX - 38.0 && x <= backX + 36.0) {
    // Forward-curling breaking wave hook: upper crest leans boldly forward (-26px) while concave hollow curves under!
    float vApprox = clamp(-y / max(12.0, wallH), 0.0, 1.15);
    float curlHook = (pow(vApprox, 1.45) * 26.0 - sin(vApprox * 3.14159265) * 8.0) * swellK;
    float waveX = x + curlHook;
    float uX = (waveX - frontX) / max(14.0, wallWidth);

    float crestArch = smoothstep(-0.22, 0.22, uX) * (1.0 - smoothstep(0.32, 1.16, uX) * 0.62);
    float crownNoise = noise1(x * 0.058 + u_time * 5.8, S + 41) * 0.22 + sin(uX * 7.5 - u_time * 7.2) * 0.09;
    float localH = max(10.0, wallH * clamp(crestArch + crownNoise * crestArch, 0.06, 1.16));

    float v = -y / localH;
    if (v >= -0.20 && v <= 1.24) {
      float turb = boilTurbulence((x + u_time * 96.0) * 0.80, y * 0.78, u_time, S + 17, 0.082, 114.0);

      // Concave breaking-wave undercut under the curling lip
      float undercut = exp(-pow((uX - 0.06) / 0.16, 2.0)) * exp(-pow((v - 0.42) / 0.26, 2.0)) * 0.28 * swellK;
      float frontMask = smoothstep(-0.14, 0.20, uX + (turb - 0.42) * 0.34 - undercut);
      float backMask = 1.0 - smoothstep(0.58, 1.26, uX - (turb - 0.42) * 0.46);
      float rightSafeFade = 1.0 - smoothstep(98.0, 146.0, x - (turb - 0.50) * 28.0);
      float leftSafeFade = smoothstep(-152.0, -118.0, x + (turb - 0.50) * 22.0);
      float topMask = 1.0 - smoothstep(0.52, 1.14, v + (0.50 - turb) * 0.48);
      float footMask = y > 0.0 ? clamp(1.0 - pow(y / 11.0, 2.0), 0.0, 1.0) : 1.0;
      float dieHole = dieK > 0.04 ? (1.0 - smoothstep(0.08, 0.86, dieK * 1.24 - turb * 0.68)) : 1.0;

      float body = frontMask * backMask * rightSafeFade * leftSafeFade * topMask * footMask * dieHole;
      if (body > 0.05) {
        // Bright molten-gold core + fiery orange body with thin crimson outer tongues
        float lipHeart = exp(-pow((uX - 0.28) / 0.24, 2.0))
                       * exp(-pow((clamp(v, 0.0, 1.0) - 0.26) / 0.26, 2.0))
                       * 0.36 * wallAlive;
        float veins = pow(0.5 + 0.5 * sin(waveX * 0.13 - y * 0.15 - u_time * 12.0), 4.0) * 0.18 * body;
        hWall = body * (0.28 + 0.58 * turb) + lipHeart + veins;
      }
    }
  }

  // Part B: Seamless blazing ground wake licks tapering cleanly behind the surging wave
  float hWake = 0.0;
  float wakeLeft = frontX + 6.0;
  if (swellK > 0.02 && x >= wakeLeft && x <= 144.0 && y >= -52.0 && y <= 12.0) {
    float turb = boilTurbulence(x * 0.90, y * 0.88, u_time, S + 67, 0.098, 98.0);
    float passFrac = (122.0 - x) / 186.0;
    float passT = mix(0.06, SWEEP_END, passFrac);
    float wakeAge = u_time - passT;
    if (wakeAge > 0.0 && wakeAge < 1.12) {
      float wu = wakeAge / 1.12;
      float wuWarped = wu + (0.48 - turb) * 0.38;
      float wakeLife = smoothstep(0.0, 0.14, wu) * (1.0 - smoothstep(0.24, 1.0, wuWarped));
      if (wakeLife > 0.03) {
        float lickWave = 0.58 + 0.42 * sin(x * 0.16 + u_time * 6.2 + float(S));
        float lickH = (32.0 + 18.0 * lickWave) * wakeLife;
        float wy = -y / max(5.0, lickH);
        if (wy >= -0.26 && wy <= 1.18) {
          float topCut = 1.0 - smoothstep(0.22, 1.06, wy + (0.48 - turb) * 0.58);
          float footCut = y > 0.0 ? clamp(1.0 - pow(y / 8.5, 2.0), 0.0, 1.0) : 1.0;
          float xFade = smoothstep(wakeLeft, wakeLeft + 14.0, x) * (1.0 - smoothstep(88.0, 140.0, x - (turb - 0.50) * 28.0));
          float wShape = topCut * footCut * xFade;
          if (wShape > 0.04) {
            hWake = wShape * (0.30 + 0.56 * turb) * wakeLife;
          }
        }
      }
    }
  }

  float heat = clamp((max(hWall, hWake) + min(hWall, hWake) * 0.18) * (0.94 + 0.07 * fl) * endFade, 0.0, 1.00);
  if (heat <= 0.08) discard;

  vec3 col = ckFirePaletteHdr(heat);
  fragColor = vec4(col, 1.0);
}`,

  // Crisp 1:1 480x270 Native PixelFX Foreground + Per-Pixel HDR Emission into RGBA16F
  pixelfxFS: `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_pixColorTex;
uniform sampler2D u_pixEmitTex;

void main() {
  vec4 col = texture(u_pixColorTex, v_uv);
  if (col.a < 0.02) discard;
  float emitNorm = texture(u_pixEmitTex, v_uv).r;
  float boost = max(1.0, emitNorm * 5.5);
  fragColor = vec4(col.rgb * boost, col.a);
}`,

  // Universal GPU Live-Sprite + Split-Bloom HDR Pass (routes ANY remaining live effect / aura onto WebGL2 GPU bloom!)
  liveSpriteVS: `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_pos;
uniform vec4 u_rect; // x0, y0, x1, y1 in 480x270 top-down pixels
uniform float u_flip;
out vec2 v_uv;
void main() {
  vec2 t = a_pos * 0.5 + 0.5;
  vec2 px = mix(u_rect.xy, u_rect.zw, t);
  vec2 ndc = vec2((px.x / 480.0) * 2.0 - 1.0, 1.0 - (px.y / 270.0) * 2.0);
  v_uv = vec2(u_flip > 0.5 ? 1.0 - t.x : t.x, 1.0 - t.y);
  gl_Position = vec4(ndc, 0.0, 1.0);
}`,

  liveSpriteFS: `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_colorTex;
uniform sampler2D u_lightTex;
uniform float u_hasLight;
uniform float u_alpha;
uniform float u_emitBoost;

vec3 invAcesVec(vec3 cRaw) {
  vec3 c = clamp(cRaw, 0.0, 0.935);
  vec3 a = 2.51 - 2.43 * c;
  vec3 b = 0.03 - 0.59 * c;
  vec3 d = -0.14 * c;
  vec3 disc = max(vec3(0.0), b * b - 4.0 * a * d);
  return ((-b + sqrt(disc)) / max(vec3(0.001), 2.0 * a)) / 1.08;
}

void main() {
  vec4 c = texture(u_colorTex, v_uv);
  vec4 l = u_hasLight > 0.5 ? texture(u_lightTex, v_uv) : vec4(0.0);
  if (c.a < 0.01 && l.a < 0.01) discard;
  vec3 premul = c.rgb * c.a;
  vec3 baseHdr = c.a > 0.01 ? invAcesVec(premul) : vec3(0.0);
  float luma = max(premul.r, max(premul.g, premul.b));
  float selfGlow = luma > 0.55 ? pow((luma - 0.55) / 0.45, 2.0) * 0.72 : 0.0;
  float edgeL = smoothstep(0.0, 0.12, v_uv.x) * smoothstep(1.0, 0.88, v_uv.x)
              * smoothstep(0.0, 0.08, v_uv.y);
  vec3 emitHdr = l.rgb * (l.a * edgeL) * u_emitBoost + premul * selfGlow * u_emitBoost;
  vec3 outRgb = (baseHdr + emitHdr) * u_alpha;
  fragColor = vec4(outRgb, c.a * u_alpha);
}`,

  // Transparent-alpha HDR composite: Dual-band Kawase bloom + ACES filmic tone map + premultiplied alpha
  compositeAlphaFS: `#version 300 es
precision highp float;
in vec2 v_uv;
out vec4 fragColor;

uniform sampler2D u_sceneTex;
uniform sampler2D u_bloomWideTex;
uniform sampler2D u_bloomTightTex;
uniform float u_bloomWide;
uniform float u_bloomTight;

vec3 acesFilmic(vec3 x) {
  float a = 2.51;
  float b = 0.03;
  float c = 2.43;
  float d = 0.59;
  float e = 0.14;
  return clamp((x * (a * x + b)) / (x * (c * x + d) + e), 0.0, 1.0);
}

void main() {
  vec4 scene = texture(u_sceneTex, v_uv);
  vec3 bloomWide = texture(u_bloomWideTex, v_uv).rgb;
  vec3 bloomTight = texture(u_bloomTightTex, v_uv).rgb;
  vec3 bloom = bloomWide * u_bloomWide + bloomTight * u_bloomTight;
  vec3 hdr = scene.rgb + bloom;

  vec3 mapped = acesFilmic(hdr * 1.08);
  float peak = max(mapped.r, max(mapped.g, mapped.b));
  float alpha = clamp(max(scene.a, peak), 0.0, 1.0);
  if (alpha < 0.002) {
    fragColor = vec4(0.0);
    return;
  }
  fragColor = vec4(mapped, alpha);
}`,
};

// Relative glacier spire offsets clustered around target points [0, 1, 2]
const GLACIER_SPIRE_DEFS = [
  // Cluster 0 (upper target)
  { cl: 0, dx: -26, dy: 6, z: -28, h: 116, r: 24, tiltZ: -0.24, tiltX: 0.14, rotY: 0.2, delay: 0.00, mesh: 0 },
  { cl: 0, dx: 6, dy: 10, z: 12, h: 146, r: 28, tiltZ: 0.12, tiltX: -0.10, rotY: 1.1, delay: 0.03, mesh: 1 },
  { cl: 0, dx: 32, dy: -2, z: -18, h: 98, r: 21, tiltZ: 0.30, tiltX: 0.12, rotY: 2.3, delay: 0.05, mesh: 0 },
  // Cluster 1 (centerpiece hero target!)
  { cl: 1, dx: -36, dy: 6, z: -22, h: 158, r: 30, tiltZ: -0.22, tiltX: 0.10, rotY: 0.6, delay: 0.02, mesh: 1 },
  { cl: 1, dx: 2, dy: 10, z: 28, h: 192, r: 36, tiltZ: 0.04, tiltX: -0.14, rotY: 1.7, delay: 0.01, mesh: 0 },
  { cl: 1, dx: 36, dy: 2, z: -16, h: 164, r: 31, tiltZ: 0.24, tiltX: 0.08, rotY: 2.8, delay: 0.04, mesh: 1 },
  { cl: 1, dx: -16, dy: 16, z: 46, h: 108, r: 22, tiltZ: -0.34, tiltX: -0.18, rotY: 0.9, delay: 0.06, mesh: 0 },
  { cl: 1, dx: 22, dy: 18, z: 42, h: 112, r: 22, tiltZ: 0.32, tiltX: -0.16, rotY: 3.4, delay: 0.07, mesh: 1 },
  // Cluster 2 (lower target)
  { cl: 2, dx: -22, dy: 4, z: -18, h: 122, r: 25, tiltZ: -0.26, tiltX: 0.12, rotY: 1.4, delay: 0.03, mesh: 0 },
  { cl: 2, dx: 8, dy: 8, z: 18, h: 152, r: 29, tiltZ: 0.10, tiltX: -0.12, rotY: 2.6, delay: 0.04, mesh: 1 },
  { cl: 2, dx: 36, dy: 0, z: -12, h: 104, r: 22, tiltZ: 0.34, tiltX: 0.10, rotY: 0.4, delay: 0.06, mesh: 0 },
  // Midground bridging shards
  { cl: 1, dx: -70, dy: -14, z: -36, h: 86, r: 18, tiltZ: -0.38, tiltX: 0.16, rotY: 2.1, delay: 0.05, mesh: 1 },
  { cl: 1, dx: 54, dy: 28, z: -32, h: 92, r: 19, tiltZ: 0.28, tiltX: 0.15, rotY: 1.2, delay: 0.05, mesh: 0 },
  { cl: 1, dx: -6, dy: -22, z: -48, h: 128, r: 25, tiltZ: -0.08, tiltX: 0.18, rotY: 2.9, delay: 0.03, mesh: 1 },
];

// Deterministic Grand Trinity particle & shard descriptors (relative to cluster / centroid!)
function buildTrinityDescriptors() {
  const particles = [];
  const shards = [];

  const addBurstRel = (cluster, seed, t0, count, ox, oy, cfg) => {
    const rng = mulberry32(seed);
    for (let i = 0; i < count; i++) {
      const ang = lerp(cfg.angMin, cfg.angMax, rng()) + (rng() - 0.5) * (cfg.angJitter || 0);
      const spd = lerp(cfg.spdMin, cfg.spdMax, rng());
      const delay = rng() * (cfg.spreadT || 0.04);
      particles.push({
        cluster, // -1 = formation centroid, 0..2 = cluster target
        t0: t0 + delay,
        life: lerp(cfg.lifeMin, cfg.lifeMax, rng()),
        dx0: ox + (rng() - 0.5) * (cfg.posJx || 8),
        dy0: oy + (rng() - 0.5) * (cfg.posJy || 8),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        ax: cfg.ax || 0,
        ay: cfg.ay || 0,
        drag: cfg.drag || 1.6,
        size: lerp(cfg.szMin, cfg.szMax, rng()),
        stretch: cfg.stretch || 1.0,
        kind: cfg.kind,
        rot0: rng() * Math.PI * 2,
        vrot: (rng() - 0.5) * (cfg.vrot || 4.0),
        swirl: (rng() - 0.5) * (cfg.swirl || 0),
        col: cfg.cols[Math.floor(rng() * cfg.cols.length)],
        seed: rng() * 10,
      });
    }
  };

  // Sky seal arcane dust rising across enemy zone (0.10-0.85s)
  addBurstRel(-1, 2001, 0.12, 72, 0, -20, {
    angMin: -Math.PI * 0.65, angMax: -Math.PI * 0.35, spdMin: 55, spdMax: 165, spreadT: 0.65,
    lifeMin: 0.55, lifeMax: 0.95, posJx: 240, posJy: 60, ay: -60, drag: 0.6,
    szMin: 4, szMax: 9, stretch: 1.0, kind: 3, swirl: 18,
    cols: [[2.9, 2.1, 0.75], [2.0, 0.95, 3.3]],
  });

  // Act 1 Volcanic Inferno embers (0.85-1.90s, 315+ embers!)
  for (let ei = 0; ei < 3; ei++) {
    addBurstRel(ei, 2100 + ei * 53, 0.88, 105, 0, -24, {
      angMin: -Math.PI * 0.72, angMax: -Math.PI * 0.28, spdMin: 120, spdMax: 440, spreadT: 0.65,
      lifeMin: 0.45, lifeMax: 1.05, posJx: 80, posJy: 35, ax: 45, ay: -140, drag: 1.1,
      szMin: 4, szMax: 11, stretch: 1.8, kind: 2, swirl: 36,
      cols: [[3.7, 1.85, 0.35], [3.3, 0.88, 0.12], [2.6, 0.32, 0.08]],
    });
  }

  // Act 2 Glacial Shatter frost glints & sparks (2.25s)
  for (let ei = 0; ei < 3; ei++) {
    addBurstRel(ei, 2300 + ei * 61, 2.25, 60, 0, -48, {
      angMin: 0, angMax: Math.PI * 2, spdMin: 140, spdMax: 640, spreadT: 0.06,
      lifeMin: 0.35, lifeMax: 0.80, posJx: 42, posJy: 54, ay: 180, drag: 2.2,
      szMin: 5, szMax: 12, stretch: 1.2, kind: 3,
      cols: [[2.3, 3.3, 4.1], [0.85, 2.3, 3.7]],
    });
  }

  // Act 3 Tempest Plasma Lightning bouncing electric sparks (3.20s, 345+ sparks!)
  for (let ei = 0; ei < 3; ei++) {
    addBurstRel(ei, 2500 + ei * 71, 3.20, 115, 0, -20, {
      angMin: -Math.PI * 0.95, angMax: -Math.PI * 0.05, spdMin: 220, spdMax: 940, spreadT: 0.14,
      lifeMin: 0.28, lifeMax: 0.95, posJx: 40, posJy: 36, ay: 520, drag: 1.8,
      szMin: 4, szMax: 11, stretch: 4.4, kind: 0,
      cols: [[2.7, 2.9, 4.3], [1.9, 0.90, 3.9], [0.95, 2.7, 4.0]],
    });
  }

  // 96 Tumbling 3D Crystal Shatter Shards for Act 2 shatter @ 2.25s
  const rng = mulberry32(8842);
  for (let i = 0; i < 96; i++) {
    const ang = -Math.PI * 0.92 + rng() * Math.PI * 0.84;
    const spd = 160 + rng() * 520;
    shards.push({
      cl: i % 3,
      dx0: (rng() - 0.5) * 86,
      dy0: -25 - rng() * 110,
      z0: (rng() - 0.5) * 90,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd - 90,
      vz: (rng() - 0.5) * 260,
      rx0: rng() * Math.PI * 2,
      ry0: rng() * Math.PI * 2,
      rz0: rng() * Math.PI * 2,
      vrx: (rng() - 0.5) * 18,
      vry: (rng() - 0.5) * 18,
      vrz: (rng() - 0.5) * 18,
      scale: 7 + rng() * 14,
      life: 0.42 + rng() * 0.48,
      seed: rng() * 10,
    });
  }

  return { particles, shards };
}

const TRINITY_DATA = buildTrinityDescriptors();

function resolveTrinityLayout(anchors, cam) {
  const panX = (cam?.panX ?? 0) * 2;
  const panY = (cam?.panY ?? 0) * 2;
  const raw = (anchors?.length ? anchors : [{ x: 120, y: 202, midY: 28 }]).map((a) => ({
    x: clamp(a.x * 2 - panX, 64, 460),
    y: clamp(a.y * 2 - panY, 260, 480),
    midY: (a.midY ?? 26) * 2,
  }));

  const sorted = raw.slice().sort((a, b) => a.y - b.y);
  let pts;
  if (sorted.length >= 3) {
    pts = [sorted[0], sorted[1], sorted[2]];
  } else if (sorted.length === 2) {
    const mid = {
      x: (sorted[0].x + sorted[1].x) * 0.5,
      y: (sorted[0].y + sorted[1].y) * 0.5,
      midY: (sorted[0].midY + sorted[1].midY) * 0.5,
    };
    pts = [sorted[0], mid, sorted[1]];
  } else {
    const c = sorted[0];
    const spreadX = c.midY >= 70 ? 64 : 50;
    pts = [
      { x: clamp(c.x - spreadX, 64, 440), y: c.y - 34, midY: c.midY },
      { x: c.x, y: c.y, midY: c.midY },
      { x: clamp(c.x + spreadX, 72, 460), y: c.y + 30, midY: c.midY },
    ];
  }

  const cx = raw.reduce((s, p) => s + p.x, 0) / raw.length;
  const cy = raw.reduce((s, p) => s + p.y, 0) / raw.length;
  return {
    pts,
    cx,
    cy,
    skyX: cx,
    skyY: clamp(cy - 304, 84, 126),
    groundX: cx,
    groundY: clamp(cy + 12, 340, 456),
  };
}

function resolveLotusLayout(fx, cam) {
  const panX = cam?.panX ?? 0;
  const panY = cam?.panY ?? 0;
  const tgt = fx?.anchors?.[0] ?? { x: 120, y: 198, midY: 36, boss: false };
  const cas = fx?.caster ?? { x: 316, y: 176 };
  const tx = tgt.x - panX;
  const ty = tgt.y - panY;
  const midY = tgt.midY ?? 36;
  const boss = Boolean(tgt.boss);
  const sx = cas.x - panX;
  const sy = cas.y - panY;
  const mx = tx + (boss ? 68 : 56);
  const my = ty;
  const fxPos = clamp(tx - 44, 38, 430);
  const fyPos = clamp(ty + 24, 150, 252);
  return {
    tx,
    ty,
    midY,
    tcY: ty - midY,
    boss,
    sx,
    sy,
    mx,
    my,
    fx: fxPos,
    fy: fyPos,
  };
}

function evalLotusAldenPos(L, t) {
  let x = L.sx;
  let y = L.sy;
  let jumpY = 0;
  if (t < 0.24) {
    x = L.sx;
    y = L.sy;
  } else if (t < 0.46) {
    const k = smoothstep(0.24, 0.46, t);
    x = lerp(L.sx, L.mx, k);
    y = lerp(L.sy, L.my, k);
    jumpY = -Math.sin(k * Math.PI) * 9;
  } else if (t < 1.24) {
    x = L.mx;
    y = L.my;
    if (t >= 0.94 && t < 1.16) {
      const su = smoothstep(0.94, 1.16, t);
      x = L.mx - Math.sin(su * Math.PI) * 12;
    }
  } else if (t < 1.56) {
    const k = smoothstep(1.24, 1.44, t);
    x = L.mx + 16 * k;
    y = L.my - 2 * k;
    jumpY = -22 * k;
  } else if (t < 1.90) {
    const k = clamp((t - 1.56) / 0.34, 0, 1);
    x = L.mx + 16;
    y = L.my - 2;
    jumpY = -22 - Math.sin(k * Math.PI) * 1.5;
  } else if (t < 2.48) {
    const k = smoothstep(1.90, 2.02, t);
    x = lerp(L.mx + 16, L.fx, k);
    y = lerp(L.my - 2, L.fy, k);
    jumpY = lerp(-22, 0, Math.pow(k, 0.78));
  } else if (t < 2.94) {
    const rt = smoothstep(2.48, 2.92, t);
    x = lerp(L.fx, L.sx, rt);
    y = lerp(L.fy, L.sy, rt);
    jumpY = -Math.sin(rt * Math.PI) * 28;
  }
  return { x, y, jumpY };
}

export function getWebglVfxLighting(effect, realT) {
  if (!effect) return null;
  const hybrid = HYBRID_VFX_RECIPES[effect.name];
  if (hybrid) {
    if (realT < 0 || realT >= hybrid.duration) return null;
    if (typeof hybrid.getLighting === 'function') {
      const layout = typeof hybrid.resolveLayout === 'function'
        ? hybrid.resolveLayout(effect, null)
        : resolveDefaultHybridLayout(effect, null);
      return hybrid.getLighting(effect, realT, layout);
    }
    return null;
  }
  if (effect.name === 'lotus-reckoning') {
    const dur = WEBGL_VFX_META['lotus-reckoning'].duration;
    if (realT < 0 || realT >= dur) return null;

    const L = resolveLotusLayout(effect, null);
    const alden = evalLotusAldenPos(L, realT);

    const dimIn = smoothstep(0.02, 0.30, realT);
    const dimFin = smoothstep(1.60, 1.94, realT);
    const dimFade = 1.0 - smoothstep(2.50, 3.30, realT);
    const dimOut = dimFade * dimFade;
    const strength = clamp((0.68 * dimIn + 0.24 * dimFin) * dimOut, 0, 0.92);

    const tint = [
      lerp(0.42, 0.26, dimFin),
      lerp(0.24, 0.13, dimFin),
      lerp(0.46, 0.28, dimFin),
    ];

    let skyFlash = 0;
    const dtFin = realT - 1.96;
    if (dtFin >= 0 && dtFin < 0.20) {
      const fu = dtFin / 0.20;
      skyFlash = Math.sin(fu * Math.PI) * (1 - fu) * 0.42;
    }

    const floorLights = [];
    const sealFade = 1.0 - smoothstep(0.42, 0.72, realT);
    const sealGlow = smoothstep(0.02, 0.18, realT) * sealFade * sealFade;
    if (sealGlow > 0.01) {
      floorLights.push({
        x: L.sx, y: L.sy + 2, radius: 0.28,
        r: 1.0, g: 0.40, b: 0.12,
        power: sealGlow * 0.68,
      });
    }

    const slashGlow = smoothstep(0.46, 0.56, realT) * (1.0 - smoothstep(1.48, 1.82, realT));
    const chargeGlow = smoothstep(1.52, 1.84, realT) * (1.0 - smoothstep(1.92, 2.04, realT));
    const finFade = 1.0 - smoothstep(2.28, 3.22, realT);
    const finGlow = smoothstep(1.90, 2.00, realT) * finFade * finFade;
    const combatPower = Math.max(slashGlow * 0.65, chargeGlow * 0.58, finGlow * 0.96);
    if (combatPower > 0.01) {
      floorLights.push({
        x: L.tx, y: L.ty + 2, radius: finGlow > 0.05 ? 0.42 : 0.30,
        r: 1.0, g: finGlow > 0.05 ? 0.42 : 0.36, b: 0.12,
        power: combatPower,
      });
    }

    const heroFade = 1.0 - smoothstep(2.75, 3.26, realT);
    const heroGlow = smoothstep(0.06, 0.24, realT) * heroFade * heroFade;
    if (heroGlow > 0.01) {
      floorLights.push({
        x: alden.x, y: alden.y + alden.jumpY * 0.35 + 2, radius: 0.24,
        r: 1.0, g: 0.52, b: 0.16,
        power: heroGlow * 0.48,
      });
    }

    return {
      dimBoost: 0.36,
      mood: { tint, dimBoost: 0.36, side: 'enemy', strength, skyFlash },
      floorLights: floorLights.slice(0, 3),
    };
  }

  if (effect.name !== 'grand-trinity') return null;
  const dur = WEBGL_VFX_META['grand-trinity'].duration;
  if (realT < 0 || realT >= dur) return null;

  const anchors = effect.anchors?.length ? effect.anchors : [{ x: 120, y: 202 }];
  const cx480 = anchors.reduce((s, p) => s + p.x, 0) / anchors.length;
  const cy480 = anchors.reduce((s, p) => s + p.y, 0) / anchors.length;

  const dimIn = smoothstep(0.02, 0.42, realT);
  const dimOut = 1.0 - smoothstep(3.75, 4.35, realT);
  const strength = clamp(dimIn * dimOut, 0, 1);

  let tint = [0.42, 0.34, 0.72];
  let skyFlash = 0;
  if (realT < 0.85) {
    tint = [0.44, 0.34, 0.78];
  } else if (realT < 1.88) {
    tint = [0.96, 0.36, 0.12];
  } else if (realT < 2.95) {
    tint = [0.18, 0.62, 0.98];
    const dtIce = realT - 2.25;
    if (dtIce >= 0 && dtIce < 0.22) skyFlash = (1 - dtIce / 0.22) * 0.55;
  } else {
    tint = [0.58, 0.32, 0.98];
    const dtBolt = realT - 3.20;
    if (dtBolt >= 0 && dtBolt < 0.28) skyFlash = (1 - dtBolt / 0.28) * 0.92;
  }

  const floorLights = [];
  const act1 = smoothstep(0.80, 1.02, realT) * (1 - smoothstep(1.62, 1.95, realT));
  const act2 = smoothstep(1.86, 2.02, realT) * (1 - smoothstep(2.45, 2.96, realT));
  const act3 = smoothstep(3.14, 3.22, realT) * (1 - smoothstep(3.48, 4.20, realT));
  const skyGlow = smoothstep(0.12, 0.56, realT) * (1 - smoothstep(3.40, 3.90, realT));

  if (act1 > 0.01) {
    floorLights.push({
      x: cx480, y: cy480 + 4, radius: 0.40,
      r: 1.0, g: 0.42, b: 0.12,
      power: act1 * 0.92,
    });
  }
  if (act2 > 0.01) {
    floorLights.push({
      x: cx480, y: cy480 + 4, radius: 0.42,
      r: 0.22, g: 0.82, b: 1.0,
      power: act2 * 0.88,
    });
  }
  if (act3 > 0.01) {
    const strobe = 0.78 + 0.32 * Math.sin(realT * 68);
    floorLights.push({
      x: cx480, y: cy480 + 4, radius: 0.44,
      r: 0.62, g: 0.42, b: 1.0,
      power: act3 * 0.92 * strobe,
    });
  }
  if (skyGlow > 0.01) {
    floorLights.push({
      x: cx480, y: cy480 + 2, radius: 0.32,
      r: 0.64, g: 0.46, b: 1.0,
      power: skyGlow * 0.44,
    });
  }

  return {
    dimBoost: 0.38,
    mood: { tint, dimBoost: 0.38, side: 'enemy', strength, skyFlash },
    floorLights: floorLights.slice(0, 3),
  };
}

const CONTEXT_CACHE = new WeakMap();

function initContextState(canvas, withDepth) {
  if (!canvas) return null;
  const cached = CONTEXT_CACHE.get(canvas);
  if (cached) return cached;

  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    premultipliedAlpha: true,
    powerPreference: 'high-performance',
  });
  if (!gl) return null;

  const compileShader = (type, src) => {
    let fixedSrc = src;
    if (fixedSrc.includes('#version 300 es') && !/\bprecision\s+highp\s+int\s*;/.test(fixedSrc)) {
      if (/\bprecision\s+highp\s+float\s*;/.test(fixedSrc)) {
        fixedSrc = fixedSrc.replace(/\bprecision\s+highp\s+float\s*;/, 'precision highp float;\nprecision highp int;');
      } else {
        fixedSrc = fixedSrc.replace('#version 300 es', '#version 300 es\nprecision highp int;');
      }
    }
    const sh = gl.createShader(type);
    gl.shaderSource(sh, fixedSrc);
    gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(sh);
      gl.deleteShader(sh);
      throw new Error('WebGL2 shader compile failed: ' + log);
    }
    return sh;
  };

  const makeProgram = (vsSrc, fsSrc) => {
    const p = gl.createProgram();
    const vs = compileShader(gl.VERTEX_SHADER, vsSrc);
    const fs = compileShader(gl.FRAGMENT_SHADER, fsSrc);
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    gl.deleteShader(vs);
    gl.deleteShader(fs);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
      throw new Error('WebGL2 program link failed: ' + gl.getProgramInfoLog(p));
    }
    const u = {};
    const count = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < count; i++) {
      const info = gl.getActiveUniform(p, i);
      const cleanName = info.name.replace(/\[0\]$/, '');
      u[cleanName] = gl.getUniformLocation(p, info.name) ?? gl.getUniformLocation(p, cleanName);
    }
    return { prog: p, u };
  };

  const progs = {
    fissure: makeProgram(SHADERS.quadVS, SHADERS.fissureFS),
    frostCarpet: makeProgram(SHADERS.quadVS, SHADERS.frostCarpetFS),
    circle: makeProgram(SHADERS.magicCircleVS, SHADERS.magicCircleFS),
    smoke: makeProgram(SHADERS.volQuadVS, SHADERS.smokeFS),
    fire: makeProgram(SHADERS.volQuadVS, SHADERS.fireFS),
    volFirePlume: makeProgram(SHADERS.volQuadVS, SHADERS.volFirePlumeFS),
    fireWave: makeProgram(SHADERS.quadVS, SHADERS.fireWaveFS),
    ice: makeProgram(SHADERS.iceVS, SHADERS.iceFS),
    bolt: makeProgram(SHADERS.boltVS, SHADERS.boltFS),
    particle: makeProgram(SHADERS.particleVS, SHADERS.particleFS),
    starburst: makeProgram(SHADERS.volQuadVS, SHADERS.starburstFS),
    shockRing: makeProgram(SHADERS.volQuadVS, SHADERS.shockRingFS),
    bright: makeProgram(SHADERS.quadVS, SHADERS.brightFS),
    kawaseDown: makeProgram(SHADERS.quadVS, SHADERS.kawaseDownFS),
    kawaseUp: makeProgram(SHADERS.quadVS, SHADERS.kawaseUpFS),
    pixelfx: makeProgram(SHADERS.quadVS, SHADERS.pixelfxFS),
    liveSprite: makeProgram(SHADERS.liveSpriteVS, SHADERS.liveSpriteFS),
    compositeAlpha: makeProgram(SHADERS.quadVS, SHADERS.compositeAlphaFS),
  };

  const hasFloat = Boolean(
    gl.getExtension('EXT_color_buffer_float') ||
    gl.getExtension('EXT_color_buffer_half_float'),
  );
  const hdrInternalFmt = hasFloat ? gl.RGBA16F : gl.RGBA8;
  const hdrType = hasFloat ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE;

  const createFBO = (w, h, useDepth = false) => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, hdrInternalFmt, w, h, 0, gl.RGBA, hdrType, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);

    let rbo = null;
    if (useDepth) {
      rbo = gl.createRenderbuffer();
      gl.bindRenderbuffer(gl.RENDERBUFFER, rbo);
      gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
      gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rbo);
    }

    const status = gl.checkFramebufferStatus(gl.FRAMEBUFFER);
    if (status !== gl.FRAMEBUFFER_COMPLETE) {
      throw new Error('WebGL2 FBO incomplete: ' + status);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, w, h, rbo };
  };

  // 5-level Dual Kawase HDR bloom pyramid
  const fbos = {
    scene: createFBO(W, H, withDepth),
    bright: createFBO(480, 270, false),
    down1: createFBO(240, 135, false),
    down2: createFBO(120, 68, false),
    down3: createFBO(60, 34, false),
    down4: createFBO(30, 17, false),
    up3: createFBO(60, 34, false),
    up2: createFBO(120, 68, false),
    up1: createFBO(240, 135, false),
    up0: createFBO(480, 270, false),
  };

  // Fullscreen / unit quad [-1..1]
  const quadVAO = gl.createVertexArray();
  gl.bindVertexArray(quadVAO);
  const quadVBO = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadVBO);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  // 3D Crystal Meshes
  const buildCrystalMesh = (sides, apexOffset, shoulderY, shoulderR) => {
    const pos = [], nrm = [], loc = [];
    const pushTri = (a, b, c) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      for (const pt of [a, b, c]) {
        pos.push(pt[0], pt[1], pt[2]);
        nrm.push(nx, ny, nz);
        loc.push(pt[0], pt[1], pt[2]);
      }
    };
    const baseRing = [], midRing = [];
    for (let i = 0; i < sides; i++) {
      const ang = (i / sides) * Math.PI * 2 + (i % 2) * 0.11;
      const rMod = i % 2 === 0 ? 1.0 : 0.86;
      baseRing.push([Math.cos(ang) * rMod, 0.0, Math.sin(ang) * rMod]);
      midRing.push([
        Math.cos(ang + 0.05) * shoulderR * rMod,
        shoulderY + (i % 2 === 0 ? 0.03 : -0.02),
        Math.sin(ang + 0.05) * shoulderR * rMod,
      ]);
    }
    for (let i = 0; i < sides; i++) {
      const j = (i + 1) % sides;
      pushTri(baseRing[i], baseRing[j], midRing[j]);
      pushTri(baseRing[i], midRing[j], midRing[i]);
      pushTri(midRing[i], midRing[j], apexOffset);
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    for (let k = 0; k < 3; k++) {
      const arr = k === 0 ? pos : (k === 1 ? nrm : loc);
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(k);
      gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 0, 0);
    }
    return { vao, count: pos.length / 3 };
  };

  const buildShardMesh = () => {
    const pos = [], nrm = [], loc = [];
    const pushTri = (a, b, c) => {
      const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2];
      const vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
      let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
      const len = Math.hypot(nx, ny, nz) || 1;
      nx /= len; ny /= len; nz /= len;
      for (const pt of [a, b, c]) {
        pos.push(pt[0], pt[1], pt[2]);
        nrm.push(nx, ny, nz);
        loc.push(pt[0] * 0.5, pt[1] * 0.5 + 0.5, pt[2] * 0.5);
      }
    };
    const top = [0.08, 1.25, 0.02];
    const bot = [-0.06, -0.95, -0.04];
    const eq = [[0.55, 0.1, 0.1], [0.0, 0.0, 0.45], [-0.48, -0.08, 0.05], [-0.05, 0.12, -0.42]];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      pushTri(eq[i], eq[j], top);
      pushTri(eq[j], eq[i], bot);
    }
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    for (let k = 0; k < 3; k++) {
      const arr = k === 0 ? pos : (k === 1 ? nrm : loc);
      const b = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(arr), gl.STATIC_DRAW);
      gl.enableVertexAttribArray(k);
      gl.vertexAttribPointer(k, 3, gl.FLOAT, false, 0, 0);
    }
    return { vao, count: pos.length / 3 };
  };

  const crystalMeshes = withDepth ? [
    buildCrystalMesh(6, [0.08, 1.0, 0.04], 0.72, 0.72),
    buildCrystalMesh(5, [-0.12, 1.0, 0.08], 0.66, 0.78),
  ] : [];
  const shardMesh = withDepth ? buildShardMesh() : null;

  // Dynamic Lightning Bolt VAO
  const MAX_BOLT_VERTS = 160;
  const boltVAO = gl.createVertexArray();
  gl.bindVertexArray(boltVAO);
  const boltUVBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, boltUVBuf);
  gl.bufferData(gl.ARRAY_BUFFER, MAX_BOLT_VERTS * 2 * 4, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const boltPosBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, boltPosBuf);
  gl.bufferData(gl.ARRAY_BUFFER, MAX_BOLT_VERTS * 2 * 4, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 0, 0);

  // Instanced Particles VAO
  const MAX_PARTS = 1400;
  const partVAO = gl.createVertexArray();
  gl.bindVertexArray(partVAO);
  gl.bindBuffer(gl.ARRAY_BUFFER, quadVBO);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const partInstData = new Float32Array(MAX_PARTS * 11);
  const partInstBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, partInstBuf);
  gl.bufferData(gl.ARRAY_BUFFER, partInstData.byteLength, gl.DYNAMIC_DRAW);

  const strideBytes = 11 * 4;
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, strideBytes, 0);
  gl.vertexAttribDivisor(1, 1);

  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, strideBytes, 16);
  gl.vertexAttribDivisor(2, 1);

  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 3, gl.FLOAT, false, strideBytes, 32);
  gl.vertexAttribDivisor(3, 1);
  gl.bindVertexArray(null);

  const state = {
    canvas,
    gl,
    hasFloat,
    bloomEnabled: true,
    progs,
    fbos,
    quadVAO,
    crystalMeshes,
    shardMesh,
    boltVAO,
    boltUVBuf,
    boltPosBuf,
    boltUVTmp: new Float32Array(MAX_BOLT_VERTS * 2),
    boltPosTmp: new Float32Array(MAX_BOLT_VERTS * 2),
    partVAO,
    partInstData,
    partInstBuf,
    MAX_PARTS,
    texNoise: null,
    texCircle: null,
    pixColorTex: null,
    pixEmitTex: null,
    cleared: false,
    makeProgram,
    customProgs: Object.create(null),
    customRes: Object.create(null),
  };
  CONTEXT_CACHE.set(canvas, state);
  return state;
}

function uploadStaticTexture(ctxState, key, img, repeat, mipmap) {
  if (!ctxState || !img || ctxState[key]) return;
  const { gl } = ctxState;
  const tex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, tex);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  if (mipmap) {
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  } else {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  }
  const wrap = repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE;
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, wrap);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, wrap);
  ctxState[key] = tex;
}

function bindFBO(gl, fbo) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, fbo ? fbo.fbo : null);
  gl.viewport(0, 0, fbo ? fbo.w : W, fbo ? fbo.h : H);
}

function bindCommonTex(st, prog, slotNoise = 0, slotCircle = -1) {
  const { gl } = st;
  if (slotNoise >= 0 && prog.u.u_noiseTex !== undefined && st.texNoise) {
    gl.activeTexture(gl.TEXTURE0 + slotNoise);
    gl.bindTexture(gl.TEXTURE_2D, st.texNoise);
    gl.uniform1i(prog.u.u_noiseTex, slotNoise);
  }
  if (slotCircle >= 0 && prog.u.u_circleTex !== undefined && st.texCircle) {
    gl.activeTexture(gl.TEXTURE0 + slotCircle);
    gl.bindTexture(gl.TEXTURE_2D, st.texCircle);
    gl.uniform1i(prog.u.u_circleTex, slotCircle);
  }
}

function drawFissures(st, cx, cy, amt, color, time) {
  if (amt <= 0.002) return;
  const { gl, progs, quadVAO } = st;
  const p = progs.fissure;
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(p.prog);
  bindCommonTex(st, p, 0, -1);
  gl.uniform2f(p.u.u_res, W, H);
  gl.uniform1f(p.u.u_fissureAmt, amt);
  gl.uniform2f(p.u.u_fissureCenter, cx, cy);
  gl.uniform3fv(p.u.u_fissureColor, color);
  gl.uniform1f(p.u.u_time, time);
  gl.bindVertexArray(quadVAO);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}

function drawFrostCarpetRaw(st, cx, cy, amt, radius, color, coreCol, time) {
  if (amt <= 0.002) return;
  const { gl, progs, quadVAO } = st;
  const p = progs.frostCarpet;
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(p.prog);
  bindCommonTex(st, p, 0, -1);
  gl.uniform2f(p.u.u_res, W, H);
  gl.uniform1f(p.u.u_amt, amt);
  gl.uniform1f(p.u.u_radius, radius);
  gl.uniform2f(p.u.u_center, cx, cy);
  gl.uniform3fv(p.u.u_color, color);
  gl.uniform3fv(p.u.u_coreCol, coreCol);
  gl.uniform1f(p.u.u_time, time);
  gl.bindVertexArray(quadVAO);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}

function drawMagicCircle(st, sx, sy, zOff, rx, ry, rz, radius, rotOuter, rotInner, reveal, alpha, outerCol, innerCol, nodeCol, pulse = 0, erode = 0) {
  if (alpha <= 0.005 || reveal <= 0.005) return;
  const { gl, progs, quadVAO } = st;
  const p = progs.circle;
  gl.useProgram(p.prog);
  bindCommonTex(st, p, 0, 1);
  const { mvp } = buildModel(sx, sy, zOff, rx, ry, rz, radius, radius, 1);
  gl.uniformMatrix4fv(p.u.u_mvp, false, mvp);
  gl.uniform1f(p.u.u_rotOuter, rotOuter);
  gl.uniform1f(p.u.u_rotInner, rotInner);
  gl.uniform1f(p.u.u_reveal, reveal);
  gl.uniform1f(p.u.u_erode, erode);
  gl.uniform1f(p.u.u_alpha, alpha);
  gl.uniform3fv(p.u.u_outerCol, outerCol);
  gl.uniform3fv(p.u.u_innerCol, innerCol);
  gl.uniform3fv(p.u.u_nodeCol, nodeCol);
  gl.uniform1f(p.u.u_pulse, pulse);
  gl.bindVertexArray(quadVAO);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}

function drawSmoke(st, cx, cy, hw, hh, rot, time, alpha, seed, darkCol, rimCol, riseSpeed = -0.35, erode = 0) {
  if (alpha <= 0.005) return;
  const { gl, progs, quadVAO } = st;
  const p = progs.smoke;
  gl.useProgram(p.prog);
  bindCommonTex(st, p, 0, -1);
  gl.uniform4f(p.u.u_rect, cx, cy, hw, hh);
  gl.uniform1f(p.u.u_rot, rot);
  gl.uniform2f(p.u.u_res, W, H);
  gl.uniform1f(p.u.u_time, time);
  gl.uniform1f(p.u.u_alpha, alpha);
  gl.uniform1f(p.u.u_seed, seed);
  gl.uniform3fv(p.u.u_darkCol, darkCol);
  gl.uniform3fv(p.u.u_rimCol, rimCol);
  gl.uniform1f(p.u.u_riseSpeed, riseSpeed);
  gl.uniform1f(p.u.u_erode, erode);
  gl.bindVertexArray(quadVAO);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}

function drawFireColumn(st, cx, cy, hw, hh, rot, time, alpha, seed, erode, hotCol, midCol, deepCol) {
  if (alpha <= 0.005) return;
  const { gl, progs, quadVAO } = st;
  const p = progs.fire;
  gl.useProgram(p.prog);
  bindCommonTex(st, p, 0, -1);
  gl.uniform4f(p.u.u_rect, cx, cy, hw, hh);
  gl.uniform1f(p.u.u_rot, rot);
  gl.uniform2f(p.u.u_res, W, H);
  gl.uniform1f(p.u.u_time, time);
  gl.uniform1f(p.u.u_alpha, alpha);
  gl.uniform1f(p.u.u_seed, seed);
  gl.uniform1f(p.u.u_erode, erode);
  gl.uniform3fv(p.u.u_hotCol, hotCol);
  gl.uniform3fv(p.u.u_midCol, midCol);
  gl.uniform3fv(p.u.u_deepCol, deepCol);
  gl.bindVertexArray(quadVAO);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}

function drawVolFirePlumeRaw(st, cx, cy, hw, hh, rot, time, alpha, seed, erode, bend, whip, flicker, hotCol, midCol, deepCol) {
  if (alpha <= 0.005) return;
  const { gl, progs, quadVAO } = st;
  const p = progs.volFirePlume;
  gl.useProgram(p.prog);
  bindCommonTex(st, p, 0, -1);
  gl.uniform4f(p.u.u_rect, cx, cy, hw, hh);
  gl.uniform1f(p.u.u_rot, rot);
  gl.uniform2f(p.u.u_res, W, H);
  gl.uniform1f(p.u.u_time, time);
  gl.uniform1f(p.u.u_alpha, alpha);
  gl.uniform1f(p.u.u_seed, seed);
  gl.uniform1f(p.u.u_erode, erode);
  gl.uniform1f(p.u.u_bend, bend);
  gl.uniform1f(p.u.u_whip, whip);
  gl.uniform1f(p.u.u_flicker, flicker);
  gl.uniform3fv(p.u.u_hotCol, hotCol);
  gl.uniform3fv(p.u.u_midCol, midCol);
  gl.uniform3fv(p.u.u_deepCol, deepCol);
  gl.bindVertexArray(quadVAO);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}

function drawStarburst(st, cx, cy, hw, hh, rot, alpha, anamorphic, coreCol, rayCol) {
  if (alpha <= 0.005) return;
  const { gl, progs, quadVAO } = st;
  const p = progs.starburst;
  gl.useProgram(p.prog);
  gl.uniform4f(p.u.u_rect, cx, cy, hw, hh);
  gl.uniform1f(p.u.u_rot, rot);
  gl.uniform2f(p.u.u_res, W, H);
  gl.uniform1f(p.u.u_alpha, alpha);
  gl.uniform1f(p.u.u_anamorphic, anamorphic);
  gl.uniform3fv(p.u.u_coreCol, coreCol);
  gl.uniform3fv(p.u.u_rayCol, rayCol);
  gl.bindVertexArray(quadVAO);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}

function drawShockRing(st, cx, cy, hw, hh, ringPos, ringWidth, alpha, coreCol, edgeCol) {
  if (alpha <= 0.005) return;
  const { gl, progs, quadVAO } = st;
  const p = progs.shockRing;
  gl.useProgram(p.prog);
  gl.uniform4f(p.u.u_rect, cx, cy, hw, hh);
  gl.uniform1f(p.u.u_rot, 0);
  gl.uniform2f(p.u.u_res, W, H);
  gl.uniform1f(p.u.u_ringPos, ringPos);
  gl.uniform1f(p.u.u_ringWidth, ringWidth);
  gl.uniform1f(p.u.u_alpha, alpha);
  gl.uniform3fv(p.u.u_coreCol, coreCol);
  gl.uniform3fv(p.u.u_edgeCol, edgeCol);
  gl.bindVertexArray(quadVAO);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}

function drawLightningBolt(st, x0, y0, x1, y1, widthPx, jagAmp, segs, seed, time, alpha, coreCol, coronaCol) {
  if (alpha <= 0.005) return;
  const { gl, progs, boltVAO, boltUVBuf, boltPosBuf, boltUVTmp, boltPosTmp } = st;
  const rng = mulberry32(seed);
  const dx = x1 - x0, dy = y1 - y0;
  const len = Math.hypot(dx, dy) || 1;
  const nx = -dy / len, ny = dx / len;
  const pts = [];
  const flicker = Math.floor(time * 42);
  for (let i = 0; i <= segs; i++) {
    const u = i / segs;
    const env = Math.sin(u * Math.PI);
    const disp = (rng() - 0.5) * 2.0 * jagAmp * env + Math.sin(u * 19 + flicker * 2.3 + seed) * jagAmp * 0.35 * env;
    pts.push([lerp(x0, x1, u) + nx * disp, lerp(y0, y1, u) + ny * disp, u]);
  }

  let vi = 0;
  for (let i = 0; i < segs; i++) {
    const [ax, ay, au] = pts[i];
    const [bx, by, bu] = pts[i + 1];
    const sdx = bx - ax, sdy = by - ay;
    const sl = Math.hypot(sdx, sdy) || 1;
    const snx = -sdy / sl, sny = sdx / sl;
    const wa = widthPx * (0.65 + 0.55 * (1 - au * 0.35));
    const wb = widthPx * (0.65 + 0.55 * (1 - bu * 0.35));

    const pushV = (px, py, u, v) => {
      boltUVTmp[vi * 2] = u;
      boltUVTmp[vi * 2 + 1] = v;
      boltPosTmp[vi * 2] = px;
      boltPosTmp[vi * 2 + 1] = py;
      vi++;
    };
    pushV(ax - snx * wa, ay - sny * wa, au, -1);
    pushV(ax + snx * wa, ay + sny * wa, au, 1);
    pushV(bx + snx * wb, by + sny * wb, bu, 1);
    pushV(ax - snx * wa, ay - sny * wa, au, -1);
    pushV(bx + snx * wb, by + sny * wb, bu, 1);
    pushV(bx - snx * wb, by - sny * wb, bu, -1);
  }

  const p = progs.bolt;
  gl.useProgram(p.prog);
  bindCommonTex(st, p, 0, -1);
  gl.uniform2f(p.u.u_res, W, H);
  gl.uniform1f(p.u.u_time, time);
  gl.uniform1f(p.u.u_alpha, alpha);
  gl.uniform3fv(p.u.u_coreCol, coreCol);
  gl.uniform3fv(p.u.u_coronaCol, coronaCol);
  gl.uniform1f(p.u.u_seed, seed * 0.13);

  gl.bindVertexArray(boltVAO);
  gl.bindBuffer(gl.ARRAY_BUFFER, boltUVBuf);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, boltUVTmp.subarray(0, vi * 2));
  gl.bindBuffer(gl.ARRAY_BUFFER, boltPosBuf);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, boltPosTmp.subarray(0, vi * 2));
  gl.drawArrays(gl.TRIANGLES, 0, vi);
}

function renderParticles(st, layout, t) {
  const { gl, progs, partVAO, partInstBuf, partInstData, MAX_PARTS } = st;
  const list = TRINITY_DATA.particles;
  let n = 0;
  for (let i = 0; i < list.length && n < MAX_PARTS; i++) {
    const pt = list[i];
    const dt = t - pt.t0;
    if (dt < 0 || dt >= pt.life) continue;
    const anchor = pt.cluster < 0 ? { x: layout.cx, y: layout.cy } : layout.pts[pt.cluster];
    const u = dt / pt.life;
    const k = pt.drag > 0.01 ? (1 - Math.exp(-pt.drag * dt)) / pt.drag : dt;
    const x = anchor.x + pt.dx0 + pt.vx * k + 0.5 * pt.ax * dt * dt + Math.sin(dt * 9 + pt.seed) * pt.swirl * u;
    const y = anchor.y + pt.dy0 + pt.vy * k + 0.5 * pt.ay * dt * dt + Math.cos(dt * 7 + pt.seed) * pt.swirl * 0.4 * u;
    const vxNow = pt.vx * Math.exp(-pt.drag * dt) + pt.ax * dt;
    const vyNow = pt.vy * Math.exp(-pt.drag * dt) + pt.ay * dt;
    const rot = pt.kind === 0 ? Math.atan2(vyNow, vxNow) : (pt.rot0 + pt.vrot * dt);
    const alpha = smoothstep(0, 0.08, u) * (1 - smoothstep(0.45, 1.0, u));
    const sz = pt.size * (pt.kind === 1 ? (0.85 + 0.25 * Math.sin(dt * 8 + pt.seed)) : (1 - u * 0.35));

    const base = n * 11;
    partInstData[base + 0] = x;
    partInstData[base + 1] = y;
    partInstData[base + 2] = sz;
    partInstData[base + 3] = rot;
    partInstData[base + 4] = pt.stretch;
    partInstData[base + 5] = pt.kind;
    partInstData[base + 6] = pt.seed;
    partInstData[base + 7] = alpha;
    partInstData[base + 8] = pt.col[0];
    partInstData[base + 9] = pt.col[1];
    partInstData[base + 10] = pt.col[2];
    n++;
  }
  if (n === 0) return;

  const p = progs.particle;
  gl.useProgram(p.prog);
  gl.uniform2f(p.u.u_res, W, H);
  gl.bindVertexArray(partVAO);
  gl.bindBuffer(gl.ARRAY_BUFFER, partInstBuf);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, partInstData.subarray(0, n * 11));
  gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
}

function runBloomAndComposite(st, bloomWideStrength, bloomTightStrength, brightThresh = 0.82, brightKnee = 0.42) {
  const { gl, progs, fbos, quadVAO } = st;
  const bloomOn = st.bloomEnabled !== false;
  // On mobile WebViews without EXT_color_buffer_float (RGBA8 fallback), scene RGB clamps to 1.0:
  // adapt threshold & bloom gain automatically so phones get the exact same lush glow halo as desktop!
  const effThresh = st.hasFloat ? brightThresh : Math.min(brightThresh, 0.42);
  const effKnee = st.hasFloat ? brightKnee : Math.max(brightKnee, 0.36);
  const effWide = bloomOn ? (st.hasFloat ? bloomWideStrength : bloomWideStrength * 2.15) : 0.0;
  const effTight = bloomOn ? (st.hasFloat ? bloomTightStrength : bloomTightStrength * 1.80) : 0.0;

  gl.disable(gl.BLEND);
  gl.disable(gl.DEPTH_TEST);
  gl.bindVertexArray(quadVAO);

  // Bright pass (slightly lower threshold + wide soft knee preserves dark smoke & shadowed ice facets while blooming luminous VFX)
  bindFBO(gl, fbos.bright);
  {
    const p = progs.bright;
    gl.useProgram(p.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, fbos.scene.tex);
    gl.uniform1i(p.u.u_sceneTex, 0);
    gl.uniform1f(p.u.u_thresh, effThresh);
    gl.uniform1f(p.u.u_knee, effKnee);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  // 4-step Dual Kawase Downsample pyramid (480x270 -> 30x17)
  const downs = [
    [fbos.bright, fbos.down1],
    [fbos.down1, fbos.down2],
    [fbos.down2, fbos.down3],
    [fbos.down3, fbos.down4],
  ];
  {
    const p = progs.kawaseDown;
    gl.useProgram(p.prog);
    for (const [src, dst] of downs) {
      bindFBO(gl, dst);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.uniform1i(p.u.u_tex, 0);
      gl.uniform2f(p.u.u_halfPixel, 0.5 / src.w, 0.5 / src.h);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }

  // 4-step Dual Kawase Upsample pyramid with wider atmospheric spread
  const ups = [
    [fbos.down4, fbos.up3, 0.95],
    [fbos.up3, fbos.up2, 0.95],
    [fbos.up2, fbos.up1, 0.95],
    [fbos.up1, fbos.up0, 1.05],
  ];
  {
    const p = progs.kawaseUp;
    gl.useProgram(p.prog);
    for (const [src, dst, spread] of ups) {
      bindFBO(gl, dst);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, src.tex);
      gl.uniform1i(p.u.u_tex, 0);
      gl.uniform2f(p.u.u_halfPixel, spread / dst.w, spread / dst.h);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }

  // Final Composite to transparent premultiplied WebGL2 canvas
  bindFBO(gl, null);
  {
    const p = progs.compositeAlpha;
    gl.useProgram(p.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, fbos.scene.tex);
    gl.uniform1i(p.u.u_sceneTex, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, fbos.up0.tex);
    gl.uniform1i(p.u.u_bloomWideTex, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, fbos.down1.tex);
    gl.uniform1i(p.u.u_bloomTightTex, 2);
    gl.uniform1f(p.u.u_bloomWide, effWide);
    gl.uniform1f(p.u.u_bloomTight, effTight);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }
}

function renderGrandTrinityBack(st, layout, t) {
  const { gl, fbos } = st;
  bindFBO(gl, fbos.scene);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);

  gl.enable(gl.BLEND);

  // 0. Ground Voronoi Magma / Plasma Fissures on floor plane
  const act1 = smoothstep(0.80, 1.02, t) * (1 - smoothstep(1.62, 1.95, t));
  const act3 = smoothstep(3.15, 3.22, t) * (1 - smoothstep(3.45, 4.20, t));
  const fissureAmt = Math.max(act1 * 0.95, act3 * 0.78);
  if (fissureAmt > 0.002) {
    const fissureCol = act3 > act1 ? [1.75, 0.80, 3.35] : [2.95, 0.88, 0.18];
    drawFissures(st, layout.groundX, layout.groundY, fissureAmt, fissureCol, t);
  }

  // 1. Colossal 3D Tilted Gothic Sky Seal & Ground Ring (0.00-3.90s)
  gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
  if (t < 3.90) {
    const rev = smoothstep(0.02, 0.62, t);
    const introBoost = 1.0 - smoothstep(0.75, 0.95, t) * 0.30;
    const a = smoothstep(0.0, 0.20, t) * (1 - smoothstep(3.35, 3.88, t)) * introBoost;
    let outerCol = [1.95, 1.32, 0.45], innerCol = [1.22, 0.60, 2.40], nodeCol = [2.55, 2.10, 1.48], pulse = 0.24;
    let spinMult = 1.0;
    if (t >= 0.82 && t < 1.88) {
      const u = smoothstep(0.82, 1.05, t);
      outerCol = [lerp(1.95, 2.25, u), lerp(1.32, 0.62, u), lerp(0.45, 0.14, u)];
      innerCol = [lerp(1.22, 1.92, u), lerp(0.60, 0.32, u), lerp(2.40, 0.12, u)];
      pulse = 0.44;
    } else if (t >= 1.88 && t < 2.95) {
      const u = smoothstep(1.88, 2.04, t);
      outerCol = [lerp(2.25, 0.40, u), lerp(0.62, 1.52, u), lerp(0.14, 2.55, u)];
      innerCol = [lerp(1.92, 0.70, u), lerp(0.32, 1.95, u), lerp(0.12, 2.85, u)];
      nodeCol = [2.0, 2.75, 3.35];
      pulse = 0.54;
    } else if (t >= 2.95) {
      const u = smoothstep(2.95, 3.22, t);
      outerCol = [1.45 + u * 0.60, 0.70 + u * 0.58, 2.90];
      innerCol = [1.02 + u * 1.00, 1.72 + u * 0.90, 3.15];
      nodeCol = [2.85, 2.65, 3.55];
      pulse = t < 3.45 ? 0.90 : 0.44;
      spinMult = 2.1;
    }

    drawMagicCircle(
      st, layout.groundX, layout.groundY, -20,
      1.18, 0.0, 0.0, 210,
      t * 0.5, -t * 0.8, rev, a * 0.42,
      outerCol, innerCol, nodeCol, pulse * 0.45,
    );
    drawMagicCircle(
      st, layout.skyX, layout.skyY, -20,
      1.08, -0.14, 0.08, 248,
      t * 0.65 * spinMult, -t * 1.10 * spinMult, rev, a * 0.96,
      outerCol, innerCol, nodeCol, pulse,
    );
  }

  // 2. Descending Volumetric Light Shafts from Sky Seal (0.22-0.92s)
  if (t >= 0.22 && t < 0.92) {
    const a = smoothstep(0.22, 0.50, t) * (1 - smoothstep(0.72, 0.92, t));
    for (const pt of layout.pts) {
      drawStarburst(st, pt.x, (layout.skyY + pt.y) * 0.52, 38, 165, 0, a * 0.42, 0.5, [1.65, 1.20, 2.35], [1.20, 0.76, 0.38]);
    }
  }

  // 3. Back-layer Dark Volcanic Smoke & Storm Clouds behind targets
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  if (t >= 0.82 && t < 2.02) {
    const dt = t - 0.82;
    const a = smoothstep(0, 0.16, dt) * (1 - smoothstep(0.80, 1.18, dt));
    layout.pts.forEach((pt, ei) => {
      drawSmoke(st, pt.x, pt.y - 96, 134, 148, (ei - 1) * 0.15, t, a * 0.88, 4.1 + ei * 1.7, [0.045, 0.022, 0.018], [1.08, 0.36, 0.10], -0.62, Math.max(0, dt - 0.65) * 0.8);
    });
  }
  if (t >= 2.95 && t < 3.95) {
    const dt = t - 2.95;
    const a = smoothstep(0, 0.18, dt) * (1 - smoothstep(0.55, 0.98, dt));
    drawSmoke(st, layout.skyX, layout.skyY + 112, 296, 138, 0.05, t, a * 0.82, 9.2, [0.035, 0.025, 0.075], [0.68, 0.40, 1.22], -0.25, Math.max(0, dt - 0.55));
  }

  runBloomAndComposite(st, 0.72, 0.22);
  st.cleared = false;
}

function renderGrandTrinityFront(st, layout, t) {
  const { gl, fbos, progs, crystalMeshes, shardMesh } = st;
  bindFBO(gl, fbos.scene);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);

  gl.enable(gl.BLEND);

  // 1. Dark Contrast Smoke & Rolling Frost Mist (Premultiplied Alpha)
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  if (t >= 0.84 && t < 1.96) {
    const dt = t - 0.84;
    const a = smoothstep(0, 0.18, dt) * (1 - smoothstep(0.75, 1.12, dt));
    drawSmoke(st, layout.groundX - 2, layout.groundY - 14, 255, 96, 0.05, t, a * 0.68, 5.8, [0.045, 0.018, 0.014], [1.18, 0.40, 0.12], -0.45, Math.max(0, dt - 0.65));
  }
  if (t >= 1.86 && t < 3.00) {
    const dt = t - 1.86;
    const a = smoothstep(0, 0.22, dt) * (1 - smoothstep(0.72, 1.12, dt));
    drawSmoke(st, layout.groundX - 54, layout.groundY, 224, 74, -0.06, t, a * 0.76, 2.1, [0.07, 0.17, 0.33], [0.58, 1.22, 1.62], 0.15, Math.max(0, dt - 0.75));
    drawSmoke(st, layout.groundX + 51, layout.groundY + 22, 214, 68, 0.08, t, a * 0.72, 6.4, [0.07, 0.17, 0.33], [0.68, 1.28, 1.72], -0.18, Math.max(0, dt - 0.75));
  }

  // 2. Act 1 — Roaring Domain-Warped Volumetric Fire Columns (HDR Additive, 0.84-1.96s)
  gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
  if (t >= 0.84 && t < 1.96) {
    const dt = t - 0.84;
    const rise = smoothstep(0.0, 0.24, dt);
    const erode = smoothstep(0.62, 1.10, dt);
    const a = smoothstep(0, 0.12, dt) * (1 - smoothstep(0.82, 1.12, dt));
    layout.pts.forEach((pt, ei) => {
      const hh = lerp(55, ei === 1 ? 188 : 150, rise);
      const hw = ei === 1 ? 78 : 64;
      drawFireColumn(st, pt.x, pt.y - hh * 0.78, hw, hh, (ei - 1) * 0.08, t, a * 0.96, 0.7 + ei * 1.9, erode, [2.95, 1.90, 0.48], [2.28, 0.60, 0.09], [1.32, 0.14, 0.03]);
    });
    // Fire detonation impact starburst flash @ 1.05s
    const fdt = t - 1.05;
    if (fdt >= 0 && fdt < 0.26) {
      const fu = fdt / 0.26;
      const fa = smoothstep(0, 0.08, fu) * (1 - smoothstep(0.18, 1.0, fu));
      drawStarburst(st, layout.cx, layout.cy - 44, 185, 92, 0.06, fa * 0.72, 2.6, [3.2, 2.3, 1.1], [2.4, 0.75, 0.16]);
    }
  }

  // 3. Act 2 — 14 Sculpted 3D Multi-Faceted Ice Crystal Glacier Spires (1.90-2.26s)
  if (t >= 1.90 && t < 2.26 && crystalMeshes.length) {
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const p = progs.ice;
    gl.useProgram(p.prog);
    bindCommonTex(st, p, 0, -1);
    gl.uniform3f(p.u.u_camPos, W * 0.5, H * 0.5, CAM_DIST);

    const resolved = GLACIER_SPIRE_DEFS.map((sp, idx) => {
      const anchor = layout.pts[sp.cl];
      return { ...sp, idx, cx: anchor.x + sp.dx, cy: anchor.y + sp.dy };
    }).sort((a, b) => (a.cy + a.z) - (b.cy + b.z));

    const flashPre = smoothstep(2.14, 2.25, t);
    for (let i = 0; i < resolved.length; i++) {
      const sp = resolved[i];
      const localT = t - (1.90 + sp.delay);
      if (localT <= 0) continue;
      const thrust = smoothstep(0.0, 0.13, localT);
      const curH = sp.h * (0.20 + 0.80 * thrust);
      const curR = sp.r * (0.60 + 0.40 * thrust);
      const { model, normalMat, mvp } = buildModel(sp.cx, sp.cy, sp.z, sp.tiltX, sp.rotY, sp.tiltZ, curR, curH, curR);
      gl.uniformMatrix4fv(p.u.u_mvp, false, mvp);
      gl.uniformMatrix4fv(p.u.u_model, false, model);
      gl.uniformMatrix3fv(p.u.u_normalMat, false, normalMat);
      gl.uniform1f(p.u.u_alpha, smoothstep(0, 0.06, localT));
      gl.uniform1f(p.u.u_flash, flashPre * 0.88);
      gl.uniform1f(p.u.u_seed, sp.idx * 0.37);

      const m = crystalMeshes[sp.mesh];
      gl.bindVertexArray(m.vao);
      gl.drawArrays(gl.TRIANGLES, 0, m.count);
    }

    gl.depthMask(false);
    gl.disable(gl.DEPTH_TEST);
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
  }

  // 3b. 96 Tumbling 3D Crystal Shatter Shards + Diamond Frost Starburst + Shockwave Ring (2.25-3.05s)
  if (t >= 2.25 && t < 3.05 && shardMesh) {
    const dt = t - 2.25;
    gl.enable(gl.DEPTH_TEST);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);

    const p = progs.ice;
    gl.useProgram(p.prog);
    bindCommonTex(st, p, 0, -1);
    gl.uniform3f(p.u.u_camPos, W * 0.5, H * 0.5, CAM_DIST);
    gl.bindVertexArray(shardMesh.vao);

    for (let i = 0; i < TRINITY_DATA.shards.length; i++) {
      const sh = TRINITY_DATA.shards[i];
      if (dt >= sh.life) continue;
      const anchor = layout.pts[sh.cl];
      const u = dt / sh.life;
      const x = anchor.x + sh.dx0 + sh.vx * dt;
      const y = anchor.y + sh.dy0 + sh.vy * dt + 0.5 * 620 * dt * dt;
      const z = sh.z0 + sh.vz * dt;
      const sc = sh.scale * (1 - smoothstep(0.65, 1.0, u));
      const { model, normalMat, mvp } = buildModel(
        x, y, z,
        sh.rx0 + sh.vrx * dt, sh.ry0 + sh.vry * dt, sh.rz0 + sh.vrz * dt,
        sc, sc, sc,
      );
      gl.uniformMatrix4fv(p.u.u_mvp, false, mvp);
      gl.uniformMatrix4fv(p.u.u_model, false, model);
      gl.uniformMatrix3fv(p.u.u_normalMat, false, normalMat);
      gl.uniform1f(p.u.u_alpha, (1 - smoothstep(0.55, 1.0, u)) * 0.95);
      gl.uniform1f(p.u.u_flash, (1 - smoothstep(0, 0.16, dt)) * 0.85);
      gl.uniform1f(p.u.u_seed, sh.seed);
      gl.drawArrays(gl.TRIANGLES, 0, shardMesh.count);
    }

    gl.depthMask(false);
    gl.disable(gl.DEPTH_TEST);
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);

    if (dt < 0.34) {
      const fu = dt / 0.34;
      const fa = smoothstep(0, 0.08, fu) * (1 - smoothstep(0.16, 1.0, fu));
      layout.pts.forEach((pt, ei) => {
        drawStarburst(st, pt.x, pt.y - 56, 165, 124, 0.3 * ei, fa * 0.82, 1.9, [2.3, 3.1, 3.9], [0.40, 1.48, 2.8]);
      });
      drawShockRing(st, layout.cx, layout.cy - 44, 240, 145, 0.16 + fu * 0.78, 0.12, (1 - fu) * 0.82, [2.4, 3.2, 3.9], [0.35, 1.55, 2.85]);
    }
  }

  // 4. Act 3 — 5 Colossal Branching Volumetric Plasma Lightning Columns + Micro-Arcs + Impact Punch (3.14-3.70s)
  if (t >= 3.14 && t < 3.70) {
    const dt = t - 3.14;
    const a = smoothstep(0.0, 0.05, dt) * (1 - smoothstep(0.18, 0.56, dt));
    const [p0, p1, p2] = layout.pts;
    const bolts = [
      { x0: layout.skyX - 80, y0: layout.skyY - 2, x1: p0.x, y1: p0.y - 6, w: 19, jag: 24, seed: 301 },
      { x0: layout.skyX - 21, y0: layout.skyY + 4, x1: p1.x - 12, y1: p1.y - 4, w: 23, jag: 28, seed: 302 },
      { x0: layout.skyX + 22, y0: layout.skyY + 2, x1: p1.x + 10, y1: p1.y + 2, w: 25, jag: 28, seed: 303 },
      { x0: layout.skyX + 70, y0: layout.skyY, x1: p2.x, y1: p2.y - 4, w: 19, jag: 24, seed: 304 },
      { x0: layout.skyX, y0: layout.skyY - 8, x1: layout.groundX, y1: layout.groundY + 12, w: 17, jag: 34, seed: 305 },
    ];
    for (const b of bolts) {
      drawLightningBolt(st, b.x0, b.y0, b.x1, b.y1, b.w, b.jag, 24, b.seed, t, a * 1.12, [3.1, 3.3, 4.1], [0.92, 0.36, 2.6]);
      const midX = lerp(b.x0, b.x1, 0.44), midY = lerp(b.y0, b.y1, 0.44);
      drawLightningBolt(st, midX, midY, b.x1 + (b.seed % 2 === 0 ? -56 : 56), b.y1 - 18, b.w * 0.52, b.jag * 0.85, 12, b.seed + 50, t, a * 0.90, [2.7, 3.0, 3.7], [0.80, 0.48, 2.4]);
      drawLightningBolt(st, lerp(b.x0, b.x1, 0.68), lerp(b.y0, b.y1, 0.68), b.x1 + (b.seed % 2 === 0 ? 48 : -48), b.y1 - 8, b.w * 0.46, b.jag * 0.75, 10, b.seed + 80, t, a * 0.82, [2.6, 2.9, 3.6], [0.70, 1.02, 2.6]);
    }

    drawLightningBolt(st, p0.x, p0.y - 12, p1.x, p1.y - 14, 11, 14, 12, 411, t, a * 0.96, [2.9, 3.1, 3.8], [0.90, 0.38, 2.4]);
    drawLightningBolt(st, p1.x, p1.y - 14, p2.x, p2.y - 10, 11, 14, 12, 412, t, a * 0.96, [2.9, 3.1, 3.8], [0.90, 0.38, 2.4]);
    if (dt >= 0.04) {
      const fu = (dt - 0.04) / 0.48;
      const fa = smoothstep(0, 0.08, fu) * (1 - smoothstep(0.16, 1.0, fu));
      layout.pts.forEach((pt, ei) => {
        drawStarburst(st, pt.x, pt.y - 16, 118, 60, 0.1 * ei, fa * 0.48, 2.5, [2.7, 2.6, 3.5], [1.0, 0.40, 2.3]);
      });
      drawShockRing(st, layout.cx, layout.cy - 28, 320, 170, 0.14 + fu * 0.84, 0.08, (1 - fu) * 0.52, [2.6, 2.8, 3.7], [0.85, 0.38, 2.4]);
    }
  }

  // 5. GPU Particle Systems (450+ embers, frost glints, electric sparks)
  renderParticles(st, layout, t);

  runBloomAndComposite(st, 0.74, 0.22);
  st.cleared = false;
}

// ============================================================================
// ALDEN CROSS-BLADE RECKONING (480x270 Luminous PixelFX + HDR Glow Hybrid)
// Zero dark outlines on fire/slashes + smooth organic ember dissolution!
// ============================================================================
const pixColor32 = new Uint32Array(PIX_W * PIX_H);
const pixEmit32  = new Uint32Array(PIX_W * PIX_H);
const pixColorU8 = new Uint8Array(pixColor32.buffer);
const pixEmitU8  = new Uint8Array(pixEmit32.buffer);
const pixPrio    = new Uint8Array(PIX_W * PIX_H);

const packRGBA = (r, g, b, a = 255) => ((a & 255) << 24) | ((b & 255) << 16) | ((g & 255) << 8) | (r & 255);

// Pure luminous fire ramp: #fffade -> #ffca44 -> #ff5e14 -> #b2180e -> transparent (ZERO black outlines!)
const COL_CRIM   = packRGBA(178, 24, 14, 255);    // #b2180e deep blood crimson
const COL_EMBER  = packRGBA(255, 94, 20, 255);    // #ff5e14 bright fiery orange
const COL_GOLD   = packRGBA(255, 202, 68, 255);   // #ffca44 molten gold
const COL_HOT    = packRGBA(255, 250, 222, 255);  // #fffade blinding white-hot core

const EMIT_CRIM  = packRGBA(64, 0, 0, 255);
const EMIT_EMBER = packRGBA(98, 0, 0, 255);
const EMIT_GOLD  = packRGBA(146, 0, 0, 255);
const EMIT_HOT   = packRGBA(218, 0, 0, 255);

const PALETTE_BY_TIER = [0, COL_CRIM, COL_EMBER, COL_GOLD, COL_HOT];
const EMIT_BY_TIER    = [0, EMIT_CRIM, EMIT_EMBER, EMIT_GOLD, EMIT_HOT];

function pxHash(x, y, seed) {
  let h = Math.imul((x | 0) ^ ((seed * 131) | 0), 374761393) + Math.imul((y | 0) ^ ((seed * 977) | 0), 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function setPxTier(x, y, tier) {
  const ix = x | 0;
  const iy = y | 0;
  if (ix < 0 || ix >= PIX_W || iy < 0 || iy >= PIX_H) return;
  const t = tier < 1 ? 0 : tier > 4 ? 4 : tier | 0;
  if (t === 0) return;
  const idx = iy * PIX_W + ix;
  if (t >= pixPrio[idx]) {
    pixPrio[idx] = t;
    pixColor32[idx] = PALETTE_BY_TIER[t];
    pixEmit32[idx] = EMIT_BY_TIER[t];
  }
}

function drawPixLine(x0, y0, x1, y1, tier) {
  let ix0 = Math.round(x0);
  let iy0 = Math.round(y0);
  const ix1 = Math.round(x1);
  const iy1 = Math.round(y1);
  const dx = Math.abs(ix1 - ix0);
  const sx = ix0 < ix1 ? 1 : -1;
  const dy = -Math.abs(iy1 - iy0);
  const sy = iy0 < iy1 ? 1 : -1;
  let err = dx + dy;
  while (true) {
    setPxTier(ix0, iy0, tier);
    if (ix0 === ix1 && iy0 === iy1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; ix0 += sx; }
    if (e2 <= dx) { err += dx; iy0 += sy; }
  }
}

function drawPixelCrescentSlash(t, cfg) {
  const dt = t - cfg.t0;
  if (dt < 0 || dt > cfg.dur) return;
  const u = dt / cfg.dur;
  const head = smoothstep(0.0, 0.25, u);
  const tail = smoothstep(0.20, 0.98, u);
  const vis = head - tail;
  if (vis <= 0.008) return;

  const decayU = smoothstep(0.26, 0.98, u);
  const fadeScale = 1 - Math.pow(decayU, 1.35);
  if (fadeScale <= 0.01) return;

  const ct = Math.cos(cfg.tilt);
  const st = Math.sin(cfg.tilt);
  const STEPS = 420;

  for (let i = 0; i <= STEPS; i++) {
    const s = lerp(tail, head, i / STEPS);
    const fracVis = i / STEPS; // 0 = trailing tail, 1 = leading blade tip
    const ang = cfg.ang0 + cfg.dir * s * cfg.span;
    const ca = Math.cos(ang);
    const sa = Math.sin(ang);

    const lx = ca * cfg.rx;
    const ly = sa * cfg.ry;
    const px = cfg.cx + lx * ct - ly * st;
    const py = cfg.cy + lx * st + ly * ct;

    const txL = -sa * cfg.rx * cfg.dir;
    const tyL = ca * cfg.ry * cfg.dir;
    const tpx = txL * ct - tyL * st;
    const tpy = txL * st + tyL * ct;
    const tLen = Math.hypot(tpx, tpy) || 1;
    const tangX = tpx / tLen;
    const tangY = tpy / tLen;

    const inx = -ca / Math.max(1, cfg.rx);
    const iny = -sa / Math.max(1, cfg.ry);
    const rnx = inx * ct - iny * st;
    const rny = inx * st + iny * ct;
    const nLen = Math.hypot(rnx, rny) || 1;
    const nx = rnx / nLen;
    const ny = rny / nLen;

    const headTaper = Math.pow(1 - Math.pow(Math.max(0, fracVis - 0.80) / 0.20, 1.8), 0.7);
    const tailTaper = Math.pow(fracVis, 0.72 + decayU * 0.45);
    const jag = Math.sin(s * 34 + cfg.seed * 5.7 + t * 20) * 1.15 + Math.cos(s * 66 - cfg.seed * 9.1) * 0.75;
    const thick = (cfg.maxThick * tailTaper * headTaper * fadeScale) + jag * 0.45 * fadeScale;
    if (thick < 0.22) continue;

    const tailBreak = decayU * (0.32 + 0.68 * (1 - fracVis));
    const coolShift = decayU * 1.7 + (1 - fracVis) * decayU * 1.3;

    for (let d = 0; d <= thick; d += 0.45) {
      const qx = Math.round(px + nx * d);
      const qy = Math.round(py + ny * d);
      const f = d / Math.max(0.5, thick);

      // Progressive pixel ember breakup during decay tail (zero abrupt pop-out!)
      const erodeProb = tailBreak + f * decayU * 0.44;
      if (erodeProb > 0.04) {
        const h = pxHash(qx, qy, cfg.seed * 17 + ((u * 8) | 0) * 0.25);
        if (h < erodeProb * 0.94) continue;
      }

      let tier = 1;
      if (d <= 1.15 && fracVis > 0.35 && decayU < 0.65) tier = 4; // #fffade white-hot cutting edge
      else if (f < 0.36 && fracVis > 0.20) tier = 3;                // #ffca44 molten gold
      else if (f < 0.70) tier = 2;                                  // #ff5e14 fiery orange
      else tier = 1;                                                // #b2180e deep glowing crimson

      tier = Math.max(1, Math.round(tier - coolShift));
      setPxTier(qx, qy, tier);
    }

    // Organic curling flame tongues (pure luminous fire, zero black outline!)
    const lickTrig = Math.sin(s * 29.0 + cfg.seed * 7.1) * Math.cos(s * 47.0 - cfg.seed * 3.3);
    if (lickTrig > 0.64 && fracVis > 0.14 && fracVis < 0.88 && decayU < 0.85) {
      const flLen = Math.round((4 + (lickTrig - 0.64) * 20) * fadeScale);
      const curlDir = Math.sin(t * 24 + s * 19) * 0.6;
      for (let k = 0; k < flLen; k += 0.5) {
        const kf = k / Math.max(1, flLen);
        const fx = px + nx * (thick * 0.85 + k * 0.72) - tangX * (k * 0.78) + curlDir * kf;
        const fy = py + ny * (thick * 0.85 + k * 0.72) - tangY * (k * 0.78) - k * 0.42;
        const ftier = Math.max(1, (kf < 0.35 ? 2 : 1) - (decayU > 0.5 ? 1 : 0));
        const rad = kf < 0.40 && decayU < 0.55 ? 1 : 0;
        for (let oy = -rad; oy <= rad; oy++) {
          for (let ox = -rad; ox <= rad; ox++) {
            if (Math.abs(ox) + Math.abs(oy) <= rad) {
              const qx = Math.round(fx) + ox;
              const qy = Math.round(fy) + oy;
              if (decayU > 0.25 && pxHash(qx, qy, cfg.seed * 31) < decayU * 0.75) continue;
              setPxTier(qx, qy, ftier);
            }
          }
        }
      }
    }

    // Evaporating cooling ember sparks trailing behind the receding tail & wake
    if (i % 14 === 0 && fracVis > 0.05 && fracVis < 0.92) {
      const spHash = Math.sin(s * 143.7 + cfg.seed * 31.1);
      const isTailEmber = decayU > 0.12 && fracVis < 0.42;
      if (isTailEmber || (i % 28 === 0 && spHash > -0.25)) {
        const drift = decayU * 14 * (0.4 + Math.abs(spHash));
        const off = thick + 2 + Math.abs(spHash) * 6 + drift * 0.35;
        const sx = Math.round(px + nx * off - tangX * (3 + drift * 0.45));
        const sy = Math.round(py + ny * off - tangY * (3 + drift * 0.45) - u * 5 - drift * 0.55);
        const emberTier = decayU > 0.72 ? 1 : spHash > 0.35 && decayU < 0.45 ? 3 : decayU > 0.45 ? 1 : 2;
        if (decayU < 0.94) setPxTier(sx, sy, emberTier);
      }
    }
  }
}

function drawPixelXCut(t, cfg) {
  const dt = t - cfg.t0;
  if (dt < 0 || dt > cfg.dur) return;
  const u = dt / cfg.dur;
  const head = smoothstep(0.0, 0.16, u) * 2.0 - 1.0;
  const tail = smoothstep(0.24, 0.98, u) * 2.0 - 1.0;
  if (head <= tail + 0.01) return;

  const decayU = smoothstep(0.24, 0.98, u);
  const decayEnv = 1 - Math.pow(decayU, 1.35);
  if (decayEnv <= 0.01) return;

  const ca = Math.cos(cfg.angle);
  const sa = Math.sin(cfg.angle);
  const nx = -sa;
  const ny = ca;
  const SAMPLES = 480;

  for (let i = 0; i <= SAMPLES; i++) {
    const s = lerp(tail, head, i / SAMPLES);
    const visFrac = i / SAMPLES;
    const along = s * cfg.halfLen;
    const bowOff = (1 - s * s) * cfg.bow;

    const cx = cfg.cx + ca * along + nx * bowOff;
    const cy = cfg.cy + sa * along + ny * bowOff;

    const coreEnv = Math.pow(Math.max(0, 1 - s * s), 0.56);
    const headSharp = smoothstep(0.0, 0.08, 1 - (s - head) * 0.1);
    const tailFade = Math.pow(clamp(visFrac * 1.6, 0, 1), 0.5 + decayU * 0.75);
    const jag = Math.sin(s * 26 + cfg.seed * 7.3 + t * 22) * 1.2 + Math.cos(s * 57 - cfg.seed * 4.1) * 0.75;
    const halfW = ((cfg.maxHalfW * coreEnv * decayEnv + jag * 0.45 * decayEnv) * headSharp * tailFade);
    if (halfW < 0.22) continue;

    const tailBreak = decayU * (0.28 + 0.72 * (1 - visFrac));
    const coolShift = decayU * 1.9 + (1 - visFrac) * decayU * 1.2;

    for (let d = -halfW; d <= halfW; d += 0.45) {
      const ad = Math.abs(d);
      const f = ad / Math.max(0.5, halfW);
      const px = Math.round(cx + nx * d);
      const py = Math.round(cy + ny * d);
      if (px < 0 || px >= PIX_W || py < 0 || py >= PIX_H) continue;

      const erodeProb = tailBreak + f * decayU * 0.46;
      if (erodeProb > 0.04) {
        const h = pxHash(px, py, cfg.seed * 19 + ((u * 9) | 0) * 0.25);
        if (h < erodeProb * 0.94) continue;
      }

      let tier = 1;
      if (ad <= (coreEnv * 1.15 * decayEnv) + (visFrac > 0.88 && decayU < 0.6 ? 0.4 : 0) && decayU < 0.68) tier = 4;
      else if (f < 0.36) tier = 3;
      else if (f < 0.68) tier = 2;
      else tier = 1;

      tier = Math.max(1, Math.round(tier - coolShift));
      setPxTier(px, py, tier);
    }

    // Organic sweeping fire tongues (pure luminous fire, zero black outline!)
    const flTrig = Math.sin(s * 21.0 + cfg.seed * 9.7) * Math.cos(s * 35.0 - cfg.seed * 4.3);
    if (Math.abs(flTrig) > 0.62 && coreEnv > 0.20 && decayU < 0.80) {
      const dirSign = flTrig > 0 ? 1 : -1;
      const flLen = Math.round((4 + (Math.abs(flTrig) - 0.62) * 22 * coreEnv) * decayEnv);
      const drift = Math.sin(t * 24 + s * 14) * 1.2;
      for (let k = 0; k < flLen; k += 0.5) {
        const kf = k / Math.max(1, flLen);
        const fx = cx + nx * dirSign * (halfW * 0.8 + k * 0.72) - ca * (k * 0.55) + drift * kf;
        const fy = cy + ny * dirSign * (halfW * 0.8 + k * 0.72) - sa * (k * 0.55) - k * 0.55;
        const ftier = Math.max(1, (kf < 0.25 ? 3 : kf < 0.62 ? 2 : 1) - (decayU > 0.45 ? 1 : 0));
        const rad = kf < 0.42 && decayU < 0.55 ? 1 : 0;
        for (let oy = -rad; oy <= rad; oy++) {
          for (let ox = -rad; ox <= rad; ox++) {
            if (Math.abs(ox) + Math.abs(oy) <= rad) {
              const qx = Math.round(fx) + ox;
              const qy = Math.round(fy) + oy;
              if (decayU > 0.25 && pxHash(qx, qy, cfg.seed * 29) < decayU * 0.72) continue;
              setPxTier(qx, qy, ftier);
            }
          }
        }
      }
    }

    // Evaporating cooling embers fragmenting off the receding tail & blade wake
    if (i % 12 === 0 && coreEnv > 0.12) {
      const sp = Math.sin(s * 127.3 + cfg.seed * 11.9);
      const isTailEmber = decayU > 0.14 && visFrac < 0.45;
      if (isTailEmber || (i % 24 === 0 && Math.abs(sp) > 0.25)) {
        const side = sp >= 0 ? 1 : -1;
        const rise = decayU * 14 * (0.4 + Math.abs(sp));
        const dist = halfW + 2 + Math.abs(sp) * 8 + u * 8;
        const sx = Math.round(cx + nx * side * dist - ca * rise * 0.3);
        const sy = Math.round(cy + ny * side * dist - u * 5 - rise * 0.65);
        const tier = decayU > 0.75 ? 1 : Math.abs(sp) > 0.68 && decayU < 0.42 ? 4 : decayU > 0.48 ? 2 : 3;
        if (decayU < 0.95) setPxTier(sx, sy, tier);
      }
    }
  }
}

function drawPixelImpactBurst(t, hit) {
  const dt = t - hit.t;
  if (dt < 0 || dt > hit.dur) return;
  const u = dt / hit.dur;

  // 1. Sharp 8-point pixel impact star -> dissolves outward into fading cross-sparks (zero snap!)
  if (u < 0.62) {
    const su = u / 0.62;
    const grow = Math.sin(Math.min(1, su * 1.35) * Math.PI * 0.5);
    const fadeOut = smoothstep(0.32, 1.0, su);
    const rad = Math.round((6 + 17 * grow) * hit.scale * (1 - fadeOut * 0.25));
    const innerStart = Math.round(rad * fadeOut * 0.88);
    const diag = Math.round(rad * 0.56);
    const diagStart = Math.round(diag * fadeOut * 0.88);
    const mainTier = su < 0.30 ? 4 : su < 0.58 ? 3 : su < 0.82 ? 2 : 1;
    const diagTier = su < 0.40 ? 3 : su < 0.75 ? 2 : 1;

    if (rad > innerStart) {
      drawPixLine(hit.cx - rad, hit.cy, hit.cx - innerStart, hit.cy, mainTier);
      drawPixLine(hit.cx + innerStart, hit.cy, hit.cx + rad, hit.cy, mainTier);
      drawPixLine(hit.cx, hit.cy - rad, hit.cx, hit.cy - innerStart, mainTier);
      drawPixLine(hit.cx, hit.cy + innerStart, hit.cx, hit.cy + rad, mainTier);
    }
    if (diag > diagStart) {
      drawPixLine(hit.cx - diag, hit.cy - diag, hit.cx - diagStart, hit.cy - diagStart, diagTier);
      drawPixLine(hit.cx + diagStart, hit.cy + diagStart, hit.cx + diag, hit.cy + diag, diagTier);
      drawPixLine(hit.cx - diag, hit.cy + diag, hit.cx - diagStart, hit.cy + diagStart, diagTier);
      drawPixLine(hit.cx + diagStart, hit.cy - diagStart, hit.cx + diag, hit.cy - diag, diagTier);
    }
    if (su < 0.55) {
      const cRad = su < 0.25 ? 2 : su < 0.42 ? 1 : 0;
      for (let dy = -cRad; dy <= cRad; dy++) {
        for (let dx = -cRad; dx <= cRad; dx++) {
          if (Math.abs(dx) + Math.abs(dy) <= cRad) {
            setPxTier(hit.cx + dx, hit.cy + dy, su < 0.32 ? 4 : 3);
          }
        }
      }
    }
  }

  // 2. Jagged broken pixel shock-ring -> erodes completely to 0 segments
  if (u < 0.82) {
    const ru = u / 0.82;
    const ringR = Math.round(6 + Math.pow(ru, 0.65) * 28 * hit.scale);
    const segs = 52;
    const gapThresh = -0.25 + ru * 1.28;
    for (let i = 0; i < segs; i++) {
      const a = (i / segs) * Math.PI * 2 + hit.seed;
      const gap = Math.sin(a * 5.0 + hit.seed * 3.1) * 0.65 + Math.cos(a * 11.0 - hit.seed) * 0.35;
      if (gap < gapThresh) continue;
      const rx = Math.round(hit.cx + Math.cos(a) * ringR);
      const ry = Math.round(hit.cy + Math.sin(a) * ringR * 0.85);
      const tier = ru < 0.28 ? 4 : ru < 0.56 ? 3 : ru < 0.80 ? 2 : 1;
      setPxTier(rx, ry, tier);
      if (ru < 0.42) setPxTier(rx + 1, ry, Math.max(1, tier - 1));
    }
  }

  // 3. Directional 1x1 & 2x1 pixel slash-sparks cooling smoothly to zero
  const rng = mulberry32(hit.seed * 97 + 13);
  const count = hit.sparks || 16;
  for (let i = 0; i < count; i++) {
    const ang = lerp(hit.angMin, hit.angMax, rng());
    const spd = lerp(38, 130, rng()) * hit.scale;
    const life = lerp(0.18, hit.dur, rng());
    if (dt >= life) continue;
    const su = dt / life;
    const dist = spd * (dt * (1 - dt * 0.65));
    const sx = Math.round(hit.cx + Math.cos(ang) * dist);
    const sy = Math.round(hit.cy + Math.sin(ang) * dist + dt * dt * 55);
    const tier = su < 0.28 ? 4 : su < 0.56 ? 3 : su < 0.80 ? 2 : 1;
    setPxTier(sx, sy, tier);
    if (spd > 75 * hit.scale && su < 0.65) {
      setPxTier(sx - Math.round(Math.cos(ang)), sy - Math.round(Math.sin(ang)), Math.max(1, tier - 1));
    }
  }
}

const LOTUS_PARTICLES = (() => {
  const list = [];
  const addBurstRel = (anchorKind, seed, t0, count, ox, oy, cfg) => {
    const rng = mulberry32(seed);
    for (let i = 0; i < count; i++) {
      const ang = lerp(cfg.angMin, cfg.angMax, rng());
      const spd = lerp(cfg.spdMin, cfg.spdMax, rng());
      list.push({
        anchorKind, // 'caster' | 'target' | 'charge'
        t0: t0 + rng() * (cfg.spreadT || 0.06),
        life: lerp(cfg.lifeMin, cfg.lifeMax, rng()),
        dx0: ox + (rng() - 0.5) * (cfg.posJx || 10),
        dy0: oy + (rng() - 0.5) * (cfg.posJy || 10),
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        ax: cfg.ax || 0,
        ay: cfg.ay || 0,
        drag: cfg.drag || 1.4,
        kind: cfg.kind, // 0=spark, 1=petal, 2=ember
        swirl: (rng() - 0.5) * (cfg.swirl || 0),
        tier: cfg.tiers[(rng() * cfg.tiers.length) | 0],
        seed: rng() * 20,
      });
    }
  };

  // Floor seal rising pixel embers (0.06-0.46s)
  addBurstRel('caster', 3001, 0.06, 26, 0, -6, {
    angMin: -Math.PI * 0.72, angMax: -Math.PI * 0.28, spdMin: 24, spdMax: 72, spreadT: 0.24,
    lifeMin: 0.28, lifeMax: 0.58, posJx: 42, posJy: 8, ay: -40, drag: 1.1,
    kind: 2, swirl: 8, tiers: [3, 2, 2, 1],
  });

  // Cut I-IV drifting pixel lotus petals (0.55..1.34s)
  [0.55, 0.80, 1.06, 1.34].forEach((st, idx) => {
    addBurstRel('target', 3100 + idx * 31, st + 0.02, 12, 0, 0, {
      angMin: 0, angMax: Math.PI * 2, spdMin: 36, spdMax: 105, spreadT: 0.10,
      lifeMin: 0.55, lifeMax: 0.98, posJx: 20, posJy: 20, ax: 18, ay: 18, drag: 1.6,
      kind: 1, swirl: 10, tiers: [3, 2, 1],
    });
  });

  // Converging golden pixel motes during Elevated Lotus Charge (1.56-1.90s)
  addBurstRel('charge', 3250, 1.56, 28, 0, 0, {
    angMin: 0, angMax: Math.PI * 2, spdMin: -135, spdMax: -70, spreadT: 0.20,
    lifeMin: 0.20, lifeMax: 0.30, posJx: 64, posJy: 54, drag: 0.15,
    kind: 0, tiers: [4, 3, 2],
  });

  // Colossal X-Finisher drifting pixel lotus petals + radial ember burst (1.98-3.46s)
  addBurstRel('target', 3400, 1.97, 46, 0, 0, {
    angMin: -Math.PI, angMax: Math.PI, spdMin: 48, spdMax: 185, spreadT: 0.16,
    lifeMin: 0.80, lifeMax: 1.35, posJx: 72, posJy: 52, ax: 22, ay: 20, drag: 1.5,
    kind: 1, swirl: 14, tiers: [3, 2, 1, 2],
  });
  addBurstRel('target', 3500, 1.97, 65, 0, 0, {
    angMin: 0, angMax: Math.PI * 2, spdMin: 95, spdMax: 340, spreadT: 0.06,
    lifeMin: 0.24, lifeMax: 0.62, posJx: 16, posJy: 16, ay: 95, drag: 2.3,
    kind: 0, tiers: [4, 3, 2, 1],
  });
  // Rising aftermath pixel ember rain during Return & TOTAL (2.22-3.45s)
  addBurstRel('target', 3600, 2.22, 48, 10, 24, {
    angMin: -Math.PI * 0.78, angMax: -Math.PI * 0.22, spdMin: 26, spdMax: 78, spreadT: 0.58,
    lifeMin: 0.50, lifeMax: 0.96, posJx: 118, posJy: 24, ax: 12, ay: -32, drag: 0.85,
    kind: 2, swirl: 12, tiers: [4, 3, 2, 1],
  });
  return list;
})();

function drawLotusPixelParticles(L, t) {
  for (let i = 0; i < LOTUS_PARTICLES.length; i++) {
    const pt = LOTUS_PARTICLES[i];
    const dt = t - pt.t0;
    if (dt < 0 || dt >= pt.life) continue;
    const u = dt / pt.life;
    const ax0 = pt.anchorKind === 'caster' ? L.sx : pt.anchorKind === 'charge' ? (L.mx + 38) : L.tx;
    const ay0 = pt.anchorKind === 'caster' ? L.sy : pt.anchorKind === 'charge' ? (L.my - 45) : L.tcY;

    const k = pt.drag > 0.01 ? (1 - Math.exp(-pt.drag * dt)) / pt.drag : dt;
    const x = Math.round(ax0 + pt.dx0 + pt.vx * k + 0.5 * pt.ax * dt * dt + Math.sin(dt * 9 + pt.seed) * pt.swirl * u);
    const y = Math.round(ay0 + pt.dy0 + pt.vy * k + 0.5 * pt.ay * dt * dt + Math.cos(dt * 7 + pt.seed) * pt.swirl * 0.4 * u);

    if (pt.kind === 1) {
      // Pure luminous stepped Pixel Lotus Petal (ZERO dark outline, shrinks & cools smoothly to vanish!)
      if (u > 0.78) {
        setPxTier(x, y, 1);
        continue;
      }
      const rotPhase = ((dt * 5 + pt.seed) | 0) % 4;
      const body = u > 0.52 ? Math.max(1, pt.tier - 1) : pt.tier;
      const tip = Math.min(4, body + 1);
      if (rotPhase === 0) {
        setPxTier(x, y, body);
        setPxTier(x + 1, y, tip);
        setPxTier(x + 1, y + 1, body);
        setPxTier(x, y + 1, Math.max(1, body - 1));
      } else if (rotPhase === 1) {
        setPxTier(x, y, tip);
        setPxTier(x + 1, y, body);
        if (u < 0.55) setPxTier(x + 2, y, Math.max(1, body - 1));
        setPxTier(x + 1, y + 1, Math.max(1, body - 1));
      } else if (rotPhase === 2) {
        setPxTier(x, y, body);
        setPxTier(x, y + 1, tip);
        setPxTier(x + 1, y + 1, body);
      } else {
        setPxTier(x, y + 1, body);
        setPxTier(x + 1, y, tip);
        if (u < 0.55) setPxTier(x + 2, y, Math.max(1, body - 1));
      }
    } else if (pt.kind === 0) {
      const vxNow = pt.vx * Math.exp(-pt.drag * dt) + pt.ax * dt;
      const vyNow = pt.vy * Math.exp(-pt.drag * dt) + pt.ay * dt;
      const tier = u < 0.35 ? pt.tier : u < 0.72 ? Math.max(1, pt.tier - 1) : 1;
      setPxTier(x, y, tier);
      if (Math.hypot(vxNow, vyNow) > 45 && u < 0.62) {
        setPxTier(x - Math.sign(vxNow), y - Math.sign(vyNow), Math.max(1, tier - 1));
      }
    } else {
      const tier = u > 0.72 ? 1 : u > 0.42 ? Math.max(1, pt.tier - 1) : pt.tier;
      setPxTier(x, y, tier);
      if (u < 0.38 && pt.tier >= 3) setPxTier(x, y + 1, Math.max(1, tier - 1));
    }
  }
}

function drawLotusDashStreaks(L, alden, t) {
  if (t >= 0.24 && t < 0.46) {
    const u = (t - 0.24) / 0.22;
    const rng = mulberry32(4100);
    const fadeLen = 1 - u * u;
    for (let i = 0; i < 14; i++) {
      const len = 8 + ((rng() * 18) | 0);
      const ox = 8 + ((rng() * 52) | 0);
      const oy = -36 + ((rng() * 34) | 0);
      const sx = Math.round(alden.x + ox);
      const sy = Math.round(alden.y + alden.jumpY + oy);
      const visLen = Math.round(len * fadeLen);
      for (let k = 0; k < visLen; k++) {
        if (u > 0.55 && pxHash(sx + k, sy, i + 7) < (u - 0.55) * 2.1) continue;
        const kf = k / Math.max(1, visLen);
        const tier = kf < 0.22 && u < 0.6 ? 4 : kf < 0.55 ? 3 : kf < 0.82 ? 2 : 1;
        setPxTier(sx + k, sy, Math.max(1, tier - (u > 0.7 ? 1 : 0)));
      }
    }
  }
  if (t >= 1.90 && t < 2.08) {
    const u = (t - 1.90) / 0.18;
    const rng = mulberry32(4200);
    const fadeLen = 1 - u * u;
    for (let i = 0; i < 18; i++) {
      const len = 12 + ((rng() * 26) | 0);
      const sx = Math.round(lerp(L.mx + 14, L.fx + 16, u) + (rng() - 0.5) * 44);
      const sy = Math.round(lerp(L.my - 18, L.fy - 14, u) + (rng() - 0.5) * 32);
      const visLen = Math.round(len * fadeLen);
      for (let k = 0; k < visLen; k++) {
        if (u > 0.55 && pxHash(sx + k, sy, i + 41) < (u - 0.55) * 2.1) continue;
        const kf = k / Math.max(1, visLen);
        const tier = kf < 0.25 && u < 0.65 ? 4 : kf < 0.58 ? 3 : 2;
        setPxTier(sx + k, sy - Math.round(k * 0.22), Math.max(1, tier - (u > 0.75 ? 1 : 0)));
      }
    }
  }
}

function renderLotusPixelFX(L, alden, t) {
  pixColor32.fill(0);
  pixEmit32.fill(0);
  pixPrio.fill(0);

  drawLotusDashStreaks(L, alden, t);

  const crescentSlashes = [
    { t0: 0.48, dur: 0.30, cx: L.tx + 32, cy: L.tcY + 6, rx: 60, ry: 40, tilt: -0.28, ang0: 0.42 * Math.PI, dir: +1, span: 1.08 * Math.PI, maxThick: 9.5,  seed: 1.1 },
    { t0: 0.73, dur: 0.30, cx: L.tx + 32, cy: L.tcY + 0, rx: 62, ry: 42, tilt:  0.24, ang0: 1.55 * Math.PI, dir: -1, span: 1.08 * Math.PI, maxThick: 10.5, seed: 2.3 },
    { t0: 0.98, dur: 0.34, cx: L.tx + 18, cy: L.tcY + 8, rx: 68, ry: 23, tilt:  0.08, ang0: 0.08 * Math.PI, dir: +1, span: 1.65 * Math.PI, maxThick: 11.5, seed: 3.7 },
    { t0: 1.27, dur: 0.34, cx: L.tx + 30, cy: L.tcY - 6, rx: 64, ry: 48, tilt: -0.18, ang0: 0.48 * Math.PI, dir: +1, span: 1.12 * Math.PI, maxThick: 12.0, seed: 4.9 },
  ];
  for (const s of crescentSlashes) drawPixelCrescentSlash(t, s);

  // Elevated Coiled Charge Convergence Star on Alden's blade tip (smooth fade-in & fade-out!)
  if (t >= 1.56 && t < 1.92) {
    const cu = (t - 1.56) / 0.36;
    const env = smoothstep(0.0, 0.16, cu) * (1 - smoothstep(0.78, 1.0, cu));
    if (env > 0.04) {
      const tipX = Math.round(alden.x + 22);
      const tipY = Math.round(alden.y + alden.jumpY - 21);
      const rad = Math.round((4 + cu * 10 + Math.sin(t * 42) * 1.5) * env);
      const tierMain = env > 0.55 ? 4 : 3;
      if (rad > 1) {
        drawPixLine(tipX - rad, tipY, tipX + rad, tipY, tierMain);
        drawPixLine(tipX, tipY - rad, tipX, tipY + rad, tierMain);
        const d = Math.round(rad * 0.55);
        if (d > 0) {
          drawPixLine(tipX - d, tipY - d, tipX + d, tipY + d, Math.max(1, tierMain - 1));
          drawPixLine(tipX - d, tipY + d, tipX + d, tipY - d, Math.max(1, tierMain - 1));
        }
      }
    }
  }

  // Colossal Pixel-Art X-Slash Finisher (peaking on wave 5 @ 1.98s, organic ember dissolve 2.15..2.51s)
  drawPixelXCut(t, { t0: 1.91, dur: 0.58, cx: L.tx + 2, cy: L.tcY - 12, angle: -0.30, halfLen: 175, bow: -6, maxHalfW: 9.2, seed: 6.1 });
  drawPixelXCut(t, { t0: 1.93, dur: 0.58, cx: L.tx + 2, cy: L.tcY - 12, angle:  0.52, halfLen: 175, bow:  6, maxHalfW: 9.2, seed: 8.4 });

  // Crisp Pixel Impact Stars + Jagged Shock-Rings + Directional Sparks
  const hitBursts = [
    { t: 0.55, dur: 0.36, cx: L.tx - 2, cy: L.tcY + 4,  scale: 0.95, seed: 11, angMin: 1.8,  angMax: 3.9,         sparks: 14 },
    { t: 0.80, dur: 0.36, cx: L.tx + 2, cy: L.tcY - 2,  scale: 1.05, seed: 23, angMin: -1.4, angMax: 1.4,         sparks: 16 },
    { t: 1.06, dur: 0.38, cx: L.tx,     cy: L.tcY + 2,  scale: 1.15, seed: 37, angMin: 0,    angMax: Math.PI * 2, sparks: 18 },
    { t: 1.34, dur: 0.40, cx: L.tx - 2, cy: L.tcY - 6,  scale: 1.25, seed: 51, angMin: -2.4, angMax: -0.5,        sparks: 20 },
    { t: 1.98, dur: 0.52, cx: L.tx + 2, cy: L.tcY - 12, scale: 1.48, seed: 73, angMin: 0,    angMax: Math.PI * 2, sparks: 28 },
  ];
  for (const h of hitBursts) drawPixelImpactBurst(t, h);

  drawLotusPixelParticles(L, t);
}

function ensureLotusPixTextures(st) {
  if (st.pixColorTex && st.pixEmitTex) return;
  const { gl } = st;
  const makePixTex = () => {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, PIX_W, PIX_H, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return tex;
  };
  st.pixColorTex = makePixTex();
  st.pixEmitTex = makePixTex();
}

function renderLotusReckoningBack(st, L, t) {
  const { gl, fbos } = st;
  bindFBO(gl, fbos.scene);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);

  gl.enable(gl.BLEND);

  const tx2 = L.tx * 2;
  const ty2 = L.ty * 2;
  const tcY2 = L.tcY * 2;
  const sx2 = L.sx * 2;
  const sy2 = L.sy * 2;

  // 0. Ground Magma Fissures (smooth quintic ease-out well before 3.60s)
  if (t >= 1.92 && t < 3.02) {
    const fIn = smoothstep(1.92, 2.00, t);
    const fFade = 1 - smoothstep(2.34, 3.02, t);
    const fAmt = fIn * fFade * fFade * 0.72;
    if (fAmt > 0.004) {
      drawFissures(st, tx2 + 12, ty2 - 4, fAmt, [2.6, 0.72, 0.16], t);
    }
  }

  // 1. 3D Floor Seal under caster (0.00-0.74s) & 3D Lotus Seal behind target (1.42-2.44s) — noise-eroded radial exit!
  gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
  if (t < 0.74) {
    const rev = smoothstep(0.01, 0.24, t);
    const fadeOut = 1 - smoothstep(0.40, 0.74, t);
    const a = smoothstep(0.0, 0.06, t) * fadeOut * fadeOut;
    const erode = smoothstep(0.42, 0.74, t) * 1.15;
    drawMagicCircle(
      st, sx2, sy2 - 4, 0,
      1.12, 0.0, 0.0, 126,
      t * 1.4, -t * 2.1, rev, a * 0.62,
      [1.55, 0.28, 0.10], [1.80, 0.95, 0.20], [2.20, 1.45, 0.48], Math.sin(t * 16) * 0.5 + 0.5, erode,
    );
  }

  if (t >= 1.42 && t < 2.44) {
    const rev = smoothstep(1.42, 1.72, t);
    const fadeOut = 1 - smoothstep(1.98, 2.44, t);
    const a = smoothstep(1.42, 1.56, t) * fadeOut * fadeOut;
    const erode = smoothstep(2.02, 2.44, t) * 1.15;
    const xPull = 1.0 - 0.42 * smoothstep(1.90, 1.98, t) * (1.0 - smoothstep(2.18, 2.42, t));
    const pulse = (0.30 + 0.25 * Math.sin(t * 20)) * xPull;
    const sc = 148 + smoothstep(1.92, 2.06, t) * 28;
    drawMagicCircle(
      st, tx2 - 8, tcY2 - 6, -40,
      0.32, -0.38, 0.14, sc,
      t * 0.9, -t * 1.45, rev, a * 0.64 * xPull,
      [1.60, 0.26, 0.12], [1.85, 0.98, 0.22], [2.20, 1.48, 0.50], pulse, erode,
    );
  }

  // 2. Billowing Dark Volcanic Smoke behind target & slashes (sculptural dark contrast + smooth erosion exit!)
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  if (t >= 0.48 && t < 1.82) {
    const fadeOut = 1 - smoothstep(1.36, 1.82, t);
    const a = smoothstep(0.48, 0.66, t) * fadeOut * fadeOut;
    const erode = 0.14 + smoothstep(1.25, 1.82, t) * 0.86;
    drawSmoke(st, tx2 - 20, tcY2 + 12, 138, 122, 0.2, t, a * 0.84, 1.4, [0.036, 0.015, 0.018], [0.88, 0.24, 0.08], -0.45, erode);
  }
  if (t >= 1.88 && t < 3.18) {
    const dt = t - 1.88;
    const fadeOut = 1 - smoothstep(0.54, 1.30, dt);
    const a = smoothstep(0, 0.12, dt) * fadeOut * fadeOut;
    const erode = smoothstep(0.32, 1.30, dt) * 0.96;
    drawSmoke(st, tx2 + 8, tcY2 + 2, 220 + dt * 55, 180 + dt * 40, -0.15, t, a * 0.90, 3.2, [0.026, 0.010, 0.012], [0.95, 0.28, 0.09], -0.55, erode);
  }

  runBloomAndComposite(st, 0.62, 0.20);
  st.cleared = false;
}

function renderLotusReckoningFront(st, L, t) {
  const { gl, fbos, progs, quadVAO } = st;
  const alden = evalLotusAldenPos(L, t);

  renderLotusPixelFX(L, alden, t);
  ensureLotusPixTextures(st);

  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.bindTexture(gl.TEXTURE_2D, st.pixColorTex);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PIX_W, PIX_H, gl.RGBA, gl.UNSIGNED_BYTE, pixColorU8);
  gl.bindTexture(gl.TEXTURE_2D, st.pixEmitTex);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PIX_W, PIX_H, gl.RGBA, gl.UNSIGNED_BYTE, pixEmitU8);

  bindFBO(gl, fbos.scene);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);

  // Pass 1: Crisp 1:1 480x270 Native PixelFX Foreground + Per-Pixel HDR Emission
  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  {
    const p = progs.pixelfx;
    gl.useProgram(p.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, st.pixColorTex);
    gl.uniform1i(p.u.u_pixColorTex, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, st.pixEmitTex);
    gl.uniform1i(p.u.u_pixEmitTex, 1);
    gl.bindVertexArray(quadVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  // Pass 2: Smooth Atmospheric Starbursts & Finisher Shock-Ring (smooth fade-in & fade-out!)
  gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
  if (t >= 1.56 && t < 1.92) {
    const cu = (t - 1.56) / 0.36;
    const ca = smoothstep(0.0, 0.22, cu) * (1 - smoothstep(0.76, 1.0, cu)) * (0.75 + 0.25 * Math.sin(cu * Math.PI * 3));
    const tipX = alden.x * 2 + 44;
    const tipY = (alden.y + alden.jumpY) * 2 - 42;
    drawStarburst(st, tipX, tipY, 44 + cu * 14, 18, 0.22, ca * 0.52, 2.5, [2.5, 1.85, 0.75], [1.85, 0.52, 0.12]);
  }
  if (t >= 1.92 && t < 2.24) {
    const u = (t - 1.92) / 0.32;
    const peak = smoothstep(0.0, 0.12, u) * Math.pow(1 - smoothstep(0.16, 1.0, u), 1.5);
    drawStarburst(st, L.tx * 2 + 4, L.tcY * 2 - 24, 240, 22, 0.0, peak * 0.42, 7.0, [2.6, 1.95, 0.95], [1.85, 0.62, 0.14]);
  }
  if (t >= 1.96 && t < 2.48) {
    const u = (t - 1.96) / 0.52;
    const ringAlpha = Math.pow(1 - smoothstep(0.0, 1.0, u), 1.7) * 0.55;
    drawShockRing(st, L.tx * 2 + 4, L.tcY * 2 - 24, 290, 155, 0.08 + Math.pow(u, 0.72) * 0.88, 0.09, ringAlpha, [2.8, 2.1, 1.1], [2.1, 0.62, 0.14]);
  }

  runBloomAndComposite(st, 0.44, 0.24, 1.05, 0.36);
  st.cleared = false;
}

function ensureHybridPixBuffers(st) {
  ensureLotusPixTextures(st);
  if (!st.hybridColorU8) st.hybridColorU8 = new Uint8Array(PIX_W * PIX_H * 4);
  if (!st.hybridEmitU8) st.hybridEmitU8 = new Uint8Array(PIX_W * PIX_H * 4);
  if (!st.hybridPixFrame) {
    st.hybridPixFrame = PIXELFX_CORE.createFrame(PIX_W, PIX_H);
    st.hybridPixPainter = PIXELFX_CORE.painterFor(st.hybridPixFrame);
  }
}

export function drawPerspectiveGroundSeal(st, opts = {}) {
  const {
    x = W * 0.5,
    y = H * 0.75,
    z = -40,
    rx = 0.92,
    ry = 0.0,
    rz = 0.0,
    radius = 140,
    rotOuter = 0,
    rotInner = 0,
    reveal = 1,
    alpha = 1,
    outerCol = [1.8, 0.55, 0.16],
    innerCol = [2.2, 1.15, 0.28],
    nodeCol = [2.6, 1.85, 0.65],
    pulse = 0,
    erode = 0,
  } = opts;
  if (alpha <= 0.005 || reveal <= 0.005) return;
  const { gl } = st;
  gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
  drawMagicCircle(st, x, y, z, rx, ry, rz, radius, rotOuter, rotInner, reveal, alpha, outerCol, innerCol, nodeCol, pulse, erode);
}

export function drawMagmaFissures(st, opts = {}) {
  const {
    cx = W * 0.5,
    cy = H * 0.76,
    amt = 0,
    color = [1.45, 0.42, 0.10],
    time = 0,
  } = opts;
  drawFissures(st, cx, cy, amt, color, time);
}

export function drawFrostCarpet(st, opts = {}) {
  const {
    cx = W * 0.5,
    cy = H * 0.76,
    amt = 0,
    radius = 260,
    color = [0.18, 0.72, 1.35],
    coreCol = [1.6, 2.5, 3.2],
    time = 0,
  } = opts;
  drawFrostCarpetRaw(st, cx, cy, amt, radius, color, coreCol, time);
}

export function drawVolumetricSmokeOrMist(st, opts = {}) {
  const {
    cx = W * 0.5,
    cy = H * 0.5,
    hw = 180,
    hh = 130,
    rot = 0,
    time = 0,
    alpha = 0,
    seed = 1.0,
    darkCol = [0.036, 0.015, 0.018],
    rimCol = [0.88, 0.24, 0.08],
    riseSpeed = -0.35,
    erode = 0,
    blend = 'alpha',
  } = opts;
  if (alpha <= 0.005) return;
  const { gl } = st;
  if (blend === 'add') gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
  else gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  drawSmoke(st, cx, cy, hw, hh, rot, time, alpha, seed, darkCol, rimCol, riseSpeed, erode);
}

export function drawPixelFxHdrLayer(st, srcFrameOrColorU8, customEmitU8 = null) {
  if (!srcFrameOrColorU8) return;
  const { gl, progs, quadVAO } = st;
  ensureHybridPixBuffers(st);
  let colorU8 = srcFrameOrColorU8;
  let emitU8 = customEmitU8;
  if (srcFrameOrColorU8.color && srcFrameOrColorU8.light) {
    frameToHdrBuffers(srcFrameOrColorU8, st.hybridColorU8, st.hybridEmitU8);
    colorU8 = st.hybridColorU8;
    emitU8 = st.hybridEmitU8;
  }
  if (!colorU8 || !emitU8) return;

  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.bindTexture(gl.TEXTURE_2D, st.pixColorTex);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PIX_W, PIX_H, gl.RGBA, gl.UNSIGNED_BYTE, colorU8);
  gl.bindTexture(gl.TEXTURE_2D, st.pixEmitTex);
  gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, PIX_W, PIX_H, gl.RGBA, gl.UNSIGNED_BYTE, emitU8);

  gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  const p = progs.pixelfx;
  gl.useProgram(p.prog);
  gl.activeTexture(gl.TEXTURE0);
  gl.bindTexture(gl.TEXTURE_2D, st.pixColorTex);
  gl.uniform1i(p.u.u_pixColorTex, 0);
  gl.activeTexture(gl.TEXTURE1);
  gl.bindTexture(gl.TEXTURE_2D, st.pixEmitTex);
  gl.uniform1i(p.u.u_pixEmitTex, 1);
  gl.bindVertexArray(quadVAO);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}

export function drawShockwaveAndFlares(st, opts = {}) {
  const {
    cx = W * 0.5,
    cy = H * 0.5,
    rot = 0,
    flareSize = 0,
    flareHeight = null,
    flareAlpha = 0,
    anamorphic = 4.0,
    flareCore = [2.6, 2.0, 1.1],
    flareRay = [1.9, 0.7, 0.2],
    ringSize = 0,
    ringHeight = null,
    ringPos = 0.5,
    ringWidth = 0.09,
    ringAlpha = 0,
    ringCore = [2.8, 2.1, 1.1],
    ringEdge = [2.0, 0.7, 0.2],
  } = opts;
  const { gl } = st;
  gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
  if (flareAlpha > 0.005 && flareSize > 0) {
    drawStarburst(st, cx, cy, flareSize, flareHeight ?? Math.round(flareSize * 0.14), rot, flareAlpha, anamorphic, flareCore, flareRay);
  }
  if (ringAlpha > 0.005 && ringSize > 0) {
    drawShockRing(st, cx, cy, ringSize, ringHeight ?? Math.round(ringSize * 0.54), ringPos, ringWidth, ringAlpha, ringCore, ringEdge);
  }
}

export function drawVolumetricFirePlume(st, opts = {}) {
  const {
    cx = W * 0.5,
    cy = H * 0.5,
    hw = 90,
    hh = 140,
    rot = 0,
    time = 0,
    alpha = 0,
    seed = 1.0,
    erode = 0,
    bend = 0.22,
    whip = 0.16,
    flicker = 1.0,
    hotCol = [3.6, 3.0, 2.0],
    midCol = [1.55, 0.38, 0.05],
    deepCol = [0.55, 0.08, 0.02],
    blend = 'premul',
  } = opts;
  if (alpha <= 0.005) return;
  const { gl } = st;
  if (blend === 'add') gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
  else if (blend === 'alpha') gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  else gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  drawVolFirePlumeRaw(st, cx, cy, hw, hh, rot, time, alpha, seed, erode, bend, whip, flicker, hotCol, midCol, deepCol);
}

export function drawInstancedParticles(st, particles, blend = 'add') {
  if (!st || !particles || !particles.length) return;
  const { gl, progs, partVAO, partInstBuf, partInstData, MAX_PARTS } = st;
  const count = Math.min(particles.length, MAX_PARTS);
  let n = 0;
  for (let i = 0; i < count; i++) {
    const pt = particles[i];
    if (!pt || pt.alpha <= 0.004 || pt.size <= 0.05) continue;
    const base = n * 11;
    partInstData[base + 0] = pt.x;
    partInstData[base + 1] = pt.y;
    partInstData[base + 2] = pt.size;
    partInstData[base + 3] = pt.rot ?? 0;
    partInstData[base + 4] = pt.stretch ?? 1.0;
    partInstData[base + 5] = pt.kind ?? 2;
    partInstData[base + 6] = pt.seed ?? 0;
    partInstData[base + 7] = pt.alpha;
    const col = pt.col;
    partInstData[base + 8] = col ? col[0] : 2.6;
    partInstData[base + 9] = col ? col[1] : 1.3;
    partInstData[base + 10] = col ? col[2] : 0.24;
    n++;
  }
  if (n === 0) return;
  if (blend === 'alpha') gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  else gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
  const p = progs.particle;
  gl.useProgram(p.prog);
  gl.uniform2f(p.u.u_res, W, H);
  gl.bindVertexArray(partVAO);
  gl.bindBuffer(gl.ARRAY_BUFFER, partInstBuf);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, partInstData.subarray(0, n * 11));
  gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, n);
}

export function drawFireWaveWall(st, opts = {}) {
  const {
    originX = 156,
    originY = 212,
    time = 0,
    seed = 229,
    layer = 1,
  } = opts;
  const { gl, progs, quadVAO } = st;
  if (layer < 0.5) {
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
  } else {
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  }
  const p = progs.fireWave;
  gl.useProgram(p.prog);
  bindCommonTex(st, p, 0, -1);
  gl.uniform2f(p.u.u_origin, originX, originY);
  gl.uniform1f(p.u.u_time, time);
  gl.uniform1f(p.u.u_seed, seed);
  gl.uniform1f(p.u.u_layer, layer);
  gl.bindVertexArray(quadVAO);
  gl.drawArrays(gl.TRIANGLES, 0, 6);
}

export function getOrCreateProgram(st, key, vsSrc, fsSrc) {
  if (!st) return null;
  let prog = st.customProgs[key];
  if (!prog) {
    prog = st.makeProgram(vsSrc, fsSrc);
    st.customProgs[key] = prog;
  }
  return prog;
}

export const HYBRID_PASSES = {
  getOrCreateProgram,
  drawPerspectiveGroundSeal,
  drawMagmaFissures,
  drawFrostCarpet,
  drawVolumetricSmokeOrMist,
  drawVolumetricFirePlume,
  drawFireWaveWall,
  drawPixelFxHdrLayer,
  drawShockwaveAndFlares,
  drawInstancedParticles,
};

function resolveDefaultHybridLayout(fx, cam = null) {
  const rawAnchors = fx?.anchors?.length ? fx.anchors : [{ x: fx?.x ?? 120, y: fx?.y ?? 202, midY: 24, boss: false }];
  const tx = rawAnchors.reduce((s, p) => s + p.x, 0) / rawAnchors.length;
  const ty = rawAnchors.reduce((s, p) => s + p.y, 0) / rawAnchors.length;
  const tcY = rawAnchors.reduce((s, p) => s + (p.y - (p.midY ?? 24)), 0) / rawAnchors.length;
  const sx = fx?.caster?.x ?? 340;
  const sy = fx?.caster?.y ?? 204;
  return {
    anchors: rawAnchors.map((a) => ({
      ...a,
      x2: a.x * 2,
      y2: a.y * 2,
      midY2: (a.y - (a.midY ?? 24)) * 2,
    })),
    tx, ty, tcY,
    tx2: tx * 2, ty2: ty * 2, tcY2: tcY * 2,
    sx, sy,
    sx2: sx * 2, sy2: sy * 2,
    cam,
    seed: fx?.seed ?? 1,
    fx,
  };
}

function ensureLiveSpriteTex(st) {
  if (st.liveColorTex && st.liveLightTex) return;
  const { gl } = st;
  const mk = () => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    return t;
  };
  st.liveColorTex = mk();
  st.liveLightTex = mk();
}

function drawLiveSpritesHdr(st, sprites, cam = null) {
  if (!sprites?.length) return;
  ensureLiveSpriteTex(st);
  const { gl, progs, quadVAO } = st;
  const p = progs.liveSprite;
  const panX = Math.round(cam?.panX ?? 0);
  const panY = Math.round(cam?.panY ?? 0);

  gl.enable(gl.BLEND);
  gl.blendFuncSeparate(gl.ONE, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(p.prog);
  gl.bindVertexArray(quadVAO);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

  for (let i = 0; i < sprites.length; i++) {
    const sp = sprites[i];
    if (!sp?.colorCanvas || sp.alpha <= 0.004) continue;
    const sc = sp.scale ?? 1;
    const w = sp.w ?? sp.colorCanvas.width;
    const h = sp.h ?? sp.colorCanvas.height;
    const px = sp.pivot?.[0] ?? 0;
    const py = sp.pivot?.[1] ?? 0;
    const dx = Math.round(sp.x) - panX;
    const dy = Math.round(sp.y) - panY;
    const x0 = sp.flip ? dx - (w - px) * sc : dx - px * sc;
    const y0 = dy - py * sc;
    const x1 = x0 + w * sc;
    const y1 = y0 + h * sc;

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, st.liveColorTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sp.colorCanvas);
    gl.uniform1i(p.u.u_colorTex, 0);

    const hasLight = Boolean(sp.lightCanvas);
    if (hasLight) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, st.liveLightTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sp.lightCanvas);
      gl.uniform1i(p.u.u_lightTex, 1);
    }
    gl.uniform1f(p.u.u_hasLight, hasLight ? 1.0 : 0.0);
    gl.uniform1f(p.u.u_alpha, sp.alpha ?? 1.0);
    gl.uniform1f(p.u.u_emitBoost, sp.splitBloom ? 1.90 : 1.38);
    gl.uniform1f(p.u.u_flip, sp.flip ? 1.0 : 0.0);
    gl.uniform4f(p.u.u_rect, x0, y0, x1, y1);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }
}

function renderHybridBatchLayer(st, items, layerName, extraSprites = null, cam = null) {
  const runnable = items.filter(({ recipe }) => typeof (layerName === 'back' ? recipe.renderBack : recipe.renderFront) === 'function');
  const hasSprites = Boolean(extraSprites?.length);
  if (!runnable.length && !hasSprites) {
    clearState(st);
    return;
  }
  st.canvas.hidden = false;
  const { gl, fbos } = st;
  bindFBO(gl, fbos.scene);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  gl.enable(gl.BLEND);

  for (const { recipe, layout, realT } of runnable) {
    if (!recipe.pureGpu) {
      ensureHybridPixBuffers(st);
      PIXELFX_CORE.clearFrame(st.hybridPixFrame);
      st.hybridPixPainter.reset();
    }
    const fn = layerName === 'back' ? recipe.renderBack : recipe.renderFront;
    const ctx = {
      st,
      gl,
      passes: HYBRID_PASSES,
      pixFrame: recipe.pureGpu ? null : st.hybridPixFrame,
      pixPainter: recipe.pureGpu ? null : st.hybridPixPainter,
      PIXELFX_CORE,
      uploadPixelfxFrame: (frame = st.hybridPixFrame) => drawPixelFxHdrLayer(st, frame),
    };
    fn(ctx, layout, realT);
  }

  if (hasSprites) {
    drawLiveSpritesHdr(st, extraSprites, cam);
  }

  const primary = runnable.length ? runnable[runnable.length - 1].recipe : null;
  const bw = primary
    ? (layerName === 'back' ? (primary.backBloomWide ?? primary.bloomWide ?? 0.62) : (primary.bloomWide ?? 0.56))
    : 0.84;
  const bt = primary
    ? (layerName === 'back' ? (primary.backBloomTight ?? primary.bloomTight ?? 0.24) : (primary.bloomTight ?? 0.30))
    : 0.42;
  const thresh = primary?.brightThresh ?? 0.72;
  const knee = primary?.brightKnee ?? 0.42;
  runBloomAndComposite(st, bw, bt, thresh, knee);
  st.cleared = false;
}

function clearState(st) {
  if (!st) return;
  if (!st.cleared) {
    const { gl } = st;
    bindFBO(gl, null);
    gl.disable(gl.BLEND);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    st.cleared = true;
  }
  st.canvas.hidden = true;
}

export function createWebglVfxLayer({ backCanvas = null, frontCanvas = null, noiseImg = null, circleImg = null } = {}) {
  const backSt = initContextState(backCanvas, false);
  const frontSt = initContextState(frontCanvas, true);
  let curNoise = noiseImg;
  let curCircle = circleImg;

  const syncTextures = () => {
    for (const st of [backSt, frontSt]) {
      if (!st) continue;
      if (curNoise) uploadStaticTexture(st, 'texNoise', curNoise, true, false);
      if (curCircle) uploadStaticTexture(st, 'texCircle', curCircle, false, true);
    }
  };
  syncTextures();

  return {
    supported: Boolean(backSt || frontSt),
    setBloomEnabled(on) {
      const flag = Boolean(on);
      if (backSt) backSt.bloomEnabled = flag;
      if (frontSt) frontSt.bloomEnabled = flag;
    },
    setTextures({ noiseImg: nImg, circleImg: cImg } = {}) {
      if (nImg) curNoise = nImg;
      if (cImg) curCircle = cImg;
      syncTextures();
    },
    clear() {
      clearState(backSt);
      clearState(frontSt);
    },
    render(effects, battleNow, cam = null, extraSprites = null) {
      const active = effects?.filter((fx) => {
        if (!fx?.webglVfx) return false;
        const realT = (battleNow - fx.start) / GAME_TIME_SCALE;
        const dur = getWebglVfxDuration(fx.name);
        return realT >= 0 && realT < dur;
      }) ?? [];
      const extraBack = extraSprites?.back?.length ? extraSprites.back : null;
      const extraFront = extraSprites?.front?.length ? extraSprites.front : null;

      if (!active.length && !extraBack && !extraFront) {
        clearState(backSt);
        clearState(frontSt);
        return false;
      }
      syncTextures();

      // Render ALL active WebGL2 hybrid effects + any routed live-pixelfx sprites simultaneously on GPU
      const hybridItems = [];
      let legacyFx = null;
      for (const item of active) {
        const hybrid = HYBRID_VFX_RECIPES[item.name];
        if (hybrid) {
          const rt = (battleNow - item.start) / GAME_TIME_SCALE;
          const layout = typeof hybrid.resolveLayout === 'function'
            ? hybrid.resolveLayout(item, cam)
            : resolveDefaultHybridLayout(item, cam);
          hybridItems.push({ recipe: hybrid, layout, realT: rt });
        } else if (!legacyFx) {
          legacyFx = item;
        }
      }
      if (!legacyFx && (hybridItems.length || extraBack || extraFront)) {
        if (backSt) renderHybridBatchLayer(backSt, hybridItems, 'back', extraBack, cam);
        if (frontSt) renderHybridBatchLayer(frontSt, hybridItems, 'front', extraFront, cam);
        return true;
      }

      if (!legacyFx || !curNoise || !curCircle) {
        if (extraBack || extraFront) {
          if (backSt) renderHybridBatchLayer(backSt, hybridItems, 'back', extraBack, cam);
          if (frontSt) renderHybridBatchLayer(frontSt, hybridItems, 'front', extraFront, cam);
          return true;
        }
        clearState(backSt);
        clearState(frontSt);
        return false;
      }

      // Legacy built-in WebGL2 effects (Grand Trinity / Lotus Reckoning)
      const fx = legacyFx;
      const realT = (battleNow - fx.start) / GAME_TIME_SCALE;

      if (fx.name === 'lotus-reckoning') {
        const layout = resolveLotusLayout(fx, cam);
        if (backSt) {
          backSt.canvas.hidden = false;
          renderLotusReckoningBack(backSt, layout, realT);
        }
        if (frontSt) {
          frontSt.canvas.hidden = false;
          renderLotusReckoningFront(frontSt, layout, realT);
        }
        return true;
      }

      const layout = resolveTrinityLayout(fx.anchors, cam);

      if (backSt) {
        backSt.canvas.hidden = false;
        renderGrandTrinityBack(backSt, layout, realT);
      }
      if (frontSt) {
        frontSt.canvas.hidden = false;
        renderGrandTrinityFront(frontSt, layout, realT);
      }
      return true;
    },
  };
}
