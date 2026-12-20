// Movers family, bipeds: vaulter (stilt-legged gate jumper), magnet "Lodestone" (horseshoe electromagnet brute),
// voltaic (tesla-coil walker), insulator (rubber-sheathed earthed gunner). All share BipedRig (movers_kit.js).
import * as THREE from 'three';
import { G, Parts, bone, hb, clamp, lerp, smooth, damp, easeIn, easeOut, noise1, bump, TAU } from '../heavyKit.js';
import { BipedRig, Env, customGlow, MParts } from './movers_kit.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const PI = Math.PI;

/** Shared leg-bone builder. fns: {thigh(P,s), shin(P,s), foot(P,s)} record geometry for each bone. */
function legs(pelvis, cfg, fns, slots = { th: 'paint', sn: 'paint', ft: 'paint' }) {
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const th = bone('th' + n, pelvis, [s * cfg.hipX, cfg.hipDY, 0]);
    { const P = new MParts(0.9, slots.th); fns.thigh(P, s); P.build(th); }
    const sn = bone('sn' + n, th, [0, -cfg.L1, 0]);
    { const P = new MParts(0.9, slots.sn); fns.shin(P, s); P.build(sn); }
    const ft = bone('ft' + n, sn, [0, -cfg.L2, 0]);
    { const P = new MParts(0.9, slots.ft); fns.foot(P, s); P.build(ft); }
  }
}
function arms(torso, at, ua, fns, slots = { up: 'paint', fa: 'paint' }) {
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const sh = bone('sh' + n, torso, [s * at[0], at[1], at[2]]);
    { const P = new MParts(0.9, slots.up); fns.upper(P, s); P.build(sh); }
    const fa = bone('fa' + n, sh, [0, -ua, 0]);
    { const P = new MParts(0.9, slots.fa); fns.fore(P, s); P.build(fa); }
  }
}

// ============================================================================ VAULTER
// Tall, lean, reverse-kneed stilt walker: telescoping piston shins, running-blade feet, twin gas bottles on the
// back, tiny blade arms. White/signal-red racing livery.
const CV = { white: 0xc9ccc6, red: 0xa3261c, steel: 0x50565c, dark: 0x25282c, bare: 0xa0a6ac, black: 0x151617 };
const VCFG = { hipY: 1.34, L1: 0.7, L2: 0.72, ank: 0.07, hipX: 0.2, hipDY: -0.06, kneeFwd: false, bob: 0.08, lean: 0.18, footZ: 0.02, fallD: 0.6,
  gait: { stride: 1.7, strideK: 0.32, maxStride: 3.0, duty: 0.55, lift: 0.3 } };

function buildVaulter() {
  const c = VCFG;
  const root = new THREE.Group();
  const pelvis = bone('pelvis', root, [0, c.hipY, 0]);
  {
    const P = new MParts(1, 'paint');
    P.add('metal', G.box(0.36, 0.16, 0.26, 0.05), { c: CV.dark });
    P.pair('metal', () => G.cyl(0.11, 0.11, 0.1, 14), { p: [0.2, -0.06, 0], r: [0, 0, PI / 2], c: CV.steel });
    P.add('paint', G.plate(0.3, 0.14, 0.06, 0.05), { p: [0, -0.02, 0.15], c: CV.red });
    P.add('metal', G.cyl(0.08, 0.1, 0.14, 10), { p: [0, 0.1, 0], c: CV.black });
    P.build(pelvis);
  }
  const torso = bone('torso', pelvis, [0, 0.1, -0.02]);
  {
    const P = new Parts(0.9);
    // forward-raked wedge chest (side profile z,y extruded across x)
    const prof = [[-0.18, 0.0], [0.12, 0.02], [0.24, 0.26], [0.2, 0.5], [0.04, 0.62], [-0.2, 0.58], [-0.24, 0.3]];
    P.add('paint', G.extrude(prof, 0.46, 0.05, 2), { r: [0, -PI / 2, 0], c: CV.white });
    P.add('paint', G.plate(0.32, 0.22, 0.06, 0.06), { p: [0, 0.34, 0.24], r: [-0.25, 0, 0], c: CV.red });
    P.add('metal', G.box(0.2, 0.08, 0.04, 0.01), { p: [0, 0.18, 0.2], r: [0.3, 0, 0], c: CV.black });
    for (let i = 0; i < 3; i++) P.add('metal', G.box(0.18, 0.012, 0.03, 0.004), { p: [0, 0.155 + i * 0.024, 0.215 - i * 0.008], r: [0.3, 0, 0], c: CV.bare });
    // gas bottles on the back + hoses down to the thighs
    P.pair('metal', () => G.capsule(0.075, 0.34, 4, 12), { p: [0.11, 0.32, -0.3], r: [0.2, 0, 0], c: CV.steel });
    P.pair('paint', () => G.cyl(0.08, 0.08, 0.05, 12), { p: [0.11, 0.48, -0.27], r: [0.2, 0, 0], c: CV.red });
    P.pair('metal', () => G.hose([[0.11, 0.08, -0.33], [0.2, -0.1, -0.2], [0.22, -0.24, -0.08]], 0.025, 6), { c: CV.black });
    P.pair('metal', () => G.box(0.08, 0.16, 0.2, 0.03), { p: [0.25, 0.42, 0], c: CV.steel });
    P.add('hazard', G.box(0.48, 0.05, 0.26, 0.01), { p: [0, 0.05, 0.0], c: 0xffffff, uvMul: [3, 1] });
    P.add('metal', G.cyl(0.07, 0.09, 0.08, 10), { p: [0, 0.63, 0], c: CV.dark });
    P.build(torso);
  }
  const head = bone('head', torso, [0, 0.66, 0.04]);
  {
    const P = new MParts(1.2, 'paint');
    // narrow hammer-head visor: wide across x, thin, with swept fins
    P.add('paint', G.extrude([[-0.12, -0.06], [0.1, -0.07], [0.16, -0.01], [0.1, 0.07], [-0.1, 0.08], [-0.16, 0.02]], 0.36, 0.03), { r: [0, -PI / 2, 0], c: CV.white });
    P.add('metal', G.box(0.3, 0.05, 0.06, 0.015), { p: [0, -0.005, 0.12], c: CV.black });
    P.pair('paint', () => G.extrude([[0, 0], [0.18, 0.06], [0.2, 0.1], [0.02, 0.06]], 0.025, 0.008), { p: [0.15, 0.04, -0.06], r: [0, PI / 2 + 0.2, 0.2], c: CV.red });
    P.build(head);
    const E = new Parts(1);
    E.add('g_red', G.box(0.24, 0.018, 0.012, 0.004), { p: [0, -0.005, 0.152] });
    E.pair('g_red', () => G.cyl(0.02, 0.02, 0.02, 10), { p: [0.09, -0.005, 0.155], r: [PI / 2, 0, 0] });
    E.build(head);
  }
  bone('eye', head, [0, 0, 0.16]);
  arms(torso, [0.29, 0.44, 0.0], 0.3, {
    upper(P, s) {
      P.add('metal', G.sphere(0.06, 10, 8), { c: CV.dark });
      P.add('paint', G.taper(0.09, 0.07, 0.3, 0.09, 0.07), { p: [0, -0.15, 0], c: CV.white, flat: true });
    },
    fore(P, s) {
      P.add('metal', G.cyl(0.04, 0.035, 0.26, 8), { p: [0, -0.13, 0], c: CV.steel });
      // forearm blade
      P.add('paint', G.extrude([[0, 0], [0.04, -0.06], [0.05, -0.34], [0.0, -0.44], [-0.02, -0.3], [-0.02, -0.04]], 0.02, 0.006), { p: [0, -0.04, 0.04], r: [0, -PI / 2, 0], c: CV.red });
    },
  });
  legs(pelvis, c, {
    thigh(P, s) { // big piston housing, gas spring behind
      P.add('metal', G.cyl(0.13, 0.13, 0.16, 14), { r: [0, 0, PI / 2], c: CV.dark });
      P.add('paint', G.cyl(0.14, 0.1, c.L1 - 0.12, 14), { p: [0, -c.L1 / 2, 0], c: CV.white });
      P.add('paint', G.plate(0.16, 0.4, 0.04, 0.05), { p: [s * 0.0, -0.3, 0.1], r: [0.1, 0, 0], c: CV.red });
      P.add('metal', G.cyl(0.035, 0.035, c.L1 * 0.8, 8), { p: [0, -c.L1 * 0.45, -0.12], c: CV.bare });
      P.add('hazard', G.cyl(0.145, 0.145, 0.05, 14), { p: [0, -0.12, 0], c: 0xffffff, uvMul: [4, 1] });
      P.add('metal', G.cyl(0.085, 0.085, 0.16, 12), { p: [0, -c.L1, 0], r: [0, 0, PI / 2], c: CV.steel });
    },
    shin(P, s) { // telescoping stilt: fat sleeve + long polished rod
      P.add('metal', G.cyl(0.08, 0.07, 0.36, 12), { p: [0, -0.2, 0], c: CV.dark });
      P.add('paint', G.cyl(0.085, 0.085, 0.06, 12), { p: [0, -0.37, 0], c: CV.red });
      P.add('metal', G.cyl(0.042, 0.042, 0.36, 10), { p: [0, -0.54, 0], c: CV.bare });
      P.add('metal', G.cyl(0.05, 0.05, 0.08, 10), { p: [0, -c.L2, 0], r: [0, 0, PI / 2], c: CV.steel });
    },
    foot(P, s) { // curved running blade
      P.add('metal', G.extrude([[-0.05, 0.04], [0.06, 0.0], [0.2, -0.04], [0.24, -0.07], [0.12, -0.07], [-0.02, -0.04], [-0.1, -0.07], [-0.12, -0.03]], 0.1, 0.015), { r: [0, -PI / 2, 0], c: CV.black });
      P.add('paint', G.box(0.09, 0.03, 0.1, 0.01), { p: [0, 0.0, 0.06], c: CV.red });
    },
  });
  return root;
}

