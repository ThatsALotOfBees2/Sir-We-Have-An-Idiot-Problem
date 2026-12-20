// Terrain construction: edge distance field, lane outline (walls + end caps),
// displaced cliff/wall strips, lane floor and far backdrop terrain.
import * as THREE from 'three';
import { fbm3, fbm2, smooth, clamp } from './noise.js';

/** Extended centreline sampler: dist may be < 0 or > length (continues straight). */
export function extSample(lane, d, out) {
  const L = lane.length;
  const s = lane.sample(clamp(d, 0, L), out);
  if (d < 0) s.pos.addScaledVector(s.dir, d);
  else if (d > L) s.pos.addScaledVector(s.dir, d - L);
  return s;
}

/**
 * Distance field to the lane edge on a 2D grid: e(x,z) = metres outside the lane edge (negative = inside),
 * plus the lane distance and side (+1 right / -1 left) of the nearest centreline sample.
 */
export class EdgeField {
  constructor(lane, { res = 2, margin = 160, extStart = 10, extEnd = 8, radius = 96 } = {}) {
    const pts = [];
    const s = { pos: new THREE.Vector3(), dir: new THREE.Vector3(), right: new THREE.Vector3(), width: 0 };
    let minX = Infinity, minZ = Infinity, maxX = -Infinity, maxZ = -Infinity;
    for (let d = -extStart; d <= lane.length + extEnd + 1e-6; d += 1) {
      extSample(lane, d, s);
      pts.push({ x: s.pos.x, z: s.pos.z, hw: s.width / 2, d, rx: s.right.x, rz: s.right.z, dx: s.dir.x, dz: s.dir.z });
      minX = Math.min(minX, s.pos.x); maxX = Math.max(maxX, s.pos.x); minZ = Math.min(minZ, s.pos.z); maxZ = Math.max(maxZ, s.pos.z);
    }
    this.x0 = minX - margin; this.z0 = minZ - margin; this.res = res;
    this.nx = Math.ceil((maxX - minX + margin * 2) / res) + 1; this.nz = Math.ceil((maxZ - minZ + margin * 2) / res) + 1;
    this.center = new THREE.Vector3((minX + maxX) / 2, 0, (minZ + maxZ) / 2);
    this.bounds = { minX, maxX, minZ, maxZ };
    const N = this.nx * this.nz;
    this.E = new Float32Array(N).fill(radius);
    this.D = new Float32Array(N);
    this.S = new Int8Array(N);
    const rc = Math.ceil(radius / res);
    for (const p of pts) {
      const cx = Math.round((p.x - this.x0) / res), cz = Math.round((p.z - this.z0) / res);
      for (let iz = Math.max(0, cz - rc); iz <= Math.min(this.nz - 1, cz + rc); iz++) {
        const wz = this.z0 + iz * res, dz = wz - p.z;
        for (let ix = Math.max(0, cx - rc); ix <= Math.min(this.nx - 1, cx + rc); ix++) {
          const wx = this.x0 + ix * res, dx = wx - p.x;
          // slab metric (square lane ends): max(lateral beyond the edge, longitudinal beyond the 1 m slab)
          const lat = Math.abs(dx * p.rx + dz * p.rz) - p.hw, lon = Math.abs(dx * p.dx + dz * p.dz) - 0.5;
          const e = lon <= 0 ? lat : (lat > 0 ? Math.hypot(lat, lon) : lon);
          const i = iz * this.nx + ix;
          if (e < this.E[i]) { this.E[i] = e; this.D[i] = p.d; this.S[i] = (dx * p.rx + dz * p.rz) >= 0 ? 1 : -1; }
        }
      }
    }
    this.radius = radius;
  }
  /** Bilinear edge distance (radius if outside the grid). */
  e(x, z) {
    const fx = (x - this.x0) / this.res, fz = (z - this.z0) / this.res;
    const ix = Math.floor(fx), iz = Math.floor(fz);
    if (ix < 0 || iz < 0 || ix >= this.nx - 1 || iz >= this.nz - 1) return this.radius;
    const tx = fx - ix, tz = fz - iz, i = iz * this.nx + ix, E = this.E;
    return (E[i] * (1 - tx) + E[i + 1] * tx) * (1 - tz) + (E[i + this.nx] * (1 - tx) + E[i + this.nx + 1] * tx) * tz;
  }
  /** {e, d, side} using nearest cell for d/side. */
  info(x, z, out = {}) {
    out.e = this.e(x, z);
    const ix = clamp(Math.round((x - this.x0) / this.res), 0, this.nx - 1), iz = clamp(Math.round((z - this.z0) / this.res), 0, this.nz - 1);
    const i = iz * this.nx + ix;
    out.d = this.D[i]; out.side = this.S[i];
    return out;
  }
  grad(x, z, out) {
    const h = this.res;
    out.set(this.e(x + h, z) - this.e(x - h, z), 0, this.e(x, z + h) - this.e(x, z - h));
    const l = out.length();
    return l > 1e-6 ? out.multiplyScalar(1 / l) : out.set(1, 0, 0);
  }
}

