// Carriers family, deployers: minelayer ("Sower"), outpost (walking factory), nest ("Sentry Nest").
import * as THREE from 'three';
import { G, Parts, bone, hb, Gait, clamp, lerp, smooth, damp, easeIn, easeOut, fract, noise1, bump, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { buildLegs, Legs, walkLegs, flick, emitAt, qaSummon } from './carriers_kit.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

// ======================================================================= MINELAYER "Sower"
// Low, wide twin-tread crawler in mustard ochre + rust brown: dozer plough in front, a mine hopper with live
// (blinking) mines on its back, a rear chute with a flap that drops a mine on summon(), and a little periscope
// sensor head. Treads: cleat rows on their own bones slide by fract(distance / pitch) so they track the ground.
const CM = { ochre: 0xc49a2c, ochreDk: 0x9a7420, brown: 0x5e3c22, dark: 0x26231f, steel: 0x50555a, bare: 0x9aa0a4, tread: 0x2c2a28 };
const M_TX = 0.62, M_TL = 1.5, M_TH = 0.42, M_PITCH = 0.15;
function buildMinelayer() {
  const root = new THREE.Group();
  const body = bone('body', root, [0, 0, 0]);
  {
    const P = new Parts(1);
    // treads: belt + drums + side skirts with road wheel hubs
    for (const s of [1, -1]) {
      P.add('metal', G.box(0.3, M_TH - 0.04, M_TL - 0.3, 0.06), { p: [s * M_TX, M_TH / 2, 0], c: CM.tread });
      for (const z of [M_TL / 2 - 0.2, -M_TL / 2 + 0.2]) P.add('metal', G.cyl(0.2, 0.2, 0.3, 16), { p: [s * M_TX, 0.21, z], r: [0, 0, Math.PI / 2], c: CM.tread });
      for (const z of [M_TL / 2 - 0.2, -M_TL / 2 + 0.2]) P.add('metal', G.cyl(0.13, 0.13, 0.32, 8), { p: [s * M_TX, 0.21, z], r: [0, 0, Math.PI / 2], c: CM.steel });
      P.add('paint', G.box(0.04, 0.2, M_TL - 0.1, 0.02), { p: [s * (M_TX + 0.17), 0.36, 0], c: CM.ochreDk });
      for (const z of [-0.36, -0.12, 0.12, 0.36]) P.add('metal', G.cyl(0.07, 0.07, 0.04, 10), { p: [s * (M_TX + 0.16), 0.14, z], r: [0, 0, Math.PI / 2], c: CM.steel });
      P.add('paint', G.box(0.36, 0.05, M_TL - 0.05, 0.02), { p: [s * M_TX, M_TH + 0.04, 0], c: CM.ochre });
    }
    // hull: sloped wedge (side profile z,y) extruded across x
    const prof = [[-0.78, 0.22], [0.55, 0.22], [0.82, 0.38], [0.6, 0.68], [-0.7, 0.7], [-0.82, 0.55]];
    P.add('paint', G.extrude(prof, 0.96, 0.05, 2), { r: [0, -Math.PI / 2, 0], c: CM.ochre });
    P.add('paint', G.box(0.98, 0.06, 1.1, 0.02), { p: [0, 0.71, -0.08], c: CM.brown });
    // hopper: flared bin with a mine stack inside
    P.add('paint', G.taper(0.86, 0.62, 0.46, 0.84, 0.6), { p: [0, 0.96, -0.25], c: CM.brown, flat: true });
    P.add('metal', G.box(0.72, 0.04, 0.7, 0.01), { p: [0, 1.12, -0.25], c: CM.dark });
    for (const [x, z] of [[-0.2, -0.05], [0.2, -0.05], [-0.2, -0.45], [0.2, -0.45], [0, -0.25]]) {
      P.add('metal', G.cyl(0.15, 0.17, 0.08, 14), { p: [x, 1.17, z], c: CM.steel });
      P.add('metal', G.cyl(0.08, 0.08, 0.03, 10), { p: [x, 1.22, z], c: CM.dark });
    }
    for (const x of [-0.43, 0.43]) P.add('metal', G.box(0.04, 0.04, 0.88, 0.01), { p: [x, 1.2, -0.25], c: CM.steel });
    P.add('hazard', G.box(0.88, 0.08, 0.02, 0.005), { p: [0, 1.1, 0.172], c: 0xffffff, uvMul: [5, 1] });
    P.add('hazard', G.box(0.88, 0.08, 0.02, 0.005), { p: [0, 1.1, -0.672], c: 0xffffff, uvMul: [5, 1] });
    // rear chute
    P.add('metal', G.box(0.3, 0.22, 0.5, 0.04), { p: [0, 0.6, -0.86], r: [-0.55, 0, 0], c: CM.dark });
    P.add('paint', G.box(0.36, 0.06, 0.52, 0.02), { p: [0, 0.73, -0.82], r: [-0.55, 0, 0], c: CM.ochreDk });
    // front sensor turret ring + exhausts
    P.add('metal', G.cyl(0.16, 0.18, 0.08, 14), { p: [0, 0.72, 0.38], c: CM.dark });
    P.pair('metal', () => G.cyl(0.04, 0.05, 0.3, 8), { p: [0.4, 0.82, -0.72], r: [-0.25, 0, 0], c: CM.steel });
    P.decal(9, 0.26, 0.26, { p: [0.482, 0.45, 0.0], r: [0, Math.PI / 2, 0] });
    P.decal(3, 0.24, 0.24, { p: [-0.482, 0.45, 0.0], r: [0, -Math.PI / 2, 0] });
    P.build(body);
    const E = new Parts(1);
    for (const [x, z] of [[-0.2, -0.05], [0.2, -0.05], [-0.2, -0.45], [0.2, -0.45], [0, -0.25]]) E.add('g_red', G.sphere(0.035, 8, 6), { p: [x, 1.245, z] });
    E.build(body);
  }
  // sensor periscope
  const head = bone('head', body, [0, 0.76, 0.38]);
  {
    const P = new Parts(2);
    P.add('metal', G.cyl(0.05, 0.06, 0.32, 10), { p: [0, 0.16, 0], c: CM.dark });
    P.add('metal', G.box(0.22, 0.14, 0.22, 0.04), { p: [0, 0.36, 0.02], c: CM.steel });
    P.add('metal', G.box(0.18, 0.06, 0.04, 0.01), { p: [0, 0.37, 0.14], c: CM.dark });
    P.add('metal', G.cyl(0.008, 0.008, 0.12, 4), { p: [0.07, 0.47, -0.05], c: CM.bare });
    P.build(head);
    const E = new Parts(1); E.add('g_red', G.box(0.14, 0.035, 0.02, 0.005), { p: [0, 0.37, 0.165] }); E.build(head);
  }
  bone('eye', head, [0, 0.37, 0.18]);
  // dozer plough (hinged low at the front)
  const pl = bone('plough', body, [0, 0.36, 0.78]);
  {
    const P = new Parts(1);
    P.add('paint', G.extrude([[-0.08, -0.25], [0.12, -0.27], [0.18, 0.0], [0.12, 0.22], [0.02, 0.24], [0.05, 0.0]], 1.56, 0.03), { p: [0, 0, 0.15], r: [0, -Math.PI / 2, 0], c: CM.ochre });
    P.pair('paint', () => G.box(0.06, 0.14, 0.3, 0.02), { p: [0.45, 0, 0.0], c: CM.brown });
    P.add('hazard', G.box(1.5, 0.06, 0.03, 0.01), { p: [0, -0.22, 0.31], r: [0.25, 0, 0], c: 0xffffff, uvMul: [8, 1] });
    for (let k = 0; k < 5; k++) P.add('paint', G.cone(0.04, 0.1, 5), { p: [-0.6 + k * 0.3, -0.29, 0.29], r: [Math.PI, 0, 0], c: CM.dark });
    P.build(pl);
  }
  // chute flap + the mine being dropped
  const flap = bone('flap', body, [0, 0.55, -1.08]);
  { const P = new Parts(2); P.add('metal', G.box(0.3, 0.22, 0.03, 0.01), { p: [0, -0.11, 0], c: CM.steel }); P.build(flap); }
  const drop = bone('drop', body, [0, 0.62, -0.88]);
  {
    const P = new Parts(2);
    P.add('metal', G.cyl(0.15, 0.17, 0.08, 14), { c: CM.steel });
    P.add('metal', G.cyl(0.08, 0.08, 0.03, 10), { p: [0, 0.05, 0], c: CM.dark });
    P.build(drop);
    const E = new Parts(1); E.add('g_red', G.sphere(0.035, 8, 6), { p: [0, 0.075, 0] }); E.build(drop);
  }
  // tread cleats (top run moves forward, bottom run backward relative to the hull)
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) for (const [row, y] of [['T', M_TH + 0.005], ['B', 0.015]]) {
    const b = bone('cl' + row + n, body, [s * M_TX, y, 0]);
    const P = new Parts(2);
    const len = M_TL - 0.42;
    for (let z = -len / 2; z <= len / 2 + 1e-6; z += M_PITCH) P.add('metal', G.box(0.32, 0.035, 0.07, 0.01), { p: [0, 0, z], c: CM.tread });
    P.build(b);
  }
  return root;
}