export class VaulterRig extends BipedRig {
  constructor() {
    super('vaulter', buildVaulter, VCFG);
    const B = this.B;
    this.hitboxes = [
      hb(B.head, 0, 0, 0.02, 0.17, 'head'),
      hb(B.torso, 0, 0.3, 0.02, 0.3, 'body'),
      hb(B.pelvis, 0, 0, 0, 0.22, 'body'),
      hb(B.thL, 0, -0.35, 0, 0.15, 'limb'), hb(B.thR, 0, -0.35, 0, 0.15, 'limb'),
      hb(B.snL, 0, -0.35, 0, 0.12, 'limb'), hb(B.snR, 0, -0.35, 0, 0.12, 'limb'),
    ];
    this.muzzles = [bone('mz', B.faR, [0, -0.42, 0.06])];
    this.eyes = B.eye;
    this.kick = new Env(0.62);
    this.dodge = 0;
  }
  onAttack() { this.kick.start(); }
  pose(dt, a, P, w, ph) {
    const t = this.time, c = this.cfg;
    // idle: springy weight bounce on the stilts
    P.py -= (1 - w) * (0.02 + 0.015 * Math.sin(t * 2.4));
    if (a.mode === 'leap') { this.leapPose(a.modeT || 0, P); return; }
    const wu = smooth(this.windP);
    if (wu > 0) {
      P.py -= wu * 0.32; P.lean += wu * 0.3;
      P.sx[0] = P.sx[1] = lerp(P.sx[0], -0.9, wu); P.el[0] = P.el[1] = lerp(P.el[0], -1.6, wu);
      P.sz[0] = lerp(P.sz[0], 0.35, wu); P.sz[1] = lerp(P.sz[1], -0.35, wu);
      // right leg chambers slightly
      P.stance[1] = -0.12 * wu;
    }
    const k = this.kick.tick(dt);
    if (k >= 0) {
      // chamber 0-0.3, snap 0.3-0.45, hold, retract
      const ch = smooth(k / 0.3) * (1 - smooth((k - 0.8) / 0.2));
      const sn = k < 0.3 ? 0 : k < 0.45 ? easeOut((k - 0.3) / 0.15) : 1 - smooth((k - 0.5) / 0.4);
      const hipY = P.py + c.hipDY;
      const dz = lerp(lerp(0.05, 0.15, ch), 1.05, sn), dy = lerp(lerp(c.ank - hipY, -0.62, ch), -0.75, sn);
      P.fo[1] = this.fov[1].set(dz, dy);
      P.footPitch[1] = -0.5 * sn;
      P.lean += -0.35 * sn + 0.15 * ch * (1 - sn);
      P.py -= 0.08 * ch;
      P.sx[0] = lerp(P.sx[0], -1.1, ch); P.sx[1] = lerp(P.sx[1], 0.9, sn);
      P.sz[0] = lerp(P.sz[0], 0.6, sn);
      P.tyaw -= 0.25 * sn;
    }
  }
  leapPose(m, P) {
    const c = this.cfg;
    // release: crouch -> full extension pushing off behind
    const rel = smooth(m / 0.16);
    const tuck = smooth((m - 0.14) / 0.3) * (1 - smooth((m - 0.62) / 0.3));
    const reach = smooth((m - 0.62) / 0.33);
    P.py = lerp(c.hipY - 0.42, c.hipY + 0.02, rel);
    const hipY = P.py + c.hipDY;
    for (let i = 0; i < 2; i++) {
      const lead = i === 0 ? 0.08 : -0.04;
      let dz = lerp(0.05, -0.32, rel), dy = c.ank - hipY;
      dz = lerp(dz, 0.12 + lead, tuck); dy = lerp(dy, -0.62 - lead, tuck);
      dz = lerp(dz, 0.34 + lead, reach); dy = lerp(dy, -1.32, reach);
      P.fo[i] = this.fov[i].set(dz, dy);
      P.footPitch[i] = -0.7 * rel * (1 - tuck) + 0.25 * tuck - 0.1 * reach;
    }
    P.lean = lerp(lerp(0.55, 0.38, rel), 0.05, smooth((m - 0.2) / 0.3)) - 0.15 * reach;
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1;
      P.sx[i] = lerp(lerp(0.6, 1.0, rel), -1.2, smooth((m - 0.12) / 0.3));
      P.sx[i] = lerp(P.sx[i], -0.5, reach);
      P.sz[i] = s * lerp(0.2, 0.9, tuck + reach * 0.6);
      P.el[i] = lerp(-0.4, -1.2, tuck);
    }
    P.hx = -0.3 * rel + 0.3 * reach;
  }
  deathGlow(t) { this.inst.setGlow(t < 0.7 ? (Math.random() < 0.5 ? 0.2 : 1.4) : Math.max(0, 1 - (t - 0.7)), 'g_red'); }
  after(dt, a) { this.inst.setGlow(this.glowK(a, 1), 'g_red'); }
}

