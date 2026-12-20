// Procedural armoured robot trooper: the default co-op squad-mate (soldier.js). The realistic Rocketbox
// soldier only replaces it with ?models=real. ~1.8 m, faces +Z, origin at the feet.
// Rig: { root, update(dt, s), setWeapon(weaponId), fire(), dispose() }
//   s = {speed, moving, moveYaw, aimPitch, firing, crouch, dead, time, sprint, tacSprint, slide, air, hp01}
// opts.accent: hex colour of the glow trim / visor / core (per player; default teal).
//
// Look: angular helmet with a glowing T-visor + scanner sweep, layered pauldrons, faceted gauntlets and shins,
// exposed mechanical waist, chest reactor core, power pack with twin thrusters (fire when airborne, sliding,
// sprinting), accent light strips.
// Motion: procedural walk/run cycle with directional legs (strafe / backpedal: hips turn toward travel, the
// torso keeps the aim), planted feet + step-to-turn when idle, lean into acceleration and bank into turns,
// landing squash, hit flinch with sparks (hp01 drop), idle fidgets (look-around, weapon check), boot-up on
// spawn, firing recoil through the shoulders, and a shutdown death (visor flickers out, sparks, knees buckle,
// topple). Arms: analytic 2-bone IK onto the held weapon.
import * as THREE from 'three';
import {
  TAU, clamp, lerp, smooth, damp, easeIn, easeOut, Parts, mat, glow, rbox, box, cyl, sphere, torus, lathe, plate, tube, capsule, prism,
  mesh, sharedGeo, group, fromTemplate, nodes, haloSprite, additiveMat, noise1,
} from './kit.js';

const PELVIS_Y = 0.97, THIGH = 0.44, SHIN = 0.44, UPPER = 0.29, FORE = 0.27;
const SHOULDER = [0.2, 0.25, -0.01];
const GRIP = new THREE.Vector3(0.1, 0.22, 0.2);   // right-hand grip in chest space
const DEFAULT_ACCENT = 0x48ffd0;
/** Player accent colours (Avatars picks one per pid). */
export const TROOPER_ACCENTS = [0x48ffd0, 0xffa630, 0x5aa8ff, 0xff4f9a, 0xb4ff3c, 0xc48bff];

// 'accent' / 'accentDim' slots are placeholders swapped per instance for the player's accent glow
const PLACEHOLDER = { accent: null, accentDim: null };
function partMat(slot) {
  if (slot === 'accent' || slot === 'accentDim') return (PLACEHOLDER[slot] ||= glow('trooperAccent_' + slot, DEFAULT_ACCENT, slot === 'accent' ? 3 : 1.1));
  return mat(slot);
}
function bodyPart(name, parent, build, p) {
  const g = group(name, parent, p);
  const P = new Parts(0.6);
  build(P);
  g.add(P.build(partMat, { name: name + 'M' }));
  return g;
}
const hex = (r, h, r2 = r) => cyl(r2, r, h, 6);    // faceted (hexagonal) armour shell

