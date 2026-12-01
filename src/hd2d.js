const STAGES = {
  a: { braziers: [[0.208, 0.348], [0.782, 0.348]] },
  b: { braziers: [[0.256, 0.324], [0.735, 0.324]] },
};

const VS_SRC = `
attribute vec2 a_pos;
varying vec2 v_uv;
void main() {
  v_uv = vec2(a_pos.x * 0.5 + 0.5, 0.5 - a_pos.y * 0.5);
  gl_Position = vec4(a_pos, 0.0, 1.0);
}
`;

const FS_SRC = `
precision highp float;
varying vec2 v_uv;

uniform sampler2D u_rgb;
uniform sampler2D u_depth;
uniform float u_time;
uniform float u_yaw;
uniform float u_pitch;
uniform float u_volcanic;
uniform float u_torch;
uniform vec2 u_b1;
uniform vec2 u_b2;
uniform vec4 u_fl0;
uniform vec4 u_fc0;
uniform vec4 u_fl1;
uniform vec4 u_fc1;
uniform vec4 u_fl2;
uniform vec4 u_fc2;

float hash21(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
    u.y
  );
}

float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 3; i++) {
    v += a * noise(p);
    p = p * 2.05 + vec2(13.1, 7.7);
    a *= 0.5;
  }
  return v;
}

vec3 sampleCrispPixel(vec2 uv) {
  vec2 res = vec2(270.0, 480.0);
  vec2 snapped = (floor(uv * res) + 0.5) / res;
  return texture2D(u_rgb, snapped).rgb;
}

vec3 sampleBokeh(vec2 uv, float radius) {
  vec2 aspect = vec2(1.0, 270.0 / 480.0);
  vec2 r1 = aspect * radius * 0.48;
  vec2 r2 = aspect * radius;
  vec3 acc = vec3(0.0);
  float wsum = 0.0;

  vec3 c0 = texture2D(u_rgb, uv).rgb;
  float w0 = 1.6 + dot(c0, vec3(0.3, 0.5, 0.2)) * 0.5;
  acc += c0 * w0; wsum += w0;

  // Inner 4-tap diamond
  vec3 s1 = texture2D(u_rgb, clamp(uv + vec2( r1.x,  0.0), 0.002, 0.998)).rgb;
  vec3 s2 = texture2D(u_rgb, clamp(uv + vec2(-r1.x,  0.0), 0.002, 0.998)).rgb;
  vec3 s3 = texture2D(u_rgb, clamp(uv + vec2( 0.0,  r1.y), 0.002, 0.998)).rgb;
  vec3 s4 = texture2D(u_rgb, clamp(uv + vec2( 0.0, -r1.y), 0.002, 0.998)).rgb;
  vec3 inner = (s1 + s2 + s3 + s4);
  acc += inner * 1.15; wsum += 4.60;

  // Outer 8-tap circular bokeh ring with highlight weighting
  vec2 o0 = vec2( 1.0,  0.0) * r2;
  vec2 o1 = vec2(-1.0,  0.0) * r2;
  vec2 o2 = vec2( 0.0,  1.0) * r2;
  vec2 o3 = vec2( 0.0, -1.0) * r2;
  vec2 o4 = vec2( 0.707,  0.707) * r2;
  vec2 o5 = vec2(-0.707,  0.707) * r2;
  vec2 o6 = vec2( 0.707, -0.707) * r2;
  vec2 o7 = vec2(-0.707, -0.707) * r2;

  vec3 t0 = texture2D(u_rgb, clamp(uv + o0, 0.002, 0.998)).rgb;
  vec3 t1 = texture2D(u_rgb, clamp(uv + o1, 0.002, 0.998)).rgb;
  vec3 t2 = texture2D(u_rgb, clamp(uv + o2, 0.002, 0.998)).rgb;
  vec3 t3 = texture2D(u_rgb, clamp(uv + o3, 0.002, 0.998)).rgb;
  vec3 t4 = texture2D(u_rgb, clamp(uv + o4, 0.002, 0.998)).rgb;
  vec3 t5 = texture2D(u_rgb, clamp(uv + o5, 0.002, 0.998)).rgb;
  vec3 t6 = texture2D(u_rgb, clamp(uv + o6, 0.002, 0.998)).rgb;
  vec3 t7 = texture2D(u_rgb, clamp(uv + o7, 0.002, 0.998)).rgb;

  float k0 = 0.85 + pow(max(t0.r, max(t0.g, t0.b)), 3.0) * 1.4;
  float k1 = 0.85 + pow(max(t1.r, max(t1.g, t1.b)), 3.0) * 1.4;
  float k2 = 0.85 + pow(max(t2.r, max(t2.g, t2.b)), 3.0) * 1.4;
  float k3 = 0.85 + pow(max(t3.r, max(t3.g, t3.b)), 3.0) * 1.4;
  float k4 = 0.85 + pow(max(t4.r, max(t4.g, t4.b)), 3.0) * 1.4;
  float k5 = 0.85 + pow(max(t5.r, max(t5.g, t5.b)), 3.0) * 1.4;
  float k6 = 0.85 + pow(max(t6.r, max(t6.g, t6.b)), 3.0) * 1.4;
  float k7 = 0.85 + pow(max(t7.r, max(t7.g, t7.b)), 3.0) * 1.4;

  acc += t0 * k0 + t1 * k1 + t2 * k2 + t3 * k3 + t4 * k4 + t5 * k5 + t6 * k6 + t7 * k7;
  wsum += k0 + k1 + k2 + k3 + k4 + k5 + k6 + k7;
  return acc / wsum;
}

vec3 floorPool(vec2 uv, vec4 lightPosRad, vec4 lightColPow, vec3 bumpN) {
  if (lightPosRad.z <= 0.001 || lightColPow.a <= 0.001) return vec3(0.0);
  // Elliptical ground projection so the light lies flat on the 2.5D flagstones
  vec2 delta = (uv - lightPosRad.xy) * vec2(1.0, 2.35);
  float dist = length(delta) / lightPosRad.z;
  float atten = exp(-dist * dist * 2.15);
  vec3 ldir = normalize(vec3(lightPosRad.xy - uv, 0.16));
  float ndotl = 0.72 + 0.42 * max(0.0, dot(bumpN, ldir));
  return lightColPow.rgb * lightColPow.a * atten * ndotl;
}

void main() {
  // Subtle margin zoom so parallax sway never exposes edges
  vec2 baseUV = vec2((v_uv.x - 0.5) * 0.94 + 0.5, v_uv.y * 0.97 + 0.012);
  vec2 uv = baseUV;
  float d = texture2D(u_depth, uv).r;
  for (int i = 0; i < 4; i++) {
    float disp = (d - 0.58);
    uv = clamp(baseUV + vec2(u_yaw * disp, u_pitch * disp * 0.45), 0.002, 0.998);
    d = texture2D(u_depth, uv).r;
  }

  // Brazier flame heat-ripple
  float dB1 = length((uv - u_b1) * vec2(1.0, 1.777));
  float dB2 = length((uv - u_b2) * vec2(1.0, 1.777));
  float flameHeat = exp(-dB1 * 30.0) + exp(-dB2 * 30.0);
  uv.x += sin(u_time * 15.0 + uv.y * 115.0) * 0.0022 * flameHeat;
  uv.y -= abs(cos(u_time * 11.5 + uv.x * 78.0)) * 0.0016 * flameHeat;

  // Octopath II HD-2D Tilt-Shift Depth of Field:
  // Far distance (cathedral/mountains/chasm) + closest foreground ledge get creamy bokeh blur;
  // Mid-ground Gothic parapet & battle flagstones stay RAZOR-SHARP 1:1 pixel art!
  float farBlur = smoothstep(0.45, 0.14, d);
  float nearBlur = smoothstep(0.87, 0.98, d);
  float blurAmt = max(farBlur * 0.88, nearBlur * 0.72);

  vec3 crispCol = sampleCrispPixel(uv);
  vec3 col = crispCol;
  if (blurAmt > 0.02) {
    vec3 bokehCol = sampleBokeh(uv, blurAmt * 0.0096);
    col = mix(crispCol, bokehCol, smoothstep(0.02, 0.28, blurAmt));
  }

  // Subtle wet puddle shimmer on bright warm reflections near rear courtyard
  float floorMask = smoothstep(0.35, 0.40, uv.y) * smoothstep(0.92, 0.85, uv.y);
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  float warmMask = clamp((col.r - col.b) * 1.9, 0.0, 1.0);
  float puddleZone = smoothstep(0.38, 0.44, uv.y) * smoothstep(0.62, 0.52, uv.y);
  if (puddleZone > 0.05 && warmMask > 0.25 && lum > 0.30) {
    vec2 rUV = uv + vec2(sin(u_time * 4.8 + uv.y * 150.0) * 0.0014 * puddleZone, 0.0);
    col = mix(col, texture2D(u_rgb, rUV).rgb, 0.45);
  }

  // Luminance-derived micro-bump normal for live 3D firelight & character floor lighting
  vec2 px = vec2(1.0 / 270.0, 1.0 / 480.0);
  float lumR = dot(texture2D(u_rgb, uv + vec2(px.x, 0.0)).rgb, vec3(0.3, 0.59, 0.11));
  float lumD = dot(texture2D(u_rgb, uv + vec2(0.0, px.y)).rgb, vec3(0.3, 0.59, 0.11));
  vec3 bumpN = normalize(vec3((lum - lumR) * 4.2, (lum - lumD) * 4.2, 1.0));

  // Warm flickering HD-2D brazier bloom halos
  float fl1 = 0.87 + 0.13 * sin(u_time * 11.3 + 0.5) * cos(u_time * 5.9);
  float fl2 = 0.87 + 0.13 * sin(u_time * 9.8 + 2.4) * cos(u_time * 6.8);
  col += vec3(1.0, 0.52, 0.14) * exp(-dB1 * 7.2) * 0.26 * fl1 * u_torch
       + vec3(1.0, 0.88, 0.54) * exp(-dB1 * 22.0) * 0.34 * fl1
       + vec3(1.0, 0.52, 0.14) * exp(-dB2 * 7.2) * 0.26 * fl2 * u_torch
       + vec3(1.0, 0.88, 0.54) * exp(-dB2 * 22.0) * 0.34 * fl2;

  // Dynamic firelight glint + LIVE FIGHTER FLOOR LIGHT POOLS (Ignis Rex flame, casting magic, active hero)
  if (floorMask > 0.01) {
    vec3 l1 = normalize(vec3(u_b1 - uv, 0.22));
    vec3 l2 = normalize(vec3(u_b2 - uv, 0.22));
    float spec1 = pow(max(0.0, dot(bumpN, l1)), 4.0) * exp(-dB1 * 3.4) * (fl1 - 0.80);
    float spec2 = pow(max(0.0, dot(bumpN, l2)), 4.0) * exp(-dB2 * 3.4) * (fl2 - 0.80);
    col += vec3(1.0, 0.62, 0.24) * (spec1 + spec2) * floorMask * 1.25 * u_torch;

    vec3 dynLight = floorPool(uv, u_fl0, u_fc0, bumpN)
                  + floorPool(uv, u_fl1, u_fc1, bumpN)
                  + floorPool(uv, u_fl2, u_fc2, bumpN);
    col += dynLight * floorMask * (0.65 + lum * 0.90);
  }

  // Atmospheric distance mist + drifting chasm fog
  float farHaze = smoothstep(0.46, 0.12, d) * smoothstep(0.04, 0.24, uv.y);
  vec3 hazeCol = mix(vec3(0.14, 0.22, 0.42), vec3(0.42, 0.16, 0.12), u_volcanic * 0.65);
  col = mix(col, hazeCol, farHaze * 0.16);

  float chasmMask = smoothstep(0.50, 0.34, d) * smoothstep(0.14, 0.25, uv.y) * smoothstep(0.39, 0.30, uv.y);
  if (chasmMask > 0.01) {
    float m1 = fbm(vec2(uv.x * 4.0 + u_time * 0.022, uv.y * 7.0));
    float m2 = fbm(vec2(uv.x * 6.2 - u_time * 0.016, uv.y * 8.5 + 2.1));
    float mistAmt = smoothstep(0.32, 0.78, m1 * 0.6 + m2 * 0.4) * chasmMask;
    vec3 mistCol = mix(vec3(0.24, 0.38, 0.64), vec3(0.92, 0.30, 0.10), u_volcanic * 0.78);
    col = mix(col, mistCol, mistAmt * (0.24 + u_volcanic * 0.18));
  }

  // Round 3 volcanic chasm glow (smooth Gaussian bell, zero hard cutoff)
  if (u_volcanic > 0.01) {
    float vPulse = 0.86 + 0.14 * sin(u_time * 2.8 + uv.x * 4.2);
    float skyBand = exp(-pow((uv.y - 0.25) / 0.10, 2.0)) * smoothstep(0.38, 0.29, uv.y);
    float darkSkyOnly = smoothstep(0.52, 0.24, d);
    col += vec3(0.94, 0.26, 0.07) * skyBand * darkSkyOnly * u_volcanic * vPulse * 0.36;
    float rearFloor = floorMask * smoothstep(0.72, 0.38, uv.y) * smoothstep(0.10, 0.50, lum);
    col += vec3(0.72, 0.18, 0.05) * rearFloor * u_volcanic * vPulse * 0.18;
  }

  // Soft diagonal volumetric moonlight shafts across the blurred upper diorama
  float rayX = (uv.x + u_yaw * 0.18) * 3.6 - uv.y * 2.0;
  float ray = pow(0.5 + 0.5 * sin(rayX * 3.14159 + u_time * 0.20), 3.2) * smoothstep(0.42, 0.08, uv.y) * smoothstep(0.02, 0.13, uv.y);
  vec3 rayCol = mix(vec3(0.48, 0.72, 1.0), vec3(1.0, 0.56, 0.26), u_volcanic * 0.42);
  col += rayCol * ray * 0.065;

  // Gentle HD-2D lens vignette framing the top HUD and bottom command deck
  vec2 vig = (v_uv - 0.5) * vec2(1.22, 1.12);
  float vigAmt = smoothstep(0.38, 0.88, dot(vig, vig));
  col *= (1.0 - vigAmt * 0.26);

  gl_FragColor = vec4(col, 1.0);
}
`;

