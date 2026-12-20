// Neon District: rain-soaked downtown at night. Facades with lit windows,
// storefronts, awnings, blade signs, rooftop clutter, cables across the
// street, and a skyline of towers with holo billboards beyond.
import * as THREE from 'three';
import { fbm2, rng } from '../noise.js';
import { facadeTextures, canvasTex, NEON_WORDS } from '../textures.js';
import { addStrip, addFarTerrain, outlineFrame, buildingGeo, cpDistance } from './common.js';
import { T, box, cyl, merge, signPlane, tube } from '../propLib.js';

const NEON_COLS = ['pink', 'cyan', 'amber', 'violet', 'green', 'red'];

function shopTextures() {
  const draw = (emissive) => (g, w, h) => {
    const R = rng(emissive ? 'shopE' : 'shopE');
    g.fillStyle = emissive ? '#000' : '#1c1a20'; g.fillRect(0, 0, w, h);
    const n = 4, sw = w / n;
    const tints = ['#d8a868', '#80b0c0', '#c090b0', '#a0b890', '#e0c8a0'];
    for (let i = 0; i < n; i++) {
      const x = i * sw;
      const shut = R() < 0.3;
      const tint = tints[Math.floor(R() * tints.length)];
      if (!emissive) { g.fillStyle = '#2a2830'; g.fillRect(x, 0, sw, h); g.fillStyle = '#3c3a44'; g.fillRect(x, 0, 6, h); g.fillRect(x + sw - 6, 0, 6, h); }
      if (shut) {
        if (!emissive) { g.fillStyle = '#4a4a50'; g.fillRect(x + 10, h * 0.15, sw - 20, h * 0.85); g.fillStyle = '#2a2a2e'; for (let y = h * 0.15; y < h; y += 6) g.fillRect(x + 10, y, sw - 20, 2); }
      } else {
        const wx = x + 12, wy = h * 0.2, ww = sw * 0.62, wh = h * 0.7;
        if (emissive) {
          // a lit interior seen through glass: bright ceiling, falling off to a dim floor,
          // shelving / customers in silhouette, ceiling light strips (not a flat pastel panel)
          const gr = g.createLinearGradient(0, wy, 0, wy + wh);
          gr.addColorStop(0, tint); gr.addColorStop(0.35, tint); gr.addColorStop(1, '#000');
          g.fillStyle = gr; g.fillRect(wx, wy, ww, wh);
          g.fillStyle = 'rgba(0,0,0,0.55)'; g.fillRect(wx, wy, ww, wh);
          g.fillStyle = 'rgba(255,248,230,0.85)';
          for (let k = 0; k < 3; k++) g.fillRect(wx + 6 + k * ww / 3, wy + 3, ww / 3 - 14, 2);
          g.fillStyle = 'rgba(0,0,0,0.6)';
          for (let k = 0; k < 3; k++) g.fillRect(wx, wy + wh * (0.42 + k * 0.17), ww, 2);
          for (let k = 0; k < 6; k++) g.fillRect(wx + R() * ww * 0.9, wy + wh * (0.25 + R() * 0.4), 3 + R() * 12, wh);
        } else { g.fillStyle = '#101418'; g.fillRect(wx, wy, ww, wh); }
        g.fillStyle = emissive ? '#000' : '#1a1a1e';
        for (let k = 1; k < 3; k++) g.fillRect(wx + (ww * k) / 3, wy, 3, wh);
        if (emissive) {
          const gr = g.createLinearGradient(0, h * 0.25, 0, h);
          gr.addColorStop(0, 'rgba(255,236,210,0.28)'); gr.addColorStop(1, 'rgba(255,236,210,0.03)');
          g.fillStyle = gr;
        } else g.fillStyle = '#15181c';
        g.fillRect(x + sw * 0.7, h * 0.25, sw * 0.22, h * 0.75);
      }
      // sign band above
      g.fillStyle = emissive ? (R() < 0.6 ? tint : '#000') : '#18161c';
      g.fillRect(x + 10, h * 0.04, sw - 20, h * 0.1);
    }
  };
  return { map: canvasTex('shopA', 512, 128, draw(false)), emissive: canvasTex('shopE', 512, 128, draw(true)) };
}

