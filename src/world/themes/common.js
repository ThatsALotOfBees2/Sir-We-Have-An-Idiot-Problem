// Helpers shared by the theme builders.
import * as THREE from 'three';
import { buildStrip, stripProxy, buildFarTerrain } from '../terrain.js';

/** Height of a strip profile at edge-distance e (linear between columns; null if beyond). */
export function profileHeight(profile, d, side, e) {
  const prof = profile({ d, side, part: side < 0 ? 'left' : 'right', p: null }, -1);
  if (e <= prof[0][0]) return prof[0][1];
  for (let i = 0; i < prof.length - 1; i++) {
    const [e0, h0] = prof[i], [e1, h1] = prof[i + 1];
    if (e >= e0 && e <= e1) return h0 + (h1 - h0) * ((e - e0) / Math.max(1e-4, e1 - e0));
  }
  return null;
}

/** Build a wall strip, add it as one mesh + raycast proxies. Returns the mesh. */
export function addStrip(W, profile, material, opts = {}) {
  const { geometry } = buildStrip(W.outline, profile, { field: W.field, seed: W.seed, ...opts });
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = opts.castShadow ?? true;
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  mesh.name = opts.name || 'walls';
  W.group.add(mesh);
  W.owned.push(geometry);
  if (opts.proxy !== false) for (const g of stripProxy(geometry, opts.proxyStep || 3)) { W.P.add(g); g.dispose(); }
  return mesh;
}

export function addFarTerrain(W, height, material, opts = {}) {
  const geo = buildFarTerrain(W.field, height, { size: 1500, cell: 10, ...opts });
  const mesh = new THREE.Mesh(geo, material);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  mesh.matrixAutoUpdate = false;
  mesh.name = 'farTerrain';
  W.group.add(mesh);
  W.owned.push(geo);
  return mesh;
}

/** Iterate the outline at a spacing, yielding frames {p, n, t (tangent), d, side, part, s}. */
export function* walkOutline(outline, spacing, startOffset = 0) {
  let next = startOffset;
  for (let i = 0; i < outline.length - 1; i++) {
    const a = outline[i], b = outline[i + 1];
    while (next <= b.s) {
      const f = (next - a.s) / Math.max(1e-6, b.s - a.s);
      const p = a.p.clone().lerp(b.p, f);
      const n = a.n.clone().lerp(b.n, f).normalize();
      const t = b.p.clone().sub(a.p).normalize();
      yield { p, n, t, d: a.d + (b.d - a.d) * f, side: a.side, part: a.part, s: next, i };
      next += typeof spacing === 'function' ? spacing() : spacing;
    }
  }
}

/** Distance from a lane distance to the nearest chokepoint. */
export function cpDistance(W, d) { let m = Infinity; for (const cp of W.chokepoints) m = Math.min(m, Math.abs(d - cp.dist)); return m; }

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _UP = new THREE.Vector3(0, 1, 0);
/** Matrix placing local geometry with +Z = facing direction `face` (unit Vector3), at position p. */
export function faceMatrix(p, face, scale = 1, y = null) {
  _q.setFromAxisAngle(_UP, Math.atan2(face.x, face.z));
  return _m.compose(new THREE.Vector3(p.x, y ?? p.y, p.z), _q, new THREE.Vector3(scale, scale, scale));
}

/** Frame on the outline at arc length s: {p, n, t, d, side, part}. */
export function outlineFrame(outline, s) {
  let lo = 0, hi = outline.length - 1;
  while (hi - lo > 1) { const m = (lo + hi) >> 1; if (outline[m].s <= s) lo = m; else hi = m; }
  const a = outline[lo], b = outline[hi];
  const f = Math.max(0, Math.min(1, (s - a.s) / Math.max(1e-6, b.s - a.s)));
  return { p: a.p.clone().lerp(b.p, f), n: a.n.clone().lerp(b.n, f).normalize(), t: b.p.clone().sub(a.p).normalize(), d: a.d + (b.d - a.d) * f, side: a.side, part: a.part };
}

/**
 * Box with world-scaled UVs on its 4 sides (tileW x tileH metres per texture tile) and a separate roof.
 * Returns {sides, roof}. Origin at the bottom centre, front = +Z.
 */
export function buildingGeo(w, h, d, tileW, tileH, uOff = 0, vOff = 0) {
  const sides = [];
  const mk = (pw, ph, x, z, ry) => {
    const g = new THREE.PlaneGeometry(pw, ph);
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * pw / tileW + uOff, uv.getY(i) * ph / tileH + vOff);
    g.rotateY(ry); g.translate(x, ph / 2, z);
    return g;
  };
  sides.push(mk(w, h, 0, d / 2, 0), mk(w, h, 0, -d / 2, Math.PI), mk(d, h, w / 2, 0, Math.PI / 2), mk(d, h, -w / 2, 0, -Math.PI / 2));
  const roof = new THREE.PlaneGeometry(w, d); roof.rotateX(-Math.PI / 2); roof.translate(0, h, 0);
  return { sides, roof };
}
