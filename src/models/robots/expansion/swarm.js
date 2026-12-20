// Expansion robot models: swarm family. Each builder returns a RobotRig (ARCHITECTURE.md "models/robots.js").
//   nibbler   0.6 m tripod scrap biter (single jaw head, one red eye)            — rust / ochre scrap
//   splitter  1.3 m ball of 3 wedge segments on a glowing seam, 3 stubby legs     — teal / bone, orange seam
//   splitling 0.55 m one splitter wedge that sprouted legs                        — same teal / bone, orange seam
//   pouncer   1.1 m grasshopper-legged leaper (mode 'leap')                       — sand / charcoal
//   razorback 1.0 m armoured quadruped sprinter with a bladed spine (mode 'leap') — graphite / blood red / steel
//   hydra     1.8 m lumpy self-repairing nanite hulk, 3 sensor heads, green seams — plum / bronze, green seams
//   mine      0.3 m proximity mine disc with blinking lamp                         — olive drab / hazard
// Rigs build on heavyKit (shared merged geometry per type) + HeavyRig; helpers in swarm_kit.js.
import * as THREE from 'three';
import { G, Parts, bone, Gait, hb, clamp, lerp, smooth, damp, easeIn, easeOut, noise1, TAU } from '../heavyKit.js';
import { SwarmRig, addWedge, sliceGeo, capPoint, spiderLeg, planarLeg, invChain } from './swarm_kit.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _t = new THREE.Vector3();
const rnd = (a = 1) => (Math.random() - 0.5) * 2 * a;
const meshOf = (b, slot) => b.children.find((o) => o.isMesh && o.material?.userData.slot === slot);

/** Single-bone swing leg (no knee bone): rotation.y swings the foot fore/aft, rotation.x lifts it. */
function swingLeg(leg, L, f, drop) {
  const sy = Math.sin(L.yaw);
  if (Math.abs(sy) > 0.4) {
    leg.rotation.y = Math.asin(clamp(-f.z / (L.R * sy), -0.9, 0.9));
    leg.rotation.x = -(f.y * 1.3 + drop) / L.R;
    leg.scale.y = 1;
  } else { // fore/aft stilt (points along -Z or +Z): pitch for stride, squash for lift
    const sz = Math.cos(L.yaw) < 0 ? 1 : -1;
    leg.rotation.y = 0;
    leg.rotation.x = (sz * f.z) / L.h;
    leg.scale.y = clamp(1 - (f.y + drop) / L.h, 0.45, 1.2);
  }
}

/** "Dead bug" death shared by the little biters: hop, roll onto the back, legs twitch and curl, sink. */
function bugDeathStart(rig, popV = 2.6) {
  rig.dropV = popV; rig.rollV = (Math.random() < 0.5 ? -1 : 1) * (7 + Math.random() * 3);
  rig.rollA = 0; rig.landed = false;
  rig.sparks = rig.fx('spark', 30); rig.smoke = rig.fx('smoke', 10);
  const p = rig.localPos(rig.B.chassis);
  rig.sparks.emit(p.x, p.y, p.z, 22, { spread: 2.2, up: 2.5, life: 0.6, color: [1, 0.6, 0.2], jitter: 0.15 });
}
function bugDeathUpdate(rig, dt, t, { restY = 0.15, legs, curlRot = -1.0, glowSlots = ['g_red'], dur = 2.4 }) {
  const C = rig.B.chassis;
  rig.dropV -= 14 * dt;
  C.position.y += rig.dropV * dt;
  if (C.position.y < restY) {
    C.position.y = restY;
    if (!rig.landed) { rig.landed = true; const p = rig.localPos(C); rig.smoke.emit(p.x, 0.1, p.z, 6, { spread: 0.5, up: 0.6, life: 1.2, color: [0.3, 0.28, 0.26], jitter: 0.2 }); }
    rig.dropV = Math.abs(rig.dropV) > 1.5 ? -rig.dropV * 0.3 : 0;
  }
  // roll toward upside-down (pi), settle
  const target = Math.sign(rig.rollV) * Math.PI;
  rig.rollA = rig.landed ? damp(rig.rollA, target, 7, dt) : rig.rollA + rig.rollV * dt;
  if (Math.abs(rig.rollA) > Math.PI) rig.rollA = target;
  C.rotation.z = rig.rollA;
  C.rotation.x = damp(C.rotation.x, 0, 5, dt);
  const tw = Math.max(0, 1 - t / 1.4);
  for (const [k, i] of legs) {
    const L = rig.B[k];
    L.rotation.x = damp(L.rotation.x, curlRot + Math.sin(t * 34 + i * 2.1) * 0.35 * tw, 10, dt);
    L.rotation.y = damp(L.rotation.y, Math.sin(t * 21 + i) * 0.4 * tw, 10, dt);
    L.scale.y = damp(L.scale.y, 1, 6, dt);
  }
  const g = t < 0.7 ? (Math.random() < 0.5 ? 0.15 : 1.3) : Math.max(0, 1 - (t - 0.7) * 1.4);
  for (const s of glowSlots) rig.inst.setGlow(g, s);
  if (t < 1.0 && Math.random() < dt * 8) { const p = rig.localPos(C); rig.sparks.emit(p.x, p.y + 0.05, p.z, 2, { spread: 0.8, up: 1.5, life: 0.4 }); }
  rig.inst.setScorch(clamp(t * 0.6, 0, 0.45));
  if (t > dur - 0.8) rig.body.position.y = -(t - (dur - 0.8)) * 0.4;
  if (t > dur) rig.deathDone = true;
}

// ============================================================ NIBBLER
const NB = { hull: 0x6c645a, rust: 0x9c5428, ochre: 0xc49a34, dark: 0x25272a, steel: 0x9a9ea2, teeth: 0xd8d2c2 };
const NB_Y = 0.33;
const NB_LEGS = [
  { k: 'lL', yaw: Math.PI / 2 - 0.4, hip: [0.12, -0.04, 0.04], R: 0.3, h: 0.29 },
  { k: 'lR', yaw: -Math.PI / 2 + 0.4, hip: [-0.12, -0.04, 0.04], R: 0.3, h: 0.29 },
  { k: 'lB', yaw: Math.PI, hip: [0, -0.04, -0.15], R: 0.16, h: 0.29 },
];

function buildNibbler() {
  const root = new THREE.Group();
  const C = bone('chassis', root, [0, NB_Y, 0]);
  {
    const P = new Parts(1.4);
    P.add('metal', G.sphere(0.19, 16, 10), { p: [0, 0, -0.05], s: [1.1, 0.78, 1.05], c: NB.hull });
    P.add('metal', G.box(0.3, 0.08, 0.26, 0.03), { p: [0, -0.09, -0.04], c: NB.dark });
    // welded scrap plates
    P.add('metal', G.plate(0.2, 0.17, 0.025, 0.04), { p: [0.05, 0.13, -0.07], r: [-1.3, 0.25, 0.2], c: NB.ochre });
    P.add('metal', G.plate(0.16, 0.14, 0.025, 0.03), { p: [-0.08, 0.115, -0.12], r: [-1.1, -0.35, -0.25], c: NB.rust });
    P.pair('metal', () => G.plate(0.2, 0.1, 0.02, 0.025), { p: [0.205, 0.0, -0.04], r: [0, Math.PI / 2, 0.08], c: NB.rust });
    for (const [x, y, z] of [[0.1, 0.15, -0.02], [0.0, 0.16, -0.1], [-0.12, 0.14, -0.06], [0.07, 0.12, -0.15]]) P.add('metal', G.cyl(0.012, 0.012, 0.012, 6), { p: [x, y, z], c: NB.steel });
    // upper jaw (the whole "head" is one big mandible)
    P.add('metal', G.extrude([[-0.02, -0.06], [0.2, -0.055], [0.28, -0.025], [0.26, 0.035], [0.17, 0.095], [0.02, 0.12]], 0.27, 0.02), { p: [0, 0, 0.04], r: [0, -Math.PI / 2, 0], c: NB.ochre });
    P.add('metal', G.box(0.29, 0.03, 0.08, 0.01), { p: [0, 0.075, 0.14], r: [-0.5, 0, 0], c: NB.dark });
    for (let i = 0; i < 6; i++) { const x = -0.11 + i * 0.044; P.add('metal', G.cone(0.02, 0.07, 5), { p: [x, -0.085, 0.245 + 0.03 * Math.cos(x * 9)], r: [Math.PI, 0, 0], c: NB.teeth }); }
    // eye socket
    P.add('metal', G.torus(0.058, 0.015, 6, 16), { p: [0, 0.078, 0.215], r: [-0.98, 0, 0], c: NB.dark });
    P.add('metal', G.box(0.03, 0.02, 0.1, 0.008), { p: [0, 0.112, 0.15], r: [-0.55, 0, 0], c: NB.dark });
    // antenna + exhaust + hip sockets
    P.add('metal', G.cyl(0.006, 0.008, 0.16, 5), { p: [-0.07, 0.2, -0.17], r: [-0.35, 0, 0.1], c: NB.steel });
    P.add('metal', G.sphere(0.014, 6, 4), { p: [-0.078, 0.27, -0.2], c: NB.rust });
    P.add('metal', G.cyl(0.026, 0.032, 0.09, 8), { p: [0.08, 0.08, -0.22], r: [-0.9, 0, 0], c: NB.rust });
    for (const L of NB_LEGS) P.add('metal', G.sphere(0.035, 8, 6), { p: L.hip, c: NB.dark });
    P.add('g_red', G.sphere(0.052, 14, 10), { p: [0, 0.075, 0.222] });
    P.build(C);
  }
  const jaw = bone('jaw', C, [0, -0.06, 0.05]);
  {
    const P = new Parts(1.4);
    P.add('metal', G.extrude([[0, -0.03], [0.17, -0.05], [0.235, -0.025], [0.22, 0.01], [0.02, 0.025]], 0.22, 0.015), { r: [0, -Math.PI / 2, 0], c: NB.hull });
    P.add('metal', G.cyl(0.03, 0.03, 0.25, 8), { r: [0, 0, Math.PI / 2], c: NB.dark });
    for (let i = 0; i < 5; i++) { const x = -0.08 + i * 0.04; P.add('metal', G.cone(0.018, 0.06, 5), { p: [x, 0.04, 0.19 + 0.02 * Math.cos(x * 9)], c: NB.teeth }); }
    P.build(jaw);
  }
  for (const L of NB_LEGS) {
    const y = bone('y' + L.k, C, L.hip); y.rotation.y = L.yaw;
    const leg = bone(L.k, y);
    const P = new Parts(2);
    const side = L.R > 0.2;
    const pts = side ? [[0, 0, 0], [0, 0.11, 0.12], [0, 0.07, 0.2], [0, -L.h + 0.03, L.R]] : [[0, 0, 0], [0, 0.05, 0.07], [0, -L.h + 0.03, L.R]];
    P.add('metal', G.tube(pts, 0.014, 12, 5), { c: NB.dark });
    P.add('metal', G.box(0.035, 0.03, 0.12, 0.01), { p: [0, 0.07, 0.07], r: [-0.7, 0, 0], c: NB.rust });
    P.add('metal', G.sphere(0.022, 8, 6), { p: pts[pts.length - 2], c: NB.steel });
    P.add('metal', G.cone(0.016, 0.05, 5), { p: [0, -L.h + 0.02, L.R], r: [Math.PI, 0, 0], c: NB.steel });
    P.build(leg);
  }
  return root;
}

