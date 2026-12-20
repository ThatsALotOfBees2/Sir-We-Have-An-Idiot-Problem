// Infantry bipeds B: shieldbearer ("Bulwark", riot plate + shock hammer) and gunner ("Hailstorm", rotary cannon).
import * as THREE from 'three';
import { ENEMIES } from '../../data/enemies.js';
import { G, F, TAU, DECAL, SHIELD_SLOT_DU, bakeParts, attachMeshes, makeRobotMaterial, makeBipedBones, clamp, lerp, smooth, damp, noise1, makeSparks } from './infantryKit.js';
import { InfantryBiped } from './infantryBiped.js';
import { piston, cable, hose, bolts, optic, vent, plateGeo, trapGeo, decal } from './infantryParts.js';

const RED = 0xff1a0a, ORANGE = 0xff6a12;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion();

// ============================================================ SHIELDBEARER
const SB = { hipH: 0.95, hipW: 0.16, hipDrop: 0.05, L1: 0.45, L2: 0.43, ankleH: 0.1, torsoY: 0.12, neckY: 0.6, neckZ: 0.08, shoulderX: 0.36, shoulderY: 0.5, A1: 0.32, A2: 0.32 };
const OLIVE = 0x56603f, DST = 0x34383c, PLATE = 0x7d848a;

