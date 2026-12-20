// Carriers family, flyers: kamikaze ("Divebomber"), gnat (micro drone), zeppelin ("Dirigible").
// Origin at the body centre (EnemyManager lifts the root to hoverHeight); deaths fall to root-local y = -hover.
import * as THREE from 'three';
import { G, Parts, bone, hb, clamp, lerp, smooth, damp, easeIn, noise1, bump, TAU } from '../heavyKit.js';
import { FlyerBase, flick, buildXGlow } from './carriers_kit.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();

// ======================================================================= KAMIKAZE "Divebomber"
// Matte graphite warhead body, glossy signal-red warhead nose, yellow/black arming band, 4 ducted rotors.
const CK = { body: 0x2b2d31, bodyLt: 0x464a50, red: 0xd0180c, steel: 0x50555c, bare: 0x9aa0a6, black: 0x151617 };
const K_ROT = [[0.29, 0.13], [-0.29, 0.13], [0.29, -0.15], [-0.29, -0.15]];
function buildKamikaze() {
  const root = new THREE.Group();
  const hull = bone('hull', root, [0, 0, 0]);
  {
    const P = new Parts(3);
    // fuselage (lathe along Y, rotated to +Z)
    P.add('paint', G.lathe([[0, -0.42], [0.06, -0.41], [0.1, -0.36], [0.125, -0.26], [0.135, -0.05], [0.135, 0.12], [0.128, 0.17], [0, 0.17]], 18), { r: [Math.PI / 2, 0, 0], c: CK.body });
    // warhead nose: bright red ogive
    P.add('paint', G.lathe([[0, 0.17], [0.13, 0.17], [0.128, 0.24], [0.112, 0.31], [0.085, 0.38], [0.05, 0.43], [0.018, 0.46], [0, 0.465]], 18), { r: [Math.PI / 2, 0, 0], c: CK.red });
    // dorsal spine + intake
    P.add('paint', G.box(0.07, 0.05, 0.36, 0.02), { p: [0, 0.13, -0.08], c: CK.bodyLt });
    P.add('metal', G.box(0.09, 0.04, 0.08, 0.015), { p: [0, 0.13, 0.12], c: CK.black });
    // swept X tail fins
    for (let k = 0; k < 4; k++) {
      const a = Math.PI / 4 + (k * Math.PI) / 2;
      const len = k === 2 || k === 3 ? 0.2 : 0.15;
      P.add('paint', G.taper(0.012, 0.014, len, 0.07, 0.17), { p: [-Math.sin(a) * (0.1 + len / 2), Math.cos(a) * (0.1 + len / 2), -0.33], r: [0, 0, a], c: k % 2 ? CK.bodyLt : CK.body, flat: true });
    }
    // rotor arms + ducts
    for (const [x, z] of K_ROT) {
      const len = Math.hypot(x, z), a = Math.atan2(x, z);
      P.add('metal', G.box(0.035, 0.03, len, 0.01), { p: [x / 2, 0.08, z / 2], r: [0, a, 0], c: CK.steel });
      P.add('metal', G.cyl(0.032, 0.028, 0.07, 10), { p: [x, 0.1, z], c: CK.black });
      P.add('metal', G.lathe([[0.1, -0.025], [0.112, -0.02], [0.115, 0.02], [0.104, 0.028], [0.1, 0.02]], 18), { p: [x, 0.13, z], c: CK.steel });
      P.add('metal', G.box(0.2, 0.012, 0.016, 0.004), { p: [x, 0.11, z], c: CK.black });
    }
    // underside proximity fuse whisker + sensor pod
    P.add('metal', G.cyl(0.006, 0.006, 0.2, 5), { p: [0, -0.2, 0.2], r: [0.3, 0, 0], c: CK.bare });
    P.add('metal', G.sphere(0.016, 6, 4), { p: [0, -0.3, 0.23], c: CK.bare });
    // whip antenna
    P.add('metal', G.cyl(0.005, 0.008, 0.16, 5), { p: [0, 0.22, -0.2], r: [-0.35, 0, 0], c: CK.bare });
    P.add('metal', G.cyl(0.018, 0.018, 0.02, 8), { p: [0, 0.15, -0.17], c: CK.black });
    P.add('metal', G.sphere(0.05, 12, 8), { p: [0, -0.1, 0.27], s: [1, 0.8, 1.2], c: CK.black });
    P.add('hazard', G.cyl(0.137, 0.137, 0.05, 18, true), { p: [0, 0, 0.15], r: [Math.PI / 2, 0, 0], c: 0xffffff, uvMul: [3, 1] });
    P.add('hazard', G.box(0.14, 0.012, 0.06, 0.004), { p: [0, 0.075, -0.33], r: [0, 0, 0], c: 0xffffff });
    P.build(hull);
    const E = new Parts(1);
    E.add('g_red', G.sphere(0.028, 10, 8), { p: [0, 0, 0.462] });
    E.add('g_red', G.sphere(0.03, 10, 6, 0, TAU, 0, Math.PI / 2), { p: [0, 0.155, -0.02] });
    E.add('g_red', G.torus(0.105, 0.008, 4, 22), { p: [0, 0, 0.3] });
    E.build(hull);
    const O = new Parts(1);
    O.add('g_orange', G.sphere(0.03, 10, 8), { p: [0, -0.11, 0.315] });
    O.build(hull);
  }
  bone('eye', hull, [0, -0.11, 0.33]);
  bone('tip', hull, [0, 0, 0.47]);
  K_ROT.forEach(([x, z], i) => {
    const r = bone('rot' + i, hull, [x, 0.135, z]);
    const P = new Parts(3);
    P.add('blur', G.cyl(0.098, 0.098, 0.004, 20), {});
    P.add('blur', G.box(0.19, 0.006, 0.03, 0.002, 1), {});
    P.build(r);
  });
  return root;
}