class NibblerRig extends SwarmRig {
  constructor() {
    super('nibbler', buildNibbler);
    const B = this.B;
    this.atkDur = 0.32;
    this.gait = new Gait({ stride: 0.34, strideK: 0.05, maxStride: 0.7, duty: 0.5, lift: 0.08, offsets: [0, 1 / 3, 2 / 3] });
    this.gait.p = Math.random();
    this.hitboxes = [
      hb(B.chassis, 0, 0.04, 0.16, 0.13, 'head'),
      hb(B.jaw, 0, -0.01, 0.13, 0.1, 'head'),
      hb(B.chassis, 0, 0.0, -0.06, 0.2, 'body'),
    ];
    this.muzzles = [bone('mz', B.chassis, [0, -0.04, 0.3])];
    this.eyes = bone('eye', B.chassis, [0, 0.075, 0.25]);
    this.deathDuration = 2.4;
  }
  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    const tw = this.twitch(a, dt);
    const moving = a.moving && a.state !== 'windup' && this.stunW < 0.5;
    g.update(dt, moving ? a.speed || 0 : 0);
    const w = g.w, ph = g.p * TAU;
    this.windW = damp(this.windW, a.state === 'windup' ? 1 : 0, 20, dt);
    const ak = this.atkP(dt);
    let lunge = 0, open = 0;
    if (ak >= 0) { lunge = ak < 0.3 ? easeOut(ak / 0.3) : 1 - smooth((ak - 0.3) / 0.7); open = ak < 0.28 ? 1 - easeIn(ak / 0.28) : 0; }
    const ww = ak >= 0 ? 0 : this.windW;
    const ft = this.flinchTilt(0.5);
    const bob = Math.abs(Math.sin(ph * 1.5)) * 0.022 * w;
    const drop = ww * 0.07 + this.stunW * 0.08 + lunge * 0.03;
    B.chassis.position.set(Math.sin(ph * 1.5) * 0.012 * w + tw * 0.01, NB_Y + bob - drop + Math.sin(t * 3.1) * 0.004 * (1 - w), -ww * 0.05 + lunge * 0.16);
    B.chassis.rotation.set(0.06 * w - ww * 0.32 + lunge * 0.32 + ft.fx + tw * 0.08 + this.stunW * 0.15,
      clamp(a.aimYaw || 0, -0.6, 0.6) * 0.6 + Math.sin(ph * 1.5) * 0.08 * w + noise1(t * 0.9) * 0.25 * (1 - w) * (1 - ww) * (1 - this.stunW),
      Math.sin(ph * 3) * 0.05 * w + ft.fz + tw * 0.12);
    const chatter = (1 - w) * (1 - ww) * Math.max(0, noise1(t * 5)) * 0.35 + w * 0.12 * (0.5 + 0.5 * Math.sin(t * 19));
    B.jaw.rotation.x = Math.max(chatter, ww * 0.95, open * 0.95) + Math.abs(tw) * 0.3;
    for (let i = 0; i < 3; i++) {
      const L = NB_LEGS[i], f = g.feet[i];
      const tap = (1 - w) * Math.max(0, noise1(t * 1.3 + i * 5) - 0.5) * 0.12;
      _t.set(0, f.y + tap + Math.max(0, tw) * 0.03, f.z);
      swingLeg(B[L.k], L, _t, drop - lunge * 0.04);
    }
    this.glow('g_red', 1 + ww * 1.2 + (ak >= 0 ? 0.6 : 0));
  }
  onDie() {
    bugDeathStart(this, 2.4);
    const fd = this._impulse;
    this.wreck.add(this.B.jaw, _v.set(fd.x * 1.5 + rnd(0.6), 2.2, fd.z * 1.5 + 1), _w.set(rnd(9), rnd(4), rnd(9)), 0.05);
  }
  deathUpdate(dt, t) {
    bugDeathUpdate(this, dt, t, { restY: 0.14, legs: NB_DEAD_LEGS, curlRot: -0.9, dur: this.deathDuration });
    if (t > this.deathDuration - 0.8) for (const it of this.wreck.items) it.obj.position.y -= dt * 0.4;
  }
}

// ============================================================ MINE
const MN = { body: 0x4a5236, dark: 0x1e2022, steel: 0x8a8f94, lens: 0x2a1010 };
function buildMine() {
  const root = new THREE.Group();
  const D = bone('chassis', root, [0, 0, 0]);
  {
    const P = new Parts(2.5);
    P.add('metal', G.lathe([[0, 0.0], [0.25, 0.0], [0.285, 0.025], [0.285, 0.07], [0.24, 0.105], [0.14, 0.135], [0.06, 0.14], [0, 0.14]], 28), { c: MN.body });
    P.add('metal', G.torus(0.27, 0.012, 6, 32), { p: [0, 0.1, 0], r: [Math.PI / 2, 0, 0], c: MN.dark });
    P.add('metal', G.cyl(0.045, 0.06, 0.05, 14), { p: [0, 0.16, 0], c: MN.dark });
    P.add('metal', G.torus(0.06, 0.008, 6, 16), { p: [0, 0.185, 0], r: [Math.PI / 2, 0, 0], c: MN.steel });
    // trigger prongs + bolts
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU + 0.5, x = Math.cos(a) * 0.17, z = Math.sin(a) * 0.17;
      P.add('metal', G.cyl(0.008, 0.012, 0.16, 6), { p: [x, 0.19, z], r: [Math.sin(a) * 0.25, 0, -Math.cos(a) * 0.25], c: MN.steel });
      P.add('metal', G.sphere(0.016, 8, 6), { p: [x * 1.12, 0.27, z * 1.12], c: MN.dark });
      P.add('metal', G.cyl(0.022, 0.026, 0.03, 8), { p: [x * 0.92, 0.12, z * 0.92], c: MN.dark });
    }
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; P.add('metal', G.cyl(0.01, 0.01, 0.012, 6), { p: [Math.cos(a) * 0.2, 0.118, Math.sin(a) * 0.2], c: MN.steel }); }
    P.add('hazard', G.cyl(0.288, 0.288, 0.04, 32, true), { p: [0, 0.047, 0], c: 0xffffff, uvMul: [10, 0.5] });
    P.build(D);
  }
  const lamp = bone('lamp', D, [0, 0.185, 0]);
  {
    const P = new Parts(2);
    P.add('g_red', G.sphere(0.045, 14, 8, 0, TAU, 0, Math.PI / 2), {});
    P.build(lamp);
  }
  return root;
}
class MineRig extends SwarmRig {
  constructor() {
    super('mine', buildMine);
    const B = this.B;
    this.hitboxes = [hb(B.chassis, 0, 0.09, 0, 0.3, 'body')];
    this.muzzles = [bone('mz', B.chassis, [0, 0.1, 0])];
    this.eyes = B.lamp;
    this.blinkP = Math.random();
    this.deathDuration = 1.6;
    this.boom = 0;
  }
  onAttack() { this.boom = 1; }
  animate(dt, a) {
    const B = this.B;
    const tw = this.twitch(a, dt);
    const wind = a.state === 'windup' ? Math.max(this.windP, 0.2) : 0;
    const rate = wind > 0 ? lerp(5, 14, wind) : 0.8;
    this.blinkP = (this.blinkP + dt * rate) % 1;
    const on = this.blinkP < (wind > 0 ? 0.5 : 0.18);
    this.boom = Math.max(0, this.boom - dt * 3);
    B.lamp.position.y = 0.185 + wind * 0.025;
    const s = 1 + (on ? 0.15 : 0) + wind * 0.25 + this.boom;
    B.lamp.scale.set(s, s, s);
    B.chassis.rotation.y += dt * wind * 4;
    B.chassis.position.y = wind * Math.abs(Math.sin(this.time * 40)) * 0.006 + Math.abs(tw) * 0.01;
    B.chassis.rotation.z = tw * 0.05; B.chassis.rotation.x = this.flinchTilt(0.15).fx;
    this.glow('g_red', on ? 1.6 + wind + this.boom * 3 : 0.08 + this.boom * 3);
  }
  onDie() {
    this.sparks = this.fx('spark', 26); this.smoke = this.fx('smoke', 8);
    this.sparks.emit(0, 0.15, 0, 24, { spread: 2.5, up: 3, life: 0.6, color: [1, 0.5, 0.15] });
    this.smoke.emit(0, 0.15, 0, 5, { spread: 0.4, up: 0.7, life: 1.2, color: [0.25, 0.24, 0.22], jitter: 0.2 });
    const fd = this._impulse;
    this.wreck.add(this.B.lamp, _v.set(rnd(0.8), 3.2, rnd(0.8)), _w.set(rnd(12), 0, rnd(12)), 0.03);
    this.wreck.add(this.B.chassis, _v.set(fd.x * 1.2, 2.6, fd.z * 1.2), _w.set(rnd(7), rnd(2), rnd(7)), 0.06, { bounce: 0.25, friction: 0.5 });
  }
  deathUpdate(dt, t) {
    this.inst.setGlow(t < 0.35 ? (Math.random() < 0.5 ? 0 : 2) : 0, 'g_red');
    this.inst.setScorch(clamp(t * 1.5, 0, 0.6));
    if (t > 1.0) for (const it of this.wreck.items) it.obj.position.y -= dt * 0.4;
    if (t > this.deathDuration) this.deathDone = true;
  }
}

// ============================================================ SPLITTER / SPLITLING (shared wedge design)
const SP = { shell: 0x2f7d78, shellDk: 0x1f5653, band: 0xd8cfb2, dark: 0x23272b, steel: 0x8e9498, leg: 0x34393e };
const WEDGE = (2 * Math.PI) / 3;
function ballProf(R, n = 10) {
  const pts = [];
  for (let i = 0; i <= n; i++) { const th = Math.PI * (1 - i / n); pts.push([i === 0 || i === n ? 0 : Math.sin(th) * R, Math.cos(th) * R * (i < n / 2 ? 0.94 : 1)]); }
  return pts;
}
/** Bands, eye socket, rivets and folded leg nubs of one wedge (centred on +Z, ball centre at origin + dz). */
function wedgeDetail(P, R, dz, eyeSlot = true) {
  const band = (y, h, out, c) => {
    const r0 = Math.sqrt(Math.max(0, R * R - (y - h) * (y - h))), r1 = Math.sqrt(Math.max(0, R * R - y * y)), r2 = Math.sqrt(Math.max(0, R * R - (y + h) * (y + h)));
    P.add('paint', sliceGeo([[r0 + out * 0.4, y - h], [r1 + out, y - h * 0.4], [r1 + out, y + h * 0.4], [r2 + out * 0.4, y + h]], WEDGE - 0.04, 10), { p: [0, 0, dz], c });
  };
  band(R * 0.42, R * 0.07, R * 0.035, SP.band);
  band(-R * 0.42, R * 0.07, R * 0.035, SP.band);
  band(0, R * 0.05, R * 0.02, SP.shellDk);
  // rivets along the bands
  for (const y of [R * 0.42, -R * 0.42]) for (const a of [-0.75, -0.4, 0.4, 0.75]) {
    const r = Math.sqrt(R * R - y * y) + R * 0.035;
    P.add('metal', G.cyl(R * 0.02, R * 0.02, R * 0.02, 6), { p: [Math.sin(a) * r, y, Math.cos(a) * r + dz], r: [Math.PI / 2, a, 0], c: SP.steel });
  }
  // eye socket on the outer face
  const ez = Math.sqrt(R * R - (R * 0.16) ** 2);
  P.add('metal', G.cyl(R * 0.14, R * 0.16, R * 0.1, 14), { p: [0, R * 0.16, ez + dz], r: [Math.PI / 2 - 0.16, 0, 0], c: SP.dark });
  if (eyeSlot) P.add('g_red', G.sphere(R * 0.1, 12, 8, 0, TAU, 0, Math.PI / 2), { p: [0, R * 0.16, ez + dz + R * 0.04], r: [Math.PI / 2 - 0.16, 0, 0] });
  // vent slots either side of the eye
  for (const s of [-1, 1]) for (let i = 0; i < 3; i++) P.add('metal', G.box(R * 0.025, R * 0.16, R * 0.03, 0.003), { p: [s * (R * 0.3 + i * R * 0.06), -R * 0.18, Math.sqrt(R * R - (R * 0.3 + i * 0.06 * R) ** 2 - (R * 0.18) ** 2) + dz], r: [0, s * (0.32 + i * 0.07), 0], c: SP.dark });
}

/** Thin glowing strips along both cut edges on the outer shell (the seam line reads from any angle). */
function seamLines(P, prof, dz, w = 0.035) {
  const pr = prof.map(([r, y]) => [r * 1.012, y * 1.012]);
  for (const s of [-1, 1]) P.add('g_amber', sliceGeo(pr, w, 2), { p: [0, 0, dz], r: [0, s * (WEDGE / 2 - w / 2), 0] });
}
/** Clamps bridging the glowing seam rim of a wedge's cut faces. */
function seamClamps(P, R, dz) {
  for (const s of [-1, 1]) {
    const a = (s * WEDGE) / 2, nx = Math.cos(a) * s, nz = -Math.sin(a) * s;
    for (const yk of [-0.55, 0, 0.55]) {
      const y = yk * R, rm = Math.sqrt(R * R - y * y) * 0.9;
      const p = capPoint(WEDGE, s, rm, y);
      P.add('metal', G.box(R * 0.06, R * 0.09, R * 0.2, R * 0.02), { p: [p[0] + nx * R * 0.015, y, p[2] + dz + nz * R * 0.015], r: [0, a, 0], c: SP.dark });
    }
  }
}

