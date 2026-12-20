// "Leviathan" (tier-3 boss): ~20 m flying aircraft carrier in naval grey with oxide-red belly armour.
// Faceted armoured hull with a flight deck (runway markings, deck lights), starboard island tower with sensor masts
// and a spinning radar, four big ducted lift-fan nacelles glowing orange underneath, a ventral flak turret
// (muzzles[0]) + a dorsal quad flak turret (muzzles[1]) tracking aimYaw/aimPitch, a strafe bomb rack under the stern,
// and two HANGAR BAYS in the belly whose double doors swing open (a.weakOpen / move 'bays') revealing two glowing
// reactor cores with spinning containment rings (weak part 'core': 4 spheres hanging just below the belly line, so
// shots from below / the side reach them before the hull spheres). The hull is two halves (bow / stern) so the death
// can break it in two.
// Moves: bays (tele: doors crack + warning strobes; act: wide open, reactors flare), summon (launch flash at a bay),
// barrage (turrets elevate, deck strobes), strafe (bomb rack lowers, nose dips), intro (fans spool up, deck lights
// sweep on), stagger. setPhase(1): flank armour plates blown off (fall to the lane) + fires; setPhase(2): listing,
// many fires, flickering lights.
import * as THREE from 'three';
import { G, Parts, bone, hb, clamp, lerp, smooth, damp, noise1, TAU } from '../heavyKit.js';
import { makeFlash } from '../expansion/bosses_common.js';
import { SkyRig, moveStage, loft, hex, onFacet } from './sky_common.js';

const C = { hull: 0x56606a, hullLt: 0x75808a, deck: 0x2e3338, ox: 0x7c3426, oxDk: 0x55241c, steel: 0x4a5058, dark: 0x24282c, bare: 0x9ca2a8, black: 0x121416, white: 0xd8dcd6, fan: 0x3c4249, yellow: 0xd8b030 };
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const SPLIT = -1; // bow / stern break line (z)
const FANS = [[1, 5.9, 'FL'], [-1, 5.9, 'FR'], [1, -5.9, 'RL'], [-1, -5.9, 'RR']];
const UP = [[10.2, hex(1.5, 0.92, 1.35, 0.45, 0.9, 0.0)], [8.0, hex(3.1, 0.92, 3.3, 0.35, 2.6, -0.45)]];
const MID = hex(3.1, 0.92, 3.3, 0.35, 2.6, -0.45);
const FIRE_SPOTS = [[3.3, 0.0, 1.8], [-3.3, 0.0, 3.2], [1.4, 1.0, -7.2], [-2.2, 1.0, 5.0], [2.6, 2.2, -5.2], [-3.2, -0.3, -3.8], [0.6, 1.0, 1.2], [-1.0, -1.4, -6.5]];

/** Build Parts into a hull half: geometry authored in hull space, shifted so the half pivots on the break line. */
function buildHalf(P, half) {
  const n0 = half.children.length;
  P.build(half);
  for (let i = n0; i < half.children.length; i++) half.children[i].geometry.translate(0, 0, -SPLIT);
}
const hz = (p) => [p[0], p[1], p[2] - SPLIT];

