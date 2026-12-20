// Shared biped behaviour for the infantry group: core body motion (hips/torso/head), FK arm helpers,
// two-hand weapon IK, stun/idle/aim layers, and a limp ragdoll-ish death pose.
import * as THREE from 'three';
import { Biped, ik2, clamp, damp, smooth, noise1, lerp } from './infantryKit.js';

const _t = new THREE.Vector3(), _pole = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();

export class InfantryBiped extends Biped {
  /**
   * cfg: { lean, crouch, breath, armSwing, aimTorso, ranged, headScan, hunch }
   */
  constructor(def, mats, gait, bones, cfg) {
    super(def, mats, gait);
    this.cfg = cfg;
    if (bones) this.useBones(bones);
    this.windW = 0; this.atkW = 0; this.holdAim = 0; this.crouchW = 0;
    this.deadLimbs = null;
  }

  useBones(bones) {
    this.B = bones;
    this.legs = [{ thigh: bones.thighL, shin: bones.shinL, foot: bones.footL }, { thigh: bones.thighR, shin: bones.shinR, foot: bones.footR }];
  }

  /** Common per-frame layers. Subclass pose() calls this, then poses arms/weapon. */
  poseCore(dt, a) {
    const B = this.B, g = this.g, c = this.cfg, t = this.time;
    const st = a.state;
    this.gaitStep(dt, a);
    this.stunW = damp(this.stunW, st === 'stunned' ? 1 : 0, 6, dt);
    this.windW = damp(this.windW, st === 'windup' ? 1 : 0, 14, dt);
    this.atkW = damp(this.atkW, st === 'attack' ? 1 : 0, 14, dt);
    if (st === 'windup' || st === 'attack') this.holdAim = 1.6;
    this.holdAim -= dt;
    this.aimW = damp(this.aimW, this.holdAim > 0 ? 1 : 0, 7, dt);
    const crouchWant = (c.crouchOnWindup || 0) * Math.max(this.windW, this.atkW * 0.8);
    this.crouchW = damp(this.crouchW, crouchWant, 6, dt);
    const sw = this.stunW, w = g.w;
    const tw = sw > 0.01 ? (noise1(t * 23) * 0.6 + (noise1(t * 7.3) > 0.55 ? noise1(t * 61) * 1.6 : 0)) * sw : 0; // twitch
    const breathe = Math.sin(t * 1.9) * 0.025 * (1 - w);
    // hips
    const hipY = g.hipH - (g.crouch || 0) * w * g.sp01 - this.crouchW - sw * g.hipH * 0.09 + g.bobY + breathe * 0.2;
    B.hips.position.set(g.swayX + tw * 0.01, hipY, (g.hipZ || 0) + this.crouchW * -0.05);
    B.hips.rotation.set((c.hipLean || 0) * w, -g.yaw * g.legDiff, g.rollZ + tw * 0.03);
    // torso
    const aimYawT = clamp(a.aimYaw || 0, -1.1, 1.1) * (c.aimTorso ?? 0.65) * this.aimW;
    const aimPitchT = clamp(a.aimPitch || 0, -0.8, 0.8) * 0.3 * this.aimW;
    B.torso.rotation.set(
      (c.lean || 0) + (c.runLean || 0.12) * w * g.sp01 - aimPitchT + breathe + this.flinchP + sw * 0.42 + tw * 0.05 + this.crouchW * (c.crouchLean || 0.3),
      aimYawT + g.yaw * 1.35 * g.legDiff + tw * 0.06,
      -g.rollZ * 0.6 + this.flinchR * 0.5 + tw * 0.05,
    );
    // head: stabilise + aim + idle scan
    const scan = (1 - this.aimW) * (1 - sw) * (c.headScan ?? 0.5) * (1 - 0.6 * w);
    const hy = clamp((a.aimYaw || 0) - aimYawT, -0.9, 0.9) * this.aimW + noise1(t * 0.35 + this.scanT) * scan * 1.3;
    const hp = -B.torso.rotation.x * 0.7 + (c.lean || 0) * 0.15 - clamp(a.aimPitch || 0, -0.8, 0.8) * 0.5 * this.aimW + noise1(t * 0.27 + 5) * scan * 0.25 + sw * 0.55 + tw * 0.1;
    B.head.rotation.set(hp, hy, -B.torso.rotation.z * 0.5 + tw * 0.15);
    this.solveLegs(B.hips, this.legs);
    this.twitch = tw;
  }

