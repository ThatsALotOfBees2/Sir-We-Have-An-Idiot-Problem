// Infantry C: skitter (four-legged sprinter) and bomber ("Boomer", rolling sphere bomb).
import * as THREE from 'three';
import { ENEMIES } from '../../data/enemies.js';
import { G, F, TAU, DECAL, RigBase, bakeParts, attachMeshes, makeRobotMaterial, ik2, clamp, lerp, smooth, damp, fract, noise1 } from './infantryKit.js';
import { piston, cable, bolts, optic, vent, clawGeo, plateGeo, trapGeo, decal } from './infantryParts.js';

const RED = 0xff1a0a, ORANGE = 0xff6a12;
const _v = new THREE.Vector3(), _t = new THREE.Vector3(), _pole = new THREE.Vector3(), _inv = new THREE.Matrix4(), _q = new THREE.Quaternion();

// ============================================================ SKITTER
const SKY = 0.42;                       // chassis height
const SK_L1 = 0.46, SK_L2 = 0.6;
const GRAPH = 0x34383e, SKOR = 0xc0601a;
const LEGS = [
  // name, side(+1 = left/+X), front(+1)/back(-1), hip pos in chassis space, phase offset (trot: diagonal pairs)
  { k: 'FL', s: 1, f: 1, hip: [0.15, 0.03, 0.2], off: 0 },
  { k: 'FR', s: -1, f: 1, hip: [-0.15, 0.03, 0.2], off: 0.5 },
  { k: 'BL', s: 1, f: -1, hip: [0.15, 0.03, -0.18], off: 0.5 },
  { k: 'BR', s: -1, f: -1, hip: [-0.15, 0.03, -0.18], off: 0 },
];
const restFoot = (L) => [L.s * 0.44, 0, L.f * 0.34];

