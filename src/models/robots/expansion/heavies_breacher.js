// "Breacher" treaded drill rig: 2.8 m, mining-green wedge chassis on two instanced tread loops, a giant fluted
// boring drill on a hydraulic ram arm at the front (idles slowly, spins up hard and rams forward on every attack),
// an armoured operator cab with red optics, and a rear engine block with a glowing turbine intake, radiator and
// twin exhaust stacks (weak spot 'rear'). Death: engine blows, the drill shears off, chassis burns.
import * as THREE from 'three';
import { G, Parts, bone, hb, clamp, lerp, smooth, damp, spring, easeIn, easeOut, noise1, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { Treads, bakeGeo } from './heavies_util.js';

const C = { green: 0x3f7462, greenDk: 0x2b5144, steel: 0x50555b, dark: 0x26292d, bare: 0x9aa0a6, black: 0x151617, tread: 0x353532, yellow: 0xd2a22a, drill: 0x8c9196 };
const TX = 1.12, CZ = 1.15, CY = 0.46, R = 0.42, NLINK = 36, WHEEL_Z = [-0.78, -0.26, 0.26, 0.78], WHEEL_R = 0.27, SPR = 0.36;
const DRILL_L = 1.6;

let GEOS = null;
function sharedGeos() {
  if (GEOS) return GEOS;
  GEOS = {
    link: bakeGeo((P) => {
      P.add('metal', G.sharp(0.5, 0.07, 0.19), { c: C.tread });
      P.add('metal', G.sharp(0.48, 0.05, 0.05), { p: [0, 0.055, 0.03], c: C.tread });
      P.add('metal', G.sharp(0.07, 0.09, 0.1), { p: [0, -0.065, 0], c: C.bare });
    }),
    wheel: bakeGeo((P) => {
      P.add('metal', G.lathe([[0, -0.16], [0.2, -0.16], [WHEEL_R, -0.12], [WHEEL_R, 0.12], [0.2, 0.16], [0, 0.16]], 18), { r: [0, 0, Math.PI / 2], c: C.dark });
      P.add('metal', G.cyl(0.1, 0.1, 0.36, 10), { r: [0, 0, Math.PI / 2], c: C.yellow });
      for (let i = 0; i < 5; i++) { const a = (i / 5) * TAU; P.add('metal', G.cyl(0.03, 0.03, 0.36, 6), { p: [0, Math.cos(a) * 0.16, Math.sin(a) * 0.16], r: [0, 0, Math.PI / 2], c: C.bare }); }
    }),
    sprocket: bakeGeo((P) => {
      P.add('metal', G.cyl(0.32, 0.32, 0.34, 18), { r: [0, 0, Math.PI / 2], c: C.steel });
      for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU; P.add('metal', G.sharp(0.3, 0.1, 0.09), { p: [0, Math.cos(a) * 0.36, Math.sin(a) * 0.36], r: [a, 0, 0], c: C.dark }); }
      P.add('metal', G.cyl(0.13, 0.13, 0.42, 10), { r: [0, 0, Math.PI / 2], c: C.yellow });
    }),
  };
  return GEOS;
}

