// "Ironclad" elite brute: 3.2 m veteran Crusher rebuilt in riveted dark iron plate with brass rivets and crimson
// trim. Silhouette breakers vs the Crusher: a bighorn ram helm (curled horns, forward battering brow), twin tall
// smokestacks behind the shoulders, spiked pauldrons and oversized spiked fists. Mode 'charge' = head-down
// sprint with arms swept back and the stacks belching smoke; attack() = double-fisted ground slam with a shock burst.
import * as THREE from 'three';
import { G, Parts, bone, addPiston, aimPair, Gait, hb, clamp, lerp, smooth, damp, easeIn, easeOut, noise1, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { legIK } from './heavies_util.js';

const C = { iron: 0x4c4f55, ironDk: 0x2e3034, steel: 0x5a5f66, black: 0x151617, brass: 0xb48c4a, crimson: 0x7e2219, crimsonDk: 0x55160f, bone: 0xc8c0a8 };
const K = 1.0; // whole-rig scale (built at Crusher proportions, scaled to 3.2 m)
const HIP_Y = 1.06, L1 = 0.53, L2 = 0.5, ANK = 0.16, UA = 0.95, FA = 0.92;

function rivetRow(P, a, b, n, r = 0.028, c = C.brass, rot = [Math.PI / 2, 0, 0]) {
  for (let i = 0; i < n; i++) { const u = n === 1 ? 0.5 : i / (n - 1); P.add('metal', G.sphere(r, 6, 4, 0, TAU, 0, Math.PI / 2), { p: [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)], r: rot, c }); }
}