const SP_Y = 0.78, SP_R = 0.5, SP_L1 = 0.25, SP_L2 = 0.3;
const SP_LEGS = [Math.PI / 3, Math.PI, -Math.PI / 3].map((a, i) => ({ i, a, hip: [Math.sin(a) * 0.17, -0.43, Math.cos(a) * 0.17], rest: [Math.sin(a) * 0.55, 0, Math.cos(a) * 0.55] }));

function buildSplitter() {
  const root = new THREE.Group();
  const C = bone('chassis', root, [0, SP_Y, 0]);
  {
    const P = new Parts(1);
    P.add('g_orange', G.sphere(SP_R * 0.9, 20, 14), {});
    P.add('metal', G.cyl(0.2, 0.25, 0.14, 16), { p: [0, -0.43, 0], c: SP.dark });
    P.add('metal', G.torus(0.22, 0.025, 6, 20), { p: [0, -0.38, 0], r: [Math.PI / 2, 0, 0], c: SP.steel });
    for (const L of SP_LEGS) P.add('metal', G.sphere(0.07, 10, 8), { p: L.hip, c: SP.leg });
    P.build(C);
  }
  const prof = ballProf(SP_R);
  for (let i = 0; i < 3; i++) {
    const wb = bone('w' + i, C); wb.rotation.y = (i * TAU) / 3;
    const P = new Parts(1);
    addWedge(P, prof, WEDGE, { c: SP.shell, capSlot: 'g_amber', rim: 0.84 });
    seamClamps(P, SP_R, 0);
    seamLines(P, prof, 0, 0.03);
    wedgeDetail(P, SP_R, 0, i === 0);
    // folded leg nubs under the wedge (they become the splitling's legs)
    for (const s of [-1, 1]) P.add('metal', G.box(0.05, 0.05, 0.14, 0.015), { p: [s * 0.1, -0.36, 0.3], r: [0.7, s * 0.3, 0], c: SP.leg });
    P.build(wb);
  }
  for (const L of SP_LEGS) {
    const y = bone('y' + L.i, C, L.hip);
    const f = bone('f' + L.i, y);
    { const P = new Parts(2);
      P.add('metal', G.cyl(0.075, 0.065, SP_L1, 10), { p: [0, -SP_L1 / 2, 0], c: SP.leg });
      P.add('metal', G.box(0.13, SP_L1 * 0.7, 0.05, 0.015), { p: [0, -SP_L1 * 0.5, 0.06], c: SP.shell });
      P.add('metal', G.cyl(0.07, 0.07, 0.14, 10), { p: [0, -SP_L1, 0], r: [0, 0, Math.PI / 2], c: SP.dark });
      P.build(f); }
    const tb = bone('t' + L.i, f, [0, -SP_L1, 0]);
    { const P = new Parts(2);
      P.add('metal', G.cyl(0.06, 0.085, SP_L2 - 0.04, 10), { p: [0, -SP_L2 / 2, 0], c: SP.leg });
      P.add('metal', G.box(0.1, 0.07, 0.04, 0.012), { p: [0, -0.08, 0.06], c: SP.shell });
      P.add('metal', G.cyl(0.1, 0.12, 0.06, 12), { p: [0, -SP_L2 + 0.03, 0], c: SP.dark });
      P.build(tb); }
  }
  return root;
}

class SplitterRig extends SwarmRig {
  constructor() {
    super('splitter', buildSplitter);
    const B = this.B;
    this.atkDur = 0.6;
    this.gait = new Gait({ stride: 0.55, strideK: 0.1, maxStride: 1.0, duty: 0.7, lift: 0.12, offsets: [0, 1 / 3, 2 / 3] });
    this.gait.p = Math.random();
    this.hitboxes = [
      hb(B.chassis, 0, 0.0, 0, 0.55, 'body'),
      hb(B.w0, 0, 0.08, 0.47, 0.12, 'head'),
      hb(B.w0, 0, 0, 0.28, 0.37, 'body'), hb(B.w1, 0, 0, 0.28, 0.37, 'body'), hb(B.w2, 0, 0, 0.28, 0.37, 'body'),
    ];
    this.muzzles = [bone('mz', B.chassis, [0, 0, 0.6])];
    this.eyes = bone('eye', B.w0, [0, 0.08, 0.53]);
    this.core = null;
    this.deathDuration = 1.9;
  }
  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    const tw = this.twitch(a, dt);
    const moving = a.moving && a.state !== 'windup' && this.stunW < 0.5;
    g.update(dt, moving ? a.speed || 0 : 0);
    const w = g.w, ph = g.p * TAU;
    this.windW = damp(this.windW, a.state === 'windup' ? 1 : 0, 10, dt);
    const ak = this.atkP(dt);
    let lunge = 0, snap = 0;
    if (ak >= 0) { lunge = ak < 0.25 ? easeOut(ak / 0.25) : 1 - smooth((ak - 0.25) / 0.75); snap = ak < 0.2 ? smooth(ak / 0.2) : 1 - smooth((ak - 0.2) / 0.8); }
    const ww = ak >= 0 ? this.windW * (1 - smooth(ak / 0.2)) : this.windW;
    const ft = this.flinchTilt(0.3);
    // chassis: three-beat waddle, lean into the lunge
    const bob = (0.5 + 0.5 * Math.cos(ph * 3)) * 0.03 * w;
    B.chassis.position.set(Math.sin(ph * 3) * 0.015 * w + tw * 0.015, SP_Y + bob - ww * 0.08 - this.stunW * 0.12 + Math.sin(t * 1.9) * 0.008, -ww * 0.08 + lunge * 0.3);
    B.chassis.rotation.set(0.06 * w - ww * 0.22 + lunge * 0.35 + ft.fx + tw * 0.06,
      clamp(a.aimYaw || 0, -0.8, 0.8) * 0.5 + Math.sin(ph) * 0.05 * w,
      Math.sin(ph * 3) * 0.05 * w + ft.fz + tw * 0.1);
    // wedges: breathe, bloom open on windup, clamp shut on the strike
    const gap = 0.024 + Math.sin(t * 2.2) * 0.006 + ww * 0.2 - snap * 0.004 + Math.abs(tw) * 0.04;
    for (let i = 0; i < 3; i++) {
      const wb = B['w' + i], ang = (i * TAU) / 3;
      const gi = gap + (i === 0 ? lunge * 0.03 : 0) + (this.stunW > 0.1 ? noise1(t * 13 + i * 3) * 0.03 * this.stunW : 0);
      wb.position.set(Math.sin(ang) * gi, 0, Math.cos(ang) * gi);
      wb.rotation.x = ww * 0.22 - snap * 0.06;
    }
    // legs (feet planted in root space)
    const inv = invChain(B.chassis);
    for (const L of SP_LEGS) {
      const f = g.feet[L.i];
      _t.set(L.rest[0], f.y, L.rest[2] + f.z + (lunge * 0.08)).applyMatrix4(inv);
      spiderLeg(B['y' + L.i], B['f' + L.i], B['t' + L.i], _t.x, _t.y, _t.z, SP_L1, SP_L2, true);
    }
    this.glow('g_orange', 1 + Math.sin(t * 2.2) * 0.12 + ww * 1.4 + snap * 0.8);
    this.glow('g_amber', 0.8 + Math.sin(t * 2.2) * 0.12 + ww * 0.9 + snap * 0.6);
    this.glow('g_red', 1 + ww * 0.6);
  }
  onDie() {
    const B = this.B, fd = this._impulse;
    this.embers = this.fx('ember', 60); this.smoke = this.fx('smoke', 14);
    const p = this.localPos(B.chassis);
    this.embers.emit(p.x, p.y, p.z, 55, { spread: 3.2, up: 3, life: 0.8, color: [1, 0.55, 0.15], jitter: 0.3 });
    this.smoke.emit(p.x, p.y, p.z, 8, { spread: 0.8, up: 0.8, life: 1.6, color: [0.3, 0.28, 0.26], jitter: 0.4 });
    for (let i = 0; i < 3; i++) {
      const ang = (i * TAU) / 3 + B.chassis.rotation.y;
      this.wreck.add(B['w' + i], _v.set(Math.sin(ang) * 3.6 + fd.x * 0.8, 3.4 + Math.random(), Math.cos(ang) * 3.6 + fd.z * 0.8), _w.set(rnd(5), rnd(6), rnd(5)), 0.32, { bounce: 0.25, friction: 0.5 });
    }
    this.core = meshOf(B.chassis, 'g_orange');
    this.dropV = 0;
  }
  deathUpdate(dt, t) {
    const B = this.B;
    // the seam core flares and collapses
    if (this.core) { const s = t < 0.1 ? 1 + t * 3 : Math.max(0.01, 1.3 - (t - 0.1) * 6); this.core.scale.setScalar(s); this.core.visible = s > 0.05; }
    this.inst.setGlow(t < 0.1 ? 3 : Math.max(0, 1.5 - t * 3), 'g_orange');
    this.inst.setGlow(t < 0.1 ? 2 : Math.max(0, 1.2 - t * 1.5), 'g_amber');
    this.inst.setGlow(t < 0.6 ? (Math.random() < 0.5 ? 0.1 : 1.2) : Math.max(0, 1 - (t - 0.6) * 1.5), 'g_red');
    // undercarriage drops and the stubby legs buckle
    this.dropV -= 14 * dt;
    B.chassis.position.y = Math.max(0.42, B.chassis.position.y + this.dropV * dt);
    B.chassis.rotation.x = damp(B.chassis.rotation.x, 0.3, 4, dt);
    for (const L of SP_LEGS) { B['f' + L.i].rotation.x = damp(B['f' + L.i].rotation.x, -1.3, 6, dt); B['t' + L.i].rotation.x = damp(B['t' + L.i].rotation.x, 1.9, 6, dt); }
    this.inst.setScorch(clamp(t * 0.8, 0, 0.5));
    if (t > 0.9) { for (const it of this.wreck.items) it.obj.position.y -= dt * 0.55; this.body.position.y = -(t - 0.9) * 0.45; }
    if (t > this.deathDuration) this.deathDone = true;
  }
}

