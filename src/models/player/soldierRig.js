// Realistic third-person squad-mate: a Microsoft Rocketbox soldier (MIT) driven by an
// AnimationMixer state machine (clips baked onto the Biped rig, see bake.js / anims.json),
// with procedural layers on top of the mixer every frame:
//   1. lower body turned toward the movement direction (strafe / backpedal), torso counter-turned
//   2. aim pitch spread over spine → head, recoil kick
//   3. weapon pose per stance (ready / run carry / low-ready sprint / tac-sprint high carry / slide)
//      → right arm 2-bone IK to the grip, gun parented to the right hand bone (never floats)
//   4. left arm 2-bone IK to the handguard (short weapons: cups the grip hand), released for
//      tac-sprint / slide / death so the clip's arm swing shows
//   5. fingers curled into a grip (right: trigger grip, left: support wrap)
// createSoldierRig(template, clips, opts) -> { root, update(dt, s), setGun(model, id), fire(), dispose() }
// The template comes from loadSoldier(); its geometry / materials / textures are shared and never disposed here.
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const lerp = (a, b, t) => a + (b - a) * t;
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };

// Natural ground speed of each locomotion clip (m/s, measured from foot travel in the bake);
// playback rate = ground speed / natural speed so the feet don't skate.
const NATURAL = { walk: 1.1, run: 3.1, sprint: 6.4, crouch_walk: 0.65 };
const MAX_RATE = { walk: 2.1, run: 1.8, sprint: 1.7, crouch_walk: 3.4 };
const DEATH_START = 1.45, DEATH_RATE = 1.35;   // skip the long stagger at the head of the death clip
const FADE = { def: 0.22, fast: 0.12, slow: 0.35 };

const B = {
  pelvis: 'Bip01_Pelvis', spine: 'Bip01_Spine', spine1: 'Bip01_Spine1', spine2: 'Bip01_Spine2', neck: 'Bip01_Neck', head: 'Bip01_Head',
};
const SIDE = { R: 'Bip01_R_', L: 'Bip01_L_' };
const FINGERS = [0, 1, 2, 3, 4].map((f) => ['', '1', '2'].map((s) => `Finger${f}${s}`));

// finger curl (rad) per joint: [thumb, index, middle, ring, pinky] x [base, mid, tip] (thumb 4th: swing toward the fingers)
const GRIP_R = [[0.55, 0.35, 0.3], [0.55, 0.75, 0.45], [1.05, 1.15, 0.75], [1.1, 1.15, 0.75], [1.15, 1.1, 0.7]];
const GRIP_L = [[0.15, 0.15, 0.1, 0.7], [0.95, 0.95, 0.6], [1.0, 1.0, 0.65], [1.05, 1.0, 0.65], [1.1, 1.0, 0.6]];
const CUP_L = [[0.5, 0.3, 0.2], [1.1, 1.0, 0.6], [1.15, 1.0, 0.65], [1.2, 1.0, 0.6], [1.25, 1.0, 0.6]];
const RELAX = [[0.15, 0.1, 0.1], [0.25, 0.35, 0.25], [0.3, 0.4, 0.25], [0.35, 0.4, 0.25], [0.4, 0.4, 0.25]];

// ------------------------------------------------------------------ per-template rig data (shared by clones)
const INFO = new WeakMap(), EXTRA = new WeakMap();
const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _v5 = new THREE.Vector3();
const _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _q3 = new THREE.Quaternion(), _q4 = new THREE.Quaternion();
const _m1 = new THREE.Matrix4(), _m2 = new THREE.Matrix4(), _e = new THREE.Euler();

/** Rotation taking local basis (a, b) onto world basis (A, Bv). Vectors need not be orthonormal. */
function basisQuat(out, a, b, A, Bv) {
  _v1.copy(a).normalize(); _v2.copy(b).addScaledVector(_v1, -_v1.dot(b)).normalize(); _v3.crossVectors(_v1, _v2);
  _m1.makeBasis(_v1, _v2, _v3);
  _v1.copy(A).normalize(); _v2.copy(Bv).addScaledVector(_v1, -_v1.dot(Bv)).normalize(); _v3.crossVectors(_v1, _v2);
  _m2.makeBasis(_v1, _v2, _v3);
  _m2.multiply(_m1.transpose());
  return out.setFromRotationMatrix(_m2);
}

