// "Crucible" mini-boss: 4.6 m walking smelter. A squat riveted furnace barrel (soot-black iron with oxide-green
// armour bands and brass rivets) on two short, thick legs; a big grated furnace door on the front glows molten
// orange (weak spot 'core'); two chimney stacks spit embers. Right arm = ladle crucible full of slag (muzzles[0]
// = its spout: the flame / slag attack comes from there), left arm = a heavy forge hammer fist.
// Moves: field (ladle scoops back, then tips forward and pours a slag stream), ring (hammer raised overhead, then
// slammed into the ground: onStep(2)), barrage (chimneys flare, slag lobbed out of the stacks), intro (furnace
// lights, arms rise), stagger. Phase 1 meltdown: furnace door blown off, side armour falls away, body seams glow,
// slag drips from the open furnace. Heavy walk with onStep footfalls.
import * as THREE from 'three';
import { G, Parts, bone, hb, Gait, ik2, OneShot, clamp, lerp, smooth, damp, spring, easeOut, easeIn, bump, noise1, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { PhaseDebris, applyPhases, refuseAutoLimbs } from './minis_kit.js';

const C = { iron: 0x7a726a, ironLt: 0x4e4a44, oxide: 0x557a62, oxideDk: 0x2c4236, brass: 0xb08a48, steel: 0x55585c, dark: 0x1e1d1c, bare: 0x9a9690, soot: 0x262422, black: 0x121110 };
const HIP_Y = 1.25, L1 = 0.62, L2 = 0.6, ANK = 0.34, HIP_X = 0.72;
const BR = 1.3; // barrel radius
const UA = 0.85, FA = 0.78;
const LR = ['L', 'R'];
const STACKS = [[0.5, -0.5], [-0.45, -0.62]];

function buildCrucible() {
  const root = new THREE.Group();
  const pelvis = bone('pelvis', root, [0, HIP_Y, 0]);
  {
    const P = new Parts(0.5);
    P.add('metal', G.box(1.3, 0.5, 0.9, 0.1), { p: [0, 0, 0], c: C.dark });
    P.add('paint', G.box(1.1, 0.2, 1.0, 0.06), { p: [0, 0.3, 0], c: C.iron });
    P.pair('metal', () => G.cyl(0.32, 0.32, 0.3, 18), { p: [HIP_X - 0.05, -0.05, 0], r: [0, 0, Math.PI / 2], c: C.steel });
    P.pair('metal', () => G.bolts(0.25, 10, 0.03, 0.04), { p: [HIP_X + 0.11, -0.05, 0], r: [0, 0, Math.PI / 2], c: C.brass });
    P.add('hazard', G.box(1.32, 0.1, 0.06, 0.02), { p: [0, -0.18, 0.46], c: 0xffffff, uvMul: [6, 1] });
    P.build(pelvis);
  }
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const th = bone('th' + n, pelvis, [s * HIP_X, -0.05, 0]);
    {
      const P = new Parts(0.5);
      P.add('paint', G.box(0.48, L1 + 0.1, 0.56, 0.1), { p: [s * 0.06, -L1 / 2, 0], c: C.oxide });
      P.add('paint', G.plate(0.4, 0.42, 0.06, 0.08), { p: [s * 0.32, -L1 * 0.45, 0], r: [0, s * Math.PI / 2, 0], c: C.oxideDk });
      P.add('metal', G.cyl(0.26, 0.26, 0.5, 16), { p: [0, -L1, 0], r: [0, 0, Math.PI / 2], c: C.steel });
      P.add('metal', G.bolts(0.2, 8, 0.03, 0.04), { p: [s * 0.26, -L1, 0], r: [0, 0, Math.PI / 2], c: C.brass });
      P.build(th);
    }
    const sn = bone('sn' + n, th, [0, -L1, 0]);
    {
      const P = new Parts(0.5);
      P.add('metal', G.taper(0.42, 0.5, L2, 0.44, 0.56), { p: [0, -L2 / 2, 0], c: C.iron, flat: true });
      P.add('metal', G.box(0.5, 0.18, 0.6, 0.05), { p: [0, -L2 * 0.25, 0.02], c: C.dark });
      P.add('metal', G.cyl(0.07, 0.07, L2 * 0.8, 10), { p: [0, -L2 * 0.5, -0.3], c: C.bare });
      P.add('metal', G.cyl(0.2, 0.2, 0.44, 14), { p: [0, -L2, 0], r: [0, 0, Math.PI / 2], c: C.steel });
      P.build(sn);
    }
    const ft = bone('ft' + n, sn, [0, -L2, 0]);
    {
      const P = new Parts(0.5);
      P.add('metal', G.box(0.7, 0.24, 1.0, 0.07), { p: [0, -ANK + 0.12, 0.12], c: C.dark });
      P.add('metal', G.box(0.74, 0.08, 0.5, 0.03), { p: [0, -ANK + 0.04, 0.4], c: C.steel });
      for (const x of [-0.24, 0, 0.24]) P.add('metal', G.taper(0.1, 0.18, 0.2, 0.1, 0.24), { p: [x, -ANK + 0.1, 0.72], r: [Math.PI / 2, 0, 0], c: C.bare, flat: true });
      P.add('metal', G.box(0.4, 0.16, 0.3, 0.04), { p: [0, -ANK + 0.1, -0.42], c: C.steel });
      P.add('hazard', G.box(0.72, 0.06, 0.04, 0.01), { p: [0, -ANK + 0.18, 0.63], c: 0xffffff, uvMul: [4, 1] });
      P.build(ft);
    }
  }
  // furnace barrel
  const body = bone('body', pelvis, [0, 0.25, 0]);
  {
    const P = new Parts(0.5);
    const prof = [[0.001, 0], [BR * 0.86, 0], [BR * 0.96, 0.12], [BR, 0.5], [BR * 1.03, 1.15], [BR, 1.8], [BR * 0.94, 2.1], [BR * 0.7, 2.38], [BR * 0.3, 2.5], [0.001, 2.52]];
    P.add('paint', G.lathe(prof, 32), { c: C.iron });
    // oxide armour bands + brass rivet rows + hazard band
    for (const [y, h] of [[0.32, 0.22], [1.95, 0.18]]) {
      P.add('paint', G.cyl(BR * 1.035, BR * 1.035, h, 32, true), { p: [0, y, 0], c: C.oxide });
      P.add('metal', G.bolts(BR * 1.04, 28, 0.03, 0.05), { p: [0, y + h / 2 - 0.04, 0], r: [0, 0, 0], c: C.brass });
    }
    P.add('hazard', G.cyl(BR * 1.0, BR * 0.98, 0.1, 32, true), { p: [0, 0.08, 0], c: 0xffffff, uvMul: [18, 1] });
    // vertical straps (skip the door + left armour plate sectors)
    for (let k = 0; k < 10; k++) {
      const a = (k / 10) * TAU + 0.31;
      if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a)) - 0) < 0.1) continue;
      P.add('metal', G.box(0.1, 1.5, 0.06, 0.02), { p: [Math.sin(a) * BR * 1.03, 1.15, Math.cos(a) * BR * 1.03], r: [0, a, 0], c: C.steel });
    }
    // furnace mouth: recessed frame around the door
    P.add('metal', G.box(1.32, 0.18, 0.3, 0.05), { p: [0, 1.58, BR - 0.02], c: C.dark });
    P.add('metal', G.box(1.32, 0.18, 0.3, 0.05), { p: [0, 0.38, BR - 0.02], c: C.dark });
    P.pair('metal', () => G.box(0.16, 1.32, 0.3, 0.05), { p: [0.6, 0.98, BR - 0.04], c: C.dark });
    P.pair('metal', () => G.cyl(0.07, 0.07, 0.3, 10), { p: [-0.68, 0.98 + 0.35, BR + 0.1], c: C.steel });
    // sensor hood (head) on the upper front
    P.add('metal', G.box(0.7, 0.3, 0.4, 0.08), { p: [0, 2.12, 1.0], r: [0.5, 0, 0], c: C.dark });
    P.add('paint', G.box(0.78, 0.08, 0.5, 0.03), { p: [0, 2.3, 0.95], r: [0.5, 0, 0], c: C.oxide });
    // chimney stacks + caps
    for (const [x, z] of STACKS) {
      P.add('metal', G.cyl(0.24, 0.3, 1.5, 16), { p: [x, 2.45, z], c: C.soot });
      P.add('metal', G.cyl(0.3, 0.27, 0.14, 16), { p: [x, 3.22, z], c: C.steel });
      P.add('metal', G.torus(0.27, 0.035, 6, 16), { p: [x, 2.7, z], r: [Math.PI / 2, 0, 0], c: C.brass });
      P.add('metal', G.torus(0.28, 0.035, 6, 16), { p: [x, 2.3, z], r: [Math.PI / 2, 0, 0], c: C.brass });
    }
    // pipes, gauges, rear hopper
    P.add('dark', G.hose([[0.9, 2.0, -0.6], [1.2, 1.8, -0.55], [1.38, 1.4, -0.3]], 0.07, 8), { c: C.black });
    P.add('dark', G.hose([[-0.85, 2.1, -0.65], [-1.25, 1.6, -0.6], [-1.35, 1.1, -0.35]], 0.07, 8), { c: C.black });
    P.add('metal', G.box(0.9, 0.6, 0.5, 0.06), { p: [0, 1.3, -BR - 0.05], c: C.steel });
    P.add('metal', G.cyl(0.14, 0.14, 0.06, 14), { p: [0.75, 1.75, 1.04], r: [Math.PI / 2, 0, -0.6], c: C.brass });
    P.pair('metal', () => G.cyl(0.32, 0.32, 0.26, 16), { p: [BR + 0.02, 1.5, 0.1], r: [0, 0, Math.PI / 2], c: C.steel });
    P.decal(3, 0.36, 0.36, { p: [-0.6, 1.95, BR * 1.04], r: [0, -0.45, 0] });
    P.decal(13, 0.4, 0.4, { p: [0.0, 1.1, -BR * 1.04 - 0.02], r: [0, Math.PI, 0] });
    P.build(body);
    const E = new Parts(1);
    // furnace interior: molten mouth + slag bed (seen through the grate, fully once the door is gone)
    E.add('g_orange', G.box(1.06, 1.06, 0.04, 0.01), { p: [0, 0.98, BR + 0.02] });
    for (const [x, z] of STACKS) E.add('g_orange', G.cyl(0.2, 0.2, 0.02, 14), { p: [x, 3.25, z] });
    E.build(body);
    const S = new Parts(1);
    // seams (dim in phase 0, white-hot in meltdown)
    for (const y of [0.62, 1.2, 1.72]) S.add('g_amber', G.torus(BR * 1.02, 0.018, 4, 48, TAU * 0.78), { p: [0, y, 0], r: [Math.PI / 2, 0, Math.PI * 0.11 + Math.PI / 2] });
    for (let k = 0; k < 6; k++) { const a = (k / 6) * TAU + 0.8; S.add('g_amber', G.box(0.03, 1.0, 0.02, 0.005), { p: [Math.sin(a) * BR * 1.015, 1.2, Math.cos(a) * BR * 1.015], r: [0, a, 0] }); }
    S.build(body);
    const R = new Parts(1);
    R.add('g_red', G.box(0.5, 0.05, 0.04, 0.01), { p: [0, 2.08, 1.2], r: [0.5, 0, 0] });
    R.pair('g_red', () => G.sphere(0.05, 8, 6), { p: [0.2, 2.03, 1.21] });
    R.build(body);
  }
  bone('eye', body, [0, 2.06, 1.24]);
  bone('mouthC', body, [0, 0.98, BR - 0.3]);
  for (let i = 0; i < 2; i++) bone('stack' + i, body, [STACKS[i][0], 3.3, STACKS[i][1]]);
  // furnace door (grate), hinged on its left edge (-x)
  const door = bone('door', body, [-0.68, 0.98, BR + 0.1]);
  {
    const P = new Parts(0.5);
    P.add('metal', G.box(1.2, 0.12, 0.12, 0.03), { p: [0.68, 0.54, 0], c: C.iron });
    P.add('metal', G.box(1.2, 0.12, 0.12, 0.03), { p: [0.68, -0.54, 0], c: C.iron });
    P.add('metal', G.box(0.12, 1.2, 0.12, 0.03), { p: [1.22, 0, 0], c: C.iron });
    P.add('metal', G.box(0.12, 1.2, 0.12, 0.03), { p: [0.14, 0, 0], c: C.iron });
    for (let i = 0; i < 6; i++) P.add('metal', G.box(0.06, 1.0, 0.08, 0.01), { p: [0.3 + i * 0.152, 0, 0], c: C.steel });
    P.add('metal', G.box(1.0, 0.06, 0.08, 0.01), { p: [0.68, 0, 0.02], c: C.steel });
    P.add('metal', G.cyl(0.12, 0.12, 0.1, 14), { p: [0.68, 0, 0.08], r: [Math.PI / 2, 0, 0], c: C.brass });
    P.add('metal', G.box(0.08, 0.3, 0.08, 0.02), { p: [1.16, 0, 0.12], c: C.bare });
    P.add('metal', G.cyl(0.08, 0.08, 1.1, 10), { p: [0, 0, 0], c: C.steel });
    P.build(door);
  }
  // left side armour plate (breaks away in meltdown)
  const plate = bone('plateL', body, [BR + 0.02, 1.0, -0.35]);
  {
    const Q = new Parts(0.5);
    const g = new THREE.CylinderGeometry(BR * 1.07, BR * 1.07, 1.0, 10, 1, true, Math.PI / 2 - 0.55, 1.1);
    Q.add('paint', g, { p: [-BR - 0.02, 0, 0.35], c: C.oxide });
    const g2 = new THREE.CylinderGeometry(BR * 1.065, BR * 1.065, 1.0, 10, 1, true, Math.PI / 2 - 0.55, 1.1);
    Q.add('paint', g2, { p: [-BR - 0.02, 0, 0.35], s: [0.995, 1, 0.995], c: C.oxideDk });
    for (let i = 0; i < 4; i++) for (const y of [-0.42, 0.42]) { const a = Math.PI / 2 - 0.45 + i * 0.3; Q.add('metal', G.cyl(0.035, 0.035, 0.05, 6), { p: [-BR - 0.02 + Math.sin(a) * BR * 1.08, y, 0.35 + Math.cos(a) * BR * 1.08], r: [0, 0, Math.PI / 2], c: C.brass }); }
    Q.build(plate);
  }
  // ladle arm (right, -x)
  const shR = bone('shR', body, [-BR - 0.15, 1.5, 0.1]);
  {
    const P = new Parts(0.5);
    P.add('paint', G.sphere(0.4, 16, 10, 0, TAU, 0, Math.PI * 0.6), { s: [1.1, 0.9, 1.1], c: C.oxide });
    P.add('metal', G.taper(0.26, 0.32, UA, 0.3, 0.36), { p: [0, -UA / 2, 0], c: C.iron, flat: true });
    P.add('metal', G.cyl(0.22, 0.22, 0.4, 14), { p: [0, -UA, 0], r: [0, 0, Math.PI / 2], c: C.steel });
    P.add('metal', G.cyl(0.06, 0.06, UA * 0.8, 8), { p: [0, -UA * 0.5, 0.24], c: C.bare });
    P.build(shR);
  }
  const faR = bone('faR', shR, [0, -UA, 0]);
  {
    const P = new Parts(0.5);
    P.add('metal', G.taper(0.22, 0.28, FA, 0.26, 0.3), { p: [0, -FA / 2, 0], c: C.iron, flat: true });
    P.add('metal', G.box(0.34, 0.2, 0.34, 0.05), { p: [0, -FA * 0.3, 0], c: C.oxide });
    P.add('metal', G.box(0.5, 0.12, 0.14, 0.03), { p: [0, -FA, 0], c: C.steel });
    P.pair('metal', () => G.box(0.08, 0.36, 0.12, 0.02), { p: [0.24, -FA - 0.12, 0], c: C.steel });
    P.add('dark', G.hose([[0.1, -0.05, -0.15], [0.2, -FA * 0.5, -0.22], [0.1, -FA + 0.05, -0.14]], 0.04, 6), { c: C.black });
    P.build(faR);
  }
  const ladle = bone('ladle', faR, [0, -FA - 0.26, 0]);
  {
    const P = new Parts(0.5);
    // crucible cup on trunnions, spout toward +Z
    P.add('metal', G.lathe([[0.001, -0.5], [0.32, -0.48], [0.44, -0.32], [0.5, 0.0], [0.52, 0.08], [0.46, 0.08], [0.44, -0.02], [0.36, -0.3], [0.001, -0.4]], 22), { c: C.soot });
    P.add('metal', G.torus(0.5, 0.04, 6, 24), { p: [0, 0.06, 0], r: [Math.PI / 2, 0, 0], c: C.steel });
    P.add('metal', G.torus(0.48, 0.035, 6, 24), { p: [0, -0.25, 0], r: [Math.PI / 2, 0, 0], c: C.brass });
    P.pair('metal', () => G.cyl(0.08, 0.08, 0.16, 10), { p: [0.52, 0, 0], r: [0, 0, Math.PI / 2], c: C.steel });
    P.add('metal', G.extrude([[-0.12, 0], [0.12, 0], [0.06, 0.32], [-0.06, 0.32]], 0.06, 0.015, 1), { p: [0, 0.04, 0.48], r: [-Math.PI / 2 + 0.2, 0, 0], c: C.soot });
    P.pair('metal', () => G.box(0.04, 0.1, 0.3, 0.01), { p: [0.08, 0.08, 0.6], r: [0.2, 0, 0], c: C.soot });
    P.build(ladle);
    const E = new Parts(1);
    E.add('g_hot', G.cyl(0.43, 0.43, 0.02, 22), { p: [0, -0.04, 0] });
    E.add('g_hot', G.box(0.14, 0.02, 0.3, 0.005), { p: [0, 0.06, 0.6], r: [0.2, 0, 0] });
    E.build(ladle);
  }
  bone('spout', ladle, [0, 0.02, 0.8]);
  // hammer arm (left, +x)
  const shL = bone('shL', body, [BR + 0.15, 1.5, 0.1]);
  {
    const P = new Parts(0.5);
    P.add('paint', G.sphere(0.42, 16, 10, 0, TAU, 0, Math.PI * 0.6), { s: [1.1, 0.9, 1.1], c: C.oxide });
    P.add('metal', G.taper(0.3, 0.36, UA, 0.34, 0.4), { p: [0, -UA / 2, 0], c: C.iron, flat: true });
    P.add('metal', G.cyl(0.25, 0.25, 0.44, 14), { p: [0, -UA, 0], r: [0, 0, Math.PI / 2], c: C.steel });
    P.add('metal', G.cyl(0.07, 0.07, UA * 0.8, 8), { p: [0, -UA * 0.5, -0.26], c: C.bare });
    P.build(shL);
  }
  const faL = bone('faL', shL, [0, -UA, 0]);
  {
    const P = new Parts(0.5);
    P.add('metal', G.taper(0.28, 0.34, FA, 0.3, 0.36), { p: [0, -FA / 2, 0], c: C.iron, flat: true });
    // hammer head: anvil-faced block, piston-backed
    P.add('paint', G.box(0.95, 0.62, 0.78, 0.08), { p: [0, -FA - 0.3, 0], c: C.oxide });
    P.add('metal', G.box(1.05, 0.2, 0.86, 0.05), { p: [0, -FA - 0.66, 0], c: C.steel });
    P.add('metal', G.box(0.9, 0.08, 0.72, 0.02), { p: [0, -FA - 0.8, 0], c: C.bare });
    P.pair('metal', () => G.cyl(0.08, 0.08, 0.5, 10), { p: [0.36, -FA - 0.1, 0.42], c: C.steel });
    P.add('metal', G.bolts(0.3, 8, 0.035, 0.05), { p: [0, -FA - 0.3, 0.4], r: [Math.PI / 2, 0, 0], c: C.brass });
    P.add('hazard', G.box(0.97, 0.12, 0.8, 0.02), { p: [0, -FA - 0.48, 0], c: 0xffffff, uvMul: [5, 1] });
    P.build(faL);
  }
  bone('hammerFace', faL, [0, -FA - 0.86, 0]);
  return root;
}

