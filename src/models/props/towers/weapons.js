// Tower models: weapons family (see towerKit.js). Export tower_<model>() factories.
//   flame (Scorcher) · laser (Lancet Beam) · rail (Longbow) · missile (Skyhammer) · cannon (Breacher)
//   howitzer (Thunderclap) · corroder · cryo (Cryo Lance) · orbital (Orbital Designator)
import * as THREE from 'three';
import { towerRig, TAU, clamp, rbox, box, cyl, sphere, torus, lathe, plate, tube, prism, mesh, sharedGeo, additiveMat, haloSprite } from './towerKit.js';
import { Parts, glow, capsule } from '../kit.js';

const PI = Math.PI;
const HZ = [PI / 2, 0, 0]; // Y-axis primitive -> along +Z
const HX = [0, 0, PI / 2]; // Y-axis primitive -> along X

// ------------------------------------------------------------------ fixed-colour helpers (not tier tinted)
function gate(o, { minTier = 1, maxTier = 5 } = {}) {
  if (minTier > 1 || maxTier < 5) { o.userData.minTier = minTier; o.userData.maxTier = maxTier; }
  return o;
}
/** Merged unlit mesh group in a fixed material (acid / frost / flame glows). */
function fx(parent, material, fn, o = {}) {
  const P = new Parts(0.7);
  fn(P);
  const g = P.build(() => material, { shadows: false, name: o.name || 'fx' });
  if (o.p) g.position.set(o.p[0], o.p[1], o.p[2]);
  gate(g, o);
  parent.add(g);
  return g;
}
function fxMesh(parent, geo, material, o = {}) {
  const m = mesh(sharedGeo(geo), material, { p: o.p, r: o.r, s: o.s, shadows: false, name: o.name || 'fxm' });
  gate(m, o);
  if (o.order) m.renderOrder = o.order;
  parent.add(m);
  return m;
}
function sprite(parent, key, color, intensity, size, o = {}) {
  const s = haloSprite(key, color, intensity, size);
  s.name = o.name || 'halo';
  if (o.p) s.position.set(o.p[0], o.p[1], o.p[2]);
  gate(s, o);
  parent.add(s);
  return s;
}
/** Helix tube around the Z (axis 'z') or Y (axis 'y') axis. */
function helix(r, len, turns, z0 = 0, axis = 'z', n = 64) {
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, a = t * turns * TAU;
    if (axis === 'z') pts.push([Math.cos(a) * r, Math.sin(a) * r, z0 + t * len]);
    else pts.push([Math.cos(a) * r, z0 + t * len, Math.sin(a) * r]);
  }
  return pts;
}
/** Place muzzle nodes per tier: table[tier-1] = [[x,y,z], ...] (one entry per muzzle). */
function placeMuzzles(R, table) {
  if (R._mt === R.tier) return;
  R._mt = R.tier;
  const row = table[R.tier - 1];
  for (let i = 0; i < row.length; i++) { const m = R.nodes['muzzle' + i]; if (m) m.position.set(row[i][0], row[i][1], row[i][2]); }
}
const chargeOf = (s) => (s.charge != null ? clamp(s.charge, 0, 1) : 0.6 + 0.4 * Math.sin((s.time ?? 0) * 1.3));

// ================================================================== 1. Scorcher flamethrower
export function tower_flame() {
  return towerRig('flame', (T) => {
    const flameO = glow('flamePilot', 0xff7a1e, 4), flameY = glow('flameCore', 0xffe08a, 5);
    const plasma = glow('flamePlasma', 0xbfe6ff, 5), plasmaB = glow('flamePlasmaB', 0x5ab8ff, 4);
    // squat housing on the yaw ring
    T.parts(T.yaw, (P) => {
      P.add('gunmetal', cyl(0.34, 0.38, 0.1, 20), { p: [0, 0.05, 0] });
      P.add('dark', cyl(0.28, 0.3, 0.06, 20), { p: [0, 0.12, 0] });
      P.add('gunmetal', rbox(0.5, 0.08, 0.36, 0.02), { p: [0, 0.14, -0.38] }); // tank cradle
      P.add('steel', cyl(0.035, 0.035, 0.72, 10), { p: [0, 0.3, 0.04], r: HX });
    });
    T.parts(T.yaw, (P) => {
      P.add('olive', rbox(0.66, 0.3, 0.5, 0.06), { p: [0, 0.3, -0.04] });
      P.add('olive', prism([[-0.25, 0], [0.25, 0], [0.18, 0.12], [-0.18, 0.12]], 0.48, 0.02), { p: [0, 0.44, -0.04], r: [0, 0, 0] });
      P.add('dark', rbox(0.5, 0.05, 0.3, 0.02), { p: [0, 0.57, -0.06] });
      for (const sx of [-1, 1]) P.add('hazard', box(0.02, 0.08, 0.36), { p: [sx * 0.335, 0.3, -0.04], uv: 0.25 });
    }, { maxTier: 4 });
    T.parts(T.yaw, (P) => { // Mk V white plated housing
      P.add('plate', rbox(0.7, 0.3, 0.54, 0.08), { p: [0, 0.3, -0.04] });
      P.add('plate', prism([[-0.27, 0], [0.27, 0], [0.18, 0.13], [-0.18, 0.13]], 0.5, 0.025), { p: [0, 0.44, -0.04] });
      P.add('gunmetal', rbox(0.5, 0.05, 0.3, 0.02), { p: [0, 0.58, -0.06] });
      for (const sx of [-1, 1]) P.add('accentPaint', box(0.02, 0.06, 0.4), { p: [sx * 0.355, 0.3, -0.04] });
    }, { minTier: 5 });
    // Mk II: bolt-on side armour
    T.parts(T.yaw, (P) => {
      for (const sx of [-1, 1]) {
        P.add('plate', plate(0.46, 0.26, 0.04, 0.06), { p: [sx * 0.36, 0.3, -0.02], r: [0, sx * PI / 2, 0] });
        P.add('accentPaint', box(0.02, 0.04, 0.3), { p: [sx * 0.385, 0.36, -0.02] });
      }
    }, { minTier: 2, maxTier: 4 });
    // Mk IV: exhaust vents on the roof
    T.parts(T.yaw, (P) => {
      for (const sx of [-1, 1]) {
        P.add('gunmetal', rbox(0.12, 0.12, 0.22, 0.02), { p: [sx * 0.2, 0.62, -0.12] });
        for (let k = 0; k < 3; k++) P.add('dark', box(0.1, 0.02, 0.03), { p: [sx * 0.2, 0.68, -0.2 + k * 0.07] });
      }
    }, { minTier: 4 });
    // fuel tanks on the back: 2 (Mk I-II), 3 (Mk III-IV), 3 plasma cells (Mk V)
    const tanks = (P, xs, r, shell, band) => {
      for (const x of xs) {
        P.add(shell, capsule(r, 0.34, 6, 14), { p: [x, 0.42, -0.42] });
        P.add(band, cyl(r + 0.006, r + 0.006, 0.06, 14), { p: [x, 0.36, -0.42], uv: 0.2 });
        P.add('steel', cyl(0.03, 0.03, 0.06, 8), { p: [x, 0.7, -0.42] });
        P.add('rubber', tube([[x, 0.72, -0.42], [x * 0.6, 0.8, -0.28], [x * 0.2, 0.62, -0.1]], 0.02, 12, 5));
      }
    };
    T.parts(T.yaw, (P) => tanks(P, [-0.17, 0.17], 0.12, 'tan', 'hazard'), { maxTier: 2 });
    T.parts(T.yaw, (P) => {
      tanks(P, [-0.24, 0, 0.24], 0.105, 'tan', 'hazard');
      P.add('gunmetal', box(0.66, 0.03, 0.03), { p: [0, 0.5, -0.31] });
    }, { minTier: 3, maxTier: 4 });
    T.parts(T.yaw, (P) => {
      tanks(P, [-0.24, 0, 0.24], 0.105, 'plate', 'gunmetal');
      P.add('gunmetal', box(0.66, 0.03, 0.03), { p: [0, 0.5, -0.31] });
    }, { minTier: 5 });
    T.parts(T.yaw, (P) => { for (const x of [-0.24, 0, 0.24]) P.add('accent', cyl(0.108, 0.108, 0.025, 14), { p: [x, 0.48, -0.42] }); }, { minTier: 5 });
    T.parts(T.yaw, (P) => { for (const x of [-0.24, 0, 0.24]) P.add('accent', box(0.05, 0.03, 0.01), { p: [x, 0.3, -0.31] }); }, { minTier: 3, maxTier: 4 });

    // nozzle assembly (pitch)
    T.pitch.position.y = 0.3;
    const K = T.kick;
    T.parts(K, (P) => {
      P.add('gunmetal', rbox(0.3, 0.22, 0.26, 0.04), { p: [0, 0, 0.2] });
      P.add('gunmetal', cyl(0.1, 0.11, 0.42, 16), { p: [0, 0, 0.5], r: HZ });
      for (const z of [0.38, 0.48, 0.58]) P.add('steel', torus(0.112, 0.018, 6, 18), { p: [0, 0, z] });
      P.add('dark', cyl(0.1, 0.1, 0.02, 16), { p: [0, 0, 0.83], r: HZ });
      // igniter arm + pilot jet under the nozzle
      P.add('steel', tube([[0, -0.08, 0.3], [0, -0.15, 0.5], [0, -0.15, 0.8]], 0.016, 10, 6));
      P.add('gunmetal', cyl(0.025, 0.03, 0.08, 8), { p: [0, -0.15, 0.82], r: HZ });
      P.add('copper', tube([[0.1, 0.06, 0.2], [0.13, 0.04, 0.45], [0.09, 0.05, 0.65]], 0.014, 10, 5));
    });
    // wide flared bell nozzle
    const bell = lathe([[0.1, 0], [0.12, 0.08], [0.17, 0.17], [0.2, 0.22], [0.19, 0.235], [0.16, 0.2], [0.11, 0.1], [0.09, 0.02]], 24);
    T.parts(K, (P) => P.add('steel', bell.clone(), { p: [0, 0, 0.66], r: HZ }), { maxTier: 4 });
    T.parts(K, (P) => { P.add('plate', bell.clone(), { p: [0, 0, 0.66], r: HZ }); P.add('plate', cyl(0.125, 0.125, 0.3, 16, true), { p: [0, 0, 0.5], r: HZ }); }, { minTier: 5 });
    T.parts(K, (P) => { // soot ring inside the bell
      P.add('soot', cyl(0.15, 0.1, 0.02, 18), { p: [0, 0, 0.86], r: HZ });
    }, { maxTier: 4 });
    // Mk III+: heat shield disc around the barrel
    T.parts(K, (P) => {
      P.add('gunmetal', cyl(0.27, 0.27, 0.035, 10), { p: [0, 0, 0.34], r: HZ });
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; P.add('ceramic', rbox(0.1, 0.07, 0.03, 0.01), { p: [Math.cos(a) * 0.2, Math.sin(a) * 0.2, 0.36], r: [0, 0, a + PI / 2] }); }
    }, { minTier: 3, maxTier: 4 });
    T.parts(K, (P) => {
      P.add('plate', cyl(0.28, 0.25, 0.05, 12), { p: [0, 0, 0.34], r: HZ });
      P.add('gunmetal', torus(0.24, 0.02, 6, 24), { p: [0, 0, 0.37] });
    }, { minTier: 5 });
    T.glowMesh(K, torus(0.22, 0.012, 4, 24), 'accent', { p: [0, 0, 0.38], minTier: 3, name: 'shieldGlow' });
    // Mk V plasma ring at the nozzle mouth
    fxMesh(K, torus(0.19, 0.022, 8, 32), plasma, { p: [0, 0, 0.885], minTier: 5, name: 'plasmaRing' });
    fxMesh(K, cyl(0.13, 0.13, 0.01, 20), plasmaB, { p: [0, 0, 0.86], r: HZ, minTier: 5 });
    // pilot light: always-on flame tip
    const pilot = T.group(K, 'pilot', { p: [0, -0.15, 0.87] });
    fx(pilot, flameO, (P) => { P.add('g', cyl(0.0, 0.045, 0.2, 10), { p: [0, 0, 0.1], r: HZ }); P.add('g', cyl(0.0, 0.03, 0.12, 8), { p: [0, 0.03, 0.08], r: [PI / 2 - 0.3, 0, 0] }); }, { maxTier: 4, name: 'pilotO' });
    fx(pilot, flameY, (P) => { P.add('g', sphere(0.03, 8, 6), { p: [0, 0, 0.02] }); P.add('g', cyl(0.0, 0.022, 0.08, 8), { p: [0, 0, 0.06], r: HZ }); }, { maxTier: 4, name: 'pilotY' });
    fx(pilot, plasma, (P) => { P.add('g', cyl(0.0, 0.04, 0.22, 10), { p: [0, 0, 0.11], r: HZ }); P.add('g', sphere(0.03, 8, 6)); }, { minTier: 5, name: 'pilotP' });
    sprite(pilot, 'pilotHalo', 0xff8a30, 1.3, 0.24, { p: [0, 0, 0.05], maxTier: 4, name: 'pilotHalo' });
    sprite(pilot, 'pilotHaloP', 0x9fd8ff, 1.3, 0.26, { p: [0, 0, 0.05], minTier: 5, name: 'pilotHaloP' });
    T.glowMesh(K, sphere(0.022, 8, 6), 'accent', { p: [0.13, 0.08, 0.2], name: 'flameEye' });
    T.muzzle(K, [0, 0, 0.92]);
    return {
      update(dt, s, R) {
        const t = s.time ?? R.t;
        const f = 1 + Math.sin(t * 31) * 0.18 + Math.sin(t * 17.3) * 0.12 + (R.firing ? 0.6 : 0);
        R.nodes.pilot.scale.set(1 + (f - 1) * 0.3, 1 + (f - 1) * 0.3, f);
        if (R.tier === 5) R.nodes.plasmaRing.rotation.z += dt * 3;
      },
    };
  }, { base: 'plinth', radius: 0.62, recoil: 0.02, pitchY: 0.3, pitchMax: 0.6 });
}

