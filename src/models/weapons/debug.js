// Dev-only QA page for weapon models (not part of the game build).
//  /src/models/weapons/debug.html?mode=vm&id=ar_warden&state=idle&t=0.5   -> 4 views: player view + side/top/front of the rig
//  /src/models/weapons/debug.html?mode=world&ids=a,b,c&view=side|persp    -> world models grid
import * as THREE from 'three';
import { createViewmodel, createWorldWeaponModel } from '../weapons.js';
import { WEAPONS } from '../../data/weapons.js';
import { loadArms } from '../player/assets.js';

await loadArms();   // skinned first-person arms (null unless ?models=real)

const P = new URLSearchParams(location.search);
const mode = P.get('mode') || 'vm';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.setSize(innerWidth, innerHeight);
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.setScissorTest(true);
document.body.appendChild(renderer.domElement);
const scene = new THREE.Scene();
scene.add(new THREE.HemisphereLight(0xffffff, 0x404040, 1.2));
const key = new THREE.DirectionalLight(0xffffff, 2.2); key.position.set(0.6, 1, 0.4); scene.add(key);
const rim = new THREE.DirectionalLight(0x9ab8ff, 0.9); rim.position.set(-1, 0.2, -0.6); scene.add(rim);
const info = document.getElementById('info');
const W = innerWidth, H = innerHeight;
const views = [];
if (mode === 'vm') {
  const id = P.get('id') || 'ar_warden', state = P.get('state') || 'idle', simT = parseFloat(P.get('t') || '0.5');
  const cam = new THREE.PerspectiveCamera(parseFloat(P.get('fov') || (state === 'ads' ? '52' : '62')), (W / 2) / (H / 2), 0.01, 10);
  scene.add(cam);
  const rig = createViewmodel(id);
  cam.add(rig.root);
  // states: idle walk ads sprint tac slide lower inspect reload equip holster fire air crouch
  const st = {
    ads: state === 'ads' || P.get('ads') === '1' ? 1 : 0, moveSpeed01: 0, speed: 0, sprint: state === 'sprint' || state === 'tac', tacSprint: state === 'tac',
    slide: state === 'slide' ? 1 : 0, crouch: state === 'crouch' || state === 'slide' ? 1 : 0, grounded: state !== 'air', jumping: false,
    lookYawRate: parseFloat(P.get('yaw') || '0'), lookPitchRate: parseFloat(P.get('pitch') || '0'), strafe: parseFloat(P.get('strafe') || '0'),
    wallDist: state === 'lower' ? 0.2 : 99, inspect: state === 'inspect', reloading: state === 'reload', reloadKind: P.get('kind') || 'empty',
    firing: false, holster: state === 'holster' ? parseFloat(P.get('h') || '0.6') : 0, time: 0, charge: parseFloat(P.get('charge') || '0'), heat: parseFloat(P.get('heat') || '0'),
    ammo: parseInt(P.get('ammo') || (P.get('kind') === 'tactical' ? '10' : '0')), magSize: 30, bobPhase: parseFloat(P.get('phase') || '0'),
  };
  if (state === 'walk') { st.speed = 5; st.moveSpeed01 = 0.6; }
  if (state === 'sprint') { st.speed = 8.4; st.moveSpeed01 = 1; }
  if (state === 'tac') { st.speed = 10; st.moveSpeed01 = 1; }
  if (state === 'slide') { st.speed = 9; }
  if (state === 'reload') rig.startReload(parseFloat(P.get('dur') || '2'), st.reloadKind);
  if (state === 'equip') rig.equip();
  const step = 1 / 60;
  let fired = false;
  for (let t = 0; t < simT; t += step) {
    st.time += step;
    if (state === 'fire' && (P.get('auto') === '1' ? Math.floor(st.time * 8) !== Math.floor((st.time - step) * 8) : !fired && st.time > simT - parseFloat(P.get('ft') || '0.03'))) { rig.fire(); fired = true; }
    rig.update(step, st);
  }
  window.__RIG__ = rig;
  const big = P.get('big') === '1' || !!P.get('look');
  if (P.get('look')) {
    // close-up from the eye toward a hand ('L' / 'R') or the grip anchor
    rig.root.updateMatrixWorld(true);
    const tgt = new THREE.Vector3();
    (P.get('look') === 'L' ? rig.handL.hand : P.get('look') === 'R' ? rig.handR.hand : rig.gun).getWorldPosition(tgt);
    const c2 = new THREE.PerspectiveCamera(parseFloat(P.get('zfov') || '24'), W / H, 0.01, 10);
    c2.position.set(...(P.get('from') || '0,0,0').split(',').map(Number));
    if (P.get('rel')) {
      // 'from' in the hand's grip frame (axis +Y, fingers wrap toward +Z, right palm on -X)
      const h = P.get('look') === 'L' ? rig.handL.hand : rig.handR.hand;
      h.localToWorld(c2.position);
      c2.up.set(0, 1, 0).transformDirection(h.matrixWorld);
    }
    c2.lookAt(tgt);
    views.push({ cam: c2, vp: [0, 0, W, H] });
  } else
  views.push({ cam, vp: big ? [0, 0, W, H] : [0, H / 2, W / 2, H / 2] });
  if (!big) {
    const tgt = new THREE.Vector3(); rig.root.updateMatrixWorld(true); rig.gun.getWorldPosition(tgt); tgt.z -= 0.15;
    if (P.get('tgt')) (P.get('tgt') === 'L' ? rig.handL.hand : rig.handR.hand).getWorldPosition(tgt);
    const zoom = parseFloat(P.get('zoom') || '1');
    const mk = (off, vp) => { const c = new THREE.PerspectiveCamera(32 / zoom, 16 / 9, 0.01, 10); c.position.copy(tgt).add(new THREE.Vector3(...off)); c.lookAt(tgt); views.push({ cam: c, vp }); };
    mk([-0.9, 0.25, -0.05], [W / 2, H / 2, W / 2, H / 2]);   // from shooter's left
    mk([0.9, 0.1, 0.1], [0, 0, W / 2, H / 2]);            // from right
    mk([-0.35, -0.55, -0.7], [W / 2, 0, W / 2, H / 2]);  // from below/front-left
    const m = new THREE.Mesh(new THREE.ConeGeometry(0.03, 0.08, 8).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: 0xff00ff, wireframe: true })); scene.add(m);
  }
  if (P.get('cross') !== '0') { const d = document.createElement('div'); d.style.cssText = `position:fixed;left:${big ? W / 2 - 1 : W / 4 - 1}px;top:${big ? H / 2 - 1 : H / 4 - 1}px;width:3px;height:3px;background:#f0f`; document.body.appendChild(d); }
  info.textContent = `${id} ${state} t=${simT}`;
} else if (mode === 'hand') {
  const { createHand } = await import('./hands.js');
  const opts = JSON.parse(P.get('opts') || '{"a":0.015,"b":0.021,"top":0.026,"trigger":{"y":0.035,"z":0.036},"thumb":"side"}');
  const h = createHand(opts, parseInt(P.get('side') || '1'));
  scene.add(h);
  const cyl = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 0.14, 24), new THREE.MeshStandardMaterial({ color: 0x8090a0, transparent: true, opacity: 0.6 }));
  cyl.scale.set(opts.a, 1, opts.b); cyl.position.y = -0.02; scene.add(cyl);
  const ax = new THREE.AxesHelper(0.08); scene.add(ax);
  const mk = (pos, vp) => { const c = new THREE.PerspectiveCamera(30, 16 / 9, 0.01, 10); c.position.set(...pos); c.lookAt(0, -0.01, 0); views.push({ cam: c, vp }); };
  mk([-0.35, 0.05, 0.05], [0, H / 2, W / 2, H / 2]);  // right side (-X)
  mk([0.35, 0.05, 0.0], [W / 2, H / 2, W / 2, H / 2]); // left side
  mk([0.02, 0.05, 0.35], [0, 0, W / 2, H / 2]);        // front
  mk([0.05, 0.35, -0.08], [W / 2, 0, W / 2, H / 2]);   // top
  info.textContent = 'hand: TL right side, TR left side, BL front(+Z), BR top. axes: X red, Y green, Z blue';
} else {
  const ids = (P.get('ids') || Object.keys(WEAPONS).join(',')).split(',');
  const cols = Math.ceil(Math.sqrt(ids.length * 1.4)), rows = Math.ceil(ids.length / cols);
  const persp = P.get('view') === 'persp';
  ids.forEach((id, i) => {
    const g = createWorldWeaponModel(id);
    const box = new THREE.Box3().setFromObject(g);
    const ctr = box.getCenter(new THREE.Vector3()), size = box.getSize(new THREE.Vector3());
    const grp = new THREE.Group(); grp.add(g); grp.position.set(i * 5, 0, 0); scene.add(grp);
    const c = persp ? new THREE.PerspectiveCamera(30, (W / cols) / (H / rows), 0.01, 50) : new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 5);
    const s = Math.max(size.z * 0.55, size.y * 0.9);
    const asp = (W / cols) / (H / rows);
    if (!persp) { c.left = -s * asp / 1; c.right = s * asp / 1; c.top = s; c.bottom = -s; c.left = -s; c.right = s; c.top = s / asp; c.bottom = -s / asp; c.updateProjectionMatrix(); c.position.set(i * 5 + 3, ctr.y, ctr.z); c.lookAt(i * 5, ctr.y, ctr.z); }
    else { const d = Math.max(size.z, size.y) * 2.2; c.position.set(i * 5 + d * 0.8, ctr.y + d * 0.35, ctr.z - d * 0.6); c.lookAt(i * 5, ctr.y, ctr.z); }
    if (P.get('flip') === '1' && !persp) { c.position.x = i * 5 - 3; c.lookAt(i * 5, ctr.y, ctr.z); }
    const col = i % cols, row = Math.floor(i / cols);
    views.push({ cam: c, vp: [col * W / cols, (rows - 1 - row) * H / rows, W / cols, H / rows] });
    const l = document.createElement('div'); l.textContent = `${id} L=${size.z.toFixed(2)}`; l.style.cssText = `position:fixed;color:#ddd;font:12px monospace;left:${col * W / cols + 6}px;top:${row * H / rows + 4}px`; document.body.appendChild(l);
  });
}
for (const v of views) { renderer.setViewport(...v.vp); renderer.setScissor(...v.vp); renderer.setClearColor(0x56606a); renderer.clear(); renderer.render(scene, v.cam); }
window.__VIEWER_READY__ = true;
