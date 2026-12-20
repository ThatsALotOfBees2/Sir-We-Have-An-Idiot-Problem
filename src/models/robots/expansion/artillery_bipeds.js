// Artillery family, legged gunners: sweeper ("Scythe"), salvo, lancer, tempest. See artillery.js.
import * as THREE from 'three';
import { G, Parts, bone, hb } from '../heavyKit.js';
import { ArtRig, armIK, inParent, clamp, lerp, smooth, damp, spring, noise1, TAU } from './artillery_base.js';

const _v = new THREE.Vector3();
const HALF = Math.PI / 2;

// ============================================================================ SWEEPER "Scythe"
// Upright one-armed biped; a big gimballed laser emitter with a crescent heat-sink blade rides the right shoulder.
const SW = { ivory: 0xd6cfbf, ivoryDk: 0xa29a88, crimson: 0x8a1a20, crimsonDk: 0x5e1216, steel: 0x50565e, dark: 0x26292d, bare: 0x9aa0a6, black: 0x161719 };
const SWC = { hipY: 0.95, L1: 0.48, L2: 0.46, ank: 0.09, hipX: 0.17, footX: 0.19 };

function bipedLegGeo(B, pre, C, o) {
  // o: {L1, L2, ank, tw (thigh width), sw (shin width), foot:[w, l], knee: 'fwd'|'back', slotT, slotS}
  for (const n of ['L', 'R']) {
    const s = n === 'L' ? 1 : -1;
    const T = new Parts(0.9);
    T.add(o.slotT || 'paint', G.cyl(o.tw * 0.42, o.tw * 0.42, o.tw * 1.05, 14), { r: [0, 0, HALF], c: C.dark });
    T.add(o.slotT || 'paint', G.taper(o.tw, o.tw * 0.8, o.L1 * 0.78, o.tw * 1.05, o.tw * 0.85), { p: [s * 0.01, -o.L1 * 0.45, 0], c: C.main, flat: true });
    T.add(o.slotT || 'paint', G.plate(o.tw * 0.75, o.L1 * 0.5, 0.05, 0.04), { p: [0, -o.L1 * 0.45, o.tw * 0.5], r: [0.05, 0, 0], c: C.accent });
    T.add(o.slotT || 'paint', G.cyl(o.sw * 0.45, o.sw * 0.45, o.sw * 1.1, 12), { p: [0, -o.L1, 0], r: [0, 0, HALF], c: C.dark });
    T.build(B['th' + n]);
    const S = new Parts(0.9);
    S.add('metal', G.taper(o.sw * 0.9, o.sw * 0.7, o.L2 * 0.8, o.sw, o.sw * 0.8), { p: [0, -o.L2 * 0.47, 0], c: C.steel, flat: true });
    S.add('metal', G.plate(o.sw * 0.8, o.L2 * 0.62, 0.05, 0.05), { p: [0, -o.L2 * 0.42, (o.knee === 'back' ? -1 : 1) * o.sw * 0.52], r: [0, o.knee === 'back' ? Math.PI : 0, 0], c: C.main });
    S.add('metal', G.cyl(0.025, 0.025, o.L2 * 0.6, 6), { p: [0, -o.L2 * 0.45, (o.knee === 'back' ? 1 : -1) * o.sw * 0.55], c: C.bare });
    S.add('metal', G.cyl(o.sw * 0.38, o.sw * 0.38, o.sw * 0.9, 12), { p: [0, -o.L2, 0], r: [0, 0, HALF], c: C.dark });
    S.build(B['sn' + n]);
    const F = new Parts(0.9);
    const [fw, fl] = o.foot;
    F.add('metal', G.box(fw, 0.09, fl * 0.55, 0.03), { p: [0, -o.ank + 0.045, fl * 0.12], c: C.dark });
    F.add('metal', G.box(fw * 0.42, 0.08, fl * 0.42, 0.03), { p: [fw * 0.26, -o.ank + 0.04, fl * 0.5], r: [0, -0.18, 0], c: C.steel });
    F.add('metal', G.box(fw * 0.42, 0.08, fl * 0.42, 0.03), { p: [-fw * 0.26, -o.ank + 0.04, fl * 0.5], r: [0, 0.18, 0], c: C.steel });
    F.add('metal', G.box(fw * 0.5, 0.08, fl * 0.3, 0.03), { p: [0, -o.ank + 0.04, -fl * 0.28], c: C.steel });
    F.add('metal', G.box(fw * 0.7, 0.06, fl * 0.35, 0.02), { p: [0, -o.ank + 0.11, fl * 0.15], c: C.main });
    F.build(B['ft' + n]);
  }
}

function legBones(B, pelvis, hipX, thY, L1, L2) {
  for (const n of ['L', 'R']) {
    const s = n === 'L' ? 1 : -1;
    B['th' + n] = bone('th' + n, pelvis, [s * hipX, thY, 0]);
    B['sn' + n] = bone('sn' + n, B['th' + n], [0, -L1, 0]);
    B['ft' + n] = bone('ft' + n, B['sn' + n], [0, -L2, 0]);
  }
}

