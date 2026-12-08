// Pure-GPU 1:1 Faithful WebGL2 Holy Radiance, Aegis Paladin, Sanctuary Healing & Spring Mist Engine
// Covers all 5 remaining Holy/Healing/Water skills + 2 auras + 6 hit/heal bursts + 5 after-effects (18 FX):
//   aegis-bastion-aoe, glimmer-ray-beam, renewal-chalice, mend-dew-drop, spring-mist-veil,
//   buff-aegis, buff-regen,
//   hit-holy-flare, hit-holy-feathers, heal-burst-bloom, heal-burst-starlight, heal-burst-ribbon, heal-burst-dew,
//   after-halo-embers, after-benediction-rise, after-petal-settle, after-dew-drift, after-drip-settle
// 100% Mobile-Safe WebGL2: precision highp int; + uniform vec4 arrays + gl.uniform4fv (zero vec3[]!).

import {
  TAU, clamp, lerp, wrap, seg, smooth, ease, rng,
  hexToRgb01, mixRgb, invAcesRgb, scaleRgb, packRgbArray,
  resolveUnitLayout, GLSL_NOISE_CORE, BOX_VS, GpuDraw2D,
} from './vfx-gpu-core.js';

function makeRamp(hexList, boosts = [2.75, 2.15, 1.62, 1.24]) {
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
    flat: packRgbArray(C),
    glowHi: scaleRgb(raw[1], 2.30),
    glowMid: scaleRgb(mixRgb(raw[3], raw[4], 0.5), 1.80),
    glowLo: scaleRgb(mixRgb(raw[5], raw[6], 0.5), 1.36),
  };
}

const HOLY_PAL = makeRamp(['#fffef8', '#fff4c4', '#ffe078', '#f8be3a', '#e2961c', '#be6e10', '#8e4a0c', '#5e2e0a', '#3a1c08']);
const AEGIS_PAL = makeRamp(['#ffffff', '#f0f5ff', '#dce4ff', '#bac0ff', '#9694ff', '#7670ea', '#5a52d0', '#423aa8', '#2e2882']);
const HEAL_PAL = makeRamp(['#f6fff9', '#ccffe2', '#8cf6c0', '#50e29a', '#28c67c', '#18a264', '#127d50', '#0e5b3c', '#0a3d2a']);
const SPRING_PAL = makeRamp(['#ffffff', '#e2fffc', '#b4faf3', '#7ceee9', '#4ad8df', '#2ab8d2', '#1c96bc', '#14749c', '#0e5478']);

