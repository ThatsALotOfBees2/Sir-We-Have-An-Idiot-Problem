// Electric support walkers:
//  * "Overclocker" (overclock): slim graphite biped with a big spinning amber turbine coil on its back,
//    arcs crackling across the ring; the coil hub is the 'core' weak spot.
//  * "Static" (emp): white/cobalt chicken-walker carrying a glass capacitor sphere on its chest that charges
//    with the windup (attackT) and discharges in a blue flash on attack().
import * as THREE from 'three';
import { hb } from '../heavyKit.js';
import { SupportRig, buildLeg, fixGlows, rawMesh, glassMat, bolt, G, Parts, bone, clamp, lerp, smooth, damp, easeIn, noise1, TAU } from './support_kit.js';

const _v = new THREE.Vector3();

// ======================================================================= OVERCLOCKER
const CO = { gra: 0x3a3d44, graDk: 0x26282d, amber: 0xe2a224, dark: 0x1c1d21, bare: 0xa4a8ac, black: 0x121315, copper: 0xb0603a };
const OP = 0.96, OL1 = 0.47, OL2 = 0.46, OANK = 0.07, OR = 0.4;

function buildOverclock() {
  const root = new THREE.Group();
  const pelvis = bone('pelvis', root, [0, OP, 0]);
  {
    const P = new Parts(1);
    P.add('metal', G.box(0.42, 0.18, 0.26, 0.05), { c: CO.graDk });
    P.add('metal', G.plate(0.3, 0.16, 0.05, 0.05), { p: [0, -0.05, 0.14], r: [0.2, 0, 0], c: CO.amber });
    P.pair('metal', () => G.cyl(0.08, 0.08, 0.08, 12), { p: [0.2, -0.04, 0], r: [0, 0, Math.PI / 2], c: CO.dark });
    P.add('metal', G.cyl(0.1, 0.12, 0.16, 12), { p: [0, 0.12, -0.01], c: CO.black });
    P.build(pelvis);
  }
  const torso = bone('torso', pelvis, [0, 0.12, 0]);
  {
    const P = new Parts(1);
    P.add('metal', G.cyl(0.1, 0.12, 0.18, 12), { p: [0, 0.07, 0], c: CO.dark });
    for (let i = 0; i < 3; i++) P.add('metal', G.torus(0.11, 0.018, 6, 16), { p: [0, 0.02 + i * 0.05, 0], r: [Math.PI / 2, 0, 0], c: CO.bare });
    P.add('paint', G.taper(0.54, 0.34, 0.36, 0.34, 0.26), { p: [0, 0.34, 0], c: CO.gra, flat: true });
    P.add('paint', G.plate(0.34, 0.22, 0.05, 0.06), { p: [0, 0.36, 0.17], r: [-0.1, 0, 0], c: CO.amber });
    P.add('paint', G.box(0.06, 0.34, 0.05, 0.015), { p: [0, 0.36, 0.2], r: [-0.1, 0, 0], c: CO.graDk });
    P.pair('paint', () => G.box(0.16, 0.12, 0.3, 0.04), { p: [0.3, 0.5, 0], c: CO.graDk });
    P.add('metal', G.box(0.22, 0.08, 0.08, 0.02), { p: [0, 0.54, 0.02], c: CO.dark });
    // spine mount + two struts holding the coil bearings
    P.add('metal', G.box(0.24, 0.32, 0.12, 0.03), { p: [0, 0.36, -0.18], c: CO.dark });
    P.pair('metal', () => G.tube([[0.08, 0.22, -0.22], [0.26, 0.24, -0.32], [OR + 0.05, 0.31, -0.34]], 0.03, 10, 6), { c: CO.graDk });
    P.pair('dark', () => G.hose([[0.1, 0.46, -0.22], [0.2, 0.6, -0.22], [0.27, 0.56, 0.0]], 0.022, 6), { c: CO.black });
    P.add('g_amber', G.box(0.22, 0.025, 0.02, 0.005), { p: [0, 0.27, 0.185], r: [-0.1, 0, 0] });
    P.pair('g_amber', () => G.box(0.015, 0.12, 0.2, 0.004), { p: [0.235, 0.33, 0] });
    P.build(torso);
  }
  const head = bone('head', torso, [0, 0.6, 0.03]);
  {
    const P = new Parts(1.5);
    P.add('metal', G.extrude([[-0.1, -0.06], [0.1, -0.08], [0.15, 0.0], [0.08, 0.08], [-0.08, 0.09], [-0.12, 0.02]], 0.2, 0.025), { r: [0, -Math.PI / 2, 0], c: CO.gra });
    P.add('metal', G.box(0.17, 0.045, 0.06, 0.012), { p: [0, 0.0, 0.12], r: [0.25, 0, 0], c: CO.black });
    P.add('metal', G.box(0.04, 0.04, 0.22, 0.01), { p: [0, 0.1, -0.02], c: CO.amber });
    P.add('metal', G.cyl(0.008, 0.008, 0.2, 5), { p: [0.07, 0.16, -0.08], r: [-0.4, 0, 0.2], c: CO.bare });
    P.build(head);
    const E = new Parts(1);
    E.add('g_red', G.box(0.13, 0.02, 0.02, 0.004), { p: [0, 0.002, 0.152], r: [0.25, 0, 0] });
    E.add('g_red', G.cyl(0.022, 0.022, 0.02, 10), { p: [0.035, 0.003, 0.156], r: [Math.PI / 2 + 0.25, 0, 0] });
    E.build(head);
  }
  bone('eye', head, [0.035, 0.0, 0.17]);
  // coil (stator, static) + rotor (spins about z) + arcs (flicker)
  const coil = bone('coil', torso, [0, 0.31, -0.36]);
  {
    const P = new Parts(1.5);
    P.add('metal', G.torus(OR, 0.045, 10, 40), { c: CO.dark });
    P.add('metal', G.torus(OR - 0.06, 0.018, 6, 36), { c: CO.copper });
    P.pair('metal', () => G.cyl(0.07, 0.07, 0.12, 12), { p: [OR + 0.04, 0, 0.02], r: [0, 0, Math.PI / 2], c: CO.graDk });
    // tesla prongs on the ring shoulders
    for (const a of [0.55, Math.PI - 0.55]) {
      const x = Math.cos(a) * OR, y = Math.sin(a) * OR;
      P.add('metal', G.cyl(0.012, 0.03, 0.2, 8), { p: [x * 1.22, y * 1.22, 0], r: [0, 0, a - Math.PI / 2], c: CO.bare });
      P.add('metal', G.sphere(0.03, 8, 6), { p: [x * 1.55, y * 1.55, 0], c: CO.bare });
    }
    P.add('metal', G.cyl(0.07, 0.09, 0.1, 14), { p: [0, 0, 0.02], r: [Math.PI / 2, 0, 0], c: CO.graDk });
    // windings around the stator (glowing) + hub core
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU;
      P.add('g_amber', G.cyl(0.058, 0.058, 0.035, 10), { p: [Math.cos(a) * OR, Math.sin(a) * OR, 0], r: [0, 0, a] });
    }
    P.add('g_amber', G.sphere(0.075, 14, 10), { p: [0, 0, -0.05] });
    P.build(coil);
  }
  const rotor = bone('rotor', coil, [0, 0, -0.04]);
  {
    const P = new Parts(2);
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU;
      P.add('metal', G.box(0.06, OR - 0.1, 0.012, 0.004), { p: [Math.cos(a) * (OR / 2), Math.sin(a) * (OR / 2), 0], r: [0.5, 0, a - Math.PI / 2], c: i % 2 ? CO.amber : CO.bare });
    }
    P.add('metal', G.torus(OR - 0.07, 0.012, 4, 30), { c: CO.bare });
    P.build(rotor);
  }
  const arcs = bone('arcs', coil, [0, 0, -0.02]);
  {
    const P = new Parts(1);
    P.add('g_amber', bolt([-OR * 0.95, 0.04, 0], [OR * 0.2, OR * 0.9, 0], 7, 0.05));
    P.add('g_amber', bolt([OR * 0.9, -0.1, 0], [-OR * 0.3, -OR * 0.85, 0], 13, 0.05));
    P.add('g_amber', bolt([OR * 0.7, OR * 0.7, 0], [OR * 1.55 * Math.cos(0.55), OR * 1.55 * Math.sin(0.55), 0.0], 29, 0.03, 4));
    P.build(arcs);
  }
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    // single-bone thin arm (bent at the elbow in geometry) with three-claw emitter hand
    const sh = bone('sh' + n, torso, [s * 0.36, 0.5, 0]);
    const P = new Parts(1.5);
    P.add('metal', G.sphere(0.07, 10, 8), { c: CO.dark });
    P.add('metal', G.cyl(0.045, 0.04, 0.32, 8), { p: [0, -0.17, 0], c: CO.gra });
    P.add('metal', G.box(0.09, 0.16, 0.09, 0.02), { p: [0, -0.12, 0.0], c: CO.graDk });
    P.add('metal', G.sphere(0.05, 8, 6), { p: [0, -0.34, 0], c: CO.dark });
    P.add('metal', G.cyl(0.04, 0.05, 0.3, 8), { p: [0, -0.46, 0.1], r: [-0.75, 0, 0], c: CO.gra });
    P.add('metal', G.box(0.07, 0.04, 0.16, 0.01), { p: [0, -0.46, 0.13], r: [-0.75, 0, 0], c: CO.amber });
    for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; P.add('metal', G.cone(0.015, 0.1, 5), { p: [Math.cos(a) * 0.03, -0.58 + Math.sin(a) * 0.03, 0.24], r: [Math.PI / 2 + 0.3, 0, 0], c: CO.bare }); }
    P.build(sh);
  }
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    buildLeg(pelvis, n, [s * 0.15, -0.06, 0], 0, OL1, OL2, {
      uv: 1.2,
      thigh: (P, l) => {
        P.add('metal', G.cyl(0.07, 0.07, 0.12, 10), { r: [0, 0, Math.PI / 2], c: CO.dark });
        P.add('metal', G.taper(0.13, 0.09, l - 0.08, 0.15, 0.1), { p: [0, -l / 2, 0.0], c: CO.gra, flat: true });
        P.add('metal', G.box(0.04, l * 0.6, 0.03, 0.01), { p: [0, -l / 2, 0.085], c: CO.amber });
        P.add('metal', G.cyl(0.055, 0.055, 0.11, 10), { p: [0, -l, 0], r: [0, 0, Math.PI / 2], c: CO.dark });
      },
      shin: (P, l) => {
        P.add('metal', G.taper(0.1, 0.07, l - 0.05, 0.11, 0.08), { p: [0, -l / 2, -0.01], c: CO.graDk, flat: true });
        P.add('metal', G.plate(0.09, l * 0.55, 0.03, 0.025), { p: [0, -l * 0.4, 0.06], c: CO.gra });
      },
      foot: (P) => {
        P.add('metal', G.box(0.13, 0.06, 0.26, 0.02), { p: [0, -OANK + 0.03, 0.06], c: CO.dark });
        P.add('metal', G.box(0.11, 0.05, 0.08, 0.02), { p: [0, -0.02, -0.06], c: CO.gra });
      },
    });
  }
  return fixGlows(root);
}

