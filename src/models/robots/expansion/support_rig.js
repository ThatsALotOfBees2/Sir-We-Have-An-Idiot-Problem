// "Foreman": 2.4 m heavy repair rig. Safety-yellow + black hazard livery, hard-hat head with a green beacon,
// a giant wrench right arm (melee swing), a welder-torch left arm that flickers green while it "repairs",
// and a back-mounted repair crane with a swinging hook lamp. Green repair lights pulse (aura emitter).
import * as THREE from 'three';
import { hb } from '../heavyKit.js';
import { SupportRig, buildLeg, fixGlows, G, Parts, bone, clamp, lerp, smooth, damp, easeIn, noise1, TAU } from './support_kit.js';

const C = { yel: 0xe6c21c, yelDk: 0xb08a14, black: 0x1a1a1a, steel: 0x50555c, dark: 0x2a2d32, bare: 0xa2a6aa, rubber: 0x161616, chrome: 0xc4c8cc };
const FP = 1.02, FL1 = 0.5, FL2 = 0.48, FANK = 0.12, UA = 0.5, FA = 0.44;

function buildForeman() {
  const root = new THREE.Group();
  const pelvis = bone('pelvis', root, [0, FP, 0]);
  {
    const P = new Parts(0.9);
    P.add('metal', G.box(0.76, 0.26, 0.48, 0.07), { c: C.dark });
    P.add('metal', G.plate(0.62, 0.2, 0.08, 0.06), { p: [0, -0.02, 0.26], c: C.yelDk });
    P.pair('metal', () => G.cyl(0.17, 0.17, 0.14, 14), { p: [0.37, -0.06, 0], r: [0, 0, Math.PI / 2], c: C.steel });
    P.add('metal', G.cyl(0.24, 0.28, 0.22, 14), { p: [0, 0.18, -0.02], c: C.black });
    P.build(pelvis);
  }
  const torso = bone('torso', pelvis, [0, 0.2, -0.02]);
  {
    const P = new Parts(0.7);
    const prof = [[-0.36, 0.0], [0.22, 0.0], [0.4, 0.22], [0.44, 0.6], [0.3, 0.84], [-0.2, 0.88], [-0.42, 0.62], [-0.44, 0.2]];
    P.add('paint', G.extrude(prof, 1.04, 0.07, 2), { r: [0, -Math.PI / 2, 0], c: C.yel });
    P.add('paint', G.plate(0.7, 0.42, 0.08, 0.1), { p: [0, 0.48, 0.44], r: [-0.08, 0, 0], c: C.yelDk });
    P.add('metal', G.box(0.4, 0.22, 0.06, 0.03), { p: [0, 0.48, 0.48], r: [-0.08, 0, 0], c: C.black });
    // shoulder yokes
    P.pair('metal', () => G.box(0.36, 0.3, 0.5, 0.07), { p: [0.6, 0.7, 0], c: C.steel });
    // back: gas bottles + toolbox + crane turntable
    P.pair('metal', () => G.capsule(0.09, 0.42, 4, 12), { p: [0.2, 0.42, -0.52], c: C.steel });
    P.pair('metal', () => G.cyl(0.04, 0.04, 0.08, 8), { p: [0.2, 0.74, -0.52], c: C.bare });
    P.add('metal', G.box(0.22, 0.32, 0.16, 0.03), { p: [0, 0.38, -0.52], c: C.black });
    P.add('metal', G.cyl(0.14, 0.16, 0.1, 14), { p: [0.4, 0.88, -0.28], c: C.dark });
    // belly + hoses
    P.add('metal', G.box(0.7, 0.14, 0.5, 0.04), { p: [0, 0.03, 0], c: C.dark });
    P.pair('dark', () => G.hose([[0.25, 0.7, -0.45], [0.55, 0.85, -0.25], [0.66, 0.78, 0.0]], 0.045, 7), { c: C.rubber });
    P.add('hazard', G.box(1.08, 0.12, 0.1, 0.02), { p: [0, 0.18, 0.37], r: [-0.3, 0, 0], c: 0xffffff, uvMul: [5, 1] });
    P.pair('hazard', () => G.box(0.04, 0.32, 0.52, 0.01), { p: [0.78, 0.7, 0], c: 0xffffff, uvMul: [1, 2] });
    P.decal(13, 0.24, 0.24, { p: [0.523, 0.4, 0.05], r: [0, Math.PI / 2, 0] });
    P.decal(3, 0.22, 0.22, { p: [0, 0.6, -0.445], r: [0, Math.PI, 0] });
    // green repair lights: chest cross + side strips
    P.add('g_green', G.box(0.06, 0.18, 0.02, 0.005), { p: [0, 0.48, 0.515], r: [-0.08, 0, 0] });
    P.add('g_green', G.box(0.18, 0.06, 0.02, 0.005), { p: [0, 0.48, 0.515], r: [-0.08, 0, 0] });
    P.pair('g_green', () => G.box(0.02, 0.05, 0.36, 0.005), { p: [0.525, 0.6, -0.05] });
    P.build(torso);
  }
  const head = bone('head', torso, [0, 0.96, 0.16]);
  {
    const P = new Parts(1.2);
    P.add('paint', G.sphere(0.27, 18, 10, 0, TAU, 0, Math.PI / 2), { p: [0, 0.04, 0], s: [1, 0.78, 1.1], c: C.yel });
    P.add('paint', G.cyl(0.34, 0.35, 0.035, 20), { p: [0, 0.04, 0.04], s: [1, 1, 1.12], c: C.yel });
    P.add('paint', G.box(0.08, 0.07, 0.56, 0.025), { p: [0, 0.22, 0], c: C.yelDk });
    P.build(head);
    const M = new Parts(1.2);
    M.add('metal', G.box(0.36, 0.16, 0.3, 0.05), { p: [0, -0.06, 0.01], c: C.dark });
    M.add('metal', G.box(0.3, 0.07, 0.06, 0.02), { p: [0, -0.04, 0.16], c: C.black });
    for (let i = 0; i < 4; i++) M.add('metal', G.box(0.025, 0.06, 0.03, 0.006), { p: [-0.075 + i * 0.05, -0.12, 0.16], c: C.bare });
    M.add('metal', G.cyl(0.04, 0.05, 0.05, 10), { p: [0, 0.25, -0.08], c: C.dark });
    M.build(head);
    const E = new Parts(1);
    E.add('g_red', G.box(0.24, 0.022, 0.02, 0.005), { p: [0, -0.04, 0.192] });
    for (const x of [-0.07, 0.07]) E.add('g_red', G.cyl(0.026, 0.026, 0.02, 10), { p: [x, -0.04, 0.195], r: [Math.PI / 2, 0, 0] });
    E.add('g_green', G.sphere(0.05, 10, 8), { p: [0, 0.3, -0.08] });
    E.build(head);
  }
  bone('eye', head, [0, -0.04, 0.2]);
  // crane: turntable bone (yaw) -> jib bone (pitch) -> hook (pendulum)
  const crane = bone('crane', torso, [0.4, 0.93, -0.28]);
  {
    const P = new Parts(1.2);
    P.add('metal', G.box(0.12, 0.14, 0.14, 0.03), { p: [0, 0.05, 0], c: C.yelDk });
    // jib: box beam rising forward over the shoulder
    const a = [0, 0.08, 0], b = [0.02, 0.38, 0.5];
    P.add('metal', G.tube([a, [0.01, 0.3, 0.2], b], 0.055, 10, 6), { c: C.yel });
    P.add('hazard', G.box(0.13, 0.13, 0.08, 0.02), { p: [0.01, 0.24, 0.12], r: [-0.9, 0, 0], c: 0xffffff });
    P.add('metal', G.tube([[0, 0.02, 0.06], [0.015, 0.22, 0.3], [0.02, 0.34, 0.5]], 0.018, 10, 5), { c: C.black });
    P.add('metal', G.cyl(0.05, 0.05, 0.1, 12), { p: b, r: [0, 0, Math.PI / 2], c: C.dark });
    P.add('metal', G.box(0.08, 0.1, 0.12, 0.02), { p: [0, 0.06, -0.1], c: C.black });
    P.build(crane);
  }
  const hook = bone('hook', crane, [0.02, 0.36, 0.5]);
  {
    const P = new Parts(2);
    P.add('metal', G.cyl(0.006, 0.006, 0.3, 4), { p: [0, -0.15, 0], c: C.black });
    P.add('metal', G.box(0.07, 0.08, 0.05, 0.015), { p: [0, -0.32, 0], c: C.yelDk });
    P.add('metal', G.torus(0.04, 0.012, 5, 12, Math.PI * 1.4), { p: [0, -0.4, 0], r: [0, Math.PI / 2, 0.6], c: C.chrome });
    P.build(hook);
    const E = new Parts(2);
    E.add('g_green', G.cyl(0.02, 0.02, 0.02, 8), { p: [0, -0.37, 0.026], r: [Math.PI / 2, 0, 0] });
    E.build(hook);
  }
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const sh = bone('sh' + n, torso, [s * 0.66, 0.7, 0.02]);
    {
      const P = new Parts(0.9);
      P.add('paint', G.sphere(0.3, 16, 8, 0, TAU, 0, Math.PI / 2), { p: [s * 0.06, 0.04, 0], s: [1, 0.75, 1.1], c: C.yel });
      P.add('paint', G.box(0.06, 0.1, 0.5, 0.02), { p: [s * 0.06, 0.24, 0], c: C.yelDk });
      P.build(sh);
      const M = new Parts(0.9);
      M.add('metal', G.cyl(0.16, 0.16, 0.22, 14), { r: [0, 0, Math.PI / 2], c: C.dark });
      M.add('metal', G.cyl(0.11, 0.1, UA - 0.06, 12), { p: [0, -UA / 2, 0], c: C.steel });
      M.add('metal', G.box(0.22, 0.26, 0.24, 0.05), { p: [0, -0.26, 0], c: C.yelDk });
      M.add('metal', G.cyl(0.12, 0.12, 0.24, 12), { p: [0, -UA, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      M.build(sh);
    }
    const fa = bone('fa' + n, sh, [0, -UA, 0]);
    const P = new Parts(0.9);
    P.add('metal', G.taper(0.26, 0.2, FA - 0.04, 0.28, 0.22), { p: [0, -FA / 2, 0], c: C.yel, flat: true });
    P.add('metal', G.box(0.06, FA * 0.7, 0.24, 0.015), { p: [s * 0.13, -FA / 2, 0], c: C.black });
    if (s < 0) {
      // giant wrench: handle continues from the wrist, open jaw at the end
      P.add('metal', G.cyl(0.11, 0.11, 0.1, 12), { p: [0, -FA, 0], c: C.dark });
      P.add('metal', G.box(0.17, 0.5, 0.08, 0.03), { p: [0, -FA - 0.27, 0.0], c: C.chrome });
      P.add('metal', G.box(0.12, 0.42, 0.12, 0.03), { p: [0, -FA - 0.25, 0.0], c: C.steel });
      P.add('hazard', G.box(0.18, 0.1, 0.13, 0.02), { p: [0, -FA - 0.12, 0.0], c: 0xffffff });
      const jaw = [[-0.26, -0.14], [-0.1, -0.18], [0.1, -0.18], [0.26, -0.14], [0.32, 0.18], [0.18, 0.24], [0.12, 0.02], [-0.12, 0.02], [-0.18, 0.24], [-0.32, 0.18]];
      P.add('metal', G.extrude(jaw, 0.13, 0.025), { p: [0, -FA - 0.66, 0], r: [Math.PI, Math.PI / 2, 0], c: C.chrome });
      P.add('metal', G.cyl(0.07, 0.07, 0.16, 10), { p: [0, -FA - 0.54, 0], r: [Math.PI / 2, 0, 0], c: C.dark });
      P.build(fa);
    } else {
      // welder torch hand: nozzle cluster + hose
      P.add('metal', G.box(0.2, 0.14, 0.22, 0.04), { p: [0, -FA - 0.04, 0.02], c: C.dark });
      P.add('metal', G.cyl(0.04, 0.06, 0.24, 10), { p: [0, -FA - 0.12, 0.14], r: [0.9, 0, 0], c: C.chrome });
      P.add('metal', G.cyl(0.03, 0.04, 0.06, 10), { p: [0, -FA - 0.2, 0.24], r: [0.9, 0, 0], c: C.black });
      P.add('dark', G.hose([[0.08, -0.05, -0.1], [0.12, -FA * 0.5, -0.14], [0.06, -FA - 0.04, -0.06]], 0.03, 6), { c: C.rubber });
      for (const x of [-0.06, 0.06]) P.add('metal', G.box(0.04, 0.16, 0.05, 0.01), { p: [x, -FA - 0.12, -0.06], r: [-0.3, 0, 0], c: C.steel });
      P.add('g_green', G.sphere(0.03, 8, 6), { p: [0, -FA - 0.22, 0.27] });
      P.add('g_green', G.box(0.02, 0.14, 0.04, 0.005), { p: [0.135, -FA * 0.5, 0.06] });
      P.build(fa);
    }
  }
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    buildLeg(pelvis, n, [s * 0.34, -0.08, 0], 0, FL1, FL2, {
      uv: 0.9,
      thigh: (P, l) => {
        P.add('metal', G.cyl(0.15, 0.15, 0.24, 14), { r: [0, 0, Math.PI / 2], c: C.dark });
        P.add('paint', G.taper(0.34, 0.28, l * 0.8, 0.36, 0.3), { p: [0, -l * 0.45, 0], c: C.yel, flat: true });
        P.add('metal', G.cyl(0.13, 0.13, 0.28, 14), { p: [0, -l, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      },
      shin: (P, l) => {
        P.add('metal', G.taper(0.26, 0.22, l - 0.06, 0.26, 0.22), { p: [0, -l / 2, -0.02], c: C.steel, flat: true });
        P.add('metal', G.plate(0.26, l * 0.7, 0.06, 0.06), { p: [0, -l * 0.45, 0.14], r: [0.06, 0, 0], c: C.yelDk });
        P.add('metal', G.cyl(0.1, 0.1, 0.22, 12), { p: [0, -l, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      },
      foot: (P) => {
        P.add('metal', G.box(0.4, 0.13, 0.56, 0.05), { p: [0, -FANK + 0.065, 0.08], c: C.dark });
        P.add('metal', G.box(0.34, 0.08, 0.3, 0.04), { p: [0, -0.02, 0.0], c: C.yelDk });
        P.add('metal', G.box(0.38, 0.06, 0.1, 0.02), { p: [0, -FANK + 0.1, 0.34], c: C.chrome });
      },
    });
  }
  return fixGlows(root);
}

const _v = new THREE.Vector3();

export class ForemanRig extends SupportRig {
  constructor() {
    super('foreman', buildForeman, {
      legs: ['L', 'R'].map((n, i) => ({ n, parent: 'pelvis', psi: 0, L1: FL1, L2: FL2, ank: FANK, knee: true, rest: [(i ? -1 : 1) * 0.35, 0.04], toe: 0.25 })),
      gait: { stride: 1.3, strideK: 0.3, maxStride: 2.0, duty: 0.62, lift: 0.22, offsets: [0, 0.5] },
      fallD: 0.75, deathDuration: 4.4, core: 'torso', T0: 0.5, T1: 1.4,
      detach: [['crane', 1.5, 3.0, -0.8, 0.25], ['head', 2.4, 3.2, 0.4, 0.22], ['faR', 1.6, 2.0, 0.6, 0.3]],
      emitAt: ['torso', 0, 0.6, 0], sparkCol: [1, 0.8, 0.4],
      deathPose: (r, k) => {
        r.B.torso.rotation.x += (0.5 - r.B.torso.rotation.x) * k;
        r.B.shL.rotation.x += (0.3 - r.B.shL.rotation.x) * k; r.B.shR.rotation.x += (0.5 - r.B.shR.rotation.x) * k;
      },
    });
    const B = this.B;
    this.hitboxes = [
      hb(B.head, 0, 0.02, 0.02, 0.29, 'head'),
      hb(B.torso, 0, 0.45, 0.05, 0.6, 'body'),
      hb(B.torso, 0, 0.5, -0.45, 0.32, 'body'),
      hb(B.pelvis, 0, 0, 0, 0.42, 'body'),
      hb(B.faR, 0, -0.72, 0, 0.3, 'limb'),
      hb(B.faR, 0, -1.08, 0, 0.3, 'limb'),
    ];
    this.muzzles = [bone('mz', B.faR, [0, -FA - 0.7, 0])];
    this.eyes = B.eye;
    this.swingT = -1; this.swingPre = 0; this.windW = 0;
    this.hook = { x: 0, v: 0, z: 0, vz: 0 };
    this.weld = 0;
  }
  attack() { this.swingPre = this.windW > 0.5 ? 0 : 0.25; this.swingT = 0; this.windW = 0; this.hit = false; }

  _swing(dt) {
    if (this.swingT < 0) return null;
    this.swingT += dt;
    let t = this.swingT - this.swingPre;
    if (t < 0) return { raise: smooth(this.swingT / this.swingPre), swing: 0 };
    if (t > 1.0) { this.swingT = -1; return null; }
    const raise = 1 - smooth(t / 0.12);
    const swing = t < 0.16 ? easeIn(t / 0.16) : t < 0.42 ? 1 : 1 - smooth((t - 0.42) / 0.58);
    return { raise, swing, impact: t >= 0.16 && t - dt < 0.16 };
  }

  animate(dt, a) {
    const B = this.B, t = this.time;
    const w = this.stepGait(dt, a), ph = this.gait.p * TAU;
    for (let i = 0; i < 2; i++) if (this.gait.feet[i].landed) this.onStep?.(i, true);
    const jit = this.stun(dt, a, ['g_red', 'g_green']);
    const fl = this.flinchAmt(), fd = this.flinchDir;
    this.windW = this.swingT >= 0 ? 0 : damp(this.windW, a.state === 'windup' ? smooth(this.windP) : 0, 14, dt);
    const S = this._swing(dt);
    let raise = this.windW, swing = 0;
    if (S) { raise = Math.max(raise, S.raise); swing = S.swing; if (S.impact) { this.onStep?.(2, true); this.emitAt(this.burst('spark', 50), this.muzzles[0], 0, 0, 0, 30, { spread: 3, up: 3, life: 0.45, color: [1, 0.8, 0.4] }); } }
    const breathe = Math.sin(t * 1.6) * 0.018;
    const bob = 0.07 * w * (0.5 + 0.5 * Math.cos(2 * ph - 0.7));
    B.pelvis.position.set(0.06 * w * Math.sin(ph), FP - bob - raise * 0.06 - swing * 0.12, -fd.z * fl * 0.06 + swing * 0.08);
    B.pelvis.rotation.set(0, 0.06 * w * Math.sin(ph), -0.04 * w * Math.sin(ph));
    const yaw = clamp(a.aimYaw || 0, -0.7, 0.7);
    B.torso.rotation.set(0.1 + 0.05 * w + breathe - raise * 0.15 + swing * 0.35 + fd.z * fl * 0.3 + jit,
      yaw * 0.5 - 0.1 * w * Math.sin(ph) - raise * 0.45 + swing * 0.5,
      0.03 * w * Math.sin(ph) - fd.x * fl * 0.2 + jit * 0.5 + raise * 0.08);
    B.head.rotation.set(-0.1 + raise * 0.1 - swing * 0.2 + jit * 2, yaw * 0.4 + raise * 0.3 - swing * 0.3 + Math.sin(t * 0.55) * 0.3 * (1 - w) * (1 - raise), 0);
    // arms: R = wrench (overhead windup -> diagonal downward swing), L = welder (idle: torch raised working)
    const swR = Math.sin(ph) * 0.35 * w, swL = Math.sin(ph + Math.PI) * 0.3 * w;
    let rx = -0.15 + swR, rz = -0.15, re = -0.35;
    rx = lerp(rx, -2.7, raise); rz = lerp(rz, -0.45, raise); re = lerp(re, -1.0, raise);
    rx = lerp(rx, -0.6, swing); rz = lerp(rz, 0.15, swing); re = lerp(re, -0.15, swing);
    B.shR.rotation.set(rx + fl * 0.3 + jit * 3, 0, rz);
    B.faR.rotation.set(re, 0, 0);
    const work = (1 - w) * (1 - raise) * (1 - swing);
    B.shL.rotation.set(-0.15 + swL - work * 0.55 + Math.sin(t * 2.2) * 0.04 * work, 0, 0.15 + work * 0.1);
    B.faL.rotation.set(-0.35 - work * 0.75, 0, 0);
    this.solveLegs();
    // crane: slow slew, hook pendulum driven by body motion
    B.crane.rotation.y = Math.sin(t * 0.3) * 0.25;
    const acc = -0.07 * w * Math.cos(2 * ph) * 30 - swing * 8;
    this.hook.v += (-this.hook.x * 22 - this.hook.v * 1.2 + acc * 0.4) * dt; this.hook.x += this.hook.v * dt;
    this.hook.vz += (-this.hook.z * 22 - this.hook.vz * 1.2 + Math.sin(t * 0.9) * 0.6) * dt; this.hook.z += this.hook.vz * dt;
    B.hook.rotation.set(this.hook.x * 0.6 - B.torso.rotation.x, 0, this.hook.z * 0.6);
    if (!a.stunned) {
      // welding flicker on the torch + pulsing repair lights
      this.weld = work > 0.5 ? (Math.random() < 0.35 ? 2.2 + Math.random() * 1.5 : 0.8) : 1;
      this.inst.setGlow(1.0 + 0.45 * Math.sin(t * 3) + this.weld * 0.25, 'g_green');
      this.inst.setGlow(1 + raise * 0.8, 'g_red');
    }
  }
}
