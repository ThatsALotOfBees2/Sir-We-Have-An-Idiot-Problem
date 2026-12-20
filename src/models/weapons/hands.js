// Articulated gloved hands, tapered sleeved arms and a 2-bone arm IK for the
// first-person viewmodel.
//
// HAND FRAME (right hand): origin = wrist joint, +Z = toward the fingers,
// +Y = back of the hand (dorsal), +X = thumb side. A left hand is a true mirror
// (geometry mirrored in X, thumb on -X) so every transform stays a rotation.
//
// GRIP FRAME (what gun markers / anchors / reload keyframes describe; unchanged
// from the original viewmodel convention): origin on the gripped object's axis,
// +Y = the axis (toward the index finger), +Z = the "front" the fingers wrap
// around, palm on -X for a right hand and on +X for a left hand.
//
// fitGrip(opts, side) solves, once per grip shape, where the wrist sits in the
// grip frame and how every finger / thumb joint must curl so the hand wraps an
// elliptic cylinder (half-sizes a along X, b along Z) without intersecting it,
// with the index finger optionally reaching a trigger. Hand.apply() then poses
// the hand from (blended) fits every frame.
import * as THREE from 'three';
import { M as KM, box, merge, xf, latheZ, torusZ, limb } from './kit.js';

// Robot trooper look (matches the third-person squad-mate): tan armour-plated fingers that read against black
// guns, dark mechanical joints / forearm, steel rings and a cyan light strip.
const ROBOT = { glove: 'tan', gloveGrip: 'polySmooth', gloveArmor: 'olive', sleeve: 'polySmooth', sleeveDark: 'steel', armor: 'tan', joint: 'steel', light: 'g_cyan' };
const M = (k) => KM(ROBOT[k] || k);

const D2R = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ------------------------------------------------------------------ skeleton (right hand, metres)
export const SKEL = {
  fingers: [
    { mcp: [0.0255, -0.0015, 0.084], len: [0.041, 0.025, 0.021], r: [0.0093, 0.0087, 0.0080], splay: 4 },   // index
    { mcp: [0.0075, -0.0005, 0.089], len: [0.045, 0.028, 0.022], r: [0.0097, 0.0090, 0.0082], splay: 0 },   // middle
    { mcp: [-0.0105, -0.0015, 0.085], len: [0.042, 0.026, 0.021], r: [0.0093, 0.0086, 0.0078], splay: -4 }, // ring
    { mcp: [-0.0265, -0.0045, 0.076], len: [0.033, 0.020, 0.019], r: [0.0082, 0.0077, 0.0071], splay: -10 }, // pinky
  ],
  thumb: { cmc: [0.022, -0.013, 0.016], len: [0.038, 0.030, 0.026], r: [0.0128, 0.0109, 0.0099] },
  palmHalf: 0.0135, // half thickness of the palm at the contact zone
  id: 'proc',
};
// angle layout: [f0 mcp, f0 pip, f0 dip, f1..., f3 dip, thumb yaw, thumb pitch, thumb roll, thumb mcp, thumb ip] (radians)
export const NA = 17;

// ------------------------------------------------------------------ geometry (cached, shared)
let GEO = null;
function phalanx(len, r0, r1, tip) {
  const pts = [];
  for (let i = 0; i <= 4; i++) { const a = -Math.PI / 2 + (i / 4) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a) * r0), Math.sin(a) * r0 * 0.8)); }
  pts.push(new THREE.Vector2(r0 * 0.985, len * 0.28), new THREE.Vector2((r0 + r1) * 0.48, len * 0.62), new THREE.Vector2(r1, len * 0.9));
  const cap = tip ? 1.0 : 0.75;
  for (let i = 1; i <= 4; i++) { const a = (i / 4) * (Math.PI / 2); pts.push(new THREE.Vector2(Math.max(1e-4, Math.cos(a) * r1), len * 0.9 + Math.sin(a) * r1 * cap)); }
  const g = new THREE.LatheGeometry(pts, 12).rotateX(Math.PI / 2);
  g.scale(1.1, 0.88, 1);
  if (tip) { // slightly flattened pad on the palm side + nail-side ridge
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const y = p.getY(i), z = p.getZ(i); if (y < 0 && z > len * 0.4) p.setY(i, y * 0.86); }
    g.computeVertexNormals();
  }
  return g;
}
function ellipsoid(rx, ry, rz, p, rot) { return xf(new THREE.SphereGeometry(1, 14, 10), p, rot, [rx, ry, rz]); }

