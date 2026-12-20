// World materials: lane floor (path/edge blend + markings), triplanar terrain,
// vegetation sway, slag / water / neon shaders. All built per world and
// disposed with it (textures come from textures.js caches and are shared).
import * as THREE from 'three';
import { floorTextures, terrainTextures } from './textures.js';
import { pbrFloorMaterial, pbrTerrainMaterial, THEME_SETS, PBR_SIZE } from './pbr.js';

/** Shared time uniform for every animated world shader (updated by World.update). */
export const WORLD_TIME = { value: 0 };

const GLSL_NOISE = /* glsl */`
float wHash(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float wNoise(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f);
  return mix(mix(wHash(i), wHash(i+vec2(1,0)), f.x), mix(wHash(i+vec2(0,1)), wHash(i+vec2(1,1)), f.x), f.y); }
float wFbm(vec2 p){ float v=0.0, a=0.5; for(int i=0;i<4;i++){ v+=a*wNoise(p); p*=2.03; a*=0.5; } return v; }
`;

const FLOOR_KIND = { sand: 0, snow: 1, asphalt: 2, metal: 3, grass: 4 };

/**
 * Lane floor material. Geometry needs attribute aLane = (dist, lateral, halfWidth) and uv = world xz / tile.
 * cpDists: chokepoint distances (for crossings / markings).
 */
