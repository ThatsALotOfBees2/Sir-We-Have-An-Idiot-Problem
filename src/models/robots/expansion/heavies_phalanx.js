// "Phalanx" riot-line spearman: 2.1 m biped in navy/cream lamellar armour, crested helm with a glowing T-visor,
// a full-height curved tower shield (spear notch cut in the top corner; 'shield' hitbox + setShield) locked in front,
// and a 2.8 m energy-tipped spear held overhand above the shield rim. Melee = spear thrust over the shield.
import * as THREE from 'three';
import { G, Parts, bone, Gait, hb, clamp, lerp, smooth, damp, easeIn, easeOut, noise1, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { DropPlate, legIK, crackGeo, bendZ } from './heavies_util.js';

const C = { navy: 0x3a5a94, navyDk: 0x24396a, cream: 0xd8ceb0, creamDk: 0xa89c7c, steel: 0x545a60, dark: 0x25282c, bare: 0xa0a6ac, black: 0x151617, crest: 0xa8322a, creamM: 0x958b70, shield: 0x5274b0, brass: 0xa88a48 };
const HIP_Y = 0.98, L1 = 0.47, L2 = 0.46, ANK = 0.1, UA = 0.4, FA = 0.38;
const SH_W = 0.88, SH_H = 1.58, SH_BEND = 0.32;

function buildPhalanx() {
  const root = new THREE.Group();
  const pelvis = bone('pelvis', root, [0, HIP_Y, 0]);
  {
    const P = new Parts(0.9);
    P.add('metal', G.box(0.46, 0.22, 0.3, 0.06), { c: C.dark });
    P.add('metal', G.taper(0.5, 0.36, 0.3, 0.34, 0.26), { p: [0, -0.14, 0.02], c: C.navyDk, flat: true });
    // lamellar skirt strips (pteruges)
    for (let i = 0; i < 7; i++) { const a = -1.2 + i * 0.4; P.add('metal', G.box(0.13, 0.3, 0.03, 0.01), { p: [Math.sin(a) * 0.27, -0.2, Math.cos(a) * 0.2], r: [0.15, a, 0], c: i % 2 ? C.cream : C.creamDk }); }
    P.pair('metal', () => G.cyl(0.13, 0.13, 0.12, 12), { p: [0.24, -0.04, 0], r: [0, 0, Math.PI / 2], c: C.steel });
    P.build(pelvis);
  }
  const torso = bone('torso', pelvis, [0, 0.14, 0]);
  {
    const P = new Parts(0.9);
    P.add('paint', G.taper(0.66, 0.44, 0.62, 0.4, 0.32), { p: [0, 0.34, 0], c: C.navy, flat: true });
    // cream muscled breastplate + vertical rib, banded lamellar belly
    P.add('paint', bendZ(G.plate(0.5, 0.42, 0.06, 0.1), 0.6), { p: [0, 0.44, 0.2], r: [-0.1, 0, 0], c: C.cream });
    P.add('paint', G.box(0.06, 0.36, 0.05, 0.02), { p: [0, 0.44, 0.24], r: [-0.1, 0, 0], c: C.creamDk });
    for (let i = 0; i < 3; i++) P.add('paint', G.box(0.5 - i * 0.03, 0.06, 0.36, 0.02), { p: [0, 0.07 + i * 0.07, 0.01], c: i % 2 ? C.navyDk : C.navy });
    // power pack + vent fins on the back
    P.add('paint', G.box(0.42, 0.44, 0.2, 0.05), { p: [0, 0.38, -0.25], c: C.dark });
    for (let i = 0; i < 4; i++) P.add('paint', G.box(0.38, 0.025, 0.05, 0.008), { p: [0, 0.24 + i * 0.08, -0.37], c: C.bare });
    P.add('paint', G.hose([[0.14, 0.55, -0.3], [0.22, 0.66, -0.12], [0.2, 0.68, 0.05]], 0.03, 6), { c: C.black });
    P.add('paint', G.cyl(0.11, 0.13, 0.08, 12), { p: [0, 0.68, 0.0], c: C.dark });
    P.build(torso);
    const E = new Parts(1);
    E.add('g_amber', G.box(0.3, 0.03, 0.02, 0.005), { p: [0, 0.3, -0.36] });
    E.build(torso);
  }
  const head = bone('head', torso, [0, 0.76, 0.02]);
  {
    const P = new Parts(1.4);
    P.add('paint', G.sphere(0.16, 18, 12, 0, TAU, 0, Math.PI * 0.62), { p: [0, 0.02, 0], s: [1, 1.1, 1.12], c: C.navy });
    P.add('paint', G.box(0.28, 0.16, 0.24, 0.05), { p: [0, -0.03, 0.02], c: C.navyDk });
    // face guard with T-slit + cheek guards
    P.add('paint', bendZ(G.plate(0.26, 0.24, 0.04, 0.05), 1.6), { p: [0, -0.02, 0.15], c: C.cream });
    P.pair('paint', () => G.box(0.04, 0.16, 0.16, 0.015), { p: [0.15, -0.06, 0.06], r: [0, 0.2, 0], c: C.creamDk });
    // tall crest fin, front to back
    P.add('paint', G.extrude([[-0.24, -0.02], [-0.1, 0.12], [0.06, 0.17], [0.2, 0.12], [0.2, 0.0]], 0.035, 0.01).rotateY(-Math.PI / 2), { p: [0, 0.14, -0.02], c: C.crest });
    P.add('paint', G.box(0.05, 0.03, 0.4, 0.01), { p: [0, 0.16, -0.01], c: C.brass });
    P.build(head);
    const E = new Parts(1);
    E.add('g_red', G.box(0.2, 0.028, 0.02, 0.005), { p: [0, 0.01, 0.178] });
    E.add('g_red', G.box(0.028, 0.11, 0.02, 0.005), { p: [0, -0.05, 0.176] });
    E.build(head);
  }
  bone('eye', head, [0, 0.01, 0.19]);
  // --- arms: left (shield) arm is one rigid bent piece hidden behind the shield; right arm = spear arm
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const sh = bone('sh' + n, torso, [s * 0.38, 0.56, 0]);
    {
      const P = new Parts(0.9);
      P.add('paint', G.sphere(0.12, 12, 8), { c: C.dark });
      // layered pauldron strips
      for (let i = 0; i < 3; i++) P.add('paint', G.sphere(0.2 - i * 0.012, 14, 6, 0, TAU, 0, Math.PI / 2), { p: [s * 0.04, 0.04 - i * 0.07, 0], s: [1, 0.55, 1.05], r: [0, 0, s * (0.35 + i * 0.12)], c: i === 0 ? C.cream : C.navy });
      P.add('paint', G.cyl(0.07, 0.06, UA, 10), { p: [0, -UA / 2, 0], c: C.steel });
      P.add('paint', G.cyl(0.075, 0.075, 0.12, 10), { p: [0, -UA, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      if (s === 1) { // rigid forearm (bent forward) + gripping fist for the shield arm
        P.add('paint', G.box(0.13, 0.13, FA, 0.04), { p: [0, -UA, FA / 2], c: C.navyDk });
        P.add('paint', G.box(0.12, 0.14, 0.13, 0.04), { p: [0, -UA, FA + 0.04], c: C.dark });
      }
      P.build(sh);
    }
  }
  const fa = bone('faR', torso.getObjectByName('shR'), [0, -UA, 0]);
  {
    const P = new Parts(0.9);
    P.add('metal', G.taper(0.14, 0.11, FA, 0.15, 0.12), { p: [0, -FA / 2, 0], r: [Math.PI, 0, 0], c: C.navyDk, flat: true });
    P.add('metal', G.plate(0.12, 0.26, 0.03, 0.03), { p: [0, -0.18, 0.075], c: C.creamM });
    P.add('metal', G.box(0.12, 0.13, 0.12, 0.04), { p: [0, -FA - 0.04, 0], c: C.dark });
    P.build(fa);
  }
  const spear = bone('spear', fa, [0, -FA - 0.04, 0]);
  {
    const P = new Parts(1.2);
    P.add('metal', G.cyl(0.026, 0.026, 2.75, 8), { p: [0, 0, 0.38], r: [Math.PI / 2, 0, 0], c: C.dark });
    for (const z of [-0.1, 0.1, 1.2]) P.add('metal', G.cyl(0.034, 0.034, 0.12, 8), { p: [0, 0, z], r: [Math.PI / 2, 0, 0], c: C.brass });
    P.add('metal', G.cone(0.04, 0.2, 8), { p: [0, 0, -1.08], r: [-Math.PI / 2, 0, 0], c: C.bare });
    // leaf blade (lens profile, flat) + socket
    P.add('metal', G.cyl(0.04, 0.03, 0.16, 8), { p: [0, 0, 1.78], r: [Math.PI / 2, 0, 0], c: C.steel });
    P.add('metal', G.extrude([[0, 0], [0.07, 0.12], [0.06, 0.3], [0, 0.48], [-0.06, 0.3], [-0.07, 0.12]], 0.025, 0.008), { p: [0, 0, 1.85], r: [Math.PI / 2, 0, 0], c: C.bare });
    P.build(spear);
    const E = new Parts(1);
    E.add('g_orange', G.box(0.016, 0.03, 0.36, 0.004), { p: [0, 0, 2.03] });
    E.add('g_orange', G.torus(0.04, 0.01, 6, 12), { p: [0, 0, 1.86] });
    E.build(spear);
  }
  // --- tower shield (torso space, braced in front)
  const shield = bone('shield', torso, [0.06, -0.2, 0.56]);
  {
    const P = new Parts(0.7);
    const w = SH_W / 2, h = SH_H / 2;
    const outline = [[-w, -h + 0.05], [-w + 0.05, -h], [w - 0.05, -h], [w, -h + 0.05], [w, h - 0.02], [w - 0.05, h], [-w + 0.22, h], [-w, h - 0.18]];
    P.add('paint', bendZ(G.extrude(outline, 0.07, 0.025, 2), SH_BEND), { c: C.shield });
    // rim + vertical spine + straps
    P.add('metal', bendZ(G.box(SH_W - 0.02, 0.06, 0.05, 0.015, 2), SH_BEND), { p: [0, -h + 0.04, 0.04], c: C.creamM });
    P.add('metal', bendZ(G.box(SH_W - 0.24, 0.06, 0.05, 0.015, 2), SH_BEND), { p: [0.1, h - 0.04, 0.04], c: C.creamM });
    P.pair('metal', () => G.box(0.06, SH_H - 0.2, 0.06, 0.015), { p: [w - 0.03, -0.08, 0.04 - SH_BEND * w * w], r: [0, -2 * SH_BEND * w, 0], c: C.creamM });
    for (const y of [-0.4, 0.3]) P.add('metal', bendZ(G.box(SH_W - 0.1, 0.05, 0.04, 0.01, 2), SH_BEND), { p: [0, y, 0.05], c: C.steel });
    // central boss + rivets
    P.add('metal', G.sphere(0.13, 14, 8, 0, TAU, 0, Math.PI / 2), { p: [0, 0.05, 0.06], r: [Math.PI / 2, 0, 0], s: [1, 0.6, 1], c: C.steel });
    for (const [x, y] of [[-0.3, -0.62], [0.3, -0.62], [-0.3, 0.62], [0.3, 0.62], [-0.3, 0], [0.3, 0]]) P.add('metal', G.cyl(0.02, 0.02, 0.03, 6), { p: [x, y, 0.07 - SH_BEND * x * x], r: [Math.PI / 2, -2 * SH_BEND * x, 0], c: C.bare });
    // viewing slit near the top + grips on the back
    P.add('metal', G.box(0.26, 0.04, 0.06, 0.01), { p: [0.05, 0.5, 0.04], c: C.black });
    P.add('metal', G.box(0.06, 0.3, 0.1, 0.02), { p: [0, 0.0, -0.08], c: C.dark });
    // cream chevron emblem
    for (const sx of [1, -1]) P.add('metal', G.box(0.07, 0.36, 0.03, 0.01), { p: [sx * 0.11, -0.38, 0.06 - SH_BEND * 0.012], r: [0, 0, sx * 0.75], c: C.creamM });
    P.build(shield);
    for (let k = 1; k <= 2; k++) {
      const ck = bone('shield_ck' + k, shield);
      const Q = new Parts(1);
      crackGeo(Q, 'g_orange', 11 + k * 5, { w: SH_W, h: SH_H, n: k === 1 ? 3 : 4, len: k === 1 ? 0.4 : 0.65, width: 0.022, origin: k === 1 ? [0.15, 0.25] : [-0.12, -0.35] });
      for (const g of Q.lists.g_orange) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + 0.055 - SH_BEND * p.getX(i) * p.getX(i)); }
      Q.build(ck);
    }
  }
  // --- legs
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const th = bone('th' + n, pelvis, [s * 0.2, -0.06, 0]);
    {
      const P = new Parts(0.9);
      P.add('paint', G.cyl(0.1, 0.1, 0.16, 10), { r: [0, 0, Math.PI / 2], c: C.dark });
      P.add('paint', G.taper(0.2, 0.15, L1 - 0.02, 0.22, 0.17), { p: [0, -L1 / 2, 0], c: C.navy, flat: true });
      P.add('paint', G.plate(0.16, 0.26, 0.04, 0.04), { p: [s * 0.02, -0.2, 0.11], r: [-0.05, 0, 0], c: C.cream });
      P.add('paint', G.cyl(0.085, 0.085, 0.17, 10), { p: [0, -L1, 0], r: [0, 0, Math.PI / 2], c: C.steel });
      P.build(th);
    }
    const sn = bone('sn' + n, th, [0, -L1, 0]);
    {
      const P = new Parts(0.9);
      P.add('metal', G.taper(0.15, 0.11, L2 - 0.04, 0.16, 0.12), { p: [0, -L2 / 2, -0.01], c: C.steel, flat: true });
      // cream greave with knee cop
      P.add('metal', bendZ(G.plate(0.17, 0.4, 0.035, 0.05), 1.8), { p: [0, -0.22, 0.09], r: [0.04, 0, 0], c: C.creamM });
      P.add('metal', G.sphere(0.075, 10, 6, 0, TAU, 0, Math.PI / 2), { p: [0, -0.02, 0.07], r: [Math.PI / 2, 0, 0], c: C.creamM });
      P.build(sn);
    }
    const ft = bone('ft' + n, sn, [0, -L2, 0]);
    {
      const P = new Parts(0.9);
      P.add('metal', G.box(0.17, 0.08, 0.32, 0.03), { p: [0, -ANK + 0.04, 0.06], c: C.dark });
      P.add('metal', G.box(0.15, 0.07, 0.16, 0.03), { p: [0, -0.03, 0.0], c: C.navyDk });
      P.add('metal', G.box(0.16, 0.05, 0.08, 0.02), { p: [0, -ANK + 0.05, 0.22], r: [0.3, 0, 0], c: C.steel });
      P.build(ft);
    }
  }
  return root;
}

