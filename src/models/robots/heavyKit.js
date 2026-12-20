// Toolkit for the HEAVY + FLYING robot group (see heavy.js):
//  * procedural detail textures (panel seams, rivets, vents, grime) + derived normal map, decal atlas,
//  * shared base materials per slot (paint / metal / dark / hazard / decal / glows) and per-instance clones
//    (hit flash, scorch, glow fade) — geometry is merged per bone per slot and cached per robot type,
//  * a part recorder with model-space box UVs (constant texel density) and mirror support,
//  * template cloning (one geometry set per type, shared by every instance),
//  * analytic 2-bone IK, a gait driver with footfall detection, hydraulic pistons,
//  * death helpers: rigid-body-ish debris with ground bounce, additive ember/fire/smoke point particles.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { hazardTexture, surfaceLayer, copySurface } from '../materials.js';

// ---------------------------------------------------------------- math
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const fract = (x) => x - Math.floor(x);
export const easeOut = (t) => { t = clamp(t, 0, 1); return 1 - (1 - t) * (1 - t) * (1 - t); };
export const easeIn = (t) => { t = clamp(t, 0, 1); return t * t * t; };
/** 0 -> 1 -> 0 bump over [a, b]. */
export const bump = (t, a, b) => (t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI));
export function noise1(x) {
  const i = Math.floor(x), f = x - i;
  const h = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  const u = f * f * (3 - 2 * f);
  return h(i) * (1 - u) + h(i + 1) * u;
}
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
/** Critically-damped-ish spring (x, v) toward target. Mutates and returns s. */
export function spring(s, target, k, c, dt) {
  const a = (target - s.x) * k - s.v * c;
  s.v += a * dt; s.x += s.v * dt;
  return s;
}

// ---------------------------------------------------------------- textures
let DETAIL = null;
function detailTextures() {
  if (DETAIL) return DETAIL;
  const S = 512, R = rng(4242);
  const grid = (n) => { const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = R(); return g; };
  const octs = [grid(6), grid(12), grid(24), grid(48), grid(96)];
  const vnoise = (x, y) => {
    let v = 0, amp = 0.5, tot = 0;
    for (let o = 0; o < octs.length; o++) {
      const n = 6 << o, g = octs[o];
      const fx = x * n, fy = y * n, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const i0 = ((iy % n) + n) % n, i1 = (i0 + 1) % n, j0 = ((ix % n) + n) % n, j1 = (j0 + 1) % n;
      const ux = tx * tx * (3 - 2 * tx), uy = ty * ty * (3 - 2 * ty);
      v += amp * ((g[i0 * n + j0] * (1 - ux) + g[i0 * n + j1] * ux) * (1 - uy) + (g[i1 * n + j0] * (1 - ux) + g[i1 * n + j1] * ux) * uy);
      tot += amp; amp *= 0.5;
    }
    return v / tot;
  };
  const H = new Float32Array(S * S).fill(1);
  const seam = new Uint8Array(S * S);
  const wrap = (v) => ((v % S) + S) % S;
  const setH = (x, y, v, isSeam) => { const i = wrap(y) * S + wrap(x); if (v < H[i]) H[i] = v; if (isSeam) seam[i] = 1; };
  const addH = (x, y, v) => { const i = wrap(y) * S + wrap(x); H[i] += v; };
  const rects = [];
  const split = (x, y, w, h, d) => {
    if (d > 4 || (d > 1 && R() < 0.28) || w < 0.1 || h < 0.1) { rects.push([x, y, w, h]); return; }
    const k = 0.3 + R() * 0.4;
    if ((w > h && R() < 0.85) || R() < 0.25) { split(x, y, w * k, h, d + 1); split(x + w * k, y, w * (1 - k), h, d + 1); }
    else { split(x, y, w, h * k, d + 1); split(x, y + h * k, w, h * (1 - k), d + 1); }
  };
  split(0, 0, 1, 1, 0);
  const rivet = (cx, cy, r = 3) => {
    for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
      const d = Math.hypot(dx, dy); if (d > r) continue;
      addH(cx + dx, cy + dy, 0.5 * Math.cos((d / r) * Math.PI / 2));
    }
  };
  for (const [x, y, w, h] of rects) {
    const x0 = Math.round(x * S), y0 = Math.round(y * S), x1 = Math.round((x + w) * S), y1 = Math.round((y + h) * S);
    // raised / sunken panels: offset whole panel interior
    const lift = R() < 0.35 ? (R() < 0.5 ? 0.12 : -0.1) : 0;
    if (lift) for (let py = y0 + 3; py < y1 - 3; py++) for (let px = x0 + 3; px < x1 - 3; px++) addH(px, py, lift);
    for (let px = x0; px < x1; px++) { setH(px, y0, 0.1, true); setH(px, y0 + 1, 0.45, true); setH(px, y1 - 1, 0.3, true); }
    for (let py = y0; py < y1; py++) { setH(x0, py, 0.1, true); setH(x0 + 1, py, 0.45, true); setH(x1 - 1, py, 0.3, true); }
    if (R() < 0.6) {
      const sp = 16 + Math.floor(R() * 10), ins = 7;
      if (R() < 0.5) for (let px = x0 + ins; px < x1 - ins; px += sp) { rivet(px, y0 + ins); rivet(px, y1 - ins); }
      else for (const [cx, cy] of [[x0 + ins, y0 + ins], [x1 - ins, y0 + ins], [x0 + ins, y1 - ins], [x1 - ins, y1 - ins]]) rivet(cx, cy, 4);
    }
    if (R() < 0.14 && x1 - x0 > 60 && y1 - y0 > 50) {
      const gx0 = x0 + 12, gx1 = Math.min(x1 - 12, gx0 + 80), gy0 = y0 + 12;
      for (let k = 0; k < 6; k++) for (let px = gx0; px < gx1; px++) { setH(px, gy0 + k * 6, 0.2, true); setH(px, gy0 + k * 6 + 1, 0.2, true); setH(px, gy0 + k * 6 + 2, 0.5); }
    }
  }
  const cA = document.createElement('canvas'), cR = document.createElement('canvas'), cN = document.createElement('canvas');
  for (const c of [cA, cR, cN]) c.width = c.height = S;
  const gA = cA.getContext('2d'), gR = cR.getContext('2d'), gN = cN.getContext('2d');
  const iA = gA.createImageData(S, S), iR = gR.createImageData(S, S), iN = gN.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, u = x / S, v = y / S;
    const n = vnoise(u, v), n2 = vnoise(u * 2 + 0.31, v * 2 + 0.77);
    let a = 0.84 + (n - 0.5) * 0.22, rough = 0.62 + (n2 - 0.5) * 0.35;
    if (seam[i]) { a *= 0.45; rough = 0.95; }
    // grime collects below seams (streaks)
    let below = 0; for (let k = 2; k < 22; k += 4) if (seam[wrap(y - k) * S + x]) { below = 1 - k / 22; break; }
    if (below && n2 > 0.45) { a *= 1 - below * 0.22; rough = Math.min(1, rough + below * 0.15); }
    // edge wear speckle: bright + glossy flecks
    const fl = vnoise(u * 7.3, v * 7.3);
    if (fl > 0.72 && n > 0.5) { a = Math.min(1, a * 1.18); rough *= 0.55; }
    const a8 = clamp(a * 255, 0, 255), r8 = clamp(rough * 255, 0, 255);
    iA.data[i * 4] = iA.data[i * 4 + 1] = iA.data[i * 4 + 2] = a8; iA.data[i * 4 + 3] = 255;
    iR.data[i * 4] = iR.data[i * 4 + 1] = iR.data[i * 4 + 2] = r8; iR.data[i * 4 + 3] = 255;
    // normal from height (central differences, wrapped)
    const hx = H[y * S + wrap(x + 1)] - H[y * S + wrap(x - 1)];
    const hy = H[wrap(y + 1) * S + x] - H[wrap(y - 1) * S + x];
    const str = 2.2;
    let nx = -hx * str, ny = hy * str, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    iN.data[i * 4] = (nx * 0.5 + 0.5) * 255; iN.data[i * 4 + 1] = (ny * 0.5 + 0.5) * 255; iN.data[i * 4 + 2] = (nz * 0.5 + 0.5) * 255; iN.data[i * 4 + 3] = 255;
  }
  gA.putImageData(iA, 0, 0); gR.putImageData(iR, 0, 0); gN.putImageData(iN, 0, 0);
  const mk = (c, srgb) => {
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    t.userData.shared = true; return t;
  };
  DETAIL = { map: mk(cA, true), rough: mk(cR, false), normal: mk(cN, false) };
  return DETAIL;
}

