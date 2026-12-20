// Remote squad-mates rendered as animated third-person soldiers with a
// nameplate. Uses PROP_FACTORIES.soldier when the props module provides it
// ({ root, update(dt, {speed, moving, moveYaw, aimPitch, firing, crouch, dead, time, sprint, tacSprint, slide, air, moveState}),
// setWeapon(id) }; a Rocketbox soldier once its assets load, variant picked from the pid so squad-mates differ),
// otherwise a simple built-in trooper.
//
// State in (per remote pid, ~20 Hz): {x,y,z,yaw,pitch,vx,vy,vz,w,f,a,cr,hp,mhp,lv,out,ms}
// ms = index into MOVE_STATES (optional; peers without it are treated as 'idle' and the
// sprint pose is then derived from speed alone).
import * as THREE from 'three';
import { PROP_FACTORIES } from '../models/props.js';
import { createWorldWeaponModel } from '../models/weapons.js';
import { WEAPON_SOUND } from '../game/WeaponSystem.js';
import { num, at, MOVE_STATES } from './protocol.js';

const INTERP = 0.1;
const _v = new THREE.Vector3();

let FALLBACK = null;
function fallbackMats() {
  if (FALLBACK) return FALLBACK;
  const mk = (o) => { const m = new THREE.MeshStandardMaterial(o); m.userData.shared = true; return m; };
  FALLBACK = {
    armor: mk({ color: 0x4a5a48, roughness: 0.55, metalness: 0.35 }),
    cloth: mk({ color: 0x2c3330, roughness: 0.9, metalness: 0.05 }),
    dark: mk({ color: 0x1c2024, roughness: 0.5, metalness: 0.6 }),
    visor: mk({ color: 0x062018, emissive: new THREE.Color(0x30ffa0).multiplyScalar(2.2), roughness: 0.2, metalness: 0.4 }),
    torso: new THREE.CapsuleGeometry(0.26, 0.5, 4, 10),
    head: new THREE.SphereGeometry(0.17, 14, 10),
    visorG: new THREE.BoxGeometry(0.22, 0.07, 0.12),
    limb: new THREE.CapsuleGeometry(0.09, 0.42, 3, 8),
    arm: new THREE.CapsuleGeometry(0.075, 0.34, 3, 8),
    pack: new THREE.BoxGeometry(0.36, 0.42, 0.18),
  };
  for (const k of ['torso', 'head', 'visorG', 'limb', 'arm', 'pack']) FALLBACK[k].userData.shared = true;
  return FALLBACK;
}

/** Minimal articulated trooper (used until/unless props.js ships a soldier). */
function fallbackSoldier() {
  const M = fallbackMats();
  const root = new THREE.Group();
  const hips = new THREE.Group(); hips.position.y = 0.95; root.add(hips);
  const torso = new THREE.Mesh(M.torso, M.armor); torso.position.y = 0.42; hips.add(torso);
  const pack = new THREE.Mesh(M.pack, M.dark); pack.position.set(0, 0.5, -0.24); hips.add(pack);
  const headPivot = new THREE.Group(); headPivot.position.y = 0.88; hips.add(headPivot);
  const head = new THREE.Mesh(M.head, M.armor); headPivot.add(head);
  const visor = new THREE.Mesh(M.visorG, M.visor); visor.position.set(0, 0.02, 0.12); headPivot.add(visor);
  const legs = [-1, 1].map((s) => {
    const g = new THREE.Group(); g.position.set(0.13 * s, 0, 0); hips.add(g);
    const m = new THREE.Mesh(M.limb, M.cloth); m.position.y = -0.45; g.add(m);
    return g;
  });
  const armPivot = new THREE.Group(); armPivot.position.set(0, 0.66, 0.05); hips.add(armPivot);
  for (const s of [-1, 1]) { const a = new THREE.Mesh(M.arm, M.cloth); a.position.set(0.24 * s, -0.08, 0.16); a.rotation.x = Math.PI / 2.4; armPivot.add(a); }
  const gunMount = new THREE.Group(); gunMount.position.set(0.12, -0.12, 0.36); armPivot.add(gunMount);
  root.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  let gun = null, gunId = null, recoil = 0, phase = 0;
  return {
    root,
    setWeapon(id) {
      if (id === gunId) return;
      gunId = id;
      if (gun) { gunMount.remove(gun); gun.traverse((o) => { if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose(); }); }
      try { gun = createWorldWeaponModel(id); gunMount.add(gun); } catch { gun = null; }
    },
    update(dt, s) {
      phase += dt * Math.min(12, (s.speed || 0) * 1.9);
      const sw = s.moving ? Math.sin(phase) * Math.min(0.7, (s.speed || 0) * 0.11) : 0;
      legs[0].rotation.x = sw; legs[1].rotation.x = -sw;
      hips.position.y = (s.slide ? 0.45 : s.crouch ? 0.7 : 0.95) + (s.moving && !s.slide ? Math.abs(Math.cos(phase)) * 0.04 : Math.sin((s.time || 0) * 1.8) * 0.008);
      hips.rotation.x = s.slide ? -0.5 : s.sprint ? 0.15 : 0;
      if (s.slide) { legs[0].rotation.x = -1.3; legs[1].rotation.x = -0.6; }
      if (s.firing) recoil = 1;
      recoil = Math.max(0, recoil - dt * 8);
      armPivot.rotation.x = s.tacSprint ? -1.2 : -(s.aimPitch || 0) * 0.9 - recoil * 0.08 + (s.sprint ? 0.5 : 0) + (s.slide ? 0.5 : 0);
      headPivot.rotation.x = -(s.aimPitch || 0) * 0.6;
      if (s.dead) { root.rotation.x = Math.min(Math.PI / 2, root.rotation.x + dt * 3); root.position.y -= 0; }
      else root.rotation.x = 0;
    },
  };
}

