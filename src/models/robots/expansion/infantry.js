// Expansion robot models: infantry family. Each builder returns a RobotRig (ARCHITECTURE.md "models/robots.js").
// Shared biped base: infantry_base.js (skeleton, gait/leg IK, arm IK, recoil, death, cloak), limbs: infantry_limbs.js.
import * as THREE from 'three';
import { G, Parts, bone, hb, clamp, lerp, smooth, damp, easeOut, noise1, bump, TAU } from '../heavyKit.js';
import { Biped, Parts1, skeleton, holdGun, flashBone } from './infantry_base.js';
import { limbParts, buildAll } from './infantry_limbs.js';
import { BUILDERS_B } from './infantry_b.js';
import { BUILDERS_C } from './infantry_c.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const HALF = Math.PI / 2;

// =====================================================================================================================
// VANGUARD — 2.0 m armoured assault trooper: layered plate, broad stacked pauldrons, visor slit, bullpup energy rifle.
// =====================================================================================================================
const VG = {
  hipY: 0.98, hipDY: -0.05, hipW: 0.15, L1: 0.47, L2: 0.46, ank: 0.1, torsoY: 0.1,
  neck: [0, 0.6, 0.03], eye: [0, 0.14, 0.16], sh: [0.31, 0.47, 0], UA: 0.34, FA: 0.35,
  gun: [-0.07, 0.24, 0.3], gripR: [0, -0.1, -0.02], gripL: [0, -0.06, 0.25],
  stride: 1.05, strideK: 0.28, maxStride: 1.9, duty: 0.6, lift: 0.17, lean: 0.08, runLean: 0.1, bob: 0.045, armSwing: 0.3,
};
const VGC = { a: 0x4f6a88, b: 0xc8b585, m: 0x80868e, d: 0x3a3f46, k: 0x222428, glow: 'g_orange' };

