// "Stormcrow" (tier-1 boss): ~11 m tilt-rotor strike gunship in storm-grey with ochre armour accents.
// Angular armoured fuselage with a cockpit-less sensor head (red optic visor strip), swept stub wings ending in two
// tilting rotor nacelles (3-blade rotors + blur discs), a chin rotary cannon (muzzles[0]) tracking aimYaw/aimPitch,
// belly bomb bay with hinged doors, rocket pods on wing pylons, side drone hatches. Weak spot 'rear' = the two
// glowing turbine exhausts low on the tail (readable from below / behind).
// Moves: strafe (tele: nose dips, nacelles tilt forward, bay doors open; act: fast run, bay open), barrage (rocket
// pods glow), summon (side drone hatches open), intro (rotors spool up, nacelles swing to hover), stagger.
// setPhase(1): wing panels torn off (fall to the lane), smoke trail from the right nacelle; setPhase(2): engines
// redlined (hot glow) + fire.
import * as THREE from 'three';
import { G, Parts, bone, hb, clamp, lerp, smooth, damp, noise1, TAU } from '../heavyKit.js';
import { makeFlash } from '../expansion/bosses_common.js';
import { SkyRig, moveStage, loft, hex, onFacet } from './sky_common.js';

const C = { hull: 0x4d545c, hullLt: 0x6c747c, armor: 0x394047, ochre: 0xb08a34, steel: 0x4a4f56, dark: 0x25282c, bare: 0x9aa0a6, black: 0x121315, olive: 0x4c5142, bomb: 0x5a5c48 };
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

// fuselage stations (z, hexagonal section): angular chined hull, widest amidships
const ST = [
  [5.45, hex(0.22, 0.06, 0.3, -0.04, 0.18, -0.14)],
  [4.8, hex(0.55, 0.36, 0.82, -0.04, 0.56, -0.46)],
  [4.3, hex(0.58, 0.6, 0.9, 0.04, 0.63, -0.66)],
  [3.4, hex(0.62, 0.84, 0.98, 0.12, 0.7, -0.86)],
  [1.5, hex(0.62, 1.0, 1.0, 0.15, 0.72, -0.95)],
  [-1.5, hex(0.6, 0.96, 1.0, 0.15, 0.7, -0.92)],
  [-3.6, hex(0.45, 0.58, 0.8, 0.15, 0.5, -0.5)],
  [-5.65, hex(0.28, 0.42, 0.38, 0.22, 0.22, 0.02)],
];
const scaleSec = ([z, pts], k, dz = 0) => [z + dz, pts.map(([x, y]) => [x * k, y * k + (1 - k) * -0.05])];

