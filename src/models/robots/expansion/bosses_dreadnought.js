// "Dreadnought" mini-boss: ~7 m hover-tank flagship in charcoal/oxblood with brass trim. The hull floats
// ~0.8 m over the ground on four glowing lift thrusters (pulsing ground wash under it), a transverse reactor
// runs through the hull and glows out of both flanks (weak spot 'core' at each end), a heavy laser turret on
// top tracks aimYaw (fast while state === 'attack' = the sweep; EnemyManager draws the beam from muzzles[0],
// the emitter lens), and two missile racks on the forward deck fire the salvo.
// attack(): right after a windup (primary sweep) = laser ignition kick; otherwise = missile salvo.
import * as THREE from 'three';
import { G, Parts, bone, hb, clamp, lerp, smooth, damp, spring, easeIn, easeOut, noise1, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { makeFlash, emitAt, washTexture } from './bosses_common.js';

const C = { hull: 0x3c3f45, hullLt: 0x5a5e66, ox: 0x7a2220, oxDk: 0x521816, brass: 0xb48c46, steel: 0x464a50, dark: 0x24262a, bare: 0x9ca0a6, black: 0x131416 };
const HOVER = 0.8;
const THRUST = [[1.45, 2.35], [-1.45, 2.35], [1.7, -2.55], [-1.7, -2.55]];
const RACK_TUBES = [];

function buildDread() {
  const root = new THREE.Group();
  const hull = bone('hull', root, [0, HOVER, 0]);
  {
    const P = new Parts(0.4);
    // front block (narrower), rear block, spine and deck/belly plates around the reactor bay
    P.add('paint', G.extrude([[0.4, 0.0], [2.85, 0.0], [3.5, 0.5], [3.3, 0.95], [2.2, 1.42], [0.4, 1.55]], 2.6, 0.1, 2), { r: [0, -Math.PI / 2, 0], c: C.hull });
    P.add('paint', G.extrude([[-3.45, 0.12], [-1.6, 0.0], [-1.6, 1.55], [-2.95, 1.5], [-3.5, 1.0]], 3.2, 0.1, 2), { r: [0, -Math.PI / 2, 0], c: C.hull });
    P.add('metal', G.box(1.6, 1.4, 2.1, 0.06), { p: [0, 0.78, -0.6], c: C.dark });
    P.add('paint', G.box(3.3, 0.16, 2.2, 0.05), { p: [0, 1.5, -0.6], c: C.hullLt });
    P.add('paint', G.box(2.9, 0.16, 2.1, 0.05), { p: [0, 0.06, -0.6], c: C.hullLt });
    // oxblood armour: glacis, side plates, rear quarter
    P.add('paint', G.plate(2.3, 0.9, 0.12, 0.2), { p: [0, 1.12, 2.78], r: [-1.0, 0, 0], c: C.ox });
    P.pair('paint', () => G.plate(1.8, 0.8, 0.1, 0.16), { p: [1.31, 0.75, 1.6], r: [0, Math.PI / 2, 0], c: C.ox });
    P.pair('paint', () => G.plate(1.6, 1.0, 0.1, 0.16), { p: [1.61, 0.72, -2.5], r: [0, Math.PI / 2, 0], c: C.ox });
    P.pair('paint', () => G.box(0.08, 0.3, 1.7, 0.02), { p: [1.63, 0.15, -2.5], c: C.oxDk });
    // brass trim lines
    P.pair('metal', () => G.box(0.04, 0.05, 2.5, 0.01), { p: [1.32, 1.28, 1.55], c: C.brass });
    P.pair('metal', () => G.box(0.04, 0.05, 1.6, 0.01), { p: [1.62, 1.3, -2.5], c: C.brass });
    P.add('metal', G.box(2.4, 0.05, 0.05, 0.01), { p: [0, 1.5, 2.4], r: [-1.0, 0, 0], c: C.brass });
    // nose: hazard lip, sensor bar housing, ram teeth
    P.add('hazard', G.box(2.5, 0.14, 0.06, 0.01), { p: [0, 0.3, 3.22], r: [-0.65, 0, 0], c: 0xffffff, uvMul: [9, 1] });
    P.add('metal', G.box(1.8, 0.16, 0.16, 0.04), { p: [0, 0.72, 3.42], r: [0.4, 0, 0], c: C.black });
    for (let i = 0; i < 5; i++) P.add('metal', G.taper(0.02, 0.2, 0.32, 0.02, 0.16), { p: [-0.8 + i * 0.4, 0.12, 3.25], r: [Math.PI / 2 + 0.6, 0, 0], c: C.steel, flat: true });
    // reactor bay: caged rings + end housings that bulge past the front block
    for (const x of [0.95, 1.3]) P.pair('metal', () => G.torus(0.5, 0.06, 6, 22), { p: [x, 0.78, -0.6], r: [0, Math.PI / 2, 0], c: C.brass });
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; P.pair('metal', () => G.box(0.75, 0.05, 0.05, 0.01), { p: [1.2, 0.78 + Math.sin(a) * 0.52, -0.6 + Math.cos(a) * 0.52], c: C.steel }); }
    P.pair('metal', () => G.cyl(0.62, 0.62, 0.14, 20), { p: [1.68, 0.78, -0.6], r: [0, 0, Math.PI / 2], c: C.dark });
    P.pair('metal', () => G.bolts(0.52, 10, 0.03, 0.04), { p: [1.76, 0.78, -0.6], r: [0, 0, Math.PI / 2], c: C.bare });
    // lift thrusters
    for (const [x, z] of THRUST) {
      P.add('metal', G.cyl(0.5, 0.42, 0.5, 18), { p: [x, 0.15, z], c: C.dark });
      P.add('metal', G.torus(0.47, 0.05, 6, 18), { p: [x, -0.05, z], r: [Math.PI / 2, 0, 0], c: C.bare });
      P.add('paint', G.box(0.5, 0.3, 0.9, 0.05), { p: [x * 0.82, 0.35, z], c: C.oxDk });
    }
    // rear engines
    P.pair('metal', () => G.lathe([[0.36, 0], [0.42, 0.1], [0.4, 0.5], [0.3, 0.55], [0.3, 0.1]], 18), { p: [0.75, 0.8, -3.35], r: [-Math.PI / 2, 0, 0], c: C.steel });
    P.add('metal', G.box(2.4, 0.5, 0.2, 0.05), { p: [0, 1.25, -3.3], c: C.dark });
    for (let i = 0; i < 5; i++) P.add('metal', G.box(2.2, 0.04, 0.06, 0.01), { p: [0, 1.06 + i * 0.09, -3.41], c: C.bare });
    // deck details: hatches, rails, rack mounts, antenna
    P.add('metal', G.cyl(0.32, 0.34, 0.1, 16), { p: [0.5, 1.6, -2.4], c: C.steel });
    P.add('metal', G.box(0.9, 0.08, 0.7, 0.03), { p: [-0.5, 1.58, -2.45], c: C.steel });
    P.pair('metal', () => G.box(0.06, 0.08, 2.0, 0.02), { p: [1.5, 1.62, -0.6], c: C.bare });
    P.pair('metal', () => G.box(0.4, 0.2, 0.8, 0.04), { p: [1.05, 1.42, 1.55], c: C.steel });
    P.add('metal', G.cyl(0.015, 0.015, 1.4, 5), { p: [-1.2, 2.2, -3.0], r: [-0.25, 0, 0], c: C.bare });
    P.pair('dark', () => G.hose([[0.85, 1.4, -1.5], [1.1, 1.62, -1.1], [1.0, 1.62, 0.1]], 0.06, 8), { c: C.black });
    P.decal(5, 0.8, 0.8, { p: [1.62, 0.78, -2.5], r: [0, Math.PI / 2, 0] });
    P.decal(11, 0.7, 0.7, { p: [-1.62, 0.78, -2.5], r: [0, -Math.PI / 2, 0] });
    P.decal(0, 0.6, 0.6, { p: [1.37, 0.75, 1.9], r: [0, Math.PI / 2, 0] });
    P.decal(0, 0.6, 0.6, { p: [-1.37, 0.75, 1.9], r: [0, -Math.PI / 2, 0] });
    P.build(hull);
    const E = new Parts(1);
    E.add('g_hot', G.cyl(0.42, 0.42, 3.2, 20), { p: [0, 0.78, -0.6], r: [0, 0, Math.PI / 2] });
    E.pair('g_hot', () => G.sphere(0.42, 16, 10, 0, TAU, 0, Math.PI / 2), { p: [1.74, 0.78, -0.6], r: [0, 0, -Math.PI / 2] });
    for (let i = 0; i < 4; i++) E.add('g_hot', G.box(0.5, 0.03, 0.08, 0.01), { p: [0, 1.6, -0.95 + i * 0.22] });
    E.build(hull);
    const T = new Parts(1);
    for (const [x, z] of THRUST) T.add('g_orange', G.cyl(0.38, 0.38, 0.02, 18), { p: [x, -0.1, z] });
    T.pair('g_orange', () => G.cyl(0.3, 0.3, 0.02, 16), { p: [0.75, 0.8, -3.85], r: [Math.PI / 2, 0, 0] });
    T.build(hull);
    const R = new Parts(1);
    R.add('g_red', G.box(1.6, 0.05, 0.03, 0.01), { p: [0, 0.74, 3.51], r: [0.4, 0, 0] });
    R.pair('g_red', () => G.cyl(0.07, 0.07, 0.03, 12), { p: [0.6, 0.74, 3.52], r: [Math.PI / 2 + 0.4, 0, 0] });
    R.build(hull);
  }
  // turret
  const tur = bone('turret', hull, [0, 1.58, -0.55]);
  {
    const P = new Parts(0.45);
    const fp = [[-0.85, -1.05], [0.85, -1.05], [1.1, 0.0], [0.75, 1.05], [-0.75, 1.05], [-1.1, 0.0]];
    P.add('paint', G.extrude(fp.map(([x, z]) => [x, -z]), 0.62, 0.08, 2), { p: [0, 0.4, 0], r: [-Math.PI / 2, 0, 0], c: C.hull });
    P.add('paint', G.extrude(fp.map(([x, z]) => [x * 0.75, -z * 0.75]), 0.16, 0.05, 2), { p: [0, 0.76, -0.05], r: [-Math.PI / 2, 0, 0], c: C.ox });
    P.add('metal', G.cyl(1.0, 1.05, 0.16, 24), { p: [0, 0.06, 0], c: C.dark });
    P.add('metal', G.box(1.4, 0.05, 0.05, 0.01), { p: [0, 0.72, 0.8], c: C.brass });
    // capacitor banks on the turret flanks
    P.pair('metal', () => G.cyl(0.18, 0.18, 1.3, 12), { p: [0.98, 0.4, -0.2], r: [Math.PI / 2, 0, 0], c: C.steel });
    P.pair('metal', () => G.torus(0.19, 0.03, 6, 14), { p: [0.98, 0.4, 0.2], c: C.brass });
    P.pair('metal', () => G.torus(0.19, 0.03, 6, 14), { p: [0.98, 0.4, -0.6], c: C.brass });
    // rear bustle + sensor mast
    P.add('metal', G.box(1.2, 0.45, 0.4, 0.06), { p: [0, 0.4, -1.15], c: C.dark });
    P.add('metal', G.cyl(0.06, 0.08, 0.7, 8), { p: [-0.5, 1.15, -0.55], c: C.steel });
    P.add('metal', G.box(0.36, 0.24, 0.3, 0.05), { p: [-0.5, 1.55, -0.5], c: C.dark });
    P.add('metal', G.cyl(0.012, 0.012, 0.6, 5), { p: [0.45, 1.1, -0.8], c: C.bare });
    P.build(tur);
    const E = new Parts(1);
    E.add('g_red', G.cyl(0.07, 0.07, 0.03, 12), { p: [-0.5, 1.56, -0.34], r: [Math.PI / 2, 0, 0] });
    E.add('g_red', G.box(0.22, 0.03, 0.02, 0.005), { p: [-0.5, 1.47, -0.34] });
    E.build(tur);
  }
  bone('eye', tur, [-0.5, 1.56, -0.32]);
  const gun = bone('gun', tur, [0, 0.42, 0.85]);
  {
    const P = new Parts(0.5);
    P.add('paint', G.box(0.9, 0.62, 0.6, 0.1), { p: [0, 0, 0.05], c: C.ox });
    P.add('metal', G.cyl(0.3, 0.32, 0.4, 18), { p: [0, 0, 0.45], r: [Math.PI / 2, 0, 0], c: C.dark });
    P.add('metal', G.cyl(0.17, 0.19, 2.6, 16), { p: [0, 0, 1.85], r: [Math.PI / 2, 0, 0], c: C.steel });
    for (let i = 0; i < 6; i++) P.add('metal', G.box(0.5, 0.05, 0.36, 0.01), { p: [0, 0, 0.9 + i * 0.12], r: [0, 0, (i % 3) * 1.05], c: C.dark });
    for (const z of [1.7, 2.2, 2.7]) P.add('metal', G.cyl(0.24, 0.24, 0.12, 16), { p: [0, 0, z], r: [Math.PI / 2, 0, 0], c: C.dark });
    P.add('metal', G.lathe([[0.18, 0], [0.3, 0.08], [0.34, 0.3], [0.22, 0.36], [0.12, 0.3]], 18), { p: [0, 0, 3.1], r: [Math.PI / 2, 0, 0], c: C.steel });
    P.pair('metal', () => G.cyl(0.035, 0.035, 2.2, 6), { p: [0.22, 0.12, 2.0], r: [Math.PI / 2, 0, 0], c: C.brass });
    P.build(gun);
    const E = new Parts(1);
    for (const z of [1.95, 2.45]) E.add('g_violet', G.torus(0.22, 0.04, 6, 18), { p: [0, 0, z] });
    E.add('g_violet', G.cyl(0.2, 0.2, 0.03, 16), { p: [0, 0, 3.44], r: [Math.PI / 2, 0, 0] });
    E.build(gun);
  }
  bone('emitter', gun, [0, 0, 3.5]);
  // missile racks (raise on the salvo)
  RACK_TUBES.length = 0;
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const rk = bone('rack' + n, hull, [s * 1.05, 1.52, 1.15]);
    const P = new Parts(0.5);
    P.add('paint', G.box(0.62, 0.46, 1.15, 0.06), { p: [0, 0.25, 0.4], c: C.hull });
    P.add('paint', G.box(0.64, 0.08, 1.17, 0.02), { p: [0, 0.48, 0.4], c: C.ox });
    P.add('metal', G.box(0.56, 0.4, 0.06, 0.02), { p: [0, 0.25, 0.98], c: C.dark });
    P.add('metal', G.cyl(0.08, 0.08, 0.7, 10), { r: [0, 0, Math.PI / 2], c: C.steel });
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) {
      const x = (c - 1.5) * 0.13, y = 0.16 + r * 0.17;
      P.add('metal', G.cyl(0.05, 0.05, 0.05, 8, true), { p: [x, y, 1.02], r: [Math.PI / 2, 0, 0], c: C.bare });
      if (n === 'L') RACK_TUBES.push([x, y]);
    }
    P.build(rk);
    const E = new Parts(1);
    for (let r = 0; r < 2; r++) for (let c = 0; c < 4; c++) E.add('g_dim', G.cyl(0.035, 0.035, 0.01, 8), { p: [(c - 1.5) * 0.13, 0.16 + r * 0.17, 1.0], r: [Math.PI / 2, 0, 0] });
    E.build(rk);
  }
  return root;
}

