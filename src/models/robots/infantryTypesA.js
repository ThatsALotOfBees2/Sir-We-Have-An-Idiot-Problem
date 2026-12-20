// Infantry bipeds A: scrapper (rusty claw grunt), ranger (rifleman), sniper (rail rifle), stalker (cloaked blades).
import * as THREE from 'three';
import { ENEMIES } from '../../data/enemies.js';
import { G, F, TAU, DECAL, bakeParts, attachMeshes, makeRobotMaterial, makeBipedBones, clamp, lerp, smooth, damp, noise1, mx } from './infantryKit.js';
import { InfantryBiped } from './infantryBiped.js';
import { piston, cable, hose, bolts, optic, vent, clawGeo, plateGeo, trapGeo, decal, between } from './infantryParts.js';

const RED = 0xff1a0a, ORANGE = 0xff6a12;
const _v = new THREE.Vector3(), _p = new THREE.Vector3(), _qa = new THREE.Quaternion(), _qb = new THREE.Quaternion();

// ============================================================ SCRAPPER
const SC = { hipH: 0.9, hipW: 0.13, hipDrop: 0.04, L1: 0.44, L2: 0.42, ankleH: 0.09, torsoY: 0.1, neckY: 0.55, neckZ: 0.1, shoulderX: 0.3, shoulderY: 0.46, A1: 0.34, A2: 0.33 };
const RUST = 0x7a4a2c, SCAV = 0x6a6e70, YEL = 0x9a8240, FRAME = 0x2a2622;

function scrapperGeo(add) {
  // hips
  add('hips', G.box(0.32, 0.15, 0.22, 0.03, 2), { ...F.paint(RUST), p: [0, -0.02, 0] });
  for (const s of [1, -1]) add('hips', G.cyl(0.062, 0.062, 0.09, 14), { ...F.dark(FRAME), p: [s * 0.15, -0.04, 0], rot: [0, 0, Math.PI / 2] });
  add('hips', trapGeo(0.2, 0.1, 0.14, 0.03), { ...F.paint(YEL), p: [0, -0.08, 0.11], rot: [0.15, 0, 0] });
  add('hips', G.cyl(0.05, 0.06, 0.08, 12), { ...F.dark(FRAME), p: [0, 0.07, -0.01] });
  bolts(add, 'hips', [[-0.12, 0.02, 0.112], [0.12, 0.02, 0.112], [-0.12, -0.06, 0.112], [0.12, -0.06, 0.112]], 0.01, 'z');
  // torso: exposed spine + barrel chest with furnace
  add('torso', G.cyl(0.038, 0.038, 0.22, 10), { ...F.chrome(), p: [0, 0.1, -0.02] });
  for (let i = 0; i < 3; i++) add('torso', G.cyl(0.06, 0.06, 0.025, 12), { ...F.dark(FRAME), p: [0, 0.03 + i * 0.065, -0.02] });
  add('torso', G.box(0.5, 0.34, 0.34, 0.06, 2), { ...F.paint(RUST), p: [0, 0.36, 0] });
  add('torso', G.box(0.42, 0.12, 0.3, 0.04, 2), { ...F.dark(FRAME), p: [0, 0.2, 0] });
  add('torso', plateGeo(0.38, 0.2, 0.04, 0.05), { ...F.paint(YEL, 0.6), p: [0, 0.43, 0.17], rot: [-0.1, 0, 0] });
  decal(add, 'torso', DECAL.number, 0.2, 0.05, [0.04, 0.47, 0.193], [-0.1, 0, 0]);
  vent(add, 'torso', [0, 0.27, 0.172], 0.22, 0.09, ORANGE, 3.2, [0, 0, 0], 4, 1);
  bolts(add, 'torso', [[-0.16, 0.51, 0.18], [0.16, 0.51, 0.18], [-0.16, 0.35, 0.18], [0.16, 0.35, 0.18]], 0.011, 'z');
  // scavenged side panel (mismatched)
  add('torso', plateGeo(0.26, 0.24, 0.03, 0.04), { ...F.paint(SCAV, 0.45), p: [-0.255, 0.36, 0], rot: [0, Math.PI / 2, 0.1] });
  bolts(add, 'torso', [[-0.272, 0.46, 0.09], [-0.272, 0.46, -0.09], [-0.272, 0.26, 0.09], [-0.272, 0.26, -0.09]], 0.01, 'x');
  // shoulders
  for (const s of [1, -1]) add('torso', G.sphere(0.075, 12, 10), { ...F.dark(FRAME), p: [s * SC.shoulderX, SC.shoulderY, 0] });
  // exhaust stacks + bent antenna
  for (const s of [1, -1]) {
    add('torso', G.cyl(0.035, 0.04, 0.26, 12, true), { ...F.dark(0x35302b), p: [s * 0.11, 0.5, -0.19], rot: [-0.35, 0, 0] });
    add('torso', G.torus(0.037, 0.008, 6, 14), { ...F.metal(0x6a5040), p: [s * 0.11, 0.62, -0.235], rot: [Math.PI / 2 - 0.35, 0, 0] });
    add('torso', G.cyl(0.03, 0.03, 0.01, 10), { ...F.glow(ORANGE, 1.6, 1), p: [s * 0.11, 0.6, -0.228], rot: [-0.35, 0, 0] });
  }
  cable(add, 'torso', [[0.15, 0.53, -0.14], [0.17, 0.7, -0.16], [0.22, 0.8, -0.1], [0.3, 0.84, -0.08]], 0.006, F.metal(0x777777, 0.5));
  add('torso', G.sphere(0.014, 8, 6), { ...F.glow(RED, 6, 0), p: [0.3, 0.84, -0.08] });
  hose(add, 'torso', [[-0.2, 0.22, 0.1], [-0.28, 0.16, 0.02], [-0.22, 0.2, -0.16]], 0.016, F.rubber(), 5);
  hose(add, 'torso', [[0.2, 0.22, 0.12], [0.27, 0.14, 0.0], [0.18, 0.24, -0.17]], 0.014, F.rubber(), 5);
  // head: scavenged skull with asymmetric optic cluster
  add('head', G.box(0.2, 0.14, 0.22, 0.035, 2), { ...F.paint(SCAV, 0.45), p: [0, 0.08, 0.05] });
  add('head', trapGeo(0.22, 0.16, 0.05, 0.08), { ...F.paint(RUST), p: [0, 0.155, 0.08], rot: [-Math.PI / 2 + 0.2, 0, 0] });
  optic(add, 'head', [0.04, 0.085, 0.16], 0.042, RED, 3, [0, 0, 0], 0);
  optic(add, 'head', [-0.055, 0.11, 0.158], 0.02, RED, 3, [0, 0, 0], 0);
  optic(add, 'head', [-0.06, 0.06, 0.155], 0.016, ORANGE, 2.5, [0, 0, 0], 0);
  add('head', G.cyl(0.04, 0.04, 0.06, 10), { ...F.dark(FRAME), p: [0, 0.0, 0], rot: [0.3, 0, 0] });
  add('head', G.cyl(0.006, 0.006, 0.12, 6), { ...F.metal(0x888888), p: [-0.08, 0.2, -0.02], rot: [0, 0, 0.35] });
  bolts(add, 'head', [[0.1, 0.08, 0.1], [0.1, 0.08, 0.0]], 0.009, 'x');
  // jaw
  add('jaw', G.box(0.16, 0.04, 0.13, 0.012), { ...F.dark(0x3a3632), p: [0, -0.015, 0.06] });
  for (let i = 0; i < 5; i++) add('jaw', G.box(0.018, 0.025, 0.012, 0.003), { ...F.chrome(), p: [-0.06 + i * 0.03, 0.012, 0.12] });
  // legs
  for (const k of ['L', 'R']) {
    const s = k === 'L' ? 1 : -1;
    add('thigh' + k, G.box(0.1, 0.36, 0.12, 0.025, 2), { ...F.paint(k === 'L' ? RUST : SCAV), p: [0, -0.21, -0.01] });
    add('thigh' + k, G.cyl(0.065, 0.065, 0.12, 14), { ...F.dark(FRAME), p: [0, 0, 0], rot: [0, 0, Math.PI / 2] });
    piston(add, 'thigh' + k, [0, -0.06, 0.075], [0, -0.38, 0.06], 0.017);
    add('thigh' + k, G.cyl(0.058, 0.058, 0.13, 14), { ...F.dark(FRAME), p: [0, -SC.L1, 0], rot: [0, 0, Math.PI / 2] });
    add('thigh' + k, G.sphere(0.05, 10, 8, 0, TAU, 0, Math.PI / 2), { ...F.paint(YEL), p: [0, -SC.L1 + 0.01, 0.045], rot: [Math.PI / 2, 0, 0], s: [1, 0.5, 1] });
    add('shin' + k, G.box(0.085, 0.34, 0.1, 0.02, 2), { ...F.paint(SCAV, 0.5), p: [0, -0.2, -0.015] });
    add('shin' + k, trapGeo(0.1, 0.07, 0.26, 0.025), { ...F.paint(RUST), p: [0, -0.17, 0.045], rot: [0.04, 0, 0] });
    cable(add, 'shin' + k, [[s * 0.04, -0.04, -0.06], [s * 0.06, -0.2, -0.08], [s * 0.035, -0.38, -0.05]], 0.009);
    add('shin' + k, G.cyl(0.045, 0.045, 0.1, 12), { ...F.dark(FRAME), p: [0, -SC.L2, 0], rot: [0, 0, Math.PI / 2] });
    // foot: sole + two toes + heel spur
    add('foot' + k, G.box(0.12, 0.05, 0.2, 0.015), { ...F.dark(0x26231f), p: [0, -0.065, 0.03] });
    for (const tx of [-0.035, 0.035]) add('foot' + k, G.box(0.05, 0.04, 0.09, 0.012), { ...F.paint(RUST), p: [tx, -0.07, 0.15], rot: [0.15, 0, 0] });
    add('foot' + k, G.box(0.05, 0.03, 0.08, 0.01), { ...F.metal(0x55524e), p: [0, -0.075, -0.09], rot: [-0.3, 0, 0] });
    add('foot' + k, G.box(0.09, 0.06, 0.11, 0.02), { ...F.paint(k === 'L' ? SCAV : RUST), p: [0, -0.02, 0.02] });
    // arms
    const armCol = k === 'L' ? SCAV : RUST;
    add('upper' + k, G.box(0.085, 0.27, 0.09, 0.022, 2), { ...F.paint(armCol), p: [0, -0.17, 0] });
    piston(add, 'upper' + k, [s * 0.03, -0.04, -0.055], [s * 0.03, -0.3, -0.05], 0.013);
    add('upper' + k, G.cyl(0.05, 0.05, 0.1, 12), { ...F.dark(FRAME), p: [0, -SC.A1, 0], rot: [0, 0, Math.PI / 2] });
    if (k === 'L') {
      add('upperL', G.sphere(0.1, 14, 10, 0, TAU, 0, Math.PI / 2), { ...F.paint(YEL, 0.5), p: [0.02, 0.0, 0], s: [1.05, 0.75, 1.1] });
      decal(add, 'upperL', DECAL.hazard, 0.08, 0.04, [0.09, -0.02, 0], [0, Math.PI / 2, -0.6], 'strip', 0.3);
    } else {
      add('upperR', G.box(0.14, 0.05, 0.14, 0.02), { ...F.metal(0x5a5048, 0.45), p: [-0.02, 0.02, 0], rot: [0, 0, -0.3] });
    }
    add('fore' + k, G.box(0.08, 0.27, 0.1, 0.022, 2), { ...F.paint(k === 'L' ? RUST : SCAV), p: [0, -0.15, 0.005] });
    add('fore' + k, G.box(0.1, 0.08, 0.12, 0.02), { ...F.dark(FRAME), p: [0, -0.29, 0] });
    cable(add, 'fore' + k, [[0, -0.02, -0.05], [-s * 0.03, -0.15, -0.065], [0, -0.28, -0.06]], 0.008);
    // hand: palm + fixed thumb hook (fingers are a separate bone)
    add('hand' + k, G.box(0.09, 0.07, 0.08, 0.015), { ...F.dark(0x3a3632), p: [0, -0.035, 0] });
    add('hand' + k, clawGeo(0.13, 0.03, 0.016), { ...F.metal(0x9a9590, 0.3), p: [0, -0.05, -0.03], rot: [Math.PI, 0, 0] });
    for (const fx of [-0.028, 0.028]) add('fingers' + k, clawGeo(0.2, 0.035, 0.016), { ...F.metal(0xa8a49e, 0.28), p: [fx, 0, 0.02] });
    add('fingers' + k, G.cyl(0.02, 0.02, 0.1, 8), { ...F.dark(FRAME), rot: [0, 0, Math.PI / 2] });
  }
}