// ================================================================== 2. Lancet Beam laser
export function tower_laser() {
  return towerRig('laser', (T) => {
    T.parts(T.yaw, (P) => {
      P.add('gunmetal', cyl(0.3, 0.34, 0.1, 20), { p: [0, 0.05, 0] });
      P.add('dark', rbox(0.3, 0.16, 0.3, 0.03), { p: [0, 0.16, -0.05] });
      P.add('steel', cyl(0.04, 0.04, 0.7, 10), { p: [0, 0.44, 0], r: HX });
    });
    T.parts(T.yaw, (P) => {
      for (const sx of [-1, 1]) P.add('olive', prism([[-0.2, 0], [0.18, 0], [0.09, 0.5], [-0.09, 0.52]], 0.07, 0.015), { p: [sx * 0.3, 0.06, 0], r: [0, PI / 2, 0] });
    }, { maxTier: 4 });
    T.parts(T.yaw, (P) => {
      for (const sx of [-1, 1]) {
        P.add('plate', prism([[-0.22, 0], [0.2, 0], [0.1, 0.52], [-0.1, 0.54]], 0.08, 0.02), { p: [sx * 0.31, 0.06, 0], r: [0, PI / 2, 0] });
        P.add('accentPaint', box(0.02, 0.3, 0.04), { p: [sx * 0.36, 0.28, 0.05] });
      }
    }, { minTier: 5 });
    T.pitch.position.y = 0.44;
    const K = T.kick;
    // emitter housing with radial cooling fins
    T.parts(K, (P) => {
      P.add('gunmetal', cyl(0.17, 0.17, 0.5, 20), { p: [0, 0, 0.0], r: HZ });
      P.add('dark', cyl(0.18, 0.18, 0.04, 20), { p: [0, 0, 0.27], r: HZ });
      P.add('olive', rbox(0.26, 0.24, 0.24, 0.04), { p: [0, 0, -0.34] });
      P.add('dark', rbox(0.2, 0.05, 0.18, 0.02), { p: [0, 0.14, -0.34] });
      P.add('gunmetal', cyl(0.085, 0.1, 0.18, 16), { p: [0, 0, 0.36], r: HZ });
      P.add('steel', cyl(0.07, 0.07, 0.42, 16), { p: [0, 0, 0.62], r: HZ });
      P.add('steel', torus(0.1, 0.022, 8, 24), { p: [0, 0, 0.85] });
      P.add('gunmetal', cyl(0.1, 0.075, 0.06, 18), { p: [0, 0, 0.82], r: HZ });
      P.add('rubber', tube([[-0.1, -0.08, -0.36], [-0.2, -0.12, -0.2], [-0.15, -0.12, 0.0]], 0.02, 10, 5));
    });
    T.parts(K, (P) => {
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; P.add('steel', box(0.008, 0.07, 0.36), { p: [Math.cos(a) * 0.205, Math.sin(a) * 0.205, 0.0], r: [0, 0, a + PI / 2] }); }
    }, { maxTier: 4 });
    // Mk II: armoured top cowl
    T.parts(K, (P) => {
      P.add('plate', plate(0.28, 0.46, 0.04, 0.06), { p: [0, 0.2, -0.02], r: [-PI / 2, 0, 0] });
      P.add('accentPaint', box(0.04, 0.012, 0.36), { p: [0, 0.225, -0.02] });
      P.add('plate', rbox(0.3, 0.06, 0.26, 0.02), { p: [0, 0.15, -0.34] });
    }, { minTier: 2 });
    // Mk III+: focusing rings
    T.parts(K, (P) => { for (const z of [0.5, 0.62, 0.74]) P.add('gunmetal', cyl(0.1, 0.1, 0.035, 18), { p: [0, 0, z], r: HZ }); }, { minTier: 3 });
    T.parts(K, (P) => { for (const z of [0.54, 0.66, 0.78]) P.add('accent', torus(0.09, 0.012, 4, 20), { p: [0, 0, z] }); }, { minTier: 3, name: 'focusRings' });
    // Mk IV: side heat sinks
    T.parts(K, (P) => {
      for (const sx of [-1, 1]) {
        P.add('gunmetal', rbox(0.1, 0.18, 0.3, 0.02), { p: [sx * 0.26, -0.02, -0.12] });
        for (let k = 0; k < 4; k++) P.add('steel', box(0.12, 0.012, 0.28), { p: [sx * 0.27, -0.08 + k * 0.04, -0.12] });
      }
    }, { minTier: 4 });
    // Mk V: white sleeve + second prong above + floating crystal
    T.parts(K, (P) => {
      P.add('plate', cyl(0.215, 0.2, 0.42, 20), { p: [0, 0, 0.0], r: HZ });
      P.add('gunmetal', rbox(0.1, 0.2, 0.2, 0.02), { p: [0, 0.18, 0.3] });
      P.add('plate', cyl(0.055, 0.075, 0.5, 14), { p: [0, 0.26, 0.58], r: HZ });
      P.add('steel', torus(0.075, 0.016, 6, 20), { p: [0, 0.26, 0.85] });
      P.add('plate', prism([[0, 0], [0.12, 0], [0.18, 0.22], [0.06, 0.26]], 0.04, 0.01), { p: [0, 0.03, 0.66], r: [0, PI / 2, 0] });
    }, { minTier: 5 });
    T.parts(K, (P) => { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; P.add('core', box(0.012, 0.012, 0.36), { p: [Math.cos(a) * 0.217, Math.sin(a) * 0.217, 0] }); } }, { minTier: 5 });
    // lens: glass + glowing core (charge driven)
    T.parts(K, (P) => P.add('glass', cyl(0.085, 0.085, 0.02, 20), { p: [0, 0, 0.855], r: HZ }));
    T.glowMesh(K, sphere(0.06, 14, 10), 'core', { p: [0, 0, 0.86], s: [1, 1, 0.45], name: 'lensCore' });
    sprite(K, 'lancetHalo', 0xd8f4ff, 1.0, 0.3, { p: [0, 0, 0.9], name: 'lensHalo' });
    T.glowMesh(K, sphere(0.045, 12, 8), 'core', { p: [0, 0.26, 0.86], s: [1, 1, 0.45], minTier: 5, name: 'lensCore2' });
    const cr = T.group(K, 'crystal', { minTier: 5, p: [0, 0.13, 1.12] });
    T.glowMesh(cr, new THREE.OctahedronGeometry(0.07, 0), 'core', { s: [0.8, 0.8, 1.8], name: 'crystalGem' });
    T.glowMesh(cr, torus(0.1, 0.006, 3, 24), 'accent', { name: 'crystalRing' });
    T.glowMesh(K, sphere(0.02, 8, 6), 'accent', { p: [0.12, 0.08, -0.47], name: 'laserEye' });
    T.muzzle(K, [0, 0, 0.9]);
    T.muzzle(K, [0, 0.26, 0.9]);
    return {
      update(dt, s, R) {
        const t = s.time ?? R.t, c = chargeOf(s);
        const pulse = 1 + Math.sin(t * (6 + c * 14)) * 0.12 * (0.3 + c);
        const k = (0.6 + c * 0.9) * pulse;
        R.nodes.lensCore.scale.set(k, k, k * 0.45);
        R.nodes.lensHalo.scale.setScalar(0.04 + c * c * 0.26 * pulse);
        if (R.tier === 5) {
          R.nodes.lensCore2.scale.set(k * 0.9, k * 0.9, k * 0.4);
          const cr = R.nodes.crystal;
          cr.rotation.z += dt * (1 + c * 4); cr.position.y = 0.13 + Math.sin(t * 2) * 0.02;
          R.nodes.crystalGem.rotation.z = t * 0.5;
        }
      },
    };
  }, { base: 'plinth', radius: 0.6, recoil: 0.01, pitchY: 0.44 });
}

