// "Howler" artillery walker: 3.6 m long-legged digitigrade walker with a back-mounted mortar that
// elevates, tracks and recoils. Siren horns on the sensor head.
import * as THREE from 'three';
import { G, Parts, bone, addPiston, aimPair, Gait, ik2, hb, clamp, lerp, smooth, damp, spring, easeIn, noise1, TAU } from './heavyKit.js';
import { HeavyRig } from './heavyRig.js';

const C = { sand: 0xa88f5c, sandDk: 0x7a6640, olive: 0x4c4c3c, steel: 0x50555c, dark: 0x2b2e33, bare: 0xa0a6ac, black: 0x18191b };
const HIP_Y = 2.45, L1 = 1.0, L2 = 1.2, L3 = 0.62, META = 0.32, TOE_Y = 0.09;

function buildHowler() {
  const root = new THREE.Group();
  const hull = bone('hull', root, [0, HIP_Y, 0]);
  {
    const P = new Parts(0.7);
    const prof = [[-0.78, -0.22], [0.5, -0.34], [0.95, -0.06], [0.88, 0.22], [0.35, 0.44], [-0.55, 0.44], [-0.88, 0.12]];
    P.add('paint', G.extrude(prof, 1.0, 0.08, 3), { r: [0, -Math.PI / 2, 0], c: C.sand });
    P.add('metal', G.extrude(prof.map(([z, y]) => [z * 0.94, y * 0.9 - 0.12]), 0.9, 0.04), { r: [0, -Math.PI / 2, 0], c: C.dark });
    P.pair('paint', () => G.plate(1.1, 0.4, 0.06, 0.12), { p: [0.5, 0.12, -0.05], r: [0, Math.PI / 2, 0], c: C.sandDk });
    P.add('paint', G.plate(0.8, 0.6, 0.08, 0.12), { p: [0, -0.32, 0.12], r: [Math.PI / 2 + 0.08, 0, 0], c: C.olive });
    // hip housings
    P.pair('metal', () => G.cyl(0.3, 0.3, 0.26, 18), { p: [0.6, -0.02, 0], r: [0, 0, Math.PI / 2], c: C.steel });
    P.pair('paint', () => G.sphere(0.32, 16, 8, 0, TAU, 0, Math.PI / 2), { p: [0.7, -0.02, 0], r: [0, 0, -Math.PI / 2], s: [1, 0.45, 1], c: C.sandDk });
    P.pair('metal', () => G.bolts(0.22, 8, 0.025, 0.03), { p: [0.84, -0.02, 0], r: [0, 0, Math.PI / 2], c: C.bare });
    // rear ammo/battery packs
    P.pair('metal', () => G.box(0.32, 0.38, 0.46, 0.05), { p: [0.32, 0.05, -0.78], c: C.olive });
    P.pair('metal', () => G.box(0.24, 0.05, 0.4, 0.01), { p: [0.32, 0.27, -0.78], c: C.dark });
    P.add('hazard', G.box(1.02, 0.08, 0.3, 0.01), { p: [0, 0.38, 0.55], r: [-0.45, 0, 0], c: 0xffffff, uvMul: [4, 1] });
    P.decal(2, 0.32, 0.32, { p: [0.535, 0.12, 0.15], r: [0, Math.PI / 2, 0] });
    P.decal(13, 0.28, 0.28, { p: [-0.535, 0.12, 0.15], r: [0, -Math.PI / 2, 0] });
    P.decal(3, 0.22, 0.22, { p: [0, 0.2, -0.9], r: [0, Math.PI, 0] });
    P.add('dark', G.hose([[0.3, 0.3, -0.6], [0.45, 0.6, -0.4], [0.2, 0.75, -0.25]], 0.05, 6), { c: C.black });
    P.pair('g_amber', () => G.box(0.02, 0.05, 0.3, 0.005), { p: [0.51, -0.1, -0.2] });
    P.build(hull);
  }
  const head = bone('head', hull, [0, 0.0, 0.95]);
  {
    const P = new Parts(1.2);
    P.add('metal', G.box(0.52, 0.34, 0.36, 0.08), { p: [0, 0, 0.06], c: C.dark });
    P.add('paint', G.extrude([[-0.15, 0.1], [0.22, 0.08], [0.3, 0.16], [0.1, 0.24], [-0.18, 0.22]], 0.56, 0.03), { r: [0, -Math.PI / 2, 0], c: C.sand });
    P.add('metal', G.box(0.42, 0.06, 0.06, 0.02), { p: [0, -0.17, 0.2], c: C.steel });
    // siren horns ("howl" emitters)
    const horn = () => G.lathe([[0.05, 0], [0.07, 0.1], [0.1, 0.24], [0.17, 0.34], [0.16, 0.35], [0.06, 0.12], [0.04, 0.0]], 16);
    P.pair('metal', horn, { p: [0.3, 0.14, -0.02], r: [Math.PI / 2, 0, -0.25], c: C.steel });
    P.pair('metal', () => G.box(0.12, 0.1, 0.18, 0.03), { p: [0.28, 0.08, -0.06], c: C.olive });
    P.build(head);
    const E = new Parts(1);
    E.pair('g_red', () => G.cyl(0.065, 0.065, 0.03, 16), { p: [0.11, 0.02, 0.24], r: [Math.PI / 2, 0, 0] });
    E.pair('g_red', () => G.cyl(0.035, 0.035, 0.03, 12), { p: [0.17, -0.08, 0.24], r: [Math.PI / 2, 0, 0] });
    E.pair('g_orange', () => G.cyl(0.13, 0.13, 0.01, 16), { p: [0.395, 0.14, 0.28], r: [Math.PI / 2, 0, -0.25] });
    E.build(head);
  }
  bone('eye', head, [0, 0.02, 0.27]);
  // mortar turret
  const tur = bone('turret', hull, [0, 0.44, -0.2]);
  {
    const P = new Parts(0.9);
    P.add('metal', G.cyl(0.42, 0.48, 0.14, 20), { p: [0, 0.05, 0], c: C.steel });
    P.pair('paint', () => G.box(0.14, 0.42, 0.5, 0.04), { p: [0.34, 0.3, 0], c: C.sandDk });
    // ammo drum + feed
    P.add('metal', G.cyl(0.24, 0.24, 0.26, 18), { p: [-0.56, 0.3, -0.05], r: [0, 0, Math.PI / 2], c: C.olive });
    P.add('metal', G.torus(0.24, 0.025, 6, 20), { p: [-0.64, 0.3, -0.05], r: [0, Math.PI / 2, 0], c: C.bare });
    P.add('metal', G.torus(0.24, 0.025, 6, 20), { p: [-0.48, 0.3, -0.05], r: [0, Math.PI / 2, 0], c: C.bare });
    P.add('hazard', G.cyl(0.245, 0.245, 0.06, 18), { p: [-0.56, 0.3, -0.05], r: [0, 0, Math.PI / 2], c: 0xffffff, uvMul: [6, 1] });
    P.build(tur);
  }
  const mortar = bone('mortar', tur, [0, 0.32, 0]);
  {
    const P = new Parts(1);
    P.add('metal', G.cyl(0.11, 0.11, 0.62, 14), { r: [0, 0, Math.PI / 2], c: C.dark });
    P.add('metal', G.box(0.46, 0.4, 0.48, 0.06), { p: [0, 0.02, -0.04], c: C.steel });
    P.add('dark', G.hose([[-0.48, -0.02, -0.08], [-0.42, 0.2, -0.3], [-0.2, 0.15, -0.26]], 0.05, 6), { c: C.black });
    P.build(mortar);
  }
  const slide = bone('slide', mortar, [0, 0.1, 0]);
  {
    const P = new Parts(1);
    P.add('metal', G.lathe([[0.0, -0.12], [0.2, -0.12], [0.2, 0.2], [0.17, 0.24], [0.17, 1.42], [0.21, 1.48], [0.23, 1.62], [0.19, 1.64], [0.15, 1.5], [0.14, 0.0]], 20), { c: C.steel });
    for (const y of [0.42, 0.78, 1.12]) P.add('metal', G.torus(0.175, 0.03, 6, 20), { p: [0, y, 0], r: [Math.PI / 2, 0, 0], c: C.dark });
    P.add('paint', G.box(0.5, 0.36, 0.14, 0.04), { p: [0, 0.6, 0.18], c: C.sand });
    P.pair('paint', () => G.plate(0.36, 0.6, 0.04, 0.08), { p: [0.24, 0.45, 0], r: [0, Math.PI / 2, 0], c: C.sandDk });
    P.add('hazard', G.cyl(0.18, 0.18, 0.08, 20, true), { p: [0, 1.3, 0], c: 0xffffff, uvMul: [8, 1] });
    P.decal(0, 0.3, 0.2, { p: [0, 0.6, 0.255] });
    P.build(slide);
    const E = new Parts(1);
    E.add('g_hot', G.torus(0.15, 0.02, 6, 20), { p: [0, 1.62, 0], r: [Math.PI / 2, 0, 0] });
    E.build(slide);
  }
  const flash = bone('flash', slide, [0, 1.65, 0]);
  { const P = new Parts(1); P.add('g_amber', G.cone(0.32, 0.9, 12), { p: [0, 0.45, 0] }); P.add('g_white', G.sphere(0.2, 10, 8), {}); P.build(flash); }
  addPiston('elev', tur, [0, 0.08, 0.34], slide, [0, 0.35, 0.18], { r: 0.05, len: 0.32, rodLen: 0.3, color: C.dark });
  // legs
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const hip = bone('hip' + n, hull, [s * 0.78, -0.02, 0]);
    const th = bone('th' + n, hip, [0, 0, 0]);
    {
      const P = new Parts(0.9);
      P.add('metal', G.cyl(0.2, 0.2, 0.22, 16), { r: [0, 0, Math.PI / 2], c: C.dark });
      P.add('paint', G.taper(0.26, 0.2, L1 * 0.75, 0.42, 0.26), { p: [s * 0.06, -L1 * 0.45, 0.02], c: C.sand, flat: true });
      P.add('paint', G.plate(0.36, 0.7, 0.06, 0.1), { p: [s * 0.18, -L1 * 0.45, 0.02], r: [0, Math.PI / 2, 0], c: C.sandDk });
      P.add('metal', G.cyl(0.13, 0.13, 0.3, 14), { p: [0, -L1, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      P.add('metal', G.cyl(0.15, 0.15, 0.05, 14), { p: [s * 0.16, -L1, 0], r: [0, 0, Math.PI / 2], c: C.bare });
      P.build(th);
    }
    const sn = bone('sn' + n, th, [0, -L1, 0]);
    {
      const P = new Parts(0.9);
      P.pair('metal', () => G.cyl(0.05, 0.05, L2 * 0.9, 10), { p: [0.07, -L2 / 2, 0], c: C.steel });
      P.add('paint', G.taper(0.2, 0.14, L2 * 0.55, 0.26, 0.16), { p: [0, -L2 * 0.35, -0.04], c: C.olive, flat: true });
      P.add('metal', G.box(0.22, 0.2, 0.2, 0.05), { p: [0, -0.06, 0], c: C.dark });
      P.add('metal', G.cyl(0.11, 0.11, 0.26, 12), { p: [0, -L2, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      P.add('dark', G.hose([[0.1 * s, -0.1, -0.12], [0.14 * s, -0.6, -0.16], [0.1 * s, -1.1, -0.1]], 0.03, 6), { c: C.black });
      P.build(sn);
    }
    addPiston('kp' + n, th, [0, -0.3, -0.17], sn, [0, -0.55, -0.12], { r: 0.05, len: 0.42, rodLen: 0.4, color: C.dark });
    const mt = bone('mt' + n, sn, [0, -L2, 0]);
    {
      const P = new Parts(0.9);
      P.add('metal', G.taper(0.16, 0.12, L3 * 0.85, 0.18, 0.14), { p: [0, -L3 / 2, 0], c: C.steel, flat: true });
      P.add('paint', G.plate(0.18, L3 * 0.7, 0.05, 0.05), { p: [0, -L3 / 2, -0.1], c: C.sandDk });
      P.add('metal', G.cyl(0.08, 0.08, 0.2, 10), { p: [0, -L3, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      P.build(mt);
    }
    const ft = bone('ft' + n, mt, [0, -L3, 0]);
    {
      const P = new Parts(0.9);
      for (const [a, l] of [[-0.42, 0.42], [0, 0.48], [0.42, 0.42]]) {
        P.add('metal', G.taper(0.08, 0.1, l, 0.06, 0.1), { p: [Math.sin(a) * l * 0.5, -TOE_Y + 0.05, Math.cos(a) * l * 0.5], r: [Math.PI / 2, 0, -a], c: C.dark, flat: true });
        P.add('metal', G.cone(0.05, 0.14, 8), { p: [Math.sin(a) * l, -TOE_Y + 0.04, Math.cos(a) * l + 0.04], r: [Math.PI / 2 + 0.3, 0, -a], c: C.bare });
      }
      P.add('metal', G.taper(0.07, 0.09, 0.3, 0.06, 0.09), { p: [0, -TOE_Y + 0.05, -0.18], r: [-Math.PI / 2 - 0.2, 0, 0], c: C.dark, flat: true });
      P.add('metal', G.sphere(0.1, 12, 8), { c: C.steel });
      P.build(ft);
    }
  }
  return root;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class HowlerRig extends HeavyRig {
  constructor() {
    super('howler', buildHowler);
    const B = this.B;
    this.gait = new Gait({ stride: 2.2, strideK: 0.45, maxStride: 3.4, duty: 0.56, lift: 0.42, offsets: [0, 0.5] });
    this.pistons = ['elev', 'kpL', 'kpR'].map((n) => [B[n + '_s'], B[n + '_r']]);
    this.hitboxes = [
      hb(B.head, 0, 0.02, 0.08, 0.3, 'head'),
      hb(B.hull, 0, 0.05, 0, 0.78, 'body'),
      hb(B.hull, 0, 0.05, -0.65, 0.45, 'body'),
      hb(B.slide, 0, 0.75, 0, 0.32, 'body'),
      hb(B.thL, 0, -0.5, 0.05, 0.28, 'limb'), hb(B.thR, 0, -0.5, 0.05, 0.28, 'limb'),
      hb(B.snL, 0, -0.6, 0, 0.2, 'limb'), hb(B.snR, 0, -0.6, 0, 0.2, 'limb'),
    ];
    this.muzzles = [bone('mz', B.slide, [0, 1.66, 0])];
    this.eyes = B.eye;
    B.flash.scale.setScalar(0.001);
    this.recoil = { x: 0, v: 0 }; this.dip = { x: 0, v: 0 };
    this.deploy = 0; this.fireT = -1; this.turYaw = 0; this.lag = { x: 0, v: 0 };
    this.deathDuration = 4.2;
  }

  onAttack() {
    this.recoil.v = -10; this.dip.v = -2.4; this.fireT = 0; this.deploy = 1;
    if (!this.smoke) this.smoke = this.fx('smoke', 24);
    const p = this.localPos(this.B.slide, undefined, 0, 1.7, 0);
    this.smoke.emit(p.x, p.y, p.z, 8, { spread: 0.6, up: 1.2, life: 1.8, color: [0.32, 0.3, 0.28], jitter: 0.3 });
  }

  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    const firing = a.state === 'windup' || a.state === 'attack' || this.fireT >= 0;
    g.update(dt, a.state === 'windup' ? 0 : a.speed || 0);
    for (let i = 0; i < 2; i++) if (g.feet[i].landed) this.onStep?.(i, false);
    const w = g.w, ph = g.p * TAU;
    if (this.fireT >= 0) { this.fireT += dt; if (this.fireT > 1.8) this.fireT = -1; }
    // deploy (elevate) during windup, stay deployed while firing
    const wantDeploy = a.state === 'windup' ? smooth(this.windP * 1.4) : firing ? 1 : 0;
    this.deploy = damp(this.deploy, wantDeploy, a.state === 'windup' ? 12 : 2.5, dt);
    spring(this.recoil, 0, 90, 12, dt); spring(this.dip, 0, 40, 7, dt);
    spring(this.lag, -w * Math.cos(2 * ph) * 0.06, 30, 5, dt);
    const fl = this.flinchAmt(), stun = a.stunned ? 1 : 0, jit = stun ? noise1(t * 21) * 0.06 : 0;
    // hull: tall stride bob + roll; crouch slightly when deploying to brace
    const bob = 0.11 * w * (0.5 + 0.5 * Math.cos(2 * ph - 0.6));
    const brace = this.deploy * 0.22;
    B.hull.position.set(0.06 * w * Math.sin(ph), HIP_Y - bob - brace + this.dip.x * 0.12, 0);
    B.hull.rotation.set(0.03 * w * Math.sin(2 * ph) + this.deploy * -0.06 - fl * 0.18 - this.dip.x * 0.05 + jit, 0, -0.06 * w * Math.sin(ph) + jit);
    // head scans, tracks target
    const aimY = clamp(a.aimYaw || 0, -1.2, 1.2);
    B.head.rotation.set(-B.hull.rotation.x * 0.7 + Math.sin(t * 0.9) * 0.05, aimY * 0.6 + (1 - this.deploy) * Math.sin(t * 0.45) * 0.4, 0);
    // mortar: stowed (leaning back) <-> deployed (tilted toward target, pitch from aim)
    this.turYaw = damp(this.turYaw, this.deploy > 0.3 ? aimY : 0, 3, dt);
    B.turret.rotation.y = this.turYaw;
    const fireTilt = 0.38 + clamp(a.aimPitch || 0, -0.3, 0.4) * 0.6;
    B.mortar.rotation.x = lerp(-0.62 + this.lag.x, fireTilt, this.deploy) + this.recoil.x * -0.12;
    B.slide.position.y = 0.1 + this.recoil.x * 0.045;
    // muzzle flash
    const fT = this.fireT;
    const fs = fT >= 0 && fT < 0.14 ? 1 - fT / 0.14 : 0;
    B.flash.scale.set(fs * 1.2 + 0.001, fs * 1.6 + 0.001, fs * 1.2 + 0.001);
    this.inst.setGlow(0.6 + this.deploy * 0.8 + fs * 2, 'g_hot');
    this.inst.setGlow(a.state === 'windup' ? 1 + Math.sin(t * 30) * 0.5 : 0.7 + 0.3 * Math.sin(t * 3), 'g_orange');
    this.inst.setGlow(stun ? Math.random() * 1.3 : 1, 'g_red');
    // legs (digitigrade IK, meta segment tilted)
    const hx = B.hull.position.x, hy = B.hull.position.y;
    const mc = Math.cos(META) * L3, ms = Math.sin(META) * L3;
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1, n = i === 0 ? 'L' : 'R', f = g.feet[i];
      const toeZ = f.z + 0.05, toeY = TOE_Y + f.y;
      const ankZ = toeZ - ms, ankY = toeY + mc;
      const r = ik2(L1, L2, ankZ, ankY - (hy - 0.02), true);
      B['hip' + n].rotation.z = s * 0.05 - hx * 0.2 * s;
      B['th' + n].rotation.x = -r.a1;
      B['sn' + n].rotation.x = -(r.a2 - r.a1);
      const metaA = META + (f.planted ? 0 : Math.sin(f.swing * Math.PI) * 0.35);
      B['mt' + n].rotation.x = -(metaA - r.a2);
      B['ft' + n].rotation.x = metaA + (f.planted ? 0 : Math.sin(f.swing * Math.PI) * 0.5);
    }
    // hull pitch is applied to the whole hull incl. hips; counter it on thighs so IK stays valid
    B.thL.rotation.x -= B.hull.rotation.x; B.thR.rotation.x -= B.hull.rotation.x;
    this.root.updateMatrixWorld(true);
    for (const [sl, rd] of this.pistons) aimPair(sl, rd);
  }

  onDie() {
    this.setupFall(1.2);
    this.smoke ||= this.fx('smoke', 24);
    this.embers = this.fx('ember', 50);
    this.fall0 = this.B.hull.position.y;
    this.feetZ = [this.gait.feet[0].z, this.gait.feet[1].z];
    this.broke = false;
  }

  deathUpdate(dt, t) {
    const B = this.B;
    // legs give out: hull sinks toward the ground while feet stay planted (knees jack up)
    const drop = easeIn(clamp(t / 0.9, 0, 1));
    const hy = lerp(this.fall0, 0.75, drop);
    B.hull.position.y = hy;
    B.hull.rotation.z = damp(B.hull.rotation.z, 0.12, 4, dt);
    B.mortar.rotation.x = damp(B.mortar.rotation.x, -1.0, 3, dt);
    B.head.rotation.x = damp(B.head.rotation.x, 0.4, 3, dt);
    const mc = Math.cos(META) * L3, ms = Math.sin(META) * L3;
    for (let i = 0; i < 2; i++) {
      const n = i === 0 ? 'L' : 'R';
      const spread = drop * 0.9;
      const toeZ = this.feetZ[i] + (i === 0 ? spread : -spread);
      const r = ik2(L1, L2, toeZ - ms, TOE_Y + mc - hy, true);
      B['th' + n].rotation.x = -r.a1; B['sn' + n].rotation.x = -(r.a2 - r.a1);
      B['mt' + n].rotation.x = -(META - r.a2); B['ft' + n].rotation.x = META;
      B['hip' + n].rotation.z = damp(B['hip' + n].rotation.z, (i === 0 ? 1 : -1) * 0.35 * drop, 3, dt);
    }
    // body rolls over once it hits the ground
    const ang = t > 0.8 ? easeIn(clamp((t - 0.8) / 0.7, 0, 1)) * 0.75 : 0;
    const sink = t > 3.2 ? (t - 3.2) * 1.4 : 0;
    this.topple(this._fallAxis, ang, this._pivot, sink);
    if (!this.broke && t > 0.95) {
      this.broke = true;
      this.onStep?.(3, true);
      const fd = this._fallDir;
      this.wreck.add(B.slide, _v.set(fd.x * 2 + 1, 5, fd.z * 2), _w.set(3, 1, 4), 0.25);
      const p = this.localPos(B.hull);
      this.embers.emit(p.x, p.y, p.z, 40, { spread: 3, up: 4, life: 0.9 });
      this.smoke.emit(p.x, p.y, p.z, 10, { spread: 1, up: 1.4, life: 2.2, color: [0.24, 0.23, 0.22], jitter: 0.8 });
    }
    if (this.broke && t < 3 && Math.random() < dt * 8) {
      const p = this.localPos(B.hull, undefined, 0, 0.3, -0.2);
      this.smoke.emit(p.x, p.y, p.z, 1, { spread: 0.3, up: 1.3, life: 2, color: [0.2, 0.19, 0.18], jitter: 0.4 });
      this.embers.emit(p.x, p.y, p.z, 2, { spread: 1, up: 2, life: 0.5 });
    }
    this.inst.setGlow(t < 0.6 ? (Math.random() < 0.5 ? 0.1 : 1.5) : Math.max(0, 1 - (t - 0.6)), 'g_red');
    this.inst.setGlow(Math.max(0, 1 - t * 0.6), 'g_orange');
    this.inst.setGlow(Math.max(0, 1 - t * 0.6), 'g_hot');
    this.inst.setScorch(clamp(t * 0.4, 0, 0.5));
    B.flash.scale.setScalar(0.001);
    if (sink) for (const it of this.wreck.items) it.obj.position.y -= dt * 1.4;
    this.root.updateMatrixWorld(true);
    for (let k = 1; k < this.pistons.length; k++) aimPair(this.pistons[k][0], this.pistons[k][1]);
    if (t > this.deathDuration) this.deathDone = true;
  }
}