/**
 * Closed outline around the lane at the edge (e = 0): left edge, end cap, right edge, start cap.
 * Each point: {p: Vector3, n: outward unit normal, d: lane dist, side: -1|1|0 (cap), part: 'left'|'right'|'start'|'end', s: arc length}.
 */
export function laneOutline(lane, { capStart = 10, capEnd = 8, step = 1 } = {}) {
  const L = lane.length;
  const out = [];
  const s = { pos: new THREE.Vector3(), dir: new THREE.Vector3(), right: new THREE.Vector3(), width: 0 };
  const push = (p, n, d, side, part) => out.push({ p, n, d, side, part, s: 0 });
  // left edge, start -> end
  for (let d = -capStart; d <= L + capEnd + 1e-6; d += step) {
    extSample(lane, d, s);
    push(s.pos.clone().addScaledVector(s.right, -s.width / 2), s.right.clone().negate(), d, -1, 'left');
  }
  // end cap, left -> right
  extSample(lane, L + capEnd, s);
  {
    const hw = s.width / 2, n = Math.max(2, Math.round((hw * 2) / step));
    for (let i = 1; i < n; i++) { const lat = -hw + (i / n) * hw * 2; push(s.pos.clone().addScaledVector(s.right, lat), s.dir.clone(), L + capEnd, 0, 'end'); }
  }
  // right edge, end -> start
  for (let d = L + capEnd; d >= -capStart - 1e-6; d -= step) {
    extSample(lane, d, s);
    push(s.pos.clone().addScaledVector(s.right, s.width / 2), s.right.clone(), d, 1, 'right');
  }
  // start cap, right -> left
  extSample(lane, -capStart, s);
  {
    const hw = s.width / 2, n = Math.max(2, Math.round((hw * 2) / step));
    for (let i = 1; i < n; i++) { const lat = hw - (i / n) * hw * 2; push(s.pos.clone().addScaledVector(s.right, lat), s.dir.clone().negate(), -capStart, 0, 'start'); }
  }
  // smooth normals at the corners (average with neighbours) and arc length
  const nn = out.map((o, i) => {
    const a = out[(i - 1 + out.length) % out.length].n, b = out[(i + 1) % out.length].n;
    return o.n.clone().multiplyScalar(2).add(a).add(b).normalize();
  });
  out.forEach((o, i) => { o.n = nn[i]; if (i) o.s = out[i - 1].s + o.p.distanceTo(out[i - 1].p); });
  return out;
}

const _g = new THREE.Vector3();

/**
 * Displaced wall strip following the outline.
 * profile(o, rowIndex) -> array of [e, h] (same length every row), e = metres outward, h = height.
 * opts: amp (outward noise metres), freq, vAmp (vertical jitter), field (EdgeField, fold fix), tint(o, e, h, color)
 * Returns { geometry, rows: [[Vector3]] }.
 */
