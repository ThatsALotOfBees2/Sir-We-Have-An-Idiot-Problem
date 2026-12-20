// Assault rifle, SMG, DMR, LMG builders.
import { GunBuilder, decalMaterial, box, sbox, cylZ, cylX, latheZ, profile, section, fillet, xf, torusZ, sphere, hose, rail } from './kit.js';
import { pistolGrip, triggerGuard, topRail, flashHider, muzzleBrake, reflexSight, scope, frontPost, slots, panelLine, pins, screws, toGrip, hazardBand } from './parts.js';
import { magReload, add } from './reloads.js';
import { UNDER } from './hands.js';
import { setNode } from './rig.js';
import { PlaneGeometry as PlaneG } from 'three';
import { cycleNode, cycleK } from './common.js';

const oct = (hw, hh, c) => [[-hw + c, -hh], [hw - c, -hh], [hw, -hh + c], [hw, hh - c], [hw - c, hh], [-hw + c, hh], [-hw, hh - c], [-hw, -hh + c]];

// ===================================================================== AR-7 Warden
export function buildWarden() {
  const b = new GunBuilder('ar_warden');
  const Y = 0.088; // bore height
  // lower receiver
  b.add('body', 'steel', profile(fillet([[-0.068, 0.04], [-0.072, 0.075], [0.172, 0.075], [0.172, 0.055], [0.162, 0.036], [0.158, 0.02], [0.09, 0.02], [0.088, 0.036], [0.03, 0.04]], [0.004, 0.003, 0.002, 0.006, 0.004, 0.003, 0.003, 0.006, 0.004]), 0.032, 0.003));
  // magwell flare
  b.add('body', 'steel', xf(box(0.036, 0.012, 0.074, 0.003), [0, 0.024, 0.124]));
  // upper receiver
  b.add('body', 'steel', profile(fillet([[-0.075, 0.075], [-0.075, 0.106], [-0.06, 0.112], [0.19, 0.112], [0.19, 0.075]], 0.004), 0.034, 0.004));
  b.add('body', 'steel', xf(box(0.026, 0.006, 0.2, 0.002), [0, 0.112, 0.06]));
  topRail(b, 'body', -0.065, 0.188, 0.118);
  // ejection port (right / -X side) + dust cover + forward assist
  b.add('body', 'dark', xf(box(0.002, 0.016, 0.052, 0.002), [-0.0172, 0.094, 0.08]));
  b.add('body', 'steelLight', xf(box(0.002, 0.014, 0.056, 0.001), [-0.0195, 0.074, 0.08], [0, 0, -40]));
  b.add('body', 'steel', xf(cylZ(0.006, 0.007, 0.028, 10), [-0.019, 0.098, 0.005]));
  // bolt catch / selector / mag release (left side visible at hip)
  b.add('body', 'black', xf(box(0.004, 0.014, 0.024, 0.0015), [0.018, 0.058, 0.08], [0, 0, 0]));
  b.add('body', 'black', xf(box(0.004, 0.006, 0.02, 0.002), [0.018, 0.062, 0.005], [-25, 0, 0]));
  b.add('body', 'steelLight', xf(cylX(0.005, 0.004, 12), [0.0172, 0.062, 0.005]));
  b.add('body', 'black', xf(cylX(0.004, 0.006, 10), [-0.018, 0.055, 0.095]));
  pins(b, 'body', 0.016, [[0.06, -0.045], [0.06, 0.15], [0.05, 0.025]]);
  panelLine(b, 'body', 0.0171, 0.0752, -0.07, 0.17);
  panelLine(b, 'body', -0.0171, 0.0752, -0.07, 0.17);
  // decal (left)
  b.add('body', 'decal', xf(new PlaneG(0.07, 0.07), [0.0168, 0.057, -0.032], [0, 90, 0]));
  // ammo display (left rear of upper)
  b.add('body', 'black', xf(box(0.004, 0.022, 0.038, 0.002), [0.0185, 0.093, -0.045]));
  b.marker('display', [0.0208, 0.093, -0.045], 'body', [0, 90, 0]);
  // handguard (olive) with slots, top rail, bottom handstop
  b.add('body', 'olive', xf(section(oct(0.025, 0.026, 0.009), 0.25, 0.003), [0, Y, 0.19]));
  b.add('body', 'olive', xf(section(oct(0.027, 0.028, 0.01), 0.02, 0.003), [0, Y, 0.19]));
  slots(b, 'body', { x: 0.0252, y: Y, z0: 0.22, z1: 0.43, n: 5, h: 0.009 });
  slots(b, 'body', { x: 0.019, y: Y + 0.018, z0: 0.24, z1: 0.42, n: 4, h: 0.004 });
  topRail(b, 'body', 0.198, 0.432, 0.118);
  b.add('body', 'black', profile(fillet([[0.37, Y - 0.025], [0.395, Y - 0.025], [0.39, Y - 0.046], [0.382, Y - 0.048]], 0.003), 0.018, 0.003));
  for (let i = 0; i < 6; i++) b.add('body', 'dark', xf(sbox(0.012, 0.0015, 0.006), [0, Y - 0.0262, 0.22 + i * 0.035]));
  // barrel, gas block, flash hider
  b.add('body', 'black', xf(cylZ(0.0095, 0.0095, 0.13, 14), [0, Y, 0.47]));
  b.add('body', 'steel', xf(box(0.024, 0.024, 0.022, 0.004, 2), [0, Y - 0.002, 0.452]));
  b.add('body', 'black', xf(cylZ(0.004, 0.004, 0.012, 8), [0, Y + 0.014, 0.452]));
  flashHider(b, 'body', 0.535, Y, 0.0115, 0.056);
  b.marker('muzzle', [0, Y, 0.6]);
  // tac light (right side) + cable
  b.add('body', 'black', xf(latheZ([[0.011, 0], [0.011, 0.05], [0.014, 0.058], [0.014, 0.07]], 14), [-0.034, Y - 0.004, 0.36]));
  b.add('body', 'lens', xf(cylZ(0.012, 0.012, 0.001, 14), [-0.034, Y - 0.004, 0.4305]));
  b.add('body', 'black', xf(box(0.01, 0.016, 0.03, 0.003), [-0.0265, Y - 0.004, 0.39]));
  b.add('body', 'rubber', hose([[-0.034, Y - 0.006, 0.36], [-0.03, Y - 0.018, 0.33], [-0.027, Y - 0.022, 0.3]], 0.002, 12, 5));
  b.add('body', 'black', xf(box(0.006, 0.012, 0.03, 0.002), [-0.0265, Y - 0.018, 0.29]));
  // buffer tube + stock
  b.add('body', 'black', xf(cylZ(0.0145, 0.0145, 0.2, 16), [0, Y, -0.17]));
  b.add('body', 'black', xf(torusZ(0.0155, 0.003, 16, 6), [0, Y, -0.08]));
  const stockPts = fillet([[-0.16, 0.112], [-0.33, 0.118], [-0.335, 0.02], [-0.31, 0.02], [-0.2, 0.064], [-0.16, 0.07]], [0.006, 0.006, 0.006, 0.01, 0.01, 0.006]);
  const hole = fillet([[-0.215, 0.09], [-0.295, 0.095], [-0.3, 0.045], [-0.22, 0.078]], 0.008).reverse();
  b.add('body', 'polymer', profile(stockPts, 0.034, 0.006, [hole]));
  b.add('body', 'olive', xf(box(0.036, 0.016, 0.12, 0.006, 2), [0, 0.116, -0.255]));
  b.add('body', 'rubber', xf(box(0.036, 0.1, 0.012, 0.005, 2), [0, 0.068, -0.338]));
  b.add('body', 'black', xf(box(0.012, 0.01, 0.03, 0.003), [0, Y - 0.017, -0.2]));
  b.add('body', 'steelLight', xf(torusZ(0.006, 0.0015, 10, 4), [0.018, 0.1, -0.18], [0, 90, 0]));
  // grip + guard
  pistolGrip(b, 'body', 'polymer', { top: 0.042, bot: -0.075, rake: 18, w: 0.03, depth: 0.042 });
  triggerGuard(b, 'body', 'steel', { z0: 0.024, z1: 0.09, yTop: 0.042, yBot: 0.006, trigZ: 0.046, trigY: 0.024 });
  // optic
  const ret = reflexSight(b, 'body', 0.06, 0.1175, { w: 0.036, h: 0.034, len: 0.055 });
  b.marker('sight', ret);
  // rear flip-up sight (folded) + front post
  b.add('body', 'black', xf(box(0.016, 0.008, 0.016, 0.002), [0, 0.123, -0.03]));
  frontPost(b, 'body', 0.415, 0.118, 'black', null, true);
  // bolt (visible through ejection port) + charging handle
  b.node('bolt', 'body', [0, 0.094, 0.08]);
  b.add('bolt', 'steelLight', xf(box(0.004, 0.012, 0.046, 0.0015), [-0.0158, 0, 0]));
  b.add('bolt', 'dark', xf(cylX(0.0025, 0.002, 8), [-0.0178, 0.0, 0.01]));
  b.node('charge', 'body', [0, 0.106, -0.074]);
  b.add('charge', 'black', xf(box(0.012, 0.006, 0.03, 0.002), [0, 0, -0.008]));
  b.add('charge', 'black', xf(box(0.05, 0.007, 0.01, 0.003), [0, 0, -0.018]));
  // magazine (curved polymer, ribs)
  const MP = [0, 0.03, 0.125];
  b.node('mag', 'body', MP);
  const mag = [], magB = [];
  const zc = (y) => 0.125 + 1.4 * (0.03 - y) * (0.03 - y);
  for (let i = 0; i <= 10; i++) { const y = 0.068 - (i / 10) * 0.2; mag.push([zc(y) + 0.031, y]); }
  for (let i = 10; i >= 0; i--) { const y = 0.068 - (i / 10) * 0.2; magB.push([zc(y) - 0.031, y]); }
  b.addG('mag', 'tan', profile([...mag, ...magB], 0.024, 0.003));
  for (let i = 0; i < 4; i++) { const y = -0.01 - i * 0.025; b.addG('mag', 'tan', xf(box(0.027, 0.004, 0.05, 0.0015), [0, y, zc(y)], [-(0.03 - y) * 160, 0, 0])); }
  b.addG('mag', 'black', xf(box(0.03, 0.012, 0.076, 0.004, 2), [0, -0.136, zc(-0.136) + 0.002], [-(0.166) * 160, 0, 0]));
  b.addG('mag', 'dark', xf(box(0.0262, 0.03, 0.006, 0.002), [0, 0.0, zc(0) - 0.01]));
  b.markerG('eject', [-0.02, 0.095, 0.08]);
  // hand markers
  b.markerG('rh', [0, 0, 0], 'body', [18, 0, 0]);
  b.markerG('lh', [0, Y - 0.004, 0.315], 'body', UNDER);
  const gun = b.build(decalMaterial('ar_warden', ['AR-7 WARDEN', 'CAL 6.8 CASELESS', 'SN 07-4471-W', 'SAFE  SEMI  AUTO'], '#e8b818'));
  const trig = toGrip([0, 0.024, 0.046], 18);
  const lhRest = [0, Y - 0.004, 0.315], lhRestR = UNDER;
  return {
    template: gun,
    spec: {
      hands: {
        R: { marker: 'rh', opts: { a: 0.0155, b: 0.021, top: 0.026, trigger: trig, thumb: 'side' } },
        L: { marker: 'lh', opts: { a: 0.026, b: 0.027, top: 0.03, thumb: 'along', beta: 18, hint: [0.55, 0.3] } },
      },
      hip: [0.24, -0.24, -0.52], hipRot: [4, 15, -4], adsDist: 0.2, shoulderR: [0.3, -0.5, -0.2], shoulderL: [-0.25, -0.55, -0.5],
      recoil: { kick: 0.035, rise: 0.04, roll: 0.03, side: 0.015 },
      flash: { color: 0xffb050, scale: 1 }, casing: 'rifle',
      display: { w: 0.034, h: 0.018 },
      reload: magReload({
        mag: 'mag', magPos: MP, hold: [0.004, -0.115, 0.02], holdR: [-6, 0, -6],
        out: [0.01, -0.32, 0.06], pouch: [0.12, -0.3, 0.12], pre: [0, -0.05, 0.004], preR: [-10, 0, 0],
        tilt: [10, -6, -24], tiltP: [-0.05, 0.06, 0.02], lhRest, lhRestR,
        bolt: { node: 'charge', nodes: ['bolt'], pull: [0, 0, -0.05], hand: [0.02, 0.112, -0.1], handR: [80, 0, 90] },
        boltTilt: [-4, 12, -10],
      }),
      onUpdate(rig) { if (!rig.reload.active) cycleNode(rig, 'bolt', [0, 0, -0.042], 0.03, 0.04); },
    },
  };
}


