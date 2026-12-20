// Procedural armoured trooper (fallback for the Rocketbox squad-mate in soldier.js: shown while the GLB loads,
// on load failure and with ?models=proc). ~1.8 m, faces +Z, origin at the feet.
// Rig: { root, update(dt, {speed, moving, aimPitch, firing, crouch, dead, time, sprint, tacSprint, slide, air}), setWeapon(weaponId), fire(), dispose() }
// Legs: procedural walk/run cycle driven by ground speed. Arms: analytic 2-bone IK onto the held weapon.
// Upper body pitches with aimPitch; recoil spring when firing; crouch; physical-ish death fall.
// Movement poses (blended): sprint = rifle angled down across the body, both hands on it;
// tacSprint = fast cycle, rifle flipped up beside the helmet in the right hand, left arm pumping;
// slide = leaning back on one tucked leg, lead leg forward, left hand trailing on the ground,
// rifle held level one-handed (can still fire); air = knees drawn up a little.
import * as THREE from 'three';
import {
  TAU, clamp, lerp, smooth, damp, easeIn, easeOut, Parts, mat, glow, rbox, box, cyl, sphere, torus, lathe, plate, tube, capsule, prism,
  mesh, sharedGeo, group, fromTemplate, nodes, haloSprite,
} from './kit.js';

const PELVIS_Y = 0.97, THIGH = 0.44, SHIN = 0.44, UPPER = 0.29, FORE = 0.27;
const SHOULDER = [0.19, 0.25, -0.01];
const GRIP = new THREE.Vector3(0.1, 0.22, 0.2);   // right-hand grip in chest space
const VISOR = 0x48ffd0;

function bodyPart(name, parent, build, p) {
  const g = group(name, parent, p);
  const P = new Parts(0.6);
  build(P);
  g.add(P.build(mat, { name: name + 'M' }));
  return g;
}

