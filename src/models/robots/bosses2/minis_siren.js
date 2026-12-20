// "Siren" mini-boss: hovering signal jammer (flyer, built around local y = 0; EnemyManager lifts the root to
// hoverHeight). Armoured violet-grey sphere with cream trim, a big flared sonic horn on the front (+Z) whose
// throat holds the glowing pink core (weak spot 'core'; a second 'core' sphere at the pink rear vent), three
// telescoping antenna masts on top, four gimballed thruster pods with cables, red sensor eyes.
// Moves: hack (antennas telescope out, pulse pink, radio rings), ring (bell flares + vibrates, sonic wave
// leaves the horn), intro (boot: bell unfolds, antennas extend, pods light), stagger. Phase 1: an antenna snaps
// off (debris falls to the ground), an armour cap breaks away, the stump sparks for the rest of the fight.
// attack() = three-shot pink bolt burst out of the horn (muzzles[0] = horn mouth). Death: spirals down.
import * as THREE from 'three';
import { G, Parts, bone, hb, OneShot, clamp, lerp, smooth, damp, spring, easeOut, easeIn, bump, noise1, TAU } from '../heavyKit.js';
import { HeavyRig } from '../heavyRig.js';
import { makeFlash } from '../expansion/bosses_common.js';
import { customGlowMat, buildCustom, PhaseDebris, applyPhases, refuseAutoLimbs } from './minis_kit.js';

const C = { shell: 0x443c5a, shellLt: 0x6a6080, trim: 0xd6ccb8, steel: 0x50545c, dark: 0x22222a, bare: 0xa4a8b0, black: 0x141418, copper: 0xb06a3a };
const PINK = 0xff2ab4;
const BODY_R = 0.72;
const PODS = [[0.86, -0.32, 0.36], [-0.86, -0.32, 0.36], [0.8, -0.34, -0.42], [-0.8, -0.34, -0.42]];
// antenna masts: base position on the hull + tilt (z roll, x pitch)
const ANT = [[0, 0.68, -0.12, 0, -0.15], [0.42, 0.52, -0.22, -0.5, -0.2], [-0.42, 0.52, -0.22, 0.5, -0.2]];
const BELL_LEN = 0.78, BELL_R = 0.98;
const pink = () => customGlowMat('g_pink', PINK, 3.0);