export class KamikazeRig extends FlyerBase {
  constructor() {
    super('kamikaze', buildKamikaze);
    const B = this.B;
    this.hitboxes = [hb(B.hull, 0, 0, 0.02, 0.24, 'body'), hb(B.hull, 0, 0, 0.32, 0.15, 'head'), hb(B.hull, 0, 0, -0.3, 0.17, 'body'),
      ...K_ROT.map(([x, z]) => hb(B.hull, x, 0.12, z, 0.13, 'limb'))];
    this.muzzles = [B.tip];
    this.eyes = B.eye;
    this.rotA = 0; this.blinkP = 0; this.boom = 0; this.dive = 0;
    this.deathDuration = 2.8;
  }
  onAttack() { this.boom = 1; }
  animate(dt, a) {
    const B = this.B, t = this.time;
    this.flight(dt, a, { bankK: 0.35, pitchK: 0.05, maxBank: 0.7, maxPitch: 0.35 });
    const stun = a.stunned ? 1 : 0, fl = this.flinchAmt();
    this.dive = damp(this.dive, a.state === 'windup' || a.state === 'attack' ? 1 : 0, 10, dt);
    const w = smooth(this.dive);
    this.boom = Math.max(0, this.boom - dt * 3);
    // nervous hover; windup: nose-down dive pose with a little pre-dive pull-up shiver
    B.hull.position.set(noise1(t * 1.9) * 0.05 * (1 - w), Math.sin(t * 3.4) * 0.04 * (1 - w) + w * 0.08, noise1(t * 1.3 + 5) * 0.03);
    B.hull.rotation.set(
      this.tilt.x + w * 1.05 + Math.sin(t * 40) * 0.025 * w - fl * 0.5 + (stun ? noise1(t * 28) * 0.4 : 0),
      noise1(t * 0.7) * 0.12 * (1 - w),
      this.bank.x + noise1(t * 2.3) * 0.05 + (stun ? noise1(t * 31 + 3) * 0.35 : 0));
    this.rotA += dt * (stun ? 12 : 60 + w * 40);
    for (let i = 0; i < 4; i++) { const r = B['rot' + i]; r.rotation.y = (i % 2 ? -1 : 1) * this.rotA + i; r.rotation.x = -w * 0.35; }
    // arming light: slow blink cruising, frantic in the dive
    const rate = w > 0.2 ? 9 + w * 6 : a.moving ? 1.6 : 1.0;
    this.blinkP += dt * rate;
    const on = (this.blinkP % 1) < (w > 0.2 ? 0.5 : 0.25);
    this.inst.setGlow(flick(stun, (on ? 1.6 : 0.25) + w * 0.6 + this.boom * 3), 'g_red');
    this.inst.setGlow(flick(stun, 0.8 + w * 1.2), 'g_orange');
  }
  onDieFlyer() {}
  onDie() {
    this.setupFall(0);
    this.fallV = 1.2; this.landed = false; this.crashH = 0.15;
    this.embers = this.fx('ember', 60); this.fire = this.fx('fire', 16); this.smoke = this.fx('smoke', 16);
    // airburst: warhead cooks off immediately
    this.emitAt(this.B.hull, this.fire, 12, { spread: 1.4, up: 0.6, life: 0.45, color: [1, 0.5, 0.15], jitter: 0.4 }, 0, 0, 0.2);
    this.emitAt(this.B.hull, this.embers, 40, { spread: 5, up: 4, life: 0.8 }, 0, 0, 0.2);
    const fd = this._fallDir;
    this.wreck.add(this.B.rot0, _v.set(3 + fd.x, 3, 2), _w.set(4, 22, 3), 0.04);
    this.wreck.add(this.B.rot1, _v.set(-3, 2.5, 1.5), _w.set(3, 18, 5), 0.04);
    this.wreck.add(this.B.rot3, _v.set(-2, 3.5, -2.5), _w.set(6, 20, 2), 0.04);
  }
  deathUpdate(dt, t) {
    const B = this.B;
    if (Math.random() < dt * 18) this.emitAt(B.hull, this.smoke, 1, { spread: 0.2, up: 0.5, life: 1.1, color: [0.16, 0.15, 0.15], jitter: 0.1 });
    if (this.fall(dt, { g: 16, spin: 8, tumble: 1.6 })) {
      this.onStep?.(3, false);
      this.emitAt(B.hull, this.embers, 20, { spread: 2.5, up: 2.5, life: 0.6 });
      this.emitAt(B.hull, this.smoke, 6, { spread: 0.6, up: 1, life: 1.6, color: [0.2, 0.2, 0.2], jitter: 0.3 });
    }
    if (this.landed) {
      this.body.rotation.z = damp(this.body.rotation.z, 1.5, 6, dt);
      if (t - this.landT > 1.1) { this.body.position.y -= dt * 0.5; for (const it of this.wreck.items) it.obj.position.y -= dt * 0.5; }
    }
    this.inst.setGlow(t < 0.4 ? 3 : Math.max(0, 0.5 - t * 0.3), 'g_red');
    this.inst.setGlow(0, 'g_orange');
    this.inst.setScorch(clamp(t * 1.5, 0, 0.75));
    if ((this.landed && t - this.landT > 1.6) || t > 5) this.deathDone = true;
  }
}