function skitterGeo(add) {
  // carapace (lathe dome, stretched), belly, armour ridges
  add('chassis', G.lathe([[0, -0.09], [0.17, -0.08], [0.23, -0.04], [0.25, 0.01], [0.22, 0.06], [0.14, 0.1], [0, 0.115]], 20), { ...F.paint(GRAPH, 0.45), s: [1, 1.35, 1.45] });
  add('chassis', G.box(0.26, 0.06, 0.5, 0.02), { ...F.dark(0x1e2024), p: [0, -0.09, 0] });
  vent(add, 'chassis', [0, -0.122, 0.0], 0.16, 0.26, ORANGE, 2.6, [Math.PI / 2, 0, 0], 5, 1);
  for (let i = 0; i < 4; i++) add('chassis', G.extrude([[-0.1, 0], [0.1, 0], [0.085, 0.025], [-0.085, 0.025]], 0.09, 0.008), { ...F.paint(i % 2 ? SKOR : GRAPH, 0.45), p: [0, 0.095 - Math.abs(i - 1.5) * 0.012, 0.15 - i * 0.1], rot: [Math.PI / 2 - 0.15 + i * 0.1, 0, 0] });
  decal(add, 'chassis', DECAL.hazard, 0.14, 0.04, [0, 0.121, -0.07], [-Math.PI / 2, 0, 0], 'strip', 0.35);
  for (const s of [1, -1]) {
    add('chassis', G.box(0.04, 0.06, 0.26, 0.012), { ...F.paint(SKOR), p: [s * 0.235, 0.0, 0.0] });
    bolts(add, 'chassis', [[s * 0.256, 0.0, 0.08], [s * 0.256, 0.0, -0.08]], 0.01, s > 0 ? 'x' : '-x');
  }
  // rear heat sink + whip antenna
  for (let i = 0; i < 4; i++) add('chassis', G.box(0.18, 0.012, 0.06, 0.003), { ...F.metal(0x6a6e74, 0.35), p: [0, 0.02 + i * 0.022, -0.34] });
  add('chassis', G.box(0.16, 0.08, 0.02, 0.005), { ...F.glow(ORANGE, 1.8, 1), p: [0, 0.05, -0.32] });
  cable(add, 'chassis', [[0.06, 0.1, -0.28], [0.08, 0.25, -0.36], [0.1, 0.38, -0.48]], 0.004, F.metal(0x888888, 0.4), 10);
  add('chassis', G.sphere(0.012, 8, 6), { ...F.glow(RED, 4, 0), p: [0.1, 0.38, -0.48] });
  // hip sockets
  for (const L of LEGS) add('chassis', G.sphere(0.06, 12, 10), { ...F.dark(0x1e2024), p: L.hip });
  // head: wedge with eye cluster
  add('head', G.extrude([[-0.06, -0.04], [0.12, -0.03], [0.17, 0.0], [0.12, 0.05], [-0.05, 0.06]], 0.2, 0.02), { ...F.paint(GRAPH, 0.4), rot: [0, -Math.PI / 2, 0] });
  add('head', G.box(0.2, 0.02, 0.1, 0.008), { ...F.paint(SKOR), p: [0, 0.055, 0.04] });
  optic(add, 'head', [0.045, 0.02, 0.15], 0.026, RED, 3.2);
  optic(add, 'head', [-0.045, 0.02, 0.15], 0.026, RED, 3.2);
  optic(add, 'head', [0.075, -0.012, 0.135], 0.013, ORANGE, 2.6, [0, 0.4, 0]);
  optic(add, 'head', [-0.075, -0.012, 0.135], 0.013, ORANGE, 2.6, [0, -0.4, 0]);
  // mandibles
  for (const [k, s] of [['mandL', 1], ['mandR', -1]]) {
    const g = clawGeo(0.17, 0.03, 0.014); g.rotateX(-Math.PI / 2); g.rotateY(s * 0.0);
    add(k, g, { ...F.metal(0xa8a49e, 0.28), rot: [0, 0, s * Math.PI / 2] });
    add(k, G.cyl(0.02, 0.02, 0.03, 8), { ...F.dark(0x1e2024) });
  }
  // legs
  for (const L of LEGS) {
    const fem = 'fem' + L.k, tib = 'tib' + L.k;
    add(fem, G.box(0.06, SK_L1 * 0.9, 0.075, 0.02, 2), { ...F.paint(GRAPH), p: [0, -SK_L1 * 0.5, 0] });
    add(fem, plateGeo(0.07, SK_L1 * 0.6, 0.02, 0.02), { ...F.paint(SKOR), p: [0, -SK_L1 * 0.5, 0.042] });
    piston(add, fem, [0, -0.04, -0.05], [0, -SK_L1 + 0.05, -0.045], 0.011);
    add(fem, G.sphere(0.045, 12, 8), { ...F.dark(0x1e2024), p: [0, -SK_L1, 0] });
    add(tib, G.extrude([[-0.025, 0], [0.03, 0], [0.035, -0.18], [0.012, -SK_L2 + 0.02], [0.0, -SK_L2], [-0.012, -SK_L2 + 0.04], [-0.02, -0.2]], 0.045, 0.008).rotateY(-Math.PI / 2), { ...F.dark(0x2a2d32) });
    add(tib, G.box(0.05, 0.16, 0.05, 0.012), { ...F.paint(GRAPH), p: [0, -0.1, 0] });
    add(tib, G.cyl(0.006, 0.014, 0.08, 6), { ...F.chrome(), p: [0, -SK_L2 - 0.02, 0] });
    cable(add, tib, [[0.02, -0.02, -0.02], [0.03, -0.12, -0.03], [0.02, -0.22, -0.02]], 0.006);
  }
}

