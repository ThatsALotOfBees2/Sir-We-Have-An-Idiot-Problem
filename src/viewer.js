// Standalone model viewer for visual QA (viewer.html). Not shipped in the game.
//   viewer.html?kind=robot&id=tank&state=walk&t=1.2&yaw=35&pitch=12&dist=8
//   viewer.html?kind=robots                 (line-up of every robot; &ids=a,b,c for a subset)
//   viewer.html?kind=robot&id=citadel&phase=2&move=ring&stage=tele&mt=0.6   (boss phase / move pose)
//   viewer.html?kind=weapon&id=ar_warden    (world model)
//   viewer.html?kind=viewmodel&id=sg_breaker&state=reload&t=0.6
//   viewer.html?kind=prop&id=gate           (see PROP_FACTORIES in models/props.js)
//   viewer.html?kind=map&id=rust_canyon&cp=2  (fly-cam at a chokepoint)
// Params: t = seconds to simulate before window.__VIEWER_READY__ = true,
//         spin=1 turntable, bg=hex, ground=0 hides the floor.
//         quality=low|medium|high|ultra renders through the game's post pipeline
//         (src/render/pipeline.js: AO, bloom, AgX + grade, SMAA) instead of a plain render.
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

const P = new URLSearchParams(location.search);
const kind = P.get('kind') || 'robot';
const id = P.get('id') || '';
const state = P.get('state') || 'idle';
const simT = parseFloat(P.get('t') || '0.5');
const info = document.getElementById('info');

const usePipeline = P.has('quality');
const renderer = new THREE.WebGLRenderer({ antialias: !usePipeline, preserveDrawingBuffer: true });
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(P.get('bg') ? parseInt(P.get('bg'), 16) : 0x2a3038);
const pmrem = new THREE.PMREMGenerator(renderer);
scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
const camera = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.01, 2000);
const controls = new OrbitControls(camera, renderer.domElement);

const hemi = new THREE.HemisphereLight(0xdfe8ff, 0x3a3028, 0.9); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xfff1dd, 2.6); sun.position.set(6, 10, 5); sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048); Object.assign(sun.shadow.camera, { left: -15, right: 15, top: 15, bottom: -15, far: 60 });
scene.add(sun);
const rim = new THREE.DirectionalLight(0x88aaff, 1.2); rim.position.set(-6, 4, -8); scene.add(rim);
if (P.get('ground') !== '0' && kind !== 'map' && kind !== 'viewmodel') {
  const g = new THREE.Mesh(new THREE.CircleGeometry(30, 64), new THREE.MeshStandardMaterial({ color: 0x3c424a, roughness: 0.9 }));
  g.rotation.x = -Math.PI / 2; g.receiveShadow = true; scene.add(g);
  const grid = new THREE.GridHelper(30, 30, 0x55606a, 0x444c55); grid.position.y = 0.002; scene.add(grid);
}

const updaters = [];
let focus = new THREE.Vector3(0, 1, 0), radius = 4, fixedCam = false;

function frameObject(obj, pad = 1.3) {
  const box = new THREE.Box3().setFromObject(obj);
  const size = box.getSize(new THREE.Vector3());
  box.getCenter(focus);
  radius = Math.max(size.x, size.y, size.z) * pad;
}

function shadows(o) { o.traverse((m) => { if (m.isMesh) { m.castShadow = true; m.receiveShadow = true; } }); }

