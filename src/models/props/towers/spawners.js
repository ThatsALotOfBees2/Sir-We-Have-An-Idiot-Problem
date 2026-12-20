// Tower models: spawners family (see towerKit.js). Export tower_<model>() factories.
//   tower_minelayer  Minelayer Rig      (lobbing arm, mine magazine)
//   tower_hive       Drone Hive         (bays open while s.active)         + tower_drone  (unit prop)
//   tower_wall       Bastion Wall       ({width}) lane barricade, hp01 damage states
//   tower_uplink     Vulture Uplink     (s.active = gunship on sortie)     + tower_craft  (gunship unit prop)
//   tower_depot      Rhino Motor Pool   (s.active = vehicle out, door up)  + tower_rover  (lane vehicle unit prop)
//   tower_grinder    Shredder Trap      (blades spin fast while s.active)
//   tower_gravity    Gravity Well       (s.active speeds the gyros, s.radius scales the field ring)
// Every rig also exposes rig.activeMuzzles: the muzzles whose guns are visible at the current tier.
import * as THREE from 'three';
import {
  towerRig, TAU, clamp, lerp, smooth, easeOut, easeOutBack, rbox, box, cyl, sphere, torus, lathe, plate, tube, prism,
  mesh, sharedGeo, glow, additiveMat, haloSprite, TIER_COLORS,
} from './towerKit.js';
import { GLSL_HEX } from '../kit.js';

const PI = Math.PI, HP = PI / 2;
const AX = [0, 0, HP]; // cylinder axis along X
const AZ = [HP, 0, 0]; // cylinder axis along Z

/** Precomputes the visible muzzles per tier (tier-gated guns) as rig.activeMuzzles. */
function finish(rig) {
  const per = [];
  for (let t = 1; t <= 5; t++) {
    per.push(rig.muzzles.filter((m) => {
      for (let o = m; o && o !== rig.root; o = o.parent) {
        const u = o.userData;
        if (u.minTier && (t < u.minTier || t > (u.maxTier ?? 5))) return false;
      }
      return true;
    }));
  }
  Object.defineProperty(rig, 'activeMuzzles', { get() { return per[rig.tier - 1]; } });
  return rig;
}

/** Non-tinted fx mesh (fixed colour glow / additive), optionally tier-gated. */
function fx(parent, geo, material, o = {}) {
  const m = mesh(sharedGeo(geo), material, { p: o.p, r: o.r, s: o.s, shadows: false, name: o.name || 'fx' });
  if (o.minTier || o.maxTier) { m.userData.minTier = o.minTier ?? 1; m.userData.maxTier = o.maxTier ?? 5; }
  if (material.blending === THREE.AdditiveBlending) m.renderOrder = 5;
  parent.add(m);
  return m;
}
const NAV_RED = () => glow('navRed', 0xff2a1a, 5);
const NAV_GREEN = () => glow('navGreen', 0x2aff5a, 5);
const NAV_WHITE = () => glow('navWhite', 0xffffff, 6);
const LAMP = () => glow('lampWarm', 0xfff0c8, 4);
const AMBER = () => glow('beaconAmber', 0xffa020, 5);

// =====================================================================================================
// 1. Minelayer Rig
// =====================================================================================================
export function tower_minelayer() {
  return finish(towerRig('minelayer', (T) => {
    const Y = T.yaw;
    // tracked chassis (Mk I-IV)
    T.parts(Y, (P) => {
      for (const sx of [-1, 1]) {
        P.add('rubber', rbox(0.15, 0.2, 0.76, 0.08), { p: [sx * 0.3, 0.1, 0] });
        for (const z of [-0.26, 0, 0.26]) P.add('gunmetal', cyl(0.075, 0.075, 0.17, 14), { p: [sx * 0.3, 0.1, z], r: AX });
        P.add('olive', rbox(0.17, 0.05, 0.7, 0.015), { p: [sx * 0.3, 0.215, 0] });
      }
    }, { maxTier: 4, name: 'tracks' });
    // Mk V: hover pods
    T.parts(Y, (P) => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.add('plate', rbox(0.2, 0.12, 0.26, 0.04), { p: [sx * 0.29, 0.14, sz * 0.24] });
      for (const sx of [-1, 1]) P.add('gunmetal', rbox(0.06, 0.06, 0.5, 0.02), { p: [sx * 0.29, 0.2, 0] });
    }, { minTier: 5, name: 'hoverPods' });
    T.parts(Y, (P) => {
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) P.add('core', cyl(0.07, 0.08, 0.02, 14), { p: [sx * 0.29, 0.075, sz * 0.24] });
    }, { minTier: 5, name: 'hoverGlow' });
    // hull, arm yoke, magazine cage
    T.parts(Y, (P) => {
      P.add('olive', rbox(0.46, 0.18, 0.66, 0.04), { p: [0, 0.3, 0] });
      P.add('tan', plate(0.44, 0.2, 0.04, 0.05), { p: [0, 0.3, 0.34], r: [-0.6, 0, 0] });
      P.add('dark', rbox(0.4, 0.04, 0.56, 0.015), { p: [0, 0.4, 0] });
      for (const sx of [-1, 1]) {
        P.add('olive', prism([[-0.08, 0], [0.08, 0], [0.04, 0.58], [-0.04, 0.58]], 0.04, 0.008), { p: [sx * 0.13, 0.38, 0.2], r: [0, HP, 0] });
        P.add('steel', cyl(0.022, 0.022, 0.34, 8), { p: [sx * 0.09, 0.6, 0.3], r: [-0.25, 0, 0] });
        P.add('dark', box(0.03, 0.05, 0.06), { p: [sx * 0.2, 0.35, 0.33] });
      }
      // magazine
      P.add('gunmetal', cyl(0.2, 0.22, 0.05, 20), { p: [0, 0.43, -0.16] });
      P.add('gunmetal', torus(0.19, 0.015, 6, 20), { p: [0, 0.75, -0.16], r: [HP, 0, 0] });
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4; P.add('steel', cyl(0.012, 0.012, 0.33, 6), { p: [Math.sin(a) * 0.19, 0.6, -0.16 + Math.cos(a) * 0.19] }); }
      P.add('rubber', tube([[0.18, 0.36, 0.1], [0.24, 0.5, 0.05], [0.16, 0.62, -0.02]], 0.016, 10, 5));
      P.add('hazard', box(0.3, 0.04, 0.02), { p: [0, 0.3, -0.335], uv: 0.25 });
    }, { name: 'hull' });
    // disc mines in the magazine: olive (Mk I-IV) / plasma (Mk V)
    T.parts(Y, (P) => {
      for (let i = 0; i < 5; i++) {
        const y = 0.48 + i * 0.058;
        P.add('olive', cyl(0.15, 0.155, 0.045, 22), { p: [0, y, -0.16] });
        P.add('hazard', cyl(0.157, 0.157, 0.012, 22), { p: [0, y, -0.16], uv: 0.15 });
        P.add('gunmetal', cyl(0.045, 0.055, 0.016, 12), { p: [0, y + 0.03, -0.16] });
      }
    }, { maxTier: 4, name: 'mines' });
    T.parts(Y, (P) => {
      for (let i = 0; i < 5; i++) {
        const y = 0.48 + i * 0.058;
        P.add('plate', cyl(0.15, 0.15, 0.04, 22), { p: [0, y, -0.16] });
        P.add('gunmetal', cyl(0.06, 0.06, 0.044, 12), { p: [0, y, -0.16] });
      }
    }, { minTier: 5, name: 'mines5' });
    T.parts(Y, (P) => { for (let i = 0; i < 5; i++) P.add('core', torus(0.15, 0.011, 4, 24), { p: [0, 0.48 + i * 0.058, -0.16], r: [HP, 0, 0] }); }, { minTier: 5, name: 'mines5G' });
    T.parts(Y, (P) => { for (let i = 0; i < 5; i++) P.add('accent', cyl(0.018, 0.018, 0.01, 8), { p: [0, 0.48 + i * 0.058 + 0.04, -0.16] }); }, { name: 'mineLeds' });
    // Mk II: armour skirts + top plate
    T.parts(Y, (P) => {
      for (const sx of [-1, 1]) {
        P.add('plate', plate(0.74, 0.17, 0.035, 0.06), { p: [sx * 0.395, 0.17, 0], r: [0, HP, 0] });
        P.add('accentPaint', box(0.02, 0.035, 0.5), { p: [sx * 0.415, 0.21, 0] });
      }
      P.add('plate', plate(0.4, 0.3, 0.03, 0.06), { p: [0, 0.425, 0.1], r: [HP, 0, 0] });
    }, { minTier: 2, name: 'ml2' });
    // Mk III: side mine racks with glowing feed conduits
    T.parts(Y, (P) => {
      for (const sx of [-1, 1]) {
        P.add('gunmetal', rbox(0.17, 0.03, 0.2, 0.01), { p: [sx * 0.33, 0.27, -0.2] });
        for (let i = 0; i < 3; i++) P.add('olive', cyl(0.075, 0.075, 0.035, 16), { p: [sx * 0.33, 0.31 + i * 0.045, -0.2] });
        P.add('steel', cyl(0.01, 0.01, 0.16, 6), { p: [sx * 0.41, 0.36, -0.2] });
      }
    }, { minTier: 3, name: 'ml3' });
    T.parts(Y, (P) => {
      for (const sx of [-1, 1]) P.add('accent', tube([[sx * 0.33, 0.45, -0.2], [sx * 0.26, 0.55, -0.2], [sx * 0.2, 0.55, -0.16]], 0.012, 10, 5));
    }, { minTier: 3, name: 'ml3G' });
    // Mk IV: dozer shield + sensor mast
    T.parts(Y, (P) => {
      P.add('plate', prism([[-0.32, 0], [0.32, 0], [0.28, 0.28], [-0.28, 0.28]], 0.05, 0.012), { p: [0, 0.1, 0.43], r: [-0.25, 0, 0] });
      P.add('gunmetal', cyl(0.015, 0.02, 0.4, 6), { p: [-0.18, 0.6, -0.28] });
      P.add('gunmetal', rbox(0.08, 0.06, 0.1, 0.015), { p: [-0.18, 0.82, -0.28] });
      P.add('plate', cyl(0.21, 0.21, 0.04, 20), { p: [0, 0.78, -0.16] });
    }, { minTier: 4, name: 'ml4' });
    T.glowMesh(Y, sphere(0.022, 8, 6), 'accent', { p: [-0.18, 0.82, -0.225], minTier: 4, name: 'mlEye' });
    // launcher arm (rest: cup over the magazine; fire swings it up and forward)
    const pivot = T.group(Y, 'armPivot', { p: [0, 0.95, 0.2] });
    const arm = T.group(pivot, 'arm');
    T.parts(arm, (P) => {
      P.add('steel', cyl(0.05, 0.05, 0.32, 14), { r: AX });
      for (const sx of [-1, 1]) P.add('tan', prism([[0.08, -0.04], [-0.3, -0.035], [-0.3, 0.03], [0.05, 0.05]], 0.04, 0.01), { p: [sx * 0.07, 0, 0], r: [0, -HP, 0] });
      P.add('gunmetal', lathe([[0.0, -0.05], [0.12, -0.045], [0.17, 0.02], [0.18, 0.035], [0.16, 0.035], [0.11, -0.02], [0.0, -0.025]], 22), { p: [0, 0, -0.38] });
      for (const sx of [-1, 1]) P.add('gunmetal', rbox(0.03, 0.05, 0.1, 0.01), { p: [sx * 0.07, 0.0, -0.3] });
      P.add('dark', rbox(0.22, 0.16, 0.13, 0.02), { p: [0, -0.06, 0.14] });
      P.add('steel', cyl(0.02, 0.02, 0.22, 8), { p: [0, 0.05, -0.12], r: [HP - 0.15, 0, 0] });
    }, { name: 'armM' });
    T.parts(arm, (P) => { P.add('hazard', box(0.225, 0.035, 0.135), { p: [0, -0.02, 0.14], uv: 0.2 }); for (const sx of [-1, 1]) P.add('hazard', box(0.045, 0.02, 0.12), { p: [sx * 0.07, 0.045, -0.2], uv: 0.15 }); }, { name: 'armH' });
    T.parts(arm, (P) => { P.add('core', torus(0.05, 0.012, 6, 16), { p: [0.16, 0, 0], r: [0, HP, 0] }); P.add('core', torus(0.05, 0.012, 6, 16), { p: [-0.16, 0, 0], r: [0, HP, 0] }); }, { minTier: 3, name: 'armCoil' });
    const armMine = T.group(arm, 'armMine', { p: [0, 0.0, -0.38] });
    T.parts(armMine, (P) => {
      P.add('olive', cyl(0.14, 0.145, 0.045, 20), { p: [0, 0.0, 0] });
      P.add('hazard', cyl(0.147, 0.147, 0.012, 20), { p: [0, 0.0, 0], uv: 0.15 });
    }, { maxTier: 4, name: 'armMineM' });
    T.parts(armMine, (P) => { P.add('plate', cyl(0.14, 0.14, 0.04, 20)); }, { minTier: 5, name: 'armMine5' });
    T.glowMesh(armMine, cyl(0.04, 0.04, 0.045, 12), 'core', { name: 'armMineCore' });
    T.muzzle(arm, [0, 0.06, -0.38]);
    return {
      update(dt, s, R) {
        const N = R.nodes;
        R.armT = Math.max(0, (R.armT || 0) - dt * 1.5);
        const k = R.armT;
        const a = k > 0.78 ? easeOut((1 - k) / 0.22) * 2.6 : 2.6 * smooth(k / 0.78);
        N.arm.rotation.x = a - 0.35;
        N.armMine.visible = !(k > 0.02 && k < 0.74);
        if (N.armMineCore) N.armMineCore.scale.setScalar(1 + Math.sin((s.time ?? R.t) * 6) * 0.15);
      },
      fire(R) { R.armT = 1; },
    };
  }, { base: 'plinth', radius: 0.7, noPitch: true, yawSpeed: 5, recoil: 0.0 }));
}