// ============================================================================ LODESTONE (magnet)
// Squat heavyweight whose chest is a giant red horseshoe electromagnet standing upright (poles above the
// shoulders, copper windings, violet pole faces). Head nestles in the U; huge crusher arms.
const CG = { navy: 0x6a7a92, navyDk: 0x56647a, red: 0xc0301f, silver: 0xb4b8bc, copper: 0xb0662c, steel: 0x4c535b, dark: 0x24272b, black: 0x141516 };
const MCFG = { hipY: 0.9, L1: 0.44, L2: 0.42, ank: 0.1, hipX: 0.34, hipDY: -0.06, kneeFwd: true, bob: 0.07, lean: 0.12, footZ: 0.05, fallD: 0.8,
  gait: { stride: 1.2, strideK: 0.3, maxStride: 2.1, duty: 0.62, lift: 0.2 } };
const HS = { R: 0.36, T: 0.13, cy: 0.3, top: 0.98, z: 0.33 };

function buildMagnet() {
  const c = MCFG;
  const root = new THREE.Group();
  const pelvis = bone('pelvis', root, [0, c.hipY, 0]);
  {
    const P = new MParts(1, 'paint');
    P.add('metal', G.box(0.72, 0.26, 0.5, 0.06), { c: CG.steel });
    P.pair('metal', () => G.cyl(0.16, 0.16, 0.14, 14), { p: [0.36, -0.06, 0], r: [0, 0, PI / 2], c: CG.dark });
    P.add('paint', G.plate(0.6, 0.2, 0.08, 0.07), { p: [0, -0.02, 0.26], c: CG.navy });
    P.add('paint', G.plate(0.5, 0.18, 0.08, 0.07), { p: [0, -0.02, -0.26], c: CG.navyDk });
    P.build(pelvis);
  }
  const torso = bone('torso', pelvis, [0, 0.14, -0.04]);
  {
    const P = new Parts(0.8);
    // armoured block chest behind the magnet
    const prof = [[-0.32, 0.0], [0.22, 0.0], [0.3, 0.3], [0.26, 0.72], [0.0, 0.86], [-0.3, 0.8], [-0.4, 0.4]];
    P.add('paint', G.extrude(prof, 0.96, 0.07, 2), { r: [0, -PI / 2, 0], c: CG.navy });
    P.pair('paint', () => G.plate(0.6, 0.5, 0.08, 0.1), { p: [0.49, 0.42, -0.05], r: [0, PI / 2, 0], c: CG.navyDk });
    // the horseshoe: lower arc + two upright prongs
    P.add('paint', G.torus(HS.R, HS.T, 10, 22, PI), { p: [0, HS.cy, HS.z], r: [0, 0, PI], c: CG.red });
    P.pair('paint', () => G.cyl(HS.T, HS.T, HS.top - HS.cy - 0.18, 14), { p: [HS.R, (HS.cy + HS.top - 0.18) / 2, HS.z], c: CG.red });
    P.pair('metal', () => G.cyl(HS.T * 1.04, HS.T * 1.04, 0.2, 14), { p: [HS.R, HS.top - 0.08, HS.z], c: CG.silver });
    P.pair('metal', () => G.cyl(HS.T * 1.12, HS.T * 1.12, 0.03, 14), { p: [HS.R, HS.top - 0.19, HS.z], c: CG.dark });
    // copper windings on the prongs + lower arc
    for (let i = 0; i < 5; i++) P.pair('metal', () => G.torus(HS.T + 0.02, 0.022, 6, 16), { p: [HS.R, HS.cy + 0.06 + i * 0.075, HS.z], r: [PI / 2, 0, 0], c: CG.copper });
    for (let i = 0; i < 5; i++) { const an = PI + 0.4 + (i / 4) * (PI - 0.8); P.add('metal', G.torus(HS.T + 0.02, 0.022, 6, 16), { p: [Math.cos(an) * HS.R, HS.cy + Math.sin(an) * HS.R, HS.z], r: [0, 0, an], c: CG.copper }); }
    // magnet mounting struts + cable bundles
    P.pair('metal', () => G.box(0.1, 0.1, 0.24, 0.02), { p: [HS.R, 0.55, HS.z - 0.18], c: CG.dark });
    P.pair('metal', () => G.hose([[0.2, 0.75, -0.3], [0.32, 0.95, -0.1], [HS.R, 0.86, HS.z - 0.12]], 0.03, 6), { c: CG.black });
    // shoulder yokes, back capacitor bank
    P.pair('metal', () => G.box(0.3, 0.3, 0.46, 0.06), { p: [0.6, 0.66, -0.04], c: CG.steel });
    P.add('metal', G.box(0.7, 0.5, 0.26, 0.05), { p: [0, 0.48, -0.44], c: CG.dark });
    for (let i = 0; i < 4; i++) P.add('metal', G.cyl(0.07, 0.07, 0.44, 10), { p: [-0.24 + i * 0.16, 0.5, -0.6], c: i % 2 ? CG.steel : CG.copper });
    P.add('hazard', G.box(0.98, 0.07, 0.4, 0.01), { p: [0, 0.03, 0.0], c: 0xffffff, uvMul: [5, 1] });
    P.build(torso);
    customGlow(torso, 'g_magviolet', 0x8a3aff, 3.4, (E) => {
      E.pair('g_red', () => G.cyl(HS.T * 0.8, HS.T * 0.8, 0.02, 14), { p: [HS.R, HS.top + 0.025, HS.z] });
      E.pair('g_red', () => G.box(0.012, 0.16, 0.012, 0.003), { p: [HS.R - HS.T * 1.05, HS.top - 0.08, HS.z + 0.04] });
      E.pair('g_red', () => G.box(0.012, 0.16, 0.012, 0.003), { p: [HS.R + HS.T * 1.05, HS.top - 0.08, HS.z + 0.04] });
      E.add('g_red', G.torus(HS.R - HS.T - 0.01, 0.012, 4, 20, PI), { p: [0, HS.cy, HS.z + 0.06], r: [0, 0, PI] });
    });
  }
  const head = bone('head', torso, [0, 0.6, 0.42]);
  {
    const P = new MParts(1.2, 'paint');
    P.add('paint', G.extrude([[-0.12, -0.1], [0.1, -0.12], [0.16, -0.02], [0.12, 0.08], [-0.1, 0.1], [-0.15, 0.0]], 0.26, 0.03), { r: [0, -PI / 2, 0], c: CG.navyDk });
    P.add('metal', G.box(0.22, 0.06, 0.06, 0.015), { p: [0, 0.0, 0.13], c: CG.black });
    P.add('metal', G.box(0.18, 0.07, 0.05, 0.015), { p: [0, -0.09, 0.12], c: CG.steel });
    P.build(head);
    const E = new Parts(1);
    E.pair('g_red', () => G.cyl(0.03, 0.03, 0.02, 10), { p: [0.055, 0.0, 0.165], r: [PI / 2, 0, 0] });
    E.build(head);
  }
  bone('eye', head, [0, 0, 0.17]);
  bone('field', torso, [0, HS.top, HS.z + 0.1]);
  arms(torso, [0.64, 0.68, -0.02], 0.55, {
    upper(P, s) {
      P.add('metal', G.sphere(0.2, 14, 10), { c: CG.dark });
      P.add('paint', G.sphere(0.3, 14, 8, 0, TAU, 0, PI / 2), { p: [s * 0.06, 0.04, 0], s: [1, 0.8, 1.1], c: CG.navy });
      P.add('metal', G.cyl(0.12, 0.11, 0.5, 12), { p: [0, -0.28, 0], c: CG.steel });
      P.add('paint', G.taper(0.26, 0.22, 0.36, 0.28, 0.24), { p: [s * 0.02, -0.28, 0], c: CG.navyDk, flat: true });
      P.add('metal', G.cyl(0.15, 0.15, 0.28, 12), { p: [0, -0.55, 0], r: [0, 0, PI / 2], c: CG.dark });
    },
    fore(P, s) {
      P.add('paint', G.taper(0.34, 0.26, 0.42, 0.36, 0.3), { p: [0, -0.24, 0], r: [PI, 0, 0], c: CG.navy, flat: true });
      P.add('metal', G.cyl(0.05, 0.05, 0.36, 8), { p: [0, -0.24, -0.18], c: CG.silver });
      // crusher block: two jaw plates around a ram
      P.add('metal', G.box(0.4, 0.3, 0.42, 0.06), { p: [0, -0.58, 0.02], c: CG.steel });
      P.add('paint', G.box(0.44, 0.1, 0.46, 0.04), { p: [0, -0.45, 0.02], c: CG.red });
      P.add('metal', G.box(0.46, 0.1, 0.5, 0.03), { p: [0, -0.77, 0.02], c: CG.dark });
      for (let i = 0; i < 3; i++) P.add('metal', G.box(0.12, 0.06, 0.5, 0.02), { p: [-0.14 + i * 0.14, -0.84, 0.02], c: CG.silver });
    },
  });
  legs(pelvis, c, {
    thigh(P, s) {
      P.add('metal', G.cyl(0.15, 0.15, 0.2, 14), { r: [0, 0, PI / 2], c: CG.dark });
      P.add('paint', G.taper(0.32, 0.28, 0.36, 0.36, 0.3), { p: [0, -0.22, 0], c: CG.navy, flat: true });
      P.add('metal', G.cyl(0.13, 0.13, 0.24, 12), { p: [0, -c.L1, 0], r: [0, 0, PI / 2], c: CG.dark });
    },
    shin(P, s) {
      P.add('metal', G.taper(0.26, 0.22, 0.36, 0.26, 0.22), { p: [0, -0.2, -0.02], c: CG.steel, flat: true });
      P.add('paint', G.plate(0.26, 0.34, 0.07, 0.07), { p: [0, -0.18, 0.14], r: [0.05, 0, 0], c: CG.red });
      P.add('metal', G.cyl(0.1, 0.1, 0.2, 12), { p: [0, -c.L2, 0], r: [0, 0, PI / 2], c: CG.dark });
    },
    foot(P, s) {
      P.add('metal', G.box(0.42, 0.12, 0.56, 0.04), { p: [0, -c.ank + 0.06, 0.08], c: CG.dark });
      P.add('metal', G.box(0.34, 0.1, 0.3, 0.04), { p: [0, -0.03, 0.0], c: CG.steel });
      P.add('metal', G.box(0.38, 0.06, 0.12, 0.02), { p: [0, -0.06, 0.36], c: CG.silver });
    },
  });
  return root;
}

