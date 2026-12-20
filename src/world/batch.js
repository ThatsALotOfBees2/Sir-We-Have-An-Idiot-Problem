// Static geometry batching (merge per material per spatial cell), raycast
// proxies and simple 2D colliders for the world.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const _m = new THREE.Matrix4();
const _v = new THREE.Vector3();

/** Prepare a geometry for merging: non-indexed, position/normal/uv (+color, +aSway). */
function normalizeGeo(src, matrix, mat, opts) {
  let g = src.index ? src.toNonIndexed() : src.clone();
  for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv', 'color', 'aSway'].includes(k)) g.deleteAttribute(k);
  if (!g.attributes.normal) g.computeVertexNormals();
  const n = g.attributes.position.count;
  if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(n * 2), 2));
  if (mat.userData.sway) {
    if (opts.swayConst != null) {
      g.setAttribute('aSway', new THREE.Float32BufferAttribute(new Float32Array(n).fill(opts.swayConst), 1));
    } else if (!g.attributes.aSway) {
      const a = new Float32Array(n), p = g.attributes.position;
      const h = opts.swayHeight || 1, base = opts.swayBase || 0;
      for (let i = 0; i < n; i++) a[i] = Math.max(0, Math.min(1.5, (p.getY(i) - base) / h)) * (opts.sway ?? 1);
      g.setAttribute('aSway', new THREE.Float32BufferAttribute(a, 1));
    }
  } else if (g.attributes.aSway) g.deleteAttribute('aSway');
  if (mat.vertexColors) {
    if (!g.attributes.color || opts.color) {
      const c = new Float32Array(n * 3);
      const col = opts.color || _white;
      for (let i = 0; i < n; i++) { c[i * 3] = col.r; c[i * 3 + 1] = col.g; c[i * 3 + 2] = col.b; }
      g.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
    }
  } else if (g.attributes.color) g.deleteAttribute('color');
  if (matrix) g.applyMatrix4(matrix);
  return g;
}
const _white = new THREE.Color(1, 1, 1);

export class Batcher {
  constructor(cell = 90, { farCell = 260, tintMats = {} } = {}) {
    this.cell = cell; this.farCell = farCell; this.buckets = new Map(); this.mats = new Set();
    /** {glow, neon, paint}: shared vertex-coloured materials that replace tinted variants (fewer draw calls). */
    this.tintMats = tintMats;
  }

  /** Add geo (local space) with material at transform matrix (or position/rotationY/scale shorthand). */
  add(geo, mat, matrix, opts = {}) {
    const tk = mat.userData.tintKey;
    if (tk && this.tintMats[tk]) { opts = { ...opts, color: mat.userData.tint }; mat = this.tintMats[tk]; }
    const g = normalizeGeo(geo, matrix, mat, opts);
    g.computeBoundingSphere();
    const c = g.boundingSphere.center;
    const cs = opts.far ? this.farCell : this.cell;
    const key = `${mat.uuid}|${opts.cellKey ?? `${opts.far ? 'f' : ''}${Math.floor(c.x / cs)},${Math.floor(c.z / cs)}`}`;
    let b = this.buckets.get(key);
    if (!b) { b = { mat, geos: [], verts: 0 }; this.buckets.set(key, b); }
    b.geos.push(g); b.verts += g.attributes.position.count;
    this.mats.add(mat);
    return g;
  }

  /** Shorthand: place at (x,y,z) with yaw and uniform/vec scale. */
  place(geo, mat, x, y, z, yaw = 0, s = 1, opts) {
    _m.makeRotationY(yaw);
    if (typeof s === 'number') _m.scale(_v.set(s, s, s)); else _m.scale(s);
    _m.setPosition(x, y, z);
    return this.add(geo, mat, _m, opts);
  }

  build(parent, { shadows = true } = {}) {
    const meshes = [];
    for (const b of this.buckets.values()) {
      // split very large buckets to keep 16-bit friendly-ish chunks / culling
      const merged = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos, false);
      if (b.geos.length > 1) for (const g of b.geos) g.dispose();
      if (!merged) continue;
      merged.computeBoundingSphere();
      merged.computeBoundingBox();
      const mesh = new THREE.Mesh(merged, b.mat);
      mesh.matrixAutoUpdate = false;
      const ns = b.mat.userData.noShadow;
      mesh.castShadow = shadows && !ns && !b.mat.transparent;
      mesh.receiveShadow = !ns && !(b.mat.isMeshBasicMaterial || b.mat.isShaderMaterial);
      parent.add(mesh);
      meshes.push(mesh);
    }
    this.buckets.clear();
    return meshes;
  }
}

