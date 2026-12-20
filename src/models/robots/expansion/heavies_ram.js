// "Rammer" siege ram: low, broad four-legged bull-like walker behind a curved, horned ram plate (shield hitbox,
// cracks/darkens with setShield, falls off at 0), twin engine stacks + glowing radiator at the rear (weak spot).
// Gait: lateral-sequence walk that morphs into a gallop in mode 'charge' (head down); windup = paws the ground
// and vents steam; attack() = head-butt lunge.
import * as THREE from 'three';
import { G, Parts, bone, Gait, hb, clamp, lerp, smooth, damp, easeIn, easeOut, noise1, fract, bump, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { DropPlate, legIK, crackGeo, bendZ } from './heavies_util.js';

const C = { ochre: 0xc28a26, ochreDk: 0x8a5e1c, steel: 0x50555b, dark: 0x2b2d31, bare: 0x9ba0a4, black: 0x161718, plate: 0x8a8e90, plateDk: 0x5a5e62, brass: 0xa07a3a };
const BODY_Y = 1.0, L1 = 0.47, L2 = 0.47, HOOF = 0.075;
const HIPS = { FL: [0.64, -0.12, 0.62], FR: [-0.64, -0.12, 0.62], HL: [0.6, -0.1, -0.78], HR: [-0.6, -0.1, -0.78] };
const LEGS = ['FL', 'FR', 'HL', 'HR'];

function buildRam() {
  const root = new THREE.Group();
  const body = bone('body', root, [0, BODY_Y, 0]);
  {
    const P = new Parts(0.6);
    // hull side profile (z, y), extruded across x: high bull shoulders, sloping back to the engine
    const prof = [[-1.1, -0.22], [-1.18, 0.1], [-0.95, 0.26], [-0.3, 0.34], [0.2, 0.5], [0.72, 0.46], [1.0, 0.2], [0.98, -0.16], [0.72, -0.32], [-0.7, -0.3]];
    P.add('paint', G.extrude(prof, 1.14, 0.09, 3), { r: [0, -Math.PI / 2, 0], c: C.ochre });
    // shoulder hump armour + segmented spine plates
    P.add('paint', G.sphere(0.8, 20, 12, 0, TAU, 0, Math.PI / 2), { p: [0, 0.36, 0.38], s: [0.92, 0.5, 0.82], c: C.ochreDk });
    P.add('paint', G.torus(0.72, 0.035, 6, 28), { p: [0, 0.37, 0.38], r: [Math.PI / 2, 0, 0], s: [1.02, 0.9, 1], c: C.dark });
    for (let i = 0; i < 3; i++) P.add('paint', G.box(0.86 - i * 0.06, 0.1, 0.32, 0.04), { p: [0, 0.36 - i * 0.04, -0.32 - i * 0.28], r: [0.14, 0, 0], c: i % 2 ? C.ochre : C.ochreDk });
    for (let i = 0; i < 3; i++) P.add('metal', G.cyl(0.03, 0.03, 0.04, 6), { p: [0, 0.42 - i * 0.04, -0.32 - i * 0.28], c: C.bare });
    // flank skirts with rivet rows
    P.pair('paint', () => G.plate(1.3, 0.5, 0.08, 0.12), { p: [0.6, -0.02, 0.05], r: [0, Math.PI / 2, 0.05], c: C.ochreDk });
    for (let i = 0; i < 6; i++) P.pair('metal', () => G.cyl(0.025, 0.025, 0.03, 6), { p: [0.645, 0.18, -0.5 + i * 0.22], r: [0, 0, Math.PI / 2], c: C.bare });
    P.pair('hazard', () => G.box(0.03, 0.08, 1.2, 0.01), { p: [0.645, -0.22, 0.05], c: 0xffffff, uvMul: [1, 6] });
    // belly + chest grille under the plate
    P.add('metal', G.box(0.86, 0.16, 1.5, 0.05), { p: [0, -0.32, -0.05], c: C.dark });
    P.add('metal', G.box(0.8, 0.4, 0.12, 0.03), { p: [0, 0.0, 1.0], c: C.black });
    // plate mount struts (static)
    P.pair('metal', () => G.cyl(0.08, 0.08, 0.5, 10), { p: [0.4, 0.15, 0.98], r: [Math.PI / 2, 0, 0], c: C.steel });
    P.pair('metal', () => G.cyl(0.05, 0.05, 0.4, 8), { p: [0.4, -0.3, 0.98], r: [Math.PI / 2 - 0.3, 0, 0], c: C.bare });
    // rear engine block + radiator + stacks
    P.add('metal', G.box(1.16, 0.7, 0.46, 0.08), { p: [0, 0.05, -1.25], c: C.dark });
    for (let i = 0; i < 6; i++) P.add('metal', G.box(0.86, 0.035, 0.06, 0.01), { p: [0, -0.18 + i * 0.09, -1.49], c: C.bare });
    P.pair('metal', () => G.box(0.14, 0.62, 0.1, 0.03), { p: [0.5, 0.05, -1.5], c: C.steel });
    P.pair('metal', () => G.cyl(0.12, 0.14, 0.62, 14), { p: [0.4, 0.46, -1.05], r: [-0.12, 0, 0], c: C.steel });
    P.pair('metal', () => G.cyl(0.15, 0.15, 0.08, 14), { p: [0.4, 0.76, -1.08], r: [-0.12, 0, 0], c: C.black });
    P.pair('metal', () => G.torus(0.13, 0.025, 6, 16), { p: [0.4, 0.36, -1.03], r: [Math.PI / 2 - 0.12, 0, 0], c: C.brass });
    P.pair('metal', () => G.torus(0.13, 0.025, 6, 16), { p: [0.4, 0.6, -1.06], r: [Math.PI / 2 - 0.12, 0, 0], c: C.brass });
    P.add('hazard', G.box(1.18, 0.08, 0.04, 0.01), { p: [0, 0.42, -1.48], c: 0xffffff, uvMul: [6, 1] });
    // hoses: engine -> shoulders
    P.pair('metal', () => G.hose([[0.3, 0.3, -1.05], [0.5, 0.48, -0.5], [0.55, 0.45, 0.2], [0.5, 0.25, 0.6]], 0.05, 10), { c: C.black });
    P.build(body);
    const E = new Parts(1);
    E.add('g_hot', G.box(0.82, 0.5, 0.02, 0.005), { p: [0, 0.03, -1.485] });
    E.pair('g_hot', () => G.cyl(0.11, 0.11, 0.02, 12), { p: [0.4, 0.805, -1.085], r: [-0.12, 0, 0] });
    E.build(body);
  }
  const head = bone('head', body, [0, 0.48, 0.92]);
  {
    const P = new Parts(1.2);
    // low armoured sensor cab peeking over the plate, nostril vents on the sides
    P.add('metal', G.box(0.56, 0.26, 0.5, 0.07, 2), { p: [0, 0.02, -0.05], c: C.ochreDk });
    P.add('metal', G.taper(0.42, 0.56, 0.12, 0.34, 0.5), { p: [0, 0.2, -0.08], c: C.ochre, flat: true });
    P.add('metal', G.box(0.46, 0.08, 0.14, 0.02), { p: [0, 0.06, 0.2], r: [0.3, 0, 0], c: C.black });
    P.pair('metal', () => G.cyl(0.07, 0.08, 0.12, 10), { p: [0.3, -0.02, 0.04], r: [0, 0, Math.PI / 2], c: C.dark });
    for (let i = 0; i < 3; i++) P.pair('metal', () => G.box(0.02, 0.03, 0.1, 0.005), { p: [0.365, -0.05 + i * 0.04, 0.04], c: C.bare });
        P.build(head);
    const E = new Parts(1);
    E.add('g_red', G.box(0.38, 0.03, 0.02, 0.005), { p: [0, 0.07, 0.27], r: [0.3, 0, 0] });
    E.pair('g_red', () => G.cyl(0.035, 0.035, 0.02, 10), { p: [0.13, 0.07, 0.275], r: [Math.PI / 2 + 0.3, 0, 0] });
    E.build(head);
  }
  bone('eye', head, [0, 0.07, 0.29]);
  // --- the ram plate: curved, horned, reinforced (shield)
  const plate = bone('plate', body, [0, -0.1, 1.22]);
  {
    const P = new Parts(0.7);
    const sh = [[-1.0, -0.56], [1.0, -0.56], [1.04, 0.3], [0.72, 0.66], [-0.72, 0.66], [-1.04, 0.3]];
    P.add('metal', bendZ(G.extrude(sh, 0.16, 0.05, 2), 0.24), { c: C.plate });
    P.add('hazard', bendZ(G.extrude(sh.map(([x, y]) => [x * 0.86, y * 0.8 + 0.02]), 0.08, 0.03), 0.24), { p: [0, 0, 0.09], c: 0xffffff, uvMul: [3, 3] });
    // vertical ribs + cross bar
    for (const x of [-0.62, 0, 0.62]) P.add('metal', G.box(0.13, 1.05, 0.12, 0.04), { p: [x, 0.02, 0.16 - 0.24 * x * x], r: [0, -x * 0.48, 0], c: C.plate });
    P.add('metal', bendZ(G.box(1.9, 0.14, 0.1, 0.04, 2), 0.24), { p: [0, 0.18, 0.18], c: C.steel });
    // battering boss
    P.add('metal', G.cyl(0.3, 0.36, 0.2, 18), { p: [0, -0.12, 0.25], r: [Math.PI / 2, 0, 0], c: C.steel });
    P.add('metal', G.cyl(0.2, 0.28, 0.12, 18), { p: [0, -0.12, 0.4], r: [Math.PI / 2, 0, 0], c: C.bare });
    P.add('metal', G.bolts(0.3, 10, 0.03, 0.04), { p: [0, -0.12, 0.35], r: [Math.PI / 2, 0, 0], c: C.brass });
    // rivets along the rim
    for (let i = 0; i < 11; i++) { const x = -0.9 + i * 0.18; P.add('metal', G.cyl(0.025, 0.025, 0.03, 6), { p: [x, -0.46, 0.09 - 0.24 * x * x], r: [Math.PI / 2, -x * 0.48, 0], c: C.bare }); }
    for (let i = 0; i < 7; i++) { const x = -0.6 + i * 0.2; P.add('metal', G.cyl(0.025, 0.025, 0.03, 6), { p: [x, 0.56, 0.09 - 0.24 * x * x], r: [Math.PI / 2, -x * 0.48, 0], c: C.bare }); }
    // horns (curve out, forward and up from the top corners)
    for (const s of [1, -1]) {
      P.add('metal', G.tube([[s * 0.8, 0.48, -0.02], [s * 1.02, 0.56, 0.08], [s * 1.08, 0.66, 0.3], [s * 0.98, 0.72, 0.5]], 0.08, 16, 8), { c: C.bare });
      P.add('metal', G.cone(0.08, 0.28, 10), { p: [s * 0.92, 0.74, 0.62], r: [1.45, 0, s * 0.45], c: C.bare });
      P.add('metal', G.cyl(0.12, 0.14, 0.16, 12), { p: [s * 0.8, 0.5, 0.0], r: [0, 0, s * 1.2], c: C.dark });
    }
    // hazard chevrons along the bottom edge
    P.add('hazard', bendZ(G.box(1.8, 0.12, 0.04, 0.01, 2), 0.24), { p: [0, -0.44, 0.1], c: 0xffffff, uvMul: [8, 1] });
    P.build(plate);
    // damage stages
    for (let k = 1; k <= 2; k++) {
      const ck = bone('plate_ck' + k, plate);
      const Q = new Parts(1);
      crackGeo(Q, 'g_orange', 31 + k * 7, { w: 1.9, h: 1.0, z: 0.0, n: k === 1 ? 3 : 5, len: k === 1 ? 0.5 : 0.75, width: 0.03, origin: k === 1 ? [0.45, 0.15] : [-0.4, -0.1] });
      // project the cracks onto the bent face
      for (const g of Q.lists.g_orange) { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + 0.15 - 0.24 * p.getX(i) * p.getX(i)); }
      Q.build(ck);
    }
  }
  // --- legs
  for (const n of LEGS) {
    const [hx, hy, hz] = HIPS[n], s = Math.sign(hx), front = n[0] === 'F';
    const th = bone('th' + n, body, [hx, hy, hz]);
    {
      const P = new Parts(0.9);
      P.add('paint', G.cyl(0.2, 0.2, 0.24, 14), { r: [0, 0, Math.PI / 2], c: C.steel });
      P.add('paint', G.taper(front ? 0.34 : 0.3, 0.24, L1 + 0.04, front ? 0.42 : 0.36, 0.26), { p: [s * 0.02, -L1 / 2, 0], c: C.ochre, flat: true });
      P.add('paint', G.plate(0.3, 0.32, 0.06, 0.07), { p: [s * 0.15, -0.16, 0], r: [0, s * Math.PI / 2, 0], c: C.ochreDk });
      P.add('paint', G.cyl(0.13, 0.13, 0.28, 12), { p: [0, -L1, 0], r: [0, 0, Math.PI / 2], c: C.steel });
      P.add('paint', G.cyl(0.08, 0.08, 0.3, 10), { p: [0, -L1, 0], r: [0, 0, Math.PI / 2], c: C.bare });
      P.build(th);
    }
    const sn = bone('sn' + n, th, [0, -L1, 0]);
    {
      const P = new Parts(0.9);
      P.add('metal', G.cyl(0.1, 0.08, L2 - 0.06, 12), { p: [0, -L2 / 2, 0], c: C.steel });
      P.add('metal', G.box(0.18, 0.3, 0.16, 0.04), { p: [0, -0.14, front ? 0.08 : -0.08], c: C.ochreDk });
      P.add('metal', G.cyl(0.04, 0.04, 0.3, 8), { p: [0, -0.24, front ? -0.09 : 0.09], c: C.bare });
      // cloven hoof
      for (const x of [-0.07, 0.07]) P.add('metal', G.box(0.13, 0.13, 0.3, 0.04), { p: [x, -L2 + 0.0, 0.05], c: C.dark });
      P.add('metal', G.cyl(0.13, 0.15, 0.08, 12), { p: [0, -L2 + 0.08, 0], c: C.black });
      P.build(sn);
    }
  }
  return root;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _inv = new THREE.Matrix4();
const WALK_OFF = [0, 0.5, 0.75, 0.25], GALLOP_OFF = [0, 0.12, 0.55, 0.67];

export class RamRig extends HeavyRig {
  constructor() {
    super('ram', buildRam);
    const B = this.B;
    this.gait = new Gait({ stride: 1.0, strideK: 0.32, maxStride: 3.2, duty: 0.64, lift: 0.17, offsets: WALK_OFF.slice() });
    this.plate = new DropPlate(this, B.plate, { thickness: 0.1, darken: 0.6, kick: [0, 1.6, 1.8] });
    this.hitboxes = [
      hb(B.plate, 0.5, 0.22, 0.06, 0.48, 'shield'), hb(B.plate, -0.5, 0.22, 0.06, 0.48, 'shield'),
      hb(B.plate, 0.52, -0.26, 0.06, 0.46, 'shield'), hb(B.plate, -0.52, -0.26, 0.06, 0.46, 'shield'),
      hb(B.plate, 0, 0.0, 0.18, 0.5, 'shield'),
      hb(B.head, 0, 0.05, 0.06, 0.31, 'head'),
      hb(B.body, 0, 0.12, 0.45, 0.62, 'body'), hb(B.body, 0, 0.08, -0.3, 0.6, 'body'),
      hb(B.body, 0.42, -0.08, 0.1, 0.45, 'body'), hb(B.body, -0.42, -0.08, 0.1, 0.45, 'body'),
      hb(B.body, 0.45, -0.1, 0.62, 0.4, 'body'), hb(B.body, -0.45, -0.1, 0.62, 0.4, 'body'),
      hb(B.body, 0.45, -0.08, -0.72, 0.42, 'body'), hb(B.body, -0.45, -0.08, -0.72, 0.42, 'body'),
      hb(B.body, 0, 0.05, -1.32, 0.5, 'rear'),
      hb(B.body, 0.4, 0.42, -1.06, 0.22, 'rear'), hb(B.body, -0.4, 0.42, -1.06, 0.22, 'rear'),
      hb(B.body, 0.4, 0.7, -1.08, 0.2, 'rear'), hb(B.body, -0.4, 0.7, -1.08, 0.2, 'rear'),
      hb(B.plate, 0.98, 0.6, 0.25, 0.2, 'shield'), hb(B.plate, -0.98, 0.6, 0.25, 0.2, 'shield'),
    ];
    this.muzzles = [bone('mz', B.body, [0, -0.22, 1.72])];
    this.eyes = B.eye;
    this.ch = 0; this.butt = -1; this.steamT = 0; this.pawT = 0; this.prevPaw = 0;
    this.steam = this.fx('smoke', 36);
    this.dust = this.fx('smoke', 16);
    this.deathDuration = 4.2;
  }
  setShield(hp01) { this.plate.set(hp01); }
  onAttack() { this.butt = 0; }
  onPlateDrop() {
    const p = this.localPos(this.B.body, undefined, 0, 0.1, 1.2);
    this.dust.emit(p.x, p.y, p.z, 6, { spread: 0.8, up: 0.6, life: 1.2, color: [0.4, 0.38, 0.35], jitter: 0.5 });
  }

  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    const charging = a.mode === 'charge';
    const winding = a.state === 'windup' ? smooth(Math.min(1, this.windP * 1.6)) : 0;
    this.ch = damp(this.ch, charging ? 1 : 0, 5, dt);
    const ch = this.ch;
    // morph the footfall pattern walk -> gallop
    for (let i = 0; i < 4; i++) g.offsets[i] = lerp(WALK_OFF[i], GALLOP_OFF[i], ch);
    g.duty = lerp(0.64, 0.4, ch); g.lift = lerp(0.17, 0.28, ch);
    const v = a.moving && a.state !== 'windup' ? a.speed || 0 : 0;
    g.update(dt, v);
    for (let i = 0; i < 4; i++) if (g.feet[i].landed) this.onStep?.(i, ch > 0.5);
    const w = g.w, ph = g.p * TAU;
    const fl = this.flinchAmt(), stun = a.stunned ? 1 : 0;
    const jit = stun ? noise1(t * 21) * 0.05 : 0;
    // head-butt envelope: draw back, lunge, toss, recover
    let lunge = 0, toss = 0;
    if (this.butt >= 0) {
      this.butt += dt; const u = this.butt;
      if (u < 0.14) lunge = -0.5 * smooth(u / 0.14);
      else if (u < 0.28) lunge = lerp(-0.5, 1, easeOut((u - 0.14) / 0.14));
      else if (u < 0.45) { lunge = 1; toss = smooth((u - 0.28) / 0.17); }
      else if (u < 0.85) { const k = smooth((u - 0.45) / 0.4); lunge = 1 - k; toss = 1 - k; }
      else this.butt = -1;
    }
    // --- body
    const walkBob = 0.035 * w * Math.cos(2 * ph) * (1 - ch);
    const gallopBob = 0.07 * w * Math.max(0, Math.sin(ph)) * ch;
    const breathe = Math.sin(t * 2.1) * 0.012;
    const by = BODY_Y - walkBob + gallopBob - ch * 0.1 - winding * 0.08 + breathe - fl * 0.03 - lunge * 0.04;
    const bz = lunge * 0.32 - winding * 0.12 - fl * this.flinchDir.z * -0.1;
    const pitch = ch * (0.16 + 0.05 * Math.sin(ph + 0.6) * w) + winding * 0.14 + lunge * 0.12 - toss * 0.2 + fl * 0.06 + jit;
    const roll = 0.03 * w * Math.sin(ph) * (1 - ch) + fl * this.flinchDir.x * 0.08 + jit * 0.6;
    B.body.position.set(0.02 * w * Math.sin(ph) * (1 - ch), by, bz);
    B.body.rotation.set(pitch, clamp(a.aimYaw || 0, -0.4, 0.4) * 0.15 * (1 - ch), roll);
    // head: scans in idle, ducks behind the plate when charging
    B.head.position.y = 0.48 - ch * 0.08 - winding * 0.05;
    B.head.rotation.set(ch * 0.1 + winding * 0.18 - toss * 0.3 + jit, clamp(a.aimYaw || 0, -0.8, 0.8) * 0.6 * (1 - ch) + Math.sin(t * 0.7) * 0.3 * (1 - w) * (1 - winding), jit);
    // plate vibrates when charging / on the butt impact
    if (this.plate.held) B.plate.rotation.x = -toss * 0.12 + ch * 0.03 * Math.sin(t * 40) * w;
    // --- legs (root-space foot targets -> body space)
    B.body.updateMatrix();
    _inv.copy(B.body.matrix).invert();
    // pawing: front-right hoof lifts forward then drags back through the dirt
    let pawZ = 0, pawY = 0;
    if (winding > 0.01) {
      this.pawT += dt * 2.4; const c = fract(this.pawT);
      if (c < 0.4) { const k = smooth(c / 0.4); pawZ = lerp(-0.2, 0.28, k); pawY = Math.sin(k * Math.PI) * 0.18 + 0.02; }
      else { const k = (c - 0.4) / 0.6; pawZ = lerp(0.28, -0.2, k); pawY = 0; }
      if (c >= 0.4 && this.prevPaw < 0.4) this.onStep?.(1, false);
      if (c > 0.45 && Math.random() < dt * 14) { const p = this.localPos(B.snFR, undefined, 0, -L2, 0.1); this.dust.emit(p.x, 0.08, p.z, 1, { spread: 0.5, up: 0.5, life: 0.9, color: [0.45, 0.4, 0.33], jitter: 0.15 }); }
      this.prevPaw = c;
    } else this.pawT = 0;
    for (let i = 0; i < 4; i++) {
      const n = LEGS[i], [hx, hy, hz] = HIPS[n], f = g.feet[i], front = n[0] === 'F';
      let fz = hz + f.z + (front ? 0.04 : -0.02) - ch * (front ? -0.08 : 0.06), fy = HOOF + f.y;
      if (n === 'FR' && winding > 0.01) { fz = lerp(fz, hz + pawZ, winding); fy = lerp(fy, HOOF + pawY, winding); }
      if (!front && lunge > 0) fz -= lunge * 0.05;
      _v.set(hx, fy, fz).applyMatrix4(_inv);
      legIK(B, n, L1, L2, hz, hy, _v.z, _v.y, front, 0, jit * 0.5);
    }
    // --- glows + steam
    const heat = 1 + winding * 1.3 + ch * 0.6 + 0.15 * Math.sin(t * 5);
    this.inst.setGlow(stun ? Math.random() * 1.5 : heat, 'g_hot');
    this.inst.setGlow(stun ? (Math.random() < 0.5 ? 0.2 : 1.3) : 1 + winding * 0.6 + ch * 0.4, 'g_red');
    if (winding > 0.05 || (ch > 0.5 && w > 0.5)) {
      this.steamT -= dt;
      if (this.steamT <= 0) {
        this.steamT = winding > 0.05 ? 0.06 : 0.14;
        for (const s of [1, -1]) {
          const p = this.localPos(B.body, undefined, s * 0.4, 0.86, -1.1);
          this.steam.emit(p.x, p.y, p.z, 1, { spread: 0.25, up: 1.6, life: 1.1, color: winding > 0.05 ? [0.85, 0.85, 0.86] : [0.25, 0.24, 0.23], jitter: 0.08 });
          if (winding > 0.05) { const q = this.localPos(B.head, undefined, s * 0.38, -0.02, 0.05); this.steam.emit(q.x, q.y, q.z, 1, { spread: 0.35, up: 0.4, life: 0.7, color: [0.9, 0.9, 0.92], jitter: 0.04 }); }
        }
      }
    }
    this.plate.update(dt);
  }

  onDie() {
    const side = this._impulse.x >= 0 ? 1 : -1;
    this.setupFall(0.7, _w.set(side, 0, 0));
    this.fire = this.fx('fire', 40);
    this.embers = this.fx('ember', 60);
    this.smoke = this.fx('smoke', 40);
    this.impacted = false; this.popped = false;
    this.plate.toWreck(_v.set(this._impulse.x * 0.5, 2.2, 2.4), _w.set(-3, (Math.random() - 0.5) * 2, 0.5), 0.35);
  }

  deathUpdate(dt, t) {
    const B = this.B;
    const k = 1 - Math.exp(-dt * 6);
    // legs give out (front first), belly drops onto the ground
    const kneel = smooth(clamp(t / 0.5, 0, 1));
    B.body.position.y += (lerp(BODY_Y, 0.52, kneel) - B.body.position.y) * k * 2;
    B.body.rotation.x += (0.12 - B.body.rotation.x) * k;
    for (const n of LEGS) {
      const front = n[0] === 'F';
      B['th' + n].rotation.x += ((front ? -1.3 : 1.2) - B['th' + n].rotation.x) * k;
      B['sn' + n].rotation.x += ((front ? 2.2 : -2.1) - B['sn' + n].rotation.x) * k;
    }
    B.head.rotation.x += (0.4 - B.head.rotation.x) * k;
    if (!this.popped && t > 0.35) {
      this.popped = true;
      const p = this.localPos(B.body, undefined, 0, 0.1, -1.3);
      this.embers.emit(p.x, p.y, p.z, 40, { spread: 2.5, up: 4, life: 1.0 });
      this.smoke.emit(p.x, p.y + 0.3, p.z, 10, { spread: 0.8, up: 1.5, life: 2.0, color: [0.22, 0.21, 0.2], jitter: 0.5 });
    }
    // roll onto the side
    const T0 = 0.6, T1 = 1.35;
    let ang = 0;
    if (t > T0) ang = t < T1 ? easeIn((t - T0) / (T1 - T0)) * 1.05 : 1.05 + Math.sin(Math.min(1, (t - T1) / 0.3) * Math.PI) * 0.06 * Math.exp(-(t - T1) * 3);
    const sink = t > 3.3 ? (t - 3.3) * 1.2 : 0;
    this.topple(this._fallAxis, ang, this._pivot, sink);
    if (!this.impacted && t >= T1) {
      this.impacted = true;
      this.onStep?.(4, true);
      const fd = this._fallDir;
      this.wreck.add(B.head, _v.set(fd.x * 2 + (Math.random() - 0.5), 3, 1.5), _w.set(3, 4, 2), 0.22);
      const p = this.localPos(B.body, undefined, 0, 0.3, 0);
      this.embers.emit(p.x, p.y, p.z, 30, { spread: 3, up: 3, life: 0.9 });
      this.smoke.emit(p.x, 0.4, p.z, 12, { spread: 1.2, up: 1.0, life: 2.2, color: [0.3, 0.28, 0.25], jitter: 1.0 });
    }
    if (t > 0.4 && t < 3.4) {
      if (Math.random() < dt * 22) { const p = this.localPos(B.body, undefined, (Math.random() - 0.5) * 0.8, 0.2, -1.3); this.fire.emit(p.x, p.y, p.z, 1, { spread: 0.3, up: 1.6, life: 0.6, color: [1, 0.45, 0.12], jitter: 0.3 }); }
      if (Math.random() < dt * 7) { const p = this.localPos(B.body, undefined, 0.4, 0.8, -1.08); this.smoke.emit(p.x, p.y, p.z, 1, { spread: 0.3, up: 1.5, life: 2.0, color: [0.15, 0.14, 0.13], jitter: 0.3 }); }
    }
    this.inst.setGlow(t < 0.7 ? (Math.random() < 0.5 ? 0.2 : 1.4) : Math.max(0, 1 - (t - 0.7)), 'g_red');
    this.inst.setGlow(Math.max(0.05, 2 - t * 0.6), 'g_hot');
    this.inst.setScorch(clamp((t - 0.5) * 0.4, 0, 0.6));
    if (sink) for (const it of this.wreck.items) if (it.rest || t > 3.6) it.obj.position.y -= dt * 1.2;
    if (t > this.deathDuration) this.deathDone = true;
  }

  dispose() { this.plate.dispose(); super.dispose(); }
}