// ===================================================================== SMG-40 Hornet
export function buildHornet() {
  const b = new GunBuilder('smg_hornet');
  const Y = 0.072;
  // angular receiver: polymer lower shell, steel upper with sloped nose
  b.add('body', 'polySmooth', profile(fillet([[-0.085, 0.035], [-0.09, 0.098], [0.13, 0.098], [0.2, 0.082], [0.2, 0.05], [0.15, 0.035], [0.11, 0.03], [0.05, 0.03], [0.03, 0.035]], [0.004, 0.006, 0.012, 0.006, 0.008, 0.008, 0.003, 0.003, 0.004]), 0.038, 0.004));
  b.add('body', 'steel', profile(fillet([[-0.085, 0.084], [-0.085, 0.104], [0.12, 0.104], [0.17, 0.09], [0.17, 0.084]], 0.004), 0.03, 0.003));
  topRail(b, 'body', -0.07, 0.115, 0.108);
  // yellow hazard side panels + vents
  for (const sx of [-1, 1]) {
    b.add('body', 'yellow', profile(fillet([[0.1, 0.045], [0.185, 0.054], [0.185, 0.078], [0.12, 0.09], [0.1, 0.09]], 0.004), 0.004, 0.001), [sx * 0.0185, 0, 0]);
    for (let i = 0; i < 4; i++) b.add('body', 'dark', xf(sbox(0.002, 0.022, 0.005), [sx * 0.0203, 0.068, 0.128 + i * 0.013], [0, 0, 0]));
  }
  b.add('body', 'decal', xf(new PlaneG(0.06, 0.06), [0.0193, 0.06, -0.04], [0, 90, 0]));
  // cocking handle slot (left) + handle node
  b.add('body', 'dark', xf(box(0.002, 0.008, 0.07, 0.002), [0.0192, 0.088, 0.07]));
  b.node('bolt', 'body', [0.022, 0.088, 0.1]);
  b.add('bolt', 'steelLight', xf(box(0.008, 0.007, 0.012, 0.002), [0.003, 0, 0]));
  b.add('bolt', 'black', xf(cylX(0.004, 0.012, 10), [0.012, 0, 0]));
  // shroud + compensator
  b.add('body', 'black', xf(cylZ(0.019, 0.019, 0.13, 18), [0, Y, 0.265]));
  for (let i = 0; i < 5; i++) for (let j = 0; j < 6; j++) { const a = (j / 6) * Math.PI * 2; b.add('body', 'dark', xf(cylZ(0.004, 0.004, 0.002, 8), [Math.cos(a) * 0.0191, Y + Math.sin(a) * 0.0191, 0.215 + i * 0.022], [Math.sin(a) * 90, -Math.cos(a) * 90, 0])); }
  b.add('body', 'steel', xf(torusZ(0.0195, 0.003, 18, 5), [0, Y, 0.2]));
  muzzleBrake(b, 'body', 0.33, Y, { w: 0.032, h: 0.03, len: 0.05, ports: 3 });
  b.add('body', 'yellow', xf(box(0.034, 0.004, 0.012, 0.0015), [0, Y + 0.016, 0.345]));
  b.marker('muzzle', [0, Y, 0.385]);
  // underbarrel rail + vertical foregrip
  topRail(b, 'body', 0.19, 0.3, Y - 0.025, 'black', 0.02);
  b.add('body', 'black', xf(box(0.022, 0.012, 0.04, 0.003), [0, Y - 0.036, 0.25]));
  b.add('body', 'polymer', profile(fillet([[0.232, Y - 0.04], [0.268, Y - 0.04], [0.266, Y - 0.145], [0.236, Y - 0.145]], [0, 0, 0.012, 0.012]), 0.03, 0.008));
  for (let i = 0; i < 3; i++) b.add('body', 'rubber', xf(box(0.032, 0.004, 0.026, 0.002), [0, Y - 0.07 - i * 0.022, 0.251]));
  // grip + guard
  pistolGrip(b, 'body', 'polymer', { top: 0.035, bot: -0.07, rake: 12, w: 0.03, depth: 0.04 });
  triggerGuard(b, 'body', 'polySmooth', { z0: 0.022, z1: 0.075, yTop: 0.035, yBot: 0.004, trigZ: 0.042, trigY: 0.02 });
  // compact reflex hoop sight
  b.add('body', 'black', xf(box(0.022, 0.008, 0.034, 0.002), [0, 0.112, 0.02]));
  b.add('body', 'black', xf(torusZ(0.014, 0.0022, 20, 6), [0, 0.13, 0.03]));
  b.add('body', 'black', xf(box(0.004, 0.016, 0.006, 0.001), [0.011, 0.118, 0.03], [0, 0, 20]));
  b.add('body', 'black', xf(box(0.004, 0.016, 0.006, 0.001), [-0.011, 0.118, 0.03], [0, 0, -20]));
  b.add('body', 'lensAmber', xf(cylZ(0.0125, 0.0125, 0.0008, 20), [0, 0.13, 0.031]));
  b.add('body', 'g_reticle', xf(sphere(0.0009, 6, 4), [0, 0.13, 0.03]));
  b.marker('sight', [0, 0.13, 0.03]);
  // folding wire stock (extended)
  b.add('body', 'black', xf(box(0.02, 0.022, 0.02, 0.004), [0, 0.085, -0.095]));
  for (const yy of [0.09, 0.045]) b.add('body', 'steel', rod_([0.006, yy, -0.1], [0.006, yy - 0.004, -0.27], 0.004));
  b.add('body', 'steel', rod_([-0.006, 0.09, -0.1], [-0.006, 0.086, -0.27], 0.004));
  b.add('body', 'rubber', profile(fillet([[-0.262, 0.105], [-0.28, 0.105], [-0.28, 0.025], [-0.262, 0.025]], 0.005), 0.034, 0.006));
  b.add('body', 'yellow', xf(box(0.036, 0.008, 0.016, 0.002), [0, 0.065, -0.271]));
  // display
  b.add('body', 'black', xf(box(0.004, 0.02, 0.032, 0.002), [0.0205, 0.068, -0.055]));
  b.marker('display', [0.0228, 0.068, -0.055], 'body', [0, 90, 0]);
  // straight 45rd stick mag
  const MP = [0, 0.03, 0.09];
  b.node('mag', 'body', MP);
  b.addG('mag', 'black', profile(fillet([[0.072, 0.06], [0.108, 0.06], [0.124, -0.17], [0.088, -0.17]], 0.003), 0.022, 0.003));
  b.addG('mag', 'yellow', xf(box(0.026, 0.012, 0.042, 0.004, 2), [0, -0.176, 0.106], [-4, 0, 0]));
  for (let i = 0; i < 5; i++) b.addG('mag', 'dark', xf(sbox(0.0225, 0.0025, 0.03), [0, -0.02 - i * 0.03, 0.093 + i * 0.002 + 0.002 * i], [-4, 0, 0]));
  b.markerG('eject', [-0.022, 0.09, 0.08]);
  b.markerG('rh', [0, 0, 0], 'body', [12, 0, 0]);
  b.markerG('lh', [0, Y - 0.06, 0.251], 'body', [-8, 0, 0]);
  const gun = b.build(decalMaterial('smg_hornet', ['SMG-40 HORNET', '9.5MM HV', 'SN 40-1120-H', 'SAFE  BURST  AUTO'], '#e8b818'));
  const lhRest = [0, Y - 0.06, 0.251], lhRestR = [-8, 0, 0];
  return {
    template: gun,
    spec: {
      length: 0.66,
      hands: {
        R: { marker: 'rh', opts: { a: 0.0155, b: 0.02, top: 0.024, trigger: toGrip([0, 0.02, 0.042], 12), thumb: 'side' } },
        L: { marker: 'lh', opts: { a: 0.0155, b: 0.016, top: 0.028, thumb: 'wrap', curl: 0.1 } },
      },
      hip: [0.2, -0.22, -0.46], hipRot: [4, 13, -3], adsDist: 0.22, shoulderR: [0.3, -0.5, -0.15], shoulderL: [-0.2, -0.6, -0.4],
      recoil: { kick: 0.025, rise: 0.025, roll: 0.035, side: 0.02 },
      flash: { color: 0xffc060, scale: 0.8 }, casing: 'pistol',
      display: { w: 0.03, h: 0.016 },
      reload: magReload({
        mag: 'mag', magPos: MP, hold: [0.002, -0.13, 0.016], holdR: [-4, 0, -6],
        out: [0.0, -0.34, 0.04], pouch: [0.12, -0.32, 0.1], pre: [0, -0.06, 0.006], preR: [-8, 0, 0],
        tilt: [10, -6, -24], tiltP: [-0.05, 0.06, 0.02], lhRest, lhRestR,
        bolt: { node: 'bolt', pull: [0, 0, -0.05], hand: [0.04, 0.09, 0.08], handR: [0, 0, 80] },
        boltTilt: [0, 8, 20],
      }),
      onUpdate(rig) { if (!rig.reload.active) cycleNode(rig, 'bolt', [0, 0, -0.04], 0.022, 0.03); },
    },
  };
}
import { rod as rod_ } from './kit.js';

