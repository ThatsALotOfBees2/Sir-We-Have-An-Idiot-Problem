// "Gatecrusher" boss: ~9.5 m tracked siege ram in worn hazard ochre / gunmetal / black. Two huge tracks
// (instanced tread links scroll around sprocket + idler loops, road wheels spin, differential on turns), a
// massive hydraulic battering ram (central rod + twin side rams) whose spiked head sits in the notch of a
// three-layer chevron PLOUGH. The V-twin engine block (weak spot 'core') sits on the front deck behind the
// plough's top plate; setPhase(1) blows the plough plates off and exposes the glowing engine; setPhase(2)
// blows the rear armour off (radiators glow), exhausts redline and it smokes for the rest of the fight.
// Twin exhaust stacks behind the engine belch fire (field move), rocket pods on the rear deck raise
// (barrage, muzzles[1]), the ram punches on the melee attack (muzzles[0] = ram face).
import * as THREE from 'three';
import { G, Parts, bone, hb, clamp, lerp, smooth, damp, spring, easeIn, easeOut, noise1, bump, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { makeFlash, emitAt } from '../expansion/bosses_common.js';
import { PhaseDebris, pivotPose } from './fortress_common.js';

const C = {
  ochre: 0x8a6a22, ochreDk: 0x66501a, gun: 0x3d4147, gunLt: 0x5b6168, dark: 0x232529, bare: 0x9aa0a6,
  black: 0x131416, rust: 0x6e3a20, tread: 0x37373a, chrome: 0xc8ccd0, slot: 0x0b0b0c,
};
const TX = 2.0, CZ = 3.3, CY = 0.92, R = 0.86, NLINK = 50;
const PERIM = 4 * CZ + TAU * R;
const WHEEL_Z = [-2.5, -1.5, -0.5, 0.5, 1.5, 2.5], WHEEL_R = 0.45, WHEEL_Y = 0.56;
const RAM_Y = 1.4, RAM_REST = 3.35, RAM_BACK = 3.05, RAM_OUT = 5.4;
const RACK_TUBES = [];
for (const s of [1, -1]) for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) RACK_TUBES.push([s * 1.25 + (c - 1) * 0.32, 0.27 + r * 0.34]);
const STACKS = [[0.78, 1.15], [-0.78, 1.15]];
const STACK_TOP = 5.32;

let LINK_GEO = null, WHEEL_GEO = null, SPROCKET_GEO = null;
function bake(fn) {
  const tmp = new THREE.Group(); const P = new Parts(2); fn(P); P.build(tmp);
  const g = tmp.children[0].geometry; g.userData.shared = true; return g;
}
function sharedGeos() {
  if (LINK_GEO) return;
  LINK_GEO = bake((P) => {
    P.add('metal', G.sharp(1.12, 0.1, 0.34), { c: C.tread });
    P.add('metal', G.sharp(1.08, 0.08, 0.08), { p: [0, 0.08, 0.06], c: C.tread });
    P.add('metal', G.sharp(0.5, 0.06, 0.1), { p: [0, 0.08, -0.08], c: C.tread });
    for (const x of [-0.2, 0.2]) P.add('metal', G.sharp(0.08, 0.14, 0.16), { p: [x, -0.1, 0], c: C.bare });
  });
  WHEEL_GEO = bake((P) => {
    P.add('metal', G.lathe([[0, -0.34], [0.36, -0.34], [WHEEL_R, -0.28], [WHEEL_R, 0.28], [0.36, 0.34], [0.0, 0.34]], 22), { r: [0, 0, Math.PI / 2], c: C.dark });
    P.add('metal', G.cyl(0.18, 0.18, 0.74, 12), { r: [0, 0, Math.PI / 2], c: C.gun });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; P.add('metal', G.cyl(0.04, 0.04, 0.72, 6), { p: [0, Math.cos(a) * 0.26, Math.sin(a) * 0.26], r: [0, 0, Math.PI / 2], c: C.bare }); }
  });
  SPROCKET_GEO = bake((P) => {
    P.add('metal', G.cyl(0.74, 0.74, 0.8, 24), { r: [0, 0, Math.PI / 2], c: C.gun });
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; P.add('metal', G.sharp(0.7, 0.16, 0.14), { p: [0, Math.cos(a) * 0.79, Math.sin(a) * 0.79], r: [a, 0, 0], c: C.dark }); }
    P.add('metal', G.cyl(0.3, 0.3, 0.9, 14), { r: [0, 0, Math.PI / 2], c: C.bare });
    for (const x of [-0.42, 0.42]) P.add('metal', G.bolts(0.22, 8, 0.035, 0.06), { p: [x, 0, 0], r: [0, 0, Math.PI / 2], c: C.ochre });
  });
}

