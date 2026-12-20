// "Earthshaker": ~15 m segmented siege drill-worm in oxblood armour and dark iron. Root = under the head (the
// boss's position is where the drill is); the body trails back along -Z. A big armoured head with a spinning
// conical drill crown (spiral flutes + carbide teeth, crack seams that glow hot as it is damaged), two side
// mandibles, a vent collar behind the crown (weak spot 'core': amber vents, brightest while a.weakOpen) with a
// red optic cluster on top, then six track-borne armoured segments on flexing bellows joints. The segments follow
// the head along a travelling S-wave driven by ground speed. Odd segments carry boulder mortars (barrage).
// setPhase(1/2): side armour of segments 0,2,4 / 1,3,5 blows off (glowing cable bundles exposed, sparks), crown
// cracks glow. Burrow: drill spins up, head pitches down, debris (EnemyManager sinks the root).
// Death: tail-first, the segments break apart and roll over one by one, then the head slams down.
import * as THREE from 'three';
import { G, Parts, bone, hb, clamp, lerp, smooth, damp, spring, easeIn, noise1, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { makeRing, tickRing, emitAt } from '../expansion/bosses_common.js';
import { Debris, eulerUp } from './hive_kit.js';

const C = {
  ox: 0x6e2620, oxDk: 0x4a1a16, oxLt: 0x8a3a2c, iron: 0x2e2c2a, ironLt: 0x4a4744, steel: 0x5a5e62, bare: 0xb0b4b8,
  black: 0x141414, brass: 0x9a7038, carbide: 0x3a4250, stripe: 0xc9a23a,
};
const HEAD_P = [0, 2.0, -0.6]; // head pivot (neck) in root space
const HR = 1.8; // head hull radius
const CROWN_Z = 2.75, CROWN_R = 1.5, CROWN_L = 2.3;
const SEG_N = 6, SEG_L = 1.7;
const SEG_R = [1.42, 1.36, 1.27, 1.17, 1.05, 0.9];
const SEG_Y = SEG_R.map((r) => r + 0.32);
const MORTARS = [1, 3, 5];
const VENTS = [0.62, -0.62, 1.38, -1.38, 2.2, -2.2]; // angles around the collar (0 = top)

function cylShell(r, h, a0, len, seg = 12) {
  return new THREE.CylinderGeometry(r, r, h, seg, 1, true, a0, len);
}

function buildWorm() {
  const root = new THREE.Group();
  // ------------------------------------------------------------- head
  const hd = bone('head', root, HEAD_P);
  {
    const P = new Parts(0.45);
    // hull: lathe revolved around the body axis (Y -> Z)
    P.add('paint', G.lathe([[0.9, -0.15], [1.45, 0.05], [HR - 0.05, 0.5], [HR, 1.4], [HR - 0.05, 2.3], [1.62, 2.62]], 18), { r: [Math.PI / 2, 0, 0], c: C.ox, flat: true });
    // armour bands + rivets
    for (const z of [0.55, 1.45, 2.25]) {
      P.add('metal', G.torus(HR + 0.02, 0.07, 4, 24), { p: [0, 0, z], c: C.iron });
      for (let i = 0; i < 16; i++) { const a = (i / 16) * TAU; P.add('metal', G.cyl(0.04, 0.04, 0.05, 6), { p: [Math.sin(a) * (HR + 0.08), Math.cos(a) * (HR + 0.08), z + 0.1], r: eulerUp(Math.sin(a), Math.cos(a), 0), c: C.bare }); }
    }
    // dorsal crest fins
    for (let i = 0; i < 3; i++) P.add('paint', G.extrude([[0, 0], [0.9, 0], [0.55, 0.55 - i * 0.08], [0.1, 0.5 - i * 0.08]], 0.14, 0.03), { p: [0, HR - 0.1, 0.35 + i * 0.75], r: [0, -Math.PI / 2, 0], c: C.oxDk });
    // cheek plates + hazard stripes
    P.pair('paint', () => G.plate(1.9, 1.1, 0.12, 0.22), { p: [HR - 0.02, 0.2, 1.3], r: [0, Math.PI / 2, -0.1], c: C.oxLt });
    P.pair('hazard', () => G.box(0.05, 0.16, 1.6, 0.01), { p: [HR + 0.05, -0.3, 1.3], r: [0, 0, -0.1], c: 0xffffff, uvMul: [1, 8] });
    P.pair('metal', () => G.box(0.3, 0.22, 0.9, 0.05), { p: [HR - 0.05, 0.95, 1.0], r: [0, 0, -0.55], c: C.ironLt });
    // vent collar behind the crown
    P.add('metal', G.cyl(2.08, 2.0, 0.34, 28), { p: [0, 0, 2.48], r: [Math.PI / 2, 0, 0], c: C.iron });
    P.add('metal', G.torus(2.08, 0.06, 5, 32), { p: [0, 0, 2.66], c: C.steel });
    P.add('metal', G.bolts(1.92, 20, 0.04, 0.06), { p: [0, 0, 2.66], r: [Math.PI / 2, 0, 0], c: C.bare });
    for (const a of VENTS) {
      const x = Math.sin(a) * 1.72, y = Math.cos(a) * 1.72;
      for (let k = 0; k < 3; k++) P.add('metal', G.box(0.56, 0.05, 0.06, 0.01), { p: [x + Math.sin(a) * (k - 1) * 0.11, y + Math.cos(a) * (k - 1) * 0.11, 2.69], r: [0, 0, -a], c: C.black });
      P.add('metal', G.box(0.62, 0.42, 0.06, 0.02), { p: [x, y, 2.6], r: [0, 0, -a], c: C.black });
    }
    // armoured hood over the collar top + exhaust stacks
    P.add('paint', G.extrude([[-1.2, 0], [1.2, 0], [0.9, 0.42], [-0.9, 0.42]], 1.4, 0.05), { p: [0, HR - 0.05, 2.0], r: [0.12, 0, 0], c: C.oxLt });
    P.add('hazard', G.box(1.9, 0.12, 0.05, 0.01), { p: [0, HR + 0.12, 2.72], r: [0.12, 0, 0], c: 0xffffff, uvMul: [8, 1] });
    for (const s of [1, -1]) {
      P.add('metal', G.cyl(0.18, 0.2, 1.3, 12), { p: [s * 1.2, HR - 0.05, 0.5], r: [-0.5, 0, s * 0.35], c: C.ironLt });
      P.add('metal', G.cyl(0.22, 0.22, 0.12, 12), { p: [s * 1.43, HR + 0.5, 0.18], r: [-0.5, 0, s * 0.35], c: C.black });
      P.add('metal', G.torus(0.19, 0.035, 5, 12), { p: [s * 1.2, HR - 0.25, 0.62], r: [Math.PI / 2 - 0.5, 0, s * 0.35], c: C.bare });
    }
    // optic housing on top of the collar
    P.add('metal', G.box(0.9, 0.34, 0.32, 0.06), { p: [0, 1.88, 2.62], c: C.black });
    // track pods under the head
    for (const s of [1, -1]) {
      P.add('metal', G.box(0.62, 0.72, 2.5, 0.12), { p: [s * 1.25, -1.6, 1.25], c: C.iron });
      for (let k = 0; k < 4; k++) P.add('metal', G.cyl(0.28, 0.28, 0.12, 14), { p: [s * 1.58, -1.65, 0.3 + k * 0.62], r: [0, 0, Math.PI / 2], c: C.steel });
      for (let k = 0; k < 12; k++) P.add('metal', G.box(0.66, 0.06, 0.1, 0.01), { p: [s * 1.25, -1.98, 0.1 + k * 0.21], c: C.black });
    }
    // neck bellows
    for (let k = 0; k < 3; k++) P.add('metal', G.torus(1.25 - k * 0.04, 0.13, 6, 20), { p: [0, -0.15, -0.1 - k * 0.2], c: C.black });
    P.decal(3, 0.6, 0.6, { p: [HR + 0.09, 0.45, 1.65], r: [0, Math.PI / 2, -0.1] });
    P.decal(8, 0.6, 0.6, { p: [-HR - 0.09, 0.45, 1.65], r: [0, -Math.PI / 2, 0.1] });
    P.build(hd);
    const E = new Parts(1);
    for (const a of VENTS) E.add('g_amber', G.box(0.52, 0.34, 0.04, 0.01), { p: [Math.sin(a) * 1.72, Math.cos(a) * 1.72, 2.645], r: [0, 0, -a] });
    E.add('g_amber', G.torus(1.55, 0.05, 4, 32), { p: [0, 0, 2.68] });
    E.build(hd);
    const R = new Parts(1);
    for (const [x, y, r] of [[0, 1.9, 0.11], [0.27, 1.86, 0.08], [-0.27, 1.86, 0.08], [0.15, 1.97, 0.05], [-0.15, 1.97, 0.05]]) R.add('g_red', G.sphere(r, 10, 8), { p: [x, y, 2.79], s: [1, 1, 0.6] });
    R.pair('g_red', () => G.box(0.06, 0.1, 0.5, 0.02), { p: [HR + 0.04, 0.62, 1.95] });
    R.build(hd);
  }
  bone('eye', hd, [0, 1.9, 2.9]);
  bone('mouth', hd, [0, -0.6, 3.4]);
  // drill crown
  const cr = bone('crown', hd, [0, 0, CROWN_Z]);
  {
    const P = new Parts(0.6);
    P.add('metal', G.cone(CROWN_R, CROWN_L, 24), { p: [0, 0, CROWN_L / 2], r: [Math.PI / 2, 0, 0], c: 0x3c4044 });
    P.add('metal', G.cyl(CROWN_R + 0.08, CROWN_R + 0.04, 0.3, 24), { p: [0, 0, 0.05], r: [Math.PI / 2, 0, 0], c: C.iron });
    // spiral flutes with carbide teeth
    for (let f = 0; f < 4; f++) {
      for (let j = 0; j < 9; j++) {
        const u = 0.06 + j * 0.1, z = u * CROWN_L, r = CROWN_R * (1 - u) + 0.04, a = (f / 4) * TAU + u * 3.2;
        const nx = Math.cos(a), ny = Math.sin(a);
        P.add('metal', G.box(0.1, 0.16 * (1 - u * 0.5), 0.34 * (1 - u * 0.6), 0.02), { p: [nx * r, ny * r, z], r: eulerUp(nx, ny, CROWN_R / CROWN_L), c: C.ironLt });
        if (j % 2 === 0) P.add('metal', G.cone(0.08 * (1 - u * 0.5), 0.26 * (1 - u * 0.4), 5), { p: [nx * (r + 0.12), ny * (r + 0.12), z], r: eulerUp(nx, ny, 0.6), c: C.carbide });
      }
    }
    // base teeth ring
    for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; P.add('metal', G.cone(0.11, 0.38, 5), { p: [Math.cos(a) * (CROWN_R + 0.1), Math.sin(a) * (CROWN_R + 0.1), 0.2], r: eulerUp(Math.cos(a), Math.sin(a), 1.2), c: C.carbide }); }
    P.add('metal', G.cone(0.2, 0.5, 8), { p: [0, 0, CROWN_L + 0.12], r: [Math.PI / 2, 0, 0], c: C.carbide });
    P.build(cr);
    const E = new Parts(1);
    for (let k = 0; k < 7; k++) {
      const u = 0.12 + (k % 4) * 0.17, a = k * 0.93 + 0.4, r = CROWN_R * (1 - u) + 0.005;
      E.add('g_hot', G.box(0.04, 0.03, 0.55 * (1 - u * 0.5), 0.005), { p: [Math.cos(a) * r, Math.sin(a) * r, u * CROWN_L], r: eulerUp(Math.cos(a), Math.sin(a), CROWN_R / CROWN_L) });
    }
    E.build(cr);
  }
  // mandibles
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const m = bone('mand' + n, hd, [s * 1.6, -0.75, 2.35]);
    const P = new Parts(0.5);
    P.add('metal', G.cyl(0.32, 0.32, 0.5, 14), { r: [0, 0, Math.PI / 2], c: C.iron });
    const pts = [[0, 0, 0.1], [s * 0.18, -0.05, 0.8], [s * 0.05, -0.15, 1.5], [-s * 0.35, -0.2, 2.05]];
    for (let k = 0; k < 3; k++) {
      const [x0, y0, z0] = pts[k], [x1, y1, z1] = pts[k + 1];
      const len = Math.hypot(x1 - x0, y1 - y0, z1 - z0), w = 0.34 - k * 0.08;
      P.add('metal', G.box(w, w * 1.3, len + 0.12, 0.05), { p: [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], r: [-Math.atan2(y1 - y0, z1 - z0), Math.atan2(x1 - x0, z1 - z0), 0], c: k === 0 ? C.ox : C.ironLt });
    }
    P.add('metal', G.cone(0.1, 0.45, 6), { p: [-s * 0.5, -0.22, 2.2], r: [Math.PI / 2, 0, s * 0.6], c: C.carbide });
    for (let k = 0; k < 4; k++) P.add('metal', G.cone(0.06, 0.22, 5), { p: [-s * 0.05 + s * 0.08 * (k % 2), -0.1, 0.6 + k * 0.35], r: [0, 0, s * Math.PI / 2], c: C.carbide });
    P.add('metal', G.box(0.2, 0.16, 0.16, 0.03), { p: [s * 0.18, 0.2, 0.2], c: C.black });
    P.build(m);
  }
  // ------------------------------------------------------------- segments
  let parent = root;
  for (let i = 0; i < SEG_N; i++) {
    const R = SEG_R[i];
    const sg = bone('seg' + i, parent, i === 0 ? [0, SEG_Y[0], HEAD_P[2] + 0.1] : [0, SEG_Y[i] - SEG_Y[i - 1], -SEG_L]);
    const P = new Parts(0.45);
    // bellows joint, core frame, flanges
    for (let k = 0; k < 3; k++) P.add('metal', G.torus(R * 0.72, 0.1, 6, 18), { p: [0, 0, -0.08 - k * 0.15], c: C.black });
    P.add('metal', G.cyl(R * 0.88, R * 0.88, SEG_L * 0.66, 16), { p: [0, 0, -SEG_L * 0.6], r: [Math.PI / 2, 0, 0], c: C.iron });
    for (const z of [-0.42, -SEG_L + 0.1]) {
      P.add('metal', G.cyl(R * 0.98, R * 0.98, 0.16, 18), { p: [0, 0, z], r: [Math.PI / 2, 0, 0], c: C.ironLt });
      P.add('metal', G.bolts(R * 0.9, 12, 0.035, 0.05), { p: [0, 0, z + (z > -1 ? 0.09 : -0.09)], r: [Math.PI / 2, 0, 0], c: C.bare });
    }
    // dorsal: mortar box or spine ridge
    if (MORTARS.includes(i)) {
      P.add('metal', G.box(0.86, 0.5, 0.86, 0.06), { p: [0, R * 0.86 + 0.08, -SEG_L * 0.58], c: C.ironLt });
      P.add('metal', G.box(0.66, 0.06, 0.66, 0.02), { p: [0, R * 0.86 + 0.32, -SEG_L * 0.58], c: C.black });
      P.add('metal', G.box(0.88, 0.1, 0.05, 0.01), { p: [0, R * 0.86 + 0.15, -SEG_L * 0.58 + 0.44], c: C.stripe });
    } else {
      P.add('metal', G.extrude([[0, 0], [SEG_L * 0.75, 0], [SEG_L * 0.55, 0.42], [0.15, 0.38]], 0.16, 0.03), { p: [0, R * 0.86, -0.25], r: [0, Math.PI / 2, 0], c: C.oxDk });
    }
    // belly + track units
    P.add('metal', G.box(R * 1.0, 0.2, SEG_L * 0.6, 0.05), { p: [0, -R * 0.86, -SEG_L * 0.6], c: C.ironLt });
    for (const s of [1, -1]) {
      const tx = s * R * 0.72, ty = -SEG_Y[i] + 0.3, tz = -SEG_L * 0.6;
      P.add('metal', G.box(0.38, 0.56, SEG_L * 0.68, 0.1), { p: [tx, ty, tz], c: C.iron });
      for (let k = 0; k < 3; k++) P.add('metal', G.cyl(0.2, 0.2, 0.1, 12), { p: [tx + s * 0.2, ty - 0.02, tz - SEG_L * 0.22 + k * SEG_L * 0.22], r: [0, 0, Math.PI / 2], c: C.steel });
      for (let k = 0; k < 7; k++) P.add('metal', G.box(0.42, 0.05, 0.08, 0.01), { p: [tx, ty - 0.28, tz - SEG_L * 0.3 + k * SEG_L * 0.1], c: C.black });
      P.add('metal', G.box(0.12, R * 0.6, 0.2, 0.03), { p: [s * R * 0.62, ty + 0.4, tz], r: [0, 0, s * 0.3], c: C.steel });
    }
    P.build(sg);
    // exposed cable bundles (under the side armour)
    const E = new Parts(1);
    for (const s of [1, -1]) for (const a of [1.15, 1.57, 2.0]) {
      const x = s * Math.sin(a) * R * 0.92, y = -Math.cos(a) * R * 0.92;
      E.add('g_orange', G.tube([[x, y, -0.3], [x * 1.02, y + 0.05, -SEG_L * 0.6], [x, y, -SEG_L + 0.05]], 0.06, 8, 5));
    }
    E.build(sg);
    // side armour (both flanks, one bone: blows off as a whole)
    const ar = bone('arm' + i, sg, [0, 0, -SEG_L * 0.6]);
    const A = new Parts(0.45);
    for (const a0 of [0.68, TAU - 2.56]) {
      A.add('paint', cylShell(R * 1.06, SEG_L * 0.62, a0, 1.88, 10), { r: [Math.PI / 2, 0, 0], c: i % 2 ? C.ox : C.oxLt, flat: true });
      A.add('paint', cylShell(R * 1.0, SEG_L * 0.62, a0 + 1.88, -1.88, 10), { r: [Math.PI / 2, 0, 0], c: C.oxDk, flat: true });
      for (const z of [-SEG_L * 0.31, SEG_L * 0.31]) A.add('paint', G.torus(R * 1.08, 0.045, 4, 10, 1.88), { p: [0, 0, z], r: [0, 0, -Math.PI / 2 - a0 - 1.88 + Math.PI], c: C.iron });
      for (let k = 0; k < 4; k++) {
        const a = a0 + 0.25 + k * 0.46, x = Math.sin(a) * R * 1.09, y = -Math.cos(a) * R * 1.09;
        A.add('paint', G.cyl(0.04, 0.04, 0.05, 6), { p: [x, y, SEG_L * 0.24], r: eulerUp(x, y, 0), c: C.bare });
        A.add('paint', G.cyl(0.04, 0.04, 0.05, 6), { p: [x, y, -SEG_L * 0.24], r: eulerUp(x, y, 0), c: C.bare });
      }
      const am = a0 + 0.94, sx = Math.sin(am) * R * 1.085, sy = -Math.cos(am) * R * 1.085;
      A.add('paint', G.box(0.26, 0.04, SEG_L * 0.5, 0.01), { p: [sx, sy, 0], r: eulerUp(sx, sy, 0), c: C.stripe });
    }
    A.build(ar);
    if (MORTARS.includes(i)) {
      const ht = bone('hat' + i, sg, [0, R * 0.86 + 0.34, -SEG_L * 0.58 - 0.42]);
      const H = new Parts(0.6);
      H.add('metal', G.box(0.8, 0.08, 0.84, 0.03), { p: [0, 0.02, 0.42], c: C.oxDk });
      H.add('metal', G.cyl(0.05, 0.05, 0.84, 8), { r: [0, 0, Math.PI / 2], c: C.black });
      for (let k = 0; k < 3; k++) H.add('metal', G.box(0.7, 0.04, 0.05, 0.01), { p: [0, 0.07, 0.15 + k * 0.25], c: C.ironLt });
      H.build(ht);
      const rk = bone('rock' + i, sg, [0, R * 0.86 + 0.2, -SEG_L * 0.58]);
      const K = new Parts(1);
      K.add('metal', new THREE.DodecahedronGeometry(0.34, 0), { s: [1, 0.85, 1.1], c: 0x5a4a3c, flat: true });
      K.add('metal', new THREE.DodecahedronGeometry(0.2, 0), { p: [0.18, 0.12, -0.1], c: 0x4a3c30, flat: true });
      K.build(rk);
    }
    parent = sg;
  }
  // tail cap on the last segment
  {
    const last = root.getObjectByName('seg' + (SEG_N - 1));
    const P = new Parts(0.5);
    P.add('metal', G.cone(SEG_R[SEG_N - 1] * 0.8, 1.0, 14), { p: [0, 0, -SEG_L - 0.45], r: [-Math.PI / 2, 0, 0], c: C.iron });
    P.add('metal', G.cyl(0.1, 0.1, 0.8, 8), { p: [0, 0.3, -SEG_L - 0.4], r: [Math.PI / 2 + 0.5, 0, 0], c: C.bare });
    P.build(bone('tail', last, [0, 0, 0]));
  }
  return root;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _p = new THREE.Vector3();