function buildSoldier() {
  const root = new THREE.Group();
  const body = group('body', root);
  const pelvis = bodyPart('pelvis', body, (P) => {
    P.add('fabric', capsule(0.135, 0.12, 4, 12), { r: [0, 0, Math.PI / 2], s: [1, 1, 0.82], p: [0, -0.04, 0] });
    P.add('dark', cyl(0.175, 0.17, 0.07, 16), { p: [0, 0.04, 0], s: [1, 1, 0.8] });
    P.add('steel', rbox(0.06, 0.045, 0.02, 0.008), { p: [0, 0.04, 0.142] });
    P.add('armorTrooper', plate(0.16, 0.17, 0.03, 0.05), { p: [0, -0.07, 0.125], r: [0.12, 0, 0] });
    for (const sx of [-1, 1]) {
      P.add('olive', rbox(0.08, 0.1, 0.06, 0.015), { p: [sx * 0.14, 0.0, 0.08], r: [0, sx * 0.5, 0] });
      P.add('tan', rbox(0.07, 0.11, 0.05, 0.015), { p: [sx * 0.16, -0.01, -0.06], r: [0, -sx * 0.6, 0] });
    }
    P.add('olive', rbox(0.16, 0.09, 0.06, 0.015), { p: [0, 0.0, -0.13] });
  }, [0, PELVIS_Y, 0]);
  // legs
  for (const sx of [-1, 1]) {
    const side = sx < 0 ? 'L' : 'R';
    const thigh = bodyPart('thigh' + side, pelvis, (P) => {
      P.add('fabric', capsule(0.08, 0.3, 4, 10), { p: [0, -0.21, 0] });
      P.add('armorTrooper', plate(0.13, 0.2, 0.03, 0.04), { p: [0, -0.18, 0.075], r: [-0.05, 0, 0] });
      if (sx > 0) { P.add('dark', rbox(0.06, 0.18, 0.1, 0.02), { p: [0.085, -0.17, 0.0] }); P.add('dark', box(0.02, 0.03, 0.2), { p: [0, -0.1, 0], r: [0, 0, 0] }); }
      else P.add('olive', rbox(0.06, 0.12, 0.1, 0.02), { p: [-0.085, -0.2, 0.0] });
    }, [sx * 0.1, -0.06, 0]);
    const shin = bodyPart('shin' + side, thigh, (P) => {
      P.add('fabric', capsule(0.064, 0.32, 4, 10), { p: [0, -0.2, 0] });
      P.add('armorTrooper', sphere(0.075, 12, 8), { p: [0, -0.01, 0.045], s: [1, 1.1, 0.75] });
      P.add('armorTrooper', plate(0.1, 0.24, 0.025, 0.03), { p: [0, -0.2, 0.06], r: [0.04, 0, 0] });
      P.add('dark', cyl(0.074, 0.078, 0.1, 12), { p: [0, -0.37, 0.0] });
    }, [0, -THIGH, 0]);
    bodyPart('foot' + side, shin, (P) => {
      P.add('dark', rbox(0.11, 0.1, 0.25, 0.035), { p: [0, -0.035, 0.05] });
      P.add('rubber', rbox(0.115, 0.03, 0.27, 0.012), { p: [0, -0.075, 0.05] });
      P.add('dark', rbox(0.1, 0.06, 0.08, 0.02), { p: [0, 0.03, -0.02] });
    }, [0, -SHIN, 0]);
  }
  const spine = bodyPart('spine', pelvis, (P) => {
    P.add('fabric', capsule(0.14, 0.12, 4, 12), { p: [0, 0.08, 0], s: [1.08, 1, 0.8] });
    P.add('olive', cyl(0.16, 0.155, 0.12, 16), { p: [0, 0.1, 0], s: [1.02, 1, 0.82] });
    P.add('dark', cyl(0.163, 0.163, 0.02, 16), { p: [0, 0.05, 0], s: [1.02, 1, 0.82] });
  }, [0, 0.1, 0]);
  const chest = bodyPart('chest', spine, (P) => {
    P.add('fabric', capsule(0.16, 0.14, 4, 14), { p: [0, 0.13, 0], s: [1.08, 1, 0.72] });
    // plate carrier
    P.add('armorTrooper', prism([[-0.15, -0.02], [0.15, -0.02], [0.17, 0.18], [0.12, 0.3], [-0.12, 0.3], [-0.17, 0.18]], 0.05, 0.015), { p: [0, 0.0, 0.12] });
    P.add('armorTrooper', prism([[-0.16, -0.02], [0.16, -0.02], [0.17, 0.26], [0.12, 0.3], [-0.12, 0.3], [-0.17, 0.26]], 0.05, 0.015), { p: [0, 0.0, -0.13] });
    P.add('olive', rbox(0.36, 0.12, 0.24, 0.03), { p: [0, 0.04, -0.005] });
    for (let k = 0; k < 3; k++) P.add('olive', rbox(0.075, 0.11, 0.05, 0.012), { p: [-0.09 + k * 0.09, 0.02, 0.165] });
    P.add('tan', rbox(0.07, 0.09, 0.04, 0.012), { p: [0.1, 0.17, 0.16] });
    P.add('dark', rbox(0.05, 0.08, 0.035, 0.01), { p: [-0.1, 0.18, 0.16] });
    for (const sx of [-1, 1]) P.add('dark', rbox(0.05, 0.02, 0.27, 0.008), { p: [sx * 0.11, 0.31, 0.0] });
    P.add('dark', torus(0.085, 0.03, 6, 16), { p: [0, 0.31, 0.0], r: [Math.PI / 2, 0, 0] });
    // backpack
    P.add('olive', rbox(0.32, 0.38, 0.16, 0.04), { p: [0, 0.14, -0.24] });
    P.add('tan', rbox(0.26, 0.14, 0.06, 0.02), { p: [0, 0.05, -0.33] });
    P.add('dark', cyl(0.06, 0.06, 0.34, 12), { p: [0, 0.37, -0.23], r: [0, 0, Math.PI / 2] });
    P.add('gunmetal', rbox(0.1, 0.16, 0.06, 0.015), { p: [0.13, 0.2, -0.33] });
    P.add('steel', cyl(0.004, 0.006, 0.42, 4), { p: [0.13, 0.48, -0.32], r: [-0.15, 0, 0] });
    P.add('rubber', tube([[0.13, 0.3, -0.32], [0.2, 0.33, -0.2], [0.17, 0.38, -0.05], [0.12, 0.46, 0.0]], 0.012, 12, 5));
  }, [0, 0.17, 0]);
  chest.add(mesh(sharedGeo(box(0.03, 0.012, 0.01)), glow('trooperTag', 0x4dff8a, 4), { p: [0.1, 0.235, 0.183], shadows: false, name: 'tag' }));
  chest.add(mesh(sharedGeo(sphere(0.012, 6, 5)), glow('trooperTag', 0x4dff8a, 4), { p: [0.13, 0.6, -0.34], shadows: false }));
  // head
  const neck = group('neck', chest, [0, 0.34, 0.0]);
  const head = bodyPart('head', neck, (P) => {
    P.add('fabricDark', capsule(0.05, 0.06, 3, 8), { p: [0, 0.03, 0] });
    P.add('dark', sphere(0.105, 14, 10), { p: [0, 0.14, 0.01], s: [0.95, 1.05, 1.05] });
    P.add('armorTrooper', sphere(0.135, 20, 12, ), { p: [0, 0.17, -0.005], s: [1, 0.92, 1.1] });
    P.add('armorTrooper', lathe([[0.14, -0.005], [0.15, 0.0], [0.15, 0.02], [0.13, 0.03]], 20), { p: [0, 0.12, -0.015], s: [1, 1, 1.12] });
    P.add('dark', rbox(0.2, 0.08, 0.07, 0.03), { p: [0, 0.08, 0.1] });
    for (const sx of [-1, 1]) {
      P.add('gunmetal', cyl(0.045, 0.045, 0.04, 12), { p: [sx * 0.13, 0.14, 0.0], r: [0, 0, Math.PI / 2] });
      P.add('gunmetal', rbox(0.02, 0.025, 0.12, 0.006), { p: [sx * 0.145, 0.19, -0.02] });
    }
    P.add('gunmetal', rbox(0.035, 0.03, 0.05, 0.01), { p: [0.09, 0.27, 0.03] });
    P.add('steel', cyl(0.003, 0.004, 0.18, 4), { p: [-0.1, 0.3, -0.08], r: [-0.3, 0, 0] });
  }, [0, 0.0, 0]);
  const visorMat = new THREE.MeshStandardMaterial({ color: 0x0b1816, metalness: 0.6, roughness: 0.12, emissive: new THREE.Color(VISOR), emissiveIntensity: 0.35 });
  visorMat.userData.shared = true;
  const vg = new THREE.SphereGeometry(0.14, 20, 10, -0.95, 1.9, 1.25, 0.5);
  head.add(mesh(sharedGeo(vg), visorMat, { p: [0, 0.165, 0.0], s: [1.0, 1.0, 1.05], shadows: false, name: 'visor' }));
  head.add(mesh(sharedGeo(box(0.16, 0.008, 0.01)), glow('visorLine', VISOR, 3), { p: [0, 0.165, 0.142], shadows: false }));
  head.add(mesh(sharedGeo(cyl(0.012, 0.012, 0.01, 8)), glow('helmetLamp', 0xd8fff4, 5), { p: [0.09, 0.27, 0.058], r: [Math.PI / 2, 0, 0], shadows: false }));
  // arms
  for (const sx of [-1, 1]) {
    const side = sx < 0 ? 'L' : 'R';
    const sh = bodyPart('upper' + side, chest, (P) => {
      P.add('fabric', capsule(0.055, 0.2, 4, 10), { p: [0, -0.15, 0] });
      P.add('armorTrooper', sphere(0.085, 14, 10, ), { p: [sx * 0.015, -0.02, 0], s: [1.05, 0.8, 1.1] });
      P.add('armorTrooper', plate(0.08, 0.1, 0.02, 0.025), { p: [sx * 0.05, -0.12, 0], r: [0, sx * Math.PI / 2, 0] });
    }, [sx * SHOULDER[0], SHOULDER[1], SHOULDER[2]]);
    const el = bodyPart('fore' + side, sh, (P) => {
      P.add('fabric', capsule(0.05, 0.17, 4, 10), { p: [0, -0.13, 0] });
      P.add('armorTrooper', rbox(0.085, 0.14, 0.09, 0.025), { p: [0, -0.15, 0.0] });
      P.add('dark', sphere(0.048, 10, 8), { p: [0, 0, 0] });
    }, [0, -UPPER, 0]);
    bodyPart('hand' + side, el, (P) => {
      P.add('dark', rbox(0.075, 0.1, 0.045, 0.018), { p: [0, -0.04, 0] });
      P.add('dark', rbox(0.025, 0.06, 0.03, 0.01), { p: [sx * -0.04, -0.03, 0.02], r: [0, 0, sx * 0.4] });
    }, [0, -FORE, 0]);
  }
  group('gunMount', chest, [GRIP.x, GRIP.y, GRIP.z]);
  return root;
}

