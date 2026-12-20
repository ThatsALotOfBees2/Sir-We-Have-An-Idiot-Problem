// "Citadel" boss: a ~10 m walking castle keep in weathered sandstone / iron / oxide red. Four round bastion
// towers at the hull corners house the hips of four elephantine pillar legs (hydraulic knee rams, pad feet
// with blunt toes). The two FRONT towers carry rotating cannon turrets = the main battery (muzzles[0]
// alternates between their barrels each burst shot), the gatehouse in the front wall holds the huge siege
// cannon (muzzles[1]), a six-tube mortar battery sits on the roof behind the front parapet (muzzles[2]) and a
// telescopic shield mast hides in the rear keep. The reactor (weak spot 'core') hangs in the BELLY between
// the legs behind louvered armour (phase 0 faint glow through the slits; setPhase(1) the belly armour falls
// away; setPhase(2) side-wall battlements and wall plates break off, exposing glowing vents, fires + sparks).
import * as THREE from 'three';
import { G, Parts, bone, hb, Gait, ik2, clamp, lerp, smooth, damp, spring, easeIn, easeOut, noise1, bump, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { makeFlash, emitAt } from '../expansion/bosses_common.js';
import { PhaseDebris, makeShieldShell, InstPistons, pivotPose } from './fortress_common.js';

const C = {
  stone: 0x6f6758, stoneDk: 0x575045, stoneLt: 0x847a69, stoneM: 0x37332d, iron: 0x3c3e42, ironDk: 0x26272a, rust: 0x7a3a22,
  brass: 0xa8803e, bare: 0x9aa0a4, black: 0x141414, banner: 0x7c1a16, slot: 0x0c0c0c,
};
const HIP_Y = 4.95, L1 = 2.3, L2 = 2.45, ANK = 0.55;
// x, z, knee forward?, name
const LEGS = [
  { x: 2.35, z: 2.45, kf: true, n: 'LF', front: 1 }, { x: -2.35, z: 2.45, kf: true, n: 'RF', front: 1 },
  { x: 2.35, z: -2.45, kf: false, n: 'LH', front: 0 }, { x: -2.35, z: -2.45, kf: false, n: 'RH', front: 0 },
];
const MORTAR_TUBES = [];
for (const z of [0.3, -0.3]) for (const x of [-0.62, 0, 0.62]) MORTAR_TUBES.push([x, z]);
const MAST_Y = 8.05, MORTAR_REST = -1.2, MORTAR_UP = 0.2;

function towerLathe(top) {
  return G.lathe([[0.001, 4.25], [0.95, 4.25], [1.12, 4.55], [1.06, 5.0], [1.02, top - 0.25], [1.17, top - 0.12], [1.17, top], [0.001, top]], 24);
}

function buildCitadel() {
  const root = new THREE.Group();
  const hull = bone('hull', root);
  {
    const P = new Parts(0.35);
    // battered main walls + plinth + string course + roof
    P.add('paint', G.taper(4.5, 4.95, 3.5, 4.6, 5.05), { p: [0, 6.25, 0], c: C.stone, flat: true });
    P.add('metal', G.box(5.1, 0.34, 5.25, 0.08), { p: [0, 4.55, 0], c: C.iron });
    P.add('metal', G.box(4.75, 0.2, 4.85, 0.05), { p: [0, 7.98, 0], c: C.ironDk });
    P.add('paint', G.box(4.3, 0.16, 4.4, 0.04), { p: [0, 8.08, 0], c: C.stoneDk });
    P.add('metal', G.box(4.6, 0.22, 4.7, 0.06), { p: [0, 4.38, 0], c: C.ironDk });
    // masonry courses (raised bands) on the walls
    for (const y of [5.3, 6.1, 6.9, 7.6]) {
      const k = (y - 4.5) / 3.5, w = lerp(4.95, 4.5, k) + 0.04, d = lerp(5.05, 4.6, k) + 0.04;
      P.add('paint', G.box(w, 0.06, d, 0.02), { p: [0, y, 0], c: C.stoneDk });
    }
    // corner bastion towers
    for (const L of LEGS) {
      const top = L.front ? 8.6 : 8.75;
      P.add('paint', towerLathe(top), { p: [L.x, 0, L.z], c: C.stoneLt });
      for (const y of [5.2, 7.05]) P.add('metal', G.torus(1.06, 0.07, 6, 28), { p: [L.x, y, L.z], r: [Math.PI / 2, 0, 0], c: C.iron });
      P.add('metal', G.bolts(1.1, 16, 0.04, 0.05), { p: [L.x, 5.2, L.z], r: [0, 0, 0], c: C.bare, s: [1, 1, 1] });
      // arrow slits facing outward
      const ox = Math.sign(L.x), oz = Math.sign(L.z);
      for (const [a, y] of [[0.0, 6.2], [0.6, 7.4], [-0.6, 7.4]]) {
        const ang = Math.atan2(ox, oz) + a;
        P.add('metal', G.box(0.16, 0.55, 0.1, 0.02), { p: [L.x + Math.sin(ang) * 1.03, y, L.z + Math.cos(ang) * 1.03], r: [0, ang, 0], c: C.slot });
      }
      if (!L.front) {
        // crenellated rear tower tops
        for (let i = 0; i < 8; i++) {
          const a = (i / 8) * TAU;
          P.add('paint', G.box(0.42, 0.5, 0.3, 0.04), { p: [L.x + Math.sin(a) * 0.98, top + 0.25, L.z + Math.cos(a) * 0.98], r: [0, a, 0], c: C.stoneLt });
        }
        P.add('paint', G.cyl(0.92, 0.92, 0.12, 20), { p: [L.x, top + 0.02, L.z], c: C.stoneDk });
      } else {
        P.add('metal', G.cyl(0.98, 0.98, 0.16, 24), { p: [L.x, top + 0.06, L.z], c: C.ironDk });
        P.add('metal', G.bolts(0.9, 14, 0.035, 0.05), { p: [L.x, top + 0.15, L.z], c: C.bare });
      }
      // hip cover skirts under the towers
      P.add('metal', G.cyl(1.0, 0.85, 0.35, 20, true), { p: [L.x, 4.12, L.z], c: C.ironDk });
    }
    // front + rear parapets and merlons (side walls = breakable bones)
    for (const zs of [1, -1]) {
      P.add('paint', G.box(2.6, 0.5, 0.32, 0.04), { p: [0, 8.35, zs * 2.2], c: C.stoneLt });
      for (let i = 0; i < 4; i++) P.add('paint', G.box(0.42, 0.45, 0.34, 0.04), { p: [-1.05 + i * 0.7, 8.8, zs * 2.2], c: C.stoneLt });
    }
    // gatehouse: projecting block with machicolations, optic visor, portcullis, siege-gun port
    P.add('paint', G.box(2.7, 3.1, 0.9, 0.08), { p: [0, 6.25, 2.72], c: C.stoneLt });
    P.add('paint', G.box(2.9, 0.22, 1.1, 0.05), { p: [0, 7.9, 2.8], c: C.stoneDk });
    for (let i = 0; i < 4; i++) P.add('paint', G.box(0.46, 0.42, 0.36, 0.04), { p: [-1.05 + i * 0.7, 8.22, 3.15], c: C.stoneLt });
    for (let i = 0; i < 6; i++) P.add('paint', G.taper(0.22, 0.1, 0.3, 0.3, 0.12), { p: [-1.1 + i * 0.44, 7.65, 3.22], c: C.stoneDk, flat: true });
    P.add('metal', G.box(1.9, 0.34, 0.2, 0.05), { p: [0, 7.15, 3.2], c: C.black });
    P.add('metal', G.box(2.0, 0.06, 0.26, 0.02), { p: [0, 7.34, 3.2], c: C.brass });
    P.add('metal', G.cyl(0.95, 0.95, 0.3, 24), { p: [0, 6.15, 3.12], r: [Math.PI / 2, 0, 0], c: C.ironDk });
    P.add('metal', G.torus(0.95, 0.07, 6, 28), { p: [0, 6.15, 3.28], c: C.iron });
    for (let i = 0; i < 7; i++) P.add('metal', G.cyl(0.04, 0.04, 0.75, 6), { p: [-0.72 + i * 0.24, 5.0, 3.2], c: C.iron });
    P.add('metal', G.box(1.8, 0.08, 0.08, 0.02), { p: [0, 5.3, 3.22], c: C.iron });
    P.add('hazard', G.box(2.72, 0.2, 0.06, 0.01), { p: [0, 4.72, 3.19], c: 0xffffff, uvMul: [8, 1] });
    P.add('metal', G.box(2.75, 0.18, 0.96, 0.04), { p: [0, 4.6, 2.72], c: C.iron });
    // side-wall vent recesses (glow behind the side plates) + brackets
    for (const s of [1, -1]) {
      P.add('metal', G.box(0.1, 1.9, 2.9, 0.03), { p: [s * 2.36, 6.3, 0], r: [0, 0, s * 0.057], c: C.slot });
      for (const z of [-1.55, 1.55]) P.add('metal', G.box(0.22, 0.3, 0.2, 0.03), { p: [s * 2.5, 6.3, z], c: C.iron });
    }
    // rear wall: exhaust louvres + ladder rungs + pipes
    P.add('metal', G.box(2.2, 1.2, 0.12, 0.03), { p: [0, 5.6, -2.5], c: C.slot });
    for (let i = 0; i < 6; i++) P.add('metal', G.box(2.3, 0.06, 0.18, 0.01), { p: [0, 5.1 + i * 0.2, -2.56], r: [0.5, 0, 0], c: C.iron });
    for (const s of [1, -1]) P.add('dark', G.hose([[s * 1.3, 4.6, -2.55], [s * 1.4, 5.6, -2.7], [s * 1.25, 7.0, -2.6], [s * 0.9, 7.9, -2.4]], 0.09, 12), { c: C.black });
    // central keep (houses the mast) with crenellations + glowing windows
    P.add('paint', G.box(2.1, 1.3, 1.7, 0.06), { p: [0, 8.75, -1.45], c: C.stone });
    for (let i = 0; i < 4; i++) for (const zz of [-0.8, 0.8]) P.add('paint', G.box(0.36, 0.38, 0.22, 0.03), { p: [-0.78 + i * 0.52, 9.58, -1.45 + zz], c: C.stoneLt });
    for (const xx of [-0.95, 0.95]) P.add('paint', G.box(0.22, 0.38, 0.36, 0.03), { p: [xx, 9.58, -1.45], c: C.stoneLt });
    P.add('metal', G.box(1.0, 0.12, 1.0, 0.03), { p: [0, 9.42, -1.45], c: C.ironDk });
    // mortar cradle on the deck
    P.add('metal', G.box(2.2, 0.25, 1.3, 0.05), { p: [0, 8.25, 0.5], c: C.iron });
    for (const s of [1, -1]) P.add('metal', G.box(0.16, 0.55, 0.5, 0.03), { p: [s * 1.12, 8.45, 0.5], c: C.ironDk });
    // belly: reactor mount ring, hoses, hanger brackets
    P.add('metal', G.torus(1.15, 0.12, 8, 28), { p: [0, 4.3, 0.1], r: [Math.PI / 2, 0, 0], c: C.iron });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.785; P.add('metal', G.box(0.2, 0.5, 0.2, 0.03), { p: [Math.cos(a) * 1.3, 4.2, 0.1 + Math.sin(a) * 1.3], c: C.ironDk }); }
    for (const s of [1, -1]) P.add('dark', G.hose([[s * 0.9, 4.3, -1.3], [s * 1.6, 4.0, -1.8], [s * 2.0, 4.3, -2.2]], 0.1, 10), { c: C.black });
    // hanging banners on the front towers
    for (const s of [1, -1]) {
      P.add('paint', G.plate(0.8, 1.9, 0.03, 0.12, 0.01), { p: [s * 2.35 + s * 0.35, 6.55, 2.45 + 1.07], r: [0, s * 0.33, 0], c: C.banner });
      P.add('metal', G.cyl(0.03, 0.03, 1.0, 6), { p: [s * 2.35 + s * 0.35, 7.52, 2.45 + 1.08], r: [0, s * 0.33, Math.PI / 2], c: C.brass });
    }
    P.decal(5, 0.62, 0.62, { p: [2.35 + 0.35 + 0.012, 6.8, 2.45 + 1.075], r: [0, 0.33, 0] });
    P.decal(5, 0.62, 0.62, { p: [-2.35 - 0.35 - 0.012, 6.8, 2.45 + 1.075], r: [0, -0.33, 0] });
    P.decal(3, 0.7, 0.7, { p: [1.6, 4.55, 2.64], r: [0, 0, 0] });
    P.decal(11, 0.9, 0.9, { p: [0, 6.4, -2.53], r: [0, Math.PI, 0], s: [1, 1, 1] });
    P.decal(8, 0.7, 0.7, { p: [2.35 + 0.74, 6.6, -2.45 - 0.74], r: [0, Math.PI * 0.75, 0] });
    P.build(hull);
    const R = new Parts(1);
    R.add('g_red', G.box(1.6, 0.08, 0.04, 0.01), { p: [0, 7.15, 3.31] });
    for (const x of [-0.55, 0.55]) R.add('g_red', G.cyl(0.11, 0.11, 0.03, 14), { p: [x, 7.15, 3.32], r: [Math.PI / 2, 0, 0] });
    for (const s of [1, -1]) R.add('g_red', G.box(0.08, 0.32, 0.04, 0.01), { p: [s * 2.35, 6.2, 2.45 + 1.06] });
    R.build(hull);
    const O = new Parts(1);
    for (const s of [1, -1]) for (let i = 0; i < 6; i++) O.add('g_orange', G.box(0.05, 1.6, 0.16, 0.01), { p: [s * 2.42, 6.3, -1.25 + i * 0.5], r: [0, 0, s * 0.057] });
    O.add('g_orange', G.box(2.1, 1.1, 0.04, 0.01), { p: [0, 5.6, -2.47] });
    for (const x of [-0.6, 0, 0.6]) O.add('g_orange', G.box(0.14, 0.3, 0.04, 0.01), { p: [x, 8.85, -0.58] });
    O.build(hull);
  }
  bone('eye', hull, [0, 7.15, 3.35]);
  // ---- breakable side battlements (phase 2) — origin at the piece centre
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const b = bone('battle' + n, hull, [s * 2.18, 8.4, 0]);
    const P = new Parts(0.35);
    P.add('paint', G.box(0.32, 0.5, 3.0, 0.04), { c: C.stoneLt });
    for (let i = 0; i < 4; i++) P.add('paint', G.box(0.34, 0.45, 0.42, 0.04), { p: [0, 0.45, -1.05 + i * 0.7], c: C.stoneLt });
    for (let i = 0; i < 3; i++) P.add('paint', G.box(0.06, 0.12, 0.25, 0.01), { p: [s * 0.18, -0.12, -0.7 + i * 0.7], c: C.ironDk });
    P.build(b);
  }
  // ---- breakable side wall plates (phase 2)
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const b = bone('side' + n, hull, [s * 2.5, 6.3, 0]);
    b.rotation.z = s * 0.057;
    const P = new Parts(0.35);
    P.add('paint', G.plate(3.25, 2.25, 0.22, 0.3), { r: [0, Math.PI / 2, 0], c: C.stoneDk });
    P.add('paint', G.plate(2.7, 1.7, 0.08, 0.22), { p: [s * 0.13, 0, 0], r: [0, Math.PI / 2, 0], c: C.stone });
    for (const y of [-0.75, 0.75]) P.add('paint', G.box(0.1, 0.16, 3.3, 0.03), { p: [s * 0.14, y, 0], c: C.ironDk });
    for (const z of [-1.35, -0.45, 0.45, 1.35]) for (const y of [-0.75, 0.75]) P.add('paint', G.cyl(0.05, 0.05, 0.08, 8), { p: [s * 0.2, y, z], r: [0, 0, Math.PI / 2], c: C.bare });
    P.add('paint', G.box(0.06, 0.5, 0.5, 0.02), { p: [s * 0.18, 0, 0], c: C.rust });
    P.build(b);
  }
  // ---- belly armour (phase 1): louvered halves around the reactor, origin at their centre
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const b = bone('belly' + n, hull, [s * 0.78, 3.62, 0.1]);
    const P = new Parts(0.35);
    for (const zs of [1, -1]) for (let k = 0; k < 3; k++) P.add('paint', G.box(1.5, 0.3, 0.12, 0.03), { p: [0, 0.42 - k * 0.38, zs * 1.32], r: [zs * -0.35, 0, 0], c: k === 1 ? C.stoneDk : C.stone });
    for (let k = 0; k < 3; k++) P.add('paint', G.box(0.12, 0.3, 2.6, 0.03), { p: [s * 0.76, 0.42 - k * 0.38, 0], r: [0, 0, s * 0.35], c: C.stone });
    P.add('paint', G.box(1.5, 0.14, 1.1, 0.03), { p: [0, -0.62, 0.68], c: C.stoneDk });
    P.add('paint', G.box(1.5, 0.14, 1.1, 0.03), { p: [0, -0.62, -0.68], c: C.stoneDk });
    for (const zs of [1, -1]) P.add('paint', G.box(0.1, 1.3, 0.1, 0.02), { p: [s * 0.76, 0, zs * 1.32], c: C.ironDk });
    P.add('paint', G.box(1.52, 0.08, 0.08, 0.02), { p: [0, 0.65, 1.34], c: C.ironDk });
    P.add('paint', G.box(0.5, 0.06, 0.4, 0.01), { p: [0, -0.7, 0.68], c: C.rust });
    P.build(b);
  }
  // ---- reactor (weak spot)
  const rx = bone('reactor', hull, [0, 3.6, 0.1]);
  {
    const P = new Parts(0.4);
    P.add('metal', G.cyl(0.35, 0.5, 0.75, 16), { p: [0, 0.8, 0], c: C.ironDk });
    for (const y of [0.42, -0.42]) P.add('metal', G.torus(0.92, 0.08, 8, 28), { p: [0, y, 0], r: [Math.PI / 2, 0, 0], c: C.brass });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; P.add('metal', G.box(0.1, 0.95, 0.12, 0.02), { p: [Math.cos(a) * 0.92, 0, Math.sin(a) * 0.92], r: [0, -a, 0], c: C.iron }); }
    P.add('metal', G.cyl(0.25, 0.4, 0.4, 14), { p: [0, -0.85, 0], c: C.ironDk });
    P.add('metal', G.cone(0.2, 0.3, 10), { p: [0, -1.18, 0], r: [Math.PI, 0, 0], c: C.iron });
    P.build(rx);
    const E = new Parts(1);
    E.add('g_hot', G.sphere(0.8, 20, 14), {});
    E.add('g_hot', G.cyl(0.18, 0.18, 1.6, 10), {});
    E.build(rx);
  }
  // ---- turrets (front towers)
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const tu = bone('tur' + n, hull, [s * 2.35, 8.75, 2.45]);
    const P = new Parts(0.4);
    P.add('metal', G.cyl(0.9, 0.95, 0.22, 24), { p: [0, 0.1, 0], c: C.iron });
    P.add('paint', G.lathe([[0.001, 0.2], [0.9, 0.2], [0.92, 0.5], [0.78, 0.82], [0.45, 0.98], [0.001, 1.0]], 22), { c: C.stoneLt });
    P.add('paint', G.box(1.0, 0.62, 0.55, 0.08), { p: [0, 0.55, 0.62], c: C.stone });
    P.add('metal', G.box(0.4, 0.3, 0.5, 0.05), { p: [-s * 0.55, 0.9, -0.2], c: C.ironDk });
    P.add('metal', G.cyl(0.02, 0.02, 0.9, 5), { p: [-s * 0.55, 1.45, -0.3], c: C.bare });
    P.add('metal', G.torus(0.8, 0.04, 6, 24), { p: [0, 0.52, 0], r: [Math.PI / 2, 0, 0], c: C.brass });
    P.add('metal', G.bolts(0.82, 12, 0.03, 0.04), { p: [0, 0.23, 0], c: C.bare });
    P.build(tu);
    const gn = bone('gun' + n, tu, [0, 0.55, 0.75]);
    const Q = new Parts(0.5);
    Q.add('metal', G.box(0.62, 0.5, 0.5, 0.08), { c: C.ironDk });
    Q.add('metal', G.cyl(0.24, 0.26, 0.6, 16), { p: [0, 0, 0.5], r: [Math.PI / 2, 0, 0], c: C.iron });
    Q.add('metal', G.cyl(0.15, 0.17, 1.7, 16), { p: [0, 0, 1.45], r: [Math.PI / 2, 0, 0], c: C.iron });
    for (const z of [1.0, 1.6]) Q.add('metal', G.cyl(0.2, 0.2, 0.1, 14), { p: [0, 0, z], r: [Math.PI / 2, 0, 0], c: C.ironDk });
    Q.add('metal', G.box(0.5, 0.22, 0.34, 0.04), { p: [0, 0, 2.35], c: C.ironDk });
    Q.add('metal', G.cyl(0.11, 0.11, 0.36, 10, true), { p: [0, 0, 2.38], r: [Math.PI / 2, 0, 0], c: C.black });
    Q.build(gn);
    bone('tip' + n, gn, [0, 0, 2.6]);
  }
  // ---- siege cannon in the gatehouse
  const sg = bone('siege', hull, [0, 6.15, 3.2]);
  {
    const P = new Parts(0.45);
    P.add('metal', G.sphere(0.78, 20, 14), { c: C.ironDk });
    P.add('metal', G.cyl(0.46, 0.5, 2.6, 22), { p: [0, 0, 1.7], r: [Math.PI / 2, 0, 0], c: C.iron });
    for (const z of [0.85, 1.6, 2.35]) P.add('metal', G.cyl(0.56, 0.56, 0.16, 22), { p: [0, 0, z], r: [Math.PI / 2, 0, 0], c: C.ironDk });
    P.add('metal', G.lathe([[0.42, 0], [0.62, 0.1], [0.66, 0.5], [0.55, 0.62], [0.36, 0.6], [0.34, 0.1]], 22), { p: [0, 0, 2.95], r: [Math.PI / 2, 0, 0], c: C.iron });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; P.add('metal', G.box(0.08, 0.08, 1.9, 0.02), { p: [Math.cos(a) * 0.5, Math.sin(a) * 0.5, 1.7], c: C.brass }); }
    P.add('paint', G.box(0.22, 1.1, 1.2, 0.05), { p: [0.72, 0, 0.1], c: C.stoneDk });
    P.add('paint', G.box(0.22, 1.1, 1.2, 0.05), { p: [-0.72, 0, 0.1], c: C.stoneDk });
    P.add('hazard', G.cyl(0.67, 0.67, 0.12, 22), { p: [0, 0, 3.3], r: [Math.PI / 2, 0, 0], c: 0xffffff, uvMul: [6, 1] });
    P.build(sg);
    const E = new Parts(1);
    E.add('g_white', G.cyl(0.33, 0.33, 0.04, 18), { p: [0, 0, 3.5], r: [Math.PI / 2, 0, 0] });
    for (const z of [1.25, 1.98]) E.add('g_white', G.torus(0.48, 0.035, 6, 22), { p: [0, 0, z] });
    E.build(sg);
  }
  bone('siegeMz', sg, [0, 0, 3.6]);
  // ---- mortar battery (elevates from stowed-back to upright)
  const mo = bone('mortars', hull, [0, 8.5, 0.5]);
  {
    const P = new Parts(0.5);
    P.add('metal', G.cyl(0.12, 0.12, 2.1, 10), { r: [0, 0, Math.PI / 2], c: C.bare });
    P.add('metal', G.box(1.95, 0.22, 1.05, 0.05), { p: [0, 0.12, 0], c: C.ironDk });
    for (const [x, z] of MORTAR_TUBES) {
      P.add('metal', G.cyl(0.21, 0.24, 1.0, 14), { p: [x, 0.7, z], c: C.iron });
      P.add('metal', G.lathe([[0.17, 0], [0.26, 0.04], [0.27, 0.16], [0.2, 0.18]], 14), { p: [x, 1.18, z], c: C.ironDk });
      P.add('metal', G.torus(0.24, 0.03, 6, 14), { p: [x, 0.5, z], r: [Math.PI / 2, 0, 0], c: C.brass });
    }
    P.build(mo);
    const E = new Parts(1);
    for (const [x, z] of MORTAR_TUBES) { E.add('g_amber', G.cyl(0.16, 0.16, 0.02, 12), { p: [x, 1.3, z] }); E.add('g_amber', G.torus(0.235, 0.022, 5, 14), { p: [x, 0.85, z], r: [Math.PI / 2, 0, 0] }); }
    E.build(mo);
  }
  bone('mortarMz', mo, [0, 1.4, 0.3]);
  // ---- shield mast (telescopes out of the keep)
  const ms = bone('mast', hull, [0, MAST_Y, -1.45]);
  {
    const P = new Parts(0.5);
    for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; P.add('metal', G.cyl(0.04, 0.05, 1.9, 6), { p: [Math.cos(a) * 0.22, 0.95, Math.sin(a) * 0.22], c: C.bare }); }
    for (const y of [0.3, 0.9, 1.5]) P.add('metal', G.torus(0.22, 0.03, 5, 12), { p: [0, y, 0], r: [Math.PI / 2, 0, 0], c: C.iron });
    P.add('metal', G.cyl(0.08, 0.08, 0.6, 8), { p: [0, 2.1, 0], c: C.iron });
    P.add('metal', G.cyl(0.45, 0.2, 0.12, 16), { p: [0, 1.95, 0], c: C.ironDk });
    P.add('metal', G.cyl(0.015, 0.015, 0.9, 4), { p: [0.3, 2.3, 0], r: [0, 0, 0.3], c: C.bare });
    P.build(ms);
    const E = new Parts(1);
    E.add('g_blue', G.sphere(0.13, 12, 8), { p: [0, 2.45, 0] });
    for (const y of [1.2, 1.75]) E.add('g_blue', G.torus(0.3, 0.03, 5, 16), { p: [0, y, 0], r: [Math.PI / 2, 0, 0] });
    E.add('g_blue', G.torus(0.42, 0.025, 5, 18), { p: [0, 2.03, 0], r: [Math.PI / 2, 0, 0] });
    E.build(ms);
  }
  // ---- legs: thigh (paint) / shin (metal) / foot (metal)
  for (const L of LEGS) {
    const kz = L.kf ? 1 : -1;
    const th = bone('th' + L.n, hull, [L.x, HIP_Y, L.z]);
    {
      const P = new Parts(0.4);
      P.add('paint', G.sphere(0.72, 18, 12), { c: C.iron });
      P.add('paint', G.taper(1.05, 1.25, L1 - 0.5, 1.0, 1.3), { p: [0, -L1 / 2 + 0.05, 0], c: C.stoneDk, flat: true });
      P.add('paint', G.plate(1.1, 1.3, 0.14, 0.18), { p: [Math.sign(L.x) * 0.66, -1.05, 0], r: [0, Math.PI / 2, 0], c: C.stone });
      P.add('paint', G.plate(0.9, 1.1, 0.12, 0.16), { p: [0, -1.05, -kz * 0.62], c: C.stone });
      for (const y of [-0.55, -1.6]) P.add('paint', G.box(1.32, 0.1, 1.38, 0.03), { p: [0, y, 0], c: C.ironDk });
      P.add('paint', G.box(0.36, 0.5, 0.3, 0.04), { p: [0, -0.55, kz * 0.62], c: C.ironDk });
      P.build(th);
    }
    const sn = bone('sn' + L.n, th, [0, -L1, 0]);
    {
      const P = new Parts(0.4);
      P.add('metal', G.cyl(0.62, 0.62, 1.45, 20), { r: [0, 0, Math.PI / 2], c: C.ironDk });
      for (const s of [1, -1]) { P.add('metal', G.cyl(0.66, 0.66, 0.12, 20), { p: [s * 0.74, 0, 0], r: [0, 0, Math.PI / 2], c: C.iron }); P.add('metal', G.bolts(0.5, 8, 0.04, 0.05), { p: [s * 0.81, 0, 0], r: [0, 0, Math.PI / 2], c: C.bare }); }
      P.add('metal', G.lathe([[0.001, -0.2], [0.58, -0.2], [0.62, -0.6], [0.66, -1.6], [0.82, -2.15], [0.82, -L2 + 0.05], [0.001, -L2 + 0.05]], 20), { c: C.stoneM });
      for (const y of [-0.75, -1.4, -2.05]) P.add('metal', G.torus(lerp(0.63, 0.8, (-y - 0.6) / 1.6), 0.05, 6, 22), { p: [0, y, 0], r: [Math.PI / 2, 0, 0], c: C.iron });
      for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.785; P.add('metal', G.plate(0.6, 1.0, 0.08, 0.12), { p: [Math.sin(a) * 0.78, -1.75, Math.cos(a) * 0.78], r: [-0.1 * Math.cos(a), a, 0.1 * Math.sin(a)], c: C.iron }); }
      P.add('dark', G.hose([[0.35, -0.3, -kz * 0.5], [0.55, -0.9, -kz * 0.75], [0.5, -1.6, -kz * 0.72]], 0.07, 8), { c: C.black });
      P.build(sn);
    }
    const ft = bone('ft' + L.n, sn, [0, -L2, 0]);
    {
      const P = new Parts(0.4);
      P.add('metal', G.lathe([[0.001, -ANK], [0.95, -ANK], [1.08, -ANK + 0.12], [1.1, -0.28], [0.95, -0.12], [0.7, 0.05], [0.001, 0.05]], 24), { c: C.ironDk });
      P.add('metal', G.torus(0.95, 0.06, 6, 24), { p: [0, -0.2, 0], r: [Math.PI / 2, 0, 0], c: C.iron });
      for (let i = 0; i < 4; i++) {
        const a = (i - 1.5) * 0.42;
        P.add('metal', G.taper(0.22, 0.36, 0.42, 0.18, 0.4), { p: [Math.sin(a) * 1.02, -0.32, Math.cos(a) * 1.02], r: [0, a, 0], c: C.bare, flat: true });
      }
      P.add('metal', G.bolts(0.75, 12, 0.035, 0.05), { p: [0, 0.04, 0], c: C.bare });
      P.build(ft);
    }
  }
  return root;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _t = new THREE.Vector3(), _m = new THREE.Matrix4(), _one = new THREE.Vector3(1, 1, 1);
