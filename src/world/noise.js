// Small deterministic noise toolkit for the world builder (CPU side).
// value noise 2D/3D, fbm, tileable (periodic) 2D noise for textures.

export function rng(seed) {
  let s = (typeof seed === 'string' ? hash(seed) : seed) >>> 0;
  const f = () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), 1 | s);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  f.range = (a, b) => a + f() * (b - a);
  f.int = (a, b) => Math.floor(a + f() * (b - a + 1));
  f.pick = (arr) => arr[Math.floor(f() * arr.length) % arr.length];
  f.sign = () => (f() < 0.5 ? -1 : 1);
  return f;
}

export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

function h2(x, y, seed) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
function h3(x, y, z, seed) {
  let n = Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(z | 0, 2147483647) + Math.imul(seed | 0, 1442695041);
  n = Math.imul(n ^ (n >>> 13), 1274126177);
  return ((n ^ (n >>> 16)) >>> 0) / 4294967296;
}
const fade = (t) => t * t * (3 - 2 * t);

/** 2D value noise in [0,1]. */
export function noise2(x, y, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const tx = fade(x - xi), ty = fade(y - yi);
  const a = h2(xi, yi, seed), b = h2(xi + 1, yi, seed), c = h2(xi, yi + 1, seed), d = h2(xi + 1, yi + 1, seed);
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}

/** 3D value noise in [0,1]. */
export function noise3(x, y, z, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const tx = fade(x - xi), ty = fade(y - yi), tz = fade(z - zi);
  const l = (a, b, t) => a + (b - a) * t;
  const c000 = h3(xi, yi, zi, seed), c100 = h3(xi + 1, yi, zi, seed), c010 = h3(xi, yi + 1, zi, seed), c110 = h3(xi + 1, yi + 1, zi, seed);
  const c001 = h3(xi, yi, zi + 1, seed), c101 = h3(xi + 1, yi, zi + 1, seed), c011 = h3(xi, yi + 1, zi + 1, seed), c111 = h3(xi + 1, yi + 1, zi + 1, seed);
  return l(l(l(c000, c100, tx), l(c010, c110, tx), ty), l(l(c001, c101, tx), l(c011, c111, tx), ty), tz);
}

export function fbm2(x, y, oct = 4, seed = 0) {
  let v = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { v += noise2(x * f, y * f, seed + i * 17) * a; n += a; a *= 0.5; f *= 2.03; }
  return v / n;
}
export function fbm3(x, y, z, oct = 4, seed = 0) {
  let v = 0, a = 0.5, f = 1, n = 0;
  for (let i = 0; i < oct; i++) { v += noise3(x * f, y * f, z * f, seed + i * 17) * a; n += a; a *= 0.5; f *= 2.03; }
  return v / n;
}

/** Periodic 2D value noise: period p (integer lattice cells) in both axes. */
export function tnoise2(x, y, p, seed = 0) {
  const xi = Math.floor(x), yi = Math.floor(y);
  const tx = fade(x - xi), ty = fade(y - yi);
  const m = (v) => ((v % p) + p) % p;
  const x0 = m(xi), x1 = m(xi + 1), y0 = m(yi), y1 = m(yi + 1);
  const a = h2(x0, y0, seed), b = h2(x1, y0, seed), c = h2(x0, y1, seed), d = h2(x1, y1, seed);
  return a + (b - a) * tx + (c - a) * ty + (a - b - c + d) * tx * ty;
}
/** Tileable fbm over u,v in [0,1): base period `p` cells, octaves double the period. */
export function tfbm(u, v, p = 4, oct = 4, seed = 0) {
  let s = 0, a = 0.5, n = 0, per = p;
  for (let i = 0; i < oct; i++) { s += tnoise2(u * per, v * per, per, seed + i * 31) * a; n += a; a *= 0.5; per *= 2; }
  return s / n;
}
/** Tileable cellular (worley F1) noise, cells = n per tile. Returns [f1, f2, cellId]. */
export function tworley(u, v, n, seed = 0) {
  const x = u * n, y = v * n;
  const xi = Math.floor(x), yi = Math.floor(y);
  let f1 = 9, f2 = 9, id = 0;
  for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) {
    const cx = xi + i, cy = yi + j;
    const mx = ((cx % n) + n) % n, my = ((cy % n) + n) % n;
    const px = cx + h2(mx, my, seed), py = cy + h2(mx, my, seed + 7);
    const d = Math.hypot(px - x, py - y);
    if (d < f1) { f2 = f1; f1 = d; id = h2(mx, my, seed + 13); } else if (d < f2) f2 = d;
  }
  return [f1, f2, id];
}

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const smooth = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
export const lerp = (a, b, t) => a + (b - a) * t;
