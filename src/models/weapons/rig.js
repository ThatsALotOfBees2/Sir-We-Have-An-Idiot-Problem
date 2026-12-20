// Generic first-person viewmodel rig: pose blending, sway, bob, sprint tuck,
// landing, recoil springs, muzzle flash, casings, reload keyframe playback,
// equip raise, per-rig animated glow materials. Gun-specific behaviour comes
// from the `spec` produced by each gun builder (see guns*.js).
import * as THREE from 'three';
import { M, flashMaterial, kf, ease, cylZ, merge, xf, latheZ, box } from './kit.js';
import { createHand, createForearm, FOREARM_LEN, UPPER_LEN } from './hands.js';

const D2R = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _e = new THREE.Euler(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _a3 = [0, 0, 0], _b3 = [0, 0, 0], _c3 = [0, 0, 0], _d3 = [0, 0, 0];
const _ax = new THREE.Vector3(), _pole = new THREE.Vector3(), _el = new THREE.Vector3();

// ---------------------------------------------------------------- shared fx geometry
let FX = null;
function fxGeo() {
  if (FX) return FX;
  const star = new THREE.PlaneGeometry(1, 1);
  const side = new THREE.PlaneGeometry(1, 0.5).translate(0.5, 0, 0).rotateY(-Math.PI / 2); // along +Z
  const side2 = side.clone().rotateZ(Math.PI / 2);
  const casing = merge([latheZ([[0.0035, 0], [0.0036, 0.016], [0.0028, 0.019], [0.0022, 0.024]], 8), cylZ(0.0039, 0.0039, 0.0015, 8)]);
  const pistolCase = merge([latheZ([[0.0042, 0], [0.0042, 0.013]], 8), cylZ(0.0045, 0.0045, 0.0012, 8)]);
  const shellHull = latheZ([[0.0095, 0.008], [0.0095, 0.05], [0.006, 0.052]], 10);
  const shellBase = merge([latheZ([[0.0098, 0], [0.0098, 0.012]], 10), cylZ(0.0108, 0.0108, 0.0015, 10)]);
  FX = { star, side, side2, casing, pistolCase, shellHull, shellBase };
  for (const g of Object.values(FX)) g.userData.shared = true;
  return FX;
}

/** Build the muzzle-flash group (gun space: +Z = barrel). */
function makeFlash(kind, color, scale) {
  const g = fxGeo();
  const grp = new THREE.Group();
  const starM = flashMaterial('star', color), sideM = flashMaterial('side', color);
  const s = new THREE.Mesh(g.star, starM); s.scale.setScalar(0.12 * scale); s.position.z = 0.01;
  const a = new THREE.Mesh(g.side, sideM); a.scale.set(0.16 * scale, 0.09 * scale, 0.16 * scale);
  const b = new THREE.Mesh(g.side2, sideM); b.scale.copy(a.scale);
  grp.add(s, a, b);
  for (const m of grp.children) m.renderOrder = 10;
  grp.visible = false;
  return grp;
}

/**
 * Create a viewmodel rig from a cloned gun template + spec.
 * spec fields (all optional unless noted):
 *  hands: { R: {opts, marker}, L: {opts, marker} }        hand poses (see hands.js) at gun markers
 *  hip [x,y,z], hipRot [deg], adsDist, adsDrop
 *  recoil {kick, rise, roll, side}, sprint {p, r}
 *  flash {color, scale}, casing 'rifle'|'pistol'|'shell'|null, casingOnFire
 *  reload: { dur?, channels, apply(rig, t) }  built by reload helpers in reloads.js
 *  perShell: true (shotgun)
 *  onInit(rig), onFire(rig), onUpdate(rig, dt, s)
 *  glows: [matKey...] glow materials cloned per rig for animation (rig.glow[key])
 */
export function createRig(def, gun, spec) {
  const root = new THREE.Group();
  root.name = `vm_${def.id}`;
  const pose = new THREE.Group();
  root.add(pose);
  const gunPivot = new THREE.Group();
  gunPivot.rotation.y = Math.PI;
  pose.add(gunPivot);
  gunPivot.add(gun);
  gun.traverse((o) => { if (o.isMesh) { o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false; } if (o.name.startsWith('wm_')) o.visible = false; });

  const nodes = {};
  gun.traverse((o) => { if (o.name && !o.isMesh) nodes[o.name] = o; });
  const rig = {
    root, pose, gun, nodes, spec, def,
    muzzle: nodes.muzzle || new THREE.Object3D(),
    eject: nodes.eject || null,
    scopeOverlay: !!def.scope,
    adsOffset: new THREE.Vector3(),
    glow: {},
    state: null,
    // animation state
    t: 0, fireT: 9, shots: 0,
    rec: { z: 0, vz: 0, rx: 0, vrx: 0, rz: 0, vrz: 0, ry: 0, vry: 0 },
    land: { y: 0, vy: 0 }, wasGrounded: true,
    swayX: 0, swayY: 0, bob: 0, sprintK: 0, equipT: 1,
    reload: { active: false, el: 0, dur: 1, shellMode: false, loadK: 0 },
    lh: { w: 0, p: new THREE.Vector3(), q: new THREE.Quaternion() },
    off: { p: new THREE.Vector3(), r: new THREE.Vector3() }, // extra pose offsets (reload), rad
  };
  if (!gun.parent) gunPivot.add(gun);

  // per-rig glow materials (charge/heat animation)
  for (const key of spec.glows || []) {
    gun.traverse((o) => {
      if (o.isMesh && o.userData.matKey === key) {
        if (!rig.glow[key]) {
          const m = o.material.clone();
          m.userData = { shared: false, base: o.material.color.clone() };
          rig.glow[key] = m;
        }
        o.material = rig.glow[key];
      }
    });
  }

  // ---- hands & forearms
  const arms = [];
  for (const side of ['R', 'L']) {
    const h = spec.hands?.[side];
    if (!h) continue;
    const hand = createHand(h.opts, side === 'R' ? 1 : -1);
    const mk = nodes[h.marker];
    const parent = mk ? mk.parent : gun;
    if (mk) { hand.position.copy(mk.position); hand.quaternion.copy(mk.quaternion); }
    parent.add(hand);
    const fore = createForearm();
    root.add(fore);
    const upper = fore.userData.upper;
    root.add(upper);
    const shoulder = new THREE.Object3D();
    shoulder.position.set(...(side === 'R' ? (spec.shoulderR || [0.2, -0.42, 0.28]) : (spec.shoulderL || [-0.3, -0.44, 0.12])));
    root.add(shoulder);
    arms.push({ side, hand, fore, upper, shoulder, rest: { p: hand.position.clone(), q: hand.quaternion.clone() } });
    if (side === 'L') rig.handL = arms[arms.length - 1]; else rig.handR = arms[arms.length - 1];
  }
  for (const a of arms) { a.fore.traverse((o) => { if (o.isMesh) o.frustumCulled = false; }); a.upper.traverse((o) => { if (o.isMesh) o.frustumCulled = false; }); }
  for (const a of arms) a.hand.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });

  // ---- muzzle flash
  const fl = spec.flash || {};
  const flash = makeFlash('star', fl.color ?? 0xffb050, fl.scale ?? 1);
  rig.muzzle.add(flash);
  let flashT = 0;

  // ---- casings
  const casings = [];
  if (spec.casing) {
    const g = fxGeo();
    for (let i = 0; i < 6; i++) {
      const c = new THREE.Group();
      if (spec.casing === 'shell') { c.add(new THREE.Mesh(g.shellHull, M('shellRed')), new THREE.Mesh(g.shellBase, M('brass'))); }
      else c.add(new THREE.Mesh(spec.casing === 'pistol' ? g.pistolCase : g.casing, M('brass')));
      c.visible = false;
      c.userData = { life: 0, v: new THREE.Vector3(), w: new THREE.Vector3() };
      root.add(c);
      casings.push(c);
    }
  }
  let casingIdx = 0;
  rig.ejectCasing = (n = 1, spread = 1) => {
    if (!casings.length || !rig.eject) return;
    root.updateMatrixWorld(true);
    for (let k = 0; k < n; k++) {
      const c = casings[casingIdx++ % casings.length];
      rig.eject.getWorldPosition(_v); root.worldToLocal(_v);
      c.position.copy(_v);
      c.userData.life = 0.7;
      const d = spec.ejectDir || [1.5, 1.3, 0.35];
      c.userData.v.set(d[0] * (0.85 + Math.random() * 0.3) * spread + (Math.random() - 0.5) * 0.3 * (n > 1 ? 2 : 1), d[1] * (0.8 + Math.random() * 0.4), d[2] + Math.random() * 0.3);
      c.userData.w.set(Math.random() * 20 - 10, Math.random() * 30 - 15, Math.random() * 20 - 10);
      c.rotation.set(0, Math.PI / 2, 0);
      c.visible = true;
    }
  };

  // ---- digital ammo / status display (per-rig canvas)
  let disp = null;
  if (spec.display && nodes.display) {
    const cv = document.createElement('canvas'); cv.width = 64; cv.height = 32;
    const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, color: new THREE.Color(1.5, 1.5, 1.5) });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(spec.display.w, spec.display.h), mat);
    mesh.frustumCulled = false;
    nodes.display.add(mesh);
    disp = { cv, g: cv.getContext('2d'), tex, mat, mesh, key: '' };
  }
  const drawDisplay = (s) => {
    const key = spec.displayKey ? spec.displayKey(s) : `${s.ammo}|${s.magSize}|${rig.reload.active}`;
    if (key === disp.key) return;
    disp.key = key;
    const g = disp.g;
    g.fillStyle = '#020806'; g.fillRect(0, 0, 64, 32);
    if (spec.drawDisplay) spec.drawDisplay(g, s, rig);
    else {
      const low = s.magSize > 0 && s.ammo / s.magSize < 0.25;
      g.fillStyle = low ? '#ff9a30' : '#5dff8a';
      g.font = 'bold 22px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
      g.fillText(rig.reload.active ? '--' : String(s.ammo ?? 0).padStart(2, '0'), 32, 15);
      g.fillStyle = low ? '#ff9a30' : '#2f9a50';
      const f = s.magSize > 0 ? (s.ammo || 0) / s.magSize : 1;
      g.fillRect(4, 27, 56 * f, 3);
    }
    disp.tex.needsUpdate = true;
  };

  // ADS offset: put the sight marker on the camera axis.
  const sight = nodes.sight;
  const adsDist = spec.adsDist ?? 0.24;
  if (sight) {
    gun.updateMatrixWorld(true);
    _v.copy(sight.position);
    sight.parent.localToWorld(_v); gun.worldToLocal(_v); // in gun space (gun at identity under gunPivot)
    rig.adsOffset.set(_v.x, -_v.y, -adsDist + _v.z); // gunPivot is rotated PI about Y
  } else rig.adsOffset.set(0, -0.06, -0.3);
  const hip = new THREE.Vector3(...(spec.hip || [0.13, -0.13, -0.3]));
  const hipRot = (spec.hipRot || [0, 3, 0]).map((d) => d * D2R);
  const spR = (spec.sprint?.r || [-14, 38, 18]).map((d) => d * D2R);
  const spP = spec.sprint?.p || [0.0, -0.07, 0.03];
  const rc = { kick: 0.05, rise: 0.06, roll: 0.03, side: 0.02, ...(spec.recoil || {}) };
  const reload = spec.reload;

  rig.update = (dt, s) => {
    dt = Math.min(dt, 0.05);
    rig.state = s;
    rig.t += dt;
    rig.fireT += dt;
    const ads = clamp(s.ads || 0, 0, 1);
    // --- springs: recoil
    const R = rig.rec;
    const k = spec.recoilK ?? 220, c = 2 * Math.sqrt(k) * (spec.recoilDamp ?? 0.72);
    R.vz += (-k * R.z - c * R.vz) * dt; R.z += R.vz * dt;
    R.vrx += (-k * R.rx - c * R.vrx) * dt; R.rx += R.vrx * dt;
    R.vrz += (-k * R.rz - c * R.vrz) * dt; R.rz += R.vrz * dt;
    R.vry += (-k * R.ry - c * R.vry) * dt; R.ry += R.vry * dt;
    // --- landing
    if (s.grounded && !rig.wasGrounded) rig.land.vy -= 0.9;
    if (!s.grounded && rig.wasGrounded) rig.land.vy += 0.25;
    rig.wasGrounded = s.grounded !== false;
    const L = rig.land; L.vy += (-160 * L.y - 16 * L.vy) * dt; L.y += L.vy * dt;
    // --- sway
    const ld = s.lookDelta || { x: 0, y: 0 };
    const swK = 1 - ads * 0.75;
    rig.swayX = damp(rig.swayX, clamp(ld.x * 0.0011, -0.09, 0.09) * swK, 10, dt);
    rig.swayY = damp(rig.swayY, clamp(ld.y * 0.0011, -0.07, 0.07) * swK, 10, dt);
    // --- bob
    const mv = clamp(s.moveSpeed01 || 0, 0, 1);
    rig.sprintK = damp(rig.sprintK, s.sprint && !rig.reload.active ? 1 : 0, 9, dt);
    rig.bob += dt * (mv > 0.02 && s.grounded !== false ? 5.5 + mv * 7 : 0);
    const bobA = mv * (1 - ads * 0.85) * (s.grounded === false ? 0.3 : 1);
    // --- equip
    rig.equipT = Math.min(1, rig.equipT + dt / (spec.equipTime || 0.38));
    const eq = 1 - ease.back(rig.equipT);
    // --- flash & casings
    flashT -= dt;
    flash.visible = flashT > 0;
    for (const cs of casings) {
      if (!cs.visible) continue;
      const u = cs.userData;
      u.life -= dt;
      if (u.life <= 0) { cs.visible = false; continue; }
      u.v.y -= 9.8 * dt;
      cs.position.addScaledVector(u.v, dt);
      cs.rotation.x += u.w.x * dt; cs.rotation.y += u.w.y * dt; cs.rotation.z += u.w.z * dt;
    }
    // --- reload playback
    const RL = rig.reload;
    rig.off.p.set(0, 0, 0); rig.off.r.set(0, 0, 0);
    rig.lh.w = 0;
    if (RL.active) {
      RL.el += dt;
      if (!spec.perShell && RL.el >= RL.dur) { RL.active = false; reload?.apply?.(rig, 1, s); reload?.end?.(rig); }
    }
    if (spec.perShell) {
      RL.loadK = damp(RL.loadK, s.reloading || (RL.active && RL.el < RL.dur) ? 1 : 0, 10, dt);
      if (RL.active && RL.el >= RL.dur && !s.reloading) { RL.active = false; reload?.end?.(rig); }
      reload?.apply?.(rig, RL.active ? clamp(RL.el / RL.dur, 0, 1) : 1, s, RL.loadK);
    } else if (RL.active && reload) reload.apply(rig, clamp(RL.el / RL.dur, 0, 1), s);
    // --- gun-specific
    spec.onUpdate?.(rig, dt, s);
    if (disp && s.ammo !== undefined) drawDisplay(s);

    // --- compose pose
    const hk = 1 - ads;
    const sk = rig.sprintK * (1 - ads);
    const breath = Math.sin(rig.t * 1.7) * (0.0016 * hk + 0.0004);
    const bx = Math.sin(rig.bob) * 0.011 * bobA * (1 + sk * 0.8), by = -Math.abs(Math.cos(rig.bob)) * 0.012 * bobA * (1 + sk * 0.6);
    const recK = 1 - ads * 0.45;
    pose.position.set(
      hip.x * hk + rig.adsOffset.x * ads + bx - rig.swayX * 0.03 + spP[0] * sk + rig.off.p.x,
      hip.y * hk + rig.adsOffset.y * ads + by + breath + rig.swayY * 0.02 + L.y * 0.05 + spP[1] * sk - eq * 0.22 + rig.off.p.y + R.rx * 0.02,
      hip.z * hk + rig.adsOffset.z * ads + R.z * recK + spP[2] * sk + eq * 0.05 + rig.off.p.z,
    );
    _e.set(
      hipRot[0] * hk + rig.swayY + R.rx * recK + spR[0] * sk - eq * 1.0 + rig.off.r.x + L.y * 0.4 + Math.cos(rig.bob * 2) * 0.008 * bobA,
      hipRot[1] * hk + rig.swayX + R.ry * recK + spR[1] * sk + rig.off.r.y + eq * 0.2,
      hipRot[2] * hk + rig.swayX * 0.6 + R.rz * recK + spR[2] * sk + rig.off.r.z + bx * 1.5 + eq * 0.3,
      'YXZ',
    );
    pose.quaternion.setFromEuler(_e);

    // --- support hand blend & arms
    root.updateMatrixWorld(true);
    if (rig.handL) {
      const H = rig.handL;
      if (rig.lh.w > 0.0001) {
        H.hand.position.lerpVectors(H.rest.p, rig.lh.p, rig.lh.w);
        H.hand.quaternion.slerpQuaternions(H.rest.q, rig.lh.q, rig.lh.w);
      } else { H.hand.position.copy(H.rest.p); H.hand.quaternion.copy(H.rest.q); }
      H.hand.updateMatrixWorld(true);
    }
    // two-bone arm: wrist -> elbow (fixed forearm length) -> shoulder; the elbow drops down and out.
    // The upper arm is long enough to always bend (it leaves the screen, so its length is free).
    for (const a of arms) {
      a.hand.userData.wrist.getWorldPosition(_v);
      root.worldToLocal(_v);                           // wrist (root space)
      _v2.copy(a.shoulder.position);                   // shoulder (root space)
      _ax.subVectors(_v2, _v);
      const d = Math.max(1e-4, _ax.length());
      _ax.multiplyScalar(1 / d);
      const LF = FOREARM_LEN, LU = Math.max(0.3, d * 0.68);
      const along = (LF * LF - LU * LU + d * d) / (2 * d);
      const h = Math.sqrt(Math.max(0, LF * LF - along * along));
      _pole.set(a.side === 'L' ? -0.6 : 0.6, -1, 0.15);
      _pole.addScaledVector(_ax, -_pole.dot(_ax)).normalize();
      _el.copy(_v).addScaledVector(_ax, along).addScaledVector(_pole, h);
      a.fore.position.copy(_v);
      a.upper.position.copy(_el);
      a.upper.scale.set(1, 1, Math.max(0.5, _el.distanceTo(_v2) / UPPER_LEN));
      root.localToWorld(_el);
      a.fore.lookAt(_el);
      a.upper.lookAt(root.localToWorld(_v2));
    }
  };

  rig.fire = () => {
    const ads = rig.state?.ads || 0;
    const R = rig.rec;
    const sideRnd = Math.random() * 2 - 1;
    R.vz += rc.kick * 14 * (1 - ads * 0.3);
    R.vrx += rc.rise * 14;
    R.vrz += rc.roll * 14 * sideRnd;
    R.vry += rc.side * 14 * sideRnd;
    rig.fireT = 0;
    rig.shots++;
    flashT = spec.flash?.time ?? 0.05;
    flash.rotation.z = Math.random() * Math.PI * 2;
    const fs = 0.8 + Math.random() * 0.45;
    flash.scale.setScalar(fs);
    if (spec.casing && spec.casingOnFire !== false) rig.ejectCasing(1);
    spec.onFire?.(rig);
  };
  rig.startReload = (dur) => {
    const RL = rig.reload;
    RL.active = true; RL.el = 0; RL.dur = Math.max(0.05, dur || 1);
    reload?.start?.(rig);
  };
  rig.equip = () => { rig.equipT = 0; rig.reload.active = false; reload?.apply?.(rig, 1, rig.state || {}, 0); reload?.end?.(rig, true); };
  rig.setLeftHand = (p, rDeg, w) => {
    rig.lh.p.set(p[0], p[1], p[2]);
    _e.set(rDeg[0] * D2R, rDeg[1] * D2R, rDeg[2] * D2R);
    rig.lh.q.setFromEuler(_e);
    rig.lh.w = w;
  };
  rig.dispose = () => {
    for (const m of Object.values(rig.glow)) m.dispose();
    if (disp) { disp.tex.dispose(); disp.mat.dispose(); disp.mesh.geometry.dispose(); }
    spec.onDispose?.(rig);
    root.removeFromParent();
  };
  spec.onInit?.(rig);
  rig.update(0, { ads: 0, grounded: true, lookDelta: { x: 0, y: 0 } });
  return rig;
}