// ======================================================================= GNAT (micro drone, <= 4 meshes)
// Desert-tan shell, dark rotor pods, yellow optic. The 4 rotors share one bone stepped by 90 degrees per frame
// (square layout -> rotors swap places, blades appear to flicker = buzz) so the whole drone is 4 draws.
const CG = { tan: 0xb49a62, tanDk: 0x8a7448, dark: 0x2a2a28, steel: 0x5a5e62, bare: 0xa0a4a8 };
const GR = 0.15;
function buildGnat() {
  const root = new THREE.Group();
  const body = bone('body', root, [0, 0, 0]);
  {
    const P = new Parts(5);
    P.add('paint', G.lathe([[0, -0.09], [0.05, -0.085], [0.075, -0.04], [0.08, 0.02], [0.065, 0.07], [0.035, 0.1], [0, 0.105]], 14), { r: [Math.PI / 2, 0, 0], s: [1, 1.1, 1], c: CG.tan });
    // belly sensor pod + landing skids
    P.add('paint', G.sphere(0.04, 10, 8), { p: [0, -0.075, -0.02], s: [1, 0.8, 1.3], c: CG.dark });
    for (const s of [1, -1]) P.add('paint', G.tube([[s * 0.04, -0.05, 0.04], [s * 0.07, -0.14, 0.05], [s * 0.07, -0.16, 0], [s * 0.07, -0.15, -0.07]], 0.006, 8, 4), { c: CG.dark });
    P.add('paint', G.sphere(0.05, 12, 8, 0, TAU, 0, Math.PI / 2), { p: [0, 0.045, -0.01], s: [1, 0.7, 1.4], c: CG.tanDk });
    for (const [x, z] of [[GR, GR], [-GR, GR], [GR, -GR], [-GR, -GR]]) {
      const len = Math.hypot(x, z), a = Math.atan2(x, z);
      P.add('paint', G.box(0.022, 0.016, len, 0.006), { p: [x / 2, 0.02, z / 2], r: [0, a, 0], c: CG.dark });
      P.add('paint', G.cyl(0.026, 0.022, 0.05, 8), { p: [x, 0.035, z], c: CG.dark });
      P.add('paint', G.cyl(0.004, 0.004, 0.08, 4), { p: [x, -0.03, z], c: CG.dark });
    }
    // twin sting gun under the chin
    P.add('paint', G.box(0.04, 0.03, 0.07, 0.01), { p: [0, -0.06, 0.06], c: CG.dark });
    P.add('paint', G.cyl(0.009, 0.009, 0.08, 6), { p: [0, -0.065, 0.12], r: [Math.PI / 2, 0, 0], c: CG.dark });
    P.add('paint', G.cyl(0.003, 0.003, 0.14, 4), { p: [0.02, 0.12, -0.06], r: [-0.4, 0, -0.1], c: CG.dark });
    P.add('paint', G.cyl(0.003, 0.003, 0.14, 4), { p: [-0.02, 0.12, -0.06], r: [-0.4, 0, 0.1], c: CG.dark });
    P.build(body);
    const E = new Parts(1);
    E.add('g_white', G.sphere(0.03, 10, 8), { p: [0, 0.0, 0.098] });
    E.add('g_white', G.sphere(0.01, 6, 4), { p: [0.027, 0.185, -0.088] });
    buildXGlow(E, body, 'yellow');
  }
  bone('eye', body, [0, 0, 0.11]);
  bone('gun', body, [0, -0.065, 0.17]);
  const props = bone('props', body, [0, 0.065, 0]);
  {
    const P = new Parts(5);
    for (const [x, z, k] of [[GR, GR, 0], [-GR, GR, 1], [GR, -GR, 2], [-GR, -GR, 3]]) {
      P.add('blur', G.cyl(0.072, 0.072, 0.003, 16), { p: [x, 0, z] });
      P.add('blur', G.box(0.14, 0.004, 0.018, 0.001, 1), { p: [x, 0.002, z], r: [0, k * 0.8, 0] });
    }
    P.build(props);
  }
  return root;
}