export class OverclockRig extends SupportRig {
  constructor() {
    super('overclock', buildOverclock, {
      legs: ['L', 'R'].map((n, i) => ({ n, parent: 'pelvis', psi: 0, L1: OL1, L2: OL2, ank: OANK, knee: true, rest: [(i ? -1 : 1) * 0.16, 0.02], toe: 0.3 })),
      gait: { stride: 1.05, strideK: 0.3, maxStride: 1.8, duty: 0.6, lift: 0.16, offsets: [0, 0.5] },
      fallD: 0.5, deathDuration: 3.8, core: 'torso',
      detach: [['coil', 1.5, 3.5, 0, 0.3], ['head', 2.2, 3.0, 0.5, 0.12]], emitAt: ['coil', 0, 0, 0], sparkCol: [1, 0.7, 0.2],
    });
    const B = this.B;
    this.hitboxes = [
      hb(B.head, 0, 0.01, 0.01, 0.15, 'head'),
      hb(B.torso, 0, 0.36, 0.02, 0.3, 'body'),
      hb(B.torso, 0, 0.08, 0, 0.17, 'body'),
      hb(B.pelvis, 0, -0.02, 0, 0.22, 'body'),
      hb(B.coil, 0, 0, 0, 0.4, 'core'),
    ];
    this.muzzles = [bone('mz', B.coil, [0, 0, 0])];
    this.eyes = B.eye;
    this.spin = 7; this.arcT = 0;
  }
  attack() { this.startPulse(1.2); }
  summon() { this.startPulse(1.6); }

