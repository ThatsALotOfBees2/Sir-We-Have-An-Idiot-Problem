// "Goliath" assault walker: 3.6 m, boxy slab-armoured cockpit hull on two reverse-jointed (digitigrade) legs with
// clawed bird feet, a sensor head with a triple optic on the roof, twin side-mounted autocannons (drum-fed, muzzle
// brakes; alternate recoil through the burst, muzzles[0] hops to the firing barrel) and an exposed reactor with
// glowing vent slots on the back (weak spot 'rear'). Hull yaws/pitches toward aimYaw/aimPitch.
import * as THREE from 'three';
import { G, Parts, bone, Gait, hb, ik2, clamp, lerp, smooth, damp, spring, easeIn, easeOut, noise1, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';

const C = { sand: 0xb59c6a, sandDk: 0x86704a, steel: 0x50555b, dark: 0x2a2c30, bare: 0x9aa0a4, black: 0x161718, oxide: 0x8a3424 };
const HIP_Y = 1.9, HIP_X = 0.98, L1 = 0.95, L2 = 1.0, L3 = 0.58, TILT = 0.38, TOE = 0.1;

function buildGoliath() {
  const root = new THREE.Group();
  const hips = bone('hips', root, [0, HIP_Y, 0]);
  {
    const P = new Parts(0.7);
    P.add('metal', G.box(1.5, 0.4, 0.9, 0.1), { p: [0, -0.05, 0], c: C.dark });
    P.add('metal', G.cyl(0.42, 0.48, 0.2, 20), { p: [0, 0.16, 0], c: C.steel });
    P.pair('metal', () => G.cyl(0.32, 0.32, 0.3, 18), { p: [0.82, -0.02, 0], r: [0, 0, Math.PI / 2], c: C.steel });
    P.pair('metal', () => G.bolts(0.24, 10, 0.03, 0.04), { p: [0.98, -0.02, 0], r: [0, 0, Math.PI / 2], c: C.bare });
    P.add('paint', G.plate(1.3, 0.3, 0.08, 0.08), { p: [0, -0.1, 0.47], r: [0.2, 0, 0], c: C.sandDk });
    P.build(hips);
  }
  const hull = bone('hull', hips, [0, 0.22, 0]);
  {
    const P = new Parts(0.55);
    const prof = [[-0.85, 0.0], [0.55, -0.06], [1.05, 0.32], [1.02, 0.66], [0.6, 1.05], [-0.7, 1.08], [-0.95, 0.7]];
    P.add('paint', G.extrude(prof, 1.7, 0.08, 2), { r: [0, -Math.PI / 2, 0], c: C.sand });
    // slab armour: cheek plates, roof plate, glacis
    P.pair('paint', () => G.plate(1.5, 0.8, 0.1, 0.14), { p: [0.86, 0.52, 0.05], r: [0, Math.PI / 2, 0], c: C.sandDk });
    P.add('paint', G.plate(1.4, 1.1, 0.08, 0.12), { p: [0, 1.1, -0.05], r: [-Math.PI / 2, 0, 0], c: C.sandDk });
    P.add('paint', G.plate(1.5, 0.5, 0.1, 0.1), { p: [0, 0.18, 0.86], r: [-0.62, 0, 0], c: C.sandDk });
    // visor band (recessed) across the upper glacis
    P.add('metal', G.box(1.3, 0.16, 0.12, 0.03), { p: [0, 0.78, 0.85], r: [0.75, 0, 0], c: C.black });
    P.add('hazard', G.box(1.52, 0.08, 0.05, 0.01), { p: [0, 0.5, 1.02], r: [0.1, 0, 0], c: 0xffffff, uvMul: [7, 1] });
    // rivets on the cheeks
    for (let i = 0; i < 6; i++) for (const y of [0.18, 0.86]) P.pair('metal', () => G.cyl(0.025, 0.025, 0.03, 6), { p: [0.92, y, -0.55 + i * 0.22], r: [0, 0, Math.PI / 2], c: C.bare });
    // gun mount yokes
    P.pair('metal', () => G.box(0.24, 0.34, 0.6, 0.05), { p: [1.0, 0.62, 0.15], c: C.dark });
    P.pair('metal', () => G.cyl(0.14, 0.14, 0.22, 14), { p: [1.08, 0.66, 0.15], r: [0, 0, Math.PI / 2], c: C.steel });
    // reactor housing on the back (exposed core with vent slots + fins)
    P.add('metal', G.box(1.2, 0.25, 0.7, 0.06), { p: [0, 0.18, -1.05], c: C.dark });
    P.add('metal', G.cyl(0.36, 0.36, 0.86, 20), { p: [0, 0.68, -1.05], c: C.bare });
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.2; P.add('metal', G.box(0.04, 0.7, 0.16, 0.01), { p: [Math.sin(a) * 0.42, 0.68, -1.05 + Math.cos(a) * 0.42], r: [0, a, 0], c: C.dark }); }
    P.add('metal', G.cyl(0.42, 0.42, 0.08, 20), { p: [0, 1.13, -1.05], c: C.dark });
    P.add('metal', G.cyl(0.2, 0.24, 0.1, 16), { p: [0, 1.2, -1.05], c: C.black });
    P.pair('metal', () => G.hose([[0.3, 0.95, -0.75], [0.45, 1.05, -0.95], [0.38, 0.9, -1.25]], 0.05, 8), { c: C.black });
    P.pair('metal', () => G.hose([[0.55, 0.3, -0.7], [0.6, 0.55, -0.9], [0.42, 0.5, -1.15]], 0.045, 8), { c: C.oxide });
    // whip antenna + exhaust stubs
    P.add('metal', G.cyl(0.012, 0.018, 0.5, 5), { p: [-0.6, 1.3, -0.55], r: [-0.25, 0, 0.05], c: C.bare });
    P.decal(13, 0.5, 0.5, { p: [0.92, 0.52, -0.25], r: [0, Math.PI / 2, 0] });
    P.decal(3, 0.36, 0.36, { p: [-0.92, 0.52, -0.25], r: [0, -Math.PI / 2, 0] });
    P.build(hull);
    const E = new Parts(1);
    E.add('g_red', G.box(1.2, 0.05, 0.02, 0.005), { p: [0, 0.8, 0.915], r: [0.75, 0, 0] });
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.6; E.add('g_hot', G.box(0.1, 0.62, 0.02, 0.005), { p: [Math.sin(a) * 0.365, 0.68, -1.05 + Math.cos(a) * 0.365], r: [0, a, 0] }); }
    E.add('g_hot', G.cyl(0.16, 0.16, 0.02, 14), { p: [0, 1.26, -1.05] });
    for (const y of [0.42, 0.94]) E.add('g_hot', G.torus(0.37, 0.02, 4, 28), { p: [0, y, -1.05], r: [Math.PI / 2, 0, 0] });
    E.build(hull);
  }
  const head = bone('head', hull, [0, 1.12, 0.42]);
  {
    const P = new Parts(1);
    P.add('metal', G.cyl(0.26, 0.3, 0.12, 16), { p: [0, 0.04, 0], c: C.dark });
    P.add('paint', G.box(0.5, 0.26, 0.42, 0.06), { p: [0, 0.22, 0.02], c: C.sand });
    P.add('metal', G.box(0.44, 0.16, 0.08, 0.03), { p: [0, 0.22, 0.23], c: C.black });
    P.add('metal', G.box(0.06, 0.2, 0.06, 0.01), { p: [0.2, 0.43, -0.1], c: C.steel });
    P.build(head);
    const E = new Parts(1);
    for (const x of [-0.13, 0, 0.13]) E.add('g_red', G.cyl(0.045, 0.045, 0.02, 12), { p: [x, 0.22, 0.272], r: [Math.PI / 2, 0, 0] });
    E.build(head);
  }
  bone('eye', head, [0, 0.22, 0.29]);
  // --- autocannons
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const gun = bone('gun' + n, hull, [s * 1.3, 0.66, 0.15]);
    {
      const P = new Parts(0.8);
      P.add('paint', G.box(0.3, 0.38, 0.86, 0.06), { p: [0, 0, 0.05], c: C.sandDk });
      P.add('metal', G.box(0.32, 0.3, 0.34, 0.05), { p: [0, 0.28, -0.12], c: C.dark }); // ammo drum box
      P.add('metal', G.cyl(0.15, 0.15, 0.3, 16), { p: [0, 0.32, -0.12], r: [0, 0, Math.PI / 2], c: C.steel });
      P.add('hazard', G.box(0.33, 0.05, 0.36, 0.01), { p: [0, 0.18, -0.12], c: 0xffffff, uvMul: [2, 1] });
      P.add('metal', G.hose([[0, 0.2, 0.05], [s * -0.12, 0.3, 0.2], [s * -0.2, 0.05, 0.3]], 0.04, 6), { c: C.black });
      P.add('metal', G.cyl(0.11, 0.13, 0.3, 14), { p: [0, 0, 0.55], r: [Math.PI / 2, 0, 0], c: C.dark });
      P.build(gun);
    }
    const br = bone('barrel' + n, gun, [0, 0, 0.6]);
    {
      const P = new Parts(1.2);
      P.add('metal', G.cyl(0.065, 0.075, 1.45, 12), { p: [0, 0, 0.72], r: [Math.PI / 2, 0, 0], c: C.steel });
      P.add('metal', G.cyl(0.1, 0.1, 0.5, 12), { p: [0, 0, 0.3], r: [Math.PI / 2, 0, 0], c: C.dark });
      for (let i = 0; i < 5; i++) P.add('metal', G.torus(0.085, 0.014, 5, 12), { p: [0, 0, 0.12 + i * 0.09] , c: C.bare });
      P.add('metal', G.box(0.22, 0.14, 0.26, 0.03), { p: [0, 0, 1.5], c: C.dark }); // muzzle brake
      P.pair('metal', () => G.box(0.04, 0.1, 0.18, 0.01), { p: [0.115, 0, 1.5], c: C.black });
      P.build(br);
    }
    const fl = bone('flash' + n, br, [0, 0, 1.66]);
    { const P = new Parts(1); P.add('g_amber', G.cone(0.2, 0.7, 10), { p: [0, 0, 0.35], r: [Math.PI / 2, 0, 0] }); P.pair('g_amber', () => G.cone(0.1, 0.4, 8), { p: [0.2, 0, -0.15], r: [0, 0, -Math.PI / 2] }); P.build(fl); }
  }
  // --- reverse-jointed legs: thigh (knee forward) -> shin (back to the raised ankle) -> tarsus -> clawed foot
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const th = bone('th' + n, hips, [s * HIP_X, -0.02, 0]);
    {
      const P = new Parts(0.8);
      P.add('metal', G.cyl(0.26, 0.26, 0.26, 16), { r: [0, 0, Math.PI / 2], c: C.dark });
      P.add('paint', G.taper(0.36, 0.26, L1 - 0.1, 0.5, 0.32), { p: [s * 0.04, -L1 / 2, 0], c: C.sand, flat: true });
      P.add('paint', G.plate(0.3, 0.6, 0.08, 0.08), { p: [s * 0.2, -0.45, 0], r: [0, s * Math.PI / 2, 0], c: C.sandDk });
      P.add('metal', G.cyl(0.18, 0.18, 0.34, 14), { p: [0, -L1, 0], r: [0, 0, Math.PI / 2], c: C.steel });
      P.add('metal', G.cyl(0.05, 0.05, 0.7, 8), { p: [0, -0.5, -0.2], c: C.bare });
      P.build(th);
    }
    const sn = bone('sn' + n, th, [0, -L1, 0]);
    {
      const P = new Parts(0.8);
      P.add('metal', G.taper(0.24, 0.18, L2 - 0.12, 0.3, 0.2), { p: [0, -L2 / 2, 0], c: C.steel, flat: true });
      P.add('paint', G.plate(0.28, 0.55, 0.08, 0.08), { p: [0, -0.42, -0.16], r: [-0.05, 0, 0], c: C.sand });
      P.add('metal', G.cyl(0.05, 0.05, 0.6, 8), { p: [s * 0.12, -0.5, 0.1], c: C.bare });
      P.add('metal', G.cyl(0.15, 0.15, 0.3, 14), { p: [0, -L2, 0], r: [0, 0, Math.PI / 2], c: C.dark });
      P.build(sn);
    }
    const ta = bone('ta' + n, sn, [0, -L2, 0]);
    {
      const P = new Parts(0.8);
      P.add('metal', G.taper(0.18, 0.15, L3 - 0.06, 0.2, 0.16), { p: [0, -L3 / 2, 0], c: C.dark, flat: true });
      P.add('metal', G.cyl(0.12, 0.12, 0.24, 12), { p: [0, -L3, 0], r: [0, 0, Math.PI / 2], c: C.steel });
      P.build(ta);
    }
    const ft = bone('ft' + n, ta, [0, -L3, 0]);
    {
      const P = new Parts(0.8);
      P.add('metal', G.box(0.34, 0.12, 0.34, 0.04), { p: [0, -TOE + 0.06, 0.02], c: C.dark });
      for (const a of [-0.45, 0, 0.45]) {
        P.add('metal', G.box(0.12, 0.09, 0.46, 0.03), { p: [Math.sin(a) * 0.25, -TOE + 0.045, 0.2 + Math.cos(a) * 0.12], r: [0, a, 0], c: C.steel });
        P.add('metal', G.cone(0.06, 0.18, 6), { p: [Math.sin(a) * 0.4, -TOE + 0.04, 0.35 + Math.cos(a) * 0.2], r: [Math.PI / 2, 0, -a], c: C.bare });
      }
      P.add('metal', G.box(0.12, 0.08, 0.3, 0.03), { p: [0, -TOE + 0.04, -0.25], c: C.steel });
      P.build(ft);
    }
  }
  return root;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class GoliathRig extends HeavyRig {
  constructor() {
    super('goliath', buildGoliath);
    const B = this.B;
    this.gait = new Gait({ stride: 1.7, strideK: 0.35, maxStride: 2.8, duty: 0.6, lift: 0.35, offsets: [0, 0.5] });
    this.hitboxes = [
      hb(B.head, 0, 0.18, 0.02, 0.3, 'head'),
      hb(B.hull, 0, 0.55, 0.35, 0.78, 'body'), hb(B.hull, 0, 0.6, -0.35, 0.72, 'body'),
      hb(B.hull, 0.5, 0.5, 0.0, 0.55, 'body'), hb(B.hull, -0.5, 0.5, 0.0, 0.55, 'body'),
      hb(B.hips, 0, -0.05, 0, 0.55, 'body'),
      hb(B.hull, 0.48, 0.82, 0.55, 0.42, 'body'), hb(B.hull, -0.48, 0.82, 0.55, 0.42, 'body'),
      hb(B.hull, 0.48, 0.3, 0.72, 0.42, 'body'), hb(B.hull, -0.48, 0.3, 0.72, 0.42, 'body'),
      hb(B.hull, 0.55, 0.75, -0.5, 0.45, 'body'), hb(B.hull, -0.55, 0.75, -0.5, 0.45, 'body'),
      hb(B.hull, 0, 0.68, -1.05, 0.48, 'rear'), hb(B.hull, 0, 1.12, -1.05, 0.3, 'rear'),
      hb(B.gunL, 0, 0.1, 0.0, 0.4, 'limb'), hb(B.gunR, 0, 0.1, 0.0, 0.4, 'limb'),
      hb(B.ftL, 0, -0.05, 0.12, 0.3, 'limb'), hb(B.ftR, 0, -0.05, 0.12, 0.3, 'limb'),
    ];
    this.mz = bone('mz', B.barrelR, [0, 0, 1.7]);
    this.muzzles = [this.mz];
    this.eyes = B.eye;
    B.flashL.scale.setScalar(0.001); B.flashR.scale.setScalar(0.001);
    this.rec = [{ x: 0, v: 0 }, { x: 0, v: 0 }]; this.flashT = [-1, -1];
    this.burst = -1; this.shotI = 0; this.side = 1; this.hullYaw = 0; this.gunPitch = 0;
    this.rock = { x: 0, v: 0 };
    this.smoke = this.fx('smoke', 30);
    this.deathDuration = 5.2;
  }
  onAttack() { this.burst = 0; this.shotI = 0; this._fire(); }
  _fire() {
    const B = this.B;
    this.side = 1 - this.side; // alternate barrels
    const n = this.side === 0 ? 'L' : 'R';
    this.rec[this.side].v = -10; this.flashT[this.side] = 0; this.rock.v -= 0.5;
    B['barrel' + n].add(this.mz); // muzzles[0] follows the firing barrel
    const p = this.localPos(B['barrel' + n], undefined, 0, 0, 1.7);
    this.smoke.emit(p.x, p.y, p.z, 4, { spread: 0.5, up: 0.6, life: 1.2, color: [0.35, 0.33, 0.3], jitter: 0.2 });
  }

  animate(dt, a) {
    const B = this.B, g = this.gait, t = this.time;
    const moving = a.moving && a.state !== 'windup';
    g.update(dt, moving ? a.speed || 0 : 0);
    for (let i = 0; i < 2; i++) if (g.feet[i].landed) { this.onStep?.(i, true); this.rock.v += 0.35; }
    const w = g.w, ph = g.p * TAU;
    const fl = this.flinchAmt(), stun = a.stunned ? 1 : 0;
    const jit = stun ? noise1(t * 17) * 0.04 : 0;
    const wind = a.state === 'windup' ? smooth(this.windP) : 0;
    // burst: alternate barrels every burstGap while the burst lasts
    if (this.burst >= 0) {
      this.burst += dt;
      const gap = this.def.attack.burstGap || 0.22, n = (this.def.attack.burst || 1) - 1;
      if (this.shotI < n && this.burst >= (this.shotI + 1) * gap) { this.shotI++; this._fire(); }
      if (this.burst > n * gap + 0.4) this.burst = -1;
    }
    spring(this.rock, 0, 40, 8, dt);
    // --- hips: heavy bob + sway; brace (crouch) on windup / firing
    const firing = this.burst >= 0 ? 1 : 0;
    const bob = 0.1 * w * (0.5 + 0.5 * Math.cos(2 * ph - 0.6));
    const crouch = wind * 0.18 + firing * 0.14 + fl * 0.06 + stun * 0.1;
    B.hips.position.set(0.1 * w * Math.sin(ph), HIP_Y - bob - crouch, 0);
    B.hips.rotation.set(0, 0, -0.04 * w * Math.sin(ph));
    // --- hull: yaws/pitches toward the aim (rate-limited), rocks with steps and recoil
    const aimY = clamp(a.aimYaw || 0, -1.2, 1.2);
    let dy = aimY - this.hullYaw; this.hullYaw += clamp(dy, -1.3 * dt, 1.3 * dt);
    this.gunPitch = damp(this.gunPitch, clamp(a.aimPitch || 0, -0.35, 0.45), 4, dt);
    B.hull.rotation.set(this.rock.x * 0.05 + 0.03 * w * Math.cos(2 * ph) - fl * 0.08 + jit + wind * 0.04, this.hullYaw + jit, 0.04 * w * Math.sin(ph) + jit);
    B.head.rotation.set(-this.gunPitch * 0.5, Math.sin(t * 0.7) * 0.35 * (1 - wind) * (1 - firing) + jit * 3, 0);
    for (let i = 0; i < 2; i++) {
      const n = i === 0 ? 'L' : 'R';
      spring(this.rec[i], 0, 90, 10, dt);
      B['gun' + n].rotation.x = -this.gunPitch + this.rec[i].x * 0.012 + stun * 0.25 + Math.sin(t * 1.3 + i) * 0.02 * (1 - wind);
      B['barrel' + n].position.z = 0.6 + this.rec[i].x * 0.035;
      let fs = 0;
      if (this.flashT[i] >= 0) { this.flashT[i] += dt; fs = Math.max(0, 1 - this.flashT[i] / 0.08); if (this.flashT[i] > 0.12) this.flashT[i] = -1; }
      B['flash' + n].scale.set(fs + 0.001, fs + 0.001, fs * 1.3 + 0.001);
    }
    // --- legs: ankle sits above/behind the foot (tarsus at a fixed lean), 2-bone IK hip -> ankle, knee forward
    const py = B.hips.position.y, px = B.hips.position.x;
    for (let i = 0; i < 2; i++) {
      const n = i === 0 ? 'L' : 'R', s = i === 0 ? 1 : -1, f = g.feet[i];
      const tilt = TILT + (f.planted ? 0 : Math.sin(f.swing * Math.PI) * 0.35);
      const fz = f.z + 0.12 + (i === 0 ? 0.1 : -0.1) * (wind + firing), fy = TOE + f.y;
      const az = fz - Math.sin(tilt) * L3, ay = fy + Math.cos(tilt) * L3;
      const r = ik2(L1, L2, az, ay - (py - 0.02), true);
      B['th' + n].rotation.set(-r.a1, 0, s * 0.03 - px * 0.2 * s);
      B['sn' + n].rotation.x = -(r.a2 - r.a1);
      // tarsus world angle: pointing down and forward by `tilt` -> local = tilt - r.a2
      B['ta' + n].rotation.x = -(tilt - r.a2);
      B['ft' + n].rotation.x = tilt + (f.planted ? 0 : -Math.sin(f.swing * Math.PI) * 0.25);
    }
    this.inst.setGlow(stun ? (Math.random() < 0.5 ? 0.2 : 1.3) : 1 + wind * 0.8, 'g_red');
    this.inst.setGlow(0.9 + 0.25 * Math.sin(t * 3.7) + wind * 0.6 + firing * 0.4, 'g_hot');
  }

  onDie() {
    this.setupFall(1.4);
    this.fire = this.fx('fire', 50);
    this.embers = this.fx('ember', 70);
    this.big = this.fx('smokebig', 20);
    this.impacted = false; this.popped = false;
    this.B.flashL.scale.setScalar(0.001); this.B.flashR.scale.setScalar(0.001);
  }

  deathUpdate(dt, t) {
    const B = this.B;
    const k = 1 - Math.exp(-dt * 5);
    // reactor breach first, then the legs fold and the hull slams down and tips
    if (!this.popped && t > 0.2) {
      this.popped = true;
      const p = this.localPos(B.hull, undefined, 0, 1.0, -1.05);
      this.embers.emit(p.x, p.y, p.z, 50, { spread: 4, up: 6, life: 1.2 });
      this.big.emit(p.x, p.y + 0.4, p.z, 6, { spread: 1, up: 2.5, life: 3, color: [0.25, 0.23, 0.22], jitter: 0.8 });
      this.onStep?.(4, true);
    }
    B.hips.position.y += (0.9 - B.hips.position.y) * k * (t < 1.6 ? 1 : 0);
    B.hull.rotation.x += (0.25 - B.hull.rotation.x) * k;
    for (const n of ['L', 'R']) {
      B['th' + n].rotation.x += (-1.0 - B['th' + n].rotation.x) * k;
      B['sn' + n].rotation.x += (2.2 - B['sn' + n].rotation.x) * k;
      B['ta' + n].rotation.x += (-1.6 - B['ta' + n].rotation.x) * k;
      B['th' + n].rotation.z += ((n === 'L' ? 0.35 : -0.35) - B['th' + n].rotation.z) * k;
    }
    B.gunL.rotation.x += (0.4 - B.gunL.rotation.x) * k;
    const T0 = 0.8, T1 = 1.7;
    let ang = 0;
    if (t > T0) ang = t < T1 ? easeIn((t - T0) / (T1 - T0)) * 0.55 : 0.55 + Math.sin(Math.min(1, (t - T1) / 0.35) * Math.PI) * 0.05 * Math.exp(-(t - T1) * 3);
    const sink = t > 4.3 ? (t - 4.3) * 1.4 : 0;
    this.topple(this._fallAxis, ang, this._pivot, sink + (t > T0 ? Math.min(0.3, (t - T0) * 0.35) : 0));
    if (!this.impacted && t >= T1) {
      this.impacted = true; this.onStep?.(5, true);
      const fd = this._fallDir;
      this.wreck.add(B.gunR, _v.set(fd.x * 2 - 1.5, 3, fd.z * 2), _w.set(2, 3, 1), 0.4);
      this.wreck.add(B.head, _v.set(fd.x * 3, 4.5, fd.z * 3 + 0.5), _w.set(4, 2, 3), 0.3);
      const p = this.localPos(B.hull, undefined, 0, 0.5, 0);
      this.embers.emit(p.x, Math.max(0.4, p.y), p.z, 40, { spread: 4, up: 3.5, life: 1.0 });
      this.big.emit(p.x, 0.8, p.z, 6, { spread: 1.5, up: 1.2, life: 3, color: [0.3, 0.27, 0.24], jitter: 1.5 });
    }
    if (t > 0.25 && t < 4.4) {
      if (Math.random() < dt * 26) { const p = this.localPos(B.hull, undefined, (Math.random() - 0.5) * 0.5, 0.9 + Math.random() * 0.3, -1.05); this.fire.emit(p.x, Math.max(0.3, p.y), p.z, 1, { spread: 0.4, up: 2, life: 0.7, color: [1, 0.45, 0.12], jitter: 0.4 }); }
      if (Math.random() < dt * 6) { const p = this.localPos(B.hull, undefined, 0, 1.2, -1.05); this.big.emit(p.x, Math.max(0.5, p.y), p.z, 1, { spread: 0.5, up: 2.2, life: 3, color: [0.16, 0.15, 0.14], jitter: 0.6 }); }
    }
    this.inst.setGlow(t < 0.8 ? (Math.random() < 0.5 ? 0.2 : 1.4) : Math.max(0, 1 - (t - 0.8)), 'g_red');
    this.inst.setGlow(Math.max(0.1, 2.4 - t * 0.5), 'g_hot');
    this.inst.setScorch(clamp((t - 0.3) * 0.35, 0, 0.6));
    if (sink) for (const it of this.wreck.items) if (it.rest || t > 4.5) it.obj.position.y -= dt * 1.4;
    if (t > this.deathDuration) this.deathDone = true;
  }
}
