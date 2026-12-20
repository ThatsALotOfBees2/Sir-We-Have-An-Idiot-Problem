// Carriers family, multi-legged walkers: spider ("Arachnid"), widow, carrier ("Hive Carrier").
// Legs: coxa yaw + 2-bone IK (carriers_kit Legs) on a heavyKit Gait, so planted feet never slide.
import * as THREE from 'three';
import { G, Parts, bone, hb, Gait, clamp, lerp, smooth, damp, easeIn, easeOut, noise1, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { buildLegs, Legs, walkLegs, flick, emitAt, buildXGlow, inward, qaSummon } from './carriers_kit.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

/** Recoil envelope for a shot fired `u` seconds ago (fast kick, slower return). */
const kickEnv = (u) => (u < 0 ? 0 : u < 0.05 ? u / 0.05 : Math.exp(-(u - 0.05) * 6));

/** Shared walker plumbing: gait + IK legs + collapse death. */
class Walker extends HeavyRig {
  constructor(id, build, { legDefs, rest, bodyY, gait }) {
    super(id, build);
    this.legDefs = legDefs; this.rest = rest; this.bodyY = bodyY;
    this.legs = new Legs(this.B, this.B.body, legDefs);
    this.gait = new Gait(gait);
    // stand on the rest feet now so hitboxFit (run right after construction) sees the walking stance
    this.B.body.position.y = bodyY;
    this.legs.begin();
    for (let i = 0; i < rest.length; i++) this.legs.solve(i, rest[i][0], 0.03, rest[i][1]);
  }
  /** Limb spheres along every femur / tibia (hitboxFit's sphere budget runs out on 6-8 legs). */
  legHitboxes(rFe, rTi) {
    const out = [];
    this.legDefs.forEach((d, i) => {
      const fe = this.B['fe' + i], ti = this.B['ti' + i];
      const nf = Math.max(2, Math.round(d.L1 / (rFe * 2))), nt = Math.max(2, Math.round(d.L2 / (rTi * 2)));
      for (let k = 0; k < nf; k++) out.push(hb(fe, 0, -d.L1 * (k + 0.5) / nf, 0, rFe, 'limb'));
      for (let k = 0; k < nt; k++) out.push(hb(ti, 0, -d.L2 * (k + 0.5) / nt, 0, rTi * (1 - 0.35 * k / nt), 'limb'));
    });
    return out;
  }
  /** Advance the gait; returns 0..1 walk weight. */
  stepGait(dt, a, stop = false) {
    const g = this.gait;
    g.update(dt, a.moving && !stop ? a.speed || 0 : 0);
    for (let i = 0; i < g.feet.length; i++) if (g.feet[i].landed) this.onStep?.(i, this.height > 2);
    return g.w;
  }
  /** Rhythmic body bob from the gait (two bobs per cycle for tripod / tetrapod gaits). */
  bob() { return 0.04 * this.gait.w * Math.cos(this.gait.p * TAU * 2); }
  solveLegs(a, spread = 1) { walkLegs(this.legs, this.gait, this.rest, { lift: 1, footY: 0.03, spread, stun: a.stunned ? 1 : 0, t: this.time }); }

  /** Generic collapse: body drops/tilts, feet slide out then curl in. Call from deathUpdate. */
  collapse(dt, t, { low = 0.35, T0 = 0.15, T1 = 0.9, tilt = 0.18 } = {}) {
    const B = this.B, k = smooth(clamp((t - T0) / (T1 - T0), 0, 1));
    const fd = this._impulse;
    // stagger opposite the shot, then slump
    const st = Math.sin(clamp(t / 0.3, 0, 1) * Math.PI) * 0.1;
    B.body.position.set(-fd.x * st, lerp(this.bodyY, low, easeIn(k)) + (t < T1 ? 0 : Math.sin(clamp((t - T1) / 0.25, 0, 1) * Math.PI) * 0.05), -fd.z * st);
    B.body.rotation.x = damp(B.body.rotation.x, fd.z * tilt * k + 0.05 * k, 6, dt);
    B.body.rotation.z = damp(B.body.rotation.z, -fd.x * tilt * k, 6, dt);
    const curl = smooth(clamp((t - T1 - 0.2) / 1.2, 0, 1));
    this.legs.begin();
    for (let i = 0; i < this.rest.length; i++) {
      const r = this.rest[i], d = this.legDefs[i];
      const sp = 1 + 0.18 * k;
      const ox = r[0] * sp, oz = r[1] * sp;
      // curl: feet drawn back toward the hips and lifted (dead-spider tuck)
      const hx = d.hip[0] * 1.6, hz = d.hip[2] * 1.4;
      this.legs.solve(i, lerp(ox, hx, curl * 0.55), 0.03 + curl * (0.35 + 0.1 * Math.sin(i * 2.1)), lerp(oz, hz, curl * 0.55));
    }
    return k;
  }
}

// ======================================================================= SPIDER "Arachnid"
// Gunmetal blue-grey hex hull, burnt-orange accents, six high-kneed legs, dome turret with a coil plasma cannon,
// exposed white-hot power cell in a cage at the rear (weak spot 'rear').
const CS = { steel: 0x71879c, steelDk: 0x4f5f70, dark: 0x2a2f36, orange: 0xd8661c, bare: 0xa8b0b8, black: 0x141517 };
const S_BY = 1.0;
const S_LEGS = [
  { hip: [0.5, -0.06, 0.62] }, { hip: [-0.5, -0.06, 0.62] },
  { hip: [0.68, -0.06, 0.0] }, { hip: [-0.68, -0.06, 0.0] },
  { hip: [0.52, -0.06, -0.6] }, { hip: [-0.52, -0.06, -0.6] },
].map((d) => ({ ...d, L0: 0.16, L1: 1.1, L2: 1.42 }));
const S_REST = [[1.2, 1.45], [-1.2, 1.45], [1.58, 0.05], [-1.58, 0.05], [1.22, -1.35], [-1.22, -1.35]];
const toXY = (pts, k = 1) => pts.map(([x, z]) => [x * k, -z * k]);

function spiderFemur(P, d) {
  const L = d.L1;
  P.add('paint', G.cyl(0.13, 0.13, 0.26, 14), { r: [0, 0, Math.PI / 2], c: CS.dark });
  P.add('paint', G.box(0.17, L - 0.12, 0.22, 0.05), { p: [0, -L / 2, 0], c: CS.steel });
  P.add('paint', G.plate(0.2, L - 0.3, 0.06, 0.06), { p: [0, -L / 2 - 0.02, 0.13], c: CS.steelDk });
  P.add('paint', G.box(0.21, 0.12, 0.1, 0.02), { p: [0, -L * 0.3, 0.15], c: CS.orange });
  P.add('paint', G.cyl(0.035, 0.035, L * 0.6, 8), { p: [0, -L / 2, -0.14], c: CS.bare });
  P.add('paint', G.cyl(0.11, 0.11, 0.24, 14), { p: [0, -L, 0], r: [0, 0, Math.PI / 2], c: CS.dark });
}
function spiderTibia(P, d) {
  const L = d.L2;
  P.add('metal', G.taper(0.13, 0.08, L * 0.7, 0.16, 0.08), { p: [0, -L * 0.35, 0], c: CS.steelDk, flat: true });
  P.add('metal', G.cyl(0.045, 0.03, L * 0.3, 8), { p: [0, -L * 0.82, 0], c: CS.dark });
  P.add('metal', G.box(0.15, 0.08, 0.18, 0.03), { p: [0, -L * 0.18, 0.02], c: CS.orange });
  P.add('metal', G.cone(0.06, 0.12, 8), { p: [0, -L + 0.05, 0], r: [Math.PI, 0, 0], c: CS.bare });
}

function buildSpider() {
  const root = new THREE.Group();
  const body = bone('body', root, [0, S_BY, 0]);
  const plan = [[0, 1.02], [0.55, 0.72], [0.74, 0.05], [0.6, -0.72], [0.3, -0.92], [-0.3, -0.92], [-0.6, -0.72], [-0.74, 0.05], [-0.55, 0.72]];
  {
    const P = new Parts(0.8);
    P.add('paint', G.extrude(toXY(plan), 0.34, 0.08, 2), { p: [0, -0.06, 0], r: [-Math.PI / 2, 0, 0], c: CS.steel });
    P.add('paint', G.extrude(toXY(plan, 0.82), 0.2, 0.07, 2), { p: [0, 0.18, -0.02], r: [-Math.PI / 2, 0, 0], c: CS.steelDk });
    P.add('metal', G.extrude(toXY(plan, 0.75), 0.22, 0.05, 1), { p: [0, -0.3, 0], r: [-Math.PI / 2, 0, 0], c: CS.dark });
    // hip housings
    for (const d of S_LEGS) P.add('metal', G.cyl(0.17, 0.2, 0.3, 12), { p: [d.hip[0] * 0.95, d.hip[1], d.hip[2]], c: CS.dark });
    // face: sloped sensor plate with spider eye cluster
    P.add('metal', G.box(0.62, 0.22, 0.12, 0.04), { p: [0, 0.0, 0.98], r: [-0.4, 0, 0], c: CS.black });
    // orange edge stripes + hazard rear lip
    P.pair('paint', () => G.box(0.06, 0.05, 0.9, 0.02), { p: [0.62, 0.12, 0.1], r: [0, -0.06, 0], c: CS.orange });
    P.add('hazard', G.box(0.7, 0.06, 0.12, 0.02), { p: [0, 0.12, -0.84], c: 0xffffff, uvMul: [4, 1] });
    // rear cell cage
    for (const x of [-0.3, 0.3]) P.add('metal', G.box(0.06, 0.4, 0.3, 0.02), { p: [x, -0.02, -1.0], c: CS.dark });
    for (const y of [-0.15, 0.13]) P.add('metal', G.cyl(0.025, 0.025, 0.6, 6), { p: [0, y, -1.12], r: [0, 0, Math.PI / 2], c: CS.bare });
    P.add('metal', G.cyl(0.025, 0.025, 0.6, 6), { p: [0, -0.01, -1.16], r: [0, 0, Math.PI / 2], c: CS.bare });
    // hoses from cell to body
    P.pair('dark', () => G.hose([[0.2, 0.05, -0.95], [0.32, 0.12, -0.8], [0.38, 0.18, -0.55]], 0.035, 6), { c: CS.black });
    P.decal(8, 0.3, 0.3, { p: [0.725, 0.0, -0.25], r: [0, Math.PI / 2 + 0.25, 0] });
    P.decal(0, 0.3, 0.2, { p: [-0.725, 0.0, -0.25], r: [0, -Math.PI / 2 - 0.25, 0] });
    P.build(body);
    const E = new Parts(1);
    for (const [x, y, r] of [[0.12, 0.03, 0.045], [-0.12, 0.03, 0.045], [0.24, -0.02, 0.03], [-0.24, -0.02, 0.03], [0.06, -0.06, 0.025], [-0.06, -0.06, 0.025]]) {
      E.add('g_red', G.sphere(r, 10, 8), { p: [x, y, 1.04 + 0.02 - Math.abs(x) * 0.1] });
    }
    E.build(body);
    const H = new Parts(1);
    H.add('g_hot', G.capsule(0.15, 0.32, 4, 14), { p: [0, -0.01, -1.04], r: [0, 0, Math.PI / 2] });
    H.build(body);
  }
  bone('eye', body, [0, 0.03, 1.08]);
  buildLegs(body, S_LEGS, spiderFemur, spiderTibia);
  const ty = bone('tYaw', body, [0, 0.27, 0.02]);
  {
    const P = new Parts(1);
    P.add('paint', G.lathe([[0.6, 0], [0.6, 0.1], [0.52, 0.24], [0.34, 0.34], [0.12, 0.37], [0, 0.37]], 24), { c: CS.steel });
    P.add('metal', G.torus(0.6, 0.04, 6, 28), { p: [0, 0.03, 0], r: [Math.PI / 2, 0, 0], c: CS.dark });
    P.pair('paint', () => G.plate(0.5, 0.26, 0.07, 0.06), { p: [0.4, 0.2, 0.18], r: [0, Math.PI / 2 - 0.5, -0.25], c: CS.steelDk });
    // sensor mast + rear ammo/battery box
    P.add('metal', G.cyl(0.02, 0.03, 0.62, 6), { p: [-0.28, 0.62, -0.28], c: CS.bare });
    P.add('metal', G.box(0.12, 0.08, 0.08, 0.02), { p: [-0.28, 0.9, -0.28], c: CS.dark });
    P.add('metal', G.box(0.5, 0.22, 0.3, 0.05), { p: [0, 0.22, -0.48], c: CS.dark });
    P.add('paint', G.box(0.52, 0.05, 0.32, 0.02), { p: [0, 0.35, -0.48], c: CS.orange });
    P.build(ty);
  }
  const gun = bone('gun', ty, [0, 0.24, 0.3]);
  {
    const P = new Parts(1.5);
    P.add('metal', G.box(0.34, 0.28, 0.62, 0.06), { p: [0, 0, 0.05], c: CS.steelDk });
    P.pair('metal', () => G.cyl(0.1, 0.1, 0.06, 12), { p: [0.18, 0, 0], r: [0, 0, Math.PI / 2], c: CS.dark });
    for (const z of [0.5, 0.74, 0.98]) P.add('metal', G.torus(0.13, 0.04, 8, 18), { p: [0, 0, z], c: CS.dark });
    P.add('metal', G.box(0.06, 0.06, 0.7, 0.01), { p: [0, 0.14, 0.72], c: CS.dark });
    P.add('metal', G.box(0.06, 0.06, 0.7, 0.01), { p: [0, -0.14, 0.72], c: CS.dark });
    P.build(gun);
    const E = new Parts(1);
    for (const z of [0.5, 0.74, 0.98]) E.add('g_orange', G.torus(0.13, 0.018, 4, 18), { p: [0, 0, z + 0.04] });
    E.add('g_orange', G.box(0.2, 0.03, 0.02, 0.005), { p: [0, 0.06, 0.365] });
    E.build(gun);
  }
  const barrel = bone('barrel', gun, [0, 0, 0.3]);
  {
    const P = new Parts(1.5);
    P.add('metal', G.cyl(0.07, 0.08, 1.05, 14), { p: [0, 0, 0.55], r: [Math.PI / 2, 0, 0], c: CS.dark });
    P.add('metal', G.cyl(0.11, 0.11, 0.2, 12), { p: [0, 0, 1.12], r: [Math.PI / 2, 0, 0], c: CS.steelDk });
    P.add('metal', G.box(0.26, 0.05, 0.12, 0.01), { p: [0, 0, 1.15], c: CS.black });
    P.add('metal', G.cyl(0.05, 0.05, 0.02, 10), { p: [0, 0, 1.225], r: [Math.PI / 2, 0, 0], c: CS.black });
    P.build(barrel);
  }
  bone('mz', barrel, [0, 0, 1.28]);
  return root;
}

export class SpiderRig extends Walker {
  constructor() {
    super('spider', buildSpider, { legDefs: S_LEGS, rest: S_REST, bodyY: S_BY, gait: { stride: 1.1, strideK: 0.25, maxStride: 1.8, duty: 0.58, lift: 0.32, offsets: [0, 0.5, 0.5, 0, 0, 0.5] } });
    const B = this.B;
    this.hitboxes = [
      hb(B.body, 0, 0, -1.04, 0.3, 'rear'),
      hb(B.body, 0, 0.0, 0.35, 0.72, 'body'), hb(B.body, 0, 0.0, -0.4, 0.68, 'body'),
      hb(B.body, 0, 0.0, 0.92, 0.3, 'head'),
      hb(B.tYaw, 0, 0.2, 0, 0.55, 'body'), hb(B.gun, 0, 0, 0.1, 0.28, 'limb'), hb(B.barrel, 0, 0, 0.7, 0.2, 'limb'),
      ...this.legHitboxes(0.18, 0.14),
    ];
    this.muzzles = [B.mz];
    this.eyes = B.eye;
    this.yaw = 0; this.pitch = 0; this.shotT = -1; this.crouch = 0;
    this.deathDuration = 4.6;
  }
  onAttack() { this.shotT = 0; }
  animate(dt, a) {
    const B = this.B, t = this.time;
    const w = this.stepGait(dt, a);
    const stun = a.stunned ? 1 : 0, fl = this.flinchAmt();
    const wind = a.state === 'windup' ? smooth(this.windP) : 0;
    this.crouch = damp(this.crouch, wind, 8, dt);
    let rec = 0;
    if (this.shotT >= 0) {
      this.shotT += dt;
      const gap = this.def.attack.burstGap || 0.3, n = this.def.attack.burst || 1;
      for (let k = 0; k < n; k++) rec = Math.max(rec, kickEnv(this.shotT - k * gap));
      if (this.shotT > n * gap + 1) this.shotT = -1;
    }
    const breathe = Math.sin(t * 1.6) * 0.015;
    const ph = this.gait.p * TAU;
    B.body.position.set(0.03 * w * Math.sin(ph) + (stun ? noise1(t * 20) * 0.03 : 0), S_BY + this.bob() + breathe - this.crouch * 0.14 - fl * 0.05, -rec * 0.08 - fl * 0.04);
    B.body.rotation.set(-rec * 0.05 + this.crouch * 0.05 + fl * 0.08 * this.flinchDir.z + (stun ? noise1(t * 17) * 0.05 : 0),
      0.03 * w * Math.sin(ph),
      0.03 * w * Math.cos(ph) - fl * 0.08 * this.flinchDir.x + (stun ? noise1(t * 23 + 2) * 0.05 : 0));
    this.solveLegs(a);
    // turret tracks the aim; idle scan when no target
    const scan = a.state === 'idle' && !a.aimYaw ? Math.sin(t * 0.5) * 0.6 : 0;
    this.yaw = damp(this.yaw, clamp(a.aimYaw || 0, -Math.PI, Math.PI) + scan, stun ? 0.5 : 4, dt);
    this.pitch = damp(this.pitch, clamp(-(a.aimPitch || 0), -0.55, 0.3), 4, dt);
    B.tYaw.rotation.y = this.yaw + (stun ? noise1(t * 9) * 0.2 : 0);
    B.gun.rotation.x = this.pitch - rec * 0.12 + (stun ? noise1(t * 13) * 0.1 : 0);
    B.barrel.position.z = 0.3 - rec * 0.32;
    this.inst.setGlow(flick(stun, 0.5 + wind * 2.2 + Math.sin(t * 30) * 0.2 * wind + rec * 2.5), 'g_orange');
    this.inst.setGlow(flick(stun, 0.95 + 0.1 * Math.sin(t * 5) + fl), 'g_hot');
    this.inst.setGlow(flick(stun, 1 + wind * 0.5), 'g_red');
  }
  onDie() {
    this.setupFall(1);
    this.smoke = this.fx('smoke', 30); this.embers = this.fx('ember', 70); this.sparks = this.fx('spark', 40);
    this.popped = false;
  }
  deathUpdate(dt, t) {
    const B = this.B;
    const k = this.collapse(dt, t, { low: 0.42, T1: 0.85 });
    B.tYaw.rotation.y += dt * (1 - k) * 2;
    B.gun.rotation.x = damp(B.gun.rotation.x, 0.4, 3, dt);
    if (!this.popped && t > 0.9) {
      this.popped = true;
      this.onStep?.(3, true);
      const fd = this._impulse;
      this.wreck.add(B.tYaw, _v.set(fd.x * 2 + 0.6, 5, fd.z * 2 - 0.5), _w.set(3, 4, 2), 0.35, { bounce: 0.3 });
      this.wreck.add(B.ti1, _v.set(-2.5, 2.5, 1.5), _w.set(4, 1, 6), 0.12);
      this.wreck.add(B.ti4, _v.set(2.2, 2, -1.5), _w.set(2, 3, 5), 0.12);
      emitAt(this, B.body, this.embers, 50, { spread: 4, up: 4, life: 1 }, 0, 0.3, 0);
      emitAt(this, B.body, this.smoke, 12, { spread: 1.2, up: 1.4, life: 2.4, color: [0.22, 0.21, 0.2], jitter: 0.8 }, 0, 0.3, 0);
    }
    if (Math.random() < dt * 14) emitAt(this, B.body, this.sparks, 3, { spread: 1.5, up: 2, life: 0.4, color: [1, 0.8, 0.4] }, 0, 0, -1.05);
    if (t > 1 && t < 3.6 && Math.random() < dt * 8) emitAt(this, B.body, this.smoke, 1, { spread: 0.3, up: 1.3, life: 2, color: [0.18, 0.17, 0.17], jitter: 0.4 }, 0, 0.1, -0.9);
    this.inst.setGlow(t < 0.7 ? (Math.random() < 0.5 ? 0.1 : 1.6) : Math.max(0, 0.6 - t * 0.2), 'g_red');
    this.inst.setGlow(Math.max(0, 1 - t * 0.6), 'g_orange');
    this.inst.setGlow(t < 2 ? (Math.random() < 0.4 ? 0.2 : 1.8) : Math.max(0, 1.5 - (t - 2)), 'g_hot');
    this.inst.setScorch(clamp((t - 0.8) * 0.4, 0, 0.55));
    if (t > 3.6) { this.body.position.y -= dt * 0.9; for (const it of this.wreck.items) it.obj.position.y -= dt * 0.9; }
    if (t > this.deathDuration) this.deathDone = true;
  }
}

// ======================================================================= WIDOW
// Elite spider tank: glossy black, crimson stripes, eight very long legs with knees above the body, huge
// bulbous mine-laying abdomen (belly hatch), triple plasma battery under the face, magenta core at the
// abdomen tip (weak spot 'rear'), magenta hourglass on the belly.
const CW = { black: 0x222328, blackLt: 0x3a3c44, crimson: 0xb81a2a, dark: 0x16171a, steel: 0x44484f, bare: 0x8c9198 };
const W_BY = 1.2;
const W_LEGS = [
  { hip: [0.42, -0.05, 0.72] }, { hip: [-0.42, -0.05, 0.72] },
  { hip: [0.6, -0.05, 0.3] }, { hip: [-0.6, -0.05, 0.3] },
  { hip: [0.62, -0.05, -0.12] }, { hip: [-0.62, -0.05, -0.12] },
  { hip: [0.48, -0.05, -0.5] }, { hip: [-0.48, -0.05, -0.5] },
].map((d) => ({ ...d, L0: 0.14, L1: 1.6, L2: 2.15 }));
const W_REST = [[1.35, 2.0], [-1.35, 2.0], [2.05, 0.85], [-2.05, 0.85], [2.05, -0.55], [-2.05, -0.55], [1.45, -1.75], [-1.45, -1.75]];

function widowFemur(P, d) {
  const L = d.L1;
  P.add('paint', G.cyl(0.12, 0.12, 0.22, 12), { r: [0, 0, Math.PI / 2], c: CW.blackLt });
  P.add('paint', G.taper(0.13, 0.17, L - 0.1, 0.14, 0.2), { p: [0, -L / 2, 0], c: CW.black, flat: true });
  P.add('paint', G.box(0.05, L * 0.6, 0.05, 0.015), { p: [0, -L * 0.5, 0.11], c: CW.crimson });
  P.add('paint', G.sphere(0.12, 12, 8), { p: [0, -L, 0], s: [1.1, 1, 1], c: CW.blackLt });
}
function widowTibia(P, d) {
  const L = d.L2;
  P.add('metal', G.taper(0.11, 0.06, L * 0.75, 0.13, 0.06), { p: [0, -L * 0.37, 0], c: CW.black, flat: true });
  P.add('metal', G.cyl(0.035, 0.018, L * 0.27, 6), { p: [0, -L * 0.86, 0], c: CW.steel });
  for (const f of [0.15, 0.55]) P.add('metal', G.box(0.13, 0.05, 0.15, 0.015), { p: [0, -L * f, 0], c: CW.crimson });
}

function buildWidow() {
  const root = new THREE.Group();
  const body = bone('body', root, [0, W_BY, 0]);
  {
    const P = new Parts(0.8);
    // cephalothorax: faceted armoured dome
    P.add('paint', G.lathe([[0, -0.32], [0.45, -0.3], [0.66, -0.14], [0.7, 0.02], [0.6, 0.18], [0.4, 0.3], [0, 0.34]], 10), { s: [1, 1, 1.25], p: [0, 0, 0.15], c: CW.black, flat: true });
    P.add('paint', G.lathe([[0.48, 0.2], [0.42, 0.28], [0.25, 0.36], [0, 0.38]], 10), { s: [1, 1, 1.25], p: [0, 0, 0.15], c: CW.crimson, flat: true });
    P.add('metal', G.cyl(0.5, 0.55, 0.2, 14), { p: [0, -0.34, 0.1], c: CW.dark });
    for (const d of W_LEGS) P.add('metal', G.sphere(0.15, 10, 8), { p: [d.hip[0], d.hip[1], d.hip[2]], c: CW.dark });
    // face / eye mount
    P.add('paint', G.box(0.5, 0.26, 0.2, 0.06), { p: [0, 0.06, 0.98], r: [-0.3, 0, 0], c: CW.blackLt });
    // pedicel (waist) to the abdomen
    P.add('metal', G.cyl(0.2, 0.26, 0.4, 12), { p: [0, 0.1, -0.62], r: [Math.PI / 2 + 0.35, 0, 0], c: CW.dark });
    P.build(body);
    const E = new Parts(1);
    for (const [x, y, r] of [[0.1, 0.12, 0.06], [-0.1, 0.12, 0.06], [0.2, 0.17, 0.035], [-0.2, 0.17, 0.035], [0.05, 0.22, 0.03], [-0.05, 0.22, 0.03], [0.17, 0.02, 0.03], [-0.17, 0.02, 0.03]]) {
      E.add('g_red', G.sphere(r, 10, 8), { p: [x, y, 1.09 - Math.abs(x) * 0.2 - (y - 0.1) * 0.3] });
    }
    E.build(body);
  }
  bone('eye', body, [0, 0.14, 1.12]);
  buildLegs(body, W_LEGS, widowFemur, widowTibia);
  // abdomen
  const abd = bone('abd', body, [0, 0.12, -0.72]);
  {
    const P = new Parts(0.8);
    P.add('paint', G.sphere(1, 24, 18), { p: [0, 0.45, -1.05], s: [0.95, 0.85, 1.18], c: CW.black });
    // crimson dorsal chevrons + side stripes
    for (let k = 0; k < 4; k++) P.add('paint', G.box(0.5 - k * 0.08, 0.06, 0.16, 0.03), { p: [0, 0.45 + 0.84 - k * 0.04 - k * k * 0.02, -0.6 - k * 0.36], r: [-0.25 - k * 0.25, 0, 0], c: CW.crimson });
    P.pair('paint', () => G.torus(0.86, 0.035, 6, 30, Math.PI * 0.9), { p: [0, 0.45, -1.05], r: [0, Math.PI / 2, Math.PI * 0.55], s: [1, 1, 1], c: CW.crimson });
    // dorsal hourglass (two crimson wedges) - the Widow's read-at-40m marking
    P.add('paint', G.cone(0.34, 0.5, 3), { p: [0, 1.27, -0.82], r: [-Math.PI / 2 - 0.35, 0, 0], s: [1, 1, 0.25], c: CW.crimson });
    P.add('paint', G.cone(0.34, 0.5, 3), { p: [0, 1.18, -1.38], r: [Math.PI / 2 - 0.55, 0, 0], s: [1, 1, 0.25], c: CW.crimson });
    // armour ribs around the abdomen
    for (const [z, sc] of [[-0.45, 0.72], [-1.05, 1.0], [-1.6, 0.75]]) P.add('metal', G.torus(0.92 * sc, 0.04, 6, 28), { p: [0, 0.45, z], s: [1.02, 0.9, 1], c: CW.dark });
    // spinneret cage around the rear core
    P.add('metal', G.torus(0.26, 0.05, 8, 18), { p: [0, 0.38, -2.2], c: CW.steel });
    for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + Math.PI / 4; P.add('metal', G.box(0.05, 0.05, 0.36, 0.01), { p: [Math.cos(a) * 0.24, 0.38 + Math.sin(a) * 0.24, -2.32], c: CW.steel }); }
    // belly mine hatch frame
    P.add('metal', G.box(0.7, 0.1, 0.75, 0.04), { p: [0, -0.33, -1.25], c: CW.dark });
    P.build(abd);
    const E = new Parts(1);
    E.add('g_white', G.sphere(0.2, 14, 10), { p: [0, 0.38, -2.24] });
    // hourglass on the belly (two triangles) + flank vents
    E.add('g_white', G.cone(0.16, 0.26, 3), { p: [0, -0.33, -0.65], r: [Math.PI / 2, 0, 0], s: [1, 1, 0.15] });
    E.add('g_white', G.cone(0.16, 0.26, 3), { p: [0, -0.33, -0.95], r: [-Math.PI / 2, 0, 0], s: [1, 1, 0.15] });
    for (const s of [1, -1]) for (let k = 0; k < 3; k++) E.add('g_white', G.box(0.02, 0.05, 0.3, 0.01), { p: [s * 0.9, 0.5 - k * 0.12, -1.05], r: [0, 0, s * 0.15] });
    buildXGlow(E, abd, 'magenta');
  }
  const hatch = bone('hatch', abd, [0, -0.38, -0.9]);
  { const P = new Parts(1); P.add('paint', G.box(0.6, 0.05, 0.66, 0.02), { p: [0, 0, -0.33], c: CW.blackLt }); P.add('paint', G.box(0.62, 0.052, 0.08, 0.01), { p: [0, 0, -0.62], c: CW.crimson }); P.build(hatch); }
  const mine = bone('mine', abd, [0, -0.2, -1.25]);
  {
    const P = new Parts(2);
    P.add('metal', G.cyl(0.2, 0.24, 0.12, 14), { c: CW.steel });
    P.add('metal', G.cyl(0.12, 0.12, 0.05, 10), { p: [0, 0.08, 0], c: CW.dark });
    P.build(mine);
    const E = new Parts(1); E.add('g_red', G.sphere(0.04, 8, 6), { p: [0, 0.11, 0] }); E.build(mine);
  }
  // triple plasma battery (under the face)
  const bat = bone('bat', body, [0, -0.12, 0.85]);
  { const P = new Parts(1.5); P.add('metal', G.cyl(0.22, 0.26, 0.2, 14), { c: CW.dark }); P.build(bat); }
  const batP = bone('batP', bat, [0, -0.12, 0.05]);
  {
    const P = new Parts(1.5);
    P.add('metal', G.cyl(0.25, 0.25, 0.46, 3), { p: [0, 0, 0.12], r: [Math.PI / 2, 0, Math.PI], c: CW.blackLt });
    P.add('metal', G.torus(0.25, 0.04, 6, 3), { p: [0, 0, 0.36], r: [0, 0, Math.PI / 2], c: CW.crimson });
    P.build(batP);
    const E = new Parts(1);
    for (let k = 0; k < 3; k++) { const a = Math.PI / 2 + (k / 3) * TAU; E.add('g_white', G.torus(0.075, 0.018, 4, 12), { p: [Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.4] }); }
    buildXGlow(E, batP, 'magenta');
  }
  for (let k = 0; k < 3; k++) {
    const a = Math.PI / 2 + (k / 3) * TAU;
    const b = bone('brl' + k, batP, [Math.cos(a) * 0.13, Math.sin(a) * 0.13, 0.3]);
    const P = new Parts(2);
    P.add('metal', G.cyl(0.05, 0.06, 0.7, 10), { p: [0, 0, 0.35], r: [Math.PI / 2, 0, 0], c: CW.dark });
    P.add('metal', G.cyl(0.075, 0.075, 0.12, 10), { p: [0, 0, 0.66], r: [Math.PI / 2, 0, 0], c: CW.steel });
    P.build(b);
  }
  bone('mz', batP, [0, 0.13, 1.05]);
  return root;
}