function buildGeo() {
  // palm: rounded slab, tapered toward the wrist, domed back, thinner at the knuckles
  const palm = box(0.082, 0.029, 0.094, 0.0115, 3);
  palm.translate(0, 0, 0.044);
  const p = palm.attributes.position;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i), y = p.getY(i); const z = p.getZ(i);
    const t = clamp(z / 0.088, 0, 1), sm = t * t * (3 - 2 * t);
    x *= 0.72 + 0.28 * sm;
    y *= 1.05 - 0.16 * t;
    if (y > 0) y += 0.0035 * (1 - Math.min(1, (x / 0.042) ** 2));
    else y += 0.0025 * (1 - Math.min(1, (x / 0.04) ** 2)) * Math.sin(t * Math.PI);
    p.setXYZ(i, x - 0.001 * (1 - t), y, z);
  }
  palm.computeVertexNormals();
  const glove = [
    palm,
    ellipsoid(0.017, 0.0135, 0.029, [0.021, -0.008, 0.034], [0, 22, 0]),   // thenar (thumb muscle)
    ellipsoid(0.0125, 0.011, 0.03, [-0.025, -0.0065, 0.042], [0, -6, 0]),  // hypothenar
    limb([-0.03, 0.004, 0.081], [0.03, 0.006, 0.081], 0.0095, 10),          // knuckle row
  ];
  // glove cuff / gauntlet around the wrist (slightly oval, wider across the hand)
  const cuff = latheZ([[0.0001, -0.034], [0.019, -0.033], [0.0255, -0.027], [0.027, -0.014], [0.0268, 0.0], [0.025, 0.014]], 18);
  cuff.scale(1.17, 0.83, 1);
  glove.push(cuff);
  const strap = [xf(box(0.05, 0.006, 0.018, 0.0025, 2), [0.0, 0.0232, -0.012], [0, 0, 0])];
  const armor = [
    xf(box(0.066, 0.0065, 0.019, 0.003, 2), [0.0, 0.0178, 0.079], [4, 0, 0]),   // knuckle guard
    xf(box(0.044, 0.005, 0.034, 0.0022, 2), [-0.002, 0.0175, 0.044], [-3, 0, 0]), // back-of-hand plate
  ];
  armor.push(xf(box(0.03, 0.006, 0.022, 0.002, 2), [0.004, 0.0215, 0.012], [-6, 0, 0]));   // wrist plate
  const bolts = [-0.021, -0.007, 0.007, 0.021].map((x) => xf(new THREE.CylinderGeometry(0.0035, 0.0035, 0.004, 8), [x, 0.0215, 0.079], [0, 0, 0]));
  const light = [xf(box(0.016, 0.0025, 0.004, 0.001, 1), [-0.002, 0.0208, 0.044], [-3, 0, 0])];
  const G = {
    palm: merge(glove), strap: merge(strap), armor: merge(armor), bolts: merge(bolts), light: merge(light),
    f: SKEL.fingers.map((f) => f.len.map((L, j) => phalanx(L, f.r[j], j < 2 ? f.r[j + 1] : f.r[j] * 0.9, j === 2))),
    t: SKEL.thumb.len.map((L, j) => phalanx(L, SKEL.thumb.r[j], j < 2 ? SKEL.thumb.r[j + 1] : SKEL.thumb.r[j] * 0.9, j === 2)),
  };
  G.f.forEach((a) => a.forEach((g) => (g.userData.shared = true)));
  G.t.forEach((g) => (g.userData.shared = true));
  for (const k of ['palm', 'strap', 'armor', 'bolts', 'light']) G[k].userData.shared = true;
  return G;
}
const MIRROR = new Map();
/** Mirror a geometry in X (flipping winding so faces stay outward). Cached. */
function mirrored(g) {
  if (MIRROR.has(g)) return MIRROR.get(g);
  let m = g.index ? g.toNonIndexed() : g.clone();
  m.scale(-1, 1, 1);
  for (const key of Object.keys(m.attributes)) {
    const a = m.attributes[key], n = a.itemSize;
    for (let i = 0; i < a.count; i += 3) for (let c = 0; c < n; c++) { const t = a.array[(i + 1) * n + c]; a.array[(i + 1) * n + c] = a.array[(i + 2) * n + c]; a.array[(i + 2) * n + c] = t; }
  }
  m.userData.shared = true;
  MIRROR.set(g, m);
  return m;
}
function geo(g, side) { return side > 0 ? g : mirrored(g); }

// ------------------------------------------------------------------ fitting
const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _p = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler();
const FIT_CACHE = new Map();