function buildSiren() {
  const root = new THREE.Group();
  const hull = bone('hull', root, [0, 0, 0]);
  {
    const P = new Parts(0.7);
    // armoured sphere: slightly squashed lathe + armour bands + cheek plates
    const prof = []; for (let i = 0; i <= 14; i++) { const a = -Math.PI / 2 + (i / 14) * Math.PI; prof.push([Math.max(0.001, Math.cos(a) * BODY_R), Math.sin(a) * BODY_R * 0.94]); }
    P.add('paint', G.lathe(prof, 28), { c: C.shell });
    P.add('metal', G.torus(BODY_R * 1.0, 0.045, 6, 32), { r: [Math.PI / 2, 0, 0], c: C.trim });
    P.add('metal', G.torus(BODY_R * 0.97, 0.035, 6, 32), { r: [0, 0, Math.PI / 2], s: [1, 0.96, 1], c: C.steel });
    P.pair('paint', () => G.sphere(BODY_R + 0.05, 14, 8, -0.55, 1.1, 0.75, 0.9), { r: [0, Math.PI / 2, 0], c: C.shellLt });
    P.pair('paint', () => G.box(0.06, 0.06, 0.5, 0.02), { p: [0.66, 0.3, 0.05], r: [0, 0, -0.45], c: C.trim });
    P.add('paint', G.sphere(BODY_R + 0.04, 16, 6, 0, TAU, Math.PI * 0.78, Math.PI * 0.22), { c: C.shellLt });
    // front collar where the horn plugs in
    P.add('metal', G.cyl(0.42, 0.46, 0.22, 20), { p: [0, 0, 0.62], r: [Math.PI / 2, 0, 0], c: C.dark });
    P.add('metal', G.bolts(0.4, 12, 0.025, 0.04), { p: [0, 0, 0.74], r: [Math.PI / 2, 0, 0], c: C.bare });
    // rear vent (second weak spot): stepped cone with grille rings
    P.add('metal', G.lathe([[0.36, 0], [0.4, -0.08], [0.34, -0.2], [0.26, -0.24], [0.24, -0.1]], 20), { p: [0, 0, -0.66], r: [Math.PI / 2, 0, 0], c: C.steel });
    for (let i = 0; i < 3; i++) P.add('metal', G.torus(0.12 + i * 0.05, 0.012, 4, 18), { p: [0, 0, -0.86 + i * 0.02], c: C.dark });
    P.add('metal', G.box(0.5, 0.02, 0.02, 0.005), { p: [0, 0, -0.87], c: C.dark });
    P.add('metal', G.box(0.02, 0.5, 0.02, 0.005), { p: [0, 0, -0.87], c: C.dark });
    // antenna mast bases (stumps stay when a mast snaps)
    for (const [x, y, z, rz, rx] of ANT) {
      const M = new THREE.Object3D(); M.position.set(x, y, z); M.rotation.set(rx, 0, rz); M.updateMatrix();
      const at = (d) => new THREE.Vector3(0, d, 0).applyMatrix4(M.matrix).toArray();
      P.add('metal', G.cyl(0.09, 0.11, 0.14, 12), { p: at(0), r: [rx, 0, rz], c: C.dark });
      P.add('metal', G.cyl(0.055, 0.055, 0.34, 10), { p: at(0.17), r: [rx, 0, rz], c: C.steel });
      for (let k = 0; k < 3; k++) P.add('metal', G.cyl(0.085, 0.085, 0.025, 12), { p: at(0.1 + k * 0.08), r: [rx, 0, rz], c: C.copper });
    }
    // sensor brow + keel sensor
    P.add('metal', G.box(0.42, 0.12, 0.18, 0.04), { p: [0, 0.5, 0.42], r: [-0.6, 0, 0], c: C.dark });
    P.add('metal', G.cyl(0.1, 0.16, 0.22, 12), { p: [0, -0.74, 0.05], c: C.dark });
    P.add('metal', G.sphere(0.12, 12, 8, 0, TAU, Math.PI / 2, Math.PI / 2), { p: [0, -0.84, 0.05], c: C.steel });
    // pod struts + cables (hoses) to the pods, dangling data cables below
    for (const [x, y, z] of PODS) {
      P.add('metal', G.box(Math.abs(x) * 0.5, 0.07, 0.1, 0.02), { p: [x * 0.72, y * 0.85, z * 0.85], r: [0, -Math.atan2(z, Math.abs(x)) * Math.sign(x), 0], c: C.steel });
      P.add('dark', G.hose([[x * 0.55, y * 0.3, z * 0.6], [x * 0.8, y + 0.18, z * 0.95], [x, y + 0.08, z]], 0.03, 6), { c: C.black });
    }
    P.add('dark', G.hose([[0.2, -0.6, -0.2], [0.28, -0.9, -0.3], [0.2, -1.12, -0.18]], 0.022, 6), { c: C.black });
    P.add('dark', G.hose([[-0.15, -0.62, -0.25], [-0.25, -0.95, -0.2], [-0.18, -1.05, -0.04]], 0.02, 6), { c: C.black });
    P.add('metal', G.cyl(0.04, 0.03, 0.08, 8), { p: [0.2, -1.15, -0.18], c: C.copper });
    P.decal(3, 0.3, 0.3, { p: [0.71, 0.05, -0.22], r: [0, Math.PI / 2 + 0.3, 0] });
    P.decal(4, 0.32, 0.32, { p: [-0.71, 0.05, -0.22], r: [0, -Math.PI / 2 - 0.3, 0] });
    P.build(hull);
    const R = new Parts(1);
    R.pair('g_red', () => G.sphere(0.045, 8, 6), { p: [0.11, 0.55, 0.5] });
    R.add('g_red', G.box(0.3, 0.025, 0.02, 0.005), { p: [0, 0.47, 0.55], r: [-0.6, 0, 0] });
    R.build(hull);
    const K = new Parts(1);
    K.add('g_white', G.cyl(0.2, 0.2, 0.02, 18), { p: [0, 0, -0.85], r: [Math.PI / 2, 0, 0] });
    K.add('g_white', G.torus(0.42, 0.015, 4, 32), { p: [0, 0, 0.73] });
    buildCustom(K, hull, pink());
  }
  bone('eye', hull, [0, 0.55, 0.52]);
  // armour cap that breaks away in phase 1
  const cap = bone('capPlate', hull, [-0.38, 0.42, 0.2]);
  {
    const P = new Parts(0.7);
    P.add('paint', G.sphere(BODY_R + 0.07, 10, 6, 0, 1.2, 0.35, 0.7), { p: [0.38, -0.42, -0.2], r: [0, Math.PI * 1.15, 0], c: C.shellLt });
    P.add('paint', G.box(0.04, 0.04, 0.42, 0.01), { p: [-0.12, 0.1, 0.05], r: [0.2, 0.5, 0.75], c: C.trim });
    P.build(cap);
  }
  // horn throat (holds the pink core)
  const horn = bone('horn', hull, [0, 0, 0.66]);
  {
    const P = new Parts(0.7);
    P.add('metal', G.lathe([[0.36, 0], [0.32, 0.1], [0.27, 0.3], [0.26, 0.5], [0.3, 0.62]], 22), { r: [Math.PI / 2, 0, 0], c: C.steel });
    P.add('metal', G.lathe([[0.29, 0.62], [0.24, 0.5], [0.24, 0.3], [0.3, 0.05]], 22), { r: [Math.PI / 2, 0, 0], c: C.dark });
    for (const z of [0.12, 0.3, 0.48]) P.add('paint', G.torus(0.3, 0.04, 6, 22), { p: [0, 0, z], c: z === 0.3 ? C.trim : C.shell });
    // core cage (spokes holding the emitter sphere)
    for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; P.add('metal', G.box(0.02, 0.2, 0.02, 0.005), { p: [Math.cos(a) * 0.17, Math.sin(a) * 0.17, 0.36], r: [0, 0, a - Math.PI / 2], c: C.bare }); }
    P.add('metal', G.cyl(0.08, 0.1, 0.12, 12), { p: [0, 0, 0.18], r: [Math.PI / 2, 0, 0], c: C.dark });
    P.build(horn);
    const K = new Parts(1);
    K.add('g_white', G.sphere(0.15, 16, 12), { p: [0, 0, 0.36] });
    K.add('g_white', G.torus(0.25, 0.012, 4, 24), { p: [0, 0, 0.56] });
    buildCustom(K, horn, pink());
  }
  bone('core', horn, [0, 0, 0.36]);
  // flared bell (flares / vibrates on the scream)
  const bell = bone('bell', horn, [0, 0, 0.58]);
  {
    const P = new Parts(0.7);
    const out = [], inn = [];
    for (let i = 0; i <= 12; i++) { const s = i / 12; const r = 0.3 + (BELL_R - 0.3) * Math.pow(s, 2.2); out.push([r, s * BELL_LEN]); inn.push([r - 0.035, s * BELL_LEN + 0.01]); }
    P.add('paint', G.lathe(out, 28), { r: [Math.PI / 2, 0, 0], c: C.shell });
    P.add('paint', G.lathe(inn.slice().reverse(), 28), { r: [Math.PI / 2, 0, 0], c: 0x1c1824 });
    P.add('metal', G.torus(BELL_R - 0.015, 0.04, 6, 36), { p: [0, 0, BELL_LEN], c: C.trim });
    P.add('metal', G.torus(0.32, 0.04, 6, 22), { p: [0, 0, 0.02], c: C.steel });
    // outer ribs following the flare
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * TAU, pts = [];
      for (let i = 1; i <= 6; i++) { const s = i / 6, r = 0.3 + (BELL_R - 0.3) * Math.pow(s, 2.2) + 0.025; pts.push([Math.cos(a) * r, Math.sin(a) * r, s * BELL_LEN - 0.02]); }
      P.add('metal', G.tube(pts, 0.022, 10, 4), { c: k % 2 ? C.steel : C.trim });
    }
    P.build(bell);
    const K = new Parts(1);
    for (const s of [0.45, 0.72, 0.92]) { const r = 0.3 + (BELL_R - 0.3) * Math.pow(s, 2.2) - 0.05; K.add('g_white', G.torus(r, 0.014, 4, 32), { p: [0, 0, s * BELL_LEN + 0.01] }); }
    buildCustom(K, bell, pink());
  }
  bone('mouth', bell, [0, 0, BELL_LEN]);
  // antenna extensions (telescope out of the mast bases)
  ANT.forEach(([x, y, z, rz, rx], i) => {
    const mast = bone('mast' + i, hull, [x, y, z]);
    mast.rotation.set(rx, 0, rz);
    const ant = bone('ant' + i, mast, [0, 0.3, 0]);
    const P = new Parts(1.5);
    const L = i === 0 ? 0.8 : 0.62;
    P.add('metal', G.cyl(0.03, 0.038, L, 8), { p: [0, L / 2 - 0.2, 0], c: C.bare });
    P.add('metal', G.cyl(0.05, 0.05, 0.05, 8), { p: [0, L * 0.45, 0], c: C.copper });
    P.add('metal', G.cyl(0.024, 0.024, 0.5, 6), { p: [0, -0.43, 0], c: C.steel });
    P.add('metal', G.box(0.26, 0.025, 0.025, 0.005), { p: [0, L * 0.62, 0], c: C.steel });
    P.add('metal', G.box(0.16, 0.025, 0.025, 0.005), { p: [0, L * 0.78, 0], c: C.steel });
    P.add('metal', G.cyl(0.012, 0.012, 0.3, 5), { p: [0, L - 0.05, 0], c: C.bare });
    P.build(ant);
    const K = new Parts(1);
    K.add('g_white', G.sphere(0.04, 10, 8), { p: [0, L + 0.08, 0] });
    K.add('g_white', G.sphere(0.025, 6, 5), { p: [0.13, L * 0.62, 0] });
    K.add('g_white', G.sphere(0.025, 6, 5), { p: [-0.13, L * 0.62, 0] });
    buildCustom(K, ant, pink());
    bone('tip' + i, ant, [0, L + 0.1, 0]);
  });
  // thruster pods (gimballed)
  PODS.forEach(([x, y, z], i) => {
    const pod = bone('pod' + i, hull, [x, y, z]);
    const P = new Parts(1);
    P.add('paint', G.capsule(0.13, 0.16, 4, 12), { c: C.shell });
    P.add('metal', G.cyl(0.15, 0.12, 0.12, 14), { p: [0, -0.18, 0], c: C.dark });
    P.add('metal', G.torus(0.13, 0.02, 4, 14), { p: [0, -0.24, 0], r: [Math.PI / 2, 0, 0], c: C.bare });
    P.add('metal', G.box(0.04, 0.2, 0.18, 0.01), { p: [Math.sign(x) * 0.13, 0.02, 0], c: C.trim });
    P.build(pod);
    const E = new Parts(1);
    E.add('g_amber', G.cyl(0.1, 0.1, 0.02, 12), { p: [0, -0.245, 0] });
    E.build(pod);
  });
  return root;
}