// =====================================================================================================
// 2. Drone Hive + 3. its attack drone
// =====================================================================================================
const HIVE_R = 0.8;
export function tower_hive() {
  return finish(towerRig('hive', (T) => {
    const B = T.body;
    const faceA = (k) => PI / 6 + (k / 6) * TAU; // centre angle of hex face k
    const ap = HIVE_R * Math.cos(PI / 6);
    T.parts(B, (P) => {
      P.add('olive', cyl(HIVE_R, HIVE_R * 1.04, 0.82, 6), { p: [0, 0.43, 0] });
      P.add('gunmetal', cyl(HIVE_R * 1.03, HIVE_R * 1.03, 0.08, 6), { p: [0, 0.88, 0] });
      P.add('dark', cyl(HIVE_R * 0.95, HIVE_R * 0.95, 0.02, 6), { p: [0, 0.93, 0] });
      P.add('gunmetal', cyl(HIVE_R * 1.06, HIVE_R * 1.08, 0.08, 6), { p: [0, 0.04, 0] });
      // corner ribs
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; P.add('gunmetal', rbox(0.07, 0.84, 0.07, 0.015), { p: [Math.sin(a) * HIVE_R * 1.01, 0.45, Math.cos(a) * HIVE_R * 1.01], r: [0, a, 0] }); }
      // central sensor/comms hub
      P.add('gunmetal', cyl(0.16, 0.2, 0.1, 6), { p: [0, 0.99, 0] });
      P.add('steel', cyl(0.012, 0.012, 0.5, 6), { p: [0.08, 1.25, 0] });
    }, { name: 'hiveM' });
    // honeycomb panels on every face
    T.parts(B, (P) => {
      const cellR = 0.085, dx = cellR * 1.75, dy = cellR * 1.52;
      for (let k = 0; k < 6; k++) {
        const a = faceA(k), nx = Math.sin(a), nz = Math.cos(a), tx = Math.cos(a), tz = -Math.sin(a);
        for (let row = 0; row < 4; row++) for (let col = -1; col <= 1; col++) {
          const u = (col + (row % 2 ? 0.5 : 0)) * dx; if (Math.abs(u) > 0.3) continue;
          const y = 0.2 + row * dy;
          const slot = (row + col + k) % 5 === 0 ? 'accentPaint' : 'tan';
          P.add(slot, cyl(cellR * 0.92, cellR * 0.92, 0.035, 6), { p: [nx * (ap + 0.012) + tx * u, y, nz * (ap + 0.012) + tz * u], r: [HP, a, 0], order: 'YXZ' });
        }
      }
    }, { name: 'comb' });
    T.parts(B, (P) => {
      for (let k = 0; k < 6; k++) {
        const a = faceA(k), nx = Math.sin(a), nz = Math.cos(a), tx = Math.cos(a), tz = -Math.sin(a);
        P.add('accent', box(0.36, 0.022, 0.02), { p: [nx * (ap + 0.012) + tx * 0, 0.8, nz * (ap + 0.012)], r: [0, a, 0] });
        void tx; void tz;
      }
    }, { name: 'combGlow' });
    // launch bays: 3 (Mk I-II), 6 (Mk III+)
    const bayR = 0.17, bayD = 0.44, deckY = 0.94;
    // rims + glow floors merged per bay set (set A: bays 0,2,4 all tiers; set B: bays 1,3,5 Mk III+)
    for (const set of [0, 1]) {
      const g = T.group(B, 'baySet' + set, { minTier: set ? 3 : 1 });
      T.parts(g, (P) => {
        for (let i = set; i < 6; i += 2) {
          const a = faceA(i), x = Math.sin(a) * bayD, z = Math.cos(a) * bayD;
          P.add('gunmetal', cyl(bayR + 0.03, bayR + 0.04, 0.07, 6), { p: [x, deckY + 0.02, z], r: [0, a, 0] });
          P.add('hazard', cyl(bayR + 0.042, bayR + 0.042, 0.02, 6, true), { p: [x, deckY + 0.035, z], r: [0, a, 0], uv: 0.15 });
        }
      }, { name: 'bayRim' + set });
      T.parts(g, (P) => {
        for (let i = set; i < 6; i += 2) { const a = faceA(i); P.add('core', cyl(bayR, bayR, 0.01, 6), { p: [Math.sin(a) * bayD, deckY + 0.058, Math.cos(a) * bayD], r: [0, a, 0] }); }
      }, { name: 'bayGlow' + set });
    }
    for (let i = 0; i < 6; i++) {
      const a = faceA(i);
      const bay = T.group(B, 'bay' + i, { minTier: i % 2 === 0 ? 1 : 3, p: [Math.sin(a) * bayD, deckY, Math.cos(a) * bayD] });
      const hinge = T.group(bay, 'bayH' + i, { p: [Math.sin(a) * bayR, 0.07, Math.cos(a) * bayR] });
      hinge.rotation.y = a;
      const lid = T.group(hinge, 'lid' + i);
      T.parts(lid, (P) => {
        P.add('olive', cyl(bayR + 0.01, bayR + 0.01, 0.035, 6), { p: [0, 0.0, -bayR] });
        P.add('olive', box(0.04, 0.02, 0.3), { p: [0, 0.025, -bayR] });
      }, { name: 'lidM' + i });
      T.muzzle(bay, [0, 0.12, 0]);
    }
    // Mk II: armour corner plates + intake grilles
    T.parts(B, (P) => {
      for (let i = 0; i < 6; i++) {
        const a = (i / 6) * TAU;
        P.add('plate', prism([[-0.06, 0], [0.06, 0], [0.05, 0.86], [-0.05, 0.86]], 0.05, 0.01), { p: [Math.sin(a) * HIVE_R * 1.05, 0.02, Math.cos(a) * HIVE_R * 1.05], r: [0, a, 0] });
      }
      P.add('plate', cyl(HIVE_R * 1.05, HIVE_R * 1.07, 0.05, 6), { p: [0, 0.86, 0] });
    }, { minTier: 2, name: 'hive2' });
    // Mk IV: side docking pods + antenna array
    T.parts(B, (P) => {
      for (const k of [1, 4]) {
        const a = faceA(k), nx = Math.sin(a), nz = Math.cos(a);
        P.add('gunmetal', rbox(0.3, 0.36, 0.2, 0.04), { p: [nx * (ap + 0.12), 0.5, nz * (ap + 0.12)], r: [0, a, 0] });
        P.add('plate', plate(0.32, 0.3, 0.03, 0.06), { p: [nx * (ap + 0.23), 0.5, nz * (ap + 0.23)], r: [0, a, 0] });
      }
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; P.add('steel', cyl(0.008, 0.008, 0.45, 4), { p: [Math.sin(a) * 0.12, 1.2, Math.cos(a) * 0.12], r: [Math.cos(a) * 0.2, 0, -Math.sin(a) * 0.2] }); }
    }, { minTier: 4, name: 'hive4' });
    T.parts(B, (P) => {
      for (const k of [1, 4]) { const a = faceA(k); P.add('core', box(0.2, 0.03, 0.02), { p: [Math.sin(a) * (ap + 0.25), 0.5, Math.cos(a) * (ap + 0.25)], r: [0, a, 0] }); }
    }, { minTier: 4, name: 'hive4G' });
    T.glowMesh(B, sphere(0.03, 8, 6), 'accent', { p: [0.08, 1.52, 0], name: 'hiveBeacon' });
    // Mk V: floating hive ring of plated cells
    const ring = T.group(B, 'hiveRing', { minTier: 5, p: [0, 1.35, 0] });
    T.parts(ring, (P) => {
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; P.add('plate', cyl(0.13, 0.13, 0.07, 6), { p: [Math.sin(a) * 0.62, 0, Math.cos(a) * 0.62], r: [0, a, 0] }); }
      P.add('gunmetal', torus(0.62, 0.025, 6, 40), { r: [HP, 0, 0] });
    }, { name: 'hiveRingM' });
    T.parts(ring, (P) => {
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; P.add('core', cyl(0.07, 0.07, 0.075, 6), { p: [Math.sin(a) * 0.62, 0, Math.cos(a) * 0.62], r: [0, a, 0] }); }
    }, { name: 'hiveRingG' });
    return {
      update(dt, s, R) {
        const N = R.nodes, time = s.time ?? R.t;
        R.open = lerp(R.open || 0, s.active ? 1 : 0, Math.min(1, dt * 4));
        for (let i = 0; i < 6; i++) {
          const lid = N['lid' + i];
          lid.rotation.x = R.open * (1.75 + Math.sin(time * 3 + i) * 0.04 * R.open);
        }
        N.bayGlow0.visible = N.bayGlow1.visible = R.open > 0.15;
        if (N.hiveRing && R.tier === 5) { N.hiveRing.rotation.y += dt * (0.5 + R.open * 0.8); N.hiveRing.position.y = 1.35 + Math.sin(time * 1.3) * 0.05; }
        N.hiveBeacon.visible = (time % 1.0) < (s.active ? 0.5 : 0.12);
      },
    };
  }, { base: 'plinth', radius: 0.9, noPitch: true }));
}

export function tower_drone() {
  return finish(towerRig('drone', (T) => {
    const B = T.body;
    const arms = [[0.22, 0.2], [-0.22, 0.2], [0.22, -0.2], [-0.22, -0.2]];
    // Mk I-IV rugged quad: body pod, arms, ducts
    T.parts(B, (P) => {
      P.add('olive', rbox(0.2, 0.1, 0.3, 0.035), { p: [0, 0, 0] });
      P.add('dark', rbox(0.15, 0.04, 0.22, 0.015), { p: [0, 0.06, -0.02] });
      P.add('tan', plate(0.16, 0.08, 0.02, 0.025), { p: [0, 0.0, 0.155] });
      for (const [x, z] of arms) {
        P.add('gunmetal', rbox(0.035, 0.03, Math.hypot(x, z) * 0.85, 0.01), { p: [x * 0.5, 0.0, z * 0.5], r: [0, Math.atan2(x, z), 0] });
        P.add('gunmetal', lathe([[0.1, -0.03], [0.115, -0.025], [0.118, 0.03], [0.105, 0.035], [0.098, 0.0], [0.1, -0.03]], 18), { p: [x, 0.02, z] });
        P.add('steel', cyl(0.018, 0.02, 0.04, 8), { p: [x, 0.02, z] });
      }
      P.add('gunmetal', rbox(0.09, 0.08, 0.2, 0.02), { p: [0, -0.08, 0.1] });
      P.add('gunmetal', box(0.03, 0.04, 0.06), { p: [0, -0.04, 0.06] });
      P.add('steel', cyl(0.016, 0.016, 0.16, 8), { p: [0, -0.08, 0.27], r: AZ });
      P.add('dark', cyl(0.026, 0.026, 0.04, 8), { p: [0, -0.08, 0.33], r: AZ });
      P.add('olive', rbox(0.05, 0.06, 0.1, 0.01), { p: [0.07, -0.08, 0.06] });
      P.add('rubber', box(0.02, 0.06, 0.02), { p: [0.07, -0.07, -0.08] });
      P.add('rubber', box(0.02, 0.06, 0.02), { p: [-0.07, -0.07, -0.08] });
    }, { maxTier: 4, name: 'droneM' });
    // Mk II+: armour shell + antenna
    T.parts(B, (P) => {
      P.add('plate', plate(0.18, 0.24, 0.03, 0.04), { p: [0, 0.075, 0.0], r: [HP, 0, 0] });
      P.add('steel', cyl(0.004, 0.004, 0.14, 4), { p: [0.05, 0.13, -0.1], r: [-0.4, 0, 0] });
    }, { minTier: 2, maxTier: 4, name: 'drone2' });
    // Mk III-IV: glowing duct rims + side rocket rails
    T.parts(B, (P) => {
      for (const [x, z] of arms) P.add('accent', torus(0.112, 0.006, 4, 22), { p: [x, 0.055, z], r: [HP, 0, 0] });
    }, { minTier: 3, maxTier: 4, name: 'drone3G' });
    T.parts(B, (P) => {
      for (const sx of [-1, 1]) { P.add('gunmetal', box(0.02, 0.02, 0.16), { p: [sx * 0.11, -0.05, 0.04] }); P.add('steel', cyl(0.018, 0.018, 0.2, 8), { p: [sx * 0.11, -0.075, 0.05], r: AZ }); P.add('hazard', cyl(0.019, 0.012, 0.04, 8), { p: [sx * 0.11, -0.075, 0.165], r: AZ, uv: 0.1 }); }
    }, { minTier: 3, maxTier: 4, name: 'drone3' });
    // Mk IV: sensor ball + extra cells
    T.parts(B, (P) => {
      P.add('gunmetal', sphere(0.04, 12, 8), { p: [0, -0.06, -0.08] });
      for (const sx of [-1, 1]) P.add('gunmetal', rbox(0.05, 0.05, 0.12, 0.012), { p: [sx * 0.12, -0.02, -0.04] });
    }, { minTier: 4, maxTier: 4, name: 'drone4' });
    // Mk V: sleek glowing interceptor
    T.parts(B, (P) => {
      P.add('plate', sphere(0.12, 20, 12), { s: [0.95, 0.5, 1.55] });
      P.add('gunmetal', sphere(0.1, 16, 10), { p: [0, -0.02, -0.02], s: [1.05, 0.4, 1.5] });
      for (const [x, z] of arms) {
        P.add('plate', prism([[-0.02, 0], [0.02, 0], [0.012, Math.hypot(x, z) * 0.78], [-0.012, Math.hypot(x, z) * 0.78]], 0.02, 0.006), { p: [0, 0.0, 0], r: [HP, 0, -Math.atan2(x, z)], order: 'XYZ' });
        P.add('plate', lathe([[0.1, -0.025], [0.118, -0.02], [0.12, 0.025], [0.105, 0.03], [0.098, 0.0], [0.1, -0.025]], 22), { p: [x, 0.02, z] });
      }
      P.add('gunmetal', cyl(0.012, 0.02, 0.2, 10), { p: [0, -0.05, 0.2], r: AZ });
    }, { minTier: 5, name: 'drone5' });
    T.parts(B, (P) => {
      for (const [x, z] of arms) P.add('core', torus(0.11, 0.007, 4, 22), { p: [x, 0.05, z], r: [HP, 0, 0] });
      P.add('core', box(0.03, 0.012, 0.1), { p: [0, 0.06, 0.06] });
      P.add('core', cyl(0.016, 0.016, 0.03, 8), { p: [0, -0.05, 0.3], r: AZ });
    }, { minTier: 5, name: 'drone5G' });
    // tier lights: eye + nav tips
    T.parts(B, (P) => {
      P.add('accent', box(0.09, 0.016, 0.01), { p: [0, 0.02, 0.167] });
      for (const [x, z] of arms) { const l = Math.hypot(x, z); P.add('accent', sphere(0.014, 6, 4), { p: [x + x / l * 0.12, 0.02, z + z / l * 0.12] }); }
    }, { maxTier: 4, name: 'droneLights' });
    T.glowMesh(B, sphere(0.015, 6, 4), 'accent', { p: [0, 0.04, -0.17], name: 'droneTail' });
    // rotors
    for (let i = 0; i < 4; i++) {
      const [x, z] = arms[i];
      const rot = T.group(B, 'rotor' + i, { p: [x, 0.035, z] });
      T.parts(rot, (P) => {
        P.add('dark', box(0.19, 0.005, 0.028), { r: [0.12, 0, 0] });
        P.add('dark', box(0.028, 0.005, 0.19), { r: [0, 0, 0.12] });
      }, { name: 'blades' + i });
    }
    T.muzzle(B, [0, -0.07, 0.36]);
    return {
      update(dt, s, R) {
        const N = R.nodes, sp = dt * (R.firing ? 70 : 55);
        N.rotor0.rotation.y += sp; N.rotor1.rotation.y -= sp; N.rotor2.rotation.y -= sp; N.rotor3.rotation.y += sp;
        N.droneTail.visible = ((s.time ?? R.t) % 0.8) < 0.1;
        N.lift.scale.setScalar(1);
      },
    };
  }, { base: 'none', tierKit: false, noPitch: true, hover: 0, recoil: 0.02 }));
}