export class MagnetRig extends BipedRig {
  constructor() {
    super('magnet', buildMagnet, MCFG);
    const B = this.B;
    this.hitboxes = [
      hb(B.head, 0, 0, 0.02, 0.17, 'head'),
      hb(B.torso, 0, 0.42, 0.0, 0.52, 'body'),
      hb(B.torso, 0.36, 0.78, 0.33, 0.18, 'body'), hb(B.torso, -0.36, 0.78, 0.33, 0.18, 'body'),
      hb(B.torso, 0, 0.22, 0.3, 0.32, 'body'),
      hb(B.pelvis, 0, -0.02, 0, 0.36, 'body'),
      hb(B.faL, 0, -0.55, 0.02, 0.3, 'limb'), hb(B.faR, 0, -0.55, 0.02, 0.3, 'limb'),
      hb(B.snL, 0, -0.2, 0, 0.2, 'limb'), hb(B.snR, 0, -0.2, 0, 0.2, 'limb'),
    ];
    this.muzzles = [B.field, bone('mzR', B.faR, [0, -0.82, 0.1])];
    this.eyes = B.eye;
    this.crush = new Env(1.05);
    this.charge = 0;
    this.crushChecked = true;
  }
  onAttack() { this.crush.start(); this.crushChecked = false; }
  pose(dt, a, P, w) {
    const t = this.time;
    // pull channel: if the attack fired while channelling, it is the magnet, not the crush
    if (!this.crushChecked) { this.crushChecked = true; if (a.state === 'attack') this.crush.t = -1; }
    const pulling = a.state === 'attack' ? 1 : 0;
    const wu = smooth(this.windP);
    this.charge = damp(this.charge, Math.max(pulling, wu * 0.7), 6, dt);
    const ch = this.charge;
    // heavy, hunched gait; arms hang heavy
    for (let i = 0; i < 2; i++) { const s = i === 0 ? 1 : -1; P.sz[i] += s * 0.04; P.el[i] -= 0.1; }
    if (ch > 0.01) {
      // arms raised wide, palms forward; braced stance
      for (let i = 0; i < 2; i++) {
        const s = i === 0 ? 1 : -1, sh = Math.sin(t * 31 + i) * 0.03 * ch;
        P.sx[i] = lerp(P.sx[i], -1.55 + sh, ch); P.sz[i] = lerp(P.sz[i], s * 0.75, ch); P.el[i] = lerp(P.el[i], -0.9, ch);
        P.stance[i] = (i === 0 ? 0.12 : -0.1) * ch;
      }
      P.py -= 0.1 * ch; P.lean -= 0.08 * ch + Math.sin(t * 18) * 0.015 * ch;
    }
    const k = this.crush.tick(dt);
    if (k >= 0) {
      // raise overhead 0-0.35, slam down + together 0.35-0.48, grind, recover
      const up = smooth(k / 0.35) * (1 - smooth((k - 0.35) / 0.1));
      const sl = k < 0.35 ? 0 : k < 0.48 ? easeIn((k - 0.35) / 0.13) : 1 - smooth((k - 0.65) / 0.35);
      for (let i = 0; i < 2; i++) {
        const s = i === 0 ? 1 : -1;
        P.sx[i] = lerp(lerp(P.sx[i], -2.9, up), -1.15, sl); P.sz[i] = lerp(lerp(P.sz[i], s * 0.3, up), s * -0.12, sl);
        P.el[i] = lerp(lerp(P.el[i], -0.7, up), -0.25, sl);
      }
      P.lean += -0.3 * up + 0.55 * sl; P.py -= 0.16 * sl + 0.05 * up;
      if (k >= 0.48 && k - dt / this.crush.dur < 0.48) this.onStep?.(2, true);
    }
  }
  after(dt, a) {
    const ch = this.charge, t = this.time;
    const pulse = ch > 0.01 ? 1 + ch * (1.6 + Math.sin(t * 22) * 0.9 + (Math.random() < 0.15 ? 1 : 0)) : 0.8 + Math.sin(t * 2) * 0.15;
    this.inst.setGlow(this.glowK(a, pulse), 'g_magviolet');
    this.inst.setGlow(this.glowK(a, 1), 'g_red');
  }
  onDieExtra() { this.emberCol = [0.7, 0.35, 1]; }
  deathGlow(t) {
    this.inst.setGlow(t < 0.9 ? (Math.random() < 0.5 ? 0.1 : 2.4) : Math.max(0, 1 - (t - 0.9) * 0.7), 'g_magviolet');
    this.inst.setGlow(Math.max(0, 1 - t * 1.2), 'g_red');
  }
}