function buildIronclad() {
  const root = new THREE.Group();
  root.scale.setScalar(K);
  const pelvis = bone('pelvis', root, [0, HIP_Y, 0]);
  {
    const P = new Parts(0.7);
    P.add('metal', G.box(1.0, 0.42, 0.66, 0.08), { c: C.ironDk });
    P.add('paint', G.plate(1.1, 0.36, 0.12, 0.1), { p: [0, -0.02, 0.35], c: C.iron });
    P.add('paint', G.taper(0.44, 0.28, 0.36, 0.14, 0.12), { p: [0, -0.32, 0.32], r: [0.25, 0, 0], c: C.crimson });
    P.pair('metal', () => G.cyl(0.25, 0.25, 0.2, 16), { p: [0.46, -0.08, 0], r: [0, 0, Math.PI / 2], c: C.ironDk });
    P.pair('metal', () => G.bolts(0.18, 8, 0.028, 0.03), { p: [0.57, -0.08, 0], r: [0, 0, Math.PI / 2], c: C.brass });
    rivetRow(P, [-0.45, 0.1, 0.42], [0.45, 0.1, 0.42], 7);
    P.build(pelvis);
  }
  const torso = bone('torso', pelvis, [0, 0.2, -0.05]);
  {
    const P = new Parts(0.6);
    const prof = [[-0.55, 0.12], [0.3, 0.06], [0.68, 0.42], [0.8, 0.95], [0.66, 1.38], [0.22, 1.68], [-0.3, 1.74], [-0.72, 1.44], [-0.8, 0.82]];
    P.add('paint', G.extrude(prof, 1.4, 0.1, 3), { r: [0, -Math.PI / 2, 0], c: C.iron });
    // overlapping riveted chest plates (layered like ship armour)
    for (let i = 0; i < 3; i++) {
      P.add('paint', G.plate(1.0 - i * 0.06, 0.32, 0.1, 0.08), { p: [0, 0.62 + i * 0.27, 0.8 - i * 0.04], r: [-0.12 - i * 0.12, 0, 0], c: i === 1 ? C.ironDk : C.iron });
      rivetRow(P, [-0.42 + i * 0.03, 0.74 + i * 0.27, 0.86 - i * 0.06], [0.42 - i * 0.03, 0.74 + i * 0.27, 0.86 - i * 0.06], 8, 0.026, C.brass, [Math.PI / 2 - 0.12 - i * 0.12, 0, 0]);
    }
    P.pair('paint', () => G.plate(0.95, 0.75, 0.1, 0.16), { p: [0.7, 0.85, -0.05], r: [0, Math.PI / 2, 0], c: C.ironDk });
    for (let i = 0; i < 3; i++) rivetRow(P, [0.76, 0.55 + i * 0.3, -0.45], [0.76, 0.55 + i * 0.3, 0.35], 5, 0.026, C.brass, [0, 0, -Math.PI / 2]);
    rivetRow(P, [-0.76, 0.55, -0.45], [-0.76, 0.55, 0.35], 5, 0.026, C.brass, [0, 0, Math.PI / 2]);
    rivetRow(P, [-0.76, 0.85, -0.45], [-0.76, 0.85, 0.35], 5, 0.026, C.brass, [0, 0, Math.PI / 2]);
    // crimson belly band + furnace grille
    P.add('paint', G.box(1.2, 0.16, 0.9, 0.05), { p: [0, 0.28, 0.08], c: C.crimson });
    P.add('metal', G.box(0.5, 0.24, 0.1, 0.03), { p: [0, 0.55, 0.85], r: [-0.12, 0, 0], c: C.black });
    for (let i = 0; i < 3; i++) P.add('metal', G.box(0.46, 0.025, 0.04, 0.008), { p: [0, 0.48 + i * 0.07, 0.91], r: [-0.12, 0, 0], c: C.brass });
    // collar ring
    P.add('metal', G.torus(0.3, 0.08, 8, 20), { p: [0, 1.2, 0.62], r: [Math.PI / 2 - 0.5, 0, 0], c: C.ironDk });
    // back boiler + twin smokestacks rising above the shoulders
    P.add('metal', G.cyl(0.42, 0.42, 0.9, 18), { p: [0, 1.15, -0.78], r: [0, 0, Math.PI / 2], c: C.ironDk });
    P.pair('metal', () => G.torus(0.43, 0.03, 6, 20), { p: [0.3, 1.15, -0.78], r: [0, Math.PI / 2, 0], c: C.brass });
    P.pair('metal', () => G.cyl(0.14, 0.17, 0.62, 14), { p: [0.33, 1.5, -0.86], r: [-0.12, 0, 0.06], c: C.steel });
    P.pair('metal', () => G.cyl(0.21, 0.16, 0.16, 14), { p: [0.35, 1.84, -0.9], r: [-0.12, 0, 0.06], c: C.ironDk });
    P.pair('metal', () => G.torus(0.16, 0.025, 6, 14), { p: [0.335, 1.62, -0.87], r: [Math.PI / 2 - 0.12, 0, 0.06], c: C.brass });
        P.pair('metal', () => G.box(0.42, 0.42, 0.64, 0.08), { p: [0.8, 1.36, 0.05], c: C.steel });
    P.pair('dark', () => G.hose([[0.25, 1.4, -0.7], [0.6, 1.75, -0.45], [0.92, 1.62, -0.15]], 0.06, 8), { c: C.black });
    P.add('hazard', G.box(1.42, 0.1, 0.42, 0.02), { p: [0, 1.56, 0.36], r: [-0.6, 0, 0], c: 0xffffff, uvMul: [4, 1] });
    P.decal(14, 0.34, 0.34, { p: [0.71, 1.0, 0.2], r: [0, Math.PI / 2, 0] });
    P.decal(15, 0.34, 0.34, { p: [-0.71, 1.0, 0.2], r: [0, -Math.PI / 2, 0] });
    P.build(torso);
    const E = new Parts(1);
    E.add('g_orange', G.box(0.42, 0.18, 0.02, 0.005), { p: [0, 0.55, 0.905], r: [-0.12, 0, 0] });
    E.pair('g_hot', () => G.cyl(0.16, 0.16, 0.02, 12), { p: [0.355, 1.925, -0.91], r: [-0.12, 0, 0.06] });
    E.pair('g_orange', () => G.box(0.02, 0.3, 0.44, 0.005), { p: [0.775, 0.8, -0.3] });
    E.build(torso);
  }
  const head = bone('head', torso, [0, 1.24, 0.86]);
  {
    const P = new Parts(1.2);
    // battering ram helm: heavy forward brow wedge
    const hp = [[-0.26, -0.18], [0.2, -0.22], [0.42, -0.1], [0.44, 0.06], [0.2, 0.22], [-0.16, 0.24], [-0.3, 0.08]];
    P.add('paint', G.extrude(hp, 0.52, 0.05), { r: [0, -Math.PI / 2, 0], c: C.iron });
    P.add('paint', G.box(0.3, 0.12, 0.2, 0.04), { p: [0, 0.03, 0.38], c: C.steel });
    P.add('paint', G.box(0.56, 0.06, 0.4, 0.02), { p: [0, 0.2, 0.05], c: C.crimson });
    rivetRow(P, [-0.2, 0.235, -0.1], [0.2, 0.235, -0.1], 5, 0.024, C.brass, [0, 0, 0]);
    P.add('metal', G.box(0.5, 0.08, 0.16, 0.03), { p: [0, -0.06, 0.32], r: [0.25, 0, 0], c: C.black });
    P.add('metal', G.taper(0.3, 0.22, 0.14, 0.18, 0.14), { p: [0, -0.2, 0.22], c: C.steel, flat: true });
    // curled bighorn ram horns
    for (const s of [1, -1]) {
      P.add('paint', G.torus(0.21, 0.08, 8, 22, Math.PI * 1.6), { p: [s * 0.36, 0.02, -0.04], r: [0, s * Math.PI / 2, s > 0 ? 0.9 : Math.PI - 0.9 + Math.PI * 0.4], c: C.bone });
      P.add('paint', G.torus(0.21, 0.09, 6, 22), { p: [s * 0.33, 0.02, -0.04], r: [0, s * Math.PI / 2, 0], s: [1, 1, 0.35], c: C.bone });
      P.add('paint', G.cyl(0.1, 0.1, 0.1, 12), { p: [s * 0.27, 0.0, 0.0], r: [0, 0, Math.PI / 2], c: C.ironDk });
    }
    P.build(head);
    const E = new Parts(1);
    E.add('g_red', G.box(0.42, 0.025, 0.02, 0.005), { p: [0, -0.05, 0.4], r: [0.25, 0, 0] });
    for (const x of [-0.12, 0.12]) E.add('g_red', G.cyl(0.045, 0.045, 0.03, 12), { p: [x, -0.045, 0.405], r: [Math.PI / 2 + 0.25, 0, 0] });
    E.build(head);
  }
  bone('eye', head, [0, -0.05, 0.42]);
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const sh = bone('sh' + n, torso, [s * 1.0, 1.36, 0.05]);
    {
      const P = new Parts(0.9);
      P.add('metal', G.cyl(0.27, 0.27, 0.3, 16), { r: [0, 0, Math.PI / 2], c: C.ironDk });
      // spiked pauldron
      P.add('paint', G.sphere(0.54, 18, 10, 0, TAU, 0, Math.PI / 2), { p: [s * 0.12, 0.05, 0], s: [0.95, 0.72, 1.1], c: C.iron });
      P.add('paint', G.torus(0.51, 0.045, 6, 24), { p: [s * 0.12, 0.05, 0], r: [Math.PI / 2, 0, 0], s: [0.95, 1.1, 1], c: C.crimson });
      for (const [a, b] of [[0.0, 0.0], [0.5, 0.5], [-0.5, 0.5]]) P.add('metal', G.cone(0.08, 0.34, 8), { p: [s * (0.18 + b * 0.2), 0.36 - b * 0.08, a * 0.4], r: [a * 0.6, 0, -s * (0.35 + b * 0.5)], c: C.steel });
      rivetRow(P, [s * 0.12 - 0.35, 0.12, 0.48], [s * 0.12 + 0.35, 0.12, 0.48], 5);
      P.add('metal', G.cyl(0.16, 0.14, UA - 0.1, 12), { p: [0, -UA / 2, 0], c: C.steel });
      P.add('paint', G.taper(0.38, 0.32, 0.55, 0.42, 0.34), { p: [s * 0.04, -0.45, -0.02], c: C.ironDk });
      P.add('metal', G.cyl(0.21, 0.21, 0.38, 14), { p: [0, -UA, 0], r: [0, 0, Math.PI / 2], c: C.ironDk });
      P.build(sh);
    }
    const fa = bone('fa' + n, sh, [0, -UA, 0]);
    {
      const P = new Parts(0.9);
      P.add('paint', G.taper(0.54, 0.38, 0.72, 0.6, 0.42), { p: [0, -0.4, 0], r: [Math.PI, 0, 0], c: C.iron, flat: true });
      P.add('metal', G.box(0.34, 0.62, 0.32, 0.04), { p: [0, -0.4, -0.13], c: C.ironDk });
      P.add('paint', G.plate(0.46, 0.52, 0.06, 0.08), { p: [0, -0.45, 0.32], r: [0.12, 0, 0], c: C.crimson });
      rivetRow(P, [0, -0.25, 0.36], [0, -0.65, 0.4], 4, 0.03);
      // oversized spiked fist
      P.add('metal', G.box(0.74, 0.56, 0.74, 0.1), { p: [0, -1.0, 0.05], c: C.steel });
      P.add('paint', G.box(0.78, 0.2, 0.7, 0.06), { p: [0, -0.78, 0.03], c: C.iron });
      for (let i = 0; i < 4; i++) {
        P.add('metal', G.box(0.16, 0.19, 0.22, 0.04), { p: [-0.27 + i * 0.18, -1.2, 0.34], c: C.ironDk });
        P.add('metal', G.cone(0.05, 0.18, 6), { p: [-0.27 + i * 0.18, -1.2, 0.52], r: [Math.PI / 2, 0, 0], c: C.bare ?? C.steel });
      }
      P.add('metal', G.box(0.2, 0.32, 0.22, 0.05), { p: [s * 0.36, -0.96, 0.24], r: [0, 0, s * 0.2], c: C.ironDk });
      P.add('hazard', G.box(0.76, 0.08, 0.76, 0.01), { p: [0, -0.7, 0.02], c: 0xffffff, uvMul: [3, 1] });
      P.pair('g_orange', () => G.box(0.02, 0.32, 0.06, 0.005), { p: [0.28, -0.42, 0.08] });
      P.build(fa);
    }
    addPiston('pi' + n, sh, [0, -0.12, 0.26], fa, [0, -0.36, 0.26], { r: 0.075, len: 0.48, rodLen: 0.4, color: C.ironDk });
    const th = bone('th' + n, pelvis, [s * 0.52, -0.08, 0]);
    {
      const P = new Parts(0.9);
      P.add('metal', G.cyl(0.21, 0.21, 0.26, 14), { r: [0, 0, Math.PI / 2], c: C.ironDk });
      P.add('paint', G.taper(0.46, 0.38, 0.42, 0.5, 0.42), { p: [s * 0.02, -0.25, 0], c: C.iron, flat: true });
      P.add('metal', G.cyl(0.18, 0.18, 0.32, 14), { p: [0, -L1, 0], r: [0, 0, Math.PI / 2], c: C.ironDk });
      P.add('paint', G.plate(0.32, 0.3, 0.08, 0.08), { p: [0, -L1 + 0.02, 0.21], r: [-0.25, 0, 0], c: C.crimson });
      P.build(th);
    }
    const sn = bone('sn' + n, th, [0, -L1, 0]);
    {
      const P = new Parts(0.9);
      P.add('metal', G.taper(0.32, 0.28, 0.42, 0.32, 0.28), { p: [0, -0.25, -0.02], c: C.steel, flat: true });
      P.add('metal', G.plate(0.34, 0.42, 0.08, 0.08), { p: [0, -0.24, 0.18], r: [0.06, 0, 0], c: C.iron });
      P.add('metal', G.cone(0.06, 0.2, 6), { p: [0, -0.06, 0.26], r: [Math.PI / 2 - 0.4, 0, 0], c: C.steel });
      P.add('metal', G.cyl(0.14, 0.14, 0.26, 12), { p: [0, -L2, 0], r: [0, 0, Math.PI / 2], c: C.ironDk });
      P.build(sn);
    }
    const ft = bone('ft' + n, sn, [0, -L2, 0]);
    {
      const P = new Parts(0.9);
      P.add('metal', G.box(0.54, 0.15, 0.72, 0.05), { p: [0, -ANK + 0.075, 0.1], c: C.ironDk });
      P.add('metal', G.box(0.44, 0.12, 0.44, 0.05), { p: [0, -0.05, 0.02], c: C.iron });
      for (const x of [-0.17, 0, 0.17]) P.add('metal', G.box(0.15, 0.12, 0.22, 0.04), { p: [x, -0.1, 0.48], c: C.steel });
      P.add('metal', G.box(0.2, 0.1, 0.18, 0.03), { p: [0, -0.11, -0.3], c: C.steel });
      P.build(ft);
    }
  }
  return root;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class IroncladRig extends HeavyRig {
  constructor() {
    super('ironclad', buildIronclad);
    const B = this.B;
    this.gait = new Gait({ stride: 1.5, strideK: 0.35, maxStride: 2.9, duty: 0.62, lift: 0.3, offsets: [0, 0.5] });
    this.pistons = ['piL', 'piR'].map((n) => [B[n + '_s'], B[n + '_r']]);
    this.hitboxes = [
      hb(B.head, 0, 0.0, 0.12, 0.4, 'head'),
      hb(B.torso, 0, 0.85, 0.18, 0.85, 'body'), hb(B.torso, 0, 1.4, -0.32, 0.64, 'body'),
      hb(B.torso, 0, 1.15, -0.8, 0.45, 'body'),
      hb(B.torso, 0.34, 1.82, -0.9, 0.22, 'body'), hb(B.torso, -0.34, 1.82, -0.9, 0.22, 'body'),
      hb(B.torso, 0.45, 1.5, 0.3, 0.35, 'body'), hb(B.torso, -0.45, 1.5, 0.3, 0.35, 'body'),
      hb(B.pelvis, 0, -0.05, 0, 0.58, 'body'),
      hb(B.shL, 0.12, 0.1, 0, 0.5, 'limb'), hb(B.shR, -0.12, 0.1, 0, 0.5, 'limb'),
      hb(B.faL, 0, -0.95, 0.08, 0.48, 'limb'), hb(B.faR, 0, -0.95, 0.08, 0.48, 'limb'),
      hb(B.snL, 0, -0.22, 0, 0.3, 'limb'), hb(B.snR, 0, -0.22, 0, 0.3, 'limb'),
      hb(B.ftL, 0, -0.08, 0.1, 0.32, 'limb'), hb(B.ftR, 0, -0.08, 0.1, 0.32, 'limb'),
    ];
    for (const h of this.hitboxes) h.radius *= K; // radii are world-space, the rig is scaled
    this.muzzles = [bone('mz', B.faR, [0, -1.2, 0.25])];
    this.eyes = B.eye;
    this.windW = 0; this.slamT = -1; this.slamPre = 0; this.ch = 0; this.stackT = 0;
    this.smoke = this.fx('smoke', 50);
    this.dust = this.fx('smoke', 24);
    this.sparks = this.fx('spark', 40);
    this.deathDuration = 4.6;
  }

  onAttack() {
    this.slamPre = this.windW > 0.5 ? 0 : 0.4;
    this.slamT = 0; this.windW = 0; this.impactDone = false;
  }

  _slam(dt) {
    if (this.slamT < 0) return null;
    this.slamT += dt;
    const t = this.slamT - this.slamPre;
    if (t < 0) return { raise: smooth(this.slamT / this.slamPre), slam: 0 };
    if (t > 1.25) { this.slamT = -1; return null; }
    const raise = 1 - smooth(t / 0.1);
    const slam = t < 0.12 ? easeIn(t / 0.12) : t < 0.6 ? 1 : 1 - smooth((t - 0.6) / 0.65);
    return { raise, slam, impact: t >= 0.12 && t - dt < 0.12 };
  }

  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    const charging = a.mode === 'charge';
    this.ch = damp(this.ch, charging ? 1 : 0, 6, dt);
    const ch = this.ch;
    g.duty = lerp(0.62, 0.42, ch); g.lift = lerp(0.3, 0.42, ch); g.maxStride = lerp(2.9, 3.6, ch);
    const moving = a.moving && a.state !== 'windup';
    g.update(dt, moving ? (a.speed || 0) / K : 0);
    for (let i = 0; i < 2; i++) if (g.feet[i].landed) this.onStep?.(i, true);
    const w = g.w, ph = g.p * TAU;
    const winding = smooth(this.windP);
    this.windW = this.slamT >= 0 ? 0 : damp(this.windW, winding, 14, dt);
    const S = this._slam(dt);
    let raise = this.windW, slam = 0;
    if (S) {
      raise = Math.max(raise, S.raise); slam = S.slam;
      if (S.impact) {
        this.onStep?.(2, true);
        for (const n of ['L', 'R']) {
          const p = this.localPos(B['fa' + n], undefined, 0, -1.2, 0.1);
          this.sparks.emit(p.x, Math.max(0.1, p.y), p.z, 16, { spread: 3.5, up: 3, life: 0.5, color: [1, 0.7, 0.3] });
          this.dust.emit(p.x, 0.3, p.z, 6, { spread: 2.2, up: 0.8, life: 1.4, color: [0.45, 0.4, 0.34], jitter: 0.6 });
        }
      }
    }
    const fl = this.flinchAmt();
    const stun = a.stunned ? 1 : 0;
    const jit = stun ? noise1(t * 23) * 0.08 : 0;
    const breathe = Math.sin(t * 1.5) * 0.025;
    const strain = raise * (Math.sin(t * 47) * 0.012);
    // --- pelvis / torso: gorilla hunch; charge = head down, deep forward lean
    const bob = (0.075 + ch * 0.06) * w * (0.5 + 0.5 * Math.cos(2 * ph - 0.7));
    const crouch = raise * 0.18 + slam * 0.36 + fl * 0.05 + ch * 0.1;
    B.pelvis.position.set(0.07 * w * Math.sin(ph) * (1 - ch * 0.5), HIP_Y - bob - crouch, -slam * 0.1 + ch * 0.05);
    B.pelvis.rotation.set(ch * 0.06, 0, -0.035 * w * Math.sin(ph));
    const lean = 0.3 + 0.05 * w + ch * 0.16 + 0.04 * ch * Math.sin(2 * ph) - raise * 0.5 + slam * 0.48 - fl * 0.28 + breathe + jit;
    B.torso.rotation.set(lean + strain, clamp(a.aimYaw || 0, -0.7, 0.7) * 0.35 * (1 - slam) * (1 - ch) - 0.12 * w * Math.sin(ph), 0.04 * w * Math.sin(ph) + jit * 0.5);
    B.head.rotation.set(-lean * 0.65 + ch * 0.4 - raise * 0.25 + slam * 0.2 + fl * 0.3, clamp(a.aimYaw || 0, -1, 1) * 0.5 * (1 - ch) + Math.sin(t * 0.6) * 0.25 * (1 - w) * (1 - raise), jit);
    // --- arms: swing; charge sweeps them back and out; windup raises both overhead; slam drives them down
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1, n = i === 0 ? 'L' : 'R';
      const swing = Math.sin(ph + (i === 0 ? Math.PI : 0)) * 0.42 * w * (1 - ch * 0.6);
      let sx = -0.22 + swing + breathe * 0.5;
      let el = -0.32 - 0.18 * w * (0.5 + 0.5 * Math.sin(ph + i * Math.PI));
      let sz = s * (0.22 + 0.03 * Math.sin(t * 1.7));
      sx = lerp(sx, 0.55 + swing * 0.5, ch); el = lerp(el, -0.5, ch); sz = lerp(sz, s * 0.45, ch);
      sx = lerp(sx, -2.8 + strain * 4, raise); el = lerp(el, -0.95, raise); sz = lerp(sz, s * 0.3, raise);
      sx = lerp(sx, -1.35, slam); el = lerp(el, -0.2, slam); sz = lerp(sz, s * 0.1, slam);
      sx += fl * 0.4 + jit * 2; el += stun * noise1(t * 17 + i * 5) * 0.2;
      B['sh' + n].rotation.set(sx, 0, sz);
      B['fa' + n].rotation.set(el, 0, 0);
    }
    // --- legs (IK, feet planted)
    const px = B.pelvis.position.x, py = B.pelvis.position.y, pz = B.pelvis.position.z;
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1, n = i === 0 ? 'L' : 'R', f = g.feet[i];
      const stanceZ = 0.04 + (slam > 0 ? s * 0.12 * slam : 0) + raise * (i === 0 ? 0.18 : -0.12) + ch * 0.12;
      legIK(B, n, L1, L2, pz, py - 0.08, f.z + stanceZ, ANK + f.y, true, f.planted ? 0 : Math.sin(f.swing * Math.PI) * 0.35, s * 0.02 - px * 0.25 * s);
    }
    // --- glows + stack smoke (charging / winding up / slamming)
    if (stun) this.inst.setGlow(0.3 + Math.random() * 0.9, 'g_red'); else this.inst.setGlow(1 + ch * 0.4, 'g_red');
    this.inst.setGlow(1 + raise * 1.2 + slam * 0.5 + ch * 0.5, 'g_orange');
    this.inst.setGlow(0.9 + raise * 1.5 + ch * 1.0 + 0.2 * Math.sin(t * 5), 'g_hot');
    if (ch > 0.3 || raise > 0.3) {
      this.stackT -= dt;
      if (this.stackT <= 0) {
        this.stackT = ch > 0.3 ? 0.07 : 0.12;
        for (const s of [1, -1]) {
          const p = this.localPos(B.torso, undefined, s * 0.355, 1.95, -0.92);
          this.smoke.emit(p.x, p.y, p.z, 1, { spread: 0.25, up: 1.8, life: 1.4, color: [0.17, 0.16, 0.15], jitter: 0.08 });
        }
      }
    }
    this.root.updateMatrixWorld(true);
    for (const [sl, rd] of this.pistons) aimPair(sl, rd);
  }

  onDie() {
    this.setupFall(0.95 * K);
    this.embers = this.fx('ember', 70);
    this.fire = this.fx('fire', 30);
    this.impacted = false;
  }

  deathUpdate(dt, t) {
    const B = this.B;
    const k = 1 - Math.exp(-dt * 5);
    B.pelvis.position.y += (0.72 - B.pelvis.position.y) * k * (t < 1.4 ? 1 : 0);
    B.torso.rotation.x += (0.55 - B.torso.rotation.x) * k;
    B.head.rotation.x += (0.5 - B.head.rotation.x) * k;
    for (const n of ['L', 'R']) {
      B['sh' + n].rotation.x += (0.35 - B['sh' + n].rotation.x) * k * 0.6;
      B['fa' + n].rotation.x += (-0.1 - B['fa' + n].rotation.x) * k;
      B['th' + n].rotation.x += (-1.0 - B['th' + n].rotation.x) * k;
      B['sn' + n].rotation.x += (1.6 - B['sn' + n].rotation.x) * k;
    }
    this.inst.setGlow(t < 0.8 ? (Math.random() < 0.5 ? 0.2 : 1.4) : Math.max(0, 1 - (t - 0.8) * 0.8), 'g_red');
    this.inst.setGlow(Math.max(0, 1.6 - t * 0.5), 'g_orange');
    this.inst.setGlow(Math.max(0.05, 2 - t * 0.5), 'g_hot');
    const T0 = 0.5, T1 = 1.4;
    let ang = 0;
    if (t > T0) ang = t < T1 ? easeIn((t - T0) / (T1 - T0)) * 1.4 : 1.4 + Math.sin(Math.min(1, (t - T1) / 0.35) * Math.PI) * 0.08 * Math.exp(-(t - T1) * 3);
    const sink = t > 3.5 ? (t - 3.5) * 1.3 : 0;
    this.topple(this._fallAxis, ang, this._pivot, sink + (t > T0 ? Math.min(0.25, (t - T0) * 0.3) : 0));
    // boiler vents through the stacks while it staggers
    if (t < 1.4 && Math.random() < dt * 20) for (const s of [1, -1]) { const p = this.localPos(B.torso, undefined, s * 0.355, 1.95, -0.92); this.smoke.emit(p.x, p.y, p.z, 1, { spread: 0.4, up: 2, life: 1.4, color: [0.2, 0.19, 0.18], jitter: 0.1 }); }
    if (!this.impacted && t >= T1) {
      this.impacted = true;
      const fd = this._fallDir;
      this.onStep?.(3, true);
      this.wreck.add(B.head, _v.set(fd.x * 3 + (Math.random() - 0.5) * 2, 3.5, fd.z * 3 + (Math.random() - 0.5) * 2), _w.set(4, 2, 3), 0.3);
      this.wreck.add(B.faR, _v.set(fd.x * 1.5 - 1.5, 2.5, fd.z * 1.5), _w.set(1, 5, 2), 0.4);
      const p = this.localPos(B.torso, undefined, 0, 1, 0);
      this.embers.emit(p.x, Math.max(0.3, p.y), p.z, 50, { spread: 3, up: 4, life: 1.0, color: [1, 0.55, 0.15] });
      this.dust.emit(p.x, 0.5, p.z, 14, { spread: 1.8, up: 1.2, life: 2.0, color: [0.42, 0.38, 0.33], jitter: 1.4 });
    }
    if (this.impacted && t < 3.4 && Math.random() < dt * 12) {
      const p = this.localPos(B.torso, undefined, 0, 1.1, -0.8);
      this.fire.emit(p.x, Math.max(0.4, p.y), p.z, 1, { spread: 0.3, up: 1.5, life: 0.6, color: [1, 0.45, 0.12], jitter: 0.4 });
      this.smoke.emit(p.x, Math.max(0.5, p.y), p.z, 1, { spread: 0.3, up: 1.4, life: 2.0, color: [0.18, 0.17, 0.16], jitter: 0.5 });
    }
    this.inst.setScorch(clamp((t - T1) * 0.5, 0, 0.5));
    if (sink) for (const it of this.wreck.items) if (it.rest || t > 3.7) it.obj.position.y -= dt * 1.3;
    if (t > this.deathDuration) this.deathDone = true;
  }
}
