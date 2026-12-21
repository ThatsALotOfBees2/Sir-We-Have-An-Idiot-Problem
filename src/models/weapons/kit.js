// Weapon model kit: shared materials, procedural textures, geometry helpers and
// a GunBuilder that merges static parts per (node, material) so each gun is a
// handful of draw calls. Guns are authored in "gun space": grip at origin,
// barrel along +Z, +Y up, shooter's right side = -X.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { canvasTexture, grimeTexture, hazardTexture, surfaceLayer, envFallback } from '../materials.js';

const D2R = Math.PI / 180;
const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3();
const UP = new THREE.Vector3(0, 1, 0);

// ------------------------------------------------------------------ environment
// Procedural studio cube map so metal reads as metal in the viewmodel scene (which
// has no environment) and in the menu/world. Converted to PMREM by the renderer.
let ENV = null;
export function weaponEnv() {
  if (ENV) return ENV;
  const S = 64;
  const face = (draw) => { const c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'); draw(g); return c; };
  const side = (warm, box) => face((g) => {
    const gr = g.createLinearGradient(0, 0, 0, S);
    gr.addColorStop(0, warm ? '#d8d2c8' : '#b8c4d4'); gr.addColorStop(0.45, warm ? '#8a8378' : '#6f7884');
    gr.addColorStop(0.55, '#4a4640'); gr.addColorStop(1, '#1c1a18');
    g.fillStyle = gr; g.fillRect(0, 0, S, S);
    if (box) { g.fillStyle = warm ? '#fff4e0' : '#e8f0ff'; g.fillRect(box[0] * S, box[1] * S, box[2] * S, box[3] * S); }
  });
  const imgs = [
    side(true, [0.2, 0.12, 0.5, 0.22]),   // +x key softbox
    side(false, [0.55, 0.18, 0.3, 0.12]), // -x cool rim
    face((g) => { g.fillStyle = '#c8ccd2'; g.fillRect(0, 0, S, S); g.fillStyle = '#ffffff'; g.fillRect(S * 0.25, S * 0.3, S * 0.5, S * 0.4); }),
    face((g) => { g.fillStyle = '#1a1816'; g.fillRect(0, 0, S, S); }),
    side(false, null),
    side(true, [0.1, 0.25, 0.25, 0.1]),
  ];
  ENV = new THREE.CubeTexture(imgs);
  ENV.colorSpace = THREE.SRGBColorSpace;
  ENV.needsUpdate = true;
  ENV.userData.shared = true;
  return ENV;
}

// ------------------------------------------------------------------ textures
export function stippleTexture() {
  return canvasTexture('wpn_stipple', 128, (g, s) => {
    g.fillStyle = '#808080'; g.fillRect(0, 0, s, s);
    let x = 7;
    const rnd = () => ((x = (x * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 2200; i++) { const v = rnd() < 0.5 ? 40 : 220; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(rnd() * s, rnd() * s, 1.5, 1.5); }
  }, { srgb: false, repeat: [3, 3] });
}
function brushedTexture() {
  return canvasTexture('wpn_brushed', 128, (g, s) => {
    g.fillStyle = '#9a9a9a'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 260; i++) { const v = 110 + Math.random() * 120; g.fillStyle = `rgba(${v},${v},${v},0.35)`; g.fillRect(0, Math.random() * s, s, 1); }
    for (let i = 0; i < 30; i++) { g.fillStyle = 'rgba(255,255,255,0.25)'; g.fillRect(Math.random() * s, Math.random() * s, 2 + Math.random() * 5, 1); }
  }, { srgb: false, repeat: [2, 2] });
}

/** Per-weapon stencil decal sheet (name, serial, arrows). */
export function decalTexture(id, lines, accent = '#e8b818') {
  return canvasTexture(`wpn_decal_${id}`, 256, (g, s) => {
    g.clearRect(0, 0, s, s);
    g.fillStyle = 'rgba(230,232,228,0.92)';
    g.font = 'bold 34px monospace'; g.textBaseline = 'top';
    g.fillText(lines[0] || '', 10, 14, 238);
    g.font = '18px monospace';
    g.fillStyle = 'rgba(200,204,200,0.8)';
    g.fillText(lines[1] || '', 10, 58);
    g.fillText(lines[2] || '', 10, 82);
    // arrows / selector marks
    g.fillStyle = accent;
    g.fillRect(10, 118, 60, 10);
    g.beginPath(); g.moveTo(70, 110); g.lineTo(90, 123); g.lineTo(70, 136); g.fill();
    g.fillStyle = 'rgba(230,232,228,0.85)';
    if (lines[3]) { g.font = 'bold 20px monospace'; g.fillText(lines[3], 10, 150); }
    // warning box
    g.strokeStyle = accent; g.lineWidth = 3; g.strokeRect(8, 190, 160, 50);
    g.fillStyle = accent; g.font = 'bold 16px monospace'; g.fillText(lines[4] || '! CAUTION HOT', 16, 197, 146); g.fillText(lines[5] ?? '  BARREL', 16, 217, 146);
    // wear speckle (erases)
    g.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(0,0,0,${0.3 + Math.random() * 0.6})`; g.fillRect(Math.random() * s, Math.random() * s, 1 + Math.random() * 3, 1 + Math.random() * 2); }
    g.globalCompositeOperation = 'source-over';
  });
}

/** Additive muzzle-flash sprite sheets. */
export function flashTexture(kind = 'star') {
  return canvasTexture(`wpn_flash_${kind}`, 128, (g, s) => {
    g.clearRect(0, 0, s, s);
    const c = s / 2;
    if (kind === 'star') {
      const gr = g.createRadialGradient(c, c, 0, c, c, c);
      gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.15, 'rgba(255,230,170,0.95)');
      gr.addColorStop(0.4, 'rgba(255,150,40,0.45)'); gr.addColorStop(1, 'rgba(255,90,0,0)');
      g.fillStyle = gr; g.fillRect(0, 0, s, s);
      g.globalCompositeOperation = 'lighter';
      for (let i = 0; i < 7; i++) {
        const a = (i / 7) * Math.PI * 2 + 0.3;
        g.save(); g.translate(c, c); g.rotate(a);
        const lg = g.createLinearGradient(0, 0, c, 0);
        lg.addColorStop(0, 'rgba(255,240,200,0.9)'); lg.addColorStop(1, 'rgba(255,120,20,0)');
        g.fillStyle = lg; g.beginPath(); g.moveTo(0, -5); g.lineTo(c * (0.75 + (i % 3) * 0.1), 0); g.lineTo(0, 5); g.fill();
        g.restore();
      }
    } else { // side plume
      const lg = g.createLinearGradient(0, 0, s, 0);
      lg.addColorStop(0, 'rgba(255,255,230,1)'); lg.addColorStop(0.3, 'rgba(255,200,90,0.8)'); lg.addColorStop(1, 'rgba(255,80,0,0)');
      g.fillStyle = lg;
      g.beginPath(); g.moveTo(0, c - 10); g.quadraticCurveTo(s * 0.5, c - 34, s, c); g.quadraticCurveTo(s * 0.5, c + 34, 0, c + 10); g.fill();
    }
  }, { srgb: true });
}

// ------------------------------------------------------------------ materials
const MATS = new Map();
// Surface finishes (materials.js surface layer, object-space triplanar; scale = repeats per metre).
// Anodised / painted parts chip to bare aluminium on edges, parkerized steel polishes on edges,
// polymer / rubber / glove leather get a fine grain, sleeves a woven fabric.
const ALU = 0xa9adb2, STEEL_BARE = 0x8c9094;
const FIN = {
  parkerized: { kind: 'metal', scale: 3, wear: 0.7, rust: 0.02, grime: 0.5, detail: 0.7, normal: 0.35 },
  steel: { kind: 'metal', scale: 3, wear: 0.4, rust: 0, grime: 0.4, detail: 0.6, normal: 0.3 },
  anodized: { kind: 'paint', scale: 3, wear: 0.8, rust: 0, grime: 0.5, detail: 0.9, normal: 0.3, bare: ALU },
  cerakote: { kind: 'paint', scale: 3, wear: 0.72, rust: 0, grime: 0.55, detail: 0.7, normal: 0.35, bare: ALU },
  paintSteel: { kind: 'paint', scale: 3, wear: 0.7, rust: 0.03, grime: 0.5, detail: 0.7, normal: 0.35, bare: STEEL_BARE },
  polymer: { kind: 'poly', scale: 9, wear: 0.45, grime: 0.55, detail: 0.5, normal: 0.55 },
  rubber: { kind: 'poly', scale: 7, wear: 0.3, grime: 0.6, detail: 0.4, normal: 0.7 },
  leather: { kind: 'poly', scale: 6, wear: 0.55, grime: 0.6, detail: 0.7, normal: 0.8 },
  fabric: { kind: 'fabric', scale: 9, wear: 0.35, grime: 0.55, detail: 0.75, normal: 1.0, edgeRadius: 0.02 },
  gloveFabric: { kind: 'fabric', scale: 24, wear: 0.4, grime: 0.5, detail: 0.6, normal: 0.8, edgeRadius: 0.006 },
};
function mk(key, opts, fin = null, physical = null) {
  if (MATS.has(key)) return MATS.get(key);
  const m = physical ? new THREE.MeshPhysicalMaterial({ envMapIntensity: 0.9, ...opts, ...physical }) : new THREE.MeshStandardMaterial({ envMapIntensity: 0.9, ...opts });
  m.userData.shared = true; m.name = `wpn_${key}`;
  // in game the viewmodel scene shares the map's HDRI environment; the studio cube is only a fallback
  envFallback(m, weaponEnv(), opts.envMapIntensity ?? 0.9);
  if (fin) surfaceLayer(m, { proj: 'tri', edgeRadius: 0.005, dust: 0, ground: 0, ...FIN[fin] });
  MATS.set(key, m);
  return m;
}
function glow(key, color, intensity) {
  if (MATS.has(key)) return MATS.get(key);
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(intensity), toneMapped: false });
  m.userData.shared = true; m.name = `wpn_${key}`;
  MATS.set(key, m);
  return m;
}

/** Material by key. Glow keys starting with "g_" may be swapped for per-rig animated copies. */
export function M(key) {
  if (MATS.has(key)) return MATS.get(key);
  const grime = grimeTexture(256, 3);
  switch (key) {
    case 'steel': return mk(key, { color: 0x2a2e33, metalness: 0.85, roughness: 0.46, roughnessMap: grime }, 'parkerized');
    case 'steelLight': return mk(key, { color: 0x6a7078, metalness: 0.9, roughness: 0.3, roughnessMap: brushedTexture() }, 'steel');
    case 'chrome': return mk(key, { color: 0xb8bcc2, metalness: 1, roughness: 0.16 }, 'steel');
    case 'black': return mk(key, { color: 0x141619, metalness: 0.45, roughness: 0.5, roughnessMap: grime }, 'anodized');
    case 'dark': return mk(key, { color: 0x060708, metalness: 0.2, roughness: 0.9 });
    case 'polymer': return mk(key, { color: 0x1e2125, metalness: 0.0, roughness: 0.7, bumpMap: stippleTexture(), bumpScale: 0.35 }, 'polymer');
    case 'polySmooth': return mk(key, { color: 0x24282d, metalness: 0.0, roughness: 0.55, roughnessMap: grime }, 'polymer');
    case 'olive': return mk(key, { color: 0x4a5436, metalness: 0.05, roughness: 0.66, roughnessMap: grime }, 'cerakote');
    case 'tan': return mk(key, { color: 0x8c7656, metalness: 0.05, roughness: 0.68, roughnessMap: grime }, 'cerakote');
    case 'tanGrip': return mk(key, { color: 0x857052, metalness: 0.0, roughness: 0.8, bumpMap: stippleTexture(), bumpScale: 0.5 }, 'polymer');
    case 'white': return mk(key, { color: 0xc4c8cc, metalness: 0.1, roughness: 0.4, roughnessMap: grime }, 'paintSteel', { clearcoat: 0.5, clearcoatRoughness: 0.2 });
    case 'navy': return mk(key, { color: 0x24344e, metalness: 0.3, roughness: 0.42, roughnessMap: grime }, 'anodized', { clearcoat: 0.4, clearcoatRoughness: 0.25 });
    case 'red': return mk(key, { color: 0x8a2a20, metalness: 0.2, roughness: 0.48, roughnessMap: grime }, 'paintSteel');
    case 'yellow': return mk(key, { color: 0xc8961c, metalness: 0.2, roughness: 0.5, roughnessMap: grime }, 'paintSteel');
    case 'orange': return mk(key, { color: 0xc0601c, metalness: 0.2, roughness: 0.5, roughnessMap: grime }, 'paintSteel');
    case 'wood': return mk(key, { color: 0x4a2c1a, metalness: 0.0, roughness: 0.6, roughnessMap: brushedTexture() });
    case 'hazard': return mk(key, { map: hazardTexture(128), metalness: 0.1, roughness: 0.6 }, 'paintSteel');
    case 'brass': return mk(key, { color: 0xc8963e, metalness: 1, roughness: 0.32 }, 'steel');
    case 'copper': return mk(key, { color: 0xb8653a, metalness: 1, roughness: 0.3, roughnessMap: brushedTexture() }, 'steel');
    case 'rubber': return mk(key, { color: 0x111214, metalness: 0, roughness: 0.9 }, 'rubber');
    case 'ceramic': return mk(key, { color: 0xdcd6c8, metalness: 0, roughness: 0.32 }, 'polymer');
    case 'shellRed': return mk(key, { color: 0x9a2418, metalness: 0.1, roughness: 0.45 });
    case 'shellGreen': return mk(key, { color: 0x3a5a2a, metalness: 0.1, roughness: 0.45 });
    // coated optic glass: dark, glossy, thin-film (iridescent) coating reflections
    case 'lens': return mk(key, { color: 0x05090e, metalness: 0.0, roughness: 0.03, emissive: 0x061426, emissiveIntensity: 0.5, envMapIntensity: 1.8 }, null,
      { ior: 1.62, specularIntensity: 1, iridescence: 0.9, iridescenceIOR: 1.85, iridescenceThicknessMinimum: 260, iridescenceThicknessMaximum: 520, clearcoat: 1, clearcoatRoughness: 0.02 });
    // sight glass you look THROUGH: barely tinted, mostly transparent, keeps a faint reflection
    case 'lensAmber': return mk(key, { color: 0xffd2a0, metalness: 0.0, roughness: 0.02, transparent: true, opacity: 0.1, depthWrite: false, envMapIntensity: 0.8 }, null,
      { iridescence: 0.6, iridescenceIOR: 1.6, iridescenceThicknessMinimum: 300, iridescenceThicknessMaximum: 480 });
    // frosted ice crystal: bright, glossy, faint cold glow of its own
    case 'ice': return mk(key, { color: 0xbfe8fa, metalness: 0, roughness: 0.14, emissive: 0x1f6a8c, emissiveIntensity: 0.55, envMapIntensity: 1.3 });
    case 'glass': return mk(key, { color: 0x6fd0ff, metalness: 0.1, roughness: 0.05, transparent: true, opacity: 0.28, depthWrite: false });
    // coyote-brown gloves: they must read clearly against black / olive guns ("is it even holding the gun?")
    case 'glove': return mk(key, { color: 0x6c5940, metalness: 0, roughness: 0.82 }, 'gloveFabric');
    case 'gloveGrip': return mk(key, { color: 0x4a3a2a, metalness: 0, roughness: 0.72 }, 'leather');
    case 'gloveArmor': return mk(key, { color: 0x2f3329, metalness: 0.0, roughness: 0.55, roughnessMap: grime }, 'polymer');
    case 'sleeve': return mk(key, { color: 0x3b4838, metalness: 0, roughness: 0.95 }, 'fabric');
    case 'sleeveDark': return mk(key, { color: 0x262d24, metalness: 0, roughness: 0.95 }, 'fabric');
    // glows (bloom-ready, > 1)
    case 'g_green': return glow(key, 0x5dff8a, 3.2);
    case 'g_reticle': return glow(key, 0x4dff7a, 2.0);   // bright enough to read, low enough not to bloom a halo over the target
    case 'g_cyan': return glow(key, 0x40e8ff, 3.0);
    case 'g_blue': return glow(key, 0x4d8cff, 3.0);
    case 'g_arc': return glow(key, 0x9fd8ff, 2.2);
    case 'g_heat': return glow(key, 0xff5a18, 0.2);
    case 'g_amber': return glow(key, 0xffa020, 2.6);
    case 'g_red': return glow(key, 0xff3020, 2.4);
    case 'g_tritium': return glow(key, 0x80ff60, 2.6);
    default:
      if (key.startsWith('decal_')) return null;
      console.warn('[weapons] unknown material', key);
      return mk(key, { color: 0xff00ff });
  }
}
export function decalMaterial(id, lines, accent) {
  const key = `decal_${id}`;
  if (MATS.has(key)) return MATS.get(key);
  const m = new THREE.MeshStandardMaterial({ map: decalTexture(id, lines, accent), transparent: true, depthWrite: false, metalness: 0.2, roughness: 0.6, polygonOffset: true, polygonOffsetFactor: -2, envMapIntensity: 0.5 });
  m.userData.shared = true;
  envFallback(m, weaponEnv(), 0.5);
  MATS.set(key, m);
  return m;
}
export function flashMaterial(kind, color) {
  const key = `flash_${kind}_${color}`;
  if (MATS.has(key)) return MATS.get(key);
  const m = new THREE.MeshBasicMaterial({ map: flashTexture(kind), color: new THREE.Color(color).multiplyScalar(2.2), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false });
  m.userData.shared = true;
  MATS.set(key, m);
  return m;
}

// ------------------------------------------------------------------ geometry
/** Apply position/rotation(deg)/scale to a geometry in place. */
export function xf(geo, p = null, r = null, s = null) {
  _e.set(r ? r[0] * D2R : 0, r ? r[1] * D2R : 0, r ? r[2] * D2R : 0);
  _q.setFromEuler(_e);
  _v.set(p ? p[0] : 0, p ? p[1] : 0, p ? p[2] : 0);
  if (typeof s === 'number') _s.set(s, s, s); else _s.set(s ? s[0] : 1, s ? s[1] : 1, s ? s[2] : 1);
  _m4.compose(_v, _q, _s);
  geo.applyMatrix4(_m4);
  return geo;
}
/** Rounded box. */
export const box = (w, h, d, r = 0.004, seg = 1) => new RoundedBoxGeometry(w, h, d, seg, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
/** Sharp box (cheap). */
export const sbox = (w, h, d) => new THREE.BoxGeometry(w, h, d);
/** Cylinder along +Z. */
export const cylZ = (rf, rb, len, seg = 16, open = false) => new THREE.CylinderGeometry(rf, rb, len, seg, 1, open).rotateX(Math.PI / 2);
/** Cylinder along X. */
export const cylX = (r, len, seg = 12) => new THREE.CylinderGeometry(r, r, len, seg).rotateZ(Math.PI / 2);
export const cylY = (r, len, seg = 12) => new THREE.CylinderGeometry(r, r, len, seg);
/** Lathe along +Z: pts = [[radius, z], ...]. */
export const latheZ = (pts, seg = 20) => new THREE.LatheGeometry(pts.map(([r, z]) => new THREE.Vector2(Math.max(1e-4, r), z)), seg).rotateX(Math.PI / 2);
export const torusZ = (R, r, seg = 16, tub = 6, arc = Math.PI * 2) => new THREE.TorusGeometry(R, r, tub, seg, arc);
export const sphere = (r, w = 10, h = 8) => new THREE.SphereGeometry(r, w, h);

function shapeFrom(pts, holes = []) {
  const sh = new THREE.Shape();
  pts.forEach(([x, y], i) => (i ? sh.lineTo(x, y) : sh.moveTo(x, y)));
  sh.closePath();
  for (const h of holes) {
    const p = new THREE.Path();
    h.forEach(([x, y], i) => (i ? p.lineTo(x, y) : p.moveTo(x, y)));
    p.closePath();
    sh.holes.push(p);
  }
  return sh;
}
/** Rounded polygon helper: returns points of `pts` with corners filleted by r (array or number). */
export function fillet(pts, r = 0.004, steps = 3) {
  const out = [];
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i], a = pts[(i + n - 1) % n], b = pts[(i + 1) % n];
    const rr = Array.isArray(r) ? r[i] : r;
    if (!rr) { out.push(p); continue; }
    const da = [a[0] - p[0], a[1] - p[1]], db = [b[0] - p[0], b[1] - p[1]];
    const la = Math.hypot(...da), lb = Math.hypot(...db);
    const k = Math.min(rr, la * 0.45, lb * 0.45);
    const pa = [p[0] + (da[0] / la) * k, p[1] + (da[1] / la) * k], pb = [p[0] + (db[0] / lb) * k, p[1] + (db[1] / lb) * k];
    for (let s = 0; s <= steps; s++) {
      const t = s / steps, u = 1 - t;
      out.push([u * u * pa[0] + 2 * u * t * p[0] + t * t * pb[0], u * u * pa[1] + 2 * u * t * p[1] + t * t * pb[1]]);
    }
  }
  return out;
}
/**
 * Side-profile extrusion: pts are [z, y] in gun space (side view), extruded
 * symmetrically along X with total thickness `w` and a bevel `bev`.
 */
export function profile(pts, w, bev = 0.003, holes = [], curveSeg = 4) {
  bev = Math.min(bev, w * 0.45);
  const g = new THREE.ExtrudeGeometry(shapeFrom(pts, holes), {
    depth: Math.max(1e-4, w - bev * 2), bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 2, curveSegments: curveSeg,
  });
  g.translate(0, 0, -(w - bev * 2) / 2);
  g.rotateY(-Math.PI / 2); // shape x -> +z, extrude -> x
  scaleUV(g, 12);
  return g;
}
/** Top-view extrusion: pts are [x, z], extruded along Y with height h (centred). */
export function plan(pts, h, bev = 0.002, holes = []) {
  bev = Math.min(bev, h * 0.45);
  const g = new THREE.ExtrudeGeometry(shapeFrom(pts, holes), { depth: Math.max(1e-4, h - bev * 2), bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 2 });
  g.translate(0, 0, -(h - bev * 2) / 2);
  g.rotateX(Math.PI / 2); // shape (x, y) -> gun (x, z); extrusion -> Y
  scaleUV(g, 12);
  return g;
}
/** Front-section extrusion along Z: pts are [x, y] cross-section, length len (from z0). */
export function section(pts, len, bev = 0.002, holes = [], z0 = 0) {
  bev = Math.min(bev, len * 0.45);
  const g = new THREE.ExtrudeGeometry(shapeFrom(pts, holes), { depth: Math.max(1e-4, len - bev * 2), bevelEnabled: bev > 0, bevelThickness: bev, bevelSize: bev, bevelOffset: -bev, bevelSegments: 2 });
  g.translate(0, 0, z0 + bev);
  scaleUV(g, 12);
  return g;
}
function scaleUV(g, k) { const uv = g.attributes.uv; if (!uv) return; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * k, uv.getY(i) * k); }

/** Capsule between two points. */
export function limb(a, b, r, seg = 8) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const len = Math.max(1e-4, A.distanceTo(B));
  const g = new THREE.CapsuleGeometry(r, len, 3, seg);
  const dir = B.clone().sub(A).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(UP, dir);
  const mid = A.add(B).multiplyScalar(0.5);
  g.applyMatrix4(new THREE.Matrix4().compose(mid, q, new THREE.Vector3(1, 1, 1)));
  return g;
}
/** Cylinder between two points. */
export function rod(a, b, r, seg = 8) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b);
  const len = Math.max(1e-4, A.distanceTo(B));
  const g = new THREE.CylinderGeometry(r, r, len, seg);
  const q = new THREE.Quaternion().setFromUnitVectors(UP, B.clone().sub(A).normalize());
  g.applyMatrix4(new THREE.Matrix4().compose(A.add(B).multiplyScalar(0.5), q, new THREE.Vector3(1, 1, 1)));
  return g;
}
/** Smooth tube through points (cables, hoses). */
export function hose(points, r, seg = 24, radial = 6) {
  const c = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)));
  return new THREE.TubeGeometry(c, seg, r, radial, false);
}
/** Helix coil along +Z. */
export function coil(R, r, len, turns, z0 = 0) {
  class Helix extends THREE.Curve { getPoint(t, o = new THREE.Vector3()) { const a = t * turns * Math.PI * 2; return o.set(Math.cos(a) * R, Math.sin(a) * R, z0 + t * len); } }
  return new THREE.TubeGeometry(new Helix(), Math.ceil(turns * 14), r, 5, false);
}
/** Picatinny rail along +Z (top surface at y = 0). */
export function rail(len, w = 0.022) {
  const parts = [xf(box(w, 0.006, len, 0.0015), [0, -0.003, 0])];
  const n = Math.max(2, Math.floor(len / 0.01));
  for (let i = 0; i < n; i++) parts.push(xf(sbox(w * 0.98, 0.004, 0.0052), [0, 0.0015, -len / 2 + (i + 0.5) * (len / n)]));
  parts.push(xf(sbox(w * 1.18, 0.003, len * 0.98), [0, -0.0045, 0]));
  return merge(parts);
}
/** Row of rivets/screw heads (cylinders along X facing ±X). */
export function rivets(points, r = 0.0018, side = -1) {
  return merge(points.map((p) => xf(new THREE.CylinderGeometry(r, r * 1.1, 0.0016, 6).rotateZ(Math.PI / 2), [p[0] + side * 0.0004, p[1], p[2]])));
}
/** Hex bolt head along X. */
export const hexX = (r, h) => new THREE.CylinderGeometry(r, r, h, 6).rotateZ(Math.PI / 2);

/** Merge geometries (normalises attributes to position/normal/uv, non-indexed). */
export function merge(list) {
  const norm = list.filter(Boolean).map((g) => {
    let n = g.index ? g.toNonIndexed() : g;
    for (const k of Object.keys(n.attributes)) if (k !== 'position' && k !== 'normal' && k !== 'uv') n.deleteAttribute(k);
    if (!n.attributes.uv) n.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
    if (!n.attributes.normal) n.computeVertexNormals();
    n.morphAttributes = {};
    return n;
  });
  if (!norm.length) return null;
  const out = norm.length === 1 ? norm[0] : mergeGeometries(norm, false);
  return out;
}

// ------------------------------------------------------------------ builder
/**
 * GunBuilder collects geometry per (node, material). Nodes are pivot groups
 * (moving parts). build() returns a Group whose nodes are findable by name.
 */
export class GunBuilder {
  constructor(id) {
    this.id = id;
    this.nodes = new Map();
    this.markers = [];
    this.root = new THREE.Group();
    this.root.name = `gun_${id}`;
    this.node('body', null);
  }
  /** Create (or get) a pivot node. p = pivot position in parent space, r = deg rotation. */
  node(name, parent = 'body', p = [0, 0, 0], r = [0, 0, 0]) {
    if (this.nodes.has(name)) return this.nodes.get(name);
    const g = new THREE.Group();
    g.name = name;
    g.position.set(...p);
    g.rotation.set(r[0] * D2R, r[1] * D2R, r[2] * D2R);
    g.userData.rest = { p: g.position.toArray(), r: [g.rotation.x, g.rotation.y, g.rotation.z] };
    (parent ? this.nodes.get(parent).group : this.root).add(g);
    const n = { group: g, lists: new Map() };
    this.nodes.set(name, n);
    return n;
  }
  /** Add geometry (already in node-local coordinates, optionally transformed). */
  add(node, mat, geo, p, r, s) {
    if (!geo) return this;
    if (p || r || s) xf(geo, p, r, s);
    const n = this.nodes.get(node) || this.node(node);
    if (!n.lists.has(mat)) n.lists.set(mat, []);
    n.lists.get(mat).push(geo);
    return this;
  }
  /** Add geometry authored in gun space to a node (converted into the node's local frame). */
  addG(node, mat, geo, p, r, s) {
    if (!geo) return this;
    if (p || r || s) xf(geo, p, r, s);
    const n = this.nodes.get(node) || this.node(node);
    this.root.updateMatrixWorld(true);
    geo.applyMatrix4(_m4.copy(n.group.matrixWorld).invert());
    return this.add(node, mat, geo);
  }
  /** Marker given in gun space. */
  markerG(name, p, node = 'body', r = [0, 0, 0]) {
    const n = this.nodes.get(node);
    this.root.updateMatrixWorld(true);
    const v = new THREE.Vector3(...p);
    n.group.worldToLocal(v);
    const o = this.marker(name, [v.x, v.y, v.z], node, r);
    return o;
  }
  /** Empty Object3D marker (muzzle, sight, eject, hand anchors...). */
  marker(name, p, node = 'body', r = [0, 0, 0]) {
    const o = new THREE.Object3D();
    o.name = name;
    o.position.set(...p);
    o.rotation.set(r[0] * D2R, r[1] * D2R, r[2] * D2R);
    this.nodes.get(node).group.add(o);
    return o;
  }
  build(decal) {
    for (const [, n] of this.nodes) {
      for (const [mat, list] of n.lists) {
        const geo = merge(list);
        if (!geo) continue;
        geo.computeBoundingSphere();
        geo.userData.shared = true;
        const material = mat.startsWith('decal') ? decal : M(mat);
        const mesh = new THREE.Mesh(geo, material);
        mesh.name = `${n.group.name}:${mat}`;
        mesh.userData.matKey = mat;
        n.group.add(mesh);
      }
    }
    return this.root;
  }
}

// ------------------------------------------------------------------ animation helpers
export const ease = {
  io: (t) => t * t * (3 - 2 * t),
  out: (t) => 1 - (1 - t) * (1 - t),
  in: (t) => t * t,
  back: (t) => { const c = 1.6; return 1 + (c + 1) * Math.pow(t - 1, 3) + c * Math.pow(t - 1, 2); },
};
/**
 * Keyframe sampler. keys = [[t, v], ...] with v a number or array; writes into
 * `out` (array) for array values. Smoothstep between keys.
 */
export function kf(keys, t, out) {
  const n = keys.length;
  if (t <= keys[0][0]) return copyK(keys[0][1], out);
  if (t >= keys[n - 1][0]) return copyK(keys[n - 1][1], out);
  let i = 1;
  while (i < n - 1 && keys[i][0] < t) i++;
  const [t0, a] = keys[i - 1], [t1, b] = keys[i];
  const u = ease.io((t - t0) / Math.max(1e-6, t1 - t0));
  if (typeof a === 'number') return a + (b - a) * u;
  for (let j = 0; j < a.length; j++) out[j] = a[j] + (b[j] - a[j]) * u;
  return out;
}
function copyK(v, out) { if (typeof v === 'number') return v; for (let j = 0; j < v.length; j++) out[j] = v[j]; return out; }