const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _qd = new THREE.Quaternion(), _e = new THREE.Euler();
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class PhalanxRig extends HeavyRig {
  constructor() {
    super('phalanx', buildPhalanx);
    const B = this.B;
    this.gait = new Gait({ stride: 0.95, strideK: 0.3, maxStride: 1.8, duty: 0.6, lift: 0.14, offsets: [0, 0.5] });
    this.plate = new DropPlate(this, B.shield, { thickness: 0.05, darken: 0.6, kick: [0.3, 1.0, 1.2] });
    this.hitboxes = [
      hb(B.shield, 0.2, 0.52, -0.01, 0.37, 'shield'), hb(B.shield, -0.2, 0.52, -0.01, 0.37, 'shield'),
      hb(B.shield, 0.2, 0.0, 0.0, 0.37, 'shield'), hb(B.shield, -0.2, 0.0, 0.0, 0.37, 'shield'),
      hb(B.shield, 0.2, -0.52, -0.01, 0.37, 'shield'), hb(B.shield, -0.2, -0.52, -0.01, 0.37, 'shield'),
      hb(B.head, 0, 0.04, 0.02, 0.19, 'head'),
      hb(B.torso, 0, 0.4, 0, 0.4, 'body'), hb(B.torso, 0, 0.36, -0.26, 0.26, 'body'), hb(B.pelvis, 0, -0.08, 0, 0.3, 'body'),
      hb(B.ftL, 0, -0.05, 0.06, 0.15, 'limb'), hb(B.ftR, 0, -0.05, 0.06, 0.15, 'limb'),
    ];
    this.muzzles = [bone('mz', B.spear, [0, 0, 2.3])];
    this.eyes = B.eye;
    this.thrustT = -1; this.windW = 0;
    this.deathDuration = 3.8;
  }
  setShield(hp01) { this.plate.set(hp01); }
  onAttack() { this.thrustT = 0; }

  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    const moving = a.moving && a.state !== 'windup';
    g.update(dt, moving ? a.speed || 0 : 0);
    for (let i = 0; i < 2; i++) if (g.feet[i].landed) this.onStep?.(i, false);
    const w = g.w, ph = g.p * TAU;
    this.windW = this.thrustT >= 0 ? 0 : damp(this.windW, a.state === 'windup' ? smooth(this.windP) : 0, 14, dt);
    const ww = this.windW;
    // thrust envelope: snap out over the shield rim, hold, recover
    let th = 0;
    if (this.thrustT >= 0) {
      this.thrustT += dt; const u = this.thrustT;
      if (u < 0.1) th = easeOut(u / 0.1); else if (u < 0.3) th = 1; else if (u < 0.7) th = 1 - smooth((u - 0.3) / 0.4); else this.thrustT = -1;
    }
    const fl = this.flinchAmt(), stun = a.stunned ? 1 : 0;
    const jit = stun ? noise1(t * 19) * 0.07 : 0;
    const breathe = Math.sin(t * 1.9) * 0.015;
    // --- pelvis / torso: low shield-wall crouch, shoulder drives into the thrust
    const bob = 0.04 * w * (0.5 + 0.5 * Math.cos(2 * ph));
    const crouch = 0.07 + ww * 0.06 + th * 0.04 + fl * 0.04 + stun * 0.08;
    B.pelvis.position.set(0.04 * w * Math.sin(ph), HIP_Y - bob - crouch, th * 0.12 - ww * 0.05);
    B.pelvis.rotation.set(0, -0.12 * w * Math.sin(ph) * 0.3, -0.03 * w * Math.sin(ph));
    const aimY = clamp(a.aimYaw || 0, -0.6, 0.6);
    B.torso.rotation.set(0.14 + 0.04 * w + breathe + ww * 0.06 + th * 0.12 - fl * 0.22 + jit, aimY * 0.5 - ww * 0.3 + th * 0.35, jit * 0.5);
    B.head.rotation.set(-0.12 - ww * 0.06 - th * 0.1 + fl * 0.2 + jit, aimY * 0.4 + Math.sin(t * 0.8) * 0.18 * (1 - w) * (1 - ww), 0);
    // shield: locked forward; bumped by flinch, shoved on the thrust, sags when stunned
    if (this.plate.held) {
      B.shield.position.set(0.06 + th * 0.04, -0.2 - stun * 0.1, 0.56 + th * 0.06 - fl * 0.08);
      B.shield.rotation.set(-0.1 - fl * 0.15 + stun * 0.15, -th * 0.25 + ww * 0.1, stun * 0.12);
    }
    B.shL.rotation.set(-0.95 - th * 0.15, 0.25, 0.2);
    // spear arm: elbow high, hand beside the helmet; drawn back on windup, punched forward on the thrust
    const base = { x: -0.5, z: -0.95, e: -1.6 }, back = { x: 0.35, z: -1.05, e: -1.8 }, out = { x: -1.55, z: -0.5, e: -0.25 };
    let sx = lerp(base.x, back.x, ww), sz = lerp(base.z, back.z, ww), el = lerp(base.e, back.e, ww);
    sx = lerp(sx, out.x, th); sz = lerp(sz, out.z, th); el = lerp(el, out.e, th);
    sx += Math.sin(ph) * 0.06 * w + stun * 0.6 + jit; el += stun * 0.5;
    B.shR.rotation.set(sx, 0, sz);
    B.faR.rotation.set(el, 0, 0);
    // spear orientation in root space (level, pitched to the target), sliding through the grip on the thrust
    this.root.updateMatrixWorld(true);
    B.faR.getWorldQuaternion(_q1); this.root.getWorldQuaternion(_q2);
    _q2.invert().multiply(_q1).invert();
    const pitch = clamp(-(a.aimPitch || 0), -0.3, 0.4) * 0.6 + 0.06 - th * 0.04 + stun * 0.5;
    _qd.setFromEuler(_e.set(pitch, aimY * 0.3 - 0.04, 0));
    B.spear.quaternion.copy(_q2).multiply(_qd);
    _v.set(0, 0, th * 0.35 - ww * 0.25).applyQuaternion(B.spear.quaternion);
    B.spear.position.set(_v.x, -FA - 0.04 + _v.y, _v.z);
    // --- legs (planted IK); braced stance, left foot forward
    const py = B.pelvis.position.y, pz = B.pelvis.position.z;
    for (let i = 0; i < 2; i++) {
      const n = i === 0 ? 'L' : 'R', f = g.feet[i];
      const stance = (i === 0 ? 0.14 : -0.12) * (1 - w * 0.7) + (i === 0 ? th * 0.1 : 0);
      legIK(B, n, L1, L2, pz, py - 0.06, f.z + stance, ANK + f.y, true, f.planted ? 0 : Math.sin(f.swing * Math.PI) * 0.3, (i === 0 ? 1 : -1) * 0.04);
    }
    this.inst.setGlow(stun ? (Math.random() < 0.5 ? 0.2 : 1.3) : 1 + ww * 0.5, 'g_red');
    this.inst.setGlow(1 + ww * 1.5 + th * 1.2, 'g_orange');
    this.plate.update(dt);
  }

  onDie() {
    this.setupFall(0.7);
    this.sparks = this.fx('spark', 40);
    this.smoke = this.fx('smoke', 20);
    const fd = this._fallDir;
    this.plate.toWreck(_v.set(-fd.x * 0.6 + 0.3, 1.2, -fd.z * 0.6 + 0.8), _w.set(-2, 0.5, 1), 0.08);
    this.wreck.add(this.B.spear, _v.set(0.6, 2.2, 0.4), _w.set(0.5, 3, 1.5), 0.05, { bounce: 0.4 });
    this.impacted = false;
    const p = this.localPos(this.B.torso, undefined, 0, 0.4, 0);
    this.sparks.emit(p.x, p.y, p.z, 25, { spread: 2, up: 2.5, life: 0.6, color: [1, 0.7, 0.3] });
  }

  deathUpdate(dt, t) {
    const B = this.B;
    const k = 1 - Math.exp(-dt * 6);
    B.pelvis.position.y += (0.55 - B.pelvis.position.y) * k * (t < 1 ? 1 : 0);
    B.torso.rotation.x += (0.5 - B.torso.rotation.x) * k;
    B.head.rotation.x += (0.6 - B.head.rotation.x) * k;
    B.shR.rotation.x += (0.2 - B.shR.rotation.x) * k; B.shR.rotation.z += (-0.3 - B.shR.rotation.z) * k;
    B.faR.rotation.x += (-0.2 - B.faR.rotation.x) * k;
    B.shL.rotation.x += (0.1 - B.shL.rotation.x) * k;
    for (const n of ['L', 'R']) {
      B['th' + n].rotation.x += (-1.1 - B['th' + n].rotation.x) * k;
      B['sn' + n].rotation.x += (1.7 - B['sn' + n].rotation.x) * k;
    }
    const T0 = 0.5, T1 = 1.25;
    let ang = 0;
    if (t > T0) ang = t < T1 ? easeIn((t - T0) / (T1 - T0)) * 1.45 : 1.45 + Math.sin(Math.min(1, (t - T1) / 0.3) * Math.PI) * 0.07 * Math.exp(-(t - T1) * 3);
    const sink = t > 3.0 ? (t - 3.0) * 1.2 : 0;
    this.topple(this._fallAxis, ang, this._pivot, sink + (t > T0 ? Math.min(0.2, (t - T0) * 0.3) : 0));
    if (!this.impacted && t >= T1) {
      this.impacted = true; this.onStep?.(3, false);
      const fd = this._fallDir;
      this.wreck.add(B.head, _v.set(fd.x * 2 + (Math.random() - 0.5), 2.5, fd.z * 2 + (Math.random() - 0.5)), _w.set(5, 2, 3), 0.16);
      const p = this.localPos(B.torso, undefined, 0, 0.4, 0);
      this.sparks.emit(p.x, Math.max(0.3, p.y), p.z, 30, { spread: 2.5, up: 3, life: 0.7, color: [1, 0.6, 0.2] });
      this.smoke.emit(p.x, 0.4, p.z, 8, { spread: 0.8, up: 1, life: 1.8, color: [0.3, 0.29, 0.28], jitter: 0.6 });
    }
    this.inst.setGlow(t < 0.6 ? (Math.random() < 0.5 ? 0.2 : 1.4) : Math.max(0, 1 - (t - 0.6)), 'g_red');
    this.inst.setGlow(Math.max(0, 1 - t * 0.5), 'g_orange');
    this.inst.setGlow(Math.max(0, 1 - t * 0.5), 'g_amber');
    this.inst.setScorch(clamp((t - T1) * 0.4, 0, 0.45));
    if (sink) for (const it of this.wreck.items) if (it.rest || t > 3.2) it.obj.position.y -= dt * 1.2;
    if (t > this.deathDuration) this.deathDone = true;
  }

  dispose() { this.plate.dispose(); super.dispose(); }
}