function templateInfo(scene) {
  let info = INFO.get(scene);
  if (info) return info;
  scene.updateMatrixWorld(true);
  const get = (n) => scene.getObjectByName(n);
  const wq = (o) => o.getWorldQuaternion(new THREE.Quaternion());
  const wp = (o) => o.getWorldPosition(new THREE.Vector3());
  info = { arms: {}, hands: {} };
  for (const s of ['R', 'L']) {
    const up = get(SIDE[s] + 'UpperArm'), fo = get(SIDE[s] + 'Forearm'), ha = get(SIDE[s] + 'Hand');
    // bone axes in their own local frames + elbow hinge (from the slight bind-pose bend)
    const dirU = fo.position.clone().normalize(), dirF = ha.position.clone().normalize();
    const dU = wp(fo).sub(wp(up)).normalize(), dF = wp(ha).sub(wp(fo)).normalize();
    const nW = new THREE.Vector3().crossVectors(dU, dF).normalize();
    info.arms[s] = {
      dirU, dirF, lenU: fo.position.length(), lenF: ha.position.length(),
      hingeU: nW.clone().applyQuaternion(wq(up).invert()), hingeF: nW.clone().applyQuaternion(wq(fo).invert()),
    };
    // hand frame: f = wrist → middle knuckle, n = palm normal (thumb side of the finger plane), both hand-local
    const H = wp(ha), M = wp(get(SIDE[s] + 'Finger2')), I = wp(get(SIDE[s] + 'Finger1')), P = wp(get(SIDE[s] + 'Finger4')), T = wp(get(SIDE[s] + 'Finger0'));
    const d = M.clone().sub(H).normalize(), l = I.clone().sub(P).normalize();
    const n = new THREE.Vector3().crossVectors(d, l).normalize();
    const ts = T.clone().sub(H); ts.addScaledVector(d, -ts.dot(d)); ts.addScaledVector(l, -ts.dot(l));
    if (ts.dot(n) < 0) n.negate();
    const hq = wq(ha).invert();
    // curl axes per finger joint, in each joint's local frame; bind local quaternions
    const axisW = new THREE.Vector3().crossVectors(d, n).normalize();
    const fingers = FINGERS.map((chain, fi) => chain.map((suffix) => {
      const b = get(SIDE[s] + suffix);
      let ax = axisW, ax2 = null;
      if (fi === 0) {
        // thumb: curl across the palm, plus (base joint) swing toward the fingers' direction
        const td = (b.children[0] ? wp(b.children[0]) : wp(b).add(d)).sub(wp(b)).normalize();
        ax = new THREE.Vector3().crossVectors(td, n).normalize();
        ax2 = new THREE.Vector3().crossVectors(td, d).normalize().applyQuaternion(wq(b).invert());
      }
      return { name: b.name, bind: b.quaternion.clone(), axis: ax.clone().applyQuaternion(wq(b).invert()), axis2: ax2 };
    }));
    info.hands[s] = { f: d.applyQuaternion(hq), n: n.applyQuaternion(hq), fingers };
  }
  // precomputed finger pose quaternions (local), shared by every clone
  const pose = (s, angles) => info.hands[s].fingers.map((chain, fi) => chain.map((j, ji) => {
    const q = j.bind.clone();
    if (j.axis2 && ji === 0 && angles[fi][3]) q.multiply(new THREE.Quaternion().setFromAxisAngle(j.axis2, angles[fi][3]));
    return q.multiply(new THREE.Quaternion().setFromAxisAngle(j.axis, angles[fi][ji]));
  }));
  info.poses = { R: { grip: pose('R', GRIP_R), relax: pose('R', RELAX) }, L: { grip: pose('L', GRIP_L), cup: pose('L', CUP_L), relax: pose('L', RELAX) } };
  INFO.set(scene, info);
  return info;
}