let WAVE_GEO = null, RING_GEO = null;
const _v = new THREE.Vector3(), _w = new THREE.Vector3();

export class SirenRig extends HeavyRig {
  constructor() {
    super('siren', buildSiren);
    const B = this.B;
    // explicit spheres cover nearly everything so the automatic limb fit adds nothing in front of the horn core
    this.hitboxes = [
      hb(B.horn, 0, 0, 0.45, 0.42, 'core'), // throat core: shots into the bell mouth count
      hb(B.hull, 0, 0, -0.84, 0.24, 'core'), // rear vent
      hb(B.hull, 0, 0.5, 0.42, 0.17, 'head'),
      hb(B.hull, 0, 0, -0.05, 0.8, 'body'),
      hb(B.hull, 0, -0.82, 0.04, 0.24, 'limb'),
      hb(B.hull, 0, 0.62, -0.18, 0.3, 'limb'),
    ];
    // bell rim: ring of spheres (leaves the mouth open so shots reach the throat core)
    for (let k = 0; k < 8; k++) { const a = (k / 8) * TAU; this.hitboxes.push(hb(B.bell, Math.cos(a) * 0.78, Math.sin(a) * 0.78, 0.56, 0.34, 'body')); }
    for (let i = 0; i < 4; i++) this.hitboxes.push(hb(B['pod' + i], 0, -0.05, 0, 0.25, 'limb'));
    for (let i = 0; i < 3; i++) this.hitboxes.push(hb(B['ant' + i], 0, (i === 0 ? 0.8 : 0.62) * 0.56, 0, 0.19, 'limb'));
    // the automatic limb fit would drop big spheres into the bell mouth, in front of the throat core
    refuseAutoLimbs(this, [B.bell, B.horn, B.hull]);
    this.muzzles = [B.mouth, B.tip0];
    this.eyes = B.eye;
    this.flashM = makeFlash(PINK, 0.3, 4); B.bell.add(this.flashM); this.flashM.position.set(0, 0, BELL_LEN + 0.05);
    // sonic wave (ring leaving the horn) + radio ring (hack), own materials, shared geometry
    WAVE_GEO ||= (() => { const g = new THREE.TorusGeometry(1, 0.06, 6, 40); g.userData.shared = true; return g; })();
    RING_GEO ||= (() => { const g = new THREE.RingGeometry(0.9, 1, 48); g.rotateX(-Math.PI / 2); g.userData.shared = true; return g; })();
    const addMat = () => new THREE.MeshBasicMaterial({ color: new THREE.Color(PINK).multiplyScalar(2.2), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, side: THREE.DoubleSide });
    this.wave = new THREE.Mesh(WAVE_GEO, addMat()); this.wave.userData.ownMat = true; this.wave.visible = false; this.wave.renderOrder = 4;
    B.horn.add(this.wave);
    this.radio = new THREE.Mesh(RING_GEO, addMat()); this.radio.userData.ownMat = true; this.radio.visible = false; this.radio.renderOrder = 4;
    B.hull.add(this.radio);
    this.debris = new PhaseDebris(this);
    this.burst = new OneShot(0.5);
    this.phase = 0; this.ext = [0.1, 0.1, 0.1]; this.flare = 0; this.charge = 0; this.lastShot = -1;
    this.rock = { x: 0, v: 0 }; this.kick = { x: 0, v: 0 };
    this.prevYaw = null; this.bank = { x: 0, v: 0 }; this.tilt = 0;
    this.sparks = null;
    this.deathDuration = 4.4;
  }