// ===================================================================== DMR-3 Longbow
export function buildLongbow() {
  const b = new GunBuilder('dmr_longbow');
  const Y = 0.086;
  // receiver (tan/steel two-tone)
  b.add('body', 'steel', profile(fillet([[-0.07, 0.042], [-0.074, 0.076], [0.17, 0.076], [0.17, 0.056], [0.158, 0.03], [0.09, 0.03], [0.086, 0.04], [0.03, 0.042]], 0.004), 0.034, 0.003));
  b.add('body', 'tan', profile(fillet([[-0.078, 0.076], [-0.078, 0.104], [0.18, 0.104], [0.18, 0.076]], 0.004), 0.036, 0.004));
  topRail(b, 'body', -0.07, 0.2, 0.11);
  b.add('body', 'dark', xf(box(0.002, 0.016, 0.05, 0.002), [-0.0182, 0.09, 0.08]));
  b.add('body', 'decal', xf(new PlaneG(0.07, 0.07), [0.0175, 0.06, -0.034], [0, 90, 0]));
  pins(b, 'body', 0.017, [[0.062, -0.04], [0.062, 0.14]]);
  // long round free-float handguard with slots
  b.add('body', 'tan', xf(latheZ([[0.024, 0], [0.026, 0.006], [0.026, 0.32], [0.022, 0.33]], 20), [0, Y, 0.18]));
  for (let i = 0; i < 7; i++) for (const a of [0.5, 2.64, -1.57]) b.add('body', 'dark', xf(box(0.006, 0.0025, 0.026, 0.0012), [Math.cos(a) * 0.0262, Y + Math.sin(a) * 0.0262, 0.21 + i * 0.04], [0, 0, a / 0.01745 + 90]));
  topRail(b, 'body', 0.2, 0.5, Y + 0.028);
  // fluted barrel + brake
  b.add('body', 'black', xf(cylZ(0.0115, 0.0115, 0.21, 16), [0, Y, 0.6]));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.add('body', 'dark', xf(box(0.003, 0.0016, 0.16, 0.0006), [Math.cos(a) * 0.0112, Y + Math.sin(a) * 0.0112, 0.6], [0, 0, a / 0.01745 + 90])); }
  muzzleBrake(b, 'body', 0.7, Y, { w: 0.032, h: 0.026, len: 0.06, ports: 3, mat: 'steel' });
  b.marker('muzzle', [0, Y, 0.765]);
  // folded bipod under the handguard
  b.add('body', 'black', xf(box(0.03, 0.014, 0.03, 0.004), [0, Y - 0.032, 0.44]));
  for (const sx of [-1, 1]) b.add('body', 'black', rod_([sx * 0.01, Y - 0.04, 0.43], [sx * 0.012, Y - 0.04, 0.27], 0.0045, 8));
  for (const sx of [-1, 1]) b.add('body', 'rubber', xf(sphere(0.006, 8, 6), [sx * 0.012, Y - 0.04, 0.268]));
  // grip / guard
  pistolGrip(b, 'body', 'tanGrip', { top: 0.042, bot: -0.075, rake: 14, w: 0.031, depth: 0.044 });
  triggerGuard(b, 'body', 'steel', { z0: 0.024, z1: 0.086, yTop: 0.042, yBot: 0.006, trigZ: 0.046, trigY: 0.024 });
  // precision stock with cheek riser and adjustable butt
  const stock = fillet([[-0.074, 0.1], [-0.2, 0.098], [-0.36, 0.104], [-0.36, 0.0], [-0.33, -0.012], [-0.27, -0.012], [-0.16, 0.05], [-0.074, 0.044]], [0, 0.01, 0.006, 0.006, 0.01, 0.01, 0.02, 0]);
  const hole = fillet([[-0.2, 0.078], [-0.3, 0.08], [-0.3, 0.02], [-0.25, 0.018], [-0.2, 0.05]], 0.01).reverse();
  b.add('body', 'tan', profile(stock, 0.036, 0.007, [hole]));
  b.add('body', 'polymer', xf(box(0.034, 0.016, 0.13, 0.006, 2), [0, 0.118, -0.25]));
  b.add('body', 'steelLight', rod_([0.012, 0.104, -0.2], [0.012, 0.108, -0.2], 0.003));
  b.add('body', 'rubber', xf(box(0.04, 0.124, 0.016, 0.006, 2), [0, 0.046, -0.366]));
  b.add('body', 'steel', xf(cylX(0.007, 0.04, 12), [0, 0.03, -0.31]));
  // scope
  const sc = scope(b, 'body', -0.03, 0.142, { len: 0.31, r: 0.0165, obj: 0.027, mat: 'steel', glowLens: null });
  b.marker('sight', sc.eye);
  // box mag (12)
  const MP = [0, 0.03, 0.124];
  b.node('mag', 'body', MP);
  b.addG('mag', 'steel', profile(fillet([[0.094, 0.06], [0.154, 0.06], [0.158, -0.07], [0.094, -0.07]], 0.004), 0.026, 0.003));
  b.addG('mag', 'black', xf(box(0.03, 0.01, 0.07, 0.004), [0, -0.074, 0.126]));
  for (let i = 0; i < 3; i++) b.addG('mag', 'dark', xf(sbox(0.0265, 0.002, 0.05), [0, -0.01 - i * 0.02, 0.126]));
  // bolt (port right side)
  b.node('bolt', 'body', [0, 0.09, 0.08]);
  b.add('bolt', 'steelLight', xf(box(0.004, 0.012, 0.044, 0.0015), [-0.0168, 0, 0]));
  b.node('charge', 'body', [0, 0.098, -0.075]);
  b.add('charge', 'black', xf(box(0.046, 0.007, 0.01, 0.003), [0, 0, -0.01]));
  b.markerG('eject', [-0.02, 0.09, 0.08]);
  b.markerG('rh', [0, 0, 0], 'body', [14, 0, 0]);
  const lhRest = [0, Y - 0.004, 0.34], lhRestR = UNDER;
  b.markerG('lh', lhRest, 'body', lhRestR);
  const gun = b.build(decalMaterial('dmr_longbow', ['DMR-3 LONGBOW', '7.62 MATCH', 'SN 03-8812-L'], '#e8b818'));
  return {
    template: gun,
    spec: {
      length: 1.13,
      hands: {
        R: { marker: 'rh', opts: { a: 0.0158, b: 0.022, top: 0.026, trigger: toGrip([0, 0.024, 0.046], 14), thumb: 'side' } },
        L: { marker: 'lh', opts: { a: 0.026, b: 0.026, top: 0.03, thumb: 'along', beta: 18, hint: [0.55, 0.3] } },
      },
      hip: [0.24, -0.25, -0.52], hipRot: [4, 14, -4], adsDist: 0.09, shoulderR: [0.3, -0.5, -0.2], shoulderL: [-0.25, -0.55, -0.5],
      recoil: { kick: 0.06, rise: 0.07, roll: 0.03, side: 0.015 },
      flash: { color: 0xffb050, scale: 1.2 }, casing: 'rifle',
      reload: magReload({
        mag: 'mag', magPos: MP, hold: [0.004, -0.06, 0.006], holdR: [-4, 0, -6],
        out: [0.01, -0.3, 0.05], pouch: [0.12, -0.3, 0.12], pre: [0, -0.05, 0.004], preR: [-10, 0, 0],
        tilt: [10, -6, -24], tiltP: [-0.05, 0.06, 0.02], lhRest, lhRestR,
        bolt: { node: 'charge', nodes: ['bolt'], pull: [0, 0, -0.05], hand: [0.02, 0.1, -0.1], handR: [80, 0, 90] },
        boltTilt: [-4, 12, -10],
      }),
      onUpdate(rig) { if (!rig.reload.active) cycleNode(rig, 'bolt', [0, 0, -0.045], 0.03, 0.05); },
    },
  };
}

