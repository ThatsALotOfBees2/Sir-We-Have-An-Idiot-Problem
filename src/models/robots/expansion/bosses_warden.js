// "Warden" mini-boss: 3.2 m riot-control mech. Navy/white riot livery, strobing light bar, a bent tower
// shield on the left forearm (hitbox part 'shield', setShield(hp01) — the plate is torn off at 0 and
// re-forms when the shield regenerates), a stubby triple-barrel scatter cannon on the right arm
// (muzzles[0]) and a caged reactor on its back (weak spot 'core').
// attack(): right after a windup (primary, projectile) = cannon kick; otherwise (secondary melee) = shield
// bash-slam into the ground with a shock ring.
import * as THREE from 'three';
import { G, Parts, bone, Gait, ik2, hb, Wreck, clamp, lerp, smooth, damp, spring, easeIn, easeOut, noise1, fract, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { makeRing, tickRing, makeFlash, emitAt } from './bosses_common.js';

const C = { navy: 0x2c4774, navyLt: 0x4a6a98, white: 0xc8ccd2, steel: 0x434950, dark: 0x23262b, bare: 0x9aa0a6, black: 0x141517 };
const HIP_Y = 1.5, L1 = 0.82, L2 = 0.82, ANK = 0.24, UA = 0.72;

function buildWarden() {
  const root = new THREE.Group();
  const pelvis = bone('pelvis', root, [0, HIP_Y, 0]);
  {
    const P = new Parts(0.5);
    P.add('metal', G.box(0.95, 0.42, 0.66, 0.1), { c: C.steel });
    P.add('paint', G.plate(1.0, 0.36, 0.12, 0.12), { p: [0, -0.06, 0.36], r: [0.15, 0, 0], c: C.navy });
    P.add('paint', G.plate(0.9, 0.34, 0.12, 0.12), { p: [0, -0.06, -0.36], r: [-0.15, 0, 0], c: C.navy });
    P.add('paint', G.taper(0.42, 0.26, 0.4, 0.16, 0.12), { p: [0, -0.36, 0.34], r: [0.2, 0, 0], c: C.white, flat: true });
    P.pair('metal', () => G.cyl(0.24, 0.24, 0.2, 18), { p: [0.5, -0.06, 0], r: [0, 0, Math.PI / 2], c: C.dark });
    P.pair('metal', () => G.bolts(0.18, 8, 0.025, 0.03), { p: [0.61, -0.06, 0], r: [0, 0, Math.PI / 2], c: C.bare });
    P.add('metal', G.cyl(0.34, 0.4, 0.22, 18), { p: [0, 0.28, 0], c: C.black });
    P.build(pelvis);
  }
  const torso = bone('torso', pelvis, [0, 0.22, 0]);
  {
    const P = new Parts(0.5);
    const prof = [[-0.5, 0.18], [0.32, 0.22], [0.6, 0.55], [0.6, 0.98], [0.3, 1.2], [-0.36, 1.2], [-0.6, 0.92], [-0.56, 0.4]];
    P.add('paint', G.extrude(prof, 1.45, 0.08, 2), { r: [0, -Math.PI / 2, 0], c: C.navy });
    // white riot chest plate + navy frame
    P.add('paint', G.plate(0.95, 0.5, 0.12, 0.14), { p: [0, 0.78, 0.6], r: [-0.12, 0, 0], c: C.white });
    P.add('paint', G.plate(0.7, 0.3, 0.1, 0.1), { p: [0, 0.38, 0.5], r: [0.5, 0, 0], c: C.navyLt });
    P.add('metal', G.box(0.84, 0.05, 0.04, 0.01), { p: [0, 0.6, 0.66], r: [-0.12, 0, 0], c: C.black });
    P.pair('paint', () => G.plate(0.7, 0.7, 0.1, 0.14), { p: [0.74, 0.7, 0.0], r: [0, Math.PI / 2, 0], c: C.navyLt });
    for (let i = 0; i < 4; i++) P.pair('metal', () => G.box(0.06, 0.04, 0.5, 0.01), { p: [0.79, 0.52 + i * 0.09, -0.02], c: C.bare });
    // abdomen rings
    for (let i = 0; i < 2; i++) P.add('metal', G.box(0.9 - i * 0.1, 0.12, 0.7, 0.04), { p: [0, 0.08 + i * 0.12, 0], c: i ? C.steel : C.dark });
    // shoulder yoke
    P.add('metal', G.box(1.7, 0.26, 0.5, 0.08), { p: [0, 1.02, -0.02], c: C.steel });
    // reactor backpack: housing, caged glowing cylinder, exhaust stacks, antenna
    P.add('metal', G.box(1.05, 1.0, 0.32, 0.08), { p: [0, 0.68, -0.62], c: C.steel });
    P.add('metal', G.cyl(0.36, 0.36, 0.12, 20), { p: [0, 0.26, -0.98], c: C.dark });
    P.add('metal', G.cyl(0.36, 0.36, 0.12, 20), { p: [0, 1.1, -0.98], c: C.dark });
    for (let i = 0; i < 6; i++) { const ang = (i / 6) * TAU; P.add('metal', G.box(0.05, 0.74, 0.05, 0.01), { p: [Math.cos(ang) * 0.32, 0.68, -0.98 + Math.sin(ang) * 0.32], c: C.dark }); }
    P.add('metal', G.torus(0.33, 0.025, 6, 20), { p: [0, 0.68, -0.98], r: [Math.PI / 2, 0, 0], c: C.bare });
    P.pair('metal', () => G.cyl(0.08, 0.1, 0.55, 12), { p: [0.42, 1.2, -0.78], r: [-0.15, 0, 0], c: C.dark });
    P.pair('metal', () => G.cyl(0.11, 0.11, 0.06, 12), { p: [0.42, 1.47, -0.82], r: [-0.15, 0, 0], c: C.black });
    P.add('metal', G.cyl(0.012, 0.012, 0.5, 5), { p: [-0.32, 1.38, -0.72], r: [-0.2, 0, 0.1], c: C.bare });
    P.pair('dark', () => G.hose([[0.3, 0.3, -0.75], [0.6, 0.25, -0.45], [0.66, 0.5, -0.1]], 0.05, 6), { c: C.black });
    // light bar behind the head
    P.add('metal', G.box(0.8, 0.1, 0.18, 0.03), { p: [0, 1.2, -0.12], c: C.black });
    P.build(torso);
    const E = new Parts(1);
    E.add('g_hot', G.cyl(0.25, 0.25, 0.72, 18), { p: [0, 0.68, -0.98] });
    E.pair('g_hot', () => G.cyl(0.075, 0.075, 0.02, 10), { p: [0.42, 1.5, -0.83], r: [-0.15, 0, 0] });
    E.build(torso);
    const LB = new Parts(1);
    LB.add('g_blue', G.box(0.32, 0.08, 0.16, 0.02), { p: [0.2, 1.28, -0.12] });
    LB.build(torso);
    const LR = new Parts(1);
    LR.add('g_violet', G.box(0.32, 0.08, 0.16, 0.02), { p: [-0.2, 1.28, -0.12] });
    LR.build(torso);
  }
  const head = bone('head', torso, [0, 1.06, 0.3]);
  {
    const P = new Parts(0.8);
    P.add('paint', G.sphere(0.27, 18, 12, 0, TAU, 0, Math.PI / 1.7), { s: [1.15, 0.9, 1.2], c: C.navy });
    P.add('paint', G.plate(0.5, 0.12, 0.08, 0.04), { p: [0, 0.1, 0.27], r: [-0.4, 0, 0], c: C.white });
    P.add('metal', G.box(0.5, 0.14, 0.2, 0.05), { p: [0, -0.02, 0.2], c: C.black });
    P.add('metal', G.taper(0.36, 0.26, 0.16, 0.24, 0.18), { p: [0, -0.14, 0.14], c: C.steel, flat: true });
    P.pair('metal', () => G.cyl(0.09, 0.09, 0.08, 12), { p: [0.3, -0.02, 0.02], r: [0, 0, Math.PI / 2], c: C.dark });
    P.build(head);
    const E = new Parts(1);
    E.add('g_red', G.box(0.42, 0.05, 0.03, 0.01), { p: [0, -0.01, 0.31] });
    E.add('g_red', G.cyl(0.04, 0.04, 0.03, 10), { p: [0.12, -0.01, 0.32], r: [Math.PI / 2, 0, 0] });
    E.build(head);
  }
  bone('eye', head, [0, -0.01, 0.33]);
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const sh = bone('sh' + n, torso, [s * 0.92, 0.95, 0]);
    {
      const P = new Parts(0.5);
      P.add('metal', G.sphere(0.25, 14, 10), { c: C.dark });
      P.add('paint', G.sphere(0.4, 18, 8, 0, TAU, 0, Math.PI / 2.1), { p: [s * 0.1, 0.06, 0], s: [1, 0.85, 1.05], c: n === 'L' ? C.white : C.navyLt });
      P.add('paint', G.plate(0.55, 0.36, 0.08, 0.1), { p: [s * 0.4, -0.12, 0], r: [0, Math.PI / 2, 0.2 * s], c: C.navy });
      P.add('metal', G.cyl(0.15, 0.13, UA, 14), { p: [0, -UA / 2, 0], c: C.steel });
      P.add('paint', G.taper(0.3, 0.26, 0.42, 0.32, 0.28), { p: [0, -0.36, 0], c: C.navy, flat: true });
      P.add('metal', G.cyl(0.17, 0.17, 0.36, 14), { p: [0, -UA, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      P.build(sh);
    }
    const fa = bone('fa' + n, sh, [0, -UA, 0]);
    const P = new Parts(0.5);
    if (n === 'L') {
      // shield forearm: armoured bracer + clamp bracket
      P.add('paint', G.box(0.34, 0.36, 0.72, 0.08), { p: [0, 0, 0.3], c: C.navy });
      P.add('metal', G.box(0.2, 0.5, 0.3, 0.05), { p: [-0.08, -0.12, 0.62], c: C.steel });
      P.add('metal', G.box(0.36, 0.06, 0.74, 0.02), { p: [0, 0.2, 0.3], c: C.dark });
      P.build(fa);
      const shield = bone('shield', fa, [-0.42, -0.42, 0.82]);
      const S = new Parts(0.5);
      S.pair('paint', () => G.plate(0.7, 2.1, 0.12, 0.16), { p: [0.33, 0, -0.03], r: [0, 0.2, 0], c: C.navy });
      S.pair('paint', () => G.plate(0.5, 0.36, 0.06, 0.08), { p: [0.33, 0.55, 0.04], r: [0, 0.2, 0], c: C.white });
      S.pair('hazard', () => G.box(0.62, 0.2, 0.03, 0.01), { p: [0.33, -0.78, 0.04], r: [0, 0.2, 0], c: 0xffffff, uvMul: [3, 1] });
      S.add('metal', G.box(0.14, 2.05, 0.16, 0.04), { p: [0, 0, 0.05], c: C.steel });
      S.add('metal', G.box(0.56, 0.09, 0.08, 0.02), { p: [0, 0.78, 0.08], c: C.black });
      for (let i = 0; i < 7; i++) S.pair('metal', () => G.cyl(0.025, 0.025, 0.03, 6), { p: [0.62, -0.9 + i * 0.3, 0.0], r: [Math.PI / 2, 0, 0], c: C.bare });
      for (const x of [-0.4, 0, 0.4]) S.add('metal', G.taper(0.02, 0.16, 0.22, 0.02, 0.1), { p: [x, -1.15, -0.02], r: [Math.PI, 0, 0], c: C.dark, flat: true });
      S.add('metal', G.box(0.3, 0.5, 0.18, 0.05), { p: [0, 0, -0.12], c: C.dark });
      S.decal(5, 0.36, 0.36, { p: [0.33, 0.12, 0.04], r: [0, 0.2, 0] });
      S.decal(1, 0.34, 0.34, { p: [-0.33, 0.12, 0.04], r: [0, -0.2, 0] });
      S.build(shield);
      const SE = new Parts(1);
      SE.pair('g_amber', () => G.box(0.16, 0.06, 0.03, 0.01), { p: [0.5, 0.98, 0.03], r: [0, 0.2, 0] });
      SE.add('g_amber', G.box(0.4, 0.03, 0.02, 0.005), { p: [0, 0.78, 0.125] });
      SE.build(shield);
    } else {
      // scatter cannon: breech, drum, three barrels, flared shroud
      P.add('paint', G.box(0.5, 0.5, 0.8, 0.1), { p: [0, 0, 0.25], c: C.navy });
      P.add('paint', G.box(0.52, 0.12, 0.6, 0.03), { p: [0, 0.27, 0.3], c: C.white });
      P.add('metal', G.cyl(0.27, 0.27, 0.24, 18), { p: [-0.36, -0.02, 0.18], r: [0, 0, Math.PI / 2], c: C.steel });
      P.add('metal', G.bolts(0.2, 8, 0.025, 0.03), { p: [-0.49, -0.02, 0.18], r: [0, 0, Math.PI / 2], c: C.bare });
      for (const [x, y] of [[0, 0.11], [0.1, -0.07], [-0.1, -0.07]]) P.add('metal', G.cyl(0.075, 0.075, 0.85, 12), { p: [x, y, 0.98], r: [Math.PI / 2, 0, 0], c: C.dark });
      P.add('metal', G.cyl(0.22, 0.22, 0.12, 16), { p: [0, 0, 0.72], r: [Math.PI / 2, 0, 0], c: C.steel });
      P.add('metal', G.lathe([[0.2, 0], [0.24, 0.05], [0.31, 0.3], [0.27, 0.32], [0.2, 0.1]], 16), { p: [0, 0, 1.2], r: [Math.PI / 2, 0, 0], c: C.steel });
      P.add('metal', G.box(0.08, 0.14, 0.3, 0.02), { p: [0, 0.32, 0.1], c: C.black });
      P.build(fa);
      const E = new Parts(1);
      E.add('g_orange', G.torus(0.2, 0.03, 6, 18), { p: [0, 0, 0.8] });
      E.add('g_orange', G.cyl(0.06, 0.06, 0.02, 8), { p: [0, 0.11, 1.41], r: [Math.PI / 2, 0, 0] });
      E.pair('g_orange', () => G.cyl(0.06, 0.06, 0.02, 8), { p: [0.1, -0.07, 1.41], r: [Math.PI / 2, 0, 0] });
      E.build(fa);
      bone('mz', fa, [0, 0, 1.55]);
    }
    // legs
    const th = bone('th' + n, pelvis, [s * 0.48, -0.08, 0]);
    {
      const P2 = new Parts(0.5);
      P2.add('metal', G.cyl(0.2, 0.2, 0.26, 16), { r: [0, 0, Math.PI / 2], c: C.dark });
      P2.add('paint', G.taper(0.38, 0.3, 0.62, 0.42, 0.32), { p: [s * 0.02, -0.38, 0], c: C.navy, flat: true });
      P2.add('paint', G.plate(0.4, 0.5, 0.08, 0.1), { p: [s * 0.21, -0.38, 0], r: [0, Math.PI / 2, 0], c: C.navyLt });
      P2.add('metal', G.cyl(0.17, 0.17, 0.34, 14), { p: [0, -L1, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      P2.build(th);
    }
    const sn = bone('sn' + n, th, [0, -L1, 0]);
    {
      const P2 = new Parts(0.5);
      P2.add('metal', G.taper(0.28, 0.24, 0.7, 0.3, 0.24), { p: [0, -0.42, -0.04], c: C.steel, flat: true });
      P2.add('paint', G.plate(0.34, 0.72, 0.1, 0.1), { p: [0, -0.4, 0.17], r: [0.06, 0, 0], c: C.white });
      P2.add('paint', G.sphere(0.17, 12, 8), { p: [0, 0.02, 0.12], s: [1, 0.8, 0.9], c: C.navy });
      P2.add('metal', G.cyl(0.13, 0.13, 0.3, 12), { p: [0, -L2, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      P2.add('dark', G.hose([[0, -0.1, -0.16], [0, -0.45, -0.22], [0, -0.75, -0.14]], 0.035, 6), { c: C.black });
      P2.build(sn);
    }
    const ft = bone('ft' + n, sn, [0, -L2, 0]);
    {
      const P2 = new Parts(0.5);
      P2.add('metal', G.box(0.52, 0.16, 0.78, 0.06), { p: [0, -ANK + 0.08, 0.1], c: C.dark });
      P2.add('metal', G.box(0.4, 0.14, 0.5, 0.05), { p: [0, -0.1, 0.04], c: C.steel });
      for (const x of [-0.16, 0.16]) P2.add('metal', G.box(0.18, 0.14, 0.3, 0.04), { p: [x, -ANK + 0.07, 0.55], r: [0.12, 0, 0], c: C.steel });
      P2.build(ft);
    }
  }
  return root;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class WardenRig extends HeavyRig {
  constructor() {
    super('warden', buildWarden);
    const B = this.B;
    this.gait = new Gait({ stride: 1.25, strideK: 0.45, maxStride: 2.0, duty: 0.62, lift: 0.3, offsets: [0, 0.5] });
    this.hitboxes = [
      hb(B.torso, 0, 0.68, -0.98, 0.42, 'core'),
      hb(B.head, 0, 0.02, 0.05, 0.3, 'head'),
      hb(B.torso, 0, 0.7, 0.05, 0.72, 'body'),
      hb(B.torso, 0, 0.95, -0.4, 0.5, 'body'),
      hb(B.pelvis, 0, 0, 0, 0.5, 'body'),
      hb(B.shield, 0.3, 0.52, 0, 0.5, 'shield'), hb(B.shield, -0.3, 0.52, 0, 0.5, 'shield'),
      hb(B.shield, 0.3, -0.48, 0, 0.5, 'shield'), hb(B.shield, -0.3, -0.48, 0, 0.5, 'shield'),
      hb(B.faR, 0, 0, 0.6, 0.42, 'limb'), hb(B.faL, 0, 0, 0.3, 0.3, 'limb'),
      hb(B.shL, 0, -0.35, 0, 0.32, 'limb'), hb(B.shR, 0, -0.35, 0, 0.32, 'limb'),
      hb(B.thL, 0, -0.4, 0, 0.34, 'limb'), hb(B.thR, 0, -0.4, 0, 0.34, 'limb'),
      hb(B.snL, 0, -0.42, 0, 0.3, 'limb'), hb(B.snR, 0, -0.42, 0, 0.3, 'limb'),
    ];
    this.muzzles = [B.mz];
    this.eyes = B.eye;
    this.flashM = makeFlash(0xffb040, 0.32); B.faR.add(this.flashM); this.flashM.position.set(0, 0, 1.62);
    this.ring = makeRing(0xffc070); this.root.add(this.ring); this.ringSt = { t: null };
    this.shieldHome = { p: B.shield.position.clone(), q: B.shield.quaternion.clone() };
    this.shieldHp = 1; this.shieldGone = false; this.shieldWreck = null; this.dropT = 0; this.regrow = 1;
    this.lastWind = -10; this.kickT = -1; this.slamT = -1;
    this.jolt = { x: 0, v: 0 }; this.torYaw = 0; this.charge = 0;
    this.deathDuration = 5.8;
  }

  onAttack() {
    if (this.time - this.lastWind < 0.4) { this.kickT = 0; this.slamT = -1; }
    else if (this.slamT < 0) this.slamT = 0;
  }

  setShield(h) {
    const B = this.B;
    if (h <= 0.001 && !this.shieldGone && !this.dying) {
      this.shieldGone = true; this.dropT = 0;
      this.shieldWreck ||= new Wreck(this.root, 0);
      this.shieldWreck.items.length = 0;
      B.shield.visible = true;
      this.shieldWreck.add(B.shield, _v.set(0.8, 2.5, 2.2), _w.set(2.5, 0.6, 1.2), 0.3, { bounce: 0.25, friction: 0.5 });
      this.sparks ||= this.fx('spark', 60);
      emitAt(this, this.sparks, B.faL, 30, { spread: 3, up: 3, life: 0.6, color: [1, 0.8, 0.4] }, 0, 0, 0.6);
    } else if (h > 0.02 && this.shieldGone && !this.dying) {
      this.shieldGone = false;
      if (this.shieldWreck) this.shieldWreck.items.length = 0;
      B.faL.add(B.shield); B.shield.position.copy(this.shieldHome.p); B.shield.quaternion.copy(this.shieldHome.q);
      B.shield.visible = true; this.regrow = 0;
    }
    this.shieldHp = h;
  }

  _shieldTick(dt) {
    const S = this.B.shield;
    if (this.shieldGone) {
      this.shieldWreck.update(dt);
      this.dropT += dt;
      if (this.dropT > 1.4) S.position.y -= dt * 0.6;
      if (this.dropT > 2.4) S.visible = false;
    } else if (this.regrow < 1) {
      this.regrow = Math.min(1, this.regrow + dt * 1.5);
      S.scale.setScalar(Math.max(0.05, easeOut(this.regrow)));
    } else S.scale.setScalar(1);
  }

  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    if (a.state === 'windup') this.lastWind = t;
    // cannon kick
    let kick = 0;
    if (this.kickT >= 0) {
      this.kickT += dt; const k = this.kickT;
      kick = k < 0.05 ? k / 0.05 : Math.max(0, 1 - (k - 0.05) / 0.5);
      this.flashM.visible = k < 0.08; this.flashM.scale.setScalar(0.6 + (1 - k / 0.08) * 0.8);
      if (k > 0.7) { this.kickT = -1; this.flashM.visible = false; }
    }
    // shield bash-slam
    let raise = 0, impact = 0;
    if (this.slamT >= 0) {
      const p0 = this.slamT; this.slamT += dt; const s = this.slamT;
      raise = s < 0.5 ? easeOut(s / 0.5) : s < 0.62 ? 1 - easeIn((s - 0.5) / 0.12) : 0;
      impact = s >= 0.62 ? (s < 0.95 ? 1 : Math.max(0, 1 - (s - 0.95) / 0.6)) : 0;
      if (p0 < 0.62 && s >= 0.62) {
        this.onStep?.(2, true); this.jolt.v -= 3; this.ringSt.t = 0;
        this.dust ||= this.fx('smoke', 30);
        this.sparks ||= this.fx('spark', 60);
        const ix = 0.4, iz = 1.6;
        this.dust.emit(ix, 0.3, iz, 10, { spread: 2.2, up: 0.8, life: 1.6, color: [0.55, 0.5, 0.44], jitter: 1 });
        this.sparks.emit(ix, 0.3, iz, 25, { spread: 4, up: 4, life: 0.5, color: [1, 0.75, 0.35] });
      }
      if (s > 1.6) this.slamT = -1;
    }
    const busy = this.slamT >= 0;
    g.update(dt, busy || a.state === 'windup' ? 0 : a.speed || 0);
    for (let i = 0; i < 2; i++) if (g.feet[i].landed) { this.onStep?.(i, true); this.jolt.v -= 1.2 * g.w; }
    spring(this.jolt, 0, 50, 9, dt);
    const w = g.w, ph = g.p * TAU;
    const wind = a.state === 'windup' ? smooth(this.windP) : 0;
    this.charge = damp(this.charge, wind > 0 || this.kickT >= 0 ? 1 : 0, 6, dt);
    const fl = this.flinchAmt(), stun = a.stunned ? 1 : 0, jit = stun ? noise1(t * 21) * 0.05 : 0;
    const bob = 0.09 * w * (0.5 + 0.5 * Math.cos(2 * ph - 0.4));
    const crouch = wind * 0.08 + impact * 0.28;
    B.pelvis.position.set(0.07 * w * Math.sin(ph), HIP_Y - bob + this.jolt.x * 0.05 - crouch + raise * 0.04, 0);
    B.pelvis.rotation.set(0, 0.07 * w * Math.sin(ph), -0.04 * w * Math.sin(ph));
    const aimY = clamp(a.aimYaw || 0, -0.7, 0.7);
    this.torYaw = damp(this.torYaw, aimY, 3, dt);
    const pitch = clamp(a.aimPitch || 0, -0.5, 0.5);
    B.torso.rotation.set(0.08 + 0.04 * w + Math.sin(t * 1.6) * 0.015 - raise * 0.2 + impact * 0.38 - fl * 0.14 + jit + wind * 0.05 - kick * 0.06 + this.jolt.x * -0.03,
      this.torYaw - B.pelvis.rotation.y * 1.3 + kick * 0.08 + fl * this.flinchDir.x * 0.1, -B.pelvis.rotation.z * 0.6 + jit);
    B.head.rotation.set(-B.torso.rotation.x * 0.7 - pitch * 0.4, clamp(aimY - this.torYaw, -0.5, 0.5) + Math.sin(t * 0.6) * 0.25 * (1 - this.charge), 0);
    // shield arm: held in front, braced forward on windup, lifted then slammed
    const swing = Math.sin(ph) * 0.18 * w;
    B.shL.rotation.set(-0.12 + swing * 0.2 - wind * 0.12 - raise * 1.05 + impact * 0.15 + jit, 0, 0.06 + raise * 0.12);
    B.faL.rotation.set(-raise * 0.35 + impact * 0.25, 0, 0);
    // cannon arm: swings a little while walking, levels at the target while charging, kicks up on fire
    const aimAmt = Math.max(this.charge, a.state === 'attack' ? 1 : 0);
    B.shR.rotation.set(lerp(-0.08 - swing, -0.12 - pitch * 0.4, aimAmt) - kick * 0.3 + raise * 0.2 + jit, 0, -0.08);
    B.faR.rotation.set(lerp(0.1, -pitch * 0.6, aimAmt) - kick * 0.35, 0, 0);
    B.faR.position.z = -kick * 0.2;
    // glows
    this.inst.setGlow(stun ? Math.random() * 1.5 : 1, 'g_red');
    this.inst.setGlow(0.85 + 0.25 * Math.sin(t * 3.4) + fl * 0.8 + (stun ? Math.random() * 0.6 : 0), 'g_hot');
    this.inst.setGlow(0.5 + this.charge * 1.6 + kick, 'g_orange');
    const strobe = fract(t * 1.8) < 0.5;
    const sk = stun ? (Math.random() < 0.5 ? 0.1 : 1.6) : 1;
    this.inst.setGlow((strobe ? 1.6 : 0.12) * sk, 'g_blue');
    this.inst.setGlow((strobe ? 0.12 : 1.6) * sk, 'g_violet');
    const sh = this.shieldHp;
    this.inst.setGlow(sh < 0.35 ? (Math.sin(t * 22) > 0 ? 1.4 : 0.1) : 0.6 + sh * 0.6, 'g_amber');
    B.shield.rotation.z = this.shieldGone ? B.shield.rotation.z : (1 - clamp(sh, 0, 1)) * 0.06 * Math.sin(t * 9);
    this._shieldTick(dt);
    // legs
    const px = B.pelvis.position.x, py = B.pelvis.position.y;
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1, n = i === 0 ? 'L' : 'R', f = g.feet[i];
      const fz = f.z + 0.05 + (impact > 0 && i === 0 ? impact * 0.25 : 0), fy = ANK + f.y;
      const r = ik2(L1, L2, fz, fy - (py - 0.08), true);
      B['th' + n].rotation.set(-r.a1, 0, -px * 0.1 * s + s * 0.03);
      B['sn' + n].rotation.x = -(r.a2 - r.a1);
      B['ft' + n].rotation.x = r.a2 - (f.planted ? 0 : Math.sin(f.swing * Math.PI) * 0.3);
    }
    tickRing(this.ring, this.ringSt, dt, 0.4, 1.6, 5, 0.6);
  }

  onDie() {
    this.setupFall(1.3, _v.copy(this._impulse).multiplyScalar(0.6).add(_w.set(0, 0, 0.8)).normalize());
    this.fire = this.fx('fire', 40);
    this.smoke = this.fx('smoke', 40);
    this.embers = this.fx('ember', 90);
    this.stage = 0;
    this.feet0 = [this.gait.feet[0].z + 0.05, this.gait.feet[1].z + 0.05];
    this.py0 = this.B.pelvis.position.y;
    this.flashM.visible = false; this.ring.visible = false;
  }

  deathUpdate(dt, t) {
    const B = this.B;
    if (this.shieldGone && this.shieldWreck) this._shieldTick(dt);
    // 0-0.9 reactor overload: shudder + sparks out of the back
    const shud = t < 0.9 ? noise1(t * 34) * 0.06 : 0;
    B.torso.rotation.z = damp(B.torso.rotation.z, shud, 20, dt);
    if (t < 0.9) {
      this.inst.setGlow(1.4 + Math.random() * 2.6, 'g_hot');
      if (Math.random() < dt * 25) emitAt(this, this.embers, B.torso, 4, { spread: 2.5, up: 3, life: 0.7, color: [1, 0.7, 0.3] }, 0, 0.7, -1.0);
    }
    if (this.stage === 0 && t >= 0.9) {
      this.stage = 1; this.onStep?.(3, true);
      emitAt(this, this.embers, B.torso, 45, { spread: 5, up: 5, life: 1.1 }, 0, 0.7, -1.0);
      emitAt(this, this.smoke, B.torso, 10, { spread: 2, up: 1.5, life: 2.5, color: [0.3, 0.28, 0.26], jitter: 1 }, 0, 0.8, -0.9);
      const fd = this._fallDir;
      this.wreck.add(B.head, _v.set(fd.x * 2 - 0.8, 5, fd.z * 2 - 1.5), _w.set(4, 2, 3), 0.25, { bounce: 0.35 });
      if (!this.shieldGone) this.wreck.add(B.shield, _v.set(1.5, 1.5, 2.2), _w.set(2.2, 0.4, 0.8), 0.3, { bounce: 0.2 });
    }
    // 0.9-1.8 knees buckle
    const kneel = easeIn(clamp((t - 0.9) / 0.9, 0, 1));
    const py = lerp(this.py0, 0.95, kneel);
    B.pelvis.position.y = py;
    for (let i = 0; i < 2; i++) {
      const n = i === 0 ? 'L' : 'R';
      const r = ik2(L1, L2, this.feet0[i] - kneel * 0.2, ANK - (py - 0.08), true);
      B['th' + n].rotation.x = -r.a1; B['sn' + n].rotation.x = -(r.a2 - r.a1); B['ft' + n].rotation.x = r.a2;
    }
    B.shR.rotation.x = damp(B.shR.rotation.x, 0.3, 2, dt); B.faR.rotation.x = damp(B.faR.rotation.x, 0.5, 2, dt);
    B.shL.rotation.x = damp(B.shL.rotation.x, 0.2, 2, dt); B.faL.rotation.x = damp(B.faL.rotation.x, 0.4, 2, dt);
    // 1.6-2.6 topple
    const T0 = 1.6, T1 = 2.6;
    let ang = 0;
    if (t > T0) ang = t < T1 ? easeIn((t - T0) / (T1 - T0)) * 1.3 : 1.3 + Math.sin(Math.min(1, (t - T1) / 0.35) * Math.PI) * 0.06 * Math.exp(-(t - T1) * 3);
    B.torso.rotation.x = damp(B.torso.rotation.x, t > T0 ? 0.3 : 0.15, 2, dt);
    const sink = t > 4.9 ? (t - 4.9) * 1.2 : 0;
    this.topple(this._fallAxis, ang, this._pivot, sink + (t > T0 ? Math.min(0.35, (t - T0) * 0.3) : 0));
    if (this.stage === 1 && t >= T1) {
      this.stage = 2; this.onStep?.(4, true);
      const fd = this._fallDir;
      this.wreck.add(B.faR, _v.set(fd.x * 2 - 2.2, 2.5, fd.z * 2), _w.set(1.5, 2.5, 2), 0.35, { bounce: 0.25 });
      emitAt(this, this.smoke, B.torso, 14, { spread: 3, up: 1.2, life: 2.8, color: [0.4, 0.36, 0.32], jitter: 1.5 }, 0, 0.5, 0);
      emitAt(this, this.embers, B.torso, 50, { spread: 5, up: 5, life: 1.3 }, 0, 0.7, -0.9);
    }
    if (t > T1 - 0.3 && t < 5.2) {
      if (Math.random() < dt * 18) emitAt(this, this.fire, B.torso, 1, { spread: 0.4, up: 1.4, life: 0.8, color: [1, 0.45, 0.12], jitter: 0.6 }, 0, 0.7, -1.0);
      if (Math.random() < dt * 8) emitAt(this, this.smoke, B.torso, 1, { spread: 0.5, up: 2.2, life: 2.8, color: [0.17, 0.16, 0.15], jitter: 0.8 }, 0, 0.7, -0.8);
    }
    if (t >= 0.9) this.inst.setGlow(t < T1 ? 2.2 - (t - 0.9) * 0.5 : Math.max(0.1, 1.3 - (t - T1) * 0.4), 'g_hot');
    this.inst.setGlow(t < 1.2 ? (Math.random() < 0.5 ? 0.1 : 1.6) : Math.max(0, 1 - (t - 1.2)), 'g_red');
    for (const sl of ['g_blue', 'g_violet', 'g_orange', 'g_amber']) this.inst.setGlow(Math.max(0, 1 - t * 0.6) * (Math.random() < 0.3 ? 0.2 : 1), sl);
    this.inst.setScorch(clamp((t - 1) * 0.3, 0, 0.6));
    if (sink) for (const it of this.wreck.items) it.obj.position.y -= dt * 1.2;
    if (t > this.deathDuration) this.deathDone = true;
  }
}
