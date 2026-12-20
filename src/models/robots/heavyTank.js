// "Juggernaut" tank: tracked siege tank. Instanced tread links run around the sprocket/idler loop and road
// wheels spin, both driven by ground speed (+ differential steering from the yaw rate). Turret yaws to
// aimYaw, gun pitches to aimPitch, cannon recoils on attack. Glowing radiator at the back = 'rear' weak spot.
import * as THREE from 'three';
import { G, Parts, bone, hb, clamp, lerp, smooth, damp, spring, easeIn, noise1, TAU } from './heavyKit.js';
import { HeavyRig } from './heavyRig.js';

const C = { olive: 0x5d6447, oliveDk: 0x434a34, steel: 0x4a4f55, dark: 0x26292d, bare: 0x8a9096, black: 0x151617, tread: 0x3a3a38 };
const TX = 1.36, CZ = 1.95, CY = 0.56, R = 0.5, NLINK = 40;
const PERIM = 4 * CZ + TAU * R;
const WHEEL_Z = [-1.3, -0.65, 0, 0.65, 1.3], WHEEL_R = 0.3;

let LINK_GEO = null, WHEEL_GEO = null, SPROCKET_GEO = null;
function bake(fn) {
  const tmp = new THREE.Group(); const P = new Parts(2); fn(P); P.build(tmp);
  const g = tmp.children[0].geometry; g.userData.shared = true; return g;
}
function sharedGeos() {
  if (LINK_GEO) return;
  LINK_GEO = bake((P) => {
    P.add('metal', G.sharp(0.66, 0.07, 0.24), { c: C.tread });
    P.add('metal', G.sharp(0.64, 0.06, 0.06), { p: [0, 0.055, 0.03], c: C.tread });
    P.add('metal', G.sharp(0.08, 0.1, 0.12), { p: [0, -0.07, 0], c: C.bare });
  });
  WHEEL_GEO = bake((P) => {
    P.add('metal', G.lathe([[0, -0.2], [0.24, -0.2], [WHEEL_R, -0.16], [WHEEL_R, 0.16], [0.24, 0.2], [0.0, 0.2]], 20), { r: [0, 0, Math.PI / 2], c: C.dark });
    P.add('metal', G.cyl(0.12, 0.12, 0.44, 10), { r: [0, 0, Math.PI / 2], c: C.steel });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; P.add('metal', G.cyl(0.035, 0.035, 0.44, 6), { p: [0, Math.cos(a) * 0.18, Math.sin(a) * 0.18], r: [0, 0, Math.PI / 2], c: C.bare }); }
  });
  SPROCKET_GEO = bake((P) => {
    P.add('metal', G.cyl(0.4, 0.4, 0.4, 20), { r: [0, 0, Math.PI / 2], c: C.steel });
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; P.add('metal', G.sharp(0.36, 0.12, 0.1), { p: [0, Math.cos(a) * 0.44, Math.sin(a) * 0.44], r: [a, 0, 0], c: C.dark }); }
    P.add('metal', G.cyl(0.16, 0.16, 0.48, 12), { r: [0, 0, Math.PI / 2], c: C.bare });
  });
}

