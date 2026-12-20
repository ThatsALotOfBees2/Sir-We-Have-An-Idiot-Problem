// Movers family, crawlers: gecko "Wallcrawler" (six-legged wall lizard), mole "Sapper Mole" (armoured drill
// digger), tunneler (segmented drill worm with an exposed reactor core).
import * as THREE from 'three';
import { G, Parts, bone, Gait, ik2, hb, clamp, lerp, smooth, damp, easeIn, easeOut, noise1, bump, fract, TAU } from '../heavyKit.js';
import { MoverRig, LegSet, bakeGeo, Env, MParts } from './movers_kit.js';

const PI = Math.PI;
const LR = ['L', 'R'];
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _q = new THREE.Quaternion();

// ============================================================================ GECKO (Wallcrawler)
// Long flat six-legged lizard: overlapping dorsal scutes, wedge head with a twin-barrel gun pod on top, two-part
// tail ending in a sensor whip. Legs splay wide with high knees (instanced: 2 draws for all 12 segments).
// Sand-teal camo with bone-white scutes.
const CK = { teal: 0x356a5e, tealDk: 0x23463f, bone: 0xc2b99a, steel: 0x4a5058, dark: 0x24272b, bare: 0x9aa0a6, black: 0x141516 };
const GK = { bodyY: 0.36, L1: 0.34, L2: 0.42 };
const G_HIPS = [[0.17, 0.2], [0.19, 0.0], [0.17, -0.2]];          // x, z (body-local), mirrored for the right side
const G_FEET = [[0.54, 0.44], [0.6, 0.03], [0.52, -0.42]];        // rest foot x, z (rig space)
let GECKO_LEG = null;
function geckoLegGeo() {
  if (GECKO_LEG) return GECKO_LEG;
  GECKO_LEG = {
    up: bakeGeo((P) => {
      P.add('metal', G.sphere(0.055, 10, 8), { c: CK.dark });
      P.add('metal', G.taper(0.05, 0.08, GK.L1 - 0.04, 0.06, 0.09), { p: [0, GK.L1 / 2, 0], c: CK.teal, flat: true });
      P.add('metal', G.box(0.03, GK.L1 * 0.6, 0.03, 0.008), { p: [0, GK.L1 / 2, 0.05], c: CK.bone });
      P.add('metal', G.cyl(0.045, 0.045, 0.1, 10), { p: [0, GK.L1, 0], r: [0, 0, PI / 2], c: CK.steel });
    }),
    lo: bakeGeo((P) => {
      P.add('metal', G.taper(0.035, 0.05, GK.L2 - 0.06, 0.04, 0.06), { p: [0, GK.L2 / 2 - 0.02, 0], c: CK.tealDk, flat: true });
      P.add('metal', G.cyl(0.012, 0.012, GK.L2 * 0.7, 5), { p: [0.03, GK.L2 * 0.45, -0.02], c: CK.bare });
      // splayed gripper toes at the foot
      for (let k = -1; k <= 1; k++) P.add('metal', G.box(0.02, 0.1, 0.02, 0.005), { p: [k * 0.03, GK.L2 + 0.02, 0.02], r: [0.5, 0, k * 0.6], c: CK.dark });
      P.add('metal', G.sphere(0.035, 8, 6), { p: [0, GK.L2 - 0.01, 0], c: CK.steel });
    }),
  };
  return GECKO_LEG;
}

function buildGecko() {
  const root = new THREE.Group();
  const body = bone('body', root, [0, GK.bodyY, 0]);
  {
    const P = new Parts(1.2);
    P.add('metal', G.box(0.34, 0.12, 0.7, 0.04), { p: [0, -0.02, 0], c: CK.dark });
    // dorsal scutes: overlapping arched plates
    for (let i = 0; i < 4; i++) {
      const z = 0.26 - i * 0.18;
      P.add('paint', G.sphere(0.24, 14, 6, 0, TAU, 0, PI / 2), { p: [0, 0.02, z], s: [1, 0.34, 0.5], c: i % 2 ? CK.teal : CK.tealDk });
      P.add('paint', G.box(0.06, 0.05, 0.12, 0.02), { p: [0, 0.1, z - 0.02], c: CK.bone });
    }
    // hip housings
    for (const [x, z] of G_HIPS) P.pair('metal', () => G.cyl(0.07, 0.07, 0.1, 10), { p: [x, -0.02, z], r: [0, 0, PI / 2], c: CK.steel });
    P.pair('paint', () => G.box(0.06, 0.06, 0.6, 0.02), { p: [0.17, 0.03, 0], c: CK.bone });
    P.add('metal', G.box(0.2, 0.06, 0.5, 0.02), { p: [0, -0.09, 0], c: CK.black });
    P.add('paint', G.box(0.2, 0.02, 0.06, 0.005), { p: [0, 0.095, -0.4], c: 0xc9a21c });
    P.build(body);
  }
  const head = bone('head', body, [0, 0.0, 0.36]);
  {
    const P = new MParts(1.5, 'paint');
    P.add('paint', G.taper(0.14, 0.28, 0.32, 0.08, 0.14), { p: [0, 0.0, 0.13], r: [PI / 2, 0, 0], c: CK.teal, flat: true });
    P.add('paint', G.box(0.2, 0.04, 0.16, 0.015), { p: [0, 0.075, 0.08], c: CK.bone });
    P.add('metal', G.box(0.16, 0.05, 0.26, 0.015), { p: [0, -0.07, 0.12], c: CK.dark });
    P.add('metal', G.box(0.1, 0.03, 0.08, 0.01), { p: [0, -0.06, 0.29], c: CK.steel });
    P.build(head);
    const E = new Parts(1);
    for (const z of [0.12, 0.2]) E.pair('g_orange', () => G.sphere(0.022, 8, 6), { p: [0.1 - (z - 0.12) * 0.4, 0.035, z] });
    E.build(head);
  }
  bone('eye', head, [0, 0.04, 0.24]);
  const gun = bone('gun', head, [0, 0.1, 0.06]);
  {
    const P = new MParts(1.5, 'metal');
    P.add('metal', G.cyl(0.05, 0.06, 0.06, 10), { p: [0, -0.02, 0], c: CK.steel });
    P.add('metal', G.box(0.16, 0.08, 0.2, 0.025), { p: [0, 0.03, 0.02], c: CK.dark });
    P.pair('metal', () => G.cyl(0.022, 0.022, 0.26, 8), { p: [0.045, 0.03, 0.22], r: [PI / 2, 0, 0], c: CK.steel });
    P.pair('metal', () => G.cyl(0.03, 0.03, 0.04, 8), { p: [0.045, 0.03, 0.34], r: [PI / 2, 0, 0], c: CK.black });
    P.add('paint', G.box(0.17, 0.02, 0.12, 0.005), { p: [0, 0.075, 0.0], c: CK.bone });
    P.build(gun);
  }
  bone('mzL', gun, [0.045, 0.03, 0.37]); bone('mzR', gun, [-0.045, 0.03, 0.37]);
  const t1 = bone('tail1', body, [0, 0.0, -0.36]);
  {
    const P = new Parts(1.5);
    P.add('paint', G.taper(0.16, 0.24, 0.34, 0.08, 0.12), { p: [0, 0, -0.17], r: [-PI / 2, 0, 0], c: CK.teal, flat: true });
    P.add('paint', G.box(0.05, 0.04, 0.26, 0.01), { p: [0, 0.06, -0.16], c: CK.bone });
    P.build(t1);
  }
  const t2 = bone('tail2', t1, [0, 0, -0.33]);
  {
    const P = new Parts(1.5);
    P.add('paint', G.taper(0.05, 0.15, 0.36, 0.04, 0.07), { p: [0, 0, -0.18], r: [-PI / 2, 0, 0], c: CK.tealDk, flat: true });
    P.add('paint', G.cyl(0.008, 0.012, 0.3, 5), { p: [0, 0.13, -0.32], r: [-0.35, 0, 0], c: CK.bare });
    P.add('paint', G.sphere(0.02, 6, 4), { p: [0, 0.27, -0.37], c: CK.bone });
    P.build(t2);
  }
  return root;
}