const HOLY_HEAL_FS = `#version 300 es
precision highp float;
precision highp int;
out vec4 fragColor;

uniform vec2 u_origin;
uniform int u_mode;
// 0=bastionFloorGrid, 1=rampartHexPanel, 2=bastionOctWave, 3=haloRing, 4=cathedralShaft,
// 5=mistOrPool(additive), 6=harmonicArc, 7=chaliceHeart, 8=lotusFloorSeal, 9=luminousDewdrop,
// 10=causticSpringPool(additive), 11=springSurfArc
uniform float u_time;
uniform int u_seed;
uniform vec4 u_p0;
uniform vec4 u_p1;
uniform vec4 u_C[9];
uniform vec4 u_G[9];
uniform vec3 u_glowHi;
uniform vec3 u_glowMid;
uniform vec3 u_glowLo;
${GLSL_NOISE_CORE}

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
vec3 colC(int i) { return i<=0?u_C[0].rgb:i==1?u_C[1].rgb:i==2?u_C[2].rgb:i==3?u_C[3].rgb:i==4?u_C[4].rgb:i==5?u_C[5].rgb:i==6?u_C[6].rgb:i==7?u_C[7].rgb:u_C[8].rgb; }
vec3 colG(int i) { return i<=0?u_G[0].rgb:i==1?u_G[1].rgb:i==2?u_G[2].rgb:i==3?u_G[3].rgb:i==4?u_G[4].rgb:i==5?u_G[5].rgb:i==6?u_G[6].rgb:i==7?u_G[7].rgb:u_G[8].rgb; }

float silkyWave(float x, float y, float t, int seed, float freq, float speed) {
  float sx = x * freq, sy = (y + t * speed) * freq;
  float wx = noise2(sx * 0.8 + 4.1, sy * 0.8 - t * 0.7, seed + 13) * 1.1;
  float n1 = noise2(sx + wx, sy, seed + 47);
  float n2 = noise2((sx + wx * 0.6) * 1.9, sy * 1.9 - t * 1.1, seed + 89);
  return clamp(0.5 + 0.34 * n1 + 0.16 * n2, 0.0, 1.0);
}

void main() {
  vec2 pix = vec2(floor(gl_FragCoord.x * 0.5), 269.0 - floor(gl_FragCoord.y * 0.5));
  if (pix.x < 2.0 || pix.x > 477.0 || pix.y < 2.0 || pix.y > 267.0) discard;
  vec2 p = pix - u_origin;
  float x = p.x, y = p.y, t = u_time;

  if (u_mode == 0) {
    float nx = (x - u_p0.x) / max(4.0, u_p0.z), ny = (y - u_p0.y) / max(2.0, u_p0.w);
    float oct = max(max(abs(nx), abs(ny)), (abs(nx) + abs(ny)) * 0.72);
    if (oct > 1.08) discard;
    float rim = exp(-pow((oct - 0.94) / 0.075, 2.0));
    float inner = exp(-pow((oct - 0.56) / 0.065, 2.0));
    float gx = abs(fract(nx * 3.5 + 10.0) - 0.5), gy = abs(fract(ny * 3.5 + 10.0) - 0.5);
    float lat = smoothstep(0.38, 0.49, max(gx, gy)) * smoothstep(0.98, 0.25, oct);
    float pulse = 0.78 + 0.22 * sin(oct * 10.0 - t * 9.0 + float(u_seed));
    float sig = max(rim * 0.92, max(inner * 0.64, lat * 0.46)) * pulse * u_p1.x;
    if (sig < 0.14) discard;
    if (sig < 0.34) { fragColor = vec4(u_glowMid * (sig * 0.55), 0.0); return; }
    fragColor = vec4(colC(rampIdx(clamp(sig * 0.88, 0.24, 0.88))) + u_glowHi * (0.16 * sig), 1.0);
    return;
  }
  if (u_mode == 1) {
    float dx = x - u_p0.x, dy = y - u_p0.y;
    float ax = abs(dx) / max(4.0, u_p0.z), ay = abs(dy) / max(4.0, u_p0.w);
    float sdf = max(max(ax - 1.0, ay - 1.0), ax * 0.72 + ay * 0.72 - 1.18);
    if (sdf > 0.18) discard;
    float fade = u_p1.x, sheen = u_p1.y, lockF = u_p1.z;
    if (sdf > 0.0) { float f = clamp(1.0 - sdf / 0.18, 0.0, 1.0); fragColor = vec4(u_glowMid * (f * f * (0.22 + 0.20 * lockF) * fade), 0.0); return; }
    float edge = -sdf;
    bool isRim = edge < 0.14, isInner = abs(edge - 0.28) < 0.04;
    float crest = clamp(max(exp(-pow(dx / 1.5, 2.0)) * smoothstep(0.75, 0.15, ay), exp(-pow((dy + u_p0.w * 0.14) / 1.5, 2.0)) * smoothstep(0.65, 0.12, ax)), 0.0, 1.0);
    float silk = silkyWave(dx, dy, t, u_seed, 0.075, 36.0);
    float solidSig = max(isRim ? 0.78 : 0.0, max(isInner ? 0.44 : 0.0, max(crest > 0.55 ? crest * 0.66 : 0.0, sheen * 0.86)));
    if (solidSig < 0.38) { fragColor = vec4((silk > 0.54 ? u_glowHi : u_glowMid) * ((0.14 + 0.12 * silk + 0.16 * sheen + 0.12 * lockF) * fade), 0.0); return; }
    float lum = clamp(((isRim ? 0.54 + 0.18 * silk : 0.34 + 0.24 * solidSig + 0.12 * silk) + sheen * 0.34 + lockF * 0.16) * fade, 0.0, 0.96);
    if (lum < 0.22) { fragColor = vec4(u_glowMid * (lum * 0.55), 0.0); return; }
    int idx = rampIdx(lum);
    fragColor = vec4(colC(idx) + u_glowHi * ((idx <= 2 ? 0.22 : 0.10) * fade), 1.0);
    return;
  }
  if (u_mode == 2) {
    float nx = (x - u_p0.x) / max(4.0, u_p0.z), ny = (y - u_p0.y) / max(4.0, u_p0.w);
    float oct = max(max(abs(nx), abs(ny)), (abs(nx) + abs(ny)) * 0.72);
    float band = abs(oct - 1.0);
    if (band > 0.095) discard;
    float f = clamp(1.0 - band / 0.095, 0.0, 1.0);
    float lum = f * f * u_p1.x * 0.78;
    if (lum < 0.20) { fragColor = vec4(u_glowMid * (lum * 0.62), 0.0); return; }
    fragColor = vec4(colC(rampIdx(clamp(lum, 0.24, 0.84))) + u_glowHi * (0.18 * lum), 1.0);
    return;
  }
  if (u_mode == 3) {
    float rx = max(4.0, u_p0.z), ry = max(2.0, u_p0.w);
    float nx = (x - u_p0.x) / rx, ny = (y - u_p0.y) / ry;
    float r = length(vec2(nx, ny));
    if (r > 1.24 || r < 0.34) discard;
    float ang = atan(ny, nx) - u_p1.x;
    if (u_p1.z > 0.02 && (0.5 + 0.5 * noise2(cos(ang) * 3.0, sin(ang) * 3.0, u_seed + 53)) < u_p1.z * 1.15) discard;
    float notch = 0.84 + 0.16 * cos(ang * 12.0);
    float dOut = abs(r - 0.96), dIn = abs(r - 0.62);
    float sig = max(exp(-pow(dOut / 0.10, 2.0)) * notch, max(u_p1.w > 0.5 ? exp(-pow(dIn / 0.075, 2.0)) * 0.78 : 0.0, pow(max(0.0, cos(ang * 2.0)), 14.0) * exp(-pow(dOut / 0.18, 2.0)) * 0.65)) * u_p1.y;
    if (sig < 0.16) discard;
    if (sig < 0.34) { fragColor = vec4(u_glowMid * (sig * 0.65), 0.0); return; }
    fragColor = vec4(colC(rampIdx(clamp(sig, 0.24, 0.96))) + u_glowHi * (0.22 * sig), 1.0);
    return;
  }
  if (u_mode == 4) {
    float haloY = u_p0.x, dropY = u_p0.y, halfW = u_p0.z, power = u_p0.w;
    if (y < haloY || y > dropY) discard;
    float vNorm = (y - haloY) / max(8.0, dropY - haloY);
    float localHW = halfW * (0.76 + 0.42 * vNorm * vNorm);
    float ax = abs(x) / max(1.5, localHW);
    if (ax > 1.38) discard;
    float silk = silkyWave(x * 1.4, y, t, u_seed + 23, 0.075, -135.0);
    float h = clamp((exp(-ax * ax * 3.4) * 0.72 + clamp(1.18 - ax, 0.0, 1.0) * (0.52 + 0.52 * silk) * 0.54) * power * smoothstep(0.0, 0.08, vNorm) * smoothstep(1.0, 0.90, vNorm), 0.0, 0.99);
    if (h < 0.12) discard;
    if (h < 0.26) { fragColor = vec4(u_glowMid * (h * 0.85), 0.0); return; }
    fragColor = vec4(colC(rampIdx(h)) + u_glowHi * (0.28 * h * power), 1.0);
    return;
  }
  if (u_mode == 5) {
    float nx = (x - u_p0.x) / max(4.0, u_p0.z), ny = (y - u_p0.y) / max(3.0, u_p0.w);
    float d2 = nx * nx + ny * ny;
    if (d2 >= 1.0) discard;
    float f = 1.0 - sqrt(d2);
    float n1 = noise2(x * 0.06 - t * 0.7, y * 0.065 + t * 1.1, u_seed + 13);
    float n2 = noise2(x * 0.12 + t * 0.9, y * 0.11 - t * 0.6, u_seed + 41);
    float wisp = clamp(0.50 + 0.32 * n1 + 0.18 * n2, 0.0, 1.0);
    float k = f * f * (0.32 + 0.72 * wisp) * u_p1.x;
    if (k < 0.012) discard;
    vec3 col = mix(wisp > 0.62 ? u_glowHi : u_glowMid, u_G[2].rgb, u_p1.y * 0.45);
    fragColor = vec4(col * k, 0.0);
    return;
  }
  if (u_mode == 6) {
    float dx = x - u_p0.x, dy = y - u_p0.y, r = length(vec2(dx, dy)), rad = u_p0.z, mt = u_p0.w;
    if (r < rad - mt * 1.35 || r > rad + mt * 1.35) discard;
    float ang = atan(dy, dx), span = max(0.05, u_p1.y - u_p1.x);
    float diff = mod(ang - u_p1.x + 6.2831853 * 4.0, 6.2831853);
    if (diff > span) discard;
    float taper = sin((diff / span) * 3.14159265);
    float d = abs(r - rad) / max(0.6, mt * (0.25 + 0.75 * taper));
    if (d > 1.05) discard;
    float energy = exp(-d * d * 2.5) * (0.42 + 0.58 * taper) * u_p1.z;
    if (energy < 0.16) discard;
    bool isGold = u_p1.w > 0.5 ? (d < 0.58) : (d < 0.34 && taper > 0.65);
    int idx = rampIdx(clamp(0.24 + energy * 0.72, 0.22, 0.95));
    fragColor = vec4((isGold ? colG(idx) : colC(idx)) + (isGold ? u_G[1].rgb : u_glowHi) * (0.24 * energy), 1.0);
    return;
  }
  if (u_mode == 7) {
    float dx = x - u_p0.x, dy = y - u_p0.y, r = length(vec2(dx, dy)), rad = max(2.0, u_p0.z);
    if (r > rad * 1.48) discard;
    float rn = r / rad, ang = atan(dy, dx) - u_p0.w;
    float outerS = 0.86 + 0.38 * pow(abs(cos(ang * 2.0)), 2.2);
    float innerS = 0.44 + 0.26 * pow(abs(sin(ang * 2.0 + u_p0.w * 2.0)), 2.0);
    float rimOut = exp(-pow(rn - outerS, 2.0) * 95.0) * 0.86;
    float rimIn = exp(-pow(rn - innerS, 2.0) * 85.0) * 0.82;
    float heart = exp(-rn * rn * 10.5) * (0.86 + 0.20 * u_p1.x);
    float energy = max(rimOut, max(rimIn, heart)) * u_p1.y;
    if (energy < 0.18) {
      float wash = pow(clamp(1.0 - rn / 1.4, 0.0, 1.0), 2.0) * 0.22 * u_p1.y;
      if (wash < 0.015) discard;
      fragColor = vec4((rn < 0.45 ? u_G[2].rgb : u_glowMid) * wash, 0.0);
      return;
    }
    bool isGold = heart > 0.36 || (rimIn > rimOut && rimIn > 0.38);
    int idx = rampIdx(clamp(energy * (0.88 + 0.12 * u_p1.x), 0.22, 0.96));
    fragColor = vec4((isGold ? colG(idx) : colC(idx)) + (isGold ? u_G[1].rgb : u_glowHi) * (0.26 * energy), 1.0);
    return;
  }
  if (u_mode == 8) {
    float rx = max(6.0, u_p0.z * easeOutCubic(u_p1.y)), ry = max(3.0, u_p0.w * easeOutCubic(u_p1.y));
    float nx = (x - u_p0.x) / rx, ny = (y - u_p0.y) / ry, r = length(vec2(nx, ny));
    if (r > 1.16) discard;
    float ang = atan(ny, nx) - u_p1.x;
    float petalR = 0.66 + 0.34 * pow(abs(cos(ang * 4.0)), 1.35);
    float pBand = exp(-pow(abs(r - petalR) / 0.095, 2.0)) * 0.92;
    float rBand = exp(-pow(abs(r - 0.96) / 0.075, 2.0)) * 0.80;
    float iBand = exp(-pow(abs(r - 0.38) / 0.08, 2.0)) * 0.72;
    float sig = max(pBand, max(rBand, iBand)) * u_p1.z;
    if (sig < 0.16) discard;
    if (sig < 0.34) { fragColor = vec4(u_glowMid * (sig * 0.62), 0.0); return; }
    bool isGold = iBand > pBand || rBand > pBand * 0.95;
    int idx = rampIdx(clamp(sig, 0.22, 0.94));
    fragColor = vec4((isGold ? colG(idx) : colC(idx)) + (isGold ? u_G[1].rgb : u_glowHi) * (0.22 * sig), 1.0);
    return;
  }
  if (u_mode == 9) {
    float ny = (y - u_p0.y) / max(2.0, u_p0.w);
    if (ny < -1.0 || ny > 1.0) discard;
    float u = (ny + 1.0) * 0.5;
    float halfW = u_p0.z * sin(pow(u, 0.65) * 3.14159265) * (0.42 + 0.68 * u);
    float dx = x - u_p0.x;
    if (abs(dx) > halfW) discard;
    float coreD = length(vec2(dx / max(0.5, halfW) + 0.22, (ny - 0.25) * 0.9));
    bool isGold = coreD < 0.42;
    int idx = rampIdx(clamp((0.96 - coreD * 0.58) * (0.68 + 0.34 * u_p1.x), 0.24, 1.0));
    fragColor = vec4((isGold ? colG(idx) : colC(idx)) + (isGold ? u_G[1].rgb : u_glowHi) * (0.28 * u_p1.x), 1.0);
    return;
  }
  if (u_mode == 10) {
    float nx = (x - u_p0.x) / max(4.0, u_p0.z), ny = (y - u_p0.y) / max(2.0, u_p0.w);
    float d2 = nx * nx + ny * ny;
    if (d2 >= 1.0) discard;
    float f = 1.0 - sqrt(d2);
    float sx = x * 0.075 + t * 1.1, sy = y * 0.19;
    float n1 = noise2(sx, sy + sin(t * 1.4 + sx * 0.5) * 0.4, u_seed + 29);
    float n2 = noise2(sx * 1.8 - t * 1.1, sy * 1.8 + 4.1, u_seed + 71);
    float web = pow(clamp(1.0 - abs(n1 * 0.65 + n2 * 0.35), 0.0, 1.0), 2.8);
    float k = clamp(f * f * (0.28 + 0.84 * web) * u_p1.x, 0.0, 0.46);
    if (k < 0.015) discard;
    fragColor = vec4((web > 0.60 ? u_glowHi : web > 0.28 ? u_glowMid : u_glowLo) * k, 0.0);
    return;
  }
  if (u_mode == 11) {
    float rx = max(4.0, u_p0.z), ry = max(2.0, u_p0.w);
    float dx = (x - u_p0.x) / rx, dy = (y - u_p0.y) / ry, r = length(vec2(dx, dy));
    float relMax = u_p1.w / max(6.0, (rx + ry) * 0.5), dist = abs(r - 1.0);
    if (dist > relMax * 1.4) discard;
    float ang = atan(dy, dx);
    float da = mod(ang - u_p1.x + 3.14159265 * 5.0, 6.2831853) - 3.14159265;
    if (abs(da) > u_p1.y) discard;
    float taper = cos((da / max(0.05, u_p1.y)) * 1.5707963);
    float d = dist / max(0.012, relMax * (0.28 + 0.72 * taper));
    if (d > 1.05) discard;
    float lum = clamp((0.36 + 0.62 * exp(-d * d * 2.4) * taper) * u_p1.z, 0.16, 0.98);
    fragColor = vec4(colC(rampIdx(lum)) + u_glowHi * (0.22 * lum), 1.0);
    return;
  }
  discard;
}`;

