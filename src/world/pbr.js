// Photographic PBR world materials built on MeshStandardMaterial (onBeforeCompile),
// so lighting, shadows, fog and IBL stay standard three.js:
//   pbrTerrainMaterial  triplanar cliffs / terrain / rocks with slope + height blended top layer
//                       (sand in cracks, snow on ledges, grass on tops), macro variation,
//                       whiteout-blended triplanar normal maps, ARM (AO/rough/metal) maps.
//   pbrFloorMaterial    lane floor: two no-tile (stochastic offset) layers (path / edge) blended
//                       by the lane mask, painted markings, wetness + puddles, sky-visibility AO.
// Texture sets come from core/assets.js loadPBRSet() (preloaded by MapBuilder: setActivePBR()).
// When a set is missing the callers fall back to the procedural materials in worldMaterials.js.
import * as THREE from 'three';
import { WORLD_TIME } from './worldMaterials.js';

/** Approximate real-world size (metres per texture tile) of each Poly Haven set. */
export const PBR_SIZE = {
  cliff_side: 7, sandy_gravel_02: 2.2, rocky_trail_02: 2.6, snow_02: 3, snow_03: 2.6, rock_boulder_dry: 3.2,
  rock_face: 3.2, asphalt_02: 3.6, concrete_pavement: 3, metal_plate: 1.6, metal_grate_rusty: 1.8,
  corrugated_iron_02: 2.4, rust_coarse_01: 2, concrete_wall_008: 3.6, forest_ground_04: 2.6, leafy_grass: 2.2, mossy_rock: 3,
};

/** Which sets each theme (style.id / floor kind / terrain kind) uses. */
export const THEME_SETS = {
  floor: {
    sand: ['rocky_trail_02', 'sandy_gravel_02'], snow: ['snow_02', 'snow_02'], asphalt: ['asphalt_02', 'concrete_pavement'],
    metal: ['concrete_pavement', 'metal_plate'], grass: ['forest_ground_04', 'leafy_grass'],
  },
  terrain: {
    canyon: ['cliff_side', 'sandy_gravel_02'], ice: ['rock_boulder_dry', 'snow_02'], concrete: ['concrete_wall_008', 'leafy_grass'],
    industrial: ['corrugated_iron_02', 'metal_grate_rusty'],
  },
  rock: { canyon: ['rock_face', 'sandy_gravel_02'], ice: ['rock_boulder_dry', 'snow_02'], concrete: ['mossy_rock', 'leafy_grass'], industrial: ['rock_face', null], city: ['rock_boulder_dry', null] },
  props: ['concrete_wall_008', 'rust_coarse_01'],
};

/** Every set a style needs (for preloading). */
export function setsForStyle(style, floorKind) {
  const s = new Set();
  for (const id of THEME_SETS.floor[floorKind] || []) s.add(id);
  for (const id of THEME_SETS.terrain[style.id] || []) s.add(id);
  for (const id of THEME_SETS.terrain[style.rockTex] || []) s.add(id);
  for (const id of THEME_SETS.rock[style.id] || []) if (id) s.add(id);
  for (const id of THEME_SETS.props) s.add(id);
  return [...s];
}

// ------------------------------------------------------------------ active sets (per world build)
let ACTIVE = { sets: {}, q: {}, wet: 0 };
/** Called by MapBuilder before the theme builds: {id: set|null}, quality, wetness 0..1. */
export function setActivePBR(sets, q = {}, { wet = 0 } = {}) { ACTIVE = { sets: sets || {}, q: q || {}, wet }; }
export function activeSet(id) { return id ? ACTIVE.sets[id] || null : null; }
export function pbrLevel() {
  const n = ACTIVE.q.name;
  if (n === 'low') return 0;
  if (n === 'medium') return 1;
  return 2;
}