export class GnatRig extends FlyerBase {
  constructor() {
    super('gnat', buildGnat);
    const B = this.B;
    this.hitboxes = [hb(B.body, 0, -0.02, 0.01, 0.14, 'body'), hb(B.body, 0, 0, 0.09, 0.06, 'head'), hb(B.props, 0, 0, 0, 0.25, 'limb'), hb(B.body, 0, -0.12, 0, 0.08, 'limb')];
    this.muzzles = [B.gun];
    this.eyes = B.eye;
    this.kick = 0; this.step = 0;
    this.deathDuration = 2.2;
  }
  onAttack() { this.kick = 1; }
  animate(dt, a) {
    const B = this.B, t = this.time;
    this.flight(dt, a, { bankK: 0.4, pitchK: 0.06, maxBank: 0.8, maxPitch: 0.45 });
    const stun = a.stunned ? 1 : 0, fl = this.flinchAmt();
    const wind = a.state === 'windup' ? smooth(this.windP) : 0;
    this.kick = Math.max(0, this.kick - dt * 6);
    // erratic insect jitter
    B.body.position.set(noise1(t * 3.1) * 0.06, Math.sin(t * 7.3) * 0.02 + noise1(t * 2.2 + 9) * 0.05, noise1(t * 2.6 + 3) * 0.04 - this.kick * 0.03);
    B.body.rotation.set(this.tilt.x + wind * 0.2 - this.kick * 0.25 - fl * 0.6 + (stun ? noise1(t * 35) * 0.5 : 0) + Math.sin(this.kick * 30) * this.kick * 0.1,
      noise1(t * 1.1) * 0.2, this.bank.x + noise1(t * 3.3) * 0.1 + (stun ? noise1(t * 30 + 4) * 0.5 : 0));
    // rotor buzz: 90-degree steps (square rotor layout) + blur disc shimmer
    this.step = (this.step + 1) % 4;
    B.props.rotation.y = this.step * (Math.PI / 2) + (stun ? noise1(t * 3) * 0.3 : 0);
    B.props.scale.setScalar(0.94 + Math.random() * 0.1);
    this.inst.setGlow(flick(stun, 1 + wind * 1.5 + this.kick), 'g_yellow');
  }
  onDie() {
    this.setupFall(0);
    this.fallV = 0.8; this.landed = false; this.crashH = 0.06;
    this.embers = this.fx('spark', 20); this.smoke = this.fx('smoke', 8);
    this.emitAt(this.B.body, this.embers, 14, { spread: 2.5, up: 2, life: 0.5, color: [1, 0.85, 0.3] });
  }
  deathUpdate(dt, t) {
    const B = this.B;
    if (Math.random() < dt * 10) this.emitAt(B.body, this.smoke, 1, { spread: 0.1, up: 0.4, life: 0.9, color: [0.18, 0.18, 0.18], jitter: 0.05 });
    B.props.scale.setScalar(Math.max(0.01, 1 - t * 1.4));
    if (this.fall(dt, { g: 18, spin: 14, tumble: 2.2, drift: 1.2 })) {
      this.emitAt(B.body, this.embers, 6, { spread: 1, up: 1.5, life: 0.4, color: [1, 0.8, 0.3] });
    }
    if (this.landed) { this.body.rotation.z = damp(this.body.rotation.z, 1.5, 8, dt); if (t - this.landT > 0.8) this.body.position.y -= dt * 0.3; }
    this.inst.setGlow(t < 0.3 ? (Math.random() < 0.5 ? 0.1 : 1.6) : 0, 'g_yellow');
    this.inst.setScorch(clamp(t, 0, 0.6));
    if ((this.landed && t - this.landT > 1.2) || t > 4) this.deathDone = true;
  }
}

// ======================================================================= ZEPPELIN "Dirigible"
// 9 m rigid armoured airship: olive-drab envelope armour with oxblood bands, amber gas cells (weak spot) on the
// lower flanks, armoured gondola with a bomb bay, two side pusher engines + tail prop. Envelope is split into
// fore/aft halves (pivot at the centre band) so it can buckle/sag on death.
const CZ = { olive: 0x5a5e3a, oliveDk: 0x434629, blood: 0x6e2219, steel: 0x4c5056, dark: 0x2a2c30, bare: 0x949aa0, black: 0x151617 };
const ZAX = 0.36, ZRY = 1.1, ZSX = 1.17, ZF = 4.55, ZA = 4.45;
const zr = (z) => { const L = z >= 0 ? ZF : ZA; const u = Math.min(1, Math.abs(z) / L); return ZRY * Math.pow(Math.max(0, 1 - Math.pow(u, 2.6)), 1 / 2.6); };
const ZCELLS = [2.55, 1.05]; // |z| of the cells on each half
const ZPHI = -0.42;          // cells sit below the equator so they are visible from the ground
function zCellPos(z, s) { const r = zr(z); return [s * r * ZSX * Math.cos(ZPHI), r * Math.sin(ZPHI), z]; }