// ------------------------------------------------------------------ weapon poses
// Gun pose per stance: grip position relative to the right shoulder joint in the aim frame (+X left,
// +Y up, +Z forward, pitched with the aim) and the gun rotation relative to the aim direction.
// Euler XYZ: x<0 tips the barrel up, y>0 swings it left (across the body), z rolls it.
const POSE = {
  ready: { p: [0.07, -0.075, 0.3], r: [0, 0.02, 0] },
  run: { p: [0.1, -0.16, 0.28], r: [0.3, 0.32, -0.2] },
  sprint: { p: [0.16, -0.24, 0.22], r: [0.45, 0.55, -0.35] },
  tac: { p: [-0.02, 0.1, 0.06], r: [-1.6, 0.1, 0.2] },
  slide: { p: [0.05, -0.08, 0.3], r: [0.05, 0.03, 0] },
  pistolReady: { p: [0.17, -0.03, 0.47], r: [0, 0.02, 0] },
  pistolRun: { p: [0.12, -0.22, 0.3], r: [0.6, 0.3, -0.2] },
};
for (const k in POSE) { const e = POSE[k].r; POSE[k].q = new THREE.Quaternion().setFromEuler(new THREE.Euler(e[0], e[1], e[2])); POSE[k].v = new THREE.Vector3().fromArray(POSE[k].p); }

// right hand relative to the gun (gun space: grip at origin, +Z barrel, +Y up, +X gun-left)
const R_F = new THREE.Vector3(0, -0.42, 0.9), R_N = new THREE.Vector3(1, 0, 0);
const R_POS = new THREE.Vector3(-0.034, 0.034, -0.062);   // wrist
// left hand on the handguard (palm up, fingers across to the right) / cupping a pistol grip
const L_F = new THREE.Vector3(-0.72, 0.05, 0.69), L_N = new THREE.Vector3(-0.25, 1, 0);
const LC_F = new THREE.Vector3(-0.15, -0.5, 0.85), LC_N = new THREE.Vector3(-1, 0.15, 0);

const POLE_R = new THREE.Vector3(-0.9, -1, -0.35), POLE_L = new THREE.Vector3(0.7, -1, -0.1);
const UP = new THREE.Vector3(0, 1, 0), RIGHT = new THREE.Vector3(1, 0, 0);

// Underside of the handguard at the support-hand point (gun space), measured once per weapon id.
const GUARD = new Map();
function guardBottom(model, id, z0) {
  const key = id || model.uuid;
  if (GUARD.has(key)) return GUARD.get(key);
  let y = Infinity;
  model.updateMatrixWorld(true);
  _m1.copy(model.matrixWorld).invert();
  model.traverse((o) => {
    if (!o.isMesh || !o.visible || !o.geometry.attributes.position) return;
    const pos = o.geometry.attributes.position;
    _m2.multiplyMatrices(_m1, o.matrixWorld);
    for (let i = 0; i < pos.count; i++) {
      _v1.fromBufferAttribute(pos, i).applyMatrix4(_m2);
      if (Math.abs(_v1.z - z0) < 0.03 && Math.abs(_v1.x) < 0.04 && _v1.y > -0.03 && _v1.y < y) y = _v1.y;
    }
  });
  if (!Number.isFinite(y)) y = 0.03;
  GUARD.set(key, y);
  return y;
}

