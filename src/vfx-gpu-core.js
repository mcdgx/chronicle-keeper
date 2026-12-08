// Shared Pure-GPU 240fps+ WebGL2 Pixel-Art VFX Core for Chronicle Keeper & Studio
// Provides bit-exact GLSL math/noise matching core/math.js, inverse-ACES SDR/HDR color calibration,
// tight 480x270 bounding-box vertex shader, and instanced GPU 2D pixel lines, discs, and additive glows.

export const TAU = Math.PI * 2;
export const PIX_W = 480;
export const PIX_H = 270;

export const clamp = (v, lo, hi) => (v < lo ? lo : v > hi ? hi : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const wrap = (x, m) => ((x % m) + m) % m;
export const seg = (t, t0, t1) => clamp((t - t0) / (t1 - t0), 0, 1);
export const smooth = (e0, e1, x) => {
  const t = seg(x, e0, e1);
  return t * t * (3 - 2 * t);
};
export const bump = (t, t0, t1) => (t <= t0 || t >= t1 ? 0 : Math.sin(Math.PI * seg(t, t0, t1)));

export const ease = {
  linear: (t) => t,
  inQuad: (t) => t * t,
  outQuad: (t) => 1 - (1 - t) * (1 - t),
  inOutQuad: (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2),
  inCubic: (t) => t * t * t,
  outCubic: (t) => 1 - Math.pow(1 - t, 3),
  inOutCubic: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
  inQuart: (t) => t * t * t * t,
  outQuart: (t) => 1 - Math.pow(1 - t, 4),
  inExpo: (t) => (t <= 0 ? 0 : Math.pow(2, 10 * t - 10)),
  outExpo: (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t)),
  inSine: (t) => 1 - Math.cos((t * Math.PI) / 2),
  outSine: (t) => Math.sin((t * Math.PI) / 2),
  inOutSine: (t) => -(Math.cos(Math.PI * t) - 1) / 2,
  outBack: (t, s = 1.70158) => (t <= 0 ? 0 : t >= 1 ? 1 : 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2)),
};

export function hash(...ns) {
  let h = 0x9e3779b9;
  for (const n of ns) {
    h = Math.imul(h ^ (n | 0), 0x85ebca6b);
    h ^= h >>> 13;
    h = Math.imul(h, 0xc2b2ae35);
    h ^= h >>> 16;
  }
  return h >>> 0;
}

export const rand = (...ns) => hash(...ns) / 4294967296;

