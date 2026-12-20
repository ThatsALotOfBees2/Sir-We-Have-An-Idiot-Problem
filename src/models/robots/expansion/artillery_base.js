// Shared rig plumbing for the artillery family (artillery.js): biped / multi-leg locomotion on top of HeavyRig,
// arm IK, aim smoothing, generic physical deaths. Geometry stays per type (heavyKit Parts, built once per type).
import * as THREE from 'three';
import { Gait, ik2, clamp, lerp, smooth, damp, spring, easeIn, noise1, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _e = new THREE.Euler();
export const IDLE_ANIM = { state: 'idle', speed: 0, moving: false, attackT: 0, aimYaw: 0, aimPitch: 0, hitFlash: 0, cloak: 0, stunned: false, time: 0, mode: '', modeT: 0 };

/** Arm 2-bone IK: shoulder (rotation order YXZ) yaws toward the target, then bends in its own YZ plane (elbow back/down).
 *  Target (tx, ty, tz) is in the shoulder's parent space. */
export function armIK(sh, fa, tx, ty, tz, L1, L2, roll = 0) {
  const dx = tx - sh.position.x, dy = ty - sh.position.y, dz = tz - sh.position.z;
  const yaw = Math.atan2(dx, Math.max(0.05, dz));
  const h = Math.hypot(dx, dz);
  const r = ik2(L1, L2, h, dy, false);
  sh.rotation.set(-r.a1, yaw, roll);
  fa.rotation.set(-(r.a2 - r.a1), 0, 0);
}

/** Offset (ox, oy, oz) inside `node` expressed in node.parent space (node has only a local transform). */
export function inParent(node, ox, oy, oz, out = _v) {
  out.set(ox, oy, oz).applyEuler(_e.copy(node.rotation)).add(node.position);
  return out;
}

export class ArtRig extends HeavyRig {
  constructor(id, build) {
    super(id, build);
    this.stunW = 0; this.windW = 0;
    this.aimY = 0; this.aimP = 0;
    this.recoil = { x: 0, v: 0 };
    this.fireT = -1;
    this.c = { t: 0, fl: 0, stun: 0, jit: 0, breathe: 0, wind: 0, atk: false, fdx: 0, fdz: 0, w: 0, ph: 0 };
    this.deathDuration = 4.2;
  }

  /** Per-frame shared values. */
  pre(dt, a) {
    const c = this.c, t = this.time;
    c.t = t; c.fl = this.flinchAmt();
    this.stunW = damp(this.stunW, a.stunned || a.state === 'stunned' ? 1 : 0, 8, dt);
    c.stun = this.stunW; c.jit = this.stunW * noise1(t * 23) * 0.09;
    c.breathe = Math.sin(t * 1.6) * 0.02;
    this.windW = damp(this.windW, a.state === 'windup' ? smooth(this.windP) : 0, 10, dt);
    c.wind = this.windW; c.atk = a.state === 'attack';
    spring(this.recoil, 0, 90, 11, dt);
    if (this.fireT >= 0) { this.fireT += dt; if (this.fireT > 2) this.fireT = -1; }
    c.fdx = this.flinchDir.x; c.fdz = this.flinchDir.z;
    return c;
  }

  aim(dt, a, k, yawLim, pMin, pMax) {
    this.aimY = damp(this.aimY, clamp(a.aimYaw || 0, -yawLim, yawLim), k, dt);
    this.aimP = damp(this.aimP, clamp(a.aimPitch || 0, pMin, pMax), k, dt);
  }

  /** Eye glow with stun flicker. */
  eyeGlow(slot, base) { this.inst.setGlow(this.stunW > 0.3 ? 0.15 + Math.random() * 1.3 : base, slot); }

  // ------------------------------------------------------------ biped locomotion
  /** cfg: {hipY, L1, L2, ank, footX, footZ?, knee (true = knee forward), bob, sway, gait: {...Gait opts}} */
  setupBiped(cfg) {
    this.bp = cfg;
    this.gait = new Gait({ offsets: [0, 0.5], ...cfg.gait });
  }

  /** Drives pelvis bob/sway and planted-foot leg IK. crouch lowers the pelvis; stance [zL, zR] offsets the feet. */
  bipedLegs(dt, a, crouch = 0, stanceL = 0, stanceR = 0) {
    const B = this.B, P = this.bp, g = this.gait, c = this.c;
    const moving = a.moving && (a.speed || 0) > 0.05 && a.state !== 'windup';
    g.update(dt, moving ? a.speed : 0);
    for (let i = 0; i < 2; i++) if (g.feet[i].landed) this.onStep?.(i, P.heavy);
    const w = g.w, ph = g.p * TAU;
    c.w = w; c.ph = ph;
    const bob = P.bob * w * (0.5 + 0.5 * Math.cos(2 * ph - 0.7));
    const sway = P.sway * w * Math.sin(ph);
    const roll = -0.035 * w * Math.sin(ph) + c.jit * 0.3;
    B.pelvis.position.set(sway, P.hipY - bob - crouch, 0);
    B.pelvis.rotation.set(0, 0, roll);
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1, n = i === 0 ? 'L' : 'R', f = g.feet[i];
      const th = B['th' + n];
      const hx = sway + th.position.x, hy = B.pelvis.position.y + th.position.y, hz = th.position.z;
      const fy = P.ank + f.y, fz = f.z + (P.footZ || 0) + (i === 0 ? stanceL : stanceR);
      const r = ik2(P.L1, P.L2, fz - hz, fy - hy, P.knee);
      const rz = Math.asin(clamp((s * P.footX - hx) / Math.max(0.3, hy - fy), -0.5, 0.5));
      th.rotation.set(-r.a1, 0, rz - roll);
      B['sn' + n].rotation.set(-(r.a2 - r.a1), 0, 0);
      B['ft' + n].rotation.set(r.a2 - (f.planted ? 0 : Math.sin(f.swing * Math.PI) * 0.3), 0, -rz);
    }
    return c;
  }

  // ------------------------------------------------------------ multi-leg locomotion
  /** legs: [{n, fx, fz}] rest foot positions (root space); bones hip<n> (yaw), th<n>, sn<n>, optional ft<n>. */
  setupLegs(legs, L1, L2, gaitOpts, body = 'hull') {
    this.legs = legs; this.lL1 = L1; this.lL2 = L2; this.bodyName = body;
    this.gait = new Gait({ ...gaitOpts, offsets: gaitOpts.offsets || legs.map((_, i) => (i % 2 ? 0.5 : 0) + (i >= 2 ? 0.5 : 0)) });
    this.footW = legs.map(() => ({ x: 0, y: 0, z: 0 })); // optional per-leg overrides (deploy)
  }

  /** Foot IK for every leg. spread scales the rest positions; footFn(i, out) may override the target. */
  multiLegs(dt, a, spreadX = 1, spreadZ = 1, footFn = null) {
    const B = this.B, g = this.gait, body = B[this.bodyName], c = this.c;
    const moving = a.moving && (a.speed || 0) > 0.05 && a.state !== 'windup';
    g.update(dt, moving ? a.speed : 0);
    c.w = g.w; c.ph = g.p * TAU;
    for (let i = 0; i < this.legs.length; i++) {
      const L = this.legs[i], f = g.feet[i], n = L.n;
      if (f.landed) this.onStep?.(i, true);
      _w.set(L.fx * spreadX, f.y, L.fz * spreadZ + f.z);
      if (footFn) footFn(i, _w, f);
      const hip = B['hip' + n];
      // hip position in root space (body rotation is small: ignore it)
      const hx = body.position.x + hip.position.x, hy = body.position.y + hip.position.y, hz = body.position.z + hip.position.z;
      const dx = _w.x - hx, dz = _w.z - hz, dy = _w.y + (L.ank || 0) - hy;
      const yaw = Math.atan2(dx, dz);
      const r = ik2(this.lL1, this.lL2, Math.hypot(dx, dz), dy, true);
      hip.rotation.set(0, yaw - body.rotation.y, 0);
      B['th' + n].rotation.x = -r.a1;
      B['sn' + n].rotation.x = -(r.a2 - r.a1);
      if (B['ft' + n]) B['ft' + n].rotation.x = r.a2;
    }
    return c;
  }

  // ------------------------------------------------------------ deaths
  /** D: {pivot, T0, T1, ang, sit, torsoX, detach: [{n, v:[fwd, up, side], w:[x,y,z], r}], eyes, glows:[slot], arms:[names]} */
  initBipedDeath(D) {
    this.D = D;
    this.setupFall(D.pivot);
    this.sparks = this.fx('spark', 60);
    this.smoke = this.fx('smoke', 36);
    this.embers = this.fx('ember', 60);
    this.impacted = false;
  }

  bipedDeath(dt, t) {
    const B = this.B, D = this.D, k = 1 - Math.exp(-dt * 5);
    if (t < 1.4) B.pelvis.position.y += ((D.sit ?? 0.6) - B.pelvis.position.y) * k;
    B.torso.rotation.x += ((D.torsoX ?? 0.5) - B.torso.rotation.x) * k;
    if (B.head) B.head.rotation.x += (0.45 - B.head.rotation.x) * k;
    for (const n of ['L', 'R']) {
      B['th' + n].rotation.x += (-0.95 - B['th' + n].rotation.x) * k;
      B['sn' + n].rotation.x += (1.5 - B['sn' + n].rotation.x) * k;
      B['ft' + n].rotation.x += (-0.3 - B['ft' + n].rotation.x) * k;
    }
    for (const n of D.arms || []) if (B[n]) B[n].rotation.x += (0.25 - B[n].rotation.x) * k * 0.6;
    this.inst.setGlow(t < 0.9 ? (Math.random() < 0.5 ? 0.15 : 1.5) : Math.max(0, 1 - (t - 0.9) * 0.9), D.eyes || 'g_red');
    for (const s of D.glows || []) this.inst.setGlow(Math.max(0, 1.5 - t * 0.7) * (Math.random() < 0.15 ? 0.3 : 1), s);
    if (t < 0.8 && Math.random() < dt * 14) {
      const p = this.localPos(B.torso, undefined, (Math.random() - 0.5) * 0.4, 0.5, 0.1);
      this.sparks.emit(p.x, p.y, p.z, 6, { spread: 2.5, up: 2.5, life: 0.5, color: D.sparkColor || [1, 0.8, 0.4] });
    }
    const T0 = D.T0 ?? 0.45, T1 = D.T1 ?? 1.3, A = D.ang ?? 1.45;
    let ang = 0;
    if (t > T0) ang = t < T1 ? easeIn((t - T0) / (T1 - T0)) * A : A + Math.sin(Math.min(1, (t - T1) / 0.35) * Math.PI) * 0.07 * Math.exp(-(t - T1) * 3);
    const sinkStart = this.deathDuration - 1.0;
    const sink = t > sinkStart ? (t - sinkStart) * 1.2 : 0;
    this.topple(this._fallAxis, ang, this._pivot, sink + (t > T0 ? Math.min(0.3, (t - T0) * 0.35) : 0));
    if (!this.impacted && t >= T1) {
      this.impacted = true;
      const fd = this._fallDir;
      this.onStep?.(3, true);
      for (const d of D.detach || []) {
        const o = B[d.n]; if (!o) continue;
        const side = (Math.random() - 0.5) * 2 * (d.v[2] ?? 1);
        this.wreck.add(o, _v.set(fd.x * d.v[0] + fd.z * side, d.v[1], fd.z * d.v[0] - fd.x * side), _w.set(...d.w), d.r);
      }
      const p = this.localPos(B.torso, undefined, 0, 0.4, 0);
      this.embers.emit(p.x, Math.max(0.3, p.y), p.z, 40, { spread: 3, up: 4, life: 1.0, color: D.emberColor || [1, 0.55, 0.15] });
      this.sparks.emit(p.x, Math.max(0.3, p.y), p.z, 30, { spread: 4, up: 4, life: 0.7, color: D.sparkColor || [1, 0.8, 0.4] });
      this.smoke.emit(p.x, 0.5, p.z, 14, { spread: 1.2, up: 1.5, life: 2.2, color: [0.25, 0.24, 0.23], jitter: 1.0 });
    }
    if (this.impacted && t < sinkStart && Math.random() < dt * 8) {
      const p = this.localPos(B.torso, undefined, 0, 0.5, -0.2);
      this.smoke.emit(p.x, Math.max(0.4, p.y), p.z, 1, { spread: 0.3, up: 1.3, life: 1.8, color: [0.2, 0.19, 0.18], jitter: 0.4 });
    }
    this.inst.setScorch(clamp((t - T1) * 0.5, 0, 0.5));
    if (sink) for (const it of this.wreck.items) it.obj.position.y -= dt * 1.2;
    if (t > this.deathDuration) this.deathDone = true;
  }

  /** Multi-leg collapse. D: {restY, legUp, detach, eyes, glows, tilt:[x,z], burst:{x,y,z,color}, T1} */
  initLegDeath(D) {
    this.D = D;
    this.setupFall(1);
    this.sparks = this.fx('spark', 60);
    this.smoke = this.fx(D.bigSmoke ? 'smokebig' : 'smoke', 36);
    this.embers = this.fx('ember', 70);
    this.impacted = false;
    this.dropV = 0;
    this.hullY0 = this.B[this.bodyName].position.y;
  }

  legDeath(dt, t) {
    const B = this.B, D = this.D, body = B[this.bodyName], k = 1 - Math.exp(-dt * 4);
    // legs give way one after another
    for (let i = 0; i < this.legs.length; i++) {
      const n = this.legs[i].n, kk = t > i * 0.12 ? k : 0;
      B['th' + n].rotation.x += ((D.legUp ?? -1.7) - B['th' + n].rotation.x) * kk;
      B['sn' + n].rotation.x += ((D.legKnee ?? 2.2) - B['sn' + n].rotation.x) * kk;
    }
    // body falls with gravity onto its belly, small bounce
    const T1 = D.T1 ?? 0.25;
    if (t > T1) {
      this.dropV -= 16 * dt;
      body.position.y += this.dropV * dt;
      if (body.position.y < D.restY) { body.position.y = D.restY; if (this.dropV < -1) { this.dropV *= -0.22; } else this.dropV = 0; if (!this.impacted) this.onImpact(); }
    }
    const tl = smooth((t - T1) / 0.6);
    body.rotation.x = damp(body.rotation.x, (D.tilt?.[0] ?? 0.08) * tl, 6, dt);
    body.rotation.z = damp(body.rotation.z, (D.tilt?.[1] ?? 0.1) * Math.sign(this._fallDir.x || 1) * tl, 6, dt);
    this.inst.setGlow(t < 0.9 ? (Math.random() < 0.5 ? 0.15 : 1.5) : Math.max(0, 1 - (t - 0.9) * 0.9), D.eyes || 'g_red');
    for (const s of D.glows || []) this.inst.setGlow(Math.max(0, 1.6 - t * 0.6) * (Math.random() < 0.12 ? 0.3 : 1), s);
    const sinkStart = this.deathDuration - 1.0;
    if (this.impacted && t < sinkStart && Math.random() < dt * 9) {
      const p = this.localPos(body, undefined, (Math.random() - 0.5) * 0.6, 0.4, 0);
      this.smoke.emit(p.x, Math.max(0.4, p.y), p.z, 1, { spread: 0.35, up: 1.4, life: 2.0, color: [0.2, 0.19, 0.18], jitter: 0.5 });
      if (Math.random() < 0.3) this.embers.emit(p.x, Math.max(0.3, p.y), p.z, 2, { spread: 1, up: 2, life: 0.5, color: D.emberColor || [1, 0.55, 0.15] });
    }
    this.deathExtra?.(dt, t);
    if (t > sinkStart) { body.position.y -= dt * 1.2; for (const it of this.wreck.items) it.obj.position.y -= dt * 1.2; }
    this.inst.setScorch(clamp((t - T1) * 0.5, 0, 0.55));
    if (t > this.deathDuration) this.deathDone = true;
  }

  onImpact() {
    const B = this.B, D = this.D, fd = this._fallDir;
    this.impacted = true;
    this.onStep?.(3, true);
    for (const d of D.detach || []) {
      const o = B[d.n]; if (!o) continue;
      const side = (Math.random() - 0.5) * 2 * (d.v[2] ?? 1);
      this.wreck.add(o, _v.set(fd.x * d.v[0] + fd.z * side, d.v[1], fd.z * d.v[0] - fd.x * side), _w.set(...d.w), d.r);
    }
    const p = this.localPos(B[this.bodyName], undefined, 0, 0.3, 0);
    this.embers.emit(p.x, Math.max(0.3, p.y), p.z, 45, { spread: 3.5, up: 4.5, life: 1.0, color: D.emberColor || [1, 0.55, 0.15] });
    this.sparks.emit(p.x, Math.max(0.3, p.y), p.z, 30, { spread: 4, up: 4, life: 0.7, color: D.sparkColor || [1, 0.8, 0.4] });
    this.smoke.emit(p.x, 0.5, p.z, 12, { spread: 1.4, up: 1.5, life: 2.4, color: [0.25, 0.24, 0.23], jitter: 1.2 });
  }
}

export { clamp, lerp, smooth, damp, spring, easeIn, noise1, TAU };
