// "Brood Matriarch" (broodmother): mechanical swarm queen, ~9 m nose-to-sac, 5.5 m tall at the top of the sac.
// Low armoured thorax on eight splayed IK legs (alternating tetrapod gait), a wedge head with a cluster of ten red
// optics, two mandible arms carrying spinning drills and an acid nozzle under the face (muzzles[0]). Behind it, on a
// segmented stalk, a huge translucent green egg sac in a cradle, caged by four ivory armour ribs, with a hinged
// hatch + ovipositor at the back (weak spot 'rear' = the sac).
// setPhase(1): ribs blow off, sac brighter / pulsing, eggs visible.  setPhase(2): dorsal carapace plates blow off
// (glowing acid veins exposed), acid leaks, optics go hot.  summon(): sac contracts, hatch opens, ovipositor out.
import * as THREE from 'three';
import { G, Parts, bone, Gait, hb, clamp, lerp, smooth, damp, spring, easeIn, easeOut, noise1, rng, fract, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { splayLeg, makeRing, tickRing, emitAt } from '../expansion/bosses_common.js';
import { Debris, eulerUp, organicEllipsoid } from './hive_kit.js';

const C = {
  chitin: 0x3e2c3c, chitinLt: 0x5e4458, chitinDk: 0x2a1e2a, bone: 0xc2b393, boneDk: 0x8e7f62,
  steel: 0x484c52, dark: 0x232427, bare: 0xa2a6aa, black: 0x121214, brass: 0x8f6c3a, rust: 0x5c3424,
};
const BODY_Y = 2.0, L1 = 2.4, L2 = 3.0, FOOT = 0.2;
const TH_Z = 0.3; // thorax bone z (root)
// legs: name, side (+1 = left / +x), index 0 (front) .. 3 (back)
const LEGS = [];
for (let i = 0; i < 4; i++) { LEGS.push(['L' + i, 1, i]); LEGS.push(['R' + i, -1, i]); }
const HIP_Z = [1.15, 0.45, -0.25, -0.9], HIP_X = [0.82, 0.98, 0.98, 0.82];
const REST_X = [2.7, 3.35, 3.35, 2.85], REST_Z = [3.35, 1.55, -0.55, -2.55];
const HIP = (s, i) => [s * HIP_X[i], -0.08, HIP_Z[i]];
const REST = (s, i) => [s * REST_X[i], FOOT, REST_Z[i]];
// egg sac (sac bone local)
const RX = 1.62, RY = 1.95, RZ = 1.95;
const RIB_Z = [0.95, 0.25, -0.45, -1.15];

let SAC_GEOM = null;
function sacGeom() {
  if (!SAC_GEOM) { SAC_GEOM = organicEllipsoid(RX, RY, RZ, 0.035, 44, 30, 3); SAC_GEOM.userData.shared = true; }
  return SAC_GEOM;
}

function buildBrood() {
  const root = new THREE.Group();
  const th = bone('thorax', root, [0, BODY_Y, TH_Z]);
  {
    const P = new Parts(0.45);
    P.add('metal', G.box(1.7, 0.78, 2.75, 0.14), { c: C.dark });
    P.add('metal', G.taper(1.5, 1.05, 0.42, 2.45, 1.9), { p: [0, -0.58, 0], c: C.steel, flat: true });
    P.add('metal', G.box(0.9, 0.12, 1.6, 0.04), { p: [0, -0.83, 0], c: C.black });
    for (let i = 0; i < 5; i++) P.add('metal', G.box(1.0, 0.05, 0.06, 0.01), { p: [0, -0.8, -0.7 + i * 0.35], c: C.bare });
    // side skirts + rivets + hazard band
    P.pair('paint', () => G.plate(2.55, 0.62, 0.1, 0.16), { p: [0.9, -0.02, 0], r: [0, Math.PI / 2, 0.08], c: C.chitin });
    P.pair('paint', () => G.plate(2.2, 0.16, 0.06, 0.05), { p: [0.97, 0.3, 0], r: [0, Math.PI / 2, 0.08], c: C.chitinLt });
    for (let i = 0; i < 7; i++) P.pair('metal', () => G.cyl(0.035, 0.035, 0.04, 6), { p: [0.97, -0.2, -1.05 + i * 0.35], r: [0, 0, Math.PI / 2], c: C.bare });
    P.pair('hazard', () => G.box(0.04, 0.1, 2.0, 0.01), { p: [0.98, -0.26, 0], c: 0xffffff, uvMul: [1, 9] });
    // hip housings + hoses to them
    for (const [, s, i] of LEGS) {
      const h = HIP(s, i);
      P.add('metal', G.cyl(0.3, 0.34, 0.34, 14), { p: [h[0], h[1] + 0.06, h[2]], c: C.steel });
      P.add('metal', G.bolts(0.27, 8, 0.03, 0.04), { p: [h[0], h[1] + 0.25, h[2]], c: C.bare });
      P.add('dark', G.hose([[s * 0.4, 0.3, h[2] * 0.8], [s * 0.7, 0.4, h[2]], [h[0], 0.2, h[2]]], 0.045, 5), { c: C.black });
    }
    // spine vertebrae + acid tanks (visible once the carapace is gone)
    for (let i = 0; i < 7; i++) P.add('metal', G.box(0.36, 0.18, 0.22, 0.04), { p: [0, 0.45, -1.1 + i * 0.37], c: i % 2 ? C.bare : C.steel });
    P.pair('metal', () => G.capsule(0.2, 1.4, 4, 12), { p: [0.45, 0.42, 0], r: [Math.PI / 2, 0, 0], c: C.brass });
    P.pair('metal', () => G.torus(0.21, 0.03, 5, 14), { p: [0.45, 0.42, -0.4], c: C.dark });
    P.pair('metal', () => G.torus(0.21, 0.03, 5, 14), { p: [0.45, 0.42, 0.4], c: C.dark });
    // front collar (neck) + rear coupling
    P.add('metal', G.box(1.4, 0.6, 0.35, 0.08), { p: [0, 0.0, 1.38], c: C.steel });
    P.add('hazard', G.box(1.42, 0.12, 0.05, 0.01), { p: [0, -0.22, 1.56], c: 0xffffff, uvMul: [7, 1] });
    P.add('metal', G.cyl(0.42, 0.48, 0.4, 16), { p: [0, 0.18, -1.42], r: [Math.PI / 2, 0, 0], c: C.steel });
    P.add('metal', G.bolts(0.44, 10, 0.035, 0.05), { p: [0, 0.18, -1.62], r: [Math.PI / 2, 0, 0], c: C.bare });
    P.build(th);
    const E = new Parts(1);
    // acid veins along the back
    E.pair('g_green', () => G.tube([[0.25, 0.5, 1.2], [0.3, 0.55, 0.4], [0.22, 0.56, -0.4], [0.28, 0.5, -1.2]], 0.04, 16, 5));
    E.pair('g_green', () => G.box(0.06, 0.08, 1.2, 0.02), { p: [0.45, 0.62, 0] });
    E.build(th);
  }
  // dorsal carapace plates (break off in phase 2)
  for (const [n, z, w, l] of [['carA', 0.92, 1.0, 0.8], ['carB', 0.05, 1.05, 0.85], ['carC', -0.82, 1.0, 0.8]]) {
    const cb = bone(n, th, [0, 0.36, z]);
    const P = new Parts(0.5);
    P.add('paint', G.sphere(1, 24, 10, 0, TAU, 0, Math.PI * 0.44), { s: [w, 0.5, l], r: [n === 'carA' ? -0.1 : 0.06, 0, 0], c: C.chitin });
    P.add('paint', G.box(0.16, 0.14, l * 1.6, 0.05), { p: [0, 0.48, 0], c: C.chitinLt });
    P.pair('paint', () => G.box(0.08, 0.08, l * 1.2, 0.03), { p: [w * 0.5, 0.36, 0], r: [0, 0, -0.55], c: C.chitinDk });
    for (let i = 0; i < 4; i++) P.pair('paint', () => G.cyl(0.03, 0.03, 0.04, 6), { p: [w * 0.82, 0.25, -l * 0.45 + i * l * 0.3], r: [0, 0, -0.9], c: C.bare });
    P.pair('paint', () => G.cone(0.07, 0.3, 6), { p: [0.18, 0.55, -l * 0.3], r: [-0.5, 0, -0.3], c: C.boneDk });
    P.build(cb);
  }
  // head
  const hd = bone('head', th, [0, 0.05, 1.5]);
  {
    const P = new Parts(0.5);
    const prof = [[-0.2, -0.42], [0.55, -0.5], [0.95, -0.22], [0.92, 0.12], [0.55, 0.46], [-0.2, 0.5]];
    P.add('paint', G.extrude(prof, 1.3, 0.07), { r: [0, -Math.PI / 2, 0], c: C.chitin });
    P.add('paint', G.plate(1.25, 0.5, 0.08, 0.14), { p: [0, 0.42, 0.42], r: [-Math.PI / 2 + 0.55, 0, 0], c: C.chitinLt });
    P.pair('paint', () => G.cone(0.09, 0.55, 6), { p: [0.48, 0.62, 0.1], r: [-0.9, 0, -0.35], c: C.bone });
    P.pair('paint', () => G.plate(0.6, 0.5, 0.06, 0.1), { p: [0.67, -0.05, 0.38], r: [0, Math.PI / 2 + 0.25, 0], c: C.chitinDk });
    // optic sockets
    // optic cluster pod (bulges out of the face) under an overhanging brow
    P.add('metal', G.box(1.0, 0.46, 0.3, 0.1), { p: [0, 0.02, 0.98], c: C.black });
    P.add('paint', G.box(1.2, 0.12, 0.42, 0.05), { p: [0, 0.3, 1.0], r: [0.25, 0, 0], c: C.bone });
    P.add('paint', G.cone(0.1, 0.45, 6), { p: [0, 0.32, 1.28], r: [Math.PI / 2 + 0.2, 0, 0], c: C.bone });
    P.pair('paint', () => G.box(0.14, 0.5, 0.36, 0.04), { p: [0.56, -0.02, 0.98], r: [0, 0.35, 0], c: C.chitinLt });
    const EYES = [[0.19, 0.03, 1.13, 0.12], [-0.19, 0.03, 1.13, 0.12], [0.4, 0.11, 1.12, 0.075], [-0.4, 0.11, 1.12, 0.075], [0.07, 0.19, 1.13, 0.055], [-0.07, 0.19, 1.13, 0.055],
      [0.33, -0.14, 1.12, 0.05], [-0.33, -0.14, 1.12, 0.05], [0.43, -0.06, 1.11, 0.04], [-0.43, -0.06, 1.11, 0.04]];
    for (const [x, y, z, r] of EYES) P.add('metal', G.cyl(r * 1.4, r * 1.4, 0.1, 12), { p: [x, y, z - 0.04], r: [Math.PI / 2, 0, 0], c: C.steel });
    // mouth recess + acid nozzle
    P.add('metal', G.box(0.7, 0.24, 0.3, 0.05), { p: [0, -0.36, 0.84], c: C.black });
    P.add('metal', G.cyl(0.12, 0.16, 0.3, 12), { p: [0, -0.36, 0.98], r: [Math.PI / 2, 0, 0], c: C.steel });
    P.add('metal', G.torus(0.12, 0.025, 5, 12), { p: [0, -0.36, 1.13], c: C.bare });
    P.pair('metal', () => G.cyl(0.13, 0.13, 0.3, 12), { p: [0.42, -0.32, 0.72], r: [0, 0, Math.PI / 2], c: C.steel });
    P.pair('metal', () => G.cyl(0.015, 0.015, 0.7, 5), { p: [0.25, 0.75, 0.2], r: [-0.6, 0, -0.25], c: C.bare });
    P.build(hd);
    const E = new Parts(1);
    for (const [x, y, z, r] of EYES) E.add('g_red', G.sphere(r, 12, 8), { p: [x, y, z], s: [1, 1, 0.7] });
    E.add('g_green', G.cyl(0.08, 0.08, 0.04, 10), { p: [0, -0.36, 1.12], r: [Math.PI / 2, 0, 0] });
    E.build(hd);
  }
  bone('mouth', hd, [0, -0.36, 1.2]);
  bone('eye', hd, [0, 0.05, 1.2]);
  // mandible arms + drills
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const m = bone('mand' + n, hd, [s * 0.56, -0.32, 0.72]);
    const P = new Parts(0.5);
    P.add('metal', G.cyl(0.15, 0.15, 0.26, 12), { r: [0, 0, Math.PI / 2], c: C.dark });
    P.add('metal', G.box(0.22, 0.24, 0.72, 0.06), { p: [0, -0.04, 0.36], r: [0.18, 0, 0], c: C.steel });
    P.add('metal', G.box(0.24, 0.06, 0.5, 0.02), { p: [0, 0.1, 0.36], r: [0.18, 0, 0], c: C.chitinLt });
    P.add('metal', G.cyl(0.17, 0.2, 0.28, 12), { p: [0, -0.14, 0.78], r: [Math.PI / 2 + 0.18, 0, 0], c: C.brass });
    P.add('metal', G.cone(0.06, 0.4, 6), { p: [-s * 0.14, -0.14, 0.55], r: [Math.PI / 2, 0, s * 0.8], c: C.bone });
    P.build(m);
    const d = bone('drill' + n, m, [0, -0.14, 0.92]);
    d.rotation.x = 0.18;
    const D = new Parts(1);
    D.add('metal', G.cone(0.17, 0.72, 12), { p: [0, 0, 0.36], r: [Math.PI / 2, 0, 0], c: C.bare });
    for (let k = 0; k < 3; k++) for (let j = 0; j < 4; j++) {
      const a = (k / 3) * TAU + j * 0.9, zz = 0.08 + j * 0.15, rr = 0.15 * (1 - zz / 0.72);
      D.add('metal', G.box(0.04, 0.05, 0.16, 0.01), { p: [Math.cos(a) * rr, Math.sin(a) * rr, zz], r: [0, 0, a], c: C.dark });
    }
    D.build(d);
  }
  // abdomen stalk
  const ab = bone('abdo', th, [0, 0.22, -1.45]);
  {
    const P = new Parts(0.5);
    for (let i = 0; i < 3; i++) {
      const z = -0.15 - i * 0.32, y = 0.05 + i * 0.22;
      P.add('metal', G.cyl(0.42 - i * 0.03, 0.46 - i * 0.03, 0.26, 14), { p: [0, y, z], r: [Math.PI / 2 - 0.55, 0, 0], c: i % 2 ? C.steel : C.dark });
      P.add('metal', G.torus(0.44 - i * 0.03, 0.035, 5, 16), { p: [0, y, z - 0.12], r: [-0.55, 0, 0], c: C.bare });
    }
    P.pair('dark', () => G.hose([[0.35, 0.0, 0.0], [0.5, 0.35, -0.6], [0.45, 0.8, -1.05]], 0.06, 7), { c: C.black });
    P.pair('metal', () => G.cyl(0.05, 0.05, 1.2, 8), { p: [0.3, 0.35, -0.5], r: [-0.85, 0, 0], c: C.bare });
    P.build(ab);
  }
  // egg sac
  const sac = bone('sac', ab, [0, 1.15, -1.75]);
  {
    const P = new Parts(0.5);
    // cradle cup under the sac
    P.add('metal', G.sphere(1, 28, 8, 0, TAU, Math.PI * 0.66, Math.PI * 0.34), { s: [RX * 1.05, RY * 1.04, RZ * 1.05], c: C.dark });
    P.add('metal', G.torus(1, 0.05, 5, 36), { p: [0, -RY * 0.52, 0], r: [Math.PI / 2, 0, 0], s: [RX * 0.9, RZ * 0.9, 1], c: C.steel });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      P.add('metal', G.box(0.1, 0.9, 0.12, 0.02), { p: [Math.sin(a) * RX * 0.72, -RY * 0.78, Math.cos(a) * RZ * 0.72], r: [Math.cos(a) * 0.6, 0, -Math.sin(a) * 0.6], c: C.steel });
    }
    // longitudinal band + inner spine
    P.add('metal', G.torus(1, 0.03, 5, 48), { r: [0, Math.PI / 2, 0], s: [RZ * 1.01, RY * 1.01, 1], c: C.dark });
    P.add('metal', G.cyl(0.12, 0.12, RY * 1.5, 10), { p: [0, -0.2, 0], c: C.steel });
    P.add('metal', G.cyl(0.1, 0.1, RZ * 1.6, 10), { p: [0, -0.4, 0], r: [Math.PI / 2, 0, 0], c: C.steel });
    // front collar where the stalk plugs in, rear hatch collar
    P.add('metal', G.torus(0.55, 0.09, 6, 18), { p: [0, -0.55, RZ * 0.86], r: [0.55, 0, 0], c: C.steel });
    P.add('metal', G.torus(0.58, 0.1, 6, 20), { p: [0, -0.05, -RZ + 0.08], c: C.steel });
    P.add('metal', G.bolts(0.58, 10, 0.04, 0.06), { p: [0, -0.05, -RZ - 0.02], r: [Math.PI / 2, 0, 0], c: C.bare });
    P.add('metal', G.box(0.2, 0.18, 0.3, 0.04), { p: [0, 0.55, -RZ + 0.05], c: C.dark });
    // dark organic veins over the membrane
    for (let i = 0; i < 7; i++) {
      const a = (i / 7) * TAU + 0.3, pts = [];
      for (let j = 0; j <= 6; j++) {
        const b = -1.25 + j * 0.42, w = Math.sin(j * 1.7 + i) * 0.12;
        pts.push([Math.cos(b) * Math.sin(a + w) * RX * 1.005, Math.sin(b) * RY * 1.005, Math.cos(b) * Math.cos(a + w) * RZ * 1.005]);
      }
      P.add('dark', G.tube(pts, 0.035, 20, 5), { c: 0x26301e });
    }
    P.build(sac);
  }
  // eggs inside the sac
  const eg = bone('eggs', sac, [0, 0, 0]);
  {
    const E = new Parts(1);
    const R = rng(41);
    const EGG = [[0, 0.5, 0.3], [0.6, 0.1, 0.5], [-0.6, 0.15, 0.45], [0.45, 0.65, -0.5], [-0.5, 0.6, -0.45], [0, -0.3, -0.4], [0.7, -0.25, -0.2], [-0.7, -0.2, -0.1], [0, 1.15, -0.1], [0.2, -0.1, 1.0], [-0.25, 0.9, 0.6]];
    for (const [x, y, z] of EGG) E.add('g_green', G.sphere(0.3 + R() * 0.08, 12, 10), { p: [x, y, z], s: [1, 1.35, 1], r: [R() - 0.5, R() * 3, R() - 0.5] });
    E.build(eg);
  }
  // armour ribs caging the sac (blow off in phase 1)
  RIB_Z.forEach((z, ri) => {
    const rb = bone('rib' + ri, sac, [0, 0, 0]);
    const P = new Parts(0.5);
    const k = Math.sqrt(1 - (z / (RZ * 1.08)) ** 2);
    const rx = RX * k + 0.09, ry = RY * k + 0.09;
    const N = 9;
    P.add('paint', G.torus(1, 0.06, 4, 40, Math.PI + 0.12), { p: [0, 0, z], r: [0, 0, -0.06], s: [rx - 0.04, ry - 0.04, 1.4], c: C.dark });
    for (let i = 0; i < N; i++) {
      const th = -1.62 + (i / (N - 1)) * 3.24;
      const x = Math.sin(th) * rx, y = Math.cos(th) * ry;
      const r = eulerUp(x / (rx * rx), y / (ry * ry), z / (RZ * RZ) * 0.8);
      P.add('paint', G.box(0.72 * (rx / RX + 0.1), 0.13, 0.5, 0.05), { p: [x, y, z], r, c: i % 2 ? C.bone : C.boneDk });
      P.add('paint', G.box(0.5 * (rx / RX + 0.1), 0.06, 0.12, 0.02), { p: [x * 1.045, y * 1.045, z], r, c: C.chitinDk });
      if (i % 2 === 0) P.add('paint', G.cyl(0.045, 0.045, 0.05, 6), { p: [x * 1.05, y * 1.05, z + 0.18], r, c: C.bare });
    }
    P.add('paint', G.cone(0.08, 0.35, 6), { p: [0, ry + 0.2, z], c: C.boneDk });
    P.build(rb);
  });
  // rear hatch (hinged at the top) + ovipositor
  const ht = bone('hatch', sac, [0, 0.5, -RZ - 0.04]);
  {
    const P = new Parts(0.5);
    P.add('metal', G.cyl(0.6, 0.6, 0.12, 20), { p: [0, -0.55, -0.04], r: [Math.PI / 2, 0, 0], c: C.steel });
    P.add('metal', G.cyl(0.42, 0.42, 0.06, 18), { p: [0, -0.55, -0.12], r: [Math.PI / 2, 0, 0], c: C.chitin });
    P.add('metal', G.cyl(0.06, 0.06, 0.5, 8), { r: [0, 0, Math.PI / 2], c: C.dark });
    for (let i = 0; i < 4; i++) P.add('metal', G.box(0.06, 0.9, 0.04, 0.01), { p: [0, -0.55, -0.14], r: [0, 0, (i / 4) * Math.PI], c: C.bare });
    P.build(ht);
  }
  const ov = bone('ovi', sac, [0, -0.05, -RZ + 0.3]);
  {
    const P = new Parts(0.6);
    for (let i = 0; i < 5; i++) P.add('metal', G.cyl(0.36 - i * 0.05, 0.4 - i * 0.05, 0.24, 14), { p: [0, -i * 0.05, -i * 0.2], r: [Math.PI / 2 + 0.25, 0, 0], c: i % 2 ? C.steel : C.chitin });
    P.add('metal', G.torus(0.14, 0.04, 5, 12), { p: [0, -0.27, -1.0], r: [0.25, 0, 0], c: C.bare });
    P.add('metal', G.cyl(0.22, 0.14, 1.0, 12), { p: [0, -0.13, -0.5], r: [Math.PI / 2 + 0.25, 0, 0], c: C.black });
    P.build(ov);
  }
  // legs
  for (const [n, s, i] of LEGS) {
    const yawB = bone('ly' + n, th, HIP(s, i));
    const tb = bone('lt' + n, yawB, [0, 0, 0]);
    {
      const P = new Parts(0.5);
      P.add('paint', G.cyl(0.22, 0.22, 0.42, 12), { r: [0, 0, Math.PI / 2], c: C.dark });
      P.add('paint', G.taper(0.26, 0.36, L1 - 0.3, 0.32, 0.46), { p: [0, -L1 / 2, 0], c: C.chitin, flat: true });
      P.add('paint', G.plate(0.26, L1 - 0.6, 0.06, 0.08), { p: [0, -L1 / 2, 0.24], c: C.chitinLt });
      P.add('paint', G.box(0.08, L1 - 0.5, 0.08, 0.02), { p: [0, -L1 / 2, -0.24], c: C.brass });
      P.add('paint', G.cone(0.06, 0.3, 6), { p: [0, -L1 * 0.7, 0.32], r: [Math.PI / 2 - 0.4, 0, 0], c: C.bone });
      P.add('paint', G.cyl(0.2, 0.2, 0.44, 12), { p: [0, -L1, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      P.add('paint', G.bolts(0.15, 6, 0.025, 0.03), { p: [0.23, -L1, 0], r: [0, 0, Math.PI / 2], c: C.bare });
      P.build(tb);
    }
    const sb = bone('ls' + n, tb, [0, -L1, 0]);
    {
      const P = new Parts(0.5);
      P.add('paint', G.taper(0.34, 0.14, L2 - 0.35, 0.36, 0.16), { p: [0, -L2 / 2 + 0.02, 0], c: C.chitinDk, flat: true });
      P.add('paint', G.plate(0.22, L2 * 0.45, 0.05, 0.06), { p: [0, -L2 * 0.32, 0.17], r: [-0.05, 0, 0], c: C.chitin });
      P.add('paint', G.box(0.3, 0.55, 0.34, 0.06), { p: [0, -0.25, 0], c: C.dark });
      for (let k = 0; k < 3; k++) P.add('paint', G.cone(0.05, 0.22, 5), { p: [0, -0.7 - k * 0.55, -0.16], r: [-Math.PI / 2 - 0.5, 0, 0], c: C.bone });
      P.add('paint', G.cyl(0.035, 0.035, L2 - 0.7, 6), { p: [0, -L2 / 2, -0.15], c: C.bare });
      P.add('paint', G.cyl(0.11, 0.11, 0.24, 10), { p: [0, -L2 + 0.18, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      P.add('paint', G.cone(0.12, FOOT + 0.2, 8), { p: [0, -L2 - FOOT / 2 + 0.05, 0], r: [Math.PI, 0, 0], c: C.bare });
      for (let k = 0; k < 3; k++) { const a = (k / 3) * TAU; P.add('paint', G.box(0.05, 0.04, 0.24, 0.01), { p: [Math.sin(a) * 0.12, -L2 - FOOT + 0.12, Math.cos(a) * 0.12], r: [0.3, a, 0], c: C.dark }); }
      P.build(sb);
    }
  }
  return root;
}

const _v = new THREE.Vector3(), _f = new THREE.Vector3();

export class BroodmotherRig extends HeavyRig {
  constructor() {
    super('broodmother', buildBrood);
    const B = this.B;
    const offs = [];
    for (const [, s, i] of LEGS) offs.push(fract((i % 2 ? 0.5 : 0) + i * 0.07 + (s < 0 ? 0.5 : 0)));
    this.gait = new Gait({ stride: 1.4, strideK: 0.35, maxStride: 2.4, duty: 0.62, lift: 0.55, offsets: offs });
    this.legs = LEGS.map(([n, s, i]) => ({ y: B['ly' + n], t: B['lt' + n], s: B['ls' + n], rest: REST(s, i), side: s, i }));
    this.hitboxes = [
      hb(B.head, 0, 0, 0.42, 0.62, 'head'),
      hb(B.thorax, 0, 0.1, 0.65, 0.88, 'body'), hb(B.thorax, 0, 0.1, -0.6, 0.88, 'body'),
      hb(B.abdo, 0, 0.45, -0.55, 0.55, 'body'),
      hb(B.sac, 0, 0, 0.25, 1.62, 'rear'), hb(B.sac, 0, 0.95, -0.55, 1.2, 'rear'), hb(B.sac, 0, -0.35, -1.05, 1.15, 'rear'),
      hb(B.drillL, 0, 0, 0.3, 0.26, 'limb'), hb(B.drillR, 0, 0, 0.3, 0.26, 'limb'),
    ];
    for (const L of this.legs) this.hitboxes.push(hb(L.t, 0, -L1 * 0.5, 0, 0.34, 'limb'), hb(L.s, 0, -L2 * 0.45, 0, 0.3, 'limb'));
    this.muzzles = [B.mouth];
    this.eyes = B.eye;
    // translucent membrane (own material per instance)
    this.shellMat = new THREE.MeshStandardMaterial({ color: 0x0c2a08, emissive: 0x20d018, emissiveIntensity: 1, transparent: true, opacity: 0.86, roughness: 0.4, metalness: 0.0 });
    const shell = new THREE.Mesh(sacGeom(), this.shellMat);
    shell.userData.ownMat = true; shell.name = 'shell';
    shell.castShadow = true;
    B.sac.add(shell);
    this.shell = shell;
    this.ring = makeRing(0x90ff60); this.root.add(this.ring); this.ringSt = { t: null };
    this.debris = new Debris(this);
    this.k = { crouch: 0, rear: 0, spread: 0, tuck: 0, swell: 0, hatch: 0, open: 0, fold: 1 };
    this.jolt = { x: 0, v: 0 };
    this.phase = 0; this.ribsOff = false; this.carOff = false;
    this.summonT = -1; this.spitT = -1; this.shotIdx = -1; this.wasAir = false;
    this.drillAng = 0; this.drillSpin = 2; this.headYaw = 0; this.leakT = 0; this.glowPh = 0;
    this.deathDuration = 4.8;
    this.acid = this.fx('ember', 140);
    this._poseLegs(BODY_Y, 0, 0, 0, 1);
  }

  setPhase(i) {
    const B = this.B;
    this.phase = Math.max(this.phase, i);
    if (this.phase >= 1 && !this.ribsOff) {
      this.ribsOff = true;
      RIB_Z.forEach((z, ri) => this.debris.throw(B['rib' + ri], (ri % 2 ? -1 : 1) * (2 + ri * 0.4), 5 + ri * 0.6, z * 1.5 - 1.5, 3, 1.5, 2.5, 0.5, 6));
      this._sparkBurst(B.sac, 0, 1.2, 0, 40);
    }
    if (this.phase >= 2 && !this.carOff) {
      this.carOff = true;
      ['carA', 'carB', 'carC'].forEach((n, k) => this.debris.throw(B[n], (k - 1) * 2.5 + 0.6, 6 + k, 1.5 - k * 1.2, 2.5, 2, 3, 0.35, 6));
      this._sparkBurst(B.thorax, 0, 0.6, 0, 40);
    }
  }

  _sparkBurst(obj, x, y, z, n) {
    this.sparks ||= this.fx('spark', 90);
    this.smoke ||= this.fx('smoke', 40);
    emitAt(this, this.sparks, obj, n, { spread: 4, up: 4, life: 0.7, color: [1, 0.75, 0.35] }, x, y, z);
    emitAt(this, this.smoke, obj, 6, { spread: 1.2, up: 1, life: 2, color: [0.3, 0.3, 0.28], jitter: 0.8 }, x, y, z);
  }

  onAttack() { this.spitT = 0; emitAt(this, this.acid, this.B.mouth, 14, { spread: 1.2, up: 1.5, life: 0.6, color: [0.5, 1, 0.3] }); }

  summon() {
    this.summonT = 0;
    this.smoke ||= this.fx('smoke', 40);
    emitAt(this, this.acid, this.B.sac, 40, { spread: 2.2, up: 2.5, life: 0.9, color: [0.45, 1, 0.3], jitter: 0.4 }, 0, -0.2, -RZ - 0.6);
    emitAt(this, this.smoke, this.B.sac, 6, { spread: 1.2, up: 0.5, life: 1.8, color: [0.32, 0.4, 0.3], jitter: 0.6 }, 0, -0.5, -RZ - 0.6);
  }

  /** Place feet: body height, spread (0..1), tuck (0..1 legs pulled in), gait weight, fold (1 = rest, 0 = folded). */
  _poseLegs(bodyY, spread, tuck, gw, fold, jit = 0) {
    this.root.updateMatrixWorld(true);
    const g = this.gait;
    for (let k = 0; k < 8; k++) {
      const L = this.legs[k], f = g.feet[k];
      let x = L.rest[0] * (1 + spread * 0.12), y = L.rest[1], z = L.rest[2] * (1 + spread * 0.08);
      // folded (intro crouch) / tucked (airborne)
      const fx = lerp(L.side * (HIP_X[L.i] + 0.75), x, fold), fz = lerp(L.rest[2] * 0.55 + 0.25, z, fold);
      x = lerp(fx, L.side * (HIP_X[L.i] + 1.0), tuck); z = lerp(fz, HIP_Z[L.i] * 0.7 + TH_Z + 0.2, tuck);
      y = lerp(y, bodyY - 0.75, tuck);
      z += f.z * gw * (1 - tuck); y += f.y * gw * (1 - tuck);
      if (jit) { y += Math.max(0, noise1(this.time * 9 + k * 3)) * jit; x += noise1(this.time * 7 + k) * jit * 0.4 * L.side; }
      _f.set(x, y, z);
      splayLeg(this.root, L.y, L.t, L.s, null, L1, L2, _f, true);
    }
  }

  animate(dt, a) {
    const B = this.B, t = this.time, g = this.gait, K = this.k;
    const mv = a.move || '', st = a.moveStage || '', mt = clamp(a.moveT || 0, 0, 1);
    const tele = st === 'tele', act = st === 'act';
    const ph = Math.max(this.phase, a.phase || 0);
    if (ph > this.phase) this.setPhase(ph);
    // ---- move targets
    let crouchT = 0, rearT = 0, spreadT = 0, tuckT = 0, swellT = 0, hatchT = 0, openT = 0.1 + Math.max(0, Math.sin(t * 1.7)) * 0.12, foldT = 1, stag = 0, lock = false;
    if (mv === 'intro') { foldT = smooth(mt * 1.35 - 0.15); crouchT = 1 - smooth(mt * 1.5 - 0.1); openT = mt > 0.65 ? 1 : 0.1; rearT = bump(mt, 0.6, 1) * 0.8; lock = true; }
    else if (mv === 'slam') {
      lock = true;
      if (tele) { crouchT = smooth(mt) * 0.9; spreadT = smooth(mt); openT = 0.8; }
      else if (act) { const land = smooth((mt - 0.78) / 0.22); tuckT = 1 - land; crouchT = land * 0.6; openT = 1; }
    } else if (mv === 'barrage') {
      if (tele) { rearT = smooth(mt); openT = 0.4 + smooth(mt) * 0.6; crouchT = 0.15; }
      else if (act) { rearT = 0.55; openT = 1; }
      lock = true;
    } else if (mv === 'summon') {
      if (tele) { swellT = smooth(mt); hatchT = smooth(mt) * 0.45; }
      else if (act) { swellT = 0.3; hatchT = 1; }
    } else if (mv === 'stagger') { stag = 1 - mt; lock = true; }
    if (a.mode === 'leap') { tuckT = 1; openT = 1; lock = true; }
    if (a.state === 'windup') { rearT = Math.max(rearT, this.windP * 0.5); openT = Math.max(openT, this.windP); }
    // landing from a leap: impact
    const air = tuckT > 0.5;
    if (this.wasAir && !air) { this.onStep?.(2, true); this.ringSt.t = 0; this.jolt.v -= 4; this.dust ||= this.fx('smoke', 40); emitAt(this, this.dust, B.thorax, 10, { spread: 3, up: 0.6, life: 1.6, color: [0.42, 0.4, 0.36], jitter: 2 }, 0, -BODY_Y + 0.3, 0); }
    this.wasAir = air;
    // one-shots
    let contract = 0;
    if (this.summonT >= 0) { this.summonT += dt; const u = this.summonT; contract = u < 0.18 ? easeOut(u / 0.18) : Math.max(0, 1 - (u - 0.18) / 0.9); hatchT = Math.max(hatchT, u < 1.4 ? 1 : 0); if (u > 1.8) this.summonT = -1; }
    let snap = 0;
    if (this.spitT >= 0) { this.spitT += dt; snap = bump(this.spitT, 0, 0.35); if (this.spitT > 0.4) this.spitT = -1; }
    if (mv === 'barrage' && act) {
      const s = Math.floor(mt * 4);
      if (s !== this.shotIdx && s < 4) { this.shotIdx = s; emitAt(this, this.acid, B.mouth, 18, { spread: 1.4, up: 2, life: 0.7, color: [0.5, 1, 0.3] }); }
      snap = Math.max(snap, Math.max(0, 1 - fract(mt * 4) * 3));
    } else this.shotIdx = -1;
    K.crouch = damp(K.crouch, crouchT, 7, dt); K.rear = damp(K.rear, rearT, 6, dt); K.spread = damp(K.spread, spreadT, 6, dt);
    K.tuck = damp(K.tuck, tuckT, 9, dt); K.swell = damp(K.swell, swellT, 5, dt); K.hatch = damp(K.hatch, hatchT, 7, dt);
    K.open = damp(K.open, openT, 8, dt); K.fold = damp(K.fold, foldT, 6, dt);
    // ---- gait
    g.update(dt, lock ? 0 : a.speed || 0);
    for (let k = 0; k < 8; k++) if (g.feet[k].landed) { if (k < 2) this.onStep?.(k, false); this.jolt.v -= 0.25 * g.w; }
    spring(this.jolt, 0, 40, 7, dt);
    const w = g.w, gp = g.p * TAU, fl = this.flinchAmt(), stun = a.stunned ? 1 : 0;
    const jit = (stun ? noise1(t * 20) * 0.03 : 0) + stag * noise1(t * 25) * 0.05;
    const frenzy = ph >= 2 ? 1 : 0;
    // ---- body
    const bob = 0.06 * w * Math.cos(gp * 2);
    const bodyY = BODY_Y - K.crouch * 0.95 + bob + this.jolt.x * 0.08 + Math.sin(t * 1.4) * 0.025 + K.rear * 0.35 + K.tuck * 0.15;
    B.thorax.position.set(0.05 * w * Math.sin(gp), bodyY, TH_Z - K.rear * 0.18 + K.crouch * 0.1);
    B.thorax.rotation.set(-K.rear * 0.38 + K.crouch * 0.06 - stag * 0.18 - fl * 0.05 + jit, 0.03 * w * Math.sin(gp) + frenzy * noise1(t * 3) * 0.04, 0.025 * w * Math.sin(gp + 1) + jit);
    // head: aim / scan, rear back + spit snap
    this.headYaw = damp(this.headYaw, clamp(a.aimYaw || 0, -0.6, 0.6), 4, dt);
    B.head.rotation.set(-K.rear * 0.62 + snap * 0.75 - clamp(a.aimPitch || 0, -0.3, 0.3) * 0.5 + Math.sin(t * 0.8) * 0.03 + K.tuck * -0.2, this.headYaw * 0.7 + Math.sin(t * 0.37) * 0.12 * (1 - K.rear), jit * 2);
    // mandibles + drills
    for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
      B['mand' + n].rotation.set(0.15 - K.open * 0.25 + snap * 0.2, s * (-0.26 + K.open * 0.55 + Math.sin(t * 6 + s) * 0.03 * K.open), 0);
    }
    const spinT = stun ? (Math.random() < 0.3 ? 0 : 10) : 3 + K.open * 18 + K.tuck * 20 + frenzy * 6;
    this.drillSpin = damp(this.drillSpin, spinT, 3, dt);
    this.drillAng += this.drillSpin * dt;
    B.drillL.rotation.z = this.drillAng; B.drillR.rotation.z = -this.drillAng;
    // abdomen + sac
    B.abdo.rotation.set(K.rear * 0.2 - K.crouch * 0.08 + 0.04 * w * Math.sin(gp * 2 + 1) + K.tuck * 0.12, -0.05 * w * Math.sin(gp) + Math.sin(t * 0.5) * 0.03, 0);
    const pr = ph >= 2 ? 3.4 : ph >= 1 ? 2.2 : 1.3, pa = ph >= 2 ? 0.05 : ph >= 1 ? 0.035 : 0.015;
    this.glowPh += dt * pr;
    const pulse = Math.sin(this.glowPh);
    const sw = 1 + pa * pulse + K.swell * 0.07 - contract * 0.16;
    B.sac.scale.set(sw + contract * 0.04, sw * (1 + pa * 0.5 * Math.sin(this.glowPh + 1)), sw);
    B.sac.position.y = 1.15 - contract * 0.15;
    B.eggs.rotation.y = t * 0.15; B.eggs.position.y = Math.sin(t * 1.1) * 0.05;
    B.hatch.rotation.x = K.hatch * 1.7;
    B.ovi.position.set(0, -0.05 - K.hatch * 0.1, -RZ + 0.3 - K.hatch * 0.95);
    B.ovi.rotation.x = Math.sin(t * 3) * 0.08 * K.hatch;
    // ---- glows
    const base = ph >= 2 ? 1.9 : ph >= 1 ? 1.45 : 0.9;
    const sacGlow = base * (1 + 0.35 * pulse) + K.swell * 1.2 + contract * 2 + fl * 0.5;
    this.shellMat.emissiveIntensity = sacGlow;
    this.shellMat.opacity = ph >= 1 ? 0.74 : 0.9;
    this.shellMat.emissive.setRGB(0.12 + this.flash * 0.8, 0.82, 0.1);
    this.inst.setGlow(0.7 + base * 0.35 + pulse * 0.2 + K.open * 0.4 + snap, 'g_green');
    this.inst.setGlow(stun ? Math.random() * 1.5 : ph >= 2 ? 1.6 + Math.random() * 0.5 : 1 + K.rear * 0.4, 'g_red');
    // ---- damage fx
    if (ph >= 1) {
      this.leakT -= dt;
      if (this.leakT <= 0) {
        this.leakT = ph >= 2 ? 0.07 : 0.3;
        emitAt(this, this.acid, B.sac, 1, { spread: 0.3, up: 0.2, life: 0.9, color: [0.4, 1, 0.25], jitter: 0.3 }, (Math.random() - 0.5) * 1.6, -RY * 0.75, (Math.random() - 0.5) * 2);
        if (ph >= 2) {
          emitAt(this, this.acid, B.thorax, 2, { spread: 0.6, up: 1, life: 0.8, color: [0.45, 1, 0.3], jitter: 0.4 }, (Math.random() - 0.5) * 1.2, 0.55, (Math.random() - 0.5) * 2.2);
          if (Math.random() < 0.15) { this.smoke ||= this.fx('smoke', 40); emitAt(this, this.smoke, B.thorax, 1, { spread: 0.4, up: 1.6, life: 2.2, color: [0.2, 0.22, 0.2], jitter: 0.6 }, 0, 0.6, -0.3); }
        }
      }
    }
    if (stag > 0.3 && Math.random() < dt * 20) this._sparkBurst(B.thorax, (Math.random() - 0.5) * 1.6, 0.4, (Math.random() - 0.5) * 2, 4);
    // ---- legs
    this._poseLegs(bodyY, K.spread, K.tuck, 1, K.fold, stun ? 0.15 : stag * 0.2);
    tickRing(this.ring, this.ringSt, dt, 0, 0.6, 8, 0.7);
    this.debris.update(dt);
  }

  onDie() {
    this.fire = this.fx('fire', 40);
    this.smoke ||= this.fx('smoke', 40);
    this.big = this.fx('smokebig', 24);
    this.sparks ||= this.fx('spark', 90);
    this.stage = 0; this.y0 = this.B.thorax.position.y;
    this.ring.visible = false;
  }

  deathUpdate(dt, t) {
    const B = this.B;
    this.debris.update(dt);
    // 0-0.9 death throes: legs flail, sac pulses wildly; 0.9-1.8 legs buckle, body drops; 1.8 sac bursts
    const thr = t < 0.9 ? 1 : Math.max(0, 1 - (t - 0.9) * 0.8);
    const drop = easeIn(clamp((t - 0.8) / 0.9, 0, 1));
    const y = lerp(this.y0, 0.72, drop) + (t < 0.9 ? noise1(t * 20) * 0.06 : 0);
    B.thorax.position.y = y;
    B.thorax.rotation.x = damp(B.thorax.rotation.x, drop * 0.1, 3, dt);
    B.thorax.rotation.z = damp(B.thorax.rotation.z, drop * 0.06, 3, dt);
    B.head.rotation.x = damp(B.head.rotation.x, t < 0.9 ? -0.5 : 0.45 * drop, 4, dt);
    B.head.rotation.y = damp(B.head.rotation.y, 0.25 * drop, 2, dt);
    for (const [s, n] of [[1, 'L'], [-1, 'R']]) B['mand' + n].rotation.y = s * (t < 1.5 ? 0.4 + Math.sin(t * 25) * 0.25 : 0.35);
    this.drillSpin = damp(this.drillSpin, 0, 1.2, dt); this.drillAng += this.drillSpin * dt;
    B.drillL.rotation.z = this.drillAng; B.drillR.rotation.z = -this.drillAng;
    B.abdo.rotation.x = damp(B.abdo.rotation.x, -0.15 * drop, 3, dt);
    if (this.stage === 0) {
      const sw = 1 + Math.sin(t * 22) * 0.04 * thr + clamp(t / 1.8, 0, 1) * 0.12;
      B.sac.scale.set(sw, sw, sw);
      this.shellMat.emissiveIntensity = 2 + t * 2 + Math.random();
      if (Math.random() < dt * 12) emitAt(this, this.sparks, B.thorax, 5, { spread: 3, up: 3, life: 0.6, color: [1, 0.7, 0.3] }, (Math.random() - 0.5) * 1.5, 0.4, (Math.random() - 0.5) * 2);
    }
    if (t >= 1.6 && this.stage === 0) { this.stage = 1; this.onStep?.(3, true); emitAt(this, this.big, B.thorax, 5, { spread: 2.5, up: 0.5, life: 2.5, color: [0.38, 0.36, 0.33], jitter: 3 }, 0, -0.6, 0); }
    if (t >= 1.85 && this.stage === 1) {
      this.stage = 2; this.onStep?.(4, true);
      this.shell.visible = false; B.eggs.visible = false;
      emitAt(this, this.acid, B.sac, 120, { spread: 6, up: 6, life: 1.4, color: [0.45, 1, 0.3], jitter: 1.5 });
      emitAt(this, this.big, B.sac, 6, { spread: 2, up: 1.5, life: 3, color: [0.3, 0.42, 0.28], jitter: 1.5 });
      const W = this.wreck;
      if (!this.ribsOff) RIB_Z.forEach((z, ri) => W.add(B['rib' + ri], _v.set((ri % 2 ? -1 : 1) * 3, 4 + ri, z * 1.5 - 2), new THREE.Vector3(3, 1, 2), 0.4));
      W.add(B.hatch, _v.set(0.5, 3, -4), new THREE.Vector3(4, 1, 0), 0.4);
      if (!this.carOff) W.add(B.carB, _v.set(1.5, 5, 0.5), new THREE.Vector3(2, 1, 3), 0.35);
    }
    // legs: thrash, then splay outward as the body drops
    this.root.updateMatrixWorld(true);
    for (let k = 0; k < 8; k++) {
      const L = this.legs[k];
      const out = 1 + drop * 0.22;
      _f.set(L.rest[0] * out, FOOT + Math.max(0, noise1(t * 8 + k * 2.3)) * 1.2 * thr * (t < 0.9 ? 1 : 0.3), L.rest[2] * (1 + drop * 0.08));
      if (t > 2.2) _f.y += Math.max(0, Math.sin(t * 11 + k)) * 0.25 * Math.max(0, 1 - (t - 2.2) / 1.5);
      splayLeg(this.root, L.y, L.t, L.s, null, L1, L2, _f, true);
    }
    if (t > 1.85 && t < 4.6) {
      if (Math.random() < dt * 14) emitAt(this, this.acid, B.sac, 2, { spread: 1, up: 1.5, life: 1, color: [0.4, 1, 0.25], jitter: 1.4 }, 0, -0.6, 0);
      if (Math.random() < dt * 10) emitAt(this, this.fire, B.thorax, 1, { spread: 0.5, up: 1.4, life: 0.8, color: [0.5, 1, 0.3], jitter: 1 }, 0, 0.4, -0.4);
      if (Math.random() < dt * 6) emitAt(this, this.smoke, B.thorax, 1, { spread: 0.5, up: 2, life: 2.6, color: [0.18, 0.18, 0.17], jitter: 1 }, 0, 0.5, 0);
    }
    this.inst.setGlow(t < 1.85 ? 1.5 + Math.random() * 2 : Math.max(0.05, 1.2 - (t - 1.85) * 0.5), 'g_green');
    this.inst.setGlow(t < 1.2 ? (Math.random() < 0.5 ? 0.1 : 1.8) : Math.max(0, 1 - (t - 1.2) * 0.6), 'g_red');
    this.inst.setScorch(clamp((t - 1.6) * 0.3, 0, 0.55));
    if (t > 4.2) this.body.position.y = -(t - 4.2) * 0.6;
    if (t > this.deathDuration) this.deathDone = true;
  }

  dispose() { this.debris.dispose(); super.dispose(); }
}

function bump(t, a, b) { return t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI); }