// splitling: one wedge (curved shell forward, glowing seam spine at the back) on four sprouted legs
const SL_Y = 0.27, SL_R = 0.27, SL_DZ = -0.1;
const SL_LEGS = [
  { k: 'lFL', yaw: Math.PI / 2 - 0.45, hip: [0.08, -0.15, 0.03], R: 0.22, h: 0.12 },
  { k: 'lFR', yaw: -Math.PI / 2 + 0.45, hip: [-0.08, -0.15, 0.03], R: 0.22, h: 0.12 },
  { k: 'lBL', yaw: Math.PI / 2 + 0.5, hip: [0.07, -0.15, -0.08], R: 0.22, h: 0.12 },
  { k: 'lBR', yaw: -Math.PI / 2 - 0.5, hip: [-0.07, -0.15, -0.08], R: 0.22, h: 0.12 },
];
const SL_DEAD_LEGS = SL_LEGS.map((L, i) => [L.k, i]);
const NB_DEAD_LEGS = [['lL', 0], ['lR', 1], ['lB', 2]];
function buildSplitling() {
  const root = new THREE.Group();
  const C = bone('chassis', root, [0, SL_Y, 0]);
  {
    const P = new Parts(2);
    addWedge(P, ballProf(SL_R), WEDGE, { p: [0, 0, SL_DZ], c: SP.shell, capSlot: 'g_amber', rim: 0.8, rimOff: 0.003 });
    seamClamps(P, SL_R, SL_DZ);
    seamLines(P, ballProf(SL_R), SL_DZ, 0.05);
    wedgeDetail(P, SL_R, SL_DZ);
    // exposed seam: glowing spine on the back edge + glow grooves on both cut faces
    P.add('metal', G.cyl(0.022, 0.022, SL_R * 1.75, 8), { p: [0, 0, SL_DZ - 0.014], c: SP.dark });
    // belly plate the legs sprout from
    P.add('metal', G.box(0.2, 0.05, 0.2, 0.02), { p: [0, -0.15, -0.02], c: SP.leg });
    for (const L of SL_LEGS) P.add('metal', G.sphere(0.025, 8, 6), { p: L.hip, c: SP.dark });
    P.build(C);
  }
  for (const [k, s] of [['pL', 1], ['pR', -1]]) {
    const pb = bone(k, C, [s * 0.055, -0.11, 0.12]);
    const P = new Parts(3);
    P.add('metal', G.tube([[0, 0, 0], [s * 0.02, -0.02, 0.06], [s * -0.005, -0.035, 0.11]], 0.012, 8, 5), { c: SP.steel });
    P.add('metal', G.cone(0.012, 0.035, 5), { p: [s * -0.01, -0.036, 0.125], r: [Math.PI / 2, 0, 0], c: SP.band });
    P.add('metal', G.sphere(0.02, 8, 6), { c: SP.dark });
    P.build(pb);
  }
  for (const L of SL_LEGS) {
    const y = bone('y' + L.k, C, L.hip); y.rotation.y = L.yaw;
    const leg = bone(L.k, y);
    const P = new Parts(3);
    const pts = [[0, 0, 0], [0, 0.06, 0.09], [0, 0.04, 0.15], [0, -L.h + 0.015, L.R]];
    P.add('metal', G.tube(pts, 0.011, 12, 5), { c: SP.leg });
    P.add('metal', G.box(0.03, 0.025, 0.09, 0.008), { p: [0, 0.045, 0.06], r: [-0.6, 0, 0], c: SP.shell });
    P.add('metal', G.sphere(0.016, 8, 6), { p: pts[2], c: SP.dark });
    P.add('metal', G.cone(0.012, 0.035, 5), { p: [0, -L.h + 0.01, L.R], r: [Math.PI, 0, 0], c: SP.steel });
    P.build(leg);
  }
  return root;
}
class SplitlingRig extends SwarmRig {
  constructor() {
    super('splitling', buildSplitling);
    const B = this.B;
    this.atkDur = 0.3;
    this.gait = new Gait({ stride: 0.3, strideK: 0.05, maxStride: 0.65, duty: 0.5, lift: 0.07, offsets: [0, 0.5, 0.5, 0] });
    this.gait.p = Math.random();
    this.hitboxes = [
      hb(B.chassis, 0, 0.06, 0.13, 0.11, 'head'),
      hb(B.chassis, 0, 0, -0.02, 0.24, 'body'),
    ];
    this.muzzles = [bone('mz', B.chassis, [0, -0.1, 0.24])];
    this.eyes = bone('eye', B.chassis, [0, 0.045, 0.18]);
    this.deathDuration = 2.2;
  }
  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    const tw = this.twitch(a, dt);
    const moving = a.moving && a.state !== 'windup' && this.stunW < 0.5;
    g.update(dt, moving ? a.speed || 0 : 0);
    const w = g.w, ph = g.p * TAU;
    this.windW = damp(this.windW, a.state === 'windup' ? 1 : 0, 20, dt);
    const ak = this.atkP(dt);
    let lunge = 0, open = 0;
    if (ak >= 0) { lunge = ak < 0.3 ? easeOut(ak / 0.3) : 1 - smooth((ak - 0.3) / 0.7); open = ak < 0.28 ? 1 - easeIn(ak / 0.28) : 0; }
    const ww = ak >= 0 ? 0 : this.windW;
    const ft = this.flinchTilt(0.5);
    const drop = ww * 0.05 + this.stunW * 0.06;
    B.chassis.position.set(tw * 0.01, SL_Y + Math.abs(Math.sin(ph * 2)) * 0.018 * w - drop + Math.sin(t * 3.3) * 0.004, -ww * 0.04 + lunge * 0.14);
    B.chassis.rotation.set(0.05 * w - ww * 0.3 + lunge * 0.4 + ft.fx + tw * 0.08,
      clamp(a.aimYaw || 0, -0.6, 0.6) * 0.6 + noise1(t * 0.8) * 0.2 * (1 - w) * (1 - ww) + Math.sin(ph) * 0.06 * w,
      Math.sin(ph * 2) * 0.05 * w + ft.fz + tw * 0.12);
    const pinch = Math.max(ww, open) * 0.7 + (1 - w) * Math.max(0, noise1(t * 4)) * 0.3 + Math.abs(tw) * 0.4;
    B.pL.rotation.y = pinch * 0.8 - 0.1; B.pR.rotation.y = -(pinch * 0.8 - 0.1);
    B.pL.rotation.x = B.pR.rotation.x = -ww * 0.4 + lunge * 0.3;
    for (let i = 0; i < 4; i++) {
      const L = SL_LEGS[i], f = g.feet[i];
      _t.set(0, f.y + Math.max(0, tw) * 0.03, f.z);
      swingLeg(B[L.k], L, _t, drop);
    }
    this.glow('g_amber', 0.8 + Math.sin(t * 2.6) * 0.15 + ww);
    this.glow('g_red', 1 + ww * 0.8);
  }
  onDie() {
    bugDeathStart(this, 2.2);
    const fd = this._impulse;
    this.wreck.add(this.B.pL, _v.set(fd.x + 0.8, 1.8, fd.z + 1), _w.set(rnd(9), rnd(9), rnd(9)), 0.03);
  }
  deathUpdate(dt, t) {
    bugDeathUpdate(this, dt, t, { restY: 0.25, legs: SL_DEAD_LEGS, curlRot: -1.1, glowSlots: ['g_red', 'g_amber'], dur: this.deathDuration });
    if (t > this.deathDuration - 0.8) for (const it of this.wreck.items) it.obj.position.y -= dt * 0.4;
  }
}

// ============================================================ POUNCER
// grasshopper-legged hopper: knees fold high behind the hips, mantis scythes up front.
const PC = { sand: 0xb89a62, sandDk: 0x8a6d42, char: 0x2b2b2e, steel: 0x8d9197, stripe: 0x37312c };
const PC_Y = 0.6, PC_L1 = 0.55, PC_L2 = 0.8, PC_ANK = 0.1, PC_HIP = [0.19, -0.06, -0.12], PC_ANKZ = -0.23, PC_TOE = 0.15;
// leap key poses: [ankle z, ankle y (pelvis space), toe pitch, pelvis pitch, arm raise, scythe fold, pelvis lift]
const PC_LEAP = [[-0.45, -0.85, 1.1, -0.55, 0.5, 0.4, 0.32], [-0.2, -0.36, 0.4, -0.1, -1.3, 2.6, 0], [0.2, -0.75, -0.2, -0.25, -1.4, 1.2, 0.05]];

function buildPouncer() {
  const root = new THREE.Group();
  const pel = bone('pelvis', root, [0, PC_Y, 0.04]);
  {
    const P = new Parts(1);
    P.add('paint', G.capsule(0.17, 0.5, 6, 14), { p: [0, 0.07, 0.1], r: [Math.PI / 2, 0, 0], s: [1.15, 1, 1], c: PC.sand });
    P.add('metal', G.box(0.26, 0.1, 0.56, 0.04), { p: [0, -0.06, 0.1], c: PC.char });
    // segmented dorsal plates with stripes
    for (let k = 0; k < 5; k++) {
      const z = -0.2 + k * 0.14;
      P.add('paint', G.plate(0.3 - Math.abs(k - 2) * 0.02, 0.16, 0.03, 0.04), { p: [0, 0.235 - Math.abs(k - 2) * 0.012, z], r: [-Math.PI / 2 + 0.12, 0, 0], c: k % 2 ? PC.sandDk : PC.sand });
      P.add('paint', G.box(0.22, 0.012, 0.03, 0.005), { p: [0, 0.255 - Math.abs(k - 2) * 0.012, z - 0.05], c: PC.stripe });
    }
    P.pair('paint', () => G.plate(0.36, 0.16, 0.03, 0.05), { p: [0.19, 0.06, 0.12], r: [0, Math.PI / 2, 0], c: PC.sandDk });
    P.pair('paint', () => G.box(0.012, 0.025, 0.3, 0.005), { p: [0.208, 0.11, 0.12], c: PC.stripe });
    // hip housings + spring tail stabiliser + neck collar
    P.pair('metal', () => G.cyl(0.1, 0.1, 0.12, 14), { p: [PC_HIP[0], PC_HIP[1], PC_HIP[2]], r: [0, 0, Math.PI / 2], c: PC.char });
    P.pair('metal', () => G.cyl(0.06, 0.06, 0.04, 10), { p: [PC_HIP[0] + 0.07, PC_HIP[1], PC_HIP[2]], r: [0, 0, Math.PI / 2], c: PC.steel });
    P.add('metal', G.cyl(0.03, 0.04, 0.3, 8), { p: [0, 0.0, -0.36], r: [-1.2, 0, 0], c: PC.char });
    P.add('metal', G.cone(0.04, 0.1, 8), { p: [0, -0.06, -0.52], r: [-1.2, 0, 0], c: PC.steel });
    P.add('metal', G.torus(0.11, 0.03, 6, 16), { p: [0, 0.12, 0.42], r: [0.2, 0, 0], c: PC.char });
    P.pair('metal', () => G.sphere(0.055, 10, 8), { p: [0.13, -0.06, 0.36], c: PC.char });
    P.pair('metal', () => G.hose([[0.12, 0.12, -0.1], [0.2, 0.06, -0.15], [0.22, -0.05, -0.13]], 0.018, 5), { c: PC.char });
    P.decal(3, 0.1, 0.1, { p: [0.207, 0.04, 0.0], r: [0, Math.PI / 2, 0] });
    P.build(pel);
  }
  const head = bone('head', pel, [0, 0.15, 0.48]);
  {
    const P = new Parts(1.5);
    P.add('paint', G.extrude([[-0.08, -0.06], [0.12, -0.07], [0.23, -0.03], [0.22, 0.03], [0.1, 0.09], [-0.08, 0.08]], 0.2, 0.025), { r: [0, -Math.PI / 2, 0], c: PC.sand });
    P.add('paint', G.box(0.21, 0.025, 0.16, 0.01), { p: [0, 0.075, 0.0], r: [-0.25, 0, 0], c: PC.stripe });
    P.add('paint', G.box(0.17, 0.05, 0.06, 0.015), { p: [0, -0.02, 0.2], r: [0.35, 0, 0], c: PC.char });
    // mandibles + antennae (swept back) + eye pods
    P.pair('paint', () => G.cone(0.02, 0.1, 5), { p: [0.05, -0.08, 0.2], r: [Math.PI / 2 + 0.5, 0, 0.2], c: PC.steel });
    P.pair('paint', () => G.tube([[0.06, 0.08, 0.06], [0.1, 0.17, -0.04], [0.14, 0.25, -0.22], [0.15, 0.27, -0.42]], 0.007, 10, 4), { c: PC.char });
    P.pair('paint', () => G.cyl(0.045, 0.05, 0.05, 12), { p: [0.085, 0.03, 0.14], r: [Math.PI / 2, 0.55, 0], c: PC.char });
    P.add('g_red', G.sphere(0.035, 10, 8), { p: [0.1, 0.035, 0.16] });
    P.add('g_red', G.sphere(0.035, 10, 8), { p: [-0.1, 0.035, 0.16] });
    P.add('g_red', G.sphere(0.018, 8, 6), { p: [0, 0.055, 0.205] });
    P.build(head);
  }
  for (const [n, s] of [['L', 1], ['R', -1]]) {
    const th = bone('th' + n, pel, [s * PC_HIP[0], PC_HIP[1], PC_HIP[2]]);
    {
      const P = new Parts(1.2);
      P.add('paint', G.taper(0.13, 0.2, PC_L1 * 0.8, 0.13, 0.24), { p: [s * 0.03, -PC_L1 * 0.45, 0.0], r: [Math.PI, 0, 0], c: PC.sand, flat: true });
      P.add('paint', G.box(0.012, PC_L1 * 0.5, 0.03, 0.004), { p: [s * 0.1, -PC_L1 * 0.45, 0.06], c: PC.stripe });
      P.add('paint', G.box(0.012, PC_L1 * 0.5, 0.03, 0.004), { p: [s * 0.1, -PC_L1 * 0.45, -0.06], c: PC.stripe });
      // spring coil along the back of the thigh + knee joint
      const coil = []; for (let k = 0; k <= 36; k++) { const a = k * 0.9; coil.push([Math.cos(a) * 0.035 + s * 0.0, -0.1 - k * 0.011, Math.sin(a) * 0.035 - 0.1]); }
      P.add('metal', G.tube(coil, 0.008, 72, 4), { c: PC.steel });
      P.add('metal', G.cyl(0.012, 0.012, 0.42, 6), { p: [0, -0.3, -0.1], c: PC.char });
      P.add('metal', G.cyl(0.075, 0.075, 0.14, 12), { p: [0, -PC_L1, 0], r: [0, 0, Math.PI / 2], c: PC.char });
      P.build(th);
    }
    const sn = bone('sn' + n, th, [0, -PC_L1, 0]);
    {
      const P = new Parts(1.5);
      P.add('metal', G.box(0.06, PC_L2 * 0.92, 0.07, 0.02), { p: [0, -PC_L2 / 2, 0], c: PC.sandDk });
      P.add('metal', G.cyl(0.018, 0.018, PC_L2 * 0.7, 6), { p: [0, -PC_L2 / 2, 0.06], c: PC.steel });
      for (let k = 0; k < 4; k++) P.add('metal', G.cone(0.014, 0.05, 4), { p: [0, -0.12 - k * 0.1, -0.045], r: [-1.9, 0, 0], c: PC.char });
      P.add('metal', G.cyl(0.05, 0.05, 0.1, 10), { p: [0, -PC_L2, 0], r: [0, 0, Math.PI / 2], c: PC.char });
      P.build(sn);
    }
    const ft = bone('ft' + n, sn, [0, -PC_L2, 0]);
    {
      const P = new Parts(1.5);
      P.add('metal', G.box(0.08, 0.05, 0.32, 0.02), { p: [0, -0.02, 0.14], c: PC.char });
      P.add('metal', G.box(0.07, 0.03, 0.18, 0.01), { p: [0, 0.015, 0.08], c: PC.sand });
      P.add('metal', G.sphere(0.045, 10, 8), { c: PC.char });
      for (const x of [-0.03, 0.03]) P.add('metal', G.cone(0.016, 0.08, 5), { p: [x, -0.045, 0.31], r: [Math.PI / 2 + 0.9, 0, 0], c: PC.steel });
      P.build(ft);
    }
    const ar = bone('a' + n, pel, [s * 0.13, -0.06, 0.36]);
    {
      const P = new Parts(2);
      P.add('metal', G.box(0.05, 0.2, 0.05, 0.015), { p: [0, -0.1, 0], c: PC.sandDk });
      P.add('metal', G.sphere(0.035, 8, 6), { p: [0, -0.2, 0], c: PC.char });
      P.build(ar);
    }
    const cl = bone('c' + n, ar, [0, -0.2, 0]);
    {
      const P = new Parts(2);
      P.add('metal', G.box(0.04, 0.04, 0.16, 0.012), { p: [0, 0, 0.08], c: PC.sand });
      P.add('metal', G.extrude([[0, -0.012], [0.15, -0.03], [0.2, 0.02], [0.13, 0.0], [0, 0.015]], 0.012, 0.004), { p: [0, 0, 0.14], r: [0, -Math.PI / 2, -0.5], c: PC.steel });
      P.add('metal', G.extrude([[0, -0.01], [0.1, -0.02], [0.13, 0.015], [0.08, 0.0], [0, 0.012]], 0.01, 0.003), { p: [s * 0.02, 0, 0.14], r: [0, -Math.PI / 2, 0.4], c: PC.steel });
      P.build(cl);
    }
  }
  return root;
}