function buildTank() {
  const root = new THREE.Group();
  const hull = bone('hull', root, [0, 0.7, 0]);
  {
    const P = new Parts(0.55);
    const prof = [[-2.25, -0.25], [1.7, -0.3], [2.35, 0.15], [2.1, 0.6], [-2.05, 0.68], [-2.35, 0.3]];
    P.add('paint', G.extrude(prof, 2.2, 0.08, 2), { r: [0, -Math.PI / 2, 0], c: C.olive });
    // fenders over the tracks
    P.pair('paint', () => G.box(0.78, 0.06, 4.6, 0.02), { p: [TX, 0.46, 0], c: C.oliveDk });
    // side skirts (4 hinged panels each side)
    for (let k = 0; k < 4; k++) {
      P.pair('paint', () => G.plate(1.08, 0.52, 0.06, 0.06), { p: [TX + 0.42, 0.16, -1.68 + k * 1.12], r: [0, Math.PI / 2, 0.06], c: k % 2 ? C.olive : C.oliveDk });
      P.pair('metal', () => G.cyl(0.03, 0.03, 0.03, 6), { p: [TX + 0.46, 0.34, -1.68 + k * 1.12 - 0.4], r: [0, 0, Math.PI / 2], c: C.bare });
      P.pair('metal', () => G.cyl(0.03, 0.03, 0.03, 6), { p: [TX + 0.46, 0.34, -1.68 + k * 1.12 + 0.4], r: [0, 0, Math.PI / 2], c: C.bare });
    }
    P.pair('hazard', () => G.box(0.04, 0.08, 4.4, 0.01), { p: [TX + 0.455, -0.06, 0], c: 0xffffff, uvMul: [1, 14] });
    // glacis details
    P.add('paint', G.plate(1.9, 0.5, 0.1, 0.1), { p: [0, 0.36, 2.18], r: [-0.95, 0, 0], c: C.oliveDk });
    P.add('hazard', G.box(2.0, 0.08, 0.06, 0.01), { p: [0, 0.12, 2.32], r: [-0.6, 0, 0], c: 0xffffff, uvMul: [8, 1] });
    P.pair('metal', () => G.box(0.22, 0.16, 0.2, 0.04), { p: [0.75, -0.1, 2.3], c: C.dark });
    P.pair('metal', () => G.torus(0.08, 0.03, 6, 12), { p: [0.45, -0.2, 2.38], c: C.bare });
    // engine deck + radiator (rear)
    P.add('metal', G.box(1.8, 0.1, 1.3, 0.03), { p: [0, 0.69, -1.4], c: C.dark });
    for (let i = 0; i < 7; i++) P.add('metal', G.box(1.6, 0.04, 0.06, 0.01), { p: [0, 0.75, -1.95 + i * 0.18], c: C.steel });
    P.add('metal', G.box(1.6, 0.6, 0.12, 0.04), { p: [0, 0.28, -2.32], c: C.black });
    for (let i = 0; i < 6; i++) P.add('metal', G.box(1.5, 0.04, 0.08, 0.01), { p: [0, 0.06 + i * 0.09, -2.39], c: C.bare });
    P.pair('metal', () => G.cyl(0.1, 0.1, 0.5, 12), { p: [0.95, 0.55, -2.25], r: [0.5, 0, 0], c: C.dark });
    P.pair('metal', () => G.box(0.4, 0.3, 0.3, 0.05), { p: [1.0, 0.65, -2.0], c: C.steel });
    // jerry cans + tow cable
    P.pair('paint', () => G.box(0.18, 0.4, 0.3, 0.03), { p: [1.1, 0.75, 1.5], c: C.oliveDk });
    P.add('dark', G.hose([[-0.8, 0.72, 1.2], [-0.4, 0.74, 0.9], [0.2, 0.73, 1.1], [0.7, 0.72, 0.85]], 0.035, 12), { c: C.black });
    P.decal(7, 0.4, 0.4, { p: [0, 0.69, 0.6], r: [-Math.PI / 2, 0, 0] });
    P.decal(13, 0.5, 0.5, { p: [TX + 0.455, 0.18, 0.9], r: [0, Math.PI / 2, 0.06] });
    P.decal(10, 0.5, 0.3, { p: [-(TX + 0.455), 0.18, 0.9], r: [0, -Math.PI / 2, -0.06] });
    P.build(hull);
    const E = new Parts(1);
    E.add('g_hot', G.box(1.48, 0.5, 0.02, 0.005), { p: [0, 0.28, -2.37] });
    E.pair('g_red', () => G.cyl(0.07, 0.07, 0.04, 12), { p: [0.75, -0.08, 2.41], r: [Math.PI / 2, 0, 0] });
    E.pair('g_hot', () => G.cyl(0.08, 0.08, 0.02, 10), { p: [0.95, 0.77, -2.12], r: [0.5, 0, 0] });
    E.build(hull);
  }
  // track frames (sprocket/idler axles live here; links + wheels are instanced at runtime)
  for (const s of [1, -1]) {
    const P = new Parts(0.6);
    P.add('metal', G.box(0.18, 0.3, 3.8, 0.04), { p: [s * (TX - 0.28), CY - 0.75, 0], c: C.dark });
    for (const z of WHEEL_Z) P.add('metal', G.box(0.1, 0.36, 0.12, 0.02), { p: [s * (TX - 0.3), 0.44 - 0.7 + 0.15, z], r: [0.4, 0, 0], c: C.steel });
    P.build(hull);
  }
  const tur = bone('turret', hull, [0, 0.68, -0.2]);
  {
    const P = new Parts(0.6);
    const plan = [[-0.9, -1.25], [0.9, -1.25], [1.15, -0.2], [0.85, 0.95], [0.35, 1.38], [-0.35, 1.38], [-0.85, 0.95], [-1.15, -0.2]];
    P.add('paint', G.extrude(plan.map(([x, z]) => [x, -z]), 0.6, 0.08, 2), { p: [0, 0.32, 0], r: [-Math.PI / 2, 0, 0], c: C.olive });
    P.add('paint', G.extrude(plan.map(([x, z]) => [x * 0.86, -z * 0.86]), 0.12, 0.04), { p: [0, 0.66, -0.05], r: [-Math.PI / 2, 0, 0], c: C.oliveDk });
    P.add('metal', G.cyl(1.0, 1.05, 0.12, 24), { p: [0, 0.02, 0], c: C.dark });
    // bustle rack
    P.add('metal', G.box(1.7, 0.05, 0.55, 0.02), { p: [0, 0.35, -1.45], c: C.dark });
    P.pair('metal', () => G.box(0.05, 0.35, 0.55, 0.01), { p: [0.84, 0.5, -1.45], c: C.dark });
    P.add('paint', G.box(0.6, 0.3, 0.42, 0.04), { p: [-0.4, 0.53, -1.45], c: C.oliveDk });
    P.add('dark', G.box(0.55, 0.26, 0.4, 0.08), { p: [0.35, 0.51, -1.45], c: 0x3c3a30 });
    // smoke dischargers
    for (const s of [1, -1]) for (let i = 0; i < 3; i++) P.add('metal', G.cyl(0.06, 0.06, 0.26, 8), { p: [s * (0.98 - i * 0.05), 0.55 + i * 0.03, 0.5 + i * 0.13], r: [-0.5, 0, s * -0.6], c: C.dark });
    // sensor mast (eyes)
    P.add('metal', G.cyl(0.05, 0.06, 0.5, 8), { p: [0.55, 0.95, -0.45], c: C.steel });
    P.add('metal', G.box(0.36, 0.22, 0.26, 0.05), { p: [0.55, 1.2, -0.42], c: C.dark });
    P.add('metal', G.cyl(0.01, 0.015, 1.2, 4), { p: [-0.7, 1.25, -1.0], c: C.bare });
    // commander hatch
    P.add('metal', G.cyl(0.32, 0.34, 0.12, 18), { p: [-0.45, 0.72, -0.35], c: C.steel });
    P.add('hazard', G.box(0.06, 0.12, 1.1, 0.01), { p: [1.02, 0.36, 0.25], r: [0, -0.27, 0], c: 0xffffff, uvMul: [1, 6] });
    P.decal(13, 0.45, 0.45, { p: [-1.03, 0.36, -0.4], r: [0, -Math.PI / 2 - 0.05, 0] });
    P.decal(5, 0.4, 0.4, { p: [1.03, 0.36, -0.4], r: [0, Math.PI / 2 + 0.05, 0] });
    P.build(tur);
    const E = new Parts(1);
    E.add('g_red', G.box(0.26, 0.06, 0.02, 0.005), { p: [0.55, 1.22, -0.285] });
    E.add('g_red', G.cyl(0.05, 0.05, 0.02, 12), { p: [0.55, 1.14, -0.285], r: [Math.PI / 2, 0, 0] });
    // angled sensor slits on the turret cheeks
    E.pair('g_red', () => G.box(0.38, 0.035, 0.02, 0.005), { p: [0.6, 0.52, 1.17], r: [0, 0.71, 0] });
    E.pair('g_red', () => G.box(0.24, 0.035, 0.02, 0.005), { p: [0.66, 0.44, 1.1], r: [0, 0.71, 0] });
    E.build(tur);
  }
  bone('eye', tur, [0.55, 1.2, -0.27]);
  const gun = bone('gun', tur, [0, 0.36, 1.22]);
  {
    const P = new Parts(0.8);
    P.add('metal', G.box(0.9, 0.46, 0.5, 0.1), { p: [0, 0, 0.05], c: C.steel });
    P.add('paint', G.plate(0.95, 0.5, 0.12, 0.12), { p: [0, 0, 0.3], c: C.oliveDk });
    P.add('metal', G.cyl(0.04, 0.04, 0.4, 8), { p: [0.32, -0.05, 0.45], r: [Math.PI / 2, 0, 0], c: C.dark });
    P.build(gun);
  }
  const barrel = bone('barrel', gun, [0, 0, 0.3]);
  {
    const P = new Parts(1.2);
    P.add('metal', G.cyl(0.11, 0.13, 2.4, 16), { p: [0, 0, 1.25], r: [Math.PI / 2, 0, 0], c: C.steel });
    P.add('metal', G.capsule(0.17, 0.4, 4, 14), { p: [0, 0, 1.4], r: [Math.PI / 2, 0, 0], c: C.dark });
    for (const z of [0.4, 0.8, 2.0]) P.add('metal', G.cyl(0.15, 0.15, 0.12, 14), { p: [0, 0, z], r: [Math.PI / 2, 0, 0], c: C.oliveDk });
    P.add('metal', G.box(0.36, 0.24, 0.42, 0.05), { p: [0, 0, 2.55], c: C.dark });
    P.pair('metal', () => G.box(0.06, 0.2, 0.3, 0.01), { p: [0.19, 0, 2.58], c: C.black });
    P.build(barrel);
    const E = new Parts(1);
    E.add('g_amber', G.torus(0.11, 0.025, 6, 16), { p: [0, 0, 2.77] });
    E.build(barrel);
  }
  const flash = bone('flash', barrel, [0, 0, 2.8]);
  { const P = new Parts(1); P.add('g_amber', G.cone(0.38, 1.2, 12), { p: [0, 0, 0.6], r: [Math.PI / 2, 0, 0] }); P.add('g_white', G.sphere(0.26, 10, 8), {}); P.pair('g_amber', () => G.cone(0.18, 0.7, 8), { p: [0.4, 0, 0.0], r: [0, 0, -Math.PI / 2] }); P.build(flash); }
  return root;
}

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1), _x = new THREE.Vector3(1, 0, 0);
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

