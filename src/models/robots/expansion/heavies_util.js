// Shared helpers for the "heavies" expansion family (ram, phalanx, kiln, goliath, breacher, ironclad).
//  * DropPlate: a detachable armour/shield plate with per-instance darkening, staged cracks and a physical drop
//    (falls into world space where the robot stood, settles flat, regrows when the shield regenerates).
//  * legIK: planted 2-bone leg solve on the heavyKit bone layout (thigh / shin / foot).
//  * crackGeo: zig-zag crack strips for plate damage stages.
//  * Treads: instanced tread links / road wheels around a sprocket-idler loop (after heavyTank.js).
import * as THREE from 'three';
import { G, Parts, ik2, clamp, smooth, rng, TAU } from '../heavyKit.js';
import { copySurface } from '../../materials.js';

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _a = new THREE.Vector3();
const _UP = new THREE.Vector3(0, 1, 0), _Z = new THREE.Vector3(0, 0, 1);

/** Zig-zag crack strips on a plate face (XY plane, facing +Z) added to Parts in `slot`. */
export function crackGeo(P, slot, seed, { w = 1, h = 1, z = 0, n = 3, len = 0.5, width = 0.02, origin = [0, 0], c = 0x101010, rot } = {}) {
  const R = rng(seed);
  for (let k = 0; k < n; k++) {
    let x = origin[0] + (R() - 0.5) * w * 0.3, y = origin[1] + (R() - 0.5) * h * 0.3;
    let ang = (k / n) * TAU + R() * 0.8;
    const segs = 3 + Math.floor(R() * 3), sl = len / segs;
    for (let i = 0; i < segs; i++) {
      ang += (R() - 0.5) * 1.1;
      const nx = clamp(x + Math.cos(ang) * sl, -w / 2 + 0.03, w / 2 - 0.03), ny = clamp(y + Math.sin(ang) * sl, -h / 2 + 0.03, h / 2 - 0.03);
      const mx = (x + nx) / 2, my = (y + ny) / 2, L = Math.hypot(nx - x, ny - y);
      if (L > 0.01) {
        const o = { p: [mx, my, z], r: [0, 0, Math.atan2(ny - y, nx - x)], c };
        if (rot) { // rotate the point around the plate frame
          const e = new THREE.Euler(...rot); const p = new THREE.Vector3(mx, my, z).applyEuler(e);
          const q = new THREE.Quaternion().setFromEuler(e).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(0, 0, Math.atan2(ny - y, nx - x))));
          const r = new THREE.Euler().setFromQuaternion(q);
          o.p = [p.x, p.y, p.z]; o.r = [r.x, r.y, r.z];
        }
        P.add(slot, G.box(L + width, width * (1 - i / segs * 0.5), width * 0.8, width * 0.3), o);
      }
      x = nx; y = ny;
    }
  }
}

/**
 * Detachable plate. `node` = the plate bone (all its meshes get a per-instance material so the plate can darken);
 * crack stage bones are children named `${node.name}_ck1..3`. thickness = half-height when lying flat.
 */
