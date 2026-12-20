// Chokepoint gate: waist-high armoured barricade spanning the lane, two shield pylons
// projecting an animated hex energy sheet, damage states, collapse + rubble, and
// (isCore) the reactor core structure behind it.
// Rig: { root, update(dt, {hp01, destroyed, shieldOn, time}), hit(pointWorld), destroy(), rebuild() }
import * as THREE from 'three';
import {
  TAU, clamp, lerp, smooth, easeOut, rng, Parts, mat, glow, decalMat, additiveMat, rbox, box, cyl, sphere, torus, lathe,
  prism, plate, tube, mesh, sharedGeo, group, fromTemplate, nodes, Particles, GLSL_HEX, scorchTexture, stencilTexture, haloSprite,
} from './kit.js';

const WALL_TOP = 1.3;            // hard cover height
const SHEET_Y0 = 1.44;           // shield sheet starts at the emitter rail
const PYLON_IN = 0.35;           // pylon centre inset from the gate end
const SHIELD_COLOR = new THREE.Color(0x46b8ff);

// side profile of one wall block (z, y): sloped glacis toward +Z (robots), vertical back toward the player
const PROFILE = [[-0.6, 0], [0.85, 0], [0.85, 0.25], [0.3, 1.2], [0.2, WALL_TOP - 0.04], [-0.45, WALL_TOP - 0.04], [-0.6, 1.14]];
const GLACIS = Math.atan2(0.55, 0.95); // tilt of the front slope from vertical

