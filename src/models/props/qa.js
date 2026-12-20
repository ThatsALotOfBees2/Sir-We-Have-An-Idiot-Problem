// Props QA page (dev only, not part of the game build):
//   /src/models/props/qa.html?id=gate&o={"width":14,"isCore":true}&s={"hp01":0.4}&t=2&yaw=30&pitch=12&dist=10
//   id=soldiers  -> soldier pose line-up (idle, walk, run, aim up, crouch, fire, dead)
//   id=all       -> every prop in a line-up
//   game=1       -> darker game-like lighting without environment map, fog
//   hit=1        -> calls rig.hit() periodically, destroyAt=sec, rebuildAt=sec
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { PROP_FACTORIES } from '../props.js';

const P = new URLSearchParams(location.search);
const id = P.get('id') || 'gate';
const opts = JSON.parse(P.get('o') || '{}');
const st0 = JSON.parse(P.get('s') || '{}');
const simT = parseFloat(P.get('t') || '1');
const gameLook = P.get('game') === '1';

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(gameLook ? 0xc89870 : 0x2a3038);
if (gameLook) scene.fog = new THREE.Fog(0xd9a477, 60, 330);
else scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 2000);
const controls = new OrbitControls(camera, renderer.domElement);
scene.add(new THREE.HemisphereLight(0xffd9b0, 0x7a4a2a, gameLook ? 1.1 : 0.9));
const sun = new THREE.DirectionalLight(0xffe0b0, gameLook ? 3.2 : 2.6); sun.position.set(8, 12, 6); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -20, right: 20, top: 20, bottom: -20, far: 80 });
scene.add(sun);
const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 64), new THREE.MeshStandardMaterial({ color: gameLook ? 0xb07a48 : 0x3c424a, roughness: 0.95 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.55, 0.82));
composer.addPass(new OutputPass());

const updaters = [];
const holder = new THREE.Group(); scene.add(holder);
function add(pid, o, s, x = 0, z = 0) {
  const rig = PROP_FACTORIES[pid](o);
  rig.root.position.set(x, s.y || 0, z);
  if (s.ry) rig.root.rotation.y = s.ry;
  holder.add(rig.root);
  const st = { hp01: 1, destroyed: false, shieldOn: true, active: true, nearby: true, deployT: 1, aimYaw: 0.4, aimPitch: 0.1, firing: false, landed: true, t: 0, time: 0, armed: true, welding: true, open: true, ...s };
  if (o.weapon) rig.setWeapon?.(o.weapon);
  if (s.fire) setInterval(() => rig.fire?.(), 1000 / s.fire);
  let acc = 0;
  updaters.push((dt) => {
    st.t += dt; st.time += dt; acc += dt;
    if (s.deployRate) st.deployT = Math.min(1, st.t * s.deployRate);
    if (P.get('hit') === '1' && acc > 0.35) { acc = 0; rig.hit?.(rig.root.localToWorld(new THREE.Vector3((Math.random() - 0.5) * 6, 1 + Math.random() * 3, 0.5))); }
    if (s.destroyAt !== undefined && st.t >= s.destroyAt && !st._d) { st._d = 1; rig.destroy?.(); if ('destroyed' in s) st.destroyed = true; }
    if (s.hitPulse) st.hit = Math.sin(st.t * 6) > 0.7;
    rig.update?.(dt, st);
  });
  return rig;
}

let focus = new THREE.Vector3(0, 1, 0), radius = 4;
if (id === 'soldiers') {
  const poses = [
    { label: 'idle' }, { speed: 1.6, moving: true }, { speed: 6.5, moving: true }, { aimPitch: 0.7 }, { crouch: true }, { crouch: true, speed: 2, moving: true }, { firing: true }, { dead: true },
  ];
  poses.forEach((p, i) => add('soldier', { weapon: P.get('w') || 'ar_warden' }, { aimPitch: 0, speed: 0, moving: false, ...p, ...st0 }, (i - (poses.length - 1) / 2) * 1.3, 0));
  focus.set(0, 0.9, 0); radius = 6;
} else if (id === 'all') {
  const ids = Object.keys(PROP_FACTORIES).filter((k) => !['gate', 'spawn_gate', 'gunship', 'shield_dome'].includes(k));
  ids.forEach((k, i) => add(k, {}, { ...st0 }, (i - (ids.length - 1) / 2) * 2.6, 0));
  focus.set(0, 1, 0); radius = 16;
} else {
  add(id, opts, st0);
  const b = new THREE.Box3().setFromObject(holder); b.getCenter(focus); const sz = b.getSize(new THREE.Vector3()); radius = Math.max(sz.x, sz.y, sz.z);
}
const yaw = THREE.MathUtils.degToRad(parseFloat(P.get('yaw') || '30'));
const pitch = THREE.MathUtils.degToRad(parseFloat(P.get('pitch') || '12'));
const dist = parseFloat(P.get('dist') || '0') || radius * 1.4;
if (P.get('fy')) focus.y = parseFloat(P.get('fy'));
camera.position.set(focus.x + Math.sin(yaw) * Math.cos(pitch) * dist, focus.y + Math.sin(pitch) * dist, focus.z + Math.cos(yaw) * Math.cos(pitch) * dist);
controls.target.copy(focus); controls.update();
const step = 1 / 60;
for (let t = 0; t < simT; t += step) for (const u of updaters) u(step);
composer.render();
window.__VIEWER_READY__ = true;
document.getElementById('info').textContent = `props qa: ${id} ${JSON.stringify(opts)} ${JSON.stringify(st0)}`;
let last = performance.now();
renderer.setAnimationLoop(() => {
  const now = performance.now(); const dt = Math.min(0.05, (now - last) / 1000); last = now;
  if (P.get('freeze') !== '1') for (const u of updaters) u(dt);
  controls.update(); composer.render();
});
