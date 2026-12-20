// Skinned first-person arms (Microsoft Rocketbox soldier, MIT: gloves + sleeves cut from the
// high-detail body, see public/models/LICENSE-ROCKETBOX.md) driven by the viewmodel's
// procedural hand solver.
//
// The viewmodel rig (weapons/rig.js) keeps solving everything as before: grip frames, wrist
// placement + finger curl per grip shape (hands.js fitGrip), reload / inspect / sprint hand
// paths and the 2-bone arm IK. With the skinned arms active its Hand objects are built from
// the MEASURED Rocketbox hand (prepareArms().skel: knuckle positions, phalanx lengths and
// radii from the bind pose) and carry no meshes; this module then copies the solved frames
// onto the real bones every frame:
//   hand bone      <- wrist frame (hand frame: +Z fingers, +Y back of the hand, +X thumb side
//                     for the right hand / little-finger side for the left one)
//   finger bones   <- the procedural joint frames (bone axis = joint +Z, flex axis = joint +X)
//   forearm        <- elbow -> wrist, twist split between the elbow plane and the hand roll
//   upper arm      <- shoulder -> elbow, twist from the elbow plane
// Each mapping is a constant quaternion offset measured once in the bind pose, so no bone axis
// conventions are hard-coded. Arm / hand / finger bones are re-parented flat under one group in
// viewmodel space (skinning only reads bone.matrixWorld), so a frame costs a few quaternion
// products and no allocations.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const SIDES = ['R', 'L'];
const FINGER = ['1', '2', '3', '4'];   // index, middle, ring, little (Bip01_X_Finger1..4)
const SEG = ['', '1', '2'];            // proximal, middle, distal
/** Size of the skinned hand relative to the model (forearm 0.262 m = the procedural forearm). */
const FOREARM = 0.262;
/** Upper-arm bone stretch so the cut shoulder end never reaches the screen. */
const UPPER_STRETCH = 1.6;
/** Sleeve slimming (bone-local Y/Z scale): the loose uniform sleeves would fill the ADS view. */
const UPPER_SLIM = 0.8;
/** Forearm sleeve radial scale from the elbow (t = 0) to the wrist (t = 1), baked into the shared geometry. */
const FORE_TAPER = [0.86, 0.66];
/** Extra drop of the virtual shoulders (m) used by the rig for these arms. */
const ELBOW_DROP = 0.1;

const _m = new THREE.Matrix4(), _m2 = new THREE.Matrix4();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _n = new THREE.Vector3(), _x = new THREE.Vector3(), _y = new THREE.Vector3();
const _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _qw = new THREE.Quaternion();
const _p = new THREE.Vector3(), _s = new THREE.Vector3();

/** Quaternion of the right-handed basis with X = a and Z = n made orthogonal to a. */
function frameXZ(a, n, out) {
  _x.copy(a).normalize();
  _c.copy(n).addScaledVector(_x, -n.dot(_x)).normalize();
  _y.crossVectors(_c, _x);
  return out.setFromRotationMatrix(_m2.makeBasis(_x, _y, _c));
}
/** Quaternion of the right-handed basis with Z = z and X = x made orthogonal to z. */
function frameZX(z, x, out) {
  _c.copy(z).normalize();
  _x.copy(x).addScaledVector(_c, -x.dot(_c)).normalize();
  _y.crossVectors(_c, _x);
  return out.setFromRotationMatrix(_m2.makeBasis(_x, _y, _c));
}

/**
 * One-time measurement of the arms template (cached on the template): bind frames, the hand
 * skeleton for hands.js, per-bone frame offsets. Also folds the few shoulder weights that point
 * at spine / clavicle bones onto that side's upper arm (those bones are not driven).
 */
