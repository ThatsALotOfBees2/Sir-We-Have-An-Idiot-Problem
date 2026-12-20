// "Fogger" (smoker): squat four-legged smoke walker, a cluster of soot-black chimney stacks on its back
// that puff in idle and flare on summon()/attack(). Olive-drab + brass, ember-orange vent glow.
import * as THREE from 'three';
import { hb } from '../heavyKit.js';
import { SupportRig, buildLeg, fixGlows, rawMesh, puffGeom, smokeMat, G, Parts, bone, clamp, lerp, smooth, damp, easeIn, TAU } from './support_kit.js';

const C = { olive: 0x76842e, oliveDk: 0x56622a, soot: 0x23211e, steel: 0x4c5056, brass: 0x9a7842, bare: 0x9a9ea2, rust: 0x7a4020, black: 0x141414 };
const BODY_Y = 0.64;
// stacks: x, z, radius, length, tiltX, tiltZ (base on the deck at y = 0.26 body-local)
const STACKS = [
  [0.2, -0.3, 0.095, 0.8, -0.14, -0.12],
  [-0.2, -0.3, 0.088, 0.7, -0.12, 0.14],
  [0.0, -0.12, 0.115, 0.6, -0.06, 0],
  [0.3, 0.04, 0.068, 0.44, 0.06, -0.22],
  [-0.29, 0.02, 0.068, 0.5, 0.06, 0.22],
];
const DECK = 0.26;
const _e = new THREE.Euler(), _d = new THREE.Vector3();
function stackDir(s) { return _d.set(0, 1, 0).applyEuler(_e.set(s[4], 0, s[5])); }
const LEGS = [];
for (const [sx, sz, n] of [[1, 1, 'FL'], [-1, 1, 'FR'], [1, -1, 'BL'], [-1, -1, 'BR']]) {
  LEGS.push({ n, sx, sz, hip: [sx * 0.34, -0.12, sz * 0.34], psi: Math.atan2(sx, sz), rest: [sx * 0.58, sz * 0.54] });
}
const L1 = 0.3, L2 = 0.38, ANK = 0.09;