  /** FK arm: pitch (neg = forward), abd (outward), twist, elbow (pos = bend forward). */
  arm(side, pitch, abd, twist, elbow) {
    const k = side > 0 ? 'L' : 'R', B = this.B;
    B['upper' + k].rotation.set(pitch, twist * side, abd * side);
    B['fore' + k].rotation.set(-elbow, 0, 0);
  }
  /** Natural arm swing value for side (+1 L). */
  swing(side) { return -this.g.legDiff * side * (this.cfg.armSwing ?? 0.5); }

  /** IK the hand of `side` to a point given in gun-local coords; orient the hand by gun rotation * gripQ. */
  gripIK(side, gun, gripLocal, gripQ, poleV) {
    const k = side > 0 ? 'L' : 'R', B = this.B, g = this.g;
    gun.updateMatrix();
    _t.copy(gripLocal).applyMatrix4(gun.matrix);
    const up = B['upper' + k];
    _pole.copy(poleV);
    ik2(up, B['fore' + k], up.position, _t, _pole, g.A1, g.A2, 1);
    // hand orientation in torso space: gun.q * gripQ  →  local = inv(upper.q * fore.q) * that
    if (!gripQ) return;
    _q.copy(up.quaternion).multiply(B['fore' + k].quaternion).invert();
    _q2.copy(gun.quaternion).multiply(gripQ);
    B['hand' + k].quaternion.copy(_q).multiply(_q2);
  }

  /** Default death limb behaviour: knees buckle then legs/arms go limp with damped wobble. */
  deathPose(dt, t) {
    const B = this.B, g = this.g;
    if (!this.deadLimbs) {
      this.deadLimbs = {
        hip0: B.hips.position.y,
        arms: ['L', 'R'].map((k) => ({ k, p: B['upper' + k].rotation.x, z: B['upper' + k].rotation.z, e: B['fore' + k].rotation.x, vp: (Math.random() - 0.5) * 6 })),
      };
    }
    const D = this.deadLimbs;
    const b = smooth(t / 0.45);
    // knees buckle: hips drop, feet stay planted (IK)
    B.hips.position.y = lerp(D.hip0, D.hip0 * 0.62, b);
    B.torso.rotation.x = damp(B.torso.rotation.x, 0.5, 3, dt);
    B.head.rotation.x = damp(B.head.rotation.x, 0.6 + Math.sin(t * 9) * 0.1 * Math.max(0, 1 - t), 4, dt);
    B.head.rotation.z = damp(B.head.rotation.z, 0.4, 2, dt);
    if (this.fallA < 0.9) this.solveLegs(B.hips, this.legs);
    else for (const L of this.legs) { L.thigh.rotation.x = damp(L.thigh.rotation.x, -0.9, 3, dt); L.shin.rotation.x = damp(L.shin.rotation.x, g.knee < 0 ? 1.1 : -1.1, 3, dt); }
    for (const A of D.arms) {
      const up = this.B['upper' + A.k];
      if (up.parent !== B.torso) continue;
      A.vp += (-(A.p - (-0.6)) * 30 - A.vp * 4) * dt; A.p += A.vp * dt;
      up.rotation.x = A.p; up.rotation.y = damp(up.rotation.y, 0, 4, dt); up.rotation.z = damp(up.rotation.z, (A.k === 'L' ? 1 : -1) * 0.5, 3, dt);
      this.B['fore' + A.k].rotation.x = damp(this.B['fore' + A.k].rotation.x, -0.5, 4, dt);
    }
  }
}
