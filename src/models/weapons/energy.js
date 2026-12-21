// Energy weapons: PX-2 Ember (plasma), ARC-5 Stormcaller (arc), RG-1 Lance (railgun).
import { PlaneGeometry as PlaneG, CylinderGeometry as CylG } from 'three';
const cylY_ = (r, len, seg = 16) => new CylG(r, r, len, seg);
import { GunBuilder, decalMaterial, box, sbox, cylZ, cylX, latheZ, profile, section, fillet, xf, torusZ, sphere, hose, coil, rod, limb, hexX } from './kit.js';
import { pistolGrip, triggerGuard, topRail, reflexSight, scope, slots, panelLine, pins, screws, toGrip, hazardBand } from './parts.js';
import { magReload } from './reloads.js';
import { UNDER } from './hands.js';
import { setNode, cycleK, cycleNode, glowLevel, glowMix } from './common.js';

// ===================================================================== PX-2 Ember (plasma bullpup)
export function buildEmber() {
  const b = new GunBuilder('plasma_ember');
  const Y = 0.088;
  // main white shell (bullpup)
  const shell = fillet([[-0.3, 0.035], [-0.3, 0.118], [-0.26, 0.128], [0.1, 0.13], [0.2, 0.118], [0.275, 0.105], [0.275, 0.062], [0.2, 0.046], [0.06, 0.046], [0.045, 0.036]], [0.012, 0.014, 0.02, 0.04, 0.03, 0.012, 0.012, 0.02, 0.006, 0.004]);
  b.add('body', 'white', profile(shell, 0.05, 0.008));
  // dark mid band + lower frame
  b.add('body', 'polySmooth', profile(fillet([[-0.295, 0.066], [-0.295, 0.08], [0.27, 0.08], [0.27, 0.066]], 0.004), 0.053, 0.003));
  b.add('body', 'polySmooth', profile(fillet([[-0.3, -0.03], [-0.3, 0.04], [-0.04, 0.04], [-0.04, 0.005], [-0.08, -0.03]], [0.01, 0.004, 0.004, 0.004, 0.02]), 0.046, 0.006));
  for (const sx of [-1, 1]) for (let i = 0; i < 5; i++) b.add('body', 'dark', xf(sbox(0.002, 0.04, 0.008), [sx * 0.0232, 0.006, -0.26 + i * 0.03]));
  // cell socket collar in front of the trigger guard
  b.add('body', 'steel', xf(latheZ([[0.024, 0], [0.026, 0.004], [0.026, 0.022], [0.022, 0.026]], 20).rotateX(Math.PI / 2), [0, 0.05, 0.135]));
  b.add('body', 'g_cyan', xf(torusZ(0.0255, 0.0012, 20, 4).rotateX(Math.PI / 2), [0, 0.03, 0.135]));
  b.add('body', 'rubber', xf(box(0.05, 0.16, 0.014, 0.006, 2), [0, 0.05, -0.305]));
  // glow strips along the sides (animated)
  for (const sx of [-1, 1]) {
    b.add('body', 'g_cyan', xf(box(0.002, 0.004, 0.34, 0.001), [sx * 0.0262, 0.1, -0.06]));
    b.add('body', 'g_cyan', xf(box(0.002, 0.004, 0.08, 0.001), [sx * 0.0262, 0.058, 0.17], [-8, 0, 0]));
    screws(b, 'body', sx * 0.0255, [[0.112, -0.22], [0.112, 0.08], [0.052, 0.21]], 0.0022);
  }
  b.add('body', 'decal', xf(new PlaneG(0.07, 0.07), [0.0262, 0.06, -0.19], [0, 90, 0]));
  // heat-sink fins on top front
  for (let i = 0; i < 6; i++) b.add('body', 'steelLight', xf(box(0.04, 0.012, 0.004, 0.001), [0, 0.126, 0.13 + i * 0.012]));
  b.add('body', 'g_heat', xf(box(0.036, 0.006, 0.07, 0.001), [0, 0.121, 0.16]));
  // barrel accelerator: core + glowing rings + collars + emitter
  b.add('body', 'steel', xf(cylZ(0.013, 0.013, 0.2, 16), [0, Y, 0.36]));
  for (let i = 0; i < 5; i++) {
    const z = 0.29 + i * 0.033;
    b.add('body', 'steel', xf(latheZ([[0.02, -0.008], [0.026, -0.006], [0.026, 0.006], [0.02, 0.008]], 20), [0, Y, z]));
    b.add('body', 'g_cyan', xf(torusZ(0.0205, 0.0026, 20, 6), [0, Y, z]));
  }
  b.add('body', 'steel', xf(latheZ([[0.014, 0], [0.024, 0.01], [0.03, 0.035], [0.026, 0.04], [0.016, 0.03], [0.012, 0.04]], 20), [0, Y, 0.44]));
  for (let i = 0; i < 3; i++) { const a = (i / 3) * Math.PI * 2 + Math.PI / 2; b.add('body', 'steelLight', xf(box(0.004, 0.016, 0.05, 0.0015), [Math.cos(a) * 0.028, Y + Math.sin(a) * 0.028, 0.455], [0, 0, a / 0.01745 - 90])); }
  b.add('body', 'g_cyan', xf(cylZ(0.009, 0.009, 0.002, 14), [0, Y, 0.476]));
  // coal bed under a grate on the back, and six emitter petals that flare on every shot
  b.add('body', 'black', xf(box(0.036, 0.007, 0.092, 0.003), [0, 0.1275, -0.21])); b.add('body', 'g_cyan', xf(sbox(0.026, 0.001, 0.08), [0, 0.1302, -0.21]));
  for (let i = 0; i < 22; i++) b.add('body', i % 3 ? 'dark' : 'g_cyan', xf(sphere(0.0036 + (i % 4) * 0.0005, 6, 4), [Math.sin(i * 2.4) * 0.0105, 0.1305, -0.247 + (i / 21) * 0.074], [i * 40, i * 25, 0], [1, 0.62, 1.1]));
  for (let i = 0; i < 6; i++) b.add('body', 'steelLight', xf(box(0.034, 0.0028, 0.0034, 0.0008), [0, 0.1348, -0.246 + i * 0.0144])); for (const s of [-1, 1]) b.add('body', 'steelLight', xf(box(0.0034, 0.0045, 0.088, 0.0012), [s * 0.0162, 0.134, -0.21]));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * 360; b.node(`ptA${i}`, 'body', [0, Y, 0.468], [0, 0, a]); b.node(`pt${i}`, `ptA${i}`, [0, 0.0265, 0]); b.add(`pt${i}`, 'white', profile(fillet([[-0.004, -0.0028], [-0.004, 0.0028], [0.022, 0.0042], [0.046, -0.0035], [0.024, -0.0012]], [0.001, 0.001, 0.01, 0.0005, 0.01]), 0.0185, 0.0014)); b.add(`pt${i}`, 'g_cyan', xf(sbox(0.0035, 0.0006, 0.024), [0, 0.0042, 0.012], [-3, 0, 0])); }
  b.marker('muzzle', [0, Y, 0.5]);
  // top carry rail + holo sight with ring reticle
  topRail(b, 'body', -0.15, 0.08, 0.134);
  b.add('body', 'polySmooth', xf(box(0.034, 0.012, 0.05, 0.003), [0, 0.14, 0.0]));
  const ow = 0.02;
  b.add('body', 'polySmooth', xf(section(fillet([[-ow, 0], [ow, 0], [ow, 0.036], [-ow, 0.036]], 0.008), 0.04, 0.002, [fillet([[-ow + 0.004, 0.004], [ow - 0.004, 0.004], [ow - 0.004, 0.032], [-ow + 0.004, 0.032]], 0.006).reverse()]), [0, 0.146, -0.02]));
  b.add('body', 'glass', xf(sbox(0.032, 0.028, 0.001), [0, 0.164, 0.012]));
  b.add('body', 'g_cyan', xf(torusZ(0.0042, 0.00045, 24, 4), [0, 0.164, 0.0]));
  b.add('body', 'g_cyan', xf(sphere(0.0006, 6, 4), [0, 0.164, 0.0]));
  b.marker('sight', [0, 0.164, 0.0]);
  // grip + guard (integrated, white)
  pistolGrip(b, 'body', 'polymer', { top: 0.04, bot: -0.075, rake: 14, w: 0.032, depth: 0.044, cap: 'white' });
  triggerGuard(b, 'body', 'white', { z0: 0.022, z1: 0.09, yTop: 0.042, yBot: 0.004, w: 0.016, trigZ: 0.045, trigY: 0.022 });
  // power cell (glass housing + glowing core) in the butt
  const MP = [0, 0.03, 0.135];
  b.node('mag', 'body', MP);
  const cell = (g) => g.rotateX(Math.PI / 2); // lathe along Z -> along -Y (vertical cell)
  b.add('mag', 'steel', cell(latheZ([[0.0001, 0.12], [0.017, 0.12], [0.021, 0.114], [0.021, 0.1], [0.0001, 0.1]], 16)));
  b.add('mag', 'steel', cell(latheZ([[0.0001, 0.008], [0.019, 0.008], [0.019, -0.01], [0.0001, -0.01]], 16)));
  b.add('mag', 'g_cyan', cell(cylZ(0.01, 0.01, 0.09, 12)).translate(0, -0.055, 0));
  b.add('mag', 'glass', cell(cylZ(0.019, 0.019, 0.092, 16, true)).translate(0, -0.055, 0));
  for (const a of [0, 2.1, 4.2]) b.add('mag', 'steel', xf(box(0.004, 0.092, 0.004, 0.001), [Math.cos(a) * 0.019, -0.055, Math.sin(a) * 0.019]));
  b.add('mag', 'hazard', xf(cylY_(0.0212, 0.008), [0, -0.106, 0]));
  // display
  b.add('body', 'black', xf(box(0.004, 0.02, 0.034, 0.002), [0.0262, 0.1, -0.1]));
  b.marker('display', [0.0285, 0.1, -0.1], 'body', [0, 90, 0]);
  b.markerG('rh', [0, 0, 0], 'body', [14, 0, 0]);
  const lhRest = [0, 0.05, 0.23], lhRestR = UNDER;
  b.markerG('lh', lhRest, 'body', lhRestR);
  const gun = b.build(decalMaterial('plasma_ember', ['PX-2 EMBER', 'PLASMA CELL 24', 'WARNING: 9000K'], '#40e8ff'));
  let heatK = 0;
  return {
    template: gun,
    spec: {
      length: 0.8,
      hands: {
        R: { marker: 'rh', opts: { a: 0.0165, b: 0.022, top: 0.026, trigger: toGrip([0, 0.022, 0.045], 14), thumb: 'side' } },
        L: { marker: 'lh', opts: { a: 0.025, b: 0.024, top: 0.03, thumb: 'along', beta: 18, hint: [0.55, 0.3] } },
      },
      hip: [0.23, -0.24, -0.48], hipRot: [4, 13, -4], adsDist: 0.2, shoulderR: [0.3, -0.5, -0.15], shoulderL: [-0.2, -0.6, -0.45],
      recoil: { kick: 0.03, rise: 0.035, roll: 0.02, side: 0.012 },
      flash: { color: 0x40d8ff, scale: 1.1 }, casing: null,
      glows: ['g_cyan', 'g_heat'],
      display: { w: 0.03, h: 0.016 },
      drawDisplay(g, s) {
        const f = s.magSize ? (s.ammo || 0) / s.magSize : 1;
        g.fillStyle = '#40e8ff'; g.font = 'bold 18px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(`${Math.round(f * 100)}%`, 32, 13);
        for (let i = 0; i < 8; i++) { g.fillStyle = i / 8 < f ? '#40e8ff' : '#0b3340'; g.fillRect(4 + i * 7.2, 25, 6, 4); }
      },
      reload: magReload({
        mag: 'mag', magPos: MP, hold: [0, -0.085, 0.0], holdR: [-4, 0, -6],
        out: [0.0, -0.32, 0.04], pouch: [0.12, -0.3, 0.12], pre: [0, -0.05, 0.0], preR: [-8, 0, 0], dropTumble: [20, 0, 40],
        tilt: [10, -6, -24], tiltP: [-0.05, 0.06, 0.02], lhRest, lhRestR,
        bolt: null,
      }),
      onUpdate(rig, dt, s) {
        { const f = rig.shots ? Math.max(0, 1 - rig.fireT / 0.28) : 0; for (let i = 0; i < 6; i++) setNode(rig.nodes[`pt${i}`], null, [-8 - 34 * f * f - 14 * (s.heat || 0), 0, 0]); }
        const fk = cycleK(rig, 0.01, 0.12);
        heatK = Math.max(0, heatK - dt * 0.6);
        if (fk > 0.9 && rig.fireT < dt * 1.5) heatK = Math.min(1, heatK + 0.12);
        const cellF = s.magSize ? 0.35 + 0.65 * ((s.ammo || 0) / s.magSize) : 1;
        glowLevel(rig, 'g_cyan', (0.8 + fk * 1.6) * (rig.reload.active ? 0.6 : cellF) + Math.sin(rig.t * 9) * 0.05);
        glowMix(rig, 'g_heat', 0.15 + heatK * 14, 1, 0.35, 0.08, 1);
      },
    },
  };
}