export class EarthshakerRig extends HeavyRig {
  constructor() {
    super('earthshaker', buildWorm);
    const B = this.B;
    this.hitboxes = [
      hb(B.head, 0, 0.1, 1.25, 1.75, 'body'),
      hb(B.crown, 0, 0, 0.75, 1.2, 'body'), hb(B.crown, 0, 0, 1.75, 0.6, 'body'),
      hb(B.head, 1.25, 1.25, 2.6, 0.58, 'core'), hb(B.head, -1.25, 1.25, 2.6, 0.58, 'core'),
      hb(B.head, 1.75, -0.35, 2.6, 0.5, 'core'), hb(B.head, -1.75, -0.35, 2.6, 0.5, 'core'),
      hb(B.mandL, 0, -0.1, 1.1, 0.42, 'limb'), hb(B.mandR, 0, -0.1, 1.1, 0.42, 'limb'),
    ];
    for (let i = 0; i < SEG_N; i++) this.hitboxes.push(hb(B['seg' + i], 0, 0, -SEG_L * 0.6, SEG_R[i] * 1.05, 'body'));
    this.muzzles = [B.mouth];
    this.eyes = B.eye;
    this.ring = makeRing(0xffa050); this.root.add(this.ring); this.ringSt = { t: null };
    this.debris = new Debris(this);
    this.dust = this.fx('smoke', 50);
    this.grit = this.fx('ember', 120);
    this.k = { rear: 0, pitch: 0, open: 0, hatch: 0, coil: 0, lunge: 0, lift: 0 };
    this.jolt = { x: 0, v: 0 };
    this.wph = 0; this.amp = 0.03; this.spin = 1; this.ang = 0; this.headYaw = 0;
    this.phase = 0; this.armOff = [false, false, false, false, false, false];
    this.prevRingAct = false; this.slamDone = false; this.rockIdx = -1;
    this.rocks = MORTARS.map((i) => ({ b: B['rock' + i], t: -1, y0: B['rock' + i].position.y, vx: 0 }));
    for (const r of this.rocks) r.b.visible = false;
    this.biteT = -1; this.sparkT = 0; this.vent = 0.6;
    this.deathDuration = 5.2;
  }