// =====================================================================================================
// 4. Bastion Wall
// =====================================================================================================
let SHIELD = null;
function shieldMat() {
  if (SHIELD) return SHIELD;
  SHIELD = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uColor: { value: new THREE.Color(TIER_COLORS[4]).multiplyScalar(1.5) } },
    vertexShader: /* glsl */`varying vec2 vUv; varying vec3 vP;
      void main() { vUv = uv; vP = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
    fragmentShader: GLSL_HEX + /* glsl */`
      uniform float uTime; uniform vec3 uColor; varying vec2 vUv; varying vec3 vP;
      void main() {
        vec3 h = hexCell(vec2(vP.x * 4.0, vP.y * 4.0 + 0.3));
        float edge = smoothstep(0.07, 0.0, h.x);
        float n = hash12(h.yz);
        float pulse = 0.5 + 0.5 * sin(uTime * 2.2 + n * 6.2831 - vP.y * 3.0);
        float scan = smoothstep(0.08, 0.0, abs(fract(vUv.y * 0.5 - uTime * 0.35) - 0.5) - 0.42);
        float fade = smoothstep(0.0, 0.12, vUv.y) * smoothstep(1.0, 0.7, vUv.y);
        float a = (edge * (0.55 + 0.45 * pulse) + 0.05 + step(0.9, n) * 0.18 * pulse + scan * 0.25) * fade;
        gl_FragColor = vec4(uColor, a);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
  });
  SHIELD.userData.shared = true;
  return SHIELD;
}

const WALL_H = 2.45;
function wallModule() {
  return towerRig('wall_module', (T) => {
    const B = T.body;
    // wall profile in (z, y), extruded along X (width 2 m)
    const prof = (z0, z1, h) => prism([[-z0, 0], [z0, 0], [z1, h], [-z1, h]], 1.92, 0.03);
    // lower section (static)
    T.parts(B, (P) => {
      P.add('concrete', rbox(2.0, 0.22, 1.1, 0.04), { p: [0, 0.11, 0] });
      P.add('olive', prof(0.42, 0.33, 1.4), { p: [0, 0.2, 0], r: [0, -HP, 0] });
      P.add('hazard', box(1.84, 0.14, 0.03), { p: [0, 0.36, 0.42], r: [-0.064, 0, 0], uv: 0.4 });
      for (const sx of [-1, 1]) {
        P.add('gunmetal', rbox(0.14, WALL_H + 0.1, 0.78, 0.02), { p: [sx * 0.93, (WALL_H + 0.1) / 2, 0] });
        P.add('steel', rbox(0.18, 0.08, 0.84, 0.02), { p: [sx * 0.93, WALL_H + 0.12, 0] });
        for (const y of [0.5, 1.2, 1.9]) P.add('steel', cyl(0.025, 0.025, 0.8, 8), { p: [sx * 0.93, y, 0], r: AZ });
      }
      for (const y of [0.85, 1.4]) P.add('gunmetal', box(1.75, 0.08, 0.05), { p: [0, y, 0.43 - (y - 0.2) * 0.064], r: [-0.064, 0, 0] });
      for (const x of [-0.6, 0, 0.6]) P.add('steel', cyl(0.03, 0.03, 0.03, 8), { p: [x, 0.85, 0.46 - 0.65 * 0.064], r: AZ });
      P.add('dark', rbox(0.5, 0.1, 0.06, 0.02), { p: [0.45, 1.12, 0.41 - 0.92 * 0.064], r: [-0.064, 0, 0] });
      P.add('dark', box(1.7, 0.05, 0.05), { p: [0, 0.62, -0.39], r: [0.064, 0, 0] });
    }, { name: 'wallLow' });
    // upper section: tilts off when heavily damaged
    const up = T.group(B, 'upper', { p: [0, 1.6, 0] });
    T.parts(up, (P) => {
      P.add('olive', prof(0.33, 0.27, WALL_H - 1.6), { p: [0, 0, 0], r: [0, -HP, 0] });
      P.add('gunmetal', rbox(1.84, 0.1, 0.66, 0.02), { p: [0, WALL_H - 1.6 + 0.02, 0] });
      for (let i = 0; i < 5; i++) P.add('gunmetal', rbox(0.22, 0.18, 0.5, 0.02), { p: [-0.72 + i * 0.36, WALL_H - 1.6 + 0.15, 0] });
      P.add('dark', box(0.12, 0.05, 0.05), { p: [-0.4, 0.45, 0.3], r: [-0.064, 0, 0] });
      P.add('dark', box(0.12, 0.05, 0.05), { p: [0.4, 0.45, 0.3], r: [-0.064, 0, 0] });
    }, { name: 'wallUp' });
    // Mk II: armour plates bolted on the robot-facing side (+Z)
    T.parts(B, (P) => {
      for (const x of [-0.44, 0.44]) P.add('steel', plate(0.82, 1.05, 0.06, 0.1), { p: [x, 0.85, 0.42 - 0.65 * 0.064], r: [-0.064, 0, 0] });
      for (const x of [-0.44, 0.44]) P.add('accentPaint', box(0.6, 0.05, 0.02), { p: [x, 1.28, 0.42], r: [-0.064, 0, 0] });
    }, { minTier: 2, name: 'wall2' });
    T.parts(up, (P) => {
      for (const x of [-0.44, 0.44]) P.add('plate', plate(0.8, 0.7, 0.05, 0.1), { p: [x, 0.38, 0.33], r: [-0.064, 0, 0] });
    }, { minTier: 2, name: 'wall2u' });
    // Mk III: spikes on the robot side
    T.parts(B, (P) => {
      for (let row = 0; row < 2; row++) for (let i = 0; i < 4; i++) {
        const x = -0.66 + i * 0.44 + (row ? 0.22 : 0), y = 0.45 + row * 0.55;
        if (Math.abs(x) > 0.8) continue;
        P.add('steel', cyl(0.0, 0.055, 0.42, 6), { p: [x, y, 0.62 - y * 0.064], r: [HP, 0, 0] });
        P.add('gunmetal', cyl(0.07, 0.08, 0.05, 6), { p: [x, y, 0.44 - y * 0.064], r: [HP, 0, 0] });
      }
      P.add('steel', box(1.8, 0.05, 0.05), { p: [0, 0.22, 0.6] });
      for (let i = 0; i < 7; i++) P.add('steel', cyl(0.0, 0.035, 0.26, 5), { p: [-0.75 + i * 0.25, 0.34, 0.6] });
    }, { minTier: 3, name: 'wall3' });
    T.parts(up, (P) => {
      for (let i = 0; i < 4; i++) { const x = -0.66 + i * 0.44; P.add('steel', cyl(0.0, 0.045, 0.34, 6), { p: [x, 0.62, 0.48], r: [HP - 0.3, 0, 0] }); }
    }, { minTier: 3, name: 'wall3u' });
    // Mk IV: energy conduits + post emitters
    T.parts(B, (P) => {
      for (const sx of [-1, 1]) P.add('gunmetal', rbox(0.2, 0.22, 0.24, 0.03), { p: [sx * 0.93, WALL_H + 0.27, 0.1] });
      P.add('gunmetal', box(1.9, 0.07, 0.07), { p: [0, 1.52, -0.36] });
    }, { minTier: 4, name: 'wall4' });
    T.parts(B, (P) => {
      P.add('accent', cyl(0.025, 0.025, 1.9, 8), { p: [0, 1.52, -0.36], r: AX });
      P.add('accent', cyl(0.02, 0.02, 1.7, 8), { p: [0, 0.27, 0.48], r: AX });
      for (const sx of [-1, 1]) P.add('core', sphere(0.06, 10, 8), { p: [sx * 0.93, WALL_H + 0.4, 0.1] });
      for (const sx of [-1, 1]) P.add('accent', box(0.03, WALL_H - 0.3, 0.03), { p: [sx * 0.93, WALL_H / 2 + 0.1, 0.4] });
    }, { minTier: 4, name: 'wall4G' });
    // Mk V: white cladding + hex energy shield
    T.parts(up, (P) => {
      P.add('plate', prism([[-0.36, 0], [0.36, 0], [0.3, 0.2], [-0.3, 0.2]], 1.86, 0.03), { p: [0, WALL_H - 1.6 + 0.07, 0], r: [0, -HP, 0] });
    }, { minTier: 5, name: 'wall5u' });
    T.parts(B, (P) => {
      for (const sx of [-1, 1]) P.add('plate', rbox(0.2, WALL_H - 0.4, 0.86, 0.04), { p: [sx * 0.93, WALL_H / 2 + 0.1, 0] });
    }, { minTier: 5, name: 'wall5' });
    const sh = new THREE.Mesh(sharedGeo(new THREE.PlaneGeometry(2.0, 3.0)), shieldMat());
    sh.name = 'shield'; sh.position.set(0, 1.9, 0.85); sh.renderOrder = 6;
    sh.userData.minTier = 5; sh.userData.maxTier = 5;
    B.add(sh);
    // damage: cracks (hp<0.66) and rubble (hp<0.33)
    const d1 = T.group(B, 'dmg1');
    T.parts(d1, (P) => {
      P.add('soot', box(0.5, 0.025, 0.02), { p: [-0.3, 1.05, 0.39], r: [-0.064, 0, 0.6] });
      P.add('soot', box(0.35, 0.02, 0.02), { p: [-0.05, 1.18, 0.385], r: [-0.064, 0, -0.4] });
      P.add('soot', box(0.4, 0.02, 0.02), { p: [0.45, 0.7, 0.41], r: [-0.064, 0, 0.9] });
      P.add('soot', cyl(0.18, 0.18, 0.01, 10), { p: [0.3, 1.1, 0.38], r: [HP - 0.064, 0, 0] });
    }, { name: 'cracks' });
    const d2 = T.group(B, 'dmg2');
    T.parts(d2, (P) => {
      const pts = [[-0.6, 0.6], [-0.2, 0.75], [0.3, 0.65], [0.7, 0.7], [0.0, 0.9], [-0.45, 0.95], [0.5, 1.0]];
      pts.forEach(([x, z], i) => P.add('rubble', rbox(0.25 + (i % 3) * 0.08, 0.16 + (i % 2) * 0.08, 0.22, 0.04), { p: [x, 0.08, z], r: [i * 0.7, i * 1.3, i * 0.4] }));
      P.add('rust', tube([[-0.2, 1.55, 0.2], [-0.15, 1.75, 0.3], [-0.25, 1.9, 0.25]], 0.012, 8, 4));
      P.add('rust', tube([[0.3, 1.55, 0.2], [0.38, 1.8, 0.25], [0.32, 1.95, 0.4]], 0.012, 8, 4));
    }, { name: 'rubble' });
    return {
      update(dt, s, R) {
        const N = R.nodes, hp = R.hp01, tier = R.tier;
        N.lift.scale.set(1, 1 + (tier - 1) * 0.02, 1);
        N.dmg1.visible = hp < 0.66 || R.dead;
        const heavy = hp < 0.33 || R.dead;
        N.dmg2.visible = heavy;
        const idx = s.modIdx || 0;
        const tilt = heavy ? (R.dead ? 1 : 0.45) : 0;
        R.tilt = lerp(R.tilt || 0, tilt, Math.min(1, dt * 5));
        N.upper.rotation.set(-0.55 * R.tilt, 0, (idx % 2 ? 0.25 : -0.2) * R.tilt);
        N.upper.position.y = 1.6 - 0.55 * R.tilt;
        N.upper.position.z = 0.25 * R.tilt;
        N.shield.visible = tier === 5 && !R.dead && (hp > 0.25 || Math.sin((s.time ?? R.t) * 30 + idx) > 0);
        SHIELD.uniforms.uTime.value = s.time ?? R.t;
        if (R.dead) N.lift.rotation.set(0.12, 0, (idx % 2 ? 0.08 : -0.08));
      },
    };
  }, { base: 'none', tierKit: false, noPitch: true, hover: 0, recoil: 0 });
}

export function tower_wall({ width = 8 } = {}) {
  width = clamp(width || 8, 4, 14);
  const n = Math.max(2, Math.round(width / 2));
  const w = width / n;
  const root = new THREE.Group(); root.name = 'tower_wall';
  const mods = [], states = [];
  for (let i = 0; i < n; i++) {
    const m = wallModule();
    m.root.position.x = -width / 2 + w * (i + 0.5);
    m.root.scale.x = w / 2;
    root.add(m.root);
    mods.push(m);
    states.push({ aimYaw: 0, aimPitch: 0, firing: false, deployT: 1, hp01: 1, time: 0, modIdx: i, active: false });
  }
  // stagger the damage so the wall breaks unevenly
  const off = mods.map((_, i) => ((i * 7919) % 13) / 13 * 0.24 - 0.12);
  let tier = 1, dead = false;
  const rig = {
    root, kind: 'wall', width, modules: mods, yawNode: root, pitchNode: root, muzzles: [root], nodes: { root },
    get tier() { return tier; },
    get activeMuzzles() { return rig.muzzles; },
    setTier(t, animate = true) { tier = clamp(Math.round(t) || 1, 1, 5); for (const m of mods) m.setTier(tier, animate); },
    update(dt, s = {}) {
      const hp = s.hp01 ?? 1;
      for (let i = 0; i < n; i++) {
        const st = states[i];
        st.hp01 = hp >= 1 ? 1 : clamp(hp + off[i], 0, 1);
        st.time = s.time ?? 0; st.deployT = s.deployT ?? 1; st.active = !!s.active;
        mods[i].update(dt, st);
      }
    },
    fire() {},
    destroy() { if (dead) return; dead = true; for (const m of mods) m.destroy(); },
    dispose() { for (const m of mods) m.dispose(); },
  };
  return rig;
}