const PIVOT = new THREE.Vector3(0, HIP_Y, -2.45);
const PHASE_HOT = [0.55, 1.7, 2.3];

export class CitadelRig extends HeavyRig {
  constructor() {
    super('citadel', buildCitadel);
    const B = this.B;
    this.legs = LEGS.map((L) => ({ ...L, th: B['th' + L.n], sn: B['sn' + L.n], ft: B['ft' + L.n] }));
    // walk: LH, LF, RH, RF — each foot 1/4 cycle apart, 3 feet planted most of the time
    this.gait = new Gait({ stride: 2.0, strideK: 0.4, maxStride: 3.2, duty: 0.76, lift: 0.6, offsets: [0.25, 0.75, 0.0, 0.5] });
    this.pistons = new InstPistons(this.body, this.inst.mats.bySlot.metal,
      this.legs.map((L) => ({ a: L.th, pa: [0, -0.55, (L.kf ? 1 : -1) * 0.72], b: L.sn, pb: [0, -1.0, (L.kf ? 1 : -1) * 0.7] })),
      { key: 'citadel', r: 0.16, len: 1.0, rodLen: 1.05 });
    this.hitboxes = [
      hb(B.reactor, 0, 0, 0, 1.1, 'core'),
      hb(B.hull, 0, 7.15, 3.25, 0.5, 'head'),
      hb(B.hull, 0, 6.2, 2.85, 1.25, 'body'),
      hb(B.hull, 1.2, 5.45, 1.2, 1.75, 'body'), hb(B.hull, -1.2, 5.45, 1.2, 1.75, 'body'),
      hb(B.hull, 1.2, 5.45, -1.2, 1.75, 'body'), hb(B.hull, -1.2, 5.45, -1.2, 1.75, 'body'),
      hb(B.hull, 1.2, 7.25, 1.2, 1.6, 'body'), hb(B.hull, -1.2, 7.25, 1.2, 1.6, 'body'),
      hb(B.hull, 1.2, 7.25, -1.2, 1.6, 'body'), hb(B.hull, -1.2, 7.25, -1.2, 1.6, 'body'),
      hb(B.hull, 0, 8.8, -1.45, 1.1, 'body'), hb(B.hull, 0, 8.7, 0.5, 0.95, 'body'),
      hb(B.turL, 0, 0.55, 0.2, 1.0, 'body'), hb(B.turR, 0, 0.55, 0.2, 1.0, 'body'),
      hb(B.siege, 0, 0, 1.4, 0.65, 'limb'), hb(B.siege, 0, 0, 2.7, 0.62, 'limb'),
    ];
    for (const L of LEGS) this.hitboxes.push(hb(B.hull, L.x, 6.4, L.z, 1.35, 'body'));
    for (const s of [1, -1]) for (const z of [-0.75, 0.75]) this.hitboxes.push(hb(B.hull, s * 2.15, 8.5, z, 0.85, 'body'));
    this.mz0 = new THREE.Object3D(); this.mz0.name = 'mz0'; B.tipL.add(this.mz0);
    this.muzzles = [this.mz0, B.siegeMz, B.mortarMz];
    this.eyes = B.eye;
    this.gunFlash = makeFlash(0xffa040, 0.32, 5); B.tipL.add(this.gunFlash);
    this.siegeFlash = makeFlash(0xffd0a0, 0.9, 5); B.siegeMz.add(this.siegeFlash);
    this.mortarFlash = makeFlash(0xffb060, 0.3, 5); B.mortars.add(this.mortarFlash);
    this.shell = makeShieldShell(0x4aa0ff); this.shell.position.set(0, 5.4, 0.2); this.shell.scale.set(5.4, 5.6, 5.9); this.body.add(this.shell);
    this.debris = new PhaseDebris(this);
    this.phaseNow = 0;
    this.smoke = this.fx('smoke', 40);
    this.sparks = null; this.fire = null; this.embers = null;
    // animation state
    this.jolt = { x: 0, v: 0 }; this.recoil = [{ x: 0, v: 0 }, { x: 0, v: 0 }]; this.siegeKick = { x: 0, v: 0 }; this.mortarKick = { x: 0, v: 0 };
    this.turYaw = 0; this.gunPitch = 0; this.burstT = -1; this.burstK = -1; this.flashT = 1;
    this.rear = 0; this.mort = 0; this.siegeLow = 0; this.charge = 0; this.mastUp = 0; this.shieldK = 0; this.crouch = 0;
    this.slamDone = false; this.siegeFired = false; this.barT = 0; this.barK = -1; this.mflashT = 1; this.sflashT = 1;
    this.lastMove = ''; this.dmgT = 0; this.stag = 0;
    this.deathDuration = 5.6;
  }

