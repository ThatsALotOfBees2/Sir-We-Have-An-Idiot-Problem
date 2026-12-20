// Shared plumbing for the three flying bosses in sky.js (stormcrow / leviathan / override).
// SkyRig: banking from yaw rate + pitch from speed (like heavyFlyers' FlyerRig), boss move helpers, glow-slot
// recolouring (per-instance glow materials), damage-state debris that falls to the REAL ground in world space
// (detached plates / ring segments drop out of the sky and stay behind on the lane for a few seconds, then sink).
import * as THREE from 'three';
import { clamp, damp, spring } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _a = new THREE.Vector3();

/** World-space falling debris (pieces of the boss knocked off mid-fight). Ground = parent-space y 0. */
export class SkyDebris {
  constructor(rig) { this.rig = rig; this.items = []; }
  add(obj, vel, spin, r = 0.3, bounce = 0.3) {
    const rig = this.rig, root = rig.root;
    const parent = root.parent || root;
    root.updateMatrixWorld(true);
    parent.attach(obj);
    const v = new THREE.Vector3().copy(vel).applyQuaternion(root.quaternion);
    const g0 = parent === root ? -root.position.y : 0;
    this.items.push({ obj, parent, v, w: new THREE.Vector3().copy(spin), r, bounce, g0, rest: -1, dead: false });
    return obj;
  }
  update(dt) {
    for (const it of this.items) {
      if (it.dead) continue;
      const o = it.obj;
      if (it.rest < 0) {
        it.v.y -= 16 * dt;
        o.position.addScaledVector(it.v, dt);
        const l = it.w.length();
        if (l > 1e-4) { _a.copy(it.w).divideScalar(l); _q.setFromAxisAngle(_a, l * dt); o.quaternion.premultiply(_q); }
        const floor = it.g0 + it.r;
        if (o.position.y < floor) {
          o.position.y = floor;
          if (it.v.y < 0) it.v.y = -it.v.y * it.bounce;
          it.v.x *= 0.5; it.v.z *= 0.5; it.w.multiplyScalar(0.5);
          if (Math.abs(it.v.y) < 0.8) { it.rest = 0; it.v.set(0, 0, 0); }
        }
      } else {
        it.rest += dt;
        if (it.rest > 1.6) o.position.y -= dt * 0.6;
        if (it.rest > 3.4) { o.removeFromParent(); it.dead = true; }
      }
    }
  }
  dispose() { for (const it of this.items) it.obj.removeFromParent(); this.items.length = 0; }
}

/** 0 = not running, 1 = telegraph, 2 = act. */
export function moveStage(a, type) {
  if (a.move !== type) return 0;
  return a.moveStage === 'tele' ? 1 : a.moveStage === 'act' ? 2 : 0;
}

export class SkyRig extends HeavyRig {
  constructor(id, build) {
    super(id, build);
    this.prevYaw = null; this.bank = { x: 0, v: 0 }; this.tilt = { x: 0, v: 0 }; this.yawRate = 0;
    this.phase = 0; this.phaseDone = [true, false, false, false];
    this.debris = new SkyDebris(this);
    this.landed = false; this.fallV = 0;
    this.shake = 0;
  }
  /** Recolour one of this instance's glow slots (per-instance material; base colour is used by setGlow). */
  recolor(slot, hex, k) {
    const m = this.inst.mats.bySlot[slot];
    if (!m) return;
    m.userData.base.setHex(hex).multiplyScalar(k);
    m.color.copy(m.userData.base);
  }
  flight(dt, a, { bankK = 0.25, pitchK = 0.06, maxBank = 0.45, maxPitch = 0.3 } = {}) {
    const yaw = this.root.rotation.y;
    let wy = 0;
    if (this.prevYaw != null) { let d = yaw - this.prevYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); wy = clamp(d / Math.max(dt, 1e-4), -3, 3); }
    this.prevYaw = yaw;
    this.yawRate = damp(this.yawRate, wy, 6, dt);
    spring(this.bank, clamp(-this.yawRate * bankK * Math.max(0.5, a.speed || 0), -maxBank, maxBank), 20, 6, dt);
    spring(this.tilt, clamp((a.moving ? a.speed || 0 : 0) * pitchK, 0, maxPitch), 12, 5, dt);
  }
  /** setPhase(i): cumulative + idempotent; subclasses implement onPhase(k) for k = 1..i once each. */
  setPhase(i) {
    i = Math.max(0, i | 0);
    for (let k = 1; k <= i; k++) if (!this.phaseDone[k]) { this.phaseDone[k] = true; this.onPhase?.(k); }
    this.phase = Math.max(this.phase, i);
  }
  /** Knock `obj` off the boss: falls in world space; hitboxes attached to it are neutralised. */
  detach(obj, vx, vy, vz, sx, sy, sz, r = 0.3) {
    for (const h of this.hitboxes) {
      let n = h.node, hit = false;
      while (n) { if (n === obj) { hit = true; break; } n = n.parent; }
      if (hit) { h.node = this.body; h.offset.set(0, 0, 0); h.radius = 0; }
    }
    return this.debris.add(obj, _v.set(vx, vy, vz), new THREE.Vector3(sx, sy, sz), r);
  }
  /** Spiral fall of `body` toward the real ground. Returns true once on the impact frame. */
  fall(dt, { g = 12, spin = 1.5, tumbleX = 0.4, tumbleZ = 0.3, drift = 2 } = {}) {
    if (this.landed) return false;
    this.fallV -= g * dt;
    const b = this.body;
    b.position.y += this.fallV * dt;
    b.position.x += this._fallDir.x * dt * drift; b.position.z += this._fallDir.z * dt * drift;
    this.root.rotation.y += spin * dt;
    b.rotation.x = damp(b.rotation.x, tumbleX, 1.2, dt);
    b.rotation.z = damp(b.rotation.z, tumbleZ, 1.0, dt);
    if (b.position.y <= this.groundY + this.crashH) {
      b.position.y = this.groundY + this.crashH; this.landed = true; this.landT = this.deathT;
      return true;
    }
    return false;
  }
  /** Emit particles at a local offset of obj (root space), clamped above the real ground. */
  emitOn(sys, obj, n, opts, x = 0, y = 0, z = 0) {
    const p = this.localPos(obj, _v, x, y, z);
    const gy = this.dying ? this.groundY : -this.root.position.y;
    sys.emit(p.x, Math.max(gy + 0.2, p.y), p.z, n, opts);
  }
  update(dt, a) {
    super.update(dt, a);
    this.debris.update(Math.min(dt, 0.1));
  }
  dispose() { this.debris.dispose(); super.dispose(); }
}