export function prepareArms(template) {
  if (template.userData.fpPrep) return template.userData.fpPrep;
  let mesh = null;
  template.traverse((o) => { if (o.isSkinnedMesh && !mesh) mesh = o; });
  if (!mesh) throw new Error('arms: no skinned mesh');
  const sk = mesh.skeleton;
  const idx = new Map(sk.bones.map((b, i) => [b.name, i]));
  const bind = (name) => {
    const i = idx.get(name);
    if (i === undefined) throw new Error(`arms: bone ${name} missing`);
    return new THREE.Matrix4().copy(sk.boneInverses[i]).invert();
  };
  const P = (name) => new THREE.Vector3().setFromMatrixPosition(bind(name));
  const Q = (name) => { const q = new THREE.Quaternion(); bind(name).decompose(_p, q, _s); return q; };
  const axisX = (name) => new THREE.Vector3(1, 0, 0).applyQuaternion(Q(name));
  bind('Bip01_R_Hand').decompose(_p, _q, _s);
  const bindScale = _s.x;
  const k = FOREARM / P('Bip01_R_Forearm').distanceTo(P('Bip01_R_Hand'));

  // ---- weights: anything not on an arm chain -> that side's upper arm
  const geo = mesh.geometry;
  if (!geo.userData.fpRemapped) {
    const si = geo.attributes.skinIndex, pos = geo.attributes.position;
    const keep = (n) => /_(UpperArm|Forearm|Hand|Finger\d+)$/.test(n);
    const upR = idx.get('Bip01_R_UpperArm'), upL = idx.get('Bip01_L_UpperArm');
    for (let v = 0; v < si.count; v++) {
      for (let c = 0; c < 4; c++) {
        const j = si.getComponent(v, c);
        if (!keep(sk.bones[j].name)) si.setComponent(v, c, pos.getX(v) < 0 ? upR : upL);
      }
    }
    si.needsUpdate = true;
    // sleeve cloth must not follow the wrist (no twist / corrective bones): the camo sleeve's
    // hand weights move to the forearm so the glove cuff bends inside the sleeve opening
    const sw = geo.attributes.skinWeight, uv = geo.attributes.uv;
    if (uv) {
      for (let v = 0; v < si.count; v++) {
        const u = uv.getX(v), w = uv.getY(v);
        if (w > 0.855 && (u < 0.23 || u > 0.77)) continue;   // glove islands (bottom corners of the body sheet)
        const side = pos.getX(v) < 0 ? 'R' : 'L';
        const hi = idx.get(`Bip01_${side}_Hand`), fi = idx.get(`Bip01_${side}_Forearm`);
        for (let c = 0; c < 4; c++) if (si.getComponent(v, c) === hi) si.setComponent(v, c, fi);
      }
    }
    for (const S of SIDES) {
      const fi = idx.get(`Bip01_${S}_Forearm`), hi = idx.get(`Bip01_${S}_Hand`);
      const o = P(`Bip01_${S}_Forearm`), e = P(`Bip01_${S}_Hand`), len = o.distanceTo(e);
      const dir = e.clone().sub(o).normalize();
      for (let v = 0; v < si.count; v++) {
        let wf = 0, wh = 0;
        for (let c = 0; c < 4; c++) { const j = si.getComponent(v, c), w = sw.getComponent(v, c); if (j === fi) wf += w; else if (j === hi) wh += w; }
        if (wf < 0.25 || wh > 0.6) continue;
        _a.fromBufferAttribute(pos, v).sub(o);
        const t = Math.min(1, Math.max(0, _a.dot(dir) / len));
        const along = _a.dot(dir);
        const r = FORE_TAPER[0] + (FORE_TAPER[1] - FORE_TAPER[0]) * t;
        const k2 = 1 + (r - 1) * Math.min(1, wf / 0.6);
        _b.copy(dir).multiplyScalar(along);
        _a.sub(_b).multiplyScalar(k2).add(_b).add(o);
        pos.setXYZ(v, _a.x, _a.y, _a.z);
      }
    }
    pos.needsUpdate = true;
    geo.userData.fpRemapped = true;
  }

  // ---- per-vertex dominant bone (for phalanx radii / tip lengths)
  const dom = new Int16Array(geo.attributes.position.count);
  {
    const si = geo.attributes.skinIndex, sw = geo.attributes.skinWeight;
    for (let v = 0; v < dom.length; v++) {
      let best = -1, bw = 0;
      for (let c = 0; c < 4; c++) { const w = sw.getComponent(v, c); if (w > bw) { bw = w; best = si.getComponent(v, c); } }
      dom[v] = bw > 0.6 ? best : -1;
    }
  }
  const pos = geo.attributes.position;
  /** Median distance of a bone's vertices from its axis, and the farthest reach along it. */
  const segShape = (name, dir) => {
    const bi = idx.get(name), o = P(name), d = [], reach = [];
    for (let v = 0; v < dom.length; v++) {
      if (dom[v] !== bi) continue;
      _a.fromBufferAttribute(pos, v).sub(o);
      const t = _a.dot(dir);
      reach.push(t);
      d.push(_a.addScaledVector(dir, -t).length());
    }
    d.sort((x, y) => x - y); reach.sort((x, y) => x - y);
    return { r: d.length ? d[Math.floor(d.length * 0.8)] : 0.008, reach: reach.length ? reach[Math.floor(reach.length * 0.97)] : 0.02 };
  };

  const sides = {};
  let skel = null;
  for (const S of SIDES) {
    const sg = S === 'R' ? 1 : -1;
    const B = (n) => `Bip01_${S}_${n}`;
    const hp = P(B('Hand'));
    // hand frame in the bind pose
    const hz = P(B('Finger2')).add(P(B('Finger3'))).multiplyScalar(0.5).sub(hp);
    const hx = P(B('Finger1')).sub(P(B('Finger4'))).multiplyScalar(sg);
    const Hq = frameZX(hz, hx, new THREE.Quaternion());
    const HX = new THREE.Vector3(1, 0, 0).applyQuaternion(Hq), HY = new THREE.Vector3(0, 1, 0).applyQuaternion(Hq);
    const Hinv = Hq.clone().invert();
    const toHand = (v) => v.clone().sub(hp).applyQuaternion(Hinv).multiplyScalar(k);
    const off = (frameQ, boneQ) => frameQ.clone().invert().multiply(boneQ);
    const side = { bones: {}, offs: {} };
    // hand
    side.offs.hand = off(Hq, Q(B('Hand')));
    // fingers + thumb: frame z = bone axis, x = flex axis
    const fingerData = [];
    for (const f of [...FINGER, '0']) {
      const segs = [];
      for (let j = 0; j < 3; j++) {
        const name = B(`Finger${f}${SEG[j]}`);
        const ax = axisX(name);
        let flex;
        if (f === '0') {
          // thumb: its own bend axis (bone Z), signed to agree with the hand's flex direction
          flex = new THREE.Vector3(0, 0, 1).applyQuaternion(Q(name));
          if (flex.dot(HX) < 0) flex.negate();
        } else flex = HX;
        side.offs[name] = off(frameZX(ax, flex, new THREE.Quaternion()), Q(name));
        const shape = segShape(name, ax);
        segs.push({ name, p: P(name), ax, r: shape.r * k, reach: shape.reach * k });
      }
      fingerData.push(segs);
    }
    // upper arm / forearm
    const pu = P(B('UpperArm')), pf = P(B('Forearm'));
    const au = pf.clone().sub(pu), af = hp.clone().sub(pf);
    const nb = new THREE.Vector3().crossVectors(au, af).normalize();
    side.offs.upper = off(frameXZ(au, nb, new THREE.Quaternion()), Q(B('UpperArm')));
    side.offs.forePlane = off(frameXZ(af, nb, new THREE.Quaternion()), Q(B('Forearm')));
    side.offs.foreHand = off(frameXZ(af, HX, new THREE.Quaternion()), Q(B('Forearm')));
    side.handY = HY;
    sides[S] = side;
    if (S === 'R') {
      const L = (a, b) => a.distanceTo(b) * k;
      const fingers = fingerData.slice(0, 4).map((segs) => {
        const base = toHand(segs[0].p);
        const dir = segs[0].ax.clone().applyQuaternion(Hinv);
        return {
          mcp: [base.x, base.y, base.z],
          len: [L(segs[0].p, segs[1].p), L(segs[1].p, segs[2].p), Math.max(0.012, segs[2].reach * 0.92)],
          r: segs.map((s) => Math.min(0.016, Math.max(0.0068, s.r))),
          splay: Math.atan2(dir.x, dir.z) * 180 / Math.PI,
        };
      });
      const t = fingerData[4], tb = toHand(t[0].p);
      skel = {
        id: 'rocketbox',
        fingers,
        thumb: { cmc: [tb.x, tb.y, tb.z], len: [L(t[0].p, t[1].p), L(t[1].p, t[2].p), Math.max(0.016, t[2].reach * 0.92)], r: t.map((s) => Math.min(0.017, Math.max(0.008, s.r))) },
        palmHalf: palmHalf(pos, dom, idx.get(B('Hand')), hp, Hinv, k),
      };
    }
  }
  const prep = {
    skel, k, bindScale, sides,
    upperLen: P('Bip01_R_UpperArm').distanceTo(P('Bip01_R_Forearm')) * k,
    foreLen: FOREARM,
    elbowDrop: ELBOW_DROP,
  };
  template.userData.fpPrep = prep;
  return prep;
}

