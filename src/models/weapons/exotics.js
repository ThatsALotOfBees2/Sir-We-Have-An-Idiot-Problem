// Hand-built signature guns: FL-6 Scorcher, CR-1 Rimefang, GR-7 Magnetar, GL-9 Hailstorm.
// These don't use the forge archetypes on purpose: each one has its own silhouette and moving parts.
// Gun space: grip axis through origin, barrel +Z, +Y up, shooter's left = +X.
import { PlaneGeometry as PlaneG } from 'three';
import { GunBuilder, decalMaterial, box, sbox, cylZ, cylX, cylY, latheZ, profile, plan, section, fillet, xf, torusZ, sphere, hose, rod, coil, hexX } from './kit.js';
import { pistolGrip, triggerGuard, reflexSight, pins, screws, toGrip, hazardBand } from './parts.js';
import { magReload } from './reloads.js';
import { UNDER } from './hands.js';
import { setNode, cycleK, glowLevel, glowMix } from './common.js';

const D2R = Math.PI / 180;
const TAU = Math.PI * 2;
const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
const ammoK = (s) => (s.magSize ? clamp01((s.ammo ?? s.magSize) / s.magSize) : 1);

/** Vertical foregrip hanging from yTop at z; returns the support-hand rest point. */
function foregrip(b, z, yTop, mat = 'polymer', len = 0.105) {
  b.add('body', 'black', xf(box(0.026, 0.012, 0.046, 0.003), [0, yTop - 0.004, z]));
  b.add('body', mat, profile(fillet([[z - 0.018, yTop - 0.008], [z + 0.018, yTop - 0.008], [z + 0.015, yTop - len], [z - 0.016, yTop - len]], [0, 0, 0.012, 0.012]), 0.031, 0.009));
  for (let i = 0; i < 3; i++) b.add('body', 'rubber', xf(box(0.033, 0.004, 0.026, 0.002), [0, yTop - 0.036 - i * 0.02, z]));
  return [0, yTop - 0.032, z];
}
const HANDS = (trig, rake, L) => ({
  R: { marker: 'rh', opts: { a: 0.0165, b: 0.022, top: 0.026, trigger: toGrip(trig, rake), thumb: 'side' } },
  L: { marker: 'lh', opts: L || { a: 0.0155, b: 0.016, top: 0.028, thumb: 'wrap', curl: 0.1 } },
});

