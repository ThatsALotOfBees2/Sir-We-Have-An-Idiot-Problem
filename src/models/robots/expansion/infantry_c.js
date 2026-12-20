// Expansion infantry C: hacker ('Glitch', dish backpack + data spike), marksman (elite long rifle), wraith (cloaked blades).
import * as THREE from 'three';
import { G, Parts, bone, hb, clamp, lerp, smooth, damp, easeOut, noise1, bump, TAU } from '../heavyKit.js';
import { Biped, Parts1, skeleton, holdGun, flashBone, makeCloak } from './infantry_base.js';
import { limbParts, buildAll } from './infantry_limbs.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const HALF = Math.PI / 2;

// =====================================================================================================================
// HACKER 'Glitch' — 1.7 m hunched netrunner: big dish/antenna-array backpack, right forearm is a spinning data spike.
// =====================================================================================================================
const HK = {
  hipY: 0.88, hipDY: -0.05, hipW: 0.14, L1: 0.44, L2: 0.43, ank: 0.09, torsoY: 0.08,
  neck: [0, 0.43, 0.14], eye: [0, 0.09, 0.15], sh: [0.25, 0.4, 0.03], UA: 0.32, FA: 0.36,
  stride: 1.0, strideK: 0.26, maxStride: 1.9, duty: 0.6, lift: 0.17, lean: 0.48, runLean: 0.08, bob: 0.045, armSwing: 0.35,
  headCounter: 0.85,
};
const HKC = { a: 0x5d636c, b: 0x9cb83c, m: 0x8a8e96, d: 0x30333a, k: 0x1b1c20 };