export class GeckoRig extends MoverRig {
  constructor() {
    super('gecko', buildGecko);
    const B = this.B, geo = geckoLegGeo();
    this.legs = new LegSet(this.body, geo.up, geo.lo, this.inst.mats.bySlot.metal, 6, GK.L1, GK.L2);
    // tripod gait: L0 R1 L2 together, R0 L1 R2 together
    this.gait = new Gait({ stride: 0.55, strideK: 0.09, maxStride: 1.0, duty: 0.52, lift: 0.12, offsets: [0, 0.5, 0, 0.5, 0, 0.5] });
    this.hipL = [];
    for (let s of [1, -1]) for (const [x, z] of G_HIPS) this.hipL.push(new THREE.Vector3(s * x, -0.02, z));
    this.hitboxes = [
      hb(B.head, 0, 0.0, 0.12, 0.16, 'head'),
      hb(B.body, 0, 0.0, 0.16, 0.24, 'body'), hb(B.body, 0, 0.0, -0.2, 0.24, 'body'),
      hb(B.gun, 0, 0.03, 0.12, 0.11, 'limb'),
      hb(B.tail1, 0, 0, -0.18, 0.13, 'limb'), hb(B.tail2, 0, 0, -0.18, 0.09, 'limb'),
      hb(B.body, 0.38, 0.12, 0.26, 0.17, 'limb'), hb(B.body, -0.38, 0.12, 0.26, 0.17, 'limb'),
      hb(B.body, 0.4, 0.12, 0.0, 0.17, 'limb'), hb(B.body, -0.4, 0.12, 0.0, 0.17, 'limb'),
      hb(B.body, 0.38, 0.12, -0.26, 0.17, 'limb'), hb(B.body, -0.38, 0.12, -0.26, 0.17, 'limb'),
    ];
    this.muzzles = [B.mzL, B.mzR];
    this.eyes = B.eye;
    this.kick = [0, 0]; this.shot = 0; this.jolt = 0;
    this.deathDuration = 3.4;
    this._solve(0, null);
  }
  onAttack() {
    const i = this.shot++ % 2; this.kick[i] = 1; this.jolt = 1;
    if (!this.sparks) this.sparks = this.fx('spark', 16);
    const p = this.localPos(this.muzzles[i], _v); this.sparks.emit(p.x, p.y, p.z, 4, { spread: 1.2, up: 0.6, life: 0.15, color: [1, 0.6, 0.2] });
  }
  /** Solve the six legs. curl: 0 normal / >0 legs curled to the belly (death). */
  _solve(curl, a) {
    const B = this.B, L = this.legs, g = this.gait;
    B.body.updateMatrix();
    const M = B.body.matrix;
    for (let i = 0; i < 6; i++) {
      const s = i < 3 ? 1 : -1, j = i % 3;
      L.hips[i].copy(this.hipL[i]).applyMatrix4(M); // inst-root space (LegSet lives there)
      // knee pole: up + outward in body space
      L.poles[i].set(s * 0.7, 1, 0).applyQuaternion(B.body.quaternion);
      const F = L.feet[i];
      if (curl > 0) {
        _v.set(s * (0.3 + 0.04 * noise1(this.time * 9 + i * 3)), 0.12 + 0.08 * noise1(this.time * 7 + i), this.hipL[i].z * 1.3).applyMatrix4(M);
        F.copy(_v);
      } else {
        const f = g.feet[i], [fx, fz] = G_FEET[j];
        F.set(s * fx, f.y, fz + f.z);
      }
    }
    L.solve();
  }
  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    const wu = smooth(this.windP);
    g.update(dt, a.moving && a.state !== 'windup' ? a.speed || 0 : 0);
    const w = g.w, ph = g.p * TAU, jit = this.jit(a);
    for (let i = 0; i < 2; i++) { this.kick[i] = Math.max(0, this.kick[i] - dt * 7); }
    this.jolt = Math.max(0, this.jolt - dt * 6);
    // lateral undulation (lizard spine), quick bob per tripod step
    const sway = 0.13 * w * Math.sin(ph * 2);
    const fl = this.flinchAmt();
    B.body.position.set(0, GK.bodyY - 0.03 * w * Math.abs(Math.sin(ph * 2)) - wu * 0.08 + Math.sin(t * 2.2) * 0.008 * (1 - w), -this.jolt * 0.03);
    B.body.rotation.set(-wu * 0.12 + this.jolt * 0.04 + jit - fl * 0.2, sway, -0.05 * w * Math.cos(ph * 2) + jit - this.flinchDir.x * fl * 0.3);
    const ay = clamp(a.aimYaw || 0, -1.0, 1.0), ap = clamp(a.aimPitch || 0, -0.6, 1.0);
    B.head.rotation.set(-ap * 0.45 - wu * 0.15 + jit, ay * 0.6 - sway * 0.9 + Math.sin(t * 0.9) * 0.25 * (1 - w) * (1 - wu), 0);
    B.gun.rotation.set(-ap * 0.55 + (this.kick[0] + this.kick[1]) * 0.1, ay * 0.4, 0);
    B.gun.position.z = 0.06 - (this.kick[0] + this.kick[1]) * 0.03;
    B.tail1.rotation.set(0.22 + wu * 0.35 + Math.sin(t * 1.3) * 0.03, -sway * 1.6 + Math.sin(t * 0.7) * 0.1 * (1 - w), 0);
    B.tail2.rotation.set(0.35 + wu * 0.4, -sway * 2.2 + Math.sin(t * 0.7 - 0.6) * 0.15 * (1 - w), 0);
    this._solve(0, a);
    this.inst.setGlow(this.glowK(a, 1 + wu * 0.8), 'g_orange');
  }
  onDie() {
    this.smoke = this.fx('smoke', 20);
    this.embers = this.fx('ember', 40);
    this.popped = false;
    this.flipDir = this._impulse.x >= 0 ? 1 : -1;
    this.y0 = this.B.body.position.y;
  }
  deathUpdate(dt, t) {
    const B = this.B;
    // jolt -> hop and flip onto its back -> legs curl and twitch -> sink
    const u = smooth((t - 0.1) / 0.55);
    const hop = Math.sin(clamp((t - 0.1) / 0.55, 0, 1) * PI) * 0.35;
    const sink = t > 2.6 ? (t - 2.6) * 0.8 : 0;
    B.body.position.y = lerp(this.y0, 0.13, u) + hop - sink;
    B.body.position.x = this.flipDir * 0.25 * u;
    B.body.rotation.set(0.1 * u, B.body.rotation.y * 0.95, this.flipDir * PI * u);
    B.tail1.rotation.x = damp(B.tail1.rotation.x, -0.15, 4, dt);
    B.tail2.rotation.x = damp(B.tail2.rotation.x, -0.2 + Math.sin(t * 14) * 0.2 * Math.exp(-t), 4, dt);
    B.head.rotation.x = damp(B.head.rotation.x, -0.3, 4, dt);
    const tw = Math.exp(-t * 0.9);
    this._solve(1 * (0.5 + tw), null);
    if (!this.popped && t > 0.35) {
      this.popped = true;
      this.wreck.add(B.gun, _v.set(this._impulse.x * 2 + (Math.random() - 0.5), 3.2, this._impulse.z * 2 + (Math.random() - 0.5)), _w.set(6, 3, 4), 0.08);
      const p = this.localPos(B.body, undefined, 0, 0.1, 0);
      this.embers.emit(p.x, Math.max(0.2, p.y), p.z, 24, { spread: 2, up: 3, life: 0.7 });
      this.smoke.emit(p.x, 0.3, p.z, 6, { spread: 0.6, up: 1, life: 1.6, color: [0.25, 0.24, 0.23], jitter: 0.4 });
    }
    if (t > 0.6 && t < 2.4 && Math.random() < dt * 6) { const p = this.localPos(B.body, undefined, 0, 0, -0.1); this.smoke.emit(p.x, Math.max(0.2, p.y), p.z, 1, { spread: 0.2, up: 0.9, life: 1.4, color: [0.2, 0.19, 0.18], jitter: 0.2 }); }
    this.inst.setGlow(t < 0.6 ? (Math.random() < 0.5 ? 0.1 : 1.5) : Math.max(0, 1 - (t - 0.6)), 'g_orange');
    this.inst.setScorch(clamp(t * 0.4, 0, 0.5));
    if (sink) for (const it of this.wreck.items) it.obj.position.y -= dt * 0.8;
    if (t > this.deathDuration) this.deathDone = true;
  }
  dispose() { super.dispose(); this.legs.dispose(); }
}

