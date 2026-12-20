// Field-emitter support robots:
//  * Jammer: 2.6 m tripod on thin spider legs carrying a tall lattice mast, a rotating dish and blinking
//    violet beacons (plum + charcoal).
//  * Mirage (projector): four thin legs under a pearl/teal chassis; a big glassy projector lens floats above it
//    on a magnetic cradle, scans around and flashes on summon() (hologram launch).
//  * Aegis: stout navy/silver shield-generator walker with a three-prong pylon array on its back, a floating
//    blue core and a cyan halo ring that pulses up and down the prongs.
import * as THREE from 'three';
import { hb } from '../heavyKit.js';
import { SupportRig, buildLeg, fixGlows, rawMesh, glassMat, lattice, G, Parts, bone, clamp, lerp, smooth, damp, easeIn, noise1, TAU } from './support_kit.js';

const _v = new THREE.Vector3();
const fract = (x) => x - Math.floor(x);

// ======================================================================= JAMMER
const CJ = { plum: 0x6a3f82, plumDk: 0x452a58, char: 0x2a282e, white: 0x9c98a4, bare: 0xa4a6ac, black: 0x131215 };
const HUB_Y = 1.02, JL1 = 0.62, JL2 = 0.78, JANK = 0.04, MAST_H = 1.3;
const JLEGS = [['F1', Math.PI / 3], ['F2', -Math.PI / 3], ['B', Math.PI]].map(([n, psi]) => ({ n, psi, hip: [Math.sin(psi) * 0.2, -0.06, Math.cos(psi) * 0.2], rest: [Math.sin(psi) * 0.66, Math.cos(psi) * 0.66] }));

