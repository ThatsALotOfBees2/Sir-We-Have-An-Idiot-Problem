import * as THREE from 'three';

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const invLerp = (a, b, v) => clamp((v - a) / (b - a), 0, 1);
export const smoothstep = (a, b, v) => { const t = invLerp(a, b, v); return t * t * (3 - 2 * t); };
/** Frame-rate independent exponential smoothing. lambda ~ 1/response-time. */
export const damp = (a, b, lambda, dt) => lerp(a, b, 1 - Math.exp(-lambda * dt));
export const dampAngle = (a, b, lambda, dt) => a + wrapAngle(b - a) * (1 - Math.exp(-lambda * dt));
export const wrapAngle = (a) => { while (a > Math.PI) a -= Math.PI * 2; while (a < -Math.PI) a += Math.PI * 2; return a; };
export const rand = (a = 0, b = 1) => a + Math.random() * (b - a);
export const randInt = (a, b) => Math.floor(rand(a, b + 1));
export const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];
export const chance = (p) => Math.random() < p;

/** Seeded PRNG (mulberry32) for deterministic map decoration. */
export function seeded(seed) {
  let s = typeof seed === 'string' ? hashString(seed) : seed >>> 0;
  const next = () => {
    s |= 0; s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  next.range = (a, b) => a + next() * (b - a);
  next.int = (a, b) => Math.floor(a + next() * (b - a + 1));
  next.pick = (arr) => arr[Math.floor(next() * arr.length)];
  return next;
}
export function hashString(str) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Weighted pick from [{weight, ...}] or (items, weightFn). */
export function weightedPick(items, weightFn = (x) => x.weight, rng = Math.random) {
  let total = 0;
  for (const it of items) total += Math.max(0, weightFn(it));
  if (total <= 0) return items[0];
  let r = rng() * total;
  for (const it of items) { r -= Math.max(0, weightFn(it)); if (r <= 0) return it; }
  return items[items.length - 1];
}

/** Random unit vector in a cone around `dir` with half-angle `angle` (radians). */
const _t1 = new THREE.Vector3(), _t2 = new THREE.Vector3();
export function coneDirection(dir, angle, out = new THREE.Vector3()) {
  if (angle <= 0) return out.copy(dir);
  const up = Math.abs(dir.y) < 0.99 ? _t1.set(0, 1, 0) : _t1.set(1, 0, 0);
  const right = _t2.crossVectors(dir, up).normalize();
  up.crossVectors(right, dir).normalize();
  const r = Math.sqrt(Math.random()) * Math.tan(angle);
  const th = Math.random() * Math.PI * 2;
  return out.copy(dir).addScaledVector(right, Math.cos(th) * r).addScaledVector(up, Math.sin(th) * r).normalize();
}

/** Ray vs sphere. Returns distance along ray or -1. dir must be normalized. */
export function raySphere(origin, dir, center, radius) {
  const ox = origin.x - center.x, oy = origin.y - center.y, oz = origin.z - center.z;
  const b = ox * dir.x + oy * dir.y + oz * dir.z;
  const c = ox * ox + oy * oy + oz * oz - radius * radius;
  const h = b * b - c;
  if (h < 0) return -1;
  const s = Math.sqrt(h);
  let t = -b - s;
  if (t < 0) t = -b + s;
  return t < 0 ? -1 : t;
}

/** 2D closest point on segment ab to p (XZ plane); returns t in [0,1]. */
export function segmentClosestT(ax, az, bx, bz, px, pz) {
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz;
  if (len2 < 1e-9) return 0;
  return clamp(((px - ax) * dx + (pz - az) * dz) / len2, 0, 1);
}

export function formatNumber(n) { return Math.round(n).toLocaleString('en-US'); }

/** Dispose every geometry/material/texture under an object. Shared resources
 *  can opt out with object.userData.shared = true (or material.userData.shared). */
export function disposeObject(root) {
  root.traverse((o) => {
    if (o.userData?.shared) return;
    if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose();
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      if (m.userData?.shared) continue;
      for (const k in m) { const v = m[k]; if (v && v.isTexture && !v.userData?.shared) v.dispose(); }
      m.dispose();
    }
  });
}

/** Scratch vector pool for hot loops: const v = V(); (valid until next frame). */
const _pool = Array.from({ length: 256 }, () => new THREE.Vector3());
let _pi = 0;
export const V = (x = 0, y = 0, z = 0) => { const v = _pool[_pi]; _pi = (_pi + 1) & 255; return v.set(x, y, z); };