// ================================================================== 3. Longbow railgun
export function tower_rail() {
  return towerRig('rail', (T) => {
    T.parts(T.yaw, (P) => {
      P.add('gunmetal', cyl(0.28, 0.32, 0.1, 18), { p: [0, 0.05, 0] });
      for (const sx of [-1, 1]) P.add('olive', prism([[-0.22, 0], [0.22, 0], [0.1, 0.36], [-0.1, 0.36]], 0.07, 0.015), { p: [sx * 0.3, 0.06, 0], r: [0, PI / 2, 0] });
      P.add('steel', cyl(0.05, 0.05, 0.72, 12), { p: [0, 0.34, 0], r: HX });
      P.add('dark', rbox(0.3, 0.16, 0.26, 0.02), { p: [0, 0.16, -0.24] });
      for (const sx of [-1, 1]) P.add('steel', cyl(0.025, 0.025, 0.36, 8), { p: [sx * 0.18, 0.2, -0.16], r: [0.9, 0, 0] });
    });
    T.pitch.position.y = 0.34;
    const K = T.kick;
    const GAP = 0.075;
    // receiver + capacitor banks
    T.parts(K, (P) => {
      P.add('olive', rbox(0.36, 0.32, 0.9, 0.05), { p: [0, 0, -0.15] });
      P.add('dark', rbox(0.28, 0.06, 0.6, 0.02), { p: [0, 0.17, -0.2] });
      P.add('gunmetal', rbox(0.32, 0.28, 0.24, 0.03), { p: [0, 0, 0.38] });
      for (const sx of [-1, 1]) for (const dy of [-0.08, 0.08]) {
        P.add('gunmetal', cyl(0.07, 0.07, 0.62, 14), { p: [sx * 0.25, dy, -0.16], r: HZ });
        for (let k = 0; k < 5; k++) P.add('copper', torus(0.072, 0.013, 5, 14), { p: [sx * 0.25, dy, -0.4 + k * 0.12] });
      }
      P.add('hazard', box(0.37, 0.05, 0.06), { p: [0, 0.06, -0.57], uv: 0.25 });
      P.add('rubber', tube([[0.18, -0.12, -0.5], [0.1, -0.2, -0.2], [0.05, -0.14, 0.25]], 0.022, 12, 5));
    });
    T.parts(K, (P) => { for (const sx of [-1, 1]) for (const dy of [-0.08, 0.08]) P.add('accent', cyl(0.05, 0.05, 0.02, 12), { p: [sx * 0.25, dy, 0.155], r: HZ }); });
    const rails = (P, L, slot, clamps) => {
      for (const sx of [-1, 1]) {
        P.add(slot, rbox(0.07, 0.18, L, 0.015), { p: [sx * GAP, 0, 0.45 + L / 2] });
        P.add('gunmetal', box(0.025, 0.1, L - 0.12), { p: [sx * (GAP + 0.042), 0, 0.45 + L / 2] });
      }
      for (let k = 0; k < clamps; k++) {
        const z = 0.62 + (k / (clamps - 1)) * (L - 0.34);
        P.add('gunmetal', rbox(GAP * 2 + 0.16, 0.05, 0.08, 0.015), { p: [0, 0.105, z] });
        P.add('gunmetal', rbox(GAP * 2 + 0.16, 0.05, 0.08, 0.015), { p: [0, -0.105, z] });
        for (const sx of [-1, 1]) P.add('gunmetal', box(0.03, 0.26, 0.08), { p: [sx * (GAP + 0.075), 0, z] });
      }
      P.add('gunmetal', rbox(GAP * 2 + 0.2, 0.28, 0.12, 0.03), { p: [0, 0, 0.45 + L - 0.04] });
      P.add('dark', box(GAP * 2 - 0.07, 0.1, 0.02), { p: [0, 0, 0.45 + L + 0.025] });
    };
    T.parts(K, (P) => rails(P, 1.9, 'steel', 4), { maxTier: 2 });
    T.parts(K, (P) => {
      rails(P, 2.35, 'steel', 5);
      // scope
      P.add('gunmetal', cyl(0.05, 0.05, 0.46, 12), { p: [0, 0.27, -0.06], r: HZ });
      P.add('gunmetal', cyl(0.07, 0.05, 0.1, 12), { p: [0, 0.27, 0.21], r: HZ });
      P.add('dark', box(0.05, 0.08, 0.05), { p: [0, 0.2, -0.12] });
      P.add('dark', box(0.05, 0.08, 0.05), { p: [0, 0.2, 0.08] });
    }, { minTier: 3, maxTier: 4 });
    T.glowMesh(K, cyl(0.055, 0.055, 0.01, 12), 'accent', { p: [0, 0.27, 0.265], r: HZ, minTier: 3, maxTier: 4, name: 'scopeLens' });
    // Mk II: receiver armour
    T.parts(K, (P) => {
      for (const sx of [-1, 1]) {
        P.add('plate', plate(0.7, 0.24, 0.04, 0.06), { p: [sx * 0.345, 0, -0.16], r: [0, sx * PI / 2, 0] });
        P.add('accentPaint', box(0.02, 0.025, 0.6), { p: [sx * 0.37, 0.06, -0.16] });
      }
    }, { minTier: 2, maxTier: 4 });
    // Mk V: open energy rails + white shroud
    T.parts(K, (P) => {
      P.add('plate', rbox(0.6, 0.38, 1.0, 0.1), { p: [0, 0, -0.15] });
      P.add('plate', prism([[-0.24, 0], [0.24, 0], [0.14, 0.13], [-0.14, 0.13]], 0.9, 0.02), { p: [0, 0.18, -0.15] });
      P.add('plate', rbox(0.4, 0.3, 0.26, 0.06), { p: [0, 0, 0.4] });
      for (const sx of [-1, 1]) {
        P.add('plate', prism([[0, -0.11], [2.3, -0.05], [2.42, 0.0], [2.3, 0.05], [0, 0.11]], 0.06, 0.015), { p: [sx * 0.11, 0, 0.45], r: [0, -PI / 2, 0] });
        P.add('gunmetal', box(0.025, 0.06, 2.2), { p: [sx * 0.15, 0, 1.55] });
      }
      for (const z of [0.7, 1.45, 2.2]) P.add('gunmetal', torus(0.17, 0.025, 6, 22), { p: [0, 0, z], s: [1, 0.75, 1] });
      P.add('plate', capsule(0.055, 0.32, 4, 12), { p: [0, 0.3, -0.05], r: HZ });
    }, { minTier: 5 });
    T.parts(K, (P) => {
      for (const sx of [-1, 1]) P.add('accent', box(0.012, 0.04, 2.25), { p: [sx * 0.078, 0, 1.58] });
      P.add('accent', box(0.48, 0.014, 0.02), { p: [0, 0.2, 0.25] });
      P.add('accent', cyl(0.058, 0.058, 0.02, 12), { p: [0, 0.3, 0.17], r: HZ });
    }, { minTier: 5 });
    T.glowMesh(K, cyl(0.022, 0.022, 2.25, 10), 'core', { p: [0, 0, 1.6], r: HZ, minTier: 5, name: 'railCore' });
    // charge fill: glowing strips (inner gap + outer rail faces) growing from the breech to the tip
    const strip = (L, gap, w) => {
      const P = new Parts(1);
      P.add('g', box(gap, 0.07, L), { p: [0, 0, L / 2] });
      for (const sx of [-1, 1]) P.add('g', box(0.008, 0.03, L), { p: [sx * w, 0.04, L / 2] });
      return P.merge().g;
    };
    T.glowMesh(K, strip(1.85, 0.07, GAP + 0.056), 'accent', { p: [0, 0, 0.47], maxTier: 2, name: 'chargeA' });
    T.glowMesh(K, strip(2.3, 0.07, GAP + 0.056), 'accent', { p: [0, 0, 0.47], minTier: 3, maxTier: 4, name: 'chargeB' });
    T.glowMesh(K, strip(2.3, 0.05, 0.175), 'core', { p: [0, 0, 0.42], minTier: 5, name: 'chargeC' });
    sprite(K, 'railTip', 0xcfe8ff, 1.4, 0.4, { p: [0, 0, 2.4], name: 'railTip' });
    T.glowMesh(K, sphere(0.024, 8, 6), 'accent', { p: [0.14, 0.15, -0.56], name: 'railEye' });
    T.muzzle(K, [0, 0, 2.4]);
    const MZ = [[[0, 0, 2.4]], [[0, 0, 2.4]], [[0, 0, 2.85]], [[0, 0, 2.85]], [[0, 0, 2.9]]];
    return {
      update(dt, s, R) {
        placeMuzzles(R, MZ);
        const c = chargeOf(s), N = R.nodes;
        const z = Math.max(0.002, c);
        N.chargeA.scale.z = z; N.chargeB.scale.z = z; N.chargeC.scale.z = z;
        N.railTip.position.z = N.muzzle0.position.z - 0.05;
        N.railTip.scale.setScalar(c > 0.98 ? 0.3 + Math.sin((s.time ?? R.t) * 30) * 0.06 : 0.001 + c * c * 0.15 + R.fireFlash * 1.2);
        if (R.tier === 5) N.railCore.scale.set(1 + c * 0.8, 1, 1 + c * 0.8);
      },
    };
  }, { base: 'tripod', radius: 0.75, recoil: 0.3, pitchY: 0.34, pitchMax: 0.8 });
}

