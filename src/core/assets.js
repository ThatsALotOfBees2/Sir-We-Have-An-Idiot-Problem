// Runtime asset loader for the build-time CC0 assets in public/assets/ (see
// public/assets/CREDITS.md and src/world/tools/build_assets.py). Everything is
// fetched same-origin, relative to the app's base URL (works on GitHub Pages).
//
//   loadTexture(path, {srgb, repeat, anisotropy, mipmaps}) -> Promise<THREE.Texture|null>
//   loadHDR(path, {float}) -> Promise<THREE.DataTexture|null>   (equirect, linear)
//   loadJSON(path) -> Promise<object|null>
//   loadPBRSet(id, {res, anisotropy}) -> Promise<{map, normalMap, roughnessMap, metalnessMap, aoMap, arm, id, res}|null>
//        arm = AO (R) / roughness (G) / metalness (B) packed texture (glTF ORM layout), shared by
//        roughnessMap / metalnessMap / aoMap. 'res' '2k' falls back to 1k when a set has no 2k files.
//   hasPBRSet(id, res) -> bool (after the manifest is loaded: loadManifest())
//   preload(list, onProgress) -> Promise   list items: 'tex/<id>' | {pbr:id, res} | {hdr:path} | {tex:path, srgb} | {json:path}
//   retain(texOrSet) / release(texOrSet)   ref counting: GPU memory is freed when the count drops to 0
//        (the decoded image stays cached, so a later run re-uploads it without re-downloading).
//
// Every loader resolves to null (never rejects) when a file is missing or fails to decode:
// callers fall back to procedural textures, the game never breaks on a missing asset.
// All returned textures are shared: userData.shared = true (disposeObject() leaves them alone).
import * as THREE from 'three';
import { HDRLoader } from 'three/addons/loaders/HDRLoader.js';

const BASE = (() => {
  let b = (import.meta.env && import.meta.env.BASE_URL) || './';
  if (!b.endsWith('/')) b += '/';
  return b;
})();
/** URL of a file in public/assets (path relative to the assets folder). */
export function assetUrl(path) { return `${BASE}assets/${path.replace(/^\/+/, '')}`; }

const cache = new Map();        // key -> Promise<result|null>
const refs = new Map();         // Texture -> count
let manifest = null;
let manifestP = null;
let maxAniso = 8;

/** Optional: tell the loader the renderer's max anisotropy (clamps requests). */
export function setRenderer(renderer) {
  try { maxAniso = renderer.capabilities.getMaxAnisotropy() || 8; } catch { /* ignore */ }
}

// Off-thread decode via createImageBitmap (Safari's option support is unreliable -> plain <img> there).
const canBitmap = typeof createImageBitmap === 'function' && typeof navigator !== 'undefined'
  && !(/^((?!chrome|android).)*safari/i.test(navigator.userAgent));

function fetchBitmap(url) {
  return fetch(url).then((r) => { if (!r.ok) throw new Error(`${r.status} ${url}`); return r.blob(); })
    .then((b) => createImageBitmap(b, { imageOrientation: 'flipY', premultiplyAlpha: 'none', colorSpaceConversion: 'none' }));
}
function fetchImage(url) {
  return new Promise((res, rej) => {
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => res(im);
    im.onerror = () => rej(new Error(`failed ${url}`));
    im.src = url;
  });
}

/** Load an image texture (cached per path + colour space). */
export function loadTexture(path, { srgb = true, repeat = true, anisotropy = 8, mipmaps = true } = {}) {
  const key = `t:${path}:${srgb ? 's' : 'l'}:${mipmaps ? 'm' : 'n'}`;
  let p = cache.get(key);
  if (!p) {
    const url = assetUrl(path);
    p = (canBitmap ? fetchBitmap(url) : fetchImage(url)).then((img) => {
      const t = new THREE.Texture(img);
      t.flipY = !canBitmap;                       // ImageBitmaps were flipped at decode
      t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
      t.wrapS = t.wrapT = repeat ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
      t.generateMipmaps = mipmaps;
      t.minFilter = mipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
      t.magFilter = THREE.LinearFilter;
      t.anisotropy = Math.min(anisotropy, maxAniso);
      t.userData.shared = true;
      t.userData.assetKey = key;
      t.name = path;
      t.needsUpdate = true;
      return t;
    }).catch((e) => { console.warn('[assets] texture failed:', path, e.message || e); cache.delete(key); return null; });
    cache.set(key, p);
  } else if (anisotropy) {
    p.then((t) => { if (t && t.anisotropy < anisotropy) t.anisotropy = Math.min(anisotropy, maxAniso); });
  }
  return p;
}

