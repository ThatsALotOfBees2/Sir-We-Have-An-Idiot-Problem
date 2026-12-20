// Shared biped base for the expansion infantry family (vanguard, torch, saboteur, blinker, hacker, marksman, wraith).
// heavyKit geometry (merged per bone per slot, one template per type) + HeavyRig plumbing, plus:
//  * a standard humanoid skeleton (pelvis/torso/head + 2-segment arms and legs + feet, optional torso-mounted gun),
//  * gait-driven planar leg IK (feet planted, no sliding), analytic 3D arm IK onto weapon grips,
//  * burst recoil scheduling, muzzle flash, generic physical death (buckle, topple, parts break off, sparks/smoke),
//  * optional optical cloak for heavyKit materials (per-instance uniform injected after the surface layer).
import * as THREE from 'three';
import { G, Parts, bone, Gait, ik2, clamp, lerp, smooth, damp, easeIn, noise1, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { hb } from '../heavyKit.js';

export { clamp, lerp, smooth, damp, easeIn, noise1, TAU };

/** Parts that folds paint/metal/dark into ONE slot (one draw call per bone; vertex colours keep the variety). */
export class Parts1 extends Parts {
  constructor(uv = 1.3, force = 'paint') { super(uv); this.force = force; }
  add(slot, geom, o) { if (slot === 'paint' || slot === 'metal' || slot === 'dark') slot = this.force; return super.add(slot, geom, o); }
}

/** Standard skeleton. D: {hipY, torsoY, neck:[x,y,z], eye:[x,y,z], sh:[x,y,z], UA, hipW, hipDY, L1, gun?:[x,y,z]} */
export function skeleton(D) {
  const root = new THREE.Group();
  const S = { root };
  S.pelvis = bone('pelvis', root, [0, D.hipY, 0]);
  S.torso = bone('torso', S.pelvis, [0, D.torsoY, 0]);
  S.head = bone('head', S.torso, D.neck);
  S.eye = bone('eye', S.head, D.eye);
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    S['sh' + n] = bone('sh' + n, S.torso, [s * D.sh[0], D.sh[1], D.sh[2]]);
    S['fa' + n] = bone('fa' + n, S['sh' + n], [0, -D.UA, 0]);
    S['th' + n] = bone('th' + n, S.pelvis, [s * D.hipW, D.hipDY, 0]);
    S['sn' + n] = bone('sn' + n, S['th' + n], [0, -D.L1, 0]);
    S['ft' + n] = bone('ft' + n, S['sn' + n], [0, -D.L2, 0]);
  }
  if (D.gun) S.gun = bone('gun', S.torso, D.gun);
  return S;
}

// ---------------------------------------------------------------- arm IK (in the shoulder's parent space)
const _d = new THREE.Vector3(), _n = new THREE.Vector3(), _u = new THREE.Vector3(), _el = new THREE.Vector3(), _f = new THREE.Vector3();
const _y = new THREE.Vector3(), _z = new THREE.Vector3(), _m4 = new THREE.Matrix4(), _qi = new THREE.Quaternion();
const DOWN = new THREE.Vector3(0, -1, 0);
/** Points the upper arm (sh, hangs along -Y, length L1) and forearm (fa, length L2) so the hand reaches `target`; elbow bends toward `pole`. */
export function armIK(sh, fa, target, L1, L2, pole) {
  _d.subVectors(target, sh.position);
  let D = _d.length(); _d.divideScalar(D || 1);
  D = clamp(D, Math.abs(L1 - L2) + 1e-3, L1 + L2 - 1e-3);
  const A = Math.acos(clamp((L1 * L1 + D * D - L2 * L2) / (2 * L1 * D), -1, 1));
  _n.crossVectors(_d, pole); if (_n.lengthSq() < 1e-6) _n.set(1, 0, 0); _n.normalize();
  _u.copy(_d).applyAxisAngle(_n, A);
  _el.copy(sh.position).addScaledVector(_u, L1);
  _f.subVectors(target, _el).normalize();
  _y.copy(_u).negate(); _z.crossVectors(_n, _y);
  _m4.makeBasis(_n, _y, _z); sh.quaternion.setFromRotationMatrix(_m4);
  _qi.copy(sh.quaternion).invert(); _f.applyQuaternion(_qi);
  fa.quaternion.setFromUnitVectors(DOWN, _f);
}

