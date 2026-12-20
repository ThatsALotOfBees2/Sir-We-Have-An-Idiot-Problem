// Flying robots: mender (hover medic drone), drone (wasp), overseer (command ship boss).
// Built around local y = 0 (EnemyManager lifts root to hoverHeight). Deaths spiral down to the real ground
// (root-local y = -hover height) and crash into debris.
import * as THREE from 'three';
import { G, Parts, bone, hb, clamp, lerp, smooth, damp, spring, easeIn, easeOut, noise1, TAU } from './heavyKit.js';
import { HeavyRig } from './heavyRig.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

/** Shared flyer behaviour: banking from yaw rate, pitch from speed, spiral-down death. */
class FlyerRig extends HeavyRig {
  constructor(id, build) {
    super(id, build);
    this.prevYaw = null; this.bank = { x: 0, v: 0 }; this.tilt = { x: 0, v: 0 };
  }
  flight(dt, a, { bankK = 0.25, pitchK = 0.06, maxBank = 0.45, maxPitch = 0.3 } = {}) {
    const yaw = this.root.rotation.y;
    let wy = 0;
    if (this.prevYaw != null) { let d = yaw - this.prevYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); wy = clamp(d / Math.max(dt, 1e-4), -3, 3); }
    this.prevYaw = yaw;
    spring(this.bank, clamp(-wy * bankK * Math.max(0.5, a.speed || 0), -maxBank, maxBank), 20, 6, dt);
    spring(this.tilt, clamp((a.moving ? a.speed || 0 : 0) * pitchK, 0, maxPitch), 12, 5, dt);
  }
  /** Spiral fall: returns true once on the impact frame. Uses this.fallV/fallY on body. */
  fall(dt, { g = 14, spin = 3, tumble = 0.8 } = {}) {
    if (this.landed) return false;
    this.fallV = (this.fallV || 0) - g * dt;
    this.body.position.y += this.fallV * dt;
    this.body.position.x += this._fallDir.x * dt * 2.2; this.body.position.z += this._fallDir.z * dt * 2.2;
    this.root.rotation.y += spin * dt;
    this.body.rotation.x = damp(this.body.rotation.x, tumble, 1.5, dt);
    this.body.rotation.z += dt * spin * 0.25;
    if (this.body.position.y <= this.groundY + this.crashH) {
      this.body.position.y = this.groundY + this.crashH; this.landed = true; this.landT = this.deathT;
      return true;
    }
    return false;
  }
  onDie() {
    this.setupFall(0);
    this.fallV = 0.5; this.landed = false;
    this.crashH = this.height * 0.25;
    this.embers = this.fx('ember', this.typeId === 'overseer' ? 120 : 40);
    this.smoke = this.fx(this.typeId === 'overseer' ? 'smokebig' : 'smoke', this.typeId === 'overseer' ? 40 : 20);
    this.onDieFlyer?.();
  }
  emitBody(sys, n, opts, x = 0, y = 0, z = 0) {
    const p = this.localPos(this.body, _v, x, y, z);
    sys.emit(p.x, Math.max(this.groundY + 0.2, p.y), p.z, n, opts);
  }
}