// ================================================================== 4. Skyhammer missile battery
export function tower_missile() {
  const PX = 0.37, TUBES = [[-0.1, 0.1], [0.1, 0.1], [-0.1, -0.1], [0.1, -0.1]];
  return towerRig('missile', (T) => {
    T.parts(T.yaw, (P) => {
      P.add('gunmetal', cyl(0.36, 0.4, 0.1, 22), { p: [0, 0.05, 0] });
      P.add('olive', rbox(0.34, 0.3, 0.42, 0.04), { p: [0, 0.24, -0.08] });
      P.add('steel', cyl(0.05, 0.05, 0.96, 12), { p: [0, 0.44, 0], r: HX });
      for (const sx of [-1, 1]) P.add('gunmetal', prism([[-0.14, 0], [0.14, 0], [0.07, 0.38], [-0.07, 0.38]], 0.06, 0.012), { p: [sx * 0.15, 0.08, 0], r: [0, PI / 2, 0] });
      // radar mast
      P.add('steel', cyl(0.025, 0.03, 0.5, 8), { p: [0, 0.6, -0.26] });
      P.add('gunmetal', cyl(0.05, 0.05, 0.06, 10), { p: [0, 0.86, -0.26] });
      P.add('rubber', tube([[0.08, 0.3, -0.3], [0.04, 0.5, -0.3], [0.02, 0.8, -0.27]], 0.012, 10, 5));
    });
    T.parts(T.yaw, (P) => {
      P.add('plate', rbox(0.38, 0.32, 0.46, 0.06), { p: [0, 0.24, -0.08] });
      P.add('accentPaint', box(0.39, 0.03, 0.2), { p: [0, 0.3, -0.08] });
    }, { minTier: 2 });
    const radar = T.group(T.yaw, 'skyRadar', { p: [0, 0.9, -0.26] });
    T.parts(radar, (P) => {
      P.add('gunmetal', box(0.05, 0.08, 0.05), { p: [0, 0.02, 0] });
      P.add('olive', rbox(0.46, 0.14, 0.03, 0.01), { p: [0, 0.1, 0.02], r: [-0.25, 0, 0] });
      for (let k = 0; k < 5; k++) P.add('dark', box(0.06, 0.09, 0.01), { p: [-0.18 + k * 0.09, 0.1, 0.038], r: [-0.25, 0, 0] });
    }, { maxTier: 4 });
    T.parts(radar, (P) => {
      P.add('gunmetal', box(0.05, 0.08, 0.05), { p: [0, 0.02, 0] });
      P.add('plate', rbox(0.56, 0.18, 0.04, 0.015), { p: [0, 0.12, 0.02], r: [-0.25, 0, 0] });
      P.add('accent', box(0.48, 0.02, 0.01), { p: [0, 0.12, 0.045], r: [-0.25, 0, 0] });
    }, { minTier: 5 });
    T.glowMesh(radar, sphere(0.02, 8, 6), 'accent', { p: [0, 0.2, 0.03], name: 'radarLed' });

    T.pitch.position.y = 0.44;
    const K = T.kick;
    // central elevation cradle
    T.parts(K, (P) => {
      P.add('gunmetal', rbox(0.2, 0.22, 0.5, 0.03), { p: [0, 0, 0] });
      for (const sx of [-1, 1]) P.add('steel', cyl(0.07, 0.07, 0.06, 14), { p: [sx * 0.13, 0, 0], r: HX });
    });
    const pod = (P, x, shell, w, len, extra) => {
      P.add(shell, rbox(w, w, len, 0.04), { p: [x, 0, -0.02] });
      P.add('gunmetal', rbox(w - 0.04, w - 0.04, 0.04, 0.01), { p: [x, 0, len / 2 - 0.02] });
      P.add('dark', rbox(w * 0.7, 0.04, len * 0.6, 0.01), { p: [x, w / 2, -0.05] });
      for (const [dx, dy] of TUBES) {
        P.add('steel', torus(0.07, 0.014, 6, 16), { p: [x + dx, dy, len / 2] });
        P.add('dark', cyl(0.068, 0.068, 0.05, 14), { p: [x + dx, dy, len / 2 - 0.02], r: HZ });
      }
      if (extra) extra(P);
    };
    const noses = (P, x, z) => {
      for (const [dx, dy] of TUBES) {
        P.add('white', lathe([[0.055, 0], [0.05, 0.05], [0.035, 0.1], [0.015, 0.13], [0.0, 0.14]], 14), { p: [x + dx, dy, z], r: HZ });
        P.add('hazard', cyl(0.056, 0.056, 0.02, 14), { p: [x + dx, dy, z + 0.005], r: HZ, uv: 0.15 });
      }
    };
    // Mk I-II: pod A + targeting box on the left; Mk III-IV: pods A+B; Mk V: big white pods
    T.parts(K, (P) => {
      pod(P, PX, 'olive', 0.42, 0.72);
      P.add('olive', rbox(0.2, 0.22, 0.34, 0.03), { p: [-0.22, 0.02, 0.04] });
      P.add('glass', cyl(0.06, 0.06, 0.02, 14), { p: [-0.22, 0.02, 0.22], r: HZ });
      P.add('hazard', box(0.04, 0.42, 0.3), { p: [PX + 0.21, 0, -0.1], uv: 0.25 });
    }, { maxTier: 2 });
    T.parts(K, (P) => { pod(P, PX, 'olive', 0.42, 0.72); pod(P, -PX, 'olive', 0.42, 0.72); for (const sx of [-1, 1]) P.add('hazard', box(0.04, 0.42, 0.3), { p: [sx * (PX + 0.21), 0, -0.1], uv: 0.25 }); }, { minTier: 3, maxTier: 4 });
    T.parts(K, (P) => {
      pod(P, PX + 0.02, 'plate', 0.5, 0.86);
      pod(P, -PX - 0.02, 'plate', 0.5, 0.86);
      for (const sx of [-1, 1]) {
        P.add('plate', prism([[0, 0], [0.4, 0], [0.4, 0.06], [0.1, 0.16]], 0.03, 0.008), { p: [sx * (PX + 0.27), -0.2, 0.0], r: [0, -PI / 2, 0] });
        P.add('gunmetal', rbox(0.06, 0.52, 0.12, 0.02), { p: [sx * (PX + 0.27), 0, -0.3] });
      }
    }, { minTier: 5 });
    T.parts(K, (P) => { // Mk II armour panels on the pod sides
      for (const sx of [-1, 1]) P.add('plate', plate(0.5, 0.3, 0.03, 0.06), { p: [sx * (PX + 0.225), 0, -0.04], r: [0, sx * PI / 2, 0] });
      P.add('accentPaint', box(0.02, 0.04, 0.4), { p: [PX + 0.24, 0.1, -0.04] });
      P.add('accentPaint', box(0.02, 0.04, 0.4), { p: [-PX - 0.24, 0.1, -0.04] });
    }, { minTier: 2, maxTier: 4 });
    T.parts(K, (P) => { noses(P, PX, 0.28); }, { maxTier: 2 });
    T.parts(K, (P) => { noses(P, PX, 0.28); noses(P, -PX, 0.28); }, { minTier: 3, maxTier: 4 });
    T.parts(K, (P) => { noses(P, PX + 0.02, 0.35); noses(P, -PX - 0.02, 0.35); }, { minTier: 5 });
    T.parts(K, (P) => { for (const sx of [-1, 1]) for (const [dx, dy] of TUBES) P.add('accent', torus(0.075, 0.01, 4, 18), { p: [sx * (PX + 0.02) + dx, dy, 0.44] }); }, { minTier: 5, name: 'tubeRims' });
    T.parts(K, (P) => { for (const sx of [-1, 1]) P.add('core', box(0.012, 0.3, 0.012), { p: [sx * (PX + 0.02), 0, 0.44] }); }, { minTier: 5 });
    T.parts(K, (P) => { for (const sx of [-1, 1]) P.add('accent', box(0.3, 0.015, 0.012), { p: [sx * PX, 0.215, 0.34] }); }, { minTier: 3, maxTier: 4 });
    // muzzles: pod A tubes 0..3, pod B tubes 4..7 (Mk I-II reuse pod A)
    for (let i = 0; i < 8; i++) T.muzzle(K, [PX + TUBES[i % 4][0], TUBES[i % 4][1], 0.45]);
    const row = (sx, z) => TUBES.map(([dx, dy]) => [sx + dx, dy, z]);
    const MZ = [
      [...row(PX, 0.42), ...row(PX, 0.42)], [...row(PX, 0.42), ...row(PX, 0.42)],
      [...row(PX, 0.42), ...row(-PX, 0.42)], [...row(PX, 0.42), ...row(-PX, 0.42)],
      [...row(PX + 0.02, 0.48), ...row(-PX - 0.02, 0.48)],
    ];
    return {
      update(dt, s, R) {
        placeMuzzles(R, MZ);
        R.nodes.skyRadar.rotation.y = Math.sin((s.time ?? R.t) * 0.9) * 1.1;
        R.nodes.radarLed.visible = ((s.time ?? R.t) % 0.8) < 0.4;
      },
    };
  }, { base: 'plinth', radius: 0.7, recoil: 0.04, pitchY: 0.44, pitchMax: 1.2, stowPitch: 0.3 });
}

