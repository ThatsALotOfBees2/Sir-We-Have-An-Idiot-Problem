// "Heliostat" boss: 14 m solar-lance tripod. A compact faceted ivory/bronze head pod rides on three long,
// thin, triple-jointed legs (hip yaw + IK thigh/shin + vertical spike foot) that walk one leg at a time,
// gait clock driven by ground speed so planted feet never slide. On top, a turret yoke carries a giant
// focusing array: 8 hinged mirror petals around a central lens (weak spot 'core', muzzles[0]); in phase 0
// six armoured iris blades half-shroud the lens. setPhase(1): the iris shatters off (world debris), lens
// fully exposed + brighter; setPhase(2): overheating — glowing cracks on head + pod, smoking vents.
import * as THREE from 'three';
import { G, Parts, bone, hb, Gait, clamp, lerp, smooth, damp, spring, easeIn, easeOut, noise1, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { splayLeg, makeFlash, emitAt } from '../expansion/bosses_common.js';
import { Debris, wrapAngle } from './colossi_common.js';

const C = {
  shell: 0xcdbb94, shellLt: 0xe2d6b8, shellDk: 0x9a8662, bronze: 0x9a7038, copper: 0xb0683a, steel: 0x4c5056,
  dark: 0x26282c, bare: 0xa4a8ac, black: 0x141416, mirror: 0xf4ecd6, mirrorDk: 0xc8bc98,
};
const POD_Y = 9.8, HIP_R = 1.3, HIP_DY = -0.55, L1 = 4.0, L2 = 8.9, L3 = 1.3, FOOT_R = 3.5;
const LEG_ANG = [Math.PI, Math.PI / 3, -Math.PI / 3];
const NPET = 8, NIRIS = 6, PET_R = 1.05;

function buildLeg(pod, i) {
  const th0 = LEG_ANG[i];
  const hip = bone('hip' + i, pod, [Math.sin(th0) * HIP_R, HIP_DY, Math.cos(th0) * HIP_R]);
  const th = bone('th' + i, hip);
  {
    const P = new Parts(0.4);
    P.add('metal', G.cyl(0.38, 0.38, 0.7, 16), { r: [0, 0, Math.PI / 2], c: C.dark });
    P.pair('metal', () => G.cyl(0.42, 0.42, 0.08, 16), { p: [0.36, 0, 0], r: [0, 0, Math.PI / 2], c: C.bronze });
    P.add('metal', G.taper(0.42, 0.56, L1 - 0.6, 0.36, 0.5), { p: [0, -L1 / 2, 0], c: C.steel, flat: true });
    P.add('paint', G.plate(0.62, L1 - 1.0, 0.12, 0.16), { p: [0, -L1 / 2 + 0.1, 0.3], c: C.shell });
    P.add('paint', G.box(0.7, 0.5, 0.18, 0.05), { p: [0, -0.7, 0.33], c: C.shellDk });
    P.pair('metal', () => G.box(0.06, L1 - 1.2, 0.08, 0.02), { p: [0.3, -L1 / 2, 0.2], c: C.bronze });
    P.add('dark', G.hose([[0.18, -0.3, -0.25], [0.26, -L1 * 0.5, -0.34], [0.16, -L1 + 0.4, -0.25]], 0.06, 10), { c: C.black });
    P.add('metal', G.cyl(0.32, 0.32, 0.62, 14), { p: [0, -L1, 0], r: [0, 0, Math.PI / 2], c: C.dark });
    P.pair('metal', () => G.bolts(0.24, 8, 0.03, 0.04), { p: [0.32, -L1, 0], r: [0, 0, Math.PI / 2], c: C.bare });
    P.build(th);
  }
  const sn = bone('sn' + i, th, [0, -L1, 0]);
  {
    const P = new Parts(0.4);
    // telescoping segmented strut: sleeves get thinner toward the ankle, a collar at every joint
    const q = L2 / 7.4, segs = [[0.3, 0.26, 0, 1.9 * q], [0.24, 0.2, 1.9 * q, 3.9 * q], [0.19, 0.16, 3.9 * q, 5.8 * q], [0.15, 0.13, 5.8 * q, L2 - 0.2]];
    segs.forEach(([rt, rb, y0, y1], k) => {
      P.add('metal', G.cyl(rb, rt, y1 - y0, 12), { p: [0, -(y0 + y1) / 2, 0], c: k % 2 ? C.steel : C.dark });
      P.add('metal', G.cyl(rt + 0.06, rt + 0.06, 0.16, 12), { p: [0, -y0 - 0.1, 0], c: C.bronze });
    });
    P.add('metal', G.taper(0.5, 0.36, 1.6, 0.44, 0.3), { p: [0, -1.0, 0.04], c: C.shellLt, flat: true });
    P.add('metal', G.plate(0.36, 1.0, 0.08, 0.1), { p: [0, -2.9, 0.22], c: C.shell });
    P.add('metal', G.cyl(0.035, 0.035, L2 - 2.2, 5), { p: [0.2, -L2 / 2 - 0.4, -0.08], c: C.bare });
    P.add('dark', G.hose([[-0.16, -0.4, -0.2], [-0.22, -3, -0.2], [-0.12, -L2 + 0.6, -0.12]], 0.045, 12), { c: C.black });
    P.add('metal', G.sphere(0.22, 12, 8), { p: [0, -L2, 0], c: C.dark });
    P.build(sn);
  }
  const ft = bone('ft' + i, sn, [0, -L2, 0]);
  {
    const P = new Parts(0.4);
    P.add('metal', G.cyl(0.2, 0.12, L3 - 0.3, 10), { p: [0, -(L3 - 0.3) / 2, 0], c: C.steel });
    P.add('metal', G.cyl(0.26, 0.26, 0.14, 12), { p: [0, -0.18, 0], c: C.bronze });
    // three-claw ground pad
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU;
      P.add('metal', G.taper(0.1, 0.22, 0.75, 0.12, 0.3), { p: [Math.sin(a) * 0.32, -L3 + 0.2, Math.cos(a) * 0.32], r: [Math.cos(a) * 0.9, 0, -Math.sin(a) * 0.9], c: C.dark, flat: true });
      P.add('metal', G.box(0.22, 0.12, 0.34, 0.04), { p: [Math.sin(a) * 0.6, -L3 + 0.06, Math.cos(a) * 0.6], r: [0, a, 0], c: C.steel });
    }
    P.add('metal', G.cyl(0.24, 0.3, 0.16, 12), { p: [0, -L3 + 0.08, 0], c: C.dark });
    P.build(ft);
  }
}

