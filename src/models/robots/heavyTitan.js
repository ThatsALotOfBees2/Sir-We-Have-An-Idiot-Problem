// "Titan" boss: 9 m war mech. Stomping legs with real weight, shoulder missile pods (muzzle cycles through
// the 18 tubes during a salvo), plasma-cannon right arm, glowing chest core weak spot, stomp secondary,
// and a staged collapse (core overload -> knees -> topple -> burning wreck).
import * as THREE from 'three';
import { G, Parts, bone, addPiston, aimPair, Gait, ik2, hb, clamp, lerp, smooth, damp, spring, easeIn, easeOut, bump, noise1, TAU } from './heavyKit.js';
import { HeavyRig } from './heavyRig.js';

const C = { armor: 0x5f656c, armorLt: 0x868b91, crimson: 0x8a2820, steel: 0x3a3e44, dark: 0x222529, bare: 0x9aa0a6, black: 0x141517, bone: 0xb9b19a };
const HIP_Y = 4.35, L1 = 2.0, L2 = 2.0, ANK = 0.6, UA = 1.5;
const TUBES = []; // [pod 'L'|'R', x, y] tube mouths in pod space

function buildTitan() {
  const root = new THREE.Group();
  const pelvis = bone('pelvis', root, [0, HIP_Y, 0]);
  {
    const P = new Parts(0.35);
    P.add('metal', G.box(2.0, 0.9, 1.4, 0.15), { c: C.steel });
    P.add('paint', G.plate(2.3, 0.7, 0.2, 0.22), { p: [0, -0.05, 0.72], c: C.armor });
    P.add('paint', G.plate(2.0, 0.7, 0.2, 0.2), { p: [0, -0.05, -0.72], c: C.armor });
    P.add('paint', G.taper(0.9, 0.5, 0.8, 0.3, 0.25), { p: [0, -0.7, 0.68], r: [0.2, 0, 0], c: C.crimson, flat: true });
    P.add('hazard', G.box(0.9, 0.12, 0.1, 0.02), { p: [0, -0.4, 0.9], r: [0.2, 0, 0], c: 0xffffff, uvMul: [4, 1] });
    P.pair('metal', () => G.cyl(0.55, 0.55, 0.4, 20), { p: [1.05, -0.1, 0], r: [0, 0, Math.PI / 2], c: C.dark });
    P.pair('metal', () => G.bolts(0.42, 10, 0.05, 0.06), { p: [1.27, -0.1, 0], r: [0, 0, Math.PI / 2], c: C.bare });
    P.add('dark', G.cyl(0.75, 0.85, 0.45, 20), { p: [0, 0.6, 0], c: C.black });
    P.add('metal', G.torus(0.82, 0.06, 6, 28), { p: [0, 0.4, 0], r: [Math.PI / 2, 0, 0], c: C.bare });
    P.build(pelvis);
  }
  const torso = bone('torso', pelvis, [0, 0.55, 0]);
  {
    const P = new Parts(0.35);
    const prof = [[-1.0, 0.25], [0.6, 0.15], [1.2, 0.9], [1.3, 2.25], [1.0, 3.05], [0.25, 3.4], [-0.9, 3.35], [-1.35, 2.5], [-1.3, 0.95]];
    P.add('paint', G.extrude(prof, 2.7, 0.14, 3), { r: [0, -Math.PI / 2, 0], c: C.armor });
    // chest plates framing the core
    P.pair('paint', () => G.plate(1.05, 1.3, 0.22, 0.25), { p: [0.75, 2.1, 1.25], r: [-0.05, 0.3, 0], c: C.armorLt });
    P.add('paint', G.plate(1.6, 0.55, 0.22, 0.2), { p: [0, 2.95, 1.0], r: [-0.65, 0, 0], c: C.crimson });
    P.add('paint', G.plate(1.3, 0.6, 0.22, 0.2), { p: [0, 0.85, 1.1], r: [0.45, 0, 0], c: C.armorLt });
    P.add('hazard', G.box(1.2, 0.12, 0.08, 0.02), { p: [0, 1.12, 1.24], r: [0.45, 0, 0], c: 0xffffff, uvMul: [5, 1] });
    // core housing
    P.add('metal', G.cyl(0.72, 0.8, 0.4, 24), { p: [0, 1.9, 1.2], r: [Math.PI / 2, 0, 0], c: C.dark });
    P.add('metal', G.torus(0.66, 0.08, 8, 28), { p: [0, 1.9, 1.42], c: C.bare });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; P.add('metal', G.box(0.16, 0.22, 0.12, 0.03), { p: [Math.cos(a) * 0.72, 1.9 + Math.sin(a) * 0.72, 1.44], r: [0, 0, a], c: C.steel }); }
    // armoured cage over the reactor: bars, cross braces and a central hub so the weak spot reads as a machine, not a decal
    for (const x of [-0.36, -0.12, 0.12, 0.36]) P.add('metal', G.box(0.07, 1.1 - Math.abs(x) * 0.7, 0.07, 0.02), { p: [x, 1.9, 1.52], c: C.dark });
    for (const y of [-0.22, 0.22]) P.add('metal', G.box(1.0, 0.06, 0.06, 0.02), { p: [0, 1.9 + y, 1.5], c: C.steel });
    P.add('metal', G.cyl(0.15, 0.17, 0.12, 16), { p: [0, 1.9, 1.56], r: [Math.PI / 2, 0, 0], c: C.steel });
    P.add('metal', G.torus(0.15, 0.025, 6, 20), { p: [0, 1.9, 1.62], c: C.bare });
    // side armour + vents
    P.pair('paint', () => G.plate(1.6, 1.4, 0.16, 0.25), { p: [1.36, 1.9, -0.1], r: [0, Math.PI / 2, 0], c: C.armorLt });
    P.pair('metal', () => G.box(0.1, 0.5, 0.9, 0.03), { p: [1.45, 1.4, -0.2], c: C.black });
    for (let i = 0; i < 5; i++) P.pair('metal', () => G.box(0.08, 0.05, 0.86, 0.01), { p: [1.48, 1.22 + i * 0.09, -0.2], c: C.bare });
    // abdomen spine
    for (let i = 0; i < 3; i++) P.add('metal', G.box(1.6 - i * 0.1, 0.22, 1.2, 0.06), { p: [0, 0.02 + i * 0.2, 0], c: i % 2 ? C.steel : C.dark });
    // reactor backpack
    P.add('metal', G.box(2.0, 2.0, 0.8, 0.12), { p: [0, 2.2, -1.5], c: C.steel });
    P.pair('metal', () => G.cyl(0.36, 0.36, 2.1, 18), { p: [0.6, 2.3, -2.0], c: C.dark });
    P.pair('metal', () => G.torus(0.37, 0.04, 6, 20), { p: [0.6, 1.6, -2.0], r: [Math.PI / 2, 0, 0], c: C.bare });
    P.pair('metal', () => G.torus(0.37, 0.04, 6, 20), { p: [0.6, 3.0, -2.0], r: [Math.PI / 2, 0, 0], c: C.bare });
    P.pair('metal', () => G.cyl(0.2, 0.26, 1.2, 14), { p: [0.6, 3.75, -1.9], r: [-0.2, 0, 0], c: C.steel });
    P.pair('metal', () => G.cyl(0.24, 0.24, 0.12, 14), { p: [0.6, 4.33, -1.78], r: [-0.2, 0, 0], c: C.black });
    for (let i = 0; i < 6; i++) P.add('metal', G.box(0.06, 1.6, 0.5, 0.01), { p: [-0.4 + i * 0.16, 2.2, -1.95], c: C.dark });
    P.pair('dark', () => G.hose([[0.4, 3.1, -1.6], [0.9, 3.5, -1.0], [1.5, 3.3, -0.4]], 0.12, 10), { c: C.black });
    P.pair('dark', () => G.hose([[0.9, 1.6, -1.6], [1.3, 1.9, -1.0], [1.55, 2.5, -0.5]], 0.09, 8), { c: C.black });
    // pod mounts on the shoulders
    P.pair('metal', () => G.box(0.7, 0.4, 0.8, 0.08), { p: [1.45, 3.35, -0.2], c: C.steel });
    P.decal(5, 0.7, 0.7, { p: [1.53, 2.0, 0.3], r: [0, Math.PI / 2, 0] });
    P.decal(15, 0.5, 0.5, { p: [-1.53, 2.0, 0.3], r: [0, -Math.PI / 2, 0] });
    P.decal(4, 0.9, 0.9, { p: [0, 2.6, -1.915], r: [0, Math.PI, 0] });
    P.pair('g_hot', () => G.cyl(0.18, 0.18, 0.02, 14), { p: [0.6, 4.4, -1.765], r: [-0.2, 0, 0] });
    P.pair('g_orange', () => G.box(0.04, 0.45, 0.85, 0.005), { p: [1.43, 1.4, -0.2] });
    P.build(torso);
    const E = new Parts(1);
    E.add('g_hot', G.sphere(0.48, 20, 14), { p: [0, 1.9, 1.32] });
    E.add('g_orange', G.torus(0.58, 0.05, 6, 28), { p: [0, 1.9, 1.38] });
    E.build(torso);
  }
  const head = bone('head', torso, [0, 3.2, 0.95]);
  {
    const P = new Parts(0.6);
    const hp = [[-0.45, -0.2], [0.35, -0.3], [0.62, -0.08], [0.5, 0.2], [0.05, 0.42], [-0.45, 0.35]];
    P.add('paint', G.extrude(hp, 1.0, 0.07), { r: [0, -Math.PI / 2, 0], c: C.armor });
    P.add('paint', G.extrude([[-0.4, 0.3], [0.1, 0.36], [0.0, 0.52], [-0.38, 0.5]], 0.3, 0.04), { r: [0, -Math.PI / 2, 0], c: C.crimson });
    P.add('metal', G.box(0.88, 0.16, 0.3, 0.04), { p: [0, 0.02, 0.42], r: [0.3, 0, 0], c: C.black });
    P.add('metal', G.taper(0.6, 0.4, 0.22, 0.3, 0.2), { p: [0, -0.3, 0.35], c: C.steel, flat: true });
    P.pair('metal', () => G.cyl(0.16, 0.16, 0.14, 14), { p: [0.52, -0.02, 0.1], r: [0, 0, Math.PI / 2], c: C.dark });
    P.pair('metal', () => G.cyl(0.02, 0.02, 0.8, 6), { p: [0.35, 0.65, -0.3], r: [-0.35, 0, 0.15], c: C.bare });
    P.build(head);
    const E = new Parts(1);
    E.add('g_red', G.box(0.78, 0.05, 0.03, 0.01), { p: [0, 0.03, 0.57], r: [0.3, 0, 0] });
    E.pair('g_red', () => G.cyl(0.07, 0.07, 0.04, 14), { p: [0.24, 0.0, 0.58], r: [Math.PI / 2 + 0.3, 0, 0] });
    E.add('g_red', G.cyl(0.1, 0.1, 0.04, 16), { p: [0, 0.0, 0.59], r: [Math.PI / 2 + 0.3, 0, 0] });
    E.build(head);
  }
  bone('eye', head, [0, 0.02, 0.6]);
  // missile pods
  TUBES.length = 0;
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const pod = bone('pod' + n, torso, [s * 1.5, 3.95, -0.15]);
    const P = new Parts(0.5);
    P.add('paint', G.box(1.1, 0.95, 1.5, 0.12), { c: C.armor });
    P.add('paint', G.box(1.16, 0.18, 1.56, 0.05), { p: [0, 0.48, 0], c: C.crimson });
    P.add('metal', G.box(1.0, 0.85, 0.12, 0.04), { p: [0, 0, 0.73], c: C.dark });
    P.add('hazard', G.box(0.12, 0.9, 1.4, 0.02), { p: [s * 0.55, 0, 0], c: 0xffffff, uvMul: [1, 4] });
    P.decal(9, 0.4, 0.4, { p: [-s * 0.56, 0.1, 0], r: [0, -s * Math.PI / 2, 0] });
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) {
      const x = (c - 1) * 0.3, y = (r - 1) * 0.26;
      P.add('metal', G.cyl(0.11, 0.11, 0.1, 12, true), { p: [x, y, 0.78], r: [Math.PI / 2, 0, 0], c: C.bare });
      P.add('metal', G.cyl(0.1, 0.1, 0.02, 10), { p: [x, y, 0.74], r: [Math.PI / 2, 0, 0], c: C.black });
      TUBES.push([n, x, y]);
    }
    P.build(pod);
    const E = new Parts(1);
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) E.add('g_dim', G.cyl(0.06, 0.06, 0.01, 10), { p: [(c - 1) * 0.3, (r - 1) * 0.26, 0.755], r: [Math.PI / 2, 0, 0] });
    E.build(pod);
    // armoured hatch hinged on the top front edge
    const hatch = bone('hatch' + n, pod, [0, 0.47, 0.8]);
    const H = new Parts(0.5);
    H.add('paint', G.box(1.06, 0.92, 0.1, 0.04), { p: [0, -0.46, 0.02], c: C.armorLt });
    for (let i = 0; i < 3; i++) H.add('metal', G.box(0.9, 0.05, 0.04, 0.01), { p: [0, -0.2 - i * 0.24, 0.08], c: C.steel });
    H.build(hatch);
  }
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const sh = bone('sh' + n, torso, [s * 1.85, 2.75, 0.1]);
    {
      const P = new Parts(0.4);
      P.add('metal', G.sphere(0.6, 18, 14), { c: C.dark });
      P.add('paint', G.sphere(0.95, 20, 10, 0, TAU, 0, Math.PI / 2.2), { p: [s * 0.25, 0.1, 0], s: [1, 0.8, 1.05], c: C.armor });
      P.add('paint', G.plate(1.4, 0.9, 0.12, 0.2), { p: [s * 0.95, -0.2, 0], r: [0, Math.PI / 2, 0.15 * s], c: C.crimson });
      P.add('metal', G.cyl(0.36, 0.32, UA, 16), { p: [0, -UA / 2, 0], c: C.steel });
      P.add('paint', G.taper(0.72, 0.6, 1.0, 0.8, 0.66), { p: [0, -0.8, 0], c: C.armorLt, flat: true });
      P.add('metal', G.cyl(0.42, 0.42, 0.8, 18), { p: [0, -UA, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      P.build(sh);
    }
    const fa = bone('fa' + n, sh, [0, -UA, 0]);
    const P = new Parts(0.4);
    if (n === 'R') {
      // plasma cannon
      P.add('paint', G.box(0.95, 1.5, 1.0, 0.14), { p: [0, -0.75, 0], c: C.armor });
      P.add('paint', G.box(1.0, 0.3, 1.05, 0.06), { p: [0, -0.2, 0], c: C.crimson });
      P.add('metal', G.cyl(0.36, 0.42, 0.4, 18), { p: [0, -1.65, 0], c: C.dark });
      P.add('metal', G.cyl(0.24, 0.26, 1.5, 18), { p: [0, -2.4, 0], c: C.steel });
      P.add('metal', G.lathe([[0.26, 0], [0.38, 0.05], [0.4, 0.3], [0.32, 0.36], [0.2, 0.32], [0.2, 0]], 18), { p: [0, -3.15, 0], r: [Math.PI, 0, 0], c: C.dark });
      P.add('metal', G.box(0.3, 1.1, 0.3, 0.05), { p: [0, -2.2, 0.42], c: C.dark });
      P.add('dark', G.hose([[0.3, -0.6, -0.5], [0.45, -1.3, -0.45], [0.3, -1.9, -0.3]], 0.08, 8), { c: C.black });
      P.add('hazard', G.cyl(0.27, 0.27, 0.12, 18), { p: [0, -1.8, 0], c: 0xffffff, uvMul: [8, 1] });
      P.build(fa);
      const E = new Parts(1);
      for (const y of [-2.0, -2.35, -2.7]) E.add('g_violet', G.torus(0.29, 0.05, 6, 20), { p: [0, y, 0], r: [Math.PI / 2, 0, 0] });
      E.add('g_violet', G.cyl(0.18, 0.18, 0.02, 16), { p: [0, -3.42, 0] });
      E.build(fa);
    } else {
      // crusher fist + forearm shield
      P.add('paint', G.taper(0.8, 1.0, 1.4, 0.85, 1.0), { p: [0, -0.75, 0], c: C.armor, flat: true });
      P.add('paint', G.plate(1.2, 1.5, 0.14, 0.25), { p: [0.6, -0.8, 0], r: [0, Math.PI / 2, 0], c: C.crimson });
      P.add('metal', G.box(1.2, 1.0, 1.15, 0.18), { p: [0, -1.9, 0.05], c: C.steel });
      for (let i = 0; i < 4; i++) P.add('metal', G.box(0.24, 0.32, 0.34, 0.06), { p: [-0.42 + i * 0.28, -2.3, 0.45], c: C.bare });
      P.add('hazard', G.box(1.22, 0.14, 1.17, 0.02), { p: [0, -1.48, 0.05], c: 0xffffff, uvMul: [5, 1] });
      P.build(fa);
      const E = new Parts(1);
      E.pair('g_orange', () => G.box(0.03, 0.7, 0.1, 0.005), { p: [0.49, -0.8, 0.3] });
      E.build(fa);
    }
    addPiston('ap' + n, sh, [0, -0.3, 0.5], fa, [0, -0.6, 0.5], { r: 0.12, len: 0.8, rodLen: 0.7, color: C.dark });
    // legs
    const th = bone('th' + n, pelvis, [s * 1.3, -0.1, 0]);
    {
      const P = new Parts(0.4);
      P.add('metal', G.cyl(0.45, 0.45, 0.5, 18), { r: [0, 0, Math.PI / 2], c: C.dark });
      P.add('paint', G.taper(1.0, 0.8, 1.5, 1.1, 0.85), { p: [s * 0.05, -0.85, 0], c: C.armor, flat: true });
      P.add('paint', G.plate(1.0, 1.3, 0.14, 0.2), { p: [s * 0.52, -0.85, 0], r: [0, Math.PI / 2, 0], c: C.armorLt });
      P.add('metal', G.cyl(0.4, 0.4, 0.8, 18), { p: [0, -L1, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      P.add('metal', G.bolts(0.3, 8, 0.04, 0.05), { p: [s * 0.41, -L1, 0], r: [0, 0, Math.PI / 2], c: C.bare });
      P.add('paint', G.plate(0.9, 0.9, 0.2, 0.22), { p: [0, -L1 + 0.05, 0.48], r: [-0.25, 0, 0], c: C.crimson });
      P.build(th);
    }
    const sn = bone('sn' + n, th, [0, -L1, 0]);
    {
      const P = new Parts(0.4);
      P.add('metal', G.taper(0.7, 0.6, 1.5, 0.72, 0.6), { p: [0, -1.0, -0.08], c: C.steel, flat: true });
      P.add('paint', G.plate(0.85, 1.5, 0.2, 0.2), { p: [0, -0.95, 0.38], r: [0.05, 0, 0], c: C.armor });
      P.add('hazard', G.box(0.7, 0.14, 0.06, 0.01), { p: [0, -0.35, 0.5], c: 0xffffff, uvMul: [3, 1] });
      P.add('metal', G.cyl(0.32, 0.32, 0.7, 16), { p: [0, -L2, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      P.decal(8, 0.4, 0.4, { p: [0, -1.1, 0.49], r: [0.05, 0, 0] });
      P.build(sn);
    }
    addPiston('kp' + n, th, [0, -0.6, -0.55], sn, [0, -1.2, -0.45], { r: 0.13, len: 0.9, rodLen: 0.8, color: C.dark });
    const ft = bone('ft' + n, sn, [0, -L2, 0]);
    {
      const P = new Parts(0.4);
      P.add('metal', G.box(1.3, 0.38, 1.6, 0.12), { p: [0, -ANK + 0.19, 0.2], c: C.dark });
      P.add('paint', G.box(1.0, 0.3, 1.0, 0.1), { p: [0, -0.2, 0.05], c: C.armor });
      for (const x of [-0.42, 0, 0.42]) P.add('metal', G.box(0.36, 0.3, 0.7, 0.08), { p: [x, -ANK + 0.15, 1.15], r: [0.12, 0, 0], c: C.steel });
      P.add('metal', G.box(0.5, 0.28, 0.6, 0.08), { p: [0, -ANK + 0.14, -0.75], c: C.steel });
      P.build(ft);
    }
  }
  return root;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class TitanRig extends HeavyRig {
  constructor() {
    super('titan', buildTitan);
    const B = this.B;
    this.gait = new Gait({ stride: 2.8, strideK: 0.5, maxStride: 3.6, duty: 0.64, lift: 0.6, offsets: [0, 0.5] });
    this.pistons = ['apL', 'apR', 'kpL', 'kpR'].map((n) => [B[n + '_s'], B[n + '_r']]);
    this.hitboxes = [
      hb(B.torso, 0, 1.9, 1.3, 0.72, 'core'),
      hb(B.head, 0, 0.05, 0.1, 0.55, 'head'),
      hb(B.torso, 0, 2.2, -0.1, 1.45, 'body'),
      hb(B.torso, 0, 0.9, 0, 1.2, 'body'),
      hb(B.torso, 0, 2.3, -1.7, 1.0, 'body'),
      hb(B.pelvis, 0, 0, 0, 1.1, 'body'),
      hb(B.podL, 0, 0, 0, 0.8, 'body'), hb(B.podR, 0, 0, 0, 0.8, 'body'),
      hb(B.faR, 0, -1.4, 0, 0.7, 'limb'), hb(B.faL, 0, -1.4, 0, 0.8, 'limb'),
      hb(B.shL, 0, -0.7, 0, 0.7, 'limb'), hb(B.shR, 0, -0.7, 0, 0.7, 'limb'),
      hb(B.thL, 0, -1.0, 0, 0.75, 'limb'), hb(B.thR, 0, -1.0, 0, 0.75, 'limb'),
      hb(B.snL, 0, -1.0, 0, 0.65, 'limb'), hb(B.snR, 0, -1.0, 0, 0.65, 'limb'),
    ];
    // muzzles[0] hops between pod tubes during a salvo; [1] = plasma cannon; [2],[3] = pod centres
    this.podMuzzle = new THREE.Object3D(); B.podL.add(this.podMuzzle); this.podMuzzle.position.set(-0.3, 0.26, 0.85);
    this.muzzles = [this.podMuzzle, bone('mzCannon', B.faR, [0, -3.5, 0]), bone('mzPodL', B.podL, [0, 0, 0.85]), bone('mzPodR', B.podR, [0, 0, 0.85])];
    this.eyes = B.eye;
    // tube flash
    this.tubeFlash = new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa040).multiplyScalar(4), toneMapped: false }));
    this.tubeFlash.userData.ownGeom = this.tubeFlash.userData.ownMat = true;
    this.tubeFlash.visible = false; B.podL.add(this.tubeFlash);
    // stomp shock ring (ground, root space; not part of the toppling body)
    this.ring = new THREE.Mesh(new THREE.RingGeometry(0.85, 1, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffa050).multiplyScalar(2), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    this.ring.userData.ownGeom = this.ring.userData.ownMat = true;
    this.ring.rotation.x = -Math.PI / 2; this.ring.position.y = 0.06; this.ring.visible = false;
    this.root.add(this.ring);
    this.lastWind = -10; this.salvoT = -1; this.stompT = -1; this.hatch = 0; this.charge = 0;
    this.jolt = { x: 0, v: 0 }; this.lean = { x: 0, v: 0 }; this.torYaw = 0;
    this.deathDuration = 8.6;
  }

  onAttack() {
    if (this.time - this.lastWind < 0.35 || this.salvoT >= 0) {
      this.salvoT = 0; this.shot = 0; this._placeTube(0);
    } else {
      this.stompT = 0;
    }
  }

  _placeTube(k) {
    const T = TUBES[(k * 7) % TUBES.length];
    const pod = T[0] === 'L' ? this.B.podL : this.B.podR;
    pod.add(this.podMuzzle); this.podMuzzle.position.set(T[1], T[2], 0.85);
    pod.add(this.tubeFlash); this.tubeFlash.position.set(T[1], T[2], 0.9);
  }

  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    if (a.state === 'windup') this.lastWind = t;
    // stomp overrides locomotion for its duration
    let stomp = 0, stompLift = 0, stompSlam = 0;
    if (this.stompT >= 0) {
      this.stompT += dt; const st = this.stompT;
      stompLift = st < 0.42 ? easeOut(st / 0.42) : st < 0.52 ? 1 - easeIn((st - 0.42) / 0.1) : 0;
      stompSlam = st >= 0.52 ? Math.max(0, 1 - (st - 0.52) / 0.8) : 0;
      stomp = st < 1.4 ? 1 : 0;
      if (st >= 0.52 && st - dt < 0.52) { this.onStep?.(2, true); this.jolt.v -= 3.5; this.ringT = 0; }
      if (st > 1.5) this.stompT = -1;
    }
    g.update(dt, stomp || a.state === 'windup' ? 0 : a.speed || 0);
    for (let i = 0; i < 2; i++) if (g.feet[i].landed) { this.onStep?.(i, true); this.jolt.v -= 1.6 * g.w; }
    const w = g.w, ph = g.p * TAU;
    spring(this.jolt, 0, 45, 8, dt);
    // salvo: step the muzzle through the tubes ahead of each shot
    let salvo = 0;
    if (this.salvoT >= 0) {
      this.salvoT += dt;
      const k = Math.floor(this.salvoT / 0.12) + 1;
      if (k !== this.shot) { this.shot = k; this._placeTube(k); this.flashT = 0; }
      salvo = 1;
      if (this.salvoT > 1.25) { this.salvoT = -1; this.tubeFlash.visible = false; }
    }
    if (this.flashT != null) { this.flashT += dt; const f = Math.max(0, 1 - this.flashT / 0.08); this.tubeFlash.visible = f > 0 && salvo > 0; this.tubeFlash.scale.setScalar(0.5 + f); }
    const winding = a.state === 'windup' ? smooth(this.windP) : 0;
    this.hatch = damp(this.hatch, winding > 0 || salvo ? 1 : 0, winding > 0 || salvo ? 8 : 1.5, dt);
    this.charge = damp(this.charge, winding || salvo ? 1 : 0, 4, dt);
    const fl = this.flinchAmt(), stun = a.stunned ? 1 : 0, jit = stun ? noise1(t * 19) * 0.03 : 0;
    // body: heavy bob dropping right after each footfall + jolt spring
    const bob = 0.22 * w * (0.5 + 0.5 * Math.cos(2 * ph - 0.5));
    B.pelvis.position.set(0.22 * w * Math.sin(ph), HIP_Y - bob + this.jolt.x * 0.12 - stompLift * 0.15 - stompSlam * 0.3 * (1 - stompSlam * 0.5), 0);
    B.pelvis.rotation.set(0, 0.08 * w * Math.sin(ph), -0.04 * w * Math.sin(ph) - stompLift * 0.05);
    const aimY = clamp(a.aimYaw || 0, -0.9, 0.9);
    this.torYaw = damp(this.torYaw, aimY, 2.2, dt);
    B.torso.rotation.set(0.06 + 0.03 * w + this.jolt.x * -0.04 - stompLift * 0.12 + stompSlam * 0.12 - fl * 0.1 + Math.sin(t * 1.1) * 0.012 + jit,
      this.torYaw - B.pelvis.rotation.y * 1.4, -B.pelvis.rotation.z * 0.6 + jit);
    B.head.rotation.set(-B.torso.rotation.x * 0.6 + clamp(-(a.aimPitch || 0), -0.3, 0.3) * 0.5, clamp(aimY - this.torYaw, -0.5, 0.5) + Math.sin(t * 0.5) * 0.15 * (1 - this.charge), 0);
    // pods: raise + hatches open + recoil per shot
    const kick = this.flashT != null && salvo ? Math.max(0, 1 - this.flashT / 0.1) : 0;
    for (const n of ['L', 'R']) {
      B['pod' + n].rotation.x = -this.hatch * 0.18 - clamp(a.aimPitch || 0, -0.2, 0.4) * this.hatch * 0.6;
      B['pod' + n].position.z = -0.15 - kick * 0.08;
      B['hatch' + n].rotation.x = -this.hatch * 1.9;
    }
    // arms: cannon arm aims, fist arm swings
    const pitch = clamp(a.aimPitch || 0, -0.5, 0.5);
    const swing = Math.sin(ph) * 0.25 * w;
    B.shR.rotation.set(lerp(-0.15 - swing, -0.25 - pitch * 0.5, this.charge) + jit, 0, -0.18);
    B.faR.rotation.set(lerp(-0.75, -1.42 + pitch * 0.5, this.charge), 0, 0);
    B.shL.rotation.set(-0.1 + swing + stompSlam * -0.4 + fl * 0.3, 0, 0.2 + stompLift * 0.25);
    B.faL.rotation.set(-0.5 - stompLift * 0.5, 0, 0);
    this.inst.setGlow(1 + this.charge * 1.5 + Math.sin(t * 25) * 0.25 * this.charge, 'g_violet');
    this.inst.setGlow(0.5 + this.hatch * 1.5, 'g_dim');
    this.inst.setGlow(stun ? Math.random() * 1.4 : 1, 'g_red');
    this.inst.setGlow(0.85 + 0.25 * Math.sin(t * 3.2) + fl * 0.8, 'g_hot');
    // legs
    const px = B.pelvis.position.x, py = B.pelvis.position.y;
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1, n = i === 0 ? 'L' : 'R', f = g.feet[i];
      let fz = f.z + 0.1, fy = ANK + f.y;
      if (i === 1 && (stompLift || stompSlam)) { fz = lerp(fz, 1.2, Math.max(stompLift, stompSlam > 0 ? 1 : 0)); fy += stompLift * 1.6; }
      const r = ik2(L1, L2, fz, fy - (py - 0.1), true);
      B['th' + n].rotation.set(-r.a1, 0, -px * 0.12 * s + s * 0.02);
      B['sn' + n].rotation.x = -(r.a2 - r.a1);
      B['ft' + n].rotation.x = r.a2 - (f.planted ? 0 : Math.sin(f.swing * Math.PI) * 0.3) - (i === 1 ? stompLift * 0.3 : 0);
    }
    this._ring(dt);
    this.root.updateMatrixWorld(true);
    for (const [sl, rd] of this.pistons) aimPair(sl, rd);
  }

  _ring(dt) {
    if (this.ringT == null) return;
    this.ringT += dt;
    const k = this.ringT / 0.7;
    if (k >= 1) { this.ring.visible = false; this.ringT = null; return; }
    this.ring.visible = true;
    this.ring.position.set(-0.6, 0.06, 2.6);
    this.ring.scale.setScalar(1 + easeOut(k) * 7);
    this.ring.material.opacity = (1 - k) * 0.9;
  }

  onDie() {
    this.setupFall(2.4, _v.copy(this._impulse).multiplyScalar(0.6).add(_w.set(0, 0, 0.8)).normalize());
    this.fire = this.fx('firebig', 70);
    this.smoke = this.fx('smokebig', 50);
    this.embers = this.fx('ember', 120);
    this.stage = 0;
    this.feet0 = [this.gait.feet[0].z + 0.1, this.gait.feet[1].z + 0.1];
    this.py0 = this.B.pelvis.position.y;
    this.tubeFlash.visible = false; this.ring.visible = false;
  }

  _emitAt(sys, obj, n, opts, x = 0, y = 0, z = 0) {
    const p = this.localPos(obj, _v, x, y, z);
    sys.emit(p.x, Math.max(0.2, p.y), p.z, n, opts);
  }

  deathUpdate(dt, t) {
    const B = this.B;
    // stage 1 (0-1.3): core overload, shudder
    const shud = t < 1.3 ? noise1(t * 30) * 0.04 : 0;
    B.torso.rotation.z = damp(B.torso.rotation.z, shud, 20, dt);
    if (t < 1.3) {
      this.inst.setGlow(1.5 + Math.random() * 2.5, 'g_hot');
      if (Math.random() < dt * 20) this._emitAt(this.embers, B.torso, 4, { spread: 3, up: 3, life: 0.8, color: [1, 0.7, 0.3] }, 0, 1.9, 1.4);
    }
    // stage 2 (1.3-2.5): knees buckle — pelvis drops while feet stay planted
    const kneel = easeIn(clamp((t - 1.3) / 1.0, 0, 1));
    const py = lerp(this.py0, 2.15, kneel);
    B.pelvis.position.y = py;
    for (let i = 0; i < 2; i++) {
      const n = i === 0 ? 'L' : 'R';
      const r = ik2(L1, L2, this.feet0[i] - kneel * 0.4, ANK - (py - 0.1), true);
      B['th' + n].rotation.x = -r.a1; B['sn' + n].rotation.x = -(r.a2 - r.a1); B['ft' + n].rotation.x = r.a2;
    }
    B.shR.rotation.x = damp(B.shR.rotation.x, 0.2, 2, dt); B.faR.rotation.x = damp(B.faR.rotation.x, -0.2, 2, dt);
    B.shL.rotation.x = damp(B.shL.rotation.x, 0.1, 2, dt); B.faL.rotation.x = damp(B.faL.rotation.x, -0.1, 2, dt);
    B.head.rotation.x = damp(B.head.rotation.x, t > 1.3 ? 0.45 : 0, 2, dt);
    for (const n of ['L', 'R']) B['hatch' + n].rotation.x = damp(B['hatch' + n].rotation.x, -0.6, 2, dt);
    if (this.stage === 0 && t >= 2.3) {
      this.stage = 1; this.onStep?.(3, true);
      const fd = this._fallDir;
      this.wreck.add(B.podL, _v.set(fd.x * 2 + 3, 6, fd.z * 2), _w.set(2, 1, 3), 0.6, { bounce: 0.25 });
      this._emitAt(this.smoke, B.pelvis, 12, { spread: 3, up: 1.5, life: 3, color: [0.3, 0.28, 0.26], jitter: 2 }, 0, -2, 0);
      this._emitAt(this.embers, B.torso, 40, { spread: 5, up: 6, life: 1.2 }, 1.5, 3.5, 0);
    }
    // stage 3 (2.5-4.1): torso topples
    const T0 = 2.5, T1 = 4.0;
    let ang = 0;
    if (t > T0) ang = t < T1 ? easeIn((t - T0) / (T1 - T0)) * 1.2 : 1.2 + Math.sin(Math.min(1, (t - T1) / 0.4) * Math.PI) * 0.05 * Math.exp(-(t - T1) * 3);
    B.torso.rotation.x = damp(B.torso.rotation.x, t > T0 ? 0.35 : 0.12, 2, dt);
    const sink = t > 7.2 ? (t - 7.2) * 1.6 : 0;
    this.topple(this._fallAxis, ang, this._pivot, sink + (t > T0 ? Math.min(0.6, (t - T0) * 0.4) : 0));
    if (this.stage === 1 && t >= T1) {
      this.stage = 2; this.onStep?.(4, true);
      const fd = this._fallDir;
      this.wreck.add(B.faR, _v.set(fd.x * 4 - 2, 4, fd.z * 4), _w.set(1.5, 2, 3), 0.5, { bounce: 0.2 });
      this.wreck.add(B.head, _v.set(fd.x * 6, 5, fd.z * 6), _w.set(5, 3, 2), 0.45, { bounce: 0.35 });
      this._emitAt(this.embers, B.torso, 80, { spread: 7, up: 7, life: 1.5 }, 0, 2, 0);
      this._emitAt(this.smoke, B.torso, 16, { spread: 4, up: 2, life: 3.5, color: [0.25, 0.23, 0.22], jitter: 3 }, 0, 2, 0);
    }
    // stage 4: burning wreck
    if (t > T1 - 0.3 && t < 7.6) {
      if (Math.random() < dt * 22) this._emitAt(this.fire, B.torso, 1, { spread: 0.6, up: 1.6, life: 0.9, color: [1, 0.45, 0.12], jitter: 1.5 }, 0, 1.9, 0.6);
      if (Math.random() < dt * 14) this._emitAt(this.fire, B.torso, 1, { spread: 0.5, up: 1.4, life: 0.8, color: [1, 0.4, 0.1], jitter: 1.2 }, 0, 2.4, -1.6);
      if (Math.random() < dt * 10) this._emitAt(this.smoke, B.torso, 1, { spread: 0.6, up: 2.5, life: 3.2, color: [0.17, 0.16, 0.15], jitter: 1.5 }, 0, 2, -0.5);
      if (Math.random() < dt * 12) this._emitAt(this.embers, B.torso, 3, { spread: 2, up: 4, life: 1 }, 0, 2, 0);
    }
    if (t >= 1.3) this.inst.setGlow(t < T1 ? 2.5 - (t - 1.3) * 0.4 : Math.max(0.15, 1.4 - (t - T1) * 0.4), 'g_hot');
    this.inst.setGlow(t < 1.6 ? (Math.random() < 0.5 ? 0.1 : 1.6) : Math.max(0, 1 - (t - 1.6)), 'g_red');
    this.inst.setGlow(Math.max(0, 1 - t * 0.4), 'g_violet');
    this.inst.setGlow(Math.max(0, 1 - t * 0.4), 'g_orange');
    this.inst.setScorch(clamp((t - 2) * 0.25, 0, 0.65));
    if (sink) for (const it of this.wreck.items) it.obj.position.y -= dt * 1.6;
    this.root.updateMatrixWorld(true);
    aimPair(this.pistons[2][0], this.pistons[2][1]); aimPair(this.pistons[3][0], this.pistons[3][1]);
    if (t > this.deathDuration) this.deathDone = true;
  }
}
