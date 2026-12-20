// Tower models: support family (see towerKit.js). Export tower_<model>() factories.
//   stormcoil (stun coil) · arcfence (lightning fence pylon) · stasis (R) · emp (R) · aegis (shield beam)
//   repair (R) · amp (R) · radar (R) · decoy (hologram lure) · extractor (salvage economy)
// (R) = field tower: a ground ring group 'fieldRing' (built at radius 1) is scaled to s.radius each frame and
// shown only while s.active.
import * as THREE from 'three';
import {
  towerRig, TAU, clamp, rbox, box, cyl, sphere, torus, lathe, plate, tube, prism, mesh, sharedGeo, glow, additiveMat, haloSprite, Parts,
} from './towerKit.js';

// ------------------------------------------------------------------ helpers
const UP = new THREE.Vector3(0, 1, 0);
/** Matrix placing a Y-axis primitive centred between a and b, pointing a -> b. */
function along(a, b) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = d.length(); d.normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d);
  const m = new THREE.Matrix4().compose(new THREE.Vector3((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2), q, new THREE.Vector3(1, 1, 1));
  return { m, len };
}
/** Matrix placing a Y-axis primitive at pos with its +Y along dir. */
function facing(pos, dir, spin = 0) {
  const d = new THREE.Vector3(dir[0], dir[1], dir[2]).normalize();
  const q = new THREE.Quaternion().setFromUnitVectors(UP, d);
  if (spin) q.multiply(new THREE.Quaternion().setFromAxisAngle(UP, spin));
  return new THREE.Matrix4().compose(new THREE.Vector3(pos[0], pos[1], pos[2]), q, new THREE.Vector3(1, 1, 1));
}
const beam = (P, slot, a, b, w, d = w) => { const { m, len } = along(a, b); P.add(slot, rbox(w, len, d, Math.min(w, d) * 0.2), { matrix: m }); };
const rod = (P, slot, a, b, r, seg = 8) => { const { m, len } = along(a, b); P.add(slot, cyl(r, r, len, seg), { matrix: m }); };
function helix(r, y0, y1, turns, phase, n = 64) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const t = i / n, a = phase + t * turns * TAU; pts.push([Math.cos(a) * r, y0 + (y1 - y0) * t, Math.sin(a) * r]); }
  return pts;
}
/** Spike from a base point on a circle, leaning outward by tilt. */
function spike(P, slot, a, rr, y, len, tilt, r0, r1, seg = 6) {
  const dx = Math.sin(a), dz = Math.cos(a);
  const dir = [dx * Math.sin(tilt), Math.cos(tilt), dz * Math.sin(tilt)];
  const c = [dx * rr + dir[0] * len / 2, y + dir[1] * len / 2, dz * rr + dir[2] * len / 2];
  P.add(slot, cyl(r1, r0, len, seg), { matrix: facing(c, dir) });
  return [dx * rr + dir[0] * len, y + dir[1] * len, dz * rr + dir[2] * len];
}
function gate(o, opt = {}) {
  const mn = opt.minTier ?? 1, mx = opt.maxTier ?? 5;
  if (mn > 1 || mx < 5) { o.userData.minTier = mn; o.userData.maxTier = mx; }
  return o;
}
/** Merged geometry from a Parts builder (single slot 'x'), for custom materials. */
function merged(fn) { const P = new Parts(1); fn(P); return P.merge().x; }
/** Mesh with a fixed (non-tier) material. */
function fmesh(parent, geo, material, opt = {}) {
  const m = mesh(sharedGeo(geo), material, { p: opt.p, r: opt.r, s: opt.s, shadows: false, name: opt.name || 'fx' });
  if (opt.ro) m.renderOrder = opt.ro;
  gate(m, opt); parent.add(m); return m;
}
const fglow = (key, color, k = 3) => glow('sup_' + key, color, k);
const fadd = (key, color, k = 1.5, opacity = 0.4) => additiveMat('sup_' + key, color, k, { opacity });
function halo(parent, key, color, k, size, opt = {}) {
  const s = haloSprite('sup_' + key, color, k, size);
  if (opt.p) s.position.set(opt.p[0], opt.p[1], opt.p[2]);
  s.name = opt.name || 'halo';
  gate(s, opt); parent.add(s); return s;
}
/** Ground field indicator at radius 1 (scaled to s.radius by ringUpdate): thin edge ring + inner tick ring + faint fill. */
function fieldRing(T, key, color, { fill = 0.035, edge = 0.4 } = {}) {
  const g = T.group(T.base, 'fieldRing', { p: [0, 0.03, 0] });
  const flat = [-Math.PI / 2, 0, 0];
  fmesh(g, new THREE.RingGeometry(0.986, 1, 128, 1), fadd('fr_e_' + key, color, 1.4, edge), { r: flat, name: 'frEdge', ro: 3 });
  // dashed inner ring
  fmesh(g, merged((P) => { for (let i = 0; i < 48; i++) P.add('x', new THREE.RingGeometry(0.95, 0.958, 3, 1, (i / 48) * TAU, TAU / 96)); }), fadd('fr_d_' + key, color, 1.2, edge * 0.55), { r: flat, name: 'frDash', ro: 3 });
  fmesh(g, new THREE.CircleGeometry(0.986, 96), fadd('fr_f_' + key, color, 1, fill), { r: flat, name: 'frFill', ro: 2 });
  return g;
}
/** Shows/scales the field ring; returns whether the field is on. */
function ringUpdate(R, s, def = 3) {
  const g = R.nodes.fieldRing; const on = !!s.active && !R.dead;
  if (g) { g.visible = on; if (on) { const r = s.radius ?? def; g.scale.set(r, 1, r); } }
  return on;
}
function hideDead(R, names) { if (!R.dead) return; for (const n of names) if (R.nodes[n]) R.nodes[n].visible = false; }

// =================================================================== 1. Storm Coil
export function tower_stormcoil() {
  return towerRig('stormcoil', (T) => {
    const Y = T.yaw;
    // housing (rugged, Mk I-IV) / white shell (Mk V)
    T.parts(Y, (P) => {
      P.add('olive', cyl(0.27, 0.32, 0.22, 8), { p: [0, 0.11, 0] });
      P.add('dark', cyl(0.23, 0.27, 0.05, 8), { p: [0, 0.245, 0] });
      for (const sx of [-1, 1]) {
        P.add('olive', rbox(0.12, 0.17, 0.22, 0.02), { p: [sx * 0.31, 0.11, 0] });
        P.add('rubber', tube([[sx * 0.36, 0.06, 0.06], [sx * 0.46, -0.05, 0.12], [sx * 0.5, -0.3, 0.2]], 0.022, 10, 6));
      }
      P.add('hazard', cyl(0.322, 0.322, 0.04, 8), { p: [0, 0.03, 0], uv: 0.25 });
    }, { maxTier: 4 });
    T.parts(Y, (P) => {
      P.add('plate', lathe([[0, 0], [0.34, 0], [0.36, 0.08], [0.3, 0.24], [0.2, 0.28], [0, 0.28]], 20));
      P.add('gunmetal', cyl(0.37, 0.37, 0.04, 20), { p: [0, 0.05, 0] });
    }, { minTier: 5 });
    T.glowMesh(Y, torus(0.355, 0.012, 4, 32), 'accent', { p: [0, 0.1, 0], r: [Math.PI / 2, 0, 0], minTier: 5, name: 'scBand' });
    // Mk II armour shields + paint band
    T.parts(Y, (P) => {
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + TAU / 8; P.add('plate', plate(0.22, 0.2, 0.03, 0.05), { p: [Math.sin(a) * 0.31, 0.12, Math.cos(a) * 0.31], r: [-0.25, a, 0] }); }
      P.add('accentPaint', cyl(0.275, 0.275, 0.03, 8), { p: [0, 0.205, 0] });
    }, { minTier: 2, maxTier: 4 });
    // insulator disc stack + crown + electrodes
    T.parts(Y, (P) => {
      P.add('steel', cyl(0.045, 0.045, 0.98, 10), { p: [0, 0.72, 0] });
      for (let i = 0; i < 9; i++) {
        const y = 0.3 + i * 0.095, k = 1 - i * 0.045;
        P.add('ceramic', cyl(0.165 * k, 0.19 * k, 0.035, 20), { p: [0, y, 0] });
        P.add('gunmetal', cyl(0.105 * k, 0.105 * k, 0.06, 14), { p: [0, y + 0.047, 0] });
      }
      P.add('gunmetal', cyl(0.2, 0.14, 0.08, 16), { p: [0, 1.2, 0] });
      P.add('steel', cyl(0.21, 0.21, 0.02, 16), { p: [0, 1.245, 0] });
      for (let i = 0; i < 6; i++) spike(P, 'steel', (i / 6) * TAU + 0.26, 0.18, 1.24, 0.22, 0.55, 0.022, 0.007);
    });
    T.parts(Y, (P) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + 0.26; P.add('core', sphere(0.022, 8, 6), { p: [Math.sin(a) * (0.18 + 0.115), 1.24 + 0.188, Math.cos(a) * (0.18 + 0.115)] }); } }, { minTier: 3, name: 'scTips' });
    // twin helix coil around the stack (copper; Mk V pure energy)
    T.parts(Y, (P) => { for (const ph of [0, Math.PI]) P.add('copper', tube(helix(0.215, 0.27, 1.16, 3, ph, 96), 0.016, 140, 6)); }, { maxTier: 4 });
    T.parts(Y, (P) => { for (const ph of [0, Math.PI]) P.add('core', tube(helix(0.215, 0.27, 1.16, 3, ph, 96), 0.013, 140, 6)); }, { minTier: 5 });
    // Mk III: glowing bands between the sheds
    T.parts(Y, (P) => { for (let i = 0; i < 8; i += 2) P.add('accent', torus(0.115 * (1 - i * 0.045), 0.012, 4, 20), { p: [0, 0.3 + i * 0.095 + 0.047, 0], r: [Math.PI / 2, 0, 0] }); }, { minTier: 3, name: 'scBands' });
    // twin prongs cradling the orb (Mk I-IV)
    T.parts(Y, (P) => {
      for (const sx of [-1, 1]) {
        P.add('copper', tube([[sx * 0.06, 1.24, 0], [sx * 0.19, 1.34, 0], [sx * 0.22, 1.48, 0], [sx * 0.12, 1.66, 0]], 0.022, 20, 8));
        P.add('ceramic', cyl(0.04, 0.05, 0.06, 10), { p: [sx * 0.08, 1.26, 0] });
        P.add('steel', sphere(0.034, 10, 8), { p: [sx * 0.115, 1.67, 0] });
      }
    }, { maxTier: 4 });
    // Mk IV: capacitor pods + collector ring
    T.parts(Y, (P) => {
      for (const sx of [-1, 1]) {
        P.add('gunmetal', cyl(0.075, 0.075, 0.48, 12), { p: [sx * 0.44, 0.3, -0.05] });
        P.add('steel', cyl(0.05, 0.03, 0.08, 10), { p: [sx * 0.44, 0.58, -0.05] });
        P.add('gunmetal', box(0.1, 0.06, 0.06), { p: [sx * 0.37, 0.2, -0.05] });
      }
      P.add('steel', torus(0.3, 0.016, 6, 32), { p: [0, 0.78, 0], r: [Math.PI / 2, 0, 0] });
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; rod(P, 'steel', [Math.sin(a) * 0.1, 0.78, Math.cos(a) * 0.1], [Math.sin(a) * 0.3, 0.78, Math.cos(a) * 0.3], 0.01); }
    }, { minTier: 4 });
    T.parts(Y, (P) => { for (const sx of [-1, 1]) for (const y of [0.18, 0.3, 0.42]) P.add('accent', cyl(0.078, 0.078, 0.018, 12), { p: [sx * 0.44, y, -0.05] }); }, { minTier: 4, name: 'scPodGlow' });
    // Mk V: floating plate fins + orbiting arcs around the orb
    const fins = T.group(Y, 'scFins', { minTier: 5 });
    T.parts(fins, (P) => {
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + Math.PI / 3; P.add('plate', prism([[0, 0], [0.1, 0.06], [0.08, 0.4], [0, 0.48]], 0.03, 0.008), { p: [Math.sin(a) * 0.3, 0.42, Math.cos(a) * 0.29], r: [0, a - Math.PI / 2, 0] }); }
    });
    const orb = T.group(Y, 'scOrb', { p: [0, 1.48, 0] });
    T.glowMesh(orb, sphere(0.095, 20, 14), 'core', { name: 'scOrbCore' });
    fmesh(orb, sphere(0.15, 16, 12), fadd('scShell', 0x7fc8ff, 1.3, 0.22), { name: 'scShell', ro: 4 });
    halo(orb, 'scHalo', 0x8fd0ff, 0.6, 0.75, { name: 'scHalo' });
    const arcs = T.group(orb, 'scArcs', { minTier: 5 });
    T.parts(arcs, (P) => { for (const k of [0, 1]) P.add('plate', torus(0.24, 0.022, 6, 24, 2.0), { r: [0, k * Math.PI, 0.55 + k * Math.PI] }); });
    T.parts(arcs, (P) => { for (const k of [0, 1]) P.add('core', torus(0.205, 0.008, 4, 24, 2.0), { r: [0, k * Math.PI, 0.55 + k * Math.PI] }); });
    T.muzzle(orb, [0, 0, 0]);
    return {
      update(dt, s, R) {
        const N = R.nodes, t = s.time ?? R.t, f = R.fireFlash;
        N.scOrb.position.y = 1.48 + Math.sin(t * 2.2) * 0.025 + (R.tier === 5 ? 0.06 : 0);
        N.scOrbCore.scale.setScalar(1 + f * 0.5 + Math.sin(t * 23) * 0.04);
        N.scShell.scale.setScalar(1 + f * 1.1 + Math.sin(t * 7.3) * 0.08);
        N.scShell.visible = !R.dead && (R.firing || Math.sin(t * 31) * Math.sin(t * 5.7) > -0.4);
        N.scHalo.scale.setScalar(0.75 * (1 + f * 1.8 + Math.sin(t * 13) * 0.08));
        N.scHalo.visible = !R.dead;
        N.scArcs.rotation.y += dt * (R.firing ? 6 : 1.6);
        N.scFins.position.y = Math.sin(t * 1.7) * 0.03;
      },
    };
  }, { base: 'tripod', radius: 0.62, noPitch: true, recoil: 0, yawSpeed: 2 });
}

