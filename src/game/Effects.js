// Visual effects. Contract: ARCHITECTURE.md "game/Effects.js".
//
// Everything is pooled and allocation-free per call:
//  * fx/ParticlePool.js  GPU particles (3 pools = 3 draw calls): ground decals,
//                        alpha smoke, additive glow. Motion/colour evaluated in
//                        the vertex shader; the CPU writes each particle once.
//  * fx/Chunks.js        CPU rigid debris chunks + brass casings (InstancedMesh)
//  * fx/LightPool.js     fixed set of point lights with priority stealing
//  * fx/CameraShake.js   smooth trauma/noise shake -> cameraShakeOffset
//  * fx/DamageNumbers.js pooled DOM numbers with pop/merge
// Persistent emitters (napalm areas, flickering lightning) are small CPU
// records that re-emit particles each frame.
//
// NOTE (co-op): NetFx wraps the public methods explosion/beam/tracer/
// muzzleFlash/fire/smoke on the host to replicate them. Internally this file
// therefore only calls private helpers (_smokePuffs, _bolt, ...) so a nested
// effect is never replicated twice.
import * as THREE from 'three';
import { ParticlePool, ParticleSpec, MODE, RAMP } from './fx/ParticlePool.js';
import { CELL } from './fx/textures.js';
import { Chunks } from './fx/Chunks.js';
import { LightPool } from './fx/LightPool.js';
import { CameraShake } from './fx/CameraShake.js';
import { DamageNumbers } from './fx/DamageNumbers.js';

const S = new ParticleSpec();
const _col = new THREE.Color(), _col2 = new THREE.Color(), _ecol = new THREE.Color(), _white = new THREE.Color(1, 1, 1);
const _hsl = { h: 0, s: 0, l: 0 };
const _d = new THREE.Vector3(), _n = new THREE.Vector3(), _r = new THREE.Vector3();
const _u = new THREE.Vector3(), _w = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Vector3();
const _UP = new THREE.Vector3(0, 1, 0);
const BOLT_MAX = 65;
const _bolt = new Float32Array(BOLT_MAX * 3);
const _branch = new Float32Array(17 * 3);

const rnd = (a, b) => a + Math.random() * (b - a);
const TAU = Math.PI * 2;

/** random unit vector into out */
function randUnit(out) {
  const z = Math.random() * 2 - 1, a = Math.random() * TAU, s = Math.sqrt(1 - z * z);
  return out.set(Math.cos(a) * s, z, Math.sin(a) * s);
}
/** orthonormal basis (u, w) perpendicular to unit d */
function basis(d, u, w) {
  if (Math.abs(d.y) < 0.95) u.crossVectors(d, _UP).normalize(); else u.set(1, 0, 0).cross(d).normalize();
  w.crossVectors(u, d).normalize();
}

const DENSITY = { low: 0.5, medium: 0.8, high: 1 };

// constant option sets (hot paths stay allocation-free)
const SPK = {
  def: {},
  muzzle: { life: 0.35 },
  bolt: { gravity: 8, size: 0.022, life: 0.3 },
  laser: { gravity: 12, life: 0.4 },
  energy: { gravity: 3, drag: 4, size: 0.022, life: 0.35 },
  metal: { life: 0.4, size: 0.035, trail: 0.05 },
  generic: { life: 0.5 },
  blast: { life: 0.9, size: 0.035, trail: 0.05, drag: 1.3, gravity: 14, delay: 0.05 },
};
const NOOPT = {};
const DEC = { molten: { fadeOut: 0.7, grow0: 0.5 }, mark: { fadeOut: 0.4 } };
const MUZZLE_PUFF = { scale: 0.35, life: 0.9, alpha: 0.2, speed: 0.8, rise: 0.4, c0: new THREE.Color().setRGB(0.5, 0.49, 0.47), fadeIn: 0.05 };
const IMPACT_PUFF = { scale: 0.35, life: 0.6, alpha: 0.28, speed: 0.5, rise: 0.4, c0: new THREE.Color().setRGB(0.4, 0.39, 0.38), fadeIn: 0.05, floor: 0 };
const LIGHTS = { low: 4, medium: 6, high: 8 };

export class Effects {
  constructor(ctx) {
    this.ctx = ctx;
    this.group = new THREE.Group();
    this.group.name = 'effects';
    ctx.scene.add(this.group);
    const qn = ctx.settings?.quality || 'high';
    this.density = DENSITY[qn] ?? 1;

    this.decals = new ParticlePool(512, { renderOrder: 4, decal: true, name: 'fxDecals' });
    this.smokePool = new ParticlePool(qn === 'low' ? 2048 : 4096, { renderOrder: 8, name: 'fxSmoke' });
    this.glow = new ParticlePool(qn === 'low' ? 4096 : 8192, { renderOrder: 12, name: 'fxGlow' });
    this.pools = [this.decals, this.smokePool, this.glow];
    for (const p of this.pools) this.group.add(p.mesh);

    this.chunks = new Chunks(this.group, { debrisCap: 96, casingCap: 48 });
    this._onTrail = (x, y, z, flags, k) => this._debrisTrail(x, y, z, flags, k);

    this.lightPool = new LightPool(this.group, LIGHTS[qn] ?? 6);
    this.lights = this.lightPool.lights;           // (legacy field)

    this.cameraShakeOffset = { x: 0, y: 0, roll: 0 };
    this.shaker = new CameraShake(this.cameraShakeOffset);

    this.numbers = new DamageNumbers(ctx);

    this.fires = [];          // napalm areas
    this.bolts = [];          // active flickering lightning
    this.boltFree = [];
    this.time = 0;
  }

  // ------------------------------------------------------------------ helpers
  _ground(x, z) {
    const w = this.ctx.world;
    if (!w?.groundHeight) return 0;
    const h = w.groundHeight(x, z);
    return Number.isFinite(h) ? h : 0;
  }
  _camDist(p) { return this.ctx.camera.position.distanceTo(p); }
  _isFiery(c) {
    c.getHSL(_hsl);
    return _hsl.s < 0.15 || _hsl.h < 0.14 || _hsl.h > 0.95;
  }
  _n(count) { return Math.max(1, Math.round(count * this.density)); }

