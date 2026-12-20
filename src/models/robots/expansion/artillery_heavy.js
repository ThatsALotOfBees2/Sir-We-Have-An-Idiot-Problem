// Artillery family, multi-legged / tracked: corroder, inferno, bombard. See artillery.js.
import * as THREE from 'three';
import { G, Parts, bone, hb } from '../heavyKit.js';
import { ArtRig, clamp, lerp, smooth, damp, spring, easeIn, noise1, TAU } from './artillery_base.js';

const HALF = Math.PI / 2;
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

/** Hip-yaw / thigh / shin bones for a multi-leg rig. */
function legBones(body, legs, L1) {
  for (const L of legs) {
    const hip = bone('hip' + L.n, body, L.hip);
    const th = bone('th' + L.n, hip, [0, 0, 0]);
    bone('sn' + L.n, th, [0, -L1, 0]);
  }
}

// ============================================================================ CORRODER
// Squat four-legged acid lobber: hazmat-yellow shell, two bulbous glowing acid tanks, stubby fat mortar.
const CR = { tank: 0x48573c, yel: 0xc39a22, yelDk: 0x8a6c18, rust: 0x6a4527, dark: 0x2a2a25, steel: 0x50544f, bare: 0x9a9a8c, black: 0x171816, glass: 0x29402a };
const CRC = { hullY: 0.86, L1: 0.5, L2: 0.62 };
const CR_LEGS = [
  { n: 'FL', hip: [0.42, -0.06, 0.32], fx: 0.86, fz: 0.74 }, { n: 'FR', hip: [-0.42, -0.06, 0.32], fx: -0.86, fz: 0.74 },
  { n: 'RL', hip: [0.42, -0.06, -0.32], fx: 0.86, fz: -0.7 }, { n: 'RR', hip: [-0.42, -0.06, -0.32], fx: -0.86, fz: -0.7 },
];
const CR_DRIPS = [[0.53, -0.12, -0.22], [-0.53, -0.12, -0.22]];

function buildCorroder() {
  const root = new THREE.Group(), C = CR;
  const hull = bone('hull', root, [0, CRC.hullY, 0]);
  {
    const P = new Parts(0.7);
    P.add('paint', G.box(1.0, 0.46, 0.96, 0.12, 2), { c: C.yel });
    P.add('paint', G.plate(0.86, 0.2, 0.07, 0.06), { p: [0, 0.05, 0.49], r: [-0.25, 0, 0], c: C.yelDk });
    P.add('paint', G.plate(0.84, 0.32, 0.07, 0.08), { p: [0.51, -0.02, 0], r: [0, HALF, 0], c: C.yelDk });
    P.add('paint', G.plate(0.84, 0.32, 0.07, 0.08), { p: [-0.51, -0.02, 0], r: [0, HALF, 0], c: C.yelDk });
    P.add('metal', G.box(0.86, 0.12, 0.82, 0.04), { p: [0, -0.27, 0], c: C.dark });
    for (const L of CR_LEGS) P.add('metal', G.cyl(0.12, 0.12, 0.14, 14), { p: [L.hip[0], L.hip[1], L.hip[2]], c: C.dark });
    // acid tanks: rust shells, metal hoops, valves and a feed manifold to the mortar
    for (const s of [1, -1]) {
      const x = s * 0.27;
      P.add('paint', G.sphere(0.32, 18, 14), { p: [x, 0.56, -0.18], c: C.tank });
      P.add('metal', G.torus(0.325, 0.03, 6, 22), { p: [x, 0.56, -0.18], r: [0, HALF, 0], c: C.steel });
      P.add('metal', G.cyl(0.18, 0.22, 0.12, 14), { p: [x, 0.28, -0.18], c: C.dark });
      P.add('metal', G.cyl(0.06, 0.06, 0.1, 10), { p: [x, 0.9, -0.18], c: C.steel });
      P.add('metal', G.cyl(0.09, 0.09, 0.03, 10), { p: [x, 0.95, -0.18], c: C.black });
      P.add('metal', G.hose([[x, 0.42, 0.05], [x * 0.6, 0.38, 0.16], [s * 0.08, 0.34, 0.2]], 0.035, 6), { c: C.black });
      P.add('metal', G.cyl(0.04, 0.05, 0.1, 8), { p: [s * 0.53, -0.08, -0.22], r: [0, 0, s * HALF], c: C.steel });
    }
    P.add('metal', G.cyl(0.06, 0.07, 0.62, 10), { p: [-0.32, 0.5, -0.42], c: C.dark });
    P.add('metal', G.cyl(0.08, 0.08, 0.05, 10), { p: [-0.32, 0.82, -0.42], c: C.black });
    P.add('metal', G.box(0.26, 0.1, 0.24, 0.03), { p: [0, 0.27, 0.24], c: C.steel });
    P.add('hazard', G.box(0.9, 0.08, 0.04, 0.01), { p: [0, -0.15, 0.49], c: 0xffffff, uvMul: [5, 1] });
    P.add('hazard', G.box(0.04, 0.08, 0.7, 0.01), { p: [0.55, -0.16, 0], c: 0xffffff, uvMul: [1, 4] });
    P.add('hazard', G.box(0.04, 0.08, 0.7, 0.01), { p: [-0.55, -0.16, 0], c: 0xffffff, uvMul: [1, 4] });
    P.build(hull);
    const E = new Parts(1);
    for (const s of [1, -1]) {
      const x = s * 0.27;
      // sight-glass bands showing the acid
      E.add('g_green', G.torus(0.318, 0.02, 6, 22), { p: [x, 0.5, -0.18], r: [HALF, 0, 0] });
      E.add('g_green', G.torus(0.27, 0.018, 6, 22), { p: [x, 0.68, -0.18], r: [HALF, 0, 0] });
      E.add('g_green', G.box(0.04, 0.26, 0.02, 0.008), { p: [x, 0.56, 0.135] });
      E.add('g_green', G.cyl(0.03, 0.03, 0.02, 8), { p: [s * 0.585, -0.08, -0.22], r: [0, 0, HALF] });
    }
    E.build(hull);
  }
  legBones(hull, CR_LEGS, CRC.L1);
  const head = bone('head', hull, [0, -0.04, 0.52]);
  {
    const P = new Parts(1.2);
    P.add('metal', G.box(0.4, 0.14, 0.14, 0.04), { c: C.dark });
    P.add('metal', G.box(0.42, 0.04, 0.16, 0.01), { p: [0, 0.08, 0], c: C.yelDk });
    for (const s of [1, -1]) P.add('metal', G.box(0.05, 0.12, 0.12, 0.015), { p: [s * 0.17, -0.1, 0.06], r: [0.4, 0, s * 0.2], c: C.steel });
    P.build(head);
    const E = new Parts(1);
    E.add('g_red', G.cyl(0.035, 0.035, 0.02, 10), { p: [0.08, 0.0, 0.075], r: [HALF, 0, 0] });
    E.add('g_red', G.cyl(0.035, 0.035, 0.02, 10), { p: [-0.08, 0.0, 0.075], r: [HALF, 0, 0] });
    E.add('g_red', G.cyl(0.018, 0.018, 0.02, 8), { p: [0, 0.03, 0.075], r: [HALF, 0, 0] });
    E.build(head);
  }
  bone('eye', head, [0, 0, 0.09]);
  const mt = bone('mt', hull, [0, 0.36, 0.26]);
  {
    const P = new Parts(1);
    P.add('metal', G.cyl(0.1, 0.1, 0.44, 12), { r: [0, 0, HALF], c: C.steel });
    P.add('metal', G.cyl(0.19, 0.21, 0.6, 18), { p: [0, 0, 0.18], r: [HALF, 0, 0], c: C.dark });
    for (const z of [0.0, 0.2, 0.36]) P.add('metal', G.cyl(0.22, 0.22, 0.05, 18), { p: [0, 0, z], r: [HALF, 0, 0], c: C.yelDk });
    P.add('metal', G.lathe([[0.17, 0], [0.23, 0.06], [0.24, 0.12], [0.18, 0.13]], 18), { p: [0, 0, 0.46], r: [HALF, 0, 0], c: C.steel });
    P.add('metal', G.box(0.06, 0.1, 0.3, 0.02), { p: [0.2, 0.08, 0.1], c: C.black });
    P.build(mt);
    const E = new Parts(1);
    E.add('g_green', G.cyl(0.09, 0.09, 0.02, 14), { p: [0, 0, 0.47], r: [HALF, 0, 0] });
    E.build(mt);
  }
  for (let i = 0; i < 2; i++) {
    const d = bone('drip' + i, root, [0, 0, 0]);
    const P = new Parts(1); P.add('g_green', G.sphere(0.035, 6, 4), { s: [1, 1.6, 1] }); P.build(d);
  }
  for (const L of CR_LEGS) {
    const s = Math.sign(L.hip[0]);
    const T = new Parts(0.9);
    T.add('paint', G.cyl(0.1, 0.1, 0.18, 12), { r: [0, 0, HALF], c: C.dark });
    T.add('paint', G.taper(0.16, 0.12, CRC.L1 * 0.8, 0.18, 0.13), { p: [0, -CRC.L1 * 0.48, 0], c: C.yel, flat: true });
    T.add('paint', G.plate(0.12, CRC.L1 * 0.5, 0.04, 0.03), { p: [0, -CRC.L1 * 0.45, 0.09], c: C.yelDk });
    T.add('paint', G.cyl(0.075, 0.075, 0.16, 10), { p: [0, -CRC.L1, 0], r: [0, 0, HALF], c: C.dark });
    T.build(root.getObjectByName('th' + L.n));
    const S = new Parts(0.9);
    S.add('metal', G.taper(0.1, 0.05, CRC.L2 * 0.85, 0.12, 0.06), { p: [0, -CRC.L2 * 0.45, 0], c: C.steel, flat: true });
    S.add('metal', G.box(0.04, CRC.L2 * 0.5, 0.05, 0.01), { p: [0, -CRC.L2 * 0.4, -0.07], c: C.black });
    S.add('metal', G.cone(0.06, 0.14, 8), { p: [0, -CRC.L2 + 0.02, 0], r: [Math.PI, 0, 0], c: C.dark });
    S.add('metal', G.cyl(0.09, 0.07, 0.05, 10), { p: [0, -CRC.L2 + 0.1, 0], c: C.yelDk });
    S.build(root.getObjectByName('sn' + L.n));
    void s;
  }
  return root;
}