// ======================================================================= MENDER
const CM = { white: 0xd6dad4, teal: 0x2d8a84, steel: 0x50565e, dark: 0x262a2e, bare: 0x9aa0a6, black: 0x151617 };
function buildMender() {
  const root = new THREE.Group();
  const body = bone('hover', root, [0, 0, 0]);
  {
    const P = new Parts(3);
    P.add('paint', G.lathe([[0.0, -0.3], [0.16, -0.28], [0.3, -0.16], [0.35, 0.0], [0.32, 0.14], [0.22, 0.26], [0.08, 0.31], [0, 0.31]], 24), { s: [1, 1, 1.15], c: CM.white });
    P.add('paint', G.torus(0.35, 0.035, 8, 28), { r: [Math.PI / 2, 0, 0], s: [1, 1.15, 1], c: CM.teal });
    P.add('metal', G.cyl(0.2, 0.24, 0.08, 18), { p: [0, -0.28, 0], c: CM.steel });
    P.pair('metal', () => G.box(0.36, 0.08, 0.14, 0.03), { p: [0.4, 0.06, 0], c: CM.steel });
    P.add('metal', G.cyl(0.012, 0.012, 0.36, 5), { p: [-0.1, 0.45, -0.15], r: [-0.3, 0, 0.15], c: CM.bare });
    P.add('metal', G.sphere(0.025, 6, 4), { p: [-0.125, 0.62, -0.2], c: CM.bare });
    P.add('hazard', G.box(0.16, 0.04, 0.2, 0.01), { p: [0, 0.29, -0.15], c: 0xffffff });
    // med cross panel on top
    P.add('paint', G.box(0.18, 0.02, 0.06, 0.005), { p: [0, 0.31, 0.05], c: CM.teal });
    P.add('paint', G.box(0.06, 0.02, 0.18, 0.005), { p: [0, 0.31, 0.05], c: CM.teal });
    P.decal(1, 0.14, 0.14, { p: [0.33, 0, -0.12], r: [0, Math.PI / 2 - 0.3, 0] });
    // sensor head
    P.add('metal', G.sphere(0.14, 16, 12), { p: [0, 0.04, 0.33], c: CM.dark });
    P.add('metal', G.torus(0.09, 0.02, 6, 16), { p: [0, 0.04, 0.45], c: CM.bare });
    // emitter dish underneath
    P.add('metal', G.lathe([[0.05, 0], [0.16, -0.02], [0.2, -0.08], [0.18, -0.09], [0.12, -0.05], [0.05, -0.04]], 18), { p: [0, -0.31, 0], c: CM.steel });
    P.build(body);
    const E = new Parts(1);
    E.add('g_red', G.cyl(0.055, 0.055, 0.02, 14), { p: [0, 0.04, 0.46], r: [Math.PI / 2, 0, 0] });
    E.add('g_green', G.sphere(0.07, 12, 8), { p: [0, -0.37, 0] });
    E.add('g_green', G.torus(0.355, 0.012, 4, 32), { p: [0, -0.04, 0], r: [Math.PI / 2, 0, 0], s: [1, 1.15, 1] });
    E.build(body);
  }
  bone('eye', body, [0, 0.04, 0.47]);
  bone('emit', body, [0, -0.38, 0]);
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const duct = bone('duct' + n, body, [s * 0.62, 0.06, 0]);
    const P = new Parts(1.6);
    P.add('paint', G.lathe([[0.2, -0.08], [0.24, -0.06], [0.25, 0.06], [0.22, 0.09], [0.19, 0.08], [0.18, -0.06]], 24), { c: CM.white });
    P.add('metal', G.torus(0.2, 0.015, 4, 24), { p: [0, -0.07, 0], r: [Math.PI / 2, 0, 0], c: CM.teal });
    P.add('metal', G.cyl(0.04, 0.04, 0.1, 10), { c: CM.dark });
    P.add('metal', G.box(0.36, 0.02, 0.03, 0.005), { p: [0, -0.05, 0], c: CM.steel });
    P.add('metal', G.box(0.03, 0.02, 0.36, 0.005), { p: [0, -0.05, 0], c: CM.steel });
    P.build(duct);
    const rot = bone('rot' + n, duct, [0, 0.02, 0]);
    const R = new Parts(2);
    for (let i = 0; i < 3; i++) R.add('metal', G.box(0.17, 0.008, 0.05, 0.003, 1), { p: [Math.cos((i / 3) * TAU) * 0.1, 0, Math.sin((i / 3) * TAU) * 0.1], r: [0.3, -(i / 3) * TAU, 0], c: CM.dark });
    R.add('blur', G.cyl(0.19, 0.19, 0.005, 20), {});
    R.build(rot);
    // repair arms
    const sh = bone('arm' + n, body, [s * 0.14, -0.2, 0.12]);
    const A = new Parts(2);
    A.add('metal', G.sphere(0.045, 10, 8), { c: CM.dark });
    A.add('metal', G.cyl(0.025, 0.02, 0.24, 8), { p: [0, -0.12, 0], c: CM.steel });
    A.add('paint', G.box(0.05, 0.12, 0.05, 0.01), { p: [0, -0.1, 0.02], c: CM.teal });
    A.build(sh);
    const fa = bone('fore' + n, sh, [0, -0.24, 0]);
    const F = new Parts(2);
    F.add('metal', G.sphere(0.035, 8, 6), { c: CM.dark });
    F.add('metal', G.cyl(0.02, 0.016, 0.2, 8), { p: [0, -0.1, 0], c: CM.bare });
    if (s > 0) { F.pair('metal', () => G.box(0.012, 0.07, 0.025, 0.004), { p: [0.02, -0.23, 0], r: [0, 0, 0.3], c: CM.dark }); }
    else { F.add('metal', G.cone(0.025, 0.07, 8), { p: [0, -0.24, 0], r: [Math.PI, 0, 0], c: CM.dark }); }
    F.build(fa);
    const T = new Parts(1); T.add('g_green', G.sphere(0.02, 8, 6), { p: [0, -0.27, 0] }); T.build(fa);
  }
  return root;
}

