// Weapon models (programmer-art version): boxes + cylinder barrel, simple
// recoil / reload / sway. Contract: ARCHITECTURE.md "models/weapons.js".
import * as THREE from 'three';
import { WEAPONS } from '../data/weapons.js';
import { damp } from '../core/utils.js';

const SIZE = {
  ar_warden: [0.75, 0x3a3e44], smg_hornet: [0.55, 0x2a3a4a], sg_breaker: [0.85, 0x5a4030], dmr_longbow: [1.0, 0x4c5638],
  lmg_bulwark: [0.95, 0x3a3a30], plasma_ember: [0.75, 0x2a5a6a], arc_tesla: [0.7, 0x4a4a7a], gl_thumper: [0.7, 0x556b2f],
  rail_lance: [1.1, 0x2a3a6a], p_sidekick: [0.25, 0x2a2d31], rv_magnum: [0.32, 0x5a5a5a], mp_stinger: [0.3, 0x3a3a3a],
  sg_sawedoff: [0.45, 0x5a4030], rl_hammer: [1.1, 0x4c5638],
};

export function createWorldWeaponModel(weaponId) {
  const [len, color] = SIZE[weaponId] || [0.7, 0x444444];
  const g = new THREE.Group();
  const mat = new THREE.MeshStandardMaterial({ color, metalness: 0.6, roughness: 0.45 });
  const dark = new THREE.MeshStandardMaterial({ color: 0x1a1c1e, metalness: 0.7, roughness: 0.4 });
  const body = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.11, len * 0.6), mat);
  body.position.z = len * 0.1;
  const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, len * 0.45, 8), dark);
  barrel.rotation.x = Math.PI / 2; barrel.position.set(0, 0.02, len * 0.55);
  const grip = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.05), dark);
  grip.position.set(0, -0.1, -0.02); grip.rotation.x = -0.25;
  const mag = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.14, 0.07), dark);
  mag.position.set(0, -0.11, len * 0.18);
  g.add(body, barrel, grip, mag);
  if (WEAPONS[weaponId]?.slot !== 'secondary') {
    const stock = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.09, len * 0.3), mat);
    stock.position.set(0, -0.02, -len * 0.3);
    g.add(stock);
  }
  g.userData.length = len;
  g.userData.mag = mag;
  return g;
}

export function createViewmodel(weaponId) {
  const def = WEAPONS[weaponId] || WEAPONS.ar_warden;
  const root = new THREE.Group();
  const pivot = new THREE.Group();
  root.add(pivot);
  const gun = createWorldWeaponModel(weaponId);
  pivot.add(gun);
  const len = gun.userData.length;
  // simple "hands"
  const glove = new THREE.MeshStandardMaterial({ color: 0x2b2e2a, roughness: 0.8 });
  const h1 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.07, 0.25), glove);
  h1.position.set(0.02, -0.1, -0.15);
  const h2 = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.06, 0.25), glove);
  h2.position.set(-0.05, -0.06, len * 0.3);
  const muzzle = new THREE.Object3D(); muzzle.position.set(0, 0.02, len * 0.78);
  const eject = new THREE.Object3D(); eject.position.set(0.05, 0.03, len * 0.15);
  gun.add(h1, h2, muzzle, eject);
  gun.rotation.y = Math.PI; // barrel forward (-Z in camera space)
  const flash = new THREE.Mesh(new THREE.SphereGeometry(0.05, 6, 4), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc060).multiplyScalar(4), toneMapped: false }));
  flash.visible = false; muzzle.add(flash);

  const hip = new THREE.Vector3(0.17, -0.19, -0.62);
  const ads = new THREE.Vector3(0, -0.085, -0.5);
  let recoil = 0, flashT = 0, reloadDur = 0, reloadEl = 0, equipEl = 1, swayX = 0, swayY = 0;
  const rig = {
    root, muzzle, eject, scopeOverlay: !!def.scope,
    update(dt, s) {
      recoil = damp(recoil, 0, 14, dt);
      flashT -= dt; flash.visible = flashT > 0;
      swayX = damp(swayX, -(s.lookDelta?.x || 0) * 0.0006, 10, dt);
      swayY = damp(swayY, (s.lookDelta?.y || 0) * 0.0006, 10, dt);
      const a = s.ads || 0;
      root.position.lerpVectors(hip, ads, a);
      const bob = (s.moveSpeed01 || 0) * (1 - a * 0.8);
      const t = s.time || 0;
      root.position.x += Math.sin(t * 9) * 0.012 * bob + swayX;
      root.position.y += Math.abs(Math.cos(t * 9)) * 0.01 * bob + swayY;
      root.position.z += recoil * 0.06;
      pivot.rotation.set(recoil * 0.12, 0, 0);
      if (s.sprint) { pivot.rotation.y = 0.6; pivot.rotation.x = -0.3; root.position.y -= 0.04; }
      if (reloadEl < reloadDur) {
        reloadEl += dt;
        const k = Math.sin(Math.min(1, reloadEl / reloadDur) * Math.PI);
        pivot.rotation.z = k * 0.6; pivot.rotation.x -= k * 0.3; root.position.y -= k * 0.08;
        gun.userData.mag.position.y = -0.11 - k * 0.15;
      } else pivot.rotation.z = 0;
      if (equipEl < 0.4) { equipEl += dt; root.position.y -= (1 - equipEl / 0.4) * 0.3; }
      if (s.charge > 0) pivot.position.x = (Math.random() - 0.5) * 0.004 * s.charge; else pivot.position.x = 0;
    },
    fire() { recoil = Math.min(1.5, recoil + 1); flashT = 0.05; flash.rotation.z = Math.random() * 6; },
    startReload(d) { reloadDur = d; reloadEl = 0; },
    equip() { equipEl = 0; },
    dispose() { root.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose(); } }); },
  };
  return rig;
}
