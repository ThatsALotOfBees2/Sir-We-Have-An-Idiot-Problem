// Pistol, revolver, machine pistol, sawed-off and pump shotgun builders.
import { PlaneGeometry as PlaneG, CylinderGeometry as CylG } from 'three';
import { GunBuilder, decalMaterial, box, sbox, cylZ, cylX, latheZ, profile, section, fillet, xf, torusZ, sphere, hose, rod, hexX, merge } from './kit.js';
import { pistolGrip, triggerGuard, topRail, frontPost, slots, pins, screws, toGrip, hazardBand, muzzleBrake } from './parts.js';
import { magReload, pistolReload, shellReload, keyedReload, add, Z3 } from './reloads.js';
import { UNDER } from './hands.js';
import { setNode, cycleK, cycleNode } from './common.js';

const D2R = Math.PI / 180;
// pistol two-hand grip: support hand wraps the firing hand
const PISTOL_HANDS = (trig, rake) => ({
  R: { marker: 'rh', opts: { a: 0.0145, b: 0.02, top: 0.022, trigger: trig, thumb: 'side' } },
  L: { marker: 'lh', opts: { a: 0.027, b: 0.03, top: 0.012, thumb: 'side', curl: 0.0 } },
});

/** Grip-aligned pistol magazine in the grip (node 'mag' pivot at the grip top). */
function pistolMag(b, rake, { top = 0.03, bot = -0.085, w = 0.021, d = 0.032, base = 'black', extra = 0, body = 'steel' } = {}) {
  const r = rake * D2R;
  const MP = [0, top, top * Math.tan(r) - 0.004];
  b.node('mag', 'body', MP, [rake, 0, 0]);
  const len = top - bot + extra;
  b.add('mag', body, xf(box(w, len, d, 0.003), [0, -len / 2, 0]));
  b.add('mag', base, xf(box(w + 0.004, 0.01, d + 0.008, 0.003, 2), [0, -len - 0.002, 0.002]));
  b.add('mag', 'brass', xf(cylZ(0.0045, 0.0045, 0.02, 8), [0, -0.002, 0.004]));
  return MP;
}

// ===================================================================== P-9 Sidekick
export function buildSidekick() {
  const b = new GunBuilder('p_sidekick');
  const Y = 0.062, rake = 17;
  // frame (polymer) with dust-cover rail
  b.add('body', 'polySmooth', profile(fillet([[-0.034, 0.03], [-0.04, 0.046], [0.15, 0.046], [0.15, 0.028], [0.08, 0.024], [0.064, 0.008], [0.04, 0.026], [0.02, 0.03]], 0.003), 0.024, 0.003));
  topRail(b, 'body', 0.085, 0.145, 0.026, 'polySmooth', 0.02);
  pistolGrip(b, 'body', 'polymer', { top: 0.036, bot: -0.085, rake, w: 0.027, depth: 0.044, grooves: false, beaver: 0.016, cap: 'polySmooth' });
  triggerGuard(b, 'body', 'polySmooth', { z0: 0.02, z1: 0.072, yTop: 0.034, yBot: 0.004, w: 0.014, trigZ: 0.036, trigY: 0.02 });
  b.add('body', 'decal', xf(new PlaneG(0.04, 0.04), [0.0123, 0.036, 0.085], [0, 90, 0]));
  // slide
  b.node('slide', 'body', [0, 0, 0]);
  b.add('slide', 'steel', profile(fillet([[-0.04, 0.046], [-0.04, 0.074], [-0.034, 0.081], [0.155, 0.081], [0.162, 0.074], [0.162, 0.046]], [0.002, 0.003, 0.003, 0.003, 0.003, 0.002]), 0.025, 0.003));
  for (const sx of [-1, 1]) for (let i = 0; i < 7; i++) b.add('slide', 'dark', xf(sbox(0.0012, 0.022, 0.0022), [sx * 0.0125, 0.063, -0.034 + i * 0.0045]));
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) b.add('slide', 'dark', xf(sbox(0.0012, 0.016, 0.0022), [sx * 0.0125, 0.066, 0.13 + i * 0.0045]));
  b.add('slide', 'dark', xf(box(0.012, 0.004, 0.036, 0.001), [-0.004, 0.0805, 0.045]));
  b.add('slide', 'steelLight', xf(box(0.011, 0.003, 0.03, 0.001), [-0.004, 0.0795, 0.045]));
  b.add('slide', 'black', xf(box(0.02, 0.008, 0.012, 0.002), [0, 0.084, -0.025]));
  b.add('slide', 'black', xf(box(0.006, 0.006, 0.01, 0.0015), [0, 0.084, 0.15]));
  b.add('slide', 'g_tritium', xf(sphere(0.0011, 6, 4), [0.006, 0.086, -0.0312]));
  b.add('slide', 'g_tritium', xf(sphere(0.0011, 6, 4), [-0.006, 0.086, -0.0312]));
  b.add('slide', 'g_tritium', xf(sphere(0.0011, 6, 4), [0, 0.0862, 0.1448]));
  b.add('slide', 'dark', xf(cylZ(0.0045, 0.0045, 0.002, 10), [0, Y, 0.1625]));
  b.add('slide', 'steelLight', xf(cylZ(0.0062, 0.0062, 0.002, 12), [0, Y, 0.1618]));
  b.marker('muzzle', [0, Y, 0.168]);
  b.marker('sight', [0, 0.0862, -0.03]);
  const MP = pistolMag(b, rake, { top: 0.032, bot: -0.084 });
  b.markerG('eject', [-0.012, 0.082, 0.045]);
  b.markerG('rh', [0, 0, 0], 'body', [rake, 0, 0]);
  const lhRest = [0.003, -0.006, 0.006], lhRestR = [rake + 4, 0, 0];
  b.markerG('lh', lhRest, 'body', lhRestR);
  const gun = b.build(decalMaterial('p_sidekick', ['P-9 SIDEKICK', '9X21', 'SN 9-02218'], '#5dff8a'));
  return {
    template: gun,
    spec: {
      length: 0.21,
      hands: PISTOL_HANDS(toGrip([0, 0.02, 0.036], rake), rake),
      hip: [0.095, -0.14, -0.44], hipRot: [1, 5, 0], adsDist: 0.36, shoulderR: [0.26, -0.5, -0.05], shoulderL: [-0.26, -0.52, -0.15],
      sprint: { r: [-30, 18, 10], p: [0, -0.06, 0.04] },
      recoil: { kick: 0.03, rise: 0.09, roll: 0.02, side: 0.02 }, recoilK: 240,
      flash: { color: 0xffc060, scale: 0.7 }, casing: 'pistol', ejectDir: [1.3, 1.6, 0.2],
      reload: pistolReload({
        mag: 'mag', magPos: MP, hold: [0, -0.08, 0.012], holdR: [rake, 0, 0], pouch: [0.06, -0.3, 0.0],
        lhRest, lhRestR, slide: 'slide', slideTravel: 0.028, slideHand: [0.012, 0.064, -0.03], slideHandR: [90, 0, 90],
        tilt: [6, 22, -28],
      }),
      onUpdate(rig, dt, s) {
        if (rig.reload.active) return;
        const k = cycleK(rig, 0.025, 0.04);
        const lock = (s.ammo ?? 1) <= 0 && rig.shots > 0 ? 1 : 0;
        setNode(rig.nodes.slide, [0, 0, -0.028 * Math.max(k, lock)]);
      },
    },
  };
}

