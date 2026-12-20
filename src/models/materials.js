// Shared material + procedural texture helpers for all models. Materials
// returned by `shared*` functions are cached and flagged userData.shared so
// disposeObject() leaves them alone. Model files may create their own
// materials too — prefer these helpers for a consistent look.
import * as THREE from 'three';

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