function awningTex() {
  return canvasTex('awning', 128, 64, (g, w, h) => {
    const cols = [['#8a1a2a', '#d8d0c0'], ['#1a4a6a', '#c8d0d8'], ['#2a5a2a', '#d8d8c0']];
    for (let r = 0; r < 3; r++) for (let i = 0; i < 8; i++) { g.fillStyle = cols[r][i % 2]; g.fillRect(i * 16, (r * h) / 3, 16, h / 3); }
  });
}

export default {
  id: 'city',
  floor: 'asphalt', floorTile: 9, rockTex: 'concrete',
  sky: { cloudCover: 0.55, cloudScale: 0.6, cloudColor: 0x3a2a5a, cloudShade: 0x120c20, halo: 0.6, sunSize: 0.0016, moon: true, stars: 0.6, glow: 0.9, glowColor: 0x8a2a9a, cloudSpeed: 0.008, ground: 0x1a1230 },
  hemiScale: 0.7, envIntensity: 1.0,
  caps: { start: 10, end: 8 },
  palette: { crate: 0x3a3a48, wreck: 0x3a3a44, base: 0x4a5060, sandbag: 0x6a6458, pipe: 0x4a4a58, rock: 0x8a8a90 },
  props: { car: 2.2, streetlight: 2.6, neon_sign: 1.2, dumpster: 1.4, barrier: 0.8, crate: 0.8, vending: 1.2, bus_stop: 0.7 },
  scatter: { spacing: [5, 9], outerCount: 0 },
  spawnTint: 0xff2a50, baseAccent: 0x58c8ff,
  envExtras() {
    const out = [];
    const cols = [0xff3cac, 0x30e8ff, 0xffa030, 0xa060ff];
    for (let i = 0; i < 14; i++) {
      const a = (i / 14) * Math.PI * 2;
      const m = new THREE.Mesh(new THREE.PlaneGeometry(6 + (i % 3) * 3, 3 + (i % 2) * 3), new THREE.MeshBasicMaterial({ color: new THREE.Color(cols[i % 4]).multiplyScalar(0.45), side: THREE.DoubleSide }));
      m.position.set(Math.sin(a) * 30, 2 + (i % 4) * 3, Math.cos(a) * 30); m.lookAt(0, m.position.y, 0);
      out.push(m);
    }
    return out;
  },

  build(W) {
    const { M, B, rng: R } = W;
    // facade materials
    const facades = [0, 1, 2, 3].map((v) => {
      const t = facadeTextures(v);
      return M.register(`facade${v}`, new THREE.MeshStandardMaterial({ map: t.map, emissiveMap: t.emissive, emissive: 0xffffff, emissiveIntensity: 1.15, roughness: 0.62, metalness: 0.25 }));
    });
    const roofMat = M.register('roof', new THREE.MeshStandardMaterial({ color: 0x2a2a30, roughness: 0.9, metalness: 0.1 }));
    const shop = shopTextures();
    const shopMat = M.register('shopfront', new THREE.MeshStandardMaterial({ map: shop.map, emissiveMap: shop.emissive, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.3, metalness: 0.4 }));
    const awnMat = M.register('awning', new THREE.MeshStandardMaterial({ map: awningTex(), roughness: 0.8, side: THREE.DoubleSide }));
    const trimMat = M.register('trim', new THREE.MeshStandardMaterial({ color: 0x55525c, roughness: 0.7, metalness: 0.3 }));

    // dark backing wall behind the first row (fills gaps between buildings)
    addStrip(W, () => [[5.5, -0.5], [5.5, 0], [5.5, 26], [6, 26.5], [30, 27]], M.register('cityBack', new THREE.MeshStandardMaterial({ color: 0x15141a, roughness: 0.9, vertexColors: true })), { amp: 0, vAmp: 0, proxy: false, castShadow: false });

    const outline = W.outline;
    const total = outline[outline.length - 1].s;
    let s = 0;
    const tmpN = new THREE.Vector3();
    const place = (g, mat, f, ox, oy, oz, yawExtra = 0, opts) => {
      // local frame: +Z = toward lane (-n), +X = along (t projected)
      const yaw = Math.atan2(-f.n.x, -f.n.z) + yawExtra;
      const m = new THREE.Matrix4().makeRotationY(yaw);
      const p = f.p.clone().addScaledVector(f.n, -oz).add(tmpN.set(0, oy, 0));
      const along = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      p.addScaledVector(along, ox);
      m.setPosition(p);
      B.add(g, mat, m, opts);
    };
    let bi = 0;
    while (s < total) {
      const w = 8 + R() * 9;
      const f = outlineFrame(outline, s + w / 2);
      s += w;
      const cap = f.part === 'start' || f.part === 'end';
      const nearCp = cpDistance(W, f.d) < 8;
      const h = (cap ? 26 : 10) + R() * 22 + (R() < 0.15 ? 26 : 0) + (nearCp ? 6 : 0);
      const dep = 9 + R() * 6;
      const fv = facades[(bi++ * 7 + Math.floor(R() * 4)) % 4];
      // shell (front face 0.25 m behind the lane edge)
      const { sides, roof } = buildingGeo(w + 0.6, h, dep, 12, 19, R(), 0.07);
      for (const g of sides) place(g, fv, f, 0, 0, -(0.25 + dep / 2));
      place(roof, roofMat, f, 0, 0, -(0.25 + dep / 2));
      W.P.box(...(() => { const c = f.p.clone().addScaledVector(f.n, 0.25 + dep / 2); return [c.x, h / 2, c.z]; })(), w, h, dep, Math.atan2(-f.n.x, -f.n.z));
      // parapet / cornice
      const corn = merge([T(box(w + 0.9, 0.5, 0.5), 0, h, 0.0), T(box(w + 0.7, 0.25, 0.35), 0, 4.4, 0.05)]);
      place(corn, trimMat, f, 0, 0, -0.2);
      // storefront band
      if (!cap || R() < 0.5) {
        const sf = new THREE.PlaneGeometry(w - 0.6, 4.1);
        const uv = sf.attributes.uv; const u0 = Math.floor(R() * 4) / 4;
        for (let i = 0; i < uv.count; i++) uv.setX(i, u0 + uv.getX(i) * Math.max(0.25, (w - 0.6) / 16));
        sf.translate(0, 2.05, 0);
        place(sf, shopMat, f, 0, 0, -0.05);
        if (R() < 0.55) {
          const aw = box(Math.min(w - 1, 7), 0.08, 1.6); aw.rotateX(0.32);
          place(aw, awnMat, f, (R() - 0.5) * 2, 3.7, 0.0 + 0.75);
        }
      }
      // rooftop clutter
      const rt = [];
      for (let k = 0; k < 3; k++) rt.push(T(box(1.6, 1.0, 1.2, 0.08), (R() - 0.5) * (w - 3), h + 0.5, -(1.5 + R() * (dep - 3))));
      if (R() < 0.45) { rt.push(T(cyl(1.2, 1.2, 2.2, 12), (R() - 0.5) * (w - 4), h + 2.3, -dep * 0.5)); }
      place(merge(rt), M('steelDark'), f, 0, 0, 0);
      if (R() < 0.5) {
        const ax = (R() - 0.5) * (w - 2);
        place(T(cyl(0.05, 0.08, 6, 6), ax, h + 3, -2), M('steel'), f, 0, 0, 0);
        place(T(new THREE.SphereGeometry(0.15, 8, 6), ax, h + 6.1, -2), M('glow:red'), f, 0, 0, 0);
      }
      // window AC units on the facade
      for (let k = 0; k < 3; k++) if (R() < 0.6) place(T(box(0.9, 0.5, 0.5, 0.05), (R() - 0.5) * (w - 2), 6 + Math.floor(R() * Math.max(1, (h - 8) / 3.5)) * 3.5, 0.25), M('steelDark'), f, 0, 0, 0);
      // blade neon sign
      if (!cap && R() < 0.6 && h > 12) {
        const ci = Math.floor(R() * NEON_WORDS.length);
        const col = NEON_COLS[Math.floor(R() * NEON_COLS.length)];
        const sy = 6 + R() * Math.min(8, h - 12);
        const sx = (R() - 0.5) * (w - 3);
        const sp = signPlane(4.2, 1.3, ci); sp.rotateZ(Math.PI / 2); sp.rotateY(Math.PI / 2);
        const sp2 = sp.clone(); sp2.rotateY(Math.PI);
        const bk = box(0.2, 4.5, 1.5, 0.05);
        place(bk, M('signBack'), f, sx, sy, 1.0);
        place(T(sp, 0.12, 0, 0), M(`neon:${col}`), f, sx, sy, 1.0, 0, { swayConst: R() });
        place(T(sp2, -0.12, 0, 0), M(`neon:${col}`), f, sx, sy, 1.0, 0, { swayConst: R() });
        place(T(box(0.1, 0.1, 1.2), 0, 1.6, -0.3), M('steelDark'), f, sx, sy, 0.6);
        const lp = f.p.clone().addScaledVector(f.n, -2.5).setY(sy);
        W.anchors.push({ pos: lp, color: new THREE.Color({ pink: 0xff3cac, cyan: 0x30e8ff, amber: 0xffa030, violet: 0xa060ff, green: 0x6aff9a, red: 0xff3030 }[col]), intensity: 7, range: 14, flicker: R() < 0.2 });
      } else if (!cap && R() < 0.5) {
        const col = NEON_COLS[Math.floor(R() * NEON_COLS.length)];
        place(signPlane(3.4, 1.4, Math.floor(R() * 16)), M(`neon:${col}`), f, (R() - 0.5) * (w - 4), 5.6, 0.1, 0, { swayConst: R() });
      }
    }

    // cables strung across the street with small lanterns
    for (let d = W.startClear + 6; d < W.baseStart; d += 18 + R() * 14) {
      if (cpDistance(W, d) < 6) continue;
      const sm = W.lane.sample(d);
      const hw = sm.width / 2 + 0.3;
      const y = 8 + R() * 4;
      const a = sm.pos.clone().addScaledVector(sm.right, -hw).setY(y), b = sm.pos.clone().addScaledVector(sm.right, hw).setY(y + (R() - 0.5) * 2);
      const mid = a.clone().lerp(b, 0.5); mid.y -= 1.2;
      const g = tube([a, mid, b], 0.025, 16, 4);
      B.add(g, M('rubber'), null);
      const curve = new THREE.CatmullRomCurve3([a, mid, b]);
      const col = ['amber', 'pink', 'cyan'][Math.floor(R() * 3)];
      const ls = [];
      for (let k = 1; k < 8; k++) { const p = curve.getPoint(k / 8); ls.push(T(new THREE.SphereGeometry(0.16, 8, 6), p.x, p.y - 0.25, p.z)); }
      B.add(merge(ls), M(`glow:${col === 'amber' ? 'amber' : col === 'pink' ? 'pink' : 'cyan'}`), null);
    }

    // ---- skyline beyond
    const towerMats = facades;
    const bb = W.field.bounds;
    let placed = 0;
    for (let i = 0; i < 1400 && placed < 170; i++) {
      const x = bb.minX - 260 + R() * (bb.maxX - bb.minX + 520), z = bb.minZ - 220 + R() * (bb.maxZ - bb.minZ + 440);
      const e = W.field.e(x, z);
      if (e < 24) continue;
      const far = Math.min(1, (e - 24) / 200);
      const h = 28 + R() * 50 + far * (40 + R() * 90) + fbm2(x * 0.01, z * 0.01, 2, 3) * 30;
      const w = 14 + R() * 16, dep = 14 + R() * 16;
      const yaw = Math.floor(R() * 4) * Math.PI / 2 + (R() - 0.5) * 0.2;
      const { sides, roof } = buildingGeo(w, h, dep, 18, 21, R(), 0);
      const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, -0.5, z);
      const mat = towerMats[Math.floor(R() * 4)];
      for (const g of sides) B.add(g, mat, m, { far: true });
      B.add(roof, roofMat, m, { far: true });
      if (R() < 0.6) B.add(T(new THREE.SphereGeometry(0.5, 8, 6), 0, h + 0.6, 0), M('glow:red'), m, { far: true });
      if (h > 110 && R() < 0.7) { B.add(T(cyl(0.3, 0.6, 18, 6), 0, h + 9, 0), M('steelDark'), m, { far: true }); B.add(T(new THREE.SphereGeometry(0.6, 8, 6), 0, h + 18.5, 0), M('glow:red'), m, { far: true }); }
      if (R() < 0.22) {
        const col = NEON_COLS[Math.floor(R() * 4)];
        const bw = Math.min(w * 0.8, 16);
        B.add(T(signPlane(bw, bw * 0.55, Math.floor(R() * 16)), 0, h * (0.55 + R() * 0.3), dep / 2 + 0.3), M(`neon:${col}`), m, { swayConst: R() * 0.6, far: true });
      }
      placed++;
    }
    addFarTerrain(W, () => -0.6, M.register('cityGround', new THREE.MeshStandardMaterial({ color: 0x111116, roughness: 0.6, metalness: 0.2, vertexColors: true })), { cell: 40 });
  },
};