// ===================================================================== FL-6 Scorcher
// Pipework lance: pressure bottle for a stock, slung fuel bottle, caged pipe, burnt copper bell, live pilot flame.
export function buildScorcher() {
  const b = new GunBuilder('fl_scorcher');
  const Y = 0.102, rake = 14;
  // rear pressure bottle (is the stock)
  const TY = 0.07;
  b.add('body', 'red', xf(latheZ([[0.0001, -0.325], [0.022, -0.322], [0.039, -0.305], [0.046, -0.28], [0.046, -0.12], [0.039, -0.095], [0.022, -0.078], [0.0001, -0.075]], 28), [0, TY, 0]));
  for (const z of [-0.265, -0.135]) b.add('body', 'steel', xf(latheZ([[0.0462, -0.007], [0.049, -0.005], [0.049, 0.005], [0.0462, 0.007]], 28), [0, TY, z]));
  b.add('body', 'hazard', xf(cylZ(0.0466, 0.0466, 0.028, 28, true), [0, TY, -0.2]));
  b.add('body', 'steel', xf(latheZ([[0.03, -0.012], [0.04, 0], [0.028, 0.02]], 20), [0, TY, -0.325]));
  b.add('body', 'rubber', profile(fillet([[-0.35, TY + 0.056], [-0.334, TY + 0.05], [-0.33, TY], [-0.334, TY - 0.07], [-0.352, TY - 0.078], [-0.346, TY]], 0.005), 0.044, 0.008));
  b.add('body', 'brass', xf(cylZ(0.012, 0.015, 0.03, 6), [0, TY + 0.012, -0.065]));
  // lower frame plate that ties bottle, grip and valve block together
  b.add('body', 'steel', profile(fillet([[-0.13, 0.026], [-0.12, 0.05], [0.12, 0.076], [0.12, 0.048], [0.08, 0.038], [-0.05, 0.034]], 0.005), 0.026, 0.004));
  // valve block
  b.add('body', 'black', xf(box(0.05, 0.052, 0.09, 0.007, 2), [0, 0.1, 0.03]));
  b.add('body', 'steelLight', xf(box(0.054, 0.012, 0.07, 0.003), [0, 0.1, 0.03]));
  screws(b, 'body', 0.0256, [[0.118, -0.004], [0.118, 0.064], [0.082, -0.004], [0.082, 0.064]], 0.003);
  b.add('body', 'decal', xf(new PlaneG(0.05, 0.05), [0.0132, 0.052, -0.01], [0, 90, 0]));
  // hand wheel on the left of the block
  b.node('valve', 'body', [0.05, 0.1, 0.03]);
  b.add('body', 'brass', xf(cylX(0.006, 0.03, 10), [0.036, 0.1, 0.03]));
  b.add('valve', 'red', torusZ(0.02, 0.0034, 22, 7).rotateY(Math.PI / 2));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU; b.add('valve', 'red', rod([0, 0, 0], [0, Math.cos(a) * 0.019, Math.sin(a) * 0.019], 0.0022, 6)); }
  b.add('valve', 'brass', hexX(0.005, 0.01));
  // pressure gauge facing the shooter
  const G = [0.03, 0.142, -0.012];
  b.add('body', 'brass', rod([0.022, 0.12, 0.0], [G[0], G[1], 0.0], 0.004));
  b.add('body', 'brass', xf(cylZ(0.0185, 0.0185, 0.014, 24), [G[0], G[1], G[2] + 0.004]));
  b.add('body', 'ceramic', xf(cylZ(0.016, 0.016, 0.001, 24), [G[0], G[1], G[2] - 0.0034]));
  for (let i = 0; i < 9; i++) { const a = (-120 + i * 30) * D2R; b.add('body', i < 2 ? 'red' : 'dark', xf(sbox(0.0012, 0.004, 0.0006), [G[0] - Math.sin(a) * 0.0128, G[1] + Math.cos(a) * 0.0128, G[2] - 0.0041], [0, 0, a / D2R])); }
  b.node('needle', 'body', [G[0], G[1], G[2] - 0.0046]);
  b.add('needle', 'red', xf(sbox(0.0016, 0.0125, 0.0006), [0, 0.005, 0]));
  b.add('needle', 'dark', cylZ(0.0024, 0.0024, 0.0012, 10));
  // main fuel pipe with flanges
  b.add('body', 'steelLight', xf(cylZ(0.0125, 0.0125, 0.45, 18), [0, Y, 0.29]));
  for (const z of [0.082, 0.3, 0.505]) {
    b.add('body', 'steel', xf(cylZ(0.024, 0.024, 0.01, 20), [0, Y, z]));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; b.add('body', 'brass', xf(cylZ(0.0026, 0.0026, 0.015, 6), [Math.cos(a) * 0.0185, Y + Math.sin(a) * 0.0185, z])); }
  }
  // open heat cage around the hot half
  for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU + 0.39; b.add('body', 'steel', rod([Math.cos(a) * 0.023, Y + Math.sin(a) * 0.023, 0.305], [Math.cos(a) * 0.031, Y + Math.sin(a) * 0.031, 0.5], 0.0024, 6)); }
  for (const [z, r] of [[0.35, 0.0258], [0.4, 0.028], [0.45, 0.03]]) b.add('body', 'steel', xf(torusZ(r, 0.0026, 24, 5), [0, Y, z]));
  b.add('body', 'g_heat', xf(cylZ(0.0132, 0.0132, 0.17, 18, true), [0, Y, 0.41]));
  // burnt copper bell
  b.add('body', 'copper', xf(latheZ([[0.015, 0], [0.018, 0.012], [0.02, 0.03], [0.028, 0.06], [0.04, 0.085], [0.0425, 0.09], [0.039, 0.0905], [0.026, 0.063], [0.015, 0.03]], 28), [0, Y, 0.51]));
  b.add('body', 'steel', xf(torusZ(0.0415, 0.003, 28, 6), [0, Y, 0.6]));
  b.add('body', 'g_heat', xf(latheZ([[0.012, 0.0], [0.016, 0.02], [0.026, 0.045]], 24), [0, Y, 0.543]));
  b.add('body', 'dark', xf(cylZ(0.012, 0.012, 0.002, 14), [0, Y, 0.54]));
  // pilot light: gas line under the pipe up to the bell lip, small live flame
  b.add('body', 'brass', hose([[0.012, 0.078, 0.07], [0.022, 0.066, 0.16], [0.02, 0.062, 0.34], [0.008, 0.05, 0.5], [0, 0.046, 0.585], [0, 0.052, 0.612]], 0.0034, 40, 7));
  b.add('body', 'steel', xf(cylY(0.006, 0.014, 10), [0, 0.054, 0.614]));
  b.node('pilot', 'body', [0, 0.06, 0.614]);
  b.add('pilot', 'g_amber', xf(cylZ(0.0004, 0.0044, 0.024, 8).rotateX(-Math.PI / 2), [0, 0.012, 0]));
  b.add('pilot', 'g_amber', sphere(0.0045, 8, 6));
  // rubber feed line looping from the rear bottle to the slung one
  b.add('body', 'rubber', hose([[-0.006, TY + 0.012, -0.06], [-0.04, 0.09, -0.04], [-0.046, 0.06, 0.04], [-0.034, 0.046, 0.1], [-0.012, 0.045, 0.118]], 0.0062, 30, 8));
  b.add('body', 'brass', xf(cylZ(0.0078, 0.0078, 0.012, 8), [-0.045, 0.066, 0.02], [-18, 0, 0]));
  // slung fuel bottle (the magazine): hangs in two saddles between trigger and foregrip
  const MP = [0, 0.034, 0.19], BY = -0.036;
  for (const z of [0.14, 0.25]) b.add('body', 'steel', profile(fillet([[z - 0.008, 0.095], [z + 0.008, 0.095], [z + 0.012, 0.028], [z - 0.012, 0.028]], 0.003), 0.02, 0.003));
  b.node('mag', 'body', MP);
  b.add('mag', 'red', xf(latheZ([[0.0001, -0.093], [0.018, -0.09], [0.032, -0.076], [0.036, -0.058], [0.036, 0.058], [0.032, 0.076], [0.018, 0.09], [0.0001, 0.093]], 26), [0, BY, 0]));
  b.add('mag', 'hazard', xf(cylZ(0.0366, 0.0366, 0.022, 26, true), [0, BY, 0]));
  for (const z of [-0.05, 0.06]) { b.add('mag', 'steelLight', xf(torusZ(0.0366, 0.0024, 26, 5), [0, BY, z])); b.add('mag', 'steel', xf(box(0.016, 0.012, 0.016, 0.003), [0, 0.004, z])); }
  b.add('mag', 'brass', xf(cylZ(0.01, 0.012, 0.018, 6), [0, BY, -0.098]));
  // foregrip, trigger group
  b.add('body', 'steel', profile(fillet([[0.29, 0.09], [0.36, 0.09], [0.352, 0.05], [0.304, 0.05]], 0.004), 0.022, 0.003));
  const lhRest = foregrip(b, 0.328, 0.056, 'polymer', 0.108), lhRestR = [-8, 0, 0];
  pistolGrip(b, 'body', 'polymer', { top: 0.04, bot: -0.076, rake, w: 0.032, depth: 0.044, cap: 'red' });
  triggerGuard(b, 'body', 'steel', { z0: 0.022, z1: 0.078, yTop: 0.042, yBot: 0.004, w: 0.014, trigZ: 0.044, trigY: 0.022 });
  // sights: wide ring + bead
  const SY = 0.176;
  b.add('body', 'black', xf(box(0.008, 0.034, 0.01, 0.002), [0, 0.142, 0.05]));
  b.add('body', 'black', xf(torusZ(0.0165, 0.0018, 28, 6), [0, SY, 0.05]));
  b.add('body', 'black', rod([0, Y + 0.02, 0.505], [0, SY - 0.004, 0.505], 0.0022, 6));
  b.add('body', 'g_amber', xf(sphere(0.0028, 8, 6), [0, SY, 0.505]));
  b.marker('sight', [0, SY, 0.05]);
  b.marker('muzzle', [0, Y, 0.605]);
  b.markerG('rh', [0, 0, 0], 'body', [rake, 0, 0]);
  b.markerG('lh', lhRest, 'body', lhRestR);
  const gun = b.build(decalMaterial('fl_scorcher', ['FL-6 SCORCHER', 'GEL FUEL', 'SN 06-1600-F', 'SAFE  IGNITE', '! FLAMMABLE', '  CONTENTS'], '#ff8030'));
  return {
    template: gun,
    spec: {
      length: 0.96, hands: HANDS([0, 0.022, 0.044], rake),
      hip: [0.23, -0.25, -0.5], hipRot: [4, 13, -4], adsDist: 0.26, shoulderR: [0.3, -0.5, -0.15], shoulderL: [-0.25, -0.6, -0.4],
      recoil: { kick: 0.006, rise: 0.004, roll: 0.01, side: 0.006, shake: 0.004 }, recoilK: 320,
      flash: { color: 0xff7020, scale: 1.4, time: 0.1 }, casing: null, glows: ['g_heat'],
      reload: magReload({
        mag: 'mag', magPos: MP, hold: [0, BY - 0.03, 0], holdR: UNDER, out: [0.02, -0.34, 0.02], pouch: [0.14, -0.32, 0.14], pre: [0, -0.07, 0], preR: [8, 0, 0], dropTumble: [30, 0, 20],
        tilt: [8, -4, -26], tiltP: [-0.05, 0.06, 0.02], lhRest, lhRestR, bolt: null,
      }),
      onInit(rig) { rig.heatK = 0; rig.gaugeK = 1; },
      onUpdate(rig, dt, s) {
        const firing = rig.shots && rig.fireT < 0.14 ? 1 : 0;
        rig.heatK = clamp01((rig.heatK || 0) + dt * (firing ? 0.55 : -0.3));
        glowMix(rig, 'g_heat', 0.1 + rig.heatK * rig.heatK * 3.4, 1, 0.17, 0.02, 1);
        // gauge follows the fuel left and shivers under flow
        rig.gaugeK += ((rig.reload.active ? 0 : ammoK(s)) - rig.gaugeK) * Math.min(1, dt * 6);
        setNode(rig.nodes.needle, null, [0, 0, 120 - rig.gaugeK * 240 + firing * Math.sin(rig.t * 70) * 4]);
        rig.valveA = (rig.valveA || 0) + ((firing ? 70 : 0) - (rig.valveA || 0)) * Math.min(1, dt * 14);
        setNode(rig.nodes.valve, null, [rig.valveA, 0, 0]);
        const p = rig.nodes.pilot;
        if (p) p.scale.set(1, (firing ? 1.7 : 1) + Math.sin(rig.t * 31) * 0.18 + Math.sin(rig.t * 53) * 0.12, 1);
      },
    },
  };
}