/** Signed distance (approx.) from point (x, z) to an ellipse with half-sizes a, b (grip cross-section). */
function ellSD(x, z, a, b) {
  const k = Math.sqrt((x / a) ** 2 + (z / b) ** 2) || 1e-6;
  const gx = x / (a * a * k), gz = z / (b * b * k);
  return (k - 1) / (Math.hypot(gx, gz) || 1e-6);
}
/** Joint chain points (hand frame) for a chain base matrix and flex angles about local X. */
function chainPts(base, lens, ang, out) {
  _m.copy(base);
  out.length = 0;
  for (let j = 0; j < lens.length; j++) {
    _m.multiply(_m2.makeRotationX(ang[j]));
    out.push(new THREE.Vector3().setFromMatrixPosition(_m));
    _m.multiply(_m2.makeTranslation(0, 0, lens[j]));
  }
  out.push(new THREE.Vector3().setFromMatrixPosition(_m));
  return out;
}

/**
 * Solve a hand pose for a grip (right-hand math; side -1 mirrors the result).
 * opts: a, b       grip half-width (X, palm side) and half-depth (Z, finger side)
 *       top        grip-frame Y of the index finger (if no trigger)
 *       trigger    {y, z} grip-frame point the index pad rests on (null = index wraps too)
 *       thumb      'side' (along the far side, pointing forward: pistol grips),
 *                  'wrap' (wraps around opposite the fingers: foregrips, mags),
 *                  'along' (lies along the axis on the near side: handguards, pumps)
 *       zc         wrist distance behind the grip centre (default from b)
 *       beta       deg, rotate the hand about the palm normal (diagonal grip, + = fingers toward the index side)
 *       roll       deg, rotate about the finger axis
 *       lift       extra palm gap (m)
 *       hint       [ulnar, dorsal] natural forearm direction from the wrist (used as IK elbow hint)
 * skel: hand skeleton (SKEL = procedural hand; the skinned arms pass their measured one, see player/fpArms.js).
 * Returns { wp: Vector3, wq: Quaternion (wrist in grip frame), ang: Float32Array(NA), hint: Vector3 (hand frame) }.
 */