// =================================================================== 2. Arc Fence
export function tower_arcfence() {
  return towerRig('arcfence', (T) => {
    const B = T.body, Y = T.yaw;
    // post + insulator sheds
    T.parts(B, (P) => {
      P.add('gunmetal', cyl(0.19, 0.24, 0.14, 8), { p: [0, 0.07, 0] });
      P.add('steel', cyl(0.045, 0.045, 0.36, 10), { p: [0, 1.08, 0] });
      for (let i = 0; i < 7; i++) P.add('ceramic', cyl(0.075, 0.165 - i * 0.005, 0.04, 18), { p: [0, 0.3 + i * 0.085, 0] });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; P.add('steel', cyl(0.018, 0.018, 0.03, 6), { p: [Math.sin(a) * 0.2, 0.15, Math.cos(a) * 0.2] }); }
      P.add('hazard', cyl(0.198, 0.198, 0.04, 8), { p: [0, 0.03, 0], uv: 0.25 });
    });
    T.parts(B, (P) => { P.add('olive', cyl(0.065, 0.09, 0.9, 10), { p: [0, 0.55, 0] }); P.add('olive', rbox(0.12, 0.2, 0.12, 0.02), { p: [0, 0.22, 0] }); }, { maxTier: 4 });
    T.parts(B, (P) => { P.add('plate', cyl(0.075, 0.1, 0.9, 12), { p: [0, 0.55, 0] }); P.add('plate', lathe([[0.1, 0], [0.16, 0.04], [0.14, 0.2], [0.09, 0.26]], 12), { p: [0, 0.06, 0] }); }, { minTier: 5 });
    // Mk II armour collar + light strip
    T.parts(B, (P) => {
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; P.add('plate', plate(0.17, 0.2, 0.025, 0.04), { p: [Math.sin(a) * 0.235, 0.11, Math.cos(a) * 0.235], r: [-0.12, a, 0] }); }
      P.add('accentPaint', cyl(0.08, 0.08, 0.04, 10), { p: [0, 0.2, 0] });
    }, { minTier: 2 });
    T.parts(B, (P) => { for (const a of [0, Math.PI]) P.add('accent', box(0.012, 0.11, 0.008), { p: [Math.sin(a) * 0.065, 0.22, Math.cos(a) * 0.065], r: [0, a, 0] }); }, { minTier: 2, name: 'afStrip' });
    // Mk III: energy bands between the sheds
    T.parts(B, (P) => { for (let i = 0; i < 6; i++) P.add('accent', torus(0.078, 0.012, 4, 16), { p: [0, 0.342 + i * 0.085, 0], r: [Math.PI / 2, 0, 0] }); }, { minTier: 3, name: 'afBands' });
    // Mk IV: cross-arm with hanging insulator strings + junction box
    T.parts(B, (P) => {
      P.add('gunmetal', rbox(0.72, 0.06, 0.08, 0.015), { p: [0, 0.95, 0] });
      for (const sx of [-1, 1]) {
        rod(P, 'steel', [0, 0.82, 0], [sx * 0.3, 0.94, 0], 0.012);
        for (let k = 0; k < 3; k++) P.add('ceramic', cyl(0.025, 0.05, 0.03, 12), { p: [sx * 0.33, 0.88 - k * 0.045, 0] });
        P.add('steel', cyl(0.008, 0.008, 0.15, 6), { p: [sx * 0.33, 0.85, 0] });
      }
      P.add('dark', rbox(0.12, 0.16, 0.08, 0.015), { p: [0, 0.45, 0.1] });
    }, { minTier: 4 });
    T.parts(B, (P) => { for (const sx of [-1, 1]) P.add('core', sphere(0.025, 8, 6), { p: [sx * 0.33, 0.77, 0] }); P.add('accent', box(0.06, 0.02, 0.01), { p: [0, 0.48, 0.142] }); }, { minTier: 4, name: 'afArmGlow' });
    // forked tip on the yaw node (Mk I-IV)
    T.parts(Y, (P) => {
      P.add('gunmetal', rbox(0.26, 0.08, 0.12, 0.015), { p: [0, 1.27, 0] });
      for (const sx of [-1, 1]) {
        P.add('steel', tube([[sx * 0.08, 1.28, 0], [sx * 0.2, 1.36, 0], [sx * 0.23, 1.5, 0], [sx * 0.21, 1.66, 0]], 0.026, 16, 8));
        P.add('ceramic', cyl(0.03, 0.04, 0.05, 10), { p: [sx * 0.09, 1.3, 0] });
      }
      P.add('steel', cyl(0.02, 0.03, 0.18, 8), { p: [0, 1.38, 0] });
    }, { maxTier: 4 });
    T.parts(Y, (P) => { for (const sx of [-1, 1]) P.add('core', sphere(0.04, 10, 8), { p: [sx * 0.21, 1.675, 0] }); P.add('core', sphere(0.028, 8, 6), { p: [0, 1.48, 0] }); }, { maxTier: 4, name: 'afTips' });
    // Mk III: outer tines -> trident fork
    T.parts(Y, (P) => {
      for (const sx of [-1, 1]) {
        P.add('steel', tube([[sx * 0.1, 1.28, 0], [sx * 0.26, 1.33, 0], [sx * 0.31, 1.45, 0]], 0.014, 12, 6));
        P.add('copper', torus(0.03, 0.01, 6, 12), { p: [sx * 0.2, 1.44, 0], r: [Math.PI / 2, 0, 0] });
        P.add('copper', torus(0.03, 0.01, 6, 12), { p: [sx * 0.2, 1.5, 0], r: [Math.PI / 2, 0, 0] });
      }
    }, { minTier: 3, maxTier: 4 });
    T.parts(Y, (P) => { for (const sx of [-1, 1]) P.add('core', sphere(0.024, 8, 6), { p: [sx * 0.315, 1.46, 0] }); }, { minTier: 3, maxTier: 4, name: 'afTips2' });
    // Mk V: post cap emitter + floating electrode ring
    T.parts(Y, (P) => {
      P.add('plate', lathe([[0.03, 0], [0.12, 0.02], [0.13, 0.06], [0.06, 0.12], [0.02, 0.12]], 16), { p: [0, 1.24, 0] });
    }, { minTier: 5 });
    T.glowMesh(Y, cyl(0.03, 0.0, 0.1, 10), 'core', { p: [0, 1.41, 0], minTier: 5, name: 'afCone' });
    const ring = T.group(Y, 'afRing', { minTier: 5, p: [0, 1.62, 0] });
    T.parts(ring, (P) => {
      P.add('plate', torus(0.2, 0.026, 8, 36));
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; P.add('gunmetal', rbox(0.07, 0.07, 0.08, 0.015), { p: [Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0], r: [0, 0, a] }); }
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + TAU / 8; rod(P, 'steel', [Math.cos(a) * 0.19, Math.sin(a) * 0.19, 0], [Math.cos(a) * 0.12, Math.sin(a) * 0.12, 0], 0.01); }
    });
    T.glowMesh(ring, torus(0.2, 0.01, 4, 36), 'core', { p: [0, 0, 0.03], name: 'afRingGlow' });
    T.glowMesh(ring, torus(0.2, 0.01, 4, 36), 'core', { p: [0, 0, -0.03], name: 'afRingGlowB' });
    const ring2 = T.group(Y, 'afRing2', { minTier: 5, p: [0, 1.62, 0] });
    T.glowMesh(ring2, torus(0.29, 0.008, 4, 40), 'accent', { name: 'afRing2G' });
    halo(Y, 'afHalo', 0x9fd8ff, 0.45, 0.5, { p: [0, 1.62, 0], minTier: 5, name: 'afHalo' });
    halo(Y, 'afHaloT', 0x9fd8ff, 0.4, 0.35, { p: [0, 1.5, 0], maxTier: 4, name: 'afHaloT' });
    T.muzzle(Y, [0, 1.56, 0]);
    return {
      update(dt, s, R) {
        const N = R.nodes, t = s.time ?? R.t;
        N.afRing.rotation.z += dt * (R.firing ? 4 : 1.2);
        N.afRing.position.y = 1.62 + Math.sin(t * 1.8) * 0.03;
        N.afRing2.rotation.y += dt * 0.9; N.afRing2.rotation.x = 0.4 + Math.sin(t * 0.7) * 0.2;
        N.afRing2.position.y = N.afRing.position.y;
        const fl = 0.85 + Math.sin(t * 29) * 0.15 + R.fireFlash;
        N.afHalo.scale.setScalar(0.5 * fl); N.afHaloT.scale.setScalar(0.35 * fl);
        hideDead(R, ['afHalo', 'afHaloT']);
      },
    };
  }, { base: 'pylon', radius: 0.5, noPitch: true, recoil: 0, yawSpeed: 4 });
}