// ===================================================================== MP-7 Stinger
export function buildStinger() {
  const b = new GunBuilder('mp_stinger');
  const Y = 0.064, rake = 14;
  b.add('body', 'polySmooth', profile(fillet([[-0.034, 0.03], [-0.04, 0.048], [0.16, 0.048], [0.16, 0.026], [0.07, 0.024], [0.06, 0.008], [0.04, 0.026], [0.02, 0.03]], 0.003), 0.026, 0.003));
  pistolGrip(b, 'body', 'polymer', { top: 0.036, bot: -0.083, rake, w: 0.028, depth: 0.044, grooves: true, beaver: 0.016, cap: 'yellow' });
  triggerGuard(b, 'body', 'polySmooth', { z0: 0.02, z1: 0.07, yTop: 0.034, yBot: 0.004, w: 0.014, trigZ: 0.036, trigY: 0.02 });
  // folding front lever grip
  b.add('body', 'black', xf(box(0.02, 0.01, 0.02, 0.003), [0, 0.02, 0.125]));
  b.add('body', 'polymer', profile(fillet([[0.11, 0.022], [0.14, 0.022], [0.138, -0.07], [0.112, -0.07]], [0, 0, 0.01, 0.01]), 0.026, 0.007));
  b.add('body', 'yellow', xf(box(0.028, 0.006, 0.03, 0.002), [0, -0.07, 0.125]));
  // slide with lightening cuts + compensator
  b.node('slide', 'body', [0, 0, 0]);
  b.add('slide', 'steel', profile(fillet([[-0.04, 0.048], [-0.04, 0.076], [-0.034, 0.083], [0.16, 0.083], [0.166, 0.076], [0.166, 0.048]], 0.003), 0.026, 0.003, [fillet([[0.06, 0.06], [0.11, 0.06], [0.11, 0.074], [0.06, 0.074]], 0.004).reverse()]));
  b.add('slide', 'black', xf(cylZ(0.008, 0.008, 0.06, 12), [0, Y, 0.09]));
  b.add('slide', 'yellow', xf(box(0.027, 0.004, 0.08, 0.001), [0, 0.0835, 0.03]));
  for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) b.add('slide', 'dark', xf(sbox(0.0012, 0.022, 0.0022), [sx * 0.013, 0.065, -0.034 + i * 0.0045]));
  b.add('slide', 'black', xf(box(0.02, 0.008, 0.012, 0.002), [0, 0.087, -0.025]));
  b.add('slide', 'g_tritium', xf(sphere(0.0011, 6, 4), [0.006, 0.089, -0.0312]));
  b.add('slide', 'g_tritium', xf(sphere(0.0011, 6, 4), [-0.006, 0.089, -0.0312]));
  muzzleBrake(b, 'body', 0.166, Y + 0.002, { w: 0.028, h: 0.03, len: 0.04, ports: 2, mat: 'black' });
  b.add('body', 'black', xf(box(0.006, 0.006, 0.008, 0.0015), [0, 0.081, 0.19]));
  b.add('body', 'g_tritium', xf(sphere(0.0011, 6, 4), [0, 0.0892, 0.1898]));
  b.add('body', 'decal', xf(new PlaneG(0.04, 0.04), [0.0133, 0.036, 0.11], [0, 90, 0]));
  b.marker('muzzle', [0, Y, 0.21]);
  b.marker('sight', [0, 0.0892, -0.03]);
  const MP = pistolMag(b, rake, { top: 0.032, bot: -0.084, extra: 0.1, base: 'yellow' });
  b.markerG('eject', [-0.013, 0.084, 0.04]);
  b.markerG('rh', [0, 0, 0], 'body', [rake, 0, 0]);
  const lhRest = [0, -0.02, 0.125], lhRestR = [-6, 0, 0];
  b.markerG('lh', lhRest, 'body', lhRestR);
  const gun = b.build(decalMaterial('mp_stinger', ['MP-7 STINGER', 'FULL AUTO', 'SN 7-77031', 'SAFE  AUTO'], '#e8b818'));
  return {
    template: gun,
    spec: {
      length: 0.25,
      hands: {
        R: { marker: 'rh', opts: { a: 0.0145, b: 0.02, top: 0.022, trigger: toGrip([0, 0.02, 0.036], rake), thumb: 'side' } },
        L: { marker: 'lh', opts: { a: 0.0135, b: 0.015, top: 0.022, thumb: 'wrap', curl: 0.1 } },
      },
      hip: [0.1, -0.145, -0.44], hipRot: [1, 6, -2], adsDist: 0.34, shoulderR: [0.26, -0.5, -0.05], shoulderL: [-0.26, -0.52, -0.15],
      sprint: { r: [-30, 18, 10], p: [0, -0.06, 0.04] },
      recoil: { kick: 0.02, rise: 0.04, roll: 0.04, side: 0.03 }, recoilK: 260,
      flash: { color: 0xffc060, scale: 0.75 }, casing: 'pistol', ejectDir: [1.3, 1.6, 0.2],
      reload: pistolReload({
        mag: 'mag', magPos: MP, hold: [0, -0.15, 0.016], holdR: [rake, 0, 0], pouch: [0.06, -0.32, 0.0],
        lhRest, lhRestR, slide: 'slide', slideTravel: 0.0, slideHand: [0.013, 0.066, -0.03], slideHandR: [90, 0, 90],
        tilt: [6, 22, -28],
      }),
      onUpdate(rig) { if (!rig.reload.active) cycleNode(rig, 'slide', [0, 0, -0.026], 0.016, 0.022); },
    },
  };
}