function envelopeHalf(P, sgn) {
  const L = sgn > 0 ? ZF : ZA;
  const prof = [];
  if (sgn > 0) { prof.push([0, 0]); for (let k = 0; k <= 16; k++) { const y = (k / 16) * L; prof.push([zr(y), y]); } prof.push([0, L]); }
  else { prof.push([0, -L]); for (let k = 0; k <= 16; k++) { const y = -L + (k / 16) * L; prof.push([zr(y) || 0.001, y]); } prof.push([0, 0]); }
  P.add('paint', G.lathe(prof, 30), { r: [Math.PI / 2, 0, 0], s: [ZSX, 1, 1], c: CZ.olive });
  // armour bands + overlapping dorsal plates
  for (const z of [1.75, 3.35]) {
    const zz = z * sgn, r = zr(zz);
    P.add('metal', G.torus(r + 0.015, 0.05, 6, 30), { p: [0, 0, zz], s: [ZSX, 1, 1], c: CZ.dark });
  }
  for (let k = 0; k < 4; k++) {
    const zz = sgn * (0.5 + k * 0.95), r = zr(zz);
    P.add('paint', G.box(0.9 * r, 0.09, 0.8, 0.04), { p: [0, r - 0.005, zz], r: [sgn * (k * 0.06), 0, 0], c: k % 2 ? CZ.oliveDk : CZ.olive });
  }
  // longitudinal strakes along the sides
  P.pair('metal', () => G.box(0.08, 0.08, L * 0.5, 0.02), { p: [zr(0) * ZSX * 0.97, 0.08, sgn * L * 0.29], c: CZ.steel });
  // oxblood identification band near the nose / tail
  const zb = sgn * (L - 0.75), rb = zr(zb);
  P.add('paint', G.cyl(rb + 0.02, zr(zb + sgn * 0.2) + 0.02, 0.35, 28, true), { p: [0, 0, zb + sgn * 0.1], r: [Math.PI / 2, 0, 0], s: [ZSX, 1, 1], c: CZ.blood });
  // gas cells: amber lenses in armoured frames on the lower flanks
  for (const zc of ZCELLS) for (const s of [1, -1]) {
    const z = zc * sgn, [x, y] = zCellPos(z, s);
    const ring = G.torus(0.5, 0.06, 6, 22); ring.rotateY(Math.PI / 2); ring.scale(1, 0.72, 1); ring.rotateZ(s * ZPHI); ring.translate(x, y, z);
    P.add('metal', ring, { c: CZ.dark });
    P.add('metal', G.box(0.06, 0.06, 1.0, 0.015), { p: [x * 1.02, y, z], r: [0, 0, s * ZPHI], c: CZ.steel });
  }
  // nose / tail cap
  if (sgn > 0) {
    P.add('metal', G.sphere(0.2, 14, 10), { p: [0, 0, ZF - 0.08], s: [1.1, 1, 0.8], c: CZ.dark });
    P.add('metal', G.cyl(0.04, 0.06, 0.3, 8), { p: [0, 0, ZF + 0.1], r: [Math.PI / 2, 0, 0], c: CZ.bare });
    P.add('hazard', G.cyl(zr(ZF - 0.5) + 0.02, zr(ZF - 0.35) + 0.02, 0.15, 24, true), { p: [0, 0, ZF - 0.42], r: [Math.PI / 2, 0, 0], s: [ZSX, 1, 1], c: 0xffffff, uvMul: [8, 1] });
    P.decal(13, 0.7, 0.7, { p: [zr(2.0) * ZSX + 0.01, 0.35, 2.0], r: [0, Math.PI / 2, 0] });
    P.decal(5, 0.7, 0.7, { p: [-zr(2.0) * ZSX - 0.01, 0.35, 2.0], r: [0, -Math.PI / 2, 0] });
  }
}

