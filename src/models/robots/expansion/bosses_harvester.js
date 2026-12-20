// "Harvester" mini-boss: ~5 m long, 3.6 m tall four-legged scrap reclaimer in worn ochre/rust plant livery.
// Spider-splayed legs (IK, 4-beat gait), two rotating circular-saw arms in front, an overflowing scrap hopper,
// a rear chute that spits Nibblers (summon(): flap blows open + scrap spray), rocket pods on the shoulders
// (muzzles[0] hops between the tubes during a salvo) and a caged glowing core slung under the hopper
// (weak spot 'core', visible between the legs).
// attack(): right after a windup (primary melee) = double saw chop into the ground; otherwise = rocket salvo.
import * as THREE from 'three';
import { G, Parts, bone, Gait, hb, clamp, lerp, smooth, damp, spring, easeIn, easeOut, noise1, rng, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { splayLeg, makeRing, tickRing, makeFlash, emitAt } from './bosses_common.js';

const C = { ochre: 0xc08e2c, ochreDk: 0x8c6522, rust: 0x6e3c22, steel: 0x474b50, dark: 0x26282b, bare: 0xa4a8ac, black: 0x141516, blade: 0xc4c8cc };
const BODY_Y = 1.95, L1 = 1.6, L2 = 2.3, FOOT = 0.26;
const LEGS = [['FL', 1, 1], ['FR', -1, 1], ['BL', 1, -1], ['BR', -1, -1]];
const HIP = (s, zs) => [s * 0.95, -0.2, zs * 1.05];
const REST = (s, zs) => [s * 2.1, FOOT, zs * 1.5 + 0.05];
const TUBES = [];

function halfDisc(r, t) {
  const pts = [];
  for (let i = 0; i <= 12; i++) { const a = (i / 12) * Math.PI; pts.push([Math.cos(a) * r, Math.sin(a) * r]); }
  return G.extrude(pts, t, 0.015, 1);
}

function buildHarvester() {
  const root = new THREE.Group();
  const ch = bone('chassis', root, [0, BODY_Y, 0]);
  {
    const P = new Parts(0.45);
    // deck frame + side skirts
    P.add('metal', G.box(1.9, 0.45, 3.1, 0.1), { p: [0, 0, -0.1], c: C.steel });
    P.pair('paint', () => G.plate(2.6, 0.55, 0.1, 0.14), { p: [0.98, -0.02, -0.1], r: [0, Math.PI / 2, 0], c: C.ochreDk });
    P.pair('hazard', () => G.box(0.04, 0.12, 2.4, 0.01), { p: [1.04, -0.2, -0.1], c: 0xffffff, uvMul: [1, 10] });
    for (let i = 0; i < 5; i++) P.pair('metal', () => G.cyl(0.03, 0.03, 0.04, 6), { p: [1.04, 0.18, -1.1 + i * 0.5], r: [0, 0, Math.PI / 2], c: C.bare });
    // scrap hopper (open bin) + ribs + rim
    P.add('paint', G.taper(2.3, 1.7, 1.25, 2.5, 1.9), { p: [0, 0.85, -0.4], c: C.ochre, flat: true });
    P.add('metal', G.box(2.05, 0.06, 2.25, 0.02), { p: [0, 1.46, -0.4], c: C.black });
    for (const z of [-1.4, -0.4, 0.6]) P.add('metal', G.box(2.42, 0.1, 0.1, 0.02), { p: [0, 1.48, z * 0.98], c: C.rust });
    for (const z of [-1.2, -0.4, 0.4]) P.pair('metal', () => G.box(0.1, 1.2, 0.14, 0.02), { p: [1.05, 0.85, z], r: [0, 0, -0.22], c: C.rust });
    P.add('hazard', G.box(2.3, 0.14, 0.05, 0.01), { p: [0, 1.36, 0.86], r: [-0.22, 0, 0], c: 0xffffff, uvMul: [8, 1] });
    // scrap heap poking out of the hopper
    const R = rng(77);
    for (let i = 0; i < 16; i++) {
      const x = (R() - 0.5) * 1.7, z = -0.4 + (R() - 0.5) * 1.9, sz = 0.15 + R() * 0.3;
      const col = [C.rust, C.steel, C.bare, C.dark, C.ochreDk][i % 5];
      if (i % 3 === 0) P.add('metal', G.cyl(sz * 0.4, sz * 0.4, sz * 2.2, 8), { p: [x, 1.42 + R() * 0.1, z], r: [R() * 3, R() * 3, R() * 3], c: col });
      else P.add('metal', G.box(sz * 1.4, sz, sz * 0.9, 0.02), { p: [x, 1.44 + R() * 0.08, z], r: [R() * 3, R() * 3, R() * 3], c: col });
    }
    P.decal(3, 0.5, 0.5, { p: [1.16, 0.85, -0.4], r: [0, Math.PI / 2, -0.22] });
    P.decal(13, 0.5, 0.5, { p: [-1.16, 0.85, -0.4], r: [0, -Math.PI / 2, 0.22] });
    // rear chute
    P.add('metal', G.tube([[0, 0.7, -1.35], [0, 0.45, -1.85], [0, -0.25, -2.0], [0, -0.6, -1.95]], 0.3, 16, 10), { c: C.rust });
    P.add('metal', G.torus(0.32, 0.06, 6, 18), { p: [0, -0.6, -1.95], r: [Math.PI / 2, 0, 0], c: C.dark });
    for (const y of [0.3, -0.1]) P.add('metal', G.torus(0.31, 0.04, 6, 16), { p: [0, y, -1.98], r: [Math.PI / 2 - 0.1, 0, 0], c: C.bare });
    // front cab collar + arm mounts
    P.add('metal', G.box(1.8, 0.5, 0.4, 0.08), { p: [0, 0.05, 1.5], c: C.dark });
    P.pair('metal', () => G.cyl(0.24, 0.24, 0.3, 16), { p: [0.78, -0.02, 1.55], r: [0, 0, Math.PI / 2], c: C.steel });
    // hip housings
    for (const [, s, zs] of LEGS) { const h = HIP(s, zs); P.add('metal', G.cyl(0.26, 0.3, 0.3, 14), { p: [h[0], h[1] + 0.05, h[2]], c: C.dark }); }
    // core cage under the hopper
    P.add('metal', G.cyl(0.5, 0.5, 0.1, 18), { p: [0, -0.27, -0.25], c: C.dark });
    P.add('metal', G.cyl(0.38, 0.38, 0.08, 16), { p: [0, -1.0, -0.25], c: C.dark });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; P.add('metal', G.box(0.05, 0.72, 0.05, 0.01), { p: [Math.cos(a) * 0.44, -0.63, -0.25 + Math.sin(a) * 0.44], r: [Math.sin(a) * 0.12, 0, -Math.cos(a) * 0.12], c: C.steel }); }
    P.pair('dark', () => G.hose([[0.4, -0.25, 0.2], [0.55, -0.6, 0.0], [0.4, -0.85, -0.2]], 0.05, 6), { c: C.black });
    P.build(ch);
    const E = new Parts(1);
    E.add('g_hot', G.sphere(0.32, 18, 12), { p: [0, -0.63, -0.25] });
    E.add('g_hot', G.cyl(0.12, 0.12, 0.7, 10), { p: [0, -0.63, -0.25] });
    E.build(ch);
  }
  // cab / sensor head
  const cab = bone('cab', ch, [0, 0.35, 1.75]);
  {
    const P = new Parts(0.6);
    const prof = [[-0.3, -0.35], [0.25, -0.35], [0.5, -0.1], [0.42, 0.2], [0.05, 0.35], [-0.3, 0.3]];
    P.add('paint', G.extrude(prof, 1.1, 0.06), { r: [0, -Math.PI / 2, 0], c: C.ochre });
    P.add('metal', G.box(0.9, 0.18, 0.22, 0.04), { p: [0, 0.02, 0.38], r: [0.35, 0, 0], c: C.black });
    for (let i = 0; i < 5; i++) P.add('metal', G.box(0.7, 0.03, 0.04, 0.01), { p: [0, -0.15 - i * 0.04, 0.45], c: C.bare });
    P.pair('metal', () => G.cyl(0.11, 0.11, 0.16, 12), { p: [0.34, 0.06, 0.42], r: [Math.PI / 2 + 0.35, 0, 0], c: C.dark });
    P.add('metal', G.cyl(0.14, 0.14, 0.16, 12), { p: [0, 0.07, 0.45], r: [Math.PI / 2 + 0.35, 0, 0], c: C.dark });
    P.add('metal', G.cyl(0.015, 0.015, 0.8, 5), { p: [-0.4, 0.6, -0.1], r: [-0.25, 0, 0.1], c: C.bare });
    P.add('metal', G.box(0.2, 0.12, 0.12, 0.03), { p: [0.38, 0.38, 0], c: C.dark });
    P.build(cab);
    const E = new Parts(1);
    E.pair('g_red', () => G.cyl(0.075, 0.075, 0.03, 12), { p: [0.34, 0.06, 0.51], r: [Math.PI / 2 + 0.35, 0, 0] });
    E.add('g_red', G.cyl(0.1, 0.1, 0.03, 12), { p: [0, 0.07, 0.54], r: [Math.PI / 2 + 0.35, 0, 0] });
    E.add('g_red', G.box(0.1, 0.05, 0.05, 0.01), { p: [0.38, 0.44, 0.05] });
    E.build(cab);
  }
  bone('eye', cab, [0, 0.07, 0.56]);
  // saw arms
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const arm = bone('arm' + n, ch, [s * 0.88, -0.02, 1.55]);
    const P = new Parts(0.5);
    P.add('metal', G.cyl(0.2, 0.2, 0.36, 14), { r: [0, 0, Math.PI / 2], c: C.dark });
    P.add('paint', G.box(0.3, 0.36, 1.15, 0.07), { p: [0, -0.05, 0.5], r: [0.12, 0, 0], c: C.ochre });
    P.add('metal', G.box(0.31, 0.06, 0.7, 0.01), { p: [0, 0.14, 0.5], r: [0.12, 0, 0], c: C.rust });
    P.add('metal', G.cyl(0.07, 0.07, 0.9, 10), { p: [0, -0.3, 0.45], r: [Math.PI / 2 + 0.12, 0, 0], c: C.bare });
    P.add('metal', G.cyl(0.1, 0.1, 0.5, 10), { p: [0, -0.28, 0.2], r: [Math.PI / 2 + 0.12, 0, 0], c: C.dark });
    // blade guard + motor housing at the tip
    P.add('paint', G.torus(0.86, 0.07, 6, 20, Math.PI), { p: [0, -0.18, 1.1], r: [0, Math.PI / 2, 0], c: C.ochreDk });
    P.add('paint', halfDisc(0.88, 0.05), { p: [s * 0.13, -0.18, 1.1], r: [0, Math.PI / 2, 0], c: C.ochre });
    P.add('metal', G.cyl(0.2, 0.2, 0.28, 14), { p: [s * 0.0, -0.18, 1.1], r: [0, 0, Math.PI / 2], c: C.steel });
    P.build(arm);
    const saw = bone('saw' + n, arm, [-s * 0.06, -0.18, 1.1]);
    const S = new Parts(0.8);
    S.add('metal', G.cyl(0.78, 0.78, 0.04, 32), { r: [0, 0, Math.PI / 2], c: C.blade });
    S.add('metal', G.cyl(0.16, 0.16, 0.12, 12), { r: [0, 0, Math.PI / 2], c: C.dark });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; S.add('metal', G.cyl(0.08, 0.08, 0.05, 8), { p: [0, Math.cos(a) * 0.45, Math.sin(a) * 0.45], r: [0, 0, Math.PI / 2], c: C.dark }); }
    for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; S.add('metal', G.sharp(0.05, 0.1, 0.12), { p: [0, Math.cos(a) * 0.81, Math.sin(a) * 0.81], r: [a + 0.4, 0, 0], c: C.bare }); }
    S.build(saw);
    const E = new Parts(1);
    E.add('g_orange', G.torus(0.7, 0.018, 4, 32), { r: [0, Math.PI / 2, 0], s: [1, 1, 1] });
    E.build(saw);
  }
  // shoulder rocket pods (one bone, tilts up for a salvo)
  TUBES.length = 0;
  const pods = bone('pods', ch, [0, 0.55, 0.75]);
  {
    const P = new Parts(0.5);
    for (const s of [1, -1]) {
      P.add('paint', G.box(0.55, 0.5, 0.8, 0.07), { p: [s * 1.42, 0, 0], c: C.ochre });
      P.add('paint', G.box(0.58, 0.1, 0.84, 0.03), { p: [s * 1.42, 0.24, 0], c: C.rust });
      P.add('metal', G.box(0.48, 0.42, 0.08, 0.02), { p: [s * 1.42, 0, 0.41], c: C.dark });
      P.add('metal', G.box(0.4, 0.14, 0.4, 0.03), { p: [s * 1.2, -0.3, -0.1], c: C.steel });
      for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
        const x = s * 1.42 + (c - 1) * 0.14, y = (r - 0.5) * 0.18;
        P.add('metal', G.cyl(0.055, 0.055, 0.06, 10, true), { p: [x, y, 0.46], r: [Math.PI / 2, 0, 0], c: C.bare });
        P.add('metal', G.cyl(0.045, 0.045, 0.02, 8), { p: [x, y, 0.44], r: [Math.PI / 2, 0, 0], c: C.black });
        TUBES.push([x, y]);
      }
    }
    P.add('metal', G.cyl(0.08, 0.08, 2.4, 10), { p: [0, -0.3, -0.1], r: [0, 0, Math.PI / 2], c: C.dark });
    P.build(pods);
  }
  bone('mzPods', pods, [1.42, 0, 0.5]);
  // chute flap (hinged on top of the mouth)
  const flap = bone('flap', ch, [0, -0.32, -2.02]);
  {
    const P = new Parts(0.6);
    P.add('metal', G.box(0.72, 0.62, 0.06, 0.02), { p: [0, -0.3, -0.02], r: [-0.12, 0, 0], c: C.rust });
    P.add('metal', G.cyl(0.05, 0.05, 0.76, 8), { r: [0, 0, Math.PI / 2], c: C.dark });
    for (let i = 0; i < 3; i++) P.add('metal', G.box(0.66, 0.04, 0.03, 0.01), { p: [0, -0.12 - i * 0.18, -0.06], r: [-0.12, 0, 0], c: C.bare });
    P.build(flap);
  }
  // legs
  for (const [n, s, zs] of LEGS) {
    const yawB = bone('hy' + n, ch, HIP(s, zs));
    const th = bone('ht' + n, yawB, [0, 0, 0]);
    {
      const P = new Parts(0.5);
      P.add('metal', G.cyl(0.22, 0.22, 0.4, 14), { r: [0, 0, Math.PI / 2], c: C.dark });
      P.add('paint', G.taper(0.3, 0.38, L1 - 0.2, 0.4, 0.5), { p: [0, -L1 / 2, 0], c: C.ochre, flat: true });
      P.add('paint', G.plate(0.3, L1 - 0.5, 0.06, 0.08), { p: [0, -L1 / 2, 0.27], c: C.ochreDk });
      P.add('metal', G.cyl(0.2, 0.2, 0.42, 14), { p: [0, -L1, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      P.add('dark', G.hose([[0.12, -0.1, -0.22], [0.16, -L1 / 2, -0.32], [0.12, -L1 + 0.1, -0.22]], 0.045, 7), { c: C.black });
      P.build(th);
    }
    const sn = bone('hs' + n, th, [0, -L1, 0]);
    {
      const P = new Parts(0.5);
      P.add('metal', G.taper(0.36, 0.18, L2 - 0.25, 0.4, 0.2), { p: [0, -L2 / 2 + 0.05, 0], c: C.steel, flat: true });
      P.add('metal', G.box(0.3, 0.5, 0.36, 0.06), { p: [0, -0.25, 0], c: C.rust });
      P.add('metal', G.cyl(0.04, 0.04, L2 - 0.6, 6), { p: [0, -L2 / 2, -0.16], c: C.bare });
      P.add('metal', G.cyl(0.13, 0.13, 0.28, 10), { p: [0, -L2 + 0.02, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      // spiked foot (folded into the shin mesh: the spike does not need to stay level)
      P.add('metal', G.cone(0.16, FOOT + 0.04, 8), { p: [0, -L2 - FOOT / 2, 0], r: [Math.PI, 0, 0], c: C.dark });
      for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU; P.add('metal', G.box(0.07, 0.05, 0.3, 0.01), { p: [Math.sin(a) * 0.15, -L2 - FOOT + 0.05, Math.cos(a) * 0.15], r: [0.25, a, 0], c: C.steel }); }
      P.build(sn);
    }
  }
  return root;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _f = new THREE.Vector3();

export class HarvesterRig extends HeavyRig {
  constructor() {
    super('harvester', buildHarvester);
    const B = this.B;
    this.gait = new Gait({ stride: 1.5, strideK: 0.4, maxStride: 2.2, duty: 0.74, lift: 0.4, offsets: [0, 0.5, 0.75, 0.25] });
    this.hitboxes = [
      hb(B.chassis, 0, -0.63, -0.25, 0.5, 'core'),
      hb(B.cab, 0.2, 0, 0.08, 0.45, 'head'), hb(B.cab, -0.2, 0, 0.08, 0.45, 'head'),
      hb(B.chassis, 0, 0.95, -0.4, 1.25, 'body'),
      hb(B.chassis, 0.75, 1.05, 0.25, 0.62, 'body'), hb(B.chassis, -0.75, 1.05, 0.25, 0.62, 'body'),
      hb(B.chassis, 0.75, 1.05, -1.05, 0.62, 'body'), hb(B.chassis, -0.75, 1.05, -1.05, 0.62, 'body'),
      hb(B.chassis, 0.8, 0.05, -0.1, 0.5, 'body'), hb(B.chassis, -0.8, 0.05, -0.1, 0.5, 'body'),
      hb(B.chassis, 0, 0.25, 1.15, 0.6, 'body'),
      hb(B.chassis, 0, 0.25, -1.35, 0.6, 'body'),
      hb(B.chassis, 0, 0.1, -2.0, 0.42, 'body'),
      hb(B.pods, 1.42, 0, 0.05, 0.52, 'body'), hb(B.pods, -1.42, 0, 0.05, 0.52, 'body'),
      hb(B.flap, 0, -0.3, 0, 0.4, 'body'), hb(B.chassis, 0.85, -0.1, 1.0, 0.42, 'body'), hb(B.chassis, -0.85, -0.1, 1.0, 0.42, 'body'),
      hb(B.chassis, 0.85, -0.1, -1.2, 0.42, 'body'), hb(B.chassis, -0.85, -0.1, -1.2, 0.42, 'body'),
      hb(B.sawL, 0, 0, 0, 0.75, 'limb'), hb(B.sawR, 0, 0, 0, 0.75, 'limb'),
      hb(B.armL, 0, -0.05, 0.45, 0.3, 'limb'), hb(B.armR, 0, -0.05, 0.45, 0.3, 'limb'),
    ];
    for (const [n] of LEGS) this.hitboxes.push(hb(B['ht' + n], 0, -L1 / 2, 0, 0.32, 'limb'), hb(B['hs' + n], 0, -L2 * 0.35, 0, 0.28, 'limb'), hb(B['hs' + n], 0, -L2 + 0.05, 0, 0.3, 'limb'));
    this.podMuzzle = B.mzPods;
    this.muzzles = [this.podMuzzle];
    this.eyes = B.eye;
    this.tubeFlash = makeFlash(0xffa040, 0.2); B.pods.add(this.tubeFlash);
    this.ring = makeRing(0xffb060); this.root.add(this.ring); this.ringSt = { t: null };
    this.legs = LEGS.map(([n, s, zs]) => ({ y: B['hy' + n], t: B['ht' + n], s: B['hs' + n], f: null, rest: REST(s, zs), cur: new THREE.Vector3(...REST(s, zs)) }));
    this.lastWind = -10; this.chopT = -1; this.salvoT = -1; this.summonT = -1; this.shot = 0; this.flashT = null;
    this.sawAng = 0; this.spin = 3; this.raise = 0;
    this.jolt = { x: 0, v: 0 }; this.camYaw = 0;
    this.deathDuration = 6.5;
  }

  onAttack() {
    if (this.time - this.lastWind < 0.4) { this.chopT = 0; }
    else { this.salvoT = 0; this.shot = 0; this._placeTube(0); }
  }

  summon() {
    this.summonT = 0;
    this.puff ||= this.fx('smoke', 30);
    this.scrap ||= this.fx('ember', 50);
    emitAt(this, this.puff, this.B.chassis, 8, { spread: 1.4, up: 0.6, life: 1.6, color: [0.45, 0.4, 0.34], jitter: 0.5 }, 0, -0.8, -2.2);
    emitAt(this, this.scrap, this.B.chassis, 25, { spread: 2, up: 2, life: 0.7, color: [1, 0.7, 0.35] }, 0, -0.7, -2.1);
  }

  _placeTube(k) {
    const T = TUBES[(k * 5) % TUBES.length];
    this.podMuzzle.position.set(T[0], T[1], 0.5);
    this.tubeFlash.position.set(T[0], T[1], 0.55);
  }

  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    if (a.state === 'windup') this.lastWind = t;
    const wind = a.state === 'windup' ? smooth(this.windP) : 0;
    // saw chop
    let chop = 0, chopUp = 0;
    if (this.chopT >= 0) {
      const p0 = this.chopT; this.chopT += dt; const c = this.chopT;
      chop = c < 0.14 ? easeIn(c / 0.14) : c < 0.5 ? 1 : Math.max(0, 1 - (c - 0.5) / 0.6);
      chopUp = Math.max(0, 1 - c / 0.14);
      if (p0 < 0.14 && c >= 0.14) {
        this.onStep?.(2, true); this.jolt.v -= 2.5; this.ringSt.t = 0;
        this.sparks ||= this.fx('spark', 80);
        this.dust ||= this.fx('smoke', 30);
        for (const n of ['L', 'R']) {
          emitAt(this, this.sparks, B['saw' + n], 22, { spread: 4, up: 4, life: 0.6, color: [1, 0.7, 0.3] }, 0, -0.7, 0.2);
          emitAt(this, this.dust, B['saw' + n], 5, { spread: 1.6, up: 0.6, life: 1.5, color: [0.5, 0.45, 0.38], jitter: 0.6 }, 0, -0.7, 0.2);
        }
      }
      if (c > 1.2) this.chopT = -1;
    }
    // rocket salvo
    let salvo = 0;
    if (this.salvoT >= 0) {
      this.salvoT += dt;
      const k = Math.floor(this.salvoT / 0.14) + 1;
      if (k !== this.shot && k <= 6) { this.shot = k; this._placeTube(k); this.flashT = 0; }
      salvo = 1;
      if (this.salvoT > 1.1) { this.salvoT = -1; this.tubeFlash.visible = false; }
    }
    let kick = 0;
    if (this.flashT != null) { this.flashT += dt; const f = Math.max(0, 1 - this.flashT / 0.08); kick = Math.max(0, 1 - this.flashT / 0.12); this.tubeFlash.visible = f > 0 && salvo > 0; this.tubeFlash.scale.setScalar(0.6 + f); }
    // summon: flap blows open, rear dips
    let open = 0;
    if (this.summonT >= 0) { this.summonT += dt; const u = this.summonT; open = u < 0.12 ? u / 0.12 : u < 1.0 ? 1 : Math.max(0, 1 - (u - 1.0) / 0.5); if (u > 1.6) this.summonT = -1; }
    this.raise = damp(this.raise, salvo ? 1 : 0, salvo ? 8 : 2, dt);
    const busy = this.chopT >= 0;
    g.update(dt, busy || a.state === 'windup' ? 0 : a.speed || 0);
    for (let i = 0; i < 4; i++) if (g.feet[i].landed) { this.onStep?.(i, true); this.jolt.v -= 0.7 * g.w; }
    spring(this.jolt, 0, 40, 7, dt);
    const w = g.w, ph = g.p * TAU;
    const fl = this.flinchAmt(), stun = a.stunned ? 1 : 0, jit = stun ? noise1(t * 20) * 0.03 : 0;
    // body: gentle 4-beat bob + roll, rears back on windup, lunges into the chop
    const bob = 0.07 * w * (0.5 + 0.5 * Math.cos(4 * ph));
    B.chassis.position.set(0.05 * w * Math.sin(ph), BODY_Y - bob + this.jolt.x * 0.06 + wind * 0.12 - chop * 0.32 + Math.sin(t * 1.3) * 0.015, -wind * 0.15 + chop * 0.25);
    B.chassis.rotation.set(-wind * 0.12 + chop * 0.14 - open * 0.05 + fl * -0.06 + jit, 0.04 * w * Math.sin(ph), 0.03 * w * Math.sin(ph + 1) + jit);
    // cab tracks the aim / scans
    const aimY = clamp(a.aimYaw || 0, -0.8, 0.8);
    this.camYaw = damp(this.camYaw, aimY, 3, dt);
    B.cab.rotation.set(-clamp(a.aimPitch || 0, -0.3, 0.3) * 0.5 + Math.sin(t * 0.9) * 0.04, this.camYaw * 0.5 + Math.sin(t * 0.45) * 0.3 * (1 - wind), 0);
    // saw arms: idle sway, raised on windup, chop down
    const targetSpin = wind > 0 || busy ? 26 : a.state === 'attack' ? 20 : 4 + w * 2;
    this.spin = damp(this.spin, stun ? (Math.random() < 0.3 ? 0 : 8) : targetSpin, 3, dt);
    this.sawAng += this.spin * dt;
    for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
      const sway = Math.sin(ph + (s > 0 ? 0 : Math.PI)) * 0.06 * w + Math.sin(t * 0.8 + s) * 0.03;
      B['arm' + n].rotation.set(-0.12 + sway - wind * 0.85 + chop * 0.75 - chopUp * 0.0 + jit * 2, s * (0.04 - chop * 0.03), 0);
      B['saw' + n].rotation.x = -this.sawAng;
    }
    // pods tilt up and kick per shot
    B.pods.rotation.x = -this.raise * 0.35 - clamp(a.aimPitch || 0, -0.2, 0.4) * this.raise * 0.5;
    B.pods.position.z = 0.75 - kick * 0.08;
    B.flap.rotation.x = -open * 1.25 - Math.max(0, Math.sin(t * 3)) * 0.03;
    // glows
    this.inst.setGlow(stun ? Math.random() * 1.5 : 1, 'g_red');
    this.inst.setGlow(0.85 + 0.3 * Math.sin(t * 2.6) + fl * 0.8 + open * 0.6, 'g_hot');
    this.inst.setGlow(clamp(this.spin / 16, 0.15, 1.6), 'g_orange');
    // legs (feet planted in root space; body moves over them)
    this.root.updateMatrixWorld(true);
    for (let i = 0; i < 4; i++) {
      const L = this.legs[i], f = g.feet[i];
      _f.set(L.rest[0], L.rest[1] + f.y, L.rest[2] + f.z);
      L.cur.copy(_f);
      splayLeg(this.root, L.y, L.t, L.s, L.f, L1, L2, _f, true);
    }
    tickRing(this.ring, this.ringSt, dt, 0, 3.0, 5, 0.6);
  }

  onDie() {
    this.setupFall(1.2, _v.set(this._impulse.x, 0, this._impulse.z * 0.4 + 0.3).normalize());
    this.fire = this.fx('firebig', 50);
    this.smoke = this.fx('smokebig', 40);
    this.embers = this.fx('ember', 110);
    this.stage = 0;
    this.y0 = this.B.chassis.position.y;
    this.tubeFlash.visible = false; this.ring.visible = false;
  }

  deathUpdate(dt, t) {
    const B = this.B;
    // 0-1.0 core overload: shudder, saws wind down, sparks under the hopper
    const shud = t < 1.0 ? noise1(t * 30) * 0.04 : 0;
    this.spin = damp(this.spin, 0, 1.5, dt); this.sawAng += this.spin * dt;
    for (const n of ['L', 'R']) if (B['saw' + n].parent === B['arm' + n]) B['saw' + n].rotation.x = -this.sawAng;
    if (t < 1.0) {
      this.inst.setGlow(1.5 + Math.random() * 2.5, 'g_hot');
      if (Math.random() < dt * 25) emitAt(this, this.embers, B.chassis, 4, { spread: 2.5, up: 2.5, life: 0.7 }, 0, -0.63, -0.25);
    }
    if (this.stage === 0 && t >= 1.0) {
      this.stage = 1; this.onStep?.(3, true);
      emitAt(this, this.embers, B.chassis, 60, { spread: 6, up: 5, life: 1.3 }, 0, -0.6, -0.25);
      emitAt(this, this.smoke, B.chassis, 10, { spread: 2.5, up: 1.2, life: 3, color: [0.3, 0.27, 0.24], jitter: 1.5 }, 0, -0.6, -0.25);
      const fd = this._fallDir;
      this.wreck.add(B.pods, _v.set(fd.x * 2, 5.5, fd.z * 2 - 1), _w.set(2, 1.5, 3), 0.4, { bounce: 0.3 });
      this.wreck.add(B.sawL, _v.set(2.5, 2, 2.5), _w.set(6, 0, 0), 0.75, { bounce: 0.2, friction: 0.85 });
    }
    // 1.0-2.4 legs buckle outward, body slumps toward the fall side
    const slump = easeIn(clamp((t - 1.0) / 1.4, 0, 1));
    B.chassis.position.y = lerp(this.y0, 0.95, slump) + shud;
    B.chassis.position.z = damp(B.chassis.position.z, 0, 3, dt);
    B.chassis.rotation.x = damp(B.chassis.rotation.x, 0.08, 2, dt);
    B.cab.rotation.x = damp(B.cab.rotation.x, 0.4 * slump, 3, dt);
    for (const n of ['L', 'R']) B['arm' + n].rotation.x = damp(B['arm' + n].rotation.x, 0.5 * slump, 3, dt);
    this.root.updateMatrixWorld(true);
    for (let i = 0; i < 4; i++) {
      const L = this.legs[i];
      _f.copy(L.cur); _f.x *= 1 + slump * 0.25; _f.y = FOOT;
      splayLeg(this.root, L.y, L.t, L.s, L.f, L1, L2, _f, true);
    }
    const ang = t > 1.6 ? easeIn(clamp((t - 1.6) / 0.8, 0, 1)) * 0.28 : 0;
    const sink = t > 5.6 ? (t - 5.6) * 1.2 : 0;
    this.topple(this._fallAxis, ang, this._pivot, sink);
    if (this.stage === 1 && t >= 2.4) {
      this.stage = 2; this.onStep?.(4, true);
      this.wreck.add(B.sawR, _v.set(-2.5, 1.5, 2), _w.set(5, 0, 0), 0.75, { bounce: 0.2, friction: 0.85 });
      this.wreck.add(B.cab, _v.set(0.5, 4, 3), _w.set(3, 2, 1), 0.4, { bounce: 0.3 });
      emitAt(this, this.smoke, B.chassis, 14, { spread: 3.5, up: 1, life: 3, color: [0.42, 0.38, 0.33], jitter: 2.5 }, 0, -0.9, 0);
      emitAt(this, this.embers, B.chassis, 70, { spread: 6, up: 7, life: 1.4 }, 0, 1.4, -0.4);
    }
    if (t > 2.0 && t < 6.0) {
      if (Math.random() < dt * 18) emitAt(this, this.fire, B.chassis, 1, { spread: 0.6, up: 1.5, life: 0.9, color: [1, 0.45, 0.12], jitter: 1.2 }, 0, 1.4, -0.4);
      if (Math.random() < dt * 8) emitAt(this, this.smoke, B.chassis, 1, { spread: 0.6, up: 2.4, life: 3, color: [0.17, 0.16, 0.15], jitter: 1.2 }, 0, 1.6, -0.4);
      if (Math.random() < dt * 10) emitAt(this, this.embers, B.chassis, 3, { spread: 2, up: 4, life: 1 }, 0, 1.4, -0.4);
    }
    if (t >= 1.0) this.inst.setGlow(Math.max(0.1, 2.2 - (t - 1.0) * 0.5), 'g_hot');
    this.inst.setGlow(t < 1.4 ? (Math.random() < 0.5 ? 0.1 : 1.6) : Math.max(0, 1 - (t - 1.4)), 'g_red');
    this.inst.setGlow(clamp(this.spin / 16, 0, 1), 'g_orange');
    this.inst.setScorch(clamp((t - 1) * 0.25, 0, 0.6));
    if (sink) for (const it of this.wreck.items) it.obj.position.y -= dt * 1.2;
    if (t > this.deathDuration) this.deathDone = true;
  }
}