function buildSweeper() {
  const root = new THREE.Group(), B = {}, C = SW;
  const pelvis = bone('pelvis', root, [0, SWC.hipY, 0]);
  {
    const P = new Parts(0.8);
    P.add('metal', G.box(0.44, 0.2, 0.28, 0.05), { c: C.steel });
    P.add('metal', G.taper(0.3, 0.16, 0.2, 0.1, 0.08), { p: [0, -0.12, 0.13], r: [0.2, 0, 0], c: C.ivory });
    P.add('metal', G.box(0.36, 0.14, 0.08, 0.03), { p: [0, -0.02, -0.16], c: C.ivoryDk });
    P.add('metal', G.cyl(0.12, 0.15, 0.16, 14), { p: [0, 0.14, 0], c: C.dark });
    P.build(pelvis);
  }
  legBones(B, pelvis, SWC.hipX, -0.05, SWC.L1, SWC.L2);
  const torso = bone('torso', pelvis, [0, 0.12, 0]);
  {
    const P = new Parts(0.7);
    const front = [[-0.17, 0.1], [0.17, 0.1], [0.3, 0.36], [0.33, 0.62], [0.22, 0.8], [-0.22, 0.8], [-0.33, 0.62], [-0.3, 0.36]];
    P.add('paint', G.extrude(front, 0.46, 0.06, 2), { p: [0, 0, -0.02], c: C.ivory });
    P.add('paint', G.taper(0.5, 0.36, 0.34, 0.16, 0.12), { p: [0, 0.56, 0.23], r: [-0.18, 0, 0], c: C.ivory, flat: true });
    P.add('paint', G.plate(0.34, 0.24, 0.05, 0.07), { p: [0.03, 0.52, 0.31], r: [-0.18, 0, 0], c: C.crimson });
    P.add('paint', G.plate(0.26, 0.12, 0.05, 0.03), { p: [0, 0.26, 0.22], r: [0.35, 0, 0], c: C.crimsonDk });
    P.add('paint', G.plate(0.5, 0.4, 0.05, 0.06), { p: [0, 0.5, -0.26], c: C.ivoryDk });
    P.add('metal', G.cyl(0.15, 0.17, 0.2, 14), { p: [0, 0.06, 0], c: C.dark });
    for (let i = 0; i < 3; i++) P.add('metal', G.torus(0.165, 0.02, 6, 18), { p: [0, 0.02 + i * 0.06, 0], r: [HALF, 0, 0], c: C.bare });
    // right-side power cell + right shoulder gimbal mount
    P.add('metal', G.box(0.32, 0.46, 0.24, 0.05), { p: [-0.16, 0.48, -0.3], c: C.dark });
    for (let i = 0; i < 4; i++) P.add('metal', G.box(0.3, 0.025, 0.04, 0.008), { p: [-0.16, 0.34 + i * 0.09, -0.43], c: C.bare });
    P.add('paint', G.box(0.26, 0.24, 0.34, 0.05), { p: [-0.36, 0.62, -0.02], c: C.ivoryDk });
    P.add('metal', G.cyl(0.08, 0.1, 0.16, 12), { p: [-0.34, 0.76, -0.02], c: C.steel });
    P.add('metal', G.hose([[-0.2, 0.62, -0.42], [-0.38, 0.74, -0.36], [-0.44, 0.88, -0.16]], 0.035, 7), { c: C.black });
    // left shoulder ball + collar
    P.add('metal', G.sphere(0.11, 12, 8), { p: [0.33, 0.62, 0], c: C.dark });
    P.add('metal', G.torus(0.12, 0.035, 6, 16), { p: [0.06, 0.78, 0.06], r: [HALF - 0.3, 0, 0], c: C.dark });
    P.add('paint', G.box(0.04, 0.3, 0.3, 0.01), { p: [0.3, 0.45, 0], c: C.crimson });
    P.build(torso);
    const E = new Parts(1);
    E.add('g_orange', G.box(0.26, 0.36, 0.02, 0.005), { p: [-0.16, 0.48, -0.425] });
    E.add('g_orange', G.box(0.02, 0.18, 0.02, 0.005), { p: [0.18, 0.52, 0.3], r: [-0.12, 0, 0] });
    E.build(torso);
  }
  const head = bone('head', torso, [0.07, 0.8, 0.08]); head.scale.setScalar(1.35);
  {
    const P = new Parts(1.2);
    P.add('metal', G.extrude([[-0.12, -0.06], [0.1, -0.08], [0.16, 0.02], [0.08, 0.13], [-0.12, 0.12]], 0.2, 0.03), { r: [0, -HALF, 0], c: C.ivory });
    P.add('metal', G.box(0.21, 0.04, 0.06, 0.012), { p: [0, 0.02, 0.13], c: C.black });
    P.add('metal', G.box(0.04, 0.14, 0.2, 0.015), { p: [0, 0.16, -0.02], c: C.crimson });
    P.add('metal', G.cyl(0.008, 0.008, 0.26, 5), { p: [-0.08, 0.22, -0.08], r: [-0.3, 0, 0], c: C.bare });
    P.build(head);
    const E = new Parts(1);
    E.add('g_red', G.box(0.17, 0.022, 0.02, 0.005), { p: [0, 0.02, 0.165] });
    E.add('g_red', G.cyl(0.025, 0.025, 0.02, 10), { p: [0.05, 0.02, 0.17], r: [HALF, 0, 0] });
    E.build(head);
  }
  bone('eye', head, [0.05, 0.02, 0.18]);
  // gimbal: yaw yoke on the shoulder, pitch cradle carries the emitter
  const gy = bone('gy', torso, [-0.34, 0.84, -0.02]);
  {
    const P = new Parts(1);
    P.add('metal', G.cyl(0.13, 0.13, 0.06, 18), { c: C.steel });
    P.add('metal', G.box(0.5, 0.05, 0.14, 0.02), { p: [0, 0.04, 0], c: C.dark });
    P.add('metal', G.box(0.05, 0.22, 0.13, 0.02), { p: [0.23, 0.14, 0], c: C.dark });
    P.add('metal', G.box(0.05, 0.22, 0.13, 0.02), { p: [-0.23, 0.14, 0], c: C.dark });
    P.build(gy);
  }
  const gp = bone('gp', gy, [0, 0.18, 0]);
  {
    const P = new Parts(1);
    P.add('paint', G.cyl(0.16, 0.18, 0.8, 18), { p: [0, 0, 0.05], r: [HALF, 0, 0], c: C.ivory });
    P.add('paint', G.lathe([[0.15, 0], [0.24, 0.12], [0.25, 0.2], [0.19, 0.22]], 22), { p: [0, 0, 0.42], r: [HALF, 0, 0], c: C.crimson });
    P.add('paint', G.box(0.3, 0.26, 0.26, 0.05), { p: [0, 0.02, -0.42], c: C.ivoryDk });
    for (let i = 0; i < 5; i++) P.add('metal', G.cyl(0.205, 0.205, 0.035, 18), { p: [0, 0, -0.22 + i * 0.11], r: [HALF, 0, 0], c: C.dark });
    P.add('metal', G.cyl(0.065, 0.065, 0.5, 12), { r: [0, 0, HALF], c: C.steel });
    // crescent heat-sink "scythe" blade over the barrel
    P.add('paint', G.torus(0.32, 0.035, 6, 20, Math.PI * 0.85), { p: [0, 0.02, -0.02], r: [0, HALF, 0.15], s: [1, 1, 1], c: C.crimson });
    for (let i = 0; i < 5; i++) { const a = 0.35 + i * 0.5; P.add('metal', G.box(0.02, 0.16, 0.06, 0.005), { p: [0, Math.sin(a) * 0.24, -Math.cos(a) * 0.24], r: [-(a - HALF), 0, 0], c: C.bare }); }
    P.add('metal', G.box(0.06, 0.1, 0.3, 0.02), { p: [-0.19, -0.05, -0.1], c: C.dark });
    P.build(gp);
    const E = new Parts(1);
    E.add('g_red', G.cyl(0.15, 0.15, 0.03, 20), { p: [0, 0, 0.6], r: [HALF, 0, 0] });
    E.add('g_red', G.box(0.22, 0.03, 0.02, 0.005), { p: [0, 0.07, -0.555] });
    E.add('g_red', G.box(0.22, 0.03, 0.02, 0.005), { p: [0, -0.01, -0.555] });
    E.build(gp);
  }
  // single left arm (stabiliser claw)
  const shL = bone('shL', torso, [0.36, 0.62, 0]);
  {
    const P = new Parts(0.9);
    P.add('paint', G.sphere(0.17, 14, 8, 0, TAU, 0, HALF), { p: [0.03, 0.02, 0], s: [1, 0.8, 1.15], c: C.ivory });
    P.add('paint', G.box(0.12, 0.36, 0.13, 0.04), { p: [0, -0.2, 0], c: C.dark });
    P.add('paint', G.plate(0.14, 0.24, 0.04, 0.03), { p: [0.07, -0.2, 0], r: [0, HALF, 0], c: C.crimson });
    P.build(shL);
  }
  const faL = bone('faL', shL, [0, -0.4, 0]);
  {
    const P = new Parts(0.9);
    P.add('metal', G.cyl(0.06, 0.06, 0.15, 10), { r: [0, 0, HALF], c: C.dark });
    P.add('metal', G.taper(0.13, 0.1, 0.36, 0.14, 0.1), { p: [0, -0.2, 0], c: C.ivory, flat: true });
    for (const a of [0, 2.1, 4.2]) P.add('metal', G.box(0.03, 0.14, 0.04, 0.01), { p: [Math.sin(a) * 0.05, -0.44, Math.cos(a) * 0.05], r: [Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35], c: C.steel });
    P.build(faL);
  }
  bipedLegGeo(B, '', { main: C.ivory, accent: C.crimson, dark: C.dark, steel: C.steel, bare: C.bare }, { L1: SWC.L1, L2: SWC.L2, ank: SWC.ank, tw: 0.17, sw: 0.14, foot: [0.24, 0.42] });
  return root;
}

