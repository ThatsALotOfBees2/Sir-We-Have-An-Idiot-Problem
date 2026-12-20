// Visual effects. Contract: ARCHITECTURE.md "game/Effects.js".
//
// Everything is pooled and allocation-free per call:
//  * fx/ParticlePool.js  GPU particles (3 pools = 3 draw calls): decals, alpha
//                        smoke, additive glow/fire. Motion/colour evaluated in
//                        the vertex shader; the CPU writes each particle once.
//                        Smoke/dust is lit by the map's sun + sky, fire is a
//                        procedural blackbody flame, billboards are soft
//                        (depth-faded) when ctx.render.depthTexture exists.
//  * fx/Chunks.js        CPU rigid debris chunks + brass casings (InstancedMesh)
//  * fx/LightPool.js     fixed set of point lights (q.maxLights) with priority stealing
//  * fx/CameraShake.js   smooth trauma/noise shake -> cameraShakeOffset
//  * fx/DamageNumbers.js pooled DOM numbers with pop/merge
// Persistent emitters (napalm areas, flickering lightning, projectile smoke
// trails) are small CPU records that re-emit particles each frame.
//
// Additions to the contract (all optional):
//   impact(point, normal, kind, {surface})   surface 'sand'|'dirt'|'rock'|'snow'|'ice'|'concrete'|
//                                            'asphalt'|'metal'|'grass' (default: guessed from the map
//                                            theme and whether the point is on the ground)
//   trail(pos, kind, dt, owner)               one step of a smoke/glow trail ('rocket'|'smoke'|'plasma');
//                                            projectiles in ctx.projectiles.list get trails automatically
//   setQuality(q)                             density / particle scale (also on 'quality:changed')
//
// NOTE (co-op): NetFx wraps the public methods explosion/beam/tracer/
// muzzleFlash/fire/smoke on the host to replicate them. Internally this file
// therefore only calls private helpers (_smokePuffs, _bolt, ...) so a nested
// effect is never replicated twice.
import * as THREE from 'three';
import { ParticlePool, ParticleSpec, MODE, RAMP, makeSharedUniforms } from './fx/ParticlePool.js';
import { CELL } from './fx/textures.js';
import { Chunks } from './fx/Chunks.js';
import { LightPool } from './fx/LightPool.js';
import { CameraShake } from './fx/CameraShake.js';
import { DamageNumbers } from './fx/DamageNumbers.js';

const S = new ParticleSpec();
const _col = new THREE.Color(), _col2 = new THREE.Color(), _col3 = new THREE.Color(), _ecol = new THREE.Color(), _white = new THREE.Color(1, 1, 1);
const _tint = new THREE.Color();
const _hsl = { h: 0, s: 0, l: 0 };
const _d = new THREE.Vector3(), _n = new THREE.Vector3(), _r = new THREE.Vector3();
const _u = new THREE.Vector3(), _w = new THREE.Vector3(), _p = new THREE.Vector3(), _q = new THREE.Vector3();
const _sd = new THREE.Vector3();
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
const C = (r, g, b) => new THREE.Color().setRGB(r, g, b);

const DENSITY = { low: 0.5, medium: 0.75, high: 1, ultra: 1 };
const LIGHTS = { low: 2, medium: 4, high: 6, ultra: 8 };

// Surface palettes (linear albedo). dust = impact/explosion dust, chip = flying
// bits, mark = bullet mark decal, spark = chance of sparks on a bullet hit.
const SURF = {
  sand: { dust: C(0.5, 0.37, 0.25), chip: C(0.3, 0.2, 0.13), mark: C(0.08, 0.06, 0.045), spark: 0, puff: 1.15 },
  dirt: { dust: C(0.36, 0.3, 0.22), chip: C(0.14, 0.11, 0.08), mark: C(0.05, 0.04, 0.03), spark: 0, puff: 1 },
  grass: { dust: C(0.34, 0.3, 0.22), chip: C(0.12, 0.16, 0.06), mark: C(0.05, 0.045, 0.03), spark: 0, puff: 0.9 },
  rock: { dust: C(0.5, 0.36, 0.26), chip: C(0.34, 0.22, 0.15), mark: C(0.09, 0.065, 0.05), spark: 0.18, puff: 0.9 },
  snow: { dust: C(0.82, 0.86, 0.9), chip: C(0.78, 0.82, 0.88), mark: C(0.32, 0.36, 0.42), spark: 0, puff: 1.2 },
  ice: { dust: C(0.72, 0.8, 0.88), chip: C(0.7, 0.8, 0.9), mark: C(0.3, 0.36, 0.42), spark: 0.08, puff: 0.9 },
  concrete: { dust: C(0.52, 0.51, 0.49), chip: C(0.42, 0.41, 0.39), mark: C(0.07, 0.07, 0.07), spark: 0.25, puff: 1 },
  asphalt: { dust: C(0.36, 0.36, 0.37), chip: C(0.12, 0.12, 0.13), mark: C(0.04, 0.04, 0.045), spark: 0.2, puff: 0.85 },
  metal: { dust: C(0.3, 0.29, 0.28), chip: C(0.25, 0.25, 0.26), mark: C(0.035, 0.033, 0.03), spark: 1, puff: 0.5 },
};
const GROUND_SURF = { sand: 'sand', snow: 'snow', asphalt: 'asphalt', metal: 'metal', grass: 'grass' };
const WALL_SURF = { canyon: 'rock', ice: 'ice', city: 'concrete', industrial: 'metal', concrete: 'concrete' };