function buildHacker() {
  const S = skeleton(HK), C = HKC;
  {
    const P = new Parts1(1.5);
    P.add('metal', G.box(0.34, 0.13, 0.22, 0.035), { c: C.d });
    P.add('paint', G.plate(0.22, 0.14, 0.035, 0.05), { p: [0, -0.06, 0.12], r: [-0.12, 0, 0], c: C.a });
    P.pair('paint', () => G.box(0.06, 0.1, 0.14, 0.02), { p: [0.2, -0.04, 0], c: C.b });
    P.add('metal', G.cyl(0.09, 0.11, 0.1, 10), { p: [0, 0.1, 0], c: C.k });
    P.build(S.pelvis);
  }
  {
    const P = new Parts1(1.5);
    for (let i = 0; i < 3; i++) P.add('metal', G.box(0.26 - i * 0.02, 0.06, 0.2, 0.02), { p: [0, 0.03 + i * 0.055, -0.01], c: i % 2 ? C.m : C.d });
    const prof = [[-0.15, 0.16], [0.11, 0.16], [0.18, 0.26], [0.18, 0.4], [0.12, 0.48], [-0.08, 0.5], [-0.17, 0.4]];
    P.add('paint', G.extrude(prof, 0.44, 0.035, 2), { r: [0, -HALF, 0], c: C.a });
    P.add('paint', G.plate(0.3, 0.1, 0.03, 0.03), { p: [0, 0.4, 0.17], r: [-0.3, 0, 0], c: C.b });
    P.pair('metal', () => G.sphere(0.07, 12, 8), { p: [0.25, 0.4, 0.03], c: C.m });
    // server-rack backpack
    P.add('metal', G.box(0.42, 0.42, 0.2, 0.03), { p: [0, 0.32, -0.27], c: C.d });
    P.add('paint', G.box(0.44, 0.06, 0.22, 0.015), { p: [0, 0.54, -0.27], c: C.a });
    P.add('paint', G.box(0.44, 0.04, 0.22, 0.012), { p: [0, 0.1, -0.27], c: C.a });
    for (let i = 0; i < 5; i++) P.add('metal', G.box(0.36, 0.05, 0.012, 0.006), { p: [0, 0.16 + i * 0.07, -0.375], c: C.k });
    // dish mast + antenna array
    
    P.add('metal', G.cyl(0.006, 0.005, 0.3, 5), { p: [-0.16, 0.6, -0.3], r: [-0.4, 0, 0.12], c: C.m });
    P.add('metal', G.cyl(0.005, 0.004, 0.22, 5), { p: [-0.08, 0.58, -0.34], r: [-0.55, 0, 0.05], c: C.m });
    P.add('metal', G.box(0.1, 0.05, 0.05, 0.01), { p: [-0.12, 0.56, -0.3], c: C.k });
    // cable bundle to the spike arm
    P.add('dark', G.hose([[-0.16, 0.25, -0.18], [-0.28, 0.3, -0.06], [-0.27, 0.36, 0.04]], 0.022, 8), { c: C.k });
    P.build(S.torso);
  }
  {
    const P = new Parts1(1.7);
    P.add('metal', G.cyl(0.05, 0.06, 0.1, 10), { p: [0, 0.02, -0.02], c: C.k });
    P.add('paint', G.box(0.2, 0.17, 0.22, 0.06), { p: [0, 0.1, 0.02], c: C.a });
    P.add('metal', G.box(0.17, 0.1, 0.05, 0.02), { p: [0, 0.09, 0.12], c: C.k });
    P.pair('metal', () => G.cyl(0.055, 0.055, 0.04, 14), { p: [0.11, 0.1, 0.0], r: [0, 0, HALF], c: C.d });
    P.add('metal', G.cyl(0.005, 0.005, 0.22, 5), { p: [0.13, 0.22, -0.02], r: [-0.2, 0, -0.15], c: C.m });
    P.add('metal', G.box(0.03, 0.025, 0.1, 0.006), { p: [-0.13, 0.08, 0.08], r: [0, 0, 0], c: C.d });
    for (const [x, y, r] of [[-0.04, 0.11, 0.022], [0.035, 0.11, 0.016], [0.0, 0.07, 0.013]]) P.add('g_red', G.cyl(r, r, 0.01, 10), { p: [x, y, 0.147], r: [HALF, 0, 0] });
    P.build(S.head);
  }
  const L = limbParts(HK, C, { arm: 0.1, gaunt: 0.11, leg: 0.16, shin: 0.14, knee: 0.13, boot: [0.14, 0.08, 0.26], hand: 'claw' });
  // replace the right forearm by the data spike
  L.faR = new Parts1(1.6);
  {
    const P = L.faR;
    P.add('paint', G.cyl(0.07, 0.06, 0.2, 12), { p: [0, -0.1, 0], c: C.a });
    P.add('paint', G.cyl(0.075, 0.075, 0.03, 12), { p: [0, -0.03, 0], c: C.b });
    P.add('metal', G.cone(0.045, 0.5, 10), { p: [0, -0.45, 0], r: [Math.PI, 0, 0], c: C.m });
    P.add('metal', G.cyl(0.02, 0.02, 0.5, 6), { p: [0, -0.38, 0], c: C.k });
  }
  buildAll(S, L);
  const spin = bone('spin', S.faR, [0, -0.3, 0]);
  {
    const P = new Parts1(1.8);
    for (let i = 0; i < 3; i++) P.add('paint', G.torus(0.07 - i * 0.012, 0.012, 6, 16), { p: [0, -i * 0.07, 0], r: [HALF, 0, 0], c: i === 1 ? C.b : C.d });
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; P.add('metal', G.box(0.012, 0.18, 0.012, 0.003), { p: [Math.cos(a) * 0.058, -0.07, Math.sin(a) * 0.058], c: C.m }); }
    P.add('g_green', G.torus(0.064, 0.006, 5, 16), { p: [0, -0.035, 0], r: [HALF, 0, 0] });
    P.add('g_green', G.sphere(0.03, 10, 8), { p: [0, -0.37, 0] });
    P.build(spin);
  }
  bone('mz', S.faR, [0, -0.68, 0]);
  // scanning dish (feed horn glows green while hacking)
  const dish = bone('dish', S.torso, [0.13, 0.5, -0.32]);
  {
    const P = new Parts1(1.6);
    P.add('paint', G.lathe([[0.0, 0.03], [0.12, 0.048], [0.235, 0.102], [0.25, 0.1], [0.24, 0.088], [0.18, 0.045], [0.1, 0.014], [0.0, 0.0]], 24), { r: [HALF, 0, 0], s: 0.85, c: C.a });
    P.add('paint', G.torus(0.208, 0.011, 6, 28), { p: [0, 0, 0.081], c: C.b });
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + HALF; P.add('metal', G.cyl(0.006, 0.006, 0.26, 4), { p: [Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.15], r: [HALF + Math.sin(a) * -0.75, 0, 0], s: 1, c: C.m }); }
    P.add('metal', G.cyl(0.025, 0.03, 0.06, 8), { p: [0, 0, 0.25], r: [HALF, 0, 0], c: C.k });
    P.add('metal', G.box(0.08, 0.08, 0.06, 0.015), { p: [0, 0, -0.02], c: C.d });
    P.add('g_green', G.sphere(0.022, 8, 6), { p: [0, 0, 0.285] });
    P.build(dish);
  }
  return S.root;
}

