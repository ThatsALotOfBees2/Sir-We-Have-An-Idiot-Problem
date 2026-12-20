// CPU-simulated rigid bits rendered with InstancedMesh: explosion debris
// (several hard-surface chunk shapes, lit PBR, optional smoke/fire trails)
// and ejected brass casings. Gravity, ground bounce with friction, tumbling,
// shrink-out at end of life. Fixed-size pools, swap-remove, no allocation.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(), _p = new THREE.Vector3();
const _c = new THREE.Color();

function jitter(geo, amt, seed) {
  const p = geo.getAttribute('position');
  let s = seed;
  const r = () => ((s = (s * 16807) % 2147483647) / 2147483647 - 0.5);
  // weld-aware jitter: same position -> same offset
  const map = new Map();
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    let o = map.get(key);
    if (!o) { o = [r() * amt, r() * amt, r() * amt]; map.set(key, o); }
    p.setXYZ(i, p.getX(i) + o[0], p.getY(i) + o[1], p.getZ(i) + o[2]);
  }
  geo.computeVertexNormals();
  return geo;
}

function chunkGeometries() {
  // 0: rock / concrete lump
  const rock = jitter(new THREE.IcosahedronGeometry(0.5, 0), 0.28, 7);
  // 1: bent armour plate with a rib
  const plate = new RoundedBoxGeometry(1, 0.16, 0.7, 1, 0.04);
  plate.rotateZ(0.25);
  const rib = new THREE.BoxGeometry(0.9, 0.12, 0.12); rib.translate(0.02, 0.12, 0.2); rib.rotateZ(0.25);
  const ni = (g) => (g.index ? g.toNonIndexed() : g);
  const plateG = mergeGeometries([ni(plate), ni(rib)]);
  plateG.computeVertexNormals();
  // 2: mechanical bit: piston / cylinder with flange
  const cyl = new THREE.CylinderGeometry(0.22, 0.22, 0.9, 8, 1);
  const fl = new THREE.CylinderGeometry(0.36, 0.36, 0.14, 8, 1); fl.translate(0, 0.35, 0);
  const rod = new THREE.CylinderGeometry(0.09, 0.09, 0.6, 6, 1); rod.translate(0, -0.65, 0);
  const mech = mergeGeometries([cyl.toNonIndexed(), fl.toNonIndexed(), rod.toNonIndexed()]);
  mech.rotateZ(Math.PI / 2);
  // 3: twisted shard (sheet metal)
  const shard = jitter(new THREE.TetrahedronGeometry(0.55, 0), 0.15, 3);
  shard.scale(1.3, 0.45, 0.9);
  return [rock, plateG, mech, shard];
}

function casingGeometry() {
  // bottle-neck brass case along +Z, ~2.6 cm long (scaled up slightly so it reads)
  const pts = [];
  const prof = [[0, 0], [0.0062, 0], [0.0066, 0.001], [0.0058, 0.0018], [0.0062, 0.0026], [0.0062, 0.017], [0.0046, 0.021], [0.0042, 0.026], [0.0036, 0.026]];
  for (const [r, y] of prof) pts.push(new THREE.Vector2(r, y));
  const g = new THREE.LatheGeometry(pts, 8);
  g.translate(0, -0.013, 0);
  g.rotateX(Math.PI / 2);
  g.scale(1.6, 1.6, 1.6);
  return g;
}