  /** hot stretched sparks. dir = preferred direction (unit) or null for sphere, spread 0..1+ */
  _sparks(pos, dir, spread, count, col, speedMin, speedMax, o = SPK.def, floorY = NaN) {
    const floor = Number.isNaN(floorY) ? this._ground(pos.x, pos.z) : floorY;
    const size = o.size ?? 0.028, grav = o.gravity ?? 16, life = o.life ?? 0.45, inten = o.intensity ?? 5;
    for (let i = 0; i < count; i++) {
      randUnit(_r);
      if (dir) { _r.multiplyScalar(spread).add(dir).normalize(); }
      const sp = rnd(speedMin, speedMax);
      S.reset().pos(pos);
      S.vel(_r.x * sp, _r.y * sp, _r.z * sp);
      S.life = life * rnd(0.55, 1.25); S.drag = o.drag ?? 2.2; S.gravity = grav; S.floor = floor + 0.02;
      S.mode = MODE.STREAK; S.trail = o.trail ?? 0.04; S.cell = CELL.STREAK;
      S.size0 = size * rnd(0.7, 1.3); S.size1 = S.size0 * 0.6;
      S.ramp = RAMP.HOTCORE;
      S.c0(col, inten, 1); S.r1 = 0.8; S.a1 = 0.0; S.fadeOut = 0.3;
      S.delay = o.delay ? rnd(0, o.delay) : 0;
      this.glow.emit(S);
    }
  }
  _flash(pos, col, size, life, inten = 4, cell = CELL.GLOW, rot = 0, floor = -1e5) {
    S.reset().pos(pos);
    S.floor = floor;
    S.life = life; S.size0 = size; S.size1 = size * 1.15; S.cell = cell; S.rot = rot;
    S.c0(col, inten, 1); S.c1(col, inten * 0.6, 0);
    this.glow.emit(S);
  }
  _smokePuffs(pos, n, o) {
    const sc = o.scale ?? 1;
    const floor = o.floor ?? this._ground(pos.x, pos.z);
    for (let i = 0; i < n; i++) {
      randUnit(_r); _r.y = Math.abs(_r.y) * 0.5;
      S.reset();
      S.x = pos.x + _r.x * sc * (o.spread ?? 0.5); S.y = pos.y + _r.y * sc * 0.3; S.z = pos.z + _r.z * sc * (o.spread ?? 0.5);
      const sp = sc * rnd(0.4, 1.3) * (o.speed ?? 1);
      S.vel(_r.x * sp, _r.y * sp + rnd(0.3, 1.0) * (o.rise ?? 1), _r.z * sp);
      S.drag = o.drag ?? 1.8; S.gravity = o.gravity ?? -0.35; S.floor = floor;
      S.delay = rnd(0, o.delay ?? 0);
      S.life = (o.life ?? 2) * rnd(0.75, 1.3);
      S.size0 = sc * rnd(0.3, 0.5) * (o.size ?? 1); S.size1 = sc * rnd(1.3, 2.1) * (o.size ?? 1);
      S.rot = rnd(-0.5, 0.5); S.spin = rnd(-0.25, 0.25);
      S.cell = o.cell ?? (CELL.SMOKE0 + (Math.random() * 4 | 0));
      const c0 = o.c0 || _col.setRGB(0.42, 0.41, 0.39), c1 = o.c1 || c0;
      S.c0(c0, 1, o.alpha ?? 0.5); S.c1(c1, 1, (o.alpha ?? 0.5) * 0.6);
      S.add0 = 0; S.add1 = 0; S.fadeIn = o.fadeIn ?? 0.12; S.fadeOut = 0.55;
      this.smokePool.emit(S);
    }
  }
  _decal(x, y, z, size, life, cell, col, inten, alpha, additive, o = NOOPT) {
    S.reset();
    S.x = x; S.y = y; S.z = z;
    S.mode = MODE.GROUND; S.cell = cell; S.life = life;
    S.size0 = size * (o.grow0 ?? 1); S.size1 = size; S.rot = o.rot ?? Math.random() * TAU;
    S.c0(col, inten, alpha); S.c1(col, inten * (o.endInten ?? 1), o.endAlpha ?? alpha);
    S.add0 = S.add1 = additive ? 1 : 0;
    S.fadeIn = o.fadeIn ?? 0.01; S.fadeOut = o.fadeOut ?? 0.35;
    S.delay = o.delay ?? 0;
    this.decals.emit(S);
  }
  /** jagged bolt between a and b (Vector3s) -> emits segments into the glow pool */
  _boltSegments(a, b, col, width, life, depth, ampK, buf, intensity) {
    const N = 1 << depth;
    _d.subVectors(b, a);
    const len = _d.length();
    if (len < 1e-3) return 0;
    _d.multiplyScalar(1 / len);
    basis(_d, _u, _w);
    buf[0] = a.x; buf[1] = a.y; buf[2] = a.z;
    buf[N * 3] = b.x; buf[N * 3 + 1] = b.y; buf[N * 3 + 2] = b.z;
    let amp = len * ampK;
    for (let step = N; step > 1; step >>= 1) {
      const half = step >> 1;
      for (let i = 0; i < N; i += step) {
        const i0 = i * 3, i1 = (i + step) * 3, m = (i + half) * 3;
        const ou = (Math.random() * 2 - 1) * amp, ow = (Math.random() * 2 - 1) * amp;
        buf[m] = (buf[i0] + buf[i1]) * 0.5 + _u.x * ou + _w.x * ow;
        buf[m + 1] = (buf[i0 + 1] + buf[i1 + 1]) * 0.5 + _u.y * ou + _w.y * ow;
        buf[m + 2] = (buf[i0 + 2] + buf[i1 + 2]) * 0.5 + _u.z * ou + _w.z * ow;
      }
      amp *= 0.55;
    }
    for (let i = 0; i < N; i++) {
      const j = i * 3;
      S.reset();
      S.x = buf[j]; S.y = buf[j + 1]; S.z = buf[j + 2];
      S.vx = buf[j + 3]; S.vy = buf[j + 4]; S.vz = buf[j + 5];
      S.mode = MODE.SEGMENT; S.cell = CELL.LINE; S.ramp = RAMP.HOTCORE;
      S.life = life; S.size0 = width; S.size1 = width * 0.7;
      S.c0(col, intensity, 1); S.r1 = 0.9; S.a1 = 0.15;
      this.glow.emit(S);
    }
    return N;
  }