// ===================================================================== R-44 Verdict (revolver)
export function buildVerdict() {
  const b = new GunBuilder('rv_magnum');
  const Y = 0.074, rake = 22, YC = Y - 0.017, CZ0 = 0.002, CL = 0.052;
  // frame with cylinder window
  b.add('body', 'steelLight', profile(fillet([[-0.045, 0.034], [-0.05, 0.072], [-0.035, 0.094], [0.065, 0.094], [0.065, 0.03], [0.05, 0.022], [0.0, 0.026], [-0.02, 0.034]], [0.006, 0.01, 0.006, 0.004, 0.004, 0.004, 0.004, 0.004]), 0.028, 0.003, [fillet([[CZ0 - 0.002, 0.034], [CZ0 + CL + 0.002, 0.034], [CZ0 + CL + 0.002, 0.084], [CZ0 - 0.002, 0.084]], 0.003).reverse()]));
  // barrel: full lug + vent rib + front ramp
  b.add('body', 'steelLight', profile(fillet([[0.065, 0.06], [0.065, 0.094], [0.22, 0.09], [0.225, 0.084], [0.225, 0.052], [0.2, 0.046], [0.09, 0.044]], 0.004), 0.022, 0.003));
  b.add('body', 'steel', xf(box(0.012, 0.006, 0.15, 0.002), [0, 0.096, 0.145]));
  for (let i = 0; i < 7; i++) b.add('body', 'dark', xf(sbox(0.0122, 0.004, 0.008), [0, 0.096, 0.08 + i * 0.02]));
  b.add('body', 'steel', profile(fillet([[0.2, 0.099], [0.214, 0.099], [0.214, 0.11], [0.21, 0.11]], 0.001), 0.006, 0.001));
  b.add('body', 'g_tritium', xf(sphere(0.0013, 6, 4), [0, 0.109, 0.212]));
  b.add('body', 'dark', xf(cylZ(0.0058, 0.0058, 0.002, 12), [0, Y, 0.2255]));
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) b.add('body', 'dark', xf(sbox(0.002, 0.012, 0.0025), [sx * 0.011, 0.084, 0.2 + i * 0.006]));
  b.add('body', 'black', xf(box(0.014, 0.01, 0.014, 0.002), [0, 0.098, -0.03]));
  b.add('body', 'g_tritium', xf(sphere(0.0011, 6, 4), [0.004, 0.1035, -0.036]));
  b.add('body', 'g_tritium', xf(sphere(0.0011, 6, 4), [-0.004, 0.1035, -0.036]));
  b.marker('sight', [0, 0.1092, -0.036]);
  b.marker('muzzle', [0, Y, 0.23]);
  b.add('body', 'decal', xf(new PlaneG(0.05, 0.05), [0.0113, 0.07, 0.14], [0, 90, 0]));
  // grip (wood) + guard + hammer
  pistolGrip(b, 'body', 'wood', { top: 0.034, bot: -0.08, rake, w: 0.03, depth: 0.04, grooves: true, beaver: 0.0, cap: 'steelLight' });
  triggerGuard(b, 'body', 'steelLight', { z0: 0.0, z1: 0.06, yTop: 0.032, yBot: 0.002, w: 0.01, trigZ: 0.028, trigY: 0.018 });
  b.node('hammer', 'body', [0, 0.075, -0.042]);
  b.addG('hammer', 'steel', profile(fillet([[-0.046, 0.07], [-0.06, 0.098], [-0.054, 0.104], [-0.036, 0.088], [-0.036, 0.07]], 0.002), 0.008, 0.001));
  // crane -> cylinder
  b.node('crane', 'body', [0.012, YC - 0.026, CZ0 + CL / 2]);
  b.node('cyl', 'crane', [-0.012, 0.026, 0]);
  const cz = CZ0 + CL / 2;
  b.addG('cyl', 'steel', xf(latheZ([[0.006, -CL / 2], [0.024, -CL / 2], [0.0255, -CL / 2 + 0.004], [0.0255, CL / 2 - 0.004], [0.023, CL / 2], [0.006, CL / 2]], 30), [0, YC, cz]));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + Math.PI / 2, fa = a + Math.PI / 6;
    b.addG('cyl', 'dark', xf(cylZ(0.0058, 0.0058, 0.002, 10), [Math.cos(a) * 0.017, YC + Math.sin(a) * 0.017, cz + CL / 2 + 0.0005]));
    b.addG('cyl', 'brass', xf(cylZ(0.0062, 0.0062, 0.002, 10), [Math.cos(a) * 0.017, YC + Math.sin(a) * 0.017, cz - CL / 2 - 0.0004]));
    b.addG('cyl', 'dark', xf(box(0.006, 0.003, 0.03, 0.0012), [Math.cos(fa) * 0.0248, YC + Math.sin(fa) * 0.0248, cz + 0.004], [0, 0, fa / D2R + 90]));
  }
  b.addG('crane', 'steel', xf(cylZ(0.004, 0.004, 0.06, 8), [0, YC - 0.02, cz + 0.04]));
  b.addG('crane', 'steelLight', xf(box(0.008, 0.012, 0.01, 0.002), [0.006, YC - 0.018, cz + CL / 2 + 0.006]));
  // speedloader (viewmodel only)
  b.node('vm_loader', 'body', [0, 0, 0]);
  b.add('vm_loader', 'black', xf(cylZ(0.022, 0.022, 0.012, 20), [0, 0, -0.018]));
  b.add('vm_loader', 'steelLight', xf(cylZ(0.008, 0.01, 0.018, 12), [0, 0, -0.032]));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + Math.PI / 2; b.add('vm_loader', 'brass', xf(latheZ([[0.0058, -0.012], [0.0058, 0.02], [0.004, 0.026]], 8), [Math.cos(a) * 0.017, Math.sin(a) * 0.017, 0])); }
  b.markerG('eject', [0.05, 0.06, -0.01]);
  b.markerG('rh', [0, 0, 0], 'body', [rake, 0, 0]);
  const lhRest = [0.003, -0.008, 0.004], lhRestR = [rake + 4, 0, 0];
  b.markerG('lh', lhRest, 'body', lhRestR);
  const gun = b.build(decalMaterial('rv_magnum', ['R-44 VERDICT', '.44 HV MAGNUM', 'SN 44-00913'], '#e8b818'));
  // cylinder centre when the crane is swung out (-75 deg about Z around the crane pivot)
  const ca = -75 * D2R, px = -0.012, py = 0.026;
  const cylOut = [0.012 + px * Math.cos(ca) - py * Math.sin(ca), YC - 0.026 + px * Math.sin(ca) + py * Math.cos(ca), cz];
  const behind = (d) => [cylOut[0], cylOut[1], cz - CL / 2 - 0.006 - d];
  const pouch = [0.08, -0.3, -0.05];
  const reload = keyedReload({
    gunR: [[0, Z3], [0.1, [8, 20, -30]], [0.2, [8, 20, -30]], [0.26, [50, 10, -20]], [0.34, [50, 10, -20]], [0.42, [-4, 24, -30]], [0.7, [-4, 24, -30]], [0.8, [4, 8, -10]], [1, Z3]],
    gunP: [[0, Z3], [0.1, [-0.04, 0.05, 0.0]], [0.8, [-0.04, 0.05, 0.0]], [1, Z3]],
    craneR: [[0, Z3], [0.1, Z3], [0.18, [0, 0, -75]], [0.72, [0, 0, -75]], [0.79, Z3]],
    lhP: [[0, lhRest], [0.1, [0.03, YC - 0.03, cz + 0.02]], [0.18, add(cylOut, [0.01, -0.03, 0.03])], [0.26, add(cylOut, [0.01, -0.03, 0.06])], [0.3, add(cylOut, [0.01, -0.03, 0.035])], [0.44, pouch], [0.56, behind(0.03)], [0.62, behind(0.0)], [0.66, behind(0.0)], [0.72, [0.05, YC - 0.01, cz]], [0.78, [0.018, YC - 0.012, cz]], [1, lhRest]],
    lhR: [[0, lhRestR], [0.1, [90, 0, 0]], [0.3, [90, 0, 0]], [0.44, [-90, 0, 0]], [0.66, [-90, 0, 0]], [0.72, [0, 0, -80]], [0.8, [0, 0, -80]], [1, lhRestR]],
    lhW: [[0, 0], [0.08, 1], [0.92, 1], [1, 0]],
    vm_loaderV: [[0, 0], [0.46, 1], [0.66, 0]],
  }, {
    custom(rig, t) {
      if (t > 0.28 && !rig.ejected) { rig.ejected = true; rig.ejectCasing(6, 0.6); }
      if (t < 0.2) rig.ejected = false;
    },
    end(rig) { rig.ejected = false; },
  });
  return {
    template: gun,
    spec: {
      length: 0.28,
      hands: PISTOL_HANDS(toGrip([0, 0.018, 0.028], rake), rake),
      hip: [0.095, -0.14, -0.44], hipRot: [1, 5, 0], adsDist: 0.36, shoulderR: [0.26, -0.5, -0.05], shoulderL: [-0.26, -0.52, -0.15],
      sprint: { r: [-30, 18, 10], p: [0, -0.06, 0.04] },
      recoil: { kick: 0.05, rise: 0.16, roll: 0.03, side: 0.02 }, recoilK: 170,
      flash: { color: 0xffb050, scale: 1.1 }, casing: 'pistol', casingOnFire: false, ejectDir: [-0.2, 0.6, 0.6],
      reload,
      onInit(rig) {
        const n = rig.nodes.vm_loader;
        if (n && rig.handL) { rig.handL.hand.add(n); n.position.set(0, 0.03, 0); n.rotation.set(-Math.PI / 2, 0, 0); n.userData.rest = { p: [0, 0.03, 0], r: [-Math.PI / 2, 0, 0] }; n.visible = false; }
        rig.cylIdx = 0;
      },
      onFire(rig) { rig.cylIdx = (rig.cylIdx + 1) % 6; },
      onUpdate(rig) {
        const k = rig.shots ? Math.min(1, rig.fireT / 0.1) : 1;
        if (rig.nodes.cyl) rig.nodes.cyl.rotation.z = (rig.cylIdx - 1 + k) * 60 * D2R;
        // hammer: snaps forward on the shot, recocks as the cylinder turns
        const h = rig.shots ? (rig.fireT < 0.02 ? 0 : Math.min(1, (rig.fireT - 0.02) / 0.25)) : 1;
        setNode(rig.nodes.hammer, null, [-14 * h, 0, 0]);
        if (!rig.reload.active && rig.nodes.vm_loader) rig.nodes.vm_loader.visible = false;
      },
    },
  };
}

