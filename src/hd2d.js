const STAGE_KEYS = {
  forest: 'woodlands',
  bridge: 'citadel_bridge',
  sanctum: 'citadel_sanctum',
  mire: 'mire',
  caverns: 'caverns',
  citadel_pixelcore: 'citadel_pixelcore',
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

uniform sampler2D u_sky;
uniform sampler2D u_far;
uniform sampler2D u_mid;
uniform sampler2D u_ground;
uniform sampler2D u_norm;

uniform vec2 u_res;
uniform float u_time;
uniform float u_yaw;
uniform float u_pitch;
uniform float u_horizon;
uniform float u_camZoom;
uniform vec2 u_camPan;

uniform float u_showSky;
uniform float u_showFar;
uniform float u_showMid;
uniform float u_showGround;
uniform float u_showLight;

uniform vec2 u_b1;
uniform vec2 u_b2;
uniform float u_hasBraziers;
uniform float u_torch;
uniform float u_volcanic;
uniform float u_dapple;
uniform float u_puddle;

uniform vec3 u_farHazeCol;
uniform float u_farHazeStr;
uniform vec3 u_mistCol;
uniform float u_mistStr;
uniform float u_seamAO;
uniform vec3 u_rayCol;
uniform float u_rayStr;
uniform float u_rayAng;
uniform vec3 u_keyCol;
uniform vec2 u_keyDir;
uniform float u_vigStr;
uniform float u_dim;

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
    p = p * 2.04 + vec2(13.1, 7.7);
    a *= 0.5;
  }
  return v;
}

vec4 sampleCrisp(sampler2D tex, vec2 uv) {
  vec2 snapped = (floor(uv * u_res) + 0.5) / u_res;
  return texture2D(tex, clamp(snapped, 0.001, 0.999));
}

vec2 layerUV(vec2 base, float depth) {
  float disp = depth - 0.58;
  return clamp(base + vec2(u_yaw * disp, u_pitch * disp * 0.42), 0.001, 0.999);
}

vec3 floorPool(vec2 uv, vec4 lightPosRad, vec4 lightColPow, vec3 bumpN) {
  if (lightPosRad.z <= 0.001 || lightColPow.a <= 0.001) return vec3(0.0);
  vec2 delta = (uv - lightPosRad.xy) * vec2(1.0, 2.35);
  float dist = length(delta) / lightPosRad.z;
  float atten = exp(-dist * dist * 2.1);
  vec3 ldir = normalize(vec3(lightPosRad.xy - uv, 0.18));
  float ndotl = 0.74 + 0.42 * max(0.0, dot(bumpN, ldir));
  return lightColPow.rgb * lightColPow.a * atten * ndotl;
}

void main() {
  vec2 camUV = (v_uv - 0.5) / max(0.5, u_camZoom) + 0.5 + u_camPan;
  vec2 baseUV = clamp(camUV, 0.001, 0.999);
  vec3 col = vec3(0.04, 0.05, 0.08);

  // 1. SKY LAYER (depth 0.06, crisp pixel-art-fixer native grid — zero blur smear)
  if (u_showSky > 0.5) {
    vec2 suv = layerUV(baseUV, 0.06);
    col = sampleCrisp(u_sky, suv).rgb;
  }

  // 2. FAR HORIZON LAYER (depth 0.19, crisp silhouette + soft atmospheric haze)
  if (u_showFar > 0.5) {
    vec2 fuv = layerUV(baseUV, 0.19);
    vec4 farS = sampleCrisp(u_far, fuv);
    if (farS.a > 0.05) {
      vec3 farC = farS.rgb;
      if (u_showLight > 0.5) {
        farC = mix(farC, u_farHazeCol, u_farHazeStr);
      }
      col = mix(col, farC, farS.a);
    }
  }

  // Soft Octopath atmospheric depth mist separating far vista from midground architecture
  if (u_showLight > 0.5 && u_mistStr > 0.005) {
    float mistBand = exp(-pow((camUV.y - (u_horizon - 0.035)) / 0.15, 2.0));
    float mistFlow = 0.84 + 0.16 * fbm(vec2(camUV.x * 3.8 + u_time * 0.045, camUV.y * 4.5));
    col = mix(col, u_mistCol, clamp(mistBand * u_mistStr * mistFlow * 0.52, 0.0, 0.45));
  }

  // Volcanic chasm underglow behind midground breach
  if (u_showLight > 0.5 && u_volcanic > 0.01 && baseUV.y < u_horizon + 0.04) {
    float vp = 0.86 + 0.14 * sin(u_time * 2.8 + baseUV.x * 4.5);
    float glowBand = exp(-pow((baseUV.y - (u_horizon - 0.12)) / 0.11, 2.0)) * exp(-pow((baseUV.x - 0.5) / 0.34, 2.0));
    col += vec3(0.96, 0.30, 0.08) * glowBand * u_volcanic * vp * 0.28;
  }

  // 3. LIVE 120FPS MOB-RIGGED MIDGROUND + BEHIND-MID & MID PIXELFX
  float fl1 = 0.88 + 0.12 * sin(u_time * 11.4 + 0.4) * cos(u_time * 5.7);
  float fl2 = 0.88 + 0.12 * sin(u_time * 9.7 + 2.3) * cos(u_time * 6.5);
  vec2 muv = layerUV(baseUV, 0.45);
  vec2 bMetric = vec2(1.777, 1.0);
  float dB1 = length((muv - u_b1) * bMetric);
  float dB2 = length((muv - u_b2) * bMetric);

  if (u_showMid > 0.5) {
    vec4 midS = sampleCrisp(u_mid, muv);
    if (midS.a > 0.01) {
      vec3 midC = midS.rgb;
      if (u_showLight > 0.5 && u_hasBraziers > 0.5) {
        // Warm subtle fire-bounce onto adjacent stone (capped to prevent white blowout on masonry!)
        vec3 fireBounce = vec3(1.0, 0.46, 0.12) * (exp(-dB1 * 9.5) * fl1 + exp(-dB2 * 9.5) * fl2) * 0.14 * min(1.2, u_torch);
        midC += fireBounce * (1.0 - midC * 0.55);
      }
      col = mix(col, midC, midS.a);
    }
  }

  // 4. FLAT CRISP PIXEL BATTLE GROUND LAYER + NORMAL-MAPPED LIGHTING + HORIZON WALL AO
  if (u_showGround > 0.5) {
    float gt = clamp((camUV.y - u_horizon) / (1.0 - u_horizon), 0.0, 1.0);
    float gDepth = 0.58 + gt * 0.30;
    vec2 guv = layerUV(baseUV, gDepth);
    vec4 grS = sampleCrisp(u_ground, guv);
    if (grS.a > 0.5) {
      vec3 gCol = grS.rgb;
      if (u_showLight > 0.5) {
        vec4 nSample = sampleCrisp(u_norm, guv);
        vec3 bumpN = normalize(vec3((nSample.r - 0.5) * 2.4, (nSample.g - 0.5) * 2.4, 1.0));
        float gloss = nSample.b;
        float emissive = nSample.a;

        vec3 kDir = normalize(vec3(u_keyDir, 0.55));
        float kDiff = dot(bumpN, kDir);
        gCol *= (0.94 + kDiff * 0.14);
        gCol += u_keyCol * pow(max(0.0, kDiff), 3.0) * gloss * 0.16;

        // Grounded wall-to-floor ambient occlusion along horizon seam (eliminates flat sticker cutout!)
        if (u_seamAO > 0.01) {
          float seamDist = max(0.0, camUV.y - u_horizon);
          float wallAO = exp(-seamDist / 0.044);
          float centerGap = 1.0 - 0.48 * exp(-pow((camUV.x - 0.50) / 0.13, 2.0));
          float aoWeight = u_seamAO * (u_hasBraziers > 0.5 ? mix(1.0, centerGap, clamp(u_volcanic + 0.15, 0.0, 1.0)) : centerGap);
          gCol *= (1.0 - wallAO * aoWeight);
        }

        if (u_dapple > 0.01) {
          float canopy = fbm(vec2(guv.x * 7.2 + u_time * 0.08, guv.y * 10.5 - u_time * 0.05));
          float patchMask = smoothstep(0.38, 0.72, canopy);
          float centerBias = exp(-pow((guv.x - 0.50) / 0.42, 2.0));
          float sunVal = mix(0.84, 1.13, patchMask * (0.55 + 0.45 * centerBias));
          gCol *= mix(vec3(0.86, 0.94, 0.92), vec3(1.06, 1.02, 0.90), patchMask);
          gCol *= mix(1.0, sunVal, u_dapple * 1.45);
        }

        if (u_hasBraziers > 0.5) {
          vec2 gb1 = vec2(u_b1.x, u_horizon + 0.025);
          vec2 gb2 = vec2(u_b2.x, u_horizon + 0.025);
          float db1 = length((guv - gb1) * vec2(1.0, 2.2));
          float db2 = length((guv - gb2) * vec2(1.0, 2.2));
          vec3 l1 = normalize(vec3(gb1 - guv, 0.24));
          vec3 l2 = normalize(vec3(gb2 - guv, 0.24));
          float pool1 = exp(-db1 * 3.5) * (0.72 + 0.45 * max(0.0, dot(bumpN, l1))) * fl1;
          float pool2 = exp(-db2 * 3.5) * (0.72 + 0.45 * max(0.0, dot(bumpN, l2))) * fl2;
          gCol += vec3(1.0, 0.52, 0.15) * (pool1 + pool2) * 0.22 * min(1.25, u_torch);

          if (u_puddle > 0.05 && gloss > 0.42) {
            float rip = 0.5 + 0.5 * sin(u_time * 4.2 + guv.y * 135.0 + guv.x * 24.0);
            float pMask = smoothstep(0.42, 0.78, gloss) * u_puddle;
            vec3 refl = mix(vec3(0.30, 0.48, 0.80), vec3(1.0, 0.58, 0.20), clamp((pool1 + pool2) * 1.5, 0.0, 1.0));
            gCol += refl * pMask * (0.14 + 0.12 * rip);
          }
        }

        if (emissive > 0.02) {
          float pulse = 0.80 + 0.24 * sin(u_time * 3.4 + guv.x * 16.0 - guv.y * 12.0);
          gCol += vec3(1.0, 0.40, 0.07) * emissive * pulse * (0.58 + u_volcanic * 0.42);
        }

        vec3 dynLight = floorPool(guv, u_fl0, u_fc0, bumpN)
                      + floorPool(guv, u_fl1, u_fc1, bumpN)
                      + floorPool(guv, u_fl2, u_fc2, bumpN);
        gCol += dynLight * (0.60 + gloss * 0.65);

        // Soft highlight shoulder so glowing floor pools never bleach bright sunlit stones to flat white
        vec3 over = max(vec3(0.0), gCol - vec3(0.84));
        gCol = min(gCol, vec3(0.84)) + over / (vec3(1.0) + over * 2.2);
      }
      col = gCol;
    }
  }

  // 5. VOLUMETRIC GOD-RAYS + OCTOPATH VIGNETTE
  if (u_showLight > 0.5) {
    float rayCoord = (baseUV.x + u_yaw * 0.22) * 4.4 - baseUV.y * u_rayAng;
    float rayWave = pow(0.5 + 0.5 * sin(rayCoord * 3.14159 + u_time * 0.22), 3.0);
    float rayMask = smoothstep(0.01, 0.14, baseUV.y) * smoothstep(0.84, 0.20, baseUV.y);
    col += u_rayCol * rayWave * rayMask * u_rayStr;

    // Gentle bottom-edge theater depth vignette (keeps focus crisp on battle lane)
    vec2 vig = (v_uv - 0.5) * vec2(1.16, 1.15);
    float vigAmt = smoothstep(0.42, 0.96, dot(vig, vig));
    float botDepth = smoothstep(0.84, 1.0, v_uv.y) * 0.18;
    col *= (1.0 - clamp(vigAmt * u_vigStr + botDepth, 0.0, 0.62));
  }

  if (u_dim > 0.001) {
    col = mix(col, col * vec3(0.46, 0.50, 0.64), clamp(u_dim, 0.0, 1.0) * 0.72);
  }
  gl_FragColor = vec4(col, 1.0);
}
`;

const PC_FS_SRC = `
precision highp float;
varying vec2 v_uv;