class ScrapperRig extends InfantryBiped {
  constructor() {
    const def = ENEMIES.scrapper;
    const mat = makeRobotMaterial('rust');
    super(def, [mat], { stride: 0.72, duty: 0.46, lift: 0.13, bob: 0.035, sway: 0.035, roll: 0.06, yaw: 0.16, hipH: SC.hipH, hipW: SC.hipW, footW: 0.14, ankleH: SC.ankleH, L1: SC.L1, L2: SC.L2, A1: SC.A1, A2: SC.A2, knee: -1, crouch: 0.07, kneeOut: 0.2 }, null,
      { lean: 0.38, runLean: 0.1, armSwing: 0.5, headScan: 0.7, crouchOnWindup: 0.08, crouchLean: 0.2 });
    const B = makeBipedBones(this.body, SC);
    const j = new THREE.Group(); j.position.set(0, 0.03, 0.07); B.head.add(j); B.jaw = j;
    for (const k of ['L', 'R']) { const f = new THREE.Group(); f.position.set(0, -0.06, 0.01); B['hand' + k].add(f); B['fingers' + k] = f; }
    this.useBones(B);
    attachMeshes(B, bakeParts('scrapper', scrapperGeo), mat);
    this.hb(B.head, [0, 0.07, 0.05], 0.16, 'head');
    this.hb(B.torso, [0, 0.34, 0], 0.32, 'body');
    this.hb(B.hips, [0, 0, 0], 0.22, 'body');
    this.hb(B.shinL, [0, -0.2, 0], 0.12, 'limb'); this.hb(B.shinR, [0, -0.2, 0], 0.12, 'limb');
    const m = new THREE.Object3D(); m.position.set(0, -0.1, 0.05); B.handR.add(m); this.muzzles.push(m);
    const e = new THREE.Object3D(); e.position.set(0.04, 0.085, 0.17); B.head.add(e); this.eyes = e;
    this.detachable = [{ node: B.head, radius: 0.1 }, { node: B.upperL, radius: 0.08 }, { node: B.foreR, radius: 0.07 }];
    this.side = -1;
  }
  onAttack() { this.side = -this.side; }
  pose(dt, a) {
    if (a.state === 'attack' && this.attackAge > 1.1) this.attack();
    this.poseCore(dt, a);
    const B = this.B, t = this.time, sw = this.stunW, w = this.g.w, ww = this.windW;
    const age = this.attackAge;
    let strikeK = 0, recover = 0;
    if (age < 0.12) strikeK = smooth(age / 0.12); else if (age < 0.6) { strikeK = 1; recover = smooth((age - 0.12) / 0.48); }
    const atkOn = age < 0.6;
    for (const s of [1, -1]) {
      let pitch = -0.3 + this.swing(s) * 0.9, abd = 0.2, twist = -0.2, elbow = 0.6 + 0.3 * w;
      pitch = lerp(pitch, 0.15 + this.twitch * 0.3 * s, sw); abd = lerp(abd, 0.08, sw); elbow = lerp(elbow, 0.25 + Math.abs(this.twitch) * 0.4, sw);
      if (s === this.side) {
        // wind-up: arm cocked high and back, claws spread
        const wp = -2.5, we = 1.7, wa = 0.5;
        let k = atkOn ? 0 : ww;
        let P = lerp(pitch, wp, k), E = lerp(elbow, we, k), A = lerp(abd, wa, k);
        if (atkOn) { // strike: slash down & across, then recover
          const sp = lerp(lerp(wp, -0.55, strikeK), pitch, recover), se = lerp(lerp(we, 0.15, strikeK), elbow, recover), sa = lerp(lerp(wa, -0.25, strikeK), abd, recover);
          P = sp; E = se; A = sa;
        }
        this.arm(s, P, A, twist, E);
      } else {
        // off arm braces during the strike
        const k = atkOn ? (1 - recover) : ww;
        this.arm(s, lerp(pitch, -0.7, k * 0.6), lerp(abd, 0.45, k), twist, lerp(elbow, 1.1, k));
      }
      const open = s === this.side ? Math.max(atkOn ? (1 - strikeK) * 0.8 : ww) : 0.2;
      B['fingers' + (s > 0 ? 'L' : 'R')].rotation.x = lerp(0.35, -0.9, open) + (sw ? this.twitch * 0.5 : 0);
    }
    const twist = (atkOn ? lerp(lerp(0.45, -0.4, strikeK), 0, recover) : 0.45 * ww) * -this.side;
    B.torso.rotation.y += twist;
    B.torso.rotation.x += atkOn ? lerp(lerp(-0.15, 0.3, strikeK), 0, recover) : -0.15 * ww;
    B.jaw.rotation.x = Math.max(ww * 0.6, atkOn ? (1 - strikeK) * 0.6 : 0) + (sw ? Math.abs(this.twitch) * 0.4 : 0) + Math.max(0, noise1(t * 0.8)) * 0.08;
    // furnace flicker
    this.glow.set(1 - sw * (Math.random() < 0.3 ? 0.8 : 0), 0.8 + 0.25 * noise1(t * 9) + ww * 0.6, 1);
  }
}
export function buildScrapper() { return new ScrapperRig(); }

