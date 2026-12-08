// Chronicle Keeper — 240fps+ WebGL2 GPU Stage Atmosphere & Dual-Kawase Bloom Engine
// Moves #hd2d-fg's per-frame CPU radial gradients (ambient fireflies/embers/wisps/crystals,
// lantern/crystal halos, actor glows, AoE mood washes, impact flashes, loot pillars) AND
// the 3-band effect bloom pyramid onto ONE batched WebGL2 context.

function compileShader(gl, type, src) {
  const sh = gl.createShader(type);
  gl.shaderSource(sh, src);
  gl.compileShader(sh);
  if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
    const log = gl.getShaderInfoLog(sh) || 'unknown shader error';
    gl.deleteShader(sh);
    throw new Error(`GPU stage-fx shader compile failed: ${log}`);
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
    throw new Error(`GPU stage-fx program link failed: ${log}`);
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

// Instanced 3-stop smooth radial glow (handles motes, actor glows, halos, AoE mood, flashes, loot orbs)
const GLOW_INST_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aCorner;   // [-1..1] x [-1..1]
layout(location = 1) in vec4 aGeom;     // cx, cy, rx, ry (in screen 960x540 space)
layout(location = 2) in vec4 aCol0;     // inner r, g, b, a (0..1)
layout(location = 3) in vec4 aCol1;     // mid   r, g, b, a (0..1)
layout(location = 4) in vec2 aStop;     // (midStop, shape: 0=radial, 1=verticalPillar)

uniform vec2 uSize; // (960, 540)

out vec2 vLocal;
out vec4 vCol0;
out vec4 vCol1;
out vec2 vStop;

void main() {
  vec2 px;
  if (aStop.y > 0.5) {
    // Vertical pillar anchored at bottom-center (cx, cy) going up by ry, half-width rx
    float u = aCorner.x;          // -1..1 across width
    float v = 0.5 - 0.5 * aCorner.y; // 0 at bottom (cy), 1 at top (cy - ry)
    px = vec2(aGeom.x + u * aGeom.z, aGeom.y - v * aGeom.w);
    vLocal = vec2(u, v);
  } else {
    px = aGeom.xy + aCorner * aGeom.zw;
    vLocal = aCorner;
  }
  float ndcX = (px.x / uSize.x) * 2.0 - 1.0;
  float ndcY = 1.0 - (px.y / uSize.y) * 2.0;
  gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);
  vCol0 = aCol0;
  vCol1 = aCol1;
  vStop = aStop;
}
`;

const GLOW_INST_FS = `#version 300 es
precision highp float;
in vec2 vLocal;
in vec4 vCol0;
in vec4 vCol1;
in vec2 vStop;

out vec4 fragColor;

void main() {
  float mid = max(0.01, min(0.98, vStop.x));
  vec4 c;
  if (vStop.y > 0.5) {
    // Vertical light pillar: smooth horizontal edge fade + 3-stop vertical gradient (0=bottom, 1=top)
    float t = clamp(vLocal.y, 0.0, 1.0);
    if (t < mid) {
      c = mix(vCol0, vCol1, t / mid);
    } else {
      c = mix(vCol1, vec4(vCol1.rgb, 0.0), (t - mid) / (1.0 - mid));
    }
    float edgeX = 1.0 - abs(vLocal.x);
    c.a *= smoothstep(0.0, 0.35, edgeX);
  } else {
    float r = length(vLocal);
    if (r >= 1.0) discard;
    if (r < mid) {
      c = mix(vCol0, vCol1, r / mid);
    } else {
      c = mix(vCol1, vec4(vCol1.rgb, 0.0), (r - mid) / (1.0 - mid));
    }
  }
  // Additive premultiplied contribution
  vec3 rgb = c.rgb * c.a;
  fragColor = vec4(rgb, max(rgb.r, max(rgb.g, rgb.b)));
}
`;

// Fullscreen quad VS for Dual Kawase Bloom passes
const FSQ_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos; // [-1..1]
out vec2 vUv;
void main() {
  gl_Position = vec4(aPos, 0.0, 1.0);
  vUv = aPos * 0.5 + 0.5;
}
`;