  setPhase(i) {
    this.phase = Math.max(this.phase, i);
    const order = [[0, 2, 4], [1, 3, 5]];
    for (let p = 1; p <= Math.min(this.phase, 2); p++) {
      for (const k of order[p - 1]) {
        if (this.armOff[k]) continue;
        this.armOff[k] = true;
        const b = this.B['arm' + k];
        this.debris.throw(b, (k % 2 ? -1 : 1) * 2.5, 5 + k * 0.3, -1 - k * 0.5, 1, 2, 4, SEG_R[k] * 0.7, 6);
        this.sparks ||= this.fx('spark', 100);
        emitAt(this, this.sparks, this.B['seg' + k], 30, { spread: 4, up: 4, life: 0.7, color: [1, 0.7, 0.3] }, 0, SEG_R[k] * 0.5, -SEG_L * 0.6);
      }
    }
  }

  onAttack() { this.biteT = 0; }

  /** Debris at ground level around a root-local point (accounts for the root sinking while burrowing). */
  _groundBurst(x, z, n, sink) {
    this.dust.emit(x, 0.3 + sink, z, Math.ceil(n / 4), { spread: 2.2, up: 1.2, life: 1.6, color: [0.42, 0.36, 0.3], jitter: 1.6 });
    this.grit.emit(x, 0.3 + sink, z, n, { spread: 3, up: 5, life: 0.9, color: [0.75, 0.55, 0.35], jitter: 1.2 });
  }