// ============================================================================ VOLTAIC
// Tesla walker: ceramic + cobalt plating, a tall copper-and-porcelain coil tower on its back crowned with a
// toroid, glowing ring stack; forked spark-gap arms. Crackles constantly; windup ramps the coils.
const CT = { cream: 0xcdc6ae, cobalt: 0x23406e, cobaltDk: 0x182c4c, copper: 0xc8834a, steel: 0x4c535b, dark: 0x23262a, porcelain: 0xe0ddd2, bare: 0x9aa0a6, black: 0x141516 };
const TCFG = { hipY: 1.0, L1: 0.48, L2: 0.48, ank: 0.1, hipX: 0.24, hipDY: -0.06, kneeFwd: true, bob: 0.06, lean: 0.08, footZ: 0.04, fallD: 0.7,
  gait: { stride: 1.3, strideK: 0.3, maxStride: 2.2, duty: 0.6, lift: 0.2 } };
const TOWER = [[0.5, 0.36], [0.73, 0.3], [0.94, 0.24]];

function buildVoltaic() {
  const c = TCFG;
  const root = new THREE.Group();
  const pelvis = bone('pelvis', root, [0, c.hipY, 0]);
  {
    const P = new MParts(1, 'paint');
    P.add('metal', G.box(0.46, 0.2, 0.34, 0.05), { c: CT.dark });
    P.pair('metal', () => G.cyl(0.12, 0.12, 0.1, 14), { p: [0.24, -0.06, 0], r: [0, 0, PI / 2], c: CT.steel });
    P.add('metal', G.plate(0.38, 0.16, 0.06, 0.05), { p: [0, -0.02, 0.18], c: CT.cobalt });
    P.add('metal', G.cyl(0.1, 0.13, 0.16, 12), { p: [0, 0.12, 0], c: CT.black });
    P.build(pelvis);
  }
  const torso = bone('torso', pelvis, [0, 0.12, 0]);
  {
    const P = new Parts(0.9);
    // barrel chest (lathe, slightly flattened)
    P.add('paint', G.lathe([[0.16, 0.0], [0.27, 0.06], [0.32, 0.3], [0.31, 0.5], [0.24, 0.66], [0.1, 0.72], [0, 0.72]], 18), { s: [1.05, 1, 0.82], c: CT.cream });
    P.add('paint', G.plate(0.36, 0.3, 0.06, 0.08), { p: [0, 0.38, 0.25], r: [-0.08, 0, 0], c: CT.cobalt });
    P.add('metal', G.torus(0.3, 0.025, 6, 22), { p: [0, 0.3, 0], r: [PI / 2, 0, 0], s: [1.05, 0.82, 1], c: CT.copper });
    P.add('metal', G.torus(0.27, 0.02, 6, 22), { p: [0, 0.56, 0], r: [PI / 2, 0, 0], s: [1.05, 0.82, 1], c: CT.copper });
    P.pair('metal', () => G.box(0.14, 0.18, 0.24, 0.04), { p: [0.3, 0.52, 0], c: CT.steel });
    // tesla tower on the back
    P.add('metal', G.box(0.3, 0.36, 0.14, 0.04), { p: [0, 0.36, -0.28], c: CT.dark });
    P.add('paint', G.lathe([[0.075, 0.3], [0.075, 1.12], [0.05, 1.18]], 12), { p: [0, 0, -0.34], c: CT.porcelain });
    for (let i = 0; i < 9; i++) P.add('paint', G.cyl(0.1, 0.1, 0.018, 12), { p: [0, 0.34 + i * 0.09, -0.34], c: CT.porcelain });
    for (const [y, r] of TOWER) {
      P.add('metal', G.torus(r, 0.03, 8, 26), { p: [0, y, -0.34], r: [PI / 2, 0, 0], c: CT.copper });
      for (let k = 0; k < 4; k++) { const an = (k / 4) * TAU + PI / 4; P.add('metal', G.box(0.02, 0.02, r - 0.07, 0.005), { p: [Math.cos(an) * (r / 2 + 0.03), y, -0.34 + Math.sin(an) * (r / 2 + 0.03)], r: [0, -an + PI / 2, 0], c: CT.steel }); }
    }
    // top-load toroid
    P.add('metal', G.torus(0.19, 0.075, 10, 24), { p: [0, 1.14, -0.34], r: [PI / 2, 0, 0], c: CT.bare });
    P.add('metal', G.sphere(0.06, 12, 8), { p: [0, 1.18, -0.34], c: CT.copper });
    P.pair('metal', () => G.hose([[0.12, 0.2, -0.3], [0.2, 0.36, -0.36], [0.08, 0.42, -0.36]], 0.022, 5), { c: CT.black });
    P.build(torso);
    const E = new Parts(1);
    for (const [y, r] of TOWER) E.add('g_blue', G.torus(r - 0.035, 0.012, 4, 26), { p: [0, y, -0.34], r: [PI / 2, 0, 0] });
    E.add('g_blue', G.torus(0.19, 0.03, 6, 24), { p: [0, 1.14, -0.34], r: [PI / 2, 0, 0], s: [1.12, 1.12, 0.6] });
    E.add('g_blue', G.box(0.2, 0.03, 0.01, 0.004), { p: [0, 0.4, 0.28], r: [-0.08, 0, 0] });
    E.build(torso);
  }
  const head = bone('head', torso, [0, 0.74, 0.06]);
  {
    const P = new MParts(1.2, 'paint');
    P.add('paint', G.sphere(0.15, 16, 10, 0, TAU, 0, PI * 0.62), { s: [1.1, 0.9, 1.05], c: CT.cobalt });
    P.add('metal', G.cyl(0.14, 0.15, 0.08, 16), { p: [0, -0.04, 0], c: CT.dark });
    P.add('metal', G.box(0.2, 0.06, 0.06, 0.02), { p: [0, 0.0, 0.12], c: CT.black });
    P.pair('metal', () => G.sphere(0.04, 10, 8), { p: [0.16, 0.0, 0], c: CT.copper });
    P.build(head);
    const E = new Parts(1);
    E.add('g_red', G.box(0.16, 0.022, 0.012, 0.004), { p: [0, 0.0, 0.155] });
    E.build(head);
  }
  bone('eye', head, [0, 0, 0.16]);
  bone('crown', torso, [0, 1.2, -0.34]);
  arms(torso, [0.36, 0.52, 0.0], 0.34, {
    upper(P, s) {
      P.add('metal', G.sphere(0.09, 12, 8), { c: CT.dark });
      P.add('paint', G.sphere(0.14, 14, 8, 0, TAU, 0, PI / 2), { p: [s * 0.03, 0.03, 0], c: CT.cream });
      P.add('metal', G.cyl(0.06, 0.055, 0.3, 10), { p: [0, -0.17, 0], c: CT.steel });
      for (let i = 0; i < 3; i++) P.add('metal', G.torus(0.065, 0.014, 5, 12), { p: [0, -0.1 - i * 0.07, 0], r: [PI / 2, 0, 0], c: CT.copper });
    },
    fore(P, s) {
      P.add('metal', G.sphere(0.07, 10, 8), { c: CT.dark });
      P.add('paint', G.cyl(0.07, 0.06, 0.26, 10), { p: [0, -0.15, 0], c: CT.cream });
      // spark-gap fork: two porcelain-insulated prongs with copper balls
      P.pair('paint', () => G.cyl(0.025, 0.025, 0.2, 8), { p: [0.055, -0.36, 0.02], r: [0, 0, 0.18], c: CT.porcelain });
      for (let i = 0; i < 3; i++) P.pair('paint', () => G.cyl(0.04, 0.04, 0.012, 8), { p: [0.05 + i * 0.006, -0.3 - i * 0.05, 0.02], r: [0, 0, 0.18], c: CT.porcelain });
      P.pair('metal', () => G.sphere(0.045, 10, 8), { p: [0.075, -0.47, 0.02], c: CT.copper });
      P.add('metal', G.box(0.18, 0.04, 0.08, 0.015), { p: [0, -0.27, 0.02], c: CT.cobaltDk });
    },
  });
  for (const n of ['L', 'R']) { const E = new Parts(1); E.add('g_blue', G.sphere(0.035, 8, 6), { p: [0, -0.47, 0.02], s: [1.3, 0.7, 0.7] }); E.build(torso.getObjectByName('fa' + n)); }
  legs(pelvis, c, {
    thigh(P, s) {
      P.add('metal', G.cyl(0.11, 0.11, 0.14, 12), { r: [0, 0, PI / 2], c: CT.dark });
      P.add('paint', G.taper(0.2, 0.16, 0.38, 0.22, 0.18), { p: [0, -0.24, 0], c: CT.cream, flat: true });
      P.add('metal', G.cyl(0.09, 0.09, 0.18, 12), { p: [0, -c.L1, 0], r: [0, 0, PI / 2], c: CT.dark });
    },
    shin(P, s) {
      P.add('metal', G.taper(0.15, 0.12, 0.4, 0.16, 0.13), { p: [0, -0.22, -0.02], c: CT.steel, flat: true });
      P.add('paint', G.plate(0.16, 0.32, 0.05, 0.05), { p: [0, -0.2, 0.09], c: CT.cobalt });
    },
    foot(P, s) {
      P.add('metal', G.box(0.22, 0.1, 0.38, 0.03), { p: [0, -c.ank + 0.05, 0.07], c: CT.dark });
      P.add('paint', G.box(0.18, 0.06, 0.18, 0.02), { p: [0, -0.02, 0.02], c: CT.cobalt });
      P.add('metal', G.box(0.06, 0.04, 0.12, 0.01), { p: [0, -0.08, -0.12], c: CT.copper });
    },
  });
  return root;
}