/** Load a Radiance .hdr as an equirectangular DataTexture (HalfFloat by default, FloatType with {float:true}). */
export function loadHDR(path, { float = false } = {}) {
  const key = `h:${path}:${float ? 'f' : 'h'}`;
  let p = cache.get(key);
  if (!p) {
    const loader = new HDRLoader();
    if (float) loader.setDataType(THREE.FloatType);
    p = loader.loadAsync(assetUrl(path)).then((t) => {
      t.mapping = THREE.EquirectangularReflectionMapping;
      t.userData.shared = true;
      t.userData.assetKey = key;
      t.name = path;
      return t;
    }).catch((e) => { console.warn('[assets] hdr failed:', path, e.message || e); cache.delete(key); return null; });
    cache.set(key, p);
  }
  return p;
}

export function loadJSON(path) {
  const key = `j:${path}`;
  let p = cache.get(key);
  if (!p) {
    p = fetch(assetUrl(path)).then((r) => { if (!r.ok) throw new Error(String(r.status)); return r.json(); })
      .catch((e) => { console.warn('[assets] json failed:', path, e.message || e); cache.delete(key); return null; });
    cache.set(key, p);
  }
  return p;
}

/** public/assets/manifest.json ({hdri: {theme: id}, tex: {id: ['1k','2k']}}), cached. */
export function loadManifest() {
  if (!manifestP) manifestP = loadJSON('manifest.json').then((m) => { manifest = m || { hdri: {}, tex: {} }; return manifest; });
  return manifestP;
}
export function hasPBRSet(id, res = '1k') { return !!manifest?.tex?.[id]?.includes(res); }

/**
 * PBR set from public/assets/tex/<id>/: col (sRGB albedo), nrm (OpenGL normal), arm (AO/rough/metal).
 * Resolves null if the colour or normal map is missing.
 */
export function loadPBRSet(id, { res = '1k', anisotropy = 8 } = {}) {
  const key = `p:${id}:${res}`;
  let p = cache.get(key);
  if (!p) {
    p = loadManifest().then((m) => {
      if (m && m.tex && !m.tex[id]) { console.warn('[assets] unknown PBR set', id); return null; }
      const r = m?.tex?.[id]?.includes(res) ? res : '1k';
      return Promise.all([
        loadTexture(`tex/${id}/col_${r}.webp`, { srgb: true, anisotropy }),
        loadTexture(`tex/${id}/nrm_${r}.webp`, { srgb: false, anisotropy }),
        loadTexture(`tex/${id}/arm_1k.webp`, { srgb: false, anisotropy }),
      ]).then(([map, normalMap, arm]) => {
        if (!map || !normalMap) return null;
        return { id, res: r, map, normalMap, arm, roughnessMap: arm, metalnessMap: arm, aoMap: arm };
      });
    });
    cache.set(key, p);
  }
  return p;
}

function texturesOf(x) {
  if (!x) return [];
  if (x.isTexture) return [x];
  return [...new Set([x.map, x.normalMap, x.arm].filter(Boolean))];
}
/** Increment the reference count of a texture or PBR set. */
export function retain(x) { for (const t of texturesOf(x)) refs.set(t, (refs.get(t) || 0) + 1); return x; }
/** Decrement; at 0 the GPU copy is freed (three re-uploads it if the cached texture is used again). */
export function release(x) {
  for (const t of texturesOf(x)) {
    const n = (refs.get(t) || 0) - 1;
    if (n <= 0) { refs.delete(t); t.dispose(); } else refs.set(t, n);
  }
}

/** Preload a list of assets; onProgress(done, total). Never rejects. */
export function preload(list = [], onProgress = null) {
  let done = 0;
  const total = list.length;
  const step = (r) => { done++; onProgress?.(done, total); return r; };
  return Promise.all(list.map((it) => {
    let p;
    if (typeof it === 'string') p = it.startsWith('tex/') && !it.includes('.') ? loadPBRSet(it.slice(4)) : loadTexture(it);
    else if (it.pbr) p = loadPBRSet(it.pbr, it);
    else if (it.hdr) p = loadHDR(it.hdr, it);
    else if (it.json) p = loadJSON(it.json);
    else if (it.tex) p = loadTexture(it.tex, it);
    else p = Promise.resolve(null);
    return p.then(step, () => step(null));
  }));
}
