// Robot QA page (dev only, not part of the build).
//   /src/models/qa/robots.html?id=brute&state=walk&t=1&yaw=30&pitch=10&dist=8&hb=1&ref=1&bloom=1
//   expansion modes: &mode=leap|burrow|burrowed|emerge|charge|deploy|deployed&modeT=0..1 (anim.mode / anim.modeT)
//   &atkAt=0.5 fires rig.attack() at t=0.5 s; state=attack also sets attackT; state=die plays the death to t
// hb=1 draws hitbox spheres (head red, core/rear yellow, shield cyan, body green, limb blue)
// ref=1 adds a 1.8 m human reference (eye 1.65) and a 1.3 m cover wall.
// Logs "QA coverage" = share of visible mesh vertices inside a hitbox sphere and the bbox vs def size.
import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { createRobot } from '../robots.js';
import { ENEMIES } from '../../data/enemies.js';

const P = new URLSearchParams(location.search);
const id = P.get('id') || 'scrapper';
const state = P.get('state') || 'idle';
const simT = parseFloat(P.get('t') || '1');
const def = ENEMIES[id];
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.enabled = true;
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x8a7c6c);
scene.fog = new THREE.Fog(0x8a7c6c, 80, 300);
if (P.get('env') === '1') scene.environment = new THREE.PMREMGenerator(renderer).fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.05, 2000);
scene.add(new THREE.HemisphereLight(0xffe6c8, 0x5a4030, 1.0));
const sun = new THREE.DirectionalLight(0xfff0d8, 3.0); sun.position.set(8, 14, 6); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, far: 80 });
scene.add(sun);
const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x9a7a58, roughness: 0.95 }));
ground.rotation.x = -Math.PI / 2; ground.receiveShadow = true; scene.add(ground);
{ const g = new THREE.GridHelper(40, 40, 0x6a5440, 0x7a6450); g.position.y = 0.003; scene.add(g); }

const rig = createRobot(id);
const hover = def.flying ? (parseFloat(P.get('hover') || '') || Math.min(def.hoverHeight, 4)) : 0;
rig.root.position.y = hover;
rig.root.rotation.y = THREE.MathUtils.degToRad(parseFloat(P.get('ry') || '0'));
rig.root.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } });
scene.add(rig.root);

if (P.get('ref') === '1') {
  const mat = new THREE.MeshStandardMaterial({ color: 0x3060c0, roughness: 0.6 });
  const man = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.36, 4, 12), mat);
  man.position.set(-(def.radius + 1.2), 0.9, 0); man.castShadow = true; scene.add(man);
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.06), new THREE.MeshBasicMaterial({ color: 0xffff00 }));
  eye.position.set(man.position.x, 1.65, 0.2); scene.add(eye);
  const wall = new THREE.Mesh(new THREE.BoxGeometry(1.2, 1.3, 0.3), new THREE.MeshStandardMaterial({ color: 0x777777 }));
  wall.position.set(def.radius + 1.4, 0.65, 0); wall.castShadow = true; scene.add(wall);
}

const mode = P.get('mode') || '';
const modeT = parseFloat(P.get('modeT') || '0.5');
const anim = { mode, modeT, state, speed: state === 'walk' ? def.speed : state === 'run' ? def.speed * 1.6 : 0, moving: state === 'walk' || state === 'run', attackT: 0, aimYaw: parseFloat(P.get('aimYaw') || '0'), aimPitch: parseFloat(P.get('aimPitch') || '0'), hitFlash: 0, cloak: parseFloat(P.get('cloak') || '0'), time: 0, stunned: state === 'stunned' };
if (anim.state === 'run') anim.state = 'walk';
if (state === 'attack') rig.attack?.();
if (state === 'die') rig.die?.(new THREE.Vector3(0, 0, -1));
if (P.get('shield')) rig.setShield?.(parseFloat(P.get('shield')));
const step = 1 / 60;
const atkAt = parseFloat(P.get('atkAt') || '-1');
for (let t = 0; t < simT; t += step) {
  anim.time += step;
  if (state === 'windup') anim.attackT = Math.min(1, anim.time / (def.attack.windup || 1));
  if (state === 'attack') anim.attackT = Math.min(1, anim.time / 0.6);
  if (atkAt >= 0 && Math.abs(t - atkAt) < step / 2) rig.attack?.();
  rig.update(step, anim);
}
scene.updateMatrixWorld(true);

// hitboxes + coverage
const colors = { head: 0xff3030, core: 0xffd000, rear: 0xffd000, shield: 0x30e0ff, body: 0x30ff60, limb: 0x3080ff };
const centres = rig.hitboxes.map((h) => ({ c: h.node.localToWorld(h.offset.clone()), r: h.radius, part: h.part }));
if (P.get('hb') === '1') {
  for (const h of centres) {
    const s = new THREE.Mesh(new THREE.SphereGeometry(h.r, 16, 10), new THREE.MeshBasicMaterial({ color: colors[h.part] || 0xffffff, wireframe: true, transparent: true, opacity: 0.55, depthTest: false }));
    s.position.copy(h.c); s.renderOrder = 10; scene.add(s);
  }
}
let tot = 0, ins = 0; const v = new THREE.Vector3(); const box = new THREE.Box3();
rig.root.traverse((m) => {
  if (!m.isMesh || !m.visible || m.isInstancedMesh) return;
  let vis = true; m.traverseAncestors((a) => { if (!a.visible) vis = false; }); if (!vis) return;
  if (m.material && (m.material.opacity === 0 || m.material.visible === false)) return;
  const pos = m.geometry.attributes.position; if (!pos) return;
  const stride = Math.max(1, Math.floor(pos.count / 400));
  for (let i = 0; i < pos.count; i += stride) {
    v.fromBufferAttribute(pos, i); m.localToWorld(v); box.expandByPoint(v); tot++;
    for (const h of centres) if (v.distanceTo(h.c) <= h.r * 1.08) { ins++; break; }
  }
});
const size = box.getSize(new THREE.Vector3());
let draws = 0, tris = 0; rig.root.traverse((m) => { if (m.isMesh && m.visible) { draws++; tris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3 * (m.count || 1); } });
const msg = `QA ${id} coverage=${(ins / Math.max(1, tot) * 100).toFixed(0)}% bbox=${size.x.toFixed(2)}x${size.y.toFixed(2)}x${size.z.toFixed(2)} minY=${(box.min.y - hover).toFixed(2)} def h=${def.height} r=${def.radius} rig h=${rig.height} r=${rig.radius} hb=${centres.length} draws=${draws} tris=${Math.round(tris)}`;
console.log(msg);
document.getElementById('info').textContent = msg;

const focus = new THREE.Vector3(0, hover + def.height * 0.5, 0);
const yaw = THREE.MathUtils.degToRad(parseFloat(P.get('yaw') || '30'));
const pitch = THREE.MathUtils.degToRad(parseFloat(P.get('pitch') || '10'));
const dist = parseFloat(P.get('dist') || '0') || Math.max(def.height, def.radius * 2) * 2.2 + 1.5;
camera.position.set(focus.x + Math.sin(yaw) * Math.cos(pitch) * dist, focus.y + Math.sin(pitch) * dist, focus.z + Math.cos(yaw) * Math.cos(pitch) * dist);
camera.lookAt(focus);
const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
if (P.get('bloom') !== '0') composer.addPass(new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.6, 0.4, 0.82));
composer.addPass(new OutputPass());
composer.render();
window.__VIEWER_READY__ = true;
