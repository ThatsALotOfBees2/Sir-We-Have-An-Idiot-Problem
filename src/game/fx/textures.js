// Procedural particle texture atlas for the effects system (4 x 5 cells).
// RGB = brightness/detail (multiplied with the particle colour), A = coverage.
// Smoke/dust cells instead store R = detail, GB = normal map (lit by the sun
// in the particle shader, see ParticlePool.js).
// One shared CanvasTexture -> every particle pool is a single draw call.
import * as THREE from 'three';

export const CELL = {
  GLOW: 0, STAR: 1, PETAL: 2, LINE: 3,
  STREAK: 4, RING: 5, SHOCK: 6, SCORCH: 7,
  SMOKE0: 8, SMOKE1: 9, SMOKE2: 10, SMOKE3: 11,
  FLAME0: 12, FLAME1: 13, BURST: 14, DUST: 15,
  HOLE: 16, CHIP: 17, FLASH: 18, HAZE: 19,
};

const N = 4;            // cells per row
const ROWS = 5;         // rows (atlas is N x ROWS cells)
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

/**
 * Paint a lit cell: fn(u, v) -> [brightness, alpha, height]. Stores
 * R = brightness, G/B = tangent-space normal x/y (0.5 = flat, +y = up on the
 * sprite) from the height field's gradient, A = alpha.
 */
function paintLitCell(img, size, cell, fn) {
  const cs = size / N, cx = (cell % N) * cs, cy = Math.floor(cell / N) * cs;
  const B = new Float32Array(cs * cs), A = new Float32Array(cs * cs), H = new Float32Array(cs * cs);
  for (let y = 0; y < cs; y++) for (let x = 0; x < cs; x++) {
    const o = fn((x + 0.5) / cs, (y + 0.5) / cs), i = y * cs + x;
    B[i] = o[0]; A[i] = o[1]; H[i] = o[2];
  }
  const st = 2, amp = cs / 18;   // gradient step (px) and bump strength
  for (let y = 0; y < cs; y++) for (let x = 0; x < cs; x++) {
    const i = y * cs + x;
    const xl = Math.max(0, x - st), xr = Math.min(cs - 1, x + st), yu = Math.max(0, y - st), yd = Math.min(cs - 1, y + st);
    const dhdu = (H[y * cs + xr] - H[y * cs + xl]) / (xr - xl);
    const dhdv = (H[yd * cs + x] - H[yu * cs + x]) / (yd - yu);
    let nx = -dhdu * amp, ny = dhdv * amp; // canvas v runs down, sprite y runs up
    const l = Math.hypot(nx, ny, 1); nx /= l; ny /= l;
    const j = ((cy + y) * size + cx + x) * 4;
    img.data[j] = clamp01(B[i]) * 255;
    img.data[j + 1] = clamp01(nx * 0.5 + 0.5) * 255;
    img.data[j + 2] = clamp01(ny * 0.5 + 0.5) * 255;
    img.data[j + 3] = clamp01(A[i]) * 255;
  }
}