// fallback rifle (visible until/unless the real weapon model loads)
function buildRifle() {
  const P = new Parts(0.3);
  P.add('gunmetal', rbox(0.05, 0.08, 0.34, 0.01), { p: [0, 0.03, 0.08] });
  P.add('dark', rbox(0.04, 0.1, 0.05, 0.01), { p: [0, -0.04, 0.0], r: [-0.25, 0, 0] });
  P.add('dark', rbox(0.035, 0.13, 0.06, 0.01), { p: [0, -0.05, 0.12], r: [0.15, 0, 0] });
  P.add('dark', rbox(0.045, 0.06, 0.22, 0.012), { p: [0, 0.02, -0.16] });
  P.add('olive', rbox(0.055, 0.06, 0.22, 0.012), { p: [0, 0.03, 0.34] });
  P.add('gunmetal', cyl(0.012, 0.012, 0.3, 8), { p: [0, 0.04, 0.55], r: [Math.PI / 2, 0, 0] });
  P.add('gunmetal', rbox(0.03, 0.04, 0.1, 0.008), { p: [0, 0.09, 0.08] });
  const g = P.build(mat, { name: 'rifle' });
  g.userData.length = 0.85;
  return g;
}

let WEAPONS_MOD = null;
function loadWeapons() {
  if (!WEAPONS_MOD) WEAPONS_MOD = import('../weapons.js').catch((e) => { console.warn('[props] weapons module unavailable for soldier', e); return null; });
  return WEAPONS_MOD;
}