  // ------------------------------------------------------------------ API
  muzzleFlash(pos, dir, { scale = 1, color = 0xffc060 } = {}) {
    if (!pos) return;
    const col = _col.set(color ?? 0xffc060);
    if (dir && dir.lengthSq() > 1e-6) _n.copy(dir).normalize(); else _n.set(0, 0, 1);
    const near = this._camDist(pos) < 1.8;
    const s = Math.pow(scale || 1, 0.75) * (near ? 0.4 : 1);
    // hot core + star
    this._flash(pos, col, 0.5 * s, 0.06, 1.8, CELL.GLOW);
    S.reset().pos(pos);
    S.life = 0.05; S.size0 = 0.6 * s * rnd(0.8, 1.25); S.size1 = S.size0 * 0.8; S.rot = Math.random() * TAU; S.cell = CELL.STAR;
    S.c0(col, 2.6, 1); S.c1(col, 1.6, 0);
    this.glow.emit(S);
    // forward cone + side prongs
    basis(_n, _u, _w);
    const L = 0.55 * s * rnd(0.8, 1.3);
    S.reset().pos(pos);
    S.vx = pos.x + _n.x * L; S.vy = pos.y + _n.y * L; S.vz = pos.z + _n.z * L;
    S.mode = MODE.SEGMENT; S.cell = CELL.PETAL; S.life = 0.05; S.size0 = 0.24 * s; S.size1 = 0.15 * s;
    S.ramp = RAMP.HOTCORE; S.c0(col, 3.2, 1); S.r1 = 0.6; S.a1 = 0;
    this.glow.emit(S);
    const prongs = 3 + (Math.random() * 2 | 0), a0 = Math.random() * TAU;
    for (let i = 0; i < prongs; i++) {
      const a = a0 + (i / prongs) * TAU, l = 0.22 * s * rnd(0.7, 1.2);
      _r.copy(_u).multiplyScalar(Math.cos(a)).addScaledVector(_w, Math.sin(a)).addScaledVector(_n, 0.45).normalize();
      S.reset().pos(pos);
      S.vx = pos.x + _r.x * l; S.vy = pos.y + _r.y * l; S.vz = pos.z + _r.z * l;
      S.mode = MODE.SEGMENT; S.cell = CELL.PETAL; S.life = 0.04; S.size0 = 0.1 * s; S.size1 = 0.06 * s;
      S.ramp = RAMP.HOTCORE; S.c0(col, 2.6, 0.9); S.r1 = 0.4; S.a1 = 0;
      this.glow.emit(S);
    }
    if (!near) {
      _p.copy(pos).addScaledVector(_n, 0.15 * s);
      MUZZLE_PUFF.scale = 0.35 * s;
      this._smokePuffs(_p, scale >= 2 ? 4 : 1, MUZZLE_PUFF);
      if (scale >= 2.5) this._sparks(pos, _n, 0.5, this._n(8), _col.set(color ?? 0xffc060), 6, 14, SPK.muzzle);
    }
    this.lightPool.request(_p.copy(pos).addScaledVector(_n, 0.25), color ?? 0xffc060, 1.5 + s * 1.2, 0.06, 4 + s * 3);
  }

  tracer(from, to, { color = 0xffd27a, width = 1, speed } = {}) {
    if (!from || !to) return;
    _d.subVectors(to, from);
    const dist = _d.length();
    if (dist < 0.1) return;
    _d.multiplyScalar(1 / dist);
    const col = _col.set(color ?? 0xffd27a);
    const w = Math.max(0.3, width || 1);
    const rail = w >= 4;
    const spd = speed || (rail ? 1400 : rnd(240, 330));
    const trailLen = Math.min(dist, rail ? 40 : rnd(3.5, 6.5));
    S.reset().pos(from);
    S.vel(_d.x * spd, _d.y * spd, _d.z * spd);
    S.life = dist / spd; S.mode = MODE.STREAK; S.trail = trailLen / spd; S.cell = CELL.STREAK;
    S.size0 = S.size1 = 0.045 * Math.pow(w, 0.8);
    S.ramp = RAMP.HOTCORE; S.c0(col, rail ? 6 : 5, 1); S.r1 = 0.75; S.a1 = 1;
    this.glow.emit(S);
    if (!rail) return;
    // railgun: lingering ionised channel + halo + smoke wisps along the path
    S.reset().pos(from);
    S.vx = to.x; S.vy = to.y; S.vz = to.z;
    S.mode = MODE.SEGMENT; S.cell = CELL.LINE; S.ramp = RAMP.HOTCORE;
    S.life = 0.5; S.size0 = 0.03 * w; S.size1 = 0.005 * w;
    S.c0(col, 4, 1); S.r1 = 1; S.a1 = 0;
    this.glow.emit(S);
    S.life = 0.3; S.size0 = 0.1 * w; S.size1 = 0.16 * w; S.ramp = RAMP.LINEAR;
    S.c0(col, 0.9, 0.25); S.c1(col, 0.6, 0);
    this.glow.emit(S);
    const n = Math.min(this._n(18), Math.ceil(dist / 2.5));
    for (let i = 0; i < n; i++) {
      const k = (i + Math.random()) / n;
      S.reset();
      S.x = from.x + (to.x - from.x) * k; S.y = from.y + (to.y - from.y) * k; S.z = from.z + (to.z - from.z) * k;
      randUnit(_r);
      S.vel(_r.x * 0.3, _r.y * 0.3 + 0.2, _r.z * 0.3);
      S.drag = 1; S.life = rnd(0.9, 1.6); S.delay = k * dist / spd;
      S.size0 = 0.12; S.size1 = rnd(0.5, 0.8); S.rot = Math.random() * TAU; S.spin = rnd(-0.6, 0.6);
      S.cell = CELL.SMOKE0 + (i & 3);
      S.c0(_col2.copy(col).lerp(_white, 0.7), 0.7, 0.22); S.c1(_col2.setRGB(0.5, 0.52, 0.55), 1, 0);
      S.add0 = 0.5; S.add1 = 0; S.fadeIn = 0.05; S.fadeOut = 0.5;
      this.smokePool.emit(S);
    }
    this._flash(to, col, 0.9, 0.12, 5, CELL.BURST, Math.random() * TAU);
  }