function buildJammer() {
  const root = new THREE.Group();
  const hub = bone('hub', root, [0, HUB_Y, 0]);
  {
    const P = new Parts(1);
    P.add('paint', G.cyl(0.3, 0.25, 0.3, 6), { r: [0, Math.PI / 6, 0], c: CJ.plum });
    P.add('metal', G.cyl(0.25, 0.31, 0.07, 6), { p: [0, 0.18, 0], r: [0, Math.PI / 6, 0], c: CJ.char });
    P.add('metal', G.cyl(0.24, 0.08, 0.22, 6), { p: [0, -0.26, 0], r: [0, Math.PI / 6, 0], c: CJ.char });
    for (const L of JLEGS) P.add('metal', G.cyl(0.075, 0.075, 0.14, 10), { p: [L.hip[0], L.hip[1], L.hip[2]], r: [0, L.psi + Math.PI / 2, Math.PI / 2], c: CJ.char });
    // side equipment boxes + whip antennas
    P.pair('metal', () => G.box(0.1, 0.2, 0.16, 0.025), { p: [0.3, 0.0, -0.08], c: CJ.char });
    P.pair('paint', () => G.plate(0.14, 0.16, 0.03, 0.03), { p: [0.355, 0.0, -0.08], r: [0, Math.PI / 2, 0], c: CJ.white });
    P.pair('metal', () => G.cyl(0.006, 0.01, 0.55, 4), { p: [0.22, 0.42, -0.15], r: [-0.2, 0, -0.3], c: CJ.bare });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; P.add('metal', G.cyl(0.015, 0.015, 0.02, 6), { p: [Math.cos(a) * 0.27, 0.1, Math.sin(a) * 0.27], r: [0, 0, Math.PI / 2], c: CJ.bare }); }
    P.decal(4, 0.2, 0.12, { p: [0, -0.02, -0.262], r: [0, Math.PI, 0] });
    P.add('g_vio', G.torus(0.285, 0.014, 4, 6), { p: [0, -0.1, 0], r: [Math.PI / 2, 0, Math.PI / 6] });
    P.build(hub);
  }
  const head = bone('head', hub, [0, 0.02, 0.26]);
  {
    const P = new Parts(2);
    P.add('metal', G.box(0.2, 0.12, 0.12, 0.03), { c: CJ.char });
    P.add('metal', G.cyl(0.05, 0.05, 0.06, 12), { p: [0, 0, 0.07], r: [Math.PI / 2, 0, 0], c: CJ.black });
    P.build(head);
    const E = new Parts(2);
    E.add('g_red', G.cyl(0.035, 0.035, 0.02, 12), { p: [0, 0, 0.1], r: [Math.PI / 2, 0, 0] });
    E.add('g_red', G.box(0.03, 0.02, 0.02, 0.004), { p: [0.07, 0.03, 0.065] });
    E.build(head);
  }
  bone('eye', head, [0, 0, 0.11]);
  const mast = bone('mast', hub, [0, 0.21, 0]);
  {
    const P = new Parts(2);
    P.add('metal', G.cyl(0.16, 0.18, 0.05, 6), { c: CJ.char });
    lattice(P, 'metal', MAST_H, 0.13, 0.05, 7, 0.016, CJ.bare);
    for (const y of [0.35, 0.75, 1.1]) P.add('metal', G.cyl(lerp(0.15, 0.06, y / MAST_H), lerp(0.15, 0.06, y / MAST_H), 0.03, 6), { p: [0, y, 0], c: CJ.plumDk });
    P.add('metal', G.cyl(0.035, 0.05, 0.08, 8), { p: [0, MAST_H + 0.02, 0], c: CJ.char });
    P.build(mast);
    const E = new Parts(2);
    for (const [y, k] of [[0.4, 0], [0.78, 1], [1.12, 2]]) {
      const r = lerp(0.13, 0.05, y / MAST_H) + 0.02;
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + Math.PI / 6 + k; E.add('g_vio', G.sphere(0.034, 8, 6), { p: [Math.cos(a) * r, y, Math.sin(a) * r] }); }
    }
    E.add('g_vio', G.sphere(0.055, 10, 8), { p: [0, MAST_H + 0.1, 0] });
    E.build(mast);
  }
  const dish = bone('dish', mast, [0, 0.86, 0]);
  {
    const P = new Parts(2);
    P.add('metal', G.cyl(0.075, 0.075, 0.08, 10), { c: CJ.char });
    P.add('metal', G.box(0.05, 0.05, 0.26, 0.012), { p: [0, 0, 0.12], c: CJ.char });
    P.add('metal', G.box(0.1, 0.1, 0.12, 0.02), { p: [0, 0, -0.12], c: CJ.plumDk });
    const bowl = [[0.0, 0.0], [0.08, 0.005], [0.18, 0.025], [0.27, 0.07], [0.3, 0.095], [0.29, 0.1], [0.26, 0.08], [0.17, 0.04], [0.07, 0.02], [0, 0.015]];
    P.add('metal', G.lathe(bowl, 24), { p: [0, 0, 0.24], r: [Math.PI / 2, 0, 0], c: CJ.white });
    P.add('metal', G.torus(0.3, 0.012, 5, 28), { p: [0, 0, 0.335], c: CJ.plum });
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + Math.PI / 2; P.add('metal', G.tube([[Math.cos(a) * 0.27, Math.sin(a) * 0.27, 0.33], [0, 0, 0.5]], 0.008, 2, 4), { c: CJ.bare }); }
    P.add('metal', G.cyl(0.03, 0.02, 0.06, 8), { p: [0, 0, 0.5], r: [Math.PI / 2, 0, 0], c: CJ.char });
    P.build(dish);
    const E = new Parts(2);
    E.add('g_vio', G.sphere(0.032, 8, 6), { p: [0, 0, 0.54] });
    E.add('g_vio', G.torus(0.2, 0.008, 4, 24), { p: [0, 0, 0.3] });
    E.build(dish);
  }
  for (const L of JLEGS) {
    buildLeg(hub, L.n, L.hip, L.psi, JL1, JL2, {
      uv: 1.4,
      thigh: (P, l) => {
        P.add('metal', G.cyl(0.05, 0.05, 0.1, 8), { r: [0, 0, Math.PI / 2], c: CJ.char });
        P.add('metal', G.cyl(0.032, 0.04, l, 8), { p: [0, -l / 2, 0], c: CJ.plumDk });
        P.add('metal', G.box(0.05, l * 0.55, 0.06, 0.015), { p: [0, -l * 0.45, 0.03], c: CJ.plum });
        P.add('metal', G.sphere(0.05, 10, 8), { p: [0, -l, 0], c: CJ.char });
      },
      shin: (P, l) => {
        P.add('metal', G.cyl(0.03, 0.014, l - 0.04, 8), { p: [0, -l / 2, 0], c: CJ.char });
        P.add('metal', G.cyl(0.04, 0.04, 0.12, 8), { p: [0, -0.1, 0], c: CJ.white });
        P.add('metal', G.cone(0.035, 0.06, 8), { p: [0, -l + 0.01, 0], r: [Math.PI, 0, 0], c: CJ.bare });
      },
    });
  }
  return fixGlows(root);
}

