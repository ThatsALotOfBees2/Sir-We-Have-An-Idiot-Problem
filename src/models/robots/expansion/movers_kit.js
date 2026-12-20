// Shared helpers for the "movers" family (movers.js): instanced multi-leg segments with 3D two-bone IK,
// a generic biped rig (gait-driven planted feet, pose hooks, physical topple death) and small utilities.
import * as THREE from 'three';
import { G, Parts, Gait, ik2, clamp, lerp, smooth, damp, easeIn, noise1, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const _d = new THREE.Vector3(), _p = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _m = new THREE.Matrix4();
const LR = ['L', 'R'];

/** Bake Parts recorded by fn into one shared geometry (single material slot, default 'metal'). */
export function bakeGeo(fn) {
  const tmp = new THREE.Group();
  const P = new Parts(2);
  fn(P);
  P.build(tmp);
  const g = tmp.children[0].geometry;
  g.userData.shared = true;
  return g;
}

/** Parts that folds paint/metal/dark (and hazard, unless kept) into ONE material slot: one draw call per bone. */
export class MParts extends Parts {
  constructor(uv = 0.9, only = 'paint', { keep = [], hazardColor = 0xc9a21c } = {}) { super(uv); this.only = only; this.keep = keep; this.hz = hazardColor; }
  add(slot, geom, o = {}) {
    if ((slot === 'paint' || slot === 'metal' || slot === 'dark' || slot === 'hazard') && !this.keep.includes(slot)) {
      if (slot === 'hazard') o = { ...o, c: this.hz };
      slot = this.only;
    }
    return super.add(slot, geom, o);
  }
}

/** 3D two-bone IK: hip H, foot F, pole direction (knee side), lengths -> writes knee into outK. */
export function solveKnee(H, F, pole, L1, L2, outK) {
  _d.subVectors(F, H);
  let D = _d.length();
  if (D < 1e-5) { _d.set(0, -1, 0); D = 1e-3; } else _d.divideScalar(D);
  D = clamp(D, Math.abs(L1 - L2) + 1e-3, L1 + L2 - 1e-3);
  const a = (L1 * L1 + D * D - L2 * L2) / (2 * D);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  _p.copy(pole).addScaledVector(_d, -pole.dot(_d));
  if (_p.lengthSq() < 1e-8) _p.set(0, 1, 0);
  _p.normalize();
  outK.copy(H).addScaledVector(_d, a).addScaledVector(_p, h);
  return outK;
}

/** Matrix for a segment whose local +Y runs from A toward B, local +Z leaning toward `up`. */
export function segMatrix(out, A, B, up, len = 0) {
  _y.subVectors(B, A);
  const l = _y.length();
  if (l < 1e-6) _y.set(0, 1, 0); else _y.divideScalar(l);
  _z.copy(up).addScaledVector(_y, -up.dot(_y));
  if (_z.lengthSq() < 1e-8) _z.set(0, 0, 1);
  _z.normalize();
  _x.crossVectors(_y, _z);
  out.makeBasis(_x, _y, _z);
  out.setPosition(A);
  if (len) { /* length kept by geometry; reserved */ }
  return out;
}

/** Instanced leg pair: `n` upper + `n` lower segments (2 draw calls), solved in parent space each frame. */
export class LegSet {
  constructor(parent, upperGeo, lowerGeo, material, n, L1, L2) {
    this.n = n; this.L1 = L1; this.L2 = L2;
    this.up = new THREE.InstancedMesh(upperGeo, material, n);
    this.lo = new THREE.InstancedMesh(lowerGeo, material, n);
    for (const m of [this.up, this.lo]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; parent.add(m); }
    this.hips = Array.from({ length: n }, () => new THREE.Vector3());
    this.feet = Array.from({ length: n }, () => new THREE.Vector3());
    this.poles = Array.from({ length: n }, () => new THREE.Vector3(0, 1, 0));
    this.knees = Array.from({ length: n }, () => new THREE.Vector3());
  }
  solve() {
    for (let i = 0; i < this.n; i++) {
      const H = this.hips[i], F = this.feet[i], K = solveKnee(H, F, this.poles[i], this.L1, this.L2, this.knees[i]);
      this.up.setMatrixAt(i, segMatrix(_m, H, K, this.poles[i]));
      // lower segment: clamp foot to reachable distance from the knee
      _v.subVectors(F, K); const l = _v.length();
      _w.copy(K).addScaledVector(_v, l > 1e-6 ? this.L2 / l : 0);
      this.lo.setMatrixAt(i, segMatrix(_m, K, _w, this.poles[i]));
    }
    this.up.instanceMatrix.needsUpdate = true; this.lo.instanceMatrix.needsUpdate = true;
  }
  dispose() { this.up.dispose(); this.lo.dispose(); }
}

/** Custom glow slot (colour not in heavyKit's palette). Baked like Parts geometry; instantiate() treats any
 *  material whose userData.slot starts with 'g_' as a per-instance glow (setGlow(k, slot) works). */
const CUSTOM_GLOW = {};
export function customGlow(boneNode, slot, color, k, fn) {
  let m = CUSTOM_GLOW[slot];
  if (!m) {
    m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false });
    m.name = 'mv_' + slot; m.userData.slot = slot; m.userData.shared = true;
    CUSTOM_GLOW[slot] = m;
  }
  const g = bakeGeo((P) => fn(P));
  const mesh = new THREE.Mesh(g, m);
  mesh.name = 'm_' + slot; mesh.castShadow = false; mesh.receiveShadow = false;
  boneNode.add(mesh);
  return mesh;
}