class SweeperRig extends ArtRig {
  constructor() {
    super('sweeper', buildSweeper);
    const B = this.B;
    this.setupBiped({ hipY: SWC.hipY, L1: SWC.L1, L2: SWC.L2, ank: SWC.ank, footX: SWC.footX, footZ: 0.02, knee: true, bob: 0.05, sway: 0.04, gait: { stride: 1.0, strideK: 0.3, maxStride: 1.8, duty: 0.6, lift: 0.17 } });
    B.shL.rotation.order = 'YXZ';
    this.hitboxes = [
      hb(B.head, 0, 0.03, 0.02, 0.2, 'head'),
      hb(B.torso, 0, 0.2, 0, 0.26, 'body'), hb(B.torso, 0.2, 0.68, -0.12, 0.24, 'body'),
      hb(B.torso, 0, 0.45, -0.02, 0.36, 'body'),
      hb(B.torso, -0.12, 0.48, -0.32, 0.3, 'body'),
      hb(B.pelvis, 0, 0, 0, 0.24, 'body'),
      hb(B.gp, 0, 0.02, 0.05, 0.26, 'body'), hb(B.gp, 0, 0, 0.45, 0.22, 'body'),
      hb(B.snL, 0, -0.22, 0, 0.12, 'limb'), hb(B.snR, 0, -0.22, 0, 0.12, 'limb'),
      hb(B.ftL, 0, -0.04, 0.08, 0.16, 'limb'), hb(B.ftR, 0, -0.04, 0.08, 0.16, 'limb'),
    ];
    this.muzzles = [bone('mz', B.gp, [0, 0, 0.64])];
    this.eyes = B.eye;
    this.torYaw = 0; this.gimY = 0; this.gimP = 0; this.beam = 0;
    this.deathDuration = 4.0;
  }
  onAttack() { this.recoil.v -= 4; }
  animate(dt, a) {
    const B = this.B, c = this.pre(dt, a), t = c.t;
    // the emitter must follow the sweep every frame: very stiff tracking while channelling
    const k = c.atk ? 22 : a.state === 'windup' ? 9 : 4;
    const ay = a.state === 'idle' && !a.moving ? Math.sin(t * 0.45) * 0.5 : clamp(a.aimYaw || 0, -1.8, 1.8);
    this.aimY = damp(this.aimY, ay, k, dt);
    this.aimP = damp(this.aimP, clamp(a.aimPitch || 0, -0.45, 0.6), k, dt);
    this.beam = damp(this.beam, c.atk ? 1 : 0, c.atk ? 14 : 5, dt);
    this.bipedLegs(dt, a, c.wind * 0.07 + this.beam * 0.05 + c.fl * 0.03, c.wind * 0.12, -c.wind * 0.08);
    const w = c.w, ph = c.ph;
    this.torYaw = this.aimY * 0.4;
    B.torso.rotation.set(0.06 + 0.04 * w + c.breathe - c.wind * 0.08 + c.fl * 0.28 * c.fdz + c.jit + this.recoil.x * 0.02,
      this.torYaw - 0.08 * w * Math.sin(ph), -c.fl * 0.25 * c.fdx + c.jit * 0.5);
    B.head.rotation.set(-0.06 - this.aimP * 0.4 + c.jit, this.aimY * 0.5, 0);
    this.gimY = this.aimY - this.torYaw;
    B.gy.rotation.y = this.gimY + c.jit * 0.5;
    const tremble = (c.wind + this.beam) * Math.sin(t * 53) * 0.006;
    B.gp.rotation.x = -this.aimP - 0.05 * (1 - c.wind - this.beam) + tremble + noise1(t * 30) * 0.004 * this.beam + this.recoil.x * 0.01;
    // left arm: walk swing; braces forward while firing
    const brace = Math.max(c.wind, this.beam);
    const swing = Math.sin(ph + Math.PI) * 0.4 * w;
    B.shL.rotation.set(lerp(-0.1 + swing + c.breathe, -0.85, brace), lerp(0, -0.35, brace), lerp(0.12, 0.3, brace) + c.jit);
    B.faL.rotation.set(lerp(-0.3 - 0.2 * w, -0.5, brace) + c.stun * noise1(t * 17) * 0.3, 0, 0);
    // glows
    const charge = c.wind * (1.5 + 0.6 * Math.sin(t * 30)) + this.beam * (2.6 + 0.5 * noise1(t * 40));
    this.eyeGlow('g_red', 1 + charge);
    this.inst.setGlow(1 + c.wind * 1.2 + this.beam * 0.8, 'g_orange');
  }
  onDie() {
    this.initBipedDeath({ pivot: 0.55, T0: 0.5, T1: 1.3, sit: 0.55, torsoX: -0.3, eyes: 'g_red', glows: ['g_orange'], arms: ['shL'],
      detach: [{ n: 'gp', v: [1.5, 3.5, 1.5], w: [3, 4, 2], r: 0.22 }, { n: 'head', v: [2, 3, 1.5], w: [5, 2, 3], r: 0.12 }] });
  }
  deathUpdate(dt, t) { this.bipedDeath(dt, t); }
}

// ============================================================================ SALVO
// Reverse-knee chicken walker, no arms; a boxy six-tube rocket rack rides on a turntable on its back.
const SV = { sand: 0xb39866, sandDk: 0x84703f, black: 0x1b1c1d, steel: 0x4e5258, dark: 0x2a2c2e, bare: 0x9a9890, orange: 0xc8561c };
const SVC = { hipY: 0.92, L1: 0.46, L2: 0.6, ank: 0.11, hipX: 0.5, footX: 0.52 };
const TUBES = []; for (let r = 0; r < 2; r++) for (let k = 0; k < 3; k++) TUBES.push([(k - 1) * 0.31, (r - 0.5) * 0.28]);

function buildSalvo() {
  const root = new THREE.Group(), B = {}, C = SV;
  const pelvis = bone('pelvis', root, [0, SVC.hipY, 0]);
  {
    const P = new Parts(0.7);
    const prof = [[-0.5, -0.24], [0.38, -0.28], [0.62, -0.04], [0.5, 0.24], [-0.42, 0.3], [-0.6, 0.04]];
    P.add('paint', G.extrude(prof, 1.0, 0.06, 2), { r: [0, -HALF, 0], c: C.sand });
    P.add('paint', G.plate(0.95, 0.36, 0.08, 0.08), { p: [0.55, -0.02, 0], r: [0, HALF, 0], c: C.sandDk });
    P.add('paint', G.plate(0.95, 0.36, 0.08, 0.08), { p: [-0.55, -0.02, 0], r: [0, HALF, 0], c: C.sandDk });
    P.add('metal', G.cyl(0.2, 0.2, 1.24, 16), { p: [0, -0.06, 0], r: [0, 0, HALF], c: C.dark });
    P.add('metal', G.box(0.5, 0.2, 0.4, 0.04), { p: [0, -0.32, -0.05], c: C.dark });
    for (let i = 0; i < 4; i++) P.add('metal', G.box(0.46, 0.02, 0.03, 0.006), { p: [0, -0.38 + i * 0.05, 0.16], c: C.bare });
    P.add('metal', G.cyl(0.3, 0.32, 0.08, 20), { p: [0, 0.3, -0.12], c: C.steel });
    P.add('metal', G.box(0.4, 0.2, 0.2, 0.04), { p: [0, 0.05, 0.56], c: C.black });
    P.add('metal', G.cyl(0.08, 0.1, 0.25, 10), { p: [0.3, 0.32, -0.5], r: [-0.4, 0, 0], c: C.dark });
    P.add('metal', G.cyl(0.08, 0.1, 0.25, 10), { p: [-0.3, 0.32, -0.5], r: [-0.4, 0, 0], c: C.dark });
    P.add('metal', G.hose([[0.25, 0.1, -0.45], [0.3, 0.3, -0.3], [0.16, 0.34, -0.2]], 0.03, 6), { c: C.black });
    P.add('hazard', G.box(0.04, 0.09, 0.8, 0.01), { p: [0.595, 0.12, 0], c: 0xffffff, uvMul: [1, 4] });
    P.add('hazard', G.box(0.04, 0.09, 0.8, 0.01), { p: [-0.595, 0.12, 0], c: 0xffffff, uvMul: [1, 4] });
    P.build(pelvis);
  }
  legBones(B, pelvis, SVC.hipX, -0.06, SVC.L1, SVC.L2);
  bone('torso', pelvis, [0, 0, 0]);
  const head = bone('head', pelvis, [0, 0.02, 0.64]);
  {
    const P = new Parts(1.2);
    P.add('metal', G.sphere(0.16, 16, 12), { s: [1.2, 0.85, 1], c: C.steel });
    P.add('metal', G.box(0.32, 0.08, 0.1, 0.02), { p: [0, 0.01, 0.12], c: C.black });
    P.add('metal', G.box(0.36, 0.04, 0.2, 0.01), { p: [0, 0.12, 0.02], c: C.sandDk });
    P.build(head);
    const E = new Parts(1);
    for (const x of [-0.09, 0, 0.09]) E.add('g_red', G.cyl(x ? 0.022 : 0.03, x ? 0.022 : 0.03, 0.02, 10), { p: [x, 0.01, 0.175], r: [HALF, 0, 0] });
    E.build(head);
  }
  bone('eye', head, [0, 0.01, 0.18]);
  const ry = bone('ry', pelvis, [0, 0.34, -0.12]);
  {
    const P = new Parts(1);
    P.add('metal', G.cyl(0.26, 0.28, 0.08, 18), { c: C.dark });
    P.add('metal', G.box(0.14, 0.22, 0.3, 0.03), { p: [0.49, 0.12, 0], c: C.steel });
    P.add('metal', G.box(0.14, 0.22, 0.3, 0.03), { p: [-0.49, 0.12, 0], c: C.steel });
    P.add('metal', G.box(1.12, 0.06, 0.2, 0.02), { p: [0, 0.05, 0], c: C.steel });
    P.build(ry);
  }
  const rk = bone('rk', ry, [0, 0.24, -0.02]);
  {
    const P = new Parts(0.8);
    const W = 1.04, H = 0.62, L = 1.0, Z = 0.12;
    P.add('paint', G.box(W, 0.06, L, 0.02), { p: [0, H / 2, Z], c: C.sand });
    P.add('paint', G.box(W, 0.06, L, 0.02), { p: [0, -H / 2, Z], c: C.sandDk });
    P.add('paint', G.plate(L, H, 0.06, 0.08), { p: [W / 2, 0, Z], r: [0, HALF, 0], c: C.sand });
    P.add('paint', G.plate(L, H, 0.06, 0.08), { p: [-W / 2, 0, Z], r: [0, HALF, 0], c: C.sand });
    P.add('paint', G.box(W - 0.06, H - 0.06, 0.06, 0.02), { p: [0, 0, Z - L / 2 + 0.03], c: C.sandDk });
    for (const [x, y] of TUBES) {
      P.add('metal', G.cyl(0.11, 0.11, L - 0.04, 14, true), { p: [x, y, Z], r: [HALF, 0, 0], c: C.dark });
      P.add('metal', G.torus(0.11, 0.018, 6, 14), { p: [x, y, Z + L / 2 - 0.02], c: C.bare });
      P.add('metal', G.cone(0.085, 0.14, 10), { p: [x, y, Z + L / 2 - 0.16], r: [HALF, 0, 0], c: C.orange });
    }
    P.add('metal', G.box(W - 0.1, 0.02, 0.04, 0.005), { p: [0, 0, Z + L / 2 - 0.02], c: C.dark });
    P.add('metal', G.box(0.02, H - 0.1, 0.04, 0.005), { p: [0.155, 0, Z + L / 2 - 0.02], c: C.dark });
    P.add('metal', G.box(0.02, H - 0.1, 0.04, 0.005), { p: [-0.155, 0, Z + L / 2 - 0.02], c: C.dark });
    P.add('hazard', G.box(0.08, 0.02, L * 0.9, 0.005), { p: [0.3, H / 2 + 0.035, Z], c: 0xffffff, uvMul: [1, 6] });
    P.add('hazard', G.box(0.08, 0.02, L * 0.9, 0.005), { p: [-0.3, H / 2 + 0.035, Z], c: 0xffffff, uvMul: [1, 6] });
    P.add('metal', G.box(0.22, 0.12, 0.28, 0.03), { p: [0.2, H / 2 + 0.08, Z - 0.3], c: C.dark });
    P.add('metal', G.cyl(0.01, 0.01, 0.3, 5), { p: [-0.4, H / 2 + 0.15, Z - 0.4], c: C.bare });
    P.build(rk);
    const E = new Parts(1);
    for (const [x, y] of TUBES) E.add('g_orange', G.cyl(0.05, 0.05, 0.02, 10), { p: [x, y, Z + L / 2 - 0.09], r: [HALF, 0, 0] });
    E.add('g_orange', G.box(0.1, 0.03, 0.02, 0.005), { p: [0.2, H / 2 + 0.08, Z - 0.155] });
    E.build(rk);
  }
  const flash = bone('flash', rk, [0, 0, 0.62]);
  { const P = new Parts(1); P.add('g_amber', G.cone(0.16, 0.55, 10), { p: [0, 0, 0.27], r: [HALF, 0, 0] }); P.add('g_amber', G.sphere(0.1, 8, 6), {}); P.build(flash); }
  bipedLegGeo(B, '', { main: C.sand, accent: C.sandDk, dark: C.dark, steel: C.steel, bare: C.bare }, { L1: SVC.L1, L2: SVC.L2, ank: SVC.ank, tw: 0.2, sw: 0.15, foot: [0.32, 0.5], knee: 'back' });
  return root;
}

