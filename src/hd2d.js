import { createGpuStageFx } from './gpu-stage-fx.js';

const STAGE_KEYS = {
  forest: 'woodlands',
  bridge: 'citadel_bridge',
  sanctum: 'citadel_sanctum',
  mire: 'mire',
  caverns: 'caverns',
  passage: 'passage',
  ruins: 'ruins',
  sentinel_ruins: 'sentinel_ruins',
};

const VS_3D_SRC = `
attribute vec3 a_pos3;
attribute vec2 a_uv3;
uniform mat4 u_mvp;
varying vec2 v_uv;
varying vec3 v_worldPos;
void main() {
  v_uv = a_uv3;
  v_worldPos = a_pos3;
  gl_Position = u_mvp * vec4(a_pos3, 1.0);
}
`;

const FS_3D_SRC = `
precision highp float;
varying vec2 v_uv;
varying vec3 v_worldPos;
uniform sampler2D u_map;
uniform sampler2D u_normMap;
uniform float u_hasNorm;
uniform float u_time;
uniform float u_fx;
uniform float u_mode;
uniform float u_dim;
uniform float u_theme;
uniform vec2 u_texSize;
uniform vec2 u_viewport;
uniform vec2 u_camPan;
uniform vec3 u_camPos;
uniform vec3 u_lanL;
uniform vec3 u_lanR;
uniform vec3 u_crysL;
uniform vec3 u_crysR;
uniform vec4 u_fl0; uniform vec4 u_fc0;
uniform vec4 u_fl1; uniform vec4 u_fc1;
uniform vec4 u_fl2; uniform vec4 u_fc2;
uniform vec4 u_fl3; uniform vec4 u_fc3;
uniform vec4 u_fl4; uniform vec4 u_fc4;
uniform vec4 u_fl5; uniform vec4 u_fc5;

// Sharp-bilinear pixel-art AA: keeps every texel razor-sharp while anti-aliasing ONLY the 1-screen-pixel boundary
vec4 samplePixelSharp(sampler2D tex, vec2 uv, vec2 texSize) {
  vec2 texel = uv * texSize;
#ifdef GL_OES_standard_derivatives
  vec2 fw = max(fwidth(texel), vec2(0.001));
#else
  vec2 fw = vec2(0.5);
#endif
  vec2 i = floor(texel - 0.5);
  vec2 f = fract(texel - 0.5);
  vec2 smoothF = clamp((f - 0.5) / min(fw, vec2(1.0)) + 0.5, 0.0, 1.0);
  return texture2D(tex, (i + 0.5 + smoothF) / texSize);
}

// Hybrid sharp-bilinear + 4-tap rotated-grid anisotropic supersampling for tilted 3D floors (eliminates scanline shimmer!)
vec4 sampleFloorAA(sampler2D tex, vec2 uv, vec2 texSize) {
#ifdef GL_OES_standard_derivatives
  vec2 du = dFdx(uv);
  vec2 dv = dFdy(uv);
  vec2 fw = abs(du * texSize) + abs(dv * texSize);
  float minRate = max(fw.x, fw.y);
  vec4 sharp = samplePixelSharp(tex, uv, texSize);
  if (minRate <= 1.05) return sharp;
  vec4 ss = 0.25 * (
    texture2D(tex, uv + (-0.375 * du - 0.125 * dv)) +
    texture2D(tex, uv + ( 0.125 * du - 0.375 * dv)) +
    texture2D(tex, uv + ( 0.375 * du + 0.125 * dv)) +
    texture2D(tex, uv + (-0.125 * du + 0.375 * dv))
  );
  return mix(sharp, ss, smoothstep(1.05, 1.65, minRate));
#else
  return texture2D(tex, uv);
#endif
}

// 4-tap rotated-grid normal/gloss filter so Sobel floor bevels never strobe in lines during camera movement
vec4 sampleNormAA(sampler2D tex, vec2 uv) {
#ifdef GL_OES_standard_derivatives
  vec2 du = dFdx(uv);
  vec2 dv = dFdy(uv);
  return 0.25 * (
    texture2D(tex, uv + (-0.375 * du - 0.125 * dv)) +
    texture2D(tex, uv + ( 0.125 * du - 0.375 * dv)) +
    texture2D(tex, uv + ( 0.375 * du + 0.125 * dv)) +
    texture2D(tex, uv + (-0.125 * du + 0.375 * dv))
  );
#else
  return texture2D(tex, uv);
#endif
}

vec3 dynLightAt(vec2 suv, vec4 fl, vec4 fc) {
  if (fl.z <= 0.001 || fc.w <= 0.001) return vec3(0.0);
  vec2 d = (suv - fl.xy) * vec2(1.0, 270.0 / 480.0);
  float dist = length(d) / max(0.02, fl.z / 480.0);
  float atten = exp(-dist * dist * 1.45);
  return fc.rgb * fc.w * atten;
}

float contactShadowBlob(vec2 p, vec2 c, vec2 r, float strength) {
  vec2 d = (p - c) / max(vec2(0.05), r);
  return exp(-dot(d, d) * 1.45) * strength;
}

vec3 octoTonemap(vec3 c) {
  // Soft cinematic Octopath highlight shoulder — keeps dark shadows rich & incandescent cores creamy
  vec3 mapped = (c * (1.85 * c + 0.24)) / (c * (1.65 * c + 0.62) + 0.10);
  return clamp(mix(c, mapped, smoothstep(0.42, 1.35, max(c.r, max(c.g, c.b)))), 0.0, 1.0);
}

void main() {
  bool isCutout = (u_mode >= 0.5 && (u_mode <= 4.5 || u_mode >= 5.5));
  bool isFloor = (u_mode > 4.5 && u_mode < 5.5);
  vec4 smp = isFloor ? sampleFloorAA(u_map, v_uv, u_texSize) : samplePixelSharp(u_map, v_uv, u_texSize);
  if (isCutout && smp.a < 0.02) discard;
  vec3 albedo = isCutout ? clamp(smp.rgb / max(smp.a, 0.001), 0.0, 1.0) : smp.rgb;
  vec3 col = albedo;

  // Screen UV in Chronicle Keeper's top-down coordinates synced with battle camera pan
  vec2 screenUV = vec2(gl_FragCoord.x / u_viewport.x, 1.0 - gl_FragCoord.y / u_viewport.y);
  vec2 suv = screenUV + u_camPan;
  vec3 spellLight = dynLightAt(suv, u_fl0, u_fc0)
                  + dynLightAt(suv, u_fl1, u_fc1)
                  + dynLightAt(suv, u_fl2, u_fc2)
                  + dynLightAt(suv, u_fl3, u_fc3)
                  + dynLightAt(suv, u_fl4, u_fc4)
                  + dynLightAt(suv, u_fl5, u_fc5);

  if (u_fx > 0.5) {
    float flickL = 0.84 + 0.16 * sin(u_time * 7.6 + sin(u_time * 14.2));
    float flickR = 0.84 + 0.16 * cos(u_time * 6.9 + sin(u_time * 12.8));
    float pulseL = 0.86 + 0.14 * sin(u_time * 2.1);
    float pulseR = 0.86 + 0.14 * cos(u_time * 1.9);

    bool isPassage = u_theme > 0.5 && u_theme < 1.5;
    bool isWoodlands = u_theme > 1.5 && u_theme < 2.5;
    bool isMire = u_theme > 2.5 && u_theme < 3.5;
    bool isSentinel = u_theme > 3.5;
    vec3 colLan   = isSentinel ? vec3(1.00, 0.58, 0.18) : isMire ? vec3(0.56, 0.82, 0.86) : isWoodlands ? vec3(1.00, 0.86, 0.50) : isPassage ? vec3(1.00, 0.52, 0.14) : vec3(1.00, 0.58, 0.16);
    vec3 colAmeth = isSentinel ? vec3(0.95, 0.52, 0.16) : isMire ? vec3(0.30, 0.62, 0.68) : isWoodlands ? vec3(0.54, 0.72, 0.36) : isPassage ? vec3(0.45, 0.24, 0.10) : vec3(0.76, 0.26, 1.00);
    vec3 colCyan  = isSentinel ? vec3(0.95, 0.52, 0.16) : isMire ? vec3(0.48, 0.78, 0.82) : isWoodlands ? vec3(0.84, 0.88, 0.56) : isPassage ? vec3(0.42, 0.22, 0.10) : vec3(0.18, 0.90, 1.00);
    vec3 colSky   = isSentinel ? vec3(0.60, 0.78, 0.68) : isMire ? vec3(0.68, 0.86, 0.92) : isWoodlands ? vec3(1.00, 0.88, 0.54) : isPassage ? vec3(0.16, 0.18, 0.24) : vec3(0.42, 0.82, 0.98);
    vec3 skyPos   = isSentinel ? vec3(0.35, 6.8, -5.0) : isMire ? vec3(1.8, 7.0, -6.0) : isWoodlands ? vec3(2.8, 7.2, -5.0) : vec3(0.15, 6.4, -3.6);

    if (u_mode < 0.5) {
      // FAR BACKDROP: smooth Octopath aerial scattering + sunlit/moonlit/cavern haze
      float fissure = exp(-pow((v_uv.x - (isWoodlands ? 0.62 : isMire ? 0.58 : 0.50)) / (isWoodlands ? 0.32 : isMire ? 0.30 : 0.22), 2.0)) * smoothstep(0.95, 0.08, v_uv.y);
      float lowMist = smoothstep(0.28, 0.88, v_uv.y);
      float drift = 0.5 + 0.5 * sin(v_uv.x * 10.0 - u_time * 0.45) * cos(v_uv.y * 5.0 + u_time * 0.25);
      col = albedo * (isSentinel ? vec3(0.84, 0.88, 0.82) : isMire ? vec3(0.86, 0.94, 0.96) : isWoodlands ? vec3(0.98, 0.96, 0.88) : isPassage ? vec3(0.78, 0.76, 0.82) : vec3(0.72, 0.84, 0.98));
      col = mix(col, isSentinel ? vec3(0.06, 0.08, 0.07) : isMire ? vec3(0.14, 0.24, 0.27) : isWoodlands ? vec3(0.48, 0.52, 0.32) : isPassage ? vec3(0.05, 0.05, 0.07) : vec3(0.09, 0.22, 0.34), lowMist * (isSentinel ? 0.34 : isMire ? 0.28 : isWoodlands ? 0.22 : isPassage ? 0.42 : 0.32));
      col += colSky * fissure * ((isSentinel ? 0.14 : isMire ? 0.14 : isWoodlands ? 0.16 : isPassage ? 0.06 : 0.20) + (isSentinel ? 0.04 : isMire ? 0.04 : isWoodlands ? 0.05 : isPassage ? 0.02 : 0.08) * drift);
    } else if (u_mode > 0.5 && u_mode < 1.5) {
      // MID-DEPTH ARCH / GROVE / PILINGS: atmospheric aerial perspective
      float lowMist = smoothstep(0.45, 1.0, v_uv.y);
      float isDistLamp = (isPassage || isWoodlands || isMire) ? 0.0 : smoothstep(0.50, 0.82, albedo.r) * smoothstep(0.30, 0.60, albedo.g) * smoothstep(0.44, 0.14, albedo.b);
      col = albedo * (isSentinel ? vec3(0.82, 0.84, 0.80) : isMire ? vec3(0.76, 0.86, 0.88) : isWoodlands ? vec3(0.94, 0.92, 0.84) : isPassage ? vec3(0.58, 0.56, 0.62) : vec3(0.62, 0.74, 0.88));
      col = mix(col, isSentinel ? vec3(0.08, 0.10, 0.09) : isMire ? vec3(0.18, 0.30, 0.33) : isWoodlands ? vec3(0.54, 0.58, 0.36) : isPassage ? vec3(0.07, 0.07, 0.09) : vec3(0.16, 0.36, 0.48), lowMist * (isSentinel ? 0.28 : isMire ? 0.34 : isWoodlands ? 0.24 : 0.36));
      col += vec3(1.00, 0.70, 0.24) * isDistLamp * (0.85 + 0.25 * sin(u_time * 6.8 + v_uv.x * 29.0)) * 0.85;
    } else if (u_mode > 1.5 && u_mode < 2.5) {
      // LEFT BACK PILLAR (amethyst crystals in Caverns; dark stone stalagmite rim-lit by left torch in Passage)
      float isCrys = isPassage ? 0.0 : smoothstep(0.08, 0.30, albedo.b - albedo.g) * smoothstep(0.16, 0.42, albedo.r);
      float lum = dot(albedo, vec3(0.3, 0.5, 0.2));
      float wave = 0.5 + 0.5 * sin(u_time * 2.2 - (1.0 - v_uv.y) * 18.0 + v_uv.x * 10.0);
      float facetSpark = pow(max(0.0, sin(v_uv.x * 38.0 + v_uv.y * 29.0 + u_time * 2.4) * cos(v_uv.x * 23.0 - v_uv.y * 41.0 - u_time * 1.9)), 8.0);
      float dLan = length(v_worldPos - u_lanL);
      float dCrys = length(v_worldPos - u_crysL);
      vec3 ambRock = isPassage ? vec3(0.34, 0.34, 0.40) : vec3(0.36, 0.40, 0.56);
      vec3 rockLit = albedo * (ambRock + colAmeth * ((isPassage ? 0.25 : 0.85) / (1.0 + dCrys * dCrys * 0.35)) * pulseL + colLan * ((isPassage ? 1.35 : 0.85) / (1.0 + dLan * dLan * 0.24)) * flickL);
      vec3 crysLit = albedo * (0.96 + 0.26 * wave) + colAmeth * (0.24 + 0.22 * lum * pulseL) + vec3(1.0, 0.86, 1.0) * facetSpark * 0.38;
      col = mix(rockLit, crysLit, isCrys);
    } else if (u_mode > 2.5 && u_mode < 3.5) {
      // RIGHT BACK PILLAR (cyan crystals in Caverns; dark silk-cocoon stalagmite rim-lit by right torch in Passage)
      float isCrys = isPassage ? 0.0 : smoothstep(0.08, 0.30, albedo.b - albedo.r) * smoothstep(0.20, 0.48, albedo.g);
      float lum = dot(albedo, vec3(0.3, 0.5, 0.2));
      float wave = 0.5 + 0.5 * cos(u_time * 2.0 - (1.0 - v_uv.y) * 16.0 - v_uv.x * 10.0);
      float facetSpark = pow(max(0.0, cos(v_uv.x * 36.0 - v_uv.y * 31.0 + u_time * 2.2) * sin(v_uv.x * 27.0 + v_uv.y * 37.0 - u_time * 1.8)), 8.0);
      float dLan = length(v_worldPos - u_lanR);
      float dCrys = length(v_worldPos - u_crysR);
      vec3 ambRock = isPassage ? vec3(0.34, 0.34, 0.40) : vec3(0.34, 0.42, 0.56);
      vec3 rockLit = albedo * (ambRock + colCyan * ((isPassage ? 0.25 : 0.85) / (1.0 + dCrys * dCrys * 0.35)) * pulseR + colLan * ((isPassage ? 1.35 : 0.80) / (1.0 + dLan * dLan * 0.24)) * flickR);
      vec3 crysLit = albedo * (0.96 + 0.26 * wave) + colCyan * (0.24 + 0.22 * lum * pulseR) + vec3(0.86, 1.0, 1.0) * facetSpark * 0.38;
      col = mix(rockLit, crysLit, isCrys);
    } else if (u_mode > 3.5 && u_mode < 4.5) {
      // NEAR PROPS: sunlit dappled foliage/stone in Woodlands; torch/lantern chiaroscuro in Caverns & Passage
      if (isWoodlands) {
        float dapple = 0.92 + 0.09 * sin(v_worldPos.x * 1.4 + u_time * 0.75) * cos(v_worldPos.y * 1.2 - u_time * 0.55);
        float sunRim = smoothstep(0.35, 0.85, dot(albedo, vec3(0.38, 0.48, 0.14)));
        col = albedo * (vec3(0.92, 0.94, 0.84) * dapple + colSky * (0.14 * sunRim));
      } else if (isMire) {
        float mistWave = 0.92 + 0.08 * sin(v_worldPos.x * 0.9 + u_time * 0.55);
        float moonRim = smoothstep(0.28, 0.78, dot(albedo, vec3(0.28, 0.44, 0.28)));
        col = albedo * (vec3(0.76, 0.86, 0.90) * mistWave + colSky * (0.14 * moonRim));
      } else {
        float isLamp = smoothstep(0.55, 0.86, albedo.r) * smoothstep(0.28, 0.62, albedo.g) * smoothstep(0.42, 0.12, albedo.b);
        bool isLeft = v_worldPos.x < 0.0;
        float fl = isLeft ? flickL : flickR;
        vec3 lanP = isLeft ? u_lanL : u_lanR;
        vec3 crysP = isLeft ? u_crysL : u_crysR;
        vec3 crysC = isLeft ? colAmeth : colCyan;
        float dLan = length(v_worldPos - lanP);
        float dCrys = length(v_worldPos - crysP);
        float lanPool = ((isPassage ? 2.25 : 2.15) / (1.0 + dLan * dLan * 0.34)) * fl;
        float crysPool = ((isPassage ? 0.22 : 0.82) / (1.0 + dCrys * dCrys * 0.24)) * (isLeft ? pulseL : pulseR);
        vec3 ambWood = isPassage ? vec3(0.30, 0.30, 0.36) : vec3(0.36, 0.42, 0.56);
        vec3 litWood = albedo * (ambWood + colLan * lanPool + crysC * crysPool);
        vec3 lampCore = albedo * 1.32 + vec3(1.0, 0.68, 0.22) * fl * 0.82;
        col = mix(litWood, lampCore, isLamp);
      }
    } else if (u_mode > 5.5) {
      // FOREGROUND RIGHT PROP (ore minecart in Caverns; dark cavern rock + spider egg sacs rim-lit by right torch in Passage)
      float isOre = isPassage ? 0.0 : smoothstep(0.08, 0.28, albedo.b - albedo.r) * smoothstep(0.20, 0.46, albedo.g);
      float facetSpark = pow(max(0.0, sin(v_uv.x * 30.0 + v_uv.y * 24.0 + u_time * 2.5)), 8.0);
      float dLan = length(v_worldPos - u_lanR);
      float dCrys = length(v_worldPos - u_crysR);
      vec3 ambFg = isPassage ? vec3(0.34, 0.34, 0.40) : vec3(0.40, 0.46, 0.60);
      vec3 cartLit = albedo * (ambFg + colLan * ((isPassage ? 1.45 : 1.25) / (1.0 + dLan * dLan * 0.24)) * flickR + colCyan * ((isPassage ? 0.18 : 0.85) / (1.0 + dCrys * dCrys * 0.22)) * pulseR);
      vec3 oreLit = albedo * 1.15 + colCyan * (0.28 + 0.18 * pulseR) + vec3(0.90, 1.0, 1.0) * facetSpark * 0.35;
      col = mix(cartLit, oreLit, isOre);
    } else if (isFloor) {
      // 3D TILTED MINE FLOOR: TRUE OCTOPATH CHIAROSCURO + ANTI-ALIASED BLINN-PHONG SPECULAR + GROUNDED 3D PROP SHADOWS
      vec3 N = vec3(0.0, 1.0, 0.0);
      float gloss = 0.08;
      if (u_hasNorm > 0.5) {
        vec4 ns = sampleNormAA(u_normMap, v_uv);
        N = normalize(vec3((ns.r - 0.5) * 2.2, 1.0, (ns.g - 0.5) * 2.2));
        gloss = ns.b;
      }
      vec3 V = normalize(u_camPos - v_worldPos);

      // 1. Deep grounded 3D prop contact shadows & cast shadows directly on the rock floor
      float occ = 0.0;
      if (isWoodlands) {
        occ = max(occ, contactShadowBlob(v_worldPos.xz, vec2(-4.8, -3.2), vec2(2.6, 1.4), 0.46));
        occ = max(occ, contactShadowBlob(v_worldPos.xz, vec2(4.4, -3.0), vec2(2.4, 1.3), 0.44));
      } else if (isMire) {
        occ = max(occ, contactShadowBlob(v_worldPos.xz, vec2(-4.8, -3.2), vec2(2.6, 1.4), 0.46));
        occ = max(occ, contactShadowBlob(v_worldPos.xz, vec2(4.6, -3.0), vec2(2.4, 1.3), 0.44));
      } else if (isPassage || isSentinel) {
        occ = max(occ, contactShadowBlob(v_worldPos.xz, vec2(-4.6, -3.2), vec2(2.4, 1.3), 0.52));
        occ = max(occ, contactShadowBlob(v_worldPos.xz, vec2(4.4, -3.0), vec2(2.4, 1.3), 0.48));
      } else {
        occ = max(occ, contactShadowBlob(v_worldPos.xz, vec2(-5.4, -2.0), vec2(2.8, 1.6), 0.58)); // Left timber tunnel & crates
        occ = max(occ, contactShadowBlob(v_worldPos.xz, vec2(-2.9, -3.4), vec2(2.2, 1.3), 0.48)); // Left amethyst cliff overhang
        occ = max(occ, contactShadowBlob(v_worldPos.xz, vec2(4.2, -2.9),  vec2(2.5, 1.4), 0.50)); // Right hoist & cliff base
        occ = max(occ, contactShadowBlob(v_worldPos.xz, vec2(4.85, -1.55), vec2(1.35, 0.72), 0.64)); // Right ore minecart cast shadow
      }
      float chasmLip = smoothstep(0.18, 0.0, v_uv.y) * 0.34;
      float nearDark = smoothstep(0.72, 1.0, v_uv.y) * 0.36;
      float shadowMul = 1.0 - clamp(occ + chasmLip + nearDark, 0.0, 0.74);

      // 2. True 3D point lights (diffuse + specular-AA Blinn-Phong glints on rails, wet stone & puddles!)
      vec3 dLanL = u_lanL - v_worldPos; vec3 lLanL = normalize(dLanL);
      vec3 dLanR = u_lanR - v_worldPos; vec3 lLanR = normalize(dLanR);
      vec3 dCryL = u_crysL - v_worldPos; vec3 lCryL = normalize(dCryL);
      vec3 dCryR = u_crysR - v_worldPos; vec3 lCryR = normalize(dCryR);
      vec3 dSky  = skyPos - v_worldPos;  vec3 lSky  = normalize(dSky);

      float lanGain = isSentinel ? 1.25 : 1.95;
      float lanFall = isSentinel ? 0.24 : 0.11;
      float cryGain = isSentinel ? 0.38 : 1.55;
      float skyGain = isSentinel ? 0.90 : 1.35;
      float attLanL = (lanGain / (1.0 + dot(dLanL, dLanL) * lanFall)) * flickL;
      float attLanR = (lanGain / (1.0 + dot(dLanR, dLanR) * lanFall)) * flickR;
      float attCryL = (cryGain / (1.0 + dot(dCryL, dCryL) * 0.075)) * pulseL;
      float attCryR = (cryGain / (1.0 + dot(dCryR, dCryR) * 0.075)) * pulseR;
      float attSky  = (skyGain / (1.0 + dot(dSky, dSky)   * 0.032)) * exp(-pow(v_worldPos.x / 5.4, 2.0));

      vec3 diff = isSentinel
        ? vec3(0.24, 0.28, 0.30)
        : isMire
        ? vec3(0.34, 0.44, 0.48) * (0.92 + 0.08 * sin(v_worldPos.x * 0.9 + u_time * 0.45))
        : isWoodlands
        ? vec3(0.54, 0.58, 0.46) * (0.90 + 0.12 * sin(v_worldPos.x * 1.15 + u_time * 0.65) * cos(v_worldPos.z * 1.35 - u_time * 0.45))
        : isPassage ? vec3(0.22, 0.22, 0.27) : vec3(0.32, 0.38, 0.54); // Moody shadow base
      if (isWoodlands || isMire) {
        diff += colSky * attSky * ((isMire ? 0.46 : 0.58) + 0.65 * max(0.0, dot(N, lSky)));
      } else {
        diff += colLan   * attLanL * (0.45 + 0.75 * max(0.0, dot(N, lLanL)));
        diff += colLan   * attLanR * (0.45 + 0.75 * max(0.0, dot(N, lLanR)));
        diff += colAmeth * attCryL * (0.42 + 0.72 * max(0.0, dot(N, lCryL)));
        diff += colCyan  * attCryR * (0.42 + 0.72 * max(0.0, dot(N, lCryR)));
        diff += colSky   * attSky  * (0.50 + 0.65 * max(0.0, dot(N, lSky)));
      }

      // Toksvig-style Specular AA prevents flashing normal-map specular lines when moving!
#ifdef GL_OES_standard_derivatives
      float nVar = dot(fwidth(N), fwidth(N));
      float specAA = 1.0 / (1.0 + nVar * 10.0);
#else
      float specAA = 1.0;
#endif
      float specPow = mix(16.0, 32.0, smoothstep(0.10, 0.70, gloss)) * (0.55 + 0.45 * specAA);
      float specGain = (0.08 + gloss * 0.72) * specAA * (isSentinel ? 0.65 : 1.0);
      vec3 spec = vec3(0.0);
      spec += colLan   * attLanL * pow(max(0.0, dot(N, normalize(lLanL + V))), specPow) * 0.55;
      spec += colLan   * attLanR * pow(max(0.0, dot(N, normalize(lLanR + V))), specPow) * 0.55;
      spec += colAmeth * attCryL * pow(max(0.0, dot(N, normalize(lCryL + V))), specPow) * 0.45;
      spec += colCyan  * attCryR * pow(max(0.0, dot(N, normalize(lCryR + V))), specPow) * 0.45;
      spec += colSky   * attSky  * pow(max(0.0, dot(N, normalize(lSky  + V))), specPow) * 0.48;

      col = albedo * diff * shadowMul + spec * specGain * (0.45 + 0.55 * shadowMul);
      if (isSentinel) {
        float isRune = smoothstep(0.06, 0.22, albedo.b - albedo.r) * smoothstep(0.05, 0.20, albedo.g - albedo.r);
        float runePulse = 0.85 + 0.15 * sin(u_time * 1.8 + v_worldPos.x * 0.7);
        col += vec3(0.22, 0.76, 0.72) * isRune * 0.38 * runePulse;
      }

      // 3. Subtle shimmering puddle mirror reflection strictly inside the 3 jagged puddles
      if (gloss > 0.45) {
        float pMask = smoothstep(0.45, 0.85, gloss);
        float rip = 0.5 + 0.5 * sin(u_time * 3.6 + v_worldPos.z * 12.0 + v_worldPos.x * 2.5);
        vec3 pTint = mix(colAmeth, colCyan, smoothstep(-3.4, 3.4, v_worldPos.x));
        pTint = mix(pTint, colSky, exp(-pow(v_worldPos.x / 2.2, 2.0)) * 0.72);
        pTint = mix(pTint, colLan, clamp((attLanL + attLanR) * 0.45, 0.0, 0.55));
        col += pTint * pMask * (0.09 + 0.08 * rip);
      }

      // 4. Live dynamic battle spell lights illuminating damp rock & iron rails
      col += (albedo * 0.65 + vec3(0.35)) * spellLight * (0.55 + gloss * 0.55);
    }

    // Soft Octopath theater vignette framing the lit cavern stage
    vec2 vigD = (screenUV - vec2(0.50, 0.48)) * vec2(1.18, 1.16);
    float vig = smoothstep(0.36, 1.05, dot(vigD, vigD));
    col *= (1.0 - vig * 0.34);

    col = octoTonemap(col);
  }

  if (!isFloor) {
    col += spellLight * (u_mode < 1.5 ? 0.16 : 0.28);
  }
  col *= (1.0 - clamp(u_dim, 0.0, 0.72) * 0.68);
  float outA = isCutout ? smp.a : 1.0;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), outA);
}
`;