  setPhase(i) {
    applyPhases(this, i, (k) => {
      if (k !== 1) return;
      const B = this.B;
      this.debris.breakOff(B.ant1, _v.set(2.5, 2.5, -0.5), _w.set(3, 1, 5), 0.12, 4);
      this.debris.breakOff(B.capPlate, _v.set(-2.2, 3, 0.8), _w.set(2, 4, 1), 0.2, 4);
      this.sparks ||= this.fx('spark', 70);
      this._spark(14);
    });
  }

  onAttack() { this.burst.start(); this.lastShot = -1; }

  _spark(n, where = 1) {
    this.sparks ||= this.fx('spark', 70);
    const [x, y, z] = ANT[where];
    const p = this.localPos(this.B['mast' + where], _v, 0, 0.34, 0);
    this.sparks.emit(p.x, p.y, p.z, n, { spread: 1.4, up: 1.6, life: 0.55, color: [1, 0.55, 0.85], jitter: 0.05 });
  }

  animate(dt, a) {
    const B = this.B, t = this.time;
    this.debris.update(dt);
    const move = a.move || '', st = a.moveStage || '', mt = clamp(a.moveT || 0, 0, 1);
    const stun = a.stunned || a.state === 'stunned' ? 1 : 0;
    const fl = this.flinchAmt();
    const hackTele = move === 'hack' && st === 'tele' ? smooth(mt) : 0;
    const hackAct = move === 'hack' && st === 'act' ? 1 : 0;
    const ringTele = move === 'ring' && st === 'tele' ? mt : 0;
    const ringAct = move === 'ring' && st === 'act';
    const intro = move === 'intro' ? mt : -1;
    const stag = move === 'stagger' ? bump(mt, 0, 1) : 0;
    // flight: bank into turns, tilt into speed
    const yaw = this.root.rotation.y;
    let wy = 0;
    if (this.prevYaw != null) { let d = yaw - this.prevYaw; d = Math.atan2(Math.sin(d), Math.cos(d)); wy = clamp(d / Math.max(dt, 1e-4), -3, 3); }
    this.prevYaw = yaw;
    spring(this.bank, clamp(-wy * 0.25, -0.4, 0.4), 20, 6, dt);
    this.tilt = damp(this.tilt, clamp((a.moving ? a.speed || 0 : 0) * 0.06, 0, 0.25), 3, dt);
    spring(this.rock, 0, 40, 6, dt);
    spring(this.kick, 0, 160, 14, dt);
    // attack burst: 3 shots, 0.12 s apart
    const bk = this.burst.tick(dt);
    let flash = 0;
    if (bk >= 0) {
      const shot = Math.floor((bk * 0.5) / 0.12);
      if (shot !== this.lastShot && shot < 3) { this.lastShot = shot; this.kick.v -= 2.4; this.rock.v -= 0.6; }
      flash = Math.max(0, 1 - (((bk * 0.5) % 0.12) / 0.06)) * (shot < 3 ? 1 : 0);
    }
    const wu = smooth(this.windP);
    // ---- antennas
    for (let i = 0; i < 3; i++) {
      const target = intro >= 0 ? smooth((intro - i * 0.15) / 0.3) * 0.55 : 0.12 + hackTele * 0.55 + hackAct * 0.6 + wu * 0.1;
      this.ext[i] = damp(this.ext[i], target, 6, dt);
      const ant = B['ant' + i];
      if (ant.userData.broken) continue;
      ant.position.y = 0.3 + this.ext[i] - 0.12;
      ant.rotation.y = t * (hackAct ? 6 : 0.4) * (i % 2 ? -1 : 1);
      ant.rotation.z = hackAct ? noise1(t * 20 + i * 5) * 0.05 : 0;
    }
    // ---- bell flare + vibration
    let flareT = 0.0 + ringTele * 0.3 + (ringAct ? 0.32 : 0) + wu * 0.08;
    if (intro >= 0) flareT = -0.35 * (1 - smooth((intro - 0.4) / 0.4));
    this.flare = damp(this.flare, flareT, ringAct ? 18 : 5, dt);
    const vib = (ringTele * ringTele * 0.6 + (ringAct ? 1 : 0)) * noise1(t * 60);
    const fs = 1 + this.flare + vib * 0.04;
    B.bell.scale.set(fs, fs, 1 - this.flare * 0.25);
    // ---- hull pose
    const bob = Math.sin(t * 1.7) * 0.08 + Math.sin(t * 0.63) * 0.04;
    const pull = ringTele * 0.25 - (ringAct ? 0.1 + bump(mt, 0, 0.25) * 0.3 : 0);
    let hy = bob - stun * (0.15 + noise1(t * 5) * 0.08) - (intro >= 0 ? (1 - smooth(intro / 0.5)) * 0.5 : 0);
    B.hull.position.set(0, hy, -pull + this.kick.x * 0.06);
    const shake = (vib * 0.03) + (hackAct ? noise1(t * 25) * 0.015 : 0) + stag * noise1(t * 22) * 0.12 + (stun ? noise1(t * 9) * 0.08 : 0);
    B.hull.rotation.set(this.tilt + this.rock.x * 0.08 - ringTele * 0.12 + (ringAct ? -0.05 : 0) - fl * 0.12 * this.flinchDir.z * -1 + stag * -0.3 + shake + hackTele * 0.1,
      Math.sin(t * 0.4) * 0.05 + shake * 0.5,
      this.bank.x + Math.sin(t * 1.1) * 0.04 + fl * 0.1 * this.flinchDir.x + stag * 0.35 * Math.sin(t * 9) + shake);
    // horn aims (limited) at the target
    const ay = clamp(a.aimYaw || 0, -0.45, 0.45), ap = clamp(-(a.aimPitch || 0), -0.5, 0.35);
    B.horn.rotation.set(damp(B.horn.rotation.x, ap - B.hull.rotation.x * 0.6, 5, dt), damp(B.horn.rotation.y, ay, 5, dt), vib * 0.03);
    B.horn.position.z = 0.66 + this.kick.x * 0.08;
    // pods counter the tilt, flutter
    for (let i = 0; i < 4; i++) {
      const p = B['pod' + i];
      p.rotation.set(-this.tilt * 1.6 + Math.sin(t * 3 + i) * 0.06 + noise1(t * 4 + i * 3) * 0.05, 0, -this.bank.x * 0.8 + (PODS[i][0] > 0 ? 0.1 : -0.1));
    }
    // ---- fx meshes
    this.flashM.visible = flash > 0.05; this.flashM.scale.setScalar(0.6 + flash);
    if (ringAct) {
      const k = (mt * 3) % 1;
      this.wave.visible = true;
      this.wave.position.set(0, 0, 0.6 + BELL_LEN + easeOut(k) * 4);
      this.wave.scale.setScalar(BELL_R * fs * (1 + easeOut(k) * 2.4));
      this.wave.material.opacity = (1 - k) * 0.7;
    } else if (ringTele > 0.6) {
      this.wave.visible = true; const k = (t * 4) % 1;
      this.wave.position.set(0, 0, 0.6 + BELL_LEN * (1 - k * 0.6));
      this.wave.scale.setScalar(BELL_R * fs * (1 - k * 0.55));
      this.wave.material.opacity = k * 0.5 * ringTele;
    } else this.wave.visible = false;
    if (hackAct || hackTele > 0.5) {
      const k = (t * (hackAct ? 1.6 : 0.9)) % 1;
      this.radio.visible = true;
      this.radio.position.set(0, 0.9, -0.15);
      this.radio.scale.setScalar(0.4 + k * 3.5);
      this.radio.material.opacity = (1 - k) * (hackAct ? 0.8 : 0.4);
    } else this.radio.visible = false;
    // ---- glows
    const ph = this.phase >= 1 ? 1 : 0;
    const pulse = 1.0 + ph * 0.5 + Math.sin(t * (2.5 + ph * 3)) * 0.25 + ringTele * 1.6 + (ringAct ? 1.8 + Math.sin(t * 50) * 0.4 : 0)
      + hackTele * 0.8 * (0.5 + 0.5 * Math.sin(t * 14)) + (hackAct ? (Math.sin(t * 22) > 0 ? 1.6 : 0.6) : 0) + flash * 1.5 + fl + stag;
    this.inst.setGlow(intro >= 0 ? smooth(intro / 0.6) * pulse : stun ? Math.random() * 1.6 : pulse, 'g_pink');
    this.inst.setGlow(stun ? (Math.random() < 0.4 ? 0.1 : 1.3) : intro >= 0 ? (intro > 0.2 ? 1 : 0) : 1, 'g_red');
    const thr = intro >= 0 ? smooth((intro - 0.1) / 0.3) : (stun || ph) && Math.random() < (stun ? 0.4 : 0.06) ? 0.2 : 0.9 + Math.sin(t * 19) * 0.15 + this.tilt;
    this.inst.setGlow(thr, 'g_amber');
    if (this.phase >= 1 && Math.random() < dt * (4 + stag * 30)) this._spark(3);
    else if (stag && Math.random() < dt * 20) this._spark(3, 0);
  }