// ------------------------------------------------------------------ shield shader
const SHIELD_VERT = /* glsl */`
varying vec2 vUv;
void main() { vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const SHIELD_FRAG = /* glsl */`
uniform float uTime, uPower, uHp, uRise, uFlick;
uniform vec3 uColor;
uniform vec2 uSize;
uniform vec4 uHits[6];
varying vec2 vUv;
${GLSL_HEX}
void main() {
  vec2 p = vUv * uSize;
  float y01 = vUv.y;
  if (y01 > uRise) discard;
  vec3 hc = hexCell(p * 2.4);
  float cellN = hash12(hc.yz);
  float edge = 1.0 - smoothstep(0.0, 0.05, hc.x);
  float pulse = 0.5 + 0.5 * sin(uTime * 1.7 + cellN * 6.2831 + p.y * 0.7 - p.x * 0.3);
  float cell = 0.035 + 0.11 * pulse * step(0.78, cellN);
  // damage: dead / stuttering cells as hp drops
  float dmg = 1.0 - uHp;
  float dead = step(1.0 - dmg * 0.55, cellN) * step(0.5, hash12(hc.yz + floor(uTime * 9.0)));
  // travelling scan band + fine scanlines
  float sb = fract(y01 * 1.2 - uTime * 0.22);
  float band = smoothstep(0.82, 0.97, sb) * (1.0 - smoothstep(0.97, 1.0, sb));
  float lines = 0.5 + 0.5 * sin(p.y * 55.0 - uTime * 6.0);
  float bottom = exp(-p.y * 5.0);
  float sides = exp(-min(p.x, uSize.x - p.x) * 3.0);
  float topFade = 1.0 - smoothstep(0.62, 1.0, y01);
  float riseEdge = smoothstep(uRise - 0.06, uRise, y01) * step(uRise, 0.999);
  float hit = 0.0, hitCell = 0.0;
  for (int i = 0; i < 6; i++) {
    vec4 h = uHits[i];
    if (h.w <= 0.0) continue;
    float d = length(p - h.xy);
    float ring = exp(-pow((d - h.z * 6.5) * 2.2, 2.0)) * max(0.0, 1.0 - h.z * 1.3);
    float flash = exp(-d * 3.0) * max(0.0, 1.0 - h.z * 3.5);
    hit += (ring * 0.7 + flash * 0.8) * h.w;
    hitCell += exp(-length(hc.yz / 2.4 - h.xy) * 1.2) * max(0.0, 1.0 - h.z * 2.0) * h.w;
  }
  // kept faint: robots behind the sheet must stay readable from the firing line
  float I = (edge * (0.065 + 0.065 * pulse) + cell * 0.4 + lines * 0.012 + band * 0.12) * topFade * (1.0 - dead * 0.85);
  I += bottom * 0.16 + sides * 0.32 + riseEdge * 2.0;
  I += hit * (0.25 + edge * 1.4) + hitCell * 0.35;
  float fl = 1.0 - uFlick * step(0.45, hash12(vec2(floor(uTime * 26.0), floor(p.y * 2.5))));
  I *= uPower * fl;
  vec3 col = uColor * I + vec3(0.6, 0.85, 1.0) * hit * 0.25 * uPower;
  gl_FragColor = vec4(col, 1.0);
}`;

function shieldMaterial(w, h) {
  const hits = []; for (let i = 0; i < 6; i++) hits.push(new THREE.Vector4(0, 0, 9, 0));
  return new THREE.ShaderMaterial({
    vertexShader: SHIELD_VERT, fragmentShader: SHIELD_FRAG,
    uniforms: {
      uTime: { value: 0 }, uPower: { value: 1 }, uHp: { value: 1 }, uRise: { value: 1 }, uFlick: { value: 0 },
      uColor: { value: SHIELD_COLOR.clone().multiplyScalar(0.85) }, uSize: { value: new THREE.Vector2(w, h) }, uHits: { value: hits },
    },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
  });
}

// energy column for the reactor core
const PLASMA_FRAG = /* glsl */`
uniform float uTime, uPower; uniform vec3 uColor; varying vec2 vUv;
${GLSL_HEX}
void main() {
  float a = vUv.x * 6.2831;
  float n = sin(vUv.y * 14.0 - uTime * 5.0 + sin(a * 3.0 + uTime) * 2.0) * 0.5 + 0.5;
  float n2 = sin(vUv.y * 31.0 + uTime * 7.0 + a * 5.0) * 0.5 + 0.5;
  float I = (0.25 + n * 0.55 + n2 * n * 0.6) * (0.6 + 0.4 * sin(uTime * 3.0));
  gl_FragColor = vec4(uColor * I * uPower, 1.0);
}`;

// ------------------------------------------------------------------ geometry builders (cached)
const SEG_CACHE = new Map();
function segmentGeo(sw, variant) {
  const key = sw.toFixed(2) + variant;
  if (SEG_CACHE.has(key)) return SEG_CACHE.get(key);
  const P = new Parts(1.7);
  P.add('gate', prism(PROFILE, sw - 0.06, 0.04, 2), { r: [0, -Math.PI / 2, 0] });
  P.add('concrete', rbox(sw + 0.02, 0.16, 2.1, 0.03), { p: [0, 0.08, 0.12] });
  P.add('gunmetal', rbox(sw - 0.04, 0.07, 0.74, 0.02), { p: [0, WALL_TOP - 0.005, -0.12] });
  P.add('gateDark', rbox(sw - 0.02, 0.1, 0.22, 0.03), { p: [0, WALL_TOP + 0.075, -0.12] });
  P.add('hazard', box(sw - 0.14, 0.12, 0.02), { p: [0, 1.05, -0.65], uv: 0.5 });
  // back: handles, firing step, lower armour seam plate
  for (const hx of [-sw * 0.28, sw * 0.28]) P.add('steel', tube([[hx - 0.22, 0.68, -0.64], [hx - 0.2, 0.68, -0.75], [hx + 0.2, 0.68, -0.75], [hx + 0.22, 0.68, -0.64]], 0.022, 12, 6));
  P.add('gateDark', rbox(sw - 0.04, 0.3, 0.5, 0.04), { p: [0, 0.15, -0.93] });
  P.add('gateDark', plate(sw - 0.3, 0.42, 0.05, 0.08), { p: [0, 0.68, -0.655] });
  for (let k = 0; k < 6; k++) P.add('steel', cyl(0.025, 0.025, 0.03, 8), { p: [(k - 2.5) * (sw - 0.5) / 5, 0.68, -0.685], r: [Math.PI / 2, 0, 0] });
  // front rivets along the toe
  const nR = Math.max(3, Math.round(sw / 0.32));
  for (let k = 0; k < nR; k++) P.add('steel', cyl(0.032, 0.032, 0.04, 8), { p: [(k - (nR - 1) / 2) * (sw - 0.2) / (nR - 1), 0.17, 0.9], r: [Math.PI / 2, 0, 0] });
  if (variant === 'A') {
    // ammo can + spare plate on the step
    P.add('olive', rbox(0.46, 0.28, 0.26, 0.03), { p: [sw * 0.18, 0.44, -0.92] });
    P.add('steel', rbox(0.3, 0.03, 0.06, 0.01), { p: [sw * 0.18, 0.6, -0.92] });
    P.add('olive', rbox(0.46, 0.28, 0.26, 0.03), { p: [sw * 0.18 + 0.05, 0.72, -0.9], r: [0, 0.25, 0] });
  } else {
    // junction box with conduit
    P.add('gateDark', rbox(0.42, 0.36, 0.16, 0.03), { p: [-sw * 0.2, 0.62, -0.72] });
    P.add('rubber', tube([[-sw * 0.2, 0.44, -0.72], [-sw * 0.2, 0.32, -0.76], [-sw * 0.2 + 0.4, 0.31, -0.74], [-sw * 0.2 + 0.9, 0.31, -0.73]], 0.03, 12, 6));
  }
  const geos = P.merge();
  SEG_CACHE.set(key, geos);
  return geos;
}

const APP_CACHE = new Map();
function appliqueGeo(sw) {
  const key = sw.toFixed(2);
  if (APP_CACHE.has(key)) return APP_CACHE.get(key);
  const P = new Parts(1.2);
  const w = sw - 0.26;
  P.add('gate', plate(w, 1.0, 0.07, 0.12), { p: [0, 0.54, 0.04] });
  P.add('gateDark', plate(w * 0.5, 0.16, 0.03, 0.05), { p: [0, 0.86, 0.085] });
  for (const [x, y] of [[-w / 2 + 0.1, 0.12], [w / 2 - 0.1, 0.12], [-w / 2 + 0.1, 0.96], [w / 2 - 0.1, 0.96], [0, 0.12]]) {
    P.add('steel', cyl(0.035, 0.04, 0.04, 6), { p: [x, y, 0.09], r: [Math.PI / 2, 0, 0] });
  }
  const geos = P.merge();
  APP_CACHE.set(key, geos);
  return geos;
}

let JOINT = null;
function jointGeo() {
  if (JOINT) return JOINT;
  const P = new Parts(1.2);
  const prof = PROFILE.map(([z, y]) => [z * 1.03 + (z > 0 ? 0.03 : -0.03), Math.min(WALL_TOP + 0.06, y * 1.04 + 0.02)]);
  P.add('gunmetal', prism(prof, 0.16, 0.025), { r: [0, -Math.PI / 2, 0] });
  for (const [y, z] of [[0.5, 0.75], [0.95, 0.5], [0.5, -0.69], [1.0, -0.69]]) {
    P.add('steel', cyl(0.05, 0.05, 0.24, 6), { p: [0, y, z], r: [0, 0, Math.PI / 2] });
  }
  JOINT = P.merge();
  return JOINT;
}

function buildPylon() {
  const root = new THREE.Group(); root.name = 'pylon';
  const P = new Parts(1.2);
  P.add('gateDark', rbox(1.5, 0.9, 2.1, 0.08), { p: [0, 0.45, 0] });
  P.add('hazard', rbox(1.54, 0.16, 2.14, 0.03), { p: [0, 0.8, 0], uv: 0.55 });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.add('steel', rbox(0.42, 0.12, 0.42, 0.03), { p: [sx * 0.62, 0.06, sz * 0.86] });
  P.add('gate', plate(0.95, 1.25, 4.1, 0.24, 0.03), { p: [0, 0.9 + 2.05, 0], r: [-Math.PI / 2, 0, 0] });
  for (const sz of [-1, 1]) {
    P.add('gate', plate(0.78, 1.5, 0.1, 0.14), { p: [0, 2.15, sz * 0.66], r: [0, sz > 0 ? 0 : Math.PI, 0] });
    P.add('gate', plate(0.78, 1.2, 0.1, 0.14), { p: [0, 3.85, sz * 0.66], r: [0, sz > 0 ? 0 : Math.PI, 0] });
    P.add('steel', cyl(0.05, 0.05, 4.0, 8), { p: [0.36, 2.9, sz * 0.7] });
    for (let k = 0; k < 4; k++) P.add('gunmetal', cyl(0.075, 0.075, 0.06, 8), { p: [0.36, 1.3 + k * 1.1, sz * 0.7] });
    P.add('rubber', tube([[-0.55, 0.92, sz * 0.62], [-0.58, 2.4, sz * 0.7], [-0.5, 4.5, sz * 0.72], [-0.3, 4.95, sz * 0.62]], 0.045, 20, 6));
    P.add('rubber', tube([[0.55, 0.5, sz * 1.0], [0.85, 0.2, sz * 1.08], [1.2, 0.06, sz * 1.0], [1.6, 0.05, sz * 0.9]], 0.05, 16, 6));
  }
  for (let i = 0; i < 8; i++) P.add('steel', rbox(0.32, 0.05, 1.0, 0.012), { p: [-0.62, 1.75 + i * 0.2, 0] });
  for (const sz of [-1, 1]) P.add('gunmetal', rbox(0.08, 1.75, 0.08, 0.02), { p: [-0.74, 2.45, sz * 0.5] });
  P.add('gunmetal', rbox(0.26, 3.9, 0.42, 0.05), { p: [0.55, 3.2, 0] });
  P.add('gateDark', rbox(1.3, 0.75, 1.6, 0.12), { p: [0, 5.25, 0] });
  P.add('gate', plate(1.15, 0.9, 0.08, 0.18), { p: [-0.05, 5.68, 0], r: [-Math.PI / 2, 0, 0] });
  P.add('steel', torus(0.29, 0.06, 8, 20), { p: [0.66, 5.22, 0], r: [0, Math.PI / 2, 0] });
  for (let k = 0; k < 4; k++) P.add('dark', box(0.04, 0.42, 0.06), { p: [-0.66, 5.25, -0.45 + k * 0.3] });
  P.add('steel', cyl(0.02, 0.03, 1.0, 6), { p: [-0.35, 6.15, -0.5] });
  P.add('gunmetal', cyl(0.06, 0.08, 0.1, 8), { p: [-0.35, 5.67, -0.5] });
  root.add(P.build(mat, { name: 'pylonBody' }));
  // glowing emitters (material swapped when the gate falls)
  const emitStrip = mesh(sharedGeo(box(0.05, 3.7, 0.14)), glow('gateEmit', SHIELD_COLOR, 2.6), { p: [0.69, 3.2, 0], shadows: false, name: 'emitStrip' });
  const lens = mesh(sharedGeo(cyl(0.24, 0.24, 0.05, 20)), glow('gateEmit', SHIELD_COLOR, 2.6), { p: [0.69, 5.22, 0], r: [0, 0, Math.PI / 2], shadows: false, name: 'emitLens' });
  const lamp = mesh(sharedGeo(sphere(0.055, 10, 8)), glow('gateLamp', 0xffa630, 4), { p: [-0.35, 6.67, -0.5], shadows: false, name: 'lamp' });
  const halo = haloSprite('gateHalo', SHIELD_COLOR, 0.9, 1.3); halo.position.set(0.8, 5.22, 0); halo.name = 'halo';
  root.add(emitStrip, lens, lamp, halo);
  return root;
}

function buildCore() {
  const root = new THREE.Group(); root.name = 'core';
  const P = new Parts(1.4);
  // platform
  P.add('concrete', lathe([[0, 0], [3.4, 0], [3.4, 0.25], [3.1, 0.42], [0, 0.42]], 8), { r: [0, Math.PI / 8, 0] });
  P.add('hazard', lathe([[3.12, 0.4], [3.0, 0.48], [2.7, 0.48], [2.7, 0.44]], 8), { r: [0, Math.PI / 8, 0], uv: 0.6 });
  P.add('gateDark', lathe([[1.6, 0.42], [1.6, 0.8], [1.35, 1.0], [1.15, 1.0], [1.15, 0.42]], 16));
  P.add('steel', lathe([[1.18, 0.95], [1.25, 1.02], [1.25, 1.12], [1.05, 1.12], [1.05, 0.95]], 24));
  // upper cap
  P.add('gateDark', lathe([[1.15, 4.0], [1.6, 4.1], [1.6, 4.45], [1.2, 4.85], [0.5, 5.05], [0.35, 5.4], [0, 5.4]], 16));
  P.add('steel', lathe([[1.05, 3.88], [1.25, 3.88], [1.25, 4.02], [1.05, 4.02]], 24));
  P.add('gunmetal', cyl(0.12, 0.16, 1.2, 8), { p: [0, 5.9, 0] });
  // buttress arms
  const arm = [[0, 0], [0.55, 0], [0.55, 0.5], [0.3, 1.3], [0.32, 2.9], [0.6, 3.6], [0.6, 4.3], [0.1, 4.5], [-0.05, 4.2], [-0.05, 3.7], [0.05, 3.3], [0.02, 1.1], [-0.1, 0.5]];
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2;
    const m = new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeTranslation(0, 0.42, 1.45)).multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2));
    P.add('gate', prism(arm, 0.42, 0.04), { matrix: m });
    const m2 = new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeTranslation(0, 2.4, 1.95));
    P.add('hazard', rbox(0.46, 0.24, 0.06, 0.02), { matrix: m2, uv: 0.5 });
    // coolant pipes between arms
    const b = a + Math.PI / 4;
    P.add('steel', tube([[Math.sin(b) * 1.5, 0.45, Math.cos(b) * 1.5], [Math.sin(b) * 1.85, 1.2, Math.cos(b) * 1.85], [Math.sin(b) * 1.75, 3.2, Math.cos(b) * 1.75], [Math.sin(b) * 1.4, 4.2, Math.cos(b) * 1.4]], 0.07, 20, 8));
  }
  root.add(P.build(mat, { name: 'coreBody' }));
  // glass + energy
  const glass = new THREE.MeshStandardMaterial({ color: 0x9fdcff, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.18, depthWrite: false, side: THREE.DoubleSide });
  glass.userData.shared = true;
  root.add(mesh(sharedGeo(cyl(1.08, 1.08, 2.9, 32, true)), glass, { p: [0, 2.5, 0], shadows: false, name: 'glass' }));
  root.add(mesh(sharedGeo(sphere(0.62, 24, 16)), glow('coreOrb', 0x70d8ff, 3.2), { p: [0, 2.5, 0], shadows: false, name: 'orb' }));
  const ringGeo = sharedGeo(torus(0.85, 0.05, 6, 40));
  for (let k = 0; k < 3; k++) {
    const r = mesh(ringGeo, k === 1 ? glow('coreRing', 0x46b8ff, 2.4) : mat('steel'), { p: [0, 2.5, 0], s: 1 - k * 0.12, shadows: false, name: 'ring' + k });
    root.add(r);
  }
  root.add(mesh(sharedGeo(cyl(0.3, 0.3, 2.9, 20, true)), null, { p: [0, 2.5, 0], shadows: false, name: 'plasma' }));
  const ch = haloSprite('coreHalo', 0x46b8ff, 0.8, 4.2); ch.position.set(0, 2.5, 0); ch.name = 'coreHalo'; root.add(ch);
  return root;
}

// ------------------------------------------------------------------ rig
const _v = new THREE.Vector3();

export function gate({ width = 10, height = 5, isCore = false } = {}) {
  const W = Math.max(4, width), H = Math.max(3, height);
  const root = new THREE.Group(); root.name = 'gate';
  const R = rng(Math.round(W * 100) + (isCore ? 7 : 0));
  const wallL = W - 2 * (PYLON_IN + 0.65);
  const n = Math.max(2, Math.round(wallL / 2.3));
  const sw = wallL / n;

  // --- wall segments
  const segs = [];
  for (let i = 0; i < n; i++) {
    const g = group('seg' + i, root, [-wallL / 2 + sw * (i + 0.5), 0, 0]);
    const geos = segmentGeo(sw, i % 2 ? 'B' : 'A');
    for (const slot in geos) g.add(mesh(geos[slot], mat(slot)));
    // armour applique on the glacis (bends when damaged)
    const piv = group('app', g, [0, 0.27, 0.885]);
    piv.rotation.x = -GLACIS;
    const ag = appliqueGeo(sw);
    for (const slot in ag) piv.add(mesh(ag[slot], mat(slot)));
    // emitter rail glow
    const strip = mesh(sharedGeo(box(1, 0.035, 0.08)), glow('gateEmit', SHIELD_COLOR, 2.6), { p: [0, WALL_TOP + 0.14, -0.12], s: [sw - 0.1, 1, 1], shadows: false });
    g.add(strip);
    segs.push({
      g, piv, strip, base: g.position.clone(),
      bend: 0.25 + R() * 0.35, twist: (R() - 0.5) * 0.25, bendAt: 0.25 + R() * 0.35, dropAt: R() < 0.4 ? 0.12 + R() * 0.08 : -1,
      fallRx: (R() < 0.5 ? -1 : 1) * (0.25 + R() * 0.45), fallRz: (R() - 0.5) * 0.35, fallRy: (R() - 0.5) * 0.3, sink: 0.3 + R() * 0.35, delay: R() * 0.25,
    });
  }
  const jg = jointGeo();
  for (let i = 0; i <= n; i++) {
    const g = group('joint' + i, root, [-wallL / 2 + sw * i, 0, 0]);
    for (const slot in jg) g.add(mesh(jg[slot], mat(slot)));
    segs[Math.min(n - 1, i)].g.attach(g);
  }

  // --- pylons
  const pylons = [-1, 1].map((sx) => {
    const p = fromTemplate('gatePylon', buildPylon);
    p.position.set(sx * (W / 2 - PYLON_IN), 0, 0);
    if (sx > 0) p.scale.x = -1;
    root.add(p);
    const N = nodes(p);
    // decals (added outside the mirrored template so text reads correctly)
    for (const sz of [-1, 1]) {
      const d = mesh(sharedGeo(new THREE.PlaneGeometry(1.1, 0.275)), decalMat('iff', stencilTexture('IFF-BARRIER', { color: '#f0e6c8' })), { p: [p.position.x, 0.46, sz * 1.065], r: [0, sz > 0 ? 0 : Math.PI, 0], shadows: false });
      root.add(d);
    }
    return { node: p, emit: [N.emitStrip, N.emitLens], lamp: N.lamp, halo: N.halo, sx, rx: (R() - 0.5) * 0.2, rz: -sx * (0.1 + R() * 0.12) };
  });

  // --- shield sheet
  const xi = W / 2 - PYLON_IN - 0.69;
  const sheetW = xi * 2, sheetH = H + 0.35 - SHEET_Y0;
  const shieldMat = shieldMaterial(sheetW, sheetH);
  const sheet = mesh(new THREE.PlaneGeometry(sheetW, sheetH, 1, 1), shieldMat, { p: [0, SHEET_Y0 + sheetH / 2, -0.12], shadows: false, name: 'shield' });
  sheet.renderOrder = 4;
  root.add(sheet);

  // --- damage decals (scorch), appear progressively as hp drops
  const scorchMats = [1, 2, 3].map((k) => decalMat('scorch' + k, scorchTexture(k), { opacity: 0.95 }));
  const plane = sharedGeo(new THREE.PlaneGeometry(1, 1));
  const decals = [];
  const addDecal = (parent, p, r, s, at) => {
    const d = mesh(plane, scorchMats[decals.length % 3], { p, r, s: [s, s, 1], shadows: false });
    d.rotateZ(R() * TAU);
    d.visible = false; parent.add(d); decals.push({ d, at });
  };
  for (let k = 0; k < Math.min(10, n * 2 + 2); k++) {
    const seg = segs[k % n];
    const front = k % 3 !== 2;
    const x = (R() - 0.5) * (sw - 0.6);
    if (front) {
      const t = 0.15 + R() * 0.7;
      addDecal(seg.piv, [x, 0.12 + t * 0.85, 0.081], [0, 0, 0], 0.6 + R() * 0.7, 0.9 - k * 0.07);
    } else addDecal(seg.g, [x, 0.4 + R() * 0.6, -0.666], [0, Math.PI, 0], 0.5 + R() * 0.6, 0.8 - k * 0.06);
  }
  for (const py of pylons) addDecal(root, [py.node.position.x - py.sx * 0.481, 2.6 + R(), 0.4], [0, -py.sx * Math.PI / 2, 0], 0.9, 0.45);

  // --- rubble (shown after collapse)
  const rubble = buildRubble(W, wallL, R);
  rubble.visible = false; root.add(rubble);

  // --- particles
  const sparks = new Particles('spark', 72), smoke = new Particles('smoke', 44), embers = new Particles('glow', 28);
  root.add(smoke.points, sparks.points, embers.points);
  const hot = []; // damage emission points (local)
  for (let k = 0; k < 5; k++) hot.push(new THREE.Vector3(-wallL / 2 + R() * wallL, WALL_TOP + 0.1, (R() - 0.5) * 0.8));
  for (const py of pylons) hot.push(new THREE.Vector3(py.node.position.x, 5.0 + R() * 0.4, (R() - 0.5) * 0.6));

  // --- reactor core
  let core = null, coreN = null, plasmaMat = null;
  if (isCore) {
    core = fromTemplate('gateCore', buildCore);
    core.position.set(0, 0, -8.5);
    root.add(core);
    coreN = nodes(core);
    plasmaMat = new THREE.ShaderMaterial({ vertexShader: SHIELD_VERT, fragmentShader: PLASMA_FRAG, uniforms: { uTime: { value: 0 }, uPower: { value: 1 }, uColor: { value: new THREE.Color(0x60d0ff).multiplyScalar(2.2) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
    coreN.plasma.material = plasmaMat;
    // power cables from the reactor to both pylons
    const P = new Parts(1);
    for (const sx of [-1, 1]) {
      const x1 = sx * (W / 2 - PYLON_IN - 0.2);
      P.add('rubber', tube([[sx * 1.2, 0.5, -8.5 + 1.0], [sx * 1.8, 0.08, -6.8], [x1 * 0.6, 0.09, -3.5], [x1, 0.08, -1.6], [x1, 0.4, -0.95]], 0.09, 40, 8));
      P.add('rubber', tube([[sx * 1.5, 0.5, -8.5 + 0.6], [sx * 2.2, 0.08, -7.2], [x1 * 0.62 + sx * 0.2, 0.08, -3.8], [x1 + sx * 0.25, 0.08, -1.7], [x1 + sx * 0.25, 0.45, -0.95]], 0.07, 40, 8));
    }
    root.add(P.build(mat, { name: 'coreCables' }));
  }

  root.traverse((o) => { if (o.isMesh && o.castShadow !== false && !o.material?.transparent) { o.receiveShadow = true; } });

  // ------------------------------------------------------------------ state
  const deadMat = mat('gateDark');
  const emitOn = glow('gateEmit', SHIELD_COLOR, 2.6);
  const hits = shieldMat.uniforms.uHits.value;
  let hitIdx = 0, t = 0, destroyed = false, destroyT = 0, rebuildT = 9, flick = 0, sparkCd = 0, smokeCd = 0, lastBurst = 0;
  let hp = 1, emitState = true;
  const setEmit = (on) => {
    if (on === emitState) return; emitState = on;
    const m = on ? emitOn : deadMat;
    for (const s of segs) s.strip.material = m;
    for (const p of pylons) { p.emit[0].material = m; p.emit[1].material = m; p.halo.visible = on; }
  };

  function resetPose() {
    for (const s of segs) {
      s.g.position.copy(s.base); s.g.rotation.set(0, 0, 0); s.g.scale.set(1, 1, 1);
      s.piv.rotation.set(-GLACIS, 0, 0); s.piv.visible = true;
    }
    for (const p of pylons) { p.node.rotation.set(0, 0, 0); p.node.position.y = 0; }
    rubble.visible = false;
  }

  return {
    root,
    update(dt, s = {}) {
      t += dt;
      const time = s.time ?? t;
      hp = clamp(s.hp01 ?? 1, 0, 1);
      if (s.destroyed && !destroyed) this.destroy();
      else if (s.destroyed === false && destroyed) this.rebuild();
      flick = Math.max(0, flick - dt * 4);
      const U = shieldMat.uniforms;
      U.uTime.value = time; U.uHp.value = hp;
      for (const h of hits) { if (h.w > 0) { h.z += dt; if (h.z > 1.4) h.w = 0; } }

      if (!destroyed) {
        rebuildT += dt;
        U.uRise.value = clamp(rebuildT / 1.1, 0, 1);
        const shieldOn = s.shieldOn !== false;
        // flicker: random stutter grows with damage, spikes on hits
        const dmg = 1 - hp;
        const stutter = dmg > 0.45 && Math.sin(time * 13.7) * Math.sin(time * 5.3) > 1.15 - dmg ? 0.8 : 0;
        U.uFlick.value = Math.min(1, flick * 0.6 + stutter);
        U.uPower.value = shieldOn ? 1 : 0;
        sheet.visible = shieldOn;
        setEmit(shieldOn);
        // bent / missing appliques
        for (const sg of segs) {
          const k = smooth((sg.bendAt - hp) / 0.2);
          sg.piv.rotation.x = -GLACIS + sg.bend * k;
          sg.piv.rotation.z = sg.twist * k;
          sg.piv.visible = !(sg.dropAt > 0 && hp < sg.dropAt);
        }
        for (const d of decals) d.d.visible = hp < d.at;
      } else {
        destroyT += dt;
        const ft = destroyT;
        // shield failing: violent flicker then out
        const fail = clamp(1 - ft / 1.3, 0, 1);
        U.uFlick.value = 1; U.uRise.value = 1;
        U.uPower.value = fail * (Math.random() < 0.55 ? 1.4 : 0.15);
        sheet.visible = fail > 0;
        setEmit(fail > 0 && Math.random() < 0.4);
        for (const sg of segs) {
          const k = easeOut((ft - sg.delay) / 0.55);
          const bounce = Math.sin(clamp((ft - sg.delay - 0.55) / 0.3, 0, 1) * Math.PI) * 0.06;
          sg.g.position.set(sg.base.x, -sg.sink * k + bounce, sg.base.z + Math.sign(sg.fallRx) * 0.35 * k);
          sg.g.rotation.set(sg.fallRx * k, sg.fallRy * k, sg.fallRz * k);
          sg.g.scale.y = 1 - 0.25 * k;
          sg.piv.rotation.x = -GLACIS + sg.bend * 1.6 * k;
        }
        for (const p of pylons) {
          const k = easeOut((ft - 0.35) / 0.9);
          p.node.rotation.set(p.rx * k, 0, p.rz * k);
          p.node.position.y = -0.35 * k;
        }
        rubble.visible = true;
        rubble.scale.set(1, clamp(ft / 0.6, 0.02, 1), 1);
        for (const d of decals) d.d.visible = true;
        if (ft < 0.1 && lastBurst < 1) {
          lastBurst++;
          for (const h of hot) sparks.burst(h.x, h.y, h.z, 8, 6);
        }
      }

      // lamps blink
      const blink = Math.sin(time * 4.2) > 0.2;
      for (const p of pylons) p.lamp.visible = !destroyed && blink;

      // damage particles
      const dmg = destroyed ? 1 : 1 - hp;
      sparkCd -= dt; smokeCd -= dt;
      if (dmg > 0.5 && sparkCd <= 0) {
        sparkCd = 0.15 + Math.random() * (destroyed ? 1.2 : 1.6 - dmg);
        const h = hot[(Math.random() * hot.length) | 0];
        sparks.burst(h.x + (Math.random() - 0.5) * 0.5, h.y - (destroyed ? 0.8 : 0), h.z, 6 + ((Math.random() * 8) | 0), 3.5);
      }
      if ((dmg > 0.68 || destroyed) && smokeCd <= 0) {
        smokeCd = destroyed ? (destroyT < 8 ? 0.08 : 0.4) : 0.35 - dmg * 0.2;
        const h = hot[(Math.random() * Math.min(hot.length, destroyed ? hot.length : 3)) | 0];
        const sc = destroyed && destroyT < 8 ? 1.6 : 1;
        const gy = destroyed ? 0.4 : h.y;
        smoke.emit(h.x + (Math.random() - 0.5) * 0.6, gy, h.z + (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.3, 0.8 + Math.random() * 0.6, (Math.random() - 0.5) * 0.3, 3 + Math.random() * 2, (0.9 + Math.random() * 0.7) * sc, 0.16, 0.15, 0.14);
        if (dmg > 0.78 || destroyed) embers.emit(h.x + (Math.random() - 0.5) * 0.3, gy, h.z, (Math.random() - 0.5) * 0.4, 0.6 + Math.random(), (Math.random() - 0.5) * 0.4, 0.6 + Math.random() * 0.6, 0.16 + Math.random() * 0.2, 3.2, 1.2, 0.3);
      }
      sparks.update(dt); smoke.update(dt); embers.update(dt);

      // reactor
      if (core) {
        const fail = destroyed ? clamp(destroyT / 2, 0, 1) : 0;
        const pulse = 1 + Math.sin(time * 2.4) * 0.06 + Math.sin(time * 7.1) * 0.02;
        coreN.orb.scale.setScalar(pulse * (1 - fail * 0.6));
        coreN.ring0.rotation.set(Math.PI / 2 + Math.sin(time * 0.7) * 0.4, time * 0.9, 0);
        coreN.ring1.rotation.set(Math.PI / 2, 0, -time * 1.6);
        coreN.ring1.rotation.x = Math.PI / 2 + Math.sin(time * 1.1) * 0.6;
        coreN.ring2.rotation.set(time * 1.3, 0, Math.PI / 2 + Math.cos(time * 0.8) * 0.5);
        plasmaMat.uniforms.uTime.value = time;
        plasmaMat.uniforms.uPower.value = (1 - fail) * (0.85 + 0.15 * hp) * (destroyed && Math.random() < 0.3 ? 0.2 : 1);
        coreN.coreHalo.visible = fail < 0.9;
        coreN.orb.visible = fail < 0.95 || Math.random() < 0.1;
      }
    },
    hit(point) {
      flick = Math.min(1.5, flick + 0.35);
      let lx, ly, lz;
      if (point && Number.isFinite(point.x)) {
        root.updateWorldMatrix(true, false);
        root.worldToLocal(_v.copy(point));
        lx = _v.x; ly = _v.y; lz = _v.z;
      } else { lx = (Math.random() - 0.5) * sheetW * 0.9; ly = SHEET_Y0 + Math.random() * 2.5; lz = 0.5; }
      const h = hits[hitIdx]; hitIdx = (hitIdx + 1) % hits.length;
      h.set(clamp(lx + sheetW / 2, 0, sheetW), clamp(ly - SHEET_Y0, 0.1, sheetH), 0, 1);
      if (!destroyed && t - lastBurst > 0.06) {
        lastBurst = t;
        if (ly < WALL_TOP + 0.1) sparks.burst(clamp(lx, -sheetW / 2, sheetW / 2), clamp(ly, 0.3, WALL_TOP), Math.max(0.3, Math.min(lz, 0.9)), 5, 3);
        else sparks.burst(clamp(lx, -sheetW / 2, sheetW / 2), clamp(ly, SHEET_Y0, SHEET_Y0 + sheetH), -0.1, 3, 2.2, { r: 1.2, g: 2.4, b: 3.2, life: 0.35 });
      }
    },
    destroy() {
      if (destroyed) return;
      destroyed = true; destroyT = 0; lastBurst = 0;
      for (const p of pylons) p.lamp.visible = false;
    },
    rebuild() {
      destroyed = false; destroyT = 0; rebuildT = 0; lastBurst = 0;
      resetPose();
      setEmit(true);
    },
    dispose() { sparks.dispose(); smoke.dispose(); embers.dispose(); shieldMat.dispose(); plasmaMat?.dispose(); },
  };
}

function buildRubble(W, wallL, R) {
  const P = new Parts(1.2);
  const n = Math.round(W * 3.2);
  for (let k = 0; k < n; k++) {
    const x = (R() - 0.5) * (wallL + 1.5), z = (R() - 0.4) * 2.6;
    const s = 0.08 + R() ** 3 * 0.38;
    const g = R() < 0.6 ? new THREE.DodecahedronGeometry(s, 0) : new THREE.IcosahedronGeometry(s, 0);
    P.add(R() < 0.75 ? 'rubble' : 'concrete', g, { p: [x, s * 0.2, z], r: [R() * 3, R() * 3, R() * 3], s: [1 + R() * 0.8, 0.45 + R() * 0.4, 1 + R() * 0.6] });
  }
  for (let k = 0; k < Math.round(W * 0.9); k++) {
    const x = (R() - 0.5) * wallL, z = (R() - 0.3) * 2.2;
    P.add(R() < 0.5 ? 'gate' : 'soot', plate(0.5 + R() * 0.9, 0.4 + R() * 0.6, 0.06, 0.1), { p: [x, 0.12, z], r: [-Math.PI / 2 + (R() - 0.5) * 0.9, R() * 3, (R() - 0.5) * 0.5] });
  }
  for (let k = 0; k < Math.round(W * 0.6); k++) {
    const x = (R() - 0.5) * wallL, z = (R() - 0.3) * 1.8, a = R() * TAU, l = 0.5 + R() * 0.8;
    P.add('steel', tube([[x, 0.05, z], [x + Math.cos(a) * l * 0.4, 0.3 + R() * 0.3, z + Math.sin(a) * l * 0.4], [x + Math.cos(a + R()) * l, 0.15 + R() * 0.5, z + Math.sin(a + R()) * l]], 0.018, 8, 4));
  }
  const g = P.build(mat, { name: 'rubble' });
  return g;
}
