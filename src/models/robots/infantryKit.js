// Shared toolkit for the INFANTRY robot group (see infantry.js):
//  * one custom PBR material per robot instance (vertex colour + per-vertex metal/rough + baked emissive
//    + decal atlas + hit-flash + optical-cloak shimmer) so every bone is ONE draw call,
//  * procedural detail textures (panel seams, rivets, grime, rust) with a derived normal map,
//  * a part recorder that bakes primitives into one merged geometry per bone (cached per robot type),
//  * analytic two-bone IK, a biped gait driver, and a physical death simulation (topple + detached pieces + sparks).
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { sharedGlow, surfaceLayer } from '../materials.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

// ---------------------------------------------------------------- math helpers
export const TAU = Math.PI * 2;
export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
export const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
export const fract = (x) => x - Math.floor(x);
/** Cheap smooth 1D noise in [-1,1]. */
export function noise1(x) {
  const i = Math.floor(x), f = x - i;
  const h = (n) => { const s = Math.sin(n * 127.1 + 311.7) * 43758.5453; return (s - Math.floor(s)) * 2 - 1; };
  const u = f * f * (3 - 2 * f);
  return h(i) * (1 - u) + h(i + 1) * u;
}
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s + 0x6d2b79f5) | 0; let t = Math.imul(s ^ (s >>> 15), 1 | s); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

// ---------------------------------------------------------------- textures
const TEX = {};
/** Tileable panel/grime detail set. variant: 'clean' | 'rust' | 'worn'. */
function detailTextures(variant) {
  if (TEX[variant]) return TEX[variant];
  const S = 512;
  const R = rng(variant === 'rust' ? 7 : variant === 'worn' ? 3 : 11);
  // tileable value noise
  const grid = (n) => { const g = new Float32Array(n * n); for (let i = 0; i < g.length; i++) g[i] = R(); return g; };
  const octs = [grid(8), grid(16), grid(32), grid(64)];
  const vnoise = (x, y) => {
    let v = 0, amp = 0.5, tot = 0;
    for (let o = 0; o < octs.length; o++) {
      const n = 8 << o, g = octs[o];
      const fx = x * n, fy = y * n, ix = Math.floor(fx), iy = Math.floor(fy), tx = fx - ix, ty = fy - iy;
      const a = g[(iy % n) * n + (ix % n)], b = g[(iy % n) * n + ((ix + 1) % n)], c = g[((iy + 1) % n) * n + (ix % n)], d = g[((iy + 1) % n) * n + ((ix + 1) % n)];
      const ux = tx * tx * (3 - 2 * tx), uy = ty * ty * (3 - 2 * ty);
      v += amp * ((a * (1 - ux) + b * ux) * (1 - uy) + (c * (1 - ux) + d * ux) * uy); tot += amp; amp *= 0.5;
    }
    return v / tot;
  };
  // panel layout: recursive subdivision (tileable because borders are seams)
  const rects = [];
  const split = (x, y, w, h, d) => {
    if (d > 3 || (d > 1 && R() < 0.3) || w < 0.14 || h < 0.14) { rects.push([x, y, w, h]); return; }
    if ((w > h && R() < 0.8) || R() < 0.3) { const k = 0.3 + R() * 0.4; split(x, y, w * k, h, d + 1); split(x + w * k, y, w * (1 - k), h, d + 1); }
    else { const k = 0.3 + R() * 0.4; split(x, y, w, h * k, d + 1); split(x, y + h * k, w, h * (1 - k), d + 1); }
  };
  split(0, 0, 1, 1, 0);
  const height = new Float32Array(S * S).fill(1);
  const seam = new Float32Array(S * S);
  const setH = (px, py, v) => { px = ((px % S) + S) % S; py = ((py % S) + S) % S; const i = py * S + px; height[i] = Math.min(height[i], v); };
  for (const [x, y, w, h] of rects) {
    const x0 = Math.round(x * S), y0 = Math.round(y * S), x1 = Math.round((x + w) * S), y1 = Math.round((y + h) * S);
    for (let px = x0; px < x1; px++) for (let k = 0; k < 2; k++) { setH(px, y0 + k, 0.15 + k * 0.4); setH(px, y1 - 1 - k, 0.15 + k * 0.4); }
    for (let py = y0; py < y1; py++) for (let k = 0; k < 2; k++) { setH(x0 + k, py, 0.15 + k * 0.4); setH(x1 - 1 - k, py, 0.15 + k * 0.4); }
    // rivets along some panels
    if (R() < 0.55) {
      const sp = 18, inset = 7;
      for (let px = x0 + inset; px < x1 - inset; px += sp) for (const py of [y0 + inset, y1 - inset]) rivet(px, py);
    }
    // occasional vent grille
    if (R() < 0.12 && w > 0.2 && h > 0.2) {
      const gx0 = x0 + 12, gx1 = Math.min(x1 - 12, gx0 + 70), gy0 = y0 + 12;
      for (let k = 0; k < 6; k++) for (let px = gx0; px < gx1; px++) { setH(px, gy0 + k * 6, 0.25); setH(px, gy0 + k * 6 + 1, 0.4); }
    }
  }
  function rivet(cx, cy) {
    for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) {
      const r = Math.sqrt(dx * dx + dy * dy); if (r > 3) continue;
      const px = ((cx + dx) % S + S) % S, py = ((cy + dy) % S + S) % S;
      height[py * S + px] = 1 + 0.6 * Math.cos(r / 3 * Math.PI / 2);
    }
  }
  for (let i = 0; i < S * S; i++) seam[i] = height[i] < 0.6 ? 1 : 0;
  // seam proximity (blurred seams, biased downward = streaks below seams) for wear/rust placement
  const near = new Float32Array(S * S);
  {
    const tmp = new Float32Array(S * S), r = 6;
    for (let y = 0; y < S; y++) { let acc = 0; for (let x = -r; x <= r; x++) acc += seam[y * S + ((x + S) % S)]; for (let x = 0; x < S; x++) { tmp[y * S + x] = acc; acc += seam[y * S + ((x + r + 1) % S)] - seam[y * S + ((x - r + S) % S)]; } }
    for (let x = 0; x < S; x++) { let acc = 0; for (let y = -r; y <= r * 3; y++) acc += tmp[((y + S) % S) * S + x]; for (let y = 0; y < S; y++) { near[y * S + x] = Math.min(1, acc / (r * 6)); acc += tmp[((y + r * 3 + 1) % S) * S + x] - tmp[((y - r + S) % S) * S + x]; } }
  }
  // albedo + roughness
  const cA = document.createElement('canvas'); cA.width = cA.height = S;
  const cR = document.createElement('canvas'); cR.width = cR.height = S;
  const gA = cA.getContext('2d'), gR = cR.getContext('2d');
  const iA = gA.createImageData(S, S), iR = gR.createImageData(S, S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const i = y * S + x, u = x / S, v = y / S;
    const n = vnoise(u, v), n2 = vnoise(u * 2 + 0.37, v * 2 + 0.11);
    let a = 0.86 + (n - 0.5) * 0.18;
    let rough = 0.82 + (n2 - 0.5) * 0.3;
    let cr = 1, cg = 1, cb = 1;
    if (seam[i]) { a *= 0.55; rough = 1; }
    // drips below seams
    if (!seam[i] && y > 2 && seam[(y - 2) * S + x] && n2 > 0.55) a *= 0.8;
    if (variant === 'rust' || variant === 'worn') {
      const rn = vnoise(u * 3 + 0.5, v * 3 + 0.2) * 0.7 + vnoise(u * 9, v * 9) * 0.3;
      const bias = near[i] * (variant === 'rust' ? 0.45 : 0.2) + (variant === 'rust' ? 0.0 : -0.1);
      const amt = variant === 'rust' ? smooth((rn + bias - 0.66) * 7) : smooth((rn + bias - 0.72) * 7) * 0.6;
      // rust: orange-brown, rough, pitted
      const pit = vnoise(u * 8, v * 8);
      cr = lerp(1, 0.95, amt); cg = lerp(1, 0.58, amt); cb = lerp(1, 0.36, amt);
      a *= lerp(1, 0.75 + pit * 0.3, amt);
      rough = lerp(rough, 1, amt);
    }
    // scratches (bright, glossy)
    iA.data[i * 4] = clamp(a * cr * 255, 0, 255); iA.data[i * 4 + 1] = clamp(a * cg * 255, 0, 255); iA.data[i * 4 + 2] = clamp(a * cb * 255, 0, 255); iA.data[i * 4 + 3] = 255;
    const r8 = clamp(rough * 255, 0, 255);
    iR.data[i * 4] = r8; iR.data[i * 4 + 1] = r8; iR.data[i * 4 + 2] = r8; iR.data[i * 4 + 3] = 255;
  }
  gA.putImageData(iA, 0, 0); gR.putImageData(iR, 0, 0);
  // scratch strokes
  gA.globalAlpha = 0.35; gR.globalAlpha = 0.5;
  for (let k = 0; k < 160; k++) {
    const x = R() * S, y = R() * S, l = 4 + R() * 22, an = R() * Math.PI;
    gA.strokeStyle = '#ffffff'; gR.strokeStyle = '#606060'; gA.lineWidth = gR.lineWidth = 0.6 + R();
    for (const g of [gA, gR]) { g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(an) * l, y + Math.sin(an) * l); g.stroke(); }
  }
  gA.globalAlpha = gR.globalAlpha = 1;
  // normal map from height (+ fine noise)
  const cN = document.createElement('canvas'); cN.width = cN.height = S;
  const gN = cN.getContext('2d'); const iN = gN.createImageData(S, S);
  const H = (x, y) => height[(((y % S) + S) % S) * S + (((x % S) + S) % S)];
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const dx = (H(x + 1, y) - H(x - 1, y)) * 2.2, dy = (H(x, y + 1) - H(x, y - 1)) * 2.2;
    let nx = -dx, ny = dy, nz = 1; const l = Math.hypot(nx, ny, nz); nx /= l; ny /= l; nz /= l;
    const i = (y * S + x) * 4;
    iN.data[i] = (nx * 0.5 + 0.5) * 255; iN.data[i + 1] = (ny * 0.5 + 0.5) * 255; iN.data[i + 2] = (nz * 0.5 + 0.5) * 255; iN.data[i + 3] = 255;
  }
  gN.putImageData(iN, 0, 0);
  const mk = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.userData.shared = true; return t; };
  TEX[variant] = { map: mk(cA, true), roughnessMap: mk(cR, false), normalMap: mk(cN, false) };
  return TEX[variant];
}