// ---------------------------------------------------------------- optical cloak for heavyKit materials
const CLOAK_FRAG = `
#ifdef WCLOAK
if (uCloak > 0.001) {
  vec3 cvd = normalize(vViewPosition);
  float cfr = 1.0 - clamp(abs(dot(normalize(vNormal), cvd)), 0.0, 1.0);
  float csh = 0.5 + 0.5 * sin(vViewPosition.y * 26.0 + vViewPosition.x * 9.0 + uCloakTime * 7.0);
  float cbd = step(0.92, fract(vViewPosition.y * 3.0 - uCloakTime * 0.9));
  vec3 crim = vec3(0.45, 0.75, 1.0) * (pow(cfr, 2.0) * (0.35 + 0.65 * csh) + cbd * 0.25);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, crim, uCloak);
  gl_FragColor.a = mix(gl_FragColor.a, 0.015 + 0.2 * pow(cfr, 2.5) * (0.4 + 0.6 * csh) + cbd * 0.05, uCloak);
}
#endif
`;
/** Patches every per-instance standard material of `inst` with a cloak uniform. Returns controller. */
export function makeCloak(inst, root) {
  const mats = [];
  for (const slot in inst.mats.bySlot) {
    const m = inst.mats.bySlot[slot];
    const u = { uCloak: { value: 0 }, uCloakTime: { value: 0 } };
    if (m.isMeshStandardMaterial) {
      const prev = m.onBeforeCompile, prevKey = m.customProgramCacheKey;
      const hasKey = Object.prototype.hasOwnProperty.call(m, 'customProgramCacheKey');
      m.onBeforeCompile = function (sh, r) {
        if (prev && prev !== THREE.Material.prototype.onBeforeCompile) prev.call(this, sh, r);
        Object.assign(sh.uniforms, u);
        sh.fragmentShader = sh.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uCloak; uniform float uCloakTime;')
          .replace('#include <dithering_fragment>', '#include <dithering_fragment>\n' + CLOAK_FRAG);
      };
      m.defines = { ...(m.defines || {}), WCLOAK: '' };
      const base = hasKey ? prevKey.call(m) : '';
      m.customProgramCacheKey = () => base + '|wcloak';
      m.needsUpdate = true;
    }
    mats.push({ m, u, std: !!m.isMeshStandardMaterial });
  }
  const meshes = [];
  root.traverse((o) => { if (o.isMesh) meshes.push(o); });
  let on = false;
  return {
    set(k, t) {
      const want = k > 0.02;
      for (const e of mats) {
        e.u.uCloak.value = k; e.u.uCloakTime.value = t;
        if (!e.std) { e.m.opacity = 1 - k * 0.97; }
        if (want !== on) { e.m.transparent = want; e.m.depthWrite = !want; e.m.needsUpdate = true; }
      }
      if (want !== on) { on = want; for (const o of meshes) o.castShadow = !want && !o.material.userData.slot?.startsWith('g_'); }
    },
  };
}

// ---------------------------------------------------------------- base rig
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
function armState() { return { ik: false, t: new THREE.Vector3(), pole: new THREE.Vector3(0, -1, -0.3), sx: 0, sy: 0, sz: 0, el: 0 }; }

/**
 * D (dimensions): hipY, hipDY, hipW, L1, L2, ank, UA, FA, sh, torsoY, stride, strideK, maxStride, duty, lift, lean, runLean,
 *   gripR/gripL ([x,y,z] in gun space), gun ([x,y,z] in torso), poleR/poleL, fallD
 */
export class Biped extends HeavyRig {
  constructor(id, build, D) {
    super(id, build);
    this.D = D;
    this.gait = new Gait({ stride: D.stride, strideK: D.strideK ?? 0.25, maxStride: D.maxStride ?? 2, duty: D.duty ?? 0.6, lift: D.lift ?? 0.18, offsets: [0, 0.5] });
    this.P = {
      crouch: 0, px: 0, pz: 0, roll: 0, pYaw: 0, lean: 0, yaw: 0, troll: 0, headX: 0, headY: 0, headZ: 0,
      fz: [0, 0], fy: [0, 0], fp: [0, 0], splay: [0, 0],
      L: armState(), R: armState(),
      gx: 0, gy: 0, gz: 0, gp: 0, gyaw: 0, groll: 0,
    };
    this.fireT = -1; this.nextShot = 0; this.kick = 0; this.windW = 0; this.stunW = 0; this.jit = 0;
    this.deathDuration = 4.2;
    this.gunBase = D.gun ? new THREE.Vector3(...D.gun) : null;
    this.gripR = D.gripR ? new THREE.Vector3(...D.gripR) : null;
    this.gripL = D.gripL ? new THREE.Vector3(...D.gripL) : null;
  }