/** Decal atlas (4x4 cells): 0 chevrons, 1 "07", 2 "HX", 3 warning triangle, 4 barcode, 5 crest, 6 "HV", 7 target ring,
 *  8 "13", 9 arrow, 10 stripe pair, 11 "OVR", 12 grille dots, 13 "22", 14 kill tally, 15 "X". */
let DECAL = null;
function decalTexture() {
  if (DECAL) return DECAL;
  const S = 512, C = 128;
  const c = document.createElement('canvas'); c.width = c.height = S;
  const g = c.getContext('2d');
  g.clearRect(0, 0, S, S);
  const cell = (i, fn) => { g.save(); g.translate((i % 4) * C, Math.floor(i / 4) * C); fn(); g.restore(); };
  const txt = (s, col, size = 70) => { g.fillStyle = col; g.font = `bold ${size}px monospace`; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(s, C / 2, C / 2 + 4); };
  cell(0, () => { g.fillStyle = '#f2c21a'; for (let k = 0; k < 3; k++) { g.beginPath(); const x = 18 + k * 34; g.moveTo(x, 24); g.lineTo(x + 22, 64); g.lineTo(x, 104); g.lineTo(x + 12, 104); g.lineTo(x + 34, 64); g.lineTo(x + 12, 24); g.closePath(); g.fill(); } });
  cell(1, () => txt('07', '#e8e4d8'));
  cell(2, () => txt('HX', '#e8e4d8'));
  cell(3, () => { g.fillStyle = '#f2c21a'; g.beginPath(); g.moveTo(64, 12); g.lineTo(118, 112); g.lineTo(10, 112); g.closePath(); g.fill(); g.fillStyle = '#111'; g.beginPath(); g.moveTo(70, 40); g.lineTo(52, 76); g.lineTo(66, 76); g.lineTo(58, 102); g.lineTo(80, 66); g.lineTo(66, 66); g.lineTo(74, 40); g.closePath(); g.fill(); });
  cell(4, () => { g.fillStyle = '#e8e4d8'; let x = 14; const r = rng(9); while (x < 114) { const w = 2 + Math.floor(r() * 6); g.fillRect(x, 30, w, 56); x += w + 2 + Math.floor(r() * 4); } g.font = 'bold 16px monospace'; g.fillText('UNIT-4471', 18, 106); });
  cell(5, () => { g.strokeStyle = '#d23a22'; g.lineWidth = 9; g.beginPath(); g.arc(64, 64, 44, 0, TAU); g.stroke(); g.fillStyle = '#d23a22'; g.beginPath(); g.moveTo(64, 26); g.lineTo(96, 84); g.lineTo(64, 70); g.lineTo(32, 84); g.closePath(); g.fill(); });
  cell(6, () => { g.fillStyle = '#f2c21a'; g.fillRect(8, 30, 112, 68); txt('HV', '#111', 60); });
  cell(7, () => { g.strokeStyle = '#e8e4d8'; g.lineWidth = 6; g.beginPath(); g.arc(64, 64, 46, 0, TAU); g.stroke(); g.beginPath(); g.arc(64, 64, 24, 0, TAU); g.stroke(); g.fillStyle = '#e8e4d8'; g.fillRect(61, 6, 6, 116); g.fillRect(6, 61, 116, 6); });
  cell(8, () => txt('13', '#e8e4d8'));
  cell(9, () => { g.fillStyle = '#e8e4d8'; g.beginPath(); g.moveTo(64, 10); g.lineTo(110, 60); g.lineTo(80, 60); g.lineTo(80, 118); g.lineTo(48, 118); g.lineTo(48, 60); g.lineTo(18, 60); g.closePath(); g.fill(); });
  cell(10, () => { g.fillStyle = '#d23a22'; g.fillRect(0, 34, C, 20); g.fillStyle = '#e8e4d8'; g.fillRect(0, 70, C, 12); });
  cell(11, () => txt('OVR', '#e8e4d8', 48));
  cell(12, () => { g.fillStyle = '#e8e4d8'; for (let y = 0; y < 5; y++) for (let x = 0; x < 5; x++) { g.beginPath(); g.arc(20 + x * 22, 20 + y * 22, 5, 0, TAU); g.fill(); } });
  cell(13, () => txt('22', '#e8e4d8'));
  cell(14, () => { g.fillStyle = '#e8e4d8'; for (let k = 0; k < 4; k++) g.fillRect(16 + k * 18, 26, 8, 76); g.save(); g.translate(64, 64); g.rotate(-0.9); g.fillRect(-60, -4, 120, 8); g.restore(); });
  cell(15, () => txt('X', '#d23a22', 96));
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.shared = true;
  DECAL = t;
  return t;
}