function mat4Perspective(fovDeg, aspect, near, far) {
  const f = 1.0 / Math.tan((fovDeg * Math.PI) / 360);
  const nf = 1 / (near - far);
  return new Float32Array([
    f / aspect, 0, 0, 0,
    0, f, 0, 0,
    0, 0, (far + near) * nf, -1,
    0, 0, 2 * far * near * nf, 0,
  ]);
}

function mat4LookAt(eye, target) {
  let zx = eye[0] - target[0], zy = eye[1] - target[1], zz = eye[2] - target[2];
  let zl = Math.hypot(zx, zy, zz) || 1;
  zx /= zl; zy /= zl; zz /= zl;
  // up = (0, 1, 0): x = up x z = (zz, 0, -zx)
  let xx = zz, xy = 0, xz = -zx;
  let xl = Math.hypot(xx, xy, xz) || 1;
  xx /= xl; xy /= xl; xz /= xl;
  // y = z x x
  const yx = zy * xz - zz * xy;
  const yy = zz * xx - zx * xz;
  const yz = zx * xy - zy * xx;
  return new Float32Array([
    xx, yx, zx, 0,
    xy, yy, zy, 0,
    xz, yz, zz, 0,
    -(xx * eye[0] + xy * eye[1] + xz * eye[2]),
    -(yx * eye[0] + yy * eye[1] + yz * eye[2]),
    -(zx * eye[0] + zy * eye[1] + zz * eye[2]),
    1,
  ]);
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

function project3DToScreen(mvp, p, w, h) {
  const x = p[0], y = p[1], z = p[2];
  const cx = mvp[0] * x + mvp[4] * y + mvp[8] * z + mvp[12];
  const cy = mvp[1] * x + mvp[5] * y + mvp[9] * z + mvp[13];
  const cw = mvp[3] * x + mvp[7] * y + mvp[11] * z + mvp[15];
  const invW = Math.abs(cw) > 1e-5 ? (1 / cw) : 1;
  return [
    ((cx * invW) * 0.5 + 0.5) * w,
    (0.5 - (cy * invW) * 0.5) * h,
  ];
}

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
uniform float u_crystals;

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
uniform vec4 u_fl3;
uniform vec4 u_fc3;
uniform vec4 u_fl4;
uniform vec4 u_fc4;
uniform vec4 u_fl5;
uniform vec4 u_fc5;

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
      if (u_showLight > 0.5 && u_crystals > 0.5) {
        // Live restrained crystal facet shimmer + 1px glints on amethyst (left) & ice-cyan (right) clusters
        float isAmethyst = smoothstep(0.10, 0.32, midC.b - midC.g) * smoothstep(0.18, 0.44, midC.r) * smoothstep(0.46, 0.28, muv.x);
        float isCyan = smoothstep(0.10, 0.30, midC.b - midC.r) * smoothstep(0.24, 0.52, midC.g) * smoothstep(0.54, 0.72, muv.x);
        float waveL = 0.5 + 0.5 * sin(u_time * 2.2 - muv.y * 22.0 + muv.x * 14.0);
        float waveR = 0.5 + 0.5 * cos(u_time * 2.0 - muv.y * 20.0 - muv.x * 14.0);
        vec2 glintCell = floor(muv * u_res);
        float glint = step(0.988, hash21(glintCell + vec2(floor(u_time * 3.5), 17.3)));
        midC += vec3(0.68, 0.26, 1.0) * isAmethyst * (0.04 + 0.10 * waveL + glint * 0.22);
        midC += vec3(0.24, 0.88, 1.0) * isCyan * (0.04 + 0.10 * waveR + glint * 0.22);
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
          float seamFade = u_crystals > 0.5 ? smoothstep(0.0, 0.095, max(0.0, guv.y - u_horizon)) : 1.0;
          vec2 gb1 = u_crystals > 0.5 ? vec2(0.085, u_horizon + 0.095) : vec2(u_b1.x, u_horizon + 0.025);
          vec2 gb2 = u_crystals > 0.5 ? vec2(0.915, u_horizon + 0.095) : vec2(u_b2.x, u_horizon + 0.025);
          float db1 = length((guv - gb1) * vec2(1.0, 2.2));
          float db2 = length((guv - gb2) * vec2(1.0, 2.2));
          vec3 l1 = normalize(vec3(gb1 - guv, 0.24));
          vec3 l2 = normalize(vec3(gb2 - guv, 0.24));
          float pool1 = exp(-db1 * 3.6) * (0.72 + 0.45 * max(0.0, dot(bumpN, l1))) * fl1 * seamFade;
          float pool2 = exp(-db2 * 3.6) * (0.72 + 0.45 * max(0.0, dot(bumpN, l2))) * fl2 * seamFade;
          float torchAmt = u_crystals > 0.5 ? 0.10 : 0.22;
          gCol += vec3(1.0, 0.52, 0.15) * (pool1 + pool2) * torchAmt * min(1.25, u_torch);

          if (u_puddle > 0.05 && gloss > 0.42) {
            float rip = 0.5 + 0.5 * sin(u_time * 4.2 + guv.y * 135.0 + guv.x * 24.0);
            float pMask = smoothstep(0.42, 0.78, gloss) * u_puddle * seamFade;
            vec3 baseRefl = u_crystals > 0.5
              ? mix(vec3(0.56, 0.26, 0.92), vec3(0.24, 0.84, 1.0), smoothstep(0.22, 0.78, guv.x))
              : vec3(0.30, 0.48, 0.80);
            vec3 refl = mix(baseRefl, vec3(1.0, 0.58, 0.20), clamp((pool1 + pool2) * 1.4, 0.0, 1.0));
            gCol += refl * pMask * (0.15 + 0.13 * rip);
          }
        }

        if (u_crystals > 0.5) {
          // Normal-mapped amethyst (left), ice-cyan (right), and chasm skylight floor bounce (seamless across horizon)
          float cSeam = smoothstep(0.0, 0.085, max(0.0, guv.y - u_horizon));
          vec2 gcL = vec2(0.240, u_horizon + 0.145);
          vec2 gcR = vec2(0.845, u_horizon + 0.145);
          vec2 gcMid = vec2(0.520, u_horizon + 0.130);
          float dcL = length((guv - gcL) * vec2(1.0, 2.0));
          float dcR = length((guv - gcR) * vec2(1.0, 2.0));
          float dcMid = length((guv - gcMid) * vec2(1.30, 1.8));
          vec3 lcL = normalize(vec3(gcL - guv, 0.26));
          vec3 lcR = normalize(vec3(gcR - guv, 0.26));
          vec3 lcM = normalize(vec3(gcMid - guv, 0.32));
          float pCrysL = exp(-dcL * 3.2) * (0.68 + 0.48 * max(0.0, dot(bumpN, lcL))) * (0.88 + 0.12 * sin(u_time * 2.2)) * cSeam;
          float pCrysR = exp(-dcR * 3.2) * (0.68 + 0.48 * max(0.0, dot(bumpN, lcR))) * (0.88 + 0.12 * cos(u_time * 2.0)) * cSeam;
          float pArch = exp(-dcMid * 3.0) * (0.72 + 0.40 * max(0.0, dot(bumpN, lcM))) * cSeam;
          gCol += vec3(0.62, 0.24, 0.96) * pCrysL * (0.10 + gloss * 0.06);
          gCol += vec3(0.20, 0.84, 1.00) * pCrysR * (0.10 + gloss * 0.06);
          gCol += vec3(0.46, 0.78, 1.00) * pArch * (0.08 + gloss * 0.05);
        }

        if (emissive > 0.02) {
          float pulse = 0.80 + 0.24 * sin(u_time * 3.4 + guv.x * 16.0 - guv.y * 12.0);
          gCol += vec3(1.0, 0.40, 0.07) * emissive * pulse * (0.58 + u_volcanic * 0.42);
        }

        vec3 dynLight = floorPool(guv, u_fl0, u_fc0, bumpN)
                      + floorPool(guv, u_fl1, u_fc1, bumpN)
                      + floorPool(guv, u_fl2, u_fc2, bumpN)
                      + floorPool(guv, u_fl3, u_fc3, bumpN)
                      + floorPool(guv, u_fl4, u_fc4, bumpN)
                      + floorPool(guv, u_fl5, u_fc5, bumpN);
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

function makeSparkStamp(size, stops) {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  const half = size * 0.5;
  const g = ctx.createRadialGradient(half, half, 0, half, half, half);
  for (const [offset, color] of stops) g.addColorStop(offset, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  return c;
}

function makeLinearVStamp(w, h, stops) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  const g = ctx.createLinearGradient(0, 0, 0, h);
  for (const [offset, color] of stops) g.addColorStop(offset, color);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, w, h);
  return c;
}