/** Stable 0/1 model variant per player id (numbers by parity, strings by a small hash). */
function pidHash(pid) {
  if (typeof pid === 'number') return Math.abs(Math.round(pid));
  let h = 0;
  for (const ch of String(pid)) h = (h * 31 + ch.charCodeAt(0)) | 0;
  return Math.abs(h);
}
function pidVariant(pid) { return pidHash(pid) % 2; }
/** Stable accent-colour index per player id (trooper glow trim / visor). */
function pidAccent(pid) { return (pidHash(pid) * 7 + 3) % 6; }

function makeNameplate() {
  const canvas = document.createElement('canvas'); canvas.width = 256; canvas.height = 64;
  const tex = new THREE.CanvasTexture(canvas); tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(1.6, 0.4, 1);
  sprite.renderOrder = 20;
  let sig = '';
  return {
    sprite,
    draw(name, hp01, alive, color = '#5de08a') {
      const s = `${name}|${Math.round(hp01 * 20)}|${alive}`;
      if (s === sig) return;
      sig = s;
      const g = canvas.getContext('2d');
      g.clearRect(0, 0, 256, 64);
      g.font = '700 26px system-ui, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.lineWidth = 5; g.strokeStyle = 'rgba(0,0,0,.85)';
      g.strokeText(name, 128, 22); g.fillStyle = alive ? '#e8f4ee' : '#ff6a5a'; g.fillText(name, 128, 22);
      g.fillStyle = 'rgba(0,0,0,.6)'; g.fillRect(48, 44, 160, 10);
      g.fillStyle = hp01 < 0.3 ? '#ff4a3a' : color; g.fillRect(50, 46, 156 * Math.max(0, Math.min(1, hp01)), 6);
      tex.needsUpdate = true;
    },
    dispose() { tex.dispose(); mat.dispose(); },
  };
}

export class Avatars {
  constructor(ctx) {
    this.ctx = ctx;
    this.group = new THREE.Group();
    this.group.name = 'net-avatars';
    ctx.scene.add(this.group);
    this.map = new Map(); // pid -> avatar
    this.time = 0;
  }

  _create(pid) {
    let rig = null;
    try { rig = PROP_FACTORIES.soldier ? PROP_FACTORIES.soldier({ variant: pidVariant(pid), accentIndex: pidAccent(pid) }) : null; } catch (e) { console.warn('[net] soldier prop failed, using fallback', e); }
    if (!rig?.root) rig = fallbackSoldier();
    const plate = makeNameplate();
    plate.sprite.position.y = 2.25;
    rig.root.add(plate.sprite);
    this.group.add(rig.root);
    const a = {
      pid, rig, plate, name: `Trooper ${pid}`,
      hist: [], state: null, lastFire: -1, weapon: null,
      position: new THREE.Vector3(), velocity: new THREE.Vector3(), yaw: 0, pitch: 0, firingT: 0,
    };
    this.map.set(pid, a);
    return a;
  }

