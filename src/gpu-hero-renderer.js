// Chronicle Keeper — 240fps+ WebGL2 GPU Hero Renderer
// Pixel-exact 1:1 GPU port of src/hero-pixelfx.js:
// - Raw 1:1 native-pixel blits & EPX 4x inverse-affine blits with 2-octave cloth/hair wave physics
// - Analytical GPU IK arms (drawSleekArm) with exact scanline quad masks + 4-neighbor 1px #080616 ink outlines
// - GPU weapon emissives (fire/frost/orb), directional blade glints, flash, and micro-VFX (crescent slashes, glows, sparks)
// - Zero per-frame CPU pixel loops and zero per-frame putImageData uploads.

import { HERO_RIG_FRAME, collectHeroDrawOps } from './hero-pixelfx.js';

const FW = HERO_RIG_FRAME.width;
const FH = HERO_RIG_FRAME.height;
const FOOT_Y = HERO_RIG_FRAME.footY;

function unpackRGBA255(col) {
  return [col & 255, (col >>> 8) & 255, (col >>> 16) & 255, (col >>> 24) & 255];
}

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
    throw new Error(`GPU hero shader compile failed: ${log}`);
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
    throw new Error(`GPU hero program link failed: ${log}`);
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
// SHADERS (GLSL 300 es — exact pixel-center coordinate parity with hero-pixelfx.js)
// ============================================================================

const QUAD_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aUnit; // [0..1] x [0..1]
uniform vec4 uRect;       // x0, y0, x1, y1 in top-down pixel space
uniform vec2 uCanvasSize; // (124.0, 80.0)
void main() {
  vec2 px = mix(uRect.xy, uRect.zw, aUnit);
  float ndcX = (px.x / uCanvasSize.x) * 2.0 - 1.0;
  float ndcY = 1.0 - (px.y / uCanvasSize.y) * 2.0;
  gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);
}
`;

// 1:1 GPU port of blitPartEpx (both raw 1:1 fast path and EPX4 inverse-affine + cloth wave path)
const PART_FS = `#version 300 es
precision highp float;
precision highp int;

uniform vec2 uCanvasSize;
uniform int uPass;         // 0 = color, 1 = emissive/glint light
uniform int uUseRaw;       // 1 = exact 1:1 raw blit, 0 = inverse-affine + EPX4 + wave
uniform float uMaxClipY;
uniform ivec2 uRawOffset;  // (ox, oy)
uniform ivec4 uBbox;       // (x0, y0, x1, y1)
uniform ivec2 uTexSize4;   // (w4, h4)
uniform vec2 uPivot;
uniform vec2 uDest;
uniform float uCosA;
uniform float uSinA;
uniform vec2 uInvScale;

uniform float uWaveEnabled;
uniform vec2 uWaveAnchor;
uniform vec2 uWaveScale;
uniform vec2 uWaveRange;   // (minD, maxD)
uniform vec2 uWaveFreq;    // (freqX, freqY)
uniform float uWavePhase;
uniform float uWaveAmp;
uniform vec2 uWaveGust;

uniform int uEmissiveFire;
uniform int uEmissiveFrost;
uniform int uEmissiveOrb;  // 0 = none, 1 = sapphire, 2 = lunar, 3 = astral

uniform int uGlintEnabled;
uniform vec2 uGlintPivot;
uniform vec2 uGlintAxis;
uniform float uGlintLen;
uniform float uGlintU;
uniform float uGlintWidth;
uniform float uGlintBoost;
uniform vec3 uGlintRGB;    // 0..255

uniform float uFlash;

uniform sampler2D uRawTex;
uniform sampler2D uEpx4Tex;

out vec4 fragColor;

void main() {
  float sx = floor(gl_FragCoord.x);
  float sy = (uCanvasSize.y - 1.0) - floor(gl_FragCoord.y);
  if (sy > uMaxClipY) discard;

  vec4 tex;
  float lx;
  float ly;

  if (uUseRaw == 1) {
    ivec2 lxy = ivec2(int(sx) - uRawOffset.x, int(sy) - uRawOffset.y);
    if (lxy.x < uBbox.x || lxy.x > uBbox.z || lxy.y < uBbox.y || lxy.y > uBbox.w) discard;
    tex = texelFetch(uRawTex, lxy, 0);
    if (tex.a < 0.5) discard;
    lx = float(lxy.x);
    ly = float(lxy.y);
  } else {
    float dx = (sx + 0.5) - uDest.x;
    float dy = (sy + 0.5) - uDest.y;
    lx = (dx * uCosA + dy * uSinA) * uInvScale.x + uPivot.x;
    ly = (-dx * uSinA + dy * uCosA) * uInvScale.y + uPivot.y;
    if (uWaveEnabled > 0.5) {
      float dist = length(vec2((lx - uWaveAnchor.x) * uWaveScale.x, (ly - uWaveAnchor.y) * uWaveScale.y));
      float wMask = smoothstep(uWaveRange.x, uWaveRange.y, dist);
      if (wMask > 0.001) {
        float travel = (lx - uWaveAnchor.x) * uWaveFreq.x + (ly - uWaveAnchor.y) * uWaveFreq.y;
        float w1 = sin(uWavePhase - travel);
        float w2 = sin(uWavePhase * 1.72 - travel * 1.48 + 1.1) * 0.40;
        float amp = uWaveAmp * wMask;
        lx -= (w1 * 0.42 + w2 * 0.22) * amp + uWaveGust.x * wMask;
        ly -= (w1 * 0.98 + w2 * 0.48) * amp + uWaveGust.y * wMask;
      }
    }
    ivec2 exy = ivec2(int(floor(lx * 4.0)), int(floor(ly * 4.0)));
    if (exy.x < 0 || exy.y < 0 || exy.x >= uTexSize4.x || exy.y >= uTexSize4.y) discard;
    tex = texelFetch(uEpx4Tex, exy, 0);
    if (tex.a < 0.5) discard;
  }

  vec3 rgb = floor(tex.rgb * 255.0 + 0.5);

  if (uPass == 1) {
    vec3 lAdd = vec3(0.0);
    if (uEmissiveFire == 1 && rgb.r > 200.5 && rgb.g > 90.5 && rgb.b < 109.5) {
      lAdd += vec3(255.0, 130.0, 38.0) * 0.44;
    }
    if (uEmissiveFrost == 1 && rgb.b > 175.5 && rgb.g > 130.5 && rgb.b > rgb.r + 30.5) {
      lAdd += vec3(88.0, 224.0, 255.0) * 0.44;
    }
    if (uEmissiveOrb == 1 && rgb.b > 160.5 && rgb.b > rgb.r + 40.5) {
      lAdd += vec3(90.0, 188.0, 255.0) * 0.52;
    } else if (uEmissiveOrb == 2 && rgb.r > 210.5 && rgb.g > 170.5 && lx < 18.0 && ly < 20.0) {
      lAdd += vec3(255.0, 218.0, 120.0) * 0.48;
    } else if (uEmissiveOrb == 3 && ((rgb.r > 180.5 && rgb.g > 195.5 && rgb.b > 225.5) || (rgb.r > 220.5 && rgb.g > 205.5 && rgb.b > 140.5)) && lx < 22.0 && ly < 22.0) {
      lAdd += vec3(188.0, 214.0, 255.0) * 0.50;
    }
    if (uGlintEnabled == 1) {
      float bu = ((uGlintPivot.x - lx) * uGlintAxis.x + (uGlintPivot.y - ly) * uGlintAxis.y) / uGlintLen;
      if (bu >= 0.0 && bu <= 1.05) {
        float dg = abs(bu - uGlintU);
        if (dg < uGlintWidth) {
          float gk = 1.0 - dg / uGlintWidth;
          float boost = gk * gk * uGlintBoost;
          if (boost > 0.25) {
            lAdd += uGlintRGB * (boost * 0.46);
          }
        }
      }
    }
    if (max(lAdd.r, max(lAdd.g, lAdd.b)) <= 0.5) discard;
    vec3 l01 = clamp(floor(lAdd) / 255.0, 0.0, 1.0);
    fragColor = vec4(l01, max(l01.r, max(l01.g, l01.b)));
    return;
  }

  if (uGlintEnabled == 1) {
    float bu = ((uGlintPivot.x - lx) * uGlintAxis.x + (uGlintPivot.y - ly) * uGlintAxis.y) / uGlintLen;
    if (bu >= 0.0 && bu <= 1.05) {
      float dg = abs(bu - uGlintU);
      if (dg < uGlintWidth) {
        float gk = 1.0 - dg / uGlintWidth;
        float boost = gk * gk * uGlintBoost;
        rgb = floor(min(vec3(255.0), rgb + boost * uGlintRGB * 0.65));
      }
    }
  }
  if (uFlash > 0.01) {
    rgb = floor(mix(rgb, vec3(255.0), uFlash));
  }
  fragColor = vec4(rgb / 255.0, 1.0);
}
`;

// 1:1 GPU port of drawSleekArm (exact scanline quad masks + 4-neighbor 1px #080616 outline + shading)
const ARM_FS = `#version 300 es
precision highp float;
precision highp int;