// =================================================================== 3. Stasis Field (R)
const STASIS = 0x9a7dff, STASIS_CY = 0x6ff0ff;
export function tower_stasis() {
  return towerRig('stasis', (T) => {
    const B = T.body;
    fieldRing(T, 'stasis', STASIS, { fill: 0.04 });
    T.parts(B, (P) => {
      P.add('olive', lathe([[0, 0], [0.48, 0], [0.52, 0.06], [0.52, 0.16], [0.44, 0.27], [0.3, 0.33], [0.18, 0.35], [0, 0.35]], 12));
      P.add('dark', cyl(0.53, 0.53, 0.03, 12), { p: [0, 0.11, 0] });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU + TAU / 12; P.add('gunmetal', rbox(0.12, 0.1, 0.06, 0.015), { p: [Math.sin(a) * 0.51, 0.06, Math.cos(a) * 0.51], r: [0, a, 0] }); }
    }, { maxTier: 4 });
    T.parts(B, (P) => {
      P.add('plate', lathe([[0, 0], [0.5, 0], [0.55, 0.05], [0.5, 0.2], [0.36, 0.3], [0.2, 0.36], [0, 0.36]], 32));
      P.add('gunmetal', cyl(0.56, 0.56, 0.04, 32), { p: [0, 0.04, 0] });
    }, { minTier: 5 });
    // emitter pedestal + cup
    T.parts(B, (P) => {
      P.add('gunmetal', cyl(0.11, 0.17, 0.22, 16), { p: [0, 0.45, 0] });
      P.add('steel', lathe([[0.06, 0], [0.15, 0.04], [0.2, 0.1], [0.19, 0.11], [0.13, 0.06], [0.05, 0.03]], 20), { p: [0, 0.55, 0] });
      // gimbal yoke posts
      for (const sx of [-1, 1]) {
        beam(P, 'gunmetal', [sx * 0.5, 0.12, 0], [sx * 0.66, 0.3, 0], 0.08, 0.12);
        beam(P, 'gunmetal', [sx * 0.66, 0.28, 0], [sx * 0.66, 0.92, 0], 0.07, 0.1);
        P.add('steel', cyl(0.05, 0.05, 0.1, 12), { p: [sx * 0.62, 0.86, 0], r: [0, 0, Math.PI / 2] });
      }
    });
    // vanes (Mk II+)
    T.parts(B, (P) => {
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + TAU / 8; P.add('plate', prism([[0, 0], [0.16, 0], [0.12, 0.3], [0.02, 0.34]], 0.04, 0.01), { p: [Math.sin(a) * 0.36, 0.25, Math.cos(a) * 0.36], r: [0, a - Math.PI / 2, 0] }); }
    }, { minTier: 2 });
    T.parts(B, (P) => { for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + TAU / 8; P.add('accent', box(0.012, 0.22, 0.045), { p: [Math.sin(a) * 0.43, 0.39, Math.cos(a) * 0.43], r: [0, a, -0.25 * 0] }); } }, { minTier: 2, name: 'stVaneGlow' });
    // Mk IV sensor pods on the rim
    T.parts(B, (P) => { for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; P.add('gunmetal', cyl(0.06, 0.07, 0.14, 12), { p: [Math.sin(a) * 0.4, 0.38, Math.cos(a) * 0.4] }); P.add('dark', sphere(0.05, 10, 8), { p: [Math.sin(a) * 0.4, 0.45, Math.cos(a) * 0.4] }); } }, { minTier: 4 });
    // time-field core
    const core = T.group(B, 'stCore', { p: [0, 0.86, 0] });
    fmesh(core, sphere(0.11, 20, 14), fglow('stCoreIn', STASIS, 3.4), { name: 'stCoreIn' });
    fmesh(core, sphere(0.16, 20, 14), fadd('stShell', STASIS_CY, 1.2, 0.3), { name: 'stShell', ro: 4 });
    halo(core, 'stHalo', 0xa88cff, 0.7, 0.9, { name: 'stHalo' });
    // gyroscope rings
    const gA = T.group(core, 'gyroA'); gA.rotation.set(0.9, 0.3, 0);
    T.parts(gA, (P) => { P.add('steel', torus(0.3, 0.03, 8, 40), { s: [1, 1, 1.6] }); for (const sx of [-1, 1]) P.add('gunmetal', cyl(0.035, 0.035, 0.08, 8), { p: [sx * 0.32, 0, 0], r: [0, 0, Math.PI / 2] }); });
    T.parts(gA, (P) => { for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; P.add('accent', box(0.03, 0.02, 0.1), { p: [Math.cos(a) * 0.3, Math.sin(a) * 0.3, 0], r: [0, 0, a] }); } }, { name: 'gyroAG' });
    const gB = T.group(core, 'gyroB', { minTier: 3 }); gB.rotation.set(0.3, 0, 0.6);
    T.parts(gB, (P) => { P.add('gunmetal', torus(0.42, 0.03, 8, 48), { s: [1, 1, 1.8] }); for (const sy of [-1, 1]) P.add('gunmetal', cyl(0.035, 0.035, 0.08, 8), { p: [0, sy * 0.44, 0] }); });
    T.glowMesh(gB, torus(0.42, 0.036, 4, 48, TAU), 'accent', { s: [1, 1, 0.5], name: 'gyroBG' });
    const gC = T.group(core, 'gyroC', { minTier: 5 });
    T.parts(gC, (P) => { P.add('plate', torus(0.54, 0.034, 8, 56), { s: [1, 1, 2] }); });
    T.glowMesh(gC, torus(0.54, 0.04, 4, 56), 'core', { s: [1, 1, 0.6], name: 'gyroCG' });
    // Mk V time crystals
    const cr = T.group(B, 'stCrystals', { minTier: 5, p: [0, 0.86, 0] });
    fmesh(cr, merged((P) => { for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; P.add('x', new THREE.OctahedronGeometry(0.05, 0), { p: [Math.sin(a) * 0.74, Math.sin(i * 2.3) * 0.1, Math.cos(a) * 0.74], s: [0.6, 1.8, 0.6] }); } }), fglow('stCrys', STASIS, 2.6), { name: 'stCrysM' });
    return {
      update(dt, s, R) {
        const N = R.nodes, t = s.time ?? R.t;
        const on = ringUpdate(R, s);
        const sp = on ? 1 : 0.35;
        N.gyroA.rotation.x += dt * 1.4 * sp; N.gyroA.rotation.y += dt * 0.5 * sp;
        N.gyroB.rotation.z += dt * 0.9 * sp; N.gyroB.rotation.y -= dt * 0.6 * sp;
        N.gyroC.rotation.x -= dt * 0.5 * sp; N.gyroC.rotation.z += dt * 0.35 * sp;
        const pulse = on ? 1 + Math.sin(t * 4.5) * 0.14 : 0.8;
        N.stCoreIn.scale.setScalar(pulse);
        N.stShell.scale.setScalar(on ? 1 + ((t * 0.9) % 1) * 0.5 : 0.85);
        N.stHalo.scale.setScalar(0.9 * pulse * (on ? 1 : 0.6));
        N.stCrystals.rotation.y -= dt * 0.4;
        N.stCrystals.position.y = 0.86 + Math.sin(t * 1.3) * 0.04;
        hideDead(R, ['stCoreIn', 'stShell', 'stHalo', 'stCrysM']);
      },
    };
  }, { base: 'plinth', radius: 0.7, noPitch: true, recoil: 0, yawSpeed: 0 });
}

// =================================================================== 4. EMP Pylon (R)
export function tower_emp() {
  return towerRig('emp', (T) => {
    const B = T.body;
    fieldRing(T, 'emp', 0x7fd0ff, { fill: 0.03 });
    const shock = T.group(T.base, 'empShock', { p: [0, 0.05, 0] });
    fmesh(shock, new THREE.RingGeometry(0.9, 1, 96, 1), fadd('empShock', 0x9fe0ff, 2, 0.5), { r: [-Math.PI / 2, 0, 0], name: 'empShockM', ro: 3 });
    // capacitor bank housing
    T.parts(B, (P) => {
      P.add('olive', rbox(0.44, 0.46, 0.44, 0.04), { p: [0, 0.23, 0] });
      P.add('dark', rbox(0.46, 0.06, 0.46, 0.02), { p: [0, 0.4, 0] });
      for (const sz of [-1, 1]) P.add('hazard', box(0.3, 0.05, 0.01), { p: [0, 0.1, sz * 0.222], uv: 0.25 });
      for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) P.add('dark', box(0.01, 0.03, 0.26), { p: [sx * 0.222, 0.18 + k * 0.06, 0] });
    }, { maxTier: 4 });
    T.parts(B, (P) => {
      P.add('plate', rbox(0.46, 0.48, 0.46, 0.08), { p: [0, 0.24, 0] });
      P.add('gunmetal', rbox(0.48, 0.05, 0.48, 0.02), { p: [0, 0.07, 0] });
    }, { minTier: 5 });
    T.parts(B, (P) => { for (const sx of [-1, 1]) P.add('accentPaint', box(0.012, 0.3, 0.12), { p: [sx * 0.227, 0.25, 0] }); }, { minTier: 2 });
    // capacitor cages: 2 front (all tiers), 2 back (Mk III+)
    const cage = (P, list) => {
      for (const [x, z] of list) {
        P.add('steel', cyl(0.085, 0.085, 0.05, 14), { p: [x, 0.03, z] });
        P.add('steel', cyl(0.085, 0.07, 0.05, 14), { p: [x, 0.56, z] });
        P.add('dark', cyl(0.045, 0.045, 0.5, 10), { p: [x, 0.3, z] });
        for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; P.add('gunmetal', cyl(0.009, 0.009, 0.5, 5), { p: [x + Math.sin(a) * 0.075, 0.3, z + Math.cos(a) * 0.075] }); }
        P.add('copper', cyl(0.02, 0.02, 0.06, 8), { p: [x, 0.61, z] });
      }
    };
    const FR = [[-0.29, 0.29], [0.29, 0.29]], BK = [[-0.29, -0.29], [0.29, -0.29]];
    T.parts(B, (P) => cage(P, FR));
    T.parts(B, (P) => cage(P, BK), { minTier: 3 });
    const fA = T.group(B, 'empFillA', { p: [0, 0.055, 0] });
    T.parts(fA, (P) => { for (const [x, z] of FR) P.add('core', cyl(0.052, 0.052, 0.49, 10), { p: [x, 0.245, z] }); });
    const fB = T.group(B, 'empFillB', { p: [0, 0.055, 0], minTier: 3 });
    T.parts(fB, (P) => { for (const [x, z] of BK) P.add('core', cyl(0.052, 0.052, 0.49, 10), { p: [x, 0.245, z] }); });
    // neck + dish + coil spike
    T.parts(B, (P) => {
      P.add('gunmetal', cyl(0.11, 0.16, 0.2, 12), { p: [0, 0.56, 0] });
      P.add('steel', cyl(0.03, 0.04, 0.55, 10), { p: [0, 0.92, 0] });
      for (let k = 0; k < 5; k++) P.add('copper', torus(0.085 - k * 0.01, 0.024, 8, 20), { p: [0, 0.74 + k * 0.06, 0], r: [Math.PI / 2, 0, 0] });
      P.add('ceramic', cyl(0.05, 0.07, 0.05, 12), { p: [0, 0.69, 0] });
    });
    const dishPts = [[0.07, 0], [0.24, 0.05], [0.44, 0.16], [0.52, 0.25], [0.5, 0.26], [0.42, 0.185], [0.23, 0.08], [0.06, 0.03]];
    T.parts(B, (P) => { P.add('gunmetal', lathe(dishPts, 28), { p: [0, 0.64, 0] }); for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; beam(P, 'steel', [Math.sin(a) * 0.12, 0.66, Math.cos(a) * 0.12], [Math.sin(a) * 0.46, 0.8, Math.cos(a) * 0.46], 0.025, 0.02); } }, { maxTier: 4 });
    T.parts(B, (P) => { P.add('plate', lathe(dishPts, 36), { p: [0, 0.64, 0] }); }, { minTier: 5 });
    T.glowMesh(B, torus(0.51, 0.014, 4, 48), 'accent', { p: [0, 0.895, 0], r: [Math.PI / 2, 0, 0], minTier: 3, name: 'empRim' });
    T.glowMesh(B, sphere(0.06, 16, 12), 'core', { p: [0, 1.22, 0], name: 'empTip' });
    fmesh(B, new THREE.CircleGeometry(0.44, 40), fadd('empFlash', 0xbfe8ff, 2.5, 0.8), { p: [0, 0.83, 0], r: [-Math.PI / 2, 0, 0], name: 'empFlash', ro: 4 });
    halo(B, 'empHalo', 0x9fd8ff, 0.6, 0.5, { p: [0, 1.22, 0], name: 'empHalo' });
    // Mk IV: struts over the dish + side pods
    T.parts(B, (P) => {
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + 0.5; rod(P, 'gunmetal', [Math.sin(a) * 0.5, 0.89, Math.cos(a) * 0.5], [Math.sin(a) * 0.05, 1.16, Math.cos(a) * 0.05], 0.014); P.add('ceramic', cyl(0.025, 0.035, 0.06, 10), { p: [Math.sin(a) * 0.5, 0.91, Math.cos(a) * 0.5] }); }
      for (const sx of [-1, 1]) { P.add('gunmetal', rbox(0.1, 0.26, 0.18, 0.02), { p: [sx * 0.28, 0.22, 0] }); P.add('copper', cyl(0.03, 0.03, 0.2, 8), { p: [sx * 0.34, 0.22, 0] }); }
    }, { minTier: 4 });
    // Mk V: floating coil rings above the dish
    const fl = T.group(B, 'empFloat', { minTier: 5, p: [0, 1.38, 0] });
    T.parts(fl, (P) => { for (let k = 0; k < 3; k++) P.add('core', torus(0.22 - k * 0.06, 0.012, 4, 36), { p: [0, k * 0.1, 0], r: [Math.PI / 2, 0, 0] }); });
    T.parts(fl, (P) => { for (let k = 0; k < 3; k++) P.add('plate', torus(0.22 - k * 0.06, 0.024, 6, 36), { p: [0, k * 0.1 - 0.02, 0], r: [Math.PI / 2, 0, 0] }); });
    T.muzzle(B, [0, 1.22, 0]);
    return {
      update(dt, s, R) {
        const N = R.nodes, t = s.time ?? R.t;
        ringUpdate(R, s);
        const ch = clamp(s.charge ?? 0.65, 0, 1);
        const fy = Math.max(0.02, ch);
        N.empFillA.scale.y = fy; N.empFillB.scale.y = fy;
        N.empTip.scale.setScalar(0.6 + ch * 0.6 + R.fireFlash * 1.5 + (ch > 0.98 ? Math.sin(t * 30) * 0.15 : 0));
        N.empHalo.scale.setScalar(0.5 * (0.5 + ch + R.fireFlash * 3));
        N.empFlash.visible = R.fireFlash > 0.03 && !R.dead;
        N.empFlash.scale.setScalar(0.6 + R.fireFlash * 0.4);
        N.empFloat.rotation.y += dt * (0.6 + ch * 3);
        N.empFloat.position.y = 1.38 + Math.sin(t * 1.6) * 0.04;
        // discharge shock wave
        R.empShockT = (R.empShockT ?? 9) + dt;
        const k = R.empShockT / 0.55, sh = N.empShock;
        sh.visible = k < 1 && !R.dead;
        if (sh.visible) { const r = 0.4 + (s.radius ?? 3) * Math.sqrt(k); sh.scale.set(r, 1, r); }
        hideDead(R, ['empHalo', 'empFlash']);
      },
      fire(R) { R.empShockT = 0; },
    };
  }, { base: 'pylon', radius: 0.6, noPitch: true, recoil: 0, yawSpeed: 0 });
}