/** Collision-only triangle soup chunked per cell, used by World.raycast (never rendered). */
export class ProxySet {
  constructor(cell = 30) {
    this.cell = cell; this.buckets = new Map(); this.meshes = [];
    this.mat = new THREE.MeshBasicMaterial({ side: THREE.DoubleSide });
  }
  add(geo, matrix) {
    const g = (geo.index ? geo.toNonIndexed() : geo.clone());
    for (const k of Object.keys(g.attributes)) if (k !== 'position') g.deleteAttribute(k);
    if (matrix) g.applyMatrix4(matrix);
    g.computeBoundingSphere();
    const c = g.boundingSphere.center;
    const key = `${Math.floor(c.x / this.cell)},${Math.floor(c.z / this.cell)}`;
    let b = this.buckets.get(key);
    if (!b) this.buckets.set(key, (b = []));
    b.push(g);
  }
  box(cx, cy, cz, sx, sy, sz, yaw = 0) {
    _m.makeRotationY(yaw); _m.scale(_v.set(sx, sy, sz)); _m.setPosition(cx, cy, cz);
    this.add(UNIT_BOX, _m);
  }
  cyl(cx, cy, cz, r, h) {
    _m.makeScale(r, h, r); _m.setPosition(cx, cy, cz);
    this.add(UNIT_CYL, _m);
  }
  build() {
    for (const b of this.buckets.values()) {
      const g = b.length === 1 ? b[0] : mergeGeometries(b, false);
      if (b.length > 1) b.forEach((x) => x.dispose());
      g.computeBoundingSphere(); g.computeBoundingBox();
      const m = new THREE.Mesh(g, this.mat);
      m.updateMatrixWorld(true);
      m.userData.proxy = true;
      this.meshes.push(m);
    }
    this.buckets.clear();
    return this.meshes;
  }
  dispose() { for (const m of this.meshes) m.geometry.dispose(); this.mat.dispose(); }
}
const UNIT_BOX = new THREE.BoxGeometry(1, 1, 1);
const UNIT_CYL = new THREE.CylinderGeometry(1, 1, 1, 8);

/**
 * 2D colliders in a spatial hash. Circles {x,z,r,top} and oriented boxes {x,z,hx,hz,yaw,top}.
 * top = height of the obstacle (player can stand on it if he is above top - 0.3).
 */
export class Colliders {
  constructor(cell = 4) { this.cell = cell; this.map = new Map(); this.list = []; }
  _key(ix, iz) { return ix * 73856093 ^ iz * 19349663; }
  _insert(c, minX, minZ, maxX, maxZ) {
    const s = this.cell;
    for (let ix = Math.floor(minX / s); ix <= Math.floor(maxX / s); ix++) for (let iz = Math.floor(minZ / s); iz <= Math.floor(maxZ / s); iz++) {
      const k = this._key(ix, iz);
      let a = this.map.get(k);
      if (!a) this.map.set(k, (a = []));
      a.push(c);
    }
    this.list.push(c);
  }
  circle(x, z, r, top = 10) {
    const c = { type: 0, x, z, r, top };
    this._insert(c, x - r - 1, z - r - 1, x + r + 1, z + r + 1);
    return c;
  }
  box(x, z, hx, hz, yaw = 0, top = 10) {
    const c = { type: 1, x, z, hx, hz, cos: Math.cos(yaw), sin: Math.sin(yaw), top };
    const R = Math.hypot(hx, hz) + 1;
    this._insert(c, x - R, z - R, x + R, z + R);
    return c;
  }
  query(x, z) { return this.map.get(this._key(Math.floor(x / this.cell), Math.floor(z / this.cell))); }

  /** Push p (Vector3, feet) out of obstacles it is not standing on top of. */
  resolve(p, radius) {
    const arr = this.query(p.x, p.z);
    if (!arr) return;
    for (let i = 0; i < arr.length; i++) {
      const c = arr[i];
      if (p.y >= c.top - 0.3) continue;
      if (c.type === 0) {
        const dx = p.x - c.x, dz = p.z - c.z;
        const d = Math.hypot(dx, dz), min = c.r + radius;
        if (d < min) {
          if (d < 1e-4) { p.x = c.x + min; continue; }
          p.x = c.x + (dx / d) * min; p.z = c.z + (dz / d) * min;
        }
      } else {
        // local coords (yaw rotation about Y: local x axis = (cos, -sin))
        const dx = p.x - c.x, dz = p.z - c.z;
        const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
        const ex = c.hx + radius, ez = c.hz + radius;
        if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
          let nx = lx, nz = lz;
          const px = ex - Math.abs(lx), pz = ez - Math.abs(lz);
          if (px < pz) nx = Math.sign(lx || 1) * ex; else nz = Math.sign(lz || 1) * ez;
          p.x = c.x + nx * c.cos + nz * c.sin;
          p.z = c.z - nx * c.sin + nz * c.cos;
        }
      }
    }
  }

  /** Highest standable top under (x,z), or 0. */
  height(x, z, y = Infinity) {
    const arr = this.query(x, z);
    if (!arr) return 0;
    let h = 0;
    for (let i = 0; i < arr.length; i++) {
      const c = arr[i];
      if (c.top > 2.6 || c.top <= h || c.top > y + 0.6) continue;
      if (c.type === 0) { if (Math.hypot(x - c.x, z - c.z) < c.r * 0.9) h = c.top; }
      else {
        const dx = x - c.x, dz = z - c.z;
        const lx = dx * c.cos - dz * c.sin, lz = dx * c.sin + dz * c.cos;
        if (Math.abs(lx) < c.hx * 0.95 && Math.abs(lz) < c.hz * 0.95) h = c.top;
      }
    }
    return h;
  }
}
