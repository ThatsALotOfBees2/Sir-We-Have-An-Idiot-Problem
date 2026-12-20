// Tower model kit: every placeable tower (sentries, fields, launchers, depots) is built with it.
//
//   towerRig(kind, build, opts) -> TowerRig
//     { root, yawNode, pitchNode, muzzles:[Object3D], nodes, tier,
//       update(dt, {aimYaw, aimPitch, firing, deployT 0..1, hp01, time, spin?, charge?}),
//       fire(), destroy(), setTier(t 1..5, animate=true), dispose() }
//
// build(T) runs ONCE per kind (the result is a template, cloned per instance: geometry and
// materials are shared). It receives the skeleton
//     T.base   static ground base (built by the kit from opts.base)
//     T.body   on top of the base at T.topY (lifts + hovers at Mk V)
//     T.yaw    child of body, turns to aimYaw         T.pitch  child of yaw, tilts to aimPitch
//     T.kick   child of pitch, recoils along -Z on fire()
// and helpers
//     T.parts(parent, fn(P), {minTier=1, maxTier=5, name, p:[x,y,z]})  merged Parts mesh group gated by tier
//     T.group(parent, name, {minTier, maxTier, p})                       empty (tier-gated) group
//     T.muzzle(parent, [x,y,z])                                          adds a muzzle node
//     T.glowMesh(parent, geo, slot, {p, r, s, name, minTier, maxTier})   unlit glow mesh
// Material slots: every kit/props slot (olive, steel, gunmetal, dark, tan, white, copper, ceramic, glass,
// hazard, rubber, ...) plus the tier slots
//     'accent'      glowing tier colour (blooms)        'accentPaint'  painted tier colour (PBR)
//     'core'        glowing energy, tier colour, bright  'plate'        sci-fi armour plating (white/grey)
// Tier colours: Mk I steel-white, II green, III blue, IV violet, V gold.
// build may return { update(dt, s, R), fire(R) } for custom animation (spinning barrels, dishes ...);
// R = per-instance {nodes, t, tier, spin, kick, fireFlash, firing, dead} state.
//
// The kit adds the generic tier progression around every base:
//   Mk II armour skirt + accent ring · Mk III energy capacitors + conduits · Mk IV rotating radar mast
//   Mk V anti-grav emitter: the body hovers and bobs, holo rings and orbiting shards. The body also grows
//   a little per tier. Each tier swaps all accent materials to its colour.
import * as THREE from 'three';
import {
  TAU, clamp, lerp, smooth, easeOut, easeOutBack, Parts, mat, glow, rbox, box, cyl, sphere, torus, lathe, plate, tube, prism,
  mesh, sharedGeo, group as kgroup, fromTemplate, nodes as nodesOf, Particles, haloSprite, additiveMat,
} from '../kit.js';
import { sharedStandard } from '../../materials.js';

export { TAU, clamp, lerp, smooth, easeOut, easeOutBack, Parts, mat, glow, rbox, box, cyl, sphere, torus, lathe, plate, tube, prism, mesh, sharedGeo, haloSprite, additiveMat };

export const TIER_COLORS = [0xd8e4f0, 0x4dff8a, 0x3fb0ff, 0xb46bff, 0xffb32e];
export const TIER_NAMES = ['Mk I', 'Mk II', 'Mk III', 'Mk IV', 'Mk V'];
const TIER_SCALE = [1, 1.04, 1.08, 1.12, 1.17];