// ================================================================== 5. Breacher AP cannon
export function tower_cannon() {
  return towerRig('cannon', (T) => {
    const hull = (P, slot, trim) => {
      P.add(slot, rbox(0.66, 0.3, 0.66, 0.05), { p: [0, 0.24, -0.08] });
      P.add(slot, prism([[-0.3, 0], [0.3, 0], [0.24, 0.16], [-0.24, 0.16]], 0.6, 0.02), { p: [0, 0.38, -0.1] });
      P.add(slot, plate(0.62, 0.3, 0.06, 0.08), { p: [0, 0.22, 0.27], r: [-0.5, 0, 0] });
      P.add(trim, box(0.4, 0.04, 0.4), { p: [0, 0.55, -0.12] });
    };
    T.parts(T.yaw, (P) => {
      P.add('gunmetal', cyl(0.36, 0.4, 0.1, 22), { p: [0, 0.05, 0] });
      P.add('steel', cyl(0.05, 0.05, 0.64, 12), { p: [0, 0.34, 0.12], r: HX });
      // shell rack on the right flank
      P.add('gunmetal', rbox(0.1, 0.26, 0.5, 0.02), { p: [0.4, 0.22, -0.1] });
      for (let k = 0; k < 4; k++) {
        P.add('copper', cyl(0.035, 0.035, 0.3, 10), { p: [0.47, 0.13 + (k % 2) * 0.09, -0.2 + Math.floor(k / 2) * 0.18], r: [0, 0, 0] });
      }
      P.add('gunmetal', box(0.03, 0.03, 0.5), { p: [0.49, 0.28, -0.1] });
      P.add('gunmetal', box(0.03, 0.03, 0.5), { p: [0.49, 0.06, -0.1] });
    });
    T.parts(T.yaw, (P) => { for (let k = 0; k < 4; k++) P.add('steel', cyl(0.0, 0.035, 0.08, 10), { p: [0.47, 0.32 + (k % 2) * 0.09, -0.2 + Math.floor(k / 2) * 0.18] }); });
    T.parts(T.yaw, (P) => hull(P, 'olive', 'dark'), { maxTier: 4 });
    T.parts(T.yaw, (P) => hull(P, 'plate', 'gunmetal'), { minTier: 5 });
    T.parts(T.yaw, (P) => { // Mk II applique armour
      for (const sx of [-1, 1]) P.add('plate', plate(0.6, 0.26, 0.05, 0.07), { p: [sx * -0.355, 0.26, -0.08], r: [0, sx * PI / 2, 0] });
      P.add('accentPaint', box(0.02, 0.04, 0.5), { p: [-0.385, 0.32, -0.08] });
    }, { minTier: 2, maxTier: 4 });
    T.parts(T.yaw, (P) => { // Mk III autoloader on the back
      P.add('gunmetal', rbox(0.44, 0.24, 0.26, 0.03), { p: [0, 0.36, -0.52] });
      P.add('dark', rbox(0.36, 0.06, 0.2, 0.02), { p: [0, 0.5, -0.52] });
      P.add('steel', tube([[0.15, 0.4, -0.4], [0.2, 0.46, -0.2], [0.12, 0.5, 0.0]], 0.035, 10, 6));
      for (let k = 0; k < 3; k++) P.add('hazard', box(0.06, 0.2, 0.02), { p: [-0.14 + k * 0.14, 0.36, -0.655], uv: 0.2 });
    }, { minTier: 3, maxTier: 4 });
    T.parts(T.yaw, (P) => {
      P.add('plate', rbox(0.5, 0.26, 0.3, 0.05), { p: [0, 0.36, -0.54] });
      P.add('accent', box(0.4, 0.02, 0.01), { p: [0, 0.4, -0.695] });
    }, { minTier: 5 });
    T.parts(T.yaw, (P) => { for (let k = 0; k < 3; k++) P.add('accent', box(0.08, 0.02, 0.02), { p: [-0.14 + k * 0.14, 0.44, -0.66] }); }, { minTier: 3, maxTier: 4 });

    T.pitch.position.y = 0.34;
    T.pitch.position.z = 0.12;
    const K = T.kick;
    const mantlet = (P, slot) => {
      P.add(slot, rbox(0.42, 0.3, 0.22, 0.06), { p: [0, 0, 0.24] });
      P.add('gunmetal', cyl(0.13, 0.15, 0.12, 18), { p: [0, 0, 0.38], r: HZ });
    };
    T.parts(K, (P) => mantlet(P, 'olive'), { maxTier: 4 });
    T.parts(K, (P) => { mantlet(P, 'plate'); P.add('plate', rbox(0.5, 0.3, 0.24, 0.06), { p: [0, 0, 0.24] }); }, { minTier: 5 });
    const barrel = (P, x, len, r) => {
      P.add('gunmetal', cyl(r * 1.25, r * 1.3, 0.24, 16), { p: [x, 0, 0.52], r: HZ });
      P.add('gunmetal', lathe([[r * 1.05, 0], [r, len * 0.5], [r * 0.95, len]], 16), { p: [x, 0, 0.6], r: HZ });
      P.add('steel', cyl(r * 1.2, r * 1.2, 0.04, 16), { p: [x, 0, 0.6 + len * 0.55], r: HZ });
      // muzzle brake: slotted block
      const zb = 0.6 + len + 0.08;
      P.add('gunmetal', rbox(r * 3.2, r * 1.7, 0.2, 0.02), { p: [x, 0, zb] });
      for (const sx of [-1, 1]) for (const dz of [-0.05, 0.05]) P.add('dark', box(0.02, r * 1.2, 0.05), { p: [x + sx * r * 1.62, 0, zb + dz] });
      P.add('dark', cyl(r * 0.7, r * 0.7, 0.01, 12), { p: [x, 0, zb + 0.101], r: HZ });
    };
    T.parts(K, (P) => barrel(P, 0, 0.45, 0.115), { maxTier: 2 });
    T.parts(K, (P) => barrel(P, 0, 0.72, 0.115), { minTier: 3, maxTier: 4 });
    T.parts(K, (P) => { barrel(P, 0.15, 0.7, 0.085); barrel(P, -0.15, 0.7, 0.085); }, { minTier: 5 });
    // Mk V glowing breech + brake vents
    T.parts(K, (P) => {
      for (const sx of [-1, 1]) {
        P.add('core', torus(0.11, 0.018, 6, 18), { p: [sx * 0.15, 0, 0.46] });
        P.add('core', box(0.01, 0.08, 0.1), { p: [sx * 0.15 + sx * 0.14, 0, 1.38] });
      }
      P.add('core', box(0.34, 0.03, 0.01), { p: [0, 0.08, 0.36] });
    }, { minTier: 5, name: 'breechGlow' });
    T.parts(K, (P) => {
      P.add('accent', torus(0.135, 0.014, 4, 18), { p: [0, 0, 0.62] });
    }, { minTier: 3, maxTier: 4 });
    T.glowMesh(K, sphere(0.022, 8, 6), 'accent', { p: [0.16, 0.1, 0.36], name: 'canEye' });
    sprite(K, 'cannonFlash', 0xffc070, 2, 0.6, { p: [0, 0, 1.3], name: 'canFlash' });
    T.muzzle(K, [0, 0, 1.3]);
    T.muzzle(K, [0, 0, 1.3]);
    const MZ = [[[0, 0, 1.25], [0, 0, 1.25]], [[0, 0, 1.25], [0, 0, 1.25]], [[0, 0, 1.52], [0, 0, 1.52]], [[0, 0, 1.52], [0, 0, 1.52]], [[0.15, 0, 1.5], [-0.15, 0, 1.5]]];
    return {
      update(dt, s, R) {
        placeMuzzles(R, MZ);
        const f = R.nodes.canFlash;
        f.position.z = R.nodes.muzzle0.position.z;
        f.scale.setScalar(0.001 + R.fireFlash * R.fireFlash * 0.9);
      },
    };
  }, { base: 'plinth', radius: 0.66, recoil: 0.25, pitchY: 0.34, pitchMax: 0.6 });
}