class PouncerRig extends SwarmRig {
  constructor() {
    super('pouncer', buildPouncer);
    const B = this.B;
    this.atkDur = 0.45;
    this.gait = new Gait({ stride: 0.8, strideK: 0.15, maxStride: 1.6, duty: 0.5, lift: 0.2, offsets: [0, 0.04] });
    this.gait.p = Math.random();
    this.hitboxes = [
      hb(B.head, 0, 0.01, 0.07, 0.15, 'head'),
      hb(B.pelvis, 0, 0.06, 0.25, 0.25, 'body'),
      hb(B.pelvis, 0, 0.05, -0.08, 0.27, 'body'),
      ...['L', 'R'].flatMap((n) => [hb(B['th' + n], 0, -0.2, 0, 0.14, 'limb'), hb(B['th' + n], 0, -0.42, 0, 0.11, 'limb'),
        hb(B['sn' + n], 0, -0.2, 0, 0.08, 'limb'), hb(B['sn' + n], 0, -0.45, 0, 0.08, 'limb'), hb(B['sn' + n], 0, -0.68, 0, 0.08, 'limb'), hb(B['ft' + n], 0, -0.02, 0.14, 0.1, 'limb')]),
    ];
    this.muzzles = [bone('mz', B.head, [0, -0.04, 0.26])];
    this.eyes = bone('eye', B.head, [0, 0.04, 0.2]);
    this.leapW = 0; this.lp = [0, 0, 0, 0, 0, 0, 0];
    this.deathDuration = 3.0;
  }
  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    const tw = this.twitch(a, dt);
    const leaping = a.mode === 'leap';
    this.leapW = damp(this.leapW, leaping ? 1 : 0, 14, dt);
    const lw = this.leapW;
    const moving = a.moving && a.state !== 'windup' && !leaping && this.stunW < 0.5;
    g.update(dt, moving ? a.speed || 0 : 0);
    const w = g.w * (1 - lw);
    this.windW = damp(this.windW, a.state === 'windup' ? 1 : 0, 9, dt);
    const ak = this.atkP(dt);
    let lunge = 0, slash = 0;
    if (ak >= 0) { lunge = ak < 0.3 ? easeOut(ak / 0.3) : 1 - smooth((ak - 0.3) / 0.7); slash = ak < 0.22 ? easeIn(ak / 0.22) : 1 - smooth((ak - 0.4) / 0.6) * (ak > 0.4 ? 1 : 0); }
    const ww = ak >= 0 ? this.windW * (1 - smooth(ak / 0.15)) : this.windW;
    const ft = this.flinchTilt(0.35);
    // leap key-pose blend
    const mt = clamp(a.modeT || 0, 0, 1), lp = this.lp;
    const k0 = mt < 0.5 ? PC_LEAP[0] : PC_LEAP[1], k1 = mt < 0.5 ? PC_LEAP[1] : PC_LEAP[2], u = smooth(mt < 0.5 ? mt / 0.5 : (mt - 0.5) / 0.5);
    for (let i = 0; i < 7; i++) lp[i] = lerp(k0[i], k1[i], u);
    // hop: pelvis rides up while both feet are in the air, compresses on landing
    const q = ((g.p % 1) + 1) % 1;
    const hop = q >= g.duty ? Math.sin(((q - g.duty) / (1 - g.duty)) * Math.PI) * 0.1 : -Math.sin((q / g.duty) * Math.PI) * 0.05;
    const crouch = ww * 0.17 + this.stunW * 0.1 + lunge * 0.04;
    const pitch = lerp(-0.12 + w * 0.05 + (q >= g.duty ? -0.08 : 0.06) * w + ww * 0.22 + lunge * 0.3 + ft.fx + tw * 0.05, lp[3], lw);
    B.pelvis.position.set(tw * 0.015, PC_Y + hop * w - crouch * (1 - lw) + lp[6] * lw + Math.sin(t * 2.1) * 0.008 * (1 - w), 0.04 - ww * 0.06 + lunge * 0.28);
    B.pelvis.rotation.set(pitch, clamp(a.aimYaw || 0, -0.5, 0.5) * 0.3 * (1 - lw), ft.fz + tw * 0.08);
    B.head.rotation.set(-pitch * 0.6 - ww * 0.15 + lunge * 0.25 - lw * 0.2 * u + clamp(-(a.aimPitch || 0), -0.4, 0.4) * 0.5,
      clamp(a.aimYaw || 0, -0.8, 0.8) * 0.6 + noise1(t * 0.6) * 0.35 * (1 - w) * (1 - ww) * (1 - lw), tw * 0.2);
    // legs
    const inv = invChain(B.pelvis);
    for (let i = 0; i < 2; i++) {
      const n = i ? 'R' : 'L', s = i ? -1 : 1, f = g.feet[i];
      let ty, tz, toe;
      _t.set(s * PC_HIP[0], PC_ANK + f.y, PC_ANKZ + f.z + 0.04 * ww).applyMatrix4(inv);
      ty = _t.y; tz = _t.z; toe = PC_TOE + (f.planted ? 0 : Math.sin(f.swing * Math.PI) * 0.4);
      if (lw > 0.001) { ty = lerp(ty, lp[1], lw); tz = lerp(tz, lp[0], lw); toe = lerp(toe, lp[2], lw); }
      const a2 = planarLeg(B['th' + n], B['sn' + n], tz, ty, PC_L1, PC_L2, false);
      B['th' + n].rotation.z = s * (0.05 + ww * 0.08);
      B['ft' + n].rotation.x = a2 - pitch + toe;
      // scythe arms
      const sw = Math.sin(t * 1.7 + i) * 0.06;
      const raise = lerp(-2.0 + sw - w * 0.12 * Math.sin(g.p * TAU), lp[4], lw);
      const fold = lerp(2.75, lp[5], lw);
      const armX = raise - ww * 0.5 + slash * 0.9 + tw * 0.4;
      B['a' + n].rotation.set(armX - pitch, 0, s * (0.12 + ww * 0.15));
      B['c' + n].rotation.set(lerp(fold + ww * 0.4, 1.0, slash) + (i ? 1 : -1) * noise1(t * 3 + i) * 0.06, 0, 0);
    }
    this.glow('g_red', 1 + ww * 1.0 + lw * 0.5);
  }
  onDie() {
    this.setupFall(0.3, _t.set(Math.sign(this._impulse.x) || (Math.random() < 0.5 ? -1 : 1), 0, 0.3 * this._impulse.z));
    this.sparks = this.fx('spark', 30); this.smoke = this.fx('smoke', 16);
    this.landed = false;
    const fd = this._impulse;
    this.wreck.add(this.B.cR, _v.set(fd.x * 2 - 1, 2.6, fd.z * 2 + 1), _w.set(rnd(8), rnd(8), rnd(8)), 0.06);
    const p = this.localPos(this.B.pelvis);
    this.sparks.emit(p.x, p.y, p.z, 20, { spread: 2, up: 2.5, life: 0.6 });
  }
  deathUpdate(dt, t) {
    const B = this.B;
    const k = 1 - Math.exp(-dt * 6);
    // spasm kick, then legs go limp; body falls on its side
    const kick = t < 0.5 ? Math.sin(t * 22) * 0.6 : 0;
    for (const n of ['L', 'R']) {
      B['th' + n].rotation.x += (-0.9 + kick - B['th' + n].rotation.x) * k;
      B['sn' + n].rotation.x += (1.4 - B['sn' + n].rotation.x) * k;
      B['a' + n].rotation.x += (0.6 - B['a' + n].rotation.x) * k;
    }
    B.pelvis.position.y += (0.42 - B.pelvis.position.y) * k * 0.6;
    B.head.rotation.x += (0.6 - B.head.rotation.x) * k;
    const T0 = 0.25, T1 = 0.85;
    const ang = t < T0 ? 0 : t < T1 ? easeIn((t - T0) / (T1 - T0)) * 1.45 : 1.45 + Math.sin(Math.min(1, (t - T1) / 0.3) * Math.PI) * 0.06;
    this.topple(this._fallAxis, ang, this._pivot, 0);
    if (!this.landed && t >= T1) {
      this.landed = true;
      const p = this.localPos(B.pelvis);
      this.smoke.emit(p.x, 0.2, p.z, 10, { spread: 0.8, up: 0.8, life: 1.6, color: [0.3, 0.27, 0.24], jitter: 0.5 });
      this.sparks.emit(p.x, 0.3, p.z, 16, { spread: 2, up: 2, life: 0.5 });
    }
    this.inst.setGlow(t < 0.8 ? (Math.random() < 0.5 ? 0.1 : 1.3) : Math.max(0, 1 - (t - 0.8)), 'g_red');
    this.inst.setScorch(clamp((t - 0.5) * 0.5, 0, 0.5));
    if (t > 2.3) { this.body.position.y -= dt * 0.5; for (const it of this.wreck.items) it.obj.position.y -= dt * 0.5; }
    if (t > this.deathDuration) this.deathDone = true;
  }
}