class CorroderRig extends ArtRig {
  constructor() {
    super('corroder', buildCorroder);
    const B = this.B;
    this.setupLegs(CR_LEGS, CRC.L1, CRC.L2, { stride: 0.7, strideK: 0.25, maxStride: 1.3, duty: 0.62, lift: 0.14, offsets: [0, 0.5, 0.5, 0] });
    this.hitboxes = [
      hb(B.head, 0, -0.02, 0.03, 0.21, 'head'),
      hb(B.hull, 0, 0, 0, 0.55, 'body'),
      hb(B.hull, 0.36, 0, 0.3, 0.33, 'body'), hb(B.hull, -0.36, 0, 0.3, 0.33, 'body'),
      hb(B.hull, 0.36, 0, -0.3, 0.33, 'body'), hb(B.hull, -0.36, 0, -0.3, 0.33, 'body'),
      hb(B.hull, 0.27, 0.56, -0.18, 0.33, 'body'), hb(B.hull, -0.27, 0.56, -0.18, 0.33, 'body'),
      hb(B.mt, 0, 0, 0.25, 0.22, 'body'),
    ];
    this.muzzles = [bone('mz', B.mt, [0, 0, 0.56])];
    this.eyes = B.eye;
    this.dripT = [0.2, 0.85]; this._dripX = [0, 0]; this._dripZ = [0, 0];
    this.spray = this.fx('ember', 40);
    this.deathDuration = 4.0;
  }
  onAttack() {
    this.recoil.v -= 10; this.fireT = 0;
    const p = this.localPos(this.B.mt, undefined, 0, 0, 0.6);
    this.spray.emit(p.x, p.y, p.z, 18, { spread: 1.2, up: 2.5, life: 0.6, color: [0.3, 1, 0.35] });
  }
  animate(dt, a) {
    const B = this.B, c = this.pre(dt, a), t = c.t;
    this.aim(dt, a, 3.5, 0.8, -0.2, 0.7);
    const rec = this.recoil.x;
    this.multiLegs(dt, a);
    const w = c.w, ph = c.ph;
    const bob = 0.03 * w * Math.abs(Math.sin(ph * 2));
    B.hull.position.set(0, CRC.hullY - bob - c.wind * 0.1 + rec * 0.012 - c.fl * 0.04, -c.wind * 0.04);
    B.hull.rotation.set(-c.wind * 0.12 - rec * 0.02 + 0.02 * w * Math.sin(ph * 2) + c.breathe * 0.5 + c.fl * 0.15 * c.fdz + c.jit,
      c.jit * 0.3, 0.03 * w * Math.sin(ph) - c.fl * 0.12 * c.fdx + c.jit);
    B.mt.rotation.set(-(0.55 + c.wind * 0.35 + this.aimP * 0.5) - rec * 0.03, this.aimY * 0.9, 0);
    B.head.rotation.set(0.05 - this.aimP * 0.3, this.aimY * 0.5 + Math.sin(t * 0.8) * 0.3 * (1 - w) * (1 - c.wind), 0);
    // acid drips from the leaking tank valves (cheap: two mesh droplets falling)
    for (let i = 0; i < 2; i++) {
      this.dripT[i] += dt;
      const d = B['drip' + i], q = CR_DRIPS[i];
      const p = this.localPos(B.hull, _v, q[0] + Math.sign(q[0]) * 0.04, q[1] - 0.03, q[2]);
      const fall = Math.max(0, this.dripT[i] - 0.45);
      const y = p.y - 4.9 * fall * fall;
      if (y <= 0.02 || this.dripT[i] > 1.6) { this.dripT[i] = 0; }
      const grow = smooth(this.dripT[i] / 0.45);
      if (fall === 0) { this._dripX[i] = p.x; this._dripZ[i] = p.z; }
      d.position.set(this._dripX[i], Math.max(0.02, y), this._dripZ[i]);
      d.scale.set(0.4 + grow * 0.6, (0.4 + grow * 0.6) * (1 + fall * 3), 0.4 + grow * 0.6);
    }
    let fs = 0;
    if (this.fireT >= 0) fs = Math.max(0, 1 - this.fireT / 0.4);
    this.eyeGlow('g_red', 1 + c.wind * 0.5);
    this.inst.setGlow((0.34 + 0.06 * Math.sin(t * 2.2) + c.wind * 0.6 + fs * 1.2) * (c.stun > 0.3 ? 0.4 + Math.random() : 1), 'g_green');
  }
  onDie() {
    this.initLegDeath({ restY: 0.36, legUp: -1.6, legKnee: 2.3, eyes: 'g_red', glows: ['g_green'], tilt: [0.1, 0.12], emberColor: [0.35, 1, 0.3], sparkColor: [0.6, 1, 0.5],
      detach: [{ n: 'mt', v: [1.5, 3.5, 1.5], w: [3, 2, 4], r: 0.2 }, { n: 'head', v: [2, 2, 1], w: [4, 2, 3], r: 0.1 }] });
    for (let i = 0; i < 2; i++) this.B['drip' + i].visible = false;
  }
  deathUpdate(dt, t) { this.legDeath(dt, t); }
  deathExtra(dt, t) {
    // ruptured tanks: acid spray bursts
    if (t > 0.3 && t < 2.5 && Math.random() < dt * 6) {
      const s = Math.random() < 0.5 ? 1 : -1;
      const p = this.localPos(this.B.hull, _v, s * 0.27, 0.56, -0.18);
      this.embers.emit(p.x, p.y, p.z, 10, { spread: 1.6, up: 2.5, life: 0.7, color: [0.3, 1, 0.3] });
    }
  }
}

