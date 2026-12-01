const STAGES = {
  a: { braziers: [[0.208, 0.348], [0.782, 0.348]] },
  b: { braziers: [[0.256, 0.324], [0.735, 0.324]] },
  aw: { braziers: [[0.244, 0.444], [0.781, 0.470]] },
  bw: { braziers: [[0.229, 0.381], [0.731, 0.415]] },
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
uniform vec2 u_res;
uniform float u_wide;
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
  vec2 snapped = (floor(uv * u_res) + 0.5) / u_res;
  return texture2D(u_rgb, snapped).rgb;
}

vec3 sampleBokeh(vec2 uv, float radius) {
  vec2 aspect = mix(vec2(1.0, 270.0 / 480.0), vec2(270.0 / 480.0, 1.0), u_wide);
  vec2 r1 = aspect * radius * 0.48;
  vec2 r2 = aspect * radius;
  vec3 acc = vec3(0.0);
  float wsum = 0.0;

  vec3 c0 = texture2D(u_rgb, uv).rgb;
  float w0 = 1.6 + dot(c0, vec3(0.3, 0.5, 0.2)) * 0.5;
  acc += c0 * w0; wsum += w0;

  vec3 s1 = texture2D(u_rgb, clamp(uv + vec2( r1.x,  0.0), 0.002, 0.998)).rgb;
  vec3 s2 = texture2D(u_rgb, clamp(uv + vec2(-r1.x,  0.0), 0.002, 0.998)).rgb;
  vec3 s3 = texture2D(u_rgb, clamp(uv + vec2( 0.0,  r1.y), 0.002, 0.998)).rgb;
  vec3 s4 = texture2D(u_rgb, clamp(uv + vec2( 0.0, -r1.y), 0.002, 0.998)).rgb;
  acc += (s1 + s2 + s3 + s4) * 1.15; wsum += 4.60;

  vec2 dirs[8];
  dirs[0] = vec2( 1.0,  0.0); dirs[1] = vec2(-1.0,  0.0);
  dirs[2] = vec2( 0.0,  1.0); dirs[3] = vec2( 0.0, -1.0);
  dirs[4] = vec2( 0.707,  0.707); dirs[5] = vec2(-0.707,  0.707);
  dirs[6] = vec2( 0.707, -0.707); dirs[7] = vec2(-0.707, -0.707);
  for (int i = 0; i < 8; i++) {
    vec3 t = texture2D(u_rgb, clamp(uv + dirs[i] * r2, 0.002, 0.998)).rgb;
    float k = 0.85 + pow(max(t.r, max(t.g, t.b)), 3.0) * 1.35;
    acc += t * k;
    wsum += k;
  }
  return acc / wsum;
}

vec3 floorPool(vec2 uv, vec4 lightPosRad, vec4 lightColPow, vec3 bumpN) {
  if (lightPosRad.z <= 0.001 || lightColPow.a <= 0.001) return vec3(0.0);
  vec2 delta = (uv - lightPosRad.xy) * vec2(1.0, 2.35);
  float dist = length(delta) / lightPosRad.z;
  float atten = exp(-dist * dist * 2.15);
  vec3 ldir = normalize(vec3(lightPosRad.xy - uv, 0.16));
  float ndotl = 0.72 + 0.42 * max(0.0, dot(bumpN, ldir));
  return lightColPow.rgb * lightColPow.a * atten * ndotl;
}