export function fitGrip(opts = {}, side = 1, skel = SKEL) {
  const key = JSON.stringify(opts) + side + skel.id;
  if (FIT_CACHE.has(key)) return FIT_CACHE.get(key);
  const a = opts.a ?? 0.016, b = opts.b ?? 0.022;
  const zc = opts.zc ?? 0.083 - b * 1.05;
  const beta = (opts.beta ?? 0) * D2R, roll = (opts.roll ?? 0) * D2R;
  // hand frame -> grip frame rotation: X_H = +Y_g, Y_H = -X_g, Z_H = +Z_g, then beta about Y_H, roll about Z_H
  const R = new THREE.Matrix4().makeBasis(new THREE.Vector3(0, 1, 0), new THREE.Vector3(-1, 0, 0), new THREE.Vector3(0, 0, 1));
  R.multiply(new THREE.Matrix4().makeRotationY(beta)).multiply(new THREE.Matrix4().makeRotationZ(roll));
  const yc = -(skel.palmHalf + a + (opts.lift ?? 0.0012));
  // along-axis placement: put the index MCP at the trigger height (or `top`)
  const idx = skel.fingers[0].mcp;
  const targetY = opts.trigger ? opts.trigger.y - 0.004 : (opts.top ?? 0.026);
  const rot = (v) => v.clone().applyMatrix4(new THREE.Matrix4().extractRotation(R));
  const solveX = () => {
    // wrist_g = -R*c with c = (xc, yc, zc); index_g.y = wrist_g.y + (R*mcp).y = targetY
    const rc0 = rot(new THREE.Vector3(0, yc, zc)), rx = rot(new THREE.Vector3(1, 0, 0)), rm = rot(new THREE.Vector3(...idx));
    // -(rc0.y + xc*rx.y) + rm.y = targetY  ->  xc = (rm.y - targetY - rc0.y) / rx.y
    return Math.abs(rx.y) > 1e-3 ? (rm.y - targetY - rc0.y) / rx.y : 0;
  };
  const xc = solveX();
  const wristG = rot(new THREE.Vector3(xc, yc, zc)).negate();
  const H2G = new THREE.Matrix4().copy(R).setPosition(wristG); // hand frame -> grip frame
  const sd = (ph) => { _p.copy(ph).applyMatrix4(H2G); return ellSD(_p.x, _p.z, a, b); };
  const hits = (pts, radii, from, shrink = 0.9) => {
    for (let s = from; s < pts.length - 1; s++) {
      for (let k = 0; k <= 4; k++) {
        const u = k / 4;
        _p.lerpVectors(pts[s], pts[s + 1], u);
        if (sd(_p) < radii[Math.min(s, radii.length - 1)] * shrink) return true;
      }
    }
    return false;
  };
  const ang = new Float32Array(NA);
  const pts = [];
  // ---- fingers: curl each joint until the finger touches the grip
  const MAX = [96 * D2R, 108 * D2R, 82 * D2R], STEP = 1.5 * D2R;
  skel.fingers.forEach((f, fi) => {
    const base = new THREE.Matrix4().makeTranslation(...f.mcp).multiply(new THREE.Matrix4().makeRotationY(f.splay * D2R));
    const A = [-6 * D2R, 4 * D2R, 3 * D2R];
    if (fi === 0 && opts.trigger) return; // solved below
    // back off (extend) if the straight finger already penetrates
    while (hits(chainPts(base, f.len, A, pts), f.r, 0) && A[0] > -40 * D2R) A[0] -= STEP;
    for (let j = 0; j < 3; j++) {
      while (A[j] < MAX[j]) {
        A[j] += STEP;
        if (hits(chainPts(base, f.len, A, pts), f.r, j, 0.92)) { A[j] -= STEP * 0.6; break; }
      }
    }
    ang[fi * 3] = A[0]; ang[fi * 3 + 1] = A[1]; ang[fi * 3 + 2] = A[2];
  });
  // ---- trigger finger: planar search so the distal pad rests on the trigger
  if (opts.trigger) {
    const f = skel.fingers[0];
    const base = new THREE.Matrix4().makeTranslation(...f.mcp).multiply(new THREE.Matrix4().makeRotationY(f.splay * D2R));
    const T = new THREE.Vector3(0, opts.trigger.y, opts.trigger.z).applyMatrix4(new THREE.Matrix4().copy(H2G).invert());
    let best = Infinity, bm = 0, bp = 0;
    const A = [0, 0, 0], pad = new THREE.Vector3();
    const evalAt = (m, pp) => {
      A[0] = m * D2R; A[1] = pp * D2R; A[2] = pp * 0.55 * D2R;
      chainPts(base, f.len, A, pts);
      // pad: 65% along the distal segment, offset to the palm side
      pad.lerpVectors(pts[2], pts[3], 0.65);
      const dir = _p.subVectors(pts[3], pts[2]).normalize();
      pad.y += -dir.z * f.r[2] * 0.9; pad.z += dir.y * f.r[2] * 0.9;
      let cost = pad.distanceToSquared(T);
      if (hits(pts, f.r, 0, 0.75)) cost += 1e-3;
      if (cost < best) { best = cost; bm = A[0]; bp = A[1]; }
    };
    // coarse grid, then refine around the best cell
    for (let m = -10; m <= 70; m += 4) for (let pp = 0; pp <= 100; pp += 5) evalAt(m, pp);
    const cm = bm / D2R, cpp = bp / D2R;
    for (let m = cm - 4; m <= cm + 4; m += 1) for (let pp = Math.max(0, cpp - 5); pp <= cpp + 5; pp += 1) evalAt(m, pp);
    ang[0] = bm; ang[1] = bp; ang[2] = bp * 0.55;
  }
  // ---- thumb
  const th = skel.thumb;
  const style = opts.thumb || 'side';
  // [yaw, pitch (toward the palm), roll, curl sign]
  // [yaw, pitch (toward the palm), roll, curl sign, back-off direction of the pitch when the straight thumb penetrates]
  const TS = { side: [26, 70, -14, -1, 1], wrap: [14, 74, -8, -1, 1], along: [74, 40, -24, -1, -1], over: [8, 40, 0, -1, -1] }[style] || [26, 70, -14, -1, 1];
  const ty = (opts.thumbYaw ?? TS[0]) * D2R;
  let tx = (opts.thumbPitch ?? TS[1]) * D2R;
  const tz = (opts.thumbRoll ?? TS[2]) * D2R, sgn = TS[3];
  const tbase = (pitch) => new THREE.Matrix4().makeTranslation(...th.cmc).multiply(new THREE.Matrix4().makeRotationFromEuler(_e.set(0, ty, tz, 'YXZ'))).multiply(new THREE.Matrix4().makeRotationX(pitch));
  const TA = [0, 0, 0];
  // raise the thumb until its straight chain clears the grip, then curl the two outer joints onto it
  const back = TS[4];
  while (hits(chainPts(tbase(tx), th.len, TA, pts), th.r, 0, 0.95) && tx > -20 * D2R && tx < 125 * D2R) tx += STEP * back;
  // 'along': the thumb lies nearly straight on top of the handguard instead of hooking back over it
  const tmax = style === 'along' ? [0, 14 * D2R, 10 * D2R] : [0, 75 * D2R, 80 * D2R];
  for (let j = 1; j < 3; j++) {
    while (Math.abs(TA[j]) < tmax[j]) {
      TA[j] += STEP * sgn;
      if (hits(chainPts(tbase(tx), th.len, TA, pts), th.r, j, 0.92)) { TA[j] -= STEP * sgn * 0.6; break; }
    }
  }
  ang[12] = ty; ang[13] = tx; ang[14] = tz; ang[15] = TA[1]; ang[16] = TA[2];
  // natural forearm direction (elbow hint), hand frame
  const [ul, dor] = opts.hint || [0.42, 0.05];
  const hint = new THREE.Vector3(-ul, dor, -1).normalize();
  const res = { wp: wristG.clone(), wq: new THREE.Quaternion().setFromRotationMatrix(R), ang, hint };
  if (side < 0) mirrorFit(res);
  FIT_CACHE.set(key, res);
  return res;
}
function mirrorFit(f) {
  f.wp.x = -f.wp.x;
  f.wq.set(f.wq.x, -f.wq.y, -f.wq.z, f.wq.w);
  f.hint.x = -f.hint.x;
  // flex about X is mirror-invariant; thumb yaw/roll flip (applied with the side sign in Hand.apply)
  return f;
}