export class Hd2dStage {
  constructor(bgCanvas, fgCanvas, assets) {
    this.bgCanvas = bgCanvas;
    this.fgCanvas = fgCanvas;
    this.assets = assets;
    this.fctx = fgCanvas ? fgCanvas.getContext('2d') : null;
    this.gl = bgCanvas ? bgCanvas.getContext('webgl', { antialias: true, alpha: false }) : null;
    this.fallbackCtx = !this.gl && bgCanvas ? bgCanvas.getContext('2d') : null;
    this.prog = null;
    this.textures = {};
    this.volcanic = 0;
    this.torch = 1;
    this.yaw = 0;
    this.particles = Array.from({ length: 42 }, (_, i) => ({
      x: (i * 73.1) % 540,
      y: (i * 137.7) % 960,
      z: i < 11 ? 1.85 + (i % 5) * 0.42 : 0.45 + (i % 7) * 0.16,
      vy: 14 + (i % 9) * 4.6,
      vx: -8 + (i % 7) * 2.8,
      phase: i * 1.37,
    }));
    if (this.gl && assets) this.initGL(assets);
  }

  initGL(assets) {
    const gl = this.gl;
    const compile = (type, src) => {
      const sh = gl.createShader(type);
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) return null;
      return sh;
    };
    const vs = compile(gl.VERTEX_SHADER, VS_SRC);
    const fs = compile(gl.FRAGMENT_SHADER, FS_SRC);
    if (!vs || !fs) return;
    const prog = gl.createProgram();
    gl.attachShader(prog, vs);
    gl.attachShader(prog, fs);
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
    const buf = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, -1, 1, 1, -1, 1, 1]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(prog, 'a_pos');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.useProgram(prog);
    this.prog = {
      u_rgb: gl.getUniformLocation(prog, 'u_rgb'),
      u_depth: gl.getUniformLocation(prog, 'u_depth'),
      u_time: gl.getUniformLocation(prog, 'u_time'),
      u_yaw: gl.getUniformLocation(prog, 'u_yaw'),
      u_pitch: gl.getUniformLocation(prog, 'u_pitch'),
      u_volcanic: gl.getUniformLocation(prog, 'u_volcanic'),
      u_torch: gl.getUniformLocation(prog, 'u_torch'),
      u_b1: gl.getUniformLocation(prog, 'u_b1'),
      u_b2: gl.getUniformLocation(prog, 'u_b2'),
      u_fl0: gl.getUniformLocation(prog, 'u_fl0'),
      u_fc0: gl.getUniformLocation(prog, 'u_fc0'),
      u_fl1: gl.getUniformLocation(prog, 'u_fl1'),
      u_fc1: gl.getUniformLocation(prog, 'u_fc1'),
      u_fl2: gl.getUniformLocation(prog, 'u_fl2'),
      u_fc2: gl.getUniformLocation(prog, 'u_fc2'),
    };
    const makeTex = (img) => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      return tex;
    };
    for (const id of ['a', 'b']) {
      if (assets[id]?.rgb && assets[id]?.depth) {
        this.textures[id] = { rgb: makeTex(assets[id].rgb), depth: makeTex(assets[id].depth) };
      }
    }
  }

  spriteShift(y) {
    const t = Math.max(0, Math.min(1, (y / 480 - 0.371) / 0.512));
    const depth = 0.58 + t * 0.30;
    return -this.yaw * (depth - 0.58) * 270 / 0.94;
  }

  screenToStageUV(x, y) {
    const nx = x / 270;
    const ny = y / 480;
    return [(nx - 0.5) * 0.94 + 0.5, ny * 0.97 + 0.012];
  }

  draw(battle, reduceMotion, floorLights = []) {
    const now = battle.now;
    const round = battle.round || 1;
    const stageId = round >= 3 ? 'b' : 'a';
    const enraged = battle.enemies?.some((e) => e.enraged && e.hp > 0);
    const targetVolc = round >= 3 ? (enraged ? 1.0 : 0.76) : round === 2 ? 0.22 : 0.0;
    const targetTorch = round >= 3 ? (enraged ? 1.55 : 1.36) : round === 2 ? 1.16 : 1.0;
    this.volcanic += (targetVolc - this.volcanic) * 0.08;
    this.torch += (targetTorch - this.torch) * 0.08;
    this.yaw = reduceMotion ? 0 : Math.sin(now * 0.48) * 0.018;
    const pitch = reduceMotion ? 0 : Math.cos(now * 0.34) * 0.006;

    if (this.gl && this.prog && this.textures[stageId]) {
      const gl = this.gl;
      const st = STAGES[stageId];
      gl.viewport(0, 0, this.bgCanvas.width, this.bgCanvas.height);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, this.textures[stageId].rgb);
      gl.uniform1i(this.prog.u_rgb, 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, this.textures[stageId].depth);
      gl.uniform1i(this.prog.u_depth, 1);
      gl.uniform1f(this.prog.u_time, reduceMotion ? 0 : now);
      gl.uniform1f(this.prog.u_yaw, this.yaw);
      gl.uniform1f(this.prog.u_pitch, pitch);
      gl.uniform1f(this.prog.u_volcanic, this.volcanic);
      gl.uniform1f(this.prog.u_torch, this.torch);
      gl.uniform2fv(this.prog.u_b1, st.braziers[0]);
      gl.uniform2fv(this.prog.u_b2, st.braziers[1]);

      const flKeys = [
        [this.prog.u_fl0, this.prog.u_fc0],
        [this.prog.u_fl1, this.prog.u_fc1],
        [this.prog.u_fl2, this.prog.u_fc2],
      ];
      for (let i = 0; i < 3; i++) {
        const L = floorLights[i];
        if (L) {
          const [ux, uy] = this.screenToStageUV(L.x, L.y);
          gl.uniform4f(flKeys[i][0], ux, uy, L.radius, 0);
          gl.uniform4f(flKeys[i][1], L.r, L.g, L.b, L.power);
        } else {
          gl.uniform4f(flKeys[i][0], 0, 0, 0, 0);
          gl.uniform4f(flKeys[i][1], 0, 0, 0, 0);
        }
      }
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    } else if (this.fallbackCtx && this.assets?.[stageId]?.rgb) {
      this.fallbackCtx.imageSmoothingEnabled = false;
      this.fallbackCtx.drawImage(this.assets[stageId].rgb, 0, 0, this.bgCanvas.width, this.bgCanvas.height);
    }

    if (this.fctx) {
      const fctx = this.fctx;
      fctx.clearRect(0, 0, this.fgCanvas.width, this.fgCanvas.height);
      if (reduceMotion) return;
      fctx.save();
      fctx.globalCompositeOperation = 'lighter';
      const count = Math.round(16 + this.volcanic * 22);
      for (let i = 0; i < count; i++) {
        const pt = this.particles[i];
        const isBokeh = pt.z > 1.5;
        const y = 960 - ((pt.y + now * pt.vy * (0.72 + this.volcanic * 0.52)) % 980);
        const x = ((pt.x + now * pt.vx + Math.sin(now * 1.2 + pt.phase) * 15 - this.yaw * 290 * pt.z) % 580 + 580) % 580 - 20;
        const r = isBokeh ? (5.5 + pt.z * 4.0) : (1.5 + pt.z * 1.4);
        const alpha = isBokeh ? (0.11 + this.volcanic * 0.13) : (0.30 + this.volcanic * 0.22);
        const g = fctx.createRadialGradient(x, y, 0, x, y, r);
        if (this.volcanic > 0.35 || i % 3 !== 0) {
          g.addColorStop(0, `rgba(255, 226, 152, ${alpha})`);
          g.addColorStop(0.45, `rgba(255, 130, 44, ${alpha * 0.58})`);
          g.addColorStop(1, 'rgba(255, 80, 20, 0)');
        } else {
          g.addColorStop(0, `rgba(186, 222, 255, ${alpha * 0.78})`);
          g.addColorStop(1, 'rgba(110, 165, 255, 0)');
        }
        fctx.fillStyle = g;
        fctx.beginPath();
        fctx.arc(x, y, r, 0, Math.PI * 2);
        fctx.fill();
      }
      fctx.restore();
    }
  }
}