// ===================================================================== LMG-90 Bulwark
export function buildBulwark() {
  const b = new GunBuilder('lmg_bulwark');
  const Y = 0.095;
  // heavy receiver
  b.add('body', 'steel', profile(fillet([[-0.1, 0.036], [-0.1, 0.126], [0.22, 0.126], [0.235, 0.112], [0.235, 0.06], [0.2, 0.036]], 0.006), 0.058, 0.006));
  b.add('body', 'black', xf(box(0.06, 0.012, 0.3, 0.004), [0, 0.042, 0.06]));
  for (const sx of [-1, 1]) {
    b.add('body', 'black', xf(box(0.004, 0.06, 0.28, 0.003), [sx * 0.03, 0.085, 0.06]));
    for (let i = 0; i < 6; i++) b.add('body', 'steelLight', xf(hexX(0.0026, 0.004), [sx * 0.0325, i % 2 ? 0.11 : 0.06, -0.08 + i * 0.05]));
  }
  hazardBand(b, 'body', [0.0326, 0.092, 0.17], [0.002, 0.03, 0.05]);
  b.add('body', 'decal', xf(new PlaneG(0.08, 0.08), [0.0328, 0.078, 0.0], [0, 90, 0]));
  // feed cover (hinged at rear) with rail + carry handle
  b.node('cover', 'body', [0, 0.126, -0.08]);
  b.addG('cover', 'steel', profile(fillet([[-0.08, 0.126], [-0.08, 0.142], [0.15, 0.142], [0.16, 0.126]], 0.004), 0.06, 0.004));
  topRail(b, 'cover', 0.02 + 0.08 - 0.08, 0.13, 0.022);
  b.addG('cover', 'black', xf(box(0.01, 0.02, 0.012, 0.003), [0, 0.15, 0.14]));
  // feed tray + belt entry (left side)
  b.add('body', 'black', xf(box(0.03, 0.022, 0.05, 0.003), [0.042, 0.105, 0.06]));
  // belt: static sag from box + moving feed section
  b.node('belt', 'body', [0.06, 0.105, 0.06]);
  const roundGeo = () => merge_([latheZ([[0.0055, 0], [0.0055, 0.032], [0.004, 0.04], [0.0012, 0.052]], 8), xf(box(0.004, 0.016, 0.014, 0.002), [0, 0, 0.02])]);
  for (let i = 0; i < 4; i++) b.addG('belt', 'brass', xf(roundGeo(), [0.05 + i * 0.012, 0.105, 0.032 - 0.0], null));
  for (const [x, y, r] of [[0.098, 0.1, 10], [0.104, 0.087, 40], [0.1, 0.073, 70], [0.088, 0.06, 100], [0.074, 0.05, 120], [0.06, 0.042, 135], [0.046, 0.036, 150]]) b.add('body', 'brass', xf(roundGeo(), [x, y, 0.032], [0, 0, r]));
  // barrel + perforated shroud + carry handle + bipod
  b.add('body', 'black', xf(cylZ(0.013, 0.013, 0.3, 16), [0, Y, 0.38]));
  b.add('body', 'steel', xf(latheZ([[0.027, 0], [0.028, 0.01], [0.028, 0.25], [0.024, 0.262]], 20), [0, Y, 0.23]));
  for (let i = 0; i < 6; i++) for (let j = 0; j < 8; j++) { const a = (j / 8) * Math.PI * 2 + (i % 2) * 0.39; b.add('body', 'dark', xf(new CylG(0.0045, 0.0045, 0.004, 8), [Math.cos(a) * 0.0272, Y + Math.sin(a) * 0.0272, 0.255 + i * 0.037], [0, 0, a / 0.01745 - 90])); }
  flashHider(b, 'body', 0.53, Y, 0.016, 0.07);
  b.marker('muzzle', [0, Y, 0.6]);
  b.add('body', 'black', xf(box(0.016, 0.016, 0.03, 0.004), [0, Y + 0.032, 0.32]));
  b.add('body', 'black', hose_([[0, Y + 0.035, 0.29], [0.0, Y + 0.08, 0.31], [0, Y + 0.085, 0.37], [0, Y + 0.035, 0.39]], 0.006, 16, 6));
  b.add('body', 'black', xf(box(0.04, 0.014, 0.03, 0.004), [0, Y - 0.032, 0.46]));
  for (const sx of [-1, 1]) b.add('body', 'black', rod_([sx * 0.012, Y - 0.04, 0.45], [sx * 0.012, Y - 0.04, 0.26], 0.005, 8));
  // front vertical grip
  b.add('body', 'black', xf(box(0.026, 0.014, 0.05, 0.004), [0, Y - 0.034, 0.3]));
  b.add('body', 'polymer', profile(fillet([[0.282, Y - 0.04], [0.318, Y - 0.04], [0.314, Y - 0.15], [0.286, Y - 0.15]], [0, 0, 0.012, 0.012]), 0.032, 0.009));
  // grip, guard, stock
  pistolGrip(b, 'body', 'polymer', { top: 0.04, bot: -0.072, rake: 14, w: 0.032, depth: 0.044 });
  triggerGuard(b, 'body', 'steel', { z0: 0.022, z1: 0.085, yTop: 0.04, yBot: 0.004, trigZ: 0.044, trigY: 0.022 });
  b.add('body', 'polymer', profile(fillet([[-0.1, 0.12], [-0.34, 0.112], [-0.34, 0.012], [-0.3, 0.0], [-0.18, 0.04], [-0.1, 0.05]], [0, 0.008, 0.008, 0.012, 0.03, 0]), 0.044, 0.008, [fillet([[-0.16, 0.1], [-0.28, 0.095], [-0.28, 0.03], [-0.2, 0.06]], 0.01).reverse()]));
  b.add('body', 'rubber', xf(box(0.048, 0.12, 0.014, 0.006, 2), [0, 0.06, -0.345]));
  // iron sights
  frontPost(b, 'body', 0.47, Y + 0.028, 'black', null, true);
  b.add('body', 'black', xf(box(0.024, 0.016, 0.012, 0.003), [0, 0.15, -0.05]));
  // reflex optic on cover (moves with cover)
  const ret = reflexSight(b, 'cover', 0.02, 0.022, { w: 0.034, h: 0.032, len: 0.05 });
  b.marker('sight', ret, 'cover');
  // box mag (100 rd) under receiver, slightly left
  const MP = [0.005, 0.036, 0.1];
  b.node('mag', 'body', MP);
  b.addG('mag', 'olive', xf(box(0.07, 0.11, 0.12, 0.008, 2), [0.02, -0.03, 0.1]));
  b.addG('mag', 'black', xf(box(0.074, 0.012, 0.124, 0.004), [0.02, 0.022, 0.1]));
  b.addG('mag', 'hazard', xf(box(0.0715, 0.012, 0.122, 0.002), [0.02, -0.07, 0.1]));
  b.addG('mag', 'black', xf(box(0.02, 0.01, 0.05, 0.003), [0.056, -0.02, 0.1]));
  b.addG('mag', 'g_amber', xf(box(0.002, 0.004, 0.012, 0.001), [0.0558, -0.0, 0.07]));
  b.markerG('eject', [-0.032, 0.09, 0.06]);
  b.markerG('rh', [0, 0, 0], 'body', [14, 0, 0]);
  const lhRest = [0, Y - 0.06, 0.3], lhRestR = [-8, 0, 0];
  b.markerG('lh', lhRest, 'body', lhRestR);
  const gun = b.build(decalMaterial('lmg_bulwark', ['LMG-90 BULWARK', 'BELT FED 8MM', 'SN 90-0031-B', 'SAFE  AUTO'], '#e8b818'));
  return {
    template: gun,
    spec: {
      length: 0.95,
      hands: {
        R: { marker: 'rh', opts: { a: 0.0165, b: 0.022, top: 0.026, trigger: toGrip([0, 0.022, 0.044], 14), thumb: 'side' } },
        L: { marker: 'lh', opts: { a: 0.0165, b: 0.017, top: 0.026, thumb: 'wrap', curl: 0.1 } },
      },
      hip: [0.24, -0.26, -0.5], hipRot: [4, 14, -4], adsDist: 0.22, shoulderR: [0.3, -0.5, -0.15], shoulderL: [-0.25, -0.6, -0.4],
      recoil: { kick: 0.04, rise: 0.03, roll: 0.03, side: 0.02 }, recoilK: 260,
      flash: { color: 0xffa040, scale: 1.25 }, casing: 'rifle',
      reload: magReload({
        mag: 'mag', magPos: MP, hold: [0.03, -0.04, 0.0], holdR: [0, 0, -30],
        out: [0.04, -0.34, 0.02], pouch: [0.16, -0.34, 0.06], pre: [0.01, -0.06, 0.0], preR: [-6, 0, 10],
        tilt: [10, -6, -20], tiltP: [-0.05, 0.06, 0.02], lhRest, lhRestR,
        bolt: { node: 'cover', pull: [0, 0, 0], hand: [0.03, 0.16, 0.05], handR: [70, 0, 90] },
        boltTilt: [0, 6, 6],
        custom(rig, t) {
          // feed cover opens at the start, closed with a slap at the end
          const k = t < 0.06 ? t / 0.06 : t < 0.8 ? 1 : t < 0.86 ? 1 - (t - 0.8) / 0.06 : 0;
          setNode(rig.nodes.cover, null, [-55 * k, 0, 0]);
          rig.nodes.belt.visible = t < 0.14 || t > 0.66;
        },
      }),
      onUpdate(rig, dt, s) {
        if (!rig.reload.active) {
          // belt advance on each shot (moves one link pitch toward the feed, then snaps back)
          const k = cycleK(rig, 0.045, 0.0001);
          setNode(rig.nodes.belt, [-0.012 * k, 0, 0]);
        }
        // belt runs out visually when nearly empty
        if (rig.nodes.belt) rig.nodes.belt.visible = !rig.reload.active ? (s.ammo ?? 100) > 4 : rig.nodes.belt.visible;
      },
    },
  };
}
import { merge as merge_, hose as hose_, hexX } from './kit.js';
import { CylinderGeometry as CylG } from 'three';
