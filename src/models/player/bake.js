// Dev-only: retarget the Mesh2Motion (CC0) rifle clips and the Rocketbox walk onto the
// Rocketbox biped and print compact JSON for public/models/player/anims.json.
// Used by qa.html?bake=1 with the source GLBs copied to /__bake/ (not shipped).
import * as THREE from 'three';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

const NAMES = {
  Bip01_Pelvis: 'pelvis', Bip01_Spine: 'spine_01', Bip01_Spine1: 'spine_02', Bip01_Spine2: 'spine_03', Bip01_Neck: 'neck_01', Bip01_Head: 'head',
  Bip01_L_Clavicle: 'clavicle_l', Bip01_L_UpperArm: 'upperarm_l', Bip01_L_Forearm: 'lowerarm_l', Bip01_L_Hand: 'hand_l',
  Bip01_R_Clavicle: 'clavicle_r', Bip01_R_UpperArm: 'upperarm_r', Bip01_R_Forearm: 'lowerarm_r', Bip01_R_Hand: 'hand_r',
  Bip01_L_Thigh: 'thigh_l', Bip01_L_Calf: 'calf_l', Bip01_L_Foot: 'foot_l', Bip01_L_Toe0: 'ball_l',
  Bip01_R_Thigh: 'thigh_r', Bip01_R_Calf: 'calf_r', Bip01_R_Foot: 'foot_r', Bip01_R_Toe0: 'ball_r',
};
const CHILD = { Bip01_L_Hand: null, Bip01_R_Hand: null, Bip01_Spine2: 'Bip01_Neck', Bip01_Neck: 'Bip01_Head' };
const FPS = 30;

function retarget(model, src, clip) {
  let tgt; model.traverse((o) => { if (o.isSkinnedMesh && !tgt) tgt = o; });
  let srcSkinned; src.scene.traverse((o) => { if (o.isSkinnedMesh && !srcSkinned) srcSkinned = o; });
  if (!srcSkinned) { const bs = []; src.scene.traverse((o) => { if (o.isBone) bs.push(o); }); srcSkinned = src.scene; srcSkinned.skeleton = new THREE.Skeleton(bs); }
  const sb = (n) => srcSkinned.skeleton.bones.find((b) => b.name === n);
  srcSkinned.skeleton.pose(); src.scene.updateMatrixWorld(true);
  tgt.skeleton.pose(); model.updateMatrixWorld(true);
  const localOffsets = {};
  const wq = (o) => o.getWorldQuaternion(new THREE.Quaternion());
  const wp = (o) => o.getWorldPosition(new THREE.Vector3());
  for (const tb of tgt.skeleton.bones) {
    const sn = NAMES[tb.name]; if (!sn) continue; const s = sb(sn); if (!s) continue;
    const swing = new THREE.Quaternion();
    const pref = CHILD[tb.name];
    const tc = pref === null ? null : pref ? model.getObjectByName(pref) : tb.children.find((c) => c.isBone && NAMES[c.name] && sb(NAMES[c.name]) && !/Thigh|Clavicle/.test(c.name));
    if (tc) {
      const sc = sb(NAMES[tc.name]);
      swing.setFromUnitVectors(wp(tc).sub(wp(tb)).normalize(), wp(sc).sub(wp(s)).normalize());
    }
    localOffsets[tb.name] = new THREE.Matrix4().makeRotationFromQuaternion(wq(s).invert().multiply(swing).multiply(wq(tb)));
  }
  const out = SkeletonUtils.retargetClip(tgt, srcSkinned, clip, { names: NAMES, hip: 'pelvis', localOffsets, preserveBonePositions: true, useFirstFramePosition: false, hipInfluence: new THREE.Vector3(0, 1, 0), fps: FPS });
  out.tracks.forEach((t) => { t.name = t.name.replace(/^\.bones\[([^\]]+)\]/, '$1'); });
  return out;
}

/** Resample any clip at FPS into the compact format. Root motion (pelvis X/Z) removed. */
function compact(model, clip, name, { keepBones, dy = 0 } = {}) {
  const mixer = new THREE.AnimationMixer(model);
  const act = mixer.clipAction(clip); act.setLoop(THREE.LoopOnce, 1); act.clampWhenFinished = true; act.play();
  const frames = Math.max(2, Math.round(clip.duration * FPS) + 1);
  const bones = [];
  for (const t of clip.tracks) {
    const [node, prop] = t.name.split('.');
    if (!/^Bip01_/.test(node) || /Finger|Eye|Cheek|Brow|Lip|Mouth|Jaw|Nose|Tongue|Caninus|Masseter|Eyebrow/.test(node)) continue;
    if (keepBones && !keepBones.test(node)) continue;
    if (prop === 'position' && node !== 'Bip01_Pelvis') continue;
    bones.push([model.getObjectByName(node), prop === 'quaternion' ? 'q' : 'p', node]);
  }
  const rest = new Map(); model.traverse((o) => { if (o.isBone) rest.set(o, { p: o.position.clone(), q: o.quaternion.clone() }); });
  const data = bones.map(() => []);
  let x0 = null;
  for (let f = 0; f < frames; f++) {
    mixer.setTime(Math.min(clip.duration - 1e-4, f / FPS));   // (t = duration would wrap to frame 0)
    bones.forEach(([b, k], i) => {
      if (k === 'q') data[i].push(Math.round(b.quaternion.x * 1e4), Math.round(b.quaternion.y * 1e4), Math.round(b.quaternion.z * 1e4), Math.round(b.quaternion.w * 1e4));
      else {
        const r = rest.get(b).p;
        if (!x0) x0 = b.position.clone();
        data[i].push(Math.round(r.x * 1e3), Math.round((b.position.y + dy) * 1e3), Math.round(r.z * 1e3));
      }
    });
  }
  act.stop(); mixer.uncacheRoot(model);
  rest.forEach((v, b) => { b.position.copy(v.p); b.quaternion.copy(v.q); });
  return { name, frames, tracks: bones.map(([, k, n], i) => [n, k, data[i]]) };
}

export async function bake(loader, modelUrl) {
  const g = await loader.loadAsync(modelUrl);
  const model = g.scene;
  const m2m = [['rifle-idle', 'Rifle_Idle', 'rifle_idle'], ['rifle-run', 'Rifle_Run', 'run'], ['sprint', 'Sprint', 'sprint'], ['slide', 'Slide', 'slide'],
    ['crouch-walk', 'Crouch_Walk', 'crouch_walk'], ['jump-start', 'Jump_Start', 'jump'], ['death-a', 'Death_A', 'death']];
  const clips = [];
  for (const [file, src, name] of m2m) {
    const s = await loader.loadAsync(`/__bake/${file}.glb`);
    const c = retarget(model, s, s.animations.find((a) => a.name === src));
    clips.push(compact(model, c, name, { dy: -0.034 }));   // Mesh2Motion hips sit ~3.4 cm higher: plant the feet
  }
  const rb = await loader.loadAsync('/__bake/rocketbox-anims-male.glb');
  for (const [src, name] of [['walk', 'walk']]) {
    const c = rb.animations.find((a) => a.name === src);
    clips.push(compact(model, c, name));
  }
  return { fps: FPS, source: 'Mesh2Motion (CC0) rifle clips retargeted + Microsoft Rocketbox (MIT) walk', clips };
}