function buildCrusher() {
  const root = new THREE.Group();
  const hull = bone('hull', root);
  {
    const P = new Parts(0.4);
    // lower hull between the tracks + upper hull / sponsons over them
    P.add('metal', G.box(2.8, 1.5, 7.1, 0.1), { p: [0, 1.28, -0.15], c: C.gun });
    P.add('paint', G.extrude([[-4.1, 1.9], [3.55, 1.9], [3.75, 2.2], [3.35, 2.82], [-3.7, 2.82], [-4.18, 2.35]], 5.5, 0.08, 2), { r: [0, -Math.PI / 2, 0], c: C.ochre });
    P.add('paint', G.box(5.3, 0.14, 7.4, 0.04), { p: [0, 2.83, -0.3], c: C.ochreDk });
    P.add('metal', G.box(5.6, 0.1, 7.8, 0.03), { p: [0, 1.92, -0.25], c: C.dark });
    // side skirts over the upper track run, hazard lower edge
    for (const s of [1, -1]) {
      for (const [z, w] of [[2.3, 2.3], [0, 2.2], [-2.3, 2.3]]) {
        P.add('paint', G.plate(w, 0.85, 0.12, 0.12), { p: [s * 2.8, 1.62, z], r: [0, Math.PI / 2, 0], c: z === 0 ? C.ochreDk : C.ochre });
        for (const zz of [-w / 2 + 0.18, w / 2 - 0.18]) P.add('metal', G.cyl(0.04, 0.04, 0.06, 8), { p: [s * 2.87, 1.92, z + zz], r: [0, 0, Math.PI / 2], c: C.bare });
      }
      P.add('hazard', G.box(0.04, 0.16, 6.9, 0.01), { p: [s * 2.87, 1.28, 0], c: 0xffffff, uvMul: [20, 1] });
      // track frame + return rollers + axle hubs
      P.add('metal', G.box(0.3, 0.5, 6.4, 0.06), { p: [s * 1.5, 0.95, 0], c: C.dark });
      for (const z of [-1.6, 0, 1.6]) P.add('metal', G.cyl(0.16, 0.16, 0.4, 10), { p: [s * TX, CY + R - 0.18, z], r: [0, 0, Math.PI / 2], c: C.gun });
      P.add('metal', G.box(0.9, 0.9, 0.5, 0.08), { p: [s * 2.0, 1.95, -3.95], c: C.gun });
      P.add('metal', G.box(0.9, 0.7, 0.5, 0.08), { p: [s * 2.0, 2.0, 3.55], c: C.gun });
      // mud flaps at the rear
      P.add('metal', G.box(1.1, 0.7, 0.05, 0.02), { p: [s * 2.0, 1.3, -4.3], r: [0.15, 0, 0], c: C.black });
    }
    // deck greebles: hatches, rails, tool racks, spare links
    P.add('metal', G.cyl(0.45, 0.48, 0.12, 18), { p: [1.7, 2.92, -0.6], c: C.gun });
    P.add('metal', G.box(1.0, 0.1, 0.8, 0.03), { p: [-1.7, 2.92, -1.2], c: C.gun });
    for (const s of [1, -1]) P.add('metal', G.box(0.06, 0.1, 3.6, 0.02), { p: [s * 2.55, 3.0, -1.0], c: C.bare });
    for (let i = 0; i < 4; i++) P.add('metal', G.sharp(1.0, 0.08, 0.3), { p: [1.75, 2.95 + i * 0.0, 0.2 + i * 0.36], r: [0, 0, 0.02], c: C.tread });
    // engine bay: side cheeks with louvres + firewall
    for (const s of [1, -1]) {
      P.add('paint', G.box(0.2, 1.4, 1.9, 0.05), { p: [s * 1.3, 3.5, 2.25], c: C.ochre });
      for (let i = 0; i < 5; i++) P.add('metal', G.box(0.06, 0.08, 1.5, 0.01), { p: [s * 1.41, 3.0 + i * 0.22, 2.25], r: [s * 0.4, 0, 0], c: C.dark });
    }
    P.add('metal', G.box(2.6, 1.6, 0.18, 0.04), { p: [0, 3.55, 1.25], c: C.dark });
    P.add('metal', G.box(2.4, 0.12, 1.9, 0.03), { p: [0, 2.92, 2.25], c: C.gun });
    // plough frame (stays after the plates are gone): ribs + struts + top beam
    for (const x of [-2.1, -1.1, 1.1, 2.1]) {
      P.add('metal', G.box(0.18, 3.0, 0.22, 0.04), { p: [x, 2.3, 3.75 + (Math.abs(x) > 1.5 ? -0.25 : 0)], r: [-0.3, 0, 0], c: C.dark });
      P.add('metal', G.box(0.14, 0.14, 1.0, 0.03), { p: [x, 3.0, 3.35], r: [0.5, 0, 0], c: C.gun });
    }
    P.add('metal', G.box(4.6, 0.2, 0.25, 0.04), { p: [0, 3.75, 3.4], c: C.dark });
    P.add('metal', G.box(5.0, 0.25, 0.3, 0.05), { p: [0, 0.75, 4.05], c: C.dark });
    // ram sleeve + side ram sleeves
    P.add('metal', G.cyl(0.52, 0.52, 3.0, 22), { p: [0, RAM_Y, 1.85], r: [Math.PI / 2, 0, 0], c: C.dark });
    for (const z of [0.6, 1.8, 3.0]) P.add('metal', G.cyl(0.6, 0.6, 0.14, 22), { p: [0, RAM_Y, z], r: [Math.PI / 2, 0, 0], c: C.gun });
    P.add('metal', G.bolts(0.56, 12, 0.04, 0.05), { p: [0, RAM_Y, 3.31], r: [Math.PI / 2, 0, 0], c: C.bare });
    for (const s of [1, -1]) P.add('metal', G.cyl(0.2, 0.2, 2.0, 12), { p: [s * 0.95, RAM_Y + 0.15, 2.3], r: [Math.PI / 2, 0, 0], c: C.gun });
    // exhaust stacks with heat shields
    for (const [x, z] of STACKS) {
      P.add('metal', G.cyl(0.24, 0.28, STACK_TOP - 2.9, 16), { p: [x, (STACK_TOP + 2.9) / 2, z], r: [-0.06, 0, 0], c: C.dark });
      P.add('metal', G.lathe([[0.22, 0], [0.32, 0.05], [0.33, 0.3], [0.26, 0.34], [0.22, 0.3]], 16), { p: [x, STACK_TOP - 0.3, z - 0.15], r: [-0.06, 0, 0], c: C.gunLt });
      P.add('paint', G.cyl(0.33, 0.33, 1.0, 14, true), { p: [x, 3.9, z - 0.06], r: [-0.06, 0, 0], c: C.ochreDk });
      for (const y of [3.45, 4.35]) P.add('metal', G.torus(0.34, 0.03, 5, 16), { p: [x, y, z - 0.06], r: [Math.PI / 2 - 0.06, 0, 0], c: C.bare });
      P.add('dark', G.hose([[x * 0.6, 3.4, 1.7], [x * 0.9, 3.2, 1.45], [x, 3.0, z]], 0.12, 8), { c: C.black });
    }
    // armoured cab (left front) + spotlight / sensor mast (right)
    P.add('paint', G.box(1.15, 1.0, 1.5, 0.1), { p: [-1.85, 3.35, 0.95], c: C.ochre });
    P.add('paint', G.box(1.2, 0.12, 1.55, 0.03), { p: [-1.85, 3.9, 0.95], c: C.ochreDk });
    P.add('metal', G.box(0.95, 0.24, 0.12, 0.03), { p: [-1.85, 3.45, 1.72], c: C.black });
    P.add('metal', G.box(1.0, 0.06, 0.25, 0.02), { p: [-1.85, 3.62, 1.76], c: C.gun });
    P.add('metal', G.cyl(0.02, 0.02, 1.2, 5), { p: [-2.25, 4.5, 0.5], c: C.bare });
    P.add('metal', G.cyl(0.05, 0.06, 0.9, 8), { p: [1.9, 3.35, 1.2], c: C.gun });
    P.add('metal', G.box(0.7, 0.3, 0.3, 0.05), { p: [1.9, 3.85, 1.25], c: C.dark });
    // rear: radiator recess (hidden behind the rear plates until phase 2) + towing eyes
    P.add('metal', G.box(2.6, 1.3, 0.1, 0.03), { p: [0, 1.6, -3.7], c: C.slot });
    for (let i = 0; i < 6; i++) P.add('metal', G.box(2.5, 0.05, 0.12, 0.01), { p: [0, 1.05 + i * 0.22, -3.84], r: [-0.5, 0, 0], c: C.gun });
    for (const s of [1, -1]) P.add('metal', G.torus(0.14, 0.05, 6, 12), { p: [s * 0.9, 0.7, -3.8], c: C.bare });
    // rear deck: rack cradle + centre radiator grille housing
    P.add('metal', G.box(3.6, 0.2, 2.4, 0.05), { p: [0, 2.95, -2.6], c: C.gun });
    P.add('metal', G.box(0.7, 0.5, 2.0, 0.05), { p: [0, 3.1, -2.5], c: C.dark });
    P.decal(0, 0.9, 0.9, { p: [2.875, 1.62, 1.2], r: [0, Math.PI / 2, 0] });
    P.decal(0, 0.9, 0.9, { p: [-2.875, 1.62, 1.2], r: [0, -Math.PI / 2, 0] });
    P.decal(6, 0.8, 0.8, { p: [2.875, 1.62, -1.1], r: [0, Math.PI / 2, 0] });
    P.decal(13, 0.7, 0.7, { p: [-2.875, 1.62, -1.1], r: [0, -Math.PI / 2, 0] });
    P.decal(14, 0.55, 0.55, { p: [-1.85, 3.35, 1.71], s: 1 });
    P.decal(3, 0.6, 0.6, { p: [1.32, 3.5, 2.6], r: [0, Math.PI / 2, 0], s: [1, 1, 1] });
    P.build(hull);
    const Rd = new Parts(1);
    Rd.add('g_red', G.box(0.8, 0.07, 0.03, 0.01), { p: [-1.85, 3.45, 1.79] });
    for (const x of [-2.05, -1.65]) Rd.add('g_red', G.cyl(0.06, 0.06, 0.02, 10), { p: [x, 3.45, 1.8], r: [Math.PI / 2, 0, 0] });
    for (const s of [1, -1]) Rd.add('g_red', G.cyl(0.09, 0.09, 0.02, 12), { p: [s * 2.45, 2.55, 3.33], r: [Math.PI / 2, 0, 0] });
    Rd.add('g_red', G.box(0.5, 0.1, 0.02, 0.01), { p: [1.9, 3.85, 1.41] });
    Rd.build(hull);
    const O = new Parts(1);
    for (const [x, z] of STACKS) O.add('g_orange', G.cyl(0.21, 0.21, 0.04, 14), { p: [x, STACK_TOP - 0.06, z - 0.17], r: [-0.06, 0, 0] });
    O.add('g_orange', G.box(2.4, 1.15, 0.04, 0.01), { p: [0, 1.6, -3.78] });
    for (let i = 0; i < 5; i++) O.add('g_orange', G.box(0.5, 0.04, 0.12, 0.01), { p: [0, 3.36, -3.3 + i * 0.36] });
    O.build(hull);
  }
  bone('eye', hull, [-1.85, 3.45, 1.8]);
  bone('trackRoot', hull);
  // ---- plough plates (phase 1) — chevron halves, origin at their centre
  const plows = [
    ['plowHi', [0, 3.45, 3.62], 1.75, 2.6, 1.3, -0.42, 0.26],
    ['plowMid', [0, 2.15, 4.02], 1.25, 1.75, 1.67, -0.32, 0.3],
    ['plowLo', [0, 1.05, 4.32], 1.2, 1.75, 1.67, -0.2, 0.3],
  ];
  for (const [n, p, h, w, xo, tilt, yaw] of plows) {
    const b = bone(n, hull, p);
    const P = new Parts(0.4);
    P.pair('paint', () => G.plate(w, h, 0.2, 0.16), { p: [xo, 0, 0], r: [tilt, yaw, 0], c: n === 'plowMid' ? C.ochreDk : C.ochre });
    P.pair('paint', () => G.box(w - 0.3, 0.1, 0.1, 0.02), { p: [xo, h / 2 - 0.12, 0.08], r: [tilt, yaw, 0], c: C.gun });
    for (const k of [-0.3, 0.3]) P.pair('paint', () => G.cyl(0.05, 0.05, 0.08, 8), { p: [xo + k * w, -h / 2 + 0.15, 0.12], r: [tilt + Math.PI / 2, yaw, 0], c: C.bare });
    if (n === 'plowLo') for (let i = 0; i < 4; i++) P.pair('paint', () => G.taper(0.04, 0.26, 0.34, 0.04, 0.2), { p: [0.95 + i * 0.42, -h / 2 - 0.1, 0.1 - i * 0.08], r: [Math.PI + 0.4, yaw, 0], c: C.bare, flat: true });
    if (n === 'plowHi') P.add('paint', G.box(0.5, h * 0.9, 0.24, 0.05), { p: [0, 0, 0.1], r: [tilt, 0, 0], c: C.gun });
    if (n !== 'plowMid') P.pair('hazard', () => G.box(w - 0.2, 0.2, 0.05, 0.01), { p: [xo, n === 'plowLo' ? -h / 2 + 0.22 : h / 2 - 0.3, 0.11], r: [tilt, yaw, 0], c: 0xffffff, uvMul: [6, 1] });
    if (n === 'plowMid') for (let i = 0; i < 3; i++) P.pair('paint', () => G.box(0.4, 0.08, 0.04, 0.01), { p: [1.2 + i * 0.12, 0.1, 0.12], r: [tilt, yaw, -0.8], c: 0x1a1a1a });
    P.build(b);
  }
  // ---- engine block (weak spot)
  const en = bone('engine', hull, [0, 3.55, 2.3]);
  {
    const P = new Parts(0.4);
    P.add('metal', G.box(1.6, 0.9, 1.5, 0.08), { c: C.gun });
    for (const s of [1, -1]) {
      for (let i = 0; i < 4; i++) P.add('metal', G.box(0.5, 0.38, 0.32, 0.05), { p: [s * 0.55, 0.55, -0.54 + i * 0.36], r: [0, 0, -s * 0.55], c: C.gunLt });
      P.add('metal', G.cyl(0.07, 0.07, 1.5, 8), { p: [s * 0.82, 0.75, 0], r: [Math.PI / 2, 0, 0], c: C.bare });
    }
    P.add('metal', G.cyl(0.46, 0.46, 0.3, 20), { p: [0, 0.05, 0.85], r: [Math.PI / 2, 0, 0], c: C.dark });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; P.add('metal', G.box(0.7, 0.05, 0.04, 0.01), { p: [0, 0.05, 1.01], r: [0, 0, a], c: C.bare }); }
    P.add('metal', G.cyl(0.3, 0.3, 0.6, 14), { p: [0, 0.7, -0.3], r: [Math.PI / 2, 0, 0], c: C.dark });
    P.add('metal', G.box(1.2, 0.12, 0.2, 0.03), { p: [0, -0.4, 0.78], c: C.ochreDk });
    P.add('dark', G.hose([[0.4, 0.3, 0.8], [0.7, 0.0, 1.0], [0.9, -0.3, 0.7]], 0.07, 8), { c: C.black });
    P.add('dark', G.hose([[-0.4, 0.3, 0.8], [-0.7, 0.0, 1.0], [-0.9, -0.3, 0.7]], 0.07, 8), { c: C.black });
    P.build(en);
    const E = new Parts(1);
    for (const s of [1, -1]) E.add('g_hot', G.box(0.06, 0.1, 1.3, 0.01), { p: [s * 0.36, 0.38, 0], r: [0, 0, -s * 0.55] });
    E.add('g_hot', G.cyl(0.38, 0.38, 0.04, 18), { p: [0, 0.05, 0.98], r: [Math.PI / 2, 0, 0] });
    for (const s of [1, -1]) E.add('g_hot', G.box(0.05, 0.5, 1.2, 0.01), { p: [s * 0.81, -0.05, 0] });
    E.build(en);
  }
  // ---- battering ram
  const rm = bone('ram', hull, [0, RAM_Y, RAM_REST]);
  {
    const P = new Parts(0.4);
    P.add('metal', G.cyl(0.34, 0.34, 3.0, 18), { p: [0, 0, -1.2], r: [Math.PI / 2, 0, 0], c: C.chrome, keepUV: true });
    for (const s of [1, -1]) P.add('metal', G.cyl(0.11, 0.11, 2.2, 10), { p: [s * 0.95, 0.15, -0.75], r: [Math.PI / 2, 0, 0], c: C.chrome, keepUV: true });
    P.add('paint', G.box(1.55, 1.35, 0.8, 0.12), { p: [0, 0, 0.75], c: C.ochre });
    P.add('paint', G.box(1.7, 0.3, 0.6, 0.06), { p: [0, 0.6, 0.65], c: C.gun });
    P.add('paint', G.box(1.7, 0.3, 0.6, 0.06), { p: [0, -0.6, 0.65], c: C.gun });
    P.add('metal', G.box(1.45, 1.25, 0.14, 0.04), { p: [0, 0, 1.2], c: C.dark });
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
      P.add('metal', G.cone(0.17, 0.5, 8), { p: [(c - 1) * 0.45, (r - 0.5) * 0.6, 1.5], r: [Math.PI / 2, 0, 0], c: C.bare });
      P.add('metal', G.cyl(0.2, 0.2, 0.08, 8), { p: [(c - 1) * 0.45, (r - 0.5) * 0.6, 1.28], r: [Math.PI / 2, 0, 0], c: C.gun });
    }
    P.add('metal', G.cyl(0.45, 0.45, 0.2, 18), { p: [0, 0, 0.3], r: [Math.PI / 2, 0, 0], c: C.dark });
    P.add('hazard', G.box(1.57, 0.14, 0.82, 0.01), { p: [0, 0.32, 0.75], c: 0xffffff, uvMul: [6, 1] });
    P.add('hazard', G.box(1.57, 0.14, 0.82, 0.01), { p: [0, -0.32, 0.75], c: 0xffffff, uvMul: [6, 1] });
    P.build(rm);
  }
  bone('ramFace', rm, [0, 0, 1.6]);
  // ---- rocket racks (hinged at the rear)
  const rk = bone('racks', hull, [0, 3.05, -3.75]);
  {
    const P = new Parts(0.45);
    P.add('metal', G.cyl(0.12, 0.12, 3.6, 12), { r: [0, 0, Math.PI / 2], c: C.bare });
    for (const s of [1, -1]) {
      P.add('paint', G.box(1.15, 0.85, 2.0, 0.08), { p: [s * 1.25, 0.45, 1.15], c: C.ochre });
      P.add('paint', G.box(1.2, 0.1, 2.05, 0.03), { p: [s * 1.25, 0.9, 1.15], c: C.ochreDk });
      P.add('metal', G.box(1.05, 0.75, 0.08, 0.02), { p: [s * 1.25, 0.45, 2.16], c: C.dark });
      P.add('metal', G.box(0.2, 0.3, 1.2, 0.03), { p: [s * 0.55, 0.1, 0.6], c: C.gun });
    }
    for (const [x, y] of RACK_TUBES) P.add('metal', G.cyl(0.13, 0.13, 0.1, 10, true), { p: [x, y + 0.02, 2.2], r: [Math.PI / 2, 0, 0], c: C.bare });
    P.add('hazard', G.box(3.6, 0.08, 0.06, 0.01), { p: [0, 0.86, 2.18], c: 0xffffff, uvMul: [10, 1] });
    P.build(rk);
    const E = new Parts(1);
    for (const [x, y] of RACK_TUBES) E.add('g_amber', G.cyl(0.1, 0.1, 0.02, 10), { p: [x, y + 0.02, 2.17], r: [Math.PI / 2, 0, 0] });
    E.build(rk);
  }
  bone('rackMz', rk, [1.25, 0.45, 2.3]);
  // ---- rear armour plates (phase 2)
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const b = bone('rear' + n, hull, [s * 0.72, 1.6, -3.92]);
    const P = new Parts(0.4);
    P.add('paint', G.plate(1.42, 1.5, 0.18, 0.16), { r: [0.12, 0, 0], c: C.ochre });
    for (const y of [-0.45, 0.45]) P.add('paint', G.box(1.3, 0.1, 0.1, 0.02), { p: [0, y, -0.1], c: C.gun });
    for (const x of [-0.55, 0.55]) for (const y of [-0.6, 0.6]) P.add('paint', G.cyl(0.04, 0.04, 0.06, 8), { p: [x, y, -0.11], r: [Math.PI / 2, 0, 0], c: C.bare });
    P.add('paint', G.box(0.5, 0.36, 0.04, 0.01), { p: [s * 0.2, 0, -0.11], c: C.rust });
    P.build(b);
  }
  return root;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _x = new THREE.Vector3(1, 0, 0);
