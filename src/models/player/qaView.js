// Dev-only third-person soldier viewer (qa.html without ?bake). Drives the real PROP_FACTORIES.soldier rig.
//   qa.html?st=run&cam=q34&w=ar_warden&t=1.2&variant=b      one pose (state presets below, or s={json})
//   window.api.shot({st, cam, w, t, variant, s, accent, seq})              re-pose from Playwright (returns when rendered)
//   cam: front | q34 | side | back | ots (co-op spectate camera) | hand | handL | face
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { soldier } from '../props/soldier.js';

const STATES = {
  idle: {},
  walk: { speed: 1.6, moving: true },
  ads: { speed: 3.1, moving: true },
  run: { speed: 5.2, moving: true },
  strafe: { speed: 5.2, moving: true, moveYaw: 1.5708 },
  back: { speed: 3.5, moving: true, moveYaw: 3.1416 },
  sprint: { speed: 8, moving: true, sprint: true, moveState: 'sprint' },
  tac: { speed: 10, moving: true, sprint: true, tacSprint: true, moveState: 'tacsprint' },
  crouch: { crouch: true, moveState: 'crouch' },
  crouchwalk: { crouch: true, speed: 2.6, moving: true, moveState: 'crouch' },
  slide: { slide: true, speed: 9, moving: true, moveState: 'slide' },
  jump: { air: true, speed: 5, moving: true, moveState: 'air' },
  death: { dead: true, moveState: 'dead' },
  aimup: { aimPitch: 0.8 },
  aimdown: { aimPitch: -0.7 },
  fire: { firing: true },
};

