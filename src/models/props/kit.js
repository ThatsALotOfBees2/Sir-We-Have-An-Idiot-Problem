// Toolkit for the PROPS area (gates, terminals, turrets, deployables, soldier):
//  * math helpers + seeded rng
//  * procedural panel textures (albedo / normal / roughness) for hard-surface structures
//  * shared PBR materials per surface ("slots") and shared glows
//  * Parts: merges many primitives per material slot into one mesh (box-projected UVs, mirroring)
//  * template cache: build a prop hierarchy once, clone per instance (geometry + materials shared)
//  * Particles: tiny pooled CPU particle system (sparks / smoke / dust) on THREE.Points, no per-frame allocs
//  * hex-grid GLSL helpers for energy shields
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, hazardTexture, sharedGlow, surfaceLayer, envFallback } from '../materials.js';

// ------------------------------------------------------------------ math
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const easeOut = (t) => { t = clamp(t, 0, 1); return 1 - (1 - t) ** 3; };
export const easeIn = (t) => { t = clamp(t, 0, 1); return t * t * t; };
export const easeOutBack = (t) => { t = clamp(t, 0, 1); const c = 1.9; return 1 + (c + 1) * (t - 1) ** 3 + c * (t - 1) ** 2; };
export function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function noise1(x) {
  const i = Math.floor(x), f = x - i;
  const h = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  const u = f * f * (3 - 2 * f);
  return h(i) * (1 - u) + h(i + 1) * u;
}

