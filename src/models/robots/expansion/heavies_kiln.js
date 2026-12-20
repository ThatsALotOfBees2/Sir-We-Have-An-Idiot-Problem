// "Kiln" ceramic brute: 2.2 m beehive-kiln torso of glazed, overlapping ceramic shell bands (off-white glaze +
// terracotta) held by riveted iron hoops, an arched furnace mouth glowing in the chest, a smoking flue on the back,
// a single peephole optic, stumpy legs and long arms ending in huge glazed jar-fists. Melee = haymaker hook with a
// furnace flare; death = the shell shatters into shards (one instanced mesh) and the furnace spills out.
import * as THREE from 'three';
import { G, Parts, bone, Gait, hb, clamp, lerp, smooth, damp, easeIn, easeOut, noise1, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { legIK, bakeGeo } from './heavies_util.js';

const C = { glaze: 0xeae2d2, glazeDk: 0xcfc4ae, terra: 0xc07a4e, terraDk: 0x9a5a38, iron: 0x4a4440, ironLt: 0x6e6660, black: 0x171514, soot: 0x2a2420 };
const HIP_Y = 0.86, L1 = 0.4, L2 = 0.38, ANK = 0.1, UA = 0.5, FA = 0.48;
const NSHARD = 18;

let SHARD_GEO = null;
function shardGeo() {
  if (SHARD_GEO) return SHARD_GEO;
  SHARD_GEO = bakeGeo((P) => {
    const g = G.extrude([[0, 0.14], [0.13, -0.02], [0.05, -0.12], [-0.1, -0.08], [-0.12, 0.05]], 0.04, 0.012);
    P.add('paint', g, { c: 0xffffff });
  });
  return SHARD_GEO;
}

function buildKiln() {
  const root = new THREE.Group();
  const pelvis = bone('pelvis', root, [0, HIP_Y, 0]);
  {
    const P = new Parts(0.9);
    P.add('paint', G.lathe([[0.0, -0.2], [0.34, -0.18], [0.42, -0.04], [0.44, 0.1], [0.36, 0.18], [0, 0.2]], 20), { c: C.terra });
    P.add('paint', G.torus(0.42, 0.035, 6, 24), { p: [0, 0.0, 0], r: [Math.PI / 2, 0, 0], c: C.iron });
    P.pair('paint', () => G.sphere(0.15, 12, 8), { p: [0.26, -0.08, 0], c: C.iron });
    P.build(pelvis);
  }
  const torso = bone('torso', pelvis, [0, 0.14, 0]);
  {
    const P = new Parts(0.8);
    // beehive shell: base lathe + stacked glazed bands (each slightly proud of the one above = shell plates)
    P.add('paint', G.lathe([[0.4, 0], [0.55, 0.1], [0.6, 0.35], [0.58, 0.6], [0.49, 0.84], [0.32, 1.0], [0.12, 1.07], [0, 1.08]], 28), { c: C.glaze });
    const bands = [[0.08, 0.3, 0.57, 0.62, C.glazeDk], [0.34, 0.58, 0.615, 0.6, C.terra], [0.6, 0.82, 0.6, 0.51, C.glaze], [0.84, 0.98, 0.51, 0.34, C.terra]];
    for (const [y0, y1, r0, r1, c] of bands) P.add('paint', G.lathe([[r0 - 0.02, y0], [r0 + 0.025, y0 + 0.02], [r1 + 0.025, y1], [r1 - 0.02, y1 + 0.015]], 28), { c });
    // iron hoops with rivets
    for (const [y, r] of [[0.32, 0.625], [0.59, 0.615], [0.83, 0.525]]) {
      P.add('paint', G.torus(r, 0.028, 6, 36), { p: [0, y, 0], r: [Math.PI / 2, 0, 0], c: C.iron });
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; P.add('paint', G.sphere(0.022, 6, 4), { p: [Math.sin(a) * (r + 0.02), y, Math.cos(a) * (r + 0.02)], c: C.ironLt }); }
    }
    // arched furnace mouth: iron frame, soot-black throat, grate bars
    const arch = [];
    for (let i = 0; i <= 10; i++) { const a = Math.PI * (i / 10); arch.push([Math.cos(a) * 0.24, 0.12 + Math.sin(a) * 0.2]); }
    arch.push([-0.24, -0.16], [0.24, -0.16]);
    P.add('paint', G.extrude(arch.map(([x, y]) => [x * 1.25, (y - 0.02) * 1.18]), 0.12, 0.03), { p: [0, 0.48, 0.55], r: [-0.08, 0, 0], c: C.iron });
    for (let i = 0; i < 5; i++) P.add('paint', G.cyl(0.018, 0.018, 0.42, 6), { p: [-0.18 + i * 0.09, 0.5, 0.66], r: [-0.08, 0, 0], c: C.black });
    P.add('paint', G.box(0.62, 0.06, 0.12, 0.02), { p: [0, 0.29, 0.62], c: C.iron });
    // back flue (chimney) with iron collar + damper
    P.add('paint', G.cyl(0.13, 0.16, 0.4, 14), { p: [0, 0.95, -0.3], r: [-0.18, 0, 0], c: C.terraDk });
    P.add('paint', G.cyl(0.17, 0.17, 0.06, 14), { p: [0, 1.14, -0.335], r: [-0.18, 0, 0], c: C.iron });
    P.add('paint', G.cyl(0.18, 0.18, 0.05, 14), { p: [0, 0.86, -0.27], r: [-0.18, 0, 0], c: C.iron });
    // side vents (small arched peep ports)
    P.pair('paint', () => G.cyl(0.07, 0.07, 0.08, 12), { p: [0.56, 0.48, 0.22], r: [0, 0, Math.PI / 2], s: [1, 1, 1], c: C.iron });
    P.build(torso);
    const E = new Parts(1);
    E.add('g_hot', G.extrude(arch.map(([x, y]) => [x * 0.95, y * 0.95]), 0.02, 0.0), { p: [0, 0.48, 0.628], r: [-0.08, 0, 0] });
    E.add('g_hot', G.cyl(0.11, 0.11, 0.02, 12), { p: [0, 1.17, -0.34], r: [-0.18, 0, 0] });
    E.pair('g_hot', () => G.cyl(0.045, 0.045, 0.02, 10), { p: [0.605, 0.48, 0.22], r: [0, 0, Math.PI / 2] });
    E.build(torso);
    // glowing seams between the shell bands
    const S = new Parts(1);
    for (const [y, r] of [[0.31, 0.6], [0.58, 0.6], [0.82, 0.51]]) S.add('g_orange', G.torus(r - 0.005, 0.012, 4, 36, Math.PI * 0.7), { p: [0, y + 0.045, 0], r: [Math.PI / 2, 0, Math.PI * 0.15 + y], });
    S.build(torso);
  }
  const head = bone('head', torso, [0, 0.98, 0.3]);
  {
    const P = new Parts(1.2);
    P.add('paint', G.sphere(0.2, 18, 12, 0, TAU, 0, Math.PI * 0.6), { p: [0, -0.02, 0], s: [1.05, 0.9, 1], c: C.glaze });
    P.add('paint', G.torus(0.19, 0.03, 6, 20), { p: [0, -0.02, 0], r: [Math.PI / 2, 0, 0], c: C.terra });
    // peephole optic: iron ring + plug hood
    P.add('paint', G.cyl(0.09, 0.1, 0.1, 16), { p: [0, 0.03, 0.17], r: [Math.PI / 2, 0, 0], c: C.iron });
    P.add('paint', G.sphere(0.11, 12, 6, 0, TAU, 0, Math.PI / 2), { p: [0, 0.06, 0.18], r: [0.5, 0, 0], s: [1, 0.6, 1], c: C.terraDk });
    P.build(head);
    const E = new Parts(1);
    E.add('g_red', G.cyl(0.06, 0.06, 0.02, 14), { p: [0, 0.03, 0.225], r: [Math.PI / 2, 0, 0] });
    E.build(head);
  }
  bone('eye', head, [0, 0.03, 0.24]);
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const sh = bone('sh' + n, torso, [s * 0.66, 0.72, 0.0]);
    {
      const P = new Parts(0.9);
      P.add('paint', G.sphere(0.25, 16, 10), { s: [1, 0.95, 1], c: C.terra });
      P.add('paint', G.torus(0.22, 0.03, 6, 20), { p: [s * 0.08, 0, 0], r: [0, Math.PI / 2, 0], c: C.iron });
      // jar-shaped upper arm sleeve
      P.add('paint', G.lathe([[0.12, -0.12], [0.18, -0.2], [0.19, -0.36], [0.14, -UA + 0.02], [0.12, -UA]], 16), { c: C.glaze });
      P.add('paint', G.torus(0.185, 0.022, 6, 18), { p: [0, -0.28, 0], r: [Math.PI / 2, 0, 0], c: C.iron });
      P.add('paint', G.sphere(0.13, 12, 8), { p: [0, -UA, 0], c: C.iron });
      P.build(sh);
    }
    const fa = bone('fa' + n, sh, [0, -UA, 0]);
    {
      const P = new Parts(0.9);
      P.add('paint', G.lathe([[0.12, 0], [0.15, -0.08], [0.2, -0.3], [0.17, -FA + 0.04], [0.1, -FA]], 16), { c: C.terra });
      P.add('paint', G.torus(0.2, 0.024, 6, 18), { p: [0, -0.22, 0], r: [Math.PI / 2, 0, 0], c: C.iron });
      // huge glazed jar fist with iron knuckle band and studs
      P.add('paint', G.sphere(0.27, 18, 12), { p: [0, -FA - 0.2, 0.02], s: [1, 0.92, 1.08], c: C.glaze });
      P.add('paint', G.torus(0.25, 0.04, 8, 24), { p: [0, -FA - 0.22, 0.03], r: [0, 0, 0], s: [1, 1, 1], c: C.iron });
      for (let i = 0; i < 4; i++) P.add('paint', G.cyl(0.045, 0.06, 0.07, 8), { p: [-0.15 + i * 0.1, -FA - 0.3, 0.24], r: [Math.PI / 2 - 0.3, 0, 0], c: C.ironLt });
      P.add('paint', G.lathe([[0.13, 0], [0.16, 0.03], [0.16, 0.06], [0.0, 0.07]], 14), { p: [0, -FA - 0.02, 0], r: [Math.PI, 0, 0], c: C.terraDk });
      P.build(fa);
    }
    const th = bone('th' + n, pelvis, [s * 0.28, -0.08, 0]);
    {
      const P = new Parts(0.9);
      P.add('paint', G.lathe([[0.1, 0.06], [0.2, 0.0], [0.21, -0.2], [0.15, -L1 + 0.04], [0.1, -L1]], 16), { c: C.glaze });
      P.add('paint', G.torus(0.2, 0.022, 6, 18), { p: [0, -0.12, 0], r: [Math.PI / 2, 0, 0], c: C.iron });
      P.add('paint', G.sphere(0.13, 12, 8), { p: [0, -L1, 0], c: C.iron });
      P.build(th);
    }
    const sn = bone('sn' + n, th, [0, -L1, 0]);
    {
      const P = new Parts(0.9);
      P.add('paint', G.lathe([[0.1, 0], [0.18, -0.08], [0.2, -0.24], [0.16, -L2 + 0.04], [0.12, -L2]], 16), { c: C.terra });
      P.add('paint', G.torus(0.19, 0.022, 6, 18), { p: [0, -0.3, 0], r: [Math.PI / 2, 0, 0], c: C.iron });
      P.build(sn);
    }
    const ft = bone('ft' + n, sn, [0, -L2, 0]);
    {
      const P = new Parts(0.9);
      P.add('paint', G.lathe([[0.0, -ANK], [0.2, -ANK], [0.22, -ANK + 0.05], [0.16, -0.01], [0.0, 0.0]], 16), { p: [0, 0, 0.04], s: [1, 1, 1.25], c: C.iron });
      P.add('paint', G.sphere(0.1, 10, 6, 0, TAU, 0, Math.PI / 2), { p: [0, -ANK + 0.04, 0.2], s: [1.4, 0.6, 1], c: C.glazeDk });
      P.build(ft);
    }
  }
  return root;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _s = new THREE.Vector3(1, 1, 1);