class HolyHealBatch {
  constructor(st, passes, ox, oy, pal) {
    this.st = st; this.gl = st.gl; this.ox = ox; this.oy = oy; this.pal = pal;
    this.d2 = new GpuDraw2D(st, passes, ox, oy);
    this.prog = passes.getOrCreateProgram(st, 'holyHealGpuFieldV2', BOX_VS, HOLY_HEAL_FS);
  }
  _field(mode, x0, y0, x1, y1, t, seed, p0, p1, additive = false) {
    if (x1 <= x0 || y1 <= y0) return;
    this.d2.flushAll();
    const { gl, st, prog, pal } = this;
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
    gl.uniform4fv(prog.u.u_C, pal.flat);
    gl.uniform4fv(prog.u.u_G, HOLY_PAL.flat);
    gl.uniform3fv(prog.u.u_glowHi, pal.glowHi);
    gl.uniform3fv(prog.u.u_glowMid, pal.glowMid);
    gl.uniform3fv(prog.u.u_glowLo, pal.glowLo);
    gl.bindVertexArray(st.quadVAO);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }
  ribbon(pts, width, fade, useGold = false) {
    if (fade <= 0.04 || pts.length < 2) return;
    const R = useGold ? HOLY_PAL.C : this.pal.C;
    const n = pts.length - 1;
    for (let i = 0; i < n; i++) {
      const f = (i + 0.5) / n, tap = Math.sin(f * Math.PI);
      const hw = Math.max(0.58, width * 0.5 * (0.28 + 0.72 * tap));
      const a = pts[i], b = pts[i + 1];
      this.d2.line(a[0], a[1], b[0], b[1], tap > 0.55 ? R[1] : R[3], hw);
      if (hw > 0.85) this.d2.line(a[0], a[1], b[0], b[1], R[0], hw * 0.40);
      if (i % 4 === 0 && tap > 0.38) this.d2.glow(a[0], a[1], width * 3.0, useGold ? HOLY_PAL.glowHi : this.pal.glowHi, 0.22 * fade * tap);
    }
  }
  flare(cx, cy, armX, armY, inten, rot = 0) {
    if (inten <= 0.05) return;
    const R = this.pal.C, c0 = Math.cos(rot), s0 = Math.sin(rot);
    this.d2.glow(cx, cy, Math.max(armX, armY) * 0.9, this.pal.glowHi, 0.42 * inten);
    this.d2.glow(cx, cy, Math.max(armX, armY) * 1.35, this.pal.glowMid, 0.24 * inten);
    this.d2.line(cx - armX * c0, cy - armX * s0, cx + armX * c0, cy + armX * s0, R[0], 0.85);
    this.d2.line(cx + armY * s0, cy - armY * c0, cx - armY * s0, cy + armY * c0, R[1], 0.72);
    const d = Math.min(armX, armY) * 0.45;
    this.d2.line(cx - d, cy - d, cx + d, cy + d, R[2], 0.55);
    this.d2.line(cx - d, cy + d, cx + d, cy - d, R[2], 0.55);
  }
  mote(x, y, vx, vy, env, kind, twinkle = 1, useGold = false) {
    if (env <= 0.04) return;
    const R = useGold ? HOLY_PAL.C : this.pal.C, gCol = useGold ? HOLY_PAL.glowHi : this.pal.glowHi;
    const k = clamp(env * twinkle, 0, 1);
    if (kind === 'plus' && k > 0.18) {
      const arm = 2.0 + 1.6 * k;
      this.d2.line(x - arm, y, x + arm, y, R[0], 0.62);
      this.d2.line(x, y - arm, x, y + arm, R[0], 0.62);
      this.d2.glow(x, y, arm * 2.4, gCol, 0.26 * k);
    } else if (kind === 'star' && k > 0.18) {
      const arm = 1.6 + 2.2 * k;
      this.d2.line(x - arm, y, x + arm, y, R[0], 0.55);
      this.d2.line(x, y - arm, x, y + arm, R[1], 0.55);
      this.d2.glow(x, y, arm * 2.2, gCol, 0.26 * k);
    } else {
      const spd = Math.hypot(vx, vy);
      if (spd > 38) {
        const len = clamp(spd * 0.04, 1.8, 5.5) * k;
        this.d2.line(x, y, x - (vx / spd) * len, y - (vy / spd) * len, k > 0.55 ? R[1] : R[3], 0.55);
      } else this.d2.px(x, y, k > 0.58 ? R[0] : R[2]);
      if (k > 0.42) this.d2.glow(x, y, 4.5, gCol, 0.22 * k);
    }
  }
  petal(x, y, ang, spin, len, wid, env, useGold = false) {
    if (env <= 0.05) return;
    const R = useGold ? HOLY_PAL.C : this.pal.C, ux = Math.cos(ang), uy = Math.sin(ang);
    const hl = len * 0.5 * (0.6 + 0.4 * env), hw = Math.max(0.7, wid * 0.48 * (0.35 + 0.65 * Math.abs(Math.cos(spin))));
    this.d2.line(x - ux * hl, y - uy * hl, x + ux * hl, y + uy * hl, R[2], hw);
    this.d2.line(x - ux * hl * 0.6, y - uy * hl * 0.6, x + ux * hl * 0.7, y + uy * hl * 0.7, R[0], hw * 0.42);
  }
  droplet(x, y, vx, vy, rad, fade) {
    if (fade <= 0.05) return;
    const R = this.pal.C, spd = Math.hypot(vx, vy) || 1, tail = clamp(spd * 0.045, 1.5, 6.0);
    this.d2.line(x, y, x - (vx / spd) * tail, y - (vy / spd) * tail, R[2], Math.max(0.65, rad * 0.68));
    this.d2.px(x, y, R[0]);
    this.d2.glow(x, y, rad * 3.2 + 2, this.pal.glowHi, 0.24 * fade);
  }
  flush() { this.d2.flushAll(); }
}