export class MinelayerRig extends HeavyRig {
  constructor() {
    super('minelayer', buildMinelayer);
    const B = this.B;
    this.hitboxes = [
      hb(B.body, 0, 0.5, 0.2, 0.55, 'body'), hb(B.body, 0, 0.5, -0.45, 0.55, 'body'),
      hb(B.body, 0.22, 1.02, -0.25, 0.38, 'body'), hb(B.body, -0.22, 1.02, -0.25, 0.38, 'body'),
      ...[1, -1].flatMap((s) => [0.55, 0.18, -0.2, -0.58].map((z) => hb(B.body, s * 0.62, 0.24, z, 0.3, 'limb'))),
      hb(B.body, 0, 0.55, -0.9, 0.22, 'body'),
      hb(B.head, 0, 0.36, 0.02, 0.16, 'head'),
      hb(B.plough, 0.45, 0, 0.12, 0.3, 'limb'), hb(B.plough, -0.45, 0, 0.12, 0.3, 'limb'), hb(B.plough, 0, 0, 0.12, 0.3, 'limb'),
    ];
    this.muzzles = [bone('mz', B.plough, [0, 0, 0.35])];
    this.eyes = B.eye;
    this.dist = 0; this.look = 0; this.atkT = -1; this.sumT = -1; this.flapO = 0;
    this.deathDuration = 3.8;
  }
  onAttack() { this.atkT = 0; }
  summon() { this.sumT = 0; }
  animate(dt, a) {
    const B = this.B, t = this.time;
    qaSummon(this, dt);
    const stun = a.stunned ? 1 : 0, fl = this.flinchAmt();
    const sp = a.moving ? a.speed || 0 : 0;
    this.dist += sp * dt;
    const off = fract(this.dist / M_PITCH) * M_PITCH;
    B.clTL.position.z = B.clTR.position.z = off - M_PITCH / 2;
    B.clBL.position.z = B.clBR.position.z = -off + M_PITCH / 2;
    const wind = a.state === 'windup' ? smooth(this.windP) : 0;
    let slam = 0;
    if (this.atkT >= 0) { this.atkT += dt; const u = this.atkT; slam = u < 0.08 ? easeIn(u / 0.08) : Math.max(0, 1 - (u - 0.08) / 0.5); if (u > 0.6) this.atkT = -1; }
    // engine rumble + tread chatter
    const rum = 0.006 * Math.sin(t * 47) + (sp > 0.2 ? 0.01 * noise1(t * 14) : 0);
    B.body.position.set(stun ? noise1(t * 20) * 0.02 : 0, rum + slam * -0.03, slam * 0.08 - wind * 0.04);
    B.body.rotation.set(-wind * 0.06 + slam * 0.08 + fl * 0.06 * this.flinchDir.z + Math.min(sp, 3) * 0.01, 0, (stun ? noise1(t * 17) * 0.04 : 0) - fl * 0.05 * this.flinchDir.x + noise1(t * 3) * 0.006 * sp);
    B.plough.rotation.x = -wind * 0.7 + slam * 0.35 + Math.sin(t * 1.3) * 0.02;
    B.plough.position.y = 0.36 + wind * 0.12 - slam * 0.04;
    this.look = damp(this.look, clamp(a.aimYaw || 0, -1.4, 1.4) + (a.state === 'idle' || a.state === 'walk' ? Math.sin(t * 0.9) * 0.7 : 0), 5, dt);
    B.head.rotation.y = this.look + (stun ? noise1(t * 9) * 0.6 : 0);
    B.head.position.y = 0.76 + wind * 0.04;
    // summon: flap opens, mine slides down the chute and drops behind
    let open = 0;
    B.drop.visible = false;
    if (this.sumT >= 0) {
      this.sumT += dt;
      const s = this.sumT;
      open = s < 1.0 ? 1 : 0;
      if (s > 0.2 && s < 0.45) { const u = (s - 0.2) / 0.25; B.drop.visible = true; B.drop.position.set(0, lerp(0.62, 0.42, u), lerp(-0.88, -1.12, u)); B.drop.rotation.x = -0.55; }
      else if (s >= 0.45 && s < 1.1) { const u = s - 0.45; B.drop.visible = true; B.drop.position.set(0, Math.max(0.05, 0.42 - 4.9 * u * u - 0.4 * u), -1.12 - u * 0.5); B.drop.rotation.x = damp(B.drop.rotation.x, 0, 10, dt); }
      if (s > 1.6) this.sumT = -1;
    }
    this.flapO = damp(this.flapO, open, open ? 12 : 4, dt);
    B.flap.rotation.x = this.flapO * 1.2;
    const blink = (t * 1.5) % 1 < 0.2 ? 1.6 : 0.35;
    this.inst.setGlow(flick(stun, blink + (this.sumT >= 0 ? 1 : 0)), 'g_red');
  }
  onDie() {
    this.setupFall(0.7, _v.set(this._impulse.x >= 0 ? 1 : -1, 0, 0));
    this.smoke = this.fx('smoke', 26); this.embers = this.fx('ember', 70); this.fire = this.fx('fire', 16);
    this.popped = false;
  }
  deathUpdate(dt, t) {
    const B = this.B;
    // hopper cooks off: mines pop, the hull rolls onto one tread
    if (!this.popped && t > 0.25) {
      this.popped = true;
      this.onStep?.(3, true);
      emitAt(this, B.body, this.fire, 10, { spread: 1.5, up: 2.5, life: 0.7, color: [1, 0.5, 0.15], jitter: 0.5 }, 0, 1.1, -0.25);
      emitAt(this, B.body, this.embers, 60, { spread: 4, up: 5, life: 1 }, 0, 1.1, -0.25);
      emitAt(this, B.body, this.smoke, 10, { spread: 1, up: 1.5, life: 2.4, color: [0.22, 0.2, 0.18], jitter: 0.6 }, 0, 1, -0.25);
      const fd = this._impulse;
      this.wreck.add(B.head, _v.set(fd.x * 2 + 0.5, 4, fd.z * 2 + 0.5), _w.set(5, 3, 2), 0.12);
      this.wreck.add(B.plough, _v.set(fd.x, 2, 2.5), _w.set(4, 1, 2), 0.2);
      this.wreck.add(B.flap, _v.set(-1, 2.5, -2.5), _w.set(6, 2, 1), 0.05);
    }
    const ang = t < 0.3 ? 0 : t < 0.9 ? easeIn((t - 0.3) / 0.6) * 0.42 : 0.42 + Math.sin(Math.min(1, (t - 0.9) / 0.3) * Math.PI) * 0.04;
    this.topple(this._fallAxis, ang, this._pivot, t > 2.6 ? (t - 2.6) * 0.8 : 0);
    if (t > 0.3 && t < 2.8 && Math.random() < dt * 10) emitAt(this, B.body, this.smoke, 1, { spread: 0.3, up: 1.3, life: 1.8, color: [0.18, 0.17, 0.16], jitter: 0.4 }, 0, 1.0, -0.25);
    if (t > 0.3 && t < 1.8 && Math.random() < dt * 8) emitAt(this, B.body, this.fire, 1, { spread: 0.3, up: 1.2, life: 0.5, color: [1, 0.5, 0.15], jitter: 0.4 }, 0, 1.0, -0.25);
    this.inst.setGlow(t < 0.25 ? 3 : 0, 'g_red');
    this.inst.setScorch(clamp(t * 0.5, 0, 0.6));
    if (t > 2.6) for (const it of this.wreck.items) it.obj.position.y -= dt * 0.8;
    if (t > this.deathDuration) this.deathDone = true;
  }
}