// ================================================================== 6. Thunderclap howitzer
export function tower_howitzer() {
  return towerRig('howitzer', (T) => {
    T.parts(T.yaw, (P) => {
      P.add('gunmetal', cyl(0.5, 0.54, 0.1, 24), { p: [0, 0.05, 0] });
      P.add('olive', rbox(0.7, 0.14, 0.8, 0.04), { p: [0, 0.16, -0.05] });
      for (const sx of [-1, 1]) {
        P.add('olive', prism([[-0.38, 0], [0.3, 0], [0.12, 0.56], [-0.14, 0.58]], 0.07, 0.015), { p: [sx * 0.27, 0.22, 0], r: [0, PI / 2, 0] });
        P.add('steel', cyl(0.1, 0.1, 0.06, 16), { p: [sx * 0.3, 0.75, 0], r: HX });
        // split trail with spades
        P.add('olive', tube([[sx * 0.2, 0.18, -0.3], [sx * 0.45, 0.13, -0.75], [sx * 0.7, 0.06, -1.05]], 0.055, 12, 8));
        P.add('gunmetal', prism([[-0.16, 0], [0.16, 0], [0.1, 0.22], [-0.1, 0.22]], 0.04, 0.01), { p: [sx * 0.72, -0.12, -1.08], r: [0.3, sx * 0.55, 0] });
        P.add('hazard', cyl(0.06, 0.06, 0.08, 10), { p: [sx * 0.45, 0.13, -0.75], r: [PI / 2, 0, sx * 0.45], uv: 0.15 });
        // front stabiliser jack
        P.add('steel', cyl(0.035, 0.035, 0.3, 10), { p: [sx * 0.38, 0.08, 0.38] });
        P.add('gunmetal', cyl(0.09, 0.1, 0.04, 12), { p: [sx * 0.38, -0.06, 0.38] });
      }
      P.add('dark', rbox(0.3, 0.2, 0.24, 0.03), { p: [0, 0.32, -0.32] });
    });
    T.parts(T.yaw, (P) => { // Mk II: gun shield
      for (const sx of [-1, 1]) {
        P.add('plate', plate(0.32, 0.5, 0.04, 0.08), { p: [sx * 0.32, 0.6, 0.36], r: [-0.15, sx * 0.35, 0] });
        P.add('accentPaint', box(0.04, 0.3, 0.05), { p: [sx * 0.36, 0.62, 0.38], r: [-0.15, sx * 0.35, 0] });
      }
    }, { minTier: 2, maxTier: 4 });
    T.parts(T.yaw, (P) => { // Mk III: shell loader tray + ammo rack
      P.add('gunmetal', rbox(0.2, 0.3, 0.3, 0.03), { p: [-0.42, 0.35, -0.25] });
      for (let k = 0; k < 3; k++) P.add('copper', cyl(0.04, 0.04, 0.26, 10), { p: [-0.42, 0.35, -0.36 + k * 0.11], r: HZ });
      P.add('steel', box(0.3, 0.03, 0.06), { p: [-0.25, 0.48, -0.25] });
    }, { minTier: 3 });
    T.parts(T.yaw, (P) => { // Mk V: white armoured cradle
      for (const sx of [-1, 1]) P.add('plate', prism([[-0.42, 0], [0.34, 0], [0.14, 0.62], [-0.16, 0.64]], 0.05, 0.015), { p: [sx * 0.33, 0.2, 0], r: [0, PI / 2, 0] });
      P.add('plate', rbox(0.76, 0.1, 0.84, 0.04), { p: [0, 0.2, -0.05] });
    }, { minTier: 5 });
    T.parts(T.yaw, (P) => { for (const sx of [-1, 1]) P.add('accent', box(0.01, 0.03, 0.5), { p: [sx * 0.36, 0.45, -0.02] }); }, { minTier: 5 });

    T.pitch.position.y = 0.75;
    const K = T.kick;
    T.parts(K, (P) => {
      P.add('gunmetal', rbox(0.4, 0.4, 0.52, 0.05), { p: [0, 0, -0.12] });
      P.add('dark', cyl(0.1, 0.1, 0.02, 16), { p: [0, 0, -0.375], r: HZ });
      P.add('steel', box(0.04, 0.2, 0.06), { p: [0.12, 0, -0.38] });
      P.add('gunmetal', rbox(0.4, 0.2, 0.3, 0.03), { p: [0, 0.0, 0.25] });
    });
    // recuperators (above) + hydraulic rods
    T.parts(K, (P) => {
      for (const sx of [-1, 1]) {
        P.add('steel', cyl(0.06, 0.06, 0.9, 12), { p: [sx * 0.1, 0.2, 0.4], r: HZ });
        P.add('gunmetal', cyl(0.07, 0.07, 0.05, 12), { p: [sx * 0.1, 0.2, 0.85], r: HZ });
        P.add('steel', cyl(0.025, 0.025, 0.5, 8), { p: [sx * 0.1, 0.2, 1.05], r: HZ });
      }
    }, { maxTier: 4 });
    T.parts(K, (P) => P.add('steel', cyl(0.055, 0.055, 0.8, 12), { p: [0, -0.19, 0.4], r: HZ }), { minTier: 3, maxTier: 4 });
    const L = 1.9;
    T.parts(K, (P) => {
      P.add('olive', lathe([[0.15, 0], [0.14, 0.4], [0.115, L]], 18), { p: [0, 0, 0.3], r: HZ });
      P.add('gunmetal', cyl(0.165, 0.165, 0.08, 16), { p: [0, 0, 0.75], r: HZ });
      // double-baffle muzzle brake
      P.add('gunmetal', cyl(0.15, 0.15, 0.3, 16), { p: [0, 0, 0.3 + L + 0.1], r: HZ });
      for (const z of [0.04, 0.17]) P.add('gunmetal', rbox(0.46, 0.2, 0.07, 0.02), { p: [0, 0, 0.3 + L + z] });
      P.add('dark', cyl(0.1, 0.1, 0.01, 14), { p: [0, 0, 0.3 + L + 0.245], r: HZ });
    }, { maxTier: 4 });
    T.parts(K, (P) => P.add('hazard', cyl(0.13, 0.13, 0.06, 16), { p: [0, 0, 1.6], r: HZ, uv: 0.2 }), { maxTier: 4 });
    // Mk V: electromagnetic coil barrel
    T.parts(K, (P) => {
      P.add('plate', rbox(0.46, 0.44, 0.58, 0.07), { p: [0, 0, -0.1] });
      P.add('gunmetal', cyl(0.08, 0.08, L + 0.1, 14), { p: [0, 0, 0.3 + L / 2], r: HZ });
      for (const sx of [-1, 1]) P.add('plate', rbox(0.06, 0.1, L, 0.015), { p: [sx * 0.15, 0, 0.3 + L / 2] });
      for (let k = 0; k < 7; k++) P.add('gunmetal', cyl(0.18, 0.18, 0.08, 18), { p: [0, 0, 0.55 + k * 0.25], r: HZ });
      P.add('plate', cyl(0.14, 0.19, 0.22, 18), { p: [0, 0, 0.3 + L + 0.12], r: HZ });
    }, { minTier: 5 });
    T.parts(K, (P) => {
      for (let k = 0; k < 7; k++) P.add('accent', torus(0.185, 0.016, 4, 22), { p: [0, 0, 0.6 + k * 0.25] });
      P.add('core', cyl(0.06, 0.06, L, 10), { p: [0, 0, 0.3 + L / 2], r: HZ });
      P.add('core', torus(0.15, 0.022, 6, 22), { p: [0, 0, 0.3 + L + 0.24] });
    }, { minTier: 5, name: 'coils' });
    T.glowMesh(K, torus(0.22, 0.014, 4, 24), 'accent', { p: [0, 0, 0.26], minTier: 3, maxTier: 4, name: 'howRing' });
    T.glowMesh(K, sphere(0.024, 8, 6), 'accent', { p: [0.2, 0.15, 0.25], name: 'howEye' });
    sprite(K, 'howFlash', 0xffc070, 2, 1, { p: [0, 0, 0.3 + L + 0.3], name: 'howFlash' });
    T.muzzle(K, [0, 0, 0.3 + L + 0.3]);
    return {
      update(dt, s, R) {
        R.nodes.howFlash.scale.setScalar(0.001 + R.fireFlash * R.fireFlash * 1.4);
        if (R.tier === 5) { const c = R.nodes.coils; const k = 1 + Math.sin((s.time ?? R.t) * 5) * 0.03; c.scale.set(k, k, 1); }
      },
    };
  }, { base: 'pad', radius: 1.1, recoil: 0.22, pitchY: 0.75, pitchMin: 0.2, pitchMax: 1.25, stowPitch: 0.3 });
}

// ================================================================== 7. Corroder acid lobber
export function tower_corroder() {
  return towerRig('corroder', (T) => {
    const acid = glow('acid', 0x7dff3a, 3), acidHot = glow('acidHot', 0xd8ff9a, 4);
    const acidGlass = additiveMat('acidGlass', 0x7dff3a, 0.6, { opacity: 0.22 });
    const TX = [-0.25, 0.25], TZ = -0.24;
    T.parts(T.yaw, (P) => {
      P.add('gunmetal', cyl(0.32, 0.36, 0.1, 20), { p: [0, 0.05, 0] });
      P.add('steel', cyl(0.04, 0.04, 0.5, 10), { p: [0, 0.38, 0.06], r: HX });
      for (const x of TX) {
        P.add('gunmetal', cyl(0.11, 0.12, 0.06, 14), { p: [x, 0.14, TZ] });
        P.add('gunmetal', cyl(0.11, 0.1, 0.06, 14), { p: [x, 0.62, TZ] });
        for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4; P.add('steel', cyl(0.012, 0.012, 0.44, 6), { p: [x + Math.cos(a) * 0.1, 0.38, TZ + Math.sin(a) * 0.1] }); }
        P.add('steel', cyl(0.025, 0.025, 0.06, 8), { p: [x, 0.68, TZ] });
        P.add('rubber', tube([[x, 0.7, TZ], [x * 0.7, 0.78, TZ + 0.12], [x * 0.3, 0.5, 0.0]], 0.022, 12, 6));
      }
    });
    T.parts(T.yaw, (P) => {
      P.add('olive', rbox(0.42, 0.32, 0.48, 0.05), { p: [0, 0.27, 0.02] });
      P.add('hazard', box(0.43, 0.05, 0.3), { p: [0, 0.18, 0.04], uv: 0.25 });
    }, { maxTier: 4 });
    T.parts(T.yaw, (P) => {
      P.add('plate', rbox(0.46, 0.34, 0.52, 0.07), { p: [0, 0.27, 0.02] });
      P.add('accentPaint', box(0.47, 0.03, 0.3), { p: [0, 0.2, 0.04] });
    }, { minTier: 5 });
    T.parts(T.yaw, (P) => { // Mk II: hazard plating around the tanks
      for (const x of TX) P.add('plate', plate(0.2, 0.3, 0.03, 0.05), { p: [x + Math.sign(x) * 0.12, 0.38, TZ], r: [0, Math.sign(x) * PI / 2, 0] });
    }, { minTier: 2, maxTier: 4 });
    // acid tanks: glowing liquid inside a glass sleeve
    fx(T.yaw, acid, (P) => { for (const x of TX) P.add('g', cyl(0.075, 0.075, 0.42, 14), { p: [x, 0.37, TZ] }); }, { name: 'acidTanks' });
    fx(T.yaw, acidGlass, (P) => { for (const x of TX) P.add('g', cyl(0.095, 0.095, 0.46, 16, true), { p: [x, 0.38, TZ] }); }, { name: 'acidGlass' }).children[0].renderOrder = 3;
    for (let i = 0; i < 4; i++) fxMesh(T.yaw, sphere(0.018, 8, 6), acidHot, { p: [TX[i % 2], 0.2, TZ], name: 'bub' + i });
    // Mk V: pressurised glass acid core
    const core = T.group(T.yaw, 'acidCore', { minTier: 5, p: [0, 0.68, -0.12] });
    T.parts(core, (P) => {
      P.add('gunmetal', cyl(0.12, 0.14, 0.06, 16), { p: [0, -0.18, 0] });
      P.add('gunmetal', cyl(0.06, 0.08, 0.05, 14), { p: [0, 0.18, 0] });
      for (let i = 0; i < 3; i++) P.add('plate', torus(0.165, 0.014, 6, 24), { r: [PI / 2, (i / 3) * PI, 0] });
    });
    fxMesh(core, sphere(0.12, 18, 14), acid, { name: 'acidOrb' });
    fxMesh(core, sphere(0.16, 20, 14), acidGlass, { name: 'acidOrbGlass', order: 3 });

    T.pitch.position.y = 0.4;
    T.pitch.position.z = 0.08;
    const K = T.kick;
    const mortar = (P, x, slot) => {
      P.add('gunmetal', cyl(0.11, 0.13, 0.16, 16), { p: [x, 0, 0.02], r: HZ });
      P.add(slot, lathe([[0.12, 0], [0.12, 0.3], [0.13, 0.42], [0.155, 0.5], [0.13, 0.5], [0.1, 0.4], [0.1, 0.05]], 20), { p: [x, 0, 0.05], r: HZ });
      P.add('steel', torus(0.125, 0.016, 6, 20), { p: [x, 0, 0.25] });
      P.add('dark', cyl(0.1, 0.1, 0.01, 16), { p: [x, 0, 0.45], r: HZ });
    };
    T.parts(K, (P) => {
      P.add('gunmetal', rbox(0.22, 0.2, 0.2, 0.03), { p: [0, -0.04, -0.04] });
    });
    T.parts(K, (P) => mortar(P, 0, 'olive'), { maxTier: 2 });
    T.parts(K, (P) => { mortar(P, 0.15, 'olive'); mortar(P, -0.15, 'olive'); P.add('gunmetal', rbox(0.5, 0.06, 0.1, 0.02), { p: [0, -0.1, 0.12] }); }, { minTier: 3, maxTier: 4 });
    T.parts(K, (P) => { mortar(P, 0.15, 'plate'); mortar(P, -0.15, 'plate'); P.add('plate', rbox(0.54, 0.08, 0.12, 0.03), { p: [0, -0.1, 0.12] }); }, { minTier: 5 });
    fx(K, acid, (P) => P.add('g', torus(0.135, 0.016, 6, 22), { p: [0, 0, 0.55] }), { maxTier: 2, name: 'acidRim1' });
    fx(K, acid, (P) => { for (const x of [0.15, -0.15]) P.add('g', torus(0.135, 0.016, 6, 22), { p: [x, 0, 0.55] }); }, { minTier: 3, name: 'acidRim2' });
    fx(K, acid, (P) => { for (const x of [0.15, -0.15]) P.add('g', box(0.012, 0.02, 0.26), { p: [x + Math.sign(x) * 0.122, 0.04, 0.3] }); }, { minTier: 4, name: 'acidStripe' });
    T.glowMesh(K, sphere(0.02, 8, 6), 'accent', { p: [0, 0.06, 0.07], name: 'corEye' });
    T.muzzle(K, [0, 0, 0.56]);
    T.muzzle(K, [0, 0, 0.56]);
    const MZ = [[[0, 0, 0.56], [0, 0, 0.56]], [[0, 0, 0.56], [0, 0, 0.56]], [[0.15, 0, 0.56], [-0.15, 0, 0.56]], [[0.15, 0, 0.56], [-0.15, 0, 0.56]], [[0.15, 0, 0.56], [-0.15, 0, 0.56]]];
    return {
      update(dt, s, R) {
        placeMuzzles(R, MZ);
        const t = s.time ?? R.t, N = R.nodes;
        for (let i = 0; i < 4; i++) {
          const ph = (t * 0.35 + i * 0.27) % 1;
          const b = N['bub' + i];
          b.position.y = 0.18 + ph * 0.38;
          b.position.x = TX[i % 2] + Math.sin(t * 3 + i) * 0.03;
        }
        if (R.tier === 5) { const k = 1 + Math.sin(t * 4) * 0.06; N.acidOrb.scale.setScalar(k); N.acidCore.rotation.y += dt * 0.6; }
      },
    };
  }, { base: 'plinth', radius: 0.62, recoil: 0.12, pitchY: 0.4, pitchMin: 0.3, pitchMax: 1.2, stowPitch: 0.5 });
}

