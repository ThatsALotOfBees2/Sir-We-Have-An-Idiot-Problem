// "Crusher" brute: 3 m gorilla-like hydraulic biped, huge fists, ground-slam with big anticipation.
import * as THREE from 'three';
import { G, Parts, bone, addPiston, aimPair, Gait, ik2, hb, clamp, lerp, smooth, damp, easeIn, easeOut, noise1, TAU } from './heavyKit.js';
import { HeavyRig } from './heavyRig.js';

const C = { red: 0x8f3a28, redDk: 0x62251a, steel: 0x4a5058, dark: 0x2a2d32, bare: 0x9aa0a6, black: 0x17191b, brass: 0x9a7a40 };
const HIP_Y = 1.05, L1 = 0.52, L2 = 0.5, ANK = 0.16, UA = 0.95, FA = 0.9;

function buildBrute() {
  const root = new THREE.Group();
  const pelvis = bone('pelvis', root, [0, HIP_Y, 0]);
  {
    const P = new Parts(0.7);
    P.add('metal', G.box(0.95, 0.4, 0.62, 0.08), { c: C.steel });
    P.add('paint', G.plate(1.05, 0.34, 0.12, 0.1), { p: [0, -0.02, 0.33], c: C.red });
    P.add('paint', G.plate(0.9, 0.3, 0.12, 0.08), { p: [0, 0, -0.33], c: C.redDk });
    P.add('paint', G.taper(0.42, 0.26, 0.34, 0.14, 0.12), { p: [0, -0.3, 0.3], r: [0.25, 0, 0], c: C.red });
    P.pair('metal', () => G.cyl(0.24, 0.24, 0.2, 16), { p: [0.44, -0.08, 0], r: [0, 0, Math.PI / 2], c: C.dark });
    P.pair('metal', () => G.bolts(0.17, 8, 0.025, 0.03), { p: [0.55, -0.08, 0], r: [0, 0, Math.PI / 2], c: C.bare });
    P.add('dark', G.cyl(0.3, 0.36, 0.3, 14), { p: [0, 0.3, -0.02], c: C.black });
    P.build(pelvis);
  }
  const torso = bone('torso', pelvis, [0, 0.2, -0.05]);
  {
    const P = new Parts(0.6);
    // massive hunched chest: side profile (z, y) extruded across x
    const prof = [[-0.55, 0.12], [0.3, 0.06], [0.66, 0.42], [0.78, 0.95], [0.64, 1.36], [0.22, 1.66], [-0.3, 1.72], [-0.7, 1.42], [-0.78, 0.82]];
    P.add('paint', G.extrude(prof, 1.34, 0.1, 3), { r: [0, -Math.PI / 2, 0], c: C.red });
    // side armour + flank vents
    P.pair('paint', () => G.plate(0.95, 0.75, 0.1, 0.16), { p: [0.68, 0.85, -0.05], r: [0, Math.PI / 2, 0], c: C.redDk });
    P.pair('metal', () => G.box(0.06, 0.34, 0.5, 0.02), { p: [0.74, 0.8, -0.3], c: C.black });
    for (let i = 0; i < 4; i++) P.pair('metal', () => G.box(0.05, 0.03, 0.46, 0.01), { p: [0.77, 0.68 + i * 0.08, -0.3], c: C.bare });
    // chest armour plates + grille
    P.add('paint', G.plate(0.9, 0.62, 0.14, 0.14), { p: [0, 0.86, 0.79], r: [-0.12, 0, 0], c: C.redDk });
    P.add('metal', G.box(0.5, 0.26, 0.1, 0.03), { p: [0, 0.82, 0.86], r: [-0.12, 0, 0], c: C.black });
    for (let i = 0; i < 4; i++) P.add('metal', G.box(0.46, 0.025, 0.04, 0.008), { p: [0, 0.73 + i * 0.06, 0.95 - i * 0.008], r: [-0.12, 0, 0], c: C.bare });
    // collar ring for the head
    P.add('metal', G.torus(0.28, 0.07, 8, 20), { p: [0, 1.2, 0.62], r: [Math.PI / 2 - 0.5, 0, 0], c: C.dark });
    // belly segments (spine)
    for (let i = 0; i < 3; i++) P.add('metal', G.box(0.72 - i * 0.05, 0.13, 0.55, 0.05), { p: [0, 0.03 + i * 0.12, 0.05], c: i % 2 ? C.steel : C.dark });
    // back engine block + exhausts
    P.add('metal', G.box(0.9, 0.7, 0.4, 0.08), { p: [0, 1.15, -0.78], r: [0.25, 0, 0], c: C.dark });
    for (let i = 0; i < 3; i++) P.add('metal', G.box(0.82, 0.04, 0.06, 0.01), { p: [0, 0.95 + i * 0.13, -0.98 + i * 0.03], r: [0.25, 0, 0], c: C.bare });
    P.pair('metal', () => G.cyl(0.1, 0.12, 0.6, 12), { p: [0.3, 1.82, -0.62], r: [-0.35, 0, 0], c: C.steel });
    P.pair('metal', () => G.cyl(0.13, 0.13, 0.08, 12), { p: [0.3, 2.1, -0.52], r: [-0.35, 0, 0], c: C.black });
    // shoulder yokes
    P.pair('metal', () => G.box(0.4, 0.42, 0.62, 0.08), { p: [0.78, 1.36, 0.05], c: C.steel });
    // hoses from back to shoulders
    P.pair('dark', () => G.hose([[0.25, 1.5, -0.7], [0.6, 1.75, -0.45], [0.92, 1.62, -0.15]], 0.06, 8), { c: C.black });
    P.pair('dark', () => G.hose([[0.4, 0.95, -0.75], [0.75, 1.05, -0.5], [0.88, 1.2, -0.2]], 0.05, 6), { c: C.black });
    // hazard band + decals
    P.add('hazard', G.box(1.38, 0.1, 0.42, 0.02), { p: [0, 1.56, 0.36], r: [-0.6, 0, 0], c: 0xffffff, uvMul: [4, 1] });
    P.decal(1, 0.36, 0.36, { p: [0.68, 0.95, 0.2], r: [0, Math.PI / 2, 0] });
    P.decal(6, 0.36, 0.36, { p: [0, 1.25, -1.0], r: [0.25, Math.PI, 0] });
    P.decal(14, 0.3, 0.3, { p: [-0.68, 0.95, 0.2], r: [0, -Math.PI / 2, 0] });
    // chest glow vents (furnace)
    P.add('g_orange', G.box(0.42, 0.2, 0.02, 0.005), { p: [0, 0.82, 0.915], r: [-0.12, 0, 0] });
    P.pair('g_orange', () => G.box(0.02, 0.3, 0.44, 0.005), { p: [0.765, 0.8, -0.3] });
    P.pair('g_hot', () => G.cyl(0.08, 0.08, 0.02, 10), { p: [0.3, 2.13, -0.51], r: [-0.35, 0, 0] });
    P.build(torso);
  }
  const head = bone('head', torso, [0, 1.24, 0.86]);
  {
    const P = new Parts(1.2);
    // sloped helm: side profile (z, y)
    const hp = [[-0.26, -0.16], [0.18, -0.22], [0.34, -0.08], [0.3, 0.06], [0.12, 0.2], [-0.16, 0.22], [-0.3, 0.08]];
    P.add('paint', G.extrude(hp, 0.5, 0.05), { r: [0, -Math.PI / 2, 0], c: C.red });
    P.add('paint', G.extrude([[-0.2, 0.1], [0.14, 0.12], [0.06, 0.26], [-0.18, 0.27]], 0.16, 0.03), { r: [0, -Math.PI / 2, 0], c: C.redDk });
    P.add('metal', G.box(0.54, 0.11, 0.2, 0.03), { p: [0, -0.01, 0.24], r: [0.25, 0, 0], c: C.black });
    P.add('metal', G.taper(0.3, 0.22, 0.14, 0.18, 0.14), { p: [0, -0.18, 0.22], c: C.steel, flat: true });
    for (let i = 0; i < 4; i++) P.add('metal', G.box(0.025, 0.1, 0.03, 0.005), { p: [-0.09 + i * 0.06, -0.18, 0.31], c: C.dark });
    P.pair('metal', () => G.cyl(0.08, 0.08, 0.08, 12), { p: [0.27, -0.02, 0.05], r: [0, 0, Math.PI / 2], c: C.dark });
    P.pair('metal', () => G.cyl(0.012, 0.012, 0.32, 6), { p: [0.2, 0.32, -0.12], r: [-0.5, 0, 0.25], c: C.bare });
    P.build(head);
    const E = new Parts(1);
    E.add('g_red', G.box(0.44, 0.025, 0.02, 0.005), { p: [0, -0.01, 0.345], r: [0.25, 0, 0] });
    for (const x of [-0.14, 0, 0.14]) E.add('g_red', G.cyl(0.05, 0.05, 0.03, 12), { p: [x, -0.005, 0.35], r: [Math.PI / 2 + 0.25, 0, 0] });
    E.build(head);
  }
  const eye = bone('eye', head, [0, -0.02, 0.36]);
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const sh = bone('sh' + n, torso, [s * 0.98, 1.36, 0.05]);
    {
      const P = new Parts(0.9);
      P.add('metal', G.cyl(0.26, 0.26, 0.3, 16), { r: [0, 0, Math.PI / 2], c: C.dark });
      // pauldron
      P.add('paint', G.sphere(0.5, 18, 10, 0, TAU, 0, Math.PI / 2), { p: [s * 0.12, 0.05, 0], s: [0.95, 0.72, 1.1], c: C.red });
      P.add('paint', G.torus(0.47, 0.04, 6, 24), { p: [s * 0.12, 0.05, 0], r: [Math.PI / 2, 0, 0], s: [0.95, 1.1, 1], c: C.redDk });
      // upper arm
      P.add('metal', G.cyl(0.15, 0.13, UA - 0.1, 12), { p: [0, -UA / 2, 0], c: C.steel });
      P.add('paint', G.taper(0.36, 0.3, 0.55, 0.4, 0.32), { p: [s * 0.04, -0.45, -0.02], c: C.redDk });
      P.add('metal', G.cyl(0.2, 0.2, 0.36, 14), { p: [0, -UA, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      P.pair('metal', () => G.cyl(0.1, 0.1, 0.03, 10), { p: [0.19, -UA, 0], r: [0, 0, Math.PI / 2], c: C.bare });
      P.build(sh);
    }
    const fa = bone('fa' + n, sh, [0, -UA, 0]);
    {
      const P = new Parts(0.9);
      P.add('paint', G.taper(0.5, 0.36, 0.72, 0.56, 0.4), { p: [0, -0.4, 0], r: [Math.PI, 0, 0], c: C.red, flat: true });
      P.add('metal', G.box(0.32, 0.62, 0.3, 0.04), { p: [0, -0.4, -0.12], c: C.dark });
      P.add('paint', G.plate(0.44, 0.5, 0.06, 0.08), { p: [0, -0.45, 0.3], r: [0.12, 0, 0], c: C.redDk });
      for (let i = 0; i < 3; i++) P.add('metal', G.cyl(0.035, 0.035, 0.05, 8), { p: [0, -0.28 - i * 0.14, 0.33], r: [Math.PI / 2, 0, 0], c: C.bare });
      // fist
      P.add('metal', G.box(0.62, 0.5, 0.64, 0.1), { p: [0, -0.98, 0.04], c: C.steel });
      P.add('paint', G.box(0.66, 0.18, 0.6, 0.06), { p: [0, -0.8, 0.02], c: C.red });
      for (let i = 0; i < 4; i++) P.add('metal', G.box(0.13, 0.17, 0.2, 0.04), { p: [-0.22 + i * 0.147, -1.14, 0.3], c: C.bare });
      P.add('metal', G.box(0.18, 0.3, 0.2, 0.05), { p: [s * 0.3, -0.95, 0.22], r: [0, 0, s * 0.2], c: C.dark });
      P.add('hazard', G.box(0.64, 0.08, 0.66, 0.01), { p: [0, -0.7, 0.02], c: 0xffffff, uvMul: [3, 1] });
      P.pair('g_orange', () => G.box(0.02, 0.32, 0.06, 0.005), { p: [0.26, -0.42, 0.08] });
      P.build(fa);
    }
    addPiston('pi' + n, sh, [0, -0.12, 0.24], fa, [0, -0.36, 0.24], { r: 0.07, len: 0.48, rodLen: 0.4, color: C.dark });
    const th = bone('th' + n, pelvis, [s * 0.5, -0.08, 0]);
    {
      const P = new Parts(0.9);
      P.add('metal', G.cyl(0.2, 0.2, 0.26, 14), { r: [0, 0, Math.PI / 2], c: C.dark });
      P.add('paint', G.taper(0.44, 0.36, 0.42, 0.48, 0.4), { p: [s * 0.02, -0.25, 0], c: C.red, flat: true });
      P.add('metal', G.cyl(0.17, 0.17, 0.32, 14), { p: [0, -L1, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      P.add('paint', G.plate(0.3, 0.3, 0.08, 0.08), { p: [0, -L1 + 0.02, 0.2], r: [-0.25, 0, 0], c: C.redDk });
      P.build(th);
    }
    const sn = bone('sn' + n, th, [0, -L1, 0]);
    {
      const P = new Parts(0.9);
      P.add('metal', G.taper(0.3, 0.26, 0.42, 0.3, 0.26), { p: [0, -0.25, -0.02], c: C.steel, flat: true });
      P.add('paint', G.plate(0.32, 0.42, 0.08, 0.08), { p: [0, -0.24, 0.17], r: [0.06, 0, 0], c: C.red });
      P.add('metal', G.cyl(0.13, 0.13, 0.26, 12), { p: [0, -L2, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      P.build(sn);
    }
    const ft = bone('ft' + n, sn, [0, -L2, 0]);
    {
      const P = new Parts(0.9);
      P.add('metal', G.box(0.5, 0.15, 0.68, 0.05), { p: [0, -ANK + 0.075, 0.1], c: C.dark });
      P.add('paint', G.box(0.42, 0.12, 0.42, 0.05), { p: [0, -0.05, 0.02], c: C.red });
      for (const x of [-0.16, 0, 0.16]) P.add('metal', G.box(0.14, 0.12, 0.2, 0.04), { p: [x, -0.1, 0.46], c: C.steel });
      P.add('metal', G.box(0.2, 0.1, 0.18, 0.03), { p: [0, -0.11, -0.28], c: C.steel });
      P.build(ft);
    }
  }
  return root;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class BruteRig extends HeavyRig {
  constructor() {
    super('brute', buildBrute);
    const B = this.B;
    this.gait = new Gait({ stride: 1.5, strideK: 0.35, maxStride: 2.6, duty: 0.62, lift: 0.3, offsets: [0, 0.5] });
    this.pistons = ['piL', 'piR'].map((n) => [B[n + '_s'], B[n + '_r']]);
    this.hitboxes = [
      hb(B.head, 0, 0, 0.04, 0.3, 'head'),
      hb(B.torso, 0, 0.85, 0.18, 0.82, 'body'),
      hb(B.torso, 0, 1.4, -0.32, 0.62, 'body'),
      hb(B.pelvis, 0, -0.05, 0, 0.55, 'body'),
      hb(B.faL, 0, -0.9, 0.04, 0.42, 'limb'), hb(B.faR, 0, -0.9, 0.04, 0.42, 'limb'),
      hb(B.snL, 0, -0.22, 0, 0.3, 'limb'), hb(B.snR, 0, -0.22, 0, 0.3, 'limb'),
    ];
    this.muzzles = [bone('mz', B.faR, [0, -1.15, 0.2])];
    this.eyes = B.eye;
    this.windW = 0; this.slamT = -1; this.slamPre = 0;
    this.lean = 0.28;
    this.deathDuration = 4.4;
  }

  onAttack() {
    // pre-raise when the slam was not telegraphed by a windup (e.g. co-op puppets / viewer)
    this.slamPre = this.windW > 0.5 ? 0 : 0.35;
    this.slamT = 0; this.windW = 0;
  }

  /** Slam envelope: returns {raise, slam} for current slamT. */
  _slam(dt) {
    if (this.slamT < 0) return null;
    this.slamT += dt;
    let t = this.slamT - this.slamPre;
    if (t < 0) return { raise: smooth(this.slamT / this.slamPre), slam: 0 };
    if (t > 1.15) { this.slamT = -1; return null; }
    const raise = 1 - smooth(t / 0.11);
    const slam = t < 0.13 ? easeIn(t / 0.13) : t < 0.55 ? 1 : 1 - smooth((t - 0.55) / 0.6);
    return { raise, slam, impact: t >= 0.13 && t - dt < 0.13 };
  }

  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    const moving = a.moving && a.state !== 'windup';
    g.update(dt, moving ? a.speed || 0 : 0);
    for (let i = 0; i < 2; i++) if (g.feet[i].landed) this.onStep?.(i, true);
    const w = g.w, ph = g.p * TAU;
    const winding = smooth(this.windP);
    this.windW = this.slamT >= 0 ? 0 : damp(this.windW, winding, 14, dt);
    const S = this._slam(dt);
    let raise = this.windW, slam = 0;
    if (S) { raise = Math.max(raise, S.raise); slam = S.slam; if (S.impact) this.onStep?.(2, true); }
    const fl = this.flinchAmt();
    const stun = a.stunned ? 1 : 0;
    const jit = stun ? noise1(t * 23) * 0.08 : 0;
    const breathe = Math.sin(t * 1.7) * 0.025;
    // windup tremble (hydraulics straining)
    const strain = raise * (Math.sin(t * 47) * 0.012);

    // --- pelvis / body
    const bob = 0.075 * w * (0.5 + 0.5 * Math.cos(2 * ph - 0.7));
    const crouch = raise * 0.2 + slam * 0.36 + fl * 0.05;
    B.pelvis.position.set(0.07 * w * Math.sin(ph), HIP_Y - bob - crouch, -slam * 0.1);
    B.pelvis.rotation.set(0, 0, -0.035 * w * Math.sin(ph));
    // --- torso
    const lean = 0.28 + 0.05 * w - raise * 0.5 + slam * 0.72 - fl * 0.28 + breathe + jit;
    B.torso.rotation.set(lean + strain, clamp(a.aimYaw || 0, -0.7, 0.7) * 0.35 * (1 - slam) - 0.1 * w * Math.sin(ph), 0.04 * w * Math.sin(ph) + jit * 0.5);
    B.head.rotation.set(-lean * 0.65 - raise * 0.25 + slam * 0.2 + fl * 0.3, clamp(a.aimYaw || 0, -1, 1) * 0.5 + Math.sin(t * 0.6) * 0.25 * (1 - w) * (1 - raise), jit);
    // --- arms
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1, n = i === 0 ? 'L' : 'R';
      const swing = Math.sin(ph + (i === 0 ? Math.PI : 0)) * 0.42 * w; // opposite to same-side leg
      let sx = -0.22 + swing + breathe * 0.5;
      let el = -0.32 - 0.18 * w * (0.5 + 0.5 * Math.sin(ph + i * Math.PI));
      let sz = s * (0.2 + 0.03 * Math.sin(t * 1.7));
      sx = lerp(sx, -2.8 + strain * 4, raise); el = lerp(el, -0.95, raise); sz = lerp(sz, s * 0.32, raise);
      sx = lerp(sx, -1.02, slam); el = lerp(el, -0.12, slam); sz = lerp(sz, s * 0.12, slam);
      sx += fl * 0.4 + jit * 2; el += stun * noise1(t * 17 + i * 5) * 0.2;
      B['sh' + n].rotation.set(sx, 0, sz);
      B['fa' + n].rotation.set(el, 0, 0);
    }
    // --- legs (IK, feet planted)
    const px = B.pelvis.position.x, py = B.pelvis.position.y, pz = B.pelvis.position.z;
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1, n = i === 0 ? 'L' : 'R', f = g.feet[i];
      const stanceZ = 0.04 + (slam > 0 ? s * 0.12 * slam : 0) + raise * (i === 0 ? 0.18 : -0.12);
      const fy = ANK + f.y, fz = f.z + stanceZ;
      const hipY = py - 0.08, hipZ = pz;
      const r = ik2(L1, L2, fz - hipZ, fy - hipY, true);
      B['th' + n].rotation.set(-r.a1, 0, s * 0.02 - px * 0.25 * s);
      B['sn' + n].rotation.x = -(r.a2 - r.a1);
      B['ft' + n].rotation.x = r.a2 - (f.planted ? 0 : Math.sin(f.swing * Math.PI) * 0.35);
    }
    if (stun) this.inst.setGlow(0.3 + Math.random() * 0.9, 'g_red'); else this.inst.setGlow(1, 'g_red');
    this.inst.setGlow(1 + raise * 1.2 + slam * 0.5, 'g_orange');
    this.root.updateMatrixWorld(true);
    for (const [sl, rd] of this.pistons) aimPair(sl, rd);
  }

  onDie() {
    this.setupFall(0.9);
    this.smoke = this.fx('smoke', 40);
    this.embers = this.fx('ember', 60);
    this.impacted = false;
  }

  deathUpdate(dt, t) {
    const B = this.B;
    const k = 1 - Math.exp(-dt * 5);
    // stagger + buckle
    B.pelvis.position.y += (0.72 - B.pelvis.position.y) * k * (t < 1.4 ? 1 : 0);
    B.torso.rotation.x += (0.55 - B.torso.rotation.x) * k;
    B.head.rotation.x += (0.5 - B.head.rotation.x) * k;
    for (const n of ['L', 'R']) {
      B['sh' + n].rotation.x += (0.35 - B['sh' + n].rotation.x) * k * 0.6;
      B['fa' + n].rotation.x += (-0.1 - B['fa' + n].rotation.x) * k;
      B['th' + n].rotation.x += (-1.0 - B['th' + n].rotation.x) * k;
      B['sn' + n].rotation.x += (1.6 - B['sn' + n].rotation.x) * k;
    }
    // eyes flicker then die
    this.inst.setGlow(t < 0.8 ? (Math.random() < 0.5 ? 0.2 : 1.4) : Math.max(0, 1 - (t - 0.8) * 0.8), 'g_red');
    this.inst.setGlow(Math.max(0, 1.6 - t * 0.5), 'g_orange');
    // topple
    const T0 = 0.45, T1 = 1.35;
    let ang = 0;
    if (t > T0) ang = t < T1 ? easeIn((t - T0) / (T1 - T0)) * 1.4 : 1.4 + Math.sin(Math.min(1, (t - T1) / 0.35) * Math.PI) * 0.08 * Math.exp(-(t - T1) * 3);
    const sink = t > 3.3 ? (t - 3.3) * 1.3 : 0;
    this.topple(this._fallAxis, ang, this._pivot, sink + (t > T0 ? Math.min(0.25, (t - T0) * 0.3) : 0));
    if (!this.impacted && t >= T1) {
      this.impacted = true;
      const fd = this._fallDir;
      this.onStep?.(3, true);
      // head + a fist break away
      this.wreck.add(B.head, _v.set(fd.x * 3 + (Math.random() - 0.5) * 2, 3.5, fd.z * 3 + (Math.random() - 0.5) * 2), _w.set(4, 2, 3), 0.25);
      this.wreck.add(B.faL, _v.set(fd.x * 1.5 + 1.5, 2.5, fd.z * 1.5), _w.set(1, 5, 2), 0.35);
      const p = this.localPos(B.torso, undefined, 0, 1, 0);
      this.embers.emit(p.x, Math.max(0.3, p.y), p.z, 45, { spread: 3, up: 4, life: 1.0, color: [1, 0.55, 0.15] });
      this.smoke.emit(p.x, 0.6, p.z, 14, { spread: 1.2, up: 1.5, life: 2.2, color: [0.25, 0.24, 0.23], jitter: 1.2 });
    }
    if (this.impacted && t < 3.2 && Math.random() < dt * 10) {
      const p = this.localPos(B.torso, undefined, 0, 0.9, -0.5);
      this.smoke.emit(p.x, Math.max(0.5, p.y), p.z, 1, { spread: 0.3, up: 1.4, life: 2.0, color: [0.2, 0.19, 0.18], jitter: 0.5 });
      if (Math.random() < 0.4) this.embers.emit(p.x, Math.max(0.3, p.y), p.z, 3, { spread: 1, up: 2, life: 0.6 });
    }
    this.inst.setScorch(clamp((t - T1) * 0.5, 0, 0.55));
    if (sink) for (const it of this.wreck.items) if (it.rest || t > 3.6) it.obj.position.y -= dt * 1.3;
    if (t > this.deathDuration) this.deathDone = true;
  }
}