function buildBreacher() {
  const root = new THREE.Group();
  const hull = bone('hull', root, [0, 0, 0]);
  {
    const P = new Parts(0.55);
    const prof = [[-1.55, 0.42], [1.05, 0.42], [1.38, 0.78], [1.3, 1.36], [0.2, 1.5], [-1.0, 1.5], [-1.6, 1.3]];
    P.add('paint', G.extrude(prof, 1.76, 0.08, 2), { r: [0, -Math.PI / 2, 0], c: C.green });
    // fenders + side skirts over the treads
    P.pair('paint', () => G.box(0.62, 0.06, 3.3, 0.02), { p: [TX, 0.98, -0.05], c: C.greenDk });
    for (let k = 0; k < 3; k++) P.pair('paint', () => G.plate(1.0, 0.42, 0.06, 0.06), { p: [TX + 0.33, 0.72, -0.95 + k * 1.0], r: [0, Math.PI / 2, 0.05], c: k % 2 ? C.green : C.greenDk });
    P.pair('hazard', () => G.box(0.04, 0.08, 3.0, 0.01), { p: [TX + 0.36, 0.5, 0.05], c: 0xffffff, uvMul: [1, 12] });
    // track frames (sprocket axles)
    P.pair('metal', () => G.box(0.16, 0.24, 2.6, 0.04), { p: [TX - 0.24, CY, 0], c: C.dark });
    // front bulldozer-style lip + hydraulic rams for the drill arm
    P.add('metal', G.box(1.6, 0.22, 0.3, 0.05), { p: [0, 0.52, 1.25], r: [-0.4, 0, 0], c: C.dark });
    P.add('hazard', G.box(1.62, 0.1, 0.05, 0.01), { p: [0, 0.6, 1.42], r: [-0.4, 0, 0], c: 0xffffff, uvMul: [8, 1] });
    P.pair('metal', () => G.cyl(0.1, 0.1, 0.7, 12), { p: [0.6, 0.75, 1.15], r: [Math.PI / 2 - 0.2, 0, 0], c: C.steel });
    P.pair('metal', () => G.cyl(0.05, 0.05, 0.6, 8), { p: [0.6, 0.86, 1.55], r: [Math.PI / 2 - 0.2, 0, 0], c: C.bare });
    // roof plates + operator cab (left)
    P.add('paint', G.plate(1.4, 1.0, 0.08, 0.1), { p: [0, 1.52, -0.45], r: [-Math.PI / 2, 0, 0], c: C.greenDk });
    P.add('paint', G.box(0.7, 0.55, 0.8, 0.08), { p: [0.42, 1.78, 0.4], c: C.green });
    P.add('paint', G.taper(0.6, 0.7, 0.14, 0.7, 0.8), { p: [0.42, 2.12, 0.38], c: C.greenDk, flat: true });
    P.add('metal', G.box(0.62, 0.18, 0.06, 0.03), { p: [0.42, 1.86, 0.81], r: [0.2, 0, 0], c: C.black });
    P.add('metal', G.box(0.06, 0.16, 0.5, 0.02), { p: [0.78, 1.86, 0.4], c: C.black });
    P.add('metal', G.box(0.1, 0.22, 0.1, 0.02), { p: [0.2, 2.26, 0.25], c: C.steel });
    P.add('metal', G.cyl(0.08, 0.08, 0.12, 10), { p: [0.6, 2.24, 0.2], c: C.yellow });
    // rear engine block: radiator grille, turbine intake housing, exhaust stacks
    P.add('metal', G.box(1.7, 0.9, 0.55, 0.08), { p: [0, 1.05, -1.6], c: C.dark });
    for (let i = 0; i < 7; i++) P.add('metal', G.box(0.5, 0.04, 0.06, 0.01), { p: [0.55, 0.72 + i * 0.1, -1.89], c: C.bare });
    for (let i = 0; i < 7; i++) P.add('metal', G.box(0.5, 0.04, 0.06, 0.01), { p: [-0.55, 0.72 + i * 0.1, -1.89], c: C.bare });
    P.add('metal', G.cyl(0.4, 0.4, 0.2, 22), { p: [0, 1.05, -1.9], r: [Math.PI / 2, 0, 0], c: C.steel });
    P.add('metal', G.torus(0.4, 0.05, 6, 22), { p: [0, 1.05, -2.0], c: C.yellow });
    P.pair('metal', () => G.cyl(0.13, 0.15, 1.42, 14), { p: [0.68, 2.12, -1.46], r: [-0.15, 0, 0], c: C.steel });
    P.pair('metal', () => G.cyl(0.17, 0.17, 0.08, 14), { p: [0.68, 2.8, -1.565], r: [-0.15, 0, 0], c: C.black });
    P.pair('metal', () => G.torus(0.15, 0.025, 6, 16), { p: [0.68, 1.8, -1.41], r: [Math.PI / 2 - 0.15, 0, 0], c: C.yellow });
    P.pair('metal', () => G.hose([[0.5, 1.4, -1.35], [0.75, 1.55, -0.9], [0.62, 1.2, -0.5]], 0.05, 8), { c: C.black });
    P.add('hazard', G.box(1.72, 0.1, 0.04, 0.01), { p: [0, 1.48, -1.88], c: 0xffffff, uvMul: [8, 1] });
    P.decal(6, 0.5, 0.5, { p: [TX + 0.37, 0.75, -0.4], r: [0, Math.PI / 2, 0.05] });
    P.decal(2, 0.5, 0.5, { p: [-(TX + 0.37), 0.75, -0.4], r: [0, -Math.PI / 2, -0.05] });
    P.build(hull);
    const E = new Parts(1);
    E.add('g_red', G.box(0.5, 0.05, 0.02, 0.005), { p: [0.42, 1.87, 0.84], r: [0.2, 0, 0] });
    E.add('g_red', G.box(0.02, 0.05, 0.36, 0.005), { p: [0.81, 1.87, 0.4] });
    E.add('g_hot', G.cyl(0.34, 0.34, 0.02, 22), { p: [0, 1.05, -1.82], r: [Math.PI / 2, 0, 0] });
    E.pair('g_hot', () => G.cyl(0.13, 0.13, 0.02, 12), { p: [0.68, 2.845, -1.572], r: [-0.15, 0, 0] });
    E.pair('g_orange', () => G.box(0.46, 0.66, 0.02, 0.005), { p: [0.55, 1.02, -1.875] });
    E.build(hull);
  }
  bone('eye', hull, [0.42, 1.87, 0.86]);
  // turbine fan (spins) in the intake
  const fan = bone('fan', hull, [0, 1.05, -2.02]);
  {
    const P = new Parts(1.5);
    for (let i = 0; i < 7; i++) { const a = (i / 7) * TAU; P.add('metal', G.box(0.06, 0.32, 0.02, 0.005), { p: [Math.sin(a) * 0.17, Math.cos(a) * 0.17, 0], r: [0, 0.5, -a], c: C.dark }); }
    P.add('metal', G.cone(0.1, 0.12, 12), { p: [0, 0, -0.04], r: [-Math.PI / 2, 0, 0], c: C.yellow });
    P.build(fan);
  }
  // drill arm (slides forward on the ram) + spinning drill
  const arm = bone('arm', hull, [0, 0.98, 1.32]);
  {
    const P = new Parts(0.8);
    P.add('metal', G.cyl(0.66, 0.72, 0.42, 24), { p: [0, 0, 0.12], r: [Math.PI / 2, 0, 0], c: C.greenDk });
    P.add('metal', G.bolts(0.6, 14, 0.035, 0.05), { p: [0, 0, 0.34], r: [Math.PI / 2, 0, 0], c: C.bare });
    P.add('metal', G.torus(0.7, 0.05, 6, 28), { p: [0, 0, -0.06], c: C.yellow });
    P.add('metal', G.box(0.9, 0.5, 0.5, 0.06), { p: [0, 0, -0.18], c: C.dark });
    P.add('hazard', G.box(0.06, 0.6, 0.44, 0.01), { p: [0.66, 0, 0.12], c: 0xffffff, uvMul: [1, 3] });
    P.add('hazard', G.box(0.06, 0.6, 0.44, 0.01), { p: [-0.66, 0, 0.12], c: 0xffffff, uvMul: [1, 3] });
    P.build(arm);
  }
  const drill = bone('drill', arm, [0, 0, 0.36]);
  {
    const P = new Parts(1);
    P.add('metal', G.cone(0.58, DRILL_L, 20), { p: [0, 0, DRILL_L / 2], r: [Math.PI / 2, 0, 0], c: C.drill });
    P.add('metal', G.cyl(0.6, 0.6, 0.12, 20), { p: [0, 0, 0.04], r: [Math.PI / 2, 0, 0], c: C.steel });
    // two helical flutes + carbide teeth along them
    for (const ph of [0, Math.PI]) {
      const pts = [];
      for (let i = 0; i <= 16; i++) { const u = i / 16, z = 0.08 + u * (DRILL_L - 0.15), r = 0.6 * (1 - z / DRILL_L) + 0.04, a = ph + u * TAU * 1.6; pts.push([Math.cos(a) * r, Math.sin(a) * r, z]); }
      P.add('metal', G.tube(pts, 0.045, 48, 6), { c: C.yellow });
      for (let i = 1; i < 16; i += 3) { const [x, y, z] = pts[i]; P.add('metal', G.box(0.09, 0.09, 0.09, 0.02), { p: [x * 1.08, y * 1.08, z], r: [0, 0, Math.atan2(y, x)], c: C.bare }); }
    }
    P.add('metal', G.cone(0.08, 0.25, 8), { p: [0, 0, DRILL_L + 0.06], r: [Math.PI / 2, 0, 0], c: C.bare });
    P.build(drill);
  }
  return root;
}

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class BreacherRig extends HeavyRig {
  constructor() {
    super('breacher', buildBreacher);
    const B = this.B;
    const g = sharedGeos();
    const gear = new THREE.Group(); B.hull.add(gear);
    this.treads = new Treads(gear, this.inst.mats.bySlot.metal, { tx: TX, cz: CZ, cy: CY, r: R, nlink: NLINK, wheelZ: WHEEL_Z, wheelR: WHEEL_R, wheelY: CY - R + WHEEL_R + 0.04, sprR: SPR, linkGeo: g.link, wheelGeo: g.wheel, sprocketGeo: g.sprocket });
    this.hitboxes = [
      hb(B.hull, 0.42, 1.88, 0.42, 0.46, 'head'),
      hb(B.hull, 0, 1.0, 0.45, 0.85, 'body'), hb(B.hull, 0, 1.05, -0.6, 0.85, 'body'),
      hb(B.hull, TX, 0.5, 0.75, 0.55, 'body'), hb(B.hull, -TX, 0.5, 0.75, 0.55, 'body'),
      hb(B.hull, TX, 0.5, -0.5, 0.55, 'body'), hb(B.hull, -TX, 0.5, -0.5, 0.55, 'body'),
      hb(B.hull, TX, 0.45, 1.35, 0.45, 'limb'), hb(B.hull, -TX, 0.45, 1.35, 0.45, 'limb'),
      hb(B.hull, TX, 0.45, -1.4, 0.45, 'limb'), hb(B.hull, -TX, 0.45, -1.4, 0.45, 'limb'),
      hb(B.hull, 0, 1.05, -1.72, 0.58, 'rear'), hb(B.hull, 0.68, 2.1, -1.45, 0.25, 'rear'), hb(B.hull, -0.68, 2.1, -1.45, 0.25, 'rear'),
      hb(B.hull, 0.68, 2.68, -1.55, 0.25, 'rear'), hb(B.hull, -0.68, 2.68, -1.55, 0.25, 'rear'),
      hb(B.hull, 0.62, 1.02, -1.75, 0.45, 'rear'), hb(B.hull, -0.62, 1.02, -1.75, 0.45, 'rear'),
      hb(B.hull, 1.2, 0.85, 1.0, 0.45, 'body'), hb(B.hull, -1.2, 0.85, 1.0, 0.45, 'body'), hb(B.hull, 1.2, 0.85, 0, 0.45, 'body'), hb(B.hull, -1.2, 0.85, 0, 0.45, 'body'),
      hb(B.hull, 1.2, 0.85, -1.0, 0.45, 'body'), hb(B.hull, -1.2, 0.85, -1.0, 0.45, 'body'), hb(B.hull, 0, 1.45, -1.1, 0.5, 'body'),
      hb(B.arm, 0, 0, 0.1, 0.72, 'body'),
      hb(B.drill, 0, 0, 0.5, 0.55, 'body'), hb(B.drill, 0, 0, 1.15, 0.36, 'body'),
    ];
    this.muzzles = [bone('mz', B.drill, [0, 0, DRILL_L + 0.1])];
    this.eyes = B.eye;
    this.spin = 0; this.spinV = 1.2; this.ramT = -1; this.prevYaw = null; this.prevSpeed = 0;
    this.rock = { x: 0, v: 0 }; this.exT = 0;
    this.sparks = this.fx('spark', 50);
    this.smoke = this.fx('smoke', 24);
    this.deathDuration = 5.0;
  }
  onAttack() {
    this.ramT = 0; this.rock.v -= 0.8;
    const p = this.localPos(this.B.drill, undefined, 0, 0, DRILL_L);
    this.sparks.emit(p.x, p.y, p.z, 14, { spread: 3, up: 2.5, life: 0.45, color: [1, 0.75, 0.35], jitter: 0.3 });
    if (Math.random() < 0.5) this.smoke.emit(p.x, p.y - 0.3, p.z, 2, { spread: 0.6, up: 0.6, life: 1.2, color: [0.45, 0.42, 0.38], jitter: 0.3 });
  }

  animate(dt, a) {
    const B = this.B, t = this.time;
    const v = a.moving ? a.speed || 0 : 0;
    const yaw = this.root.rotation.y;
    let wy = 0;
    if (this.prevYaw != null) { let d = yaw - this.prevYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); wy = clamp(d / Math.max(dt, 1e-4), -2, 2); }
    this.prevYaw = yaw;
    this.treads.update((v - wy * TX) * dt, (v + wy * TX) * dt);
    const stun = a.stunned ? 1 : 0, fl = this.flinchAmt();
    // drill: idles slowly, spools up on windup, screams while attacking (attack() fires every ~0.45 s)
    let ram = 0;
    if (this.ramT >= 0) { this.ramT += dt; const u = this.ramT; ram = u < 0.08 ? easeOut(u / 0.08) : u < 0.3 ? 1 - smooth((u - 0.08) / 0.22) : 0; if (u > 0.9) this.ramT = -1; }
    const hot = a.state === 'attack' || a.state === 'windup' || this.ramT >= 0;
    const target = stun ? 0.5 * Math.random() : hot ? 26 : v > 0.1 ? 4 : 1.4;
    this.spinV = damp(this.spinV, target, hot ? 6 : 1.5, dt);
    this.spin += this.spinV * dt;
    B.drill.rotation.z = this.spin;
    B.drill.position.z = 0.36 + ram * 0.35;
    B.arm.position.z = 1.32 + ram * 0.25;
    B.arm.rotation.x = -0.05 + Math.sin(t * 0.9) * 0.02 + (hot ? Math.sin(t * 47) * 0.006 : 0) + stun * 0.15;
    B.fan.rotation.z += dt * (8 + v * 6 + (hot ? 10 : 0));
    // chassis: engine shimmy, pitch on acceleration/ram, drill torque roll
    const accel = (v - this.prevSpeed) / Math.max(dt, 1e-4); this.prevSpeed = v;
    spring(this.rock, clamp(-accel * 0.03, -0.05, 0.05), 30, 6, dt);
    const rumble = 0.004 + (v > 0.1 ? 0.006 : 0) + (hot ? 0.006 : 0);
    B.hull.position.y = Math.sin(t * 36) * rumble * 0.6 + (v > 0.1 ? Math.sin(this.treads.off[0] * 8) * 0.008 : 0);
    B.hull.rotation.set(this.rock.x + Math.sin(t * 29) * rumble * 0.4 - fl * 0.04, 0, (hot ? 0.012 : 0) + (stun ? noise1(t * 20) * 0.02 : 0) + clamp(wy * v * 0.02, -0.04, 0.04));
    this.inst.setGlow(stun ? Math.random() * 1.4 : 1 + (hot ? 0.4 : 0), 'g_red');
    this.inst.setGlow(0.9 + 0.2 * Math.sin(t * 6) + (hot ? 0.6 : 0) + v * 0.1, 'g_hot');
    this.inst.setGlow(0.8 + (hot ? 0.6 : 0), 'g_orange');
    // stack exhaust puffs only while drilling (attack bursts)
    if (hot) {
      this.exT -= dt;
      if (this.exT <= 0) { this.exT = 0.18; for (const s of [1, -1]) { const p = this.localPos(B.hull, undefined, s * 0.68, 2.86, -1.58); this.smoke.emit(p.x, p.y, p.z, 1, { spread: 0.2, up: 1.4, life: 1.2, color: [0.2, 0.19, 0.18], jitter: 0.06 }); } }
    }
  }

  onDie() {
    this.setupFall(1.6);
    this.fire = this.fx('fire', 50);
    this.embers = this.fx('ember', 70);
    this.big = this.fx('smokebig', 20);
    this.popped = false; this.sheared = false;
  }

  deathUpdate(dt, t) {
    const B = this.B;
    this.spinV = damp(this.spinV, 0, 2, dt); this.spin += this.spinV * dt; B.drill.rotation.z = this.spin;
    if (!this.popped && t > 0.2) {
      this.popped = true; this.onStep?.(4, true);
      const p = this.localPos(B.hull, undefined, 0, 1.3, -1.7);
      this.embers.emit(p.x, p.y, p.z, 60, { spread: 4, up: 6, life: 1.2 });
      this.big.emit(p.x, p.y + 0.5, p.z, 8, { spread: 1.2, up: 2.5, life: 3, color: [0.25, 0.23, 0.22], jitter: 1 });
      this.wreck.add(B.fan, _v.set(0, 3, -4), _w.set(6, 2, 1), 0.3);
    }
    if (!this.sheared && t > 0.7) {
      this.sheared = true;
      this.wreck.add(B.drill, _v.set((Math.random() - 0.5) * 1.5, 1.2, 1.5), _w.set(2.5, 0.5, 6), 0.55, { bounce: 0.2 });
      const p = this.localPos(B.arm, undefined, 0, 0, 0.4);
      this.embers.emit(p.x, p.y, p.z, 30, { spread: 2.5, up: 3, life: 0.8, color: [1, 0.7, 0.3] });
    }
    // chassis nose-dives onto the drill lip, slight roll, then sinks
    const sag = easeIn(clamp(t / 0.9, 0, 1));
    B.hull.rotation.x = damp(B.hull.rotation.x, 0.07, 3, dt);
    B.hull.rotation.z = damp(B.hull.rotation.z, 0.06 * Math.sign(this._fallDir.x || 1), 3, dt);
    B.arm.rotation.x = damp(B.arm.rotation.x, 0.35, 3, dt);
    const sink = t > 4.0 ? (t - 4.0) * 1.4 : 0;
    B.hull.position.y = -sag * 0.1 - sink;
    if (t > 0.3 && t < 4.2) {
      if (Math.random() < dt * 26) { const p = this.localPos(B.hull, undefined, (Math.random() - 0.5) * 1.2, 1.5, -1.4 + Math.random() * 0.6); this.fire.emit(p.x, p.y, p.z, 1, { spread: 0.4, up: 2, life: 0.7, color: [1, 0.45, 0.12], jitter: 0.5 }); }
      if (Math.random() < dt * 7) { const p = this.localPos(B.hull, undefined, 0, 1.8, -1.3); this.big.emit(p.x, p.y, p.z, 1, { spread: 0.5, up: 2.4, life: 3, color: [0.16, 0.15, 0.14], jitter: 0.8 }); }
    }
    this.inst.setGlow(Math.max(0, 1 - t * 2), 'g_red');
    this.inst.setGlow(Math.max(0.1, 2.2 - t * 0.45), 'g_hot');
    this.inst.setGlow(Math.max(0, 1.5 - t * 0.5), 'g_orange');
    this.inst.setScorch(clamp(t * 0.4, 0, 0.65));
    if (sink) for (const it of this.wreck.items) it.obj.position.y -= dt * 1.4;
    if (t > this.deathDuration) this.deathDone = true;
  }
}