class SkitterRig extends RigBase {
  constructor() {
    const def = ENEMIES.skitter;
    const mat = makeRobotMaterial('worn');
    super(def, [mat]);
    const B = {};
    const n = (name, parent, x = 0, y = 0, z = 0) => { const o = new THREE.Group(); o.name = name; o.position.set(x, y, z); parent.add(o); B[name] = o; return o; };
    n('chassis', this.body, 0, SKY, 0);
    n('head', B.chassis, 0, 0.02, 0.33);
    n('mandL', B.head, 0.06, -0.03, 0.12); n('mandR', B.head, -0.06, -0.03, 0.12);
    for (const L of LEGS) { n('fem' + L.k, B.chassis, ...L.hip); n('tib' + L.k, B['fem' + L.k], 0, -SK_L1, 0); }
    this.B = B;
    attachMeshes(B, bakeParts('skitter', skitterGeo), mat);
    this.hb(B.head, [0, 0.01, 0.06], 0.13, 'head');
    this.hb(B.chassis, [0, 0, 0.0], 0.3, 'body');
    this.hb(B.chassis, [0, 0, -0.25], 0.2, 'body');
    const m = new THREE.Object3D(); m.position.set(0, -0.02, 0.2); B.head.add(m); this.muzzles.push(m);
    const e = new THREE.Object3D(); e.position.set(0, 0.02, 0.16); B.head.add(e); this.eyes = e;
    this.feet = LEGS.map((L) => ({ L, pos: new THREE.Vector3(...restFoot(L)) }));
    this.phase = Math.random(); this.moveW = 0; this.stunW = 0; this.windW = 0;
    this.detachable = [{ node: B.femFL, radius: 0.06, force: 1.3 }, { node: B.femBR, radius: 0.06, force: 1.3 }, { node: B.head, radius: 0.08 }];
    this.noTopple = true; this.deathDur = 2.8;
    this.dropY = 0; this.dropV = 0; this.rollA = 0; this.rollV = 0;
  }
  _legs(curl = 0) {
    const B = this.B;
    B.chassis.updateMatrix(); _inv.copy(B.chassis.matrix).invert();
    _q.copy(B.chassis.quaternion).invert();
    for (const F of this.feet) {
      const L = F.L;
      _t.copy(F.pos);
      if (curl > 0) { _t.lerp(_v.set(L.s * 0.18, SKY + 0.05 + this.body.position.y, L.f * 0.15), curl); }
      _t.applyMatrix4(_inv);
      _pole.set(L.s * 0.5, 1, L.f * 0.25).applyQuaternion(_q);
      ik2(B['fem' + L.k], B['tib' + L.k], _v.set(...L.hip), _t, _pole, SK_L1, SK_L2, 1);
    }
  }
  pose(dt, a) {
    const B = this.B, def = this.def, t = this.time, st = a.state;
    if (st === 'attack' && this.attackAge > 0.8) this.attack();
    const spd = clamp(a.speed || 0, 0, def.speed * 1.6);
    const moving = st !== 'stunned' && spd > 0.15;
    this.moveW = damp(this.moveW, moving ? smooth(spd / 2) : 0, 10, dt);
    this.stunW = damp(this.stunW, st === 'stunned' ? 1 : 0, 6, dt);
    this.windW = damp(this.windW, st === 'windup' ? 1 : 0, 16, dt);
    const sp01 = clamp(spd / def.speed, 0, 1.5);
    const S = 0.32 + 0.43 * Math.min(1, sp01), duty = lerp(0.6, 0.4, Math.min(1, sp01)), lift = 0.08 + 0.08 * sp01;
    if (moving) this.phase = fract(this.phase + dt * spd / (S / duty));
    const w = this.moveW, sw = this.stunW;
    const tw = sw > 0.01 ? (noise1(t * 31) + (noise1(t * 5) > 0.4 ? noise1(t * 77) * 2 : 0)) * sw : 0;
    for (const F of this.feet) {
      const L = F.L, r = restFoot(L), p = fract(this.phase + L.off);
      let z, y;
      if (p < duty) { z = S / 2 - S * (p / duty); y = 0; }
      else { const u = (p - duty) / (1 - duty), su = u * u * (3 - 2 * u); z = -S / 2 + S * su; y = lift * Math.sin(Math.PI * u); }
      // idle: occasional leg shuffle / tap
      const tap = (1 - w) * (1 - sw) * Math.max(0, noise1(t * 0.9 + L.off * 7 + L.f * 3) - 0.55) * 0.25;
      F.pos.set(r[0] + tw * 0.02 * L.s, y * w + tap + Math.max(0, tw) * 0.05, r[2] + z * w);
    }
    // chassis: trot bounce, lean into speed, lunge (windup crouch back → strike forward), stun slump
    const age = this.attackAge;
    let sk = 0, rec = 0; if (age < 0.08) sk = smooth(age / 0.08); else if (age < 0.4) { sk = 1; rec = smooth((age - 0.08) / 0.32); }
    const atkOn = age < 0.4, ww = this.windW;
    const lungeZ = atkOn ? lerp(lerp(-0.1, 0.24, sk), 0, rec) : -0.1 * ww;
    const lungeP = atkOn ? lerp(lerp(-0.3, 0.3, sk), 0, rec) : -0.3 * ww;
    const bounce = Math.abs(Math.sin(this.phase * TAU)) * 0.035 * w * sp01;
    const breathe = Math.sin(t * 2.4) * 0.008 * (1 - w);
    B.chassis.position.set(tw * 0.02, SKY - 0.04 * w * sp01 + bounce + breathe - sw * 0.16 - ww * 0.08 - (atkOn ? (1 - rec) * 0.06 : 0), lungeZ + this.flinchP * 0.05);
    B.chassis.rotation.set(0.08 * w * sp01 + lungeP + this.flinchP + sw * 0.12 + tw * 0.06, Math.sin(this.phase * TAU) * 0.05 * w, Math.sin(this.phase * TAU) * 0.04 * w + this.flinchR + tw * 0.1);
    // head: scan / track
    const scan = (1 - ww) * (1 - sw);
    B.head.rotation.set(-lungeP * 0.5 - clamp(a.aimPitch || 0, -0.5, 0.5) * 0.6 + noise1(t * 0.5) * 0.15 * scan + sw * 0.4,
      clamp(a.aimYaw || 0, -0.7, 0.7) * 0.8 + noise1(t * 0.7 + 3) * 0.35 * scan * (1 - w * 0.7), tw * 0.2);
    // mandibles: chitter idle, open on windup, snap on strike
    const open = Math.max(ww, atkOn ? 1 - sk : 0) * 0.9 + Math.max(0, noise1(t * 6)) * 0.25 * scan + Math.abs(tw) * 0.5;
    B.mandL.rotation.y = open * 0.9 - 0.15; B.mandR.rotation.y = -(open * 0.9 - 0.15);
    this._legs();
    this.glow.set(1 + ww * 0.8, 1 + 0.6 * w + ww, 1);
  }
  deathPose(dt, t) {
    // drop under gravity, roll partly onto the back, legs curl in
    const B = this.B;
    this.dropV -= 9.8 * dt; this.dropY += this.dropV * dt;
    const floor = -SKY + 0.16;
    if (this.dropY < floor) { this.dropY = floor; this.dropV = Math.abs(this.dropV) > 1 ? -this.dropV * 0.25 : 0; }
    if (t < dt * 1.5) { this.rollV = (Math.random() < 0.5 ? -1 : 1) * (2 + Math.random() * 3); }
    this.rollA += this.rollV * dt; this.rollV *= Math.exp(-2.5 * dt);
    this.bodyY = this.dropY;
    this.body.rotation.z = this.rollA;
    B.chassis.rotation.x = damp(B.chassis.rotation.x, 0.15, 4, dt);
    B.mandL.rotation.y = 0.6 + Math.sin(t * 30) * 0.2 * Math.max(0, 1 - t); B.mandR.rotation.y = -B.mandL.rotation.y;
    for (const F of this.feet) if (B['fem' + F.L.k].parent === B.chassis) F.pos.y = Math.max(F.pos.y, 0);
    const curl = smooth(t / 0.8) * 0.75 + (t < 1.2 ? Math.sin(t * 40) * 0.05 : 0);
    // legs still attached: IK toward curled pose (detached ones keep their last local pose)
    B.chassis.updateMatrix(); _inv.copy(B.chassis.matrix).invert(); _q.copy(B.chassis.quaternion).invert();
    for (const F of this.feet) {
      const L = F.L; if (B['fem' + L.k].parent !== B.chassis) continue;
      _t.set(L.s * lerp(0.44, 0.2, curl), lerp(0, SKY + 0.1, curl), L.f * lerp(0.34, 0.12, curl)).applyMatrix4(_inv);
      _pole.set(L.s * 0.5, 1, L.f * 0.25).applyQuaternion(_q);
      ik2(B['fem' + L.k], B['tib' + L.k], _v.set(...L.hip), _t, _pole, SK_L1, SK_L2, 1);
    }
  }
}
export function buildSkitter() { return new SkitterRig(); }

