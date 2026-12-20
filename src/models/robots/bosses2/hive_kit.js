// Shared helpers for the hive bosses (broodmother / brood_pod / earthshaker).
import * as THREE from 'three';
import { G, TAU } from '../heavyKit.js';

const _q = new THREE.Quaternion(), _e = new THREE.Euler(), _n = new THREE.Vector3(), _UP = new THREE.Vector3(0, 1, 0);
const _wq = new THREE.Quaternion(), _wa = new THREE.Vector3();

/** Euler [x,y,z] that turns local +Y onto direction (nx, ny, nz). */
export function eulerUp(nx, ny, nz) {
  _n.set(nx, ny, nz).normalize();
  _q.setFromUnitVectors(_UP, _n);
  _e.setFromQuaternion(_q);
  return [_e.x, _e.y, _e.z];
}

/** Lumpy organic ellipsoid (shared geometry), radii rx/ry/rz, bump amplitude k. */
export function organicEllipsoid(rx, ry, rz, k = 0.04, ws = 40, hs = 28, seed = 1) {
  const g = G.sphere(1, ws, hs);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = 1 + k * (Math.sin(x * 4.1 + seed) * Math.sin(y * 5.3 + z * 2.2) + 0.5 * Math.sin(z * 7.7 - x * 3.1 + seed * 2) + 0.3 * Math.sin(y * 11 + x * 6));
    p.setXYZ(i, x * rx * n, y * ry * n, z * rz * n);
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Broken-off armour plates in the rig's PARENT space (world-ish), so they stay where they fell while the boss
 * walks on. Pieces bounce, rest, sink into the ground and are removed. Allocates only when throwing.
 */
export class Debris {
  constructor(rig) { this.rig = rig; this.items = []; }
  throw(obj, vx, vy, vz, sx = 2, sy = 1, sz = 2, r = 0.3, life = 5) {
    const root = this.rig.root, par = root.parent;
    if (!obj || !obj.parent) return;
    if (!par) { obj.visible = false; return; }
    root.updateMatrixWorld(true);
    par.attach(obj);
    const v = new THREE.Vector3(vx, vy, vz).applyQuaternion(root.quaternion);
    this.items.push({ obj, par, v, w: new THREE.Vector3(sx, sy, sz), r, floor: root.position.y + r, age: 0, life });
  }
  update(dt) {
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.age += dt;
      if (it.age > it.life) { it.par.remove(it.obj); this.items.splice(i, 1); continue; }
      if (it.age > it.life - 1.6) { it.obj.position.y -= dt * 0.5; continue; }
      it.v.y -= 18 * dt;
      it.obj.position.addScaledVector(it.v, dt);
      const l = it.w.length();
      if (l > 1e-4) { _wa.copy(it.w).divideScalar(l); _wq.setFromAxisAngle(_wa, l * dt); it.obj.quaternion.premultiply(_wq); }
      if (it.obj.position.y < it.floor) {
        it.obj.position.y = it.floor;
        if (it.v.y < 0) it.v.y = -it.v.y * 0.3;
        it.v.x *= 0.55; it.v.z *= 0.55; it.w.multiplyScalar(0.5);
        if (it.v.lengthSq() < 0.4) { it.v.set(0, 0, 0); it.w.set(0, 0, 0); }
      }
    }
  }
  dispose() { for (const it of this.items) it.par.remove(it.obj); this.items.length = 0; }
}

/** Ring of n points on an ellipse (helper for plates/bolts). */
export function ellipsePts(rx, ry, n, a0 = 0, a1 = TAU) {
  const out = [];
  for (let i = 0; i < n; i++) { const a = a0 + (a1 - a0) * (n === 1 ? 0.5 : i / (n - 1)); out.push([Math.sin(a) * rx, Math.cos(a) * ry, a]); }
  return out;
}
