// Procedural sky dome: zenith/horizon gradient, sun or moon disc with halo,
// fbm clouds (animated), stars, horizon glow. Also used (without animation)
// to generate scene.environment via PMREM so PBR materials reflect the sky.
import * as THREE from 'three';
import { WORLD_TIME } from './worldMaterials.js';

const VERT = /* glsl */`
varying vec3 vDir;
void main(){
  vDir = normalize(position);
  vec4 p = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  gl_Position = p.xyww; // at far plane
}`;

const FRAG = /* glsl */`
uniform vec3 uZenith, uHorizon, uGround, uSunColor, uSunDir, uCloudColor, uCloudShade, uGlowColor;
uniform float uSunSize, uHalo, uCloudCover, uCloudScale, uStars, uMoon, uTime, uGlow, uCloudSpeed, uExposure;
varying vec3 vDir;
float h21(vec2 p){ p = fract(p*vec2(233.34, 851.73)); p += dot(p, p+23.45); return fract(p.x*p.y); }
float n2(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(h21(i), h21(i+vec2(1,0)), f.x), mix(h21(i+vec2(0,1)), h21(i+vec2(1,1)), f.x), f.y); }
float fbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<5;i++){ v+=a*n2(p); p=p*2.02+vec2(1.7,9.2); a*=0.5; } return v; }
float h31(vec3 p){ p = fract(p*0.3183099+0.1); p *= 17.0; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
void main(){
  vec3 d = normalize(vDir);
  float y = d.y;
  // gradient
  float up = clamp(y, 0.0, 1.0);
  vec3 col = mix(uHorizon, uZenith, pow(up, 0.55));
  col = mix(col, uGround, smoothstep(0.0, -0.25, y));
  // horizon glow (city light pollution / furnace glow / sunset)
  col += uGlowColor * uGlow * exp(-abs(y) * 9.0);
  // sun / moon
  float sd = dot(d, normalize(uSunDir));
  float disc = smoothstep(1.0 - uSunSize, 1.0 - uSunSize * 0.6, sd);
  float halo = pow(max(sd, 0.0), 64.0) * 0.7 + pow(max(sd, 0.0), 8.0) * 0.18;
  col += uSunColor * halo * uHalo;
  // stars
  if (uStars > 0.0) {
    vec3 sp = d * 380.0;
    vec3 cell = floor(sp);
    float s = h31(cell);
    float tw = 0.6 + 0.4 * sin(uTime * (2.0 + s * 5.0) + s * 40.0);
    float star = step(0.9965, s) * smoothstep(0.65, 0.0, length(fract(sp) - 0.5)) * tw;
    col += vec3(0.9, 0.95, 1.0) * star * uStars * smoothstep(0.02, 0.25, y) * 3.0;
  }
  // clouds: planar projection
  if (y > -0.02 && uCloudCover > 0.0) {
    vec2 cp = d.xz / (y + 0.12) * uCloudScale;
    vec2 wind = vec2(uTime * uCloudSpeed, uTime * uCloudSpeed * 0.4);
    float c = fbm(cp + wind);
    float c2 = fbm(cp * 2.6 - wind * 1.3 + c);
    float dens = smoothstep(1.0 - uCloudCover, 1.0 - uCloudCover + 0.32, c * 0.75 + c2 * 0.35);
    // lighting: brighter toward the sun, darker bellies
    float lit = clamp(0.5 + 0.5 * dot(normalize(vec3(d.x, 0.0, d.z) + 1e-4), normalize(vec3(uSunDir.x, 0.0, uSunDir.z) + 1e-4)), 0.0, 1.0);
    vec3 cc = mix(uCloudShade, uCloudColor, clamp(c2 * 0.8 + lit * 0.5 - dens * 0.25, 0.0, 1.0));
    cc += uSunColor * pow(max(sd, 0.0), 12.0) * 0.6 * (1.0 - dens);
    float fade = smoothstep(-0.02, 0.18, y);
    col = mix(col, cc, dens * fade * 0.92);
    disc *= 1.0 - dens * 0.85;
  }
  vec3 sunC = uSunColor * 14.0;
  if (uMoon > 0.5) {
    // moon: textured disc
    vec2 mp = vec2(dot(d, normalize(cross(uSunDir, vec3(0,1,0)))), d.y - uSunDir.y) * 60.0;
    float cr = fbm(mp * 1.3);
    sunC = vec3(1.6, 1.65, 1.9) * (0.65 + 0.5 * cr);
  }
  col += sunC * disc;
  gl_FragColor = vec4(col * uExposure, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** theme.sky + per-theme sky style. */
export function createSkyMaterial(th, style = {}) {
  const el = THREE.MathUtils.degToRad(th.sun.elevation), az = THREE.MathUtils.degToRad(th.sun.azimuth);
  const sunDir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
  const C = (h) => new THREE.Color(h);
  const u = {
    uZenith: { value: C(th.sky[0]) }, uHorizon: { value: C(th.sky[1]) },
    uGround: { value: C(style.ground ?? th.fog).multiplyScalar(0.8) },
    uSunColor: { value: C(th.sun.color) }, uSunDir: { value: sunDir },
    uSunSize: { value: style.sunSize ?? 0.0009 }, uHalo: { value: style.halo ?? 1 },
    uCloudColor: { value: C(style.cloudColor ?? 0xffffff) }, uCloudShade: { value: C(style.cloudShade ?? 0x9aa4b4) },
    uCloudCover: { value: style.cloudCover ?? 0.4 }, uCloudScale: { value: style.cloudScale ?? 0.9 }, uCloudSpeed: { value: style.cloudSpeed ?? 0.006 },
    uStars: { value: style.stars ?? 0 }, uMoon: { value: style.moon ? 1 : 0 },
    uGlow: { value: style.glow ?? 0 }, uGlowColor: { value: C(style.glowColor ?? 0x000000) },
    uExposure: { value: style.exposure ?? 1 },
    uTime: WORLD_TIME,
  };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: FRAG, side: THREE.BackSide, depthWrite: false, fog: false });
  mat.userData.sunDir = sunDir;
  return mat;
}

/** Big dome that follows the camera (renders behind everything). */
export function createSkyDome(mat) {
  const geo = new THREE.SphereGeometry(800, 48, 24);
  const m = new THREE.Mesh(geo, mat);
  m.frustumCulled = false;
  m.renderOrder = -1000;
  m.userData.noShadow = true;
  m.name = 'sky';
  return m;
}

/**
 * PMREM environment from the sky shader (+ optional extra emitters such as neon glows).
 * Returns the PMREM render-target texture (dispose the returned `rt`).
 */
export function buildEnvironment(renderer, skyMat, extras = []) {
  if (!renderer) return null;
  const envScene = new THREE.Scene();
  const m = skyMat.clone();
  m.uniforms = THREE.UniformsUtils.clone(skyMat.uniforms);
  m.uniforms.uTime = { value: 0 };
  m.uniforms.uStars.value = 0;
  // slightly brighter so metals don't go black in dark themes
  const sky = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), m);
  envScene.add(sky);
  for (const e of extras) envScene.add(e);
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(envScene, 0.02, 0.1, 100);
  pmrem.dispose();
  sky.geometry.dispose(); m.dispose();
  for (const e of extras) { e.geometry?.dispose(); e.material?.dispose(); }
  return rt;
}

// ------------------------------------------------------------------ photographic HDRI sky (public/assets/hdri/<theme>/)
const HDRI_FRAG = /* glsl */`
uniform sampler2D uSky;
uniform vec3 uSunDir, uSunColor, uFogColor;
uniform float uScale, uElMin, uIntensity, uSunRadiance, uSunSize, uHaze, uTime, uCloudDrift;
varying vec3 vDir;
void main(){
  vec3 d = normalize(vDir);
  float el = asin(clamp(d.y, -1.0, 1.0));
  // slow drift of the whole dome reads as moving clouds without distorting them
  float u = atan(d.z, d.x) * 0.15915494 + 0.5 + uTime * uCloudDrift;
  float v = clamp((el - uElMin) / (1.5707963 - uElMin), 0.0, 1.0);
  vec3 s = texture2D(uSky, vec2(u, v)).rgb;     // sRGB-decoded by the sampler
  vec3 col = s * s / uScale * uIntensity;       // undo the sqrt encoding
  // the sun disc (removed from the image: the directional light carries its energy)
  float sd = dot(d, uSunDir);
  float r = acos(clamp(sd, -1.0, 1.0));
  float disc = 1.0 - smoothstep(uSunSize * 0.85, uSunSize, r);
  float limb = 1.0 - 0.45 * (1.0 - sqrt(max(0.0, 1.0 - pow(r / uSunSize, 2.0))));
  col += uSunColor * uSunRadiance * disc * limb;
  col += uSunColor * uSunRadiance * 0.0006 * exp(-r * 22.0);   // tight glare kernel
  // near and below the horizon: haze into the fog colour so distant terrain blends in
  float hz = 1.0 - smoothstep(-0.02, 0.09 + uHaze * 0.12, el);
  col = mix(col, uFogColor, hz * 0.9);
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

/** Sky dome material from the processed HDRI (sky_*.webp + sky.json meta). */
export function createHdriSkyMaterial(meta, tex, { intensity = 1, fogColor = null, haze = 0.3, drift = 0, sunDisc = 1 } = {}) {
  const sun = new THREE.Vector3(...meta.sunDir).normalize();
  const sunSize = THREE.MathUtils.degToRad(0.32);
  const discSolid = Math.PI * sunSize * sunSize;
  // radiance that integrates to the extracted sun illuminance (capped to keep the HDR buffer & bloom sane)
  const sunRad = meta.synthSun ? 0 : Math.min(1500, (meta.sunIlluminance || 0) / discSolid) * sunDisc;
  const u = {
    uSky: { value: tex }, uScale: { value: meta.skyScale }, uElMin: { value: THREE.MathUtils.degToRad(meta.skyElMin ?? -10) },
    uIntensity: { value: intensity }, uSunDir: { value: sun }, uSunColor: { value: new THREE.Color().setRGB(...meta.sunColor, THREE.LinearSRGBColorSpace) },
    uSunRadiance: { value: sunRad * intensity }, uSunSize: { value: sunSize },
    uFogColor: { value: fogColor ? fogColor.clone() : new THREE.Color().setRGB(...meta.horizon, THREE.LinearSRGBColorSpace) },
    uHaze: { value: haze }, uTime: WORLD_TIME, uCloudDrift: { value: drift },
  };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: VERT, fragmentShader: HDRI_FRAG, side: THREE.BackSide, depthWrite: false, fog: false });
  mat.userData.sunDir = sun;
  mat.userData.hdri = true;
  return mat;
}