// ------------------------------------------------------------------ tier materials (shared)
const TM = new Map();
function tierMat(slot, tier) {
  const key = slot + tier;
  if (TM.has(key)) return TM.get(key);
  const c = TIER_COLORS[tier - 1];
  let m;
  if (slot === 'accent') m = glow('tierAccent' + tier, c, tier === 1 ? 1.6 : 2.6);
  else if (slot === 'core') m = glow('tierCore' + tier, c, tier === 1 ? 2.4 : 3.6);
  else if (slot === 'accentPaint') m = sharedStandard('tower_paint' + tier, { color: new THREE.Color(c).lerp(new THREE.Color(0x2a2f36), tier === 1 ? 0.55 : 0.3), metalness: 0.45, roughness: 0.42 });
  TM.set(key, m);
  return m;
}
let PLATE = null;
function plateMat() {
  if (PLATE) return PLATE;
  PLATE = sharedStandard('tower_plate', { color: 0xc9ced4, metalness: 0.35, roughness: 0.38, map: mat('white').map || null, normalMap: mat('white').normalMap || null, roughnessMap: mat('white').roughnessMap || null });
  return PLATE;
}
const TIER_SLOTS = new Set(['accent', 'core', 'accentPaint']);
/** Material for a slot while building (tier slots use Mk I; instances swap them in setTier). */
function buildMat(slot) {
  if (TIER_SLOTS.has(slot)) return tierMat(slot, 1);
  if (slot === 'plate') return plateMat();
  return mat(slot);
}

// ------------------------------------------------------------------ bases
/** Static base; returns its top height. style: 'plinth' | 'tripod' | 'pylon' | 'pad' | 'none' */
function buildBase(T, style, r) {
  const P = new Parts(0.8);
  let top = 0;
  if (style === 'plinth') {
    // hexagonal pedestal with bevelled skirt, anchor feet and a service hatch
    P.add('gunmetal', cyl(r * 1.02, r * 1.12, 0.12, 6), { p: [0, 0.06, 0] });
    P.add('olive', cyl(r * 0.86, r * 0.98, 0.26, 6), { p: [0, 0.25, 0] });
    P.add('dark', cyl(r * 0.7, r * 0.84, 0.08, 6), { p: [0, 0.42, 0] });
    P.add('gunmetal', cyl(r * 0.46, r * 0.56, 0.16, 16), { p: [0, 0.53, 0] });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU + TAU / 12;
      P.add('steel', cyl(0.035, 0.035, 0.05, 8), { p: [Math.sin(a) * r * 0.95, 0.13, Math.cos(a) * r * 0.95] });
      P.add('gunmetal', rbox(0.16, 0.1, 0.26, 0.02), { p: [Math.sin(a) * r * 1.12, 0.05, Math.cos(a) * r * 1.12], r: [0, a, 0] });
    }
    P.add('hazard', box(r * 0.5, 0.05, 0.02), { p: [0, 0.3, r * 0.93], uv: 0.25 });
    P.add('dark', rbox(r * 0.34, 0.14, 0.03, 0.01), { p: [0, 0.23, -r * 0.93] });
    top = 0.61;
  } else if (style === 'tripod') {
    P.add('gunmetal', cyl(0.16, 0.2, 0.2, 14), { p: [0, 0.62, 0] });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + Math.PI / 3;
      const fx = Math.sin(a) * r, fz = Math.cos(a) * r;
      P.add('olive', tube([[Math.sin(a) * 0.12, 0.6, Math.cos(a) * 0.12], [fx * 0.7, 0.35, fz * 0.7], [fx, 0.04, fz]], 0.045, 10, 8));
      P.add('steel', tube([[Math.sin(a) * 0.1, 0.5, Math.cos(a) * 0.1], [fx * 0.55, 0.3, fz * 0.55]], 0.02, 8, 6));
      P.add('gunmetal', cyl(0.1, 0.12, 0.05, 12), { p: [fx, 0.025, fz] });
      P.add('hazard', cyl(0.05, 0.05, 0.08, 8), { p: [fx * 0.8, 0.22, fz * 0.8], uv: 0.2 });
    }
    top = 0.72;
  } else if (style === 'pylon') {
    // square foundation slab with a tall tapered column
    P.add('concrete', rbox(r * 1.6, 0.16, r * 1.6, 0.03), { p: [0, 0.08, 0] });
    P.add('gunmetal', rbox(r * 1.2, 0.14, r * 1.2, 0.03), { p: [0, 0.23, 0] });
    P.add('olive', cyl(r * 0.32, r * 0.48, 1.1, 8), { p: [0, 0.85, 0] });
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * TAU + TAU / 8;
      P.add('gunmetal', prism([[-0.12, 0], [0.12, 0], [0.03, 0.7], [-0.03, 0.7]], 0.05, 0.01), { p: [Math.sin(a) * r * 0.42, 0.3, Math.cos(a) * r * 0.42], r: [0, a + Math.PI / 2, 0] });
    }
    P.add('hazard', cyl(r * 0.36, r * 0.36, 0.06, 8), { p: [0, 0.4, 0], uv: 0.25 });
    top = 1.4;
  } else if (style === 'pad') {
    // landing / vehicle pad: wide low octagon with edge lights
    P.add('concrete', cyl(r * 1.05, r * 1.1, 0.1, 8), { p: [0, 0.05, 0] });
    P.add('gunmetal', cyl(r * 0.96, r * 1.0, 0.06, 8), { p: [0, 0.13, 0] });
    P.add('hazard', torus(r * 0.82, 0.05, 4, 8), { p: [0, 0.165, 0], r: [Math.PI / 2, 0, Math.PI / 8], uv: 0.3 });
    P.add('dark', cyl(r * 0.5, r * 0.5, 0.02, 8), { p: [0, 0.17, 0] });
    top = 0.17;
  }
  if (P.slots.size) T.base.add(P.build(buildMat, { name: 'baseM' }));
  if (style === 'pad') for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU;
    T.base.add(mesh(sharedGeo(sphere(0.045, 8, 6)), tierMat('accent', 1), { p: [Math.sin(a) * r * 0.98, 0.18, Math.cos(a) * r * 0.98], shadows: false, name: 'padLight:accent' }));
  }
  return top;
}