const _c1 = new THREE.Color(), _c2 = new THREE.Color();

export class KilnRig extends HeavyRig {
  constructor() {
    super('kiln', buildKiln);
    const B = this.B;
    // fired glaze: glossy, non-metallic (per-instance paint material)
    const m = this.inst.mats.bySlot.paint;
    if (m) { m.roughness = 0.42; m.metalness = 0.02; m.normalScale?.set(0.25, 0.25); }
    this.gait = new Gait({ stride: 0.95, strideK: 0.32, maxStride: 1.9, duty: 0.62, lift: 0.16, offsets: [0, 0.5] });
    this.hitboxes = [
      hb(B.head, 0, 0.02, 0.04, 0.22, 'head'),
      hb(B.torso, 0, 0.42, 0.04, 0.62, 'body'), hb(B.torso, 0, 0.86, -0.04, 0.44, 'body'), hb(B.torso, 0, 1.0, -0.3, 0.2, 'body'),
      hb(B.pelvis, 0, -0.02, 0, 0.42, 'body'),
      hb(B.faL, 0, -FA - 0.2, 0.02, 0.3, 'limb'), hb(B.faR, 0, -FA - 0.2, 0.02, 0.3, 'limb'),
      hb(B.ftL, 0, -0.06, 0.06, 0.2, 'limb'), hb(B.ftR, 0, -0.06, 0.06, 0.2, 'limb'),
    ];
    this.muzzles = [bone('mz', B.faR, [0, -FA - 0.2, 0.25])];
    this.eyes = B.eye;
    this.hookT = -1; this.windW = 0;
    this.embers = this.fx('ember', 40);
    this.puff = this.fx('smoke', 20);
    this.flueT = 0;
    this.deathDuration = 4.0;
  }
  onAttack() {
    this.hookT = 0; this.preW = this.windW;
    const p = this.localPos(this.B.torso, undefined, 0, 0.5, 0.65);
    this.embers.emit(p.x, p.y, p.z, 18, { spread: 1.2, up: 1.5, life: 0.7, color: [1, 0.5, 0.15], jitter: 0.2 });
  }

  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    const moving = a.moving && a.state !== 'windup';
    g.update(dt, moving ? a.speed || 0 : 0);
    for (let i = 0; i < 2; i++) if (g.feet[i].landed) this.onStep?.(i, true);
    const w = g.w, ph = g.p * TAU;
    this.windW = this.hookT >= 0 ? 0 : damp(this.windW, a.state === 'windup' ? smooth(this.windP) : 0, 12, dt);
    const ww = this.windW;
    // hook envelope (from the cocked pose): whip across, follow through, recover
    let hk = 0, cock = ww, rec = 0;
    if (this.hookT >= 0) {
      this.hookT += dt; const u = this.hookT;
      const pre = this.preW > 0.5 ? 0 : 0.18;
      if (u < pre) cock = smooth(u / pre);
      else if (u < pre + 0.14) { hk = easeIn((u - pre) / 0.14); cock = 1 - hk; }
      else if (u < pre + 0.4) hk = 1;
      else if (u < pre + 0.9) { hk = 1; rec = smooth((u - pre - 0.4) / 0.5); }
      else this.hookT = -1;
    }
    const fl = this.flinchAmt(), stun = a.stunned ? 1 : 0;
    const jit = stun ? noise1(t * 17) * 0.06 : 0;
    const hkE = hk * (1 - rec);
    // --- heavy waddle: big lateral sway, rolling torso
    const bob = 0.05 * w * (0.5 + 0.5 * Math.cos(2 * ph));
    B.pelvis.position.set(0.09 * w * Math.sin(ph), HIP_Y - bob - cock * 0.06 - fl * 0.04 - stun * 0.05, 0);
    B.pelvis.rotation.set(0, 0.06 * w * Math.sin(ph), -0.06 * w * Math.sin(ph));
    const breathe = Math.sin(t * 1.4) * 0.02;
    const twist = -cock * 0.55 + hkE * 0.6 + clamp(a.aimYaw || 0, -0.6, 0.6) * 0.4;
    B.torso.rotation.set(0.1 + 0.05 * w + breathe + cock * 0.06 + hkE * 0.12 - fl * 0.25 + jit, twist, 0.05 * w * Math.sin(ph) + jit);
    B.head.rotation.set(-0.08 - hkE * 0.1 + fl * 0.2, -twist * 0.6 + clamp(a.aimYaw || 0, -1, 1) * 0.3 + Math.sin(t * 0.5) * 0.25 * (1 - w) * (1 - cock), jit);
    // --- arms
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1, n = i === 0 ? 'L' : 'R';
      const swing = Math.sin(ph + (i === 0 ? Math.PI : 0)) * 0.45 * w;
      let sx = -0.12 + swing + breathe, sz = s * 0.18, el = -0.25 - 0.15 * w;
      if (n === 'R') { // striking arm: cocked back and out, then hooks across the body
        sx = lerp(sx, 0.55, cock); sz = lerp(sz, -0.75, cock); el = lerp(el, -1.4, cock);
        sx = lerp(sx, -1.45, hkE); sz = lerp(sz, 0.1, hkE); el = lerp(el, -0.35, hkE);
      } else { // guard arm comes up
        sx = lerp(sx, -0.9, cock * 0.8 + hkE * 0.5); el = lerp(el, -1.2, cock * 0.8 + hkE * 0.3); sz = lerp(sz, 0.3, cock);
      }
      sx += fl * 0.35 + jit * 2 + stun * 0.3; el += stun * noise1(t * 13 + i * 3) * 0.2;
      B['sh' + n].rotation.set(sx, 0, sz);
      B['fa' + n].rotation.set(el, 0, 0);
    }
    // --- legs
    const py = B.pelvis.position.y, pz = B.pelvis.position.z;
    for (let i = 0; i < 2; i++) {
      const n = i === 0 ? 'L' : 'R', f = g.feet[i];
      const stance = (i === 0 ? 0.08 : -0.08) * (cock + hkE) + 0.03;
      legIK(B, n, L1, L2, pz, py - 0.08, f.z + stance, ANK + f.y, true, f.planted ? 0 : Math.sin(f.swing * Math.PI) * 0.3, (i === 0 ? 1 : -1) * (0.05 - B.pelvis.position.x * 0.3));
    }
    // --- furnace: breathing glow, flares with the windup/hook; flue puffs
    const fire = 1 + 0.25 * Math.sin(t * 3.1) + 0.15 * noise1(t * 6) + cock * 1.4 + hkE * 0.8;
    this.inst.setGlow(stun ? 0.3 + Math.random() * 1.3 : fire, 'g_hot');
    this.inst.setGlow(stun ? Math.random() * 1.2 : 0.6 + 0.3 * Math.sin(t * 2.3) + cock * 0.9, 'g_orange');
    this.inst.setGlow(stun ? (Math.random() < 0.5 ? 0.2 : 1.3) : 1 + cock * 0.5, 'g_red');
    if (cock > 0.3) {
      this.flueT -= dt;
      if (this.flueT <= 0) { this.flueT = 0.09; const p = this.localPos(B.torso, undefined, 0, 1.2, -0.35); this.puff.emit(p.x, p.y, p.z, 1, { spread: 0.2, up: 1.6, life: 1.2, color: [0.2, 0.18, 0.17], jitter: 0.05 }); if (Math.random() < 0.5) this.embers.emit(p.x, p.y, p.z, 1, { spread: 0.3, up: 2, life: 0.6 }); }
    }
  }

  onDie() {
    this.setupFall(0.7);
    this.fire = this.fx('fire', 40);
    this.smoke = this.fx('smoke', 30);
    this.impacted = false; this.shattered = false;
  }

  _shatter() {
    // fling glazed shards off the torso shell (one instanced mesh, simulated here)
    const B = this.B;
    const mat = this.inst.mats.bySlot.paint;
    this.shards = new THREE.InstancedMesh(shardGeo(), mat, NSHARD);
    this.shards.frustumCulled = false; this.shards.castShadow = true;
    this.root.add(this.shards);
    this.sp = new Float32Array(NSHARD * 3); this.sv = new Float32Array(NSHARD * 3); this.sr = new Float32Array(NSHARD * 3); this.sw = new Float32Array(NSHARD * 3);
    const c = this.localPos(B.torso, undefined, 0, 0.55, 0).clone();
    for (let i = 0; i < NSHARD; i++) {
      const a = Math.random() * TAU, y = 0.1 + Math.random() * 0.9;
      const r = 0.55;
      this.sp[i * 3] = c.x + Math.sin(a) * r; this.sp[i * 3 + 1] = c.y + (y - 0.45); this.sp[i * 3 + 2] = c.z + Math.cos(a) * r;
      this.sv[i * 3] = Math.sin(a) * (1.5 + Math.random() * 2.5) + this._fallDir.x * 1.5; this.sv[i * 3 + 1] = 1.5 + Math.random() * 3; this.sv[i * 3 + 2] = Math.cos(a) * (1.5 + Math.random() * 2.5) + this._fallDir.z * 1.5;
      for (let k = 0; k < 3; k++) { this.sr[i * 3 + k] = Math.random() * TAU; this.sw[i * 3 + k] = (Math.random() - 0.5) * 14; }
      this.shards.setColorAt(i, (i % 3 === 0 ? _c1.setHex(C.terra) : _c1.setHex(C.glaze)).convertSRGBToLinear());
    }
    this.shards.instanceColor.needsUpdate = true;
  }
  _shardStep(dt, sink) {
    for (let i = 0; i < NSHARD; i++) {
      const o = i * 3;
      this.sv[o + 1] -= 16 * dt;
      this.sp[o] += this.sv[o] * dt; this.sp[o + 1] += this.sv[o + 1] * dt; this.sp[o + 2] += this.sv[o + 2] * dt;
      if (this.sp[o + 1] < 0.03) { this.sp[o + 1] = 0.03; this.sv[o + 1] *= -0.25; this.sv[o] *= 0.5; this.sv[o + 2] *= 0.5; for (let k = 0; k < 3; k++) this.sw[o + k] *= 0.5; }
      for (let k = 0; k < 3; k++) this.sr[o + k] += this.sw[o + k] * dt;
      _q.setFromEuler(_e.set(this.sr[o], this.sr[o + 1], this.sr[o + 2]));
      _m.compose(_v.set(this.sp[o], this.sp[o + 1] - sink, this.sp[o + 2]), _q, _s.setScalar(0.8 + (i % 4) * 0.25));
      this.shards.setMatrixAt(i, _m);
    }
    this.shards.instanceMatrix.needsUpdate = true;
  }

  deathUpdate(dt, t) {
    const B = this.B;
    const k = 1 - Math.exp(-dt * 6);
    if (!this.shattered && t > 0.12) {
      this.shattered = true; this._shatter();
      const p = this.localPos(B.torso, undefined, 0, 0.5, 0.6);
      this.fire.emit(p.x, p.y, p.z, 14, { spread: 1.2, up: 1.5, life: 0.8, color: [1, 0.5, 0.15], jitter: 0.3 });
      this.embers.emit(p.x, p.y, p.z, 30, { spread: 2.5, up: 3, life: 1.0 });
      this.wreck.add(B.faL, _v.set(1.8, 1.5, this._fallDir.z), _w.set(2, 3, 1), 0.3);
    }
    // sag to the knees, then pitch over
    B.pelvis.position.y += (0.5 - B.pelvis.position.y) * k * (t < 1.2 ? 1 : 0);
    B.torso.rotation.x += (0.45 - B.torso.rotation.x) * k;
    B.torso.rotation.y += (0 - B.torso.rotation.y) * k;
    B.head.rotation.x += (0.6 - B.head.rotation.x) * k;
    B.shR.rotation.x += (0.2 - B.shR.rotation.x) * k; B.faR.rotation.x += (-0.2 - B.faR.rotation.x) * k;
    for (const n of ['L', 'R']) {
      B['th' + n].rotation.x += (-1.2 - B['th' + n].rotation.x) * k;
      B['sn' + n].rotation.x += (1.9 - B['sn' + n].rotation.x) * k;
    }
    const T0 = 0.55, T1 = 1.3;
    let ang = 0;
    if (t > T0) ang = t < T1 ? easeIn((t - T0) / (T1 - T0)) * 1.3 : 1.3 + Math.sin(Math.min(1, (t - T1) / 0.3) * Math.PI) * 0.06 * Math.exp(-(t - T1) * 3);
    const sink = t > 3.0 ? (t - 3.0) * 1.2 : 0;
    this.topple(this._fallAxis, ang, this._pivot, sink + (t > T0 ? Math.min(0.2, (t - T0) * 0.3) : 0));
    if (this.shards) this._shardStep(dt, sink);
    if (!this.impacted && t >= T1) {
      this.impacted = true; this.onStep?.(3, true);
      const fd = this._fallDir;
      this.wreck.add(B.head, _v.set(fd.x * 2.5, 2.5, fd.z * 2.5 + 0.5), _w.set(4, 3, 2), 0.2);
      const p = this.localPos(B.torso, undefined, 0, 0.5, 0.5);
      this.embers.emit(p.x, Math.max(0.3, p.y), p.z, 30, { spread: 3, up: 2.5, life: 1.0 });
      this.smoke.emit(p.x, 0.5, p.z, 12, { spread: 1, up: 1.2, life: 2.2, color: [0.26, 0.24, 0.22], jitter: 1 });
    }
    if (t > 0.2 && t < 3.0 && Math.random() < dt * 18) {
      const p = this.localPos(B.torso, undefined, (Math.random() - 0.5) * 0.3, 0.5, 0.6);
      this.fire.emit(p.x, Math.max(0.2, p.y), p.z, 1, { spread: 0.3, up: 1.4, life: 0.6, color: [1, 0.45, 0.12], jitter: 0.2 });
    }
    this.inst.setGlow(t < 0.6 ? (Math.random() < 0.5 ? 0.2 : 1.4) : Math.max(0, 1 - (t - 0.6)), 'g_red');
    this.inst.setGlow(Math.max(0.05, 2.2 - t * 0.6), 'g_hot');
    this.inst.setGlow(Math.max(0, 1.5 - t * 0.6), 'g_orange');
    this.inst.setScorch(clamp((t - 0.3) * 0.3, 0, 0.5));
    if (sink) for (const it of this.wreck.items) if (it.rest || t > 3.2) it.obj.position.y -= dt * 1.2;
    if (t > this.deathDuration) this.deathDone = true;
  }

  dispose() {
    if (this.shards) { this.shards.parent?.remove(this.shards); this.shards.dispose(); }
    super.dispose();
  }
}