export class WidowRig extends Walker {
  constructor() {
    super('widow', buildWidow, { legDefs: W_LEGS, rest: W_REST, bodyY: W_BY, gait: { stride: 1.2, strideK: 0.25, maxStride: 2.0, duty: 0.62, lift: 0.4, offsets: [0, 0.5, 0.5, 0, 0, 0.5, 0.5, 0] } });
    const B = this.B;
    this.hitboxes = [
      hb(B.abd, 0, 0.38, -2.22, 0.3, 'rear'),
      hb(B.abd, 0, 0.45, -0.95, 0.95, 'body'), hb(B.abd, 0, 0.42, -1.7, 0.6, 'body'),
      hb(B.body, 0, 0, 0.2, 0.75, 'body'),
      hb(B.body, 0, 0.1, 0.95, 0.3, 'head'),
      hb(B.batP, 0, 0, 0.45, 0.28, 'limb'),
      ...this.legHitboxes(0.2, 0.15),
    ];
    this.muzzles = [B.mz];
    this.eyes = B.eye;
    this.yaw = 0; this.pitch = 0; this.shotT = -1; this.crouch = 0;
    this.sumT = -1; this.hatchO = 0;
    this.deathDuration = 5.2;
  }
  onAttack() { this.shotT = 0; }
  summon() { this.sumT = 0; }
  animate(dt, a) {
    const B = this.B, t = this.time;
    qaSummon(this, dt);
    const w = this.stepGait(dt, a);
    const stun = a.stunned ? 1 : 0, fl = this.flinchAmt();
    const wind = a.state === 'windup' ? smooth(this.windP) : 0;
    this.crouch = damp(this.crouch, wind, 7, dt);
    // battery: three barrels fire in sequence; muzzles[0] hops to the firing barrel
    const gap = this.def.attack.burstGap || 0.25, n = this.def.attack.burst || 3;
    let fire = 0;
    if (this.shotT >= 0) {
      this.shotT += dt;
      for (let k = 0; k < 3; k++) {
        const e = k < n ? kickEnv(this.shotT - k * gap) : 0;
        B['brl' + k].position.z = 0.3 - e * 0.25;
        fire = Math.max(fire, e);
      }
      const cur = clamp(Math.floor((this.shotT + 0.02) / gap), 0, 2);
      const ang = Math.PI / 2 + (cur / 3) * TAU;
      B.mz.position.set(Math.cos(ang) * 0.13, Math.sin(ang) * 0.13, 1.05);
      if (this.shotT > n * gap + 1) this.shotT = -1;
    } else {
      // next shot leaves the top barrel
      B.mz.position.set(0, 0.13, 1.05);
    }
    const ph = this.gait.p * TAU;
    B.body.position.set(0.03 * w * Math.sin(ph), W_BY + this.bob() * 1.2 + Math.sin(t * 1.3) * 0.02 - this.crouch * 0.18 - fl * 0.06, -fire * 0.05);
    B.body.rotation.set(this.crouch * 0.1 - fire * 0.04 + fl * 0.06 * this.flinchDir.z + (stun ? noise1(t * 15) * 0.05 : 0), 0.025 * w * Math.sin(ph), 0.025 * w * Math.cos(ph) - fl * 0.06 * this.flinchDir.x + (stun ? noise1(t * 21) * 0.05 : 0));
    // abdomen sways / pulses, lifts while aiming (counterweight)
    B.abd.rotation.set(-0.12 + Math.sin(t * 1.1) * 0.03 - this.crouch * 0.18 + w * 0.04 * Math.sin(ph * 2) + (stun ? noise1(t * 11) * 0.12 : 0), Math.sin(ph) * 0.06 * w + Math.sin(t * 0.5) * 0.04, 0);
    const pul = 1 + Math.sin(t * 2.4) * 0.012;
    B.abd.scale.set(pul, pul, 1);
    this.solveLegs(a);
    this.yaw = damp(this.yaw, clamp(a.aimYaw || 0, -0.9, 0.9), 4, dt);
    this.pitch = damp(this.pitch, clamp(-(a.aimPitch || 0), -0.6, 0.45), 4, dt);
    B.bat.rotation.y = this.yaw;
    B.batP.rotation.x = this.pitch - fire * 0.08;
    B.batP.rotation.z += dt * (wind * 6 + (stun ? 3 : 0));
    if (!wind && this.shotT < 0) B.batP.rotation.z = damp(B.batP.rotation.z, Math.round(B.batP.rotation.z / (TAU / 3)) * (TAU / 3), 6, dt);
    // mine drop: hatch opens, two mines fall one after the other
    let open = 0;
    B.mine.visible = true;
    if (this.sumT >= 0) {
      this.sumT += dt;
      const s = this.sumT;
      open = s < 2.0 ? 1 : 0;
      const cnt = this.def.summon?.count || 2;
      const k = Math.min(cnt - 1, Math.floor(Math.max(0, s - 0.45) / 0.6));
      const u = s - 0.45 - k * 0.6;
      if (u >= 0 && u < 0.55) { const fall = 4.9 * u * u; B.mine.position.set(0, -0.2 - fall * 0.6 - u * 0.2, -1.25); B.mine.rotation.x = u * 4; B.mine.visible = this.localPos(B.mine, _v).y > 0.05; }
      else { B.mine.position.set(0, -0.2, -1.25); B.mine.rotation.x = 0; B.mine.visible = s > 0.45 + cnt * 0.6 + 0.4; }
      if (s > 3) this.sumT = -1;
    } else { B.mine.position.set(0, -0.2, -1.25); B.mine.rotation.x = 0; }
    this.hatchO = damp(this.hatchO, open, open ? 9 : 4, dt);
    B.hatch.rotation.x = this.hatchO * 1.5;
    this.inst.setGlow(flick(stun, 0.7 + wind * 2 + fire * 2.5 + Math.sin(t * 2.4) * 0.15), 'g_magenta');
    this.inst.setGlow(flick(stun, 1 + wind * 0.4), 'g_red');
  }
  onDie() {
    this.setupFall(1.3);
    this.smoke = this.fx('smoke', 40); this.embers = this.fx('ember', 90); this.sparks = this.fx('spark', 50); this.fire = this.fx('fire', 20);
    this.popped = false;
  }
  deathUpdate(dt, t) {
    const B = this.B;
    const k = this.collapse(dt, t, { low: 0.5, T1: 1.0, tilt: 0.15 });
    B.abd.rotation.x = damp(B.abd.rotation.x, 0.25 * k, 3, dt);
    B.batP.rotation.x = damp(B.batP.rotation.x, 0.5, 3, dt);
    if (!this.popped && t > 1.05) {
      this.popped = true;
      this.onStep?.(3, true);
      const fd = this._impulse;
      this.wreck.add(B.bat, _v.set(fd.x * 1.5, 3.5, fd.z * 1.5 + 2), _w.set(5, 2, 3), 0.3);
      this.wreck.add(B.ti2, _v.set(3, 3, 1), _w.set(3, 1, 7), 0.12);
      this.wreck.add(B.ti7, _v.set(-2.6, 2.5, -2), _w.set(2, 3, 6), 0.12);
      this.wreck.add(B.hatch, _v.set(0.5, 1.5, -2), _w.set(6, 1, 2), 0.05);
      emitAt(this, B.abd, this.fire, 10, { spread: 1.5, up: 1.5, life: 0.8, color: [1, 0.3, 0.4], jitter: 0.8 }, 0, 0.4, -1.0);
      emitAt(this, B.abd, this.embers, 70, { spread: 5, up: 5, life: 1.1, color: [1, 0.4, 0.5] }, 0, 0.4, -1.0);
      emitAt(this, B.body, this.smoke, 14, { spread: 1.5, up: 1.5, life: 2.6, color: [0.2, 0.19, 0.19], jitter: 1 }, 0, 0.3, 0);
    }
    if (Math.random() < dt * 14) emitAt(this, B.abd, this.sparks, 3, { spread: 1.5, up: 2, life: 0.4, color: [1, 0.5, 0.7] }, 0, 0.38, -2.25);
    if (t > 1.1 && t < 4.2 && Math.random() < dt * 9) emitAt(this, B.abd, this.smoke, 1, { spread: 0.3, up: 1.4, life: 2.2, color: [0.17, 0.16, 0.17], jitter: 0.6 }, 0, 0.8, -1);
    this.inst.setGlow(t < 0.8 ? (Math.random() < 0.5 ? 0.1 : 1.6) : Math.max(0, 0.6 - t * 0.2), 'g_red');
    this.inst.setGlow(t < 2.2 ? (Math.random() < 0.4 ? 0.2 : 1.8) : Math.max(0, 1.2 - (t - 2.2)), 'g_magenta');
    this.inst.setScorch(clamp((t - 1) * 0.35, 0, 0.5));
    if (t > 4.2) { this.body.position.y -= dt * 0.9; for (const it of this.wreck.items) it.obj.position.y -= dt * 0.9; }
    if (t > this.deathDuration) this.deathDone = true;
  }
}