export class MenderRig extends FlyerRig {
  constructor() {
    super('mender', buildMender);
    const B = this.B;
    this.hitboxes = [hb(B.hover, 0, 0, 0, 0.42, 'body'), hb(B.hover, 0, 0.04, 0.36, 0.16, 'head'), hb(B.ductL, 0, 0, 0, 0.22, 'limb'), hb(B.ductR, 0, 0, 0, 0.22, 'limb')];
    this.muzzles = [B.emit];
    this.eyes = B.eye;
    this.rotA = 0; this.pulse = 0;
    this.deathDuration = 3.2;
  }
  onAttack() { this.pulse = 1; }
  animate(dt, a) {
    const B = this.B, t = this.time;
    this.flight(dt, a, { bankK: 0.2, pitchK: 0.07 });
    const fl = this.flinchAmt(), stun = a.stunned ? 1 : 0;
    B.hover.position.set(noise1(t * 0.7) * 0.05, Math.sin(t * 2.1) * 0.06 + noise1(t * 1.3 + 4) * 0.03, 0);
    B.hover.rotation.set(this.tilt.x + Math.sin(t * 1.4) * 0.04 - fl * 0.3 + (stun ? noise1(t * 25) * 0.15 : 0), Math.sin(t * 0.5) * 0.2, this.bank.x + Math.sin(t * 1.1) * 0.04);
    this.rotA += dt * (stun ? 8 : 40);
    B.rotL.rotation.y = this.rotA; B.rotR.rotation.y = -this.rotA * 1.03;
    B.ductL.rotation.x = B.ductR.rotation.x = -this.tilt.x * 0.8;
    B.ductL.rotation.z = -this.bank.x * 0.5; B.ductR.rotation.z = -this.bank.x * 0.5;
    // repair arms: slow tool work, reaching forward with each heal pulse (heal ticks ~1 s)
    const work = (Math.sin(t * 1.0) * 0.5 + 0.5);
    for (const [n, s, ph] of [['L', 1, 0], ['R', -1, 1.7]]) {
      B['arm' + n].rotation.set(-0.5 - work * 0.5 + Math.sin(t * 3 + ph) * 0.15, 0, s * (0.25 + Math.sin(t * 2.3 + ph) * 0.1));
      B['fore' + n].rotation.set(-0.7 - work * 0.4 + Math.sin(t * 4.1 + ph) * 0.2, Math.sin(t * 5 + ph) * 0.3, 0);
    }
    this.pulse = Math.max(0, this.pulse - dt * 2);
    const hp = 0.8 + 0.5 * Math.sin(t * 4) * 0.5 + 0.5 + this.pulse;
    this.inst.setGlow(hp * 0.8, 'g_green');
    this.inst.setGlow(stun ? Math.random() * 1.3 : 1, 'g_red');
  }
  deathUpdate(dt, t) {
    const B = this.B;
    this.rotA += dt * Math.max(0, 30 - t * 20);
    B.rotL.rotation.y = this.rotA; B.rotR.rotation.y = -this.rotA;
    if (Math.random() < dt * 14) this.emitBody(this.smoke, 1, { spread: 0.2, up: 0.6, life: 1.4, color: [0.2, 0.2, 0.2], jitter: 0.2 });
    if (Math.random() < dt * 10) this.emitBody(this.embers, 2, { spread: 1, up: 1, life: 0.5, color: [0.5, 1, 0.6] });
    if (this.fall(dt, { g: 11, spin: 5, tumble: 0.9 })) {
      this.onStep?.(3, false);
      this.emitBody(this.embers, 30, { spread: 3, up: 3, life: 0.7 });
      this.emitBody(this.smoke, 8, { spread: 1, up: 1, life: 1.6, color: [0.25, 0.25, 0.25], jitter: 0.4 });
      const fd = this._fallDir;
      this.wreck.add(B.ductL, _v.set(fd.x * 2 + 2, 3, fd.z * 2), _w.set(6, 2, 3), 0.2);
      this.wreck.add(B.ductR, _v.set(fd.x * 2 - 2, 2.5, fd.z * 2 + 1), _w.set(2, 5, 4), 0.2);
      this.wreck.add(B.armL, _v.set(1, 2, 1.5), _w.set(5, 1, 3), 0.1);
    }
    if (this.landed) {
      const lt = t - this.landT;
      this.body.rotation.x = damp(this.body.rotation.x, 1.3, 6, dt);
      if (lt > 1.4) { this.body.position.y -= dt * 0.8; for (const it of this.wreck.items) it.obj.position.y -= dt * 0.8; }
    }
    this.inst.setGlow(Math.max(0, 1 - t * 0.7), 'g_green');
    this.inst.setGlow(t < 0.8 ? (Math.random() < 0.5 ? 0.1 : 1.3) : 0, 'g_red');
    this.inst.setScorch(clamp(t * 0.4, 0, 0.6));
    if ((this.landed && t - this.landT > 2.2) || t > 7) this.deathDone = true;
  }
}