// ============================================================================ INFERNO
// Quad-track napalm tank: four short track pods on struts, armoured fuel bunker at the rear (weak spot), flamer turret.
const IF = { soot: 0x2d2a27, sootLt: 0x47423c, red: 0x6e2216, redDk: 0x4a170f, steel: 0x4a4e53, dark: 0x222427, bare: 0x8e9296, brass: 0x8a6a36, black: 0x141414, tread: 0x353432 };
const PX = 1.02, PZ = 0.82, PCY = 0.3, PR = 0.27, PCZ = 0.3, NL = 14;
const PPERIM = 4 * PCZ + TAU * PR;
const PODS = [[PX, PZ], [-PX, PZ], [PX, -PZ], [-PX, -PZ]];

let IF_LINK = null, IF_WHEEL = null, FLAME = null;
function bakeGeo(fn) { const tmp = new THREE.Group(); const P = new Parts(2); fn(P); P.build(tmp); const g = tmp.children[0].geometry; g.userData.shared = true; return g; }
function infernoShared() {
  if (IF_LINK) return;
  IF_LINK = bakeGeo((P) => {
    P.add('metal', G.sharp(0.4, 0.06, 0.15), { c: IF.tread });
    P.add('metal', G.sharp(0.38, 0.05, 0.04), { p: [0, 0.045, 0.02], c: IF.tread });
    P.add('metal', G.sharp(0.06, 0.08, 0.08), { p: [0, -0.06, 0], c: IF.bare });
  });
  IF_WHEEL = bakeGeo((P) => {
    P.add('metal', G.cyl(PR - 0.03, PR - 0.03, 0.3, 16), { r: [0, 0, HALF], c: IF.dark });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; P.add('metal', G.sharp(0.32, 0.07, 0.06), { p: [0, Math.cos(a) * (PR - 0.02), Math.sin(a) * (PR - 0.02)], r: [a, 0, 0], c: IF.steel }); }
    P.add('metal', G.cyl(0.08, 0.08, 0.34, 10), { r: [0, 0, HALF], c: IF.bare });
  });
  // flame jet: open cone along +Z, base at 0, vertex colours fade to black (additive => transparent) toward the tip
  const mk = (rings, colA, colB) => {
    const g = new THREE.CylinderGeometry(1, 0.1, 1, 14, rings, true);
    g.translate(0, 0.5, 0); g.rotateX(HALF);
    const pos = g.attributes.position, col = new Float32Array(pos.count * 3);
    for (let i = 0; i < pos.count; i++) {
      const z = pos.getZ(i), f = Math.pow(1 - z, 1.3) * smooth(z * 6);
      const ang = Math.atan2(pos.getY(i), pos.getX(i));
      const wob = 1 + 0.18 * Math.sin(ang * 3 + z * 9) * z;
      pos.setX(i, pos.getX(i) * wob); pos.setY(i, pos.getY(i) * wob);
      const m = clamp(z * 1.6, 0, 1);
      col[i * 3] = lerp(colA[0], colB[0], m) * f; col[i * 3 + 1] = lerp(colA[1], colB[1], m) * f; col[i * 3 + 2] = lerp(colA[2], colB[2], m) * f;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    g.userData.shared = true;
    return g;
  };
  const mat = new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false, fog: true });
  mat.userData.shared = true;
  FLAME = { outer: mk(6, [0.9, 0.38, 0.08], [0.55, 0.1, 0.02]), inner: mk(4, [1.3, 0.85, 0.3], [0.9, 0.3, 0.05]), mat };
}

