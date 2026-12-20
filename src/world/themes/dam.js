// Overgrown Dam: stepped concrete retaining walls with moss and hanging vines,
// jungle canopy on top, rolling green hills and the giant arch dam with
// spillway waterfalls behind the base.
import * as THREE from 'three';
import { fbm2, smooth, rng } from '../noise.js';
import { terrainMaterial, waterfallMaterial } from '../worldMaterials.js';
import { addStrip, addFarTerrain, profileHeight, walkOutline, cpDistance } from './common.js';
import { T, box, cyl, merge, tube } from '../propLib.js';
import { extSample } from '../terrain.js';
import { leafCluster } from '../foliage.js';

function leafBlob(r, seed) {
  const g = new THREE.IcosahedronGeometry(r, 0);
  const p = g.attributes.position;
  const R = rng(seed);
  for (let i = 0; i < p.count; i++) p.setXYZ(i, p.getX(i) * (0.7 + R() * 0.6), p.getY(i) * 0.6, p.getZ(i) * (0.7 + R() * 0.6));
  g.computeVertexNormals();
  return g;
}

export default {
  id: 'concrete',
  floor: 'grass', floorTile: 7, rockTex: 'concrete',
  sky: { cloudCover: 0.45, cloudScale: 0.75, cloudColor: 0xffffff, cloudShade: 0x8aa0a8, halo: 1.0, sunSize: 0.001 },
  hemiScale: 0.5, envIntensity: 0.75,
  caps: { start: 10, end: 8 },
  palette: { crate: 0x4a5a3a, wreck: 0x4a5040, base: 0x5a6a58, sandbag: 0x7a7458, pipe: 0x5a6a5a, bark: 0x4a3c2e, rock: 0x9a9a90 },
  props: { tree: 0.7, bush: 3, fern: 3.5, rock: 1.6, ruin_pillar: 1.2, crate: 1.4, pipe: 0.8, wreck: 0.7 },
  scatter: { spacing: [4, 7], outerCount: 190, outerRange: [4, 30] },
  spawnTint: 0xff3020, baseAccent: 0x6aff9a,

  build(W) {
    const { M, B, rng: R } = W;
    const T1 = (d, side) => 6 + 3 * smooth(0.3, 0.7, fbm2(d * 0.02 + 5, side * 3, 2, 7));
    const T2 = (d, side) => T1(d, side) + 5 + 4 * smooth(0.3, 0.7, fbm2(d * 0.015, side * 7 + 2, 2, 9)) + (side === 0 ? 4 : 0);
    const profile = (o) => {
      const h1 = T1(o.d, o.side), h2 = T2(o.d, o.side);
      const n = fbm2(o.d * 0.03, o.side * 2, 2, 4);
      // tier faces subdivided vertically so the vertex tint can carry run-off streaks and a damp foot
      const l1 = (t) => 0.45 + (h1 - 0.45) * t, l2 = (t) => h1 + 0.45 + (h2 - h1 - 0.45) * t;
      return [[0.05, -0.5, 0], [0.05, 0, 0], [0.12, 0.45, 0], [0.12, l1(0.2), 0], [0.12, l1(0.5), 0], [0.12, l1(0.8), 0], [0.12, h1, 0], [1.6, h1 + 0.05, 0], [1.7, h1 + 0.45, 0],
        [1.72, l2(0.3), 0], [1.76, l2(0.7), 0], [1.8, h2, 0], [3.3, h2 + 0.1, 0], [3.4, h2 + 0.65, 0],
        [6, h2 + 0.9, 0.5], [12, h2 + 1.6 + n * 2, 1], [22, h2 + 3 + n * 4, 1], [34, h2 + 5 + n * 6, 1]];
    };
    const wallMat = terrainMaterial('concrete', { sideScale: 1 / 12, topScale: 1 / 8, topMin: 0.5, topMax: 0.72 });
    M.register('damWall', wallMat);
    addStrip(W, profile, wallMat, {
      amp: 1.4, freq: 0.08, vAmp: 0.6,
      tint: (o, e0, y, c, nz) => {
        const ao = 0.6 + 0.4 * smooth(0, 3, y); const v = 0.88 + (nz - 0.5) * 0.3;
        // water run-off: dark streaks hanging below each tier lip, varying along the wall
        const h1 = T1(o.d, o.side), lip = y <= h1 + 0.2 ? h1 : T2(o.d, o.side);
        const s = fbm2(o.d * 0.9, o.side * 3 + 1, 3, 11);
        const run = smooth(0.4, 0.66, s) * (1 - smooth(0, 2.5 + s * 7, lip - y)) * 0.55;
        const damp = (1 - smooth(0, 1.8, y)) + (y > h1 + 0.2 ? (1 - smooth(0, 1.2, y - h1 - 0.45)) * 0.6 : 0); // wet mossy foot of each tier
        const k = ao * v * (1 - run);
        c.setRGB(k * (1 - damp * 0.34), k * (1 - damp * 0.16), k * 0.96 * (1 - damp * 0.42));
      },
    });
    W.terrainHeight = (x, z) => { const i = W.field.info(x, z); if (i.e < 4) return null; return profileHeight(profile, i.d, i.side, i.e); };

    // hanging vines with leaves (sway)
    const vines = [], leaves = [];
    const leafG = [0, 1, 2].map((k) => leafCluster(0.32, 7, 0.42, `vleaf${k}`));
    for (const f of walkOutline(W.outline, () => 0.8 + R() * 1.6, 1)) {
      if (R() < 0.5) continue;
      const top = R() < 0.55 ? T2(f.d, f.side) + 0.6 : T1(f.d, f.side) + 0.4;
      const eTop = top > T1(f.d, f.side) + 1 ? 1.85 : 0.16;
      const len = 2 + R() * Math.min(top - 0.5, 8);
      const p0 = f.p.clone().addScaledVector(f.n, eTop + 0.08).setY(top);
      const sway = f.n.clone().multiplyScalar(-0.15);
      const pts = [p0, p0.clone().add(sway).setY(top - len * 0.5), p0.clone().addScaledVector(f.t, (R() - 0.5) * 0.6).setY(top - len)];
      // keep vines outside the lane
      for (const q of pts) { const e = W.field.e(q.x, q.z); if (e < 0.12) q.addScaledVector(f.n, 0.12 - e); }
      const vg = tube(pts, 0.035 + R() * 0.03, 8, 4);
      const sw = new Float32Array(vg.attributes.position.count);
      for (let k = 0; k < sw.length; k++) sw[k] = Math.min(1, (Math.floor(k / 5) / 8) * len / 6);
      vg.setAttribute('aSway', new THREE.BufferAttribute(sw, 1));
      vines.push(vg);
      const c = new THREE.CatmullRomCurve3(pts);
      const nl = Math.floor(len / 0.9);
      for (let k = 0; k <= nl; k++) {
        const t = k / Math.max(1, nl), q = c.getPoint(t);
        const g = leafG[k % 3].clone(); T(g, q.x + f.n.x * 0.1, q.y, q.z + f.n.z * 0.1, R() * 3, R() * 3, 0);
        g.setAttribute('aSway', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(Math.min(1, t * len / 6)), 1));
        leaves.push(g);
      }
    }
    if (vines.length) B.add(merge(vines), M('vine'), null);
    for (let i = 0; i < leaves.length; i += 400) B.add(merge(leaves.slice(i, i + 400)), M('foliage'), null);
    // NB: sway weight grows downward for vines -> invert via base above (weights clamp at 0..1.5)
    leafG.forEach((g) => g.dispose());

    // drain outlets with water trickles
    const water = M.register('water', waterfallMaterial()); water.side = THREE.DoubleSide; water.userData.noShadow = true;
    for (const f of walkOutline(W.outline, 70, 30)) {
      if (f.part !== 'left' && f.part !== 'right') continue;
      if (f.d < W.startClear || f.d > W.baseStart || cpDistance(W, f.d) < 10) continue;
      const y = T1(f.d, f.side) - 1.6;
      const p = f.p.clone().addScaledVector(f.n, 0.14).setY(y);
      const yaw = Math.atan2(-f.n.x, -f.n.z);
      B.place(T(new THREE.TorusGeometry(0.55, 0.12, 8, 18), 0, 0, 0), M('rust'), p.x, p.y, p.z, yaw);
      B.place(new THREE.CircleGeometry(0.5, 16), M('rubber'), p.x - f.n.x * 0.02, p.y, p.z - f.n.z * 0.02, yaw);
      const pl = new THREE.PlaneGeometry(0.6, y);
      const uv = pl.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setY(i, uv.getY(i) * y);
      T(pl, 0, -y / 2, 0.2);
      B.place(pl, water, p.x, p.y - 0.3, p.z, yaw);
      const puddle = new THREE.CircleGeometry(1.4, 18); puddle.rotateX(-Math.PI / 2);
      B.place(puddle, M('puddle'), p.x - f.n.x * 0.9, 0.015, p.z - f.n.z * 0.9, 0);
    }

    // far hills
    const farMat = terrainMaterial('concrete', { sideScale: 1 / 30, topScale: 1 / 14, topMin: 0.15, topMax: 0.45 });
    M.register('hills', farMat);
    addFarTerrain(W, (x, z, i) => {
      const h = T2(i.d, i.side);
      if (i.e < 26) return -4 + (h - 8) * smooth(10, 26, i.e);
      const base = h + 5 + fbm2(x * 0.012, z * 0.012, 3, 4) * 6;
      const hills = fbm2(x * 0.005 + 7, z * 0.005, 4, 17) * 130 - 30;
      return base + smooth(36, 180, i.e) * Math.max(0, hills) - (1 - smooth(26, 36, i.e)) * 12;
    }, farMat, { cell: 12, tint: (x, y, z, c) => { const v = 0.75 + fbm2(x * 0.03, z * 0.03, 2, 3) * 0.5; c.setRGB(v * 0.9, v, v * 0.85); } });

    // canopy blobs on the hills (backdrop forest)
    const canopy = [];
    const blob = [0, 1, 2].map((k) => leafBlob(1, `can${k}`));
    const bb = W.field.bounds;
    for (let i = 0; i < 2600 && canopy.length < 420; i++) {
      const x = bb.minX - 200 + R() * (bb.maxX - bb.minX + 400), z = bb.minZ - 160 + R() * (bb.maxZ - bb.minZ + 320);
      const inf = W.field.info(x, z);
      if (inf.e < 32) continue;
      const h = T2(inf.d, inf.side);
      const base = h + 5 + fbm2(x * 0.012, z * 0.012, 3, 4) * 6;
      const hills = fbm2(x * 0.005 + 7, z * 0.005, 4, 17) * 130 - 30;
      const y = base + smooth(36, 180, inf.e) * Math.max(0, hills);
      const s = 4 + R() * 6;
      const g = blob[canopy.length % 3].clone();
      T(g, x, y + s * 0.4, z, 0, R() * 6, 0, s, s * 0.8, s);
      canopy.push(g);
    }
    for (let i = 0; i < canopy.length; i += 150) B.add(merge(canopy.slice(i, i + 150)), M('canopy'), null, { far: true });
    blob.forEach((g) => g.dispose());

    // the arch dam behind the base
    const L = W.lane.length;
    const se = extSample(W.lane, L, { pos: new THREE.Vector3(), dir: new THREE.Vector3(), right: new THREE.Vector3(), width: 0 });
    const Rr = 170, Hd = 62;
    const C = se.pos.clone().addScaledVector(se.dir, 40 - Rr);
    const damG = [], dark = [], falls = [], lights = [];
    const A = 0.62, N = 40;
    const ptAt = (a, r) => C.clone().addScaledVector(se.dir, Math.cos(a) * r).addScaledVector(se.right, Math.sin(a) * r);
    const pos = [], idx = [];
    const prof = [[0, -4], [6, 0], [3, Hd * 0.5], [0.5, Hd], [0.5, Hd + 3], [-6, Hd + 3], [-6, Hd + 1]];
    for (let i = 0; i <= N; i++) {
      const a = -A + (2 * A * i) / N;
      for (const [dr, y] of prof) { const p = ptAt(a, Rr - dr); pos.push(p.x, y, p.z); }
    }
    const K = prof.length;
    for (let i = 0; i < N; i++) for (let k = 0; k < K - 1; k++) { const a = i * K + k, b = (i + 1) * K + k; idx.push(a, a + 1, b, b, a + 1, b + 1); }
    const dg = new THREE.BufferGeometry();
    dg.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); dg.setIndex(idx); dg.computeVertexNormals();
    damG.push(dg);
    // spillway bays + waterfalls + towers
    for (let i = -2; i <= 2; i++) {
      const a = i * 0.075;
      const p = ptAt(a, Rr - 0.8);
      const yaw = Math.atan2(-Math.cos(a) * se.dir.x - Math.sin(a) * se.right.x, -Math.cos(a) * se.dir.z - Math.sin(a) * se.right.z);
      const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(p.x, 0, p.z);
      B.add(T(box(7, 5, 1.2), 0, Hd - 4, 0.2), M('rubber'), m);
      const fall = new THREE.PlaneGeometry(6.4, Hd - 6, 1, 8);
      const fp = fall.attributes.position, fu = fall.attributes.uv;
      for (let k = 0; k < fp.count; k++) { const t = 1 - fu.getY(k); fp.setZ(k, 0.6 + Math.pow(t, 1.8) * 9 * (1 - t * 0.6)); fu.setY(k, fu.getY(k) * (Hd - 6)); }
      fall.translate(0, (Hd - 6) / 2 - 3, 0);
      falls.push({ g: fall, m });
      B.add(T(box(3, 10, 3, 0.2), 0, Hd + 5, -2), M('concreteLight'), m);
      B.add(T(box(3.2, 0.4, 3.2), 0, Hd + 10.2, -2), M('steelDark'), m);
      lights.push({ g: T(box(2, 0.4, 0.05), 0, Hd + 8, -0.48), m });
    }
    for (const g of damG) { B.add(g, M('damFace'), null); }
    for (const f of falls) B.add(f.g, water, f.m);
    for (const l of lights) B.add(l.g, M('glow:green'), l.m);
    // mist at the dam foot
    void dark;
  },
};