function buildStormcrow() {
  const root = new THREE.Group();
  const hull = bone('hull', root, [0, 0, 0]);
  {
    const P = new Parts(0.6);
    // ---- fuselage: main slab + raised spine + angled cheek / chine armour (faceted silhouette)
    P.add('paint', loft(ST), { c: C.hull });
    P.add('paint', G.extrude([[3.1, 0.6], [1.9, 1.28], [-1.3, 1.28], [-3.3, 0.5], [-3.3, 0.4], [3.1, 0.4]], 1.0, 0.07, 2), { r: [0, -Math.PI / 2, 0], c: C.hullLt });
    // facet armour: upper cheek plates, ochre nose panels, lower chine strakes, seam strips
    P.pair('paint', () => onFacet(G.plate(0.6, 0.62, 0.08, 0.12).rotateY(Math.PI / 2).scale(1, 1, 5.2), 0.62, 1.0, 1.0, 0.15, 0.55, 0.03, 0.6), { c: C.armor });
    P.pair('paint', () => onFacet(G.plate(0.5, 0.5, 0.06, 0.1).rotateY(Math.PI / 2).scale(1, 1, 3.2), 0.62, 0.84, 0.98, 0.12, 0.5, 0.05, 3.55), { c: C.ochre });
    P.pair('paint', () => onFacet(G.box(0.08, 0.45, 5.6, 0.03), 1.0, 0.15, 0.72, -0.95, 0.75, 0.03, 0.2), { c: C.armor });
    P.pair('metal', () => G.box(0.06, 0.06, 7.2, 0.02), { p: [1.0, 0.15, 0.2], c: C.dark });
    P.pair('metal', () => onFacet(G.box(0.03, 0.03, 4.6, 0.01), 0.62, 1.0, 1.0, 0.15, 0.08, 0.01, 0.6), { c: C.black });
    for (let i = 0; i < 6; i++) P.pair('metal', () => onFacet(G.box(0.02, 0.6, 0.03, 0.005), 0.62, 1.0, 1.0, 0.15, 0.5, 0.012, 1.8 - i * 0.72), { c: C.dark });
    // panel lines / rivets on the spine
    for (let i = 0; i < 7; i++) P.add('metal', G.box(1.03, 0.02, 0.04, 0.005), { p: [0, 1.29, 1.6 - i * 0.48], c: C.dark });
    for (let i = 0; i < 9; i++) P.pair('metal', () => G.cyl(0.025, 0.025, 0.03, 6), { p: [0.42, 1.295, 1.7 - i * 0.38], c: C.bare });
    // ---- sensor head: black armoured visor shell over the nose, sensor pods, pitot spikes
    P.add('metal', loft([scaleSec(ST[2], 1.05, -0.05), scaleSec(ST[1], 1.06), scaleSec(ST[0], 1.12, 0.04)]), { c: C.black });
    P.pair('metal', () => G.sphere(0.16, 12, 10), { p: [0.62, -0.35, 4.65], c: C.dark });
    P.pair('metal', () => G.cyl(0.015, 0.03, 0.9, 6), { p: [0.45, 0.1, 5.6], r: [Math.PI / 2, 0, 0], c: C.bare });
    P.add('metal', G.box(0.7, 0.12, 0.5, 0.03), { p: [0, 1.06, 3.7], r: [-0.2, 0, 0], c: C.dark });
    P.add('metal', G.cyl(0.03, 0.03, 0.7, 6), { p: [0.2, 1.4, 3.5], c: C.bare });
    P.add('metal', G.cyl(0.02, 0.02, 0.5, 6), { p: [-0.25, 1.5, 0.6], c: C.bare });
    // ---- stub wings (swept), wing roots, under-wing pylons + rocket pods
    const wing = [[0.85, -1.35], [2.95, -0.85], [2.95, 0.35], [0.85, 0.75]];
    P.pair('paint', () => G.extrude(wing, 0.24, 0.06, 2), { p: [0, 0.3, 0], r: [-Math.PI / 2, 0, 0], c: C.hull });
    P.pair('paint', () => G.box(0.9, 0.45, 2.0, 0.1), { p: [0.95, 0.3, 0.3], c: C.armor });
    P.pair('hazard', () => G.box(1.9, 0.1, 0.1, 0.02).rotateY(-0.24), { p: [1.9, 0.3, 1.12], c: 0xffffff, uvMul: [8, 1] });
    P.pair('metal', () => G.box(0.12, 0.3, 0.9, 0.03), { p: [1.95, 0.08, 0.35], c: C.dark });
    P.pair('paint', () => G.box(0.52, 0.44, 1.35, 0.07), { p: [1.95, -0.25, 0.4], c: C.ochre });
    P.pair('metal', () => G.box(0.54, 0.46, 0.12, 0.03), { p: [1.95, -0.25, -0.2], c: C.dark });
    for (const [x, y] of [[-0.14, -0.13], [0, -0.13], [0.14, -0.13], [-0.14, -0.33], [0, -0.33], [0.14, -0.33]]) P.pair('metal', () => G.cyl(0.055, 0.055, 0.06, 8), { p: [1.95 + x, y - 0.05, 1.08], r: [Math.PI / 2, 0, 0], c: C.black });
    // wing damage internals (hidden under the breakable panels until phase 1)
    for (let i = 0; i < 4; i++) P.pair('metal', () => G.box(0.06, 0.08, 1.0, 0.01).rotateY(-0.22), { p: [1.25 + i * 0.42, 0.42, 0.0 - i * 0.1], c: C.dark });
    // ---- wingtip pivots (nacelle hinge housings)
    P.pair('metal', () => G.cyl(0.2, 0.2, 0.5, 12), { p: [2.95, 0.3, 0.2], r: [0, 0, Math.PI / 2], c: C.steel });
    // ---- belly bomb bay: keel walls around a recess; bombs hang inside
    P.pair('paint', () => G.box(0.08, 0.4, 2.4, 0.02), { p: [0.62, -1.1, 0.2], c: C.armor });
    P.add('paint', G.box(1.32, 0.4, 0.1, 0.02), { p: [0, -1.1, 1.4], c: C.armor });
    P.add('paint', G.box(1.32, 0.4, 0.1, 0.02), { p: [0, -1.1, -1.0], c: C.armor });
    P.add('metal', G.box(1.2, 0.04, 2.3, 0.01), { p: [0, -0.93, 0.2], c: C.black });
    for (const x of [-0.3, 0.3]) for (const z of [0.7, -0.3]) {
      P.add('metal', G.capsule(0.13, 0.55, 4, 10), { p: [x, -1.08, z], r: [Math.PI / 2, 0, 0], c: C.bomb });
      P.add('metal', G.box(0.3, 0.02, 0.1, 0.005), { p: [x, -1.08, z - 0.45], c: C.dark });
    }
    // ---- tail: twin canted fins, stabiliser, low turbine pods (weak spot exhausts)
    P.pair('paint', () => G.extrude([[-3.4, 0.0], [-5.3, 0.0], [-5.95, 1.45], [-5.3, 1.5]], 0.12, 0.04, 2).rotateY(-Math.PI / 2).rotateZ(-0.38), { p: [0.42, 0.35, 0], c: C.hull });
    P.pair('hazard', () => G.box(0.13, 0.08, 0.7, 0.01).rotateZ(-0.38), { p: [0.97, 1.75, -5.62], c: 0xffffff, uvMul: [1, 4] });
    P.add('paint', G.extrude([[-1.4, -4.6], [1.4, -4.6], [2.1, -5.4], [2.1, -5.75], [-2.1, -5.75], [-2.1, -5.4]], 0.12, 0.04, 2), { p: [0, 0.3, 0], r: [-Math.PI / 2, 0, 0], c: C.armor });
    for (const s of [1, -1]) {
      const x = s * 1.05;
      P.add('metal', G.lathe([[0.34, -1.25], [0.44, -1.15], [0.5, -0.6], [0.52, 0.6], [0.46, 1.05], [0.4, 1.22]], 18), { p: [x, -0.1, -3.95], r: [-Math.PI / 2, 0, 0], c: C.steel });
      P.add('paint', G.torus(0.52, 0.05, 6, 22), { p: [x, -0.1, -3.4], c: C.ochre });
      P.add('metal', G.lathe([[0.3, 0], [0.42, -0.05], [0.4, -0.3]], 18), { p: [x, -0.1, -2.72], r: [-Math.PI / 2, 0, 0], c: C.black });
      P.add('metal', G.box(0.5, 0.18, 1.6, 0.04), { p: [s * 0.72, 0.1, -3.9], c: C.armor });
      for (let k = 0; k < 4; k++) P.add('metal', G.box(0.03, 0.06, 0.5, 0.005), { p: [x + (k - 1.5) * 0.12, -0.6, -4.0], c: C.black });
    }
    P.add('metal', G.cyl(0.03, 0.03, 0.9, 6), { p: [0, 0.9, -3.0], r: [-0.5, 0, 0], c: C.bare });
    // ---- side drone-hatch frames
    P.pair('metal', () => onFacet(G.box(0.04, 0.68, 1.34, 0.01), 0.62, 1.0, 1.0, 0.15, 0.5, 0, -1.8), { c: C.black });
    // decals
    P.decal(15, 0.55, 0.55, { p: [0.996, 0.25, 3.2], r: [0, Math.PI / 2, 0] });
    P.decal(13, 0.5, 0.5, { p: [-0.996, 0.25, 3.2], r: [0, -Math.PI / 2, 0] });
    P.decal(5, 0.6, 0.6, { p: [1.9, 0.425, -0.35], r: [-Math.PI / 2, 0, 0.24] });
    P.decal(4, 0.6, 0.6, { p: [-1.9, 0.425, -0.35], r: [-Math.PI / 2, 0, -0.24] });
    P.decal(3, 0.35, 0.35, { p: [0, 1.312, -0.8], r: [-Math.PI / 2, 0, 0] });
    P.build(hull);
    // glows
    const E = new Parts(1);
    E.add('g_red', G.box(1.5, 0.07, 0.04, 0.01).rotateX(0.75), { p: [0, -0.06, 5.18] });
    E.pair('g_red', () => G.box(0.04, 0.06, 0.6, 0.01).rotateX(0.2), { p: [0.82, 0.08, 4.75] });
    E.pair('g_red', () => G.sphere(0.07, 8, 6), { p: [0.62, -0.44, 4.72] });
    E.pair('g_red', () => G.sphere(0.06, 8, 6), { p: [2.95, 0.5, 0.2] });
    E.add('g_red', G.sphere(0.05, 8, 6), { p: [0, 1.85, -5.65] });
    E.add('g_red', G.box(0.9, 0.02, 0.05, 0.005), { p: [0, -0.92, 1.25] });
    // weak-spot turbines: hot exhaust faces + white cores + under-pod heat slits (seen from below)
    for (const s of [1, -1]) {
      const x = s * 1.05;
      E.add('g_hot', G.cyl(0.36, 0.36, 0.02, 18), { p: [x, -0.1, -5.18], r: [Math.PI / 2, 0, 0] });
      E.add('g_white', G.cyl(0.16, 0.16, 0.02, 14), { p: [x, -0.1, -5.2], r: [Math.PI / 2, 0, 0] });
      for (let k = 0; k < 4; k++) E.add('g_hot', G.box(0.02, 0.02, 0.44, 0.005), { p: [x + (k - 1.5) * 0.12 + 0.06, -0.62, -4.0] });
      E.add('g_orange', G.cyl(0.28, 0.28, 0.02, 14), { p: [x, -0.1, -2.7], r: [Math.PI / 2, 0, 0] });
    }
    // rocket tube heads (barrage glow)
    for (const [x, y] of [[-0.14, -0.13], [0, -0.13], [0.14, -0.13], [-0.14, -0.33], [0, -0.33], [0.14, -0.33]]) E.pair('g_amber', () => G.cyl(0.035, 0.035, 0.02, 8), { p: [1.95 + x, y - 0.05, 1.1], r: [Math.PI / 2, 0, 0] });
    // wing damage glow (under panels) + hatch launch lights
    for (let i = 0; i < 3; i++) E.pair('g_orange', () => G.box(0.08, 0.02, 0.6, 0.005).rotateY(-0.22), { p: [1.45 + i * 0.42, 0.43, -0.05 - i * 0.1] });
    E.pair('g_white', () => onFacet(G.box(0.02, 0.52, 1.12, 0.005), 0.62, 1.0, 1.0, 0.15, 0.5, 0.012, -1.8), {});
    E.build(hull);
  }
  bone('eye', hull, [0, 0.0, 5.25]);
  // ---- breakable wing-top panels (phase 1)
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const pan = bone('pan' + n, hull, [s * 1.9, 0.455, -0.1]);
    const P = new Parts(0.6);
    P.add('paint', G.plate(1.65, 1.25, 0.05, 0.12).rotateX(-Math.PI / 2).rotateY(-s * 0.24), { c: C.hullLt });
    for (const z of [-0.45, 0.45]) P.add('metal', G.cyl(0.03, 0.03, 0.03, 6), { p: [s * 0.6, 0.03, z], c: C.bare });
    P.build(pan);
  }
  // ---- tilting rotor nacelles
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const nac = bone('nac' + n, hull, [s * 3.25, 0.3, 0.2]);
    const P = new Parts(0.7);
    P.add('paint', G.lathe([[0.26, -1.05], [0.38, -0.92], [0.46, -0.45], [0.47, 0.55], [0.42, 0.95], [0.28, 1.15], [0.12, 1.22], [0, 1.23]], 18), { c: C.hull });
    P.add('paint', G.cyl(0.49, 0.49, 0.28, 18), { p: [0, 0.05, 0], c: C.ochre });
    P.add('metal', G.cyl(0.5, 0.5, 0.05, 18), { p: [0, 0.22, 0], c: C.dark });
    P.add('metal', G.cyl(0.5, 0.5, 0.05, 18), { p: [0, -0.12, 0], c: C.dark });
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; P.add('metal', G.box(0.05, 0.5, 0.1, 0.01), { p: [Math.sin(a) * 0.46, -0.55, Math.cos(a) * 0.46], r: [0, a, 0], c: C.black }); }
    P.add('metal', G.lathe([[0.22, 0], [0.3, -0.04], [0.34, -0.22]], 16), { p: [0, -1.04, 0], c: C.black });
    P.add('metal', G.cyl(0.07, 0.1, 0.25, 10), { p: [0, 1.3, 0], c: C.steel });
    P.add('hazard', G.cyl(0.475, 0.475, 0.08, 18, true), { p: [0, 0.65, 0], c: 0xffffff, uvMul: [6, 1] });
    P.build(nac);
    const E = new Parts(1);
    E.add('g_orange', G.cyl(0.22, 0.22, 0.02, 14), { p: [0, -1.24, 0] });
    E.build(nac);
    const rot = bone('rot' + n, nac, [0, 1.42, 0]);
    const R = new Parts(1);
    R.add('metal', G.lathe([[0, 0.18], [0.12, 0.12], [0.17, 0.0], [0.15, -0.08], [0, -0.08]], 14), { c: C.steel });
    for (let k = 0; k < 3; k++) {
      const a = (k / 3) * TAU;
      R.add('metal', G.box(0.24, 0.035, 1.75, 0.012).rotateZ(0.12 * s).translate(0, 0, 1.0).rotateY(a), { c: C.dark });
      R.add('hazard', G.box(0.245, 0.04, 0.16, 0.01).translate(0, 0, 1.8).rotateY(a), { c: 0xffffff, uvMul: [1, 1] });
    }
    R.add('blur', G.cyl(1.95, 1.95, 0.015, 36), { p: [0, 0.01, 0] });
    R.build(rot);
  }
  // ---- side drone hatches (hinged at the top edge)
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const h = bone('hatch' + n, hull, [s * 0.684, 0.858, -1.8]);
    const P = new Parts(0.6);
    P.add('paint', G.box(0.06, 0.64, 1.3, 0.02), { p: [s * 0.055, -0.31, 0], c: C.hullLt });
    P.add('hazard', G.box(0.065, 0.08, 1.24, 0.01), { p: [s * 0.058, -0.58, 0], c: 0xffffff, uvMul: [6, 1] });
    P.build(h);
  }
  // ---- bomb bay doors (hinged at the keel walls)
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const d = bone('door' + n, hull, [s * 0.66, -1.31, 0.2]);
    const P = new Parts(0.6);
    P.add('paint', G.box(0.64, 0.06, 2.36, 0.02), { p: [-s * 0.32, 0, 0], c: C.armor });
    P.add('hazard', G.box(0.1, 0.065, 2.3, 0.01), { p: [-s * 0.6, -0.003, 0], c: 0xffffff, uvMul: [1, 8] });
    P.build(d);
  }
  // ---- chin rotary cannon
  const ty = bone('turYaw', hull, [0, -0.9, 3.55]);
  {
    const P = new Parts(1);
    P.add('metal', G.cyl(0.44, 0.5, 0.22, 18), { c: C.dark });
    P.add('metal', G.bolts(0.44, 10, 0.03, 0.03), { p: [0, -0.1, 0], c: C.bare });
    P.build(ty);
  }
  const tp = bone('turPitch', ty, [0, -0.3, 0]);
  {
    const P = new Parts(1);
    P.add('metal', G.sphere(0.34, 16, 12), { c: C.steel });
    P.pair('paint', () => G.box(0.1, 0.42, 0.62, 0.03), { p: [0.33, 0, 0.05], c: C.armor });
    P.add('metal', G.box(0.32, 0.3, 0.4, 0.04), { p: [0, -0.02, 0.32], c: C.dark });
    P.add('metal', G.box(0.18, 0.18, 0.6, 0.03), { p: [-0.28, -0.12, -0.05], c: C.olive });
    P.build(tp);
  }
  const gun = bone('gun', tp, [0, -0.02, 0.5]);
  {
    const P = new Parts(1);
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU; P.add('metal', G.cyl(0.04, 0.04, 1.05, 8), { p: [Math.cos(a) * 0.1, Math.sin(a) * 0.1, 0.55], r: [Math.PI / 2, 0, 0], c: C.dark }); }
    P.add('metal', G.cyl(0.17, 0.17, 0.08, 14), { p: [0, 0, 0.45], r: [Math.PI / 2, 0, 0], c: C.steel });
    P.add('metal', G.cyl(0.16, 0.16, 0.06, 14), { p: [0, 0, 0.98], r: [Math.PI / 2, 0, 0], c: C.steel });
    P.add('metal', G.cyl(0.08, 0.12, 0.2, 10), { p: [0, 0, 0.05], r: [Math.PI / 2, 0, 0], c: C.black });
    P.build(gun);
  }
  return root;
}

