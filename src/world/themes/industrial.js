// Ironworks Foundry: corrugated factory walls with I-beam columns, pipe runs,
// catwalks, molten slag channels behind low barriers, gantry cranes with
// glowing ladles over the lane, smokestacks and cooling towers beyond.
import * as THREE from 'three';
import { fbm2, smooth } from '../noise.js';
import { terrainMaterial, slagMaterial } from '../worldMaterials.js';
import { softSprite } from '../textures.js';
import { addStrip, addFarTerrain, outlineFrame, buildingGeo, cpDistance, walkOutline } from './common.js';
import { T, box, cyl, merge, extrude, lathe, tube } from '../propLib.js';
import { buildStrip } from '../terrain.js';

const IBEAM = [[-0.25, 0], [0.25, 0], [0.25, 0.06], [0.05, 0.06], [0.05, 0.44], [0.25, 0.44], [0.25, 0.5], [-0.25, 0.5], [-0.25, 0.44], [-0.05, 0.44], [-0.05, 0.06], [-0.25, 0.06]];

export default {
  id: 'industrial',
  floor: 'metal', floorTile: 6, rockTex: 'industrial',
  sky: { cloudCover: 0.75, cloudScale: 0.5, cloudColor: 0x8a4a2a, cloudShade: 0x1a0e0a, halo: 0.5, sunSize: 0.0012, glow: 1.2, glowColor: 0xff5a1a, cloudSpeed: 0.012, ground: 0x2a1610 },
  hemiScale: 1.0, envIntensity: 1.1,
  caps: { start: 10, end: 8 },
  palette: { crate: 0x5a4a30, wreck: 0x4a3a30, base: 0x5a5a58, sandbag: 0x6a6050, pipe: 0x7a5a3a, tank: 0x6a6a64, rock: 0x60504a },
  props: { pipe: 1.4, crate: 2, barrel: 2.2, conveyor: 1.0, crane: 0.8, slag_pool: 0.9, robot_husk: 1.4, tank_silo: 0 },
  extraKinds: ['tank_silo'],
  scatter: { spacing: [5, 9], outerCount: 0 },
  spawnTint: 0xff3020, baseAccent: 0x4dd17a,
  envExtras() {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(40, 40, 6, 24, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6a20).multiplyScalar(1.5), side: THREE.DoubleSide }));
    m.position.y = -2;
    return [m];
  },

  build(W) {
    const { M, B, rng: R } = W;
    const L = W.lane.length;
    // slag channel stretches: lane distance ranges where the wall steps back behind a low barrier
    const channels = [];
    for (let d = 24; d < L - 30; d += 50 + R() * 40) {
      const len = 16 + R() * 18;
      if (cpDistance(W, d) < 14 || cpDistance(W, d + len) < 14) continue;
      channels.push({ a: d, b: d + len, side: R() < 0.5 ? -1 : 1 });
    }
    const chanK = (d, side) => {
      let k = 0;
      for (const c of channels) if (c.side === side) k = Math.max(k, smooth(c.a - 2, c.a + 2, d) * (1 - smooth(c.b - 2, c.b + 2, d)));
      return k;
    };
    const H = (d, side) => 10 + 5 * smooth(0.3, 0.7, fbm2(d * 0.02, side * 5, 2, 4)) + (side === 0 ? 4 : 0);
    const WALL_E = 1.7;
    const profile = (o) => {
      const h = H(o.d, o.side);
      const k = chanK(o.d, o.side);
      const fe = WALL_E + k * 5.2;
      return [[fe, -1.2, 0], [fe, 0, 0], [fe + 0.05, h * 0.5, 0], [fe + 0.05, h, 0], [fe + 0.8, h + 0.3, 0], [fe + 2, h + 1.2, 0], [12, h + 1.6, 0], [26, h + 2.5, 0]];
    };
    const wallMat = terrainMaterial('industrial', { sideScale: 1 / 8, topScale: 1 / 6, topMin: 0.75, topMax: 0.9, metalness: 0.55, envBoost: 1.2 });
    M.register('wall', wallMat);
    addStrip(W, profile, wallMat, { amp: 0, vAmp: 0, tint: (o, e0, y, c) => { const v = 0.55 + 0.45 * smooth(0, 6, y); c.setRGB(v, v * 0.97, v * 0.95); } });

    // channel trough + slag surface + barrier
    const slag = M.register('slagFlow', slagMaterial()); slag.side = THREE.DoubleSide; slag.userData.noShadow = true;
    for (const ch of channels) {
      const sub = W.outline.filter((o) => o.side === ch.side && o.d >= ch.a - 1 && o.d <= ch.b + 1);
      if (sub.length < 3) continue;
      const trough = buildStrip(sub, () => [[0.05, -0.2], [0.05, 1.05], [0.45, 1.1], [0.5, 0.0], [0.7, -0.9], [6.8, -0.9], [6.9, 0.2]], { amp: 0, vAmp: 0, closed: false, field: null });
      B.add(trough.geometry, M('concreteDS'), null);
      W.P.add(trough.geometry);
      trough.geometry.dispose();
      const surf = buildStrip(sub, () => [[0.6, -0.55], [6.9, -0.55]], { amp: 0, vAmp: 0, closed: false });
      B.add(surf.geometry, slag, null);
      surf.geometry.dispose();
      const hz = buildStrip(sub, () => [[0.04, 0.75], [0.04, 1.0]], { amp: 0, vAmp: 0, closed: false });
      B.add(hz.geometry, M('yellowDS'), null);
      hz.geometry.dispose();
      for (let i = 0; i < sub.length; i += 6) W.anchors.push({ pos: sub[i].p.clone().addScaledVector(sub[i].n, 3).setY(1.2), color: new THREE.Color(0xff6a20), intensity: 8, range: 12, pulse: true });
      // rail posts
      for (let i = 0; i < sub.length; i += 2) { const o = sub[i]; const p = o.p.clone().addScaledVector(o.n, 0.25); B.place(W.kit.post, M('paintYellow'), p.x, 1.05, p.z); }
    }

    // structural columns, pipe runs, catwalks
    const colGeo = extrude(IBEAM, 1, 0); colGeo.rotateX(-Math.PI / 2); colGeo.translate(0, 0.5, 0.25); // I-section in XZ, height along Y (1 m)
    const bracket = merge([T(box(0.12, 0.12, 1.6), 0, 0, 0.8)]);
    const pipeRuns = [];
    let run = null;
    for (const f of walkOutline(W.outline, 6, 2)) {
      if (f.part !== 'left' && f.part !== 'right') { run = null; continue; }
      const k = chanK(f.d, f.side);
      const h = H(f.d, f.side);
      const face = f.n.clone().negate();
      const yaw = Math.atan2(face.x, face.z);
      if (k < 0.05) {
        const p = f.p.clone().addScaledVector(f.n, WALL_E - 0.25);
        const m = new THREE.Matrix4().compose(p, new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw), new THREE.Vector3(1, h + 0.4, 1));
        B.add(colGeo, M('steelDark'), m);
        B.place(bracket, M('steelDark'), p.x, 2.6, p.z, yaw);
        if (!run) { run = []; pipeRuns.push(run); }
        run.push({ p: f.p.clone(), n: f.n.clone(), d: f.d });
      } else run = null;
    }
    for (const r of pipeRuns) {
      if (r.length < 3) continue;
      for (const [e, y, rad, mat] of [[0.55, 2.55, 0.3, 'pipePaint'], [0.95, 3.35, 0.22, 'steel'], [0.45, 5.4, 0.16, 'paintRed']]) {
        const pts = r.map((o) => o.p.clone().addScaledVector(o.n, e).setY(y));
        B.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), pts.length * 3, rad, 10, false), M(mat), null);
      }
      // catwalk along longer runs
      if (r.length >= 5) {
        const pts = r.map((o) => o.p.clone().addScaledVector(o.n, 0.9).setY(6.4));
        const curve = new THREE.CatmullRomCurve3(pts);
        const deck = new THREE.TubeGeometry(curve, pts.length * 2, 0.8, 4, false); deck.scale(1, 1, 1);
        // flatten the tube into a deck
        const p = deck.attributes.position;
        for (let i = 0; i < p.count; i++) p.setY(i, 6.4 + (p.getY(i) - 6.4) * 0.08);
        deck.computeVertexNormals();
        B.add(deck, M('steelDark'), null);
        const railPts = r.map((o) => o.p.clone().addScaledVector(o.n, 0.15).setY(7.45));
        B.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(railPts), railPts.length * 2, 0.04, 5, false), M('paintYellow'), null);
        for (let i = 0; i < r.length; i++) { const q = r[i].p.clone().addScaledVector(r[i].n, 0.15); B.place(W.kit.railPost, M('paintYellow'), q.x, 6.4, q.z); }
        if (R() < 0.6) { const o = r[Math.floor(r.length / 2)]; const q = o.p.clone().addScaledVector(o.n, 1.2); B.place(W.kit.lampBracket, M('steelDark'), q.x, 9, q.z, Math.atan2(-o.n.x, -o.n.z)); B.place(W.kit.lampBulb, M('glow:amber'), q.x, 9, q.z, Math.atan2(-o.n.x, -o.n.z)); W.anchors.push({ pos: q.clone().addScaledVector(o.n, -1.2).setY(8.3), color: new THREE.Color(0xffb060), intensity: 7, range: 15 }); }
      }
    }

    // gantry cranes spanning the lane with glowing ladles
    for (let d = W.startClear + 30; d < W.baseStart - 10; d += 70 + R() * 30) {
      if (cpDistance(W, d) < 10) continue;
      const s = W.lane.sample(d);
      const hw = s.width / 2 + WALL_E + 1.2;
      const y = 14;
      const yaw = Math.atan2(s.dir.x, s.dir.z);
      const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(s.pos);
      const parts = [];
      for (const sx of [-1, 1]) { parts.push(T(box(1.0, y + 2, 1.0, 0.05), sx * hw, (y + 2) / 2 - 1, 0)); }
      parts.push(T(box(hw * 2 + 2, 1.2, 1.4, 0.06), 0, y + 1.2, 0));
      parts.push(T(box(hw * 2 + 2, 0.3, 0.3), 0, y + 0.3, 0.9), T(box(hw * 2 + 2, 0.3, 0.3), 0, y + 0.3, -0.9));
      B.add(merge(parts), M('paintYellow'), m);
      const tx = (R() - 0.5) * (s.width - 8);
      B.add(merge([T(box(2.4, 1.0, 2.6, 0.1), tx, y - 0.1, 0), T(cyl(0.05, 0.05, 4.5, 5), tx - 0.4, y - 2.8, 0), T(cyl(0.05, 0.05, 4.5, 5), tx + 0.4, y - 2.8, 0)]), M('steelDark'), m);
      const ladle = lathe([[0, 0], [1.0, 0.1], [1.35, 0.9], [1.45, 1.8], [1.55, 1.85], [1.5, 1.9], [1.3, 1.8], [1.2, 0.95], [0, 0.95]], 18);
      B.add(T(ladle, tx, y - 7, 0), M('rust'), m);
      B.add(T(new THREE.CircleGeometry(1.32, 18), tx, y - 5.25, 0, -Math.PI / 2, 0, 0), slag, m);
      B.add(T(box(hw * 2 + 2, 0.5, 0.05), 0, y + 1.2, 0.72), M('hazard'), m);
      const lp = s.pos.clone().addScaledVector(s.right, -tx).setY(y - 4);
      W.anchors.push({ pos: lp, color: new THREE.Color(0xff7a30), intensity: 10, range: 16, pulse: true });
      W.P.box(s.pos.x, y + 1.2, s.pos.z, hw * 2 + 2, 1.2, 1.4, yaw + Math.PI / 2);
    }

    // backdrop: halls, stacks, cooling towers, tanks
    const hallMat = M.register('hall', new THREE.MeshStandardMaterial({ color: 0x4a4440, roughness: 0.8, metalness: 0.4, map: null }));
    const bb = W.field.bounds;
    let stacks = 0;
    const smokeSprites = [];
    for (let i = 0; i < 900; i++) {
      const x = bb.minX - 220 + R() * (bb.maxX - bb.minX + 440), z = bb.minZ - 200 + R() * (bb.maxZ - bb.minZ + 400);
      const e = W.field.e(x, z);
      if (e < 30) continue;
      const roll = R();
      const yaw = Math.floor(R() * 4) * Math.PI / 2;
      const m = new THREE.Matrix4().makeRotationY(yaw).setPosition(x, 0, z);
      if (roll < 0.5) {
        const w = 20 + R() * 30, dep = 30 + R() * 40, h = 14 + R() * 20;
        const { sides } = buildingGeo(w, h, dep, 8, 8);
        for (const g of sides) B.add(g, wallMat, m, { color: new THREE.Color(0.6, 0.58, 0.56), far: true });
        // sawtooth roof
        const teeth = Math.max(2, Math.floor(dep / 8));
        for (let t = 0; t < teeth; t++) { const g = extrude([[-dep / teeth / 2, 0], [dep / teeth / 2, 0], [-dep / teeth / 2 + 0.3, 4]], w, 0); g.rotateY(Math.PI / 2); B.add(T(g, 0, h, -dep / 2 + (t + 0.5) * (dep / teeth)), hallMat, m, { far: true }); }
        if (R() < 0.5) B.add(T(box(w * 0.6, 0.5, 0.2), 0, h * 0.7, dep / 2 + 0.2), M('glow:window'), m, { far: true });
      } else if (roll < 0.72 && stacks < 16) {
        stacks++;
        const h = 45 + R() * 55, r = 2 + R() * 2;
        B.add(lathe([[r * 1.3, 0], [r, 3], [r * 0.85, h], [r * 0.95, h + 1], [r * 0.95, h + 2.5], [r * 0.75, h + 2.5]], 16), M('stackPaint'), m, { far: true });
        for (const by of [h * 0.3, h * 0.6, h - 4]) B.add(T(cyl(r * 0.95, r * 0.95, 1.5, 16, true), 0, by, 0), M('paintWhite'), m, { far: true });
        B.add(T(cyl(r * 0.7, r * 0.7, 0.4, 16), 0, h + 2.4, 0), M('glow:hot'), m, { far: true });
        B.add(T(new THREE.SphereGeometry(0.5, 8, 6), r, h - 2, 0), M('glow:red'), m, { far: true });
        smokeSprites.push(new THREE.Vector3(x, h + 6, z));
      } else if (roll < 0.82) {
        const h = 40 + R() * 25;
        B.add(lathe([[22, 0], [17, h * 0.55], [14, h * 0.8], [15.5, h], [15, h], [13.5, h * 0.8], [16.5, h * 0.55], [21.4, 0]], 28), M('concreteLight'), m, { far: true });
        smokeSprites.push(new THREE.Vector3(x, h + 10, z));
      } else {
        const g = lathe([[0, 0], [6, 0], [6, 12], [5, 13.5], [0, 14]], 20);
        B.add(g, M('tankPaint'), m, { far: true });
      }
    }
    // smoke plumes (sprites drifting upward)
    const smokeMat = M.register('smoke', new THREE.SpriteMaterial({ map: softSprite(), color: 0x3a2a24, transparent: true, opacity: 0.55, depthWrite: false, fog: true }));
    const sprites = [];
    for (const p of smokeSprites.slice(0, 18)) for (let k = 0; k < 4; k++) {
      const sp = new THREE.Sprite(smokeMat);
      sp.userData.base = p.clone(); sp.userData.ph = k / 4 + R() * 0.1;
      W.group.add(sp); sprites.push(sp);
    }
    W.animated.push((dt, t) => {
      for (const sp of sprites) {
        const ph = (t * 0.03 + sp.userData.ph) % 1;
        const b = sp.userData.base; sp.position.set(b.x + ph * 30, b.y + ph * 40, b.z + ph * 8);
        sp.material.opacity = 0.55;
        const s = 14 + ph * 50; sp.scale.set(s, s, 1);
      }
    });
    addFarTerrain(W, (x, z, i) => (i.e < 20 ? -3 : -0.2 + fbm2(x * 0.01, z * 0.01, 2, 3) * 0.5), M.register('yard', terrainMaterial('industrial', { sideOnly: false, topScale: 1 / 12, sideScale: 1 / 8, topMin: 0.3, topMax: 0.5 })), { cell: 20 });
    void outlineFrame; void tube;
  },
};