// =====================================================================================================
// 5. Vulture Uplink + 6. its gunship
// =====================================================================================================
export function tower_uplink() {
  return finish(towerRig('uplink', (T) => {
    const B = T.body;
    // docking cradle in the middle of the pad
    T.parts(B, (P) => {
      P.add('gunmetal', cyl(0.5, 0.56, 0.1, 8), { p: [0, 0.05, 0], r: [0, PI / 8, 0] });
      P.add('dark', cyl(0.42, 0.42, 0.02, 8), { p: [0, 0.105, 0], r: [0, PI / 8, 0] });
      P.add('hazard', torus(0.3, 0.025, 4, 8), { p: [0, 0.11, 0], r: [HP, 0, PI / 8], uv: 0.2 });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + PI / 4, sx = Math.sin(a), sz = Math.cos(a);
        P.add('olive', rbox(0.14, 0.1, 0.5, 0.02), { p: [sx * 0.58, 0.08, sz * 0.58], r: [0, a, 0] });
        P.add('olive', prism([[-0.07, 0], [0.07, 0], [0.03, 0.45], [-0.05, 0.45]], 0.1, 0.012), { p: [sx * 0.8, 0.1, sz * 0.8], r: [0, a + HP, 0] });
        P.add('gunmetal', rbox(0.1, 0.06, 0.24, 0.015), { p: [sx * 0.72, 0.54, sz * 0.72], r: [0, a, 0] });
        P.add('steel', cyl(0.02, 0.02, 0.36, 8), { p: [sx * 0.68, 0.3, sz * 0.68], r: [Math.cos(a) * -0.45, 0, Math.sin(a) * 0.45] });
      }
    }, { name: 'cradle' });
    T.parts(B, (P) => {
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * TAU + PI / 4;
        for (const r of [0.38, 0.5, 0.62]) P.add('accent', box(0.05, 0.02, 0.05), { p: [Math.sin(a) * r, 0.14, Math.cos(a) * r], r: [0, a, 0] });
        P.add('accent', box(0.06, 0.02, 0.02), { p: [Math.sin(a) * 0.62, 0.51, Math.cos(a) * 0.62], r: [0, a, 0] });
      }
    }, { name: 'cradleLights' });
    // control tower (back right)
    const tw = T.group(B, 'ctower', { p: [0.68, 0, -0.68] });
    T.parts(tw, (P) => {
      P.add('gunmetal', rbox(0.42, 0.12, 0.42, 0.03), { p: [0, 0.06, 0] });
      for (const [x, z] of [[-0.14, -0.14], [0.14, -0.14], [-0.14, 0.14], [0.14, 0.14]]) P.add('olive', cyl(0.03, 0.04, 1.3, 8), { p: [x * 0.8, 0.75, z * 0.8], r: [z * 0.1, 0, -x * 0.1] });
      for (const y of [0.45, 0.9]) P.add('steel', torus(0.13, 0.012, 4, 4), { p: [0, y, 0], r: [HP, 0, PI / 4] });
      P.add('olive', cyl(0.3, 0.22, 0.12, 8), { p: [0, 1.4, 0], r: [0, PI / 8, 0] });
      P.add('olive', cyl(0.34, 0.32, 0.08, 8), { p: [0, 1.72, 0], r: [0, PI / 8, 0] });
      P.add('gunmetal', cyl(0.24, 0.3, 0.06, 8), { p: [0, 1.79, 0], r: [0, PI / 8, 0] });
      P.add('steel', cyl(0.012, 0.018, 0.75, 6), { p: [0.1, 2.15, 0.05] });
      P.add('steel', cyl(0.006, 0.006, 0.4, 4), { p: [-0.12, 2.0, -0.04] });
      P.add('gunmetal', rbox(0.22, 0.12, 0.08, 0.02), { p: [0, 1.48, 0.27] });
      P.add('rubber', tube([[0, 0.12, 0.2], [-0.25, 0.08, 0.35], [-0.45, 0.13, 0.42]], 0.02, 10, 5));
    }, { name: 'ctowerM' });
    T.parts(tw, (P) => { P.add('glass', cyl(0.31, 0.3, 0.2, 8), { p: [0, 1.56, 0], r: [0, PI / 8, 0] }); }, { name: 'ctowerGlass' });
    T.glowMesh(tw, sphere(0.03, 8, 6), 'accent', { p: [0.1, 2.54, 0.05], name: 'upBeacon' });
    T.parts(tw, (P) => { P.add('accent', torus(0.305, 0.008, 4, 8), { p: [0, 1.47, 0], r: [HP, 0, PI / 8] }); }, { name: 'cabinGlow' });
    const dish = T.group(tw, 'upDish', { p: [-0.05, 1.82, 0] });
    T.parts(dish, (P) => {
      P.add('steel', cyl(0.02, 0.02, 0.14, 6), { p: [0, 0.07, 0] });
      P.add('plate', lathe([[0.02, -0.02], [0.14, 0.02], [0.24, 0.09], [0.25, 0.1], [0.02, 0.0]], 16), { p: [0, 0.2, 0.05], r: [HP - 0.5, 0, 0] });
      P.add('steel', cyl(0.008, 0.008, 0.22, 4), { p: [0, 0.24, 0.15], r: [HP - 0.5, 0, 0] });
    }, { name: 'upDishM' });
    // fuel bowser + ammo crates (back left)
    T.parts(B, (P) => {
      P.add('olive', cyl(0.16, 0.16, 0.55, 14), { p: [-0.72, 0.22, -0.55], r: AX });
      P.add('gunmetal', rbox(0.62, 0.06, 0.34, 0.02), { p: [-0.72, 0.03, -0.55] });
      P.add('hazard', cyl(0.162, 0.162, 0.05, 14), { p: [-0.72, 0.22, -0.55], r: AX, uv: 0.2 });
      P.add('tan', rbox(0.3, 0.18, 0.2, 0.02), { p: [-0.85, 0.09, 0.62], r: [0, 0.4, 0] });
      P.add('tan', rbox(0.28, 0.16, 0.18, 0.02), { p: [-0.83, 0.26, 0.6], r: [0, 0.2, 0] });
      P.add('rubber', tube([[-0.45, 0.22, -0.55], [-0.3, 0.05, -0.4], [-0.25, 0.12, -0.22]], 0.02, 10, 5));
    }, { name: 'upSupply' });
    // Mk II: armoured cabin skirt + stripes
    T.parts(tw, (P) => {
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; P.add('plate', plate(0.26, 0.2, 0.03, 0.04), { p: [Math.sin(a) * 0.3, 1.36, Math.cos(a) * 0.3], r: [0.2, a, 0], order: 'YXZ' }); }
      P.add('accentPaint', box(0.3, 0.04, 0.03), { p: [-0.72, 0.36, -0.55] });
    }, { minTier: 2, name: 'up2' });
    // Mk III: landing beacon pylons
    T.parts(B, (P) => {
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; P.add('gunmetal', cyl(0.04, 0.06, 0.32, 8), { p: [Math.sin(a) * 1.02, 0.16, Math.cos(a) * 1.02] }); }
    }, { minTier: 3, name: 'up3' });
    T.parts(B, (P) => {
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; P.add('core', cyl(0.035, 0.035, 0.12, 8), { p: [Math.sin(a) * 1.02, 0.38, Math.cos(a) * 1.02] }); }
    }, { minTier: 3, name: 'up3G' });
    // Mk IV: phased-array panel on the tower
    T.parts(tw, (P) => {
      P.add('gunmetal', rbox(0.36, 0.42, 0.05, 0.02), { p: [0, 1.0, 0.25], r: [-0.15, 0, 0] });
      P.add('plate', rbox(0.3, 0.36, 0.02, 0.01), { p: [0, 1.0, 0.28], r: [-0.15, 0, 0] });
    }, { minTier: 4, name: 'up4' });
    T.parts(tw, (P) => {
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) P.add('accent', box(0.05, 0.05, 0.01), { p: [-0.09 + i * 0.09, 0.9 + j * 0.1, 0.3 - j * 0.015], r: [-0.15, 0, 0] });
    }, { minTier: 4, name: 'up4G' });
    // Mk V: holographic flight-path ring
    const holo = T.group(B, 'flightRing', { minTier: 5, p: [0, 2.7, 0] });
    fx(holo, torus(1.8, 0.018, 4, 96), additiveMat('uplinkPath', TIER_COLORS[4], 1.6, { opacity: 0.8 }), { r: [HP, 0, 0] });
    fx(holo, torus(1.8, 0.1, 2, 96), additiveMat('uplinkPathSoft', TIER_COLORS[4], 1.0, { opacity: 0.18 }), { r: [HP, 0, 0], s: [1, 1, 0.1] });
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * TAU;
      T.glowMesh(holo, prism([[-0.12, 0], [0, 0.18], [0.12, 0], [0, 0.07]], 0.02, 0.004), 'core', { p: [Math.sin(a) * 1.8, 0, Math.cos(a) * 1.8], r: [HP, 0, -a - HP], name: 'chev' + i });
    }
    fx(B, cyl(0.02, 0.5, 2.5, 16, true), additiveMat('uplinkBeam', TIER_COLORS[4], 0.8, { opacity: 0.12 }), { p: [0, 1.45, 0], minTier: 5, name: 'upBeam' });
    return {
      update(dt, s, R) {
        const N = R.nodes, time = s.time ?? R.t;
        N.cradleLights.visible = s.active ? (time * 2.5) % 1 < 0.55 : true;
        N.upDish.rotation.y += dt * (s.active ? 1.4 : 0.35);
        N.upBeacon.visible = (time % 1.1) < 0.14;
        if (R.tier === 5) { N.flightRing.rotation.y -= dt * (s.active ? 0.9 : 0.3); N.flightRing.position.y = 2.7 + Math.sin(time * 0.9) * 0.06; }
      },
    };
  }, { base: 'pad', radius: 1.2, noPitch: true, hover: 0.14 }));
}