class HackerRig extends Biped {
  constructor() {
    super('hacker', buildHacker, HK);
    const B = this.B;
    B.shR.rotation.order = 'YXZ';
    this.hitboxes = [
      hb(B.head, 0, 0.1, 0.03, 0.15, 'head'),
      hb(B.torso, 0, 0.33, 0.02, 0.27, 'body'),
      hb(B.torso, 0, 0.33, -0.27, 0.24, 'body'),
      hb(B.torso, 0, 0.1, 0, 0.18, 'body'),
      hb(B.pelvis, 0, -0.03, 0, 0.19, 'body'),
      hb(B.dish, 0, 0, 0.05, 0.2, 'body'),
    ];
    this.addLimbHB({ leg: 0.11, shin: 0.1, foot: 0.11, arm: 0.09, fore: 0.09 });
    this.hitboxes.push(hb(B.faR, 0, -0.52, 0, 0.07, 'limb'));
    this.muzzles = [B.mz];
    this.eyes = B.eye;
    this.hackW = 0; this.spinA = 0; this.dishY = 0;
  }
  onAttack() { this.hackW = Math.max(this.hackW, 0.4); }
  pose(dt, a, P, w) {
    const on = a.state === 'attack', wind = a.state === 'windup';
    this.hackW = damp(this.hackW, on ? 1 : 0, on ? 9 : 4, dt);
    const hw = Math.max(this.hackW, this.windW), t = this.time;
    const aimP = clamp(a.aimPitch || 0, -0.7, 0.7);
    // spike arm levels at the target
    const R = P.R;
    R.sx = lerp(R.sx, -HALF - P.lean - aimP + noise1(t * 9) * 0.03 * this.hackW, hw);
    R.sy = lerp(0, clamp(a.aimYaw || 0, -1.2, 1.2) * 0.5, hw);
    R.sz = lerp(R.sz, -0.05, hw); R.el = lerp(R.el, -0.05, hw);
    // free hand works a wrist pad
    P.L.sx = lerp(P.L.sx, -0.75 - P.lean * 0.5, hw); P.L.el = lerp(P.L.el, -1.5 + Math.sin(t * 14) * 0.06 * this.hackW, hw); P.L.sz = lerp(P.L.sz, 0.25, hw);
    P.headX += hw * 0.1; P.lean += hw * 0.04;
    P.fz[0] += hw * 0.1; P.fz[1] -= hw * 0.08;
    if (wind) P.crouch += this.windW * 0.03;
  }
  post(dt, a) {
    const B = this.B, t = this.time, hw = this.hackW;
    this.spinA += dt * (0.8 + hw * 16 + this.windW * 6);
    B.spin.rotation.y = this.spinA;
    // dish: slow scan when idle, locks to the aim and dithers while hacking
    const scan = Math.sin(t * 0.7) * 0.7;
    const lock = clamp(a.aimYaw || 0, -1, 1) * 0.55;
    B.dish.rotation.set(lerp(-0.35 + Math.sin(t * 0.43) * 0.12, -0.15 - clamp(a.aimPitch || 0, -0.5, 0.5), hw) - B.torso.rotation.x * 0.8, lerp(scan, lock + noise1(t * 6) * 0.05, hw), 0);
    const stun = this.stunW > 0.1 && Math.random() < 0.4 ? 0.2 : 1;
    this.inst.setGlow((0.12 + hw * 2.4 + this.windW * 0.8 + (hw > 0.5 ? Math.sin(t * 40) * 0.4 : 0)) * stun, 'g_green');
    this.inst.setGlow(stun, 'g_red');
  }
  onImpact(fd) { this.wreck.add(this.B.dish, _v.set(-fd.x * 2 + 0.5, 3, -fd.z * 2), _w.set(4, 1, 6), 0.2, { bounce: 0.4 }); }
}

// =====================================================================================================================
// MARKSMAN — 2.0 m veteran rifleman: long-barrelled rifle, armoured cape + skirt, monocular scope eye.
// =====================================================================================================================
const MK = {
  hipY: 1.0, hipDY: -0.05, hipW: 0.13, L1: 0.48, L2: 0.47, ank: 0.09, torsoY: 0.1,
  neck: [0, 0.55, 0.03], eye: [-0.05, 0.14, 0.27], sh: [0.25, 0.45, 0], UA: 0.34, FA: 0.34,
  gun: [-0.08, 0.28, 0.24], gripR: [0, -0.09, -0.06], gripL: [0, -0.04, 0.33],
  stride: 1.15, strideK: 0.26, maxStride: 2.0, duty: 0.6, lift: 0.17, lean: 0.05, runLean: 0.08, bob: 0.04, armSwing: 0.3,

};
const MKC = { a: 0xd2c7aa, b: 0x86664a, c: 0x8e2a22, m: 0x8a8a86, d: 0x33312e, k: 0x1d1c1b };