// ======================================================================= OUTPOST (walking factory)
// Rust-brown and steel four-legged factory block with a chimney, a red visor cab and a slewing crane that
// carries a folded Sentry Nest crate (red/orange, like the nest) on its back. summon(): crane lifts the crate,
// swings it to the side and lowers it to the ground, then folds back while a new crate is fabricated.
const CO = { rust: 0xa45a2e, rustDk: 0x6e3c1e, steel: 0x58606a, dark: 0x25282c, bare: 0x9aa0a6, nestRed: 0xb8381a, nestDk: 0x2c2a2a };
const O_BY = 1.12;
const O_LEGS = [
  { hip: [0.6, -0.32, 0.55], knee: true }, { hip: [-0.6, -0.32, 0.55], knee: true },
  { hip: [0.6, -0.32, -0.55], knee: false }, { hip: [-0.6, -0.32, -0.55], knee: false },
].map((d) => ({ ...d, planar: true, L0: 0, L1: 0.55, L2: 0.6 }));
const O_REST = [[0.72, 0.72], [-0.72, 0.72], [0.72, -0.72], [-0.72, -0.72]];
const O_BOOM = 1.1, O_CRANE = [0.0, 0.6, 0.45]; // crate top sits just under the folded boom tip

function outpostThigh(P, d) {
  const L = d.L1;
  P.add('paint', G.box(0.26, 0.26, 0.26, 0.06), { c: CO.rustDk });
  P.add('paint', G.taper(0.2, 0.26, L, 0.22, 0.28), { p: [0, -L / 2, 0], c: CO.rust, flat: true });
  P.add('paint', G.cyl(0.11, 0.11, 0.28, 12), { p: [0, -L, 0], r: [0, 0, Math.PI / 2], c: CO.dark });
}
function outpostShin(P, d) {
  const L = d.L2;
  P.add('metal', G.box(0.14, L - 0.12, 0.16, 0.04), { p: [0, -L / 2 + 0.04, 0], c: CO.steel });
  P.add('metal', G.cyl(0.035, 0.035, L * 0.7, 6), { p: [0, -L / 2, -0.1], c: CO.bare });
  P.add('metal', G.box(0.3, 0.08, 0.36, 0.03), { p: [0, -L + 0.04, 0.03], c: CO.dark });
}