  onDie() {
    this.setupFall(0);
    this.fallV = 0.4; this.landed = false;
    this.embers = this.fx('ember', 80);
    this.smoke = this.fx('smoke', 30);
    this.spinV = (this._impulse.x >= 0 ? 1 : -1) * 3.2;
    this.wave.visible = false; this.radio.visible = false; this.flashM.visible = false;
  }

  deathUpdate(dt, t) {
    const B = this.B;
    this.debris.update(dt);
    // 0-0.6 seizure: pink core overloads, thrusters cut; then spiral down; crash ~ when the hull meets the ground
    if (t < 0.6) {
      B.hull.rotation.z = noise1(t * 30) * 0.2; B.hull.rotation.x = noise1(t * 27 + 4) * 0.15;
      B.bell.scale.setScalar(1 + Math.abs(noise1(t * 40)) * 0.15);
      this.inst.setGlow(2 + Math.random() * 2, 'g_pink');
      this.inst.setGlow(Math.random() < 0.5 ? 0.1 : 1.2, 'g_amber');
      if (Math.random() < dt * 20) this._spark(4, Math.floor(Math.random() * 3));
    } else if (!this.landed) {
      this.fallV -= 12 * dt;
      this.body.position.y += this.fallV * dt;
      this.root.rotation.y += this.spinV * dt;
      this.body.rotation.x = damp(this.body.rotation.x, 0.7, 1.2, dt);
      this.body.rotation.z += dt * 0.8;
      this.inst.setGlow(Math.max(0.3, 1.5 - (t - 0.6)), 'g_pink');
      this.inst.setGlow(0, 'g_amber');
      if (Math.random() < dt * 25) { const p = this.localPos(B.hull, _v, 0, 0, -0.8); this.smoke.emit(p.x, p.y, p.z, 1, { spread: 0.3, up: 0.6, life: 1.6, color: [0.2, 0.18, 0.2], jitter: 0.2 }); }
      if (Math.random() < dt * 15) { const p = this.localPos(B.hull, _v, 0, 0.5, 0); this.embers.emit(p.x, p.y, p.z, 2, { spread: 1, up: 1, life: 0.6, color: [1, 0.4, 0.8] }); }
      if (this.body.position.y <= this.groundY + 0.55) {
        this.body.position.y = this.groundY + 0.55; this.landed = true; this.landT = t;
        this.onStep?.(3, true);
        const p = this.localPos(B.hull, _v, 0, 0, 0);
        this.embers.emit(p.x, this.groundY + 0.3, p.z, 50, { spread: 4, up: 4, life: 1.1, color: [1, 0.45, 0.8] });
        this.smoke.emit(p.x, this.groundY + 0.3, p.z, 10, { spread: 2, up: 1, life: 2.6, color: [0.35, 0.32, 0.33], jitter: 1.2 });
        this.wreck.add(B.bell, _v.set(this._impulse.x * 2 + 1, 3.5, 2.5), _w.set(4, 2, 3), 0.6, { bounce: 0.35 });
        for (let i = 0; i < 3; i++) if (!B['ant' + i].userData.broken) this.wreck.add(B['ant' + i], _v.set((Math.random() - 0.5) * 5, 3 + Math.random() * 2, (Math.random() - 0.5) * 5), _w.set(5, 3, 2), 0.1);
      }
    } else {
      const k = t - this.landT;
      this.body.rotation.x = damp(this.body.rotation.x, 1.1, 4, dt);
      this.inst.setGlow(Math.max(0, 0.9 - k * 0.4) * (Math.random() < 0.2 ? 0.2 : 1), 'g_pink');
      if (k < 2.6 && Math.random() < dt * 8) { const p = this.localPos(B.hull, _v, 0, 0.4, 0); this.smoke.emit(p.x, Math.max(this.groundY + 0.3, p.y), p.z, 1, { spread: 0.4, up: 1.4, life: 2.4, color: [0.2, 0.19, 0.2], jitter: 0.3 }); }
      if (k < 1.5 && Math.random() < dt * 6) this._spark(3, 0);
      if (this.stage !== 1 && k > 0.7) { this.stage = 1; this.onStep?.(4, true); const p = this.localPos(B.hull, _v, 0, 0, 0.6); this.embers.emit(p.x, Math.max(this.groundY + 0.3, p.y), p.z, 40, { spread: 3, up: 5, life: 1, color: [1, 0.4, 0.85] }); }
    }
    this.inst.setGlow(t < 0.6 ? (Math.random() < 0.5 ? 0 : 1.4) : 0, 'g_red');
    this.inst.setScorch(clamp((t - 0.8) * 0.3, 0, 0.55));
    if (t > this.deathDuration) this.deathDone = true;
  }
}