function buildMarksman() {
  const S = skeleton(MK), C = MKC;
  // pelvis + flared armour skirt (long rear, split front)
  {
    const P = new Parts1(1.4);
    P.add('metal', G.box(0.32, 0.13, 0.21, 0.035), { c: C.d });
    P.add('paint', G.box(0.36, 0.045, 0.25, 0.012), { p: [0, 0.03, 0], c: C.b });
    P.add('paint', G.plate(0.34, 0.5, 0.03, 0.06), { p: [0, -0.24, -0.17], r: [0.28, 0, 0], c: C.b });
    P.add('paint', G.box(0.34, 0.03, 0.035, 0.008), { p: [0, -0.43, -0.23], r: [0.28, 0, 0], c: C.c });
    P.pair('paint', () => G.plate(0.22, 0.4, 0.03, 0.05), { p: [0.2, -0.19, -0.02], r: [0, HALF, 0.22], c: C.b });
    P.pair('paint', () => G.plate(0.12, 0.24, 0.03, 0.03), { p: [0.09, -0.12, 0.13], r: [-0.2, 0, 0], c: C.a });
    P.pair('metal', () => G.box(0.05, 0.08, 0.04, 0.01), { p: [0.12, 0.0, 0.12], c: C.d });
    P.add('metal', G.cyl(0.09, 0.11, 0.1, 10), { p: [0, 0.1, 0], c: C.k });
    P.build(S.pelvis);
  }
  {
    const P = new Parts(1.4);
    for (let i = 0; i < 3; i++) P.add('metal', G.box(0.26 - i * 0.02, 0.06, 0.2, 0.02), { p: [0, 0.04 + i * 0.06, -0.01], c: i % 2 ? C.m : C.d });
    const prof = [[-0.15, 0.19], [0.1, 0.19], [0.17, 0.3], [0.17, 0.46], [0.11, 0.55], [-0.1, 0.56], [-0.16, 0.45]];
    P.add('paint', G.extrude(prof, 0.44, 0.035, 2), { r: [0, -HALF, 0], c: C.a });
    P.add('paint', G.plate(0.34, 0.14, 0.035, 0.05), { p: [0, 0.42, 0.17], r: [-0.18, 0, 0], c: C.a });
    P.add('paint', G.box(0.045, 0.22, 0.03, 0.01), { p: [0.08, 0.38, 0.19], r: [-0.18, 0, 0], c: C.c });
    // high collar
    P.add('paint', G.extrude([[-0.12, 0], [0.1, 0], [0.12, 0.12], [-0.1, 0.13]], 0.3, 0.02), { p: [0, 0.53, 0], r: [0, -HALF, 0], c: C.a });
    // asymmetric mantle over the left shoulder
    P.add('paint', G.sphere(0.18, 16, 8, 0, TAU, 0, HALF), { p: [0.27, 0.5, 0], r: [0, 0, -0.45], s: [1, 0.7, 1.25], c: C.b });
    P.add('paint', G.torus(0.18, 0.014, 6, 20), { p: [0.27, 0.5, 0], r: [HALF, 0, -0.45], s: [1, 1.25, 1], c: C.c });
    P.add('paint', G.sphere(0.1, 12, 8, 0, TAU, 0, HALF), { p: [-0.26, 0.48, 0], r: [0, 0, 0.5], s: [1, 0.6, 1.1], c: C.a });
    // bandolier of rifle cells
    for (let i = 0; i < 5; i++) P.add('metal', G.box(0.045, 0.07, 0.04, 0.01), { p: [0.15 - i * 0.07, 0.48 - i * 0.065, 0.2 - i * 0.005], r: [-0.18, 0, 0.75], c: i % 2 ? C.d : C.m });
    P.add('metal', G.box(0.2, 0.24, 0.1, 0.02), { p: [0, 0.36, -0.2], c: C.d });
    P.add('metal', G.cyl(0.005, 0.005, 0.3, 5), { p: [-0.07, 0.62, -0.22], r: [-0.2, 0, 0], c: C.m });
    P.build(S.torso);
  }
  // helm with protruding monocular scope eye
  {
    const P = new Parts1(1.7);
    P.add('metal', G.cyl(0.045, 0.055, 0.1, 10), { p: [0, 0.03, -0.01], c: C.k });
    const hp = [[-0.12, 0.04], [0.1, 0.03], [0.14, 0.1], [0.12, 0.22], [0.02, 0.3], [-0.12, 0.27], [-0.15, 0.16]];
    P.add('paint', G.extrude(hp, 0.2, 0.03, 2), { r: [0, -HALF, 0], c: C.a });
    P.add('paint', G.box(0.24, 0.025, 0.12, 0.008), { p: [0, 0.22, 0.1], r: [0.12, 0, 0], c: C.b });
    P.add('metal', G.box(0.16, 0.05, 0.04, 0.012), { p: [0, 0.13, 0.145], c: C.k });
    P.add('metal', G.cyl(0.045, 0.04, 0.12, 14), { p: [-0.05, 0.14, 0.2], r: [HALF, 0, 0], c: C.d });
    for (const z of [0.16, 0.22]) P.add('metal', G.torus(0.046, 0.007, 6, 14), { p: [-0.05, 0.14, z], c: C.m });
    P.add('metal', G.box(0.03, 0.06, 0.04, 0.008), { p: [-0.1, 0.14, 0.18], c: C.m });
    P.add('g_red', G.cyl(0.033, 0.033, 0.01, 14), { p: [-0.05, 0.14, 0.262], r: [HALF, 0, 0] });
    P.add('g_red', G.box(0.04, 0.008, 0.008, 0.002), { p: [0.045, 0.13, 0.168] });
    P.build(S.head);
  }
  const L = limbParts(MK, C, { arm: 0.11, gaunt: 0.12, leg: 0.16, shin: 0.14, knee: 0.13, boot: [0.14, 0.08, 0.27] });
  for (const n of ['L', 'R']) L['th' + n].add('paint', G.box(0.03, 0.2, 0.02, 0.006), { p: [(n === 'L' ? 1 : -1) * 0.075, -0.2, 0.03], c: C.c });
  buildAll(S, L);
  // back cape (swings)
  const cape = bone('cape', S.torso, [0, 0.52, -0.2]);
  {
    const P = new Parts1(1.3);
    P.add('paint', G.box(0.42, 0.05, 0.06, 0.015), { p: [0, 0, 0], c: C.d });
    for (let i = 0; i < 3; i++) {
      const x = (i - 1) * 0.15, len = 0.78 - Math.abs(i - 1) * 0.08;
      P.add('paint', G.plate(0.15, len, 0.02, 0.03), { p: [x, -len / 2, -0.02 - Math.abs(i - 1) * 0.015], r: [0, (i - 1) * -0.18, 0], c: C.b });
      P.add('paint', G.extrude([[-0.07, 0], [0.07, 0], [0.03, -0.08], [0, -0.04], [-0.04, -0.09]], 0.02, 0.005), { p: [x, -len + 0.01, -0.02 - Math.abs(i - 1) * 0.015], r: [0, (i - 1) * -0.18, 0], c: C.b });
      P.add('paint', G.box(0.15, 0.025, 0.025, 0.006), { p: [x, -0.08, -0.03 - Math.abs(i - 1) * 0.015], r: [0, (i - 1) * -0.18, 0], c: C.c });
    }
    P.build(cape);
  }
  // long rifle
  {
    const P = new Parts1(2, 'metal');
    P.add('paint', G.extrude([[-0.46, -0.06], [-0.2, -0.04], [-0.18, 0.04], [-0.44, 0.05], [-0.48, 0.02]], 0.05, 0.01), { r: [0, -HALF, 0], c: C.b });
    P.add('metal', G.box(0.04, 0.03, 0.12, 0.008), { p: [0, 0.06, -0.32], c: C.k });
    P.add('metal', G.box(0.065, 0.1, 0.42, 0.018), { p: [0, 0.0, 0.0], c: C.d });
    P.add('paint', G.box(0.07, 0.04, 0.34, 0.012), { p: [0, 0.035, 0.02], c: C.a });
    P.add('metal', G.box(0.04, 0.11, 0.05, 0.01), { p: [0, -0.1, -0.06], r: [-0.25, 0, 0], c: C.k });
    P.add('metal', G.box(0.045, 0.12, 0.07, 0.01), { p: [0, -0.1, 0.08], r: [0.12, 0, 0], c: C.d });
    P.add('metal', G.cyl(0.03, 0.03, 0.34, 10), { p: [0, 0.0, 0.38], r: [HALF, 0, 0], c: C.d });
    P.add('metal', G.cyl(0.017, 0.017, 0.5, 8), { p: [0, 0.0, 0.78], r: [HALF, 0, 0], c: C.m });
    P.add('metal', G.box(0.05, 0.04, 0.09, 0.01), { p: [0, 0.0, 1.03], c: C.k });
    P.add('metal', G.cyl(0.032, 0.032, 0.3, 12), { p: [0, 0.1, 0.04], r: [HALF, 0, 0], c: C.k });
    P.add('metal', G.cyl(0.04, 0.032, 0.06, 12), { p: [0, 0.1, 0.21], r: [HALF, 0, 0], c: C.k });
    P.add('metal', G.box(0.02, 0.04, 0.04, 0.005), { p: [0, 0.06, 0.0], c: C.d });
    P.pair('metal', () => G.cyl(0.007, 0.007, 0.26, 5), { p: [0.014, -0.035, 0.42], r: [HALF, 0, 0], c: C.m });
    P.add('g_red', G.cyl(0.03, 0.03, 0.008, 12), { p: [0, 0.1, 0.242], r: [HALF, 0, 0] });
    P.build(S.gun);
  }
  bone('mz', S.gun, [0, 0.0, 1.08]);
  flashBone(S.gun, [0, 0.0, 1.08], 1.3);
  return S.root;
}

