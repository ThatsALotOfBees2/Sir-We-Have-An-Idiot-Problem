// Stylised gloved hands + sleeved forearms for the first-person viewmodel.
// Hands are authored in "grip space": the gripped object's axis is +Y through
// the origin with an elliptical cross-section (a = half-width along X,
// b = half-depth along Z, +Z = the front of the grip). The right hand's palm
// sits on -X; fingers wrap around the front (+Z) to +X. Left hands are the
// same geometry mirrored (scale.x = -1 on the hand node).
import * as THREE from 'three';
import { M, box, limb, merge, xf, latheZ, torusZ, sphere, hexX } from './kit.js';

const CACHE = new Map();
const P = (A, B, phi, y, grow = 0) => [(A + grow) * Math.cos(phi), y, (B + grow) * Math.sin(phi)];

/**
 * Build hand geometry (cached by params).
 * opts: { a, b, top (y of top finger), spacing, trigger: {y, z} | null, thumb: 'side'|'over'|'wrap', curl (0..1 extra wrap), pinky = true }
 * Returns { geos: {glove, grip, armor, glow}, wrist: Vector3 }.
 */
export function handGeometry(opts) {
  const key = JSON.stringify(opts);
  if (CACHE.has(key)) return CACHE.get(key);
  const { a = 0.015, b = 0.024, top = 0, spacing = 0.021, trigger = null, thumb = 'side', curl = 0, fingerR = 0.0092 } = opts;
  const glove = [], grip = [], armor = [], glow = [];
  const A = a + fingerR * 0.95, B = b + fingerR * 0.95;
  const chain = (pts, r, padLast = true) => {
    for (let i = 0; i < pts.length - 1; i++) {
      const rr = r * (1 - i * 0.07);
      (i === pts.length - 2 && padLast ? grip : glove).push(limb(pts[i], pts[i + 1], rr, 8));
    }
    // knuckle joint bumps
    for (let i = 1; i < pts.length - 1; i++) glove.push(xf(sphere(r * 1.02, 8, 6), pts[i]));
  };
  // ---- fingers
  const fingers = [];
  const startIdx = trigger ? 1 : 0;
  for (let f = startIdx; f < 4; f++) {
    const y = top - f * spacing;
    const s = f === 3 ? 0.82 : f === 0 ? 0.96 : 1;
    const c = curl * 0.6;
    const phis = [2.95, 1.45 - c * 0.3, 0.45 - c * 0.6, -0.25 - c * 0.9].map((p, i) => (i === 0 ? p : p + (1 - s) * 0.9));
    const pts = phis.map((phi, i) => P(A, B, phi, y + (i === 3 ? -0.002 : 0), i === 0 ? 0.008 : i === 3 ? -0.0015 : 0));
    fingers.push(pts);
    chain(pts, fingerR * s);
  }
  if (trigger) {
    const y = top + 0.004;
    const k = P(A, B, 2.95, y, 0.008);
    const j1 = [-0.012, trigger.y + 0.006, trigger.z - 0.016];
    const j2 = [-0.004, trigger.y - 0.001, trigger.z + 0.002];
    const j3 = [0.004, trigger.y - 0.016, trigger.z + 0.002];
    chain([k, j1, j2, j3], fingerR * 0.96);
  }
  // ---- palm: curved slab from knuckles (right-front) around to the back (heel)
  const yTop = top + 0.008, yBot = top - 3 * spacing - 0.012;
  const ph = yTop - yBot, pyc = (yTop + yBot) / 2;
  const palmArc = [3.0, 3.45, 3.9, 4.35, 4.75];
  for (let i = 0; i < palmArc.length - 1; i++) {
    const p0 = P(A, B, palmArc[i], pyc, 0.006), p1 = P(A, B, palmArc[i + 1], pyc, 0.006);
    const len = Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) + 0.012;
    const ang = Math.atan2(p1[0] - p0[0], p1[2] - p0[2]);
    glove.push(xf(box(0.026, ph * (i === palmArc.length - 2 ? 0.86 : 1), len, 0.009, 2), [(p0[0] + p1[0]) / 2, pyc - (i === palmArc.length - 2 ? ph * 0.07 : 0), (p0[2] + p1[2]) / 2], [0, ang * 57.2958, 0]));
  }
  // back-of-hand armour plate + knuckle guard on the outside (-X side)
  const kx = -A - 0.018;
  armor.push(xf(box(0.007, ph * 0.72, 0.04, 0.003, 2), [kx + 0.003, pyc, -0.006], [0, -14, 0]));
  armor.push(xf(box(0.008, ph * 0.8, 0.013, 0.0035, 2), [kx + 0.007, pyc + 0.002, B * 0.42], [0, -38, 0]));
  for (let i = 0; i < 2; i++) armor.push(xf(hexX(0.0016, 0.003), [kx - 0.001, pyc - ph * 0.2 + i * ph * 0.4, -0.018]));
  // (no glow strip on the glove: on the support hand it bloomed straight into the sight picture)
  // ---- thumb
  const ty = yTop + 0.004;
  let tp;
  if (thumb === 'over') tp = [P(A, B, 4.3, ty - 0.01, 0.01), P(A, B, 5.0, ty + 0.006, 0.006), [0, ty + 0.016, -B * 0.2], [A * 0.6, ty + 0.012, B * 0.5]];
  else if (thumb === 'wrap') tp = [P(A, B, 4.3, ty - 0.012, 0.01), P(A, B, 5.3, ty - 0.002, 0.004), P(A, B, 6.05, ty - 0.004, 0.001), P(A, B, 6.6, ty - 0.01, 0)];
  else tp = [P(A, B, 4.3, ty - 0.012, 0.01), P(A, B, 5.4, ty + 0.002, 0.006), P(A, B, 6.15, ty + 0.004, 0.003), [A + 0.004, ty + 0.004, B * 0.75]];
  glove.push(limb(tp[0], tp[1], fingerR * 1.25, 8));
  glove.push(xf(sphere(fingerR * 1.15, 8, 6), tp[1]));
  glove.push(limb(tp[1], tp[2], fingerR * 1.05, 8));
  glove.push(xf(sphere(fingerR * 1.0, 8, 6), tp[2]));
  grip.push(limb(tp[2], tp[3], fingerR * 0.95, 8));
  // ---- wrist / cuff stub behind the palm
  const heel = P(A, B, 4.2, pyc - ph * 0.15, 0.012);
  const wrist = new THREE.Vector3(heel[0] - 0.008, heel[1] - 0.006, heel[2] - 0.03);
  glove.push(limb(heel, wrist.toArray(), 0.022, 10));
  const res = {
    geos: { glove: merge(glove), grip: merge(grip), armor: merge(armor), glow: merge(glow) },
    wrist,
  };
  for (const g of Object.values(res.geos)) if (g) g.userData.shared = true;
  CACHE.set(key, res);
  return res;
}