void main() {
  vec2 baseUV = vec2((v_uv.x - 0.5) * 0.94 + 0.5, v_uv.y * mix(0.97, 0.96, u_wide) + mix(0.012, 0.015, u_wide));
  vec2 uv = baseUV;
  float d = texture2D(u_depth, uv).r;
  for (int i = 0; i < 4; i++) {
    float disp = (d - 0.58);
    uv = clamp(baseUV + vec2(u_yaw * disp, u_pitch * disp * 0.45), 0.002, 0.998);
    d = texture2D(u_depth, uv).r;
  }

  vec2 bMetric = mix(vec2(1.0, 1.777), vec2(1.777, 1.0), u_wide);
  float dB1 = length((uv - u_b1) * bMetric);
  float dB2 = length((uv - u_b2) * bMetric);
  float flameHeat = exp(-dB1 * mix(30.0, 22.0, u_wide)) + exp(-dB2 * mix(30.0, 22.0, u_wide));
  uv.x += sin(u_time * 15.0 + uv.y * 105.0) * 0.0020 * flameHeat;
  uv.y -= abs(cos(u_time * 11.5 + uv.x * 84.0)) * 0.0016 * flameHeat;

  float farBlur = smoothstep(0.45, 0.14, d);
  float nearBlur = smoothstep(0.88, 0.99, d);
  float blurAmt = max(farBlur * 0.86, nearBlur * mix(0.72, 0.58, u_wide));

  vec3 crispCol = sampleCrispPixel(uv);
  vec3 col = crispCol;
  if (blurAmt > 0.02) {
    vec3 bokehCol = sampleBokeh(uv, blurAmt * mix(0.0096, 0.0105, u_wide));
    col = mix(crispCol, bokehCol, smoothstep(0.02, 0.28, blurAmt));
  }

  float floorStart = mix(0.35, 0.49, u_wide);
  float floorMask = smoothstep(floorStart, floorStart + 0.05, uv.y) * smoothstep(0.99, 0.88, uv.y);
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  float warmMask = clamp((col.r - col.b) * 1.9, 0.0, 1.0);
  float puddleZone = smoothstep(floorStart + 0.03, floorStart + 0.09, uv.y) * smoothstep(floorStart + 0.27, floorStart + 0.17, uv.y);
  if (puddleZone > 0.05 && warmMask > 0.25 && lum > 0.30) {
    vec2 rUV = uv + vec2(sin(u_time * 4.8 + uv.y * 140.0) * 0.0014 * puddleZone, 0.0);
    col = mix(col, texture2D(u_rgb, rUV).rgb, 0.45);
  }

  vec2 px = 1.0 / u_res;
  float lumR = dot(texture2D(u_rgb, uv + vec2(px.x, 0.0)).rgb, vec3(0.3, 0.59, 0.11));
  float lumD = dot(texture2D(u_rgb, uv + vec2(0.0, px.y)).rgb, vec3(0.3, 0.59, 0.11));
  vec3 bumpN = normalize(vec3((lum - lumR) * 4.1, (lum - lumD) * 4.1, 1.0));

  float fl1 = 0.87 + 0.13 * sin(u_time * 11.3 + 0.5) * cos(u_time * 5.9);
  float fl2 = 0.87 + 0.13 * sin(u_time * 9.8 + 2.4) * cos(u_time * 6.8);
  float haloFall = mix(7.2, 6.0, u_wide);
  float coreFall = mix(22.0, 18.0, u_wide);
  col += vec3(1.0, 0.52, 0.14) * exp(-dB1 * haloFall) * 0.26 * fl1 * u_torch
       + vec3(1.0, 0.88, 0.54) * exp(-dB1 * coreFall) * 0.34 * fl1
       + vec3(1.0, 0.52, 0.14) * exp(-dB2 * haloFall) * 0.26 * fl2 * u_torch
       + vec3(1.0, 0.88, 0.54) * exp(-dB2 * coreFall) * 0.34 * fl2;

  if (floorMask > 0.01) {
    vec3 l1 = normalize(vec3(u_b1 - uv, 0.22));
    vec3 l2 = normalize(vec3(u_b2 - uv, 0.22));
    float spec1 = pow(max(0.0, dot(bumpN, l1)), 4.0) * exp(-dB1 * 3.2) * (fl1 - 0.80);
    float spec2 = pow(max(0.0, dot(bumpN, l2)), 4.0) * exp(-dB2 * 3.2) * (fl2 - 0.80);
    col += vec3(1.0, 0.62, 0.24) * (spec1 + spec2) * floorMask * 1.25 * u_torch;

    vec3 dynLight = floorPool(uv, u_fl0, u_fc0, bumpN)
                  + floorPool(uv, u_fl1, u_fc1, bumpN)
                  + floorPool(uv, u_fl2, u_fc2, bumpN);
    col += dynLight * floorMask * (0.65 + lum * 0.88);
  }

  float farHaze = smoothstep(0.46, 0.12, d) * smoothstep(0.04, 0.24, uv.y);
  vec3 hazeCol = mix(vec3(0.14, 0.22, 0.42), vec3(0.42, 0.16, 0.12), u_volcanic * 0.65);
  col = mix(col, hazeCol, farHaze * 0.15);

  float cTop = mix(0.14, 0.14, u_wide);
  float cBot = mix(0.39, 0.50, u_wide);
  float chasmMask = smoothstep(0.50, 0.34, d) * smoothstep(cTop, cTop + 0.14, uv.y) * smoothstep(cBot, cBot - 0.12, uv.y);
  if (chasmMask > 0.01) {
    float m1 = fbm(vec2(uv.x * mix(4.0, 5.0, u_wide) + u_time * 0.022, uv.y * mix(7.0, 5.0, u_wide)));
    float m2 = fbm(vec2(uv.x * mix(6.2, 7.5, u_wide) - u_time * 0.016, uv.y * mix(8.5, 6.5, u_wide) + 2.1));
    float mistAmt = smoothstep(0.32, 0.78, m1 * 0.6 + m2 * 0.4) * chasmMask;
    vec3 mistCol = mix(vec3(0.24, 0.38, 0.64), vec3(0.92, 0.30, 0.10), u_volcanic * 0.78);
    col = mix(col, mistCol, mistAmt * (0.24 + u_volcanic * 0.18));
  }

  if (u_volcanic > 0.01) {
    float vPulse = 0.86 + 0.14 * sin(u_time * 2.8 + uv.x * 4.2);
    float bandCenter = mix(0.25, 0.31, u_wide);
    float bandWidth = mix(0.10, 0.12, u_wide);
    float skyBand = exp(-pow((uv.y - bandCenter) / bandWidth, 2.0)) * smoothstep(cBot - 0.01, cBot - 0.12, uv.y);
    float darkSkyOnly = smoothstep(0.52, 0.24, d);
    col += vec3(0.94, 0.26, 0.07) * skyBand * darkSkyOnly * u_volcanic * vPulse * 0.36;
    float rearFloor = floorMask * smoothstep(floorStart + 0.36, floorStart + 0.03, uv.y) * smoothstep(0.10, 0.50, lum);
    col += vec3(0.72, 0.18, 0.05) * rearFloor * u_volcanic * vPulse * 0.18;
  }

  float rayX = (uv.x + u_yaw * 0.17) * mix(3.6, 4.5, u_wide) - uv.y * mix(2.0, 1.6, u_wide);
  float ray = pow(0.5 + 0.5 * sin(rayX * 3.14159 + u_time * 0.20), 3.2) * smoothstep(cBot + 0.03, 0.07, uv.y) * smoothstep(0.02, 0.12, uv.y);
  vec3 rayCol = mix(vec3(0.48, 0.72, 1.0), vec3(1.0, 0.56, 0.26), u_volcanic * 0.42);
  col += rayCol * ray * 0.062;

  vec2 vig = (v_uv - 0.5) * mix(vec2(1.22, 1.12), vec2(1.16, 1.14), u_wide);
  float vigAmt = smoothstep(0.42, 0.92, dot(vig, vig));
  col *= (1.0 - vigAmt * 0.24);

  gl_FragColor = vec4(col, 1.0);
}
`;

export class Hd2dStage {
  constructor(bgCanvas, fgCanvas, assets) {
    this.bgCanvas = bgCanvas;
    this.fgCanvas = fgCanvas;
    this.assets = assets;
    this.wide = false;
    this.fctx = fgCanvas ? fgCanvas.getContext('2d') : null;
    this.gl = bgCanvas ? bgCanvas.getContext('webgl', { antialias: true, alpha: false }) : null;
    this.fallbackCtx = !this.gl && bgCanvas ? bgCanvas.getContext('2d') : null;
    this.prog = null;
    this.textures = {};
    this.volcanic = 0;
    this.torch = 1;
    this.yaw = 0;
    this.particles = Array.from({ length: 44 }, (_, i) => ({
      x: (i * 113.7) % 960,
      y: (i * 137.7) % 960,
      z: i < 12 ? 1.85 + (i % 5) * 0.42 : 0.45 + (i % 7) * 0.16,
      vy: 14 + (i % 9) * 4.5,
      vx: -9 + (i % 7) * 3.0,
      phase: i * 1.37,
    }));
    if (this.gl && assets) this.initGL(assets);
  }

  setLayout(isWide) {
    const next = Boolean(isWide);
    if (this.wide === next) return;
    this.wide = next;
    const w = next ? 960 : 540;
    const h = next ? 540 : 960;
    if (this.bgCanvas) {
      this.bgCanvas.width = w;
      this.bgCanvas.height = h;
    }
    if (this.fgCanvas) {
      this.fgCanvas.width = w;
      this.fgCanvas.height = h;
    }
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
    const names = [
      'u_rgb', 'u_depth', 'u_res', 'u_wide', 'u_time', 'u_yaw', 'u_pitch',
      'u_volcanic', 'u_torch', 'u_b1', 'u_b2',
      'u_fl0', 'u_fc0', 'u_fl1', 'u_fc1', 'u_fl2', 'u_fc2',
    ];
    this.prog = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(prog, n)]));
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
    for (const id of ['a', 'b', 'aw', 'bw']) {
      if (assets[id]?.rgb && assets[id]?.depth) {
        this.textures[id] = { rgb: makeTex(assets[id].rgb), depth: makeTex(assets[id].depth) };
      }
    }
  }

  spriteShift(y) {
    if (this.wide) {
      const t = Math.max(0, Math.min(1, (y / 270 - 0.50) / 0.42));
      const depth = 0.58 + t * 0.30;
      return -this.yaw * (depth - 0.58) * 480 / 0.94;
    }
    const t = Math.max(0, Math.min(1, (y / 480 - 0.371) / 0.512));
    const depth = 0.58 + t * 0.30;
    return -this.yaw * (depth - 0.58) * 270 / 0.94;
  }

  screenToStageUV(x, y) {
    const rw = this.wide ? 480 : 270;
    const rh = this.wide ? 270 : 480;
    const nx = x / rw;
    const ny = y / rh;
    return [
      (nx - 0.5) * 0.94 + 0.5,
      ny * (this.wide ? 0.96 : 0.97) + (this.wide ? 0.015 : 0.012),
    ];
  }

  draw(battle, reduceMotion, floorLights = []) {
    const now = battle.now;
    const round = battle.round || 1;
    const baseId = battle.stage === 'sanctum' ? 'b' : 'a';
    const stageId = this.wide && this.textures[baseId + 'w'] ? baseId + 'w' : baseId;
    const enraged = battle.enemies?.some((e) => e.enraged && e.hp > 0);
    const targetVolc = baseId === 'b' ? (enraged ? 1.0 : 0.76) : round === 2 ? 0.22 : 0.0;
    const targetTorch = baseId === 'b' ? (enraged ? 1.55 : 1.36) : round === 2 ? 1.16 : 1.0;
    this.volcanic += (targetVolc - this.volcanic) * 0.08;
    this.torch += (targetTorch - this.torch) * 0.08;
    this.yaw = reduceMotion ? 0 : Math.sin(now * 0.46) * (this.wide ? 0.015 : 0.018);
    const pitch = reduceMotion ? 0 : Math.cos(now * 0.34) * (this.wide ? 0.005 : 0.006);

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
      gl.uniform2f(this.prog.u_res, this.wide ? 480 : 270, this.wide ? 270 : 480);
      gl.uniform1f(this.prog.u_wide, this.wide ? 1 : 0);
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
      const fw = this.fgCanvas.width;
      const fh = this.fgCanvas.height;
      fctx.clearRect(0, 0, fw, fh);
      if (reduceMotion) return;
      fctx.save();
      fctx.globalCompositeOperation = 'lighter';
      const count = Math.round(16 + this.volcanic * 22);
      const wrapX = fw + 40;
      const wrapY = fh + 20;
      for (let i = 0; i < count; i++) {
        const pt = this.particles[i];
        const isBokeh = pt.z > 1.5;
        const y = fh - ((pt.y + now * pt.vy * (0.72 + this.volcanic * 0.52)) % wrapY);
        const x = ((pt.x + now * pt.vx + Math.sin(now * 1.2 + pt.phase) * 15 - this.yaw * (this.wide ? 340 : 290) * pt.z) % wrapX + wrapX) % wrapX - 20;
        const r = isBokeh ? (5.2 + pt.z * 3.8) : (1.5 + pt.z * 1.4);
        const alpha = isBokeh ? (0.11 + this.volcanic * 0.12) : (0.30 + this.volcanic * 0.22);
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