// ===================================================================== SO-2 Hacksaw (sawed-off)
export function buildHacksaw() {
  const b = new GunBuilder('sg_sawedoff');
  const Y = 0.072, BX = 0.0145, rake = 26;
  // action block
  b.add('body', 'steelLight', profile(fillet([[-0.05, 0.04], [-0.05, 0.088], [0.072, 0.088], [0.072, 0.044], [0.03, 0.034], [0.0, 0.036]], [0.008, 0.01, 0.003, 0.004, 0.004, 0.004]), 0.042, 0.004));
  for (const sx of [-1, 1]) b.add('body', 'steel', xf(box(0.002, 0.03, 0.08, 0.001), [sx * 0.0212, 0.064, 0.01]));
  b.add('body', 'decal', xf(new PlaneG(0.05, 0.05), [0.0215, 0.062, 0.018], [0, 90, 0]));
  b.add('body', 'steel', xf(box(0.014, 0.006, 0.02, 0.002), [0, 0.086, -0.035], [-6, 0, 0]));
  b.marker('sight', [0, 0.0902, -0.03]);
  // bird's-head wood grip
  const t = Math.tan(rake * D2R);
  b.add('body', 'wood', profile(fillet([[-0.05, 0.05], [0.004, 0.036], [0.022 - 0.06 * t, -0.03], [0.026 - 0.09 * t, -0.07], [0.0 - 0.1 * t, -0.085], [-0.04 - 0.07 * t, -0.06], [-0.035 - 0.02 * t, -0.02], [-0.055, 0.03]], [0.004, 0.008, 0.01, 0.016, 0.018, 0.016, 0.01, 0.008]), 0.032, 0.008));
  b.add('body', 'steel', xf(box(0.034, 0.012, 0.03, 0.004), [0, -0.078, -0.048], [-30, 0, 0]));
  triggerGuard(b, 'body', 'steel', { z0: 0.005, z1: 0.07, yTop: 0.036, yBot: 0.004, w: 0.01, trigZ: 0.028, trigY: 0.02 });
  b.add('body', 'steelLight', profile(fillet([[0.04, 0.03], [0.046, 0.03], [0.044, 0.012], [0.038, 0.014]], 0.001), 0.004, 0.0008));
  // hammers
  for (const [n, sx] of [['hamL', 1], ['hamR', -1]]) {
    b.node(n, 'body', [sx * 0.012, 0.08, -0.03]);
    b.addG(n, 'steel', profile(fillet([[-0.034, 0.078], [-0.05, 0.1], [-0.044, 0.106], [-0.026, 0.09], [-0.026, 0.078]], 0.002), 0.007, 0.001), [sx * 0.012, 0, 0]);
  }
  // barrels (break open about the hinge)
  b.node('barrels', 'body', [0, 0.038, 0.07]);
  for (const sx of [-1, 1]) {
    b.addG('barrels', 'black', xf(latheZ([[0.0145, 0], [0.0145, 0.27], [0.0152, 0.275], [0.0152, 0.29], [0.0115, 0.29]], 20), [sx * BX, Y, 0.072]));
    b.addG('barrels', 'dark', xf(cylZ(0.0112, 0.0112, 0.002, 16), [sx * BX, Y, 0.361]));
    b.addG('barrels', 'shellRed', xf(cylZ(0.0108, 0.0108, 0.002, 12), [sx * BX, Y, 0.0715]));
    b.addG('barrels', 'brass', xf(torusZ(0.011, 0.0015, 12, 4), [sx * BX, Y, 0.0718]));
  }
  b.addG('barrels', 'steel', xf(box(0.012, 0.008, 0.27, 0.002), [0, Y + 0.012, 0.21]));
  b.addG('barrels', 'black', xf(box(0.016, 0.012, 0.27, 0.003), [0, Y - 0.011, 0.21]));
  b.addG('barrels', 'brass', xf(sphere(0.0022, 6, 4), [0, Y + 0.018, 0.35]));
  b.addG('barrels', 'wood', profile(fillet([[0.08, 0.034], [0.08, 0.06], [0.22, 0.06], [0.23, 0.05], [0.22, 0.036], [0.1, 0.028]], 0.006), 0.044, 0.006));
  b.addG('barrels', 'steel', xf(box(0.036, 0.016, 0.02, 0.003), [0, 0.046, 0.085]));
  for (let i = 0; i < 4; i++) b.addG('barrels', 'dark', xf(sbox(0.0445, 0.002, 0.012), [0, 0.042, 0.13 + i * 0.022]));
  b.marker('muzzle', [BX, Y, 0.365], 'body');
  // fresh shells (viewmodel only)
  b.node('vm_shells', 'body', [0, 0, 0]);
  for (const sx of [-1, 1]) {
    b.add('vm_shells', 'shellRed', xf(latheZ([[0.0105, 0.0], [0.0105, 0.06], [0.007, 0.064]], 12), [sx * BX, 0, -0.03]));
    b.add('vm_shells', 'brass', xf(latheZ([[0.0112, -0.002], [0.0112, 0.014]], 12), [sx * BX, 0, -0.03]));
  }
  b.markerG('eject', [0, Y, 0.08]);
  b.markerG('rh', [0, 0, 0], 'body', [rake, 0, 0]);
  const lhRest = [0, 0.04, 0.17], lhRestR = UNDER;
  b.markerG('lh', lhRest, 'body', lhRestR);
  const gun = b.build(decalMaterial('sg_sawedoff', ['SO-2 HACKSAW', '12 GA', 'DOUBLE TROUBLE'], '#e8b818'));
  const open = 34;
  // barrels pivot at hinge (0, 0.038, 0.07); forend point (0,0.04,0.17) rotated by `open` deg about X
  const rot = (p, deg) => { const a = deg * D2R, y = p[1] - 0.038, z = p[2] - 0.07; return [p[0], 0.038 + y * Math.cos(a) - z * Math.sin(a), 0.07 + y * Math.sin(a) + z * Math.cos(a)]; };
  const fore = rot(lhRest, open);
  const breech = rot([0, Y, 0.072], open);
  const pouch = [0.08, -0.3, 0.0];
  const reload = keyedReload({
    gunR: [[0, Z3], [0.1, [-4, 20, -24]], [0.2, [-4, 20, -24]], [0.26, [25, 20, -24]], [0.34, [6, 20, -24]], [0.72, [6, 20, -24]], [0.8, [-10, 8, -10]], [0.86, [2, 0, -4]], [1, Z3]],
    gunP: [[0, Z3], [0.12, [-0.05, 0.05, 0.0]], [0.8, [-0.05, 0.05, 0.0]], [1, Z3]],
    barrelsR: [[0, Z3], [0.1, Z3], [0.2, [open, 0, 0]], [0.74, [open, 0, 0]], [0.8, Z3]],
    lhP: [[0, lhRest], [0.1, lhRest], [0.2, fore], [0.24, fore], [0.42, pouch], [0.56, add(breech, [0, 0.02, -0.07])], [0.62, add(breech, [0, 0.012, -0.045])], [0.66, add(breech, [0, 0.012, -0.045])], [0.72, fore], [0.8, lhRest]],
    lhR: [[0, lhRestR], [0.2, [90 + open, 0, 0]], [0.24, [90 + open, 0, 0]], [0.42, [90, 0, 0]], [0.56, [90 + open, 0, 0]], [0.66, [90 + open, 0, 0]], [0.72, [90 + open, 0, 0]], [0.8, lhRestR]],
    lhW: [[0, 0], [0.08, 1], [0.84, 1], [0.9, 0]],
    vm_shellsV: [[0, 0], [0.44, 1], [0.64, 0]],
  }, {
    custom(rig, t) {
      if (t > 0.25 && !rig.ejected) { rig.ejected = true; rig.ejectCasing(2, 0.5); }
      if (t < 0.2) rig.ejected = false;
    },
    end(rig) { rig.ejected = false; },
  });
  return {
    template: gun,
    spec: {
      length: 0.46,
      hands: {
        R: { marker: 'rh', opts: { a: 0.016, b: 0.022, top: 0.022, trigger: toGrip([0, 0.02, 0.028], rake), thumb: 'side' } },
        L: { marker: 'lh', opts: { a: 0.024, b: 0.024, top: 0.03, thumb: 'along', beta: 18, hint: [0.55, 0.3] } },
      },
      hip: [0.15, -0.2, -0.42], hipRot: [3, 9, -2], adsDist: 0.3, shoulderR: [0.25, -0.5, -0.1], shoulderL: [-0.15, -0.55, -0.3],
      recoil: { kick: 0.09, rise: 0.2, roll: 0.05, side: 0.03 }, recoilK: 150,
      flash: { color: 0xffa040, scale: 1.7 }, casing: 'shell', casingOnFire: false, ejectDir: [0.7, 1.3, -0.5],
      reload,
      onInit(rig) {
        const n = rig.nodes.vm_shells;
        if (n && rig.handL) { rig.handL.hand.add(n); n.position.set(0, 0.005, -0.03); n.rotation.set(-Math.PI / 2, 0, 0); n.userData.rest = { p: [0, 0.005, -0.03], r: [-Math.PI / 2, 0, 0] }; n.visible = false; }
      },
      onUpdate(rig, dt, s) {
        const ammo = rig.reload.active ? 2 : (s.ammo ?? 2);
        // next shot: right barrel first, then left; hammers fall as barrels are spent
        rig.muzzle.position.x = ammo >= 2 ? -BX : BX;
        setNode(rig.nodes.hamR, null, [ammo < 2 ? 28 : 0, 0, 0]);
        setNode(rig.nodes.hamL, null, [ammo < 1 ? 28 : 0, 0, 0]);
        if (!rig.reload.active && rig.nodes.vm_shells) rig.nodes.vm_shells.visible = false;
      },
    },
  };
}