// constant option sets (hot paths stay allocation-free)
const SPK = {
  def: {},
  muzzle: { life: 0.3, size: 0.014 },
  bolt: { gravity: 8, size: 0.016, life: 0.3 },
  laser: { gravity: 12, life: 0.4 },
  energy: { gravity: 3, drag: 4, size: 0.018, life: 0.35, bounce: false },
  metal: { life: 0.45, size: 0.016, trail: 0.03 },
  generic: { life: 0.55 },
  blast: { life: 1.1, size: 0.022, trail: 0.035, drag: 1.1, gravity: 12, delay: 0.04 },
};
const NOOPT = {};
const DEC = { molten: { fadeOut: 0.7, grow0: 0.5 }, mark: { fadeOut: 0.35, fadeIn: 0.0 } };
const SOOT = C(0.1, 0.088, 0.078);
const HOT = C(1, 0.62, 0.3);
const SPARK_HOT = C(1, 0.78, 0.5), SPARK_COOL = C(1, 0.32, 0.06);
const WISP = C(0.62, 0.61, 0.6);
const MUZZLE_PUFF = { scale: 0.3, life: 1.1, alpha: 0.12, speed: 0.6, rise: 0.35, c0: WISP, fadeIn: 0.08, drag: 2.5, size: 0.8, delay: 0.03 };
const IMPACT_PUFF = { scale: 0.3, life: 0.8, alpha: 0.22, speed: 0.5, rise: 0.35, c0: C(0.32, 0.31, 0.3), fadeIn: 0.04, floor: 0 };
const TRAIL_SMOKE = C(0.66, 0.65, 0.63);
// muzzle flash look per weapon class (local player's gun). s size, cone length, wide (cone/prong
// width), vents 0 ring / 0.5 random / 1 brake ports, prongs 0 = none, smoke amount, sparks (burning powder)
const MZ = (s, cone, wide, vents, smoke, sparks = 0, prongs = 1, energy = false) => ({ s, cone, wide, vents, smoke, sparks, prongs, energy });
const MUZZLE = {
  def: MZ(1, 1, 1, 0.5, 1),
  energy: MZ(0.9, 0, 1, 0, 0.3, 0, 0, true),
  'Assault Rifle': MZ(1, 1, 1, 0.5, 1),
  'Submachine Gun': MZ(0.8, 0.8, 0.9, 0, 0.8),
  'Machine Pistol': MZ(0.7, 0.7, 0.9, 0, 0.7),
  'Pistol': MZ(0.7, 0.6, 1, 0, 0.8),
  'Revolver': MZ(1.15, 0.8, 1.3, 0, 1.6, 3),
  'Marksman Rifle': MZ(1.1, 0.7, 1.1, 1, 1.3),
  'Light Machine Gun': MZ(1.15, 1.3, 1.1, 0, 1.5),
  'Shotgun': MZ(1.25, 0.6, 1.6, 0, 1.6, 4),
  'Sawed-Off': MZ(1.45, 0.5, 1.9, 0, 1.9, 6),
  'Grenade Launcher': MZ(0.7, 0.3, 1.4, 0, 2.2, 0, 0),
  'Rocket Launcher': MZ(0.9, 0.4, 1.5, 0, 2.6, 5, 0),
  'Plasma Rifle': MZ(0.9, 0, 1, 0, 0.3, 0, 0, true),
  'Railgun': MZ(1.1, 0, 1, 0, 0.5, 0, 0, true),
  'Arc Thrower': MZ(0.8, 0, 1, 0, 0.2, 0, 0, true),
};

export class Effects {
  constructor(ctx) {
    this.ctx = ctx;
    this.group = new THREE.Group();
    this.group.name = 'effects';
    ctx.scene.add(this.group);
    const q = ctx.quality || {};
    const qn = q.name || (ctx.settings?.quality in DENSITY ? ctx.settings.quality : 'high');
    this.density = q.particleScale ?? DENSITY[qn] ?? 1;
    this.qname = qn;

    // uniforms shared by every pool: sun/sky lighting + soft-particle depth
    this.shared = makeSharedUniforms(ctx.render?.softUniforms);
    this.lightLevel = new THREE.Color(0.8, 0.8, 0.8);   // approx. diffuse lighting (for unlit bits: chips, decals)
    const onRender = (r, s, cam) => this._syncLighting(cam, r);
    this.decals = new ParticlePool(768, { renderOrder: 4, decal: true, name: 'fxDecals', shared: this.shared, onRender });
    this.smokePool = new ParticlePool(qn === 'low' ? 2048 : 4096, { renderOrder: 8, name: 'fxSmoke', shared: this.shared, onRender });
    this.glow = new ParticlePool(qn === 'low' ? 4096 : 8192, { renderOrder: 12, name: 'fxGlow', shared: this.shared, onRender });
    this.pools = [this.decals, this.smokePool, this.glow];
    for (const p of this.pools) { this.group.add(p.mesh); p.setLowQuality(qn === 'low'); }

    this.chunks = new Chunks(this.group, { debrisCap: 96, casingCap: 48 });
    this._onTrail = (x, y, z, flags, k) => this._debrisTrail(x, y, z, flags, k);

    // fixed light count for the whole run (changing it recompiles every lit shader)
    const nl = Math.max(1, Math.min(8, q.maxLights ?? LIGHTS[qn] ?? 6));
    this.lightPool = new LightPool(this.group, nl);
    this.lights = this.lightPool.lights;           // (legacy field)

    this.cameraShakeOffset = { x: 0, y: 0, roll: 0 };
    this.shaker = new CameraShake(this.cameraShakeOffset);

    this.numbers = new DamageNumbers(ctx);

    this.fires = [];          // napalm areas
    this.bolts = [];          // active flickering lightning
    this.boltFree = [];
    this.time = 0;
    this._litFrame = -1;
    this._offQ = ctx.events?.on?.('quality:changed', ({ q: nq } = {}) => this.setQuality(nq));
  }