export class DropPlate {
  constructor(rig, node, { thickness = 0.1, darken = 0.55, flatFace = 1, kick = [0, 1.2, 1.4] } = {}) {
    this.rig = rig; this.node = node; this.thick = thickness; this.darken = darken; this.kick = kick; this.flatFace = flatFace;
    this.home = { parent: node.parent, p: node.position.clone(), q: node.quaternion.clone() };
    this.cracks = [1, 2, 3].map((i) => rig.B[node.name + '_ck' + i]).filter(Boolean);
    for (const c of this.cracks) c.visible = false;
    this.mats = []; const seen = new Map();
    node.traverse((o) => {
      if (!o.isMesh || !o.material?.userData?.slot) return;
      const slot = o.material.userData.slot;
      if (!['paint', 'metal', 'dark', 'hazard'].includes(slot)) return;
      let m = seen.get(o.material);
      if (!m) {
        m = o.material.clone();
        m.userData = { slot, inst: true, src: o.material };
        copySurface(o.material, m);
        m.userData.baseColor = o.material.userData.baseColor ? o.material.userData.baseColor.clone() : m.color.clone();
        seen.set(o.material, m);
        this.mats.push(m);
        rig.inst.mats.flash.push(m);
      }
      o.material = m;
    });
    this.state = 'held'; this.t = 0; this.hp = 1; this.regrow = 1;
    this.vel = new THREE.Vector3(); this.ang = new THREE.Vector3(); this.flatQ = new THREE.Quaternion(); this.startQ = new THREE.Quaternion();
    this.envDone = false;
  }
  get held() { return this.state === 'held'; }
  set(hp01) {
    this.hp = hp01;
    const stage = hp01 > 0.7 ? 0 : hp01 > 0.45 ? 1 : hp01 > 0.2 ? 2 : 3;
    for (let i = 0; i < this.cracks.length; i++) this.cracks[i].visible = stage > i;
    const k = 1 - (1 - hp01) * this.darken;
    for (const m of this.mats) m.color.copy(m.userData.baseColor).multiplyScalar(k);
    if (hp01 <= 0 && this.state === 'held') this.drop();
    else if (hp01 > 0.05 && this.state !== 'held') this.restore();
  }
  drop() {
    const rig = this.rig, P = this.node;
    if (rig.dying) return;
    rig.root.updateMatrixWorld(true);
    P.getWorldPosition(_v); P.getWorldQuaternion(_q);
    const host = rig.root.parent || rig.root;
    P.parent.remove(P); host.add(P);
    host.updateMatrixWorld(true);
    host.worldToLocal(P.position.copy(_v));
    host.getWorldQuaternion(_q2).invert(); P.quaternion.copy(_q2).multiply(_q);
    // kick forward/outward along the robot's facing (host space ≈ world)
    const ry = rig.root.rotation.y, [kx, ky, kz] = this.kick;
    this.vel.set(Math.sin(ry) * kz + Math.cos(ry) * kx + (Math.random() - 0.5) * 0.6, ky, Math.cos(ry) * kz - Math.sin(ry) * kx);
    this.ang.set(Math.cos(ry) * 2.2, (Math.random() - 0.5) * 1.5, -Math.sin(ry) * 2.2);
    this.groundY = host === rig.root ? 0 : rig.root.position.y;
    this.state = 'falling'; this.t = 0;
    rig.onPlateDrop?.();
  }
  restore() {
    const P = this.node;
    if (P.parent) P.parent.remove(P);
    this.home.parent.add(P);
    P.position.copy(this.home.p); P.quaternion.copy(this.home.q); P.scale.setScalar(0.01);
    P.visible = true;
    this.state = 'held'; this.regrow = 0;
  }
  update(dt) {
    // share the env map the kit assigns lazily to the instance materials
    if (!this.envDone) for (const m of this.mats) { const s = this.rig.inst.mats.bySlot[m.userData.slot]; if (s?.envMap) { m.envMap = s.envMap; m.envMapIntensity = s.envMapIntensity; m.needsUpdate = true; this.envDone = true; } }
    const P = this.node;
    if (this.state === 'held') {
      if (this.regrow < 1) { this.regrow = Math.min(1, this.regrow + dt * 2.2); P.scale.setScalar(Math.max(0.01, smooth(this.regrow))); }
      return;
    }
    this.t += dt;
    if (this.state === 'falling') {
      this.vel.y -= 9.8 * dt;
      P.position.addScaledVector(this.vel, dt);
      const l = this.ang.length();
      if (l > 1e-4) { _a.copy(this.ang).divideScalar(l); _q.setFromAxisAngle(_a, l * dt); P.quaternion.premultiply(_q); }
      if (P.position.y < this.groundY + this.thick + 0.25 || this.t > 2.5) {
        // settle flat: rotate so the plate normal points straight up/down
        _v.copy(_Z).applyQuaternion(P.quaternion);
        _q.setFromUnitVectors(_v, _a.copy(_UP).multiplyScalar(_v.y >= 0 ? 1 : -1));
        this.startQ.copy(P.quaternion); this.flatQ.copy(_q).multiply(P.quaternion);
        this.state = 'settle'; this.st = 0; this.sy = P.position.y; this.vel.multiplyScalar(0.3);
        this.rig.onPlateLand?.(P);
      }
    } else if (this.state === 'settle') {
      this.st += dt;
      const k = smooth(this.st / 0.35);
      P.quaternion.slerpQuaternions(this.startQ, this.flatQ, k);
      P.position.x += this.vel.x * dt * (1 - k); P.position.z += this.vel.z * dt * (1 - k);
      P.position.y = this.sy + (this.groundY + this.thick - this.sy) * k;
      if (k >= 1) this.state = 'down';
    }
    if (this.t > 5) { P.position.y -= dt * 0.35; if (this.t > 6.5) P.visible = false; }
  }
  /** On death while held: hand the plate to the wreck (stays with the corpse). */
  toWreck(vel, spin, r = 0.3) { if (this.state === 'held' && this.rig.wreck) this.rig.wreck.add(this.node, vel, spin, r, { bounce: 0.2, friction: 0.5 }); }
  dispose() {
    const P = this.node;
    if (P.parent && !this.rig.root.getObjectById(P.id)) P.parent.remove(P);
    for (const m of this.mats) m.dispose();
  }
}