// Dual Kawase 5-tap blur downsample/upsample
const KAWASE_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTex;
uniform vec2 uHalfPixel;
uniform float uSpread;
out vec4 fragColor;
void main() {
  vec2 o = uHalfPixel * uSpread;
  vec4 sum = texture(uTex, vUv) * 4.0;
  sum += texture(uTex, vUv + vec2( o.x,  o.y));
  sum += texture(uTex, vUv + vec2(-o.x,  o.y));
  sum += texture(uTex, vUv + vec2( o.x, -o.y));
  sum += texture(uTex, vUv + vec2(-o.x, -o.y));
  fragColor = sum * 0.125;
}
`;

// Composite 3 bloom tiers (tight + mid + wide) with exact camera transform onto 960x540
const BLOOM_COMP_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos; // [-1..1]
uniform vec3 uCam; // (zoom, panNdcX, panNdcY)
out vec2 vUv;
void main() {
  // Match Hd2dStage.applyCamTransform: translate(w/2,h/2), scale(zoom), translate(-w/2 - panX, -h/2 - panY)
  vec2 p = (aPos - vec2(uCam.y, -uCam.z)) * uCam.x;
  gl_Position = vec4(p, 0.0, 1.0);
  // Flip Y because source 2D canvas was uploaded with UNPACK_FLIP_Y_WEBGL = true
  vUv = aPos * 0.5 + 0.5;
}
`;

