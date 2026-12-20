// Generic first-person viewmodel rig: pose blending, sway, bob, sprint tuck,
// landing, recoil springs, muzzle flash, casings, reload keyframe playback,
// equip raise, per-rig animated glow materials. Gun-specific behaviour comes
// from the `spec` produced by each gun builder (see guns*.js).
import * as THREE from 'three';
import { M, flashMaterial, kf, ease, cylZ, merge, xf, latheZ, box } from './kit.js';
import { Hand, Arm, fitGrip, freePose, blendFit, makeFit, FOREARM_LEN } from './hands.js';
import { Spring, Spring3, animProfile } from './anim.js';
import { FPArms, prepareArms } from '../player/fpArms.js';
import { loadArms, getArmsSync, playerModelsEnabled } from '../player/assets.js';

const D2R = Math.PI / 180;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const damp = (a, b, l, dt) => a + (b - a) * (1 - Math.exp(-l * dt));
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _e = new THREE.Euler();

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

const _a3 = [0, 0, 0], _c3 = [0, 0, 0], _d3 = [0, 0, 0], _b3 = [0, 0, 0];
/**
 * Create a viewmodel rig from a cloned gun template + spec.
 * spec fields (all optional unless noted):
 *  hands: { R: {opts, marker}, L: {opts, marker, reloadOpts} } grip shapes (see hands.js fitGrip) at gun markers;
 *         anchors `gripR` / `gripL` (grip frames) are created at the markers if the template lacks them
 *  hip [x,y,z], hipRot [deg], adsDist, anim {...class pose overrides, see anim.js}
 *  recoil {kick, rise, roll, side, shake}, flash {color, scale}, casing 'rifle'|'pistol'|'shell'|null, casingOnFire
 *  reload: { apply(rig, t, s), start?, end? }  built by reload helpers in reloads.js
 *  perShell: true (shotgun)
 *  onInit(rig), onFire(rig), onUpdate(rig, dt, s)
 *  glows: [matKey...] glow materials cloned per rig for animation (rig.glow[key])
 *
 * update(dt, s) state (all optional, see ARCHITECTURE.md): ads, moveSpeed01, speed, strafe, fwd, sprint, tacSprint,
 *  slide (0..1), crouch (0..1), grounded, jumping, landImpulse, lookYawRate/lookPitchRate (rad/s) or lookDX/lookDY
 *  / lookDelta (px), wallDist, inspect, firing, reloading, reloadKind, holster (0..1), bobPhase, time, charge, heat,
 *  ammo, magSize.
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
  const prof = animProfile(def, spec);
  const rig = {
    root, pose, gun, nodes, spec, def, prof,
    muzzle: nodes.muzzle || new THREE.Object3D(),
    eject: nodes.eject || null,
    scopeOverlay: !!def.scope,
    adsOffset: new THREE.Vector3(),
    glow: {},
    state: null,
    // animation state
    t: 0, fireT: 9, shots: 0,
    rec: { z: 0, vz: 0, rx: 0, vrx: 0, rz: 0, vrz: 0, ry: 0, vry: 0 },
    equipT: 1, reloadKind: 'empty',
    reload: { active: false, el: 0, dur: 1, shellMode: false, loadK: 0 },
    lh: { w: 0, p: new THREE.Vector3(), q: new THREE.Quaternion() },
    off: { p: new THREE.Vector3(), r: new THREE.Vector3() }, // extra pose offsets (reload), rad
    inspectDuration: prof.inspectTime, inspecting: false, inspectT: 0,
    weights: null,
  };
  // springs
  const W = rig.weights = {
    spr: new Spring(0), tac: new Spring(0), slide: new Spring(0), low: new Spring(0), cr: new Spring(0), ads: new Spring(0),
    ins: new Spring(0), free: new Spring(0), air: new Spring(0),
  };
  const lag = new Spring3(10, 0.45), lagP = new Spring3(10, 0.5), jump = new Spring3(14, 0.42);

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

  // ---- grip anchors, hands & arms
  const anchors = {};
  for (const side of ['R', 'L']) {
    const h = spec.hands?.[side];
    let a = nodes[`grip${side}`];
    if (!a) {
      const mk = h && nodes[h.marker];
      a = new THREE.Object3D();
      a.name = `grip${side}`;
      if (mk) { a.position.copy(mk.position); a.quaternion.copy(mk.quaternion); (mk.parent || gun).add(a); } else { a.position.set(0, side === 'R' ? 0 : 0.08, side === 'R' ? 0 : 0.3); gun.add(a); }
      nodes[a.name] = a;
    }
    anchors[side] = a;
  }
  // grip fits depend on the hand skeleton (procedural hands, or the measured skinned hand)
  let fitR, fitL, fitLre;
  const fitRoff = makeFit();
  const solveFits = (skel) => {
    fitR = fitGrip(spec.hands?.R?.opts || {}, 1, skel);
    blendFit(fitRoff, fitR, fitR, 0); fitRoff.ang[0] = 4 * D2R; fitRoff.ang[1] = 8 * D2R; fitRoff.ang[2] = 4 * D2R; // trigger discipline
    fitL = fitGrip(spec.hands?.L?.opts || {}, -1, skel);
    fitLre = fitGrip(spec.hands?.L?.reloadOpts || { a: 0.0125, b: 0.03, thumb: 'wrap', hint: [0.3, 0.2] }, -1, skel);
  };
  const fitFree = freePose('run'), fitRelax = freePose('relaxed');
  // realistic skinned arms (player/fpArms.js) when loaded; procedural gloved hands until then / as fallback
  const armsAsset = playerModelsEnabled() ? getArmsSync() : null;
  let fp = null, disposed = false;
  const skinPrep = armsAsset ? safePrep(armsAsset) : null;
  solveFits(skinPrep ? skinPrep.skel : undefined);
  const hands = { R: new Hand(1, skinPrep?.skel, !skinPrep), L: new Hand(-1, skinPrep?.skel, !skinPrep) };
  const arms = { R: new Arm(1), L: new Arm(-1) };
  const useSkinned = (asset) => {
    if (disposed || fp || !asset) return;
    let f;
    try { f = new FPArms(asset.scene); } catch (e) { console.warn('[viewmodel] skinned arms unavailable', e); return; }
    fp = f;
    const prep = fp.prep;
    solveFits(prep.skel);
    for (const s of ['R', 'L']) {
      if (hands[s].meshes || hands[s].skel !== prep.skel) hands[s].build(prep.skel, false);
      arms[s].lf = prep.foreLen; arms[s].lu = prep.upperLen;
      arms[s].fore.visible = false; arms[s].upper.visible = false;
    }
    root.add(fp.root);
    rig.skinned = true;
    if (rig.state) rig.update(0, rig.state);
  };
  for (const s of ['R', 'L']) { root.add(hands[s].group, arms[s].fore, arms[s].upper); }
  rig.handR = { hand: hands.R.group, model: hands.R, arm: arms.R };
  rig.handL = { hand: hands.L.group, model: hands.L, arm: arms.L };
  rig.skinned = false;
  const lhParent = nodes[spec.hands?.L?.marker]?.parent || gun;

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
  const rc = { kick: 0.05, rise: 0.06, roll: 0.03, side: 0.02, shake: 0, ...(spec.recoil || {}) };
  const reload = spec.reload;
  const wt = prof.weight, sw = Math.sqrt(wt);
  const reach = (spec.length ?? 0.8) * 0.72 + 0.12;
  const SHR = prof.shoulderR, SHL = prof.shoulderL;
  rig.wallReach = reach; rig.lowerK = 0;  // muzzle distance ahead of the eye at hip
  let phase = 0, wasGrounded = true, wasJumping = false;
  const shR = new THREE.Vector3(), shL = new THREE.Vector3();
  const P = new THREE.Vector3(), Rr = new THREE.Vector3();
  const ins = { p: [0, 0, 0], r: [0, 0, 0], lf: 0 };
  const _ip = [0, 0, 0], _ir = [0, 0, 0];
  const add3 = (out, a, k) => { out.x += a[0] * k; out.y += a[1] * k; out.z += a[2] * k; };
  const addR = (out, a, k) => { out.x += a[0] * D2R * k; out.y += a[1] * D2R * k; out.z += a[2] * D2R * k; };
  // hand solving scratch
  const tfA = tf(), tfB = tf(), tfF = tf(), wA = tf(), wB = tf(), wF = tf(), G = tf(), Wt = tf(), loc = tf();
  const fitTmp = makeFit(), fitTmp2 = makeFit(), fitOut = makeFit();
  const invRoot = new THREE.Matrix4(), relM = new THREE.Matrix4();
  const relTF = (obj, out) => { relM.multiplyMatrices(invRoot, obj.matrixWorld); return tfFromMatrix(relM, out); };

  rig.update = (dt, s) => {
    dt = Math.min(dt, 0.05);
    rig.state = s;
    rig.t += dt;
    rig.fireT += dt;
    const adsIn = clamp(s.ads || 0, 0, 1);
    // --- recoil springs (sub-stepped)
    const Rc = rig.rec;
    const k = spec.recoilK ?? 220, c = 2 * Math.sqrt(k) * (spec.recoilDamp ?? 0.72);
    const n = Math.max(1, Math.ceil(dt * 240)), h = dt / n;
    for (let i = 0; i < n; i++) {
      Rc.vz += (-k * Rc.z - c * Rc.vz) * h; Rc.z += Rc.vz * h;
      Rc.vrx += (-k * Rc.rx - c * Rc.vrx) * h; Rc.rx += Rc.vrx * h;
      Rc.vrz += (-k * Rc.rz - c * Rc.vrz) * h; Rc.rz += Rc.vrz * h;
      Rc.vry += (-k * Rc.ry - c * Rc.vry) * h; Rc.ry += Rc.vry * h;
    }
    // --- equip / holster
    rig.equipT = Math.min(1, rig.equipT + dt / prof.drawTime);
    const eq = 1 - ease.back(rig.equipT);
    const hol = ease.in(clamp(s.holster || 0, 0, 1));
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

    // --- state weights (springs: fast, weighty, overshooting)
    const busy = RL.active || !!s.reloading || RL.loadK > 0.5;
    const tacOn = !!s.tacSprint && !busy;
    const sprOn = !!s.sprint && !s.tacSprint && !busy;
    W.ads.step(dt, adsIn, 30 / Math.sqrt(sw), 0.74);
    const ads = clamp(W.ads.x, 0, 1.04);
    const hk = 1 - Math.min(1, ads);
    W.spr.step(dt, sprOn ? 1 : 0, sprOn ? 13 / sw : 4.8 / prof.sprintOutTime, sprOn ? 0.58 : 0.74);
    W.tac.step(dt, tacOn ? 1 : 0, tacOn ? 15 / sw : 4.8 / prof.tacSprintOutTime, tacOn ? 0.46 : 0.68);
    W.slide.step(dt, clamp(+s.slide || 0, 0, 1), 15, 0.62);
    const wall = s.wallDist ?? 99;
    const lowT = clamp((reach * (1 - ads * 0.35) - wall) / (reach * 0.5), 0, 1);
    W.low.step(dt, lowT, 11, 0.8);
    rig.lowerK = W.low.x;
    W.cr.step(dt, clamp(+s.crouch || 0, 0, 1), 10, 0.85);
    // inspect timeline
    if (s.inspect && !rig.inspecting) { rig.inspecting = true; rig.inspectT = 0; }
    if (!s.inspect) rig.inspecting = false;
    if (rig.inspecting) {
      rig.inspectT += dt / prof.inspectTime;
      const it = Math.min(1, rig.inspectT);
      const tr = prof.inspect;
      // sample keyframes [t, dp, dr, lf]
      let i = 1; while (i < tr.length - 1 && tr[i][0] < it) i++;
      const a = tr[i - 1], b = tr[i], u = ease.io(clamp((it - a[0]) / Math.max(1e-6, b[0] - a[0]), 0, 1));
      for (let j = 0; j < 3; j++) { ins.p[j] = a[1][j] + (b[1][j] - a[1][j]) * u; ins.r[j] = a[2][j] + (b[2][j] - a[2][j]) * u; }
      ins.lf = a[3] + (b[3] - a[3]) * u;
    }
    W.ins.step(dt, rig.inspecting && rig.inspectT < 1 ? 1 : 0, 16, 0.8);
    const iw = W.ins.x;
    // left hand released from the gun (tac sprint arm pump, pistol sprint, pistol inspect)
    const freeT = adsIn > 0.3 || busy ? 0 : Math.max(tacOn ? prof.tacFreeL : 0, sprOn ? prof.sprintFreeL : 0, rig.inspecting ? ins.lf : 0);
    W.free.step(dt, freeT, tacOn ? 18 : 14, 0.82);
    const lf = clamp(W.free.x, 0, 1);

    // --- locomotion: stride phase from speed (or the player's own step phase)
    const speed = s.speed ?? (s.moveSpeed01 || 0) * 8.4;
    const grounded = s.grounded !== false;
    if (typeof s.bobPhase === 'number') phase = s.bobPhase;
    else if (grounded && speed > 0.3) phase += dt * Math.PI * (1.5 + speed * 0.3) * prof.stride;
    const mv = clamp(speed / 7, 0, 1.4) * (grounded ? 1 : 0.25) * (1 - clamp(+s.slide || 0, 0, 1) * 0.85);
    const sp = Math.sin(phase), cp = Math.cos(phase), s2 = Math.sin(phase * 2);
    // jump / land impulses
    const jumping = !!s.jumping || (!grounded && wasGrounded);
    if (jumping && !wasJumping) jump.kick(0, -0.22, -1.1);
    wasJumping = jumping;
    if (grounded && !wasGrounded) { const f = clamp(s.landImpulse || 6, 2, 20); jump.kick(0.0, -0.05 - f * 0.028, -0.6 - f * 0.11); }
    if (s.landImpulse > 0 && grounded && wasGrounded) { const f = clamp(s.landImpulse, 2, 20); jump.kick(0, -0.04 - f * 0.024, -0.5 - f * 0.1); }
    wasGrounded = grounded;
    W.air.step(dt, grounded ? 0 : 1, 6, 0.9);
    jump.step(dt, 0, 0, 0, 13 / sw, 0.42);
    // look / strafe inertia (gun lags behind the view, overshoots, settles)
    const yr = s.lookYawRate ?? -((s.lookDX ?? s.lookDelta?.x ?? 0) * 0.0022) / Math.max(dt, 1e-3);
    const pr = s.lookPitchRate ?? -((s.lookDY ?? s.lookDelta?.y ?? 0) * 0.0022) / Math.max(dt, 1e-3);
    const ik = (1 - ads * 0.82) * (0.7 + 0.3 * wt);
    const lyT = clamp(-yr * 0.028, -0.16, 0.16) * ik, lxT = clamp(-pr * 0.022, -0.12, 0.12) * ik;
    const strafe = s.strafe || 0, fwd = s.fwd || 0;
    lag.step(dt, lxT, lyT, clamp(strafe * 0.022 + lyT * 0.5, -0.12, 0.12) * (1 - ads * 0.6), 10.5 / sw, 0.44);
    lagP.step(dt, clamp(-strafe * 0.0035, -0.03, 0.03) * (1 - ads * 0.7), 0, clamp(fwd * 0.0028, -0.025, 0.025) * (1 - ads * 0.7), 9 / sw, 0.55);

    // --- compose the gun pose (camera space, pivot = pistol grip)
    P.set(hip.x * hk + rig.adsOffset.x * ads, hip.y * hk + rig.adsOffset.y * ads, hip.z * hk + rig.adsOffset.z * ads);
    Rr.set(hipRot[0] * hk, hipRot[1] * hk, hipRot[2] * hk);
    const notAds = 1 - Math.min(1, ads);
    const wS = W.spr.x * notAds, wT = W.tac.x * notAds, wSl = W.slide.x, wL = W.low.x * (1 - ads * 0.6), wC = W.cr.x * (1 - ads * 0.7);
    add3(P, prof.sprint.dp, wS); addR(Rr, prof.sprint.dr, wS);
    // tactical sprint replaces the hip pose
    P.x += (prof.tac.p[0] - hip.x) * wT; P.y += (prof.tac.p[1] - hip.y) * wT; P.z += (prof.tac.p[2] - hip.z) * wT;
    Rr.x += (prof.tac.r[0] * D2R - hipRot[0]) * wT; Rr.y += (prof.tac.r[1] * D2R - hipRot[1]) * wT; Rr.z += (prof.tac.r[2] * D2R - hipRot[2]) * wT;
    add3(P, prof.slide.dp, wSl * (1 - ads * 0.75)); addR(Rr, prof.slide.dr, wSl * (1 - ads * 0.7));
    add3(P, prof.lower.dp, wL); addR(Rr, prof.lower.dr, wL);
    add3(P, prof.crouch.dp, wC); addR(Rr, prof.crouch.dr, wC);
    add3(P, ins.p, iw); addR(Rr, ins.r, iw);
    const dw = Math.max(eq, hol);
    add3(P, prof.draw.dp, dw); addR(Rr, prof.draw.dr, dw);
    // walk / sprint bob (stride-synced), arm pumping while sprinting
    const bobK = mv * (1 - ads * 0.86);
    const runK = Math.max(wS, wT);
    P.x += sp * 0.009 * bobK * (1 + runK * 1.2);
    P.y += -sp * sp * 0.011 * bobK * (1 + runK * 0.8) + s2 * 0.002 * runK * mv;
    Rr.x += s2 * 0.007 * bobK * (1 + runK * 2);
    Rr.y += sp * 0.012 * bobK * (1 + runK * 2.2);
    Rr.z += sp * 0.018 * bobK * (1 + runK * 1.5);
    // breathing: slow figure-eight, larger when moving; tiny while aiming
    const bt = rig.t * 1.15, bAmp = (0.0011 + 0.0004 * hk) * (1 + mv * 1.5) * (1 - wT);
    P.x += Math.sin(bt) * bAmp; P.y += Math.sin(bt * 2) * bAmp * 0.6;
    Rr.x += Math.sin(bt * 2) * bAmp * (0.6 + ads * 1.5); Rr.y += Math.sin(bt) * bAmp * (0.5 + ads * 1.8);
    // airborne: lifted and tilted, slow sway
    const air = W.air.x * notAds;
    P.y += 0.012 * air; Rr.x += 0.035 * air; Rr.z += Math.sin(rig.t * 2.3) * 0.02 * air;
    P.y += jump.y * 0.1; Rr.x += jump.z * 0.06;
    // inertia
    Rr.x += lag.x; Rr.y += lag.y; Rr.z += lag.z;
    P.x += lagP.x - lag.y * 0.05; P.y += lag.x * 0.03; P.z += lagP.z;
    // recoil
    const recK = 1 - ads * 0.45;
    P.z += Rc.z * recK; P.y += Rc.rx * 0.02;
    Rr.x += Rc.rx * recK; Rr.y += Rc.ry * recK; Rr.z += Rc.rz * recK;
    // reload choreography offsets
    P.add(rig.off.p); Rr.add(rig.off.r);
    pose.position.copy(P);
    _e.set(Rr.x, Rr.y, Rr.z, 'YXZ');
    pose.quaternion.setFromEuler(_e);

    // --- hands
    root.updateMatrixWorld(true);
    invRoot.copy(root.matrixWorld).invert();
    // right: locked to the pistol grip; trigger finger indexed along the frame unless ready to fire
    relTF(anchors.R, tfA);
    const disc = clamp(Math.max(W.spr.x, W.tac.x, iw, busy ? 1 : 0, W.low.x * 1.2 - 0.2, eq) - adsIn, 0, 1);
    blendFit(fitOut, fitR, fitRoff, disc);
    if (rig.fireT < 0.07) fitOut.ang[1] += 0.16 * (1 - rig.fireT / 0.07);
    placeHand(hands.R, tfA, fitOut, arms.R);
    // left: anchor -> reload frame -> free (arm pump)
    relTF(anchors.L, tfA);
    let wB = clamp(rig.lh.w, 0, 1);
    if (wB > 0) {
      relTF(lhParent, tfB);
      loc.p.copy(rig.lh.p); loc.q.copy(rig.lh.q);
      tfMul(tfB, loc, tfB);
    }
    blendGrip(G, fitTmp, tfA, fitL, tfB, fitLre, wB);
    if (lf > 0.001) {
      // pumping running hand (root space): swings forward/up and back/down with the stride
      const pump = runK > 0.01 ? sp : 0, amp = (0.6 + 0.4 * mv) * (wT > 0.01 ? 1 : 0.6);
      const insDrop = rig.inspecting ? ins.lf : 0;
      tfF.p.set(-0.17 + pump * 0.012 * amp, -0.235 - pump * 0.045 * amp - 0.04 * insDrop - Math.abs(cp) * 0.012 * amp, -0.42 + pump * 0.1 * amp + 0.06 * insDrop);
      _e.set(0.55 + pump * 0.35 * amp, -0.35, -1.25 - pump * 0.12, 'YXZ');
      tfF.q.setFromEuler(_e);
      blendFit(fitTmp2, fitFree, fitRelax, insDrop);
      blendGrip(G, fitTmp, G, fitTmp, tfF, fitTmp2, lf);
    }
    placeHand(hands.L, G, fitTmp, arms.L);
    // shoulders (root space), bob with the stride; trigger-side shoulder tucks in when aiming
    // (virtual shoulders: low and forward so the elbows hang down and the forearms enter from the bottom edge)
    const bobS = sp * sp * 0.012 * mv;
    shR.set(SHR[0] - 0.05 * ads, SHR[1] + 0.06 * ads - bobS, SHR[2]);
    shL.set(SHL[0] + (-0.2 - SHL[0]) * lf, SHL[1] + (-0.34 - SHL[1]) * lf - bobS, SHL[2] + (0.0 - SHL[2]) * lf);
    if (fp) {
      // the real sleeves are bulkier than the procedural ones: bring the elbows in lower so the
      // forearms rise from the bottom edge instead of covering the hands (most visible when aiming)
      const drop = fp.prep.elbowDrop * (0.45 + 0.55 * Math.min(1, ads)) * (prof.weight < 0.8 ? 1.4 : 1);
      shR.y -= drop; shL.y -= drop * (1 - lf);
    }
    solveArm(hands.R, arms.R, shR, BIAS_R);
    solveArm(hands.L, arms.L, shL, BIAS_L);
    if (fp) fp.update(hands, arms);
  };
  // place a hand: group = grip frame (root space), wrist = fit inside it
  function placeHand(hand, grip, fit, arm) {
    hand.group.position.copy(grip.p); hand.group.quaternion.copy(grip.q);
    hand.wrist.position.copy(fit.wp); hand.wrist.quaternion.copy(fit.wq);
    hand.setAngles(fit.ang);
    hand.hintNode.position.copy(fit.hint).multiplyScalar(FOREARM_LEN);
    hand.group.updateMatrixWorld(true);
  }
  // blend two (grip frame, fit) pairs so the WRIST moves on a straight path; result grip frame -> outG, fit -> outFit
  function blendGrip(outG, outFit, gA, fA, gB, fB, w) {
    if (w <= 0.0001) { if (outG !== gA) tfCopy(outG, gA); if (outFit !== fA) blendFit(outFit, fA, fA, 0); return; }
    tfMul(gA, tfFit(fA, wA), wA); tfMul(gB, tfFit(fB, wB), wB);
    tfLerp(Wt, wA, wB, w);
    tfLerp(outG, gA, gB, w);
    blendFit(outFit, fA, fB, w);
    // wrist inside the blended grip frame
    tfInvMul(outG, Wt, loc);
    outFit.wp.copy(loc.p); outFit.wq.copy(loc.q);
  }
  function solveArm(hand, arm, shoulder, bias) {
    hand.wrist.getWorldPosition(_v).applyMatrix4(invRoot);
    hand.hintNode.getWorldPosition(_v2).applyMatrix4(invRoot);
    hand.dorsalNode.getWorldPosition(_v3).applyMatrix4(invRoot);
    arm.solve(_v, _v2, _v3, shoulder, bias);
  }

  rig.fire = () => {
    const ads = rig.state?.ads || 0;
    const R = rig.rec;
    const sideRnd = Math.random() * 2 - 1;
    R.vz += rc.kick * 14 * (1 - ads * 0.3);
    R.vrx += rc.rise * 14 * (1 - ads * 0.25);
    R.vrz += rc.roll * 14 * sideRnd;
    R.vry += rc.side * 14 * sideRnd;
    if (rc.shake) { R.vry += (Math.random() * 2 - 1) * rc.shake * 14; R.vrz += (Math.random() * 2 - 1) * rc.shake * 20; }
    rig.fireT = 0;
    rig.shots++;
    flashT = spec.flash?.time ?? 0.05;
    flash.rotation.z = Math.random() * Math.PI * 2;
    const fs = 0.8 + Math.random() * 0.45;
    flash.scale.setScalar(fs);
    if (spec.casing && spec.casingOnFire !== false) rig.ejectCasing(1);
    spec.onFire?.(rig);
  };
  rig.startReload = (dur, kind) => {
    const RL = rig.reload;
    rig.reloadKind = kind || ((rig.state?.ammo ?? 0) > 0 ? 'tactical' : 'empty');
    RL.active = true; RL.el = 0; RL.dur = Math.max(0.05, dur || 1);
    rig.inspecting = false;
    reload?.start?.(rig);
  };
  rig.equip = () => {
    rig.equipT = 0; rig.reload.active = false; rig.inspecting = false;
    reload?.apply?.(rig, 1, rig.state || {}, 0); reload?.end?.(rig, true);
    for (const s of Object.values(W)) s.snap(0);
    lag.snap(); lagP.snap(); jump.snap();
  };
  rig.setLeftHand = (p, rDeg, w) => {
    rig.lh.p.set(p[0], p[1], p[2]);
    _e.set(rDeg[0] * D2R, rDeg[1] * D2R, rDeg[2] * D2R);
    rig.lh.q.setFromEuler(_e);
    rig.lh.w = w;
  };
  rig.dispose = () => {
    disposed = true;
    fp?.dispose(); fp = null;
    for (const m of Object.values(rig.glow)) m.dispose();
    if (disp) { disp.tex.dispose(); disp.mat.dispose(); disp.mesh.geometry.dispose(); }
    spec.onDispose?.(rig);
    root.removeFromParent();
  };
  spec.onInit?.(rig);
  if (armsAsset) useSkinned(armsAsset);
  else if (playerModelsEnabled()) loadArms().then(useSkinned);
  rig.update(0, { ads: 0, grounded: true });
  return rig;
}

function safePrep(asset) {
  try { return prepareArms(asset.scene); } catch { return null; }
}
const BIAS_R = new THREE.Vector3(0.55, -1, 0.1).normalize();
const BIAS_L = new THREE.Vector3(-0.5, -1, 0.25).normalize();
const _v3 = new THREE.Vector3();
// ---- tiny rigid-transform helpers {p, q}
function tf() { return { p: new THREE.Vector3(), q: new THREE.Quaternion() }; }
const _sc = new THREE.Vector3(), _iq = new THREE.Quaternion(), _tq = new THREE.Vector3();
function tfFromMatrix(m, out) { m.decompose(out.p, out.q, _sc); return out; }
function tfCopy(o, a) { o.p.copy(a.p); o.q.copy(a.q); return o; }
function tfFit(f, out) { out.p.copy(f.wp); out.q.copy(f.wq); return out; }
function tfMul(a, b, out) { _tq.copy(b.p).applyQuaternion(a.q).add(a.p); out.q.multiplyQuaternions(a.q, b.q); out.p.copy(_tq); return out; }
function tfInvMul(a, b, out) { _iq.copy(a.q).invert(); out.p.subVectors(b.p, a.p).applyQuaternion(_iq); out.q.multiplyQuaternions(_iq, b.q); return out; }
function tfLerp(out, a, b, w) { out.p.lerpVectors(a.p, b.p, w); out.q.slerpQuaternions(a.q, b.q, w); return out; }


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