// ===================================================================== CR-1 Rimefang
// Four ceramic fangs around an ice crystal, humped insulated shell with a see-through coolant core, round dewar flask.
export function buildRimefang() {
  const b = new GunBuilder('cr_rimefang');
  const Y = 0.09, rake = 14;
  // insulated shell with a window over the coolant core
  const shell = fillet([[-0.31, -0.006], [-0.325, 0.1], [-0.25, 0.132], [-0.12, 0.122], [0.0, 0.132], [0.14, 0.13], [0.225, 0.116], [0.232, 0.066], [0.17, 0.05], [0.07, 0.042], [-0.05, 0.04], [-0.13, 0.05], [-0.2, 0.046], [-0.262, -0.01]],
    [0.014, 0.016, 0.03, 0.05, 0.05, 0.03, 0.014, 0.012, 0.02, 0.01, 0.02, 0.03, 0.03, 0.014]);
  const win = fillet([[-0.03, 0.068], [0.15, 0.072], [0.165, 0.09], [0.15, 0.11], [-0.02, 0.112], [-0.045, 0.09]], 0.012).reverse();
  b.add('body', 'white', profile(shell, 0.054, 0.012, [win]));
  b.add('body', 'navy', profile(fillet([[-0.3, 0.052], [-0.3, 0.076], [-0.08, 0.084], [-0.08, 0.066]], 0.006), 0.057, 0.003));
  b.add('body', 'rubber', profile(fillet([[-0.33, -0.012], [-0.346, 0.1], [-0.31, 0.11], [-0.294, -0.012]], 0.006), 0.05, 0.008));
  // coolant core: glowing liquid column in a glass tube (level follows ammo)
  b.add('body', 'steel', xf(cylZ(0.021, 0.021, 0.016, 20), [0, Y, -0.04]));
  b.add('body', 'steel', xf(cylZ(0.021, 0.021, 0.016, 20), [0, Y, 0.158]));
  b.add('body', 'glass', xf(cylZ(0.0195, 0.0195, 0.19, 22, true), [0, Y, 0.06]));
  b.node('core', 'body', [0, Y, -0.032]);
  b.add('core', 'g_cyan', xf(cylZ(0.0085, 0.0085, 0.184, 14), [0, 0, 0.092]));
  for (let i = 0; i < 5; i++) b.add('body', 'navy', xf(torusZ(0.0205, 0.0022, 22, 5), [0, Y, -0.01 + i * 0.035]));
  // dorsal cooling fins on the hump
  for (let i = 0; i < 6; i++) b.add('body', 'navy', profile(fillet([[-0.262 + i * 0.022, 0.11], [-0.27 + i * 0.022, 0.15 - i * 0.003], [-0.262 + i * 0.022, 0.152 - i * 0.003], [-0.25 + i * 0.022, 0.11]], 0.002), 0.034, 0.002));
  b.add('body', 'decal', xf(new PlaneG(0.055, 0.055), [0.0275, 0.03, -0.27], [0, 90, 0]));
  screws(b, 'body', 0.0272, [[0.1, -0.29], [0.122, 0.17], [0.06, 0.17]], 0.0026);
  // front collar
  b.add('body', 'navy', xf(latheZ([[0.02, 0], [0.034, 0.004], [0.036, 0.022], [0.028, 0.034], [0.016, 0.036]], 24), [0, Y, 0.222]));
  b.add('body', 'g_cyan', xf(torusZ(0.0305, 0.0022, 26, 5), [0, Y, 0.254]));
  // ice crystal emitter
  const cry = (r, len, p, rot) => b.add('body', 'ice', xf(cylZ(0.0006, r, len, 6), p, rot));
  b.add('body', 'g_cyan', xf(cylZ(0.001, 0.0075, 0.13, 6), [0, Y, 0.32]));
  cry(0.013, 0.12, [0.004, Y + 0.004, 0.31], [-5, 4, 0]); cry(0.011, 0.1, [-0.007, Y - 0.005, 0.3], [9, -9, 20]);
  cry(0.009, 0.08, [0.008, Y - 0.008, 0.29], [14, 13, 40]); cry(0.009, 0.075, [-0.006, Y + 0.01, 0.288], [-15, -10, 10]);
  // fangs: upper / lower are big and curved, the side pair is slimmer. All hinge at the collar.
  const up = [[0.225, 0.118], [0.27, 0.139], [0.36, 0.145], [0.45, 0.133], [0.52, 0.108], [0.548, 0.09], [0.505, 0.099], [0.44, 0.112], [0.36, 0.12], [0.28, 0.115], [0.235, 0.104]];
  const R = [0.004, 0.02, 0.03, 0.03, 0.01, 0, 0.01, 0.03, 0.03, 0.02, 0.004];
  const flip = (pts) => pts.map(([z, y]) => [z, 2 * Y - y]).reverse();
  const rel = (pts, z0, y0) => pts.map(([z, y]) => [z - z0, y - y0]);
  b.node('fangU', 'body', [0, 0.112, 0.235]); b.node('fangD', 'body', [0, 2 * Y - 0.112, 0.235]);
  b.add('fangU', 'white', profile(rel(fillet(up, R), 0.235, 0.112), 0.03, 0.009));
  b.add('fangD', 'white', profile(rel(fillet(flip(up), [...R].reverse()), 0.235, 2 * Y - 0.112), 0.03, 0.009));
  const inner = [[0.25, 0.108], [0.3, 0.121], [0.38, 0.122], [0.45, 0.112], [0.45, 0.106], [0.37, 0.114], [0.3, 0.112]];
  b.add('fangU', 'g_cyan', profile(rel(inner, 0.235, 0.112), 0.006, 0.001));
  b.add('fangD', 'g_cyan', profile(rel(flip(inner), 0.235, 2 * Y - 0.112), 0.006, 0.001));
  for (let i = 0; i < 4; i++) {
    const z = 0.33 + i * 0.036, y = 0.114 - Math.max(0, i - 1) * 0.0055, L = 0.018 - i * 0.002;
    b.add('fangU', 'ice', xf(cylY(0.003, L, 5), [0, y - 0.112 - 0.002, z - 0.235], [24, 0, 0], [1, 1, 1]));
    b.add('fangD', 'ice', xf(cylY(0.003, L, 5), [0, 0.112 - y + 0.002, z - 0.235], [-24, 0, 0], [1, 1, 1]));
  }
  const side = [[0.026, 0.0], [0.04, 0.05], [0.043, 0.13], [0.03, 0.2], [0.008, 0.25], [0.02, 0.19], [0.028, 0.12], [0.022, 0.04], [0.016, 0.004]];
  for (const [n, sx] of [['fangL', 1], ['fangR', -1]]) {
    b.node(n, 'body', [0, Y, 0.235]);
    let pts = fillet(side, [0.002, 0.02, 0.03, 0.02, 0, 0.02, 0.03, 0.02, 0.002]).map(([x, z]) => [x * sx, z]);
    if (sx < 0) pts = pts.reverse();
    b.add(n, 'navy', plan(pts, 0.018, 0.005));
  }
  // frost creeping back over the shell from the collar
  for (const [x, y, z, r, l, rx, ry] of [[0.02, 0.12, 0.215, 0.005, 0.03, -52, 30], [-0.018, 0.122, 0.2, 0.0045, 0.026, -60, -26], [0.028, 0.1, 0.205, 0.004, 0.024, -8, 74], [0.027, 0.074, 0.212, 0.0045, 0.028, 24, 62], [-0.027, 0.08, 0.21, 0.0045, 0.026, 10, -66], [0.006, 0.127, 0.19, 0.0035, 0.02, -74, 8]]) b.add('body', 'ice', xf(cylZ(0.0005, r, l, 5), [x, y, z], [rx, ry, 0]));
  // dewar flask (magazine): polished sphere with a lit belly band
  const MP = [0, 0.042, 0.143], BY = -0.062;
  b.add('body', 'steel', xf(latheZ([[0.02, 0], [0.024, 0.004], [0.024, 0.018], [0.02, 0.022]], 20).rotateX(Math.PI / 2), [0, 0.056, 0.143]));
  b.node('mag', 'body', MP);
  b.add('mag', 'steelLight', xf(cylY(0.013, 0.036, 16), [0, -0.012, 0]));
  b.add('mag', 'chrome', xf(sphere(0.043, 30, 20), [0, BY, 0]));
  b.add('mag', 'navy', xf(torusZ(0.0425, 0.004, 30, 6).rotateX(Math.PI / 2), [0, BY + 0.013, 0]));
  b.add('mag', 'navy', xf(torusZ(0.0425, 0.004, 30, 6).rotateX(Math.PI / 2), [0, BY - 0.013, 0]));
  b.add('mag', 'g_cyan', xf(cylY(0.0435, 0.013, 30), [0, BY, 0]));
  b.add('mag', 'steel', xf(cylY(0.016, 0.01, 6), [0, BY - 0.044, 0]));
  b.add('body', 'steelLight', hose([[-0.024, 0.056, 0.143], [-0.04, 0.048, 0.18], [-0.038, 0.06, 0.225], [-0.024, 0.076, 0.24]], 0.0045, 24, 7));
  // grips
  b.add('body', 'navy', profile(fillet([[0.205, 0.066], [0.256, 0.066], [0.262, 0.046], [0.214, 0.046]], 0.004), 0.03, 0.004));
  const lhRest = foregrip(b, 0.236, 0.05, 'polymer', 0.108), lhRestR = [-8, 0, 0];
  pistolGrip(b, 'body', 'polymer', { top: 0.042, bot: -0.076, rake, w: 0.032, depth: 0.044, cap: 'white' });
  triggerGuard(b, 'body', 'white', { z0: 0.022, z1: 0.082, yTop: 0.044, yBot: 0.004, w: 0.015, trigZ: 0.045, trigY: 0.022 });
  // riser: the upper fang swings up while firing and has to stay under the sight line
  b.add('body', 'navy', profile(fillet([[0.0, 0.124], [0.012, 0.147], [0.068, 0.147], [0.084, 0.124]], 0.004), 0.022, 0.003));
  const ret = reflexSight(b, 'body', 0.04, 0.146, { glow: 'g_cyan', body: 'navy', w: 0.036, h: 0.034 });
  b.marker('sight', ret);
  b.marker('muzzle', [0, Y, 0.5]);
  b.markerG('rh', [0, 0, 0], 'body', [rake, 0, 0]);
  b.markerG('lh', lhRest, 'body', lhRestR);
  const gun = b.build(decalMaterial('cr_rimefang', ['CR-1 RIMEFANG', 'LN2 CRYO', 'SN 01-0273-C', 'SAFE  FREEZE', '! CRYOGENIC', '  -196 C'], '#9fe8ff'));
  return {
    template: gun,
    spec: {
      length: 0.9, hands: HANDS([0, 0.022, 0.045], rake),
      hip: [0.23, -0.24, -0.48], hipRot: [4, 13, -4], adsDist: 0.22, shoulderR: [0.3, -0.5, -0.15], shoulderL: [-0.2, -0.6, -0.42],
      recoil: { kick: 0.004, rise: 0.003, roll: 0.006, side: 0.004, shake: 0.002 }, recoilK: 320,
      flash: { color: 0x9fe8ff, scale: 0.9, time: 0.08 }, casing: null, glows: ['g_cyan'],
      reload: magReload({
        mag: 'mag', magPos: MP, hold: [0, BY - 0.036, 0], holdR: UNDER, out: [0.02, -0.34, 0.03], pouch: [0.14, -0.32, 0.12], pre: [0, -0.07, 0], preR: [-8, 0, 0], dropTumble: [20, 0, 50],
        tilt: [10, -6, -24], tiltP: [-0.05, 0.06, 0.02], lhRest, lhRestR, bolt: null,
      }),
      onInit(rig) { rig.jaw = 0; rig.coreK = 1; },
      onUpdate(rig, dt, s) {
        const firing = rig.shots && rig.fireT < 0.16 ? 1 : 0;
        // the fangs spread while the stream runs and close to a point at rest
        rig.jaw = (rig.jaw || 0) + (firing - (rig.jaw || 0)) * Math.min(1, dt * (firing ? 16 : 5));
        const j = rig.jaw * (11 + Math.sin(rig.t * 60) * 0.6);
        setNode(rig.nodes.fangU, null, [-j * 0.45, 0, 0]); setNode(rig.nodes.fangD, null, [j, 0, 0]);
        setNode(rig.nodes.fangL, null, [0, j * 0.8, 0]); setNode(rig.nodes.fangR, null, [0, -j * 0.8, 0]);
        rig.coreK += ((rig.reload.active ? 0.04 : ammoK(s)) - rig.coreK) * Math.min(1, dt * 5);
        if (rig.nodes.core) rig.nodes.core.scale.z = Math.max(0.03, rig.coreK);
        glowLevel(rig, 'g_cyan', 0.55 + rig.jaw * 0.9 + Math.sin(rig.t * 3) * 0.06);
      },
    },
  };
}