  animate(dt, a) {
    const B = this.B, t = this.time, K = this.k;
    const mv = a.move || '', st = a.moveStage || '', mt = clamp(a.moveT || 0, 0, 1);
    const tele = st === 'tele', act = st === 'act';
    const ph = Math.max(this.phase, a.phase || 0);
    if (ph > this.phase) this.setPhase(ph);
    const mode = a.mode || '', mT = clamp(a.modeT || 0, 0, 1);
    const sink = mode === 'burrow' ? this.height * 1.05 * smooth(mT) : mode === 'emerge' ? this.height * 1.05 * (1 - smooth(mT)) : 0;
    let rearT = 0, pitchT = 0, openT = 0.1, hatchT = 0, coilT = 0, liftT = 0, spinT = 1.2 + (a.speed || 0) * 1.5, stag = 0;
    // burrow move / modes
    const burrowing = mode === 'burrow' || (mv === 'burrow' && act);
    if (mv === 'burrow' && tele) { spinT = 8 + 30 * mt; liftT = bump(mt, 0, 0.7) * 0.5; rearT = bump(mt, 0, 0.75) * 0.35; pitchT = smooth((mt - 0.6) / 0.4) * 0.45; openT = 0.6; coilT = 0.6; }
    if (burrowing) { spinT = 45; pitchT = 0.55; openT = 0.8; coilT = 0.4; }
    if (mode === 'emerge') { spinT = 40; rearT = 0.6 * (1 - mT) + 0.2; liftT = 0.3; openT = 1; }
    if (mv === 'ring') {
      if (tele) { rearT = smooth(mt) * 0.75; liftT = smooth(mt) * 0.9; openT = 0.9; spinT = 6 + mt * 14; }
      else if (act) { const k = mt < 0.12 ? easeIn(mt / 0.12) : 1; rearT = (1 - k) * 0.75; pitchT = k * 0.22 * (1 - smooth((mt - 0.5) / 0.5)); liftT = (1 - k) * 0.9; openT = 0.9; }
    }
    if (mv === 'barrage') { hatchT = tele ? smooth(mt) : act ? 1 : 0; coilT = 0.3; rearT = tele ? 0.15 * smooth(mt) : 0.1; }
    if (mv === 'intro') { rearT = bump(mt, 0.15, 1) * 0.8; liftT = bump(mt, 0.15, 1) * 0.8; openT = mt > 0.3 ? 1 : 0.2; spinT = 4 + 30 * bump(mt, 0.1, 0.9); coilT = 0.5; }
    if (mv === 'stagger') { stag = 1 - mt; }
    if (a.state === 'windup') { rearT = Math.max(rearT, this.windP * 0.3); openT = Math.max(openT, this.windP); spinT = Math.max(spinT, 10 + this.windP * 20); }
    // ring slam impact
    const ringAct = mv === 'ring' && act;
    if (ringAct && !this.slamDone && mt >= 0.12) {
      this.slamDone = true; this.onStep?.(2, true); this.ringSt.t = 0; this.jolt.v -= 6;
      this.localPos(B.crown, _p, 0, 0, 1.2); this._groundBurst(_p.x, _p.z, 50, sink);
    }
    if (!ringAct) this.slamDone = false;
    // bite one-shot (primary melee)
    let bite = 0;
    if (this.biteT >= 0) { this.biteT += dt; bite = bump(this.biteT, 0, 0.5); if (this.biteT > 0.5) this.biteT = -1; }
    // barrage: fling boulders out of the mortar hatches
    if (mv === 'barrage' && act) {
      const s = Math.floor(mt * 5);
      if (s !== this.rockIdx && s < 5) {
        this.rockIdx = s;
        const r = this.rocks[s % 3];
        r.t = 0; r.b.visible = true; r.vx = (Math.random() - 0.5) * 1.5;
        emitAt(this, this.dust, r.b, 3, { spread: 1, up: 1.5, life: 1, color: [0.4, 0.35, 0.3], jitter: 0.3 });
        emitAt(this, this.grit, r.b, 14, { spread: 1.5, up: 4, life: 0.7, color: [0.8, 0.55, 0.3] });
        this.jolt.v -= 1.2;
      }
    } else this.rockIdx = -1;
    for (const r of this.rocks) {
      if (r.t < 0) continue;
      r.t += dt;
      r.b.position.y = r.y0 + 11 * r.t;
      r.b.position.x = r.vx * r.t;
      r.b.rotation.x += dt * 6; r.b.rotation.z += dt * 4;
      if (r.t > 0.7) { r.t = -1; r.b.visible = false; r.b.position.set(0, r.y0, r.b.position.z); }
    }
    K.rear = damp(K.rear, rearT, 6, dt); K.pitch = damp(K.pitch, pitchT, mv === 'ring' && act ? 30 : 5, dt); K.lift = damp(K.lift, liftT, mv === 'ring' && act ? 30 : 5, dt);
    K.open = damp(K.open, openT, 8, dt); K.hatch = damp(K.hatch, hatchT, 8, dt); K.coil = damp(K.coil, coilT, 3, dt);
    spring(this.jolt, 0, 50, 8, dt);
    const fl = this.flinchAmt(), stun = a.stunned ? 1 : 0, jit = (stun ? noise1(t * 20) * 0.03 : 0) + stag * noise1(t * 23) * 0.06;
    // ---- S-wave body
    const sp = mode === 'burrow' || mode === 'emerge' ? 2.5 : a.speed || 0;
    const moveW = clamp(sp / 1.5, 0, 1);
    this.amp = damp(this.amp, 0.06 + moveW * 0.2 + K.coil * 0.14 + stag * 0.08, 2, dt);
    this.wph += dt * (0.6 + sp * 0.9);
    this.headYaw = damp(this.headYaw, clamp(a.aimYaw || 0, -0.5, 0.5), 3, dt);
    for (let i = 0; i < SEG_N; i++) {
      const sg = B['seg' + i];
      const yaw = this.amp * Math.sin(this.wph - i * 0.75) * (i === 0 ? 0.6 : 1);
      sg.rotation.y = (i === 0 ? -this.headYaw * 0.6 : 0) + yaw;
      sg.rotation.z = Math.sin(this.wph * 2 - i) * 0.012 * moveW;
      const yb = Math.abs(Math.sin(this.wph * 1.6 - i * 1.3)) * 0.04 * moveW;
      sg.position.y = (i === 0 ? SEG_Y[0] : SEG_Y[i] - SEG_Y[i - 1]) + yb + (i === 0 ? K.lift * 0.35 : 0);
    }
    // ---- head
    const hy = HEAD_P[1] + K.lift * 1.1 + this.jolt.x * 0.08 + Math.sin(t * 1.2) * 0.03 - K.pitch * 0.35;
    B.head.position.set(Math.sin(this.wph + 0.85) * this.amp * 0.6, hy, HEAD_P[2] + bite * 0.5 + K.rear * -0.2);
    B.head.rotation.set(-K.rear * 0.62 + K.pitch * 0.55 + bite * 0.12 - fl * 0.06 + jit + Math.sin(t * 0.9) * 0.02, this.headYaw + Math.sin(this.wph + 0.85) * this.amp * 0.8, Math.sin(this.wph) * 0.02 * moveW + jit);
    for (const [s, n] of [[1, 'L'], [-1, 'R']]) B['mand' + n].rotation.set(0.05 - K.open * 0.15, s * (K.open * 0.55 - bite * 0.7 + Math.sin(t * 2 + s) * 0.04), 0);
    this.spin = damp(this.spin, stun ? (Math.random() < 0.3 ? 0 : 10) : spinT, 2.5, dt);
    this.ang += this.spin * dt;
    B.crown.rotation.z = this.ang;
    for (const i of MORTARS) B['hat' + i].rotation.x = -K.hatch * 1.9;
    // ---- debris while drilling into / out of the ground
    if (burrowing || mode === 'emerge') {
      this.localPos(B.crown, _p, 0, 0, CROWN_L * 0.8);
      if (Math.random() < dt * 40) this._groundBurst(_p.x, _p.z, 6, sink);
    } else if (mv === 'burrow' && tele && mt > 0.6 && Math.random() < dt * 20) { this.localPos(B.crown, _p, 0, 0, CROWN_L); this._groundBurst(_p.x, _p.z, 3, sink); }
    // ---- glows: vents (weak spot), crown cracks, cables, optics
    const ventT = a.weakOpen ? 2.2 + Math.sin(t * 6) * 0.3 : 0.55 + Math.sin(t * 1.5) * 0.1;
    this.vent = damp(this.vent, ventT, 4, dt);
    this.inst.setGlow(this.vent + fl * 0.6, 'g_amber');
    const crack = ph >= 2 ? 1.6 : ph >= 1 ? 0.9 : 0.12;
    this.inst.setGlow(crack * (0.8 + 0.2 * Math.sin(t * 5)) + clamp(this.spin / 45, 0, 1) * (ph ? 0.8 : 0.2), 'g_hot');
    this.inst.setGlow(ph >= 1 ? 1 + 0.35 * Math.sin(t * 4.3) : 0.6, 'g_orange');
    this.inst.setGlow(stun ? Math.random() * 1.5 : 1 + K.rear * 0.5, 'g_red');
    // sparks from exposed cable bundles
    if (ph >= 1) {
      this.sparkT -= dt;
      if (this.sparkT <= 0) {
        this.sparkT = 0.15 + Math.random() * (ph >= 2 ? 0.25 : 0.6);
        this.sparks ||= this.fx('spark', 100);
        const k = Math.floor(Math.random() * SEG_N);
        if (this.armOff[k]) emitAt(this, this.sparks, B['seg' + k], 6, { spread: 2, up: 2.5, life: 0.5, color: [1, 0.65, 0.3] }, (Math.random() < 0.5 ? -1 : 1) * SEG_R[k] * 0.9, 0, -SEG_L * 0.6, 0.15 + sink);
      }
    }
    if (stag > 0.3 && Math.random() < dt * 15) { this.sparks ||= this.fx('spark', 100); emitAt(this, this.sparks, B.head, 6, { spread: 3, up: 3, life: 0.6, color: [1, 0.7, 0.3] }, (Math.random() - 0.5) * 3, 1, 1.5); }
    tickRing(this.ring, this.ringSt, dt, 0, 3.6, 9, 0.7);
    this.debris.update(dt);
  }