// ============================================================ shared ranged-biped helpers
const _e0 = new THREE.Euler(), _e1 = new THREE.Euler();
/**
 * Blend the weapon bone between a low-ready and an aimed pose (torso space) and apply recoil.
 * low/aim: {p:[x,y,z], r:[x,y,z]}. Recoil: rig.kick (spring state).
 */
function poseGun(rig, dt, a, gun, low, aim, recoilZ = 0.06, recoilP = 0.15) {
  const k = smooth(rig.aimW), w = rig.g.w;
  rig.kickV += (-rig.kick * 220 - rig.kickV * 18) * dt; rig.kick += rig.kickV * dt;
  const sw = rig.stunW;
  const bob = Math.sin(rig.phase * TAU * 2) * 0.012 * w;
  gun.position.set(lerp(low.p[0], aim.p[0], k), lerp(low.p[1], aim.p[1], k) + bob - sw * 0.12, lerp(low.p[2], aim.p[2], k) - rig.kick * recoilZ);
  const pitchAim = -clamp(a.aimPitch || 0, -0.8, 0.8) * 0.7;
  gun.rotation.set(
    lerp(low.r[0] + sw * 0.5, aim.r[0] + pitchAim, k) - rig.kick * recoilP + rig.twitch * 0.2,
    lerp(low.r[1], aim.r[1], k) + rig.g.legDiff * 0.04 * (1 - k),
    lerp(low.r[2], aim.r[2], k),
  );
}
function scheduleBurst(rig, n, gap) { rig.shots = []; for (let i = 0; i < n; i++) rig.shots.push(i * gap); rig.shotT = 0; }
function tickBurst(rig, dt, kickAmt) {
  if (!rig.shots || !rig.shots.length) return;
  rig.shotT += dt;
  while (rig.shots.length && rig.shotT >= rig.shots[0]) { rig.shots.shift(); rig.kickV += kickAmt; }
}

// ============================================================ RANGER
const RG = { hipH: 0.98, hipW: 0.11, hipDrop: 0.04, L1: 0.47, L2: 0.45, ankleH: 0.08, torsoY: 0.1, neckY: 0.58, neckZ: 0.02, shoulderX: 0.215, shoulderY: 0.47, A1: 0.3, A2: 0.28 };
const SLATE = 0x45525f, BONE = 0xb9b5a8, UNDER = 0x23272d, ACC = 0xa8281c;