// soft round sprite for particles
let SPRITE = null;
function spriteTexture() {
  if (SPRITE) return SPRITE;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
  SPRITE = new THREE.CanvasTexture(c); SPRITE.userData.shared = true;
  return SPRITE;
}

// ---------------------------------------------------------------- materials
const MATS = {};
const GLOWS = {
  red: [0xff1a0a, 3.6], orange: [0xff4a0a, 2.4], amber: [0xff8a1a, 2.0], hot: [0xff3a0a, 3.4], green: [0x2aff7a, 2.6],
  blue: [0x2a9aff, 2.8], white: [0xfff0dc, 2.6], violet: [0xff2a3a, 3.2], dim: [0x701808, 1.0],
};
export const GLOW_SLOTS = Object.keys(GLOWS).map((k) => 'g_' + k);
function markShared(m) { m.userData.shared = true; return m; }
export function baseMaterial(slot) {
  if (MATS[slot]) return MATS[slot];
  let m;
  const d = detailTextures();
  if (slot === 'paint') m = new THREE.MeshStandardMaterial({ vertexColors: true, map: d.map, roughnessMap: d.rough, normalMap: d.normal, normalScale: new THREE.Vector2(0.9, 0.9), metalness: 0.12, roughness: 0.75, color: new THREE.Color(1.85, 1.85, 1.85) });
  else if (slot === 'metal') m = new THREE.MeshStandardMaterial({ vertexColors: true, map: d.map, roughnessMap: d.rough, normalMap: d.normal, normalScale: new THREE.Vector2(0.5, 0.5), metalness: 0.5, roughness: 0.46, color: new THREE.Color(2.3, 2.3, 2.3) });
  else if (slot === 'dark') m = new THREE.MeshStandardMaterial({ vertexColors: true, map: d.map, roughnessMap: d.rough, normalMap: d.normal, normalScale: new THREE.Vector2(0.6, 0.6), metalness: 0.25, roughness: 0.82, color: new THREE.Color(1.6, 1.6, 1.6) });
  else if (slot === 'hazard') m = new THREE.MeshStandardMaterial({ vertexColors: true, map: hazardTexture(128), roughnessMap: d.rough, metalness: 0.3, roughness: 0.9 });
  else if (slot === 'decal') m = new THREE.MeshStandardMaterial({ map: decalTexture(), transparent: true, alphaTest: 0.35, depthWrite: false, metalness: 0.2, roughness: 0.7, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  else if (slot === 'glass') m = new THREE.MeshStandardMaterial({ color: 0x101418, metalness: 0.9, roughness: 0.08 });
  else if (slot.startsWith('g_')) {
    const [col, k] = GLOWS[slot.slice(2)] || GLOWS.red;
    m = new THREE.MeshBasicMaterial({ color: new THREE.Color(col).multiplyScalar(k), toneMapped: false });
  } else if (slot === 'blur') m = new THREE.MeshBasicMaterial({ color: 0x9aa0a8, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  else throw new Error('unknown slot ' + slot);
  if (SURFACE_BY_SLOT[slot]) surfaceLayer(m, { proj: 'uv', scale: 2.2, dust: 0.4, ground: 0.8, edgeRadius: 0.04, ...SURFACE_BY_SLOT[slot] });
  m.name = 'hv_' + slot;
  m.userData.slot = slot;
  MATS[slot] = markShared(m);
  return m;
}
const FLASH_SLOTS = new Set(['paint', 'metal', 'dark', 'hazard']);
// photographic detail + wear per slot (materials.js surface layer); heavy uvs are model-space metres * 0.5
const SURFACE_BY_SLOT = {
  paint: { kind: 'paint', wear: 0.62, rust: 0.14, grime: 0.6, detail: 0.85, normal: 0.6 },
  metal: { kind: 'metal', wear: 0.4, rust: 0.2, grime: 0.65, detail: 0.9, normal: 0.6 },
  dark: { kind: 'paint', wear: 0.3, rust: 0.05, grime: 0.6, detail: 0.7, normal: 0.5 },
  hazard: { kind: 'paint', wear: 0.8, rust: 0.12, grime: 0.6, detail: 0.8, normal: 0.6 },
};

// Fallback reflection environment (metal reads black without one), applied lazily only if the scene has none.
let FALLBACK_ENV = null;
function ensureEnv(renderer, scene, mats) {
  if (scene.environment) {
    // world env: reflect it a bit stronger than the scene default so back-lit hulls keep their form
    for (const m of mats) { if (!m.envMap) { m.envMap = scene.environment; m.envMapIntensity = (scene.environmentIntensity ?? 1) * 1.8; m.needsUpdate = true; } }
    return;
  }
  if (!FALLBACK_ENV) {
    const pm = new THREE.PMREMGenerator(renderer);
    const room = new RoomEnvironment();
    FALLBACK_ENV = pm.fromScene(room, 0.04).texture;
    FALLBACK_ENV.userData.shared = true;
    room.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } });
    pm.dispose();
  }
  for (const m of mats) { if (!m.envMap) { m.envMap = FALLBACK_ENV; m.envMapIntensity = 0.5; m.needsUpdate = true; } }
}

// ---------------------------------------------------------------- geometry helpers
export const G = {
  box: (w, h, d, r = 0.04, seg = 1) => new RoundedBoxGeometry(w, h, d, seg, Math.max(0.001, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3))),
  sharp: (w, h, d) => new THREE.BoxGeometry(w, h, d),
  cyl: (rt, rb, h, seg = 16, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open),
  sphere: (r, ws = 16, hs = 12, ps = 0, pl = TAU, ts = 0, tl = Math.PI) => new THREE.SphereGeometry(r, ws, hs, ps, pl, ts, tl),
  capsule: (r, len, cs = 4, rs = 12) => new THREE.CapsuleGeometry(r, len, cs, rs),
  torus: (r, t, rs = 8, ts = 24, arc = TAU) => new THREE.TorusGeometry(r, t, rs, ts, arc),
  cone: (r, h, seg = 16) => new THREE.ConeGeometry(r, h, seg),
  /** profile [[r, y], ...] revolved around Y. */
  lathe: (pts, seg = 24) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg),
  /** polygon [[x, y], ...] in XY, extruded `depth` along Z (centred) with bevel. */
  extrude: (pts, depth, bevel = 0.03, bevelSeg = 2) => {
    const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.001, depth - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: bevelSeg, curveSegments: 8 });
    g.translate(0, 0, -(depth - bevel * 2) / 2);
    return g;
  },
  /** Chamfered plate: w x h with corners cut by `c`, thickness t (along Z). */
  plate: (w, h, t, c = 0.1, bevel = 0.02) => {
    const x = w / 2, y = h / 2;
    return G.extrude([[-x + c, -y], [x - c, -y], [x, -y + c], [x, y - c], [x - c, y], [-x + c, y], [-x, y - c], [-x, -y + c]], t, Math.min(bevel, t / 3));
  },
  /** Tube along points [[x,y,z]...]. */
  tube: (pts, r, seg = 24, rs = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, rs, false),
  /** Ribbed hose (alternating radius) along points. */
  hose: (pts, r, rings = 10) => {
    const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
    const g = new THREE.TubeGeometry(curve, rings * 4, r, 6, false);
    const pos = g.attributes.position, nor = g.attributes.normal;
    const ringN = 7; // radialSegments + 1
    for (let i = 0; i < pos.count; i++) {
      const seg = Math.floor(i / ringN);
      const k = (seg % 4 < 2 ? 1 : 0.8) - 1;
      pos.setXYZ(i, pos.getX(i) + nor.getX(i) * r * k, pos.getY(i) + nor.getY(i) * r * k, pos.getZ(i) + nor.getZ(i) * r * k);
    }
    return g;
  },
  plane: (w, h) => new THREE.PlaneGeometry(w, h),
  /** Tapered box (frustum) h tall along Y: widths wt/wb (x), depths dt/db (z). Flat shaded. */
  taper: (wt, wb, h, dt = wt, db = wb) => {
    const g = new THREE.CylinderGeometry(Math.SQRT1_2, Math.SQRT1_2, h, 4, 1).toNonIndexed();
    g.rotateY(Math.PI / 4);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const top = p.getY(i) > 0;
      p.setX(i, p.getX(i) * (top ? wt : wb)); p.setZ(i, p.getZ(i) * (top ? dt : db));
    }
    g.computeVertexNormals();
    return g;
  },
  /** Ring of bolt heads (for flanges) in the XZ plane. */
  bolts: (r, n, br = 0.03, h = 0.03) => {
    const list = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * TAU;
      const b = new THREE.CylinderGeometry(br, br, h, 6); b.translate(Math.cos(a) * r, 0, Math.sin(a) * r);
      list.push(b);
    }
    return mergeGeometries(list);
  },
};

