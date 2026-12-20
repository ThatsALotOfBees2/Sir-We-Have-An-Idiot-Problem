// Shared plumbing for the support family (support.js): custom glow colours the heavy kit lacks, a generic
// IK leg (hip yaw plane + roll + 2-bone IK, works for bipeds, tripods and spider legs), smoke-puff meshes
// and a SupportRig base with walk solving, stun/flinch helpers and a generic physical death.
import * as THREE from 'three';
import { G, Parts, bone, Gait, ik2, clamp, lerp, smooth, damp, easeIn, noise1, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';

// ---------------------------------------------------------------- custom glow slots
// heavyKit's g_violet is actually a red tone and there is no cyan/pink; these share the same
// conventions (MeshBasic, toneMapped false, userData.slot = 'g_*') so instantiate()/setGlow() handle them.
const CUSTOM = { g_cyan: [0x30e0ff, 2.6], g_vio: [0x9a3aff, 3.2], g_pink: [0xff3ac8, 2.8], g_lime: [0x9aff3a, 2.4] };
const CMATS = {};
function customGlow(slot) {
  if (CMATS[slot]) return CMATS[slot];
  const [c, k] = CUSTOM[slot];
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k), toneMapped: false });
  m.name = 'sp_' + slot; m.userData.slot = slot; m.userData.shared = true;
  return (CMATS[slot] = m);
}
/** Swap the kit's red fallback for our custom glow materials (call at the end of a template build). */
export function fixGlows(root) {
  root.traverse((o) => {
    if (!o.isMesh) return;
    const s = o.material?.userData?.slot;
    if (s && CUSTOM[s]) o.material = customGlow(s);
  });
  return root;
}

// shared non-slot materials (not flashed, shared by every instance)
const XM = {};
export function glassMat(tint = 0x60a0ff, opacity = 0.32) {
  const key = 'glass' + tint + '_' + opacity;
  if (XM[key]) return XM[key];
  const m = new THREE.MeshStandardMaterial({ color: tint, metalness: 0.2, roughness: 0.05, transparent: true, opacity, depthWrite: false, envMapIntensity: 1.5 });
  m.userData.shared = true; m.name = 'sp_glass';
  return (XM[key] = m);
}
export function smokeMat() {
  if (XM.smoke) return XM.smoke;
  const m = new THREE.MeshStandardMaterial({ color: 0x5e5a55, emissive: 0x3c3935, roughness: 1, metalness: 0, transparent: true, opacity: 0.45, depthWrite: false });
  m.userData.shared = true; m.name = 'sp_smoke';
  return (XM.smoke = m);
}
/** Lumpy smoke blob geometry (unit radius) built once. */
let PUFF = null;
export function puffGeom() {
  if (PUFF) return PUFF;
  const g = new THREE.IcosahedronGeometry(1, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 0.86 + 0.2 * (0.5 + 0.5 * Math.sin(x * 5.1 + y * 3.7) * Math.cos(z * 4.3 - y * 2.1));
    p.setXYZ(i, x * k, y * k * 0.85, z * k);
  }
  g.computeVertexNormals();
  g.userData.shared = true;
  return (PUFF = g);
}
/** Adds a mesh with a shared geometry + material directly to a bone. */
export function rawMesh(parent, geom, mat, name, p = [0, 0, 0], s = 1) {
  geom.userData.shared = true;
  const m = new THREE.Mesh(geom, mat);
  m.name = name; m.position.set(...p);
  if (typeof s === 'number') m.scale.setScalar(s); else m.scale.set(...s);
  m.castShadow = false;
  parent.add(m);
  return m;
}

// ---------------------------------------------------------------- legs
/**
 * Template-time leg: bones hip (yaw psi, in `parent`), th (thigh, order ZXY), sn (shin), optional ft.
 * opts.thigh(P, L1), opts.shin(P, L2), opts.foot(P) fill Parts for each segment (segment hangs along -Y).
 */