// ============================================================================ MOLE (Sapper Mole)
// Low armadillo-like digger: banded burnt-orange carapace, huge fluted drill nose, two shovel-claw arms it
// knuckle-walks on, stubby rear legs and twin exhaust stacks.
const CM = { orange: 0xc07a30, orangeDk: 0x7e4a1c, iron: 0x3c3632, steel: 0x50565c, bare: 0x9ca2a8, dark: 0x25272a, brass: 0x9a7a40, black: 0x141516 };
const MO = { hullY: 0.62, aL1: 0.32, aL2: 0.36, lL1: 0.26, lL2: 0.26, ank: 0.06 };
const M_SH = [0.5, -0.08, 0.34], M_HIP = [0.34, -0.16, -0.4];

function buildMole() {
  const root = new THREE.Group();
  const hull = bone('hull', root, [0, MO.hullY, 0]);
  {
    const P = new Parts(0.9);
    // carapace dome + overlapping armour bands
    P.add('paint', G.sphere(0.6, 22, 12, 0, TAU, 0, PI / 2), { p: [0, -0.02, -0.04], s: [1.02, 0.85, 1.25], c: CM.orange });
    for (let i = 0; i < 5; i++) {
      const z = -0.56 + i * 0.25, k = Math.sqrt(Math.max(0.05, 1 - ((z + 0.04) / 0.76) ** 2));
      P.add('paint', G.torus(0.6 * 1.02 * k + 0.02, 0.04, 6, 22, PI), { p: [0, -0.02, z], s: [1, 0.84, 1], c: i % 2 ? CM.iron : CM.orangeDk });
    }
    // belly pan + side skirts
    P.add('metal', G.box(0.98, 0.24, 1.3, 0.06), { p: [0, -0.12, -0.05], c: CM.iron });
    P.pair('paint', () => G.plate(1.1, 0.26, 0.06, 0.08), { p: [0.52, -0.08, -0.06], r: [0, PI / 2, -0.15], c: CM.orangeDk });
    P.add('hazard', G.box(0.9, 0.06, 0.06, 0.01), { p: [0, -0.02, 0.6], c: 0xffffff, uvMul: [5, 1] });
    // drill collar housing
    P.add('metal', G.cyl(0.38, 0.42, 0.22, 20), { p: [0, -0.02, 0.62], r: [PI / 2, 0, 0], c: CM.dark });
    P.add('metal', G.torus(0.4, 0.04, 6, 22), { p: [0, -0.02, 0.73], c: CM.steel });
    P.add('metal', G.bolts(0.33, 10, 0.022, 0.03), { p: [0, -0.02, 0.74], r: [PI / 2, 0, 0], c: CM.bare });
    // sensor brow over the drill
    P.add('paint', G.box(0.4, 0.1, 0.16, 0.03), { p: [0, 0.4, 0.5], r: [0.35, 0, 0], c: CM.iron });
    // exhaust stacks + periscope
    P.pair('metal', () => G.cyl(0.06, 0.07, 0.36, 10), { p: [0.2, 0.4, -0.52], r: [-0.25, 0, 0], c: CM.steel });
    P.pair('metal', () => G.cyl(0.075, 0.075, 0.05, 10), { p: [0.2, 0.58, -0.565], r: [-0.25, 0, 0], c: CM.black });
    P.add('metal', G.cyl(0.025, 0.025, 0.24, 6), { p: [-0.16, 0.56, 0.1], c: CM.bare });
    P.add('metal', G.box(0.07, 0.05, 0.1, 0.01), { p: [-0.16, 0.68, 0.12], c: CM.dark });
    // shoulder & hip sockets
    P.pair('metal', () => G.sphere(0.14, 12, 8), { p: [M_SH[0], M_SH[1], M_SH[2]], c: CM.dark });
    P.pair('metal', () => G.cyl(0.11, 0.11, 0.12, 12), { p: [M_HIP[0], M_HIP[1], M_HIP[2]], r: [0, 0, PI / 2], c: CM.dark });
    P.build(hull);
    const E = new Parts(1);
    for (const x of [-0.11, 0, 0.11]) E.add('g_amber', G.cyl(0.03, 0.03, 0.02, 10), { p: [x, 0.38, 0.585], r: [PI / 2 - 0.35, 0, 0] });
    E.pair('g_amber', () => G.cyl(0.05, 0.05, 0.01, 10), { p: [0.2, 0.605, -0.57], r: [-0.25, 0, 0] });
    E.build(hull);
  }
  bone('eye', hull, [0, 0.38, 0.6]);
  const drill = bone('drill', hull, [0, -0.02, 0.72]);
  {
    const P = new MParts(1.5, 'metal');
    P.add('metal', G.cyl(0.32, 0.34, 0.12, 20), { p: [0, 0, 0.04], r: [PI / 2, 0, 0], c: CM.steel });
    P.add('metal', G.cone(0.3, 0.72, 20), { p: [0, 0, 0.46], r: [PI / 2, 0, 0], c: CM.bare });
    // helical flutes (two starts)
    for (let h = 0; h < 2; h++) {
      const pts = [];
      for (let k = 0; k <= 16; k++) { const u = k / 16, r = 0.31 * (1 - u) + 0.02, an = h * PI + u * TAU * 1.6; pts.push([Math.cos(an) * r, Math.sin(an) * r, 0.1 + u * 0.7]); }
      P.add('metal', G.tube(pts, 0.03, 40, 5), { c: CM.dark });
    }
    P.add('paint', G.cyl(0.345, 0.345, 0.04, 20), { p: [0, 0, 0.09], r: [PI / 2, 0, 0], c: CM.orange });
    P.build(drill);
  }
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const sh = bone('sh' + n, hull, [s * M_SH[0], M_SH[1], M_SH[2]]);
    {
      const P = new MParts(1.2, 'paint');
      P.add('metal', G.taper(0.16, 0.12, MO.aL1, 0.16, 0.12), { p: [0, -MO.aL1 / 2, 0], c: CM.iron, flat: true });
      P.add('paint', G.plate(0.2, 0.24, 0.05, 0.05), { p: [s * 0.02, -0.14, 0.08], c: CM.orange });
      P.add('metal', G.cyl(0.08, 0.08, 0.2, 10), { p: [0, -MO.aL1, 0], r: [0, 0, PI / 2], c: CM.dark });
      P.build(sh);
    }
    const fa = bone('fa' + n, sh, [0, -MO.aL1, 0]);
    {
      const P = new MParts(1.2, 'paint');
      P.add('metal', G.taper(0.12, 0.16, MO.aL2 - 0.1, 0.12, 0.14), { p: [0, -0.14, 0], c: CM.steel, flat: true });
      // shovel claw: broad spade paddle turned outward, four digging tines
      P.add('metal', G.plate(0.38, 0.3, 0.05, 0.08), { p: [s * 0.05, -MO.aL2 - 0.04, 0.05], r: [0.3, s * 0.45, 0], c: CM.bare });
      P.add('paint', G.plate(0.3, 0.12, 0.06, 0.04), { p: [s * 0.04, -MO.aL2 + 0.06, 0.04], r: [0.3, s * 0.45, 0], c: CM.orange });
      for (let k = 0; k < 4; k++) P.add('metal', G.cone(0.035, 0.16, 6), { p: [s * 0.05 + (k - 1.5) * 0.085 * Math.cos(0.45), -MO.aL2 - 0.24, 0.1 - s * (k - 1.5) * 0.085 * Math.sin(0.45) * s], r: [PI - 0.35, 0, 0], c: CM.steel });
      P.build(fa);
    }
    const th = bone('th' + n, hull, [s * (M_HIP[0] + 0.06), M_HIP[1], M_HIP[2]]);
    {
      const P = new MParts(1.2, 'paint');
      P.add('paint', G.taper(0.16, 0.13, MO.lL1, 0.18, 0.14), { p: [0, -MO.lL1 / 2, 0], c: CM.orangeDk, flat: true });
      P.add('metal', G.cyl(0.07, 0.07, 0.16, 10), { p: [0, -MO.lL1, 0], r: [0, 0, PI / 2], c: CM.dark });
      P.build(th);
    }
    const sn = bone('sn' + n, th, [0, -MO.lL1, 0]);
    {
      const P = new MParts(1.2, 'paint');
      P.add('metal', G.taper(0.1, 0.12, MO.lL2, 0.1, 0.12), { p: [0, -MO.lL2 / 2, 0], c: CM.iron, flat: true });
      P.build(sn);
    }
    const ft = bone('ft' + n, sn, [0, -MO.lL2, 0]);
    {
      const P = new MParts(1.2, 'paint');
      P.add('metal', G.box(0.2, 0.07, 0.28, 0.025), { p: [0, -0.02, 0.05], c: CM.dark });
      for (let k = -1; k <= 1; k++) P.add('metal', G.box(0.04, 0.04, 0.08, 0.01), { p: [k * 0.065, -0.03, 0.2], c: CM.bare });
      P.build(ft);
    }
  }
  return root;
}

