const STAGES = {
  a: { braziers: [[0.225, 0.362], [0.772, 0.362]] },
  b: { braziers: [[0.238, 0.342], [0.762, 0.342]] },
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

void main() {
  vec2 baseUV = vec2((v_uv.x - 0.5) * 0.92 + 0.5, v_uv.y * 0.95 + 0.01);
  vec2 uv = baseUV;
  float d = texture2D(u_depth, uv).r;
  for (int i = 0; i < 4; i++) {
    float disp = (d - 0.56);
    uv = clamp(baseUV + vec2(u_yaw * disp, u_pitch * disp * 0.5), 0.002, 0.998);
    d = texture2D(u_depth, uv).r;
  }

  float dB1 = length((uv - u_b1) * vec2(1.0, 1.777));
  float dB2 = length((uv - u_b2) * vec2(1.0, 1.777));
  float flameHeat = exp(-dB1 * 28.0) + exp(-dB2 * 28.0);
  uv.x += sin(u_time * 16.0 + uv.y * 120.0) * 0.0024 * flameHeat;
  uv.y -= abs(cos(u_time * 12.0 + uv.x * 80.0)) * 0.0018 * flameHeat;

  float puddleZone = smoothstep(0.42, 0.47, uv.y) * smoothstep(0.66, 0.56, uv.y);
  vec3 rawCol = texture2D(u_rgb, uv).rgb;
  float lum = dot(rawCol, vec3(0.299, 0.587, 0.114));
  float warmMask = clamp((rawCol.r - rawCol.b) * 1.8, 0.0, 1.0);
  if (puddleZone > 0.05 && warmMask > 0.25 && lum > 0.35) {
    vec2 rUV = uv + vec2(sin(u_time * 5.2 + uv.y * 160.0) * 0.0016 * puddleZone, 0.0);
    rawCol = mix(rawCol, texture2D(u_rgb, rUV).rgb, 0.65);
  }

  vec3 col = rawCol;
  vec2 px = vec2(1.0 / 540.0, 1.0 / 960.0);
  float lumR = dot(texture2D(u_rgb, uv + vec2(px.x, 0.0)).rgb, vec3(0.3, 0.59, 0.11));
  float lumD = dot(texture2D(u_rgb, uv + vec2(0.0, px.y)).rgb, vec3(0.3, 0.59, 0.11));
  vec3 bumpN = normalize(vec3((lum - lumR) * 5.0, (lum - lumD) * 5.0, 1.0));

  float fl1 = 0.86 + 0.14 * sin(u_time * 11.7 + 0.5) * cos(u_time * 6.1);
  float fl2 = 0.86 + 0.14 * sin(u_time * 10.3 + 2.4) * cos(u_time * 7.2);
  col += vec3(1.0, 0.52, 0.14) * exp(-dB1 * 7.8) * 0.24 * fl1 * u_torch
       + vec3(1.0, 0.86, 0.50) * exp(-dB1 * 24.0) * 0.32 * fl1
       + vec3(1.0, 0.52, 0.14) * exp(-dB2 * 7.8) * 0.24 * fl2 * u_torch
       + vec3(1.0, 0.86, 0.50) * exp(-dB2 * 24.0) * 0.32 * fl2;

  float floorMask = smoothstep(0.39, 0.44, uv.y) * smoothstep(0.95, 0.88, uv.y);
  if (floorMask > 0.01) {
    vec3 l1 = normalize(vec3(u_b1 - uv, 0.22));
    vec3 l2 = normalize(vec3(u_b2 - uv, 0.22));
    float spec1 = pow(max(0.0, dot(bumpN, l1)), 4.0) * exp(-dB1 * 3.2) * (fl1 - 0.80);
    float spec2 = pow(max(0.0, dot(bumpN, l2)), 4.0) * exp(-dB2 * 3.2) * (fl2 - 0.80);
    col += vec3(1.0, 0.62, 0.24) * (spec1 + spec2) * floorMask * 1.40 * u_torch;
  }

  float chasmMask = smoothstep(0.55, 0.42, d) * smoothstep(0.14, 0.28, uv.y) * smoothstep(0.45, 0.34, uv.y);
  if (chasmMask > 0.01) {
    float m1 = fbm(vec2(uv.x * 4.2 + u_time * 0.025, uv.y * 7.5));
    float m2 = fbm(vec2(uv.x * 6.5 - u_time * 0.018, uv.y * 9.0 + 2.1));
    float mistAmt = smoothstep(0.32, 0.78, m1 * 0.6 + m2 * 0.4) * chasmMask;
    vec3 mistCol = mix(vec3(0.22, 0.34, 0.58), vec3(0.88, 0.28, 0.10), u_volcanic * 0.78);
    col = mix(col, mistCol, mistAmt * (0.20 + u_volcanic * 0.16));
  }

  if (u_volcanic > 0.01) {
    float vPulse = 0.85 + 0.15 * sin(u_time * 2.9 + uv.x * 4.5);
    float skyBand = exp(-pow((uv.y - 0.25) / 0.11, 2.0)) * smoothstep(0.41, 0.31, uv.y);
    float darkSkyOnly = smoothstep(0.56, 0.28, d);
    col += vec3(0.92, 0.24, 0.07) * skyBand * darkSkyOnly * u_volcanic * vPulse * 0.40;
    float rearFloor = floorMask * smoothstep(0.76, 0.42, uv.y) * smoothstep(0.12, 0.55, lum);
    col += vec3(0.72, 0.18, 0.05) * rearFloor * u_volcanic * vPulse * 0.22;
  }

  float rayX = (uv.x + u_yaw * 0.18) * 3.8 - uv.y * 2.1;
  float ray = pow(0.5 + 0.5 * sin(rayX * 3.14159 + u_time * 0.22), 3.0) * smoothstep(0.46, 0.08, uv.y);
  vec3 rayCol = mix(vec3(0.45, 0.68, 1.0), vec3(1.0, 0.52, 0.24), u_volcanic * 0.45);
  col += rayCol * ray * 0.05;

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
    this.particles = Array.from({ length: 40 }, (_, i) => ({
      x: (i * 73.1) % 540,
      y: (i * 137.7) % 960,
      z: i < 10 ? 1.85 + (i % 5) * 0.40 : 0.45 + (i % 7) * 0.16,
      vy: 15 + (i % 9) * 4.8,
      vx: -9 + (i % 7) * 3.0,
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
    const t = Math.max(0, Math.min(1, (y / 480 - 0.415) / 0.51));
    const depth = 0.57 + t * 0.36;
    return -this.yaw * (depth - 0.56) * 270 / 0.92;
  }

  draw(battle, reduceMotion) {
    const now = battle.now;
    const round = battle.round || 1;
    const stageId = round >= 3 ? 'b' : 'a';
    const enraged = battle.enemies?.some((e) => e.enraged && e.hp > 0);
    const targetVolc = round >= 3 ? (enraged ? 1.0 : 0.78) : round === 2 ? 0.24 : 0.0;
    const targetTorch = round >= 3 ? (enraged ? 1.65 : 1.42) : round === 2 ? 1.18 : 1.0;
    this.volcanic += (targetVolc - this.volcanic) * 0.08;
    this.torch += (targetTorch - this.torch) * 0.08;
    this.yaw = reduceMotion ? 0 : Math.sin(now * 0.52) * 0.020;
    const pitch = reduceMotion ? 0 : Math.cos(now * 0.36) * 0.007;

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
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    } else if (this.fallbackCtx && this.assets?.[stageId]?.rgb) {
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
        const y = 960 - ((pt.y + now * pt.vy * (0.72 + this.volcanic * 0.55)) % 980);
        const x = ((pt.x + now * pt.vx + Math.sin(now * 1.3 + pt.phase) * 16 - this.yaw * 290 * pt.z) % 580 + 580) % 580 - 20;
        const r = isBokeh ? (5.2 + pt.z * 3.8) : (1.5 + pt.z * 1.5);
        const alpha = isBokeh ? (0.12 + this.volcanic * 0.13) : (0.32 + this.volcanic * 0.22);
        const g = fctx.createRadialGradient(x, y, 0, x, y, r);
        if (this.volcanic > 0.35 || i % 3 !== 0) {
          g.addColorStop(0, `rgba(255, 226, 152, ${alpha})`);
          g.addColorStop(0.45, `rgba(255, 130, 44, ${alpha * 0.60})`);
          g.addColorStop(1, 'rgba(255, 80, 20, 0)');
        } else {
          g.addColorStop(0, `rgba(186, 222, 255, ${alpha * 0.80})`);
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