export function buildStrip(outline, profile, { amp = 1, freq = 0.12, vAmp = 0.3, field = null, tint = null, seed = 1, closed = true, keepRows = false } = {}) {
  const rows = [];
  const K = profile(outline[0], 0).length;
  const pos = new Float32Array(outline.length * K * 3);
  const col = new Float32Array(outline.length * K * 3);
  const c = new THREE.Color();
  let vi = 0;
  for (let r = 0; r < outline.length; r++) {
    const o = outline[r];
    const prof = profile(o, r);
    const row = keepRows ? [] : null;
    for (let k = 0; k < K; k++) {
      const [e0, h0, am = 1] = prof[k];
      const bx = o.p.x + o.n.x * e0, bz = o.p.z + o.n.z * e0;
      const nz = fbm3(bx * freq, h0 * freq * 1.3, bz * freq, 4, seed);
      const nz2 = fbm3(bx * freq * 3.1, h0 * freq * 3.6, bz * freq * 3.1, 2, seed + 5);
      const w = (h0 < 0.05 ? 0.3 : 1) * am;
      let e = e0 + (Math.max(0, nz - 0.2) * 1.25 * amp + (nz2 - 0.5) * amp * 0.3) * w;
      e = Math.max(e, e0 * 0.8);
      let x = o.p.x + o.n.x * e, z = o.p.z + o.n.z * e;
      const y = h0 + (h0 > 0.2 ? (fbm3(x * freq * 2, h0 * 0.2, z * freq * 2, 2, seed + 9) - 0.5) * vAmp * am : 0);
      if (field) {
        const eg = field.e(x, z);
        const need = e0 > 1.5 ? 0.35 : -0.5;
        if (eg < need) { field.grad(x, z, _g); x += _g.x * (need - eg + 0.3); z += _g.z * (need - eg + 0.3); }
      }
      pos[vi] = x; pos[vi + 1] = y; pos[vi + 2] = z;
      c.setRGB(1, 1, 1);
      if (tint) tint(o, e0, y, c, nz);
      col[vi] = c.r; col[vi + 1] = c.g; col[vi + 2] = c.b;
      vi += 3;
      if (row) row.push(new THREE.Vector3(x, y, z));
    }
    if (row) rows.push(row);
  }
  const idx = [];
  const R = outline.length;
  const rmax = closed ? R : R - 1;
  for (let r = 0; r < rmax; r++) {
    const r2 = (r + 1) % R;
    for (let k = 0; k < K - 1; k++) {
      const a = r * K + k, b = r2 * K + k, c1 = r * K + k + 1, d = r2 * K + k + 1;
      idx.push(a, c1, b, b, c1, d);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  geo.setIndex(idx);
  // make faces point toward the lane (inward): test the first quad on a left/right edge
  geo.computeVertexNormals();
  const probe = outline.findIndex((o) => o.part === 'left' && o.d > 5);
  if (probe >= 0) {
    const nrm = geo.attributes.normal;
    const i = probe * K + Math.floor(K / 3);
    const o = outline[probe];
    const dot = nrm.getX(i) * o.n.x + nrm.getZ(i) * o.n.z;
    if (dot > 0) {
      const ix = geo.index.array;
      for (let t = 0; t < ix.length; t += 3) { const tmp = ix[t + 1]; ix[t + 1] = ix[t + 2]; ix[t + 2] = tmp; }
      geo.index.needsUpdate = true;
      geo.computeVertexNormals();
    }
  }
  const uv = new Float32Array(outline.length * K * 2);
  geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  geo.userData.K = K;
  return { geometry: geo, rows };
}

/** Decimated copy of a strip geometry for raycast proxies (every `step` rows). */
export function stripProxy(geo, step = 3, closed = true) {
  const K = geo.userData.K;
  const p = geo.attributes.position.array;
  const R = p.length / 3 / K;
  const rowsIdx = [];
  for (let r = 0; r < R; r += step) rowsIdx.push(r);
  if (rowsIdx[rowsIdx.length - 1] !== R - 1) rowsIdx.push(R - 1);
  const chunks = [];
  const CH = 8; // rows per chunk
  for (let c = 0; c < rowsIdx.length - 1; c += CH) {
    const list = rowsIdx.slice(c, Math.min(rowsIdx.length, c + CH + 1));
    if (closed && c + CH >= rowsIdx.length - 1) list.push(0);
    const pos = [];
    for (let i = 0; i < list.length - 1; i++) {
      const ra = list[i], rb = list[i + 1];
      for (let k = 0; k < K - 1; k++) {
        const v = (r, kk) => { const j = (r * K + kk) * 3; return [p[j], p[j + 1], p[j + 2]]; };
        pos.push(...v(ra, k), ...v(rb, k), ...v(ra, k + 1), ...v(rb, k), ...v(rb, k + 1), ...v(ra, k + 1));
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    chunks.push(g);
  }
  return chunks;
}

/** Lane floor strip with attributes uv (world xz / tile) and aLane (dist, lateral, halfWidth). */
export function buildFloor(lane, { capStart = 10, capEnd = 8, extra = 3, tile = 8, cols = 14 } = {}) {
  const s = { pos: new THREE.Vector3(), dir: new THREE.Vector3(), right: new THREE.Vector3(), width: 0 };
  const P = [], U = [], A = [], N = [];
  const rows = [];
  for (let d = -capStart - 2; d <= lane.length + capEnd + 2; d += 1) rows.push(d);
  for (const d of rows) {
    extSample(lane, d, s);
    const hw = s.width / 2;
    for (let k = 0; k <= cols; k++) {
      const lat = -hw - extra + ((hw + extra) * 2 * k) / cols;
      const x = s.pos.x + s.right.x * lat, z = s.pos.z + s.right.z * lat;
      P.push(x, 0, z); N.push(0, 1, 0); U.push(x / tile, z / tile); A.push(d, lat, hw);
    }
  }
  const idx = [];
  const W = cols + 1;
  for (let r = 0; r < rows.length - 1; r++) for (let k = 0; k < cols; k++) {
    const a = r * W + k, b = (r + 1) * W + k;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2));
  g.setAttribute('aLane', new THREE.Float32BufferAttribute(A, 3));
  // sky visibility (1 = open sky), baked later by skyvis.js once the walls exist
  g.setAttribute('aSky', new THREE.Float32BufferAttribute(new Float32Array(P.length / 3).fill(1), 1));
  g.setIndex(idx);
  // ensure upward facing triangles
  const p = g.attributes.position;
  const ax = p.getX(idx[0]), az = p.getZ(idx[0]), bx = p.getX(idx[1]), bz = p.getZ(idx[1]), cx = p.getX(idx[2]), cz = p.getZ(idx[2]);
  const ny = (bz - az) * (cx - ax) - (bx - ax) * (cz - az);
  if (ny < 0) { for (let t = 0; t < idx.length; t += 3) { const tmp = idx[t + 1]; idx[t + 1] = idx[t + 2]; idx[t + 2] = tmp; } g.setIndex(idx); }
  return g;
}

/**
 * Far terrain heightfield around the map. height(x, z, info) where info = field.info().
 * Returns an indexed geometry with vertex colours (tint(x,y,z,color)).
 */
export function buildFarTerrain(field, height, { size = 1500, cell = 10, tint = null } = {}) {
  const c = field.center;
  const n = Math.ceil(size / cell);
  const P = new Float32Array((n + 1) * (n + 1) * 3), C = new Float32Array((n + 1) * (n + 1) * 3);
  const info = {};
  const col = new THREE.Color();
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) {
    const x = c.x - size / 2 + i * cell, z = c.z - size / 2 + j * cell;
    field.info(x, z, info);
    const y = height(x, z, info);
    const k = (j * (n + 1) + i) * 3;
    P[k] = x; P[k + 1] = y; P[k + 2] = z;
    col.setRGB(1, 1, 1);
    if (tint) tint(x, y, z, col, info);
    C[k] = col.r; C[k + 1] = col.g; C[k + 2] = col.b;
  }
  const idx = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const a = j * (n + 1) + i, b = a + n + 1;
    idx.push(a, b, a + 1, a + 1, b, b + 1);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.BufferAttribute(C, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array((n + 1) * (n + 1) * 2), 2));
  return g;
}

export { fbm2, smooth };