uniform vec2 uCanvasSize;
uniform int uFootY;

// 4 quads packed as 4 vec4s each: (p0.x, p0.y, p1.x, p1.y) and (p2.x, p2.y, p3.x, p3.y)
uniform vec4 uQA0, uQA1;
uniform int uHasB1;
uniform vec4 uQB10, uQB11;
uniform vec4 uQB20, uQB21;
uniform vec4 uQC0, uQC1;

uniform ivec2 uElbow;
uniform int uElbowInB;
uniform ivec2 uHand;
uniform ivec2 uWristHi1;
uniform ivec2 uWristHi2;

uniform int uIsNear;
uniform int uIsBareUpperGlove;
uniform int uUseGloveForearm;
uniform int uArmVert;
uniform int uUpVert;
uniform int uCoveredHand;
uniform int uHasWristSkin;
uniform float uFlash;

uniform vec3 uCD, uCM, uCL;
uniform vec3 uBrD, uBrMid, uBrRim, uBrL, uBrTrim, uBrFL2;
uniform vec3 uSkD, uSkM, uSkL;

out vec4 fragColor;

bool inQuadScanline(int ix, int iy, vec4 q01, vec4 q23) {
  float py = float(iy) + 0.5;
  vec2 p0 = q01.xy;
  vec2 p1 = q01.zw;
  vec2 p2 = q23.xy;
  vec2 p3 = q23.zw;
  float xMin = 1e9;
  float xMax = -1e9;
  int hits = 0;

  // Edge p3 -> p0
  if ((p0.y <= py && p3.y > py) || (p3.y <= py && p0.y > py)) {
    float x = p0.x + ((py - p0.y) / (p3.y - p0.y)) * (p3.x - p0.x);
    xMin = min(xMin, x); xMax = max(xMax, x); hits++;
  }
  // Edge p0 -> p1
  if ((p1.y <= py && p0.y > py) || (p0.y <= py && p1.y > py)) {
    float x = p1.x + ((py - p1.y) / (p0.y - p1.y)) * (p0.x - p1.x);
    xMin = min(xMin, x); xMax = max(xMax, x); hits++;
  }
  // Edge p1 -> p2
  if ((p2.y <= py && p1.y > py) || (p1.y <= py && p2.y > py)) {
    float x = p2.x + ((py - p2.y) / (p1.y - p2.y)) * (p1.x - p2.x);
    xMin = min(xMin, x); xMax = max(xMax, x); hits++;
  }
  // Edge p2 -> p3
  if ((p3.y <= py && p2.y > py) || (p2.y <= py && p3.y > py)) {
    float x = p3.x + ((py - p3.y) / (p2.y - p3.y)) * (p2.x - p3.x);
    xMin = min(xMin, x); xMax = max(xMax, x); hits++;
  }
  if (hits < 2) return false;
  float fx = float(ix);
  return fx >= ceil(xMin - 0.5) && fx <= floor(xMax - 0.5);
}

int evalArmMask(int x, int y) {
  int cw = int(uCanvasSize.x);
  if (x < 0 || x >= cw || y < 0 || y >= int(uCanvasSize.y)) return 0;
  int m = 0;
  if (inQuadScanline(x, y, uQA0, uQA1)) m |= 1;
  if (uHasB1 == 1 && inQuadScanline(x, y, uQB10, uQB11)) m |= 2;
  if (inQuadScanline(x, y, uQB20, uQB21)) m |= 2;
  if (inQuadScanline(x, y, uQC0, uQC1)) m |= 4;
  if (x >= 1 && x < cw - 1 && y >= 1 && y <= uFootY) {
    int edx = x - uElbow.x;
    int edy = y - uElbow.y;
    if (edx >= -1 && edx <= 1 && edy >= -1 && edy <= 1 && (edx * edx + edy * edy <= 2)) {
      m |= (uElbowInB == 1 ? 2 : 1);
    }
    int hdx = x - uHand.x;
    int hdy = y - uHand.y;
    if (hdx >= -1 && hdx <= 1 && hdy >= -1 && hdy <= 1 && ((abs(hdx) + abs(hdy) <= 1) || (hdx == -1 && hdy == 0))) {
      m |= 8;
    }
  }
  return m;
}

vec3 applyFlash(vec3 col) {
  if (uFlash <= 0.01) return col;
  vec3 c255 = floor(col * 255.0 + 0.5);
  return floor(mix(c255, vec3(255.0), uFlash)) / 255.0;
}

void main() {
  int ix = int(floor(gl_FragCoord.x));
  int iy = int((uCanvasSize.y - 1.0) - floor(gl_FragCoord.y));
  int cw = int(uCanvasSize.x);
  if (ix < 1 || ix >= cw - 1 || iy < 1 || iy > uFootY) discard;

  int m = evalArmMask(ix, iy);
  if (m == 0) {
    int n = evalArmMask(ix - 1, iy)
          | evalArmMask(ix + 1, iy)
          | evalArmMask(ix, iy - 1)
          | (iy < uFootY ? evalArmMask(ix, iy + 1) : 0);
    if (n != 0) {
      fragColor = vec4(8.0 / 255.0, 6.0 / 255.0, 22.0 / 255.0, 1.0);
      return;
    }
    discard;
  }

  bool mA = (m & 1) != 0;
  bool mB = (m & 2) != 0;
  bool mC = (m & 4) != 0;
  bool mD = (m & 8) != 0;

  vec3 col;
  if (mD) {
    if (uCoveredHand == 1) {
      col = (iy < uHand.y) ? uBrL : ((iy == uHand.y && ix <= uHand.x) ? uBrL : (iy == uHand.y ? uBrRim : uBrMid));
    } else {
      col = (iy < uHand.y) ? uSkL : ((iy == uHand.y && ix <= uHand.x) ? uSkL : (iy == uHand.y ? uSkM : uSkD));
    }
  } else if (uUseGloveForearm == 1 && (uIsBareUpperGlove == 1 ? (mB || mC) : (mC || (mB && !mA)))) {
    int mUp = evalArmMask(ix, iy - 1);
    int mDn = evalArmMask(ix, iy + 1);
    int sideStep = (uIsNear == 1) ? 1 : -1;
    int mSide1 = evalArmMask(ix + sideStep, iy);
    int mSide2 = evalArmMask(ix - sideStep, iy);
    bool gTop = ((mUp & 6) == 0);
    bool gSide = (uArmVert == 1) && ((mSide1 & 6) == 0);
    bool gBot = (iy == uFootY) || ((mDn & 6) == 0) || ((uArmVert == 1) && ((mSide2 & 6) == 0));
    bool isHi1 = (ix == uWristHi1.x && iy == uWristHi1.y);
    bool isHi2 = (uIsNear == 1) && (ix == uWristHi2.x && iy == uWristHi2.y);
    col = isHi1 ? uBrTrim : isHi2 ? uBrFL2 : (gTop || gSide) ? uBrRim : gBot ? uBrD : uBrMid;
  } else if (mC) {
    int mUp = evalArmMask(ix, iy - 1);
    col = ((mUp & 4) == 0) ? uBrL : uBrRim;
  } else if (uHasWristSkin == 1 && mB) {
    int mUp = evalArmMask(ix, iy - 1);
    int mDn = evalArmMask(ix, iy + 1);
    bool wTop = ((mUp & 2) == 0);
    bool wBot = (iy == uFootY) || ((mDn & 2) == 0);
    col = wTop ? uSkL : wBot ? uSkD : uSkM;
  } else {
    int mUp = evalArmMask(ix, iy - 1);
    int mDn = evalArmMask(ix, iy + 1);
    int sideStep = (uIsNear == 1) ? 1 : -1;
    int mSide1 = evalArmMask(ix + sideStep, iy);
    int mSide2 = evalArmMask(ix - sideStep, iy);
    bool aTop = ((mUp & 3) == 0) || ((uUpVert == 1) && ((mSide1 & 3) == 0));
    bool aBot = (iy == uFootY) || ((mDn & 3) == 0) || ((uUpVert == 1) && ((mSide2 & 3) == 0));
    col = aTop ? uCL : aBot ? uCD : uCM;
  }

  fragColor = vec4(applyFlash(col), 1.0);
}
`;

// 1:1 GPU port of drawGlow (exact (1 - d^2)^2 quadratic falloff)
const GLOW_FS = `#version 300 es
precision highp float;
uniform vec2 uCanvasSize;
uniform vec2 uCenter;
uniform float uInvRad;
uniform vec3 uRgb; // 0..255
uniform float uK;
out vec4 fragColor;
void main() {
  float sx = floor(gl_FragCoord.x);
  float sy = (uCanvasSize.y - 1.0) - floor(gl_FragCoord.y);
  vec2 d = (vec2(sx + 0.5, sy + 0.5) - uCenter) * uInvRad;
  float d2 = dot(d, d);
  if (d2 >= 1.0) discard;
  float fall = 1.0 - d2;
  vec3 l = clamp(floor(uRgb * (uK * fall * fall)) / 255.0, 0.0, 1.0);
  fragColor = vec4(l, max(l.r, max(l.g, l.b)));
}
`;

// Batched 1px pixel dots (putPx, blendPx, addLight, drawPxLine)
const POINT_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos;   // integer (ix, iy)
layout(location = 1) in vec4 aColor; // premultiplied RGBA (or additive light RGBA)
uniform vec2 uCanvasSize;
out vec4 vColor;
void main() {
  float ndcX = ((aPos.x + 0.5) / uCanvasSize.x) * 2.0 - 1.0;
  float ndcY = 1.0 - ((aPos.y + 0.5) / uCanvasSize.y) * 2.0;
  gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);
  gl_PointSize = 1.0;
  vColor = aColor;
}
`;