let WASH_GEO = null, JET_GEO = null;
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class DreadnoughtRig extends HeavyRig {
  constructor() {
    super('dreadnought', buildDread);
    const B = this.B;
    this.hitboxes = [
      hb(B.hull, 1.78, 0.78, -0.6, 0.55, 'core'), hb(B.hull, -1.78, 0.78, -0.6, 0.55, 'core'),
      hb(B.turret, -0.5, 1.5, -0.45, 0.28, 'head'),
      hb(B.hull, 0, 0.85, -0.6, 0.95, 'body'),
      hb(B.turret, 0, 0.4, 0, 1.0, 'body'),
      hb(B.turret, 0.6, 0.4, 0.55, 0.55, 'body'), hb(B.turret, -0.6, 0.4, 0.55, 0.55, 'body'),
      hb(B.turret, 0.75, 0.4, -0.6, 0.55, 'body'), hb(B.turret, -0.75, 0.4, -0.6, 0.55, 'body'),
      hb(B.gun, 0, 0, 0.2, 0.5, 'limb'), hb(B.gun, 0, 0, 1.4, 0.32, 'limb'), hb(B.gun, 0, 0, 2.4, 0.32, 'limb'), hb(B.gun, 0, 0, 3.2, 0.36, 'limb'),
      hb(B.rackL, 0, 0.25, 0.15, 0.48, 'body'), hb(B.rackR, 0, 0.25, 0.15, 0.48, 'body'),
      hb(B.rackL, 0, 0.25, 0.7, 0.48, 'body'), hb(B.rackR, 0, 0.25, 0.7, 0.48, 'body'),
    ];
    for (const [x, z] of THRUST) this.hitboxes.push(hb(B.hull, x, 0.15, z, 0.5, 'limb'));
    for (const s of [1, -1]) {
      for (const z of [3.05, 2.1, 1.15]) this.hitboxes.push(hb(B.hull, s * 0.62, 0.72, z, 0.82, 'body'));
      for (const z of [-2.15, -3.0]) this.hitboxes.push(hb(B.hull, s * 0.85, 0.78, z, 0.88, 'body'));
      this.hitboxes.push(hb(B.hull, s * 1.25, 1.45, -0.6, 0.45, 'body'), hb(B.hull, s * 1.2, 0.12, -0.6, 0.4, 'body'));
    }
    this.muzzles = [B.emitter];
    this.eyes = B.eye;
    this.laserFlash = makeFlash(0xff3040, 0.35, 5); B.gun.add(this.laserFlash); this.laserFlash.position.set(0, 0, 3.5);
    this.rackFlash = makeFlash(0xffa040, 0.2); B.rackL.add(this.rackFlash);
    // pulsing ground wash under the lift thrusters (root space: stays on the ground)
    WASH_GEO ||= (() => { const g = new THREE.PlaneGeometry(4.6, 8.2); g.rotateX(-Math.PI / 2); g.userData.shared = true; return g; })();
    this.wash = new THREE.Mesh(WASH_GEO, new THREE.MeshBasicMaterial({ map: washTexture(), color: new THREE.Color(0xff8a40).multiplyScalar(0.9), transparent: true, opacity: 0.5, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    this.wash.userData.ownMat = true; this.wash.position.y = 0.04; this.wash.renderOrder = 2;
    this.root.add(this.wash);
    // translucent lift jets under the four thrusters (one merged mesh, shared geometry)
    JET_GEO ||= (() => {
      const parts = THRUST.map(([x, z]) => {
        const g = new THREE.ConeGeometry(0.36, 0.8, 14, 3, true); g.rotateX(Math.PI);
        const p = g.attributes.position, col = new Float32Array(p.count * 3);
        for (let i = 0; i < p.count; i++) { const k = Math.pow(THREE.MathUtils.clamp((p.getY(i) + 0.4) / 0.8, 0, 1), 1.6); col[i * 3] = k; col[i * 3 + 1] = k * 0.8; col[i * 3 + 2] = k * 0.55; }
        g.setAttribute('color', new THREE.BufferAttribute(col, 3));
        g.translate(x, -0.5, z); return g;
      });
      const g = mergeGeometries(parts); g.userData.shared = true; return g;
    })();
    this.jets = new THREE.Mesh(JET_GEO, new THREE.MeshBasicMaterial({ vertexColors: true, color: new THREE.Color(0xff9a50).multiplyScalar(1.6), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide }));
    this.jets.userData.ownMat = true; this.jets.renderOrder = 3;
    B.hull.add(this.jets);
    this.lastWind = -10; this.kickT = -1; this.salvoT = -1; this.shot = 0; this.flashT = null;
    this.turYaw = 0; this.gunPitch = 0; this.charge = 0; this.raise = 0; this.speedS = 0; this.accel = 0;
    this.rock = { x: 0, v: 0 };
    this.deathDuration = 7.2;
  }

  onAttack() {
    if (this.time - this.lastWind < 0.4) { this.kickT = 0; }
    else { this.salvoT = 0; this.shot = 0; this._placeTube(0); }
  }

  _placeTube(k) {
    const T = RACK_TUBES[(k * 3) % RACK_TUBES.length];
    const rk = k % 2 ? this.B.rackR : this.B.rackL;
    rk.add(this.rackFlash); this.rackFlash.position.set(T[0], T[1], 1.1);
  }

  animate(dt, a) {
    const B = this.B, t = this.time;
    if (a.state === 'windup') this.lastWind = t;
    const wind = a.state === 'windup' ? smooth(this.windP) : 0;
    const sweeping = a.state === 'attack' ? 1 : 0;
    let kick = 0;
    if (this.kickT >= 0) {
      this.kickT += dt; const k = this.kickT;
      kick = k < 0.05 ? k / 0.05 : Math.max(0, 1 - (k - 0.05) / 0.5);
      if (k > 0.6) this.kickT = -1;
    }
    let salvo = 0, rkick = 0;
    if (this.salvoT >= 0) {
      this.salvoT += dt;
      const k = Math.floor(this.salvoT / 0.13) + 1;
      if (k !== this.shot && k <= 8) { this.shot = k; this._placeTube(k); this.flashT = 0; this.rock.v -= 0.25; }
      salvo = 1;
      if (this.salvoT > 1.4) { this.salvoT = -1; this.rackFlash.visible = false; }
    }
    if (this.flashT != null) { this.flashT += dt; const f = Math.max(0, 1 - this.flashT / 0.08); rkick = Math.max(0, 1 - this.flashT / 0.12); this.rackFlash.visible = f > 0 && salvo > 0; this.rackFlash.scale.setScalar(0.6 + f); }
    this.raise = damp(this.raise, salvo ? 1 : 0, salvo ? 7 : 1.5, dt);
    this.charge = damp(this.charge, Math.max(wind, sweeping), sweeping ? 10 : 3, dt);
    const fl = this.flinchAmt(), stun = a.stunned ? 1 : 0;
    // hover: bob, pitch with acceleration, sag + wobble when stunned
    const sp = a.speed || 0;
    const prev = this.speedS; this.speedS = damp(this.speedS, sp, 3, dt);
    this.accel = damp(this.accel, (this.speedS - prev) / Math.max(dt, 1e-3), 4, dt);
    spring(this.rock, 0, 30, 5, dt);
    const sag = stun ? 0.25 + noise1(t * 7) * 0.1 : 0;
    B.hull.position.set(0, HOVER + Math.sin(t * 1.4) * 0.07 + Math.sin(t * 0.53) * 0.03 - sag - wind * 0.08 - sweeping * 0.05, 0);
    B.hull.rotation.set(clamp(-this.accel * 0.03, -0.06, 0.06) + Math.sin(t * 0.9) * 0.012 + this.rock.x * 0.05 - fl * 0.04 * this.flinchDir.z + kick * -0.03 + (stun ? noise1(t * 11) * 0.03 : 0),
      0, Math.sin(t * 0.7 + 1) * 0.015 + fl * 0.04 * this.flinchDir.x + (stun ? noise1(t * 9 + 3) * 0.04 : 0));
    // turret tracks the aim (fast during the sweep), idles with a slow scan
    const aimY = a.aimYaw || 0;
    const scan = (1 - this.charge) * Math.sin(t * 0.35) * 0.35;
    this.turYaw = damp(this.turYaw, aimY + scan, sweeping ? 12 : 1.8, dt);
    B.turret.rotation.y = this.turYaw + (stun ? noise1(t * 13) * 0.05 : 0);
    this.gunPitch = damp(this.gunPitch, clamp(-(a.aimPitch || 0), -0.25, 0.15) * Math.max(this.charge, 0.5), 4, dt);
    B.gun.rotation.x = this.gunPitch + kick * -0.05 + (sweeping ? noise1(t * 40) * 0.006 : 0);
    B.gun.position.z = 0.85 - kick * 0.22 - wind * 0.08;
    this.laserFlash.visible = (sweeping && Math.sin(t * 50) > -0.3) || (this.kickT >= 0 && this.kickT < 0.12) || (wind > 0.6 && Math.random() < wind * 0.6);
    if (this.laserFlash.visible) this.laserFlash.scale.setScalar(0.4 + this.charge * 0.6 + kick * 0.5 + Math.random() * 0.15);
    // racks
    for (const n of ['L', 'R']) {
      B['rack' + n].rotation.x = -this.raise * 0.45 - clamp(a.aimPitch || 0, -0.2, 0.4) * this.raise * 0.4;
      B['rack' + n].position.z = 1.15 - (this.rackFlash.parent === B['rack' + n] ? rkick * 0.06 : 0);
    }
    // glows
    this.inst.setGlow(stun ? Math.random() * 1.5 : 1, 'g_red');
    this.inst.setGlow(0.85 + 0.3 * Math.sin(t * 2.2) + fl * 0.8 + this.charge * 0.3, 'g_hot');
    this.inst.setGlow(0.4 + this.charge * 1.8 + (sweeping ? Math.sin(t * 37) * 0.3 : 0) + kick, 'g_violet');
    this.inst.setGlow(0.4 + this.raise * 1.6, 'g_dim');
    const thr = stun ? (Math.random() < 0.4 ? 0.15 : 1.2) : 0.95 + 0.15 * Math.sin(t * 17) + clamp(sp * 0.1, 0, 0.3);
    this.inst.setGlow(thr, 'g_orange');
    this.wash.material.opacity = (0.32 + 0.08 * Math.sin(t * 6.3) + 0.05 * Math.sin(t * 11.1)) * thr;
    this.wash.scale.setScalar(1 + Math.sin(t * 2.1) * 0.03);
    this.jets.material.opacity = 0.3 * thr + Math.random() * 0.06;
    this.jets.scale.y = 0.9 + Math.sin(t * 23) * 0.06 + (B.hull.position.y - HOVER) * 0.5;
  }

  onDie() {
    this.fire = this.fx('firebig', 60);
    this.smoke = this.fx('smokebig', 45);
    this.embers = this.fx('ember', 120);
    this.stage = 0;
    this.y0 = this.B.hull.position.y; this.vy = 0;
    this.roll = (this._impulse.x >= 0 ? 1 : -1) * 0.08;
    this.laserFlash.visible = false; this.rackFlash.visible = false;
  }

  deathUpdate(dt, t) {
    const B = this.B;
    // 0-1.1: thrusters sputter, reactor surges, hull wobbles but holds
    if (t < 1.1) {
      this.inst.setGlow(Math.random() < 0.5 ? 0.1 : 1.4, 'g_orange');
      this.inst.setGlow(1.5 + Math.random() * 2.5, 'g_hot');
      B.hull.rotation.z = damp(B.hull.rotation.z, noise1(t * 20) * 0.06, 15, dt);
      B.hull.position.y = this.y0 - Math.max(0, noise1(t * 6)) * 0.15;
      if (Math.random() < dt * 25) for (const s of [1, -1]) emitAt(this, this.embers, B.hull, 3, { spread: 2.5, up: 2, life: 0.7 }, s * 1.8, 0.78, -0.6);
      this.wash.material.opacity = Math.random() * 0.4;
      this.jets.material.opacity = Math.random() * 0.3;
    } else {
      // lift fails: hull drops, bounces, noses in and lists
      this.inst.setGlow(Math.max(0, 0.6 - (t - 1.1)), 'g_orange');
      this.wash.material.opacity = Math.max(0, 0.3 - (t - 1.1) * 0.6);
      this.jets.visible = false;
      this.vy -= 18 * dt;
      let y = B.hull.position.y + this.vy * dt;
      if (y < 0.06) { y = 0.06; if (this.vy < -1.5) { this.onStep?.(3, true); this.vy = -this.vy * 0.25; if (!this.landed) { this.landed = true; emitAt(this, this.smoke, B.hull, 18, { spread: 4, up: 1, life: 3, color: [0.45, 0.4, 0.34], jitter: 3 }, 0, 0, 0); } } else this.vy = 0; }
      B.hull.position.y = y;
      B.hull.rotation.x = damp(B.hull.rotation.x, 0.05, 3, dt);
      B.hull.rotation.z = damp(B.hull.rotation.z, this.roll, 3, dt);
    }
    if (this.stage === 0 && t >= 1.8) {
      this.stage = 1; this.onStep?.(4, true);
      emitAt(this, this.embers, B.hull, 80, { spread: 7, up: 8, life: 1.4 }, 0, 1.6, -0.6);
      emitAt(this, this.fire, B.hull, 6, { spread: 1.5, up: 2, life: 1, color: [1, 0.5, 0.15], jitter: 1 }, 0, 1.7, -0.6);
      this.wreck.add(B.turret, _v.set(this._impulse.x * 2 + 0.8, 7.5, this._impulse.z * 2 - 1.2), _w.set(1.5, 2.5, 1.0), 1.0, { bounce: 0.2 });
      this.wreck.add(B.rackL, _v.set(3, 4, 1.5), _w.set(3, 1, 2), 0.5, { bounce: 0.3 });
    }
    if (this.stage === 1 && t >= 2.6) {
      this.stage = 2;
      this.wreck.add(B.rackR, _v.set(-3, 3, 2), _w.set(2, 3, 1), 0.5, { bounce: 0.3 });
      for (const s of [1, -1]) emitAt(this, this.embers, B.hull, 40, { spread: 5, up: 5, life: 1.2 }, s * 1.8, 0.78, -0.6);
    }
    if (t > 1.8 && t < 6.6) {
      if (Math.random() < dt * 20) emitAt(this, this.fire, B.hull, 1, { spread: 0.7, up: 1.6, life: 1, color: [1, 0.45, 0.12], jitter: 1.4 }, 0, 1.6, -0.6);
      if (Math.random() < dt * 10) emitAt(this, this.fire, B.hull, 1, { spread: 0.5, up: 1.3, life: 0.8, color: [1, 0.4, 0.1], jitter: 0.8 }, (Math.random() < 0.5 ? 1 : -1) * 1.8, 0.8, -0.6);
      if (Math.random() < dt * 10) emitAt(this, this.smoke, B.hull, 1, { spread: 0.7, up: 2.6, life: 3.4, color: [0.16, 0.15, 0.14], jitter: 1.5 }, 0, 1.8, -0.8);
      if (Math.random() < dt * 12) emitAt(this, this.embers, B.hull, 3, { spread: 2, up: 4, life: 1 }, 0, 1.6, -0.6);
    }
    if (t >= 1.1) this.inst.setGlow(Math.max(0.12, 2.4 - (t - 1.1) * 0.45), 'g_hot');
    this.inst.setGlow(t < 1.4 ? (Math.random() < 0.5 ? 0.1 : 1.6) : Math.max(0, 1 - (t - 1.4)), 'g_red');
    this.inst.setGlow(Math.max(0, 1 - t * 0.7), 'g_violet');
    this.inst.setGlow(Math.max(0, 0.5 - t * 0.3), 'g_dim');
    this.inst.setScorch(clamp((t - 1.5) * 0.25, 0, 0.65));
    if (t > 6.2) { B.hull.position.y -= dt * 1.2; for (const it of this.wreck.items) it.obj.position.y -= dt * 1.2; }
    if (t > this.deathDuration) this.deathDone = true;
  }
}