function buildVanguard() {
  const S = skeleton(VG), C = VGC;
  // pelvis: armoured waist + tassets
  {
    const P = new Parts1(1.4);
    P.add('metal', G.box(0.38, 0.15, 0.25, 0.04), { c: C.d });
    P.add('paint', G.plate(0.26, 0.22, 0.04, 0.06), { p: [0, -0.1, 0.15], r: [-0.12, 0, 0], c: C.a });
    P.add('paint', G.plate(0.16, 0.05, 0.045, 0.015), { p: [0, -0.02, 0.17], r: [-0.12, 0, 0], c: C.b });
    P.pair('paint', () => G.plate(0.2, 0.24, 0.035, 0.05), { p: [0.21, -0.1, 0.02], r: [0, HALF, 0.12], c: C.a });
    P.add('paint', G.plate(0.3, 0.2, 0.04, 0.05), { p: [0, -0.08, -0.15], r: [0.15, 0, 0], c: C.a });
    P.add('metal', G.cyl(0.11, 0.13, 0.12, 12), { p: [0, 0.1, 0], c: C.k });
    P.build(S.pelvis);
  }
  // torso: barrel chest with layered plates, stacked pauldrons, power pack
  {
    const P = new Parts(1.3);
    for (let i = 0; i < 3; i++) P.add('metal', G.box(0.34 - i * 0.02, 0.07, 0.24, 0.025), { p: [0, 0.04 + i * 0.065, 0], c: i % 2 ? C.m : C.d });
    const prof = [[-0.17, 0.2], [0.12, 0.2], [0.2, 0.3], [0.22, 0.48], [0.16, 0.6], [-0.12, 0.63], [-0.2, 0.5]];
    P.add('paint', G.extrude(prof, 0.56, 0.04, 2), { r: [0, -HALF, 0], c: C.a });
    // layered chest plates (overlapping, top one proud)
    P.add('paint', G.plate(0.42, 0.16, 0.05, 0.05), { p: [0, 0.3, 0.205], r: [-0.08, 0, 0], c: C.a });
    P.add('paint', G.plate(0.5, 0.2, 0.06, 0.07), { p: [0, 0.45, 0.22], r: [-0.22, 0, 0], c: C.a });
    P.add('paint', G.box(0.46, 0.03, 0.05, 0.01), { p: [0, 0.545, 0.2], r: [-0.22, 0, 0], c: C.b });
    P.add('paint', G.box(0.06, 0.18, 0.03, 0.01), { p: [0, 0.44, 0.255], r: [-0.22, 0, 0], c: C.b });
    for (const x of [-0.18, 0.18]) for (const y of [0.38, 0.5]) P.add('metal', G.cyl(0.012, 0.012, 0.02, 6), { p: [x, y, 0.25 - (y - 0.38) * 0.2], r: [HALF - 0.22, 0, 0], c: C.m });
    // gorget
    P.add('paint', G.extrude([[-0.1, 0], [0.12, 0], [0.15, 0.1], [-0.08, 0.12]], 0.3, 0.02), { p: [0, 0.57, 0], r: [0, -HALF, 0], c: C.b });
    // side plates
    P.pair('paint', () => G.plate(0.26, 0.28, 0.04, 0.06), { p: [0.29, 0.36, 0], r: [0, HALF, 0], c: C.a });
    // stacked pauldrons (3 layers) over the shoulder joints
    for (const s of [1, -1]) {
      P.add('paint', G.sphere(0.2, 16, 8, 0, TAU, 0, HALF), { p: [s * 0.37, 0.53, 0], r: [0, 0, -s * 0.32], s: [1.05, 0.75, 1.2], c: C.a });
      P.add('paint', G.sphere(0.21, 16, 6, 0, TAU, HALF * 0.55, HALF * 0.45), { p: [s * 0.4, 0.47, 0], r: [0, 0, -s * 0.38], s: [1.1, 0.9, 1.25], c: C.a });
      P.add('paint', G.torus(0.205, 0.02, 6, 20), { p: [s * 0.372, 0.53, 0], r: [HALF, 0, -s * 0.32], s: [1.05, 1.2, 1], c: C.b });
      P.add('paint', G.box(0.05, 0.05, 0.4, 0.015), { p: [s * 0.37, 0.62, 0], r: [0, 0, -s * 0.32], c: C.b });
    }
    // back power pack + vents
    P.add('metal', G.box(0.4, 0.36, 0.17, 0.04), { p: [0, 0.4, -0.24], c: C.d });
    P.add('paint', G.plate(0.36, 0.3, 0.04, 0.06), { p: [0, 0.42, -0.33], c: C.a });
    P.pair('metal', () => G.cyl(0.04, 0.045, 0.2, 10), { p: [0.15, 0.62, -0.26], c: C.m });
    for (let i = 0; i < 4; i++) P.add('metal', G.box(0.26, 0.012, 0.02, 0.004), { p: [0, 0.3 + i * 0.04, -0.355], c: C.k });
    P.add('g_orange', G.box(0.24, 0.14, 0.01, 0.004), { p: [0, 0.36, -0.348] });
    P.pair('g_orange', () => G.cyl(0.03, 0.03, 0.01, 8), { p: [0.15, 0.72, -0.26] });
    P.build(S.torso);
  }
  // helmet with visor slit
  {
    const P = new Parts1(1.6);
    P.add('metal', G.cyl(0.06, 0.07, 0.1, 10), { p: [0, 0.03, -0.01], c: C.k });
    const hp = [[-0.14, 0.03], [0.1, 0.02], [0.17, 0.09], [0.16, 0.2], [0.07, 0.28], [-0.1, 0.27], [-0.16, 0.17]];
    P.add('paint', G.extrude(hp, 0.27, 0.035, 2), { r: [0, -HALF, 0], c: C.a });
    P.add('metal', G.box(0.25, 0.055, 0.05, 0.012), { p: [0, 0.145, 0.185], c: C.k });
    P.add('paint', G.box(0.04, 0.05, 0.34, 0.015), { p: [0, 0.285, -0.01], c: C.b });
    P.pair('paint', () => G.plate(0.12, 0.13, 0.03, 0.03), { p: [0.14, 0.08, 0.06], r: [0, HALF - 0.25, 0], c: C.a });
    P.add('paint', G.taper(0.16, 0.12, 0.08, 0.06, 0.05), { p: [0, 0.07, 0.15], c: C.b, flat: true });
    for (let i = 0; i < 3; i++) P.add('metal', G.box(0.1, 0.008, 0.015, 0.003), { p: [0, 0.055 + i * 0.022, 0.18], c: C.k });
    P.pair('metal', () => G.cyl(0.035, 0.035, 0.03, 10), { p: [0.145, 0.15, 0.0], r: [0, 0, HALF], c: C.m });
    P.add('metal', G.cyl(0.006, 0.006, 0.18, 5), { p: [-0.12, 0.3, -0.08], r: [-0.25, 0, 0.1], c: C.m });
    P.add('g_orange', G.box(0.22, 0.018, 0.01, 0.003), { p: [0, 0.145, 0.212] });
    P.build(S.head);
  }
  // limbs
  const L = limbParts(VG, C, { arm: 0.13, gaunt: 0.14, leg: 0.19, shin: 0.16, knee: 0.16, boot: [0.17, 0.1, 0.29] });
  for (const n of ['L', 'R']) {
    L['th' + n].add('paint', G.plate(0.15, 0.12, 0.03, 0.03), { p: [(n === 'L' ? 1 : -1) * 0.1, -0.12, 0], r: [0, HALF, 0], c: C.a });
    L['fa' + n].add('paint', G.plate(0.12, 0.16, 0.025, 0.03), { p: [(n === 'L' ? 1 : -1) * 0.075, -0.15, 0], r: [0, HALF, 0], c: C.b });
  }
  buildAll(S, L);
  // bullpup energy rifle (gun-local, +Z forward)
  {
    const P = new Parts1(1.8, 'metal');
    P.add('metal', G.box(0.1, 0.14, 0.62, 0.03), { p: [0, 0.01, 0.0], c: C.d });
    P.add('paint', G.box(0.104, 0.07, 0.4, 0.02), { p: [0, 0.06, 0.07], c: C.a });
    P.add('metal', G.box(0.09, 0.16, 0.06, 0.02), { p: [0, -0.01, -0.32], c: C.k });
    P.add('metal', G.box(0.06, 0.15, 0.09, 0.015), { p: [0, -0.13, -0.17], r: [0.15, 0, 0], c: C.m });
    P.add('metal', G.box(0.045, 0.11, 0.05, 0.012), { p: [0, -0.1, -0.02], r: [-0.25, 0, 0], c: C.k });
    P.add('metal', G.box(0.012, 0.05, 0.1, 0.004), { p: [0, -0.07, 0.03], c: C.k });
    P.add('metal', G.box(0.05, 0.1, 0.06, 0.012), { p: [0, -0.07, 0.25], r: [0.15, 0, 0], c: C.k });
    P.add('metal', G.cyl(0.045, 0.05, 0.3, 12), { p: [0, 0.02, 0.44], r: [HALF, 0, 0], c: C.d });
    P.add('metal', G.box(0.07, 0.06, 0.08, 0.015), { p: [0, 0.02, 0.62], c: C.k });
    P.add('metal', G.box(0.05, 0.06, 0.13, 0.012), { p: [0, 0.12, 0.02], c: C.k });
    P.add('metal', G.box(0.03, 0.04, 0.3, 0.008), { p: [0, 0.09, 0.0], c: C.m });
    for (let i = 0; i < 3; i++) P.add('g_orange', G.torus(0.05, 0.01, 6, 14), { p: [0, 0.02, 0.36 + i * 0.07] });
    P.add('g_orange', G.box(0.106, 0.012, 0.22, 0.003), { p: [0, -0.02, 0.06] });
    P.add('g_orange', G.cyl(0.022, 0.022, 0.01, 8), { p: [0, 0.12, 0.09], r: [HALF, 0, 0] });
    P.build(S.gun);
  }
  bone('mz', S.gun, [0, 0.02, 0.67]);
  flashBone(S.gun, [0, 0.02, 0.67], 1);
  return S.root;
}

