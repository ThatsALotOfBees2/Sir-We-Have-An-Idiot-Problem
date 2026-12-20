// Baked sky visibility for the lane floor: a coarse max-height raster of the
// world geometry, then per floor vertex a horizon scan in 8 directions
// (cosine-weighted: visible = mean(cos^2(horizon elevation))). Deep, narrow
// sections of the lane receive less sky light (image-based light is not
// shadowed by three.js), which is what makes enclosed spaces read as real.
import * as THREE from 'three';

const DIRS = 8;
const STEPS = [1.5, 3, 4.5, 6, 8, 10, 13, 16, 20, 25, 31, 38, 46];

export class HeightRaster {
  constructor(field, res = 2) {
    this.res = res;
    this.x0 = field.x0; this.z0 = field.z0;
    this.nx = Math.ceil((field.nx * field.res) / res) + 1;
    this.nz = Math.ceil((field.nz * field.res) / res) + 1;
    this.H = new Float32Array(this.nx * this.nz);
  }
  /** Rasterise every triangle of the meshes (world space, static) as max height per cell. */
  addMeshes(meshes, { maxCells = 60 } = {}) {
    const v = new THREE.Vector3(), a = [0, 0, 0], b = [0, 0, 0], c = [0, 0, 0];
    const { res, x0, z0, nx, nz, H } = this;
    for (const m of meshes) {
      const g = m.geometry;
      const pos = g?.attributes?.position;
      if (!pos) continue;
      m.updateMatrixWorld(true);
      const mw = m.matrixWorld, ident = mw.equals(IDENT);
      const idx = g.index ? g.index.array : null;
      const tri = idx ? idx.length / 3 : pos.count / 3;
      const get = (i, o) => { if (ident) { o[0] = pos.getX(i); o[1] = pos.getY(i); o[2] = pos.getZ(i); } else { v.fromBufferAttribute(pos, i).applyMatrix4(mw); o[0] = v.x; o[1] = v.y; o[2] = v.z; } };
      for (let t = 0; t < tri; t++) {
        const i0 = idx ? idx[t * 3] : t * 3, i1 = idx ? idx[t * 3 + 1] : t * 3 + 1, i2 = idx ? idx[t * 3 + 2] : t * 3 + 2;
        get(i0, a); get(i1, b); get(i2, c);
        const ymax = Math.max(a[1], b[1], c[1]);
        if (ymax <= 0.3) continue;
        const cx0 = Math.floor((Math.min(a[0], b[0], c[0]) - x0) / res), cx1 = Math.floor((Math.max(a[0], b[0], c[0]) - x0) / res);
        const cz0 = Math.floor((Math.min(a[2], b[2], c[2]) - z0) / res), cz1 = Math.floor((Math.max(a[2], b[2], c[2]) - z0) / res);
        if (cx1 < 0 || cz1 < 0 || cx0 >= nx || cz0 >= nz) continue;
        if ((cx1 - cx0 + 1) * (cz1 - cz0 + 1) > maxCells) {
          // big triangle: only its vertices (coarse far terrain etc.)
          for (const p of [a, b, c]) this._set(Math.floor((p[0] - x0) / res), Math.floor((p[2] - z0) / res), p[1]);
          continue;
        }
        for (let iz = Math.max(0, cz0); iz <= Math.min(nz - 1, cz1); iz++) for (let ix = Math.max(0, cx0); ix <= Math.min(nx - 1, cx1); ix++) {
          const k = iz * nx + ix;
          if (H[k] < ymax) H[k] = ymax;
        }
      }
    }
  }
  _set(ix, iz, y) { if (ix < 0 || iz < 0 || ix >= this.nx || iz >= this.nz) return; const k = iz * this.nx + ix; if (this.H[k] < y) this.H[k] = y; }
  height(x, z) {
    const ix = Math.floor((x - this.x0) / this.res), iz = Math.floor((z - this.z0) / this.res);
    if (ix < 0 || iz < 0 || ix >= this.nx || iz >= this.nz) return 0;
    return this.H[iz * this.nx + ix];
  }
  /** Cosine-weighted sky visibility (0..1) of a horizontal surface at (x, y, z). */
  skyVisibility(x, y, z, { bounce = 0.0 } = {}) {
    let vis = 0;
    for (let d = 0; d < DIRS; d++) {
      const a = (d / DIRS) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a);
      let t = 0;
      for (const s of STEPS) {
        const h = this.height(x + dx * s, z + dz * s) - y;
        if (h > 0) { const tt = h / s; if (tt > t) t = tt; }
      }
      // cos^2(atan(t)) = 1 / (1 + t^2)
      vis += 1 / (1 + t * t);
    }
    vis /= DIRS;
    return vis + (1 - vis) * bounce;
  }
}
const IDENT = new THREE.Matrix4();

/** Fill the floor geometry's aSky attribute. */
export function bakeFloorSky(raster, floorGeo, { bounce = 0.25 } = {}) {
  const p = floorGeo.attributes.position;
  const sky = floorGeo.attributes.aSky;
  for (let i = 0; i < p.count; i++) sky.setX(i, raster.skyVisibility(p.getX(i), 0.4, p.getZ(i), { bounce }));
  sky.needsUpdate = true;
}