const BLOOM_COMP_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uTight;
uniform sampler2D uMid;
uniform sampler2D uWide;
uniform vec3 uWeights; // (tightW, midW, wideW)
out vec4 fragColor;
void main() {
  vec3 c = texture(uTight, vUv).rgb * uWeights.x
         + texture(uMid,   vUv).rgb * uWeights.y
         + texture(uWide,  vUv).rgb * uWeights.z;
  float a = clamp(max(c.r, max(c.g, c.b)), 0.0, 1.0);
  fragColor = vec4(c, a);
}
`;

const FLOATS_PER_INST = 14; // aGeom(4) + aCol0(4) + aCol1(4) + aStop(2)

export function createGpuStageFx(width = 960, height = 540, domCanvas = null) {
  const isDirectDom = Boolean(domCanvas);
  const canvas = domCanvas || document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const gl = canvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: false,
    powerPreference: 'high-performance',
  });
  if (!gl) {
    throw new Error('WebGL2 unavailable for GpuStageFx');
  }

  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  gl.disable(gl.DITHER);

  const glowProg = makeProgram(gl, GLOW_INST_VS, GLOW_INST_FS);
  const kawaseProg = makeProgram(gl, FSQ_VS, KAWASE_FS);
  const bloomCompProg = makeProgram(gl, BLOOM_COMP_VS, BLOOM_COMP_FS);

  // Fullscreen quad VAO
  const fsqVao = gl.createVertexArray();
  const fsqVbo = gl.createBuffer();
  gl.bindVertexArray(fsqVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, fsqVbo);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([
    -1, -1, 1, -1, -1, 1,
     1, -1, 1,  1, -1, 1,
  ]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  // Instanced glow VAO
  const instVao = gl.createVertexArray();
  const instVbo = gl.createBuffer();
  gl.bindVertexArray(instVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, fsqVbo);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

  gl.bindBuffer(gl.ARRAY_BUFFER, instVbo);
  const stride = FLOATS_PER_INST * 4;
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, stride, 0);
  gl.vertexAttribDivisor(1, 1);
  gl.enableVertexAttribArray(2);
  gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 16);
  gl.vertexAttribDivisor(2, 1);
  gl.enableVertexAttribArray(3);
  gl.vertexAttribPointer(3, 4, gl.FLOAT, false, stride, 32);
  gl.vertexAttribDivisor(3, 1);
  gl.enableVertexAttribArray(4);
  gl.vertexAttribPointer(4, 2, gl.FLOAT, false, stride, 48);
  gl.vertexAttribDivisor(4, 1);
  gl.bindVertexArray(null);

  // Dual Kawase Bloom Pyramid FBOs (replaces 6 CPU 2D blur canvases!)
  function makeLinearFbo(w, h) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, w, h };
  }

  const srcTex = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, srcTex);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);

  const pyrTight = makeLinearFbo(240, 135);
  const pyrMidA  = makeLinearFbo(120, 68);
  const pyrMidB  = makeLinearFbo(120, 68);
  const pyrWideA = makeLinearFbo(60, 34);
  const pyrWideB = makeLinearFbo(60, 34);

  let instCapacity = 256;
  let instData = new Float32Array(instCapacity * FLOATS_PER_INST);
  let instCount = 0;
  let hasDrawnAnything = false;

  function ensureCapacity(n) {
    if (n <= instCapacity) return;
    instCapacity = Math.max(n, instCapacity * 2);
    const next = new Float32Array(instCapacity * FLOATS_PER_INST);
    next.set(instData);
    instData = next;
  }

  function transformPoint(x, y, cam) {
    if (!cam) return [x, y, 1];
    const zoom = cam.zoom ?? 1;
    const panX = cam.panX ?? 0;
    const panY = cam.panY ?? 0;
    if (zoom === 1 && panX === 0 && panY === 0) return [x, y, 1];
    const w = canvas.width;
    const h = canvas.height;
    const sx = w / 480;
    const sy = h / 270;
    const tx = (x - w * 0.5 - panX * sx) * zoom + w * 0.5;
    const ty = (y - h * 0.5 - panY * sy) * zoom + h * 0.5;
    return [tx, ty, zoom];
  }

  function beginFrame(w = canvas.width, h = canvas.height) {
    if (canvas.width !== w || canvas.height !== h) {
      canvas.width = w;
      canvas.height = h;
    }
    instCount = 0;
    hasDrawnAnything = false;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
  }

  function pushRadialGlow({
    cx, cy, rx, ry = rx,
    r0 = 1, g0 = 1, b0 = 1, a0 = 0.25,
    r1 = r0, g1 = g0, b1 = b0, a1 = a0 * 0.45,
    midStop = 0.45,
    cam = null,
  }) {
    if (rx <= 0.5 || ry <= 0.5 || (a0 <= 0.002 && a1 <= 0.002)) return;
    const [tx, ty, z] = transformPoint(cx, cy, cam);
    ensureCapacity(instCount + 1);
    const o = instCount * FLOATS_PER_INST;
    instData[o] = tx;
    instData[o + 1] = ty;
    instData[o + 2] = rx * z;
    instData[o + 3] = ry * z;
    instData[o + 4] = r0;
    instData[o + 5] = g0;
    instData[o + 6] = b0;
    instData[o + 7] = a0;
    instData[o + 8] = r1;
    instData[o + 9] = g1;
    instData[o + 10] = b1;
    instData[o + 11] = a1;
    instData[o + 12] = midStop;
    instData[o + 13] = 0.0;
    instCount++;
  }

  function pushVerticalPillar({
    cx, bottomY, width: pw, height: ph,
    r = 1, g = 0.85, b = 0.35, a = 0.25,
    midStop = 0.22,
    cam = null,
  }) {
    if (pw <= 0.5 || ph <= 1 || a <= 0.002) return;
    const [tx, ty, z] = transformPoint(cx, bottomY, cam);
    ensureCapacity(instCount + 1);
    const o = instCount * FLOATS_PER_INST;
    instData[o] = tx;
    instData[o + 1] = ty;
    instData[o + 2] = pw * 0.5 * z;
    instData[o + 3] = ph * z;
    instData[o + 4] = 1.0;
    instData[o + 5] = 1.0;
    instData[o + 6] = 1.0;
    instData[o + 7] = a * 0.9;
    instData[o + 8] = r;
    instData[o + 9] = g;
    instData[o + 10] = b;
    instData[o + 11] = a;
    instData[o + 12] = midStop;
    instData[o + 13] = 1.0;
    instCount++;
  }

  function flushInstancedGlows() {
    if (instCount === 0) return;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(glowProg.prog);
    gl.uniform2f(glowProg.u.uSize, canvas.width, canvas.height);
    gl.bindVertexArray(instVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, instVbo);
    gl.bufferData(gl.ARRAY_BUFFER, instData.subarray(0, instCount * FLOATS_PER_INST), gl.STREAM_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, instCount);
    gl.bindVertexArray(null);
    instCount = 0;
    hasDrawnAnything = true;
  }

  function runKawasePass(inTex, inW, inH, outFbo, spread) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, outFbo.fbo);
    gl.viewport(0, 0, outFbo.w, outFbo.h);
    gl.disable(gl.BLEND);
    gl.useProgram(kawaseProg.prog);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, inTex);
    gl.uniform1i(kawaseProg.u.uTex, 0);
    gl.uniform2f(kawaseProg.u.uHalfPixel, 0.5 / inW, 0.5 / inH);
    gl.uniform1f(kawaseProg.u.uSpread, spread);
    gl.bindVertexArray(fsqVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  // GPU 3-Band Dual-Kawase Bloom Pyramid (replaces 6 CPU 2D blur canvases in paintEffectBloom!)
  function renderBloomFromCanvas(sourceCanvas, tightW, midW, wideW, cam = null) {
    if (!sourceCanvas) return;
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
    gl.bindTexture(gl.TEXTURE_2D, srcTex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, sourceCanvas);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

    const sw = sourceCanvas.width || 480;
    const sh = sourceCanvas.height || 270;
    runKawasePass(srcTex, sw, sh, pyrTight, 1.0);
    runKawasePass(pyrTight.tex, pyrTight.w, pyrTight.h, pyrMidA, 1.5);
    runKawasePass(pyrMidA.tex, pyrMidA.w, pyrMidA.h, pyrMidB, 2.2);
    runKawasePass(pyrMidB.tex, pyrMidB.w, pyrMidB.h, pyrWideA, 1.8);
    runKawasePass(pyrWideA.tex, pyrWideA.w, pyrWideA.h, pyrWideB, 2.8);

    const zoom = cam?.zoom ?? 1;
    const panNdcX = ((cam?.panX ?? 0) / 480) * 2;
    const panNdcY = ((cam?.panY ?? 0) / 270) * 2;

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(bloomCompProg.prog);
    gl.uniform3f(bloomCompProg.u.uCam, zoom, panNdcX, panNdcY);
    gl.uniform3f(bloomCompProg.u.uWeights, tightW, midW, wideW);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, pyrTight.tex);
    gl.uniform1i(bloomCompProg.u.uTight, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, pyrMidB.tex);
    gl.uniform1i(bloomCompProg.u.uMid, 1);
    gl.activeTexture(gl.TEXTURE2);
    gl.bindTexture(gl.TEXTURE_2D, pyrWideB.tex);
    gl.uniform1i(bloomCompProg.u.uWide, 2);

    gl.bindVertexArray(fsqVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);
    hasDrawnAnything = true;
  }

  function presentTo(fctx) {
    flushInstancedGlows();
    // Direct DOM WebGL2 canvas (#webgl-stage-fx with mix-blend-mode: screen) needs ZERO 2D drawImage interop!
    if (isDirectDom || !hasDrawnAnything || !fctx) return;
    fctx.save();
    fctx.setTransform(1, 0, 0, 1, 0, 0);
    fctx.globalCompositeOperation = 'lighter';
    fctx.globalAlpha = 1;
    fctx.drawImage(canvas, 0, 0);
    fctx.restore();
  }

  function destroy() {
    gl.deleteTexture(srcTex);
    for (const p of [pyrTight, pyrMidA, pyrMidB, pyrWideA, pyrWideB]) {
      gl.deleteTexture(p.tex);
      gl.deleteFramebuffer(p.fbo);
    }
    gl.deleteBuffer(fsqVbo);
    gl.deleteVertexArray(fsqVao);
    gl.deleteBuffer(instVbo);
    gl.deleteVertexArray(instVao);
    gl.deleteProgram(glowProg.prog);
    gl.deleteProgram(kawaseProg.prog);
    gl.deleteProgram(bloomCompProg.prog);
  }

  return {
    gl,
    canvas,
    beginFrame,
    pushRadialGlow,
    pushVerticalPillar,
    flushInstancedGlows,
    renderBloomFromCanvas,
    presentTo,
    destroy,
  };
}