function makeBloomBuf(w, h) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  return { c, ctx, w, h };
}

let _fireStamps = null;
function getFireStamps() {
  if (_fireStamps) return _fireStamps;
  _fireStamps = {
    sparkGlowHot: makeSparkStamp(24, [
      [0.00, 'rgba(255, 255, 240, 1.00)'],
      [0.14, 'rgba(255, 236, 156, 0.88)'],
      [0.34, 'rgba(255, 178, 56, 0.44)'],
      [0.64, 'rgba(255, 96, 20, 0.14)'],
      [1.00, 'rgba(255, 64, 8, 0.00)'],
    ]),
    sparkGlowAmber: makeSparkStamp(28, [
      [0.00, 'rgba(255, 236, 150, 0.92)'],
      [0.20, 'rgba(255, 166, 48, 0.62)'],
      [0.48, 'rgba(248, 92, 18, 0.24)'],
      [0.78, 'rgba(196, 36, 10, 0.07)'],
      [1.00, 'rgba(176, 24, 8, 0.00)'],
    ]),
    sparkGlowEmber: makeSparkStamp(36, [
      [0.00, 'rgba(255, 194, 96, 0.68)'],
      [0.26, 'rgba(245, 102, 24, 0.34)'],
      [0.60, 'rgba(192, 42, 12, 0.11)'],
      [1.00, 'rgba(140, 20, 6, 0.00)'],
    ]),
    spellSkyTintStamp: makeLinearVStamp(4, 185, [
      [0.00, 'rgba(164, 34, 12, 0.16)'],
      [1.00, 'rgba(164, 34, 12, 0.00)'],
    ]),
    spellFloorBounceStamp: makeSparkStamp(256, [
      [0.00, 'rgba(255, 206, 98, 1.00)'],
      [0.38, 'rgba(255, 114, 28, 0.63)'],
      [0.72, 'rgba(204, 44, 14, 0.28)'],
      [1.00, 'rgba(0, 0, 0, 0.00)'],
    ]),
    spellHeroRefStamp: makeSparkStamp(128, [
      [0.00, 'rgba(255, 120, 36, 1.00)'],
      [1.00, 'rgba(0, 0, 0, 0.00)'],
    ]),
    spellColumnAuraStamp: makeSparkStamp(256, [
      [0.00, 'rgba(255, 224, 130, 1.00)'],
      [0.36, 'rgba(255, 132, 34, 0.72)'],
      [0.72, 'rgba(220, 52, 16, 0.28)'],
      [1.00, 'rgba(0, 0, 0, 0.00)'],
    ]),
    spellBaseMagmaStamp: makeSparkStamp(256, [
      [0.00, 'rgba(255, 212, 118, 1.00)'],
      [0.45, 'rgba(255, 108, 28, 0.60)'],
      [1.00, 'rgba(0, 0, 0, 0.00)'],
    ]),
    spellWideWashWarmStamp: makeSparkStamp(256, [
      [0.00, 'rgba(250, 112, 36, 1.00)'],
      [0.38, 'rgba(250, 112, 36, 0.64)'],
      [0.72, 'rgba(250, 112, 36, 0.22)'],
      [1.00, 'rgba(250, 112, 36, 0.00)'],
    ]),
    spellWideWashHotStamp: makeSparkStamp(256, [
      [0.00, 'rgba(255, 224, 178, 1.00)'],
      [0.38, 'rgba(255, 224, 178, 0.64)'],
      [0.72, 'rgba(255, 224, 178, 0.22)'],
      [1.00, 'rgba(255, 224, 178, 0.00)'],
    ]),
    spellSkyFlashStamp: makeLinearVStamp(4, 440, [
      [0.00, 'rgba(255, 224, 148, 0.28)'],
      [0.55, 'rgba(255, 138, 48, 0.15)'],
      [1.00, 'rgba(0, 0, 0, 0.00)'],
    ]),
  };
  return _fireStamps;
}

let _lightningStamps = null;
function getLightningStamps() {
  if (_lightningStamps) return _lightningStamps;
  _lightningStamps = {
    sparkGlowCyan: makeSparkStamp(36, [
      [0.00, 'rgba(230, 251, 255, 0.92)'],
      [0.20, 'rgba(76, 224, 255, 0.64)'],
      [0.48, 'rgba(40, 110, 240, 0.26)'],
      [0.78, 'rgba(36, 27, 122, 0.08)'],
      [1.00, 'rgba(20, 11, 66, 0.00)'],
    ]),
    sparkGlowIndigo: makeSparkStamp(36, [
      [0.00, 'rgba(164, 244, 255, 0.72)'],
      [0.26, 'rgba(38, 168, 255, 0.36)'],
      [0.60, 'rgba(46, 59, 196, 0.12)'],
      [1.00, 'rgba(20, 11, 66, 0.00)'],
    ]),
    spellSkyTintStamp: makeLinearVStamp(4, 185, [
      [0.00, 'rgba(20, 26, 98, 0.24)'],
      [1.00, 'rgba(20, 26, 98, 0.00)'],
    ]),
    spellFloorBounceStamp: makeSparkStamp(256, [
      [0.00, 'rgba(164, 244, 255, 1.00)'],
      [0.38, 'rgba(46, 168, 255, 0.64)'],
      [0.72, 'rgba(36, 48, 176, 0.28)'],
      [1.00, 'rgba(0, 0, 0, 0.00)'],
    ]),
    spellHeroRefStamp: makeSparkStamp(128, [
      [0.00, 'rgba(76, 200, 255, 1.00)'],
      [1.00, 'rgba(0, 0, 0, 0.00)'],
    ]),
    spellColumnAuraStamp: makeSparkStamp(256, [
      [0.00, 'rgba(186, 248, 255, 1.00)'],
      [0.36, 'rgba(46, 186, 255, 0.72)'],
      [0.72, 'rgba(38, 62, 208, 0.28)'],
      [1.00, 'rgba(0, 0, 0, 0.00)'],
    ]),
    spellBaseArcStamp: makeSparkStamp(256, [
      [0.00, 'rgba(180, 246, 255, 1.00)'],
      [0.45, 'rgba(38, 148, 255, 0.60)'],
      [1.00, 'rgba(0, 0, 0, 0.00)'],
    ]),
    spellWideWashCobaltStamp: makeSparkStamp(256, [
      [0.00, 'rgba(40, 128, 248, 1.00)'],
      [0.38, 'rgba(40, 128, 248, 0.64)'],
      [0.72, 'rgba(40, 128, 248, 0.22)'],
      [1.00, 'rgba(40, 128, 248, 0.00)'],
    ]),
    spellWideWashHotStamp: makeSparkStamp(256, [
      [0.00, 'rgba(218, 250, 255, 1.00)'],
      [0.38, 'rgba(218, 250, 255, 0.64)'],
      [0.72, 'rgba(218, 250, 255, 0.22)'],
      [1.00, 'rgba(218, 250, 255, 0.00)'],
    ]),
    spellSkyFlashStamp: makeLinearVStamp(4, 440, [
      [0.00, 'rgba(212, 248, 255, 0.34)'],
      [0.55, 'rgba(56, 168, 255, 0.16)'],
      [1.00, 'rgba(0, 0, 0, 0.00)'],
    ]),
  };
  return _lightningStamps;
}

const hash01 = (i, salt) => {
  const s = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return s - Math.floor(s);
};
const clamp01 = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
const lerpNum = (a, b, t) => a + (b - a) * t;
const easeOut3 = (x) => 1 - Math.pow(1 - clamp01(x), 3);

export function computeFlameAtmoMetrics(t, wallClock, waveTimes = [0.38, 0.64]) {
  const moodStrength = t < 0.34
    ? (t / 0.34) * 0.34
    : t < 0.86
      ? 0.98
      : Math.max(0, 1 - (t - 0.86) / 0.47);
  const fireHeat = t < 0.34
    ? (t / 0.34) * 0.28
    : t < 0.86
      ? 1.0
      : Math.max(0, 1 - (t - 0.86) / 0.45);
  const fireFlicker = 0.88 + 0.12 * Math.sin(wallClock * 23.0) * Math.cos(wallClock * 15.0 + 1.1);
  let skyFlash = 0;
  const w0 = waveTimes?.[0] ?? 0.38;
  const w1 = waveTimes?.[1] ?? 0.64;
  const f1 = t - w0;
  if (f1 >= 0 && f1 < 0.18) skyFlash = Math.max(skyFlash, Math.pow(1 - f1 / 0.18, 1.35) * 0.60);
  const f2 = t - w1;
  if (f2 >= 0 && f2 < 0.22) skyFlash = Math.max(skyFlash, Math.pow(1 - f2 / 0.22, 1.25) * 0.92);
  return { moodStrength, fireHeat, fireFlicker, skyFlash };
}

export function paintFlameStageAtmosphere(sCtx, flameItems, wallClock, stageId) {
  if (!sCtx || !flameItems?.length) return null;
  const stamps = getFireStamps();
  const isGlade = stageId === 'forest';
  let strongest = null;
  for (const item of flameItems) {
    const t = item.elapsed;
    const waveTimes = item.waveTimes?.length ? item.waveTimes : [0.38, 0.64];
    const m = computeFlameAtmoMetrics(t, wallClock, waveTimes);
    if (!strongest || m.fireHeat > strongest.heat) {
      strongest = { x: item.x, y: item.y, heat: m.fireHeat, flicker: m.fireFlicker, flash: m.skyFlash };
    }
    if (m.moodStrength <= 0.02) continue;
    sCtx.save();
    sCtx.globalAlpha = (isGlade ? 0.21 : 0.18) * m.moodStrength;
    sCtx.fillStyle = '#0c060c';
    sCtx.fillRect(-16, -16, 512, 302);

    sCtx.globalAlpha = m.moodStrength;
    sCtx.drawImage(stamps.spellSkyTintStamp, -16, 0, 512, 185);

    sCtx.globalCompositeOperation = 'lighter';
    const rad = (76 + 46 * m.fireHeat + m.skyFlash * 28) * (0.94 + 0.06 * m.fireFlicker);
    const radY = rad * 0.36;
    sCtx.globalAlpha = Math.min(0.76, (0.58 * m.fireHeat + m.skyFlash * 0.28) * m.fireFlicker);
    sCtx.drawImage(stamps.spellFloorBounceStamp, item.x - rad, item.y - radY, rad * 2, radY * 2);

    if (m.fireHeat > 0.35) {
      sCtx.globalAlpha = 0.10 * m.fireHeat * m.fireFlicker;
      const rx = item.x < 240 ? 135 : 105;
      sCtx.drawImage(stamps.spellHeroRefStamp, rx, 130, 240, 120);
    }

    sCtx.strokeStyle = '#ffcc66';
    sCtx.lineWidth = 1.6;
    for (let w = 0; w < waveTimes.length; w++) {
      const dt = t - waveTimes[w];
      if (dt >= 0 && dt < 0.28) {
        const u = dt / 0.28;
        const ringR = 16 + u * (w === 1 ? 86 : 68);
        sCtx.globalAlpha = (1 - u) * 0.48;
        sCtx.beginPath();
        sCtx.ellipse(item.x, item.y + 1, ringR, ringR * 0.31, 0, 0, Math.PI * 2);
        sCtx.stroke();
      }
    }
    sCtx.restore();
  }
  return strongest;
}

export function computeLightningAtmoMetrics(t, wallClock, waveTimes = [0.50, 0.84, 1.18]) {
  const moodStrength = t < 0.45
    ? (t / 0.45) * 0.68
    : t < 1.65
      ? 1.0
      : Math.max(0, 1 - (t - 1.65) / 1.05);
  const voltHeat = t < 0.50
    ? 0.22 + (t / 0.50) * 0.28
    : t < 1.55
      ? 1.0
      : Math.max(0, 1 - (t - 1.55) / 1.05);
  const voltFlicker = 0.86 + 0.14 * Math.sin(wallClock * 31.0) * Math.cos(wallClock * 19.0 + 0.7);
  let skyFlash = 0;
  const peaks = [0.74, 0.64, 0.96];
  const durs = [0.18, 0.17, 0.24];
  for (let i = 0; i < 3; i++) {
    const wt = waveTimes?.[i] ?? (i === 0 ? 0.50 : i === 1 ? 0.84 : 1.18);
    const dt = t - wt;
    if (dt >= 0 && dt < durs[i]) {
      skyFlash = Math.max(skyFlash, Math.pow(1 - dt / durs[i], 1.35) * peaks[i]);
    }
  }
  return { moodStrength, voltHeat, voltFlicker, skyFlash };
}

export function paintLightningStageAtmosphere(sCtx, lightningItems, wallClock, stageId) {
  if (!sCtx || !lightningItems?.length) return null;
  const stamps = getLightningStamps();
  const isGlade = stageId === 'forest';
  let strongest = null;
  for (const item of lightningItems) {
    const t = item.elapsed;
    const waveTimes = item.waveTimes?.length ? item.waveTimes : [0.50, 0.84, 1.18];
    const m = computeLightningAtmoMetrics(t, wallClock, waveTimes);
    if (!strongest || m.voltHeat > strongest.heat) {
      strongest = { x: item.x, y: item.y, heat: m.voltHeat, flicker: m.voltFlicker, flash: m.skyFlash };
    }
    if (m.moodStrength <= 0.02) continue;
    sCtx.save();
    sCtx.globalAlpha = (isGlade ? 0.26 : 0.22) * m.moodStrength;
    sCtx.fillStyle = '#070a1c';
    sCtx.fillRect(-16, -16, 512, 302);

    sCtx.globalAlpha = m.moodStrength;
    sCtx.drawImage(stamps.spellSkyTintStamp, -16, 0, 512, 185);

    sCtx.globalCompositeOperation = 'lighter';
    const rad = (72 + 52 * m.voltHeat + m.skyFlash * 34) * (0.94 + 0.06 * m.voltFlicker);
    const radY = rad * 0.35;
    sCtx.globalAlpha = Math.min(0.80, (0.56 * m.voltHeat + m.skyFlash * 0.30) * m.voltFlicker);
    sCtx.drawImage(stamps.spellFloorBounceStamp, item.x - rad, item.y - radY, rad * 2, radY * 2);

    if (m.voltHeat > 0.35) {
      sCtx.globalAlpha = 0.12 * m.voltHeat * m.voltFlicker;
      const rx = item.x < 240 ? 135 : 105;
      sCtx.drawImage(stamps.spellHeroRefStamp, rx, 130, 240, 120);
    }

    sCtx.strokeStyle = '#9ceeff';
    sCtx.lineWidth = 1.6;
    for (let w = 0; w < waveTimes.length; w++) {
      const dt = t - waveTimes[w];
      if (dt >= 0 && dt < 0.26) {
        const u = dt / 0.26;
        const ringR = 16 + u * (w === 2 ? 92 : 70);
        sCtx.globalAlpha = (1 - u) * 0.52;
        sCtx.beginPath();
        sCtx.ellipse(item.x, item.y + 1, ringR, ringR * 0.31, 0, 0, Math.PI * 2);
        sCtx.stroke();
      }
    }
    sCtx.restore();
  }
  return strongest;
}