function buildLeviathan() {
  const root = new THREE.Group();
  const hull = bone('hull', root, [0, 0, 0]);
  const bow = bone('bow', hull, [0, 0, SPLIT]);
  const stern = bone('stern', hull, [0, 0, SPLIT]);
  // ============================================================ BOW (z > SPLIT)
  {
    const P = new Parts(0.5);
    P.add('paint', loft([...UP, [SPLIT, MID]]), { c: C.hull });
    // prow keel + bay section (keel, outer walls, bulkheads) leaving two open hangar cavities
    P.add('paint', loft([[5.0, hex(2.6, -0.4, 2.45, -1.0, 1.4, -1.6)], [7.6, hex(2.4, -0.4, 2.0, -0.9, 1.0, -1.4)], [9.9, hex(1.1, -0.1, 0.9, -0.25, 0.4, -0.4)]]), { c: C.ox });
    P.add('paint', G.box(1.3, 1.2, 6.0, 0.06), { p: [0, -1.0, 2.0], c: C.ox });
    P.pair('paint', () => G.box(0.32, 1.2, 6.0, 0.06), { p: [2.58, -1.0, 2.0], c: C.ox });
    P.pair('paint', () => onFacet(G.box(0.1, 1.05, 5.8, 0.03), 2.95, -0.45, 2.6, -1.55, 0.5, 0.0, 2.0), { c: C.oxDk });
    P.add('paint', G.box(5.4, 1.2, 0.3, 0.05), { p: [0, -1.0, -0.85], c: C.oxDk });
    P.add('paint', G.box(5.2, 1.2, 0.3, 0.05), { p: [0, -1.0, 4.9], c: C.oxDk });
    // cavity interiors: dark liners, ribs, hazard rims around the openings
    for (const s of [1, -1]) {
      P.add('metal', G.box(1.75, 0.05, 5.6, 0.01), { p: [s * 1.55, -0.47, 2.0], c: C.dark });
      P.add('metal', G.box(0.03, 1.1, 5.6, 0.01), { p: [s * 0.67, -1.0, 2.0], c: C.dark });
      P.add('metal', G.box(0.03, 1.1, 5.6, 0.01), { p: [s * 2.41, -1.0, 2.0], c: C.dark });
      for (let k = 0; k < 6; k++) P.add('metal', G.box(1.7, 0.12, 0.1, 0.02), { p: [s * 1.55, -0.56, -0.4 + k * 0.96], c: C.steel });
      P.add('hazard', G.box(0.06, 0.05, 5.6, 0.01), { p: [s * 0.7, -1.6, 2.0], c: 0xffffff, uvMul: [1, 20] });
      P.add('hazard', G.box(0.06, 0.05, 5.6, 0.01), { p: [s * 2.38, -1.6, 2.0], c: 0xffffff, uvMul: [1, 20] });
      // reactor end caps + conduits
      for (const z of [-0.25, 4.25]) P.add('metal', G.cyl(0.42, 0.42, 0.35, 16), { p: [s * 1.55, -1.02, z], r: [Math.PI / 2, 0, 0], c: C.steel });
      P.add('metal', G.hose([[s * 1.55, -0.6, -0.45], [s * 1.2, -0.55, -0.6], [s * 0.9, -0.6, -0.7]], 0.08, 8), { c: C.dark });
    }
    // flank armour bands + plate frames (plates themselves are breakable bones)
    P.pair('paint', () => onFacet(G.box(0.1, 0.5, 8.6, 0.04), 3.1, 0.92, 3.3, 0.35, 0.5, 0.03, 3.6), { c: C.hullLt });
    for (let k = 0; k < 4; k++) P.pair('metal', () => onFacet(G.box(0.06, 0.82, 0.1, 0.02), 3.3, 0.35, 2.6, -0.45, 0.5, 0.0, 0.6 + k * 1.3), { c: C.dark });
    // flight deck: runway, elevators, catapult tracks, edge hazard, tie-down studs
    P.add('paint', G.box(5.6, 0.04, 9.6, 0.01), { p: [0, 0.94, 4.0], c: C.deck });
    P.add('metal', G.box(0.12, 0.02, 9.0, 0.005), { p: [0, 0.965, 4.0], c: C.white });
    for (let k = 0; k < 7; k++) P.add('metal', G.box(0.1, 0.02, 0.6, 0.005), { p: [1.6, 0.965, 0.0 + k * 1.3], c: C.white });
    P.add('metal', G.box(2.0, 0.03, 2.0, 0.01), { p: [-1.4, 0.965, 1.4], c: C.steel });
    P.add('metal', G.box(0.08, 0.03, 6.0, 0.005), { p: [-0.9, 0.97, 6.0], c: C.black });
    P.add('metal', G.box(0.08, 0.03, 6.0, 0.005), { p: [0.9, 0.97, 6.0], c: C.black });
    P.pair('hazard', () => G.box(0.12, 0.05, 8.6, 0.01), { p: [3.02, 0.94, 3.6], c: 0xffffff, uvMul: [1, 30] });
    for (let i = 0; i < 6; i++) for (let j = 0; j < 3; j++) P.add('metal', G.cyl(0.04, 0.04, 0.02, 6), { p: [-2.4 + j * 0.5, 0.965, -0.2 + i * 1.4], c: C.bare });
    P.decal(13, 1.6, 1.6, { p: [0, 0.968, 8.3], r: [-Math.PI / 2, 0, Math.PI] });
    P.decal(0, 1.2, 0.8, { p: [0, 0.968, 6.6], r: [-Math.PI / 2, 0, Math.PI / 2] });
    P.decal(9, 0.8, 0.8, { p: [-1.4, 0.98, 1.4], r: [-Math.PI / 2, 0, 0] });
    P.decal(5, 1.0, 1.0, { p: [3.25, 0.62, 6.5], r: [0, Math.PI / 2 - 0.2, 0] });
    // fan pylons
    for (const [s, z] of [[1, 5.9], [-1, 5.9]]) {
      P.add('paint', G.box(1.6, 0.45, 1.3, 0.08), { p: [s * 3.75, 0.25, z], c: C.hullLt });
      P.add('metal', G.box(1.4, 0.16, 0.16, 0.03), { p: [s * 3.7, -0.3, z + 0.4], r: [0, 0, s * 0.45], c: C.steel });
      P.add('metal', G.box(1.4, 0.16, 0.16, 0.03), { p: [s * 3.7, -0.3, z - 0.4], r: [0, 0, s * 0.45], c: C.steel });
    }
    // prow details: sensor blister, anchor-like ram fin
    P.add('metal', G.sphere(0.45, 14, 10, 0, TAU, 0, Math.PI / 2), { p: [0, -0.35, 9.3], r: [Math.PI, 0, 0], c: C.black });
    P.add('paint', G.extrude([[0, 0], [1.4, 0], [0.4, -0.7]], 0.14, 0.04, 2), { p: [0, -1.25, 8.0], r: [0, -Math.PI / 2, 0], c: C.oxDk });
    buildHalf(P, bow);
    const E = new Parts(1);
    for (const s of [1, -1]) {
      E.add('g_hot', G.cyl(0.3, 0.3, 4.2, 18), { p: [s * 1.55, -1.02, 2.0], r: [Math.PI / 2, 0, 0] });
      for (let k = 0; k < 5; k++) E.add('g_white', G.cyl(0.32, 0.32, 0.1, 18), { p: [s * 1.55, -1.02, 0.3 + k * 0.85], r: [Math.PI / 2, 0, 0] });
      for (let k = 0; k < 3; k++) E.add('g_amber', G.box(1.2, 0.02, 0.08, 0.005), { p: [s * 1.55, -0.5, 0.5 + k * 1.5] });
      E.add('g_red', G.sphere(0.08, 8, 6), { p: [s * 3.1, 0.95, 8.0] });
      E.add('g_red', G.sphere(0.08, 8, 6), { p: [s * 4.55, 0.3, 5.9] });
      for (let k = 0; k < 7; k++) E.add('g_amber', G.box(0.1, 0.03, 0.18, 0.01), { p: [s * 2.85, 0.965, -0.5 + k * 1.4] });
      // damage glow under the flank plates
    }
    for (let k = 0; k < 3; k++) E.pair('g_orange', () => onFacet(G.box(0.02, 0.5, 0.7, 0.005), 3.3, 0.35, 2.6, -0.45, 0.5, -0.01, 1.0 + k * 1.2), {});
    E.add('g_red', G.box(0.5, 0.06, 0.04, 0.01), { p: [0, -0.15, 9.86], r: [0.5, 0, 0] });
    E.add('g_amber', G.box(0.08, 0.02, 0.3, 0.005), { p: [0, 0.97, 9.4] });
    buildHalf(E, bow);
  }
  // ============================================================ STERN (z < SPLIT)
  {
    const P = new Parts(0.5);
    P.add('paint', loft([[SPLIT, MID], [-8.2, MID], [-10.2, hex(2.5, 0.92, 2.75, 0.4, 2.1, -0.25)]]), { c: C.hull });
    P.add('paint', loft([[SPLIT, hex(2.6, -0.4, 2.6, -1.0, 1.6, -1.6)], [-7.6, hex(2.6, -0.4, 2.5, -1.0, 1.5, -1.55)], [-9.9, hex(2.1, -0.2, 1.8, -0.55, 1.0, -0.85)]]), { c: C.ox });
    P.pair('paint', () => onFacet(G.box(0.1, 0.5, 7.0, 0.04), 3.1, 0.92, 3.3, 0.35, 0.5, 0.03, -4.8), { c: C.hullLt });
    for (let k = 0; k < 5; k++) P.pair('metal', () => onFacet(G.box(0.06, 0.82, 0.1, 0.02), 3.3, 0.35, 2.6, -0.45, 0.5, 0.0, -1.8 - k * 1.5), { c: C.dark });
    P.pair('paint', () => onFacet(G.box(0.08, 0.7, 2.4, 0.03), 3.3, 0.35, 2.6, -0.45, 0.5, 0.04, -3.4), { c: C.ox });
    // flight deck aft
    P.add('paint', G.box(5.6, 0.04, 8.6, 0.01), { p: [0, 0.94, -5.6], c: C.deck });
    P.add('metal', G.box(0.12, 0.02, 8.0, 0.005), { p: [0, 0.965, -5.4], c: C.white });
    P.add('metal', G.box(2.4, 0.02, 0.1, 0.005), { p: [-0.4, 0.965, -9.2], c: C.white });
    P.add('metal', G.box(1.8, 0.03, 1.8, 0.01), { p: [-1.4, 0.965, -4.0], c: C.steel });
    P.pair('hazard', () => G.box(0.12, 0.05, 8.0, 0.01), { p: [3.02, 0.94, -5.2], c: 0xffffff, uvMul: [1, 28] });
    P.add('hazard', G.box(5.0, 0.05, 0.14, 0.01), { p: [0, 0.94, -9.9], c: 0xffffff, uvMul: [18, 1] });
    P.decal(8, 1.6, 1.6, { p: [-0.9, 0.968, -7.4], r: [-Math.PI / 2, 0, Math.PI] });
    P.decal(12, 1.0, 1.0, { p: [-1.4, 0.98, -4.0], r: [-Math.PI / 2, 0, 0] });
    P.decal(14, 1.0, 0.8, { p: [-3.25, 0.62, -6.0], r: [0, -Math.PI / 2 + 0.2, 0] });
    // island tower (starboard): base, bridge, funnel, masts
    P.add('paint', G.taper(1.0, 1.3, 1.3, 2.6, 3.4), { p: [2.55, 1.55, -5.0], c: C.hullLt, flat: true });
    P.add('paint', G.box(1.5, 0.55, 2.0, 0.08), { p: [2.55, 2.45, -4.5], c: C.hull });
    P.add('metal', G.box(1.52, 0.2, 0.3, 0.04), { p: [2.55, 2.52, -3.5], r: [-0.4, 0, 0], c: C.black });
    P.add('paint', G.box(0.7, 0.7, 0.9, 0.1), { p: [2.6, 2.3, -6.1], r: [0.25, 0, 0], c: C.hull });
    P.add('metal', G.cyl(0.25, 0.28, 0.3, 12), { p: [2.6, 2.75, -6.2], c: C.black });
    P.add('metal', G.cyl(0.05, 0.07, 1.2, 8), { p: [2.55, 3.3, -4.9], c: C.bare });
    P.add('metal', G.box(1.2, 0.05, 0.05, 0.01), { p: [2.55, 3.6, -4.9], c: C.bare });
    P.add('metal', G.cyl(0.025, 0.025, 0.9, 6), { p: [2.1, 3.0, -4.2], r: [0.2, 0, 0.3], c: C.bare });
    P.add('metal', G.cyl(0.025, 0.025, 0.7, 6), { p: [3.05, 2.95, -4.4], r: [-0.2, 0, -0.3], c: C.bare });
    P.add('metal', G.sphere(0.18, 10, 8), { p: [3.0, 2.85, -5.4], c: C.white });
    P.add('metal', G.box(0.35, 0.25, 0.35, 0.04), { p: [2.0, 2.0, -5.9], c: C.dark });
    // fan pylons aft
    for (const s of [1, -1]) {
      const z = -5.9;
      P.add('paint', G.box(1.6, 0.45, 1.3, 0.08), { p: [s * 3.75, 0.25, z], c: C.hullLt });
      P.add('metal', G.box(1.4, 0.16, 0.16, 0.03), { p: [s * 3.7, -0.3, z + 0.4], r: [0, 0, s * 0.45], c: C.steel });
      P.add('metal', G.box(1.4, 0.16, 0.16, 0.03), { p: [s * 3.7, -0.3, z - 0.4], r: [0, 0, s * 0.45], c: C.steel });
    }
    // main engines in the transom
    for (const x of [-1.5, 0, 1.5]) {
      P.add('metal', G.lathe([[0.55, -0.5], [0.62, -0.3], [0.62, 0.2], [0.5, 0.45], [0.42, 0.5]], 18), { p: [x, 0.25, -10.15], r: [-Math.PI / 2, 0, 0], c: C.steel });
      P.add('metal', G.torus(0.6, 0.05, 6, 20), { p: [x, 0.25, -10.0], c: C.dark });
    }
    // belly: rack well
    P.add('metal', G.box(1.6, 0.06, 2.8, 0.02), { p: [0, -1.6, -4.6], c: C.black });
    buildHalf(P, stern);
    const E = new Parts(1);
    for (const x of [-1.5, 0, 1.5]) { E.add('g_orange', G.cyl(0.42, 0.42, 0.02, 18), { p: [x, 0.25, -10.62], r: [Math.PI / 2, 0, 0] }); E.add('g_orange', G.cyl(0.2, 0.2, 0.02, 12), { p: [x, 0.25, -10.64], r: [Math.PI / 2, 0, 0] }); }
    E.add('g_red', G.box(1.45, 0.08, 0.02, 0.01), { p: [2.55, 2.5, -3.44], r: [-0.4, 0, 0] });
    E.add('g_red', G.box(0.02, 0.08, 1.6, 0.01), { p: [3.31, 2.45, -4.5] });
    E.add('g_red', G.sphere(0.07, 8, 6), { p: [2.55, 3.95, -4.9] });
    E.add('g_red', G.sphere(0.07, 8, 6), { p: [3.15, 3.6, -4.9] });
    E.add('g_red', G.sphere(0.07, 8, 6), { p: [1.95, 3.6, -4.9] });
    for (const s of [1, -1]) {
      E.add('g_red', G.sphere(0.08, 8, 6), { p: [s * 2.6, 0.95, -10.0] });
      for (let k = 0; k < 6; k++) E.add('g_amber', G.box(0.1, 0.03, 0.18, 0.01), { p: [s * 2.85, 0.965, -1.8 - k * 1.4] });
    }
    buildHalf(E, stern);
  }
  // ---- radar
  const radar = bone('radar', stern, hz([2.55, 3.72, -4.9]));
  {
    const P = new Parts(1);
    P.add('metal', G.box(1.3, 0.28, 0.06, 0.02), { p: [0, 0.1, 0], c: C.bare });
    P.add('metal', G.box(1.2, 0.04, 0.22, 0.01), { p: [0, 0.22, -0.08], c: C.dark });
    P.add('metal', G.cyl(0.05, 0.05, 0.2, 8), { c: C.dark });
    P.build(radar);
  }
  // ---- breakable flank plates (phase 1)
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const pl = bone('plate' + n, bow, hz([0, 0, 0]));
    const P = new Parts(0.5);
    for (let k = 0; k < 2; k++) {
      P.add('paint', onFacet(G.plate(1.1, 1.9, 0.12, 0.16).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), 3.3, 0.35, 2.6, -0.45, 0.5, 0.08, 1.25 + k * 1.95), { s: [s, 1, 1], c: k ? C.hullLt : C.hull });
      for (const dz of [-0.7, 0.7]) for (const t of [0.2, 0.8]) P.add('paint', onFacet(G.cyl(0.04, 0.04, 0.04, 6).rotateZ(Math.PI / 2), 3.3, 0.35, 2.6, -0.45, t, 0.15, 1.25 + k * 1.95 + dz), { s: [s, 1, 1], c: C.bare });
    }
    P.build(pl);
  }
  // ---- lift-fan nacelles
  for (const [s, z, n] of FANS) {
    const half = z > 0 ? bow : stern;
    const nac = bone('fan' + n, half, hz([s * 4.75, 0.05, z]));
    const P = new Parts(0.6);
    P.add('paint', G.lathe([[1.28, -0.55], [1.5, -0.5], [1.62, -0.1], [1.6, 0.3], [1.45, 0.55], [1.3, 0.5], [1.26, 0.2], [1.26, -0.4], [1.28, -0.55]], 32), { c: C.hull });
    P.add('paint', G.torus(1.58, 0.06, 6, 32), { p: [0, 0.05, 0], r: [Math.PI / 2, 0, 0], c: C.ox });
    P.add('paint', G.cyl(0.34, 0.3, 0.9, 14), { p: [0, -0.2, 0], c: C.fan });
    for (let k = 0; k < 4; k++) P.add('paint', G.box(2.5, 0.1, 0.14, 0.02), { p: [0, -0.4, 0], r: [0, (k / 4) * Math.PI, 0], c: C.dark });
    P.add('paint', G.bolts(1.52, 16, 0.035, 0.04), { p: [0, 0.48, 0], c: C.bare });
    P.add('paint', G.cyl(1.615, 1.615, 0.1, 32, true), { p: [0, -0.32, 0], c: C.yellow });
    P.build(nac);
    const E = new Parts(1);
    E.add('g_orange', G.cyl(1.25, 1.25, 0.03, 32), { p: [0, -0.48, 0] });
    E.build(nac);
    const rot = bone('rot' + n, nac, [0, 0.1, 0]);
    const R = new Parts(1);
    R.add('metal', G.cone(0.32, 0.4, 14), { p: [0, 0.25, 0], c: C.steel });
    for (let k = 0; k < 9; k++) R.add('metal', G.box(0.3, 0.04, 0.95, 0.01).rotateZ(0.45).translate(0, 0, 0.78).rotateY((k / 9) * TAU), { c: C.dark });
    R.build(rot);
  }
  // ---- hangar bay doors (inner door hinged at the keel, outer at the wall)
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    for (const [inner, tag] of [[true, 'In'], [false, 'Out']]) {
      const d = bone('d' + tag + n, bow, hz([s * (inner ? 0.68 : 2.4), -1.62, 2.0]));
      const P = new Parts(0.6);
      const dir = inner ? s : -s;
      P.add('paint', G.box(0.86, 0.08, 5.6, 0.03), { p: [dir * 0.43, 0, 0], c: C.oxDk });
      for (let k = 0; k < 4; k++) P.add('paint', G.box(0.7, 0.04, 0.08, 0.01), { p: [dir * 0.43, -0.05, -2.1 + k * 1.4], c: C.dark });
      for (let k = 0; k < 9; k++) P.add('paint', G.box(0.1, 0.085, 0.3, 0.01), { p: [dir * 0.81, -0.002, -2.4 + k * 0.6], c: k % 2 ? C.dark : C.yellow });
      P.build(d);
    }
    // reactor containment rings (spin)
    const rr = bone('reac' + n, bow, hz([s * 1.55, -1.02, 2.0]));
    const R = new Parts(1);
    for (const z of [-1.45, 0, 1.45]) {
      R.add('metal', G.torus(0.47, 0.06, 6, 24), { p: [0, 0, z], c: C.steel });
      for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU; R.add('metal', G.box(0.1, 0.1, 0.16, 0.02), { p: [Math.cos(a) * 0.47, Math.sin(a) * 0.47, z], r: [0, 0, a], c: C.bare }); }
    }
    R.build(rr);
  }
  // ---- strafe bomb rack (lowers out of the stern belly)
  const rack = bone('rack', stern, hz([0, -1.62, -4.6]));
  {
    const P = new Parts(0.6);
    P.add('metal', G.box(1.4, 0.1, 2.6, 0.03), { c: C.dark });
    for (const x of [-0.45, 0.45]) for (let k = 0; k < 4; k++) {
      P.add('metal', G.capsule(0.16, 0.35, 4, 10), { p: [x, -0.22, -0.95 + k * 0.63], r: [Math.PI / 2, 0, 0], c: 0x5a5c48 });
      P.add('metal', G.box(0.3, 0.02, 0.06, 0.005), { p: [x, -0.22, -1.25 + k * 0.63], c: C.dark });
    }
    P.build(rack);
  }
  // ---- turrets: ventral twin flak (muzzles[0]) + dorsal quad flak
  {
    const vy = bone('vYaw', bow, hz([0, -1.58, 6.3]));
    const P = new Parts(1);
    P.add('metal', G.cyl(0.6, 0.66, 0.24, 18), { p: [0, -0.1, 0], c: C.dark });
    P.add('metal', G.bolts(0.6, 12, 0.035, 0.03), { p: [0, -0.22, 0], c: C.bare });
    P.build(vy);
    const vp = bone('vPitch', vy, [0, -0.45, 0]);
    const Q = new Parts(1);
    Q.add('metal', G.box(0.9, 0.55, 0.9, 0.1), { c: C.hull });
    Q.add('metal', G.box(0.95, 0.2, 0.5, 0.05), { p: [0, 0.15, -0.3], c: C.ox });
    for (const x of [-0.2, 0.2]) { Q.add('metal', G.cyl(0.07, 0.07, 1.5, 10), { p: [x, 0, 1.15], r: [Math.PI / 2, 0, 0], c: C.dark }); Q.add('metal', G.cyl(0.11, 0.11, 0.25, 10), { p: [x, 0, 1.85], r: [Math.PI / 2, 0, 0], c: C.black }); }
    Q.build(vp);
    const dy = bone('dYaw', bow, hz([-1.9, 0.94, 6.3]));
    const D = new Parts(1);
    D.add('metal', G.cyl(0.6, 0.66, 0.2, 18), { p: [0, 0.08, 0], c: C.dark });
    D.build(dy);
    const dp = bone('dPitch', dy, [0, 0.42, 0]);
    const D2 = new Parts(1);
    D2.add('metal', G.box(1.0, 0.5, 1.0, 0.12), { c: C.hullLt });
    D2.add('metal', G.box(0.6, 0.2, 0.3, 0.05), { p: [0, 0.3, -0.25], c: C.dark });
    for (const [x, y] of [[-0.18, 0.08], [0.18, 0.08], [-0.18, -0.12], [0.18, -0.12]]) D2.add('metal', G.cyl(0.05, 0.05, 1.2, 8), { p: [x, y, 1.0], r: [Math.PI / 2, 0, 0], c: C.dark });
    D2.build(dp);
  }
  return root;
}

