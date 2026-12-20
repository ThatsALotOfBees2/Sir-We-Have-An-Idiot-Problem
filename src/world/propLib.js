// Procedural world props (static scenery). Each prop kind builds its parts once
// per world: { variants: [[{g, m, sway?, swayH?}]], collider, lights, place, size }.
// Geometries are in local space (origin on the ground, +Z = facing the lane).
// Placement / merging happens in scatter.js via the Batcher.
import * as THREE from 'three';
import { leafCluster, pineCrown } from './foliage.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries, mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';
import { rng, fbm3 } from './noise.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _m4 = new THREE.Matrix4();

/** Transform a geometry in place: position, euler rotation, scale. */
export function T(g, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, sx = 1, sy = sx, sz = sx) {
  _m4.compose(V(x, y, z), _q.setFromEuler(_e.set(rx, ry, rz)), V(sx, sy, sz));
  g.applyMatrix4(_m4);
  return g;
}
export const box = (w, h, d, r = 0, seg = 2) => (r > 0 ? new RoundedBoxGeometry(w, h, d, seg, r) : new THREE.BoxGeometry(w, h, d));
export const cyl = (rt, rb, h, seg = 12, open = false) => new THREE.CylinderGeometry(rt, rb, h, seg, 1, open);
export const sph = (r, ws = 12, hs = 8) => new THREE.SphereGeometry(r, ws, hs);
export const tor = (r, t, rs = 8, ts = 16, arc = Math.PI * 2) => new THREE.TorusGeometry(r, t, rs, ts, arc);
export function tube(points, r, seg = 16, rs = 6) { return new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), seg, r, rs, false); }
export function merge(list) {
  const a = list.map((g) => (g.index ? g.toNonIndexed() : g));
  const keep = ['position', 'normal', 'uv', 'aSway'].filter((k) => k === 'position' || a.every((g) => g.attributes[k]));
  for (const g of a) {
    if (!g.attributes.normal) g.computeVertexNormals();
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    for (const k of Object.keys(g.attributes)) if (!keep.includes(k) && !['normal', 'uv'].includes(k)) g.deleteAttribute(k);
  }
  return mergeGeometries(a, false);
}

/**
 * Displaced icosahedron rock. Vertices are welded before displacement so normals are smooth
 * (an unwelded icosahedron shades as flat low-poly facets); `cuts` planar fractures give the
 * broad flat faces and crisp-ish edges of real broken stone, and a baked vertex-colour AO darkens
 * the foot and the concave parts so the rock sits in the ground instead of floating on it.
 */
export function rockGeo(r, seed, { detail = 2, squash = 0.65, rough = 0.35, flat = false, cuts = 0, ao = true } = {}) {
  let g = new THREE.IcosahedronGeometry(r, detail);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position;
  const rr = rng(`rock${seed}`);
  const planes = [];
  for (let k = 0; k < cuts; k++) {
    const n = new THREE.Vector3(rr.range(-1, 1), rr.range(-0.35, 1), rr.range(-1, 1)).normalize();
    planes.push([n, r * rr.range(0.5, 0.74)]);
  }
  const v = new THREE.Vector3();
  const dent = new Float32Array(p.count);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const n = fbm3(x * 0.9 / r + seed, y * 0.9 / r, z * 0.9 / r, 3, seed | 0);
    const fine = cuts ? (fbm3(x * 3.1 / r + seed, y * 3.1 / r, z * 3.1 / r, 3, (seed | 0) + 7) - 0.5) * 0.12 : 0;
    const k = 1 + (n - 0.5) * rough * 2.2 + fine;
    v.set(x * k, y * k, z * k);
    for (const [pn, d] of planes) { const h = v.dot(pn) - d; if (h > 0) v.addScaledVector(pn, -h); }
    dent[i] = v.length() / r;
    p.setXYZ(i, v.x, Math.max(-r * 0.25, v.y * squash), v.z * (0.8 + (seed % 3) * 0.1));
  }
  if (ao) {
    // foot + cavity occlusion (multiplies the material tint; white = unoccluded)
    const col = new Float32Array(p.count * 3);
    let mean = 0; for (let i = 0; i < p.count; i++) mean += dent[i]; mean /= p.count;
    for (let i = 0; i < p.count; i++) {
      const yy = p.getY(i) / r;
      const foot = 0.5 + 0.5 * THREE.MathUtils.smoothstep(yy, -0.25, 0.35);
      const cav = THREE.MathUtils.clamp(1 + (dent[i] - mean) * 1.6, 0.72, 1.05);
      const a = Math.min(1, foot * cav);
      col[i * 3] = a; col[i * 3 + 1] = a; col[i * 3 + 2] = a;
    }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  }
  if (flat) { g = g.toNonIndexed(); g.computeVertexNormals(); }
  // fractured stone: crisp edges where the cut planes meet, smooth shading across the rest
  else if (cuts) g = toCreasedNormals(g, THREE.MathUtils.degToRad(38));
  else g.computeVertexNormals();
  return g;
}

/** Lathe from [radius, y] pairs. */
export function lathe(pts, seg = 16) { return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg); }

