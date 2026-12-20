// "Ripper" mini-boss: 3.2 m raptor-legged blade mech in bone-white / gunmetal with rust-red trim. Digitigrade
// legs (thigh -> shin -> long metatarsus with clawed toes) under a forward-leaning torso counterbalanced by a
// three-segment bladed tail. Two long scythe arms with hot edges (dull in phase 0, red-hot in phase 1), narrow
// wedge head with a red optic slit. Weak spot 'core' = the glowing spine reactor that rises between the
// shoulder blades (above the shoulder line, so it is visible from ahead / above).
// Moves: leap (anim.mode 'leap'), charge (tele crouch + scythes back, act sprint), slam (= scythe spin: torso
// and arms whirl two full turns), intro (rise + spread), stagger (recoil + sparks). attack() = lunging slash.
import * as THREE from 'three';
import { G, Parts, bone, hb, Gait, ik2, OneShot, clamp, lerp, smooth, damp, spring, easeOut, bump, noise1, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { PhaseDebris, applyPhases, refuseAutoLimbs } from './minis_kit.js';

const C = { bone: 0xc9c2b2, boneDk: 0x9a9384, gun: 0x3a3e44, steel: 0x5a5f66, dark: 0x202226, rust: 0x8a2a1c, bare: 0xa8acb0, black: 0x121315 };
const HIP_Y = 1.45, L1 = 0.7, L2 = 0.75, ANK_Y = 0.6, MZ = 0.22, ANG_M = Math.atan2(MZ, ANK_Y - 0.08), LM = Math.hypot(MZ, ANK_Y - 0.08);
const LR = ['L', 'R'];
const HIP_X = 0.4, UA = 0.62, FA = 0.55;

/** Scythe blade in (z, y) with thickness along x: spine continues down local -Y, curving toward -Z. */
function bladeShape(len, curve, w0, back = 0.05) {
  const outer = [], inner = [];
  for (let i = 0; i <= 12; i++) {
    const s = i / 12, y = -len * s, z = -curve * s * s;
    const w = w0 * Math.pow(1 - s, 0.8) + 0.01;
    outer.push([z + back * (1 - s), y]); inner.push([z - w, y]);
  }
  return { pts: [...outer, ...inner.reverse()], edge: inner.reverse().map(([z, y]) => [0, y, z]) };
}

function buildRipper() {
  const root = new THREE.Group();
  const pelvis = bone('pelvis', root, [0, HIP_Y, 0]);
  {
    const P = new Parts(0.6);
    P.add('paint', G.taper(0.62, 0.5, 0.42, 0.72, 0.56), { p: [0, 0.02, -0.05], c: C.bone, flat: true });
    P.add('metal', G.box(0.86, 0.22, 0.42, 0.06), { p: [0, -0.06, 0], c: C.gun });
    P.pair('metal', () => G.cyl(0.2, 0.2, 0.18, 16), { p: [HIP_X, -0.05, 0], r: [0, 0, Math.PI / 2], c: C.steel });
    P.pair('metal', () => G.bolts(0.15, 8, 0.022, 0.03), { p: [HIP_X + 0.1, -0.05, 0], r: [0, 0, Math.PI / 2], c: C.bare });
    P.add('metal', G.box(0.3, 0.3, 0.4, 0.05), { p: [0, 0.02, -0.42], c: C.dark });
    P.add('paint', G.box(0.66, 0.05, 0.5, 0.02), { p: [0, 0.25, -0.05], c: C.rust });
    P.pair('dark', () => G.hose([[0.18, 0.2, 0.15], [0.3, 0.05, 0.25], [0.36, -0.12, 0.12]], 0.035, 6), { c: C.black });
    P.build(pelvis);
  }
  // legs
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const th = bone('th' + n, pelvis, [s * HIP_X, -0.05, 0]);
    {
      const P = new Parts(0.6);
      P.add('paint', G.taper(0.2, 0.3, L1 * 0.85, 0.24, 0.36), { p: [s * 0.04, -L1 * 0.45, 0.02], c: C.bone, flat: true });
      P.add('paint', G.plate(0.3, 0.42, 0.05, 0.08), { p: [s * 0.16, -0.32, 0.04], r: [0, s * Math.PI / 2, 0], c: C.rust });
      P.add('metal', G.cyl(0.13, 0.13, 0.3, 14), { p: [0, -L1, 0], r: [0, 0, Math.PI / 2], c: C.steel });
      P.add('metal', G.cyl(0.05, 0.05, L1 * 0.8, 8), { p: [-s * 0.13, -L1 * 0.5, -0.12], c: C.bare });
      P.build(th);
    }
    const sn = bone('sn' + n, th, [0, -L1, 0]);
    {
      const P = new Parts(0.6);
      P.add('metal', G.taper(0.16, 0.12, L2, 0.2, 0.14), { p: [0, -L2 / 2, -0.02], c: C.gun, flat: true });
      P.add('metal', G.box(0.06, L2 * 0.7, 0.08, 0.02), { p: [0, -L2 * 0.45, -0.13], c: C.bare });
      P.add('metal', G.cyl(0.1, 0.1, 0.24, 12), { p: [0, -L2, 0], r: [0, 0, Math.PI / 2], c: C.steel });
      P.add('dark', G.hose([[s * 0.09, -0.05, 0.05], [s * 0.12, -L2 * 0.5, 0.1], [s * 0.08, -L2 + 0.05, 0.05]], 0.025, 6), { c: C.black });
      P.build(sn);
    }
    const mt = bone('mt' + n, sn, [0, -L2, 0]);
    {
      const P = new Parts(0.6);
      P.add('metal', G.taper(0.09, 0.12, LM, 0.12, 0.16), { p: [0, -LM / 2, 0], c: C.steel, flat: true });
      P.add('metal', G.box(0.18, 0.12, 0.14, 0.03), { p: [0, -0.06, 0], c: C.dark });
      // toes (flat in world when the metatarsus sits at its rest angle): three forward claws + dew claw
      const toe = { p: [0, -LM, 0], r: [ANG_M, 0, 0] };
      const T = new THREE.Group(); T.position.set(...toe.p); T.rotation.set(...toe.r); T.updateMatrix();
      const tp = (x, y, z) => new THREE.Vector3(x, y, z).applyMatrix4(T.matrix).toArray();
      P.add('metal', G.box(0.26, 0.1, 0.22, 0.04), { p: tp(0, 0, 0.02), r: toe.r, c: C.gun });
      for (const x of [-0.1, 0, 0.1]) {
        P.add('metal', G.box(0.06, 0.07, 0.3, 0.02), { p: tp(x, -0.02, 0.24), r: [ANG_M + 0.08, x * 1.5, 0], c: C.gun });
        P.add('metal', G.cone(0.035, 0.16, 6), { p: tp(x * 1.15, -0.05, 0.44), r: [ANG_M + Math.PI / 2 + 0.4, 0, 0], c: C.bare });
      }
      P.add('metal', G.cone(0.03, 0.16, 6), { p: tp(0, 0.02, -0.16), r: [ANG_M - Math.PI / 2 - 0.5, 0, 0], c: C.bare });
      P.build(mt);
    }
  }
  // tail (3 segments, bladed tip)
  const t1 = bone('tail1', pelvis, [0, 0.05, -0.55]);
  {
    const P = new Parts(0.6);
    P.add('paint', G.taper(0.26, 0.34, 0.72, 0.22, 0.3), { p: [0, 0, -0.34], r: [-Math.PI / 2, 0, 0], c: C.bone, flat: true });
    P.add('metal', G.cyl(0.13, 0.13, 0.36, 12), { r: [0, 0, Math.PI / 2], c: C.steel });
    for (let i = 0; i < 3; i++) P.add('metal', G.box(0.06, 0.1, 0.14, 0.02), { p: [0, 0.18, -0.15 - i * 0.2], r: [0.3, 0, 0], c: C.gun });
    P.add('paint', G.box(0.28, 0.04, 0.5, 0.01), { p: [0, 0.15, -0.38], c: C.rust });
    P.build(t1);
  }
  const t2 = bone('tail2', t1, [0, 0, -0.72]);
  {
    const P = new Parts(0.6);
    P.add('metal', G.taper(0.16, 0.24, 0.66, 0.14, 0.2), { p: [0, 0, -0.32], r: [-Math.PI / 2, 0, 0], c: C.gun, flat: true });
    P.add('metal', G.cyl(0.09, 0.09, 0.26, 10), { r: [0, 0, Math.PI / 2], c: C.steel });
    for (let i = 0; i < 3; i++) P.add('metal', G.box(0.04, 0.08, 0.1, 0.02), { p: [0, 0.12, -0.12 - i * 0.18], r: [0.3, 0, 0], c: C.bare });
    P.build(t2);
  }
  const t3 = bone('tail3', t2, [0, 0, -0.64]);
  {
    const P = new Parts(0.6);
    P.add('metal', G.taper(0.08, 0.14, 0.42, 0.08, 0.12), { p: [0, 0, -0.2], r: [-Math.PI / 2, 0, 0], c: C.steel, flat: true });
    // vertical double-edged tail blade (plane YZ)
    const leaf = [];
    for (let i = 0; i <= 10; i++) { const s = i / 10; leaf.push([-0.25 - s * 0.95, 0.05 + Math.sin(s * Math.PI) * 0.18 * (1 - s * 0.3)]); }
    for (let i = 10; i >= 0; i--) { const s = i / 10; leaf.push([-0.25 - s * 0.95, -0.05 - Math.sin(s * Math.PI) * 0.12]); }
    P.add('metal', G.extrude(leaf, 0.04, 0.01, 1), { r: [0, -Math.PI / 2, 0], c: C.bare });
    P.add('metal', G.box(0.1, 0.16, 0.12, 0.03), { p: [0, 0, -0.26], c: C.dark });
    P.build(t3);
    const E = new Parts(1);
    const top = [], bot = [];
    for (let i = 1; i <= 10; i++) { const s = i / 10; top.push([0, 0.05 + Math.sin(s * Math.PI) * 0.18 * (1 - s * 0.3), -0.25 - s * 0.95]); bot.push([0, -0.05 - Math.sin(s * Math.PI) * 0.12, -0.25 - s * 0.95]); }
    E.add('g_hot', G.tube(top, 0.014, 16, 4));
    E.add('g_hot', G.tube(bot, 0.012, 16, 4));
    E.build(t3);
  }
  // torso (built upright, leaned forward at runtime)
  const torso = bone('torso', pelvis, [0, 0.16, 0.08]);
  torso.rotation.order = 'YXZ';
  {
    const P = new Parts(0.6);
    // spine column + rib cage
    P.add('metal', G.box(0.3, 1.0, 0.3, 0.06), { p: [0, 0.5, -0.12], c: C.gun });
    P.add('paint', G.taper(0.78, 0.5, 0.62, 0.5, 0.42), { p: [0, 0.72, 0.02], c: C.bone, flat: true });
    P.add('metal', G.box(0.42, 0.34, 0.38, 0.06), { p: [0, 0.26, 0.04], c: C.dark });
    for (let i = 0; i < 4; i++) P.pair('metal', () => G.torus(0.3, 0.025, 4, 12, Math.PI * 0.55), { p: [0, 0.32 + i * 0.1, 0.04], r: [Math.PI / 2, 0, -0.2], s: [1, 1, 0.8], c: C.steel });
    // shoulder yoke
    P.add('metal', G.box(1.12, 0.2, 0.36, 0.06), { p: [0, 1.0, 0.02], c: C.gun });
    P.pair('metal', () => G.cyl(0.17, 0.17, 0.2, 14), { p: [0.56, 0.96, 0.1], r: [0, 0, Math.PI / 2], c: C.steel });
    P.pair('paint', () => G.plate(0.36, 0.3, 0.05, 0.08), { p: [0.36, 0.86, 0.3], r: [-0.25, 0.4, 0], c: C.rust });
    // dorsal reactor cradle (core rises out of it between the shoulder blades)
    P.add('metal', G.box(0.46, 0.18, 0.42, 0.05), { p: [0, 1.12, -0.24], c: C.dark });
    P.pair('metal', () => G.box(0.08, 0.52, 0.1, 0.03), { p: [0.2, 1.32, -0.24], r: [0, 0, 0.12], c: C.steel });
    P.pair('metal', () => G.box(0.06, 0.06, 0.4, 0.02), { p: [0.21, 1.56, -0.24], c: C.bare });
    for (let i = 0; i < 3; i++) P.add('metal', G.torus(0.17, 0.022, 4, 16), { p: [0, 1.24 + i * 0.13, -0.24], r: [Math.PI / 2, 0, 0], c: C.bare });
    P.add('metal', G.cyl(0.12, 0.16, 0.08, 12), { p: [0, 1.66, -0.24], c: C.gun });
    P.add('metal', G.cone(0.06, 0.18, 8), { p: [0, 1.78, -0.24], c: C.steel });
    // neck + cables
    P.add('metal', G.cyl(0.1, 0.13, 0.36, 10), { p: [0, 1.06, 0.3], r: [1.1, 0, 0], c: C.steel });
    P.pair('dark', () => G.hose([[0.12, 0.6, -0.26], [0.2, 0.95, -0.32], [0.1, 1.15, -0.32]], 0.03, 6), { c: C.black });
    P.pair('dark', () => G.hose([[0.14, 1.0, 0.18], [0.2, 0.7, 0.3], [0.16, 0.42, 0.24]], 0.028, 6), { c: C.black });
    P.decal(15, 0.24, 0.24, { p: [0.33, 0.86, 0.33], r: [-0.25, 0.4, 0] });
    P.decal(4, 0.26, 0.26, { p: [0, 0.6, -0.282], r: [0, Math.PI, 0] });
    P.build(torso);
    const E = new Parts(1);
    E.add('g_orange', G.capsule(0.12, 0.34, 4, 12), { p: [0, 1.38, -0.24] });
    // internals behind the chest plate (exposed when it breaks off)
    E.add('g_orange', G.box(0.34, 0.28, 0.06, 0.02), { p: [0, 0.7, 0.24] });
    E.add('g_orange', G.box(0.08, 0.4, 0.06, 0.02), { p: [0.14, 0.4, 0.2] });
    E.build(torso);
  }
  // breakable armour: chest plate + left pauldron
  const chest = bone('chestPlate', torso, [0, 0.72, 0.27]);
  {
    const P = new Parts(0.6);
    P.add('paint', G.plate(0.62, 0.5, 0.08, 0.12), { r: [-0.12, 0, 0], c: C.bone });
    P.add('paint', G.box(0.5, 0.06, 0.06, 0.02), { p: [0, 0.12, 0.05], c: C.rust });
    P.add('paint', G.box(0.1, 0.32, 0.05, 0.02), { p: [0.18, -0.05, 0.05], r: [0, 0, 0.35], c: C.boneDk });
    P.build(chest);
  }
  const paul = bone('pauldron', torso, [0.56, 1.1, 0.05]);
  {
    const P = new Parts(0.6);
    P.add('paint', G.sphere(0.27, 14, 8, 0, TAU, 0, Math.PI / 2), { s: [1, 0.7, 1.15], r: [0, 0, -0.4], c: C.bone });
    P.add('paint', G.box(0.06, 0.06, 0.5, 0.02), { p: [0.06, 0.15, 0], r: [0, 0, -0.4], c: C.rust });
    P.build(paul);
  }
  // head: narrow wedge with a red optic slit
  const head = bone('head', torso, [0, 1.18, 0.42]);
  {
    const P = new Parts(0.6);
    P.add('paint', G.extrude([[-0.18, -0.12], [0.36, -0.06], [0.56, 0.0], [0.3, 0.1], [-0.18, 0.16]], 0.26, 0.04, 2), { r: [0, -Math.PI / 2, 0], c: C.bone });
    P.add('metal', G.box(0.2, 0.12, 0.42, 0.03), { p: [0, -0.13, 0.08], c: C.gun });
    P.add('metal', G.box(0.04, 0.12, 0.5, 0.01), { p: [0, 0.17, 0.05], c: C.rust });
    P.pair('metal', () => G.cyl(0.012, 0.012, 0.4, 5), { p: [0.1, 0.22, -0.2], r: [-1.1, 0, 0], c: C.bare });
    P.add('metal', G.box(0.04, 0.08, 0.06, 0.01), { p: [0, -0.16, 0.36], c: C.bare });
    P.build(head);
    const E = new Parts(1);
    E.add('g_red', G.box(0.28, 0.04, 0.16, 0.01), { p: [0, 0.02, 0.32], r: [-0.18, 0, 0] });
    E.add('g_red', G.sphere(0.035, 8, 6), { p: [0, 0.03, 0.42] });
    E.build(head);
  }
  bone('eye', head, [0, 0.03, 0.45]);
  // scythe arms
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const sh = bone('sh' + n, torso, [s * 0.66, 0.96, 0.1]);
    {
      const P = new Parts(0.6);
      P.add('metal', G.taper(0.14, 0.18, UA, 0.16, 0.2), { p: [0, -UA / 2, 0], c: C.gun, flat: true });
      P.add('metal', G.cyl(0.12, 0.12, 0.22, 12), { p: [0, -UA, 0], r: [0, 0, Math.PI / 2], c: C.steel });
      P.add('metal', G.cyl(0.045, 0.045, UA * 0.75, 8), { p: [0, -UA * 0.5, -0.12], c: C.bare });
      P.add('dark', G.hose([[0, -0.05, 0.1], [s * 0.05, -UA * 0.5, 0.14], [0, -UA + 0.05, 0.08]], 0.025, 6), { c: C.black });
      P.build(sh);
    }
    const fa = bone('fa' + n, sh, [0, -UA, 0]);
    {
      const P = new Parts(0.6);
      P.add('paint', G.taper(0.16, 0.2, FA, 0.2, 0.24), { p: [0, -FA / 2, 0], c: C.bone, flat: true });
      P.add('paint', G.box(0.2, 0.06, 0.22, 0.02), { p: [0, -FA * 0.3, 0.02], c: C.rust });
      P.add('metal', G.box(0.18, 0.16, 0.2, 0.04), { p: [0, -FA, 0], c: C.dark });
      const bl = bladeShape(1.5, 1.05, 0.26);
      P.add('metal', G.extrude(bl.pts, 0.05, 0.012, 1), { p: [0, -FA + 0.02, 0.02], r: [0, -Math.PI / 2, 0], c: C.bare });
      P.add('metal', G.extrude(bladeShape(1.3, 0.8, 0.06, 0.03).pts, 0.08, 0.015, 1), { p: [0, -FA + 0.02, 0.06], r: [0, -Math.PI / 2, 0], c: C.gun });
      P.add('metal', G.cone(0.04, 0.22, 6), { p: [0, -0.02, -0.12], r: [-2.5, 0, 0], c: C.bare });
      P.build(fa);
      const E = new Parts(1);
      // glowing cutting edge: a band along the concave edge, slightly thicker than the blade so it shows on both faces
      const band = [...bl.edge.map(([, y, z]) => [z + 0.002, y]), ...bl.edge.slice().reverse().map(([, y, z], i, arr) => [z + 0.05 * (1 - (arr.length - 1 - i) / (arr.length - 1)) + 0.012, y])];
      E.add('g_hot', G.extrude(band, 0.058, 0, 1), { p: [0, -FA + 0.02, 0.02], r: [0, -Math.PI / 2, 0] });
      E.build(fa);
    }
  }
  return root;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class RipperRig extends HeavyRig {
  constructor() {
    super('ripper', buildRipper);
    const B = this.B;
    B.torso.rotation.order = 'YXZ';
    this.hitboxes = [
      hb(B.torso, 0, 1.4, -0.24, 0.3, 'core'),
      hb(B.head, 0, 0, 0.18, 0.24, 'head'),
      hb(B.torso, 0, 0.7, 0.02, 0.46, 'body'),
      hb(B.torso, 0, 0.98, 0.04, 0.44, 'body'),
      hb(B.torso, 0, 0.3, 0.02, 0.36, 'body'),
      hb(B.pelvis, 0, 0, -0.05, 0.44, 'body'),
      hb(B.tail1, 0, 0, -0.38, 0.26, 'limb'), hb(B.tail2, 0, 0, -0.32, 0.2, 'limb'), hb(B.tail3, 0, 0.02, -0.75, 0.28, 'limb'),
    ];
    for (const n of ['L', 'R']) {
      this.hitboxes.push(hb(B['th' + n], 0, -L1 * 0.45, 0, 0.24, 'limb'), hb(B['sn' + n], 0, -L2 * 0.5, 0, 0.18, 'limb'), hb(B['mt' + n], 0, -LM * 0.6, 0.05, 0.17, 'limb'));
      this.hitboxes.push(hb(B['sh' + n], 0, -UA * 0.5, 0, 0.18, 'limb'), hb(B['fa' + n], 0, -FA * 0.5, 0, 0.18, 'limb'));
      this.hitboxes.push(hb(B['fa' + n], 0, -FA - 0.6, -0.15, 0.24, 'limb'), hb(B['fa' + n], 0, -FA - 1.15, -0.62, 0.22, 'limb'));
    }
    refuseAutoLimbs(this);
    this.muzzles = [B.eye];
    this.eyes = B.eye;
    this.gait = new Gait({ stride: 1.3, strideK: 0.26, maxStride: 3.4, duty: 0.6, lift: 0.34, offsets: [0, 0.5] });
    this.lunge = new OneShot(0.62);
    this.debris = new PhaseDebris(this);
    this.phase = 0;
    this.jolt = { x: 0, v: 0 };
    this.tailS = { x: 0, v: 0 };
    this.spd = 0; this.lean = 0.45; this.heat = 0.3; this.crouch = 0; this.spinYaw = 0;
    this.deathDuration = 3.8;
    this.sparks = null;
    this._feetO = [null, null]; this._feetV = [[0, 0], [0, 0]];
  }

  setPhase(i) {
    applyPhases(this, i, (k) => {
      if (k !== 1) return;
      const B = this.B;
      this.debris.breakOff(B.chestPlate, _v.set(0.6, 3.5, 3.2), _w.set(4, 1, 2), 0.25);
      this.debris.breakOff(B.pauldron, _v.set(3.2, 4.2, 0.5), _w.set(2, 5, 3), 0.2);
      this.sparks ||= this.fx('spark', 60);
      this.sparkT = 0;
    });
  }

  onAttack() { this.lunge.start(); }

  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    this.debris.update(dt);
    const mode = a.mode || '', mT = clamp(a.modeT || 0, 0, 1);
    const move = a.move || '', st = a.moveStage || '', mt = clamp(a.moveT || 0, 0, 1);
    const stun = a.stunned || a.state === 'stunned' ? 1 : 0;
    const fl = this.flinchAmt();
    const leaping = mode === 'leap';
    const chargeTele = move === 'charge' && st === 'tele' ? smooth(mt / 0.6) : 0;
    const chargeAct = move === 'charge' && st === 'act' ? 1 : 0;
    const spinTele = move === 'slam' && st === 'tele' ? smooth(mt) : 0;
    const spinAct = move === 'slam' && st === 'act';
    const intro = move === 'intro' ? mt : -1;
    const stag = move === 'stagger' ? bump(mt, 0, 1) : 0;
    let sp = a.moving || chargeAct ? a.speed || 0 : 0;
    if (chargeAct) sp = Math.max(sp, 9);
    if (leaping || chargeTele || spinTele || spinAct || intro >= 0) sp = 0;
    this.spd = damp(this.spd, sp, 6, dt);
    g.duty = lerp(0.62, 0.36, clamp(this.spd / 8, 0, 1));
    g.lift = lerp(0.3, 0.5, clamp(this.spd / 8, 0, 1));
    g.update(dt, this.spd);
    const run = clamp(this.spd / 8, 0, 1), w = g.w;
    for (let i = 0; i < 2; i++) if (g.feet[i].landed) { this.onStep?.(i, false); this.jolt.v -= 0.6 + run * 0.8; }
    spring(this.jolt, 0, 120, 14, dt);
    // ---- pose targets
    const ph = g.p * TAU;
    let py = HIP_Y - 0.08 * w - run * 0.06 + Math.abs(Math.sin(ph)) * 0.07 * w + this.jolt.x * 0.05 + Math.sin(t * 1.6) * 0.015 * (1 - w);
    let pz = 0, lean = 0.6 + run * 0.3, yaw = 0, roll = Math.sin(ph) * 0.05 * w;
    // arms: shoulder pitch (neg = forward), spread (z, outward), elbow pitch
    let shX = -0.45 + Math.sin(ph) * 0.15 * w, shZ = 0.18, elX = -1.75;
    let shXR = -0.45 - Math.sin(ph) * 0.15 * w, elXR = -1.75;
    let headP = 0, tailLift = 0.22 + run * 0.1, tailCurl = 0;
    const feetO = this._feetO; feetO[0] = feetO[1] = null;
    // run: arms tucked back like a sprinter's
    shX = lerp(shX, 0.15, run); shXR = lerp(shXR, 0.15, run); elX = lerp(elX, -2.55, run); elXR = lerp(elXR, -2.55, run);
    // windup (lunge prep): crouch, scythes raised high
    const wu = smooth(this.windP);
    if (wu > 0) { py -= wu * 0.2; lean += wu * 0.15; shX = lerp(shX, -2.4, wu); shXR = lerp(shXR, -2.4, wu); elX = lerp(elX, -0.6, wu); elXR = lerp(elXR, -0.6, wu); tailLift += wu * 0.3; }
    const lk = this.lunge.tick(dt);
    if (lk >= 0) {
      const coil = smooth(lk / 0.22) * (1 - smooth((lk - 0.22) / 0.12));
      const strike = lk < 0.22 ? 0 : lk < 0.4 ? easeOut((lk - 0.22) / 0.18) : 1 - smooth((lk - 0.5) / 0.5);
      py -= coil * 0.15 + strike * 0.12; pz += strike * 0.5; lean += strike * 0.35 - coil * 0.1;
      shX = lerp(lerp(shX, -2.5, coil), -0.9, strike); shXR = lerp(lerp(shXR, -2.5, coil), -1.1, strike);
      elX = lerp(lerp(elX, -0.5, coil), -0.2, strike); elXR = lerp(lerp(elXR, -0.5, coil), -0.35, strike);
      shZ = lerp(shZ, 0.05, strike); tailLift += strike * 0.35;
      if (lk > 0.22 && lk - dt <= 0.22) this.jolt.v += 1.5;
    }
    // charge: tele = low crouch, scythes swept back; act = flat-out sprint, head down
    if (chargeTele) {
      py -= chargeTele * 0.42; lean += chargeTele * 0.35; shX = lerp(shX, 1.2, chargeTele); shXR = lerp(shXR, 1.2, chargeTele);
      elX = lerp(elX, -0.3, chargeTele); elXR = lerp(elXR, -0.3, chargeTele); shZ = lerp(shZ, 0.4, chargeTele); tailLift += chargeTele * 0.3; headP = -0.3 * chargeTele;
      roll += noise1(t * 30) * 0.01 * chargeTele;
    }
    if (chargeAct) { lean += 0.2; shX = 1.3; shXR = 1.3; elX = -0.5; elXR = -0.5; shZ = 0.35; headP = -0.35; tailLift += 0.2; }
    // scythe spin: tele winds the torso back, arms spread; act = two full turns
    if (spinTele || spinAct) {
      const k = spinAct ? 1 : spinTele;
      py -= 0.22 * k; lean = lerp(lean, 0.1, k);
      shX = lerp(shX, -1.4, k); shXR = lerp(shXR, -1.4, k); shZ = lerp(shZ, 1.25, k); elX = lerp(elX, -0.15, k); elXR = lerp(elXR, -0.15, k);
      yaw = spinAct ? lerp(-1.1, TAU * 2, smooth(mt)) : -1.1 * spinTele;
      tailCurl = -yaw * 0.12; headP = 0.1;
    }
    // leap: push-off, tuck legs + scythes forward, reach for landing
    if (leaping) {
      const rel = smooth(mT / 0.14), tuck = smooth((mT - 0.12) / 0.25) * (1 - smooth((mT - 0.62) / 0.28)), reach = smooth((mT - 0.62) / 0.3);
      py = lerp(HIP_Y - 0.35, HIP_Y, rel); lean = lerp(0.6, 0.85, tuck) - reach * 0.2;
      shX = lerp(-1.0, -2.1, tuck); shXR = shX; elX = lerp(-0.4, -0.9, tuck) + reach * 0.5; elXR = elX; shZ = 0.25;
      tailLift = 0.1 + tuck * 0.25 - reach * 0.2; headP = -0.2 * tuck;
      for (let i = 0; i < 2; i++) {
        let dz = lerp(0.0, -0.45, rel), dy = -(HIP_Y - 0.05 - ANK_Y);
        dz = lerp(dz, 0.55, tuck); dy = lerp(dy, -0.32, tuck);
        dz = lerp(dz, 0.12 + i * 0.08, reach); dy = lerp(dy, -0.88, reach);
        feetO[i] = this._feetV[i]; feetO[i][0] = dz; feetO[i][1] = dy;
      }
    }
    // intro: rise from a crouch, scythes spread wide, head thrown back
    if (intro >= 0) {
      const rise = smooth(intro / 0.45), spread = bump(intro, 0.35, 1.0);
      py -= (1 - rise) * 0.5; lean = lerp(1.0, 0.2, rise) + (intro > 0.9 ? (intro - 0.9) * 2 : 0);
      shX = lerp(-0.2, -1.6, spread); shXR = shX; shZ = lerp(0.1, 1.2, spread); elX = lerp(-2.0, -0.3, spread); elXR = elX;
      headP = 0.5 * spread + noise1(t * 25) * 0.04 * spread; tailLift = 0.5 * spread;
    }
    if (stag) { lean -= stag * 0.45; py -= stag * 0.15; shZ += stag * 0.6; shX += stag * 0.8; shXR += stag * 0.5; headP += stag * 0.4; roll += noise1(t * 22) * 0.1 * stag; if (Math.random() < dt * 30 * stag) this._spark(4); }
    if (stun) { py -= 0.12; lean += 0.12 + noise1(t * 9) * 0.05; shX += 0.5 + noise1(t * 13) * 0.2; shXR += 0.4 + noise1(t * 11) * 0.2; headP += noise1(t * 17) * 0.25; }
    lean -= fl * 0.18 * this.flinchDir.z * -1; roll += fl * 0.1 * this.flinchDir.x;
    // ---- apply
    this.lean = damp(this.lean, lean, 10, dt);
    this.crouch = py;
    B.pelvis.position.set(0, py, pz);
    B.pelvis.rotation.set(-run * 0.08 + Math.sin(ph * 2) * 0.03 * w, Math.sin(ph) * 0.08 * w, roll);
    const aimY = clamp(a.aimYaw || 0, -0.8, 0.8);
    if (spinAct || spinTele) this.spinYaw = yaw;
    else { this.spinYaw = Math.atan2(Math.sin(this.spinYaw), Math.cos(this.spinYaw)); this.spinYaw = damp(this.spinYaw, aimY * 0.6, 8, dt); }
    B.torso.rotation.set(this.lean - B.pelvis.rotation.x + this.jolt.x * -0.08, this.spinYaw - B.pelvis.rotation.y * 1.3, -roll * 0.6);
    B.head.rotation.set(-this.lean * 0.75 + headP + clamp(-(a.aimPitch || 0), -0.4, 0.4) * 0.6, clamp(aimY - this.spinYaw, -0.6, 0.6) * 0.6 + Math.sin(t * 0.7) * 0.2 * (1 - w) * (spinAct ? 0 : 1), 0);
    const shake = spinAct ? noise1(t * 30) * 0.05 : 0;
    B.shL.rotation.set(shX + shake, 0, shZ); B.faL.rotation.set(elX, 0, 0.1);
    B.shR.rotation.set(shXR - shake, 0, -shZ); B.faR.rotation.set(elXR, 0, -0.1);
    spring(this.tailS, -Math.sin(ph) * 0.25 * w - B.pelvis.rotation.y + tailCurl, 40, 7, dt);
    const sway = Math.sin(t * 1.3) * 0.08 * (1 - w);
    B.tail1.rotation.set(-tailLift + this.jolt.x * 0.1, this.tailS.x * 0.5 + sway, 0);
    B.tail2.rotation.set(-tailLift * 0.4 + 0.1 + this.jolt.x * 0.15, this.tailS.x * 0.7 + sway * 1.3, 0);
    B.tail3.rotation.set(0.15 - tailLift * 0.2, this.tailS.x * 0.9 + sway * 1.6, 0);
    // legs (IK in pelvis space; pelvis only translates for the solve)
    for (let i = 0; i < 2; i++) {
      const n = i === 0 ? 'L' : 'R', f = g.feet[i];
      let dz, dy, curl = 0;
      if (feetO[i]) { [dz, dy] = feetO[i]; curl = leaping ? 1.1 * smooth((mT - 0.12) / 0.25) * (1 - smooth((mT - 0.62) / 0.28)) : 0; }
      else {
        const fz = f.z + 0.12 - pz, fy = f.y;
        dz = fz - MZ; dy = ANK_Y + fy - (py - 0.05);
        if (!f.planted) { dz -= Math.sin(f.swing * Math.PI) * 0.2 * w; curl = Math.sin(f.swing * Math.PI) * 0.7; }
      }
      const r = ik2(L1, L2, dz, dy, true);
      B['th' + n].rotation.set(-r.a1, 0, (i === 0 ? 1 : -1) * 0.03);
      B['sn' + n].rotation.x = -(r.a2 - r.a1);
      B['mt' + n].rotation.x = -(ANG_M - r.a2) + curl;
    }
    // ---- glows + damage fx
    const hot = this.phase >= 1 ? 1.4 + Math.sin(t * 6) * 0.25 + (spinAct || chargeAct ? 0.6 : 0) : 0.3 + (spinAct ? 0.5 : 0) + wu * 0.4;
    this.heat = damp(this.heat, hot, 4, dt);
    this.inst.setGlow(this.heat, 'g_hot');
    this.inst.setGlow((this.phase >= 1 ? 1.5 : 1) + Math.sin(t * 3.5) * 0.25 + fl * 0.8 + stag, 'g_orange');
    this.inst.setGlow(stun ? Math.random() * 1.5 : 1 + chargeTele * 0.6, 'g_red');
    if (this.sparks) {
      this.sparkT += dt;
      if (Math.random() < dt * (3 + stag * 30)) this._spark(3);
    }
  }

  _spark(n) {
    this.sparks ||= this.fx('spark', 60);
    const p = this.localPos(this.B.torso, _v, (Math.random() - 0.5) * 0.4, 0.5 + Math.random() * 0.4, 0.28);
    this.sparks.emit(p.x, p.y, p.z, n, { spread: 1.6, up: 2.2, life: 0.5, color: [1, 0.7, 0.3], jitter: 0.05 });
  }

  onDie() {
    this.embers = this.fx('ember', 90);
    this.smoke = this.fx('smoke', 30);
    this.setupFall(0.5, _v.set(this._impulse.x >= 0 ? 1 : -1, 0, 0.25 - this._impulse.z * 0.15).normalize());
    this.stage = 0;
    this.lean0 = this.B.torso.rotation.x;
  }

  deathUpdate(dt, t) {
    const B = this.B;
    this.debris.update(dt);
    // 0-0.6: core surge, stagger; 0.6-1.5: legs buckle, topple; 1.5+: arm snaps off, embers
    const buck = smooth((t - 0.3) / 0.9);
    B.pelvis.position.y = lerp(HIP_Y, 0.55, buck);
    for (const n of LR) {
      const r = ik2(L1, L2, lerp(-MZ + 0.12, 0.5, buck), -(B.pelvis.position.y - 0.05 - lerp(ANK_Y, 0.18, buck)), true);
      B['th' + n].rotation.x = -r.a1; B['sn' + n].rotation.x = -(r.a2 - r.a1); B['mt' + n].rotation.x = -(ANG_M - r.a2) - buck * 0.8;
    }
    B.torso.rotation.x = lerp(this.lean0, 1.1, smooth((t - 0.2) / 1.2)) + (t < 0.6 ? noise1(t * 30) * 0.08 : 0);
    B.shL.rotation.x = lerp(B.shL.rotation.x, 0.4, 1 - Math.exp(-3 * dt)); B.shR.rotation.x = lerp(B.shR.rotation.x, -0.6, 1 - Math.exp(-3 * dt));
    B.faL.rotation.x = damp(B.faL.rotation.x, -0.2, 3, dt); B.faR.rotation.x = damp(B.faR.rotation.x, -0.2, 3, dt);
    B.tail1.rotation.x = damp(B.tail1.rotation.x, 0.3, 3, dt); B.tail2.rotation.x = damp(B.tail2.rotation.x, 0.25, 3, dt);
    B.head.rotation.x = damp(B.head.rotation.x, 0.4, 2, dt);
    const fall = easeOut(clamp((t - 0.9) / 0.8, 0, 1)) * (Math.PI / 2 - 0.15);
    this.topple(this._fallAxis, fall, this._pivot, buck * 0);
    if (this.stage === 0 && t > 1.6) {
      this.stage = 1; this.onStep?.(3, true);
      this.wreck.add(B.shL, _v.set(1.8, 3.2, 1.5), _w.set(3, 2, 4), 0.35, { bounce: 0.3 });
      this.embers.emit(...this.localPos(B.torso, _v, 0, 1.3, -0.24).toArray(), 50, { spread: 4, up: 4, life: 1.2 });
    }
    if (this.stage === 1 && t > 2.3) { this.stage = 2; this.onStep?.(4, true); this.embers.emit(...this.localPos(B.torso, _v, 0, 1.3, -0.24).toArray(), 40, { spread: 5, up: 5, life: 1.2 }); }
    if (t > 0.2 && t < 3.4 && Math.random() < dt * 14) {
      const p = this.localPos(B.torso, _v, 0, 1.3, -0.24);
      this.embers.emit(p.x, Math.max(0.15, p.y), p.z, 2, { spread: 1.5, up: 3, life: 0.8 });
      if (Math.random() < 0.4) this.smoke.emit(p.x, Math.max(0.2, p.y), p.z, 1, { spread: 0.4, up: 1.6, life: 2.2, color: [0.2, 0.19, 0.18], jitter: 0.3 });
    }
    this.inst.setGlow(t < 0.8 ? 1.5 + Math.random() * 2 : Math.max(0, 1.6 - (t - 0.8) * 0.6), 'g_orange');
    this.inst.setGlow(Math.max(0, (this.phase >= 1 ? 1.4 : 0.4) - t * 0.5), 'g_hot');
    this.inst.setGlow(t < 1 ? (Math.random() < 0.5 ? 0.1 : 1.4) : 0, 'g_red');
    this.inst.setScorch(clamp((t - 1) * 0.3, 0, 0.5));
    if (t > this.deathDuration) this.deathDone = true;
  }
}