/** Point on the track loop at arc length u (0..PERIM): writes {z, y, a} (a = rotation about X for the link). */
function loop(u, out) {
  u = ((u % PERIM) + PERIM) % PERIM;
  const L = 2 * CZ, A = Math.PI * R;
  if (u < L) { out.z = CZ - u; out.y = CY - R; out.a = Math.PI; return out; }
  u -= L;
  if (u < A) { const f = u / R; out.z = -CZ - R * Math.sin(f); out.y = CY - R * Math.cos(f); out.a = Math.atan2(-Math.sin(f), -Math.cos(f)); return out; }
  u -= A;
  if (u < L) { out.z = -CZ + u; out.y = CY + R; out.a = 0; return out; }
  u -= L;
  const f = u / R; out.z = CZ + R * Math.sin(f); out.y = CY + R * Math.cos(f); out.a = Math.atan2(Math.sin(f), Math.cos(f));
  return out;
}
const _lp = { z: 0, y: 0, a: 0 };

export class TankRig extends HeavyRig {
  constructor() {
    super('tank', buildTank);
    sharedGeos();
    const B = this.B;
    const metal = this.inst.mats.bySlot.metal;
    // tracks/wheels sit in a `running gear` group under hull space (y relative to ground)
    const gear = new THREE.Group(); gear.position.y = -0.7; B.hull.add(gear);
    this.links = new THREE.InstancedMesh(LINK_GEO, metal, NLINK * 2);
    this.wheels = new THREE.InstancedMesh(WHEEL_GEO, metal, WHEEL_Z.length * 2);
    this.sprockets = new THREE.InstancedMesh(SPROCKET_GEO, metal, 4);
    for (const m of [this.links, this.wheels, this.sprockets]) { m.castShadow = true; m.receiveShadow = true; gear.add(m); m.frustumCulled = false; }
    this.trackOff = [0, 0]; this.wheelRot = [0, 0];
    this._updateGear(true);
    this.hitboxes = [
      hb(B.hull, 0, 0.25, -2.25, 0.62, 'rear'),
      hb(B.turret, 0, 0.35, 0.15, 1.0, 'body'),
      hb(B.hull, 0, 0.2, 1.05, 1.05, 'body'),
      hb(B.hull, 0, 0.2, -0.85, 1.05, 'body'),
      hb(B.hull, TX, -0.2, 1.1, 0.62, 'body'), hb(B.hull, -TX, -0.2, 1.1, 0.62, 'body'),
      hb(B.hull, TX, -0.2, -1.1, 0.62, 'body'), hb(B.hull, -TX, -0.2, -1.1, 0.62, 'body'),
      hb(B.barrel, 0, 0, 1.4, 0.3, 'limb'),
      // track ends (fore/aft of the side spheres)
      hb(B.hull, TX, -0.35, 2.35, 0.6, 'limb'), hb(B.hull, -TX, -0.35, 2.35, 0.6, 'limb'),
      hb(B.hull, TX, -0.35, -2.35, 0.6, 'limb'), hb(B.hull, -TX, -0.35, -2.35, 0.6, 'limb'),
    ];
    this.muzzles = [bone('mz', B.barrel, [0, 0, 2.85])];
    this.eyes = B.eye;
    B.flash.scale.setScalar(0.001);
    this.turYaw = 0; this.gunPitch = 0; this.recoil = { x: 0, v: 0 }; this.rock = { x: 0, v: 0 }; this.roll = { x: 0, v: 0 };
    this.prevYaw = null; this.prevSpeed = 0; this.fireT = -1; this.exhaustT = 0;
    this.smoke = this.fx('smoke', 30);
    this.deathDuration = 5.6;
  }