export async function runViewer(P, info) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.setSize(innerWidth, innerHeight);
  renderer.toneMapping = THREE.AgXToneMapping; renderer.toneMappingExposure = 1.15;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.body.appendChild(renderer.domElement);
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(0xb9a58c);
  scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
  scene.environmentIntensity = 0.55;
  scene.fog = new THREE.Fog(0xb9a58c, 20, 80);
  scene.add(new THREE.HemisphereLight(0xdfe8ff, 0x8a6a4a, 0.7));
  const sun = new THREE.DirectionalLight(0xffe2b8, 3.0); sun.position.set(5, 9, 6); sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, far: 30 }); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  scene.add(sun);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(60, 60), new THREE.MeshStandardMaterial({ color: 0x9a7552, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
  const camera = new THREE.PerspectiveCamera(30, innerWidth / innerHeight, 0.02, 200);

  let rig = null;
  async function shot({ st = 'idle', cam = 'q34', w = 'ar_warden', t = 1.2, variant = 'a', s = {}, yaw = 0, nogun = false, accent, seq } = {}) {
    if (rig) { rig.dispose(); rig.root.removeFromParent(); }
    rig = soldier({ variant, accentIndex: accent });
    scene.add(rig.root);
    rig.root.rotation.y = yaw;
    rig.setWeapon(w);
    const real = await rig.ready;
    await new Promise((r) => setTimeout(r, 50));   // weapon module import
    const state = { aimPitch: 0, speed: 0, moving: false, ...(STATES[st] || {}), ...s };
    const step = 1 / 60;
    // seq: [[seconds, {state overrides}], ...] played after the base state (transitions: landing, hits, turns)
    let k = 0;
    for (; k < t; k += step) { state.time = k; rig.update(step, state); }
    for (const [dur, o] of seq || []) { Object.assign(state, o); for (let e = 0; e < dur; e += step, k += step) { state.time = k; if (o.yawRate) rig.root.rotation.y += o.yawRate * step; rig.update(step, state); } }
    rig.root.updateMatrixWorld(true);
    if (nogun) rig.root.getObjectByName('gunHolder')?.children.forEach((c) => { c.visible = false; });
    frame(cam, state);
    renderer.render(scene, camera);
    info.textContent = `${st} ${cam} ${w} t=${t} ${real ? 'rocketbox' : 'procedural'}`;
    return { real, calls: renderer.info.render.calls };
  }
  function frame(cam, state) {
    const r = rig.root;
    const B = (n) => r.getObjectByName(n);
    const box = new THREE.Box3().setFromObject(r, true);
    const c = box.getCenter(new THREE.Vector3());
    const look = new THREE.Vector3();
    camera.fov = 30;
    const ry = r.rotation.y;
    const place = (ang, dist, h, tgt) => { camera.position.set(tgt.x + Math.sin(ry + ang) * dist, h, tgt.z + Math.cos(ry + ang) * dist); camera.lookAt(tgt); };
    if (cam === 'front' || cam === 'q34' || cam === 'side' || cam === 'back' || cam === 'q34l') {
      const ang = { front: 0, q34: -Math.PI / 4, q34l: Math.PI / 4, side: -Math.PI / 2, back: Math.PI }[cam];
      look.set(c.x, 0.92, c.z);
      place(ang, 4.6, 1.15, look);
    } else if (cam === 'ots') {
      // Player._spectate: 3.4 m back from the head, a little right and up, looking along the ally's aim
      const head = new THREE.Vector3(0, 1.65, 0).applyMatrix4(r.matrixWorld);
      const yaw = ry - Math.PI, pitch = THREE.MathUtils.clamp(state.aimPitch || 0, -0.9, 0.9);
      const f = new THREE.Vector3(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
      const rr = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const d = f.clone().negate().addScaledVector(rr, 0.25); d.y += 0.18; d.normalize();
      camera.position.copy(head).addScaledVector(d, 3.4);
      camera.fov = 72;
      camera.rotation.set(0, 0, 0); camera.rotation.order = 'YXZ'; camera.rotation.set(pitch, yaw, 0);
    } else if (cam === 'hand' || cam === 'handL' || cam === 'handB') {
      const h = B(cam === 'handL' ? 'Bip01_L_Hand' : 'Bip01_R_Hand').getWorldPosition(new THREE.Vector3());
      camera.fov = 25;
      const off = cam === 'handB' ? new THREE.Vector3(-0.6, -0.1, 0.5) : cam === 'handL' ? new THREE.Vector3(0.5, 0.15, 0.55) : new THREE.Vector3(-0.55, 0.2, 0.45);
      off.applyAxisAngle(new THREE.Vector3(0, 1, 0), ry);
      camera.position.copy(h).add(off.multiplyScalar(1.2)); camera.lookAt(h);
    } else if (cam.startsWith('gun')) {
      // close-up in the gun's frame: gunR (from its right), gunL, gunD (from below), gunF (front-right-below)
      const gh = r.getObjectByName('gunHolder');
      const off = { gunR: [-1, 0.1, 0.05], gunL: [1, 0.1, 0.05], gunD: [-0.3, -1, 0.15], gunF: [-0.6, -0.35, 0.7], gunB: [-0.5, 0.3, -0.8] }[cam];
      const tgt = new THREE.Vector3(0, -0.01, cam === 'gunL' ? 0.12 : 0.08).applyMatrix4(gh.matrixWorld);
      const o = new THREE.Vector3().fromArray(off).normalize().multiplyScalar(0.75).transformDirection(gh.matrixWorld).multiplyScalar(0.75);
      camera.position.copy(tgt).add(o); camera.fov = 30;
      camera.up.set(0, 1, 0).transformDirection(gh.matrixWorld); camera.lookAt(tgt); camera.up.set(0, 1, 0);
    } else if (cam === 'face') {
      const hb = B('Bip01_Head') || B('head'); const h = hb.getWorldPosition(new THREE.Vector3()); h.y += hb.name === 'head' ? 0.15 : 0.02;
      camera.fov = 25; place(-0.5, 1.4, h.y + 0.1, h);
    }
    camera.aspect = innerWidth / innerHeight;
    camera.updateProjectionMatrix();
  }
  window.THREE = THREE; window.api = { shot, scene, renderer, get rig() { return rig; } };
  await shot({ st: P.get('st') || 'idle', cam: P.get('cam') || 'q34', w: P.get('w') || 'ar_warden', t: parseFloat(P.get('t') || '1.2'), variant: P.get('variant') || 'a', s: JSON.parse(P.get('s') || '{}') });
}