const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s3 = new THREE.Vector3(), _p3 = new THREE.Vector3();
const BOXUV_SLOTS = new Set(['paint', 'metal', 'dark']);

function normalizeGeom(geom) {
  let g = geom.index ? geom.toNonIndexed() : geom.clone();
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  g.morphAttributes = {};
  g.clearGroups();
  return g;
}
function flipWinding(g) {
  for (const k in g.attributes) {
    const a = g.attributes[k], n = a.itemSize, arr = a.array;
    for (let t = 0; t < a.count; t += 3) for (let j = 0; j < n; j++) { const i1 = (t + 1) * n + j, i2 = (t + 2) * n + j; const tmp = arr[i1]; arr[i1] = arr[i2]; arr[i2] = tmp; }
  }
}
function boxUV(g, scale) {
  const p = g.attributes.position.array, uv = g.attributes.uv.array;
  for (let t = 0; t < p.length / 9; t++) {
    const o = t * 9;
    const ax = p[o + 3] - p[o], ay = p[o + 4] - p[o + 1], az = p[o + 5] - p[o + 2];
    const bx = p[o + 6] - p[o], by = p[o + 7] - p[o + 1], bz = p[o + 8] - p[o + 2];
    const nx = Math.abs(ay * bz - az * by), ny = Math.abs(az * bx - ax * bz), nz = Math.abs(ax * by - ay * bx);
    for (let v = 0; v < 3; v++) {
      const x = p[o + v * 3], y = p[o + v * 3 + 1], z = p[o + v * 3 + 2];
      let u, w;
      if (nx >= ny && nx >= nz) { u = z; w = y; } else if (ny >= nz) { u = x; w = z; } else { u = x; w = y; }
      uv[(t * 3 + v) * 2] = u * scale + 0.37; uv[(t * 3 + v) * 2 + 1] = w * scale + 0.11;
    }
  }
}