function buildOutpost() {
  const root = new THREE.Group();
  const body = bone('body', root, [0, O_BY, 0]);
  {
    const P = new Parts(0.8);
    // factory block: hull with a cradle well at the back for the crate
    P.add('paint', G.box(1.36, 0.62, 0.9, 0.06), { p: [0, 0.0, 0.3], c: CO.rust });
    P.add('paint', G.box(1.36, 0.36, 0.78, 0.06), { p: [0, -0.13, -0.5], c: CO.rust });
    P.pair('paint', () => G.box(0.22, 0.62, 0.78, 0.05), { p: [0.57, 0.0, -0.5], c: CO.rustDk });
    P.add('metal', G.box(1.1, 0.2, 1.6, 0.05), { p: [0, -0.38, -0.1], c: CO.dark });
    // cab with visor at the front
    P.add('paint', G.box(0.8, 0.36, 0.3, 0.06), { p: [0, 0.06, 0.8], r: [-0.15, 0, 0], c: CO.rustDk });
    P.add('metal', G.box(0.66, 0.1, 0.08, 0.02), { p: [0, 0.1, 0.96], r: [-0.15, 0, 0], c: CO.dark });
    // chimney + vents
    P.add('metal', G.cyl(0.11, 0.13, 0.85, 12), { p: [-0.48, 0.62, 0.42], c: CO.dark });
    P.add('metal', G.cyl(0.15, 0.15, 0.06, 12), { p: [-0.48, 1.06, 0.42], c: CO.steel });
    for (let k = 0; k < 4; k++) P.pair('metal', () => G.box(0.02, 0.04, 0.5, 0.005), { p: [0.69, 0.12 - k * 0.08, 0.3], c: CO.dark });
    // crane slew ring + hazard deck edges
    P.add('metal', G.cyl(0.2, 0.22, 0.3, 16), { p: [O_CRANE[0], 0.45, O_CRANE[2]], c: CO.steel });
    // crate cradle on the rear deck + feed pipes along the flanks
    P.add('metal', G.box(0.76, 0.1, 0.76, 0.03), { p: [0, 0.12, -0.62], c: CO.dark });
    P.pair('dark', () => G.hose([[0.69, -0.2, 0.7], [0.72, -0.05, 0.2], [0.7, 0.1, -0.4], [0.6, 0.2, -0.9]], 0.04, 10), { c: CO.dark });
    P.add('hazard', G.box(1.38, 0.06, 0.06, 0.01), { p: [0, 0.3, -0.12], c: 0xffffff, uvMul: [6, 1] });
    P.add('hazard', G.box(1.38, 0.08, 0.04, 0.01), { p: [0, -0.2, -0.9], c: 0xffffff, uvMul: [6, 1] });
    P.decal(4, 0.4, 0.4, { p: [0.685, 0.02, 0.32], r: [0, Math.PI / 2, 0] });
    P.decal(11, 0.36, 0.36, { p: [-0.685, 0.02, 0.32], r: [0, -Math.PI / 2, 0] });
    P.build(body);
    const E = new Parts(1);
    E.add('g_red', G.box(0.6, 0.05, 0.02, 0.01), { p: [0, 0.1, 1.005], r: [-0.15, 0, 0] });
    E.pair('g_red', () => G.sphere(0.04, 8, 6), { p: [0.3, 0.2, 0.98] });
    E.build(body);
    const A = new Parts(1);
    A.add('g_amber', G.cyl(0.09, 0.09, 0.02, 10), { p: [-0.48, 1.09, 0.42] });
    A.pair('g_amber', () => G.box(0.02, 0.24, 0.42, 0.005), { p: [0.685, 0.0, 0.3] });
    A.build(body);
  }
  bone('eye', body, [0, 0.1, 1.02]);
  buildLegs(body, O_LEGS, outpostThigh, outpostShin);
  // crane: slew (yaw) -> boom (pitch, along +Z) -> tip (keeps the hoist vertical) -> hook -> crate
  const crane = bone('crane', body, O_CRANE);
  { const P = new Parts(1); P.add('metal', G.box(0.26, 0.18, 0.26, 0.05), { p: [0, 0.06, 0], c: CO.steel }); P.pair('metal', () => G.box(0.04, 0.2, 0.16, 0.01), { p: [0.1, 0.16, 0], c: CO.dark }); P.build(crane); }
  const boom = bone('boom', crane, [0, 0.18, 0]);
  {
    const P = new Parts(1);
    P.add('paint', G.box(0.14, 0.12, O_BOOM, 0.03), { p: [0, 0, O_BOOM / 2], c: CO.rust });
    P.add('hazard', G.box(0.145, 0.03, O_BOOM * 0.8, 0.005), { p: [0, 0.06, O_BOOM / 2], c: 0xffffff, uvMul: [1, 6] });
    P.add('paint', G.cyl(0.07, 0.07, 0.18, 10), { r: [0, 0, Math.PI / 2], c: CO.dark });
    P.add('paint', G.cyl(0.06, 0.06, 0.18, 10), { p: [0, 0, O_BOOM], r: [0, 0, Math.PI / 2], c: CO.dark });
    P.build(boom);
  }
  const tip = bone('tip', boom, [0, -0.04, O_BOOM]);
  { const P = new Parts(1); P.add('metal', G.cyl(0.012, 0.012, 1, 4), { p: [0, -0.5, 0], c: CO.bare }); P.build(bone('cable', tip, [0, 0, 0])); }
  const hook = bone('hook', tip, [0, -0.12, 0]);
  const crate = bone('crate', hook, [0, -0.04, 0]);
  {
    const P = new Parts(1.2);
    P.add('metal', G.box(0.12, 0.08, 0.12, 0.02), { p: [0, 0.03, 0], c: CO.dark });
    P.add('paint', G.box(0.6, 0.42, 0.6, 0.05), { p: [0, -0.24, 0], c: CO.nestRed });
    for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) P.add('paint', G.box(0.08, 0.44, 0.08, 0.02), { p: [x * 0.28, -0.24, z * 0.28], c: CO.nestDk });
    P.add('paint', G.box(0.62, 0.06, 0.62, 0.02), { p: [0, -0.02, 0], c: CO.nestDk });
    // folded gun barrels along the lid + hazard band
    P.pair('paint', () => G.cyl(0.035, 0.035, 0.5, 8), { p: [0.08, 0.03, 0], r: [Math.PI / 2, 0, 0], c: CO.nestDk });
    P.add('paint', G.box(0.62, 0.06, 0.62, 0.01), { p: [0, -0.36, 0], c: 0xd0a020 });
    P.build(crate);
  }
  return root;
}

