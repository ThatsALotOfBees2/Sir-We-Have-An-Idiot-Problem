// Rust Canyon: layered sandstone cliffs with strata and ledges, mesas on the
// horizon, a natural rock arch, mining scaffolds and rails.
import * as THREE from 'three';
import { fbm2, fbm3, smooth } from '../noise.js';
import { terrainMaterial } from '../worldMaterials.js';
import { addStrip, addFarTerrain, profileHeight, walkOutline, cpDistance } from './common.js';

const LEDGES = [0, 0.7, 0.25, 1.1, 0.45, 1.5, 0.7, 1.9];

export default {
  id: 'canyon',
  floor: 'sand', floorTile: 7, rockTex: 'canyon',
  sky: { cloudCover: 0.32, cloudScale: 0.7, cloudColor: 0xfff2e0, cloudShade: 0xc08a70, halo: 1.2, sunSize: 0.0011, glow: 0.25, glowColor: 0xffa060 },
  hemiScale: 0.55, envIntensity: 0.7,
  caps: { start: 10, end: 8 },
  palette: { wreck: 0x6a5a40, crate: 0x6a6040, sandbag: 0xa08860, base: 0x7a7060 },
  props: { rock: 3, boulder: 2, mining_cart: 1.2, scaffold: 1, barrel: 2, crate: 2, cactus: 1.6, wreck: 0.8 },
  scatter: { spacing: [5, 9], outerCount: 70, outerRange: [5, 24] },
  spawnTint: 0xff3020, baseAccent: 0x4dd17a,

  build(W) {
    const H = (d, side) => 12 + 18 * smooth(0.3, 0.7, fbm2(d * 0.011 + 3, side * 4.1 + 1.3, 3, 7)) + (side === 0 ? 6 : 0);
    const profile = (o) => {
      const h = H(o.d, o.side);
      // sand talus banked against the foot (shallow enough for the sand top layer), so the wall
      // grows out of the floor instead of meeting it in a hard seam
      const cols = [[0, -0.5], [0.8, 0.1, 0.3], [1.6, 0.5, 0.5], [2.2, 1.3, 0.6], [2.55, 2.2]];
      let e = 2.6;
      for (let j = 1; j <= 8; j++) {
        const t = j / 8;
        e = 2.6 + t * h * 0.06 + LEDGES[j - 1] * (0.6 + 0.4 * fbm2(o.d * 0.05, j, 1, 3));
        cols.push([e, 2.2 + (h - 2.2) * t]);
      }
      const n = fbm2(o.d * 0.02, o.side * 2, 2, 9);
      cols.push([e + 1.5, h + 0.5], [e + 4, h + 1.1], [e + 9, h + 1.6 + n * 2], [e + 18, h + 2.5 + n * 4], [e + 30, h + 4 + n * 6]);
      return cols;
    };
    const wallMat = terrainMaterial('canyon', { sideScale: 1 / 22, topScale: 1 / 9, topMin: 0.62, topMax: 0.86 });
    W.M.register('cliff', wallMat);
    addStrip(W, profile, wallMat, {
      amp: 1.7, freq: 0.085, vAmp: 0.7,
      tint: (o, e0, y, c, nz) => { const ao = 0.62 + 0.38 * smooth(0, 4, y); const v = 0.86 + (nz - 0.5) * 0.5; c.setRGB(ao * v, ao * v * 0.97, ao * v * 0.94); },
    });
    W.terrainHeight = (x, z) => {
      const i = W.field.info(x, z);
      if (i.e < 3) return null;
      return profileHeight(profile, i.d, i.side, i.e);
    };

    // far terrain: plateau continuing from the cliff tops into terraced mesas
    const farMat = terrainMaterial('canyon', { sideScale: 1 / 36, topScale: 1 / 14, topMin: 0.7, topMax: 0.9 });
    W.M.register('farCliff', farMat);
    addFarTerrain(W, (x, z, i) => {
      const h = H(i.d, i.side);
      if (i.e < 24) return -4 + (h - 8) * smooth(10, 24, i.e);
      const base = h + 4 + (i.e - 30) * 0.04 + fbm2(x * 0.01, z * 0.01, 3, 4) * 6;
      const far = smooth(40, 120, i.e);
      const m = fbm2(x * 0.0045 + 10, z * 0.0045, 4, 11);
      const mesa = smooth(0.52, 0.56, m) * (30 + fbm2(x * 0.01, z * 0.01, 2, 5) * 50) + smooth(0.6, 0.63, m) * 35;
      const dune = fbm2(x * 0.02, z * 0.02, 3, 13) * 8;
      return base + far * (mesa + dune) - (1 - smooth(24, 34, i.e)) * 10;
    }, farMat, {
      tint: (x, y, z, c) => { const v = 0.8 + fbm2(x * 0.02, z * 0.02, 2, 3) * 0.4; c.setRGB(v, v * 0.96, v * 0.92); },
    });

    // natural rock arch across a wide section between cp1 and cp2
    const cps = W.chokepoints;
    if (cps.length > 2) {
      let best = null;
      for (let d = cps[0].dist + 12; d < cps[1].dist - 12; d += 2) { const w = W.lane.widthAt(d); if (!best || w > best.w) best = { d, w }; }
      if (best) {
        const s = W.lane.sample(best.d);
        const hw = s.width / 2;
        const hh = Math.min(H(best.d, -1), H(best.d, 1)) + 1;
        const pts = [];
        for (let i = 0; i <= 24; i++) {
          const t = i / 24, a = Math.PI * t;
          const lat = -Math.cos(a) * (hw + 4);
          pts.push(s.pos.clone().addScaledVector(s.right, lat).setY(hh * 0.55 + Math.sin(a) * hh * 0.5));
        }
        const curve = new THREE.CatmullRomCurve3(pts);
        const g = new THREE.TubeGeometry(curve, 48, 3.2, 12, false);
        const p = g.attributes.position;
        for (let k = 0; k < p.count; k++) {
          const x = p.getX(k), y = p.getY(k), z = p.getZ(k);
          const n = fbm3(x * 0.18, y * 0.18, z * 0.18, 3, 5);
          const c = curve.getPointAt(Math.min(1, Math.max(0, Math.floor(k / 13) / 48)));
          const k2 = 0.75 + n * 0.65;
          p.setXYZ(k, c.x + (x - c.x) * k2, c.y + (y - c.y) * k2 * 1.2, c.z + (z - c.z) * k2 * 1.1);
        }
        g.computeVertexNormals();
        W.B.add(g, wallMat, null, { color: new THREE.Color(0.92, 0.88, 0.84) });
        W.P.add(g);
        g.dispose();
      }
    }

    // mining rails along one wall + hanging work lamps
    for (const f of walkOutline(W.outline, 26, 8)) {
      if (f.part !== 'left' && f.part !== 'right') continue;
      if (f.d < W.startClear || f.d > W.baseStart || cpDistance(W, f.d) < 9) continue;
      const hgt = 4.5 + ((f.s * 7) % 3);
      const base = f.p.clone().addScaledVector(f.n, 2.7).setY(hgt);
      const inward = f.n.clone().negate();
      const lampPos = base.clone().addScaledVector(inward, 0.9);
      W.B.place(W.kit.lampBracket, W.M('steelDark'), base.x, base.y, base.z, Math.atan2(inward.x, inward.z));
      W.B.place(W.kit.lampBulb, W.M('glow:amber'), base.x, base.y, base.z, Math.atan2(inward.x, inward.z));
      W.anchors.push({ pos: lampPos.setY(hgt - 0.4), color: new THREE.Color(0xffb060), intensity: 5, range: 13 });
    }
  },
};
