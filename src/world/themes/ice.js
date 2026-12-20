// Frostline Relay: faceted blue ice cliffs with snow-capped ledges, jagged
// mountains, pines and relay masts on the ridges.
import * as THREE from 'three';
import { fbm2, smooth } from '../noise.js';
import { terrainMaterial } from '../worldMaterials.js';
import { addStrip, addFarTerrain, profileHeight } from './common.js';
import { placeProp } from '../scatter.js';
import { extSample } from '../terrain.js';

export default {
  id: 'ice',
  floor: 'snow', floorTile: 8, rockTex: 'ice',
  sky: { cloudCover: 0.62, cloudScale: 0.8, cloudColor: 0xf4f8ff, cloudShade: 0x8a9ab0, halo: 0.8, sunSize: 0.0008, cloudSpeed: 0.01 },
  hemiScale: 0.5, envIntensity: 0.8, sunScale: 0.9,
  caps: { start: 10, end: 8 },
  palette: { crate: 0x4a5a6a, wreck: 0x5a6470, base: 0x6a7480, sandbag: 0x9aa0a0, pipe: 0x4a6a8a },
  props: { ice_rock: 3, snow_drift: 2.5, crate: 2, barrel: 1.6, wreck: 0.8, pine: 0.6, antenna: 0.3, radar_dish: 0.3 },
  extraKinds: ['pine', 'antenna', 'radar_dish'],
  scatter: { spacing: [5, 9], outerCount: 110, outerRange: [4, 26] },
  spawnTint: 0xff3020, baseAccent: 0x58c8ff,

  build(W) {
    const H = (d, side) => 10 + 14 * smooth(0.3, 0.7, fbm2(d * 0.013 + 9, side * 3.3 + 2, 3, 3)) + (side === 0 ? 6 : 0);
    const profile = (o) => {
      const h = H(o.d, o.side);
      const n = fbm2(o.d * 0.06, o.side, 2, 5);
      // snow banked against the foot of the wall (slope < 45 deg -> the snow top layer covers it,
      // no bare dirty band where the wall meets the floor), then rock steps with snowy shelves
      const cols = [[0, -0.4], [0.9, 0.15, 0.3], [1.9, 0.75, 0.5], [2.6, 1.6]];
      const steps = 7;
      let shelfAcc = 0;
      for (let j = 1; j <= steps; j++) {
        const t = j / steps;
        if (j % 3 === 0 || (j === 5 && n > 0.5)) shelfAcc += 1.6 + 2.2 * n;
        cols.push([2.7 + t * h * 0.12 + shelfAcc + Math.sin(j * 2.3 + o.d * 0.1) * 0.35, 1.6 + (h - 1.6) * t]);
      }
      const e = cols[cols.length - 1][0];
      cols.push([e + 1.2, h + 0.8], [e + 5, h + 1.6], [e + 12, h + 2 + n * 3], [e + 22, h + 3 + n * 5], [e + 32, h + 5 + n * 6]);
      return cols;
    };
    const wallMat = terrainMaterial('ice', { sideScale: 1 / 14, topScale: 1 / 8, topMin: 0.45, topMax: 0.7, flat: true, envBoost: 1.3 });
    W.M.register('cliff', wallMat);
    addStrip(W, profile, wallMat, {
      amp: 2.2, freq: 0.07, vAmp: 1.2,
      tint: (o, e0, y, c, nz) => { const ao = 0.7 + 0.3 * smooth(0, 3, y); const v = 0.9 + (nz - 0.5) * 0.4; c.setRGB(ao * v * 0.95, ao * v, ao * v * 1.04); },
    });
    W.terrainHeight = (x, z) => { const i = W.field.info(x, z); if (i.e < 3) return null; return profileHeight(profile, i.d, i.side, i.e); };

    const farMat = terrainMaterial('ice', { sideScale: 1 / 30, topScale: 1 / 12, topMin: 0.5, topMax: 0.72, flat: false });
    W.M.register('farIce', farMat);
    addFarTerrain(W, (x, z, i) => {
      const h = H(i.d, i.side);
      if (i.e < 26) return -4 + (h - 8) * smooth(10, 26, i.e);
      const base = h + 5 + fbm2(x * 0.012, z * 0.012, 3, 4) * 8;
      const r = 1 - Math.abs(fbm2(x * 0.004 + 3, z * 0.004, 5, 21) * 2 - 1);
      const peaks = Math.pow(r, 2.2) * 210 + fbm2(x * 0.02, z * 0.02, 3, 6) * 18;
      return base + smooth(36, 200, i.e) * peaks - (1 - smooth(26, 36, i.e)) * 12;
    }, farMat, { cell: 12, tint: (x, y, z, c) => { const v = 0.85 + fbm2(x * 0.02, z * 0.02, 2, 3) * 0.3; c.setRGB(v, v, v * 1.03); } });

  },

  // relay landmark: tall masts on the ridges (after the prop kinds exist)
  after(W) {
    const k = W.kinds;
    if (!k.antenna || !W.terrainHeight) return;
    const L = W.lane.length;
    const s = { pos: new THREE.Vector3(), dir: new THREE.Vector3(), right: new THREE.Vector3(), width: 0 };
    for (const [d, side, sc] of [[L + 2, -1, 2.6], [L - 40, 1, 1.8], [W.chokepoints[2].dist, -1, 1.5], [W.chokepoints[0].dist + 20, 1, 1.6]]) {
      extSample(W.lane, d, s);
      const p = s.pos.clone().addScaledVector(s.right, side * (s.width / 2 + 14));
      const y = W.terrainHeight(p.x, p.z) ?? 15;
      placeProp(W, k.antenna, p.x, y - 0.3, p.z, W.rng() * 6, sc, { solid: false });
    }
  },
};