export class JammerRig extends SupportRig {
  constructor() {
    super('jammer', buildJammer, {
      legs: JLEGS.map((L) => ({ n: L.n, parent: 'hub', psi: L.psi, L1: JL1, L2: JL2, ank: JANK, knee: true, rest: L.rest })),
      gait: { stride: 0.85, strideK: 0.15, maxStride: 1.2, duty: 0.72, lift: 0.2, offsets: [0, 1 / 3, 2 / 3] },
      fallD: 0.5, fallAng: 1.3, T0: 0.5, T1: 1.55, drop: 0.05, deathDuration: 4.2, core: 'hub',
      detach: [['dish', 1.5, 2.6, 0, 0.3], ['head', 1.8, 2.5, 0.4, 0.1]], emitAt: ['mast', 0, 0.9, 0], sparkCol: [0.75, 0.45, 1],
    });
    const B = this.B;
    this.hitboxes = [
      hb(B.head, 0, 0, 0.03, 0.13, 'head'),
      hb(B.hub, 0, -0.02, 0, 0.36, 'body'),
      hb(B.mast, 0, 0.38, 0, 0.2, 'body'),
      hb(B.mast, 0, 0.78, 0, 0.17, 'body'),
      hb(B.mast, 0, 1.2, 0, 0.14, 'body'),
      hb(B.dish, 0, 0, 0.26, 0.3, 'body'),
    ];
    this.muzzles = [bone('mz', B.dish, [0, 0, 0.54])];
    this.eyes = B.eye;
    this.dishSpin = 0.9;
  }
  attack() { this.startPulse(1.2); }
  summon() { this.startPulse(1.6); }

  animate(dt, a) {
    const B = this.B, t = this.time;
    const w = this.stepGait(dt, a), ph = this.gait.p * TAU;
    const pulse = this.tickPulse(dt);
    const jit = this.stun(dt, a, ['g_red', 'g_vio']);
    const fl = this.flinchAmt(), fd = this.flinchDir;
    // three-beat gait: small bob each footfall, hub rolls toward the lifted leg
    B.hub.position.set(0.025 * w * Math.sin(ph), HUB_Y - 0.03 * w * (0.5 + 0.5 * Math.cos(3 * ph)) + Math.sin(t * 1.3) * 0.01, -fd.z * fl * 0.06);
    B.hub.rotation.set(0.03 * w * Math.sin(3 * ph) + fd.z * fl * 0.12 + jit, Math.sin(t * 0.35) * 0.1 * (1 - w), -0.03 * w * Math.cos(ph) - fd.x * fl * 0.12 + jit);
    // tall mast lags + sways
    B.mast.rotation.set(-0.04 * w * Math.sin(3 * ph - 0.8) + Math.sin(t * 0.8) * 0.015 - fd.z * fl * 0.15 + jit * 1.5, 0, Math.sin(t * 0.63 + 1) * 0.015 + fd.x * fl * 0.15 - 0.025 * w * Math.cos(ph - 0.8));
    this.dishSpin = damp(this.dishSpin, a.stunned ? 0 : 0.9 + pulse * 6, 2, dt);
    B.dish.rotation.y += this.dishSpin * dt;
    B.dish.rotation.x = -0.12 + Math.sin(t * 0.5) * 0.12;
    B.head.rotation.set(Math.sin(t * 0.9) * 0.08, clamp(a.aimYaw || 0, -0.6, 0.6) + Math.sin(t * 0.7) * 0.3, 0);
    this.solveLegs();
    if (!a.stunned) {
      // violet beacons: double blink + slow breathing glow (the jam field emitter)
      const q = fract(t * 0.8);
      const blink = q < 0.07 || (q > 0.16 && q < 0.23) ? 3.2 : 0.55 + 0.25 * Math.sin(t * 2.4);
      this.inst.setGlow(blink + pulse * 3, 'g_vio');
      this.inst.setGlow(1, 'g_red');
    }
  }
}

// ======================================================================= MIRAGE (projector)
const CP = { pearl: 0xb4b0a8, teal: 0x2a8a84, tealDk: 0x1c5c58, dark: 0x262a2e, bare: 0xa4a8ac, black: 0x131416 };
const PB_Y = 0.86, PL1 = 0.52, PL2 = 0.62, PANK = 0.03, LR = 0.32;
const PLEGS = [[1, 1, 'FL'], [-1, 1, 'FR'], [1, -1, 'BL'], [-1, -1, 'BR']].map(([sx, sz, n]) => ({ n, psi: Math.atan2(sx, sz * 0.9), hip: [sx * 0.15, -0.1, sz * 0.13], rest: [sx * 0.42, sz * 0.4] }));