// =================================================================== 5. Aegis Projector
const AEGIS = 0x7fdcff;
export function tower_aegis() {
  return towerRig('aegis', (T) => {
    const Y = T.yaw;
    // turntable + yoke
    T.parts(Y, (P) => {
      P.add('gunmetal', cyl(0.3, 0.34, 0.1, 20), { p: [0, 0.05, 0] });
      P.add('steel', cyl(0.06, 0.06, 0.62, 10), { p: [0, 0.5, 0], r: [0, 0, Math.PI / 2] });
      P.add('dark', rbox(0.2, 0.16, 0.18, 0.02), { p: [0, 0.18, -0.18] });
    });
    const yoke = [[-0.15, 0], [0.15, 0], [0.09, 0.48], [-0.09, 0.5]];
    T.parts(Y, (P) => { for (const sx of [-1, 1]) P.add('olive', prism(yoke, 0.07, 0.012), { p: [sx * 0.3, 0.08, 0], r: [0, Math.PI / 2, 0] }); }, { maxTier: 4 });
    T.parts(Y, (P) => { for (const sx of [-1, 1]) P.add('plate', prism(yoke, 0.08, 0.02), { p: [sx * 0.3, 0.08, 0], r: [0, Math.PI / 2, 0] }); }, { minTier: 5 });
    T.parts(Y, (P) => { for (const sx of [-1, 1]) P.add('accent', box(0.012, 0.2, 0.03), { p: [sx * 0.345, 0.3, 0.06] }); }, { minTier: 2, name: 'aeYokeGlow' });
    T.pitch.position.y = 0.5;
    const K = T.kick;
    // projector drum
    T.parts(K, (P) => {
      P.add('olive', cyl(0.2, 0.235, 0.42, 6), { p: [0, 0, -0.02], r: [Math.PI / 2, 0, 0] });
      P.add('dark', rbox(0.22, 0.2, 0.16, 0.03), { p: [0, 0, -0.28] });
    }, { maxTier: 4 });
    T.parts(K, (P) => {
      P.add('plate', cyl(0.21, 0.25, 0.44, 6), { p: [0, 0, -0.02], r: [Math.PI / 2, 0, 0] });
      P.add('plate', rbox(0.2, 0.18, 0.2, 0.06), { p: [0, 0, -0.3] });
    }, { minTier: 5 });
    T.parts(K, (P) => {
      P.add('gunmetal', cyl(0.225, 0.2, 0.08, 24), { p: [0, 0, 0.22], r: [Math.PI / 2, 0, 0] });
      P.add('glass', cyl(0.17, 0.17, 0.03, 24), { p: [0, 0, 0.255], r: [Math.PI / 2, 0, 0] });
      P.add('steel', torus(0.21, 0.02, 6, 24), { p: [0, 0, 0.26] });
    });
    T.glowMesh(K, torus(0.18, 0.013, 4, 32), 'accent', { p: [0, 0, 0.272], name: 'aeLensRing' });
    T.glowMesh(K, cyl(0.075, 0.075, 0.01, 20), 'core', { p: [0, 0, 0.272], r: [Math.PI / 2, 0, 0], name: 'aeLens' });
    halo(K, 'aeHalo', AEGIS, 0.5, 0.5, { p: [0, 0, 0.3], name: 'aeHalo' });
    // Mk II plate cheeks
    T.parts(K, (P) => { for (const sx of [-1, 1]) P.add('plate', plate(0.32, 0.22, 0.03, 0.05), { p: [sx * 0.22, 0, -0.04], r: [0, sx * Math.PI / 2, 0] }); P.add('plate', plate(0.3, 0.3, 0.03, 0.06), { p: [0, 0.2, -0.05], r: [Math.PI / 2, 0, 0] }); }, { minTier: 2, maxTier: 4 });
    // hexagonal emitter petals around the lens (3 at Mk II, 6 at Mk III+)
    const petal = (P, slot, a, rr, sz, d, dz = 0) => {
      const tilt = 0.45, n = [Math.cos(a) * Math.sin(tilt), Math.sin(a) * Math.sin(tilt), Math.cos(tilt)];
      P.add(slot, cyl(sz, sz, d, 6), { matrix: facing([Math.cos(a) * rr + n[0] * dz, Math.sin(a) * rr + n[1] * dz, 0.17 + n[2] * dz], n, Math.PI / 6) });
    };
    const PET = [0, 1, 2, 3, 4, 5].map((i) => (i / 6) * TAU + Math.PI / 2);
    T.parts(K, (P) => { for (let i = 0; i < 6; i += 2) { petal(P, 'gunmetal', PET[i], 0.3, 0.1, 0.03); petal(P, 'accentPaint', PET[i], 0.3, 0.075, 0.012, 0.02); } }, { minTier: 2 });
    T.parts(K, (P) => { for (let i = 1; i < 6; i += 2) { petal(P, 'gunmetal', PET[i], 0.3, 0.1, 0.03); petal(P, 'accentPaint', PET[i], 0.3, 0.075, 0.012, 0.02); } }, { minTier: 3 });
    T.parts(K, (P) => { for (let i = 0; i < 6; i++) petal(P, 'accent', PET[i], 0.3, 0.035, 0.01, 0.03); }, { minTier: 3, name: 'aePetalGlow' });
    // Mk I: simple sun hood
    T.parts(K, (P) => { P.add('olive', cyl(0.25, 0.23, 0.1, 6, true), { p: [0, 0, 0.3], r: [Math.PI / 2, 0, 0] }); }, { maxTier: 1 });
    // Mk IV: sensor pods + rear capacitor coils
    T.parts(K, (P) => {
      for (const sx of [-1, 1]) { P.add('gunmetal', cyl(0.05, 0.05, 0.3, 12), { p: [sx * 0.29, -0.12, 0.02], r: [Math.PI / 2, 0, 0] }); P.add('glass', cyl(0.035, 0.035, 0.01, 12), { p: [sx * 0.29, -0.12, 0.175], r: [Math.PI / 2, 0, 0] }); }
      for (let k = 0; k < 3; k++) P.add('copper', torus(0.08, 0.02, 6, 16), { p: [0, 0.13, -0.18 + k * 0.06] });
    }, { minTier: 4 });
    // Mk V: orbiting hex shield panels
    const orbit = T.group(Y, 'aeOrbit', { minTier: 5, p: [0, 0.5, 0] });
    const PAN = [0, 1, 2, 3].map((i) => (i / 4) * TAU + TAU / 8);
    T.parts(orbit, (P) => { for (const a of PAN) P.add('plate', torus(0.17, 0.018, 4, 6), { matrix: new THREE.Matrix4().compose(new THREE.Vector3(Math.sin(a) * 0.66, 0, Math.cos(a) * 0.66), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, Math.PI / 6)), new THREE.Vector3(1, 1.25, 1)) }); });
    fmesh(orbit, merged((P) => { for (const a of PAN) P.add('x', new THREE.CircleGeometry(0.165, 6), { matrix: new THREE.Matrix4().compose(new THREE.Vector3(Math.sin(a) * 0.66, 0, Math.cos(a) * 0.66), new THREE.Quaternion().setFromEuler(new THREE.Euler(0, a, Math.PI / 6)), new THREE.Vector3(1, 1.25, 1)) }); }), fadd('aeShield', AEGIS, 1.3, 0.28), { name: 'aeShield', ro: 4 });
    T.muzzle(K, [0, 0, 0.3]);
    return {
      update(dt, s, R) {
        const N = R.nodes, t = s.time ?? R.t;
        N.aeOrbit.rotation.y += dt * 0.6;
        N.aeOrbit.position.y = 0.5 + Math.sin(t * 1.4) * 0.05;
        N.aeHalo.scale.setScalar(0.5 * (1 + Math.sin(t * 9) * 0.1 + (R.firing ? 0.5 : 0) + R.fireFlash));
        hideDead(R, ['aeHalo', 'aeShield']);
      },
    };
  }, { base: 'plinth', radius: 0.62, pitchY: 0.5, recoil: 0.02, pitchMin: -0.4, pitchMax: 0.7 });
}