/** Extrude a 2D outline (array of [x,y]) along Z by depth (centred), with bevel. */
export function extrude(outline, depth, bevel = 0.04, steps = 1) {
  const sh = new THREE.Shape(outline.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(sh, { depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, steps, curveSegments: 6 });
  g.translate(0, 0, -depth / 2);
  return g;
}

/** A leaf frond: curved strip of triangles (pointing +Z), length L. */
function frondGeo(L, w, droop = 0.5, segs = 6) {
  const pos = [];
  const pt = (t, s) => { const z = t * L, y = Math.sin(t * Math.PI * 0.8) * L * 0.25 - t * t * L * droop; const ww = Math.sin(Math.min(1, t * 1.2) * Math.PI) * w * s; return [ww, y, z]; };
  for (let i = 0; i < segs; i++) {
    const t0 = i / segs, t1 = (i + 1) / segs;
    const a = pt(t0, 0), b = pt(t1, 0), c = pt(t0, 1), d = pt(t1, 1), e = pt(t0, -1), f = pt(t1, -1);
    // centre ridge slightly raised: two triangles each side
    pos.push(...a, ...c, ...b, ...b, ...c, ...d, ...a, ...b, ...e, ...b, ...f, ...e);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

// ------------------------------------------------------------------ prop kinds
// each returns { variants:[parts[]], collider, lights?, place, size, cover? }
// parts: {g, m, sway?: 0..1 weight, swayH?: metres}
// place: 'edge' (inside the lane, against the walls) | 'outer' (beyond the walls) | 'both'

export function buildPropKinds(M, themeKey) {
  const K = {};
  const R = rng(`props-${themeKey}`);

  K.rock = () => ({
    variants: [0, 1, 2].map((i) => [{ g: rockGeo(1, 3 + i * 7, { detail: 3, squash: 0.6, cuts: 7 }), m: M('rock') }]),
    collider: { type: 'circle', r: 0.95, top: 0.7 }, place: 'both', size: [0.6, 1.4],
  });
  K.boulder = () => ({
    variants: [0, 1].map((i) => [{ g: rockGeo(1, 11 + i * 5, { detail: 3, squash: 0.75, rough: 0.4, cuts: 9 }), m: M('rock') }]),
    collider: { type: 'circle', r: 0.92, top: 1.2 }, place: 'both', size: [1.6, 2.8],
  });
  K.ice_rock = () => ({
    variants: [0, 1, 2].map((i) => {
      const parts = [{ g: rockGeo(1, 21 + i * 3, { detail: 0, squash: 0.7, flat: true, rough: 0.5 }), m: M('ice') }];
      const sh = [];
      const r = rng(`ice${i}`);
      for (let k = 0; k < 4 + i; k++) {
        const h = r.range(0.9, 2.4);
        const g = cyl(0, r.range(0.14, 0.3), h, 6);
        T(g, r.range(-0.6, 0.6), h * 0.4, r.range(-0.6, 0.6), r.range(-0.5, 0.5), r() * 6, r.range(-0.5, 0.5));
        sh.push(g);
      }
      parts.push({ g: merge(sh), m: M('iceClear') });
      return parts;
    }),
    collider: { type: 'circle', r: 0.9, top: 0.8 }, place: 'both', size: [0.8, 1.6],
  });
  K.snow_drift = () => ({
    variants: [0, 1].map((i) => [{ g: T(rockGeo(1, 31 + i, { detail: 3, squash: 0.35, rough: 0.2, ao: false }), 0, -0.05, 0, 0, 0, 0, 1.8, 1, 1.1), m: M('snow') }]),
    collider: { type: 'circle', r: 1.4, top: 0.45 }, place: 'edge', size: [1, 1.8],
  });

  K.crate = () => {
    const mk = (w, h, d, metal) => {
      const parts = [];
      const body = box(w - 0.08, h - 0.08, d - 0.08, 0.04);
      T(body, 0, h / 2, 0);
      parts.push({ g: body, m: M(metal ? 'crateMetal' : 'wood') });
      const fr = [];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const g = box(0.1, h, 0.1, 0.02); T(g, sx * (w / 2 - 0.05), h / 2, sz * (d / 2 - 0.05)); fr.push(g); }
      for (const sy of [0.05, h - 0.05]) { for (const sz of [-1, 1]) { const g = box(w, 0.1, 0.1, 0.02); T(g, 0, sy, sz * (d / 2 - 0.05)); fr.push(g); } for (const sx of [-1, 1]) { const g = box(0.1, 0.1, d, 0.02); T(g, sx * (w / 2 - 0.05), sy, 0); fr.push(g); } }
      if (!metal) { for (const sz of [-1, 1]) { const g = box(0.08, Math.hypot(w, h) * 0.92, 0.06); T(g, 0, h / 2, sz * (d / 2 - 0.01), 0, 0, Math.atan2(h, w)); fr.push(g); } }
      parts.push({ g: merge(fr), m: M(metal ? 'steelDark' : 'woodDark') });
      if (metal) { const s = box(w * 0.5, h * 0.18, 0.02); T(s, 0, h * 0.7, d / 2 + 0.01); parts.push({ g: s, m: M('hazard') }); const l = box(0.12, 0.08, 0.04); T(l, w * 0.3, h * 0.4, d / 2); parts.push({ g: l, m: M('glow:friendly') }); }
      return parts;
    };
    return { variants: [mk(1.2, 1.1, 1.2, false), mk(1.6, 1.2, 1.1, true), [...mk(1.2, 1.1, 1.2, false), ...mk(1.0, 0.9, 1.0, true).map((p) => ({ ...p, g: T(p.g.clone(), 0.1, 1.1, 0, 0, 0.4) }))]],
      collider: { type: 'box', hx: 0.7, hz: 0.65, top: 1.15 }, place: 'edge', size: [0.9, 1.15], cover: true };
  };

  K.barrel = () => {
    const prof = [[0, 0], [0.3, 0], [0.31, 0.04], [0.3, 0.1], [0.31, 0.3], [0.3, 0.32], [0.31, 0.55], [0.3, 0.58], [0.31, 0.78], [0.3, 0.86], [0.29, 0.9], [0, 0.9]];
    const mk = (mat, band) => {
      const parts = [{ g: lathe(prof, 18), m: M(mat) }];
      if (band) { const b = cyl(0.315, 0.315, 0.14, 18, true); T(b, 0, 0.66, 0); parts.push({ g: b, m: M(band) }); }
      const cap = cyl(0.05, 0.05, 0.03, 8); T(cap, 0.15, 0.905, 0); parts.push({ g: cap, m: M('steelDark') });
      return parts;
    };
    const cluster = (list) => {
      const out = [];
      list.forEach(([mat, band, x, z, tilt]) => mk(mat, band).forEach((p) => out.push({ g: tilt ? T(p.g, x, 0.31, z, Math.PI / 2, 0.6, 0) : T(p.g, x, 0, z), m: p.m })));
      return out;
    };
    return {
      variants: [
        cluster([['barrelRed', 'hazard', 0, 0]]),
        cluster([['barrelBlue', null, -0.35, 0], ['barrelRed', 'hazard', 0.36, 0.1]]),
        cluster([['rust', null, 0, 0], ['barrelYellow', null, 0.62, -0.2], ['rust', null, 0.1, 0.65]]),
        cluster([['barrelBlue', null, 0, 0], ['rust', null, -0.3, 0.8, true]]),
      ],
      collider: { type: 'circle', r: 0.7, top: 0.9 }, place: 'edge', size: [1, 1],
    };
  };

  K.cactus = () => ({
    variants: [0, 1, 2].map((v) => {
      const r = rng(`cac${v}`);
      const H = r.range(2.6, 4.2);
      const ribbed = (rad, h) => { const g = lathe([[0, 0], [rad, 0], [rad * 1.02, h * 0.5], [rad * 0.92, h * 0.9], [rad * 0.5, h * 0.98], [0, h]], 32); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i); const a = Math.atan2(z, x); const k = 1 + Math.cos(a * 8) * 0.07; p.setX(i, x * k); p.setZ(i, z * k); } g.computeVertexNormals(); return g; };
      const gs = [ribbed(0.28, H)];
      const arms = v === 2 ? 1 : 2;
      for (let a = 0; a < arms; a++) {
        const side = a === 0 ? 1 : -1, y0 = H * r.range(0.35, 0.55), up = r.range(0.8, 1.4);
        gs.push(tube([V(0, y0, 0), V(side * 0.45, y0 + 0.05, 0), V(side * 0.6, y0 + 0.4, 0), V(side * 0.62, y0 + up, 0)], 0.17, 10, 10));
        const tip = ribbed(0.17, 0.35); T(tip, side * 0.62, y0 + up - 0.05, 0); gs.push(tip);
      }
      const g = merge(gs); T(g, 0, 0, 0, 0, r() * 6, 0);
      return [{ g, m: M('cactus') }];
    }),
    collider: { type: 'circle', r: 0.4, top: 4 }, place: 'both', size: [0.8, 1.2],
  });

  K.mining_cart = () => {
    const parts = [];
    const body = extrude([[-0.75, 0], [0.75, 0], [0.95, 0.9], [-0.95, 0.9]], 1.9, 0.05);
    T(body, 0, 0.45, 0, 0, Math.PI / 2, 0);
    parts.push({ g: body, m: M('rust') });
    const rim = box(1.25 * 2 * 0.86, 0.12, 2.05, 0.04); T(rim, 0, 1.38, 0); parts.push({ g: rim, m: M('steelDark') });
    const ore = []; const r = rng('ore');
    for (let i = 0; i < 7; i++) ore.push(T(rockGeo(0.35, i * 3 + 1, { detail: 0 }), r.range(-0.5, 0.5), 1.3, r.range(-0.7, 0.7)));
    parts.push({ g: merge(ore), m: M('rockDark') });
    const wh = [];
    for (const sx of [-0.62, 0.62]) for (const sz of [-0.62, 0.62]) { const g = cyl(0.26, 0.26, 0.12, 14); T(g, sx, 0.28, sz, 0, 0, Math.PI / 2); wh.push(g); }
    parts.push({ g: merge(wh), m: M('steelDark') });
    // rails + sleepers
    const rails = [];
    for (const sx of [-0.62, 0.62]) { const g = box(0.08, 0.1, 6); T(g, sx, 0.05, 0); rails.push(g); }
    parts.push({ g: merge(rails), m: M('steel') });
    const sl = [];
    for (let z = -2.8; z <= 2.8; z += 0.7) { const g = box(1.7, 0.08, 0.22); T(g, 0, 0.0, z); sl.push(g); }
    parts.push({ g: merge(sl), m: M('woodDark') });
    return { variants: [parts], collider: { type: 'box', hx: 0.95, hz: 1.05, top: 1.4 }, place: 'edge', size: [1, 1], alongLane: true, cover: true };
  };

  K.scaffold = () => {
    const tubes = [], planks = [];
    const W = 3.2, D = 1.4, H = 7.5;
    for (const sx of [-W / 2, W / 2]) for (const sz of [0, D]) { const g = cyl(0.05, 0.05, H, 6); T(g, sx, H / 2, -sz); tubes.push(g); }
    for (const y of [0.3, 2.5, 5, 7.3]) {
      for (const sz of [0, D]) { const g = cyl(0.04, 0.04, W, 6); T(g, 0, y, -sz, 0, 0, Math.PI / 2); tubes.push(g); }
      for (const sx of [-W / 2, W / 2]) { const g = cyl(0.04, 0.04, D, 6); T(g, sx, y, -D / 2, Math.PI / 2); tubes.push(g); }
    }
    for (const [y0, y1, s] of [[0.3, 2.5, 1], [2.5, 5, -1], [5, 7.3, 1]]) { const L = Math.hypot(W, y1 - y0); const g = cyl(0.035, 0.035, L, 5); T(g, 0, (y0 + y1) / 2, 0, 0, 0, s * Math.atan2(W, y1 - y0)); tubes.push(g); }
    for (const y of [2.5, 5]) for (let i = 0; i < 4; i++) { const g = box(W + 0.3, 0.06, 0.3, 0.01); T(g, 0, y + 0.06, -0.2 - i * 0.33); planks.push(g); }
    const parts = [{ g: merge(tubes), m: M('scaffoldMetal') }, { g: merge(planks), m: M('wood') }];
    const tarp = box(W, 1.6, 0.03); T(tarp, 0, 6.2, 0.02); parts.push({ g: tarp, m: M('tarp') });
    const lamp = box(0.3, 0.2, 0.2); T(lamp, W / 2 - 0.3, 5.6, 0.1); parts.push({ g: lamp, m: M('glow:amber') });
    return { variants: [parts], collider: { type: 'box', hx: 1.7, hz: 0.8, top: 8 }, place: 'wall', size: [1, 1], lights: [{ x: W / 2 - 0.3, y: 5.4, z: 0.6, color: 0xffb060, intensity: 6, range: 14 }] };
  };

  K.wreck = () => {
    const parts = [];
    const hull = extrude([[-2.2, 0.4], [2.0, 0.4], [2.4, 0.9], [2.2, 1.5], [0.6, 1.7], [-1.6, 1.7], [-2.4, 1.2]], 2.2, 0.12);
    T(hull, 0, 0.1, 0, 0, Math.PI / 2, 0.08);
    parts.push({ g: hull, m: M('wreckPaint') });
    const cab = box(1.9, 0.9, 1.6, 0.15); T(cab, 0, 2.05, 0.6, 0.06, 0, 0.1); parts.push({ g: cab, m: M('burnt') });
    const det = [];
    const w1 = cyl(0.5, 0.5, 0.4, 14); T(w1, 1.15, 0.45, -1.4, 0, 0, Math.PI / 2); det.push(w1);
    const w2 = cyl(0.5, 0.5, 0.4, 14); T(w2, -1.2, 0.35, 1.3, 0.3, 0, Math.PI / 2.4); det.push(w2);
    const plate = box(1.4, 0.06, 1.0); T(plate, 1.8, 0.1, 1.6, 0.1, 0.5, 0.2); det.push(plate);
    const gun = cyl(0.09, 0.12, 2.2, 8); T(gun, 0, 2.3, -1.2, Math.PI / 2 - 0.25, 0, 0); det.push(gun);
    parts.push({ g: merge(det), m: M('steelDark') });
    const deb = []; const r = rng('wreckdeb');
    for (let i = 0; i < 6; i++) deb.push(T(box(r.range(0.2, 0.6), 0.05, r.range(0.2, 0.5)), r.range(-2.5, 2.5), 0.03, r.range(-2.6, 2.6), 0, r() * 3, 0));
    parts.push({ g: merge(deb), m: M('rust') });
    return { variants: [parts], collider: { type: 'box', hx: 1.25, hz: 2.3, top: 1.9 }, place: 'edge', size: [1, 1], alongLane: true, cover: true };
  };

  K.pine = () => ({
    variants: [0, 1, 2].map((v) => {
      const r = rng(`pine${v}`);
      const H = r.range(8, 13);
      const trunk = cyl(0.1, 0.3, H * 0.94, 9); T(trunk, 0, H * 0.47, 0);
      const tu = trunk.attributes.uv; for (let i = 0; i < tu.count; i++) tu.setXY(i, tu.getX(i) * 2, tu.getY(i) * H * 0.45);
      // alpha-cut branch sprays in drooping tiers (snow-laden on ice maps)
      const crown = pineCrown(H, `pinecrown${v}`, { snow: themeKey === 'ice' });
      return [{ g: trunk, m: M('bark') }, { g: crown, m: M('pineNeedles'), sway: 1, swayH: H }];
    }),
    collider: { type: 'circle', r: 0.4, top: 12 }, place: 'outer', size: [0.7, 1.3],
  });

  K.antenna = () => {
    const H = 14, parts = [];
    const truss = [];
    const rr = 0.45;
    const corner = (i) => [Math.cos((i / 3) * Math.PI * 2) * rr, Math.sin((i / 3) * Math.PI * 2) * rr];
    for (let i = 0; i < 3; i++) { const [x, z] = corner(i); const g = cyl(0.04, 0.05, H, 5); T(g, x, H / 2, z); truss.push(g); }
    for (let y = 0.8; y < H; y += 1.2) for (let i = 0; i < 3; i++) {
      const [x0, z0] = corner(i), [x1, z1] = corner((i + 1) % 3);
      const L = Math.hypot(x1 - x0, 1.2, z1 - z0);
      const g = cyl(0.018, 0.018, L, 4);
      const mid = V((x0 + x1) / 2, y + 0.6, (z0 + z1) / 2);
      g.rotateX(Math.PI / 2); g.lookAt(V(x1 - x0, 1.2, z1 - z0));
      T(g, mid.x, mid.y, mid.z); truss.push(g);
    }
    parts.push({ g: merge(truss), m: M('steel') });
    const dish = lathe([[0, 0], [0.5, 0.08], [0.85, 0.28], [0.9, 0.3], [0.88, 0.3], [0.5, 0.1], [0.02, 0.02]], 18);
    T(dish, 0.6, H * 0.7, 0, 0, 0, -Math.PI / 2 + 0.2);
    const panels = box(0.5, 1.4, 0.12, 0.03); T(panels, 0, H * 0.82, -0.6);
    const panels2 = panels.clone(); T(panels2, 0, 0, 0, 0, 2.1, 0);
    parts.push({ g: merge([dish, panels, panels2]), m: M('paintWhite') });
    const hut = box(2.2, 2, 1.8, 0.1); T(hut, 1.6, 1, 0.4); parts.push({ g: hut, m: M('steelDark') });
    const l1 = sph(0.12, 8, 6); T(l1, 0, H + 0.1, 0); parts.push({ g: l1, m: M('glow:red') });
    const l2 = box(0.5, 0.08, 0.02); T(l2, 1.6, 1.6, 1.31); parts.push({ g: l2, m: M('glow:friendly') });
    return { variants: [parts], collider: { type: 'circle', r: 1.5, top: 14 }, place: 'outer', size: [0.9, 1.2], lights: [{ x: 1.6, y: 1.8, z: 1.8, color: 0x58c8ff, intensity: 4, range: 10 }] };
  };

  K.radar_dish = () => {
    const parts = [];
    const ped = lathe([[0, 0], [1.4, 0], [1.4, 0.4], [0.7, 0.6], [0.5, 2.2], [0.6, 2.4], [0, 2.4]], 16);
    parts.push({ g: ped, m: M('steelDark') });
    const yoke = merge([T(box(0.25, 1.6, 0.4, 0.05), -1.0, 3.0, 0), T(box(0.25, 1.6, 0.4, 0.05), 1.0, 3.0, 0), T(box(2.3, 0.3, 0.6, 0.06), 0, 2.4, 0)]);
    parts.push({ g: yoke, m: M('paintWhite') });
    const pts = []; for (let i = 0; i <= 10; i++) { const r = (i / 10) * 3; pts.push([r, r * r * 0.11]); } pts.push([3.02, 1.0], [2.9, 1.02]); for (let i = 10; i >= 0; i--) { const r = (i / 10) * 2.9; pts.push([r, r * r * 0.11 + 0.08]); }
    const dish = lathe(pts, 28); T(dish, 0, 3.4, 0, -1.0, 0, 0);
    parts.push({ g: dish, m: M('paintWhite') });
    const struts = []; for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2; const p0 = V(Math.cos(a) * 2.4, 0.66, Math.sin(a) * 2.4), p1 = V(0, 2.6, 0); const g = tube([p0, p1], 0.04, 2, 5); struts.push(g); }
    const horn = cyl(0.1, 0.22, 0.5, 10); T(horn, 0, 2.7, 0); struts.push(horn);
    const sg = merge(struts); T(sg, 0, 3.4, 0, -1.0, 0, 0); parts.push({ g: sg, m: M('steel') });
    const l = sph(0.1, 8, 6); T(l, 0, 3.4 + 2.9 * Math.cos(1.0), 2.9 * Math.sin(1.0)); parts.push({ g: l, m: M('glow:cyan') });
    return { variants: [parts], collider: { type: 'circle', r: 1.6, top: 6 }, place: 'outer', size: [1, 1.3] };
  };

  // ---- city
  K.car = () => {
    const colors = ['carRed', 'carBlue', 'carWhite', 'carBlack', 'carYellow'];
    const mk = (paint) => {
      const parts = [];
      const prof = [[-2.25, 0.35], [2.25, 0.35], [2.3, 0.75], [2.05, 0.95], [0.9, 1.05], [0.35, 1.5], [-1.2, 1.52], [-1.85, 1.05], [-2.3, 0.98]];
      const body = extrude(prof, 1.7, 0.08); T(body, 0, 0, 0, 0, Math.PI / 2, 0);
      parts.push({ g: body, m: M(paint) });
      const glass = extrude([[0.78, 1.08], [0.3, 1.47], [-1.15, 1.49], [-1.72, 1.08]], 1.62, 0.02); T(glass, 0, 0.0, 0, 0, Math.PI / 2, 0);
      parts.push({ g: glass, m: M('glass') });
      const wh = [];
      for (const sx of [-0.82, 0.82]) for (const sz of [-1.45, 1.45]) { const g = cyl(0.36, 0.36, 0.26, 16); T(g, sx, 0.36, sz, 0, 0, Math.PI / 2); wh.push(g); }
      const bump = box(1.75, 0.18, 0.15, 0.05); T(bump, 0, 0.45, 2.33); wh.push(bump); const b2 = bump.clone(); T(b2, 0, 0, -4.66); wh.push(b2);
      parts.push({ g: merge(wh), m: M('rubber') });
      const hl = merge([T(box(0.4, 0.1, 0.05, 0.02), -0.6, 0.85, 2.29), T(box(0.4, 0.1, 0.05, 0.02), 0.6, 0.85, 2.29)]);
      parts.push({ g: hl, m: M('glow:white') });
      const tl = merge([T(box(0.5, 0.08, 0.05, 0.02), -0.55, 0.88, -2.31), T(box(0.5, 0.08, 0.05, 0.02), 0.55, 0.88, -2.31)]);
      parts.push({ g: tl, m: M('glow:red') });
      const strip = box(1.6, 0.03, 0.03); T(strip, 0, 0.62, 2.3); parts.push({ g: strip, m: M('glow:cyan') });
      return parts;
    };
    return { variants: colors.map(mk), collider: { type: 'box', hx: 0.95, hz: 2.35, top: 1.5 }, place: 'edge', size: [1, 1], alongLane: true, cover: true };
  };

  K.streetlight = () => {
    const parts = [];
    const pole = merge([cyl(0.07, 0.12, 7, 10), T(cyl(0.2, 0.25, 0.5, 10), 0, -3.25, 0)]); T(pole, 0, 3.5, 0);
    const arm = tube([V(0, 6.9, 0), V(0, 7.4, 0.4), V(0, 7.5, 1.6), V(0, 7.4, 2.4)], 0.06, 12, 6);
    parts.push({ g: merge([pole, arm]), m: M('steelDark') });
    const head = box(0.4, 0.14, 0.9, 0.05); T(head, 0, 7.35, 2.5); parts.push({ g: head, m: M('steelDark') });
    const lens = box(0.3, 0.03, 0.75); T(lens, 0, 7.27, 2.5); parts.push({ g: lens, m: M('glow:lamp') });
    return { variants: [parts], collider: { type: 'circle', r: 0.25, top: 8 }, place: 'edge', size: [1, 1], faceLane: true, lights: [{ x: 0, y: 6.8, z: 2.5, color: 0xffd0a0, intensity: 10, range: 16, lamp: true }] };
  };

  K.neon_sign = () => ({
    variants: [0, 1, 2, 3].map((v) => {
      const parts = [];
      const fr = merge([T(cyl(0.06, 0.06, 4.2, 6), -1.1, 2.1, 0), T(cyl(0.06, 0.06, 4.2, 6), 1.1, 2.1, 0)]);
      parts.push({ g: fr, m: M('steelDark') });
      const back = box(2.6, 1.6, 0.15, 0.04); T(back, 0, 3.6, -0.05); parts.push({ g: back, m: M('signBack') });
      const face = signPlane(2.4, 1.4, v * 4 + 1); T(face, 0, 3.6, 0.04); parts.push({ g: face, m: M(`neon:${['pink', 'cyan', 'amber', 'violet'][v]}`), swayConst: (v * 0.37) % 1 });
      return parts;
    }),
    collider: { type: 'circle', r: 0.3, top: 5 }, place: 'edge', size: [1, 1], faceLane: true,
    lights: [{ x: 0, y: 3.6, z: 1.2, color: 0xff3cac, intensity: 6, range: 10, neon: true }],
  });

  K.dumpster = () => ({
    variants: ['dumpGreen', 'dumpBlue'].map((pm) => {
      const parts = [];
      const b = extrude([[-0.9, 0.15], [0.9, 0.15], [1.0, 1.3], [-1.0, 1.3]], 1.2, 0.04); T(b, 0, 0, 0); parts.push({ g: b, m: M(pm) });
      const lid = box(2.1, 0.08, 1.3, 0.03); T(lid, 0, 1.36, -0.05, -0.12, 0, 0); parts.push({ g: lid, m: M('rubber') });
      const wh = []; for (const sx of [-0.8, 0.8]) for (const sz of [-0.45, 0.45]) wh.push(T(cyl(0.09, 0.09, 0.06, 8), sx, 0.09, sz, 0, 0, Math.PI / 2));
      const bars = T(box(0.06, 0.06, 1.3), 1.05, 0.9, 0); wh.push(bars); wh.push(T(bars.clone(), -2.1, 0, 0));
      parts.push({ g: merge(wh), m: M('steelDark') });
      const bag = rockGeo(0.35, 5, { detail: 1, squash: 0.8 }); T(bag, 1.35, 0.25, 0.2); parts.push({ g: bag, m: M('rubber') });
      return parts;
    }),
    collider: { type: 'box', hx: 1.05, hz: 0.65, top: 1.4 }, place: 'edge', size: [1, 1], alongLane: true, cover: true,
  });

  K.barrier = () => {
    const prof = [[-0.3, 0], [0.3, 0], [0.3, 0.08], [0.12, 0.3], [0.1, 0.85], [-0.1, 0.85], [-0.12, 0.3], [-0.3, 0.08]];
    const g = extrude(prof, 2.4, 0.03); T(g, 0, 0, 0, 0, Math.PI / 2, 0);
    const stripe = box(2.2, 0.16, 0.02); T(stripe, 0, 0.62, 0.115, -0.04);
    const s2 = stripe.clone(); T(s2, 0, 0, -0.23, 0.08);
    const refl = merge([T(box(0.12, 0.06, 0.02), -0.8, 0.45, 0.125), T(box(0.12, 0.06, 0.02), 0.8, 0.45, 0.125)]);
    return { variants: [[{ g, m: M('concreteLight') }, { g: merge([stripe, s2]), m: M('hazard') }, { g: refl, m: M('glow:amber') }]], collider: { type: 'box', hx: 1.25, hz: 0.32, top: 0.9 }, place: 'cover', size: [1, 1], cover: true };
  };

  K.vending = () => ({
    variants: ['glow:cyan', 'glow:pink'].map((gm, i) => {
      const parts = [];
      const b = box(1.1, 2.0, 0.8, 0.05); T(b, 0, 1.0, 0); parts.push({ g: b, m: M(i ? 'carRed' : 'carBlue') });
      const face = box(0.75, 1.3, 0.02); T(face, -0.1, 1.2, 0.41); parts.push({ g: face, m: M(gm) });
      const slot = box(0.3, 0.18, 0.04); T(slot, 0.35, 0.45, 0.41); parts.push({ g: slot, m: M('steelDark') });
      const pad = box(0.16, 0.5, 0.02); T(pad, 0.38, 1.25, 0.41); parts.push({ g: pad, m: M('glow:white') });
      return parts;
    }),
    collider: { type: 'box', hx: 0.6, hz: 0.45, top: 2 }, place: 'wall', size: [1, 1], lights: [{ x: 0, y: 1.2, z: 1.0, color: 0x40e0ff, intensity: 3, range: 6 }],
  });

  K.bus_stop = () => {
    const parts = [];
    const fr = [];
    for (const sx of [-1.8, 1.8]) for (const sz of [-0.6, 0.6]) fr.push(T(box(0.08, 2.5, 0.08), sx, 1.25, sz));
    fr.push(T(box(3.9, 0.1, 1.6, 0.03), 0, 2.55, 0, 0.05, 0, 0));
    fr.push(T(box(2.6, 0.08, 0.4), 0.3, 0.48, -0.3));
    parts.push({ g: merge(fr), m: M('steelDark') });
    const glass = merge([T(box(3.5, 1.9, 0.03), 0, 1.35, -0.62), T(box(0.03, 1.9, 1.1), -1.8, 1.35, 0)]);
    parts.push({ g: glass, m: M('glassClear') });
    const ad = box(1.1, 1.7, 0.08); T(ad, 1.8, 1.3, 0); parts.push({ g: ad, m: M('adposter') });
    return { variants: [parts], collider: { type: 'box', hx: 1.9, hz: 0.7, top: 2.6 }, place: 'wall', size: [1, 1], lights: [{ x: 1.8, y: 1.4, z: 1, color: 0x8ad8ff, intensity: 2, range: 6 }] };
  };

  // ---- industrial
  K.pipe = () => {
    const mk = (n) => {
      const parts = [], pipes = [], fl = [];
      for (let i = 0; i < n; i++) {
        const r = 0.35 - i * 0.08, y = 0.6 + i * 0.75;
        pipes.push(T(cyl(r, r, 8, 14, true), 0, y, -i * 0.15, Math.PI / 2, 0, 0));
        for (const z of [-3.9, 0, 3.9]) fl.push(T(cyl(r + 0.07, r + 0.07, 0.14, 14), 0, y, z, Math.PI / 2, 0, 0));
      }
      parts.push({ g: merge(pipes), m: M(themeKey === 'concrete' ? 'rust' : 'pipePaint') });
      const sup = [];
      for (const z of [-2.5, 2.5]) { sup.push(T(box(1.1, 0.12, 0.25), 0, 0.2, z)); sup.push(T(box(0.12, 0.7 + n * 0.75, 0.2), -0.5, (0.7 + n * 0.75) / 2, z)); }
      const wheel = tor(0.25, 0.03, 6, 14); T(wheel, 0.45, 0.6, 1.2, 0, Math.PI / 2, 0); sup.push(wheel);
      sup.push(T(cyl(0.04, 0.04, 0.4, 6), 0.3, 0.6, 1.2, 0, 0, Math.PI / 2));
      parts.push({ g: merge([...fl, ...sup]), m: M('steelDark') });
      const valve = cyl(0.04, 0.04, 0.04, 8); T(valve, 0.45, 0.6, 1.2, 0, 0, Math.PI / 2); parts.push({ g: valve, m: M('paintRed') });
      return parts;
    };
    return { variants: [mk(1), mk(2), mk(3)], collider: { type: 'box', hx: 0.55, hz: 4, top: 2 }, place: 'wall', size: [1, 1], alongLane: true };
  };

  K.tank_silo = () => {
    const parts = [];
    const H = 9, Rr = 2.6;
    const body = lathe([[0, 0], [Rr, 0], [Rr, H], [Rr * 0.85, H + 0.8], [Rr * 0.45, H + 1.3], [0, H + 1.45]], 24);
    parts.push({ g: body, m: M('tankPaint') });
    const bands = []; for (const y of [1.5, 4, 6.5]) bands.push(T(cyl(Rr + 0.05, Rr + 0.05, 0.2, 24, true), 0, y, 0));
    const legs = []; for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.4; legs.push(T(box(0.3, 1.2, 0.3), Math.cos(a) * (Rr - 0.2), 0.6, Math.sin(a) * (Rr - 0.2))); }
    const lad = []; for (const s of [-0.22, 0.22]) lad.push(T(cyl(0.03, 0.03, H, 5), s, H / 2, Rr + 0.25)); for (let y = 0.4; y < H; y += 0.35) lad.push(T(cyl(0.02, 0.02, 0.44, 4), 0, y, Rr + 0.25, 0, 0, Math.PI / 2));
    for (let y = 2.5; y < H; y += 0.9) lad.push(T(tor(0.38, 0.02, 4, 10, Math.PI), 0, y, Rr + 0.25, Math.PI / 2, 0, 0));
    const rail = T(tor(Rr * 0.8, 0.03, 4, 32), 0, H + 1.3, 0, Math.PI / 2, 0, 0);
    parts.push({ g: merge([...bands, ...legs, ...lad, rail]), m: M('steelDark') });
    const sig = box(1.6, 0.6, 0.02); T(sig, 0, 5.2, Rr + 0.02); parts.push({ g: sig, m: M('hazard') });
    const pipe = tube([V(Rr * 0.7, 0.8, 0), V(Rr + 0.8, 0.8, 0), V(Rr + 1.4, 0.4, 0), V(Rr + 1.6, 0.1, 0)], 0.25, 8, 8); parts.push({ g: pipe, m: M('pipePaint') });
    const l = sph(0.12, 8, 6); T(l, 0, H + 1.5, 0); parts.push({ g: l, m: M('glow:red') });
    return { variants: [parts], collider: { type: 'circle', r: Rr + 0.3, top: 11 }, place: 'outer', size: [0.8, 1.3] };
  };

  K.conveyor = () => {
    const parts = [];
    const L = 7;
    const frame = [T(box(0.12, 0.25, L), -0.65, 1.0, 0), T(box(0.12, 0.25, L), 0.65, 1.0, 0)];
    for (let z = -L / 2 + 0.5; z < L / 2; z += 1.6) for (const sx of [-0.6, 0.6]) frame.push(T(box(0.1, 1, 0.1), sx, 0.5, z));
    parts.push({ g: merge(frame), m: M('paintYellow') });
    const rol = []; for (let z = -L / 2 + 0.2; z < L / 2; z += 0.35) rol.push(T(cyl(0.07, 0.07, 1.2, 8), 0, 1.05, z, 0, 0, Math.PI / 2));
    parts.push({ g: merge(rol), m: M('steel') });
    const belt = box(1.15, 0.04, L); T(belt, 0, 1.13, 0); parts.push({ g: belt, m: M('rubber') });
    const scrap = []; const r = rng('scrap'); for (let i = 0; i < 4; i++) scrap.push(T(box(r.range(0.4, 0.8), r.range(0.3, 0.5), r.range(0.4, 0.8), 0.05), r.range(-0.2, 0.2), 1.35, -L / 2 + 1 + i * 1.6, 0, r() * 2, 0));
    parts.push({ g: merge(scrap), m: M('robotScrap') });
    const lamp = T(box(0.15, 0.15, 0.15), 0.65, 1.25, L / 2 - 0.2); parts.push({ g: lamp, m: M('glow:amber') });
    return { variants: [parts], collider: { type: 'box', hx: 0.75, hz: L / 2, top: 1.4 }, place: 'edge', size: [1, 1], alongLane: true, cover: true };
  };

  K.crane = () => {
    const parts = [];
    const H = 9;
    const col = merge([cyl(0.35, 0.45, H, 12), T(cyl(0.9, 1.0, 0.4, 12), 0, -H / 2 + 0.2, 0)]); T(col, 0, H / 2, 0);
    parts.push({ g: col, m: M('paintYellow') });
    const jib = extrude([[0, 0], [0.5, 0], [0.5, 0.15], [0.32, 0.15], [0.32, 0.55], [0.5, 0.55], [0.5, 0.7], [0, 0.7], [0, 0.55], [0.18, 0.55], [0.18, 0.15], [0, 0.15]], 6, 0.02);
    T(jib, -0.25, H - 0.6, 3);
    const brace = tube([V(0, H - 3, 0.3), V(0, H - 0.6, 4)], 0.07, 2, 6);
    parts.push({ g: merge([jib, brace]), m: M('paintYellow') });
    const hoist = box(0.6, 0.5, 0.8, 0.06); T(hoist, 0, H - 0.95, 4.6);
    const chain = cyl(0.03, 0.03, 3.2, 5); T(chain, 0, H - 2.8, 4.6);
    const hook = tor(0.22, 0.06, 6, 12, Math.PI * 1.4); T(hook, 0, H - 4.6, 4.6, 0, Math.PI / 2, 0);
    parts.push({ g: merge([hoist, chain, hook]), m: M('steelDark') });
    const hz = box(0.74, 0.4, 0.02); T(hz, 0, H - 2, 0.37); parts.push({ g: hz, m: M('hazard') });
    const l = sph(0.1, 8, 6); T(l, 0, H - 0.6, 5.9); parts.push({ g: l, m: M('glow:amber') });
    return { variants: [parts], collider: { type: 'circle', r: 0.55, top: 10 }, place: 'wall', size: [1, 1], faceLane: true };
  };

  K.slag_pool = () => {
    const parts = [];
    const rim = lathe([[1.9, 0.0], [2.2, 0.0], [2.3, 0.2], [2.1, 0.35], [1.8, 0.25], [1.7, 0.1]], 20);
    const pr = rim.attributes.position;
    for (let i = 0; i < pr.count; i++) { const x = pr.getX(i), z = pr.getZ(i); const k = 1 + (fbm3(x, 0, z, 2, 3) - 0.5) * 0.25; pr.setX(i, x * k); pr.setZ(i, z * k); }
    rim.computeVertexNormals();
    parts.push({ g: rim, m: M('rockDark') });
    const s = new THREE.CircleGeometry(1.95, 24); T(s, 0, 0.12, 0, -Math.PI / 2, 0, 0); parts.push({ g: s, m: M('slag') });
    const crust = []; const r = rng('crust'); for (let i = 0; i < 4; i++) crust.push(T(rockGeo(0.35, i + 3, { detail: 0, squash: 0.3 }), r.range(-1.1, 1.1), 0.12, r.range(-1.1, 1.1)));
    parts.push({ g: merge(crust), m: M('rockDark') });
    return { variants: [parts], collider: { type: 'circle', r: 2.1, top: 10 }, place: 'edge', size: [0.7, 1.1], lights: [{ x: 0, y: 1.2, z: 0, color: 0xff6a20, intensity: 9, range: 12, pulse: true }] };
  };

  K.robot_husk = () => ({
    variants: [0, 1].map((v) => {
      const parts = [];
      const torso = box(1.4, 1.1, 0.9, 0.18); T(torso, 0, 0.55, 0, 0.2, 0.3 + v, 1.2);
      const head = box(0.6, 0.45, 0.55, 0.12); T(head, 1.0, 0.3, 0.4, 0.3, 0.6, 0.2);
      const arm = merge([T(cyl(0.16, 0.13, 1.2, 10), -0.6, 0.25, 0.9, Math.PI / 2, 0.4, 0), T(cyl(0.13, 0.1, 1.0, 10), -1.3, 0.15, 1.3, Math.PI / 2, 1.2, 0)]);
      const leg = merge([T(cyl(0.2, 0.16, 1.4, 10), -0.4, 0.25, -1.0, Math.PI / 2 - 0.2, -0.3, 0), T(box(0.5, 0.25, 0.8, 0.08), -0.7, 0.12, -1.8, 0, -0.3, 0)]);
      parts.push({ g: merge([torso, head]), m: M('robotScrap') }, { g: merge([arm, leg]), m: M('steelDark') });
      const eye = sph(0.08, 8, 6); T(eye, 1.25, 0.36, 0.55); parts.push({ g: eye, m: M('glow:deadeye') });
      const plates = []; const r = rng(`husk${v}`); for (let i = 0; i < 5; i++) plates.push(T(box(r.range(0.2, 0.5), 0.04, r.range(0.2, 0.4)), r.range(-2, 2), 0.02, r.range(-2, 2), 0, r() * 3, 0));
      parts.push({ g: merge(plates), m: M('rust') });
      return parts;
    }),
    collider: { type: 'circle', r: 1.0, top: 1.1 }, place: 'edge', size: [1, 1.4], cover: true,
  });

  // ---- jungle / dam
  K.tree = () => ({
    variants: [0, 1, 2].map((v) => {
      const r = rng(`tree${v}`);
      const H = r.range(11, 17);
      const lean = r.range(-1.2, 1.2);
      const pts = [V(0, 0, 0), V(lean * 0.3, H * 0.3, r.range(-0.5, 0.5)), V(lean * 0.8, H * 0.65, r.range(-0.8, 0.8)), V(lean, H * 0.9, 0)];
      const trunk = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 12, 0.38, 8, false);
      const tp = trunk.attributes.position;
      for (let i = 0; i < tp.count; i++) { const y = tp.getY(i); const k = 1 - (y / H) * 0.55; const c = new THREE.Vector3(lean * (y / H), y, 0); tp.setX(i, c.x + (tp.getX(i) - c.x) * k); tp.setZ(i, tp.getZ(i) * k); }
      trunk.computeVertexNormals();
      const roots = [];
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2 + r(); roots.push(tube([V(0, 1.6, 0), V(Math.cos(a) * 0.7, 0.6, Math.sin(a) * 0.7), V(Math.cos(a) * 1.5, -0.1, Math.sin(a) * 1.5)], 0.14, 6, 5)); }
      const leaves = [];
      const top = pts[3];
      for (let i = 0; i < 7; i++) { const a = r() * Math.PI * 2, d = r.range(0.5, 3.2); leaves.push(leafCluster(r.range(2.0, 3.0), 46, 1.5, `tl${v}-${i}`, top.x + Math.cos(a) * d, top.y + r.range(-1.2, 1.4), top.z + Math.sin(a) * d)); }
      // a few lower branches with their own leaf clumps
      for (let i = 0; i < 3; i++) { const a = r() * Math.PI * 2, y = H * r.range(0.5, 0.7), L = r.range(2.2, 3.4); const c = V(lean * y / H + Math.cos(a) * L, y + L * 0.45, Math.sin(a) * L); roots.push(tube([V(lean * y / H, y, 0), V(lean * y / H + Math.cos(a) * L * 0.5, y + L * 0.2, Math.sin(a) * L * 0.5), c], 0.09, 6, 5)); leaves.push(leafCluster(r.range(1.2, 1.7), 22, 1.3, `tb${v}-${i}`, c.x, c.y, c.z)); }
      const vines = [];
      for (let i = 0; i < 4; i++) { const a = r() * 6.28, d = r.range(1.5, 3.2), L = r.range(3, 6); const x = top.x + Math.cos(a) * d, z = top.z + Math.sin(a) * d; vines.push(tube([V(x, top.y - 1, z), V(x + 0.2, top.y - 1 - L * 0.5, z), V(x - 0.1, top.y - 1 - L, z + 0.1)], 0.04, 6, 4)); }
      // bark texture runs along the trunk: tube uv is (along, around) -> swap to (around, along)
      for (const tg of [trunk, ...roots]) { const tu = tg.attributes.uv; for (let i = 0; i < tu.count; i++) { const a = tu.getX(i), b = tu.getY(i); tu.setXY(i, b * 2, a * H * 0.35); } }
      return [{ g: merge([trunk, ...roots]), m: M('bark') }, { g: merge(leaves), m: M(v === 1 ? 'foliageLight' : 'foliage'), sway: 0.6, swayH: H }, { g: merge(vines), m: M('vine'), sway: 0.6, swayH: H }];
    }),
    collider: { type: 'circle', r: 0.6, top: 15 }, place: 'outer', size: [0.75, 1.25],
  });

  K.bush = () => ({
    variants: [0, 1, 2].map((v) => {
      const r = rng(`bush${v}`); const bl = [];
      for (let i = 0; i < 4; i++) bl.push(leafCluster(r.range(0.6, 0.95), 20, 0.8, `bush${v}-${i}`, r.range(-0.7, 0.7), r.range(0.45, 0.8), r.range(-0.7, 0.7)));
      return [{ g: merge(bl), m: M(v === 2 ? 'foliageLight' : 'foliage'), sway: 0.35, swayH: 1.5 }];
    }),
    collider: null, place: 'both', size: [0.8, 1.4],
  });

  K.fern = () => ({
    variants: [0, 1].map((v) => {
      const r = rng(`fern${v}`); const fr = [];
      const n = 9 + v * 3;
      for (let i = 0; i < n; i++) { const g = frondGeo(r.range(1.0, 1.7), 0.22, 0.45); T(g, 0, 0.05, 0, -r.range(0.1, 0.5), (i / n) * Math.PI * 2 + r() * 0.3, 0); fr.push(g); }
      return [{ g: merge(fr), m: M('fern'), sway: 0.5, swayH: 1 }];
    }),
    collider: null, place: 'both', size: [0.8, 1.3],
  });

  K.ruin_pillar = () => ({
    variants: [0, 1].map((v) => {
      const r = rng(`pil${v}`);
      const H = r.range(2.5, 5.5);
      const g = box(1.0, H, 1.0, 0.06);
      const p = g.attributes.position;
      for (let i = 0; i < p.count; i++) { if (p.getY(i) > H / 2 - 0.1) p.setY(i, H / 2 - 0.1 - Math.abs(fbm3(p.getX(i) * 3, 0, p.getZ(i) * 3, 2, v) - 0.4) * 1.2); }
      g.computeVertexNormals(); T(g, 0, H / 2, 0, 0, 0, r.range(-0.08, 0.08));
      const cap = box(1.4, 0.35, 1.4, 0.05); T(cap, 0.1, 0.17, 0);
      const reb = []; for (let i = 0; i < 4; i++) reb.push(T(cyl(0.025, 0.025, 1.2, 4), (i % 2 - 0.5) * 0.6, H - 0.2, (Math.floor(i / 2) - 0.5) * 0.6, r.range(-0.4, 0.4), 0, r.range(-0.4, 0.4)));
      const chunk = T(rockGeo(0.5, v + 4, { detail: 0 }), 1.1, 0.2, 0.4);
      return [{ g: merge([g, cap, chunk]), m: M('concreteMoss') }, { g: merge(reb), m: M('rust') }];
    }),
    collider: { type: 'box', hx: 0.7, hz: 0.7, top: 5 }, place: 'edge', size: [1, 1],
  });

  return K;
}

/** Plane geometry showing one cell of the 4x4 neon atlas. */
export function signPlane(w, h, cell) {
  const g = new THREE.PlaneGeometry(w, h);
  const uv = g.attributes.uv;
  const cx = cell % 4, cy = 3 - Math.floor(cell / 4);
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (cx + uv.getX(i)) / 4, (cy + uv.getY(i)) / 4);
  return g;
}