export class MoleRig extends MoverRig {
  constructor() {
    super('mole', buildMole);
    const B = this.B;
    // feet: clawL, clawR, legL, legR (diagonal pairs)
    this.gait = new Gait({ stride: 0.8, strideK: 0.14, maxStride: 1.4, duty: 0.6, lift: 0.14, offsets: [0, 0.5, 0.5, 0] });
    this.hitboxes = [
      hb(B.hull, 0, 0.38, 0.52, 0.16, 'head'),
      hb(B.hull, 0, 0.08, 0.2, 0.52, 'body'), hb(B.hull, 0, 0.08, -0.36, 0.52, 'body'),
      hb(B.drill, 0, 0, 0.2, 0.4, 'limb'), hb(B.drill, 0, 0, 0.55, 0.27, 'limb'), hb(B.drill, 0, 0, 0.78, 0.13, 'limb'),
      hb(B.faL, 0.05, -0.4, 0.06, 0.22, 'limb'), hb(B.faR, -0.05, -0.4, 0.06, 0.22, 'limb'),
      hb(B.hull, 0, 0.36, -0.5, 0.26, 'body'), hb(B.hull, 0, 0.3, 0.5, 0.2, 'body'), hb(B.hull, 0, -0.02, -0.66, 0.36, 'body'),
      hb(B.hull, 0.42, -0.1, -0.15, 0.26, 'body'), hb(B.hull, -0.42, -0.1, -0.15, 0.26, 'body'),
      hb(B.hull, 0.36, 0.0, 0.52, 0.2, 'body'), hb(B.hull, -0.36, 0.0, 0.52, 0.2, 'body'), hb(B.hull, 0, 0.52, -0.56, 0.18, 'body'),
    ];
    this.muzzles = [bone('mz', B.drill, [0, 0, 0.85])];
    this.eyes = B.eye;
    this.swipe = new Env(0.75);
    this.spin = 0; this.spinV = 4;
    this.deathDuration = 3.8;
  }
  onAttack() { this.swipe.start(); }
  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time, mode = a.mode || '', m = a.modeT || 0;
    const wu = smooth(this.windP);
    const digging = mode === 'burrow' || mode === 'burrowed';
    const emerging = mode === 'emerge';
    g.update(dt, a.moving && a.state !== 'windup' && !digging && !emerging ? a.speed || 0 : 0);
    for (let i = 0; i < 4; i++) if (g.feet[i].landed) this.onStep?.(i, false);
    const w = g.w, ph = g.p * TAU, jit = this.jit(a), fl = this.flinchAmt();
    // pose channels
    let hy = MO.hullY - 0.03 * w * (0.5 + 0.5 * Math.cos(2 * ph)) + Math.sin(t * 1.6) * 0.01, hz = -0.06 * fl, pitch = 0.04 * w - 0.18 * fl, roll = 0.04 * w * Math.sin(ph) - this.flinchDir.x * 0.2 * fl, yaw = 0.06 * w * Math.sin(ph);
    let spinT = 3 + w * 4;
    if (wu > 0) { pitch -= 0.28 * wu; hy += 0.08 * wu; spinT = 18 * wu + 3; }
    let k = this.swipe.tick(dt);
    let lunge = 0, slash = 0;
    if (k >= 0) {
      lunge = k < 0.25 ? easeOut(k / 0.25) : 1 - smooth((k - 0.4) / 0.6);
      slash = k < 0.12 ? 0 : k < 0.3 ? easeIn((k - 0.12) / 0.18) : 1 - smooth((k - 0.45) / 0.55);
      hz += 0.28 * lunge; pitch += 0.22 * lunge - 0.25 * (1 - slash) * (k < 0.15 ? 1 : 0); spinT = 30;
    }
    let dig = 0, burst = 0;
    if (digging) {
      dig = mode === 'burrowed' ? 1 : smooth(m / 0.25);
      pitch = lerp(pitch, 0.6, dig); hy -= 0.18 * dig; spinT = 45;
    } else if (emerging) {
      burst = smooth(m / 0.15) * (1 - smooth((m - 0.55) / 0.45));
      pitch = lerp(pitch, -0.75, (1 - smooth(m / 0.7))); hy += 0.2 * Math.sin(clamp(m / 0.6, 0, 1) * PI); spinT = lerp(40, 4, smooth(m));
    }
    if (a.stunned) spinT = Math.random() < 0.3 ? 0 : 6;
    this.spinV = damp(this.spinV, spinT, 4, dt);
    this.spin += this.spinV * dt;
    B.drill.rotation.z = this.spin;
    B.drill.position.z = 0.72 + 0.12 * lunge + 0.03 * Math.sin(this.spin * 3) * (this.spinV > 20 ? 1 : 0);
    B.hull.position.set(0, hy, hz);
    B.hull.rotation.set(pitch + jit, yaw + clamp(a.aimYaw || 0, -0.5, 0.5) * 0.4, roll + jit);
    // limbs: IK in hull space (hull pitch/roll is small in walk; digging uses procedural arcs)
    const cy = Math.cos(pitch), sp = Math.sin(pitch);
    for (let i = 0; i < 4; i++) {
      const claw = i < 2, s = i % 2 === 0 ? 1 : -1, n = s > 0 ? 'L' : 'R', f = g.feet[i];
      if (claw) {
        let sx, el, sz = s * 0.3;
        // ground target relative to shoulder (approximate: shoulder world height from hull pitch)
        const shY = hy + M_SH[1] * cy - M_SH[2] * sp, shZ = hz + M_SH[2] * cy + M_SH[1] * sp;
        const tz = 0.6 + f.z, ty = 0.3 + f.y;
        const r = ik2(MO.aL1, MO.aL2, tz - shZ, ty - shY, false);
        sx = -r.a1 - pitch; el = -(r.a2 - r.a1);
        if (wu > 0) { sx = lerp(sx, -2.0, wu); el = lerp(el, -0.9, wu); sz = lerp(sz, s * 0.25, wu); }
        if (k >= 0) { sx = lerp(sx, -2.2, (1 - slash) * Math.min(1, k * 8)); sx = lerp(sx, -0.9, slash); el = lerp(el, -0.4, slash); sz = lerp(sz, s * -0.25, slash); }
        if (dig) { const q = t * 13 + (s > 0 ? 0 : PI); sx = lerp(sx, -1.0 + Math.sin(q) * 0.9, dig); el = lerp(el, -0.9 + Math.cos(q) * 0.6, dig); sz = lerp(sz, s * 0.1, dig); }
        if (burst > 0) { sx = lerp(sx, -1.9, burst); el = lerp(el, -0.2, burst); sz = lerp(sz, s * 1.25, burst); }
        sx += jit * 3;
        B['sh' + n].rotation.set(sx, 0, sz);
        B['fa' + n].rotation.set(el, 0, 0);
      } else {
        const hipY = hy + M_HIP[1] * cy - M_HIP[2] * sp, hipZ = hz + M_HIP[2] * cy + M_HIP[1] * sp;
        let tz = -0.38 + f.z - (dig ? 0.15 : 0), ty = MO.ank + f.y;
        if (dig) tz += Math.sin(t * 9 + (s > 0 ? 0 : PI)) * 0.08;
        const r = ik2(MO.lL1, MO.lL2, tz - hipZ, ty - hipY, true);
        B['th' + n].rotation.set(-r.a1 - pitch, 0, s * 0.06);
        B['sn' + n].rotation.x = -(r.a2 - r.a1);
        B['ft' + n].rotation.x = r.a2 + pitch - (f.planted ? 0 : Math.sin(f.swing * PI) * 0.3);
      }
    }
    this.inst.setGlow(this.glowK(a, 1 + wu * 0.6), 'g_amber');
  }
  onDie() {
    this.smoke = this.fx('smoke', 30); this.embers = this.fx('ember', 50);
    this.popped = false; this.side = this._impulse.x >= 0 ? 1 : -1;
    this.r0 = this.B.hull.rotation.clone();
    this.y0 = this.B.hull.position.y;
  }
  deathUpdate(dt, t) {
    const B = this.B;
    // drill sputters to a stop
    this.spinV = damp(this.spinV, 0, 2, dt) * (Math.random() < 0.1 ? 0.5 : 1);
    this.spin += this.spinV * dt; B.drill.rotation.z = this.spin;
    const u = easeIn(clamp((t - 0.5) / 0.6, 0, 1));
    const settle = t > 1.1 ? Math.sin(Math.min(1, (t - 1.1) / 0.3) * PI) * 0.06 * Math.exp(-(t - 1.1) * 3) : 0;
    const sink = t > 3.0 ? (t - 3.0) * 0.9 : 0;
    B.hull.rotation.set(lerp(this.r0.x, 0.25, u), this.r0.y, lerp(this.r0.z, this.side * 1.05, u) - settle * this.side);
    B.hull.position.y = lerp(this.y0, 0.66, u) - sink;
    B.hull.position.x = this.side * 0.2 * u;
    for (const n of LR) {
      B['sh' + n].rotation.x = damp(B['sh' + n].rotation.x, -0.6, 3, dt);
      B['fa' + n].rotation.x = damp(B['fa' + n].rotation.x, -1.0, 3, dt);
      B['th' + n].rotation.x = damp(B['th' + n].rotation.x, -0.9, 3, dt);
      B['sn' + n].rotation.x = damp(B['sn' + n].rotation.x, 1.4, 3, dt);
    }
    if (!this.popped && t > 1.1) {
      this.popped = true; this.onStep?.(3, true);
      this.wreck.add(B.drill, _v.set(this._impulse.x * 1.5 + (Math.random() - 0.5), 2.2, this._impulse.z * 1.5 + 1.5), _w.set(1, 0, 7), 0.3);
      const p = this.localPos(B.hull, undefined, 0, 0.3, 0);
      this.embers.emit(p.x, Math.max(0.3, p.y), p.z, 35, { spread: 2.6, up: 3.5, life: 0.9 });
      this.smoke.emit(p.x, 0.4, p.z, 10, { spread: 1, up: 1.2, life: 2, color: [0.32, 0.27, 0.22], jitter: 0.8 });
    }
    if (t > 1.1 && t < 2.9 && Math.random() < dt * 8) { const p = this.localPos(B.hull, undefined, 0.2, 0.62, -0.58); this.smoke.emit(p.x, Math.max(0.3, p.y), p.z, 1, { spread: 0.25, up: 1.3, life: 1.8, color: [0.18, 0.17, 0.16], jitter: 0.2 }); }
    this.inst.setGlow(t < 0.9 ? (Math.random() < 0.5 ? 0.1 : 1.4) : Math.max(0, 1 - (t - 0.9)), 'g_amber');
    this.inst.setScorch(clamp((t - 1) * 0.5, 0, 0.55));
    if (sink) for (const it of this.wreck.items) it.obj.position.y -= dt * 0.9;
    if (t > this.deathDuration) this.deathDone = true;
  }
}