function buildInferno() {
  const root = new THREE.Group(), C = IF;
  const hull = bone('hull', root, [0, 0.86, 0]);
  {
    const P = new Parts(0.6);
    const prof = [[-1.2, -0.36], [1.05, -0.36], [1.32, -0.02], [1.12, 0.36], [-0.2, 0.42], [-1.15, 0.4], [-1.28, 0.05]];
    P.add('paint', G.extrude(prof, 1.4, 0.07, 2), { r: [0, -HALF, 0], c: C.soot });
    P.add('paint', G.plate(1.2, 0.5, 0.1, 0.12), { p: [0, 0.18, 1.24], r: [-0.85, 0, 0], c: C.red });
    P.add('paint', G.plate(2.1, 0.5, 0.08, 0.1), { p: [0.72, 0.0, 0], r: [0, HALF, 0], c: C.sootLt });
    P.add('paint', G.plate(2.1, 0.5, 0.08, 0.1), { p: [-0.72, 0.0, 0], r: [0, HALF, 0], c: C.sootLt });
    // pod struts + fenders
    for (const [x, z] of PODS) {
      const s = Math.sign(x);
      P.add('metal', G.box(0.5, 0.18, 0.26, 0.04), { p: [s * 0.82, -0.28, z], c: C.dark });
      P.add('metal', G.cyl(0.11, 0.11, 0.5, 12), { p: [x - s * 0.02, PCY - 0.86, z], r: [0, 0, HALF], c: C.steel });
      P.add('paint', G.box(0.48, 0.05, 1.05, 0.02), { p: [x, PCY + PR + 0.1 - 0.86, z], c: C.redDk });
      P.add('metal', G.box(0.1, 0.28, 0.8, 0.03), { p: [x - s * 0.17, PCY - 0.86, z], c: C.dark });
      P.add('metal', G.box(0.06, 0.2, 0.5, 0.02), { p: [x + s * 0.18, PCY - 0.86, z], c: C.steel });
    }
    P.add('metal', G.box(1.0, 0.12, 1.6, 0.03), { p: [0, -0.42, 0], c: C.dark });
    P.add('hazard', G.box(1.1, 0.08, 0.05, 0.01), { p: [0, -0.08, 1.34], r: [-0.5, 0, 0], c: 0xffffff, uvMul: [6, 1] });
    P.add('metal', G.box(0.2, 0.14, 0.14, 0.03), { p: [0.5, -0.2, 1.25], c: C.dark });
    P.add('metal', G.box(0.2, 0.14, 0.14, 0.03), { p: [-0.5, -0.2, 1.25], c: C.dark });
    // fuel hoses from bunker to turret
    P.add('metal', G.hose([[0.4, 0.42, -0.45], [0.55, 0.55, -0.05], [0.35, 0.62, 0.3]], 0.05, 10), { c: C.black });
    P.add('metal', G.hose([[-0.4, 0.42, -0.45], [-0.55, 0.55, -0.05], [-0.35, 0.62, 0.3]], 0.05, 10), { c: C.black });
    P.decal(13, 0.4, 0.4, { p: [0.765, 0.02, 0.3], r: [0, HALF, 0] });
    P.decal(11, 0.4, 0.4, { p: [-0.765, 0.02, 0.3], r: [0, -HALF, 0] });
    P.build(hull);
    const E = new Parts(1);
    E.add('g_red', G.box(0.5, 0.04, 0.02, 0.005), { p: [0, 0.27, 1.31], r: [-0.85, 0, 0] });
    E.add('g_red', G.cyl(0.05, 0.05, 0.03, 10), { p: [0.5, -0.2, 1.33], r: [HALF, 0, 0] });
    E.add('g_red', G.cyl(0.05, 0.05, 0.03, 10), { p: [-0.5, -0.2, 1.33], r: [HALF, 0, 0] });
    E.build(hull);
  }
  const bunker = bone('bunker', hull, [0, 0.42, -0.78]);
  {
    const P = new Parts(0.7);
    P.add('paint', G.box(1.36, 0.62, 0.86, 0.08), { p: [0, 0.31, 0], c: C.red });
    P.add('paint', G.plate(1.2, 0.5, 0.08, 0.1), { p: [0, 0.3, -0.45], c: C.redDk });
    for (const s of [1, -1]) {
      P.add('metal', G.cyl(0.24, 0.24, 0.8, 18), { p: [s * 0.36, 0.72, -0.02], r: [HALF, 0, 0], c: C.brass });
      for (const z of [-0.3, 0, 0.3]) P.add('metal', G.cyl(0.255, 0.255, 0.05, 18), { p: [s * 0.36, 0.72, z - 0.02], r: [HALF, 0, 0], c: C.dark });
      P.add('metal', G.cyl(0.09, 0.11, 0.7, 12), { p: [s * 0.5, 0.95, -0.36], c: C.dark });
      P.add('metal', G.cyl(0.12, 0.12, 0.06, 12), { p: [s * 0.5, 1.3, -0.36], c: C.black });
    }
    P.add('metal', G.box(1.2, 0.06, 0.06, 0.01), { p: [0, 0.98, 0.3], c: C.dark });
    P.add('metal', G.box(1.2, 0.06, 0.06, 0.01), { p: [0, 0.98, -0.34], c: C.dark });
    for (let i = 0; i < 5; i++) P.add('metal', G.box(1.0, 0.03, 0.05, 0.008), { p: [0, 0.1 + i * 0.1, -0.5], c: C.bare });
    P.add('hazard', G.box(1.38, 0.08, 0.88, 0.01), { p: [0, 0.6, 0], c: 0xffffff, uvMul: [6, 4] });
    P.decal(3, 0.3, 0.3, { p: [0.45, 0.6, -0.495], r: [0, Math.PI, 0] });
    P.build(bunker);
    const E = new Parts(1);
    E.add('g_hot', G.box(0.95, 0.42, 0.02, 0.005), { p: [0, 0.3, -0.505] });
    E.add('g_hot', G.cyl(0.08, 0.08, 0.02, 10), { p: [0.5, 1.34, -0.36] });
    E.add('g_hot', G.cyl(0.08, 0.08, 0.02, 10), { p: [-0.5, 1.34, -0.36] });
    E.add('g_hot', G.box(0.02, 0.3, 0.6, 0.005), { p: [0.685, 0.3, 0] });
    E.add('g_hot', G.box(0.02, 0.3, 0.6, 0.005), { p: [-0.685, 0.3, 0] });
    E.build(bunker);
  }
  const tur = bone('tur', hull, [0, 0.42, 0.5]);
  {
    const P = new Parts(0.8);
    P.add('paint', G.lathe([[0.62, 0], [0.62, 0.12], [0.52, 0.32], [0.3, 0.44], [0, 0.46]], 20), { c: C.soot });
    P.add('metal', G.cyl(0.66, 0.68, 0.08, 22), { c: C.dark });
    P.add('paint', G.box(0.62, 0.36, 0.3, 0.06), { p: [0, 0.22, 0.5], c: C.red });
    for (const s of [1, -1]) {
      P.add('metal', G.cyl(0.13, 0.13, 0.5, 14), { p: [s * 0.5, 0.28, 0.05], r: [HALF, 0, 0], c: C.brass });
      P.add('metal', G.cyl(0.14, 0.14, 0.04, 14), { p: [s * 0.5, 0.28, 0.3], r: [HALF, 0, 0], c: C.dark });
    }
    P.add('metal', G.box(0.24, 0.16, 0.2, 0.04), { p: [-0.28, 0.5, -0.12], c: C.dark });
    P.add('metal', G.cyl(0.012, 0.012, 0.6, 5), { p: [0.3, 0.7, -0.25], c: C.bare });
    P.build(tur);
    const E = new Parts(1);
    E.add('g_red', G.box(0.18, 0.04, 0.02, 0.005), { p: [-0.28, 0.52, -0.015] });
    E.build(tur);
  }
  bone('eye', tur, [-0.28, 0.52, 0.0]);
  const gun = bone('gun', tur, [0, 0.22, 0.62]);
  {
    const P = new Parts(1);
    P.add('metal', G.cyl(0.16, 0.18, 0.7, 16), { p: [0, 0, 0.3], r: [HALF, 0, 0], c: C.dark });
    for (let i = 0; i < 6; i++) P.add('metal', G.cyl(0.2, 0.2, 0.04, 16), { p: [0, 0, 0.05 + i * 0.1], r: [HALF, 0, 0], c: C.steel });
    P.add('metal', G.lathe([[0.11, 0], [0.2, 0.12], [0.24, 0.24], [0.2, 0.26]], 18), { p: [0, 0, 0.62], r: [HALF, 0, 0], c: C.brass });
    P.add('metal', G.cyl(0.04, 0.04, 0.5, 8), { p: [0.15, -0.14, 0.5], r: [HALF, 0, 0], c: C.bare });
    P.add('metal', G.box(0.08, 0.08, 0.1, 0.02), { p: [0.15, -0.14, 0.78], c: C.dark });
    P.build(gun);
    const E = new Parts(1);
    E.add('g_hot', G.torus(0.12, 0.025, 6, 14), { p: [0, 0, 0.86] });
    E.add('g_hot', G.sphere(0.035, 8, 6), { p: [0.15, -0.14, 0.84] });
    E.build(gun);
  }
  return root;
}