class MarksmanRig extends Biped {
  constructor() {
    super('marksman', buildMarksman, MK);
    const B = this.B;
    this.hitboxes = [
      hb(B.head, -0.01, 0.15, 0.02, 0.16, 'head'),
      hb(B.torso, 0, 0.38, 0.0, 0.29, 'body'),
      hb(B.torso, 0, 0.13, 0, 0.2, 'body'),
      hb(B.pelvis, 0, -0.06, -0.03, 0.22, 'body'),
      hb(B.pelvis, 0, -0.32, -0.2, 0.17, 'body'),
    ];
    this.addLimbHB({ leg: 0.12, shin: 0.1, foot: 0.11, arm: 0.09, fore: 0.09 });
    this.addLineHB(B.gun, -0.45, 1.05, 0.07);
    this.addLineHB(B.cape, 0, 0, 0.17, -0.15, 'body'); this.addLineHB(B.cape, 0, 0, 0.17, -0.45, 'body');
    this.muzzles = [B.mz];
    this.eyes = B.eye;
    this.aimW = 0; this.capeV = { x: 0, v: 0 };
  }
  onAttack() { this.startBurst(); }
  pose(dt, a, P, w) {
    const k = this._burst(dt);
    const hot = a.state === 'windup' || a.state === 'attack' || this.fireT >= 0;
    this.aimW = damp(this.aimW, hot ? 1 : 0, 7, dt);
    const aw = this.aimW;
    // port arms -> shouldered, cheek on the stock, monocle at the scope
    P.gp = lerp(0.32 + 0.05 * w, 0, aw) - k * 0.26 + this.jit * 0.3;
    P.gy = lerp(-0.08, 0.14, aw); P.gz = lerp(0, -0.14, aw) - k * 0.09; P.gx = lerp(0.02, 0.06, aw);
    P.groll = lerp(0.25, 0, aw);
    P.lean += aw * 0.06 - k * 0.07;
    P.headX += aw * 0.2; P.headZ += aw * 0.14; P.headY -= aw * 0.1;
    P.yaw -= aw * 0.12;
    P.fz[0] += aw * 0.16; P.fz[1] -= aw * 0.12; P.crouch += aw * 0.04;
    holdGun(this, P, _v.set(-0.6, -0.7, -0.2), _w.set(0.7, -0.6, -0.1));
  }
  post(dt, a, P, w) {
    const B = this.B, t = this.time;
    const on = this.kick > 0.55;
    B.flash.children[0].visible = on;
    if (on) { B.flash.rotation.z = Math.random() * TAU; B.flash.scale.setScalar(0.8 + Math.random() * 0.5); }
    // cape: hangs plumb, trails with speed, springs on recoil
    const target = -B.torso.rotation.x * 0.9 + 0.08 + w * 0.35 + this.kick * 0.2;
    const c = this.capeV; c.v += ((target - c.x) * 40 - c.v * 7) * dt; c.x += c.v * dt;
    B.cape.rotation.set(c.x + Math.sin(t * 1.3) * 0.02, 0, Math.sin(t * 0.9) * 0.03 * (1 - w));
    const stun = this.stunW > 0.1 && Math.random() < 0.4 ? 0.2 : 1;
    this.inst.setGlow((1 + this.windW * 2.2 + this.kick) * stun, 'g_red');
  }
}