export function buildLeg(parent, n, hip, psi, L1, L2, opts) {
  const h = bone('hip' + n, parent, hip); h.rotation.y = psi;
  const th = bone('th' + n, h); th.rotation.order = 'ZXY';
  { const P = new Parts(opts.uv || 1); opts.thigh(P, L1); P.build(th); }
  const sn = bone('sn' + n, th, [0, -L1, 0]);
  { const P = new Parts(opts.uv || 1); opts.shin(P, L2); P.build(sn); }
  if (opts.foot) { const ft = bone('ft' + n, sn, [0, -L2, 0]); const P = new Parts(opts.uv || 1); opts.foot(P); P.build(ft); }
}

const _t = new THREE.Vector3(), _qi = new THREE.Quaternion(), _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class Leg {
  /** spec: {n, parent: bone, psi, L1, L2, ank, knee: true (out/forward) | false, rest: [x, z] root space, toe} */
  constructor(B, spec) {
    Object.assign(this, spec);
    this.par = spec.parent; this.hip = B['hip' + spec.n]; this.th = B['th' + spec.n]; this.sn = B['sn' + spec.n]; this.ft = B['ft' + spec.n] || null;
    this.cp = Math.cos(-spec.psi); this.sp = Math.sin(-spec.psi);
  }
  /** Foot (ankle) target in root space. */
  solve(tx, ty, tz, toe = 0) {
    const par = this.par;
    _t.set(tx, ty, tz).sub(par.position);
    _qi.copy(par.quaternion).invert(); _t.applyQuaternion(_qi);
    _t.sub(this.hip.position);
    const x = _t.x * this.cp + _t.z * this.sp, z = -_t.x * this.sp + _t.z * this.cp, y = _t.y;
    const roll = Math.atan2(x, -y);
    const r = ik2(this.L1, this.L2, z, -Math.hypot(x, y), this.knee);
    this.th.rotation.set(-r.a1, 0, roll);
    this.sn.rotation.x = -(r.a2 - r.a1);
    if (this.ft) this.ft.rotation.set(r.a2 + toe, 0, -roll);
  }
}

// ---------------------------------------------------------------- rig base
export class SupportRig extends HeavyRig {
  /**
   * cfg: {legs: [leg specs with parent bone NAME], gait: Gait opts, fallD, detach: [[boneName, vx, vy, vz, radius]],
   *       deathDuration, emitAt: [boneName, x, y, z] (smoke source)}
   */
  constructor(id, build, cfg) {
    super(id, build);
    this.cfg = cfg;
    const B = this.B;
    this.legs = (cfg.legs || []).map((s) => new Leg(B, { ...s, parent: B[s.parent] }));
    this.gait = new Gait(cfg.gait || { stride: 1.2, offsets: this.legs.map((_, i) => i / Math.max(1, this.legs.length)) });
    this.deathDuration = cfg.deathDuration || 4;
    this.stunW = 0;
    this.pulse = 0; // one-shot emitter flare envelope (summon / attack)
    this.pulseT = -1; this.pulseDur = 1;
  }
  /** Ground-speed gait step; returns walk weight. */
  stepGait(dt, a) {
    const moving = a.moving && a.state !== 'windup' && a.state !== 'attack' && a.mode !== 'deployed' && a.mode !== 'deploy';
    this.gait.update(dt, moving ? a.speed || 0 : 0);
    for (let i = 0; i < this.gait.feet.length; i++) if (this.gait.feet[i].landed) this.onStep?.(i, false);
    return this.gait.w;
  }
  /** Solve all legs: feet at rest + gait offsets (feet stay planted in root space). */
  solveLegs(spread = 0) {
    for (let i = 0; i < this.legs.length; i++) {
      const L = this.legs[i], f = this.gait.feet[i];
      const rx = L.rest[0] * (1 + spread), rz = L.rest[1] * (1 + spread);
      L.solve(rx, L.ank + f.y, rz + f.z, L.toe ? (f.planted ? 0 : -Math.sin(f.swing * Math.PI) * L.toe) : 0);
    }
  }
  /** Flare envelope (0..1..0) started by startPulse(dur). */
  startPulse(dur = 1) { this.pulseT = 0; this.pulseDur = dur; }
  tickPulse(dt) {
    if (this.pulseT < 0) { this.pulse = 0; return 0; }
    this.pulseT += dt;
    const t = this.pulseT / this.pulseDur;
    if (t >= 1) { this.pulseT = -1; this.pulse = 0; return 0; }
    this.pulse = t < 0.12 ? smooth(t / 0.12) : 1 - smooth((t - 0.12) / 0.88);
    return this.pulse;
  }
  /** Stun twitch value (also flickers the listed glow slots). */
  stun(dt, a, slots) {
    this.stunW = damp(this.stunW, a.stunned ? 1 : 0, 10, dt);
    const s = this.stunW;
    if (s > 0.05 && slots) for (const sl of slots) this.inst.setGlow(Math.random() < 0.3 ? 0.1 : 0.4 + Math.random(), sl);
    return s > 0.01 ? noise1(this.time * 27) * 0.07 * s : 0;
  }
  /** Lazily created burst particle system (attacks). */
  burst(kind, n) { const k = '_b_' + kind; return this[k] || (this[k] = this.fx(kind, n)); }
  emitAt(sys, node, x, y, z, n, opts) {
    const p = this.localPos(node, _v, x, y, z);
    sys.emit(p.x, Math.max(0.15, p.y), p.z, n, opts);
  }