const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const PIV_REAR = new THREE.Vector3(0, 0.05, -4.1), PIV_FRONT = new THREE.Vector3(0, 0.05, 4.1);
const _lp = { z: 0, y: 0, a: 0 };
function loop(u, out) {
  u = ((u % PERIM) + PERIM) % PERIM;
  const L = 2 * CZ, A = Math.PI * R;
  if (u < L) { out.z = CZ - u; out.y = CY - R; out.a = Math.PI; return out; }
  u -= L;
  if (u < A) { const f = u / R; out.z = -CZ - R * Math.sin(f); out.y = CY - R * Math.cos(f); out.a = Math.atan2(-Math.sin(f), -Math.cos(f)); return out; }
  u -= A;
  if (u < L) { out.z = -CZ + u; out.y = CY + R; out.a = 0; return out; }
  u -= L;
  const f = u / R; out.z = CZ + R * Math.sin(f); out.y = CY + R * Math.cos(f); out.a = Math.atan2(Math.sin(f), Math.cos(f));
  return out;
}
const PHASE_HOT = [0.5, 1.8, 2.4];

export class GatecrusherRig extends HeavyRig {
  constructor() {
    super('gatecrusher', buildCrusher);
    sharedGeos();
    const B = this.B;
    const metal = this.inst.mats.bySlot.metal;
    this.links = new THREE.InstancedMesh(LINK_GEO, metal, NLINK * 2);
    this.wheels = new THREE.InstancedMesh(WHEEL_GEO, metal, WHEEL_Z.length * 2);
    this.sprockets = new THREE.InstancedMesh(SPROCKET_GEO, metal, 4);
    for (const m of [this.links, this.wheels, this.sprockets]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; B.trackRoot.add(m); }
    this.trackOff = [0, 0]; this.wheelRot = [0, 0];
    this._updateGear();
    this.hitboxes = [
      hb(B.engine, 0, 0.1, 0.3, 1.0, 'core'),
      hb(B.hull, -1.85, 3.45, 1.62, 0.42, 'head'),
      hb(B.plowHi, 1.25, 0, 0, 1.0, 'body'), hb(B.plowHi, -1.25, 0, 0, 1.0, 'body'),
      hb(B.plowMid, 1.6, -0.5, 0, 1.05, 'body'), hb(B.plowMid, -1.6, -0.5, 0, 1.05, 'body'),
      hb(B.ram, 0, 0, 0.8, 0.85, 'limb'),
      hb(B.racks, 1.25, 0.45, 1.15, 0.75, 'body'), hb(B.racks, -1.25, 0.45, 1.15, 0.75, 'body'),
    ];
    for (const s of [1, -1]) {
      for (const z of [-2.8, -0.9, 1.0]) this.hitboxes.push(hb(B.hull, s * 1.15, 2.1, z, 1.35, 'body'));
      for (const z of [-2.6, 0, 2.6]) this.hitboxes.push(hb(B.hull, s * TX, 0.9, z, 1.05, 'limb'));
    }
    this.muzzles = [B.ramFace, B.rackMz];
    this.eyes = B.eye;
    this.rackFlash = makeFlash(0xffa040, 0.25, 5); B.racks.add(this.rackFlash);
    this.debris = new PhaseDebris(this);
    this.phaseNow = 0;
    this.smoke = this.fx('smoke', 60);
    this.fire = null; this.sparks = null;
    this.prevYaw = null; this.vS = 0; this.rock = { x: 0, v: 0 }; this.roll = { x: 0, v: 0 }; this.jolt = { x: 0, v: 0 };
    this.ramZ = { x: RAM_REST, v: 0 }; this.punchT = -1; this.lift = 0; this.lean = 0; this.rev = 0; this.racksUp = 0; this.belch = 0;
    this.slamDone = false; this.barT = 0; this.barK = -1; this.rflashT = 1; this.lastMove = ''; this.stag = 0; this.puffT = 0;
    this.deathDuration = 5.0;
  }