const _o = new THREE.Vector3();
export class OutpostRig extends HeavyRig {
  constructor() {
    super('outpost', buildOutpost);
    const B = this.B;
    this.legs = new Legs(B, B.body, O_LEGS);
    this.gait = new Gait({ stride: 0.9, strideK: 0.3, maxStride: 1.5, duty: 0.6, lift: 0.22, offsets: [0, 0.5, 0.5, 0] });
    this.hitboxes = [
      hb(B.body, 0.35, 0.0, 0.4, 0.45, 'body'), hb(B.body, -0.35, 0.0, 0.4, 0.45, 'body'),
      hb(B.body, 0.35, -0.1, -0.45, 0.45, 'body'), hb(B.body, -0.35, -0.1, -0.45, 0.45, 'body'),
      hb(B.body, 0, 0.08, 0.86, 0.26, 'head'),
      hb(B.body, 0.36, 0.04, 0.82, 0.22, 'body'), hb(B.body, -0.36, 0.04, 0.82, 0.22, 'body'),
      hb(B.body, 0, -0.36, 0.7, 0.3, 'body'), hb(B.body, 0, -0.36, -0.75, 0.3, 'body'),
      hb(B.body, -0.48, 0.65, 0.42, 0.2, 'limb'),
      hb(B.crate, 0, -0.22, 0, 0.36, 'body'),
      hb(B.boom, 0, 0, O_BOOM * 0.2, 0.15, 'limb'), hb(B.boom, 0, 0, O_BOOM * 0.55, 0.15, 'limb'), hb(B.boom, 0, 0, O_BOOM * 0.9, 0.15, 'limb'),
      hb(B.crane, 0, 0.06, 0, 0.22, 'limb'), hb(B.body, -0.48, 0.95, 0.42, 0.2, 'limb'),
      hb(B.crate, 0.2, -0.24, 0.2, 0.2, 'body'), hb(B.crate, -0.2, -0.24, -0.2, 0.2, 'body'), hb(B.crate, 0.2, -0.24, -0.2, 0.2, 'body'), hb(B.crate, -0.2, -0.24, 0.2, 0.2, 'body'),
    ];
    for (let i = 0; i < 4; i++) this.hitboxes.push(hb(B['fe' + i], 0, -0.05, 0, 0.2, 'limb'), hb(B['fe' + i], 0, -0.35, 0, 0.18, 'limb'), hb(B['ti' + i], 0, -0.22, 0, 0.15, 'limb'), hb(B['ti' + i], 0, -0.52, 0.03, 0.2, 'limb'));
    this.muzzles = [bone('mz', B.body, [0, -0.1, 1.05])];
    this.eyes = B.eye;
    this.sumT = -1; this.atkT = -1; this.slew = Math.PI; this.boomP = 0; this.cab = 0; this.fab = 1;
    this.deathDuration = 4;
    this._craneFolded();
    B.body.position.y = O_BY; this.legs.begin();
    for (let i = 0; i < 4; i++) this.legs.solve(i, O_REST[i][0], 0.03, O_REST[i][1]);
  }
  _craneFolded() {
    const B = this.B;
    B.crane.rotation.y = Math.PI; B.boom.rotation.x = 0.02; B.tip.rotation.x = -0.02;
    this._cable(0.12);
  }
  _cable(len) { const B = this.B; B.cable.scale.y = Math.max(0.01, len); B.hook.position.y = -len; }
  summon() { this.sumT = 0; }
  onAttack() { this.atkT = 0; }
  animate(dt, a) {
    const B = this.B, t = this.time;
    qaSummon(this, dt);
    const busy = this.sumT >= 0;
    const g = this.gait;
    g.update(dt, a.moving ? a.speed || 0 : 0);
    for (let i = 0; i < 4; i++) if (g.feet[i].landed) this.onStep?.(i, false);
    const w = g.w, ph = g.p * TAU;
    const stun = a.stunned ? 1 : 0, fl = this.flinchAmt();
    const wind = a.state === 'windup' ? smooth(this.windP) : 0;
    let ram = 0;
    if (this.atkT >= 0) { this.atkT += dt; const u = this.atkT; ram = u < 0.1 ? easeOut(u / 0.1) : Math.max(0, 1 - (u - 0.1) / 0.45); if (u > 0.6) this.atkT = -1; }
    // factory chug: rhythmic shudder from the press inside
    const chug = Math.max(0, Math.sin(t * 5.5)) ** 6 * 0.02;
    B.body.position.set(0.04 * w * Math.sin(ph) + (stun ? noise1(t * 20) * 0.03 : 0), O_BY + 0.04 * w * Math.cos(ph * 2) - chug - wind * 0.12 - ram * 0.05 - fl * 0.04, -wind * 0.12 + ram * 0.3);
    B.body.rotation.set(wind * -0.1 + ram * 0.22 + fl * 0.06 * this.flinchDir.z + (stun ? noise1(t * 14) * 0.05 : 0), 0.04 * w * Math.sin(ph), 0.04 * w * Math.sin(ph) - fl * 0.06 * this.flinchDir.x);
    this.legs.begin();
    for (let i = 0; i < 4; i++) {
      const f = g.feet[i], r = O_REST[i];
      this.legs.solve(i, r[0], 0.03 + f.y + (stun ? Math.max(0, noise1(t * 17 + i * 5)) * 0.06 : 0), r[1] + f.z + (i < 2 ? ram * 0.15 : 0));
    }
    // crane choreography (targets: slew yaw, boom pitch, cable length)
    let slew = Math.PI, pitch = 0.02, cable = 0.12, carry = true;
    if (busy) {
      this.sumT += dt;
      const s = this.sumT;
      const k1 = smooth(clamp(s / 0.7, 0, 1));            // lift
      const k2 = smooth(clamp((s - 0.6) / 1.0, 0, 1));    // swing out to the side
      const k3 = smooth(clamp((s - 1.6) / 0.9, 0, 1));    // lower to the ground
      const k4 = smooth(clamp((s - 3.0) / 1.2, 0, 1));    // swing back + fold
      pitch = lerp(lerp(0.02, -0.5, k1), 0.02, Math.max(k3, k4));
      slew = lerp(lerp(Math.PI, Math.PI / 2 + 0.25, k2), Math.PI, k4);
      // cable pays out until the crate touches down (computed from the tip's height above the ground)
      this.root.updateMatrixWorld(true);
      const tipY = this.localPos(B.tip, _o).y;
      const ground = tipY - 0.5;
      cable = lerp(0.12, Math.max(0.12, ground), k3 * (1 - k4)) + (s > 2.6 && s < 3.0 ? (s - 2.6) * 0.05 : 0);
      carry = s < 2.6;
      if (s > 2.6) cable = lerp(cable, 0.12, smooth(clamp((s - 2.6) / 0.5, 0, 1)));
      if (s > 2.55 && s - dt <= 2.55) this.onStep?.(2, false);
      if (s > 4.4) { this.sumT = -1; this.fab = 0; }
    }
    if (a.state === 'stunned') { slew += noise1(t * 6) * 0.3; }
    B.crane.rotation.y = slew; B.boom.rotation.x = pitch + Math.sin(t * 1.2) * 0.01 * (busy ? 0 : 1); B.tip.rotation.x = -(pitch);
    this._cable(cable);
    // the crate: hidden once set down (the real nest takes over), re-fabricated on the deck afterwards
    if (!busy) this.fab = Math.min(1, this.fab + dt * 0.5);
    const show = busy ? carry : this.fab > 0.02;
    B.crate.visible = show;
    B.crate.scale.setScalar(busy ? 1 : Math.max(0.01, easeOut(this.fab)));
    this.inst.setGlow(flick(stun, 1 + wind * 0.8), 'g_red');
    this.inst.setGlow(flick(stun, 0.7 + chug * 30 + (busy ? 0.6 : 0) + (this.fab < 1 ? 0.8 : 0)), 'g_amber');
  }
  onDie() {
    this.setupFall(0.8);
    this.smoke = this.fx('smoke', 30); this.embers = this.fx('ember', 60); this.fire = this.fx('fire', 14);
    this.popped = false;
  }
  deathUpdate(dt, t) {
    const B = this.B;
    const k = 1 - Math.exp(-dt * 5);
    B.body.position.y += (0.55 - B.body.position.y) * k * (t < 1.2 ? 1 : 0);
    this.legs.begin();
    for (let i = 0; i < 4; i++) { const r = O_REST[i]; this.legs.solve(i, r[0] * (1 + Math.min(1, t) * 0.3), 0.03, r[1] * (1 + Math.min(1, t) * 0.25)); }
    const T0 = 0.5, T1 = 1.3;
    const ang = t < T0 ? 0 : t < T1 ? easeIn((t - T0) / (T1 - T0)) * 0.55 : 0.55 + Math.sin(Math.min(1, (t - T1) / 0.3) * Math.PI) * 0.04;
    this.topple(this._fallAxis, ang, this._pivot, t > 3 ? (t - 3) * 1 : 0);
    if (!this.popped && t > T1) {
      this.popped = true; this.onStep?.(3, true);
      const fd = this._impulse;
      this.wreck.add(B.crane, _v.set(fd.x * 2 + 1.5, 4, fd.z * 2), _w.set(3, 2, 4), 0.25);
      this.wreck.add(B.crate, _v.set(-1.5, 3, -1.5), _w.set(2, 4, 3), 0.3);
      emitAt(this, B.body, this.embers, 50, { spread: 4, up: 4, life: 1 }, 0, 0.3, 0);
      emitAt(this, B.body, this.smoke, 12, { spread: 1.2, up: 1.5, life: 2.4, color: [0.22, 0.2, 0.19], jitter: 0.8 }, 0, 0.3, 0);
    }
    if (Math.random() < dt * 10) emitAt(this, B.body, this.smoke, 1, { spread: 0.3, up: 1.6, life: 2, color: [0.15, 0.14, 0.14], jitter: 0.2 }, -0.48, 1.1, 0.42);
    if (t > T1 && t < 3 && Math.random() < dt * 8) emitAt(this, B.body, this.fire, 1, { spread: 0.3, up: 1.2, life: 0.5, color: [1, 0.5, 0.15], jitter: 0.4 }, 0, 0.3, 0);
    this.inst.setGlow(t < 0.7 ? (Math.random() < 0.5 ? 0.1 : 1.5) : 0, 'g_red');
    this.inst.setGlow(Math.max(0, 1.4 - t * 0.5), 'g_amber');
    this.inst.setScorch(clamp((t - 0.6) * 0.5, 0, 0.55));
    if (t > 3) for (const it of this.wreck.items) it.obj.position.y -= dt * 1;
    if (t > this.deathDuration) this.deathDone = true;
  }
}