// ============================================================ RAZORBACK
// low armoured sprinter: flexing spine, row of swept blades, bladed snout + jaw. Graphite / blood red / steel.
const RB = { armor: 0x5a6069, armorLt: 0x767c86, red: 0xa01e1e, steel: 0xb4b9be, dark: 0x1e2024 };
const RB_Y = 0.55, RF_L1 = 0.3, RF_L2 = 0.34, RR_L1 = 0.33, RR_L2 = 0.36;
const RB_LEGS = [ // k, parent, hip (parent space), rest foot (root), knee forward
  { k: 'FL', par: 'chest', hip: [0.15, -0.06, 0.12], rest: [0.19, 0, 0.36], kf: false, L1: RF_L1, L2: RF_L2 },
  { k: 'FR', par: 'chest', hip: [-0.15, -0.06, 0.12], rest: [-0.19, 0, 0.36], kf: false, L1: RF_L1, L2: RF_L2 },
  { k: 'BL', par: 'rump', hip: [0.15, -0.03, -0.12], rest: [0.2, 0, -0.34], kf: true, L1: RR_L1, L2: RR_L2 },
  { k: 'BR', par: 'rump', hip: [-0.15, -0.03, -0.12], rest: [-0.2, 0, -0.34], kf: true, L1: RR_L1, L2: RR_L2 },
];
// leap key poses per leg group (foot z, y in hip-parent space) + spine pitch, head pitch, jaw
const RB_LEAP = [
  { f: [0.1, -0.3], b: [-0.4, -0.55], sp: -0.32, hd: 0.15, jaw: 0.1 },
  { f: [0.05, -0.22], b: [0.05, -0.25], sp: 0.05, hd: 0.1, jaw: 0.2 },
  { f: [0.42, -0.4], b: [-0.32, -0.36], sp: -0.15, hd: -0.25, jaw: 0.75 },
];
function buildRazorback() {
  const root = new THREE.Group();
  const spine = bone('spine', root, [0, RB_Y, 0]);
  const chest = bone('chest', spine, [0, 0.02, 0.18]);
  {
    const P = new Parts(1.2);
    P.add('paint', G.extrude([[-0.2, -0.12], [0.18, -0.14], [0.32, -0.05], [0.3, 0.08], [0.12, 0.15], [-0.2, 0.13]], 0.34, 0.03), { r: [0, -Math.PI / 2, 0], c: RB.armor });
    P.pair('paint', () => G.plate(0.32, 0.2, 0.035, 0.06), { p: [0.18, 0.0, 0.08], r: [0, Math.PI / 2, 0.15], c: RB.armorLt });
    P.pair('paint', () => G.box(0.012, 0.03, 0.3, 0.005), { p: [0.2, -0.06, 0.08], r: [0, 0, 0.15], c: RB.red });
    P.add('paint', G.plate(0.26, 0.2, 0.03, 0.05), { p: [0, 0.155, 0.0], r: [-Math.PI / 2 + 0.1, 0, 0], c: RB.armorLt });
    P.add('paint', G.box(0.03, 0.01, 0.2, 0.004), { p: [0, 0.172, 0.0], c: RB.red });
    P.add('metal', G.box(0.26, 0.06, 0.34, 0.02), { p: [0, -0.13, 0.04], c: RB.dark });
    for (let k = 0; k < 4; k++) P.pair('metal', () => G.box(0.012, 0.08, 0.02, 0.004), { p: [0.172, 0.04, -0.06 + k * 0.035], c: RB.dark });
    P.pair('metal', () => G.sphere(0.065, 10, 8), { p: [0.15, -0.06, 0.12], c: RB.dark });
    P.decal(15, 0.1, 0.1, { p: [0.196, 0.02, 0.0], r: [0, Math.PI / 2, 0.15] });
    P.build(chest);
  }
  const rump = bone('rump', spine, [0, 0, -0.16]);
  {
    const P = new Parts(1.2);
    P.add('paint', G.extrude([[-0.34, 0.0], [-0.28, -0.1], [0.14, -0.12], [0.18, 0.12], [-0.18, 0.12], [-0.34, 0.06]], 0.3, 0.03), { r: [0, -Math.PI / 2, 0], c: RB.armor });
    P.pair('paint', () => G.plate(0.26, 0.18, 0.035, 0.06), { p: [0.165, 0.0, -0.12], r: [0, Math.PI / 2, -0.1], c: RB.armorLt });
    P.pair('paint', () => G.box(0.012, 0.03, 0.22, 0.005), { p: [0.185, 0.05, -0.12], c: RB.red });
    P.add('metal', G.box(0.22, 0.05, 0.3, 0.02), { p: [0, -0.11, -0.08], c: RB.dark });
    P.pair('metal', () => G.sphere(0.07, 10, 8), { p: [0.15, -0.03, -0.12], c: RB.dark });
    // bladed tail
    P.add('metal', G.cyl(0.03, 0.045, 0.2, 8), { p: [0, 0.06, -0.42], r: [-1.1, 0, 0], c: RB.dark });
    P.add('metal', G.cyl(0.02, 0.03, 0.2, 8), { p: [0, 0.16, -0.58], r: [-1.3, 0, 0], c: RB.armorLt });
    P.add('metal', G.extrude([[0, 0], [0.22, 0.03], [0.05, 0.05]], 0.015, 0.004), { p: [0, 0.2, -0.66], r: [0.25, Math.PI / 2, 0], c: RB.steel });
    P.build(rump);
  }
  const fins = bone('fins', spine, [0, 0.12, 0]);
  {
    const P = new Parts(1.5);
    const hs = [0.18, 0.25, 0.29, 0.27, 0.22, 0.16], zs = [0.3, 0.17, 0.04, -0.1, -0.24, -0.37];
    for (let k = 0; k < 6; k++) {
      const h = hs[k], z = zs[k];
      P.add('metal', G.extrude([[-0.07, 0], [0.07, 0], [0.0, h * 0.55], [-0.11, h], [-0.06, h * 0.45]], 0.018, 0.005), { p: [0, 0.02 + (k === 0 ? 0.02 : 0), z], r: [0, -Math.PI / 2, 0], c: RB.steel });
      P.add('metal', G.box(0.05, 0.04, 0.12, 0.01), { p: [0, 0.02, z], c: RB.dark });
    }
    P.build(fins);
  }
  const head = bone('head', chest, [0, 0.05, 0.3]);
  {
    const P = new Parts(1.5);
    P.add('paint', G.extrude([[-0.06, -0.05], [0.2, -0.055], [0.3, -0.03], [0.3, 0.005], [0.14, 0.07], [-0.06, 0.08]], 0.19, 0.02), { r: [0, -Math.PI / 2, 0], c: RB.armor });
    P.add('paint', G.box(0.02, 0.012, 0.22, 0.004), { p: [0, 0.075, 0.06], r: [-0.12, 0, 0], c: RB.red });
    P.add('metal', G.extrude([[0, 0], [0.14, 0.0], [0.02, 0.07]], 0.012, 0.004), { p: [0, 0.07, -0.02], r: [0, -Math.PI / 2, 0], c: RB.steel });
    P.pair('metal', () => G.extrude([[0, -0.012], [0.18, 0.0], [0, 0.015]], 0.012, 0.004), { p: [0.1, -0.03, 0.17], r: [0, -Math.PI / 2 + 0.25, 0.1], c: RB.steel });
    P.pair('metal', () => G.box(0.025, 0.04, 0.1, 0.008), { p: [0.095, 0.02, 0.12], r: [0, 0.3, 0], c: RB.dark });
    P.pair('g_red', () => G.box(0.012, 0.016, 0.07, 0.004), { p: [0.106, 0.025, 0.13], r: [0, 0.3, 0] });
    P.add('g_red', G.sphere(0.014, 8, 6), { p: [0, 0.04, 0.24] });
    P.build(head);
  }
  const jaw = bone('jaw', head, [0, -0.05, 0.0]);
  {
    const P = new Parts(1.5);
    P.add('metal', G.extrude([[0, -0.01], [0.24, -0.03], [0.28, 0.0], [0.02, 0.02]], 0.15, 0.012), { r: [0, -Math.PI / 2, 0], c: RB.armorLt });
    for (let k = 0; k < 4; k++) P.pair('metal', () => G.cone(0.01, 0.035, 4), { p: [0.05, 0.025, 0.1 + k * 0.045], c: RB.steel });
    P.build(jaw);
  }
  for (const L of RB_LEGS) {
    const par = L.par === 'chest' ? chest : rump, s = L.hip[0] > 0 ? 1 : -1;
    const up = bone('u' + L.k, par, L.hip);
    {
      const P = new Parts(1.5);
      P.add('metal', G.taper(0.11, 0.08, L.L1 * 0.9, 0.16, 0.08), { p: [s * 0.01, -L.L1 * 0.48, 0], r: [Math.PI, 0, 0], c: RB.armor, flat: true });
      P.add('metal', G.box(0.012, L.L1 * 0.6, 0.025, 0.004), { p: [s * 0.058, -L.L1 * 0.45, 0.03], c: RB.red });
      P.add('metal', G.cyl(0.045, 0.045, 0.1, 10), { p: [0, -L.L1, 0], r: [0, 0, Math.PI / 2], c: RB.dark });
      P.build(up);
    }
    const lo = bone('l' + L.k, up, [0, -L.L1, 0]);
    {
      const P = new Parts(1.5);
      P.add('metal', G.box(0.045, L.L2 * 0.85, 0.05, 0.015), { p: [0, -L.L2 * 0.45, 0], c: RB.armorLt });
      P.add('metal', G.cyl(0.012, 0.012, L.L2 * 0.6, 6), { p: [0, -L.L2 * 0.45, L.kf ? -0.04 : 0.04], c: RB.steel });
      // blade-claw foot
      P.add('metal', G.extrude([[-0.05, 0.0], [0.1, -0.005], [0.04, 0.04], [-0.04, 0.04]], 0.04, 0.008), { p: [0, -L.L2, 0], r: [0, -Math.PI / 2, 0], c: RB.dark });
      P.add('metal', G.cone(0.012, 0.06, 4), { p: [0, -L.L2 + 0.01, 0.12], r: [Math.PI / 2, 0, 0], c: RB.steel });
      P.build(lo);
    }
  }
  return root;
}