/** Generic sci-fi add-ons per tier around a base of radius r. */
function buildTierKit(T, r, style) {
  const ar = style === 'pad' ? r * 1.06 : r * 1.08;
  // Mk II: armour skirt + accent ring
  T.parts(T.base, (P) => {
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      P.add('plate', plate(r * 0.78, 0.3, 0.05, 0.08), { p: [Math.sin(a) * ar, 0.2, Math.cos(a) * ar], r: [-0.18, a, 0] });
      P.add('accentPaint', box(r * 0.5, 0.05, 0.055), { p: [Math.sin(a) * (ar + 0.012), 0.27, Math.cos(a) * (ar + 0.012)], r: [-0.18, a, 0] });
    }
  }, { minTier: 2, name: 'kit2' });
  T.glowMesh(T.base, torus(ar * 0.92, 0.018, 4, 36), 'accent', { p: [0, 0.035, 0], r: [Math.PI / 2, 0, 0], minTier: 2, name: 'kitRing' });
  // Mk III: three glowing capacitor coils + conduits
  const g3 = T.group(T.base, 'kit3', { minTier: 3 });
  T.parts(g3, (P) => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + Math.PI / 6;
      const x = Math.sin(a) * ar * 1.06, z = Math.cos(a) * ar * 1.06;
      P.add('gunmetal', cyl(0.09, 0.11, 0.08, 10), { p: [x, 0.04, z] });
      P.add('gunmetal', cyl(0.05, 0.05, 0.62, 8), { p: [x, 0.37, z] });
      for (let k = 0; k < 4; k++) P.add('copper', torus(0.065, 0.018, 6, 14), { p: [x, 0.2 + k * 0.11, z], r: [Math.PI / 2, 0, 0] });
      P.add('steel', cyl(0.035, 0.012, 0.14, 8), { p: [x, 0.75, z] });
      P.add('rubber', tube([[x, 0.12, z], [x * 0.7, 0.08, z * 0.7], [x * 0.45, 0.25, z * 0.45]], 0.018, 10, 5));
    }
  }, { name: 'kit3M' });
  T.parts(g3, (P) => {
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + Math.PI / 6;
      P.add('accent', cyl(0.045, 0.045, 0.44, 8), { p: [Math.sin(a) * ar * 1.06, 0.36, Math.cos(a) * ar * 1.06] });
      P.add('core', sphere(0.04, 8, 6), { p: [Math.sin(a) * ar * 1.06, 0.84, Math.cos(a) * ar * 1.06] });
    }
  }, { name: 'kit3G' });
  // Mk IV: radar mast with spinning dish and a blinking beacon
  const a4 = -Math.PI * 0.75;
  const mx = Math.sin(a4) * ar * 0.98, mz = Math.cos(a4) * ar * 0.98;
  const mast = T.group(T.base, 'kit4', { minTier: 4, p: [mx, 0, mz] });
  T.parts(mast, (P) => {
    P.add('gunmetal', rbox(0.18, 0.12, 0.18, 0.02), { p: [0, 0.06, 0] });
    P.add('steel', cyl(0.03, 0.04, 1.3, 8), { p: [0, 0.75, 0] });
    P.add('gunmetal', cyl(0.06, 0.06, 0.08, 10), { p: [0, 1.42, 0] });
    P.add('steel', cyl(0.008, 0.008, 0.5, 4), { p: [0.05, 1.2, 0], r: [0, 0, 0.25] });
  }, { name: 'mastM' });
  const dish = T.group(mast, 'radarDish', { p: [0, 1.48, 0] });
  T.parts(dish, (P) => {
    P.add('plate', lathe([[0.02, -0.02], [0.18, 0.04], [0.3, 0.12], [0.31, 0.135], [0.02, 0.0]], 18), { p: [0, 0, 0.06], r: [Math.PI / 2 - 0.35, 0, 0] });
    P.add('gunmetal', rbox(0.1, 0.1, 0.12, 0.02), { p: [0, 0, -0.04] });
    P.add('steel', cyl(0.01, 0.01, 0.3, 4), { p: [0, 0.03, 0.2], r: [Math.PI / 2 - 0.35, 0, 0] });
  }, { name: 'dishM' });
  T.glowMesh(dish, sphere(0.03, 8, 6), 'core', { p: [0, 0.08, 0.33], name: 'dishTip' });
  T.glowMesh(mast, sphere(0.04, 8, 6), 'accent', { p: [0, 1.62, 0], name: 'mastBeacon' });
  // Mk V: anti-grav emitter ring + holo rings + orbiting shards
  const g5 = T.group(T.base, 'kit5', { minTier: 5 });
  T.parts(g5, (P) => {
    P.add('gunmetal', torus(ar * 0.72, 0.07, 6, 28), { p: [0, T.topY - 0.06, 0], r: [Math.PI / 2, 0, 0] });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; P.add('plate', rbox(0.14, 0.08, 0.2, 0.02), { p: [Math.sin(a) * ar * 0.72, T.topY - 0.06, Math.cos(a) * ar * 0.72], r: [0, a, 0] }); }
  }, { name: 'kit5M' });
  T.glowMesh(g5, torus(ar * 0.72, 0.03, 6, 36), 'core', { p: [0, T.topY - 0.12, 0], r: [Math.PI / 2, 0, 0], name: 'agRing' });
  // energy column filling the hover gap
  const col = mesh(sharedGeo(cyl(r * 0.42, r * 0.6, 0.5, 20, true)), additiveMat('tierColumn', TIER_COLORS[4], 0.9, { opacity: 0.35 }), { p: [0, T.topY + 0.1, 0], shadows: false, name: 'agColumn' });
  col.userData.minTier = 5; col.userData.maxTier = 5; col.renderOrder = 4;
  T.base.add(col);
  const holo = T.group(T.body, 'holo', { minTier: 5 });
  T.glowMesh(holo, torus(r * 0.95, 0.012, 3, 48), 'accent', { r: [Math.PI / 2, 0, 0], name: 'holoA' });
  T.glowMesh(holo, torus(r * 1.15, 0.009, 3, 48), 'accent', { r: [Math.PI / 2 + 0.35, 0, 0], name: 'holoB' });
  for (let i = 0; i < 3; i++) {
    const sh = T.group(holo, 'shard' + i, { p: [Math.sin(i * TAU / 3) * r * 1.25, 0.2, Math.cos(i * TAU / 3) * r * 1.25] });
    T.glowMesh(sh, new THREE.OctahedronGeometry(0.07, 0), 'core', { s: [0.7, 1.6, 0.7] });
  }
}

