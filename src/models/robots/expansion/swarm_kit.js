// Shared helpers for the swarm family (swarm.js): rig base class, leg IK wrappers, wedge (orange-slice) geometry.
import * as THREE from 'three';
import { ik2, clamp, damp, noise1, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';

const _inv = new THREE.Matrix4(), _m = new THREE.Matrix4();

/** Lathe slice centred on +Z (phi = 0 is +Z for LatheGeometry), profile [[r, y], ...] bottom -> top. */
export function sliceGeo(prof, phiL, seg = 10) {
  return new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), seg, -phiL / 2, phiL);
}
/** Flat cap filling the profile (in XY, x >= 0). */
export function capGeo(prof) {
  const s = new THREE.Shape();
  s.moveTo(0, prof[0][1]);
  for (const [r, y] of prof) s.lineTo(Math.max(r, 0), y);
  s.lineTo(0, prof[prof.length - 1][1]);
  return new THREE.ShapeGeometry(s);
}
/** Adds a closed wedge (slice + both caps) to Parts P. o = {p, c, capC, slot, capSlot}. */
export function addWedge(P, prof, phiL, o = {}) {
  const p = o.p || [0, 0, 0];
  P.add(o.slot || 'paint', sliceGeo(prof, phiL, o.seg || 10), { p, c: o.c });
  const a0 = -phiL / 2, a1 = phiL / 2;
  P.add(o.capSlot || 'metal', capGeo(prof), { p, r: [0, a0 - Math.PI / 2, 0], c: o.capC ?? 0x24272b });
  P.add(o.capSlot || 'metal', capGeo(prof), { p, r: [0, a1 - Math.PI / 2, 0], s: [1, 1, -1], c: o.capC ?? 0x24272b });
  if (o.rim) { // dark inner plate over a glowing cap: only a rim of glow shows (the seam)
    const k = o.rim, off = o.rimOff ?? 0.004;
    for (const sd of [-1, 1]) {
      const a = (sd * phiL) / 2, nx = Math.cos(a) * sd, nz = -Math.sin(a) * sd;
      P.add('metal', capGeo(prof), { p: [p[0] + nx * off, p[1], p[2] + nz * off], r: [0, a - Math.PI / 2, 0], s: [k, k * 1.05, -sd], c: o.rimC ?? 0x24272b });
    }
  }
}
/** Point on a wedge's cap plane at radius r, height y, for side s (-1 start cap, +1 end cap). */
export function capPoint(phiL, s, r, y, out = []) {
  const a = (s * phiL) / 2;
  out[0] = Math.sin(a) * r; out[1] = y; out[2] = Math.cos(a) * r;
  return out;
}

/** Spider leg: yaw group at hip turns toward the target, then planar 2-bone IK in that plane. Target in yaw's parent space. */
export function spiderLeg(yawB, femB, tibB, tx, ty, tz, L1, L2, kneeUp = true) {
  const dx = tx - yawB.position.x, dy = ty - yawB.position.y, dz = tz - yawB.position.z;
  yawB.rotation.y = Math.atan2(dx, dz);
  const r = ik2(L1, L2, Math.hypot(dx, dz), dy, kneeUp);
  femB.rotation.x = -r.a1; tibB.rotation.x = -(r.a2 - r.a1);
  return r.a2;
}
/** Planar leg in the parent's YZ plane. Returns lower segment angle from straight down (+ toward +Z). */
export function planarLeg(femB, tibB, tz, ty, L1, L2, kneeFwd) {
  const r = ik2(L1, L2, tz - femB.position.z, ty - femB.position.y, kneeFwd);
  femB.rotation.x = -r.a1; tibB.rotation.x = -(r.a2 - r.a1);
  return r.a2;
}
/** Inverse of the (body-relative) matrix chain of bones, e.g. invChain(spine, chest). */
export function invChain(...bones) {
  _m.identity();
  for (const b of bones) { b.updateMatrix(); _m.multiply(b.matrix); }
  return _inv.copy(_m).invert();
}

/** Base for swarm rigs: one-shot attack timer, stun twitch, glow helpers. */
export class SwarmRig extends HeavyRig {
  constructor(id, build) {
    super(id, build);
    this.atkT = -1; this.atkDur = 0.5;
    this.stunW = 0; this.windW = 0;
  }
  onAttack() { this.atkT = 0; }
  /** Attack progress 0..1 or -1. */
  atkP(dt) {
    if (this.atkT < 0) return -1;
    this.atkT += dt;
    const k = this.atkT / this.atkDur;
    if (k >= 1) { this.atkT = -1; return -1; }
    return k;
  }
  /** Stun weight update; returns a signed twitch signal. */
  twitch(a, dt) {
    this.stunW = damp(this.stunW, a.stunned || a.state === 'stunned' ? 1 : 0, 8, dt);
    if (this.stunW < 0.01) return 0;
    const t = this.time;
    return (noise1(t * 29) + (noise1(t * 4.3) > 0.35 ? noise1(t * 71) * 1.6 : 0)) * this.stunW;
  }
  /** Glow for a slot with stun flicker. */
  glow(slot, k = 1) {
    if (this.stunW > 0.3 && !this.dying) k = Math.random() < 0.35 ? 0.12 : k * 1.35;
    this.inst.setGlow(k, slot);
  }
  /** Flinch tilt (x pitch, z roll) from the hit direction. */
  flinchTilt(amt = 0.25) {
    const f = this.flinchAmt(), o = this._ft || (this._ft = { fx: 0, fz: 0, f: 0 });
    o.fx = this.flinchDir.z * f * amt; o.fz = -this.flinchDir.x * f * amt; o.f = f;
    return o;
  }
}

export { clamp, damp, TAU };