export function floorMaterial(kind, cpDists, opts = {}) {
  return pbrFloorMaterial(kind, cpDists, opts) || procFloorMaterial(kind, cpDists, opts);
}
/** Procedural fallback floor (used when the photographic texture sets failed to load). */
export function procFloorMaterial(kind, cpDists) {
  const tex = floorTextures(kind);
  const k = FLOOR_KIND[kind] ?? 0;
  const mat = new THREE.MeshStandardMaterial({
    map: tex.a.map, normalMap: tex.a.normal, roughness: 1, metalness: kind === 'metal' ? 0.75 : 0,
    normalScale: new THREE.Vector2(1, 1).multiplyScalar(kind === 'snow' ? 0.6 : 1),
  });
  const cps = new Float32Array(5);
  cpDists.forEach((d, i) => { if (i < 5) cps[i] = d; });
  const uniforms = { mapB: { value: tex.b.map }, normalB: { value: tex.b.normal }, uCp: { value: cps }, uTime: WORLD_TIME };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute vec3 aLane;\nvarying vec3 vLane;\nvarying vec2 vWxz;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvLane = aLane;\nvWxz = (modelMatrix * vec4(position,1.0)).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D mapB; uniform sampler2D normalB; uniform float uCp[5]; uniform float uTime;\nvarying vec3 vLane; varying vec2 vWxz;\n${GLSL_NOISE}
float laneMask(){
  float al = abs(vLane.y), hw = vLane.z;
  float n = wFbm(vWxz*0.12) - 0.5;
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
}`)
      .replace('#include <map_fragment>', `
  float lm = laneMask();
  vec4 cA = texture2D(map, vMapUv);
  vec4 cB = texture2D(mapB, vMapUv * 0.9 + 0.37);
  vec4 fc = mix(cA, cB, lm);
  float al = abs(vLane.y), hw = vLane.z, dd = vLane.x;
  float rOverride = -1.0;
  // macro tone variation
  fc.rgb *= 0.86 + 0.28 * wFbm(vWxz * 0.035 + 3.1);
  #if ${k} == 2
    // curb line + road markings
    float curb = 1.0 - smoothstep(0.0, 0.18, abs(al - (hw - 2.4)));
    fc.rgb = mix(fc.rgb, vec3(0.32,0.32,0.34), curb * 0.85);
    float paint = 0.0; vec3 pc = vec3(0.85);
    if (al < hw - 2.4) {
      float c1 = 1.0 - smoothstep(0.06, 0.1, abs(abs(vLane.y) - 0.18));
      paint = max(paint, c1);
      float dash = step(0.5, fract(dd / 6.0));
      float l2 = (1.0 - smoothstep(0.06, 0.1, abs(al - (hw - 2.4) * 0.5))) * dash;
      float edge = 1.0 - smoothstep(0.07, 0.11, abs(al - (hw - 3.0)));
      paint = max(paint, max(l2, edge));
      if (c1 > 0.0) pc = vec3(0.95, 0.68, 0.12);
      for (int i = 0; i < 5; i++) {
        float z = dd - (uCp[i] - 9.0);
        if (z > 0.0 && z < 3.2) { float zb = step(0.5, fract(vLane.y / 1.1)); paint = max(paint, zb * (1.0 - step(hw - 3.2, al))); pc = vec3(0.85); }
      }
      float wear = smoothstep(0.35, 0.7, wFbm(vWxz * 1.7));
      paint *= wear;
    }
    fc.rgb = mix(fc.rgb, pc, paint * 0.8);
    if (paint > 0.2) rOverride = mix(cA.a, 0.5, paint);
  #elif ${k} == 3
    // hazard stripe band at the grating edge + yellow walkway lines
    float band = step(hw - 2.3, al) * (1.0 - step(hw - 1.7, al));
    float stripe = step(0.5, fract((dd + al * sign(vLane.y)) / 1.2));
    vec3 hz = mix(vec3(0.02), vec3(0.85, 0.6, 0.06), stripe);
    float wear = smoothstep(0.25, 0.6, wFbm(vWxz * 1.3));
    fc.rgb = mix(fc.rgb, hz, band * wear);
    float walk = (1.0 - smoothstep(0.08, 0.12, abs(al - (hw - 3.2)))) * step(0.35, fract(dd / 3.0)) * wear;
    fc.rgb = mix(fc.rgb, vec3(0.8, 0.55, 0.05), walk * 0.8);
    if (band * wear + walk > 0.3) rOverride = 0.6;
  #endif
  // contact darkening near the walls
  fc.rgb *= mix(1.0, 0.55, smoothstep(hw - 1.6, hw + 0.2, al));
  diffuseColor *= vec4(fc.rgb, 1.0);
  float floorRough = rOverride >= 0.0 ? rOverride : fc.a;
`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * max(0.03, floorRough);')
      .replace('#include <normal_fragment_maps>', `
  vec3 mapN = mix(texture2D(normalMap, vNormalMapUv).xyz, texture2D(normalB, vNormalMapUv * 0.9 + 0.37).xyz, lm) * 2.0 - 1.0;
  mapN.xy *= normalScale * (1.0 - smoothstep(0.2, 0.05, floorRough) * 0.85);
  normal = normalize(tbn * mapN);
`);
  };
  mat.customProgramCacheKey = () => `wfloor${k}`;
  return mat;
}

/**
 * Triplanar terrain material (cliffs, walls, far terrain): side texture projected on xy/zy, top texture on xz,
 * blended by world normal. Vertex colours tint (AO / macro variation).
 */
// per terrain kind: tint of the photographic side/top layers and extra settings
const PBR_TERRAIN = {
  canyon: { tint: 0xffeee0, topTint: 0xfff0e0, heightBlend: 0.7 },
  ice: { tint: 0xdfe6ee, topTint: 0xf6f9ff, sideRough: 0.8, snowLine: 9 },
  concrete: { tint: 0xdcdde0, topTint: 0xd8e8c8, heightBlend: 0.8, streaks: 1.5 },
  industrial: { tint: 0xd8d0c8, topTint: 0xffffff, metal: 0.65, streaks: 0.8 },
};
export function terrainMaterial(kind, opts = {}) {
  const sets = THEME_SETS.terrain[kind];
  if (sets) {
    const { sideScale = 1 / 24, topScale = 1 / 10, topMin = 0.55, topMax = 0.8, metalness, envBoost = 1, sideOnly = false } = opts;
    const cfg = PBR_TERRAIN[kind] || {};
    const mul = Math.max(1, (1 / sideScale) / 14);
    const tmul = Math.max(1, (1 / topScale) / 9);
    const m = pbrTerrainMaterial({
      side: sets[0], top: sideOnly ? null : sets[1], sideSize: (PBR_SIZE[sets[0]] ?? 4) * mul, topSize: (PBR_SIZE[sets[1]] ?? 3) * tmul,
      topMin, topMax, tint: cfg.tint, topTint: cfg.topTint, metalness: metalness ?? cfg.metal, envBoost,
      heightBlend: cfg.heightBlend ?? 0.5, sideRough: cfg.sideRough ?? 1, snowLine: cfg.snowLine, macro: 0.35 + (mul - 1) * 0.1, streaks: cfg.streaks ?? 0,
    });
    if (m) return m;
  }
  return procTerrainMaterial(kind, opts);
}
/** Procedural fallback terrain material (original look). */
export function procTerrainMaterial(kind, { sideScale = 1 / 24, topScale = 1 / 10, topMin = 0.55, topMax = 0.8, flat = false, metalness = 0, envBoost = 1, color = 0xffffff, sideOnly = false } = {}) {
  const tex = terrainTextures(kind);
  const mat = new THREE.MeshStandardMaterial({ color, roughness: 1, metalness, flatShading: flat, vertexColors: true });
  mat.envMapIntensity = envBoost;
  const uniforms = {
    tpSide: { value: tex.side.map }, tpTop: { value: tex.top.map },
    tpSideScale: { value: sideScale }, tpTopScale: { value: topScale }, tpTopRange: { value: new THREE.Vector2(topMin, topMax) },
  };
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vTpPos;\nvarying vec3 vTpN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvTpPos = (modelMatrix * vec4(transformed,1.0)).xyz;\nvTpN = normalize(mat3(modelMatrix) * objectNormal);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nuniform sampler2D tpSide; uniform sampler2D tpTop; uniform float tpSideScale; uniform float tpTopScale; uniform vec2 tpTopRange;\nvarying vec3 vTpPos; varying vec3 vTpN;\n${GLSL_NOISE}`)
      .replace('#include <map_fragment>', `
  vec3 tn = normalize(vTpN);
  vec3 bw = pow(abs(tn), vec3(4.0));
  vec4 sx = texture2D(tpSide, vTpPos.zy * tpSideScale);
  vec4 sz = texture2D(tpSide, vTpPos.xy * tpSideScale);
  vec4 side = (sx * bw.x + sz * bw.z) / max(bw.x + bw.z, 1e-4);
  ${sideOnly ? 'vec4 tc = side;' : `
  vec4 top = texture2D(tpTop, vTpPos.xz * tpTopScale);
  float tb = smoothstep(tpTopRange.x, tpTopRange.y, tn.y + (wNoise(vTpPos.xz * 0.15) - 0.5) * 0.35);
  vec4 tc = mix(side, top, tb);`}
  tc.rgb *= 0.78 + 0.44 * wFbm(vTpPos.xz * 0.018 + vTpPos.y * 0.01);
  diffuseColor *= vec4(tc.rgb, 1.0);
  float tpRough = tc.a;
`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = roughness * max(0.04, tpRough);');
  };
  mat.customProgramCacheKey = () => `wterrain${kind}${sideOnly ? 's' : ''}`;
  return mat;
}