  /** Standard limb spheres (two per leg segment, one per arm segment, feet). o: radii {leg, shin, foot, arm, fore} */
  addLimbHB(o = {}) {
    const B = this.B, D = this.D;
    for (const n of ['L', 'R']) {
      for (const k of [0.3, 0.72]) {
        this.hitboxes.push(hb(B['th' + n], 0, -D.L1 * k, 0.01, o.leg ?? 0.11, 'limb'));
        this.hitboxes.push(hb(B['sn' + n], 0, -D.L2 * k, 0, o.shin ?? 0.1, 'limb'));
      }
      this.hitboxes.push(hb(B['ft' + n], 0, -D.ank + 0.05, 0.06, o.foot ?? 0.11, 'limb'));
      this.hitboxes.push(hb(B['sh' + n], 0, -D.UA * 0.5, 0, o.arm ?? 0.1, 'limb'));
      for (const k of [0.35, 0.8]) this.hitboxes.push(hb(B['fa' + n], 0, -D.FA * k, 0, o.fore ?? 0.09, 'limb'));
    }
  }
  /** Spheres along a bone's +Z (guns, lances). */
  addLineHB(node, z0, z1, r, y = 0, part = 'limb') {
    const n = Math.max(1, Math.ceil((z1 - z0) / (r * 1.5)));
    for (let i = 0; i <= n; i++) this.hitboxes.push(hb(node, 0, y, z0 + (z1 - z0) * (i / n), r, part));
  }

  /** Start a recoil burst schedule (def.attack.burst shots, burstGap apart). */
  startBurst() { this.fireT = 0; this.nextShot = 0; }
  _burst(dt) {
    if (this.fireT >= 0) {
      const at = this.def.attack, n = at.burst || 1, gap = at.burstGap || 0.1;
      while (this.nextShot < n && this.fireT >= this.nextShot * gap) { this.kick = 1; this.nextShot++; this.onShot?.(this.nextShot); }
      this.fireT += dt;
      if (this.nextShot >= n && this.fireT > n * gap + 0.6) this.fireT = -1;
    }
    this.kick = Math.max(0, this.kick - dt * 7);
    return this.kick;
  }

  /** Torso-space point of a gun-space offset (gun is a child of torso). */
  gunPoint(off, out) { return out.copy(off).applyQuaternion(this.B.gun.quaternion).add(this.B.gun.position); }

  animate(dt, a) {
    const B = this.B, D = this.D, g = this.gait, P = this.P, t = this.time;
    const rooted = this.rooted?.(a) || false;
    const moving = a.moving && a.state !== 'windup' && !rooted;
    g.update(dt, moving ? a.speed || 0 : 0);
    for (let i = 0; i < 2; i++) if (g.feet[i].landed) this.onStep?.(i, false);
    const w = g.w, ph = g.p * TAU;
    this.windW = damp(this.windW, a.state === 'windup' ? smooth(this.windP) : 0, 12, dt);
    this.stunW = damp(this.stunW, a.stunned || a.state === 'stunned' ? 1 : 0, 8, dt);
    const stun = this.stunW;
    this.jit = stun > 0.05 ? noise1(t * 21) * stun : 0;
    const fl = this.flinchAmt(), fd = this.flinchDir;
    const breathe = Math.sin(t * 1.9) * 0.02;
    const run = clamp((a.speed || 0) / (this.def.speed || 3), 0, 1.6) * w;
    // defaults
    const bob = (D.bob ?? 0.05) * w * (0.5 + 0.5 * Math.cos(2 * ph - 0.6));
    P.crouch = bob + fl * 0.04 + stun * 0.06; P.px = (D.sway ?? 0.04) * w * Math.sin(ph); P.pz = 0;
    P.roll = -0.04 * w * Math.sin(ph); P.pYaw = 0.07 * w * Math.sin(ph);
    const aimY = clamp(a.aimYaw || 0, -1.2, 1.2), aimP = clamp(a.aimPitch || 0, -0.7, 0.7);
    P.lean = (D.lean ?? 0.06) + (D.runLean ?? 0.12) * run + breathe - fl * 0.25 + this.jit * 0.12;
    if (fd.z > 0.3) P.lean += fl * 0.45; // hit from behind: pitched forward
    P.yaw = aimY * 0.45 - P.pYaw * 1.4; P.troll = fl * 0.2 * clamp(fd.x, -1, 1) + this.jit * 0.08;
    P.headX = aimP * 0.5; P.headY = aimY * 0.4 + Math.sin(t * 0.55) * 0.3 * (1 - w) * (1 - this.windW) * (D.scan ?? 1); P.headZ = this.jit * 0.3;
    for (let i = 0; i < 2; i++) { P.fz[i] = D.footZ ?? 0.02; P.fy[i] = 0; P.fp[i] = 0; P.splay[i] = 0; }
    P.gx = 0; P.gy = 0; P.gz = 0; P.gp = 0; P.gyaw = aimY - P.yaw; P.groll = 0;
    // arm defaults: swing opposite to same-side leg
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1, A = i === 0 ? P.L : P.R;
      A.ik = false;
      A.sx = -0.12 + Math.sin(ph + (i === 0 ? Math.PI : 0)) * (D.armSwing ?? 0.5) * w + breathe;
      A.sy = 0; A.sz = s * 0.1; A.el = -0.25 - 0.35 * w;
    }
    this.pose(dt, a, P, w, ph, run);
    // stun jitter on top
    if (stun > 0.05) { P.L.sx += noise1(t * 17) * 0.3 * stun; P.R.sx += noise1(t * 19 + 3) * 0.3 * stun; P.L.el += noise1(t * 13) * 0.4 * stun; }