class SalvoRig extends ArtRig {
  constructor() {
    super('salvo', buildSalvo);
    const B = this.B;
    this.setupBiped({ hipY: SVC.hipY, L1: SVC.L1, L2: SVC.L2, ank: SVC.ank, footX: SVC.footX, footZ: 0.06, knee: false, bob: 0.07, sway: 0.05, heavy: true, gait: { stride: 0.9, strideK: 0.3, maxStride: 1.6, duty: 0.6, lift: 0.17 } });
    this.hitboxes = [
      hb(B.head, 0, 0, 0.02, 0.21, 'head'),
      hb(B.pelvis, 0, 0.0, 0.1, 0.52, 'body'),
      hb(B.rk, 0.3, 0, -0.18, 0.45, 'body'), hb(B.rk, -0.3, 0, -0.18, 0.45, 'body'),
      hb(B.rk, 0.3, 0, 0.42, 0.45, 'body'), hb(B.rk, -0.3, 0, 0.42, 0.45, 'body'),
      hb(B.pelvis, 0.42, 0, 0.35, 0.32, 'body'), hb(B.pelvis, -0.42, 0, 0.35, 0.32, 'body'),
      hb(B.ftL, 0, -0.05, 0.1, 0.2, 'limb'), hb(B.ftR, 0, -0.05, 0.1, 0.2, 'limb'),
      hb(B.pelvis, 0.42, -0.02, -0.25, 0.3, 'body'), hb(B.pelvis, -0.42, -0.02, -0.25, 0.3, 'body'),
      hb(B.snL, 0, -0.3, 0, 0.13, 'limb'), hb(B.snR, 0, -0.3, 0, 0.13, 'limb'),
    ];
    this.muzzles = TUBES.map(([x, y], i) => bone('mz' + i, B.rk, [x, y, 0.66]));
    this.eyes = B.eye;
    B.flash.scale.setScalar(0.001);
    this.elev = 0.1; this.seq = -1; this.seqT = 0; this.shot = 0; this.flashT = -1;
    this.smoke = this.fx('smoke', 30);
    this.deathDuration = 4.2;
  }
  onAttack() {
    // one call = one volley (six tubes, 0.15 s apart); repeated calls while a volley runs restart the ripple
    this.seq = 0; this.seqT = 0; this._fire(0);
  }
  _fire(i) {
    const B = this.B, [x, y] = TUBES[i];
    B.flash.position.set(x, y, 0.62);
    this.flashT = 0; this.recoil.v -= 3;
    const p = this.localPos(B.rk, undefined, x, y, -0.45);
    this.smoke.emit(p.x, p.y, p.z, 3, { spread: 0.6, up: 0.6, life: 1.2, color: [0.4, 0.38, 0.34], jitter: 0.2 });
  }
  animate(dt, a) {
    const B = this.B, c = this.pre(dt, a), t = c.t;
    if (this.seq >= 0) {
      this.seqT += dt;
      const n = Math.floor(this.seqT / 0.15);
      if (n > this.seq && n < TUBES.length) { this.seq = n; this._fire(n); }
      if (this.seqT > TUBES.length * 0.15 + 0.3) this.seq = -1;
    }
    let fs = 0;
    if (this.flashT >= 0) { this.flashT += dt; fs = Math.max(0, 1 - this.flashT / 0.09); if (this.flashT > 0.12) this.flashT = -1; }
    B.flash.scale.set(fs + 0.001, fs + 0.001, fs * 1.4 + 0.001);
    const firing = this.seq >= 0 || c.atk;
    this.aim(dt, a, 4, 1.2, -0.2, 0.7);
    this.bipedLegs(dt, a, c.wind * 0.12 + c.fl * 0.04 - this.recoil.x * 0.01);
    const w = c.w, ph = c.ph;
    B.pelvis.rotation.x = 0.04 * w * Math.cos(2 * ph) + c.wind * 0.06 - c.fl * 0.2 * c.fdz + c.breathe * 0.5 + c.jit;
    B.pelvis.rotation.z += -c.fl * 0.15 * c.fdx;
    B.head.rotation.set(-this.aimP * 0.5 + Math.sin(t * 0.7) * 0.1 * (1 - w), this.aimY * 0.7 + Math.sin(t * 0.5) * 0.4 * (1 - c.wind) * (1 - w), 0);
    const want = c.wind > 0.02 || firing ? 0.4 + this.aimP * 0.6 : 0.08;
    this.elev = damp(this.elev, want, 3.5, dt);
    B.ry.rotation.y = this.aimY * (c.wind > 0.02 || firing ? 0.8 : 0.2) + c.jit;
    B.rk.rotation.x = -this.elev - this.recoil.x * 0.015 + Math.sin(ph * 2) * 0.02 * w + c.jit;
    this.eyeGlow('g_red', 1 + c.wind * 0.6);
    this.inst.setGlow(0.5 + c.wind * 1.4 + fs * 2 + (firing ? 0.6 : 0), 'g_orange');
  }
  onDie() {
    this.initBipedDeath({ pivot: 0.7, T0: 0.4, T1: 1.15, sit: 0.5, torsoX: 0.2, eyes: 'g_red', glows: ['g_orange'], ang: 1.3,
      detach: [{ n: 'ry', v: [2, 4.5, 2], w: [2, 3, 4], r: 0.35 }, { n: 'head', v: [3, 2.5, 1], w: [5, 1, 3], r: 0.15 }] });
    this.B.flash.scale.setScalar(0.001);
  }
  deathUpdate(dt, t) {
    this.bipedDeath(dt, t);
    // rockets cook off from the falling rack
    if (t > 0.3 && t < 2.6 && Math.random() < dt * 5) {
      const [x, y] = TUBES[Math.floor(Math.random() * 6)];
      const p = this.localPos(this.B.rk, undefined, x, y, 0.6);
      this.embers.emit(p.x, Math.max(0.3, p.y), p.z, 12, { spread: 2.5, up: 3, life: 0.6, color: [1, 0.6, 0.2] });
    }
  }
}