// ------------------------------------------------------------------ build helpers
function makeBuilder(root, opts) {
  const T = {
    root, opts,
    base: kgroup('base', root),
    lift: null, body: null, yaw: null, pitch: null, kick: null, topY: 0,
    muzzleCount: 0,
    group(parent, name, { minTier = 1, maxTier = 5, p } = {}) {
      const g = kgroup(name, parent, p);
      if (minTier > 1 || maxTier < 5) { g.userData.minTier = minTier; g.userData.maxTier = maxTier; }
      return g;
    },
    parts(parent, fn, o = {}) {
      const P = new Parts(o.uv ?? 0.7);
      fn(P);
      if (!P.slots.size) return null;
      const g = P.build(buildMat, { name: o.name || 'parts' });
      if (o.p) g.position.set(o.p[0], o.p[1], o.p[2]);
      const mn = o.minTier ?? 1, mx = o.maxTier ?? 5;
      if (mn > 1 || mx < 5) { g.userData.minTier = mn; g.userData.maxTier = mx; }
      for (const m of g.children) { const slot = m.name.split(':').pop(); if (TIER_SLOTS.has(slot)) m.userData.tierSlot = slot; if (slot === 'accent' || slot === 'core') m.castShadow = false; }
      parent.add(g);
      return g;
    },
    glowMesh(parent, geo, slot = 'accent', o = {}) {
      const m = mesh(sharedGeo(geo), buildMat(slot), { p: o.p, r: o.r, s: o.s, shadows: false, name: o.name || 'glow' });
      if (TIER_SLOTS.has(slot)) m.userData.tierSlot = slot;
      const mn = o.minTier ?? 1, mx = o.maxTier ?? 5;
      if (mn > 1 || mx < 5) { m.userData.minTier = mn; m.userData.maxTier = mx; }
      parent.add(m);
      return m;
    },
    muzzle(parent, p = [0, 0, 0]) { return kgroup('muzzle' + (T.muzzleCount++), parent, p); },
  };
  return T;
}