class RazorbackRig extends SwarmRig {
  constructor() {
    super('razorback', buildRazorback);
    const B = this.B;
    this.atkDur = 0.36;
    this.gait = new Gait({ stride: 0.8, strideK: 0.16, maxStride: 2.3, duty: 0.45, lift: 0.14, offsets: [0, 0.1, 0.55, 0.65] });
    this.gait.p = Math.random();
    this.hitboxes = [
      hb(B.head, 0, 0.0, 0.12, 0.13, 'head'),
      hb(B.chest, 0, 0.0, 0.05, 0.25, 'body'),
      hb(B.rump, 0, 0.0, -0.1, 0.24, 'body'),
      hb(B.fins, 0, 0.18, 0.0, 0.22, 'body'),
    ];
    this.muzzles = [bone('mz', B.head, [0, -0.04, 0.32])];
    this.eyes = bone('eye', B.head, [0, 0.025, 0.2]);
    this.leapW = 0;
    this.deathDuration = 3.0;
  }
  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    const tw = this.twitch(a, dt);
    const leaping = a.mode === 'leap';
    this.leapW = damp(this.leapW, leaping ? 1 : 0, 14, dt);
    const lw = this.leapW, charge = a.mode === 'charge' ? 1 : 0;
    const moving = a.moving && a.state !== 'windup' && !leaping && this.stunW < 0.5;
    g.update(dt, moving ? a.speed || 0 : 0);
    const w = g.w * (1 - lw), sp01 = clamp((a.speed || 0) / this.def.speed, 0, 1.3) * w, ph = g.p * TAU;
    this.windW = damp(this.windW, a.state === 'windup' ? 1 : 0, 16, dt);
    const ak = this.atkP(dt);
    let lunge = 0, bite = 0;
    if (ak >= 0) { lunge = ak < 0.35 ? easeOut(ak / 0.35) : 1 - smooth((ak - 0.35) / 0.65); bite = ak < 0.3 ? 1 - easeIn(ak / 0.3) : 0; }
    const ww = ak >= 0 ? 0 : this.windW;
    const ft = this.flinchTilt(0.35);
    // leap pose blend
    const mt = clamp(a.modeT || 0, 0, 1);
    const K0 = mt < 0.5 ? RB_LEAP[0] : RB_LEAP[1], K1 = mt < 0.5 ? RB_LEAP[1] : RB_LEAP[2], u = smooth(mt < 0.5 ? mt / 0.5 : (mt - 0.5) / 0.5);
    // spine: gallop flex + bounce, crouch on windup
    const flex = Math.sin(ph) * 0.14 * sp01;
    const bounce = Math.abs(Math.cos(ph)) * 0.04 * sp01;
    const crouch = ww * 0.14 + this.stunW * 0.12 + charge * 0.06;
    const spP = lerp(0.04 * sp01 + ww * 0.12 + lunge * 0.12 + ft.fx + tw * 0.05 + charge * 0.08, lerp(K0.sp, K1.sp, u), lw);
    B.spine.position.set(tw * 0.015, RB_Y + bounce - 0.03 * sp01 - crouch * (1 - lw) + Math.sin(t * 2.3) * 0.006 * (1 - w), -ww * 0.05 + lunge * 0.22);
    B.spine.rotation.set(spP, clamp(a.aimYaw || 0, -0.5, 0.5) * 0.3, ft.fz + tw * 0.08 + Math.sin(ph) * 0.03 * sp01);
    B.chest.rotation.x = flex * (1 - lw) + lw * (u - 0.5) * 0.1;
    B.rump.rotation.x = -flex * (1 - lw) - lw * (u - 0.5) * 0.2;
    B.fins.scale.y = 1 + ww * 0.25 + charge * 0.15 + Math.abs(tw) * 0.2;
    B.fins.rotation.x = -ww * 0.15;
    const hp = lerp(-spP * 0.8 + ww * 0.25 + lunge * 0.1 - bite * 0.15 + charge * 0.25 + clamp(-(a.aimPitch || 0), -0.4, 0.4) * 0.5, lerp(K0.hd, K1.hd, u), lw);
    B.head.rotation.set(hp, clamp(a.aimYaw || 0, -0.8, 0.8) * 0.5 + noise1(t * 0.7) * 0.3 * (1 - w) * (1 - ww) * (1 - lw), tw * 0.2);
    B.jaw.rotation.x = Math.max(ww * 0.7, bite * 0.8, lw * lerp(K0.jaw, K1.jaw, u), (1 - w) * Math.max(0, noise1(t * 3)) * 0.2) + Math.abs(tw) * 0.3;
    // legs: feet planted in root space (IK in each hip's parent frame)
    for (let i = 0; i < 4; i++) {
      const L = RB_LEGS[i], f = g.feet[i], front = L.par === 'chest';
      const inv = front ? invChain(B.spine, B.chest) : invChain(B.spine, B.rump);
      _t.set(L.rest[0], f.y, L.rest[2] + f.z + (front ? 0.06 : -0.04) * ww).applyMatrix4(inv);
      let ty = _t.y, tz = _t.z;
      if (lw > 0.001) { const kk0 = front ? K0.f : K0.b, kk1 = front ? K1.f : K1.b; ty = lerp(ty, L.hip[1] + lerp(kk0[1], kk1[1], u), lw); tz = lerp(tz, L.hip[2] + lerp(kk0[0], kk1[0], u), lw); }
      planarLeg(B['u' + L.k], B['l' + L.k], tz, ty, L.L1, L.L2, L.kf);
      B['u' + L.k].rotation.z = (L.hip[0] > 0 ? 1 : -1) * (0.04 + ww * 0.06);
    }
    this.glow('g_red', 1 + ww * 1.2 + charge * 0.6 + lw * 0.4);
  }
  onDie() {
    this.setupFall(0.25, _t.set(Math.sign(this._impulse.x) || (Math.random() < 0.5 ? -1 : 1), 0, 0.3 * this._impulse.z));
    this.sparks = this.fx('spark', 36); this.smoke = this.fx('smoke', 16);
    this.landed = false;
    const fd = this._impulse;
    this.wreck.add(this.B.fins, _v.set(fd.x * 2.5 + rnd(0.8), 3.2, fd.z * 2.5 + rnd(0.8)), _w.set(rnd(6), rnd(3), rnd(6)), 0.12, { bounce: 0.2 });
    const p = this.localPos(this.B.spine);
    this.sparks.emit(p.x, p.y + 0.15, p.z, 26, { spread: 2.4, up: 3, life: 0.6 });
  }
  deathUpdate(dt, t) {
    const B = this.B;
    const k = 1 - Math.exp(-dt * 7);
    const kick = t < 0.6 ? Math.sin(t * 26) * 0.5 * (1 - t / 0.6) : 0;
    for (const L of RB_LEGS) {
      B['u' + L.k].rotation.x += ((L.kf ? 0.6 : -0.4) + kick - B['u' + L.k].rotation.x) * k;
      B['l' + L.k].rotation.x += ((L.kf ? -1.4 : 1.2) - B['l' + L.k].rotation.x) * k;
    }
    B.spine.position.y += (0.36 - B.spine.position.y) * k * 0.7;
    B.head.rotation.x += (0.4 - B.head.rotation.x) * k;
    B.jaw.rotation.x += (0.6 - B.jaw.rotation.x) * k;
    const T0 = 0.1, T1 = 0.6;
    const ang = t < T0 ? 0 : t < T1 ? easeIn((t - T0) / (T1 - T0)) * 1.5 : 1.5 + Math.sin(Math.min(1, (t - T1) / 0.3) * Math.PI) * 0.06;
    this.topple(this._fallAxis, ang, this._pivot, 0);
    if (!this.landed && t >= T1) {
      this.landed = true;
      const p = this.localPos(B.spine);
      this.smoke.emit(p.x, 0.2, p.z, 10, { spread: 1, up: 0.8, life: 1.6, color: [0.28, 0.27, 0.26], jitter: 0.5 });
      this.sparks.emit(p.x, 0.25, p.z, 18, { spread: 2.5, up: 2, life: 0.5 });
    }
    if (this.landed && t < 2 && Math.random() < dt * 6) { const p = this.localPos(B.chest); this.smoke.emit(p.x, Math.max(0.2, p.y), p.z, 1, { spread: 0.2, up: 1, life: 1.5, color: [0.2, 0.2, 0.2] }); }
    this.inst.setGlow(t < 0.7 ? (Math.random() < 0.5 ? 0.1 : 1.4) : Math.max(0, 1 - (t - 0.7)), 'g_red');
    this.inst.setScorch(clamp((t - 0.4) * 0.5, 0, 0.5));
    if (t > 2.3) { this.body.position.y -= dt * 0.45; for (const it of this.wreck.items) it.obj.position.y -= dt * 0.45; }
    if (t > this.deathDuration) this.deathDone = true;
  }
}

// ============================================================ HYDRA
// two fused lumpy nanite masses (each later a splitter) on a glowing seam, three sensor stalks, four crab legs.
const HY = { plum: 0x8a7590, plumDk: 0x5e4e68, bronze: 0x8e6b36, dark: 0x1d1c21, steel: 0x7e8188 };
const HY_Y = 1.05, HY_L1 = 0.55, HY_L2 = 0.78, HY_S = [0.85, 0.9, 1.25];
const HY_LEGS = [
  { k: 'FL', hip: [0.42, -0.32, 0.38], rest: [0.76, 0, 0.66] },
  { k: 'FR', hip: [-0.42, -0.32, 0.38], rest: [-0.76, 0, 0.66] },
  { k: 'BL', hip: [0.42, -0.32, -0.38], rest: [0.76, 0, -0.62] },
  { k: 'BR', hip: [-0.42, -0.32, -0.38], rest: [-0.76, 0, -0.62] },
];
const HY_HEADS = [
  { i: 0, p: [0, 0.3, 0.58], len: 0.26, yaw: 0, up: 0.35 },
  { i: 1, p: [0.3, 0.08, 0.66], len: 0.22, yaw: 0.45, up: 0.05 },
  { i: 2, p: [-0.3, 0.08, 0.66], len: 0.22, yaw: -0.45, up: 0.05 },
];
function lumpGeo(r, seed, amp = 0.09) {
  const g = new THREE.IcosahedronGeometry(r, 3);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    _v.fromBufferAttribute(p, i);
    const n = Math.sin(_v.x * 9 + seed) * Math.sin(_v.y * 8 + seed * 2) * Math.sin(_v.z * 7 + seed * 3) + 0.5 * Math.sin(_v.x * 17 - _v.z * 13 + seed);
    _v.multiplyScalar(1 + n * amp);
    p.setXYZ(i, _v.x, _v.y, _v.z);
  }
  return g;
}
function buildHydra() {
  const root = new THREE.Group();
  const C = bone('chassis', root, [0, HY_Y, 0]);
  {
    const P = new Parts(0.8);
    // glowing seam slab between the two halves + bronze staples across it
    P.add('g_green', G.sphere(0.5, 16, 12), { s: [0.05, 0.86, 1.16] });
    // front optic cluster + intake
    P.add('metal', G.box(0.34, 0.2, 0.12, 0.04), { p: [0, -0.05, 0.62], c: HY.dark });
    for (const [x, y] of [[0.09, -0.02], [-0.09, -0.02], [0, -0.1]]) P.add('g_red', G.sphere(0.03, 10, 8), { p: [x, y, 0.685] });
    for (const L of HY_LEGS) P.add('metal', G.sphere(0.13, 12, 10), { p: L.hip, c: HY.dark });
    P.add('metal', G.box(0.7, 0.2, 0.9, 0.06), { p: [0, -0.33, 0], c: HY.dark });
    P.build(C);
  }
  for (const [n, s, seed] of [['hL', 1, 1.3], ['hR', -1, 4.1]]) {
    const hb_ = bone(n, C, [s * 0.3, 0, 0]);
    const P = new Parts(0.8);
    P.add('paint', lumpGeo(0.55, seed), { s: HY_S, c: HY.plum, flat: true });
    // secondary nanite tumours
    for (const [x, y, z, r] of [[0.3, 0.25, 0.25, 0.2], [0.35, -0.1, -0.35, 0.22], [0.15, 0.4, -0.25, 0.18]]) P.add('paint', lumpGeo(r, seed + x * 7, 0.12), { p: [s * x, y, z], c: HY.plumDk, flat: true });
    // bronze armour patches (spherical caps hugging the mass)
    const cap = (ph0, phL, th0, thL, r = 0.585) => P.add('paint', G.sphere(r, 10, 6, ph0, phL, th0, thL), { s: HY_S, c: HY.bronze });
    if (s > 0) { cap(-0.4, 0.9, 0.35, 0.5); cap(-1.3, 0.7, 0.9, 0.5); cap(0.9, 0.7, 0.5, 0.6); }
    else { cap(Math.PI - 0.5, 0.9, 0.35, 0.5); cap(Math.PI + 0.6, 0.7, 0.9, 0.5); cap(Math.PI - 1.6, 0.7, 0.5, 0.6); }
    // segment seams: dark clamp bands with a thin glowing repair crack beside one of them
    for (const z of [-0.33, 0.3]) {
      const k = Math.sqrt(1 - (z / (0.55 * HY_S[2])) ** 2) * 0.55;
      P.add('metal', G.torus(k, 0.035, 5, 28, Math.PI * 0.8), { p: [0, 0, z], r: [0, 0, s > 0 ? -Math.PI * 0.4 : Math.PI * 0.6], s: [HY_S[0] * 1.06, HY_S[1] * 1.06, 1], c: HY.dark });
    }
    P.add('g_green', G.torus(0.5, 0.008, 4, 24, Math.PI * 0.55), { p: [0, 0, 0.36], r: [0, 0, s > 0 ? -Math.PI * 0.3 : Math.PI * 0.75], s: [HY_S[0] * 1.05, HY_S[1] * 1.05, 1] });
    // nanite vents (green throats)
    for (const [y, z] of [[0.3, -0.05], [0.12, -0.5]]) {
      const x = s * 0.4;
      P.add('metal', G.cyl(0.07, 0.09, 0.14, 10), { p: [x, y, z], r: [0, 0, -s * 0.9], c: HY.dark });
      P.add('g_green', G.cyl(0.05, 0.05, 0.02, 10), { p: [x + s * 0.055, y + 0.045, z], r: [0, 0, -s * 0.9] });
    }
    // bronze staples bridging the seam (they leave with this half)
    if (s > 0) for (let k = 0; k < 5; k++) { const a = -0.9 + k * 0.45; P.add('metal', G.box(0.36, 0.05, 0.08, 0.015), { p: [-0.3, Math.cos(a) * 0.47, Math.sin(a) * 0.6], r: [a, 0, 0], c: HY.bronze }); }
    P.add('metal', G.hose([[s * 0.05, 0.45, 0.35], [s * 0.3, 0.42, 0.1], [s * 0.42, 0.2, -0.05]], 0.03, 8), { c: HY.dark });
    P.decal(s > 0 ? 2 : 11, 0.16, 0.16, { p: [s * 0.5, -0.05, 0.25], r: [0, s * 1.2, 0] });
    P.build(hb_);
  }
  for (const H of HY_HEADS) {
    const nk = bone('k' + H.i, C, H.p); nk.rotation.set(-H.up, H.yaw, 0);
    {
      const P = new Parts(1.5);
      for (let k = 0; k < 3; k++) P.add('metal', G.cyl(0.06 - k * 0.008, 0.07 - k * 0.008, H.len / 3 - 0.01, 10), { p: [0, 0, (k + 0.5) * (H.len / 3)], r: [Math.PI / 2, 0, 0], c: k % 2 ? HY.steel : HY.dark });
      P.add('metal', G.cyl(0.015, 0.015, H.len, 6), { p: [0.05, 0.03, H.len / 2], r: [Math.PI / 2, 0, 0], c: HY.bronze });
      P.build(nk);
    }
    const hd = bone('h' + H.i, nk, [0, 0, H.len]);
    {
      const P = new Parts(1.5);
      P.add('metal', G.box(0.17, 0.12, 0.2, 0.04), { p: [0, 0, 0.08], c: HY.bronze });
      P.add('metal', G.box(0.19, 0.04, 0.16, 0.015), { p: [0, 0.07, 0.05], c: HY.plumDk });
      P.add('metal', G.box(0.13, 0.06, 0.04, 0.012), { p: [0, -0.01, 0.18], c: HY.dark });
      P.add('metal', G.cyl(0.008, 0.008, 0.16, 5), { p: [0.05, 0.12, 0.0], r: [-0.4, 0, 0.2], c: HY.steel });
      P.add('g_red', G.sphere(0.028, 10, 8), { p: [0.035, -0.005, 0.2] });
      P.add('g_red', G.sphere(0.028, 10, 8), { p: [-0.035, -0.005, 0.2] });
      P.build(hd);
    }
  }
  for (const L of HY_LEGS) {
    const s = L.hip[0] > 0 ? 1 : -1;
    const y = bone('y' + L.k, C, L.hip);
    const f = bone('f' + L.k, y);
    {
      const P = new Parts(1);
      P.add('paint', G.taper(0.2, 0.15, HY_L1 * 0.85, 0.24, 0.16), { p: [0, -HY_L1 * 0.48, 0], r: [Math.PI, 0, 0], c: HY.plum, flat: true });
      P.add('paint', G.plate(0.18, HY_L1 * 0.55, 0.03, 0.05), { p: [0, -HY_L1 * 0.45, 0.12], r: [0.0, 0, 0], c: HY.bronze });
      P.add('metal', G.cyl(0.11, 0.11, 0.24, 12), { p: [0, -HY_L1, 0], r: [0, 0, Math.PI / 2], c: HY.dark });
      P.build(f);
    }
    const tb = bone('t' + L.k, f, [0, -HY_L1, 0]);
    {
      const P = new Parts(1);
      P.add('metal', G.taper(0.14, 0.1, HY_L2 * 0.8, 0.16, 0.12), { p: [0, -HY_L2 * 0.42, 0], c: HY.plumDk, flat: true });
      P.add('metal', G.cyl(0.03, 0.03, HY_L2 * 0.6, 8), { p: [0, -HY_L2 * 0.45, -0.09], c: HY.steel });
      P.add('metal', G.cyl(0.12, 0.17, 0.1, 12), { p: [0, -HY_L2 + 0.05, 0], c: HY.dark });
      for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; P.add('metal', G.cone(0.035, 0.08, 5), { p: [Math.sin(a) * 0.14, -HY_L2 + 0.03, Math.cos(a) * 0.14], r: [Math.cos(a) * 1.9, 0, -Math.sin(a) * 1.9], c: HY.steel }); }
      P.build(tb);
    }
  }
  return root;
}