// ============================================================================ LANCER
// Gaunt stilt-legged biped with a lance-shaped head; both hands brace a 2.4 m twin-rail gun that charges cyan.
const LN = { slate: 0x6d7c8c, slateDk: 0x46525f, dark: 0x22262b, steel: 0x5a6068, bare: 0xa0a6ac, black: 0x141518, white: 0xc8ccd0 };
const LNC = { hipY: 1.14, L1: 0.57, L2: 0.56, ank: 0.07, hipX: 0.12, footX: 0.14, UA: 0.36, FA: 0.38 };

function buildLancer() {
  const root = new THREE.Group(), B = {}, C = LN;
  const pelvis = bone('pelvis', root, [0, LNC.hipY, 0]);
  {
    const P = new Parts(0.8);
    P.add('metal', G.box(0.3, 0.15, 0.2, 0.04), { c: C.steel });
    P.add('metal', G.taper(0.2, 0.1, 0.18, 0.08, 0.06), { p: [0, -0.1, 0.1], r: [0.2, 0, 0], c: C.slate });
    P.add('metal', G.cyl(0.05, 0.06, 0.18, 10), { p: [0, 0.14, -0.02], c: C.dark });
    P.build(pelvis);
  }
  legBones(B, pelvis, LNC.hipX, -0.04, LNC.L1, LNC.L2);
  const torso = bone('torso', pelvis, [0, 0.14, -0.02]);
  {
    const P = new Parts(0.8);
    // hunched narrow chest (side profile) + exposed spine/ribs
    const prof = [[-0.16, 0.18], [0.1, 0.14], [0.22, 0.36], [0.2, 0.56], [0.06, 0.68], [-0.16, 0.66], [-0.22, 0.42]];
    P.add('paint', G.extrude(prof, 0.42, 0.05, 2), { r: [0, -HALF, 0], c: C.slate });
    P.add('paint', G.plate(0.3, 0.22, 0.05, 0.06), { p: [0, 0.46, 0.21], r: [-0.25, 0, 0], c: C.slateDk });
    P.add('metal', G.cyl(0.05, 0.05, 0.3, 8), { p: [0, 0.06, -0.02], c: C.dark });
    for (let i = 0; i < 4; i++) P.add('metal', G.box(0.28 - i * 0.02, 0.025, 0.18, 0.008), { p: [0, 0.02 + i * 0.05, 0.0], c: C.bare });
    for (let i = 0; i < 3; i++) P.add('metal', G.plate(0.04, 0.3 - i * 0.05, 0.22, 0.03), { p: [0, 0.5 - i * 0.02, -0.26 - i * 0.05], r: [0, HALF, -0.3], c: C.dark });
    P.add('metal', G.box(0.2, 0.26, 0.14, 0.03), { p: [0, 0.42, -0.24], c: C.steel });
    P.add('metal', G.sphere(0.07, 10, 8), { p: [0.24, 0.55, 0], c: C.dark });
    P.add('metal', G.sphere(0.07, 10, 8), { p: [-0.24, 0.55, 0], c: C.dark });
    P.add('metal', G.cyl(0.04, 0.05, 0.2, 8), { p: [0, 0.7, 0.07], r: [0.5, 0, 0], c: C.dark });
    P.add('metal', G.hose([[0.08, 0.36, -0.3], [-0.12, 0.32, -0.12], [-0.2, 0.3, 0.12]], 0.025, 6), { c: C.black });
    P.build(torso);
  }
  const head = bone('head', torso, [0, 0.78, 0.12]);
  {
    const P = new Parts(1.2);
    // lance-tip helm: long tapered wedge forward, twin rear spikes
    P.add('metal', G.extrude([[-0.12, -0.06], [0.06, -0.08], [0.24, -0.02], [0.06, 0.08], [-0.12, 0.09]], 0.14, 0.025), { r: [0, -HALF, 0], c: C.slate });
    P.add('metal', G.box(0.15, 0.03, 0.2, 0.01), { p: [0, 0.075, -0.03], c: C.slateDk });
    P.add('metal', G.box(0.02, 0.15, 0.03, 0.006), { p: [0.06, 0.13, -0.12], r: [-0.5, 0, 0.2], c: C.bare });
    P.add('metal', G.box(0.02, 0.15, 0.03, 0.006), { p: [-0.06, 0.13, -0.12], r: [-0.5, 0, -0.2], c: C.bare });
    P.add('metal', G.box(0.145, 0.07, 0.12, 0.01), { p: [0, -0.01, 0.06], c: C.black });
    P.build(head);
    const E = new Parts(1);
    for (let i = 0; i < 3; i++) E.add('g_red', G.cyl(0.016, 0.016, 0.02, 8), { p: [0.073, 0.02 - i * 0.03, 0.04 + i * 0.02], r: [0, 0, HALF] });
    for (let i = 0; i < 3; i++) E.add('g_red', G.cyl(0.016, 0.016, 0.02, 8), { p: [-0.073, 0.02 - i * 0.03, 0.04 + i * 0.02], r: [0, 0, HALF] });
    E.add('g_red', G.box(0.06, 0.02, 0.02, 0.005), { p: [0, 0.0, 0.17] });
    E.build(head);
  }
  bone('eye', head, [0, 0, 0.18]);
  for (const n of ['L', 'R']) {
    const s = n === 'L' ? 1 : -1;
    const sh = bone('sh' + n, torso, [s * 0.26, 0.55, 0]);
    { const P = new Parts(1); P.add('metal', G.box(0.13, 0.1, 0.16, 0.03), { p: [s * 0.02, 0.03, 0], c: C.slate }); P.add('metal', G.cyl(0.035, 0.03, LNC.UA, 8), { p: [0, -LNC.UA / 2, 0], c: C.steel }); P.add('metal', G.box(0.07, 0.2, 0.07, 0.02), { p: [0, -0.16, 0], c: C.slateDk }); P.add('metal', G.sphere(0.045, 8, 6), { p: [0, -LNC.UA, 0], c: C.dark }); P.build(sh); }
    const fa = bone('fa' + n, sh, [0, -LNC.UA, 0]);
    { const P = new Parts(1); P.add('metal', G.cyl(0.035, 0.028, LNC.FA, 8), { p: [0, -LNC.FA / 2, 0], c: C.steel }); P.add('metal', G.box(0.065, 0.22, 0.08, 0.02), { p: [0, -0.18, 0.01], c: C.slate }); P.add('metal', G.box(0.07, 0.08, 0.06, 0.02), { p: [0, -LNC.FA, 0.02], c: C.dark }); P.build(fa); }
  }
  // railgun: origin at the rear grip, rails along +Z
  const gun = bone('gun', torso, [-0.12, 0.3, 0.26]);
  {
    const P = new Parts(1);
    P.add('paint', G.box(0.17, 0.2, 0.46, 0.04), { p: [0, 0.02, -0.12], c: C.slateDk });
    P.add('paint', G.box(0.19, 0.08, 0.3, 0.02), { p: [0, 0.14, -0.14], c: C.slate });
    for (let i = 0; i < 4; i++) P.add('metal', G.box(0.19, 0.02, 0.025, 0.005), { p: [0, 0.0 - 0.04 + i * 0.03, -0.355], c: C.bare });
    P.add('metal', G.box(0.05, 0.13, 0.06, 0.015), { p: [0, -0.12, 0.0], r: [-0.25, 0, 0], c: C.black });
    P.add('metal', G.box(0.05, 0.1, 0.06, 0.015), { p: [0, -0.1, 0.55], c: C.black });
    for (const y of [0.075, -0.045]) {
      P.add('metal', G.box(0.06, 0.05, 1.95, 0.012), { p: [0, y, 1.08], c: C.dark });
      P.add('metal', G.box(0.075, 0.02, 1.9, 0.005), { p: [0, y + (y > 0 ? 0.03 : -0.03), 1.08], c: C.steel });
    }
    for (let i = 0; i < 6; i++) P.add('metal', G.box(0.12, 0.22, 0.05, 0.015), { p: [0, 0.015, 0.25 + i * 0.3], c: i % 2 ? C.slate : C.steel });
    P.add('metal', G.box(0.04, 0.17, 0.12, 0.01), { p: [0.07, 0.015, 2.02], c: C.dark });
    P.add('metal', G.box(0.04, 0.17, 0.12, 0.01), { p: [-0.07, 0.015, 2.02], c: C.dark });
    P.add('metal', G.cyl(0.035, 0.035, 0.28, 10), { p: [0, 0.2, 0.1], r: [HALF, 0, 0], c: C.black });
    P.add('metal', G.box(0.03, 0.06, 0.05, 0.008), { p: [0, 0.16, 0.0], c: C.dark });
    P.add('metal', G.hose([[0.08, -0.04, -0.2], [0.12, -0.08, 0.1], [0.06, -0.06, 0.25]], 0.018, 5), { c: C.black });
    P.build(gun);
    const E = new Parts(1);
    E.add('g_blue', G.box(0.024, 0.016, 1.88, 0.004), { p: [0, 0.045, 1.08] });
    E.add('g_blue', G.box(0.024, 0.016, 1.88, 0.004), { p: [0, -0.015, 1.08] });
    for (let i = 0; i < 6; i++) E.add('g_blue', G.box(0.125, 0.02, 0.02, 0.004), { p: [0, 0.13, 0.25 + i * 0.3] });
    E.add('g_blue', G.box(0.12, 0.05, 0.02, 0.005), { p: [0, 0.0, -0.355] });
    E.add('g_blue', G.cyl(0.025, 0.025, 0.02, 10), { p: [0, 0.2, 0.245], r: [HALF, 0, 0] });
    E.build(gun);
  }
  bipedLegGeo(B, '', { main: C.slate, accent: C.slateDk, dark: C.dark, steel: C.steel, bare: C.bare }, { L1: LNC.L1, L2: LNC.L2, ank: LNC.ank, tw: 0.12, sw: 0.1, foot: [0.18, 0.36], slotT: 'metal' });
  return root;
}