// ======================================================================= WASP DRONE
const CD = { yellow: 0xf0c418, black: 0x1c1d20, steel: 0x4a4f56, bare: 0x9aa0a6, wing: 0x8fa0b0 };
const ROTORS = [[0.34, 0.24], [-0.34, 0.24], [0.36, -0.14], [-0.36, -0.14]];
function buildDrone() {
  const root = new THREE.Group();
  const th = bone('thorax', root, [0, 0, 0]);
  {
    const P = new Parts(2.5);
    P.add('paint', G.lathe([[0, -0.2], [0.08, -0.19], [0.13, -0.12], [0.15, 0], [0.13, 0.12], [0.08, 0.18], [0, 0.2]], 18), { r: [Math.PI / 2, 0, 0], s: [1, 0.85, 1], c: CD.black });
    P.add('paint', G.lathe([[0.152, -0.06], [0.152, 0.06]], 18), { r: [Math.PI / 2, 0, 0], s: [1, 0.85, 1], c: CD.yellow });
    // rotor arms
    for (const [x, z] of ROTORS) {
      const len = Math.hypot(x, z), a = Math.atan2(x, z);
      P.add('metal', G.box(0.03, 0.025, len, 0.008), { p: [x / 2, 0.06, z / 2], r: [0, a, 0], c: CD.steel });
      P.add('metal', G.cyl(0.04, 0.035, 0.06, 10), { p: [x, 0.08, z], c: CD.black });
      P.add('paint', G.lathe([[0.075, -0.015], [0.085, 0], [0.085, 0.02], [0.075, 0.025]], 16), { p: [x, 0.1, z], c: CD.yellow });
    }
    // dangling legs
    for (const s of [1, -1]) for (const z of [0.08, 0, -0.08]) P.add('dark', G.tube([[s * 0.1, -0.08, z], [s * 0.2, -0.12, z + 0.02], [s * 0.21, -0.24, z + 0.05], [s * 0.18, -0.3, z + 0.08]], 0.008, 6, 4), { c: CD.black });
    // head + mandible guns
    P.add('paint', G.sphere(0.11, 16, 12), { p: [0, 0.01, 0.24], s: [1.05, 0.9, 1], c: CD.black });
    P.pair('metal', () => G.cyl(0.018, 0.018, 0.14, 8), { p: [0.05, -0.06, 0.34], r: [Math.PI / 2, 0, 0], c: CD.steel });
    P.pair('metal', () => G.box(0.04, 0.03, 0.08, 0.01), { p: [0.05, -0.05, 0.27], c: CD.black });
    P.add('hazard', G.box(0.08, 0.02, 0.1, 0.005), { p: [0, 0.13, -0.02], c: 0xffffff });
    P.build(th);
    const E = new Parts(1);
    E.pair('g_red', () => G.sphere(0.055, 12, 8), { p: [0.065, 0.035, 0.3], s: [0.8, 1, 0.9] });
    E.pair('g_orange', () => G.cyl(0.012, 0.012, 0.01, 8), { p: [0.05, -0.06, 0.41], r: [Math.PI / 2, 0, 0] });
    E.build(th);
  }
  bone('eye', th, [0, 0.035, 0.34]);
  bone('gun', th, [0, -0.06, 0.42]);
  const ab = bone('abdomen', th, [0, -0.01, -0.17]);
  {
    const P = new Parts(2.5);
    const segs = [[0.11, 0], [0.13, -0.08], [0.125, -0.17], [0.1, -0.25], [0.07, -0.32], [0.04, -0.37]];
    for (let i = 0; i < segs.length - 1; i++) {
      const [r0, z0] = segs[i], [r1, z1] = segs[i + 1];
      P.add(i % 2 ? 'paint' : 'hazard', G.cyl(r1, r0, z0 - z1, 14), { p: [0, 0, (z0 + z1) / 2], r: [Math.PI / 2, 0, 0], c: i % 2 ? CD.yellow : 0xffffff, uvMul: [3, 1] });
    }
    P.add('metal', G.cone(0.025, 0.12, 8), { p: [0, 0, -0.43], r: [-Math.PI / 2, 0, 0], c: CD.bare });
    P.build(ab);
    const E = new Parts(1); E.add('g_amber', G.sphere(0.03, 8, 6), { p: [0, -0.06, -0.24] }); E.build(ab);
  }
  ROTORS.forEach(([x, z], i) => {
    const r = bone('rotor' + i, th, [x, 0.13, z]);
    const P = new Parts(3);
    P.add('metal', G.box(0.26, 0.006, 0.035, 0.002, 1), { r: [0.25, 0, 0], c: CD.black });
    P.add('blur', G.cyl(0.13, 0.13, 0.004, 18), {});
    P.build(r);
  });
  // vestigial wings (fold/flutter)
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const w = bone('wing' + n, th, [s * 0.08, 0.12, -0.05]);
    const P = new Parts(3);
    P.add('glass', G.extrude([[0, 0], [0.32, 0.05], [0.36, 0.0], [0.3, -0.06], [0.05, -0.04]], 0.006, 0), { s: [s, 1, 1], r: [Math.PI / 2, 0, 0] });
    P.build(w);
  }
  return root;
}