// ============================================================ BOMBER
const BR = 0.55;
const BSTEEL = 0x50565e;

function bomberGeo(add) {
  // core band (does not roll): hazard-striped ring + glowing inner core + lamp mast + sensor
  const band = G.cyl(BR - 0.04, BR - 0.04, 0.17, 32, true); band.rotateZ(Math.PI / 2);
  add('core', band, { ...F.paint(0xd0a020, 0.5), decal: { rect: DECAL.hazard, mode: 'strip', rep: 6 } });
  for (const s of [1, -1]) add('core', G.torus(BR - 0.04, 0.014, 6, 40), { ...F.dark(0x22252a), p: [s * 0.085, 0, 0], rot: [0, Math.PI / 2, 0] });
  add('core', G.sphere(0.32, 20, 14), { ...F.glow(ORANGE, 1.2, 2), s: [0.5, 1, 1] });
  for (const s of [1, -1]) add('core', G.cyl(BR - 0.08, BR - 0.08, 0.012, 32), { ...F.dark(0x1a1c20), p: [s * 0.08, 0, 0], rot: [0, 0, Math.PI / 2] });
  // sensor head on the front of the band
  add('core', G.box(0.13, 0.1, 0.09, 0.02, 2), { ...F.dark(0x2a2d32), p: [0, 0.08, BR - 0.02] });
  optic(add, 'core', [0, 0.08, BR + 0.03], 0.03, RED, 3.2);
  // lamp mast on top
  add('core', G.cyl(0.03, 0.045, 0.08, 12), { ...F.dark(0x2a2d32), p: [0, BR - 0.0, 0] });
  add('core', G.sphere(0.055, 14, 10, 0, TAU, 0, Math.PI / 2), { ...F.lens(RED, 4, 1), p: [0, BR + 0.04, 0] });
  add('core', G.torus(0.058, 0.007, 6, 14), { ...F.metal(0x9aa0a8, 0.3), p: [0, BR + 0.05, 0], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 4; i++) { const a = i / 4 * TAU + 0.4; add('core', G.cyl(0.005, 0.005, 0.07, 4), { ...F.metal(0x9aa0a8, 0.3), p: [Math.cos(a) * 0.055, BR + 0.08, Math.sin(a) * 0.055], rot: [Math.sin(a) * 0.4, 0, -Math.cos(a) * 0.4] }); }
  // hemispherical shells (roll), one per side. Built for the left (+X) and mirrored.
  for (const [k, s] of [['shellL', 1], ['shellR', -1]]) {
    const pts = []; for (let i = 0; i <= 10; i++) { const a = (i / 10) * Math.PI / 2; pts.push([Math.cos(a) * BR, Math.sin(a) * BR * 0.86]); }
    const dome = G.lathe([[BR, 0], ...pts.slice(1), [0, BR * 0.86]], 28); dome.rotateZ(-s * Math.PI / 2);
    add(k, dome, { ...F.paint(BSTEEL, 0.45) });
    // armour ribs (show the roll) + tread rings
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * TAU;
      const g = G.box(0.06, 0.05, 0.2, 0.015); g.translate(0, BR - 0.005, 0); g.rotateX(a);
      add(k, g, { ...F.dark(0x2a2d32), p: [s * 0.04, 0, 0] });
    }
    add(k, G.torus(BR * 0.78, 0.018, 6, 40), { ...F.dark(0x23262a), p: [s * 0.24, 0, 0], rot: [0, Math.PI / 2, 0] });
    // hub with glowing vent ring
    add(k, G.cyl(0.16, 0.2, 0.05, 20), { ...F.metal(0x7a8088, 0.3), p: [s * (BR * 0.86 - 0.01), 0, 0], rot: [0, 0, Math.PI / 2] });
    add(k, G.torus(0.12, 0.014, 6, 24), { ...F.glow(ORANGE, 2.6, 2), p: [s * (BR * 0.86 + 0.016), 0, 0], rot: [0, Math.PI / 2, 0] });
    add(k, G.cyl(0.06, 0.06, 0.04, 12), { ...F.dark(0x1d1f22), p: [s * (BR * 0.86 + 0.02), 0, 0], rot: [0, 0, Math.PI / 2] });
    bolts(add, k, [0, 1, 2, 3, 4, 5].map((i) => [s * (BR * 0.86 + 0.016), Math.cos(i / 6 * TAU) * 0.085, Math.sin(i / 6 * TAU) * 0.085]), 0.012, s > 0 ? 'x' : '-x');
    decal(add, k, DECAL.warn, 0.12, 0.12, [s * 0.36, 0.2, 0.34], [0, s * 0.75, 0]);
  }
}