const POINT_FS = `#version 300 es
precision highp float;
in vec4 vColor;
out vec4 fragColor;
void main() {
  fragColor = vColor;
}
`;

// Solid polygon fill (fillPolyColor — crescent slashes, wrap smears, weapon cones)
const POLY_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aPos; // pixel space (px, py)
uniform vec2 uCanvasSize;
void main() {
  float ndcX = (aPos.x / uCanvasSize.x) * 2.0 - 1.0;
  float ndcY = 1.0 - (aPos.y / uCanvasSize.y) * 2.0;
  gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);
}
`;

const POLY_FS = `#version 300 es
precision highp float;
uniform vec2 uCanvasSize;
uniform float uMaxClipY;
uniform vec4 uColor; // premultiplied RGBA or additive light
out vec4 fragColor;
void main() {
  float sy = (uCanvasSize.y - 1.0) - floor(gl_FragCoord.y);
  if (sy > uMaxClipY) discard;
  fragColor = uColor;
}
`;

// Crisp pixel-exact display / composite shader (colorFbo + additive lightFbo + optional GPU HDR tint/rim/flash)
const PRESENT_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aUnit; // [0..1] x [0..1]
uniform vec4 uDestRect; // x0, y0, x1, y1 in destination canvas pixels (top-down)
uniform vec2 uDestSize; // destination viewport size
out vec2 vUv;
void main() {
  vec2 px = mix(uDestRect.xy, uDestRect.zw, aUnit);
  float ndcX = (px.x / uDestSize.x) * 2.0 - 1.0;
  float ndcY = 1.0 - (px.y / uDestSize.y) * 2.0;
  gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);
  // Top of dest (aUnit.y = 0) samples top of FBO texture (vUv.y = 1.0)
  vUv = vec2(aUnit.x, 1.0 - aUnit.y);
}
`;

const PRESENT_FS = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uColorTex;
uniform sampler2D uLightTex;
uniform float uLightScale;
uniform vec3 uTint;
uniform float uAlpha;
out vec4 fragColor;
void main() {
  vec4 c = texture(uColorTex, vUv);
  vec4 l = texture(uLightTex, vUv);
  // c is premultiplied; add additive light on top
  vec3 rgb = c.rgb * uTint + l.rgb * uLightScale;
  float a = clamp(max(c.a, max(l.r, max(l.g, l.b)) * uLightScale), 0.0, 1.0) * uAlpha;
  fragColor = vec4(rgb * uAlpha, a);
}
`;

// Direct-to-screen HD-2D Hero Composite Shader (draws directly onto #webgl-heroes 480x270 — ZERO 2D interop!)
// Handles ambient multiply, soft-light key lighting, directional 1-2px rim highlight, stage outline ink floor,
// hit/parry/spawn overlay, ATB-ready 1px shining outline + radiant halo, Pilfer phase slices, and additive lightFbo!
const STAGE_HERO_VS = `#version 300 es
precision highp float;
layout(location = 0) in vec2 aUnit; // [0..1] x [0..1]
uniform vec4 uDestRect; // x0, y0, x1, y1 in 480x270 screen space (top-down, padded by 2px for ATB glow)
uniform vec2 uDestSize; // (480, 270)
uniform vec3 uCam;      // (zoom, panX, panY)
out vec2 vLocalPx;      // in [-2 .. FW+2] x [-2 .. FH+2] top-down hero FBO pixel space
void main() {
  vec2 px = mix(uDestRect.xy, uDestRect.zw, aUnit);
  vec2 c = uDestSize * 0.5;
  vec2 sp = (px - c - uCam.yz) * uCam.x + c;
  float ndcX = (sp.x / uDestSize.x) * 2.0 - 1.0;
  float ndcY = 1.0 - (sp.y / uDestSize.y) * 2.0;
  gl_Position = vec4(ndcX, ndcY, 0.0, 1.0);
  vLocalPx = px - uDestRect.xy - vec2(2.0);
}
`;

const STAGE_HERO_FS = `#version 300 es
precision highp float;
precision highp int;

in vec2 vLocalPx;

uniform sampler2D uColorTex;
uniform sampler2D uLightTex;
uniform vec2 uFboSize;       // (124, 80)
uniform float uAlpha;
uniform float uLightScale;
uniform vec3 uGhostTint;     // (1,1,1) normal, or tint color for afterimages
uniform int uGhostMode;      // 1 = solid tinted silhouette afterimage
uniform float uPilferSlice;  // 0 = normal, >0 = horizontal slice shift

// HD-2D Stage Lighting
uniform int uLightOn;
uniform vec2 uGradY;         // (topY, botY) in local hero FBO coords
uniform vec3 uAmbientTop;
uniform vec3 uAmbientBot;
uniform vec2 uKeyCenter;     // (midX, midY) in local hero FBO coords
uniform vec2 uKeyVec;        // (kx, ky)
uniform vec4 uKeyColor;      // rgba
uniform vec4 uShadeColor;    // rgba
uniform vec4 uElTint;        // rgba
uniform ivec2 uRimOffset;    // (ox, oy)
uniform vec3 uRimColor;      // rgb 0..1
uniform float uRimAtop;
uniform float uRimAdd;
uniform vec3 uOutlineFloor;  // rgb 0..1 (0 = off)
uniform vec4 uOverlay;       // hitFlash / parry / spawn source-atop overlay

// ATB-Ready / Selected 1px outer silhouette + radiant halo
uniform int uAtbOn;
uniform vec3 uAtbCol;        // base outline color (#e8f4ff or #f5b82e)
uniform vec3 uAtbGlintCol;   // specular glint color
uniform float uAtbGlintA;    // 1.0 or 0.95
uniform float uAtbBreath;
uniform float uAtbSweep;
uniform float uAtbCoreA;
uniform float uAtbPopA;
uniform float uAtbDiagA;
uniform float uAtbCard2A;
uniform float uAtbKnightA;
uniform vec4 uAtbGradBox;    // (sx0, sy0, sx1, sy1) in local hero FBO coords

out vec4 fragColor;

vec4 fetchFbo(sampler2D tex, int x, int y) {
  int w = int(uFboSize.x);
  int h = int(uFboSize.y);
  if (x < 0 || y < 0 || x >= w || y >= h) return vec4(0.0);
  // Flip Y: top-down y=0 is at WebGL texel row h-1
  return texelFetch(tex, ivec2(x, h - 1 - y), 0);
}

vec3 softLightChannel(vec3 b, vec3 s) {
  vec3 d = mix(sqrt(max(b, vec3(0.0))), ((16.0 * b - 12.0) * b + 4.0) * b, step(b, vec3(0.25)));
  return mix(b + (2.0 * s - 1.0) * (d - b), b - (1.0 - 2.0 * s) * b * (1.0 - b), step(s, vec3(0.5)));
}

