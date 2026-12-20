// Loader for the realistic player assets in public/models/player/ (Microsoft Rocketbox
// soldiers, MIT; see public/models/LICENSE-ROCKETBOX.md). Every loader resolves to null
// (never rejects) so callers keep their procedural fallback when a file is missing.
//
//   loadSoldier(variant 'a'|'b') -> Promise<{scene, variant}|null>  (template: clone with SkeletonUtils.clone)
//   loadArms() -> Promise<{scene}|null>                              first-person arms (skinned, arms-only)
//   loadAnims() -> Promise<THREE.AnimationClip[]|null>               clips baked onto the Rocketbox rig
//   playerModelsEnabled() -> bool                                    ?models=proc (or localStorage) turns them off
//   soldierModelsEnabled() -> bool                                   realistic squad-mates, opt-in with ?models=real
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const BASE = (() => {
  let b = (import.meta.env && import.meta.env.BASE_URL) || './';
  if (!b.endsWith('/')) b += '/';
  return b;
})();
export const modelUrl = (p) => `${BASE}models/player/${p}`;

let flag = null;
/** Realistic player models on unless `?models=proc` (or localStorage swhaip.models = 'proc'). */
export function playerModelsEnabled() {
  if (flag !== null) return flag;
  let v = null;
  try { v = new URLSearchParams(location.search).get('models'); } catch { /* no location */ }
  try { v = v || localStorage.getItem('swhaip.models'); } catch { /* no storage */ }
  flag = v !== 'proc';
  return flag;
}

/** Realistic third-person soldiers: off by default (squad-mates use the procedural robot trooper).
 *  Opt in with `?models=real` (or localStorage swhaip.models = 'real'). */
export function soldierModelsEnabled() {
  if (!playerModelsEnabled()) return false;
  let v = null;
  try { v = new URLSearchParams(location.search).get('models'); } catch { /* no location */ }
  try { v = v || localStorage.getItem('swhaip.models'); } catch { /* no storage */ }
  return v === 'real';
}

let loader = null;
function gltfLoader() {
  if (!loader) { loader = new GLTFLoader(); loader.setMeshoptDecoder(MeshoptDecoder); }
  return loader;
}
const cache = new Map();
function once(key, fn) {
  if (!cache.has(key)) cache.set(key, fn().catch((e) => { console.warn('[player-models]', key, e?.message || e); return null; }));
  return cache.get(key);
}
function markShared(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    o.geometry.userData.shared = true;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of ms) {
      m.userData.shared = true;
      for (const k of ['map', 'normalMap', 'roughnessMap', 'metalnessMap']) if (m[k]) m[k].userData.shared = true;
    }
  });
}
function tuneMaterials(root, aniso = 4) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const ms = Array.isArray(o.material) ? o.material : [o.material];
    for (const m of ms) {
      // cloth / skin: no metal, a touch of sheen-like roughness floor
      m.metalness = 0;
      m.roughness = 1;
      if (m.map) m.map.anisotropy = aniso;
      if (m.normalMap) m.normalMap.anisotropy = aniso;
    }
  });
}

export function loadSoldier(variant = 'a') {
  if (!playerModelsEnabled()) return Promise.resolve(null);
  return once(`soldier_${variant}`, async () => {
    const g = await gltfLoader().loadAsync(modelUrl(`soldier_${variant}.glb`));
    tuneMaterials(g.scene, 4);
    markShared(g.scene);
    return { scene: g.scene, variant };
  });
}

let armsReady = null;
/** The loaded first-person arms template, or null while loading / disabled / failed. */
export function getArmsSync() { return armsReady; }
export function loadArms() {
  if (!playerModelsEnabled()) return Promise.resolve(null);
  return once('arms', async () => {
    const g = await gltfLoader().loadAsync(modelUrl('arms.glb'));
    tuneMaterials(g.scene, 8);
    markShared(g.scene);
    armsReady = { scene: g.scene };
    return armsReady;
  });
}

export function loadAnims() {
  return once('anims', async () => {
    const r = await fetch(modelUrl('anims.json'));
    if (!r.ok) throw new Error(`anims.json ${r.status}`);
    return decodeClips(await r.json());
  });
}

/** Compact clip JSON (see qa bake): {fps, clips:[{name, frames, tracks:[[node, 'q'|'p', values...]]}]}. */
export function decodeClips(data) {
  const fps = data.fps || 30;
  return data.clips.map((c) => {
    const times = new Float32Array(c.frames);
    for (let i = 0; i < c.frames; i++) times[i] = i / fps;
    const tracks = c.tracks.map(([node, kind, vals]) => {
      const v = new Float32Array(vals.length);
      const s = kind === 'q' ? 1 / 10000 : 1 / 1000;
      for (let i = 0; i < vals.length; i++) v[i] = vals[i] * s;
      return kind === 'q' ? new THREE.QuaternionKeyframeTrack(`${node}.quaternion`, times, v) : new THREE.VectorKeyframeTrack(`${node}.position`, times, v);
    });
    return new THREE.AnimationClip(c.name, (c.frames - 1) / fps, tracks);
  });
}
