// "Voltarch" boss: 11 m Tesla colossus. Broad gunmetal/verdigris steel shell on a heavy biped stance, a crown of
// stacked insulator discs + copper windings rising behind the head to a polished top-load torus, two lightning-rod
// forearms ending in coil fists (muzzles[0] = right fist tip, [1] = left fist tip), a small helmet with a red visor
// slit and a blue-white chest capacitor (weak spot 'core') behind a grille.
// setPhase(1): grille + both pauldrons blown off (world debris), shoulder coils exposed and crackling;
// setPhase(2): overload — every coil white-hot, glowing seams across the shell, constant sparks.
// Live arcs are one LineSegments mesh rebuilt each frame (fixed buffers, no allocation).
import * as THREE from 'three';
import { G, Parts, bone, hb, Gait, ik2, clamp, lerp, smooth, damp, spring, easeIn, bump, noise1, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { makeFlash, makeRing, tickRing, emitAt } from '../expansion/bosses_common.js';
import { Debris, recolorGlow } from './colossi_common.js';

const C = {
  shell: 0x55606a, shellLt: 0x7a868f, verd: 0x3f7a6c, verdDk: 0x2c564d, steel: 0x3a3f45, dark: 0x202327,
  bare: 0xa2a8ae, black: 0x131416, copper: 0xc07440, ceramic: 0xdcdcd2, ceramicDk: 0x8c7a66,
};
const HIP_Y = 5.0, L1 = 2.4, L2 = 2.4, ANK = 0.7, UA = 2.2;
const SPINE = { x: 0, y: 2.85, z: -1.05 };

/** Insulator bell (lathe) of radius r. */
const insulator = (r) => G.lathe([[0.12, -0.08], [r, -0.05], [r * 1.02, 0], [r * 0.82, 0.05], [r * 0.55, 0.06], [0.14, 0.1]], 18);

function buildVolt() {
  const root = new THREE.Group();
  const pelvis = bone('pelvis', root, [0, HIP_Y, 0]);
  {
    const P = new Parts(0.35);
    P.add('metal', G.box(2.3, 1.0, 1.6, 0.16), { c: C.steel });
    P.add('paint', G.plate(2.6, 0.8, 0.22, 0.25), { p: [0, -0.05, 0.82], c: C.shell });
    P.add('paint', G.plate(2.3, 0.8, 0.22, 0.22), { p: [0, -0.05, -0.82], c: C.shell });
    P.add('paint', G.taper(1.0, 0.55, 0.9, 0.3, 0.25), { p: [0, -0.75, 0.78], r: [0.2, 0, 0], c: C.verd, flat: true });
    P.add('hazard', G.box(1.0, 0.13, 0.1, 0.02), { p: [0, -0.42, 1.0], r: [0.2, 0, 0], c: 0xffffff, uvMul: [4, 1] });
    P.pair('metal', () => G.cyl(0.62, 0.62, 0.45, 20), { p: [1.2, -0.1, 0], r: [0, 0, Math.PI / 2], c: C.dark });
    P.pair('metal', () => G.bolts(0.48, 10, 0.05, 0.06), { p: [1.44, -0.1, 0], r: [0, 0, Math.PI / 2], c: C.bare });
    P.add('dark', G.cyl(0.9, 1.0, 0.5, 20), { p: [0, 0.65, 0], c: C.black });
    P.add('metal', G.torus(0.95, 0.07, 6, 28), { p: [0, 0.45, 0], r: [Math.PI / 2, 0, 0], c: C.copper });
    // ground strap chains hanging from the belt
    P.pair('metal', () => G.cyl(0.04, 0.04, 1.2, 5), { p: [0.9, -0.9, -0.7], r: [0.1, 0, 0.05], c: C.copper });
    P.build(pelvis);
  }
  const torso = bone('torso', pelvis, [0, 0.55, 0]);
  {
    const P = new Parts(0.35);
    // abdomen: stacked rings
    for (let i = 0; i < 4; i++) P.add('metal', G.cyl(1.05 + i * 0.08, 1.1 + i * 0.08, 0.22, 20), { p: [0, 0.12 + i * 0.24, 0], c: i % 2 ? C.steel : C.dark });
    // barrel chest shell
    P.add('paint', G.sphere(1, 28, 18), { p: [0, 2.15, -0.05], s: [2.15, 1.55, 1.42], c: C.shell });
    P.pair('paint', () => G.plate(1.25, 1.15, 0.2, 0.25), { p: [1.05, 2.5, 1.12], r: [-0.12, 0.42, 0.06], c: C.verd });
    P.pair('paint', () => G.plate(1.0, 0.5, 0.2, 0.18), { p: [0.75, 3.0, 0.95], r: [-0.8, 0.25, 0], c: C.verdDk });
    P.add('paint', G.plate(1.5, 0.6, 0.2, 0.2), { p: [0, 1.05, 1.1], r: [0.4, 0, 0], c: C.shellLt });
    P.add('hazard', G.box(1.35, 0.12, 0.08, 0.02), { p: [0, 1.3, 1.23], r: [0.4, 0, 0], c: 0xffffff, uvMul: [6, 1] });
    // capacitor bay: housing, cells either side of the core
    P.add('metal', G.cyl(0.78, 0.86, 0.5, 24), { p: [0, 2.05, 1.25], r: [Math.PI / 2, 0, 0], c: C.dark });
    P.add('metal', G.torus(0.74, 0.07, 8, 28), { p: [0, 2.05, 1.5], c: C.copper });
    for (const x of [-0.98, 0.98]) for (const y of [1.75, 2.35]) {
      P.add('metal', G.cyl(0.16, 0.16, 0.5, 12), { p: [x, y, 1.35], r: [Math.PI / 2, 0, 0], c: C.ceramicDk });
      P.add('metal', G.cyl(0.18, 0.18, 0.06, 12), { p: [x, y, 1.6], r: [Math.PI / 2, 0, 0], c: C.copper });
    }
    // shoulder yoke + neck collar
    P.add('paint', G.box(4.2, 0.55, 1.4, 0.18), { p: [0, 3.0, -0.15], c: C.shellLt });
    P.add('metal', G.cyl(0.5, 0.66, 0.4, 18), { p: [0, 3.3, 0.55], c: C.dark });
    // exposed shoulder coils (hidden by the pauldrons until phase 1)
    for (const s of [1, -1]) {
      P.add('metal', G.cyl(0.36, 0.36, 0.9, 16), { p: [s * 1.9, 3.6, -0.15], c: C.copper });
      for (let k = 0; k < 4; k++) P.add('metal', G.torus(0.38, 0.04, 6, 18), { p: [s * 1.9, 3.25 + k * 0.22, -0.15], r: [Math.PI / 2, 0, 0], c: C.copper });
      P.add('metal', insulator(0.42), { p: [s * 1.9, 4.1, -0.15], c: C.ceramic });
      P.add('metal', G.cone(0.08, 0.5, 8), { p: [s * 1.9, 4.4, -0.15], c: C.bare });
    }
    // back: spine housing, vents, hoses
    P.add('metal', G.box(2.0, 1.7, 0.7, 0.12), { p: [0, 2.2, -1.35], c: C.steel });
    for (let i = 0; i < 6; i++) P.add('metal', G.box(1.7, 0.06, 0.2, 0.01), { p: [0, 1.65 + i * 0.2, -1.72], c: C.bare });
    P.pair('metal', () => G.box(0.12, 0.6, 1.0, 0.03), { p: [2.05, 1.9, -0.1], c: C.black });
    for (let i = 0; i < 4; i++) P.pair('metal', () => G.box(0.06, 0.05, 0.95, 0.01), { p: [2.1, 1.68 + i * 0.14, -0.1], c: C.bare });
    P.pair('dark', () => G.hose([[0.7, 3.0, -1.4], [1.4, 3.3, -0.9], [1.9, 3.15, -0.3]], 0.1, 10), { c: C.black });
    P.pair('dark', () => G.hose([[0.85, 1.5, -1.5], [1.6, 1.4, -0.9], [1.95, 1.8, -0.4]], 0.08, 8), { c: C.black });
    P.decal(6, 0.7, 0.7, { p: [2.13, 2.4, 0.5], r: [0, Math.PI / 2, 0] });
    P.decal(3, 0.6, 0.6, { p: [-2.13, 2.4, 0.5], r: [0, -Math.PI / 2, 0] });
    P.decal(4, 0.8, 0.8, { p: [0, 2.6, -1.71], r: [0, Math.PI, 0] });
    P.build(torso);
    const E = new Parts(1);
    E.add('g_white', G.sphere(0.52, 22, 14), { p: [0, 2.05, 1.28], s: [1, 1, 0.75] });
    E.add('g_white', G.cyl(0.14, 0.14, 1.3, 10), { p: [0, 2.05, 1.32] });
    E.build(torso);
    const R = new Parts(1);
    R.add('g_blue', G.torus(0.62, 0.05, 6, 28), { p: [0, 2.05, 1.52] });
    for (const x of [-0.98, 0.98]) for (const y of [1.75, 2.35]) R.add('g_blue', G.cyl(0.1, 0.1, 0.02, 10), { p: [x, y, 1.64], r: [Math.PI / 2, 0, 0] });
    R.pair('g_blue', () => G.box(0.04, 0.5, 0.9, 0.005), { p: [2.08, 1.9, -0.1] });
    R.build(torso);
    const D = new Parts(1);
    for (const s of [1, -1]) for (let k = 0; k < 3; k++) D.add('g_dim', G.torus(0.37, 0.03, 6, 18), { p: [s * 1.9, 3.36 + k * 0.22, -0.15], r: [Math.PI / 2, 0, 0] });
    D.build(torso);
  }
  // glowing seams (phase 2)
  const seams = bone('seams', torso);
  {
    const E = new Parts(1);
    const ell = (g) => { g.translate(0, 0, 0); g.scale(2.17, 1.57, 1.44); g.translate(0, 2.15, -0.05); return g; };
    for (const phi of [0.62, -0.62, 1.25, -1.25]) E.add('g_hot', ell(G.torus(1, 0.014, 4, 40, Math.PI * 0.9).rotateZ(-Math.PI * 0.45).rotateY(Math.PI / 2 + phi)));
    for (const lat of [-0.38, 0.32]) { const g = G.torus(Math.cos(lat), 0.012, 4, 48).rotateX(Math.PI / 2); g.translate(0, Math.sin(lat), 0); E.add('g_hot', ell(g)); }
    E.add('g_hot', G.box(2.5, 0.03, 0.03, 0.005), { p: [0, -0.05, 0.92], c: 0xffffff });
    E.build(seams);
  }
  // chest grille (blown off in phase 1)
  const grille = bone('grille', torso, [0, 2.05, 1.56]);
  {
    const P = new Parts(0.5);
    P.add('metal', G.torus(0.7, 0.08, 6, 24), { c: C.steel });
    for (const x of [-0.42, -0.21, 0, 0.21, 0.42]) P.add('metal', G.box(0.07, 1.35 - Math.abs(x) * 1.2, 0.08, 0.02), { p: [x, 0, 0.06], c: C.dark });
    for (const y of [-0.25, 0.25]) P.add('metal', G.box(1.3, 0.06, 0.06, 0.02), { p: [0, y, 0.04], c: C.steel });
    P.add('metal', G.cyl(0.16, 0.18, 0.1, 14), { p: [0, 0, 0.1], r: [Math.PI / 2, 0, 0], c: C.verdDk });
    P.build(grille);
  }
  // pauldrons (blown off in phase 1)
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const pad = bone('pad' + n, torso, [s * 2.15, 3.35, -0.1]);
    const P = new Parts(0.4);
    P.add('paint', G.sphere(1.0, 22, 10, 0, TAU, 0, Math.PI / 2.1), { p: [s * 0.2, -0.15, 0], s: [1.05, 0.85, 1.15], c: C.verd });
    P.add('paint', G.plate(1.5, 0.75, 0.14, 0.2), { p: [s * 1.02, -0.45, 0], r: [0, Math.PI / 2, s * 0.25], c: C.shell });
    P.add('metal', G.box(1.4, 0.14, 0.3, 0.04), { p: [s * 0.2, 0.0, 1.05], r: [0, 0, s * 0.1], c: C.steel });
    P.add('metal', G.bolts(0.75, 10, 0.05, 0.06), { p: [s * 0.2, -0.12, 0], c: C.bare });
    P.build(pad);
  }
  // head
  const head = bone('head', torso, [0, 3.5, 0.72]);
  {
    const P = new Parts(0.5);
    P.add('paint', G.box(0.85, 0.75, 0.9, 0.18), { p: [0, 0.3, 0], c: C.shellLt });
    P.add('paint', G.extrude([[-0.45, 0.55], [0.2, 0.7], [0.35, 0.95], [-0.2, 0.9], [-0.5, 0.75]], 0.18, 0.04), { r: [0, -Math.PI / 2, 0], c: C.verd });
    P.add('metal', G.box(0.8, 0.14, 0.2, 0.04), { p: [0, 0.35, 0.42], c: C.black });
    P.add('metal', G.taper(0.6, 0.45, 0.3, 0.35, 0.3), { p: [0, 0.0, 0.32], c: C.steel, flat: true });
    P.pair('metal', () => G.cyl(0.18, 0.18, 0.14, 14), { p: [0.46, 0.3, 0.0], r: [0, 0, Math.PI / 2], c: C.dark });
    P.pair('metal', () => G.cyl(0.025, 0.025, 0.9, 5), { p: [0.3, 0.95, -0.25], r: [-0.25, 0, -0.2], c: C.copper });
    P.build(head);
    const E = new Parts(1);
    E.add('g_red', G.box(0.7, 0.05, 0.03, 0.01), { p: [0, 0.35, 0.53] });
    E.add('g_red', G.cyl(0.06, 0.06, 0.04, 12), { p: [0.18, 0.35, 0.53], r: [Math.PI / 2, 0, 0] });
    E.build(head);
  }
  bone('eye', head, [0, 0.35, 0.56]);
  // Tesla spine: central coil stack + two flanking stacks, top-load torus
  const spine = bone('spine', torso, [SPINE.x, SPINE.y, SPINE.z]);
  {
    const P = new Parts(0.4);
    P.add('metal', G.box(1.2, 0.4, 0.8, 0.1), { p: [0, -0.1, 0], c: C.dark });
    P.add('metal', G.cyl(0.14, 0.18, 2.3, 12), { p: [0, 1.1, 0], c: C.steel });
    for (let k = 0; k < 7; k++) {
      const y = 0.2 + k * 0.28, r = 0.6 - k * 0.035;
      P.add('metal', insulator(r), { p: [0, y, 0], c: k % 2 ? C.ceramic : C.ceramicDk });
      P.add('metal', G.cyl(0.24, 0.24, 0.12, 14), { p: [0, y + 0.15, 0], c: C.copper });
    }
    P.add('metal', G.torus(0.62, 0.24, 12, 28), { p: [0, 2.3, 0], r: [Math.PI / 2, 0, 0], c: C.bare });
    P.add('metal', G.cyl(0.2, 0.3, 0.3, 14), { p: [0, 2.3, 0], c: C.steel });
    P.add('metal', G.cone(0.09, 0.8, 10), { p: [0, 2.85, 0], c: C.bare });
    for (const s of [1, -1]) {
      P.add('metal', G.cyl(0.1, 0.12, 1.5, 10), { p: [s * 0.95, 0.5, 0.1], r: [0, 0, -s * 0.22], c: C.steel });
      for (let k = 0; k < 4; k++) P.add('metal', insulator(0.38 - k * 0.03), { p: [s * (0.92 + k * 0.065), 0.1 + k * 0.28, 0.1], r: [0, 0, -s * 0.22], c: k % 2 ? C.ceramic : C.ceramicDk });
      P.add('metal', G.sphere(0.2, 12, 8), { p: [s * 1.2, 1.32, 0.1], c: C.bare });
      P.add('metal', G.box(0.9, 0.2, 0.3, 0.05), { p: [s * 0.55, -0.05, 0.1], c: C.steel });
    }
    P.add('dark', G.hose([[0.3, -0.2, -0.3], [0.5, 0.6, -0.45], [0.2, 1.4, -0.25]], 0.06, 8), { c: C.black });
    P.build(spine);
    const E = new Parts(1);
    for (let k = 0; k < 4; k++) E.add('g_blue', G.torus(0.26, 0.035, 6, 18), { p: [0, 0.35 + k * 0.28, 0], r: [Math.PI / 2, 0, 0] });
    for (const s of [1, -1]) E.add('g_blue', G.sphere(0.12, 10, 8), { p: [s * 1.22, 1.38, 0.1] });
    E.build(spine);
    const U = new Parts(1);
    for (let k = 4; k < 7; k++) U.add('g_green', G.torus(0.26, 0.035, 6, 18), { p: [0, 0.35 + k * 0.28, 0], r: [Math.PI / 2, 0, 0] });
    U.add('g_green', G.torus(0.62, 0.05, 6, 32), { p: [0, 2.3, 0], r: [Math.PI / 2, 0, 0], s: [1.42, 1.42, 1] });
    U.add('g_green', G.sphere(0.08, 8, 6), { p: [0, 3.25, 0] });
    U.build(spine);
  }
  // arms: armoured upper arm, insulated lightning-rod forearm, coil fist
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const sh = bone('sh' + n, torso, [s * 2.45, 2.8, -0.05]);
    {
      const P = new Parts(0.4);
      P.add('metal', G.sphere(0.66, 18, 14), { c: C.dark });
      P.add('metal', G.cyl(0.4, 0.36, UA, 16), { p: [0, -UA / 2, 0], c: C.steel });
      P.add('paint', G.taper(0.78, 0.64, 1.2, 0.86, 0.7), { p: [0, -0.95, 0], c: C.shell, flat: true });
      P.add('paint', G.plate(0.9, 1.0, 0.12, 0.16), { p: [s * 0.44, -1.0, 0], r: [0, Math.PI / 2, 0], c: C.verd });
      P.add('metal', G.torus(0.45, 0.05, 6, 18), { p: [0, -1.7, 0], r: [Math.PI / 2, 0, 0], c: C.copper });
      P.add('metal', G.cyl(0.44, 0.44, 0.84, 18), { p: [0, -UA, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      P.pair('metal', () => G.bolts(0.32, 8, 0.04, 0.05), { p: [0.43, -UA, 0], r: [0, 0, Math.PI / 2], c: C.bare });
      P.build(sh);
    }
    const fa = bone('fa' + n, sh, [0, -UA, 0]);
    {
      const P = new Parts(0.4);
      P.add('metal', G.cyl(0.18, 0.2, 1.4, 12), { p: [0, -0.7, 0], c: C.steel });
      for (let k = 0; k < 4; k++) P.add('metal', insulator(0.36), { p: [0, -0.25 - k * 0.28, 0], r: [Math.PI, 0, 0], c: k % 2 ? C.ceramic : C.ceramicDk });
      P.add('paint', G.plate(0.5, 1.2, 0.12, 0.12), { p: [s * 0.3, -0.7, 0], r: [0, Math.PI / 2, 0], c: C.shell });
      // coil wrist drum
      P.add('metal', G.cyl(0.5, 0.5, 0.85, 18), { p: [0, -1.75, 0], c: C.copper });
      for (let k = 0; k < 5; k++) P.add('metal', G.torus(0.52, 0.035, 6, 20), { p: [0, -1.42 - k * 0.17, 0], r: [Math.PI / 2, 0, 0], c: 0xd08850 });
      P.add('metal', G.cyl(0.58, 0.58, 0.08, 18), { p: [0, -1.3, 0], c: C.dark });
      P.add('metal', G.cyl(0.58, 0.58, 0.08, 18), { p: [0, -2.2, 0], c: C.dark });
      // fist: knuckle block with ribbed plates, discharge rod
      P.add('paint', G.box(0.95, 0.75, 0.95, 0.16), { p: [0, -2.6, 0.05], c: C.shellLt });
      for (let k = 0; k < 4; k++) P.add('metal', G.box(0.2, 0.26, 0.28, 0.05), { p: [-0.33 + k * 0.22, -2.82, 0.48], c: C.steel });
      for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; P.add('metal', G.cone(0.05, 0.45, 6), { p: [Math.cos(a) * 0.42, -3.0, Math.sin(a) * 0.42], r: [Math.PI + Math.sin(a) * 0.5, 0, -Math.cos(a) * 0.5], c: C.bare }); }
      P.add('metal', G.cyl(0.05, 0.1, 0.55, 8), { p: [0, -3.2, 0], c: C.bare });
      P.build(fa);
      const E = new Parts(1);
      for (let k = 0; k < 4; k++) E.add('g_amber', G.torus(0.51, 0.025, 4, 20), { p: [0, -1.5 - k * 0.17, 0], r: [Math.PI / 2, 0, 0] });
      E.add('g_amber', G.sphere(0.09, 10, 8), { p: [0, -3.5, 0] });
      E.build(fa);
    }
    bone('mz' + n, fa, [0, -3.55, 0]);
    // legs
    const th = bone('th' + n, pelvis, [s * 1.35, -0.1, 0]);
    {
      const P = new Parts(0.4);
      P.add('metal', G.cyl(0.5, 0.5, 0.55, 18), { r: [0, 0, Math.PI / 2], c: C.dark });
      P.add('paint', G.taper(1.1, 0.85, 1.7, 1.2, 0.9), { p: [s * 0.05, -0.95, 0], c: C.shell, flat: true });
      P.add('paint', G.plate(1.05, 1.4, 0.14, 0.2), { p: [s * 0.58, -0.95, 0], r: [0, Math.PI / 2, 0], c: C.verd });
      P.add('metal', G.cyl(0.44, 0.44, 0.9, 18), { p: [0, -L1, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      P.add('metal', G.bolts(0.34, 8, 0.04, 0.05), { p: [s * 0.46, -L1, 0], r: [0, 0, Math.PI / 2], c: C.bare });
      P.add('paint', G.plate(0.95, 0.95, 0.22, 0.22), { p: [0, -L1 + 0.05, 0.52], r: [-0.25, 0, 0], c: C.verdDk });
      P.add('dark', G.hose([[s * 0.3, -0.3, -0.5], [s * 0.45, -1.2, -0.6], [s * 0.3, -2.1, -0.45]], 0.08, 8), { c: C.black });
      P.build(th);
    }
    const sn = bone('sn' + n, th, [0, -L1, 0]);
    {
      const P = new Parts(0.4);
      P.add('metal', G.taper(0.78, 0.66, 1.7, 0.8, 0.66), { p: [0, -1.1, -0.08], c: C.steel, flat: true });
      P.add('paint', G.plate(0.95, 1.65, 0.2, 0.2), { p: [0, -1.05, 0.42], r: [0.05, 0, 0], c: C.shell });
      P.add('metal', G.cyl(0.36, 0.36, 0.78, 16), { p: [0, -L2, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      P.add('metal', G.cyl(0.2, 0.2, 0.9, 12), { p: [0, -1.3, -0.5], c: C.copper });
      for (let k = 0; k < 3; k++) P.add('metal', G.torus(0.22, 0.03, 6, 14), { p: [0, -1.0 - k * 0.28, -0.5], r: [Math.PI / 2, 0, 0], c: 0xd08850 });
      P.build(sn);
    }
    const ft = bone('ft' + n, sn, [0, -L2, 0]);
    {
      const P = new Parts(0.4);
      P.add('metal', G.box(1.45, 0.42, 1.8, 0.14), { p: [0, -ANK + 0.21, 0.22], c: C.dark });
      P.add('metal', G.box(1.1, 0.34, 1.1, 0.12), { p: [0, -0.22, 0.05], c: C.shell });
      for (const x of [-0.46, 0, 0.46]) P.add('metal', G.box(0.4, 0.34, 0.8, 0.08), { p: [x, -ANK + 0.17, 1.28], r: [0.12, 0, 0], c: C.steel });
      P.add('metal', G.box(0.55, 0.3, 0.6, 0.08), { p: [0, -ANK + 0.15, -0.82], c: C.steel });
      P.add('metal', G.cone(0.07, 0.5, 6), { p: [s * 0.62, -ANK + 0.1, -0.7], r: [Math.PI, 0, 0], c: C.copper });
      P.build(ft);
    }
  }
  return root;
}

// ---------------------------------------------------------------- live arcs
const ARC_MAX = 14, ARC_SEG = 8;
class Arcs {
  constructor(parent) {
    this.pos = new Float32Array(ARC_MAX * ARC_SEG * 2 * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e4);
    this.mesh = new THREE.LineSegments(g, new THREE.LineBasicMaterial({ color: new THREE.Color(0.75, 0.88, 1).multiplyScalar(4), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.mesh.userData.ownGeom = this.mesh.userData.ownMat = true;
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 6;
    parent.add(this.mesh);
    this.n = 0;
  }
  begin() { this.n = 0; }
  add(a, b, jag = 0.14) {
    if (this.n >= ARC_MAX) return;
    const p = this.pos, o0 = this.n * ARC_SEG * 6;
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz) * jag;
    let px = a.x, py = a.y, pz = a.z;
    for (let s = 1; s <= ARC_SEG; s++) {
      const k = s / ARC_SEG, j = s === ARC_SEG ? 0 : L * Math.sin(k * Math.PI);
      const nx = a.x + dx * k + (Math.random() - 0.5) * j, ny = a.y + dy * k + (Math.random() - 0.5) * j, nz = a.z + dz * k + (Math.random() - 0.5) * j;
      const o = o0 + (s - 1) * 6;
      p[o] = px; p[o + 1] = py; p[o + 2] = pz; p[o + 3] = nx; p[o + 4] = ny; p[o + 5] = nz;
      px = nx; py = ny; pz = nz;
    }
    this.n++;
  }
  end() {
    const g = this.mesh.geometry;
    g.setDrawRange(0, this.n * ARC_SEG * 2);
    g.attributes.position.needsUpdate = this.n > 0;
    this.mesh.visible = this.n > 0;
  }
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _inv = new THREE.Matrix4();

export class VoltarchRig extends HeavyRig {
  constructor() {
    super('voltarch', buildVolt);
    const B = this.B;
    this.gait = new Gait({ stride: 3.0, strideK: 0.5, maxStride: 3.9, duty: 0.64, lift: 0.7, offsets: [0, 0.5] });
    this.hitboxes = [
      hb(B.torso, 0, 2.05, 1.35, 0.62, 'core'),
      hb(B.head, 0, 0.35, 0.05, 0.52, 'head'),
      hb(B.torso, 0, 2.2, -0.35, 1.45, 'body'),
      hb(B.torso, 1.3, 2.4, -0.1, 1.05, 'body'), hb(B.torso, -1.3, 2.4, -0.1, 1.05, 'body'),
      hb(B.torso, 0, 0.5, 0, 1.15, 'body'),
      hb(B.pelvis, 0, 0, 0, 1.25, 'body'),
      hb(B.spine, 0, 0.9, 0, 0.65, 'body'), hb(B.spine, 0, 2.1, 0, 0.8, 'body'),
    ];
    for (const n of ['L', 'R']) this.hitboxes.push(
      hb(B['sh' + n], 0, -1.0, 0, 0.72, 'limb'), hb(B['fa' + n], 0, -0.8, 0, 0.5, 'limb'), hb(B['fa' + n], 0, -2.3, 0.05, 0.75, 'limb'),
      hb(B['th' + n], 0, -1.0, 0, 0.85, 'limb'), hb(B['sn' + n], 0, -1.1, 0.1, 0.72, 'limb'));
    this.muzzles = [B.mzR, B.mzL];
    this.eyes = B.eye;
    const I = this.inst;
    recolorGlow(I, 'g_white', 0xdcecff, 3.2);
    recolorGlow(I, 'g_green', 0x9fd0ff, 2.8);
    recolorGlow(I, 'g_amber', 0x70b0ff, 3.0);
    recolorGlow(I, 'g_dim', 0x5a9cff, 2.8);
    recolorGlow(I, 'g_hot', 0xb8dcff, 2.8);
    B.seams.visible = false;
    this.arcs = new Arcs(this.root);
    this.ring = makeRing(0x90c0ff); this.root.add(this.ring); this.ringSt = { t: null }; this.ringX = 0; this.ringZ = 0;
    this.fistFlash = makeFlash(0x80b8ff, 0.3, 2.6); B.faR.add(this.fistFlash); this.fistFlash.position.set(0, -3.55, 0);
    this.fistFlashL = makeFlash(0x80b8ff, 0.3, 2.6); B.faL.add(this.fistFlashL); this.fistFlashL.position.set(0, -3.55, 0);
    this.novaFlash = makeFlash(0x90c4ff, 0.9, 2.4); B.spine.add(this.novaFlash); this.novaFlash.position.set(0, 2.3, 0);
    this.debris = new Debris(this);
    this.sparks = this.fx('spark', 140);
    this.smoke = this.fx('smoke', 40);
    this.phase = 0; this.broken = false;
    this.crouch = 0; this.lean = 0; this.up = 0; this.slam = 0; this.spread = 0; this.pdown = 0; this.psky = 0; this.aimArm = 0; this.charge = 0; this.torYaw = 0;
    this.jolt = { x: 0, v: 0 }; this.shotT = -1; this.lastStage = ''; this.lastMove = '';
    this.deathDuration = 7.2;
  }

  setPhase(i) {
    i = Math.max(this.phase, i | 0);
    const B = this.B, I = this.inst;
    if (i >= 1 && !this.broken) {
      this.broken = true;
      this.debris.add(B.grille, _v.set((Math.random() - 0.5) * 2, 3, 6), _w.set(4, 1, 2), 0.5);
      this.debris.add(B.padL, _v.set(5, 6, 0.5), _w.set(1, 2, -5), 0.7);
      this.debris.add(B.padR, _v.set(-5, 5, -0.5), _w.set(-1, -2, 5), 0.7);
      for (const s of [1, -1]) emitAt(this, this.sparks, B.torso, 40, { spread: 5, up: 5, life: 0.9, color: [0.6, 0.8, 1] }, s * 1.9, 3.6, -0.15);
      emitAt(this, this.sparks, B.torso, 40, { spread: 5, up: 3, life: 0.9, color: [0.7, 0.85, 1] }, 0, 2.05, 1.6);
      emitAt(this, this.smoke, B.torso, 8, { spread: 2, up: 1.5, life: 2.5, color: [0.4, 0.42, 0.45], jitter: 1.5 }, 0, 3, 0);
      this.jolt.v -= 4;
    }
    if (i >= 2 && this.phase < 2) {
      B.seams.visible = true;
      recolorGlow(I, 'g_blue', 0xe8f4ff, 3.0);
      recolorGlow(I, 'g_green', 0xf0f8ff, 3.0);
      recolorGlow(I, 'g_amber', 0xe0f0ff, 3.0);
      recolorGlow(I, 'g_dim', 0xe8f4ff, 3.0);
    }
    this.phase = i;
  }

  onAttack() { this.shotT = 0; this.jolt.v -= 1.5; }

  /** Root-space position of a local point of bone b (matrices must be current; _inv = root inverse). */
  rp(b, x, y, z, out) { return out.set(x, y, z).applyMatrix4(b.matrixWorld).applyMatrix4(_inv); }

  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time, I = this.inst;
    const move = a.move || '', st = a.moveStage || '', mt = clamp(a.moveT ?? 0, 0, 1);
    const tele = st === 'tele', act = st === 'act';
    const enterAct = act && (this.lastStage !== 'act' || this.lastMove !== move);
    this.lastStage = st; this.lastMove = move;
    // ---- pose targets
    let crouch = 0, lean = 0, up = 0, slam = 0, spread = 0, pdown = 0, psky = 0, charge = 0, intro = -1;
    const wind = a.state === 'windup' ? smooth(this.windP) : 0;
    let aimArm = wind;
    if (move === 'ring') {
      if (tele) { up = smooth(mt); lean = -0.15 * up; crouch = -0.15 * up; charge = mt; }
      else if (act) { const k = mt < 0.12 ? easeIn(mt / 0.12) : 1, r = smooth((mt - 0.55) / 0.45); slam = k * (1 - r); up = 1 - k; crouch = 1.5 * slam; lean = 0.6 * slam; charge = 1.2 * (1 - r); }
    } else if (move === 'nova') {
      if (tele) { spread = smooth(mt); lean = -0.14 * spread; charge = 0.3 + mt * 2.4; }
      else if (act) { spread = 1.25; lean = -0.2 * (1 - mt); charge = 3 * (1 - mt * 0.7); }
    } else if (move === 'field') {
      if (tele) { pdown = smooth(mt); lean = 0.2 * pdown; crouch = 0.4 * pdown; charge = mt * 1.4; }
      else if (act) { pdown = 1; lean = 0.2; crouch = 0.4; charge = 1.6; }
    } else if (move === 'barrage') {
      if (tele) { psky = smooth(mt); lean = -0.12 * psky; charge = mt * 1.4; }
      else if (act) { psky = 1; lean = -0.12; charge = 1.8; }
    } else if (move === 'intro') {
      intro = a.moveT != null ? mt : 1;
      const rise = smooth((intro - 0.2) / 0.6);
      crouch = 1.0 * (1 - rise); lean = 0.55 * (1 - rise) - 0.12 * bump(intro, 0.75, 1); spread = 0.45 * bump(intro, 0.7, 1.0);
    } else if (move === 'stagger') {
      if (mt < 0.1 && !this.stagDone) { this.stagDone = true; this.jolt.v -= 6; emitAt(this, this.sparks, B.torso, 50, { spread: 6, up: 5, life: 0.9, color: [0.7, 0.85, 1] }, 0, 2.6, 0.5); }
      lean = -0.3 * Math.sin(mt * Math.PI); crouch = 0.4 * Math.sin(mt * Math.PI);
    }
    if (move !== 'stagger') this.stagDone = false;
    if (enterAct && move === 'ring') {
      this.onStep?.(2, true); this.jolt.v -= 5;
      this.root.updateMatrixWorld(true);
      this.ringSt.t = 0; this.ringX = 0; this.ringZ = 2.4;
      for (const n of ['L', 'R']) emitAt(this, this.sparks, B['fa' + n], 40, { spread: 6, up: 4, life: 0.9, color: [0.6, 0.8, 1] }, 0, -3.3, 0);
    }
    if (enterAct && move === 'nova') { this.novaT = 0; this.jolt.v -= 3; emitAt(this, this.sparks, B.spine, 90, { spread: 9, up: 6, life: 1.1, color: [0.7, 0.85, 1] }, 0, 2.3, 0); }
    const fl = this.flinchAmt(), stun = a.stunned ? 1 : 0, jit = stun ? noise1(t * 19) * 0.03 : 0;
    const kf = move === 'ring' && act ? 18 : 4;
    this.crouch = damp(this.crouch, crouch, kf, dt); this.lean = damp(this.lean, lean, kf, dt);
    this.up = damp(this.up, up, move === 'ring' && act ? 25 : 4, dt); this.slam = damp(this.slam, slam, move === 'ring' && act ? 25 : 4, dt);
    this.spread = damp(this.spread, spread, 4, dt); this.pdown = damp(this.pdown, pdown, 4, dt); this.psky = damp(this.psky, psky, 4, dt);
    this.aimArm = damp(this.aimArm, aimArm, 6, dt); this.charge = damp(this.charge, charge, act ? 8 : 3, dt);
    spring(this.jolt, 0, 45, 8, dt);
    // ---- gait: heavy biped, weight shift over the planted foot
    const locked = move === 'ring' || move === 'nova' || move === 'intro' || (move === 'field' && st) || (move === 'barrage' && st);
    g.update(dt, locked ? 0 : a.speed || 0);
    for (let i = 0; i < 2; i++) if (g.feet[i].landed) { this.onStep?.(i, true); this.jolt.v -= 1.8 * g.w; }
    const w = g.w, ph = g.p * TAU;
    const bob = 0.24 * w * (0.5 + 0.5 * Math.cos(2 * ph - 0.5));
    B.pelvis.position.set(0.26 * w * Math.sin(ph), HIP_Y - bob + this.jolt.x * 0.12 - this.crouch, 0);
    B.pelvis.rotation.set(0, 0.09 * w * Math.sin(ph), -0.05 * w * Math.sin(ph));
    const aimY = clamp(a.aimYaw || 0, -0.9, 0.9);
    this.torYaw = damp(this.torYaw, aimY, 2.0, dt);
    B.torso.rotation.set(0.05 + 0.04 * w + this.lean - this.jolt.x * 0.04 - fl * 0.1 * this.flinchDir.z + Math.sin(t * 1.0) * 0.015 + jit,
      this.torYaw - B.pelvis.rotation.y * 1.4, -B.pelvis.rotation.z * 0.7 + fl * 0.06 * this.flinchDir.x + jit);
    const ip = intro >= 0 ? 1 - smooth((intro - 0.3) / 0.5) : 0;
    B.head.rotation.set(-this.lean * 0.6 + clamp(-(a.aimPitch || 0), -0.3, 0.3) * 0.5 + ip * 0.5 - this.spread * 0.2, clamp(aimY - this.torYaw, -0.5, 0.5) + Math.sin(t * 0.45) * 0.15 * (1 - clamp(this.charge, 0, 1)), 0);
    B.spine.rotation.set(-this.lean * 0.15 + this.jolt.x * 0.03 + Math.sin(t * 1.3) * 0.01, 0, Math.sin(t * 0.9) * 0.01 + B.pelvis.rotation.z * 0.3);
    // ---- arms
    const swing = Math.sin(ph) * 0.28 * w;
    const pitch = clamp(a.aimPitch || 0, -0.5, 0.5);
    let shot = 0;
    if (this.shotT >= 0) { this.shotT += dt; shot = Math.max(0, 1 - this.shotT / 0.35); if (this.shotT > 0.4) this.shotT = -1; }
    for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
      const sw = s > 0 ? swing : -swing;
      let x = -0.12 + sw, z = s * 0.16, ex = -0.35;
      // ring: overhead, then hammer down in front
      x = lerp(x, -2.85, this.up); z = lerp(z, s * 0.25, this.up); ex = lerp(ex, -0.45, this.up);
      x = lerp(x, -0.55 - this.lean, this.slam); ex = lerp(ex, -0.15, this.slam);
      // nova: arms flung wide and slightly back
      x = lerp(x, 0.25, Math.min(1, this.spread)); z = lerp(z, s * (1.2 + Math.max(0, this.spread - 1) * 1.5), Math.min(1, this.spread)); ex = lerp(ex, -0.2, Math.min(1, this.spread));
      // field: both fists point at the ground ahead
      x = lerp(x, -1.0 - this.lean, this.pdown); z = lerp(z, s * 0.25, this.pdown); ex = lerp(ex, -0.1, this.pdown);
      if (n === 'R') {
        // barrage: right rod to the sky; regular arc attack: right arm levels at the target
        x = lerp(x, -2.95, this.psky); z = lerp(z, -0.3, this.psky); ex = lerp(ex, -0.05, this.psky);
        x = lerp(x, -1.45 - pitch - this.lean, this.aimArm); ex = lerp(ex, -0.1, this.aimArm);
        x += shot * 0.25;
      } else {
        x = lerp(x, -0.4, this.psky); z = lerp(z, s * 0.5, this.psky); ex = lerp(ex, -1.2, this.psky);
        z += this.aimArm * s * 0.25;
      }
      B['sh' + n].rotation.set(x + jit + fl * 0.2, 0, z);
      B['fa' + n].rotation.set(ex, 0, 0);
    }
    // ---- legs (planted IK)
    const px = B.pelvis.position.x, py = B.pelvis.position.y;
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1, n = i === 0 ? 'L' : 'R', f = g.feet[i];
      const r = ik2(L1, L2, f.z + 0.1, ANK + f.y - (py - 0.1), true);
      B['th' + n].rotation.set(-r.a1, 0, -px * 0.12 * s + s * 0.02 + this.crouch * s * 0.06);
      B['sn' + n].rotation.x = -(r.a2 - r.a1);
      B['ft' + n].rotation.x = r.a2 - (f.planted ? 0 : Math.sin(f.swing * Math.PI) * 0.3);
    }
    // ---- glows: coil groups, intro sequence, phase flicker
    const crack = this.phase >= 1 ? (Math.random() < 0.18 ? 0.25 + Math.random() * 0.5 : 1) : 1;
    const hot = this.phase >= 2 ? 1.25 : 1;
    const seq = (a0) => (intro < 0 ? 1 : smooth((intro - a0) / 0.1) * (1 + 1.2 * bump(intro, a0 + 0.08, a0 + 0.2)));
    const pulse = 0.88 + 0.12 * Math.sin(t * 3.1);
    I.setGlow(seq(0.08) * (0.9 + this.charge * 0.5 + shot * 2 + (this.psky + this.pdown) * 0.8) * crack * hot, 'g_amber');
    I.setGlow(seq(0.25) * (this.phase >= 1 ? 1.2 : 0.6) * (Math.random() < 0.25 && this.phase >= 1 ? 0.3 : 1) * hot, 'g_dim');
    I.setGlow(seq(0.4) * (pulse + this.charge * 0.6) * crack * hot, 'g_blue');
    I.setGlow(seq(0.55) * (pulse + this.charge * 0.8) * (this.phase >= 1 ? crack : 1) * hot, 'g_green');
    I.setGlow(seq(0.72) * ([1, 1.5, 1.9][Math.min(2, this.phase)] * pulse + this.charge * 0.4 + fl * 0.8), 'g_white');
    I.setGlow(intro >= 0 ? smooth((intro - 0.85) / 0.08) : stun ? Math.random() * 1.4 : 1, 'g_red');
    if (this.phase >= 2) I.setGlow(1 + 0.5 * Math.max(0, noise1(t * 4)) + this.charge * 0.3, 'g_hot');
    // ---- flashes
    const ff = Math.max(shot, (this.psky + this.pdown) * (act ? 0.6 + Math.random() * 0.4 : this.charge * 0.3));
    this.fistFlash.visible = ff > 0.08; if (this.fistFlash.visible) this.fistFlash.scale.setScalar(0.4 + ff * 0.6 + Math.random() * 0.15);
    this.fistFlashL.visible = this.pdown > 0.5 && act && Math.random() < 0.7; if (this.fistFlashL.visible) this.fistFlashL.scale.setScalar(0.5 + Math.random() * 0.4);
    let nf = 0;
    if (this.novaT != null) { this.novaT += dt; nf = Math.max(0, 1 - this.novaT / 0.6); if (nf <= 0) this.novaT = null; }
    const nc = move === 'nova' && tele ? mt : 0;
    this.novaFlash.visible = nf > 0 || nc > 0.3;
    if (this.novaFlash.visible) { this.novaFlash.scale.setScalar(nf > 0 ? 1.5 + (1 - nf) * 8 : 0.3 + nc * 0.55 + Math.random() * 0.12); this.novaFlash.material.opacity = nf > 0 ? nf : 0.35 + nc * 0.4; }
    tickRing(this.ring, this.ringSt, dt, this.ringX, this.ringZ, 9, 0.8);
    // ---- debris + sparks
    this.debris.update(dt);
    const spk = this.phase >= 2 ? 14 : this.phase >= 1 ? 5 : 0.6;
    if (Math.random() < dt * spk) {
      const r = Math.random();
      if (r < 0.4 && this.phase >= 1) emitAt(this, this.sparks, B.torso, 6, { spread: 2.5, up: 2.5, life: 0.6, color: [0.65, 0.85, 1] }, (Math.random() < 0.5 ? 1 : -1) * 1.9, 3.6 + Math.random() * 0.6, -0.15);
      else if (r < 0.7) emitAt(this, this.sparks, B.spine, 5, { spread: 2, up: 2, life: 0.6, color: [0.65, 0.85, 1] }, 0, 0.3 + Math.random() * 2, 0);
      else emitAt(this, this.sparks, B.torso, 6, { spread: 2, up: 2, life: 0.6, color: [0.75, 0.9, 1] }, (Math.random() - 0.5) * 3, 1.5 + Math.random() * 1.5, 1.2);
    }
    if (this.phase >= 2 && Math.random() < dt * 4) emitAt(this, this.smoke, B.torso, 1, { spread: 0.4, up: 2, life: 2.8, color: [0.3, 0.32, 0.35], jitter: 0.8 }, (Math.random() - 0.5) * 2, 3.2, -1.2);
    // ---- arcs
    this.root.updateMatrixWorld(true);
    _inv.copy(this.root.matrixWorld).invert();
    this._arcs(t, move, st, mt, intro, shot);
  }

  _arcs(t, move, st, mt, intro, shot) {
    const B = this.B, A = this.arcs, act = st === 'act';
    A.begin();
    const R = Math.random;
    const topLoad = () => { const a = R() * TAU; return this.rp(B.spine, Math.cos(a) * 0.85, 2.3, Math.sin(a) * 0.85, _a); };
    // idle: top-load crackles down to the flanking coils / its own rim
    const idle = 0.08 + this.phase * 0.25 + this.charge * 0.25;
    if (R() < idle) A.add(topLoad(), this.rp(B.spine, (R() < 0.5 ? 1 : -1) * 1.22, 1.38, 0.1, _b));
    if (R() < idle * 0.6) A.add(topLoad(), this.rp(B.spine, (R() - 0.5) * 2.5, 2.6 + R() * 0.8, (R() - 0.5) * 2, _b), 0.25);
    if (this.phase >= 1) for (const s of [1, -1]) if (R() < 0.35 + this.phase * 0.15) A.add(this.rp(B.torso, s * 1.9, 4.4, -0.15, _a), this.rp(B.spine, s * 1.22, 1.38, 0.1, _b));
    if (this.phase >= 2 && R() < 0.4) A.add(this.rp(B.torso, (R() - 0.5) * 3, 1.2 + R() * 2, 1.0, _a), this.rp(B.torso, 0, 2.05, 1.5, _b), 0.3);
    if (move === 'nova' && st) {
      const n = act ? 6 : Math.floor(mt * 5);
      for (let k = 0; k < n; k++) A.add(topLoad(), this.rp(R() < 0.5 ? B.faL : B.faR, 0, -3.5, 0, _b), 0.18);
    }
    if (move === 'field' && act) for (const fa of [B.faL, B.faR]) A.add(this.rp(fa, 0, -3.55, 0, _a), _b.set((R() - 0.5) * 6, 0.05, 4 + R() * 6), 0.2);
    if (move === 'barrage' && act) for (let k = 0; k < 2; k++) { this.rp(B.faR, 0, -3.55, 0, _a); A.add(_a, _b.set(_a.x + (R() - 0.5) * 4, _a.y + 6 + R() * 6, _a.z + (R() - 0.5) * 4), 0.22); }
    if (move === 'ring' && act && mt < 0.4) for (let k = 0; k < 3; k++) { const fa = k % 2 ? B.faL : B.faR; this.rp(fa, 0, -3.55, 0, _a); const ang = R() * TAU; A.add(_a, _b.set(_a.x + Math.cos(ang) * 4, 0.05, _a.z + Math.sin(ang) * 4), 0.2); }
    if (shot > 0.3) { this.rp(B.faR, 0, -3.55, 0, _a); this.rp(B.faR, (R() - 0.5) * 2, -9, (R() - 0.5) * 2, _b); A.add(_a, _b, 0.2); }
    if (intro >= 0 && intro < 1 && R() < 0.6) {
      const k = intro;
      if (k < 0.3) A.add(this.rp(B.faR, 0, -3.5, 0, _a), this.rp(B.faL, 0, -3.5, 0, _b), 0.2);
      else if (k < 0.5) A.add(this.rp(B.torso, 1.9, 4.4, -0.15, _a), this.rp(B.torso, -1.9, 4.4, -0.15, _b), 0.15);
      else A.add(topLoad(), this.rp(B.spine, (R() < 0.5 ? 1 : -1) * 1.22, 1.38, 0.1, _b));
    }
    A.end();
  }

  onDie() {
    this.setupFall(2.6, _v.copy(this._impulse).multiplyScalar(0.6).add(_w.set(0, 0, 0.8)).normalize());
    this.fire = this.fx('firebig', 50);
    this.smokeB = this.fx('smokebig', 40);
    this.embers = this.fx('ember', 100);
    this.stage = 0;
    this.feet0 = [this.gait.feet[0].z + 0.1, this.gait.feet[1].z + 0.1];
    this.py0 = this.B.pelvis.position.y;
    this.ring.visible = false; this.fistFlash.visible = false; this.fistFlashL.visible = false;
  }

  deathUpdate(dt, t) {
    const B = this.B, I = this.inst, R = Math.random;
    this.debris.update(dt);
    // 0-1.6: overload: coils strobe, arcs everywhere, body shudders and arms spasm
    if (t < 1.6) {
      const s = R() < 0.5 ? 0.2 : 3;
      for (const sl of ['g_blue', 'g_green', 'g_amber', 'g_dim']) I.setGlow(s * (0.6 + R()), sl);
      I.setGlow(2 + R() * 3, 'g_white');
      B.torso.rotation.z = damp(B.torso.rotation.z, noise1(t * 30) * 0.05, 20, dt);
      B.shL.rotation.x = damp(B.shL.rotation.x, -0.6 + noise1(t * 12) * 0.6, 8, dt); B.shR.rotation.x = damp(B.shR.rotation.x, -0.8 + noise1(t * 11 + 4) * 0.6, 8, dt);
      if (R() < dt * 30) emitAt(this, this.sparks, B.torso, 6, { spread: 4, up: 4, life: 0.7, color: [0.7, 0.85, 1] }, (R() - 0.5) * 4, 1 + R() * 3, 0.5);
    }
    // 1.6-2.8: spine blows, knees buckle
    if (this.stage === 0 && t >= 1.6) {
      this.stage = 1; this.onStep?.(3, true);
      this.wreck.add(B.spine, _v.set(this._impulse.x * 2 - 1, 9, -3), _w.set(3, 1, 2), 0.8, { bounce: 0.25 });
      emitAt(this, this.embers, B.torso, 70, { spread: 7, up: 8, life: 1.3, color: [0.7, 0.85, 1] }, 0, 3.5, -1);
      emitAt(this, this.smokeB, B.torso, 12, { spread: 3, up: 2, life: 3, color: [0.3, 0.3, 0.32], jitter: 2 }, 0, 3.5, -1);
      this.novaT = 0; this.B.torso.add(this.novaFlash); this.novaFlash.position.set(0, 3.5, -1);
    }
    if (this.novaT != null) { this.novaT += dt; const f = Math.max(0, 1 - this.novaT / 0.6); this.novaFlash.visible = f > 0; this.novaFlash.scale.setScalar(2 + (1 - f) * 7); this.novaFlash.material.opacity = f; if (f <= 0) this.novaT = null; }
    const kneel = easeIn(clamp((t - 1.8) / 1.0, 0, 1));
    const py = lerp(this.py0, 2.4, kneel);
    B.pelvis.position.y = py;
    for (let i = 0; i < 2; i++) {
      const n = i === 0 ? 'L' : 'R';
      const r = ik2(L1, L2, this.feet0[i] - kneel * 0.4, ANK - (py - 0.1), true);
      B['th' + n].rotation.x = -r.a1; B['sn' + n].rotation.x = -(r.a2 - r.a1); B['ft' + n].rotation.x = r.a2;
    }
    if (t >= 1.6) {
      B.shL.rotation.x = damp(B.shL.rotation.x, 0.2, 2, dt); B.shR.rotation.x = damp(B.shR.rotation.x, 0.15, 2, dt);
      B.shL.rotation.z = damp(B.shL.rotation.z, 0.3, 2, dt); B.shR.rotation.z = damp(B.shR.rotation.z, -0.3, 2, dt);
      B.head.rotation.x = damp(B.head.rotation.x, 0.5, 2, dt);
    }
    // 2.8-4.3: topple
    const T0 = 2.8, T1 = 4.3;
    let ang = 0;
    if (t > T0) ang = t < T1 ? easeIn((t - T0) / (T1 - T0)) * 1.25 : 1.25 + Math.sin(Math.min(1, (t - T1) / 0.4) * Math.PI) * 0.05 * Math.exp(-(t - T1) * 3);
    B.torso.rotation.x = damp(B.torso.rotation.x, t > T0 ? 0.35 : 0.15, 2, dt);
    const sink = t > 6.6 ? (t - 6.6) * 1.6 : 0;
    this.topple(this._fallAxis, ang, this._pivot, sink + (t > T0 ? Math.min(0.6, (t - T0) * 0.4) : 0));
    if (this.stage === 1 && t >= T1) {
      this.stage = 2; this.onStep?.(4, true);
      const fd = this._fallDir;
      this.wreck.add(B.faR, _v.set(fd.x * 4 - 2, 4, fd.z * 4), _w.set(1.5, 2, 3), 0.6, { bounce: 0.2 });
      this.wreck.add(B.head, _v.set(fd.x * 6, 5, fd.z * 6), _w.set(5, 3, 2), 0.45, { bounce: 0.35 });
      emitAt(this, this.embers, B.torso, 60, { spread: 7, up: 6, life: 1.4 }, 0, 2, 0);
      emitAt(this, this.smokeB, B.torso, 16, { spread: 4, up: 2, life: 3.5, color: [0.25, 0.24, 0.24], jitter: 3 }, 0, 2, 0);
    }
    if (t > T1 - 0.3 && t < 7) {
      if (R() < dt * 14) emitAt(this, this.fire, B.torso, 1, { spread: 0.6, up: 1.5, life: 0.9, color: [0.55, 0.7, 1], jitter: 1.4 }, 0, 2, 0.5);
      if (R() < dt * 10) emitAt(this, this.smokeB, B.torso, 1, { spread: 0.6, up: 2.4, life: 3.2, color: [0.17, 0.17, 0.18], jitter: 1.5 }, 0, 2, -0.5);
      if (R() < dt * 12) emitAt(this, this.sparks, B.torso, 5, { spread: 3, up: 3, life: 0.7, color: [0.7, 0.85, 1] }, (R() - 0.5) * 3, 2, 0.5);
    }
    if (t >= 1.6) {
      const f = Math.max(0, 1 - (t - 1.6) * 0.35);
      for (const sl of ['g_blue', 'g_green', 'g_amber', 'g_dim', 'g_hot']) I.setGlow(f * (R() < 0.15 ? 0.2 : 1), sl);
      I.setGlow(Math.max(0.1, 2.5 - (t - 1.6) * 0.5), 'g_white');
    }
    I.setGlow(t < 1.4 ? (R() < 0.5 ? 0.1 : 1.6) : Math.max(0, 1 - (t - 1.4)), 'g_red');
    I.setScorch(clamp((t - 2) * 0.25, 0, 0.6));
    if (sink) for (const it of this.wreck.items) it.obj.position.y -= dt * 1.6;
    // arcs while dying
    this.root.updateMatrixWorld(true);
    _inv.copy(this.root.matrixWorld).invert();
    const A = this.arcs; A.begin();
    const n = t < 1.6 ? 8 : t < 4.5 ? Math.floor(3 * R()) : 0;
    for (let k = 0; k < n; k++) A.add(this.rp(B.torso, (R() - 0.5) * 4, 1 + R() * 3, (R() - 0.5) * 2, _a), this.rp(R() < 0.5 ? B.faL : B.faR, 0, -R() * 3.5, 0, _b), 0.25);
    A.end();
    if (t > this.deathDuration) this.deathDone = true;
  }

  dispose() { this.debris.dispose(); super.dispose(); }
}