// ======================================================================= CARRIER "Hive Carrier"
// Six-legged hangar beetle: bottle-green elytra carapace that splits open (hangar doors), bronze trim, amber-lit
// hangar with a rack of Gnats that rises and launches on summon(); pincer head for melee; core = open hangar.
const CC = { green: 0x4a7a5a, greenLt: 0x689a76, bronze: 0xb0883e, dark: 0x1f2422, steel: 0x4a5250, bare: 0x9aa098, tan: 0xb49a62 };
const C_BY = 1.14;
const C_LEGS = [
  { hip: [0.72, -0.22, 0.75] }, { hip: [-0.72, -0.22, 0.75] },
  { hip: [0.8, -0.22, 0.0] }, { hip: [-0.8, -0.22, 0.0] },
  { hip: [0.72, -0.22, -0.75] }, { hip: [-0.72, -0.22, -0.75] },
].map((d) => ({ ...d, L0: 0.1, L1: 0.85, L2: 1.12 }));
const C_REST = [[1.4, 1.35], [-1.4, 1.35], [1.62, 0.05], [-1.62, 0.05], [1.45, -1.3], [-1.45, -1.3]];
const ELY = { x: 0.92, y: 1.12, z: 1.5 }; // elytra half-shell radii (both halves form an ellipsoid dome)