  animate(dt, a) {
    const B = this.B, t = this.time;
    const w = this.stepGait(dt, a), ph = this.gait.p * TAU;
    const pulse = this.tickPulse(dt);
    const jit = this.stun(dt, a, ['g_red', 'g_amber']);
    const fl = this.flinchAmt(), fd = this.flinchDir;
    const breathe = Math.sin(t * 2.1) * 0.012;
    const bob = 0.04 * w * (0.5 + 0.5 * Math.cos(2 * ph - 0.6));
    B.pelvis.position.set(0.04 * w * Math.sin(ph), OP - bob + breathe * 0.5, -fd.z * fl * 0.06);
    B.pelvis.rotation.set(0, 0.08 * w * Math.sin(ph), -0.04 * w * Math.sin(ph));
    const yaw = clamp(a.aimYaw || 0, -0.8, 0.8);
    B.torso.rotation.set(0.1 + 0.06 * w + breathe + fd.z * fl * 0.3 + jit - pulse * 0.08, -0.12 * w * Math.sin(ph) + yaw * 0.3, -fd.x * fl * 0.25 + jit * 0.5);
    B.head.rotation.set(-0.08 - 0.05 * w + jit * 2, yaw * 0.6 + Math.sin(t * 0.8) * 0.35 * (1 - w) + Math.sin(t * 2.3) * 0.08, Math.sin(t * 1.3) * 0.05);
    for (let i = 0; i < 2; i++) {
      const s = i ? -1 : 1, n = i ? 'R' : 'L';
      const sw = Math.sin(ph + (i ? 0 : Math.PI)) * 0.35 * w;
      B['sh' + n].rotation.set(sw + 0.1 + pulse * -0.5 + jit * 3, 0, s * (0.12 + 0.03 * Math.sin(t * 2.1) + pulse * 0.4));
    }
    this.solveLegs();
    // coil: spin + flickering arcs + pulsing windings (the aura emitter)
    const target = a.stunned ? 1.5 : 7 + w * 3 + pulse * 20;
    this.spin = damp(this.spin, target, 2, dt);
    B.rotor.rotation.z += this.spin * dt;
    B.coil.rotation.z = Math.sin(t * 0.9) * 0.05;
    this.arcT -= dt;
    if (this.arcT <= 0) {
      this.arcT = 0.04 + Math.random() * 0.08;
      B.arcs.visible = Math.random() < (a.stunned ? 0.9 : 0.55 + pulse * 0.4);
      B.arcs.rotation.z = Math.floor(Math.random() * 6) * (TAU / 6);
      B.arcs.scale.set(Math.random() < 0.5 ? -1 : 1, 1, 1);
    }
    if (!a.stunned) {
      const p = 1.1 + 0.55 * Math.sin(t * 5.2) + pulse * 2.5;
      this.inst.setGlow(p, 'g_amber');
      this.inst.setGlow(1, 'g_red');
    }
  }
}