export function tower_craft() {
  return finish(towerRig('craft', (T) => {
    const A = T.group(T.body, 'airframe');
    // ---- fuselage (Mk I-IV olive / Mk V white shell)
    const fusePts = [[0.0, -2.75], [0.16, -2.65], [0.3, -2.1], [0.44, -1.1], [0.54, -0.1], [0.56, 0.9], [0.52, 1.6], [0.42, 2.25], [0.26, 2.8], [0.08, 3.1], [0.0, 3.14]];
    const shell = (P, slot, k) => P.add(slot, lathe(fusePts.map(([r, y]) => [r * k, y]), 28), { r: [HP, 0, 0], s: [1.0, 1, 0.82] });
    T.parts(A, (P) => {
      shell(P, 'olive', 1);
      // twin tail booms + stabiliser + fins
      for (const sx of [-1, 1]) {
        P.add('olive', cyl(0.13, 0.17, 3.0, 14), { p: [sx * 1.25, 0.32, -1.75], r: [HP, 0, 0] });
        P.add('olive', prism([[0, 0], [0.8, 0], [1.05, 0.95], [0.7, 1.0]], 0.08, 0.02), { p: [sx * 1.25, 0.36, -2.6], r: [0, HP, 0] });
      }
      P.add('olive', prism([[-1.4, 0], [1.4, 0], [1.3, 0.5], [-1.3, 0.5]], 0.07, 0.02), { p: [0, 0.9, -3.4], r: [-HP, 0, 0] });
    }, { maxTier: 4, name: 'airframeM' });
    T.parts(A, (P) => {
      // wings (straight, Mk I-IV)
      for (const sx of [-1, 1]) {
        P.add('olive', prism([[0.35, 0.55], [2.35, 0.32], [2.35, -0.22], [0.35, -0.5]].map(([x, z]) => [x * sx, z]), 0.12, 0.03), { p: [0, 0.36, 0.25], r: [HP, 0, 0] });
      }
    }, { maxTier: 4, name: 'wingsM' });
    T.parts(A, (P) => {
      P.add('glass', sphere(0.34, 22, 14), { p: [0, 0.28, 2.0], s: [0.85, 0.6, 1.65] });
      P.add('gunmetal', torus(0.3, 0.025, 6, 20, PI), { p: [0, 0.3, 2.2], s: [0.95, 0.9, 1] });
      P.add('gunmetal', sphere(0.13, 12, 10), { p: [0, -0.4, 2.45] });
      P.add('dark', rbox(0.5, 0.14, 2.2, 0.05), { p: [0, -0.43, 0.1] });
      for (const sx of [-1, 1]) {
        P.add('gunmetal', cyl(0.06, 0.08, 0.2, 10), { p: [sx * 2.42, 0.36, 0.1], r: AX });
        // VTOL ducts at the wing tips (loop profile so the inner wall faces in)
        P.add('gunmetal', lathe([[0.5, -0.17], [0.6, -0.12], [0.62, 0.1], [0.54, 0.17], [0.49, 0.12], [0.5, -0.17]], 30), { p: [sx * 3.0, 0.36, 0.1] });
        P.add('dark', cyl(0.08, 0.1, 0.18, 12), { p: [sx * 3.0, 0.3, 0.1] });
        P.add('steel', box(1.0, 0.03, 0.05), { p: [sx * 3.0, 0.24, 0.1] });
        P.add('steel', box(0.05, 0.03, 1.0), { p: [sx * 3.0, 0.24, 0.1] });
        // boom roots
        P.add('gunmetal', rbox(0.24, 0.22, 0.5, 0.04), { p: [sx * 1.25, 0.32, -0.2] });
        // skids
        P.add('steel', tube([[sx * 0.4, -0.35, 1.2], [sx * 0.55, -0.62, 1.1], [sx * 0.6, -0.7, 0.4], [sx * 0.6, -0.7, -0.8], [sx * 0.5, -0.6, -1.0]], 0.03, 16, 6));
        P.add('steel', cyl(0.025, 0.025, 0.45, 6), { p: [sx * 0.5, -0.5, -0.5], r: [0, 0, sx * 0.4] });
      }
      // dorsal sensor spine + antenna
      P.add('gunmetal', rbox(0.18, 0.12, 1.3, 0.04), { p: [0, 0.5, -0.4] });
      P.add('steel', cyl(0.008, 0.012, 0.45, 4), { p: [0, 0.75, -0.9], r: [-0.5, 0, 0] });
      // rear cargo ramp seam
      P.add('dark', rbox(0.5, 0.03, 0.7, 0.01), { p: [0, -0.28, -2.0], r: [0.18, 0, 0] });
    }, { name: 'detailM' });
    T.parts(A, (P) => {
      for (const sx of [-1, 1]) P.add('hazard', torus(0.615, 0.022, 4, 30), { p: [sx * 3.0, 0.42, 0.1], r: [HP, 0, 0], uv: 0.3 });
      P.add('tan', plate(0.7, 0.36, 0.02, 0.06), { p: [-0.5, 0.05, 1.3], r: [0, -HP + 0.06, 0] });
    }, { maxTier: 4, name: 'decalM' });
    // ---- Mk V white swept airframe
    T.parts(A, (P) => {
      shell(P, 'plate', 1.03);
      for (const sx of [-1, 1]) {
        P.add('plate', prism([[0.35, 0.75], [2.4, 0.0], [2.45, -0.35], [0.35, -0.55]].map(([x, z]) => [x * sx, z]), 0.12, 0.03), { p: [0, 0.36, 0.25], r: [HP, 0, 0] });
        P.add('plate', cyl(0.12, 0.19, 3.0, 16), { p: [sx * 1.25, 0.32, -1.75], r: [HP, 0, 0] });
        P.add('plate', prism([[0, 0], [0.9, 0], [1.35, 1.05], [1.0, 1.1]], 0.08, 0.02), { p: [sx * 1.25, 0.36, -2.6], r: [0, HP, sx * 0.25] });
      }
      P.add('plate', prism([[-1.45, 0], [1.45, 0], [1.6, 0.55], [-1.6, 0.55]], 0.07, 0.02), { p: [0, 0.9, -3.45], r: [-HP, 0, 0] });
      for (const sx of [-1, 1]) P.add('gunmetal', box(0.06, 0.04, 2.6), { p: [sx * 0.5, 0.18, -0.2] });
    }, { minTier: 5, name: 'airframe5' });
    T.parts(A, (P) => {
      for (const sx of [-1, 1]) {
        P.add('core', torus(0.615, 0.018, 4, 30), { p: [sx * 3.0, 0.42, 0.1], r: [HP, 0, 0] });
        P.add('core', box(0.03, 0.03, 2.6), { p: [sx * 0.55, 0.2, -0.2] });
        P.add('core', box(1.8, 0.02, 0.03), { p: [sx * 1.4, 0.36, 0.63], r: [0, -sx * 0.36, 0] });
      }
    }, { minTier: 5, name: 'airframe5G' });
    // ---- tier accent stripes (all tiers) + wing/boom stripes Mk II+
    T.parts(A, (P) => { for (const sx of [-1, 1]) P.add('accent', box(0.02, 0.04, 0.9), { p: [sx * 0.555, 0.05, 1.2], r: [0, sx * -0.03, 0] }); }, { name: 'stripeG' });
    T.parts(A, (P) => {
      for (const sx of [-1, 1]) P.add('accentPaint', box(0.35, 0.02, 0.3), { p: [sx * 1.25, 0.43, -0.6] });
    }, { minTier: 2, name: 'stripe2' });
    // ---- fans (spin)
    for (const [i, sx] of [[0, -1], [1, 1]]) {
      const fan = T.group(A, 'fan' + i, { p: [sx * 3.0, 0.34, 0.1] });
      T.parts(fan, (P) => {
        for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; P.add('gunmetal', box(0.4, 0.012, 0.1), { p: [Math.cos(a) * 0.27, 0, -Math.sin(a) * 0.27], r: [0.35, a, 0], order: 'YXZ' }); }
        P.add('steel', cyl(0.1, 0.1, 0.06, 12));
      }, { name: 'fanM' + i });
    }
    // ---- rear jets: Mk I-III small, Mk IV-V large; Mk V energy
    const jet = (P, slot, r, len, z) => {
      for (const sx of [-1, 1]) {
        P.add(slot, cyl(r * 0.92, r, len, 18), { p: [sx * 0.62, 0.22, z], r: AZ });
        P.add('gunmetal', cyl(r * 1.05, r * 1.05, 0.12, 18), { p: [sx * 0.62, 0.22, z + len / 2], r: AZ });
        P.add('dark', cyl(r * 0.8, r * 0.8, 0.02, 18), { p: [sx * 0.62, 0.22, z + len / 2 + 0.06], r: AZ });
        P.add('gunmetal', cyl(r * 0.78, r * 0.9, 0.22, 18, true), { p: [sx * 0.62, 0.22, z - len / 2 - 0.1], r: AZ });
        P.add('gunmetal', rbox(0.3, 0.1, len * 0.7, 0.03), { p: [sx * 0.42, 0.28, z] });
      }
    };
    T.parts(A, (P) => jet(P, 'olive', 0.2, 1.0, -1.2), { maxTier: 3, name: 'jetS' });
    T.parts(A, (P) => jet(P, 'gunmetal', 0.29, 1.4, -1.25), { minTier: 4, maxTier: 4, name: 'jetL' });
    T.parts(A, (P) => jet(P, 'plate', 0.29, 1.4, -1.25), { minTier: 5, name: 'jetL5' });
    T.parts(A, (P) => { for (const sx of [-1, 1]) P.add('accent', cyl(0.15, 0.15, 0.02, 16), { p: [sx * 0.62, 0.22, -1.81], r: AZ }); }, { maxTier: 3, name: 'jetSG' });
    T.parts(A, (P) => { for (const sx of [-1, 1]) { P.add('accent', cyl(0.22, 0.22, 0.02, 16), { p: [sx * 0.62, 0.22, -2.06], r: AZ }); } }, { minTier: 4, name: 'jetLG' });
    T.parts(A, (P) => { for (const sx of [-1, 1]) for (const z of [-0.95, -1.25, -1.55]) P.add('core', torus(0.3, 0.014, 4, 24), { p: [sx * 0.62, 0.22, z] }); }, { minTier: 5, name: 'jet5G' });
    const plumeS = additiveMat('craftPlume', 0x6ab8ff, 1.6, { opacity: 0.55 });
    const plume5 = additiveMat('craftPlume5', 0xffc860, 2.0, { opacity: 0.6 });
    const fanGlow = additiveMat('craftFan', 0x8ac8ff, 1.0, { opacity: 0.22 });
    for (const [i, sx] of [[0, -1], [1, 1]]) {
      fx(A, cyl(0.13, 0.02, 0.9, 14, true), plumeS, { p: [sx * 0.62, 0.22, -2.2], r: [-HP, 0, 0], maxTier: 3, name: 'plumeS' + i });
      fx(A, cyl(0.19, 0.02, 1.3, 14, true), plumeS, { p: [sx * 0.62, 0.22, -2.7], r: [-HP, 0, 0], minTier: 4, maxTier: 4, name: 'plumeL' + i });
      fx(A, cyl(0.21, 0.02, 1.6, 14, true), plume5, { p: [sx * 0.62, 0.22, -2.85], r: [-HP, 0, 0], minTier: 5, name: 'plume5' + i });
      fx(A, cyl(0.5, 0.62, 0.5, 24, true), fanGlow, { p: [sx * 3.0, -0.05, 0.1], name: 'fanWash' + i });
    }
    // ---- side guns (all point to -X; the gunship circles CCW and strafes its left side)
    const cannon = (name, z, minTier, maxTier) => {
      const g = T.group(A, name, { minTier, maxTier, p: [-0.5, -0.26, z] });
      T.parts(g, (P) => {
        P.add('gunmetal', rbox(0.36, 0.42, 0.6, 0.06), { p: [0.02, 0, 0] });
        P.add('dark', sphere(0.19, 16, 12), { p: [-0.16, 0, 0], s: [0.75, 1, 1] });
        P.add('olive', plate(0.62, 0.5, 0.04, 0.1), { p: [-0.07, 0.05, 0], r: [0, -HP, 0] });
      }, { name: name + 'M' });
      const brl = T.group(g, name + 'Brl');
      T.parts(brl, (P) => {
        P.add('steel', cyl(0.05, 0.058, 1.3, 14), { p: [-0.95, 0, 0], r: AX });
        P.add('gunmetal', cyl(0.095, 0.095, 0.45, 14), { p: [-0.42, 0, 0], r: AX });
        for (const x of [-0.3, -0.42, -0.54]) P.add('dark', cyl(0.1, 0.1, 0.03, 14), { p: [x, 0, 0], r: AX });
        P.add('gunmetal', cyl(0.075, 0.075, 0.18, 12), { p: [-1.62, 0, 0], r: AX });
        P.add('dark', box(0.12, 0.04, 0.17), { p: [-1.62, 0, 0] });
        P.add('gunmetal', rbox(0.2, 0.12, 0.14, 0.02), { p: [-0.42, 0.13, 0] });
      }, { name: name + 'BrlM' });
      T.muzzle(brl, [-1.74, 0, 0]);
      return g;
    };
    cannon('cannon0', 1.3, 1, 5);
    cannon('cannon1', -0.65, 2, 5);
    // Mk III: rocket pods under the wings (fire forward)
    for (const [i, sx] of [[0, -1], [1, 1]]) {
      const pod = T.group(A, 'pod' + i, { minTier: 3, p: [sx * 1.7, 0.1, 0.35] });
      T.parts(pod, (P) => {
        P.add('olive', cyl(0.17, 0.17, 0.9, 14), { r: AZ });
        P.add('gunmetal', cyl(0.18, 0.15, 0.12, 14), { p: [0, 0, -0.5], r: AZ });
        P.add('hazard', cyl(0.172, 0.172, 0.05, 14), { p: [0, 0, 0.3], r: AZ, uv: 0.2 });
        P.add('gunmetal', box(0.05, 0.2, 0.4), { p: [0, 0.15, 0] });
        for (let k = 0; k < 7; k++) { const a = (k / 6) * TAU; const rr = k === 6 ? 0 : 0.1; P.add('dark', cyl(0.035, 0.035, 0.02, 8), { p: [Math.cos(a) * rr, Math.sin(a) * rr, 0.451], r: AZ }); }
      }, { name: 'podM' + i });
      T.muzzle(pod, [0, 0, 0.5]);
    }
    // Mk IV: armour (cheek plates, belly plate)
    T.parts(A, (P) => {
      for (const sx of [-1, 1]) {
        P.add('gunmetal', plate(1.4, 0.42, 0.05, 0.1), { p: [sx * 0.55, 0.05, 1.45], r: [0, sx * (HP - 0.12), 0] });
        P.add('gunmetal', plate(1.2, 0.3, 0.05, 0.08), { p: [sx * 0.57, 0.12, -0.6], r: [0, sx * HP, 0] });
      }
      P.add('gunmetal', rbox(0.7, 0.08, 1.6, 0.03), { p: [0, -0.48, 0.6] });
      P.add('steel', rbox(0.26, 0.18, 0.4, 0.04), { p: [0.45, 0.55, 0.5] });
    }, { minTier: 4, maxTier: 4, name: 'armour4' });
    T.parts(A, (P) => { P.add('accent', box(0.3, 0.02, 0.02), { p: [0.45, 0.65, 0.71] }); }, { minTier: 4, name: 'armour4G' });
    // Mk V: heavy howitzer amidships
    const how = T.group(A, 'howitzer', { minTier: 5, p: [-0.5, -0.2, 0.32] });
    T.parts(how, (P) => {
      P.add('plate', rbox(0.5, 0.5, 0.6, 0.08), { p: [0, 0, 0] });
      P.add('gunmetal', cyl(0.16, 0.16, 0.4, 16), { p: [-0.35, 0, 0], r: AX });
    }, { name: 'howM' });
    const howB = T.group(how, 'howitzerBrl');
    T.parts(howB, (P) => {
      P.add('gunmetal', cyl(0.12, 0.14, 2.0, 18), { p: [-1.35, 0, 0], r: AX });
      P.add('plate', cyl(0.18, 0.18, 0.5, 18), { p: [-0.55, 0, 0], r: AX });
      P.add('steel', rbox(0.34, 0.3, 0.3, 0.04), { p: [-2.45, 0, 0] });
      P.add('dark', box(0.16, 0.32, 0.16), { p: [-2.45, 0, 0] });
    }, { name: 'howBM' });
    T.parts(howB, (P) => { for (let k = 0; k < 5; k++) P.add('core', torus(0.145, 0.018, 6, 20), { p: [-0.95 - k * 0.24, 0, 0], r: [0, HP, 0] }); }, { name: 'howBG' });
    T.muzzle(howB, [-2.62, 0, 0]);
    // ---- nav lights
    fx(A, sphere(0.06, 8, 6), NAV_RED(), { p: [-3.63, 0.36, 0.1], name: 'navL' });
    fx(A, sphere(0.06, 8, 6), NAV_GREEN(), { p: [3.63, 0.36, 0.1], name: 'navR' });
    const strobe = T.group(A, 'strobe');
    fx(strobe, sphere(0.05, 8, 6), NAV_WHITE(), { p: [-1.25, 1.36, -3.6] });
    fx(strobe, sphere(0.05, 8, 6), NAV_WHITE(), { p: [1.25, 1.36, -3.6] });
    fx(strobe, sphere(0.045, 8, 6), NAV_RED(), { p: [0, -0.5, -0.4] });
    fx(A, sphere(0.04, 8, 6), LAMP(), { p: [0, -0.42, 2.6], name: 'chinLamp' });
    return {
      update(dt, s, R) {
        const N = R.nodes, time = s.time ?? R.t;
        N.lift.scale.setScalar(1);
        N.fan0.rotation.y += dt * 30; N.fan1.rotation.y -= dt * 30;
        N.strobe.visible = (time % 1.3) < 0.07 || ((time + 0.15) % 1.3) < 0.07;
        N.airframe.rotation.z = Math.sin(time * 0.7) * 0.025;
        N.airframe.position.y = Math.sin(time * 1.1) * 0.05;
        const fl = 1 + Math.sin(time * 37) * 0.06 + Math.sin(time * 23) * 0.05;
        for (const k of ['plumeS0', 'plumeS1', 'plumeL0', 'plumeL1', 'plume50', 'plume51']) N[k].scale.set(1, fl, 1);
        const rk = Math.max(0, R.kick);
        N.cannon0Brl.position.x = rk * 0.18 * ((R.gun || 0) === 0 ? 1 : 0.3);
        N.cannon1Brl.position.x = rk * 0.18 * ((R.gun || 0) === 1 ? 1 : 0.3);
        N.howitzerBrl.position.x = rk * 0.25;
      },
      fire(R) { R.gun = ((R.gun || 0) + 1) % (R.tier >= 2 ? 2 : 1); },
    };
  }, { base: 'none', tierKit: false, noPitch: true, hover: 0, recoil: 0 }));
}

