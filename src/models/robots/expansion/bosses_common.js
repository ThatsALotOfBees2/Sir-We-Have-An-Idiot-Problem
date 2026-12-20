// Shared helpers for the bosses family (warden / harvester / dreadnought / bastion).
import * as THREE from 'three';
import { ik2, clamp, easeOut } from '../heavyKit.js';

const _a = new THREE.Vector3();

/**
 * Splayed (spider/crab) leg: yaw bone at the hip turns the leg plane toward the foot target, then a planar
 * 2-bone IK bends thigh/shin (knee out & up). footRoot = target in root-local space. Root matrices must be
 * up to date (call root.updateMatrixWorld(true) after moving the body).
 */
export function splayLeg(root, yawB, thB, snB, ftB, L1, L2, footRoot, kneeOut = true) {
  _a.copy(footRoot); root.localToWorld(_a); yawB.parent.worldToLocal(_a);
  const dx = _a.x - yawB.position.x, dy = _a.y - yawB.position.y, dz = _a.z - yawB.position.z;
  yawB.rotation.set(0, Math.atan2(dx, dz), 0);
  const r = ik2(L1, L2, Math.hypot(dx, dz), dy, kneeOut);
  thB.rotation.x = -r.a1; snB.rotation.x = -(r.a2 - r.a1);
  if (ftB) ftB.rotation.x = r.a2;
}

/** Additive ground shock ring (per-instance material, own geometry). */
export function makeRing(color = 0xffa050, inner = 0.85) {
  const m = new THREE.Mesh(new THREE.RingGeometry(inner, 1, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.1), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
  m.userData.ownGeom = m.userData.ownMat = true;
  m.rotation.x = -Math.PI / 2; m.position.y = 0.06; m.visible = false;
  return m;
}
/** Drives a ring made by makeRing: state {t} ; returns false when done. */
export function tickRing(ring, st, dt, x, z, grow = 6, dur = 0.7) {
  if (st.t == null) return;
  st.t += dt;
  const k = st.t / dur;
  if (k >= 1) { ring.visible = false; st.t = null; return; }
  ring.visible = true;
  ring.position.set(x, 0.06, z);
  ring.scale.setScalar(1 + easeOut(k) * grow);
  ring.material.opacity = (1 - k) * 0.55;
}

/** Muzzle flash blob (own geometry + material, hidden by default). */
export function makeFlash(color = 0xffa040, r = 0.25, k = 4) {
  const m = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 8), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }));
  m.userData.ownGeom = m.userData.ownMat = true;
  m.visible = false;
  return m;
}

/** Emit particles at a local offset inside obj (converted to root space). */
export function emitAt(rig, sys, obj, n, opts, x = 0, y = 0, z = 0, minY = 0.15) {
  const p = rig.localPos(obj, _a, x, y, z);
  sys.emit(p.x, Math.max(minY + (rig.groundY || 0), p.y), p.z, n, opts);
}

/** Soft radial gradient texture (shared). */
let WASH = null;
export function washTexture() {
  if (WASH) return WASH;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  WASH = new THREE.CanvasTexture(c); WASH.userData.shared = true;
  return WASH;
}

export { clamp };