/** Build a hand node (Group) for the given pose. side: 1 = right, -1 = left (mirrored). */
export function createHand(opts, side = 1) {
  const { geos, wrist } = handGeometry(opts);
  const g = new THREE.Group();
  g.name = side > 0 ? 'handR' : 'handL';
  const inner = new THREE.Group();
  inner.scale.x = side;
  g.add(inner);
  const mats = { glove: 'glove', grip: 'gloveGrip', armor: 'gloveArmor', glow: 'g_green' };
  for (const k in geos) if (geos[k]) inner.add(new THREE.Mesh(geos[k], M(mats[k])));
  const w = new THREE.Object3D();
  w.name = 'wrist';
  w.position.copy(wrist);
  inner.add(w);
  g.userData.wrist = w;
  return g;
}

let ARM = null;
export const FOREARM_LEN = 0.27;   // wrist -> elbow
export const UPPER_LEN = 0.4;      // modelled upper-arm length (scaled along Z to reach the shoulder)
function armGeometry() {
  if (ARM) return ARM;
  const glove = [], sleeve = [], dark = [], armor = [], glow = [];
  const upS = [], upD = [], upA = [];
  const L = FOREARM_LEN;
  // glove cuff (gauntlet flare) from wrist (z=0) toward the elbow (+z)
  glove.push(latheZ([[0.018, -0.01], [0.023, 0.0], [0.025, 0.03], [0.028, 0.06], [0.031, 0.075]], 14));
  dark.push(xf(torusZ(0.03, 0.004, 14, 5), [0, 0, 0.074]));
  // forearm sleeve: tapered, slightly oval, with a muscle swell and a cinched cuff
  sleeve.push(xf(latheZ([[0.029, 0.066], [0.034, 0.085], [0.04, 0.12], [0.044, 0.17], [0.0435, 0.22], [0.041, L - 0.01], [0.039, L + 0.02]], 18), null, null, [1, 0.88, 1]));
  // fabric folds (irregular, tilted rings) instead of evenly spaced hoops
  const folds = [[0.105, 8, 0.0032], [0.142, -11, 0.0026], [0.2, 6, 0.0022], [0.235, -5, 0.0028]];
  for (const [z, tilt, r] of folds) {
    const R = 0.036 + Math.min(z, 0.17) * 0.045;
    sleeve.push(xf(torusZ(R, r, 18, 5, Math.PI * 1.35), [0, 0, z], [tilt, 0, 200 + tilt * 3], [1, 0.88, 1]));
  }
  // armoured bracer: long curved plate on the outside/top of the forearm with a status strip
  const bracer = new THREE.LatheGeometry([[0.046, 0.0], [0.0505, 0.008], [0.0515, 0.06], [0.0505, 0.118], [0.046, 0.128]].map(([r, z]) => new THREE.Vector2(r, z)), 7, Math.PI * 0.42, Math.PI * 1.16).rotateX(Math.PI / 2);
  armor.push(xf(bracer, [0, 0, 0.09], null, [1, 0.9, 1]));
  dark.push(xf(box(0.02, 0.006, 0.1, 0.002), [0, 0.045, 0.15]));
  glow.push(xf(box(0.012, 0.0025, 0.004, 0.0008), [0, 0.0485, 0.115]));
  glow.push(xf(box(0.012, 0.0025, 0.004, 0.0008), [0, 0.0485, 0.125]));
  glow.push(xf(box(0.012, 0.0025, 0.004, 0.0008), [0, 0.0485, 0.135]));
  // wrist computer on the inside of the forearm
  dark.push(xf(box(0.03, 0.012, 0.05, 0.004, 2), [0.0, -0.036, 0.1], [0, 0, 0]));
  // elbow: rounded armour cap + hinge
  armor.push(xf(new THREE.SphereGeometry(0.047, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.55), [0, 0, L], [-90, 0, 0], [1, 0.95, 0.8]));
  dark.push(xf(torusZ(0.043, 0.006, 18, 6), [0, 0, L - 0.02], null, [1, 0.9, 1]));
  // upper arm (+Z from elbow toward the shoulder)
  upS.push(xf(latheZ([[0.041, 0.0], [0.046, 0.04], [0.05, 0.14], [0.054, 0.3], [0.056, UPPER_LEN]], 16), null, null, [1, 0.9, 1]));
  for (const [z, tilt] of [[0.07, 7], [0.12, -9], [0.2, 5]]) upS.push(xf(torusZ(0.047 + z * 0.02, 0.003, 18, 5, Math.PI * 1.4), [0, 0, z], [tilt, 0, 160], [1, 0.9, 1]));
  upD.push(xf(box(0.016, 0.03, 0.12, 0.004, 2), [0.05, 0.0, 0.2], [0, 3, 0]));        // side pocket
  upA.push(xf(box(0.05, 0.012, 0.1, 0.004, 2), [0, 0.05, 0.28], [-3, 0, 0]));          // shoulder plate edge
  ARM = { glove: merge(glove), sleeve: merge(sleeve), dark: merge(dark), armor: merge(armor), glow: merge(glow), upS: merge(upS), upD: merge(upD), upA: merge(upA) };
  for (const g of Object.values(ARM)) g.userData.shared = true;
  return ARM;
}

/**
 * Arm group: the forearm (+Z runs from the wrist at the origin toward the elbow, FOREARM_LEN long) plus
 * userData.upper, a separate group for the upper arm (+Z from the elbow toward the shoulder) that the rig
 * adds next to it and solves with a simple two-bone IK (see rig.js).
 */
export function createForearm() {
  const geos = armGeometry();
  const g = new THREE.Group();
  const mats = { glove: 'glove', sleeve: 'sleeve', dark: 'sleeveDark', armor: 'gloveArmor', glow: 'g_green' };
  for (const k in mats) g.add(new THREE.Mesh(geos[k], M(mats[k])));
  const up = new THREE.Group();
  up.add(new THREE.Mesh(geos.upS, M('sleeve')), new THREE.Mesh(geos.upD, M('sleeveDark')), new THREE.Mesh(geos.upA, M('gloveArmor')));
  g.userData.upper = up;
  return g;
}