function buildProjector() {
  const root = new THREE.Group();
  const body = bone('body', root, [0, PB_Y, 0]);
  {
    const P = new Parts(1.2);
    P.add('paint', G.lathe([[0, -0.2], [0.14, -0.19], [0.25, -0.12], [0.28, 0.0], [0.25, 0.1], [0.16, 0.16], [0, 0.17]], 20), { s: [1, 1, 1.15], c: CP.pearl });
    P.add('paint', G.torus(0.275, 0.03, 6, 24), { r: [Math.PI / 2, 0, 0], s: [1, 1.15, 1], c: CP.teal });
    P.add('metal', G.cyl(0.12, 0.16, 0.08, 16), { p: [0, -0.2, 0], c: CP.dark });
    for (const L of PLEGS) P.add('metal', G.sphere(0.07, 10, 8), { p: L.hip, c: CP.dark });
    // cradle: three thin forks rising to the floating lens
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + Math.PI / 2;
      P.add('metal', G.tube([[Math.cos(a) * 0.12, 0.14, Math.sin(a) * 0.12], [Math.cos(a) * 0.2, 0.26, Math.sin(a) * 0.2], [Math.cos(a) * 0.17, 0.34, Math.sin(a) * 0.17]], 0.016, 8, 5), { c: CP.bare });
    }
    P.add('metal', G.cyl(0.1, 0.13, 0.05, 16), { p: [0, 0.18, 0], c: CP.dark });
    P.add('metal', G.box(0.18, 0.1, 0.12, 0.03), { p: [0, 0.0, -0.3], c: CP.tealDk });
    P.decal(7, 0.14, 0.14, { p: [0.0, 0.02, 0.318], r: [0.05, 0, 0] });
    P.build(body);
    const E = new Parts(1);
    E.add('g_cyan', G.torus(0.1, 0.014, 4, 20), { p: [0, 0.21, 0], r: [Math.PI / 2, 0, 0] });
    E.add('g_cyan', G.cyl(0.06, 0.06, 0.02, 12), { p: [0, -0.245, 0] });
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + Math.PI / 2; E.add('g_cyan', G.sphere(0.022, 8, 6), { p: [Math.cos(a) * 0.17, 0.35, Math.sin(a) * 0.17] }); }
    E.build(body);
  }
  const lens = bone('lens', body, [0, 0.58, 0]);
  {
    const P = new Parts(1.5);
    P.add('metal', G.torus(LR, 0.055, 10, 36), { c: CP.pearl });
    P.add('metal', G.torus(LR - 0.06, 0.02, 6, 32), { p: [0, 0, 0.03], c: CP.dark });
    // rear projector barrel
    P.add('metal', G.lathe([[LR - 0.02, 0], [LR - 0.05, -0.1], [0.2, -0.2], [0.12, -0.27], [0.06, -0.3], [0, -0.3]], 24), { r: [-Math.PI / 2, 0, 0], c: CP.teal });
    P.add('metal', G.cyl(0.05, 0.05, 0.12, 10), { p: [0, 0, -0.33], r: [Math.PI / 2, 0, 0], c: CP.dark });
    // top fins + side gimbal knobs
    P.pair('metal', () => G.extrude([[0, 0], [0.03, 0], [0.012, 0.16], [0, 0.16]], 0.025, 0.006), { p: [0.11, LR + 0.03, -0.06], r: [0, Math.PI / 2, -0.25], c: CP.teal });
    P.pair('metal', () => G.cyl(0.06, 0.06, 0.06, 12), { p: [LR + 0.06, 0, -0.03], r: [0, 0, Math.PI / 2], c: CP.dark });
    P.build(lens);
    const E = new Parts(1);
    E.add('g_cyan', G.torus(0.15, 0.018, 6, 28), { p: [0, 0, 0.03] });
    E.add('g_cyan', G.torus(0.08, 0.008, 4, 20), { p: [0, 0, 0.035] });
    E.build(lens);
    const R = new Parts(1);
    R.add('g_red', G.cyl(0.04, 0.04, 0.02, 14), { p: [0, 0, 0.05], r: [Math.PI / 2, 0, 0] });
    R.build(lens);
    rawMesh(lens, G.sphere(LR - 0.02, 24, 12, 0, TAU, 0, Math.PI / 2), glassMat(0x50e8ff, 0.33), 'glass', [0, 0, 0.0], [1, 1, 1]).rotation.x = Math.PI / 2;
    lens.children[lens.children.length - 1].scale.set(1, 0.32, 1);
  }
  bone('eye', lens, [0, 0, 0.08]);
  const ring = bone('lring', lens, [0, 0, -0.02]);
  {
    const P = new Parts(1.5);
    for (let i = 0; i < 5; i++) P.add('metal', G.torus(LR + 0.08, 0.022, 6, 10, TAU / 5 - 0.35), { r: [0, 0, (i / 5) * TAU], c: CP.dark });
    P.build(ring);
    const E = new Parts(1);
    for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU - 0.17; E.add('g_cyan', G.box(0.03, 0.03, 0.05, 0.008), { p: [Math.cos(a) * (LR + 0.08), Math.sin(a) * (LR + 0.08), 0], r: [0, 0, a] }); }
    E.build(ring);
  }
  for (const L of PLEGS) {
    buildLeg(body, L.n, L.hip, L.psi, PL1, PL2, {
      uv: 1.4,
      thigh: (P, l) => {
        P.add('metal', G.cyl(0.03, 0.04, l, 8), { p: [0, -l / 2, 0], c: CP.pearl });
        P.add('metal', G.box(0.03, l * 0.5, 0.05, 0.01), { p: [0, -l * 0.5, 0.03], c: CP.teal });
        P.add('metal', G.sphere(0.045, 10, 8), { p: [0, -l, 0], c: CP.dark });
      },
      shin: (P, l) => {
        P.add('metal', G.cyl(0.028, 0.012, l - 0.03, 8), { p: [0, -l / 2, 0], c: CP.dark });
        P.add('metal', G.cyl(0.036, 0.036, 0.16, 8), { p: [0, -0.12, 0], c: CP.pearl });
      },
    });
  }
  return fixGlows(root);
}