function buildHelio() {
  const root = new THREE.Group();
  const pod = bone('pod', root, [0, POD_Y, 0]);
  {
    const P = new Parts(0.4);
    // faceted hexagonal ceramic hull
    P.add('paint', G.lathe([[0.01, -1.55], [0.75, -1.45], [1.5, -0.98], [1.9, -0.35], [1.95, 0.05], [1.72, 0.38], [1.2, 0.52], [0.01, 0.54]], 6), { r: [0, Math.PI / 6, 0], c: C.shell, flat: true });
    P.add('metal', G.torus(1.93, 0.07, 6, 6), { p: [0, -0.15, 0], r: [Math.PI / 2, 0, Math.PI / 6], c: C.bronze });
    P.add('hazard', G.cyl(1.66, 1.4, 0.16, 6, true), { p: [0, -0.86, 0], r: [0, Math.PI / 6, 0], c: 0xffffff, uvMul: [10, 1] });
    P.add('metal', G.cyl(1.25, 1.32, 0.2, 24), { p: [0, 0.6, 0], c: C.dark });
    P.add('metal', G.bolts(1.18, 18, 0.04, 0.05), { p: [0, 0.72, 0], c: C.bare });
    // belly sensor turret
    P.add('metal', G.cyl(0.55, 0.35, 0.5, 16), { p: [0, -1.7, 0], c: C.dark });
    P.add('metal', G.sphere(0.36, 14, 10), { p: [0, -1.95, 0], c: C.black });
    // vents + armour between the leg sockets (front and the two rear flanks)
    for (const a of [0, (2 * Math.PI) / 3, -(2 * Math.PI) / 3]) {
      const s = Math.sin(a), c = Math.cos(a);
      P.add('metal', G.box(1.05, 0.48, 0.12, 0.03), { p: [s * 1.78, -0.25, c * 1.78], r: [0.25, a, 0], c: C.black });
      for (let k = 0; k < 4; k++) P.add('metal', G.box(1.0, 0.05, 0.06, 0.01), { p: [s * 1.84, -0.43 + k * 0.12, c * 1.84], r: [0.25, a, 0], c: C.bare });
      P.add('paint', G.plate(1.3, 0.5, 0.1, 0.12), { p: [s * 1.68, 0.3, c * 1.68], r: [-0.45, a, 0], c: C.shellLt });
    }
    // sensor brow on the chin (front): three red eyes
    P.add('metal', G.box(1.1, 0.34, 0.4, 0.08), { p: [0, -0.95, 1.45], r: [0.5, 0, 0], c: C.dark });
    for (const a of LEG_ANG) P.add('dark', G.hose([[Math.sin(a) * 1.0, 0.2, Math.cos(a) * 1.0], [Math.sin(a) * 1.7, -0.1, Math.cos(a) * 1.7], [Math.sin(a) * 1.4, -0.6, Math.cos(a) * 1.4]], 0.07, 8), { c: C.black });
    P.decal(5, 0.6, 0.6, { p: [1.6, -0.55, -0.93], r: [-0.55, 2 * Math.PI / 3, 0] });
    P.decal(2, 0.5, 0.5, { p: [-1.6, -0.55, -0.93], r: [-0.55, -2 * Math.PI / 3, 0] });
    for (const a of LEG_ANG) {
      const x = Math.sin(a) * HIP_R, z = Math.cos(a) * HIP_R;
      P.add('metal', G.sphere(0.42, 14, 10), { p: [x, HIP_DY, z], c: C.dark });
      P.add('metal', G.cyl(0.5, 0.56, 0.3, 16), { p: [x, HIP_DY + 0.3, z], c: C.steel });
      P.add('metal', G.bolts(0.46, 10, 0.03, 0.04), { p: [x, HIP_DY + 0.46, z], c: C.bare });
    }
    P.build(pod);
    const E = new Parts(1);
    for (const x of [-0.3, 0, 0.3]) E.add('g_red', G.cyl(x ? 0.07 : 0.1, x ? 0.07 : 0.1, 0.04, 12), { p: [x, -0.98, 1.66], r: [Math.PI / 2 + 0.5, 0, 0] });
    E.add('g_red', G.sphere(0.2, 12, 8), { p: [0, -2.05, 0.12] });
    for (const a of [0, (2 * Math.PI) / 3, -(2 * Math.PI) / 3]) E.add('g_hot', G.box(0.95, 0.4, 0.02, 0.005), { p: [Math.sin(a) * 1.76, -0.25, Math.cos(a) * 1.76], r: [0.25, a, 0] });
    E.build(pod);
  }
  bone('eye', pod, [0, -0.98, 1.7]);
  // overheating cracks (phase 2), own bone so they can be switched on
  const cp = bone('cracksP', pod);
  {
    const E = new Parts(1);
    const R = [[1.2, -0.7, 1.0, 0.7], [-1.3, -0.5, 0.9, -0.5], [0.2, -1.2, -1.2, 1.1], [-0.6, 0.1, -1.6, 0.3], [1.5, 0.0, -0.6, -0.9]];
    for (const [x, y, z, r] of R) {
      const a = Math.atan2(x, z);
      E.add('g_orange', G.box(1.0, 0.08, 0.06, 0.005), { p: [x * 1.05, y, z * 1.05], r: [0, a, r] });
      E.add('g_orange', G.box(0.4, 0.04, 0.04, 0.005), { p: [x * 1.05 + 0.2, y - 0.2, z * 1.05], r: [0, a, r + 1.1] });
    }
    E.build(cp);
  }
  for (let i = 0; i < 3; i++) buildLeg(pod, i);

  // turret yoke + head
  const yaw = bone('yaw', pod, [0, 0.62, 0]);
  {
    const P = new Parts(0.4);
    P.add('metal', G.cyl(1.15, 1.2, 0.22, 24), { p: [0, 0.1, 0], c: C.steel });
    P.add('paint', G.extrude([[-1.45, 0.2], [0.55, 0.2], [0.85, 0.55], [0.7, 1.25], [0.1, 1.75], [-0.95, 1.7], [-1.6, 1.05]], 1.9, 0.1, 2), { r: [0, -Math.PI / 2, 0], c: C.shell });
    P.add('paint', G.extrude([[-1.2, 1.55], [0.0, 1.7], [-0.15, 1.92], [-1.1, 1.9]], 1.2, 0.05), { r: [0, -Math.PI / 2, 0], c: C.shellDk });
    P.pair('paint', () => G.plate(1.6, 1.1, 0.1, 0.2), { p: [0.98, 0.95, -0.35], r: [0, Math.PI / 2, 0.08], c: C.shellLt });
    // yoke arms holding the dish axle
    P.pair('metal', () => G.box(0.32, 1.25, 0.55, 0.06), { p: [1.12, 1.15, 0.75], r: [0, 0, -0.08], c: C.steel });
    P.pair('metal', () => G.cyl(0.32, 0.32, 0.4, 16), { p: [1.14, 1.55, 0.95], r: [0, 0, Math.PI / 2], c: C.dark });
    P.pair('metal', () => G.bolts(0.24, 8, 0.03, 0.04), { p: [1.35, 1.55, 0.95], r: [0, 0, Math.PI / 2], c: C.bare });
    // radiator fins at the back
    for (let k = 0; k < 7; k++) P.add('metal', G.box(1.4, 0.06, 0.7, 0.01), { p: [0, 0.55 + k * 0.16, -1.75], c: k % 2 ? C.bare : C.steel });
    P.add('metal', G.box(1.5, 1.2, 0.12, 0.03), { p: [0, 1.03, -1.4], c: C.black });
    P.pair('metal', () => G.box(0.08, 1.25, 0.8, 0.02), { p: [0.72, 1.03, -1.75], c: C.dark });
    P.pair('dark', () => G.hose([[0.6, 1.6, -1.3], [0.9, 1.9, -0.5], [1.0, 1.7, 0.6]], 0.07, 8), { c: C.black });
    P.add('metal', G.cyl(0.025, 0.025, 1.5, 5), { p: [-0.6, 2.4, -1.1], r: [-0.15, 0, 0.1], c: C.bare });
    P.add('metal', G.cyl(0.02, 0.02, 1.0, 5), { p: [-0.42, 2.2, -1.25], r: [-0.25, 0, 0.05], c: C.bare });
    P.decal(4, 0.7, 0.7, { p: [1.04, 0.9, -0.6], r: [0, Math.PI / 2, 0] });
    P.decal(13, 0.5, 0.5, { p: [-1.04, 0.9, -0.6], r: [0, -Math.PI / 2, 0] });
    P.build(yaw);
    const E = new Parts(1);
    E.add('g_hot', G.box(1.32, 1.05, 0.02, 0.005), { p: [0, 1.03, -1.47] });
    E.add('g_red', G.cyl(0.04, 0.04, 0.04, 8), { p: [-0.6, 3.15, -1.21] });
    E.build(yaw);
  }
  const ch = bone('cracksH', yaw);
  {
    const E = new Parts(1);
    for (const [x, y, z, ry, rz] of [[0.97, 1.0, 0.1, Math.PI / 2, 0.6], [0.97, 0.7, -0.8, Math.PI / 2, -0.4], [-0.97, 1.2, -0.3, -Math.PI / 2, 0.9], [-0.97, 0.6, 0.3, -Math.PI / 2, -0.7], [0, 1.82, -0.6, 0, 0.2]]) {
      E.add('g_orange', G.box(0.95, 0.08, 0.06, 0.005), { p: [x * 1.04, y, z], r: [0, ry, rz] });
      E.add('g_orange', G.box(0.38, 0.04, 0.04, 0.005), { p: [x * 1.04, y - 0.18, z + 0.2 * Math.sign(x || 1)], r: [0, ry, rz + 1.2] });
    }
    E.build(ch);
  }
  // dish (tilts with aim pitch)
  const tilt = bone('tilt', yaw, [0, 1.55, 0.95]);
  {
    const P = new Parts(0.45);
    P.add('metal', G.cyl(0.26, 0.26, 2.2, 14), { r: [0, 0, Math.PI / 2], c: C.dark });
    P.add('metal', G.lathe([[0.55, 0], [1.4, 0.28], [2.3, 0.5], [2.3, 0.56], [0.5, 0.2]], 24), { r: [Math.PI / 2, 0, 0], c: C.steel });
    P.add('metal', G.cyl(0.6, 0.75, 0.7, 18), { p: [0, 0, 0.2], r: [Math.PI / 2, 0, 0], c: C.dark });
    P.add('metal', G.torus(2.45, 0.1, 6, 40), { p: [0, 0, 0.6], c: C.bronze });
    P.add('metal', G.torus(PET_R, 0.08, 6, 28), { p: [0, 0, 0.62], c: C.bronze });
    P.add('metal', G.torus(0.86, 0.11, 8, 28), { p: [0, 0, 0.78], c: C.dark });
    for (let k = 0; k < NPET; k++) {
      const a = (k / NPET) * TAU + Math.PI / NPET;
      P.add('metal', G.box(0.1, 1.45, 0.12, 0.02), { p: [Math.cos(a) * 1.75, Math.sin(a) * 1.75, 0.52], r: [0, 0, a - Math.PI / 2], c: C.dark });
      P.add('paint', G.box(0.55, 0.3, 0.2, 0.05), { p: [Math.cos(a) * 2.5, Math.sin(a) * 2.5, 0.6], r: [0, 0, a - Math.PI / 2], c: C.shell });
      P.add('metal', G.cyl(0.05, 0.05, 0.9, 6), { p: [Math.cos(a) * 1.5, Math.sin(a) * 1.5, 0.3], r: [Math.PI / 2 - 0.5, 0, a - Math.PI / 2], c: C.bare });
    }
    P.add('metal', G.torus(0.74, 0.06, 6, 28), { p: [0, 0, 0.84], c: C.bare });
    for (let k = 0; k < 4; k++) P.add('metal', G.box(0.04, 0.24, 0.05, 0.01), { p: [Math.cos(k * Math.PI / 2) * 0.66, Math.sin(k * Math.PI / 2) * 0.66, 0.87], r: [0, 0, k * Math.PI / 2 - Math.PI / 2], c: C.dark });
    // counterweight + axle housing behind the dish
    P.add('metal', G.box(1.0, 0.8, 0.5, 0.08), { p: [0, -0.2, -0.45], c: C.steel });
    P.build(tilt);
    const E = new Parts(1);
    E.add('g_amber', G.torus(0.93, 0.045, 6, 32), { p: [0, 0, 0.9] });
    for (let k = 0; k < NPET; k++) { const a = (k / NPET) * TAU; E.add('g_amber', G.sphere(0.07, 8, 6), { p: [Math.cos(a) * PET_R, Math.sin(a) * PET_R, 0.72] }); }
    E.build(tilt);
  }
  const lens = bone('lens', tilt, [0, 0, 0.72]);
  {
    const E = new Parts(1);
    E.add('g_white', G.sphere(0.7, 24, 12, 0, TAU, 0, Math.PI / 2), { p: [0, 0, 0], r: [Math.PI / 2, 0, 0], s: [1, 0.42, 1] });
    E.build(lens);
  }
  bone('mz', lens, [0, 0, 0.4]);
  // mirror petals
  for (let k = 0; k < NPET; k++) {
    const a = (k / NPET) * TAU;
    const pb = bone('pet' + k, tilt, [Math.cos(a) * PET_R, Math.sin(a) * PET_R, 0.62]);
    pb.rotation.order = 'ZYX'; pb.rotation.z = a - Math.PI / 2;
    const P = new Parts(0.5);
    const out = [[-0.34, 0.05], [0.34, 0.05], [0.74, 1.4], [0.6, 1.5], [-0.6, 1.5], [-0.74, 1.4]];
    P.add('metal', G.extrude(out, 0.08, 0.02), { c: C.dark });
    P.add('metal', G.extrude(out.map(([x, y]) => [x * 0.86, 0.12 + (y - 0.05) * 0.9]), 0.03, 0.01), { p: [0, 0, 0.05], c: k % 2 ? C.mirror : C.mirrorDk });
    P.add('metal', G.box(0.1, 1.35, 0.1, 0.02), { p: [0, 0.75, -0.07], c: C.steel });
    P.add('metal', G.box(1.1, 0.08, 0.08, 0.02), { p: [0, 1.0, -0.07], c: C.steel });
    P.add('metal', G.cyl(0.08, 0.08, 0.5, 10), { r: [0, 0, Math.PI / 2], c: C.bronze });
    P.add('metal', G.box(1.2, 0.12, 0.1, 0.03), { p: [0, 1.5, 0], c: C.shell });
    P.build(pb);
  }
  // iris shroud (phase 0)
  for (let k = 0; k < NIRIS; k++) {
    const a = (k / NIRIS) * TAU + 0.2;
    const ib = bone('iris' + k, tilt, [Math.cos(a) * 0.98, Math.sin(a) * 0.98, 0.95]);
    ib.rotation.order = 'ZYX'; ib.rotation.z = a + Math.PI / 2;
    const P = new Parts(0.5);
    P.add('paint', G.extrude([[-0.56, 0], [0.56, 0], [0.42, 0.55], [0.12, 0.95], [-0.2, 0.92], [-0.5, 0.45]], 0.08, 0.025), { c: C.shellLt });
    P.add('paint', G.box(0.08, 0.8, 0.06, 0.02), { p: [0.05, 0.45, 0.06], r: [0, 0, -0.18], c: C.shellDk });
    P.add('paint', G.cyl(0.07, 0.07, 0.9, 8), { p: [0, 0.02, 0], r: [0, 0, Math.PI / 2], c: C.bronze });
    P.build(ib);
  }
  return root;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _f = new THREE.Vector3();
const REST = LEG_ANG.map((a) => new THREE.Vector3(Math.sin(a) * FOOT_R, 0, Math.cos(a) * FOOT_R));

export class HeliostatRig extends HeavyRig {
  constructor() {
    super('heliostat', buildHelio);
    const B = this.B;
    this.pets = []; this.iris = [];
    for (let k = 0; k < NPET; k++) this.pets.push(B['pet' + k]);
    for (let k = 0; k < NIRIS; k++) this.iris.push(B['iris' + k]);
    this.gait = new Gait({ stride: 4.2, strideK: 0.4, maxStride: 5.2, duty: 0.76, lift: 1.2, offsets: [0, 1 / 3, 2 / 3] });
    this.hitboxes = [
      hb(B.lens, 0, 0, 0.05, 0.8, 'core'),
      hb(B.pod, 0, -0.95, 1.4, 0.45, 'head'),
      hb(B.yaw, 0, 1.0, -0.5, 1.25, 'body'),
      hb(B.pod, 0, -0.3, 0, 1.75, 'body'),
      hb(B.pod, 0, -1.4, 0, 0.9, 'body'),
    ];
    for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + Math.PI / 4; this.hitboxes.push(hb(B.tilt, Math.cos(a) * 1.75, Math.sin(a) * 1.75, 0.55, 0.95, 'body')); }
    for (let i = 0; i < 3; i++) {
      for (const y of [-0.6, -2.0, -3.4]) this.hitboxes.push(hb(B['th' + i], 0, y, 0.1, 0.82, 'limb'));
      for (let k = 0; k < 5; k++) this.hitboxes.push(hb(B['sn' + i], 0, -0.9 - k * (L2 - 1.4) / 4, 0, 0.98, 'limb'));
      this.hitboxes.push(hb(B['ft' + i], 0, -0.7, 0, 0.5, 'limb'));
    }
    this.muzzles = [B.mz];
    this.eyes = B.eye;
    this.flare = makeFlash(0xfff0c0, 0.9, 3); B.lens.add(this.flare); this.flare.position.set(0, 0, 0.35);
    this.pflash = makeFlash(0xfff4c0, 0.4, 4); B.pet0.add(this.pflash);
    B.cracksP.visible = false; B.cracksH.visible = false;
    this.debris = new Debris(this);
    this.smoke = this.fx('smoke', 60);
    this.sparks = this.fx('spark', 90);
    this.phase = 0; this.shattered = false;
    this.yaw = 0; this.pitch = 0; this.low = 0; this.open = 0; this.irisO = 0; this.charge = 0; this.pitchOff = 0; this.flareK = 0;
    this.kick = { x: 0, v: 0 }; this.sway = new THREE.Vector3(); this.lastWind = -10; this.shotT = -1; this.spinning = 0;
    this.deathDuration = 6.2;
  }

  setPhase(i) {
    i = Math.max(this.phase, i | 0);
    if (i >= 1 && !this.shattered) {
      this.shattered = true;
      const B = this.B;
      this.root.updateMatrixWorld(true);
      for (let k = 0; k < NIRIS; k++) {
        const ib = this.iris[k];
        const a = (k / NIRIS) * TAU + 0.2;
        // outward in the dish plane + forward, converted to root axes through the dish orientation
        _v.set(Math.cos(a) * 3.5, Math.sin(a) * 3.5 + 1.5, 4 + Math.random() * 2);
        _w.copy(_v).applyQuaternion(B.tilt.getWorldQuaternion(new THREE.Quaternion())).applyQuaternion(this.root.getWorldQuaternion(new THREE.Quaternion()).invert());
        this.debris.add(ib, _w, _f.set((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8), 0.35);
      }
      emitAt(this, this.sparks, B.lens, 60, { spread: 6, up: 5, life: 1.0, color: [1, 0.85, 0.5] }, 0, 0, 0.4);
      emitAt(this, this.smoke, B.lens, 10, { spread: 2, up: 1.5, life: 2.5, color: [0.5, 0.46, 0.4], jitter: 1 }, 0, 0, 0.4);
      this.kick.v -= 4;
    }
    if (i >= 2) { this.B.cracksP.visible = true; this.B.cracksH.visible = true; }
    this.phase = i;
  }

  onAttack() { this.shotT = 0; this.kick.v -= 2.5; }

  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    const move = a.move || '', st = a.moveStage || '', mt = clamp(a.moveT ?? 0, 0, 1);
    const tele = st === 'tele', act = st === 'act';
    if (a.state === 'windup') this.lastWind = t;
    // ---- pose targets per move
    let low = 0, open = 0, iris = 0, charge = 0, pitchOff = 0, spin = 0, flare = 0, petFlash = 0;
    const wind = a.state === 'windup' ? smooth(this.windP) : 0;
    charge = wind * 0.9; iris = wind * 0.6; open = wind * 0.4;
    if (move === 'beam') {
      if (tele) { open = smooth(mt); iris = smooth(mt); charge = 0.3 + mt * 1.2; }
      else if (act) { open = 1; iris = 1; charge = 1.8; flare = 1; }
    } else if (move === 'siege') {
      if (tele) { low = smooth(mt) * 2.4; pitchOff = 0.3 * smooth(mt); open = 0.6 + mt * 0.6; iris = 1; charge = 0.4 + mt * 2.2; }
      else if (act) { low = 2.4 * (1 - smooth((mt - 0.6) / 0.4)); pitchOff = 0.3; open = 1.2; iris = 1; charge = 3; flare = 1.6; }
    } else if (move === 'spin') {
      if (tele) { low = smooth(mt) * 1.4; open = 1.4 * smooth(mt); iris = 1; charge = 0.5 + mt; pitchOff = 0.35 * smooth(mt); }
      else if (act) { low = 1.4; open = 1.45; iris = 1; charge = 1.6; spin = 1; flare = 0.6; pitchOff = 0.35; }
    } else if (move === 'barrage') {
      if (tele) { pitchOff = -0.75 * smooth(mt); open = 0.9 * smooth(mt); charge = 0.4 + mt * 0.6; }
      else if (act) { pitchOff = -0.75; open = 0.9; charge = 1; petFlash = 1; }
    } else if (move === 'intro') {
      const k = a.moveT != null ? mt : 1;
      low = (1 - smooth(k / 0.6)) * 2.6; open = -1.1 * (1 - smooth((k - 0.3) / 0.5)); iris = 0;
      charge = smooth((k - 0.6) / 0.35) * 1.6 - 1 * (1 - smooth((k - 0.55) / 0.2)); pitchOff = (1 - smooth(k / 0.7)) * 0.7;
    } else if (move === 'stagger') {
      if (mt < 0.08 && !this.stagDone) { this.stagDone = true; this.kick.v -= 6; emitAt(this, this.sparks, B.yaw, 30, { spread: 5, up: 4, life: 0.8, color: [1, 0.8, 0.4] }, 0, 1.2, 0); }
      low = 0.6 * Math.sin(mt * Math.PI); pitchOff = 0.35 * Math.sin(mt * Math.PI);
    }
    if (move !== 'stagger') this.stagDone = false;
    const fl = this.flinchAmt(), stun = a.stunned ? 1 : 0;
    this.low = damp(this.low, low, move === 'intro' ? 6 : 2.2, dt);
    this.open = damp(this.open, open, 3, dt);
    this.irisO = damp(this.irisO, iris, 3, dt);
    this.charge = damp(this.charge, Math.max(0, charge), act ? 8 : 3, dt);
    this.pitchOff = damp(this.pitchOff, pitchOff, 2.5, dt);
    this.flareK = damp(this.flareK, flare, flare ? 10 : 4, dt);
    spring(this.kick, 0, 30, 6, dt);
    // ---- gait (one leg at a time)
    const locked = move === 'siege' || move === 'spin' || move === 'intro' || (move === 'beam' && st);
    g.update(dt, locked ? 0 : a.speed || 0);
    for (let i = 0; i < 3; i++) if (g.feet[i].landed) { this.onStep?.(i & 1, true); this.kick.v -= 0.8 * g.w; emitAt(this, this.smoke, B['ft' + i], 3, { spread: 1.2, up: 0.4, life: 1.6, color: [0.45, 0.42, 0.37], jitter: 0.5 }, 0, -L3, 0); }
    const w = g.w;
    // body shifts away from the swinging leg (over the planted pair), dips slightly while a leg is in the air
    _v.set(0, 0, 0); let air = 0;
    for (let i = 0; i < 3; i++) { const f = g.feet[i]; const s = f.planted ? 0 : Math.sin(f.swing * Math.PI); air += s; _v.addScaledVector(REST[i], -s * 0.13); }
    this.sway.x = damp(this.sway.x, _v.x * w, 4, dt); this.sway.z = damp(this.sway.z, _v.z * w, 4, dt);
    const breathe = Math.sin(t * 0.8) * 0.06;
    B.pod.position.set(this.sway.x, POD_Y - this.low - air * 0.15 * w + breathe + this.kick.x * 0.1 + (stun ? noise1(t * 7) * 0.08 : 0), this.sway.z);
    B.pod.rotation.set(this.sway.z * 0.05 + 0.03 * w + this.kick.x * 0.02 + fl * 0.05 * this.flinchDir.z, 0, -this.sway.x * 0.05 + fl * 0.05 * this.flinchDir.x + (stun ? noise1(t * 9) * 0.03 : 0));
    // ---- head: slow heavy yaw toward the aim, idles with a scan; spins during the spin move
    const aimY = clamp(a.aimYaw || 0, -2.6, 2.6) + Math.sin(t * 0.31) * 0.3 * (1 - clamp(this.charge, 0, 1));
    if (spin) { this.spinning = 1; this.yaw += dt * 2.2; }
    else {
      if (this.spinning) { this.spinning = 0; this.yaw = aimY + wrapAngle(this.yaw - aimY); }
      this.yaw = damp(this.yaw, aimY, (move === 'beam' && act) ? 5 : 1.6, dt);
    }
    B.yaw.rotation.y = this.yaw + (stun ? noise1(t * 13) * 0.06 : 0);
    this.pitch = damp(this.pitch, clamp(-(a.aimPitch || 0), -0.5, 0.45), 3, dt);
    B.tilt.rotation.x = this.pitch + this.pitchOff - this.kick.x * 0.05 + Math.sin(t * 0.6) * 0.02 + (this.flareK > 0.5 ? noise1(t * 40) * 0.006 : 0);
    // ---- petals: concave at rest, splay open for beams, closed tight during the intro
    for (let k = 0; k < NPET; k++) {
      const ripple = Math.sin(t * 1.3 + k * 0.8) * 0.03 + (this.flareK > 0.3 ? noise1(t * 25 + k) * 0.03 : 0);
      this.pets[k].rotation.x = 0.32 - this.open * 0.42 + ripple + (spin ? Math.sin(t * 6 + k) * 0.06 : 0);
    }
    if (!this.shattered) for (let k = 0; k < NIRIS; k++) this.iris[k].rotation.x = 0.85 + this.irisO * 0.65 + Math.sin(t * 0.9 + k) * 0.02;
    // ---- regular-attack shot flash
    let shot = 0;
    if (this.shotT >= 0) { this.shotT += dt; shot = Math.max(0, 1 - this.shotT / 0.5); if (this.shotT > 0.5) this.shotT = -1; }
    // ---- lens + glows
    const base = [1.0, 1.7, 2.1][Math.min(2, this.phase)];
    const over = this.phase >= 2 ? (Math.random() < 0.06 ? 0.6 : 0) : 0;
    this.inst.setGlow(base * (0.88 + 0.12 * Math.sin(t * 2.1)) + this.charge * 2.2 + shot * 2 + this.flareK * 1.5 + over + fl * 0.8, 'g_white');
    this.inst.setGlow(0.7 + this.charge * 1.4 + this.flareK, 'g_amber');
    this.inst.setGlow(stun ? Math.random() * 1.4 : 1, 'g_red');
    this.inst.setGlow(0.8 + 0.25 * Math.sin(t * 2.6) + this.charge * 0.6 + (this.phase >= 2 ? 0.9 : 0), 'g_hot');
    if (this.phase >= 2) this.inst.setGlow(1.1 + 0.6 * Math.max(0, noise1(t * 3)) + this.charge * 0.5, 'g_orange');
    const fk = clamp(Math.max(this.charge - 0.4, 0) * 0.5 + this.flareK + shot, 0, 3);
    this.flare.visible = fk > 0.05;
    if (this.flare.visible) { this.flare.scale.setScalar(0.45 + fk * 0.42 + Math.random() * 0.06 * fk); this.flare.material.opacity = clamp(fk, 0, 1) * 0.6; }
    // ---- barrage: petals flash one after another
    if (petFlash) {
      const k = Math.floor(mt * 14) % NPET;
      if (this.pflash.parent !== this.pets[k]) { this.pets[k].add(this.pflash); this.pflash.position.set(0, 1.0, 0.25); }
      const ph = (mt * 14) % 1;
      this.pflash.visible = ph < 0.5; this.pflash.scale.setScalar(1 + (0.5 - ph) * 2);
      this.pets[k].rotation.x -= 0.12 * (1 - ph);
    } else this.pflash.visible = false;
    // ---- damage fx
    if (this.phase >= 2) {
      if (Math.random() < dt * 9) emitAt(this, this.smoke, B.yaw, 1, { spread: 0.4, up: 2.2, life: 3, color: [0.22, 0.2, 0.19], jitter: 0.6 }, (Math.random() - 0.5) * 1.2, 1.4, -1.8);
      if (Math.random() < dt * 4) emitAt(this, this.smoke, B.pod, 1, { spread: 0.4, up: 1.8, life: 2.5, color: [0.25, 0.23, 0.21], jitter: 0.6 }, (Math.random() - 0.5) * 2, -0.2, -1.4);
      if (Math.random() < dt * 5) emitAt(this, this.sparks, B.pod, 5, { spread: 2, up: 2, life: 0.7, color: [1, 0.55, 0.2] }, 1.4 * (Math.random() < 0.5 ? 1 : -1), -0.5, 0.9);
    } else if (this.phase >= 1 && Math.random() < dt * 2) emitAt(this, this.sparks, B.lens, 4, { spread: 1.5, up: 1.5, life: 0.6, color: [1, 0.8, 0.4] }, (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 1.6, 0.3);
    if (this.flareK > 0.5 && Math.random() < dt * 20) emitAt(this, this.sparks, B.lens, 2, { spread: 2.5, up: 1, life: 0.5, color: [1, 0.95, 0.7] }, 0, 0, 0.5);
    this.debris.update(dt);
    // ---- legs: IK each ankle to the planted / swinging foot target
    this.root.updateMatrixWorld(true);
    for (let i = 0; i < 3; i++) {
      const f = g.feet[i];
      _f.set(REST[i].x, f.y + L3, REST[i].z + f.z);
      splayLeg(this.root, B['hip' + i], B['th' + i], B['sn' + i], B['ft' + i], L1, L2, _f, true);
      if (!f.planted) B['ft' + i].rotation.x += Math.sin(f.swing * Math.PI) * 0.35;
    }
  }

  onDie() {
    this.fire = this.fx('firebig', 50);
    this.smokeB = this.fx('smokebig', 40);
    this.embers = this.fx('ember', 120);
    this.stage = 0;
    this.y0 = this.B.pod.position.y;
    let best = 0, bd = -2;
    for (let i = 0; i < 3; i++) { const d = REST[i].x * this._impulse.x + REST[i].z * this._impulse.z; if (d > bd) { bd = d; best = i; } }
    this.snap = best;
    this.fallDir = new THREE.Vector3(REST[best].x, 0, REST[best].z).normalize();
    this.feet0 = this.gait.feet.map((f, i) => new THREE.Vector3(REST[i].x, 0, REST[i].z + f.z));
    this.pflash.visible = false;
  }

  deathUpdate(dt, t) {
    const B = this.B, fd = this.fallDir;
    this.debris.update(dt);
    // 0-1.2: lens overload, shudder
    if (t < 1.2) {
      this.inst.setGlow(2 + Math.random() * 3.5, 'g_white');
      this.flare.visible = Math.random() < 0.7; this.flare.scale.setScalar(1 + Math.random() * 2); this.flare.material.opacity = 0.8;
      B.pod.rotation.z = damp(B.pod.rotation.z, noise1(t * 25) * 0.05, 15, dt);
      for (const p of this.pets) p.rotation.x = damp(p.rotation.x, 0.3 + noise1(t * 20 + p.id) * 0.3, 10, dt);
      if (Math.random() < dt * 25) emitAt(this, this.embers, B.lens, 3, { spread: 3, up: 3, life: 0.8, color: [1, 0.85, 0.5] }, 0, 0, 0.4);
    }
    if (this.stage === 0 && t >= 1.2) {
      this.stage = 1; this.onStep?.(3, true);
      emitAt(this, this.embers, B['th' + this.snap], 50, { spread: 4, up: 4, life: 1 }, 0, -L1, 0);
      emitAt(this, this.smokeB, B['th' + this.snap], 4, { spread: 1, up: 1, life: 2, color: [0.3, 0.28, 0.26], jitter: 0.5 }, 0, -L1, 0);
    }
    // 1.2-2.5: the pod drops toward the broken leg while the other two splay out
    const k = easeIn(clamp((t - 1.2) / 1.3, 0, 1));
    B.pod.position.set(this.sway.x + fd.x * 2.6 * k, lerp(this.y0, 1.9, k), this.sway.z + fd.z * 2.6 * k);
    B.pod.rotation.x = damp(B.pod.rotation.x, fd.z * 0.45 * k, 6, dt);
    B.pod.rotation.z = damp(B.pod.rotation.z, -fd.x * 0.45 * k, 6, dt);
    B.tilt.rotation.x = damp(B.tilt.rotation.x, t > 1.2 ? 0.75 : 0, 2, dt);
    B.yaw.rotation.y = damp(B.yaw.rotation.y, this.yaw + 0.4, 1, dt);
    this.root.updateMatrixWorld(true);
    for (let i = 0; i < 3; i++) {
      // the failing leg skids out much further than the other two
      const f0 = this.feet0[i], ks = i === this.snap ? easeOut(clamp((t - 1.2) / 0.7, 0, 1)) * 2.2 : k * 0.9;
      _f.copy(f0).multiplyScalar(1 + ks); _f.y = L3;
      splayLeg(this.root, B['hip' + i], B['th' + i], B['sn' + i], B['ft' + i], L1, L2, _f, true);
    }
    if (this.stage === 1 && t >= 2.5) {
      this.stage = 2; this.onStep?.(4, true);
      emitAt(this, this.smokeB, B.pod, 16, { spread: 4, up: 1, life: 3, color: [0.5, 0.46, 0.4], jitter: 3 }, 0, -1.5, 0);
      emitAt(this, this.embers, B.lens, 90, { spread: 8, up: 7, life: 1.4, color: [1, 0.85, 0.5] }, 0, 0, 0.3);
      emitAt(this, this.fire, B.lens, 6, { spread: 1.5, up: 2, life: 1, color: [1, 0.6, 0.2], jitter: 1 }, 0, 0, 0.3);
      for (let q = 0; q < NPET; q++) {
        const a = (q / NPET) * TAU;
        this.wreck.add(this.pets[q], _v.set(Math.cos(a) * 4 + fd.x * 2, 4 + Math.random() * 3, Math.sin(a) * 2 + fd.z * 2), _w.set(Math.random() * 6 - 3, Math.random() * 6 - 3, Math.random() * 6 - 3), 0.3, { bounce: 0.35 });
      }
      this.flare.visible = true; this.flareBoom = 0;
    }
    if (this.flareBoom != null) {
      this.flareBoom += dt; const f = Math.max(0, 1 - this.flareBoom / 0.5);
      this.flare.visible = f > 0; this.flare.scale.setScalar(2 + (1 - f) * 6); this.flare.material.opacity = f;
    } else if (t >= 1.2) this.flare.visible = Math.random() < 0.3;
    if (t > 2.3 && t < 5.6) {
      if (Math.random() < dt * 18) emitAt(this, this.fire, B.pod, 1, { spread: 0.6, up: 1.6, life: 0.9, color: [1, 0.45, 0.12], jitter: 1.4 }, 0, 0.2, 0);
      if (Math.random() < dt * 10) emitAt(this, this.fire, B.yaw, 1, { spread: 0.5, up: 1.4, life: 0.8, color: [1, 0.5, 0.15], jitter: 1 }, 0, 1, -1.2);
      if (Math.random() < dt * 9) emitAt(this, this.smokeB, B.pod, 1, { spread: 0.6, up: 2.4, life: 3.2, color: [0.17, 0.16, 0.15], jitter: 1.5 }, 0, 0.5, 0);
      if (Math.random() < dt * 10) emitAt(this, this.embers, B.pod, 3, { spread: 2, up: 4, life: 1 }, 0, 0, 0);
    }
    if (t >= 1.2) this.inst.setGlow(Math.max(0.1, 3 - (t - 1.2) * 0.9), 'g_white');
    this.inst.setGlow(Math.max(0, 1.5 - t * 0.4), 'g_amber');
    this.inst.setGlow(t < 1.5 ? (Math.random() < 0.5 ? 0.1 : 1.6) : Math.max(0, 1 - (t - 1.5)), 'g_red');
    this.inst.setGlow(Math.max(0, 1.5 - t * 0.3), 'g_hot');
    this.inst.setGlow(Math.max(0, 2 - t * 0.35), 'g_orange');
    this.inst.setScorch(clamp((t - 1.5) * 0.25, 0, 0.65));
    if (t > 5.4) { B.pod.position.y -= (t - 5.4) * 1.5 * dt * 4; for (const it of this.wreck.items) it.obj.position.y -= dt * 1.2; }
    if (t > this.deathDuration) this.deathDone = true;
  }

  dispose() { this.debris.dispose(); super.dispose(); }
}
