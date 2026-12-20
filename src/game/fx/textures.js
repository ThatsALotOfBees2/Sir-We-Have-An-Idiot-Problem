// Procedural particle texture atlas for the effects system (4 x 4 cells).
// RGB = brightness/detail (multiplied with the particle colour), A = coverage.
// One shared CanvasTexture -> every particle pool is a single draw call.
import * as THREE from 'three';

export const CELL = {
  GLOW: 0, STAR: 1, PETAL: 2, LINE: 3,
  STREAK: 4, RING: 5, SHOCK: 6, SCORCH: 7,
  SMOKE0: 8, SMOKE1: 9, SMOKE2: 10, SMOKE3: 11,
  FLAME0: 12, FLAME1: 13, BURST: 14, DUST: 15,
};

const N = 4;            // cells per row
let cached = null;

// --- small deterministic value-noise --------------------------------------
function makeNoise(seed) {
  const p = new Uint8Array(512);
  let s = seed * 7919 + 13;
  const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
  const perm = [...Array(256).keys()];
  for (let i = 255; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 512; i++) p[i] = perm[i & 255];
  const val = new Float32Array(256);
  for (let i = 0; i < 256; i++) val[i] = rnd();
  const fade = (t) => t * t * (3 - 2 * t);
  const noise = (x, y) => {
    const xi = Math.floor(x), yi = Math.floor(y);
    const xf = x - xi, yf = y - yi;
    const X = xi & 255, Y = yi & 255;
    const a = val[p[p[X] + Y]], b = val[p[p[X + 1] + Y]], c = val[p[p[X] + Y + 1]], d = val[p[p[X + 1] + Y + 1]];
    const u = fade(xf), v = fade(yf);
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  };
  return (x, y, oct = 4) => {
    let sum = 0, amp = 0.5, f = 1, norm = 0;
    for (let o = 0; o < oct; o++) { sum += noise(x * f, y * f) * amp; norm += amp; amp *= 0.5; f *= 2.03; }
    return sum / norm;
  };
}

const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };

/** Paint a cell pixel-by-pixel. fn(u, v) -> [r, g, b, a] in 0..1 (u right, v DOWN, both 0..1). */
function paintCell(img, size, cell, fn) {
  const cs = size / N, cx = (cell % N) * cs, cy = Math.floor(cell / N) * cs;
  const out = [0, 0, 0, 0];
  for (let y = 0; y < cs; y++) {
    for (let x = 0; x < cs; x++) {
      fn((x + 0.5) / cs, (y + 0.5) / cs, out);
      const i = ((cy + y) * size + cx + x) * 4;
      img.data[i] = clamp01(out[0]) * 255;
      img.data[i + 1] = clamp01(out[1]) * 255;
      img.data[i + 2] = clamp01(out[2]) * 255;
      img.data[i + 3] = clamp01(out[3]) * 255;
    }
  }
}