  /** Feed a network state for a remote player. */
  set(pid, st, name) {
    if (!st) return;
    const a = this.map.get(pid) || this._create(pid);
    if (name) a.name = name;
    const t = performance.now() / 1000;
    a.hist.push({ t, x: num(st.x), y: num(st.y), z: num(st.z), yaw: num(st.yaw), pitch: num(st.pitch) });
    if (a.hist.length > 8) a.hist.shift();
    a.velocity.set(num(st.vx), num(st.vy), num(st.vz));
    if (a.state && st.f > a.lastFire && a.lastFire >= 0) {
      a.firingT = 0.15;
      const snd = WEAPON_SOUND[st.w];
      if (snd) this.ctx.audio?.play(snd, { position: _v.set(num(st.x), num(st.y) + 1.4, num(st.z)), volume: 0.55 });
    }
    a.lastFire = num(st.f, a.lastFire);
    a.state = st;
    if (st.w && st.w !== a.weapon) { a.weapon = st.w; try { a.rig.setWeapon?.(st.w); } catch { /* ignore */ } }
  }
  get(pid) { return this.map.get(pid) || null; }
  has(pid) { return this.map.has(pid); }

  remove(pid) {
    const a = this.map.get(pid);
    if (!a) return;
    this.group.remove(a.rig.root);
    a.plate.dispose();
    a.rig.dispose?.();
    this.map.delete(pid);
  }

  update(dt) {
    this.time += dt;
    const now = performance.now() / 1000 - INTERP;
    for (const a of this.map.values()) {
      const h = a.hist;
      if (!h.length) continue;
      let p0 = h[0], p1 = h[h.length - 1];
      for (let i = h.length - 1; i > 0; i--) { if (h[i - 1].t <= now) { p0 = h[i - 1]; p1 = h[i]; break; } }
      const span = p1.t - p0.t;
      const k = span > 1e-4 ? Math.max(0, Math.min(1.2, (now - p0.t) / span)) : 1;
      const px = p0.x + (p1.x - p0.x) * k, py = p0.y + (p1.y - p0.y) * k, pz = p0.z + (p1.z - p0.z) * k;
      let dy = p1.yaw - p0.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
      a.yaw = p0.yaw + dy * k; a.pitch = p0.pitch + (p1.pitch - p0.pitch) * k;
      a.position.set(px, py, pz);
      const st = a.state || {};
      const root = a.rig.root;
      root.position.copy(a.position);
      root.rotation.y = a.yaw + Math.PI;
      a.firingT -= dt;
      const speed = Math.hypot(a.velocity.x, a.velocity.z);
      // travel direction relative to facing (0 = forward, ±π/2 = strafe, ±π = backwards); the rig faces -Z rotated by yaw
      const sy = Math.sin(a.yaw), cy = Math.cos(a.yaw);
      const moveYaw = Math.atan2(-a.velocity.x * cy + a.velocity.z * sy, -a.velocity.x * sy - a.velocity.z * cy);
      const ms = at(MOVE_STATES, num(st.ms), 'idle');
      const slide = ms === 'slide', tacSprint = ms === 'tacsprint';
      a.rig.update?.(dt, {
        speed, moving: speed > 0.4, moveYaw, aimPitch: a.pitch, firing: a.firingT > 0, crouch: !!st.cr, dead: !st.a, time: this.time,
        hp01: num(st.hp) / Math.max(1, num(st.mhp, 100)),
        sprint: tacSprint || ms === 'sprint' || (st.ms === undefined && speed > 7), tacSprint, slide, air: ms === 'air', moveState: ms,
      });
      a.plate.draw(a.name, num(st.hp) / Math.max(1, num(st.mhp, 100)), !!st.a);
    }
  }

  dispose() {
    for (const pid of [...this.map.keys()]) this.remove(pid);
    this.ctx.scene.remove(this.group);
  }
}