export class ProjectorRig extends SupportRig {
  constructor() {
    super('projector', buildProjector, {
      legs: PLEGS.map((L) => ({ n: L.n, parent: 'body', psi: L.psi, L1: PL1, L2: PL2, ank: PANK, knee: true, rest: L.rest })),
      gait: { stride: 0.8, strideK: 0.2, maxStride: 1.3, duty: 0.7, lift: 0.15, offsets: [0, 0.5, 0.75, 0.25] },
      fallD: 0.45, fallAng: 1.3, deathDuration: 3.8, core: 'body',
      detach: [['lens', 1.6, 3.0, 0, 0.36]], emitAt: ['lens', 0, 0, 0], sparkCol: [0.4, 0.95, 1],
    });
    const B = this.B;
    this.hitboxes = [
      hb(B.lens, 0, 0, -0.06, 0.4, 'head'),
      hb(B.body, 0, -0.01, 0, 0.32, 'body'),
    ];
    this.muzzles = [bone('mz', B.lens, [0, 0, 0.1])];
    this.eyes = B.eye;
    this.ringSpin = 1.5;
  }
  summon() { this.startPulse(1.4); }
  attack() { this.startPulse(1.0); }

  animate(dt, a) {
    const B = this.B, t = this.time;
    const w = this.stepGait(dt, a), ph = this.gait.p * TAU;
    const pulse = this.tickPulse(dt);
    const jit = this.stun(dt, a, ['g_red', 'g_cyan']);
    const fl = this.flinchAmt(), fd = this.flinchDir;
    B.body.position.set(0.015 * w * Math.sin(2 * ph), PB_Y - 0.025 * w * (0.5 + 0.5 * Math.cos(4 * ph)) + Math.sin(t * 1.4) * 0.01, -fd.z * fl * 0.05);
    B.body.rotation.set(0.03 * w + fd.z * fl * 0.15 + jit, 0, 0.02 * w * Math.sin(2 * ph) - fd.x * fl * 0.15 + jit);
    // floating lens: bob on its magnetic cushion, scanning yaw, kick back on the flash
    const yaw = (a.aimYaw ? clamp(a.aimYaw, -1, 1) * 0.5 : 0) + Math.sin(t * 0.45) * 0.6 + Math.sin(t * 1.7) * 0.06;
    B.lens.position.set(Math.sin(t * 1.1) * 0.012, 0.58 + Math.sin(t * 1.6) * 0.035 + pulse * 0.04, -pulse * 0.08);
    B.lens.rotation.set(-0.06 + Math.sin(t * 0.9) * 0.06 - pulse * 0.25 + jit * 3, yaw * (a.stunned ? 0.2 : 1), Math.sin(t * 0.7) * 0.05 + jit * 2);
    const ps = 1 + pulse * 0.08; B.lens.scale.set(ps, ps, 1);
    this.ringSpin = damp(this.ringSpin, a.stunned ? 0.3 : 1.5 + w + pulse * 14, 3, dt);
    B.lring.rotation.z += this.ringSpin * dt;
    this.solveLegs();
    if (!a.stunned) {
      const shimmer = 1.1 + 0.3 * Math.sin(t * 4.3) + (Math.random() < 0.04 ? 0.6 : 0);
      this.inst.setGlow(shimmer + pulse * 6, 'g_cyan');
      this.inst.setGlow(1 + pulse * 1.5, 'g_red');
    }
    if (pulse > 0.9 && !this._flashed) { this._flashed = true; this.emitAt(this.burst('spark', 40), B.lens, 0, 0, 0.1, 26, { spread: 2.5, up: 1, life: 0.45, color: [0.4, 0.95, 1] }); }
    if (!pulse) this._flashed = false;
  }
}