  beam(from, to, { color = 0xff2020, duration = 0.1, width = 1, jagged = false } = {}) {
    if (!from || !to) return null;
    const col = _col.set(color ?? 0xff2020);
    const w = Math.max(0.3, width || 1), dur = Math.max(0.03, duration || 0.1);
    if (jagged) {
      let b = this.boltFree.pop();
      if (!b) {
        if (this.bolts.length >= 24) { b = this.bolts.shift(); }
        else b = { a: new THREE.Vector3(), b: new THREE.Vector3(), col: new THREE.Color(), t: 0, dur: 0, w: 1, next: 0 };
      }
      b.a.copy(from); b.b.copy(to); b.col.copy(col); b.t = 0; b.dur = dur; b.w = w; b.next = 0;
      this.bolts.push(b);
      this._emitBolt(b);
      this._flash(to, col, 0.7 * w, dur, 4, CELL.BURST, Math.random() * TAU);
      this._sparks(to, null, 1, this._n(4), col, 2, 6, SPK.bolt);
      return b;
    }
    // solid laser: hot core + coloured glow + end flares
    const rad = 0.025 * Math.pow(w, 1.5);
    S.reset().pos(from);
    S.vx = to.x; S.vy = to.y; S.vz = to.z;
    S.mode = MODE.SEGMENT; S.cell = CELL.LINE; S.ramp = RAMP.HOTCORE;
    S.life = dur; S.size0 = rad * 6; S.size1 = rad * 3;
    S.c0(col, 5, 1); S.r1 = 1; S.a1 = 0.25; S.fadeOut = 0.3;
    this.glow.emit(S);
    S.ramp = RAMP.LINEAR; S.size0 = rad * 11; S.size1 = rad * 8;
    S.c0(col, 1.4, 0.4); S.c1(col, 1, 0);
    this.glow.emit(S);
    this._flash(to, col, Math.max(0.35, rad * 8), dur, 3, CELL.GLOW);
    this._flash(to, col, Math.max(0.5, rad * 10), Math.min(dur, 0.12), 3.5, CELL.STAR, Math.random() * TAU);
    if (this._camDist(from) > 2) this._flash(from, col, Math.max(0.25, rad * 8), dur, 3, CELL.GLOW);
    const floor = this._ground(to.x, to.z);
    this._sparks(to, null, 1, this._n(3 + Math.min(14, w * 2)), col, 2, 5 + w, SPK.laser, floor);
    if (w >= 6 && to.y - floor < 2) {
      // orbital strike column: molten ground glow
      this._decal(to.x, floor + 0.07, to.z, rad * 14, dur + 1.2, CELL.GLOW, _col2.setRGB(1, 0.45, 0.15), 3, 0.9, true, DEC.molten);
    }
    this.lightPool.request(to, color ?? 0xff2020, 5 + w * 3, dur + 0.05, 5 + w * 1.5);
    return null;
  }

  _emitBolt(b) {
    const life = 0.065;
    const len = b.a.distanceTo(b.b);
    const depth = len > 10 ? 5 : len > 3 ? 4 : 3;
    const col = b.col;
    const width = 0.13 * Math.pow(b.w, 0.8);
    this._boltSegments(b.a, b.b, col, width, life, depth, 0.16, _bolt, 4.5);
    // branches forking off the main bolt
    const N = 1 << depth;
    const nb = 1 + (Math.random() * 2.5 | 0);
    for (let k = 0; k < nb; k++) {
      const idx = 1 + (Math.random() * (N - 2) | 0), j = idx * 3;
      _p.set(_bolt[j], _bolt[j + 1], _bolt[j + 2]);
      _d.subVectors(b.b, b.a).normalize();
      randUnit(_r);
      _r.addScaledVector(_d, 1.1).normalize();
      _q.copy(_p).addScaledVector(_r, len * rnd(0.15, 0.4));
      this._boltSegments(_p, _q, col, width * 0.55, life, 3, 0.2, _branch, 3.2);
    }
    // soft volumetric halo along the channel
    S.reset().pos(b.a);
    S.vx = b.b.x; S.vy = b.b.y; S.vz = b.b.z;
    S.mode = MODE.SEGMENT; S.cell = CELL.LINE; S.life = life * 1.3;
    S.size0 = S.size1 = 0.9 * Math.pow(b.w, 0.7) + len * 0.03;
    S.c0(col, 0.9, 0.35); S.c1(col, 0.6, 0.1);
    this.glow.emit(S);
    this._flash(b.b, col, 0.5 * b.w, life * 1.2, 5, CELL.GLOW);
    _p.addVectors(b.a, b.b).multiplyScalar(0.5);
    this.lightPool.request(_p, b.col, 6 + b.w * 2, 0.08, 7 + len * 0.3, b, 0.6);
  }

  impact(point, normal, kind = 'spark') {
    if (!point) return;
    if (normal && normal.lengthSq() > 1e-6) _n.copy(normal).normalize();
    else _n.subVectors(this.ctx.camera.position, point).normalize();
    const floor = this._ground(point.x, point.z);
    switch (kind) {
      case 'dirt': {
        const dust = _col2.setRGB(0.46, 0.4, 0.33);
        for (let i = 0; i < 3; i++) {
          randUnit(_r).multiplyScalar(0.5).add(_n).normalize();
          S.reset().pos(point);
          const sp = rnd(0.6, 2.2);
          S.vel(_r.x * sp, _r.y * sp + 0.25, _r.z * sp);
          S.drag = 3; S.gravity = 0.6; S.floor = floor;
          S.life = rnd(0.7, 1.2); S.size0 = rnd(0.15, 0.25); S.size1 = rnd(0.7, 1.2);
          S.rot = Math.random() * TAU; S.spin = rnd(-0.6, 0.6); S.cell = i === 0 ? CELL.DUST : CELL.SMOKE0 + (Math.random() * 4 | 0);
          S.c0(dust, 1, 0.5); S.c1(dust, 1.1, 0); S.add0 = S.add1 = 0; S.fadeIn = 0.05;
          this.smokePool.emit(S);
        }
        // clods
        const clod = _col.setRGB(0.12, 0.1, 0.08);
        for (let i = 0; i < 5; i++) {
          randUnit(_r).multiplyScalar(0.7).add(_n).normalize();
          S.reset().pos(point);
          const sp = rnd(2, 5);
          S.vel(_r.x * sp, _r.y * sp + 1, _r.z * sp);
          S.gravity = 14; S.floor = floor; S.life = rnd(0.35, 0.6);
          S.size0 = S.size1 = rnd(0.025, 0.05); S.cell = CELL.SMOKE1;
          S.c0(clod, 1, 0.95); S.c1(clod, 1, 0.7); S.add0 = S.add1 = 0;
          this.smokePool.emit(S);
        }
        this._flash(point, _col.setRGB(1, 0.75, 0.45), 0.16, 0.04, 3, CELL.GLOW);
        if (_n.y > 0.6) this._decal(point.x, floor + 0.03, point.z, rnd(0.16, 0.26), 6, CELL.SCORCH, _col.setRGB(0.05, 0.045, 0.04), 1, 0.75, false, DEC.mark);
        break;
      }
      case 'energy': {
        const col = _col.setRGB(0.35, 0.85, 1);
        this._flash(point, col, 0.6, 0.08, 4, CELL.BURST, Math.random() * TAU);
        S.reset().pos(point);
        S.life = 0.22; S.size0 = 0.1; S.size1 = 1.1; S.cell = CELL.RING; S.c0(col, 3, 0.9); S.c1(col, 2, 0);
        this.glow.emit(S);
        this._sparks(point, _n, 0.9, this._n(5), col, 2, 6, SPK.energy, floor);
        if (Math.random() < 0.35) this.lightPool.request(point, 0x60d0ff, 2.5, 0.08, 4);
        break;
      }
      case 'blood_oil': {
        const oil = _col.setRGB(0.03, 0.028, 0.025);
        for (let i = 0; i < 7; i++) {
          randUnit(_r).multiplyScalar(0.8).add(_n).normalize();
          S.reset().pos(point);
          const sp = rnd(1.5, 4);
          S.vel(_r.x * sp, _r.y * sp + 0.8, _r.z * sp);
          S.gravity = 12; S.floor = floor; S.life = rnd(0.4, 0.7); S.mode = MODE.STREAK; S.trail = 0.03; S.cell = CELL.STREAK;
          S.size0 = S.size1 = rnd(0.03, 0.055); S.c0(oil, 1, 0.95); S.c1(oil, 1, 0.6); S.add0 = S.add1 = 0;
          this.smokePool.emit(S);
        }
        this._sparks(point, _n, 0.8, 2, _col2.setRGB(1, 0.7, 0.35), 3, 6);
        break;
      }
      case 'metal':
      case 'spark':
      default: {
        const hot = _col.setRGB(1, 0.72, 0.38);
        const metal = kind === 'metal';
        this._flash(point, hot, metal ? 0.45 : 0.3, 0.06, 4.5, CELL.STAR, Math.random() * TAU);
        this._flash(point, hot, metal ? 0.35 : 0.25, 0.08, 2.5, CELL.GLOW);
        this._sparks(point, _n, 0.85, this._n(metal ? 8 : 5), hot, 3, 9, SPK.metal, floor);
        IMPACT_PUFF.floor = floor;
        this._smokePuffs(point, 1, IMPACT_PUFF);
        if (metal && Math.random() < 0.25) this.lightPool.request(point, 0xffb060, 1.6, 0.05, 3);
        break;
      }
    }
  }