/** A fixed, gun-free hand pose (wrist at the grip-frame origin, identity orientation). */
export function freePose(kind = 'relaxed') {
  const key = `free_${kind}`;
  if (FIT_CACHE.has(key)) return FIT_CACHE.get(key);
  const P = {
    relaxed: { f: [[18, 30, 14], [20, 36, 16], [24, 40, 18], [28, 44, 20]], t: [22, 34, -20, -12, -14] },
    run: { f: [[10, 18, 8], [12, 20, 10], [14, 24, 12], [18, 28, 14]], t: [14, 20, -12, -8, -10] },  // blade hand
    fist: { f: [[80, 95, 60], [84, 98, 62], [86, 100, 62], [88, 100, 60]], t: [26, 60, -16, -30, -40] },
    open: { f: [[4, 8, 4], [2, 8, 4], [4, 10, 6], [8, 14, 8]], t: [40, 16, -20, -4, -6] },
    point: { f: [[4, 6, 2], [78, 95, 60], [82, 98, 60], [86, 100, 60]], t: [24, 50, -16, -24, -30] },
  }[kind];
  const ang = new Float32Array(NA);
  P.f.forEach((f, i) => { ang[i * 3] = f[0] * D2R; ang[i * 3 + 1] = f[1] * D2R; ang[i * 3 + 2] = f[2] * D2R; });
  for (let i = 0; i < 5; i++) ang[12 + i] = P.t[i] * D2R;
  const res = { wp: new THREE.Vector3(), wq: new THREE.Quaternion(), ang, hint: new THREE.Vector3(-0.15, 0.1, -1).normalize() };
  FIT_CACHE.set(key, res);
  return res;
}