// =====================================================================================================
// 7. Rhino Motor Pool + 8. its rover
// =====================================================================================================
export function tower_depot() {
  return finish(towerRig('depot', (T) => {
    const B = T.body;
    const HW = 0.95, HD = 0.9, HH = 1.45, HZ = -0.2; // hangar half-width/half-depth/height, centre z
    const DW = 1.4, DH = 1.15; // door
    const RR = 2.2, PHI = Math.asin((HW + 0.08) / RR), RC = RR * Math.cos(PHI); // roof arc
    const arcRoof = (r, len) => new THREE.CylinderGeometry(r, r, len, 20, 1, true, PI - PHI, PHI * 2);
    const gable = [];
    for (let k = 0; k <= 10; k++) { const a = -PHI + (k / 10) * PHI * 2; gable.push([Math.sin(a) * RR, Math.cos(a) * RR - RC]); }
    T.parts(B, (P) => {
      P.add('concrete', rbox(2.6, 0.12, 2.6, 0.03), { p: [0, 0.06, 0] });
      P.add('dark', box(1.5, 0.012, 0.6), { p: [0, 0.125, 0.95] });
    }, { name: 'slab' });
    T.parts(B, (P) => {
      for (const sx of [-1, 1]) P.add('hazard', box(0.1, 0.014, 0.6), { p: [sx * 0.78, 0.126, 0.95], uv: 0.2 });
      P.add('hazard', box(1.5, 0.014, 0.08), { p: [0, 0.127, 1.24], uv: 0.2 });
    }, { name: 'slabMark' });
    // hangar shell with a door frame
    T.parts(B, (P) => {
      const y0 = 0.12;
      P.add('olive', rbox(0.1, HH, HD * 2, 0.02), { p: [-HW, y0 + HH / 2, HZ] });
      P.add('olive', rbox(0.1, HH, HD * 2, 0.02), { p: [HW, y0 + HH / 2, HZ] });
      P.add('olive', rbox(HW * 2, HH, 0.1, 0.02), { p: [0, y0 + HH / 2, HZ - HD] });
      // front wall: pillars around the door + header
      const sideW = HW - DW / 2;
      for (const sx of [-1, 1]) P.add('olive', rbox(sideW, HH, 0.12, 0.02), { p: [sx * (DW / 2 + sideW / 2), y0 + HH / 2, HZ + HD] });
      P.add('olive', rbox(DW, HH - DH, 0.12, 0.02), { p: [0, y0 + DH + (HH - DH) / 2, HZ + HD] });
      // roof (shallow arch) + gable fills
      P.add('gunmetal', arcRoof(RR, HD * 2 + 0.2), { p: [0, y0 + HH - RC, HZ], r: AZ });
      for (const sz of [-1, 1]) P.add('olive', prism(gable, 0.1, 0.01), { p: [0, y0 + HH, HZ + sz * (HD - 0.0)] });
      // door frame + roll drum housing
      for (const sx of [-1, 1]) P.add('gunmetal', box(0.08, DH, 0.16), { p: [sx * (DW / 2 + 0.02), y0 + DH / 2, HZ + HD + 0.02] });
      P.add('gunmetal', rbox(DW + 0.16, 0.18, 0.22, 0.04), { p: [0, y0 + DH + 0.09, HZ + HD + 0.07] });
      // roof vents + side window
      for (const x of [-0.45, 0.45]) { P.add('gunmetal', cyl(0.09, 0.1, 0.16, 10), { p: [x, y0 + HH + 0.24, HZ - 0.4] }); P.add('dark', cyl(0.12, 0.12, 0.03, 10), { p: [x, y0 + HH + 0.33, HZ - 0.4] }); }
      P.add('tan', rbox(0.6, 0.3, 0.04, 0.015), { p: [0, y0 + DH + 0.33, HZ + HD + 0.07] });
      P.add('steel', box(0.02, 0.4, 0.5), { p: [HW + 0.05, 0.85, HZ - 0.25] });
    }, { name: 'hangar' });
    T.parts(B, (P) => { P.add('glass', box(0.02, 0.3, 0.42), { p: [HW + 0.06, 0.85, HZ - 0.25] }); }, { name: 'hangarGlass' });
    // dark interior + strip lights (seen when the door rolls up)
    T.parts(B, (P) => { P.add('dark', box(DW - 0.02, DH - 0.02, 0.02), { p: [0, 0.12 + DH / 2, HZ - HD + 0.07] }); P.add('rubber', box(DW, 0.01, HD * 1.9), { p: [0, 0.125, HZ] }); }, { name: 'interior' });
    T.parts(B, (P) => { for (const sx of [-1, 1]) P.add('accent', box(0.02, 0.03, HD * 1.6), { p: [sx * (HW - 0.06), 1.15, HZ] }); }, { name: 'interiorG' });
    // roll-up door (slats hanging from the drum)
    const door = T.group(B, 'door', { p: [0, 0.12 + DH, HZ + HD + 0.05] });
    T.parts(door, (P) => {
      const n = 9;
      for (let i = 0; i < n; i++) P.add(i % 4 === 3 ? 'gunmetal' : 'steel', rbox(DW - 0.04, DH / n - 0.012, 0.03, 0.01), { p: [0, -(i + 0.5) * (DH / n), 0] });
    }, { maxTier: 4, name: 'doorM' });
    T.parts(door, (P) => {
      const n = 9;
      for (let i = 0; i < n; i++) P.add('plate', rbox(DW - 0.04, DH / n - 0.012, 0.03, 0.01), { p: [0, -(i + 0.5) * (DH / n), 0] });
    }, { minTier: 5, name: 'doorM5' });
    T.parts(door, (P) => { P.add('hazard', box(DW - 0.04, 0.08, 0.035), { p: [0, -DH + 0.04, 0], uv: 0.2 }); }, { name: 'doorEdge' });
    // fuel pump (front right)
    T.parts(B, (P) => {
      P.add('olive', rbox(0.3, 0.6, 0.22, 0.03), { p: [1.05, 0.42, 0.75] });
      P.add('dark', rbox(0.22, 0.14, 0.02, 0.01), { p: [1.05, 0.58, 0.87] });
      P.add('gunmetal', rbox(0.36, 0.06, 0.28, 0.02), { p: [1.05, 0.15, 0.75] });
      P.add('rubber', tube([[1.2, 0.5, 0.75], [1.3, 0.32, 0.82], [1.25, 0.18, 0.95], [1.15, 0.3, 0.98]], 0.018, 14, 5));
      P.add('steel', cyl(0.06, 0.06, 0.3, 10), { p: [1.05, 0.28, 0.75] });
      P.add('hazard', box(0.31, 0.05, 0.225), { p: [1.05, 0.74, 0.75], uv: 0.2 });
      // oil drums
      P.add('rust', cyl(0.12, 0.12, 0.36, 14), { p: [-1.1, 0.3, -1.05] });
      P.add('olive', cyl(0.12, 0.12, 0.36, 14), { p: [-0.85, 0.3, -1.12] });
    }, { name: 'pump' });
    T.glowMesh(B, box(0.05, 0.03, 0.01), 'accent', { p: [1.0, 0.6, 0.878], name: 'pumpLed' });
    // jib crane (front left)
    T.parts(B, (P) => {
      P.add('gunmetal', rbox(0.3, 0.08, 0.3, 0.02), { p: [-1.05, 0.16, 0.8] });
      P.add('tan', cyl(0.05, 0.06, 1.5, 10), { p: [-1.05, 0.95, 0.8] });
    }, { name: 'craneBase' });
    const crane = T.group(B, 'crane', { p: [-1.05, 1.65, 0.8] });
    T.parts(crane, (P) => {
      P.add('tan', rbox(0.1, 0.1, 0.9, 0.02), { p: [0, 0.02, 0.35] });
      P.add('tan', tube([[0, -0.3, 0], [0, -0.1, 0.35], [0, 0, 0.7]], 0.02, 8, 5));
      P.add('gunmetal', rbox(0.18, 0.16, 0.2, 0.03), { p: [0, 0.02, -0.12] });
      P.add('steel', cyl(0.005, 0.005, 0.7, 4), { p: [0, -0.33, 0.72] });
      P.add('hazard', rbox(0.06, 0.08, 0.06, 0.01), { p: [0, -0.7, 0.72], uv: 0.1 });
      P.add('steel', torus(0.03, 0.008, 4, 8, PI * 1.5), { p: [0, -0.77, 0.72] });
    }, { name: 'craneM' });
    // warning beacons (blink while the vehicle is out)
    const bcn = T.group(B, 'beacons');
    for (const sx of [-1, 1]) fx(bcn, sphere(0.05, 10, 8), AMBER(), { p: [sx * (DW / 2 + 0.12), 0.12 + DH + 0.24, HZ + HD + 0.1] });
    // Mk II: armour cladding + light bar
    T.parts(B, (P) => {
      for (const sx of [-1, 1]) { P.add('plate', plate(HD * 1.7, 0.7, 0.04, 0.1), { p: [sx * (HW + 0.06), 0.55, HZ], r: [0, HP, 0] }); }
      P.add('accentPaint', box(0.9, 0.05, 0.02), { p: [0, 0.12 + DH + 0.33, HZ + HD + 0.1] });
    }, { minTier: 2, name: 'dep2' });
    T.glowMesh(B, box(DW, 0.03, 0.03), 'accent', { p: [0, 0.12 + DH + 0.205, HZ + HD + 0.19], minTier: 2, name: 'doorBar' });
    // Mk III: charging pylons beside the apron
    T.parts(B, (P) => {
      for (const sx of [-1, 1]) {
        P.add('gunmetal', cyl(0.07, 0.09, 0.08, 10), { p: [sx * 0.88, 0.16, 1.15] });
        P.add('gunmetal', cyl(0.035, 0.035, 0.7, 8), { p: [sx * 0.88, 0.5, 1.15] });
        for (let k = 0; k < 3; k++) P.add('copper', torus(0.055, 0.016, 6, 12), { p: [sx * 0.88, 0.32 + k * 0.12, 1.15], r: [HP, 0, 0] });
      }
    }, { minTier: 3, name: 'dep3' });
    T.parts(B, (P) => { for (const sx of [-1, 1]) P.add('core', sphere(0.05, 10, 8), { p: [sx * 0.88, 0.9, 1.15] }); P.add('core', box(0.5, 0.02, 0.02), { p: [0, 0.135, 1.24] }); }, { minTier: 3, name: 'dep3G' });
    // Mk IV: workshop annex + roof radar
    T.parts(B, (P) => {
      P.add('gunmetal', rbox(0.5, 0.8, 0.9, 0.03), { p: [-1.05 - 0.0, 0.52, -0.55] });
      P.add('plate', rbox(0.54, 0.05, 0.94, 0.02), { p: [-1.05, 0.95, -0.55] });
      P.add('gunmetal', cyl(0.05, 0.07, 0.3, 8), { p: [0.4, 1.95, -0.6] });
    }, { minTier: 4, name: 'dep4' });
    const dd = T.group(B, 'depotDish', { minTier: 4, p: [0.4, 2.12, -0.6] });
    T.parts(dd, (P) => {
      P.add('plate', rbox(0.5, 0.18, 0.04, 0.02), { p: [0, 0.06, 0], r: [-0.25, 0, 0] });
      P.add('gunmetal', box(0.06, 0.08, 0.06), { p: [0, -0.02, -0.02] });
    }, { name: 'depotDishM' });
    T.glowMesh(B, box(0.3, 0.025, 0.02), 'accent', { p: [-1.05, 0.7, -0.09], minTier: 4, name: 'annexG' });
    // Mk V: white shell + glowing door frame + hover pad
    T.parts(B, (P) => {
      P.add('plate', arcRoof(RR + 0.03, HD * 2 + 0.26), { p: [0, 0.12 + HH - RC, HZ], r: AZ });
      for (const sx of [-1, 1]) P.add('plate', rbox(HW - DW / 2 + 0.02, HH + 0.02, 0.06, 0.02), { p: [sx * (DW / 2 + (HW - DW / 2) / 2), 0.12 + HH / 2, HZ + HD + 0.07] });
    }, { minTier: 5, name: 'dep5' });
    T.parts(B, (P) => {
      for (const sx of [-1, 1]) P.add('core', box(0.03, DH, 0.03), { p: [sx * (DW / 2 + 0.07), 0.12 + DH / 2, HZ + HD + 0.11] });
      P.add('core', torus(0.55, 0.02, 4, 32), { p: [0, 0.14, 0.95], r: [HP, 0, 0], s: [1.25, 0.9, 1] });
    }, { minTier: 5, name: 'dep5G' });
    const holo = T.group(B, 'depotHolo', { minTier: 5, p: [0, 2.15, HZ + HD] });
    for (let i = 0; i < 3; i++) T.glowMesh(holo, prism([[-0.16, 0], [0, 0.12], [0.16, 0], [0, 0.05]], 0.02, 0.004), 'core', { p: [-0.36 + i * 0.36, 0, 0], r: [0, 0, PI], name: 'dChev' + i });
    return {
      update(dt, s, R) {
        const N = R.nodes, time = s.time ?? R.t;
        R.open = lerp(R.open || 0, s.active ? 1 : 0, Math.min(1, dt * 2.5));
        const k = smooth(R.open);
        N.door.scale.y = 1 - k * 0.94;
        N.beacons.visible = R.open > 0.05 && (time * 3) % 1 < 0.5;
        N.crane.rotation.y = Math.sin(time * 0.4) * 0.5 - 0.3;
        if (R.tier >= 4) N.depotDish.rotation.y += dt * 1.2;
        if (R.tier === 5) N.depotHolo.position.y = 2.15 + Math.sin(time * 1.5) * 0.05;
        N.pumpLed.visible = Math.sin(time * 2) > -0.5;
      },
    };
  }, { base: 'none', tierKit: false, noPitch: true, hover: 0, radius: 1.25 }));
}