// ================================================================== 8. Cryo Lance
export function tower_cryo() {
  return towerRig('cryo', (T) => {
    const ice = glow('cryoIce', 0x9fe8ff, 1.7), iceHot = glow('cryoHot', 0xd2f6ff, 2.6);
    const frost = additiveMat('cryoFrost', 0x9fe8ff, 0.7, { opacity: 0.3 });
    const CX = [-0.22, 0.22], CZ = -0.22;
    T.parts(T.yaw, (P) => {
      P.add('gunmetal', cyl(0.32, 0.36, 0.1, 20), { p: [0, 0.05, 0] });
      P.add('steel', cyl(0.035, 0.035, 0.5, 10), { p: [0, 0.4, 0.06], r: HX });
      for (const x of CX) {
        P.add('steel', cyl(0.07, 0.07, 0.5, 14), { p: [x, 0.4, CZ] });
        P.add('gunmetal', cyl(0.09, 0.09, 0.05, 14), { p: [x, 0.15, CZ] });
        P.add('gunmetal', sphere(0.08, 14, 8), { p: [x, 0.66, CZ], s: [1, 0.6, 1] });
        P.add('copper', tube([[x, 0.7, CZ], [x * 0.6, 0.78, CZ + 0.1], [x * 0.2, 0.55, 0.0]], 0.02, 12, 6));
      }
    });
    T.parts(T.yaw, (P) => {
      P.add('olive', cyl(0.24, 0.3, 0.36, 8), { p: [0, 0.28, 0.04] });
      // frosted vents
      for (const sx of [-1, 1]) {
        P.add('dark', rbox(0.04, 0.2, 0.24, 0.01), { p: [sx * 0.27, 0.28, 0.08] });
        for (let k = 0; k < 4; k++) P.add('ceramic', box(0.05, 0.02, 0.22), { p: [sx * 0.285, 0.21 + k * 0.045, 0.08] });
      }
    }, { maxTier: 4 });
    T.parts(T.yaw, (P) => {
      P.add('plate', cyl(0.26, 0.32, 0.38, 8), { p: [0, 0.28, 0.04] });
      for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) P.add('gunmetal', box(0.05, 0.02, 0.22), { p: [sx * 0.29, 0.21 + k * 0.045, 0.08] });
      P.add('accentPaint', cyl(0.325, 0.325, 0.03, 8), { p: [0, 0.12, 0.04] });
    }, { minTier: 5 });
    T.parts(T.yaw, (P) => { for (const sx of [-1, 1]) P.add('plate', plate(0.3, 0.2, 0.03, 0.05), { p: [sx * 0.2, 0.38, 0.26], r: [-0.3, sx * 0.6, 0] }); }, { minTier: 2, maxTier: 4 });
    // glowing coolant coils wrapped around the two cylinders
    fx(T.yaw, ice, (P) => { for (const x of CX) P.add('g', tube(helix(0.085, 0.42, 5, 0.18, 'y').map(([a, b, c]) => [a + x, b, c + CZ]), 0.014, 90, 5)); }, { name: 'coils' });
    fx(T.yaw, frost, (P) => { for (const x of CX) P.add('g', cyl(0.11, 0.11, 0.46, 14, true), { p: [x, 0.4, CZ] }); }, { minTier: 3, name: 'frostSleeve' }).children[0].renderOrder = 3;

    T.pitch.position.y = 0.42;
    T.pitch.position.z = 0.06;
    const K = T.kick;
    const lance = lathe([[0.15, 0], [0.15, 0.12], [0.12, 0.22], [0.095, 0.6], [0.06, 0.95], [0.028, 1.15], [0.0, 1.24]], 18);
    T.parts(K, (P) => {
      P.add('gunmetal', rbox(0.32, 0.3, 0.38, 0.05), { p: [0, 0, -0.08] });
      P.add('dark', rbox(0.24, 0.04, 0.3, 0.01), { p: [0, 0.16, -0.08] });
      for (const sx of [-1, 1]) P.add('steel', cyl(0.035, 0.035, 0.3, 10), { p: [sx * 0.19, -0.06, -0.06], r: HZ });
      for (const z of [0.3, 0.46, 0.62]) P.add('gunmetal', cyl(0.13 - z * 0.06, 0.13 - z * 0.06, 0.045, 14), { p: [0, 0, z], r: HZ });
      // side fins (lance guards)
      for (const sx of [-1, 1]) P.add('steel', prism([[0, 0], [0.5, 0], [0.5, 0.02], [0.05, 0.1]], 0.015, 0.004), { p: [sx * 0.07, -0.05, 0.12], r: [0, -PI / 2, 0] });
    });
    T.parts(K, (P) => P.add('steel', lance.clone(), { p: [0, 0, 0.08], r: HZ }), { maxTier: 4 });
    T.parts(K, (P) => {
      P.add('plate', lance.clone(), { p: [0, 0, 0.08], r: HZ });
      P.add('plate', rbox(0.38, 0.34, 0.42, 0.07), { p: [0, 0, -0.08] });
      for (const sx of [-1, 1]) P.add('plate', prism([[0, 0], [0.4, 0], [0.42, 0.04], [0.06, 0.16]], 0.02, 0.005), { p: [0, 0.07 * sx, 0.12], r: [0, -PI / 2, sx * PI / 2] });
    }, { minTier: 5 });
    T.parts(K, (P) => { for (const sx of [-1, 1]) P.add('plate', plate(0.34, 0.24, 0.03, 0.05), { p: [sx * 0.175, 0.03, -0.08], r: [0, sx * PI / 2, 0] }); }, { minTier: 2, maxTier: 4 });
    // icy glow rings near the tip, Mk III+ glowing helix along the lance
    fx(K, ice, (P) => { for (const [z, r] of [[0.78, 0.09], [0.93, 0.07], [1.06, 0.05]]) P.add('g', torus(r, 0.014, 5, 18), { p: [0, 0, z] }); }, { name: 'iceRings' });
    fx(K, ice, (P) => P.add('g', tube(helix(0.11, 0.5, 3, 0.2).map(([a, b, c]) => [a * (1 - (c - 0.2) * 0.6), b * (1 - (c - 0.2) * 0.6), c]), 0.01, 80, 5)), { minTier: 3, name: 'iceHelix' });
    fxMesh(K, sphere(0.03, 10, 8), iceHot, { p: [0, 0, 1.3], name: 'cryoTip' });
    sprite(K, 'cryoHalo', 0x9fe8ff, 1.2, 0.35, { p: [0, 0, 1.32], name: 'cryoHalo' });
    T.glowMesh(K, sphere(0.02, 8, 6), 'accent', { p: [0.1, 0.12, 0.05], name: 'cryoEye' });
    // Mk V: crystalline ice emitter floating in front of the nozzle
    const cr = T.group(K, 'iceCrystal', { minTier: 5, p: [0, 0, 1.55] });
    fx(cr, ice, (P) => {
      P.add('g', new THREE.OctahedronGeometry(0.1, 0), { s: [0.7, 0.7, 2.0] });
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; P.add('g', new THREE.OctahedronGeometry(0.04, 0), { p: [Math.cos(a) * 0.1, Math.sin(a) * 0.1, -0.04], r: [0, 0, a], s: [0.6, 1.8, 0.6] }); }
    }, { name: 'iceGem' });
    fxMesh(cr, torus(0.15, 0.005, 3, 28), ice, { name: 'iceHalo' });
    T.muzzle(K, [0, 0, 1.32]);
    const MZ = [[[0, 0, 1.32]], [[0, 0, 1.32]], [[0, 0, 1.32]], [[0, 0, 1.32]], [[0, 0, 1.62]]];
    return {
      update(dt, s, R) {
        placeMuzzles(R, MZ);
        const t = s.time ?? R.t, N = R.nodes;
        N.cryoHalo.scale.setScalar(0.25 + Math.sin(t * 5) * 0.05 + (R.firing ? 0.25 : 0));
        if (R.tier === 5) { N.iceCrystal.rotation.z += dt * (R.firing ? 4 : 0.8); N.iceCrystal.position.y = Math.sin(t * 2.2) * 0.02; N.iceHalo.rotation.x = Math.sin(t) * 0.4; }
      },
    };
  }, { base: 'plinth', radius: 0.6, recoil: 0.02, pitchY: 0.42 });
}