function carrierFemur(P, d) {
  const L = d.L1;
  P.add('paint', G.cyl(0.11, 0.11, 0.22, 12), { r: [0, 0, Math.PI / 2], c: CC.dark });
  P.add('paint', G.taper(0.15, 0.2, L - 0.08, 0.16, 0.24), { p: [0, -L / 2, 0], c: CC.green, flat: true });
  P.add('paint', G.box(0.06, L * 0.5, 0.06, 0.02), { p: [0, -L / 2, 0.12], c: CC.bronze });
  P.add('paint', G.cyl(0.1, 0.1, 0.24, 12), { p: [0, -L, 0], r: [0, 0, Math.PI / 2], c: CC.dark });
}
function carrierTibia(P, d) {
  const L = d.L2;
  P.add('metal', G.taper(0.12, 0.07, L * 0.78, 0.15, 0.08), { p: [0, -L * 0.39, 0], c: CC.steel, flat: true });
  // serrated inner edge (beetle spurs)
  for (let k = 0; k < 3; k++) P.add('metal', G.cone(0.025, 0.09, 5), { p: [0, -L * (0.25 + k * 0.17), -0.08], r: [-2.2, 0, 0], c: CC.bare });
  P.add('metal', G.box(0.13, 0.2, 0.16, 0.04), { p: [0, -L + 0.12, 0.01], c: CC.dark });
}