/** Base for movers: stun flicker + small helpers. */
export class MoverRig extends HeavyRig {
  /** Glow level with stun flicker. */
  glowK(a, base = 1) {
    if (a.stunned || a.state === 'stunned') return Math.random() < 0.35 ? 0.15 : base * (0.6 + Math.random() * 0.9);
    return base;
  }
  jit(a, k = 1) { return (a.stunned || a.state === 'stunned') ? noise1(this.time * 23 + k * 7) * 0.08 : 0; }
  emitAt(sys, node, n, opts, x = 0, y = 0, z = 0) {
    const p = this.localPos(node, _v, x, y, z);
    sys.emit(p.x, Math.max(0.1, p.y), p.z, n, opts);
  }
}

/**
 * Generic biped. Bones expected: pelvis, torso, head, eye, shL/R, faL/R, thL/R, snL/R, ftL/R.
 * cfg: { hipY, L1, L2, ank, hipX, hipDY, kneeFwd, gait:{...}, bob, lean, footZ }
 * Subclasses implement pose(dt, a, P, w, ph) to modify the pose object, and may implement after(dt, a, P).
 */
export class BipedRig extends MoverRig {
  constructor(id, build, cfg) {
    super(id, build);
    this.cfg = { hipX: 0.3, hipDY: -0.06, kneeFwd: true, ank: 0.12, bob: 0.06, lean: 0.1, footZ: 0.04, ...cfg };
    this.gait = new Gait({ stride: 1.3, strideK: 0.3, maxStride: 2.4, duty: 0.6, lift: 0.22, offsets: [0, 0.5], ...cfg.gait });
    this.P = { px: 0, py: 0, pz: 0, prz: 0, pry: 0, lean: 0, tyaw: 0, troll: 0, hx: 0, hy: 0, hz: 0, sx: [0, 0], sy: [0, 0], sz: [0, 0], el: [0, 0], fo: [null, null], footPitch: [0, 0], stance: [0, 0] };
    this.fov = [new THREE.Vector2(), new THREE.Vector2()];
    this.deathDuration = 4.2;
  }

  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time, c = this.cfg, P = this.P;
    const busy = a.state === 'windup' || (a.mode && a.mode !== 'climb' && a.mode !== 'charge');
    g.update(dt, a.moving && !busy ? a.speed || 0 : 0);
    for (let i = 0; i < 2; i++) if (g.feet[i].landed) this.onStep?.(i, false);
    const w = g.w, ph = g.p * TAU, jit = this.jit(a);
    const breathe = Math.sin(t * 1.8) * 0.02;
    P.px = 0.05 * w * Math.sin(ph);
    P.py = c.hipY - c.bob * w * (0.5 + 0.5 * Math.cos(2 * ph - 0.7));
    P.pz = 0; P.prz = -0.035 * w * Math.sin(ph); P.pry = 0.08 * w * Math.sin(ph);
    P.lean = c.lean + 0.06 * w + breathe + jit;
    const ay = clamp(a.aimYaw || 0, -0.8, 0.8);
    P.tyaw = ay * 0.5 - 0.12 * w * Math.sin(ph); P.troll = 0.03 * w * Math.sin(ph) + jit * 0.5;
    P.hx = clamp(-(a.aimPitch || 0), -0.5, 0.5) * 0.6 + jit; P.hy = clamp(a.aimYaw || 0, -1.1, 1.1) * 0.45 + Math.sin(t * 0.55) * 0.3 * (1 - w); P.hz = jit;
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1;
      const swing = Math.sin(ph + (i === 0 ? Math.PI : 0)) * 0.4 * w;
      P.sx[i] = -0.12 + swing + breathe; P.sy[i] = 0; P.sz[i] = s * (0.12 + 0.02 * Math.sin(t * 1.8));
      P.el[i] = -0.3 - 0.2 * w * (0.5 + 0.5 * Math.sin(ph + i * Math.PI)) + (jit ? noise1(t * 17 + i * 5) * 0.2 : 0);
      P.footPitch[i] = 0; P.stance[i] = 0;
    }
    P.fo[0] = P.fo[1] = null;
    // flinch: rock away from the hit, head snaps back
    const fl = this.flinchAmt();
    if (fl > 0) { P.lean -= 0.28 * fl * (this.flinchDir.z >= 0 ? 1 : -0.6); P.troll -= this.flinchDir.x * 0.3 * fl; P.hx += 0.3 * fl; P.py -= 0.04 * fl; }
    this.pose(dt, a, P, w, ph);
    // apply
    B.pelvis.position.set(P.px, P.py, P.pz);
    B.pelvis.rotation.set(0, P.pry, P.prz);
    B.torso.rotation.set(P.lean, P.tyaw, P.troll);
    B.head.rotation.set(P.hx - P.lean * 0.6, P.hy, P.hz);
    for (let i = 0; i < 2; i++) {
      const n = i === 0 ? 'L' : 'R';
      B['sh' + n].rotation.set(P.sx[i], P.sy[i], P.sz[i]);
      B['fa' + n].rotation.set(P.el[i], 0, 0);
    }
    // legs (planar IK in the pelvis YZ plane)
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1, n = i === 0 ? 'L' : 'R', f = g.feet[i];
      let dz, dy, lift = 0;
      if (P.fo[i]) { dz = P.fo[i].x; dy = P.fo[i].y; }
      else {
        const fy = c.ank + f.y, fz = f.z + c.footZ + P.stance[i];
        dz = fz - P.pz; dy = fy - (P.py + c.hipDY);
        lift = f.planted ? 0 : Math.sin(f.swing * Math.PI) * 0.35;
      }
      const r = ik2(c.L1, c.L2, dz, dy, c.kneeFwd);
      B['th' + n].rotation.set(-r.a1, 0, s * 0.02 - P.px * 0.25 * s);
      B['sn' + n].rotation.x = -(r.a2 - r.a1);
      B['ft' + n].rotation.x = r.a2 - lift - P.footPitch[i];
    }
    this.after?.(dt, a, P, w, ph);
  }

  /** Default death: stagger, buckle, topple; head + an arm detach; embers/smoke. */
  onDie() {
    this.setupFall(this.cfg.fallD || 0.7);
    this.smoke = this.fx('smoke', 36);
    this.embers = this.fx('ember', 60);
    this.impacted = false;
    this.onDieExtra?.();
  }

  deathUpdate(dt, t, a) {
    const B = this.B, c = this.cfg;
    const k = 1 - Math.exp(-dt * 5);
    if (t < 1.4) B.pelvis.position.y += (c.hipY * 0.7 - B.pelvis.position.y) * k;
    B.torso.rotation.x += (0.5 - B.torso.rotation.x) * k;
    B.head.rotation.x += (0.45 - B.head.rotation.x) * k;
    for (const n of LR) {
      B['sh' + n].rotation.x += (0.3 - B['sh' + n].rotation.x) * k * 0.6;
      B['fa' + n].rotation.x += (-0.1 - B['fa' + n].rotation.x) * k;
      B['th' + n].rotation.x += ((c.kneeFwd ? -0.9 : 0.5) - B['th' + n].rotation.x) * k;
      B['sn' + n].rotation.x += ((c.kneeFwd ? 1.5 : -1.1) - B['sn' + n].rotation.x) * k;
    }
    this.deathGlow?.(t);
    const T0 = 0.4, T1 = 1.25;
    let ang = 0;
    if (t > T0) ang = t < T1 ? easeIn((t - T0) / (T1 - T0)) * 1.45 : 1.45 + Math.sin(Math.min(1, (t - T1) / 0.3) * Math.PI) * 0.08 * Math.exp(-(t - T1) * 3);
    const sink = t > 3.2 ? (t - 3.2) * 1.2 : 0;
    this.topple(this._fallAxis, ang, this._pivot, sink + (t > T0 ? Math.min(0.2, (t - T0) * 0.25) : 0));
    if (!this.impacted && t >= T1) {
      this.impacted = true;
      const fd = this._fallDir;
      this.onStep?.(3, true);
      this.wreck.add(B.head, _v.set(fd.x * 2.5 + (Math.random() - 0.5) * 2, 3.2, fd.z * 2.5 + (Math.random() - 0.5) * 2), _w.set(4, 2, 3), 0.2);
      this.wreck.add(B.faR, _v.set(fd.x * 1.5 - 1.2, 2.4, fd.z * 1.5), _w.set(1, 5, 2), 0.25);
      this.onImpact?.(fd);
      const p = this.localPos(B.torso, undefined, 0, 0.5, 0);
      this.embers.emit(p.x, Math.max(0.3, p.y), p.z, 40, { spread: 3, up: 4, life: 1.0, color: this.emberCol || [1, 0.55, 0.15] });
      this.smoke.emit(p.x, 0.5, p.z, 12, { spread: 1.1, up: 1.4, life: 2.2, color: [0.25, 0.24, 0.23], jitter: 1.1 });
    }
    if (this.impacted && t < 3.1 && Math.random() < dt * 9) {
      const p = this.localPos(B.torso, undefined, 0, 0.6, -0.2);
      this.smoke.emit(p.x, Math.max(0.4, p.y), p.z, 1, { spread: 0.3, up: 1.3, life: 1.9, color: [0.2, 0.19, 0.18], jitter: 0.4 });
      if (Math.random() < 0.4) this.embers.emit(p.x, Math.max(0.3, p.y), p.z, 3, { spread: 1, up: 2, life: 0.6, color: this.emberCol || [1, 0.55, 0.15] });
    }
    this.inst.setScorch(clamp((t - T1) * 0.5, 0, 0.55));
    if (sink) for (const it of this.wreck.items) if (it.rest || t > 3.5) it.obj.position.y -= dt * 1.2;
    if (t > this.deathDuration) this.deathDone = true;
  }
}

/** Eased attack envelope helper: {t, dur, pre} timer. Returns phase 0..1 or -1. */
export class Env {
  constructor(dur) { this.dur = dur; this.t = -1; }
  start() { this.t = 0; }
  tick(dt) { if (this.t < 0) return -1; this.t += dt; if (this.t > this.dur) { this.t = -1; return -1; } return this.t / this.dur; }
}

export { G, Parts, clamp, lerp, smooth, damp, easeIn, noise1, TAU };