  sparks(pos, count = 6, color = 0xffc070) {
    if (!pos) return;
    const col = _col.set(color ?? 0xffc070);
    const n = Math.max(1, Math.round(count * (0.5 + this.density * 0.6)));
    this._sparks(pos, _UP, 1.1, n, col, 2.5, 7.5, SPK.generic);
    if (count >= 4) this._flash(pos, col, 0.35, 0.06, 4, CELL.STAR, Math.random() * TAU);
  }

  debris(pos, count = 6, color = 0x555555) {
    if (!pos) return;
    const floor = this._ground(pos.x, pos.z);
    const base = _col2.set(color ?? 0x555555);
    for (let i = 0; i < count; i++) {
      randUnit(_r); _r.y = Math.abs(_r.y) + 0.4; _r.normalize();
      const sp = rnd(2.5, 6.5);
      const shade = rnd(0.6, 1.15);
      _col.copy(base).multiplyScalar(shade);
      this.chunks.addDebris(pos.x, pos.y, pos.z, _r.x * sp, _r.y * sp + 1.5, _r.z * sp, rnd(0.09, 0.22), rnd(2.2, 3.5), floor, _col, Math.random() < 0.3 ? 2 : 0);
    }
  }

  smoke(pos, { scale = 1, duration = 1.5 } = {}) {
    if (!pos) return;
    const sc = Math.max(0.2, scale || 1), dur = Math.max(0.3, duration || 1.5);
    this._smokePuffs(pos, this._n(5 + sc * 4), {
      scale: sc, life: dur + 0.6, delay: dur * 0.25, alpha: 0.5, speed: 1.1, rise: 0.8, spread: 0.6,
      c0: _col.setRGB(0.48, 0.46, 0.43), c1: _col2.setRGB(0.4, 0.39, 0.37),
    });
  }