  setPhase(i) {
    i = clamp(i | 0, 0, 2);
    while (this.phaseNow < i) { this.phaseNow++; this._breakPhase(this.phaseNow); }
  }

  _breakPhase(p) {
    const B = this.B;
    this.sparks ||= this.fx('spark', 160);
    this.embers ||= this.fx('ember', 100);
    if (p === 1) {
      for (const [n, s] of [['L', 1], ['R', -1]]) {
        if (B['belly' + n].parent !== B.hull) continue;
        this.debris.add(B['belly' + n], _v.set(s * 2.2, -0.5, 1.2 + Math.random()), _w.set(1.5, s * 0.8, s * 2.5), 0.55);
      }
      for (let k = 0; k < 2; k++) emitAt(this, this.sparks, B.reactor, 40, { spread: 4, up: 3, life: 0.9, color: [1, 0.7, 0.35] }, 0, 0, 0.8);
      emitAt(this, this.smoke, B.reactor, 10, { spread: 1.5, up: 1, life: 2, color: [0.35, 0.32, 0.3], jitter: 1.2 }, 0, 0, 0);
    }
    if (p === 2) {
      this.fire ||= this.fx('fire', 70);
      for (const [n, s] of [['L', 1], ['R', -1]]) {
        if (B['battle' + n].parent === B.hull) this.debris.add(B['battle' + n], _v.set(s * 3.5, 4, 0.8 * s), _w.set(s * 2, 0.5, s * 3), 0.4);
        if (B['side' + n].parent === B.hull) this.debris.add(B['side' + n], _v.set(s * 2.4, 0.5, 0.4), _w.set(0.3, 0.2, s * 2.2), 0.3);
        emitAt(this, this.sparks, B.hull, 50, { spread: 5, up: 4, life: 1.0, color: [1, 0.75, 0.4] }, s * 2.4, 6.3, 0);
        emitAt(this, this.embers, B.hull, 30, { spread: 3, up: 4, life: 1.2 }, s * 2.2, 8.4, 0);
      }
    }
  }

