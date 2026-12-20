// Base class for heavy/flying robot rigs (RobotRig contract, ARCHITECTURE.md "models/robots.js").
// Subclasses implement animate(dt, anim) and deathUpdate(dt, t) and set up bones in their constructor.
import * as THREE from 'three';
import { ENEMIES } from '../../data/enemies.js';
import { instantiate, Particles, Wreck, toLocalDir, clamp, damp } from './heavyKit.js';

const _v = new THREE.Vector3(), _q = new THREE.Quaternion(), _p = new THREE.Vector3();

export class HeavyRig {
  constructor(typeId, buildTemplate) {
    const def = ENEMIES[typeId];
    this.def = def;
    this.typeId = typeId;
    this.inst = instantiate('heavy:' + typeId, buildTemplate);
    this.B = this.inst.B;
    this.root = new THREE.Group();
    this.root.name = typeId;
    // `body` = everything; deaths rotate it about a ground pivot.
    this.body = this.inst.root;
    this.root.add(this.body);
    this.radius = def.radius;
    this.height = def.height;
    this.hitboxes = [];
    this.muzzles = [];
    this.eyes = null;
    this.deathDone = false;
    this.dying = false;
    this.deathT = 0;
    this.flash = 0;
    this.flinchT = -1; this.flinchDir = new THREE.Vector3(0, 0, -1);
    this.time = 0;
    this.windT = 0; this.windP = 0;
    this._fx = [];
    this.wreck = null;
    this.onStep = null; // optional callback(footIndex, heavy:boolean) — EnemyManager may hook audio/shake
    this._fallAxis = new THREE.Vector3(1, 0, 0);
    this._pivot = new THREE.Vector3();
    this._impulse = new THREE.Vector3(0, 0, -1);
  }

  update(dt, a) {
    dt = Math.min(dt, 0.1);
    this.time += dt;
    if (this.dying) {
      this.deathT += dt;
      this.deathUpdate(dt, this.deathT, a);
      if (this.wreck) this.wreck.update(dt);
      for (const p of this._fx) p.update(dt);
      this.flash = Math.max(0, this.flash - dt * 4);
      this.inst.setFlash(this.flash);
      return;
    }
    this.flash = Math.max(this.flash - dt * 6, a.hitFlash || 0);
    this.inst.setFlash(this.flash);
    if (this.flinchT >= 0) { this.flinchT += dt; if (this.flinchT > 0.4) this.flinchT = -1; }
    // windup progress: anim.attackT when provided, else own timer (viewer / puppets)
    if (a.state === 'windup') { this.windT += dt; this.windP = clamp(Math.max(a.attackT || 0, this.windT / (this.def.attack.windup || 1)), 0, 1); }
    else { this.windT = 0; this.windP = 0; }
    this.animate(dt, a);
    for (const p of this._fx) p.update(dt);
  }

  /** 0..1..0 flinch envelope. */
  flinchAmt() { if (this.flinchT < 0) return 0; const t = this.flinchT / 0.4; return Math.sin(Math.min(1, t * 2.2) * Math.PI) * (1 - t * 0.6); }

  attack() { this.onAttack?.(); }
  flinch(dirLocal) { this.flinchT = 0; if (dirLocal) this.flinchDir.copy(dirLocal); }

  die(impulseDir) {
    if (this.dying) return this.deathDuration;
    this.dying = true; this.deathT = 0;
    toLocalDir(this.root, impulseDir, this._impulse);
    this.root.updateMatrixWorld(true);
    this.groundY = -this.root.position.y; // flyers die at hover height; ground is below
    this.wreck = new Wreck(this.root, this.groundY);
    this.onDie?.();
    return this.deathDuration;
  }

  /** Particles system (lazily created, disposed with the rig). */
  fx(kind, count) {
    const p = new Particles(this.root, count, kind);
    this._fx.push(p);
    return p;
  }

  /** Root-local position of an object (or of a local offset inside it). */
  localPos(obj, out = _p, x = 0, y = 0, z = 0) {
    this.root.updateMatrixWorld(true);
    out.set(x, y, z); obj.localToWorld(out); this.root.worldToLocal(out);
    return out;
  }

  /** Rotate `body` by `angle` about a horizontal axis through a ground pivot (root space). */
  topple(axis, angle, pivot, drop = 0) {
    _q.setFromAxisAngle(axis, angle);
    this.body.quaternion.copy(_q);
    _v.copy(pivot).applyQuaternion(_q);
    this.body.position.copy(pivot).sub(_v);
    this.body.position.y -= drop;
  }

  /** Prepare a fall away from the impulse direction (or toward `dir`), pivot at distance d. */
  setupFall(d, dir = this._impulse) {
    _v.copy(dir).setY(0).normalize();
    if (_v.lengthSq() < 0.5) _v.set(0, 0, -1);
    this._fallDir = _v.clone();
    this._fallAxis.set(_v.z, 0, -_v.x); // up x dir
    this._pivot.copy(_v).multiplyScalar(d);
  }

  dispose() {
    this.inst.dispose();
    for (const p of this._fx) p.dispose();
    this._fx.length = 0;
    this.root.traverse((o) => { if (o.isInstancedMesh) o.dispose(); if (o.userData.ownGeom) o.geometry.dispose(); if (o.userData.ownMat) o.material.dispose(); });
  }
}

export { clamp, damp };