// ------------------------------------------------------------------ textures
let PANEL = null;
/** Hard-surface panel set: {map, normalMap, roughnessMap} (512², tileable, shared). */
export function panelMaps() {
  if (PANEL) return PANEL;
  const S = 512, R = rng(9137);
  const grid = (n) => { const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = R(); return g; };
  const octs = [grid(4), grid(8), grid(16), grid(32), grid(64)];
  const vnoise = (x, y) => {
    let v = 0, amp = 0.5, tot = 0;
    for (let o = 0; o < octs.length; o++) {
      const n = 4 << o, g = octs[o];
      const fx = x * n, fy = y * n, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const i0 = ((iy % n) + n) % n, i1 = (i0 + 1) % n, j0 = ((ix % n) + n) % n, j1 = (j0 + 1) % n;
      const ux = tx * tx * (3 - 2 * tx), uy = ty * ty * (3 - 2 * ty);
      v += amp * ((g[i0 * n + j0] * (1 - ux) + g[i0 * n + j1] * ux) * (1 - uy) + (g[i1 * n + j0] * (1 - ux) + g[i1 * n + j1] * ux) * uy);
      tot += amp; amp *= 0.5;
    }
    return v / tot;
  };
  const H = new Float32Array(S * S).fill(0.6);
  const A = new Float32Array(S * S).fill(1);
  const RO = new Float32Array(S * S).fill(0.5);
  const rects = [];
  const split = (x, y, w, h, d) => {
    if (d > 4 || (d > 1 && R() < 0.3) || w < 0.09 || h < 0.09) { rects.push([x, y, w, h]); return; }
    const k = 0.3 + R() * 0.4;
    if ((w > h && R() < 0.85) || R() < 0.2) { split(x, y, w * k, h, d + 1); split(x + w * k, y, w * (1 - k), h, d + 1); }
    else { split(x, y, w, h * k, d + 1); split(x, y + h * k, w, h * (1 - k), d + 1); }
  };
  split(0, 0, 1, 1, 0);
  for (const [rx, ry, rw, rh] of rects) {
    const x0 = Math.round(rx * S), y0 = Math.round(ry * S), x1 = Math.round((rx + rw) * S), y1 = Math.round((ry + rh) * S);
    const tint = (R() - 0.5) * 0.12, rough = 0.42 + R() * 0.2, lift = 0.55 + R() * 0.1;
    const vent = rw * rh < 0.03 && R() < 0.35;
    for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) {
      const i = (y % S) * S + (x % S);
      const e = Math.min(x - x0, x1 - 1 - x, y - y0, y1 - 1 - y);
      let h = lift;
      if (e < 2) h = 0.1; else if (e < 6) h = lerp(0.3, lift, (e - 2) / 4);
      if (vent) { const vy = (y - y0) % 9; if (e > 8 && vy < 4) h = 0.2; }
      H[i] = h;
      A[i] = 1 + tint - (e < 2 ? 0.45 : 0) + (e >= 2 && e < 5 ? 0.1 : 0);
      RO[i] = e < 2 ? 0.8 : rough;
    }
    // rivets in the corners of big plates
    if (rw * rh > 0.02) for (const [cx, cy] of [[x0 + 8, y0 + 8], [x1 - 9, y0 + 8], [x0 + 8, y1 - 9], [x1 - 9, y1 - 9]]) {
      for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
        const d = Math.hypot(dx, dy); if (d > 3) continue;
        const i = (((cy + dy) % S + S) % S) * S + (((cx + dx) % S + S) % S);
        H[i] += 0.35 * Math.cos((d / 3) * Math.PI / 2); A[i] += 0.08; RO[i] = 0.35;
      }
    }
  }
  // grime / wear / scratches
  const img = (fn) => { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); const d = g.createImageData(S, S); fn(d.data); g.putImageData(d, 0, 0); return c; };
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x;
    const n = vnoise(x / S, y / S), n2 = vnoise(x / S * 3 + 7.3, y / S * 3 + 1.1);
    A[i] *= 0.78 + n * 0.32 - (n2 > 0.68 ? (n2 - 0.68) * 1.6 : 0);
    RO[i] = clamp(RO[i] + (n - 0.5) * 0.3 + (n2 > 0.68 ? 0.2 : 0), 0.15, 1);
    H[i] += (n - 0.5) * 0.04;
  }
  for (let k = 0; k < 220; k++) { // scratches
    let x = R() * S, y = R() * S; const a = R() * TAU, len = 6 + R() * 40;
    for (let s = 0; s < len; s++) { const i = ((Math.floor(y) % S + S) % S) * S + ((Math.floor(x) % S + S) % S); A[i] += 0.18; RO[i] = 0.3; x += Math.cos(a); y += Math.sin(a); }
  }
  const albedo = img((d) => { for (let i = 0; i < S * S; i++) { const v = clamp(A[i] * 200, 0, 255); d[i * 4] = v; d[i * 4 + 1] = v; d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } });
  const normal = img((d) => {
    const st = 3.2;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const l = H[y * S + ((x - 1 + S) % S)], r = H[y * S + ((x + 1) % S)], u = H[((y - 1 + S) % S) * S + x], dn = H[((y + 1) % S) * S + x];
      let nx = (l - r) * st, ny = (u - dn) * st; const nz = 1; const len = Math.hypot(nx, ny, nz);
      const i = (y * S + x) * 4;
      d[i] = (nx / len * 0.5 + 0.5) * 255; d[i + 1] = (ny / len * 0.5 + 0.5) * 255; d[i + 2] = (nz / len * 0.5 + 0.5) * 255; d[i + 3] = 255;
    }
  });
  const rough = img((d) => { for (let i = 0; i < S * S; i++) { const v = RO[i] * 255; d[i * 4] = v; d[i * 4 + 1] = v; d[i * 4 + 2] = v; d[i * 4 + 3] = 255; } });
  const tex = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.userData.shared = true; return t; };
  PANEL = { map: tex(albedo, true), normalMap: tex(normal, false), roughnessMap: tex(rough, false) };
  return PANEL;
}

/** Fine woven fabric (for soldier cloth), greyscale albedo + normal. */
let FABRIC = null;
export function fabricMaps() {
  if (FABRIC) return FABRIC;
  const S = 128, R = rng(51);
  const mk = (fn, srgb) => {
    const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); const d = g.createImageData(S, S);
    fn(d.data); g.putImageData(d, 0, 0);
    const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.userData.shared = true; return t;
  };
  const h = (x, y) => 0.5 + 0.25 * Math.sin(x * TAU / 4) * (((y >> 2) & 1) ? 1 : -1) + 0.25 * Math.sin(y * TAU / 4) * (((x >> 2) & 1) ? 1 : -1);
  const n = new Float32Array(S * S); for (let i = 0; i < n.length; i++) n[i] = R();
  FABRIC = {
    map: mk((d) => { for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; const v = 196 + h(x, y) * 22 + n[y * S + x] * 24; d[i] = d[i + 1] = d[i + 2] = v; d[i + 3] = 255; } }, true),
    normalMap: mk((d) => { for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const i = (y * S + x) * 4; const dx = (h(x - 1, y) - h(x + 1, y)) * 1.5, dy = (h(x, y - 1) - h(x, y + 1)) * 1.5; const l = Math.hypot(dx, dy, 1); d[i] = (dx / l * 0.5 + 0.5) * 255; d[i + 1] = (dy / l * 0.5 + 0.5) * 255; d[i + 2] = (1 / l * 0.5 + 0.5) * 255; d[i + 3] = 255; } }, false),
  };
  return FABRIC;
}