/** Half thickness of the palm (hand frame -Y) between wrist and knuckles, from the hand's vertices. */
function palmHalf(pos, dom, bi, hp, Hinv, k) {
  const ys = [];
  for (let v = 0; v < dom.length; v++) {
    if (dom[v] !== bi) continue;
    _a.fromBufferAttribute(pos, v).sub(hp).applyQuaternion(Hinv).multiplyScalar(k);
    if (_a.z > 0.03 && _a.z < 0.085 && Math.abs(_a.x) < 0.025 && _a.y < -0.008) ys.push(-_a.y);
  }
  ys.sort((x, y) => x - y);
  return ys.length ? Math.min(0.034, Math.max(0.01, ys[ys.length >> 1])) : 0.0135;
}

/**
 * Per-rig instance. root: add to the viewmodel rig root. update(hands, arms) after the rig has
 * placed its hands and solved the arm IK (all in rig-root space).
 */
export class FPArms {
  constructor(template) {
    this.prep = prepareArms(template);
    this.root = SkeletonUtils.clone(template);
    this.root.name = 'fpArms';
    let mesh = null;
    this.root.traverse((o) => {
      if (o.isSkinnedMesh) { if (!mesh) mesh = o; o.frustumCulled = false; o.castShadow = false; o.receiveShadow = false; }
    });
    this.mesh = mesh;
    const byName = new Map(mesh.skeleton.bones.map((b) => [b.name, b]));
    const sc = this.prep.bindScale * this.prep.k;
    // flat driven bones: upper arm, forearm, hand of each side (fingers stay under their hand)
    this.rig = new THREE.Group(); this.rig.name = 'fpArmBones';
    this.root.add(this.rig);
    this.sides = {};
    for (const S of SIDES) {
      const B = (n) => byName.get(`Bip01_${S}_${n}`);
      const side = { upper: B('UpperArm'), fore: B('Forearm'), hand: B('Hand'), fingers: [] };
      for (const b of [side.upper, side.fore, side.hand]) { this.rig.add(b); b.scale.setScalar(sc); }
      side.upper.scale.set(sc * UPPER_STRETCH, sc * UPPER_SLIM, sc * UPPER_SLIM);
      for (const f of [...FINGER, '0']) side.fingers.push(SEG.map((s) => B(`Finger${f}${s}`)));
      this.sides[S] = side;
    }
    // everything else stays parked where it is; nothing visible is weighted to it any more
    this.wq = new THREE.Quaternion(); this.wp = new THREE.Vector3();
  }