// ======================================================================= NEST "Sentry Nest"
// Hostile robot sentry gun: charcoal tripod, signal red-orange armoured gun pod with a 4-barrel rotary cluster,
// side ammo drum, red sensor slit + mast beacon. Unfolds when it spawns (legs splay, pod rises), scans when idle.
const CN = { red: 0xc23a18, redDk: 0x8a2410, char: 0x2c2c2e, steel: 0x50555c, bare: 0x9aa0a6, black: 0x151617 };
const N_HUB = 0.5;
function buildNest() {
  const root = new THREE.Group();
  const base = bone('base', root, [0, 0, 0]);
  {
    const P = new Parts(1.5);
    P.add('metal', G.cyl(0.13, 0.16, N_HUB + 0.1, 12), { p: [0, N_HUB / 2 + 0.1, 0], c: CN.char });
    P.add('paint', G.cyl(0.2, 0.2, 0.12, 12), { p: [0, N_HUB, 0], c: CN.redDk });
    P.add('metal', G.cyl(0.17, 0.2, 0.1, 14), { p: [0, N_HUB + 0.3, 0], c: CN.steel });
    P.add('hazard', G.cyl(0.205, 0.205, 0.05, 14, true), { p: [0, N_HUB + 0.02, 0], c: 0xffffff, uvMul: [4, 1] });
    P.add('metal', G.box(0.16, 0.1, 0.14, 0.03), { p: [0, N_HUB - 0.15, -0.16], c: CN.black });
    P.build(base);
  }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + Math.PI;
    const lg = bone('leg' + i, base, [Math.sin(a) * 0.14, N_HUB - 0.02, Math.cos(a) * 0.14]);
    lg.rotation.y = a;
    const P = new Parts(1.5);
    // leg along local +Z out and down to a foot pad at (0, -N_HUB, 0.55)
    P.add('metal', G.box(0.09, 0.08, 0.72, 0.02), { p: [0, -N_HUB / 2, 0.24], r: [Math.atan2(N_HUB, 0.5), 0, 0], c: CN.char });
    P.add('metal', G.cyl(0.06, 0.06, 0.12, 8), { r: [0, 0, Math.PI / 2], c: CN.steel });
    P.add('metal', G.cyl(0.1, 0.12, 0.05, 10), { p: [0, -N_HUB + 0.03, 0.52], c: CN.steel });
    P.add('metal', G.cone(0.04, 0.06, 6), { p: [0, -N_HUB - 0.0, 0.52], r: [Math.PI, 0, 0], c: CN.bare });
    P.build(lg);
  }
  const yaw = bone('yaw', base, [0, N_HUB + 0.36, 0]);
  {
    const P = new Parts(1.5);
    P.add('metal', G.cyl(0.18, 0.2, 0.08, 14), { c: CN.char });
    P.pair('paint', () => G.box(0.05, 0.28, 0.16, 0.02), { p: [0.24, 0.12, 0], c: CN.red });
    P.add('metal', G.box(0.5, 0.06, 0.16, 0.02), { p: [0, 0.03, 0], c: CN.char });
    P.build(yaw);
  }
  const pod = bone('pod', yaw, [0, 0.2, 0]);
  {
    const P = new Parts(1.5);
    // wedge core (charcoal) between two raked red-orange armour cheeks
    P.add('metal', G.extrude([[-0.26, -0.12], [0.2, -0.12], [0.3, -0.02], [0.2, 0.12], [-0.2, 0.15], [-0.3, 0.05]], 0.26, 0.03), { r: [0, -Math.PI / 2, 0], c: CN.char });
    P.pair('paint', () => G.extrude([[-0.3, -0.16], [0.16, -0.18], [0.36, 0.02], [0.12, 0.2], [-0.22, 0.17]], 0.07, 0.02), { p: [0.17, 0, 0], r: [0, -Math.PI / 2, 0], c: CN.red });
    P.pair('paint', () => G.box(0.02, 0.05, 0.36, 0.01), { p: [0.21, 0.08, 0.02], c: 0xe0a020 });
    // rear sensor fin + ammo drum
    P.add('paint', G.extrude([[-0.3, 0.1], [-0.1, 0.12], [-0.22, 0.32], [-0.34, 0.3]], 0.04, 0.01), { r: [0, -Math.PI / 2, 0], c: CN.red });
    P.add('metal', G.cyl(0.12, 0.12, 0.1, 14), { p: [-0.28, -0.05, -0.08], r: [0, 0, Math.PI / 2], c: CN.char });
    P.add('hazard', G.cyl(0.125, 0.125, 0.03, 14), { p: [-0.32, -0.05, -0.08], r: [0, 0, Math.PI / 2], c: 0xffffff });
    P.add('metal', G.box(0.4, 0.06, 0.46, 0.02), { p: [0, -0.15, -0.02], c: CN.black });
    // cyclops sensor housing on top-front
    P.add('metal', G.cyl(0.075, 0.085, 0.08, 14), { p: [0, 0.15, 0.16], r: [Math.PI / 2 - 0.3, 0, 0], c: CN.black });
    P.add('metal', G.cyl(0.08, 0.09, 0.08, 12), { p: [0, -0.02, 0.33], r: [Math.PI / 2, 0, 0], c: CN.char });
    P.build(pod);
    const E = new Parts(1);
    E.add('g_red', G.cyl(0.05, 0.05, 0.02, 14), { p: [0, 0.165, 0.2], r: [Math.PI / 2 - 0.3, 0, 0] });
    E.add('g_red', G.torus(0.07, 0.008, 4, 16), { p: [0, 0.163, 0.205], r: [-0.3, 0, 0] });
    E.add('g_red', G.sphere(0.022, 8, 6), { p: [0, 0.33, -0.28] });
    E.build(pod);
  }
  bone('eye', pod, [0, 0.165, 0.21]);
  const spin = bone('spin', pod, [0, -0.02, 0.36]);
  {
    const P = new Parts(2);
    for (let k = 0; k < 4; k++) { const a = (k / 4) * TAU + Math.PI / 4; P.add('metal', G.cyl(0.025, 0.025, 0.5, 8), { p: [Math.cos(a) * 0.045, Math.sin(a) * 0.045, 0.25], r: [Math.PI / 2, 0, 0], c: CN.steel }); }
    P.add('metal', G.cyl(0.08, 0.08, 0.04, 10), { p: [0, 0, 0.36], r: [Math.PI / 2, 0, 0], c: CN.char });
    P.add('metal', G.cyl(0.075, 0.075, 0.05, 10), { p: [0, 0, 0.5], r: [Math.PI / 2, 0, 0], c: CN.char });
    P.build(spin);
  }
  bone('mz', pod, [0, -0.02, 0.9]);
  return root;
}