class HydraRig extends SwarmRig {
  constructor() {
    super('hydra', buildHydra);
    const B = this.B;
    this.atkDur = 0.95;
    this.gait = new Gait({ stride: 0.8, strideK: 0.2, maxStride: 1.4, duty: 0.75, lift: 0.18, offsets: [0, 0.5, 0.75, 0.25] });
    this.gait.p = Math.random();
    this.hitboxes = [
      hb(B.hL, 0.05, 0, 0.0, 0.5, 'body'), hb(B.hL, 0.05, 0, 0.42, 0.42, 'body'), hb(B.hL, 0.05, 0, -0.42, 0.42, 'body'),
      hb(B.hR, -0.05, 0, 0.0, 0.5, 'body'), hb(B.hR, -0.05, 0, 0.42, 0.42, 'body'), hb(B.hR, -0.05, 0, -0.42, 0.42, 'body'),
      ...HY_HEADS.map((H) => hb(B['h' + H.i], 0, 0, 0.09, 0.14, 'head')),
    ];
    this.muzzles = [bone('mz', B.chassis, [0, -0.05, 0.75])];
    this.eyes = bone('eye', B.h0, [0, 0, 0.21]);
    this.deathDuration = 2.8;
  }
  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    const tw = this.twitch(a, dt);
    const moving = a.moving && a.state !== 'windup' && this.stunW < 0.5;
    g.update(dt, moving ? a.speed || 0 : 0);
    const w = g.w, ph = g.p * TAU;
    for (let i = 0; i < 4; i++) if (g.feet[i].landed) this.onStep?.(i, true);
    this.windW = damp(this.windW, a.state === 'windup' ? 1 : 0, 7, dt);
    const ak = this.atkP(dt);
    let rear = this.windW, slam = 0;
    if (ak >= 0) {
      rear = Math.max(ak < 0.3 ? 1 - (1 - this.windW) * (1 - smooth(ak / 0.3)) : 0, ak < 0.45 ? 1 - smooth((ak - 0.3) / 0.15) : 0);
      slam = ak < 0.3 ? 0 : ak < 0.45 ? easeIn((ak - 0.3) / 0.15) : 1 - smooth((ak - 0.45) / 0.55);
      if (!this._slammed && ak >= 0.45) {
        this._slammed = true; this.onStep?.(4, true);
        if (!this.dust) { this.dust = this.fx('smoke', 14); this.sparks = this.fx('spark', 24); }
        const p = this.localPos(B.chassis, undefined, 0, -0.3, 0.8);
        this.dust.emit(p.x, 0.15, p.z, 8, { spread: 1.2, up: 0.6, life: 1.2, color: [0.35, 0.32, 0.28], jitter: 0.6 });
        this.sparks.emit(p.x, 0.2, p.z, 16, { spread: 2.5, up: 2.5, life: 0.5, color: [0.5, 1, 0.6] });
      }
    } else this._slammed = false;
    const ft = this.flinchTilt(0.15);
    const sway = Math.sin(ph) * 0.05 * w;
    B.chassis.position.set(sway + tw * 0.02, HY_Y + Math.abs(Math.cos(ph * 2)) * 0.03 * w - this.stunW * 0.15 + rear * 0.12 - slam * 0.16 + Math.sin(t * 1.3) * 0.012, rear * -0.08 + slam * 0.18);
    B.chassis.rotation.set(-rear * 0.32 + slam * 0.22 + ft.fx + tw * 0.04 + 0.03 * w,
      clamp(a.aimYaw || 0, -0.5, 0.5) * 0.25 + Math.sin(ph) * 0.04 * w,
      -sway * 0.8 + ft.fz + tw * 0.05);
    // halves breathe apart a hair along the seam (regen pulse)
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.4);
    B.hL.position.x = 0.3 + pulse * 0.012 + rear * 0.02 + Math.abs(tw) * 0.03; B.hR.position.x = -B.hL.position.x;
    // heads: weave independently, track the aim, recoil back on windup, strike on slam
    for (const H of HY_HEADS) {
      const k = B['k' + H.i], h = B['h' + H.i], o = H.i * 2.3;
      const idleW = (1 - rear) * (1 - slam);
      k.rotation.set(-H.up + noise1(t * 0.8 + o) * 0.25 * idleW - rear * 0.5 + slam * 0.7 + tw * 0.3,
        H.yaw + clamp(a.aimYaw || 0, -0.8, 0.8) * 0.4 + noise1(t * 0.6 + o + 5) * 0.4 * idleW, 0);
      h.rotation.set(H.up * 0.6 + noise1(t * 1.3 + o + 9) * 0.2 * idleW + rear * 0.3 - slam * 0.4 + clamp(-(a.aimPitch || 0), -0.4, 0.4) * 0.5,
        noise1(t * 1.1 + o + 2) * 0.3 * idleW, noise1(t * 0.7 + o) * 0.2);
    }
    // legs
    const inv = invChain(B.chassis);
    for (let i = 0; i < 4; i++) {
      const L = HY_LEGS[i], f = g.feet[i];
      _t.set(L.rest[0], f.y, L.rest[2] + f.z).applyMatrix4(inv);
      spiderLeg(B['y' + L.k], B['f' + L.k], B['t' + L.k], _t.x, _t.y, _t.z, HY_L1, HY_L2, true);
    }
    this.glow('g_green', 0.35 + pulse * 0.25 + rear * 0.5 + slam * 0.4);
    this.glow('g_red', 1 + rear * 0.8);
  }
  onDie() {
    const B = this.B, fd = this._impulse;
    this.embers = this.fx('ember', 70); this.smoke = this.fx('smoke', 24);
    const p = this.localPos(B.chassis);
    this.embers.emit(p.x, p.y, p.z, 60, { spread: 3.5, up: 3.5, life: 0.9, color: [0.4, 1, 0.55], jitter: 0.5 });
    this.smoke.emit(p.x, p.y, p.z, 10, { spread: 1, up: 1, life: 2, color: [0.26, 0.25, 0.27], jitter: 0.6 });
    const yaw = B.chassis.rotation.y, cx = Math.cos(yaw), sx = -Math.sin(yaw);
    this.wreck.add(B.hL, _v.set(cx * 3 + fd.x, 3.2, sx * 3 + fd.z), _w.set(rnd(2), rnd(2), -3), 0.5, { bounce: 0.2, friction: 0.5 });
    this.wreck.add(B.hR, _v.set(-cx * 3 + fd.x, 3.0, -sx * 3 + fd.z), _w.set(rnd(2), rnd(2), 3), 0.5, { bounce: 0.2, friction: 0.5 });
    this.wreck.add(B.k0, _v.set(fd.x + rnd(1), 2.5, fd.z + 2), _w.set(rnd(6), rnd(6), rnd(6)), 0.12);
    this.seam = meshOf(B.chassis, 'g_green');
    this.dropV = 0;
  }
  deathUpdate(dt, t) {
    const B = this.B;
    const k = 1 - Math.exp(-dt * 5);
    if (this.seam) { const s = Math.max(0.01, 1 - t * 2.5); this.seam.scale.set(1, s, s); this.seam.visible = s > 0.05; }
    this.inst.setGlow(t < 0.12 ? 3 : Math.max(0, 1.4 - t * 0.9), 'g_green');
    this.inst.setGlow(t < 0.8 ? (Math.random() < 0.5 ? 0.1 : 1.4) : Math.max(0, 1 - (t - 0.8)), 'g_red');
    // the empty frame drops onto its buckling legs
    this.dropV -= 12 * dt;
    B.chassis.position.y = Math.max(0.42, B.chassis.position.y + this.dropV * dt);
    B.chassis.rotation.x += (0.2 - B.chassis.rotation.x) * k;
    for (const L of HY_LEGS) { B['f' + L.k].rotation.x += (-1.7 - B['f' + L.k].rotation.x) * k; B['t' + L.k].rotation.x += (2.2 - B['t' + L.k].rotation.x) * k; }
    for (const H of [1, 2]) { B['k' + H].rotation.x += (0.9 - B['k' + H].rotation.x) * k; }
    if (t < 1.6 && Math.random() < dt * 12) { const p = this.localPos(B.chassis); this.embers.emit(p.x + rnd(0.4), p.y, p.z + rnd(0.5), 2, { spread: 1, up: 2, life: 0.6, color: [0.4, 1, 0.55] }); }
    this.inst.setScorch(clamp(t * 0.4, 0, 0.5));
    if (t > 1.7) { this.body.position.y = -(t - 1.7) * 0.5; for (const it of this.wreck.items) it.obj.position.y -= dt * 0.5; }
    if (t > this.deathDuration) this.deathDone = true;
  }
}

export const BUILDERS = {
  nibbler: () => new NibblerRig(),
  mine: () => new MineRig(),
  splitter: () => new SplitterRig(),
  splitling: () => new SplitlingRig(),
  pouncer: () => new PouncerRig(),
  razorback: () => new RazorbackRig(),
  hydra: () => new HydraRig(),
};