  explosion(pos, radius = 4, { color = 0xff8030, shake = true } = {}) {
    if (!pos) return;
    const ctx = this.ctx;
    const r = Math.max(0.5, radius || 4);
    const col = _ecol.set(color ?? 0xff8030);   // dedicated scratch: helpers below use _col/_col2
    const fiery = this._isFiery(col);
    const g = this._ground(pos.x, pos.z);
    const nearGround = pos.y - g < r * 0.9;
    const heat = _col2.copy(col).lerp(_white, 0.55);

    // light flash (bright, short) + lingering glow
    _p.copy(pos); _p.y = Math.max(pos.y, g + 0.6);
    this.lightPool.request(_p, fiery ? heat : col, 10 + r * 5, 0.3 + r * 0.03, r * 4.5);
    // core flash (smaller when the camera is inside it, so it doesn't white out the screen)
    const camD = this._camDist(pos);
    const fs = Math.min(1, Math.max(0.3, camD / (r * 2.5)));
    this._flash(pos, heat, r * 1.3 * fs, 0.09, 2.2, CELL.GLOW, 0, g);
    this._flash(pos, heat, r * 1.8 * fs, 0.06, 1.6, CELL.STAR, Math.random() * TAU, g);
    // airborne shock shell
    S.reset().pos(pos);
    S.life = 0.2; S.size0 = r * 0.5; S.size1 = r * 2.4; S.cell = CELL.RING; S.floor = g;
    S.c0(heat, 1.2, 0.35); S.c1(heat, 0.8, 0);
    this.glow.emit(S);

    if (fiery) {
      // fireball: noisy puffs, white-hot -> orange -> dark smoke (additive -> alpha)
      const nf = Math.min(28, this._n(10 + r * 2.2));
      for (let i = 0; i < nf; i++) {
        randUnit(_r); _r.y = _r.y * 0.7 + 0.3; _r.normalize();
        S.reset();
        const off = r * rnd(0, 0.35);
        S.x = pos.x + _r.x * off; S.y = Math.max(g + r * 0.15, pos.y + _r.y * off); S.z = pos.z + _r.z * off;
        const sp = r * rnd(1.8, 3.4);
        S.vel(_r.x * sp, _r.y * sp, _r.z * sp);
        S.drag = 5; S.gravity = -r * 0.35; S.floor = g + 0.2;
        S.delay = rnd(0, 0.07);
        S.life = rnd(0.6, 1.05) * (0.85 + r * 0.04);
        S.size0 = r * rnd(0.3, 0.55); S.size1 = r * rnd(0.85, 1.3);
        S.rot = Math.random() * TAU; S.spin = rnd(-1.2, 1.2);
        S.cell = CELL.SMOKE0 + (i & 3); S.ramp = RAMP.FIRE;
        S.c0(col, 1.8, 0.6); S.r1 = 0.07; S.g1 = 0.064; S.b1 = 0.06; S.a1 = 0.6;
        S.add0 = 1; S.add1 = 0; S.fadeOut = 0.35;
        this.glow.emit(S);
      }
      // smoke column, lit warm from below at first
      const ns = Math.min(24, this._n(6 + r * 1.8));
      for (let i = 0; i < ns; i++) {
        randUnit(_r);
        S.reset();
        S.x = pos.x + _r.x * r * 0.35; S.y = Math.max(g + r * 0.2, pos.y + Math.abs(_r.y) * r * 0.4); S.z = pos.z + _r.z * r * 0.35;
        S.vel(_r.x * r * 0.35, r * rnd(0.5, 1.1), _r.z * r * 0.35);
        S.drag = 1.1; S.gravity = -0.5; S.floor = g;
        S.delay = rnd(0.06, 0.4);
        S.life = rnd(2.6, 4.6) * (0.75 + r * 0.06);
        S.size0 = r * rnd(0.4, 0.6); S.size1 = r * rnd(1.4, 2.2);
        S.rot = rnd(-0.5, 0.5); S.spin = rnd(-0.15, 0.15);
        S.cell = CELL.SMOKE0 + (Math.random() * 4 | 0);
        S.r0 = 0.32; S.g0 = 0.15; S.b0 = 0.07; S.a0 = 0.7;
        S.r1 = 0.17; S.g1 = 0.162; S.b1 = 0.155; S.a1 = 0.45;
        S.add0 = S.add1 = 0; S.fadeIn = 0.1; S.fadeOut = 0.55;
        this.smokePool.emit(S);
      }
      // embers drifting
      const ne = this._n(6 + r * 2);
      for (let i = 0; i < ne; i++) {
        randUnit(_r);
        S.reset().pos(pos);
        const sp = r * rnd(0.6, 1.6);
        S.vel(_r.x * sp, Math.abs(_r.y) * sp + 1.5, _r.z * sp);
        S.drag = 1.6; S.gravity = -0.6; S.life = rnd(1.4, 2.8); S.delay = rnd(0, 0.2);
        S.size0 = rnd(0.05, 0.09); S.size1 = 0.02; S.cell = CELL.GLOW;
        S.r0 = 4; S.g0 = 1.6; S.b0 = 0.4; S.a0 = 1; S.r1 = 2; S.g1 = 0.4; S.b1 = 0.1; S.a1 = 0; S.fadeOut = 0.4;
        this.glow.emit(S);
      }
    } else {
      // energy blast (EMS etc.): coloured plasma shell, rings, arcs, faint haze
      const nf = Math.min(24, this._n(8 + r * 1.5));
      for (let i = 0; i < nf; i++) {
        randUnit(_r);
        S.reset().pos(pos);
        const sp = r * rnd(1.5, 3);
        S.vel(_r.x * sp, _r.y * sp * 0.6, _r.z * sp);
        S.drag = 4.5; S.life = rnd(0.35, 0.6); S.size0 = r * rnd(0.25, 0.4); S.size1 = r * rnd(0.6, 0.9);
        S.rot = Math.random() * TAU; S.spin = rnd(-2, 2);
        S.cell = i & 1 ? CELL.BURST : CELL.GLOW;
        S.c0(col, 1.8, 0.45); S.c1(col, 1, 0);
        this.glow.emit(S);
      }
      for (let k = 0; k < 2; k++) {
        S.reset().pos(pos);
        S.delay = k * 0.09; S.life = 0.45; S.size0 = r * 0.3; S.size1 = r * 2.4; S.cell = CELL.RING; S.floor = g;
        S.c0(col, 3, 0.7); S.c1(col, 1.5, 0);
        this.glow.emit(S);
      }
      const na = 3 + (this.density > 0.6 ? 3 : 0);
      for (let k = 0; k < na; k++) {
        randUnit(_r); _r.y = Math.abs(_r.y) * 0.4;
        _q.copy(pos).addScaledVector(_r.normalize(), r * rnd(0.6, 1.0));
        _q.y = Math.max(g + 0.1, _q.y);
        this._boltSegments(pos, _q, col, 0.12, rnd(0.08, 0.18), 3, 0.2, _branch, 4);
      }
      this._smokePuffs(pos, this._n(4 + r * 0.5), { scale: r * 0.5, life: 1.6, alpha: 0.18, speed: 1.2, c0: _col2.copy(col).lerp(_white, 0.6).multiplyScalar(0.5) });
    }

    // hot sparks
    const nsp = Math.min(50, this._n(14 + r * 4));
    this._sparks(pos, _UP, 1.25, nsp, fiery ? _col2.setRGB(1, 0.66, 0.32) : col, r * 2, r * 5.5, SPK.blast, g);

    if (nearGround) {
      // ground shockwave + dust skirt + scorch mark
      this._decal(pos.x, g + 0.06, pos.z, r * 2.7, 0.45, CELL.SHOCK, fiery ? _col2.setRGB(1, 0.82, 0.6) : col, 2.2, 0.9, true, { grow0: 0.1, endAlpha: 0, fadeOut: 0.3 });
      this._decal(pos.x, g + 0.05, pos.z, r * 3.3, 0.9, CELL.SHOCK, _col2.setRGB(0.42, 0.37, 0.31), 1, 0.4, false, { grow0: 0.15, endAlpha: 0, fadeOut: 0.5 });
      const nd = Math.min(18, this._n(7 + r * 1.2));
      const dust = _col2.setRGB(0.44, 0.39, 0.32);
      for (let i = 0; i < nd; i++) {
        const a = (i / nd) * TAU + rnd(-0.2, 0.2);
        S.reset();
        S.x = pos.x + Math.cos(a) * r * 0.3; S.y = g + r * 0.12; S.z = pos.z + Math.sin(a) * r * 0.3;
        const sp = r * rnd(2.2, 3.6);
        S.vel(Math.cos(a) * sp, rnd(0.2, 0.8), Math.sin(a) * sp);
        S.drag = 2.6; S.gravity = -0.15; S.floor = g + 0.1;
        S.delay = rnd(0.02, 0.08); S.life = rnd(1.3, 2.2);
        S.size0 = r * 0.3; S.size1 = r * rnd(0.8, 1.2); S.rot = rnd(-0.5, 0.5); S.spin = rnd(-0.3, 0.3);
        S.cell = i & 1 ? CELL.DUST : CELL.SMOKE0 + (i & 3);
        S.c0(dust, 1, 0.55); S.c1(dust, 1.15, 0); S.add0 = S.add1 = 0; S.fadeIn = 0.05; S.fadeOut = 0.5;
        this.smokePool.emit(S);
      }
      this._decal(pos.x, g + 0.035, pos.z, r * rnd(1.3, 1.6), 16, CELL.SCORCH, _col2.setRGB(0.025, 0.022, 0.02), 1, fiery ? 0.9 : 0.55, false, { fadeOut: 0.4 });
      if (fiery) this._decal(pos.x, g + 0.045, pos.z, r * 1.15, 2.6, CELL.GLOW, _col2.setRGB(1, 0.36, 0.08), 2.4, 0.85, true, { endAlpha: 0, endInten: 0.4, fadeOut: 0.2 });
    }

    // debris chunks (some trail smoke / burn)
    const nc = Math.min(12, this._n(3 + r * 1.1));
    for (let i = 0; i < nc; i++) {
      randUnit(_r); _r.y = Math.abs(_r.y) + 0.5; _r.normalize();
      const sp = r * rnd(2, 4.2);
      const t = Math.random();
      _col2.setRGB(0.16 + t * 0.14, 0.15 + t * 0.06, 0.14 + t * 0.02);
      this.chunks.addDebris(pos.x + _r.x * 0.3, Math.max(g + 0.2, pos.y + _r.y * 0.3), pos.z + _r.z * 0.3,
        _r.x * sp, _r.y * sp + r * 0.8, _r.z * sp,
        Math.min(0.5, rnd(0.08, 0.17) * (0.7 + r * 0.12)), rnd(2.5, 4), g, _col2, fiery ? (Math.random() < 0.5 ? 1 : 2) : 0);
    }

    if (shake !== false) {
      const d = camD;
      this.shaker.add(Math.max(0, 1 - d / (r * 8)) * Math.min(1, r / 5) * 1.1, 0.35 + r * 0.04);
    }
    ctx.audio?.play(r > 7 ? 'explosion_big' : r > 3 ? 'explosion' : 'explosion_small', { position: pos });
  }