function holyHealLighting(L, t, dur, side, peakT, rgb) {
  if (t < 0 || t >= dur) return null;
  const endFade = 1 - smooth(dur * 0.74, dur, t);
  if (endFade <= 0.01) return null;
  const flash = Math.exp(-Math.pow((t - peakT) / 0.14, 2));
  const startIn = smooth(0, 0.16, t);
  return {
    dimBoost: 0.16 * startIn * endFade,
    mood: { tint: [rgb[0] * 0.65, rgb[1] * 0.65, rgb[2] * 0.65], dimBoost: 0.16 * startIn * endFade, side, x: L.tx, y: clamp((L.ty - 24) * (214 / 270), 64, 178), radius: 175, strength: clamp((0.18 + 0.18 * flash) * startIn * endFade, 0, 0.36), skyFlash: flash * 0.16 },
    floorLights: [{ x: L.tx, y: L.ty + 2, radius: 0.34, r: rgb[0], g: rgb[1], b: rgb[2], power: clamp((0.30 + 0.45 * flash) * startIn * endFade, 0, 0.80) }],
    elementLight: { x: L.tx, y: L.ty - 26, radius: 175, intensity: clamp((0.40 + 0.52 * flash) * startIn * endFade, 0, 1.0), flash: flash * 0.20, flicker: 0.96 + 0.04 * Math.sin(t * 16), rimColor: [Math.round(rgb[0] * 255), Math.round(rgb[1] * 255), Math.round(rgb[2] * 255)], coreColor: [Math.round(rgb[0] * 235), Math.round(rgb[1] * 235), Math.round(rgb[2] * 235)], tintColor: [Math.round(rgb[0] * 215), Math.round(rgb[1] * 215), Math.round(rgb[2] * 215)] },
  };
}

// 1. AEGIS GUARD (`aegis-bastion-aoe`, 2.20s)
function renderAegisBastionAoe(ctx, L, t) {
  const PEAK_T = 0.58, T_END = 2.14, endFade = 1 - smooth(1.62, T_END, t);
  if (endFade <= 0.01) return;
  const S = ((L.seed ?? 173) | 0) * 23;
  const b = new HolyHealBatch(ctx.st, ctx.passes, L.tx + (L.fx?.ox ?? 0), L.ty + (L.fx?.oy ?? 0), AEGIS_PAL);
  const { C } = AEGIS_PAL;
  const br = 0.94 + 0.06 * Math.sin(t * 7.5 + S), lockFlash = Math.exp(-Math.pow((t - PEAK_T) / 0.11, 2));
  const hazeEnv = smooth(0.08, 0.42, t) * (1 - smooth(1.38, T_END, t));
  if (hazeEnv > 0.02) b._field(5, -88, -94, 72, 22, t, S + 11, [-8, -36, 78, 56], [0.22 * hazeEnv * br, 0, 0, 0], true);
  const floorGrow = ease.outExpo(seg(t, 0, 0.48)), floorFade = smooth(0, 0.16, t) * (1 - smooth(1.32, 1.98, t)) * br;
  if (floorGrow > 0.02 && floorFade > 0.02) {
    const rx = 82 * floorGrow, ry = 24 * floorGrow;
    b._field(0, -rx - 6, 4 - ry - 6, rx + 6, 4 + ry + 6, t, S + 19, [0, 4, rx, ry], [floorFade, 0, 0, 0]);
  }
  const beamU = seg(t, 0.04, 0.66);
  if (beamU > 0 && beamU < 1) {
    const bEnv = smooth(0, 0.22, beamU) * (1 - ease.inQuad(seg(beamU, 0.42, 1.0)));
    for (const bx of [-68, -24, 24, 68]) {
      const topY = lerp(8, -112 + Math.abs(bx) * 0.22, ease.outCubic(beamU)), botY = lerp(12, -22, ease.inQuad(beamU));
      b.d2.line(bx, botY, bx - 6, topY, bEnv > 0.5 ? C[2] : C[4], 0.95);
      b.d2.glow(bx - 3, (topY + botY) * 0.5, 10, AEGIS_PAL.glowHi, 0.20 * bEnv);
    }
  }
  const panels = [
    { x: -66, y: -30, w: 14, h: 24, delay: 0.24 }, { x: -42, y: -44, w: 16, h: 29, delay: 0.18 },
    { x: -16, y: -50, w: 18, h: 33, delay: 0.12 }, { x:  14, y: -42, w: 16, h: 28, delay: 0.18 }, { x:  42, y: -28, w: 14, h: 23, delay: 0.24 },
  ];
  const sweepX = lerp(-96, 86, ease.inOutQuad(seg(t, 0.40, 1.02))), wallFade = (1 - smooth(1.24, 1.88, t)) * br;
  if (wallFade > 0.02) {
    for (let pi = 0; pi < panels.length; pi++) {
      const pan = panels[pi], lift = seg(t, pan.delay, pan.delay + 0.30);
      if (lift <= 0.02) continue;
      const curH = pan.h * ease.outBack(clamp(lift, 0, 1));
      const sheen = Math.exp(-Math.pow((pan.x - sweepX) / 24, 2)) * smooth(0.38, 0.48, t) * (1 - smooth(0.95, 1.12, t));
      const cx = pan.x + smooth(1.22, 1.86, t) * 18, cy = pan.y - smooth(0, 0.30, lift) * 2;
      b._field(1, cx - pan.w - 6, cy - curH - 6, cx + pan.w + 6, cy + curH + 6, t, S + 41 + pi * 17, [cx, cy, pan.w, curH], [wallFade, sheen, lockFlash, 0]);
    }
  }
  for (const [t0, t1, r0x, r1x, r0y, r1y, sd] of [[0.52, 1.24, 36, 88, 28, 66, 71], [0.68, 1.38, 28, 76, 20, 56, 79]]) {
    const w = seg(t, t0, t1);
    if (w > 0 && w < 1) {
      const k = ease.outExpo(w), rx = lerp(r0x, r1x, k), ry = lerp(r0y, r1y, k);
      b._field(2, -12 - rx - 6, -40 - ry - 6, -12 + rx + 6, -40 + ry + 6, t, S + sd, [-12, -40, rx, ry], [smooth(0, 0.14, w) * (1 - ease.inQuad(seg(w, 0.26, 1))), 0, 0, 0]);
    }
  }
  if (lockFlash > 0.07) b.flare(-16, -50, 28 * lockFlash + 6, 16 * lockFlash + 4, lockFlash * 0.82);
  for (let i = 0; i < 42; i++) {
    const r = rng(S + 113, i), born = r.range(0.42, 1.48), mu = seg(t, born, Math.min(T_END, born + r.range(0.42, 0.72)));
    if (mu <= 0 || mu >= 1) continue;
    b.mote(r.range(-72, 46) + ease.outQuad(mu) * r.range(16, 44), r.range(-76, 4) - ease.outQuad(mu) * r.range(8, 28) + Math.sin(mu * 6 + i) * 3, 24, -18, smooth(0, 0.16, mu) * (1 - ease.inQuad(seg(mu, 0.46, 1))) * endFade, i % 3 === 0 ? 'star' : 'dot', 0.5 + 0.5 * Math.sin(t * r.range(14, 24) + i * 2.1));
  }
  b.flush();
}