let STREAM_GEO = null;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3();

export class CrucibleRig extends HeavyRig {
  constructor() {
    super('crucible', buildCrucible);
    const B = this.B;
    this.hitboxes = [
      hb(B.body, 0, 0.98, BR + 0.05, 0.6, 'core'),
      hb(B.body, 0, 2.1, 1.0, 0.3, 'head'),
      hb(B.body, 0, 0.55, -0.1, 1.22, 'body'),
      hb(B.body, 0, 1.75, -0.1, 1.22, 'body'),
      hb(B.pelvis, 0, -0.05, 0, 0.6, 'body'),
      hb(B.body, STACKS[0][0], 2.9, STACKS[0][1], 0.34, 'body'),
      hb(B.body, STACKS[1][0], 2.9, STACKS[1][1], 0.34, 'body'),
      hb(B.ladle, 0, -0.15, 0.1, 0.55, 'limb'),
      hb(B.faL, 0, -FA - 0.4, 0, 0.6, 'limb'),
      hb(B.faL, 0, -FA * 0.4, 0, 0.3, 'limb'),
      hb(B.faR, 0, -FA * 0.5, 0, 0.3, 'limb'),
      hb(B.shL, 0, -UA * 0.45, 0, 0.42, 'limb'),
      hb(B.shR, 0, -UA * 0.45, 0, 0.4, 'limb'),
      hb(B.thL, 0.04, -L1 * 0.45, 0, 0.4, 'limb'), hb(B.thR, -0.04, -L1 * 0.45, 0, 0.4, 'limb'),
      hb(B.snL, 0, -L2 * 0.5, 0, 0.36, 'limb'), hb(B.snR, 0, -L2 * 0.5, 0, 0.36, 'limb'),
      hb(B.ftL, 0, -ANK + 0.15, 0.2, 0.42, 'limb'), hb(B.ftR, 0, -ANK + 0.15, 0.2, 0.42, 'limb'),
    ];
    refuseAutoLimbs(this);
    this.muzzles = [B.spout, B.stack0, B.stack1];
    this.eyes = B.eye;
    this.gait = new Gait({ stride: 1.1, strideK: 0.35, maxStride: 1.9, duty: 0.66, lift: 0.32, offsets: [0, 0.5] });
    STREAM_GEO ||= (() => { const g = new THREE.CylinderGeometry(0.06, 0.16, 1, 10, 1, true); g.translate(0, -0.5, 0); g.userData.shared = true; return g; })();
    this.stream = new THREE.Mesh(STREAM_GEO, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff6a1a).multiplyScalar(2.6), toneMapped: false }));
    this.stream.userData.ownMat = true; this.stream.visible = false; this.stream.castShadow = false;
    this.root.add(this.stream);
    this.embers = this.fx('ember', 70);
    this.drips = null; this.sparks = null;
    this.debris = new PhaseDebris(this);
    this.blow = new OneShot(0.5);
    this.phase = 0; this.seam = 0.15; this.pourK = 0; this.lastShell = -1; this.emberT = 0;
    this.jolt = { x: 0, v: 0 }; this.slosh = { x: 0, v: 0 }; this.slammed = false;
    this.deathDuration = 4.6;
  }

  setPhase(i) {
    applyPhases(this, i, (k) => {
      if (k !== 1) return;
      const B = this.B;
      this.debris.breakOff(B.door, _v.set(-1.0, 4.5, 6.5), _w.set(3, 6, 2), 0.25, 3.5);
      this.debris.breakOff(B.plateL, _v.set(4.5, 3.0, -0.5), _w.set(1, 3, 4), 0.3, 3.5);
      this.drips ||= this.fx('fire', 40);
      this.sparks ||= this.fx('spark', 50);
      const p = this.localPos(B.mouthC, _v);
      this.embers.emit(p.x, p.y, p.z + 0.4, 40, { spread: 3, up: 3.5, life: 1.0 });
      this.sparks.emit(p.x, p.y, p.z + 0.4, 30, { spread: 3, up: 3, life: 0.6, color: [1, 0.7, 0.3] });
    });
  }

  onAttack() { this.blow.start(); }

  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    this.debris.update(dt);
    const move = a.move || '', st = a.moveStage || '', mt = clamp(a.moveT || 0, 0, 1);
    const stun = a.stunned || a.state === 'stunned' ? 1 : 0;
    const fl = this.flinchAmt();
    const fieldTele = move === 'field' && st === 'tele' ? smooth(mt) : 0;
    const fieldAct = move === 'field' && st === 'act' ? 1 : 0;
    const ringTele = move === 'ring' && st === 'tele' ? mt : 0;
    const ringAct = move === 'ring' && st === 'act';
    const barTele = move === 'barrage' && st === 'tele' ? smooth(mt) : 0;
    const barAct = move === 'barrage' && st === 'act';
    const intro = move === 'intro' ? mt : -1;
    const stag = move === 'stagger' ? bump(mt, 0, 1) : 0;
    const flaming = a.state === 'attack' ? 1 : 0;
    const busy = fieldTele || fieldAct || ringTele || ringAct || barTele || intro >= 0;
    const sp = a.moving && !busy ? a.speed || 0 : 0;
    g.update(dt, sp);
    const w = g.w;
    for (let i = 0; i < 2; i++) if (g.feet[i].landed) { this.onStep?.(i, true); this.jolt.v -= 1.6; this.slosh.v += (i ? 1 : -1) * 1.2; }
    spring(this.jolt, 0, 90, 10, dt);
    spring(this.slosh, 0, 25, 3, dt);
    const ph = g.p * TAU;
    // ---- pose targets
    let py = HIP_Y - 0.05 * w + Math.abs(Math.cos(ph)) * 0.06 * w + this.jolt.x * 0.06 + Math.sin(t * 1.2) * 0.012;
    let lean = 0.04 + 0.04 * w, roll = Math.sin(ph) * 0.07 * w, twist = Math.sin(ph) * 0.08 * w;
    // ladle arm (R): shoulder pitch, spread; elbow; ladle tilt (+ = spout down)
    let lsX = -0.05 - Math.sin(ph) * 0.12 * w, lsZ = -0.12, leX = -1.05, tilt = 0;
    // hammer arm (L)
    let hsX = 0.05 + Math.sin(ph) * 0.16 * w, hsZ = 0.14, heX = -1.15;
    const wu = smooth(this.windP);
    if (wu > 0) { lsX = lerp(lsX, -0.95, wu); leX = lerp(leX, -0.9, wu); tilt = lerp(tilt, -0.35, wu); lean -= 0.06 * wu; }
    if (flaming) { lsX = -1.05 + noise1(t * 3) * 0.06; leX = -0.55; tilt = 0.95 + Math.sin(t * 9) * 0.06; lean += 0.05; }
    const bk = this.blow.tick(dt);
    if (bk >= 0) { const k = bump(bk, 0, 1); tilt += k * 0.3; this.jolt.v += k * 0.4; }
    // field: scoop back (tele), then tip forward and pour (act)
    if (fieldTele) { lsX = lerp(lsX, -1.55, fieldTele); leX = lerp(leX, -1.15, fieldTele); tilt = lerp(tilt, -0.55, fieldTele); lean -= 0.1 * fieldTele; twist += 0.25 * fieldTele; }
    if (fieldAct) {
      const sw = smooth(mt / 0.2);
      lsX = lerp(-1.55, -1.0, sw) + Math.sin(mt * TAU * 1.5) * 0.12; leX = lerp(-1.15, -0.5, sw); tilt = lerp(-0.55, 1.25, sw) + noise1(t * 6) * 0.06;
      lean += 0.1 * sw; twist += lerp(0.25, -0.2, sw) + Math.sin(mt * TAU) * 0.2;
    }
    // ring: hammer hoisted overhead (tele), slammed down (act)
    if (ringTele || ringAct) {
      const up = ringAct ? 1 - easeIn(clamp(mt / 0.14, 0, 1)) : smooth(ringTele);
      const rec = ringAct ? smooth((mt - 0.55) / 0.45) : 0;
      const down = ringAct ? 1 - rec : 0, dn = down * (1 - up);
      hsX = lerp(lerp(hsX, -2.9, up), -0.85, dn); hsZ = lerp(lerp(hsZ, 0.05, up), 0.3, dn); heX = lerp(lerp(heX, -0.9, up), -0.05, dn);
      lean += -0.22 * up + 0.38 * dn; twist += -0.35 * up + 0.25 * dn; roll += 0.12 * dn;
      py -= 0.32 * dn - 0.06 * up;
      if (ringAct && mt >= 0.14 && !this.slammed) {
        this.slammed = true; this.onStep?.(2, true); this.jolt.v -= 4;
        const p = this.localPos(B.hammerFace, _v);
        this.embers.emit(p.x, 0.2, p.z, 40, { spread: 5, up: 3, life: 0.9 });
        this.sparks ||= this.fx('spark', 50);
        this.sparks.emit(p.x, 0.2, p.z, 24, { spread: 4, up: 3, life: 0.5, color: [1, 0.75, 0.35] });
      }
    }
    if (!ringAct) this.slammed = false;
    // barrage: crouch + chimneys flare; act = slag lobbed from the stacks (4 shells, 0.2 s apart)
    let stackFlash = 0;
    if (barTele) { py -= 0.12 * barTele; lean -= 0.08 * barTele; hsZ += 0.3 * barTele; lsZ -= 0.3 * barTele; roll += noise1(t * 14) * 0.02 * barTele; }
    if (barAct) {
      const shell = Math.min(3, Math.floor(mt * 4));
      const k = (mt * 4) % 1;
      stackFlash = 1 - k;
      py -= 0.12 - (1 - k) * 0.06; lean -= 0.08 + (1 - k) * 0.05; hsZ += 0.3; lsZ -= 0.3;
      if (shell !== this.lastShell) {
        this.lastShell = shell; this.jolt.v -= 1.5;
        const p = this.localPos(B['stack' + (shell % 2)], _v);
        this.embers.emit(p.x, p.y, p.z, 20, { spread: 1.5, up: 9, life: 1.1 });
      }
    } else this.lastShell = -1;
    // intro: furnace lights, body heaves up, arms raised
    if (intro >= 0) {
      const rise = smooth(intro / 0.5), show = bump(intro, 0.4, 1);
      py -= (1 - rise) * 0.35; lean = lerp(0.25, -0.12, rise) + show * -0.05;
      hsX = lerp(0.2, -1.9, show); heX = lerp(-0.2, -1.2, show); lsX = lerp(0.1, -1.2, show); leX = lerp(-0.2, -0.9, show); tilt = -0.3 * show;
      if (intro > 0.45 && Math.random() < dt * 30) { const s = Math.random() < 0.5 ? 0 : 1; const p = this.localPos(B['stack' + s], _v); this.embers.emit(p.x, p.y, p.z, 3, { spread: 1, up: 6, life: 1 }); }
    }
    if (stag) { lean -= 0.2 * stag; roll += noise1(t * 18) * 0.08 * stag; hsZ += 0.5 * stag; lsZ -= 0.5 * stag; tilt += 0.4 * stag; py -= 0.1 * stag; }
    if (stun) { py -= 0.12; lean += 0.1 + noise1(t * 7) * 0.04; roll += noise1(t * 9) * 0.04; hsX += 0.4; lsX += 0.3; }
    lean += fl * 0.08 * this.flinchDir.z; roll -= fl * 0.08 * this.flinchDir.x;
    // ---- apply
    B.pelvis.position.set(Math.sin(ph) * 0.08 * w, py, 0);
    B.pelvis.rotation.set(0, twist * 0.5, roll * 0.6);
    const aimY = clamp(a.aimYaw || 0, -0.7, 0.7);
    B.body.rotation.set(lean + this.jolt.x * -0.03, twist * 0.6 + aimY * (flaming || wu ? 0.7 : 0.25), roll * 0.4 + this.slosh.x * 0.01);
    B.shR.rotation.set(lsX, 0, lsZ); B.faR.rotation.set(leX, 0, 0);
    B.ladle.rotation.set(-lsX - leX - lean + tilt + this.slosh.x * 0.04, 0, 0); // keep the cup level unless tilted
    B.shL.rotation.set(hsX, 0, hsZ); B.faL.rotation.set(heX, 0, 0);
    if (!B.door.userData.broken) B.door.rotation.y = -(fieldTele * 0.0) - Math.max(0, noise1(t * 2)) * 0.03 - stag * 0.25 - (flaming ? 0.06 : 0);
    // legs
    for (let i = 0; i < 2; i++) {
      const n = i === 0 ? 'L' : 'R', f = g.feet[i];
      const s = i === 0 ? 1 : -1;
      const r = ik2(L1, L2, f.z + 0.02, ANK + f.y - (py - 0.05), true);
      B['th' + n].rotation.set(-r.a1, 0, -B.pelvis.position.x * 0.1 * s);
      B['sn' + n].rotation.x = -(r.a2 - r.a1);
      B['ft' + n].rotation.x = r.a2 - (f.planted ? 0 : Math.sin(f.swing * Math.PI) * 0.25);
    }
    // ---- pour stream from the spout to the ground while pouring / flaming
    this.pourK = damp(this.pourK, fieldAct && mt > 0.12 ? 1 : 0, 8, dt);
    if (this.pourK > 0.05) {
      const p = this.localPos(B.spout, _u);
      this.stream.visible = true;
      this.stream.position.copy(p);
      this.stream.scale.set(this.pourK * (1 + noise1(t * 30) * 0.15), Math.max(0.1, p.y), this.pourK);
      if (Math.random() < dt * 40) this.embers.emit(p.x, 0.15, p.z, 2, { spread: 1.8, up: 2.5, life: 0.6 });
    } else this.stream.visible = false;
    // ---- glows + particles
    const melt = this.phase >= 1 ? 1 : 0;
    this.seam = damp(this.seam, melt ? 1.5 + Math.sin(t * 4) * 0.3 : 0.15 + barTele * 0.4, 2, dt);
    this.inst.setGlow(this.seam + stag * 0.8 + (barAct ? stackFlash * 0.4 : 0), 'g_amber');
    this.inst.setGlow(1 + melt * 0.6 + Math.sin(t * 2.3) * 0.18 + noise1(t * 7) * 0.1 + barTele * 0.8 + stackFlash * 1.2 + fl * 0.6 + (intro >= 0 ? smooth(intro / 0.5) - 1 : 0), 'g_orange');
    this.inst.setGlow(1.1 + (flaming ? 0.6 + Math.sin(t * 20) * 0.2 : 0) + this.pourK * 0.6 + wu * 0.5, 'g_hot');
    this.inst.setGlow(stun ? Math.random() * 1.4 : intro >= 0 ? (intro > 0.3 ? 1 : 0.1) : 1, 'g_red');
    this.emberT += dt;
    if (this.emberT > (melt ? 0.06 : 0.12)) {
      this.emberT = 0;
      const s = Math.random() < 0.5 ? 0 : 1;
      const p = this.localPos(B['stack' + s], _v);
      this.embers.emit(p.x, p.y, p.z, 1 + melt, { spread: 0.5, up: 2.6, life: 1.4 });
    }
    if (melt && this.drips && Math.random() < dt * 16) {
      const p = this.localPos(B.mouthC, _v, (Math.random() - 0.5) * 0.9, -0.45, 0.4);
      this.drips.emit(p.x, p.y, p.z, 1, { spread: 0.15, up: -0.5, life: 0.6, color: [1, 0.45, 0.1], jitter: 0.08 });
    }
    if (melt && this.sparks && Math.random() < dt * 3) { const p = this.localPos(B.body, _v, BR + 0.05, 1.0, -0.35); this.sparks.emit(p.x, p.y, p.z, 3, { spread: 1.2, up: 2, life: 0.5, color: [1, 0.7, 0.3] }); }
  }

  onDie() {
    this.fire = this.fx('firebig', 40);
    this.smoke = this.fx('smokebig', 30);
    this.setupFall(1.2, _v.set(this._impulse.x * 0.6, 0, this._impulse.z >= 0 ? 1 : -1).normalize());
    this.stage = 0; this.stream.visible = false;
    this.l0 = [this.B.shL.rotation.x, this.B.shR.rotation.x];
  }

  deathUpdate(dt, t) {
    const B = this.B;
    this.debris.update(dt);
    // 0-1.0 furnace overload (shudder, glow surges, stacks belch); 1.0-2.0 legs buckle + topple; 2.0 eruption
    const shud = t < 1.2 ? noise1(t * 25) * 0.04 : 0;
    const buck = smooth((t - 0.8) / 1.0);
    B.pelvis.position.y = lerp(HIP_Y, 0.75, buck);
    for (const n of LR) {
      const r = ik2(L1, L2, 0.25 * buck, ANK - (B.pelvis.position.y - 0.05), true);
      B['th' + n].rotation.x = -r.a1; B['sn' + n].rotation.x = -(r.a2 - r.a1); B['ft' + n].rotation.x = r.a2;
    }
    B.body.rotation.x = damp(B.body.rotation.x, 0.15, 2, dt) + shud;
    B.body.rotation.z = shud;
    B.shL.rotation.x = damp(B.shL.rotation.x, 0.2, 2, dt); B.shR.rotation.x = damp(B.shR.rotation.x, 0.1, 2, dt);
    B.ladle.rotation.x = damp(B.ladle.rotation.x, 1.4, 2, dt);
    this.topple(this._fallAxis, easeIn(clamp((t - 1.0) / 1.0, 0, 1)) * 1.05, this._pivot);
    if (t < 1.4 && Math.random() < dt * 20) { const s = Math.random() < 0.5 ? 0 : 1; const p = this.localPos(B['stack' + s], _v); this.embers.emit(p.x, p.y, p.z, 4, { spread: 1.2, up: 7, life: 1 }); this.smoke.emit(p.x, p.y, p.z, 1, { spread: 0.4, up: 2, life: 2.5, color: [0.16, 0.15, 0.14], jitter: 0.2 }); }
    if (this.stage === 0 && t > 2.0) {
      this.stage = 1; this.onStep?.(3, true);
      const p = this.localPos(B.mouthC, _v);
      this.embers.emit(p.x, Math.max(0.3, p.y), p.z, 70, { spread: 7, up: 7, life: 1.4 });
      this.fire.emit(p.x, Math.max(0.5, p.y), p.z, 8, { spread: 2, up: 2.5, life: 1.1, color: [1, 0.5, 0.15], jitter: 1 });
      if (!B.door.userData.broken) this.wreck.add(B.door, _v.set(this._fallDir.x * 3, 5, this._fallDir.z * 3 + 2), _w.set(3, 5, 1), 0.3);
      this.wreck.add(B.faL, _v.set(3, 3, 1), _w.set(2, 1, 3), 0.55, { bounce: 0.2 });
    }
    if (this.stage === 1 && t > 2.7) { this.stage = 2; this.onStep?.(4, true); const p = this.localPos(B.body, _v, 0, 2.4, 0); this.embers.emit(p.x, Math.max(0.3, p.y), p.z, 50, { spread: 5, up: 6, life: 1.2 }); }
    if (t > 2.0 && t < 4.2) {
      if (Math.random() < dt * 14) { const p = this.localPos(B.mouthC, _v); this.fire.emit(p.x, Math.max(0.4, p.y), p.z, 1, { spread: 0.6, up: 1.8, life: 0.9, color: [1, 0.45, 0.12], jitter: 0.8 }); }
      if (Math.random() < dt * 8) { const p = this.localPos(B.body, _v, 0, 2.2, 0); this.smoke.emit(p.x, Math.max(0.6, p.y), p.z, 1, { spread: 0.6, up: 2.4, life: 3, color: [0.15, 0.14, 0.13], jitter: 1 }); }
    }
    this.inst.setGlow(t < 2 ? 1.5 + Math.random() * 1.5 : Math.max(0.2, 2.2 - (t - 2) * 0.6), 'g_orange');
    this.inst.setGlow(t < 2 ? 1 + t : Math.max(0.1, 3 - (t - 2)), 'g_amber');
    this.inst.setGlow(Math.max(0, 1.2 - t * 0.3), 'g_hot');
    this.inst.setGlow(t < 1 ? (Math.random() < 0.5 ? 0.1 : 1.3) : 0, 'g_red');
    this.inst.setScorch(clamp((t - 1.5) * 0.25, 0, 0.6));
    if (t > this.deathDuration) this.deathDone = true;
  }
}
