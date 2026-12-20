// Props (programmer-art version). Contract: ARCHITECTURE.md "models/props.js".
import * as THREE from 'three';
import { sharedGlow } from './materials.js';

const std = (color, o = {}) => new THREE.MeshStandardMaterial({ color, metalness: 0.5, roughness: 0.6, ...o });
const box = (w, h, d, mat) => new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);

function gate({ width = 10, height = 5, isCore = false } = {}) {
  const root = new THREE.Group();
  const mat = std(0x6a6e74);
  const wallH = 1.3; // waist-high hard cover; the energy shield above blocks robots, not bullets
  const wall = box(width, wallH, 1.2, mat); wall.position.y = wallH / 2; root.add(wall);
  const shieldMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x40c0ff).multiplyScalar(1.5), transparent: true, opacity: 0.25, side: THREE.DoubleSide, depthWrite: false, toneMapped: false });
  const shield = new THREE.Mesh(new THREE.PlaneGeometry(width, height + 2), shieldMat); shield.position.set(0, (height + 2) / 2, 0.8); root.add(shield);
  const posts = [-1, 1].map((s) => { const p = box(1.2, height + 2, 1.6, std(0x3a3e44)); p.position.set(s * (width / 2 + 0.3), (height + 2) / 2, 0); root.add(p); return p; });
  let core = null;
  if (isCore) { core = new THREE.Mesh(new THREE.SphereGeometry(1.5, 16, 12), sharedGlow('coreGlow', 0x40c0ff, 2)); core.position.set(0, 3, -8); root.add(core); }
  root.traverse((o) => { if (o.isMesh) o.castShadow = o.receiveShadow = true; });
  let destroyed = false;
  return {
    root,
    update(dt, s) {
      wall.visible = !destroyed;
      shield.visible = !destroyed;
      mat.color.setRGB(0.42 + (1 - s.hp01) * 0.3, 0.43 * s.hp01 + 0.1, 0.45 * s.hp01 + 0.1);
      shieldMat.opacity = 0.15 + Math.sin((s.time || 0) * 3) * 0.05;
      if (core) core.scale.setScalar(1 + Math.sin((s.time || 0) * 2) * 0.05);
    },
    hit() {},
    destroy() { destroyed = true; },
    rebuild() { destroyed = false; },
  };
}

function terminal() {
  const root = new THREE.Group();
  const b = box(1.2, 1.6, 0.6, std(0x3a3e44)); b.position.y = 0.8; root.add(b);
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(0.9, 0.6), sharedGlow('termScreen', 0x40ffa0, 1.8)); screen.position.set(0, 1.25, 0.31); root.add(screen);
  const holo = new THREE.Mesh(new THREE.OctahedronGeometry(0.25), sharedGlow('termHolo', 0x40ffa0, 2.5)); holo.position.y = 2.2; root.add(holo);
  return { root, update(dt, s) { holo.rotation.y += dt * 2; holo.position.y = 2.2 + Math.sin((s.time || 0) * 2) * 0.1; holo.visible = s.active !== false; } };
}

function turret(kind) {
  const root = new THREE.Group();
  const base = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.7, 0.6, 10), std(0x3a4a3a)); base.position.y = 0.3; root.add(base);
  const yawNode = new THREE.Group(); yawNode.position.y = 0.9; root.add(yawNode);
  const pitchNode = new THREE.Group(); yawNode.add(pitchNode);
  const head = kind === 'tesla' ? new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), sharedGlow('teslaBall', 0x80c0ff, 1.6)) : box(0.6, 0.45, 0.8, std(0x4a5a4a));
  if (kind === 'tesla') { yawNode.position.y = 2.2; const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.25, 2, 8), std(0x555555)); pole.position.y = 1.2; root.add(pole); }
  pitchNode.add(head);
  const muzzle = new THREE.Object3D();
  if (kind !== 'tesla') {
    const barrel = new THREE.Mesh(new THREE.CylinderGeometry(kind === 'mortar' ? 0.18 : 0.06, kind === 'mortar' ? 0.18 : 0.06, 0.8, 8), std(0x222222));
    barrel.rotation.x = Math.PI / 2; barrel.position.z = 0.6; pitchNode.add(barrel);
    muzzle.position.z = 1.0;
  }
  pitchNode.add(muzzle);
  const light = new THREE.Mesh(new THREE.SphereGeometry(0.06), sharedGlow('friendlyLight', 0x4dd17a, 3)); light.position.set(0, 0.3, 0.2); pitchNode.add(light);
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  let kick = 0;
  return {
    root, yawNode, pitchNode, muzzles: [muzzle],
    update(dt, s) {
      yawNode.rotation.y = s.aimYaw || 0;
      pitchNode.rotation.x = -(s.aimPitch || 0);
      kick = Math.max(0, kick - dt * 8);
      head.position.z = -kick * 0.1;
      root.scale.setScalar(Math.min(1, s.deployT ?? 1) || 0.01);
    },
    fire() { kick = 1; },
    destroy() { root.visible = false; },
  };
}