export class DroneRig extends FlyerRig {
  constructor() {
    super('drone', buildDrone);
    const B = this.B;
    this.hitboxes = [hb(B.thorax, 0, 0, 0, 0.26, 'body'), hb(B.thorax, 0, 0.01, 0.25, 0.13, 'head'), hb(B.abdomen, 0, 0, -0.2, 0.15, 'body')];
    this.muzzles = [B.gun];
    this.eyes = B.eye;
    this.rotA = 0; this.kick = 0;
    this.deathDuration = 2.6;
  }
  onAttack() { this.kick = 1; }
  animate(dt, a) {
    const B = this.B, t = this.time;
    this.flight(dt, a, { bankK: 0.35, pitchK: 0.05, maxBank: 0.7 });
    const stun = a.stunned ? 1 : 0, fl = this.flinchAmt();
    const wind = a.state === 'windup' ? smooth(this.windP) : 0;
    this.kick = Math.max(0, this.kick - dt * 8);
    // twitchy insect hover
    B.thorax.position.set(noise1(t * 2.3) * 0.08, Math.sin(t * 5.3) * 0.03 + noise1(t * 1.7 + 9) * 0.06, noise1(t * 1.9 + 3) * 0.05 - this.kick * 0.05);
    B.thorax.rotation.set(this.tilt.x - wind * 0.15 - this.kick * 0.15 - fl * 0.4 + (stun ? noise1(t * 30) * 0.3 : 0), noise1(t * 0.8) * 0.15, this.bank.x + noise1(t * 2.7) * 0.06 + (stun ? noise1(t * 27 + 4) * 0.3 : 0));
    // abdomen pumps; curls under to aim the stinger during windup
    B.abdomen.rotation.x = 0.15 + Math.sin(t * 7) * 0.06 + wind * 0.6 - this.tilt.x * 0.5;
    B.abdomen.rotation.y = Math.sin(t * 3.1) * 0.12;
    this.rotA += dt * (stun ? 10 : 70);
    for (let i = 0; i < 4; i++) B['rotor' + i].rotation.y = (i % 2 ? -1 : 1) * this.rotA + i;
    B.wingL.rotation.z = 0.2 + Math.sin(t * 60) * 0.15; B.wingR.rotation.z = -0.2 - Math.sin(t * 60) * 0.15;
    this.inst.setGlow(stun ? Math.random() * 1.4 : 1 + wind * 0.8, 'g_red');
    this.inst.setGlow(0.5 + wind * 1.5 + this.kick * 2, 'g_orange');
  }
  deathUpdate(dt, t) {
    const B = this.B;
    this.rotA += dt * Math.max(0, 50 - t * 40);
    for (let i = 0; i < 4; i++) B['rotor' + i].rotation.y = (i % 2 ? -1 : 1) * this.rotA + i;
    if (Math.random() < dt * 16) this.emitBody(this.smoke, 1, { spread: 0.2, up: 0.5, life: 1.2, color: [0.18, 0.18, 0.18], jitter: 0.1 });
    if (Math.random() < dt * 14) this.emitBody(this.embers, 1, { spread: 1, up: 1, life: 0.4 });
    if (this.fall(dt, { g: 16, spin: 9, tumble: 1.2 })) {
      this.onStep?.(3, false);
      this.emitBody(this.embers, 24, { spread: 2.5, up: 3, life: 0.6 });
      this.emitBody(this.smoke, 6, { spread: 0.6, up: 1, life: 1.4, color: [0.22, 0.22, 0.22], jitter: 0.3 });
      const fd = this._fallDir;
      this.wreck.add(B.abdomen, _v.set(fd.x * 2 + 1, 2.5, fd.z * 2), _w.set(8, 2, 5), 0.1);
      this.wreck.add(B.rotor0, _v.set(2, 3, 1), _w.set(3, 20, 2), 0.05);
      this.wreck.add(B.rotor3, _v.set(-1.5, 2.5, -1), _w.set(2, 18, 6), 0.05);
    }
    if (this.landed) {
      this.body.rotation.z = damp(this.body.rotation.z, 1.4, 5, dt);
      if (t - this.landT > 1.2) { this.body.position.y -= dt * 0.6; for (const it of this.wreck.items) it.obj.position.y -= dt * 0.6; }
    }
    this.inst.setGlow(t < 0.5 ? (Math.random() < 0.5 ? 0.1 : 1.4) : Math.max(0, 1 - t), 'g_red');
    this.inst.setGlow(0, 'g_orange');
    this.inst.setScorch(clamp(t * 0.5, 0, 0.6));
    if ((this.landed && t - this.landT > 1.9) || t > 6) this.deathDone = true;
  }
}

