// "Shield Pylon" (citadel_pylon): 3.2 m static shield generator planted by the Citadel. Citadel sandstone +
// iron tapered obelisk with glowing blue conduit strips on a three-legged iron base; two counter-spinning
// gyro rings orbit a floating blue crystal (weak spot 'core'). The first ~1.1 s after spawn it unfolds: legs
// swing down from stowed-up, the obelisk telescopes up, the rings expand and the crystal ignites. The game
// draws the tether beam from root + (0, height*0.85, 0) = the crystal. Death: crystal shatters into blue
// shards/sparks, rings drop, the obelisk topples and sinks.
import * as THREE from 'three';
import { G, Parts, bone, hb, clamp, lerp, smooth, damp, easeIn, easeOut, noise1, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { emitAt, makeFlash } from '../expansion/bosses_common.js';

const C = { stone: 0x6f6758, stoneDk: 0x575045, stoneLt: 0x847a69, iron: 0x3c3e42, ironDk: 0x26272a, brass: 0xa8803e, bare: 0x9aa0a4, black: 0x141414 };
const OB_Y = 0.5, CRY_Y = 2.72;
const LEG_A = [0, 1, 2].map((i) => (i / 3) * TAU + Math.PI / 6);

function buildPylon() {
  const root = new THREE.Group();
  const base = bone('base', root);
  {
    const P = new Parts(0.6);
    P.add('metal', G.lathe([[0.001, 0.05], [0.5, 0.05], [0.56, 0.18], [0.5, 0.42], [0.36, 0.55], [0.001, 0.55]], 18), { c: C.ironDk });
    P.add('metal', G.bolts(0.44, 10, 0.025, 0.04), { p: [0, 0.5, 0], c: C.bare });
    for (const a of LEG_A) P.add('metal', G.box(0.2, 0.22, 0.28, 0.03), { p: [Math.cos(a) * 0.44, 0.32, Math.sin(a) * 0.44], r: [0, -a + Math.PI / 2, 0], c: C.iron });
    P.add('hazard', G.cyl(0.53, 0.53, 0.08, 18, true), { p: [0, 0.14, 0], c: 0xffffff, uvMul: [6, 1] });
    P.build(base);
  }
  LEG_A.forEach((a, i) => {
    const lg = bone('leg' + i, base, [Math.cos(a) * 0.48, 0.34, Math.sin(a) * 0.48]);
    lg.rotation.order = 'YXZ';
    lg.rotation.y = Math.atan2(Math.cos(a), Math.sin(a));
    const P = new Parts(0.8);
    P.add('metal', G.cyl(0.08, 0.08, 0.24, 10), { r: [0, 0, Math.PI / 2], c: C.bare });
    P.add('metal', G.box(0.14, 0.14, 0.62, 0.03), { p: [0, -0.14, 0.3], r: [0.45, 0, 0], c: C.iron });
    P.add('metal', G.box(0.06, 0.2, 0.5, 0.02), { p: [0, -0.05, 0.28], r: [0.45, 0, 0], c: C.stoneDk });
    P.add('metal', G.cyl(0.16, 0.2, 0.08, 12), { p: [0, -0.3, 0.58], c: C.ironDk });
    P.add('metal', G.cone(0.05, 0.12, 6), { p: [0, -0.39, 0.58], r: [Math.PI, 0, 0], c: C.bare });
    P.build(lg);
  });
  const ob = bone('ob', root, [0, OB_Y, 0]);
  {
    const P = new Parts(0.6);
    P.add('paint', G.taper(0.36, 0.62, 1.8, 0.36, 0.62), { p: [0, 0.95, 0], c: C.stoneLt, flat: true });
    P.add('paint', G.taper(0.66, 0.7, 0.18, 0.66, 0.7), { p: [0, 0.09, 0], c: C.iron, flat: true });
    for (const y of [0.55, 1.15, 1.7]) { const w = lerp(0.6, 0.38, y / 1.8) + 0.05; P.add('paint', G.taper(w, w, 0.07, w, w), { p: [0, y, 0], c: C.ironDk, flat: true }); }
    P.add('paint', G.cyl(0.18, 0.25, 0.22, 12), { p: [0, 1.95, 0], c: C.ironDk });
    for (let i = 0; i < 3; i++) {
      const a = (i / 3) * TAU;
      P.add('paint', G.box(0.06, 0.38, 0.06, 0.015), { p: [Math.cos(a) * 0.2, 2.18, Math.sin(a) * 0.2], r: [Math.sin(a) * 0.35, 0, -Math.cos(a) * 0.35], c: C.brass });
    }
    P.build(ob);
    const E = new Parts(1);
    for (const s of [1, -1]) {
      E.add('g_blue', G.box(0.05, 1.45, 0.02, 0.005), { p: [0, 0.98, s * 0.252], r: [-s * 0.072, 0, 0] });
      E.add('g_blue', G.box(0.02, 1.45, 0.05, 0.005), { p: [s * 0.252, 0.98, 0], r: [0, 0, s * 0.072] });
    }
    E.add('g_blue', G.torus(0.21, 0.02, 5, 16), { p: [0, 2.07, 0], r: [Math.PI / 2, 0, 0] });
    E.build(ob);
  }
  const cr = bone('crystal', root, [0, CRY_Y, 0]);
  {
    const E = new Parts(1);
    E.add('g_blue', G.sphere(0.24, 6, 2), { s: [1, 1.9, 1], flat: true });
    E.add('g_blue', G.sphere(0.12, 5, 2), { p: [0.14, -0.25, 0.06], s: [1, 1.8, 1], r: [0, 0, 0.5], flat: true });
    E.add('g_blue', G.sphere(0.1, 5, 2), { p: [-0.12, -0.22, -0.08], s: [1, 1.7, 1], r: [0.3, 0, -0.5], flat: true });
    E.build(cr);
  }
  for (const [n, r] of [['ring0', 0.46], ['ring1', 0.62]]) {
    const rg = bone(n, root, [0, CRY_Y, 0]);
    const P = new Parts(1);
    P.add('metal', G.torus(r, 0.035, 6, 32), { c: n === 'ring0' ? C.brass : C.iron });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; P.add('metal', G.box(0.1, 0.1, 0.1, 0.02), { p: [Math.cos(a) * r, Math.sin(a) * r, 0], c: C.ironDk }); }
    P.build(rg);
  }
  return root;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class PylonRig extends HeavyRig {
  constructor() {
    super('citadel_pylon', buildPylon);
    const B = this.B;
    this.hitboxes = [
      hb(B.crystal, 0, 0, 0, 0.42, 'core'),
      hb(B.ob, 0, 0.6, 0, 0.42, 'body'), hb(B.ob, 0, 1.4, 0, 0.32, 'body'),
      hb(B.base, 0, 0.3, 0, 0.55, 'body'),
    ];
    this.muzzles = [B.crystal];
    this.eyes = B.crystal;
    this.flashM = makeFlash(0x60b0ff, 0.5, 4); B.crystal.add(this.flashM);
    this.deathDuration = 2.8;
    this.spinA = 0; this.spinB = 0;
  }

  animate(dt, a) {
    const B = this.B, t = this.time;
    // unfold during the first ~1.1 s after spawn
    const u = clamp(t / 1.1, 0, 1);
    const legK = easeOut(clamp(u / 0.55, 0, 1));
    const obK = smooth((u - 0.25) / 0.55);
    const ringK = easeOut((u - 0.55) / 0.45);
    for (let i = 0; i < 3; i++) B['leg' + i].rotation.x = lerp(-2.3, 0, legK) + (legK >= 1 ? 0 : 0) + Math.sin(Math.min(1, legK) * Math.PI) * 0.12;
    B.ob.scale.set(1, lerp(0.35, 1, obK), 1);
    B.ob.position.y = OB_Y;
    const cy = lerp(OB_Y + 0.9, CRY_Y, obK) + Math.sin(t * 1.8) * 0.04 * ringK;
    B.crystal.position.y = cy;
    B.crystal.rotation.y += dt * 1.2;
    B.crystal.scale.setScalar(lerp(0.2, 1, ringK) * (1 + 0.04 * Math.sin(t * 6)));
    this.spinA += dt * (1.6 + (1 - ringK) * 6); this.spinB -= dt * (1.1 + (1 - ringK) * 4);
    for (const [n, s, rot] of [['ring0', 1, this.spinA], ['ring1', 1, this.spinB]]) {
      const rg = B[n];
      rg.position.y = cy;
      rg.scale.setScalar(Math.max(0.05, ringK) * s);
      if (n === 'ring0') rg.rotation.set(Math.PI / 2 + Math.sin(t * 0.7) * 0.4, rot, 0);
      else rg.rotation.set(rot, 0.6, Math.sin(t * 0.5) * 0.3);
    }
    const fl = this.flinchAmt();
    B.ob.rotation.z = fl * 0.04 * this.flinchDir.x; B.ob.rotation.x = -fl * 0.04 * this.flinchDir.z;
    // pulse: a slow beat with a sharp double-thump
    const beat = Math.pow(0.5 + 0.5 * Math.sin(t * 3.2), 6);
    const ign = u < 0.6 ? (Math.random() < u ? 0.3 : 0.05) : 1;
    this.inst.setGlow(ign * (0.8 + beat * 0.9 + fl * 1.2), 'g_blue');
    this.flashM.visible = u >= 0.55 && u < 0.72;
    if (this.flashM.visible) this.flashM.scale.setScalar(1 + (u - 0.55) * 8);
  }

  onDie() {
    this.sparks = this.fx('spark', 80);
    this.embers = this.fx('ember', 50);
    this.smoke = this.fx('smoke', 20);
    const B = this.B;
    emitAt(this, this.sparks, B.crystal, 60, { spread: 4, up: 3, life: 0.9, color: [0.4, 0.7, 1] });
    emitAt(this, this.embers, B.crystal, 30, { spread: 2.5, up: 2.5, life: 1.0, color: [0.35, 0.65, 1] });
    this.onStep?.(3, false);
    this.flashM.visible = true; this.flashT = 0;
    this.fallS = this._impulse.x >= 0 ? 1 : -1;
  }

  deathUpdate(dt, t) {
    const B = this.B;
    this.flashT += dt;
    this.flashM.visible = this.flashT < 0.15;
    if (this.flashM.visible) this.flashM.scale.setScalar(1.5 + this.flashT * 12);
    B.crystal.visible = t < 0.06;
    if (t > 0.05 && !this.ringsGone) {
      this.ringsGone = true;
      this.wreck.add(B.ring0, _v.set(1.5, 2.5, 0.6), _w.set(3, 1, 2), 0.05, { bounce: 0.35 });
      this.wreck.add(B.ring1, _v.set(-1.2, 2, -0.8), _w.set(1, 3, 2), 0.05, { bounce: 0.35 });
    }
    this.inst.setGlow(t < 0.4 ? (Math.random() < 0.5 ? 0.1 : 2) : Math.max(0, 0.6 - t * 0.3), 'g_blue');
    // obelisk topples about its base edge, then sinks
    const k = easeIn(clamp((t - 0.35) / 0.9, 0, 1));
    B.ob.rotation.z = -this.fallS * k * 1.35;
    B.ob.position.x = this.fallS * k * 0.3;
    B.ob.position.y = OB_Y - k * 0.25 - (t > 2.0 ? (t - 2.0) * 1.2 : 0);
    if (k >= 1 && !this.thud) { this.thud = true; this.onStep?.(4, false); emitAt(this, this.smoke, B.ob, 8, { spread: 1, up: 0.5, life: 1.4, color: [0.4, 0.37, 0.33], jitter: 0.6 }, 0, 1.2, 0); }
    for (let i = 0; i < 3; i++) B['leg' + i].rotation.x = damp(B['leg' + i].rotation.x, 0.25, 3, dt);
    if (t > 0.3 && t < 1.6 && Math.random() < dt * 14) emitAt(this, this.sparks, B.ob, 2, { spread: 1.2, up: 1.5, life: 0.6, color: [0.5, 0.75, 1] }, 0, 2.0, 0);
    this.inst.setScorch(clamp(t * 0.4, 0, 0.5));
    if (t > 2.0) { B.base.position.y = -(t - 2.0) * 1.2; for (const it of this.wreck.items) it.obj.position.y -= dt * 1.2; }
    if (t > this.deathDuration) this.deathDone = true;
  }
}