function elytra(s) {
  // half dome (x side s) with the inner surface; geometry centred on the body axis, hinge offset applied by caller
  const phiStart = s > 0 ? Math.PI / 2 : -Math.PI / 2;
  const outer = G.sphere(1, 18, 10, phiStart, Math.PI, 0, Math.PI / 2);
  const inner = inward(G.sphere(0.96, 18, 10, phiStart, Math.PI, 0, Math.PI / 2));
  return { outer, inner };
}

function buildCarrier() {
  const root = new THREE.Group();
  const body = bone('body', root, [0, C_BY, 0]);
  {
    const P = new Parts(0.8);
    // lower hull / hangar tub
    P.add('paint', G.box(1.7, 0.42, 2.7, 0.14), { p: [0, -0.06, -0.05], c: CC.green });
    P.add('metal', G.box(1.4, 0.22, 2.4, 0.08), { p: [0, -0.34, -0.05], c: CC.dark });
    P.pair('paint', () => G.box(0.08, 0.08, 2.76, 0.03), { p: [0.84, 0.16, -0.05], c: CC.bronze });
    for (const z of [1.3, -1.4]) P.add('paint', G.box(1.76, 0.08, 0.08, 0.03), { p: [0, 0.16, z], c: CC.bronze });
    for (const d of C_LEGS) P.add('metal', G.sphere(0.16, 10, 8), { p: [d.hip[0], d.hip[1], d.hip[2]], c: CC.dark });
    // hangar interior: walls, cradles, launch rails
    P.add('metal', G.box(1.5, 0.06, 2.5, 0.02), { p: [0, 0.12, -0.05], c: CC.dark });
    for (const x of [-0.42, 0, 0.42]) P.add('metal', G.box(0.06, 0.1, 2.2, 0.01), { p: [x, 0.19, -0.05], c: CC.steel });
    // rear exhaust + tail spike
    P.add('metal', G.box(1.0, 0.3, 0.2, 0.06), { p: [0, -0.1, -1.45], c: CC.dark });
    P.pair('metal', () => G.cyl(0.08, 0.1, 0.2, 10), { p: [0.3, -0.1, -1.55], r: [Math.PI / 2, 0, 0], c: CC.steel });
    P.add('hazard', G.box(1.72, 0.1, 0.1, 0.02), { p: [0, 0.0, 1.32], c: 0xffffff, uvMul: [6, 1] });
    P.decal(2, 0.36, 0.36, { p: [0.856, -0.06, -0.4], r: [0, Math.PI / 2, 0] });
    P.decal(13, 0.36, 0.36, { p: [-0.856, -0.06, -0.4], r: [0, -Math.PI / 2, 0] });
    P.build(body);
    const E = new Parts(1);
    E.add('g_amber', G.box(1.3, 0.02, 2.2, 0.005), { p: [0, 0.155, -0.05] });
    E.pair('g_amber', () => G.box(0.04, 0.06, 0.6, 0.01), { p: [0.66, 0.2, 0.6] });
    E.pair('g_amber', () => G.box(0.04, 0.06, 0.6, 0.01), { p: [0.66, 0.2, -0.7] });
    E.build(body);
  }
  buildLegs(body, C_LEGS, carrierFemur, carrierTibia);
  // elytra hangar doors (hinged along the outer lower edge)
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const door = bone('door' + n, body, [s * ELY.x, 0.18, -0.05]);
    const P = new Parts(0.8);
    const { outer, inner } = elytra(s);
    P.add('paint', outer, { p: [-s * ELY.x, 0, 0], s: [ELY.x, ELY.y, ELY.z], c: CC.green });
    P.add('metal', inner, { p: [-s * ELY.x, 0, 0], s: [ELY.x, ELY.y, ELY.z], c: CC.dark });
    // seam ridge, bronze trim and armour ribs
    P.add('paint', G.torus(1, 0.045, 6, 24, Math.PI), { p: [-s * (ELY.x - 0.03), 0, 0], s: [ELY.z + 0.01, ELY.y + 0.01, 1], r: [0, Math.PI / 2, 0], c: CC.bronze });
    for (const z of [-0.8, 0, 0.8]) {
      const zz = z / ELY.z, rr = Math.sqrt(1 - zz * zz);
      P.add('paint', G.torus(1, 0.025, 5, 20, Math.PI / 2), { p: [-s * ELY.x, 0, z], s: [s * (ELY.x * rr + 0.01), ELY.y * rr + 0.01, 1], c: CC.greenLt });
    }
    P.add('paint', G.box(0.1, 0.1, 2.2, 0.04), { p: [-s * 0.03, 0.03, 0], c: CC.bronze });
    P.build(door);
  }
  // gnat rack (elevator) + launching swarm
  const rack = bone('rack', body, [0, 0.2, -0.05]);
  { const P = new Parts(1); P.add('metal', G.box(1.2, 0.05, 1.6, 0.02), { c: CC.steel }); for (const x of [-0.4, 0, 0.4]) P.add('metal', G.cyl(0.03, 0.03, 0.2, 6), { p: [x, 0.1, -0.3], c: CC.bare }); P.build(rack); }
  const swarm = bone('swarm', rack, [0, 0.24, -0.3]);
  {
    const P = new Parts(3);
    for (const [x, z] of [[-0.4, 0.15], [0, -0.1], [0.4, 0.15]]) {
      P.add('paint', G.sphere(0.075, 10, 8), { p: [x, 0, z], s: [1, 0.8, 1.3], c: CC.tan });
      for (const a of [0.785, 2.356, 3.927, 5.498]) P.add('paint', G.box(0.02, 0.015, 0.16, 0.005), { p: [x + Math.sin(a) * 0.08, 0.02, z + Math.cos(a) * 0.08], r: [0, a, 0], c: CC.dark });
    }
    P.build(swarm);
    const E = new Parts(1);
    for (const [x, z] of [[-0.4, 0.15], [0, -0.1], [0.4, 0.15]]) E.add('g_white', G.sphere(0.025, 6, 4), { p: [x, 0, z + 0.09] });
    buildXGlow(E, swarm, 'yellow');
  }
  // head with pincers
  const head = bone('head', body, [0, -0.02, 1.3]);
  {
    const P = new Parts(1);
    P.add('paint', G.lathe([[0, -0.25], [0.38, -0.22], [0.5, -0.05], [0.46, 0.12], [0.3, 0.25], [0, 0.28]], 10), { p: [0, 0, 0.18], s: [1, 1, 0.75], c: CC.green, flat: true });
    P.add('paint', G.box(0.7, 0.1, 0.4, 0.04), { p: [0, 0.2, 0.1], r: [-0.25, 0, 0], c: CC.bronze });
    P.add('metal', G.box(0.5, 0.2, 0.14, 0.05), { p: [0, 0.02, 0.5], r: [-0.2, 0, 0], c: CC.dark });
    // antennae
    for (const s of [1, -1]) P.add('metal', G.tube([[s * 0.15, 0.2, 0.35], [s * 0.3, 0.6, 0.6], [s * 0.45, 0.95, 0.55], [s * 0.55, 1.1, 0.35]], 0.018, 12, 5), { c: CC.bare });
    P.build(head);
    const E = new Parts(1);
    for (const [x, y, r] of [[0.13, 0.04, 0.05], [-0.13, 0.04, 0.05], [0.28, 0.08, 0.035], [-0.28, 0.08, 0.035]]) E.add('g_red', G.sphere(r, 10, 8), { p: [x, y, 0.56 - Math.abs(x) * 0.25] });
    E.build(head);
  }
  bone('eye', head, [0, 0.05, 0.6]);
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const m = bone('mand' + n, head, [s * 0.28, -0.14, 0.42]);
    const P = new Parts(1.5);
    P.add('metal', G.cyl(0.07, 0.07, 0.12, 10), { c: CC.dark });
    P.add('metal', G.extrude([[0, 0], [0.12, 0.3], [0.05, 0.62], [-0.12, 0.72], [-0.05, 0.58], [-0.04, 0.3], [-0.1, 0.05]], 0.1, 0.02), { r: [Math.PI / 2, 0, 0], s: [s, 1, 1], c: CC.steel });
    P.add('metal', G.cone(0.03, 0.08, 5), { p: [-s * 0.05, 0, 0.4], r: [0, 0, s * Math.PI / 2], c: CC.bare });
    P.build(m);
  }
  return root;
}