export class LeviathanRig extends SkyRig {
  constructor() {
    super('leviathan', buildLeviathan);
    const B = this.B;
    this.recolor('g_white', 0xfff0c8, 3.2);
    const H = (bn, x, y, z, r, part) => hb(B[bn], x, y, z - (bn === 'bow' || bn === 'stern' ? SPLIT : 0), r, part);
    this.hitboxes = [
      // reactor cores (hang just below the belly line: reachable from below / the side once the doors swing open)
      H('bow', 1.55, -1.15, 0.9, 0.8, 'core'), H('bow', 1.55, -1.15, 3.1, 0.8, 'core'),
      H('bow', -1.55, -1.15, 0.9, 0.8, 'core'), H('bow', -1.55, -1.15, 3.1, 0.8, 'core'),
      H('bow', 1.7, 0.6, 0.8, 1.6, 'body'), H('bow', -1.7, 0.6, 0.8, 1.6, 'body'),
      H('bow', 1.7, 0.6, 3.6, 1.6, 'body'), H('bow', -1.7, 0.6, 3.6, 1.6, 'body'),
      H('bow', 0, 0.1, 6.8, 2.0, 'body'), H('bow', 0, 0.2, 9.0, 1.2, 'body'),
      H('stern', 1.6, 0.0, -3.0, 1.9, 'body'), H('stern', -1.6, 0.0, -3.0, 1.9, 'body'),
      H('stern', 1.6, 0.0, -6.8, 1.9, 'body'), H('stern', -1.6, 0.0, -6.8, 1.9, 'body'),
      H('stern', 0, 0.2, -9.2, 1.2, 'body'), H('stern', 2.55, 2.2, -4.9, 1.1, 'body'),
      hb(B.fanFL, 0, 0, 0, 1.55, 'limb'), hb(B.fanFR, 0, 0, 0, 1.55, 'limb'), hb(B.fanRL, 0, 0, 0, 1.55, 'limb'), hb(B.fanRR, 0, 0, 0, 1.55, 'limb'),
      hb(B.vPitch, 0, 0, 0.3, 0.6, 'limb'), hb(B.dPitch, 0, 0, 0.3, 0.6, 'limb'),
    ];
    this.muzzles = [bone('mz', B.vPitch, [0, 0, 2.0]), bone('mz2', B.dPitch, [0, 0, 1.65])];
    this.eyes = B.radar;
    this.flashM = makeFlash(0xffd8a0, 0.7, 3); B.bow.add(this.flashM); this.flashM.position.set(1.55, -1.8, 2.0 - SPLIT);
    this.mzFlash = makeFlash(0xffa040, 0.3, 4); B.vPitch.add(this.mzFlash); this.mzFlash.position.set(0, 0, 2.05);
    // rest pose for the hitbox fit: doors closed, rotors hidden (spinning discs are not worth a limb sphere)
    for (const n of ['FL', 'FR', 'RL', 'RR']) B['rot' + n].visible = false;
    this.bays = 0; this.fanA = 0; this.rpm = 1; this.tilt2 = 0; this.list = 0; this.rackY = 0; this.vYaw = 0; this.vPitch = 0.4; this.dYaw = 0; this.dPitch = 0;
    this.kick = 0; this.mzT = 0; this.sumT = -1; this.sumSide = 1; this.stag = 0; this.lights = 1; this.dive = 0;
    this.sparks = this.fx('spark', 80);
    this.fireP = null; this.smokeP = null;
    this.deathDuration = 7;
  }
  summon() { this.sumT = 0; this.sumSide = -this.sumSide; this.flashM.position.x = this.sumSide * 1.55; }
  onAttack() { this.kick = 1; this.mzT = 0.06; }
  onPhase(k) {
    const B = this.B;
    if (k === 1) {
      this.detach(B.plateL, 5, 3, 1, 2, 1, 4, 0.2);
      this.detach(B.plateR, -5, 3.5, -1, -3, 2, 2, 0.2);
      this.fireP = this.fx('fire', 70); this.smokeP = this.fx('smoke', 50);
      for (const s of [1, -1]) this.emitOn(this.sparks, B.bow, 30, { spread: 4, up: 3, life: 0.7, color: [1, 0.7, 0.3] }, s * 3.3, 0, 2.2 - SPLIT);
    }
  }
  animate(dt, a) {
    const B = this.B, t = this.time;
    this.flight(dt, a, { bankK: 0.1, pitchK: 0.02, maxBank: 0.12, maxPitch: 0.06 });
    const stun = a.stunned || a.state === 'stunned' ? 1 : 0, fl = this.flinchAmt();
    const mt = clamp(a.moveT || 0, 0, 1);
    const bays = moveStage(a, 'bays'), barrage = moveStage(a, 'barrage'), strafe = moveStage(a, 'strafe'), summonM = moveStage(a, 'summon');
    const intro = a.move === 'intro';
    this.stag = damp(this.stag, a.move === 'stagger' ? 1 - mt : 0, 8, dt);
    // ---- hull: slow heavy bob, bank, pitch; listing in phase 2
    this.list = damp(this.list, this.phase >= 2 ? 0.075 : 0, 0.8, dt);
    this.dive = damp(this.dive, strafe === 1 ? 0.06 * smooth(mt * 2) : strafe === 2 ? 0.04 : 0, 2, dt);
    const shk = this.stag * 0.08 + stun * 0.03;
    B.hull.position.set(noise1(t * 7) * shk, Math.sin(t * 0.55) * 0.2 + (intro ? -1.2 * (1 - smooth(mt)) : 0) + noise1(t * 9 + 2) * shk, 0);
    B.hull.rotation.set(this.tilt.x + this.dive + Math.sin(t * 0.37) * 0.012 - fl * 0.02 + noise1(t * 11) * shk * 0.6,
      0, this.bank.x + this.list + Math.sin(t * 0.29) * 0.015 + noise1(t * 8 + 5) * shk);
    // ---- fans: spin, tilt forward with speed, counter-roll
    this.rpm = damp(this.rpm, intro ? smooth(mt * 1.4) : 1, 2, dt);
    this.fanA += dt * (3 + 20 * this.rpm);
    this.tilt2 = damp(this.tilt2, clamp((a.moving ? a.speed || 0 : 0) / 4, 0, 1) * 0.3 + (strafe === 2 ? 0.2 : 0), 2, dt);
    for (const [s, , n] of FANS) {
      B['fan' + n].rotation.set(this.tilt2 + Math.sin(t * 0.8 + s) * 0.02, 0, -this.bank.x * 0.8 - this.list * 0.5);
      const r = B['rot' + n]; r.visible = true; r.rotation.y = this.fanA * s;
    }
    // ---- hangar bays: open with a.weakOpen or the bays move (tele cracks them + strobes)
    let open = a.weakOpen ? 1 : 0;
    if (bays === 1) open = Math.max(open, 0.15 + 0.1 * Math.sin(t * 20) * (1 - mt) + smooth((mt - 0.6) * 2.5) * 0.85);
    else if (bays === 2) open = 1;
    if (this.sumT >= 0) { this.sumT += dt; if (this.sumT > 1.2) this.sumT = -1; }
    this.bays = damp(this.bays, open, open > this.bays ? 3.5 : 2, dt);
    const ang = this.bays * 1.45;
    B.dInL.rotation.z = -ang; B.dOutL.rotation.z = ang * 1.7; B.dInR.rotation.z = ang; B.dOutR.rotation.z = -ang * 1.7;
    B.reacL.rotation.z += dt * (1.2 + this.bays * 4); B.reacR.rotation.z -= dt * (1.2 + this.bays * 4);
    const reac = 0.7 + this.bays * 1.0 + 0.15 * Math.sin(t * 6) + (this.phase >= 2 ? 0.3 * Math.sin(t * 23) : 0);
    this.inst.setGlow(reac, 'g_hot'); this.inst.setGlow(reac * 1.1, 'g_white');
    // launch flash (summon / bays act)
    const fk = this.sumT >= 0 ? Math.max(0, 1 - this.sumT * 3) : (summonM === 2 || (bays === 2 && (t * 1.3) % 1 < 0.12)) ? 0.8 : 0;
    this.flashM.visible = fk > 0.02; if (this.flashM.visible) this.flashM.scale.setScalar(0.6 + fk * 1.6 + Math.random() * 0.3);
    // ---- strafe rack
    this.rackY = damp(this.rackY, strafe ? (strafe === 1 ? smooth(mt * 1.6) : 1) : 0, 4, dt);
    B.rack.position.y = -1.62 - this.rackY * 0.55;
    // ---- turrets track the target (barrage tele: elevate + strobe)
    const aimY = clamp(a.aimYaw || 0, -2.6, 2.6), aimP = clamp(-(a.aimPitch || 0), -0.25, 1.4);
    this.vYaw = damp(this.vYaw, aimY, 2.5, dt); this.vPitch = damp(this.vPitch, barrage ? 0.15 : Math.max(0.1, aimP - this.tilt.x), 2.5, dt);
    B.vYaw.rotation.y = this.vYaw; B.vPitch.rotation.x = this.vPitch;
    this.dYaw = damp(this.dYaw, aimY, 2, dt); this.dPitch = damp(this.dPitch, barrage ? -0.9 * smooth(barrage === 2 ? 1 : mt * 1.5) : clamp(aimP, -0.6, 0.05), 2.5, dt);
    B.dYaw.rotation.y = this.dYaw; B.dPitch.rotation.x = this.dPitch;
    this.kick = Math.max(0, this.kick - dt * 6); B.vPitch.position.z = -this.kick * 0.15;
    if (barrage === 2 && Math.sin(t * 25) > 0.6) this.kick = 0.6;
    this.mzT -= dt; this.mzFlash.visible = this.mzT > 0;
    // ---- radar + lights
    B.radar.rotation.y += dt * 2.2;
    const flick = this.phase >= 2 ? (noise1(t * 14) > 0.35 ? 0.15 : 1) : 1;
    const strobe = barrage === 1 || bays === 1 ? (Math.sin(t * 18) > 0 ? 2.6 : 0.3) : 1;
    const sweep = intro ? clamp(mt * 1.5, 0, 1) : 1;
    this.inst.setGlow((stun ? Math.random() : 0.9 + 0.2 * Math.sin(t * 2.2)) * flick * sweep * (bays === 1 ? strobe : 1), 'g_red');
    this.inst.setGlow((0.7 + this.bays * 1.2) * strobe * sweep * (this.phase >= 2 ? (noise1(t * 9 + 4) > 0.2 ? 1 : 0.2) : 1), 'g_amber');
    this.inst.setGlow((0.9 + 0.1 * Math.sin(t * 9) + (a.moving ? 0.3 : 0)) * this.rpm * (stun ? Math.random() : 1), 'g_orange');
    // ---- damage fx
    if (this.fireP) {
      const n = this.phase >= 2 ? FIRE_SPOTS.length : 3;
      if (Math.random() < dt * 9 * n) {
        const f = FIRE_SPOTS[Math.floor(Math.random() * n)];
        this.emitOn(this.fireP, f[2] > SPLIT ? B.bow : B.stern, 1, { spread: 0.4, up: 1.2, life: 0.7, color: [1, 0.45, 0.12], jitter: 0.5 }, f[0], f[1], f[2] - SPLIT);
        if (Math.random() < 0.35) this.emitOn(this.smokeP, f[2] > SPLIT ? B.bow : B.stern, 1, { spread: 0.3, up: 1.5, life: 2.4, color: [0.16, 0.15, 0.15], jitter: 0.6 }, f[0], f[1] + 0.4, f[2] - SPLIT);
      }
    }
    if ((this.stag > 0.3 || stun || (this.phase >= 2 && Math.random() < 0.3)) && Math.random() < dt * 10) this.emitOn(this.sparks, B.bow, 8, { spread: 2, up: 2, life: 0.5, color: [1, 0.8, 0.5] }, (Math.random() - 0.5) * 6, 0.5, (Math.random() - 0.5) * 8);
  }
  onDie() {
    this.setupFall(0);
    this.fallV = 0; this.landed = false; this.crashH = 3.4;
    this.embers = this.fx('ember', 160);
    this.smokeD = this.fx('smokebig', 50);
    this.fireD = this.fx('firebig', 60);
    this.flashM.visible = false; this.mzFlash.visible = false;
    this.pops = 0;
  }
  deathUpdate(dt, t) {
    const B = this.B;
    const brk = smooth(clamp((t - 0.3) / 1.6, 0, 1));
    // midship detonations, then the keel snaps: bow noses down, stern sags, the halves drift apart
    if (t < 1.2 && Math.random() < dt * 10) this.emitOn(this.embers, B.bow, 18, { spread: 5, up: 4, life: 0.9 }, (Math.random() - 0.5) * 5, 0, 0);
    if (t > 0.3 && this.pops < 1) { this.pops = 1; this.onStep?.(3, true); this.emitOn(this.fireD, B.bow, 10, { spread: 2, up: 1, life: 0.8, color: [1, 0.5, 0.15], jitter: 2 }, 0, 0, 0); }
    if (!this.landed) {
      B.bow.rotation.x = damp(B.bow.rotation.x, 0.42 * brk, 3, dt); B.bow.rotation.z = damp(B.bow.rotation.z, 0.12 * brk, 2, dt);
      B.stern.rotation.x = damp(B.stern.rotation.x, -0.3 * brk, 3, dt); B.stern.rotation.z = damp(B.stern.rotation.z, -0.08 * brk, 2, dt);
      B.bow.position.z = SPLIT + brk * 1.4; B.stern.position.z = SPLIT - brk * 1.0;
      if (Math.random() < dt * 16) this.emitOn(this.smokeD, B.bow, 1, { spread: 0.5, up: 0.8, life: 2.8, color: [0.13, 0.12, 0.12], jitter: 1 }, 0, 0, 0.5);
      if (Math.random() < dt * 22) this.emitOn(this.fireD, Math.random() < 0.5 ? B.bow : B.stern, 1, { spread: 0.5, up: 0.6, life: 0.6, color: [1, 0.5, 0.15], jitter: 1 }, (Math.random() - 0.5) * 4, 0, 0);
      if (t > 0.4 && this.fall(dt, { g: 8, spin: 0.25, tumbleX: 0.0, tumbleZ: 0.12, drift: 1.5 })) {
        this.onStep?.(4, true);
        for (const h of [B.bow, B.stern]) {
          this.emitOn(this.embers, h, 70, { spread: 10, up: 8, life: 1.5 }, 0, 0, 0);
          this.emitOn(this.smokeD, h, 10, { spread: 4, up: 2, life: 3.5, color: [0.22, 0.2, 0.19], jitter: 4 }, 0, 0, 0);
          this.emitOn(this.fireD, h, 8, { spread: 3, up: 2, life: 1, color: [1, 0.5, 0.15], jitter: 3 }, 0, 0, 0);
        }
        const fd = this._fallDir;
        this.wreck.add(B.fanFL, _v.set(fd.x * 3 + 6, 6, fd.z * 3 + 2), _w.set(3, 2, 4), 1.3, { bounce: 0.2 });
        this.wreck.add(B.fanRR, _v.set(fd.x * 2 - 6, 5, fd.z * 2 - 2), _w.set(2, 3, 1), 1.3, { bounce: 0.2 });
        this.wreck.add(B.dYaw, _v.set(-3, 7, 3), _w.set(5, 2, 3), 0.5);
        this.wreck.add(B.dOutL, _v.set(4, 6, 0), _w.set(4, 1, 6), 0.1);
        this.wreck.add(B.radar, _v.set(2, 8, -2), _w.set(6, 3, 2), 0.2);
      }
    } else {
      const lt = t - this.landT;
      // settle: halves slam flatter onto the ground, break point sinks
      this.crashH = damp(this.crashH, 1.3, 3, dt); this.body.position.y = this.groundY + this.crashH;
      B.bow.rotation.x = damp(B.bow.rotation.x, 0.14, 3, dt); B.stern.rotation.x = damp(B.stern.rotation.x, -0.1, 3, dt);
      if (lt > 0.5 && this.pops < 2) { this.pops = 2; this.onStep?.(3, true); this.emitOn(this.embers, B.stern, 60, { spread: 7, up: 7, life: 1.2 }, 0, 0.5, -4); }
      if (lt > 1.3 && this.pops < 3) { this.pops = 3; this.onStep?.(3, true); this.emitOn(this.embers, B.bow, 60, { spread: 7, up: 7, life: 1.2 }, 0, 0.5, 5); }
      if (Math.random() < dt * 30) this.emitOn(this.fireD, Math.random() < 0.5 ? B.bow : B.stern, 1, { spread: 0.6, up: 1.6, life: 0.9, color: [1, 0.42, 0.12], jitter: 2 }, (Math.random() - 0.5) * 5, 0.5, (Math.random() - 0.5) * 8);
      if (Math.random() < dt * 12) this.emitOn(this.smokeD, Math.random() < 0.5 ? B.bow : B.stern, 1, { spread: 0.8, up: 2.6, life: 3.2, color: [0.15, 0.14, 0.14], jitter: 2 }, 0, 0.8, 0);
      if (lt > 3.2) { this.body.position.y -= dt * 1.0 * (lt - 3.2) * 2; for (const it of this.wreck.items) it.obj.position.y -= dt * 0.8; }
      if (lt > 4.6) this.deathDone = true;
    }
    this.fanA += dt * 20 * Math.max(0, 1 - t * 0.4);
    B.rotFR.rotation.y = this.fanA; B.rotRL.rotation.y = this.fanA;
    this.inst.setGlow(this.landed ? Math.max(0, 1.6 - (t - this.landT) * 0.5) : 1.8 + Math.random(), 'g_hot');
    this.inst.setGlow(Math.max(0, 1 - t * 0.5) * (Math.random() < 0.4 ? 0.1 : 1), 'g_red');
    this.inst.setGlow(Math.max(0, 1 - t * 0.4) * (Math.random() < 0.3 ? 0.2 : 1), 'g_amber');
    this.inst.setGlow(Math.max(0, 1 - t * 0.5), 'g_orange');
    this.inst.setScorch(clamp(t * 0.18, 0, 0.6));
    if (t > 12) this.deathDone = true;
  }
}