/** Soft round dot (for particle sprites / glows). */
export function dotTexture() {
  return canvasTexture('props_dot', 64, (g, s) => {
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s / 2);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.55)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  }, { srgb: false });
}

/** Burn / scorch mark decal (RGBA, black soot with charred core). */
export function scorchTexture(seed = 1) {
  return canvasTexture('props_scorch' + seed, 256, (g, s) => {
    const R = rng(seed * 77 + 3);
    g.clearRect(0, 0, s, s);
    for (let k = 0; k < 26; k++) {
      const a = R() * TAU, r = R() * s * 0.22, x = s / 2 + Math.cos(a) * r, y = s / 2 + Math.sin(a) * r, rad = s * (0.08 + R() * 0.2);
      const gr = g.createRadialGradient(x, y, 0, x, y, rad);
      gr.addColorStop(0, `rgba(8,6,5,${0.35 + R() * 0.3})`); gr.addColorStop(1, 'rgba(10,8,6,0)');
      g.fillStyle = gr; g.fillRect(0, 0, s, s);
    }
    g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = 2;
    for (let k = 0; k < 14; k++) { // splatter streaks
      const a = R() * TAU; g.beginPath(); g.moveTo(s / 2 + Math.cos(a) * s * 0.12, s / 2 + Math.sin(a) * s * 0.12); g.lineTo(s / 2 + Math.cos(a) * s * (0.3 + R() * 0.18), s / 2 + Math.sin(a) * s * (0.3 + R() * 0.18)); g.stroke();
    }
    const gr = g.createRadialGradient(s / 2, s / 2, 0, s / 2, s / 2, s * 0.12);
    gr.addColorStop(0, 'rgba(40,22,10,0.95)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    g.fillStyle = gr; g.fillRect(0, 0, s, s);
  });
}

/** Stencil text decal (white/yellow paint on transparent). */
export function stencilTexture(text, { color = '#e8e2cc', w = 512, h = 128, font = 'bold 84px monospace', bar = false } = {}) {
  return canvasTexture('props_stencil_' + text + color + w + h + bar, w, (g, s) => {
    // canvasTexture makes square canvases: draw in the top band and use uv repeat/offset
    g.clearRect(0, 0, s, s);
    g.fillStyle = color; g.font = font; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.globalAlpha = 0.92;
    g.fillText(text, s / 2, (h / w) * s / 2);
    if (bar) { g.fillRect(s * 0.06, (h / w) * s * 0.88, s * 0.88, (h / w) * s * 0.06); }
    // paint wear
    g.globalCompositeOperation = 'destination-out';
    const R = rng(text.length * 31 + 7);
    for (let i = 0; i < 260; i++) { g.globalAlpha = R() * 0.7; g.fillRect(R() * s, R() * (h / w) * s, 1 + R() * 4, 1 + R() * 3); }
    g.globalCompositeOperation = 'source-over'; g.globalAlpha = 1;
  }, { repeat: [1, h / w] });
}

/** Neutral procedural studio/sky equirect used as envMap (the game scene has no environment map). */
let ENV = null;
export function envTexture() {
  if (ENV) return ENV;
  const c = document.createElement('canvas'); c.width = 256; c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createLinearGradient(0, 0, 0, 128);
  gr.addColorStop(0, '#9fb3c8'); gr.addColorStop(0.45, '#d8d2c4'); gr.addColorStop(0.52, '#6d655c'); gr.addColorStop(1, '#2a2622');
  g.fillStyle = gr; g.fillRect(0, 0, 256, 128);
  // soft "sun" + bounce panels to give metals readable highlights
  const blob = (x, y, r, col) => { const b = g.createRadialGradient(x, y, 0, x, y, r); b.addColorStop(0, col); b.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = b; g.fillRect(x - r, y - r, r * 2, r * 2); };
  blob(70, 30, 34, 'rgba(255,250,235,0.95)'); blob(190, 40, 26, 'rgba(220,235,255,0.6)'); blob(130, 70, 50, 'rgba(255,240,220,0.25)');
  ENV = new THREE.CanvasTexture(c);
  ENV.mapping = THREE.EquirectangularReflectionMapping;
  ENV.colorSpace = THREE.SRGBColorSpace;
  ENV.userData.shared = true;
  return ENV;
}

// ------------------------------------------------------------------ materials
const MATS = new Map();
// painted slots are dielectric (paint is not metal): low metalness, the surface layer chips them to bare steel
const SLOT_DEFS = {
  gate: { color: 0x60676b, metalness: 0.12, roughness: 0.6, panel: true, surf: { k: 'paint', wear: 0.55, rust: 0.12 } },
  gateDark: { color: 0x353a3e, metalness: 0.15, roughness: 0.56, panel: true, surf: { k: 'paint', wear: 0.5, rust: 0.12 } },
  olive: { color: 0x4c553c, metalness: 0.1, roughness: 0.62, panel: true, surf: { k: 'paint', wear: 0.5, rust: 0.06 } },
  tan: { color: 0x857759, metalness: 0.08, roughness: 0.66, panel: true, surf: { k: 'paint', wear: 0.5, rust: 0.06 } },
  white: { color: 0xb4b6b1, metalness: 0.06, roughness: 0.52, panel: true, surf: { k: 'paint', wear: 0.4, rust: 0.04 } },
  steel: { color: 0x9da3a8, metalness: 0.9, roughness: 0.32, panel: true, surf: { k: 'metal', rust: 0.08 } },
  gunmetal: { color: 0x3a3f45, metalness: 0.85, roughness: 0.38, panel: true, surf: { k: 'metal', rust: 0.06 } },
  dark: { color: 0x202326, metalness: 0.15, roughness: 0.62, panel: true, surf: { k: 'paint', wear: 0.35, rust: 0.05 } },
  rubber: { color: 0x141516, metalness: 0.0, roughness: 0.9, surf: { k: 'poly', wear: 0.5 } },
  hazard: { color: 0xe6e6e6, metalness: 0.08, roughness: 0.62, hazard: true, surf: { k: 'paint', wear: 0.8, rust: 0.1 } },
  concrete: { color: 0x7d7a74, metalness: 0.0, roughness: 0.95, panel: true },
  copper: { color: 0xc87a45, metalness: 0.95, roughness: 0.3, surf: { k: 'metal', rust: 0, detail: 0.6 } },
  ceramic: { color: 0xd8d3c8, metalness: 0.0, roughness: 0.35, surf: { k: 'poly', wear: 0.3, detail: 0.4, normal: 0.3 } },
  glass: { color: 0x0b1418, metalness: 0.9, roughness: 0.08 },
  enemy: { color: 0x2b2627, metalness: 0.3, roughness: 0.5, panel: true, surf: { k: 'paint', wear: 0.6, rust: 0.2 } },
  rust: { color: 0x6b3a26, metalness: 0.5, roughness: 0.75, panel: true, surf: { k: 'metal', rust: 0.7 } },
  enemyRed: { color: 0x6a1a15, metalness: 0.15, roughness: 0.52, panel: true, surf: { k: 'paint', wear: 0.6, rust: 0.2 } },
  fabric: { color: 0x474c3f, metalness: 0.0, roughness: 0.95, fabric: true, surf: { k: 'fabric', wear: 0.4 } },
  fabricDark: { color: 0x26292a, metalness: 0.0, roughness: 0.92, fabric: true, surf: { k: 'fabric', wear: 0.4 } },
  armorTrooper: { color: 0x7a7a5e, metalness: 0.1, roughness: 0.58, panel: true, surf: { k: 'paint', wear: 0.45, rust: 0.03 } },
  rubble: { color: 0x4d5257, metalness: 0.3, roughness: 0.85, panel: true, surf: { k: 'paint', wear: 0.9, rust: 0.3, grime: 0.9 } },
  soot: { color: 0x171513, metalness: 0.2, roughness: 0.95, panel: true, surf: { k: 'paint', wear: 0.6, rust: 0.2, grime: 1 } },
};
// surface-layer defaults per kind: scale = texture repeats per metre (triplanar)
const SURF_KINDS = {
  paint: { kind: 'paint', scale: 1.1, grime: 0.55, detail: 0.85, normal: 0.6 },
  metal: { kind: 'metal', scale: 1.1, grime: 0.55, detail: 0.9, normal: 0.6, wear: 0.4 },
  poly: { kind: 'poly', scale: 4, grime: 0.5, detail: 0.6, normal: 0.6 },
  fabric: { kind: 'fabric', scale: 16, grime: 0.6, detail: 0.4, normal: 0.45, edgeRadius: 0.05 },
};
/** Shared PBR material for a surface slot (see SLOT_DEFS). */
export function mat(slot) {
  if (MATS.has(slot)) return MATS.get(slot);
  const d = SLOT_DEFS[slot];
  if (!d) throw new Error('props: unknown material slot ' + slot);
  const o = { color: d.color, metalness: d.metalness, roughness: d.roughness };
  if (d.panel) { const P = panelMaps(); o.map = P.map; o.normalMap = P.normalMap; o.roughnessMap = P.roughnessMap; o.normalScale = new THREE.Vector2(0.9, 0.9); }
  // woven detail comes from the surface layer's photographic fabric pack; the procedural weave stays as a faint albedo base
  if (d.fabric) { const F = fabricMaps(); o.map = F.map; }
  if (d.hazard) o.map = hazardTexture();
  o.envMap = envTexture(); o.envMapIntensity = d.env ?? 0.75;
  const m = new THREE.MeshStandardMaterial(o);
  m.userData.shared = true;
  // photographic detail + wear (materials.js surface layer), object-space triplanar in metres
  if (d.surf) surfaceLayer(m, { proj: 'tri', dust: 0.35, ground: 0.6, edgeRadius: 0.03, ...SURF_KINDS[d.surf.k], ...d.surf });
  // the procedural studio env only stands in where the scene has none (menu / viewer); in game the
  // world's HDRI environment (scene.environment) lights props like everything else
  envFallback(m, o.envMap, o.envMapIntensity);
  MATS.set(slot, m);
  return m;
}
/** Shared unlit glow (blooms), namespaced. */
export const glow = (key, color, intensity = 2.5) => sharedGlow('props_' + key, color, intensity);

/** Shared transparent decal material (polygonOffset so it sits on surfaces). */
export function decalMat(key, tex, { opacity = 1, roughness = 0.8, metalness = 0.1 } = {}) {
  const k = 'decal_' + key;
  if (MATS.has(k)) return MATS.get(k);
  const m = new THREE.MeshStandardMaterial({ map: tex, transparent: true, opacity, roughness, metalness, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
  m.userData.shared = true;
  MATS.set(k, m);
  return m;
}

/** Shared additive unlit material (glow cards, beams), colour multiplied for bloom. */
export function additiveMat(key, color, intensity = 2, { map = null, opacity = 1, side = THREE.DoubleSide } = {}) {
  const k = 'add_' + key;
  if (MATS.has(k)) return MATS.get(k);
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), map, transparent: true, opacity, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side });
  m.userData.shared = true;
  MATS.set(k, m);
  return m;
}