// ------------------------------------------------------------------ GLSL
const GLSL_COMMON = /* glsl */`
float pHash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float pNoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(pHash(i), pHash(i+vec2(1,0)), f.x), mix(pHash(i+vec2(0,1)), pHash(i+vec2(1,1)), f.x), f.y); }
float pFbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<4;i++){ v+=a*pNoise(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return v; }
float pLum(vec3 c){ return dot(c, vec3(0.2126, 0.7152, 0.0722)); }
// stochastic no-tile sampling (two offset lookups blended by a low-frequency noise)
struct NT { vec2 oa; vec2 ob; float f; vec2 dx; vec2 dy; };
NT ntSetup(vec2 uv){
  NT n;
  float l = pNoise(uv * 0.31) * 7.0;
  float ia = floor(l);
  n.f = fract(l);
  n.oa = sin(vec2(3.0, 7.0) * ia);
  n.ob = sin(vec2(3.0, 7.0) * (ia + 1.0));
  n.dx = dFdx(uv); n.dy = dFdy(uv);
  return n;
}
float ntW(NT n, vec3 a, vec3 b){ return smoothstep(0.2, 0.8, n.f - 0.1 * (a.x + a.y + a.z - b.x - b.y - b.z)); }
`;

/**
 * Triplanar terrain material.
 * opts: side (set id), top (set id|null), sideSize / topSize (metres per tile), topMin/topMax (normal.y range),
 *       tint (Color multiplier), topTint, metalness override, flat (faceted normals), envBoost,
 *       heightBlend (0..1 top fills cracks), macro (0..1 albedo variation), wet (0..1), sideRough/topRough multipliers,
 *       vertexColors (strip AO/tint), snowLine (y above which top coverage increases, ice)
 * Returns null when the side set is not loaded.
 */