// =================================================================== 6. Field Repair Station (R)
const MED = 0x46ff7a;
export function tower_repair() {
  return towerRig('repair', (T) => {
    const B = T.body;
    fieldRing(T, 'repair', MED, { fill: 0.035 });
    // housing + column
    T.parts(B, (P) => {
      P.add('olive', rbox(0.62, 0.32, 0.52, 0.04), { p: [0.05, 0.16, 0] });
      P.add('dark', rbox(0.5, 0.12, 0.02, 0.01), { p: [0.05, 0.18, 0.26] });
      P.add('hazard', box(0.62, 0.04, 0.522), { p: [0.05, 0.03, 0], uv: 0.25 });
    }, { maxTier: 4 });
    T.parts(B, (P) => { P.add('plate', rbox(0.64, 0.34, 0.54, 0.09), { p: [0.05, 0.17, 0] }); P.add('gunmetal', rbox(0.66, 0.05, 0.56, 0.02), { p: [0.05, 0.03, 0] }); }, { minTier: 5 });
    T.parts(B, (P) => {
      P.add('gunmetal', cyl(0.12, 0.15, 0.86, 14), { p: [0, 0.74, 0] });
      P.add('gunmetal', cyl(0.19, 0.19, 0.1, 16), { p: [0, 0.85, 0] });
      P.add('steel', cyl(0.14, 0.14, 0.05, 16), { p: [0, 1.17, 0] });
      for (let k = 0; k < 3; k++) P.add('rubber', tube([[0.1, 0.32, -0.05 + k * 0.05], [0.13, 0.55, -0.05 + k * 0.05], [0.12, 0.82, -0.04 + k * 0.04]], 0.015, 8, 5));
    });
    // spare parts rack (-X)
    T.parts(B, (P) => {
      for (const x of [-0.78, -0.42]) for (const z of [-0.24, 0.24]) P.add('steel', box(0.03, 0.78, 0.03), { p: [x, 0.39, z] });
      for (const y of [0.22, 0.52]) P.add('gunmetal', box(0.4, 0.025, 0.52), { p: [-0.6, y, 0] });
      P.add('tan', rbox(0.18, 0.14, 0.2, 0.015), { p: [-0.62, 0.305, -0.11] });
      P.add('tan', rbox(0.16, 0.1, 0.16, 0.015), { p: [-0.6, 0.29, 0.14] });
      P.add('hazard', cyl(0.05, 0.05, 0.16, 12), { p: [-0.66, 0.615, -0.14], uv: 0.2 });
      P.add('hazard', cyl(0.05, 0.05, 0.16, 12), { p: [-0.54, 0.615, -0.14], uv: 0.2 });
      P.add('gunmetal', cyl(0.045, 0.045, 0.34, 10), { p: [-0.6, 0.58, 0.12], r: [0, 0, Math.PI / 2] });
      P.add('steel', torus(0.07, 0.02, 6, 12), { p: [-0.6, 0.12, 0.05], r: [Math.PI / 2, 0, 0] });
      P.add('rubber', torus(0.09, 0.035, 8, 16), { p: [-0.62, 0.08, -0.12], r: [Math.PI / 2, 0, 0] });
    });
    // Mk II plate panels + accent strips
    T.parts(B, (P) => { for (const sz of [-1, 1]) P.add('plate', plate(0.4, 0.22, 0.03, 0.05), { p: [0.1, 0.18, sz * 0.27] }); P.add('accentPaint', box(0.14, 0.03, 0.56), { p: [0.3, 0.3, 0] }); }, { minTier: 2, maxTier: 4 });
    // Mk III energy cells on the housing
    T.parts(B, (P) => { for (const x of [0.22, 0.3]) P.add('core', cyl(0.025, 0.025, 0.2, 8), { p: [x, 0.17, 0.275] }); }, { minTier: 3, name: 'rpCells' });
    T.parts(B, (P) => { for (const x of [0.22, 0.3]) { P.add('steel', cyl(0.035, 0.035, 0.03, 8), { p: [x, 0.06, 0.275] }); P.add('steel', cyl(0.035, 0.035, 0.03, 8), { p: [x, 0.285, 0.275] }); } }, { minTier: 3 });
    // medical lamp (floats at Mk V)
    const lamp = T.group(B, 'rpLamp', { p: [0, 1.36, 0] });
    T.parts(lamp, (P) => {
      P.add('ceramic', rbox(0.3, 0.3, 0.3, 0.03), {});
      for (const sy of [-1, 1]) P.add('gunmetal', rbox(0.33, 0.04, 0.33, 0.015), { p: [0, sy * 0.15, 0] });
      P.add('steel', cyl(0.012, 0.012, 0.3, 6), { p: [0.1, 0.3, -0.1] });
    }, { maxTier: 4 });
    T.parts(lamp, (P) => { P.add('plate', rbox(0.3, 0.3, 0.3, 0.08), {}); P.add('gunmetal', cyl(0.12, 0.08, 0.06, 16), { p: [0, -0.18, 0] }); }, { minTier: 5 });
    fmesh(lamp, merged((P) => {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU, o = { p: [Math.sin(a) * 0.153, 0, Math.cos(a) * 0.153], r: [0, a, 0] };
        P.add('x', box(0.2, 0.065, 0.012), o); P.add('x', box(0.065, 0.2, 0.012), o);
      }
    }), fglow('rpCross', MED, 3.2), { name: 'rpCross' });
    halo(lamp, 'rpHalo', MED, 0.45, 0.9, { minTier: 3, name: 'rpHalo' });
    T.glowMesh(lamp, sphere(0.03, 8, 6), 'accent', { p: [0.1, 0.46, -0.1], maxTier: 4, name: 'rpAnt' });
    // robotic welding arms
    const ARMS = [0.5, 2.3, -0.75];
    ARMS.forEach((a, i) => {
      const arm = T.group(B, 'arm' + i, { p: [0, 0.85, 0], minTier: i === 2 ? 4 : 1 });
      arm.rotation.y = a;
      const sh = T.group(arm, 'sh' + i, { p: [0, 0, 0.2] });
      sh.rotation.x = -0.55;
      T.parts(sh, (P) => {
        P.add('gunmetal', cyl(0.08, 0.08, 0.17, 14), { r: [0, 0, Math.PI / 2] });
        P.add('accentPaint', rbox(0.11, 0.11, 0.5, 0.025), { p: [0, 0, 0.26] });
        P.add('gunmetal', cyl(0.06, 0.06, 0.15, 12), { p: [0, 0, 0.52], r: [0, 0, Math.PI / 2] });
        rod(P, 'steel', [0, -0.08, 0.06], [0, -0.07, 0.42], 0.016);
        P.add('rubber', tube([[0.06, 0.04, 0.05], [0.08, 0.08, 0.3], [0.06, 0.04, 0.5]], 0.012, 10, 5));
      });
      const el = T.group(sh, 'el' + i, { p: [0, 0, 0.52] });
      el.rotation.x = 1.7;
      T.parts(el, (P) => {
        P.add('accentPaint', rbox(0.085, 0.085, 0.4, 0.02), { p: [0, 0, 0.2] });
        P.add('gunmetal', cyl(0.045, 0.025, 0.12, 10), { p: [0, 0, 0.45], r: [Math.PI / 2, 0, 0] });
        P.add('gunmetal', rbox(0.12, 0.06, 0.07, 0.015), { p: [0, 0, 0.38] });
        P.add('steel', box(0.01, 0.07, 0.06), { p: [0.05, 0.04, 0.42] });
      });
      fmesh(el, sphere(0.022, 8, 6), fglow('rpWeld', 0xbfefff, 6), { p: [0, 0, 0.52], name: 'tip' + i });
    });
    // Mk V: repair drone
    const dOrb = T.group(B, 'rpDroneOrbit', { minTier: 5, p: [0, 1.0, 0] });
    const dr = T.group(dOrb, 'rpDrone', { p: [0, 0, 0.82] });
    T.parts(dr, (P) => { P.add('plate', rbox(0.2, 0.07, 0.14, 0.03), {}); for (const sx of [-1, 1]) P.add('gunmetal', torus(0.06, 0.012, 4, 16), { p: [sx * 0.15, 0.02, 0], r: [Math.PI / 2, 0, 0] }); });
    T.glowMesh(dr, sphere(0.025, 8, 6), 'core', { p: [0, -0.03, 0.07], name: 'rpDroneEye' });
    fmesh(dr, merged((P) => { P.add('x', new THREE.CircleGeometry(0.05, 12), { p: [0.15, 0.025, 0], r: [-Math.PI / 2, 0, 0] }); P.add('x', new THREE.CircleGeometry(0.05, 12), { p: [-0.15, 0.025, 0], r: [-Math.PI / 2, 0, 0] }); }), fadd('rpRotor', MED, 1.2, 0.4), { name: 'rpRotor', ro: 3 });
    return {
      update(dt, s, R) {
        const N = R.nodes, t = s.time ?? R.t;
        const on = ringUpdate(R, s);
        for (let i = 0; i < 3; i++) {
          const arm = N['arm' + i], sh = N['sh' + i], el = N['el' + i], tip = N['tip' + i];
          if (on) {
            arm.rotation.y = ARMS[i] + Math.sin(t * 0.8 + i * 2.1) * 0.35;
            sh.rotation.x = -0.45 + Math.sin(t * 1.4 + i * 1.7) * 0.28;
            el.rotation.x = 1.6 + Math.sin(t * 2.1 + i) * 0.35;
          } else { arm.rotation.y = ARMS[i]; sh.rotation.x = -0.9; el.rotation.x = 2.2; }
          tip.visible = on && !R.dead && Math.sin(t * 37 + i * 5) > -0.2;
        }
        const l = N.rpLamp;
        if (R.tier === 5) { l.position.y = 1.5 + Math.sin(t * 1.5) * 0.04; l.rotation.y += dt * 0.8; } else { l.position.y = 1.36; l.rotation.y = 0; }
        N.rpHalo.scale.setScalar(0.9 * (on ? 1 + Math.sin(t * 4) * 0.15 : 0.6));
        N.rpDroneOrbit.rotation.y += dt * 0.9;
        N.rpDrone.position.y = Math.sin(t * 2.3) * 0.08;
        hideDead(R, ['rpCross', 'rpHalo', 'rpRotor']);
      },
    };
  }, { base: 'pad', radius: 0.95, noPitch: true, recoil: 0, yawSpeed: 0 });
}