/** Camera-facing additive glow card (shared material per key). */
export function haloSprite(key, color, intensity = 1, size = 1) {
  const k = 'halo_' + key;
  let m = MATS.get(k);
  if (!m) {
    m = new THREE.SpriteMaterial({ map: dotTexture(), color: new THREE.Color(color).multiplyScalar(intensity), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false });
    m.userData.shared = true; MATS.set(k, m);
  }
  const s = new THREE.Sprite(m);
  s.scale.setScalar(size);
  return s;
}

// ------------------------------------------------------------------ geometry helpers
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3();
export const rbox = (w, h, d, r = 0.03, seg = 2) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-3, h / 2 - 1e-3, d / 2 - 1e-3));
export const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
export const cyl = (rt, rb, h, seg = 16, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
export const sphere = (r, ws = 16, hs = 12) => new THREE.SphereGeometry(r, ws, hs);
export const torus = (r, t, rs = 8, ts = 24, arc = TAU) => new THREE.TorusGeometry(r, t, rs, ts, arc);
export const capsule = (r, len, cs = 4, rs = 12) => new THREE.CapsuleGeometry(r, len, cs, rs);
/** Lathe from [[radius, y], ...] (bottom to top). */
export const lathe = (pts, seg = 24) => new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(0, r), y)), seg);
/** Extrude a 2D outline [[x,y],...] along Z (centred), with bevel. */
export function prism(pts, depth, bevel = 0.02, bevelSeg = 1) {
  const sh = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.001, depth - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: bevelSeg, curveSegments: 6 });
  g.translate(0, 0, -(depth - bevel * 2) / 2);
  return g;
}
/** Chamfered plate: w × h outline with corner cut c, thickness d (along Z). */
export function plate(w, h, d, c = 0.08, bevel = 0.015) {
  const x = w / 2 - bevel, y = h / 2 - bevel, cc = Math.min(c, x * 0.9, y * 0.9);
  return prism([[-x + cc, -y], [x - cc, -y], [x, -y + cc], [x, y - cc], [x - cc, y], [-x + cc, y], [-x, y - cc], [-x, -y + cc]], d, bevel);
}
/** Tube along points [[x,y,z],...]. */
export function tube(pts, r, seg = 24, radial = 6) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(curve, seg, r, radial, false);
}