// 2. GLIMMER RAY (`glimmer-ray-beam`, 1.35s)
function renderGlimmerRayBeam(ctx, L, t) {
  const HALO_Y = -114, HIT_Y = -28, T_BEAM = 0.16, T_HIT = 0.24, T_END = 1.30;
  const endFade = 1 - smooth(0.96, T_END, t);
  if (endFade <= 0.01) return;
  const S = ((L.seed ?? 51) | 0) * 19;
  const b = new HolyHealBatch(ctx.st, ctx.passes, L.tx + (L.fx?.ox ?? 0), L.ty + (L.fx?.oy ?? 0), HOLY_PAL);
  const br = 0.94 + 0.06 * Math.sin(t * 9.0 + S);
  const poolEnv = smooth(T_BEAM, T_HIT + 0.06, t) * (1 - smooth(0.62, 1.18, t)) * endFade;
  if (poolEnv > 0.02) {
    const rx = lerp(16, 40, ease.outCubic(clamp(Math.max(0, t - T_BEAM) / 0.45, 0, 1))), ry = rx * 0.34;
    b._field(5, -rx - 4, 4 - ry - 4, rx + 4, 4 + ry + 4, t, S + 7, [0, 4, rx, ry], [0.38 * poolEnv * br, 0, 0, 0], true);
    b._field(3, -rx - 4, 4 - ry - 4, rx + 4, 4 + ry + 4, t, S + 11, [0, 4, rx * 0.78, rx * 0.27], [-t * 1.6, poolEnv * 0.72, seg(t, 0.64, 1.12), 0]);
  }
  const haloIn = ease.outBack(seg(t, 0, 0.14)), haloFade = smooth(0, 0.08, t) * (1 - smooth(0.76, 1.08, t));
  if (haloFade > 0.02) {
    const hrx = 24 * haloIn, hry = 8.5 * haloIn;
    b._field(3, -hrx - 6, HALO_Y - hry - 6, hrx + 6, HALO_Y + hry + 6, t, S + 3, [0, HALO_Y, hrx, hry], [t * 2.1, haloFade * 0.92, seg(t, 0.56, 1.02), 1]);
    const preEnv = smooth(0.04, 0.14, t) * (1 - smooth(0.18, 0.26, t));
    if (preEnv > 0.03) {
      b.d2.line(0, HALO_Y + 4, 0, lerp(HALO_Y, 4, ease.inQuad(seg(t, 0.04, 0.20))), HOLY_PAL.C[1], 0.70);
      b.d2.glow(0, HALO_Y, 14, HOLY_PAL.glowHi, 0.34 * preEnv);
    }
  }
  const beamAge = t - T_BEAM;
  if (beamAge > 0 && beamAge < 0.60) {
    const dropY = lerp(HALO_Y + 2, 6, ease.outExpo(seg(beamAge, 0, 0.09)));
    const power = smooth(0, 0.06, beamAge) * (1 - smooth(0.24, 0.58, beamAge)) * br;
    const hw = lerp(11.5, 4.0, smooth(0.26, 0.58, beamAge)) * (0.78 + 0.22 * Math.sin(beamAge * 36));
    if (power > 0.03 && dropY > HALO_Y + 4) b._field(4, -24, HALO_Y - 2, 24, dropY + 4, t, S + 23, [HALO_Y, dropY, hw, power], [0, 0, 0, 0]);
  }
  const ribEnv = smooth(0.18, 0.30, t) * (1 - smooth(0.58, 0.94, t)) * endFade;
  if (ribEnv > 0.03) {
    for (let rIdx = 0; rIdx < 2; rIdx++) {
      const pts = [], baseA = rIdx * Math.PI + t * 5.6;
      for (let i = 0; i <= 18; i++) {
        const f = i / 18, a = baseA + f * 3.8, rad = lerp(22, 10, f) * (0.85 + 0.15 * Math.sin(t * 7));
        pts.push([Math.cos(a) * rad, lerp(2, HALO_Y + 14, f) - smooth(0.45, 0.94, t) * 16]);
      }
      b.ribbon(pts, 2.0, ribEnv * 0.88);
    }
  }
  const flareEnv = Math.exp(-Math.pow((t - (T_HIT + 0.03)) / 0.10, 2));
  if (flareEnv > 0.06) b.flare(0, HIT_Y, 34 * flareEnv, 24 * flareEnv, flareEnv * 0.94);
  for (let i = 0; i < 20; i++) {
    const r = rng(S + 137, i), age = t - (T_BEAM + r.range(0.02, 0.36)), life = r.range(0.48, 0.88);
    if (age <= 0 || age >= life) continue;
    const u = age / life, vx = r.range(-18, 18) + Math.sin(age * 6 + i) * 8, vy = r.range(-74, -30);
    b.mote(r.range(-22, 22) + vx * age * 0.68, r.range(-10, 8) + vy * age * 0.85, vx, vy, smooth(0, 0.12, u) * (1 - smooth(0.55, 1, u)) * endFade, i % 3 === 0 ? 'star' : 'dot', 0.55 + 0.45 * Math.sin(t * r.range(16, 26) + i * 2.9));
  }
  b.flush();
}