// =====================================================================================================================
// WRAITH — 2.1 m cloaked infiltrator: tall, thin, hooded cowl, tattered shoulder shroud, long forearm blades.
// Optical cloak (anim.cloak 0..1) via a per-instance shader uniform on every heavyKit material.
// =====================================================================================================================
const WR = {
  hipY: 1.08, hipDY: -0.04, hipW: 0.11, L1: 0.52, L2: 0.52, ank: 0.08, torsoY: 0.08,
  neck: [0, 0.5, 0.06], eye: [0, 0.14, 0.12], sh: [0.2, 0.44, 0], UA: 0.38, FA: 0.38,
  stride: 1.3, strideK: 0.25, maxStride: 2.6, duty: 0.56, lift: 0.2, lean: 0.14, runLean: 0.14, bob: 0.04, armSwing: 0.3,
  scan: 0.6,
};
const WRC = { a: 0x76828f, b: 0x5e1c22, m: 0x9aa0a8, d: 0x252a31, k: 0x15171b, blade: 0xd0d4da };

function buildWraith() {
  const S = skeleton(WR), C = WRC;
  {
    const P = new Parts1(1.6);
    P.add('metal', G.box(0.24, 0.11, 0.16, 0.03), { c: C.d });
    P.add('paint', G.extrude([[-0.07, 0], [0.07, 0], [0.04, -0.36], [0, -0.42], [-0.04, -0.36]], 0.02, 0.006), { p: [0, -0.02, 0.1], r: [-0.08, 0, 0], c: C.b });
    P.add('paint', G.extrude([[-0.09, 0], [0.09, 0], [0.06, -0.44], [0, -0.5], [-0.06, -0.4]], 0.02, 0.006), { p: [0, -0.02, -0.1], r: [0.12, 0, 0], c: C.b });
    P.add('metal', G.cyl(0.06, 0.07, 0.1, 10), { p: [0, 0.1, 0], c: C.k });
    P.build(S.pelvis);
  }
  {
    const P = new Parts1(1.6);
    P.add('metal', G.cyl(0.028, 0.028, 0.22, 8), { p: [0, 0.09, -0.03], c: C.m });
    for (let i = 0; i < 4; i++) P.add('metal', G.box(0.13 - i * 0.008, 0.022, 0.1, 0.008), { p: [0, 0.02 + i * 0.045, -0.02], c: C.d });
    const fr = [[-0.06, 0.17], [0.06, 0.17], [0.19, 0.38], [0.17, 0.5], [-0.17, 0.5], [-0.19, 0.38]];
    P.add('paint', G.extrude(fr, 0.2, 0.03, 2), { c: C.a });
    P.add('paint', G.extrude([[0, 0.22], [0.12, 0.42], [0.04, 0.47], [0, 0.4], [-0.04, 0.47], [-0.12, 0.42]], 0.025, 0.008), { p: [0, 0, 0.105], c: C.d });
    P.pair('metal', () => G.sphere(0.055, 12, 8), { p: [0.2, 0.44, 0], c: C.m });
    // tattered shoulder shroud: ragged plates hanging front and back
    for (const s of [1, -1]) {
      for (let i = 0; i < 3; i++) {
        const len = 0.42 - i * 0.06;
        P.add('paint', G.extrude([[-0.05, 0], [0.05, 0], [0.035, -len], [0.0, -len + 0.06], [-0.04, -len - 0.03]], 0.015, 0.005), { p: [s * (0.1 + i * 0.06), 0.53, -0.12], r: [0.25, 0, s * (0.15 + i * 0.12)], c: i === 1 ? C.d : C.b });
      }
      P.add('paint', G.sphere(0.1, 12, 8, 0, TAU, 0, HALF), { p: [s * 0.2, 0.48, 0], r: [0, 0, -s * 0.55], s: [1.1, 0.55, 1.2], c: C.b });
    }
    P.add('g_red', G.box(0.008, 0.16, 0.008, 0.002), { p: [0.05, 0.32, 0.12], r: [0, 0, 0.35] });
    P.add('g_red', G.box(0.008, 0.16, 0.008, 0.002), { p: [-0.05, 0.32, 0.12], r: [0, 0, -0.35] });
    P.build(S.torso);
  }
  // hooded cowl with a dark face recess and twin slit eyes
  {
    const P = new Parts1(1.8);
    P.add('metal', G.cyl(0.035, 0.04, 0.12, 8), { p: [0, 0.03, -0.01], c: C.k });
    const cowl = [[-0.14, -0.02], [0.06, 0.0], [0.13, 0.08], [0.14, 0.2], [0.1, 0.3], [-0.02, 0.38], [-0.12, 0.3], [-0.18, 0.12]];
    P.add('paint', G.extrude(cowl, 0.24, 0.03, 2), { r: [0, -HALF, 0], c: C.b });
    P.add('metal', G.box(0.15, 0.18, 0.06, 0.03), { p: [0, 0.15, 0.13], c: C.k });
    P.add('paint', G.extrude([[0, 0], [0.12, 0.03], [0.2, 0.1], [0.04, 0.04]], 0.02, 0.005), { p: [0, 0.34, -0.06], r: [0, -HALF, -0.0], c: C.d });
    P.pair('g_red', () => G.box(0.012, 0.07, 0.01, 0.003), { p: [0.035, 0.15, 0.162], r: [0, 0, 0.12] });
    P.build(S.head);
  }
  const L = limbParts(WR, C, { arm: 0.08, gaunt: 0.095, leg: 0.12, shin: 0.105, knee: 0.1, boot: [0.1, 0.07, 0.25], hand: 'claw', toe: 'talon', plates: false, uv: 1.8 });
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const P = L['fa' + n];
    // forearm blade: runs along the outer forearm and extends well past the claws
    P.add('metal', G.extrude([[0.02, 0.0], [0.07, -0.06], [0.075, -0.5], [0.035, -0.8], [0.0, -0.86], [-0.012, -0.55], [-0.01, -0.06]], 0.012, 0.004, 1), { p: [s * 0.062, -0.08, -0.02], r: [0, -HALF, 0], c: C.blade });
    P.add('metal', G.box(0.03, 0.14, 0.05, 0.008), { p: [s * 0.055, -0.12, 0.0], c: C.d });
    P.add('g_red', G.box(0.006, 0.42, 0.006, 0.002), { p: [s * 0.062, -0.44, 0.067], r: [0.04, 0, 0] });
  }
  buildAll(S, L);
  return S.root;
}