async function setup() {
  if (kind === 'robot' || kind === 'robots') {
    const { createRobot } = await import('./models/robots.js');
    const { ENEMY_IDS } = await import('./data/enemies.js');
    const { ENEMIES } = await import('./data/enemies.js');
    // kind=robots&ids=a,b,c lines up a subset (e.g. one family); flyers hover at min(hoverHeight, 2.5)
    const ids = kind === 'robots' ? (P.get('ids') ? P.get('ids').split(',') : ENEMY_IDS) : [id || 'scrapper'];
    let x = 0;
    const group = new THREE.Group();
    for (const rid of ids) {
      const rig = createRobot(rid);
      const w = Math.max(1.5, (rig.radius || 1) * 2.4);
      x += w / 2;
      rig.root.position.x = kind === 'robots' ? x : 0;
      if (ENEMIES[rid]?.flying) rig.root.position.y = Math.min(ENEMIES[rid].hoverHeight || 2, 2.5);
      x += w / 2 + 0.6;
      shadows(rig.root);
      group.add(rig.root);
      const anim = { mode: P.get('mode') || '', modeT: parseFloat(P.get('modeT') || '0.5'), state, speed: state === 'walk' ? 3 : state === 'run' ? 7 : 0, moving: state === 'walk' || state === 'run', attackT: 0, aimYaw: 0, aimPitch: 0, hitFlash: 0, cloak: 0, time: 0, stunned: state === 'stunned',
        // bosses (data/bosses.js kit): &phase=N &move=ring|beam|... &stage=tele|act &mt=0..1 (moveT) &weak=1 &shield=1
        phase: +(P.get('phase') || 0), move: P.get('move') || '', moveStage: P.get('stage') || (P.get('move') ? 'act' : ''), moveT: parseFloat(P.get('mt') || '0.5'), weakOpen: P.get('weak') === '1', shielded: P.get('shield') === '1' };
      if (anim.phase) rig.setPhase?.(anim.phase);
      if (state === 'attack') rig.attack?.();
      if (state === 'die') rig.die?.(new THREE.Vector3(0, 0, -1));
      updaters.push((dt) => { anim.time += dt; if (state === 'attack') anim.attackT = (anim.time % 1.2) / 1.2; rig.update(dt, anim); });
    }
    if (kind === 'robots') group.position.x = -x / 2;
    scene.add(group);
    frameObject(group, kind === 'robots' ? 0.75 : 1.4);
    info.textContent = `${kind} ${ids.join(', ')}  state=${state}`;
  } else if (kind === 'weapon' || kind === 'weapons') {
    const { createWorldWeaponModel } = await import('./models/weapons.js');
    const { WEAPONS } = await import('./data/weapons.js');
    const ids = kind === 'weapons' ? Object.keys(WEAPONS) : [id || 'ar_warden'];
    const group = new THREE.Group();
    ids.forEach((wid, i) => {
      const m = createWorldWeaponModel(wid);
      shadows(m);
      if (kind === 'weapons') { m.position.set((i % 4) * 1.4 - 2.1, 0.6 + Math.floor(i / 4) * 0.55, 0); m.rotation.y = Math.PI / 2; }
      else { m.position.y = 1; m.rotation.y = Math.PI / 2; }
      group.add(m);
    });
    scene.add(group);
    frameObject(group, kind === 'weapons' ? 0.9 : 1.6);
    info.textContent = `${kind} ${ids.join(', ')}`;
  } else if (kind === 'viewmodel') {
    const { createViewmodel } = await import('./models/weapons.js');
    scene.background = new THREE.Color(0x56606a);
    camera.fov = 62; camera.position.set(0, 0, 0); camera.rotation.set(0, 0, 0);
    scene.add(camera);
    const rig = createViewmodel(id || 'ar_warden');
    camera.add(rig.root);
    const st = { ads: state === 'ads' ? 1 : 0, moveSpeed01: state === 'walk' ? 0.6 : 0, sprint: state === 'sprint', grounded: true, lookDelta: { x: 0, y: 0 }, reloading: state === 'reload', reloadT: 0, firing: false, equipT: 1, time: 0, charge: 0 };
    if (state === 'reload') rig.startReload?.(2.0);
    if (state === 'equip') { st.equipT = 0; rig.equip?.(); }
    updaters.push((dt) => {
      st.time += dt;
      if (state === 'reload') st.reloadT = Math.min(1, st.time / 2.0);
      if (state === 'fire' && Math.floor(st.time * 8) !== Math.floor((st.time - dt) * 8)) rig.fire?.();
      if (state === 'equip') st.equipT = Math.min(1, st.time / 0.4);
      rig.update(dt, st);
    });
    controls.enabled = false;
    info.textContent = `viewmodel ${id} state=${state}`;
    return;
  } else if (kind === 'prop') {
    const { PROP_FACTORIES } = await import('./models/props.js');
    const f = PROP_FACTORIES[id];
    if (!f) { info.textContent = `unknown prop ${id}. available: ${Object.keys(PROP_FACTORIES).join(', ')}`; return; }
    const rig = f({});
    const root = rig.root || rig;
    if (P.get('tier')) rig.setTier?.(parseInt(P.get('tier'), 10), false);
    shadows(root);
    scene.add(root);
    const st = { hp01: parseFloat(P.get('hp') || '1'), destroyed: state === 'destroyed', active: true, nearby: true, deployT: 1, aimYaw: 0.4, aimPitch: 0.05, firing: state === 'fire', landed: true, t: 0, time: 0 };
    updaters.push((dt) => { st.t += dt; st.time += dt; rig.update?.(dt, st); });
    frameObject(root, 1.5);
    info.textContent = `prop ${id}`;
  } else if (kind === 'towers') {
    // line-up of every tower model at one tier: viewer.html?kind=towers&tier=5[&ids=a,b]
    const { PROP_FACTORIES } = await import('./models/props.js');
    const ids = P.get('ids') ? P.get('ids').split(',').map((s) => (PROP_FACTORIES[s] ? s : 'tower_' + s)) : Object.keys(PROP_FACTORIES).filter((k) => k.startsWith('tower_'));
    const tier = parseInt(P.get('tier') || '1', 10);
    const cols = Math.ceil(Math.sqrt(ids.length * 1.6));
    const all = new THREE.Group();
    ids.forEach((id, i) => {
      const rig = PROP_FACTORIES[id]?.({});
      if (!rig) return;
      rig.setTier?.(tier, false);
      const root = rig.root; shadows(root);
      root.position.set((i % cols - (cols - 1) / 2) * 3.4, 0, Math.floor(i / cols) * 3.6);
      all.add(root);
      const st = { hp01: 1, deployT: 1, aimYaw: 0.5, aimPitch: 0.1, firing: state === 'fire', time: 0, t: 0 };
      updaters.push((dt) => { st.time += dt; st.t += dt; rig.update?.(dt, st); });
    });
    scene.add(all);
    frameObject(all, 1.0);
    info.textContent = `towers tier ${tier}: ${ids.length}`;
  } else if (kind === 'map') {
    const { buildWorld } = await import('./world/MapBuilder.js');
    const { MAPS } = await import('./data/maps.js');
    const map = MAPS[id || 'rust_canyon'];
    scene.remove(hemi, sun, rim);
    const world = await buildWorld(map, scene, { renderer, quality: { shadows: true, shadowSize: 2048 }, camera });
    const cpIndex = parseInt(P.get('cp') || '0', 10);
    const cp = world.chokepoints[cpIndex];
    const eye = P.get('eye') === '1';
    if (cp && eye) {
      camera.position.copy(cp.playerSpawn).add(new THREE.Vector3(0, 1.7, 0));
      const look = cp.position.clone().addScaledVector(cp.forward, -30).setY(1.5);
      camera.lookAt(look); fixedCam = true; controls.enabled = false;
    } else if (cp) {
      focus.copy(cp.position); radius = 40;
    }
    updaters.push((dt) => world.update?.(dt, camera));
    info.textContent = `map ${map.id} cp=${cpIndex}`;
  }
}

