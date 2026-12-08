// Chronicle Keeper — 240fps+ WebGL2 GPU Mob Renderer
// Renders ALL articulated rigged monsters (bone affine transforms) and Moss Golem PixelFX
// (GPU waving cape, in-shader cyan rune glow, crescent smears, dust discs, shockwaves, radial glows)
// on ONE shared WebGL2 context with persistent NEAREST GPU textures and zero per-frame CPU pixel loops.

import { collectMobDrawOps } from './mob-pixelfx.js';

function unpackRGB01(col) {
  return [(col & 255) / 255, ((col >>> 8) & 255) / 255, ((col >>> 16) & 255) / 255];
}

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) || 'unknown shader error';
    gl.deleteShader(sh);
    throw new Error(`GPU mob shader compile failed: ${log}`);
  }
  return sh;
}

function makeProgram(gl, vsSrc, fsSrc) {
  const vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
  const fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
  const prog = gl.createProgram();
  gl.attachShader(prog, vs);
  gl.attachShader(prog, fs);
  gl.linkProgram(prog);
  gl.deleteShader(vs);
  gl.deleteShader(fs);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
    const log = gl.getProgramInfoLog(prog) || 'unknown link error';
    gl.deleteProgram(prog);
    throw new Error(`GPU mob program link failed: ${log}`);
  }
  const u = {};
  const count = gl.getProgramParameter(prog, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < count; i++) {
    const info = gl.getActiveUniform(prog, i);
    if (!info) continue;
    const clean = info.name.replace(/\[0\]$/, '');
    u[clean] = gl.getUniformLocation(prog, clean);
  }
  return { prog, u };
}

// ============================================================================
// SHADERS (GLSL 300 es)
// ============================================================================

// Affine bone-transformed sprite quad (exact match to 2D Canvas setTransform(a,b,c,d,tx,ty) + drawImage(img,0,0))
const PART_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aUnit; // [0..1] x [0..1]
uniform vec2 uImgSize;     // part PNG width, height
uniform vec2 uPadExpand;   // extra local pixel expansion for waving cape (e.g. 14px)
uniform vec4 uMatABCD;     // (a, b, c, d)
uniform vec2 uMatT;        // (tx, ty) in logical cw x ch space
uniform vec2 uLogicalSize; // (cw, ch)
out vec2 vLocalPx;
out float vLogicalY;
void main() {
  vec2 localPx = mix(-uPadExpand, uImgSize + uPadExpand, aUnit);
  float wx = uMatABCD.x * localPx.x + uMatABCD.z * localPx.y + uMatT.x;
  float wy = uMatABCD.y * localPx.x + uMatABCD.w * localPx.y + uMatT.y;
  float ndcX = (wx / uLogicalSize.x) * 2.0 - 1.0;
  float ndcY = 1.0 - (wy / uLogicalSize.y) * 2.0;
  gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);
  vLocalPx = localPx;
  vLogicalY = wy;
}
`;

// Crisp NEAREST mob part + optional GPU waving cape + optional in-shader cyan rune pulse/emissive
const PART_FS = `#version 300 es
precision highp float;
precision highp int;

in vec2 vLocalPx;
in float vLogicalY;

uniform sampler2D uTex;
uniform vec2 uImgSize;
uniform float uMaxClipY;     // < 0 disables clip
uniform int uPass;           // 0 = color, 1 = emissive cyan light
uniform float uRunePulse;    // Moss Golem additive cyan overlay intensity on color
uniform float uEmissive;     // Moss Golem additive cyan intensity on light

// Optional Moss Golem cape row-wave (replaces 80+ 1px CPU drawImage strips with 1 draw call!)
uniform int uCapeWaveOn;
uniform float uCapePhase;
uniform float uCapeAmp;
uniform vec2 uCapeGust;

out vec4 fragColor;