export class CarrierRig extends Walker {
  constructor() {
    super('carrier', buildCarrier, { legDefs: C_LEGS, rest: C_REST, bodyY: C_BY, gait: { stride: 1.0, strideK: 0.3, maxStride: 1.7, duty: 0.6, lift: 0.28, offsets: [0, 0.5, 0.5, 0, 0, 0.5] } });
    const B = this.B;
    this.core = hb(B.body, 0, 0.25, -0.15, 0.55, 'core');
    this.hitboxes = [
      this.core,
      hb(B.body, 0.42, -0.1, 0.7, 0.56, 'body'), hb(B.body, 0.42, -0.1, -0.75, 0.56, 'body'),
      hb(B.body, -0.42, -0.1, 0.7, 0.56, 'body'), hb(B.body, -0.42, -0.1, -0.75, 0.56, 'body'),
      ...[1, -1].flatMap((s) => { const d = s > 0 ? B.doorL : B.doorR; return [hb(d, -s * 0.42, 0.45, 0.9, 0.58, 'body'), hb(d, -s * 0.42, 0.55, 0, 0.66, 'body'), hb(d, -s * 0.42, 0.45, -0.9, 0.58, 'body')]; }),
      hb(B.mandL, -0.05, 0, 0.38, 0.2, 'limb'), hb(B.mandR, 0.05, 0, 0.38, 0.2, 'limb'),
      hb(B.head, 0, 0.02, 0.3, 0.34, 'head'),
      ...this.legHitboxes(0.17, 0.14),
    ];
    this.muzzles = [bone('mz', B.head, [0, -0.12, 1.0])];
    this.eyes = B.eye;
    this.sumT = -1; this.open = 0; this.lift = 0; this.atkT = -1; this.look = 0;
    this.deathDuration = 4.8;
  }
  summon() { this.sumT = 0; }
  onAttack() { this.atkT = 0; }
  animate(dt, a) {
    const B = this.B, t = this.time;
    qaSummon(this, dt);
    const w = this.stepGait(dt, a);
    const stun = a.stunned ? 1 : 0, fl = this.flinchAmt();
    const wind = a.state === 'windup' ? smooth(this.windP) : 0;
    // melee: pincer lunge
    let lunge = 0;
    if (this.atkT >= 0) { this.atkT += dt; const u = this.atkT; lunge = u < 0.1 ? easeOut(u / 0.1) : Math.max(0, 1 - (u - 0.1) / 0.45); if (u > 0.6) this.atkT = -1; }
    const ph = this.gait.p * TAU;
    B.body.position.set(0.03 * w * Math.sin(ph), C_BY + this.bob() + Math.sin(t * 1.4) * 0.015 - wind * 0.1 - fl * 0.05, wind * -0.08 + lunge * 0.18);
    B.body.rotation.set(wind * 0.08 - lunge * 0.1 + fl * 0.06 * this.flinchDir.z + (stun ? noise1(t * 15) * 0.04 : 0), 0.03 * w * Math.sin(ph), 0.03 * w * Math.cos(ph) - fl * 0.06 * this.flinchDir.x);
    this.solveLegs(a);
    this.look = damp(this.look, clamp(a.aimYaw || 0, -0.6, 0.6) + (a.state === 'idle' ? Math.sin(t * 0.6) * 0.25 : 0), 4, dt);
    B.head.rotation.set(-wind * 0.25 + lunge * 0.35 + (stun ? noise1(t * 19) * 0.2 : 0), this.look, (stun ? noise1(t * 13) * 0.15 : 0));
    B.head.position.z = 1.3 + lunge * 0.3 - wind * 0.08;
    const gape = 0.12 + Math.sin(t * 2.3) * 0.06 * (1 - wind) + wind * 0.55 - lunge * 0.55 + (stun ? noise1(t * 25) * 0.2 : 0);
    B.mandL.rotation.y = gape; B.mandR.rotation.y = -gape;
    // hangar: doors open -> rack rises -> gnats launch -> doors close
    let openT = 0, liftT = 0;
    B.swarm.visible = true;
    if (this.sumT >= 0) {
      this.sumT += dt;
      const s = this.sumT;
      openT = s < 2.8 ? 1 : 0;
      liftT = s > 0.35 && s < 2.4 ? 1 : 0;
      const u = (s - 1.0) / 0.5;
      if (u > 0 && u < 1) { B.swarm.position.y = 0.24 + easeIn(u) * 3.2; B.swarm.scale.setScalar(1 - u * 0.6); B.swarm.rotation.y = u * 3; }
      else if (u >= 1) { B.swarm.visible = s > 3.8; B.swarm.position.y = 0.24; B.swarm.scale.setScalar(1); B.swarm.rotation.y = 0; }
      if (s > 4) this.sumT = -1;
    }
    this.open = damp(this.open, openT, openT ? 4 : 2.5, dt);
    this.lift = damp(this.lift, liftT, 5, dt);
    const o = smooth(this.open);
    B.doorL.rotation.z = -o * 1.75 + Math.sin(t * 9) * 0.01 * o; B.doorR.rotation.z = o * 1.75 - Math.sin(t * 9 + 1) * 0.01 * o;
    B.doorL.rotation.y = B.doorR.rotation.y = 0;
    B.rack.position.y = 0.2 + this.lift * 0.42;
    // weak spot: the core sphere sits low (covered by the elytra spheres) until the hangar is open
    this.core.offset.y = 0.25 + o * 0.45; this.core.radius = 0.55 + o * 0.15;
    this.inst.setGlow(flick(stun, 0.45 + o * 1.6 + Math.sin(t * 3) * 0.1), 'g_amber');
    this.inst.setGlow(flick(stun, 1 + wind * 0.8), 'g_red');
    this.inst.setGlow(flick(stun, 0.4 + o * 1.2), 'g_yellow');
  }
  onDie() {
    this.setupFall(1);
    this.smoke = this.fx('smoke', 34); this.embers = this.fx('ember', 70); this.fire = this.fx('fire', 16);
    this.popped = false;
  }
  deathUpdate(dt, t) {
    const B = this.B;
    const k = this.collapse(dt, t, { low: 0.45, T1: 0.9 });
    // hangar bursts open, one door blown off
    B.doorR.rotation.z = damp(B.doorR.rotation.z, 0.9 * k, 4, dt);
    B.head.rotation.x = damp(B.head.rotation.x, 0.45, 3, dt);
    B.mandL.rotation.y = damp(B.mandL.rotation.y, 0.5, 4, dt); B.mandR.rotation.y = damp(B.mandR.rotation.y, -0.5, 4, dt);
    if (!this.popped && t > 0.95) {
      this.popped = true;
      this.onStep?.(3, true);
      const fd = this._impulse;
      this.wreck.add(B.doorL, _v.set(fd.x * 1.5 + 2.5, 4.5, fd.z * 1.5), _w.set(2, 1, 4), 0.25, { bounce: 0.25 });
      this.wreck.add(B.ti0, _v.set(2, 2.5, 2), _w.set(4, 1, 6), 0.1);
      this.wreck.add(B.ti5, _v.set(-2, 2, -2), _w.set(2, 3, 5), 0.1);
      emitAt(this, B.body, this.fire, 10, { spread: 1.2, up: 2, life: 0.8, color: [1, 0.55, 0.15], jitter: 0.6 }, 0, 0.5, 0);
      emitAt(this, B.body, this.embers, 60, { spread: 4, up: 5, life: 1.1 }, 0, 0.5, 0);
      emitAt(this, B.body, this.smoke, 12, { spread: 1.2, up: 1.6, life: 2.6, color: [0.22, 0.21, 0.2], jitter: 0.8 }, 0, 0.5, 0);
    }
    if (t > 1 && t < 4 && Math.random() < dt * 10) emitAt(this, B.body, this.smoke, 1, { spread: 0.3, up: 1.5, life: 2.2, color: [0.18, 0.17, 0.16], jitter: 0.6 }, 0, 0.4, -0.2);
    if (t > 1 && t < 3 && Math.random() < dt * 8) emitAt(this, B.body, this.fire, 1, { spread: 0.3, up: 1.2, life: 0.6, color: [1, 0.5, 0.15], jitter: 0.5 }, 0, 0.3, -0.2);
    this.inst.setGlow(t < 0.7 ? (Math.random() < 0.5 ? 0.1 : 1.5) : Math.max(0, 0.6 - t * 0.2), 'g_red');
    this.inst.setGlow(t < 2 ? (Math.random() < 0.4 ? 0.3 : 2) : Math.max(0, 1.2 - (t - 2)), 'g_amber');
    this.inst.setGlow(0, 'g_yellow');
    this.inst.setScorch(clamp((t - 0.8) * 0.4, 0, 0.55));
    if (t > 3.8) { this.body.position.y -= dt * 0.9; for (const it of this.wreck.items) it.obj.position.y -= dt * 0.9; }
    if (t > this.deathDuration) this.deathDone = true;
  }
}