class LancerRig extends ArtRig {
  constructor() {
    super('lancer', buildLancer);
    const B = this.B;
    this.setupBiped({ hipY: LNC.hipY, L1: LNC.L1, L2: LNC.L2, ank: LNC.ank, footX: LNC.footX, footZ: 0.02, knee: true, bob: 0.05, sway: 0.03, gait: { stride: 1.1, strideK: 0.35, maxStride: 2.0, duty: 0.6, lift: 0.18 } });
    B.shL.rotation.order = 'YXZ'; B.shR.rotation.order = 'YXZ';
    this.hitboxes = [
      hb(B.head, 0, 0.0, 0.04, 0.15, 'head'), hb(B.head, 0, -0.02, 0.2, 0.09, 'head'),
      hb(B.ftL, 0, -0.03, 0.08, 0.14, 'limb'), hb(B.ftR, 0, -0.03, 0.08, 0.14, 'limb'),
      hb(B.torso, 0, 0.44, -0.02, 0.26, 'body'), hb(B.torso, 0, 0.15, 0, 0.2, 'body'),
      hb(B.pelvis, 0, 0, 0, 0.18, 'body'),
      hb(B.gun, 0, 0.02, -0.05, 0.2, 'limb'),
      hb(B.snL, 0, -0.26, 0, 0.09, 'limb'), hb(B.snR, 0, -0.26, 0, 0.09, 'limb'),
    ];
    this.muzzles = [bone('mz', B.gun, [0, 0.015, 2.1])];
    this.eyes = B.eye;
    this.charge = 0; this.shotGlow = 0;
    this.deathDuration = 4.0;
  }
  onAttack() {
    this.recoil.v -= 16; this.shotGlow = 1; this.charge = 0;
    const p = this.localPos(this.B.gun, undefined, 0, 0.015, 2.1);
    this.sparks ||= this.fx('spark', 40);
    this.sparks.emit(p.x, p.y, p.z, 22, { spread: 2.2, up: 1.5, life: 0.4, color: [0.4, 0.9, 1] });
  }
  animate(dt, a) {
    const B = this.B, c = this.pre(dt, a), t = c.t;
    this.aim(dt, a, a.state === 'windup' || c.atk ? 7 : 3, 1.0, -0.5, 0.5);
    // rails charge over the whole windup (attackT), then dump on attack()
    const want = a.state === 'windup' ? Math.max(a.attackT || 0, this.windP) : 0;
    this.charge = want > this.charge ? want : damp(this.charge, want, 3, dt);
    this.shotGlow = Math.max(0, this.shotGlow - dt * 2.2);
    const ready = Math.max(c.wind, this.shotGlow > 0 ? 1 : 0);
    this.bipedLegs(dt, a, c.wind * 0.1 + c.fl * 0.03, c.wind * 0.22, -c.wind * 0.12);
    const w = c.w, ph = c.ph;
    const rec = this.recoil.x;
    B.torso.rotation.set(0.18 + 0.06 * w - c.wind * 0.06 + c.breathe + c.fl * 0.3 * c.fdz + c.jit + rec * 0.012,
      this.aimY * 0.55 * ready + (1 - ready) * this.aimY * 0.2 - 0.06 * w * Math.sin(ph), -c.fl * 0.25 * c.fdx + c.jit * 0.5);
    B.head.rotation.set(-0.18 - this.aimP * 0.4 + c.jit, this.aimY * 0.3, 0);
    // gun: low ready while walking, shouldered and levelled when charging
    const tor = B.torso.rotation.x;
    B.gun.position.set(lerp(-0.16, -0.1, ready), lerp(0.22, 0.38, ready), lerp(0.22, 0.2, ready) + rec * 0.01);
    B.gun.rotation.set(lerp(0.1 - tor, -this.aimP - tor, ready) + Math.sin(ph * 2) * 0.02 * w + c.jit * 1.5 + rec * 0.006 + this.charge * Math.sin(t * 61) * 0.004,
      lerp(0.22, this.aimY * 0.45, ready), lerp(-0.25, 0, ready));
    // both hands on the gun (IK)
    const pr = inParent(B.gun, 0, -0.14, -0.04);
    armIK(B.shR, B.faR, pr.x, pr.y, pr.z, LNC.UA, LNC.FA, -0.1);
    const pl = inParent(B.gun, 0, -0.12, 0.55);
    armIK(B.shL, B.faL, pl.x, pl.y, pl.z, LNC.UA, LNC.FA, 0.15);
    this.eyeGlow('g_red', 1 + this.charge * 0.8);
    const flick = this.charge > 0.9 ? 0.5 * Math.random() : 0;
    this.inst.setGlow(0.22 + this.charge * this.charge * 3.2 + flick + this.shotGlow * 4 + (c.stun > 0.3 ? Math.random() : 0), 'g_blue');
  }
  onDie() {
    this.initBipedDeath({ pivot: 0.45, T0: 0.6, T1: 1.4, sit: 0.5, torsoX: 0.7, eyes: 'g_red', glows: ['g_blue'], arms: ['shL', 'shR'], sparkColor: [0.4, 0.9, 1],
      detach: [{ n: 'head', v: [1.5, 2.5, 1.5], w: [5, 2, 3], r: 0.1 }] });
  }
  deathUpdate(dt, t) {
    // the hands let go of the railgun before the body topples: it drops flat beside the wreck
    if (!this.gunDropped && t > 0.2) {
      this.gunDropped = true;
      const B = this.B;
      B.gun.rotation.x = 0.05 - B.torso.rotation.x;
      this.wreck.add(B.gun, _v.set(this._fallDir.z * 0.6, 0.6, -this._fallDir.x * 0.6), new THREE.Vector3(0, 0.6, 0), 0.1, { bounce: 0.15 });
    }
    this.bipedDeath(dt, t);
    if (t < 1.8 && Math.random() < dt * 6) {
      const p = this.localPos(this.B.gun, undefined, 0, 0.02, 0.4 + Math.random() * 1.6);
      this.sparks.emit(p.x, Math.max(0.2, p.y), p.z, 5, { spread: 1.5, up: 1.5, life: 0.35, color: [0.4, 0.9, 1] });
    }
  }
}