  // ---------------------------------------------------------------- generic death
  onDie() {
    this.setupFall(this.cfg.fallD ?? this.radius * 0.8);
    this.dSmoke = this.fx('smoke', 30);
    this.dEmber = this.fx('ember', 60);
    this.dSpark = this.fx('spark', 50);
    this.impacted = false;
    this.legFold = this.legs.map(() => Math.random() * 0.4);
    this.onDieExtra?.();
    // initial pop of sparks at the emitter
    const e = this.cfg.emitAt;
    if (e) this.emitAt(this.dSpark, this.B[e[0]], e[1], e[2], e[3], 30, { spread: 3, up: 3, life: 0.6, color: this.cfg.sparkCol || [0.6, 0.8, 1] });
  }
  deathUpdate(dt, t) {
    const B = this.B, cfg = this.cfg;
    const k = 1 - Math.exp(-dt * 4);
    // legs buckle
    for (let i = 0; i < this.legs.length; i++) {
      const L = this.legs[i];
      L.th.rotation.x += ((L.knee ? -1.0 : 0.9) - this.legFold[i] - L.th.rotation.x) * k * 0.6;
      L.sn.rotation.x += ((L.knee ? 1.6 : -1.5) - L.sn.rotation.x) * k * 0.6;
    }
    cfg.deathPose?.(this, k, t);
    // glows: violent flicker, then fade
    const g = t < 0.9 ? (Math.random() < 0.45 ? 0.15 : 1.8) : Math.max(0, 1.2 - (t - 0.9) * 0.7);
    this.inst.setGlow(g);
    const T0 = cfg.T0 ?? 0.35, T1 = cfg.T1 ?? 1.25, ANG = cfg.fallAng ?? 1.45;
    let ang = 0;
    if (t > T0) ang = t < T1 ? easeIn((t - T0) / (T1 - T0)) * ANG : ANG + Math.sin(Math.min(1, (t - T1) / 0.3) * Math.PI) * 0.07 * Math.exp(-(t - T1) * 3);
    const sinkStart = this.deathDuration - 1.0;
    const sink = t > sinkStart ? (t - sinkStart) * 1.0 : 0;
    this.topple(this._fallAxis, ang, this._pivot, sink + (t > T0 ? Math.min(cfg.drop ?? 0.2, (t - T0) * 0.3) : 0));
    if (!this.impacted && t >= T1) {
      this.impacted = true;
      this.onStep?.(3, true);
      const fd = this._fallDir;
      for (const [name, vx, vy, vz, r] of cfg.detach || []) {
        const b = B[name]; if (!b) continue;
        this.wreck.add(b, _v.set(fd.x * vx + (Math.random() - 0.5) * 1.6, vy, fd.z * vx + vz + (Math.random() - 0.5) * 1.6), _w.set((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 6, (Math.random() - 0.5) * 8), r);
      }
      const p = this.localPos(B[cfg.core || 'body'] || this.body, _v, 0, 0, 0);
      this.dEmber.emit(p.x, Math.max(0.3, p.y), p.z, 40, { spread: 3, up: 4, life: 1.0, color: [1, 0.55, 0.15] });
      this.dSpark.emit(p.x, Math.max(0.3, p.y), p.z, 30, { spread: 4, up: 4, life: 0.5, color: cfg.sparkCol || [0.6, 0.8, 1] });
      this.dSmoke.emit(p.x, 0.5, p.z, 12, { spread: 1.0, up: 1.4, life: 2.2, color: [0.24, 0.23, 0.22], jitter: 1.0 });
      this.onImpact?.();
    }
    if (this.impacted && t < sinkStart && Math.random() < dt * 8) {
      const p = this.localPos(B[cfg.core || 'body'] || this.body, _v, 0, 0.1, 0);
      this.dSmoke.emit(p.x, Math.max(0.4, p.y), p.z, 1, { spread: 0.3, up: 1.3, life: 2.0, color: [0.2, 0.19, 0.18], jitter: 0.4 });
      if (Math.random() < 0.35) this.dSpark.emit(p.x, Math.max(0.3, p.y), p.z, 4, { spread: 1.5, up: 2, life: 0.4, color: cfg.sparkCol || [0.6, 0.8, 1] });
    }
    this.inst.setScorch(clamp((t - T1) * 0.5, 0, 0.55));
    if (sink) for (const it of this.wreck.items) it.obj.position.y -= dt * 1.0;
    if (t > this.deathDuration) this.deathDone = true;
  }
}

// ---------------------------------------------------------------- geometry snippets
/** Lattice mast segment: 3 rods on a triangle of radius r0 (bottom) -> r1 (top), zigzag braces. */
export function lattice(P, slot, h, r0, r1, n, rod, col) {
  const pts = (y, r, i) => { const a = (i / 3) * TAU + Math.PI / 6; return [Math.cos(a) * r, y, Math.sin(a) * r]; };
  for (let i = 0; i < 3; i++) {
    const a = pts(0, r0, i), b = pts(h, r1, i);
    P.add(slot, G.tube([a, b], rod, 2, 5), { c: col });
  }
  for (let s = 0; s < n; s++) {
    const y0 = (s / n) * h, y1 = ((s + 1) / n) * h;
    const ra = lerp(r0, r1, s / n), rb = lerp(r0, r1, (s + 1) / n);
    for (let i = 0; i < 3; i++) P.add(slot, G.tube([pts(y0, ra, i), pts(y1, rb, (i + 1) % 3)], rod * 0.6, 2, 4), { c: col });
  }
}
/** Zig-zag lightning bolt tube from a to b (template time). */
export function bolt(a, b, seed, jag = 0.06, n = 6) {
  let s = seed;
  const R = () => { s = (s * 16807) % 2147483647; return (s / 2147483647) * 2 - 1; };
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n, e = i === 0 || i === n ? 0 : jag;
    pts.push([lerp(a[0], b[0], t) + R() * e, lerp(a[1], b[1], t) + R() * e, lerp(a[2], b[2], t) + R() * e]);
  }
  return G.tube(pts, 0.008, n * 3, 3);
}

export { G, Parts, bone, clamp, lerp, smooth, damp, easeIn, noise1, TAU };