export class Rng {
  constructor(seed = 1) { this.s = seed >>> 0 || 1; }
  next() {
    let t = (this.s = (this.s + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  range(a, b) { return a + (b - a) * this.next(); }
  int(a, b) { return Math.floor(this.range(a, b + 1)); }
  chance(p) { return this.next() < p; }
  sign() { return this.next() < 0.5 ? -1 : 1; }
  pick(list) { return list[Math.floor(this.next() * list.length)]; }
}

export const rng = (...ns) => new Rng(hash(...ns));

export function noise1(x, seed = 0) {
  const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f);
  return lerp(rand(i, seed), rand(i + 1, seed), u) * 2 - 1;
}

export function noise2(x, y, seed = 0) {
  const ix = Math.floor(x), iy = Math.floor(y), fx = x - ix, fy = y - iy;
  const ux = fx * fx * (3 - 2 * fx), uy = fy * fy * (3 - 2 * fy);
  const a = rand(ix, iy, seed), b = rand(ix + 1, iy, seed), c = rand(ix, iy + 1, seed), d = rand(ix + 1, iy + 1, seed);
  return lerp(lerp(a, b, ux), lerp(c, d, ux), uy) * 2 - 1;
}

// ============================================================================
// Exact Inverse-ACES SDR/HDR Calibration (matches compositeAlphaFS acesFilmic(hdr * 1.08))
// ============================================================================
export function invAcesChan(cRaw) {
  const c = clamp(cRaw, 0, 0.945);
  if (c <= 0.0001) return 0;
  const a = 2.51 - 2.43 * c;
  const b = 0.03 - 0.59 * c;
  const d = -0.14 * c;
  const disc = Math.max(0, b * b - 4 * a * d);
  const y = (-b + Math.sqrt(disc)) / (2 * a);
  return y / 1.08;
}

export function hexToRgb01(hex) {
  const n = parseInt(hex.slice(1), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
}

export function mixRgb(a, b, t) {
  return [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
}

export function invAcesRgb(rgb) {
  return [invAcesChan(rgb[0]), invAcesChan(rgb[1]), invAcesChan(rgb[2])];
}

export function scaleRgb(rgb, k) {
  return [rgb[0] * k, rgb[1] * k, rgb[2] * k];
}

export function packRgbArray(colors) {
  // Always pad to 4 floats (vec4) per entry to avoid Android Adreno/Mali uniform vec3[] packing bugs!
  const out = new Float32Array(colors.length * 4);
  for (let i = 0; i < colors.length; i++) {
    out[i * 4 + 0] = colors[i][0];
    out[i * 4 + 1] = colors[i][1];
    out[i * 4 + 2] = colors[i][2];
    out[i * 4 + 3] = 1.0;
  }
  return out;
}

// ============================================================================
// Shared Camera-Pan-Locked Unit Layout Resolver
// ============================================================================
export function resolveUnitLayout(fx, cam = null) {
  const panX = Math.round(cam?.panX ?? 0);
  const panY = Math.round(cam?.panY ?? 0);
  const rawAnchors = fx?.anchors?.length ? fx.anchors : [{ x: fx?.x ?? 120, y: fx?.y ?? 202, midY: 24, boss: false }];
  let sumX = 0, sumY = 0, sumCY = 0;
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  const anchors = rawAnchors.map((a) => {
    const x = a.x - panX;
    const y = a.y - panY;
    const cy = y - (a.midY ?? 24);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
    sumX += x; sumY += y; sumCY += cy;
    return { ...a, x, y, cy, x2: x * 2, y2: y * 2, midY2: cy * 2 };
  });
  const n = anchors.length;
  const sx = (fx?.caster?.x ?? 340) - panX;
  const sy = (fx?.caster?.y ?? 204) - panY;
  return {
    anchors,
    minX, maxX, minY, maxY,
    tx: sumX / n,
    ty: sumY / n,
    tcY: sumCY / n,
    tx2: (sumX / n) * 2,
    ty2: (sumY / n) * 2,
    tcY2: (sumCY / n) * 2,
    sx, sy,
    sx2: sx * 2, sy2: sy * 2,
    seed: fx?.seed ?? 1,
    fx,
    cam,
  };
}

// ============================================================================
// Shared GLSL Snippets (Bit-Exact Port of core/math.js)
// ============================================================================
export const GLSL_NOISE_CORE = `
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
int wrapInt(int i, int p) {
  if (p <= 0) return i;
  int m = i % p;
  return m < 0 ? m + p : m;
}
float tileNoise(float x, float y, int px, int py, int seed) {
  float flx = floor(x);
  float fly = floor(y);
  int ix = int(flx);
  int iy = int(fly);
  float fx = x - flx;
  float fy = y - fly;
  float ux = fx * fx * (3.0 - 2.0 * fx);
  float uy = fy * fy * (3.0 - 2.0 * fy);
  int x0 = wrapInt(ix, px), x1 = wrapInt(ix + 1, px);
  int y0 = wrapInt(iy, py), y1 = wrapInt(iy + 1, py);
  float a = rand3(x0, y0, seed);
  float b = rand3(x1, y0, seed);
  float c = rand3(x0, y1, seed);
  float d = rand3(x1, y1, seed);
  return mix(mix(a, b, ux), mix(c, d, ux), uy) * 2.0 - 1.0;
}
float easeOutCubic(float u) {
  float k = 1.0 - clamp(u, 0.0, 1.0);
  return 1.0 - k * k * k;
}
float easeInOutQuad(float u) {
  float k = clamp(u, 0.0, 1.0);
  return k < 0.5 ? 2.0 * k * k : 1.0 - pow(-2.0 * k + 2.0, 2.0) * 0.5;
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
`;

export const BOX_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_pos;
uniform vec4 u_box; // x0, y0, x1, y1 in 480x270 top-down pixels
void main() {
  vec2 uv = a_pos * 0.5 + 0.5;
  vec2 px = mix(u_box.xy, u_box.zw, uv);
  vec2 ndc = vec2((px.x / 480.0) * 2.0 - 1.0, 1.0 - (px.y / 270.0) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}`;

const CORE_SHADERS = {
  lineVS: `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad;
layout(location = 1) in vec4 a_seg;  // x0, y0, x1, y1 (480x270 px)
layout(location = 2) in vec4 a_col;  // r, g, b, halfThickPx
out vec3 v_col;
void main() {
  v_col = a_col.rgb;
  vec2 p0 = a_seg.xy;
  vec2 p1 = a_seg.zw;
  vec2 d = p1 - p0;
  float len = length(d);
  float ht = max(0.54, a_col.w);
  vec2 px;
  if (len < 0.25) {
    px = p0 + a_quad * ht;
  } else {
    vec2 dir = d / len;
    vec2 nrm = vec2(-dir.y, dir.x);
    vec2 mid = (p0 + p1) * 0.5;
    px = mid + dir * (a_quad.x * (len * 0.5 + 0.5)) + nrm * (a_quad.y * ht);
  }
  vec2 ndc = vec2((px.x / 480.0) * 2.0 - 1.0, 1.0 - (px.y / 270.0) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}`,
  lineFS: `#version 300 es
precision highp float;
in vec3 v_col;
out vec4 fragColor;
void main() {
  fragColor = vec4(v_col, 1.0);
}`,
  discVS: `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad;
layout(location = 1) in vec4 a_geo;  // cx, cy, rx, ry (480x270 px)
layout(location = 2) in vec4 a_col;  // r, g, b, rot
out vec2 v_uv;
out vec3 v_col;
void main() {
  v_uv = a_quad;
  v_col = a_col.rgb;
  float c = cos(a_col.w), s = sin(a_col.w);
  vec2 loc = vec2(a_quad.x * a_geo.z, a_quad.y * a_geo.w);
  vec2 px = a_geo.xy + vec2(loc.x * c - loc.y * s, loc.x * s + loc.y * c);
  vec2 ndc = vec2((px.x / 480.0) * 2.0 - 1.0, 1.0 - (px.y / 270.0) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}`,
  discFS: `#version 300 es
precision highp float;
in vec2 v_uv;
in vec3 v_col;
out vec4 fragColor;
void main() {
  if (dot(v_uv, v_uv) > 1.0) discard;
  fragColor = vec4(v_col, 1.0);
}`,
  glowVS: `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_quad;
layout(location = 1) in vec4 a_posRK; // cx, cy (480x270 px), radius, k
layout(location = 2) in vec3 a_col;   // r, g, b
out vec2 v_uv;
out float v_k;
out vec3 v_col;
void main() {
  v_uv = a_quad;
  v_k = a_posRK.w;
  v_col = a_col;
  vec2 px = a_posRK.xy + a_quad * a_posRK.z;
  vec2 ndc = vec2((px.x / 480.0) * 2.0 - 1.0, 1.0 - (px.y / 270.0) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}`,
  glowFS: `#version 300 es
precision highp float;
in vec2 v_uv;
in float v_k;
in vec3 v_col;
out vec4 fragColor;
void main() {
  float d = length(v_uv);
  if (d >= 1.0) discard;
  float f = 1.0 - d;
  float inten = f * f * v_k;
  if (inten < 0.004) discard;
  fragColor = vec4(v_col * inten, 0.0);
}`,
  triVS: `#version 300 es
precision highp float;
layout(location = 0) in vec2 a_pos;
layout(location = 1) in vec3 a_col;
out vec3 v_col;
void main() {
  v_col = a_col;
  vec2 ndc = vec2((a_pos.x / 480.0) * 2.0 - 1.0, 1.0 - (a_pos.y / 270.0) * 2.0);
  gl_Position = vec4(ndc, 0.0, 1.0);
}`,
  triFS: `#version 300 es
precision highp float;
in vec3 v_col;
out vec4 fragColor;
void main() {
  fragColor = vec4(v_col, 1.0);
}`,
};

const MAX_LINES = 1024;
const MAX_DISCS = 512;
const MAX_GLOWS = 384;
const MAX_TRIS = 1536;

function getCoreGpu(st, passes) {
  let res = st.customRes.coreGpu2d;
  if (res) return res;
  const { gl } = st;
  const progs = {
    line: passes.getOrCreateProgram(st, 'coreLine2d', CORE_SHADERS.lineVS, CORE_SHADERS.lineFS),
    disc: passes.getOrCreateProgram(st, 'coreDisc2d', CORE_SHADERS.discVS, CORE_SHADERS.discFS),
    glow: passes.getOrCreateProgram(st, 'coreGlow2d', CORE_SHADERS.glowVS, CORE_SHADERS.glowFS),
    tri: passes.getOrCreateProgram(st, 'coreTri2d', CORE_SHADERS.triVS, CORE_SHADERS.triFS),
  };
  const quadBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, 1, 1, -1, -1, 1, 1, -1, 1]), gl.STATIC_DRAW);

  const makeInst = (maxCount, floatsPer, sizes) => {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, quadBuf);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    const data = new Float32Array(maxCount * floatsPer);
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
    const stride = floatsPer * 4;
    let off = 0;
    for (let i = 0; i < sizes.length; i++) {
      gl.enableVertexAttribArray(i + 1);
      gl.vertexAttribPointer(i + 1, sizes[i], gl.FLOAT, false, stride, off);
      gl.vertexAttribDivisor(i + 1, 1);
      off += sizes[i] * 4;
    }
    gl.bindVertexArray(null);
    return { vao, buf, data, maxCount, floatsPer };
  };

  const triVao = gl.createVertexArray();
  gl.bindVertexArray(triVao);
  const triData = new Float32Array(MAX_TRIS * 3 * 5);
  const triBuf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, triBuf);
  gl.bufferData(gl.ARRAY_BUFFER, triData.byteLength, gl.DYNAMIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 20, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 3, gl.FLOAT, false, 20, 8);
  gl.bindVertexArray(null);

  res = {
    progs,
    quadBuf,
    lineInst: makeInst(MAX_LINES, 8, [4, 4]),
    discInst: makeInst(MAX_DISCS, 8, [4, 4]),
    glowInst: makeInst(MAX_GLOWS, 7, [4, 3]),
    triInst: { vao: triVao, buf: triBuf, data: triData, maxCount: MAX_TRIS },
  };
  st.customRes.coreGpu2d = res;
  return res;
}

export class GpuDraw2D {
  constructor(st, passes, originX, originY, clip = [-240, 240, -240, 120]) {
    this.st = st;
    this.gl = st.gl;
    this.gpu = getCoreGpu(st, passes);
    this.ox = originX;
    this.oy = originY;
    this.clip = clip;
    this.lineCount = 0;
    this.discCount = 0;
    this.glowCount = 0;
    this.triCount = 0;
  }

  inClip(x, y, margin = 2) {
    return x >= this.clip[0] + margin && x <= this.clip[1] - margin &&
           y >= this.clip[2] + margin && y <= this.clip[3] - margin;
  }

  addLine(x0, y0, x1, y1, col, halfThick = 0.56) {
    const inst = this.gpu.lineInst;
    if (this.lineCount >= inst.maxCount) this.flushLines();
    const b = this.lineCount * 8;
    const d = inst.data;
    d[b + 0] = this.ox + x0;
    d[b + 1] = this.oy + y0;
    d[b + 2] = this.ox + x1;
    d[b + 3] = this.oy + y1;
    d[b + 4] = col[0];
    d[b + 5] = col[1];
    d[b + 6] = col[2];
    d[b + 7] = halfThick;
    this.lineCount++;
  }

  addPx(x, y, col) {
    const rx = Math.round(x);
    const ry = Math.round(y);
    if (!this.inClip(rx, ry, 0)) return;
    this.addLine(rx, ry, rx, ry, col, 0.52);
  }

  addDisc(cx, cy, rx, ry, col, rot = 0) {
    if (rx < 0.35 || ry < 0.35) return;
    const inst = this.gpu.discInst;
    if (this.discCount >= inst.maxCount) this.flushDiscs();
    const b = this.discCount * 8;
    const d = inst.data;
    d[b + 0] = this.ox + cx;
    d[b + 1] = this.oy + cy;
    d[b + 2] = rx;
    d[b + 3] = ry;
    d[b + 4] = col[0];
    d[b + 5] = col[1];
    d[b + 6] = col[2];
    d[b + 7] = rot;
    this.discCount++;
  }

  addGlow(x, y, radius, col, k) {
    if (radius < 1 || k <= 0.004) return;
    const inst = this.gpu.glowInst;
    if (this.glowCount >= inst.maxCount) this.flushGlows();
    const b = this.glowCount * 7;
    const d = inst.data;
    d[b + 0] = this.ox + x;
    d[b + 1] = this.oy + y;
    d[b + 2] = radius;
    d[b + 3] = k;
    d[b + 4] = col[0];
    d[b + 5] = col[1];
    d[b + 6] = col[2];
    this.glowCount++;
  }

  flushDiscs() {
    if (!this.discCount) return;
    const { gl, gpu } = this;
    const inst = gpu.discInst;
    const p = gpu.progs.disc;
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(p.prog);
    gl.bindVertexArray(inst.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst.data.subarray(0, this.discCount * 8));
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.discCount);
    gl.bindVertexArray(null);
    this.discCount = 0;
  }

  flushLines() {
    if (!this.lineCount) return;
    const { gl, gpu } = this;
    const inst = gpu.lineInst;
    const p = gpu.progs.line;
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(p.prog);
    gl.bindVertexArray(inst.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst.data.subarray(0, this.lineCount * 8));
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.lineCount);
    gl.bindVertexArray(null);
    this.lineCount = 0;
  }

  flushGlows() {
    if (!this.glowCount) return;
    const { gl, gpu } = this;
    const inst = gpu.glowInst;
    const p = gpu.progs.glow;
    gl.blendFuncSeparate(gl.ONE, gl.ONE, gl.ZERO, gl.ONE);
    gl.useProgram(p.prog);
    gl.bindVertexArray(inst.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst.data.subarray(0, this.glowCount * 7));
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.glowCount);
    gl.bindVertexArray(null);
    this.glowCount = 0;
  }

  addTri(x0, y0, x1, y1, x2, y2, col) {
    const inst = this.gpu.triInst;
    if (this.triCount >= inst.maxCount) this.flushTris();
    const b = this.triCount * 15;
    const d = inst.data;
    const ox = this.ox, oy = this.oy, r = col[0], g = col[1], bl = col[2];
    d[b + 0] = ox + x0; d[b + 1] = oy + y0; d[b + 2] = r; d[b + 3] = g; d[b + 4] = bl;
    d[b + 5] = ox + x1; d[b + 6] = oy + y1; d[b + 7] = r; d[b + 8] = g; d[b + 9] = bl;
    d[b + 10] = ox + x2; d[b + 11] = oy + y2; d[b + 12] = r; d[b + 13] = g; d[b + 14] = bl;
    this.triCount++;
  }

  line(x0, y0, x1, y1, col, halfThick = 0.56) { this.addLine(x0, y0, x1, y1, col, halfThick); }
  px(x, y, col) { this.addPx(x, y, col); }
  disc(cx, cy, rx, ry, col, rot = 0) {
    if (Array.isArray(ry)) this.addDisc(cx, cy, rx, rx, ry, col ?? 0);
    else this.addDisc(cx, cy, rx, ry, col, rot);
  }
  glow(x, y, radius, col, k) { this.addGlow(x, y, radius, col, k); }
  tri(x0, y0, x1, y1, x2, y2, col) { this.addTri(x0, y0, x1, y1, x2, y2, col); }

  flushTris() {
    if (!this.triCount) return;
    const { gl, gpu } = this;
    const inst = gpu.triInst;
    const p = gpu.progs.tri;
    gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(p.prog);
    gl.bindVertexArray(inst.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, inst.buf);
    gl.bufferSubData(gl.ARRAY_BUFFER, 0, inst.data.subarray(0, this.triCount * 15));
    gl.drawArrays(gl.TRIANGLES, 0, this.triCount * 3);
    gl.bindVertexArray(null);
    this.triCount = 0;
  }

  flushAll() {
    this.flushTris();
    this.flushDiscs();
    this.flushLines();
    this.flushGlows();
  }
}