void main() {
  if (uMaxClipY >= 0.0 && vLogicalY > uMaxClipY + 1.0) discard;

  vec2 lp = vLocalPx;
  if (uCapeWaveOn == 1) {
    float ly = lp.y;
    float distY = max(0.0, ly - 46.0);
    float wMask = smoothstep(4.0, 42.0, distY);
    if (wMask > 0.001) {
      float travel = ly * 0.14;
      float w1 = sin(uCapePhase - travel);
      float w2 = sin(uCapePhase * 1.73 - travel * 1.55 + 1.1) * 0.45;
      float dx = (w1 * 0.95 + w2 * 0.55) * uCapeAmp * wMask + uCapeGust.x * wMask;
      float dy = (w1 * 0.25) * uCapeAmp * wMask + uCapeGust.y * wMask * 0.5;
      lp.x -= dx;
      lp.y -= dy;
    }
  }

  ivec2 txy = ivec2(floor(lp));
  if (txy.x < 0 || txy.y < 0 || txy.x >= int(uImgSize.x) || txy.y >= int(uImgSize.y)) discard;
  vec4 tex = texelFetch(uTex, txy, 0);
  if (tex.a < 0.01) discard;

  vec3 rgb255 = floor(tex.rgb * 255.0 + 0.5);
  bool isCyan = (tex.a >= 0.5) && (rgb255.g > 155.5 && rgb255.b > 135.5 && rgb255.r < 144.5);

  if (uPass == 1) {
    if (!isCyan || uEmissive <= 0.02) discard;
    float ea = clamp(uEmissive * 0.7, 0.0, 0.75);
    // 0xffeedd66 -> R=102, G=221, B=238
    vec3 c = vec3(102.0 / 255.0, 221.0 / 255.0, 238.0 / 255.0) * ea;
    fragColor = vec4(c, max(c.r, max(c.g, c.b)));
    return;
  }

  vec3 rgb = tex.rgb;
  if (isCyan && uRunePulse > 0.02) {
    float ra = clamp(uRunePulse * 0.55, 0.0, 0.85);
    rgb = clamp(rgb + vec3(102.0 / 255.0, 221.0 / 255.0, 238.0 / 255.0) * ra, 0.0, 1.0);
  }
  fragColor = vec4(rgb * tex.a, tex.a);
}
`;

// Logical-pixel quad VS for VFX primitives (glows, discs, flash)
const VFX_QUAD_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aUnit;
uniform vec4 uRect;        // x0, y0, x1, y1 in logical cw x ch space
uniform vec2 uLogicalSize; // (cw, ch)
out vec2 vLogical;
void main() {
  vec2 px = mix(uRect.xy, uRect.zw, aUnit);
  float ndcX = (px.x / uLogicalSize.x) * 2.0 - 1.0;
  float ndcY = 1.0 - (px.y / uLogicalSize.y) * 2.0;
  gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);
  vLogical = px;
}
`;

// Smooth radial glow matching drawGlow(lctx, cx, cy, rad, r, g, b, k)
const GLOW_FS = `#version 300 es
precision highp float;
in vec2 vLogical;
uniform vec2 uCenter;
uniform float uInvRad;
uniform vec3 uRgb; // 0..1
uniform float uK;
out vec4 fragColor;
void main() {
  vec2 d = (vLogical - uCenter) * uInvRad;
  float dist = length(d);
  if (dist >= 1.0) discard;
  float a = (1.0 - dist) * uK;
  vec3 c = uRgb * a;
  fragColor = vec4(c, max(c.r, max(c.g, c.b)));
}
`;

// Pixel-native disc matching drawDiscPx (quantized to logical 1x pixel grid!)
const DISC_FS = `#version 300 es
precision highp float;
in vec2 vLogical;
uniform vec2 uCenter;
uniform float uRad2;
uniform vec4 uColor; // premultiplied RGBA
out vec4 fragColor;
void main() {
  vec2 cell = floor(vLogical) + 0.5;
  vec2 d = cell - uCenter;
  if (dot(d, d) > uRad2) discard;
  fragColor = uColor;
}
`;

// Batched logical-1x pixel dots (drawn as exact scale x scale crisp squares!)
const PX_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;   // logical integer (ix, iy)
layout(location = 1) in vec4 aColor; // premultiplied RGBA
uniform vec2 uLogicalSize;
uniform float uScale;
out vec4 vColor;
void main() {
  float ndcX = ((aPos.x + 0.5) / uLogicalSize.x) * 2.0 - 1.0;
  float ndcY = 1.0 - ((aPos.y + 0.5) / uLogicalSize.y) * 2.0;
  gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);
  gl_PointSize = max(1.0, uScale);
  vColor = aColor;
}
`;

const PX_FS = `#version 300 es
precision highp float;
in vec4 vColor;
out vec4 fragColor;
void main() {
  fragColor = vColor;
}
`;

// Polygon fill (Moss Golem crescent sword smears)
const POLY_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;
uniform vec2 uLogicalSize;
out float vLogicalY;
void main() {
  float ndcX = (aPos.x / uLogicalSize.x) * 2.0 - 1.0;
  float ndcY = 1.0 - (aPos.y / uLogicalSize.y) * 2.0;
  gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);
  vLogicalY = aPos.y;
}
`;