// 3. RENEWAL (`renewal-chalice`, 2.70s)
function renderRenewalChalice(ctx, L, t) {
  const CY = -16, PULSE1_T = 0.54, PULSE2_T = 1.22, UNFURL_T = 1.72, END_T = 2.62;
  const endFade = 1 - smooth(2.08, END_T, t);
  if (endFade <= 0.01) return;
  const S = ((L.seed ?? 67) | 0) * 47;
  const b = new HolyHealBatch(ctx.st, ctx.passes, L.tx + (L.fx?.ox ?? 0), L.ty + (L.fx?.oy ?? 0), HEAL_PAL);
  const br = 0.94 + 0.06 * Math.sin(t * 7.2 + S);
  const p1 = Math.exp(-Math.pow((t - PULSE1_T) / 0.15, 2)), p2 = Math.exp(-Math.pow((t - PULSE2_T) / 0.16, 2)), unf = Math.exp(-Math.pow((t - UNFURL_T) / 0.18, 2));
  const mistFade = smooth(0.04, 0.38, t) * (1 - smooth(1.85, 2.55, t));
  if (mistFade > 0.02) b._field(5, -68, CY - 60, 68, CY + 60, t, S + 13, [0, CY, 66, 58], [(0.24 + 0.14 * (p1 + p2)) * br * mistFade, 0.48, 0, 0], true);
  if (t < 0.66) {
    const cu = seg(t, 0, 0.52), cFade = smooth(0, 0.12, t) * (1 - smooth(0.46, 0.66, t));
    for (let i = 0; i < 16; i++) {
      const r = rng(S + 97, i), ang = (i / 16) * TAU + r.range(-0.15, 0.15) + ease.inOutQuad(cu) * 1.65;
      const dist = lerp(r.range(58, 82), 6, ease.inCubic(cu)), px = Math.cos(ang) * dist, py = CY + Math.sin(ang) * dist * 0.92;
      b.d2.line(Math.cos(ang - 0.22) * (dist + lerp(14, 5, cu)), CY + Math.sin(ang - 0.22) * (dist + lerp(14, 5, cu)) * 0.92, px, py, i % 2 === 0 ? HOLY_PAL.C[2] : HEAL_PAL.C[3], 0.60);
      b.mote(px, py, -Math.cos(ang) * 45, -Math.sin(ang) * 45, cFade, i % 4 === 0 ? 'star' : 'dot', 1, i % 2 === 0);
    }
  }
  const chaliceFade = smooth(0.24, 0.54, t) * (1 - smooth(1.66, 2.04, t)) * br;
  if (chaliceFade > 0.02) {
    const cRad = 18 * ease.outBack(seg(t, 0.24, 0.56), 1.1) * (1 + 0.18 * (p1 + p2));
    b._field(7, -cRad * 1.6, CY - cRad * 1.6, cRad * 1.6, CY + cRad * 1.6, t, S + 23, [0, CY, cRad, t * 1.6], [p1 + p2, chaliceFade, 0, 0]);
  }
  for (const [pt, rad1, warm] of [[PULSE1_T, 56, 0], [PULSE2_T, 68, 1], [UNFURL_T, 76, 0]]) {
    const a = t - pt;
    if (a < 0 || a > 0.72) continue;
    const u = a / 0.72, f = smooth(0, 0.12, u) * (1 - smooth(0.45, 1, u)) * endFade, rad = lerp(16, rad1, ease.outCubic(u));
    for (let k = 0; k < 3; k++) {
      const a0 = k * (TAU / 3) + t * 2.2;
      b._field(6, -rad - 10, CY - rad - 10, rad + 10, CY + rad + 10, t, S + 41 + k, [0, CY, rad, 4.2 * f], [a0, a0 + 1.55, f, warm]);
    }
  }
  const sealFade = smooth(0.32, 0.62, t) * (1 - smooth(1.80, 2.48, t)) * endFade;
  if (sealFade > 0.02) b._field(8, -56, -20, 56, 28, t, S + 59, [0, 4, 48, 16], [t * 0.55, seg(t, 0.32, 0.85), sealFade, 0]);
  if (p1 + p2 + unf > 0.08) b.flare(0, CY, 32 * Math.min(1, p1 + p2 + unf), 28 * Math.min(1, p1 + p2 + unf), Math.min(1, p1 + p2 + unf));
  for (let i = 0; i < 24; i++) {
    const r = rng(S + 149, i), dt = t - r.range(0.38, 1.72), life = r.range(0.55, 0.95);
    if (dt < 0 || dt >= life) continue;
    const u = dt / life, a = r.range(0, TAU) + u * 2.4, rad = lerp(14, 44, ease.outCubic(u));
    const px = Math.cos(a) * rad, py = CY + Math.sin(a) * rad * 0.45 - dt * r.range(24, 52);
    if (i % 3 === 0) b.petal(px, py, a + 0.4, dt * 7, 4.6, 2.2, Math.sin(u * Math.PI) * endFade, i % 6 === 0);
    else b.mote(px, py, 0, -32, Math.sin(u * Math.PI) * endFade, i % 4 === 0 ? 'plus' : 'star', 0.6 + 0.4 * Math.sin(t * 18 + i), i % 2 === 0);
  }
  b.flush();
}

// 4. EXACT 1:1 MEND DEW (`mend-dew-drop`, 1.40s — falling emerald-gold dewdrop + lotus + twin 3D rising silk ribbons!)
function renderMendDewDrop(ctx, L, t) {
  const T_DROP = 0.14, T_HEAL = 0.36, T_END = 1.35;
  const endFade = 1 - smooth(1.02, T_END, t);
  if (endFade <= 0.01) return;
  const S = ((L.seed ?? 37) | 0) * 19;
  const b = new HolyHealBatch(ctx.st, ctx.passes, L.tx + (L.fx?.ox ?? 0), L.ty + (L.fx?.oy ?? 0), HEAL_PAL);
  const br = 0.94 + 0.06 * Math.sin(t * 7.5 + S);

  // 1. Falling Luminous Dewdrop above ally (0.00..0.40s)
  const dropVis = smooth(0.0, 0.08, t) * (1 - smooth(T_HEAL - 0.01, T_HEAL + 0.05, t));
  if (dropVis > 0.02) {
    const fallU = ease.inQuad(seg(t, T_DROP, T_HEAL));
    const dy = lerp(-76, -20, fallU);
    const sc = ease.outBack(seg(t, 0.0, 0.14)) * lerp(1.0, 0.86, fallU);
    if (fallU > 0.04) {
      b.d2.line(0, dy - 6, 0, Math.max(-106, dy - 6 - 28 * fallU), HEAL_PAL.C[2], 0.72);
      b.d2.glow(0, dy - 10, 10, HEAL_PAL.glowHi, 0.28 * dropVis);
    }
    const rx = 5.2 * sc, ry = 8.4 * sc;
    b._field(9, -rx - 3, dy - ry - 3, rx + 3, dy + ry + 3, t, S + 7, [0, dy, rx, ry], [dropVis, 0, 0, 0]);
    b.d2.glow(0, dy + 1, 14 * sc, HEAL_PAL.glowHi, 0.38 * dropVis);
    const topFlare = Math.exp(-Math.pow((t - 0.12) / 0.075, 2));
    if (topFlare > 0.06) b.flare(0, -76, 16 * topFlare, 16 * topFlare, topFlare * 0.85, t * 1.4);
  }
  // 2. Post-Splash Compact 8-Petal Lotus Floor Seal + Sanctuary Mist + Twin Rising Silk Ribbons (0.32..1.32s)
  const hAge = t - T_HEAL;
  if (hAge >= -0.04) {
    const a = Math.max(0, hAge);
    const sealFade = smooth(0.0, 0.08, a) * (1 - smooth(0.56, 0.96, a)) * endFade;
    if (sealFade > 0.02) b._field(8, -38, -14, 38, 18, t, S + 17, [0, 2, 32, 11.5], [a * 0.65, seg(a, 0, 0.24), sealFade * 0.94, 0]);
    const mistEnv = smooth(0.0, 0.12, a) * (1 - smooth(0.46, 0.94, a)) * endFade;
    if (mistEnv > 0.02) b._field(5, -34, -64, 34, 16, t, S + 11, [0, -24, 30, 38], [0.34 * mistEnv * br, 0.40, 0, 0], true);
    const splashFlare = Math.exp(-Math.pow((a - 0.03) / 0.085, 2));
    if (splashFlare > 0.06) b.flare(0, -22, 22 * splashFlare, 22 * splashFlare, splashFlare * 0.88, a * 1.8);
    // Exact twin slender 3D-wrapping emerald-gold silk ribbons rising smoothly around the hero
    const ribFade = smooth(0.0, 0.14, a) * (1 - smooth(0.48, 0.88, a)) * endFade;
    if (ribFade > 0.03) {
      const climb = ease.outCubic(clamp(a / 0.72, 0, 1)), maxU = clamp(0.25 + climb * 0.75, 0.1, 1.0);
      for (let rIdx = 0; rIdx < 2; rIdx++) {
        const pts = [], phase = rIdx * Math.PI + a * 4.8;
        for (let i = 0; i <= 20; i++) {
          const u = (i / 20) * maxU, ang = phase + u * 4.2, rad = lerp(24, 14, u) * (0.85 + 0.15 * climb);
          pts.push([Math.cos(ang) * rad, lerp(2, -62, u) - climb * 12]);
        }
        b.ribbon(pts, 2.5, ribFade * 0.92, rIdx === 0);
      }
    }
    for (let i = 0; i < 8; i++) {
      const r = rng(S + 101, i), age = a - r.range(0, 0.22), life = r.range(0.52, 0.88);
      if (age <= 0 || age >= life) continue;
      const u = age / life, orbit = r.range(0, TAU) + age * r.range(2.2, 4.2), rad = lerp(12, 32, ease.outCubic(u));
      b.petal(Math.cos(orbit) * rad, -6 + Math.sin(orbit) * rad * 0.34 - age * r.range(38, 66), orbit + 0.5, age * r.range(5, 9), r.range(3.6, 5.8), r.range(1.7, 2.6), smooth(0, 0.14, u) * (1 - smooth(0.58, 1, u)) * endFade, i % 3 === 0);
    }
    for (let i = 0; i < 18; i++) {
      const r = rng(S + 211, i), age = a - r.range(0, 0.26), life = r.range(0.46, 0.88);
      if (age <= 0 || age >= life) continue;
      const u = age / life, vx = r.range(-14, 14) + Math.sin(age * 5.2 + i) * 6, vy = r.range(-66, -28);
      b.mote(r.range(-24, 24) + vx * age * 0.72, r.range(-12, 6) + vy * age * 0.85, vx, vy, smooth(0, 0.12, u) * (1 - smooth(0.56, 1, u)) * endFade, i % 4 === 0 ? 'plus' : i % 3 === 0 ? 'star' : 'dot', 0.55 + 0.45 * Math.sin(t * r.range(14, 24) + i * 2.5), i % 3 === 0);
    }
  }
  b.flush();
}