  _debrisTrail(x, y, z, flags, k) {
    S.reset();
    S.x = x; S.y = y; S.z = z;
    S.vel(rnd(-0.2, 0.2), 0.4, rnd(-0.2, 0.2));
    S.drag = 1; S.gravity = -0.3;
    S.life = rnd(0.7, 1.1); S.size0 = 0.1; S.size1 = rnd(0.4, 0.6) * (1 - k * 0.5);
    S.rot = Math.random() * TAU; S.spin = rnd(-1, 1); S.cell = CELL.SMOKE0 + (Math.random() * 4 | 0);
    S.r0 = S.g0 = S.b0 = 0.22; S.r1 = S.g1 = S.b1 = 0.3; S.a0 = 0.5; S.a1 = 0;
    S.add0 = S.add1 = 0; S.fadeIn = 0.05;
    this.smokePool.emit(S);
    if (flags === 1) {
      S.reset();
      S.x = x; S.y = y; S.z = z;
      S.life = 0.22; S.size0 = 0.22; S.size1 = 0.08; S.cell = CELL.SMOKE0 + (Math.random() * 4 | 0); S.rot = Math.random() * TAU;
      S.ramp = RAMP.FIRE; S.r0 = 1; S.g0 = 0.42; S.b0 = 0.12; S.a0 = 1; S.r1 = S.g1 = S.b1 = 0.06; S.a1 = 0; S.add0 = 1; S.add1 = 0.5;
      S.r0 *= 3; S.g0 *= 3; S.b0 *= 3;
      this.glow.emit(S);
    }
  }

  fire(pos, radius = 5, duration = 10) {
    if (!pos) return;
    const r = Math.max(0.5, radius || 5), dur = Math.max(0.5, duration || 10);
    const g = this._ground(pos.x, pos.z);
    const f = { x: pos.x, y: g, z: pos.z, r, dur, t: 0, acc: 0, sacc: 0, eacc: 0, gacc: 0, bacc: 0, key: {} };
    this.fires.push(f);
    this._decal(f.x, g + 0.035, f.z, r * 2.2, dur + 10, CELL.SCORCH, _col.setRGB(0.02, 0.018, 0.016), 1, 0.92, false, { fadeIn: 0.04, fadeOut: 0.25 });
    this._decal(f.x, g + 0.05, f.z, r * 2.3, dur, CELL.GLOW, _col.setRGB(1, 0.34, 0.07), 1.6, 0.6, true, { fadeIn: 0.04, fadeOut: 0.15 });
    this._decal(f.x, g + 0.055, f.z, r * 1.2, dur * 0.85, CELL.GLOW, _col.setRGB(1, 0.5, 0.15), 2.2, 0.55, true, { fadeIn: 0.05, fadeOut: 0.25 });
  }