function podLoop(u, out) {
  u = ((u % PPERIM) + PPERIM) % PPERIM;
  const L = 2 * PCZ, A = Math.PI * PR;
  if (u < L) { out.z = PCZ - u; out.y = PCY - PR; out.a = Math.PI; return out; }
  u -= L;
  if (u < A) { const f = u / PR; out.z = -PCZ - PR * Math.sin(f); out.y = PCY - PR * Math.cos(f); out.a = Math.atan2(-Math.sin(f), -Math.cos(f)); return out; }
  u -= A;
  if (u < L) { out.z = -PCZ + u; out.y = PCY + PR; out.a = 0; return out; }
  u -= L;
  const f = u / PR; out.z = PCZ + PR * Math.sin(f); out.y = PCY + PR * Math.cos(f); out.a = Math.atan2(Math.sin(f), Math.cos(f));
  return out;
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _x = new THREE.Vector3(1, 0, 0);
const _lp = { z: 0, y: 0, a: 0 };

class InfernoRig extends ArtRig {
  constructor() {
    super('inferno', buildInferno);
    infernoShared();
    const B = this.B;
    const metal = this.inst.mats.bySlot.metal;
    const gear = new THREE.Group(); gear.name = 'gear'; gear.position.y = -0.86; B.hull.add(gear);
    this.links = new THREE.InstancedMesh(IF_LINK, metal, NL * 4);
    this.wheels = new THREE.InstancedMesh(IF_WHEEL, metal, 8);
    for (const m of [this.links, this.wheels]) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; gear.add(m); }
    this.off = [0, 0];
    this._gear();
    // flame jet (shared geometry + material, per-instance meshes)
    this.muzzles = [bone('mz', B.gun, [0, 0, 0.9])];
    const mz = this.muzzles[0];
    this.flOuter = new THREE.Mesh(FLAME.outer, FLAME.mat); this.flInner = new THREE.Mesh(FLAME.inner, FLAME.mat);
    for (const f of [this.flOuter, this.flInner]) { f.frustumCulled = false; f.renderOrder = 6; f.visible = false; f.castShadow = false; mz.add(f); }
    this.flame = 0;
    this.fire = this.fx('fire', 40);
    this.smoke = this.fx('smoke', 24);
    this.hitboxes = [
      hb(B.bunker, 0, 0.3, -0.36, 0.42, 'rear'),
      hb(B.tur, -0.28, 0.5, -0.1, 0.13, 'head'),
      hb(B.tur, 0, 0.2, 0.15, 0.6, 'body'),
      hb(B.bunker, 0.42, 0.45, 0.12, 0.42, 'body'), hb(B.bunker, -0.42, 0.45, 0.12, 0.42, 'body'),
      hb(B.bunker, 0.36, 0.78, -0.25, 0.32, 'body'), hb(B.bunker, -0.36, 0.78, -0.25, 0.32, 'body'),
      hb(B.bunker, 0.5, 1.05, -0.36, 0.2, 'body'), hb(B.bunker, -0.5, 1.05, -0.36, 0.2, 'body'),
      hb(B.bunker, 0.5, 1.27, -0.36, 0.15, 'body'), hb(B.bunker, -0.5, 1.27, -0.36, 0.15, 'body'),
      hb(B.bunker, 0.36, 0.75, 0.25, 0.3, 'body'), hb(B.bunker, -0.36, 0.75, 0.25, 0.3, 'body'),
      hb(B.bunker, 0.52, 0.3, -0.3, 0.28, 'body'), hb(B.bunker, -0.52, 0.3, -0.3, 0.28, 'body'),
      hb(B.hull, 0.5, 0.32, -0.2, 0.32, 'body'), hb(B.hull, -0.5, 0.32, -0.2, 0.32, 'body'),
      hb(B.hull, 0.55, -0.22, -1.1, 0.34, 'body'), hb(B.hull, -0.55, -0.22, -1.1, 0.34, 'body'),
      ...[1.0, 0.3, -0.4, -1.0].flatMap((z) => [hb(B.hull, 0.45, 0.02, z, 0.5, 'body'), hb(B.hull, -0.45, 0.02, z, 0.5, 'body')]),
      hb(B.gun, 0, 0, 0.45, 0.24, 'limb'),
      ...PODS.map(([x, z]) => hb(B.hull, x, PCY - 0.78, z, 0.56, 'limb')),
    ];
    this.eyes = B.eye;
    this.turYaw = 0; this.gunP = 0; this.prevYaw = null; this.rock = { x: 0, v: 0 }; this.exhaustT = 0;
    this.deathDuration = 5.2;
  }
  _gear() {
    let k = 0;
    for (let p = 0; p < 4; p++) {
      const [x, z0] = PODS[p], off = this.off[x > 0 ? 0 : 1];
      for (let i = 0; i < NL; i++) {
        podLoop(off + (i * PPERIM) / NL, _lp);
        _q.setFromAxisAngle(_x, _lp.a);
        _m.compose(_p.set(x, _lp.y, z0 + _lp.z), _q, _s);
        this.links.setMatrixAt(p * NL + i, _m);
      }
      for (let i = 0; i < 2; i++) {
        _q.setFromAxisAngle(_x, off / PR);
        _m.compose(_p.set(x, PCY, z0 + (i ? PCZ : -PCZ)), _q, _s);
        this.wheels.setMatrixAt(k++, _m);
      }
    }
    this.links.instanceMatrix.needsUpdate = true; this.wheels.instanceMatrix.needsUpdate = true;
  }
  onAttack() { this.rock.v -= 0.6; }
  animate(dt, a) {
    const B = this.B, c = this.pre(dt, a), t = c.t;
    const v = a.moving ? a.speed || 0 : 0;
    const yaw = this.root.rotation.y;
    let wy = 0;
    if (this.prevYaw != null) { let d = yaw - this.prevYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); wy = clamp(d / Math.max(dt, 1e-4), -2, 2); }
    this.prevYaw = yaw;
    const vl = v - wy * PX, vr = v + wy * PX;
    if (Math.abs(vl) + Math.abs(vr) > 1e-3) { this.off[0] += vl * dt; this.off[1] += vr * dt; this._gear(); }
    spring(this.rock, 0, 30, 6, dt);
    const rumble = 0.004 + (v > 0.1 ? 0.006 : 0);
    B.hull.position.y = 0.86 + Math.sin(t * 36) * rumble * 0.5 - c.wind * 0.03;
    B.hull.rotation.set(this.rock.x + Math.sin(t * 29) * rumble * 0.4 + c.fl * 0.05 * c.fdz + c.wind * 0.02, 0, -c.fl * 0.04 * c.fdx + c.jit * 0.2);
    const aimY = a.aimYaw || 0;
    const dy = Math.atan2(Math.sin(aimY - this.turYaw), Math.cos(aimY - this.turYaw));
    this.turYaw += clamp(dy, -1.4 * dt, 1.4 * dt) + c.jit * 0.1;
    B.tur.rotation.y = this.turYaw;
    this.gunP = damp(this.gunP, clamp(a.aimPitch || 0, -0.25, 0.35), 4, dt);
    const flamOn = c.atk ? 1 : 0;
    this.flame = damp(this.flame, flamOn, flamOn ? 12 : 8, dt);
    B.gun.rotation.x = -this.gunP + c.wind * 0.08 + noise1(t * 25) * 0.02 * this.flame + c.jit;
    B.gun.rotation.y = noise1(t * 7) * 0.08 * this.flame; // nozzle sweeps a little while spraying
    const f = this.flame;
    const vis = f > 0.02;
    this.flOuter.visible = this.flInner.visible = vis;
    this.flOuter.castShadow = this.flInner.castShadow = false; // additive light, never a shadow caster
    if (vis) {
      const n1 = noise1(t * 21), n2 = noise1(t * 33 + 5);
      this.flOuter.scale.set(f * (1.15 + 0.15 * n1), f * (1.15 + 0.15 * n2), f * (7 + 0.8 * n2));
      this.flOuter.rotation.z = t * 5;
      this.flInner.scale.set(f * (0.4 + 0.08 * n2), f * (0.4 + 0.08 * n1), f * (3.6 + 0.6 * n1));
      this.flInner.rotation.z = -t * 7;
      if (Math.random() < dt * 30) {
        const p = this.localPos(this.muzzles[0], _v, (Math.random() - 0.5) * 0.4, (Math.random() - 0.5) * 0.4, 1 + Math.random() * 4);
        this.fire.emit(p.x, p.y, p.z, 1, { spread: 0.6, up: 1.2, life: 0.5, color: [1, 0.45, 0.12], jitter: 0.5 });
      }
    }
    // windup: pilot light flares, igniter pulses
    this.eyeGlow('g_red', 1 + c.wind * 0.6);
    this.inst.setGlow(0.9 + 0.2 * Math.sin(t * 4.5) + c.wind * (1.5 + Math.sin(t * 40) * 0.5) + f * 1.5 + c.fl, 'g_hot');
    this.exhaustT -= dt;
    if (this.exhaustT <= 0) {
      this.exhaustT = v > 0.1 ? 0.3 : 0.7;
      for (const s of [1, -1]) { const p = this.localPos(B.bunker, _v, s * 0.5, 1.38, -0.36); this.smoke.emit(p.x, p.y, p.z, 1, { spread: 0.2, up: 0.9, life: 1.3, color: [0.2, 0.19, 0.18], jitter: 0.1 }); }
    }
  }
  onDie() {
    this.setupFall(1.5);
    this.fireBig = this.fx('firebig', 30);
    this.embers = this.fx('ember', 80);
    this.big = this.fx('smokebig', 24);
    this.popped = false;
    this.flOuter.visible = this.flInner.visible = false;
  }
  deathUpdate(dt, t) {
    const B = this.B;
    if (!this.popped && t > 0.35) {
      // fuel bunker cooks off: bunker + turret blown off
      this.popped = true;
      this.onStep?.(4, true);
      const fd = this._fallDir;
      this.wreck.add(B.bunker, _v.set(-fd.x * 1.5 + (Math.random() - 0.5) * 2, 7.5, -fd.z * 1.5 - 1.5), _w.set(3 * (Math.random() - 0.5), 2, 4), 0.55, { bounce: 0.2 });
      this.wreck.add(B.tur, _v.set(fd.x * 2 + (Math.random() - 0.5) * 2, 5.5, fd.z * 2 + 1), _w.set(2, 4 * (Math.random() - 0.5), 2), 0.45, { bounce: 0.25 });
      const p = this.localPos(B.hull, _v, 0, 0.8, -0.78);
      this.fireBig.emit(p.x, p.y, p.z, 14, { spread: 2.5, up: 3, life: 1.0, color: [1, 0.5, 0.15], jitter: 1.0 });
      this.embers.emit(p.x, p.y, p.z, 70, { spread: 5, up: 8, life: 1.4 });
      this.big.emit(p.x, p.y + 0.5, p.z, 8, { spread: 1.2, up: 2.5, life: 3, color: [0.22, 0.2, 0.19], jitter: 1 });
    }
    B.hull.rotation.x = damp(B.hull.rotation.x, -0.06, 3, dt);
    B.hull.rotation.z = damp(B.hull.rotation.z, 0.06 * Math.sign(this._fallDir.x || 1), 3, dt);
    const sink = t > this.deathDuration - 1 ? (t - this.deathDuration + 1) * 1.4 : 0;
    B.hull.position.y = 0.86 - easeIn(clamp(t / 0.6, 0, 1)) * 0.1 - sink;
    if (t > 0.4 && t < this.deathDuration - 0.8) {
      if (Math.random() < dt * 22) { const p = this.localPos(B.hull, _v, (Math.random() - 0.5) * 1.2, 0.5, -0.6 + (Math.random() - 0.5)); this.fireBig.emit(p.x, p.y, p.z, 1, { spread: 0.4, up: 1.8, life: 0.8, color: [1, 0.45, 0.12], jitter: 0.6 }); }
      if (Math.random() < dt * 7) { const p = this.localPos(B.hull, _v, 0, 0.7, -0.4); this.big.emit(p.x, p.y, p.z, 1, { spread: 0.5, up: 2.4, life: 3, color: [0.16, 0.15, 0.14], jitter: 0.8 }); }
    }
    this.inst.setGlow(Math.max(0, 1 - t * 2), 'g_red');
    this.inst.setGlow(Math.max(0.1, 2.5 - t * 0.5), 'g_hot');
    this.inst.setScorch(clamp(t * 0.6, 0, 0.7));
    if (sink) for (const it of this.wreck.items) it.obj.position.y -= dt * 1.4;
    if (t > this.deathDuration) this.deathDone = true;
  }
}