/** Set a node's local offset from its rest transform (pos metres, rot degrees). */
export function setNode(node, p, rDeg) {
  if (!node) return;
  const r = node.userData.rest;
  if (!r) return;
  node.position.set(r.p[0] + (p ? p[0] : 0), r.p[1] + (p ? p[1] : 0), r.p[2] + (p ? p[2] : 0));
  node.rotation.set(r.r[0] + (rDeg ? rDeg[0] * D2R : 0), r.r[1] + (rDeg ? rDeg[1] * D2R : 0), r.r[2] + (rDeg ? rDeg[2] * D2R : 0));
}

// ---------------------------------------------------------------- reload builders
/**
 * Generic keyframed reload. channels: { gunP, gunR, lhP, lhR, lhW, <node>P, <node>R, <node>V, ...custom }
 * Node channels are applied to rig.nodes[name] as offsets from rest. Custom
 * channels are passed to custom(rig, values).
 */
export function keyedReload(ch, opts = {}) {
  const nodeCh = Object.keys(ch).filter((k) => /P$|R$|V$/.test(k) && !['gunP', 'gunR', 'lhP', 'lhR'].includes(k));
  const nodeNames = [...new Set(nodeCh.map((k) => k.slice(0, -1)))];
  return {
    apply(rig, t, s) {
      if (ch.gunP) { kf(ch.gunP, t, _a3); rig.off.p.set(_a3[0], _a3[1], _a3[2]); }
      if (ch.gunR) { kf(ch.gunR, t, _a3); rig.off.r.set(_a3[0] * D2R, _a3[1] * D2R, _a3[2] * D2R); }
      if (ch.lhP) {
        kf(ch.lhP, t, _b3); kf(ch.lhR, t, _c3);
        rig.setLeftHand(_b3, _c3, ch.lhW ? kf(ch.lhW, t) : 1);
      }
      for (const n of nodeNames) {
        const node = rig.nodes[n];
        if (!node) continue;
        const P = ch[`${n}P`] ? kf(ch[`${n}P`], t, _a3) : null;
        const Rr = ch[`${n}R`] ? kf(ch[`${n}R`], t, _d3) : null;
        setNode(node, P ? _a3 : null, Rr);
        if (ch[`${n}V`]) node.visible = stepK(ch[`${n}V`], t) > 0.5;
      }
      opts.custom?.(rig, t, s);
    },
    start: opts.start,
    end(rig, instant) {
      for (const n of nodeNames) { setNode(rig.nodes[n]); if (rig.nodes[n]) rig.nodes[n].visible = true; }
      opts.end?.(rig, instant);
    },
  };
}
export function stepK(keys, t) { let v = keys[0][1]; for (const [kt, kv] of keys) if (t >= kt) v = kv; return v; }
export { kf, ease, box, xf };