function toBasic(geo) {
  let g = geo.index ? geo.toNonIndexed() : geo.clone();
  for (const k of Object.keys(g.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
  g.clearGroups();
  return g;
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
/** Box-project UVs by face normal (constant texel density; tile = metres per texture repeat). */
function boxUV(g, tile) {
  const P = g.attributes.position.array, U = g.attributes.uv.array, k = 1 / tile;
  for (let t = 0; t < P.length / 9; t++) {
    const o = t * 9;
    _a.set(P[o], P[o + 1], P[o + 2]); _b.set(P[o + 3], P[o + 4], P[o + 5]); _c.set(P[o + 6], P[o + 7], P[o + 8]);
    _b.sub(_a); _c.sub(_a); _b.cross(_c);
    const ax = Math.abs(_b.x), ay = Math.abs(_b.y), az = Math.abs(_b.z);
    for (let v = 0; v < 3; v++) {
      const x = P[o + v * 3], y = P[o + v * 3 + 1], z = P[o + v * 3 + 2], ui = (t * 3 + v) * 2;
      if (ax >= ay && ax >= az) { U[ui] = z * k; U[ui + 1] = y * k; }
      else if (ay >= az) { U[ui] = x * k; U[ui + 1] = z * k; }
      else { U[ui] = x * k; U[ui + 1] = y * k; }
    }
  }
}
function flipWinding(g) {
  for (const name of ['position', 'normal', 'uv']) {
    const at = g.attributes[name], n = at.itemSize, a = at.array;
    for (let t = 0; t < at.count / 3; t++) {
      const o1 = (t * 3 + 1) * n, o2 = (t * 3 + 2) * n;
      for (let k = 0; k < n; k++) { const tmp = a[o1 + k]; a[o1 + k] = a[o2 + k]; a[o2 + k] = tmp; }
    }
  }
}
export function matrixOf({ p = [0, 0, 0], r = [0, 0, 0], s = [1, 1, 1], order = 'XYZ' } = {}) {
  _e.set(r[0], r[1], r[2], order); _q.setFromEuler(_e);
  return new THREE.Matrix4().compose(_p.set(p[0], p[1], p[2]), _q, typeof s === 'number' ? _s.setScalar(s) : _s.set(s[0], s[1], s[2]));
}

/**
 * Collects primitives per material slot and merges them into one mesh per slot.
 *   parts.add('steel', cyl(...), {p:[x,y,z], r:[rx,ry,rz], s, mirror:true, uv:1, keepUV:false})
 *   mirror: also adds the X-mirrored copy.  uv: metres per texture tile (box projection).
 */
export class Parts {
  constructor(uv = 1.5) { this.slots = new Map(); this.uv = uv; }
  add(slot, geo, o = {}) {
    const m = o.matrix || matrixOf(o);
    const base = toBasic(geo);
    const put = (mx, mirror) => {
      const g = base.clone();
      g.applyMatrix4(mx);
      if (mirror) flipWinding(g);
      if (!o.keepUV) boxUV(g, o.uv ?? this.uv);
      if (!this.slots.has(slot)) this.slots.set(slot, []);
      this.slots.get(slot).push(g);
    };
    put(m, false);
    if (o.mirror) put(new THREE.Matrix4().makeScale(-1, 1, 1).multiply(m), true);
    geo.dispose?.();
    return this;
  }
  /** Returns merged geometries {slot: BufferGeometry} (marked shared). */
  merge() {
    const out = {};
    for (const [slot, list] of this.slots) {
      const g = mergeGeometries(list, false);
      g.computeBoundingSphere(); g.computeBoundingBox();
      g.userData.shared = true;
      out[slot] = g;
      for (const l of list) l.dispose();
    }
    this.slots.clear();
    return out;
  }
  /** Merged meshes in a Group. matFor(slot) -> material (default: mat(slot)). */
  build(matFor = mat, { shadows = true, name = '' } = {}) {
    const grp = new THREE.Group(); grp.name = name;
    const geos = this.merge();
    for (const slot in geos) {
      const m = new THREE.Mesh(geos[slot], matFor(slot));
      m.name = name ? `${name}:${slot}` : slot;
      m.castShadow = shadows; m.receiveShadow = true;
      grp.add(m);
    }
    return grp;
  }
}

/** Mesh with shadows. */
export function mesh(geo, material, { p, r, s, shadows = true, name } = {}) {
  const m = new THREE.Mesh(geo, material);
  if (p) m.position.set(p[0], p[1], p[2]);
  if (r) m.rotation.set(r[0], r[1], r[2]);
  if (s !== undefined) typeof s === 'number' ? m.scale.setScalar(s) : m.scale.set(s[0], s[1], s[2]);
  m.castShadow = shadows; m.receiveShadow = true;
  if (name) m.name = name;
  return m;
}
export function sharedGeo(g) { g.userData.shared = true; return g; }
export function group(name, parent, p) { const g = new THREE.Group(); g.name = name; if (p) g.position.set(p[0], p[1], p[2]); if (parent) parent.add(g); return g; }

// ------------------------------------------------------------------ templates
const TEMPLATES = new Map();
/** Build once (build() -> Object3D), return a deep clone sharing geometry & materials. */
export function fromTemplate(key, build) {
  if (!TEMPLATES.has(key)) {
    const t = build();
    t.traverse((o) => { if (o.geometry) o.geometry.userData.shared = true; });
    TEMPLATES.set(key, t);
  }
  return TEMPLATES.get(key).clone(true);
}
/** Map of descendants by name. */
export function nodes(root) {
  const out = {};
  root.traverse((o) => { if (o.name && !out[o.name]) out[o.name] = o; });
  return out;
}

// ------------------------------------------------------------------ particles
const P_VERT = /* glsl */`
attribute float aSize; attribute float aAlpha; attribute vec3 aColor;
varying float vA; varying vec3 vC;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  gl_PointSize = aSize * projectionMatrix[1][1] * 330.0 / max(0.2, -mv.z);
  vA = aAlpha; vC = aColor;
}`;
const P_FRAG_ADD = /* glsl */`
varying float vA; varying vec3 vC;
void main() {
  float d = length(gl_PointCoord - 0.5);
  float a = smoothstep(0.5, 0.0, d); a *= a;
  if (vA * a < 0.003) discard;
  gl_FragColor = vec4(vC * a * vA, 1.0);
}`;
const P_FRAG_SMOKE = /* glsl */`
varying float vA; varying vec3 vC;
void main() {
  vec2 q = gl_PointCoord - 0.5;
  float d = length(q);
  float n = sin(q.x * 17.0 + q.y * 11.0) * 0.06 + sin(q.y * 23.0 - q.x * 7.0) * 0.05;
  float a = smoothstep(0.5, 0.12, d + n) * vA;
  if (a < 0.003) discard;
  gl_FragColor = vec4(vC * (0.85 + 0.3 * (0.5 - q.y)), a);
}`;
const PMATS = {};
function particleMat(kind) {
  if (PMATS[kind]) return PMATS[kind];
  const add = kind !== 'smoke';
  const m = new THREE.ShaderMaterial({
    vertexShader: P_VERT, fragmentShader: add ? P_FRAG_ADD : P_FRAG_SMOKE,
    transparent: true, depthWrite: false, blending: add ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: false,
  });
  m.userData.shared = true;
  PMATS[kind] = m;
  return m;
}
/**
 * Pooled particles in the parent's local space.
 * kind 'spark' (additive, gravity), 'glow' (additive, floaty), 'smoke' (alpha, grows, rises).
 */
export class Particles {
  constructor(kind, max = 48) {
    this.kind = kind; this.max = max; this.alive = 0; this.next = 0;
    this.pos = new Float32Array(max * 3); this.vel = new Float32Array(max * 3);
    this.age = new Float32Array(max); this.life = new Float32Array(max); this.size0 = new Float32Array(max);
    this.col = new Float32Array(max * 3); this.alpha = new Float32Array(max); this.size = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aColor', new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aAlpha', new THREE.BufferAttribute(this.alpha, 1).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute('aSize', new THREE.BufferAttribute(this.size, 1).setUsage(THREE.DynamicDrawUsage));
    this.points = new THREE.Points(g, particleMat(kind));
    this.points.frustumCulled = false;
    this.points.renderOrder = kind === 'smoke' ? 5 : 6;
    this.gravity = kind === 'spark' ? -9 : kind === 'smoke' ? 0.6 : 0.4;
    this.drag = kind === 'spark' ? 0.6 : 1.4;
    this.dirty = false;
  }
  emit(x, y, z, vx, vy, vz, life, size, r = 1, g = 1, b = 1) {
    const i = this.next; this.next = (this.next + 1) % this.max;
    this.pos[i * 3] = x; this.pos[i * 3 + 1] = y; this.pos[i * 3 + 2] = z;
    this.vel[i * 3] = vx; this.vel[i * 3 + 1] = vy; this.vel[i * 3 + 2] = vz;
    this.age[i] = 0; this.life[i] = life; this.size0[i] = size;
    this.col[i * 3] = r; this.col[i * 3 + 1] = g; this.col[i * 3 + 2] = b;
    this.alive = this.max;
  }
  /** Burst of sparks around a local point. */
  burst(x, y, z, n, speed = 4, { r = 3, g = 1.6, b = 0.5, life = 0.5, size = 0.06, up = 1 } = {}) {
    for (let k = 0; k < n; k++) {
      const a = Math.random() * TAU, e = Math.random() * 0.9 + 0.1;
      const sp = speed * (0.4 + Math.random() * 0.8);
      this.emit(x, y, z, Math.cos(a) * sp * (1 - e * 0.5), sp * e * up, Math.sin(a) * sp * (1 - e * 0.5), life * (0.5 + Math.random()), size * (0.6 + Math.random() * 0.8), r, g, b);
    }
  }
  update(dt) {
    if (!this.alive) return;
    let any = 0;
    const smoke = this.kind === 'smoke', fd = Math.exp(-this.drag * dt);
    for (let i = 0; i < this.max; i++) {
      if (this.age[i] >= this.life[i]) { if (this.alpha[i] !== 0) { this.alpha[i] = 0; this.size[i] = 0; } continue; }
      any++;
      this.age[i] += dt;
      const k = this.age[i] / this.life[i];
      const o = i * 3;
      this.vel[o] *= fd; this.vel[o + 2] *= fd; this.vel[o + 1] = this.vel[o + 1] * fd + this.gravity * dt;
      this.pos[o] += this.vel[o] * dt; this.pos[o + 1] += this.vel[o + 1] * dt; this.pos[o + 2] += this.vel[o + 2] * dt;
      if (!smoke && this.kind === 'spark' && this.pos[o + 1] < 0.02) { this.pos[o + 1] = 0.02; this.vel[o + 1] *= -0.3; }
      if (smoke) { this.alpha[i] = Math.min(1, k * 6) * (1 - k) * 0.55; this.size[i] = this.size0[i] * (0.5 + k * 1.8); }
      else { this.alpha[i] = k > 1 ? 0 : (1 - k); this.size[i] = this.size0[i] * (1 - k * 0.5); }
      if (k >= 1) { this.alpha[i] = 0; this.size[i] = 0; }
    }
    const a = this.points.geometry.attributes;
    a.position.needsUpdate = true; a.aAlpha.needsUpdate = true; a.aSize.needsUpdate = true; a.aColor.needsUpdate = true;
    if (!any) this.alive = 0;
  }
  dispose() { this.points.geometry.dispose(); }
}

// ------------------------------------------------------------------ GLSL
export const GLSL_HEX = /* glsl */`
float hexDist(vec2 p) { p = abs(p); return max(dot(p, normalize(vec2(1.0, 1.7320508))), p.x); }
// returns (edgeDistance 0..0.5, cellId.xy)
vec3 hexCell(vec2 uv) {
  vec2 r = vec2(1.0, 1.7320508), h = r * 0.5;
  vec2 a = mod(uv, r) - h, b = mod(uv - h, r) - h;
  vec2 gv = dot(a, a) < dot(b, b) ? a : b;
  return vec3(0.5 - hexDist(gv), uv - gv);
}
float hash12(vec2 p) { vec3 p3 = fract(vec3(p.xyx) * 0.1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
`;