/** Adds vertex sway (attribute aSway 0..1) to a standard material. */
export function addSway(mat, { amp = 0.25, freq = 1.6 } = {}) {
  mat.userData.sway = true;
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (sh, r) => {
    prev?.call(mat, sh, r);
    sh.uniforms.uTime = WORLD_TIME;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\nattribute float aSway;\nuniform float uTime;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  { vec3 swp = position; float ph = uTime * ${freq.toFixed(3)} + swp.x * 0.23 + swp.z * 0.19;
    float s = aSway * aSway * ${amp.toFixed(3)};
    transformed.x += (sin(ph) + 0.4 * sin(ph * 2.7 + 1.3)) * s;
    transformed.z += (cos(ph * 0.83) + 0.3 * sin(ph * 3.1)) * s * 0.8; }`);
  };
  const prevKey = mat.customProgramCacheKey?.bind(mat);
  mat.customProgramCacheKey = () => `${prevKey ? prevKey() : ''}sway${amp}${freq}`;
  return mat;
}

/** Molten slag surface: flowing bright noise, blooms. Geometry uv.x along flow. */
export function slagMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: WORLD_TIME },
    vertexShader: /* glsl */`varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; gl_Position = projectionMatrix*viewMatrix*w; }`,
    fragmentShader: /* glsl */`uniform float uTime; varying vec2 vUv; varying vec3 vW; ${GLSL_NOISE}
      void main(){
        vec2 p = vW.xz * 0.35;
        float n = wFbm(p + vec2(uTime*0.15, uTime*0.05));
        float m = wFbm(p * 2.3 - vec2(uTime*0.22, -uTime*0.1) + n);
        float crust = smoothstep(0.42, 0.62, m);
        float pulse = 0.85 + 0.15*sin(uTime*1.7 + vW.x*0.3 + vW.z*0.2);
        vec3 hot = mix(vec3(4.5, 1.3, 0.18), vec3(6.0, 3.2, 0.7), n) * pulse;
        vec3 col = mix(hot, vec3(0.05, 0.025, 0.02), crust * 0.92);
        gl_FragColor = vec4(col, 1.0);
      }`,
    toneMapped: false,
  });
}

/** Falling water / spillway: scrolling foam streaks. uv.y = along flow (metres). */
export function waterfallMaterial() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: WORLD_TIME, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 1000 } },
    vertexShader: /* glsl */`varying vec2 vUv; varying float vFog; void main(){ vUv = uv; vec4 mv = modelViewMatrix*vec4(position,1.0); vFog = -mv.z; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: /* glsl */`uniform float uTime; uniform vec3 fogColor; uniform float fogNear; uniform float fogFar; varying vec2 vUv; varying float vFog; ${GLSL_NOISE}
      void main(){
        float s = wFbm(vec2(vUv.x * 3.0, vUv.y * 0.25 + uTime * 1.6));
        float s2 = wNoise(vec2(vUv.x * 12.0, vUv.y * 0.6 + uTime * 2.4));
        vec3 col = mix(vec3(0.18, 0.32, 0.36), vec3(0.85, 0.95, 1.0), smoothstep(0.35, 0.75, s * 0.7 + s2 * 0.4));
        col = mix(col, fogColor, smoothstep(fogNear, fogFar, vFog));
        gl_FragColor = vec4(col, 0.92);
      }`,
    transparent: true,
    fog: true,
  });
}

/** Flat, emissive (bloom) colour material owned by the world. */
export function glowMat(color, intensity = 2.5, { transparent = false, opacity = 1, side = THREE.FrontSide } = {}) {
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), toneMapped: false, transparent, opacity, side, depthWrite: !transparent });
  m.userData.noShadow = true;
  m.userData.baseColor = m.color.clone();
  if (!transparent) { m.userData.tintKey = 'glow'; m.userData.tint = m.color.clone(); }
  return m;
}
/** Vertex-coloured glow material shared by every opaque glow (colour baked into vertices). */
export function glowAllMat() {
  const m = new THREE.MeshBasicMaterial({ color: 0xffffff, vertexColors: true, toneMapped: false });
  m.userData.noShadow = true;
  m.name = 'glowAll';
  return m;
}