  _updateFire(f, dt) {
    f.t += dt;
    const ramp = Math.min(1, f.t / 0.3) * Math.min(1, (f.dur - f.t) / 1.5);
    const r = f.r;
    // flame tongues (tall additive sprites that cool into smoke)
    f.acc += dt * Math.min(220, 24 + r * r * 3.2) * this.density * ramp;
    while (f.acc >= 1) {
      f.acc -= 1;
      const rr = r * Math.sqrt(Math.random()) * 0.92, a = Math.random() * TAU;
      const edge = rr / r, core = 1 - edge;
      S.reset();
      S.x = f.x + Math.cos(a) * rr; S.y = f.y + 0.1; S.z = f.z + Math.sin(a) * rr;
      S.vel(rnd(-0.25, 0.25), rnd(0.8, 1.8) * (0.8 + core * 0.6), rnd(-0.25, 0.25));
      S.drag = 0.6; S.gravity = -1.8; S.floor = f.y;
      S.life = rnd(0.45, 0.85) * (0.8 + core * 0.5);
      S.size0 = rnd(1.3, 2.2) * (0.55 + core * 0.75); S.size1 = S.size0 * 0.5;
      S.trail = rnd(1.5, 2.1);   // aspect: tall tongues
      S.rot = rnd(-0.15, 0.15); S.spin = rnd(-0.2, 0.2);
      S.cell = Math.random() < 0.5 ? CELL.FLAME0 : CELL.FLAME1; S.ramp = RAMP.FIRE;
      S.r0 = 1.9; S.g0 = 0.5; S.b0 = 0.08; S.a0 = 0.45;
      S.r1 = 0.06; S.g1 = 0.055; S.b1 = 0.05; S.a1 = 0.0;
      S.add0 = 1; S.add1 = 0.6; S.fadeIn = 0.1; S.fadeOut = 0.35;
      this.glow.emit(S);
    }
    // rolling flame billows that cool into smoke
    f.bacc += dt * Math.min(40, 6 + r * 2.5) * this.density * ramp;
    while (f.bacc >= 1) {
      f.bacc -= 1;
      const rr = r * Math.sqrt(Math.random()) * 0.8, a = Math.random() * TAU;
      S.reset();
      S.x = f.x + Math.cos(a) * rr; S.y = f.y + rnd(0.6, 1.2); S.z = f.z + Math.sin(a) * rr;
      S.vel(rnd(-0.4, 0.4), rnd(1.8, 3), rnd(-0.4, 0.4));
      S.drag = 0.8; S.gravity = -0.8; S.floor = f.y;
      S.life = rnd(0.8, 1.3); S.size0 = rnd(1.0, 1.6); S.size1 = rnd(2.2, 3.2);
      S.rot = Math.random() * TAU; S.spin = rnd(-0.8, 0.8);
      S.cell = CELL.SMOKE0 + (Math.random() * 4 | 0); S.ramp = RAMP.FIRE;
      S.r0 = 2.2; S.g0 = 0.7; S.b0 = 0.14; S.a0 = 0.7;
      S.r1 = 0.07; S.g1 = 0.065; S.b1 = 0.06; S.a1 = 0.5;
      S.add0 = 1; S.add1 = 0; S.fadeIn = 0.12; S.fadeOut = 0.4;
      this.glow.emit(S);
    }
    // low glow hugging the burning ground
    f.gacc += dt * (6 + r * 2) * ramp;
    while (f.gacc >= 1) {
      f.gacc -= 1;
      const rr = r * Math.sqrt(Math.random()) * 0.8, a = Math.random() * TAU;
      S.reset();
      S.x = f.x + Math.cos(a) * rr; S.y = f.y + 0.3; S.z = f.z + Math.sin(a) * rr;
      S.vel(0, 0.3, 0); S.life = rnd(0.35, 0.6); S.size0 = rnd(1.6, 2.6); S.size1 = S.size0 * 1.2; S.floor = f.y - 0.5;
      S.cell = CELL.GLOW; S.r0 = 1.6; S.g0 = 0.55; S.b0 = 0.12; S.a0 = 0.45; S.r1 = 1.2; S.g1 = 0.3; S.b1 = 0.06; S.a1 = 0;
      S.fadeIn = 0.3;
      this.glow.emit(S);
    }
    // thick smoke rising over the area
    f.sacc += dt * Math.min(16, 4 + r * 1.6) * this.density * ramp;
    while (f.sacc >= 1) {
      f.sacc -= 1;
      const rr = r * Math.sqrt(Math.random()) * 0.75, a = Math.random() * TAU;
      S.reset();
      S.x = f.x + Math.cos(a) * rr; S.y = f.y + rnd(1.8, 2.8); S.z = f.z + Math.sin(a) * rr;
      S.vel(rnd(-0.4, 0.4), rnd(1.6, 2.8), rnd(-0.4, 0.4));
      S.drag = 0.45; S.gravity = -0.25; S.floor = f.y;
      S.life = rnd(3.5, 5.5); S.size0 = rnd(1.0, 1.6); S.size1 = rnd(3.5, 5) + r * 0.35;
      S.rot = rnd(-0.5, 0.5); S.spin = rnd(-0.15, 0.15); S.cell = CELL.SMOKE0 + (Math.random() * 4 | 0);
      S.r0 = 0.26; S.g0 = 0.12; S.b0 = 0.05; S.a0 = 0.7;
      S.r1 = 0.075; S.g1 = 0.072; S.b1 = 0.07; S.a1 = 0.5;
      S.add0 = S.add1 = 0; S.fadeIn = 0.1; S.fadeOut = 0.5;
      this.smokePool.emit(S);
    }
    // embers
    f.eacc += dt * (6 + r * 1.5) * this.density * ramp;
    while (f.eacc >= 1) {
      f.eacc -= 1;
      const rr = r * Math.sqrt(Math.random()), a = Math.random() * TAU;
      S.reset();
      S.x = f.x + Math.cos(a) * rr; S.y = f.y + 0.5; S.z = f.z + Math.sin(a) * rr;
      S.vel(rnd(-1, 1), rnd(2.5, 5), rnd(-1, 1));
      S.drag = 1.2; S.gravity = -0.4; S.life = rnd(1.2, 2.4);
      S.size0 = rnd(0.04, 0.08); S.size1 = 0.015; S.cell = CELL.GLOW;
      S.r0 = 5; S.g0 = 2; S.b0 = 0.5; S.a0 = 1; S.r1 = 2; S.g1 = 0.5; S.b1 = 0.1; S.a1 = 0; S.fadeOut = 0.4;
      this.glow.emit(S);
    }
    _p.set(f.x, f.y + 1.3, f.z);
    if (ramp > 0.05) this.lightPool.request(_p, 0xff7a2a, (14 + r * 4) * ramp, 0.12, r * 3.5, f.key, 0.35);
    return f.t < f.dur;
  }

  casing(pos, dir) {
    if (!pos) return;
    if (dir && dir.lengthSq() > 1e-6) _d.copy(dir).normalize();
    else _d.set(Math.cos(this.ctx.player?.yaw ?? 0), 0, -Math.sin(this.ctx.player?.yaw ?? 0));
    const sp = rnd(1.8, 3);
    const floor = this._ground(pos.x, pos.z);
    this.chunks.addCasing(pos.x, pos.y, pos.z, _d.x * sp + rnd(-0.3, 0.3), _d.y * sp + rnd(1.2, 2.1), _d.z * sp + rnd(-0.3, 0.3), floor);
  }

  light(pos, color, intensity, duration, distance = 10) {
    if (!pos) return null;
    return this.lightPool.request(pos, color ?? 0xffffff, intensity ?? 5, duration ?? 0.1, distance ?? 10);
  }

  shake(intensity, duration) { this.shaker.add(intensity, duration); }

  damageNumber(pos, amount, { crit = false, headshot = false } = {}) {
    if (!pos || this.ctx.settings?.showDamageNumbers === false) return;
    this.numbers.spawn(pos, amount, crit, headshot);
  }

  /** Extra: drop every active effect (e.g. on respawn / scene reset). */
  clear() {
    for (const p of this.pools) p.clear();
    this.chunks.clear();
    this.lightPool.clear();
    this.fires.length = 0;
    for (const b of this.bolts) this.boltFree.push(b);
    this.bolts.length = 0;
    this.numbers.clear();
    this.shaker.reset();
  }

  /** Extra: live counts for profiling. */
  stats() {
    return { fires: this.fires.length, bolts: this.bolts.length, chunks: this.chunks.liveCount, glowHigh: this.glow.high, smokeHigh: this.smokePool.high, decalHigh: this.decals.high };
  }

  update(dt) {
    this.time += dt;
    // persistent emitters
    for (let i = this.fires.length - 1; i >= 0; i--) if (!this._updateFire(this.fires[i], dt)) this.fires.splice(i, 1);
    for (let i = this.bolts.length - 1; i >= 0; i--) {
      const b = this.bolts[i];
      b.t += dt; b.next -= dt;
      if (b.t >= b.dur) { this.bolts.splice(i, 1); this.boltFree.push(b); continue; }
      if (b.next <= 0) { b.next = rnd(0.035, 0.055); if (b.t > 0) this._emitBolt(b); }
    }
    this.chunks.update(dt, this._onTrail);
    for (const p of this.pools) p.update(dt);
    this.lightPool.update(dt);
    this.shaker.update(dt);
    this.numbers.update(dt);
  }

  dispose() {
    this.ctx.scene.remove(this.group);
    for (const p of this.pools) p.dispose();
    this.chunks.dispose();
    this.lightPool.dispose();
    this.numbers.dispose();
    this.fires.length = 0; this.bolts.length = 0;
  }
}