function buildTemplate(kind, build, opts) {
  const root = new THREE.Group(); root.name = 'tower_' + kind;
  const T = makeBuilder(root, opts);
  const r = opts.radius ?? 0.7;
  T.topY = opts.base === 'none' ? (opts.topY ?? 0) : buildBase(T, opts.base || 'plinth', r);
  if (opts.topY != null) T.topY = opts.topY;
  T.lift = kgroup('lift', root);
  T.body = kgroup('body', T.lift, [0, T.topY, 0]);
  T.yaw = kgroup('yaw', T.body, [0, opts.yawY ?? 0, 0]);
  T.pitch = kgroup('pitch', T.yaw, [0, opts.pitchY ?? 0.3, 0]);
  T.kick = kgroup('kick', T.pitch);
  if (opts.tierKit !== false) buildTierKit(T, r, opts.base || 'plinth');
  const hooks = build(T) || {};
  // status light on the base
  if (opts.base !== 'none') T.glowMesh(T.base, sphere(0.03, 8, 6), 'accent', { p: [0, 0.32, -(r * 0.96)], name: 'status' });
  root.userData.hooks = hooks;
  return root;
}

// hooks are functions: keep them out of the cloned template (clone() copies userData by JSON)
const HOOKS = new Map();

// ------------------------------------------------------------------ rig
export function towerRig(kind, build, opts = {}) {
  let tmplHooks = HOOKS.get(kind);
  const root = fromTemplate('tower_' + kind, () => {
    const t = buildTemplate(kind, build, opts);
    tmplHooks = t.userData.hooks; HOOKS.set(kind, tmplHooks); delete t.userData.hooks;
    return t;
  });
  if (!tmplHooks) tmplHooks = HOOKS.get(kind) || {};
  const N = nodesOf(root);
  const yawNode = N.yaw, pitchNode = N.pitch, kickNode = N.kick, body = N.body, lift = N.lift, base = N.base;
  const muzzles = [];
  for (let i = 0; N['muzzle' + i]; i++) muzzles.push(N['muzzle' + i]);
  if (!muzzles.length) muzzles.push(pitchNode);
  // tier-gated nodes + tier-coloured meshes
  const gated = [], tinted = [];
  root.traverse((o) => {
    if (o.userData.minTier) gated.push(o);
    if (o.userData.tierSlot) tinted.push(o);
  });
  const sparks = new Particles('spark', 24), smoke = new Particles('smoke', 16), flash = new Particles('glow', 28);
  root.add(sparks.points, smoke.points, flash.points);
  const offMat = mat('dark');
  const topY = body.position.y;
  const pitchMin = opts.pitchMin ?? -0.35, pitchMax = opts.pitchMax ?? 0.9;
  const R = { nodes: N, t: 0, tier: 1, spin: 0, kick: 0, kickV: 0, fireFlash: 0, firing: false, dead: false, deadT: 0, deployT: 1, hp01: 1, s: null };
  let lastDeploy = -1, tierPulse = 0;

  function applyTier(t) {
    R.tier = t;
    for (const o of gated) o.visible = t >= o.userData.minTier && t <= (o.userData.maxTier ?? 5);
    for (const m of tinted) m.material = R.dead ? offMat : tierMat(m.userData.tierSlot, t);
    lift.scale.setScalar(TIER_SCALE[t - 1]);
  }
  applyTier(1);

  const rig = {
    root, yawNode, pitchNode, muzzles, nodes: N, kind,
    get tier() { return R.tier; },
    setTier(t, animate = true) {
      t = clamp(Math.round(t) || 1, 1, 5);
      if (t === R.tier) return;
      const up = t > R.tier;
      applyTier(t);
      if (animate && up) {
        tierPulse = 1;
        const c = new THREE.Color(TIER_COLORS[t - 1]).multiplyScalar(3);
        for (let k = 0; k < 26; k++) {
          const a = Math.random() * TAU, rr = 0.3 + Math.random() * 0.6;
          flash.emit(Math.cos(a) * rr, 0.2 + Math.random() * (topY + 1), Math.sin(a) * rr, Math.cos(a) * 0.4, 1.5 + Math.random() * 2, Math.sin(a) * 0.4, 0.9 + Math.random() * 0.5, 0.12 + Math.random() * 0.1, c.r, c.g, c.b);
        }
      }
    },
    update(dt, s = {}) {
      R.t += dt; R.s = s;
      const time = s.time ?? R.t;
      R.hp01 = clamp(s.hp01 ?? 1, 0, 1);
      R.firing = !!s.firing;
      const d = clamp(s.deployT ?? 1, 0, 1);
      R.deployT = d;
      const tier = R.tier;
      if (!R.dead) {
        // deploy: drop in, then the head unfolds
        if (d !== lastDeploy || tierPulse > 0 || tier === 5) {
          lastDeploy = d;
          const drop = d < 0.25 ? (1 - d / 0.25) ** 2 * 1.4 : 0;
          const hover = tier === 5 ? (opts.hover ?? 0.24) + Math.sin(time * 1.6) * 0.04 : 0;
          body.position.y = topY + drop + hover;
          const kh = smooth((d - 0.3) / 0.5);
          yawNode.scale.setScalar(lerp(0.55, 1, easeOutBack(kh)) * (1 + tierPulse * 0.12));
        }
        // aim with a servo lag
        let dy = (s.aimYaw || 0) - yawNode.rotation.y; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        yawNode.rotation.y += dy * Math.min(1, dt * (opts.yawSpeed ?? 12));
        const kh = smooth((d - 0.3) / 0.5);
        const p = opts.noPitch ? 0 : clamp(s.aimPitch || 0, pitchMin, pitchMax);
        pitchNode.rotation.x = -lerp(opts.stowPitch ?? -0.5, p, kh) * (opts.noPitch ? 0 : 1);
        R.kickV += (-R.kick * 260 - R.kickV * 22) * dt; R.kick += R.kickV * dt;
        kickNode.position.z = -Math.max(0, R.kick) * (opts.recoil ?? 0.08);
        R.spin += dt * (s.spin ?? (R.firing ? 1 : 0.15)) * 14;
        // generic tier animation
        if (N.radarDish && tier >= 4) N.radarDish.rotation.y += dt * 1.6;
        if (N.mastBeacon) N.mastBeacon.visible = (time % 1.2) < 0.15;
        if (tier === 5 && N.holo) {
          N.holo.rotation.y += dt * 0.7;
          N.holoA.rotation.z += dt * 0.5; N.holoB.rotation.z -= dt * 0.8;
          for (let i = 0; i < 3; i++) { const sh = N['shard' + i]; sh.position.y = 0.2 + Math.sin(time * 2 + i * 2.1) * 0.12; sh.rotation.y += dt * 2; }
          if (N.agRing) N.agRing.scale.setScalar(1 + Math.sin(time * 6) * 0.03);
        }
        if (N.status) N.status.visible = d > 0.85 && (R.hp01 > 0.35 ? (R.firing || Math.sin(time * 3) > -0.6) : Math.sin(time * 10) > 0);
      } else {
        R.deadT += dt;
        const k = easeOut(R.deadT / 0.6);
        body.position.y = lerp(body.position.y, Math.max(0.1, topY * 0.5), Math.min(1, dt * 4));
        lift.rotation.set(0.3 * k, 0, -0.22 * k);
        pitchNode.rotation.x = lerp(pitchNode.rotation.x, 0.6, Math.min(1, dt * 5));
      }
      tierPulse = Math.max(0, tierPulse - dt * 2);
      R.fireFlash = Math.max(0, R.fireFlash - dt * 6);
      tmplHooks.update?.(dt, s, R);
      // damage fx
      const dmg = R.dead ? 1 : 1 - R.hp01;
      const y0 = body.position.y + 0.3;
      if (dmg > 0.55 && Math.random() < dt * (R.dead ? 6 : 3 * dmg)) sparks.burst((Math.random() - 0.5) * 0.4, y0, (Math.random() - 0.5) * 0.4, 5, 2.5);
      if (dmg > 0.7 && Math.random() < dt * 8) smoke.emit((Math.random() - 0.5) * 0.3, y0 + 0.1, (Math.random() - 0.5) * 0.3, 0, 0.6, 0, 2, 0.45, 0.14, 0.13, 0.12);
      sparks.update(dt); smoke.update(dt); flash.update(dt);
    },
    fire() {
      R.kick = 1; R.kickV = 0; R.fireFlash = 1;
      tmplHooks.fire?.(R);
    },
    destroy() {
      if (R.dead) return;
      R.dead = true; R.deadT = 0;
      for (const m of tinted) m.material = offMat;
      sparks.burst(0, body.position.y + 0.4, 0, 16, 4);
      tmplHooks.destroy?.(R);
    },
    dispose() { sparks.dispose(); smoke.dispose(); flash.dispose(); tmplHooks.dispose?.(R); },
  };
  return rig;
}