  /** hands {R, L}: hands.js Hand (built with prep.skel); arms {R, L}: hands.js Arm (solved). */
  update(hands, arms) {
    for (const S of SIDES) {
      const side = this.sides[S], off = this.prep.sides[S].offs, hand = hands[S], arm = arms[S];
      // wrist in rig-root space (hand.group is a direct child of the rig root)
      const g = hand.group, w = hand.wrist;
      const wq = this.wq.multiplyQuaternions(g.quaternion, w.quaternion);
      const wp = this.wp.copy(w.position).applyQuaternion(g.quaternion).add(g.position);
      side.hand.position.copy(wp);
      side.hand.quaternion.multiplyQuaternions(wq, off.hand);
      // fingers: world (root) joint frames -> bone world -> bone local under its parent
      for (let f = 0; f < 5; f++) {
        const bones = side.fingers[f];
        _qw.copy(wq);
        if (f === 4) _qw.multiply(hand.thumbBase.quaternion);
        let parentQ = side.hand.quaternion;
        for (let j = 0; j < 3; j++) {
          const jn = f < 4 ? hand.joints[f][j] : (j === 0 ? hand.thumbPitch : j === 1 ? hand.t1 : hand.t2);
          _qw.multiply(jn.quaternion);                                  // joint frame (root space)
          _q.multiplyQuaternions(_qw, off[bones[j].name]);              // desired bone frame
          bones[j].quaternion.copy(_q2.copy(parentQ).invert().multiply(_q));
          parentQ = _q3.copy(_q);
        }
      }
      // forearm: elbow -> wrist
      _a.subVectors(wp, arm.elbow);                     // forearm axis
      _b.subVectors(arm.elbow, arm.shoulder);           // upper-arm axis
      _n.crossVectors(_b, _a);
      if (_n.lengthSq() < 1e-10) _n.set(0, 0, 1).applyQuaternion(side.upper.quaternion);
      frameXZ(_a, _n, _q);
      _q.multiply(off.forePlane);
      _p.set(1, 0, 0).applyQuaternion(wq);              // hand X axis (root space)
      frameXZ(_a, _p, _q2);
      _q2.multiply(off.foreHand);
      side.fore.quaternion.slerpQuaternions(_q, _q2, 0.65);
      side.fore.position.copy(arm.elbow);
      // upper arm: shoulder -> elbow
      frameXZ(_b, _n, side.upper.quaternion);
      side.upper.quaternion.multiply(off.upper);
      // keep the stretched upper arm ending at the elbow: start it UPPER_STRETCH lengths back
      _b.normalize();
      side.upper.position.copy(arm.elbow).addScaledVector(_b, -this.prep.upperLen * UPPER_STRETCH);
    }
  }

  /** Geometry / materials are shared with the template; only the cloned skeleton's bone texture is ours. */
  dispose() { this.root.removeFromParent(); this.mesh.skeleton.dispose(); }
}
