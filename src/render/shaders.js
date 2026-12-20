// Shaders for the render pipeline (src/render/pipeline.js).
import * as THREE from 'three';

const FS_VERT = /* glsl */`
precision highp float;
uniform mat4 modelViewMatrix;
uniform mat4 projectionMatrix;
attribute vec3 position;
attribute vec2 uv;
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

/**
 * Final composite: HDR scene (+ bloom) -> white balance -> exposure + tone map
 * -> sRGB -> grade (lift/gamma/gain, contrast with a filmic toe, saturation)
 * -> vignette, chromatic aberration at the edges, film grain + dither.
 * Output is display-encoded sRGB (written raw: to the canvas or to an LDR target for SMAA/FXAA).
 * Defines toggle the optional parts so 'medium' pays only for what it uses.
 */
export function makeCompositeMaterial() {
  return new THREE.RawShaderMaterial({
    name: 'PipelineComposite',
    defines: {},
    uniforms: {
      tDiffuse: { value: null },
      tBloom: { value: null },
      bloomStrength: { value: 0.0 },
      toneMappingExposure: { value: 1.0 },
      resolution: { value: new THREE.Vector2(1, 1) },
      time: { value: 0 },
      whiteBalance: { value: new THREE.Vector3(1, 1, 1) },
      lift: { value: new THREE.Vector3(0, 0, 0) },
      gammaV: { value: new THREE.Vector3(1, 1, 1) },
      gain: { value: new THREE.Vector3(1, 1, 1) },
      saturation: { value: 1.0 },
      contrast: { value: 1.0 },
      toe: { value: 0.0 },
      vignette: { value: 0.0 },
      chroma: { value: 0.0 },
      grain: { value: 0.0 },
    },
    vertexShader: FS_VERT,
    fragmentShader: /* glsl */`
precision highp float;
uniform sampler2D tDiffuse;
uniform sampler2D tBloom;
uniform float bloomStrength;
uniform vec2 resolution;
uniform float time;
uniform vec3 whiteBalance, lift, gammaV, gain;
uniform float saturation, contrast, toe, vignette, chroma, grain;
varying vec2 vUv;

#include <tonemapping_pars_fragment>
#include <colorspace_pars_fragment>

float hash12(vec2 p) {
  vec3 p3 = fract(vec3(p.xyx) * 0.1031);
  p3 += dot(p3, p3.yzx + 33.33);
  return fract((p3.x + p3.y) * p3.z);
}

vec3 sampleScene(vec2 uv) {
  vec3 c = texture2D(tDiffuse, uv).rgb;
  float sm = max(c.r, max(c.g, c.b));
  if (!(sm >= 0.0 && sm < 65000.0)) c = vec3(0.0); // NaN/Inf scene texel: keep it from spreading through AA
  #ifdef USE_BLOOM
    vec3 bl = texture2D(tBloom, uv).rgb;
    float bm = max(bl.r, max(bl.g, bl.b));
    if (bm >= 0.0 && bm < 65000.0) c += bl * bloomStrength; // skip NaN/Inf bloom texels
  #endif
  return c;
}

void main() {
  vec2 uv = vUv;
  vec2 d = uv - 0.5;
  float r2 = dot(d, d);
  vec3 col;
  #ifdef USE_CHROMA
    // lateral chromatic aberration: grows with the square of the distance from the centre
    vec2 off = d * r2 * chroma / max(resolution.x, 1.0) * 4.0;
    col.r = sampleScene(uv - off).r;
    col.g = sampleScene(uv).g;
    col.b = sampleScene(uv + off).b;
  #else
    col = sampleScene(uv);
  #endif
  col = max(col * whiteBalance, vec3(0.0));

  #if defined( ACES_FILMIC_TONE_MAPPING )
    col = ACESFilmicToneMapping(col);
  #elif defined( AGX_TONE_MAPPING )
    col = AgXToneMapping(col);
  #elif defined( NEUTRAL_TONE_MAPPING )
    col = NeutralToneMapping(col);
  #else
    col = col * toneMappingExposure;
  #endif
  col = clamp(col, 0.0, 1.0);
  col = sRGBTransferOETF(vec4(col, 1.0)).rgb;

  #ifdef USE_GRADE
    // lift / gamma / gain (ASC-CDL-like, in display space)
    col = col * gain + lift * (1.0 - col);
    col = pow(max(col, vec3(0.0)), 1.0 / gammaV);
    // contrast around mid grey with a soft filmic toe (crushes the deepest blacks a little)
    col = (col - 0.5) * contrast + 0.5;
    col = mix(col, col * col * (3.0 - 2.0 * col), toe * 0.35);
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col = mix(vec3(l), col, saturation);
  #endif

  #ifdef USE_VIGNETTE
    // natural lens falloff (cos^4-like), stronger in the corners
    float v = 1.0 - vignette * smoothstep(0.08, 0.62, r2 * 1.9);
    col *= v;
  #endif

  float n = hash12(gl_FragCoord.xy + fract(time * 7.13) * 431.0);
  #ifdef USE_GRAIN
    // luminance-weighted grain (strongest in the mid-tones, as on film)
    float lg = dot(col, vec3(0.299, 0.587, 0.114));
    col += (n - 0.5) * grain * (0.35 + lg * (1.0 - lg) * 2.6);
  #endif
  // dither against banding in skies and fog
  col += (n - 0.5) / 255.0;
  gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
}`,
    depthTest: false,
    depthWrite: false,
  });
}

/** Multiplies the scene colour by the (denoised) GTAO term. */
export function makeAOApplyMaterial() {
  return new THREE.ShaderMaterial({
    name: 'PipelineAOApply',
    uniforms: {
      tAO: { value: null },
      tDepth: { value: null },
      cameraNear: { value: 0.05 },
      cameraFar: { value: 900 },
      fadeStart: { value: 35 },
      fadeEnd: { value: 75 },
      intensity: { value: 0.85 },
    },
    vertexShader: /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: /* glsl */`