class ChunkPool {
  constructor(geo, mat, capacity, scene, rad = 0.25) {
    this.cap = capacity;
    this.rad = rad;
    this.mesh = new THREE.InstancedMesh(geo, mat, capacity);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = false;
    this.mesh.receiveShadow = false;
    this.mesh.setColorAt(0, _c.set(0xffffff));
    scene.add(this.mesh);
    const n = capacity;
    this.p = new Float32Array(n * 3); this.v = new Float32Array(n * 3);
    this.r = new Float32Array(n * 3); this.w = new Float32Array(n * 3);
    this.sc = new Float32Array(n); this.t = new Float32Array(n); this.life = new Float32Array(n);
    this.floor = new Float32Array(n); this.flags = new Uint8Array(n); this.trailT = new Float32Array(n);
    this.col = new Float32Array(n * 3);
    this.count = 0;
  }
  /** returns slot index or -1 (replaces the oldest-ish slot 0 when full) */
  add(x, y, z, vx, vy, vz, scale, life, floor, color, flags = 0) {
    let i = this.count;
    if (i >= this.cap) i = Math.floor(Math.random() * this.cap); else this.count++;
    const j = i * 3;
    this.p[j] = x; this.p[j + 1] = y; this.p[j + 2] = z;
    this.v[j] = vx; this.v[j + 1] = vy; this.v[j + 2] = vz;
    this.r[j] = Math.random() * 6.28; this.r[j + 1] = Math.random() * 6.28; this.r[j + 2] = Math.random() * 6.28;
    const spin = 6 + Math.random() * 14;
    this.w[j] = (Math.random() - 0.5) * spin; this.w[j + 1] = (Math.random() - 0.5) * spin; this.w[j + 2] = (Math.random() - 0.5) * spin;
    this.sc[i] = scale; this.t[i] = 0; this.life[i] = life; this.floor[i] = floor; this.flags[i] = flags; this.trailT[i] = 0;
    this.col[j] = color.r; this.col[j + 1] = color.g; this.col[j + 2] = color.b;
    this.mesh.setColorAt(i, color);
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    return i;
  }
  _remove(i) {
    const last = --this.count;
    if (i !== last) {
      const j = i * 3, k = last * 3;
      for (let a = 0; a < 3; a++) {
        this.p[j + a] = this.p[k + a]; this.v[j + a] = this.v[k + a]; this.r[j + a] = this.r[k + a]; this.w[j + a] = this.w[k + a]; this.col[j + a] = this.col[k + a];
      }
      this.sc[i] = this.sc[last]; this.t[i] = this.t[last]; this.life[i] = this.life[last]; this.floor[i] = this.floor[last];
      this.flags[i] = this.flags[last]; this.trailT[i] = this.trailT[last];
      _c.setRGB(this.col[j], this.col[j + 1], this.col[j + 2]);
      this.mesh.setColorAt(i, _c);
      if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
    }
  }
  /** onTrail(x,y,z,flags, speed) called ~every 45 ms for flagged chunks in flight */
  update(dt, gravity, bounce, friction, onTrail) {
    for (let i = this.count - 1; i >= 0; i--) {
      this.t[i] += dt;
      if (this.t[i] >= this.life[i]) { this._remove(i); continue; }
      const j = i * 3;
      const p = this.p, v = this.v;
      v[j + 1] -= gravity * dt;
      p[j] += v[j] * dt; p[j + 1] += v[j + 1] * dt; p[j + 2] += v[j + 2] * dt;
      const fl = this.floor[i] + this.sc[i] * this.rad;
      let ws = 1;
      if (p[j + 1] < fl) {
        p[j + 1] = fl;
        if (v[j + 1] < 0) {
          v[j + 1] = -v[j + 1] * bounce;
          v[j] *= friction; v[j + 2] *= friction;
          this.w[j] *= 0.6; this.w[j + 1] *= 0.6; this.w[j + 2] *= 0.6;
          if (v[j + 1] < 0.6) { v[j + 1] = 0; ws = 0.92; v[j] *= 0.9; v[j + 2] *= 0.9; }
        }
      }
      if (ws < 1) { this.w[j] *= ws; this.w[j + 1] *= ws; this.w[j + 2] *= ws; }
      this.r[j] += this.w[j] * dt; this.r[j + 1] += this.w[j + 1] * dt; this.r[j + 2] += this.w[j + 2] * dt;
      if (this.flags[i] && onTrail) {
        this.trailT[i] -= dt;
        if (this.trailT[i] <= 0 && this.t[i] < this.life[i] * 0.6) {
          this.trailT[i] = 0.045;
          const sp = Math.abs(v[j]) + Math.abs(v[j + 1]) + Math.abs(v[j + 2]);
          if (sp > 1.5) onTrail(p[j], p[j + 1], p[j + 2], this.flags[i], this.t[i] / this.life[i]);
        }
      }
      const k = this.t[i] / this.life[i];
      const s = this.sc[i] * (k > 0.8 ? 1 - (k - 0.8) / 0.2 : 1);
      _e.set(this.r[j], this.r[j + 1], this.r[j + 2]);
      _q.setFromEuler(_e);
      _s.set(s, s, s);
      _p.set(p[j], p[j + 1], p[j + 2]);
      _m.compose(_p, _q, _s);
      this.mesh.setMatrixAt(i, _m);
    }
    this.mesh.count = this.count;
    if (this.count) this.mesh.instanceMatrix.needsUpdate = true;
  }
  clear() { this.count = 0; this.mesh.count = 0; }
  dispose() { this.mesh.parent?.remove(this.mesh); this.mesh.dispose(); }
}

export class Chunks {
  constructor(scene, { debrisCap = 64, casingCap = 48 } = {}) {
    this.geos = chunkGeometries();
    this.debrisMat = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.3, roughness: 0.72, flatShading: true });
    this.debris = this.geos.map((g, idx) => new ChunkPool(g, this.debrisMat, Math.max(8, Math.round(debrisCap / 4)), scene));
    this.casingGeo = casingGeometry();
    this.casingMat = new THREE.MeshStandardMaterial({ color: 0xd8a24a, metalness: 1.0, roughness: 0.28 });
    this.casings = new ChunkPool(this.casingGeo, this.casingMat, casingCap, scene, 0.009);
    this.white = new THREE.Color(1, 1, 1);
  }
  /** spawn one debris chunk */
  addDebris(x, y, z, vx, vy, vz, scale, life, floor, color, flags = 0, shape = -1) {
    const pool = this.debris[shape >= 0 ? shape : Math.floor(Math.random() * this.debris.length)];
    pool.add(x, y, z, vx, vy, vz, scale, life, floor, color, flags);
  }
  addCasing(x, y, z, vx, vy, vz, floor) {
    this.casings.add(x, y, z, vx, vy, vz, 1, 1.6 + Math.random() * 0.6, floor, this.white, 0);
  }
  update(dt, onTrail) {
    for (const p of this.debris) p.update(dt, 18, 0.32, 0.6, onTrail);
    this.casings.update(dt, 14, 0.45, 0.7, null);
  }
  get liveCount() { let n = this.casings.count; for (const p of this.debris) n += p.count; return n; }
  clear() { for (const p of this.debris) p.clear(); this.casings.clear(); }
  dispose() {
    for (const p of this.debris) p.dispose();
    this.casings.dispose();
    for (const g of this.geos) g.dispose();
    this.casingGeo.dispose();
    this.debrisMat.dispose(); this.casingMat.dispose();
  }
}