// ======================================================================= STATIC (EMP)
const CE = { white: 0xb4b8b4, cobalt: 0x2c52a8, cobaltDk: 0x1c3470, dark: 0x22262c, bare: 0xa6aaae, black: 0x141518, brass: 0x9a7c44 };
const EP = 1.0, EL1 = 0.5, EL2 = 0.56, EANK = 0.1, SR = 0.34;

function buildEmp() {
  const root = new THREE.Group();
  const pelvis = bone('pelvis', root, [0, EP, 0]);
  {
    const P = new Parts(1);
    P.add('metal', G.box(0.5, 0.2, 0.34, 0.06), { c: CE.dark });
    P.add('metal', G.plate(0.44, 0.14, 0.06, 0.05), { p: [0, -0.02, 0.18], c: CE.cobalt });
    P.pair('metal', () => G.cyl(0.11, 0.11, 0.1, 14), { p: [0.24, -0.04, 0], r: [0, 0, Math.PI / 2], c: CE.white });
    P.pair('metal', () => G.bolts(0.08, 6, 0.014, 0.02), { p: [0.295, -0.04, 0], r: [0, 0, Math.PI / 2], c: CE.bare });
    P.build(pelvis);
  }
  const torso = bone('torso', pelvis, [0, 0.08, -0.02]);
  {
    const P = new Parts(1);
    // cradle yoke behind + below the sphere
    P.add('paint', G.box(0.5, 0.2, 0.3, 0.06), { p: [0, 0.06, -0.12], c: CE.white });
    P.add('paint', G.extrude([[-0.3, 0.0], [0.05, 0.0], [0.12, 0.2], [0.05, 0.62], [-0.22, 0.66], [-0.32, 0.4]], 0.36, 0.04), { p: [0, 0, -0.12], r: [0, -Math.PI / 2, 0], c: CE.white });
    P.pair('paint', () => G.plate(0.5, 0.36, 0.05, 0.08), { p: [0.2, 0.36, -0.2], r: [0, Math.PI / 2 - 0.25, 0], c: CE.cobalt });
    // battery pack on the back
    P.add('metal', G.box(0.4, 0.42, 0.18, 0.04), { p: [0, 0.36, -0.44], c: CE.dark });
    for (let i = 0; i < 3; i++) P.add('metal', G.cyl(0.05, 0.05, 0.42, 10), { p: [-0.12 + i * 0.12, 0.36, -0.55], c: i === 1 ? CE.brass : CE.cobaltDk });
    // clamp arms hugging the capacitor
    P.pair('metal', () => G.tube([[0.18, 0.2, -0.08], [0.36, 0.3, 0.04], [0.34, 0.42, 0.14]], 0.04, 10, 6), { c: CE.dark });
    P.pair('metal', () => G.box(0.06, 0.14, 0.16, 0.02), { p: [0.31, 0.44, 0.15], r: [0, 0, -0.3], c: CE.cobalt });
    // under-saddle insulator stack
    for (let i = 0; i < 3; i++) P.add('metal', G.cyl(0.1 - i * 0.012, 0.1 - i * 0.012, 0.03, 14), { p: [0, 0.12 + i * 0.04, 0.08], c: i % 2 ? CE.white : CE.brass });
    P.add('hazard', G.box(0.5, 0.06, 0.04, 0.01), { p: [0, 0.0, 0.03], c: 0xffffff, uvMul: [3, 1] });
    P.decal(3, 0.16, 0.16, { p: [0, 0.4, -0.535], r: [0, Math.PI, 0] });
    P.build(torso);
  }
  const cap = bone('cap', torso, [0, 0.36, 0.12]);
  {
    const P = new Parts(2);
    P.add('metal', G.cyl(0.07, 0.09, 0.08, 12), { p: [0, -SR - 0.01, 0], c: CE.bare });
    P.add('metal', G.cyl(0.05, 0.07, 0.06, 12), { p: [0, SR + 0.01, 0], c: CE.bare });
    P.add('metal', G.cyl(0.014, 0.014, 0.12, 6), { p: [0, SR + 0.08, 0], c: CE.bare });
    for (let i = 0; i < 2; i++) P.add('metal', G.torus(0.035 - i * 0.006, 0.008, 4, 10), { p: [0, SR + 0.06 + i * 0.04, 0], r: [Math.PI / 2, 0, 0], c: CE.brass });
    P.add('metal', G.cyl(0.012, 0.012, SR * 2, 6), { c: CE.bare });
    P.add('g_blue', G.sphere(0.17, 16, 12));
    for (let i = 0; i < 3; i++) P.add('g_blue', G.torus(0.24, 0.006, 4, 24), { r: [i * 1.05, i * 0.7, 0] });
    P.add('g_blue', G.sphere(0.022, 8, 6), { p: [0, SR + 0.15, 0] });
    P.build(cap);
    rawMesh(cap, G.sphere(SR, 24, 16), glassMat(0x9cc4ff, 0.3), 'shell');
  }
  const ring = bone('ring', cap, [0, 0, 0]);
  {
    const P = new Parts(2);
    P.add('metal', G.torus(SR + 0.07, 0.025, 8, 40), { r: [Math.PI / 2, 0, 0], c: CE.cobalt });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; P.add('metal', G.box(0.07, 0.07, 0.09, 0.02), { p: [Math.cos(a) * (SR + 0.07), 0, Math.sin(a) * (SR + 0.07)], r: [0, -a, 0], c: CE.white }); }
    P.build(ring);
    const E = new Parts(2);
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; E.add('g_blue', G.sphere(0.025, 8, 6), { p: [Math.cos(a) * (SR + 0.07), 0.03, Math.sin(a) * (SR + 0.07)] }); }
    E.build(ring);
  }
  const head = bone('head', torso, [0, 0.12, 0.3]);
  {
    const P = new Parts(1.5);
    P.add('metal', G.taper(0.24, 0.2, 0.12, 0.16, 0.2), { c: CE.white, flat: true });
    P.add('metal', G.box(0.2, 0.05, 0.05, 0.012), { p: [0, 0.0, 0.1], c: CE.black });
    P.pair('metal', () => G.box(0.04, 0.1, 0.12, 0.01), { p: [0.13, 0, 0.02], c: CE.cobalt });
    P.build(head);
    const E = new Parts(1);
    for (const x of [-0.05, 0.05]) E.add('g_red', G.cyl(0.022, 0.022, 0.02, 10), { p: [x, 0.0, 0.128], r: [Math.PI / 2, 0, 0] });
    E.build(head);
  }
  bone('eye', head, [0, 0, 0.14]);
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    buildLeg(pelvis, n, [s * 0.22, -0.06, 0], 0, EL1, EL2, {
      uv: 1.2,
      thigh: (P, l) => {
        P.add('metal', G.cyl(0.1, 0.1, 0.12, 12), { r: [0, 0, Math.PI / 2], c: CE.dark });
        P.add('metal', G.taper(0.2, 0.14, l - 0.06, 0.24, 0.14), { p: [0, -l / 2, 0.0], c: CE.white, flat: true });
        P.add('metal', G.plate(0.12, l * 0.5, 0.03, 0.03), { p: [s * 0.1, -l / 2, 0], r: [0, s * Math.PI / 2, 0], c: CE.cobalt });
        P.add('metal', G.cyl(0.075, 0.075, 0.16, 12), { p: [0, -l, 0], r: [0, 0, Math.PI / 2], c: CE.dark });
      },
      shin: (P, l) => {
        P.add('metal', G.taper(0.09, 0.07, l - 0.05, 0.1, 0.08), { p: [0, -l / 2, 0], c: CE.dark, flat: true });
        P.add('metal', G.plate(0.11, l * 0.6, 0.03, 0.03), { p: [0, -l * 0.45, -0.06], c: CE.cobalt });
        P.add('dark', G.cyl(0.02, 0.02, l * 0.7, 6), { p: [0.05, -l * 0.5, 0.05], c: CE.black });
      },
      foot: (P) => {
        P.add('metal', G.cyl(0.06, 0.06, 0.12, 10), { r: [0, 0, Math.PI / 2], c: CE.dark });
        for (const a of [-0.45, 0, 0.45]) P.add('metal', G.box(0.06, 0.05, 0.2, 0.015), { p: [Math.sin(a) * 0.1, -EANK + 0.03, Math.cos(a) * 0.1], r: [0, a, 0], c: CE.white });
        P.add('metal', G.box(0.05, 0.05, 0.12, 0.015), { p: [0, -EANK + 0.03, -0.08], c: CE.dark });
      },
    });
  }
  return fixGlows(root);
}