/**
 * PMREM environment from the processed equirect env.hdr (FloatType DataTexture).
 * envRes: cube face size target (64..512); the source is box-downsampled on the CPU to match.
 */
export function buildHdriEnvironment(renderer, envTex, { envRes = 256 } = {}) {
  if (!renderer || !envTex) return null;
  let src = envTex;
  const W = envTex.image.width, H = envTex.image.height;
  const want = Math.max(256, Math.min(W, envRes * 4));
  let tmp = null;
  if (want < W && envTex.image.data instanceof Float32Array) {
    const f = W / want, w2 = want, h2 = H / f;
    const s = envTex.image.data, out = new Float32Array(w2 * h2 * 4);
    for (let y = 0; y < h2; y++) for (let x = 0; x < w2; x++) {
      let r = 0, g = 0, b = 0;
      for (let j = 0; j < f; j++) for (let i = 0; i < f; i++) { const k = ((y * f + j) * W + x * f + i) * 4; r += s[k]; g += s[k + 1]; b += s[k + 2]; }
      const o = (y * w2 + x) * 4, n = f * f;
      out[o] = r / n; out[o + 1] = g / n; out[o + 2] = b / n; out[o + 3] = 1;
    }
    tmp = new THREE.DataTexture(out, w2, h2, THREE.RGBAFormat, THREE.FloatType);
    tmp.mapping = THREE.EquirectangularReflectionMapping;
    tmp.colorSpace = THREE.LinearSRGBColorSpace;
    tmp.needsUpdate = true;
    src = tmp;
  }
  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromEquirectangular(src);
  pmrem.dispose();
  tmp?.dispose();
  return rt;
}