function buildZeppelin() {
  const root = new THREE.Group();
  const hull = bone('hull', root, [0, 0, 0]);
  // ---- centre: band, gondola, struts
  {
    const P = new Parts(0.7);
    P.add('metal', G.torus(ZRY + 0.03, 0.09, 8, 32), { p: [0, ZAX, 0], s: [ZSX, 1, 1], c: CZ.dark });
    P.add('paint', G.cyl(ZRY + 0.05, ZRY + 0.05, 0.3, 32, true), { p: [0, ZAX, 0], r: [Math.PI / 2, 0, 0], s: [ZSX, 1, 1], c: CZ.blood });
    // gondola: side profile (z, y) extruded across x
    const prof = [[-1.6, -0.62], [1.45, -0.62], [1.85, -0.9], [1.78, -1.22], [1.35, -1.44], [-1.25, -1.44], [-1.7, -1.1]];
    P.add('paint', G.extrude(prof, 1.1, 0.07, 2), { r: [0, -Math.PI / 2, 0], c: CZ.oliveDk });
    P.pair('paint', () => G.plate(2.6, 0.42, 0.08, 0.12), { p: [0.57, -1.02, 0.05], r: [0, Math.PI / 2, 0], c: CZ.olive });
    P.add('metal', G.box(1.12, 0.12, 2.9, 0.04), { p: [0, -0.66, 0.05], c: CZ.dark });
    // bridge window frame + chin guns
    P.add('metal', G.box(0.9, 0.16, 0.12, 0.03), { p: [0, -0.92, 1.74], r: [-0.5, 0, 0], c: CZ.black });
    P.pair('metal', () => G.cyl(0.05, 0.05, 0.5, 8), { p: [0.32, -1.34, 1.6], r: [Math.PI / 2, 0, 0], c: CZ.steel });
    P.pair('metal', () => G.sphere(0.12, 10, 8), { p: [0.32, -1.32, 1.35], c: CZ.dark });
    // bomb bay well (dark), racked bombs
    P.add('metal', G.box(0.84, 0.3, 1.5, 0.02), { p: [0, -1.29, 0.05], c: CZ.black });
    for (const x of [-0.2, 0.2]) for (const z of [-0.35, 0.35]) {
      P.add('metal', G.capsule(0.11, 0.38, 3, 10), { p: [x, -1.24, z + 0.05], r: [Math.PI / 2, 0, 0], c: CZ.steel });
      P.add('paint', G.cyl(0.113, 0.113, 0.06, 10), { p: [x, -1.24, z + 0.22], r: [Math.PI / 2, 0, 0], c: CZ.blood });
    }
    // struts gondola -> envelope
    for (const z of [-1.2, 0, 1.2]) P.pair('metal', () => G.box(0.08, 0.5, 0.12, 0.02), { p: [0.42, -0.5, z], r: [0, 0, -0.35], c: CZ.steel });
    P.pair('hazard', () => G.box(0.06, 0.08, 2.4, 0.01), { p: [0.565, -0.78, 0.05], c: 0xffffff, uvMul: [1, 10] });
    P.decal(0, 0.5, 0.3, { p: [0, -1.445, -0.95], r: [Math.PI / 2, 0, Math.PI] });
    P.build(hull);
    const E = new Parts(1);
    E.add('g_red', G.box(0.78, 0.06, 0.02, 0.01), { p: [0, -0.92, 1.81], r: [-0.5, 0, 0] });
    E.pair('g_red', () => G.sphere(0.06, 8, 6), { p: [0.3, -0.92, 1.78] });
    E.build(hull);
    const O = new Parts(1);
    O.add('g_orange', G.box(0.78, 0.02, 1.4, 0.005), { p: [0, -1.15, 0.05] });
    O.build(hull);
  }
  bone('eye', hull, [0, -0.92, 1.84]);
  bone('bay', hull, [0, -1.5, 0.05]);
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    const d = bone('door' + n, hull, [s * 0.44, -1.47, 0.05]);
    const P = new Parts(0.7);
    P.add('paint', G.box(0.44, 0.05, 1.56, 0.015), { p: [-s * 0.22, 0, 0], c: CZ.olive });
    P.add('paint', G.box(0.05, 0.06, 1.5, 0.01), { p: [-s * 0.42, 0.01, 0], c: CZ.blood });
    P.build(d);
  }
  // ---- fore half
  const fore = bone('fore', hull, [0, ZAX, 0]);
  {
    const P = new Parts(0.6); envelopeHalf(P, 1); P.build(fore);
    const E = new Parts(1);
    for (const zc of ZCELLS) for (const s of [1, -1]) { const [x, y] = zCellPos(zc, s); E.add('g_amber', G.sphere(0.5, 16, 12), { p: [x * 0.985, y * 0.985, zc], s: [0.3, 0.72, 1.0], r: [0, 0, s * ZPHI] }); }
    E.build(fore);
    const R = new Parts(1);
    R.add('g_red', G.sphere(0.06, 8, 6), { p: [0, 0, ZF + 0.26] });
    R.pair('g_red', () => G.sphere(0.06, 8, 6), { p: [zr(3.0) * ZSX + 0.03, 0.08, 3.0] });
    R.build(fore);
  }
  // ---- aft half: cells, fins, engines
  const aft = bone('aft', hull, [0, ZAX, 0]);
  {
    const P = new Parts(0.6); envelopeHalf(P, -1);
    // cruciform tail fins (swept extrusions)
    const fin = (pts, rz) => { const g = G.extrude(pts, 0.1, 0.03); g.rotateY(-Math.PI / 2); if (rz) g.rotateZ(rz); return g; };
    const top = [[-3.0, 0.5], [-4.25, 0.3], [-4.5, 1.08], [-4.02, 1.12]];
    P.add('paint', fin(top), { c: CZ.oliveDk });
    P.add('paint', fin([[-3.1, -0.45], [-4.25, -0.3], [-4.45, -0.88], [-4.0, -0.92]]), { c: CZ.oliveDk });
    P.add('paint', fin(top.map(([z, y]) => [z, y * 1.35]), -Math.PI / 2), { c: CZ.oliveDk });
    P.add('paint', fin(top.map(([z, y]) => [z, y * 1.35]), Math.PI / 2), { c: CZ.oliveDk });
    P.add('hazard', G.box(0.11, 0.6, 0.1, 0.02), { p: [0, 0.8, -4.36], r: [-0.3, 0, 0], c: 0xffffff, uvMul: [1, 4] });
    P.add('paint', G.box(0.11, 0.24, 0.5, 0.02), { p: [0, 0.82, -3.75], r: [0.05, 0, 0], c: CZ.blood });
    // side engines on pylons
    for (const s of [1, -1]) {
      P.add('metal', G.box(1.1, 0.12, 0.55, 0.04), { p: [s * 1.45, -0.32, -1.95], r: [0, 0, s * 0.2], c: CZ.steel });
      P.add('metal', G.lathe([[0.0, -0.6], [0.2, -0.58], [0.3, -0.4], [0.32, 0.2], [0.27, 0.5], [0.16, 0.6], [0.0, 0.6]], 16), { p: [s * 2.02, -0.46, -1.95], r: [Math.PI / 2, 0, 0], c: CZ.dark });
      P.add('paint', G.cyl(0.335, 0.335, 0.3, 16, true), { p: [s * 2.02, -0.46, -1.75], r: [Math.PI / 2, 0, 0], c: CZ.blood });
      P.add('metal', G.cyl(0.06, 0.06, 0.4, 8), { p: [s * 2.02, -0.46, -2.62], r: [Math.PI / 2, 0, 0], c: CZ.bare });
    }
    P.add('metal', G.cyl(0.07, 0.12, 0.45, 10), { p: [0, 0, -ZA - 0.05], r: [Math.PI / 2, 0, 0], c: CZ.dark });
    P.build(aft);
    const E = new Parts(1);
    for (const zc of ZCELLS) for (const s of [1, -1]) { const [x, y] = zCellPos(-zc, s); E.add('g_amber', G.sphere(0.5, 16, 12), { p: [x * 0.985, y * 0.985, -zc], s: [0.3, 0.72, 1.0], r: [0, 0, s * ZPHI] }); }
    E.add('g_orange', G.cyl(0.24, 0.24, 0.02, 14), { p: [2.02, -0.46, -2.42], r: [Math.PI / 2, 0, 0] });
    E.add('g_orange', G.cyl(0.24, 0.24, 0.02, 14), { p: [-2.02, -0.46, -2.42], r: [Math.PI / 2, 0, 0] });
    E.build(aft);
  }
  const prop = (name, parent, p, r) => {
    const b = bone(name, parent, p);
    const P = new Parts(1.5);
    for (let k = 0; k < 3; k++) P.add('metal', G.box(0.1, r * 0.95, 0.03, 0.01), { p: [Math.sin((k / 3) * TAU) * r * 0.48, Math.cos((k / 3) * TAU) * r * 0.48, 0], r: [0.25, 0, -(k / 3) * TAU], c: CZ.dark });
    P.add('metal', G.cone(0.1, 0.22, 10), { p: [0, 0, -0.1], r: [-Math.PI / 2, 0, 0], c: CZ.bare });
    P.add('blur', G.cyl(r, r, 0.01, 24), { r: [Math.PI / 2, 0, 0] });
    P.build(b);
  };
  prop('propL', aft, [2.02, -0.46, -2.78], 0.66);
  prop('propR', aft, [-2.02, -0.46, -2.78], 0.66);
  prop('propT', aft, [0, 0, -ZA - 0.32], 0.55);
  return root;
}