function buildSmoker() {
  const root = new THREE.Group();
  const body = bone('body', root, [0, BODY_Y, 0]);
  {
    const P = new Parts(0.9);
    P.add('paint', G.box(0.9, 0.42, 1.06, 0.1, 2), { c: C.olive });
    P.pair('paint', () => G.plate(0.92, 0.28, 0.08, 0.09), { p: [0.47, -0.05, 0.02], r: [0, Math.PI / 2, 0], c: C.oliveDk });
    P.add('paint', G.plate(0.72, 0.5, 0.08, 0.1), { p: [0, 0.12, 0.5], r: [-0.55, 0, 0], c: C.oliveDk });
    P.add('metal', G.box(0.84, 0.06, 0.86, 0.02), { p: [0, DECK - 0.03, -0.08], c: C.soot });
    P.add('metal', G.box(0.7, 0.16, 0.56, 0.05), { p: [0, DECK + 0.04, -0.2], c: C.steel });
    P.add('metal', G.box(0.86, 0.12, 0.98, 0.04), { p: [0, -0.24, 0], c: C.soot });
    // side louvres
    for (let i = 0; i < 4; i++) P.pair('metal', () => G.box(0.04, 0.035, 0.5, 0.01), { p: [0.52, 0.1 - i * 0.065, -0.12], r: [0.4, 0, 0], c: C.bare });
    // rivet rows + brass fuel caps
    for (let i = 0; i < 6; i++) P.pair('metal', () => G.cyl(0.018, 0.018, 0.02, 6), { p: [0.515, -0.14, -0.38 + i * 0.15], r: [0, 0, Math.PI / 2], c: C.bare });
    P.pair('metal', () => G.cyl(0.07, 0.07, 0.05, 12), { p: [0.3, DECK + 0.01, 0.28], c: C.brass });
    // stacks
    for (const s of STACKS) {
      const [x, z, r, len] = s; const d = stackDir(s).clone(); const rr = [s[4], 0, s[5]];
      const at = (f) => [x + d.x * len * f, DECK + d.y * len * f, z + d.z * len * f];
      P.add('metal', G.cyl(r, r * 1.12, len, 14, true), { p: at(0.5), r: rr, c: C.soot });
      P.add('metal', G.cyl(r * 1.22, r * 1.22, 0.06, 14), { p: at(0.06), r: rr, c: C.steel });
      P.add('metal', G.cyl(r * 1.16, r * 1.16, 0.045, 14), { p: at(0.42), r: rr, c: C.brass });
      P.add('metal', G.cyl(r * 1.08, r * 1.08, 0.03, 14), { p: at(0.82), r: rr, c: C.rust });
      P.add('metal', G.lathe([[r * 0.95, 0], [r * 1.3, 0.05], [r * 1.38, 0.1], [r * 1.0, 0.1], [r * 0.9, 0.06]], 14), { p: at(1), r: rr, c: C.steel });
    }
    // feed hoses from the manifold to the head
    P.pair('dark', () => G.hose([[0.26, DECK + 0.05, 0.02], [0.32, DECK + 0.02, 0.3], [0.2, 0.1, 0.52]], 0.035, 7), { c: C.black });
    P.add('hazard', G.plate(0.78, 0.18, 0.07, 0.06), { p: [0, -0.18, 0.54], r: [0.25, 0, 0], c: 0xffffff, uvMul: [4, 1] });
    P.decal(3, 0.22, 0.22, { p: [0.515, 0.04, 0.3], r: [0, Math.PI / 2, 0] });
    // vent glow: stack mouths + side louvre slits
    for (const s of STACKS) {
      const [x, z, r, len] = s; const d = stackDir(s);
      P.add('g_orange', G.cyl(r * 0.86, r * 0.86, 0.02, 12), { p: [x + d.x * len * 0.96, DECK + d.y * len * 0.96, z + d.z * len * 0.96], r: [s[4], 0, s[5]] });
      // glowing heat-exchanger band near the mouth (reads from every side)
      P.add('g_orange', G.cyl(r * 1.04, r * 1.04, 0.035, 14, true), { p: [x + d.x * len * 0.7, DECK + d.y * len * 0.7, z + d.z * len * 0.7], r: [s[4], 0, s[5]] });
    }
    P.pair('g_orange', () => G.box(0.015, 0.22, 0.46, 0.004), { p: [0.505, 0.0, -0.12] });
    P.build(body);
  }
  // smoke puffs (one per tall stack)
  for (let i = 0; i < 3; i++) {
    const s = STACKS[i], d = stackDir(s);
    const b = bone('puff' + i, body, [s[0] + d.x * s[3], DECK + d.y * s[3] + 0.06, s[1] + d.z * s[3]]);
    b.userData.base = b.position.clone();
    rawMesh(b, puffGeom(), smokeMat(), 'puffm' + i, [0, 0, 0], 1);
    b.scale.setScalar(0.001);
  }
  const head = bone('head', body, [0, -0.04, 0.56]);
  {
    const P = new Parts(1.2);
    P.add('metal', G.taper(0.46, 0.54, 0.24, 0.24, 0.34), { p: [0, 0, 0.06], c: C.oliveDk, flat: true });
    P.add('metal', G.box(0.4, 0.08, 0.06, 0.02), { p: [0, 0.04, 0.22], r: [-0.2, 0, 0], c: C.black });
    for (let i = 0; i < 5; i++) P.add('metal', G.box(0.03, 0.09, 0.05, 0.008), { p: [-0.12 + i * 0.06, -0.07, 0.23], c: C.bare });
    P.pair('metal', () => G.cone(0.05, 0.2, 10), { p: [0.2, -0.1, 0.27], r: [Math.PI / 2, 0, 0], c: C.bare });
    P.pair('metal', () => G.cyl(0.06, 0.06, 0.05, 10), { p: [0.27, 0.02, 0.06], r: [0, 0, Math.PI / 2], c: C.steel });
    P.add('metal', G.cyl(0.012, 0.012, 0.3, 5), { p: [-0.16, 0.24, -0.02], r: [-0.4, 0, 0.1], c: C.bare });
    P.build(head);
    const E = new Parts(1);
    E.add('g_red', G.box(0.34, 0.022, 0.02, 0.005), { p: [0, 0.045, 0.252], r: [-0.2, 0, 0] });
    for (const x of [-0.1, 0.1]) E.add('g_red', G.cyl(0.032, 0.032, 0.02, 10), { p: [x, 0.046, 0.256], r: [Math.PI / 2 - 0.2, 0, 0] });
    E.build(head);
  }
  bone('eye', head, [0, 0.05, 0.27]);
  for (const L of LEGS) {
    buildLeg(body, L.n, L.hip, L.psi, L1, L2, {
      thigh: (P, l) => {
        P.add('metal', G.cyl(0.085, 0.085, 0.13, 12), { r: [0, 0, Math.PI / 2], c: C.steel });
        P.add('metal', G.box(0.13, l, 0.15, 0.04), { p: [0, -l / 2, 0], c: C.olive });
        P.add('metal', G.plate(0.16, l * 0.7, 0.04, 0.04), { p: [0, -l / 2, 0.085], c: C.oliveDk });
        P.add('metal', G.cyl(0.07, 0.07, 0.15, 10), { p: [0, -l, 0], r: [0, 0, Math.PI / 2], c: C.soot });
      },
      shin: (P, l) => {
        P.add('metal', G.taper(0.1, 0.07, l - 0.06, 0.12, 0.08), { p: [0, -l / 2 + 0.02, 0], c: C.steel, flat: true });
        P.add('dark', G.cyl(0.03, 0.03, l * 0.8, 6), { p: [0, -l / 2, -0.06], c: C.black });
        P.add('metal', G.cyl(0.075, 0.1, 0.09, 12), { p: [0, -l - 0.02, 0], c: C.soot });
      },
    });
  }
  return fixGlows(root);
}

