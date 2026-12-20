// Shared material + procedural texture helpers for all models. Materials
// returned by `shared*` functions are cached and flagged userData.shared so
// disposeObject() leaves them alone. Model files may create their own
// materials too — prefer these helpers for a consistent look.
import * as THREE from 'three';
import { loadTexture } from '../core/assets.js';
import { pbrLevel } from '../world/pbr.js';

const cache = new Map();
const texCache = new Map();

function markShared(m) { m.userData.shared = true; return m; }

/** Canvas texture helper. draw(ctx2d, size) paints the canvas. */
export function canvasTexture(key, size, draw, { repeat = [1, 1], srgb = true } = {}) {
  const k = `${key}|${size}|${repeat}`;
  if (texCache.has(k)) return texCache.get(k);
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  draw(g, size);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(repeat[0], repeat[1]);
  t.anisotropy = 4;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.userData.shared = true;
  texCache.set(k, t);
  return t;
}

/** Subtle grime/noise (greyscale), good as roughnessMap or tinted map. */
export function grimeTexture(size = 256, seed = 1) {
  return canvasTexture(`grime${seed}`, size, (g, s) => {
    const img = g.createImageData(s, s);
    let x = seed * 9301 + 49297;
    const rnd = () => ((x = (x * 9301 + 49297) % 233280) / 233280);
    for (let i = 0; i < s * s; i++) {
      const v = 180 + rnd() * 60 - (rnd() < 0.02 ? 80 : 0);
      img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v; img.data[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // streaks
    g.globalAlpha = 0.08;
    for (let i = 0; i < 40; i++) { g.fillStyle = rnd() < 0.5 ? '#000' : '#fff'; g.fillRect(rnd() * s, rnd() * s, 1 + rnd() * 3, 10 + rnd() * 60); }
    g.globalAlpha = 1;
  }, { srgb: false });
}

/** Panel lines + rivets, for robot armour / structures. */
export function panelTexture(size = 512, base = '#8a8f96', line = '#3a3e44') {
  return canvasTexture(`panel${base}${line}`, size, (g, s) => {
    g.fillStyle = base; g.fillRect(0, 0, s, s);
    const n = 4, step = s / n;
    g.strokeStyle = line; g.lineWidth = Math.max(1, s / 256);
    for (let i = 0; i <= n; i++) {
      g.beginPath(); g.moveTo(0, i * step); g.lineTo(s, i * step); g.stroke();
      g.beginPath(); g.moveTo(i * step + (i % 2) * step * 0.5, 0); g.lineTo(i * step + (i % 2) * step * 0.5, s); g.stroke();
    }
    g.fillStyle = line;
    for (let i = 0; i < n; i++) for (let j = 0; j < n; j++) {
      for (const [ox, oy] of [[0.08, 0.08], [0.92, 0.08], [0.08, 0.92], [0.92, 0.92]]) {
        g.beginPath(); g.arc((i + ox) * step, (j + oy) * step, s / 200, 0, Math.PI * 2); g.fill();
      }
    }
    // wear
    for (let i = 0; i < 300; i++) {
      g.fillStyle = `rgba(255,255,255,${Math.random() * 0.05})`;
      g.fillRect(Math.random() * s, Math.random() * s, Math.random() * 6, Math.random() * 2);
      g.fillStyle = `rgba(0,0,0,${Math.random() * 0.08})`;
      g.fillRect(Math.random() * s, Math.random() * s, Math.random() * 10, Math.random() * 10);
    }
  });
}

/** Black/yellow hazard stripes. */
export function hazardTexture(size = 128) {
  return canvasTexture('hazard', size, (g, s) => {
    g.fillStyle = '#e8b818'; g.fillRect(0, 0, s, s);
    g.fillStyle = '#1a1a1a';
    for (let i = -s; i < s * 2; i += s / 4) {
      g.beginPath(); g.moveTo(i, 0); g.lineTo(i + s / 8, 0); g.lineTo(i + s / 8 - s, s); g.lineTo(i - s, s); g.closePath(); g.fill();
    }
  });
}

/**
 * Cached MeshStandardMaterial.
 * opts: {color, metalness, roughness, emissive, emissiveIntensity, map, roughnessMap,
 *        flatShading, transparent, opacity, side}
 */
export function sharedStandard(key, opts) {
  if (cache.has(key)) return cache.get(key);
  const m = markShared(new THREE.MeshStandardMaterial({ metalness: 0.5, roughness: 0.55, ...opts }));
  cache.set(key, m);
  return m;
}

/** Unlit glowing material (blooms). */
export function sharedGlow(key, color, intensity = 2.5) {
  if (cache.has(key)) return cache.get(key);
  const c = new THREE.Color(color).multiplyScalar(intensity);
  const m = markShared(new THREE.MeshBasicMaterial({ color: c, toneMapped: false }));
  cache.set(key, m);
  return m;
}

/** Common palette used across the game. */
export const PALETTE = {
  robotSteel: 0x8a9098, robotDark: 0x2c3036, robotRust: 0x8a4a2a, robotRed: 0xc0302a,
  robotEye: 0xff2a1a, robotEyeAlt: 0xffa020, robotEnergy: 0x40e0ff,
  friendly: 0x4dd17a, friendlyBlue: 0x4da3ff, warning: 0xffb020, danger: 0xff3a2a,
  gunMetal: 0x2a2d31, gunPolymer: 0x1c1f22, gunTan: 0x9a8566, gunOlive: 0x4c5638,
  glove: 0x2b2e2a, sleeve: 0x3d4a3a,
};

export function clearMaterialCache() {
  for (const m of cache.values()) m.dispose();
  cache.clear();
}

// =====================================================================================
// Surface layer: photographic detail + procedural wear for model materials
// =====================================================================================
// surfaceLayer(material, opts) patches a MeshStandardMaterial / MeshPhysicalMaterial (chaining any
// existing onBeforeCompile) with:
//   * real CC0 detail from channel-packed texture sets in public/assets/mat/ (see
//     src/models/tools/build_material_assets.py): painted-metal + bare-steel albedo variation,
//     micro normals, roughness breakup, AO, a rust mask (pack 'hard'); polymer/leather grain
//     (pack 'poly'); woven fabric (pack 'fabric')
//   * edge wear from screen-space curvature (convex bevels chip to bare metal; concave corners
//     collect grime), faded out once a bevel is sub-pixel
//   * rust on exposed steel / cavities, dust on up-facing surfaces and mud near the ground
//     (world-space; off for the viewmodel)
// Projection: 'uv' (the geometry's uv attribute: robots / props use box-projected uvs) or
// 'tri' (object-space triplanar: weapons, hands — any uvs).
// Kinds: 'auto' (per pixel from metalness/roughness: metal > 0.55 = steel, rough > 0.85 = rubber,
// else paint), 'paint', 'metal', 'poly' (polymer, rubber, leather), 'fabric'.
// Textures load asynchronously (core/assets.js) into shared uniforms; until then neutral 1x1
// placeholders keep the shader valid. Quality: the layer is skipped on 'low' (uniform switch,
// no recompile): setSurfaceQuality(q) — also synced lazily from the world's active quality.

const SURF_KIND = { auto: 0, paint: 1, metal: 2, poly: 3, fabric: 4 };
const SURF_PACK = { auto: 'hard', paint: 'hard', metal: 'hard', poly: 'poly', fabric: 'fabric' };
function neutralTex(r, g, b) {
  const t = new THREE.DataTexture(new Uint8Array([r, g, b, 255]), 1, 1);
  t.needsUpdate = true; t.userData.shared = true; return t;
}
const SURF_G = {
  uSurfOn: { value: 1 },
  uSurfDirt: { value: new THREE.Color(0.075, 0.062, 0.05) },   // linear mud / dust colour (world)
  tHardD: { value: neutralTex(128, 128, 0) }, tHardN: { value: neutralTex(128, 128, 128) }, tHardR: { value: neutralTex(128, 128, 255) },
  tPolyD: { value: neutralTex(128, 128, 255) }, tPolyN: { value: neutralTex(128, 128, 128) },
  tFabricD: { value: neutralTex(128, 128, 255) }, tFabricN: { value: neutralTex(128, 128, 128) },
};
const SURF_FILES = {
  hard: [['tHardD', 'd'], ['tHardN', 'n'], ['tHardR', 'r']],
  poly: [['tPolyD', 'd'], ['tPolyN', 'n']],
  fabric: [['tFabricD', 'd'], ['tFabricN', 'n']],
};
const surfLoads = {};
const surfWanted = new Set();
let surfAniso = 8;
function loadSurfPack(pack) {
  surfWanted.add(pack);
  if (!SURF_G.uSurfOn.value) return null;        // 'low': don't even download (loaded if quality rises)
  if (surfLoads[pack]) return surfLoads[pack];
  surfLoads[pack] = Promise.all(SURF_FILES[pack].map(([u, f]) => loadTexture(`mat/${pack}_${f}_1k.webp`, { srgb: false, anisotropy: surfAniso })
    .then((t) => { if (t) SURF_G[u].value = t; return t; })));
  return surfLoads[pack];
}
/** Resolves when every surface texture pack requested so far has loaded (or failed → placeholders). */
export function surfaceReady() { return Promise.all(Object.values(surfLoads)); }

let surfQName = null;
/** Apply a quality object ({name, anisotropy}); 'low' switches the layer off (no shader recompile). */
export function setSurfaceQuality(q = {}) {
  const name = q.name || 'high';
  SURF_G.uSurfOn.value = name === 'low' ? 0 : 1;
  const an = q.anisotropy || 8;
  if (an !== surfAniso) {
    surfAniso = an;
    for (const k in SURF_G) { const t = SURF_G[k].value; if (t && t.isTexture && t.image && t.image.width > 1 && t.anisotropy !== an) { t.anisotropy = an; t.needsUpdate = true; } }
  }
  surfQName = name;
  if (SURF_G.uSurfOn.value) for (const p of surfWanted) loadSurfPack(p);
}
/** Sync from the world's active quality (MapBuilder → world/pbr.js); cheap, call when building models. */
export function syncSurfaceQuality() {
  const lvl = pbrLevel();
  const name = lvl === 0 ? 'low' : lvl === 1 ? 'medium' : 'high';
  if (name !== surfQName && !(surfQName === 'ultra' && name === 'high')) setSurfaceQuality({ name, anisotropy: lvl === 0 ? 2 : lvl === 1 ? 4 : 8 });
}
/** Dirt / dust tint (linear RGB) for world models, e.g. from the map theme. */
export function setSurfaceDirt(color) { SURF_G.uSurfDirt.value.copy(color); }

const SURF_VERT_PARS = /* glsl */`
varying vec2 vSurfUv;
#ifdef SURF_TRI
varying vec3 vSurfPos; varying vec3 vSurfNrm;
#endif
`;
const SURF_VERT = /* glsl */`
vSurfUv = uv;
#ifdef SURF_TRI
vSurfPos = position; vSurfNrm = normal;
#endif
`;
const SURF_FRAG_PARS = /* glsl */`
varying vec2 vSurfUv;
#ifdef SURF_TRI
varying vec3 vSurfPos; varying vec3 vSurfNrm;
uniform mat3 normalMatrix;
#endif
uniform float uSurfOn, uSurfScale, uSurfDetail, uSurfNormal, uSurfWear, uSurfGrime, uSurfRust, uSurfDust, uSurfGround;
uniform vec4 uSurfEdge;   // curvature lo/hi (1/m), footprint fade lo/hi (m per pixel)
uniform vec3 uSurfBare, uSurfDirt;
#if SURF_PACK == 0
uniform sampler2D tHardD, tHardN, tHardR;
#define SURF_TD tHardD
#define SURF_TN tHardN
#elif SURF_PACK == 1
uniform sampler2D tPolyD, tPolyN;
#define SURF_TD tPolyD
#define SURF_TN tPolyN
#else
uniform sampler2D tFabricD, tFabricN;
#define SURF_TD tFabricD
#define SURF_TN tFabricN
#endif
`;
const SURF_FRAG = /* glsl */`
#ifdef SURF
if (uSurfOn > 0.5) {
  vec3 sP = -vViewPosition;
  vec3 sG = normalize(vNormal);
  vec3 dPx = dFdx(sP), dPy = dFdy(sP);
  float pp = max(dot(dPx, dPx) + dot(dPy, dPy), 1e-12);
  // signed curvature (1/m, convex > 0) from how fast the interpolated normal turns per metre
  float curv = (dot(dFdx(sG), dPx) + dot(dFdy(sG), dPy)) / pp;
  float foot = sqrt(pp * 0.5);
  float near = 1.0 - smoothstep(uSurfEdge.z, uSurfEdge.w, foot);
  // how far the smooth normal leans away from the flat triangle normal: ~0 mid-face, large towards
  // the border of a rounded / bevelled face. Gates the curvature so whole small 'pillow' faces
  // (low-segment rounded boxes) don't read as one big edge.
  vec3 sF = normalize(cross(dPx, dPy));
  sF *= sign(dot(sF, sG) + 1e-6);
  float devK = smoothstep(0.025, 0.16, 1.0 - dot(sF, sG));
  float edgeK = smoothstep(uSurfEdge.x, uSurfEdge.y, curv) * near * devK;
  float cavK = smoothstep(uSurfEdge.x, uSurfEdge.y, -curv) * near * devK;
  // ---- sample the pack
#ifdef SURF_TRI
  vec3 tw = pow(abs(normalize(vSurfNrm)), vec3(4.0)); tw /= (tw.x + tw.y + tw.z);
  vec3 tp = vSurfPos * uSurfScale;
  vec2 uvX = tp.zy, uvY = tp.xz + 0.37, uvZ = tp.xy + 0.71;
  vec3 sD = texture2D(SURF_TD, uvX).rgb * tw.x + texture2D(SURF_TD, uvY).rgb * tw.y + texture2D(SURF_TD, uvZ).rgb * tw.z;
  vec3 nX = texture2D(SURF_TN, uvX).rgb, nY = texture2D(SURF_TN, uvY).rgb, nZ = texture2D(SURF_TN, uvZ).rgb;
  vec3 sN = nX * tw.x + nY * tw.y + nZ * tw.z;
  vec3 oOff = vec3(0.0, nX.y - 0.5, nX.x - 0.5) * tw.x + vec3(nY.x - 0.5, 0.0, nY.y - 0.5) * tw.y + vec3(nZ.x - 0.5, nZ.y - 0.5, 0.0) * tw.z;
  vec3 nOff = normalMatrix * (oOff * 2.0);
  #if SURF_PACK == 0
  vec3 sR = texture2D(tHardR, uvX).rgb * tw.x + texture2D(tHardR, uvY).rgb * tw.y + texture2D(tHardR, uvZ).rgb * tw.z;
  #endif
  vec2 uvM = tw.x > tw.y ? (tw.x > tw.z ? uvX : uvZ) : (tw.y > tw.z ? uvY : uvZ);
  float fineN = texture2D(SURF_TN, uvM * 3.7 + 0.19).b;
  #if SURF_PACK == 0
  float rustLo = texture2D(tHardD, uvM * 0.29 + 0.53).b;
  #endif
#else
  vec2 suv = vSurfUv * uSurfScale;
  vec3 sD = texture2D(SURF_TD, suv).rgb;
  vec3 sN = texture2D(SURF_TN, suv).rgb;
  vec2 duv1 = dFdx(suv), duv2 = dFdy(suv);
  vec3 dp2perp = cross(dPy, sG), dp1perp = cross(sG, dPx);
  vec3 sT = dp2perp * duv1.x + dp1perp * duv2.x;
  vec3 sB = dp2perp * duv1.y + dp1perp * duv2.y;
  float sInv = inversesqrt(max(max(dot(sT, sT), dot(sB, sB)), 1e-20));
  vec3 nOff = (sT * (sN.x * 2.0 - 1.0) + sB * (sN.y * 2.0 - 1.0)) * sInv;
  #if SURF_PACK == 0
  vec3 sR = texture2D(tHardR, suv).rgb;
  float rustLo = texture2D(tHardD, suv * 0.29 + 0.53).b;
  #endif
  float fineN = texture2D(SURF_TN, suv * 3.7 + 0.19).b;
#endif
  float noiseN = sN.b;
  float mtl = metalnessFactor, rgh = roughnessFactor;
  vec3 wN = (vec4(normal, 0.0) * viewMatrix).xyz;
#if SURF_PACK == 0
  // ---- hard surfaces: painted metal / bare steel / rubber (auto)
  #if SURF_KIND == 0
  float wM = smoothstep(0.55, 0.8, mtl);
  float wR = (1.0 - wM) * smoothstep(0.8, 0.9, rgh) * (1.0 - smoothstep(0.1, 0.25, mtl));
  #elif SURF_KIND == 2
  float wM = 1.0, wR = 0.0;
  #else
  float wM = 0.0, wR = 0.0;
  #endif
  float wP = 1.0 - wM - wR;
  float detP = sD.r * 2.0, detS = sD.g * 2.0;
  diffuseColor.rgb *= mix(1.0, mix(detP, detS, wM), uSurfDetail * (1.0 - wR * 0.6));
  normal = normalize(normal + nOff * uSurfNormal * (1.0 - wR * 0.7));
  float rVar = mix(sR.r, sR.g, wM);
  rgh = clamp(rgh * (0.55 + 0.9 * rVar) * mix(1.0, 0.7 + 0.6 * fineN, 0.45 * uSurfDetail), 0.05, 1.0);
  diffuseColor.rgb *= mix(1.0, sR.b, 0.5);
  // chipped paint on convex edges (noise-broken), with a darker primer rim
  float sChip = edgeK * 0.7 + (noiseN * 0.45 + fineN * 0.55) * 0.55;
  float th = 1.2 - 0.55 * uSurfWear;
  float chip = smoothstep(th, th + 0.05, sChip) * wP * step(0.001, uSurfWear);
  float rim = (smoothstep(th - 0.07, th, sChip) - chip) * wP * step(0.001, uSurfWear);
  diffuseColor.rgb *= 1.0 - rim * 0.35;
  vec3 bare = uSurfBare * detS;
  diffuseColor.rgb = mix(diffuseColor.rgb, bare, chip);
  mtl = mix(mtl, 0.95, chip);
  rgh = mix(rgh, 0.36 + 0.2 * sR.g, chip);
  // bare steel: polished edges; rubber: scuffed lighter edges
  rgh *= 1.0 - edgeK * 0.4 * wM;
  diffuseColor.rgb *= 1.0 + edgeK * (0.3 * wM + 0.5 * wR * uSurfWear);
  // rust on steel, exposed chips and in cavities
  float rT = 1.0 - uSurfRust;
  float rMask = rustLo * 0.7 + sD.b * 0.3 + cavK * 0.25;
  float rustK = smoothstep(rT, rT + 0.12, rMask) * (wM + chip + (wP * cavK) * 0.8) * step(0.001, uSurfRust);
  rustK = clamp(rustK, 0.0, 1.0);
  vec3 rustC = mix(vec3(0.13, 0.045, 0.018), vec3(0.36, 0.14, 0.05), clamp(detS * 0.6 + noiseN * 0.3, 0.0, 1.0));
  diffuseColor.rgb = mix(diffuseColor.rgb, rustC, rustK);
  mtl = mix(mtl, 0.15, rustK);
  rgh = mix(rgh, 0.88, rustK);
#else
  // ---- soft surfaces: polymer / rubber / leather grain, woven fabric
  float det = sD.r * 2.0;
  diffuseColor.rgb *= mix(1.0, det, uSurfDetail);
  normal = normalize(normal + nOff * uSurfNormal);
  rgh = clamp(rgh * (0.7 + 0.6 * sD.g), 0.05, 1.0);
  diffuseColor.rgb *= mix(1.0, sD.b, 0.6);
  // worn / lighter edges (scuffs, frayed seams)
  float scuff = edgeK * uSurfWear * smoothstep(0.35, 0.75, noiseN * 0.5 + fineN * 0.5);
  diffuseColor.rgb = mix(diffuseColor.rgb, diffuseColor.rgb * 1.7 + 0.015, scuff);
  rgh = mix(rgh, min(1.0, rgh + 0.15), scuff);
#endif
  // ---- grime: concave corners, undersides
  diffuseColor.rgb *= 1.0 - cavK * 0.5 * uSurfGrime;
  rgh = min(1.0, rgh + cavK * 0.25 * uSurfGrime);
  diffuseColor.rgb *= 1.0 - smoothstep(0.2, 0.95, -wN.y) * 0.3 * uSurfGrime;
  // ---- world: dust on top faces, mud near the ground
  if (uSurfDust + uSurfGround > 0.001) {
    vec3 wP = cameraPosition + (vec4(sP, 0.0) * viewMatrix).xyz;
    float dust = smoothstep(0.45, 0.95, wN.y) * uSurfDust * smoothstep(0.25, 0.75, noiseN);
    float mud = uSurfGround * (1.0 - smoothstep(0.0, 0.12 + noiseN * 0.35, wP.y)) * smoothstep(0.15, 0.6, noiseN + 0.3);
    float dm = clamp(dust * 0.5 + mud * 0.8, 0.0, 1.0);
    diffuseColor.rgb = mix(diffuseColor.rgb, uSurfDirt * (0.7 + 0.6 * noiseN), dm);
    mtl = mix(mtl, 0.0, dm);
    rgh = mix(rgh, 0.95, dm);
  }
  metalnessFactor = mtl;
  roughnessFactor = rgh;
}
#endif
`;

/**
 * Patch a standard/physical material with the surface layer (see the block comment above).
 * opts: {kind, proj, scale, detail, normal, wear, grime, rust, dust, ground, bare, edgeRadius, key}
 *   scale: 'uv' → repeats per uv unit, 'tri' → repeats per metre.  edgeRadius: bevel radius (m)
 *   that reads as a fully worn edge (default 0.02). Returns the same material.
 */
export function surfaceLayer(material, opts = {}) {
  if (!material || material.userData.surface || !(material.isMeshStandardMaterial)) return material;
  const kind = opts.kind || 'auto';
  const pack = SURF_PACK[kind] ?? 'hard';
  syncSurfaceQuality();
  loadSurfPack(pack);
  const er = opts.edgeRadius ?? 0.02;
  const u = {
    uSurfScale: { value: opts.scale ?? 1 },
    uSurfDetail: { value: opts.detail ?? 0.8 },
    uSurfNormal: { value: opts.normal ?? 0.6 },
    uSurfWear: { value: opts.wear ?? 0.5 },
    uSurfGrime: { value: opts.grime ?? 0.5 },
    uSurfRust: { value: opts.rust ?? 0 },
    uSurfDust: { value: opts.dust ?? 0 },
    uSurfGround: { value: opts.ground ?? 0 },
    uSurfBare: { value: new THREE.Color(opts.bare ?? 0x8a8d90) },
    // edges: curvature from 1/(4r) to 1/r; fade between ~1/3 and ~1 bevel-width per pixel
    uSurfEdge: { value: new THREE.Vector4(0.25 / er, 0.9 / er, er * 0.25, er * 0.9) },
  };
  material.userData.surface = u;
  material.defines = { ...(material.defines || {}), SURF: '', SURF_KIND: SURF_KIND[kind] ?? 0, SURF_PACK: pack === 'hard' ? 0 : pack === 'poly' ? 1 : 2 };
  if (opts.proj === 'tri') material.defines.SURF_TRI = '';
  const prevCompile = material.onBeforeCompile;
  const prevKey = material.customProgramCacheKey;
  const hadCustomKey = Object.prototype.hasOwnProperty.call(material, 'customProgramCacheKey');
  material.onBeforeCompile = function (sh, renderer) {
    if (prevCompile && prevCompile !== THREE.Material.prototype.onBeforeCompile) prevCompile.call(this, sh, renderer);
    Object.assign(sh.uniforms, u, SURF_G);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n${SURF_VERT_PARS}`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>\n${SURF_VERT}`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n${SURF_FRAG_PARS}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${SURF_FRAG}`);
  };
  const base = hadCustomKey ? prevKey.call(material) : (prevCompile ? prevCompile.toString() : '');
  material.customProgramCacheKey = () => `${base}|surf`;
  material.needsUpdate = true;
  return material;
}

/**
 * Material.clone() drops onBeforeCompile and (for standard materials) custom defines: call this after
 * cloning a surface-layered material so the clone keeps the layer (shares its uniforms and program).
 */
export function copySurface(src, dst) {
  if (!src?.userData?.surface || !dst) return dst;
  dst.onBeforeCompile = src.onBeforeCompile;
  if (Object.prototype.hasOwnProperty.call(src, 'customProgramCacheKey')) dst.customProgramCacheKey = src.customProgramCacheKey;
  dst.defines = { ...(src.defines || {}) };
  dst.userData.surface = src.userData.surface;
  dst.needsUpdate = true;
  return dst;
}

/**
 * Use the scene's environment (the map's HDRI PMREM in game, also on the viewmodel scene) when there
 * is one, and `fallback` (a procedural studio env) only where the scene has none (menu, viewer).
 * Switches material.envMap lazily per draw; only flips when the material moves between such scenes.
 */
export function envFallback(material, fallback, fallbackIntensity = material.envMapIntensity) {
  material.envMap = null;
  material.onBeforeRender = function (renderer, scene) {
    const want = scene.environment ? null : fallback;
    if (this.envMap !== want) {
      this.envMap = want;
      if (want) this.envMapIntensity = fallbackIntensity;
      this.needsUpdate = true;
    }
  };
  return material;
}