export function createSoldierRig(template, clips, { flash = null } = {}) {
  const info = templateInfo(template);
  const model = SkeletonUtils.clone(template);
  const root = new THREE.Group();
  root.name = 'rocketbox-soldier';
  root.add(model);
  const meshes = [];
  model.traverse((o) => {
    if (!o.isMesh) return;
    o.castShadow = true; o.receiveShadow = true;
    // per-instance cull sphere that covers every pose (bind-pose bounds miss slides / deaths)
    if (o.isSkinnedMesh) o.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.85, 0), 1.6);
    meshes.push(o);
  });
  const bone = (n) => model.getObjectByName(n);
  const bn = {};
  for (const k in B) bn[k] = bone(B[k]);
  const arm = {};
  for (const s of ['R', 'L']) arm[s] = { up: bone(SIDE[s] + 'UpperArm'), fo: bone(SIDE[s] + 'Forearm'), ha: bone(SIDE[s] + 'Hand'), ...info.arms[s], hand: info.hands[s], save: [new THREE.Quaternion(), new THREE.Quaternion(), new THREE.Quaternion()] };
  const fingerBones = { R: info.hands.R.fingers.map((c) => c.map((j) => bone(j.name))), L: info.hands.L.fingers.map((c) => c.map((j) => bone(j.name))) };

  // ---- mixer + actions
  const mixer = new THREE.AnimationMixer(model);
  const byName = {};
  for (const c of clips) byName[c.name] = c;
  // crouch idle = first frames of the crouch walk (cached per clip set, shared by every instance)
  if (byName.crouch_walk && !byName.crouch_idle) {
    if (!EXTRA.has(clips)) EXTRA.set(clips, THREE.AnimationUtils.subclip(byName.crouch_walk, 'crouch_idle', 0, 2, 30));
    byName.crouch_idle = EXTRA.get(clips);
  }
  const actions = {};
  const once = new Set(['jump', 'death', 'slide']);
  for (const k in byName) {
    const a = mixer.clipAction(byName[k]);
    if (once.has(k)) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; }
    actions[k] = a;
  }
  const idleName = actions.rifle_idle ? 'rifle_idle' : 'idle';
  let cur = null, curName = '';
  function go(name, fade = FADE.def, restart = false) {
    const a = actions[name];
    if (!a || (name === curName && !restart)) return a;
    a.reset(); a.enabled = true; a.setEffectiveWeight(1); a.setEffectiveTimeScale(1);
    if (cur && cur !== a) a.crossFadeFrom(cur, fade, false); else a.fadeIn(fade);
    a.play();
    cur = a; curName = name;
    return a;
  }

  // ---- weapon: holder parented to the right hand bone
  const gunHolder = new THREE.Group(); gunHolder.name = 'gunHolder';
  arm.R.ha.add(gunHolder);
  // hand-in-gun (constant) → gun-in-hand = its inverse
  const handInGunQ = basisQuat(new THREE.Quaternion(), info.hands.R.f, info.hands.R.n, R_F, R_N);
  gunHolder.quaternion.copy(handInGunQ).invert();
  gunHolder.position.copy(R_POS).applyQuaternion(gunHolder.quaternion).negate();
  let gun = null, gunLen = 0.85, pistol = false;
  if (flash) { flash.visible = false; gunHolder.add(flash); }
  const leftQ = new THREE.Quaternion(), leftCupQ = new THREE.Quaternion();
  basisQuat(leftQ, info.hands.L.f, info.hands.L.n, L_F, L_N);
  basisQuat(leftCupQ, info.hands.L.f, info.hands.L.n, LC_F, LC_N);
  // left wrist targets in gun space: back from the contact point along the fingers, down from the palm
  const leftWrist = new THREE.Vector3(), leftCupWrist = new THREE.Vector3();
  const wristFrom = (out, contact, f, n) => out.copy(f).normalize().multiplyScalar(-0.075).addScaledVector(_v1.copy(n).normalize(), -0.032).add(contact);

  // ---- state
  let t = 0, speedS = 0, aim = 0, kick = 0, kickV = 0, fireCd = 0, wasFiring = false, flashT = 0;
  let deadT = -1, airT = 0, slideT = 0, wasSlide = false, wasAir = false;
  let legYaw = 0, back = 0;
  let readyK = 1, runK = 0, sprintK = 0, tacK = 0, slideK = 0, ikL = 1, ikR = 1, freeL = 0, crouchK = 0;
  const torsoQ = new THREE.Quaternion(), torsoP = new THREE.Vector3(), rootQ = new THREE.Quaternion(), aimQ = new THREE.Quaternion();
  const gunQ = new THREE.Quaternion(), gunP = new THREE.Vector3();
  const gripW = new THREE.Vector3(), wristW = new THREE.Vector3(), poleW = new THREE.Vector3();
  const gunWQ = new THREE.Quaternion(), handWQ = new THREE.Quaternion();
  const iS = new THREE.Vector3(), iDir = new THREE.Vector3(), iPerp = new THREE.Vector3(), iE = new THREE.Vector3(), iT = new THREE.Vector3();
  const iU = new THREE.Vector3(), iF = new THREE.Vector3(), iN = new THREE.Vector3(), iQ = new THREE.Quaternion();

  /** Rotate a bone about a world-space axis (its parent's world matrix must be current). */
  function rotWorld(b, axisW, ang) {
    if (Math.abs(ang) < 1e-5) return;
    b.parent.getWorldQuaternion(_q1);
    _v4.copy(axisW).applyQuaternion(_q1.invert());
    _q2.setFromAxisAngle(_v4, ang);
    b.quaternion.premultiply(_q2);
    b.updateMatrixWorld(true);
  }
  /** Set a bone's world rotation. */
  function setWorldQ(b, q) {
    b.parent.getWorldQuaternion(_q1);
    b.quaternion.copy(_q1.invert().multiply(q));
  }

  /** Analytic 2-bone IK with a clean hinge (no elbow twist); then the hand's world rotation.
   *  tgt = wrist target, poleW = elbow direction hint (world), hq = hand world rotation, w = blend vs the clip. */
  function solveArm(A, tgt, poleW, hq, w) {
    if (w < 0.001) return;
    A.save[0].copy(A.up.quaternion); A.save[1].copy(A.fo.quaternion); A.save[2].copy(A.ha.quaternion);
    const a = A.lenU, b = A.lenF;
    A.up.getWorldPosition(iS);
    iDir.subVectors(tgt, iS);
    const d = clamp(iDir.length(), Math.abs(a - b) + 0.02, (a + b) * 0.999);
    iDir.normalize();
    const cosA = clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1), sinA = Math.sqrt(1 - cosA * cosA);
    iPerp.copy(poleW).addScaledVector(iDir, -poleW.dot(iDir)).normalize();
    iE.copy(iS).addScaledVector(iDir, a * cosA).addScaledVector(iPerp, a * sinA);
    iT.copy(iS).addScaledVector(iDir, d);
    iU.subVectors(iE, iS).normalize();
    iF.subVectors(iT, iE).normalize();
    iN.crossVectors(iU, iF);
    if (iN.lengthSq() < 1e-8) iN.crossVectors(iU, iPerp);
    iN.normalize();
    basisQuat(iQ, A.dirU, A.hingeU, iU, iN);
    setWorldQ(A.up, iQ); A.up.updateMatrixWorld(false);
    basisQuat(iQ, A.dirF, A.hingeF, iF, iN);
    setWorldQ(A.fo, iQ); A.fo.updateMatrixWorld(false);
    if (hq) setWorldQ(A.ha, hq);
    if (w < 0.999) {
      A.up.quaternion.slerpQuaternions(A.save[0], A.up.quaternion, w);
      A.fo.quaternion.slerpQuaternions(A.save[1], A.fo.quaternion, w);
      A.ha.quaternion.slerpQuaternions(A.save[2], A.ha.quaternion, w);
    }
    A.up.updateMatrixWorld(true);
  }

  function poseFingers(s, a, b, k) {
    const bones = fingerBones[s];
    for (let f = 0; f < 5; f++) for (let j = 0; j < 3; j++) bones[f][j].quaternion.slerpQuaternions(a[f][j], b[f][j], k);
  }

  function addPose(out, key, k) {
    // weighted blend of stance poses into gunP / gunQ (k accumulates)
    const P = POSE[key];
    if (k <= 0) return;
    out.w += k;
    const f = k / out.w;
    gunP.lerp(P.v, f);
    gunQ.slerp(P.q, f);
  }
  const acc = { w: 0 };

  // death: the gun slips out of the hand after a moment, falls and lies on its side; back in the hand on respawn
  let dropped = false, dropVy = 0;
  const dropQ = new THREE.Quaternion();
  function dropGun(dt) {
    if (!gun) return;
    if (deadT < 0) {
      if (dropped) { gunHolder.add(gun); gun.position.set(0, 0, 0); gun.quaternion.identity(); dropped = false; }
      return;
    }
    if (!dropped && deadT > 0.35) { root.attach(gun); dropped = true; dropVy = 0.6; dropQ.setFromEuler(_e.set(0, gun.rotation.y, Math.PI / 2)); }
    if (!dropped) return;
    const floor = 0.035;
    if (gun.position.y > floor) {
      dropVy -= 9.8 * dt;
      gun.position.y = Math.max(floor, gun.position.y + dropVy * dt);
      gun.position.z += 0.25 * dt;
      gun.quaternion.slerp(dropQ, Math.min(1, dt * 5));
    } else gun.quaternion.slerp(dropQ, Math.min(1, dt * 12));
  }

  const rig = {
    root, model, mixer,
    setGun(model3d, id) {
      if (gun) gun.removeFromParent();
      gun = model3d; dropped = false;
      gunLen = model3d?.userData.length || 0.85;
      pistol = gunLen < 0.5;
      if (gun) { gun.traverse((o) => { if (o.isMesh) o.castShadow = true; }); gunHolder.add(gun); }
      if (flash) flash.position.set(0, 0.04, gunLen * 0.78);
      if (gun && !pistol) {
        const z0 = clamp(gunLen * 0.3, 0.12, 0.34);
        wristFrom(leftWrist, _v2.set(0.005, guardBottom(gun, id, z0), z0), L_F, L_N);
      }
      wristFrom(leftCupWrist, _v2.set(0.035, -0.06, -0.035), LC_F, LC_N);
    },
    fire() { kick = 1; kickV = 0; flashT = 0.05; },
    update(dt, s = {}) {
      t += dt;
      const alive = !s.dead;
      const moving = !!s.moving && alive;
      const speed = moving ? Math.max(0, s.speed || 0) : 0;
      speedS = damp(speedS, speed, 10, dt);
      aim = damp(aim, clamp(s.aimPitch || 0, -1.2, 1.2), 14, dt);
      // firing: kick on the rising edge, then ~10 Hz while held
      fireCd -= dt;
      if (s.firing && alive && (!wasFiring || fireCd <= 0)) { rig.fire(); fireCd = 0.1; }
      wasFiring = !!s.firing;
      kickV += (-kick * 320 - kickV * 26) * dt; kick += kickV * dt;
      flashT -= dt;
      if (flash) { flash.visible = flashT > 0; if (flash.visible) flash.material.rotation = Math.random() * 6.283; }

      // ---- state machine
      const slide = alive && !!s.slide, air = alive && !!s.air && !slide;
      if (slide && !wasSlide) slideT = 0;
      if (air && !wasAir) airT = 0;
      wasSlide = slide; wasAir = air;
      slideT += dt; airT += dt;
      let want, rate = 1;
      if (!alive) want = 'death';
      else if (slide) want = 'slide';
      else if (air) want = 'jump';
      else if (s.crouch) want = speedS > 0.35 ? 'crouch_walk' : 'crouch_idle';
      else if (speedS < 0.35) want = idleName;
      else if ((s.sprint || s.tacSprint) && speedS > 4) want = 'sprint';
      else want = speedS < (curName === 'run' ? 2.0 : 2.4) ? 'walk' : 'run';
      if (!actions[want]) want = idleName;
      const nat = NATURAL[want];
      // direction of travel relative to facing: legs turn toward it, backpedal plays the cycle in reverse
      let mv = Number.isFinite(s.moveYaw) && moving ? s.moveYaw : 0;
      let backK = 0;
      if (Math.abs(mv) > 1.95 && nat && want !== 'sprint') { backK = 1; mv = mv > 0 ? mv - Math.PI : mv + Math.PI; }
      back = damp(back, backK, 10, dt);
      legYaw = damp(legYaw, nat ? clamp(mv, -1.1, 1.1) : 0, 8, dt);
      if (nat) rate = clamp(speedS / nat, 0.5, MAX_RATE[want]) * (backK ? -1 : 1);
      const fade = want === 'death' ? FADE.fast : want === 'slide' || want === 'jump' ? FADE.fast : (curName === 'walk' && want === 'run') || (curName === 'run' && want === 'walk') ? FADE.slow : FADE.def;
      const restart = (want === 'slide' && slideT < dt * 1.5) || (want === 'jump' && airT < dt * 1.5);
      const prev = curName;
      go(want, fade, restart);
      if (want === 'death' && prev !== 'death') cur.time = DEATH_START;
      if (cur) {
        if (want === 'jump') cur.timeScale = airT < 0.45 ? 1.5 : 0.6;
        else if (want === 'slide') cur.timeScale = 1.6;
        else if (want === 'death') cur.timeScale = DEATH_RATE;
        else cur.timeScale = rate;
      }
      mixer.update(dt);
      // sync walk/run phase across the crossfade so feet stay in step
      root.updateMatrixWorld(true);

      // ---- stance weights
      const firing = !!s.firing;
      crouchK = damp(crouchK, s.crouch && alive ? 1 : 0, 10, dt);
      tacK = damp(tacK, alive && s.tacSprint && !slide && !firing ? 1 : 0, 9, dt);
      sprintK = damp(sprintK, alive && s.sprint && !s.tacSprint && !slide && !firing && speedS > 4 ? 1 : 0, 9, dt);
      slideK = damp(slideK, slide ? 1 : 0, slide ? 14 : 7, dt);
      runK = damp(runK, alive && !firing && !s.sprint && !slide && speedS > 3.2 && !s.crouch ? 1 : 0, 6, dt);
      readyK = Math.max(0, 1 - tacK - sprintK - slideK - runK);
      ikR = damp(ikR, alive ? 1 : 0, alive ? 10 : 4, dt);
      freeL = damp(freeL, (tacK > 0.5 || slide || !alive) ? 1 : 0, slide || !alive ? 14 : 8, dt);
      ikL = ikR * (1 - freeL);
      if (!alive) { deadT = deadT < 0 ? 0 : deadT + dt; } else deadT = -1;

      // ---- 1. legs toward the movement direction, torso counter-turned
      const yawL = legYaw * (1 - slideK);
      if (Math.abs(yawL) > 1e-3) {
        root.getWorldQuaternion(rootQ);
        _v5.copy(UP).applyQuaternion(rootQ);
        rotWorld(bn.pelvis, _v5, yawL);
        // (Biped: the thighs hang off Bip01_Spine, so the torso is counter-turned from Spine1 up)
        rotWorld(bn.spine1, _v5, -yawL * 0.6);
        rotWorld(bn.spine2, _v5, -yawL * 0.4);
      }
      // ---- 2. aim pitch over the spine + recoil
      root.getWorldQuaternion(rootQ);
      const latW = _v5.copy(RIGHT).applyQuaternion(rootQ);
      const alivek = ikR;
      const pitch = -aim * alivek;
      const k0 = kick * 0.04;
      // spine takes ~half the pitch (more when aiming down: the chest curls over the gun), neck + head the rest
      const sp = pitch * (pitch > 0 ? 0.6 : 0.4);
      rotWorld(bn.spine1, latW, sp * 0.5 + k0 + 0.25 * slideK);     // slide: sit up out of the clip's lean-back
      rotWorld(bn.spine2, latW, sp * 0.5 - k0 * 2 + 0.15 * slideK);
      rotWorld(bn.neck, latW, (pitch - sp) * 0.4);
      rotWorld(bn.head, latW, (pitch - sp) * 0.6 + k0);

      // ---- 3. weapon pose → right arm
      arm.R.up.getWorldPosition(torsoP);
      acc.w = 0; gunP.set(0, 0, 0); gunQ.identity();
      if (pistol) {
        addPose(acc, 'pistolReady', readyK + slideK);
        addPose(acc, 'pistolRun', runK + sprintK);
        addPose(acc, 'tac', tacK);
      } else {
        addPose(acc, 'ready', readyK); addPose(acc, 'run', runK); addPose(acc, 'sprint', sprintK);
        addPose(acc, 'tac', tacK); addPose(acc, 'slide', slideK);
      }
      gunP.z -= kick * 0.045;
      // position rides the (leaning, bobbing) shoulder; orientation follows the aim, not the chest
      aimQ.setFromAxisAngle(RIGHT, -aim * (1 - tacK) - kick * 0.06);
      torsoQ.copy(rootQ).multiply(aimQ);
      gripW.copy(gunP).applyQuaternion(torsoQ).add(torsoP);
      gunWQ.copy(torsoQ).multiply(gunQ);                          // gun world rotation
      handWQ.copy(gunWQ).multiply(handInGunQ);                    // hand world rotation
      wristW.copy(R_POS).applyQuaternion(gunWQ).add(gripW);       // wrist target
      poleW.copy(POLE_R).applyQuaternion(rootQ).normalize();
      solveArm(arm.R, wristW, poleW, handWQ, ikR);

      // ---- 4. left hand onto the gun (from the gun's actual pose, so it follows any IK clamp)
      if (gun && ikL > 0.001) {
        gunHolder.updateMatrixWorld(true);
        gunHolder.getWorldQuaternion(gunWQ);
        handWQ.copy(gunWQ).multiply(pistol ? leftCupQ : leftQ);
        wristW.copy(pistol ? leftCupWrist : leftWrist).applyMatrix4(gunHolder.matrixWorld);
        poleW.copy(POLE_L).applyQuaternion(rootQ).normalize();
        solveArm(arm.L, wristW, poleW, handWQ, ikL);
      }
      // ---- 5. fingers
      const P = info.poses;
      poseFingers('R', P.R.relax, P.R.grip, ikR);
      poseFingers('L', P.L.relax, pistol ? P.L.cup : P.L.grip, ikL);
      dropGun(dt);
    },
    dispose() {
      mixer.stopAllAction();
      mixer.uncacheRoot(model);
      for (const m of meshes) if (m.isSkinnedMesh) m.skeleton.dispose();
      root.removeFromParent();
    },
  };
  return rig;
}