// ============================================================================ BOMBARD
// Four-legged siege walker: legs tuck under while walking, splay and plant on deploy; telescoping siege gun.
const BD = { mar: 0x6a3024, marDk: 0x47201a, bone: 0xb4a684, steel: 0x4c5056, dark: 0x24262a, bare: 0x949a9f, black: 0x151617 };
const BDC = { hullW: 2.05, hullD: 1.35, L1: 1.15, L2: 1.45 };
const BD_LEGS = [
  { n: 'FL', hip: [0.85, -0.22, 0.92], fx: 1.42, fz: 1.42, dx: 2.05, dz: 1.95 }, { n: 'FR', hip: [-0.85, -0.22, 0.92], fx: -1.42, fz: 1.42, dx: -2.05, dz: 1.95 },
  { n: 'RL', hip: [0.85, -0.22, -0.92], fx: 1.42, fz: -1.38, dx: 2.05, dz: -1.95 }, { n: 'RR', hip: [-0.85, -0.22, -0.92], fx: -1.42, fz: -1.38, dx: -2.05, dz: -1.95 },
];
const BD_ORDER = [0, 3, 1, 2]; // diagonal planting order

function buildBombard() {
  const root = new THREE.Group(), C = BD;
  const hull = bone('hull', root, [0, BDC.hullW, 0]);
  {
    const P = new Parts(0.5);
    const prof = [[-1.25, -0.4], [1.0, -0.45], [1.32, -0.08], [1.12, 0.36], [-0.95, 0.45], [-1.32, 0.12]];
    P.add('paint', G.extrude(prof, 1.6, 0.08, 2), { r: [0, -HALF, 0], c: C.mar });
    P.add('paint', G.plate(2.0, 0.55, 0.1, 0.14), { p: [0.82, 0.0, 0.02], r: [0, HALF, 0], c: C.marDk });
    P.add('paint', G.plate(2.0, 0.55, 0.1, 0.14), { p: [-0.82, 0.0, 0.02], r: [0, HALF, 0], c: C.marDk });
    P.add('paint', G.plate(1.3, 0.42, 0.1, 0.12), { p: [0, 0.18, 1.24], r: [-0.9, 0, 0], c: C.bone });
    for (const L of BD_LEGS) {
      P.add('metal', G.cyl(0.26, 0.3, 0.3, 16), { p: L.hip, c: C.dark });
      P.add('metal', G.bolts(0.22, 8, 0.03, 0.03), { p: [L.hip[0], L.hip[1] - 0.16, L.hip[2]], c: C.bare });
    }
    P.add('metal', G.box(1.3, 0.14, 1.8, 0.04), { p: [0, -0.48, 0], c: C.dark });
    // rear magazine: shell racks either side of the glowing loader core (weak spot)
    P.add('metal', G.box(1.3, 0.62, 0.22, 0.05), { p: [0, 0.05, -1.28], c: C.dark });
    for (let i = 0; i < 4; i++) for (const s of [1, -1]) P.add('metal', G.cyl(0.07, 0.07, 0.4, 10), { p: [s * (0.42 + (i % 2) * 0.15), -0.1 + Math.floor(i / 2) * 0.22, -1.42], r: [HALF, 0, 0], c: C.bone });
    P.add('metal', G.box(0.5, 0.5, 0.08, 0.02), { p: [0, 0.05, -1.4], c: C.black });
    for (let i = 0; i < 4; i++) P.add('metal', G.box(0.46, 0.03, 0.04, 0.008), { p: [0, -0.13 + i * 0.12, -1.45], c: C.bare });
    P.add('hazard', G.box(0.06, 0.1, 2.0, 0.01), { p: [0.875, 0.22, 0], c: 0xffffff, uvMul: [1, 10] });
    P.add('hazard', G.box(0.06, 0.1, 2.0, 0.01), { p: [-0.875, 0.22, 0], c: 0xffffff, uvMul: [1, 10] });
    P.add('hazard', G.box(1.32, 0.08, 0.06, 0.01), { p: [0, 0.4, -1.4], c: 0xffffff, uvMul: [6, 1] });
    P.add('metal', G.cyl(0.015, 0.02, 1.1, 5), { p: [-0.6, 0.95, -0.8], c: C.bare });
    P.add('metal', G.cyl(0.015, 0.02, 0.8, 5), { p: [-0.7, 0.8, -0.9], c: C.bare });
    P.decal(6, 0.5, 0.5, { p: [0.875, -0.05, 0.4], r: [0, HALF, 0] });
    P.decal(1, 0.5, 0.5, { p: [-0.875, -0.05, 0.4], r: [0, -HALF, 0] });
    P.build(hull);
    const E = new Parts(1);
    E.add('g_amber', G.box(0.42, 0.42, 0.02, 0.005), { p: [0, 0.05, -1.445] });
    for (let i = 0; i < 3; i++) for (const s of [1, -1]) E.add('g_amber', G.box(0.02, 0.035, 0.7, 0.005), { p: [s * 0.875, -0.18 + i * 0.08, -0.45] });
    E.build(hull);
  }
  const head = bone('head', hull, [0, -0.05, 1.3]);
  {
    const P = new Parts(1.2);
    P.add('metal', G.box(0.6, 0.26, 0.24, 0.06), { c: C.dark });
    P.add('metal', G.box(0.64, 0.06, 0.28, 0.02), { p: [0, 0.15, 0], c: C.marDk });
    P.add('metal', G.cyl(0.08, 0.08, 0.06, 12), { p: [0.18, 0, 0.12], r: [HALF, 0, 0], c: C.black });
    P.add('metal', G.cyl(0.08, 0.08, 0.06, 12), { p: [-0.18, 0, 0.12], r: [HALF, 0, 0], c: C.black });
    P.add('metal', G.cyl(0.12, 0.12, 0.08, 14), { p: [0, -0.02, 0.12], r: [HALF, 0, 0], c: C.steel });
    P.build(head);
    const E = new Parts(1);
    E.add('g_red', G.cyl(0.08, 0.08, 0.02, 14), { p: [0, -0.02, 0.165], r: [HALF, 0, 0] });
    E.add('g_red', G.cyl(0.04, 0.04, 0.02, 10), { p: [0.18, 0, 0.155], r: [HALF, 0, 0] });
    E.add('g_red', G.cyl(0.04, 0.04, 0.02, 10), { p: [-0.18, 0, 0.155], r: [HALF, 0, 0] });
    E.build(head);
  }
  bone('eye', head, [0, -0.02, 0.18]);
  const tur = bone('tur', hull, [0, 0.42, 0.05]);
  {
    const P = new Parts(0.7);
    P.add('metal', G.cyl(0.7, 0.75, 0.12, 22), { c: C.dark });
    P.add('paint', G.extrude([[-0.62, 0.05], [0.62, 0.05], [0.55, 0.5], [-0.55, 0.5]], 1.25, 0.06), { r: [0, -HALF, 0], s: [1, 1, 1], c: C.mar, flat: false });
    P.add('paint', G.plate(0.5, 0.5, 0.12, 0.08), { p: [0.6, 0.3, 0], r: [0, HALF, 0], c: C.bone });
    P.add('paint', G.plate(0.5, 0.5, 0.12, 0.08), { p: [-0.6, 0.3, 0], r: [0, HALF, 0], c: C.bone });
    P.add('metal', G.box(0.28, 0.2, 0.3, 0.04), { p: [0.4, 0.6, -0.35], c: C.dark });
    P.build(tur);
  }
  const gun = bone('gun', tur, [0, 0.42, 0.25]);
  {
    const P = new Parts(0.8);
    P.add('metal', G.cyl(0.14, 0.14, 1.12, 14), { r: [0, 0, HALF], c: C.steel });
    P.add('metal', G.box(0.6, 0.48, 0.9, 0.08), { p: [0, 0, -0.1], c: C.dark });
    P.add('metal', G.cyl(0.08, 0.08, 1.0, 12), { p: [0.16, 0.3, 0.2], r: [HALF, 0, 0], c: C.bare });
    P.add('metal', G.cyl(0.08, 0.08, 1.0, 12), { p: [-0.16, 0.3, 0.2], r: [HALF, 0, 0], c: C.bare });
    P.add('metal', G.box(0.5, 0.12, 0.3, 0.03), { p: [0, 0.3, -0.35], c: C.marDk });
    P.build(gun);
  }
  const barrel = bone('barrel', gun, [0, 0, 0.3]);
  {
    const P = new Parts(1);
    P.add('metal', G.cyl(0.15, 0.19, 3.2, 18), { p: [0, 0, 1.4], r: [HALF, 0, 0], c: C.steel });
    for (const z of [0.2, 0.5, 0.8, 1.1]) P.add('metal', G.cyl(0.23, 0.23, 0.16, 18), { p: [0, 0, z], r: [HALF, 0, 0], c: C.marDk });
    P.add('metal', G.cyl(0.2, 0.2, 0.1, 16), { p: [0, 0, 2.2], r: [HALF, 0, 0], c: C.dark });
    P.add('metal', G.box(0.46, 0.34, 0.5, 0.06), { p: [0, 0, 3.15], c: C.dark });
    P.add('metal', G.box(0.5, 0.06, 0.36, 0.01), { p: [0, 0.0, 3.12], c: C.black });
    P.add('metal', G.box(0.5, 0.1, 0.1, 0.02), { p: [0, 0.0, 2.92], c: C.bone });
    P.build(barrel);
  }
  const flash = bone('flash', barrel, [0, 0, 3.42]);
  { const P = new Parts(1); P.add('g_amber', G.cone(0.6, 1.8, 12), { p: [0, 0, 0.9], r: [HALF, 0, 0] }); P.add('g_white', G.sphere(0.4, 10, 8), {}); P.pair('g_amber', () => G.cone(0.3, 1.1, 8), { p: [0.6, 0, -0.27], r: [0, 0, -HALF] }); P.build(flash); }
  legBones(hull, BD_LEGS, BDC.L1);
  for (const L of BD_LEGS) {
    const T = new Parts(0.7);
    T.add('metal', G.cyl(0.17, 0.17, 0.4, 14), { r: [0, 0, HALF], c: C.dark });
    T.add('paint', G.taper(0.34, 0.26, BDC.L1 * 0.8, 0.36, 0.28), { p: [0, -BDC.L1 * 0.48, 0], c: C.mar, flat: true });
    T.add('paint', G.plate(0.26, BDC.L1 * 0.55, 0.05, 0.05), { p: [0, -BDC.L1 * 0.45, 0.19], c: C.bone });
    T.add('metal', G.cyl(0.04, 0.04, BDC.L1 * 0.7, 8), { p: [0, -BDC.L1 * 0.5, -0.2], c: C.bare });
    T.add('metal', G.cyl(0.14, 0.14, 0.36, 14), { p: [0, -BDC.L1, 0], r: [0, 0, HALF], c: C.dark });
    T.build(root.getObjectByName('th' + L.n));
    const S = new Parts(0.7);
    S.add('metal', G.taper(0.24, 0.16, BDC.L2 * 0.82, 0.26, 0.18), { p: [0, -BDC.L2 * 0.47, 0], c: C.steel, flat: true });
    S.add('metal', G.plate(0.2, BDC.L2 * 0.5, 0.04, 0.04), { p: [0, -BDC.L2 * 0.4, 0.14], c: C.marDk });
    S.add('metal', G.cyl(0.2, 0.3, 0.14, 12), { p: [0, -BDC.L2 + 0.07, 0], c: C.dark });
    S.add('metal', G.cone(0.1, 0.22, 8), { p: [0, -BDC.L2 - 0.02, 0], r: [Math.PI, 0, 0], c: C.black });
    S.build(root.getObjectByName('sn' + L.n));
  }
  return root;
}