// =================================================================== 7. Overclock Relay (R)
const AMP_R = [0.34, 0.28, 0.23, 0.18, 0.13], AMP_Y = [0.48, 0.7, 0.92, 1.12, 1.3];
export function tower_amp() {
  return towerRig('amp', (T) => {
    const B = T.body;
    const ampFr = fieldRing(T, 'amp', 0xffd27a, { fill: 0.03 });
    fmesh(ampFr, new THREE.RingGeometry(0.975, 1, 96, 1), fadd('ampPulse', 0xffd27a, 1.2, 0.22), { r: [-Math.PI / 2, 0, 0], name: 'ampPulse', ro: 3 });
    // junction box
    T.parts(B, (P) => {
      P.add('olive', rbox(0.46, 0.26, 0.46, 0.04), { p: [0, 0.13, 0] });
      for (const sx of [-1, 1]) P.add('dark', rbox(0.04, 0.14, 0.24, 0.01), { p: [sx * 0.23, 0.13, 0] });
      P.add('hazard', box(0.462, 0.04, 0.462), { p: [0, 0.03, 0], uv: 0.25 });
    }, { maxTier: 4 });
    T.parts(B, (P) => { P.add('plate', lathe([[0, 0], [0.3, 0], [0.32, 0.05], [0.26, 0.24], [0.12, 0.3], [0, 0.3]], 8), { r: [0, Math.PI / 8, 0] }); }, { minTier: 5 });
    // conduits down the pylon (static, on the base)
    const cond = [0, 1, 2, 3].map((i) => { const a = (i / 4) * TAU + TAU / 8, sx = Math.sin(a), sz = Math.cos(a); return [[sx * 0.22, 1.5, sz * 0.22], [sx * 0.26, 1.2, sz * 0.26], [sx * 0.3, 0.6, sz * 0.3], [sx * 0.45, 0.3, sz * 0.45], [sx * 0.6, 0.18, sz * 0.6]]; });
    T.parts(T.base, (P) => { for (const c of cond) P.add('rubber', tube(c, 0.025, 24, 6)); }, { maxTier: 2 });
    T.parts(T.base, (P) => { for (const c of cond) P.add('gunmetal', tube(c, 0.03, 24, 6)); }, { minTier: 3 });
    T.parts(T.base, (P) => { for (const c of cond) P.add('accent', tube(c.map(([x, y, z]) => [x * 1.08, y, z * 1.08]), 0.012, 24, 4)); }, { minTier: 3, name: 'ampCond' });
    // mast (lattice Mk I-IV, sleek Mk V)
    T.parts(B, (P) => {
      P.add('steel', cyl(0.03, 0.05, 1.3, 10), { p: [0, 0.9, 0] });
      const L = [0, 1, 2].map((i) => (i / 3) * TAU);
      for (const a of L) rod(P, 'gunmetal', [Math.sin(a) * 0.16, 0.26, Math.cos(a) * 0.16], [Math.sin(a) * 0.05, 1.42, Math.cos(a) * 0.05], 0.014, 6);
      for (let k = 0; k < 6; k++) {
        const y0 = 0.26 + k * 0.19, y1 = y0 + 0.19, f0 = 0.16 - (y0 - 0.26) * 0.095, f1 = 0.16 - (y1 - 0.26) * 0.095;
        for (let i = 0; i < 3; i++) { const a = L[i], b = L[(i + 1) % 3]; rod(P, 'steel', [Math.sin(a) * f0, y0, Math.cos(a) * f0], [Math.sin(b) * f1, y1, Math.cos(b) * f1], 0.006, 4); }
      }
      for (let i = 0; i < 5; i++) if (i < 4) for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU + 0.5; rod(P, 'steel', [Math.sin(a) * 0.05, AMP_Y[i], Math.cos(a) * 0.05], [Math.sin(a) * AMP_R[i], AMP_Y[i], Math.cos(a) * AMP_R[i]], 0.008, 4); }
    }, { maxTier: 4 });
    T.parts(B, (P) => {
      P.add('plate', cyl(0.035, 0.08, 1.2, 16), { p: [0, 0.88, 0] });
      for (let i = 0; i < 4; i++) P.add('gunmetal', cyl(0.06, 0.06, 0.03, 12), { p: [0, AMP_Y[i], 0] });
    }, { minTier: 5 });
    // ring frames (static); glowing rings pulse outward
    T.parts(B, (P) => { for (let i = 0; i < 2; i++) P.add('gunmetal', torus(AMP_R[i], 0.02, 6, 40), { p: [0, AMP_Y[i], 0], r: [Math.PI / 2, 0, 0] }); }, { maxTier: 4 });
    T.parts(B, (P) => { for (let i = 2; i < 4; i++) P.add('gunmetal', torus(AMP_R[i], 0.02, 6, 40), { p: [0, AMP_Y[i], 0], r: [Math.PI / 2, 0, 0] }); }, { minTier: 3, maxTier: 4 });
    for (let i = 0; i < 5; i++) {
      T.glowMesh(B, torus(AMP_R[i] * 0.94, 0.014, 4, 40), 'accent', { p: [0, AMP_Y[i] + 0.015, 0], r: [Math.PI / 2, 0, 0], name: 'ampR' + i, minTier: i < 2 ? 1 : i < 4 ? 3 : 5 });
    }
    // floating Mk V halo plates
    T.parts(B, (P) => { for (let i = 0; i < 5; i++) P.add('plate', torus(AMP_R[i] * 1.05, 0.016, 4, 40, TAU), { p: [0, AMP_Y[i] - 0.02, 0], r: [Math.PI / 2, 0, 0], s: [1, 1, 1.6] }); }, { minTier: 5, name: 'ampRingsV' });
    // tip
    T.parts(B, (P) => { P.add('steel', cyl(0.008, 0.014, 0.26, 6), { p: [0, 1.6, 0] }); P.add('gunmetal', cyl(0.04, 0.05, 0.06, 10), { p: [0, 1.48, 0] }); });
    T.glowMesh(B, sphere(0.045, 12, 10), 'core', { p: [0, 1.55, 0], name: 'ampTip' });
    halo(B, 'ampHalo', 0xffe0a0, 0.45, 0.5, { p: [0, 1.55, 0], name: 'ampHalo' });
    fmesh(B, torus(0.3, 0.012, 3, 48), fadd('ampWave', 0xffe2a0, 1.6, 0.5), { p: [0, 0.9, 0], r: [Math.PI / 2, 0, 0], name: 'ampWave', ro: 4 });
    // Mk IV: side dish antenna + sensor pods
    T.parts(B, (P) => {
      P.add('gunmetal', rbox(0.06, 0.06, 0.24, 0.01), { p: [0, 1.0, -0.12] });
      P.add('plate', lathe([[0.01, 0], [0.1, 0.03], [0.14, 0.07], [0.0, 0.01]], 16), { p: [0, 1.0, -0.26], r: [-Math.PI / 2, 0, 0] });
      for (const sx of [-1, 1]) P.add('gunmetal', cyl(0.05, 0.05, 0.18, 10), { p: [sx * 0.26, 0.16, 0.12] });
    }, { minTier: 4 });
    return {
      update(dt, s, R) {
        const N = R.nodes, t = s.time ?? R.t;
        const on = ringUpdate(R, s);
        const sp = on ? 1 : 0.3;
        R.ampPh = (R.ampPh ?? 0) + dt * sp;
        for (let i = 0; i < 5; i++) {
          const ph = (R.ampPh * 1.4 - i * 0.18) % 1, k = Math.exp(-((ph < 0 ? ph + 1 : ph) * 6));
          N['ampR' + i].scale.set(1 + k * 0.3, 1 + k * 0.3, 1);
        }
        const w = (R.ampPh * 0.9) % 1, ws = 1 + w * 4.5;
        N.ampWave.scale.set(ws, ws, 1); N.ampWave.position.y = 0.9 + w * 0.3;
        N.ampWave.visible = on && !R.dead && w < 0.85;
        const g = (R.ampPh * 0.5) % 1; N.ampPulse.scale.set(g, g, 1); N.ampPulse.visible = g > 0.03;
        N.ampHalo.scale.setScalar(0.5 * (1 + Math.sin(t * 6) * 0.2));
        if (R.tier === 5) { N.ampRingsV.position.y = Math.sin(t * 1.5) * 0.02; N.ampRingsV.rotation.y += dt * 0.5; }
        hideDead(R, ['ampHalo', 'ampWave']);
      },
    };
  }, { base: 'pylon', radius: 0.55, noPitch: true, recoil: 0, yawSpeed: 0 });
}

// =================================================================== 8. Sentinel Radar (R)
function arcPanel(ro, ri, h, half, seg = 16) {
  const rc = (ro + ri) / 2, pts = [];
  for (let i = 0; i <= seg; i++) { const a = -half + (i / seg) * half * 2; pts.push([Math.sin(a) * ro, rc - Math.cos(a) * ro]); }
  for (let i = seg; i >= 0; i--) { const a = -half + (i / seg) * half * 2; pts.push([Math.sin(a) * ri, rc - Math.cos(a) * ri]); }
  return prism(pts, h, 0.006);
}
export function tower_radar() {
  return towerRig('radar', (T) => {
    const B = T.body, Y = T.yaw;
    const fr = fieldRing(T, 'radar', 0x5fffb0, { fill: 0.025 });
    const sw = T.group(fr, 'raSweep', { minTier: 5 });
    fmesh(sw, new THREE.CircleGeometry(1, 24, -Math.PI / 2 - 0.75, 0.75), fadd('raSweep', 0x5fffb0, 1, 0.07), { r: [-Math.PI / 2, 0, 0], p: [0, 0.005, 0], name: 'raSweepM', ro: 3 });
    fmesh(sw, new THREE.PlaneGeometry(0.012, 1), fadd('raSweepE', 0x8fffd0, 2, 0.6), { r: [-Math.PI / 2, 0, 0], p: [0, 0.006, 0.5], name: 'raSweepE', ro: 3 });
    // equipment cabin
    T.parts(B, (P) => {
      P.add('olive', rbox(0.62, 0.36, 0.56, 0.04), { p: [0, 0.18, 0] });
      P.add('dark', rbox(0.3, 0.12, 0.02, 0.01), { p: [-0.1, 0.2, 0.28] });
      for (let k = 0; k < 4; k++) P.add('dark', box(0.01, 0.025, 0.3), { p: [-0.311, 0.12 + k * 0.05, 0] });
      P.add('hazard', box(0.622, 0.04, 0.562), { p: [0, 0.03, 0], uv: 0.25 });
    }, { maxTier: 4 });
    T.parts(B, (P) => { P.add('plate', rbox(0.64, 0.38, 0.58, 0.1), { p: [0, 0.19, 0] }); P.add('gunmetal', rbox(0.66, 0.05, 0.6, 0.02), { p: [0, 0.03, 0] }); }, { minTier: 5 });
    T.parts(B, (P) => { P.add('accentPaint', box(0.64, 0.04, 0.2), { p: [0, 0.3, 0.2] }); }, { minTier: 2, maxTier: 4 });
    // sensor domes
    T.parts(B, (P) => {
      P.add('ceramic', new THREE.SphereGeometry(0.15, 20, 10, 0, TAU, 0, Math.PI / 2), { p: [0.2, 0.38, 0.17] });
      P.add('gunmetal', cyl(0.16, 0.16, 0.04, 20), { p: [0.2, 0.37, 0.17] });
    });
    T.parts(B, (P) => {
      P.add('ceramic', new THREE.SphereGeometry(0.12, 20, 10, 0, TAU, 0, Math.PI / 2), { p: [-0.21, 0.38, 0.18] });
      P.add('gunmetal', cyl(0.13, 0.13, 0.04, 20), { p: [-0.21, 0.37, 0.18] });
    }, { minTier: 4 });
    T.glowMesh(B, torus(0.155, 0.01, 4, 28), 'accent', { p: [0.2, 0.4, 0.17], r: [Math.PI / 2, 0, 0], minTier: 3, name: 'raDomeGlow' });
    // rotating head
    T.parts(Y, (P) => {
      P.add('gunmetal', cyl(0.14, 0.18, 0.1, 16), { p: [0, 0.05, 0] });
      P.add('steel', cyl(0.05, 0.06, 0.28, 10), { p: [0, 0.24, 0] });
      P.add('gunmetal', rbox(0.22, 0.12, 0.16, 0.02), { p: [0, 0.4, -0.06] });
    });
    // Mk I-IV: curved reflector array
    T.parts(Y, (P) => {
      P.add('steel', arcPanel(1.0, 0.975, 0.56, 0.6), { p: [0, 0.54, 0.0], r: [Math.PI / 2 - 0.12, 0, 0] });
      for (const y of [-0.28, 0.28]) P.add('gunmetal', arcPanel(1.03, 0.965, 0.035, 0.61), { p: [0, 0.54 + y, -0.034 * Math.sign(y)], r: [Math.PI / 2 - 0.12, 0, 0] });
      for (let i = -4; i <= 4; i++) { const a = (i / 4) * 0.58; P.add('gunmetal', box(0.025, 0.56, 0.045), { p: [Math.sin(a) * 1.01, 0.54, 0.9875 - Math.cos(a) * 1.01 - 0.02], r: [-0.12, a, 0] }); }
      P.add('gunmetal', rbox(0.5, 0.08, 0.08, 0.015), { p: [0, 0.54, -0.07] });
      rod(P, 'steel', [0, 0.5, 0.0], [0, 0.6, 0.52], 0.016);
      rod(P, 'steel', [0.12, 0.3, -0.02], [0, 0.6, 0.52], 0.01);
      rod(P, 'steel', [-0.12, 0.3, -0.02], [0, 0.6, 0.52], 0.01);
      P.add('dark', rbox(0.1, 0.08, 0.12, 0.01), { p: [0, 0.61, 0.55] });
    }, { maxTier: 4 });
    // Mk III+: IFF bar on top of the array
    T.parts(Y, (P) => { P.add('steel', cyl(0.015, 0.015, 0.14, 6), { p: [0, 0.86, -0.06] }); P.add('gunmetal', rbox(0.8, 0.08, 0.05, 0.01), { p: [0, 0.94, -0.06] }); }, { minTier: 3, maxTier: 4 });
    T.parts(Y, (P) => { P.add('accent', box(0.72, 0.018, 0.01), { p: [0, 0.94, -0.033] }); for (const sx of [-1, 1]) P.add('accent', sphere(0.022, 8, 6), { p: [sx * 0.58, 0.82, 0.2] }); }, { minTier: 3, maxTier: 4, name: 'raIffG' });
    // Mk V: back-to-back phased-array panels
    T.parts(Y, (P) => {
      for (const sz of [-1, 1]) {
        P.add('plate', plate(0.95, 0.56, 0.06, 0.1), { p: [0, 0.6, sz * 0.09], r: [sz * 0.32, sz > 0 ? 0 : Math.PI, 0] });
        P.add('gunmetal', plate(0.8, 0.44, 0.03, 0.07), { p: [0, 0.6 + 0.008, sz * 0.125], r: [sz * 0.32, sz > 0 ? 0 : Math.PI, 0] });
      }
      P.add('plate', rbox(0.12, 0.3, 0.12, 0.03), { p: [0, 0.42, 0] });
      for (const sx of [-1, 1]) P.add('plate', prism([[0, 0], [0.18, 0.06], [0.2, 0.28], [0, 0.34]], 0.03, 0.008), { p: [sx * 0.49, 0.45, 0], r: [0, sx > 0 ? 0 : Math.PI, 0] });
    }, { minTier: 5 });
    T.parts(Y, (P) => {
      for (const sz of [-1, 1]) {
        const m = (x, y, w, h) => P.add('accent', box(w, h, 0.006), { matrix: new THREE.Matrix4().compose(new THREE.Vector3(0, 0.608, sz * 0.125).add(new THREE.Vector3(x, y, sz * 0.018).applyEuler(new THREE.Euler(sz * 0.32, sz > 0 ? 0 : Math.PI, 0))), new THREE.Quaternion().setFromEuler(new THREE.Euler(sz * 0.32, sz > 0 ? 0 : Math.PI, 0)), new THREE.Vector3(1, 1, 1)) });
        for (let i = -3; i <= 3; i++) m(i * 0.11, 0, 0.008, 0.4);
        for (let j = -1; j <= 1; j++) m(0, j * 0.13, 0.74, 0.008);
      }
    }, { minTier: 5, name: 'raGrid' });
    T.glowMesh(Y, sphere(0.04, 10, 8), 'core', { p: [0, 0.92, 0], minTier: 5, name: 'raTop' });
    const sc = T.group(Y, 'raScan', { minTier: 5, p: [0, 0.6, 0] });
    fmesh(sc, new THREE.RingGeometry(0.6, 0.62, 48, 1, 0, 1.6), fadd('raScan', 0x5fffb0, 1.6, 0.4), { r: [-Math.PI / 2, 0, -0.8 + Math.PI / 2], name: 'raScanM', ro: 3 });
    return {
      update(dt, s, R) {
        const N = R.nodes, t = s.time ?? R.t;
        const on = ringUpdate(R, s);
        R.raA = (R.raA ?? 0) + dt * (on || s.active === undefined ? 1.3 : 0.4) * (R.dead ? 0 : 1);
        N.yaw.rotation.y = R.raA;
        N.raSweep.rotation.y = R.raA;
        N.raScan.rotation.y = -t * 2;
        hideDead(R, ['raScanM']);
      },
    };
  }, { base: 'pylon', radius: 0.6, yawY: 0.38, noPitch: true, recoil: 0, yawSpeed: 0 });
}