// ===================================================================== GR-7 Magnetar
// Open spine with four floating horseshoe magnets, a hovering slug and a flux wheel behind the grip.
export function buildMagnetar() {
  const b = new GunBuilder('gr_magnetar');
  const Y = 0.096, rake = 15;
  // receiver wedge
  b.add('body', 'black', profile(fillet([[-0.07, 0.04], [-0.06, 0.122], [0.02, 0.134], [0.15, 0.13], [0.176, 0.112], [0.176, 0.056], [0.15, 0.046], [0.07, 0.042]], [0.01, 0.014, 0.02, 0.012, 0.008, 0.008, 0.006, 0.006]), 0.05, 0.008));
  b.add('body', 'steelLight', profile(fillet([[-0.05, 0.088], [-0.045, 0.106], [0.172, 0.106], [0.172, 0.088]], 0.004), 0.053, 0.003));
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) b.add('body', 'g_blue', xf(box(0.0014, 0.016, 0.005, 0.0006), [sx * 0.0256, 0.072, 0.09 + i * 0.018], [18, 0, 0]));
  b.add('body', 'decal', xf(new PlaneG(0.05, 0.05), [0.0256, 0.064, 0.035], [0, 90, 0]));
  pins(b, 'body', 0.025, [[0.12, -0.03], [0.052, 0.14], [0.052, -0.045]]);
  // flux wheel (axis X) held in an open fork, stock arm behind it
  const WZ = -0.13, WY = 0.082, WR = 0.056;
  for (const sx of [-1, 1]) {
    b.add('body', 'black', xf(profile(fillet([[-0.05, 0.1], [WZ, WY + 0.017], [WZ - 0.075, 0.106], [WZ - 0.075, 0.084], [WZ, WY - 0.017], [-0.05, 0.062]], [0.004, 0.014, 0.004, 0.004, 0.014, 0.004]), 0.007, 0.002), [sx * 0.03, 0, 0]));
    b.add('body', 'copper', xf(cylX(0.012, 0.007, 6), [sx * 0.0355, WY, WZ]));
  }
  b.node('wheel', 'body', [0, WY, WZ]);
  b.add('wheel', 'red', torusZ(WR - 0.008, 0.0085, 40, 8).rotateY(Math.PI / 2));
  b.add('wheel', 'steelLight', torusZ(WR - 0.02, 0.003, 32, 6).rotateY(Math.PI / 2));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU, c = Math.cos(a), sn = Math.sin(a), a2 = a + 0.55;
    b.add('wheel', 'steel', rod([0, c * 0.01, sn * 0.01], [0, Math.cos(a2) * (WR - 0.014), Math.sin(a2) * (WR - 0.014)], 0.0034, 7));
    b.add('wheel', 'g_blue', xf(cylX(0.0042, 0.019, 10), [0, Math.cos(a) * (WR - 0.008), Math.sin(a) * (WR - 0.008)]));
  }
  b.add('wheel', 'copper', cylX(0.014, 0.034, 18));
  b.add('body', 'black', profile(fillet([[-0.19, 0.112], [-0.35, 0.118], [-0.362, -0.012], [-0.334, -0.016], [-0.316, 0.074], [-0.19, 0.08]], [0.004, 0.016, 0.01, 0.01, 0.03, 0.004]), 0.032, 0.006));
  b.add('body', 'red', xf(box(0.028, 0.008, 0.1, 0.003), [0, 0.119, -0.27], [-2, 0, 0]));
  b.add('body', 'rubber', profile(fillet([[-0.344, 0.123], [-0.37, 0.12], [-0.38, -0.018], [-0.348, -0.021]], 0.005), 0.038, 0.007));
  // handguard and open spine
  b.add('body', 'black', profile(fillet([[0.17, 0.112], [0.318, 0.106], [0.33, 0.092], [0.33, 0.066], [0.3, 0.052], [0.17, 0.052]], [0.002, 0.01, 0.008, 0.008, 0.01, 0.002]), 0.044, 0.01));
  for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) b.add('body', 'rubber', xf(box(0.004, 0.034, 0.008, 0.002), [sx * 0.0215, 0.08, 0.2 + i * 0.028], [14, 0, 0]));
  b.add('body', 'steel', profile(fillet([[0.31, 0.088], [0.31, 0.062], [0.7, 0.071], [0.74, 0.082], [0.74, 0.086], [0.69, 0.086]], [0, 0.004, 0.01, 0.002, 0.002, 0.004]), 0.014, 0.003));
  for (const sx of [-1, 1]) {
    b.add('body', 'copper', xf(cylZ(0.0028, 0.0028, 0.42, 10), [sx * 0.0095, Y, 0.53]));
    for (let i = 0; i < 4; i++) b.add('body', 'steel', rod([sx * 0.004, 0.08, 0.352 + i * 0.116], [sx * 0.0095, Y, 0.352 + i * 0.116], 0.0026, 6));
  }
  b.add('body', 'g_blue', xf(sbox(0.004, 0.0016, 0.38), [0, 0.0885, 0.52]));
  // horseshoe magnets, open at the top, floating free around the spine
  const horseshoe = (Ro, Ri, a0, a1, n = 18) => {
    const pts = [];
    for (let i = 0; i <= n; i++) { const a = (a0 + ((a1 - a0) * i) / n) * D2R; pts.push([Math.cos(a) * Ro, Math.sin(a) * Ro]); }
    for (let i = n; i >= 0; i--) { const a = (a0 + ((a1 - a0) * i) / n) * D2R; pts.push([Math.cos(a) * Ri, Math.sin(a) * Ri]); }
    return pts;
  };
  const SHOES = [[0.385, 0.055], [0.485, 0.05], [0.58, 0.045], [0.67, 0.04]];
  SHOES.forEach(([z, r], i) => {
    const n = `shoe${i}`, ri = r - 0.017, L = 0.032 - i * 0.002;
    b.node(n, 'body', [0, Y, z]);
    b.add(n, 'red', section(horseshoe(r, ri, 154, 386), L, 0.003, [], -L / 2));
    b.add(n, 'chrome', section(horseshoe(r, ri, 128, 153, 5), L, 0.003, [], -L / 2));
    b.add(n, 'chrome', section(horseshoe(r, ri, 387, 412, 5), L, 0.003, [], -L / 2));
    b.add(n, 'g_blue', section(horseshoe(ri - 0.0005, ri - 0.0022, 160, 380), L * 0.5, 0.0003, [], -L * 0.25));
  });
  b.add('body', 'chrome', xf(box(0.02, 0.012, 0.018, 0.003), [0, 0.083, 0.738]));
  // hovering slug
  b.node('slug', 'body', [0, Y + 0.004, 0.35]);
  b.add('slug', 'chrome', latheZ([[0.0001, -0.02], [0.0052, -0.018], [0.0052, 0.006], [0.0035, 0.018], [0.0001, 0.028]], 14));
  b.add('slug', 'g_blue', torusZ(0.0056, 0.001, 16, 5));
  // flux cell (magazine)
  const MP = [0, 0.044, 0.125];
  b.node('mag', 'body', MP);
  b.add('mag', 'steelLight', xf(box(0.034, 0.018, 0.05, 0.004, 2), [0, -0.006, 0]));
  b.add('mag', 'copper', xf(coil(0.0155, 0.0032, 0.062, 7).rotateX(Math.PI / 2), [0, -0.014, 0]));
  b.add('mag', 'g_blue', xf(cylY(0.0105, 0.066, 14), [0, -0.046, 0]));
  for (const sz of [-1, 1]) b.add('mag', 'black', xf(box(0.022, 0.072, 0.006, 0.002), [0, -0.046, sz * 0.022]));
  b.add('mag', 'red', xf(box(0.036, 0.016, 0.052, 0.005, 2), [0, -0.086, 0]));
  // grips
  pistolGrip(b, 'body', 'polymer', { top: 0.044, bot: -0.076, rake, w: 0.032, depth: 0.044, cap: 'red' });
  triggerGuard(b, 'body', 'black', { z0: 0.022, z1: 0.08, yTop: 0.046, yBot: 0.004, w: 0.014, trigZ: 0.046, trigY: 0.022 });
  const lhRest = [0, 0.079, 0.25], lhRestR = UNDER;
  const ret = reflexSight(b, 'body', 0.07, 0.133, { glow: 'g_reticle', w: 0.038, h: 0.036, len: 0.07 });
  b.marker('sight', ret);
  b.marker('muzzle', [0, Y, 0.75]);
  b.markerG('rh', [0, 0, 0], 'body', [rake, 0, 0]);
  b.markerG('lh', lhRest, 'body', lhRestR);
  const gun = b.build(decalMaterial('gr_magnetar', ['GR-7 MAGNETAR', 'FERRO SLUG', 'SN 07-7700-G', 'SAFE  CHARGE'], '#4d8cff'));
  return {
    template: gun,
    spec: {
      length: 1.14, hands: HANDS([0, 0.022, 0.046], rake, { a: 0.023, b: 0.029, top: 0.03, thumb: 'along', beta: 18, hint: [0.55, 0.3] }),
      hip: [0.24, -0.25, -0.5], hipRot: [4, 13, -4], adsDist: 0.2, shoulderR: [0.3, -0.5, -0.2], shoulderL: [-0.25, -0.55, -0.5],
      recoil: { kick: 0.07, rise: 0.08, roll: 0.03, side: 0.015 }, recoilK: 170,
      flash: { color: 0x7ab8ff, scale: 1.3 }, casing: null, glows: ['g_blue'],
      reload: magReload({
        mag: 'mag', magPos: MP, hold: [0, -0.066, 0], holdR: [-4, 0, -6], out: [0, -0.32, 0.04], pouch: [0.12, -0.3, 0.12], pre: [0, -0.05, 0], preR: [-8, 0, 0], dropTumble: [20, 0, 40],
        tilt: [10, -6, -24], tiltP: [-0.05, 0.06, 0.02], lhRest, lhRestR, bolt: null,
      }),
      onInit(rig) { rig.wheelA = 0; rig.wheelV = 40; rig.shoeA = 0; },
      onUpdate(rig, dt, s) {
        const ch = s.charge || 0, live = rig.reload.active ? 0 : 1;
        const fk = rig.shots ? Math.max(0, 1 - rig.fireT / 0.35) : 0;
        // wheel idles, screams up with charge, coasts down after the shot
        const want = live * (40 + ch * ch * 2600);
        rig.wheelV += (want - rig.wheelV) * Math.min(1, dt * (want > rig.wheelV ? 7 : 1.6));
        rig.wheelA = (rig.wheelA + rig.wheelV * dt) % 360;
        setNode(rig.nodes.wheel, null, [rig.wheelA, 0, 0]);
        // magnets float: slow bob at rest, counter-rotate with charge and snap back in a wave down the barrel on release
        rig.shoeA += ((ch > 0.02 ? ch * 180 : 0) - rig.shoeA) * Math.min(1, dt * 12);
        for (let i = 0; i < 4; i++) {
          const wave = Math.max(0, 1 - Math.abs(rig.fireT - 0.02 - i * 0.03) / 0.07) * (rig.shots ? 1 : 0);
          const bob = live * Math.sin(rig.t * 1.7 + i * 1.3);
          const jit = ch > 0.95 ? Math.sin(rig.t * 90 + i * 2) * 0.0008 : 0;
          setNode(rig.nodes[`shoe${i}`], [jit, bob * 0.0016 - (1 - live) * 0.004, ch * -0.012 * (i + 1) * 0.5 + wave * 0.022], [0, 0, (i % 2 ? -1 : 1) * rig.shoeA + bob * 2.2]);
        }
        const sl = rig.nodes.slug;
        if (sl) {
          sl.visible = (s.ammo ?? 1) > 0 && live > 0 && !(rig.shots && rig.fireT < 0.22);
          setNode(sl, [ch > 0.6 ? Math.sin(rig.t * 80) * 0.0006 : 0, Math.sin(rig.t * 2.3) * 0.0014, -ch * 0.012], [0, 0, rig.t * (60 + ch * 900)]);
        }
        glowLevel(rig, 'g_blue', (0.5 + ch * ch * 2.4 + fk * 2.4) * (live ? 1 : 0.35) + (ch > 0.98 ? Math.sin(rig.t * 40) * 0.3 : 0));
      },
    },
  };
}