function renderOctopathLightningParticles(ctx, t, targetX, targetY, stageMode) {
  const stamps = getLightningStamps();
  const isGlade = stageMode === 'forest' || stageMode === 'glade';
  const bx = targetX * 2;
  const by = targetY * 2;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';

  // 1. Converging floor static motes during build-up (0.00 - 0.52s)
  if (t >= 0.0 && t <= 0.52) {
    for (let i = 0; i < 34; i++) {
      const delay = hash01(i, 31.3) * 0.22;
      const age = t - delay;
      if (age <= 0) continue;
      const life = 0.20 + hash01(i, 32.7) * 0.18;
      if (age >= life) continue;
      const u = age / life;
      const env = Math.sin(u * Math.PI);
      const tw = 0.45 + 0.55 * Math.sin(t * (28 + hash01(i, 33.1) * 24) + i * 2.1);
      const a0 = hash01(i, 34.2) * Math.PI * 2;
      const r0 = 24 + hash01(i, 35.1) * 86;
      const rad = r0 * (1 - u * 0.48);
      const ang = a0 + u * 1.4;
      const px = bx + Math.cos(ang) * rad;
      const py = by + Math.sin(ang) * rad * 0.32 - age * (70 + hash01(i, 37.8) * 80);
      const hot = tw > 0.62 || i % 3 === 0;
      const haloSize = (8 + hash01(i, 38.3) * 8) * (0.75 + 0.45 * tw);
      const haloAlpha = (isGlade ? 0.46 : 0.38) * env * (0.55 + 0.45 * tw);
      const coreSize = 1.2 + hash01(i, 39.1) * 0.7;
      ctx.globalAlpha = clamp01(haloAlpha);
      ctx.drawImage(hot ? stamps.sparkGlowCyan : stamps.sparkGlowIndigo, px - haloSize * 0.5, py - haloSize * 0.5, haloSize, haloSize);
      ctx.globalAlpha = clamp01(0.9 * env * tw);
      ctx.fillStyle = hot ? '#e6fbff' : '#4ce0ff';
      ctx.fillRect(px - coreSize * 0.5, py - coreSize * 0.5, coreSize, coreSize);
    }
  }

  // 2. Triple re-strike high-voltage atmospheric spark cascade (0.50 - 2.25s)
  if (t >= 0.50 && t <= 2.25) {
    const strikes = [0.50, 0.84, 1.18];
    for (let si = 0; si < strikes.length; si++) {
      const t0 = strikes[si];
      if (t < t0) continue;
      const count = si === 2 ? 44 : 28;
      for (let i = 0; i < count; i++) {
        const age = t - (t0 + hash01(i + si * 50, 41.7) * 0.08);
        if (age <= 0) continue;
        const life = 0.36 + hash01(i + si * 50, 42.9) * 0.42;
        if (age >= life) continue;
        const u = age / life;
        const env = Math.min(1, u * 10.0) * (1 - Math.pow(u, 1.45));
        const tw = 0.48 + 0.52 * Math.sin(t * (32 + hash01(i, 44.2) * 28) + i * 2.3);
        const ang = -Math.PI * 0.5 + (hash01(i + si * 37, 45.1) - 0.5) * 2.5;
        const spd = 95 + hash01(i + si * 37, 46.3) * 220;
        const drag = 2.6;
        const f = (1 - Math.exp(-drag * age)) / drag;
        const px = bx + Math.cos(ang) * spd * f;
        let py = by - 12 + Math.sin(ang) * spd * f + 120 * age * age;
        if (py > by + 4) py = by + 4 - Math.abs(py - (by + 4)) * 0.42;
        const haloSize = (10 + hash01(i, 47.5) * 11) * (0.72 + 0.40 * tw) * (1 - u * 0.25);
        const haloAlpha = (isGlade ? 0.56 : 0.48) * env * (0.5 + 0.5 * tw);
        const coreSize = (1.3 + hash01(i, 48.1) * 1.1) * (1 - u * 0.25);
        const hot = u < 0.45;
        ctx.globalAlpha = clamp01(haloAlpha);
        ctx.drawImage(hot ? stamps.sparkGlowCyan : stamps.sparkGlowIndigo, px - haloSize * 0.5, py - haloSize * 0.5, haloSize, haloSize);
        ctx.globalAlpha = clamp01(0.94 * env * (0.5 + 0.5 * tw));
        ctx.fillStyle = hot ? '#ffffff' : '#4ce0ff';
        ctx.fillRect(px - coreSize * 0.5, py - coreSize * 0.5, coreSize, coreSize);
      }
    }
  }
  ctx.restore();
}

function drawSparkParticle(ctx, stamps, px, py, haloSize, haloAlpha, coreSize, coreColor, coreAlpha, useHot) {
  if (haloAlpha > 0.015 && haloSize > 1) {
    ctx.globalAlpha = haloAlpha < 0 ? 0 : haloAlpha > 1 ? 1 : haloAlpha;
    ctx.drawImage(useHot ? stamps.sparkGlowHot : stamps.sparkGlowAmber, px - haloSize * 0.5, py - haloSize * 0.5, haloSize, haloSize);
  }
  if (coreAlpha > 0.03 && coreSize > 0.4) {
    ctx.globalAlpha = coreAlpha < 0 ? 0 : coreAlpha > 1 ? 1 : coreAlpha;
    ctx.fillStyle = coreColor;
    ctx.fillRect(px - coreSize * 0.5, py - coreSize * 0.5, coreSize, coreSize);
  }
}

function drawStreakParticle(ctx, stamps, px, py, ux, uy, streakLen, haloSize, haloAlpha, coreSize, coreColor, coreAlpha, useHot) {
  if (haloAlpha > 0.015 && haloSize > 1) {
    ctx.globalAlpha = haloAlpha < 0 ? 0 : haloAlpha > 1 ? 1 : haloAlpha;
    ctx.drawImage(useHot ? stamps.sparkGlowHot : stamps.sparkGlowAmber, px - haloSize * 0.5, py - haloSize * 0.5, haloSize, haloSize);
  }
  if (coreAlpha > 0.04) {
    const ca = coreAlpha < 0 ? 0 : coreAlpha > 1 ? 1 : coreAlpha;
    ctx.globalAlpha = ca * 0.72;
    ctx.strokeStyle = '#ff8a24';
    ctx.lineWidth = Math.max(1.0, coreSize * 0.72);
    ctx.beginPath();
    ctx.moveTo(px - ux * streakLen, py - uy * streakLen);
    ctx.lineTo(px, py);
    ctx.stroke();

    ctx.globalAlpha = ca;
    ctx.strokeStyle = coreColor;
    ctx.lineWidth = Math.max(0.9, coreSize * 0.52);
    ctx.beginPath();
    ctx.moveTo(px - ux * streakLen * 0.45, py - uy * streakLen * 0.45);
    ctx.lineTo(px, py);
    ctx.stroke();
    ctx.fillStyle = '#fffef0';
    ctx.fillRect(px - coreSize * 0.5, py - coreSize * 0.5, coreSize, coreSize);
  }
}

function renderOctopathFirePillarParticles(ctx, t, targetX, targetY, stageMode) {
  const stamps = getFireStamps();
  const isGlade = stageMode === 'forest' || stageMode === 'glade';
  const bx = targetX * 2;
  const by = targetY * 2;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';

  // 1. Telegraph Rising Fire-Dust (0.00 - 0.38s)
  if (t >= 0.0 && t <= 0.38) {
    for (let i = 0; i < 38; i++) {
      const delay = hash01(i, 1.3) * 0.15;
      const age = t - delay;
      if (age <= 0) continue;
      const life = 0.18 + hash01(i, 2.7) * 0.16;
      if (age >= life) continue;
      const u = age / life;
      const env = Math.sin(u * Math.PI);
      const tw = 0.42 + 0.58 * Math.sin(t * (22 + hash01(i, 3.1) * 20) + i * 2.4);
      const a0 = hash01(i, 4.2) * Math.PI * 2;
      const r0 = 20 + hash01(i, 5.1) * 94;
      const rad = r0 * (1 - u * 0.34);
      const ang = a0 + u * (0.9 + hash01(i, 6.4) * 1.1);
      const sway = Math.sin(t * 9.5 + i * 1.7) * 5.0;
      const px = bx + Math.cos(ang) * rad + sway;
      const py = by + Math.sin(ang) * rad * 0.31 - age * (95 + hash01(i, 7.8) * 95);
      const hot = tw > 0.66 || i % 3 === 0;
      const haloSize = (8 + hash01(i, 8.3) * 8) * (0.75 + 0.45 * tw);
      const haloAlpha = (isGlade ? 0.44 : 0.36) * env * (0.55 + 0.45 * tw);
      const coreSize = 1.2 + hash01(i, 9.1) * 0.7;
      drawSparkParticle(ctx, stamps, px, py, haloSize, haloAlpha, coreSize, hot ? '#fffce0' : '#ffc654', (isGlade ? 0.92 : 0.86) * env * tw, hot);
    }
  }

  // 2. Pillar Helical Fine Spark Cascade (0.34 - 1.35s)
  if (t >= 0.34 && t <= 1.35) {
    for (let i = 0; i < 124; i++) {
      const wave = i < 54 ? 0 : i < 86 ? 1 : 2;
      const delay = wave === 0 ? 0.34 + hash01(i, 10.7) * 0.20 : wave === 1 ? 0.58 + hash01(i, 11.3) * 0.22 : 0.74 + hash01(i, 12.1) * 0.28;
      const age = t - delay;
      if (age <= 0) continue;
      const life = wave === 2 ? 0.42 + hash01(i, 13.4) * 0.32 : 0.34 + hash01(i, 13.9) * 0.36;
      if (age >= life) continue;

      const u = age / life;
      const env = Math.min(1, u * 9.0) * (1 - Math.pow(u, 1.55));
      const tw = 0.50 + 0.50 * Math.sin(t * (20 + hash01(i, 14.2) * 26) + i * 1.9);
      const isAfter = t >= 0.78;
      const cool = clamp01(u * 0.78 + (isAfter ? 0.22 : 0) - tw * 0.22);

      let px, py, ux, uy;
      if (i % 3 === 0) {
        const dir = i % 2 === 0 ? 1 : -1;
        const a0 = hash01(i, 15.1) * Math.PI * 2;
        const omega = dir * (4.8 + hash01(i, 15.8) * 5.2);
        const a = a0 + omega * age;
        const rad = lerpNum(24 + hash01(i, 16.3) * 34, 68 + hash01(i, 16.9) * 110, easeOut3(u));
        const yStart = by - 16 - hash01(i, 17.5) * 165;
        const vyRise = -(185 + hash01(i, 18.2) * 165);
        const draftX = Math.sin(t * (4.2 + hash01(i, 18.9) * 3.0) + i) * 12;
        const ca = Math.cos(a);
        const sa = Math.sin(a);
        px = bx + ca * rad + draftX;
        py = yStart + vyRise * age + sa * rad * 0.22 + 24 * age * age;
        const vx = -sa * rad * omega;
        const vy = vyRise + 48 * age;
        const sp = Math.hypot(vx, vy) || 1;
        ux = vx / sp;
        uy = vy / sp;
      } else {
        const side = hash01(i, 19.3) < 0.45 ? -1 : 1;
        const sx0 = bx + (hash01(i, 19.8) - 0.5) * 76;
        const sy0 = by - 24 - hash01(i, 20.4) * (wave === 0 ? 145 : 230);
        const vx0 = side * (55 + hash01(i, 21.1) * 190);
        const vy0 = -(110 + hash01(i, 21.7) * 175);
        const drag = 1.65;
        const expDrag = Math.exp(-drag * age);
        const f = (1 - expDrag) / drag;
        px = sx0 + vx0 * f + Math.sin(t * (4.5 + hash01(i, 22.3) * 3.5) + i * 2.2) * (10 + 12 * u);
        py = sy0 + vy0 * f + 28 * age * age + Math.cos(t * 3.8 + i * 1.4) * 5;
        const vx = vx0 * expDrag;
        const vy = vy0 * expDrag + 56 * age;
        const sp = Math.hypot(vx, vy) || 1;
        ux = vx / sp;
        uy = vy / sp;
      }

      const inBeatStreak = ((t >= 0.36 && t <= 0.58) || (t >= 0.62 && t <= 0.84)) && age < 0.24 && (i % 2 === 0);
      const haloSize = (11 + hash01(i, 23.5) * 12) * (0.72 + 0.40 * tw) * (1 - u * 0.25);
      const haloAlpha = (isGlade ? 0.58 : 0.48) * env * (0.50 + 0.50 * tw);
      const coreSize = (1.2 + hash01(i, 24.1) * 1.2) * (1 - u * 0.25);
      const coreAlpha = (isGlade ? 0.96 : 0.92) * env * (0.48 + 0.52 * tw);
      const coreColor = cool < 0.30 ? '#fffee8' : cool < 0.62 ? '#ffd45c' : '#ff7620';
      const useHot = cool < 0.48;

      if (inBeatStreak) {
        drawStreakParticle(ctx, stamps, px, py, ux, uy, (4.0 + hash01(i, 24.8) * 5.0) * (1 - age / 0.24), haloSize, haloAlpha, coreSize, coreColor, coreAlpha, useHot);
      } else {
        drawSparkParticle(ctx, stamps, px, py, haloSize, haloAlpha, coreSize, coreColor, coreAlpha, useHot);
      }
    }
  }

  // 3. Subtle Foreground Depth Ember Glints (0.36 - 1.35s)
  if (t >= 0.36 && t <= 1.35) {
    ctx.fillStyle = '#ffe08a';
    for (let i = 0; i < 14; i++) {
      const delay = 0.36 + hash01(i, 30.1) * 0.28;
      const age = t - delay;
      if (age <= 0) continue;
      const life = 0.55 + hash01(i, 31.3) * 0.45;
      if (age >= life) continue;
      const u = age / life;
      const env = Math.sin(u * Math.PI);
      const tw = 0.6 + 0.4 * Math.sin(t * (7 + hash01(i, 32.1) * 6) + i * 2.5);
      const px = bx + (hash01(i, 33.4) - 0.42) * 320 + Math.sin(t * 2.8 + i) * 18;
      const py = by - 35 - hash01(i, 34.7) * 260 - age * (48 + hash01(i, 35.2) * 55);
      const size = (18 + hash01(i, 36.1) * 14) * (0.85 + 0.25 * tw);
      const alpha = (0.18 + hash01(i, 37.3) * 0.16) * env * tw;
      ctx.globalAlpha = alpha;
      ctx.drawImage(stamps.sparkGlowEmber, px - size * 0.5, py - size * 0.5, size, size);
      ctx.globalAlpha = Math.min(1, alpha * 1.45);
      ctx.fillRect(px - 0.75, py - 0.75, 1.5, 1.5);
    }
  }
  ctx.restore();
}

function renderOctopathFireHitSparks(ctx, variant, localT, targetX, targetY, stageMode, flip = false, seed = 1) {
  if (localT < 0 || localT > 0.52) return;
  const stamps = getFireStamps();
  const isGlade = stageMode === 'forest' || stageMode === 'glade';
  const hx = targetX * 2;
  const hy = targetY * 2;
  const seedSalt = (seed % 97) * 0.013;
  const count = 42;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';
  for (let i = 0; i < count; i++) {
    const delay = hash01(i, 40.1 + variant + seedSalt) * 0.045;
    const age = localT - delay;
    if (age <= 0) continue;
    const life = 0.28 + hash01(i, 41.3 + variant) * 0.20;
    if (age >= life) continue;
    const u = age / life;
    const fade = (1 - Math.pow(u, 1.45)) * Math.min(1, u * 14);
    const tw = 0.45 + 0.55 * Math.sin(localT * (26 + hash01(i, 42.7) * 24) + i * 2.1);

    let a0;
    let curl = 0;
    if (variant === 2) {
      a0 = -2.45 + hash01(i, 43.1 + seedSalt) * 2.55;
      curl = (hash01(i, 44.3) - 0.5) * 0.95;
    } else if (variant === 3) {
      a0 = (i / count) * Math.PI * 2 + (hash01(i, 43.7 + seedSalt) - 0.5) * 0.35;
      curl = 1.25 + hash01(i, 44.9) * 0.85;
    } else {
      a0 = (i / count) * Math.PI * 2 + (hash01(i, 43.3 + seedSalt) - 0.5) * 0.32;
      curl = (hash01(i, 44.1) - 0.5) * 0.70;
    }

    const speed = (145 + hash01(i, 45.2 + variant) * 225) * (variant === 2 ? 1.12 : variant === 1 ? 1.08 : 1.0);
    const drag = 2.6;
    const expDrag = Math.exp(-drag * age);
    const disp = speed * (1 - expDrag) / drag;
    const aNow = a0 + curl * u * 0.65;
    const grav = 165;
    const ca = Math.cos(aNow) * (flip ? -1 : 1);
    const sa = Math.sin(aNow);
    const px = hx + ca * disp;
    const py = hy + sa * disp + 0.5 * grav * age * age - age * 28;

    const vScale = speed * expDrag;
    const vx = (ca * vScale - sa * disp * curl * 0.65 / life * (flip ? -1 : 1));
    const vy = sa * vScale + Math.cos(aNow) * disp * curl * 0.65 / life + grav * age - 28;
    const sp = Math.hypot(vx, vy) || 1;
    const ux = vx / sp;
    const uy = vy / sp;

    const hot = i % 3 !== 2;
    const cool = clamp01(u * 0.85 - tw * 0.20);
    const coreColor = cool < 0.28 ? '#fffeec' : cool < 0.62 ? '#ffd660' : '#ff8424';
    const haloSize = (10 + hash01(i, 46.5) * 11) * (0.72 + 0.40 * tw) * (1 - u * 0.35);
    const haloAlpha = (isGlade ? 0.54 : 0.46) * fade * (0.55 + 0.45 * tw);
    const coreSize = (1.3 + hash01(i, 47.1) * 1.1) * (1 - u * 0.30);
    const coreAlpha = (isGlade ? 0.96 : 0.90) * fade * (0.55 + 0.45 * tw);

    if (age < 0.19 && i % 2 === 0) {
      drawStreakParticle(ctx, stamps, px, py, ux, uy, (4.5 + hash01(i, 48.3) * 4.5) * (1 - age / 0.19), haloSize, haloAlpha, coreSize, coreColor, coreAlpha, hot && cool < 0.45);
    } else {
      drawSparkParticle(ctx, stamps, px, py, haloSize, haloAlpha, coreSize, coreColor, coreAlpha, hot && cool < 0.45);
    }
  }
  ctx.restore();
}