const POLY_FS = `#version 300 es
precision highp float;
in float vLogicalY;
uniform float uMaxClipY;
uniform vec4 uColor; // premultiplied RGBA
out vec4 fragColor;
void main() {
  if (floor(vLogicalY) > uMaxClipY) discard;
  fragColor = uColor;
}
`;

// Split presenter (left half = color + optional hitFlash, right half = additive light)
const PRESENT_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aUnit;
uniform vec4 uDestRect; // x0, y0, x1, y1 in output canvas pixels
uniform vec2 uDestSize;
out vec2 vUv;
void main() {
  vec2 px = mix(uDestRect.xy, uDestRect.zw, aUnit);
  float ndcX = (px.x / uDestSize.x) * 2.0 - 1.0;
  float ndcY = 1.0 - (px.y / uDestSize.y) * 2.0;
  gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);
  vUv = vec2(aUnit.x, 1.0 - aUnit.y);
}
`;

const PRESENT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform float uHitFlash;
out vec4 fragColor;
void main() {
  vec4 c = texture(uTex, vUv);
  if (uHitFlash > 0.01 && c.a > 0.001) {
    // source-atop white flash on premultiplied color
    vec3 straight = c.rgb / c.a;
    straight = mix(straight, vec3(1.0), uHitFlash);
    c.rgb = straight * c.a;
  }
  fragColor = c;
}
`;

// Direct-to-screen mob composite onto #webgl-mobs (960x540) — ZERO WebGL-to-2D interop stalls!
const STAGE_MOB_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aUnit; // [0..1] x [0..1]
uniform vec4 uDestRect; // x0, y0, x1, y1 in 480x270 logical battle space (top-down)
uniform vec3 uCam;      // (zoom, panX, panY) in 480x270 logical battle space
uniform int uFlipY;     // 1 for WebGL FBO texture, 0 for direct HTMLImageElement texture
out vec2 vUv;
void main() {
  vec2 px = mix(uDestRect.xy, uDestRect.zw, aUnit);
  vec2 c = vec2(240.0, 135.0);
  vec2 sp = (px - c - uCam.yz) * uCam.x + c;
  float ndcX = (sp.x / 480.0) * 2.0 - 1.0;
  float ndcY = 1.0 - (sp.y / 270.0) * 2.0;
  gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);
  vUv = vec2(aUnit.x, uFlipY == 1 ? (1.0 - aUnit.y) : aUnit.y);
}
`;

const STAGE_MOB_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uColorTex;
uniform sampler2D uLightTex;
uniform int uHasLight;
uniform int uPremulSrc;   // 1 for FBO (premul), 0 for direct PNG (straight)
uniform float uAlpha;
uniform float uHitFlash;  // Moss Golem internal white flash
uniform vec4 uOverlay;    // hitFlash / broken / spawn source-atop overlay
out vec4 fragColor;
void main() {
  vec4 c = texture(uColorTex, vUv);
  vec4 l = (uHasLight == 1) ? texture(uLightTex, vUv) : vec4(0.0);
  if (c.a < 0.01 && max(l.r, max(l.g, l.b)) < 0.01) discard;
  vec3 rgb = (c.a > 0.001) ? (uPremulSrc == 1 ? (c.rgb / c.a) : c.rgb) : vec3(0.0);
  if (uHitFlash > 0.01 && c.a > 0.001) {
    rgb = mix(rgb, vec3(1.0), uHitFlash);
  }
  if (uOverlay.a > 0.001 && c.a > 0.001) {
    rgb = mix(rgb, uOverlay.rgb, uOverlay.a);
  }
  float a = c.a * uAlpha;
  vec3 outRgb = rgb * a + l.rgb * uAlpha;
  float outA = clamp(max(a, max(l.r, max(l.g, l.b)) * uAlpha), 0.0, 1.0);
  fragColor = vec4(outRgb, outA);
}
`;

function triangulateRibbonOrPoly(pts, out) {
  const n = pts.length;
  if (n < 3) return;
  if (n === 3) {
    out.push(pts[0][0], pts[0][1], pts[1][0], pts[1][1], pts[2][0], pts[2][1]);
    return;
  }
  if (n >= 10 && (n & 1) === 0) {
    const half = n >> 1;
    for (let i = 0; i < half - 1; i++) {
      const a = pts[i];
      const b = pts[i + 1];
      const c = pts[n - 2 - i];
      const d = pts[n - 1 - i];
      out.push(a[0], a[1], b[0], b[1], c[0], c[1]);
      out.push(a[0], a[1], c[0], c[1], d[0], d[1]);
    }
    return;
  }
  // Triangle fan fallback for small convex polygons
  for (let i = 1; i < n - 1; i++) {
    out.push(pts[0][0], pts[0][1], pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]);
  }
}