/** Records primitives per material slot, bakes one merged geometry per slot into a bone. */
export class Parts {
  constructor(uvScale = 0.5) { this.lists = {}; this.uvScale = uvScale; }
  /** o: {p:[x,y,z], r:[rx,ry,rz], s:number|[x,y,z], c: hex colour, uv: scale override, keepUV} */
  add(slot, geom, o = {}) {
    const g = normalizeGeom(geom);
    geom.dispose();
    _p3.set(...(o.p || [0, 0, 0]));
    _q.setFromEuler(_e.set(...(o.r || [0, 0, 0])));
    if (typeof o.s === 'number') _s3.setScalar(o.s); else _s3.set(...(o.s || [1, 1, 1]));
    _m4.compose(_p3, _q, _s3);
    g.applyMatrix4(_m4);
    if (_m4.determinant() < 0) flipWinding(g);
    if (o.flat) g.computeVertexNormals();
    const col = new THREE.Color(o.c ?? 0xffffff);
    if (slot === 'paint' || slot === 'metal' || slot === 'dark' || slot === 'hazard') col.convertSRGBToLinear();
    // lift the darkest steels a little so hulls keep readable form when back-lit in game
    if (slot === 'metal' || slot === 'dark') { col.r = col.r * 0.85 + 0.045; col.g = col.g * 0.85 + 0.045; col.b = col.b * 0.85 + 0.048; }
    const n = g.attributes.position.count, ca = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) { ca[i * 3] = col.r; ca[i * 3 + 1] = col.g; ca[i * 3 + 2] = col.b; }
    g.setAttribute('color', new THREE.BufferAttribute(ca, 3));
    if (BOXUV_SLOTS.has(slot) && !o.keepUV) boxUV(g, o.uv ?? this.uvScale);
    if (o.uvRect) { // remap 0..1 uv into atlas rect [u0, v0, u1, v1]
      const uv = g.attributes.uv.array, [u0, v0, u1, v1] = o.uvRect;
      for (let i = 0; i < uv.length; i += 2) { uv[i] = u0 + uv[i] * (u1 - u0); uv[i + 1] = v0 + uv[i + 1] * (v1 - v0); }
    }
    if (o.uvMul) { const uv = g.attributes.uv.array; for (let i = 0; i < uv.length; i += 2) { uv[i] *= o.uvMul[0]; uv[i + 1] *= o.uvMul[1]; } }
    (this.lists[slot] ||= []).push(g);
    return this;
  }
  /** Mirror-pair helper: adds at p and at p with x negated (rotations y/z negated). */
  pair(slot, geomFn, o = {}) {
    this.add(slot, geomFn(), o);
    const r = o.r || [0, 0, 0];
    this.add(slot, geomFn(), { ...o, p: [-(o.p?.[0] || 0), o.p?.[1] || 0, o.p?.[2] || 0], r: [r[0], -r[1], -r[2]], s: o.s ? (typeof o.s === 'number' ? [-o.s, o.s, o.s] : [-o.s[0], o.s[1], o.s[2]]) : [-1, 1, 1] });
    return this;
  }
  /** Decal quad from the atlas cell, facing +Z by default. */
  decal(cell, w, h, o = {}) {
    const u0 = (cell % 4) / 4, v1 = 1 - Math.floor(cell / 4) / 4;
    return this.add('decal', G.plane(w, h), { ...o, uvRect: [u0, v1 - 0.25, u0 + 0.25, v1] });
  }
  build(bone) {
    // fold rubber/polymer parts into the metal mesh (saves a draw call per bone; colour keeps them dark)
    if (this.lists.dark) { (this.lists.metal ||= []).push(...this.lists.dark); delete this.lists.dark; }
    for (const slot in this.lists) {
      const list = this.lists[slot];
      const merged = list.length === 1 ? list[0] : mergeGeometries(list);
      if (list.length > 1) for (const g of list) g.dispose();
      merged.computeBoundingSphere();
      merged.userData.shared = true;
      const mesh = new THREE.Mesh(merged, baseMaterial(slot));
      mesh.name = 'm_' + slot;
      mesh.castShadow = !slot.startsWith('g_') && slot !== 'decal' && slot !== 'blur';
      mesh.receiveShadow = slot !== 'decal' && !slot.startsWith('g_');
      bone.add(mesh);
    }
    this.lists = {};
    return bone;
  }
}

