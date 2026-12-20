// Beacon-in-hand preview (graft from the "Holo Command" mockup): a dotted 3D throw arc from
// the camera and a landing ring sized to the call-in's effect radius. Drawn in ctx.scene,
// only while a beacon is in hand. All buffers are allocated once and reused.
//
// The throw mirrors Stratagems._throw / _updateBeacons (src/game/Stratagems.js; they are not
// exported, keep in sync): start = camera + dir * 0.6, velocity = dir * 16 + (0, 3.5, 0),
// gravity 20 m/s², walls (normal.y < 0.5) bounce at 30 %, lands on world.groundHeight.
import * as THREE from 'three';

const THROW_SPEED = 16, THROW_UP = 3.5, GRAVITY = 20, START_OFFSET = 0.6;
const STEP = 1 / 30, MAX_STEPS = 90, DOTS = 64;
const COLOR = 0xff8a1e;
const _p = new THREE.Vector3(), _v = new THREE.Vector3(), _d = new THREE.Vector3(), _n = new THREE.Vector3(), _path = [];
for (let i = 0; i <= MAX_STEPS; i++) _path.push(new THREE.Vector3());

/** Effect radius shown by the landing ring (metres). */
function ringRadius(def) {
  const p = def.params || {};
  if (p.radius) return p.radius;
  if (def.kind === 'turret') return 1.6;
  if (p.splashRadius) return p.splashRadius;
  return 2.5;
}

export class ThrowArc {
  constructor(ctx) {
    this.ctx = ctx;
    this.group = new THREE.Group();
    this.group.name = 'throw-arc';
    this.group.visible = false;
    this.group.renderOrder = 999;
    const common = { color: COLOR, transparent: true, depthWrite: false, fog: false, toneMapped: false };
    // arc: points (constant pixel size reads at any distance) + a faint line
    this.pos = new Float32Array(DOTS * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    this.dots = new THREE.Points(g, new THREE.PointsMaterial({ ...common, size: 5, sizeAttenuation: false, opacity: 0.95, depthTest: false }));
    this.line = new THREE.Line(g, new THREE.LineBasicMaterial({ ...common, opacity: 0.35, depthTest: false }));
    this.dots.frustumCulled = this.line.frustumCulled = false;
    this.dots.renderOrder = this.line.renderOrder = 999;
    // landing: outer ring = effect radius, inner disc + centre ring
    const flat = (geo) => { geo.rotateX(-Math.PI / 2); return geo; };
    this.ring = new THREE.Mesh(flat(new THREE.RingGeometry(0.94, 1, 64)), new THREE.MeshBasicMaterial({ ...common, opacity: 0.9, side: THREE.DoubleSide }));
    this.disc = new THREE.Mesh(flat(new THREE.CircleGeometry(1, 48)), new THREE.MeshBasicMaterial({ ...common, opacity: 0.12, side: THREE.DoubleSide }));
    this.core = new THREE.Mesh(flat(new THREE.RingGeometry(0.22, 0.32, 24)), new THREE.MeshBasicMaterial({ ...common, opacity: 1, side: THREE.DoubleSide, depthTest: false }));
    this.landing = new THREE.Group();
    this.landing.add(this.ring, this.disc, this.core);
    for (const m of [this.ring, this.disc, this.core]) m.renderOrder = 998;
    this.group.add(this.line, this.dots, this.landing);
    ctx.scene.add(this.group);
    this.t = 0;
  }

  /** def = STRATAGEMS entry while a beacon is in hand, else null. */
  update(def) {
    if (!def) { this._valid = false; if (this.group.visible) this.group.visible = false; return; }
    const ctx = this.ctx, world = ctx.world, cam = ctx.camera;
    this.group.visible = true;
    this.t += ctx.time?.dt || 0.016;
    cam.getWorldPosition(_p); cam.getWorldDirection(_d);
    // the trajectory only changes with the view: skip the ~90 world raycasts while it holds still
    // (forced every 0.25 s so moving props / gates breaking still show up)
    this._age = (this._age || 0) + (ctx.time?.dt || 0.016);
    if (this._valid && this._age < 0.25 && _p.distanceToSquared(this._lp) < 0.0004 && _d.dot(this._ld) > 0.99995 && this._def === def) { this.ring.scale.setScalar(this._r * (1 + Math.sin(this.t * 6) * 0.03)); return; }
    (this._lp ||= _p.clone()).copy(_p); (this._ld ||= _d.clone()).copy(_d); this._valid = true; this._age = 0; this._def = def;
    _p.addScaledVector(_d, START_OFFSET);
    _v.copy(_d).multiplyScalar(THROW_SPEED); _v.y += THROW_UP;
    let n = 0;
    _path[n++].copy(_p);
    for (let i = 0; i < MAX_STEPS; i++) {
      _v.y -= GRAVITY * STEP;
      const len = _v.length(), step = len * STEP;
      _n.copy(_v).divideScalar(len || 1);
      const hit = world.raycast?.(_p, _n, step + 0.1);
      if (hit && hit.normal.y < 0.5) { _p.copy(hit.point).addScaledVector(hit.normal, 0.15); _v.reflect(hit.normal).multiplyScalar(0.3); }
      else _p.addScaledVector(_v, STEP);
      const gh = world.groundHeight(_p.x, _p.z);
      if (_p.y <= gh) { _p.y = gh; _path[n++].copy(_p); break; }
      _path[n++].copy(_p);
    }
    // resample the path into DOTS evenly spaced points (by index; steps are evenly timed)
    const last = n - 1;
    for (let i = 0; i < DOTS; i++) {
      const f = (i / (DOTS - 1)) * last, a = Math.floor(f), b = Math.min(last, a + 1), k = f - a;
      const A = _path[a], B = _path[b];
      this.pos[i * 3] = A.x + (B.x - A.x) * k; this.pos[i * 3 + 1] = A.y + (B.y - A.y) * k; this.pos[i * 3 + 2] = A.z + (B.z - A.z) * k;
    }
    this.dots.geometry.attributes.position.needsUpdate = true;
    const end = _path[last];
    const r = this._r = ringRadius(def);
    this.landing.position.set(end.x, end.y + 0.06, end.z);
    const pulse = 1 + Math.sin(this.t * 6) * 0.03;
    this.ring.scale.setScalar(r * pulse); this.disc.scale.setScalar(r);
  }

  dispose() {
    this.group.removeFromParent();
    this.dots.geometry.dispose();
    for (const m of [this.dots, this.line, this.ring, this.disc, this.core]) { m.material.dispose(); if (m !== this.line && m !== this.dots) m.geometry.dispose(); }
  }
}