export function createGpuMobRenderer(canvas = null) {
  const targetCanvas = canvas || document.createElement('canvas');
  if (!canvas) {
    targetCanvas.width = 512;
    targetCanvas.height = 256;
  }
  const gl = targetCanvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
  });
  if (!gl) {
    throw new Error('WebGL2 unavailable for GpuMobRenderer');
  }

  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  gl.disable(gl.DITHER);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

  const partProg = makeProgram(gl, PART_VS, PART_FS);
  const glowProg = makeProgram(gl, VFX_QUAD_VS, GLOW_FS);
  const discProg = makeProgram(gl, VFX_QUAD_VS, DISC_FS);
  const pxProg = makeProgram(gl, PX_VS, PX_FS);
  const polyProg = makeProgram(gl, POLY_VS, POLY_FS);
  const presentProg = makeProgram(gl, PRESENT_VS, PRESENT_FS);
  const stageMobProg = makeProgram(gl, STAGE_MOB_VS, STAGE_MOB_FS);

  const quadVao = gl.createVertexArray();
  const quadVbo = gl.createBuffer();
  gl.bindVertexArray(quadVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, quadVbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    0, 0, 1, 0, 0, 1,
    1, 0, 1, 1, 0, 1,
  ]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  const pxVao = gl.createVertexArray();
  const pxVbo = gl.createBuffer();
  gl.bindVertexArray(pxVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, pxVbo);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 8);

  const polyVao = gl.createVertexArray();
  const polyVbo = gl.createBuffer();
  gl.bindVertexArray(polyVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, polyVbo);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  // Dynamically sized FBO pair (reallocated only when a larger mob arrives)
  let colorFbo = null;
  let lightFbo = null;

  function ensureFbos(pw, ph) {
    if (colorFbo && colorFbo.w === pw && colorFbo.h === ph) return;
    const make = (old) => {
      if (old) {
        gl.deleteTexture(old.tex);
        gl.deleteFramebuffer(old.fbo);
      }
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, pw, ph, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      const fbo = gl.createFramebuffer();
      gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
      return { fbo, tex, w: pw, h: ph };
    };
    colorFbo = make(colorFbo);
    lightFbo = make(lightFbo);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  // Persistent GPU texture cache for mob part images (uploaded ONCE per image!)
  const imgTexCache = new WeakMap();
  const trackedTextures = [];

  function getImgTexture(img) {
    if (!img) return null;
    let entry = imgTexCache.get(img);
    if (entry) return entry;
    const w = img.naturalWidth || img.width;
    const h = img.naturalHeight || img.height;
    if (!w || !h) return null;
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
    trackedTextures.push(tex);
    entry = { tex, w, h };
    imgTexCache.set(img, entry);
    return entry;
  }

  const pxScratch = [];
  const polyScratch = [];
  let pxBuf = new Float32Array(6 * 256);
  let polyBuf = new Float32Array(2 * 512);

  function flushPx(cw, ch, pw, ph, scale) {
    const n = pxScratch.length;
    if (n === 0) return;
    if (pxBuf.length < n) pxBuf = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) pxBuf[i] = pxScratch[i];
    pxScratch.length = 0;

    gl.bindFramebuffer(gl.FRAMEBUFFER, colorFbo.fbo);
    gl.viewport(0, 0, pw, ph);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(pxProg.prog);
    gl.uniform2f(pxProg.u.uLogicalSize, cw, ch);
    gl.uniform1f(pxProg.u.uScale, scale);
    gl.bindVertexArray(pxVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, pxVbo);
    gl.bufferData(gl.ARRAY_BUFFER, pxBuf.subarray(0, n), gl.STREAM_DRAW);
    gl.drawArrays(gl.POINTS, 0, n / 6);
  }

  function drawTexturedMobPart(img, mat, cw, ch, pw, ph, pad, opts = {}) {
    const entry = getImgTexture(img);
    if (!entry) return;
    const {
      offX = 0,
      offY = 0,
      runePulse = 0,
      emissiveLight = 0,
      maxClipY = null,
      hasLight = false,
      capeWave = null,
    } = opts;
    const [a, b, c, d, tx0, ty0] = mat;
    const tx = tx0 + pad + offX;
    const ty = ty0 + pad + offY;

    gl.useProgram(partProg.prog);
    const u = partProg.u;
    gl.uniform2f(u.uImgSize, entry.w, entry.h);
    gl.uniform2f(u.uPadExpand, capeWave ? 18 : 0, capeWave ? 10 : 0);
    gl.uniform4f(u.uMatABCD, a, b, c, d);
    gl.uniform2f(u.uMatT, tx, ty);
    gl.uniform2f(u.uLogicalSize, cw, ch);
    gl.uniform1f(u.uMaxClipY, maxClipY == null ? -1.0 : maxClipY);
    gl.uniform1f(u.uRunePulse, runePulse);
    gl.uniform1f(u.uEmissive, emissiveLight);
    if (capeWave) {
      gl.uniform1i(u.uCapeWaveOn, 1);
      gl.uniform1f(u.uCapePhase, capeWave.phase);
      gl.uniform1f(u.uCapeAmp, capeWave.amp);
      gl.uniform2f(u.uCapeGust, capeWave.gustX || 0, capeWave.gustY || 0);
    } else {
      gl.uniform1i(u.uCapeWaveOn, 0);
    }

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, entry.tex);
    gl.uniform1i(u.uTex, 0);

    gl.bindVertexArray(quadVao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, colorFbo.fbo);
    gl.viewport(0, 0, pw, ph);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1i(u.uPass, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    if (hasLight && emissiveLight > 0.02) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, lightFbo.fbo);
      gl.viewport(0, 0, pw, ph);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform1i(u.uPass, 1);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }

  function presentSplit(pw, ph, hasLight, hitFlash = 0) {
    const outW = hasLight ? pw * 2 : pw;
    if (targetCanvas.width !== outW || targetCanvas.height !== ph) {
      targetCanvas.width = outW;
      targetCanvas.height = ph;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, outW, ph);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(presentProg.prog);
    const u = presentProg.u;
    gl.uniform2f(u.uDestSize, outW, ph);
    gl.bindVertexArray(quadVao);

    // Left [0..pw]: color (+ optional hitFlash)
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, colorFbo.tex);
    gl.uniform1i(u.uTex, 0);
    gl.uniform4f(u.uDestRect, 0, 0, pw, ph);
    gl.uniform1f(u.uHitFlash, hitFlash);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // Right [pw..pw*2]: additive light
    if (hasLight) {
      gl.bindTexture(gl.TEXTURE_2D, lightFbo.tex);
      gl.uniform4f(u.uDestRect, pw, 0, pw * 2, ph);
      gl.uniform1f(u.uHitFlash, 0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    gl.bindVertexArray(null);
  }

  // Standard rigged mob pose renderer (replaces CPU 2D Canvas renderMobPoseCanvas)
  function renderMobPose(cfg, parts, mats, visible, pad, scale = 1) {
    const [w, h] = cfg.size;
    const cw = w + pad * 2;
    const ch = h + pad * 2;
    const pw = Math.max(1, Math.round(cw * scale));
    const ph = Math.max(1, Math.round(ch * scale));
    ensureFbos(pw, ph);

    gl.bindFramebuffer(gl.FRAMEBUFFER, colorFbo.fbo);
    gl.viewport(0, 0, pw, ph);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    for (const partName of cfg.layers) {
      const img = parts[partName];
      if (!img || visible?.[partName] === false) continue;
      const mat = mats[partName] ?? [1, 0, 0, 1, 0, 0];
      drawTexturedMobPart(img, mat, cw, ch, pw, ph, pad);
    }

    presentSplit(pw, ph, false, 0);
    return {
      canvas: targetCanvas,
      colorSx: 0,
      lightSx: 0,
      pw,
      ph,
      hasLight: false,
    };
  }

  // Moss Golem PixelFX GPU renderer (replaces CPU renderMobPixelFx)
  function renderMossGolem(params) {
    const res = collectMobDrawOps(params);
    if (!res) return null;
    const { ops, cw, ch, pw, ph, scale, hitFlash, hasLight, mats } = res;
    ensureFbos(pw, ph);

    gl.bindFramebuffer(gl.FRAMEBUFFER, colorFbo.fbo);
    gl.viewport(0, 0, pw, ph);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (hasLight) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, lightFbo.fbo);
      gl.viewport(0, 0, pw, ph);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }

    pxScratch.length = 0;

    for (let i = 0; i < ops.length; i++) {
      const op = ops[i];
      if (op.type === 'px') {
        const [r, g, b] = unpackRGB01(op.col);
        const a = op.a;
        pxScratch.push(op.x, op.y, r * a, g * a, b * a, a);
        continue;
      }
      if (pxScratch.length > 0) flushPx(cw, ch, pw, ph, scale);

      if (op.type === 'part') {
        drawTexturedMobPart(op.img, op.mat, cw, ch, pw, ph, op.pad, {
          ...op.opts,
          hasLight: op.hasLight && hasLight,
        });
      } else if (op.type === 'cape') {
        drawTexturedMobPart(op.img, op.mat, cw, ch, pw, ph, op.pad, {
          offX: op.offX,
          offY: op.offY,
          capeWave: op.capeWave,
        });
      } else if (op.type === 'glow' && hasLight) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, lightFbo.fbo);
        gl.viewport(0, 0, pw, ph);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(glowProg.prog);
        const u = glowProg.u;
        gl.uniform2f(u.uLogicalSize, cw, ch);
        gl.uniform4f(u.uRect, op.cx - op.rad, op.cy - op.rad, op.cx + op.rad, op.cy + op.rad);
        gl.uniform2f(u.uCenter, op.cx, op.cy);
        gl.uniform1f(u.uInvRad, 1 / op.rad);
        gl.uniform3f(u.uRgb, op.r / 255, op.g / 255, op.b / 255);
        gl.uniform1f(u.uK, op.k);
        gl.bindVertexArray(quadVao);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      } else if (op.type === 'disc') {
        const [r, g, b] = unpackRGB01(op.col);
        const a = op.alpha;
        gl.bindFramebuffer(gl.FRAMEBUFFER, colorFbo.fbo);
        gl.viewport(0, 0, pw, ph);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(discProg.prog);
        const u = discProg.u;
        gl.uniform2f(u.uLogicalSize, cw, ch);
        gl.uniform4f(u.uRect, Math.floor(op.cx - op.rad), Math.floor(op.cy - op.rad), Math.ceil(op.cx + op.rad) + 1, Math.ceil(op.cy + op.rad) + 1);
        gl.uniform2f(u.uCenter, op.cx, op.cy);
        gl.uniform1f(u.uRad2, op.rad * op.rad);
        gl.uniform4f(u.uColor, r * a, g * a, b * a, a);
        gl.bindVertexArray(quadVao);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      } else if (op.type === 'poly') {
        polyScratch.length = 0;
        triangulateRibbonOrPoly(op.pts, polyScratch);
        const n = polyScratch.length;
        if (n >= 6) {
          if (polyBuf.length < n) polyBuf = new Float32Array(n * 2);
          for (let k = 0; k < n; k++) polyBuf[k] = polyScratch[k];
          const [r, g, b] = unpackRGB01(op.col);
          const a = op.alpha;
          gl.bindFramebuffer(gl.FRAMEBUFFER, colorFbo.fbo);
          gl.viewport(0, 0, pw, ph);
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          gl.useProgram(polyProg.prog);
          gl.uniform2f(polyProg.u.uLogicalSize, cw, ch);
          gl.uniform1f(polyProg.u.uMaxClipY, op.maxClipY);
          gl.uniform4f(polyProg.u.uColor, r * a, g * a, b * a, a);
          gl.bindVertexArray(polyVao);
          gl.bindBuffer(gl.ARRAY_BUFFER, polyVbo);
          gl.bufferData(gl.ARRAY_BUFFER, polyBuf.subarray(0, n), gl.STREAM_DRAW);
          gl.drawArrays(gl.TRIANGLES, 0, n / 2);
        }
      }
    }

    flushPx(cw, ch, pw, ph, scale);
    presentSplit(pw, ph, hasLight, hitFlash);
    return {
      canvas: targetCanvas,
      colorSx: 0,
      lightSx: hasLight ? pw : 0,
      pw,
      ph,
      hasLight,
      mats,
    };
  }

  function beginStageFrame(w = targetCanvas.width, h = targetCanvas.height) {
    if (targetCanvas.width !== w || targetCanvas.height !== h) {
      targetCanvas.width = w;
      targetCanvas.height = h;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  function blitStageQuad({ colorTex, lightTex = null, flipY = true, premulSrc = true, destX, destY, destW, destH, cam = null, alpha = 1, hitFlash = 0, overlay = null }) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, targetCanvas.width, targetCanvas.height);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(stageMobProg.prog);
    const u = stageMobProg.u;
    gl.uniform4f(u.uDestRect, destX, destY, destX + destW, destY + destH);
    gl.uniform3f(u.uCam, cam?.zoom ?? 1, cam?.panX ?? 0, cam?.panY ?? 0);
    gl.uniform1i(u.uFlipY, flipY ? 1 : 0);
    gl.uniform1i(u.uHasLight, lightTex ? 1 : 0);
    gl.uniform1i(u.uPremulSrc, premulSrc ? 1 : 0);
    gl.uniform1f(u.uAlpha, alpha);
    gl.uniform1f(u.uHitFlash, hitFlash);
    if (overlay && overlay[3] > 0.001) {
      gl.uniform4f(u.uOverlay, overlay[0], overlay[1], overlay[2], overlay[3]);
    } else {
      gl.uniform4f(u.uOverlay, 0, 0, 0, 0);
    }
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, colorTex);
    gl.uniform1i(u.uColorTex, 0);
    if (lightTex) {
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, lightTex);
      gl.uniform1i(u.uLightTex, 1);
    }
    gl.bindVertexArray(quadVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);
  }

  function renderMobPoseToStage(cfg, parts, mats, visible, pad, scale, stageOpts) {
    const [w, h] = cfg.size;
    const cw = w + pad * 2;
    const ch = h + pad * 2;
    const pw = Math.max(1, Math.round(cw * scale));
    const ph = Math.max(1, Math.round(ch * scale));
    ensureFbos(pw, ph);

    gl.bindFramebuffer(gl.FRAMEBUFFER, colorFbo.fbo);
    gl.viewport(0, 0, pw, ph);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    for (const partName of cfg.layers) {
      const img = parts[partName];
      if (!img || visible?.[partName] === false) continue;
      const mat = mats[partName] ?? [1, 0, 0, 1, 0, 0];
      drawTexturedMobPart(img, mat, cw, ch, pw, ph, pad);
    }

    blitStageQuad({
      colorTex: colorFbo.tex,
      lightTex: null,
      flipY: true,
      premulSrc: true,
      destX: stageOpts.destX,
      destY: stageOpts.destY,
      destW: stageOpts.destW,
      destH: stageOpts.destH,
      cam: stageOpts.cam,
      alpha: stageOpts.alpha ?? 1,
      hitFlash: 0,
      overlay: stageOpts.overlay ?? null,
    });
  }

  function renderMossGolemToStage(params, stageOpts) {
    const res = collectMobDrawOps(params);
    if (!res) return null;
    const { ops, cw, ch, pw, ph, scale, hitFlash, hasLight, mats } = res;
    ensureFbos(pw, ph);

    gl.bindFramebuffer(gl.FRAMEBUFFER, colorFbo.fbo);
    gl.viewport(0, 0, pw, ph);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    if (hasLight) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, lightFbo.fbo);
      gl.viewport(0, 0, pw, ph);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }

    pxScratch.length = 0;

    for (let i = 0; i < ops.length; i++) {
      const op = ops[i];
      if (op.type === 'px') {
        const [r, g, b] = unpackRGB01(op.col);
        const a = op.a;
        pxScratch.push(op.x, op.y, r * a, g * a, b * a, a);
        continue;
      }
      if (pxScratch.length > 0) flushPx(cw, ch, pw, ph, scale);

      if (op.type === 'part') {
        drawTexturedMobPart(op.img, op.mat, cw, ch, pw, ph, op.pad, {
          ...op.opts,
          hasLight: op.hasLight && hasLight,
        });
      } else if (op.type === 'cape') {
        drawTexturedMobPart(op.img, op.mat, cw, ch, pw, ph, op.pad, {
          offX: op.offX,
          offY: op.offY,
          capeWave: op.capeWave,
        });
      } else if (op.type === 'glow' && hasLight) {
        gl.bindFramebuffer(gl.FRAMEBUFFER, lightFbo.fbo);
        gl.viewport(0, 0, pw, ph);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE);
        gl.useProgram(glowProg.prog);
        const u = glowProg.u;
        gl.uniform2f(u.uLogicalSize, cw, ch);
        gl.uniform4f(u.uRect, op.cx - op.rad, op.cy - op.rad, op.cx + op.rad, op.cy + op.rad);
        gl.uniform2f(u.uCenter, op.cx, op.cy);
        gl.uniform1f(u.uInvRad, 1 / op.rad);
        gl.uniform3f(u.uRgb, op.r / 255, op.g / 255, op.b / 255);
        gl.uniform1f(u.uK, op.k);
        gl.bindVertexArray(quadVao);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      } else if (op.type === 'disc') {
        const [r, g, b] = unpackRGB01(op.col);
        const a = op.alpha;
        gl.bindFramebuffer(gl.FRAMEBUFFER, colorFbo.fbo);
        gl.viewport(0, 0, pw, ph);
        gl.enable(gl.BLEND);
        gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
        gl.useProgram(discProg.prog);
        const u = discProg.u;
        gl.uniform2f(u.uLogicalSize, cw, ch);
        gl.uniform4f(u.uRect, Math.floor(op.cx - op.rad), Math.floor(op.cy - op.rad), Math.ceil(op.cx + op.rad) + 1, Math.ceil(op.cy + op.rad) + 1);
        gl.uniform2f(u.uCenter, op.cx, op.cy);
        gl.uniform1f(u.uRad2, op.rad * op.rad);
        gl.uniform4f(u.uColor, r * a, g * a, b * a, a);
        gl.bindVertexArray(quadVao);
        gl.drawArrays(gl.TRIANGLES, 0, 6);
      } else if (op.type === 'poly') {
        polyScratch.length = 0;
        triangulateRibbonOrPoly(op.pts, polyScratch);
        const n = polyScratch.length;
        if (n >= 6) {
          if (polyBuf.length < n) polyBuf = new Float32Array(n * 2);
          for (let k = 0; k < n; k++) polyBuf[k] = polyScratch[k];
          const [r, g, b] = unpackRGB01(op.col);
          const a = op.alpha;
          gl.bindFramebuffer(gl.FRAMEBUFFER, colorFbo.fbo);
          gl.viewport(0, 0, pw, ph);
          gl.enable(gl.BLEND);
          gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
          gl.useProgram(polyProg.prog);
          gl.uniform2f(polyProg.u.uLogicalSize, cw, ch);
          gl.uniform1f(polyProg.u.uMaxClipY, op.maxClipY);
          gl.uniform4f(polyProg.u.uColor, r * a, g * a, b * a, a);
          gl.bindVertexArray(polyVao);
          gl.bindBuffer(gl.ARRAY_BUFFER, polyVbo);
          gl.bufferData(gl.ARRAY_BUFFER, polyBuf.subarray(0, n), gl.STREAM_DRAW);
          gl.drawArrays(gl.TRIANGLES, 0, n / 2);
        }
      }
    }

    flushPx(cw, ch, pw, ph, scale);

    blitStageQuad({
      colorTex: colorFbo.tex,
      lightTex: (hasLight && stageOpts.alive !== false) ? lightFbo.tex : null,
      flipY: true,
      premulSrc: true,
      destX: stageOpts.destX,
      destY: stageOpts.destY,
      destW: stageOpts.destW,
      destH: stageOpts.destH,
      cam: stageOpts.cam,
      alpha: stageOpts.alpha ?? 1,
      hitFlash,
      overlay: stageOpts.overlay ?? null,
    });
    return { mats };
  }

  function renderStaticSpriteToStage(img, stageOpts) {
    const entry = getImgTexture(img);
    if (!entry) return false;
    blitStageQuad({
      colorTex: entry.tex,
      lightTex: null,
      flipY: false,
      premulSrc: false,
      destX: stageOpts.destX,
      destY: stageOpts.destY,
      destW: stageOpts.destW,
      destH: stageOpts.destH,
      cam: stageOpts.cam,
      alpha: stageOpts.alpha ?? 1,
      hitFlash: 0,
      overlay: stageOpts.overlay ?? null,
    });
    return true;
  }

  function destroy() {
    for (const tex of trackedTextures) gl.deleteTexture(tex);
    trackedTextures.length = 0;
    if (colorFbo) {
      gl.deleteTexture(colorFbo.tex);
      gl.deleteFramebuffer(colorFbo.fbo);
    }
    if (lightFbo) {
      gl.deleteTexture(lightFbo.tex);
      gl.deleteFramebuffer(lightFbo.fbo);
    }
    gl.deleteBuffer(quadVbo);
    gl.deleteVertexArray(quadVao);
    gl.deleteBuffer(pxVbo);
    gl.deleteVertexArray(pxVao);
    gl.deleteBuffer(polyVbo);
    gl.deleteVertexArray(polyVao);
    gl.deleteProgram(partProg.prog);
    gl.deleteProgram(glowProg.prog);
    gl.deleteProgram(discProg.prog);
    gl.deleteProgram(pxProg.prog);
    gl.deleteProgram(polyProg.prog);
    gl.deleteProgram(presentProg.prog);
    gl.deleteProgram(stageMobProg.prog);
  }

  return {
    gl,
    canvas: targetCanvas,
    beginStageFrame,
    renderMobPoseToStage,
    renderMossGolemToStage,
    renderStaticSpriteToStage,
    renderMobPose,
    renderMossGolem,
    destroy,
  };
}