/** Creates a named bone (Group) at p under parent. */
export function bone(name, parent, p = [0, 0, 0]) {
  const b = new THREE.Group();
  b.name = name; b.position.set(...p);
  if (parent) parent.add(b);
  return b;
}

// ---------------------------------------------------------------- template instancing
const TEMPLATES = new Map();
/**
 * One template hierarchy per type (geometry built once). Returns a fresh instance:
 * { root, B: {name: Object3D}, mats: {flash: Material[], glow: Material[], bySlot}, setFlash(f), setScorch(k), setGlow(k) }
 */
export function instantiate(key, build) {
  let t = TEMPLATES.get(key);
  if (!t) { t = build(); TEMPLATES.set(key, t); }
  const root = t.clone(true);
  const B = {};
  const bySlot = {};
  const flash = [], glow = [], std = [];
  root.traverse((o) => {
    if (o.name && !o.isMesh) B[o.name] = o;
    if (o.isMesh && o.material?.userData.slot) {
      const slot = o.material.userData.slot;
      if (FLASH_SLOTS.has(slot) || slot.startsWith('g_')) {
        let m = bySlot[slot];
        if (!m) {
          m = o.material.clone();
          m.userData = { slot, inst: true };
          copySurface(o.material, m);
          bySlot[slot] = m;
          if (slot.startsWith('g_')) { m.userData.base = m.color.clone(); glow.push(m); } else { flash.push(m); m.userData.baseColor = m.color.clone(); }
          if (m.isMeshStandardMaterial) std.push(m);
        }
        o.material = m;
      } else if (o.material.isMeshStandardMaterial) std.push(o.material);
    }
  });
  // lazily give metals something to reflect when the world provides no environment
  let envDone = false;
  const firstMesh = root.getObjectByProperty('isMesh', true);
  if (firstMesh) firstMesh.onBeforeRender = (renderer, scene) => { if (envDone) return; envDone = true; ensureEnv(renderer, scene, std.filter((m) => m.userData.inst)); };
  let lastFlash = -1;
  const inst = {
    root, B, mats: { flash, glow, bySlot },
    setFlash(f) {
      f = Math.round(clamp(f, 0, 1) * 50) / 50;
      if (f === lastFlash) return; lastFlash = f;
      for (const m of flash) m.emissive.setRGB(f * 0.9, f * 0.32, f * 0.2);
    },
    setScorch(k) { for (const m of flash) m.color.copy(m.userData.baseColor).multiplyScalar(1 - k * 0.7); },
    setGlow(k, slot) {
      for (const m of glow) if (!slot || m.userData.slot === slot) m.color.copy(m.userData.base).multiplyScalar(k);
    },
    dispose() {
      for (const s in bySlot) bySlot[s].dispose();
    },
  };
  return inst;
}

// ---------------------------------------------------------------- IK + gait
const IK = { a1: 0, a2: 0 };
/**
 * Planar 2-bone IK in the leg's YZ plane. dz/dy = target relative to hip (dy < 0).
 * Returns angles from straight-down, positive toward +Z, for the upper (a1) and lower (a2) segment.
 * Bone rotation.x = -a1 (upper), -(a2 - a1) (lower), and foot.rotation.x = a2 - footAngle.
 */
export function ik2(L1, L2, dz, dy, kneeForward = true) {
  let D = Math.hypot(dz, dy);
  D = clamp(D, Math.abs(L1 - L2) + 1e-3, L1 + L2 - 1e-3);
  const base = Math.atan2(dz, -dy);
  const a = Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
  IK.a1 = kneeForward ? base + a : base - a;
  const kz = Math.sin(IK.a1) * L1, ky = -Math.cos(IK.a1) * L1;
  IK.a2 = Math.atan2(dz - kz, -(dy - ky));
  return IK;
}

/** Gait: phase clock driven by ground speed so planted feet do not slide. */
export class Gait {
  constructor({ stride = 1.6, strideK = 0.3, maxStride = 3, duty = 0.6, lift = 0.25, offsets = [0, 0.5] }) {
    Object.assign(this, { stride, strideK, maxStride, duty, lift, offsets });
    this.p = 0; this.w = 0; this.S = stride;
    this.feet = offsets.map(() => ({ z: 0, y: 0, planted: true, swing: 0, landed: false }));
  }
  update(dt, speed) {
    this.w = damp(this.w, clamp(speed / 0.6, 0, 1), 6, dt);
    this.S = clamp(this.stride + speed * this.strideK, this.stride, this.maxStride);
    this.p += (speed * dt) / this.S;
    const half = (this.duty * this.S) / 2;
    for (let i = 0; i < this.feet.length; i++) {
      const f = this.feet[i];
      const q = fract(this.p + this.offsets[i]);
      const wasPlanted = f.planted;
      if (q < this.duty) { const s = q / this.duty; f.z = lerp(half, -half, s); f.y = 0; f.planted = true; f.swing = 0; }
      else { const s = (q - this.duty) / (1 - this.duty); const e = s * s * (3 - 2 * s); f.z = lerp(-half, half, e); f.y = Math.sin(s * Math.PI) * this.lift * (0.6 + 0.4 * this.S / this.stride); f.planted = false; f.swing = s; }
      f.z *= this.w; f.y *= this.w;
      f.landed = f.planted && !wasPlanted && this.w > 0.3;
    }
    return this;
  }
}