export class VoltaicRig extends BipedRig {
  constructor() {
    super('voltaic', buildVoltaic, TCFG);
    const B = this.B;
    this.hitboxes = [
      hb(B.head, 0, 0.02, 0.02, 0.16, 'head'),
      hb(B.torso, 0, 0.34, 0.02, 0.34, 'body'),
      hb(B.torso, 0, 0.62, -0.34, 0.2, 'body'), hb(B.torso, 0, 0.98, -0.34, 0.22, 'body'),
      hb(B.pelvis, 0, 0.02, 0, 0.24, 'body'),
    ];
    this.muzzles = [bone('mz', B.faR, [0, -0.47, 0.06]), B.crown];
    this.eyes = B.eye;
    this.zap = new Env(0.5);
    this.coil = 0;
  }
  onAttack() {
    this.zap.start();
    if (!this.sparks) this.sparks = this.fx('spark', 40);
    const p = this.localPos(this.muzzles[0], _v); this.sparks.emit(p.x, p.y, p.z, 16, { spread: 2.5, up: 1.5, life: 0.35, color: [0.5, 0.8, 1] });
    const q = this.localPos(this.B.crown, _w); this.sparks.emit(q.x, q.y, q.z, 12, { spread: 2, up: 2, life: 0.4, color: [0.5, 0.8, 1] });
  }
  pose(dt, a, P) {
    const t = this.time;
    const wu = smooth(this.windP);
    this.coil = damp(this.coil, wu, 10, dt);
    if (wu > 0) {
      for (let i = 0; i < 2; i++) { const s = i === 0 ? 1 : -1; P.sx[i] = lerp(P.sx[i], -0.5, wu); P.sz[i] = lerp(P.sz[i], s * 0.7, wu); P.el[i] = lerp(P.el[i], -1.5, wu); }
      P.lean -= 0.12 * wu; P.py -= 0.06 * wu; P.troll += Math.sin(t * 40) * 0.01 * wu;
    }
    const k = this.zap.tick(dt);
    if (k >= 0) {
      const th = k < 0.15 ? easeOut(k / 0.15) : 1 - smooth((k - 0.35) / 0.65);
      for (let i = 0; i < 2; i++) { const s = i === 0 ? 1 : -1; P.sx[i] = lerp(P.sx[i], -1.45, th); P.sz[i] = lerp(P.sz[i], s * 0.12, th); P.el[i] = lerp(P.el[i], -0.15, th); }
      P.lean += 0.2 * th - 0.25 * bump(k, 0.05, 0.4); P.hx += 0.15 * th;
    }
    this.flare = k >= 0 ? 1 - k : 0;
  }
  after(dt, a) {
    const t = this.time;
    const crackle = (Math.random() < 0.08 ? 1.2 : 0) + noise1(t * 30) * 0.25;
    const lvl = 0.9 + crackle + this.coil * (1.5 + Math.sin(t * 50) * 0.5) + (this.flare || 0) * 3;
    this.inst.setGlow(this.glowK(a, lvl), 'g_blue');
    this.inst.setGlow(this.glowK(a, 1), 'g_red');
    if (this.coil > 0.4 && this.sparks && Math.random() < dt * 20 * this.coil) {
      const q = this.localPos(this.B.crown, _w); this.sparks.emit(q.x, q.y, q.z, 2, { spread: 1.2, up: 1, life: 0.25, color: [0.5, 0.8, 1] });
    }
  }
  onDieExtra() { this.emberCol = [0.45, 0.75, 1]; if (!this.sparks) this.sparks = this.fx('spark', 40); }
  onImpact() { const q = this.localPos(this.B.crown, _w); this.sparks.emit(q.x, Math.max(0.3, q.y), q.z, 30, { spread: 3, up: 3, life: 0.6, color: [0.5, 0.8, 1] }); }
  deathGlow(t) {
    this.inst.setGlow(t < 1.6 ? (Math.random() < 0.4 ? 0.05 : 1 + Math.random() * 3) : Math.max(0, 1 - (t - 1.6)), 'g_blue');
    this.inst.setGlow(Math.max(0, 1 - t), 'g_red');
    if (t < 1.6 && this.sparks && Math.random() < 0.3) { const q = this.localPos(this.B.crown, _w); this.sparks.emit(q.x, Math.max(0.3, q.y), q.z, 2, { spread: 1.5, up: 1.5, life: 0.3, color: [0.5, 0.8, 1] }); }
  }
}