// ============================================================================ TUNNELER
// 4 m segmented drill worm: a huge multi-cone drill head (main cone + counter-rotating ring of four cutters),
// five armoured maroon/brass segments that slither on a travelling wave (each follows the head's path), dim
// glowing joints and an exposed white-hot reactor core between the first two segments (weak spot 'core').
const CW = { maroon: 0x6a2228, maroonDk: 0x441619, brass: 0xa07c3c, steel: 0x4c535b, bare: 0x7c8288, dark: 0x222427, black: 0x131415 };
const SEG_R = [0.66, 0.62, 0.55, 0.47, 0.38];
const SEG_L = 0.5, SEG_GAP = 0.6, HEAD_Z = 1.15, SEG_Z0 = 0.4;
const NSEG = SEG_R.length;

function buildTunneler() {
  const root = new THREE.Group();
  const head = bone('head', root, [0, 0.8, HEAD_Z]);
  {
    const P = new Parts(0.7);
    P.add('paint', G.cyl(0.74, 0.7, 0.7, 24), { p: [0, 0, -0.05], r: [PI / 2, 0, 0], c: CW.maroon });
    P.add('metal', G.torus(0.72, 0.06, 8, 28), { p: [0, 0, 0.3], c: CW.brass });
    P.add('metal', G.torus(0.71, 0.05, 8, 28), { p: [0, 0, -0.38], c: CW.steel });
    P.add('metal', G.cyl(0.6, 0.6, 0.12, 24), { p: [0, 0, 0.34], r: [PI / 2, 0, 0], c: CW.dark });
    // armoured brow + sensor dome on top
    P.add('paint', G.box(0.7, 0.16, 0.5, 0.05), { p: [0, 0.68, 0.0], r: [0.12, 0, 0], c: CW.maroonDk });
    P.add('metal', G.sphere(0.16, 14, 8, 0, TAU, 0, PI / 2), { p: [0, 0.74, -0.06], c: CW.dark });
    // mandible plates either side of the drill
    P.pair('paint', () => G.extrude([[0, 0], [0.34, 0.08], [0.5, -0.06], [0.22, -0.2]], 0.08, 0.02), { p: [0.66, -0.2, 0.2], r: [0, -PI / 2 + 0.25, 0.2], c: CW.maroonDk });
    P.pair('metal', () => G.box(0.1, 0.5, 0.36, 0.03), { p: [0.74, 0, -0.05], c: CW.steel });
    for (let i = 0; i < 6; i++) { const an = (i / 6) * TAU; P.add('metal', G.box(0.12, 0.08, 0.6, 0.02), { p: [Math.cos(an) * 0.76, Math.sin(an) * 0.76, -0.05], r: [0, 0, an], c: CW.brass }); }
    P.add('hazard', G.cyl(0.745, 0.745, 0.06, 24, true), { p: [0, 0, 0.18], r: [PI / 2, 0, 0], c: 0xffffff, uvMul: [10, 1] });
    P.decal(7, 0.3, 0.3, { p: [0.75, 0.2, -0.1], r: [0, PI / 2, 0] });
    P.build(head);
    const E = new Parts(1);
    for (let i = 0; i < 5; i++) { const an = PI / 2 + (i - 2) * 0.32; E.add('g_red', G.cyl(0.035, 0.035, 0.02, 10), { p: [Math.cos(an) * 0.66, Math.sin(an) * 0.66, 0.345], r: [PI / 2, 0, 0] }); }
    E.add('g_red', G.box(0.18, 0.02, 0.012, 0.004), { p: [0, 0.78, 0.09] });
    E.build(head);
  }
  bone('eye', head, [0, 0.66, 0.36]);
  const drill = bone('drill', head, [0, 0, 0.4]);
  {
    const P = new Parts(1.2);
    P.add('metal', G.cyl(0.5, 0.54, 0.1, 24), { p: [0, 0, 0.0], r: [PI / 2, 0, 0], c: CW.steel });
    P.add('metal', G.lathe([[0.48, 0], [0.42, 0.25], [0.28, 0.55], [0.12, 0.82], [0.0, 0.95]], 20), { p: [0, 0, 0.05], r: [PI / 2, 0, 0], c: CW.bare });
    for (let h = 0; h < 3; h++) {
      const pts = [];
      for (let k = 0; k <= 18; k++) { const u = k / 18, r = 0.47 * (1 - u) + 0.03, an = (h / 3) * TAU + u * TAU * 1.3; pts.push([Math.cos(an) * r, Math.sin(an) * r, 0.08 + u * 0.85]); }
      P.add('metal', G.tube(pts, 0.04, 40, 5), { c: CW.dark });
    }
    P.build(drill);
  }
  const ring = bone('ring', head, [0, 0, 0.38]);
  {
    const P = new Parts(1.2);
    P.add('metal', G.torus(0.58, 0.05, 6, 28), { c: CW.brass });
    for (let i = 0; i < 4; i++) {
      const an = (i / 4) * TAU + PI / 4, x = Math.cos(an) * 0.56, y = Math.sin(an) * 0.56;
      P.add('metal', G.cyl(0.17, 0.19, 0.08, 12), { p: [x, y, 0.04], r: [PI / 2, 0, 0], c: CW.steel });
      P.add('metal', G.cone(0.16, 0.44, 12), { p: [x * 1.06, y * 1.06, 0.3], r: [PI / 2 - Math.sin(an) * 0.2, 0, -Math.cos(an) * 0.2], c: CW.bare });
      for (let k = 0; k < 3; k++) P.add('metal', G.torus(0.13 - k * 0.035, 0.018, 4, 12), { p: [x * (1.06 + k * 0.01), y * (1.06 + k * 0.01), 0.16 + k * 0.1], c: CW.dark });
    }
    P.build(ring);
  }
  for (let i = 0; i < NSEG; i++) {
    const r = SEG_R[i];
    const seg = bone('seg' + i, root, [0, r, SEG_Z0 - i * SEG_GAP]);
    const P = new Parts(0.8);
    P.add('paint', G.cyl(r, r * 0.96, SEG_L, 22), { r: [PI / 2, 0, 0], c: i % 2 ? CW.maroonDk : CW.maroon });
    P.add('metal', G.torus(r * 0.98, 0.04, 6, 24), { p: [0, 0, SEG_L / 2], c: CW.brass });
    P.add('metal', G.torus(r * 0.95, 0.035, 6, 24), { p: [0, 0, -SEG_L / 2], c: CW.steel });
    // overlapping dorsal armour + ridge fin
    P.add('paint', G.sphere(r * 1.08, 18, 6, 0, TAU, 0, PI / 2), { p: [0, 0.0, 0.03], s: [1, 0.92, 0.5], r: [0, 0, 0], c: CW.maroonDk });
    P.add('metal', G.extrude([[-0.18, 0], [0.16, 0], [0.04, 0.16 + r * 0.1], [-0.12, 0.12]], 0.06, 0.015), { p: [0, r * 0.98, 0.0], r: [0, -PI / 2, 0], c: CW.brass });
    // belly treads (grip plates)
    for (let k = -1; k <= 1; k++) P.add('metal', G.box(r * 0.9, 0.05, 0.1, 0.015), { p: [0, -r * 0.94, k * 0.15], c: CW.dark });
    P.pair('metal', () => G.box(0.06, r * 0.5, 0.26, 0.02), { p: [r * 0.98, -0.05, 0], c: CW.steel });
    // joint spine to the segment in front (fills the gap)
    P.add('metal', G.cyl(r * 0.62, r * 0.62, SEG_GAP - SEG_L + 0.12, 16), { p: [0, 0, SEG_L / 2 + (SEG_GAP - SEG_L) / 2], r: [PI / 2, 0, 0], c: CW.dark });
    if (i === 0) for (let k = 0; k < 8; k++) { const an = (k / 8) * TAU; P.add('metal', G.box(0.05, 0.05, 0.5, 0.01), { p: [Math.cos(an) * 0.6, Math.sin(an) * 0.6, SEG_L / 2 + 0.3], c: CW.steel }); }
    P.build(seg);
    const E = new Parts(1);
    if (i === 0) {
      // exposed reactor core between the head and the first segment, caged
      E.add('g_hot', G.cyl(0.5, 0.5, 0.36, 20), { p: [0, 0, SEG_L / 2 + 0.3], r: [PI / 2, 0, 0] });
    } else {
      E.add('g_dim', G.torus(r * 0.66, 0.035, 5, 20), { p: [0, 0, SEG_L / 2 + 0.06] });
    }
    E.pair('g_dim', () => G.box(0.012, r * 0.36, 0.18, 0.004), { p: [r * 1.0, -0.05, 0] });
    E.build(seg);
  }
  return root;
}