  _updateGear() {
    for (let side = 0; side < 2; side++) {
      const x = side === 0 ? TX : -TX, off = this.trackOff[side];
      for (let i = 0; i < NLINK; i++) {
        loop(off + (i * PERIM) / NLINK, _lp);
        _q.setFromAxisAngle(_x, _lp.a);
        this.links.setMatrixAt(side * NLINK + i, _m.compose(_p.set(x, _lp.y, _lp.z), _q, _s));
      }
      const rot = this.wheelRot[side];
      for (let i = 0; i < WHEEL_Z.length; i++) {
        _q.setFromAxisAngle(_x, rot / WHEEL_R);
        this.wheels.setMatrixAt(side * WHEEL_Z.length + i, _m.compose(_p.set(x, WHEEL_Y, WHEEL_Z[i]), _q, _s));
      }
      for (let i = 0; i < 2; i++) {
        _q.setFromAxisAngle(_x, rot / 0.8);
        this.sprockets.setMatrixAt(side * 2 + i, _m.compose(_p.set(x, CY, i ? CZ : -CZ), _q, _s));
      }
    }
    this.links.instanceMatrix.needsUpdate = true; this.wheels.instanceMatrix.needsUpdate = true; this.sprockets.instanceMatrix.needsUpdate = true;
  }