  _updateGear(force) {
    for (let side = 0; side < 2; side++) {
      const x = side === 0 ? TX : -TX, off = this.trackOff[side];
      for (let i = 0; i < NLINK; i++) {
        loop(off + (i * PERIM) / NLINK, _lp);
        _q.setFromAxisAngle(_x, _lp.a);
        _m.compose(_p.set(x, _lp.y, _lp.z), _q, _s);
        this.links.setMatrixAt(side * NLINK + i, _m);
      }
      const rot = this.wheelRot[side];
      for (let i = 0; i < WHEEL_Z.length; i++) {
        _q.setFromAxisAngle(_x, rot / WHEEL_R);
        _m.compose(_p.set(x, 0.44, WHEEL_Z[i]), _q, _s);
        this.wheels.setMatrixAt(side * WHEEL_Z.length + i, _m);
      }
      for (let i = 0; i < 2; i++) {
        _q.setFromAxisAngle(_x, rot / 0.44);
        _m.compose(_p.set(x, CY, i ? CZ : -CZ), _q, _s);
        this.sprockets.setMatrixAt(side * 2 + i, _m);
      }
    }
    this.links.instanceMatrix.needsUpdate = true; this.wheels.instanceMatrix.needsUpdate = true; this.sprockets.instanceMatrix.needsUpdate = true;
  }