export class TunnelerRig extends MoverRig {
  constructor() {
    super('tunneler', buildTunneler);
    const B = this.B;
    this.segs = [B.head]; for (let i = 0; i < NSEG; i++) this.segs.push(B['seg' + i]);
    for (const s of this.segs) s.rotation.order = 'YXZ';
    this.baseZ = [HEAD_Z]; this.baseY = [0.8]; this.rad = [0.74];
    for (let i = 0; i < NSEG; i++) { this.baseZ.push(SEG_Z0 - i * SEG_GAP); this.baseY.push(SEG_R[i]); this.rad.push(SEG_R[i]); }
    this.px = new Float32Array(NSEG + 1); this.py = new Float32Array(NSEG + 1); this.pz = new Float32Array(NSEG + 1);
    this.hitboxes = [
      hb(B.seg0, 0, 0, SEG_L / 2 + 0.3, 0.46, 'core'),
      hb(B.head, 0, 0.7, 0.0, 0.26, 'head'),
      hb(B.head, 0, 0, -0.05, 0.74, 'body'),
      hb(B.drill, 0, 0, 0.4, 0.45, 'limb'),
    ];
    for (let i = 0; i < NSEG; i++) this.hitboxes.push(hb(B['seg' + i], 0, 0, -0.04, SEG_R[i] * 1.02, 'body'));
    this.muzzles = [bone('mz', B.drill, [0, 0, 1.0])];
    this.eyes = B.eye;
    this.dist = 0; this.spin = 0; this.spinV = 4; this.wave = 0;
    this.slam = new Env(0.9);
    this.deathDuration = 4.6;
  }
  onAttack() { this.slam.start(); }
  animate(dt, a) {
    const B = this.B, t = this.time, mode = a.mode || '', m = a.modeT || 0;
    const sp = a.moving ? a.speed || 0 : 0;
    this.dist += sp * dt;
    this.wave = damp(this.wave, sp > 0.2 ? 1 : 0.25, 2, dt);
    const wu = smooth(this.windP), jit = this.jit(a);
    const A = 0.26 * this.wave, lam = 3.4;
    // envelopes
    let rear = 0, rearH = 1.9, dive = 0, slamK = 0;
    let spinT = 4 + sp * 3;
    if (wu > 0) { rear = Math.max(rear, wu * 0.55); spinT = 25; }
    const k = this.slam.tick(dt);
    if (k >= 0) {
      const up = k < 0.2 ? 0.55 + 0.45 * smooth(k / 0.2) : 0;
      rear = Math.max(rear, up);
      slamK = k < 0.2 ? 0 : k < 0.32 ? easeIn((k - 0.2) / 0.12) : 1 - smooth((k - 0.45) / 0.55);
      spinT = 40;
      if (k >= 0.32 && k - dt / this.slam.dur < 0.32) this.onStep?.(2, true);
    }
    if (mode === 'burrow' || mode === 'burrowed') { dive = mode === 'burrowed' ? 1 : smooth(m); spinT = 50; }
    if (mode === 'emerge') { rear = Math.max(rear, smooth(m / 0.35) * (1 - smooth((m - 0.62) / 0.38))); rearH = 2.1; spinT = lerp(50, 8, m); }
    if (a.stunned) spinT = Math.random() < 0.3 ? 0 : 8;
    this.spinV = damp(this.spinV, spinT, 3, dt);
    this.spin += this.spinV * dt;
    B.drill.rotation.z = this.spin; B.ring.rotation.z = -this.spin * 0.7;
    // positions along a world-fixed travelling wave (no sliding), plus rearing / diving / slam
    const N = NSEG + 1;
    for (let j = 0; j < N; j++) {
      const z0 = this.baseZ[j];
      let x = A * Math.sin(TAU * (z0 + this.dist) / lam) * (j === 0 ? 0.6 : 1) + Math.sin(t * 0.8 + j * 0.7) * 0.03 * (1 - this.wave);
      let y = this.baseY[j] + Math.sin(TAU * (z0 + this.dist) / (lam * 0.5) + j) * 0.02 + Math.sin(t * 1.3 - j * 0.6) * 0.015;
      let z = z0;
      // rear up (cobra): head + first segments lift, pulled back a little
      const rw = Math.max(0, 1 - j * 0.42);
      y += rear * rearH * rw * rw; z -= rear * 0.5 * rw;
      x *= 1 - rear * rw;
      // slam: head driven down + forward
      const sw = Math.max(0, 1 - j * 0.5);
      y = lerp(y, this.baseY[j] - 0.25 * sw, slamK * sw); z += 0.35 * slamK * sw;
      // dive: front goes under first, tail humps up
      const front = Math.max(0, 1 - j / (N - 1));
      y -= dive * (0.9 * front) - dive * (1 - dive) * 0.6 * (1 - front);
      this.px[j] = x; this.py[j] = y; this.pz[j] = z;
    }
    // keep the chain connected: each element trails the one in front at no more than its rest spacing
    for (let j = 1; j < N; j++) {
      const L = this.baseZ[j - 1] - this.baseZ[j];
      let dx = this.px[j] - this.px[j - 1], dy = this.py[j] - this.py[j - 1], dz = this.pz[j] - this.pz[j - 1];
      const d = Math.hypot(dx, dy, dz);
      if (d > L) { const k = L / d; this.px[j] = this.px[j - 1] + dx * k; this.py[j] = this.py[j - 1] + dy * k; this.pz[j] = this.pz[j - 1] + dz * k; }
    }
    // ...then pin the tail back on its ground line (unless diving) and pull the chain back toward it
    if (dive < 0.01) {
      const T = N - 1;
      this.py[T] = Math.min(this.py[T], this.baseY[T] + 0.05);
      for (let j = T - 1; j >= 1; j--) {
        const L = this.baseZ[j] - this.baseZ[j + 1];
        const dx = this.px[j] - this.px[j + 1], dy = this.py[j] - this.py[j + 1], dz = this.pz[j] - this.pz[j + 1];
        const d = Math.hypot(dx, dy, dz);
        if (d > L) { const k = L / d; this.px[j] = this.px[j + 1] + dx * k; this.py[j] = this.py[j + 1] + dy * k; this.pz[j] = this.pz[j + 1] + dz * k; }
        if (this.py[j] < this.baseY[j]) this.py[j] = this.baseY[j];
      }
    }
    for (let j = 0; j < N; j++) {
      const a0 = Math.max(0, j - 1), a1 = Math.min(N - 1, j + 1);
      const dx = this.px[a0] - this.px[a1], dy = this.py[a0] - this.py[a1], dz = this.pz[a0] - this.pz[a1];
      const s = this.segs[j];
      s.position.set(this.px[j], this.py[j], this.pz[j]);
      const yaw = Math.atan2(dx, dz), pitch = -Math.atan2(dy, Math.hypot(dx, dz));
      s.rotation.set(pitch + (j === 0 ? jit + (dive * 0.5) : 0), yaw + (j === 0 ? clamp(a.aimYaw || 0, -0.4, 0.4) * 0.5 : 0), jit * (j % 2 ? 1 : -1) * 0.5 + A * 0.4 * Math.cos(TAU * (this.baseZ[j] + this.dist) / lam));
    }
    // head extra: rear pitches up harder, slam pitches down
    const fl = this.flinchAmt();
    B.head.rotation.x += -0.5 * rear + 0.35 * slamK - 0.25 * fl;
    B.head.rotation.y -= this.flinchDir.x * 0.3 * fl;
    B.seg0.rotation.z -= this.flinchDir.x * 0.15 * fl;
    const coreK = 1 + 0.25 * Math.sin(t * 5) + wu * 0.8 + rear * 0.6;
    this.inst.setGlow(this.glowK(a, coreK), 'g_hot');
    this.inst.setGlow(this.glowK(a, 0.9 + 0.3 * Math.sin(t * 5 - 1)), 'g_dim');
    this.inst.setGlow(this.glowK(a, 1), 'g_red');
  }
  onDie() {
    this.fire = this.fx('fire', 40); this.smoke = this.fx('smokebig', 20); this.embers = this.fx('ember', 70);
    this.popped = false; this.side = this._impulse.x >= 0 ? 1 : -1;
    this.d0 = this.segs.map((s) => ({ x: s.position.x, y: s.position.y, z: s.position.z, rx: s.rotation.x, ry: s.rotation.y }));
  }
  deathUpdate(dt, t) {
    const B = this.B;
    this.spinV = damp(this.spinV, 0, 1.5, dt) * (Math.random() < 0.08 ? 0.4 : 1);
    this.spin += this.spinV * dt; B.drill.rotation.z = this.spin; B.ring.rotation.z = -this.spin * 0.7;
    // thrash once, then go limp and roll onto the side, segment by segment
    const sink = t > 3.6 ? (t - 3.6) * 0.9 : 0;
    for (let j = 0; j < this.segs.length; j++) {
      const s = this.segs[j], d = this.d0[j];
      if (s.parent !== this.body) continue; // detached
      const lag = j * 0.08;
      const u = easeIn(clamp((t - 0.3 - lag) / 0.7, 0, 1));
      const thr = Math.sin(clamp(t / 0.9, 0, 1) * PI) * 0.4 * Math.sin(j * 1.3 + t * 9);
      s.position.set(d.x + thr * 0.5 + this.side * 0.15 * u, lerp(d.y, this.rad[j] * 0.9, u) + Math.sin(clamp(t / 0.5, 0, 1) * PI) * 0.4 * Math.max(0, 1 - j * 0.3) - sink, d.z);
      s.rotation.set(lerp(d.rx, 0.05, u), d.ry + thr * 0.6, this.side * 0.9 * u);
    }
    if (!this.popped && t > 1.0) {
      this.popped = true; this.onStep?.(3, true);
      const p = this.localPos(B.seg0, undefined, 0, 0, SEG_L / 2 + 0.3);
      this.embers.emit(p.x, Math.max(0.3, p.y), p.z, 60, { spread: 4, up: 5, life: 1.1 });
      this.smoke.emit(p.x, p.y + 0.4, p.z, 8, { spread: 1, up: 2, life: 2.8, color: [0.25, 0.23, 0.22], jitter: 1 });
      // tail end segment breaks off
      this.wreck.add(B['seg' + (NSEG - 1)], _v.set(this.side * 1.5, 3.5, -2.5), _w.set(3, 1, 2), 0.35);
    }
    if (t > 1.0 && t < 3.8 && Math.random() < dt * 22) { const p = this.localPos(B.seg0, undefined, (Math.random() - 0.5) * 0.6, 0.2, SEG_L / 2 + 0.3); this.fire.emit(p.x, Math.max(0.3, p.y), p.z, 1, { spread: 0.4, up: 1.6, life: 0.6, color: [1, 0.45, 0.12], jitter: 0.4 }); }
    if (t > 1.0 && t < 3.8 && Math.random() < dt * 5) { const p = this.localPos(B.seg0, undefined, 0, 0.5, 0); this.smoke.emit(p.x, p.y, p.z, 1, { spread: 0.4, up: 1.8, life: 2.6, color: [0.16, 0.15, 0.14], jitter: 0.5 }); }
    this.inst.setGlow(t < 1.0 ? 1 + Math.random() * 2 : Math.max(0, 2 - (t - 1) * 0.7), 'g_hot');
    this.inst.setGlow(Math.max(0, 1 - t * 0.6), 'g_dim');
    this.inst.setGlow(t < 0.7 ? (Math.random() < 0.5 ? 0.1 : 1.4) : Math.max(0, 1 - (t - 0.7)), 'g_red');
    this.inst.setScorch(clamp((t - 0.8) * 0.4, 0, 0.6));
    if (sink) for (const it of this.wreck.items) it.obj.position.y -= dt * 0.9;
    if (t > this.deathDuration) this.deathDone = true;
  }
}