// ================================================================== 9. Orbital Designator
export function tower_orbital() {
  const SEG = 8, TILT = 0.75;
  return towerRig('orbital', (T) => {
    const satRed = glow('orbSat', 0xff4a3a, 4);
    const beamMat = additiveMat('orbBeam', 0xffe9b0, 1.2, { opacity: 0.35 });
    const holoMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x7fd8ff).multiplyScalar(1.6), wireframe: true, transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    holoMat.userData.shared = true;
    T.parts(T.yaw, (P) => {
      P.add('gunmetal', cyl(0.34, 0.38, 0.1, 24), { p: [0, 0.05, 0] });
      P.add('dark', cyl(0.3, 0.32, 0.04, 24), { p: [0, 0.12, 0] });
      for (const sx of [-1, 1]) P.add('gunmetal', prism([[-0.12, 0], [0.12, 0], [0.06, 0.3], [-0.06, 0.3]], 0.05, 0.01), { p: [sx * 0.2, 0.1, 0], r: [0, PI / 2, 0] });
      P.add('steel', cyl(0.035, 0.035, 0.46, 10), { p: [0, 0.32, 0], r: HX });
      // antenna spire
      P.add('steel', cyl(0.018, 0.03, 1.1, 8), { p: [-0.3, 0.65, -0.18] });
      for (const y of [0.45, 0.75, 1.0]) P.add('steel', box(0.18 - y * 0.08, 0.01, 0.01), { p: [-0.3, y, -0.18] });
      P.add('gunmetal', cyl(0.05, 0.06, 0.06, 10), { p: [-0.3, 0.13, -0.18] });
      // beam emitter tower on the right
      P.add('gunmetal', cyl(0.05, 0.07, 0.5, 12), { p: [0.3, 0.35, -0.16] });
      P.add('steel', cyl(0.09, 0.06, 0.08, 14), { p: [0.3, 0.63, -0.16] });
      P.add('glass', cyl(0.07, 0.07, 0.01, 14), { p: [0.3, 0.675, -0.16] });
    });
    T.parts(T.yaw, (P) => {
      P.add('olive', rbox(0.3, 0.22, 0.22, 0.03), { p: [0, 0.2, -0.26] });
      P.add('dark', box(0.2, 0.04, 0.01), { p: [0, 0.22, -0.375] });
    }, { maxTier: 4 });
    T.parts(T.yaw, (P) => {
      P.add('plate', rbox(0.32, 0.24, 0.24, 0.05), { p: [0, 0.2, -0.26] });
      P.add('plate', cyl(0.09, 0.11, 0.3, 14), { p: [0.3, 0.42, -0.16] });
    }, { minTier: 5 });
    T.parts(T.yaw, (P) => { P.add('plate', cyl(0.36, 0.4, 0.05, 24), { p: [0, 0.125, 0] }); }, { minTier: 2 });
    // indicator ring (fills with s.charge)
    for (let i = 0; i < SEG; i++) {
      const a = (i / SEG) * TAU;
      T.glowMesh(T.yaw, box(0.18, 0.03, 0.05), 'accent', { p: [Math.sin(a) * 0.37, 0.16, Math.cos(a) * 0.37], r: [0, a + PI / 2, 0], name: 'orbSeg' + i });
    }
    fxMesh(T.yaw, sphere(0.03, 8, 6), satRed, { p: [-0.3, 1.22, -0.18], name: 'satLight' });
    T.glowMesh(T.yaw, sphere(0.035, 10, 8), 'core', { p: [0.3, 0.69, -0.16], name: 'beamCore' });
    const beam = T.group(T.yaw, 'orbBeam', { p: [0.3, 0.68, -0.16] });
    const bg = cyl(0.015, 0.05, 1, 12, true); bg.translate(0, 0.5, 0);
    fxMesh(beam, bg, beamMat, { name: 'orbBeamMesh', order: 4 });
    sprite(T.yaw, 'orbHalo', 0xffe9b0, 1.2, 0.3, { p: [0.3, 0.7, -0.16], name: 'orbHalo' });
    // Mk V hologram globe on a projector
    const holo = T.group(T.yaw, 'holoGlobe', { minTier: 5, p: [-0.3, 1.45, -0.18] });
    fxMesh(holo, new THREE.IcosahedronGeometry(0.16, 1), holoMat, { name: 'globeWire', order: 4 });
    T.glowMesh(holo, sphere(0.05, 10, 8), 'core', { name: 'globeCore' });
    T.glowMesh(holo, torus(0.21, 0.006, 3, 32), 'accent', { r: [PI / 2 - 0.4, 0, 0], name: 'globeOrbit' });

    // dish on the pitch node, opening up-forward
    T.pitch.position.y = 0.32;
    const dish = T.group(T.kick, 'dish', { p: [0, 0.04, 0] });
    dish.rotation.x = TILT;
    const R0 = 0.56, F = (R0 * R0) / (4 * 0.17);
    const prof = []; for (let i = 0; i <= 8; i++) { const r = (i / 8) * R0; prof.push([r, (r * r) / (4 * F)]); }
    const front = lathe(prof, 32), back = lathe([...prof].reverse().map(([r, y]) => [r, y - 0.015]), 32);
    const dishParts = (P, slot) => {
      P.add(slot, front.clone()); P.add(slot, back.clone());
      P.add('gunmetal', torus(R0, 0.02, 6, 36), { p: [0, prof[8][1], 0], r: [PI / 2, 0, 0] });
      P.add('gunmetal', cyl(0.1, 0.14, 0.12, 16), { p: [0, -0.04, 0] });
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; P.add('steel', tube([[Math.cos(a) * R0 * 0.85, prof[7][1], Math.sin(a) * R0 * 0.85], [Math.cos(a) * 0.04, F - 0.04, Math.sin(a) * 0.04]], 0.01, 4, 5)); }
      P.add('gunmetal', cyl(0.035, 0.05, 0.1, 12), { p: [0, F - 0.02, 0] });
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; P.add('gunmetal', box(0.012, 0.02, R0 * 0.9), { p: [Math.cos(a) * R0 * 0.5, -0.005 + 0.03, Math.sin(a) * R0 * 0.5], r: [0, -a + PI / 2, 0] }); }
    };
    T.parts(dish, (P) => dishParts(P, 'olive'), { maxTier: 1 });
    T.parts(dish, (P) => dishParts(P, 'steel'), { minTier: 2, maxTier: 4 });
    T.parts(dish, (P) => dishParts(P, 'plate'), { minTier: 5 });
    T.glowMesh(dish, torus(R0 - 0.03, 0.01, 4, 40), 'accent', { p: [0, prof[8][1] - 0.005, 0], r: [PI / 2, 0, 0], minTier: 2, name: 'dishRim' });
    // Mk III+: phased-array side panels
    T.parts(dish, (P) => {
      for (const sx of [-1, 1]) {
        P.add('gunmetal', rbox(0.22, 0.03, 0.3, 0.01), { p: [sx * (R0 + 0.12), 0.06, 0], r: [0, 0, -sx * 0.35] });
        for (let k = 0; k < 3; k++) P.add('dark', box(0.05, 0.01, 0.26), { p: [sx * (R0 + 0.06 + k * 0.06), 0.085 + (k * 0.06 - 0.06) * -sx * 0.35 * -sx, 0], r: [0, 0, -sx * 0.35] });
      }
    }, { minTier: 3 });
    T.parts(dish, (P) => { for (const sx of [-1, 1]) P.add('accent', box(0.18, 0.012, 0.02), { p: [sx * (R0 + 0.12), 0.08, 0.13], r: [0, 0, -sx * 0.35] }); }, { minTier: 3 });
    T.glowMesh(dish, sphere(0.035, 10, 8), 'core', { p: [0, F + 0.04, 0], name: 'feedGlow' });
    T.muzzle(dish, [0, F + 0.05, 0]);
    return {
      update(dt, s, R) {
        const t = s.time ?? R.t, c = chargeOf(s), N = R.nodes;
        const lit = Math.floor(c * SEG + 1e-4);
        const blink = Math.sin(t * 10) > 0;
        for (let i = 0; i < SEG; i++) N['orbSeg' + i].visible = i < lit || (i === lit && blink && c < 1);
        N.satLight.visible = (t % 1.0) < 0.25;
        const p = c * c;
        N.orbBeam.scale.set(0.5 + p * 0.8, 0.05 + p * 0.75, 0.5 + p * 0.8);
        N.orbBeam.visible = c > 0.05;
        N.orbHalo.scale.setScalar(0.06 + p * 0.3 + (c >= 1 ? Math.sin(t * 20) * 0.04 : 0));
        N.beamCore.scale.setScalar(0.6 + c * 0.8);
        N.feedGlow.scale.setScalar(0.7 + c * 0.6);
        if (R.tier === 5) { N.holoGlobe.rotation.y += dt * 0.8; N.globeOrbit.rotation.z += dt * 2; }
      },
    };
  }, { base: 'pylon', radius: 0.55, recoil: 0.01, pitchY: 0.32, pitchMin: -0.3, pitchMax: 0.8 });
}