// ------------------------------------------------------------------ IK
const _S = new THREE.Vector3(), _T = new THREE.Vector3(), _D = new THREE.Vector3(), _B = new THREE.Vector3(), _U = new THREE.Vector3(), _E = new THREE.Vector3(), _F = new THREE.Vector3();
const _q = new THREE.Quaternion(), _qi = new THREE.Quaternion(), DOWN = new THREE.Vector3(0, -1, 0);
/** Two-bone IK in the parent (chest) space. Bones point along -Y at rest. */
function solveArm(upper, fore, target, pole) {
  _S.copy(upper.position);
  _D.subVectors(target, _S);
  let d = _D.length();
  const maxD = (UPPER + FORE) * 0.999;
  if (d > maxD) { _D.multiplyScalar(maxD / d); d = maxD; }
  d = Math.max(d, 0.08);
  _D.normalize();
  const cosA = clamp((UPPER * UPPER + d * d - FORE * FORE) / (2 * UPPER * d), -1, 1);
  const sinA = Math.sqrt(1 - cosA * cosA);
  _B.copy(pole).addScaledVector(_D, -pole.dot(_D)).normalize();
  _U.copy(_D).multiplyScalar(cosA).addScaledVector(_B, sinA).normalize();
  upper.quaternion.setFromUnitVectors(DOWN, _U);
  _E.copy(_S).addScaledVector(_U, UPPER);
  _T.copy(_S).addScaledVector(_D, d);
  _F.subVectors(_T, _E).normalize();
  _qi.copy(upper.quaternion).invert();
  _F.applyQuaternion(_qi);
  fore.quaternion.setFromUnitVectors(DOWN, _F);
}

const POLE_R = new THREE.Vector3(1, -1.2, -0.4).normalize();
const POLE_L = new THREE.Vector3(-1, -1.3, -0.1).normalize();
const _tR = new THREE.Vector3(), _tL = new THREE.Vector3(), _hq = new THREE.Quaternion(), _hq2 = new THREE.Quaternion();
const HAND_Q = new THREE.Quaternion().setFromEuler(new THREE.Euler(Math.PI / 2 - 0.15, 0, 0)); // fingers forward along the grip