function buildSoldier() {
  const root = new THREE.Group();
  const body = group('body', root);
  // ---------------------------------------------------------------- pelvis + hip skirt
  const pelvis = bodyPart('pelvis', body, (P) => {
    P.add('gunmetal', capsule(0.12, 0.12, 4, 10), { r: [0, 0, Math.PI / 2], s: [1, 1, 0.8], p: [0, -0.04, 0] });
    P.add('dark', cyl(0.17, 0.165, 0.07, 8), { p: [0, 0.04, 0], s: [1, 1, 0.78] });
    P.add('accent', cyl(0.172, 0.172, 0.008, 8), { p: [0, 0.02, 0], s: [1, 1, 0.78] });
    P.add('armorTrooper', prism([[-0.09, 0.05], [0.09, 0.05], [0.06, -0.12], [-0.06, -0.12]], 0.03, 0.01), { p: [0, -0.03, 0.12], r: [0.12, 0, 0] });
    P.add('gunmetal', rbox(0.05, 0.035, 0.02, 0.008), { p: [0, 0.04, 0.142] });
    for (const sx of [-1, 1]) {
      P.add('armorTrooper', plate(0.1, 0.15, 0.025, 0.035), { p: [sx * 0.16, -0.06, 0.02], r: [0.05, sx * 1.35, sx * 0.12] });
      P.add('accentDim', box(0.006, 0.1, 0.012), { p: [sx * 0.178, -0.06, 0.02], r: [0, sx * 1.35, sx * 0.12] });
      P.add('olive', rbox(0.07, 0.09, 0.05, 0.015), { p: [sx * 0.13, 0.0, -0.1], r: [0, -sx * 0.6, 0] });
    }
    P.add('armorTrooper', plate(0.2, 0.13, 0.025, 0.04), { p: [0, -0.06, -0.13], r: [-0.12, 0, 0] });
  }, [0, PELVIS_Y, 0]);
  // ---------------------------------------------------------------- legs
  for (const sx of [-1, 1]) {
    const side = sx < 0 ? 'L' : 'R';
    const thigh = bodyPart('thigh' + side, pelvis, (P) => {
      P.add('gunmetal', sphere(0.075, 10, 8), { p: [0, 0, 0] });
      P.add('dark', capsule(0.078, 0.28, 4, 8), { p: [0, -0.21, 0] });
      P.add('armorTrooper', plate(0.12, 0.22, 0.025, 0.04), { p: [0, -0.2, -0.075], r: [0.05, Math.PI, 0] });
      P.add('armorTrooper', hex(0.085, 0.27, 0.095), { p: [0, -0.18, 0.012], s: [1, 1, 0.92] });
      P.add('accentDim', box(0.012, 0.18, 0.008), { p: [sx * 0.05, -0.18, 0.09] });
      P.add('gunmetal', cyl(0.016, 0.016, 0.22, 8), { p: [sx * 0.075, -0.25, -0.05], r: [0.12, 0, 0] });
      P.add('steel', cyl(0.01, 0.01, 0.16, 6), { p: [sx * 0.075, -0.38, -0.07], r: [0.12, 0, 0] });
      if (sx > 0) P.add('dark', rbox(0.05, 0.14, 0.09, 0.02), { p: [0.095, -0.15, 0.0] });
    }, [sx * 0.1, -0.06, 0]);
    const shin = bodyPart('shin' + side, thigh, (P) => {
      P.add('gunmetal', sphere(0.06, 10, 8), { p: [0, 0, 0] });
      P.add('dark', capsule(0.064, 0.3, 4, 8), { p: [0, -0.2, 0] });
      P.add('armorTrooper', rbox(0.09, 0.14, 0.05, 0.02), { p: [0, -0.12, -0.06] });
      P.add('armorTrooper', lathe([[0.045, -0.06], [0.08, -0.02], [0.085, 0.03], [0.06, 0.07]], 8), { p: [0, 0, 0.05], r: [Math.PI / 2, 0, 0], s: [1, 0.7, 1] });
      P.add('accent', cyl(0.014, 0.014, 0.01, 10), { p: [0, 0.0, 0.123], r: [Math.PI / 2, 0, 0] });
      P.add('armorTrooper', hex(0.07, 0.26, 0.085), { p: [0, -0.2, 0.012], s: [1, 1, 0.95] });
      P.add('armorTrooper', plate(0.1, 0.22, 0.025, 0.03), { p: [0, -0.2, 0.075], r: [0.05, 0, 0] });
      P.add('gunmetal', cyl(0.022, 0.018, 0.2, 8), { p: [0, -0.2, -0.075], r: [-0.05, 0, 0] });
      P.add('steel', cyl(0.012, 0.012, 0.12, 6), { p: [0, -0.06, -0.08], r: [-0.05, 0, 0] });
      P.add('dark', cyl(0.07, 0.076, 0.09, 8), { p: [0, -0.37, 0.0] });
    }, [0, -THIGH, 0]);
    bodyPart('foot' + side, shin, (P) => {
      P.add('dark', rbox(0.12, 0.09, 0.2, 0.03), { p: [0, -0.04, 0.02] });
      for (const tx of [-1, 1]) P.add('armorTrooper', rbox(0.055, 0.07, 0.1, 0.02), { p: [tx * 0.03, -0.05, 0.15], r: [0.12, 0, 0] });
      P.add('rubber', rbox(0.125, 0.03, 0.29, 0.012), { p: [0, -0.078, 0.05] });
      P.add('accentDim', box(0.13, 0.008, 0.012), { p: [0, -0.07, 0.19] });
      P.add('gunmetal', rbox(0.06, 0.06, 0.07, 0.015), { p: [0, -0.02, -0.1], r: [-0.3, 0, 0] });
      P.add('armorTrooper', rbox(0.1, 0.06, 0.08, 0.02), { p: [0, 0.03, -0.02] });
    }, [0, -SHIN, 0]);
  }
  // ---------------------------------------------------------------- waist: exposed mechanical spine
  const spine = bodyPart('spine', pelvis, (P) => {
    P.add('dark', cyl(0.1, 0.12, 0.16, 12), { p: [0, 0.07, 0], s: [1.1, 1, 0.8] });
    for (let k = 0; k < 3; k++) P.add('gunmetal', torus(0.105 + k * 0.012, 0.018, 6, 12), { p: [0, 0.02 + k * 0.05, 0], r: [Math.PI / 2, 0, 0], s: [1.15, 0.85, 1] });
    for (const sx of [-1, 1]) P.add('steel', cyl(0.012, 0.012, 0.18, 6), { p: [sx * 0.11, 0.08, 0.06], r: [0, 0, sx * 0.1] });
    P.add('gunmetal', rbox(0.06, 0.2, 0.05, 0.015), { p: [0, 0.08, -0.1] });
  }, [0, 0.1, 0]);
  spine.rotation.order = 'YXZ';
  // ---------------------------------------------------------------- chest: armour, reactor core, power pack
  const chest = bodyPart('chest', spine, (P) => {
    P.add('dark', capsule(0.155, 0.14, 4, 12), { p: [0, 0.13, 0], s: [1.08, 1, 0.72] });
    // V-cut breastplate
    P.add('armorTrooper', prism([[-0.16, 0.0], [-0.06, -0.04], [0.06, -0.04], [0.16, 0.0], [0.185, 0.2], [0.13, 0.31], [0.05, 0.27], [-0.05, 0.27], [-0.13, 0.31], [-0.185, 0.2]], 0.055, 0.015), { p: [0, 0.0, 0.12] });
    P.add('armorTrooper', prism([[-0.17, -0.02], [0.17, -0.02], [0.18, 0.26], [0.12, 0.31], [-0.12, 0.31], [-0.18, 0.26]], 0.05, 0.015), { p: [0, 0.0, -0.135] });
    for (const sx of [-1, 1]) {
      P.add('accent', box(0.07, 0.007, 0.01), { p: [sx * 0.12, 0.255, 0.177], r: [0, 0, sx * -0.75] });
      P.add('accentDim', box(0.006, 0.13, 0.01), { p: [sx * 0.168, 0.1, 0.175] });
      P.add('gunmetal', rbox(0.06, 0.06, 0.05, 0.012), { p: [sx * 0.12, 0.04, 0.16] });
    }
    P.add('gunmetal', cyl(0.05, 0.055, 0.03, 12), { p: [0, 0.15, 0.17], r: [Math.PI / 2, 0, 0] });
    P.add('gunmetal', torus(0.058, 0.009, 6, 16), { p: [0, 0.15, 0.186] });
    P.add('dark', rbox(0.38, 0.1, 0.25, 0.03), { p: [0, 0.03, -0.005] });
    // collar
    P.add('gunmetal', torus(0.09, 0.03, 6, 12), { p: [0, 0.31, 0.0], r: [Math.PI / 2, 0, 0], s: [1.15, 1, 1] });
    P.add('armorTrooper', rbox(0.22, 0.06, 0.06, 0.02), { p: [0, 0.31, -0.1], r: [0.3, 0, 0] });
    // power pack
    P.add('armorTrooper', rbox(0.34, 0.4, 0.15, 0.04), { p: [0, 0.15, -0.24] });
    P.add('gunmetal', rbox(0.26, 0.3, 0.05, 0.02), { p: [0, 0.15, -0.325] });
    for (let k = 0; k < 4; k++) P.add('accentDim', box(0.012, 0.18, 0.008), { p: [-0.075 + k * 0.05, 0.17, -0.352] });
    for (const sx of [-1, 1]) {
      P.add('gunmetal', cyl(0.04, 0.04, 0.3, 8), { p: [sx * 0.19, 0.16, -0.24] });
      P.add('gunmetal', lathe([[0.045, -0.07], [0.04, -0.02], [0.03, 0.0], [0.03, 0.02]], 12), { p: [sx * 0.1, -0.06, -0.27], r: [0.35, 0, 0] });
      P.add('steel', torus(0.044, 0.006, 4, 12), { p: [sx * 0.1, -0.12, -0.29], r: [Math.PI / 2 + 0.35, 0, 0] });
    }
    P.add('steel', cyl(0.004, 0.006, 0.42, 4), { p: [0.14, 0.5, -0.3], r: [-0.15, 0, 0] });
    P.add('rubber', tube([[0.15, 0.3, -0.32], [0.22, 0.33, -0.2], [0.18, 0.38, -0.05], [0.12, 0.45, 0.0]], 0.012, 12, 5));
    P.add('rubber', tube([[-0.15, 0.08, -0.31], [-0.21, 0.05, -0.18], [-0.17, 0.02, -0.06], [-0.12, 0.05, 0.02]], 0.011, 12, 5));
  }, [0, 0.17, 0]);
  chest.add(mesh(sharedGeo(cyl(0.038, 0.038, 0.012, 16)), glow('trooperCorePH', DEFAULT_ACCENT, 3), { p: [0, 0.15, 0.188], r: [Math.PI / 2, 0, 0], shadows: false, name: 'core' }));
  chest.add(mesh(sharedGeo(sphere(0.012, 6, 5)), glow('trooperBlinkPH', DEFAULT_ACCENT, 4), { p: [0.14, 0.715, -0.33], shadows: false, name: 'blink' }));
  // thruster flames (additive cones hanging out of the nozzles; scaled by thrust each frame)
  const flameGeo = sharedGeo(cyl(0.032, 0.002, 0.3, 10, true).translate(0, -0.15, 0));
  const flameCore = sharedGeo(cyl(0.016, 0.001, 0.18, 8, true).translate(0, -0.09, 0));
  for (const sx of [-1, 1]) {
    const n = group('nozzle' + (sx < 0 ? 'L' : 'R'), chest, [sx * 0.1, -0.13, -0.295]);
    n.rotation.x = 0.35;
    n.add(mesh(flameGeo, additiveMat('trooperFlame', 0x6fb8ff, 2.2, { opacity: 0.85 }), { shadows: false, name: 'flame' }));
    n.add(mesh(flameCore, additiveMat('trooperFlameCore', 0xe8f6ff, 3), { shadows: false, name: 'flameCore' }));
  }
  // ---------------------------------------------------------------- head: T-visor helmet
  const neck = group('neck', chest, [0, 0.34, 0.0]);
  const head = bodyPart('head', neck, (P) => {
    P.add('gunmetal', cyl(0.045, 0.055, 0.08, 10), { p: [0, 0.03, 0] });
    P.add('gunmetal', torus(0.05, 0.01, 4, 10), { p: [0, 0.05, 0], r: [Math.PI / 2, 0, 0] });
    P.add('dark', sphere(0.105, 14, 10), { p: [0, 0.15, 0.01], s: [0.95, 1.0, 1.05] });
    // shell: angular dome + brow + cheek guards
    P.add('armorTrooper', sphere(0.135, 10, 8), { p: [0, 0.175, -0.01], s: [1, 0.9, 1.12] });
    P.add('armorTrooper', prism([[-0.12, 0.0], [0.12, 0.0], [0.1, 0.035], [-0.1, 0.035]], 0.07, 0.01), { p: [0, 0.2, 0.08], r: [-0.15, 0, 0] });
    for (const sx of [-1, 1]) {
      P.add('armorTrooper', plate(0.09, 0.11, 0.03, 0.03), { p: [sx * 0.11, 0.11, 0.06], r: [0.1, sx * 0.75, 0] });
      P.add('gunmetal', cyl(0.042, 0.048, 0.045, 8), { p: [sx * 0.135, 0.15, -0.005], r: [0, 0, Math.PI / 2] });
      P.add('accent', torus(0.03, 0.005, 4, 12), { p: [sx * 0.16, 0.15, -0.005], r: [0, Math.PI / 2, 0] });
      P.add('armorTrooper', rbox(0.02, 0.05, 0.14, 0.008), { p: [sx * 0.135, 0.23, -0.04], r: [0.25, 0, sx * -0.35] });
    }
    // crest
    P.add('armorTrooper', prism([[0.0, 0.0], [0.2, 0.0], [0.17, 0.035], [0.02, 0.025]], 0.022, 0.006), { p: [0.011, 0.29, 0.09], r: [0, Math.PI / 2, -0.2] });
    // jaw / rebreather
    P.add('armorTrooper', rbox(0.15, 0.06, 0.07, 0.025), { p: [0, 0.075, 0.105], r: [0.2, 0, 0] });
    P.add('gunmetal', rbox(0.07, 0.04, 0.03, 0.01), { p: [0, 0.07, 0.145], r: [0.2, 0, 0] });
    for (let k = 0; k < 3; k++) P.add('dark', box(0.05, 0.004, 0.01), { p: [0, 0.058 + k * 0.012, 0.162], r: [0.2, 0, 0] });
    // visor recess (dark glass band)
    P.add('glass', new THREE.SphereGeometry(0.139, 20, 4, Math.PI / 2 - 1.05, 2.1, 1.28, 0.36), { p: [0, 0.165, 0.0], s: [1, 1, 1.08], keepUV: true });
    P.add('gunmetal', rbox(0.035, 0.03, 0.05, 0.01), { p: [0.095, 0.27, 0.02] });
    P.add('steel', cyl(0.003, 0.004, 0.2, 4), { p: [-0.1, 0.32, -0.09], r: [-0.3, 0, 0] });
  }, [0, 0.0, 0]);
  // T-visor glow: horizontal slit across the band + short vertical drop in the middle
  head.add(mesh(sharedGeo(new THREE.SphereGeometry(0.141, 24, 2, Math.PI / 2 - 0.95, 1.9, 1.5, 0.07)), glow('trooperVisorPH', DEFAULT_ACCENT, 3), { p: [0, 0.165, 0.0], s: [1, 1, 1.08], shadows: false, name: 'visorGlow' }));
  head.add(mesh(sharedGeo(box(0.012, 0.05, 0.01)), glow('trooperVisorPH', DEFAULT_ACCENT, 3), { p: [0, 0.135, 0.148], r: [-0.15, 0, 0], shadows: false, name: 'visorDrop' }));
  const scan = group('scanPivot', head, [0, 0.165, 0]);
  scan.add(mesh(sharedGeo(box(0.022, 0.016, 0.012)), glow('trooperScan', 0xffffff, 5), { p: [0, 0, 0.152], shadows: false, name: 'scan' }));
  head.add(mesh(sharedGeo(cyl(0.011, 0.011, 0.01, 8)), glow('helmetLamp', 0xd8fff4, 5), { p: [0.095, 0.27, 0.048], r: [Math.PI / 2, 0, 0], shadows: false }));
  head.add(mesh(sharedGeo(sphere(0.008, 6, 5)), glow('trooperBlinkPH', DEFAULT_ACCENT, 4), { p: [-0.1, 0.42, -0.12], shadows: false, name: 'blink' }));
  // ---------------------------------------------------------------- arms
  for (const sx of [-1, 1]) {
    const side = sx < 0 ? 'L' : 'R';
    const sh = bodyPart('upper' + side, chest, (P) => {
      P.add('gunmetal', sphere(0.06, 10, 8), { p: [0, 0, 0] });
      P.add('dark', capsule(0.048, 0.2, 4, 8), { p: [0, -0.15, 0] });
      P.add('armorTrooper', hex(0.06, 0.15, 0.068), { p: [0, -0.15, 0], r: [0, 0.5, 0] });
      // layered pauldron
      P.add('armorTrooper', sphere(0.1, 10, 8), { p: [sx * 0.02, -0.01, 0], s: [1.05, 0.72, 1.15] });
      P.add('armorTrooper', plate(0.12, 0.08, 0.025, 0.03), { p: [sx * 0.07, -0.06, 0], r: [0, sx * Math.PI / 2, sx * -0.25] });
      P.add('armorTrooper', plate(0.1, 0.06, 0.022, 0.025), { p: [sx * 0.075, -0.11, 0], r: [0, sx * Math.PI / 2, sx * -0.15] });
      P.add('accent', box(0.006, 0.008, 0.1), { p: [sx * 0.094, -0.035, 0], r: [0, 0, sx * -0.25] });
      P.add('gunmetal', sphere(0.042, 8, 6), { p: [0, -UPPER, 0] });
    }, [sx * SHOULDER[0], SHOULDER[1], SHOULDER[2]]);
    const el = bodyPart('fore' + side, sh, (P) => {
      P.add('dark', capsule(0.044, 0.17, 4, 8), { p: [0, -0.13, 0] });
      P.add('armorTrooper', hex(0.055, 0.17, 0.064), { p: [0, -0.15, 0.0], r: [0, 0.5, 0] });
      P.add('armorTrooper', rbox(0.05, 0.11, 0.03, 0.012), { p: [sx * 0.05, -0.14, 0.0] });
      P.add('accentDim', box(0.006, 0.09, 0.008), { p: [sx * 0.066, -0.14, 0.0] });
      P.add('gunmetal', cyl(0.05, 0.045, 0.025, 8), { p: [0, -0.245, 0] });
      P.add('gunmetal', torus(0.035, 0.012, 4, 10), { p: [0, 0, 0], r: [0, Math.PI / 2, 0] });
    }, [0, -UPPER, 0]);
    bodyPart('hand' + side, el, (P) => {
      P.add('dark', rbox(0.07, 0.085, 0.04, 0.015), { p: [0, -0.035, 0] });
      P.add('armorTrooper', rbox(0.072, 0.05, 0.02, 0.008), { p: [0, -0.03, -0.02] });
      for (let f = 0; f < 4; f++) {
        const fx = (f - 1.5) * 0.017;
        P.add('gunmetal', rbox(0.015, 0.035, 0.018, 0.005), { p: [fx, -0.09, 0.004], r: [0.5, 0, 0] });
        P.add('gunmetal', rbox(0.014, 0.025, 0.016, 0.005), { p: [fx, -0.11, 0.024], r: [1.3, 0, 0] });
      }
      P.add('gunmetal', rbox(0.02, 0.05, 0.022, 0.007), { p: [sx * -0.04, -0.035, 0.02], r: [0.3, 0, sx * 0.5] });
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
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const springStep = (x, v, k, c, dt) => { v += (-x * k - v * c) * dt; return [x + v * dt, v]; };

let instances = 0;
export function procSoldier(opts = {}) {
  const root = fromTemplate('soldierMk2', buildSoldier);
  const N = nodes(root);
  const seed = (instances++ * 7.31 + 1.7) % 97;
  // ---- per-player accent + per-instance glows (visor / core animate per soldier)
  const accent = new THREE.Color(opts.accent ?? DEFAULT_ACCENT);
  const accHex = accent.getHex();
  const accMat = glow('trooperAccent_' + accHex, accHex, 3), accDim = glow('trooperAccentDim_' + accHex, accHex, 1.1);
  const own = [];
  const ownGlow = () => { const m = new THREE.MeshBasicMaterial({ color: accent.clone(), toneMapped: false }); own.push(m); return m; };
  const visorMat = ownGlow(), coreMat = ownGlow(), blinkMat = ownGlow();
  root.traverse((o) => {
    if (!o.isMesh) return;
    if (o.name.endsWith(':accent')) o.material = accMat;
    else if (o.name.endsWith(':accentDim')) o.material = accDim;
    else if (o.name === 'visorGlow' || o.name === 'visorDrop') o.material = visorMat;
    else if (o.name === 'core') o.material = coreMat;
    else if (o.name === 'blink') o.material = blinkMat;
  });
  const flames = [];
  root.traverse((o) => { if (o.name === 'nozzleL' || o.name === 'nozzleR') flames.push(o); });
  const flameHalo = flames.map((n) => { const h = haloSprite('trooperThrust', 0x7fc4ff, 1.6, 0.22); h.position.set(0, -0.03, 0); n.add(h); return h; });
  const scanPivot = N.scanPivot;
  // sparks (hit / death): a few flickering glow cards
  const sparks = [0, 1, 2].map(() => { const sp = haloSprite('trooperSpark', 0xffd070, 3, 0.12); sp.visible = false; N.chest.add(sp); return sp; });

  const gunMount = N.gunMount;
  let gun = buildRifle(), gunId = null, gunLen = 0.85, loadToken = 0;
  gunMount.add(gun);
  const flash = opts.flash || haloSprite('trooperFlash', 0xffc070, 2.2, 0.35);
  flash.visible = false;
  gunMount.add(flash);
  const legs = { L: [N.thighL, N.shinL, N.footL], R: [N.thighR, N.shinR, N.footR] };
  let phase = 0, t = 0, crouchK = 0, moveK = 0, speedS = 0, kick = 0, kickV = 0, fireCd = 0, wasFiring = false, deadT = -1, flashT = 0;
  let aim = 0, sprintK = 0, tacK = 0, slideK = 0, airK = 0, fireK = 0;
  // locomotion extras
  let legYaw = 0, legBack = false, latK = 0, lastYaw = null, yawRate = 0, accel = 0, prevSpeed = 0;
  let stepT = -1, stepFrom = 0, stepSide = 1;
  let land = 0, landV = 0, airT = 0, wasAir = false;
  let flinch = 0, flinchV = 0, flinchDir = 1, prevHp = null, sparkT = 0;
  let idleT = 0, fidget = null, fidgetT = 0, nextFidget = 4 + (seed % 3);
  let bootT = 0, thrust = 0, relaxK = 0, stillT = 0;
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
  function burst(n, y = 0.2, z = 0.15) {
    sparkT = 0.14;
    for (const sp of sparks) { sp.visible = true; sp.position.set((Math.random() - 0.5) * 0.25, y + Math.random() * 0.15, z * (0.6 + Math.random() * 0.5)); sp.scale.setScalar(0.06 + Math.random() * 0.1 * n); }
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
    setGun,
    fire() { kick = 1; kickV = 0; flashT = 0.05; fireK = 1; },
    update(dt, s = {}) {
      dt = Math.min(dt, 0.1);
      t += dt;
      const time = s.time ?? t;
      const alive = !s.dead;
      const speed = s.moving ? Math.max(0, s.speed || 0) : 0;
      speedS = damp(speedS, speed, 10, dt);
      moveK = damp(moveK, speed > 0.3 ? 1 : 0, 8, dt);
      crouchK = damp(crouchK, s.crouch ? 1 : 0, 10, dt);
      aim = damp(aim, clamp(s.aimPitch || 0, -1.3, 1.3), 14, dt);
      slideK = damp(slideK, alive && s.slide ? 1 : 0, s.slide ? 12 : 7, dt);
      tacK = damp(tacK, alive && s.tacSprint && !s.slide && !s.firing ? 1 : 0, 9, dt);
      sprintK = damp(sprintK, alive && s.sprint && !s.tacSprint && !s.slide && !s.firing ? 1 : 0, 9, dt);
      airK = damp(airK, alive && s.air && !s.slide ? 1 : 0, 8, dt);
      const freeK = Math.max(tacK, slideK);   // left hand off the rifle
      // turn rate (Avatars sets root yaw before update) + acceleration, for banking / leaning
      const rootYaw = root.rotation.y;
      const dYaw = lastYaw === null ? 0 : wrap(rootYaw - lastYaw);
      lastYaw = rootYaw;
      yawRate = damp(yawRate, clamp(dYaw / Math.max(dt, 1e-3), -8, 8), 6, dt);
      accel = damp(accel, clamp((speedS - prevSpeed) / Math.max(dt, 1e-3), -20, 20), 5, dt);
      prevSpeed = speedS;
      // firing: kick on rising edge, then at ~10 Hz while held
      fireCd -= dt;
      if (s.firing && alive && (!wasFiring || fireCd <= 0)) { this.fire(); fireCd = 0.1; }
      wasFiring = !!s.firing;
      [kick, kickV] = springStep(kick, kickV, 320, 26, dt);
      fireK = Math.max(0, fireK - dt * 3);
      flashT -= dt; flash.visible = flashT > 0; if (flash.visible) flash.material.rotation = Math.random() * TAU;
      // landing squash
      if (s.air && alive) airT += dt;
      if (wasAir && !s.air && alive) { landV -= 1.2 + Math.min(airT, 1.2) * 2.2; airT = 0; }
      if (!s.air) airT = 0;
      wasAir = !!s.air;
      [land, landV] = springStep(land, landV, 190, 15, dt);
      // hit flinch (hp drop)
      if (s.hp01 !== undefined) {
        if (prevHp !== null && alive && prevHp - s.hp01 > 0.004) { flinchV += 7 + (prevHp - s.hp01) * 30; flinchDir = Math.random() < 0.5 ? -1 : 1; burst(1); }
        prevHp = s.hp01;
      }
      [flinch, flinchV] = springStep(flinch, flinchV, 260, 18, dt);
      sparkT -= dt;
      if (sparkT <= 0 && !(deadT >= 0 && deadT < 1.4)) for (const sp of sparks) sp.visible = false;

      if (s.dead) { if (deadT < 0) { deadT = 0; burst(2, 0.3, 0.05); } deadT += dt; } else { if (deadT >= 0) bootT = 0; deadT = -1; }
      bootT += dt;

      // --- leg direction: hips turn toward travel (backpedal: reversed cycle), torso keeps the aim
      const my = wrap(s.moveYaw ?? 0);
      const am = Math.abs(my);
      if (moveK > 0.3) { if (am > 2.05) legBack = true; else if (am < 1.75) legBack = false; }
      const goal = clamp(legBack ? wrap(my - Math.PI) : my, -1.05, 1.05);
      latK = damp(latK, moveK * clamp((Math.abs(legBack ? wrap(my - Math.PI) : my) - 0.7) / 0.8, 0, 1) * Math.sign(legBack ? -wrap(my - Math.PI) : my), 6, dt);
      const planted = alive && moveK < 0.4 && slideK < 0.3 && airK < 0.3;
      let lift = 0;
      if (planted) {
        if (stepT < 0) {
          legYaw -= dYaw;   // feet stay put while the body turns
          if (Math.abs(legYaw) > 0.62) { stepT = 0; stepFrom = legYaw; stepSide = legYaw > 0 ? 1 : -1; }
        }
      } else {
        stepT = -1;
        const tgt = alive ? goal * (1 - slideK) * (1 - tacK * 0.5) * moveK : 0;
        legYaw = damp(legYaw, tgt, 9, dt);
      }
      if (stepT >= 0) {
        stepT += dt / 0.3;
        legYaw = lerp(stepFrom, 0, easeOut(stepT));
        lift = Math.sin(clamp(stepT, 0, 1) * Math.PI);
        if (stepT >= 1) stepT = -1;
      }
      legYaw = clamp(legYaw, -1.3, 1.3);

      // --- legs: walk / run cycle
      const sp = speedS;
      const stride = 0.62 + clamp(sp, 0, 7) * 0.1;
      phase += dt * (sp / stride) * Math.PI * moveK * (legBack ? -1 : 1);
      const run = smooth((sp - 3) / 2) * (legBack ? 0.5 : 1);
      const amp = clamp(0.18 + sp * 0.1, 0, (legBack ? 0.55 : 0.8) + tacK * 0.15) * moveK * (1 - crouchK * 0.4) * (1 - slideK) * (1 - airK * 0.6);
      for (const side of SIDES) {
        const [th, sh, ft] = legs[side];
        const sgn = side === 'L' ? -1 : 1;
        const ph = phase + (side === 'L' ? 0 : Math.PI);
        const sw = Math.sin(ph), cs = Math.cos(ph);
        let thigh = -amp * sw;
        let knee = (0.12 + run * 0.15) * moveK + Math.max(0, legBack ? -cs : cs) ** 1.5 * (0.45 + run * 0.55) * moveK * (amp / 0.8 + 0.3);
        let foot = -(thigh + knee) * 0.7 + Math.max(0, -cs) * 0.25 * moveK;
        let abd = sgn * 0.03 - latK * sw * 0.16;
        // idle: weight on the right leg, slight knee
        const idle = (1 - moveK) * (1 - crouchK);
        knee += idle * (side === 'L' ? 0.14 : 0.05);
        thigh += idle * (side === 'L' ? -0.06 : 0.0);
        abd += idle * sgn * 0.05;
        // step-to-turn: lift the leading leg
        if (lift > 0) { const lead = (stepSide > 0) === (side === 'L') ? 1 : 0.45; thigh -= lift * 0.35 * lead; knee += lift * 0.65 * lead; }
        // crouch pose (one knee forward)
        const ct = side === 'L' ? -1.15 : -0.55, ck = side === 'L' ? 1.75 : 1.95;
        thigh = lerp(thigh, ct + thigh * 0.4, crouchK);
        knee = lerp(knee, ck + knee * 0.3, crouchK);
        foot = lerp(foot, -(ct + ck) + (side === 'R' ? 0.45 : 0), crouchK);
        // airborne: knees drawn up (thrusters on)
        thigh = lerp(thigh, side === 'L' ? -0.8 : -0.3, airK * 0.75);
        knee = lerp(knee, side === 'L' ? 1.35 : 0.85, airK * 0.75);
        foot = lerp(foot, 0.35, airK * 0.6);
        // landing: knees absorb
        thigh += land * 0.9; knee -= land * 1.8; foot += land * 0.9;
        // slide: lead (right) leg out in front, left leg folded under and splayed (pelvis leans back 0.3)
        thigh = lerp(thigh, side === 'R' ? -0.98 : -0.62, slideK);
        knee = lerp(knee, side === 'R' ? 0.22 : 2.4, slideK);
        foot = lerp(foot, side === 'R' ? 0.1 : -0.45, slideK);
        th.rotation.set(thigh, 0, abd + (side === 'L' ? -0.38 : 0.06) * slideK);
        sh.rotation.x = knee;
        ft.rotation.x = foot;
      }
      const pelvis = N.pelvis;
      const bob = moveK * (0.012 + run * 0.03) * Math.cos(phase * 2);
      const breath = Math.sin(time * 1.8 + seed);
      const idleBreath = breath * 0.006 * (1 - moveK);
      pelvis.position.y = lerp(lerp(PELVIS_Y - 0.02 * moveK - 0.025 * (1 - moveK), 0.6, crouchK) + bob + idleBreath, 0.36, slideK) + airK * 0.04 + land * 0.35 - lift * 0.015;
      pelvis.position.x = Math.sin(phase) * 0.02 * moveK + (1 - moveK) * (1 - crouchK) * 0.02;
      pelvis.position.z = lerp(0, -0.05, crouchK) - 0.06 * slideK;
      const sway = 1 - slideK;
      const pY = Math.sin(phase) * (0.1 + tacK * 0.05) * moveK * sway;
      const bank = clamp(-yawRate * 0.045 * moveK, -0.18, 0.18) - latK * 0.06;
      pelvis.rotation.set(-0.3 * slideK, legYaw + pY, Math.sin(phase) * 0.03 * moveK * sway + (1 - moveK) * (1 - crouchK) * 0.035 + bank * 0.5);
      // --- upper body: lean + aim (counter the hip yaw so the gun stays on target)
      const lean = 0.05 * moveK + run * 0.18 + crouchK * 0.15 + sprintK * 0.1 + tacK * 0.14 + clamp(accel * 0.02, -0.12, 0.15) * moveK - (legBack ? 0.06 * moveK : 0) + land * -0.4;
      const fl = flinch * 0.12;
      N.spine.rotation.set(lean - aim * 0.35 - 0.32 * slideK - fl * 0.5, -legYaw - pY * 0.8, -(Math.sin(phase) * 0.03 * moveK * sway) + 0.2 * slideK + bank + fl * flinchDir * 0.4);
      // idle fidgets: look around / weapon check
      const idling = alive && moveK < 0.1 && !s.firing && !s.crouch && slideK < 0.1 && airK < 0.1;
      idleT = idling ? idleT + dt : 0;
      stillT = idling ? stillT + dt : 0;
      if (!idling) fidget = null;
      if (idling && !fidget && idleT > nextFidget) { fidget = (Math.floor(seed) + Math.floor(time)) % 2 ? 'look' : 'check'; fidgetT = 0; }
      relaxK = damp(relaxK, idling && stillT > 1.2 ? 1 : 0, idling ? 3 : 14, dt);
      let lookY = 0, lookX = 0, checkK = 0;
      if (fidget) {
        fidgetT += dt;
        const f = fidgetT;
        if (fidget === 'look') { lookY = Math.sin(clamp(f / 2.4, 0, 1) * TAU) * 0.65 * smooth(f / 0.3) * smooth((2.6 - f) / 0.3); lookX = -0.08 * smooth(f / 0.4) * smooth((2.6 - f) / 0.4); }
        else checkK = smooth(f / 0.35) * smooth((1.9 - f) / 0.35);
        if (f > 2.6) { fidget = null; idleT = 0; nextFidget = 5 + ((seed * 13 + time) % 4); }
      }
      N.chest.rotation.set(-aim * 0.45 * (1 - tacK * 0.6) - kick * 0.07 + breath * 0.012 - fl * 0.6, -0.12 * (1 - tacK) + kick * 0.03 + lookY * 0.15 + checkK * 0.15, -kick * 0.02);
      N.neck.rotation.set(-aim * 0.2 - lean * 0.6 + kick * 0.04 + 0.5 * slideK + lookX + fl * 0.8 + checkK * 0.3 + relaxK * 0.06, 0.12 * (1 - tacK) + lookY - checkK * 0.25, -bank * 0.6);
      // rifle: hip/aim → low-ready across the body (sprint) → up beside the helmet (tac-sprint) → level, one hand (slide)
      const runDown = run * (1 - (s.firing ? 1 : 0)) * (1 - sprintK) * (1 - tacK) * (1 - slideK);
      let gx = GRIP.x, gy = GRIP.y - run * 0.04 - (1 - moveK) * 0.015, gz = GRIP.z - kick * 0.06;
      let rx = -kick * 0.1 + runDown * 0.35 + (1 - moveK) * (1 - fireK) * 0.08, ry = 0.1 + runDown * 0.25, rz = runDown * 0.3;
      // relaxed low ready: muzzle down and across the body
      gx -= relaxK * 0.06; gy -= relaxK * 0.07; gz -= relaxK * 0.02; rx += relaxK * (0.5 + aim * 0.3); ry += relaxK * 0.35; rz += relaxK * 0.2;
      // weapon check: lift and roll the gun over to look at it
      gx += checkK * -0.08; gy += checkK * 0.1; gz -= checkK * 0.02; rx -= checkK * 0.45; ry += checkK * 0.5; rz += checkK * -1.3;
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
      // --- thrusters: airborne / sliding / sprinting
      thrust = damp(thrust, alive ? Math.max(airK, slideK * 0.7, tacK * 0.45, sprintK * 0.25) : 0, 10, dt);
      for (let i = 0; i < flames.length; i++) {
        const n = flames[i];
        const fk = thrust * (0.85 + 0.3 * noise1(time * 23 + i * 5.1));
        n.visible = fk > 0.03;
        if (!n.visible) continue;
        n.children[0].scale.set(0.7 + fk * 0.4, fk * 1.4, 0.7 + fk * 0.4);
        n.children[1].scale.set(1, fk * 1.2, 1);
        flameHalo[i].scale.setScalar(0.12 + fk * 0.18);
      }
      // --- death: shutdown sparks, knees buckle, topple backwards, arms go limp
      const body = N.body;
      let power = 1;
      if (deadT >= 0) {
        const kb = easeOut(deadT / 0.35), kf = easeIn(clamp((deadT - 0.35) / 0.6, 0, 1));
        const settle = Math.sin(clamp((deadT - 0.95) / 0.25, 0, 1) * Math.PI) * 0.05;
        const twitch = deadT > 1.2 && deadT < 2.2 ? Math.max(0, Math.sin(deadT * 31) - 0.85) * 2.5 : 0;
        pelvis.position.y -= 0.35 * kb;
        for (const side of SIDES) { legs[side][0].rotation.x = lerp(legs[side][0].rotation.x, side === 'L' ? -0.9 : -0.3, kb); legs[side][1].rotation.x = lerp(legs[side][1].rotation.x, side === 'L' ? 1.5 : 0.7, kb); }
        body.rotation.x = -1.45 * kf;
        body.position.set(0, 0.16 * kf + settle, -0.25 * kf);
        N.spine.rotation.x = lerp(N.spine.rotation.x, 0.45 - 0.2 * kf, kb);
        N.neck.rotation.x = lerp(N.neck.rotation.x, 0.6 - 1.0 * kf, kb);
        N.neck.rotation.z = 0.3 * kf;
        const limp = smooth((deadT - 0.2) / 0.5);
        N.upperR.quaternion.slerp(_q.setFromEuler(_eul.set(-2.6 + twitch, 0, 0.9)), limp);
        N.upperL.quaternion.slerp(_q.setFromEuler(_eul.set(-2.4, 0, -1.0)), limp);
        N.foreR.quaternion.slerp(_q.setFromEuler(_eul.set(-twitch, 0, 0)), limp);
        N.foreL.quaternion.slerp(_q.setFromEuler(_eul.set(-0.6, 0, 0)), limp);
        gunMount.visible = deadT < 0.5;
        // visor flickers out; sparks pop from the neck for a moment
        power = deadT < 0.9 ? (Math.random() < 0.55 ? 1 - deadT : 0.05) : 0;
        if (deadT < 1.4 && Math.random() < dt * 14) burst(1.4, 0.32, -0.02);
        if (deadT >= 1.4 && sparkT <= 0) for (const s2 of sparks) s2.visible = false;
      } else {
        body.rotation.x = 0; body.position.set(0, 0, 0);
        gunMount.visible = true;
        // boot-up: visor stutters on after (re)spawn
        if (bootT < 0.9) power = bootT < 0.15 ? 0 : bootT < 0.6 ? (Math.random() < 0.6 ? bootT / 0.6 : 0.1) : smooth((bootT - 0.6) / 0.3) * 0.4 + 0.6;
      }
      // --- glows: visor (brightens on shots), core pulse, antenna blink, scanner sweep
      const vis = power * (2.6 + fireK * 1.2 + flinch * 2);
      visorMat.color.copy(accent).multiplyScalar(vis);
      coreMat.color.copy(accent).multiplyScalar(power * (2.2 + breath * 0.6 + fireK * 1.5 + thrust));
      blinkMat.color.copy(accent).multiplyScalar(power * (((time + seed) % 1.4) < 0.12 ? 5 : 0.3));
      scanPivot.visible = power > 0.5;
      scanPivot.rotation.y = Math.sin(time * 2.2 + seed) * 0.85;
    },
    dispose() { for (const m of own) m.dispose(); /* other geometry & materials are shared; weapon clones share theirs */ },
  };
}
const _eul = new THREE.Euler();
const _m = new THREE.Matrix4(), _tG = new THREE.Vector3();
const SIDES = ['L', 'R'];