// Decal atlas (512x512). Regions are given in canvas pixels; DECAL.* are uv rects [u0,v0,u1,v1].
const AS = 512;
const px2uv = (x0, y0, x1, y1) => [x0 / AS, 1 - y1 / AS, x1 / AS, 1 - y0 / AS];
export const DECAL = {
  hazard: px2uv(0, 0, 512, 64),        // full-width, horizontally periodic (use mode 'strip')
  sigil: px2uv(0, 64, 128, 192),
  number: px2uv(128, 64, 384, 128),
  warn: px2uv(384, 64, 448, 128),
  eyeRing: px2uv(448, 64, 512, 128),
  serial: px2uv(128, 128, 384, 192),
  chevron: px2uv(384, 128, 512, 192),
  redStripe: px2uv(0, 192, 512, 256),  // full-width periodic thin red/white stripes
  shield: px2uv(0, 256, 128, 448),     // shield face art slot 0 (slots 1..3 follow at +128px)
};
export const SHIELD_SLOT_DU = 128 / AS;
let ATLAS = null;
function decalAtlas() {
  if (ATLAS) return ATLAS;
  const c = document.createElement('canvas'); c.width = c.height = AS;
  const g = c.getContext('2d');
  g.clearRect(0, 0, AS, AS);
  // hazard stripes
  g.fillStyle = '#e8a81a'; g.fillRect(0, 0, AS, 64);
  g.fillStyle = '#16161a';
  for (let x = -128; x < AS + 128; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x + 32, 0); g.lineTo(x - 32, 64); g.lineTo(x - 64, 64); g.closePath(); g.fill(); }
  // worn edges on hazard
  const R = rng(5);
  g.fillStyle = 'rgba(60,50,40,0.35)';
  for (let k = 0; k < 220; k++) g.fillRect(R() * AS, R() * 64, 1 + R() * 4, 1 + R() * 2);
  // sigil: original "split cog + downward chevron" faction mark
  g.save(); g.translate(64, 128);
  g.fillStyle = '#c42a1c';
  g.beginPath();
  for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU, r = i % 2 ? 50 : 58; g.lineTo(Math.cos(a) * r, Math.sin(a) * r); }
  g.closePath(); g.fill();
  g.globalCompositeOperation = 'destination-out';
  g.beginPath(); g.arc(0, 0, 38, 0, TAU); g.fill();
  g.globalCompositeOperation = 'source-over';
  g.beginPath(); g.moveTo(-26, -18); g.lineTo(0, 22); g.lineTo(26, -18); g.lineTo(14, -18); g.lineTo(0, 4); g.lineTo(-14, -18); g.closePath(); g.fill();
  g.fillRect(-4, -34, 8, 14);
  g.restore();
  // numbers (stencil)
  g.fillStyle = '#e8e4d8'; g.font = 'bold 54px Impact, "Arial Black", sans-serif'; g.textBaseline = 'middle';
  g.fillText('R-07', 140, 98);
  g.fillStyle = '#e8e4d8'; g.font = 'bold 34px monospace'; g.fillText('X3', 300, 98);
  // warning triangle
  g.fillStyle = '#e8b818'; g.beginPath(); g.moveTo(416, 70); g.lineTo(444, 122); g.lineTo(388, 122); g.closePath(); g.fill();
  g.fillStyle = '#111'; g.fillRect(413, 86, 6, 20); g.fillRect(413, 110, 6, 6);
  // eye ring (radial targeting marks)
  g.strokeStyle = '#ddd'; g.lineWidth = 3; g.beginPath(); g.arc(480, 96, 26, 0, TAU); g.stroke();
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; g.beginPath(); g.moveTo(480 + Math.cos(a) * 18, 96 + Math.sin(a) * 18); g.lineTo(480 + Math.cos(a) * 28, 96 + Math.sin(a) * 28); g.stroke(); }
  // serial / barcode
  g.fillStyle = '#e8e4d8';
  for (let x = 134; x < 376; ) { const w = 1 + Math.floor(R() * 5); if (R() < 0.6) g.fillRect(x, 136, w, 30); x += w + 1 + Math.floor(R() * 3); }
  g.font = 'bold 18px monospace'; g.fillText('UNIT 0x7F-ASSAULT', 136, 180);
  // chevrons
  g.fillStyle = '#d83a22';
  for (let i = 0; i < 3; i++) { g.beginPath(); const x = 396 + i * 38; g.moveTo(x, 136); g.lineTo(x + 18, 136); g.lineTo(x + 34, 160); g.lineTo(x + 18, 184); g.lineTo(x, 184); g.lineTo(x + 16, 160); g.closePath(); g.fill(); }
  // red stripe band (periodic in 64px)
  g.fillStyle = '#b82a1e'; g.fillRect(0, 196, AS, 56);
  g.fillStyle = '#e6e0d0'; for (let x = 0; x < AS; x += 64) g.fillRect(x + 4, 214, 24, 20);
  // shield face slots: 0 intact, 1..3 increasingly cracked
  for (let s = 0; s < 4; s++) {
    const x0 = s * 128, y0 = 256;
    g.save(); g.beginPath(); g.rect(x0, y0, 128, 192); g.clip();
    // hazard chevron band at bottom
    g.fillStyle = '#e8a81a'; g.fillRect(x0, y0 + 160, 128, 32);
    g.fillStyle = '#16161a';
    for (let x = x0 - 64; x < x0 + 160; x += 32) { g.beginPath(); g.moveTo(x, y0 + 160); g.lineTo(x + 16, y0 + 160); g.lineTo(x + 48, y0 + 192); g.lineTo(x + 32, y0 + 192); g.closePath(); g.fill(); }
    // stencil text + sigil
    g.fillStyle = 'rgba(230,226,214,0.9)'; g.font = 'bold 20px Impact, "Arial Black", sans-serif'; g.fillText('BULWARK', x0 + 14, y0 + 142);
    g.fillStyle = 'rgba(196,42,28,0.95)'; g.fillRect(x0 + 10, y0 + 10, 108, 6);
    // cracks
    const CR = rng(41);
    const crack = (cx, cy, depth, ang, len, w) => {
      const ex = cx + Math.cos(ang) * len, ey = cy + Math.sin(ang) * len;
      g.strokeStyle = 'rgba(10,8,6,0.95)'; g.lineWidth = w; g.beginPath(); g.moveTo(cx, cy); g.lineTo(ex, ey); g.stroke();
      g.strokeStyle = 'rgba(255,140,60,0.9)'; g.lineWidth = Math.max(0.6, w * 0.35); g.beginPath(); g.moveTo(cx, cy); g.lineTo(ex, ey); g.stroke();
      if (depth > 0) { crack(ex, ey, depth - 1, ang + (CR() - 0.5) * 1.4, len * 0.7, w * 0.75); if (CR() < 0.6) crack(ex, ey, depth - 1, ang + (CR() - 0.5) * 2.2, len * 0.55, w * 0.6); }
    };
    if (s >= 1) { for (let k = 0; k < 4; k++) crack(x0 + 70, y0 + 70, 2, CR() * TAU, 16, 3); }
    if (s >= 2) { for (let k = 0; k < 5; k++) crack(x0 + 40, y0 + 110, 3, CR() * TAU, 18, 3.5); g.fillStyle = 'rgba(0,0,0,0.6)'; g.beginPath(); g.arc(x0 + 70, y0 + 70, 6, 0, TAU); g.fill(); }
    if (s >= 3) { for (let k = 0; k < 7; k++) crack(x0 + 90, y0 + 40, 3, CR() * TAU, 22, 4); g.fillStyle = 'rgba(0,0,0,0.7)'; for (const [a, b] of [[40, 110], [90, 40]]) { g.beginPath(); g.arc(x0 + a, y0 + b, 7, 0, TAU); g.fill(); } }
    g.restore();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping;
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.shared = true;
  ATLAS = t;
  return t;
}