uniform sampler2D u_pcNormal;
uniform sampler2D u_pcFire;
uniform sampler2D u_pcIce;
uniform sampler2D u_pcBoss;
uniform sampler2D u_pcDepth;

uniform vec2 u_res;
uniform float u_time;
uniform float u_yaw;
uniform float u_pitch;
uniform float u_camZoom;
uniform vec2 u_camPan;
uniform float u_showLight;

uniform float u_fireMix;
uniform float u_iceMix;
uniform float u_bossMix;
uniform float u_vigStr;
uniform float u_dim;

uniform vec2 u_b1;
uniform vec2 u_b2;
uniform vec4 u_fl0;
uniform vec4 u_fc0;
uniform vec4 u_fl1;
uniform vec4 u_fc1;
uniform vec4 u_fl2;
uniform vec4 u_fc2;

vec4 pcCrisp(sampler2D tex, vec2 uv) {
  vec2 snapped = (floor(uv * u_res) + 0.5) / u_res;
  return texture2D(tex, clamp(snapped, 0.001, 0.999));
}

vec3 pcFloorPool(vec2 uv, vec4 lightPosRad, vec4 lightColPow) {
  if (lightPosRad.z <= 0.001 || lightColPow.a <= 0.001) return vec3(0.0);
  vec2 delta = (uv - lightPosRad.xy) * vec2(1.0, 2.35);
  float dist = length(delta) / lightPosRad.z;
  float atten = exp(-dist * dist * 2.1);
  return lightColPow.rgb * lightColPow.a * atten * 0.36;
}