function beacon({ color = 0x4da3ff } = {}) {
  const root = new THREE.Group();
  const b = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.3, 8), sharedGlow('beacon' + color, color, 2.5)); b.position.y = 0.15; root.add(b);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.15, 60, 8, 1, true), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.6), transparent: true, opacity: 0.35, depthWrite: false, toneMapped: false }));
  beam.position.y = 30; beam.visible = false; root.add(beam);
  return { root, update(dt, s) { beam.visible = !!s.landed; beam.material.opacity = 0.25 + Math.sin((s.time || 0) * 10) * 0.1; } };
}

function drop_pod() {
  const root = new THREE.Group();
  const pod = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.9, 2.2, 10), std(0x3a5aa0)); pod.position.y = 1.1; root.add(pod);
  return { root, update() {} };
}
function supply_crate() { const root = new THREE.Group(); const b = box(1, 0.7, 0.7, std(0x3a5aa0)); b.position.y = 0.35; root.add(b); return { root }; }
function mine() {
  const root = new THREE.Group();
  const m = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.3, 0.12, 10), std(0x3a3a30)); m.position.y = 0.06; root.add(m);
  const l = new THREE.Mesh(new THREE.SphereGeometry(0.05), sharedGlow('mineLight', 0xff3020, 3)); l.position.y = 0.14; root.add(l);
  return { root, update(dt, s) { l.visible = s.armed && Math.sin((s.time || 0) * 8) > 0; } };
}
function barricade({ width = 9 } = {}) {
  const root = new THREE.Group();
  const w = box(width, 2.4, 0.8, std(0x5a5a50)); w.position.y = 1.2; root.add(w);
  w.castShadow = true;
  return { root, update(dt, s) { root.scale.y = Math.max(0.01, Math.min(1, s.deployT ?? 1)); }, destroy() { root.visible = false; } };
}
function shield_dome({ radius = 7 } = {}) {
  const root = new THREE.Group();
  const m = new THREE.Mesh(new THREE.SphereGeometry(radius, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(0x4da3ff).multiplyScalar(1.2), transparent: true, opacity: 0.18, side: THREE.DoubleSide, depthWrite: false, toneMapped: false }));
  root.add(m);
  return { root, update(dt, s) { m.material.opacity = 0.12 + (s.hit ? 0.2 : 0) + Math.sin((s.t || 0) * 4) * 0.03; } };
}
function repair_drone() {
  const root = new THREE.Group();
  const b = box(0.6, 0.25, 0.6, std(0x3a5aa0)); root.add(b);
  const l = new THREE.Mesh(new THREE.SphereGeometry(0.08), sharedGlow('weld', 0xffe080, 4)); l.position.y = -0.2; root.add(l);
  return { root, update(dt, s) { l.visible = !!s.welding && Math.random() > 0.3; b.rotation.y += dt; } };
}
function gunship() {
  const root = new THREE.Group();
  const b = box(2, 1, 6, std(0x4a5060)); root.add(b);
  const w = box(10, 0.2, 1.5, std(0x4a5060)); root.add(w);
  return { root, update() {} };
}
function spawn_gate() {
  const root = new THREE.Group();
  const m = std(0x2a2a30);
  const l = box(2, 10, 2, m); l.position.set(-9, 5, 0); const r = box(2, 10, 2, m); r.position.set(9, 5, 0);
  const top = box(20, 2, 2, m); top.position.y = 10;
  const glow = new THREE.Mesh(new THREE.PlaneGeometry(16, 9), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xff3020).multiplyScalar(1.5), transparent: true, opacity: 0.5, side: THREE.DoubleSide, toneMapped: false }));
  glow.position.y = 4.5;
  root.add(l, r, top, glow);
  return { root, update(dt, s) { glow.material.opacity = 0.35 + Math.sin((s.time || 0) * 3) * 0.15; } };
}

export const PROP_FACTORIES = {
  gate, terminal,
  turret_mg: () => turret('mg'), turret_mortar: () => turret('mortar'), turret_tesla: () => turret('tesla'),
  beacon, drop_pod, supply_crate, mine, barricade, shield_dome, repair_drone, gunship, spawn_gate,
};