#include <packing>
uniform sampler2D tAO;
uniform sampler2D tDepth;
uniform float cameraNear, cameraFar, fadeStart, fadeEnd;
uniform float intensity;
varying vec2 vUv;
void main() {
  float ao = texture2D(tAO, vUv).r;
  // fade out with distance: depth precision makes far-field AO band and it isn't visible there anyway
  float z = -perspectiveDepthToViewZ(texture2D(tDepth, vUv).r, cameraNear, cameraFar);
  float k = intensity * (1.0 - smoothstep(fadeStart, fadeEnd, z));
  ao = mix(1.0, ao, k);
  gl_FragColor = vec4(vec3(ao), 1.0);
}`,
    transparent: true,
    depthTest: false,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendEquation: THREE.AddEquation,
    blendSrc: THREE.DstColorFactor,
    blendDst: THREE.ZeroFactor,
    blendEquationAlpha: THREE.AddEquation,
    blendSrcAlpha: THREE.ZeroFactor,
    blendDstAlpha: THREE.OneFactor,
  });
}

/**
 * Bright pass for bloom: max-channel soft knee instead of luminance, so a
 * saturated red robot eye (low luminance) blooms while a sunlit white wall
 * (high luminance, but < threshold in every channel) does not.
 * Same uniforms as three's LuminosityHighPassShader.
 */
export const BRIGHT_PASS_FRAG = /* glsl */`
uniform sampler2D tDiffuse;
uniform sampler2D tDepthScene;   // opaque world depth (copy taken before transparents)
uniform sampler2D tDepthVM;      // viewmodel depth (1.0 where there is no gun)
uniform float skyBloom;
uniform float maxBright;
uniform vec3 defaultColor;
uniform float defaultOpacity;
uniform float luminosityThreshold;
uniform float smoothWidth;
varying vec2 vUv;
void main() {
  vec4 texel = texture2D(tDiffuse, vUv);
  float m = max(texel.r, max(texel.g, texel.b));
  // one NaN/Inf pixel (a degenerate normal, a 0/0 in some shader) would be blurred by
  // the mip chain into a flashing black square: drop it here (comparisons with NaN are false)
  if (!(m >= 0.0 && m < 65000.0) || any(isnan(texel.rgb)) || any(isinf(texel.rgb))) { gl_FragColor = vec4(0.0, 0.0, 0.0, 1.0); return; }
  float knee = luminosityThreshold * smoothWidth;
  float soft = clamp(m - luminosityThreshold + knee, 0.0, 2.0 * knee);
  soft = soft * soft / (4.0 * knee + 1e-4);
  float contrib = max(soft, m - luminosityThreshold) / max(m, 1e-4);
  #ifdef USE_SKY_MASK
    // a bright HDRI sky would otherwise turn bloom into a global haze: only very hot
    // sky pixels (the sun disk, explosions against the sky) keep full bloom
    bool sky = texture2D(tDepthScene, vUv).r >= 0.99999 && texture2D(tDepthVM, vUv).r >= 0.99999;
    float hot = smoothstep(6.0, 14.0, m);
    float cap = maxBright;
    if (sky) { contrib *= mix(skyBloom, 1.0, hot); cap = mix(0.6, 2.0, hot); }
  #else
    float cap = maxBright;
  #endif
  // clamp fireflies / huge areas so they don't pulse or wash the frame out
  vec3 c = texel.rgb * contrib;
  float cm = max(c.r, max(c.g, c.b));
  c *= min(1.0, cap / max(cm, 1e-4));
  gl_FragColor = vec4(c, 1.0);
}`;