class VanguardRig extends Biped {
  constructor() {
    super('vanguard', buildVanguard, VG);
    const B = this.B;
    this.hitboxes = [
      hb(B.head, 0, 0.15, 0.01, 0.17, 'head'),
      hb(B.torso, 0, 0.42, 0.0, 0.33, 'body'),
      hb(B.torso, 0, 0.14, 0, 0.22, 'body'),
      hb(B.torso, 0.38, 0.52, 0, 0.17, 'body'), hb(B.torso, -0.38, 0.52, 0, 0.17, 'body'),
      hb(B.torso, 0, 0.42, -0.26, 0.2, 'body'),
      hb(B.pelvis, 0, -0.05, 0, 0.21, 'body'),
    ];
    this.addLimbHB({ leg: 0.13, shin: 0.12, foot: 0.13, arm: 0.11, fore: 0.1 });
    this.addLineHB(B.gun, -0.3, 0.65, 0.09);
    this.muzzles = [B.mz];
    this.eyes = B.eye;
    this.aimW = 0;
  }
  onAttack() { this.startBurst(); }
  pose(dt, a, P, w) {
    const k = this._burst(dt);
    const hot = a.state === 'windup' || a.state === 'attack' || this.fireT >= 0;
    this.aimW = damp(this.aimW, hot ? 1 : 0, 9, dt);
    const aw = this.aimW;
    // low ready -> shouldered
    P.gp = lerp(0.42 + 0.05 * w, 0, aw) - k * 0.14 + this.jit * 0.3;
    P.gy = lerp(-0.02, 0.1, aw) + k * 0.01; P.gz = lerp(0, -0.04, aw) - k * 0.07; P.gx = lerp(0, 0.02, aw);
    P.lean += -k * 0.05 + aw * 0.06;
    P.headX += aw * 0.12; P.headZ += aw * 0.12; P.headY += aw * -0.12;
    P.crouch += aw * 0.05;
    P.fz[0] += aw * 0.12; P.fz[1] -= aw * 0.08;
    holdGun(this, P, _v.set(-0.5, -0.8, -0.4), _w.set(0.7, -0.6, -0.1));
  }
  post(dt, a) {
    const B = this.B, stun = this.stunW;
    const on = this.kick > 0.55;
    B.flash.children[0].visible = on;
    if (on) { B.flash.rotation.z = Math.random() * TAU; B.flash.scale.setScalar(0.8 + Math.random() * 0.5); }
    const fl = stun > 0.1 && Math.random() < 0.3 ? 0.2 : 1;
    this.inst.setGlow((1 + this.windW * 1.6 + this.kick * 0.8) * fl, 'g_orange');
  }
}

export const BUILDERS = {
  vanguard: () => new VanguardRig(),
  ...BUILDERS_B,
  ...BUILDERS_C,
};