// ===================================================================== SG-12 Breaker (pump)
export function buildBreaker() {
  const b = new GunBuilder('sg_breaker');
  const Y = 0.082, MY = Y - 0.03;
  // receiver with side-saddle shell carrier
  b.add('body', 'steel', profile(fillet([[-0.06, 0.036], [-0.064, 0.1], [0.17, 0.1], [0.17, 0.034], [0.15, 0.026], [0.07, 0.026], [0.06, 0.034]], 0.005), 0.04, 0.004));
  b.add('body', 'dark', xf(box(0.026, 0.002, 0.06, 0.002), [0, 0.026, 0.11]));
  b.add('body', 'dark', xf(box(0.002, 0.02, 0.06, 0.002), [-0.0201, 0.075, 0.09]));
  b.add('body', 'decal', xf(new PlaneG(0.06, 0.06), [0.0202, 0.062, -0.03], [0, 90, 0]));
  b.add('body', 'black', xf(box(0.008, 0.036, 0.11, 0.004), [0.024, 0.066, 0.09]));
  for (let i = 0; i < 5; i++) {
    b.add('body', 'shellRed', xf(latheZ([[0.0095, 0], [0.0095, 0.05], [0.006, 0.053]], 10).rotateX(Math.PI / 2), [0.033, 0.07, 0.045 + i * 0.022]));
    b.add('body', 'brass', xf(cylY(0.0098, 0.014), [0.033, 0.059 + 0.0 - 0.006, 0.045 + i * 0.022]));
  }
  // barrel + vent rib + bead
  b.add('body', 'black', xf(cylZ(0.0125, 0.0125, 0.44, 16), [0, Y, 0.39]));
  b.add('body', 'steel', xf(box(0.008, 0.006, 0.42, 0.002), [0, Y + 0.0155, 0.39]));
  for (let i = 0; i < 12; i++) b.add('body', 'dark', xf(sbox(0.0082, 0.003, 0.012), [0, Y + 0.0135, 0.2 + i * 0.033]));
  b.add('body', 'brass', xf(sphere(0.0022, 8, 6), [0, Y + 0.0205, 0.595]));
  b.add('body', 'dark', xf(cylZ(0.009, 0.009, 0.002, 14), [0, Y, 0.611]));
  b.add('body', 'steel', xf(latheZ([[0.0135, 0], [0.0145, 0.004], [0.0145, 0.03], [0.013, 0.032]], 16), [0, Y, 0.58]));
  b.marker('muzzle', [0, Y, 0.615]);
  // magazine tube + cap + barrel clamp
  b.add('body', 'black', xf(cylZ(0.0125, 0.0125, 0.38, 14), [0, MY, 0.36]));
  b.add('body', 'steel', xf(latheZ([[0.013, 0], [0.0135, 0.005], [0.0135, 0.026], [0.009, 0.03]], 14), [0, MY, 0.55]));
  b.add('body', 'black', xf(box(0.03, 0.05, 0.02, 0.005), [0, Y - 0.014, 0.52]));
  b.add('body', 'steelLight', xf(cylX(0.0025, 0.032, 8), [0, Y - 0.014, 0.52]));
  // pump (ribbed forend) + action bars
  b.node('pump', 'body', [0, 0, 0]);
  b.add('pump', 'tan', xf(latheZ([[0.017, 0.27], [0.021, 0.276], [0.021, 0.42], [0.017, 0.426]], 18), [0, MY, 0], null, [1.25, 1.1, 1]));
  for (let i = 0; i < 7; i++) b.add('pump', 'tanGrip', xf(torusZ(0.021, 0.0028, 18, 4), [0, MY, 0.29 + i * 0.02], null, [1.25, 1.1, 1]));
  for (const sx of [-1, 1]) b.add('pump', 'steel', xf(box(0.003, 0.006, 0.2, 0.001), [sx * 0.018, MY + 0.008, 0.25]));
  // ghost-ring rear sight
  // (base sits below the aperture so the ring and the front bead stay visible on the sight line)
  b.add('body', 'black', xf(box(0.026, 0.01, 0.02, 0.003), [0, 0.0945, -0.03]));
  b.add('body', 'black', xf(torusZ(0.0062, 0.0016, 16, 5), [0, Y + 0.0205, -0.03]));
  b.add('body', 'black', xf(box(0.0032, 0.017, 0.006, 0.001), [0.0115, 0.106, -0.03]));
  b.add('body', 'black', xf(box(0.0032, 0.017, 0.006, 0.001), [-0.0115, 0.106, -0.03]));
  b.marker('sight', [0, Y + 0.0205, -0.03]);
  // grip, guard, stock
  pistolGrip(b, 'body', 'polymer', { top: 0.04, bot: -0.074, rake: 16, w: 0.032, depth: 0.044 });
  triggerGuard(b, 'body', 'steel', { z0: 0.022, z1: 0.07, yTop: 0.034, yBot: 0.004, w: 0.014, trigZ: 0.042, trigY: 0.02 });
  // (comb dropped below the sight line: at ADS the cheek rests on it and it stays out of view)
  b.add('body', 'tan', profile(fillet([[-0.062, 0.06], [-0.36, 0.018], [-0.36, -0.058], [-0.3, -0.058], [-0.12, 0.022], [-0.062, 0.04]], [0, 0.01, 0.01, 0.02, 0.04, 0]), 0.04, 0.008, [fillet([[-0.15, 0.03], [-0.28, 0.008], [-0.28, -0.036], [-0.19, 0.002]], 0.012).reverse()]));
  b.add('body', 'rubber', xf(box(0.044, 0.078, 0.022, 0.008, 2), [0, -0.02, -0.37], [-4, 0, 0]));
  // loose shell for loading (viewmodel only)
  b.node('vm_shell', 'body', [0, 0, 0]);
  b.add('vm_shell', 'shellRed', latheZ([[0.0098, -0.03], [0.0098, 0.022], [0.006, 0.025]], 12));
  b.add('vm_shell', 'brass', latheZ([[0.0106, -0.032], [0.0106, -0.018]], 12));
  b.markerG('eject', [-0.022, 0.08, 0.09]);
  b.markerG('rh', [0, 0, 0], 'body', [16, 0, 0]);
  const lhRest = [0, MY, 0.345], lhRestR = UNDER;
  b.markerG('lh', lhRest, 'pump', lhRestR);
  const gun = b.build(decalMaterial('sg_breaker', ['SG-12 BREAKER', '12 GA MAGNUM', 'SN 12-60117-B', 'PUMP ACTION'], '#e8b818'));
  return {
    template: gun,
    spec: {
      length: 0.98, perShell: true,
      hands: {
        R: { marker: 'rh', opts: { a: 0.0165, b: 0.022, top: 0.026, trigger: toGrip([0, 0.02, 0.042], 16), thumb: 'side' } },
        L: { marker: 'lh', opts: { a: 0.026, b: 0.024, top: 0.03, thumb: 'along', beta: 18, hint: [0.55, 0.3] } },
      },
      hip: [0.24, -0.25, -0.5], hipRot: [4, 14, -4], adsDist: 0.27, shoulderR: [0.3, -0.5, -0.2], shoulderL: [-0.25, -0.55, -0.5],
      recoil: { kick: 0.1, rise: 0.14, roll: 0.04, side: 0.02 }, recoilK: 150,
      flash: { color: 0xffa040, scale: 1.6 }, casing: 'shell', casingOnFire: false,
      reload: shellReload({ shell: 'vm_shell', port: [0, 0.0, 0.1], pouch: [0.1, -0.28, 0.12], shellR: [90, 0, 0], tilt: [6, 10, -34], tiltP: [-0.06, 0.06, 0.02] }),
      onInit(rig) {
        const n = rig.nodes.vm_shell;
        if (n && rig.handL) { rig.handL.hand.add(n); n.position.set(0, 0.035, 0); n.rotation.set(-Math.PI / 2, 0, 0); n.userData.rest = { p: [0, 0.035, 0], r: [-Math.PI / 2, 0, 0] }; n.visible = false; }
        rig.rackT = 9;
      },
      onFire(rig) { rig.rackT = -0.12; },
      onUpdate(rig, dt) {
        rig.rackT = (rig.rackT ?? 9) + dt;
        const T = 0.34, t = rig.rackT;
        let k = 0;
        if (t > 0 && t < T) k = t < T * 0.45 ? t / (T * 0.45) : 1 - (t - T * 0.45) / (T * 0.55);
        if (t > T * 0.4 && !rig.racked) { rig.racked = true; if (rig.shots) rig.ejectCasing(1); }
        if (t < 0) rig.racked = false;
        setNode(rig.nodes.pump, [0, 0, -0.075 * k]); // support hand rides the pump (its marker lives on the pump node)
        rig.off.r.x -= 0.04 * k; rig.off.p.z += 0.008 * k;
      },
    },
  };
}
const cylY = (r, len, seg = 12) => new CylG(r, r, len, seg);