const _v = new THREE.Vector3();

export class SmokerRig extends SupportRig {
  constructor() {
    super('smoker', buildSmoker, {
      legs: LEGS.map((L) => ({ n: L.n, parent: 'body', psi: L.psi, L1, L2, ank: ANK, knee: true, rest: L.rest })),
      gait: { stride: 0.72, strideK: 0.12, maxStride: 1.1, duty: 0.64, lift: 0.13, offsets: [0, 0.5, 0.5, 0] },
      fallD: 0.55, fallAng: 1.2, T0: 0.5, T1: 1.3, drop: 0.25, deathDuration: 4.2,
      detach: [['head', 2.0, 3.2, 0.4, 0.2]], emitAt: ['body', 0, 0.5, -0.2], sparkCol: [1, 0.6, 0.2],
    });
    const B = this.B;
    this.hitboxes = [
      hb(B.body, 0, 0, 0.24, 0.55, 'body'),
      hb(B.body, 0, 0, -0.24, 0.55, 'body'),
      hb(B.body, 0, 0.55, -0.14, 0.36, 'body'),
      hb(B.body, 0.2, 0.86, -0.38, 0.22, 'body'),
      hb(B.body, -0.2, 0.8, -0.36, 0.22, 'body'),
      hb(B.body, 0, 0.75, -0.12, 0.2, 'body'),
      hb(B.body, 0.34, 0.55, 0.06, 0.16, 'body'),
      hb(B.body, -0.34, 0.6, 0.04, 0.16, 'body'),
      hb(B.head, 0, 0, 0.1, 0.22, 'head'),
    ];
    this.muzzles = [bone('mz', B.head, [0, -0.08, 0.36])];
    this.eyes = B.eye;
    this.puffs = [B.puff0, B.puff1, B.puff2];
    this.ram = -1; this.windW = 0;
  }
  attack() { this.ram = 0; this.startPulse(1.3); }
  summon() { this.startPulse(2.4); this.big = 1; }