// ===================================================================== ARC-5 Stormcaller
export function buildStormcaller() {
  const b = new GunBuilder('arc_tesla');
  const Y = 0.09;
  // rear housing
  b.add('body', 'navy', profile(fillet([[-0.19, 0.04], [-0.2, 0.13], [-0.16, 0.145], [0.1, 0.145], [0.14, 0.125], [0.14, 0.055], [0.1, 0.04], [0.03, 0.04]], [0.01, 0.01, 0.02, 0.02, 0.01, 0.01, 0.01, 0.004]), 0.064, 0.008));
  b.add('body', 'steel', profile(fillet([[-0.18, 0.07], [-0.18, 0.1], [0.13, 0.1], [0.13, 0.07]], 0.004), 0.068, 0.003));
  b.add('body', 'rubber', profile(fillet([[-0.26, 0.03], [-0.26, 0.13], [-0.19, 0.13], [-0.19, 0.05]], 0.012), 0.05, 0.008));
  b.add('body', 'steel', xf(cylZ(0.012, 0.012, 0.07, 12), [0, 0.09, -0.21]));
  // radiator fins on both sides (heat glows between)
  for (const sx of [-1, 1]) {
    for (let i = 0; i < 7; i++) b.add('body', 'steelLight', xf(box(0.012, 0.05, 0.003, 0.0008), [sx * 0.037, 0.087, -0.12 + i * 0.016]));
    b.add('body', 'g_heat', xf(box(0.004, 0.044, 0.1, 0.001), [sx * 0.033, 0.087, -0.072]));
    hazardBand(b, 'body', [sx * 0.0325, 0.128, 0.05], [0.002, 0.014, 0.08]);
    screws(b, 'body', sx * 0.0322, [[0.05, -0.15], [0.05, 0.1], [0.135, -0.1]], 0.0024);
  }
  b.add('body', 'decal', xf(new PlaneG(0.06, 0.06), [0.0345, 0.06, 0.05], [0, 90, 0]));
  // twin capacitor canisters on top + cables
  for (const sx of [-1, 1]) {
    const cx = sx * 0.036, cy = 0.152;
    b.add('body', 'navy', xf(latheZ([[0.012, 0], [0.014, 0.004], [0.014, 0.16], [0.01, 0.166]], 16), [cx, cy, -0.15]));
    b.add('body', 'copper', xf(cylZ(0.0145, 0.0145, 0.012, 16), [cx, cy, -0.14]));
    b.add('body', 'copper', xf(cylZ(0.0145, 0.0145, 0.012, 16), [cx, cy, 0.0]));
    b.add('body', 'hazard', xf(cylZ(0.0143, 0.0143, 0.03, 16), [cx, cy, -0.07]));
    b.add('body', 'black', hose([[cx, cy, 0.015], [sx * 0.04, 0.14, 0.07], [sx * 0.034, 0.115, 0.14], [sx * 0.03, 0.1, 0.2]], 0.0045, 20, 6));
    b.add('body', 'steel', xf(box(0.012, 0.012, 0.16, 0.003), [sx * 0.026, 0.146, -0.07]));
  }
  b.add('body', 'orange', hose([[0.012, 0.15, 0.0], [0.016, 0.15, 0.08], [0.024, 0.125, 0.16], [0.03, 0.095, 0.22]], 0.003, 16, 5));
  b.add('body', 'steel', xf(box(0.03, 0.03, 0.06, 0.004), [0, 0.16, 0.05]));
  // vent flaps (open when overheated)
  b.node('vent', 'body', [0, 0.143, -0.17]);
  for (let i = 0; i < 2; i++) b.addG('vent', 'steelLight', xf(box(0.05, 0.004, 0.024, 0.0015), [0, 0.144, -0.155 + i * 0.028]));
  b.add('body', 'g_heat', xf(box(0.046, 0.002, 0.05, 0.001), [0, 0.1442, -0.14]));
  // core tube + copper coil + insulators + emitter prongs
  b.add('body', 'steel', xf(cylZ(0.019, 0.019, 0.26, 16), [0, Y, 0.26]));
  b.add('body', 'copper', coil(0.026, 0.0035, 0.17, 11, 0.14), [0, Y, 0]);
  b.add('body', 'g_arc', xf(cylZ(0.0195, 0.0195, 0.17, 16, true), [0, Y, 0.225]));
  b.add('body', 'black', xf(torusZ(0.03, 0.004, 20, 6), [0, Y, 0.135]));
  b.add('body', 'black', xf(torusZ(0.03, 0.004, 20, 6), [0, Y, 0.315]));
  for (let i = 0; i < 4; i++) b.add('body', 'ceramic', xf(latheZ([[0.018, 0], [0.03, 0.004], [0.03, 0.008], [0.018, 0.012]], 20), [0, Y, 0.322 + i * 0.013]));
  b.add('body', 'steel', xf(latheZ([[0.02, 0], [0.026, 0.01], [0.022, 0.02]], 16), [0, Y, 0.372]));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const c = Math.cos(a), s = Math.sin(a);
    b.add('body', 'steelLight', hose([[c * 0.022, Y + s * 0.022, 0.38], [c * 0.036, Y + s * 0.036, 0.41], [c * 0.03, Y + s * 0.03, 0.45], [c * 0.012, Y + s * 0.012, 0.48]], 0.0042, 14, 6));
    b.add('body', 'g_arc', xf(sphere(0.0045, 8, 6), [c * 0.012, Y + s * 0.012, 0.482]));
  }
  b.add('body', 'steelLight', xf(cylZ(0.004, 0.004, 0.08, 8), [0, Y, 0.43]));
  // bottled storm on the spine, and an anemometer that spins up with the heat
  b.add('body', 'copper', xf(latheZ([[0.021, 0], [0.023, 0.003], [0.021, 0.008]], 26).rotateX(-Math.PI / 2), [0, 0.144, -0.06])); b.add('body', 'glass', xf(sphere(0.0195, 26, 18), [0, 0.158, -0.06])); b.node('storm', 'body', [0, 0.158, -0.06]);
  for (let i = 0; i < 9; i++) { const q = i * 2.4; b.add('storm', i % 3 ? 'white' : 'steelLight', xf(sphere(0.0048 + (i % 3) * 0.0011, 10, 8), [Math.cos(q) * 0.0085, 0.003 + (i % 2) * 0.0026, Math.sin(q) * 0.0085], null, [1.2, 0.7, 1.2])); }
  b.node('bolts', 'storm', [0, 0, 0]); for (let i = 0; i < 3; i++) { const q = i * 2.1, P = [[0, 0.001], [0.002, -0.004], [-0.0012, -0.0065], [0.0014, -0.0128]].map(([x, y]) => [Math.cos(q) * 0.006 + x, y, Math.sin(q) * 0.006]); for (let k = 0; k < 3; k++) b.add('bolts', 'g_arc', rod(P[k], P[k + 1], 0.0007, 4)); }
  b.add('body', 'black', xf(cylZ(0.0022, 0.003, 0.024, 10).rotateX(-Math.PI / 2), [-0.036, 0.152, 0.105])); b.node('cups', 'body', [-0.036, 0.1645, 0.105]); b.add('cups', 'copper', sphere(0.0034, 12, 8)); for (let i = 0; i < 3; i++) { const q = i * Math.PI * 2 / 3; b.add('cups', 'steelLight', rod([0, 0, 0], [Math.cos(q) * 0.0145, 0, Math.sin(q) * 0.0145], 0.0008, 5)); b.add('cups', 'copper', xf(sphere(0.0044, 12, 8), [Math.cos(q) * 0.0165, 0, Math.sin(q) * 0.0165], [0, -q * 57.3, 0], [1, 1, 0.55])); }
  b.node('electrode', 'body', [0, Y, 0.475]);
  b.add('electrode', 'g_arc', sphere(0.008, 12, 10));
  b.marker('muzzle', [0, Y, 0.485]);
  // vertical foregrip under the core
  b.add('body', 'steel', xf(box(0.03, 0.016, 0.05, 0.004), [0, Y - 0.026, 0.21]));
  b.add('body', 'polymer', profile(fillet([[0.19, Y - 0.032], [0.226, Y - 0.032], [0.222, Y - 0.14], [0.194, Y - 0.14]], [0, 0, 0.012, 0.012]), 0.032, 0.009));
  // grip + guard
  pistolGrip(b, 'body', 'polymer', { top: 0.042, bot: -0.072, rake: 14, w: 0.032, depth: 0.044 });
  triggerGuard(b, 'body', 'steel', { z0: 0.022, z1: 0.09, yTop: 0.042, yBot: 0.004, w: 0.014, trigZ: 0.045, trigY: 0.022 });
  // sight
  const ret = reflexSight(b, 'body', 0.05, 0.175, { w: 0.032, h: 0.03, len: 0.045, glow: 'g_reticle' });
  b.marker('sight', ret);
  // heat display
  b.add('body', 'black', xf(box(0.004, 0.022, 0.036, 0.002), [0.0335, 0.11, -0.02]));
  b.marker('display', [0.0358, 0.11, -0.02], 'body', [0, 90, 0]);
  b.markerG('rh', [0, 0, 0], 'body', [14, 0, 0]);
  const lhRest = [0, Y - 0.056, 0.209], lhRestR = [-8, 0, 0];
  b.markerG('lh', lhRest, 'body', lhRestR);
  const gun = b.build(decalMaterial('arc_tesla', ['ARC-5 STORMCALLER', 'HIGH VOLTAGE', 'DO NOT TOUCH PRONGS'], '#9fd8ff'));
  return {
    template: gun,
    spec: {
      length: 0.75,
      hands: {
        R: { marker: 'rh', opts: { a: 0.0165, b: 0.022, top: 0.026, trigger: toGrip([0, 0.022, 0.045], 14), thumb: 'side' } },
        L: { marker: 'lh', opts: { a: 0.0165, b: 0.017, top: 0.026, thumb: 'wrap', curl: 0.1 } },
      },
      hip: [0.23, -0.25, -0.48], hipRot: [4, 13, -4], adsDist: 0.2, shoulderR: [0.3, -0.5, -0.15], shoulderL: [-0.2, -0.6, -0.4],
      recoil: { kick: 0.04, rise: 0.035, roll: 0.03, side: 0.02 },
      flash: { color: 0x9fd8ff, scale: 1.3, time: 0.07 }, casing: null,
      glows: ['g_arc', 'g_heat'],
      display: { w: 0.032, h: 0.018 },
      displayKey: (s) => `${Math.round((s.heat || 0) * 20)}|${s.heat >= 0.98}`,
      drawDisplay(g, s) {
        const h = Math.min(1, s.heat || 0);
        g.fillStyle = h > 0.75 ? '#ff6a20' : '#9fd8ff'; g.font = 'bold 14px monospace'; g.textAlign = 'center'; g.textBaseline = 'middle';
        g.fillText(h > 0.75 ? 'VENT' : 'HEAT', 32, 10);
        g.fillStyle = '#0b2a3a'; g.fillRect(4, 20, 56, 8);
        g.fillStyle = h > 0.75 ? '#ff6a20' : '#5dc8ff'; g.fillRect(4, 20, 56 * h, 8);
      },
      reload: null,
      onUpdate(rig, dt, s) {
        { const f = rig.shots ? Math.max(0, 1 - rig.fireT / 0.3) : 0, h = s.heat || 0; rig.an = ((rig.an || 0) + dt * (1.2 + h * 22 + f * 16)) % 62.8318; if (rig.nodes.cups) rig.nodes.cups.rotation.y = rig.an; if (rig.nodes.storm) rig.nodes.storm.rotation.y = rig.an * 0.5; if (rig.nodes.bolts) rig.nodes.bolts.visible = f > 0.05 || Math.sin(rig.t * 7.3) * Math.sin(rig.t * 3.1) > 0.72; }
        const ch = s.charge || 0, heat = s.heat || 0;
        const fk = cycleK(rig, 0.01, 0.15);
        const flick = 0.75 + Math.random() * 0.5;
        glowLevel(rig, 'g_arc', (0.25 + ch * 2.2 + fk * 2.5) * (ch > 0 || fk > 0 ? flick : 1));
        glowMix(rig, 'g_heat', 0.12 + heat * heat * 10, 1, 0.3, 0.06, 1);
        const e = rig.nodes.electrode;
        if (e) e.scale.setScalar(1 + ch * 0.6 * flick + fk * 0.8);
        // vents open as heat climbs, steam-shake when venting
        const open = Math.min(1, Math.max(0, (heat - 0.55) / 0.3));
        setNode(rig.nodes.vent, null, [-70 * open, 0, 0]);
        if (heat > 0.85) rig.off.p.x += (Math.random() - 0.5) * 0.002;
        if (ch > 0) { rig.off.p.x += (Math.random() - 0.5) * 0.0025 * ch; rig.off.p.y += (Math.random() - 0.5) * 0.0025 * ch; }
      },
    },
  };
}