export class EmpRig extends SupportRig {
  constructor() {
    super('emp', buildEmp, {
      legs: ['L', 'R'].map((n, i) => ({ n, parent: 'pelvis', psi: 0, L1: EL1, L2: EL2, ank: EANK, knee: false, rest: [(i ? -1 : 1) * 0.23, 0.04], toe: 0.25 })),
      gait: { stride: 1.15, strideK: 0.3, maxStride: 1.9, duty: 0.6, lift: 0.18, offsets: [0, 0.5] },
      fallD: 0.55, deathDuration: 3.8, core: 'cap', T0: 0.6, T1: 1.4,
      detach: [['ring', 1.8, 3.2, 0, 0.35], ['head', 2.0, 2.4, 0.6, 0.12]], emitAt: ['cap', 0, 0, 0], sparkCol: [0.5, 0.75, 1],
    });
    const B = this.B;
    this.hitboxes = [
      hb(B.head, 0, 0, 0.02, 0.15, 'head'),
      hb(B.cap, 0, 0, 0, 0.44, 'body'),
      hb(B.torso, 0, 0.3, -0.3, 0.3, 'body'),
      hb(B.pelvis, 0, -0.02, 0, 0.27, 'body'),
    ];
    this.muzzles = [bone('mz', B.cap, [0, 0, 0])];
    this.eyes = B.eye;
    this.spin = 2; this.charge = 0.25; this.dis = -1; this.windW = 0;
  }
  attack() { this.dis = 0; this.charge = 0; this.startPulse(0.9);
    const s = this.burst('spark', 80);
    this.emitAt(s, this.B.cap, 0, 0, 0, 60, { spread: 6, up: 2.5, life: 0.5, color: [0.45, 0.7, 1] });
  }
  summon() { this.startPulse(1); }