/** Planted-foot IK for heavyKit bone sets th<n>/sn<n>/ft<n>; hip = position of the hip in the thigh's parent space. */
export function legIK(B, n, L1, L2, hipZ, hipY, footZ, footY, kneeFwd = true, footPitch = 0, roll = 0) {
  const r = ik2(L1, L2, footZ - hipZ, footY - hipY, kneeFwd);
  B['th' + n].rotation.set(-r.a1, 0, roll);
  B['sn' + n].rotation.x = -(r.a2 - r.a1);
  if (B['ft' + n]) B['ft' + n].rotation.x = r.a2 - footPitch;
  return r;
}

// ---------------------------------------------------------------- treads (instanced, after heavyTank.js)
const _m = new THREE.Matrix4(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _x = new THREE.Vector3(1, 0, 0);
export class Treads {
  /** cfg: {tx, cz, cy, r, nlink, wheelZ, wheelR, wheelY, linkGeo, wheelGeo, sprocketGeo, sprR} */
  constructor(parent, material, cfg) {
    Object.assign(this, cfg);
    this.perim = 4 * cfg.cz + TAU * cfg.r;
    this.links = new THREE.InstancedMesh(cfg.linkGeo, material, cfg.nlink * 2);
    this.wheels = new THREE.InstancedMesh(cfg.wheelGeo, material, cfg.wheelZ.length * 2);
    this.sprockets = new THREE.InstancedMesh(cfg.sprocketGeo, material, 4);
    for (const m of [this.links, this.wheels, this.sprockets]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; parent.add(m); }
    this.off = [0, 0]; this.lp = { z: 0, y: 0, a: 0 };
    this.update(0, 0, true);
  }
  _loop(u, out) {
    const { cz: CZ, cy: CY, r: R } = this, PER = this.perim;
    u = ((u % PER) + PER) % PER;
    const L = 2 * CZ, A = Math.PI * R;
    if (u < L) { out.z = CZ - u; out.y = CY - R; out.a = Math.PI; return out; }
    u -= L;
    if (u < A) { const f = u / R; out.z = -CZ - R * Math.sin(f); out.y = CY - R * Math.cos(f); out.a = Math.atan2(-Math.sin(f), -Math.cos(f)); return out; }
    u -= A;
    if (u < L) { out.z = -CZ + u; out.y = CY + R; out.a = 0; return out; }
    u -= L;
    const f = u / R; out.z = CZ + R * Math.sin(f); out.y = CY + R * Math.cos(f); out.a = Math.atan2(Math.sin(f), Math.cos(f));
    return out;
  }
  update(dl, dr, force) {
    if (!force && Math.abs(dl) + Math.abs(dr) < 1e-5) return;
    this.off[0] += dl; this.off[1] += dr;
    for (let side = 0; side < 2; side++) {
      const x = side === 0 ? this.tx : -this.tx, off = this.off[side];
      for (let i = 0; i < this.nlink; i++) {
        this._loop(off + (i * this.perim) / this.nlink, this.lp);
        _q.setFromAxisAngle(_x, this.lp.a);
        _m.compose(_p.set(x, this.lp.y, this.lp.z), _q, _s);
        this.links.setMatrixAt(side * this.nlink + i, _m);
      }
      for (let i = 0; i < this.wheelZ.length; i++) {
        _q.setFromAxisAngle(_x, off / this.wheelR);
        _m.compose(_p.set(x, this.wheelY, this.wheelZ[i]), _q, _s);
        this.wheels.setMatrixAt(side * this.wheelZ.length + i, _m);
      }
      for (let i = 0; i < 2; i++) {
        _q.setFromAxisAngle(_x, off / this.sprR);
        _m.compose(_p.set(x, this.cy, i ? this.cz : -this.cz), _q, _s);
        this.sprockets.setMatrixAt(side * 2 + i, _m);
      }
    }
    this.links.instanceMatrix.needsUpdate = true; this.wheels.instanceMatrix.needsUpdate = true; this.sprockets.instanceMatrix.needsUpdate = true;
  }
}

/** Bake a Parts recipe into one shared geometry (for instanced meshes). */
export function bakeGeo(fn) {
  const tmp = new THREE.Group(); const P = new Parts(2); fn(P); P.build(tmp);
  const g = tmp.children[0].geometry; g.userData.shared = true; return g;
}

/** Bend a geometry backwards: z -= k * x^2 (wraps a flat plate around the body). Returns g. */
export function bendZ(g, k) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - k * p.getX(i) * p.getX(i));
  g.computeVertexNormals();
  return g;
}
/** Bend a geometry around the Y axis in Y as well: z -= k * y^2. */
export function bendZY(g, k) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) - k * p.getY(i) * p.getY(i));
  g.computeVertexNormals();
  return g;
}