  animate(dt, a) {
    const B = this.B, t = this.time;
    const w = this.stepGait(dt, a), ph = this.gait.p * TAU;
    const pulse = this.tickPulse(dt);
    if (!pulse) this.big = 0;
    const jit = this.stun(dt, a, ['g_red', 'g_orange']);
    this.windW = damp(this.windW, a.state === 'windup' ? smooth(this.windP) : 0, 12, dt);
    let ram = 0;
    if (this.ram >= 0) { this.ram += dt; const r = this.ram / 0.6; if (r >= 1) this.ram = -1; else ram = r < 0.25 ? easeIn(r / 0.25) : 1 - smooth((r - 0.25) / 0.75); }
    const fl = this.flinchAmt(), fd = this.flinchDir;
    const breathe = Math.sin(t * 1.9) * 0.012;
    const wind = this.windW;
    // body: squat bob, back-pull for the windup, forward ram
    B.body.position.set(0.015 * w * Math.sin(ph), BODY_Y - 0.03 * w * (0.5 + 0.5 * Math.cos(2 * ph)) + breathe - wind * 0.08 - ram * 0.04, -wind * 0.14 + ram * 0.32 - fd.z * fl * 0.08);
    B.body.rotation.set(0.03 * w * Math.sin(2 * ph + 0.6) + wind * -0.12 + ram * 0.16 + fd.z * fl * 0.12 + jit, 0, 0.04 * w * Math.sin(ph) - fd.x * fl * 0.12 + jit * 0.6);
    const yaw = clamp(a.aimYaw || 0, -0.7, 0.7);
    B.head.rotation.set(wind * 0.25 - ram * 0.35 + Math.sin(t * 0.7) * 0.04 * (1 - w) + jit * 2, yaw + Math.sin(t * 0.45) * 0.25 * (1 - w) * (1 - wind), jit);
    this.solveLegs(wind * 0.06);
    // stack puffs
    const flare = Math.max(pulse, wind * 0.6);
    for (let i = 0; i < 3; i++) {
      const p = this.puffs[i], base = p.userData.base;
      const rate = 0.42 + flare * 0.9;
      const q = ((t * rate + i * 0.37) % 1);
      const big = 1 + flare * (this.big ? 1.3 : 0.8);
      const sc = (0.07 + 0.24 * q) * Math.min(1, (1 - q) * 4) * big * (a.stunned ? 0.4 : 1);
      p.scale.setScalar(Math.max(0.001, sc));
      p.position.set(base.x + q * 0.06 * (i - 1), base.y + q * (0.4 + flare * 0.5) * big * 0.7, base.z - q * (0.15 + w * 0.5));
      p.rotation.set(q * 1.3 + i, q * 2 + i * 2, 0);
    }
    if (!a.stunned) {
      this.inst.setGlow(1 + 0.35 * Math.sin(t * 3.1) + flare * 2.4, 'g_orange');
      this.inst.setGlow(1 + wind * 0.8, 'g_red');
    }
    if (ram > 0.95 && !this._sparked) { this._sparked = true; this.emitAt(this.burst('spark', 30), B.head, 0, -0.05, 0.35, 18, { spread: 2.5, up: 2, life: 0.4, color: [1, 0.7, 0.3] }); }
    if (this.ram < 0) this._sparked = false;
  }
  onDieExtra() { for (const p of this.puffs) p.visible = false; }
  onImpact() {
    const p = this.localPos(this.B.body, _v, 0, 0.6, -0.2);
    this.dSmoke.emit(p.x, Math.max(0.6, p.y), p.z, 16, { spread: 1.6, up: 1.8, life: 3, color: [0.3, 0.29, 0.27], jitter: 1.4 });
  }
}