// ===================================================================== GL-9 Hailstorm
// Five fat launch tubes in one rotating pack on a spindle, spring-buffered stock, spare shells on the side.
export function buildHailstorm() {
  const b = new GunBuilder('gl_hailstorm');
  const rake = 14, YD = 0.066, RC = 0.0425, RB = 0.0235, Z0 = 0.114, Z1 = 0.39;
  // rear housing: octagonal drum head
  const oct = (r, c = 0.41) => [[-r, -r * c], [-r * c, -r], [r * c, -r], [r, -r * c], [r, r * c], [r * c, r], [-r * c, r], [-r, r * c]];
  b.add('body', 'black', xf(section(fillet(oct(0.06), 0.006), 0.075, 0.006), [0, YD + 0.012, 0.0]));
  b.add('body', 'black', profile(fillet([[-0.1, 0.05], [-0.105, 0.108], [-0.06, 0.126], [0.03, 0.13], [0.03, 0.036], [-0.05, 0.036]], [0.008, 0.012, 0.01, 0.002, 0.002, 0.008]), 0.056, 0.007));
  b.add('body', 'orange', xf(latheZ([[0.02, 0], [0.069, 0], [0.0725, 0.005], [0.0725, 0.024], [0.069, 0.03], [0.02, 0.03]], 36), [0, YD, 0.078]));
  for (let i = 0; i < 10; i++) { const a = (i / 10) * TAU + 0.31; b.add('body', 'steelLight', xf(cylZ(0.0034, 0.0034, 0.006, 6), [Math.cos(a) * 0.0635, YD + Math.sin(a) * 0.0635, 0.1085])); }
  b.add('body', 'decal', xf(new PlaneG(0.055, 0.055), [0.0284, 0.082, -0.05], [0, 90, 0]));
  screws(b, 'body', 0.0282, [[0.115, -0.04], [0.048, -0.04]], 0.003);
  // spindle + support arm running under the tubes
  b.add('body', 'steelLight', xf(cylZ(0.0085, 0.0085, 0.33, 16), [0, YD, 0.262]));
  b.add('body', 'black', profile(fillet([[0.076, 0.012], [0.076, -0.022], [0.12, -0.026], [0.31, -0.022], [0.32, -0.013], [0.12, -0.012]], 0.004), 0.026, 0.004));
  const lhRest = foregrip(b, 0.26, -0.018, 'polymer', 0.108), lhRestR = [-8, 0, 0];
  // tube pack: `mag` slides off the spindle on reload, `pack` indexes inside it
  const MP = [0, YD, (Z0 + Z1) / 2];
  b.node('mag', 'body', MP);
  b.node('pack', 'mag', [0, 0, 0]);
  const len = Z1 - Z0;
  b.add('pack', 'steel', xf(latheZ([[0.011, -len / 2], [0.066, -len / 2], [0.069, -len / 2 + 0.004], [0.069, -len / 2 + 0.018], [0.03, -len / 2 + 0.024]], 36)));
  for (let i = 0; i < 15; i++) { const a = (i / 15) * TAU; b.add('pack', 'steel', xf(box(0.008, 0.007, 0.014, 0.0015), [Math.cos(a) * 0.069, Math.sin(a) * 0.069, -len / 2 + 0.011], [0, 0, a / D2R + 90])); }
  b.add('pack', 'steel', cylZ(0.0145, 0.0145, len - 0.02, 14));
  for (let i = 0; i < 5; i++) {
    const a = (90 + i * 72) * D2R, x = Math.cos(a) * RC, y = Math.sin(a) * RC;
    b.add('pack', 'black', xf(latheZ([[RB - 0.0005, -len / 2 + 0.018], [RB, len / 2 - 0.05], [RB, len / 2 - 0.006], [RB - 0.002, len / 2], [RB - 0.0045, len / 2], [RB - 0.0045, len / 2 - 0.04], [0.0001, len / 2 - 0.041]], 22), [x, y, 0]));
    b.add('pack', 'orange', xf(cylZ(RB + 0.0008, RB + 0.0008, 0.026, 22, true), [x, y, len / 2 - 0.026]));
    b.add('pack', 'steel', xf(torusZ(RB - 0.0008, 0.0022, 22, 5), [x, y, len / 2]));
    // vent flutes on the outside of each tube
    const ox = Math.cos(a), oy = Math.sin(a);
    for (let k = 0; k < 3; k++) b.add('pack', 'dark', xf(box(0.009, 0.002, 0.026, 0.0009), [x + ox * RB, y + oy * RB, -0.062 + k * 0.04], [0, 0, a / D2R - 90]));
    // shell nose, gone once that tube has fired
    b.node(`nose${i}`, 'pack', [x, y, len / 2 - 0.034]);
    b.add(`nose${i}`, 'yellow', latheZ([[0.0185, -0.004], [0.0185, 0.004], [0.014, 0.016], [0.007, 0.0225], [0.0001, 0.024]], 18));
    b.add(`nose${i}`, 'red', xf(cylZ(0.0045, 0.0055, 0.004, 8), [0, 0, 0.0245]));
  }
  b.add('pack', 'steel', xf(latheZ([[0.012, 0], [0.022, 0.004], [0.022, 0.014], [0.012, 0.018]], 20), [0, 0, 0.03]));
  // spindle nut at the front (stays on the gun)
  b.add('body', 'steelLight', xf(cylZ(0.0125, 0.0125, 0.012, 6), [0, YD, 0.424]));
  // stock: two exposed recoil springs between the housing and a wide pad
  for (const sx of [-1, 1]) {
    b.add('body', 'steelLight', xf(cylZ(0.0065, 0.0065, 0.2, 12), [sx * 0.018, 0.084, -0.2]));
    b.add('body', 'orange', xf(coil(0.0115, 0.0026, 0.15, 11), [sx * 0.018, 0.084, -0.262]));
    b.add('body', 'black', xf(cylZ(0.0145, 0.0145, 0.02, 16), [sx * 0.018, 0.084, -0.11]));
  }
  b.add('body', 'black', profile(fillet([[-0.262, 0.118], [-0.31, 0.126], [-0.318, -0.02], [-0.29, -0.016], [-0.268, 0.052]], [0.008, 0.01, 0.01, 0.01, 0.012]), 0.056, 0.009));
  hazardBand(b, 'body', [0, 0.122, -0.288], [0.046, 0.005, 0.034], [-8, 0, 0]);
  b.add('body', 'rubber', profile(fillet([[-0.298, 0.13], [-0.328, 0.126], [-0.336, -0.022], [-0.304, -0.026]], 0.006), 0.06, 0.009));
  // spare shells clipped to the left side
  b.add('body', 'black', xf(box(0.008, 0.034, 0.07, 0.003), [0.0315, 0.1, -0.03]));
  for (let i = 0; i < 2; i++) {
    const z = -0.049 + i * 0.038;
    b.add('body', 'orange', xf(cylY(0.0155, 0.05, 18), [0.05, 0.098, z]));
    b.add('body', 'brass', xf(cylY(0.0162, 0.01, 18), [0.05, 0.071, z]));
    b.add('body', 'yellow', xf(latheZ([[0.0155, 0], [0.012, 0.01], [0.0001, 0.017]], 16).rotateX(-Math.PI / 2), [0.05, 0.123, z]));
    b.add('body', 'steel', xf(torusZ(0.0162, 0.0016, 18, 5).rotateX(Math.PI / 2), [0.05, 0.1, z]));
  }
  // grips + sight on a riser that clears the tubes
  pistolGrip(b, 'body', 'polymer', { top: 0.04, bot: -0.076, rake, w: 0.032, depth: 0.044, cap: 'orange' });
  triggerGuard(b, 'body', 'steel', { z0: 0.02, z1: 0.074, yTop: 0.04, yBot: 0.004, w: 0.014, trigZ: 0.042, trigY: 0.022 });
  b.add('body', 'black', profile(fillet([[-0.03, 0.126], [-0.018, 0.147], [0.06, 0.147], [0.074, 0.13]], 0.004), 0.026, 0.004));
  const ret = reflexSight(b, 'body', 0.022, 0.146, { glow: 'g_amber', w: 0.04, h: 0.036, len: 0.056 });
  b.marker('sight', ret);
  b.marker('muzzle', [0, YD + RC, Z1 + 0.02]);
  b.markerG('rh', [0, 0, 0], 'body', [rake, 0, 0]);
  b.markerG('lh', lhRest, 'body', lhRestR);
  const gun = b.build(decalMaterial('gl_hailstorm', ['GL-9 HAILSTORM', '40MM CLUSTER', 'SN 09-9999-H', 'SAFE  FIRE', '! SUBMUNITIONS', ''], '#ff9030'));
  return {
    template: gun,
    spec: {
      length: 0.8, hands: HANDS([0, 0.022, 0.042], rake),
      hip: [0.23, -0.27, -0.5], hipRot: [5, 13, -4], adsDist: 0.22, shoulderR: [0.3, -0.5, -0.15], shoulderL: [-0.2, -0.6, -0.4],
      recoil: { kick: 0.09, rise: 0.11, roll: 0.03, side: 0.02 }, recoilK: 160,
      flash: { color: 0xffa040, scale: 1.5 }, casing: null,
      reload: magReload({
        // the spent pack is pulled forward off the spindle, a full one goes back on the same way
        mag: 'mag', magPos: MP, hold: [0.066, -0.016, 0.02], holdR: [0, 0, 80], out: [0.1, -0.26, 0.3], pouch: [0.22, -0.32, 0.2], pre: [0.0, 0.0, 0.2], preR: [0, 0, 0], dropTumble: [30, 30, 0],
        tilt: [6, 14, -14], tiltP: [-0.05, 0.05, 0.0], lhRest, lhRestR, bolt: null,
        end(rig) { rig.packIdx = 0; rig.packFrom = 0; },
      }),
      onInit(rig) { rig.packIdx = 0; rig.packFrom = 0; },
      onFire(rig) { rig.packFrom = rig.packIdx; rig.packIdx += 1; },
      onUpdate(rig, dt, s) {
        const ammo = s.ammo ?? 5, u = rig.shots ? clamp01((rig.fireT - 0.06) / 0.24) : 1;
        const e = u * u * (3 - 2 * u), over = Math.sin(clamp01((rig.fireT - 0.3) / 0.14) * Math.PI) * (rig.shots ? 3 : 0);
        const pos = rig.packFrom + (rig.packIdx - rig.packFrom) * e;
        setNode(rig.nodes.pack, null, [0, 0, -(pos * 72 + (rig.reload.active ? 0 : over))]);
        // after the hand-off (t > 0.4) the pack in view is the fresh one
        const fresh = rig.reload.active && rig.reload.el / rig.reload.dur > 0.39;
        for (let i = 0; i < 5; i++) { const n = rig.nodes[`nose${i}`]; if (n) n.visible = fresh || (((i - rig.packIdx) % 5) + 5) % 5 < ammo; }
        const k = cycleK(rig, 0.03, 0.12);
        rig.off.p.z += 0.01 * k;
      },
    },
  };
}