// 5. EXACT 1:1 SPRING MIST (`spring-mist-veil`, 1.45s — caustic pool + surf arcs + twin rising aqua double-helix ribbons + droplets!)
function renderSpringMistVeil(ctx, L, t) {
  const T_END = 1.40, endFade = 1 - smooth(1.04, T_END, t);
  if (endFade <= 0.01) return;
  const S = ((L.seed ?? 67) | 0) * 23;
  const b = new HolyHealBatch(ctx.st, ctx.passes, L.tx + (L.fx?.ox ?? 0), L.ty + (L.fx?.oy ?? 0), SPRING_PAL);
  const sh = 0.94 + 0.06 * Math.sin(t * 8.2 + S);

  // 1. Sunlit Caustic Spring Pool & 2 Staggered Broken Surf-Arc Wave Rings (0.00..1.24s)
  const poolEnv = smooth(0.0, 0.18, t) * (1 - smooth(0.76, 1.24, t)) * endFade;
  if (poolEnv > 0.02) {
    const grow = ease.outCubic(seg(t, 0.0, 0.44)), rx = lerp(18, 42, grow), ry = lerp(6.5, 14.5, grow);
    b._field(10, -rx - 4, 3 - ry - 4, rx + 4, 3 + ry + 4, t, S + 7, [0, 3, rx, ry], [0.46 * poolEnv * sh, 0, 0, 0], true);
    for (let ring = 0; ring < 2; ring++) {
      const rU = seg(t, 0.04 + ring * 0.24, 0.72 + ring * 0.32);
      if (rU <= 0 || rU >= 1) continue;
      const rFade = smooth(0, 0.15, rU) * (1 - smooth(0.55, 1, rU)) * endFade;
      const crx = lerp(14, 44, ease.outCubic(rU)), cry = crx * 0.34;
      for (let k = 0; k < 3; k++) {
        const aC = k * (TAU / 3) + ring * 1.1 + t * 1.2;
        b._field(11, -crx - 6, 3 - cry - 6, crx + 6, 3 + cry + 6, t, S + 31 + ring * 17 + k * 7, [0, 3, crx, cry], [aC, 0.62, rFade * 0.88, 2.2]);
      }
    }
  }
  // 2. Translucent Rising Cool Spring Vapor Veil Around Ally (0.12..1.28s)
  const mistEnv = smooth(0.10, 0.32, t) * (1 - smooth(0.74, 1.28, t)) * endFade;
  if (mistEnv > 0.02) {
    const lift = smooth(0.14, 0.86, t) * 14;
    b._field(5, -36, -64 - lift * 0.5, 36, 20 - lift * 0.5, t, S + 19, [0, -22 - lift * 0.5, 34, 40], [0.36 * mistEnv * sh, 0, 0, 0], true);
  }
  // 3. EXACT Twin Graceful Curling Liquid Spring-Water Ribbons Spiraling Upward (0.14..1.04s)
  const ribFade = smooth(0.14, 0.28, t) * (1 - smooth(0.66, 1.04, t)) * endFade;
  if (ribFade > 0.03) {
    const climb = ease.outCubic(seg(t, 0.14, 0.88)), maxU = clamp(0.20 + climb * 0.82, 0.15, 1.0);
    for (let rIdx = 0; rIdx < 2; rIdx++) {
      const pts = [], baseA = rIdx * Math.PI + t * 5.2;
      for (let i = 0; i <= 18; i++) {
        const u = (i / 18) * maxU, ang = baseA + u * 4.4, rad = lerp(28, 13, u) * (0.86 + 0.14 * Math.sin(t * 6.5));
        pts.push([Math.cos(ang) * rad, lerp(2, -68, u) - climb * 10]);
      }
      b.ribbon(pts, 2.9, ribFade * 0.92, false);
    }
  }
  // 4. 16 Sparkling Teardrop Water Droplets Tossed Upward on Heal Crest (0.24..1.26s)
  for (let i = 0; i < 16; i++) {
    const r = rng(S + 109, i), age = t - (0.24 + r.range(0, 0.28)), life = r.range(0.46, 0.84);
    if (age <= 0 || age >= life) continue;
    const u = age / life, ang = r.range(0, TAU), rad = r.range(10, 26), vx = Math.cos(ang) * r.range(14, 34), vy0 = r.range(-78, -38);
    const x = Math.cos(ang) * rad * 0.6 + vx * age * 0.72, y = -6 + Math.sin(ang) * rad * 0.22 + vy0 * age + 84 * age * age;
    b.droplet(x, y, vx, vy0 + 168 * age, r.range(1.2, 2.1), smooth(0, 0.12, u) * (1 - smooth(0.58, 1, u)) * endFade);
  }
  // 5. 22 Backlit Sunlit Spring-Spray Glints & Rising Mist Motes (0.18..1.36s)
  for (let i = 0; i < 22; i++) {
    const r = rng(S + 223, i), age = t - (0.18 + r.range(0, 0.38)), life = r.range(0.46, 0.88);
    if (age <= 0 || age >= life) continue;
    const u = age / life, vx = r.range(-16, 16) + Math.sin(age * 4.8 + i) * 6, vy = r.range(-64, -24);
    b.mote(r.range(-26, 26) + vx * age * 0.70, r.range(-10, 8) + vy * age * 0.82, vx, vy, smooth(0, 0.12, u) * (1 - smooth(0.56, 1, u)) * endFade, i % 3 === 0 ? 'star' : 'dot', 0.52 + 0.48 * Math.sin(t * r.range(14, 24) + i * 2.9));
  }
  b.flush();
}

// 6. HIT / HEAL BURSTS, AFTER-EFFECTS & STATUS AURAS
function renderHolyOrHealBurst(ctx, L, t, dur, pal, kind) {
  if (t < 0 || t >= dur) return;
  const u = t / dur, fade = 1 - smooth(0.38, 1, u), S = ((L.seed ?? (5200 + kind * 67)) | 0) * 23;
  const b = new HolyHealBatch(ctx.st, ctx.passes, L.tx, L.ty - 24, pal);
  if (u < 0.36) b.flare(0, 0, 28 * (1 - u / 0.36), 24 * (1 - u / 0.36), (1 - u / 0.36) * 1.1, u * 1.4);
  const rad = lerp(10, 38, ease.outCubic(u));
  b._field(6, -rad - 8, -rad - 8, rad + 8, rad + 8, t, S + 7, [0, 0, rad, 3.2 * fade], [u * 1.6, u * 1.6 + 2.4, fade, kind === 0 ? 1 : 0]);
  b._field(6, -rad - 8, -rad - 8, rad + 8, rad + 8, t, S + 11, [0, 0, rad * 0.82, 2.6 * fade], [Math.PI + u * 1.6, Math.PI + u * 1.6 + 2.2, fade, 0]);
  for (let i = 0; i < 16; i++) {
    const r = rng(S + 59, i), a = (i / 16) * TAU + r.range(-0.2, 0.2), d = ease.outCubic(u) * r.range(14, 40);
    const px = Math.cos(a) * d, py = Math.sin(a) * d * 0.85 - u * (kind >= 2 ? 18 : 6);
    if (kind === 1 || kind === 2) b.petal(px, py, a, u * 6 + i, 4.2, 2.0, fade, i % 3 === 0);
    else if (kind === 5) b.droplet(px, py, Math.cos(a) * 35, Math.sin(a) * 35 - 20, 1.5, fade);
    else b.mote(px, py, Math.cos(a) * 40, Math.sin(a) * 40, fade, i % 3 === 0 ? 'plus' : 'star', 1, i % 2 === 0 && kind !== 5);
  }
  b.flush();
}