export class NestRig extends HeavyRig {
  constructor() {
    super('nest', buildNest);
    const B = this.B;
    this.hitboxes = [
      hb(B.pod, 0, 0.0, -0.02, 0.3, 'body'), hb(B.pod, 0, 0.15, 0.19, 0.1, 'head'),
      hb(B.base, 0, N_HUB, 0, 0.24, 'body'), hb(B.base, 0, N_HUB + 0.3, 0, 0.22, 'body'),
      hb(B.spin, 0, 0, 0.3, 0.12, 'limb'), hb(B.pod, -0.3, -0.05, -0.08, 0.14, 'limb'), hb(B.pod, 0, 0.24, -0.24, 0.1, 'limb'), hb(B.yaw, 0, 0.08, 0, 0.26, 'limb'),
    ];
    for (let i = 0; i < 3; i++) this.hitboxes.push(hb(B['leg' + i], 0, -0.25, 0.25, 0.14, 'limb'), hb(B['leg' + i], 0, -0.45, 0.48, 0.12, 'limb'));
    this.muzzles = [B.mz];
    this.eyes = B.eye;
    this.yaw = 0; this.pitch = 0; this.spinV = 0; this.spinA = 0; this.shotT = -1;
    this.deathDuration = 3;
    this._pose(1);
  }
  /** Deploy pose k: 0 = folded (legs tucked, pod low), 1 = deployed. */
  _pose(k) {
    const B = this.B;
    for (let i = 0; i < 3; i++) B['leg' + i].rotation.x = (1 - k) * 0.75;
    B.base.position.y = (1 - k) * 0.2;
    B.yaw.position.y = N_HUB + 0.36 - (1 - k) * 0.25;
  }
  onAttack() { this.shotT = 0; }
  animate(dt, a) {
    const B = this.B, t = this.time;
    const stun = a.stunned ? 1 : 0, fl = this.flinchAmt();
    // unfold right after spawning (it is dropped by an Outpost crane)
    const dep = smooth(clamp((t - 0.05) / 0.8, 0, 1));
    this._pose(dep);
    const wind = a.state === 'windup' ? smooth(this.windP) : 0;
    let firing = 0, kick = 0;
    if (this.shotT >= 0) {
      this.shotT += dt;
      const atk = this.def.attack, dur = (atk.burst || 1) * (atk.burstGap || 0.1);
      firing = this.shotT < dur + 0.05 ? 1 : 0;
      kick = firing ? Math.abs(Math.sin(this.shotT / (atk.burstGap || 0.1) * Math.PI)) : 0;
      if (this.shotT > dur + 0.6) this.shotT = -1;
    }
    if (a.state === 'attack') firing = Math.max(firing, 0.6);
    this.spinV = damp(this.spinV, (wind * 25 + firing * 40) * (stun ? 0.2 : 1), 4, dt);
    this.spinA += this.spinV * dt;
    B.spin.rotation.z = this.spinA;
    B.spin.position.z = 0.36 - kick * 0.05;
    const scan = (a.state === 'idle' && !a.aimYaw) ? Math.sin(t * 0.7) * 0.9 : 0;
    this.yaw = damp(this.yaw, (a.aimYaw || 0) + scan, stun ? 0.5 : 5, dt);
    this.pitch = damp(this.pitch, clamp(-(a.aimPitch || 0), -0.6, 0.4), 5, dt);
    B.yaw.rotation.y = this.yaw + (stun ? noise1(t * 11) * 0.4 : 0);
    B.pod.rotation.x = this.pitch * dep - kick * 0.05 + (1 - dep) * 0.5 - fl * 0.15 + (stun ? noise1(t * 15) * 0.15 : 0);
    B.pod.rotation.z = fl * 0.1 * this.flinchDir.x + kick * 0.02 * Math.sin(t * 60);
    const beacon = (t * 2) % 1 < 0.15 ? 1.8 : 0.9;
    this.inst.setGlow(flick(stun, dep * (beacon + wind * 1.2 + firing * 0.5)), 'g_red');
  }
  onDie() {
    this.setupFall(0.5);
    this.sparks = this.fx('spark', 40); this.smoke = this.fx('smoke', 16); this.embers = this.fx('ember', 30);
    const B = this.B, fd = this._impulse;
    emitAt(this, B.pod, this.sparks, 24, { spread: 3, up: 3, life: 0.5, color: [1, 0.8, 0.4] });
    emitAt(this, B.pod, this.embers, 20, { spread: 2.5, up: 3, life: 0.8 });
    this.wreck.add(B.pod, _v.set(fd.x * 2.2 + 0.4, 3.5, fd.z * 2.2 + 0.4), _w.set(6, 3, 4), 0.2, { bounce: 0.35 });
  }
  deathUpdate(dt, t) {
    const B = this.B;
    // one leg buckles, the base tips over
    B.leg0.rotation.x = damp(B.leg0.rotation.x, -0.7, 6, dt);
    const ang = t < 0.15 ? 0 : t < 0.7 ? easeIn((t - 0.15) / 0.55) * 1.2 : 1.2 + Math.sin(Math.min(1, (t - 0.7) / 0.25) * Math.PI) * 0.05;
    this.topple(this._fallAxis, ang, this._pivot, t > 2.2 ? (t - 2.2) * 0.6 : 0);
    if (t < 1.5 && Math.random() < dt * 12) emitAt(this, B.base, this.sparks, 2, { spread: 1.2, up: 1.5, life: 0.35, color: [1, 0.8, 0.4] }, 0, N_HUB + 0.36, 0);
    if (Math.random() < dt * 8) emitAt(this, B.base, this.smoke, 1, { spread: 0.2, up: 1, life: 1.6, color: [0.18, 0.17, 0.17], jitter: 0.2 }, 0, N_HUB + 0.3, 0);
    this.inst.setGlow(t < 0.5 ? (Math.random() < 0.5 ? 0.1 : 1.6) : 0, 'g_red');
    this.inst.setScorch(clamp(t * 0.5, 0, 0.55));
    if (t > 2.2) for (const it of this.wreck.items) it.obj.position.y -= dt * 0.6;
    if (t > this.deathDuration) this.deathDone = true;
  }
}