function bulwarkGeo(add) {
  // hips + skirt
  add('hips', G.box(0.4, 0.18, 0.26, 0.04, 2), { ...F.dark(DST) });
  for (const s of [1, -1]) add('hips', G.cyl(0.08, 0.08, 0.1, 14), { ...F.dark(0x2a2d30), p: [s * 0.2, -0.04, 0], rot: [0, 0, Math.PI / 2] });
  add('hips', trapGeo(0.34, 0.22, 0.2, 0.04), { ...F.paint(OLIVE), p: [0, -0.08, 0.15], rot: [0.15, 0, 0] });
  add('hips', trapGeo(0.34, 0.26, 0.18, 0.04), { ...F.paint(OLIVE), p: [0, -0.07, -0.15], rot: [-0.15, 0, 0] });
  // torso: armoured barrel chest, radiator pack, collar
  add('torso', G.cyl(0.13, 0.15, 0.2, 16), { ...F.dark(DST), p: [0, 0.1, 0] });
  for (let i = 0; i < 2; i++) add('torso', G.torus(0.145, 0.018, 6, 18), { ...F.metal(0x55595e, 0.4), p: [0, 0.05 + i * 0.09, 0], rot: [Math.PI / 2, 0, 0] });
  add('torso', G.extrude([[-0.22, 0.2], [0.22, 0.2], [0.36, 0.36], [0.36, 0.56], [0.24, 0.66], [-0.24, 0.66], [-0.36, 0.56], [-0.36, 0.36]], 0.46, 0.05), { ...F.paint(OLIVE, 0.5) });
  add('torso', G.extrude([[-0.18, 0.24], [0.18, 0.24], [0.28, 0.38], [0.26, 0.54], [-0.26, 0.54], [-0.28, 0.38]], 0.05, 0.015), { ...F.paint(OLIVE, 0.45), p: [0, 0, 0.24] });
  decal(add, 'torso', DECAL.hazard, 0.34, 0.05, [0, 0.27, 0.267], [0, 0, 0], 'strip', 0.6);
  decal(add, 'torso', DECAL.sigil, 0.1, 0.1, [0.15, 0.45, 0.267]);
  vent(add, 'torso', [-0.13, 0.43, 0.267], 0.14, 0.09, ORANGE, 2.2, [0, 0, 0], 3, 1);
  bolts(add, 'torso', [[-0.24, 0.52, 0.266], [0.24, 0.52, 0.266], [-0.24, 0.3, 0.266], [0.24, 0.3, 0.266]], 0.013, 'z');
  add('torso', G.box(0.46, 0.34, 0.14, 0.04, 2), { ...F.dark(DST), p: [0, 0.43, -0.28] });
  for (let i = 0; i < 6; i++) add('torso', G.box(0.42, 0.018, 0.03, 0.004), { ...F.metal(0x4a4e52, 0.5), p: [0, 0.3 + i * 0.05, -0.355] });
  add('torso', G.box(0.4, 0.28, 0.01, 0.003), { ...F.glow(ORANGE, 1.6, 1), p: [0, 0.43, -0.35] });
  for (const s of [1, -1]) add('torso', G.cyl(0.04, 0.045, 0.2, 12, true), { ...F.dark(0x2a2d30), p: [s * 0.17, 0.68, -0.3], rot: [-0.2, 0, 0] });
  add('torso', G.lathe([[0.16, 0.0], [0.17, 0.05], [0.15, 0.12], [0.12, 0.14]], 18, Math.PI * 0.2, Math.PI * 1.6), { ...F.paint(OLIVE), p: [0, 0.6, 0.02], rot: [0, Math.PI * 0.0, 0] });
  for (const s of [1, -1]) add('torso', G.sphere(0.1, 14, 10), { ...F.dark(0x2a2d30), p: [s * SB.shoulderX, SB.shoulderY, 0] });
  hose(add, 'torso', [[0.2, 0.3, -0.26], [0.32, 0.2, -0.1], [0.3, 0.26, 0.12]], 0.02, F.rubber(), 6);
  // head: small sunk helmet with T visor
  add('head', G.box(0.2, 0.15, 0.22, 0.045, 2), { ...F.paint(OLIVE, 0.45), p: [0, 0.08, 0.02] });
  add('head', G.box(0.22, 0.04, 0.24, 0.015), { ...F.dark(DST), p: [0, 0.155, 0.02] });
  add('head', G.box(0.14, 0.022, 0.02, 0.006), { ...F.lens(RED, 3.2, 0), p: [0, 0.1, 0.13] });
  add('head', G.box(0.024, 0.07, 0.02, 0.006), { ...F.lens(RED, 2.6, 0), p: [0, 0.065, 0.13] });
  add('head', G.box(0.17, 0.1, 0.012, 0.004), { ...F.dark(0x111214), p: [0, 0.085, 0.123] });
  // legs: heavy
  for (const k of ['L', 'R']) {
    const s = k === 'L' ? 1 : -1;
    add('thigh' + k, G.box(0.16, 0.36, 0.18, 0.04, 2), { ...F.dark(DST), p: [0, -0.22, 0] });
    add('thigh' + k, plateGeo(0.17, 0.28, 0.04, 0.04), { ...F.paint(OLIVE), p: [0, -0.2, 0.1], rot: [0.05, 0, 0] });
    piston(add, 'thigh' + k, [s * 0.09, -0.06, -0.04], [s * 0.09, -0.4, -0.04], 0.02);
    add('thigh' + k, G.cyl(0.075, 0.075, 0.16, 14), { ...F.dark(0x2a2d30), p: [0, -SB.L1, 0], rot: [0, 0, Math.PI / 2] });
    add('thigh' + k, G.box(0.14, 0.12, 0.06, 0.025, 2), { ...F.paint(OLIVE), p: [0, -SB.L1 + 0.01, 0.08], rot: [0.25, 0, 0] });
    add('shin' + k, G.box(0.14, 0.36, 0.15, 0.035, 2), { ...F.dark(DST), p: [0, -0.2, -0.01] });
    add('shin' + k, G.extrude([[-0.08, 0], [0.08, 0], [0.09, 0.26], [0, 0.32], [-0.09, 0.26]], 0.04, 0.012), { ...F.paint(OLIVE), p: [0, -0.38, 0.075] });
    add('shin' + k, G.cyl(0.055, 0.055, 0.12, 12), { ...F.dark(0x2a2d30), p: [0, -SB.L2, 0], rot: [0, 0, Math.PI / 2] });
    add('foot' + k, G.box(0.18, 0.07, 0.3, 0.025, 2), { ...F.dark(0x26292c), p: [0, -0.065, 0.04] });
    add('foot' + k, G.box(0.16, 0.07, 0.14, 0.03, 2), { ...F.paint(OLIVE), p: [0, -0.02, 0.1], rot: [0.15, 0, 0] });
    decal(add, 'foot' + k, DECAL.hazard, 0.15, 0.03, [0, -0.06, 0.192], [0, 0, 0], 'strip', 0.3);
    // arms
    add('upper' + k, G.box(0.14, 0.26, 0.15, 0.04, 2), { ...F.dark(DST), p: [0, -0.16, 0] });
    add('upper' + k, G.box(0.28, 0.16, 0.3, 0.06, 2), { ...F.paint(OLIVE), p: [s * 0.04, 0.02, 0], rot: [0, 0, s * 0.25] });
    add('upper' + k, G.box(0.24, 0.05, 0.26, 0.02), { ...F.dark(DST), p: [s * 0.07, -0.08, 0], rot: [0, 0, s * 0.35] });
    decal(add, 'upper' + k, DECAL.number, 0.16, 0.04, [s * 0.165, 0.0, 0], [0, s * Math.PI / 2, s * 0.25 - s * 0.25]);
    add('upper' + k, G.cyl(0.07, 0.07, 0.15, 14), { ...F.dark(0x2a2d30), p: [0, -SB.A1, 0], rot: [0, 0, Math.PI / 2] });
    add('fore' + k, G.box(0.15, 0.26, 0.16, 0.04, 2), { ...F.paint(OLIVE), p: [0, -0.15, 0] });
    add('fore' + k, G.box(0.16, 0.06, 0.17, 0.015), { ...F.dark(DST), p: [0, -0.28, 0] });
    piston(add, 'fore' + k, [s * 0.085, -0.03, -0.05], [s * 0.085, -0.25, -0.05], 0.016);
    add('hand' + k, G.box(0.13, 0.12, 0.12, 0.03, 2), { ...F.dark(DST), p: [0, -0.06, 0] });
    for (let i = 0; i < 4; i++) add('hand' + k, G.box(0.028, 0.03, 0.13, 0.008), { ...F.metal(0x5a5e62, 0.4), p: [-0.045 + i * 0.03, -0.12, 0.0] });
  }
  // shock hammer (child of right hand): shaft along hand +Z
  add('hammer', G.cyl(0.026, 0.026, 0.78, 10), { ...F.dark(0x222427), p: [0, -0.08, 0.2], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 3; i++) add('hammer', G.cyl(0.032, 0.032, 0.05, 10), { ...F.rubber(), p: [0, -0.08, -0.05 + i * 0.06], rot: [Math.PI / 2, 0, 0] });
  add('hammer', G.box(0.18, 0.16, 0.26, 0.03, 2), { ...F.metal(0x6a7076, 0.35), p: [0, -0.08, 0.62] });
  for (const s of [1, -1]) add('hammer', G.box(0.06, 0.12, 0.2, 0.015), { ...F.dark(DST), p: [s * 0.11, -0.08, 0.62] });
  for (let i = 0; i < 3; i++) add('hammer', G.torus(0.1, 0.01, 6, 16), { ...F.glow(0xff5a1a, 2.6, 2), p: [0, -0.08, 0.55 + i * 0.07] });
  decal(add, 'hammer', DECAL.hazard, 0.18, 0.06, [0, -0.08 + 0.081, 0.62], [-Math.PI / 2, 0, 0], 'strip', 0.4);
}

function plateGeoSet(add) {
  // centre slab + angled wings, viewport, rim and grips. Faces +Z.
  const STL = { c: PLATE, m: 0.7, r: 0.48 };
  add('plate', plateGeo(0.6, 1.22, 0.06, 0.08, 0.015), STL);
  for (const s of [1, -1]) add('plate', plateGeo(0.22, 1.08, 0.05, 0.06, 0.012), { ...STL, c: 0x6a7076, p: [s * 0.38, -0.02, -0.04], rot: [0, -s * 0.4, 0] });
  add('plate', G.box(0.3, 0.05, 0.05, 0.012), { ...F.dark(0x111214), p: [0, 0.44, 0.02] });
  add('plate', G.box(0.28, 0.02, 0.01, 0.003), { ...F.glow(RED, 2.2, 0), p: [0, 0.44, 0.0] });
  for (const y of [0.6, -0.6]) add('plate', G.box(0.58, 0.04, 0.08, 0.015), { ...F.dark(DST), p: [0, y, 0] });
  bolts(add, 'plate', [[-0.25, 0.52, 0.034], [0.25, 0.52, 0.034], [-0.25, -0.52, 0.034], [0.25, -0.52, 0.034], [-0.25, 0.0, 0.034], [0.25, 0.0, 0.034]], 0.014, 'z');
  for (const y of [0.15, -0.15]) add('plate', G.box(0.06, 0.08, 0.12, 0.015), { ...F.dark(DST), p: [0, y, -0.08] });
  add('plate', G.cyl(0.02, 0.02, 0.36, 8), { ...F.dark(0x222427), p: [0, 0, -0.14] });
  // front art (cracks stage via uDecalShift on the plate material)
  add('plate', G.plane(0.54, 0.81), { c: 0x808080, m: 0.3, r: 0.5, p: [0, -0.14, 0.033], decal: { rect: DECAL.shield, overlay: true } });
}

class BulwarkRig extends InfantryBiped {
  constructor() {
    const def = ENEMIES.shieldbearer;
    const mat = makeRobotMaterial('worn');
    const pmat = makeRobotMaterial('worn', { normalScale: 0.6 });
    super(def, [mat, pmat], { stride: 0.56, duty: 0.56, lift: 0.11, bob: 0.035, sway: 0.045, roll: 0.05, yaw: 0.1, hipH: SB.hipH, hipW: SB.hipW, footW: 0.18, ankleH: SB.ankleH, L1: SB.L1, L2: SB.L2, A1: SB.A1, A2: SB.A2, knee: -1, crouch: 0.05, kneeOut: 0.25 }, null,
      { lean: 0.1, runLean: 0.06, armSwing: 0.35, headScan: 0.4, crouchOnWindup: 0.08, crouchLean: 0.15, aimTorso: 0.4 });
    const B = makeBipedBones(this.body, SB);
    const hammer = new THREE.Group(); hammer.name = 'hammer'; hammer.position.set(0, -0.02, 0); B.handR.add(hammer); B.hammer = hammer;
    const plate = new THREE.Group(); plate.name = 'plate'; B.foreL.add(plate); B.plate = plate;
    plate.position.set(-0.22, -0.26, -0.2); plate.rotation.set(Math.PI / 2, 0, 0.05);
    this.plateHome = { p: plate.position.clone(), q: plate.quaternion.clone() };
    this.useBones(B);
    const geos = bakeParts('shieldbearer', bulwarkGeo);
    attachMeshes(B, geos, mat);
    attachMeshes(B, bakeParts('shieldbearer_plate', plateGeoSet), pmat);
    this.pmat = pmat;
    this.hb(B.head, [0, 0.08, 0.02], 0.15, 'head');
    this.hb(B.torso, [0, 0.42, 0], 0.38, 'body');
    this.hb(B.hips, [0, 0, 0], 0.26, 'body');
    this.hb(B.plate, [0, 0.25, 0.02], 0.42, 'shield');
    this.hb(B.plate, [0, -0.3, 0.02], 0.4, 'shield');
    this.hb(B.shinL, [0, -0.2, 0], 0.14, 'limb'); this.hb(B.shinR, [0, -0.2, 0], 0.14, 'limb');
    const m = new THREE.Object3D(); m.position.set(0, -0.08, 0.62); hammer.add(m); this.muzzles.push(m);
    const e = new THREE.Object3D(); e.position.set(0, 0.1, 0.14); B.head.add(e); this.eyes = e;
    this.detachable = [{ node: B.head, radius: 0.12 }, { node: B.hammer, radius: 0.1 }];
    this.side = -1;
    this.shield01 = 1; this.plateState = 'held'; this.plateT = 0; this.plateWorld = new THREE.Vector3(); this.plateYaw = 0;
    this.plateVel = new THREE.Vector3(); this.plateAng = new THREE.Vector3(); this.plateSpark = makeSparks(B.foreL, new THREE.Vector3(-0.1, -0.26, 0), 0x9ad0ff, 6);
    this.regrow = 1;
  }
  setShield(hp01) {
    this.shield01 = hp01;
    const stage = hp01 > 0.66 ? 0 : hp01 > 0.38 ? 1 : hp01 > 0.12 ? 2 : 3;
    this.pmat.userData.u.uDecalShift.value.set(stage * SHIELD_SLOT_DU, 0);
    if (hp01 <= 0 && this.plateState === 'held') this._dropPlate();
    else if (hp01 > 0.05 && this.plateState !== 'held') this._restorePlate();
  }
  _dropPlate() {
    if (this.dying) return;
    const P = this.B.plate;
    this.root.updateMatrixWorld(true);
    P.getWorldPosition(this.plateWorld);
    P.getWorldQuaternion(this.plateWQ ||= new THREE.Quaternion());
    P.parent.remove(P);
    const host = this.root.parent || this.root;
    host.add(P);
    host.updateMatrixWorld(true);
    P.position.copy(this.plateWorld); host.worldToLocal(P.position);
    host.getWorldQuaternion(_q).invert(); P.quaternion.copy(_q).multiply(this.plateWQ);
    const ry = this.root.rotation.y;
    this.plateVel.set(Math.sin(ry) * 1.2 + (Math.random() - 0.5), 1.5, Math.cos(ry) * 1.2);
    this.plateAng.set(-2.5 + Math.random(), (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2);
    this.plateState = 'falling'; this.plateT = 0;
    this.plateGroundY = this.root.position.y; // host space ≈ world (EnemyManager group sits at the origin)
  }
  _restorePlate() {
    const P = this.B.plate;
    if (P.parent) P.parent.remove(P);
    this.B.foreL.add(P);
    P.position.copy(this.plateHome.p); P.quaternion.copy(this.plateHome.q); P.scale.setScalar(0.01);
    P.visible = true;
    this.plateState = 'held'; this.regrow = 0;
  }
  _plateSim(dt) {
    const P = this.B.plate;
    if (this.plateState === 'held') {
      if (this.regrow < 1) { this.regrow = Math.min(1, this.regrow + dt * 2.5); P.scale.setScalar(smooth(this.regrow)); }
      return;
    }
    this.plateT += dt;
    // plate lives in the robot's parent space (world) once dropped so it stays where it fell
    if (P.parent === this.root) { /* no scene parent (viewer edge case) */ }
    if (this.plateState === 'falling') {
      this.plateVel.y -= 9.8 * dt;
      P.position.addScaledVector(this.plateVel, dt);
      _w.copy(this.plateAng);
      if (_w.lengthSq() > 1e-6) P.quaternion.premultiply(new THREE.Quaternion().setFromAxisAngle(_v.copy(_w).normalize(), _w.length() * dt));
      const floor = this.plateGroundY + 0.05;
      if (P.position.y < floor) { P.position.y = floor; if (Math.abs(this.plateVel.y) > 0.8) { this.plateVel.multiplyScalar(0.3); this.plateVel.y = Math.abs(this.plateVel.y); this.plateAng.multiplyScalar(0.4); } else { this.plateState = 'down'; } }
    }
    if (this.plateT > 4) { P.position.y -= dt * 0.4; if (this.plateT > 5.5) { P.visible = false; } }
    this.plateSpark.tick(dt, this.plateT < 0.8);
  }
  onAttack() { }
  onDie() {
    if (this.plateState === 'held') { const P = this.B.plate; this.detach(P, _v.set(this.fallDir.x * 0.8, 1.2, this.fallDir.z * 0.8 + 0.6), 0.06); }
  }
  dispose() {
    const P = this.B.plate;
    if (P.parent && P.parent !== this.root && !this.root.getObjectById(P.id)) P.parent.remove(P);
    super.dispose();
  }
  pose(dt, a) {
    if (a.state === 'attack' && this.attackAge > 1.5) this.attack();
    this.poseCore(dt, a);
    this._plateSim(dt);
    const B = this.B, w = this.g.w, ww = this.windW, sw = this.stunW, age = this.attackAge;
    let sk = 0, rec = 0;
    if (age < 0.14) sk = smooth(age / 0.14); else if (age < 0.75) { sk = 1; rec = smooth((age - 0.14) / 0.61); }
    const atkOn = age < 0.75;
    // hammer arm (right)
    {
      const base = { p: -0.25 + this.swing(-1) * 0.8, a: 0.12, e: 0.55 };
      const W = { p: -2.75, a: 0.35, e: 1.5 }, S = { p: -0.75, a: 0.05, e: 0.15 };
      let P = lerp(base.p, W.p, ww), A = lerp(base.a, W.a, ww), E = lerp(base.e, W.e, ww);
      if (atkOn) { P = lerp(lerp(W.p, S.p, sk), base.p, rec); A = lerp(lerp(W.a, S.a, sk), base.a, rec); E = lerp(lerp(W.e, S.e, sk), base.e, rec); }
      P = lerp(P, 0.1, sw); E = lerp(E, 0.3, sw);
      this.arm(-1, P + this.twitch * 0.3, A, 0, E);
      B.handR.rotation.set(lerp(0.2, -0.4, ww), 0, 0);
    }
    // shield arm (left): braced forward; shoves forward on the strike
    if (this.plateState === 'held') {
      const shove = atkOn ? Math.sin(Math.min(1, age / 0.5) * Math.PI) : 0;
      this.arm(1, -0.5 - shove * 0.25 + this.twitch * 0.2 + sw * 0.6, 0.12 + shove * 0.05, 0, lerp(1.25, 0.5, sw) - shove * 0.25);
      B.handL.rotation.set(0, 0, 0);
    } else this.arm(1, -0.2 + this.swing(1), 0.15, 0, 0.5 + sw * -0.2);
    B.torso.rotation.y += atkOn ? lerp(lerp(0.35, -0.25, sk), 0, rec) : 0.35 * ww;
    B.torso.rotation.x += atkOn ? lerp(lerp(-0.12, 0.25, sk), 0, rec) : -0.12 * ww;
    this.glow.set(1, 1, 0.6 + ww * 2.2 + (atkOn ? (1 - rec) * 2 : 0) + (sw ? Math.random() * 1.5 : 0));
  }
}
export function buildShieldbearer() { return new BulwarkRig(); }

// ============================================================ GUNNER
const GN = { hipH: 0.84, hipW: 0.2, hipDrop: 0.05, L1: 0.4, L2: 0.38, ankleH: 0.1, torsoY: 0.14, neckY: 0.74, neckZ: 0.16, shoulderX: 0.38, shoulderY: 0.62, A1: 0.38, A2: 0.36 };
const TAN = 0x8a7850, GDK = 0x2b2b29;

function gunnerGeo(add) {
  add('hips', G.box(0.48, 0.2, 0.32, 0.05, 2), { ...F.dark(GDK) });
  add('hips', trapGeo(0.44, 0.3, 0.16, 0.05), { ...F.paint(TAN), p: [0, -0.06, 0.17], rot: [0.12, 0, 0] });
  for (const s of [1, -1]) add('hips', G.cyl(0.09, 0.09, 0.1, 14), { ...F.dark(0x222220), p: [s * 0.24, -0.05, 0], rot: [0, 0, Math.PI / 2] });
  // torso: wide armoured block with sloped glacis
  add('torso', G.cyl(0.17, 0.2, 0.2, 16), { ...F.dark(GDK), p: [0, 0.1, 0] });
  add('torso', G.box(0.84, 0.5, 0.56, 0.08, 2), { ...F.paint(TAN, 0.5), p: [0, 0.48, -0.02] });
  add('torso', G.extrude([[-0.36, 0], [0.36, 0], [0.4, 0.3], [-0.4, 0.3]], 0.08, 0.025), { ...F.paint(TAN, 0.45), p: [0, 0.3, 0.27], rot: [-0.35, 0, 0] });
  add('torso', G.box(0.7, 0.08, 0.06, 0.02), { ...F.dark(GDK), p: [0, 0.27, 0.28] });
  decal(add, 'torso', DECAL.hazard, 0.6, 0.06, [0, 0.27, 0.312], [0, 0, 0], 'strip', 1.2);
  decal(add, 'torso', DECAL.warn, 0.08, 0.08, [0.26, 0.47, 0.33], [-0.35, 0, 0]);
  decal(add, 'torso', DECAL.serial, 0.2, 0.05, [-0.18, 0.42, 0.316], [-0.35, 0, 0]);
  for (const s of [1, -1]) vent(add, 'torso', [s * 0.43, 0.46, 0.02], 0.22, 0.14, ORANGE, 2, [0, s * Math.PI / 2, 0], 4, 1);
  bolts(add, 'torso', [[-0.3, 0.68, 0.25], [0.3, 0.68, 0.25], [-0.36, 0.3, 0.3], [0.36, 0.3, 0.3]], 0.016, 'z');
  // ammo drum backpack + feed chute
  add('torso', G.cyl(0.25, 0.25, 0.56, 24), { ...F.paint(0x4a4e3a, 0.5), p: [0, 0.52, -0.46], rot: [0, 0, Math.PI / 2] });
  add('torso', G.cyl(0.25, 0.25, 0.1, 24), { ...F.metal(0x8a8e90, 0.3), p: [0, 0.52, -0.46], rot: [0, 0, Math.PI / 2], decal: { rect: DECAL.hazard, mode: 'strip', rep: 3 } });
  for (const s of [1, -1]) {
    add('torso', G.cyl(0.26, 0.26, 0.03, 24), { ...F.dark(GDK), p: [s * 0.29, 0.52, -0.46], rot: [0, 0, Math.PI / 2] });
    add('torso', G.cyl(0.08, 0.08, 0.04, 12), { ...F.metal(0x777b7e, 0.35), p: [s * 0.31, 0.52, -0.46], rot: [0, 0, Math.PI / 2] });
  }
  for (let i = 0; i < 8; i++) { const a = i / 8 * TAU; bolts(add, 'torso', [[0.305, 0.52 + Math.sin(a) * 0.2, -0.46 + Math.cos(a) * 0.2]], 0.012, 'x'); }
  hose(add, 'torso', [[-0.3, 0.42, -0.36], [-0.44, 0.3, -0.2], [-0.42, 0.24, 0.05], [-0.3, 0.22, 0.2]], 0.045, F.dark(0x3a3c36), 9);
  for (const s of [1, -1]) {
    add('torso', G.sphere(0.12, 14, 10), { ...F.dark(0x222220), p: [s * GN.shoulderX, GN.shoulderY, 0] });
    add('torso', G.cyl(0.04, 0.045, 0.18, 12, true), { ...F.dark(0x222220), p: [s * 0.2, 0.8, -0.24], rot: [-0.25, 0, 0] });
  }
  // head: low wide sensor block with three optics
  add('head', G.box(0.3, 0.13, 0.2, 0.04, 2), { ...F.paint(TAN, 0.45), p: [0, 0.05, 0.02] });
  add('head', G.box(0.28, 0.06, 0.03, 0.012), { ...F.dark(0x111214), p: [0, 0.05, 0.12] });
  for (const x of [-0.08, 0, 0.08]) optic(add, 'head', [x, 0.05, 0.13], x === 0 ? 0.03 : 0.022, x === 0 ? RED : ORANGE, x === 0 ? 3 : 2.5);
  add('head', G.cyl(0.006, 0.006, 0.2, 6), { ...F.metal(0x888888), p: [-0.12, 0.2, -0.04] });
  add('head', G.box(0.32, 0.03, 0.22, 0.01), { ...F.dark(GDK), p: [0, 0.125, 0.02] });
  // legs
  for (const k of ['L', 'R']) {
    const s = k === 'L' ? 1 : -1;
    add('thigh' + k, G.box(0.18, 0.34, 0.2, 0.045, 2), { ...F.dark(GDK), p: [0, -0.2, 0] });
    add('thigh' + k, plateGeo(0.2, 0.26, 0.04, 0.04), { ...F.paint(TAN), p: [s * 0.02, -0.18, 0.11], rot: [0.05, 0, 0] });
    add('thigh' + k, G.cyl(0.085, 0.085, 0.2, 14), { ...F.dark(0x222220), p: [0, -GN.L1, 0], rot: [0, 0, Math.PI / 2] });
    add('shin' + k, G.box(0.16, 0.32, 0.18, 0.04, 2), { ...F.paint(TAN), p: [0, -0.18, 0] });
    piston(add, 'shin' + k, [0, -0.04, -0.1], [0, -0.34, -0.1], 0.022);
    add('shin' + k, G.cyl(0.06, 0.06, 0.14, 12), { ...F.dark(0x222220), p: [0, -GN.L2, 0], rot: [0, 0, Math.PI / 2] });
    add('foot' + k, G.box(0.22, 0.08, 0.32, 0.03, 2), { ...F.dark(0x262624), p: [0, -0.06, 0.04] });
    for (const tx of [-0.06, 0.06]) add('foot' + k, G.box(0.09, 0.07, 0.1, 0.025), { ...F.paint(TAN), p: [tx, -0.06, 0.2], rot: [0.2, 0, 0] });
    // arms
    add('upper' + k, G.box(0.15, 0.3, 0.16, 0.045, 2), { ...F.dark(GDK), p: [0, -0.18, 0] });
    add('upper' + k, G.sphere(0.17, 16, 10, 0, TAU, 0, Math.PI / 2), { ...F.paint(TAN, 0.45), p: [s * 0.03, -0.02, 0], s: [1.1, 0.8, 1.1] });
    add('upper' + k, G.cyl(0.07, 0.07, 0.16, 14), { ...F.dark(0x222220), p: [0, -GN.A1, 0], rot: [0, 0, Math.PI / 2] });
    add('fore' + k, G.box(0.14, 0.3, 0.15, 0.04, 2), { ...F.paint(TAN), p: [0, -0.17, 0] });
    add('fore' + k, G.box(0.15, 0.06, 0.16, 0.015), { ...F.dark(GDK), p: [0, -0.32, 0] });
    add('hand' + k, G.box(0.12, 0.1, 0.12, 0.03, 2), { ...F.dark(GDK), p: [0, -0.05, 0] });
    add('hand' + k, G.box(0.11, 0.07, 0.05, 0.015), { ...F.dark(0x222220), p: [0, -0.09, 0.05], rot: [0.6, 0, 0] });
  }
  // rotary cannon (gun): origin at rear grip, barrels along +Z (barrels are their own spinning bone)
  add('gun', G.cyl(0.11, 0.11, 0.46, 18), { ...F.dark(0x262624), p: [0, 0.06, 0.2], rot: [Math.PI / 2, 0, 0] });
  add('gun', G.cyl(0.115, 0.115, 0.12, 18), { ...F.paint(TAN), p: [0, 0.06, 0.08], rot: [Math.PI / 2, 0, 0], decal: { rect: DECAL.hazard, mode: 'strip', rep: 2 } });
  add('gun', G.box(0.16, 0.16, 0.2, 0.03, 2), { ...F.paint(TAN), p: [0, 0.06, -0.08] });
  add('gun', G.box(0.04, 0.12, 0.05, 0.012), { ...F.rubber(), p: [0, -0.05, -0.06], rot: [-0.25, 0, 0] });
  add('gun', G.torus(0.09, 0.016, 8, 16, Math.PI), { ...F.dark(0x1d1d1c), p: [0, 0.17, 0.2], rot: [0, Math.PI / 2, 0] });
  add('gun', G.box(0.04, 0.05, 0.1, 0.01), { ...F.rubber(), p: [0.14, 0.04, 0.16] });
  add('gun', G.box(0.1, 0.14, 0.18, 0.02), { ...F.paint(0x4a4e3a), p: [-0.15, 0.03, 0.12] });
  add('gun', G.box(0.06, 0.06, 0.06, 0.01), { ...F.glow(ORANGE, 2.2, 1), p: [0, 0.06, -0.185] });
  add('gun', G.cyl(0.13, 0.11, 0.04, 18), { ...F.metal(0x5a5e60, 0.35), p: [0, 0.06, 0.44], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 6; i++) {
    const a = i / 6 * TAU, x = Math.cos(a) * 0.055, y = Math.sin(a) * 0.055;
    add('barrels', G.cyl(0.018, 0.018, 0.62, 8), { ...F.dark(0x2a2a2c), p: [x, y, 0.31], rot: [Math.PI / 2, 0, 0], glow: [0xff4a10, 0.0001], ch: 2 });
    add('barrels', G.cyl(0.02, 0.02, 0.1, 8), { ...F.glow(0xff5010, 2.2, 2), p: [x, y, 0.56], rot: [Math.PI / 2, 0, 0] });
  }
  for (const z of [0.12, 0.42]) add('barrels', G.cyl(0.085, 0.085, 0.03, 16), { ...F.metal(0x6a6e70, 0.35), p: [0, 0, z], rot: [Math.PI / 2, 0, 0] });
  add('barrels', G.cyl(0.025, 0.025, 0.62, 8), { ...F.metal(0x808488, 0.3), p: [0, 0, 0.31], rot: [Math.PI / 2, 0, 0] });
}

class GunnerRig extends InfantryBiped {
  constructor() {
    const def = ENEMIES.gunner;
    const mat = makeRobotMaterial('worn');
    super(def, [mat], { stride: 0.5, duty: 0.58, lift: 0.1, bob: 0.04, sway: 0.06, roll: 0.06, yaw: 0.08, hipH: GN.hipH, hipW: GN.hipW, footW: 0.22, ankleH: GN.ankleH, L1: GN.L1, L2: GN.L2, A1: GN.A1, A2: GN.A2, knee: -1, crouch: 0.04, kneeOut: 0.3 }, null,
      { lean: 0.08, runLean: 0.05, armSwing: 0.25, headScan: 0.5, crouchOnWindup: 0.07, crouchLean: 0.1, aimTorso: 0.75 });
    const B = makeBipedBones(this.body, GN);
    const gun = new THREE.Group(); gun.name = 'gun'; B.torso.add(gun); B.gun = gun;
    const barrels = new THREE.Group(); barrels.position.set(0, 0.06, 0.4); gun.add(barrels); B.barrels = barrels;
    this.useBones(B);
    attachMeshes(B, bakeParts('gunner', gunnerGeo), mat);
    this.hb(B.head, [0, 0.05, 0.02], 0.16, 'head');
    this.hb(B.torso, [0, 0.46, 0], 0.46, 'body');
    this.hb(B.torso, [0, 0.52, -0.46], 0.26, 'body');
    this.hb(B.hips, [0, 0, 0], 0.3, 'body');
    this.hb(B.shinL, [0, -0.18, 0], 0.15, 'limb'); this.hb(B.shinR, [0, -0.18, 0], 0.15, 'limb');
    const m = new THREE.Object3D(); m.position.set(0, 0.06, 1.05); gun.add(m); this.muzzles.push(m);
    const e = new THREE.Object3D(); e.position.set(0, 0.05, 0.14); B.head.add(e); this.eyes = e;
    this.detachable = [{ node: B.head, radius: 0.1 }, { node: B.gun, radius: 0.15 }, { node: B.upperL, radius: 0.12 }];
    this.kick = 0; this.kickV = 0; this.spin = 0; this.heat = 0;
    this.gripR = new THREE.Vector3(0, -0.07, -0.06); this.gripL = new THREE.Vector3(0.14, 0.04, 0.16);
    this.poleR = new THREE.Vector3(-1, -0.6, -0.6); this.poleL = new THREE.Vector3(1, -0.8, -0.3);
  }
  pose(dt, a) {
    this.poseCore(dt, a);
    const B = this.B, t = this.time, st = a.state;
    // barrel spin-up (windup) → fire (attack) → spin-down
    const want = st === 'windup' ? 34 * (a.attackT || 0) ** 1.5 : st === 'attack' ? 34 : 0;
    this.spin = want > this.spin ? damp(this.spin, want, 6, dt) : Math.max(0, this.spin - dt * 14);
    B.barrels.rotation.z += this.spin * dt;
    const firing = st === 'attack';
    this.heat = clamp(this.heat + (firing ? dt * 0.8 : -dt * 0.35), 0, 1);
    const k = smooth(this.aimW), sw = this.stunW;
    const jit = firing ? 1 : 0;
    B.gun.position.set(-0.14 + noise1(t * 40) * 0.006 * jit, lerp(0.2, 0.26, k) - sw * 0.1 + Math.sin(this.phase * TAU * 2) * 0.01 * this.g.w, lerp(0.26, 0.31, k) - jit * (0.012 + Math.abs(noise1(t * 55)) * 0.02));
    B.gun.rotation.set(lerp(0.32 + sw * 0.35, -clamp(a.aimPitch || 0, -0.6, 0.6) * 0.7, k) + noise1(t * 47 + 3) * 0.02 * jit, lerp(0.12, 0.02, k), 0);
    this.gripIK(-1, B.gun, this.gripR, null, this.poleR);
    this.gripIK(1, B.gun, this.gripL, null, this.poleL);
    B.handR.rotation.set(0.4, 0, 0); B.handL.rotation.set(0.2, 0, 0.8);
    // recoil shake through the body while firing
    if (firing) { B.torso.rotation.x -= Math.abs(noise1(t * 50)) * 0.02; B.torso.rotation.y += noise1(t * 43) * 0.012; }
    this.glow.set(1, 1 + this.spin / 34 * 0.8, this.heat * 2.5 + (this.spin / 34) * 0.3);
  }
}
export function buildGunner() { return new GunnerRig(); }
