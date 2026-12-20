// Shared helpers for the "carriers" family (flyers, carriers, spiders, deployers):
//  * FlyerBase: banking/tilt flight helper on top of HeavyRig (origin at the body centre),
//  * multi-leg rig: template-time leg builder + runtime coxa-yaw / 2-bone IK solver driven by heavyKit Gait,
//  * small shared utilities (glow flicker, body-local emit).
import * as THREE from 'three';
import { G, Parts, bone, ik2, clamp, damp, spring, noise1 } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';

const _v = new THREE.Vector3(), _t = new THREE.Vector3(), _inv = new THREE.Matrix4();

/** Glow level while stunned (random flicker) or the given value. */
export const flick = (stun, v, t = 0) => (stun ? (Math.random() < 0.35 ? 0.08 : 0.6 + Math.random() * 0.9) : v);

// ---------------------------------------------------------------- flyers
export class FlyerBase extends HeavyRig {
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
  /** Spiral fall to the ground: returns true once on the impact frame. */
  fall(dt, { g = 14, spin = 3, tumble = 0.8, drift = 2.2 } = {}) {
    if (this.landed) return false;
    this.fallV = (this.fallV || 0) - g * dt;
    this.body.position.y += this.fallV * dt;
    this.body.position.x += this._fallDir.x * dt * drift; this.body.position.z += this._fallDir.z * dt * drift;
    this.root.rotation.y += spin * dt;
    this.body.rotation.x = damp(this.body.rotation.x, tumble, 1.5, dt);
    this.body.rotation.z += dt * spin * 0.25;
    if (this.body.position.y <= this.groundY + this.crashH) {
      this.body.position.y = this.groundY + this.crashH; this.landed = true; this.landT = this.deathT;
      return true;
    }
    return false;
  }
  /** Emit particles at a point in `obj`-local space (root space particles), clamped above the ground. */
  emitAt(obj, sys, n, opts, x = 0, y = 0, z = 0) {
    const p = this.localPos(obj, _v, x, y, z);
    sys.emit(p.x, Math.max(this.groundY + 0.15, p.y), p.z, n, opts);
  }
}

/** Ground-rig emit helper (same signature as FlyerBase.emitAt). */
export function emitAt(rig, obj, sys, n, opts, x = 0, y = 0, z = 0) {
  const p = rig.localPos(obj, _v, x, y, z);
  sys.emit(p.x, Math.max(0.1, p.y), p.z, n, opts);
}

// ---------------------------------------------------------------- legs
/**
 * Template-time: builds leg bones under `body`.
 * def: { hip:[x,y,z] (body space), L0 (coxa offset along the leg), L1 (femur), L2 (tibia), planar (no coxa yaw) }
 * femur(P, def, i) / tibia(P, def, i) record geometry hanging down -Y from the joint (length L1 / L2).
 * Bones: cx<i> (yaw), fe<i> (femur pitch), ti<i> (tibia pitch).
 */
export function buildLegs(body, defs, femur, tibia, prefix = '') {
  defs.forEach((d, i) => {
    const cx = bone(prefix + 'cx' + i, body, d.hip);
    const fe = bone(prefix + 'fe' + i, cx, [0, 0, d.L0 || 0]);
    const P = new Parts(d.uv || 1.2); femur(P, d, i); P.build(fe);
    const ti = bone(prefix + 'ti' + i, fe, [0, -d.L1, 0]);
    const T = new Parts(d.uv || 1.2); tibia(T, d, i); T.build(ti);
  });
}