// ------------------------------------------------------------------ Hand
export class Hand {
  /**
   * side 1 = right, -1 = left. skel: joint layout (SKEL by default). meshes = false builds the
   * joint frames only (the skinned arms read them, see player/fpArms.js).
   */
  constructor(side = 1, skel = SKEL, meshes = true) {
    if (meshes && !GEO) GEO = buildGeo();
    this.side = side;
    this.group = new THREE.Group();          // grip frame (attachments such as held shells live here)
    this.group.name = side > 0 ? 'handR' : 'handL';
    this.wrist = new THREE.Group();          // hand frame
    this.group.add(this.wrist);
    // helper points for the arm IK (hand frame)
    this.hintNode = new THREE.Object3D(); this.wrist.add(this.hintNode);
    this.dorsalNode = new THREE.Object3D(); this.dorsalNode.position.set(0, 0.06, 0); this.wrist.add(this.dorsalNode);
    this.ang = new Float32Array(NA);
    this.build(skel, meshes);
  }
  /** (Re)build the finger / thumb joint chains (and meshes) for a skeleton. */
  build(skel, meshes) {
    const side = this.side;
    for (const o of this.wrist.children.slice()) if (o !== this.hintNode && o !== this.dorsalNode) this.wrist.remove(o);
    this.skel = skel; this.meshes = meshes;
    const add = (parent, g, mat) => { if (!meshes) return null; const m = new THREE.Mesh(geo(g, side), M(mat)); m.frustumCulled = false; parent.add(m); return m; };
    if (meshes) {
      add(this.wrist, GEO.palm, 'glove');
      add(this.wrist, GEO.strap, 'gloveGrip');
      add(this.wrist, GEO.armor, 'gloveArmor');
      add(this.wrist, GEO.bolts, 'joint');
      add(this.wrist, GEO.light, 'light');
    }
    this.joints = [];
    skel.fingers.forEach((f, fi) => {
      let parent = this.wrist;
      const js = [];
      for (let j = 0; j < 3; j++) {
        const jn = new THREE.Group();
        jn.rotation.order = 'YXZ';
        if (j === 0) jn.position.set(f.mcp[0] * side, f.mcp[1], f.mcp[2]);
        else jn.position.set(0, 0, f.len[j - 1]);
        parent.add(jn);
        if (meshes) add(jn, GEO.f[fi][j], j === 2 ? 'gloveGrip' : 'glove');
        js.push(jn);
        parent = jn;
      }
      this.joints.push(js);
    });
    const th = skel.thumb;
    this.thumbBase = new THREE.Group();
    this.thumbBase.position.set(th.cmc[0] * side, th.cmc[1], th.cmc[2]);
    this.wrist.add(this.thumbBase);
    this.thumbPitch = new THREE.Group(); this.thumbBase.add(this.thumbPitch);
    add(this.thumbPitch, GEO?.t[0], 'glove');
    this.t1 = new THREE.Group(); this.t1.position.z = th.len[0]; this.thumbPitch.add(this.t1);
    add(this.t1, GEO?.t[1], 'glove');
    this.t2 = new THREE.Group(); this.t2.position.z = th.len[1]; this.t1.add(this.t2);
    add(this.t2, GEO?.t[2], 'gloveGrip');
    this.setAngles(this.ang);
  }
  /** Set the joint angles (side-correct). */
  setAngles(A) {
    const s = this.side;
    for (let f = 0; f < 4; f++) {
      const js = this.joints[f];
      js[0].rotation.set(A[f * 3], this.skel.fingers[f].splay * D2R * s, 0);
      js[1].rotation.x = A[f * 3 + 1];
      js[2].rotation.x = A[f * 3 + 2];
    }
    this.thumbBase.rotation.set(0, A[12] * s, A[14] * s, 'YXZ');
    this.thumbPitch.rotation.x = A[13];
    this.t1.rotation.x = A[15];
    this.t2.rotation.x = A[16];
  }
}

/** Blend two fits into `out` ({wp, wq, ang, hint}); w = weight of b. */
export function blendFit(out, a, b, w) {
  if (w <= 0) { out.wp.copy(a.wp); out.wq.copy(a.wq); out.ang.set(a.ang); out.hint.copy(a.hint); return out; }
  if (w >= 1) { out.wp.copy(b.wp); out.wq.copy(b.wq); out.ang.set(b.ang); out.hint.copy(b.hint); return out; }
  out.wp.lerpVectors(a.wp, b.wp, w);
  out.wq.slerpQuaternions(a.wq, b.wq, w);
  for (let i = 0; i < NA; i++) out.ang[i] = a.ang[i] + (b.ang[i] - a.ang[i]) * w;
  out.hint.lerpVectors(a.hint, b.hint, w).normalize();
  return out;
}
export function makeFit() { return { wp: new THREE.Vector3(), wq: new THREE.Quaternion(), ang: new Float32Array(NA), hint: new THREE.Vector3(0, 0, -1) }; }