function buildAtlas(size) {
  const c = document.createElement('canvas');
  c.width = size; c.height = (size / N) * ROWS;
  const g = c.getContext('2d');
  const img = g.createImageData(c.width, c.height);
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
  // 8..11 SMOKE: billowy puffs. R = detail brightness, GB = tangent normal
  // (from the density field, for real-time sun lighting), A = density.
  for (let k = 0; k < 4; k++) {
    const f = nz[k], f2 = nz[(k + 2) % 5];
    paintLitCell(img, size, CELL.SMOKE0 + k, (u, v) => {
      const dx = u - 0.5, dy = v - 0.5, r = Math.hypot(dx, dy) * 2;
      // domain-warped fbm -> cauliflower billows
      const wx = f2(u * 3 + k * 11, v * 3 + 7, 3) - 0.5, wy = f2(u * 3 + 40, v * 3 + k * 13, 3) - 0.5;
      const n = f(u * 4.2 + k * 17 + wx * 1.6, v * 4.2 + k * 5 + wy * 1.6, 5);
      const n2 = f2(u * 10 + k * 3, v * 10, 3);
      const shape = 1 - smooth(0.2 + n * 0.5, 0.97, r + (n2 - 0.5) * 0.22);
      const dens = Math.min(1, shape * (0.35 + n * 1.05));
      return [0.7 + (n - 0.5) * 0.5 + (n2 - 0.5) * 0.25, dens * (1 - smooth(0.92, 1, r)), Math.min(1, shape * 1.4) * (0.6 + n * 0.8)];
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
  // 15 DUST: wispy, low-contrast puff (lit like smoke)
  paintLitCell(img, size, CELL.DUST, (u, v) => {
    const dx = u - 0.5, dy = v - 0.5, r = Math.hypot(dx, dy) * 2;
    const n = nz[4](u * 3 + 50, v * 3 + 50, 5), n2 = nz[1](u * 8 + 9, v * 8 + 3, 3);
    const a = (1 - smooth(0.1 + n * 0.4, 1.0, r)) * (0.3 + n * 0.7 + (n2 - 0.5) * 0.3);
    return [0.78 + (n2 - 0.5) * 0.3, Math.min(1, a) * (1 - smooth(0.9, 1, r)), Math.min(1, a * 1.3)];
  });

  // 16 HOLE: bullet mark decal - dark punched centre, scorched ring, radial cracks
  paintCell(img, size, CELL.HOLE, (u, v, o) => {
    const dx = u - 0.5, dy = v - 0.5, r = Math.hypot(dx, dy) * 2, ang = Math.atan2(dy, dx);
    const n = nz[2](u * 9 + 3, v * 9 + 1, 4);
    const crack = Math.pow(Math.abs(Math.sin(ang * 3.5 + n * 3)), 18) * (1 - smooth(0.25, 0.85, r));
    const hole = 1 - smooth(0.12, 0.2 + n * 0.06, r);
    const ring = (1 - smooth(0.2, 0.55 + n * 0.2, r)) * 0.75;
    const a = Math.min(1, hole + ring + crack * 0.6) * (1 - smooth(0.9, 1, r));
    o[0] = o[1] = o[2] = hole > 0.5 ? 0.15 : 0.5 + n * 0.4; o[3] = a;
  });
  // 17 CHIP: small angular debris speck
  paintCell(img, size, CELL.CHIP, (u, v, o) => {
    const dx = u - 0.5, dy = v - 0.5, ang = Math.atan2(dy, dx), r = Math.hypot(dx, dy) * 2;
    // irregular pentagon-ish outline
    const k = 5, seg = (2 * Math.PI) / k, a0 = ((ang % seg) + seg) % seg - seg / 2;
    const edge = (0.55 + 0.25 * nz[3](Math.floor((ang + 4) / seg) * 3.1, 0.5, 1)) * Math.cos(seg / 2) / Math.cos(a0);
    const a = 1 - smooth(edge - 0.06, edge, r);
    o[0] = o[1] = o[2] = 0.75 + (dy < 0 ? 0.25 : -0.1) * (1 - r); o[3] = a;
  });
  // 18 FLASH: front-view muzzle flash - hot core + irregular lobes
  paintCell(img, size, CELL.FLASH, (u, v, o) => {
    const dx = (u - 0.5) * 2, dy = (v - 0.5) * 2, r = Math.hypot(dx, dy), ang = Math.atan2(dy, dx);
    const lobes = 0.35 + 0.65 * Math.pow(nz[1](Math.cos(ang) * 2.5 + 7, Math.sin(ang) * 2.5 + 7, 3), 1.5) * 1.6;
    const fine = nz[0](dx * 6 + 20, dy * 6 + 20, 3);
    const body = 1 - smooth(lobes * 0.35, lobes * (0.85 + fine * 0.2), r);
    const core = Math.exp(-r * r * 22);
    o[0] = o[1] = o[2] = 0.7 + core * 0.3 + (fine - 0.5) * 0.2;
    o[3] = Math.min(1, core + body * (0.55 + fine * 0.5)) * (1 - smooth(0.92, 1, r));
  });
  // 19 HAZE: very soft wide falloff (light scatter, ground glow)
  paintCell(img, size, CELL.HAZE, (u, v, o) => {
    const r = Math.hypot(u - 0.5, v - 0.5) * 2;
    o[0] = o[1] = o[2] = 1; o[3] = Math.pow(Math.max(0, 1 - r * r), 2.2);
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
export const ATLAS_ROWS = ROWS;