function rangerGeo(add) {
  // hips + tassets + belt
  add('hips', G.box(0.26, 0.12, 0.18, 0.03, 2), { ...F.dark(UNDER), p: [0, -0.02, 0] });
  add('hips', G.box(0.3, 0.05, 0.2, 0.015), { ...F.paint(SLATE), p: [0, 0.03, 0] });
  for (const s of [1, -1]) {
    add('hips', plateGeo(0.12, 0.16, 0.02, 0.03), { ...F.paint(BONE), p: [s * 0.15, -0.07, 0.01], rot: [0, s * Math.PI / 2, s * 0.15] });
    add('hips', G.box(0.06, 0.07, 0.05, 0.012), { ...F.dark(0x3a3f35), p: [s * 0.09, 0.0, -0.11] });
    add('hips', G.cyl(0.05, 0.05, 0.06, 12), { ...F.dark(UNDER), p: [s * 0.12, -0.04, 0], rot: [0, 0, Math.PI / 2] });
  }
  add('hips', trapGeo(0.14, 0.08, 0.12, 0.025), { ...F.paint(SLATE), p: [0, -0.07, 0.1], rot: [0.1, 0, 0] });
  // torso: segmented abdomen, V chest, backpack power cell
  for (let i = 0; i < 3; i++) add('torso', G.lathe([[0.07, -0.025], [0.1, -0.015], [0.105, 0.015], [0.075, 0.025]], 16), { ...F.dark(UNDER), p: [0, 0.03 + i * 0.055, 0] });
  add('torso', G.extrude([[-0.13, 0.17], [0.13, 0.17], [0.23, 0.42], [0.2, 0.5], [-0.2, 0.5], [-0.23, 0.42]], 0.24, 0.03), { ...F.paint(BONE, 0.5) });
  add('torso', G.extrude([[-0.1, 0.2], [0.1, 0.2], [0.17, 0.4], [0.0, 0.47], [-0.17, 0.4]], 0.04, 0.012), { ...F.paint(SLATE, 0.45), p: [0, 0, 0.125] });
  add('torso', G.box(0.02, 0.2, 0.03, 0.008), { ...F.metal(0x777d84), p: [0, 0.33, 0.15] });
  decal(add, 'torso', DECAL.sigil, 0.07, 0.07, [0.09, 0.37, 0.147], [0, 0.35, 0]);
  add('torso', G.torus(0.085, 0.025, 8, 18), { ...F.dark(UNDER), p: [0, 0.52, 0.0], rot: [Math.PI / 2, 0, 0] });
  add('torso', G.box(0.26, 0.3, 0.12, 0.03, 2), { ...F.paint(SLATE), p: [0, 0.34, -0.17] });
  for (const s of [1, -1]) {
    add('torso', G.box(0.07, 0.18, 0.02, 0.008), { ...F.glow(0xff3a20, 2.2, 1), p: [s * 0.065, 0.34, -0.232] });
    add('torso', G.box(0.09, 0.2, 0.012, 0.004), { ...F.dark(0x1a1c20), p: [s * 0.065, 0.34, -0.236] });
    for (let i = 0; i < 4; i++) add('torso', G.box(0.085, 0.008, 0.02, 0.002), { ...F.dark(0x1a1c20), p: [s * 0.065, 0.27 + i * 0.048, -0.236] });
    add('torso', G.sphere(0.06, 12, 10), { ...F.dark(UNDER), p: [s * RG.shoulderX, RG.shoulderY, 0] });
  }
  add('torso', G.cyl(0.005, 0.005, 0.32, 6), { ...F.metal(0x888888), p: [0.09, 0.62, -0.2], rot: [-0.15, 0, 0] });
  add('torso', G.sphere(0.012, 8, 6), { ...F.glow(0xff2010, 3, 0), p: [0.09, 0.78, -0.225] });
  hose(add, 'torso', [[-0.1, 0.22, -0.22], [-0.2, 0.18, -0.12], [-0.21, 0.32, 0.0], [-0.2, 0.43, 0.04]], 0.013, F.rubber(), 6);
  // head: helmet with visor slit
  add('head', G.cyl(0.035, 0.04, 0.08, 10), { ...F.dark(UNDER), p: [0, 0.02, 0] });
  add('head', G.lathe([[0.0, 0.0], [0.08, 0.005], [0.1, 0.04], [0.105, 0.1], [0.09, 0.16], [0.05, 0.195], [0, 0.205]], 18), { ...F.paint(SLATE, 0.4), p: [0, 0.04, 0.0], s: [1, 1, 1.12] });
  add('head', G.extrude([[-0.08, 0], [0.08, 0], [0.095, 0.07], [0.06, 0.1], [-0.06, 0.1], [-0.095, 0.07]], 0.04, 0.01), { ...F.paint(BONE, 0.45), p: [0, 0.05, 0.085], rot: [0.1, 0, 0] });
  add('head', G.box(0.15, 0.024, 0.03, 0.008), { ...F.lens(RED, 3, 0), p: [0, 0.13, 0.1] });
  add('head', G.box(0.17, 0.04, 0.02, 0.006), { ...F.dark(0x111214), p: [0, 0.13, 0.093] });
  add('head', G.extrude([[0, 0], [0.12, 0], [0.04, 0.05]], 0.012, 0.004), { ...F.paint(ACC), p: [0, 0.235, -0.03], rot: [0, -Math.PI / 2, 0] });
  for (const s of [1, -1]) add('head', G.cyl(0.035, 0.035, 0.02, 14), { ...F.dark(UNDER), p: [s * 0.11, 0.11, -0.01], rot: [0, 0, Math.PI / 2] });
  // legs
  for (const k of ['L', 'R']) {
    const s = k === 'L' ? 1 : -1;
    add('thigh' + k, G.box(0.1, 0.38, 0.11, 0.035, 2), { ...F.paint(BONE), p: [0, -0.22, 0] });
    add('thigh' + k, plateGeo(0.09, 0.26, 0.02, 0.025), { ...F.paint(SLATE), p: [0, -0.2, 0.06], rot: [0.02, 0, 0] });
    add('thigh' + k, G.cyl(0.055, 0.055, 0.1, 14), { ...F.dark(UNDER), p: [0, -RG.L1, 0], rot: [0, 0, Math.PI / 2] });
    add('thigh' + k, G.box(0.08, 0.08, 0.04, 0.015), { ...F.paint(SLATE), p: [0, -RG.L1 + 0.01, 0.055], rot: [0.2, 0, 0] });
    add('shin' + k, G.box(0.075, 0.38, 0.09, 0.025, 2), { ...F.dark(UNDER), p: [0, -0.21, -0.01] });
    add('shin' + k, G.extrude([[-0.045, 0], [0.045, 0], [0.05, 0.3], [0, 0.34], [-0.05, 0.3]], 0.03, 0.01), { ...F.paint(SLATE), p: [0, -0.4, 0.045] });
    piston(add, 'shin' + k, [0, -0.06, -0.06], [0, -0.36, -0.055], 0.013);
    add('shin' + k, G.cyl(0.04, 0.04, 0.08, 12), { ...F.dark(UNDER), p: [0, -RG.L2, 0], rot: [0, 0, Math.PI / 2] });
    add('foot' + k, G.box(0.1, 0.045, 0.22, 0.014), { ...F.rubber(0x1b1c1e), p: [0, -0.057, 0.04] });
    add('foot' + k, G.box(0.09, 0.05, 0.12, 0.02, 2), { ...F.paint(SLATE), p: [0, -0.02, 0.07], rot: [0.12, 0, 0] });
    add('foot' + k, G.box(0.08, 0.06, 0.07, 0.015), { ...F.dark(UNDER), p: [0, -0.02, -0.03] });
    // arms
    add('upper' + k, G.box(0.075, 0.24, 0.08, 0.03, 2), { ...F.paint(BONE), p: [0, -0.15, 0] });
    add('upper' + k, G.sphere(0.085, 14, 10, 0, TAU, 0, Math.PI / 2), { ...F.paint(SLATE, 0.45), p: [s * 0.015, 0.0, 0], s: [1.05, 0.8, 1.15] });
    decal(add, 'upper' + k, DECAL.redStripe, 0.06, 0.03, [s * 0.08, -0.03, 0], [0, s * Math.PI / 2, s * -0.55], 'strip', 0.25);
    add('upper' + k, G.cyl(0.04, 0.04, 0.08, 12), { ...F.dark(UNDER), p: [0, -RG.A1, 0], rot: [0, 0, Math.PI / 2] });
    add('fore' + k, G.box(0.07, 0.23, 0.08, 0.025, 2), { ...F.paint(SLATE), p: [0, -0.13, 0] });
    add('fore' + k, G.box(0.08, 0.05, 0.09, 0.015), { ...F.dark(UNDER), p: [0, -0.24, 0] });
    add('hand' + k, G.box(0.06, 0.07, 0.07, 0.015), { ...F.dark(UNDER), p: [0, -0.035, 0.0] });
    add('hand' + k, G.box(0.055, 0.06, 0.035, 0.012), { ...F.dark(0x2c3036), p: [0, -0.07, 0.03], rot: [0.6, 0, 0] });
  }
  // rifle (gun bone): origin at grip, barrel along +Z
  add('gun', G.box(0.06, 0.09, 0.36, 0.012), { ...F.dark(0x2a2e34), p: [0, 0.03, 0.06] });
  add('gun', G.box(0.064, 0.035, 0.22, 0.01), { ...F.paint(SLATE), p: [0, 0.085, 0.1] });
  add('gun', G.extrude([[0, 0], [0.04, 0.0], [0.04, -0.06], [-0.22, -0.08], [-0.26, -0.03], [-0.22, 0.03]], 0.045, 0.01), { ...F.paint(BONE, 0.5), p: [0, 0.06, -0.1], rot: [0, -Math.PI / 2, 0] });
  add('gun', G.box(0.04, 0.1, 0.045, 0.01), { ...F.rubber(), p: [0, -0.04, -0.03], rot: [-0.3, 0, 0] });
  add('gun', G.cyl(0.03, 0.03, 0.42, 14), { ...F.dark(0x1e2125), p: [0, 0.03, 0.44], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 4; i++) add('gun', G.torus(0.032, 0.008, 6, 14), { ...F.glow(0xff3a20, 2.6, 1), p: [0, 0.03, 0.3 + i * 0.07] });
  add('gun', G.box(0.07, 0.07, 0.05, 0.012), { ...F.metal(0x5a6068, 0.35), p: [0, 0.03, 0.67] });
  add('gun', G.box(0.045, 0.11, 0.08, 0.012), { ...F.paint(SLATE), p: [0, -0.05, 0.12], rot: [0.12, 0, 0] });
  add('gun', G.box(0.047, 0.03, 0.05, 0.006), { ...F.glow(0xff3a20, 2.2, 1), p: [0, -0.06, 0.12], rot: [0.12, 0, 0] });
  add('gun', G.box(0.035, 0.08, 0.04, 0.01), { ...F.rubber(), p: [0, -0.04, 0.3], rot: [0.2, 0, 0] });
  add('gun', G.cyl(0.022, 0.022, 0.16, 12), { ...F.dark(0x1a1c20), p: [0, 0.125, 0.08], rot: [Math.PI / 2, 0, 0] });
  optic(add, 'gun', [0, 0.125, 0.165], 0.018, RED, 2.5, [0, 0, 0], 1);
  add('gun', G.box(0.012, 0.03, 0.03, 0.004), { ...F.dark(0x1a1c20), p: [0, 0.1, 0.05] });
  cable(add, 'gun', [[0.03, 0.02, -0.05], [0.05, -0.02, 0.05], [0.03, -0.04, 0.12]], 0.007);
  decal(add, 'gun', DECAL.serial, 0.14, 0.035, [0.031, 0.03, 0.06], [0, Math.PI / 2, 0]);
}

class RangerRig extends InfantryBiped {
  constructor() {
    const def = ENEMIES.ranger;
    const mat = makeRobotMaterial('worn');
    super(def, [mat], { stride: 0.66, duty: 0.52, lift: 0.12, bob: 0.03, sway: 0.03, roll: 0.05, yaw: 0.12, hipH: RG.hipH, hipW: RG.hipW, footW: 0.12, ankleH: RG.ankleH, L1: RG.L1, L2: RG.L2, A1: RG.A1, A2: RG.A2, knee: -1, crouch: 0.06, kneeOut: 0.1 }, null,
      { lean: 0.06, runLean: 0.1, armSwing: 0.4, headScan: 0.6, crouchOnWindup: 0.06, crouchLean: 0.12, aimTorso: 0.7 });
    const B = makeBipedBones(this.body, RG);
    const gun = new THREE.Group(); gun.name = 'gun'; B.torso.add(gun); B.gun = gun;
    this.useBones(B);
    attachMeshes(B, bakeParts('ranger', rangerGeo), mat);
    this.hb(B.head, [0, 0.11, 0.01], 0.14, 'head');
    this.hb(B.torso, [0, 0.33, -0.02], 0.27, 'body');
    this.hb(B.hips, [0, 0, 0], 0.2, 'body');
    this.hb(B.thighL, [0, -0.22, 0], 0.11, 'limb'); this.hb(B.thighR, [0, -0.22, 0], 0.11, 'limb');
    const m = new THREE.Object3D(); m.position.set(0, 0.03, 0.72); gun.add(m); this.muzzles.push(m);
    const e = new THREE.Object3D(); e.position.set(0, 0.13, 0.11); B.head.add(e); this.eyes = e;
    this.detachable = [{ node: B.head, radius: 0.11 }, { node: B.upperL, radius: 0.08 }];
    this.kick = 0; this.kickV = 0;
    this.gripR = new THREE.Vector3(0, -0.07, -0.04); this.gripL = new THREE.Vector3(0, -0.06, 0.3);
    this.poleR = new THREE.Vector3(-0.8, -1, -0.5); this.poleL = new THREE.Vector3(0.6, -1, -0.2);
  }
  onAttack() { const at = this.def.attack; scheduleBurst(this, at.burst || 1, at.burstGap || 0.12); }
  onDie() { this.detach(this.B.gun, _v.set(this.fallDir.x * 1.5, 1.8, this.fallDir.z * 1.5), 0.05); }
  pose(dt, a) {
    if (a.state === 'attack' && this.attackAge > 1.2) this.attack();
    this.poseCore(dt, a);
    tickBurst(this, dt, 7);
    const B = this.B;
    poseGun(this, dt, a, B.gun, { p: [-0.06, 0.24, 0.26], r: [0.35, 0.75, 0.2] }, { p: [-0.12, 0.44, 0.19], r: [0, 0.03, 0] });
    this.gripIK(-1, B.gun, this.gripR, null, this.poleR);
    this.gripIK(1, B.gun, this.gripL, null, this.poleL);
    B.handR.rotation.set(0.3, 0, 0); B.handL.rotation.set(-0.2, 0, 0.3);
    // head leans to the sight when aiming
    B.head.rotation.x += 0.12 * this.aimW; B.head.rotation.z += 0.1 * this.aimW;
    const t = this.time;
    this.glow.set(1, 1 + 0.15 * Math.sin(t * 3) + this.windW * 1.6 * (a.attackT || 0) + this.kick * 2, 1);
  }
}
export function buildRanger() { return new RangerRig(); }

// ============================================================ SNIPER
const SN = { hipH: 1.12, hipW: 0.1, hipDrop: 0.04, L1: 0.54, L2: 0.52, ankleH: 0.08, torsoY: 0.1, neckY: 0.6, neckZ: 0.03, shoulderX: 0.19, shoulderY: 0.48, A1: 0.33, A2: 0.31 };
const NAVY = 0x2b3139, DRAB = 0x4c5140, STEEL = 0x6c737c;

function sniperGeo(add) {
  // hips
  add('hips', G.box(0.22, 0.11, 0.15, 0.025, 2), { ...F.dark(NAVY) });
  for (const s of [1, -1]) add('hips', G.cyl(0.045, 0.045, 0.05, 12), { ...F.metal(STEEL), p: [s * 0.11, -0.04, 0], rot: [0, 0, Math.PI / 2] });
  // hanging plate skirt (back + sides)
  for (let i = 0; i < 5; i++) { const a = (i - 2) * 0.45 + Math.PI; add('hips', plateGeo(0.09, 0.26, 0.012, 0.02), { ...F.paint(DRAB, 0.7), p: [Math.sin(a) * 0.13, -0.14, Math.cos(a) * 0.1], rot: [-0.12, a, 0] }); }
  // torso: thin spine + narrow chest
  add('torso', G.cyl(0.03, 0.03, 0.24, 10), { ...F.metal(STEEL), p: [0, 0.1, -0.02] });
  for (let i = 0; i < 4; i++) add('torso', G.box(0.1, 0.02, 0.06, 0.006), { ...F.dark(0x1a1d22), p: [0, 0.02 + i * 0.055, -0.02] });
  add('torso', G.extrude([[-0.08, 0.2], [0.08, 0.2], [0.16, 0.36], [0.15, 0.52], [-0.15, 0.52], [-0.16, 0.36]], 0.2, 0.025), { ...F.paint(NAVY, 0.5) });
  add('torso', G.extrude([[-0.06, 0.24], [0.06, 0.24], [0.12, 0.38], [0.06, 0.48], [-0.06, 0.48], [-0.12, 0.38]], 0.03, 0.01), { ...F.paint(DRAB, 0.6), p: [0, 0, 0.105] });
  decal(add, 'torso', DECAL.chevron, 0.07, 0.035, [0, 0.31, 0.122]);
  // cowl around the neck
  add('torso', G.lathe([[0.14, 0.0], [0.15, 0.05], [0.12, 0.12], [0.08, 0.15]], 16, Math.PI * 0.35, Math.PI * 1.3), { ...F.paint(DRAB, 0.7), p: [0, 0.5, -0.02] });
  // capacitor backpack with glowing rings
  add('torso', G.cyl(0.055, 0.055, 0.34, 14), { ...F.dark(0x1d2025), p: [0, 0.36, -0.16] });
  for (let i = 0; i < 4; i++) add('torso', G.torus(0.058, 0.007, 6, 16), { ...F.glow(0xff2a12, 2.4, 1), p: [0, 0.24 + i * 0.08, -0.16], rot: [Math.PI / 2, 0, 0] });
  add('torso', G.cyl(0.004, 0.004, 0.42, 6), { ...F.metal(0x888888), p: [-0.05, 0.7, -0.18], rot: [-0.2, 0, 0] });
  for (const s of [1, -1]) {
    add('torso', G.sphere(0.05, 12, 10), { ...F.metal(STEEL), p: [s * SN.shoulderX, SN.shoulderY, 0] });
    // back cape strips
    add('torso', plateGeo(0.1, 0.36, 0.012, 0.03), { ...F.paint(DRAB, 0.75), p: [s * 0.1, 0.28, -0.12], rot: [0.12, s * 0.25, 0] });
  }
  // neck + head with one big eye
  add('head', G.cyl(0.025, 0.03, 0.12, 10), { ...F.metal(STEEL), p: [0, 0.04, 0] });
  for (let i = 0; i < 3; i++) add('head', G.cyl(0.036, 0.036, 0.012, 10), { ...F.dark(0x1a1d22), p: [0, 0.0 + i * 0.035, 0] });
  add('head', G.capsule(0.075, 0.08, 14), { ...F.paint(NAVY, 0.45), p: [0, 0.16, 0.0], s: [0.9, 1, 1.05] });
  add('head', G.cyl(0.07, 0.075, 0.05, 20), { ...F.dark(0x111316), p: [0, 0.16, 0.065], rot: [Math.PI / 2, 0, 0] });
  optic(add, 'head', [0, 0.16, 0.1], 0.05, RED, 3.2, [0, 0, 0], 0);
  decal(add, 'head', DECAL.eyeRing, 0.13, 0.13, [0, 0.16, 0.093]);
  for (const s of [1, -1]) add('head', G.extrude([[0, 0], [0.1, 0.02], [0.12, 0.06], [0.02, 0.04]], 0.01, 0.003), { ...F.paint(DRAB), p: [s * 0.06, 0.2, -0.04], rot: [0, -Math.PI / 2 + s * 0.4, 0.3 * s] });
  // legs: thin, long
  for (const k of ['L', 'R']) {
    const s = k === 'L' ? 1 : -1;
    add('thigh' + k, G.box(0.07, 0.46, 0.08, 0.025, 2), { ...F.paint(NAVY), p: [0, -0.26, 0] });
    piston(add, 'thigh' + k, [0, -0.05, 0.055], [0, -0.46, 0.045], 0.012);
    add('thigh' + k, G.cyl(0.045, 0.045, 0.08, 12), { ...F.metal(STEEL), p: [0, -SN.L1, 0], rot: [0, 0, Math.PI / 2] });
    add('shin' + k, G.box(0.06, 0.46, 0.07, 0.02, 2), { ...F.dark(0x1d2025), p: [0, -0.25, 0] });
    add('shin' + k, plateGeo(0.07, 0.34, 0.02, 0.02), { ...F.paint(DRAB, 0.65), p: [0, -0.22, 0.045] });
    cable(add, 'shin' + k, [[0, -0.05, -0.045], [s * 0.02, -0.25, -0.06], [0, -0.48, -0.04]], 0.007);
    add('shin' + k, G.cyl(0.035, 0.035, 0.07, 10), { ...F.metal(STEEL), p: [0, -SN.L2, 0], rot: [0, 0, Math.PI / 2] });
    add('foot' + k, G.box(0.08, 0.04, 0.2, 0.012), { ...F.rubber(), p: [0, -0.06, 0.04] });
    for (const tx of [-0.025, 0.025]) add('foot' + k, G.box(0.03, 0.035, 0.08, 0.01), { ...F.dark(NAVY), p: [tx, -0.06, 0.15], rot: [0.2, 0, 0] });
    add('foot' + k, G.box(0.07, 0.05, 0.08, 0.015), { ...F.paint(NAVY), p: [0, -0.02, 0.0] });
    add('upper' + k, G.box(0.06, 0.28, 0.065, 0.022, 2), { ...F.paint(NAVY), p: [0, -0.16, 0] });
    add('upper' + k, plateGeo(0.1, 0.12, 0.015, 0.02), { ...F.paint(DRAB, 0.7), p: [s * 0.04, -0.03, 0], rot: [0, s * Math.PI / 2, s * 0.25] });
    add('upper' + k, G.cyl(0.035, 0.035, 0.07, 10), { ...F.metal(STEEL), p: [0, -SN.A1, 0], rot: [0, 0, Math.PI / 2] });
    add('fore' + k, G.box(0.055, 0.27, 0.065, 0.02, 2), { ...F.dark(0x1d2025), p: [0, -0.15, 0] });
    add('fore' + k, plateGeo(0.06, 0.18, 0.015, 0.015), { ...F.paint(NAVY), p: [0, -0.14, 0.04] });
    add('hand' + k, G.box(0.05, 0.065, 0.06, 0.012), { ...F.dark(0x1d2025), p: [0, -0.035, 0] });
    add('hand' + k, G.box(0.045, 0.055, 0.03, 0.01), { ...F.dark(NAVY), p: [0, -0.065, 0.025], rot: [0.6, 0, 0] });
  }
  // rail rifle
  add('gun', G.box(0.06, 0.1, 0.42, 0.012), { ...F.dark(0x1b1e22), p: [0, 0.03, 0.08] });
  add('gun', G.box(0.064, 0.04, 0.3, 0.01), { ...F.paint(DRAB, 0.6), p: [0, 0.095, 0.06] });
  for (const y of [0.065, -0.005]) add('gun', G.box(0.014, 0.022, 0.98, 0.004), { ...F.metal(0x8a9098, 0.3), p: [0, y, 0.78] });
  add('gun', G.cyl(0.011, 0.011, 0.98, 8), { ...F.dark(0x111214), p: [0, 0.03, 0.78], rot: [Math.PI / 2, 0, 0] });
  for (let i = 0; i < 7; i++) add('gun', G.box(0.04, 0.085, 0.018, 0.005), { ...F.glow(0xff2a12, 2.4, 1), p: [0, 0.03, 0.38 + i * 0.11] });
  for (let i = 0; i < 6; i++) add('gun', G.box(0.03, 0.09, 0.05, 0.006), { ...F.dark(0x22252a), p: [0, 0.03, 0.435 + i * 0.11] });
  for (const y of [0.075, -0.015]) add('gun', G.box(0.02, 0.02, 0.08, 0.004), { ...F.metal(0x9aa0a8, 0.25), p: [0, y, 1.29], rot: [y > 0.03 ? 0.15 : -0.15, 0, 0] });
  add('gun', G.cyl(0.03, 0.03, 0.26, 14), { ...F.dark(0x15171a), p: [0, 0.15, 0.1], rot: [Math.PI / 2, 0, 0] });
  add('gun', G.cyl(0.036, 0.03, 0.05, 14), { ...F.dark(0x15171a), p: [0, 0.15, 0.24], rot: [Math.PI / 2, 0, 0] });
  optic(add, 'gun', [0, 0.15, 0.265], 0.028, RED, 2.4, [0, 0, 0], 1);
  for (const z of [0.02, 0.18]) add('gun', G.box(0.02, 0.04, 0.02, 0.004), { ...F.dark(0x22252a), p: [0, 0.11, z] });
  add('gun', G.extrude([[0, 0.03], [-0.34, 0.03], [-0.38, -0.05], [-0.34, -0.1], [-0.28, -0.1], [-0.25, -0.03], [-0.06, -0.03], [0, -0.06]], 0.035, 0.008), { ...F.dark(0x1d2025), p: [0, 0.05, -0.05], rot: [0, -Math.PI / 2, 0] });
  add('gun', G.box(0.04, 0.11, 0.045, 0.01), { ...F.rubber(), p: [0, -0.05, -0.02], rot: [-0.3, 0, 0] });
  add('gun', G.box(0.05, 0.05, 0.14, 0.01), { ...F.paint(DRAB), p: [0, -0.03, 0.32] });
  for (const s of [1, -1]) add('gun', G.cyl(0.007, 0.007, 0.3, 6), { ...F.metal(0x777d84), p: [s * 0.02, -0.04, 0.55], rot: [Math.PI / 2, 0, 0] });
  hose(add, 'gun', [[0.03, 0.03, -0.1], [0.05, -0.02, 0.1], [0.035, 0.0, 0.3]], 0.008, F.rubber(), 4);
}

class SniperRig extends InfantryBiped {
  constructor() {
    const def = ENEMIES.sniper;
    const mat = makeRobotMaterial('worn');
    super(def, [mat], { stride: 0.66, duty: 0.55, lift: 0.12, bob: 0.025, sway: 0.025, roll: 0.04, yaw: 0.1, hipH: SN.hipH, hipW: SN.hipW, footW: 0.11, ankleH: SN.ankleH, L1: SN.L1, L2: SN.L2, A1: SN.A1, A2: SN.A2, knee: -1, crouch: 0.05, kneeOut: 0.1 }, null,
      { lean: 0.1, runLean: 0.08, armSwing: 0.3, headScan: 0.8, crouchOnWindup: 0.16, crouchLean: 0.25, aimTorso: 0.7 });
    const B = makeBipedBones(this.body, SN);
    const gun = new THREE.Group(); gun.name = 'gun'; B.torso.add(gun); B.gun = gun;
    this.useBones(B);
    attachMeshes(B, bakeParts('sniper', sniperGeo), mat);
    this.hb(B.head, [0, 0.16, 0.02], 0.12, 'head');
    this.hb(B.torso, [0, 0.36, -0.02], 0.22, 'body');
    this.hb(B.torso, [0, 0.08, -0.02], 0.15, 'body');
    this.hb(B.hips, [0, -0.05, 0], 0.17, 'body');
    this.hb(B.thighL, [0, -0.26, 0], 0.09, 'limb'); this.hb(B.thighR, [0, -0.26, 0], 0.09, 'limb');
    const m = new THREE.Object3D(); m.position.set(0, 0.03, 1.33); gun.add(m); this.muzzles.push(m);
    const e = new THREE.Object3D(); e.position.set(0, 0.16, 0.11); B.head.add(e); this.eyes = e;
    this.detachable = [{ node: B.head, radius: 0.1 }, { node: B.foreL, radius: 0.06 }];
    this.kick = 0; this.kickV = 0; this.charge = 0;
    this.gripR = new THREE.Vector3(0, -0.08, -0.03); this.gripL = new THREE.Vector3(0, -0.05, 0.34);
    this.poleR = new THREE.Vector3(-0.8, -1, -0.6); this.poleL = new THREE.Vector3(0.7, -1, -0.1);
  }
  onAttack() { this.kickV += 12; this.charge = 0; }
  onDie() { this.detach(this.B.gun, _v.set(this.fallDir.x * 1.2, 1.5, this.fallDir.z * 1.2), 0.05); }
  pose(dt, a) {
    if (a.state === 'attack' && this.attackAge > 2.5) this.attack();
    this.poseCore(dt, a);
    const B = this.B, t = this.time;
    poseGun(this, dt, a, B.gun, { p: [-0.17, 0.22, 0.17], r: [-2.25, -0.22, 0.1] }, { p: [-0.11, 0.47, 0.1], r: [0, 0.02, 0] }, 0.1, 0.3);
    this.gripIK(-1, B.gun, this.gripR, null, this.poleR);
    // off hand: free swing while carrying, IK onto the foregrip when aiming (quaternion crossfade)
    const k = smooth((this.aimW - 0.15) / 0.6);
    this.arm(1, -0.1 + this.swing(1), 0.12, 0, 0.35);
    _qa.copy(B.upperL.quaternion); _qb.copy(B.foreL.quaternion);
    if (k > 0) { this.gripIK(1, B.gun, this.gripL, null, this.poleL); B.upperL.quaternion.slerp(_qa, 1 - k); B.foreL.quaternion.slerp(_qb, 1 - k); }
    B.handR.rotation.set(0.3, 0, 0); B.handL.rotation.set(-0.2, 0, 0.3);
    // cheek to the scope
    B.head.rotation.x += 0.2 * this.aimW; B.head.rotation.z += 0.18 * this.aimW; B.head.rotation.y += -0.1 * this.aimW;
    // charge: rails + eye ramp through the windup, then dump on the shot
    const want = a.state === 'windup' ? (a.attackT || 0) : 0;
    this.charge = a.state === 'windup' ? want : damp(this.charge, 0, 3, dt);
    const ch = this.charge;
    const eye = 1 + ch * 1.4 + (ch > 0.85 ? Math.sin(t * 60) * 0.3 : 0) + this.kick * 2;
    this.glow.set(eye, 0.6 + ch * 2.6 + this.kick * 4, 1);
  }
}
export function buildSniper() { return new SniperRig(); }

// ============================================================ STALKER
const ST = { hipH: 0.98, hipW: 0.11, hipDrop: 0.03, L1: 0.48, L2: 0.52, ankleH: 0.13, torsoY: 0.1, neckY: 0.5, neckZ: 0.1, shoulderX: 0.2, shoulderY: 0.42, A1: 0.32, A2: 0.34 };
const INK = 0x17191d, GUNM = 0x2e333a;
const GLOSS = (c = INK) => ({ c, m: 0.65, r: 0.22 });

function stalkerGeo(add) {
  const seam = (bone, A, B, r = 0.004) => add(bone, between(G.cyl(r, r, Math.hypot(B[0] - A[0], B[1] - A[1], B[2] - A[2]), 4), A, B).geo, F.glow(0xff1a0a, 3, 1));
  // hips: narrow wedge
  add('hips', G.extrude([[-0.12, -0.06], [0.12, -0.06], [0.14, 0.04], [0, 0.07], [-0.14, 0.04]], 0.16, 0.02), { ...GLOSS() });
  for (const s of [1, -1]) add('hips', G.sphere(0.055, 12, 10), { ...F.metal(GUNM, 0.3), p: [s * 0.12, -0.03, 0] });
  add('hips', G.extrude([[0, 0], [0.04, -0.03], [0.32, -0.2], [0.3, -0.22], [0.02, -0.07]], 0.02, 0.006), { ...GLOSS(GUNM), p: [0, 0.0, -0.08], rot: [0, Math.PI / 2, 0] }); // tail blade
  // torso: tapered predator chest
  add('torso', G.cyl(0.035, 0.035, 0.2, 10), { ...F.metal(GUNM, 0.3), p: [0, 0.09, -0.02] });
  for (let i = 0; i < 3; i++) add('torso', G.box(0.13 - i * 0.01, 0.025, 0.1, 0.008), { ...GLOSS(GUNM), p: [0, 0.03 + i * 0.05, -0.01] });
  add('torso', G.extrude([[-0.09, 0.16], [0.09, 0.16], [0.2, 0.34], [0.17, 0.46], [0.06, 0.5], [-0.06, 0.5], [-0.17, 0.46], [-0.2, 0.34]], 0.22, 0.03), { ...GLOSS() });
  add('torso', G.extrude([[-0.07, 0.2], [0.07, 0.2], [0.14, 0.34], [0.0, 0.44], [-0.14, 0.34]], 0.03, 0.01), { ...GLOSS(GUNM), p: [0, 0, 0.115] });
  seam('torso', [-0.13, 0.34, 0.135], [0, 0.22, 0.135]); seam('torso', [0.13, 0.34, 0.135], [0, 0.22, 0.135]);
  for (let i = 0; i < 4; i++) add('torso', G.extrude([[0, 0], [0.05, 0], [-0.08, 0.2 - i * 0.03]], 0.012, 0.004), { ...GLOSS(GUNM), p: [0, 0.46 - i * 0.08, -0.1], rot: [0, -Math.PI / 2, 0] });
  for (const s of [1, -1]) {
    add('torso', G.sphere(0.05, 12, 10), { ...F.metal(GUNM, 0.3), p: [s * ST.shoulderX, ST.shoulderY, 0] });
    add('torso', G.box(0.012, 0.1, 0.012, 0.004), { ...F.glow(0xff1a0a, 2.5, 1), p: [s * 0.08, 0.34, -0.12] });
  }
  // head: elongated wedge with V visor
  add('head', G.cyl(0.025, 0.03, 0.08, 8), { ...F.metal(GUNM, 0.3), p: [0, 0.02, 0] });
  add('head', G.extrude([[-0.08, -0.03], [0.16, -0.01], [0.2, 0.03], [0.1, 0.08], [-0.06, 0.07], [-0.1, 0.02]], 0.12, 0.02), { ...GLOSS(), p: [0, 0.07, 0], rot: [0, -Math.PI / 2, 0] });
  for (const s of [1, -1]) { add('head', G.box(0.1, 0.02, 0.012, 0.004), { ...F.lens(0xff1a0a, 3.5, 0), p: [s * 0.042, 0.105, 0.168], rot: [0, s * 0.45, s * 0.35] }); add('head', G.box(0.11, 0.034, 0.01, 0.004), { ...F.dark(0x0a0b0c), p: [s * 0.042, 0.105, 0.162], rot: [0, s * 0.45, s * 0.35] }); }
  add('head', G.extrude([[0, 0], [0.18, 0.0], [0.02, 0.06]], 0.01, 0.003), { ...GLOSS(GUNM), p: [0, 0.14, -0.06], rot: [0, -Math.PI / 2, 0] });
  // reverse-joint legs
  for (const k of ['L', 'R']) {
    const s = k === 'L' ? 1 : -1;
    add('thigh' + k, G.box(0.08, 0.42, 0.1, 0.03, 2), { ...GLOSS() , p: [0, -0.23, 0] });
    add('thigh' + k, plateGeo(0.07, 0.3, 0.02, 0.025), { ...GLOSS(GUNM), p: [s * 0.042, -0.2, 0], rot: [0, s * Math.PI / 2, 0] });
    seam('thigh' + k, [s * 0.053, -0.08, 0.03], [s * 0.053, -0.36, 0.0]);
    add('thigh' + k, G.cyl(0.048, 0.048, 0.09, 12), { ...F.metal(GUNM, 0.3), p: [0, -ST.L1, 0], rot: [0, 0, Math.PI / 2] });
    add('shin' + k, G.box(0.06, 0.48, 0.07, 0.02, 2), { ...GLOSS(), p: [0, -0.26, 0] });
    piston(add, 'shin' + k, [0, -0.05, -0.05], [0, -0.46, -0.04], 0.011, F.dark(GUNM));
    add('shin' + k, G.cyl(0.035, 0.035, 0.07, 10), { ...F.metal(GUNM, 0.3), p: [0, -ST.L2, 0], rot: [0, 0, Math.PI / 2] });
    // foot: raised heel, two forward talons + rear spur
    add('foot' + k, G.box(0.05, 0.13, 0.05, 0.015), { ...GLOSS(GUNM), p: [0, -0.06, 0.0] });
    for (const tx of [-0.025, 0.025]) add('foot' + k, G.extrude([[0, 0], [0.2, -0.02], [0.24, -0.06], [0.18, -0.04], [0.0, -0.04]], 0.025, 0.006), { ...GLOSS(), p: [tx, -0.09, 0.0], rot: [0, -Math.PI / 2, 0] });
    add('foot' + k, G.extrude([[0, 0], [0.1, -0.04], [0.12, -0.06], [0.0, -0.04]], 0.02, 0.005), { ...GLOSS(GUNM), p: [0, -0.09, 0.0], rot: [0, Math.PI / 2, 0] });
    // arms
    add('upper' + k, G.box(0.06, 0.28, 0.07, 0.025, 2), { ...GLOSS(), p: [0, -0.16, 0] });
    add('upper' + k, G.extrude([[0, 0.02], [0.08, 0.0], [0.03, -0.12], [-0.02, -0.08]], 0.09, 0.01), { ...GLOSS(GUNM), p: [s * 0.03, 0.0, 0], rot: [0, s > 0 ? 0 : Math.PI, 0] });
    add('upper' + k, G.cyl(0.035, 0.035, 0.07, 10), { ...F.metal(GUNM, 0.3), p: [0, -ST.A1, 0], rot: [0, 0, Math.PI / 2] });
    add('fore' + k, G.box(0.06, 0.3, 0.075, 0.02, 2), { ...GLOSS(), p: [0, -0.16, 0] });
    add('fore' + k, G.box(0.075, 0.14, 0.05, 0.012), { ...GLOSS(GUNM), p: [s * 0.03, -0.24, 0] });
    seam('fore' + k, [s * 0.068, -0.18, 0.012], [s * 0.068, -0.3, 0.012]);
    for (let i = 0; i < 3; i++) add('hand' + k, clawGeo(0.09, 0.015, 0.01), { ...F.metal(0x5a6068, 0.3), p: [(i - 1) * 0.022, -0.02, 0.01], rot: [0.3, 0, 0] });
    add('hand' + k, G.box(0.05, 0.05, 0.05, 0.012), { ...GLOSS(GUNM), p: [0, -0.01, 0] });
    // blade (separate bone, pivots on the forearm)
    add('blade' + k, G.extrude([[-0.012, 0.02], [0.03, 0.02], [0.045, -0.2], [0.03, -0.5], [-0.005, -0.62], [-0.01, -0.45], [-0.012, -0.15]], 0.012, 0.004, 8).rotateY(-Math.PI / 2), { ...F.chrome(0xb8bcc4) });
    add('blade' + k, G.box(0.006, 0.5, 0.004, 0.001), { ...F.glow(0xff2a12, 3, 2), p: [0, -0.3, -0.03] });
    add('blade' + k, G.cyl(0.025, 0.025, 0.04, 10), { ...F.dark(GUNM), rot: [0, 0, Math.PI / 2] });
  }
}

class StalkerRig extends InfantryBiped {
  constructor() {
    const def = ENEMIES.stalker;
    const mat = makeRobotMaterial('clean', { normalScale: 0.5 });
    super(def, [mat], { stride: 1.05, duty: 0.4, lift: 0.22, bob: 0.05, sway: 0.03, roll: 0.06, yaw: 0.14, hipH: ST.hipH, hipW: ST.hipW, footW: 0.12, ankleH: ST.ankleH, L1: ST.L1, L2: ST.L2, A1: ST.A1, A2: ST.A2, knee: 1, crouch: 0.06, kneeOut: 0.1, footZ: 0.03 }, null,
      { lean: 0.32, runLean: 0.22, armSwing: 0.7, headScan: 0.9, crouchOnWindup: 0.12, crouchLean: 0.3, aimTorso: 0.5 });
    const B = makeBipedBones(this.body, ST);
    for (const k of ['L', 'R']) { const b = new THREE.Group(); b.position.set((k === 'L' ? 1 : -1) * 0.055, -0.22, -0.01); B['fore' + k].add(b); B['blade' + k] = b; }
    this.useBones(B);
    attachMeshes(B, bakeParts('stalker', stalkerGeo), mat);
    this.hb(B.head, [0, 0.09, 0.05], 0.13, 'head');
    this.hb(B.torso, [0, 0.33, 0], 0.25, 'body');
    this.hb(B.hips, [0, 0, 0], 0.18, 'body');
    this.hb(B.thighL, [0, -0.24, 0], 0.1, 'limb'); this.hb(B.thighR, [0, -0.24, 0], 0.1, 'limb');
    const m = new THREE.Object3D(); m.position.set(0, 0.1, 0.15); B.head.add(m); this.muzzles.push(m);
    const e = new THREE.Object3D(); e.position.set(0, 0.11, 0.17); B.head.add(e); this.eyes = e;
    this.detachable = [{ node: B.head, radius: 0.1 }, { node: B.bladeL, radius: 0.04 }, { node: B.foreR, radius: 0.06 }];
    this.bladeOut = 0;
  }
  pose(dt, a) {
    if (a.state === 'attack' && this.attackAge > 1.0) this.attack();
    this.poseCore(dt, a);
    const B = this.B, w = this.g.w, ww = this.windW, sw = this.stunW, age = this.attackAge;
    let sk = 0, rec = 0;
    if (age < 0.1) sk = smooth(age / 0.1); else if (age < 0.55) { sk = 1; rec = smooth((age - 0.1) / 0.45); }
    const atkOn = age < 0.55;
    const combat = Math.max(ww, atkOn ? 1 - rec : 0, this.aimW * 0.6);
    this.bladeOut = damp(this.bladeOut, combat > 0.3 ? 1 : 0, 10, dt);
    for (const s of [1, -1]) {
      // sprint arms: elbows bent, big swing
      let pitch = -0.25 + this.swing(s) * 1.1, abd = 0.12, elbow = 0.9 + 0.5 * w;
      // windup: arms flare back, blades out; strike: cross-slash in front
      const wp = 0.5, wa = 0.75, we = 0.5, sp = -1.25, sa = -0.35, se = 0.15;
      let P = lerp(pitch, wp, ww), A = lerp(abd, wa, ww), E = lerp(elbow, we, ww);
      if (atkOn) { P = lerp(lerp(wp, sp, sk), pitch, rec); A = lerp(lerp(wa, sa, sk), abd, rec); E = lerp(lerp(we, se, sk), elbow, rec); }
      P = lerp(P, 0.2, sw); A = lerp(A, 0.1, sw); E = lerp(E, 0.3, sw);
      this.arm(s, P + this.twitch * 0.4, A, 0.25, E);
      B['blade' + (s > 0 ? 'L' : 'R')].rotation.set(lerp(2.95, -0.25, this.bladeOut), 0, 0);
    }
    B.torso.rotation.x += atkOn ? lerp(lerp(-0.2, 0.35, sk), 0, rec) : -0.2 * ww;
    this.glow.set(1, 1 + ww * 1.5, 0.6 + this.bladeOut * 1.2);
  }
}
export function buildStalker() { return new StalkerRig(); }