// =================================================================== 9. Lure Beacon
const HOLO = 0x4ff0ff;
export function tower_decoy() {
  return towerRig('decoy', (T) => {
    const Y = T.yaw;
    T.parts(Y, (P) => {
      P.add('olive', rbox(0.48, 0.22, 0.48, 0.04), { p: [0, 0.11, 0] });
      P.add('hazard', box(0.482, 0.04, 0.482), { p: [0, 0.03, 0], uv: 0.25 });
    }, { maxTier: 4 });
    T.parts(Y, (P) => { P.add('plate', cyl(0.3, 0.36, 0.24, 8), { p: [0, 0.12, 0], r: [0, Math.PI / 8, 0] }); }, { minTier: 5 });
    T.parts(Y, (P) => {
      P.add('gunmetal', cyl(0.22, 0.25, 0.08, 24), { p: [0, 0.26, 0] });
      P.add('glass', cyl(0.16, 0.16, 0.02, 24), { p: [0, 0.305, 0] });
      // rear mast with loudspeakers + strobe
      P.add('steel', cyl(0.03, 0.035, 1.12, 10), { p: [0, 0.78, -0.3] });
      P.add('gunmetal', rbox(0.12, 0.2, 0.1, 0.02), { p: [0, 0.32, -0.28] });
      P.add('gunmetal', rbox(0.56, 0.05, 0.06, 0.012), { p: [0, 1.1, -0.3] });
      P.add('gunmetal', cyl(0.06, 0.07, 0.06, 12), { p: [0, 1.36, -0.3] });
      P.add('steel', cyl(0.07, 0.07, 0.015, 12), { p: [0, 1.46, -0.3] });
    });
    const horn = () => lathe([[0.03, 0], [0.04, 0.04], [0.07, 0.11], [0.13, 0.17], [0.125, 0.172], [0.06, 0.1], [0.0, 0.03]], 16);
    const horns = (P, y, dx) => { for (const sx of [-1, 1]) { const dir = [sx * 0.45, -0.05, 1]; P.add('gunmetal', horn(), { matrix: facing([sx * dx, y, -0.28], dir) }); P.add('dark', rbox(0.1, 0.1, 0.08, 0.02), { p: [sx * dx - sx * 0.02, y, -0.34] }); } };
    T.parts(Y, (P) => horns(P, 1.1, 0.25));
    T.parts(Y, (P) => horns(P, 0.86, 0.2), { minTier: 3 });
    T.glowMesh(Y, torus(0.19, 0.014, 4, 32), 'accent', { p: [0, 0.305, 0], r: [Math.PI / 2, 0, 0], name: 'dcRing' });
    T.glowMesh(Y, cyl(0.06, 0.06, 0.01, 16), 'core', { p: [0, 0.317, 0], name: 'dcEmit' });
    // strobe
    fmesh(Y, sphere(0.055, 12, 10), fglow('dcStrobe', 0xff8a2a, 4), { p: [0, 1.42, -0.3], name: 'dcStrobe' });
    halo(Y, 'dcStrobeH', 0xff9a3a, 0.9, 0.9, { p: [0, 1.42, -0.3], name: 'dcStrobeH' });
    T.parts(Y, (P) => { for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; P.add('steel', box(0.008, 0.11, 0.008), { p: [Math.sin(a) * 0.064, 1.41, -0.3 + Math.cos(a) * 0.064] }); } });
    // Mk II plating; Mk IV emitter pods
    T.parts(Y, (P) => { for (const sx of [-1, 1]) P.add('plate', plate(0.4, 0.17, 0.03, 0.05), { p: [sx * 0.255, 0.12, 0], r: [0, sx * Math.PI / 2, 0] }); P.add('accentPaint', box(0.3, 0.04, 0.02), { p: [0, 0.18, 0.245] }); }, { minTier: 2, maxTier: 4 });
    T.parts(Y, (P) => { for (const sx of [-1, 1]) { P.add('gunmetal', cyl(0.06, 0.06, 0.28, 12), { p: [sx * 0.33, 0.2, 0.05] }); P.add('steel', cyl(0.04, 0.02, 0.08, 10), { p: [sx * 0.33, 0.38, 0.05] }); } }, { minTier: 4 });
    T.parts(Y, (P) => { for (const sx of [-1, 1]) P.add('accent', sphere(0.025, 8, 6), { p: [sx * 0.33, 0.43, 0.05] }); }, { minTier: 4, name: 'dcPodG' });
    // Mk V armoured shield fins around the projector
    T.parts(Y, (P) => {
      for (const a of [0.75, -0.75, 2.2, -2.2]) P.add('plate', prism([[-0.05, 0], [0.12, 0], [0.05, 0.42], [-0.02, 0.55]], 0.04, 0.012), { p: [Math.sin(a) * 0.42, 0.12, Math.cos(a) * 0.42], r: [0, a - Math.PI / 2, -0.15] });
    }, { minTier: 5 });
    T.parts(Y, (P) => { for (const a of [0.75, -0.75, 2.2, -2.2]) P.add('accent', box(0.012, 0.3, 0.045), { p: [Math.sin(a) * 0.48, 0.38, Math.cos(a) * 0.48], r: [0, a, 0.0] }); }, { minTier: 5, name: 'dcFinG' });
    // projector beam cone
    fmesh(Y, cyl(0.34, 0.15, 1.02, 24, true), fadd('dcCone', HOLO, 1, 0.045), { p: [0, 0.83, 0], name: 'dcCone', ro: 3 });
    // trooper hologram
    const man = T.group(Y, 'holoMan', { p: [0, 0.33, 0] });
    const body = merged((P) => {
      for (const sx of [-1, 1]) {
        P.add('x', cyl(0.05, 0.06, 0.24, 8), { p: [sx * 0.085, 0.14, 0], r: [0, 0, sx * 0.04] });
        P.add('x', cyl(0.06, 0.055, 0.22, 8), { p: [sx * 0.09, 0.36, 0.01] });
        P.add('x', box(0.09, 0.05, 0.16), { p: [sx * 0.085, 0.025, 0.03] });
        P.add('x', sphere(0.075, 10, 8), { p: [sx * 0.2, 0.79, 0], s: [1, 0.8, 1] });
        P.add('x', cyl(0.042, 0.045, 0.24, 8), { p: [sx * 0.22, 0.65, 0.03], r: [0.45, 0, sx * 0.12] });
      }
      P.add('x', box(0.26, 0.1, 0.16), { p: [0, 0.5, 0] });
      P.add('x', rbox(0.32, 0.3, 0.19, 0.04), { p: [0, 0.68, 0] });
      P.add('x', box(0.24, 0.26, 0.1), { p: [0, 0.68, -0.13] });
      P.add('x', sphere(0.09, 12, 10), { p: [0, 0.93, 0] });
      P.add('x', box(0.14, 0.035, 0.05), { p: [0, 0.94, 0.07] });
      // forearms + rifle held forward
      for (const sx of [-1, 1]) P.add('x', cyl(0.038, 0.04, 0.22, 8), { matrix: along([sx * 0.24, 0.55, 0.11], [sx * 0.05, 0.62, 0.3]).m });
      P.add('x', box(0.06, 0.08, 0.6), { p: [0.03, 0.64, 0.28], r: [-0.08, 0, 0] });
      P.add('x', box(0.03, 0.03, 0.2), { p: [0.03, 0.66, 0.66], r: [-0.08, 0, 0] });
    });
    fmesh(man, body, fadd('dcHolo', HOLO, 1.5, 0.42), { name: 'dcHolo', ro: 5 });
    fmesh(man, torus(0.24, 0.006, 3, 40), fadd('dcScan', HOLO, 2, 0.8), { r: [Math.PI / 2, 0, 0], name: 'dcScan', ro: 5 });
    T.muzzle(Y, [0, 1.0, 0]);
    return {
      update(dt, s, R) {
        const N = R.nodes, t = s.time ?? R.t, man = N.holoMan;
        const big = R.tier === 5 ? 1.35 : 1;
        const g = Math.sin(t * 13.7) * Math.sin(t * 7.3 + 1) * Math.sin(t * 3.1);
        man.scale.set(big * (1 + (g > 0.6 ? (g - 0.6) * 0.6 : 0)), big, big);
        man.position.x = g > 0.7 ? 0.03 : 0;
        N.dcHolo.visible = !R.dead && g > -0.75;
        N.dcScan.position.y = (t * 0.5 % 1) * 1.0;
        N.dcScan.visible = !R.dead;
        N.dcCone.scale.set(big, big, big); N.dcCone.position.y = 0.33 + 0.5 * big; N.dcCone.visible = !R.dead;
        const st = (t % 0.8) < 0.08 || ((t + 0.16) % 0.8) < 0.06;
        N.dcStrobe.visible = st && !R.dead; N.dcStrobeH.visible = st && !R.dead;
      },
    };
  }, { base: 'plinth', radius: 0.62, noPitch: true, recoil: 0, yawSpeed: 4 });
}