void main() {
  int ix = int(floor(vLocalPx.x));
  int iy = int(floor(vLocalPx.y));

  // Optional Pilfer phase-slice horizontal offset
  int sampleX = ix;
  if (uPilferSlice > 0.005) {
    int band = int(floor(float(iy) * 0.5));
    float dir = ((band & 1) == 0) ? 1.0 : -1.0;
    sampleX = ix - int(round(dir * uPilferSlice * 10.0));
  }

  vec4 c = fetchFbo(uColorTex, sampleX, iy);
  vec4 l = (uLightScale > 0.001) ? fetchFbo(uLightTex, sampleX, iy) : vec4(0.0);

  // If pixel is transparent in sprite, check ATB-ready outer silhouette & halo + additive light
  if (c.a < 0.01) {
    vec3 outRgb = vec3(0.0);
    float outA = 0.0;
    if (uAtbOn == 1) {
      float aL = fetchFbo(uColorTex, ix - 1, iy).a;
      float aR = fetchFbo(uColorTex, ix + 1, iy).a;
      float aU = fetchFbo(uColorTex, ix, iy - 1).a;
      float aD = fetchFbo(uColorTex, ix, iy + 1).a;
      float core1 = max(max(aL, aR), max(aU, aD));
      if (core1 > 0.5) {
        // Traveling diagonal specular glint strictly on 1px silhouette ring (matches CPU outlineBuf source-atop gradient)
        vec2 gDir = uAtbGradBox.zw - uAtbGradBox.xy;
        float gLen2 = max(1.0, dot(gDir, gDir));
        float gt = clamp(dot(vec2(float(ix), float(iy)) - uAtbGradBox.xy, gDir) / gLen2, 0.0, 1.0);
        float glintK = max(0.0, 1.0 - abs(gt - uAtbSweep) / 0.18) * uAtbGlintA;
        vec3 ringCol = mix(uAtbCol, uAtbGlintCol, glintK);
        // Pass 1 (source-over coreA) + final pass (Canvas 2D 'lighter' adds BOTH rgb and alpha!)
        float ca = (uAtbCoreA + uAtbPopA) * uAlpha;
        outRgb += ringCol * ca;
        outA += ca;
      }
      // Radiant outer halo (exact 4 diagonal + 4 cardinal-2 + 8 knight-move Canvas 2D 'lighter' passes)
      float diagSum = fetchFbo(uColorTex, ix - 1, iy - 1).a
                    + fetchFbo(uColorTex, ix + 1, iy - 1).a
                    + fetchFbo(uColorTex, ix - 1, iy + 1).a
                    + fetchFbo(uColorTex, ix + 1, iy + 1).a;
      float card2Sum = fetchFbo(uColorTex, ix - 2, iy).a
                     + fetchFbo(uColorTex, ix + 2, iy).a
                     + fetchFbo(uColorTex, ix, iy - 2).a
                     + fetchFbo(uColorTex, ix, iy + 2).a;
      float knightSum = fetchFbo(uColorTex, ix - 2, iy - 1).a + fetchFbo(uColorTex, ix + 2, iy - 1).a
                      + fetchFbo(uColorTex, ix - 2, iy + 1).a + fetchFbo(uColorTex, ix + 2, iy + 1).a
                      + fetchFbo(uColorTex, ix - 1, iy - 2).a + fetchFbo(uColorTex, ix + 1, iy - 2).a
                      + fetchFbo(uColorTex, ix - 1, iy + 2).a + fetchFbo(uColorTex, ix + 1, iy + 2).a;
      float haloA = (diagSum * uAtbDiagA + card2Sum * uAtbCard2A + knightSum * uAtbKnightA) * uAlpha;
      outRgb += uAtbCol * haloA;
      outA += haloA;
      // Keep valid Canvas-2D-equivalent premultiplied RGBA (prevents super-additive white blowout over bright stages)
      outA = clamp(outA, 0.0, 1.0);
      outRgb = min(outRgb, vec3(outA));
    }
    if (uLightScale > 0.001) {
      vec3 lRgb = l.rgb * uLightScale * uAlpha;
      float lA = max(lRgb.r, max(lRgb.g, lRgb.b));
      outRgb += lRgb;
      outA = clamp(outA + lA, 0.0, 1.0);
      outRgb = min(outRgb, vec3(outA));
    }
    if (outA <= 0.002 && max(outRgb.r, max(outRgb.g, outRgb.b)) <= 0.002) discard;
    fragColor = vec4(outRgb, clamp(outA, 0.0, 1.0));
    return;
  }

  // Unpremultiply sprite color for exact HD-2D lighting math
  vec3 rgb = c.rgb / c.a;

  if (uGhostMode == 1) {
    rgb = uGhostTint;
  } else if (uLightOn == 1) {
    // 1) Multiply ambient sky-to-ground grading
    float ty = clamp((float(iy) - uGradY.x) / max(1.0, uGradY.y - uGradY.x), 0.0, 1.0);
    rgb *= mix(uAmbientTop, uAmbientBot, ty);

    // 2) Directional soft-light key illumination
    vec2 p0 = uKeyCenter + uKeyVec;
    vec2 p1 = uKeyCenter - uKeyVec;
    vec2 kd = p1 - p0;
    float kl2 = max(1.0, dot(kd, kd));
    float kt = clamp(dot(vec2(float(ix), float(iy)) - p0, kd) / kl2, 0.0, 1.0);
    vec4 grad = (kt < 0.52)
      ? mix(uKeyColor, vec4(0.5, 0.5, 0.5, 0.0), kt / 0.52)
      : mix(vec4(0.5, 0.5, 0.5, 0.0), uShadeColor, (kt - 0.52) / 0.48);
    if (grad.a > 0.001) {
      rgb = mix(rgb, softLightChannel(rgb, grad.rgb), grad.a);
    }

    // 2.1) Elemental rim tint (source-atop)
    if (uElTint.a > 0.001) {
      rgb = mix(rgb, uElTint.rgb, uElTint.a);
    }

    // 2.2) Crisp 1-2px directional pixel rim highlight strictly on light-facing outer silhouette edge
    if (uRimAtop > 0.001 || uRimAdd > 0.001) {
      float shiftedA = fetchFbo(uColorTex, sampleX - uRimOffset.x, iy - uRimOffset.y).a;
      float rimEdge = clamp(1.0 - shiftedA, 0.0, 1.0);
      if (rimEdge > 0.01) {
        rgb = mix(rgb, uRimColor, uRimAtop * rimEdge);
        rgb = min(vec3(1.0), rgb + uRimColor * (uRimAdd * rimEdge));
      }
    }

    // 2.3) Stage-matched outline ink tint (lighten)
    rgb = max(rgb, uOutlineFloor);
  }

  // Hit-flash / parry / spawn overlay (source-atop)
  if (uOverlay.a > 0.001) {
    rgb = mix(rgb, uOverlay.rgb, uOverlay.a);
  }

  // Premultiply + add hero additive lightFbo on top
  float a = c.a * uAlpha;
  vec3 finalRgb = rgb * a + l.rgb * (uLightScale * uAlpha);
  fragColor = vec4(finalRgb, clamp(a, 0.0, 1.0));
}
`;

// ============================================================================
// ROBUST POLYGON TRIANGULATOR (ribbons + concave/convex simple polygons)
// ============================================================================

function signedArea(pts) {
  let a = 0;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    a += (pts[j][0] - pts[i][0]) * (pts[j][1] + pts[i][1]);
  }
  return a * 0.5;
}

function pointInTri(px, py, ax, ay, bx, by, cx, cy) {
  const v0x = cx - ax, v0y = cy - ay;
  const v1x = bx - ax, v1y = by - ay;
  const v2x = px - ax, v2y = py - ay;
  const dot00 = v0x * v0x + v0y * v0y;
  const dot01 = v0x * v1x + v0y * v1y;
  const dot02 = v0x * v2x + v0y * v2y;
  const dot11 = v1x * v1x + v1y * v1y;
  const dot12 = v1x * v2x + v1y * v2y;
  const denom = dot00 * dot11 - dot01 * dot01;
  if (Math.abs(denom) < 1e-8) return false;
  const inv = 1 / denom;
  const u = (dot11 * dot02 - dot01 * dot12) * inv;
  const v = (dot00 * dot12 - dot01 * dot02) * inv;
  return u >= -1e-5 && v >= -1e-5 && (u + v) <= 1.00001;
}

function triangulatePolygon(pts, out) {
  const n = pts.length;
  if (n < 3) return;
  if (n === 3) {
    out.push(pts[0][0], pts[0][1], pts[1][0], pts[1][1], pts[2][0], pts[2][1]);
    return;
  }
  // Ribbon fast-path: drawSwordSlashFX (74 pts) & drawLunarWaveFX (58 pts) pass outer.concat(inner.reverse())
  if (n >= 12 && (n & 1) === 0) {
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

  // Ear-clipping for any 4..11 vertex convex or concave polygon (e.g. halberd chevron, wrap quads, diamonds)
  const idx = [];
  for (let i = 0; i < n; i++) idx.push(i);
  const ccw = signedArea(pts) < 0;
  let guard = n * n * 2;
  while (idx.length > 3 && guard-- > 0) {
    let clipped = false;
    const m = idx.length;
    for (let i = 0; i < m; i++) {
      const prev = pts[idx[(i + m - 1) % m]];
      const curr = pts[idx[i]];
      const next = pts[idx[(i + 1) % m]];
      const cross = (curr[0] - prev[0]) * (next[1] - prev[1]) - (curr[1] - prev[1]) * (next[0] - prev[0]);
      const isConvex = ccw ? cross > 1e-6 : cross < -1e-6;
      if (!isConvex) continue;
      let hasInside = false;
      for (let j = 0; j < m; j++) {
        if (j === (i + m - 1) % m || j === i || j === (i + 1) % m) continue;
        const p = pts[idx[j]];
        if (pointInTri(p[0], p[1], prev[0], prev[1], curr[0], curr[1], next[0], next[1])) {
          hasInside = true;
          break;
        }
      }
      if (!hasInside) {
        out.push(prev[0], prev[1], curr[0], curr[1], next[0], next[1]);
        idx.splice(i, 1);
        clipped = true;
        break;
      }
    }
    if (!clipped) break;
  }
  if (idx.length === 3) {
    const a = pts[idx[0]], b = pts[idx[1]], c = pts[idx[2]];
    out.push(a[0], a[1], b[0], b[1], c[0], c[1]);
  }
}

// ============================================================================
// WEBGL2 HERO RENDERER FACTORY
// ============================================================================

export function createGpuHeroRenderer(canvas = null, opts = {}) {
  const splitMode = Boolean(opts.splitOutput);
  const targetCanvas = canvas || document.createElement('canvas');
  if (!canvas) {
    targetCanvas.width = splitMode ? FW * 2 : FW;
    targetCanvas.height = FH;
  }
  const gl = targetCanvas.getContext('webgl2', {
    alpha: true,
    antialias: false,
    depth: false,
    stencil: false,
    premultipliedAlpha: true,
    preserveDrawingBuffer: Boolean(opts.preserveDrawingBuffer),
    powerPreference: 'high-performance',
  });
  if (!gl) {
    throw new Error('WebGL2 unavailable for GpuHeroRenderer');
  }

  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.CULL_FACE);
  gl.disable(gl.DITHER);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);

  const partProg = makeProgram(gl, QUAD_VS, PART_FS);
  const armProg = makeProgram(gl, QUAD_VS, ARM_FS);
  const glowProg = makeProgram(gl, QUAD_VS, GLOW_FS);
  const pointProg = makeProgram(gl, POINT_VS, POINT_FS);
  const polyProg = makeProgram(gl, POLY_VS, POLY_FS);
  const presentProg = makeProgram(gl, PRESENT_VS, PRESENT_FS);
  const stageHeroProg = makeProgram(gl, STAGE_HERO_VS, STAGE_HERO_FS);

  // Unit quad VAO [0..1]x[0..1]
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

  // Dynamic point batch VAO (x, y, r, g, b, a)
  const pointVao = gl.createVertexArray();
  const pointVbo = gl.createBuffer();
  gl.bindVertexArray(pointVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, pointVbo);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 24, 0);
  gl.enableVertexAttribArray(1);
  gl.vertexAttribPointer(1, 4, gl.FLOAT, false, 24, 8);

  // Dynamic polygon VAO (x, y)
  const polyVao = gl.createVertexArray();
  const polyVbo = gl.createBuffer();
  gl.bindVertexArray(polyVao);
  gl.bindBuffer(gl.ARRAY_BUFFER, polyVbo);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.bindVertexArray(null);

  // Color + Light 124x80 FBOs (RGBA8, NEAREST)
  function createFbo(w, h) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    const fbo = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    return { fbo, tex, w, h };
  }

  const colorFbo = createFbo(FW, FH);
  const lightFbo = createFbo(FW, FH);

  // Persistent GPU texture cache keyed by epx object (uploaded ONCE, never per-frame)
  const texCache = new WeakMap();
  const trackedTextures = [];

  function uploadUint32Tex(u32, w, h) {
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    const bytes = new Uint8Array(u32.buffer, u32.byteOffset, u32.byteLength);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
    trackedTextures.push(tex);
    return tex;
  }

  function getEpxTextures(epx) {
    let entry = texCache.get(epx);
    if (entry) return entry;
    entry = {
      rawTex: uploadUint32Tex(epx.raw, epx.w, epx.h),
      epx4Tex: uploadUint32Tex(epx.epx4, epx.w4, epx.h4),
      w: epx.w,
      h: epx.h,
      w4: epx.w4,
      h4: epx.h4,
    };
    texCache.set(epx, entry);
    return entry;
  }

  // Reusable scratch arrays (zero per-frame GC churn)
  const colorPointScratch = [];
  const lightPointScratch = [];
  const polyScratch = [];
  let colorPointBuf = new Float32Array(6 * 256);
  let lightPointBuf = new Float32Array(6 * 256);
  let polyBuf = new Float32Array(2 * 512);

  function flushColorPoints() {
    const n = colorPointScratch.length;
    if (n === 0) return;
    if (colorPointBuf.length < n) colorPointBuf = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) colorPointBuf[i] = colorPointScratch[i];
    colorPointScratch.length = 0;

    gl.bindFramebuffer(gl.FRAMEBUFFER, colorFbo.fbo);
    gl.viewport(0, 0, FW, FH);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(pointProg.prog);
    gl.uniform2f(pointProg.u.uCanvasSize, FW, FH);
    gl.bindVertexArray(pointVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, pointVbo);
    gl.bufferData(gl.ARRAY_BUFFER, colorPointBuf.subarray(0, n), gl.STREAM_DRAW);
    gl.drawArrays(gl.POINTS, 0, n / 6);
  }

  function flushLightPoints() {
    const n = lightPointScratch.length;
    if (n === 0) return;
    if (lightPointBuf.length < n) lightPointBuf = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) lightPointBuf[i] = lightPointScratch[i];
    lightPointScratch.length = 0;

    gl.bindFramebuffer(gl.FRAMEBUFFER, lightFbo.fbo);
    gl.viewport(0, 0, FW, FH);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(pointProg.prog);
    gl.uniform2f(pointProg.u.uCanvasSize, FW, FH);
    gl.bindVertexArray(pointVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, pointVbo);
    gl.bufferData(gl.ARRAY_BUFFER, lightPointBuf.subarray(0, n), gl.STREAM_DRAW);
    gl.drawArrays(gl.POINTS, 0, n / 6);
  }

  function flushAllPoints() {
    flushColorPoints();
    flushLightPoints();
  }

  function drawPartOp(op) {
    const { epx, pivotX, pivotY, destX, destY, rotDeg = 0, opts = {}, hasLight } = op;
    const {
      wave = null,
      flash = 0,
      glint = null,
      emissiveFire = false,
      emissiveFrost = false,
      emissiveOrb = null,
      extraPad = 4,
      maxClipY = FOOT_Y + 2,
      scaleX = 1,
      scaleY = 1,
    } = opts;

    const texEntry = getEpxTextures(epx);
    const hasScale = Math.abs(scaleX - 1) > 0.005 || Math.abs(scaleY - 1) > 0.005;
    const useRaw = !wave && !hasScale && Math.abs(rotDeg) < 0.85 && Boolean(epx.raw);

    let x0, y0, x1, y1;
    let ox = 0, oy = 0;
    let cosA = 1, sinA = 0, invSX = 1, invSY = 1;

    if (useRaw) {
      ox = Math.round(destX - pivotX);
      oy = Math.round(destY - pivotY);
      x0 = Math.max(0, epx.x0 + ox);
      x1 = Math.min(FW - 1, epx.x1 + ox);
      y0 = Math.max(0, epx.y0 + oy);
      y1 = Math.min(Math.min(maxClipY, FH - 1), epx.y1 + oy);
      if (x0 > x1 || y0 > y1) return;
    } else {
      const rad = rotDeg * Math.PI / 180;
      cosA = Math.cos(rad);
      sinA = Math.sin(rad);
      invSX = Math.abs(scaleX) > 0.05 ? (1 / scaleX) : 1;
      invSY = Math.abs(scaleY) > 0.05 ? (1 / scaleY) : 1;
      const bx0 = epx.x0 - extraPad, bx1 = epx.x1 + extraPad;
      const by0 = epx.y0 - extraPad, by1 = epx.y1 + extraPad;
      let sx0 = FW, sx1 = -1, sy0 = FH, sy1 = -1;
      const corners = [[bx0, by0], [bx1, by0], [bx0, by1], [bx1, by1]];
      for (let i = 0; i < 4; i++) {
        const lx = (corners[i][0] - pivotX) * scaleX;
        const ly = (corners[i][1] - pivotY) * scaleY;
        const dx = lx * cosA - ly * sinA + destX;
        const dy = lx * sinA + ly * cosA + destY;
        if (dx < sx0) sx0 = dx;
        if (dx > sx1) sx1 = dx;
        if (dy < sy0) sy0 = dy;
        if (dy > sy1) sy1 = dy;
      }
      x0 = Math.max(0, Math.floor(sx0));
      x1 = Math.min(FW - 1, Math.ceil(sx1));
      y0 = Math.max(0, Math.floor(sy0));
      y1 = Math.min(maxClipY, Math.min(FH - 1, Math.ceil(sy1)));
      if (x0 > x1 || y0 > y1) return;
    }

    const orbCode = emissiveOrb === 'sapphire' ? 1 : emissiveOrb === 'lunar' ? 2 : emissiveOrb === 'astral' ? 3 : 0;
    const needsLightPass = hasLight && (emissiveFire || emissiveFrost || orbCode > 0 || Boolean(glint));

    gl.useProgram(partProg.prog);
    const u = partProg.u;
    gl.uniform2f(u.uCanvasSize, FW, FH);
    gl.uniform4f(u.uRect, x0, y0, x1 + 1, y1 + 1);
    gl.uniform1i(u.uUseRaw, useRaw ? 1 : 0);
    gl.uniform1f(u.uMaxClipY, maxClipY);
    gl.uniform2i(u.uRawOffset, ox, oy);
    gl.uniform4i(u.uBbox, epx.x0, epx.y0, epx.x1, epx.y1);
    gl.uniform2i(u.uTexSize4, texEntry.w4, texEntry.h4);
    gl.uniform2f(u.uPivot, pivotX, pivotY);
    gl.uniform2f(u.uDest, destX, destY);
    gl.uniform1f(u.uCosA, cosA);
    gl.uniform1f(u.uSinA, sinA);
    gl.uniform2f(u.uInvScale, invSX, invSY);

    if (wave && !useRaw) {
      gl.uniform1f(u.uWaveEnabled, 1.0);
      gl.uniform2f(u.uWaveAnchor, wave.ax, wave.ay);
      gl.uniform2f(u.uWaveScale, wave.sx, wave.sy);
      gl.uniform2f(u.uWaveRange, wave.minD, wave.maxD);
      gl.uniform2f(u.uWaveFreq, wave.freqX, wave.freqY);
      gl.uniform1f(u.uWavePhase, wave.phase);
      gl.uniform1f(u.uWaveAmp, wave.amp);
      gl.uniform2f(u.uWaveGust, wave.gustX, wave.gustY);
    } else {
      gl.uniform1f(u.uWaveEnabled, 0.0);
    }

    gl.uniform1i(u.uEmissiveFire, emissiveFire ? 1 : 0);
    gl.uniform1i(u.uEmissiveFrost, emissiveFrost ? 1 : 0);
    gl.uniform1i(u.uEmissiveOrb, orbCode);

    if (glint) {
      gl.uniform1i(u.uGlintEnabled, 1);
      gl.uniform2f(u.uGlintPivot, glint.pivotX, glint.pivotY);
      gl.uniform2f(u.uGlintAxis, glint.ax ?? 1, glint.ay ?? 0);
      gl.uniform1f(u.uGlintLen, glint.len);
      gl.uniform1f(u.uGlintU, glint.u);
      gl.uniform1f(u.uGlintWidth, glint.width);
      gl.uniform1f(u.uGlintBoost, glint.boost);
      gl.uniform3f(u.uGlintRGB, glint.rgb[0], glint.rgb[1], glint.rgb[2]);
    } else {
      gl.uniform1i(u.uGlintEnabled, 0);
    }
    gl.uniform1f(u.uFlash, flash || 0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, texEntry.rawTex);
    gl.uniform1i(u.uRawTex, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texEntry.epx4Tex);
    gl.uniform1i(u.uEpx4Tex, 1);

    gl.bindVertexArray(quadVao);

    // Color pass
    gl.bindFramebuffer(gl.FRAMEBUFFER, colorFbo.fbo);
    gl.viewport(0, 0, FW, FH);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1i(u.uPass, 0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // Optional additive emissive/glint pass
    if (needsLightPass) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, lightFbo.fbo);
      gl.viewport(0, 0, FW, FH);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform1i(u.uPass, 1);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
  }

  function drawArmOp(op) {
    // Compute tight bounding box across all arm quads + elbow + hand + 2px outline pad
    let minX = Math.min(op.ex, op.hx) - 3;
    let maxX = Math.max(op.ex, op.hx) + 3;
    let minY = Math.min(op.ey, op.hy) - 3;
    let maxY = Math.max(op.ey, op.hy) + 3;
    const quads = op.quadB1 ? [op.quadA, op.quadB1, op.quadB2, op.quadC] : [op.quadA, op.quadB2, op.quadC];
    for (let q = 0; q < quads.length; q++) {
      const pts = quads[q];
      for (let i = 0; i < 4; i++) {
        const px = pts[i][0], py = pts[i][1];
        if (px - 2 < minX) minX = px - 2;
        if (px + 2 > maxX) maxX = px + 2;
        if (py - 2 < minY) minY = py - 2;
        if (py + 2 > maxY) maxY = py + 2;
      }
    }
    const x0 = Math.max(1, Math.floor(minX));
    const x1 = Math.min(FW - 2, Math.ceil(maxX));
    const y0 = Math.max(1, Math.floor(minY));
    const y1 = Math.min(FOOT_Y, Math.ceil(maxY));
    if (x0 > x1 || y0 > y1) return;

    gl.bindFramebuffer(gl.FRAMEBUFFER, colorFbo.fbo);
    gl.viewport(0, 0, FW, FH);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(armProg.prog);
    const u = armProg.u;
    gl.uniform2f(u.uCanvasSize, FW, FH);
    gl.uniform4f(u.uRect, x0, y0, x1 + 1, y1 + 1);
    gl.uniform1i(u.uFootY, FOOT_Y);

    const setQuad = (loc0, loc1, q) => {
      gl.uniform4f(loc0, q[0][0], q[0][1], q[1][0], q[1][1]);
      gl.uniform4f(loc1, q[2][0], q[2][1], q[3][0], q[3][1]);
    };
    setQuad(u.uQA0, u.uQA1, op.quadA);
    gl.uniform1i(u.uHasB1, op.quadB1 ? 1 : 0);
    if (op.quadB1) setQuad(u.uQB10, u.uQB11, op.quadB1);
    setQuad(u.uQB20, u.uQB21, op.quadB2);
    setQuad(u.uQC0, u.uQC1, op.quadC);

    gl.uniform2i(u.uElbow, op.ex, op.ey);
    gl.uniform1i(u.uElbowInB, op.elbowInB ? 1 : 0);
    gl.uniform2i(u.uHand, op.hx, op.hy);
    gl.uniform2i(u.uWristHi1, op.wristHi1[0], op.wristHi1[1]);
    gl.uniform2i(u.uWristHi2, op.wristHi2[0], op.wristHi2[1]);

    gl.uniform1i(u.uIsNear, op.isNear ? 1 : 0);
    gl.uniform1i(u.uIsBareUpperGlove, op.isBareUpperGlove ? 1 : 0);
    gl.uniform1i(u.uUseGloveForearm, op.useGloveForearm ? 1 : 0);
    gl.uniform1i(u.uArmVert, op.armVert ? 1 : 0);
    gl.uniform1i(u.uUpVert, op.upVert ? 1 : 0);
    gl.uniform1i(u.uCoveredHand, op.coveredHand ? 1 : 0);
    gl.uniform1i(u.uHasWristSkin, op.hasWristSkin ? 1 : 0);
    gl.uniform1f(u.uFlash, op.flash || 0);

    const setCol = (loc, packed) => {
      const c = unpackRGB01(packed);
      gl.uniform3f(loc, c[0], c[1], c[2]);
    };
    setCol(u.uCD, op.cD); setCol(u.uCM, op.cM); setCol(u.uCL, op.cL);
    setCol(u.uBrD, op.brD); setCol(u.uBrMid, op.brMid); setCol(u.uBrRim, op.brRim);
    setCol(u.uBrL, op.brL); setCol(u.uBrTrim, op.brTrim); setCol(u.uBrFL2, op.brFL2);
    setCol(u.uSkD, op.skD); setCol(u.uSkM, op.skM); setCol(u.uSkL, op.skL);

    gl.bindVertexArray(quadVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  function drawGlowOp(op) {
    const x0 = Math.max(0, Math.floor(op.cx - op.rad));
    const x1 = Math.min(FW - 1, Math.ceil(op.cx + op.rad));
    const y0 = Math.max(0, Math.floor(op.cy - op.rad));
    const y1 = Math.min(FH - 1, Math.ceil(op.cy + op.rad));
    if (x0 > x1 || y0 > y1) return;

    gl.bindFramebuffer(gl.FRAMEBUFFER, lightFbo.fbo);
    gl.viewport(0, 0, FW, FH);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(glowProg.prog);
    const u = glowProg.u;
    gl.uniform2f(u.uCanvasSize, FW, FH);
    gl.uniform4f(u.uRect, x0, y0, x1 + 1, y1 + 1);
    gl.uniform2f(u.uCenter, op.cx, op.cy);
    gl.uniform1f(u.uInvRad, 1 / op.rad);
    gl.uniform3f(u.uRgb, op.r, op.g, op.b);
    gl.uniform1f(u.uK, op.k);
    gl.bindVertexArray(quadVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
  }

  function drawPolyOp(op) {
    polyScratch.length = 0;
    triangulatePolygon(op.pts, polyScratch);
    const n = polyScratch.length;
    if (n < 6) return;
    if (polyBuf.length < n) polyBuf = new Float32Array(n * 2);
    for (let i = 0; i < n; i++) polyBuf[i] = polyScratch[i];

    gl.useProgram(polyProg.prog);
    gl.uniform2f(polyProg.u.uCanvasSize, FW, FH);
    gl.uniform1f(polyProg.u.uMaxClipY, op.maxClipY);
    gl.bindVertexArray(polyVao);
    gl.bindBuffer(gl.ARRAY_BUFFER, polyVbo);
    gl.bufferData(gl.ARRAY_BUFFER, polyBuf.subarray(0, n), gl.STREAM_DRAW);

    if (op.col && op.alpha > 0.004) {
      const [r, g, b] = unpackRGB01(op.col);
      const a = op.alpha;
      gl.bindFramebuffer(gl.FRAMEBUFFER, colorFbo.fbo);
      gl.viewport(0, 0, FW, FH);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.uniform4f(polyProg.u.uColor, r * a, g * a, b * a, a);
      gl.drawArrays(gl.TRIANGLES, 0, n / 2);
    }

    if (op.hasLight && op.glowRGB && op.glowK > 0.01) {
      const lr = Math.min(255, Math.floor(op.glowRGB[0] * op.glowK)) / 255;
      const lg = Math.min(255, Math.floor(op.glowRGB[1] * op.glowK)) / 255;
      const lb = Math.min(255, Math.floor(op.glowRGB[2] * op.glowK)) / 255;
      gl.bindFramebuffer(gl.FRAMEBUFFER, lightFbo.fbo);
      gl.viewport(0, 0, FW, FH);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
      gl.uniform4f(polyProg.u.uColor, lr, lg, lb, Math.max(lr, Math.max(lg, lb)));
      gl.drawArrays(gl.TRIANGLES, 0, n / 2);
    }
  }

  function renderDrawList(ops) {
    // Clear 124x80 color & light FBOs
    gl.bindFramebuffer(gl.FRAMEBUFFER, colorFbo.fbo);
    gl.viewport(0, 0, FW, FH);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    gl.bindFramebuffer(gl.FRAMEBUFFER, lightFbo.fbo);
    gl.viewport(0, 0, FW, FH);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);

    colorPointScratch.length = 0;
    lightPointScratch.length = 0;

    for (let i = 0; i < ops.length; i++) {
      const op = ops[i];
      if (op.type === 'px') {
        const [r, g, b] = unpackRGB01(op.col);
        const a = op.a;
        colorPointScratch.push(op.x, op.y, r * a, g * a, b * a, a);
        continue;
      }
      if (op.type === 'lightPx') {
        const lr = Math.min(255, Math.floor(op.r * op.k)) / 255;
        const lg = Math.min(255, Math.floor(op.g * op.k)) / 255;
        const lb = Math.min(255, Math.floor(op.b * op.k)) / 255;
        lightPointScratch.push(op.x, op.y, lr, lg, lb, Math.max(lr, Math.max(lg, lb)));
        continue;
      }
      // Preserve exact painter's-order before non-point draws
      if (colorPointScratch.length > 0) flushColorPoints();
      if (lightPointScratch.length > 0) flushLightPoints();

      if (op.type === 'part') drawPartOp(op);
      else if (op.type === 'arm') drawArmOp(op);
      else if (op.type === 'glow') drawGlowOp(op);
      else if (op.type === 'poly') drawPolyOp(op);
    }

    flushAllPoints();
    gl.bindVertexArray(null);
  }

  function presentToCanvas({
    clear = true,
    destX = 0,
    destY = 0,
    destW = targetCanvas.width,
    destH = targetCanvas.height,
    lightScale = 1.0,
    tint = [1, 1, 1],
    alpha = 1.0,
  } = {}) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, targetCanvas.width, targetCanvas.height);
    if (clear) {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    }
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(presentProg.prog);
    const u = presentProg.u;
    gl.uniform4f(u.uDestRect, destX, destY, destX + destW, destY + destH);
    gl.uniform2f(u.uDestSize, targetCanvas.width, targetCanvas.height);
    gl.uniform1f(u.uLightScale, lightScale);
    gl.uniform3f(u.uTint, tint[0], tint[1], tint[2]);
    gl.uniform1f(u.uAlpha, alpha);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, colorFbo.tex);
    gl.uniform1i(u.uColorTex, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, lightFbo.tex);
    gl.uniform1i(u.uLightTex, 1);

    gl.bindVertexArray(quadVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);
  }

  // Diagnostic readback ONLY for automated CPU vs GPU pixel-exact comparison (never used during gameplay)
  function readFboPixelsTopDown(which = 'color') {
    const target = which === 'light' ? lightFbo : colorFbo;
    const raw = new Uint8Array(FW * FH * 4);
    gl.bindFramebuffer(gl.FRAMEBUFFER, target.fbo);
    gl.readPixels(0, 0, FW, FH, gl.RGBA, gl.UNSIGNED_BYTE, raw);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    // Flip Y from WebGL bottom-up to CPU top-down & unpremultiply colorFbo for exact straight-RGBA comparison
    const out = new Uint8Array(FW * FH * 4);
    const unpremul = which !== 'light';
    for (let y = 0; y < FH; y++) {
      const srcRow = (FH - 1 - y) * FW * 4;
      const dstRow = y * FW * 4;
      for (let x = 0; x < FW * 4; x += 4) {
        const a = raw[srcRow + x + 3];
        if (unpremul && a > 0 && a < 255) {
          const inv = 255 / a;
          out[dstRow + x] = Math.min(255, Math.round(raw[srcRow + x] * inv));
          out[dstRow + x + 1] = Math.min(255, Math.round(raw[srcRow + x + 1] * inv));
          out[dstRow + x + 2] = Math.min(255, Math.round(raw[srcRow + x + 2] * inv));
          out[dstRow + x + 3] = a;
        } else if (!unpremul) {
          const r = raw[srcRow + x];
          const g = raw[srcRow + x + 1];
          const b = raw[srcRow + x + 2];
          out[dstRow + x] = r;
          out[dstRow + x + 1] = g;
          out[dstRow + x + 2] = b;
          out[dstRow + x + 3] = Math.max(r, g, b);
        } else {
          out[dstRow + x] = raw[srcRow + x];
          out[dstRow + x + 1] = raw[srcRow + x + 1];
          out[dstRow + x + 2] = raw[srcRow + x + 2];
          out[dstRow + x + 3] = a;
        }
      }
    }
    return out;
  }

  function presentSplitToCanvas(hasLight = true) {
    if (targetCanvas.width !== FW * 2 || targetCanvas.height !== FH) {
      targetCanvas.width = FW * 2;
      targetCanvas.height = FH;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, FW * 2, FH);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(presentProg.prog);
    const u = presentProg.u;
    gl.uniform2f(u.uDestSize, FW * 2, FH);
    gl.uniform1f(u.uAlpha, 1.0);

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, colorFbo.tex);
    gl.uniform1i(u.uColorTex, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, lightFbo.tex);
    gl.uniform1i(u.uLightTex, 1);

    gl.bindVertexArray(quadVao);
    // Left half [0..FW]: pure colorFbo
    gl.uniform4f(u.uDestRect, 0, 0, FW, FH);
    gl.uniform3f(u.uTint, 1, 1, 1);
    gl.uniform1f(u.uLightScale, 0.0);
    gl.drawArrays(gl.TRIANGLES, 0, 6);

    // Right half [FW..FW*2]: pure lightFbo (for additive 'lighter' composite)
    if (hasLight) {
      gl.uniform4f(u.uDestRect, FW, 0, FW * 2, FH);
      gl.uniform3f(u.uTint, 0, 0, 0);
      gl.uniform1f(u.uLightScale, 1.0);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    }
    gl.bindVertexArray(null);
  }

  function renderHeroSplit(params) {
    const res = collectHeroDrawOps(params);
    renderDrawList(res.ops);
    presentSplitToCanvas(params.fxOn !== false);
    return {
      canvas: targetCanvas,
      colorSx: 0,
      lightSx: FW,
      width: FW,
      height: FH,
      pivotX: res.pivotX,
      footY: res.footY,
      bloom: res.bloom,
      opCount: res.ops.length,
    };
  }

  function renderHero(params, presentOpts = null) {
    const res = collectHeroDrawOps(params);
    renderDrawList(res.ops);
    if (presentOpts !== false) {
      presentToCanvas(presentOpts || {});
    }
    return {
      canvas: targetCanvas,
      colorTex: colorFbo.tex,
      lightTex: lightFbo.tex,
      width: FW,
      height: FH,
      pivotX: res.pivotX,
      footY: res.footY,
      bloom: res.bloom,
      opCount: res.ops.length,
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

  function renderHeroToStage(params, stageOpts = {}) {
    const res = collectHeroDrawOps(params);
    renderDrawList(res.ops);

    const {
      x = 0,
      y = 0,
      alpha = 1.0,
      lightScale = 1.0,
      cam = null,
      ghostMode = false,
      ghostTint = [1, 1, 1],
      pilferSlice = 0,
      lighting = null,
      overlay = null,
      atb = null,
    } = stageOpts;

    const dx = Math.round(x - res.pivotX);
    const dy = Math.round(y - res.footY);
    const cw = targetCanvas.width;
    const ch = targetCanvas.height;

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, cw, ch);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(stageHeroProg.prog);
    const u = stageHeroProg.u;

    // Pad rect by 2px on each side so 2px ATB radiant halo never clips at quad border
    gl.uniform4f(u.uDestRect, dx - 2, dy - 2, dx + FW + 2, dy + FH + 2);
    gl.uniform2f(u.uDestSize, cw, ch);
    gl.uniform3f(u.uCam, cam?.zoom ?? 1, cam?.panX ?? 0, cam?.panY ?? 0);
    gl.uniform2f(u.uFboSize, FW, FH);
    gl.uniform1f(u.uAlpha, alpha);
    gl.uniform1f(u.uLightScale, lightScale);
    gl.uniform1i(u.uGhostMode, ghostMode ? 1 : 0);
    gl.uniform3f(u.uGhostTint, ghostTint[0], ghostTint[1], ghostTint[2]);
    gl.uniform1f(u.uPilferSlice, pilferSlice);

    if (lighting) {
      gl.uniform1i(u.uLightOn, 1);
      gl.uniform2f(u.uGradY, lighting.topY, lighting.botY);
      gl.uniform3f(u.uAmbientTop, lighting.ambientTop[0], lighting.ambientTop[1], lighting.ambientTop[2]);
      gl.uniform3f(u.uAmbientBot, lighting.ambientBot[0], lighting.ambientBot[1], lighting.ambientBot[2]);
      gl.uniform2f(u.uKeyCenter, lighting.keyCenter[0], lighting.keyCenter[1]);
      gl.uniform2f(u.uKeyVec, lighting.keyVec[0], lighting.keyVec[1]);
      gl.uniform4f(u.uKeyColor, lighting.keyColor[0], lighting.keyColor[1], lighting.keyColor[2], lighting.keyColor[3]);
      gl.uniform4f(u.uShadeColor, lighting.shadeColor[0], lighting.shadeColor[1], lighting.shadeColor[2], lighting.shadeColor[3]);
      gl.uniform4f(u.uElTint, lighting.elTint[0], lighting.elTint[1], lighting.elTint[2], lighting.elTint[3]);
      gl.uniform2i(u.uRimOffset, lighting.rimOffset[0], lighting.rimOffset[1]);
      gl.uniform3f(u.uRimColor, lighting.rimColor[0], lighting.rimColor[1], lighting.rimColor[2]);
      gl.uniform1f(u.uRimAtop, lighting.rimAtop);
      gl.uniform1f(u.uRimAdd, lighting.rimAdd);
      gl.uniform3f(u.uOutlineFloor, lighting.outlineFloor[0], lighting.outlineFloor[1], lighting.outlineFloor[2]);
    } else {
      gl.uniform1i(u.uLightOn, 0);
    }

    if (overlay && overlay[3] > 0.001) {
      gl.uniform4f(u.uOverlay, overlay[0], overlay[1], overlay[2], overlay[3]);
    } else {
      gl.uniform4f(u.uOverlay, 0, 0, 0, 0);
    }

    if (atb) {
      gl.uniform1i(u.uAtbOn, 1);
      gl.uniform3f(u.uAtbCol, atb.col[0], atb.col[1], atb.col[2]);
      gl.uniform3f(u.uAtbGlintCol, atb.glintCol[0], atb.glintCol[1], atb.glintCol[2]);
      gl.uniform1f(u.uAtbGlintA, atb.glintA);
      gl.uniform1f(u.uAtbBreath, atb.breath);
      gl.uniform1f(u.uAtbSweep, atb.sweep);
      gl.uniform1f(u.uAtbCoreA, atb.coreA);
      gl.uniform1f(u.uAtbPopA, atb.popA);
      gl.uniform1f(u.uAtbDiagA, atb.diagA);
      gl.uniform1f(u.uAtbCard2A, atb.card2A);
      gl.uniform1f(u.uAtbKnightA, atb.knightA);
      gl.uniform4f(u.uAtbGradBox, atb.gradBox[0], atb.gradBox[1], atb.gradBox[2], atb.gradBox[3]);
    } else {
      gl.uniform1i(u.uAtbOn, 0);
    }

    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, colorFbo.tex);
    gl.uniform1i(u.uColorTex, 0);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, lightFbo.tex);
    gl.uniform1i(u.uLightTex, 1);

    gl.bindVertexArray(quadVao);
    gl.drawArrays(gl.TRIANGLES, 0, 6);
    gl.bindVertexArray(null);

    return {
      width: FW,
      height: FH,
      pivotX: res.pivotX,
      footY: res.footY,
      bloom: res.bloom,
      opCount: res.ops.length,
    };
  }

  function destroy() {
    for (const tex of trackedTextures) gl.deleteTexture(tex);
    trackedTextures.length = 0;
    gl.deleteTexture(colorFbo.tex);
    gl.deleteFramebuffer(colorFbo.fbo);
    gl.deleteTexture(lightFbo.tex);
    gl.deleteFramebuffer(lightFbo.fbo);
    gl.deleteBuffer(quadVbo);
    gl.deleteVertexArray(quadVao);
    gl.deleteBuffer(pointVbo);
    gl.deleteVertexArray(pointVao);
    gl.deleteBuffer(polyVbo);
    gl.deleteVertexArray(polyVao);
    gl.deleteProgram(partProg.prog);
    gl.deleteProgram(armProg.prog);
    gl.deleteProgram(glowProg.prog);
    gl.deleteProgram(pointProg.prog);
    gl.deleteProgram(polyProg.prog);
    gl.deleteProgram(presentProg.prog);
    gl.deleteProgram(stageHeroProg.prog);
  }

  return {
    gl,
    canvas: targetCanvas,
    width: FW,
    height: FH,
    beginStageFrame,
    renderHeroToStage,
    renderHero,
    renderHeroSplit,
    renderDrawList,
    presentToCanvas,
    presentSplitToCanvas,
    readFboPixelsTopDown,
    destroy,
  };
}