void main() {
  vec2 camUV = (v_uv - 0.5) / max(0.5, u_camZoom) + 0.5 + u_camPan;
  vec2 baseUV = clamp(camUV, 0.001, 0.999);

  float d0 = pcCrisp(u_pcDepth, baseUV).r;
  vec2 puv1 = clamp(baseUV + vec2(u_yaw * (d0 - 0.58), u_pitch * (d0 - 0.58) * 0.42), 0.001, 0.999);
  float d1 = pcCrisp(u_pcDepth, puv1).r;
  float disp = mix(d0, d1, 0.5) - 0.58;
  vec2 uv = clamp(baseUV + vec2(u_yaw * disp, u_pitch * disp * 0.42), 0.001, 0.999);

  vec3 cNorm = pcCrisp(u_pcNormal, uv).rgb;
  vec3 cBoss = pcCrisp(u_pcBoss, uv).rgb;
  vec3 cFire = pcCrisp(u_pcFire, uv).rgb;
  vec3 cIce  = pcCrisp(u_pcIce, uv).rgb;

  vec3 col = mix(cNorm, cBoss, clamp(u_bossMix, 0.0, 1.0));
  if (u_showLight > 0.5) {
    col = mix(col, cFire, clamp(u_fireMix, 0.0, 1.0));
    col = mix(col, cIce, clamp(u_iceMix, 0.0, 1.0));

    float fl1 = 0.5 + 0.5 * sin(u_time * 10.6 + 0.4) * cos(u_time * 5.3);
    float fl2 = 0.5 + 0.5 * sin(u_time * 9.3 + 2.1) * cos(u_time * 6.1);
    vec2 bMetric = vec2(1.777, 1.0);
    float db1 = length((uv - u_b1) * bMetric);
    float db2 = length((uv - u_b2) * bMetric);
    col += vec3(1.0, 0.46, 0.14) * (exp(-db1 * 7.5) * fl1 + exp(-db2 * 7.5) * fl2) * 0.055;

    if (uv.y > 0.46) {
      vec3 dynLight = pcFloorPool(uv, u_fl0, u_fc0)
                    + pcFloorPool(uv, u_fl1, u_fc1)
                    + pcFloorPool(uv, u_fl2, u_fc2);
      col += dynLight;
    }

    vec2 vig = (v_uv - 0.5) * vec2(1.16, 1.15);
    float vigAmt = smoothstep(0.42, 0.96, dot(vig, vig));
    float botDepth = smoothstep(0.84, 1.0, v_uv.y) * 0.16;
    col *= (1.0 - clamp(vigAmt * u_vigStr + botDepth, 0.0, 0.62));
  }

  if (u_dim > 0.001) {
    col = mix(col, col * vec3(0.46, 0.50, 0.64), clamp(u_dim, 0.0, 1.0) * 0.72);
  }
  gl_FragColor = vec4(col, 1.0);
}
`;

function sampleRigTrack(keys, u) {
  if (!keys || !keys.length) return [0, 0, 0, 1, 1];
  if (u <= keys[0][0]) return keys[0].slice(1);
  const last = keys[keys.length - 1];
  if (u >= last[0]) return last.slice(1);
  for (let i = 0; i < keys.length - 1; i++) {
    const a = keys[i];
    const b = keys[i + 1];
    if (u <= b[0]) {
      const t = (u - a[0]) / Math.max(1e-5, b[0] - a[0]);
      const s = t * t * (3 - 2 * t);
      return [
        a[1] + (b[1] - a[1]) * s,
        a[2] + (b[2] - a[2]) * s,
        a[3] + (b[3] - a[3]) * s,
        a[4] + (b[4] - a[4]) * s,
        a[5] + (b[5] - a[5]) * s,
      ];
    }
  }
  return last.slice(1);
}

function evalStageRig(rigDef, now, animate) {
  const dur = rigDef.duration || 4.0;
  const u = animate ? (((now % dur) + dur) % dur) / dur : 0;
  const mats = {};
  const solve = (key) => {
    if (mats[key]) return mats[key];
    const bone = rigDef.bones?.[key];
    if (!bone) return [1, 0, 0, 1, 0, 0];
    const [dx, dy, deg, sx, sy] = sampleRigTrack(rigDef.tracks?.[key], u);
    const [px, py] = bone.pivot;
    const rad = deg * Math.PI / 180;
    const c = Math.cos(rad);
    const s = Math.sin(rad);
    const a = c * sx;
    const b = s * sx;
    const cc = -s * sy;
    const d = c * sy;
    const tx = px + dx - (a * px + cc * py);
    const ty = py + dy - (b * px + d * py);
    const local = [a, b, cc, d, tx, ty];
    if (!bone.parent) return (mats[key] = local);
    const P = solve(bone.parent);
    return (mats[key] = [
      P[0] * local[0] + P[2] * local[1],
      P[1] * local[0] + P[3] * local[1],
      P[0] * local[2] + P[2] * local[3],
      P[1] * local[2] + P[3] * local[3],
      P[0] * local[4] + P[2] * local[5] + P[4],
      P[1] * local[4] + P[3] * local[5] + P[5],
    ]);
  };
  for (const key of rigDef.layers ?? []) solve(key);
  return mats;
}

function samplePixelFxFrame(sheet, now, phase = 0) {
  const durSec = sheet.duration / 1000;
  const elapsedMs = ((((now / durSec) + phase) % 1 + 1) % 1) * sheet.duration;
  return sheet.frames.find((f) => elapsedMs < f.until) ?? sheet.frames[0];
}

function drawPixelFx(ctx, sheet, now, em, scale = 2, ox = 0, oy = 0) {
  const frame = samplePixelFxFrame(sheet, now, em.phase ?? 0);
  const [px, py] = sheet.pivot;
  const s = (em.scale ?? 1) * scale;
  ctx.save();
  ctx.imageSmoothingEnabled = false;
  if (em.alpha !== undefined) ctx.globalAlpha = em.alpha;
  ctx.drawImage(
    sheet.image, frame.x, frame.y, frame.w, frame.h,
    Math.round((em.x * scale + ox) - px * s),
    Math.round((em.y * scale + oy) - py * s),
    Math.round(frame.w * s),
    Math.round(frame.h * s),
  );
  ctx.restore();
  return frame;
}

export function wavePulse(times, elapsed) {
  let pulse = 0;
  for (const at of times ?? []) {
    const age = elapsed - at;
    if (age >= 0 && age < .14) pulse = Math.max(pulse, (1 - age / .14) ** 2);
  }
  return pulse;
}

export class Hd2dStage {
  constructor(bgCanvas, fgCanvas, stages, frameCanvas = null, stageFx = null) {
    this.bgCanvas = bgCanvas;
    this.frameCanvas = frameCanvas;
    this.fgCanvas = fgCanvas;
    this.stages = stages;
    this.stageFx = stageFx ?? {};
    this.wide = true;
    this.frctx = frameCanvas ? frameCanvas.getContext('2d') : null;
    this.fctx = fgCanvas ? fgCanvas.getContext('2d') : null;
    this.gl = bgCanvas ? bgCanvas.getContext('webgl', { antialias: true, alpha: false }) : null;
    this.fallbackCtx = !this.gl && bgCanvas ? bgCanvas.getContext('2d') : null;
    this.prog = null;
    this.pcProg = null;
    this.textures = {};
    this.midTex = null;
    this.midCanvas = document.createElement('canvas');
    this.midCanvas.width = 960;
    this.midCanvas.height = 540;
    this.mctx = this.midCanvas.getContext('2d');
    this.mctx.imageSmoothingEnabled = false;
    this.volcanic = 0;
    this.torch = 1;
    this.pcFireMix = 0;
    this.pcIceMix = 0;
    this.pcBossMix = 0;
    this.yaw = 0;
    this.pitch = 0;
    this.horizonY = 140;
    this.layers = { sky: true, far: true, mid: true, rigMotion: true, ground: true, lighting: true, frame: true, effects: true };
    if (this.gl && stages) this.initGL(stages);
  }

  setLayerMask(partial) {
    Object.assign(this.layers, partial);
  }

  setLayout() {
    this.wide = true;
    for (const c of [this.bgCanvas, this.frameCanvas, this.fgCanvas]) {
      if (c) {
        c.width = 960;
        c.height = 540;
      }
    }
  }

  initGL(stages) {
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
      'u_sky', 'u_far', 'u_mid', 'u_ground', 'u_norm',
      'u_res', 'u_time', 'u_yaw', 'u_pitch', 'u_horizon', 'u_camZoom', 'u_camPan',
      'u_showSky', 'u_showFar', 'u_showMid', 'u_showGround', 'u_showLight',
      'u_b1', 'u_b2', 'u_hasBraziers', 'u_torch', 'u_volcanic', 'u_dapple', 'u_puddle',
      'u_farHazeCol', 'u_farHazeStr', 'u_mistCol', 'u_mistStr', 'u_seamAO',
      'u_rayCol', 'u_rayStr', 'u_rayAng', 'u_keyCol', 'u_keyDir', 'u_vigStr', 'u_dim',
      'u_fl0', 'u_fc0', 'u_fl1', 'u_fc1', 'u_fl2', 'u_fc2',
    ];
    this.prog = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(prog, n)]));
    this.prog.program = prog;

    const pcFs = compile(gl.FRAGMENT_SHADER, PC_FS_SRC);
    if (pcFs) {
      const pcProgram = gl.createProgram();
      gl.attachShader(pcProgram, vs);
      gl.attachShader(pcProgram, pcFs);
      gl.linkProgram(pcProgram);
      if (gl.getProgramParameter(pcProgram, gl.LINK_STATUS)) {
        const pcNames = [
          'u_pcNormal', 'u_pcFire', 'u_pcIce', 'u_pcBoss', 'u_pcDepth',
          'u_res', 'u_time', 'u_yaw', 'u_pitch', 'u_camZoom', 'u_camPan', 'u_showLight',
          'u_fireMix', 'u_iceMix', 'u_bossMix', 'u_vigStr', 'u_dim',
          'u_b1', 'u_b2', 'u_fl0', 'u_fc0', 'u_fl1', 'u_fc1', 'u_fl2', 'u_fc2',
        ];
        this.pcProg = Object.fromEntries(pcNames.map((n) => [n, gl.getUniformLocation(pcProgram, n)]));
        this.pcProg.program = pcProgram;
      }
    }

    const makeTex = (img, nearest = false) => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, nearest ? gl.NEAREST : gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, nearest ? gl.NEAREST : gl.LINEAR);
      if (img) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      return tex;
    };

    for (const [id, st] of Object.entries(stages)) {
      if (st?.pc_normal && st?.pc_depth) {
        this.textures[id] = {
          pcNormal: makeTex(st.pc_normal, true),
          pcFire: makeTex(st.pc_fire ?? st.pc_normal, true),
          pcIce: makeTex(st.pc_ice ?? st.pc_normal, true),
          pcBoss: makeTex(st.pc_boss ?? st.pc_normal, true),
          pcDepth: makeTex(st.pc_depth, true),
        };
      } else if (st?.sky && st?.bg_far && st?.ground && st?.ground_normal) {
        this.textures[id] = {
          sky: makeTex(st.sky, true),
          far: makeTex(st.bg_far, true),
          ground: makeTex(st.ground, true),
          norm: makeTex(st.ground_normal, true),
        };
      }
    }
    this.midTex = makeTex(this.midCanvas, true);
  }

  resolveStageId(stage) {
    return STAGE_KEYS[stage] ?? 'citadel_bridge';
  }

  spriteShift(y) {
    const hy = this.horizonY / 270;
    const t = Math.max(0, Math.min(1, (y / 270 - hy) / (1 - hy)));
    const depth = 0.58 + t * 0.30;
    return -this.yaw * (depth - 0.58) * 480;
  }

  screenToStageUV(x, y) {
    return [x / 480, y / 270];
  }

  applyCamTransform(ctx, w, h, cam) {
    const zoom = cam?.zoom ?? 1;
    const panX = cam?.panX ?? 0;
    const panY = cam?.panY ?? 0;
    if (zoom === 1 && panX === 0 && panY === 0) return;
    const sx = w / 480;
    const sy = h / 270;
    ctx.translate(w * 0.5, h * 0.5);
    ctx.scale(zoom, zoom);
    ctx.translate(-w * 0.5 - panX * sx, -h * 0.5 - panY * sy);
  }

  drawGroundEffects(sctx, battle, reduceMotion, cam = null) {
    if (!sctx || !this.layers.effects || !this.layers.ground) return;
    const stageId = this.resolveStageId(battle.stage);
    const rig = this.stages?.[stageId]?.rig;
    if (!rig?.pixelfx?.length) return;
    // Sync to real-time 1.0x wall-clock speed (battle.now runs at GAME_TIME_SCALE = 0.5)
    const realNow = reduceMotion ? 0 : battle.now * 2;
    const sc = sctx.canvas.width / 480;
    sctx.save();
    this.applyCamTransform(sctx, sctx.canvas.width, sctx.canvas.height, cam);
    for (const em of rig.pixelfx) {
      if (em.layer !== 'ground') continue;
      const sh = this.stageFx[em.effect];
      if (!sh) continue;
      const gx = this.spriteShift(em.y) * sc;
      drawPixelFx(sctx, sh, realNow, em, sc, gx, 0);
    }
    sctx.restore();
  }

  paintAmbientMotes(fctx, stageId, realNow, reduceMotion, cam) {
    if (!this.layers.effects || !this.layers.lighting) return;
    const fw = this.fgCanvas.width;
    const fh = this.fgCanvas.height;
    const isForest = stageId === 'woodlands';
    const isSanctum = stageId === 'citadel_sanctum';
    const isMire = stageId === 'mire';
    const isCaverns = stageId === 'caverns';
    const isPixelcore = stageId === 'citadel_pixelcore';
    const count = isForest ? 24 : isSanctum ? 26 : isMire ? 22 : isCaverns ? 24 : isPixelcore ? 20 : 16;
    fctx.save();
    this.applyCamTransform(fctx, fw, fh, cam);
    fctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < count; i++) {
      const s1 = Math.sin(i * 12.9898 + 4.1414) * 43758.5453;
      const r1 = s1 - Math.floor(s1);
      const s2 = Math.sin(i * 78.233 + 1.717) * 24634.6345;
      const r2 = s2 - Math.floor(s2);
      const s3 = Math.sin(i * 39.425 + 8.31) * 19283.42;
      const r3 = s3 - Math.floor(s3);
      const t = reduceMotion ? 0 : realNow;

      let wx;
      let wy;
      let rad;
      let rgb;
      let alpha;

      if (isForest) {
        // Silky 120fps sunlit golden-mint dust motes & delicate fireflies (replaces blocky leaf blobs!)
        wx = ((r1 * 480 + t * (4.5 + r3 * 6.5) + Math.sin(t * (0.7 + r2) + i * 2.1) * 10) % 500 + 500) % 500 - 10;
        wy = 18 + r2 * 224 + Math.cos(t * (0.85 + r3 * 0.6) + i * 1.7) * 7;
        const twinkle = 0.45 + 0.55 * Math.sin(t * (1.8 + r3 * 1.9) + i * 3.3);
        const warm = i % 3 !== 0;
        rgb = warm ? '255, 240, 168' : '192, 248, 174';
        rad = (warm ? 4.5 : 6.2) + r3 * 3.5;
        alpha = (warm ? 0.24 : 0.20) * twinkle;
      } else if (isSanctum) {
        // Rising volcanic ember sparks drifting smoothly at 120fps
        const span = 270;
        const speed = 14 + r3 * 22;
        wy = span - (((r2 * span + t * speed) % span) + span) % span;
        wx = 20 + r1 * 440 + Math.sin(t * (1.4 + r3 * 1.1) + i * 2.4) * (8 + r3 * 10);
        const fade = Math.sin(Math.max(0, Math.min(1, wy / span)) * Math.PI);
        const ember = i % 4 === 0;
        rgb = ember ? '255, 214, 128' : '255, 118, 42';
        rad = (ember ? 3.8 : 5.2) + r3 * 2.8;
        alpha = (0.28 + 0.14 * r3) * fade;
      } else if (isMire) {
        wx = ((r1 * 480 + t * (3.6 + r3 * 5.2) + Math.sin(t * (0.65 + r2) + i * 2.3) * 12) % 500 + 500) % 500 - 10;
        wy = 34 + r2 * 204 + Math.cos(t * (0.75 + r3 * 0.55) + i * 1.9) * 8;
        const twinkle = 0.40 + 0.60 * Math.sin(t * (1.6 + r3 * 1.7) + i * 3.1);
        const wisp = i % 3 !== 0;
        rgb = wisp ? '82, 244, 198' : '188, 255, 224';
        rad = (wisp ? 4.8 : 6.4) + r3 * 3.2;
        alpha = (wisp ? 0.24 : 0.18) * twinkle;
      } else if (isCaverns) {
        wx = ((r1 * 480 + t * (2.4 + r3 * 3.8)) % 500 + 500) % 500 - 10;
        wy = 22 + r2 * 218 + Math.sin(t * (0.55 + r3 * 0.5) + i * 2.1) * 6;
        const twinkle = 0.35 + 0.65 * Math.sin(t * (1.5 + r3 * 1.8) + i * 2.9);
        const cyan = i % 2 === 0;
        rgb = cyan ? '100, 240, 255' : '208, 120, 255';
        rad = 4.4 + r3 * 3.0;
        alpha = (cyan ? 0.22 : 0.19) * twinkle;
      } else if (isPixelcore) {
        const nearBrazier = i < 8;
        if (nearBrazier) {
          const bx = i < 4 ? 118 : 362;
          const life = ((r2 + t * (0.34 + r3 * 0.28)) % 1 + 1) % 1;
          wx = bx + (r1 - 0.5) * 20 + Math.sin(t * 2.5 + i * 3.1) * 5;
          wy = 112 - life * 64;
          rgb = this.pcIceMix > 0.35 ? '118, 224, 255' : '255, 166, 74';
          rad = 4.0 + (1 - life) * 2.4;
          alpha = 0.34 * Math.sin(life * Math.PI);
        } else {
          wx = ((r1 * 480 + t * (3.0 + r3 * 4.2)) % 500 + 500) % 500 - 10;
          wy = 24 + r2 * 212 + Math.sin(t * 0.7 + i * 1.9) * 5;
          const twinkle = 0.4 + 0.6 * Math.sin(t * (1.3 + r3) + i * 2.7);
          rgb = this.pcBossMix > 0.45 ? '255, 110, 128' : this.pcIceMix > 0.35 ? '138, 228, 255' : '188, 214, 255';
          rad = 4.2 + r3 * 2.8;
          alpha = 0.16 * twinkle;
        }
      } else {
        // Cool moonlit atmospheric mist-motes + faint brazier sparks on Citadel Bridge
        const nearBrazier = i < 6;
        if (nearBrazier) {
          const bx = i < 3 ? 140 : 338;
          const life = ((r2 + t * (0.28 + r3 * 0.22)) % 1 + 1) % 1;
          wx = bx + (r1 - 0.5) * 26 + Math.sin(t * 2.2 + i * 3.1) * 6;
          wy = 74 - life * 58;
          rgb = '255, 172, 82';
          rad = 4.2 + (1 - life) * 2.4;
          alpha = 0.34 * Math.sin(life * Math.PI);
        } else {
          wx = ((r1 * 480 + t * (3.2 + r3 * 4.5)) % 500 + 500) % 500 - 10;
          wy = 22 + r2 * 210 + Math.sin(t * 0.65 + i * 1.9) * 5;
          const twinkle = 0.4 + 0.6 * Math.sin(t * (1.2 + r3) + i * 2.7);
          rgb = '178, 212, 255';
          rad = 4.5 + r3 * 3.0;
          alpha = 0.15 * twinkle;
        }
      }

      const sx = (wx - this.yaw * 52) * 2;
      const sy = wy * 2;
      const g = fctx.createRadialGradient(sx, sy, 0, sx, sy, rad * 2);
      g.addColorStop(0, `rgba(255, 255, 255, ${(alpha * 1.15).toFixed(3)})`);
      g.addColorStop(0.28, `rgba(${rgb}, ${(alpha * 0.78).toFixed(3)})`);
      g.addColorStop(1, `rgba(${rgb}, 0)`);
      fctx.fillStyle = g;
      fctx.fillRect(sx - rad * 2, sy - rad * 2, rad * 4, rad * 4);
    }
    fctx.restore();
  }

  draw(battle, reduceMotion, floorLights = [], bgDim = 0, cam = null) {
    // Sync to real-time 1.0x speed (battle.now advances at GAME_TIME_SCALE = 0.5)
    const realNow = reduceMotion ? 0 : battle.now * 2;
    const round = battle.round || 1;
    const stageId = this.resolveStageId(battle.stage);
    const st = this.stages?.[stageId];
    const manifest = st?.manifest;
    const rig = st?.rig;
    const L = manifest?.lighting;
    if (!st || !L) return;

    this.horizonY = manifest.horizonY ?? 140;
    const isForest = stageId === 'woodlands';
    const isSanctum = stageId === 'citadel_sanctum';
    const enraged = battle.enemies?.some((e) => e.enraged && e.hp > 0);
    const targetVolc = isForest ? 0.0 : isSanctum ? (enraged ? 1.15 : L.volcanicBase) : round === 2 ? 0.18 : L.volcanicBase;
    const targetTorch = isForest ? 0.0 : isSanctum ? (enraged ? 1.35 : Math.min(1.18, L.torchBase)) : round === 2 ? 1.12 : L.torchBase;
    this.volcanic += (targetVolc - this.volcanic) * 0.08;
    this.torch += (targetTorch - this.torch) * 0.08;
    const camZoom = cam?.zoom ?? 1;
    const camPanX = cam?.panX ?? 0;
    const camPanY = cam?.panY ?? 0;
    // Tie 2.5D parallax gently to camera pan so panning creates authentic Octopath diorama depth!
    this.yaw = reduceMotion ? 0 : Math.sin(realNow * 0.34) * 0.011 + (camPanX / 480) * 0.22;
    this.pitch = reduceMotion ? 0 : Math.cos(realNow * 0.26) * 0.003 + (camPanY / 270) * 0.12;

    const animateRig = !reduceMotion && this.layers.rigMotion;
    const bloomQueue = [];

    // 0. Render 120fps Mob-Style Midground Rig + behind_mid & mid PixelFX onto 960x540 crisp midCanvas
    const mctx = this.mctx;
    mctx.setTransform(1, 0, 0, 1, 0, 0);
    mctx.clearRect(0, 0, 960, 540);

    if (this.layers.effects && rig?.pixelfx) {
      for (const em of rig.pixelfx) {
        if (em.layer !== 'behind_mid') continue;
        const sh = this.stageFx[em.effect];
        if (!sh) continue;
        const fr = drawPixelFx(mctx, sh, realNow, em, 2);
        if (em.bloom) bloomQueue.push({ sheet: sh, frame: fr, em, depth: 0.45 });
      }
    }
    if (this.layers.mid) {
      if (rig?.midRig && st.parts) {
        const mats = evalStageRig(rig.midRig, realNow, animateRig);
        mctx.imageSmoothingEnabled = false;
        for (const key of rig.midRig.layers) {
          const img = st.parts[key];
          if (!img) continue;
          const m = mats[key];
          mctx.save();
          mctx.setTransform(m[0] * 2, m[1] * 2, m[2] * 2, m[3] * 2, m[4] * 2, m[5] * 2);
          mctx.drawImage(img, 0, 0);
          mctx.restore();
        }
      } else if (st.bg_mid) {
        mctx.drawImage(st.bg_mid, 0, 0, 960, 540);
      }
    }
    if (this.layers.effects && rig?.pixelfx) {
      for (const em of rig.pixelfx) {
        if (em.layer !== 'mid') continue;
        const sh = this.stageFx[em.effect];
        if (!sh) continue;
        const fr = drawPixelFx(mctx, sh, realNow, em, 2);
        if (em.bloom) bloomQueue.push({ sheet: sh, frame: fr, em, depth: 0.45 });
      }
    }

    const hasBraziers = Array.isArray(L.braziers) && L.braziers.length >= 2;
    const horizonUV = this.horizonY / 270;

    if (st.pixelcore) {
      let targetFire = 0;
      let targetIce = 0;
      for (const fl of floorLights) {
        if (!fl || !fl.effectName) continue;
        const n = fl.effectName;
        if (/fire|flame|meteor|ember|blaze|phoenix|inferno/i.test(n) || (fl.r > 0.85 && fl.g < 0.65 && fl.b < 0.35)) {
          targetFire = Math.max(targetFire, Math.min(1, fl.power * 1.85));
        } else if (/frost|glacier|glacial|ice|thunder|spark|volt|spring-mist|tidal|glimmer|radiant|seraph|soulblade|shadow|umbral|eclipse/i.test(n) || fl.b > 0.62) {
          targetIce = Math.max(targetIce, Math.min(1, fl.power * 1.85));
        }
      }
      const isBossRound = Boolean(battle.enemies?.some((e) => e.boss && e.hp > 0));
      const targetBoss = isBossRound ? 1 : 0;
      this.pcFireMix += (targetFire - this.pcFireMix) * (targetFire > this.pcFireMix ? 0.24 : 0.10);
      this.pcIceMix += (targetIce - this.pcIceMix) * (targetIce > this.pcIceMix ? 0.24 : 0.10);
      this.pcBossMix += (targetBoss - this.pcBossMix) * 0.08;
    }

    if (this.gl && this.pcProg && this.textures[stageId]?.pcNormal) {
      const gl = this.gl;
      const tex = this.textures[stageId];
      gl.viewport(0, 0, this.bgCanvas.width, this.bgCanvas.height);
      gl.useProgram(this.pcProg.program);

      const bind = (unit, t, u) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.uniform1i(u, unit);
      };
      bind(0, tex.pcNormal, this.pcProg.u_pcNormal);
      bind(1, tex.pcFire, this.pcProg.u_pcFire);
      bind(2, tex.pcIce, this.pcProg.u_pcIce);
      bind(3, tex.pcBoss, this.pcProg.u_pcBoss);
      bind(4, tex.pcDepth, this.pcProg.u_pcDepth);

      gl.uniform2f(this.pcProg.u_res, 480, 270);
      gl.uniform1f(this.pcProg.u_time, realNow);
      gl.uniform1f(this.pcProg.u_yaw, this.yaw);
      gl.uniform1f(this.pcProg.u_pitch, this.pitch);
      gl.uniform1f(this.pcProg.u_camZoom, camZoom);
      gl.uniform2f(this.pcProg.u_camPan, camPanX / 480, camPanY / 270);
      gl.uniform1f(this.pcProg.u_showLight, this.layers.lighting ? 1 : 0);
      gl.uniform1f(this.pcProg.u_fireMix, this.pcFireMix);
      gl.uniform1f(this.pcProg.u_iceMix, this.pcIceMix);
      gl.uniform1f(this.pcProg.u_bossMix, this.pcBossMix);
      gl.uniform1f(this.pcProg.u_vigStr, L.vignetteStrength);
      gl.uniform1f(this.pcProg.u_dim, bgDim);
      gl.uniform2fv(this.pcProg.u_b1, hasBraziers ? L.braziers[0] : [0.246, 0.44]);
      gl.uniform2fv(this.pcProg.u_b2, hasBraziers ? L.braziers[1] : [0.754, 0.44]);

      const flKeys = [
        [this.pcProg.u_fl0, this.pcProg.u_fc0],
        [this.pcProg.u_fl1, this.pcProg.u_fc1],
        [this.pcProg.u_fl2, this.pcProg.u_fc2],
      ];
      for (let i = 0; i < 3; i++) {
        const fl = floorLights[i];
        if (fl) {
          const [ux, uy] = this.screenToStageUV(fl.x, fl.y);
          gl.uniform4f(flKeys[i][0], ux, uy, fl.radius, 0);
          gl.uniform4f(flKeys[i][1], fl.r, fl.g, fl.b, fl.power);
        } else {
          gl.uniform4f(flKeys[i][0], 0, 0, 0, 0);
          gl.uniform4f(flKeys[i][1], 0, 0, 0, 0);
        }
      }
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    } else if (this.gl && this.prog && this.textures[stageId]?.sky && this.midTex) {
      const gl = this.gl;
      const tex = this.textures[stageId];
      gl.viewport(0, 0, this.bgCanvas.width, this.bgCanvas.height);
      gl.useProgram(this.prog.program);

      gl.bindTexture(gl.TEXTURE_2D, this.midTex);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, this.midCanvas);

      const bind = (unit, t, u) => {
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, t);
        gl.uniform1i(u, unit);
      };
      bind(0, tex.sky, this.prog.u_sky);
      bind(1, tex.far, this.prog.u_far);
      bind(2, this.midTex, this.prog.u_mid);
      bind(3, tex.ground, this.prog.u_ground);
      bind(4, tex.norm, this.prog.u_norm);

      gl.uniform2f(this.prog.u_res, 480, 270);
      gl.uniform1f(this.prog.u_time, realNow);
      gl.uniform1f(this.prog.u_yaw, this.yaw);
      gl.uniform1f(this.prog.u_pitch, this.pitch);
      gl.uniform1f(this.prog.u_horizon, horizonUV);
      gl.uniform1f(this.prog.u_camZoom, camZoom);
      gl.uniform2f(this.prog.u_camPan, camPanX / 480, camPanY / 270);

      gl.uniform1f(this.prog.u_showSky, this.layers.sky ? 1 : 0);
      gl.uniform1f(this.prog.u_showFar, this.layers.far ? 1 : 0);
      gl.uniform1f(this.prog.u_showMid, (this.layers.mid || this.layers.effects) ? 1 : 0);
      gl.uniform1f(this.prog.u_showGround, this.layers.ground ? 1 : 0);
      gl.uniform1f(this.prog.u_showLight, this.layers.lighting ? 1 : 0);

      gl.uniform1f(this.prog.u_hasBraziers, hasBraziers ? 1 : 0);
      gl.uniform2fv(this.prog.u_b1, hasBraziers ? L.braziers[0] : [0, 0]);
      gl.uniform2fv(this.prog.u_b2, hasBraziers ? L.braziers[1] : [0, 0]);
      gl.uniform1f(this.prog.u_torch, this.torch);
      gl.uniform1f(this.prog.u_volcanic, this.volcanic);
      gl.uniform1f(this.prog.u_dapple, L.dappledCanopy ?? 0);
      gl.uniform1f(this.prog.u_puddle, L.puddleStrength ?? 0);

      gl.uniform3fv(this.prog.u_farHazeCol, L.farHazeColor);
      gl.uniform1f(this.prog.u_farHazeStr, L.farHazeStrength);
      gl.uniform3fv(this.prog.u_mistCol, L.mistColor ?? L.farHazeColor);
      gl.uniform1f(this.prog.u_mistStr, L.mistStrength ?? 0.14);
      gl.uniform1f(this.prog.u_seamAO, isForest ? 0.30 : isSanctum ? 0.46 : 0.44);
      gl.uniform3fv(this.prog.u_rayCol, L.godRayColor);
      gl.uniform1f(this.prog.u_rayStr, L.godRayStrength);
      gl.uniform1f(this.prog.u_rayAng, L.godRayAngle);
      gl.uniform3fv(this.prog.u_keyCol, L.keyColor);
      gl.uniform2fv(this.prog.u_keyDir, L.keyDir);
      gl.uniform1f(this.prog.u_vigStr, L.vignetteStrength);
      gl.uniform1f(this.prog.u_dim, bgDim);

      const flKeys = [
        [this.prog.u_fl0, this.prog.u_fc0],
        [this.prog.u_fl1, this.prog.u_fc1],
        [this.prog.u_fl2, this.prog.u_fc2],
      ];
      for (let i = 0; i < 3; i++) {
        const fl = floorLights[i];
        if (fl) {
          const [ux, uy] = this.screenToStageUV(fl.x, fl.y);
          gl.uniform4f(flKeys[i][0], ux, uy, fl.radius, 0);
          gl.uniform4f(flKeys[i][1], fl.r, fl.g, fl.b, fl.power);
        } else {
          gl.uniform4f(flKeys[i][0], 0, 0, 0, 0);
          gl.uniform4f(flKeys[i][1], 0, 0, 0, 0);
        }
      }
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    } else if (this.fallbackCtx) {
      const fctx2 = this.fallbackCtx;
      const bw = this.bgCanvas.width;
      const bh = this.bgCanvas.height;
      fctx2.save();
      fctx2.setTransform(1, 0, 0, 1, 0, 0);
      fctx2.clearRect(0, 0, bw, bh);
      this.applyCamTransform(fctx2, bw, bh, cam);
      fctx2.imageSmoothingEnabled = false;
      if (st.pixelcore && st.pc_normal) {
        fctx2.drawImage(st.pc_normal, 0, 0, bw, bh);
        if (this.layers.lighting) {
          if (this.pcBossMix > 0.01 && st.pc_boss) {
            fctx2.globalAlpha = Math.min(1, this.pcBossMix);
            fctx2.drawImage(st.pc_boss, 0, 0, bw, bh);
          }
          if (this.pcFireMix > 0.01 && st.pc_fire) {
            fctx2.globalAlpha = Math.min(1, this.pcFireMix);
            fctx2.drawImage(st.pc_fire, 0, 0, bw, bh);
          }
          if (this.pcIceMix > 0.01 && st.pc_ice) {
            fctx2.globalAlpha = Math.min(1, this.pcIceMix);
            fctx2.drawImage(st.pc_ice, 0, 0, bw, bh);
          }
          fctx2.globalAlpha = 1;
        }
      } else {
        if (this.layers.sky && st.sky) fctx2.drawImage(st.sky, 0, 0, bw, bh);
        if (this.layers.far && st.bg_far) fctx2.drawImage(st.bg_far, 0, 0, bw, bh);
        if (this.layers.mid) fctx2.drawImage(this.midCanvas, 0, 0, bw, bh);
        if (this.layers.ground && st.ground) fctx2.drawImage(st.ground, 0, 0, bw, bh);
      }
      fctx2.restore();
    }

    // Crisp Foreground PixelFX + Zero-Blur Corner Framing (`#hd2d-frame`), unified with camera
    if (this.frctx && this.frameCanvas) {
      const fr = this.frctx;
      const fw = this.frameCanvas.width;
      const fh = this.frameCanvas.height;
      fr.setTransform(1, 0, 0, 1, 0, 0);
      fr.clearRect(0, 0, fw, fh);
      fr.save();
      this.applyCamTransform(fr, fw, fh, cam);

      if (this.layers.effects && rig?.pixelfx) {
        for (const em of rig.pixelfx) {
          if (em.layer !== 'fg') continue;
          // Replace chunky 12fps woodlands confetti-leaves & sanctum fg sheet with crisp 120fps motes below
          if (em.effect === 'stage-woodlands-ambient' || em.effect === 'stage-sanctum-embers') continue;
          const sh = this.stageFx[em.effect];
          if (!sh) continue;
          const frame = drawPixelFx(fr, sh, realNow, em, 2, -this.yaw * 95, 0);
          if (em.bloom) bloomQueue.push({ sheet: sh, frame, em, depth: 0.72 });
        }
      }

      // Crisp corner framing ONLY for Woodlands organic foliage boughs (zero live blur; skip muddy corner blobs on Bridge/Sanctum)
      if (this.layers.frame && isForest && rig?.fgRig && st.parts) {
        const fx = -this.yaw * (0.96 - 0.58) * fw;
        const fy = -this.pitch * (0.96 - 0.58) * fh * 0.42;
        fr.save();
        fr.imageSmoothingEnabled = false;
        fr.globalAlpha = 0.88;
        const mats = evalStageRig(rig.fgRig, realNow, animateRig);
        for (const key of rig.fgRig.layers) {
          const img = st.parts[key];
          if (!img) continue;
          const m = mats[key];
          fr.save();
          fr.transform(m[0] * 2, m[1] * 2, m[2] * 2, m[3] * 2, m[4] * 2 + fx, m[5] * 2 + fy);
          fr.drawImage(img, 0, 0);
          fr.restore();
        }
        fr.restore();
      }
      fr.restore();
    }

    // Dedicated Zero-Blur Additive HD-2D Glows + 120fps Atmospheric Motes (`#hd2d-fg`)
    if (this.fctx) {
      const fctx = this.fctx;
      const fw = this.fgCanvas.width;
      const fh = this.fgCanvas.height;
      fctx.setTransform(1, 0, 0, 1, 0, 0);
      fctx.clearRect(0, 0, fw, fh);
      if (!this.layers.effects || !this.layers.lighting) return;

      if (bloomQueue.length) {
        fctx.save();
        this.applyCamTransform(fctx, fw, fh, cam);
        fctx.globalCompositeOperation = 'lighter';
        for (const item of bloomQueue) {
          const { em, depth } = item;
          if (em.effect === 'stage-sanctum-embers') continue;
          let screenX;
          let screenY;
          if (em.layer === 'fg') {
            screenX = em.x * 2 - this.yaw * 95;
            screenY = em.y * 2;
          } else {
            const u = em.x / 480;
            const v = em.y / 270;
            const disp = depth - 0.58;
            screenX = (u - this.yaw * disp) * fw;
            screenY = (v - this.pitch * disp * 0.42) * fh;
          }
          const isBrazier = em.effect === 'stage-brazier-flame';
          const isLantern = em.effect === 'stage-woodlands-lantern';
          const flick = reduceMotion ? 1 : (0.90 + 0.10 * Math.sin(realNow * (isBrazier ? 10.6 : 4.2) + em.x * 0.17));
          const pwr = (em.bloom.power ?? 0.55) * (isBrazier ? Math.min(1.15, this.torch) : 1) * flick;
          const [rr, gg, bb] = em.bloom.rgb ?? [1, 0.55, 0.16];
          const rgb = `${Math.round(rr * 255)}, ${Math.round(gg * 255)}, ${Math.round(bb * 255)}`;
          const gy = screenY - (isBrazier ? 26 : isLantern ? 8 : 0);
          const rOuter = isBrazier ? 112 : isLantern ? 54 : 74;
          const rInner = isBrazier ? 38 : isLantern ? 18 : 26;
          // Soft outer atmospheric halo (controlled amber/gold — zero white rectangular pillar blowout!)
          const outerA = Math.min(isBrazier ? 0.24 : 0.22, pwr * 0.28);
          const gOuter = fctx.createRadialGradient(screenX, gy, 0, screenX, gy, rOuter);
          gOuter.addColorStop(0, `rgba(${rgb}, ${outerA.toFixed(3)})`);
          gOuter.addColorStop(0.45, `rgba(${rgb}, ${(outerA * 0.42).toFixed(3)})`);
          gOuter.addColorStop(1, `rgba(${rgb}, 0)`);
          fctx.fillStyle = gOuter;
          fctx.fillRect(screenX - rOuter, gy - rOuter, rOuter * 2, rOuter * 2);
          // Tight warm flame heart
          const innerA = Math.min(isBrazier ? 0.28 : 0.24, pwr * 0.34);
          const gInner = fctx.createRadialGradient(screenX, gy + (isBrazier ? 8 : 0), 0, screenX, gy + (isBrazier ? 8 : 0), rInner);
          gInner.addColorStop(0, `rgba(255, 224, 152, ${innerA.toFixed(3)})`);
          gInner.addColorStop(0.5, `rgba(${rgb}, ${(innerA * 0.45).toFixed(3)})`);
          gInner.addColorStop(1, `rgba(${rgb}, 0)`);
          fctx.fillStyle = gInner;
          fctx.fillRect(screenX - rInner, gy - rInner + 8, rInner * 2, rInner * 2);
        }
        fctx.restore();
      }

      this.paintAmbientMotes(fctx, stageId, realNow, reduceMotion, cam);
    }
  }

  paintAoEMood(mood, cam = null) {
    if (!this.fctx || !mood || mood.strength <= 0) return;
    const { tint, side, strength, skyFlash } = mood;
    const ctx = this.fctx;
    const x = side === 'ally' ? 360 : 120;
    const y = 94;
    const radius = 172;
    const rgb = tint.map((channel) => Math.round((channel + (1 - channel) * skyFlash * .65) * 255)).join(',');
    const alpha = strength * .24 + skyFlash * .22;
    ctx.save();
    this.applyCamTransform(ctx, this.fgCanvas.width, this.fgCanvas.height, cam);
    ctx.scale(this.fgCanvas.width / 480, this.fgCanvas.height / 214);
    const wash = ctx.createRadialGradient(x, y, 0, x, y, radius);
    wash.addColorStop(0, `rgba(${rgb},${alpha})`);
    wash.addColorStop(.44, `rgba(${rgb},${alpha * .64})`);
    wash.addColorStop(.74, `rgba(${rgb},${alpha * .14})`);
    wash.addColorStop(1, `rgba(${rgb},0)`);
    ctx.fillStyle = wash;
    ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2);
    ctx.restore();
  }

  paintActorGlows(glows, cam = null) {
    if (!this.fctx || !glows?.length) return;
    const fctx = this.fctx;
    const scaleX = this.fgCanvas.width / 480;
    const scaleY = this.fgCanvas.height / 270;

    fctx.save();
    this.applyCamTransform(fctx, this.fgCanvas.width, this.fgCanvas.height, cam);
    fctx.globalCompositeOperation = 'lighter';
    for (const g of glows) {
      const gx = g.x * scaleX;
      const gy = g.y * scaleY;
      const rad = g.radius * scaleX;
      if (rad <= 0 || g.alpha <= 0.005) continue;
      const [r, gr, b] = g.rgb;
      const a = Math.min(0.28, g.alpha);
      const grad = fctx.createRadialGradient(gx, gy, 0, gx, gy, rad);
      grad.addColorStop(0, `rgba(${Math.min(255, r + 48)}, ${Math.min(255, gr + 48)}, ${Math.min(255, b + 48)}, ${a.toFixed(3)})`);
      grad.addColorStop(0.45, `rgba(${r}, ${gr}, ${b}, ${(a * 0.52).toFixed(3)})`);
      grad.addColorStop(1, `rgba(${r}, ${gr}, ${b}, 0)`);
      fctx.fillStyle = grad;
      fctx.beginPath();
      fctx.arc(gx, gy, rad, 0, Math.PI * 2);
      fctx.fill();
    }
    fctx.restore();
  }

  paintEffectBloom(activeEffects, cam = null, reduceMotion = false) {
    if (!this.fctx || !activeEffects?.length) return;
    const fctx = this.fctx;
    const scaleX = this.fgCanvas.width / 480;
    const scaleY = this.fgCanvas.height / 270;
    fctx.save();
    this.applyCamTransform(fctx, this.fgCanvas.width, this.fgCanvas.height, cam);
    fctx.globalCompositeOperation = 'lighter';

    for (const fx of activeEffects) {
      const { sheet, frame, flip, x, y, elapsed, duration, waveTimes, area, primary, bloom } = fx;
      const power = bloom.bloom ?? 0.72;
      const drawX = Math.round(x) * scaleX;
      const drawY = Math.round(y) * scaleY;

      if (sheet && frame) {
        const [px, py] = sheet.pivot;
        fctx.save();
        fctx.imageSmoothingEnabled = false;
        fctx.translate(drawX, drawY);
        if (flip) fctx.scale(-1, 1);
        fctx.globalAlpha = Math.min(0.32, (area ? 0.22 : 0.28) * power);
        fctx.drawImage(sheet.image, frame.x, frame.y, frame.w, frame.h, -px * scaleX, -py * scaleY, frame.w * scaleX, frame.h * scaleY);
        fctx.restore();
      }

      if (!primary) continue;
      const [r, g, b] = bloom.rgb;
      const rgbStr = `${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}`;
      const progress = elapsed / duration;
      const peak = bloom.peak ?? 0.28;
      const buildupPeak = area && waveTimes?.length ? Math.min(peak, waveTimes[0] * .76 / duration) : peak;
      const buildup = Math.max(0, 1 - Math.abs(progress - buildupPeak) * 2.5) *
        Math.min(1, (1 - progress) * 10);
      const impact = reduceMotion ? 0 : wavePulse(waveTimes, elapsed);
      const pulse = Math.min(1, buildup * (area ? .55 : 1) + impact);

      const cy = drawY + (bloom.yOff ?? -16) * scaleY;

      if (pulse > 0.02) {
        const rad = (area ? 88 : 46) * power * scaleX;
        const grad = fctx.createRadialGradient(drawX, cy, 2, drawX, cy, rad);
        grad.addColorStop(0, `rgba(255,255,255,${(0.28 * pulse + 0.16 * impact).toFixed(3)})`);
        grad.addColorStop(0.38, `rgba(${rgbStr},${(0.26 * pulse).toFixed(3)})`);
        grad.addColorStop(1, `rgba(${rgbStr},0)`);
        fctx.fillStyle = grad;
        fctx.fillRect(drawX - rad, cy - rad, rad * 2, rad * 2);
      }

      const flare = bloom.flare ?? 0;
      const flarePulse = area ? Math.max(impact, buildup * .32) : pulse;
      if (!reduceMotion && flarePulse > 0.22 && flare > 0) {
        fctx.save();
        const rx = (50 + 38 * flare) * scaleX;
        const a = Math.min(0.22, (area ? 0.28 : 0.15) * flarePulse * flare);
        fctx.translate(drawX, cy);
        fctx.scale(2.2, 0.2);
        const lg = fctx.createRadialGradient(0, 0, 2, 0, 0, rx * 0.5);
        lg.addColorStop(0, `rgba(255,255,255,${(a * 1.35).toFixed(3)})`);
        lg.addColorStop(0.32, `rgba(${rgbStr},${a.toFixed(3)})`);
        lg.addColorStop(1, `rgba(${rgbStr},0)`);
        fctx.fillStyle = lg;
        fctx.fillRect(-rx * 0.55, -rx * 0.55, rx * 1.1, rx * 1.1);
        fctx.restore();
      }
    }

    fctx.restore();
  }

  paintImpactFlash(flash, cam = null) {
    if (!this.fctx || !flash || flash.alpha <= 0.005) return;
    const fctx = this.fctx;
    const sx = this.fgCanvas.width / 480;
    const sy = this.fgCanvas.height / 270;
    const gx = flash.x * sx;
    const gy = flash.y * sy;
    const rad = flash.radius * sx;
    const [r, g, b] = flash.rgb;
    fctx.save();
    this.applyCamTransform(fctx, this.fgCanvas.width, this.fgCanvas.height, cam);
    fctx.globalCompositeOperation = 'lighter';
    const grad = fctx.createRadialGradient(gx, gy, 0, gx, gy, rad);
    grad.addColorStop(0, `rgba(255, 255, 255, ${(flash.alpha * 0.72).toFixed(3)})`);
    grad.addColorStop(0.28, `rgba(${r}, ${g}, ${b}, ${(flash.alpha * 0.52).toFixed(3)})`);
    grad.addColorStop(1, `rgba(${r}, ${g}, ${b}, 0)`);
    fctx.fillStyle = grad;
    fctx.fillRect(gx - rad, gy - rad, rad * 2, rad * 2);
    fctx.restore();
  }

  paintLootBloom(lights, cam = null) {
    if (!this.fctx || !lights?.length) return;
    const fctx = this.fctx;
    const sx = this.fgCanvas.width / 480;
    const sy = this.fgCanvas.height / 270;
    fctx.save();
    this.applyCamTransform(fctx, this.fgCanvas.width, this.fgCanvas.height, cam);
    fctx.globalCompositeOperation = 'lighter';
    for (const l of lights) {
      const intensity = Math.max(0, Math.min(1.5, l.intensity ?? 0));
      if (intensity <= 0.01) continue;
      const gx = l.x * sx;
      const gy = l.y * sy;
      const [r, g, b] = l.rgb ?? [1, 0.85, 0.35];
      const rgbStr = `${Math.round(r * 255)}, ${Math.round(g * 255)}, ${Math.round(b * 255)}`;

      const rad = (l.radius ?? 20) * sx;
      if (rad > 1) {
        const a = Math.min(0.32, 0.24 * intensity);
        const grad = fctx.createRadialGradient(gx, gy, 0, gx, gy, rad);
        grad.addColorStop(0, `rgba(255, 255, 255, ${(a * 0.95).toFixed(3)})`);
        grad.addColorStop(0.36, `rgba(${rgbStr}, ${a.toFixed(3)})`);
        grad.addColorStop(1, `rgba(${rgbStr}, 0)`);
        fctx.fillStyle = grad;
        fctx.fillRect(gx - rad, gy - rad, rad * 2, rad * 2);
      }

      if (l.pillarHeight > 1 && l.pillarWidth > 0.5) {
        const pw = l.pillarWidth * sx;
        const ph = l.pillarHeight * sy;
        const pa = Math.min(0.34, 0.26 * intensity);
        const pGrad = fctx.createLinearGradient(gx, gy, gx, gy - ph);
        pGrad.addColorStop(0, `rgba(255, 255, 255, ${(pa * 0.9).toFixed(3)})`);
        pGrad.addColorStop(0.22, `rgba(${rgbStr}, ${pa.toFixed(3)})`);
        pGrad.addColorStop(1, `rgba(${rgbStr}, 0)`);
        fctx.fillStyle = pGrad;
        fctx.fillRect(gx - pw * 0.5, gy - ph, pw, ph);
      }

      if (l.flare > 0.05) {
        fctx.save();
        const rx = (28 + 34 * l.flare) * sx;
        const fa = Math.min(0.24, 0.16 * intensity * l.flare);
        fctx.translate(gx, gy);
        fctx.scale(2.2, 0.2);
        const lg = fctx.createRadialGradient(0, 0, 1, 0, 0, rx * 0.5);
        lg.addColorStop(0, `rgba(255, 255, 255, ${(fa * 1.3).toFixed(3)})`);
        lg.addColorStop(0.34, `rgba(${rgbStr}, ${fa.toFixed(3)})`);
        lg.addColorStop(1, `rgba(${rgbStr}, 0)`);
        fctx.fillStyle = lg;
        fctx.fillRect(-rx * 0.55, -rx * 0.55, rx * 1.1, rx * 1.1);
        fctx.restore();
      }
    }
    fctx.restore();
  }
}