// ===================================================================== RG-1 Lance (railgun)
export function buildLance() {
  const b = new GunBuilder('rail_lance');
  const Y = 0.09;
  // receiver
  b.add('body', 'navy', profile(fillet([[-0.13, 0.035], [-0.13, 0.135], [0.2, 0.135], [0.24, 0.115], [0.24, 0.06], [0.2, 0.04], [0.03, 0.04]], [0.01, 0.01, 0.02, 0.01, 0.01, 0.01, 0.004]), 0.062, 0.007));
  b.add('body', 'white', profile(fillet([[-0.12, 0.1], [-0.12, 0.128], [0.15, 0.128], [0.2, 0.11], [0.2, 0.1]], 0.006), 0.066, 0.004));
  b.add('body', 'decal', xf(new PlaneG(0.07, 0.07), [0.0322, 0.07, -0.06], [0, 90, 0]));
  // capacitor stock with window
  const st = fillet([[-0.13, 0.03], [-0.13, 0.13], [-0.38, 0.12], [-0.38, 0.01], [-0.3, 0.0], [-0.16, 0.03]], [0, 0.01, 0.008, 0.01, 0.02, 0]);
  b.add('body', 'navy', profile(st, 0.056, 0.008, [fillet([[-0.16, 0.055], [-0.33, 0.055], [-0.33, 0.1], [-0.16, 0.1]], 0.008).reverse()]));
  b.add('body', 'polySmooth', xf(box(0.04, 0.05, 0.18, 0.004), [0, 0.0775, -0.245]));
  for (let i = 0; i < 3; i++) b.add('body', 'g_blue', xf(cylZ(0.007, 0.007, 0.16, 12), [0.012 - i * 0.012, 0.078, -0.245]));
  b.add('body', 'glass', xf(box(0.058, 0.047, 0.172, 0.003), [0, 0.0775, -0.245]));
  b.add('body', 'rubber', xf(box(0.06, 0.13, 0.016, 0.006, 2), [0, 0.065, -0.385]));
  // twin rails + clamps
  for (const sy of [1, -1]) {
    b.add('body', 'steel', xf(box(0.034, 0.016, 0.52, 0.003, 2), [0, Y + sy * 0.024, 0.48]));
    b.add('body', 'copper', xf(box(0.02, 0.003, 0.5, 0.001), [0, Y + sy * 0.0155, 0.48]));
    b.add('body', 'steelLight', profile(fillet([[0.74, Y + sy * 0.016], [0.77, Y + sy * 0.03], [0.74, Y + sy * 0.032], [0.72, Y + sy * 0.032]], 0.003), 0.034, 0.003));
  }
  b.add('body', 'g_blue', xf(box(0.004, 0.022, 0.5, 0.001), [0, Y, 0.48]));
  for (let i = 0; i < 6; i++) {
    const z = 0.27 + i * 0.085;
    const outer = fillet([[-0.026, -0.04], [0.026, -0.04], [0.026, 0.04], [-0.026, 0.04]], 0.008), inner = fillet([[-0.018, -0.033], [0.018, -0.033], [0.018, 0.033], [-0.018, 0.033]], 0.004).reverse();
    b.add('body', i % 2 ? 'navy' : 'steel', xf(section(outer, 0.026, 0.003, [inner]), [0, Y, z - 0.013]));
    b.add('body', 'g_blue', xf(box(0.0015, 0.04, 0.008, 0.0005), [0.0265, Y, z]));
    b.add('body', 'g_blue', xf(box(0.0015, 0.04, 0.008, 0.0005), [-0.0265, Y, z]));
  }
  // jousting kit: vamplate in front of the hand, brass rim and rivets, and a swallow-tailed pennant
  b.add('body', 'white', xf(latheZ([[0.039, 0.03], [0.048, 0.004], [0.062, -0.007], [0.0665, -0.0085], [0.0655, -0.006], [0.052, 0.008], [0.044, 0.03], [0.041, 0.055]], 40), [0, Y, 0.372])); b.add('body', 'brass', xf(torusZ(0.066, 0.0024, 44, 7), [0, Y, 0.3645])); b.add('body', 'brass', xf(torusZ(0.0425, 0.002, 36, 6), [0, Y, 0.426]));
  for (let i = 0; i < 10; i++) { const a = (i / 10) * Math.PI * 2; b.add('body', 'brass', xf(sphere(0.0027, 10, 8), [Math.cos(a) * 0.0545, Y + Math.sin(a) * 0.0545, 0.3805])); if (i % 2) b.add('body', 'navy', xf(sphere(0.0075, 12, 8), [Math.cos(a) * 0.0468, Y + Math.sin(a) * 0.0468, 0.397], [0, 0, a * 57.3], [0.3, 0.75, 1.9])); }
  b.add('body', 'brass', xf(box(0.004, 0.066, 0.006, 0.0015), [0.0295, Y, 0.655])); let pn = 'body', pp = [0.0318, Y + 0.004, 0.652]; const HT = [0.029, 0.024, 0.0195, 0.015, 0.0115];
  for (let i = 0; i < 4; i++) { b.node(`flag${i}`, pn, pp); const h = HT[i], h1 = HT[i + 1], L = 0.031; b.add(`flag${i}`, i % 2 ? 'white' : 'red', profile(i < 3 ? [[0.0005, -h], [0.0005, h], [-L, h1], [-L, -h1]] : [[0.0005, -h], [0.0005, h], [-L * 1.35, h1], [-L * 0.55, 0], [-L * 1.35, -h1]], 0.0013, 0.0003)); pn = `flag${i}`; pp = [0, 0, -L]; }
  b.marker('muzzle', [0, Y, 0.77]);
  // underslung grip
  b.add('body', 'steel', xf(box(0.03, 0.016, 0.06, 0.004), [0, Y - 0.046, 0.3]));
  b.add('body', 'polymer', profile(fillet([[0.28, Y - 0.052], [0.318, Y - 0.052], [0.314, Y - 0.16], [0.284, Y - 0.16]], [0, 0, 0.012, 0.012]), 0.032, 0.009));
  // grip + guard
  pistolGrip(b, 'body', 'polymer', { top: 0.042, bot: -0.072, rake: 14, w: 0.032, depth: 0.044 });
  triggerGuard(b, 'body', 'navy', { z0: 0.022, z1: 0.09, yTop: 0.042, yBot: 0.004, w: 0.014, trigZ: 0.045, trigY: 0.022 });
  // scope
  topRail(b, 'body', -0.1, 0.18, 0.141);
  const sc = scope(b, 'body', -0.07, 0.172, { len: 0.26, r: 0.017, obj: 0.025, mat: 'navy', glowLens: 'g_blue' });
  b.marker('sight', sc.eye);
  // power cell (left side slot)
  b.add('body', 'black', xf(box(0.006, 0.04, 0.09, 0.004), [0.031, 0.072, 0.09]));
  const MP = [0.03, 0.072, 0.09];
  b.node('mag', 'body', MP);
  b.addG('mag', 'steel', xf(box(0.016, 0.034, 0.08, 0.004, 2), [0.034, 0.072, 0.09]));
  b.addG('mag', 'g_blue', xf(box(0.002, 0.02, 0.05, 0.001), [0.0425, 0.072, 0.09]));
  b.addG('mag', 'hazard', xf(box(0.0165, 0.034, 0.012, 0.002), [0.034, 0.072, 0.135]));
  b.markerG('rh', [0, 0, 0], 'body', [14, 0, 0]);
  const lhRest = [0, Y - 0.08, 0.299], lhRestR = [-8, 0, 0];
  b.markerG('lh', lhRest, 'body', lhRestR);
  const gun = b.build(decalMaterial('rail_lance', ['RG-1 LANCE', 'MAGNETIC RAIL 40MJ', 'STAND CLEAR OF RAILS'], '#7ab8ff'));
  return {
    template: gun,
    spec: {
      length: 1.15,
      hands: {
        R: { marker: 'rh', opts: { a: 0.0165, b: 0.022, top: 0.026, trigger: toGrip([0, 0.022, 0.045], 14), thumb: 'side' } },
        L: { marker: 'lh', opts: { a: 0.0165, b: 0.017, top: 0.026, thumb: 'wrap', curl: 0.1 } },
      },
      hip: [0.24, -0.25, -0.5], hipRot: [4, 13, -4], adsDist: 0.1, shoulderR: [0.3, -0.5, -0.15], shoulderL: [-0.2, -0.62, -0.42],
      recoil: { kick: 0.11, rise: 0.12, roll: 0.04, side: 0.02 }, recoilK: 160,
      flash: { color: 0x7ab8ff, scale: 1.6, time: 0.08 }, casing: null,
      glows: ['g_blue'],
      reload: magReload({
        mag: 'mag', magPos: MP, hold: [0.035, 0, 0], holdR: [0, 0, -90],
        out: [0.3, -0.2, 0.0], pouch: [0.2, -0.3, 0.0], pre: [0.06, 0, 0], preR: [0, 0, 0], dropTumble: [0, 30, 60],
        tilt: [0, 6, -16], tiltP: [-0.07, 0.04, 0.04], lhRest, lhRestR, bolt: null,
      }),
      onUpdate(rig, dt, s) {
        { const f = rig.shots ? Math.max(0, 1 - rig.fireT / 0.9) : 0, w = 5 + f * 22; for (let i = 0; i < 4; i++) setNode(rig.nodes[`flag${i}`], null, [f * 3, (i ? 0 : 7) + Math.sin(rig.t * (2.4 + f * 16) - i * 1.1) * w * (0.5 + i * 0.25), 0]); }
        const ch = s.charge || 0;
        const fk = cycleK(rig, 0.01, 0.4);
        glowLevel(rig, 'g_blue', 0.35 + ch * ch * 2.6 + fk * 3 + (ch > 0.98 ? Math.sin(rig.t * 40) * 0.4 : 0));
        if (ch > 0) { rig.off.p.x += (Math.random() - 0.5) * 0.002 * ch; rig.off.p.y += (Math.random() - 0.5) * 0.002 * ch; }
      },
    },
  };
}