  setPhase(i) {
    i = clamp(i | 0, 0, 2);
    while (this.phaseNow < i) { this.phaseNow++; this._breakPhase(this.phaseNow); }
  }

  _breakPhase(p) {
    const B = this.B;
    this.sparks ||= this.fx('spark', 160);
    this.fire ||= this.fx('fire', 60);
    if (p === 1) {
      const vel = { plowHi: [0, 4, 3.5], plowMid: [0, 2.5, 4], plowLo: [0, 1, 3] };
      for (const n of ['plowHi', 'plowMid', 'plowLo']) {
        if (B[n].parent !== B.hull) continue;
        const [x, y, z] = vel[n];
        this.debris.add(B[n], _v.set(x + (Math.random() - 0.5) * 1.5, y, z), _w.set(2.5 + Math.random(), (Math.random() - 0.5) * 2, (Math.random() - 0.5) * 2), 0.35);
      }
      emitAt(this, this.sparks, B.engine, 70, { spread: 5, up: 3, life: 0.9, color: [1, 0.75, 0.4] }, 0, 0, 1.2);
      emitAt(this, this.smoke, B.engine, 12, { spread: 1.5, up: 1.5, life: 2, color: [0.3, 0.28, 0.26], jitter: 1 }, 0, 0.3, 0.8);
    }
    if (p === 2) {
      for (const [n, s] of [['rearL', 1], ['rearR', -1]]) {
        if (B[n].parent !== B.hull) continue;
        this.debris.add(B[n], _v.set(s * 1.5, 2, -3), _w.set(-2, s, s * 1.5), 0.2);
      }
      emitAt(this, this.sparks, B.hull, 60, { spread: 4, up: 3, life: 0.9, color: [1, 0.7, 0.35] }, 0, 1.6, -3.9);
    }
  }