let _slashStamps = null;
function getSlashStamps() {
  if (_slashStamps) return _slashStamps;
  _slashStamps = {
    sparkSteelHot: makeSparkStamp(24, [
      [0.00, 'rgba(255, 255, 255, 1.00)'],
      [0.18, 'rgba(220, 244, 255, 0.90)'],
      [0.44, 'rgba(111, 164, 219, 0.44)'],
      [0.74, 'rgba(69, 111, 168, 0.14)'],
      [1.00, 'rgba(0, 0, 0, 0.00)'],
    ]),
    sparkGoldHot: makeSparkStamp(24, [
      [0.00, 'rgba(255, 254, 232, 1.00)'],
      [0.16, 'rgba(255, 228, 152, 0.90)'],
      [0.40, 'rgba(255, 216, 104, 0.46)'],
      [0.72, 'rgba(255, 138, 40, 0.14)'],
      [1.00, 'rgba(0, 0, 0, 0.00)'],
    ]),
    sparkAmberSoft: makeSparkStamp(28, [
      [0.00, 'rgba(255, 228, 152, 0.92)'],
      [0.24, 'rgba(255, 154, 46, 0.56)'],
      [0.54, 'rgba(219, 72, 16, 0.22)'],
      [0.82, 'rgba(150, 32, 8, 0.06)'],
      [1.00, 'rgba(0, 0, 0, 0.00)'],
    ]),
    floorSteel: makeSparkStamp(256, [
      [0.00, 'rgba(224, 246, 255, 0.95)'],
      [0.34, 'rgba(111, 164, 219, 0.56)'],
      [0.70, 'rgba(48, 92, 176, 0.20)'],
      [1.00, 'rgba(0, 0, 0, 0.00)'],
    ]),
    floorGold: makeSparkStamp(256, [
      [0.00, 'rgba(255, 246, 206, 0.96)'],
      [0.36, 'rgba(255, 206, 98, 0.62)'],
      [0.72, 'rgba(255, 128, 36, 0.24)'],
      [1.00, 'rgba(0, 0, 0, 0.00)'],
    ]),
    rimSteel: makeSparkStamp(128, [
      [0.00, 'rgba(216, 242, 255, 0.85)'],
      [0.48, 'rgba(111, 164, 219, 0.36)'],
      [1.00, 'rgba(0, 0, 0, 0.00)'],
    ]),
    rimGold: makeSparkStamp(128, [
      [0.00, 'rgba(255, 240, 176, 0.90)'],
      [0.48, 'rgba(255, 168, 56, 0.40)'],
      [1.00, 'rgba(0, 0, 0, 0.00)'],
    ]),
    skyFlashSteel: makeLinearVStamp(4, 540, [
      [0.00, 'rgba(216, 242, 255, 0.28)'],
      [0.52, 'rgba(111, 164, 219, 0.14)'],
      [1.00, 'rgba(0, 0, 0, 0.00)'],
    ]),
    skyFlashGold: makeLinearVStamp(4, 540, [
      [0.00, 'rgba(255, 242, 188, 0.34)'],
      [0.54, 'rgba(255, 164, 62, 0.16)'],
      [1.00, 'rgba(0, 0, 0, 0.00)'],
    ]),
  };
  return _slashStamps;
}

const smoothStep = (e0, e1, x) => {
  const u = clamp01((x - e0) / (e1 - e0));
  return u * u * (3 - 2 * u);
};

export function computeSlashAtmoMetrics(skillId, t, waveTimes = null) {
  const isDouble = skillId === 'double-slash';
  const impacts = waveTimes?.length ? waveTimes : (isDouble ? [0.22, 0.56] : [0.14]);
  let impactEnv = 0;
  let isGoldBeat = false;
  for (let i = 0; i < impacts.length; i++) {
    const dt = t - impacts[i];
    if (dt >= 0 && dt < 0.16) {
      const u = 1 - dt / 0.16;
      impactEnv = Math.max(impactEnv, u);
      if (isDouble && i === 1) isGoldBeat = true;
    }
  }
  const moodStrength = isDouble
    ? smoothStep(0.08, 0.22, t) * (1 - smoothStep(0.66, 0.92, t))
    : smoothStep(0.06, 0.14, t) * (1 - smoothStep(0.32, 0.56, t));
  return { moodStrength, impactEnv, isGoldBeat };
}

export function paintSlashStageAtmosphere(sCtx, slashItems, stageId) {
  if (!sCtx || !slashItems?.length) return null;
  const isGlade = stageId === 'forest';
  let strongest = null;
  for (const item of slashItems) {
    const m = computeSlashAtmoMetrics(item.name, item.elapsed, item.waveTimes);
    if (!strongest || m.impactEnv > strongest.heat) {
      strongest = {
        x: item.x,
        y: item.footY ?? item.y,
        heat: m.impactEnv,
        flicker: 1.0,
        flash: m.impactEnv,
        rgb1: m.isGoldBeat ? [255, 224, 130] : [216, 242, 255],
        rgb2: m.isGoldBeat ? [255, 164, 62] : [111, 164, 219],
      };
    }
    if (m.moodStrength <= 0.01) continue;
    sCtx.save();
    sCtx.globalAlpha = m.moodStrength * (isGlade ? 0.22 : 0.18);
    sCtx.fillStyle = '#070a14';
    sCtx.fillRect(-16, -16, 512, 302);
    sCtx.restore();
  }
  return strongest;
}

function renderOctopathSlashParticles(ctx, skillId, t, cx480, cy480, flip = false) {
  const stamps = getSlashStamps();
  const cx = cx480 * 2;
  const cy = cy480 * 2;
  const dirSign = flip ? -1 : 1;
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.lineCap = 'round';

  const emitBurst = (tStart, tEnd, count, seed, baseAng, spread, isGoldHot) => {
    if (t < tStart || t >= tEnd) return;
    for (let i = 0; i < count; i++) {
      const delay = hash01(i, seed + 1.1) * 0.04;
      const age = t - (tStart + delay);
      if (age <= 0) continue;
      const maxLife = Math.min(0.24 + hash01(i, seed + 2.3) * 0.18, tEnd - (tStart + delay) - 0.005);
      if (maxLife <= 0.04 || age >= maxLife) continue;

      const u = age / maxLife;
      const tw = 0.46 + 0.54 * Math.sin(t * (28 + hash01(i, seed + 3.7) * 24) + i * 2.1);
      const tangential = i < count * 0.68;
      const ang = tangential
        ? baseAng + (hash01(i, seed + 4.9) - 0.5) * spread
        : (hash01(i, seed + 5.3) * Math.PI * 2);
      const sp = (tangential ? 210 : 120) + hash01(i, seed + 6.1) * (isGoldHot ? 260 : 210);
      const drag = 2.1 + hash01(i, seed + 7.2) * 1.1;
      const grav = 110 + hash01(i, seed + 8.4) * 100;
      const e = Math.exp(-drag * age);
      const f = (1 - e) / drag;
      const vt = grav / drag;
      const ox = (hash01(i, seed + 9.1) - 0.5) * 32 * dirSign;
      const oy = (hash01(i, seed + 9.7) - 0.5) * 36;
      const vx0 = Math.cos(ang) * sp * dirSign;
      const vy0 = Math.sin(ang) * sp - 28;
      const px = cx + ox + vx0 * f;
      const py = cy + oy + vt * age + (vy0 - vt) * f;
      const vxNow = vx0 * e;
      const vyNow = vt + (vy0 - vt) * e;
      const vLen = Math.hypot(vxNow, vyNow) || 1;
      const ux = vxNow / vLen;
      const uy = vyNow / vLen;

      const isSteel = isGoldHot ? (i % 3 === 1) : (i % 2 === 0);
      const stamp = isSteel ? stamps.sparkSteelHot : (tw > 0.60 && u < 0.55 ? stamps.sparkGoldHot : stamps.sparkAmberSoft);
      const haloSize = (9 + hash01(i, seed + 10.5) * 8) * (0.7 + 0.45 * tw) * (1 - u * 0.35);
      const haloAlpha = (0.46 - u * 0.28) * (0.55 + 0.45 * tw);
      if (haloAlpha > 0.02) {
        ctx.globalAlpha = clamp01(haloAlpha);
        ctx.drawImage(stamp, px - haloSize * 0.5, py - haloSize * 0.5, haloSize, haloSize);
      }

      const coreAlpha = (1 - u * u) * (0.55 + 0.45 * tw);
      if (u < 0.68 && coreAlpha > 0.05) {
        const filLen = (5 + hash01(i, seed + 11.3) * 6) * (1 - u * 0.45);
        ctx.globalAlpha = clamp01(coreAlpha * 0.85);
        ctx.strokeStyle = isSteel ? '#6fa4db' : '#ff8a28';
        ctx.lineWidth = 1.3;
        ctx.beginPath();
        ctx.moveTo(px - ux * filLen, py - uy * filLen);
        ctx.lineTo(px, py);
        ctx.stroke();

        ctx.globalAlpha = clamp01(coreAlpha);
        ctx.strokeStyle = isSteel ? '#dcf4ff' : '#ffd868';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(px - ux * filLen * 0.45, py - uy * filLen * 0.45);
        ctx.lineTo(px, py);
        ctx.stroke();

        ctx.fillStyle = '#fffef0';
        ctx.fillRect(px - 1, py - 1, 2, 2);
      } else if (coreAlpha > 0.05) {
        ctx.globalAlpha = clamp01(coreAlpha);
        ctx.fillStyle = isSteel ? '#dcf4ff' : '#ffd868';
        ctx.fillRect(px - 1, py - 1, 2, 2);
      }
    }
  };

  if (skillId === 'sword-slash') {
    emitBurst(0.14, 0.59, 34, 101, 2.34, 1.10, false);
  } else {
    emitBurst(0.22, 0.54, 18, 203, 2.34, 1.05, false);
    emitBurst(0.56, 0.93, 38, 307, -2.32, 1.25, true);
  }
  ctx.restore();
}

export class Hd2dStage {
  constructor(bgCanvas, fgCanvas, stages, frameCanvas = null, stageFx = null, webglStageFxCanvas = null) {
    this.bgCanvas = bgCanvas;
    this.frameCanvas = frameCanvas;
    this.fgCanvas = fgCanvas;
    this.webglStageFxCanvas = webglStageFxCanvas;
    this.stages = stages;
    this.stageFx = stageFx ?? {};
    this.wide = true;
    this.frctx = frameCanvas ? frameCanvas.getContext('2d') : null;
    this.fctx = fgCanvas ? fgCanvas.getContext('2d') : null;
    this.gl = bgCanvas ? bgCanvas.getContext('webgl', { antialias: true, alpha: false, depth: true }) : null;
    this.fallbackCtx = !this.gl && bgCanvas ? bgCanvas.getContext('2d') : null;
    this.prog = null;
    this.textures = {};
    this.midTex = null;
    this.midCanvas = document.createElement('canvas');
    this.midCanvas.width = 960;
    this.midCanvas.height = 540;
    this.mctx = this.midCanvas.getContext('2d');
    this.mctx.imageSmoothingEnabled = false;
    this.volcanic = 0;
    this.torch = 1;
    this.yaw = 0;
    this.pitch = 0;
    this.horizonY = 140;
    this.layers = { sky: true, far: true, mid: true, rigMotion: true, ground: true, lighting: true, frame: true, effects: true };
    if (this.gl && stages) this.initGL(stages);
  }

  setLayerMask(partial) {
    Object.assign(this.layers, partial);
  }

  getGpuStageFx() {
    if (!this.webglStageFxCanvas) return null;
    if (typeof window !== 'undefined' && window.__CK_FORCE_CPU__ === true) return null;
    if (this._gpuStageFxFailed) return null;
    if (!this._gpuStageFx) {
      try {
        const fw = this.webglStageFxCanvas.width || this.fgCanvas?.width || 960;
        const fh = this.webglStageFxCanvas.height || this.fgCanvas?.height || 540;
        this._gpuStageFx = createGpuStageFx(fw, fh, this.webglStageFxCanvas);
      } catch (err) {
        this._gpuStageFxFailed = true;
        this._gpuStageFx = null;
      }
    }
    return this._gpuStageFx;
  }

  beginGpuStageFx() {
    const gpuFx = this.getGpuStageFx();
    if (!gpuFx || !this.fgCanvas) return;
    gpuFx.beginFrame(this.fgCanvas.width, this.fgCanvas.height);
  }