// ============================================================================ TEMPEST
// Bulky veteran gunner: both forearms are six-barrel rotary cannons, a rocket pod rides the left shoulder.
const TP = { gun: 0x59606b, gunDk: 0x3a4048, gold: 0xc09a3a, crimson: 0x7a1c1c, dark: 0x1f2226, steel: 0x555b63, bare: 0x9ba1a7, black: 0x141517 };
const TPC = { hipY: 1.05, L1: 0.52, L2: 0.5, ank: 0.13, hipX: 0.27, footX: 0.31, UA: 0.42 };

function buildTempest() {
  const root = new THREE.Group(), B = {}, C = TP;
  const pelvis = bone('pelvis', root, [0, TPC.hipY, 0]);
  {
    const P = new Parts(0.7);
    P.add('metal', G.box(0.7, 0.28, 0.44, 0.07), { c: C.gunDk });
    P.add('metal', G.taper(0.5, 0.3, 0.26, 0.12, 0.1), { p: [0, -0.14, 0.24], r: [0.15, 0, 0], c: C.gun });
    P.add('metal', G.plate(0.34, 0.3, 0.06, 0.05), { p: [0.38, -0.12, 0.05], r: [0, HALF, 0.15], c: C.gun });
    P.add('metal', G.plate(0.34, 0.3, 0.06, 0.05), { p: [-0.38, -0.12, 0.05], r: [0, HALF, -0.15], c: C.gun });
    P.add('metal', G.box(0.4, 0.06, 0.03, 0.01), { p: [0, -0.06, 0.315], r: [0.15, 0, 0], c: C.gold });
    P.add('metal', G.cyl(0.24, 0.28, 0.2, 16), { p: [0, 0.18, 0], c: C.dark });
    P.build(pelvis);
  }
  legBones(B, pelvis, TPC.hipX, -0.06, TPC.L1, TPC.L2);
  const torso = bone('torso', pelvis, [0, 0.18, 0]);
  {
    const P = new Parts(0.6);
    const front = [[-0.42, 0.1], [0.42, 0.1], [0.58, 0.4], [0.6, 0.78], [0.42, 0.96], [-0.42, 0.96], [-0.6, 0.78], [-0.58, 0.4]];
    P.add('paint', G.extrude(front, 0.72, 0.07, 2), { p: [0, 0, -0.04], c: C.gun });
    P.add('paint', G.plate(0.7, 0.36, 0.08, 0.1), { p: [0, 0.46, 0.33], r: [-0.15, 0, 0], c: C.gunDk });
    P.add('paint', G.plate(0.5, 0.08, 0.04, 0.03), { p: [0, 0.68, 0.36], r: [-0.15, 0, 0], c: C.gold });
    P.add('paint', G.plate(0.1, 0.36, 0.04, 0.03), { p: [0.3, 0.44, 0.38], r: [-0.15, 0, 0], c: C.crimson });
    P.add('paint', G.plate(0.1, 0.36, 0.04, 0.03), { p: [-0.3, 0.44, 0.38], r: [-0.15, 0, 0], c: C.crimson });
    P.add('metal', G.cyl(0.24, 0.27, 0.22, 16), { p: [0, 0.06, 0], c: C.dark });
    P.add('metal', G.box(0.36, 0.2, 0.1, 0.03), { p: [0, 0.82, 0.3], c: C.dark });
    // twin ammo drums on the back + feed chutes to the arms
    for (const s of [1, -1]) {
      P.add('metal', G.cyl(0.22, 0.22, 0.34, 20), { p: [s * 0.22, 0.52, -0.52], r: [0, 0, HALF], c: C.gunDk });
      P.add('metal', G.cyl(0.23, 0.23, 0.05, 20), { p: [s * 0.22, 0.52, -0.52], r: [0, 0, HALF], c: C.gold });
      P.add('metal', G.hose([[s * 0.38, 0.4, -0.5], [s * 0.62, 0.45, -0.3], [s * 0.72, 0.62, -0.1]], 0.045, 8), { c: C.black });
      P.add('metal', G.sphere(0.15, 12, 8), { p: [s * 0.62, 0.76, 0], c: C.dark });
    }
    // rocket pod on the left shoulder (+x): 2x2 tubes
    P.add('paint', G.box(0.42, 0.36, 0.56, 0.05), { p: [0.52, 1.18, -0.05], c: C.gun });
    P.add('paint', G.box(0.44, 0.06, 0.58, 0.02), { p: [0.52, 1.37, -0.05], c: C.crimson });
    for (const [x, y] of [[0.43, 1.11], [0.61, 1.11], [0.43, 1.26], [0.61, 1.26]]) P.add('metal', G.cyl(0.065, 0.065, 0.05, 12), { p: [x, y, 0.225], r: [HALF, 0, 0], c: C.black });
    P.add('metal', G.box(0.12, 0.18, 0.3, 0.03), { p: [0.52, 0.92, -0.05], c: C.dark });
    // right shoulder: antenna mast
    P.add('metal', G.cyl(0.015, 0.02, 0.36, 6), { p: [-0.45, 1.12, -0.25], c: C.bare });
    P.add('metal', G.box(0.1, 0.1, 0.1, 0.02), { p: [-0.45, 0.96, -0.25], c: C.dark });
    P.add('hazard', G.box(0.9, 0.06, 0.04, 0.01), { p: [0, 0.2, 0.32], c: 0xffffff, uvMul: [5, 1] });
    P.build(torso);
    const E = new Parts(1);
    for (const [x, y] of [[0.43, 1.11], [0.61, 1.11], [0.43, 1.26], [0.61, 1.26]]) E.add('g_orange', G.cyl(0.04, 0.04, 0.02, 10), { p: [x, y, 0.245], r: [HALF, 0, 0] });
    E.add('g_orange', G.box(0.02, 0.24, 0.3, 0.005), { p: [0.61, 0.5, 0.0] });
    E.add('g_orange', G.box(0.02, 0.24, 0.3, 0.005), { p: [-0.61, 0.5, 0.0] });
    E.build(torso);
  }
  const head = bone('head', torso, [0, 0.88, 0.22]);
  {
    const P = new Parts(1.2);
    P.add('metal', G.sphere(0.2, 16, 10, 0, TAU, 0, HALF * 1.1), { s: [1.15, 0.8, 1.1], c: C.gun });
    P.add('metal', G.box(0.34, 0.08, 0.16, 0.03), { p: [0, 0.02, 0.12], c: C.black });
    P.add('metal', G.box(0.05, 0.1, 0.34, 0.015), { p: [0, 0.17, -0.02], c: C.gold });
    P.add('metal', G.box(0.38, 0.06, 0.1, 0.02), { p: [0, -0.04, 0.15], r: [0.3, 0, 0], c: C.gunDk });
    P.build(head);
    const E = new Parts(1);
    E.add('g_red', G.box(0.28, 0.03, 0.02, 0.005), { p: [0, 0.03, 0.205] });
    E.add('g_red', G.cyl(0.03, 0.03, 0.02, 10), { p: [0.09, 0.03, 0.21], r: [HALF, 0, 0] });
    E.add('g_red', G.cyl(0.03, 0.03, 0.02, 10), { p: [-0.09, 0.03, 0.21], r: [HALF, 0, 0] });
    E.build(head);
  }
  bone('eye', head, [0, 0.03, 0.22]);
  for (const n of ['L', 'R']) {
    const s = n === 'L' ? 1 : -1;
    const sh = bone('sh' + n, torso, [s * 0.72, 0.76, 0]);
    {
      const P = new Parts(0.9);
      P.add('paint', G.sphere(0.32, 16, 8, 0, TAU, 0, HALF), { p: [s * 0.06, 0.06, 0], s: [1, 0.7, 1.1], c: n === 'L' ? C.gunDk : C.gun });
      P.add('paint', G.torus(0.31, 0.03, 6, 20), { p: [s * 0.06, 0.06, 0], r: [HALF, 0, 0], s: [1, 1.1, 1], c: C.gold });
      P.add('paint', G.cyl(0.13, 0.11, TPC.UA, 12), { p: [0, -TPC.UA / 2, 0], c: C.dark });
      P.add('paint', G.taper(0.26, 0.22, 0.3, 0.26, 0.22), { p: [s * 0.02, -0.22, 0], c: C.gun });
      P.add('paint', G.cyl(0.13, 0.13, 0.26, 12), { p: [0, -TPC.UA, 0], r: [0, 0, HALF], c: C.dark });
      P.build(sh);
    }
    const fa = bone('fa' + n, sh, [0, -TPC.UA, 0]);
    {
      // cannon housing along -Y
      const P = new Parts(0.9);
      P.add('metal', G.box(0.3, 0.5, 0.32, 0.06), { p: [0, -0.22, 0], c: C.gun });
      P.add('metal', G.box(0.32, 0.12, 0.34, 0.03), { p: [0, -0.06, 0], c: C.crimson });
      P.add('metal', G.cyl(0.17, 0.17, 0.12, 18), { p: [0, -0.5, 0], c: C.dark });
      P.add('metal', G.box(0.12, 0.3, 0.12, 0.03), { p: [s * 0.18, -0.25, 0.04], c: C.dark });
      P.add('metal', G.box(0.06, 0.16, 0.2, 0.02), { p: [0, -0.3, -0.18], c: C.gold });
      P.build(fa);
    }
    const br = bone('br' + n, fa, [0, -0.56, 0]);
    {
      const P = new Parts(1.5);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; P.add('metal', G.cyl(0.03, 0.03, 0.62, 8), { p: [Math.cos(a) * 0.085, -0.31, Math.sin(a) * 0.085], c: C.black }); }
      for (const y of [-0.12, -0.45]) P.add('metal', G.cyl(0.13, 0.13, 0.035, 16), { p: [0, y, 0], c: C.steel });
      P.add('metal', G.cyl(0.03, 0.03, 0.62, 8), { p: [0, -0.31, 0], c: C.bare });
      P.build(br);
      const E = new Parts(1.5);
      for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; E.add('g_hot', G.cyl(0.032, 0.032, 0.08, 8), { p: [Math.cos(a) * 0.085, -0.58, Math.sin(a) * 0.085] }); }
      E.build(br);
    }
  }
  bipedLegGeo(B, '', { main: C.gun, accent: C.crimson, dark: C.dark, steel: C.steel, bare: C.bare }, { L1: TPC.L1, L2: TPC.L2, ank: TPC.ank, tw: 0.26, sw: 0.22, foot: [0.38, 0.56] });
  return root;
}