// ======================================================================= AEGIS
const CA = { navy: 0x26406a, navyDk: 0x18294a, silver: 0xb4bac2, dark: 0x22262c, bare: 0xa6aaae, black: 0x121315 };
const AP = 0.8, AL1 = 0.41, AL2 = 0.4, AANK = 0.1;

function buildAegis() {
  const root = new THREE.Group();
  const pelvis = bone('pelvis', root, [0, AP, 0]);
  {
    const P = new Parts(1);
    P.add('metal', G.box(0.62, 0.2, 0.42, 0.06), { c: CA.dark });
    P.pair('metal', () => G.cyl(0.13, 0.13, 0.12, 14), { p: [0.3, -0.04, 0], r: [0, 0, Math.PI / 2], c: CA.silver });
    P.add('metal', G.plate(0.5, 0.16, 0.06, 0.05), { p: [0, -0.02, 0.22], c: CA.navyDk });
    P.build(pelvis);
  }
  const torso = bone('torso', pelvis, [0, 0.12, 0]);
  {
    const P = new Parts(0.9);
    P.add('paint', G.box(0.84, 0.5, 0.62, 0.1, 2), { p: [0, 0.3, -0.02], c: CA.navy });
    P.add('paint', G.extrude([[-0.3, 0.06], [0.3, 0.06], [0.36, 0.3], [0.24, 0.5], [-0.24, 0.5], [-0.36, 0.3]], 0.14, 0.03), { p: [0, 0, 0.3], c: CA.navyDk });
    P.pair('paint', () => G.plate(0.5, 0.46, 0.07, 0.1), { p: [0.45, 0.3, -0.02], r: [0, Math.PI / 2, 0.1], c: CA.silver });
    P.add('paint', G.box(0.74, 0.05, 0.05, 0.015), { p: [0, 0.5, 0.36], c: CA.silver });
    P.pair('metal', () => G.box(0.05, 0.34, 0.06, 0.015), { p: [0.49, 0.3, -0.02], r: [0, 0, 0.1], c: CA.dark });
    // back power cells
    for (let i = 0; i < 3; i++) P.add('metal', G.cyl(0.07, 0.07, 0.36, 12), { p: [-0.2 + i * 0.2, 0.28, -0.38], c: i === 1 ? CA.silver : CA.navyDk });
    P.add('metal', G.box(0.7, 0.08, 0.1, 0.02), { p: [0, 0.48, -0.36], c: CA.dark });
    P.add('metal', G.cyl(0.2, 0.24, 0.06, 16), { p: [0, 0.56, -0.04], c: CA.dark });
    P.add('hazard', G.box(0.86, 0.05, 0.05, 0.01), { p: [0, 0.07, 0.3], c: 0xffffff, uvMul: [4, 1] });
    P.decal(5, 0.18, 0.18, { p: [0.49, 0.36, 0.1], r: [0, Math.PI / 2, 0.1] });
    P.pair('g_cyan', () => G.box(0.015, 0.3, 0.025, 0.004), { p: [0.495, 0.3, 0.09], r: [0, 0, 0.1] });
    P.add('g_cyan', G.box(0.3, 0.025, 0.015, 0.004), { p: [0, 0.2, 0.376] });
    P.build(torso);
  }
  const head = bone('head', torso, [0, 0.44, 0.3]);
  {
    const P = new Parts(1.5);
    P.add('metal', G.box(0.32, 0.13, 0.16, 0.04), { c: CA.dark });
    P.add('metal', G.extrude([[-0.08, -0.02], [0.1, -0.06], [0.12, 0.04], [-0.06, 0.08]], 0.36, 0.02), { p: [0, 0.03, 0.0], r: [0, -Math.PI / 2, 0], c: CA.silver });
    P.build(head);
    const E = new Parts(1);
    E.add('g_red', G.box(0.22, 0.025, 0.02, 0.005), { p: [0, -0.01, 0.085] });
    E.add('g_red', G.cyl(0.026, 0.026, 0.02, 10), { p: [-0.07, -0.01, 0.09], r: [Math.PI / 2, 0, 0] });
    E.build(head);
  }
  bone('eye', head, [0, -0.01, 0.1]);
  const pylon = bone('pylon', torso, [0, 0.53, -0.04]);
  {
    const P = new Parts(1.5);
    P.add('metal', G.cyl(0.08, 0.1, 0.12, 12), { p: [0, 0.06, 0], c: CA.silver });
    P.add('metal', G.lathe([[0.06, 0], [0.2, 0.03], [0.32, 0.08], [0.34, 0.1], [0.31, 0.1], [0.18, 0.06], [0.06, 0.04]], 28), { p: [0, 0.1, 0], c: CA.silver });
    P.add('metal', G.torus(0.33, 0.018, 6, 30), { p: [0, 0.2, 0], r: [Math.PI / 2, 0, 0], c: CA.navyDk });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + Math.PI / 2, c = Math.cos(a), s = Math.sin(a);
      P.add('metal', G.tube([[c * 0.3, 0.18, s * 0.3], [c * 0.36, 0.3, s * 0.36], [c * 0.29, 0.46, s * 0.29], [c * 0.21, 0.55, s * 0.21]], 0.028, 14, 6), { c: CA.navyDk });
      for (const k of [0.28, 0.4]) P.add('metal', G.cyl(0.045, 0.045, 0.025, 10), { p: [c * lerp(0.36, 0.3, (k - 0.28) / 0.18), k, s * lerp(0.36, 0.3, (k - 0.28) / 0.18)], c: CA.silver });
    }
    P.build(pylon);
    const E = new Parts(1.5);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + Math.PI / 2; E.add('g_cyan', G.sphere(0.055, 12, 8), { p: [Math.cos(a) * 0.21, 0.58, Math.sin(a) * 0.21] }); }
    E.add('g_cyan', G.torus(0.25, 0.01, 4, 28), { p: [0, 0.17, 0], r: [Math.PI / 2, 0, 0] });
    E.build(pylon);
  }
  const core = bone('core', pylon, [0, 0.36, 0]);
  {
    const E = new Parts(1);
    E.add('g_blue', G.sphere(0.09, 16, 12));
    E.add('g_blue', G.torus(0.13, 0.008, 4, 20), { r: [0.6, 0, 0.4] });
    E.build(core);
  }
  const halo = bone('halo', pylon, [0, 0.4, 0]);
  {
    const E = new Parts(1);
    E.add('g_cyan', G.torus(0.27, 0.012, 4, 36), { r: [Math.PI / 2, 0, 0] });
    E.build(halo);
  }
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    buildLeg(pelvis, n, [s * 0.3, -0.06, 0], 0, AL1, AL2, {
      thigh: (P, l) => {
        P.add('metal', G.taper(0.26, 0.2, l, 0.3, 0.22), { p: [0, -l / 2, 0], c: CA.navy, flat: true });
        P.add('metal', G.plate(0.22, l * 0.6, 0.05, 0.05), { p: [0, -l / 2, 0.14], r: [-0.1, 0, 0], c: CA.silver });
        P.add('metal', G.cyl(0.1, 0.1, 0.24, 12), { p: [0, -l, 0], r: [0, 0, Math.PI / 2], c: CA.dark });
      },
      shin: (P, l) => {
        P.add('metal', G.cyl(0.11, 0.13, l, 12), { p: [0, -l / 2, 0], c: CA.dark });
        P.add('metal', G.plate(0.22, l * 0.7, 0.05, 0.05), { p: [0, -l / 2, 0.12], c: CA.navy });
      },
      foot: (P) => {
        P.add('metal', G.box(0.3, 0.1, 0.42, 0.04), { p: [0, -AANK + 0.05, 0.05], c: CA.dark });
        P.add('metal', G.box(0.24, 0.06, 0.3, 0.03), { p: [0, -0.02, 0.02], c: CA.navy });
        for (const x of [-0.1, 0.1]) P.add('metal', G.box(0.1, 0.07, 0.12, 0.02), { p: [x, -AANK + 0.035, 0.3], c: CA.silver });
      },
    });
  }
  return fixGlows(root);
}