  onAttack() {
    this.recoil.v = -9; this.rock.v -= 1.6; this.fireT = 0;
    const p = this.localPos(this.B.barrel, undefined, 0, 0, 2.9);
    this.smoke.emit(p.x, p.y, p.z, 10, { spread: 0.9, up: 0.8, life: 1.6, color: [0.35, 0.33, 0.3], jitter: 0.4 });
  }

  animate(dt, a) {
    const B = this.B, t = this.time;
    const v = a.moving ? a.speed || 0 : 0;
    // yaw rate from root rotation (EnemyManager steers root.rotation.y) -> differential track speeds
    const yaw = this.root.rotation.y;
    let wy = 0;
    if (this.prevYaw != null) { let d = yaw - this.prevYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); wy = clamp(d / Math.max(dt, 1e-4), -2, 2); }
    this.prevYaw = yaw;
    const vl = v - wy * TX, vr = v + wy * TX;
    if (Math.abs(vl) + Math.abs(vr) > 1e-3) {
      this.trackOff[0] += vl * dt; this.trackOff[1] += vr * dt;
      this.wheelRot[0] += vl * dt; this.wheelRot[1] += vr * dt;
      this._updateGear();
    }
    // hull: engine idle shimmy, pitch on acceleration and recoil, roll on turns
    const accel = (v - this.prevSpeed) / Math.max(dt, 1e-4); this.prevSpeed = v;
    spring(this.rock, clamp(-accel * 0.03, -0.06, 0.06), 30, 6, dt);
    spring(this.roll, clamp(wy * v * 0.03, -0.05, 0.05), 25, 6, dt);
    const rumble = 0.004 + (v > 0.1 ? 0.006 : 0);
    const fl = this.flinchAmt(), stun = a.stunned ? 1 : 0;
    B.hull.position.y = 0.7 + Math.sin(t * 38) * rumble * 0.5 + (v > 0.1 ? Math.sin(this.trackOff[0] * 9) * 0.006 : 0);
    B.hull.rotation.set(this.rock.x + Math.sin(t * 31) * rumble * 0.4 - fl * 0.04, 0, this.roll.x + (stun ? noise1(t * 20) * 0.02 : 0));
    // turret (rate limited) + gun elevation
    const aimY = a.aimYaw || 0;
    let dy = Math.atan2(Math.sin(aimY - this.turYaw), Math.cos(aimY - this.turYaw));
    this.turYaw += clamp(dy, -0.9 * dt, 0.9 * dt) + (stun ? noise1(t * 13) * 0.01 : 0);
    B.turret.rotation.y = this.turYaw;
    this.gunPitch = damp(this.gunPitch, clamp(a.aimPitch || 0, -0.12, 0.32), 3, dt);
    spring(this.recoil, 0, 70, 9, dt);
    B.gun.rotation.x = -this.gunPitch + this.recoil.x * 0.02;
    B.barrel.position.z = 0.3 + this.recoil.x * 0.06;
    // muzzle flash + charge glow
    let fs = 0;
    if (this.fireT >= 0) { this.fireT += dt; fs = Math.max(0, 1 - this.fireT / 0.12); if (this.fireT > 0.2) this.fireT = -1; }
    B.flash.scale.set(fs * 1.3 + 0.001, fs * 1.3 + 0.001, fs * 1.6 + 0.001);
    const charge = a.state === 'windup' ? this.windP : 0;
    this.inst.setGlow(0.3 + charge * 2 + fs, 'g_amber');
    this.inst.setGlow(stun ? Math.random() * 1.4 : a.state === 'windup' ? 1 + 0.5 * Math.sin(t * 24) : 1, 'g_red');
    this.inst.setGlow(0.9 + 0.2 * Math.sin(t * 4.5) + fl, 'g_hot');
    // exhaust puffs (more when accelerating)
    this.exhaustT -= dt;
    if (this.exhaustT <= 0) {
      this.exhaustT = v > 0.1 ? 0.25 : 0.6;
      for (const s of [1, -1]) {
        const p = this.localPos(B.hull, undefined, s * 0.95, 0.8, -2.15);
        this.smoke.emit(p.x, p.y, p.z, 1, { spread: 0.2, up: 0.8, life: 1.4, color: [0.22, 0.21, 0.2], jitter: 0.1 });
      }
    }
  }

  onDie() {
    this.setupFall(2.0);
    this.fire = this.fx('fire', 50);
    this.embers = this.fx('ember', 70);
    this.big = this.fx('smokebig', 24);
    this.popped = false;
    this.B.flash.scale.setScalar(0.001);
  }

  deathUpdate(dt, t) {
    const B = this.B;
    if (!this.popped && t > 0.25) {
      this.popped = true;
      this.onStep?.(4, true);
      const fd = this._fallDir;
      this.wreck.add(B.turret, _v.set(fd.x * 2.5 + (Math.random() - 0.5), 8, fd.z * 2.5 + (Math.random() - 0.5)), _w.set(2 * (Math.random() - 0.5), 4, 2 * (Math.random() - 0.5)), 0.6, { bounce: 0.25 });
      const p = this.localPos(B.hull, undefined, 0, 0.7, -0.2);
      this.embers.emit(p.x, p.y, p.z, 60, { spread: 4, up: 7, life: 1.3 });
      this.big.emit(p.x, p.y + 0.5, p.z, 8, { spread: 1.2, up: 2.5, life: 3, color: [0.25, 0.23, 0.22], jitter: 1 });
    }
    // hull sags onto one side and settles
    const sag = easeIn(clamp(t / 0.8, 0, 1));
    B.hull.rotation.x = damp(B.hull.rotation.x, 0.04, 3, dt);
    B.hull.rotation.z = damp(B.hull.rotation.z, 0.07 * Math.sign(this._fallDir.x || 1), 3, dt);
    const sink = t > 4.6 ? (t - 4.6) * 1.4 : 0;
    B.hull.position.y = 0.7 - sag * 0.12 - sink;
    if (t > 0.3 && t < 4.8) {
      if (Math.random() < dt * 26) { const p = this.localPos(B.hull, undefined, (Math.random() - 0.5) * 1.2, 0.75, -0.2 + (Math.random() - 0.5)); this.fire.emit(p.x, p.y, p.z, 1, { spread: 0.4, up: 1.8, life: 0.7, color: [1, 0.45, 0.12], jitter: 0.6 }); }
      if (Math.random() < dt * 8) { const p = this.localPos(B.hull, undefined, 0, 0.9, -0.2); this.big.emit(p.x, p.y, p.z, 1, { spread: 0.5, up: 2.4, life: 3, color: [0.16, 0.15, 0.14], jitter: 0.8 }); }
      if (Math.random() < dt * 10) { const p = this.localPos(B.hull, undefined, 0, 0.3, -2.3); this.embers.emit(p.x, p.y, p.z, 2, { spread: 1, up: 2, life: 0.6 }); }
    }
    this.inst.setGlow(Math.max(0, 1 - t * 2), 'g_red');
    this.inst.setGlow(Math.max(0.1, 2 - t * 0.4), 'g_hot');
    this.inst.setGlow(Math.max(0, 1 - t), 'g_amber');
    this.inst.setScorch(clamp(t * 0.5, 0, 0.65));
    if (sink) for (const it of this.wreck.items) it.obj.position.y -= dt * 1.4;
    if (t > this.deathDuration) this.deathDone = true;
  }

  dispose() { super.dispose(); }
}