export function tower_rover() {
  return finish(towerRig('rover', (T) => {
    const B = T.body;
    const W = 1.36; // hull width
    // side profile (z, y), extruded along X
    const hullProf = [[1.6, 0.4], [1.78, 0.6], [1.3, 0.98], [-0.95, 1.06], [-1.6, 0.94], [-1.72, 0.5], [-1.5, 0.3], [1.3, 0.3]];
    const hull = (P, slot, k) => P.add(slot, prism(hullProf.map(([z, y]) => [z * k, 0.3 + (y - 0.3) * k]), W * k, 0.04), { r: [0, -HP, 0] });
    T.parts(B, (P) => {
      hull(P, 'olive', 1);
      for (const sx of [-1, 1]) {
        P.add('olive', rbox(0.36, 0.12, 3.15, 0.03), { p: [sx * 0.84, 0.86, -0.05] });
        P.add('gunmetal', rbox(0.3, 0.3, 3.0, 0.04), { p: [sx * 0.72, 0.48, -0.05] });
        // exhaust stack, stowage box, jerry can
        P.add('dark', rbox(0.3, 0.2, 0.6, 0.03), { p: [sx * 0.82, 1.02, -1.05] });
        P.add('olive', rbox(0.1, 0.32, 0.22, 0.02), { p: [sx * 0.72, 1.05, -1.5] });
      }
      P.add('gunmetal', cyl(0.05, 0.05, 0.4, 8), { p: [0.55, 1.15, -1.45] });
      P.add('gunmetal', rbox(0.9, 0.12, 0.12, 0.03), { p: [0, 0.38, 1.72] });
      P.add('steel', torus(0.06, 0.02, 6, 10), { p: [-0.4, 0.33, 1.78], r: [0, HP, 0] });
      P.add('steel', torus(0.06, 0.02, 6, 10), { p: [0.4, 0.33, 1.78], r: [0, HP, 0] });
      P.add('rubber', cyl(0.3, 0.3, 0.18, 16), { p: [0, 0.68, -1.78], r: AZ });
      P.add('dark', rbox(0.2, 0.12, 0.6, 0.02), { p: [-0.35, 1.1, 0.7] });
      P.add('steel', cyl(0.008, 0.012, 1.1, 4), { p: [-0.58, 1.5, -1.2], r: [-0.15, 0, 0] });
    }, { maxTier: 4, name: 'hullM' });
    T.parts(B, (P) => {
      for (const sx of [-1, 1]) P.add('glass', box(0.3, 0.06, 0.02), { p: [sx * 0.33, 0.86, 1.47], r: [-0.65, 0, 0] });
    }, { name: 'slits' });
    T.parts(B, (P) => { P.add('tan', plate(0.55, 0.28, 0.02, 0.05), { p: [0.69, 0.55, 0.3], r: [0, HP, 0] }); }, { maxTier: 4, name: 'decal' });
    fx(B, cyl(0.07, 0.07, 0.03, 12), LAMP(), { p: [0.52, 0.66, 1.71], r: AZ, name: 'lampL' });
    fx(B, cyl(0.07, 0.07, 0.03, 12), LAMP(), { p: [-0.52, 0.66, 1.71], r: AZ, name: 'lampR' });
    fx(B, box(0.14, 0.05, 0.02), NAV_RED(), { p: [0.5, 0.75, -1.73], name: 'tailL' });
    fx(B, box(0.14, 0.05, 0.02), NAV_RED(), { p: [-0.5, 0.75, -1.73], name: 'tailR' });
    // wheels (Mk I-IV)
    const WR = 0.37;
    const wheelPos = [];
    for (const z of [1.1, 0.0, -1.1]) for (const sx of [-1, 1]) wheelPos.push([sx * 0.86, WR, z]);
    wheelPos.forEach((p, i) => {
      const wg = T.group(B, 'wheel' + i, { maxTier: 4, p });
      T.parts(wg, (P) => {
        P.add('rubber', cyl(WR, WR, 0.3, 22), { r: AX });
        for (let k = 0; k < 11; k++) { const a = (k / 11) * TAU; P.add('rubber', box(0.31, 0.05, 0.1), { p: [0, Math.cos(a) * WR, Math.sin(a) * WR], r: [-a, 0, 0] }); }
        const sx = Math.sign(p[0]);
        P.add('gunmetal', cyl(0.2, 0.22, 0.04, 8), { p: [sx * 0.15, 0, 0], r: AX });
        P.add('gunmetal', cyl(0.07, 0.07, 0.08, 8), { p: [sx * 0.18, 0, 0], r: AX });
      }, { name: 'wheelM' + i });
    });
    // ram plow: Mk I-II light, Mk III+ big spiked V plow
    T.parts(B, (P) => {
      P.add('gunmetal', plate(1.7, 0.5, 0.07, 0.1), { p: [0, 0.42, 2.0], r: [-0.3, 0, 0] });
      P.add('hazard', box(1.6, 0.06, 0.075), { p: [0, 0.65, 2.07], r: [-0.3, 0, 0], uv: 0.3 });
      for (const sx of [-1, 1]) P.add('steel', cyl(0.035, 0.035, 0.45, 8), { p: [sx * 0.5, 0.45, 1.8], r: [HP - 0.2, 0, 0] });
    }, { maxTier: 2, name: 'plowS' });
    T.parts(B, (P) => {
      for (const sx of [-1, 1]) {
        P.add('gunmetal', plate(1.1, 0.72, 0.08, 0.12), { p: [sx * 0.5, 0.5, 2.0], r: [-0.25, sx * 0.38, 0], order: 'YXZ' });
        P.add('steel', cyl(0.04, 0.04, 0.5, 8), { p: [sx * 0.45, 0.5, 1.78], r: [HP - 0.15, 0, 0] });
        for (let k = 0; k < 3; k++) for (let j = 0; j < 2; j++) {
          const x = sx * (0.18 + k * 0.3), z = 2.18 - k * 0.11, y = 0.36 + j * 0.3;
          P.add('steel', cyl(0.0, 0.05, 0.3, 6), { p: [x, y, z + 0.12], r: [HP, 0, 0] });
        }
      }
    }, { minTier: 3, name: 'plowL' });
    T.parts(B, (P) => { for (const sx of [-1, 1]) P.add('hazard', box(1.0, 0.06, 0.085), { p: [sx * 0.5, 0.84, 2.0 - 0.09], r: [-0.25, sx * 0.38, 0], order: 'YXZ', uv: 0.3 }); }, { minTier: 3, maxTier: 4, name: 'plowLH' });
    T.parts(B, (P) => { for (const sx of [-1, 1]) P.add('core', box(1.0, 0.03, 0.09), { p: [sx * 0.5, 0.84, 2.0 - 0.09], r: [-0.25, sx * 0.38, 0], order: 'YXZ' }); }, { minTier: 5, name: 'plowLG' });
    // Mk II: side skirts + accent stripes
    T.parts(B, (P) => {
      for (const sx of [-1, 1]) {
        P.add('steel', plate(3.2, 0.32, 0.04, 0.08), { p: [sx * 1.04, 0.7, -0.05], r: [0, HP, 0] });
        P.add('accentPaint', box(0.02, 0.05, 2.4), { p: [sx * 1.065, 0.78, -0.05] });
      }
    }, { minTier: 2, maxTier: 4, name: 'rov2' });
    // Mk IV: heavy appliqué armour
    T.parts(B, (P) => {
      P.add('gunmetal', plate(1.3, 0.6, 0.06, 0.1), { p: [0, 0.85, 1.45], r: [-0.95, 0, 0] });
      for (const sx of [-1, 1]) for (const z of [-0.9, 0, 0.9]) P.add('gunmetal', rbox(0.06, 0.34, 0.8, 0.02), { p: [sx * 1.09, 0.66, z] });
    }, { minTier: 4, maxTier: 4, name: 'rov4' });
    // Mk V: white hover hull, glowing hover pads
    T.parts(B, (P) => {
      hull(P, 'plate', 1.03);
      for (const sx of [-1, 1]) {
        P.add('plate', rbox(0.46, 0.34, 3.3, 0.08), { p: [sx * 0.8, 0.62, -0.05] });
        P.add('gunmetal', rbox(0.4, 0.06, 3.0, 0.02), { p: [sx * 0.8, 0.43, -0.05] });
        for (const z of [1.05, -1.05]) P.add('gunmetal', cyl(0.24, 0.28, 0.1, 18), { p: [sx * 0.78, 0.38, z] });
        P.add('dark', box(0.02, 0.06, 2.4), { p: [sx * 1.035, 0.7, -0.05] });
      }
      P.add('gunmetal', rbox(0.5, 0.12, 0.3, 0.03), { p: [0, 1.12, -1.3] });
    }, { minTier: 5, name: 'rov5' });
    T.parts(B, (P) => {
      for (const sx of [-1, 1]) {
        for (const z of [1.05, -1.05]) P.add('core', cyl(0.2, 0.2, 0.02, 18), { p: [sx * 0.78, 0.32, z] });
        P.add('core', box(0.03, 0.03, 2.4), { p: [sx * 1.045, 0.7, -0.05] });
      }
    }, { minTier: 5, name: 'rov5G' });
    const padGlow = additiveMat('roverPad', TIER_COLORS[4], 1.0, { opacity: 0.22 });
    for (const sx of [-1, 1]) for (const z of [1.05, -1.05]) fx(B, cyl(0.2, 0.27, 0.22, 18, true), padGlow, { p: [sx * 0.78, 0.2, z], minTier: 5, name: 'padFx' });
    // ---- turret
    T.yaw.position.set(0, 1.04, -0.2);
    T.parts(T.yaw, (P) => {
      P.add('gunmetal', cyl(0.42, 0.46, 0.08, 20), { p: [0, 0.04, 0] });
      P.add('olive', prism([[-0.38, 0], [0.38, 0], [0.32, 0.3], [-0.3, 0.32]], 0.8, 0.03), { p: [0, 0.08, 0], r: [0, 0, 0] });
      P.add('olive', cyl(0.2, 0.22, 0.06, 14), { p: [-0.12, 0.42, -0.15] });
      P.add('gunmetal', rbox(0.16, 0.1, 0.12, 0.02), { p: [0.2, 0.43, -0.1] });
      P.add('dark', rbox(0.5, 0.18, 0.25, 0.03), { p: [0, 0.22, -0.48] });
    }, { maxTier: 4, name: 'turretM' });
    T.parts(T.yaw, (P) => {
      P.add('plate', prism([[-0.42, 0], [0.42, 0], [0.3, 0.28], [-0.3, 0.28]], 1.1, 0.04), { p: [0, 0.06, -0.05] });
      P.add('gunmetal', cyl(0.44, 0.48, 0.08, 24), { p: [0, 0.04, 0] });
      P.add('gunmetal', rbox(0.3, 0.12, 0.3, 0.03), { p: [0, 0.38, -0.35] });
    }, { minTier: 5, name: 'turret5' });
    T.glowMesh(T.yaw, box(0.16, 0.03, 0.02), 'accent', { p: [0.2, 0.43, -0.04], maxTier: 4, name: 'turretEye' });
    T.glowMesh(T.yaw, box(0.6, 0.02, 0.02), 'core', { p: [0, 0.2, 0.5], minTier: 5, name: 'turretEye5' });
    T.pitch.position.set(0, 0.24, 0.3);
    // Mk I single MG / Mk II-IV twin MG / Mk V railgun
    const mg = (P, x) => {
      P.add('gunmetal', rbox(0.1, 0.12, 0.36, 0.02), { p: [x, 0, 0.05] });
      P.add('steel', cyl(0.022, 0.022, 0.6, 10), { p: [x, 0.0, 0.52], r: AZ });
      P.add('dark', cyl(0.036, 0.036, 0.3, 10), { p: [x, 0.0, 0.36], r: AZ });
      P.add('gunmetal', cyl(0.03, 0.03, 0.07, 8), { p: [x, 0.0, 0.84], r: AZ });
      P.add('olive', rbox(0.1, 0.12, 0.16, 0.02), { p: [x + (x > 0 ? 0.11 : -0.11), -0.02, 0.0] });
    };
    T.parts(T.kick, (P) => { mg(P, 0); P.add('olive', plate(0.4, 0.24, 0.03, 0.05), { p: [0, 0.02, 0.24] }); }, { maxTier: 1, name: 'mg1' });
    T.parts(T.kick, (P) => { mg(P, -0.13); mg(P, 0.13); P.add('olive', plate(0.56, 0.24, 0.035, 0.05), { p: [0, 0.02, 0.24] }); }, { minTier: 2, maxTier: 4, name: 'mg2' });
    T.parts(T.kick, (P) => { P.add('plate', plate(0.56, 0.26, 0.035, 0.05), { p: [0, 0.02, 0.25] }); }, { minTier: 2, maxTier: 4, name: 'mg2s' });
    const twin = T.group(T.kick, 'mgTwin', { minTier: 2, maxTier: 4 });
    T.muzzle(T.kick, [0, 0, 0.9]); // muzzle0 = primary gun (repositioned per tier)
    T.muzzle(twin, [0.13, 0, 0.9]);
    T.parts(T.kick, (P) => {
      P.add('gunmetal', rbox(0.26, 0.2, 0.6, 0.04), { p: [0, 0, 0.1] });
      for (const sy of [-1, 1]) P.add('plate', rbox(0.06, 0.05, 1.45, 0.015), { p: [0, sy * 0.06, 0.95] });
      for (let k = 0; k < 4; k++) P.add('gunmetal', rbox(0.18, 0.2, 0.05, 0.015), { p: [0, 0, 0.55 + k * 0.25] });
      P.add('steel', cyl(0.04, 0.04, 0.2, 10), { p: [0, -0.14, 0.2], r: AZ });
    }, { minTier: 5, name: 'rail' });
    T.parts(T.kick, (P) => { P.add('core', box(0.025, 0.05, 1.4), { p: [0, 0, 0.95] }); }, { minTier: 5, name: 'railG' });
    // Mk IV+: rocket pod on the turret's right
    const pod = T.group(T.kick, 'rpod', { minTier: 4, p: [0.38, 0.06, 0.0] });
    T.parts(pod, (P) => {
      P.add('olive', rbox(0.2, 0.22, 0.5, 0.03));
      for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) P.add('dark', cyl(0.035, 0.035, 0.02, 10), { p: [-0.045 + i * 0.09, -0.05 + j * 0.1, 0.25], r: AZ });
      P.add('hazard', box(0.205, 0.04, 0.1), { p: [0, 0.0, -0.15], uv: 0.15 });
    }, { name: 'rpodM' });
    T.muzzle(pod, [0, 0, 0.3]);
    return {
      update(dt, s, R) {
        const N = R.nodes, sp = s.speed || 0;
        if (R.tier <= 4) { const a = dt * sp / WR; for (let i = 0; i < 6; i++) N['wheel' + i].rotation.x += a; }
        N.lift.scale.setScalar(1);
        if (!R.dead) N.yaw.scale.setScalar(1.35 * lerp(0.55, 1, easeOutBack(smooth((R.deployT - 0.3) / 0.5))));
        const m0 = N.muzzle0;
        if (R.tier === 1) m0.position.set(0, 0, 0.9); else if (R.tier <= 4) m0.position.set(-0.13, 0, 0.9); else m0.position.set(0, 0, 1.7);
        const time = s.time ?? R.t;
        if (R.tier === 5) { const f = 1 + Math.sin(time * 9) * 0.08; for (const c of N.body.children) if (c.name === 'padFx') c.scale.set(f, 1, f); }
      },
    };
  }, { base: 'none', tierKit: false, hover: 0, recoil: 0.06, pitchMin: -0.15, pitchMax: 0.5, stowPitch: 0 }));
}