// ============================================================================ INSULATOR
// Bulky rubber-sheathed biped: matte black rubber with yellow insulating bands, gasmask hood with amber goggles,
// glazed porcelain insulator stacks on both shoulders, earthing chains dragging behind, triple-barrel shoulder gun.
const CI = { rubber: 0x1d1d1f, rubber2: 0x2a2a2c, yellow: 0xc9a21c, porcelain: 0xd8d2c2, steel: 0x4c535b, bare: 0x9aa0a6, dark: 0x222428, brass: 0x9a7a40 };
const ICFG = { hipY: 0.95, L1: 0.46, L2: 0.44, ank: 0.1, hipX: 0.34, hipDY: -0.06, kneeFwd: true, bob: 0.07, lean: 0.1, footZ: 0.05, fallD: 0.75,
  gait: { stride: 1.2, strideK: 0.3, maxStride: 2.1, duty: 0.62, lift: 0.2 } };

function insulatorStack(P, x, y, z, n, r, col) {
  P.add('metal', G.cyl(0.07, 0.09, 0.06, 12), { p: [x, y, z], c: CI.steel });
  P.add('paint', G.cyl(0.05, 0.05, n * 0.065 + 0.04, 12), { p: [x, y + 0.03 + (n * 0.065) / 2, z], c: col });
  for (let i = 0; i < n; i++) P.add('paint', G.lathe([[0.05, 0.0], [r, -0.02], [r * 0.95, -0.035], [0.05, -0.015]], 14), { p: [x, y + 0.11 + i * 0.065, z], c: col });
  P.add('metal', G.sphere(0.04, 10, 8), { p: [x, y + 0.1 + n * 0.065, z], c: CI.brass });
}
function chain(P, pts, nLinks, lr) {
  const curve = new THREE.CatmullRomCurve3(pts.map((p) => new THREE.Vector3(...p)));
  const tan = new THREE.Vector3(), pos = new THREE.Vector3(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < nLinks; i++) {
    const u = i / (nLinks - 1);
    curve.getPointAt(u, pos); curve.getTangentAt(u, tan);
    q.setFromUnitVectors(up, tan);
    const e = new THREE.Euler().setFromQuaternion(q);
    const g = G.torus(lr, lr * 0.32, 5, 10);
    g.scale(1, 1.6, 1);
    if (i % 2) g.rotateY(PI / 2);
    P.add('metal', g, { p: [pos.x, pos.y, pos.z], r: [e.x, e.y, e.z], c: CI.steel });
  }
}