  onAttack() { this.burstT = 0; this.burstK = -1; }

  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    const mv = a.move || '', st = a.moveStage || '', mt = clamp(a.moveT ?? 0, 0, 1);
    if (mv !== this.lastMove) { if (mv === 'stagger') this._staggerBurst(); this.lastMove = mv; }
    // ---- move envelopes
    let rearT = 0, slam = 0;
    if (mv === 'ring') {
      if (st === 'tele') rearT = smooth(mt) * (1 + Math.sin(t * 30) * 0.01 * mt);
      else if (st === 'act') {
        rearT = mt < 0.14 ? 1 - easeIn(mt / 0.14) : 0;
        if (mt >= 0.14 && !this.slamDone) { this.slamDone = true; this._slam(); }
        slam = mt >= 0.14 ? Math.max(0, 1 - (mt - 0.14) / 0.5) : 0;
      }
    }
    if (!(mv === 'ring' && st === 'act')) this.slamDone = false;
    this.rear = mv === 'ring' ? rearT : damp(this.rear, 0, 4, dt);
    const mortT = mv === 'barrage' ? (st === 'tele' ? smooth(mt * 1.25) : 1) : 0;
    this.mort = damp(this.mort, mortT, mortT > this.mort ? 5 : 1.5, dt);
    const siegeT = mv === 'siege' ? (st === 'tele' ? smooth(mt * 1.5) : 1) : 0;
    this.siegeLow = damp(this.siegeLow, siegeT, siegeT > this.siegeLow ? 4 : 1.2, dt);
    const chT = mv === 'siege' ? (st === 'tele' ? mt : st === 'act' ? Math.max(0, 0.4 - mt) : 0) : (a.state === 'windup' ? this.windP * 0.25 : 0);
    this.charge = damp(this.charge, chT, 8, dt);
    if (mv === 'siege' && st === 'act' && !this.siegeFired) { this.siegeFired = true; this._fireSiege(); }
    if (!(mv === 'siege' && st === 'act')) this.siegeFired = false;
    const mastT = mv === 'shieldgen' ? (st === 'tele' ? smooth(mt) : 1) : a.shielded ? 0.4 : 0;
    this.mastUp = damp(this.mastUp, mastT, 2.5, dt);
    this.shieldK = damp(this.shieldK, a.shielded ? 1 : 0, 3, dt);
    const crouchT = mv === 'intro' ? 1 - smooth((mt - 0.15) / 0.6) : 0;
    this.crouch = mv === 'intro' ? crouchT : damp(this.crouch, 0, 3, dt);
    this.stag = mv === 'stagger' ? bump(mt, 0, 1) : damp(this.stag, 0, 5, dt);
    const fl = this.flinchAmt(), stun = a.stunned ? 1 : 0;
    const locked = mv === 'ring' || mv === 'siege' || mv === 'intro' || mv === 'stagger' || a.state === 'dead';
    const v = !locked && (a.moving || a.state === 'walk') ? a.speed || 0 : 0;
    g.update(dt, v);
    for (let i = 0; i < 4; i++) if (g.feet[i].landed) { this.onStep?.(i & 1, true); this.jolt.v -= 1.3 * g.w; this._dust(this.legs[i], 3); }
    spring(this.jolt, 0, 40, 7, dt);
    // ---- hull pose (pivot at the hind hips)
    const w = g.w, ph = g.p * TAU;
    const bob = 0.1 * w * (0.5 + 0.5 * Math.cos(4 * ph));
    const swayX = 0.14 * w * Math.sin(ph);
    const roll = -0.025 * w * Math.sin(ph) + fl * 0.03 * this.flinchDir.x + (stun ? noise1(t * 9) * 0.02 : 0) + this.stag * 0.05 * Math.sin(t * 23);
    const pitch = -0.27 * this.rear + slam * 0.05 * Math.sin(slam * 12) + this.jolt.x * 0.02 + this.siegeLow * 0.045 + this.crouch * 0.06
      - this.siegeKick.x * 0.02 - fl * 0.025 * this.flinchDir.z - this.stag * 0.06 + Math.sin(t * 0.9) * 0.006 + 0.012 * w * Math.sin(2 * ph);
    const yOff = -bob - this.crouch * 1.5 + this.jolt.x * 0.12 - this.siegeLow * 0.3 - this.rear * 0.1 + Math.sin(t * 1.3) * 0.02;
    pivotPose(B.hull, pitch, roll, PIVOT, swayX, yOff, -this.siegeKick.x * 0.06);
    // ---- legs: IK toward ground targets (root space) converted into hull space
    _m.compose(B.hull.position, B.hull.quaternion, _one).invert();
    for (let i = 0; i < 4; i++) {
      const L = this.legs[i], f = g.feet[i];
      let fy = ANK + f.y, fz = L.z + f.z * (L.front ? 1 : 1);
      if (L.front) { fy += this.rear * 2.1; fz += this.rear * 0.7; }
      _t.set(L.x, fy, fz).applyMatrix4(_m);
      const r = ik2(L1, L2, _t.z - L.z, _t.y - HIP_Y, L.kf);
      L.th.rotation.x = -r.a1;
      L.sn.rotation.x = -(r.a2 - r.a1);
      L.ft.rotation.x = r.a2 - pitch - (f.planted ? 0 : Math.sin(f.swing * Math.PI) * 0.25) - (L.front ? this.rear * 0.45 : 0);
      L.ft.rotation.z = -roll;
    }
    // ---- turrets + main battery burst (muzzles[0] alternates barrels)
    const aimY = clamp(a.aimYaw || 0, -1.4, 1.4);
    const scan = mv === '' && a.state !== 'windup' && a.state !== 'attack' ? Math.sin(t * 0.4) * 0.3 : 0;
    this.turYaw = damp(this.turYaw, aimY + scan, 2, dt);
    this.gunPitch = damp(this.gunPitch, clamp(-(a.aimPitch || 0), -0.35, 0.25), 3, dt);
    if (this.burstT >= 0) {
      this.burstT += dt;
      const k = Math.floor(this.burstT / 0.18);
      if (k !== this.burstK && k < 4) {
        this.burstK = k; const side = k & 1, tip = side ? B.tipR : B.tipL;
        tip.add(this.mz0); tip.add(this.gunFlash); this.flashT = 0;
        this.recoil[side].v -= 10;
        emitAt(this, this.smoke, tip, 2, { spread: 0.5, up: 0.4, life: 1.2, color: [0.4, 0.38, 0.34], jitter: 0.2 });
      }
      if (this.burstT > 0.9) this.burstT = -1;
    }
    for (let s = 0; s < 2; s++) {
      spring(this.recoil[s], 0, 80, 10, dt);
      const n = s ? 'R' : 'L';
      B['tur' + n].rotation.y = this.turYaw * (s ? 1 : 1) + (s ? -0.04 : 0.04) * Math.sin(t * 0.6 + s);
      B['gun' + n].rotation.x = this.gunPitch + this.recoil[s].x * 0.015 - (a.state === 'windup' ? this.windP * 0.04 : 0);
      B['gun' + n].position.z = 0.75 + this.recoil[s].x * 0.035;
    }
    this.flashT += dt;
    this.gunFlash.visible = this.flashT < 0.07; if (this.gunFlash.visible) this.gunFlash.scale.setScalar(1 + Math.random() * 0.5);
    // ---- siege cannon
    spring(this.siegeKick, 0, 30, 6, dt);
    B.siege.rotation.x = lerp(-0.1, 0.2, this.siegeLow) - this.siegeKick.x * 0.03 + (this.charge > 0.5 ? noise1(t * 40) * 0.004 * this.charge : 0);
    B.siege.position.z = 3.2 + this.siegeKick.x * 0.08;
    this.sflashT += dt;
    this.siegeFlash.visible = this.sflashT < 0.14 || (this.charge > 0.7 && Math.random() < 0.3);
    if (this.siegeFlash.visible) this.siegeFlash.scale.setScalar(this.sflashT < 0.14 ? 1.4 + (1 - this.sflashT / 0.14) : 0.25 + this.charge * 0.3);
    if (this.charge > 0.3 && Math.random() < dt * 30 * this.charge) emitAt(this, this.sparksOrEmbers(), B.siegeMz, 1, { spread: 0.8, up: 0.5, life: 0.4, color: [1, 0.85, 0.6], jitter: 0.6 });
    // ---- mortars: elevate, then ripple-fire during the act
    spring(this.mortarKick, 0, 60, 8, dt);
    B.mortars.rotation.x = lerp(MORTAR_REST, MORTAR_UP, this.mort) + this.mortarKick.x * 0.01;
    if (mv === 'barrage' && st === 'act') {
      this.barT += dt;
      const k = Math.floor(this.barT / 0.3);
      if (k !== this.barK) {
        this.barK = k; const T = MORTAR_TUBES[(k * 4) % 6];
        B.mortarMz.position.set(T[0], 1.4, T[1]); this.mortarFlash.position.set(T[0], 1.45, T[1]); this.mflashT = 0; this.mortarKick.v -= 6;
        emitAt(this, this.smoke, B.mortarMz, 3, { spread: 0.6, up: 2, life: 1.4, color: [0.42, 0.4, 0.36], jitter: 0.3 });
      }
    } else { this.barT = 0; this.barK = -1; }
    this.mflashT += dt;
    this.mortarFlash.visible = this.mflashT < 0.08; if (this.mortarFlash.visible) this.mortarFlash.scale.setScalar(1.2 + Math.random() * 0.6);
    // ---- mast + shield
    B.mast.position.y = MAST_Y + this.mastUp * 2.1;
    B.mast.rotation.y += dt * (0.3 + this.mastUp * 3);
    this.shell.visible = this.shieldK > 0.01;
    if (this.shell.visible) {
      const u = this.shell.material.uniforms;
      u.uTime.value = t; u.uOpacity.value = this.shieldK * (0.55 + 0.1 * Math.sin(t * 5.3) + 0.05 * Math.sin(t * 17)) ;
      u.uHit.value = Math.max(u.uHit.value - dt * 3, (a.hitFlash || 0) * 0.8);
      this.shell.rotation.y = t * 0.05;
    }
    // ---- reactor + glows
    const ph01 = this.phaseNow;
    B.reactor.rotation.y += dt * (0.5 + ph01 * 0.7);
    const hot = PHASE_HOT[ph01] * (1 + 0.18 * Math.sin(t * (2.2 + ph01)) + (ph01 === 2 ? noise1(t * 7) * 0.15 : 0)) + fl * 0.6 + this.stag;
    this.inst.setGlow(hot, 'g_hot');
    this.inst.setGlow(stun ? Math.random() * 1.4 : mv === 'intro' ? (mt > 0.35 ? (mt < 0.5 && Math.random() < 0.5 ? 0.1 : 1) : 0.05) : 1, 'g_red');
    this.inst.setGlow((0.7 + ph01 * 0.45 + this.charge * 0.6) * (ph01 === 2 ? 0.85 + Math.random() * 0.3 : 1 + 0.08 * Math.sin(t * 3)), 'g_orange');
    this.inst.setGlow(0.15 + this.mort * 1.5 + (mv === 'barrage' && st === 'act' ? Math.sin(t * 20) * 0.2 : 0), 'g_amber');
    this.inst.setGlow(0.2 + this.charge * 2.6 + (this.sflashT < 0.3 ? 2 * (1 - this.sflashT / 0.3) : 0), 'g_white');
    this.inst.setGlow(0.25 + this.mastUp * 1.4 + this.shieldK * 0.4 + (mv === 'shieldgen' && st === 'act' ? 0.6 * (0.5 + 0.5 * Math.sin(t * 9)) : 0), 'g_blue');
    // ---- damage effects
    this._damageFx(dt);
    this.debris.update(dt);
    this.body.updateMatrixWorld(true);
    this.pistons.update();
  }

  sparksOrEmbers() { return (this.embers ||= this.fx('ember', 100)); }

  _dust(L, n) {
    const p = this.localPos(L.ft, _v, 0, -ANK, 0);
    this.smoke.emit(p.x, 0.2, p.z, n, { spread: 1.2, up: 0.4, life: 1.6, color: [0.42, 0.38, 0.32], jitter: 0.8 });
  }

  _slam() {
    this.onStep?.(2, true);
    this.jolt.v -= 5;
    for (let i = 0; i < 2; i++) this._dust(this.legs[i], 8);
    for (let i = 2; i < 4; i++) this._dust(this.legs[i], 3);
  }

  _fireSiege() {
    const B = this.B;
    this.siegeKick.v -= 14; this.jolt.v -= 2; this.sflashT = 0;
    emitAt(this, this.smoke, B.siegeMz, 14, { spread: 1.6, up: 0.8, life: 2.2, color: [0.45, 0.42, 0.38], jitter: 0.6 });
    emitAt(this, this.sparksOrEmbers(), B.siegeMz, 30, { spread: 3, up: 2, life: 0.7, color: [1, 0.75, 0.4] });
  }

  _staggerBurst() {
    this.sparks ||= this.fx('spark', 160);
    this.jolt.v -= 4;
    for (const s of [1, -1]) emitAt(this, this.sparks, this.B.hull, 30, { spread: 4, up: 4, life: 0.9, color: [1, 0.8, 0.45] }, s * 2.3, 7, 1);
  }

  _damageFx(dt) {
    const B = this.B, p = this.phaseNow;
    if (!p) return;
    this.dmgT += dt;
    if (Math.random() < dt * 6 * p) emitAt(this, this.sparks, B.reactor, 2, { spread: 2, up: 1.5, life: 0.6, color: [1, 0.75, 0.4] }, (Math.random() - 0.5) * 1.6, -0.3, (Math.random() - 0.5) * 1.6);
    if (p >= 1 && Math.random() < dt * 2) emitAt(this, this.smoke, B.reactor, 1, { spread: 0.4, up: 1, life: 2.2, color: [0.3, 0.28, 0.27], jitter: 0.6 }, 0, 0.3, 0);
    if (p >= 2) {
      for (const s of [1, -1]) {
        if (Math.random() < dt * 9) emitAt(this, this.fire, B.hull, 1, { spread: 0.4, up: 1.6, life: 0.8, color: [1, 0.45, 0.12], jitter: 0.9 }, s * 2.1, 8.4, (Math.random() - 0.5) * 2.4);
        if (Math.random() < dt * 4) emitAt(this, this.sparks, B.hull, 3, { spread: 2.5, up: 2, life: 0.7, color: [1, 0.7, 0.35] }, s * 2.45, 5.6 + Math.random() * 1.6, (Math.random() - 0.5) * 2.6);
        if (Math.random() < dt * 3) emitAt(this, this.smoke, B.hull, 1, { spread: 0.5, up: 2.2, life: 3, color: [0.18, 0.17, 0.16], jitter: 1 }, s * 2.0, 8.8, 0);
      }
    }
  }

  onDie() {
    this.fire ||= this.fx('fire', 70);
    this.big = this.fx('firebig', 40);
    this.bigSmoke = this.fx('smokebig', 40);
    this.embers ||= this.fx('ember', 100);
    this.sparks ||= this.fx('spark', 160);
    this.stage = 0;
    this.feet0 = this.legs.map((L, i) => L.z + this.gait.feet[i].z);
    this.pitch0 = 0;
    this.gunFlash.visible = this.siegeFlash.visible = this.mortarFlash.visible = false;
    this.shell.visible = false;
  }

  deathUpdate(dt, t) {
    const B = this.B;
    // 0-1.1: reactor overload, shudder; 1.1-2.7: front legs buckle, keep pitches forward and crashes; 2.7+: burning ruin
    const shud = t < 1.4 ? noise1(t * 28) * 0.03 : 0;
    const kneel = easeIn(clamp((t - 1.0) / 1.6, 0, 1));
    const pitch = kneel * 0.32 + shud + (t > 2.6 ? Math.sin(Math.min(1, (t - 2.6) / 0.35) * Math.PI) * 0.03 * Math.exp(-(t - 2.6) * 3) : 0);
    const drop = kneel * 2.0 + (t > 4.4 ? (t - 4.4) * 1.4 : 0);
    const roll = kneel * 0.08 * (this._impulse.x >= 0 ? 1 : -1);
    pivotPose(B.hull, pitch, roll, PIVOT, 0, -drop, kneel * 0.6);
    _m.compose(B.hull.position, B.hull.quaternion, _one).invert();
    for (let i = 0; i < 4; i++) {
      const L = this.legs[i];
      _t.set(L.x * (1 + kneel * 0.12 * L.front), ANK - (t > 4.4 ? (t - 4.4) * 1.4 : 0), this.feet0[i] + (L.front ? -kneel * 0.6 : 0)).applyMatrix4(_m);
      const r = ik2(L1, L2, _t.z - L.z, _t.y - HIP_Y, L.kf);
      L.th.rotation.x = damp(L.th.rotation.x, -r.a1, 20, dt); L.sn.rotation.x = damp(L.sn.rotation.x, -(r.a2 - r.a1), 20, dt); L.ft.rotation.x = r.a2 - pitch;
    }
    if (t < 1.4) {
      this.inst.setGlow(2 + Math.random() * 3, 'g_hot');
      if (Math.random() < dt * 25) emitAt(this, this.sparks, B.reactor, 4, { spread: 4, up: 2, life: 0.7, color: [1, 0.8, 0.4] }, 0, 0, 0.6);
    }
    if (this.stage === 0 && t >= 1.3) {
      this.stage = 1; this.onStep?.(4, true);
      emitAt(this, this.embers, B.reactor, 70, { spread: 7, up: 6, life: 1.3 }, 0, 0, 0);
      emitAt(this, this.big, B.reactor, 6, { spread: 1.5, up: 1.5, life: 1.0, color: [1, 0.55, 0.2], jitter: 1.2 }, 0, 0, 0);
      this.wreck.add(B.turL, _v.set(3, 8, 2), _w.set(2, 1, 3), 0.8, { bounce: 0.25 });
      this.wreck.add(B.mortars, _v.set(-1, 7, 1.5), _w.set(3, 1, 1), 0.6, { bounce: 0.25 });
      for (const n of ['L', 'R']) if (B['battle' + n].parent === B.hull) this.wreck.add(B['battle' + n], _v.set(n === 'L' ? 4 : -4, 5, 0), _w.set(1, 1, 3), 0.4);
    }
    if (this.stage === 1 && t >= 2.0) {
      this.stage = 2;
      this.wreck.add(B.turR, _v.set(-3, 6, 2.5), _w.set(1, 2, -3), 0.8, { bounce: 0.25 });
      this.wreck.add(B.mast, _v.set(0.5, 6, -3), _w.set(4, 0, 1), 0.3);
      emitAt(this, this.embers, B.hull, 50, { spread: 6, up: 6, life: 1.2 }, 0, 8.5, 0);
    }
    if (this.stage === 2 && t >= 2.6) {
      this.stage = 3; this.onStep?.(3, true);
      emitAt(this, this.bigSmoke, B.hull, 16, { spread: 5, up: 1, life: 3, color: [0.42, 0.38, 0.32], jitter: 5 }, 0, 4, 1.5);
      emitAt(this, this.embers, B.hull, 60, { spread: 7, up: 5, life: 1.3 }, 0, 6, 2);
    }
    if (t > 1.3 && t < 5.4) {
      if (Math.random() < dt * 18) emitAt(this, this.big, B.hull, 1, { spread: 0.8, up: 1.8, life: 1, color: [1, 0.45, 0.12], jitter: 2.5 }, 0, 8, 0);
      if (Math.random() < dt * 14) emitAt(this, this.fire, B.reactor, 1, { spread: 0.6, up: 1.5, life: 0.8, color: [1, 0.4, 0.1], jitter: 1 }, 0, 0.5, 0);
      if (Math.random() < dt * 9) emitAt(this, this.bigSmoke, B.hull, 1, { spread: 0.8, up: 2.6, life: 3.4, color: [0.15, 0.14, 0.13], jitter: 2 }, 0, 8.5, -0.5);
    }
    if (t >= 1.4) this.inst.setGlow(Math.max(0.1, 3 - (t - 1.4) * 0.7), 'g_hot');
    this.inst.setGlow(t < 1.2 ? (Math.random() < 0.5 ? 0.1 : 1.5) : Math.max(0, 1 - (t - 1.2)), 'g_red');
    for (const s of ['g_orange', 'g_amber', 'g_white', 'g_blue']) this.inst.setGlow(Math.max(0, 1 - t * 0.5), s);
    this.inst.setScorch(clamp((t - 1.2) * 0.3, 0, 0.7));
    if (t > 4.4) for (const it of this.wreck.items) it.obj.position.y -= dt * 1.4;
    this.debris.update(dt);
    this.body.updateMatrixWorld(true);
    this.pistons.update();
    if (t > this.deathDuration) this.deathDone = true;
  }

  dispose() { this.debris.dispose(); super.dispose(); }
}