// ---------------------------------------------------------------- material
/**
 * Per-instance robot material. All instances share one shader program; only uniforms differ.
 * userData.u = { uFlash, uGlow (vec3 multipliers for glow channels 0/1/2), uCloak, uTime, uDecalShift }
 */
export function makeRobotMaterial(variant = 'clean', { tile = 0.55, normalScale = 0.9 } = {}) {
  const t = detailTextures(variant);
  const m = new THREE.MeshStandardMaterial({
    vertexColors: true, metalness: 1, roughness: 1,
    map: t.map, roughnessMap: t.roughnessMap, normalMap: t.normalMap,
    normalScale: new THREE.Vector2(normalScale, normalScale),
  });
  const u = {
    uFlash: { value: new THREE.Color(0, 0, 0) },
    uGlow: { value: new THREE.Vector3(1, 1, 1) },
    uCloak: { value: 0 },
    uTime: { value: 0 },
    uDecalShift: { value: new THREE.Vector2(0, 0) },
    uDecalMap: { value: decalAtlas() },
  };
  m.userData.u = u;
  m.userData.tile = tile;
  m.customProgramCacheKey = () => 'infantryRobotV1';
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
attribute vec2 aPbr; attribute vec4 aGlow; attribute vec3 aDecal;
varying vec2 vPbr; varying vec4 vGlow; varying vec3 vDecal;`)
      .replace('#include <uv_vertex>', `#include <uv_vertex>
vPbr = aPbr; vGlow = aGlow; vDecal = aDecal;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
varying vec2 vPbr; varying vec4 vGlow; varying vec3 vDecal;
uniform vec3 uFlash; uniform vec3 uGlow; uniform float uCloak; uniform float uTime; uniform vec2 uDecalShift; uniform sampler2D uDecalMap;`)
      .replace('#include <color_fragment>', `#include <color_fragment>
float decalA = 0.0;
if (vDecal.z > 0.5) { vec4 dc = texture2D(uDecalMap, vDecal.xy + uDecalShift); if (vDecal.z > 1.5 && dc.a < 0.4) discard; decalA = dc.a; diffuseColor.rgb = mix(diffuseColor.rgb, dc.rgb * 0.9, dc.a); }`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>
roughnessFactor = mix(roughnessFactor * vPbr.y, 0.6, decalA * 0.7);`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>
metalnessFactor = mix(vPbr.x, 0.1, decalA);`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
float gm = vGlow.a < 0.5 ? uGlow.x : (vGlow.a < 1.5 ? uGlow.y : uGlow.z);
totalEmissiveRadiance += vGlow.rgb * gm + uFlash;`)
      .replace('#include <opaque_fragment>', `#include <opaque_fragment>
if (uCloak > 0.001) {
  vec3 vd = normalize(vViewPosition);
  float fr = 1.0 - clamp(abs(dot(normal, vd)), 0.0, 1.0);
  float sh = 0.5 + 0.5 * sin(vViewPosition.y * 34.0 + uTime * 7.0 + vViewPosition.x * 11.0);
  vec3 shimmer = vec3(0.5, 0.7, 1.0) * (0.1 + pow(fr, 3.0) * 1.2) * (0.5 + 0.5 * sh);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, shimmer + vGlow.rgb * gm * 0.12, uCloak);
  gl_FragColor.a = mix(gl_FragColor.a, 0.015 + 0.16 * pow(fr, 3.0) * (0.4 + 0.6 * sh), uCloak);
}`);
  };
  // photographic detail + wear (materials.js surface layer): box uvs are metres / tile
  surfaceLayer(m, { kind: 'auto', proj: 'uv', scale: tile / 0.85, ...(SURFACE_BY_VARIANT[variant] || SURFACE_BY_VARIANT.worn) });
  return m;
}
// wear / rust / grime per detail variant; dust + mud are world-space (top faces, feet)
const SURFACE_BY_VARIANT = {
  clean: { wear: 0.35, rust: 0.04, grime: 0.45, dust: 0.35, ground: 0.6, detail: 0.7, normal: 0.5, edgeRadius: 0.016 },
  worn: { wear: 0.6, rust: 0.16, grime: 0.6, dust: 0.45, ground: 0.8, detail: 0.85, normal: 0.6, edgeRadius: 0.016 },
  rust: { wear: 0.85, rust: 0.4, grime: 0.75, dust: 0.5, ground: 0.9, detail: 0.9, normal: 0.7, edgeRadius: 0.016 },
};

