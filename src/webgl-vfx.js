// WebGL2 HDR Volumetric VFX Overlay Engine for Chronicle Keeper & Studio
import { GAME_TIME_SCALE } from './data.js';

const W = 960;
const H = 540;
const CAM_DIST = 900.0;

export const WEBGL_VFX_META = {
  'grand-trinity': {
    id: 'grand-trinity',
    name: 'Grand Trinity',
    duration: 4.40,
    side: 'enemy',
  },
};

export const isWebglVfx = (name) => Boolean(name && Object.hasOwn(WEBGL_VFX_META, name));
export const getWebglVfxDuration = (name) => WEBGL_VFX_META[name]?.duration ?? 0;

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
  float revealEdge = u_reveal * 1.25 - r * 0.92 + (n - 0.5) * 0.22;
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
  } else {
    float ax = abs(p.x), ay = abs(p.y);
    float core = exp(-length(p) * 4.8);
    float spike = exp(-ax * 8.5) * exp(-ay * 1.8) + exp(-ay * 8.5) * exp(-ax * 1.8);
    inten = (core + spike * 0.9) * smoothstep(1.0, 0.2, length(p));
    col = mix(v_color, vec3(3.2, 3.5, 4.0), smoothstep(0.4, 1.0, inten));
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

export function getWebglVfxLighting(effect, realT) {
  if (!effect || effect.name !== 'grand-trinity') return null;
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
    const sh = gl.createShader(type);
    gl.shaderSource(sh, src);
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
      u[cleanName] = gl.getUniformLocation(p, cleanName);
    }
    return { prog: p, u };
  };

  const progs = {
    fissure: makeProgram(SHADERS.quadVS, SHADERS.fissureFS),
    circle: makeProgram(SHADERS.magicCircleVS, SHADERS.magicCircleFS),
    smoke: makeProgram(SHADERS.volQuadVS, SHADERS.smokeFS),
    fire: makeProgram(SHADERS.volQuadVS, SHADERS.fireFS),
    ice: makeProgram(SHADERS.iceVS, SHADERS.iceFS),
    bolt: makeProgram(SHADERS.boltVS, SHADERS.boltFS),
    particle: makeProgram(SHADERS.particleVS, SHADERS.particleFS),
    starburst: makeProgram(SHADERS.volQuadVS, SHADERS.starburstFS),
    shockRing: makeProgram(SHADERS.volQuadVS, SHADERS.shockRingFS),
    bright: makeProgram(SHADERS.quadVS, SHADERS.brightFS),
    kawaseDown: makeProgram(SHADERS.quadVS, SHADERS.kawaseDownFS),
    kawaseUp: makeProgram(SHADERS.quadVS, SHADERS.kawaseUpFS),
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
    cleared: false,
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

function drawMagicCircle(st, sx, sy, zOff, rx, ry, rz, radius, rotOuter, rotInner, reveal, alpha, outerCol, innerCol, nodeCol, pulse = 0) {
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

function runBloomAndComposite(st, bloomWideStrength, bloomTightStrength) {
  const { gl, progs, fbos, quadVAO } = st;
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
    gl.uniform1f(p.u.u_thresh, 0.82);
    gl.uniform1f(p.u.u_knee, 0.42);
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
    gl.uniform1f(p.u.u_bloomWide, bloomWideStrength);
    gl.uniform1f(p.u.u_bloomTight, bloomTightStrength);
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
    setTextures({ noiseImg: nImg, circleImg: cImg } = {}) {
      if (nImg) curNoise = nImg;
      if (cImg) curCircle = cImg;
      syncTextures();
    },
    clear() {
      clearState(backSt);
      clearState(frontSt);
    },
    render(effects, battleNow, cam = null) {
      const active = effects?.filter((fx) => {
        if (!fx?.webglVfx) return false;
        const realT = (battleNow - fx.start) / GAME_TIME_SCALE;
        const dur = getWebglVfxDuration(fx.name);
        return realT >= 0 && realT < dur;
      }) ?? [];

      if (!active.length || !curNoise || !curCircle) {
        clearState(backSt);
        clearState(frontSt);
        return false;
      }
      syncTextures();

      // Render active WebGL2 effects (currently Grand Trinity)
      const fx = active[0];
      const realT = (battleNow - fx.start) / GAME_TIME_SCALE;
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