export function pbrTerrainMaterial(opts = {}) {
  const side = activeSet(opts.side);
  if (!side) return null;
  const top = activeSet(opts.top);
  const lvl = pbrLevel();
  const mat = new THREE.MeshStandardMaterial({
    color: opts.color ?? 0xffffff, roughness: 1, metalness: opts.metalness ?? 0,
    vertexColors: opts.vertexColors !== false, flatShading: false,
  });
  mat.envMapIntensity = opts.envBoost ?? 1;
  const sideSize = opts.sideSize ?? PBR_SIZE[opts.side] ?? 4;
  const topSize = opts.topSize ?? PBR_SIZE[opts.top] ?? 3;
  const u = {
    tSideC: { value: side.map }, tSideN: { value: side.normalMap }, tSideA: { value: side.arm },
    tTopC: { value: top?.map || side.map }, tTopN: { value: top?.normalMap || side.normalMap }, tTopA: { value: top?.arm || side.arm },
    uSideS: { value: 1 / sideSize }, uTopS: { value: 1 / topSize },
    uTopR: { value: new THREE.Vector2(opts.topMin ?? 0.55, opts.topMax ?? 0.8) },
    uSideTint: { value: new THREE.Color(opts.tint ?? 0xffffff) }, uTopTint: { value: new THREE.Color(opts.topTint ?? 0xffffff) },
    uMacro: { value: opts.macro ?? 0.35 }, uHeightBlend: { value: opts.heightBlend ?? 0.5 },
    uWet: { value: opts.wet ?? ACTIVE.wet ?? 0 }, uRough: { value: new THREE.Vector2(opts.sideRough ?? 1, opts.topRough ?? 1) },
    uNrm: { value: opts.normalScale ?? 1 }, uSnowLine: { value: opts.snowLine ?? 1e4 }, uFarScale: { value: opts.farScale ?? 0.23 },
    uSnowFix: { value: /^snow/.test(opts.top || '') && !opts.sideOnly ? 1 : 0 },
    uMetalOverride: { value: opts.metalness ?? -1 }, uTime: WORLD_TIME, uStreaks: { value: opts.streaks ?? 0 },
  };
  const HAS_TOP = !!top && !opts.sideOnly;
  const FLAT = !!opts.flat;
  const LVL = lvl;
  mat.userData.pbr = true;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTpPos;\nvarying vec3 vTpN;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
#ifdef USE_INSTANCING
  vTpPos = (modelMatrix * instanceMatrix * vec4(transformed, 1.0)).xyz;
  vTpN = normalize(mat3(modelMatrix) * mat3(instanceMatrix) * objectNormal);
#else
  vTpPos = (modelMatrix * vec4(transformed, 1.0)).xyz;
  vTpN = normalize(mat3(modelMatrix) * objectNormal);
#endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D tSideC, tSideN, tSideA, tTopC, tTopN, tTopA;
uniform float uSnowFix, uSideS, uTopS, uMacro, uHeightBlend, uWet, uNrm, uSnowLine, uFarScale, uMetalOverride, uStreaks;
uniform vec2 uTopR, uRough; uniform vec3 uSideTint, uTopTint;
varying vec3 vTpPos; varying vec3 vTpN;
${GLSL_COMMON}
#define PBR_LVL ${LVL}
#define HAS_TOP ${HAS_TOP ? 1 : 0}
vec3 tpWN; vec3 tpArm; vec3 tpNW;
// one set, side projections only (x & z) or top projection (y): albedo, world normal, arm
void tpSample(sampler2D C, sampler2D N, sampler2D A, float s, vec3 w, vec3 wn, out vec3 col, out vec3 nw, out vec3 arm){
  col = vec3(0.0); arm = vec3(0.0);
  vec3 nx = vec3(0.0), ny = vec3(0.0), nz = vec3(0.0);
  vec3 sg = sign(wn + 1e-5);
  if (w.x > 0.004) {
    vec2 uv = vTpPos.zy * s; uv.x *= -sg.x;
    col += texture(C, uv).rgb * w.x;
    #if PBR_LVL > 0
      arm += texture(A, uv).rgb * w.x;
      vec3 t = texture(N, uv).xyz * 2.0 - 1.0; t.x *= -sg.x; t.xy *= uNrm;
      nx = vec3(t.xy + wn.zy, abs(t.z) * wn.x);
    #endif
  }
  if (w.y > 0.004) {
    vec2 uv = vTpPos.xz * s; uv.x *= -sg.y;
    col += texture(C, uv).rgb * w.y;
    #if PBR_LVL > 0
      arm += texture(A, uv).rgb * w.y;
      vec3 t = texture(N, uv).xyz * 2.0 - 1.0; t.x *= -sg.y; t.xy *= uNrm;
      ny = vec3(t.xy + wn.xz, abs(t.z) * wn.y);
    #endif
  }
  if (w.z > 0.004) {
    vec2 uv = vTpPos.xy * s; uv.x *= sg.z;
    col += texture(C, uv).rgb * w.z;
    #if PBR_LVL > 0
      arm += texture(A, uv).rgb * w.z;
      vec3 t = texture(N, uv).xyz * 2.0 - 1.0; t.x *= sg.z; t.xy *= uNrm;
      nz = vec3(t.xy + wn.xy, abs(t.z) * wn.z);
    #endif
  }
  #if PBR_LVL > 0
    nw = normalize(nx.zyx * w.x + ny.xzy * w.y + nz.xyz * w.z);
  #else
    nw = wn; arm = vec3(1.0, 0.85, 0.0);
  #endif
}
`)
      .replace('#include <map_fragment>', /* glsl */`
  vec3 wn = normalize(vTpN);
  ${FLAT ? 'wn = normalize(cross(dFdx(vTpPos), dFdy(vTpPos))); if (dot(wn, vTpN) < 0.0) wn = -wn;' : ''}
  tpWN = wn;
  float dist = length(vTpPos - cameraPosition);
  vec3 bw = pow(abs(wn), vec3(4.0)); bw /= (bw.x + bw.y + bw.z);
  // top coverage from slope (+ noise, + altitude for snow lines)
  float tb = 0.0;
  #if HAS_TOP
    float tn = pFbm(vTpPos.xz * 0.11 + vTpPos.y * 0.07) - 0.5;
    tb = smoothstep(uTopR.x, uTopR.y, wn.y + tn * 0.45 + smoothstep(uSnowLine, uSnowLine + 14.0, vTpPos.y) * 0.35);
  #endif
  vec3 sCol, sN, sArm, tCol = vec3(0.0), tN = wn, tArm = vec3(1.0, 0.9, 0.0);
  vec3 sideW = vec3(bw.x, 0.0, bw.z); float sws = sideW.x + sideW.z;
  // nearly flat faces still use the side texture through a y projection
  sideW = sws > 0.08 ? sideW / sws : vec3(0.0, 1.0, 0.0);
  sCol = vec3(0.0); sN = wn; sArm = vec3(1.0, 0.85, 0.0);
  if (tb < 0.995) {
    tpSample(tSideC, tSideN, tSideA, uSideS, sideW, wn, sCol, sN, sArm);
    #if PBR_LVL > 1
      // large-scale second sample kills visible tiling at distance
      vec3 fCol, fN, fArm;
      float fk = smoothstep(18.0, 70.0, dist) * 0.55;
      if (fk > 0.01) { tpSample(tSideC, tSideN, tSideA, uSideS * uFarScale, sideW, wn, fCol, fN, fArm); sCol = mix(sCol, fCol, fk); sArm = mix(sArm, fArm, fk); }
    #endif
    sCol *= uSideTint;
  }
  #if HAS_TOP
  if (tb > 0.005) {
    tpSample(tTopC, tTopN, tTopA, uTopS, vec3(0.0, 1.0, 0.0), wn, tCol, tN, tArm);
    // snow scan: its dark twig marks read as ink scribbles at game scale -> fill them with snow
    if (uSnowFix > 0.0) {
      float mS = smoothstep(0.3, 0.18, pLum(tCol)) * uSnowFix;
      tCol = mix(tCol, vec3(0.5, 0.515, 0.55), mS); tN = normalize(mix(tN, wn, mS)); tArm.r = mix(tArm.r, 1.0, mS);
      tCol *= 1.0 + 0.55 * uSnowFix;   // fresh-snow albedo, matching the lane floor's snow
    }
    tCol *= uTopTint;
    // height blend: top material settles into cracks (low AO) of the side material
    float hs = sArm.r + (1.0 - tb), ht = tArm.r * 0.6 + tb;
    float m = max(hs, ht) - 0.18;
    float b1 = max(hs - m, 0.0), b2 = max(ht - m, 0.0);
    tb = mix(tb, b2 / max(b1 + b2, 1e-4), uHeightBlend * step(0.005, tb) * step(tb, 0.995));
  }
  #endif
  // weathering on man-made walls: vertical run-off streaks + damp band at the foot
  if (uStreaks > 0.0) {
    float sv = 1.0 - abs(wn.y);
    float st = smoothstep(0.52, 0.85, pFbm(vec2((vTpPos.x + vTpPos.z) * 0.85, vTpPos.y * 0.05)));
    float foot = 1.0 - smoothstep(0.2, 1.6 + pNoise(vTpPos.xz * 0.7) * 0.8, vTpPos.y);
    sCol *= 1.0 - uStreaks * sv * (st * 0.4 + foot * 0.3);
  }
  vec3 tcol = mix(sCol, tCol, tb);
  tpArm = mix(sArm, tArm, tb);
  tpNW = normalize(mix(sN, tN, tb));
  // macro variation (breaks repetition, adds large-scale colour shifts)
  float mv = pFbm(vTpPos.xz * 0.012 + vTpPos.y * 0.004);
  tcol *= mix(1.0, 0.7 + 0.6 * mv, uMacro);
  tcol = mix(tcol, tcol * vec3(1.06, 0.98, 0.92), uMacro * smoothstep(0.55, 0.75, pFbm(vTpPos.xz * 0.004 + 7.0)));
  // wetness darkens porous albedo
  float wetK = uWet * (0.6 + 0.4 * smoothstep(0.3, 0.8, wn.y));
  tcol *= mix(1.0, 0.55, wetK * (1.0 - tpArm.b));
  diffuseColor.rgb *= tcol;
`)
      .replace('#include <roughnessmap_fragment>', /* glsl */`
  float roughnessFactor = roughness * clamp(tpArm.g * mix(uRough.x, uRough.y, tb), 0.04, 1.0);
  roughnessFactor = mix(roughnessFactor, 0.12, wetK * 0.85);
`)
      .replace('#include <metalnessmap_fragment>', /* glsl */`
  float metalnessFactor = uMetalOverride >= 0.0 ? uMetalOverride * mix(0.4, 1.0, tpArm.b) : tpArm.b;
`)
      .replace('#include <normal_fragment_maps>', /* glsl */`
  #if PBR_LVL > 0
    normal = normalize(mat3(viewMatrix) * tpNW);
    #ifdef DOUBLE_SIDED
      normal *= faceDirection;
    #endif
  #endif
`)
      .replace('#include <aomap_fragment>', /* glsl */`
  #if PBR_LVL > 0
  { float tAO = mix(1.0, tpArm.r, 0.85);
    reflectedLight.indirectDiffuse *= tAO;
    reflectedLight.indirectSpecular *= tAO; }
  #endif
`);
  };
  mat.customProgramCacheKey = () => `pbrT${LVL}${HAS_TOP ? 't' : ''}${FLAT ? 'f' : ''}`;
  mat.userData.uniforms = u;
  return mat;
}

const FLOOR_KIND = { sand: 0, snow: 1, asphalt: 2, metal: 3, grass: 4 };

/**
 * Lane floor: geometry attributes aLane (dist, lateral, halfWidth) [+ aSky sky visibility], uv = world xz / tile.
 * Returns null when the path set is not loaded.
 */
export function pbrFloorMaterial(kind, cpDists, { wet = 0, skyVis = true, bounce = null } = {}) {
  const ids = THEME_SETS.floor[kind] || THEME_SETS.floor.sand;
  const A = activeSet(ids[0]);
  const B = activeSet(ids[1]) || A;
  if (!A) return null;
  const k = FLOOR_KIND[kind] ?? 0;
  const lvl = pbrLevel();
  const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, normalMap: A.normalMap });
  const cps = new Float32Array(5);
  cpDists.forEach((d, i) => { if (i < 5) cps[i] = d; });
  // path layer tint (linear multipliers) per kind; snow path = trodden, slightly grey
  const tintA = [[1.06, 0.95, 0.84], [0.86, 0.88, 0.92], [1, 1, 1], [1, 1, 1], [1, 1, 1]][k];
  const u = {
    tAC: { value: A.map }, tAN: { value: A.normalMap }, tAA: { value: A.arm },
    tBC: { value: B.map }, tBN: { value: B.normalMap }, tBA: { value: B.arm },
    uAS: { value: 1 / (PBR_SIZE[ids[0]] ?? 3) }, uBS: { value: 1 / (PBR_SIZE[ids[1]] ?? 3) },
    uTintA: { value: new THREE.Color().setRGB(tintA[0], tintA[1], tintA[2], THREE.LinearSRGBColorSpace) },
    uBounce: { value: bounce ? bounce.clone() : new THREE.Color(0, 0, 0) }, uBounceOn: { value: bounce ? 1 : 0 }, uCp: { value: cps }, uTime: WORLD_TIME,
    uWet: { value: wet }, uSkyVis: { value: skyVis ? 1 : 0 },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aLane;\nattribute float aSky;\nvarying vec3 vLane;\nvarying vec2 vWxz;\nvarying float vSky;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLane = aLane;\nvSky = aSky;\nvWxz = (modelMatrix * vec4(position,1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
uniform sampler2D tAC, tAN, tAA, tBC, tBN, tBA;
uniform float uAS, uBS, uCp[5], uTime, uWet, uSkyVis, uBounceOn; uniform vec3 uTintA, uBounce;
varying vec3 vLane; varying vec2 vWxz; varying float vSky;
${GLSL_COMMON}
#define PBR_LVL ${lvl}
float laneMask(){
  float al = abs(vLane.y), hw = vLane.z;
  float n = pFbm(vWxz*0.12) - 0.5;
  #if ${k} == 0
    return smoothstep(hw*0.42 - 1.5, hw*0.42 + 2.5, al + n*5.0);
  #elif ${k} == 1
    return smoothstep(hw*0.36 - 1.0, hw*0.36 + 3.0, al + n*4.0);
  #elif ${k} == 2
    return step(hw - 2.4, al);
  #elif ${k} == 3
    return step(hw - 1.7, al);
  #else
    return smoothstep(hw*0.3 - 1.0, hw*0.3 + 2.0, al + n*6.0);
  #endif
}
vec3 flCol; vec3 flN; vec3 flArm;
void layer(sampler2D C, sampler2D N, sampler2D A, vec2 uv, out vec3 col, out vec3 nrm, out vec3 arm){
  NT n = ntSetup(uv);
  vec3 ca = textureGrad(C, uv + n.oa, n.dx, n.dy).rgb, cb = textureGrad(C, uv + n.ob, n.dx, n.dy).rgb;
  float w = ntW(n, ca, cb);
  col = mix(ca, cb, w);
  #if PBR_LVL > 0
    nrm = mix(textureGrad(N, uv + n.oa, n.dx, n.dy).xyz, textureGrad(N, uv + n.ob, n.dx, n.dy).xyz, w) * 2.0 - 1.0;
    arm = mix(textureGrad(A, uv + n.oa, n.dx, n.dy).rgb, textureGrad(A, uv + n.ob, n.dx, n.dy).rgb, w);
  #else
    nrm = vec3(0.0, 0.0, 1.0); arm = vec3(1.0, 0.8, 0.0);
  #endif
}
`)
      .replace('#include <map_fragment>', /* glsl */`
  float lm = laneMask();
  vec3 cA = vec3(0.0), nA = vec3(0.0, 0.0, 1.0), aA = vec3(1.0, 0.8, 0.0);
  vec3 cB = vec3(0.0), nB = vec3(0.0, 0.0, 1.0), aB = vec3(1.0, 0.8, 0.0);
  if (lm < 0.995) layer(tAC, tAN, tAA, vWxz * uAS, cA, nA, aA);
  if (lm > 0.005) layer(tBC, tBN, tBA, vWxz * uBS * 0.83 + 0.37, cB, nB, aB);
  cA *= uTintA;
  #if ${k} == 1
    // snow: the scan's dark twig marks read as ink scribbles at game scale -> fill them with snow,
    // and lift the albedo to fresh-snow levels (~0.75 linear) with a faint blue cast in the hollows
    { float mA = smoothstep(0.31, 0.2, pLum(cA)), mB = smoothstep(0.34, 0.22, pLum(cB));
      cA = mix(cA, vec3(0.325, 0.335, 0.36), mA) * 1.6;
      cB = mix(cB, vec3(0.37, 0.38, 0.40), mB) * 1.75;
      nA = mix(nA, vec3(0.0, 0.0, 1.0), mA); aA.r = mix(aA.r, 1.0, mA);
      nB = mix(nB, vec3(0.0, 0.0, 1.0), mB); aB.r = mix(aB.r, 1.0, mB);
      cA = mix(cA * vec3(0.93, 0.96, 1.04), cA, smoothstep(0.2, 0.8, aA.r));
      cB = mix(cB * vec3(0.93, 0.96, 1.04), cB, smoothstep(0.2, 0.8, aB.r)); }
  #endif
  // height-aware blend between path and edge layers
  float hb = lm;
  if (lm > 0.005 && lm < 0.995) {
    float ha = aA.r + (1.0 - lm), hbb = aB.r + lm;
    float m = max(ha, hbb) - 0.2;
    float b1 = max(ha - m, 0.0), b2 = max(hbb - m, 0.0);
    hb = b2 / max(b1 + b2, 1e-4);
  }
  vec3 fc = mix(cA, cB, hb);
  flN = normalize(mix(nA, nB, hb));
  flArm = mix(aA, aB, hb);
  float al = abs(vLane.y), hw = vLane.z, dd = vLane.x;
  float rOverride = -1.0;
  // macro tone variation
  fc *= 0.84 + 0.32 * pFbm(vWxz * 0.03 + 3.1);
  #if ${k} == 0
    // tyre / foot wear: slightly darker, smoother compacted band in the middle
    fc *= mix(1.0, 0.9, (1.0 - smoothstep(0.0, hw * 0.35, al)) * smoothstep(0.4, 0.7, pFbm(vWxz * 0.25)));
  #endif
  #if ${k} == 2
    // curb line + road markings (worn paint)
    float curb = 1.0 - smoothstep(0.0, 0.18, abs(al - (hw - 2.4)));
    fc = mix(fc, vec3(0.3, 0.3, 0.31), curb * 0.85);
    float paint = 0.0; vec3 pc = vec3(0.8);
    if (al < hw - 2.4) {
      float c1 = 1.0 - smoothstep(0.06, 0.1, abs(abs(vLane.y) - 0.18));
      paint = max(paint, c1);
      float dash = step(0.5, fract(dd / 6.0));
      float l2 = (1.0 - smoothstep(0.06, 0.1, abs(al - (hw - 2.4) * 0.5))) * dash;
      float edge = 1.0 - smoothstep(0.07, 0.11, abs(al - (hw - 3.0)));
      paint = max(paint, max(l2, edge));
      if (c1 > 0.0) pc = vec3(0.85, 0.55, 0.08);
      for (int i = 0; i < 5; i++) {
        float z = dd - (uCp[i] - 9.0);
        if (z > 0.0 && z < 3.2) { float zb = step(0.5, fract(vLane.y / 1.1)); paint = max(paint, zb * (1.0 - step(hw - 3.2, al))); pc = vec3(0.8); }
      }
      paint *= smoothstep(0.32, 0.72, pFbm(vWxz * 1.7)) * smoothstep(0.15, 0.45, flArm.r);
    }
    fc = mix(fc, pc, paint * 0.85);
    if (paint > 0.2) { rOverride = mix(flArm.g, 0.45, paint); flN = normalize(mix(flN, vec3(0.0, 0.0, 1.0), paint * 0.7)); }
  #elif ${k} == 3
    float band = step(hw - 2.3, al) * (1.0 - step(hw - 1.7, al));
    float stripe = step(0.5, fract((dd + al * sign(vLane.y)) / 1.2));
    vec3 hz = mix(vec3(0.02), vec3(0.75, 0.5, 0.04), stripe);
    float wear = smoothstep(0.25, 0.6, pFbm(vWxz * 1.3));
    fc = mix(fc, hz, band * wear);
    float walk = (1.0 - smoothstep(0.08, 0.12, abs(al - (hw - 3.2)))) * step(0.35, fract(dd / 3.0)) * wear;
    fc = mix(fc, vec3(0.7, 0.45, 0.04), walk * 0.8);
    if (band * wear + walk > 0.3) rOverride = 0.55;
  #endif
  // wetness + puddles (rain maps)
  float wet = uWet;
  float puddle = 0.0;
  if (wet > 0.0) {
    float pn = pFbm(vWxz * 0.09 + 11.0) + (flArm.r - 0.7) * 0.25;
    puddle = smoothstep(0.56, 0.6, pn) * wet * (1.0 - step(hw - 0.5, al));
    fc *= mix(1.0, 0.62, wet);
    fc = mix(fc, fc * 0.45, puddle);
  }
  // contact darkening at the wall foot
  fc *= mix(1.0, 0.6, smoothstep(hw - 1.4, hw + 0.2, al));
  diffuseColor.rgb *= fc;
  float floorRough = rOverride >= 0.0 ? rOverride : flArm.g;
  floorRough = mix(floorRough, floorRough * 0.45, wet);
  floorRough = mix(floorRough, 0.07, puddle);
  #if ${k} == 1 && PBR_LVL > 1
    // ice-crystal glints: sparse tiny mirror facets, faded out once a cell gets smaller than a pixel
    { vec2 gc = vWxz * 55.0; vec2 gi = floor(gc);
      float gh = pHash(gi), gk = step(0.975, gh) * (1.0 - smoothstep(0.35, 0.9, length(fwidth(gc))));
      gk *= smoothstep(0.32, 0.08, length(fract(gc) - 0.5));
      if (gk > 0.0) { vec2 gd = vec2(pHash(gi + 3.7), pHash(gi + 9.1)) * 2.0 - 1.0;
        flN = normalize(mix(flN, normalize(vec3(gd * 0.6, 1.0)), gk)); floorRough = mix(floorRough, 0.04, gk); } }
  #endif
  flN = normalize(mix(flN, vec3(0.0, 0.0, 1.0), puddle));
`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * clamp(floorRough, 0.03, 1.0);')
      .replace('#include <metalnessmap_fragment>', `float metalnessFactor = ${k === 3 ? 'flArm.b' : '0.0'};`)
      .replace('#include <normal_fragment_maps>', /* glsl */`
  #if PBR_LVL > 0
    normal = normalize(tbn * flN);
  #endif
`)
      .replace('#include <aomap_fragment>', /* glsl */`
  { float ao = mix(1.0, flArm.r, 0.8);
    float sky = mix(1.0, clamp(vSky, 0.0, 1.0), uSkyVis);
    // occluded part of the hemisphere sees the walls: their reflected light instead of the sky's
    reflectedLight.indirectDiffuse = reflectedLight.indirectDiffuse * ao * sky + uBounceOn * (1.0 - sky) * ao * uBounce * diffuseColor.rgb;
    reflectedLight.indirectSpecular *= ao * mix(1.0, sky, 0.6); }
`);
  };
  mat.customProgramCacheKey = () => `pbrF${k}${lvl}`;
  mat.userData.uniforms = u;
  return mat;
}

/** Single-set world-space triplanar material for static props (rock, concrete, rust...). null if not loaded. */
export function pbrPropMaterial(setId, { tint = 0xffffff, metalness, rough = 1, side = THREE.FrontSide, macro = 0.25, size, envBoost = 1, top = null, topMin = 0.6, topMax = 0.85, vertexColors = false, streaks = 0 } = {}) {
  const m = pbrTerrainMaterial({ side: setId, top, sideSize: size, tint, metalness, sideRough: rough, topRough: 1, macro, envBoost, topMin, topMax, vertexColors, heightBlend: 0.6, streaks });
  if (m) m.side = side;
  return m;
}