// ---------------------------------------------------------------- hydraulic pistons
const _pa = new THREE.Vector3(), _UP = new THREE.Vector3(0, 1, 0);
/** Two-part piston: sleeve lives in boneA (anchored at a), rod lives in boneB (anchored at b); each aims at the other. */
export class Piston {
  constructor(boneA, a, boneB, b, { r = 0.06, len = 0.5, rodLen = 0.5, color = 0x30343a, rodColor = 0xc8ccd0 } = {}) {
    this.A = boneA; this.Bn = boneB;
    this.sleeve = new THREE.Group(); this.sleeve.position.set(...a); boneA.add(this.sleeve);
    this.rod = new THREE.Group(); this.rod.position.set(...b); boneB.add(this.rod);
    this.r = r; this.len = len; this.rodLen = rodLen; this.color = color; this.rodColor = rodColor;
  }
  /** Geometry built into template (call once at template build). */
  buildGeometry() {
    const P = new Parts(2);
    P.add('metal', G.cyl(this.r, this.r, this.len, 12), { p: [0, this.len / 2, 0], c: this.color });
    P.add('metal', G.cyl(this.r * 1.25, this.r * 1.25, 0.05, 12), { p: [0, this.len - 0.03, 0], c: 0x202226 });
    P.add('metal', G.cyl(this.r * 1.3, this.r * 1.3, this.r * 2.2, 10), { p: [0, 0, 0], r: [0, 0, Math.PI / 2], c: 0x55595e });
    P.build(this.sleeve);
    const R = new Parts(2);
    R.add('metal', G.cyl(this.r * 0.55, this.r * 0.55, this.rodLen, 10), { p: [0, this.rodLen / 2, 0], c: this.rodColor, keepUV: true });
    R.add('metal', G.cyl(this.r * 1.1, this.r * 1.1, this.r * 2, 10), { p: [0, 0, 0], r: [0, 0, Math.PI / 2], c: 0x55595e });
    R.build(this.rod);
  }
}
/** Aim all pistons of an instance (sleeve/rod groups looked up by name). Call after root.updateMatrixWorld. */
export function aimPair(sleeve, rod) {
  rod.getWorldPosition(_pa); sleeve.parent.worldToLocal(_pa); _pa.sub(sleeve.position).normalize();
  sleeve.quaternion.setFromUnitVectors(_UP, _pa);
  sleeve.getWorldPosition(_pa); rod.parent.worldToLocal(_pa); _pa.sub(rod.position).normalize();
  rod.quaternion.setFromUnitVectors(_UP, _pa);
}
/** Template-time piston: creates named sleeve/rod groups; returns names for runtime lookup. */
export function addPiston(name, boneA, a, boneB, b, opts) {
  const p = new Piston(boneA, a, boneB, b, opts);
  p.sleeve.name = name + '_s'; p.rod.name = name + '_r';
  p.buildGeometry();
  return name;
}

// ---------------------------------------------------------------- death helpers
const _wv = new THREE.Vector3(), _wq = new THREE.Quaternion(), _wa = new THREE.Vector3();
/** Simple rigid debris in root-local space: gravity, spin, ground bounce at groundY. */
export class Wreck {
  constructor(root, groundY = 0) { this.root = root; this.groundY = groundY; this.items = []; }
  add(obj, vel, spin, radius = 0.3, { bounce = 0.3, friction = 0.6 } = {}) {
    this.root.updateMatrixWorld(true);
    this.root.attach(obj);
    this.items.push({ obj, v: new THREE.Vector3().copy(vel), w: new THREE.Vector3().copy(spin), r: radius, bounce, friction, rest: false });
    return obj;
  }
  update(dt, g = 18) {
    for (const it of this.items) {
      if (it.rest) continue;
      it.v.y -= g * dt;
      it.obj.position.addScaledVector(it.v, dt);
      const l = it.w.length();
      if (l > 1e-4) { _wa.copy(it.w).divideScalar(l); _wq.setFromAxisAngle(_wa, l * dt); it.obj.quaternion.premultiply(_wq); }
      const floor = this.groundY + it.r;
      if (it.obj.position.y < floor) {
        it.obj.position.y = floor;
        if (it.v.y < 0) it.v.y = -it.v.y * it.bounce;
        it.v.x *= it.friction; it.v.z *= it.friction; it.w.multiplyScalar(0.55);
        if (Math.abs(it.v.y) < 0.6 && it.v.lengthSq() < 0.5) { it.v.set(0, 0, 0); it.w.multiplyScalar(0.2); if (it.w.lengthSq() < 0.01) it.rest = true; }
      }
    }
  }
}