// =====================================================================================================
// 9. Shredder Trap
// =====================================================================================================
export function tower_grinder() {
  return finish(towerRig('grinder', (T) => {
    const B = T.body, TOP = 0.24;
    T.parts(B, (P) => {
      P.add('gunmetal', lathe([[1.22, 0.0], [1.2, 0.03], [1.06, TOP - 0.02], [1.02, TOP], [0.0, TOP]], 48));
      P.add('dark', cyl(0.5, 0.5, 0.02, 32), { p: [0, TOP + 0.005, 0] });
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + PI / 8; P.add('steel', cyl(0.025, 0.025, 0.02, 8), { p: [Math.sin(a) * 0.92, TOP + 0.005, Math.cos(a) * 0.92] }); }
    }, { name: 'housing' });
    T.parts(B, (P) => { P.add('hazard', cyl(1.078, 1.214, 0.17, 48, true), { p: [0, 0.125, 0], uv: 0.35 }); }, { name: 'rim' });
    // blade slots (Mk I two blades on X, Mk III+ four)
    const sawA = [HP, -HP, 0, PI];
    T.parts(B, (P) => { for (let i = 0; i < 4; i++) { const a = sawA[i]; P.add('rubber', box(0.08, 0.02, 0.62), { p: [Math.sin(a) * 0.74, TOP + 0.004, Math.cos(a) * 0.74], r: [0, a, 0] }); } }, { name: 'slots' });
    for (let i = 0; i < 4; i++) {
      const a = sawA[i];
      const g = T.group(B, 'saw' + i, { minTier: i < 2 ? 1 : 3, p: [Math.sin(a) * 0.74, TOP - 0.05, Math.cos(a) * 0.74] });
      g.rotation.y = a;
      const sp = T.group(g, 'sawSpin' + i);
      const teeth = (P, slot, r) => { for (let k = 0; k < 16; k++) { const b = (k / 16) * TAU; P.add(slot, prism([[0, -0.03], [0.07, 0], [0, 0.03]], 0.025, 0.004), { p: [0, Math.cos(b) * r, Math.sin(b) * r], r: [-b, -HP, 0], order: 'XYZ' }); } };
      T.parts(sp, (P) => { P.add('steel', cyl(0.27, 0.27, 0.022, 28), { r: AX }); P.add('gunmetal', cyl(0.07, 0.07, 0.06, 10), { r: AX }); teeth(P, 'steel', 0.27); }, { maxTier: 4, name: 'sawM' + i });
      T.parts(sp, (P) => { P.add('gunmetal', cyl(0.24, 0.24, 0.024, 28), { r: AX }); P.add('plate', cyl(0.08, 0.08, 0.06, 10), { r: AX }); }, { minTier: 5, name: 'saw5M' + i });
      T.parts(sp, (P) => { P.add('core', torus(0.25, 0.018, 6, 32), { r: [0, HP, 0] }); teeth(P, 'core', 0.26); }, { minTier: 5, name: 'saw5G' + i });
    }
    // central rotor (spins about Y)
    const rot = T.group(B, 'rotor', { p: [0, TOP + 0.01, 0] });
    T.parts(rot, (P) => {
      P.add('gunmetal', cyl(0.42, 0.44, 0.05, 28), { p: [0, 0.025, 0] });
      for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU; P.add('steel', prism([[-0.03, 0], [0.38, 0], [0.4, 0.06], [-0.01, 0.1]], 0.05, 0.008), { p: [Math.sin(a) * 0.02, 0.04, Math.cos(a) * 0.02], r: [0, a - HP, 0] }); }
      P.add('steel', cyl(0.1, 0.12, 0.08, 12), { p: [0, 0.07, 0] });
    }, { maxTier: 3, name: 'rotorM' });
    T.parts(rot, (P) => {
      P.add('gunmetal', cyl(0.48, 0.5, 0.06, 32), { p: [0, 0.03, 0] });
      for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; P.add(k % 2 ? 'steel' : 'gunmetal', prism([[-0.03, 0], [0.44, 0], [0.46, 0.08], [-0.01, 0.13]], 0.05, 0.008), { p: [0, 0.05, 0], r: [0, a - HP, 0] }); }
      P.add('plate', cyl(0.13, 0.15, 0.1, 14), { p: [0, 0.09, 0] });
    }, { minTier: 4, name: 'rotor4' });
    T.glowMesh(rot, cyl(0.06, 0.06, 0.02, 12), 'accent', { p: [0, 0.15, 0], name: 'rotorHub' });
    T.parts(rot, (P) => { for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; P.add('core', box(0.4, 0.015, 0.02), { p: [Math.sin(a + HP) * 0.25, 0.185, Math.cos(a + HP) * 0.25], r: [0, a, 0] }); } }, { minTier: 5, name: 'rotor5G' });
    // rim lights
    T.parts(B, (P) => { for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; P.add('accent', box(0.08, 0.02, 0.03), { p: [Math.sin(a) * 1.04, TOP - 0.005, Math.cos(a) * 1.04], r: [0, a, 0] }); } }, { name: 'rimLights' });
    // Mk II: armoured rim segments
    T.parts(B, (P) => {
      for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + PI / 8; P.add('plate', rbox(0.34, 0.06, 0.16, 0.02), { p: [Math.sin(a) * 0.95, TOP + 0.02, Math.cos(a) * 0.95], r: [0, a, 0] }); }
    }, { minTier: 2, name: 'gr2' });
    // Mk III: heat vents between the blades
    T.parts(B, (P) => { for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4; P.add('gunmetal', rbox(0.2, 0.05, 0.28, 0.015), { p: [Math.sin(a) * 0.68, TOP + 0.02, Math.cos(a) * 0.68], r: [0, a, 0] }); } }, { minTier: 3, name: 'gr3' });
    T.parts(B, (P) => { for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4; for (let k = 0; k < 3; k++) P.add('core', box(0.14, 0.012, 0.025), { p: [Math.sin(a) * (0.6 + k * 0.08), TOP + 0.047, Math.cos(a) * (0.6 + k * 0.08)], r: [0, a + HP, 0] }); } }, { minTier: 3, name: 'gr3G' });
    // Mk IV: sensor posts at the rim
    T.parts(B, (P) => { for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4; P.add('gunmetal', cyl(0.04, 0.06, 0.22, 8), { p: [Math.sin(a) * 1.08, 0.2, Math.cos(a) * 1.08] }); } }, { minTier: 4, name: 'gr4' });
    T.parts(B, (P) => { for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + PI / 4; P.add('accent', sphere(0.035, 8, 6), { p: [Math.sin(a) * 1.08, 0.33, Math.cos(a) * 1.08] }); } }, { minTier: 4, name: 'gr4G' });
    // Mk V: floating energy ring
    const fr = T.group(B, 'grRing', { minTier: 5, p: [0, 0.55, 0] });
    T.glowMesh(fr, torus(0.6, 0.015, 4, 48), 'core', { r: [HP, 0, 0], name: 'grRingA' });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; T.parts(fr, (P) => { P.add('plate', new THREE.OctahedronGeometry(0.06, 0), { p: [Math.sin(a) * 0.6, 0, Math.cos(a) * 0.6], s: [1, 1.8, 1] }); }, { name: 'grShard' + i }); }
    return {
      update(dt, s, R) {
        const N = R.nodes, w = s.active ? 38 : 2.5;
        R.w = lerp(R.w || 0, w, Math.min(1, dt * 3));
        for (let i = 0; i < 4; i++) N['sawSpin' + i].rotation.x += dt * R.w * (i % 2 ? -1 : 1);
        N.rotor.rotation.y += dt * R.w * 0.5;
        N.lift.scale.set(1, 1, 1);
        if (R.tier === 5) { N.grRing.rotation.y -= dt * (0.6 + R.w * 0.04); N.grRing.position.y = 0.55 + Math.sin((s.time ?? R.t) * 2) * 0.04; }
      },
    };
  }, { base: 'none', tierKit: false, noPitch: true, hover: 0, radius: 1.2 }));
}

// =====================================================================================================
// 10. Gravity Well
// =====================================================================================================
export function tower_gravity() {
  return finish(towerRig('gravity', (T) => {
    const B = T.body, CY = 1.05;
    const violet = glow('gravViolet', 0xa24dff, 4);
    const violetHot = glow('gravVioletHot', 0xd8a0ff, 6);
    // emitter stand
    T.parts(B, (P) => {
      P.add('gunmetal', cyl(0.36, 0.42, 0.14, 16), { p: [0, 0.07, 0] });
      P.add('olive', lathe([[0.34, 0.14], [0.3, 0.24], [0.14, 0.3], [0.1, 0.42]], 16));
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU;
        const sx = Math.sin(a), sz = Math.cos(a);
        P.add('olive', tube([[sx * 0.28, 0.16, sz * 0.28], [sx * 0.5, 0.5, sz * 0.5], [sx * 0.62, 0.9, sz * 0.62], [sx * 0.58, 1.2, sz * 0.58]], 0.045, 16, 8));
        P.add('gunmetal', rbox(0.12, 0.16, 0.12, 0.02), { p: [sx * 0.6, 1.0, sz * 0.6], r: [0, a, 0] });
      }
      P.add('steel', cyl(0.05, 0.05, 0.5, 8), { p: [0, 0.55, 0] });
    }, { name: 'stand' });
    T.parts(B, (P) => {
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; P.add('copper', torus(0.06, 0.018, 6, 14), { p: [Math.sin(a) * 0.5, 0.5, Math.cos(a) * 0.5], r: [HP, 0, 0] }); }
    }, { name: 'standCu' });
    T.parts(B, (P) => { for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; P.add('accent', box(0.02, 0.1, 0.02), { p: [Math.sin(a) * 0.665, 1.0, Math.cos(a) * 0.665], r: [0, a, 0] }); } }, { name: 'standG' });
    // gimbal rings
    const gA = T.group(B, 'gyroA', { p: [0, CY, 0] });
    const gB = T.group(gA, 'gyroB');
    const gC = T.group(gB, 'gyroC', { minTier: 3 });
    const ring = (parent, r, name, minTier = 1, axis = 'x') => {
      T.parts(parent, (P) => {
        P.add('gunmetal', torus(r, 0.03, 8, 48), { r: axis === 'x' ? [0, HP, 0] : [HP, 0, 0] });
        for (let k = 0; k < 4; k++) {
          const b = (k / 4) * TAU;
          const p = axis === 'x' ? [0, Math.cos(b) * r, Math.sin(b) * r] : [Math.cos(b) * r, 0, Math.sin(b) * r];
          P.add('steel', rbox(0.08, 0.08, 0.08, 0.015), { p });
        }
      }, { minTier, name });
      T.parts(parent, (P) => { P.add('accent', torus(r, 0.034, 4, 48, PI * 0.35), { r: axis === 'x' ? [0, HP, 0.3] : [HP, 0, 0.3] }); P.add('accent', torus(r, 0.034, 4, 48, PI * 0.35), { r: axis === 'x' ? [0, HP, PI + 0.3] : [HP, 0, PI + 0.3] }); }, { minTier, name: name + 'G' });
    };
    ring(gA, 0.56, 'ringA', 1, 'y');
    ring(gB, 0.47, 'ringB', 1, 'x');
    ring(gC, 0.39, 'ringC', 3, 'y');
    // Mk II: plated ring A
    T.parts(gA, (P) => { for (let k = 0; k < 4; k++) { const b = (k / 4) * TAU + PI / 4; P.add('plate', rbox(0.18, 0.06, 0.1, 0.02), { p: [Math.cos(b) * 0.56, 0, Math.sin(b) * 0.56], r: [0, -b, 0] }); } }, { minTier: 2, name: 'ringA2' });
    // core: black orb + violet accretion halo (same at every tier)
    const core = T.group(B, 'core', { p: [0, CY, 0] });
    core.add(mesh(sharedGeo(sphere(0.2, 28, 20)), new THREE.MeshStandardMaterial({ color: 0x050308, metalness: 1, roughness: 0.15 }), { name: 'orb' }));
    fx(core, sphere(0.235, 24, 16), additiveMat('gravShell', 0x8a3cff, 1.2, { opacity: 0.35, side: THREE.BackSide }), { name: 'orbShell' });
    const disc = T.group(core, 'accretion');
    disc.rotation.set(0.45, 0, 0.2);
    fx(disc, new THREE.RingGeometry(0.24, 0.42, 48), additiveMat('gravDisc', 0x9b45ff, 1.6, { opacity: 0.55 }), { r: [-HP, 0, 0], name: 'discA' });
    fx(disc, torus(0.25, 0.012, 6, 48), violetHot, { r: [HP, 0, 0], name: 'discRim' });
    fx(disc, torus(0.33, 0.006, 4, 48), violet, { r: [HP, 0, 0], name: 'discRim2' });
    const halo = haloSprite('gravHalo', 0x9a40ff, 1.6, 1.25); halo.name = 'halo'; core.add(halo);
    // Mk IV: emitter prongs aimed at the core
    T.parts(B, (P) => {
      for (let i = 0; i < 3; i++) {
        const a = (i / 3) * TAU + PI / 3;
        const sx = Math.sin(a), sz = Math.cos(a);
        P.add('gunmetal', tube([[sx * 0.3, 0.2, sz * 0.3], [sx * 0.62, 0.35, sz * 0.62], [sx * 0.66, 0.7, sz * 0.66], [sx * 0.42, 0.88, sz * 0.42]], 0.032, 16, 8));
        P.add('gunmetal', rbox(0.12, 0.1, 0.14, 0.02), { p: [sx * 0.3, 0.2, sz * 0.3], r: [0, a, 0] });
      }
    }, { minTier: 4, name: 'grav4' });
    T.parts(B, (P) => { for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + PI / 3; P.add('core', sphere(0.045, 8, 6), { p: [Math.sin(a) * 0.4, 0.89, Math.cos(a) * 0.4] }); } }, { minTier: 4, name: 'grav4G' });
    // Mk V: white plated stand + orbiting outer segments
    T.parts(B, (P) => { for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; P.add('plate', plate(0.16, 0.5, 0.04, 0.05), { p: [Math.sin(a) * 0.56, 0.6, Math.cos(a) * 0.56], r: [-0.25, a, 0], order: 'YXZ' }); } }, { minTier: 5, name: 'grav5' });
    const orbit = T.group(B, 'gOrbit', { minTier: 5, p: [0, CY, 0] });
    T.parts(orbit, (P) => { for (let k = 0; k < 6; k++) { const b = (k / 6) * TAU; P.add('plate', rbox(0.2, 0.05, 0.08, 0.02), { p: [Math.sin(b) * 0.78, 0, Math.cos(b) * 0.78], r: [0, b + HP, 0] }); } }, { name: 'gOrbitM' });
    T.parts(orbit, (P) => { for (let k = 0; k < 6; k++) { const b = (k / 6) * TAU; P.add('core', box(0.12, 0.015, 0.09), { p: [Math.sin(b) * 0.78, 0.03, Math.cos(b) * 0.78], r: [0, b + HP, 0] }); } }, { name: 'gOrbitG' });
    // field ring on the ground (radius 1, scaled to s.radius)
    const field = T.group(T.base, 'fieldRing', { p: [0, 0.03, 0] });
    fx(field, torus(1, 0.012, 4, 96), additiveMat('gravField', 0x9a40ff, 1.4, { opacity: 0.6 }), { r: [HP, 0, 0], name: 'fieldEdge' });
    fx(field, new THREE.RingGeometry(0.25, 1, 64), additiveMat('gravFieldFill', 0x7a30ff, 0.5, { opacity: 0.05 }), { r: [-HP, 0, 0], name: 'fieldFill' });
    T.muzzle(B, [0, CY, 0]);
    return {
      update(dt, s, R) {
        const N = R.nodes, time = s.time ?? R.t, k = s.active ? 3 : 1;
        N.gyroA.rotation.y += dt * 0.6 * k;
        N.gyroB.rotation.x += dt * 0.9 * k;
        N.gyroC.rotation.z += dt * 1.3 * k;
        N.accretion.rotation.y += dt * 2.2 * k;
        const p = 1 + Math.sin(time * 4) * 0.06 * k;
        N.halo.scale.setScalar(1.25 * p * (s.active ? 1.25 : 1));
        N.orbShell.scale.setScalar(1 + Math.sin(time * 7) * 0.03);
        if (R.tier === 5) N.gOrbit.rotation.y -= dt * 0.8 * k;
        const f = N.fieldRing;
        f.visible = !!s.active && !R.dead;
        if (f.visible) { const r = s.radius || 3; f.scale.set(r, 1, r); f.rotation.y += dt * 0.3; }
        N.core.visible = !R.dead;
      },
    };
  }, { base: 'plinth', radius: 0.7, noPitch: true }));
}