export { clamp, damp };

/**
 * Faceted loft along Z: sections = [[z, [[x, y], ...]], ...] (same point count, convex, any winding).
 * Flat-shaded, outward-facing, capped. Used for angular hulls (sloped facets catch the light better than slabs).
 */
export function loft(sections, cap = true) {
  const pos = [];
  const tri = (a, b, c, cx, cy, cz) => {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = c[0] - a[0], vy = c[1] - a[1], vz = c[2] - a[2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const mx = (a[0] + b[0] + c[0]) / 3 - cx, my = (a[1] + b[1] + c[1]) / 3 - cy, mz = (a[2] + b[2] + c[2]) / 3 - cz;
    if (nx * mx + ny * my + nz * mz < 0) pos.push(...a, ...c, ...b); else pos.push(...a, ...b, ...c);
  };
  const cen = sections.map(([z, pts]) => [pts.reduce((s, p) => s + p[0], 0) / pts.length, pts.reduce((s, p) => s + p[1], 0) / pts.length, z]);
  for (let i = 0; i < sections.length - 1; i++) {
    const [z0, A] = sections[i], [z1, B2] = sections[i + 1];
    const cx = (cen[i][0] + cen[i + 1][0]) / 2, cy = (cen[i][1] + cen[i + 1][1]) / 2, cz = (z0 + z1) / 2;
    for (let k = 0; k < A.length; k++) {
      const k2 = (k + 1) % A.length;
      const a = [A[k][0], A[k][1], z0], b = [A[k2][0], A[k2][1], z0], c = [B2[k2][0], B2[k2][1], z1], d = [B2[k][0], B2[k][1], z1];
      tri(a, b, c, cx, cy, cz); tri(a, c, d, cx, cy, cz);
    }
  }
  if (cap) for (const i of [0, sections.length - 1]) {
    const [z, A] = sections[i], c = cen[i];
    const dz = i === 0 ? (sections[0][0] > sections[1][0] ? 1 : -1) : (sections[i][0] > sections[i - 1][0] ? 1 : -1);
    for (let k = 0; k < A.length; k++) {
      const k2 = (k + 1) % A.length;
      tri([c[0], c[1], z], [A[k][0], A[k][1], z], [A[k2][0], A[k2][1], z], c[0], c[1], z - dz);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pos.length / 3) * 2), 2));
  return g;
}
/** Symmetric hexagonal section: top half-width/height, mid (chine), bottom. */
export const hex = (wt, yt, wm, ym, wb, yb) => [[wt, yt], [wm, ym], [wb, yb], [-wb, yb], [-wm, ym], [-wt, yt]];
/** Rotate+place geometry g on a side facet from (x1,y1) (top) to (x2,y2) (bottom), at fraction t, `off` outward. */
export function onFacet(g, x1, y1, x2, y2, t, off = 0, z = 0) {
  let dx = x1 - x2, dy = y1 - y2; const l = Math.hypot(dx, dy); dx /= l; dy /= l;
  const th = Math.atan2(-dx, dy);
  g.rotateZ(th);
  return g.translate(x2 + (x1 - x2) * t + Math.cos(th) * off, y2 + (y1 - y2) * t + Math.sin(th) * off, z);
}