class TempestRig extends ArtRig {
  constructor() {
    super('tempest', buildTempest);
    const B = this.B;
    this.setupBiped({ hipY: TPC.hipY, L1: TPC.L1, L2: TPC.L2, ank: TPC.ank, footX: TPC.footX, footZ: 0.03, knee: true, bob: 0.07, sway: 0.06, heavy: true, gait: { stride: 1.2, strideK: 0.35, maxStride: 2.2, duty: 0.62, lift: 0.22 } });
    this.hitboxes = [
      hb(B.head, 0, 0.02, 0.04, 0.2, 'head'),
      hb(B.torso, 0, 0.52, 0.02, 0.6, 'body'),
      hb(B.torso, 0, 0.52, -0.5, 0.36, 'body'),
      hb(B.torso, 0.52, 1.18, -0.05, 0.32, 'body'),
      hb(B.torso, 0.38, 0.8, 0, 0.3, 'body'), hb(B.torso, -0.38, 0.8, 0, 0.3, 'body'),
      hb(B.torso, 0.36, 0.2, 0, 0.3, 'body'), hb(B.torso, -0.36, 0.2, 0, 0.3, 'body'),
      hb(B.ftL, 0, -0.08, 0.1, 0.24, 'limb'), hb(B.ftR, 0, -0.08, 0.1, 0.24, 'limb'),
      hb(B.pelvis, 0, 0, 0, 0.38, 'body'),
      hb(B.faL, 0, -0.25, 0, 0.24, 'limb'), hb(B.faR, 0, -0.25, 0, 0.24, 'limb'),
      hb(B.snL, 0, -0.24, 0, 0.17, 'limb'), hb(B.snR, 0, -0.24, 0, 0.17, 'limb'),
    ];
    this.muzzles = [bone('mzR', B.brR, [0, -0.66, 0]), bone('mzL', B.brL, [0, -0.66, 0]), bone('mzP', B.torso, [0.52, 1.18, 0.3])];
    this.eyes = B.eye;
    this.spin = 0; this.heat = 0; this.aimW = 0; this.podT = -1;
    this.deathDuration = 4.4;
  }
  onAttack() { this.recoil.v -= 5; }
  summon() { this.podT = 0; }
  animate(dt, a) {
    const B = this.B, c = this.pre(dt, a), t = c.t;
    const st = a.state;
    this.aim(dt, a, st === 'windup' || c.atk ? 8 : 3, 1.1, -0.5, 0.5);
    const want = st === 'windup' ? 30 * Math.pow(Math.max(a.attackT || 0, this.windP), 1.5) : c.atk ? 30 : 0;
    this.spin = want > this.spin ? damp(this.spin, want, 6, dt) : Math.max(0, this.spin - dt * 12);
    B.brL.rotation.y += this.spin * dt; B.brR.rotation.y -= this.spin * dt;
    this.heat = clamp(this.heat + (c.atk ? dt * 0.7 : -dt * 0.3), 0, 1);
    this.aimW = damp(this.aimW, st === 'windup' || c.atk ? 1 : 0, 6, dt);
    this.bipedLegs(dt, a, c.wind * 0.08 + c.fl * 0.04 + (c.atk ? 0.04 : 0), c.wind * 0.14, -c.wind * 0.1);
    const w = c.w, ph = c.ph, k = this.aimW;
    const shake = c.atk ? 1 : 0;
    B.torso.rotation.set(0.06 + 0.05 * w + c.breathe + c.fl * 0.25 * c.fdz + c.jit - Math.abs(noise1(t * 50)) * 0.02 * shake,
      this.aimY * lerp(0.3, 0.7, k) - 0.09 * w * Math.sin(ph) + noise1(t * 43) * 0.012 * shake, -c.fl * 0.22 * c.fdx + c.jit * 0.5);
    B.head.rotation.set(-0.06 - this.aimP * 0.3 + c.jit, this.aimY * 0.3 + Math.sin(t * 0.6) * 0.25 * (1 - w) * (1 - k), 0);
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1, n = i === 0 ? 'L' : 'R';
      const swing = Math.sin(ph + (i === 0 ? Math.PI : 0)) * 0.3 * w;
      const kick = shake * Math.abs(noise1(t * 60 + i * 7)) * 0.05 + this.recoil.x * 0.01;
      // cannon forearms: hang forward at rest, level at the target when firing
      const sx = lerp(-0.15 + swing + c.breathe, -0.45 - this.aimP * 0.6, k) + kick + c.jit;
      const ex = lerp(-0.95, -1.12 - this.aimP * 0.4, k) + c.stun * noise1(t * 17 + i * 5) * 0.2;
      B['sh' + n].rotation.set(sx, 0, s * lerp(0.12, 0.05, k));
      B['fa' + n].rotation.set(ex, 0, -s * lerp(0.05, 0.12, k));
    }
    let pod = 0;
    if (this.podT >= 0) { this.podT += dt; pod = Math.max(0, 1 - this.podT / 0.6); if (this.podT > 0.6) this.podT = -1; }
    this.eyeGlow('g_red', 1 + c.wind * 0.6);
    this.inst.setGlow(0.08 + this.heat * 2.6 + (this.spin / 30) * 0.4, 'g_hot');
    this.inst.setGlow(1 + c.wind * 1.2 + pod * 2.5 + shake * 0.4, 'g_orange');
  }
  onDie() {
    this.initBipedDeath({ pivot: 0.8, T0: 0.5, T1: 1.4, sit: 0.6, torsoX: 0.55, eyes: 'g_red', glows: ['g_orange', 'g_hot'], arms: ['shL', 'shR'], ang: 1.4,
      detach: [{ n: 'faR', v: [2.5, 3, 2], w: [3, 2, 4], r: 0.2 }, { n: 'head', v: [2, 3.5, 1.5], w: [5, 2, 3], r: 0.16 }] });
  }
  deathUpdate(dt, t) { this.bipedDeath(dt, t); }
}

export const BIPEDS = { sweeper: SweeperRig, salvo: SalvoRig, lancer: LancerRig, tempest: TempestRig };