function buildAtlas(size) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d');
  const img = g.createImageData(size, size);
  const nz = [makeNoise(1), makeNoise(2), makeNoise(3), makeNoise(4), makeNoise(5)];

  // 0 GLOW: soft gaussian dot with a hotter centre
  paintCell(img, size, CELL.GLOW, (u, v, o) => {
    const dx = u - 0.5, dy = v - 0.5, r2 = (dx * dx + dy * dy) * 4;
    const a = Math.exp(-r2 * 4.5) * 0.85 + Math.exp(-r2 * 22) * 0.15;
    o[0] = o[1] = o[2] = 1; o[3] = a * (1 - smooth(0.85, 1, Math.sqrt(r2)));
  });
  // 1 STAR: four main rays + four faint diagonals + core (muzzle flash / flare)
  paintCell(img, size, CELL.STAR, (u, v, o) => {
    const dx = (u - 0.5) * 2, dy = (v - 0.5) * 2, r = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    const ray = Math.pow(Math.abs(Math.cos(ang * 2)), 60) * Math.max(0, 1 - r) * 1.1;
    const diag = Math.pow(Math.abs(Math.sin(ang * 2)), 90) * Math.max(0, 1 - r * 1.6) * 0.6;
    const noise = 0.75 + 0.5 * nz[0](ang * 3 + 10, r * 4, 2);
    const core = Math.exp(-r * r * 30) + Math.exp(-r * r * 6) * 0.35;
    const a = Math.min(1, core + (ray + diag) * noise);
    o[0] = o[1] = o[2] = 1; o[3] = a * (1 - smooth(0.92, 1, r));
  });
  // 2 PETAL: flame tongue along u (base at u=0, tip at u=1) - muzzle cone prongs
  paintCell(img, size, CELL.PETAL, (u, v, o) => {
    const w = 0.5 * Math.pow(1 - u, 0.7) * (0.55 + 0.45 * Math.sin(Math.min(1, u * 3) * Math.PI * 0.5)) + 0.02;
    const d = Math.abs(v - 0.5) / Math.max(0.001, w);
    const n = nz[1](u * 6, v * 5, 3);
    const a = (1 - smooth(0.35, 1.0, d + (n - 0.5) * 0.6)) * (1 - smooth(0.75, 1, u));
    const hot = Math.exp(-d * d * 3) * (1 - u);
    o[0] = 0.75 + hot * 0.5; o[1] = 0.7 + hot * 0.5; o[2] = 0.6 + hot * 0.6; o[3] = a;
  });
  // 3 LINE: beam cross-section - sharp hot core + soft halo; uniform along u
  paintCell(img, size, CELL.LINE, (u, v, o) => {
    const d = Math.abs(v - 0.5) * 2;
    const core = Math.exp(-d * d * 60), halo = Math.exp(-d * d * 5) * 0.45;
    const ends = smooth(0, 0.04, u) * (1 - smooth(0.96, 1, u));
    o[0] = o[1] = o[2] = 1; o[3] = Math.min(1, core + halo) * ends * (1 - smooth(0.9, 1, d));
  });
  // 4 STREAK: tracer / spark streak - fades toward the tail (u=0), bright head (u=1)
  paintCell(img, size, CELL.STREAK, (u, v, o) => {
    const d = Math.abs(v - 0.5) * 2;
    const along = Math.pow(u, 1.6);
    const head = Math.exp(-((1 - u) * (1 - u)) * 300) * 0.6;
    const prof = Math.exp(-d * d * 14) * 0.8 + Math.exp(-d * d * 70) * 0.4;
    const capFade = 1 - smooth(0.93, 1, u);
    o[0] = o[1] = o[2] = 1; o[3] = Math.min(1, prof * (along + head)) * capFade;
  });
  // 5 RING: thin ring (energy splash, airborne shock)
  paintCell(img, size, CELL.RING, (u, v, o) => {
    const r = Math.hypot(u - 0.5, v - 0.5) * 2;
    const a = Math.exp(-Math.pow((r - 0.8) / 0.07, 2)) + Math.exp(-Math.pow((r - 0.8) / 0.2, 2)) * 0.25;
    o[0] = o[1] = o[2] = 1; o[3] = a * (1 - smooth(0.96, 1, r));
  });
  // 6 SHOCK: ground shockwave - bright leading edge, dusty trailing fill, broken up by noise
  paintCell(img, size, CELL.SHOCK, (u, v, o) => {
    const dx = u - 0.5, dy = v - 0.5, r = Math.hypot(dx, dy) * 2, ang = Math.atan2(dy, dx);
    const n = nz[2](Math.cos(ang) * 3 + 5, Math.sin(ang) * 3 + 5, 4);
    const edge = Math.exp(-Math.pow((r - 0.86) / 0.05, 2));
    const fill = smooth(0.35, 0.86, r) * (1 - smooth(0.86, 0.9, r)) * 0.35;
    o[0] = o[1] = o[2] = 0.8 + n * 0.3; o[3] = Math.min(1, edge * (0.6 + n * 0.8) + fill * n * 1.4) * (1 - smooth(0.95, 1, r));
  });
  // 7 SCORCH: blast mark decal (alpha mask - drawn dark)
  paintCell(img, size, CELL.SCORCH, (u, v, o) => {
    const dx = u - 0.5, dy = v - 0.5, r = Math.hypot(dx, dy) * 2, ang = Math.atan2(dy, dx);
    const n = nz[3](u * 7, v * 7, 5);
    const streak = Math.pow(nz[4](Math.cos(ang) * 4 + 20, Math.sin(ang) * 4 + 20, 3), 2) * 1.6;
    const edgeR = 0.55 + streak * 0.4 + (n - 0.5) * 0.25;
    let a = 1 - smooth(edgeR * 0.4, edgeR, r);
    a *= 0.55 + n * 0.6;
    a = Math.min(1, a * 1.25) * (1 - smooth(0.92, 1, r));
    o[0] = o[1] = o[2] = 0.6 + n * 0.4; o[3] = a;
  });
  // 8..11 SMOKE: billowy puffs with baked top-light (rotations kept small)
  for (let k = 0; k < 4; k++) {
    const f = nz[k], f2 = nz[(k + 2) % 5];
    paintCell(img, size, CELL.SMOKE0 + k, (u, v, o) => {
      const dx = u - 0.5, dy = v - 0.5, r = Math.hypot(dx, dy) * 2;
      const n = f(u * 4 + k * 17, v * 4 + k * 5, 5);
      const n2 = f2(u * 9 + k * 3, v * 9, 3);
      const shape = 1 - smooth(0.25 + n * 0.45, 0.95, r + (n2 - 0.5) * 0.25);
      const dens = shape * (0.45 + n * 0.9);
      // fake lighting: light from top, self-shadowed bottom
      const lit = 0.62 + (0.5 - v) * 0.55 + (n2 - 0.5) * 0.35 + (n - 0.5) * 0.2;
      o[0] = o[1] = o[2] = lit; o[3] = Math.min(1, dens) * (1 - smooth(0.92, 1, r));
    });
  }
  // 12, 13 FLAME: rising flame tongue (base at v=1 bottom, tip at v=0 top)
  for (let k = 0; k < 2; k++) {
    const f = nz[k + 1];
    paintCell(img, size, CELL.FLAME0 + k, (u, v, o) => {
      const y = 1 - v; // 0 bottom .. 1 top
      const n = f(u * 5 + k * 9, y * 3 - k * 2, 4);
      const wob = (f(y * 3 + 40, k * 3, 2) - 0.5) * 0.25 * y;
      const w = 0.42 * Math.pow(1 - y, 0.55) * (0.5 + 0.5 * smooth(0, 0.25, y)) + 0.01;
      const d = Math.abs(u - 0.5 - wob) / w;
      const a = (1 - smooth(0.4, 1.05, d + (n - 0.5) * 0.9)) * (1 - smooth(0.7, 1, y + (n - 0.5) * 0.3)) * smooth(0.0, 0.12, y);
      const hot = Math.exp(-d * d * 2.5) * (1 - y * 0.8);
      o[0] = 0.55 + hot * 0.5; o[1] = 0.45 + hot * 0.55; o[2] = 0.35 + hot * 0.65; o[3] = a;
    });
  }
  // 14 BURST: radial spikes (energy splash / sparkle)
  paintCell(img, size, CELL.BURST, (u, v, o) => {
    const dx = (u - 0.5) * 2, dy = (v - 0.5) * 2, r = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    const spikes = Math.pow(nz[0](Math.cos(ang) * 6 + 30, Math.sin(ang) * 6 + 30, 2), 3) * 2.5;
    const a = Math.exp(-r * r * 18) + Math.max(0, 1 - r / Math.max(0.05, spikes)) * 0.8;
    o[0] = o[1] = o[2] = 1; o[3] = Math.min(1, a) * (1 - smooth(0.9, 1, r));
  });
  // 15 DUST: wispy, low-contrast puff
  paintCell(img, size, CELL.DUST, (u, v, o) => {
    const dx = u - 0.5, dy = v - 0.5, r = Math.hypot(dx, dy) * 2;
    const n = nz[4](u * 3 + 50, v * 3 + 50, 5);
    const a = (1 - smooth(0.1 + n * 0.4, 1.0, r)) * (0.35 + n * 0.75);
    o[0] = o[1] = o[2] = 0.75 + (0.5 - v) * 0.4 + (n - 0.5) * 0.2; o[3] = Math.min(1, a) * (1 - smooth(0.9, 1, r));
  });

  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.NoColorSpace;      // data, not colour
  t.generateMipmaps = true;
  t.minFilter = THREE.LinearMipmapLinearFilter;
  t.magFilter = THREE.LinearFilter;
  t.anisotropy = 2;
  t.userData.shared = true;
  return t;
}

/** The shared particle atlas (built once per page). */
export function fxAtlas(size = 1024) {
  if (!cached) cached = buildAtlas(size);
  return cached;
}
export const ATLAS_CELLS = N;
