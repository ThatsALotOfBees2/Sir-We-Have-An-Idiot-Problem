// "Bastion": 3 m walking fortress / shield generator in slate-teal and stone grey. Four stubby corner legs
// (splayed IK, diagonal trot), crenellated bulwark slabs on both flanks, a red sensor visor in the prow and a
// tall generator spire with counter-rotating cyan coil rings and a pulsing emitter orb (EnemyManager draws
// the 10 m dome). attack() = rear up on the hind legs and stomp the front pair into the ground.
import * as THREE from 'three';
import { G, Parts, bone, Gait, hb, clamp, lerp, smooth, damp, spring, easeIn, easeOut, noise1, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { splayLeg, makeRing, tickRing, emitAt } from './bosses_common.js';

const C = { teal: 0x2f7a72, tealDk: 0x225650, stone: 0xa3aba6, steel: 0x464c52, dark: 0x25282c, bare: 0xa0a6aa, black: 0x131517 };
const BODY_Y = 1.0, L1 = 0.62, L2 = 0.78, FOOT = 0.16;
const LEGS = [['FL', 1, 1], ['FR', -1, 1], ['BL', 1, -1], ['BR', -1, -1]];
const HIP = (s, zs) => [s * 0.6, -0.32, zs * 0.62];
const REST = (s, zs) => [s * 1.12, FOOT, zs * 1.08];

function buildBastion() {
  const root = new THREE.Group();
  const body = bone('body', root, [0, BODY_Y, 0]);
  {
    const P = new Parts(0.5);
    P.add('paint', G.box(1.45, 0.8, 1.65, 0.12), { p: [0, 0.1, 0], c: C.teal });
    P.add('paint', G.taper(1.2, 1.5, 0.22, 1.3, 1.62), { p: [0, 0.61, -0.02], c: C.stone, flat: true });
    P.add('metal', G.box(1.2, 0.3, 1.4, 0.08), { p: [0, -0.38, 0], c: C.steel });
    // prow: sloped stone plate with sensor visor
    P.add('paint', G.plate(1.3, 0.62, 0.14, 0.16), { p: [0, 0.18, 0.86], r: [-0.3, 0, 0], c: C.stone });
    P.add('metal', G.box(0.8, 0.16, 0.16, 0.04), { p: [0, 0.3, 0.95], r: [-0.3, 0, 0], c: C.black });
    P.pair('metal', () => G.cyl(0.09, 0.09, 0.12, 12), { p: [0.48, 0.0, 0.95], r: [Math.PI / 2 - 0.3, 0, 0], c: C.dark });
    P.add('hazard', G.box(1.32, 0.12, 0.05, 0.01), { p: [0, -0.1, 0.93], r: [-0.3, 0, 0], c: 0xffffff, uvMul: [6, 1] });
    // rear: capacitor stack + vents
    P.add('metal', G.box(1.0, 0.55, 0.22, 0.05), { p: [0, 0.15, -0.88], c: C.dark });
    for (let i = 0; i < 5; i++) P.add('metal', G.box(0.9, 0.04, 0.05, 0.01), { p: [0, -0.04 + i * 0.1, -1.0], c: C.bare });
    P.pair('metal', () => G.cyl(0.11, 0.11, 0.5, 12), { p: [0.6, 0.15, -0.9], c: C.steel });
    // hip housings at the corners
    for (const [, s, zs] of LEGS) { const h = HIP(s, zs); P.add('metal', G.cyl(0.24, 0.27, 0.26, 14), { p: [h[0], h[1] + 0.1, h[2]], c: C.dark }); }
    // spire collar on the deck
    P.add('metal', G.cyl(0.5, 0.58, 0.14, 20), { p: [0, 0.78, -0.15], c: C.steel });
    P.add('metal', G.bolts(0.48, 12, 0.03, 0.04), { p: [0, 0.86, -0.15], c: C.bare });
    P.decal(7, 0.4, 0.4, { p: [0.5, 0.73, 0.55], r: [-Math.PI / 2, 0, 0] });
    P.build(body);
    const E = new Parts(1);
    E.add('g_red', G.box(0.62, 0.05, 0.03, 0.01), { p: [0, 0.3, 1.04], r: [-0.3, 0, 0] });
    E.pair('g_red', () => G.cyl(0.055, 0.055, 0.03, 10), { p: [0.48, 0.0, 1.02], r: [Math.PI / 2 - 0.3, 0, 0] });
    E.build(body);
  }
  bone('eye', body, [0, 0.3, 1.06]);
  // bulwark slabs on the flanks (crenellated)
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const bw = bone('bw' + n, body, [s * 0.8, 0.12, 0]);
    const P = new Parts(0.5);
    P.add('paint', G.plate(1.3, 1.35, 0.22, 0.18), { p: [s * 0.12, 0.05, 0], r: [0, Math.PI / 2, 0], c: C.stone });
    for (let i = 0; i < 4; i++) P.add('paint', G.box(0.22, 0.22, 0.24, 0.03), { p: [s * 0.12, 0.83, -0.48 + i * 0.32], c: C.stone });
    P.add('paint', G.plate(1.1, 0.42, 0.06, 0.08), { p: [s * 0.25, -0.35, 0], r: [0, Math.PI / 2, 0], c: C.teal });
    for (const z of [-0.45, 0, 0.45]) P.add('metal', G.box(0.06, 1.2, 0.08, 0.02), { p: [s * 0.25, 0.1, z], c: C.dark });
    for (let i = 0; i < 6; i++) P.add('metal', G.cyl(0.025, 0.025, 0.03, 6), { p: [s * 0.24, 0.55, -0.55 + i * 0.22], r: [0, 0, Math.PI / 2], c: C.bare });
    P.add('metal', G.box(0.2, 0.2, 0.9, 0.04), { p: [-s * 0.02, 0.0, 0], c: C.steel });
    P.build(bw);
    const E = new Parts(1);
    for (const z of [-0.22, 0.22]) E.add('g_blue', G.box(0.03, 0.7, 0.05, 0.01), { p: [s * 0.26, 0.2, z] });
    E.add('g_blue', G.box(0.03, 0.05, 0.5, 0.01), { p: [s * 0.26, 0.58, 0] });
    E.build(bw);
  }
  // generator spire
  const spire = bone('spire', body, [0, 0.85, -0.15]);
  {
    const P = new Parts(0.6);
    P.add('metal', G.lathe([[0.42, 0], [0.4, 0.12], [0.26, 0.3], [0.16, 0.36], [0.12, 0.36]], 20), { c: C.steel });
    P.add('metal', G.cyl(0.08, 0.1, 0.9, 12), { p: [0, 0.75, 0], c: C.dark });
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; P.add('paint', G.extrude([[0, 0], [0.3, 0], [0.12, 0.7], [0, 0.95]], 0.05, 0.015, 1), { p: [Math.cos(a) * 0.06, 0.28, Math.sin(a) * 0.06], r: [0, -a, 0], c: C.teal }); }
    P.add('metal', G.torus(0.17, 0.04, 6, 16), { p: [0, 1.06, 0], r: [Math.PI / 2, 0, 0], c: C.bare });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.4; P.add('metal', G.box(0.03, 0.22, 0.03, 0.005), { p: [Math.cos(a) * 0.15, 1.16, Math.sin(a) * 0.15], r: [Math.sin(a) * 0.3, 0, -Math.cos(a) * 0.3], c: C.bare }); }
    P.build(spire);
    const E = new Parts(1);
    E.add('g_blue', G.sphere(0.15, 16, 12), { p: [0, 1.23, 0] });
    E.add('g_blue', G.cyl(0.13, 0.13, 0.02, 16), { p: [0, 0.37, 0] });
    E.build(spire);
  }
  const rings = bone('rings', spire, [0, 0, 0]);
  {
    const P = new Parts(0.8);
    for (const [y, r] of [[0.5, 0.34], [0.69, 0.27], [0.88, 0.2]]) {
      P.pair('metal', () => G.box(r - 0.05, 0.03, 0.04, 0.01), { p: [r / 2 + 0.03, y, 0], c: C.bare });
    }
    P.build(rings);
    const E = new Parts(1);
    for (const [y, r] of [[0.5, 0.34], [0.69, 0.27], [0.88, 0.2]]) E.add('g_blue', G.torus(r, 0.035, 6, 28), { p: [0, y, 0], r: [Math.PI / 2, 0, 0] });
    E.build(rings);
  }
  // legs
  for (const [n, s, zs] of LEGS) {
    const yawB = bone('ly' + n, body, HIP(s, zs));
    const th = bone('lt' + n, yawB, [0, 0, 0]);
    {
      const P = new Parts(0.5);
      P.add('metal', G.cyl(0.2, 0.2, 0.42, 14), { r: [0, 0, Math.PI / 2], c: C.dark });
      P.add('paint', G.taper(0.36, 0.42, L1 - 0.1, 0.42, 0.48), { p: [0, -L1 / 2, 0], c: C.teal, flat: true });
      P.add('paint', G.plate(0.36, L1 - 0.2, 0.06, 0.06), { p: [0, -L1 / 2, 0.25], c: C.stone });
      P.add('metal', G.cyl(0.18, 0.18, 0.46, 14), { p: [0, -L1, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      P.build(th);
    }
    const sn = bone('ls' + n, th, [0, -L1, 0]);
    {
      const P = new Parts(0.5);
      P.add('metal', G.taper(0.3, 0.24, L2 - 0.1, 0.34, 0.28), { p: [0, -L2 / 2, 0], c: C.steel, flat: true });
      P.add('metal', G.box(0.36, 0.2, 0.38, 0.05), { p: [0, -0.12, 0], c: C.tealDk });
      P.add('dark', G.hose([[0.1, 0.05, -0.2], [0.14, -0.35, -0.24], [0.1, -L2 + 0.1, -0.18]], 0.04, 6), { c: C.black });
      P.add('metal', G.cyl(0.13, 0.13, 0.34, 12), { p: [0, -L2, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      P.build(sn);
    }
    const ft = bone('lf' + n, sn, [0, -L2, 0]);
    {
      const P = new Parts(0.5);
      P.add('metal', G.cyl(0.3, 0.36, FOOT, 16), { p: [0, -FOOT / 2, 0.04], c: C.dark });
      P.add('metal', G.cyl(0.22, 0.28, 0.1, 14), { p: [0, 0.02, 0.02], c: C.steel });
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; P.add('metal', G.box(0.12, 0.08, 0.16, 0.02), { p: [Math.sin(a) * 0.34, -FOOT + 0.04, 0.04 + Math.cos(a) * 0.34], r: [0, a, 0], c: C.bare }); }
      P.build(ft);
    }
  }
  return root;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _f = new THREE.Vector3();

export class BastionRig extends HeavyRig {
  constructor() {
    super('bastion', buildBastion);
    const B = this.B;
    this.gait = new Gait({ stride: 0.95, strideK: 0.3, maxStride: 1.5, duty: 0.66, lift: 0.26, offsets: [0, 0.5, 0.5, 0] });
    this.hitboxes = [
      hb(B.body, 0, 0.22, 0.95, 0.28, 'head'),
      hb(B.body, 0, 0.15, 0.2, 0.85, 'body'), hb(B.body, 0, 0.15, -0.55, 0.8, 'body'),
      hb(B.body, 0, -0.3, 0.6, 0.5, 'body'), hb(B.body, 0, -0.3, -0.6, 0.5, 'body'),
      hb(B.spire, 0, 0.3, 0, 0.42, 'body'), hb(B.spire, 0, 0.78, 0, 0.36, 'body'), hb(B.spire, 0, 1.12, 0, 0.28, 'body'),
    ];
    for (const n of ['L', 'R']) this.hitboxes.push(hb(B['bw' + n], 0, 0.45, 0.35, 0.45, 'body'), hb(B['bw' + n], 0, 0.45, -0.35, 0.45, 'body'), hb(B['bw' + n], 0, -0.25, 0.35, 0.45, 'body'), hb(B['bw' + n], 0, -0.25, -0.35, 0.45, 'body'));
    for (const [n] of LEGS) this.hitboxes.push(hb(B['lt' + n], 0, -L1 / 2, 0, 0.3, 'limb'), hb(B['ls' + n], 0, -L2 / 2, 0, 0.28, 'limb'), hb(B['lf' + n], 0, -0.05, 0.04, 0.32, 'limb'));
    this.muzzles = [B.eye];
    this.eyes = B.eye;
    this.ring = makeRing(0x60d0ff); this.root.add(this.ring); this.ringSt = { t: null };
    this.legs = LEGS.map(([n, s, zs]) => ({ y: B['ly' + n], t: B['lt' + n], s: B['ls' + n], f: B['lf' + n], rest: REST(s, zs), cur: new THREE.Vector3(...REST(s, zs)), front: zs > 0 }));
    this.stompT = -1; this.ringAng = 0; this.ringSpin = 1.4; this.surge = 0;
    this.jolt = { x: 0, v: 0 }; this.bwFlex = { x: 0, v: 0 };
    this.deathDuration = 5.6;
  }

  onAttack() { if (this.stompT < 0 || this.stompT > 0.5) this.stompT = 0; }

  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    const wind = a.state === 'windup' ? smooth(this.windP) : 0;
    // stomp: (windup rear) -> slam at 0.1 s -> settle
    let slam = 0, rear = wind;
    if (this.stompT >= 0) {
      const p0 = this.stompT; this.stompT += dt; const s = this.stompT;
      rear = Math.max(0, 1 - s / 0.1);
      slam = s >= 0.1 ? Math.max(0, 1 - (s - 0.1) / 0.6) : 0;
      if (p0 < 0.1 && s >= 0.1) {
        this.onStep?.(2, true); this.jolt.v -= 3.2; this.bwFlex.v += 3; this.ringSt.t = 0; this.surge = 1;
        this.dust ||= this.fx('smoke', 30);
        this.dust.emit(0, 0.25, 1.3, 10, { spread: 2.4, up: 0.7, life: 1.6, color: [0.5, 0.46, 0.4], jitter: 1.2 });
      }
      if (s > 0.9) this.stompT = -1;
    }
    const busy = this.stompT >= 0;
    g.update(dt, busy || a.state === 'windup' ? 0 : a.speed || 0);
    for (let i = 0; i < 4; i++) if (g.feet[i].landed) { this.onStep?.(i, true); this.jolt.v -= 0.6 * g.w; this.bwFlex.v += 0.5 * g.w; }
    spring(this.jolt, 0, 45, 8, dt); spring(this.bwFlex, 0, 60, 6, dt);
    this.surge = Math.max(0, this.surge - dt * 1.5);
    const w = g.w, ph = g.p * TAU;
    const fl = this.flinchAmt(), stun = a.stunned ? 1 : 0, jit = stun ? noise1(t * 18) * 0.03 : 0;
    const bob = 0.06 * w * (0.5 + 0.5 * Math.cos(2 * ph));
    B.body.position.set(0.03 * w * Math.sin(ph), BODY_Y - bob + this.jolt.x * 0.05 + rear * 0.16 - slam * 0.14 + Math.sin(t * 1.5) * 0.01, -rear * 0.12 + slam * 0.1);
    B.body.rotation.set(-rear * 0.32 + slam * 0.12 - fl * 0.06 + jit, 0.04 * w * Math.sin(ph), 0.035 * w * Math.sin(ph + 0.6) + jit);
    for (const [s, n] of [[1, 'L'], [-1, 'R']]) B['bw' + n].rotation.z = s * (this.bwFlex.x * 0.04 + slam * 0.04);
    // spire: counter-rotating coils, pulse, surge flare on stomp
    const tgtSpin = stun ? (Math.random() < 0.3 ? 0 : 3) : 1.4 + wind * 4 + this.surge * 5;
    this.ringSpin = damp(this.ringSpin, tgtSpin, 3, dt);
    this.ringAng += this.ringSpin * dt;
    B.rings.rotation.y = this.ringAng;
    B.spire.rotation.set(-B.body.rotation.x * 0.35 + this.jolt.x * 0.02, 0, -B.body.rotation.z * 0.5);
    const pulse = 1.1 + 0.5 * Math.sin(t * 2.6) + 0.15 * Math.sin(t * 7.3);
    this.inst.setGlow(stun ? (Math.random() < 0.5 ? 0.2 : 2.2) : pulse + wind * 0.8 + this.surge * 1.5, 'g_blue');
    this.inst.setGlow(stun ? Math.random() * 1.5 : 1 + wind * 0.6, 'g_red');
    // legs: feet planted (front pair lifted when rearing, slammed down on the stomp)
    this.root.updateMatrixWorld(true);
    for (let i = 0; i < 4; i++) {
      const L = this.legs[i], f = g.feet[i];
      _f.set(L.rest[0], L.rest[1] + f.y, L.rest[2] + f.z);
      if (L.front) { _f.y += rear * 0.6; _f.z += rear * 0.15 + slam * 0.08; }
      L.cur.copy(_f);
      splayLeg(this.root, L.y, L.t, L.s, L.f, L1, L2, _f, true);
    }
    tickRing(this.ring, this.ringSt, dt, 0, 1.3, 4.5, 0.55);
  }

  onDie() {
    this.setupFall(0.9, _v.set(this._impulse.x, 0, this._impulse.z).normalize());
    this.fire = this.fx('fire', 40);
    this.smoke = this.fx('smoke', 40);
    this.sparks = this.fx('spark', 90);
    this.stage = 0;
    this.y0 = this.B.body.position.y;
    this.ring.visible = false;
    this._spireSide = this._impulse.x >= 0 ? -1 : 1;
  }

  deathUpdate(dt, t) {
    const B = this.B;
    // 0-1.0 generator overload: coils spin up, orb flickers, arcs of sparks
    this.ringSpin = t < 1.0 ? this.ringSpin + dt * 25 : damp(this.ringSpin, 0, 2, dt);
    this.ringAng += this.ringSpin * dt; B.rings.rotation.y = this.ringAng;
    if (t < 1.0) {
      this.inst.setGlow(Math.random() < 0.5 ? 0.2 : 3.5, 'g_blue');
      if (Math.random() < dt * 20) emitAt(this, this.sparks, B.spire, 5, { spread: 2.5, up: 2.5, life: 0.5, color: [0.5, 0.85, 1] }, 0, 1.0, 0);
    }
    if (this.stage === 0 && t >= 1.0) {
      this.stage = 1; this.onStep?.(3, true);
      emitAt(this, this.sparks, B.spire, 60, { spread: 6, up: 5, life: 0.8, color: [0.6, 0.9, 1] }, 0, 1.3, 0);
      emitAt(this, this.smoke, B.spire, 10, { spread: 1.5, up: 1.5, life: 2.5, color: [0.32, 0.32, 0.33], jitter: 0.6 }, 0, 0.8, 0);
    }
    // the snapped spire keels over onto the deck (hinged at its collar), with a small bounce
    if (t > 1.0) {
      const k = clamp((t - 1.0) / 0.7, 0, 1);
      const fallA = k < 1 ? easeIn(k) * 1.25 : 1.25 - Math.sin(Math.min(1, (t - 1.7) / 0.3) * Math.PI) * 0.12 * Math.exp(-(t - 1.7) * 3);
      B.spire.rotation.set(0, 0, this._spireSide * fallA);
    }
    // 1.0-2.2 legs buckle, body slumps
    const slump = easeIn(clamp((t - 1.0) / 1.2, 0, 1));
    B.body.position.y = lerp(this.y0, 0.68, slump);
    B.body.rotation.x = damp(B.body.rotation.x, 0.06, 3, dt);
    this.root.updateMatrixWorld(true);
    for (let i = 0; i < 4; i++) {
      const L = this.legs[i];
      _f.copy(L.cur); _f.x *= 1 + slump * 0.35; _f.z *= 1 + slump * 0.25; _f.y = FOOT;
      splayLeg(this.root, L.y, L.t, L.s, L.f, L1, L2, _f, true);
    }
    const ang = t > 1.6 ? easeIn(clamp((t - 1.6) / 0.6, 0, 1)) * 0.18 : 0;
    const sink = t > 4.6 ? (t - 4.6) * 1.0 : 0;
    this.topple(this._fallAxis, ang, this._pivot, sink);
    if (this.stage === 1 && t >= 2.2) {
      this.stage = 2; this.onStep?.(4, true);
      this.wreck.add(B.bwL, _v.set(2.2, 1.5, 0.3), _w.set(0, 0, -2.5), 0.25, { bounce: 0.15 });
      this.wreck.add(B.bwR, _v.set(-2.2, 1.2, -0.3), _w.set(0, 0, 2.5), 0.25, { bounce: 0.15 });
      emitAt(this, this.smoke, B.body, 14, { spread: 3, up: 0.8, life: 2.8, color: [0.45, 0.42, 0.38], jitter: 1.5 }, 0, -0.3, 0);
    }
    if (t > 1.2 && t < 5.0) {
      if (Math.random() < dt * 14) emitAt(this, this.fire, B.body, 1, { spread: 0.4, up: 1.3, life: 0.8, color: [1, 0.45, 0.12], jitter: 0.8 }, 0, 0.7, -0.15);
      if (Math.random() < dt * 8) emitAt(this, this.smoke, B.body, 1, { spread: 0.5, up: 2.2, life: 2.8, color: [0.17, 0.16, 0.15], jitter: 0.8 }, 0, 0.8, -0.15);
      if (Math.random() < dt * 6) emitAt(this, this.sparks, B.body, 4, { spread: 2, up: 2, life: 0.4, color: [0.5, 0.85, 1] }, 0, 0.8, -0.15);
    }
    if (t >= 1.0) this.inst.setGlow(Math.max(0, 0.8 - (t - 1.0) * 0.5) * (Math.random() < 0.2 ? 0.2 : 1), 'g_blue');
    this.inst.setGlow(t < 1.2 ? (Math.random() < 0.5 ? 0.1 : 1.6) : Math.max(0, 1 - (t - 1.2)), 'g_red');
    this.inst.setScorch(clamp((t - 1) * 0.3, 0, 0.6));
    if (sink) for (const it of this.wreck.items) it.obj.position.y -= dt * 1.0;
    if (t > this.deathDuration) this.deathDone = true;
  }
}