/** Additive/alpha point particles (embers, fire, smoke), positions in parent-local space. One draw call per system. */
const PMATS = {};
function particleMaterial(kind) {
  if (PMATS[kind]) return PMATS[kind];
  const smoke = kind.startsWith('smoke');
  const size = { ember: 0.12, fire: 0.9, firebig: 2.6, smoke: 1.4, smokebig: 4.0, spark: 0.08 }[kind] || 0.2;
  const m = new THREE.PointsMaterial({ size, map: spriteTexture(), vertexColors: true, transparent: true, depthWrite: false, blending: smoke ? THREE.NormalBlending : THREE.AdditiveBlending, toneMapped: smoke, sizeAttenuation: true });
  m.userData.shared = true;
  PMATS[kind] = m;
  return m;
}
export class Particles {
  constructor(parent, count, kind = 'ember') {
    this.n = count; this.kind = kind;
    this.pos = new Float32Array(count * 3); this.col = new Float32Array(count * 4);
    this.vel = new Float32Array(count * 3); this.life = new Float32Array(count); this.max = new Float32Array(count);
    this.base = new Float32Array(count * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(this.col, 4));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.points = new THREE.Points(g, particleMaterial(kind));
    this.points.frustumCulled = false;
    this.points.renderOrder = 5;
    parent.add(this.points);
    this.i = 0;
    this.drag = kind.startsWith('smoke') ? 0.6 : 1.5;
    this.grav = kind === 'spark' || kind === 'ember' ? 9 : kind.startsWith('smoke') ? -1.2 : -2.5;
  }
  emit(x, y, z, n, { spread = 1, up = 2, life = 1, color = [1, 0.5, 0.15], jitter = 0.1 } = {}) {
    for (let k = 0; k < n; k++) {
      const i = this.i; this.i = (this.i + 1) % this.n;
      this.pos[i * 3] = x + (Math.random() - 0.5) * jitter; this.pos[i * 3 + 1] = y + (Math.random() - 0.5) * jitter; this.pos[i * 3 + 2] = z + (Math.random() - 0.5) * jitter;
      this.vel[i * 3] = (Math.random() - 0.5) * 2 * spread; this.vel[i * 3 + 1] = up * (0.5 + Math.random()); this.vel[i * 3 + 2] = (Math.random() - 0.5) * 2 * spread;
      this.life[i] = this.max[i] = life * (0.6 + Math.random() * 0.8);
      this.base[i * 3] = color[0]; this.base[i * 3 + 1] = color[1]; this.base[i * 3 + 2] = color[2];
    }
    this.idle = false;
  }
  update(dt) {
    if (this.idle) return;
    const smoke = this.kind.startsWith('smoke');
    const kd = Math.exp(-this.drag * dt);
    let alive = 0;
    for (let i = 0; i < this.n; i++) {
      if (this.life[i] <= 0) { this.col[i * 4 + 3] = 0; continue; }
      alive++;
      this.life[i] -= dt;
      const t = clamp(this.life[i] / this.max[i], 0, 1);
      this.vel[i * 3] *= kd; this.vel[i * 3 + 2] *= kd; this.vel[i * 3 + 1] = this.vel[i * 3 + 1] * kd - this.grav * dt;
      this.pos[i * 3] += this.vel[i * 3] * dt; this.pos[i * 3 + 1] += this.vel[i * 3 + 1] * dt; this.pos[i * 3 + 2] += this.vel[i * 3 + 2] * dt;
      const a = smoke ? Math.sin(t * Math.PI) * 0.55 : t * t;
      const heat = smoke ? 1 : 0.6 + t * 0.8;
      this.col[i * 4] = this.base[i * 3] * heat; this.col[i * 4 + 1] = this.base[i * 3 + 1] * heat * (smoke ? 1 : t); this.col[i * 4 + 2] = this.base[i * 3 + 2] * heat * (smoke ? 1 : t * t);
      this.col[i * 4 + 3] = a;
    }
    const g = this.points.geometry;
    g.attributes.position.needsUpdate = true; g.attributes.color.needsUpdate = true;
    if (!alive) this.idle = true; // last upload cleared every alpha; sleep until the next emit
    this.points.visible = alive > 0;
  }
  dispose() { this.points.parent?.remove(this.points); this.points.geometry.dispose(); }
}

/** Hitbox helper. */
export const hb = (node, x, y, z, radius, part) => ({ node, offset: new THREE.Vector3(x, y, z), radius, part });

/** Generic one-shot timer helper: returns 0..1 progress or -1 if inactive. */
export class OneShot {
  constructor(dur) { this.dur = dur; this.t = -1; }
  start(dur) { if (dur) this.dur = dur; this.t = 0; }
  tick(dt) { if (this.t < 0) return -1; this.t += dt; if (this.t >= this.dur) { this.t = -1; return -1; } return this.t / this.dur; }
  get active() { return this.t >= 0; }
}

/** Common rig plumbing: dispose, flash, death bookkeeping. */
export function finishRig(inst, rig, extras = []) {
  rig.dispose = () => {
    inst.dispose();
    for (const e of extras) e.dispose?.();
    if (rig._fx) for (const p of rig._fx) p.dispose();
    inst.root.traverse((o) => { if (o.isInstancedMesh) o.dispose?.(); });
  };
  return rig;
}

/** Local-space impulse from a world direction (root has only yaw). */
export function toLocalDir(root, dir, out) {
  out.copy(dir || _wv.set(0, 0, -1)); out.y = 0;
  if (out.lengthSq() < 1e-6) out.set(0, 0, -1);
  out.normalize().applyAxisAngle(_UP, -root.rotation.y);
  return out;
}