    // ---- apply body
    B.pelvis.position.set(P.px, D.hipY - P.crouch, P.pz);
    B.pelvis.rotation.set(0, P.pYaw, P.roll);
    B.torso.rotation.set(P.lean, P.yaw, P.troll + 0.03 * w * Math.sin(ph));
    B.head.rotation.set(P.headX - P.lean * (D.headCounter ?? 0.7), P.headY, P.headZ);
    if (B.gun) {
      B.gun.position.set(this.gunBase.x + P.gx, this.gunBase.y + P.gy, this.gunBase.z + P.gz);
      B.gun.rotation.set(-P.lean - aimP + P.gp, P.gyaw, P.groll);
    }
    // ---- arms
    for (const n of ['L', 'R']) {
      const A = P[n];
      if (A.ik) armIK(B['sh' + n], B['fa' + n], A.t, D.UA, D.FA, A.pole);
      else { B['sh' + n].rotation.set(A.sx, A.sy, A.sz); B['fa' + n].rotation.set(A.el, 0, 0); }
    }
    // ---- legs (planar IK in the pelvis frame)
    const py = B.pelvis.position.y, pz = B.pelvis.position.z, px = B.pelvis.position.x;
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1, n = i === 0 ? 'L' : 'R', f = g.feet[i];
      const fy = D.ank + f.y + P.fy[i], fz = f.z + P.fz[i];
      const r = ik2(D.L1, D.L2, fz - pz, fy - (py + D.hipDY), true);
      B['th' + n].rotation.set(-r.a1, 0, s * (D.splay ?? 0.03) + P.splay[i] - px * 0.3 * s);
      B['sn' + n].rotation.x = -(r.a2 - r.a1);
      B['ft' + n].rotation.x = r.a2 - (f.planted ? 0 : Math.sin(f.swing * Math.PI) * 0.4) + P.fp[i];
    }
    this.post?.(dt, a, P, w);
  }

  // ---------------------------------------------------------------- death
  onDie() {
    this.setupFall(this.D.fallD ?? 0.3);
    this.smoke = this.fx('smoke', 24);
    this.sparks = this.fx('spark', 40);
    this.impacted = false;
    this.fallAng = this.D.fallAng ?? 1.42;
    this.dieExtra?.();
  }

  deathUpdate(dt, t) {
    const B = this.B, D = this.D;
    const k = 1 - Math.exp(-dt * 6);
    const T0 = this.D.T0 ?? 0.3, T1 = this.D.T1 ?? 1.0;
    B.pelvis.position.y += (D.hipY * 0.8 - B.pelvis.position.y) * k * (t < T1 ? 1 : 0);
    B.torso.rotation.x += (0.35 - B.torso.rotation.x) * k;
    B.torso.rotation.y += (0 - B.torso.rotation.y) * k;
    B.head.rotation.x += (0.6 - B.head.rotation.x) * k;
    for (const n of ['L', 'R']) {
      const sh = B['sh' + n];
      _q.setFromEuler(_e.set(-0.05, 0, (n === 'L' ? 1 : -1) * 1.25));
      sh.quaternion.slerp(_q, k);
      _q.setFromEuler(_e.set(-0.5, 0, 0)); B['fa' + n].quaternion.slerp(_q, k);
      B['th' + n].rotation.x += (-0.7 - B['th' + n].rotation.x) * k;
      B['sn' + n].rotation.x += (1.1 - B['sn' + n].rotation.x) * k;
    }
    // optics stutter then die
    const eyeK = t < 0.7 ? (Math.random() < 0.5 ? 0.15 : 1.3) : Math.max(0, 1 - (t - 0.7) * 0.9);
    this.inst.setGlow(eyeK);
    if (B.gun && !this.gunDropped && t >= T0 * 0.6) {
      // the weapon slips out of the hands before the body rotates, so it lands flat
      this.gunDropped = true;
      const fd = this._fallDir;
      this.wreck.add(B.gun, _v.set(-fd.z * 0.8 + (Math.random() - 0.5) * 0.6, 0.8, fd.x * 0.8 + 0.6), _w.set(0, (Math.random() - 0.5) * 6, 0), 0.05, { bounce: 0.2 });
    }
    let ang = 0;
    if (t > T0) ang = t < T1 ? easeIn((t - T0) / (T1 - T0)) * this.fallAng : this.fallAng + Math.sin(Math.min(1, (t - T1) / 0.3) * Math.PI) * 0.07 * Math.exp(-(t - T1) * 3);
    const sink = t > 3.2 ? (t - 3.2) * 0.9 : 0;
    this.topple(this._fallAxis, ang, this._pivot, sink + (t > T0 ? Math.min(D.fallDrop ?? 0.03, (t - T0) * 0.2) : 0) - (t > T0 ? (D.lift0 ?? 0) * smooth((t - T0) / (T1 - T0)) : 0));
    if (!this.impacted && t >= T1) {
      this.impacted = true;
      const fd = this._fallDir;
      this.onStep?.(3, false);
      this.wreck.add(B.head, _v.set(fd.x * 2 + (Math.random() - 0.5) * 1.5, 2.6, fd.z * 2 + (Math.random() - 0.5) * 1.5), _w.set(5, 2, 3), 0.14);
      const p = this.localPos(B.torso, undefined, 0, 0.3, 0);
      this.sparks.emit(p.x, Math.max(0.3, p.y), p.z, 30, { spread: 2.5, up: 3, life: 0.7, color: [1, 0.7, 0.3] });
      this.smoke.emit(p.x, 0.4, p.z, 8, { spread: 0.8, up: 1.2, life: 2, color: [0.22, 0.21, 0.2], jitter: 0.6 });
      this.onImpact?.(fd);
    }
    if (this.impacted && t < 3 && Math.random() < dt * 6) {
      const p = this.localPos(B.torso, undefined, 0, 0.3, 0);
      this.smoke.emit(p.x, Math.max(0.3, p.y), p.z, 1, { spread: 0.2, up: 1.1, life: 1.8, color: [0.2, 0.19, 0.18], jitter: 0.3 });
      if (Math.random() < 0.5) this.sparks.emit(p.x, Math.max(0.3, p.y), p.z, 4, { spread: 1.2, up: 2, life: 0.4 });
    }
    this.deathExtra?.(dt, t);
    this.inst.setScorch(clamp((t - T1) * 0.5, 0, 0.45));
    if (sink) for (const it of this.wreck.items) if (it.rest || t > 3.4) it.obj.position.y -= dt * 0.9;
    if (t > this.deathDuration) this.deathDone = true;
  }
}

/** Both hands on the gun's grips (torso-space IK). */
export function holdGun(rig, P, poleR, poleL) {
  P.R.ik = true; rig.gunPoint(rig.gripR, P.R.t); P.R.pole.copy(poleR);
  if (rig.gripL) { P.L.ik = true; rig.gunPoint(rig.gripL, P.L.t); P.L.pole.copy(poleL); }
}
/** Muzzle-flash star (g_hot), hidden until a shot. */
export function flashBone(parent, p, size = 1) {
  const f = bone('flash', parent, p);
  const P = new Parts();
  P.add('g_hot', G.cone(0.05 * size, 0.28 * size, 8), { p: [0, 0, 0.14 * size], r: [(Math.PI / 2), 0, 0] });
  for (let i = 0; i < 3; i++) P.add('g_hot', G.box(0.012 * size, 0.2 * size, 0.012 * size, 0.004), { p: [0, 0, 0.03], r: [0, 0, (i / 3) * Math.PI] });
  P.build(f);
  for (const m of f.children) m.visible = false;
  return f;
}