export class AegisRig extends SupportRig {
  constructor() {
    super('aegis', buildAegis, {
      legs: ['L', 'R'].map((n, i) => ({ n, parent: 'pelvis', psi: 0, L1: AL1, L2: AL2, ank: AANK, knee: true, rest: [(i ? -1 : 1) * 0.31, 0.03], toe: 0.15 })),
      gait: { stride: 0.95, strideK: 0.25, maxStride: 1.5, duty: 0.64, lift: 0.14, offsets: [0, 0.5] },
      fallD: 0.6, deathDuration: 4.0, core: 'torso',
      detach: [['pylon', 1.6, 3.2, -0.6, 0.3], ['head', 2.0, 2.5, 0.5, 0.12]], emitAt: ['pylon', 0, 0.4, 0], sparkCol: [0.4, 0.9, 1],
    });
    const B = this.B;
    this.hitboxes = [
      hb(B.head, 0, 0, 0.02, 0.17, 'head'),
      hb(B.torso, 0, 0.3, 0, 0.5, 'body'),
      hb(B.pylon, 0, 0.32, 0, 0.36, 'body'),
      hb(B.pelvis, 0, -0.02, 0, 0.32, 'body'),
    ];
    this.muzzles = [bone('mz', B.core, [0, 0, 0])];
    this.eyes = B.eye;
  }
  attack() { this.startPulse(1.2); }
  summon() { this.startPulse(1.4); }