function buildInsulator() {
  const c = ICFG;
  const root = new THREE.Group();
  const pelvis = bone('pelvis', root, [0, c.hipY, 0]);
  {
    const P = new MParts(1, 'paint', { keep: ['hazard'] });
    P.add('paint', G.box(0.78, 0.28, 0.52, 0.12), { c: CI.rubber });
    P.pair('paint', () => G.cyl(0.17, 0.17, 0.14, 14), { p: [0.36, -0.06, 0], r: [0, 0, PI / 2], c: CI.rubber2 });
    P.add('hazard', G.box(0.8, 0.06, 0.54, 0.02), { p: [0, 0.06, 0], c: 0xffffff, uvMul: [5, 1] });
    // earthing chains: clamp blocks on the rear, links sagging to the ground behind
    P.pair('metal', () => G.box(0.1, 0.1, 0.08, 0.02), { p: [0.24, -0.06, -0.28], c: CI.brass });
    chain(P, [[0.24, -0.1, -0.3], [0.27, -0.5, -0.42], [0.3, -0.84, -0.72], [0.31, -0.87, -1.0]], 16, 0.045);
    chain(P, [[-0.24, -0.1, -0.3], [-0.26, -0.55, -0.38], [-0.28, -0.84, -0.62], [-0.3, -0.87, -0.92]], 15, 0.045);
    P.build(pelvis);
  }
  const torso = bone('torso', pelvis, [0, 0.14, -0.02]);
  {
    const P = new Parts(0.8);
    // padded, rounded rubber torso
    P.add('paint', G.box(1.0, 0.78, 0.66, 0.2, 3), { p: [0, 0.42, 0], c: CI.rubber });
    P.add('paint', G.box(0.78, 0.5, 0.12, 0.06, 2), { p: [0, 0.46, 0.33], c: CI.rubber2 });
    for (let i = 0; i < 4; i++) P.add('paint', G.box(0.84, 0.04, 0.7, 0.02), { p: [0, 0.14 + i * 0.12, 0], c: CI.rubber2 });
    P.add('hazard', G.box(1.02, 0.08, 0.68, 0.03), { p: [0, 0.7, 0], c: 0xffffff, uvMul: [6, 1] });
    P.add('hazard', G.box(0.3, 0.3, 0.04, 0.02), { p: [0, 0.42, 0.4], c: 0xffffff });
    // backpack ground-fault box
    P.add('metal', G.box(0.6, 0.5, 0.24, 0.06), { p: [0, 0.45, -0.42], c: CI.dark });
    P.add('metal', G.cyl(0.03, 0.03, 0.3, 6), { p: [0.2, 0.8, -0.44], c: CI.bare });
    // shoulder insulator stacks (glazed porcelain)
    insulatorStack(P, 0.5, 0.78, -0.04, 4, 0.13, CI.porcelain);
    insulatorStack(P, -0.56, 0.78, -0.08, 3, 0.11, CI.porcelain);
    // gun mount (right shoulder)
    P.add('metal', G.box(0.24, 0.1, 0.3, 0.03), { p: [-0.26, 0.85, -0.04], c: CI.steel });
    P.build(torso);
  }
  const head = bone('head', torso, [0, 0.86, 0.14]);
  {
    const P = new MParts(1.2, 'paint');
    P.add('paint', G.sphere(0.17, 16, 12), { s: [1, 0.95, 1], c: CI.rubber2 });
    P.add('paint', G.cyl(0.07, 0.09, 0.12, 12), { p: [0, -0.07, 0.15], r: [PI / 2 + 0.4, 0, 0], c: CI.rubber });
    P.add('metal', G.cyl(0.1, 0.1, 0.03, 12), { p: [0, -0.1, 0.21], r: [PI / 2 + 0.4, 0, 0], c: CI.yellow });
    P.pair('metal', () => G.cyl(0.06, 0.06, 0.06, 14), { p: [0.075, 0.03, 0.14], r: [PI / 2, 0, 0], c: CI.brass });
    P.pair('paint', () => G.hose([[0.06, -0.1, 0.18], [0.16, -0.16, 0.04], [0.18, -0.12, -0.1]], 0.025, 5), { c: CI.rubber });
    P.build(head);
    const E = new Parts(1);
    E.pair('g_amber', () => G.cyl(0.045, 0.045, 0.02, 14), { p: [0.075, 0.03, 0.17], r: [PI / 2, 0, 0] });
    E.build(head);
  }
  bone('eye', head, [0, 0.03, 0.18]);
  const gun = bone('gun', torso, [-0.26, 0.95, -0.02]);
  {
    const P = new MParts(1.2, 'paint');
    P.add('paint', G.box(0.28, 0.22, 0.52, 0.05), { p: [0, 0, 0.04], c: CI.rubber });
    P.add('hazard', G.box(0.23, 0.05, 0.2, 0.01), { p: [0, 0.06, -0.08], c: 0xffffff, uvMul: [2, 1] });
    for (let i = 0; i < 3; i++) { const an = (i / 3) * TAU + PI / 2; P.add('metal', G.cyl(0.04, 0.04, 0.5, 8), { p: [Math.cos(an) * 0.06, Math.sin(an) * 0.06, 0.5], r: [PI / 2, 0, 0], c: CI.steel }); }
    P.add('metal', G.cyl(0.11, 0.11, 0.07, 12), { p: [0, 0, 0.34], r: [PI / 2, 0, 0], c: CI.brass });
    P.add('metal', G.cyl(0.11, 0.11, 0.06, 12), { p: [0, 0, 0.72], r: [PI / 2, 0, 0], c: CI.dark });
    P.build(gun);
  }
  bone('mz', gun, [0, 0, 0.78]);
  arms(torso, [0.6, 0.58, 0.0], 0.42, {
    upper(P, s) {
      P.add('paint', G.sphere(0.17, 12, 10), { c: CI.rubber2 });
      P.add('paint', G.capsule(0.13, 0.28, 4, 12), { p: [0, -0.22, 0], c: CI.rubber });
      for (let i = 0; i < 3; i++) P.add('paint', G.torus(0.13, 0.025, 6, 14), { p: [0, -0.12 - i * 0.09, 0], r: [PI / 2, 0, 0], c: CI.rubber2 });
    },
    fore(P, s) {
      P.add('paint', G.capsule(0.12, 0.26, 4, 12), { p: [0, -0.2, 0], c: CI.rubber });
      P.add('metal', G.cyl(0.13, 0.13, 0.06, 12), { p: [0, -0.12, 0], c: CI.yellow });
      // insulated mitten
      P.add('paint', G.box(0.24, 0.26, 0.26, 0.1, 2), { p: [0, -0.48, 0.02], c: CI.rubber2 });
      P.add('paint', G.box(0.1, 0.14, 0.12, 0.05), { p: [s * 0.13, -0.44, 0.1], r: [0, 0, s * 0.3], c: CI.rubber2 });
    },
  });
  legs(pelvis, c, {
    thigh(P, s) {
      P.add('paint', G.cyl(0.16, 0.16, 0.2, 14), { r: [0, 0, PI / 2], c: CI.rubber2 });
      P.add('paint', G.capsule(0.15, 0.22, 4, 12), { p: [0, -0.24, 0], c: CI.rubber });
      P.add('metal', G.cyl(0.16, 0.16, 0.05, 12), { p: [0, -0.34, 0], c: CI.yellow });
    },
    shin(P, s) {
      P.add('paint', G.capsule(0.13, 0.24, 4, 12), { p: [0, -0.22, 0], c: CI.rubber });
      P.add('paint', G.box(0.22, 0.3, 0.08, 0.04), { p: [0, -0.18, 0.12], c: CI.rubber2 });
    },
    foot(P, s) {
      P.add('paint', G.box(0.34, 0.12, 0.5, 0.05, 2), { p: [0, -c.ank + 0.06, 0.08], c: CI.rubber2 });
      P.add('metal', G.box(0.36, 0.04, 0.52, 0.02), { p: [0, -c.ank + 0.02, 0.08], c: CI.yellow });
    },
  });
  return root;
}

export class InsulatorRig extends BipedRig {
  constructor() {
    super('insulator', buildInsulator, ICFG);
    const B = this.B;
    this.hitboxes = [
      hb(B.head, 0, 0, 0.04, 0.19, 'head'),
      hb(B.torso, 0, 0.42, 0.0, 0.55, 'body'),
      hb(B.pelvis, 0, -0.02, 0, 0.36, 'body'),
      hb(B.gun, 0, 0, 0.2, 0.16, 'limb'), hb(B.torso, 0, 0.48, -0.44, 0.3, 'body'),
      hb(B.torso, 0.5, 0.98, -0.04, 0.15, 'limb'), hb(B.torso, -0.56, 0.95, -0.08, 0.14, 'limb'),
      hb(B.faL, 0, -0.35, 0, 0.2, 'limb'), hb(B.faR, 0, -0.35, 0, 0.2, 'limb'),
      hb(B.snL, 0, -0.2, 0, 0.17, 'limb'), hb(B.snR, 0, -0.2, 0, 0.17, 'limb'),
    ];
    this.muzzles = [B.mz];
    this.eyes = B.eye;
    this.recoil = 0; this.shot = 0;
    this.smokeFx = this.fx('smoke', 16);
  }
  onAttack() {
    this.recoil = 1; this.shot++;
    const p = this.localPos(this.B.mz, _v); this.smokeFx.emit(p.x, p.y, p.z, 3, { spread: 0.4, up: 0.5, life: 0.8, color: [0.4, 0.38, 0.34], jitter: 0.1 });
  }
  pose(dt, a, P) {
    const wu = smooth(this.windP);
    this.recoil = Math.max(0, this.recoil - dt * 5);
    const aiming = Math.max(wu, a.state === 'attack' ? 1 : 0);
    // braced stance when firing: lower, feet wider apart
    P.py -= 0.06 * aiming; P.lean -= 0.04 * aiming;
    for (let i = 0; i < 2; i++) { const s = i === 0 ? 1 : -1; P.sz[i] += s * 0.05; P.stance[i] = (i === 0 ? 0.1 : -0.08) * aiming; }
    // left arm braces forward, right hangs
    P.sx[0] = lerp(P.sx[0], -0.6, aiming); P.el[0] = lerp(P.el[0], -0.9, aiming);
    P.lean -= this.recoil * 0.06;
  }
  after(dt, a) {
    const B = this.B;
    const ay = clamp(a.aimYaw || 0, -0.8, 0.8), ap = clamp(a.aimPitch || 0, -0.6, 0.5);
    B.gun.rotation.set(-ap - B.torso.rotation.x + this.recoil * 0.12, ay - B.torso.rotation.y, 0);
    B.gun.position.z = -0.02 - this.recoil * 0.08;
    this.inst.setGlow(this.glowK(a, 1 + this.recoil * 0.8), 'g_amber');
  }
  deathGlow(t) { this.inst.setGlow(t < 0.8 ? (Math.random() < 0.5 ? 0.1 : 1.4) : Math.max(0, 1 - (t - 0.8)), 'g_amber'); }
}