// ---------------------------------------------------------------- geometry primitives
const V2 = (x, y) => new THREE.Vector2(x, y);
export const G = {
  box: (w, h, d, r = 0.015, seg = 1) => new RoundedBoxGeometry(w, h, d, Math.min(seg, 1), Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4)),
  cyl: (rt, rb, h, seg = 14, open = false, ts = 0, tl = TAU) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open, ts, tl),
  sphere: (r, ws = 16, hs = 12, ps = 0, pl = TAU, tS = 0, tL = Math.PI) => new THREE.SphereGeometry(r, ws, hs, ps, pl, tS, tL),
  capsule: (r, len, seg = 12) => new THREE.CapsuleGeometry(r, len, 4, seg),
  /** pts: [[radius, y], ...] bottom→top. */
  lathe: (pts, seg = 18, ps = 0, pl = TAU) => new THREE.LatheGeometry(pts.map(([r, y]) => V2(Math.max(0, r), y)), seg, ps, pl),
  torus: (R, r, rs = 8, ts = 20, arc = TAU) => new THREE.TorusGeometry(R, r, rs, ts, arc),
  /** Extruded 2D outline in the XY plane, depth along Z (centred). */
  extrude: (pts, depth, bevel = 0.01, curveSeg = 6) => {
    const s = new THREE.Shape(pts.map(([x, y]) => V2(x, y)));
    const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(1e-3, depth - bevel * 2), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: curveSeg });
    g.translate(0, 0, -(depth - bevel * 2) / 2);
    return g;
  },
  /** Tube through points [[x,y,z],...]. */
  tube: (pts, r, seg = 20, rs = 6) => new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p))), seg, r, rs, false),
  plane: (w, h) => new THREE.PlaneGeometry(w, h),
};

// ---------------------------------------------------------------- finishes
// Part options: c colour, m metalness, r roughness, glow [hex, intensity], ch glow channel (0 static, 1/2 animated),
// decal {rect, mode:'stretch'|'strip', rep}, p/rot/s transform.
export const F = {
  paint: (c, r = 0.55) => ({ c, m: 0.22, r }),
  metal: (c = 0x9aa0a8, r = 0.32) => ({ c, m: 0.92, r }),
  dark: (c = 0x23262b) => ({ c, m: 0.6, r: 0.55 }),
  rubber: (c = 0x141516) => ({ c, m: 0.05, r: 0.92 }),
  chrome: (c = 0xc8ccd2) => ({ c, m: 1, r: 0.16 }),
  glow: (hex, intensity = 4, ch = 0) => ({ c: 0x101010, m: 0, r: 0.4, glow: [hex, intensity], ch }),
  lens: (hex, intensity = 5, ch = 0) => ({ c: 0x050505, m: 0.2, r: 0.08, glow: [hex, intensity * 1.4], ch }),
};