await setup();

const yaw = THREE.MathUtils.degToRad(parseFloat(P.get('yaw') || '30'));
const pitch = THREE.MathUtils.degToRad(parseFloat(P.get('pitch') || '12'));
const dist = parseFloat(P.get('dist') || '0') || radius * 1.6;
if (kind !== 'viewmodel' && !fixedCam) {
  camera.position.set(focus.x + Math.sin(yaw) * Math.cos(pitch) * dist, focus.y + Math.sin(pitch) * dist, focus.z + Math.cos(yaw) * Math.cos(pitch) * dist);
  controls.target.copy(focus);
  controls.update();
}

// pre-simulate t seconds in fixed steps so screenshots are deterministic
const step = 1 / 60;
for (let t = 0; t < simT; t += step) for (const u of updaters) u(step);
let pipeline = null;
if (usePipeline) {
  const { RenderPipeline } = await import('./render/pipeline.js');
  const { resolveQuality } = await import('./render/quality.js');
  const q = resolveQuality(P.get('quality'), renderer, {});
  q.dynRes = false;
  pipeline = new RenderPipeline({ renderer, scene, camera, quality: q });
  pipeline.setSize(innerWidth, innerHeight);
  window.__RENDER__ = pipeline;
}
const draw = () => (pipeline ? pipeline.render() : renderer.render(scene, camera));
draw();
window.__VIEWER_READY__ = true;

const clock = new THREE.Clock();
const spin = P.get('spin') === '1';
renderer.setAnimationLoop(() => {
  const dt = Math.min(clock.getDelta(), 0.05);
  if (P.get('freeze') !== '1') for (const u of updaters) u(dt);
  if (spin && kind !== 'viewmodel') { const a = clock.elapsedTime * 0.4; camera.position.set(focus.x + Math.sin(a) * dist, focus.y + dist * 0.3, focus.z + Math.cos(a) * dist); camera.lookAt(focus); }
  else if (kind !== 'viewmodel' && !fixedCam) controls.update();
  draw();
});
addEventListener('resize', () => { if (pipeline) pipeline.setSize(innerWidth, innerHeight); else renderer.setSize(innerWidth, innerHeight); camera.aspect = innerWidth / innerHeight; camera.updateProjectionMatrix(); });