  flushGpuStageFx() {
    const gpuFx = this.getGpuStageFx();
    if (gpuFx) gpuFx.presentTo(this.fctx);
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
    this.quadBuf = buf;
    this.prog2dHandle = prog;
    this.prog2dPosLoc = loc;

    const names = [
      'u_sky', 'u_far', 'u_mid', 'u_ground', 'u_norm',
      'u_res', 'u_time', 'u_yaw', 'u_pitch', 'u_horizon', 'u_camZoom', 'u_camPan',
      'u_showSky', 'u_showFar', 'u_showMid', 'u_showGround', 'u_showLight',
      'u_b1', 'u_b2', 'u_hasBraziers', 'u_torch', 'u_volcanic', 'u_dapple', 'u_puddle', 'u_crystals',
      'u_farHazeCol', 'u_farHazeStr', 'u_mistCol', 'u_mistStr', 'u_seamAO',
      'u_rayCol', 'u_rayStr', 'u_rayAng', 'u_keyCol', 'u_keyDir', 'u_vigStr', 'u_dim',
      'u_fl0', 'u_fc0', 'u_fl1', 'u_fc1', 'u_fl2', 'u_fc2',
      'u_fl3', 'u_fc3', 'u_fl4', 'u_fc4', 'u_fl5', 'u_fc5',
    ];
    this.prog = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(prog, n)]));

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

    this._makeTex = makeTex;
    for (const [id, st] of Object.entries(stages)) {
      if (st?.sky && st?.bg_far && st?.ground && st?.ground_normal) {
        this.textures[id] = {
          sky: makeTex(st.sky, true),
          far: makeTex(st.bg_far, true),
          ground: makeTex(st.ground, true),
          norm: makeTex(st.ground_normal, true),
        };
      }
    }
    this.midTex = makeTex(this.midCanvas, true);
    this.init3DGL(stages, compile, makeTex);
  }

  init3DGL(stages, compile, makeTex) {
    const gl = this.gl;
    this.hasDeriv3d = Boolean(gl.getExtension('OES_standard_derivatives'));
    const vs3 = compile(gl.VERTEX_SHADER, VS_3D_SRC);
    const fs3Src = (this.hasDeriv3d ? '#extension GL_OES_standard_derivatives : enable\n' : '') + FS_3D_SRC;
    const fs3 = compile(gl.FRAGMENT_SHADER, fs3Src);
    if (!vs3 || !fs3) return;

    const p3 = gl.createProgram();
    gl.attachShader(p3, vs3);
    gl.attachShader(p3, fs3);
    gl.linkProgram(p3);
    if (!gl.getProgramParameter(p3, gl.LINK_STATUS)) return;

    const uNames = [
      'u_mvp', 'u_map', 'u_normMap', 'u_hasNorm', 'u_time', 'u_fx', 'u_mode', 'u_dim', 'u_theme', 'u_texSize',
      'u_viewport', 'u_camPan', 'u_camPos', 'u_lanL', 'u_lanR', 'u_crysL', 'u_crysR',
      'u_fl0', 'u_fc0', 'u_fl1', 'u_fc1', 'u_fl2', 'u_fc2',
      'u_fl3', 'u_fc3', 'u_fl4', 'u_fc4', 'u_fl5', 'u_fc5',
    ];
    this.prog3d = {
      handle: p3,
      a_pos3: gl.getAttribLocation(p3, 'a_pos3'),
      a_uv3: gl.getAttribLocation(p3, 'a_uv3'),
      ...Object.fromEntries(uNames.map((n) => [n, gl.getUniformLocation(p3, n)])),
    };
    this.quad3dBuf = gl.createBuffer();

    const makeTex3D = (img, premultiply = false) => {
      const tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, tex);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      if (premultiply) gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
      if (img) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img);
      if (premultiply) gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
      return tex;
    };

    this.textures3d = {};
    this._makeTex = makeTex;
    this._makeTex3D = makeTex3D;
    for (const [id, st] of Object.entries(stages)) {
      const cfg = st?.rig?.hd2d3d;
      if (!cfg?.layers?.length || !st?.parts) continue;
      const map = {};
      for (const layer of cfg.layers) {
        const img = st.parts[layer.part];
        if (!img) continue;
        const normImg = layer.normal ? st.parts[layer.normal] : null;
        const isCutout = layer.kind !== 'floor' && layer.mode !== 0;
        map[layer.part] = {
          tex: makeTex3D(img, isCutout),
          normTex: normImg ? makeTex3D(normImg, false) : null,
          w: img.naturalWidth || img.width || 192,
          h: img.naturalHeight || img.height || 192,
        };
      }
      if (Object.keys(map).length === cfg.layers.length) {
        this.textures3d[id] = map;
      }
    }
  }

  draw3DStage(stageId, cfg, realNow, floorLights, bgDim, cam, reduceMotion = false) {
    const gl = this.gl;
    const p3 = this.prog3d;
    const texMap = this.textures3d?.[stageId];
    if (!gl || !p3 || !texMap) return false;

    const camPanX = cam?.panX ?? 0;
    const camPanY = cam?.panY ?? 0;
    const fov = cfg.fov ?? 22;
    const basePos = cfg.camPos ?? [0, 4.9, 16.0];
    const baseLook = cfg.camLook ?? [0, 1.15, -2.0];
    const battleZ = cfg.battleZ ?? 0.0;

    // Compute exact camera basis at rest so panX & panY lock 1:1 to the battle floor plane (ZERO foot skating!)
    let fx = baseLook[0] - basePos[0];
    let fy = baseLook[1] - basePos[1];
    let fz = baseLook[2] - basePos[2];
    const fLen = Math.hypot(fx, fy, fz) || 1;
    fx /= fLen; fy /= fLen; fz /= fLen;
    // Right = normalize(F x (0, 1, 0)) = (-fz, 0, fx)
    let rx = -fz, ry = 0, rz = fx;
    const rLen = Math.hypot(rx, ry, rz) || 1;
    rx /= rLen; ry /= rLen; rz /= rLen;
    // Up = R x F
    const ux = ry * fz - rz * fy;
    const uy = rz * fx - rx * fz;
    const uz = rx * fy - ry * fx;

    // Distance along camera forward axis to the battle-lane center [0, 0, battleZ]
    const dBattle = Math.max(4.0, (0 - basePos[0]) * fx + (0 - basePos[1]) * fy + (battleZ - basePos[2]) * fz);
    const worldPerPx = (2 * dBattle * Math.tan((fov * Math.PI) / 360)) / 270;
    const truckX = camPanX * worldPerPx;
    const truckY = -camPanY * worldPerPx;

    // Gentle Octopath 3D breathing parallax pivoted strictly on the battle lane (z = battleZ) -> 0 foot drift!
    const swayAmpX = reduceMotion ? 0 : (cfg.swayX ?? 0.24);
    const swayAmpY = reduceMotion ? 0 : (cfg.swayY ?? 0.05);
    const swayX = swayAmpX * Math.sin(realNow * 0.42);
    const swayY = swayAmpY * Math.cos(realNow * 0.31);
    const lookRatio = (baseLook[2] - battleZ) / Math.max(1.0, basePos[2] - battleZ);

    const eye = [
      basePos[0] + truckX * rx + truckY * ux + swayX,
      basePos[1] + truckX * ry + truckY * uy + swayY,
      basePos[2] + truckX * rz + truckY * uz,
    ];
    const look = [
      baseLook[0] + truckX * rx + truckY * ux + swayX * lookRatio,
      baseLook[1] + truckX * ry + truckY * uy + swayY * lookRatio,
      baseLook[2] + truckX * rz + truckY * uz,
    ];

    const proj = mat4Perspective(fov, 16 / 9, 0.1, 140);
    const view = mat4LookAt(eye, look);
    const mvp = mat4Mul(proj, view);
    this._last3DMvp = mvp;

    // Render directly to full 960x540 HD-2D canvas with sharp-bilinear pixel-art AA + 4-tap anisotropic floor AA
    const vw = this.bgCanvas.width;
    const vh = this.bgCanvas.height;
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, vw, vh);
    const bgc = cfg.bgColor ?? [0.02, 0.03, 0.06];
    gl.clearColor(bgc[0], bgc[1], bgc[2], 1.0);
    gl.depthMask(true);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);

    gl.useProgram(p3.handle);
    gl.uniformMatrix4fv(p3.u_mvp, false, mvp);
    gl.uniform1f(p3.u_time, realNow);
    gl.uniform1f(p3.u_fx, this.layers.effects ? 1.0 : 0.0);
    gl.uniform1f(p3.u_dim, bgDim);
    gl.uniform1f(p3.u_theme, cfg.lighting === 'sentinel_ruins' ? 4.0 : cfg.lighting === 'mire' ? 3.0 : (cfg.lighting === 'woodlands' || cfg.lighting === 'ruins') ? 2.0 : cfg.lighting === 'passage' ? 1.0 : 0.0);
    gl.uniform2f(p3.u_viewport, vw, vh);
    gl.uniform2f(p3.u_camPan, camPanX / 480, camPanY / 270);
    gl.uniform3f(p3.u_camPos, eye[0], eye[1], eye[2]);

    const lights = cfg.lights ?? {};
    const lanL = lights.lanternL ?? [-4.05, 2.35, -3.4];
    const lanR = lights.lanternR ?? [4.05, 2.25, -3.1];
    const crysL = lights.crystalL ?? [-2.45, 2.45, -5.6];
    const crysR = lights.crystalR ?? [6.35, 2.45, -5.4];
    gl.uniform3f(p3.u_lanL, lanL[0], lanL[1], lanL[2]);
    gl.uniform3f(p3.u_lanR, lanR[0], lanR[1], lanR[2]);
    gl.uniform3f(p3.u_crysL, crysL[0], crysL[1], crysL[2]);
    gl.uniform3f(p3.u_crysR, crysR[0], crysR[1], crysR[2]);

    const flKeys = [
      [p3.u_fl0, p3.u_fc0], [p3.u_fl1, p3.u_fc1], [p3.u_fl2, p3.u_fc2],
      [p3.u_fl3, p3.u_fc3], [p3.u_fl4, p3.u_fc4], [p3.u_fl5, p3.u_fc5],
    ];
    for (let i = 0; i < 6; i++) {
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

    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad3dBuf);
    gl.enableVertexAttribArray(p3.a_pos3);
    gl.enableVertexAttribArray(p3.a_uv3);
    gl.vertexAttribPointer(p3.a_pos3, 3, gl.FLOAT, false, 20, 0);
    gl.vertexAttribPointer(p3.a_uv3, 2, gl.FLOAT, false, 20, 12);

    gl.uniform1i(p3.u_map, 0);
    gl.uniform1i(p3.u_normMap, 1);

    // Order passes strictly back-to-front with floor depth write so AA alpha cutouts never clip or darken edges
    let floorBackZ = -4.25;
    for (const layer of cfg.layers) {
      if (layer.kind === 'floor') {
        floorBackZ = Math.min(floorBackZ, layer.pos[2] - layer.size[1] * 0.5);
      }
    }
    const backdrops = [];
    const backProps = [];
    const floors = [];
    const frontProps = [];
    for (const layer of cfg.layers) {
      if (layer.mode === 0) backdrops.push(layer);
      else if (layer.kind === 'floor') floors.push(layer);
      else if (layer.pos[2] <= floorBackZ + 0.05) backProps.push(layer);
      else frontProps.push(layer);
    }
    backProps.sort((a, b) => a.pos[2] - b.pos[2]);
    frontProps.sort((a, b) => a.pos[2] - b.pos[2]);

    const drawLayer = (layer) => {
      if (layer.mode === 0 && !this.layers.sky && !this.layers.far) return;
      if (layer.mode === 5 && !this.layers.ground) return;
      if ((layer.mode >= 1 && layer.mode <= 4 || layer.mode === 6) && !this.layers.mid) return;

      const tRec = texMap[layer.part];
      if (!tRec) return;
      const [px, py, pz] = layer.pos;
      const [sw, sh] = layer.size;
      const hw = sw * 0.5;
      const hh = sh * 0.5;

      let verts;
      if (layer.kind === 'floor') {
        verts = new Float32Array([
          px - hw, py, pz - hh, 0, 0,
          px + hw, py, pz - hh, 1, 0,
          px - hw, py, pz + hh, 0, 1,
          px - hw, py, pz + hh, 0, 1,
          px + hw, py, pz - hh, 1, 0,
          px + hw, py, pz + hh, 1, 1,
        ]);
      } else {
        verts = new Float32Array([
          px - hw, py + hh, pz, 0, 0,
          px + hw, py + hh, pz, 1, 0,
          px - hw, py - hh, pz, 0, 1,
          px - hw, py - hh, pz, 0, 1,
          px + hw, py + hh, pz, 1, 0,
          px + hw, py - hh, pz, 1, 1,
        ]);
      }

      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, tRec.tex);
      if (tRec.normTex) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, tRec.normTex);
        gl.uniform1f(p3.u_hasNorm, 1.0);
      } else {
        gl.uniform1f(p3.u_hasNorm, 0.0);
      }
      gl.uniform1f(p3.u_mode, layer.mode);
      gl.uniform2f(p3.u_texSize, tRec.w, tRec.h);
      gl.bufferData(gl.ARRAY_BUFFER, verts, gl.STREAM_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, 6);
    };

    // Pass 1: Opaque far chasm backdrop
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    for (const l of backdrops) drawLayer(l);

    // Pass 2: Distant props behind the floor edge (bridge, amethyst & cyan crystal cliffs)
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for (const l of backProps) drawLayer(l);

    // Pass 3: Opaque tilted 3D mine floor (writes depth so foreground props clip cleanly at contact!)
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    for (const l of floors) drawLayer(l);

    // Pass 4: Standing mid/foreground props (tunnel, hoist, ore minecart)
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    for (const l of frontProps) drawLayer(l);

    // Restore default 2.5D WebGL state for other stages
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.disable(gl.DEPTH_TEST);
    gl.disableVertexAttribArray(p3.a_uv3);
    gl.useProgram(this.prog2dHandle);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quadBuf);
    gl.enableVertexAttribArray(this.prog2dPosLoc);
    gl.vertexAttribPointer(this.prog2dPosLoc, 2, gl.FLOAT, false, 0, 0);
    return true;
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
    const isForest = stageId === 'woodlands' || stageId === 'ruins';
    const isSentinel = stageId === 'sentinel_ruins';
    const isSanctum = stageId === 'citadel_sanctum';
    const isMire = stageId === 'mire';
    const isCaverns = stageId === 'caverns';
    const isPassage = stageId === 'passage';
    const count = isForest ? 24 : isSentinel ? 24 : isSanctum ? 26 : isMire ? 22 : (isCaverns || isPassage) ? 24 : 16;
    const gpuFx = this.getGpuStageFx();
    if (!gpuFx) {
      fctx.save();
      this.applyCamTransform(fctx, fw, fh, cam);
      fctx.globalCompositeOperation = 'lighter';
    }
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
      } else if (isSentinel) {
        // Soft green-gold skylight dust motes & faint warm brazier embers
        const isEmber = i % 4 === 0;
        if (isEmber) {
          const span = 180;
          const speed = 9 + r3 * 13;
          wy = 195 - (((r2 * span + t * speed) % span) + span) % span;
          wx = (i % 2 === 0 ? 105 : 375) + (r1 - 0.5) * 65 + Math.sin(t * (1.2 + r3) + i * 2.2) * 7;
          const fade = Math.sin(Math.max(0, Math.min(1, (195 - wy) / span)) * Math.PI);
          rgb = '255, 168, 72';
          rad = 3.0 + r3 * 2.0;
          alpha = 0.22 * fade;
        } else {
          wx = ((r1 * 480 + t * (2.2 + r3 * 3.2) + Math.sin(t * (0.5 + r2 * 0.4) + i * 2.1) * 8) % 500 + 500) % 500 - 10;
          wy = 22 + r2 * 212 + Math.cos(t * (0.55 + r3 * 0.4) + i * 1.9) * 6;
          const twinkle = 0.35 + 0.65 * Math.sin(t * (1.4 + r3 * 1.5) + i * 2.9);
          rgb = i % 3 === 0 ? '186, 240, 178' : '236, 232, 168';
          rad = 3.4 + r3 * 2.4;
          alpha = 0.16 * twinkle;
        }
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
      } else if (isPassage || isSentinel) {
        // Subtle rising warm torch embers & faint cave dust motes
        const isEmber = i % 3 === 0;
        if (isEmber) {
          const span = 220;
          const speed = 10 + r3 * 16;
          wy = 235 - (((r2 * span + t * speed) % span) + span) % span;
          wx = (i % 2 === 0 ? 110 : 370) + (r1 - 0.5) * 90 + Math.sin(t * (1.3 + r3) + i * 2.2) * 8;
          const fade = Math.sin(Math.max(0, Math.min(1, (235 - wy) / span)) * Math.PI);
          rgb = '255, 162, 68';
          rad = 3.2 + r3 * 2.2;
          alpha = 0.26 * fade;
        } else {
          wx = ((r1 * 480 + t * (1.6 + r3 * 2.4) + Math.sin(t * (0.5 + r2 * 0.5) + i * 2.1) * 6) % 500 + 500) % 500 - 10;
          wy = 28 + r2 * 212 + Math.cos(t * (0.45 + r3 * 0.4) + i * 1.9) * 5;
          const twinkle = 0.30 + 0.70 * Math.sin(t * (1.2 + r3 * 1.4) + i * 2.9);
          rgb = '218, 198, 172';
          rad = 3.0 + r3 * 2.0;
          alpha = 0.11 * twinkle;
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
      if (gpuFx) {
        const [rr, gg, bb] = rgb.split(',').map((v) => Number(v.trim()) / 255);
        gpuFx.pushRadialGlow({
          cx: sx, cy: sy, rx: rad * 2, ry: rad * 2,
          r0: 1, g0: 1, b0: 1, a0: alpha * 1.15,
          r1: rr, g1: gg, b1: bb, a1: alpha * 0.78,
          midStop: 0.28,
          cam,
        });
      } else {
        const g = fctx.createRadialGradient(sx, sy, 0, sx, sy, rad * 2);
        g.addColorStop(0, `rgba(255, 255, 255, ${(alpha * 1.15).toFixed(3)})`);
        g.addColorStop(0.28, `rgba(${rgb}, ${(alpha * 0.78).toFixed(3)})`);
        g.addColorStop(1, `rgba(${rgb}, 0)`);
        fctx.fillStyle = g;
        fctx.fillRect(sx - rad * 2, sy - rad * 2, rad * 4, rad * 4);
      }
    }
    if (!gpuFx) fctx.restore();
  }

  ensureStageTextures(stageId) {
    if (!this.gl || !this._makeTex) return;
    const st = this.stages?.[stageId];
    if (!st) return;
    if (!this.textures[stageId] && st.sky && st.bg_far && st.ground && st.ground_normal) {
      this.textures[stageId] = {
        sky: this._makeTex(st.sky, true),
        far: this._makeTex(st.bg_far, true),
        ground: this._makeTex(st.ground, true),
        norm: this._makeTex(st.ground_normal, true),
      };
    }
    const cfg = st.rig?.hd2d3d;
    if (this.prog3d && this.textures3d && !this.textures3d[stageId] && cfg?.layers?.length && st.parts) {
      const make3 = this._makeTex3D || ((im) => this._makeTex(im, false));
      const map = {};
      for (const layer of cfg.layers) {
        const img = st.parts[layer.part];
        if (!img) continue;
        const normImg = layer.normal ? st.parts[layer.normal] : null;
        const isCutout = layer.kind !== 'floor' && layer.mode !== 0;
        map[layer.part] = {
          tex: make3(img, isCutout),
          normTex: normImg ? make3(normImg, false) : null,
          w: img.naturalWidth || img.width || 192,
          h: img.naturalHeight || img.height || 192,
        };
      }
      if (Object.keys(map).length === cfg.layers.length) {
        this.textures3d[stageId] = map;
      }
    }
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
    this.ensureStageTextures(stageId);

    this.horizonY = manifest.horizonY ?? 140;
    const isForest = stageId === 'woodlands' || stageId === 'ruins';
    const isSanctum = stageId === 'citadel_sanctum';
    const enraged = battle.enemies?.some((e) => e.enraged && e.hp > 0);
    const targetVolc = isForest ? 0.0 : isSanctum ? (enraged ? 1.15 : L.volcanicBase) : round === 2 ? 0.18 : L.volcanicBase;
    const targetTorch = isForest ? 0.0 : isSanctum ? (enraged ? 1.35 : Math.min(1.18, L.torchBase)) : round === 2 ? 1.12 : L.torchBase;
    const nowPerf = performance.now() * 0.001;
    const lightDt = this._lastDrawPerf === undefined ? (1 / 60) : Math.min(0.05, Math.max(0.0005, nowPerf - this._lastDrawPerf));
    this._lastDrawPerf = nowPerf;
    const lightAlpha = 1 - Math.exp(-lightDt * 5.0);
    this.volcanic += (targetVolc - this.volcanic) * lightAlpha;
    this.torch += (targetTorch - this.torch) * lightAlpha;
    const camZoom = cam?.zoom ?? 1;
    const camPanX = cam?.panX ?? 0;
    const camPanY = cam?.panY ?? 0;
    const is3DStage = Boolean(rig?.hd2d3d && this.prog3d && this.textures3d?.[stageId]);
    // Tie 2.5D parallax gently to camera pan (keep steady zero-yaw on true 3D multi-layer stages!)
    this.yaw = (reduceMotion || is3DStage) ? 0 : Math.sin(realNow * 0.34) * 0.011 + (camPanX / 480) * 0.22;
    this.pitch = (reduceMotion || is3DStage) ? 0 : Math.cos(realNow * 0.26) * 0.003 + (camPanY / 270) * 0.12;

    const animateRig = !reduceMotion && this.layers.rigMotion;
    const bloomQueue = [];

    if (is3DStage) {
      this.draw3DStage(stageId, rig.hd2d3d, realNow, floorLights, bgDim, cam, reduceMotion);
    } else {
    // 0. Render 120fps Mob-Style Midground Rig + behind_mid & mid PixelFX onto 960x540 crisp midCanvas
    // Dirty-check static / frame-stepped midCanvas so idle frames skip 960x540 clear+draw+WebGL upload!
    const hasMidRigAnim = Boolean(this.layers.mid && rig?.midRig && st.parts && animateRig);
    let midDirty = hasMidRigAnim;
    let midKey = null;
    if (!hasMidRigAnim) {
      let fxSig = '';
      if (this.layers.effects && rig?.pixelfx) {
        for (let i = 0; i < rig.pixelfx.length; i++) {
          const em = rig.pixelfx[i];
          if (em.layer !== 'behind_mid' && em.layer !== 'mid') continue;
          const sh = this.stageFx[em.effect];
          if (!sh) continue;
          const fr = samplePixelFxFrame(sh, realNow, em.phase ?? 0);
          fxSig += `|${i}:${fr.x},${fr.y}`;
          if (em.bloom) bloomQueue.push({ sheet: sh, frame: fr, em, depth: 0.45 });
        }
      }
      midKey = `${stageId}|${this.layers.mid ? 1 : 0}|${this.layers.effects ? 1 : 0}${fxSig}`;
      midDirty = midKey !== this._lastMidKey;
    }

    if (midDirty) {
      const mctx = this.mctx;
      mctx.setTransform(1, 0, 0, 1, 0, 0);
      mctx.clearRect(0, 0, 960, 540);

      if (this.layers.effects && rig?.pixelfx) {
        for (const em of rig.pixelfx) {
          if (em.layer !== 'behind_mid') continue;
          const sh = this.stageFx[em.effect];
          if (!sh) continue;
          const fr = drawPixelFx(mctx, sh, realNow, em, 2);
          if (hasMidRigAnim && em.bloom) bloomQueue.push({ sheet: sh, frame: fr, em, depth: 0.45 });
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
          if (hasMidRigAnim && em.bloom) bloomQueue.push({ sheet: sh, frame: fr, em, depth: 0.45 });
        }
      }
      this._lastMidKey = hasMidRigAnim ? null : midKey;
    }

    const hasBraziers = Array.isArray(L.braziers) && L.braziers.length >= 2;
    const horizonUV = this.horizonY / 270;

    if (this.gl && this.prog && this.textures[stageId] && this.midTex) {
      const gl = this.gl;
      const tex = this.textures[stageId];
      gl.viewport(0, 0, this.bgCanvas.width, this.bgCanvas.height);

      if (midDirty) {
        gl.bindTexture(gl.TEXTURE_2D, this.midTex);
        gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.midCanvas);
      }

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
      gl.uniform1f(this.prog.u_crystals, stageId === 'caverns' ? 1 : 0);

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
        [this.prog.u_fl3, this.prog.u_fc3],
        [this.prog.u_fl4, this.prog.u_fc4],
        [this.prog.u_fl5, this.prog.u_fc5],
      ];
      for (let i = 0; i < 6; i++) {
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
      if (this.layers.sky && st.sky) fctx2.drawImage(st.sky, 0, 0, bw, bh);
      if (this.layers.far && st.bg_far) fctx2.drawImage(st.bg_far, 0, 0, bw, bh);
      if (this.layers.mid) fctx2.drawImage(this.midCanvas, 0, 0, bw, bh);
      if (this.layers.ground && st.ground) fctx2.drawImage(st.ground, 0, 0, bw, bh);
      fctx2.restore();
    }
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
      const gpuFx = this.getGpuStageFx();
      if (this.webglStageFxCanvas) {
        const hideGpuFx = !gpuFx || !this.layers.effects || !this.layers.lighting;
        this.webglStageFxCanvas.hidden = hideGpuFx;
        if (!gpuFx && this._gpuStageFx) {
          this._gpuStageFx.beginFrame(this.webglStageFxCanvas.width || fw, this.webglStageFxCanvas.height || fh);
        }
      }
      gpuFx?.beginFrame(fw, fh);
      if (!this.layers.effects || !this.layers.lighting) return;

      if (bloomQueue.length) {
        if (!gpuFx) {
          fctx.save();
          this.applyCamTransform(fctx, fw, fh, cam);
          fctx.globalCompositeOperation = 'lighter';
        }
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
          const gy = screenY - (isBrazier ? 26 : isLantern ? 8 : 0);
          const rOuter = isBrazier ? 112 : isLantern ? 54 : 74;
          const rInner = isBrazier ? 38 : isLantern ? 18 : 26;
          // Soft outer atmospheric halo (controlled amber/gold — zero white rectangular pillar blowout!)
          const outerA = Math.min(isBrazier ? 0.24 : 0.22, pwr * 0.28);
          const innerA = Math.min(isBrazier ? 0.28 : 0.24, pwr * 0.34);
          if (gpuFx) {
            gpuFx.pushRadialGlow({
              cx: screenX, cy: gy, rx: rOuter, ry: rOuter,
              r0: rr, g0: gg, b0: bb, a0: outerA,
              r1: rr, g1: gg, b1: bb, a1: outerA * 0.42,
              midStop: 0.45,
              cam,
            });
            gpuFx.pushRadialGlow({
              cx: screenX, cy: gy + (isBrazier ? 8 : 0), rx: rInner, ry: rInner,
              r0: 1, g0: 224 / 255, b0: 152 / 255, a0: innerA,
              r1: rr, g1: gg, b1: bb, a1: innerA * 0.45,
              midStop: 0.5,
              cam,
            });
          } else {
            const rgb = `${Math.round(rr * 255)}, ${Math.round(gg * 255)}, ${Math.round(bb * 255)}`;
            const gOuter = fctx.createRadialGradient(screenX, gy, 0, screenX, gy, rOuter);
            gOuter.addColorStop(0, `rgba(${rgb}, ${outerA.toFixed(3)})`);
            gOuter.addColorStop(0.45, `rgba(${rgb}, ${(outerA * 0.42).toFixed(3)})`);
            gOuter.addColorStop(1, `rgba(${rgb}, 0)`);
            fctx.fillStyle = gOuter;
            fctx.fillRect(screenX - rOuter, gy - rOuter, rOuter * 2, rOuter * 2);
            // Tight warm flame heart
            const gInner = fctx.createRadialGradient(screenX, gy + (isBrazier ? 8 : 0), 0, screenX, gy + (isBrazier ? 8 : 0), rInner);
            gInner.addColorStop(0, `rgba(255, 224, 152, ${innerA.toFixed(3)})`);
            gInner.addColorStop(0.5, `rgba(${rgb}, ${(innerA * 0.45).toFixed(3)})`);
            gInner.addColorStop(1, `rgba(${rgb}, 0)`);
            fctx.fillStyle = gInner;
            fctx.fillRect(screenX - rInner, gy - rInner + 8, rInner * 2, rInner * 2);
          }
        }
        if (!gpuFx) fctx.restore();
      }

      if (stageId === 'caverns' || stageId === 'passage' || ((stageId === 'woodlands' || stageId === 'ruins' || stageId === 'mire' || stageId === 'sentinel_ruins') && is3DStage)) {
        const isPassage = stageId === 'passage';
        const isWoodlands = stageId === 'woodlands' || stageId === 'ruins';
        const isMire = stageId === 'mire';
        const isSentinel = stageId === 'sentinel_ruins';
        const dimMul = Math.max(0.25, 1 - bgDim * 0.65);
        const flickL = reduceMotion ? 1 : (0.88 + 0.12 * Math.sin(realNow * 7.8 + Math.sin(realNow * 14.5)));
        const flickR = reduceMotion ? 1 : (0.88 + 0.12 * Math.cos(realNow * 7.1 + Math.sin(realNow * 13.0)));
        const pCrys = reduceMotion ? 1 : (0.90 + 0.10 * Math.sin(realNow * 2.3));
        const cCrys = reduceMotion ? 1 : (0.90 + 0.10 * Math.cos(realNow * 2.1));
        const rayDrift = reduceMotion ? 0 : Math.sin(realNow * 0.55) * 9;

        const glow = (gx, gy, rad, r0, g0, b0, a0, r1, g1, b1, a1, camArg) => {
          if (gpuFx) {
            gpuFx.pushRadialGlow({
              cx: gx, cy: gy, rx: rad, ry: rad,
              r0: r0 / 255, g0: g0 / 255, b0: b0 / 255, a0,
              r1: r1 / 255, g1: g1 / 255, b1: b1 / 255, a1,
              midStop: 0.45,
              cam: camArg,
            });
            return;
          }
          const g = fctx.createRadialGradient(gx, gy, 3, gx, gy, rad);
          g.addColorStop(0, `rgba(${r0}, ${g0}, ${b0}, ${a0.toFixed(3)})`);
          g.addColorStop(0.45, `rgba(${r1}, ${g1}, ${b1}, ${a1.toFixed(3)})`);
          g.addColorStop(1, 'rgba(0,0,0,0)');
          fctx.fillStyle = g;
          fctx.fillRect(gx - rad, gy - rad, rad * 2, rad * 2);
        };

        fctx.save();
        fctx.globalCompositeOperation = 'lighter';

        let lanLPt, lanRPt, crysLPt, crysRPt, skyTopX;
        const glowCam = (is3DStage && this._last3DMvp) ? null : cam;
        if (is3DStage && this._last3DMvp) {
          // Exact 3D MVP projection: every glow halo & god-ray stays physically welded to its 3D prop!
          const lights = rig.hd2d3d.lights ?? {};
          lanLPt = project3DToScreen(this._last3DMvp, lights.lanternL ?? [-4.05, 2.35, -3.4], fw, fh);
          lanRPt = project3DToScreen(this._last3DMvp, lights.lanternR ?? [4.05, 2.25, -3.1], fw, fh);
          crysLPt = project3DToScreen(this._last3DMvp, lights.crystalL ?? [-2.45, 2.45, -5.6], fw, fh);
          crysRPt = project3DToScreen(this._last3DMvp, lights.crystalR ?? [6.35, 2.45, -5.4], fw, fh);
          skyTopX = project3DToScreen(this._last3DMvp, lights.skylight ?? [0.15, 5.2, -11.0], fw, fh)[0];
        } else {
          this.applyCamTransform(fctx, fw, fh, cam);
          const midDisp = 0.45 - 0.58;
          const shiftX = -this.yaw * midDisp * fw;
          const shiftY = -this.pitch * midDisp * 0.42 * fh;
          const b1 = Array.isArray(L.braziers) && L.braziers[0] ? L.braziers[0] : [0.2224, 0.3091];
          const b2 = Array.isArray(L.braziers) && L.braziers[1] ? L.braziers[1] : [0.7812, 0.3236];
          lanLPt = [b1[0] * fw + shiftX, b1[1] * fh + shiftY];
          lanRPt = [b2[0] * fw + shiftX, b2[1] * fh + shiftY];
          crysLPt = [0.350 * fw + shiftX, 0.320 * fh + shiftY];
          crysRPt = [0.945 * fw + shiftX, 0.325 * fh + shiftY];
          skyTopX = 480 + shiftX * 0.5;
        }

        // 1. Multi-shaft Octopath volumetric Tyndall god-rays (Caverns cyan fissure; Woodlands golden diagonal sunbeams!)
        if (!isPassage) {
          const shafts = stageId === 'ruins' ? [
            { off: -42, topW: 54, botW: 122, slant: 138, a: 0.14 },
            { off: 34,  topW: 78, botW: 168, slant: 162, a: 0.18 },
            { off: 112, topW: 48, botW: 104, slant: 126, a: 0.12 },
          ] : isWoodlands ? [
            { off: -36, topW: 54, botW: 118, slant: -124, a: 0.14 },
            { off: 38,  topW: 78, botW: 164, slant: -148, a: 0.18 },
            { off: 116, topW: 48, botW: 102, slant: -116, a: 0.12 },
          ] : [
            { off: -54, topW: 48, botW: 96, slant: -18, a: 0.13 },
            { off: 4,   topW: 72, botW: 146, slant: 6,  a: 0.17 },
            { off: 64,  topW: 44, botW: 88, slant: 24,  a: 0.11 },
          ];
          for (let si = 0; si < shafts.length; si++) {
            const sh = shafts[si];
            const drift = rayDrift * (si === 1 ? 1.0 : si === 0 ? 0.7 : -0.8);
            const xTop = skyTopX + sh.off + drift;
            const xBot = xTop + sh.slant - drift * 0.4;
            const breath = reduceMotion ? 1 : (0.88 + 0.12 * Math.sin(realNow * (0.75 + si * 0.22) + si * 1.9));
            const a0 = sh.a * breath * dimMul;
            const grad = fctx.createLinearGradient(xTop, 0, xBot, 455);
            if (isWoodlands) {
              grad.addColorStop(0, `rgba(255, 236, 168, ${a0.toFixed(3)})`);
              grad.addColorStop(0.45, `rgba(246, 206, 112, ${(a0 * 0.54).toFixed(3)})`);
              grad.addColorStop(1, 'rgba(196, 162, 74, 0)');
            } else if (isSentinel) {
              grad.addColorStop(0, `rgba(218, 246, 174, ${(a0 * 0.85).toFixed(3)})`);
              grad.addColorStop(0.45, `rgba(176, 218, 134, ${(a0 * 0.45).toFixed(3)})`);
              grad.addColorStop(1, 'rgba(128, 176, 98, 0)');
            } else {
              grad.addColorStop(0, `rgba(176, 236, 255, ${a0.toFixed(3)})`);
              grad.addColorStop(0.45, `rgba(112, 206, 248, ${(a0 * 0.56).toFixed(3)})`);
              grad.addColorStop(1, 'rgba(56, 144, 212, 0)');
            }
            fctx.fillStyle = grad;
            fctx.beginPath();
            fctx.moveTo(xTop - sh.topW * 0.5, 0);
            fctx.lineTo(xTop + sh.topW * 0.5, 0);
            fctx.lineTo(xBot + sh.botW * 0.5, 455);
            fctx.lineTo(xBot - sh.botW * 0.5, 455);
            fctx.closePath();
            fctx.fill();
          }
        }

        // 2. Octopath 3-tier warm firelight bloom on torches (Passage / Sentinel Ruins) & oil lanterns (Caverns)
        if (!isWoodlands && !isMire) {
          const paintLanternBloom = (pt, fl, scale = 1.0) => {
            if (isPassage || isSentinel) {
              glow(pt[0], pt[1], 88 * fl * scale, 255, 120, 28, 0.12 * fl * dimMul, 204, 74, 14, 0.030 * fl * dimMul, glowCam);
              glow(pt[0], pt[1], 40 * fl * scale, 255, 180, 68, 0.24 * fl * dimMul, 255, 118, 24, 0.080 * fl * dimMul, glowCam);
              glow(pt[0], pt[1], 14 * fl * scale, 255, 236, 182, 0.34 * fl * dimMul, 255, 192, 92, 0.120 * fl * dimMul, glowCam);
            } else {
              glow(pt[0], pt[1], 188 * fl, 255, 128, 32, 0.18 * fl * dimMul, 204, 74, 14, 0.055 * fl * dimMul, glowCam);
              glow(pt[0], pt[1], 88 * fl,  255, 192, 82, 0.44 * fl * dimMul, 255, 122, 26, 0.16 * fl * dimMul, glowCam);
              glow(pt[0], pt[1], 28 * fl,  255, 244, 204, 0.58 * fl * dimMul, 255, 202, 102, 0.22 * fl * dimMul, glowCam);
            }
          };
          paintLanternBloom(lanLPt, flickL);
          paintLanternBloom(lanRPt, flickR);
          if (isSentinel) {
            paintLanternBloom(crysLPt, flickR, 0.72);
            paintLanternBloom(crysRPt, flickL, 0.72);
          }
        }

        // 3. Octopath 2-tier atmospheric radiance on amethyst & ice-cyan crystals (Caverns only)
        if (!isPassage && !isWoodlands && !isMire && !isSentinel) {
          glow(crysLPt[0], crysLPt[1], 210, 164, 62, 255, 0.16 * pCrys * dimMul, 104, 30, 198, 0.05 * pCrys * dimMul, glowCam);
          glow(crysLPt[0], crysLPt[1], 92,  228, 132, 255, 0.28 * pCrys * dimMul, 154, 54, 240, 0.10 * pCrys * dimMul, glowCam);
          glow(crysRPt[0], crysRPt[1], 210, 52, 214, 255, 0.16 * cCrys * dimMul, 24, 136, 214, 0.05 * cCrys * dimMul, glowCam);
          glow(crysRPt[0], crysRPt[1], 92,  148, 244, 255, 0.28 * cCrys * dimMul, 48, 198, 246, 0.10 * cCrys * dimMul, glowCam);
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
    const x = mood.x ?? (side === 'ally' ? 360 : side === 'center' ? 240 : 120);
    const y = mood.y ?? 94;
    const radius = mood.radius ?? 172;
    const alpha = strength * .24 + skyFlash * .22;
    const gpuFx = this.getGpuStageFx();
    if (gpuFx) {
      const rr = tint[0] + (1 - tint[0]) * skyFlash * 0.65;
      const gg = tint[1] + (1 - tint[1]) * skyFlash * 0.65;
      const bb = tint[2] + (1 - tint[2]) * skyFlash * 0.65;
      const sx = this.fgCanvas.width / 480;
      const sy = this.fgCanvas.height / 214;
      gpuFx.pushRadialGlow({
        cx: x * sx, cy: y * sy, rx: radius * sx, ry: radius * sy,
        r0: rr, g0: gg, b0: bb, a0: alpha,
        r1: rr, g1: gg, b1: bb, a1: alpha * 0.64,
        midStop: 0.44,
        cam,
      });
      return;
    }
    const rgb = tint.map((channel) => Math.round((channel + (1 - channel) * skyFlash * .65) * 255)).join(',');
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
    const gpuFx = this.getGpuStageFx();
    if (gpuFx) {
      for (const g of glows) {
        const gx = g.x * scaleX;
        const gy = g.y * scaleY;
        const rad = g.radius * scaleX;
        if (rad <= 0 || g.alpha <= 0.005) continue;
        const [r, gr, b] = g.rgb;
        const a = Math.min(0.28, g.alpha);
        gpuFx.pushRadialGlow({
          cx: gx, cy: gy, rx: rad, ry: rad,
          r0: Math.min(255, r + 48) / 255, g0: Math.min(255, gr + 48) / 255, b0: Math.min(255, b + 48) / 255, a0: a,
          r1: r / 255, g1: gr / 255, b1: b / 255, a1: a * 0.52,
          midStop: 0.45,
          cam,
        });
      }
      return;
    }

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

  ensureBloomPyramid() {
    if (this._bloomPyramid) return this._bloomPyramid;
    const glow = document.createElement('canvas');
    glow.width = 480;
    glow.height = 270;
    const glowCtx = glow.getContext('2d');
    glowCtx.imageSmoothingEnabled = false;
    this._bloomPyramid = {
      glow,
      glowCtx,
      tight: makeBloomBuf(240, 135),
      mid: makeBloomBuf(120, 68),
      midS: makeBloomBuf(84, 48),
      wide: makeBloomBuf(60, 34),
      wideS: makeBloomBuf(34, 20),
    };
    return this._bloomPyramid;
  }

  paintEffectBloom(activeEffects, cam = null, reduceMotion = false) {
    if (!this.fctx || !activeEffects?.length) return;
    const fctx = this.fctx;
    const fw = this.fgCanvas.width;
    const fh = this.fgCanvas.height;
    const scaleX = fw / 480;
    const scaleY = fh / 270;
    const legacyFx = [];
    const splitFx = [];
    for (const fx of activeEffects) {
      if (fx.splitBloom && fx.lightCanvas) splitFx.push(fx);
      else legacyFx.push(fx);
    }

    if (legacyFx.length) {
      fctx.save();
      this.applyCamTransform(fctx, fw, fh, cam);
      fctx.globalCompositeOperation = 'lighter';

      for (const fx of legacyFx) {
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

    if (splitFx.length) {
      const pyr = this.ensureBloomPyramid();
      const gctx = pyr.glowCtx;
      gctx.setTransform(1, 0, 0, 1, 0, 0);
      gctx.clearRect(0, 0, 480, 270);
      gctx.globalCompositeOperation = 'lighter';
      for (const fx of splitFx) {
        const [px, py] = fx.sheet.pivot;
        gctx.save();
        if (fx.alpha != null && fx.alpha < 1) gctx.globalAlpha = fx.alpha;
        gctx.translate(Math.round(fx.x), Math.round(fx.y));
        if (fx.flip) gctx.scale(-1, 1);
        if (fx.scale && fx.scale !== 1) gctx.scale(fx.scale, fx.scale);
        gctx.drawImage(fx.lightCanvas, -px, -py);
        gctx.restore();
      }

      const gpuFx = this.getGpuStageFx();
      if (!gpuFx) {
        // 3-Band Additive Bloom Pyramid: Tight Corona -> Mid Fiery Aura -> Wide Atmospheric Halo
        pyr.tight.ctx.clearRect(0, 0, pyr.tight.w, pyr.tight.h);
        pyr.tight.ctx.drawImage(pyr.glow, 0, 0, pyr.tight.w, pyr.tight.h);
        pyr.midS.ctx.clearRect(0, 0, pyr.midS.w, pyr.midS.h);
        pyr.midS.ctx.drawImage(pyr.tight.c, 0, 0, pyr.midS.w, pyr.midS.h);
        pyr.mid.ctx.clearRect(0, 0, pyr.mid.w, pyr.mid.h);
        pyr.mid.ctx.drawImage(pyr.midS.c, 0, 0, pyr.mid.w, pyr.mid.h);
        pyr.wideS.ctx.clearRect(0, 0, pyr.wideS.w, pyr.wideS.h);
        pyr.wideS.ctx.drawImage(pyr.mid.c, 0, 0, pyr.wideS.w, pyr.wideS.h);
        pyr.wide.ctx.clearRect(0, 0, pyr.wide.w, pyr.wide.h);
        pyr.wide.ctx.drawImage(pyr.wideS.c, 0, 0, pyr.wide.w, pyr.wide.h);
      }

      const stamps = getFireStamps();
      const lightningStamps = getLightningStamps();
      const slashStamps = getSlashStamps();
      const wallClock = performance.now() * 0.001;
      let maxSkyFlash = 0;
      let maxFlicker = 1.0;
      let maxSlashPulse = 0;
      let hasFlame = false;
      let hasLightning = false;

      fctx.save();
      this.applyCamTransform(fctx, fw, fh, cam);
      fctx.globalCompositeOperation = 'lighter';

      for (const fx of splitFx) {
        if (fx.name === 'flame-pillar') {
          hasFlame = true;
          const m = computeFlameAtmoMetrics(fx.elapsed, wallClock, fx.waveTimes);
          maxSkyFlash = Math.max(maxSkyFlash, m.skyFlash);
          maxFlicker = m.fireFlicker;

          const pxCenter = fx.x * scaleX;
          const pyFloor = fx.y * scaleY;
          const pyMid = (fx.y - 78) * scaleY;

          if (m.fireHeat > 0.02) {
            const auraR = (148 + m.skyFlash * 40) * (0.94 + 0.06 * m.fireFlicker);
            const aPeak = (0.27 * m.fireHeat + m.skyFlash * 0.16) * m.fireFlicker;
            fctx.globalAlpha = clamp01(aPeak);
            fctx.drawImage(stamps.spellColumnAuraStamp, pxCenter - auraR * 0.68, pyMid - auraR * 1.38, auraR * 1.36, auraR * 2.76);

            const baseR = (124 + m.skyFlash * 32) * m.fireFlicker;
            fctx.globalAlpha = clamp01(0.30 * m.fireHeat * m.fireFlicker);
            fctx.drawImage(stamps.spellBaseMagmaStamp, pxCenter - baseR * 1.45, pyFloor - 6 - baseR * 0.56, baseR * 2.90, baseR * 1.12);
          }

          const washAlpha = (m.moodStrength * 0.25 + m.skyFlash * 0.22) * (0.94 + 0.06 * m.fireFlicker);
          const wr = 390;
          const hotBlend = m.skyFlash * 0.55;
          fctx.globalAlpha = clamp01(washAlpha * (1 - hotBlend * 0.45));
          fctx.drawImage(stamps.spellWideWashWarmStamp, pxCenter - wr, pyMid + 20 - wr, wr * 2, wr * 2);
          if (hotBlend > 0.02) {
            fctx.globalAlpha = clamp01(washAlpha * hotBlend);
            fctx.drawImage(stamps.spellWideWashHotStamp, pxCenter - wr, pyMid + 20 - wr, wr * 2, wr * 2);
          }
          if (m.skyFlash > 0.02) {
            fctx.globalAlpha = clamp01(m.skyFlash);
            fctx.drawImage(stamps.spellSkyFlashStamp, -40, 0, fw + 80, 440);
          }
        } else if (fx.name === 'sky-judgment' || fx.name === 'volt-orb' || fx.name === 'chain-surge' || fx.name === 'thunder-ring') {
          hasLightning = true;
          const m = computeLightningAtmoMetrics(fx.elapsed, wallClock, fx.waveTimes);
          maxSkyFlash = Math.max(maxSkyFlash, m.skyFlash);
          maxFlicker = m.voltFlicker;

          const pxCenter = fx.x * scaleX;
          const pyFloor = fx.y * scaleY;
          const pyMid = (fx.y - 84) * scaleY;

          if (m.voltHeat > 0.02) {
            const auraR = (154 + m.skyFlash * 46) * (0.94 + 0.06 * m.voltFlicker);
            const aPeak = (0.28 * m.voltHeat + m.skyFlash * 0.18) * m.voltFlicker;
            fctx.globalAlpha = clamp01(aPeak);
            fctx.drawImage(lightningStamps.spellColumnAuraStamp, pxCenter - auraR * 0.68, pyMid - auraR * 1.42, auraR * 1.36, auraR * 2.84);

            const baseR = (128 + m.skyFlash * 34) * m.voltFlicker;
            fctx.globalAlpha = clamp01(0.32 * m.voltHeat * m.voltFlicker);
            fctx.drawImage(lightningStamps.spellBaseArcStamp, pxCenter - baseR * 1.45, pyFloor - 6 - baseR * 0.56, baseR * 2.90, baseR * 1.12);
          }

          const washAlpha = (m.moodStrength * 0.26 + m.skyFlash * 0.24) * (0.94 + 0.06 * m.voltFlicker);
          const wr = 400;
          const hotBlend = m.skyFlash * 0.58;
          fctx.globalAlpha = clamp01(washAlpha * (1 - hotBlend * 0.45));
          fctx.drawImage(lightningStamps.spellWideWashCobaltStamp, pxCenter - wr, pyMid + 20 - wr, wr * 2, wr * 2);
          if (hotBlend > 0.02) {
            fctx.globalAlpha = clamp01(washAlpha * hotBlend);
            fctx.drawImage(lightningStamps.spellWideWashHotStamp, pxCenter - wr, pyMid + 20 - wr, wr * 2, wr * 2);
          }
          if (m.skyFlash > 0.02) {
            fctx.globalAlpha = clamp01(m.skyFlash);
            fctx.drawImage(lightningStamps.spellSkyFlashStamp, -40, 0, fw + 80, 440);
          }
        } else if (fx.name === 'sword-slash' || fx.name === 'double-slash') {
          const m = computeSlashAtmoMetrics(fx.name, fx.elapsed, fx.waveTimes);
          maxSlashPulse = Math.max(maxSlashPulse, m.impactEnv);
          if (m.impactEnv > 0.02) {
            const fx2 = fx.x * scaleX;
            const fy2 = (fx.footY ?? fx.y + 24) * scaleY;
            const dirSign = fx.flip ? -1 : 1;
            const floorStamp = m.isGoldBeat ? slashStamps.floorGold : slashStamps.floorSteel;
            const rimStamp = m.isGoldBeat ? slashStamps.rimGold : slashStamps.rimSteel;
            const skyStamp = m.isGoldBeat ? slashStamps.skyFlashGold : slashStamps.skyFlashSteel;
            const rFloor = 115 + m.impactEnv * 45;

            fctx.globalAlpha = Math.min(0.72, clamp01(0.42 * m.impactEnv));
            fctx.drawImage(floorStamp, fx2 - rFloor, fy2 - rFloor * 0.36, rFloor * 2, rFloor * 0.72);

            fctx.globalAlpha = Math.min(0.65, clamp01(0.32 * m.impactEnv));
            fctx.drawImage(rimStamp, (fx.x + 10 * dirSign) * scaleX - 48, (fx.y - 4) * scaleY - 58, 96, 116);
            if (fx.actorX != null && fx.actorY != null) {
              fctx.globalAlpha = Math.min(0.50, clamp01(0.22 * m.impactEnv));
              fctx.drawImage(rimStamp, (fx.actorX - 10 * dirSign) * scaleX - 36, (fx.actorY - 24) * scaleY - 44, 72, 88);
            }

            fctx.globalAlpha = clamp01(m.impactEnv * (m.isGoldBeat ? 0.82 : 0.62));
            fctx.drawImage(skyStamp, -20, 0, fw + 40, fh);
          }
        }
      }

      let tightW, midW, wideW;
      if (hasFlame || hasLightning) {
        const pulse = (1.0 + maxSkyFlash * 0.26) * (0.95 + 0.05 * maxFlicker);
        tightW = clamp01(0.48 * pulse);
        midW = clamp01(0.68 * pulse);
        wideW = clamp01(0.68 * pulse);
      } else if (splitFx.some((fx) => fx.ckBloom)) {
        const pulse = 1.0 + maxSlashPulse * 0.18;
        tightW = clamp01(0.24 * pulse);
        midW = clamp01(0.36 * pulse);
        wideW = clamp01(0.32 * pulse);
      } else {
        const pulse = 1.0 + maxSlashPulse * 0.22;
        tightW = clamp01(0.42 * pulse);
        midW = clamp01(0.56 * pulse);
        wideW = clamp01(0.56 * pulse);
      }
      if (gpuFx) {
        gpuFx.renderBloomFromCanvas(pyr.glow, tightW, midW, wideW, cam);
      } else {
        fctx.globalAlpha = tightW;
        fctx.drawImage(pyr.tight.c, 0, 0, fw, fh);
        fctx.globalAlpha = midW;
        fctx.drawImage(pyr.mid.c, 0, 0, fw, fh);
        fctx.globalAlpha = wideW;
        fctx.drawImage(pyr.wide.c, 0, 0, fw, fh);
      }

      if (!reduceMotion) {
        for (const fx of splitFx) {
          if (fx.name === 'flame-pillar') {
            renderOctopathFirePillarParticles(fctx, fx.elapsed, fx.x, fx.y, fx.stage);
          } else if (fx.name === 'sky-judgment' || fx.name === 'volt-orb' || fx.name === 'chain-surge' || fx.name === 'thunder-ring') {
            renderOctopathLightningParticles(fctx, fx.elapsed, fx.x, fx.y, fx.stage);
          } else if (fx.name.startsWith('hit-fire-')) {
            const v = parseInt(fx.name.slice(-1), 10) || 1;
            renderOctopathFireHitSparks(fctx, v, fx.elapsed, fx.x, fx.y, fx.stage, fx.flip, fx.seed ?? 1);
          } else if (fx.name === 'sword-slash' || fx.name === 'double-slash') {
            renderOctopathSlashParticles(fctx, fx.name, fx.elapsed, fx.x, fx.y, Boolean(fx.flip));
          }
        }
      }
      fctx.restore();
    }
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
    const gpuFx = this.getGpuStageFx();
    if (gpuFx) {
      gpuFx.pushRadialGlow({
        cx: gx, cy: gy, rx: rad, ry: rad,
        r0: 1, g0: 1, b0: 1, a0: flash.alpha * 0.72,
        r1: r / 255, g1: g / 255, b1: b / 255, a1: flash.alpha * 0.52,
        midStop: 0.28,
        cam,
      });
      return;
    }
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
    const gpuFx = this.getGpuStageFx();
    if (gpuFx) {
      for (const l of lights) {
        const intensity = Math.max(0, Math.min(1.5, l.intensity ?? 0));
        if (intensity <= 0.01) continue;
        const gx = l.x * sx;
        const gy = l.y * sy;
        const [r, g, b] = l.rgb ?? [1, 0.85, 0.35];
        const rad = (l.radius ?? 20) * sx;
        if (rad > 1) {
          const a = Math.min(0.32, 0.24 * intensity);
          gpuFx.pushRadialGlow({
            cx: gx, cy: gy, rx: rad, ry: rad,
            r0: 1, g0: 1, b0: 1, a0: a * 0.95,
            r1: r, g1: g, b1: b, a1: a,
            midStop: 0.36,
            cam,
          });
        }
        if (l.pillarHeight > 1 && l.pillarWidth > 0.5) {
          const pw = l.pillarWidth * sx;
          const ph = l.pillarHeight * sy;
          const pa = Math.min(0.34, 0.26 * intensity);
          gpuFx.pushVerticalPillar({
            cx: gx, bottomY: gy, width: pw, height: ph,
            r, g, b, a: pa,
            midStop: 0.22,
            cam,
          });
        }
        if (l.flare > 0.05) {
          const rx = (28 + 34 * l.flare) * sx;
          const fa = Math.min(0.24, 0.16 * intensity * l.flare);
          gpuFx.pushRadialGlow({
            cx: gx, cy: gy, rx: rx * 1.1, ry: rx * 0.1,
            r0: 1, g0: 1, b0: 1, a0: fa * 1.3,
            r1: r, g1: g, b1: b, a1: fa,
            midStop: 0.34,
            cam,
          });
        }
      }
      return;
    }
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