  onAttack() { this.punchT = 0; }

  animate(dt, a) {
    const B = this.B, t = this.time;
    const mv = a.move || '', st = a.moveStage || '', mt = clamp(a.moveT ?? 0, 0, 1);
    if (mv !== this.lastMove) { if (mv === 'stagger') this._staggerBurst(); this.lastMove = mv; }
    // ---- tracks (differential from yaw rate)
    const v = a.moving || a.state === 'walk' || mv === 'charge' && st === 'act' ? a.speed || 0 : 0;
    this.vS = damp(this.vS, v, 6, dt);
    const yaw = this.root.rotation.y;
    let wy = 0;
    if (this.prevYaw != null) { let d = yaw - this.prevYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); wy = clamp(d / Math.max(dt, 1e-4), -1.5, 1.5); }
    this.prevYaw = yaw;
    const spin = mv === 'charge' && st === 'tele' ? 1.5 * mt : 0; // tracks bite in place while revving
    const vl = this.vS - wy * TX + spin * Math.sin(t * 40) * 0.2, vr = this.vS + wy * TX + spin * Math.sin(t * 40 + 1) * 0.2;
    if (Math.abs(vl) + Math.abs(vr) > 1e-3) {
      this.trackOff[0] += vl * dt; this.trackOff[1] += vr * dt; this.wheelRot[0] += vl * dt; this.wheelRot[1] += vr * dt;
      this._updateGear();
    }
    // ---- move envelopes
    let liftT = 0, slam = 0;
    if (mv === 'ring') {
      if (st === 'tele') liftT = smooth(mt);
      else if (st === 'act') {
        liftT = mt < 0.12 ? 1 - easeIn(mt / 0.12) : 0;
        if (mt >= 0.12 && !this.slamDone) { this.slamDone = true; this._slam(); }
        slam = mt >= 0.12 ? Math.max(0, 1 - (mt - 0.12) / 0.5) : 0;
      }
    }
    if (!(mv === 'ring' && st === 'act')) this.slamDone = false;
    this.lift = mv === 'ring' ? liftT : damp(this.lift, 0, 4, dt);
    const revT = mv === 'intro' ? bump(mt, 0.3, 1) : mv === 'charge' ? (st === 'tele' ? 0.4 + mt * 0.6 : 1) : mv === 'field' ? (st === 'tele' ? mt : 1) : a.state === 'windup' ? 0.4 * this.windP : 0;
    this.rev = damp(this.rev, revT, 5, dt);
    const leanT = mv === 'charge' && st === 'act' ? 1 : 0;
    this.lean = damp(this.lean, leanT, leanT ? 6 : 2, dt);
    const rackT = mv === 'barrage' ? (st === 'tele' ? smooth(mt * 1.3) : 1) : 0;
    this.racksUp = damp(this.racksUp, rackT, rackT > this.racksUp ? 5 : 1.5, dt);
    const belchT = mv === 'field' ? (st === 'tele' ? mt * 0.5 : 1) : 0;
    this.belch = damp(this.belch, belchT, 6, dt);
    this.stag = mv === 'stagger' ? bump(mt, 0, 1) : damp(this.stag, 0, 5, dt);
    const intro = mv === 'intro' ? mt : 1;
    // ---- ram: retracts on the telegraph / windup, slams out on the charge act and on the melee punch
    let ramT = RAM_REST;
    if (mv === 'charge') ramT = st === 'tele' ? lerp(RAM_REST, RAM_BACK, smooth(mt * 2)) : RAM_OUT;
    else if (a.state === 'windup') ramT = lerp(RAM_REST, RAM_BACK, smooth(this.windP));
    if (this.punchT >= 0) {
      this.punchT += dt;
      ramT = this.punchT < 0.1 ? lerp(RAM_BACK, RAM_OUT, easeOut(this.punchT / 0.1)) : this.punchT < 0.45 ? RAM_OUT : RAM_REST;
      if (this.punchT >= 0.1 && this.punchT - dt < 0.1) { this.jolt.v -= 3; this.rock.v += 1.2; }
      if (this.punchT > 0.9) this.punchT = -1;
    }
    spring(this.ramZ, ramT, ramT > this.ramZ.x ? 260 : 60, ramT > this.ramZ.x ? 18 : 14, dt);
    B.ram.position.z = this.ramZ.x;
    // ---- hull: rumble, accel pitch, turn roll, lift (pivot rear) / lean (pivot front)
    const prev = this._pv ?? this.vS; const accel = (this.vS - prev) / Math.max(dt, 1e-4); this._pv = this.vS;
    spring(this.rock, clamp(-accel * 0.012, -0.04, 0.04), 30, 6, dt);
    spring(this.roll, clamp(wy * this.vS * 0.02, -0.04, 0.04), 25, 6, dt);
    spring(this.jolt, 0, 45, 8, dt);
    const fl = this.flinchAmt(), stun = a.stunned ? 1 : 0;
    const rumble = 0.006 + this.rev * 0.018 + (this.vS > 0.1 ? 0.008 : 0) + this.phaseNow * 0.003;
    const shake = Math.sin(t * 41) * rumble + Math.sin(t * 27.3) * rumble * 0.5;
    const pitchR = -0.26 * this.lift - this.rev * 0.02 * (mv === 'charge' && st === 'tele' ? 1 : 0) + this.rock.x - fl * 0.02 * this.flinchDir.z + slam * 0.025 * Math.sin(slam * 14) - this.stag * 0.04 + shake * 0.3;
    const pitchF = 0.055 * this.lean + this.jolt.x * 0.01;
    const rollZ = this.roll.x + fl * 0.02 * this.flinchDir.x + (stun ? noise1(t * 14) * 0.02 : 0) + this.stag * 0.04 * Math.sin(t * 20);
    const introDrop = -(1 - smooth(intro * 1.6)) * 0.12;
    if (pitchF > Math.abs(pitchR)) pivotPose(B.hull, pitchF + pitchR, rollZ, PIV_FRONT, 0, shake + introDrop, 0);
    else pivotPose(B.hull, pitchR + pitchF, rollZ, PIV_REAR, 0, shake + this.jolt.x * 0.04 + introDrop, 0);
    // engine block shakes with revs
    B.engine.position.set(noise1(t * 50) * 0.012 * (1 + this.rev * 3), 3.55 + Math.abs(Math.sin(t * 38)) * 0.01 * (1 + this.rev * 4), 2.3);
    // ---- racks + ripple fire
    B.racks.rotation.x = -this.racksUp * 0.62;
    if (mv === 'barrage' && st === 'act') {
      this.barT += dt;
      const k = Math.floor(this.barT / 0.2);
      if (k !== this.barK) {
        this.barK = k; const T = RACK_TUBES[(k * 5) % RACK_TUBES.length];
        B.rackMz.position.set(T[0], T[1], 2.3); this.rackFlash.position.set(T[0], T[1], 2.3); this.rflashT = 0;
        emitAt(this, this.smoke, B.rackMz, 3, { spread: 0.6, up: 0.8, life: 1.2, color: [0.45, 0.42, 0.38], jitter: 0.2 }, 0, 0, -2.4);
      }
    } else { this.barT = 0; this.barK = -1; }
    this.rflashT += dt; this.rackFlash.visible = this.rflashT < 0.07;
    if (this.rackFlash.visible) this.rackFlash.scale.setScalar(1 + Math.random() * 0.6);
    // ---- exhausts: idle puffs, revving black smoke, field = belching fire
    this.puffT -= dt;
    const ph = this.phaseNow;
    if (this.puffT <= 0) {
      this.puffT = lerp(0.35, 0.06, Math.max(this.rev, ph * 0.3));
      for (const [x, z] of STACKS) this.smoke.emit(x, STACK_TOP + 0.1 + B.hull.position.y, z - 0.2, 1, { spread: 0.25, up: 1.6 + this.rev * 2, life: 1.8, color: this.rev > 0.5 || ph >= 2 ? [0.12, 0.11, 0.1] : [0.32, 0.3, 0.28], jitter: 0.2 });
    }
    if (this.belch > 0.05 || (this.rev > 0.7 && Math.random() < dt * 8)) {
      this.fire ||= this.fx('fire', 60);
      const n = this.belch > 0.5 ? 1 : 0;
      if (Math.random() < dt * (10 + this.belch * 30)) for (const [x, z] of STACKS) this.fire.emit(x, STACK_TOP + 0.15 + B.hull.position.y, z - 0.2, 1 + n, { spread: 0.3 + this.belch * 0.5, up: 2.5 + this.belch * 3, life: 0.6 + this.belch * 0.3, color: [1, 0.5, 0.15], jitter: 0.15 });
    }
    // ---- glows
    this.inst.setGlow(PHASE_HOT[ph] * (1 + 0.15 * Math.sin(t * 3.1) + this.rev * 0.4) + fl * 0.6 + this.stag, 'g_hot');
    this.inst.setGlow((0.6 + this.rev * 1.4 + this.belch * 1.6 + (ph >= 2 ? 1.2 : 0)) * (ph >= 2 ? 0.8 + Math.random() * 0.4 : 1 + 0.1 * Math.sin(t * 9)), 'g_orange');
    this.inst.setGlow(0.15 + this.racksUp * 1.6, 'g_amber');
    this.inst.setGlow(stun ? Math.random() * 1.4 : mv === 'intro' ? (mt > 0.3 ? (mt < 0.45 && Math.random() < 0.5 ? 0.1 : 1) : 0.05) : 1, 'g_red');
    // ---- damage fx
    if (ph >= 1) {
      if (Math.random() < dt * 5 * ph) emitAt(this, this.sparks, B.engine, 2, { spread: 2, up: 2, life: 0.6, color: [1, 0.75, 0.4] }, (Math.random() - 0.5) * 1.4, 0.4, 0.8);
      if (Math.random() < dt * 3 * ph) emitAt(this, this.smoke, B.engine, 1, { spread: 0.4, up: 1.5, life: 2.2, color: [0.2, 0.19, 0.18], jitter: 0.6 }, 0, 0.6, 0);
    }
    if (ph >= 2) {
      if (Math.random() < dt * 5) emitAt(this, this.smoke, B.hull, 1, { spread: 0.6, up: 1.2, life: 2.5, color: [0.16, 0.15, 0.14], jitter: 1.2 }, 0, 2.2, -3.9);
      if (Math.random() < dt * 4) emitAt(this, this.fire, B.hull, 1, { spread: 0.3, up: 1.2, life: 0.6, color: [1, 0.45, 0.12], jitter: 1.0 }, 0, 1.8, -3.85);
    }
    if (this.vS > 2 && Math.random() < dt * this.vS * 2) for (const s of [1, -1]) this.smoke.emit(s * TX, 0.3, -4.2 + B.hull.position.z, 1, { spread: 0.8, up: 0.6, life: 1.4, color: [0.42, 0.38, 0.32], jitter: 0.6 });
    this.debris.update(dt);
  }

  _slam() {
    this.onStep?.(2, true);
    this.jolt.v -= 6;
    for (const s of [1, -1]) this.smoke.emit(s * TX, 0.3, 3.6, 10, { spread: 2, up: 0.6, life: 1.8, color: [0.42, 0.38, 0.32], jitter: 1 });
  }

  _staggerBurst() {
    this.sparks ||= this.fx('spark', 160);
    this.jolt.v -= 4;
    emitAt(this, this.sparks, this.B.hull, 50, { spread: 4, up: 4, life: 0.9, color: [1, 0.8, 0.45] }, 0, 3, 2.5);
  }

  onDie() {
    this.fire ||= this.fx('fire', 60);
    this.sparks ||= this.fx('spark', 160);
    this.big = this.fx('firebig', 40);
    this.bigSmoke = this.fx('smokebig', 36);
    this.embers = this.fx('ember', 100);
    this.stage = 0; this.rackFlash.visible = false;
    this.side = this._impulse.x >= 0 ? 1 : -1;
  }

  deathUpdate(dt, t) {
    const B = this.B;
    // 0-0.9: engine overrev + shudder; 0.9: engine explodes, racks + ram thrown; 1-2.2: one track snaps, hull lists; then burn + sink
    const shud = t < 0.9 ? noise1(t * 35) * 0.03 : 0;
    const list = easeIn(clamp((t - 0.9) / 1.0, 0, 1));
    const sink = t > 3.8 ? (t - 3.8) * 1.2 : 0;
    pivotPose(B.hull, shud + list * 0.07, this.side * list * 0.12 + shud * 0.5, PIV_REAR, 0, -list * 0.3 - sink, 0);
    if (t < 0.9) {
      this.inst.setGlow(2 + Math.random() * 3, 'g_hot');
      this.inst.setGlow(2 + Math.random() * 2, 'g_orange');
      B.engine.position.x = noise1(t * 60) * 0.05;
      if (Math.random() < dt * 20) for (const [x, z] of STACKS) this.fire.emit(x, STACK_TOP + 0.1, z - 0.2, 1, { spread: 0.5, up: 4, life: 0.6, color: [1, 0.5, 0.15], jitter: 0.2 });
    }
    if (this.stage === 0 && t >= 0.9) {
      this.stage = 1; this.onStep?.(4, true);
      emitAt(this, this.embers, B.engine, 80, { spread: 7, up: 7, life: 1.3 }, 0, 0.5, 0);
      emitAt(this, this.big, B.engine, 8, { spread: 1.5, up: 2, life: 1.0, color: [1, 0.55, 0.2], jitter: 1 }, 0, 0.5, 0);
      this.wreck.add(B.racks, _v.set(this.side * 2, 7, -2), _w.set(3, 1, 2), 0.6, { bounce: 0.25 });
      for (const n of ['plowHi', 'plowMid', 'plowLo']) if (B[n].parent === B.hull) this.wreck.add(B[n], _v.set((Math.random() - 0.5) * 3, 3, 4), _w.set(3, 1, 1), 0.35);
      this.wreck.add(B.engine, _v.set(-this.side * 1.5, 6, 1.5), _w.set(2, 3, 1), 0.6, { bounce: 0.2 });
    }
    if (this.stage === 1 && t >= 1.6) {
      this.stage = 2; this.onStep?.(3, true);
      this.wreck.add(B.ram, _v.set(0, 0.5, 2.5), _w.set(0.6, 0, 0.3), 0.6, { bounce: 0.1 });
      for (const n of ['rearL', 'rearR']) if (B[n].parent === B.hull) this.wreck.add(B[n], _v.set(n === 'rearL' ? 2 : -2, 2, -3), _w.set(2, 1, 1), 0.2);
      emitAt(this, this.bigSmoke, B.hull, 14, { spread: 4, up: 1, life: 3, color: [0.4, 0.37, 0.33], jitter: 4 }, 0, 1.5, 0);
    }
    if (t > 0.9 && t < 4.8) {
      if (Math.random() < dt * 16) emitAt(this, this.big, B.hull, 1, { spread: 0.7, up: 1.8, life: 0.9, color: [1, 0.45, 0.12], jitter: 1.6 }, 0, 3.3, 2.0);
      if (Math.random() < dt * 8) emitAt(this, this.fire, B.hull, 1, { spread: 0.4, up: 1.4, life: 0.8, color: [1, 0.4, 0.1], jitter: 1.4 }, 0, 3.0, -2.6);
      if (Math.random() < dt * 9) emitAt(this, this.bigSmoke, B.hull, 1, { spread: 0.7, up: 2.4, life: 3.2, color: [0.14, 0.13, 0.12], jitter: 1.6 }, 0, 3.6, 1.0);
    }
    if (t >= 0.9) { this.inst.setGlow(Math.max(0, 2.5 - (t - 0.9)), 'g_hot'); this.inst.setGlow(Math.max(0, 1.5 - (t - 0.9) * 0.6), 'g_orange'); }
    this.inst.setGlow(t < 1 ? (Math.random() < 0.5 ? 0.1 : 1.4) : Math.max(0, 1 - (t - 1)), 'g_red');
    this.inst.setGlow(Math.max(0, 0.5 - t), 'g_amber');
    this.inst.setScorch(clamp((t - 0.8) * 0.35, 0, 0.7));
    if (sink) for (const it of this.wreck.items) it.obj.position.y -= dt * 1.2;
    this.debris.update(dt);
    if (t > this.deathDuration) this.deathDone = true;
  }

  dispose() { this.debris.dispose(); super.dispose(); }
}