// ======================================================================= OVERSEER
const CO = { hull: 0x3e4550, hullLt: 0x5f6873, accent: 0x7a2030, steel: 0x40464e, dark: 0x1f2226, bare: 0x949aa2, black: 0x121315 };
function buildOverseer() {
  const root = new THREE.Group();
  const hull = bone('hull', root, [0, 0, 0]);
  const plan = [[0, 3.35], [0.75, 2.85], [1.4, 1.7], [3.3, 0.35], [3.45, -0.55], [2.9, -1.6], [1.6, -2.0], [1.05, -2.6], [-1.05, -2.6], [-1.6, -2.0], [-2.9, -1.6], [-3.45, -0.55], [-3.3, 0.35], [-1.4, 1.7], [-0.75, 2.85]];
  const toXY = (pts, k = 1) => pts.map(([x, z]) => [x * k, -z * k]);
  {
    const P = new Parts(0.7);
    // main wing body: two stacked bevelled slabs give a lens-shaped cross-section
    P.add('paint', G.extrude(toXY(plan), 0.55, 0.2, 3), { p: [0, -0.05, 0], r: [-Math.PI / 2, 0, 0], c: CO.hull });
    P.add('paint', G.extrude(toXY(plan, 0.78), 0.5, 0.16, 3), { p: [0, 0.38, -0.1], r: [-Math.PI / 2, 0, 0], c: CO.hullLt });
    P.add('metal', G.extrude(toXY(plan, 0.7), 0.4, 0.12, 2), { p: [0, -0.45, -0.1], r: [-Math.PI / 2, 0, 0], c: CO.steel });
    // spine + bridge tower
    // command module: sleek capsule bridge on a raised spine
    P.add('paint', G.extrude([[-0.5, 0], [0.5, 0], [0.34, 0.4], [-0.34, 0.4]], 2.6, 0.1), { p: [0, 0.6, -0.9], c: CO.accent });
    P.add('paint', G.capsule(0.55, 1.5, 6, 16), { p: [0, 1.05, -0.9], r: [Math.PI / 2, 0, 0], s: [1.15, 1, 0.75], c: CO.hullLt });
    P.add('metal', G.torus(0.6, 0.05, 6, 24), { p: [0, 1.05, -0.3], s: [1.1, 0.75, 1], c: CO.dark });
    P.add('metal', G.torus(0.6, 0.05, 6, 24), { p: [0, 1.05, -1.5], s: [1.1, 0.75, 1], c: CO.dark });
    P.add('metal', G.box(0.9, 0.16, 0.34, 0.06), { p: [0, 1.22, 0.05], r: [0.5, 0, 0], c: CO.black });
    // swept dorsal fins
    P.pair('paint', () => G.extrude([[0, 0], [1.4, 0], [1.9, 1.1], [1.5, 1.15], [0.6, 0.35]], 0.12, 0.04), { p: [0.9, 0.55, -1.0], r: [0, Math.PI / 2, -0.3], c: CO.accent });
    // forward prongs
    P.pair('paint', () => G.taper(0.25, 0.55, 1.6, 0.25, 0.5), { p: [1.75, 0.0, 2.05], r: [Math.PI / 2, 0, 0.0], c: CO.hullLt, flat: true });
    P.pair('metal', () => G.cone(0.12, 0.5, 8), { p: [1.75, 0.0, 3.05], r: [Math.PI / 2, 0, 0], c: CO.bare });
    P.add('metal', G.cyl(0.04, 0.04, 1.4, 6), { p: [0.3, 1.8, -1.3], c: CO.bare });
    P.add('metal', G.cyl(0.03, 0.03, 0.9, 6), { p: [-0.35, 1.6, -1.4], c: CO.bare });
    P.add('metal', G.lathe([[0, 0], [0.35, 0.08], [0.38, 0.12]], 16), { p: [-0.35, 2.05, -1.4], r: [0.5, 0, 0], c: CO.steel });
    // wing armour bands + hazard leading edges
    P.pair('paint', () => G.box(1.6, 0.1, 0.7, 0.04), { p: [2.1, 0.25, -0.2], r: [0, 0.25, 0], c: CO.accent });
    P.pair('hazard', () => G.box(1.9, 0.12, 0.14, 0.02), { p: [2.35, 0.0, 1.03], r: [0, 0.6, 0], c: 0xffffff, uvMul: [8, 1] });
    P.pair('metal', () => G.box(0.5, 0.25, 1.2, 0.06), { p: [3.0, -0.05, -0.6], c: CO.steel });
    // nose sensor ring
    P.add('metal', G.box(1.1, 0.24, 0.3, 0.06), { p: [0, 0.1, 2.9], r: [0, 0, 0], c: CO.black });
    // underside: core cradle + hangar frame
    P.add('metal', G.torus(0.72, 0.14, 10, 28), { p: [0, -0.62, 0.3], r: [Math.PI / 2, 0, 0], c: CO.dark });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; P.add('metal', G.box(0.2, 0.5, 0.2, 0.04), { p: [Math.cos(a) * 0.8, -0.65, 0.3 + Math.sin(a) * 0.8], r: [0, -a, 0], c: CO.steel }); }
    P.add('metal', G.box(1.9, 0.5, 1.7, 0.06), { p: [0, -0.62, -1.3], c: CO.dark });
    P.add('metal', G.box(1.5, 0.3, 1.4, 0.02), { p: [0, -0.68, -1.3], c: CO.black });
    P.decal(11, 0.9, 0.9, { p: [1.6, 0.635, -0.9], r: [-Math.PI / 2, 0, 0.25] });
    P.decal(5, 0.8, 0.8, { p: [-1.6, 0.635, -0.9], r: [-Math.PI / 2, 0, -0.25] });
    P.decal(0, 0.6, 0.4, { p: [0, -0.656, 1.2], r: [Math.PI / 2, 0, Math.PI] });
    P.build(hull);
    const E = new Parts(1);
    E.add('g_red', G.box(0.9, 0.08, 0.02, 0.01), { p: [0, 0.1, 3.06] });
    E.pair('g_red', () => G.sphere(0.07, 8, 6), { p: [3.45, 0.05, -0.55] });
    E.pair('g_red', () => G.sphere(0.06, 8, 6), { p: [1.75, 0.15, 2.7] });
    E.add('g_red', G.box(1.0, 0.05, 0.02, 0.01), { p: [0, 1.24, 0.22], r: [0.5, 0, 0] });
    for (let i = 0; i < 5; i++) E.pair('g_red', () => G.box(0.04, 0.05, 0.16, 0.01), { p: [0.64, 1.05, -0.4 - i * 0.28] });
    E.add('g_hot', G.sphere(0.55, 20, 14), { p: [0, -0.62, 0.3] });
    E.add('g_amber', G.box(1.3, 0.04, 1.2, 0.01), { p: [0, -0.45, -1.3] });
    E.pair('g_orange', () => G.box(0.02, 0.06, 1.0, 0.005), { p: [3.26, -0.05, -0.6] });
    E.build(hull);
  }
  bone('eye', hull, [0, 0.1, 3.08]);
  // rear main engines
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const eng = bone('eng' + n, hull, [s * 1.35, 0.05, -2.6]);
    const P = new Parts(0.8);
    P.add('metal', G.lathe([[0.45, -0.7], [0.52, -0.4], [0.52, 0.5], [0.42, 0.8], [0.3, 0.85]], 20), { r: [-Math.PI / 2, 0, 0], c: CO.steel });
    P.add('metal', G.lathe([[0.36, 0.0], [0.46, -0.05], [0.42, -0.25]], 20), { p: [0, 0, -0.7], r: [-Math.PI / 2, 0, 0], c: CO.dark });
    P.add('paint', G.torus(0.53, 0.05, 6, 24), { p: [0, 0, 0.1], c: CO.accent });
    P.build(eng);
    const E = new Parts(1); E.add('g_orange', G.cyl(0.38, 0.38, 0.02, 20), { p: [0, 0, -0.78], r: [Math.PI / 2, 0, 0] }); E.add('g_hot', G.cyl(0.2, 0.2, 0.02, 14), { p: [0, 0, -0.8], r: [Math.PI / 2, 0, 0] }); E.build(eng);
    // side lift thrusters (tilt with speed)
    const thr = bone('thr' + n, hull, [s * 3.05, -0.15, 0.6]);
    const T = new Parts(0.8);
    T.add('metal', G.lathe([[0.36, -0.2], [0.42, -0.12], [0.42, 0.14], [0.34, 0.2], [0.3, 0.18], [0.3, -0.18]], 20), { c: CO.steel });
    T.add('metal', G.cyl(0.1, 0.1, 0.3, 10), { c: CO.dark });
    T.add('metal', G.box(0.6, 0.06, 0.06, 0.01), { c: CO.dark });
    T.add('metal', G.box(0.06, 0.06, 0.6, 0.01), { c: CO.dark });
    T.build(thr);
    const TE = new Parts(1); TE.add('g_orange', G.cyl(0.29, 0.29, 0.01, 18), { p: [0, -0.17, 0] }); TE.build(thr);
    // hangar doors (hinged at outer edges, swing down)
    const door = bone('door' + n, hull, [s * 0.75, -0.88, -1.3]);
    const D = new Parts(0.6);
    D.add('paint', G.box(0.74, 0.07, 1.4, 0.02), { p: [-s * 0.37, 0, 0], c: CO.hullLt });
    D.add('hazard', G.box(0.1, 0.075, 1.38, 0.01), { p: [-s * 0.68, -0.005, 0], c: 0xffffff, uvMul: [1, 6] });
    D.build(door);
  }
  // beam emitter: ball turret under the nose
  const by = bone('beamYaw', hull, [0, -0.55, 1.7]);
  {
    const P = new Parts(1);
    P.add('metal', G.cyl(0.35, 0.4, 0.2, 18), { c: CO.dark });
    P.build(by);
  }
  const bp = bone('beamPitch', by, [0, -0.25, 0]);
  {
    const P = new Parts(1);
    P.add('metal', G.sphere(0.36, 18, 14), { c: CO.steel });
    P.add('metal', G.cyl(0.13, 0.18, 0.7, 16), { p: [0, 0, 0.5], r: [Math.PI / 2, 0, 0], c: CO.dark });
    P.add('metal', G.torus(0.17, 0.04, 6, 16), { p: [0, 0, 0.82], c: CO.bare });
    P.pair('metal', () => G.box(0.05, 0.22, 0.5, 0.01), { p: [0.2, 0, 0.45], c: CO.black });
    P.build(bp);
    const E = new Parts(1);
    E.add('g_violet', G.cyl(0.1, 0.1, 0.02, 14), { p: [0, 0, 0.86], r: [Math.PI / 2, 0, 0] });
    E.add('g_violet', G.torus(0.2, 0.02, 4, 20), { p: [0, 0, 0.62] });
    E.build(bp);
  }
  return root;
}