/**
 * Adds the generic tier kit to an existing rig (the original MG / mortar / tesla sentries).
 * extra(T) may add tier-gated parts to the rig's own nodes (same helpers as towerRig builders).
 * Returns setTier(t, animate) and an update(dt, time) for the kit animation.
 */
export function attachTierKit(rig, key, { radius = 0.7, style = 'tripod', topY = 0.7, extra = null } = {}) {
  const N = nodesOf(rig.root);
  const kit = fromTemplate('tierkit_' + key, () => {
    const root = new THREE.Group();
    const T = makeBuilder(root, {});
    T.topY = topY;
    T.body = kgroup('kbody', root, [0, topY, 0]);
    buildTierKit(T, radius, style);
    return root;
  });
  rig.root.add(kit);
  const KN = nodesOf(kit);
  // per-rig extras: built into a template parented by node name, then re-attached on clone
  let extraRoot = null;
  if (extra) {
    extraRoot = fromTemplate('tierextra_' + key, () => {
      const root = new THREE.Group();
      const T = makeBuilder(root, {});
      extra(T, (name) => { const g = kgroup('@' + name, root); return g; });
      return root;
    });
    // move each '@node' group under the rig's node of that name
    for (const g of [...extraRoot.children]) {
      const target = g.name.startsWith('@') ? N[g.name.slice(1)] : null;
      (target || rig.root).add(g);
    }
  }
  const gated = [], tinted = [];
  rig.root.traverse((c) => { if (c.userData.minTier) gated.push(c); if (c.userData.tierSlot) tinted.push(c); });
  const flash = new Particles('glow', 28);
  rig.root.add(flash.points);
  const offMat = mat('dark');
  let tier = 0, dead = false;
  const holo = KN.holo;
  const st = {
    get tier() { return tier || 1; },
    setTier(t, animate = true) {
      t = clamp(Math.round(t) || 1, 1, 5);
      if (t === tier) return;
      const up = tier && t > tier;
      tier = t;
      for (const o of gated) o.visible = t >= o.userData.minTier && t <= (o.userData.maxTier ?? 5);
      for (const m of tinted) m.material = dead ? offMat : tierMat(m.userData.tierSlot, t);
      if (animate && up) {
        const c = new THREE.Color(TIER_COLORS[t - 1]).multiplyScalar(3);
        for (let k = 0; k < 26; k++) {
          const a = Math.random() * TAU, rr = 0.3 + Math.random() * 0.6;
          flash.emit(Math.cos(a) * rr, 0.2 + Math.random() * 1.5, Math.sin(a) * rr, Math.cos(a) * 0.4, 1.5 + Math.random() * 2, Math.sin(a) * 0.4, 0.9 + Math.random() * 0.5, 0.12 + Math.random() * 0.1, c.r, c.g, c.b);
        }
      }
    },
    update(dt, time) {
      if (KN.radarDish && tier >= 4) KN.radarDish.rotation.y += dt * 1.6;
      if (KN.mastBeacon) KN.mastBeacon.visible = (time % 1.2) < 0.15;
      if (tier === 5 && holo && !dead) {
        holo.rotation.y += dt * 0.7;
        KN.holoA.rotation.z += dt * 0.5; KN.holoB.rotation.z -= dt * 0.8;
        for (let i = 0; i < 3; i++) { const sh = KN['shard' + i]; sh.position.y = 0.2 + Math.sin(time * 2 + i * 2.1) * 0.12; sh.rotation.y += dt * 2; }
      }
      flash.update(dt);
    },
    kill() { dead = true; for (const m of tinted) m.material = offMat; },
    dispose() { flash.dispose(); },
  };
  st.setTier(1, false);
  return st;
}