// ------------------------------------------------------------------ arms
export const FOREARM_LEN = 0.262;  // wrist -> elbow
export const UPPER_LEN = 0.30;     // elbow -> shoulder
let ARM = null;
/** Tube along +Z whose cross-section is an ellipse with per-z scale (sx, sy functions of z). */
function ovalTube(pts, seg, sx, sy) {
  const g = latheZ(pts, seg);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const z = p.getZ(i); p.setXY(i, p.getX(i) * sx(z), p.getY(i) * sy(z)); }
  g.computeVertexNormals();
  return g;
}
function armGeometry() {
  if (ARM) return ARM;
  const L = FOREARM_LEN;
  const fsx = (z) => 1.16 - 0.12 * clamp(z / L, 0, 1), fsy = (z) => 0.84 + 0.1 * clamp(z / L, 0, 1);
  // glove gauntlet over the wrist (continues the hand cuff)
  const glove = [ovalTube([[0.0001, -0.03], [0.02, -0.028], [0.0248, -0.018], [0.0258, 0.012], [0.0276, 0.045], [0.0292, 0.066], [0.028, 0.074]], 18, fsx, fsy)];
  // sleeve: tapered forearm (wrist slim, muscle belly two-thirds up, elbow), cinched cuff rolled over the gauntlet
  const sleeve = [ovalTube([[0.0292, 0.058], [0.0325, 0.072], [0.034, 0.1], [0.0368, 0.14], [0.0384, 0.18], [0.0378, 0.215], [0.036, L - 0.01], [0.0352, L + 0.03]], 20, fsx, fsy)];
  const light = [xf(box(0.006, 0.003, 0.1, 0.001, 1), [0.012, 0.0405 * fsy(0.15), 0.15], [-2.5, 0, 0])];
  // robot forearm: mechanical core (sleeve slot), ribbed steel rings, armour shell on the back + outer side, light strip
  const dark = [];
  for (const z of [0.07, 0.085, 0.235]) dark.push(xf(torusZ(0.0335, 0.0042, 20, 6), [0, 0, z], null, [fsx(z), fsy(z), 1]));
  const armor = [
    xf(box(0.05, 0.008, 0.13, 0.003, 2), [0, 0.036 * fsy(0.15), 0.155], [-2.5, 0, 0]),               // dorsal plate
    xf(box(0.008, 0.04, 0.12, 0.003, 2), [-0.041 * fsx(0.15), 0.004, 0.16], [0, 2, 0]),               // outer plates
    xf(box(0.008, 0.036, 0.1, 0.003, 2), [0.04 * fsx(0.15), 0.004, 0.165], [0, -2, 0]),
    xf(box(0.034, 0.007, 0.05, 0.003, 2), [0, 0.04 * fsy(0.1), 0.215], [-8, 0, 0]),                   // elbow-side lip
    xf(box(0.046, 0.007, 0.11, 0.003, 2), [0, -0.035 * fsy(0.15), 0.16], [2, 0, 0]),                  // belly plate
  ];
  light.push(xf(box(0.005, 0.003, 0.07, 0.001, 1), [-0.01, -0.0395 * fsy(0.15), 0.16], [2, 0, 0]));
  // elbow joint
  const pad = [xf(new THREE.SphereGeometry(0.038, 14, 10), [0, -0.002, L + 0.004], null, [1.02, 0.95, 0.9]),
    xf(torusZ(0.03, 0.006, 16, 6), [0, 0, L - 0.02])];
  // upper arm (+Z from the elbow toward the shoulder), long enough to leave the screen
  const usx = () => 1.04, usy = () => 0.95;
  const upS = [ovalTube([[0.036, -0.01], [0.04, 0.05], [0.043, 0.15], [0.047, 0.3], [0.05, 0.5]], 18, usx, usy)];
  const upD = [xf(torusZ(0.04, 0.005, 18, 6), [0, 0, 0.045], null, [1.04, 0.95, 1])];
  const upA = [xf(box(0.06, 0.01, 0.2, 0.004, 2), [0, 0.042, 0.17], [-1.5, 0, 0]), xf(box(0.01, 0.05, 0.18, 0.004, 2), [0.047, 0.0, 0.2], [0, 2, 0]), xf(box(0.01, 0.05, 0.18, 0.004, 2), [-0.047, 0.0, 0.2], [0, -2, 0])];
  const upL = [xf(box(0.005, 0.003, 0.14, 0.001, 1), [-0.016, 0.0475, 0.18], [-1.5, 0, 0])];
  ARM = { glove: merge(glove), sleeve: merge(sleeve), dark: merge(dark), pad: merge(pad), armor: merge(armor), light: merge(light), upS: merge(upS), upD: merge(upD), upA: merge(upA), upL: merge(upL) };
  for (const g of Object.values(ARM)) g.userData.shared = true;
  return ARM;
}

const _w = new THREE.Vector3(), _s = new THREE.Vector3(), _ax = new THREE.Vector3(), _pole = new THREE.Vector3(), _el = new THREE.Vector3();
const _hint = new THREE.Vector3(), _dor = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _bm = new THREE.Matrix4();