const _m4 = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _sv = new THREE.Vector3(), _pv = new THREE.Vector3();
const _c = new THREE.Color();

/** Convert any geometry into our flat attribute layout (non-indexed). */
function prepPart(geo, o, tile) {
  let g = geo.index ? geo.toNonIndexed() : geo;
  if (o.p || o.rot || o.s) {
    _e.set(...(o.rot || [0, 0, 0]), o.order || 'XYZ');
    _q.setFromEuler(_e);
    const s = o.s == null ? 1 : o.s;
    if (Array.isArray(s)) _sv.set(...s); else _sv.set(s, s, s);
    _pv.set(...(o.p || [0, 0, 0]));
    _m4.compose(_pv, _q, _sv);
    g.applyMatrix4(_m4);
  }
  const pos = g.attributes.position, nor = g.attributes.normal, uvSrc = g.attributes.uv;
  const n = pos.count;
  const uv = new Float32Array(n * 2), col = new Float32Array(n * 3), pbr = new Float32Array(n * 2), glow = new Float32Array(n * 4), dec = new Float32Array(n * 3);
  _c.set(o.c ?? 0x888888);
  let gr = 0, gg = 0, gb = 0;
  if (o.glow) { const gc = new THREE.Color(o.glow[0]); gr = gc.r * o.glow[1]; gg = gc.g * o.glow[1]; gb = gc.b * o.glow[1]; }
  const ch = o.ch || 0;
  const d = o.decal;
  // box-projected detail uvs, chosen per triangle so faces don't smear
  const ax = new THREE.Vector3(), bx = new THREE.Vector3(), cx = new THREE.Vector3(), fn = new THREE.Vector3();
  const tl = o.tile || tile;
  const off = o.uvOff || 0;
  for (let t = 0; t < n; t += 3) {
    ax.fromBufferAttribute(pos, t); bx.fromBufferAttribute(pos, t + 1); cx.fromBufferAttribute(pos, t + 2);
    fn.subVectors(cx, bx).cross(_sv.subVectors(ax, bx));
    const X = Math.abs(fn.x), Y = Math.abs(fn.y), Z = Math.abs(fn.z);
    for (let k = 0; k < 3; k++) {
      const i = t + k;
      const px = pos.getX(i), py = pos.getY(i), pz = pos.getZ(i);
      let u, v;
      if (X >= Y && X >= Z) { u = pz; v = py; } else if (Y >= Z) { u = px; v = pz; } else { u = px; v = py; }
      uv[i * 2] = u / tl + off; uv[i * 2 + 1] = v / tl + off * 0.7;
    }
  }
  for (let i = 0; i < n; i++) {
    col[i * 3] = _c.r; col[i * 3 + 1] = _c.g; col[i * 3 + 2] = _c.b;
    pbr[i * 2] = o.m ?? 0.5; pbr[i * 2 + 1] = o.r ?? 0.5;
    glow[i * 4] = gr; glow[i * 4 + 1] = gg; glow[i * 4 + 2] = gb; glow[i * 4 + 3] = ch;
    if (d && uvSrc) {
      let su = uvSrc.getX(i), sv = uvSrc.getY(i);
      if (d.flipU) su = 1 - su;
      const [u0, v0, u1, v1] = d.rect;
      const rep = d.rep || 1;
      dec[i * 3] = d.mode === 'strip' ? su * rep : u0 + su * (u1 - u0);
      dec[i * 3 + 1] = v0 + sv * (v1 - v0);
      dec[i * 3 + 2] = d.overlay ? 2 : 1;
    }
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', pos.clone());
  out.setAttribute('normal', nor.clone());
  out.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.setAttribute('aPbr', new THREE.BufferAttribute(pbr, 2));
  out.setAttribute('aGlow', new THREE.BufferAttribute(glow, 4));
  out.setAttribute('aDecal', new THREE.BufferAttribute(dec, 3));
  g.dispose(); if (g !== geo) geo.dispose();
  return out;
}

function concat(list) {
  const names = ['position', 'normal', 'uv', 'color', 'aPbr', 'aGlow', 'aDecal'];
  let total = 0; for (const g of list) total += g.attributes.position.count;
  const out = new THREE.BufferGeometry();
  for (const nm of names) {
    const size = list[0].attributes[nm].itemSize;
    const arr = new Float32Array(total * size);
    let o = 0;
    for (const g of list) { arr.set(g.attributes[nm].array, o); o += g.attributes[nm].array.length; }
    out.setAttribute(nm, new THREE.BufferAttribute(arr, size));
  }
  for (const g of list) g.dispose();
  out.computeBoundingSphere(); out.computeBoundingBox();
  out.userData.shared = true;
  return out;
}

const GEO_CACHE = new Map();
/**
 * Build (once per robot type) merged geometries per bone name.
 * fn(add) where add(boneName, geometry, opts) records a part. Returns {boneName: BufferGeometry}.
 */
export function bakeParts(key, fn, tile = 0.55) {
  if (GEO_CACHE.has(key)) return GEO_CACHE.get(key);
  const lists = {};
  const add = (bone, geo, o = {}) => { (lists[bone] ||= []).push(prepPart(geo, o, tile)); };
  fn(add);
  const out = {};
  for (const b in lists) out[b] = concat(lists[b]);
  GEO_CACHE.set(key, out);
  return out;
}
/** Mirror helper: returns opts with x of p negated and rot y/z negated (for left/right pairs). */
export function mx(o) {
  const r = { ...o };
  if (o.p) r.p = [-o.p[0], o.p[1], o.p[2]];
  if (o.rot) r.rot = [o.rot[0], -o.rot[1], -o.rot[2]];
  return r;
}

// Fallback reflection environment: metal reads black without one. Used only when the scene has no
// environment of its own (checked lazily on first render, so a world-provided env always wins).
let FALLBACK_ENV = null;
function ensureEnv(renderer, scene, camera, geometry, material) {
  if (material.userData.envChecked) return;
  material.userData.envChecked = true;
  if (scene.environment) {
    // world env: reflect it a bit stronger than the scene default so back-lit robots keep their form
    material.envMap = scene.environment;
    material.envMapIntensity = (scene.environmentIntensity ?? 1) * 1.7;
    material.needsUpdate = true;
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
  material.envMap = FALLBACK_ENV;
  material.envMapIntensity = 0.55;
  material.needsUpdate = true;
}

/** Attach cached geometry per bone as meshes with the instance material. */
export function attachMeshes(bones, geos, mat, list) {
  let first = true;
  for (const b in geos) {
    const node = bones[b];
    if (!node) { console.warn('[infantry] no bone', b); continue; }
    const mesh = new THREE.Mesh(geos[b], mat);
    mesh.castShadow = true; mesh.receiveShadow = true;
    if (first) { mesh.onBeforeRender = ensureEnv; first = false; }
    node.add(mesh);
    list?.push(mesh);
  }
}

// ---------------------------------------------------------------- IK
const _d = new THREE.Vector3(), _dir = new THREE.Vector3(), _pp = new THREE.Vector3(), _ev = new THREE.Vector3(), _fv = new THREE.Vector3();
const _xa = new THREE.Vector3(), _ya = new THREE.Vector3(), _za = new THREE.Vector3(), _mb = new THREE.Matrix4();
/**
 * Two-bone IK. upper/lower bones point along local -Y. All vectors in upper.parent space.
 * bend +1: lower segment folds toward the model front (+Z) — elbows, reverse-knees, spider legs;
 * bend -1: folds toward the back — human knees. pole = direction the middle joint should point to.
 */
export function ik2(upper, lower, rootPos, target, pole, L1, L2, bend = 1) {
  _d.subVectors(target, rootPos);
  let D = _d.length();
  D = clamp(D, Math.abs(L1 - L2) + 1e-3, (L1 + L2) * 0.9995);
  _dir.copy(_d).normalize();
  if (_d.lengthSq() < 1e-8) _dir.set(0, -1, 0);
  _pp.copy(pole).addScaledVector(_dir, -pole.dot(_dir));
  if (_pp.lengthSq() < 1e-8) _pp.set(0, 0, 1).addScaledVector(_dir, -_dir.z);
  _pp.normalize();
  const cosA = clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1);
  const a = Math.acos(cosA);
  _ev.copy(_dir).multiplyScalar(Math.cos(a)).addScaledVector(_pp, Math.sin(a)); // upper dir
  // lower dir = (root + dir*D) - (root + e*L1)
  _fv.copy(_dir).multiplyScalar(D).addScaledVector(_ev, -L1).normalize();
  const fperp = _pp.copy(_fv).addScaledVector(_ev, -_fv.dot(_ev));
  if (fperp.lengthSq() < 1e-10) fperp.set(0, 0, 1);
  fperp.normalize();
  _ya.copy(_ev).negate();
  _za.copy(fperp).multiplyScalar(bend);
  _xa.crossVectors(_ya, _za);
  _mb.makeBasis(_xa, _ya, _za);
  upper.quaternion.setFromRotationMatrix(_mb);
  const beta = Math.acos(clamp(_ev.dot(_fv), -1, 1));
  lower.rotation.set(-bend * beta, 0, 0);
}

// ---------------------------------------------------------------- sparks
let SPARK_GEO = null;
/** Small flickering spark burst (shared glow material). Call .tick(dt, on) per frame. */
export function makeSparks(parent, pos, color = 0xffb050, n = 5) {
  SPARK_GEO ||= (() => { const g = new THREE.BoxGeometry(0.012, 0.012, 0.16); g.translate(0, 0, 0.08); g.userData.shared = true; return g; })();
  const mat = sharedGlow('infantrySpark' + color, color, 6);
  const grp = new THREE.Group(); grp.position.copy(pos); parent.add(grp);
  const bits = [];
  for (let i = 0; i < n; i++) { const m = new THREE.Mesh(SPARK_GEO, mat); m.visible = false; grp.add(m); bits.push(m); }
  return {
    grp,
    tick(dt, on) {
      for (const b of bits) {
        b.visible = on && Math.random() < 0.45;
        if (b.visible) { b.rotation.set(Math.random() * TAU, Math.random() * TAU, 0); b.scale.setScalar(0.4 + Math.random() * 1.4); }
      }
    },
  };
}

// ---------------------------------------------------------------- base rig
const _tmpV = new THREE.Vector3(), _tmpV2 = new THREE.Vector3(), _invM = new THREE.Matrix4(), _tmpQ = new THREE.Quaternion();
const UP = new THREE.Vector3(0, 1, 0);

/**
 * Base class: owns root/body, materials, hit flash, cloak, flinch spring and the death simulation.
 * Subclasses implement pose(dt, a) (alive) and may override deathPose(dt, t).
 */
export class RigBase {
  constructor(def, mats) {
    this.def = def;
    this.root = new THREE.Group();
    this.root.name = def.id;
    this.body = new THREE.Group();
    this.root.add(this.body);
    this.mats = mats;            // per-instance materials (first is the main one)
    this.radius = def.radius; this.height = def.height;
    this.hitboxes = []; this.muzzles = []; this.eyes = null;
    this.deathDone = false;
    this.dying = false; this.deathT = 0; this.deathDur = 3.4;
    this.pieces = []; this.sparks = [];
    this.flash = 0;
    this.flinchP = 0; this.flinchPV = 0; this.flinchR = 0; this.flinchRV = 0;
    this.attackPulse = 0; this.attackAge = 99;
    this.time = 0;
    this.glow = new THREE.Vector3(1, 1, 1);
    this.cloakOn = false;
    this.detachable = [];        // [{node, radius}] candidates to fly off on death
    this.fallAxis = new THREE.Vector3(1, 0, 0); this.fallDir = new THREE.Vector3(0, 0, -1);
    this.fallA = 0; this.fallV = 0; this.fallMax = Math.PI / 2 - 0.08; this.fallLen = def.height * 0.55; this.lieLift = def.radius * 0.45;
  }
  hb(node, offset, radius, part) { this.hitboxes.push({ node, offset: new THREE.Vector3(...offset), radius, part }); }

  update(dt, a) {
    dt = Math.min(dt, 0.1);
    this.time += dt;
    for (const m of this.mats) m.userData.u.uTime.value = this.time;
    if (this.dying) { this._deathUpdate(dt); this._applyMats(dt, 0); return; }
    // springs
    this.flinchPV += (-this.flinchP * 160 - this.flinchPV * 14) * dt; this.flinchP += this.flinchPV * dt;
    this.flinchRV += (-this.flinchR * 160 - this.flinchRV * 14) * dt; this.flinchR += this.flinchRV * dt;
    this.attackAge += dt;
    this.flash = Math.max(this.flash - dt * 5, a.hitFlash || 0);
    this.pose(dt, a);
    this._applyMats(dt, a.cloak || 0);
  }
  _applyMats(dt, cloak) {
    const f = this.flash;
    const want = cloak > 0.02;
    for (const m of this.mats) {
      const u = m.userData.u;
      u.uFlash.value.setRGB(f * 0.75, f * 0.26, f * 0.18);
      u.uGlow.value.copy(this.glow);
      u.uCloak.value = cloak;
      if (want !== this.cloakOn) { m.transparent = want; m.depthWrite = !want; m.needsUpdate = true; }
    }
    if (want !== this.cloakOn) {
      this.cloakOn = want;
      this.root.traverse((o) => { if (o.isMesh) o.castShadow = !want; });
    }
    this.onCloak?.(cloak);
  }
  attack() { this.attackPulse = 1; this.attackAge = 0; this.onAttack?.(); }
  flinch(dir) {
    const dz = dir ? dir.z : -1, dx = dir ? dir.x : 0;
    this.flinchPV += dz * 5 - 2.5; this.flinchRV += (dx + (Math.random() - 0.5)) * 4;
  }

  /** Detach node to root space (keeps world transform) and return a physics piece. */
  detach(node, vel, radius = 0.15) {
    if (!node.parent) return null;
    this.root.updateMatrixWorld(true);
    _invM.copy(this.root.matrixWorld).invert();
    const m = new THREE.Matrix4().multiplyMatrices(_invM, node.matrixWorld);
    const parent = node.parent, jointPos = node.position.clone();
    parent.remove(node);
    m.decompose(node.position, node.quaternion, node.scale);
    this.root.add(node);
    const p = { node, vel: vel.clone(), ang: new THREE.Vector3((Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12, (Math.random() - 0.5) * 12), radius, rest: false };
    this.pieces.push(p);
    this.sparks.push(makeSparks(parent, jointPos, 0xffb050, 5));
    return p;
  }

  die(dirWorld) {
    if (this.dying) return this.deathDur;
    this.dying = true; this.deathT = 0;
    const ry = this.root.rotation.y;
    const d = dirWorld || _tmpV.set(0, 0, 1);
    // world → local (root only has yaw)
    const lx = d.x * Math.cos(-ry) + d.z * Math.sin(-ry), lz = -d.x * Math.sin(-ry) + d.z * Math.cos(-ry);
    this.fallDir.set(lx, 0, lz);
    if (this.fallDir.lengthSq() < 0.01) this.fallDir.set(0, 0, -1);
    this.fallDir.normalize();
    // small random sideways component so corpses don't all fall identically
    this.fallDir.x += (Math.random() - 0.5) * 0.6; this.fallDir.normalize();
    this.fallAxis.crossVectors(UP, this.fallDir).normalize();
    this.fallA = 0.02; this.fallV = 0.5 + Math.random() * 0.6;
    this.onDie?.();
    // fling 1-3 detachable pieces
    const cand = this.detachable.slice().sort(() => Math.random() - 0.5);
    const n = this.detachAll ? cand.length : Math.min(cand.length, 1 + Math.floor(Math.random() * 2.2));
    for (let i = 0; i < n; i++) {
      const c = cand[i];
      const v = _tmpV2.copy(this.fallDir).multiplyScalar(1 + Math.random() * 2.5 * (c.force || 1));
      v.y = 2 + Math.random() * 2.5 * (c.force || 1);
      v.x += (Math.random() - 0.5) * 2.5 * (c.force || 1); v.z += (Math.random() - 0.5) * 2.5 * (c.force || 1);
      this.detach(c.node, v, c.radius);
    }
    return this.deathDur;
  }

  _deathUpdate(dt) {
    this.deathT += dt;
    const t = this.deathT;
    // topple: inverted pendulum about the feet
    if (!this.noTopple) {
      const k = 9.8 / Math.max(0.3, this.fallLen);
      this.fallV += k * Math.sin(this.fallA + 0.15) * dt * (t < this.buckleT ? 0.35 : 1);
      this.fallA += this.fallV * dt;
      if (this.fallA > this.fallMax) { this.fallA = this.fallMax; this.fallV = Math.abs(this.fallV) > 0.8 ? -this.fallV * 0.22 : 0; }
      this.body.quaternion.setFromAxisAngle(this.fallAxis, this.fallA);
      const s = Math.sin(this.fallA);
      this.body.position.copy(this.fallDir).multiplyScalar(s * this.def.radius * 0.3);
      this.bodyY = s * this.lieLift;
    } else this.bodyY ??= 0;
    this.deathPose?.(dt, t);
    // pieces
    for (const p of this.pieces) {
      if (p.rest) continue;
      p.vel.y -= 9.8 * dt;
      p.node.position.addScaledVector(p.vel, dt);
      _tmpQ.setFromAxisAngle(_tmpV.copy(p.ang).normalize(), p.ang.length() * dt);
      if (p.ang.lengthSq() > 1e-6) p.node.quaternion.premultiply(_tmpQ);
      if (p.node.position.y < p.radius) {
        p.node.position.y = p.radius;
        if (Math.abs(p.vel.y) > 0.6) { p.vel.y = -p.vel.y * 0.32; p.vel.x *= 0.6; p.vel.z *= 0.6; p.ang.multiplyScalar(0.55); }
        else { p.vel.set(0, 0, 0); p.ang.multiplyScalar(0.2); if (p.ang.lengthSq() < 0.05) p.rest = true; }
      }
    }
    // sparks + dying optics (flicker, then out)
    const sparkOn = t < 1.6;
    for (const s of this.sparks) s.tick(dt, sparkOn && Math.random() < 0.8);
    const fl = t < 1.4 ? (Math.random() < 0.35 ? 0.15 : 1) * (1 - t / 1.6) : Math.max(0, 0.1 - (t - 1.4) * 0.2);
    this.glow.set(fl, fl, fl);
    // sink into the ground at the end
    const sinkStart = this.deathDur - 0.9;
    let dy = 0;
    if (t > sinkStart) {
      const k = (t - sinkStart) / 0.9;
      dy = k * k * 0.9 * Math.max(0.5, this.def.radius);
      for (const p of this.pieces) if (p.rest) p.node.position.y = p.radius - dy * 0.6;
    }
    this.body.position.y = this.bodyY - dy;
    if (t >= this.deathDur) this.deathDone = true;
  }

  dispose() {
    for (const m of this.mats) m.dispose();
    if (this.root.parent) this.root.parent.remove(this.root);
  }
}

// ---------------------------------------------------------------- biped
const _ft = new THREE.Vector3(), _pole = new THREE.Vector3(), _hj = new THREE.Vector3(), _hipInv = new THREE.Matrix4();
/**
 * Generic biped with IK legs. Subclass must create bones (see makeBipedBones) and implement poseUpper(dt, a, g).
 * gait: { stride, duty, lift, bob, sway, roll, yaw, hipH, hipW, footW, ankleH, L1, L2, knee: -1 human / +1 reverse, crouch }
 */
export class Biped extends RigBase {
  constructor(def, mats, gait) {
    super(def, mats);
    this.g = gait;
    this.phase = Math.random();
    this.moveW = 0; this.strideS = gait.stride;
    this.feet = [{ side: 1, pos: new THREE.Vector3(), pitch: 0, off: 0 }, { side: -1, pos: new THREE.Vector3(), pitch: 0, off: 0.5 }];
    this.stunW = 0; this.aimW = 0; this.lookYaw = 0; this.scanT = Math.random() * 10;
    this.buckleT = 0.35;
    this.cycleSpeed = 0;
  }
  /** Compute foot targets + hips transform. Writes g.* outputs used by poseUpper. */
  gaitStep(dt, a) {
    const g = this.g, def = this.def;
    const spd = clamp(a.speed || 0, 0, def.speed * 2.2);
    const moving = a.state !== 'stunned' && spd > 0.12;
    this.moveW = damp(this.moveW, moving ? smooth(spd / Math.max(0.6, def.speed * 0.35)) : 0, 8, dt);
    const sp01 = clamp(spd / def.speed, 0, 1.8);
    this.strideS = damp(this.strideS, g.stride * (0.55 + 0.45 * sp01), 6, dt);
    const cycleDist = this.strideS / g.duty;
    if (moving) this.phase = fract(this.phase + dt * spd / cycleDist);
    this.cycleSpeed = moving ? spd / cycleDist : 0;
    const w = this.moveW;
    let zL = 0, zR = 0;
    for (const f of this.feet) {
      const p = fract(this.phase + f.off);
      let z, y, pitch;
      if (p < g.duty) { const u = p / g.duty; z = this.strideS / 2 - this.strideS * u; y = 0; pitch = u < 0.15 ? (0.15 - u) * 1.2 : u > 0.8 ? -(u - 0.8) * 2.0 : 0; }
      else {
        const u = (p - g.duty) / (1 - g.duty);
        const su = u * u * u * (u * (u * 6 - 15) + 10);
        z = -this.strideS / 2 + this.strideS * su;
        y = g.lift * Math.pow(Math.sin(Math.PI * u), 0.9) * (0.6 + 0.4 * sp01);
        pitch = u < 0.4 ? -0.5 * (1 - u / 0.4) : u > 0.75 ? 0.25 * ((u - 0.75) / 0.25) : 0;
      }
      f.pos.set(f.side * g.footW, y * w, z * w + (g.footZ || 0));
      f.pitch = pitch * w;
      if (f.side > 0) zL = z; else zR = z;
    }
    const S = Math.max(0.05, this.strideS);
    g.legDiff = ((zL - zR) / S) * w;    // +1 left foot forward
    const ph = TAU * (this.phase - g.duty / 2);
    g.bobY = g.bob * Math.cos(2 * ph) * w * (0.5 + 0.5 * sp01);
    g.swayX = g.sway * Math.cos(ph) * w;
    g.rollZ = g.roll * Math.cos(ph) * w;
    g.sp01 = sp01; g.w = w;
  }
  /** Solve both legs (feet targets in body space). */
  solveLegs(hips, legs, extraDrop = 0) {
    const g = this.g;
    hips.updateMatrix();
    _hipInv.copy(hips.matrix).invert();
    for (let i = 0; i < 2; i++) {
      const L = legs[i], f = this.feet[i];
      _ft.set(f.pos.x, f.pos.y + g.ankleH, f.pos.z).applyMatrix4(_hipInv);
      _hj.copy(L.thigh.position);
      _pole.set(f.side * (g.kneeOut || 0.15), 0, g.knee < 0 ? 1 : -1).applyQuaternion(_tmpQ.copy(hips.quaternion).invert());
      ik2(L.thigh, L.shin, _hj, _ft, _pole, g.L1, g.L2, g.knee < 0 ? -1 : 1);
      // keep foot level with the ground (cancel parent rotation), plus roll-off pitch
      L.thigh.updateMatrix(); L.shin.updateMatrix();
      _tmpQ.copy(hips.quaternion).multiply(L.thigh.quaternion).multiply(L.shin.quaternion).invert();
      L.foot.quaternion.copy(_tmpQ);
      L.foot.rotateX(f.pitch);
    }
  }
}

/** Basic articulated biped skeleton. Returns named bones. dims: {hipH, hipW, L1, L2, torsoY, neckY, shoulderX, shoulderY, shoulderZ, A1, A2} */
export function makeBipedBones(body, d) {
  const B = {};
  const n = (name, parent, x = 0, y = 0, z = 0) => { const o = new THREE.Group(); o.name = name; o.position.set(x, y, z); parent.add(o); B[name] = o; return o; };
  n('hips', body, 0, d.hipH, d.hipZ || 0);
  n('torso', B.hips, 0, d.torsoY, d.torsoZ || 0);
  n('head', B.torso, 0, d.neckY, d.neckZ || 0);
  for (const [s, k] of [[1, 'L'], [-1, 'R']]) {
    n('thigh' + k, B.hips, s * d.hipW, -(d.hipDrop || 0), 0);
    n('shin' + k, B['thigh' + k], 0, -d.L1, 0);
    n('foot' + k, B['shin' + k], 0, -d.L2, 0);
    n('upper' + k, B.torso, s * d.shoulderX, d.shoulderY, d.shoulderZ || 0);
    n('fore' + k, B['upper' + k], 0, -d.A1, 0);
    n('hand' + k, B['fore' + k], 0, -d.A2, 0);
  }
  for (const k of ['thighL', 'thighR', 'upperL', 'upperR']) B[k].rotation.order = 'ZXY';
  return B;
}