  /** Extra: re-read the quality object (particle density). Light count stays fixed. */
  setQuality(q) {
    if (!q) return;
    this.qname = q.name || this.qname;
    this.density = q.particleScale ?? DENSITY[this.qname] ?? this.density;
    for (const p of this.pools) p.setLowQuality(this.qname === 'low');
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
  /** albedo -> approximate lit colour for unlit particles (chips, decals) */
  _lit(out, albedo, k = 1) { return out.copy(albedo).multiply(this.lightLevel).multiplyScalar(k); }

  /** Sun/sky lighting + soft-particle switch (runs right before the pools draw). */
  _syncLighting(cam, renderer) {
    const info = (renderer || this.ctx.renderer)?.info?.render;
    const frame = info ? info.frame : -2;
    if (frame === this._litFrame && frame !== -2) return;
    this._litFrame = frame;
    const U = this.shared, w = this.ctx.world, sc = this.ctx.scene;
    const sun = w?.sun;
    if (sun) {
      _sd.copy(sun.position);
      if (sun.target) _sd.sub(sun.target.position);
      if (_sd.lengthSq() < 1e-6) _sd.set(0.3, 0.8, 0.2);
      _sd.normalize();
      U.uSunCol.value.copy(sun.color).multiplyScalar(sun.intensity / Math.PI);
    } else {
      _sd.set(0.3, 0.8, 0.2).normalize();
      U.uSunCol.value.setRGB(0.75, 0.73, 0.68);
    }
    if (sc?.fog) U.uAmb.value.copy(sc.fog.color);
    else U.uAmb.value.setRGB(0.28, 0.29, 0.31);
    if (cam) {
      U.uSunV.value.copy(_sd).transformDirection(cam.matrixWorldInverse);
      U.uUpV.value.copy(_UP).transformDirection(cam.matrixWorldInverse);
    }
    // sun elevation-weighted diffuse level for the unlit bits
    this.lightLevel.copy(U.uSunCol.value).multiplyScalar(Math.max(0, _sd.y) * 0.8 + 0.15).add(U.uAmb.value);
    const R = this.ctx.render;
    U.uSoft.value = R && !R.direct && R.depthTexture && U.tDepth.value ? 1 : 0;
    // pixel size: internal render height (post path) or the drawing buffer
    let h = 0;
    if (U.uSoft.value && U.depthTexel.value.y > 0) h = 1 / U.depthTexel.value.y;
    else if (renderer?.getRenderTarget?.()) h = renderer.getRenderTarget().height;
    else if (renderer?.domElement) h = renderer.domElement.height;
    if (cam?.projectionMatrix && h > 0) U.uPx.value = 2 / (cam.projectionMatrix.elements[5] * h);
  }

  /** Bullet-impact surface palette at a world point. */
  _surface(point, n, override) {
    if (override && SURF[override]) return SURF[override];
    const th = this.ctx.mapDef?.theme;
    const g = this._ground(point.x, point.z);
    const onGround = n.y > 0.6 && point.y - g < 0.4;
    const key = onGround ? GROUND_SURF[th?.ground] : WALL_SURF[th?.walls];
    return SURF[key] || (onGround ? SURF.dirt : SURF.rock);
  }

  /** hot motion-stretched sparks that cool, fall and bounce. dir = preferred direction (unit) or null for sphere */
  _sparks(pos, dir, spread, count, col, speedMin, speedMax, o = SPK.def, floorY = NaN) {
    const floor = Number.isNaN(floorY) ? this._ground(pos.x, pos.z) : floorY;
    const size = o.size ?? 0.018, grav = o.gravity ?? 14, life = o.life ?? 0.5, inten = o.intensity ?? 6;
    // tinted sparks keep their hue; "hot" sparks cool from white-yellow to deep orange
    const hot = col === SPARK_HOT;
    for (let i = 0; i < count; i++) {
      randUnit(_r);
      if (dir) { _r.multiplyScalar(spread).add(dir).normalize(); }
      const sp = rnd(speedMin, speedMax) * (Math.random() < 0.2 ? 1.6 : 1);
      S.reset().pos(pos);
      S.vel(_r.x * sp, _r.y * sp, _r.z * sp);
      S.life = life * rnd(0.45, 1.3); S.drag = o.drag ?? 1.6; S.gravity = grav; S.floor = floor + 0.01;
      S.bounce = o.bounce !== false;
      S.mode = MODE.STREAK; S.trail = (o.trail ?? 0.03) * rnd(0.7, 1.3); S.cell = CELL.STREAK;
      S.size0 = size * rnd(0.6, 1.3); S.size1 = S.size0 * 0.5;
      if (hot) {
        S.ramp = RAMP.LINEAR;
        S.c0(SPARK_HOT, inten * rnd(0.8, 1.3), 1); S.c1(SPARK_COOL, inten * 0.35, 0.0);
      } else {
        S.ramp = RAMP.HOTCORE;
        S.c0(col, inten, 1); S.r1 = 0.7; S.a1 = 0.0;
      }
      S.fadeOut = 0.25;
      S.delay = o.delay ? rnd(0, o.delay) : 0;
      this.glow.emit(S);
    }
  }
  _flash(pos, col, size, life, inten = 4, cell = CELL.GLOW, rot = 0, floor = -1e5) {
    S.reset().pos(pos);
    S.floor = floor;
    S.life = life; S.size0 = size; S.size1 = size * 1.15; S.cell = cell; S.rot = rot;
    S.c0(col, inten, 1); S.c1(col, inten * 0.5, 0);
    this.glow.emit(S);
  }
  /** lit smoke/dust puffs. o.c0/o.c1 are albedos */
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
      S.rot = Math.random() * TAU; S.spin = rnd(-0.25, 0.25);
      S.cell = o.cell ?? (CELL.SMOKE0 + (Math.random() * 4 | 0));
      const c0 = o.c0 || WISP, c1 = o.c1 || c0;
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
  /** decal lying on the surface with normal n (unit) */
  _decalOn(p, n, size, life, cell, col, alpha, o = NOOPT) {
    S.reset().pos(p);
    S.vx = n.x; S.vy = n.y; S.vz = n.z;
    S.mode = MODE.DECAL; S.cell = cell; S.life = life;
    S.size0 = size * (o.grow0 ?? 1); S.size1 = size; S.rot = Math.random() * TAU;
    S.c0(col, 1, alpha); S.c1(col, 1, o.endAlpha ?? alpha);
    S.add0 = S.add1 = 0;
    S.fadeIn = o.fadeIn ?? 0; S.fadeOut = o.fadeOut ?? 0.3;
    this.decals.emit(S);
  }
  /** small solid bits (chips, clods, gravel) flung from p around direction n */
  _chips(p, n, count, albedo, spread, sMin, sMax, size, floor) {
    const col = this._lit(_col3, albedo);
    for (let i = 0; i < count; i++) {
      randUnit(_r).multiplyScalar(spread).add(n).normalize();
      const sp = rnd(sMin, sMax);
      S.reset().pos(p);
      S.vel(_r.x * sp, _r.y * sp + sp * 0.25, _r.z * sp);
      S.gravity = 15; S.drag = 0.6; S.floor = floor; S.bounce = true;
      S.life = rnd(0.5, 0.95);
      S.size0 = S.size1 = size * rnd(0.5, 1.4); S.rot = Math.random() * TAU; S.spin = rnd(-14, 14);
      S.cell = CELL.CHIP;
      const sh = rnd(0.7, 1.15);
      S.r0 = col.r * sh; S.g0 = col.g * sh; S.b0 = col.b * sh; S.a0 = 1;
      S.r1 = S.r0; S.g1 = S.g0; S.b1 = S.b0; S.a1 = 1;
      S.add0 = S.add1 = 0; S.fadeOut = 0.2;
      this.smokePool.emit(S);
    }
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
  /** radial dust skirt + dust shock ring on the ground (explosions, orbital hits, EMS) */
  _groundBlast(x, g, z, r, dust, amount = 1) {
    const nd = Math.min(20, this._n((6 + r * 1.4) * amount));
    for (let i = 0; i < nd; i++) {
      const a = (i / nd) * TAU + rnd(-0.25, 0.25);
      S.reset();
      S.x = x + Math.cos(a) * r * 0.25; S.y = g + r * 0.08; S.z = z + Math.sin(a) * r * 0.25;
      const sp = r * rnd(2.4, 4.2);
      S.vel(Math.cos(a) * sp, rnd(0.3, 1.2), Math.sin(a) * sp);
      S.drag = 2.4; S.gravity = -0.12; S.floor = g + 0.05;
      S.delay = rnd(0.0, 0.06); S.life = rnd(1.8, 3.2);
      S.size0 = r * 0.25; S.size1 = r * rnd(0.75, 1.15); S.rot = Math.random() * TAU; S.spin = rnd(-0.3, 0.3);
      S.cell = i & 1 ? CELL.DUST : CELL.SMOKE0 + (i & 3);
      S.c0(dust, 1, 0.62); S.c1(dust, 1.05, 0); S.add0 = S.add1 = 0; S.fadeIn = 0.04; S.fadeOut = 0.6;
      this.smokePool.emit(S);
    }
    // fast low dust shock ring
    this._decal(x, g + 0.06, z, r * 3.0, 0.55, CELL.SHOCK, this._lit(_col3, dust), 1, 0.55 * amount, false, { grow0: 0.08, endAlpha: 0, fadeOut: 0.45 });
  }

  // ------------------------------------------------------------------ API
  muzzleFlash(pos, dir, { scale = 1, color = 0xffc060 } = {}) {
    if (!pos) return;
    const col = _col.set(color ?? 0xffc060);
    if (dir && dir.lengthSq() > 1e-6) _n.copy(dir).normalize(); else _n.set(0, 0, 1);
    const near = this._camDist(pos) < 1.8;
    // the local player's own gun: shape by weapon class (pistol pop, rifle brake, shotgun bloom...)
    const P = (near && MUZZLE[this.ctx.weapons?.current?.def?.class]) || (col.b > col.r ? MUZZLE.energy : MUZZLE.def);
    const s = Math.pow(scale || 1, 0.75) * (near ? 0.4 : 1) * P.s * rnd(0.82, 1.18);
    const shape = Math.random();
    // front-view flower + hot core (1-2 frames)
    S.reset().pos(pos);
    S.life = rnd(0.03, 0.05); S.size0 = 0.42 * s * rnd(0.75, 1.25); S.size1 = S.size0 * 1.1; S.rot = Math.random() * TAU;
    S.cell = P.energy ? CELL.BURST : CELL.FLASH;
    S.c0(col, P.energy ? 2.2 : 3.0, 1); S.c1(col, 1.4, 0);
    this.glow.emit(S);
    this._flash(pos, _col2.copy(col).lerp(_white, 0.5), 0.2 * s * (P.energy ? 2 : 1), P.energy ? 0.06 : 0.035, 3.2, CELL.HAZE);
    // forward cone
    basis(_n, _u, _w);
    if (P.cone > 0) {
      const L = (shape < 0.3 ? 0.7 : 0.45) * s * P.cone * rnd(0.75, 1.3);
      S.reset().pos(pos);
      S.vx = pos.x + _n.x * L; S.vy = pos.y + _n.y * L; S.vz = pos.z + _n.z * L;
      S.mode = MODE.SEGMENT; S.cell = CELL.PETAL; S.life = rnd(0.03, 0.05); S.size0 = 0.2 * s * P.wide * rnd(0.8, 1.2); S.size1 = 0.12 * s * P.wide;
      S.ramp = RAMP.HOTCORE; S.c0(col, 3.0, 1); S.r1 = 0.55; S.a1 = 0;
      this.glow.emit(S);
    }
    // prongs: a ring of 3-5 (open flash) or two/four side vents (muzzle brake)
    const vents = P.vents === 1 || (P.vents === 0.5 && shape > 0.72);
    const prongs = P.prongs === 0 ? 0 : vents ? (P.s > 1.05 ? 4 : 2) : 3 + (Math.random() * 3 | 0), a0 = vents ? 0 : Math.random() * TAU;
    for (let i = 0; i < prongs; i++) {
      const a = a0 + (i / prongs) * TAU + (vents ? (i & 1) * 0.0 : rnd(-0.3, 0.3)), l = (vents ? 0.3 : 0.2) * s * P.wide * rnd(0.6, 1.3);
      _r.copy(_u).multiplyScalar(Math.cos(a)).addScaledVector(_w, Math.sin(a)).addScaledVector(_n, vents ? 0.15 : 0.5).normalize();
      S.reset().pos(pos);
      S.vx = pos.x + _r.x * l; S.vy = pos.y + _r.y * l; S.vz = pos.z + _r.z * l;
      S.mode = MODE.SEGMENT; S.cell = CELL.PETAL; S.life = rnd(0.025, 0.04); S.size0 = 0.09 * s; S.size1 = 0.05 * s;
      S.ramp = RAMP.HOTCORE; S.c0(col, 2.4, 0.85); S.r1 = 0.4; S.a1 = 0;
      this.glow.emit(S);
    }
    // gun smoke that hangs in the air
    _p.copy(pos).addScaledVector(_n, 0.12 * s);
    MUZZLE_PUFF.scale = (near ? 0.14 : 0.3) * Math.max(1, s);
    MUZZLE_PUFF.alpha = (near ? 0.06 : 0.12) * P.smoke;
    this._smokePuffs(_p, scale >= 2 || P.smoke > 1.3 ? 3 : 1, MUZZLE_PUFF);
    const nsp = scale >= 2.5 ? 8 : P.sparks;
    if (nsp) this._sparks(pos, _n, 0.45, this._n(nsp), SPARK_HOT, 5, 12, SPK.muzzle);
    this.lightPool.request(_p.copy(pos).addScaledVector(_n, 0.3), color ?? 0xffc060, (1.8 + s * 1.4) * rnd(0.8, 1.2), 0.05, 4 + s * 3);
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
    const spd = speed || (rail ? 1400 : rnd(280, 380));
    const trailLen = Math.min(dist, rail ? 40 : rnd(2.5, 4.5));
    S.reset().pos(from);
    S.vel(_d.x * spd, _d.y * spd, _d.z * spd);
    S.life = dist / spd; S.mode = MODE.STREAK; S.trail = trailLen / spd; S.cell = CELL.STREAK;
    S.size0 = S.size1 = (rail ? 0.045 : 0.02) * Math.pow(w, 0.8);
    S.ramp = RAMP.HOTCORE; S.c0(col, rail ? 6 : 7, 1); S.r1 = 0.6; S.a1 = 1;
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
      S.c0(_col2.copy(col).lerp(_white, 0.7), 0.7, 0.22); S.c1(WISP, 1, 0);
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
      this._flash(to, col, 0.6 * w, dur, 4, CELL.BURST, Math.random() * TAU);
      this._sparks(to, null, 1, this._n(4), col, 2, 6, SPK.bolt);
      return b;
    }
    const floor = this._ground(to.x, to.z);
    const orbital = w >= 6 && to.y - floor < 2.5;
    // solid laser: hot core + coloured glow + end flares
    const rad = 0.025 * Math.pow(w, 1.5);
    S.reset().pos(from);
    S.vx = to.x; S.vy = to.y; S.vz = to.z;
    S.mode = MODE.SEGMENT; S.cell = CELL.LINE; S.ramp = RAMP.HOTCORE;
    S.life = dur; S.size0 = rad * (orbital ? 4 : 6); S.size1 = rad * 2.5;
    S.c0(col, orbital ? 6 : 5, 1); S.r1 = 1; S.a1 = 0.25; S.fadeOut = 0.3;
    this.glow.emit(S);
    S.ramp = RAMP.LINEAR; S.size0 = rad * (orbital ? 14 : 11); S.size1 = rad * 8;
    S.c0(col, orbital ? 0.9 : 1.4, orbital ? 0.3 : 0.4); S.c1(col, 0.6, 0);
    this.glow.emit(S);
    const camD = this._camDist(to);
    const fs = Math.min(1, Math.max(0.3, camD / 25));
    this._flash(to, col, Math.max(0.35, rad * 8) * (orbital ? fs : 1), dur, 3, CELL.HAZE);
    if (!orbital) this._flash(to, col, Math.max(0.5, rad * 10), Math.min(dur, 0.12), 3, CELL.STAR, Math.random() * TAU);
    if (this._camDist(from) > 2) this._flash(from, col, Math.max(0.25, rad * 8), dur, 3, CELL.GLOW);
    this._sparks(to, orbital ? _UP : null, 1, this._n(3 + Math.min(14, w * 2)), orbital ? SPARK_HOT : col, 2, 5 + w, SPK.laser, floor);
    if (orbital) {
      // grounded orbital strike: lens flash, molten spot, dust kicked out, smoke rising off the strike
      _p.set(to.x, floor + 1.2, to.z);
      this._flash(_p, _col2.copy(col).lerp(_white, 0.6), 6 * fs, 0.1, 1.0, CELL.HAZE);
      this._decal(to.x, floor + 0.07, to.z, rad * 12, dur + 1.6, CELL.GLOW, _col2.setRGB(1, 0.42, 0.12), 3, 0.9, true, DEC.molten);
      this._decal(to.x, floor + 0.04, to.z, rad * 10, 18, CELL.SCORCH, this._lit(_col3, SOOT), 1, 0.85, false, { fadeOut: 0.4 });
      const surf = this._surface(to, _UP);
      this._groundBlast(to.x, floor, to.z, 2.4, surf.dust, 0.8);
      const ns = this._n(5);
      for (let i = 0; i < ns; i++) {
        randUnit(_r);
        S.reset();
        S.x = to.x + _r.x * 0.6; S.y = floor + 0.5; S.z = to.z + _r.z * 0.6;
        S.vel(_r.x * 0.6, rnd(2.5, 4.5), _r.z * 0.6);
        S.drag = 0.9; S.gravity = -0.4; S.floor = floor;
        S.delay = rnd(0.05, dur + 0.2); S.life = rnd(2.5, 4);
        S.size0 = rnd(0.8, 1.2); S.size1 = rnd(3, 4.5); S.rot = Math.random() * TAU; S.spin = rnd(-0.2, 0.2);
        S.cell = CELL.SMOKE0 + (i & 3); S.ramp = RAMP.EMBER;
        S.r0 = 2.4; S.g0 = 0.8; S.b0 = 0.25; S.a0 = 0.7;
        S.r1 = 0.16; S.g1 = 0.15; S.b1 = 0.14; S.a1 = 0.4;
        S.add0 = S.add1 = 0; S.fadeIn = 0.1; S.fadeOut = 0.55;
        this.smokePool.emit(S);
      }
      this.lightPool.request(_p, color ?? 0xff2020, 30 + w * 4, dur + 0.15, 18 + w);
      return null;
    }
    this.lightPool.request(to, color ?? 0xff2020, 5 + w * 3, dur + 0.05, 5 + w * 1.5);
    return null;
  }

  _emitBolt(b) {
    const life = 0.065;
    const len = b.a.distanceTo(b.b);
    const depth = len > 10 ? 5 : len > 3 ? 4 : 3;
    const col = b.col;
    const width = 0.11 * Math.pow(b.w, 0.8);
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
    S.size0 = S.size1 = 0.8 * Math.pow(b.w, 0.7) + len * 0.025;
    S.c0(col, 0.7, 0.3); S.c1(col, 0.5, 0.1);
    this.glow.emit(S);
    this._flash(b.b, col, 0.45 * b.w, life * 1.2, 4, CELL.GLOW);
    _p.addVectors(b.a, b.b).multiplyScalar(0.5);
    this.lightPool.request(_p, b.col, 6 + b.w * 2, 0.08, 7 + len * 0.3, b, 0.6);
  }

  impact(point, normal, kind = 'spark', opts = NOOPT) {
    if (!point) return;
    if (normal && normal.lengthSq() > 1e-6) _n.copy(normal).normalize();
    else _n.subVectors(this.ctx.camera.position, point).normalize();
    const floor = this._ground(point.x, point.z);
    switch (kind) {
      case 'dirt': {
        // world hit: material from the map (ground vs walls) or opts.surface
        const surf = this._surface(point, _n, opts?.surface);
        const far = this._camDist(point) > 45;
        // dust: a fast jet along the normal + a slower lingering puff
        for (let i = 0; i < (far ? 1 : 3); i++) {
          randUnit(_r).multiplyScalar(i === 0 ? 0.25 : 0.6).add(_n).normalize();
          S.reset().pos(point);
          const sp = i === 0 ? rnd(2.5, 4.5) : rnd(0.6, 1.8);
          S.vel(_r.x * sp, _r.y * sp + 0.2, _r.z * sp);
          S.drag = i === 0 ? 5 : 3; S.gravity = 0.5; S.floor = floor;
          S.life = rnd(0.8, 1.5) * surf.puff; S.size0 = rnd(0.06, 0.12); S.size1 = rnd(0.45, 0.8) * surf.puff;
          S.rot = Math.random() * TAU; S.spin = rnd(-0.6, 0.6); S.cell = i === 1 ? CELL.DUST : CELL.SMOKE0 + (Math.random() * 4 | 0);
          S.c0(surf.dust, 1, 0.55); S.c1(surf.dust, 1.05, 0); S.add0 = S.add1 = 0; S.fadeIn = 0.03; S.fadeOut = 0.6;
          this.smokePool.emit(S);
        }
        if (!far) this._chips(point, _n, this._n(5), surf.chip, 0.75, 1.5, 4.5, 0.035, floor);
        if (surf.spark > 0 && Math.random() < surf.spark) {
          this._flash(point, HOT, 0.14, 0.04, 3, CELL.GLOW);
          this._sparks(point, _n, 0.8, this._n(surf.spark >= 1 ? 6 : 3), SPARK_HOT, 3, 9, SPK.metal, floor);
        }
        this._decalOn(point, _n, rnd(0.1, 0.15), rnd(9, 13), CELL.HOLE, this._lit(_col3, surf.mark), 0.92, DEC.mark);
        break;
      }
      case 'energy': {
        const col = _col.setRGB(0.35, 0.85, 1);
        this._flash(point, col, 0.5, 0.08, 4, CELL.BURST, Math.random() * TAU);
        S.reset().pos(point);
        S.life = 0.22; S.size0 = 0.1; S.size1 = 1.0; S.cell = CELL.RING; S.c0(col, 2.5, 0.8); S.c1(col, 1.5, 0);
        this.glow.emit(S);
        this._sparks(point, _n, 0.9, this._n(5), col, 2, 6, SPK.energy, floor);
        this._smokePuffs(point, 1, IMPACT_PUFF);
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
        this._sparks(point, _n, 0.8, 2, SPARK_HOT, 3, 6);
        break;
      }
      case 'metal':
      case 'spark':
      default: {
        // armour / robot hit: a short hot flash, bouncing sparks, a wisp of smoke
        const metal = kind === 'metal';
        this._flash(point, HOT, metal ? 0.22 : 0.16, 0.045, 3.5, CELL.GLOW);
        this._flash(point, HOT, metal ? 0.3 : 0.22, 0.03, 2.2, CELL.FLASH, Math.random() * TAU);
        this._sparks(point, _n, 0.9, this._n(metal ? 9 : 5), SPARK_HOT, 2.5, 10, SPK.metal, floor);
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
    const warm = this._isFiery(col);
    this._sparks(pos, _UP, 1.1, n, warm ? SPARK_HOT : col, 2.5, 7.5, SPK.generic);
    if (count >= 4) this._flash(pos, warm ? HOT : col, 0.25, 0.05, 3.5, CELL.GLOW);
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
      scale: sc, life: dur + 0.8, delay: dur * 0.25, alpha: 0.62, speed: 1.1, rise: 0.7, spread: 0.6,
      c0: _col.setRGB(0.62, 0.61, 0.6), c1: _col2.setRGB(0.55, 0.55, 0.54),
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
    const camD = this._camDist(pos);
    // the closer the camera, the smaller the flash sprites (no white-out)
    const fs = Math.min(1, Math.max(0.25, camD / (r * 3)));
    const surf = this._surface(pos, _UP);

    // light: short bright flash (the fireball keeps lighting the area a moment)
    _p.copy(pos); _p.y = Math.max(pos.y, g + 0.8);
    this.lightPool.request(_p, fiery ? 0xffa060 : col, 9 + r * 5, 0.28 + r * 0.035, r * 4.5);
    if (fiery) {
      // initial flash: soft, short, size-limited near the camera
      this._flash(pos, _col2.setRGB(1, 0.8, 0.55), r * 1.1 * fs, 0.06, 1.6, CELL.HAZE, 0, g);
      // fireball: turbulent procedural flame puffs cooling into soot
      _tint.copy(col); const mx = Math.max(_tint.r, _tint.g, _tint.b, 1e-3); _tint.multiplyScalar(1 / mx).lerp(_white, 0.7);
      const nf = Math.min(22, this._n(8 + r * 2));
      for (let i = 0; i < nf; i++) {
        randUnit(_r); _r.y = _r.y * 0.6 + 0.35; _r.normalize();
        S.reset();
        const off = r * rnd(0, 0.3);
        S.x = pos.x + _r.x * off; S.y = Math.max(g + r * 0.2, pos.y + _r.y * off); S.z = pos.z + _r.z * off;
        const sp = r * rnd(1.4, 3.0);
        S.vel(_r.x * sp, _r.y * sp, _r.z * sp);
        S.drag = 4.5; S.gravity = -r * 0.45; S.floor = g + 0.2;
        S.delay = rnd(0, 0.06);
        S.life = rnd(0.7, 1.25) * (0.85 + r * 0.04);
        S.size0 = r * rnd(0.3, 0.5); S.size1 = r * rnd(0.85, 1.25);
        S.rot = Math.random() * TAU; S.spin = rnd(-0.8, 0.8);
        S.cell = CELL.SMOKE0 + (i & 3); S.ramp = RAMP.FIRE;
        S.c0(_tint, 1, 0.95); S.c1(SOOT, 1, 0.85);
        S.add0 = 0.45; S.add1 = 0.12; S.fadeIn = 0.02; S.fadeOut = 0.4;
        this.glow.emit(S);
      }
      // heavy sooty smoke column: lit by the sun, glowing from the fire underneath at first
      const ns = Math.min(20, this._n(6 + r * 1.6));
      for (let i = 0; i < ns; i++) {
        randUnit(_r);
        S.reset();
        S.x = pos.x + _r.x * r * 0.3; S.y = Math.max(g + r * 0.25, pos.y + Math.abs(_r.y) * r * 0.35); S.z = pos.z + _r.z * r * 0.3;
        S.vel(_r.x * r * 0.3, r * rnd(0.45, 1.0), _r.z * r * 0.3);
        S.drag = 1.0; S.gravity = -0.6; S.floor = g;
        S.delay = rnd(0.12, 0.45);
        S.life = rnd(3.2, 5.5) * (0.8 + r * 0.05);
        S.size0 = r * rnd(0.45, 0.65); S.size1 = r * rnd(1.5, 2.3);
        S.rot = Math.random() * TAU; S.spin = rnd(-0.15, 0.15);
        S.cell = CELL.SMOKE0 + (Math.random() * 4 | 0); S.ramp = RAMP.EMBER;
        S.r0 = 2.6; S.g0 = 0.85; S.b0 = 0.22; S.a0 = 0.82;
        // soot + entrained ground dust: dark warm grey, not ink-black (sun-lit it reads mid-grey)
        const gr = rnd(0.15, 0.22);
        S.r1 = gr * 1.1; S.g1 = gr; S.b1 = gr * 0.88; S.a1 = 0.46;
        S.add0 = S.add1 = 0; S.fadeIn = 0.12; S.fadeOut = 0.55;
        this.smokePool.emit(S);
      }
      // embers drifting
      const ne = this._n(5 + r * 1.5);
      for (let i = 0; i < ne; i++) {
        randUnit(_r);
        S.reset().pos(pos);
        const sp = r * rnd(0.6, 1.6);
        S.vel(_r.x * sp, Math.abs(_r.y) * sp + 1.5, _r.z * sp);
        S.drag = 1.6; S.gravity = -0.5; S.life = rnd(1.4, 2.8); S.delay = rnd(0, 0.2);
        S.size0 = rnd(0.03, 0.06); S.size1 = 0.015; S.cell = CELL.GLOW;
        S.r0 = 4; S.g0 = 1.5; S.b0 = 0.35; S.a0 = 1; S.r1 = 1.6; S.g1 = 0.3; S.b1 = 0.05; S.a1 = 0; S.fadeOut = 0.4;
        this.glow.emit(S);
      }
      this._sparks(pos, _UP, 1.25, Math.min(40, this._n(10 + r * 3)), SPARK_HOT, r * 2, r * 5, SPK.blast, g);
    } else {
      // energy blast (EMS etc.): coloured plasma shell, one fast ring, arcs, faint haze
      this._flash(pos, _col2.copy(col).lerp(_white, 0.5), r * 1.6 * fs, 0.1, 2.0, CELL.HAZE, 0, g);
      const nf = Math.min(20, this._n(6 + r * 1.2));
      for (let i = 0; i < nf; i++) {
        randUnit(_r);
        S.reset().pos(pos);
        const sp = r * rnd(1.5, 3);
        S.vel(_r.x * sp, _r.y * sp * 0.6, _r.z * sp);
        S.drag = 4.5; S.life = rnd(0.3, 0.55); S.size0 = r * rnd(0.2, 0.35); S.size1 = r * rnd(0.5, 0.8);
        S.rot = Math.random() * TAU; S.spin = rnd(-2, 2);
        S.cell = i & 1 ? CELL.BURST : CELL.HAZE;
        S.c0(col, 1.5, 0.4); S.c1(col, 0.8, 0);
        this.glow.emit(S);
      }
      S.reset().pos(pos);
      S.life = 0.22; S.size0 = r * 0.4; S.size1 = r * 2.0; S.cell = CELL.RING; S.floor = g;
      S.c0(col, 1.2, 0.3); S.c1(col, 0.8, 0);
      this.glow.emit(S);
      const na = 3 + (this.density > 0.6 ? 3 : 0);
      for (let k = 0; k < na; k++) {
        randUnit(_r); _r.y = Math.abs(_r.y) * 0.4;
        _q.copy(pos).addScaledVector(_r.normalize(), r * rnd(0.6, 1.0));
        _q.y = Math.max(g + 0.1, _q.y);
        this._boltSegments(pos, _q, col, 0.1, rnd(0.08, 0.18), 3, 0.2, _branch, 4);
      }
      this._sparks(pos, _UP, 1.25, Math.min(24, this._n(6 + r * 2)), col, r * 1.5, r * 4, SPK.blast, g);
      if (nearGround) this._decal(pos.x, g + 0.06, pos.z, r * 2.2, 0.5, CELL.RING, col, 2.2, 0.6, true, { grow0: 0.1, endAlpha: 0, fadeOut: 0.4 });
    }

    if (nearGround) {
      // dust kicked out along the ground, dirt flung, scorch mark
      this._groundBlast(pos.x, g, pos.z, r, surf.dust, fiery ? 1 : 0.7);
      _q.set(pos.x, g + 0.1, pos.z);
      this._chips(_q, _UP, Math.min(24, this._n(8 + r * 2)), surf.chip, 1.1, r * 1.5, r * 3.6, 0.06 + r * 0.008, g);
      this._decal(pos.x, g + 0.035, pos.z, r * rnd(1.3, 1.6), 18, CELL.SCORCH, this._lit(_col2, SOOT), 1, fiery ? 0.92 : 0.6, false, { fadeOut: 0.4 });
      if (fiery) this._decal(pos.x, g + 0.045, pos.z, r * 1.0, 2.4, CELL.GLOW, _col2.setRGB(1, 0.34, 0.07), 2.0, 0.8, true, { endAlpha: 0, endInten: 0.4, fadeOut: 0.25 });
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
      this.shaker.add(Math.max(0, 1 - camD / (r * 8)) * Math.min(1, r / 5) * 1.1, 0.35 + r * 0.04);
    }
    ctx.audio?.play(r > 7 ? 'explosion_big' : r > 3 ? 'explosion' : 'explosion_small', { position: pos });
  }

  _debrisTrail(x, y, z, flags, k) {
    S.reset();
    S.x = x; S.y = y; S.z = z;
    S.vel(rnd(-0.2, 0.2), 0.4, rnd(-0.2, 0.2));
    S.drag = 1; S.gravity = -0.3;
    S.life = rnd(0.8, 1.3); S.size0 = 0.1; S.size1 = rnd(0.4, 0.65) * (1 - k * 0.5);
    S.rot = Math.random() * TAU; S.spin = rnd(-1, 1); S.cell = CELL.SMOKE0 + (Math.random() * 4 | 0);
    S.r0 = S.g0 = S.b0 = 0.12; S.r1 = S.g1 = S.b1 = 0.2; S.a0 = 0.55; S.a1 = 0;
    S.add0 = S.add1 = 0; S.fadeIn = 0.05;
    this.smokePool.emit(S);
    if (flags === 1) {
      S.reset();
      S.x = x; S.y = y; S.z = z;
      S.life = 0.25; S.size0 = 0.22; S.size1 = 0.1; S.cell = CELL.SMOKE0 + (Math.random() * 4 | 0); S.rot = Math.random() * TAU;
      S.ramp = RAMP.FIRE; S.c0(_white, 1, 1); S.c1(SOOT, 1, 0); S.add0 = 1; S.add1 = 0.5;
      this.glow.emit(S);
    }
  }

  /**
   * Extra: one step of a projectile trail at pos (call every frame while it flies).
   * kind 'rocket' (exhaust flame + thick smoke) | 'smoke' (thin grey wisp) | 'plasma' (glow).
   * owner: any object (its `_fxAcc` field stores the emission accumulator).
   */
  trail(pos, kind, dt, owner) {
    if (!pos || !owner) return;
    const rate = kind === 'rocket' ? 55 : kind === 'smoke' ? 22 : 40;
    owner._fxAcc = (owner._fxAcc || 0) + dt * rate * this.density;
    if (!(owner._fxAcc >= 1)) return;
    const n = Math.min(4, owner._fxAcc | 0);
    owner._fxAcc -= n;
    const floor = this._ground(pos.x, pos.z);
    for (let i = 0; i < n; i++) {
      if (kind === 'plasma') {
        S.reset().pos(pos);
        S.life = 0.18; S.size0 = 0.22; S.size1 = 0.05; S.cell = CELL.GLOW; S.rot = 0;
        const c = owner.mesh?.material?.color;
        if (c) { S.r0 = c.r * 0.7; S.g0 = c.g * 0.7; S.b0 = c.b * 0.7; } else { S.r0 = 1; S.g0 = 0.5; S.b0 = 2; }
        S.a0 = 0.8; S.r1 = S.r0 * 0.5; S.g1 = S.g0 * 0.5; S.b1 = S.b0 * 0.5; S.a1 = 0;
        this.glow.emit(S);
        continue;
      }
      const rocket = kind === 'rocket';
      S.reset().pos(pos);
      randUnit(_r);
      S.vel(_r.x * 0.35, _r.y * 0.35 + 0.15, _r.z * 0.35);
      S.drag = 1.2; S.gravity = -0.15; S.floor = floor;
      S.life = rocket ? rnd(1.8, 2.8) : rnd(0.8, 1.3);
      S.size0 = rocket ? 0.14 : 0.06; S.size1 = rocket ? rnd(0.9, 1.4) : rnd(0.3, 0.5);
      S.rot = Math.random() * TAU; S.spin = rnd(-0.5, 0.5);
      S.cell = CELL.SMOKE0 + (Math.random() * 4 | 0);
      S.c0(TRAIL_SMOKE, 1, rocket ? 0.55 : 0.25); S.c1(TRAIL_SMOKE, 1, 0);
      S.add0 = S.add1 = 0; S.fadeIn = 0.05; S.fadeOut = 0.6;
      this.smokePool.emit(S);
      if (rocket) {
        S.reset().pos(pos);
        S.life = 0.07; S.size0 = 0.35; S.size1 = 0.12; S.cell = CELL.FLASH; S.rot = Math.random() * TAU;
        S.r0 = 4; S.g0 = 2.2; S.b0 = 0.8; S.a0 = 0.9; S.r1 = 2; S.g1 = 0.6; S.b1 = 0.1; S.a1 = 0;
        this.glow.emit(S);
      }
    }
  }

  fire(pos, radius = 5, duration = 10) {
    if (!pos) return;
    const r = Math.max(0.5, radius || 5), dur = Math.max(0.5, duration || 10);
    const g = this._ground(pos.x, pos.z);
    const f = { x: pos.x, y: g, z: pos.z, r, dur, t: 0, acc: 0, sacc: 0, eacc: 0, gacc: 0, bacc: 0, key: {} };
    this.fires.push(f);
    this._decal(f.x, g + 0.035, f.z, r * 2.2, dur + 12, CELL.SCORCH, this._lit(_col, SOOT, 0.5), 1, 0.92, false, { fadeIn: 0.04, fadeOut: 0.25 });
    this._decal(f.x, g + 0.05, f.z, r * 2.2, dur, CELL.HAZE, _col.setRGB(1, 0.3, 0.06), 1.4, 0.55, true, { fadeIn: 0.04, fadeOut: 0.15 });
    this._decal(f.x, g + 0.055, f.z, r * 1.3, dur * 0.85, CELL.GLOW, _col.setRGB(1, 0.45, 0.12), 1.8, 0.5, true, { fadeIn: 0.05, fadeOut: 0.25 });
  }

  _updateFire(f, dt) {
    f.t += dt;
    const ramp = Math.min(1, f.t / 0.3) * Math.min(1, (f.dur - f.t) / 1.5);
    const r = f.r;
    // flame tongues: tall turbulent flames (procedural shading) that cool into soot
    f.acc += dt * Math.min(170, 18 + r * r * 2.6) * this.density * ramp;
    while (f.acc >= 1) {
      f.acc -= 1;
      const rr = r * Math.sqrt(Math.random()) * 0.92, a = Math.random() * TAU;
      const edge = rr / r, core = 1 - edge;
      S.reset();
      S.x = f.x + Math.cos(a) * rr; S.y = f.y + 0.05; S.z = f.z + Math.sin(a) * rr;
      S.vel(rnd(-0.25, 0.25), rnd(0.9, 1.9) * (0.8 + core * 0.6), rnd(-0.25, 0.25));
      S.drag = 0.6; S.gravity = -2.0; S.floor = f.y;
      S.life = rnd(0.5, 0.9) * (0.8 + core * 0.5);
      S.size0 = rnd(1.1, 1.9) * (0.55 + core * 0.75); S.size1 = S.size0 * 0.55;
      S.trail = rnd(1.5, 2.2);   // aspect: tall tongues
      S.rot = rnd(-0.12, 0.12); S.spin = rnd(-0.2, 0.2);
      S.cell = Math.random() < 0.5 ? CELL.FLAME0 : CELL.FLAME1; S.ramp = RAMP.FIRE;
      S.r0 = 1; S.g0 = 0.88; S.b0 = 0.8; S.a0 = 0.75;
      S.c1(SOOT, 1, 0.0);
      S.add0 = 0.7; S.add1 = 0.5; S.fadeIn = 0.08; S.fadeOut = 0.35;
      this.glow.emit(S);
    }
    // rolling flame billows that cool into black smoke
    f.bacc += dt * Math.min(30, 4 + r * 2.0) * this.density * ramp;
    while (f.bacc >= 1) {
      f.bacc -= 1;
      const rr = r * Math.sqrt(Math.random()) * 0.8, a = Math.random() * TAU;
      S.reset();
      S.x = f.x + Math.cos(a) * rr; S.y = f.y + rnd(0.6, 1.2); S.z = f.z + Math.sin(a) * rr;
      S.vel(rnd(-0.4, 0.4), rnd(1.8, 3), rnd(-0.4, 0.4));
      S.drag = 0.8; S.gravity = -0.8; S.floor = f.y;
      S.life = rnd(0.9, 1.4); S.size0 = rnd(0.9, 1.4); S.size1 = rnd(2.2, 3.2);
      S.rot = Math.random() * TAU; S.spin = rnd(-0.6, 0.6);
      S.cell = CELL.SMOKE0 + (Math.random() * 4 | 0); S.ramp = RAMP.FIRE;
      S.r0 = 0.85; S.g0 = 0.8; S.b0 = 0.75; S.a0 = 0.8;
      S.c1(SOOT, 1, 0.55);
      S.add0 = 0.6; S.add1 = 0; S.fadeIn = 0.12; S.fadeOut = 0.4;
      this.glow.emit(S);
    }
    // low glow hugging the burning ground
    f.gacc += dt * (4 + r * 1.5) * ramp;
    while (f.gacc >= 1) {
      f.gacc -= 1;
      const rr = r * Math.sqrt(Math.random()) * 0.8, a = Math.random() * TAU;
      S.reset();
      S.x = f.x + Math.cos(a) * rr; S.y = f.y + 0.3; S.z = f.z + Math.sin(a) * rr;
      S.vel(0, 0.3, 0); S.life = rnd(0.35, 0.6); S.size0 = rnd(1.6, 2.6); S.size1 = S.size0 * 1.2; S.floor = f.y - 0.5;
      S.cell = CELL.HAZE; S.r0 = 1.3; S.g0 = 0.42; S.b0 = 0.08; S.a0 = 0.4; S.r1 = 1.0; S.g1 = 0.25; S.b1 = 0.05; S.a1 = 0;
      S.fadeIn = 0.3;
      this.glow.emit(S);
    }
    // thick black smoke rising over the area, under-lit by the flames
    f.sacc += dt * Math.min(14, 3.5 + r * 1.4) * this.density * ramp;
    while (f.sacc >= 1) {
      f.sacc -= 1;
      const rr = r * Math.sqrt(Math.random()) * 0.7, a = Math.random() * TAU;
      S.reset();
      S.x = f.x + Math.cos(a) * rr; S.y = f.y + rnd(1.8, 2.8); S.z = f.z + Math.sin(a) * rr;
      S.vel(rnd(-0.4, 0.4), rnd(1.6, 2.8), rnd(-0.4, 0.4));
      S.drag = 0.45; S.gravity = -0.25; S.floor = f.y;
      S.life = rnd(3.5, 5.5); S.size0 = rnd(1.0, 1.6); S.size1 = rnd(3.5, 5) + r * 0.35;
      S.rot = Math.random() * TAU; S.spin = rnd(-0.15, 0.15); S.cell = CELL.SMOKE0 + (Math.random() * 4 | 0);
      S.ramp = RAMP.EMBER;
      S.r0 = 1.0; S.g0 = 0.3; S.b0 = 0.07; S.a0 = 0.8;
      S.r1 = 0.075; S.g1 = 0.07; S.b1 = 0.066; S.a1 = 0.5;
      S.add0 = S.add1 = 0; S.fadeIn = 0.1; S.fadeOut = 0.5;
      this.smokePool.emit(S);
    }
    // embers
    f.eacc += dt * (5 + r * 1.2) * this.density * ramp;
    while (f.eacc >= 1) {
      f.eacc -= 1;
      const rr = r * Math.sqrt(Math.random()), a = Math.random() * TAU;
      S.reset();
      S.x = f.x + Math.cos(a) * rr; S.y = f.y + 0.5; S.z = f.z + Math.sin(a) * rr;
      S.vel(rnd(-1, 1), rnd(2.5, 5), rnd(-1, 1));
      S.drag = 1.2; S.gravity = -0.4; S.life = rnd(1.2, 2.4);
      S.size0 = rnd(0.03, 0.06); S.size1 = 0.012; S.cell = CELL.GLOW;
      S.r0 = 5; S.g0 = 1.8; S.b0 = 0.4; S.a0 = 1; S.r1 = 2; S.g1 = 0.4; S.b1 = 0.06; S.a1 = 0; S.fadeOut = 0.4;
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
    return { fires: this.fires.length, bolts: this.bolts.length, chunks: this.chunks.liveCount, glowHigh: this.glow.high, smokeHigh: this.smokePool.high, decalHigh: this.decals.high, lights: this.lights.length, soft: this.shared.uSoft.value };
  }

  /** projectile smoke / glow trails (also for co-op cosmetic replicas) */
  _projectileTrails(dt) {
    const list = this.ctx.projectiles?.list;
    if (!list || !(dt > 0)) return;
    for (let i = 0; i < list.length; i++) {
      const p = list[i];
      if (!p.alive || !p.position) continue;
      const v = p.visual;
      if (v === 'rocket' || v === 'mortar' || v === 'shell') this.trail(p.position, v === 'rocket' ? 'rocket' : 'smoke', dt, p);
      else if (v === 'grenade' || v === 'frag') this.trail(p.position, 'smoke', dt * 0.5, p);
      else if (v === 'plasma') this.trail(p.position, 'plasma', dt, p);
    }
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
    this._projectileTrails(dt);
    this.chunks.update(dt, this._onTrail);
    for (const p of this.pools) p.update(dt);
    this.lightPool.update(dt);
    this.shaker.update(dt);
    this.numbers.update(dt);
  }

  dispose() {
    this._offQ?.();
    this.ctx.scene.remove(this.group);
    for (const p of this.pools) p.dispose();
    this.chunks.dispose();
    this.lightPool.dispose();
    this.numbers.dispose();
    this.fires.length = 0; this.bolts.length = 0;
  }
}