  animate(dt, a) {
    const B = this.B, t = this.time;
    const w = this.stepGait(dt, a), ph = this.gait.p * TAU;
    const pulse = this.tickPulse(dt);
    const jit = this.stun(dt, a, ['g_red', 'g_blue']);
    const fl = this.flinchAmt(), fd = this.flinchDir;
    this.windW = damp(this.windW, a.state === 'windup' ? this.windP : 0, 16, dt);
    const wind = this.windW;
    let dis = 0;
    if (this.dis >= 0) { this.dis += dt; const r = this.dis / 0.9; if (r >= 1) this.dis = -1; else dis = r < 0.08 ? r / 0.08 : 1 - smooth((r - 0.08) / 0.92); }
    // passive recharge after a discharge
    this.charge = Math.min(1, this.charge + dt * 0.25);
    const breathe = Math.sin(t * 1.8) * 0.014;
    const bob = 0.05 * w * (0.5 + 0.5 * Math.cos(2 * ph - 0.5));
    const crouch = wind * 0.12 - dis * 0.05;
    B.pelvis.position.set(0.035 * w * Math.sin(ph), EP - bob - crouch + breathe, -dis * 0.12 - fd.z * fl * 0.06);
    B.pelvis.rotation.set(0, 0.06 * w * Math.sin(ph), -0.035 * w * Math.sin(ph));
    const yaw = clamp(a.aimYaw || 0, -0.8, 0.8);
    const tr = wind > 0.05 ? noise1(t * 40) * 0.02 * wind : 0;
    B.torso.rotation.set(0.12 + 0.05 * w - wind * 0.22 + dis * 0.3 + fd.z * fl * 0.3 + jit + tr, yaw * 0.5 - 0.06 * w * Math.sin(ph), -fd.x * fl * 0.25 + jit * 0.5 + tr);
    B.head.rotation.set(-0.12 - 0.05 * w + wind * 0.2 + jit * 2, yaw * 0.4 + Math.sin(t * 0.7) * 0.3 * (1 - w) * (1 - wind), 0);
    const sj = wind * 0.012;
    B.cap.position.set(noise1(t * 31) * sj, 0.36 + noise1(t * 29 + 3) * sj, 0.12 + noise1(t * 37 + 7) * sj);
    this.spin = damp(this.spin, a.stunned ? 0.5 : 2 + wind * 26 + dis * 10, 3, dt);
    B.ring.rotation.y += this.spin * dt;
    B.ring.rotation.x = dis * 0.3 * Math.sin(this.dis * 30);
    B.ring.position.y = -dis * 0.04;
    this.solveLegs(wind * 0.05);
    if (!a.stunned) {
      const idle = 0.55 + 0.6 * this.charge + 0.25 * Math.sin(t * 3.4);
      const flick = wind > 0.6 && Math.random() < 0.25 ? 1.5 : 0;
      this.inst.setGlow(idle + wind * 3.5 + flick + dis * 7, 'g_blue');
      this.inst.setGlow(1 + wind * 0.6, 'g_red');
    }
    // crackle while near full charge
    if (wind > 0.5 && Math.random() < dt * 14) this.emitAt(this.burst('spark', 80), B.cap, (Math.random() - 0.5) * 0.5, (Math.random() - 0.3) * 0.5, (Math.random() - 0.5) * 0.5, 3, { spread: 1.5, up: 1, life: 0.25, color: [0.5, 0.75, 1] });
  }
  onImpact() {
    const p = this.localPos(this.B.cap, _v, 0, 0, 0);
    this.dSpark.emit(p.x, Math.max(0.3, p.y), p.z, 40, { spread: 6, up: 3, life: 0.6, color: [0.5, 0.75, 1] });
    this.B.cap.visible = false;
  }
}