  animate(dt, a) {
    const B = this.B, t = this.time;
    const w = this.stepGait(dt, a), ph = this.gait.p * TAU;
    const pulse = this.tickPulse(dt);
    const jit = this.stun(dt, a, ['g_red', 'g_cyan', 'g_blue']);
    const fl = this.flinchAmt(), fd = this.flinchDir;
    const bob = 0.05 * w * (0.5 + 0.5 * Math.cos(2 * ph - 0.6));
    B.pelvis.position.set(0.06 * w * Math.sin(ph), AP - bob + Math.sin(t * 1.5) * 0.008, -fd.z * fl * 0.06);
    B.pelvis.rotation.set(0, 0.05 * w * Math.sin(ph), -0.05 * w * Math.sin(ph));
    B.torso.rotation.set(0.04 * w + fd.z * fl * 0.25 + jit, -0.05 * w * Math.sin(ph), 0.03 * w * Math.sin(ph) - fd.x * fl * 0.2 + jit);
    B.head.rotation.set(Math.sin(t * 0.8) * 0.05, clamp(a.aimYaw || 0, -0.8, 0.8) * 0.6 + Math.sin(t * 0.5) * 0.4 * (1 - w), 0);
    B.pylon.rotation.y += (a.stunned ? 0.1 : 0.6 + pulse * 4) * dt;
    B.pylon.rotation.x = -0.04 * w * Math.sin(2 * ph);
    // pulse wave: halo rides up the prongs and resets; core bobs
    const q = fract(t * 0.55);
    B.halo.position.y = 0.18 + q * 0.38;
    const hs = lerp(1.25, 0.82, q) * (1 + pulse * 0.2);
    B.halo.scale.set(hs, hs, hs);
    B.core.position.y = 0.36 + Math.sin(t * 2.1) * 0.03;
    B.core.rotation.y += dt * 2;
    this.solveLegs();
    if (!a.stunned) {
      this.inst.setGlow(1.1 + 0.4 * Math.sin(t * 3.45) + pulse * 3, 'g_cyan');
      this.inst.setGlow(1.2 + 0.5 * Math.sin(t * 2.1) + pulse * 3, 'g_blue');
      this.inst.setGlow(1, 'g_red');
    }
  }
}