class BombardRig extends ArtRig {
  constructor() {
    super('bombard', buildBombard);
    const B = this.B;
    this.setupLegs(BD_LEGS.map((L) => ({ ...L, ank: 0.08 })), BDC.L1, BDC.L2, { stride: 1.3, strideK: 0.3, maxStride: 2.0, duty: 0.75, lift: 0.3, offsets: [0, 0.5, 0.75, 0.25] });
    this.hitboxes = [
      hb(B.hull, 0, 0.05, -1.32, 0.42, 'rear'),
      hb(B.head, 0, 0, 0.05, 0.3, 'head'),
      hb(B.hull, 0, 0, 0.5, 0.85, 'body'), hb(B.hull, 0, 0, -0.55, 0.72, 'body'),
      ...[1.0, 0.3, -0.4, -1.0].flatMap((z) => [hb(B.hull, 0.55, 0.05, z, 0.5, 'body'), hb(B.hull, -0.55, 0.05, z, 0.5, 'body')]),
      ...BD_LEGS.map((L) => hb(B['th' + L.n], 0, -0.5, 0, 0.32, 'limb')),
      ...BD_LEGS.map((L) => hb(B['hip' + L.n], 0, 0, 0, 0.34, 'limb')),
      hb(B.tur, 0, 0.32, 0, 0.62, 'body'),
      hb(B.barrel, 0, 0, 1.2, 0.28, 'limb'), hb(B.barrel, 0, 0, 2.5, 0.28, 'limb'),
    ];
    this.muzzles = [bone('mz', B.barrel, [0, 0, 3.45])];
    this.eyes = B.eye;
    B.flash.scale.setScalar(0.001);
    this._deployFoot = (i, out) => {
      const L = this.legs[i], p = this.legP[i];
      if (p > 0) { out.x = lerp(out.x, L.dx, p); out.z = lerp(out.z, L.dz, p); out.y = Math.max(out.y, Math.sin(p * Math.PI) * 0.45); }
    };
    this._la = {}; this.dep = 0; this.legP = [0, 0, 0, 0]; this.elev = 0;
    this.smoke = this.fx('smokebig', 20);
    this.deathDuration = 5.0;
  }
  onAttack() {
    this.recoil.v -= 20; this.fireT = 0;
    const p = this.localPos(this.B.barrel, _v, 0, 0, 3.5);
    this.smoke.emit(p.x, p.y, p.z, 8, { spread: 1.2, up: 0.8, life: 2, color: [0.38, 0.35, 0.32], jitter: 0.6 });
  }
  animate(dt, a) {
    const B = this.B, c = this.pre(dt, a), t = c.t;
    // deploy progress: driven by modeT during 'deploy', locked in 'deployed', undeploys otherwise
    let target = 0;
    if (a.mode === 'deploy') target = clamp(a.modeT || 0, 0, 1);
    else if (a.mode === 'deployed') target = 1;
    else if (a.state === 'windup' || c.atk) target = this.dep; // keep whatever stance it has
    this.dep = a.mode === 'deploy' ? target : damp(this.dep, target, target > this.dep ? 3 : 1.6, dt);
    const D = this.dep;
    for (let k = 0; k < 4; k++) { const i = BD_ORDER[k]; this.legP[i] = smooth((D - k * 0.14) / 0.45); }
    const moving = a.moving && D < 0.05;
    this.aim(dt, a, 2.5, 0.7, -0.15, 0.6);
    const hullY = lerp(BDC.hullW, BDC.hullD, smooth(D)) - c.wind * 0.05 + this.recoil.x * 0.01;
    const la = Object.assign(this._la, a); la.moving = moving && a.moving;
    this.multiLegs(dt, la, 1, 1, this._deployFoot);
    const w = c.w, ph = c.ph;
    B.hull.position.set(0.03 * w * Math.sin(ph * 2), hullY - 0.05 * w * Math.abs(Math.sin(ph * 2)), 0);
    B.hull.rotation.set(0.015 * w * Math.sin(ph * 2) + c.breathe * 0.3 + c.fl * 0.05 * c.fdz - this.recoil.x * 0.004 + c.jit * 0.3, 0, 0.02 * w * Math.sin(ph) - c.fl * 0.04 * c.fdx + c.jit * 0.3);
    const ready = smooth((D - 0.45) / 0.55);
    B.tur.rotation.y = this.aimY * ready + c.jit * 0.2;
    this.elev = damp(this.elev, lerp(-0.04, 0.5 + this.aimP * 0.6, ready), 3, dt);
    B.gun.rotation.x = -this.elev - this.recoil.x * 0.003;
    B.barrel.position.z = lerp(-0.95, 0.3, ready) + this.recoil.x * 0.04;
    B.head.rotation.set(-this.aimP * 0.3 * ready + 0.05, this.aimY * 0.4 + Math.sin(t * 0.5) * 0.25 * (1 - w) * (1 - ready), 0);
    let fs = 0;
    if (this.fireT >= 0) fs = Math.max(0, 1 - this.fireT / 0.14);
    B.flash.scale.set(fs * 1.2 + 0.001, fs * 1.2 + 0.001, fs * 1.5 + 0.001);
    this.eyeGlow('g_red', 1 + c.wind * 0.6 + ready * 0.3);
    this.inst.setGlow(0.9 + 0.2 * Math.sin(t * 3) + c.wind * 1.8 + fs * 2 + ready * 0.4, 'g_amber');
  }
  onDie() {
    this.B.flash.scale.setScalar(0.001);
    this.initLegDeath({ restY: 0.55, legUp: -1.75, legKnee: 2.4, eyes: 'g_red', glows: ['g_amber'], tilt: [0.12, 0.1], bigSmoke: true, T1: 0.4,
      detach: [{ n: 'barrel', v: [1.5, 3, 1], w: [0, 1.2, 0], r: 0.22 }, { n: 'head', v: [3, 2.5, 1], w: [4, 2, 3], r: 0.2 }] });
    this.deathFire = this.fx('fire', 30);
  }
  deathUpdate(dt, t) { this.legDeath(dt, t); }
  deathExtra(dt, t) {
    if (t > 0.5 && t < 3.6 && Math.random() < dt * 14) {
      const p = this.localPos(this.B.hull, _v, (Math.random() - 0.5) * 1.0, 0.1, -1.3);
      this.deathFire.emit(p.x, p.y, p.z, 1, { spread: 0.5, up: 1.6, life: 0.7, color: [1, 0.55, 0.15], jitter: 0.4 });
    }
  }
}

export const HEAVY = { corroder: CorroderRig, inferno: InfernoRig, bombard: BombardRig };