export class StormcrowRig extends SkyRig {
  constructor() {
    super('stormcrow', buildStormcrow);
    const B = this.B;
    this.recolor('g_white', 0xffe6c0, 2.6);
    this.hitboxes = [
      hb(B.hull, 0, 0.1, 4.3, 0.85, 'body'), hb(B.hull, 0, 0.15, 2.6, 1.05, 'body'), hb(B.hull, 0, 0.15, 0.8, 1.1, 'body'),
      hb(B.hull, 0, 0.05, -1.0, 1.05, 'body'), hb(B.hull, 0, 0.15, -2.8, 0.95, 'body'), hb(B.hull, 0, 0.35, -4.6, 0.75, 'body'),
      hb(B.hull, 1.95, 0.2, 0.1, 0.7, 'body'), hb(B.hull, -1.95, 0.2, 0.1, 0.7, 'body'),
      hb(B.nacL, 0, 0.0, 0, 0.6, 'limb'), hb(B.nacL, 0, 0.85, 0, 0.5, 'limb'),
      hb(B.nacR, 0, 0.0, 0, 0.6, 'limb'), hb(B.nacR, 0, 0.85, 0, 0.5, 'limb'),
      hb(B.hull, 1.05, -0.15, -4.6, 0.72, 'rear'), hb(B.hull, -1.05, -0.15, -4.6, 0.72, 'rear'),
      hb(B.hull, 1.05, -0.1, -3.15, 0.56, 'body'), hb(B.hull, -1.05, -0.1, -3.15, 0.56, 'body'),
      hb(B.hull, 0, 0.0, 5.1, 0.5, 'body'),
      hb(B.turPitch, 0, 0, 0.35, 0.45, 'limb'),
    ];
    this.muzzles = [bone('mz', B.turPitch, [0, -0.02, 1.6])];
    this.eyes = B.eye;
    B.hatchL.rotation.z = 0.42; B.hatchR.rotation.z = -0.42;
    B.rotL.visible = B.rotR.visible = false; // keep the rotor discs out of the automatic limb-hitbox fit
    this.flashM = makeFlash(0xffb040, 0.24, 4); this.flashM.position.set(0, -0.02, 1.62); B.turPitch.add(this.flashM);
    this.nac = 0; this.rpm = 1; this.spinA = 0; this.bay = 0; this.hatch = 0; this.pods = 0;
    this.gunA = 0; this.gunRate = 0; this.kick = 0; this.flashT = 0; this.tYaw = 0; this.tPitch = 0.3;
    this.dive = 0; this.sumT = -1; this.stag = 0;
    this.sparks = this.fx('spark', 60);
    this.smokeP = null; this.fireP = null;
    this.deathDuration = 6;
  }
  summon() { this.sumT = 0; }
  onAttack() { this.kick = 1; this.flashT = 0.06; this.gunRate = Math.max(this.gunRate, 30); }
  onPhase(k) {
    const B = this.B;
    if (k === 1) {
      this.detach(B.panL, 2.5, 3, 1, 3, 1, 5, 0.12);
      this.detach(B.panR, -3, 2.5, -0.5, -2, 4, 3, 0.12);
      this.smokeP = this.fx('smoke', 50);
      this.emitOn(this.sparks, B.hull, 30, { spread: 3, up: 3, life: 0.6, color: [1, 0.7, 0.3] }, 1.9, 0.5, 0);
      this.emitOn(this.sparks, B.hull, 30, { spread: 3, up: 3, life: 0.6, color: [1, 0.7, 0.3] }, -1.9, 0.5, 0);
    }
    if (k === 2) this.fireP = this.fx('fire', 40);
  }
  animate(dt, a) {
    const B = this.B, t = this.time;
    this.flight(dt, a, { bankK: 0.22, pitchK: 0.035, maxBank: 0.5, maxPitch: 0.18 });
    const stun = a.stunned || a.state === 'stunned' ? 1 : 0, fl = this.flinchAmt();
    const strafe = moveStage(a, 'strafe'), barrage = moveStage(a, 'barrage'), summonM = moveStage(a, 'summon');
    const intro = a.move === 'intro' ? clamp(a.moveT || 0, 0, 1) : 1;
    const stagger = a.move === 'stagger' ? 1 - clamp(a.moveT || 0, 0, 1) : 0;
    const mt = clamp(a.moveT || 0, 0, 1);
    // ---- body: bob, bank, pitch (nose dips into the strafing run)
    const diveT = strafe === 1 ? smooth(mt * 1.6) * 0.2 : strafe === 2 ? 0.12 : 0;
    this.dive = damp(this.dive, diveT, 4, dt);
    this.stag = damp(this.stag, stagger, 10, dt);
    const shk = this.stag * 0.12 + stun * 0.04;
    B.hull.position.set(noise1(t * 9) * shk, Math.sin(t * 1.3) * 0.12 + (1 - intro) * -0.6 + noise1(t * 11 + 3) * shk, 0);
    B.hull.rotation.set(
      this.tilt.x + this.dive + Math.sin(t * 0.8) * 0.02 - fl * 0.06 + noise1(t * 13) * shk * 1.5,
      noise1(t * 0.3) * 0.03,
      this.bank.x + Math.sin(t * 0.55) * 0.03 + noise1(t * 10 + 7) * shk * 2.5);
    // ---- nacelles: hover = vertical, tilt forward with speed / strafe
    let nT = clamp((a.moving ? a.speed || 0 : 0) / 7, 0, 1) * 0.85;
    if (strafe === 1) nT = lerp(nT, 1.3, smooth(mt * 1.5)); else if (strafe === 2) nT = 1.45;
    if (a.move === 'intro') nT = lerp(1.5, 0, smooth(mt * 1.4));
    this.nac = damp(this.nac, nT, 3, dt);
    B.nacL.rotation.set(this.nac + this.bank.x * 0.15, 0, 0);
    B.nacR.rotation.set(this.nac - this.bank.x * 0.15 + (this.phase >= 1 ? noise1(t * 6) * 0.04 : 0), 0, 0);
    // ---- rotors
    B.rotL.visible = B.rotR.visible = true;
    this.rpm = damp(this.rpm, a.move === 'intro' ? smooth(mt * 1.3) : 1, 2.5, dt);
    this.spinA += dt * (4 + 26 * this.rpm) * (stun ? 0.7 : 1);
    B.rotL.rotation.y = this.spinA; B.rotR.rotation.y = -this.spinA * 1.03;
    // ---- bomb bay
    const bayT = strafe === 1 ? smooth((mt - 0.25) * 2.5) : strafe === 2 ? 1 : 0;
    this.bay = damp(this.bay, bayT, 6, dt);
    B.doorL.rotation.z = this.bay * 1.55; B.doorR.rotation.z = -this.bay * 1.55;
    // ---- drone hatches (summon move or summon() one-shot)
    let hT = summonM ? (summonM === 1 ? smooth(mt * 2) : 1) : 0;
    if (this.sumT >= 0) { this.sumT += dt; hT = Math.max(hT, this.sumT < 1.6 ? 1 : 0); if (this.sumT > 2.2) this.sumT = -1; }
    this.hatch = damp(this.hatch, hT, 6, dt);
    B.hatchL.rotation.z = 0.42 + this.hatch * 1.3; B.hatchR.rotation.z = -0.42 - this.hatch * 1.3;
    // ---- rocket pods charge glow
    const podT = barrage === 1 ? 0.4 + mt * 2.4 + Math.sin(t * 30) * 0.3 * mt : barrage === 2 ? (Math.sin(t * 45) > 0 ? 3 : 0.6) : 0.25;
    this.pods = damp(this.pods, podT, 10, dt);
    this.inst.setGlow(this.pods, 'g_amber');
    // ---- chin cannon tracks the target, barrels spin up in windup / attack
    this.tYaw = damp(this.tYaw, clamp(a.aimYaw || 0, -1.6, 1.6), 4, dt);
    this.tPitch = damp(this.tPitch, clamp(-(a.aimPitch || 0) - this.dive - this.tilt.x, -0.2, 1.35), 4, dt);
    B.turYaw.rotation.y = this.tYaw; B.turPitch.rotation.x = this.tPitch;
    const spinUp = a.state === 'windup' ? 8 + this.windP * 20 : a.state === 'attack' ? 30 : 0;
    this.gunRate = damp(this.gunRate, spinUp, 3, dt);
    this.gunA += this.gunRate * dt; B.gun.rotation.z = this.gunA;
    this.kick = Math.max(0, this.kick - dt * 8);
    B.gun.position.z = 0.5 - this.kick * 0.1;
    this.flashT -= dt; this.flashM.visible = this.flashT > 0; if (this.flashM.visible) this.flashM.scale.setScalar(0.8 + Math.random() * 0.6);
    // ---- glows: optic, engines
    const boot = a.move === 'intro' ? (mt < 0.5 ? (Math.random() < 0.5 ? 0.1 : 1) * mt * 2 : 1) : 1;
    this.inst.setGlow(stun ? Math.random() * 1.3 : boot * (0.95 + 0.15 * Math.sin(t * 3) + (a.state === 'windup' ? this.windP * 0.6 : 0) + (strafe ? 0.5 : 0)), 'g_red');
    const red = this.phase >= 2;
    const hot = red ? 1.6 + 0.35 * Math.sin(t * 17) + noise1(t * 8) * 0.25 : this.phase >= 1 ? 1.15 + 0.1 * Math.sin(t * 9) : 0.9 + 0.08 * Math.sin(t * 7);
    this.inst.setGlow((strafe === 2 ? hot * 1.3 : hot) * (stun ? Math.random() : 1), 'g_hot');
    this.inst.setGlow(0.8 + (a.moving ? 0.4 : 0) + (red ? 0.6 : 0) + (strafe ? 0.6 : 0), 'g_orange');
    this.inst.setGlow(0.3 + this.hatch * 2.2, 'g_white');
    // ---- damage fx
    if (this.smokeP && Math.random() < dt * 22) this.emitOn(this.smokeP, B.nacR, 1, { spread: 0.3, up: 0.3, life: 2.2, color: [0.17, 0.16, 0.16], jitter: 0.3 }, 0, -0.6, 0);
    if (this.fireP && Math.random() < dt * 26) { const s = Math.random() < 0.5 ? 1 : -1; this.emitOn(this.fireP, B.hull, 1, { spread: 0.3, up: 0.4, life: 0.5, color: [1, 0.45, 0.12], jitter: 0.3 }, s * 1.05, 0.1, -5.1); }
    if (this.phase >= 1 && Math.random() < dt * (this.phase >= 2 ? 4 : 1.5)) this.emitOn(this.sparks, B.hull, 6, { spread: 1.5, up: 1, life: 0.4, color: [1, 0.75, 0.4] }, (Math.random() < 0.5 ? 1 : -1) * 1.9, 0.45, 0);
    if ((stagger > 0.4 || stun) && Math.random() < dt * 12) this.emitOn(this.sparks, B.hull, 8, { spread: 2, up: 2, life: 0.5, color: [1, 0.8, 0.5] }, (Math.random() - 0.5) * 2, 0.5, (Math.random() - 0.5) * 6);
  }
  onDie() {
    this.setupFall(0);
    this.fallV = 0.6; this.landed = false; this.crashH = 1.0;
    this.embers = this.fx('ember', 120);
    this.smokeD = this.fx('smokebig', 40);
    this.fireD = this.fx('firebig', 40);
    this.brokeNac = false;
  }
  deathUpdate(dt, t) {
    const B = this.B;
    this.spinA += dt * 26 * Math.max(0.15, 1 - t * 0.3);
    B.rotL.rotation.y = this.spinA;
    if (!this.brokeNac && t > 0.35) {
      this.brokeNac = true;
      this.emitOn(this.embers, B.nacR, 40, { spread: 5, up: 4, life: 0.9 });
      this.emitOn(this.fireD, B.nacR, 6, { spread: 1, up: 1, life: 0.6, color: [1, 0.5, 0.15], jitter: 0.6 });
      this.wreck.add(B.nacR, _v.set(-4, 3, 1), _w.set(3, 6, 5), 0.7, { bounce: 0.25 });
      this.onStep?.(3, true);
    }
    if (!this.landed) {
      if (Math.random() < dt * 14) this.emitOn(this.smokeD, B.hull, 1, { spread: 0.4, up: 0.5, life: 2.6, color: [0.13, 0.12, 0.12], jitter: 0.6 }, 0, 0.3, -2);
      if (Math.random() < dt * 20) this.emitOn(this.fireD, B.hull, 1, { spread: 0.4, up: 0.5, life: 0.5, color: [1, 0.5, 0.15], jitter: 0.6 }, -1.2, 0.3, 0.2);
      if (Math.random() < dt * 4) this.emitOn(this.embers, B.hull, 14, { spread: 3, up: 2, life: 0.7 }, (Math.random() - 0.5) * 2, 0.3, (Math.random() - 0.5) * 8);
      if (this.fall(dt, { g: 11, spin: 2.6, tumbleX: 0.35, tumbleZ: -0.7, drift: 3 })) {
        this.onStep?.(4, true);
        this.emitOn(this.embers, B.hull, 100, { spread: 9, up: 8, life: 1.4 });
        this.emitOn(this.fireD, B.hull, 12, { spread: 3, up: 2, life: 0.9, color: [1, 0.5, 0.15], jitter: 2.5 });
        this.emitOn(this.smokeD, B.hull, 12, { spread: 3, up: 2, life: 3.5, color: [0.22, 0.2, 0.19], jitter: 3 });
        const fd = this._fallDir;
        this.wreck.add(B.nacL, _v.set(fd.x * 3 + 4, 5, fd.z * 3), _w.set(4, 3, 5), 0.6, { bounce: 0.25 });
        this.wreck.add(B.turYaw, _v.set(fd.x * 4, 4, fd.z * 4 + 3), _w.set(5, 2, 3), 0.4);
        this.wreck.add(B.doorL, _v.set(2, 6, -1), _w.set(4, 1, 6), 0.08);
        this.wreck.add(B.hatchR, _v.set(-3, 5, 1), _w.set(2, 5, 3), 0.08);
      }
    } else {
      const lt = t - this.landT;
      this.body.rotation.x = damp(this.body.rotation.x, 0.08, 4, dt);
      this.body.rotation.z = damp(this.body.rotation.z, -0.35, 4, dt);
      if (Math.random() < dt * 22) this.emitOn(this.fireD, B.hull, 1, { spread: 0.5, up: 1.4, life: 0.8, color: [1, 0.42, 0.12], jitter: 1.2 }, (Math.random() - 0.5) * 1.5, 0.4, (Math.random() - 0.5) * 7);
      if (Math.random() < dt * 9) this.emitOn(this.smokeD, B.hull, 1, { spread: 0.6, up: 2.2, life: 3, color: [0.15, 0.14, 0.14], jitter: 1.5 }, 0, 0.6, -1);
      if (lt > 0.6 && !this.pop) { this.pop = true; this.onStep?.(3, true); this.emitOn(this.embers, B.hull, 50, { spread: 6, up: 6, life: 1.1 }, 0, 0.3, -3.5); }
      if (lt > 2.6) { this.body.position.y -= dt * 0.8; for (const it of this.wreck.items) it.obj.position.y -= dt * 0.8; }
      if (lt > 3.6) this.deathDone = true;
    }
    this.inst.setGlow(this.landed ? Math.max(0, 1.4 - (t - this.landT) * 0.5) : 1.6 + Math.random(), 'g_hot');
    this.inst.setGlow(t < 1.5 ? (Math.random() < 0.5 ? 0.1 : 1.5) : 0, 'g_red');
    this.inst.setGlow(Math.max(0, 1 - t * 0.6), 'g_orange');
    this.inst.setGlow(0, 'g_amber');
    this.inst.setScorch(clamp(t * 0.2, 0, 0.65));
    this.flashM.visible = false;
    if (t > 10) this.deathDone = true;
  }
}