// =================================================================== 10. Salvage Extractor
const GOLD = 0xffc93a;
export function tower_extractor() {
  return towerRig('extractor', (T) => {
    const B = T.body;
    const top = [0, 1.62, 0], L = [[-0.38, -0.38], [0.38, -0.38], [0.38, 0.38], [-0.38, 0.38]];
    // derrick
    T.parts(B, (P) => {
      for (const [x, z] of L) { beam(P, 'olive', [x, 0, z], [x * 0.26, 1.58, z * 0.26], 0.06); P.add('gunmetal', rbox(0.14, 0.05, 0.14, 0.01), { p: [x, 0.025, z] }); }
      for (const y of [0.5, 1.05]) {
        const f = 1 - (y / 1.58) * 0.74;
        for (let i = 0; i < 4; i++) { const [x0, z0] = L[i], [x1, z1] = L[(i + 1) % 4]; beam(P, 'olive', [x0 * f, y, z0 * f], [x1 * f, y, z1 * f], 0.035); }
      }
      for (const i of [0, 2]) { const [x0, z0] = L[i], [x1, z1] = L[(i + 1) % 4], f0 = 1, f1 = 1 - (0.5 / 1.58) * 0.74; rod(P, 'steel', [x0 * f0, 0.03, z0 * f0], [x1 * f1, 0.5, z1 * f1], 0.012); rod(P, 'steel', [x1 * f0, 0.03, z1 * f0], [x0 * f1, 0.5, z0 * f1], 0.012); }
      P.add('gunmetal', rbox(0.34, 0.1, 0.34, 0.02), { p: [0, 1.62, 0] });
      P.add('steel', cyl(0.1, 0.1, 0.04, 16), { p: [0, 1.72, 0], r: [Math.PI / 2, 0, 0] });
      P.add('hazard', box(0.345, 0.03, 0.345), { p: [0, 1.58, 0], uv: 0.25 });
      // well collar + rubble
      P.add('gunmetal', cyl(0.15, 0.2, 0.1, 16), { p: [0, 0.05, 0] });
    });
    T.parts(B, (P) => { for (let i = 0; i < 9; i++) { const a = i * 2.4; P.add('rubble', new THREE.DodecahedronGeometry(0.035 + (i % 3) * 0.012, 0), { p: [Math.sin(a) * (0.24 + (i % 2) * 0.06), 0.02, Math.cos(a) * (0.24 + (i % 2) * 0.06)], r: [i, i * 2, 0] }); } });
    // drill head (pumps) + shaft (spins)
    const head = T.group(B, 'exHead', { p: [0, 1.12, 0] });
    T.parts(head, (P) => {
      P.add('olive', rbox(0.3, 0.24, 0.3, 0.03), {});
      P.add('gunmetal', cyl(0.1, 0.1, 0.18, 14), { p: [0, 0.2, 0] });
      for (let k = 0; k < 4; k++) P.add('steel', cyl(0.11, 0.11, 0.012, 14), { p: [0, 0.14 + k * 0.04, 0] });
      for (const sx of [-1, 1]) P.add('steel', rbox(0.04, 0.3, 0.06, 0.01), { p: [sx * 0.17, 0, 0] });
      P.add('rubber', tube([[0.12, 0.08, 0.15], [0.25, 0.2, 0.2], [0.3, 0.5, 0.15], [0.2, 0.52, 0]], 0.02, 16, 6));
    }, { maxTier: 4 });
    T.parts(head, (P) => { P.add('plate', rbox(0.32, 0.26, 0.32, 0.08), {}); P.add('gunmetal', cyl(0.1, 0.12, 0.2, 16), { p: [0, 0.2, 0] }); }, { minTier: 5 });
    T.parts(head, (P) => { for (const sz of [-1, 1]) P.add('accentPaint', box(0.31, 0.04, 0.012), { p: [0, 0.06, sz * 0.152] }); }, { minTier: 2 });
    T.glowMesh(head, box(0.08, 0.03, 0.01), 'accent', { p: [0.07, -0.04, 0.162], minTier: 2, name: 'exHeadLight' });
    const shaft = T.group(head, 'exShaft', { p: [0, -0.12, 0] });
    T.parts(shaft, (P) => {
      P.add('steel', cyl(0.045, 0.045, 1.4, 10), { p: [0, -0.7, 0] });
      P.add('gunmetal', tube(helix(0.1, -1.1, -0.1, 4, 0, 96).map(([x, y, z]) => [x, y, z]), 0.018, 120, 4));
      P.add('gunmetal', cyl(0.07, 0.07, 0.06, 12), { p: [0, -0.04, 0] });
    });
    // hopper (+X)
    T.parts(B, (P) => {
      for (const [x, z] of [[0.48, -0.32], [0.82, -0.32], [0.48, 0.0], [0.82, 0.0]]) P.add('steel', box(0.03, 0.62, 0.03), { p: [x, 0.31, z] });
      P.add('gunmetal', cyl(0.3, 0.08, 0.36, 4, true), { p: [0.65, 0.8, -0.16], r: [0, Math.PI / 4, 0] });
      P.add('gunmetal', cyl(0.305, 0.305, 0.04, 4, true), { p: [0.65, 0.98, -0.16], r: [0, Math.PI / 4, 0] });
      P.add('gunmetal', cyl(0.08, 0.08, 0.05, 4), { p: [0.65, 0.6, -0.16], r: [0, Math.PI / 4, 0] });
      // chute down to the tray
      beam(P, 'steel', [0.65, 0.58, -0.12], [0.5, 0.32, 0.38], 0.1, 0.02);
    });
    T.parts(B, (P) => { for (let i = 0; i < 10; i++) { const a = i * 2.1; P.add('rust', new THREE.DodecahedronGeometry(0.05 + (i % 3) * 0.015, 0), { p: [0.65 + Math.sin(a) * 0.12, 0.94 + (i % 2) * 0.04, -0.16 + Math.cos(a) * 0.12], r: [i, i * 1.3, 0] }); } });
    // credit-chip output tray (+Z)
    T.parts(B, (P) => {
      P.add('gunmetal', rbox(0.5, 0.06, 0.34, 0.015), { p: [0.32, 0.2, 0.55] });
      for (const sz of [-1, 1]) P.add('gunmetal', box(0.5, 0.06, 0.02), { p: [0.32, 0.25, 0.55 + sz * 0.16] });
      for (const sx of [-1, 1]) P.add('gunmetal', box(0.02, 0.06, 0.34), { p: [0.32 + sx * 0.24, 0.25, 0.55] });
      for (const [x, z] of [[0.12, 0.42], [0.52, 0.42], [0.12, 0.68], [0.52, 0.68]]) P.add('steel', box(0.03, 0.18, 0.03), { p: [x, 0.09, z] });
    });
    fmesh(B, merged((P) => {
      for (let st = 0; st < 5; st++) { const x = 0.16 + st * 0.075, z = 0.5 + (st % 2) * 0.1, n = 2 + (st * 7) % 4; for (let k = 0; k < n; k++) P.add('x', rbox(0.06, 0.014, 0.09, 0.005), { p: [x, 0.24 + k * 0.018, z], r: [0, k * 0.3 + st, 0] }); }
    }), fglow('exChips', GOLD, 2.4), { name: 'exChips' });
    halo(B, 'exChipH', GOLD, 0.35, 0.6, { p: [0.32, 0.3, 0.55], name: 'exChipH' });
    // Mk III: refinery tank (-X) with glowing sight bands
    T.parts(B, (P) => {
      P.add('gunmetal', cyl(0.14, 0.14, 0.5, 16), { p: [-0.68, 0.3, 0.1] });
      P.add('steel', sphere(0.14, 16, 8, 0, TAU, 0, Math.PI / 2), { p: [-0.68, 0.55, 0.1] });
      P.add('gunmetal', cyl(0.16, 0.16, 0.04, 16), { p: [-0.68, 0.06, 0.1] });
      P.add('copper', tube([[-0.6, 0.5, 0.0], [-0.42, 0.6, -0.05], [-0.2, 0.9, 0], [-0.08, 1.0, 0]], 0.02, 20, 6));
    }, { minTier: 3 });
    T.parts(B, (P) => { for (const y of [0.2, 0.32, 0.44]) P.add('core', torus(0.142, 0.012, 4, 24), { p: [-0.68, y, 0.1], r: [Math.PI / 2, 0, 0] }); }, { minTier: 3, name: 'exTankG' });
    // Mk IV: exhaust stacks + sensor
    T.parts(B, (P) => {
      for (const z of [-0.12, -0.28]) { P.add('gunmetal', cyl(0.04, 0.05, 0.6, 10), { p: [-0.62, 0.3, z] }); P.add('dark', cyl(0.05, 0.05, 0.04, 10), { p: [-0.62, 0.62, z] }); }
      P.add('gunmetal', rbox(0.14, 0.1, 0.1, 0.02), { p: [0.2, 1.7, 0.1] });
      P.add('glass', cyl(0.03, 0.03, 0.01, 10), { p: [0.2, 1.7, 0.155], r: [Math.PI / 2, 0, 0] });
    }, { minTier: 4 });
    // Mk V: antigrav refinery ring + orbiting credit chips + white derrick panels
    T.parts(B, (P) => { for (const [x, z] of L) { const a = Math.atan2(x, z); P.add('plate', plate(0.16, 0.5, 0.03, 0.05), { p: [x * 0.82, 0.42, z * 0.82], r: [0, a, 0] }); } }, { minTier: 5 });
    const orb = T.group(B, 'exOrbit', { minTier: 5, p: [0, 1.3, 0] });
    T.parts(orb, (P) => { P.add('plate', torus(0.5, 0.03, 6, 48), { r: [Math.PI / 2, 0, 0] }); for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; P.add('gunmetal', rbox(0.1, 0.06, 0.1, 0.02), { p: [Math.sin(a) * 0.5, 0, Math.cos(a) * 0.5], r: [0, a, 0] }); } });
    T.glowMesh(orb, torus(0.5, 0.012, 4, 48), 'core', { p: [0, -0.035, 0], r: [Math.PI / 2, 0, 0], name: 'exOrbitG' });
    const chips = T.group(B, 'exChipOrbit', { minTier: 5, p: [0, 1.3, 0] });
    fmesh(chips, merged((P) => { for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; P.add('x', rbox(0.08, 0.016, 0.12, 0.006), { p: [Math.sin(a) * 0.66, Math.sin(i * 1.7) * 0.06, Math.cos(a) * 0.66], r: [0.4, a, 0.3] }); } }), fglow('exChips', GOLD, 2.4), { name: 'exChipOrbitM' });
    const fc = T.group(B, 'exFloatChips', { minTier: 5, p: [0.32, 0.42, 0.55] });
    fmesh(fc, merged((P) => { for (let i = 0; i < 3; i++) P.add('x', rbox(0.06, 0.014, 0.09, 0.005), { p: [(i - 1) * 0.12, i * 0.05, 0], r: [0.3, i, 0.2] }); }), fglow('exChips', GOLD, 2.4), { name: 'exFloatChipsM' });
    return {
      update(dt, s, R) {
        const N = R.nodes, t = s.time ?? R.t, on = !!s.active && !R.dead;
        if (on) {
          N.exShaft.rotation.y += dt * 9;
          N.exHead.position.y = 1.12 + Math.sin(t * 3) * 0.07;
        }
        N.exOrbit.rotation.y += dt * 0.5;
        N.exOrbit.position.y = 1.3 + Math.sin(t * 1.3) * 0.03;
        N.exChipOrbit.rotation.y -= dt * (on ? 1.2 : 0.3);
        N.exFloatChips.position.y = 0.42 + Math.sin(t * 2) * 0.05; N.exFloatChips.rotation.y += dt;
        N.exChipH.scale.setScalar(0.6 * (1 + Math.sin(t * 3) * 0.15));
        hideDead(R, ['exChipH']);
      },
    };
  }, { base: 'pad', radius: 1.0, noPitch: true, recoil: 0, yawSpeed: 0 });
}