/** Runtime IK for a leg set. Foot targets are given in the instance-root space (ground = y 0). */
export class Legs {
  constructor(B, body, defs, prefix = '') {
    this.body = body; this.defs = defs;
    this.cx = defs.map((_, i) => B[prefix + 'cx' + i]);
    this.fe = defs.map((_, i) => B[prefix + 'fe' + i]);
    this.ti = defs.map((_, i) => B[prefix + 'ti' + i]);
  }
  begin() { this.body.updateMatrix(); _inv.copy(this.body.matrix).invert(); }
  solve(i, x, y, z) {
    const d = this.defs[i];
    _t.set(x, y, z).applyMatrix4(_inv);
    const dx = _t.x - d.hip[0], dy = _t.y - d.hip[1], dz = _t.z - d.hip[2];
    let h;
    if (d.planar) { this.cx[i].rotation.y = 0; h = dz; this.cx[i].rotation.z = clamp(Math.atan2(dx, -dy), -0.5, 0.5); }
    else { this.cx[i].rotation.y = Math.atan2(dx, dz); h = Math.hypot(dx, dz) - (d.L0 || 0); }
    const r = ik2(d.L1, d.L2, h, dy, d.knee !== false);
    this.fe[i].rotation.x = -r.a1;
    this.ti[i].rotation.x = -(r.a2 - r.a1);
    return r;
  }
}

/** Standard walk driver: gait feet -> IK targets around each leg's rest foot. Returns nothing. */
export function walkLegs(legs, gait, rest, { lift = 1, footY = 0, spread = 1, stun = 0, t = 0 } = {}) {
  legs.begin();
  for (let i = 0; i < rest.length; i++) {
    const f = gait.feet[i], r = rest[i];
    const sx = r[0] * spread, sz = r[1] * spread;
    legs.solve(i, sx, footY + f.y * lift + (stun ? Math.max(0, noise1(t * 19 + i * 7)) * 0.08 : 0), sz + f.z);
  }
}

// ---------------------------------------------------------------- extra glow colours
// heavyKit has no yellow / magenta glow slot: record into a stand-in slot, then swap the baked mesh's material
// for a shared custom glow material whose userData.slot starts with 'g_' (instantiate() clones it per instance
// and setGlow(k, slot) drives it like the built-in glows).
const XGLOW = { yellow: [0xffd21a, 2.6], magenta: [0xff2a78, 3.0], toxic: [0xa8ff2a, 2.4] };
const XMATS = {};
export function xglowMaterial(name) {
  if (XMATS[name]) return XMATS[name];
  const [c, k] = XGLOW[name];
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), toneMapped: false });
  m.name = 'hv_g_' + name; m.userData.slot = 'g_' + name; m.userData.shared = true;
  XMATS[name] = m;
  return m;
}
/** Bake glow geometry recorded in `P` under slot 'g_white' into `bone`, re-materialled as custom glow `name`. */
export function buildXGlow(P, b, name) {
  const before = new Set(b.children);
  P.build(b);
  for (const o of b.children) if (!before.has(o) && o.isMesh) { o.material = xglowMaterial(name); o.name = 'm_g_' + name; }
  return b;
}

export { G, Parts, bone, clamp, damp };

/** Flip a geometry inside-out (winding + normals) so a shell shows its inner surface. Returns g. */
export function inward(g) {
  if (g.index) { const a = g.index.array; for (let i = 0; i < a.length; i += 3) { const t = a[i + 1]; a[i + 1] = a[i + 2]; a[i + 2] = t; } }
  const n = g.attributes.normal; if (n) for (let i = 0; i < n.array.length; i++) n.array[i] = -n.array[i];
  return g;
}

// QA aid: robots.html has no summon trigger, so `&summonAt=<s>` on a QA/viewer URL calls rig.summon() once at that
// rig time (parsed once at module load; inert in the game).
export const QA_SUMMON_AT = (() => {
  try { const m = /[?&]summonAt=([\d.]+)/.exec(globalThis.location?.search || ''); return m ? parseFloat(m[1]) : -1; } catch { return -1; }
})();
export function qaSummon(rig, dt) {
  if (QA_SUMMON_AT >= 0 && rig.time >= QA_SUMMON_AT && rig.time - dt < QA_SUMMON_AT) rig.summon?.();
}