export class ZeppelinRig extends FlyerBase {
  constructor() {
    super('zeppelin', buildZeppelin);
    const B = this.B;
    const cells = [];
    for (const zc of ZCELLS) for (const s of [1, -1]) {
      const [x, y] = zCellPos(zc, s);
      cells.push(hb(B.fore, x * 1.08, y * 1.08, zc, 0.5, 'core'));
      cells.push(hb(B.aft, x * 1.08, y * 1.08, -zc, 0.5, 'core'));
    }
    this.hitboxes = [
      ...cells,
      hb(B.hull, 0, ZAX, 0, 1.38, 'body'),
      hb(B.fore, 0, 0, 1.55, 1.36, 'body'), hb(B.fore, 0, 0, 3.0, 1.2, 'body'), hb(B.fore, 0, 0, 4.1, 0.75, 'body'),
      hb(B.aft, 0, 0, -1.55, 1.36, 'body'), hb(B.aft, 0, 0, -3.0, 1.15, 'body'), hb(B.aft, 0, 0, -4.1, 0.7, 'body'),
      hb(B.hull, 0, -1.05, 1.0, 0.6, 'body'), hb(B.hull, 0, -1.05, -0.7, 0.6, 'body'),
      hb(B.aft, 0, 0.85, -4.0, 0.5, 'limb'), hb(B.aft, 0, -0.7, -4.0, 0.45, 'limb'),
      hb(B.aft, 1.2, 0, -4.0, 0.55, 'limb'), hb(B.aft, -1.2, 0, -4.0, 0.55, 'limb'),
      hb(B.aft, 2.0, -0.46, -2.1, 0.55, 'limb'), hb(B.aft, -2.0, -0.46, -2.1, 0.55, 'limb'),
    ];
    this.muzzles = [B.bay];
    this.eyes = B.eye;
    this.rotA = 0; this.bayOpen = 0; this.dropT = -1;
    this.deathDuration = 11;
  }
  onAttack() { this.dropT = 0; }
  animate(dt, a) {
    const B = this.B, t = this.time;
    this.flight(dt, a, { bankK: 0.08, pitchK: 0.02, maxBank: 0.1, maxPitch: 0.05 });
    const stun = a.stunned ? 1 : 0, fl = this.flinchAmt();
    // slow heavy wallow
    B.hull.position.set(0, Math.sin(t * 0.7) * 0.12, 0);
    B.hull.rotation.set(this.tilt.x + Math.sin(t * 0.45) * 0.025 + fl * 0.03 + (stun ? noise1(t * 9) * 0.03 : 0), 0, this.bank.x + Math.sin(t * 0.35 + 1) * 0.03);
    // envelope breathing (armour flexes)
    const br = 1 + Math.sin(t * 1.3) * 0.006;
    B.fore.scale.set(br, br, 1); B.aft.scale.set(br, br, 1);
    B.fore.rotation.x = fl * 0.02; B.aft.rotation.x = -fl * 0.02;
    // props
    this.rotA += dt * (stun ? 2 : a.moving ? 16 : 9);
    B.propL.rotation.z = this.rotA; B.propR.rotation.z = -this.rotA; B.propT.rotation.z = this.rotA * 1.2;
    // bomb bay: opens in windup, stays open through the burst (~1.6 s), closes after
    if (this.dropT >= 0) { this.dropT += dt; if (this.dropT > 2.0) this.dropT = -1; }
    const open = a.state === 'windup' || a.state === 'attack' || this.dropT >= 0 ? 1 : 0;
    this.bayOpen = damp(this.bayOpen, open, open ? 6 : 2.5, dt);
    B.doorL.rotation.z = this.bayOpen * 1.45; B.doorR.rotation.z = -this.bayOpen * 1.45;
    const pulse = 0.85 + 0.15 * Math.sin(t * 2.2) + 0.08 * noise1(t * 6);
    this.inst.setGlow(flick(stun, pulse + fl * 0.8), 'g_amber');
    this.inst.setGlow(flick(stun, 0.3 + this.bayOpen * 1.3 + (this.dropT >= 0 ? 0.4 * Math.sin(t * 20) : 0)), 'g_orange');
    this.inst.setGlow(flick(stun, Math.sin(t * 2.5) > 0.7 ? 1.6 : 0.9), 'g_red');
  }
  onDie() {
    this.setupFall(0);
    this.fallV = 0; this.landed = false; this.impact2 = false;
    this.embers = this.fx('ember', 120); this.fire = this.fx('firebig', 70); this.smoke = this.fx('smokebig', 40);
    this.sag = 0;
  }
  deathUpdate(dt, t) {
    const B = this.B;
    // cells rupture one by one, flames lick out of them
    const cellT = [0.0, 0.35, 0.7, 1.0, 1.3, 1.6, 1.9, 2.2];
    const burning = Math.min(8, cellT.filter((c) => t >= c).length);
    if (Math.random() < dt * (6 + burning * 2.5)) {
      const k = Math.floor(Math.random() * burning), zc = ZCELLS[k % 2], s = (k >> 1) % 2 ? 1 : -1, half = k >= 4 ? B.aft : B.fore;
      const [x, y] = zCellPos(zc, s);
      this.emitAt(half, this.fire, 2, { spread: 0.6, up: 1.4, life: 0.9, color: [1, 0.45, 0.12], jitter: 0.5 }, x, y + 0.2, half === B.aft ? -zc : zc);
      if (Math.random() < 0.5) this.emitAt(half, this.embers, 6, { spread: 2, up: 2.5, life: 1 }, x, y, half === B.aft ? -zc : zc);
    }
    if (Math.random() < dt * 9) this.emitAt(B.hull, this.smoke, 1, { spread: 0.8, up: 1.6, life: 3, color: [0.14, 0.13, 0.13], jitter: 2 }, 0, ZAX + 0.8, (Math.random() - 0.5) * 6);
    // sag: halves buckle at the centre band, then the nose drops and it falls nose first
    this.sag = damp(this.sag, 1, 1.2, dt);
    this.rotA += dt * Math.max(0, 9 - t * 3);
    B.propL.rotation.z = this.rotA; B.propR.rotation.z = -this.rotA; B.propT.rotation.z = this.rotA;
    if (!this.landed) {
      B.fore.rotation.x = this.sag * 0.2; B.aft.rotation.x = -this.sag * 0.16;
      const pitch = smooth(clamp((t - 0.6) / 2.6, 0, 1)) * 0.55;
      this.body.rotation.x = pitch;
      this.fallV -= dt * (t < 1 ? 1.5 : 5.5);
      this.body.position.y += this.fallV * dt;
      this.body.position.z += dt * 0.8;
      const nose = this.localPos(B.fore, _v, 0, 0, ZF);
      if (nose.y <= this.groundY + 0.25) {
        this.landed = true; this.landT = t; this.fallV *= 0.35;
        this.onStep?.(4, true);
        this.emitAt(B.fore, this.embers, 60, { spread: 6, up: 6, life: 1.3 }, 0, 0, ZF - 0.5);
        this.emitAt(B.fore, this.fire, 14, { spread: 2, up: 2, life: 1.0, color: [1, 0.5, 0.15], jitter: 1.5 }, 0, 0, ZF - 1);
        this.emitAt(B.fore, this.smoke, 10, { spread: 2.5, up: 2, life: 3.5, color: [0.22, 0.2, 0.19], jitter: 2 }, 0, 0, ZF - 1);
        const fd = this._fallDir;
        this.wreck.add(B.propL, _v.set(4, 5, fd.z * 2), _w.set(3, 1, 6), 0.4, { bounce: 0.25 });
        this.wreck.add(B.doorR, _v.set(-3, 4, 2), _w.set(5, 2, 2), 0.06);
        this.wreck.add(B.propT, _v.set(0.5, 6, -3), _w.set(6, 1, 3), 0.35);
      }
    } else {
      // tail comes down after the nose: pitch back toward level while the hull settles onto the gondola
      const lt = t - this.landT;
      this.body.rotation.x = damp(this.body.rotation.x, 0.08, 1.6, dt);
      B.fore.rotation.x = damp(B.fore.rotation.x, 0.12, 2, dt); B.aft.rotation.x = damp(B.aft.rotation.x, -0.08, 2, dt);
      this.body.position.y = damp(this.body.position.y, this.groundY + 1.25, 2.2, dt);
      if (!this.impact2 && lt > 0.9) {
        this.impact2 = true; this.onStep?.(4, true);
        this.emitAt(B.aft, this.embers, 50, { spread: 6, up: 5, life: 1.2 }, 0, 0, -3);
        this.emitAt(B.aft, this.smoke, 10, { spread: 2, up: 1.5, life: 3.5, color: [0.22, 0.2, 0.19], jitter: 2 }, 0, 0, -3);
      }
      if (Math.random() < dt * 20) this.emitAt(B.hull, this.fire, 1, { spread: 0.6, up: 1.6, life: 1.1, color: [1, 0.42, 0.12], jitter: 1.5 }, (Math.random() - 0.5) * 2, ZAX + 0.6, (Math.random() - 0.5) * 7);
      if (lt > 5.2) { this.body.position.y -= dt * 1.2; for (const it of this.wreck.items) it.obj.position.y -= dt * 1.2; }
      if (lt > 6.6) this.deathDone = true;
    }
    this.inst.setGlow(Math.max(0, 1.6 - burning * 0.2) * (Math.random() < 0.3 ? 0.4 : 1), 'g_amber');
    this.inst.setGlow(Math.max(0, 1 - t), 'g_orange');
    this.inst.setGlow(t < 1.2 ? (Math.random() < 0.5 ? 0.1 : 1.5) : 0, 'g_red');
    this.inst.setScorch(clamp(t * 0.12, 0, 0.65));
    if (t > 16) this.deathDone = true;
  }
}