function renderAfterMotes(ctx, L, t, dur, pal, usePetals, useDrops) {
  if (t < 0 || t >= dur) return;
  const endFade = smooth(0, 0.16, t) * (1 - smooth(dur * 0.60, dur, t));
  if (endFade <= 0.02) return;
  const S = ((L.seed ?? 311) | 0) * 29;
  const b = new HolyHealBatch(ctx.st, ctx.passes, L.tx + (L.fx?.ox ?? 0), L.ty + (L.fx?.oy ?? 0), pal);
  for (let i = 0; i < 16; i++) {
    const r = rng(S + 83, i), age = t - r.range(0, dur * 0.45), life = r.range(0.55, 1.05);
    if (age < 0 || age >= life) continue;
    const u = age / life, px = r.range(-30, 30) + Math.sin(t * 4 + i) * 5, py = r.range(-4, 8) - age * r.range(24, 48);
    const f = Math.sin(u * Math.PI) * endFade;
    if (usePetals && i % 2 === 0) b.petal(px, py, i + t, t * 5 + i, 4.2, 2.0, f, i % 4 === 0);
    else if (useDrops && i % 2 === 0) b.droplet(px, -32 + age * 28, 0, 28, 1.4, f);
    else b.mote(px, py, 0, -28, f, i % 3 === 0 ? 'star' : 'dot', 0.55 + 0.45 * Math.sin(t * 18 + i));
  }
  b.flush();
}

function renderBuffAegis(ctx, L, t) {
  const D = 2.0, phase = wrap(t, D) / D, pa = phase * TAU, S = ((L.seed ?? 211) | 0) * 37;
  const b = new HolyHealBatch(ctx.st, ctx.passes, L.tx, L.ty, AEGIS_PAL);
  const flip = L.fx?.flip ? -1 : 1, cx = -18 * flip, cy = -26 + Math.sin(pa) * 1.5, sheen = 0.5 + 0.5 * Math.sin(pa * 2);
  b._field(0, -28, -8, 28, 14, t, S + 11, [0, 3, 24, 8], [0.76 + 0.16 * sheen, 0, 0, 0]);
  b._field(1, cx - 16, cy - 26, cx + 16, cy + 26, t, S + 23, [cx, cy, 10, 20], [0.88, sheen * 0.45, 0.15, 0]);
  for (let i = 0; i < 12; i++) {
    const r = rng(S + 193, i), u = wrap(phase + r.next(), 1), a = r.range(0, TAU) + u * 2.5, rad = r.range(14, 24);
    b.mote(Math.cos(a) * rad, 2 - u * 48, 0, -20, Math.sin(u * Math.PI) * 0.80, i % 3 === 0 ? 'star' : 'dot', 0.55 + 0.45 * Math.sin(pa * 3 + i));
  }
  b.flush();
}

function renderBuffRegen(ctx, L, t) {
  const D = 2.0, phase = wrap(t, D) / D, pa = phase * TAU, S = ((L.seed ?? 227) | 0) * 41;
  const b = new HolyHealBatch(ctx.st, ctx.passes, L.tx, L.ty, HEAL_PAL);
  b._field(5, -28, -10, 28, 14, t, S + 7, [0, 2, 24, 8], [0.24 * (0.8 + 0.2 * Math.sin(pa * 2)), 0.35, 0, 0], true);
  for (let i = 0; i < 14; i++) {
    const r = rng(S + 149, i), u = wrap(phase + r.next(), 1), a = r.range(0, TAU) + u * 2.2, rad = r.range(10, 22);
    const px = Math.cos(a) * rad, py = 4 - u * 54;
    if (i % 3 === 0) b.petal(px, py, a, pa * 2 + i, 4.0, 2.0, Math.sin(u * Math.PI) * 0.85, i % 6 === 0);
    else b.mote(px, py, 0, -24, Math.sin(u * Math.PI) * 0.88, i % 4 === 0 ? 'plus' : 'star', 0.55 + 0.45 * Math.sin(pa * 3 + i), i % 2 === 0);
  }
  b.flush();
}

export function registerHolyHealGpuVfx(registerHybridVfx) {
  const shared = {
    pureGpu: true,
    bloomWide: 0.86,
    bloomTight: 0.42,
    brightThresh: 0.72,
    brightKnee: 0.42,
    resolveLayout: resolveUnitLayout,
  };
  registerHybridVfx('glimmer-ray-beam', { name: 'CK Glimmer Ray', duration: 1.35, side: 'enemy', ...shared, getLighting: (_f, t, L) => holyHealLighting(L, t, 1.35, 'enemy', 0.24, [1.0, 0.86, 0.42]), renderFront: renderGlimmerRayBeam });
  registerHybridVfx('renewal-chalice', { name: 'CK Renewal Chalice', duration: 2.70, side: 'ally', ...shared, getLighting: (_f, t, L) => holyHealLighting(L, t, 2.70, 'ally', 1.22, [0.42, 0.96, 0.68]), renderFront: renderRenewalChalice });
  registerHybridVfx('mend-dew-drop', { name: 'CK Mend Dew', duration: 1.40, side: 'ally', ...shared, getLighting: (_f, t, L) => holyHealLighting(L, t, 1.40, 'ally', 0.36, [0.46, 0.98, 0.70]), renderFront: renderMendDewDrop });
  registerHybridVfx('spring-mist-veil', { name: 'CK Spring Mist', duration: 1.45, side: 'ally', ...shared, getLighting: (_f, t, L) => holyHealLighting(L, t, 1.45, 'ally', 0.38, [0.34, 0.88, 0.92]), renderFront: renderSpringMistVeil });
  registerHybridVfx('buff-regen', { name: 'CK Buff Regen Aura', duration: 2.0, side: 'ally', ...shared, renderFront: renderBuffRegen });
  registerHybridVfx('hit-holy-flare', { name: 'CK Hit Holy Flare', duration: 0.54, side: 'enemy', ...shared, renderFront: (c, L, t) => renderHolyOrHealBurst(c, L, t, 0.54, HOLY_PAL, 0) });
  registerHybridVfx('heal-burst-bloom', { name: 'CK Heal Burst Bloom', duration: 0.84, side: 'ally', ...shared, renderFront: (c, L, t) => renderHolyOrHealBurst(c, L, t, 0.84, HEAL_PAL, 2) });
  registerHybridVfx('heal-burst-starlight', { name: 'CK Heal Burst Starlight', duration: 0.82, side: 'ally', ...shared, renderFront: (c, L, t) => renderHolyOrHealBurst(c, L, t, 0.82, HEAL_PAL, 3) });
  registerHybridVfx('heal-burst-ribbon', { name: 'CK Heal Burst Ribbon', duration: 0.88, side: 'ally', ...shared, renderFront: (c, L, t) => renderHolyOrHealBurst(c, L, t, 0.88, HEAL_PAL, 4) });
  registerHybridVfx('heal-burst-dew', { name: 'CK Heal Burst Dew', duration: 0.78, side: 'ally', ...shared, renderFront: (c, L, t) => renderHolyOrHealBurst(c, L, t, 0.78, SPRING_PAL, 5) });
  registerHybridVfx('after-benediction-rise', { name: 'CK After Benediction Rise', duration: 2.80, side: 'enemy', ...shared, renderFront: (c, L, t) => renderAfterMotes(c, L, t, 2.80, HOLY_PAL, false, false) });
  registerHybridVfx('after-petal-settle', { name: 'CK After Petal Settle', duration: 2.60, side: 'ally', ...shared, renderFront: (c, L, t) => renderAfterMotes(c, L, t, 2.60, HEAL_PAL, true, false) });
  registerHybridVfx('after-dew-drift', { name: 'CK After Dew Drift', duration: 2.40, side: 'ally', ...shared, renderFront: (c, L, t) => renderAfterMotes(c, L, t, 2.40, HEAL_PAL, false, false) });
  registerHybridVfx('after-drip-settle', { name: 'CK After Drip Settle', duration: 2.30, side: 'ally', ...shared, renderFront: (c, L, t) => renderAfterMotes(c, L, t, 2.30, SPRING_PAL, false, true) });
}