export class OverseerRig extends FlyerRig {
  constructor() {
    super('overseer', buildOverseer);
    const B = this.B;
    this.hitboxes = [
      hb(B.hull, 0, -0.62, 0.3, 0.8, 'core'),
      hb(B.hull, 0, 0.1, 0.8, 1.4, 'body'), hb(B.hull, 0, 0.2, -1.2, 1.4, 'body'),
      hb(B.hull, 2.3, 0, -0.4, 1.1, 'body'), hb(B.hull, -2.3, 0, -0.4, 1.1, 'body'),
      hb(B.hull, 0, 0.1, 2.5, 0.8, 'body'), hb(B.hull, 0, 1.0, -1.1, 0.7, 'body'),
      hb(B.engL, 0, 0, 0, 0.6, 'limb'), hb(B.engR, 0, 0, 0, 0.6, 'limb'),
      hb(B.beamPitch, 0, 0, 0.2, 0.45, 'limb'),
    ];
    this.muzzles = [bone('mz', B.beamPitch, [0, 0, 0.9])];
    this.eyes = B.eye;
    this.charge = 0; this.flare = 0; this.bay = 0; this.bayT = -1; this.summonCalled = false; this.autoT = 0;
    this.bYaw = 0; this.bPitch = 0;
    this.deathDuration = 9;
  }
  /** Opens the hangar bay (call when drones are launched). EnemyManager may call rig.summon?.(). */
  summon() { this.summonCalled = true; this.bayT = 0; }
  onAttack() { this.flare = 1; }
  animate(dt, a) {
    const B = this.B, t = this.time;
    this.flight(dt, a, { bankK: 0.15, pitchK: 0.03, maxBank: 0.2, maxPitch: 0.1 });
    const stun = a.stunned ? 1 : 0, fl = this.flinchAmt();
    B.hull.position.set(0, Math.sin(t * 0.9) * 0.15, 0);
    B.hull.rotation.set(this.tilt.x + Math.sin(t * 0.6) * 0.025 - fl * 0.05 + (stun ? noise1(t * 15) * 0.04 : 0), 0, this.bank.x + Math.sin(t * 0.45) * 0.035);
    // engines / thrusters
    for (const n of ['L', 'R']) {
      B['thr' + n].rotation.x = damp(B['thr' + n].rotation.x, (a.moving ? 0.35 : 0) + Math.sin(t * 0.7) * 0.05, 2, dt);
      B['thr' + n].rotation.z = -this.bank.x * 0.6;
    }
    this.inst.setGlow(stun ? Math.random() * 1.2 : 0.9 + 0.15 * Math.sin(t * 13) + (a.moving ? 0.3 : 0), 'g_orange');
    // beam turret tracks the target
    this.bYaw = damp(this.bYaw, clamp(a.aimYaw || 0, -1.3, 1.3), 3, dt);
    this.bPitch = damp(this.bPitch, clamp(-(a.aimPitch || 0), -0.2, 1.3), 3, dt);
    B.beamYaw.rotation.y = this.bYaw; B.beamPitch.rotation.x = this.bPitch;
    this.charge = damp(this.charge, a.state === 'windup' ? 1 : 0, 3, dt);
    this.flare = Math.max(0, this.flare - dt * 3);
    this.inst.setGlow(0.6 + this.charge * 2.2 + this.flare * 2 + this.charge * Math.sin(t * 30) * 0.4, 'g_violet');
    this.inst.setGlow(0.9 + 0.2 * Math.sin(t * 2.4) + fl * 0.6, 'g_hot');
    this.inst.setGlow(stun ? Math.random() : (Math.sin(t * 3) > 0.6 ? 1.6 : 0.9), 'g_red');
    // hangar bay: explicit summon() or a fallback timed to the summon cooldown
    this.autoT += dt;
    const cd = this.def.summon?.cooldown || 12;
    if (!this.summonCalled && this.autoT >= cd) { this.autoT -= cd; this.bayT = 0; }
    if (this.bayT >= 0) { this.bayT += dt; if (this.bayT > 3) this.bayT = -1; }
    const open = this.bayT >= 0 && this.bayT < 2.3 ? 1 : 0;
    this.bay = damp(this.bay, open, open ? 5 : 2.5, dt);
    B.doorL.rotation.z = this.bay * 1.6; B.doorR.rotation.z = -this.bay * 1.6;
    this.inst.setGlow(0.3 + this.bay * 1.4, 'g_amber');
  }
  onDieFlyer() {
    this.fire = this.fx('firebig', 60);
    this.crashH = 0.9;
    this.bursts = 0;
  }
  deathUpdate(dt, t) {
    const B = this.B;
    // secondary explosions rippling across the hull while it falls
    if (Math.random() < dt * (this.landed ? 2 : 5)) {
      const x = (Math.random() - 0.5) * 5, z = (Math.random() - 0.5) * 4;
      this.emitBody(this.embers, 14, { spread: 3, up: 3, life: 0.8 }, x, 0.2, z);
      this.emitBody(this.fire, 3, { spread: 0.8, up: 1, life: 0.6, color: [1, 0.5, 0.15], jitter: 0.6 }, x, 0.2, z);
    }
    if (Math.random() < dt * 8) this.emitBody(this.smoke, 1, { spread: 0.4, up: 1.4, life: 2.6, color: [0.16, 0.15, 0.15], jitter: 1 }, 1.2, 0.3, -1.5);
    this.inst.setGlow(Math.random() < 0.3 ? 0.1 : Math.max(0, 1 - t * 0.2), 'g_orange');
    B.thrL.rotation.x = damp(B.thrL.rotation.x, 1.2, 1, dt);
    if (!this.landed) {
      if (this.fall(dt, { g: 7, spin: 0.7, tumble: 0.35 })) {
        this.onStep?.(4, true);
        this.emitBody(this.embers, 90, { spread: 8, up: 7, life: 1.4 });
        this.emitBody(this.smoke, 14, { spread: 3, up: 2, life: 3.5, color: [0.24, 0.22, 0.21], jitter: 3 });
        const fd = this._fallDir;
        this.wreck.add(B.thrL, _v.set(fd.x * 3 + 4, 5, fd.z * 3), _w.set(3, 2, 4), 0.4, { bounce: 0.25 });
        this.wreck.add(B.engR, _v.set(fd.x * 2 - 3, 4, fd.z * 2 - 2), _w.set(2, 4, 1), 0.5, { bounce: 0.25 });
        this.wreck.add(B.beamYaw, _v.set(fd.x * 4, 3, fd.z * 4 + 3), _w.set(5, 2, 3), 0.35);
        this.wreck.add(B.doorL, _v.set(2, 6, -1), _w.set(4, 1, 6), 0.08);
      }
    } else {
      const lt = t - this.landT;
      this.body.rotation.x = damp(this.body.rotation.x, 0.12, 3, dt);
      this.body.rotation.z = damp(this.body.rotation.z, 0.18, 3, dt);
      if (Math.random() < dt * 24) this.emitBody(this.fire, 1, { spread: 0.5, up: 1.5, life: 0.9, color: [1, 0.42, 0.12], jitter: 1.2 }, (Math.random() - 0.5) * 3, 0.4, (Math.random() - 0.5) * 3);
      if (Math.random() < dt * 10) this.emitBody(this.smoke, 1, { spread: 0.6, up: 2.4, life: 3, color: [0.15, 0.14, 0.14], jitter: 1.5 }, 0, 0.5, -0.5);
      if (lt > 3.6) { this.body.position.y -= dt * 1.2; for (const it of this.wreck.items) it.obj.position.y -= dt * 1.2; }
      if (lt > 4.8) this.deathDone = true;
    }
    this.inst.setGlow(this.landed ? Math.max(0.1, 1.5 - (t - this.landT) * 0.4) : 1.5 + Math.random(), 'g_hot');
    this.inst.setGlow(Math.max(0, 1 - t * 0.5), 'g_violet');
    this.inst.setGlow(t < 1 ? (Math.random() < 0.5 ? 0.1 : 1.5) : 0, 'g_red');
    this.inst.setScorch(clamp(t * 0.15, 0, 0.6));
    if (t > 14) this.deathDone = true;
  }
}