export function procSoldier() {
  const root = fromTemplate('soldier', buildSoldier);
  const N = nodes(root);
  const gunMount = N.gunMount;
  let gun = buildRifle(), gunId = null, gunLen = 0.85, loadToken = 0;
  gunMount.add(gun);
  const flash = haloSprite('trooperFlash', 0xffc070, 2.2, 0.35);
  flash.visible = false;
  gunMount.add(flash);
  const legs = { L: [N.thighL, N.shinL, N.footL], R: [N.thighR, N.shinR, N.footR] };
  let phase = 0, t = 0, crouchK = 0, moveK = 0, speedS = 0, kick = 0, kickV = 0, fireCd = 0, wasFiring = false, deadT = -1, flashT = 0;
  let aim = 0, sprintK = 0, tacK = 0, slideK = 0, airK = 0;
  const leftOff = new THREE.Vector3(-0.02, 0.0, 0.26);

  function setGun(model, id) {
    if (gun) gunMount.remove(gun);
    gun = model; gunId = id;
    gunLen = model.userData.length || 0.8;
    gunMount.add(gun);
    // short weapons: support hand cups the grip hand
    if (gunLen < 0.5) leftOff.set(-0.035, -0.05, 0.035); else leftOff.set(-0.02, 0.0, Math.min(0.3, gunLen * 0.32));
    flash.position.set(0, 0.04, gunLen * 0.78);
  }

  return {
    root,
    setWeapon(id) {
      if (!id || id === gunId) return;
      gunId = id;
      const token = ++loadToken;
      loadWeapons().then((m) => {
        if (token !== loadToken || !m?.createWorldWeaponModel) return;
        try { const g = m.createWorldWeaponModel(id); if (g) setGun(g, id); } catch (e) { console.warn('[props] soldier weapon', id, e); }
      });
    },
    fire() { kick = 1; kickV = 0; flashT = 0.05; },
    update(dt, s = {}) {
      t += dt;
      const time = s.time ?? t;
      const speed = s.moving ? Math.max(0, s.speed || 0) : 0;
      speedS = damp(speedS, speed, 10, dt);
      moveK = damp(moveK, speed > 0.3 ? 1 : 0, 8, dt);
      crouchK = damp(crouchK, s.crouch ? 1 : 0, 10, dt);
      aim = damp(aim, clamp(s.aimPitch || 0, -1.3, 1.3), 14, dt);
      const alive = !s.dead;
      slideK = damp(slideK, alive && s.slide ? 1 : 0, s.slide ? 12 : 7, dt);
      tacK = damp(tacK, alive && s.tacSprint && !s.slide && !s.firing ? 1 : 0, 9, dt);
      sprintK = damp(sprintK, alive && s.sprint && !s.tacSprint && !s.slide && !s.firing ? 1 : 0, 9, dt);
      airK = damp(airK, alive && s.air && !s.slide ? 1 : 0, 8, dt);
      const freeK = Math.max(tacK, slideK);   // left hand off the rifle
      // firing: kick on rising edge, then at ~10 Hz while held
      fireCd -= dt;
      if (s.firing && !s.dead && (!wasFiring || fireCd <= 0)) { this.fire(); fireCd = 0.1; }
      wasFiring = !!s.firing;
      kickV += (-kick * 320 - kickV * 26) * dt; kick += kickV * dt;
      flashT -= dt; flash.visible = flashT > 0; if (flash.visible) flash.material.rotation = Math.random() * TAU;

      if (s.dead) { if (deadT < 0) deadT = 0; deadT += dt; } else deadT = -1;

      // --- legs: walk / run cycle
      const sp = speedS;
      const stride = 0.62 + clamp(sp, 0, 7) * 0.1;
      phase += dt * (sp / stride) * Math.PI * moveK + dt * 0.0;
      const run = smooth((sp - 3) / 2);
      const amp = clamp(0.18 + sp * 0.1, 0, 0.8 + tacK * 0.15) * moveK * (1 - crouchK * 0.4) * (1 - slideK) * (1 - airK * 0.6);
      for (const side of SIDES) {
        const [th, sh, ft] = legs[side];
        const ph = phase + (side === 'L' ? 0 : Math.PI);
        const sw = Math.sin(ph), cs = Math.cos(ph);
        let thigh = -amp * sw;
        let knee = (0.12 + run * 0.15) * moveK + Math.max(0, cs) ** 1.5 * (0.45 + run * 0.55) * moveK * (amp / 0.8 + 0.3);
        let foot = -(thigh + knee) * 0.7 + Math.max(0, -cs) * 0.25 * moveK;
        // crouch pose (one knee forward)
        const ct = side === 'L' ? -1.15 : -0.55, ck = side === 'L' ? 1.75 : 1.95;
        thigh = lerp(thigh, ct + thigh * 0.4, crouchK);
        knee = lerp(knee, ck + knee * 0.3, crouchK);
        foot = lerp(foot, -(ct + ck) + (side === 'R' ? 0.45 : 0), crouchK);
        // airborne: knees drawn up
        thigh = lerp(thigh, side === 'L' ? -0.75 : -0.35, airK * 0.7);
        knee = lerp(knee, side === 'L' ? 1.2 : 0.9, airK * 0.7);
        // slide: lead (right) leg out in front, left leg folded under and splayed (pelvis leans back 0.3)
        thigh = lerp(thigh, side === 'R' ? -0.98 : -0.62, slideK);
        knee = lerp(knee, side === 'R' ? 0.22 : 2.4, slideK);
        foot = lerp(foot, side === 'R' ? 0.1 : -0.45, slideK);
        th.rotation.set(thigh, 0, (side === 'L' ? -0.03 : 0.03) + (side === 'L' ? -0.38 : 0.06) * slideK);
        sh.rotation.x = knee;
        ft.rotation.x = foot;
      }
      const pelvis = N.pelvis;
      const bob = moveK * (0.012 + run * 0.03) * Math.cos(phase * 2);
      const idleBreath = Math.sin(time * 1.8) * 0.006 * (1 - moveK);
      pelvis.position.y = lerp(lerp(PELVIS_Y - 0.02 * moveK, 0.6, crouchK) + bob + idleBreath, 0.36, slideK) + airK * 0.04;
      pelvis.position.x = Math.sin(phase) * 0.02 * moveK;
      pelvis.position.z = lerp(0, -0.05, crouchK) - 0.06 * slideK;
      const sway = 1 - slideK;
      pelvis.rotation.set(-0.3 * slideK, Math.sin(phase) * (0.1 + tacK * 0.05) * moveK * sway, Math.sin(phase) * 0.03 * moveK * sway);
      // --- upper body: lean + aim
      const lean = 0.05 * moveK + run * 0.18 + crouchK * 0.15 + sprintK * 0.08 + tacK * 0.12;
      N.spine.rotation.set(lean - aim * 0.35 - 0.32 * slideK, -pelvis.rotation.y * 0.8, -pelvis.rotation.z + 0.2 * slideK);
      N.chest.rotation.set(-aim * 0.45 * (1 - tacK * 0.6) - kick * 0.05 + Math.sin(time * 1.8) * 0.01, -0.12 * (1 - tacK), 0);
      N.neck.rotation.set(-aim * 0.2 - lean * 0.6 + kick * 0.03 + 0.5 * slideK, 0.12 * (1 - tacK), 0);
      // rifle: hip/aim → low-ready across the body (sprint) → up beside the helmet (tac-sprint) → level, one hand (slide)
      const runDown = run * (1 - (s.firing ? 1 : 0)) * (1 - sprintK) * (1 - tacK) * (1 - slideK);
      let gx = GRIP.x, gy = GRIP.y - run * 0.04, gz = GRIP.z - kick * 0.05;
      let rx = -kick * 0.08 + runDown * 0.35, ry = 0.1 + runDown * 0.25, rz = runDown * 0.3;
      gx = lerp(gx, 0.02, sprintK); gy = lerp(gy, 0.12, sprintK); gz = lerp(gz, 0.2, sprintK);
      rx = lerp(rx, 0.62, sprintK); ry = lerp(ry, 0.62, sprintK); rz = lerp(rz, 0.55, sprintK);
      const pump = Math.sin(phase) * 0.025 * tacK;
      gx = lerp(gx, 0.23, tacK); gy = lerp(gy, 0.24 + pump, tacK); gz = lerp(gz, 0.1, tacK);
      rx = lerp(rx, -1.85, tacK); ry = lerp(ry, 0.2, tacK); rz = lerp(rz, -0.34, tacK);
      gx = lerp(gx, 0.13, slideK); gy = lerp(gy, 0.2, slideK); gz = lerp(gz, 0.24 - kick * 0.05, slideK);
      rx = lerp(rx, 0.55 - kick * 0.08, slideK); ry = lerp(ry, 0.06, slideK); rz = lerp(rz, 0.0, slideK);
      gunMount.position.set(gx, gy, gz);
      gunMount.rotation.set(rx, ry, rz);
      // --- arms IK onto the weapon (left hand leaves it for tac-sprint / slide)
      gunMount.updateMatrix();
      _tR.set(0, -0.02, 0).applyMatrix4(gunMount.matrix);
      _tL.copy(leftOff).applyMatrix4(gunMount.matrix);
      if (slideK > 0.01) {
        // left hand trails on the ground beside the hip: target in root space → chest space
        N.chest.updateWorldMatrix(true, false);
        _m.copy(N.chest.matrixWorld).invert();
        _tG.set(-0.4, 0.06, -0.06).applyMatrix4(root.matrixWorld).applyMatrix4(_m);
        _tL.lerp(_tG, slideK);
      }
      solveArm(N.upperR, N.foreR, _tR, POLE_R);
      solveArm(N.upperL, N.foreL, _tL, POLE_L);
      if (tacK > 0.01) {
        // free left arm pumps opposite the right leg
        const sw = Math.sin(phase);
        _q.setFromEuler(_eul.set(0.25 + sw * 0.85 * moveK, 0, -0.12));
        N.upperL.quaternion.slerp(_q, tacK);
        _q.setFromEuler(_eul.set(-1.45 + Math.min(0, sw) * 0.35, 0, 0));
        N.foreL.quaternion.slerp(_q, tacK);
      }
      for (const side of SIDES) {
        // hand orientation follows the gun
        _hq.copy(N['upper' + side].quaternion).multiply(N['fore' + side].quaternion).invert();
        _hq2.copy(gunMount.quaternion).multiply(HAND_Q);
        N['hand' + side].quaternion.copy(_hq).multiply(_hq2);
      }
      if (freeK > 0.01) N.handL.quaternion.slerp(_q.set(0, 0, 0, 1), freeK);   // free hand: in line with the forearm
      // --- death: knees buckle, topple backwards, arms go limp
      const body = N.body;
      if (deadT >= 0) {
        const kb = easeOut(deadT / 0.35), kf = easeIn(clamp((deadT - 0.15) / 0.6, 0, 1));
        const settle = Math.sin(clamp((deadT - 0.75) / 0.25, 0, 1) * Math.PI) * 0.05;
        pelvis.position.y -= 0.25 * kb;
        for (const side of SIDES) { legs[side][0].rotation.x = lerp(legs[side][0].rotation.x, side === 'L' ? -0.9 : -0.3, kb); legs[side][1].rotation.x = lerp(legs[side][1].rotation.x, side === 'L' ? 1.2 : 0.5, kb); }
        body.rotation.x = -1.45 * kf;
        body.position.set(0, 0.16 * kf + settle, -0.25 * kf);
        N.spine.rotation.x = lerp(N.spine.rotation.x, 0.25, kf);
        N.neck.rotation.x = lerp(N.neck.rotation.x, -0.4, kf);
        const limp = smooth((deadT - 0.3) / 0.5);
        N.upperR.quaternion.slerp(_q.setFromEuler(_eul.set(-2.6, 0, 0.9)), limp);
        N.upperL.quaternion.slerp(_q.setFromEuler(_eul.set(-2.4, 0, -1.0)), limp);
        N.foreR.quaternion.slerp(_q.set(0, 0, 0, 1), limp);
        N.foreL.quaternion.slerp(_q.setFromEuler(_eul.set(-0.6, 0, 0)), limp);
        gunMount.visible = deadT < 0.5;
      } else {
        body.rotation.x = 0; body.position.set(0, 0, 0);
        gunMount.visible = true;
      }
    },
    dispose() { /* geometry & materials are shared; weapon clones share theirs */ },
  };
}
const _eul = new THREE.Euler();
const _m = new THREE.Matrix4(), _tG = new THREE.Vector3();
const SIDES = ['L', 'R'];