class WraithRig extends Biped {
  constructor() {
    super('wraith', buildWraith, WR);
    const B = this.B;
    this.hitboxes = [
      hb(B.head, 0, 0.16, 0.0, 0.15, 'head'),
      hb(B.torso, 0, 0.36, 0.0, 0.24, 'body'),
      hb(B.torso, 0, 0.12, 0, 0.15, 'body'),
      hb(B.pelvis, 0, -0.04, 0, 0.17, 'body'),
      hb(B.torso, 0, 0.42, -0.14, 0.18, 'body'),
      hb(B.head, 0, 0.29, -0.04, 0.11, 'head'), hb(B.head, 0, 0.16, -0.12, 0.11, 'head'),
      hb(B.torso, 0.22, 0.32, -0.16, 0.14, 'body'), hb(B.torso, -0.22, 0.32, -0.16, 0.14, 'body'),
      hb(B.pelvis, 0, -0.3, 0.1, 0.1, 'body'), hb(B.pelvis, 0, -0.32, -0.13, 0.11, 'body'),
    ];
    this.addLimbHB({ leg: 0.09, shin: 0.08, foot: 0.09, arm: 0.07, fore: 0.08 });
    for (const n of ['L', 'R']) for (const y of [-0.5, -0.64, -0.78, -0.9]) this.hitboxes.push(hb(B['fa' + n], (n === 'L' ? 1 : -1) * 0.062, y, 0.04, 0.075, 'limb'));
    this.muzzles = [bone('mz', B.faR, [0, -0.7, 0.08])];
    this.eyes = B.eye;
    this.cloak = makeCloak(this.inst, this.body);
    this.slashT = -1;
  }
  onAttack() { this.slashT = 0; }
  pose(dt, a, P, w, ph) {
    if (this.slashT >= 0) { this.slashT += dt; if (this.slashT > 0.75) this.slashT = -1; }
    const st = this.slashT, ww = this.windW;
    // stalking guard: forearms angled forward so the blades lead
    for (let i = 0; i < 2; i++) {
      const A = i === 0 ? P.L : P.R, s = i === 0 ? 1 : -1;
      A.sx = -0.35 - P.lean * 0.6 + Math.sin(ph + (i === 0 ? Math.PI : 0)) * 0.3 * w; A.el = -0.85 - 0.15 * w; A.sz = s * 0.16;
    }
    // windup: coil, right blade drawn back high, left guards
    P.crouch += ww * 0.1; P.lean += ww * 0.12; P.yaw += ww * 0.35;
    P.R.sx = lerp(P.R.sx, 0.5, ww); P.R.el = lerp(P.R.el, -1.9, ww); P.R.sz = lerp(P.R.sz, -0.5, ww);
    P.L.sx = lerp(P.L.sx, -1.2, ww); P.L.el = lerp(P.L.el, -0.6, ww);
    if (st >= 0) {
      const strike = smooth(st / 0.12), rec = smooth((st - 0.3) / 0.45);
      const k = strike * (1 - rec);
      P.lean += k * 0.35; P.crouch += k * 0.12; P.yaw += lerp(0.35 * (1 - strike), -0.3, strike) * (1 - rec);
      P.fz[0] += k * 0.3; P.fz[1] -= k * 0.2;
      P.R.sx = lerp(lerp(0.5, -1.65, strike), P.R.sx, rec); P.R.el = lerp(lerp(-1.9, -0.05, strike), P.R.el, rec); P.R.sz = lerp(lerp(-0.5, 0.15, strike), P.R.sz, rec);
      P.L.sx = lerp(-1.2, P.L.sx, rec); P.L.el = lerp(lerp(-0.6, -1.1, strike), P.L.el, rec); P.L.sz = lerp(0.6 * strike, P.L.sz, rec);
    }
  }
  post(dt, a) {
    this.cloak.set(clamp(a.cloak || 0, 0, 1), this.time);
    const stun = this.stunW > 0.1 && Math.random() < 0.4 ? 0.2 : 1;
    this.inst.setGlow((1 + this.windW * 1.5 + (this.slashT >= 0 ? 0.8 : 0)) * stun, 'g_red');
  }
  dieExtra() { this.cloak.set(0, this.time); }
  deathExtra(dt, t) {
    // cloak generator shorts out: a few shimmer stutters while it falls
    this.cloak.set(t < 0.8 && Math.random() < 0.35 ? 0.3 + Math.random() * 0.5 : 0, this.time);
  }
}

export const BUILDERS_C = {
  hacker: () => new HackerRig(),
  marksman: () => new MarksmanRig(),
  wraith: () => new WraithRig(),
};
