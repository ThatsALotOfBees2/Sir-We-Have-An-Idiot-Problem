// Placeholder robot (programmer art) used for any type without a real builder: capsule body + head + glowing eye,
// sized from ENEMIES data. Contract: ARCHITECTURE.md "models/robots.js".
import * as THREE from 'three';
import { ENEMIES } from '../../data/enemies.js';
import { sharedGlow } from '../materials.js';

const COLORS = {
  scrapper: 0x8a6a4a, skitter: 0x6a6a72, ranger: 0x5a6a80, bomber: 0xc04a2a, shieldbearer: 0x707a60,
  gunner: 0x806a40, sniper: 0x404a58, mender: 0x4a90a0, drone: 0xa0a040, brute: 0x6a3a30,
  stalker: 0x303440, howler: 0x7a5a30, tank: 0x4a5040, titan: 0x5a2a2a, overseer: 0x3a3a5a,
};

export function createPlaceholderRobot(typeId) {
  const def = ENEMIES[typeId] || ENEMIES.scrapper;
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);
  const mat = new THREE.MeshStandardMaterial({ color: COLORS[def.id] || 0x888888, metalness: 0.6, roughness: 0.5 });
  const mats = [mat]; // own materials, disposed by list (hologram decoys swap the meshes' materials)
  const h = def.height, r = def.radius;
  const baseY = def.flying ? 0 : 0;
  let torso;
  if (def.id === 'tank') {
    torso = new THREE.Mesh(new THREE.BoxGeometry(r * 1.8, h * 0.55, r * 2.2), mat);
    torso.position.y = h * 0.3;
    const turret = new THREE.Mesh(new THREE.BoxGeometry(r * 1.1, h * 0.35, r * 1.1), mat);
    turret.position.y = h * 0.75;
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, r * 1.6), mat);
    barrel.rotation.x = Math.PI / 2; barrel.position.set(0, h * 0.75, r * 1.2);
    body.add(turret, barrel);
  } else if (def.id === 'skitter') {
    torso = new THREE.Mesh(new THREE.BoxGeometry(r * 1.4, h * 0.5, r * 2), mat);
    torso.position.y = h * 0.55;
  } else if (def.flying) {
    torso = new THREE.Mesh(new THREE.SphereGeometry(Math.max(r, h / 2), 12, 8), mat);
    torso.scale.y = 0.6;
    torso.position.y = h / 2;
  } else {
    torso = new THREE.Mesh(new THREE.CapsuleGeometry(r * 0.8, Math.max(0.1, h * 0.75 - r * 1.6), 4, 10), mat);
    torso.position.y = h * 0.42;
  }
  body.add(torso);
  const head = new THREE.Mesh(new THREE.BoxGeometry(r * 0.9, h * 0.16, r * 0.9), mat);
  head.position.y = def.flying || def.id === 'tank' ? h * 0.9 : h * 0.9;
  if (def.id === 'skitter') head.position.set(0, h * 0.7, r * 1.0);
  body.add(head);
  const eye = new THREE.Mesh(new THREE.BoxGeometry(r * 0.6, h * 0.04, 0.05), sharedGlow('robotEye', 0xff2a1a, 3));
  eye.position.set(0, 0, r * 0.46);
  head.add(eye);
  if (def.shield) {
    const shMat = new THREE.MeshStandardMaterial({ color: 0x9aa0a8, metalness: 0.8, roughness: 0.3 });
    mats.push(shMat);
    const sh = new THREE.Mesh(new THREE.BoxGeometry(r * 2.2, h * 0.8, 0.12), shMat);
    sh.position.set(0, h * 0.45, r * 1.1);
    body.add(sh);
    root.userData.shieldMesh = sh;
  }
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });

  const muzzle = new THREE.Object3D();
  muzzle.position.set(r * 0.5, h * 0.6, r * 1.2);
  if (def.id === 'tank') muzzle.position.set(0, h * 0.75, r * 2);
  body.add(muzzle);

  const hitboxes = [
    { node: head, offset: new THREE.Vector3(), radius: Math.max(0.22, r * 0.55), part: def.weakSpot?.part === 'core' ? 'core' : 'head' },
    { node: torso, offset: new THREE.Vector3(), radius: Math.max(r, h * 0.3), part: 'body' },
  ];
  if (h > 2.5) hitboxes.push({ node: body, offset: new THREE.Vector3(0, h * 0.2, 0), radius: r, part: 'body' });
  if (def.shield) hitboxes.push({ node: root.userData.shieldMesh, offset: new THREE.Vector3(), radius: r * 1.0, part: 'shield' });
  if (def.weakSpot?.part === 'rear') hitboxes.push({ node: torso, offset: new THREE.Vector3(0, 0, -r * 1.0), radius: r * 0.5, part: 'rear' });

  let flashT = 0, dying = false, deathT = 0, attackT = 0, flinchT = 0;
  const rig = {
    root, radius: r, height: h, hitboxes, muzzles: [muzzle], eyes: eye,
    deathDone: false,
    update(dt, a) {
      const t = a.time || 0;
      if (dying) {
        deathT += dt;
        body.rotation.x = Math.min(Math.PI / 2, deathT * 3);
        body.position.y = def.flying ? Math.max(-h, -deathT * 6) : 0;
        if (deathT > 1.2) { body.scale.setScalar(Math.max(0.01, 1 - (deathT - 1.2) * 3)); }
        if (deathT > 1.6) rig.deathDone = true;
        return;
      }
      const bob = a.moving ? Math.abs(Math.sin(t * (a.speed || 2) * 2.2)) * 0.08 * h : Math.sin(t * 2) * 0.01 * h;
      body.position.y = bob;
      attackT = Math.max(0, attackT - dt * 4);
      flinchT = Math.max(0, flinchT - dt * 6);
      body.rotation.x = attackT * 0.35 - flinchT * 0.2;
      head.rotation.y = a.aimYaw || 0;
      if (a.stunned) body.rotation.z = Math.sin(t * 40) * 0.05; else body.rotation.z = 0;
      flashT = Math.max(flashT, a.hitFlash || 0);
      mat.emissive.setRGB(flashT, flashT * 0.3, flashT * 0.2);
      flashT = Math.max(0, flashT - dt * 6);
      const cloak = a.cloak || 0;
      if (cloak > 0) { mat.transparent = true; mat.opacity = 1 - cloak * 0.9; } else if (mat.transparent) { mat.transparent = false; mat.opacity = 1; }
    },
    attack() { attackT = 1; },
    flinch() { flinchT = 1; },
    die() { dying = true; deathT = 0; return 1.6; },
    setShield(hp01) { const sh = root.userData.shieldMesh; if (sh) sh.visible = hp01 > 0; },
    dispose() { root.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); for (const m of mats) m.dispose(); },
  };
  rig.placeholder = true;
  return rig;
}