  onDie() {
    this.sparks ||= this.fx('spark', 100);
    this.fire = this.fx('fire', 40);
    this.smoke = this.fx('smokebig', 30);
    this.embers = this.fx('ember', 100);
    this.stage = SEG_N; // next segment to drop = SEG_N - 1
    this.ring.visible = false;
    this.hy0 = this.B.head.position.y;
    for (const r of this.rocks) r.b.visible = false;
  }

  deathUpdate(dt, t) {
    const B = this.B;
    this.debris.update(dt);
    // 0-0.8: thrash; then tail-first the segments break off and roll over, the head slams down at the end
    const thr = Math.max(0, 1 - t / 1.2);
    this.wph += dt * 6 * thr;
    this.spin = damp(this.spin, t < 0.8 ? 30 * (Math.random() < 0.3 ? 0.2 : 1) : 0, 2, dt);
    this.ang += this.spin * dt; B.crown.rotation.z = this.ang;
    for (let i = 0; i < this.stage; i++) B['seg' + i].rotation.y = 0.18 * thr * Math.sin(this.wph - i);
    const due = SEG_N - 1 - Math.floor((t - 0.8) / 0.38);
    while (t >= 0.8 && this.stage > 0 && this.stage - 1 >= due) {
      this.stage--;
      const i = this.stage, sg = B['seg' + i], s = i % 2 ? 1 : -1;
      this.wreck.add(sg, _v.set(s * (1 + Math.random()), 2 + Math.random(), -0.5), _w.set(0, s * 0.6, s * (2.5 + Math.random())), SEG_R[i] * 0.85, { bounce: 0.2, friction: 0.5 });
      emitAt(this, this.embers, sg, 30, { spread: 3, up: 4, life: 1, color: [1, 0.6, 0.25] }, 0, 0, 0);
      emitAt(this, this.sparks, sg, 25, { spread: 4, up: 4, life: 0.6, color: [1, 0.75, 0.35] }, 0, 0, 0);
      emitAt(this, this.smoke, sg, 3, { spread: 1.5, up: 1, life: 2.5, color: [0.3, 0.28, 0.26], jitter: 1 }, 0, 0, -SEG_L * 0.6);
      if (i === SEG_N - 1) this.onStep?.(3, true);
    }
    // head: rears, shudders, then crashes nose-first
    const up = bump(t, 0.1, 2.6) * 0.5, crash = easeIn(clamp((t - 2.6) / 0.5, 0, 1));
    B.head.position.y = lerp(this.hy0 + up, HR - 0.1, crash) + (t < 2.6 ? noise1(t * 25) * 0.05 : 0);
    B.head.rotation.x = -up * 0.8 + crash * 0.22;
    B.head.rotation.z = crash * 0.15;
    if (t >= 3.1 && !this.headDown) {
      this.headDown = true; this.onStep?.(4, true);
      this.localPos(B.crown, _p, 0, 0, 1); this._groundBurst(_p.x, _p.z, 50, 0);
      emitAt(this, this.embers, B.head, 60, { spread: 5, up: 6, life: 1.3 }, 0, 0.5, 2.6);
    }
    if (t > 1 && t < 5) {
      if (Math.random() < dt * 10) emitAt(this, this.fire, B.head, 1, { spread: 0.6, up: 1.5, life: 0.9, color: [1, 0.45, 0.12], jitter: 1 }, 0, 1, 1.4);
      if (Math.random() < dt * 6) emitAt(this, this.smoke, B.head, 1, { spread: 0.6, up: 2.4, life: 3, color: [0.17, 0.16, 0.15], jitter: 1.2 }, 0, 1.2, 1);
    }
    this.inst.setGlow(t < 3.1 ? 1.5 + Math.random() * 1.5 : Math.max(0, 1.2 - (t - 3.1)), 'g_amber');
    this.inst.setGlow(Math.max(0, 1.4 - t * 0.35), 'g_hot');
    this.inst.setGlow(Math.max(0, 1.2 - t * 0.3) * (Math.random() < 0.2 ? 0.2 : 1), 'g_orange');
    this.inst.setGlow(t < 2 ? (Math.random() < 0.5 ? 0.1 : 1.6) : Math.max(0, 1 - (t - 2)), 'g_red');
    this.inst.setScorch(clamp((t - 1) * 0.2, 0, 0.55));
    if (t > 4.4) { const d = (t - 4.4) * 0.8; this.body.position.y = -d; for (const it of this.wreck.items) it.obj.position.y -= dt * 0.8; }
    if (t > this.deathDuration) this.deathDone = true;
  }

  dispose() { this.debris.dispose(); super.dispose(); }
}

function bump(t, a, b) { return t <= a || t >= b ? 0 : Math.sin(((t - a) / (b - a)) * Math.PI); }