/** One arm: forearm (wrist->elbow) + upper arm (elbow->shoulder) meshes solved by a 2-bone IK. */
export class Arm {
  constructor(side) {
    const G = armGeometry();
    this.side = side;
    this.lf = FOREARM_LEN; this.lu = UPPER_LEN;   // the skinned arms set their own bone lengths
    this.fore = new THREE.Group();
    const mk = (p, g, mat) => { const m = new THREE.Mesh(g, M(mat)); m.frustumCulled = false; p.add(m); };
    mk(this.fore, G.glove, 'glove'); mk(this.fore, G.sleeve, 'sleeve'); mk(this.fore, G.dark, 'joint'); mk(this.fore, G.pad, 'joint');
    mk(this.fore, G.armor, 'armor'); mk(this.fore, G.light, 'light');
    this.upper = new THREE.Group();
    mk(this.upper, G.upS, 'sleeve'); mk(this.upper, G.upD, 'joint'); mk(this.upper, G.upA, 'armor'); mk(this.upper, G.upL, 'light');
    if (side < 0) { this.upper.scale.x = 1; }
    this.elbow = new THREE.Vector3();
    this.shoulder = new THREE.Vector3();   // (virtual) shoulder actually used by the last solve
  }
  /**
   * Solve in root (camera) space. wrist, hint (point the forearm would naturally aim at),
   * dorsal (point above the back of the hand), shoulder, bias (preferred elbow direction).
   */
  solve(wrist, hint, dorsal, shoulder, bias) {
    const LF = this.lf, LU = this.lu;
    _s.copy(shoulder);
    _ax.subVectors(_s, wrist);
    let d = _ax.length();
    const maxD = (LF + LU) * 0.975, minD = Math.abs(LU - LF) + 0.06;
    if (d > maxD) { _s.copy(wrist).addScaledVector(_ax, maxD / d); d = maxD; }   // virtual shoulder slides toward the hand (off-screen)
    else if (d < minD) { _s.copy(wrist).addScaledVector(_ax, minD / Math.max(1e-4, d)); d = minD; }
    this.shoulder.copy(_s);
    _ax.subVectors(_s, wrist).multiplyScalar(1 / d);
    const along = (LF * LF - LU * LU + d * d) / (2 * d);
    const h = Math.sqrt(Math.max(0, LF * LF - along * along));
    // pole: where the hand wants its forearm, blended with the anatomical bias (elbows down & out)
    _pole.subVectors(hint, wrist).normalize().multiplyScalar(1.0).addScaledVector(bias, 0.75);
    _pole.addScaledVector(_ax, -_pole.dot(_ax));
    if (_pole.lengthSq() < 1e-8) _pole.set(0, -1, 0);
    _pole.normalize();
    _el.copy(wrist).addScaledVector(_ax, along).addScaledVector(_pole, h);
    this.elbow.copy(_el);
    // forearm basis: z -> elbow, y ~ back of the hand
    _z.subVectors(_el, wrist).normalize();
    _dor.subVectors(dorsal, wrist);
    _y.copy(_dor).addScaledVector(_z, -_dor.dot(_z));
    if (_y.lengthSq() < 1e-8) _y.set(0, 1, 0);
    _y.normalize();
    _x.crossVectors(_y, _z);
    this.fore.position.copy(wrist);
    this.fore.quaternion.setFromRotationMatrix(_bm.makeBasis(_x, _y, _z));
    // upper arm: z -> shoulder, y keeps the forearm's twist roughly
    _z.subVectors(_s, _el).normalize();
    _hint.set(0, 1, 0);
    _y.copy(_hint).addScaledVector(_z, -_hint.dot(_z));
    if (_y.lengthSq() < 1e-6) _y.set(1, 0, 0);
    _y.normalize();
    _x.crossVectors(_y, _z);
    this.upper.position.copy(_el);
    this.upper.quaternion.setFromRotationMatrix(_bm.makeBasis(_x, _y, _z));
  }
}

// legacy exports (older code paths / dev pages)
export function createHand(opts, side = 1) {
  const h = new Hand(side);
  const f = fitGrip(opts, side);
  h.wrist.position.copy(f.wp); h.wrist.quaternion.copy(f.wq); h.setAngles(f.ang);
  h.group.userData.wrist = h.wrist;
  h.group.userData.hand = h;
  return h.group;
}

/**
 * Euler angles (deg, 'XYZ' like GunBuilder.marker) of a grip frame whose axis (toward the index finger)
 * is `axis` and whose palm lies in direction `palm` from the axis (gun space). side 1 = right hand, -1 = left.
 */
export function gripEuler(axis, palm, side = -1) {
  const Y = new THREE.Vector3(...axis).normalize();
  const Pd = new THREE.Vector3(...palm);
  Pd.addScaledVector(Y, -Pd.dot(Y)).normalize();
  const X = side < 0 ? Pd : Pd.clone().negate();
  const Zv = new THREE.Vector3().crossVectors(X, Y);
  const m = new THREE.Matrix4().makeBasis(X, Y, Zv);
  const e = new THREE.Euler().setFromRotationMatrix(m, 'XYZ');
  return [e.x / D2R, e.y / D2R, e.z / D2R];
}
/** Support hand under a horizontal handguard / pump (palm below and slightly to the left, fingers wrap the right side). */
export const UNDER = gripEuler([0, 0, 1], [0.32, -1, 0], -1);