class BomberRig extends RigBase {
  constructor() {
    const def = ENEMIES.bomber;
    const mat = makeRobotMaterial('worn');
    super(def, [mat]);
    const B = {};
    const n = (name, parent, x = 0, y = 0, z = 0) => { const o = new THREE.Group(); o.name = name; o.position.set(x, y, z); parent.add(o); B[name] = o; return o; };
    n('ball', this.body, 0, BR, 0);
    n('core', B.ball);
    n('shellL', B.ball, 0.09, 0, 0); n('shellR', B.ball, -0.09, 0, 0);
    this.B = B;
    attachMeshes(B, bakeParts('bomber', bomberGeo), mat);
    this.hb(B.core, [0, BR - 0.02, 0], 0.18, 'head');
    this.hb(B.core, [0, 0, 0], BR, 'body');
    const m = new THREE.Object3D(); m.position.set(0, 0.08, BR + 0.05); B.core.add(m); this.muzzles.push(m);
    const e = new THREE.Object3D(); e.position.set(0, BR + 0.06, 0); B.core.add(e); this.eyes = e;
    this.roll = 0; this.windW = 0; this.stunW = 0; this.blinkT = 0; this.lean = 0;
    this.detachable = [{ node: B.shellL, radius: 0.3, force: 1.6 }, { node: B.shellR, radius: 0.3, force: 1.6 }];
    this.detachAll = true; this.noTopple = true; this.deathDur = 2.4;
    this.coreV = new THREE.Vector3(); this.coreDrop = 0;
  }
  pose(dt, a) {
    const B = this.B, t = this.time, st = a.state;
    const spd = clamp(a.speed || 0, 0, 12);
    this.stunW = damp(this.stunW, st === 'stunned' ? 1 : 0, 6, dt);
    this.windW = damp(this.windW, st === 'windup' || st === 'attack' ? 1 : 0, 10, dt);
    const ww = this.windW, sw = this.stunW;
    // rolling: shells turn by distance / radius
    this.roll += (spd * dt) / BR;
    B.shellL.rotation.x = this.roll; B.shellR.rotation.x = this.roll;
    // shells part on windup to expose the core
    const part = ww * (0.07 + Math.sin(t * 40) * 0.008);
    B.shellL.position.x = 0.09 + part; B.shellR.position.x = -0.09 - part;
    // body: lean into motion, bounce, wobble; core counter-swings like a pendulum
    this.lean = damp(this.lean, clamp(spd / 6, 0, 1.4) * 0.18, 4, dt);
    const bump = Math.abs(Math.sin(this.roll * 2)) * 0.012 * Math.min(1, spd / 3);
    B.ball.position.set(Math.sin(t * 50) * 0.01 * ww, BR + bump + (sw ? Math.abs(noise1(t * 20)) * 0.03 : 0), 0);
    B.core.rotation.set(this.lean + this.flinchP * 0.5 + Math.sin(t * 2.3) * 0.03 + noise1(t * 30) * 0.08 * sw, clamp(a.aimYaw || 0, -0.6, 0.6) * 0.5, Math.sin(t * 1.7) * 0.03 + this.flinchR * 0.6 + noise1(t * 25) * 0.1 * sw);
    // blinking lamp: faster as it closes in, frantic in the windup
    const rate = ww > 0.3 ? 9 + (a.attackT || 0) * 10 : 1.2 + spd * 0.25;
    this.blinkT += dt * rate;
    const blink = fract(this.blinkT) < 0.35 ? 1.3 : 0.05;
    const coreGlow = 0.6 + Math.sin(t * 3) * 0.15 + ww * (2 + (a.attackT || 0) * 3) + (sw ? Math.random() : 0);
    this.glow.set(1, sw > 0.5 ? (Math.random() < 0.5 ? 1 : 0.1) : blink, coreGlow);
  }
  onDie() { this.glow.set(1, 1, 4); }
  deathPose(dt, t) {
    // core thumps to the ground and rolls a little, shells already flung by RigBase
    const B = this.B;
    // the bare core band wobbles and tips over onto its side
    this.tipV = (this.tipV || 0) + (9.8 / 0.5) * Math.sin((this.tip || 0) + 0.2) * dt;
    this.tip = Math.min(1.45, (this.tip || 0) + this.tipV * dt);
    if (this.tip >= 1.45) this.tipV = Math.abs(this.tipV) > 1 ? -this.tipV * 0.3 : 0;
    const floor = lerp(BR - 0.04, 0.09, Math.sin(this.tip) ** 2);
    this.coreV.y -= 9.8 * dt;
    this.coreDrop += this.coreV.y * dt;
    if (BR + this.coreDrop < floor) { this.coreDrop = floor - BR; this.coreV.y = Math.abs(this.coreV.y) > 0.8 ? -this.coreV.y * 0.3 : 0; }
    B.ball.position.y = BR + this.coreDrop;
    B.ball.position.z += dt * Math.max(0, 1.2 - t) * 0.6;
    B.ball.rotation.z = this.tip;
    B.core.rotation.x = damp(B.core.rotation.x, 0, 3, dt);
  }
}
export function buildBomber() { return new BomberRig(); }
