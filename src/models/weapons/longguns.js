// Hand-built rifles, carbines and marksman guns. One builder per gun, each with its own body plan and moving part.
// Gun space: grip axis through origin, barrel +Z, +Y up, shooter's left = +X.
import { box, sbox, cylZ, cylX, cylY, latheZ, profile, plan, section, fillet, xf, torusZ, sphere, hose, rod, coil } from './kit.js';
import { topRail, reflexSight, flashHider, muzzleBrake } from './parts.js';
import { buildOptic } from './forge.js';
import { setNode, cycleK, glowLevel, glowMix } from './common.js';
import { GunBuilder, D2R, TAU, SIDES, clamp01, ammoK, ease1, foregrip, inlay, bolts, plates, plate, label, ring, round, grips, swap, finish, screen, SCREEN, stackMag, boltAction, UNDER } from './bespoke.js';

const port = (b, x, y, z, l = 0.052, h = 0.016) => { // ejection port on the right with its bolt
  b.add('body', 'dark', xf(box(0.002, h, l, 0.002), [-x, y, z]));
  b.node('bolt', 'body', [-x - 0.0006, y, z]); b.add('bolt', 'chrome', xf(box(0.0024, h - 0.005, l - 0.007, 0.001), [0, 0, 0])); b.add('bolt', 'dark', xf(cylX(0.002, 0.002, 8), [-0.0008, 0, 0.012]));
};
const sideHandle = (b, x, y, z, l = 0.075) => { // charging handle on the left
  b.add('body', 'dark', xf(box(0.002, 0.007, l, 0.002), [x, y, z - l / 2 + 0.012]));
  b.node('charge', 'body', [x, y, z]); b.add('charge', 'steelLight', xf(box(0.008, 0.007, 0.014, 0.002), [0.003, 0, 0])); b.add('charge', 'black', xf(cylX(0.0045, 0.014, 12), [0.012, 0, 0]));
  return { node: 'charge', nodes: ['bolt'], pull: [0, 0, -0.05], hand: [x + 0.018, y, z], handR: [0, 0, 80] };
};
const cycle = (rig, tr = 0.042, a = 0.03, r = 0.045) => { if (!rig.reload.active) setNode(rig.nodes.bolt, [0, 0, -tr * cycleK(rig, a, r)]); };

// ===================================================================== CB-1 Scout
// Trail carbine: bare tube frame, drilled ribs instead of a handguard, wire stock wrapped in cord, bedroll strap.
export function buildScout() {
  const b = new GunBuilder('cb_scout');
  const Y = 0.086;
  b.add('body', 'tan', plate([[-0.065, 0.042], [-0.075, 0.072], [-0.06, 0.082], [0.15, 0.082], [0.165, 0.066], [0.16, 0.026], [0.094, 0.026], [0.088, 0.04]], 0.031, 0.006));
  b.add('body', 'steel', xf(cylZ(0.0165, 0.0165, 0.235, 22), [0, 0.092, 0.05])); b.add('body', 'steelLight', xf(ring(0.0182, 0.0155, 0.01, 24), [0, 0.092, 0.166])); b.add('body', 'steelLight', xf(ring(0.0182, 0.0155, 0.01, 24), [0, 0.092, -0.062]));
  for (const s of SIDES) for (const [z, y, r] of [[-0.035, 0.062, 0.0075], [-0.01, 0.062, 0.006], [0.138, 0.052, 0.008]]) b.add('body', 'dark', xf(cylX(r, 0.002, 18), [s * 0.0156, y, z]));
  bolts(b, 'body', 0.0156, [[0.074, 0.02], [0.074, 0.1], [0.05, 0.022]]);
  port(b, 0.0162, 0.094, 0.075); const bolt = sideHandle(b, 0.016, 0.094, 0.1);
  // fore-end: three thin spars and drilled ribs around a slim barrel
  b.add('body', 'black', xf(cylZ(0.0072, 0.0082, 0.33, 16), [0, Y + 0.004, 0.33]));
  for (let i = 0; i < 5; i++) {
    const z = 0.19 + i * 0.044, r = 0.0265 - i * 0.0011;
    b.add('body', 'tan', xf(section(Array.from({ length: 12 }, (_, k) => [Math.cos(k * TAU / 12) * r, Math.sin(k * TAU / 12) * r]), 0.006, 0.0012, [0, 1, 2, 3].map((k) => { const a = k * TAU / 4 + 0.785, c = [Math.cos(a) * r * 0.62, Math.sin(a) * r * 0.62]; return Array.from({ length: 10 }, (_, j) => [c[0] + Math.cos(-j * TAU / 10) * r * 0.24, c[1] + Math.sin(-j * TAU / 10) * r * 0.24]); })), [0, Y + 0.003, z]));
  }
  for (const a of [90, 215, 325]) b.add('body', 'steelLight', rod([Math.cos(a * D2R) * 0.0255, Y + 0.003 + Math.sin(a * D2R) * 0.0255, 0.17], [Math.cos(a * D2R) * 0.021, Y + 0.003 + Math.sin(a * D2R) * 0.021, 0.385], 0.0028, 8));
  for (let i = 0; i < 9; i++) b.add('body', 'olive', xf(torusZ(0.0225, 0.0034, 22, 7), [0, Y + 0.002, 0.242 + i * 0.0066]));
  // three-prong flash hider + front post in a hoop
  b.add('body', 'steel', xf(cylZ(0.0105, 0.0105, 0.02, 16), [0, Y + 0.004, 0.495])); for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + Math.PI / 2; b.add('body', 'steel', xf(box(0.0055, 0.007, 0.044, 0.0018), [Math.cos(a) * 0.0085, Y + 0.004 + Math.sin(a) * 0.0085, 0.525], [0, 0, a / D2R])); }
  b.add('body', 'black', xf(box(0.01, 0.028, 0.014, 0.002), [0, Y + 0.022, 0.41])); b.add('body', 'black', xf(torusZ(0.0125, 0.0013, 26, 6), [0, 0.135, 0.41])); b.add('body', 'black', xf(box(0.0018, 0.012, 0.002, 0.0004), [0, 0.129, 0.41])); b.add('body', 'g_tritium', xf(sphere(0.0014, 8, 6), [0, 0.1352, 0.409]));
  // rear ghost ring
  b.add('body', 'black', plate([[-0.03, 0.106], [-0.024, 0.114], [0.012, 0.114], [0.018, 0.106]], 0.018, 0.003, 0.002)); b.add('body', 'black', xf(torusZ(0.0108, 0.0015, 28, 6), [0, 0.135, -0.012])); b.add('body', 'black', xf(box(0.005, 0.012, 0.005, 0.001), [0, 0.1185, -0.012]));
  // wire stock with cord wrap, bedroll
  b.add('body', 'steel', hose([[0.012, 0.09, -0.06], [0.012, 0.09, -0.2], [0.014, 0.088, -0.285], [0.014, 0.05, -0.3], [0.013, 0.0, -0.296], [0.012, -0.004, -0.27], [0.012, 0.05, -0.12], [0.012, 0.06, -0.06]], 0.0042, 60, 8)); b.add('body', 'steel', hose([[-0.012, 0.09, -0.06], [-0.012, 0.09, -0.2], [-0.014, 0.088, -0.285], [-0.014, 0.05, -0.3], [-0.013, 0.0, -0.296], [-0.012, -0.004, -0.27], [-0.012, 0.05, -0.12], [-0.012, 0.06, -0.06]], 0.0042, 60, 8));
  for (let i = 0; i < 12; i++) b.add('body', 'olive', xf(torusZ(0.0165, 0.0036, 18, 7), [0, 0.09, -0.12 - i * 0.0068], null, [1.05, 0.62, 1]));
  b.add('body', 'rubber', plate([[-0.288, 0.096], [-0.306, 0.092], [-0.31, -0.004], [-0.292, -0.008]], 0.036, 0.006, 0.006));
  b.add('body', 'tanGrip', xf(cylX(0.021, 0.074, 20), [0, 0.034, -0.235])); for (const s of SIDES) { b.add('body', 'rubber', xf(torusZ(0.0214, 0.003, 22, 6).rotateY(Math.PI / 2), [s * 0.022, 0.034, -0.235])); b.add('body', 'dark', xf(torusZ(0.009, 0.0015, 18, 5).rotateY(Math.PI / 2), [s * 0.0372, 0.034, -0.235])); }
  const M = stackMag(b, { z: 0.125, len: 0.118, open: true, mat: 'black', base: 'tan', w: 0.023 });
  label(b, 0.0158, 0.063, 0.045, 0.04); screen(b, 0.0175, 0.096, -0.02);
  grips(b, { rake: 17, mat: 'tanGrip' });
  return finish(b, {
    rake: 17, lh: [0, Y - 0.001, 0.27], under: [0.024, 0.024], sight: [0, 0.135, -0.012], muzzle: [0, Y + 0.004, 0.55], eject: [-0.02, 0.095, 0.075], length: 0.86, ads: 0.24, decal: ['CB-1 SCOUT', '5.6 CARBINE', 'SN 01-5521-S'],
    reload: (l, r) => swap({ magPos: M.MP, hold: M.hold, lhRest: l, lhRestR: r, bolt, boltTilt: [0, 8, 20] }),
    spec: { display: SCREEN, casing: 'rifle', recoil: { kick: 0.03, rise: 0.035, roll: 0.03, side: 0.014 }, flash: { color: 0xffb050, scale: 0.95 }, onUpdate: (rig) => cycle(rig) },
  });
}

// ===================================================================== AR-2 Kestrel
// Folded wings: three feather vanes per side lie along the fore-end and flick open with each burst. Beak muzzle.
export function buildKestrel() {
  const b = new GunBuilder('ar_kestrel');
  const Y = 0.089;
  b.add('body', 'navy', plate([[-0.08, 0.05], [-0.088, 0.1], [-0.06, 0.118], [0.14, 0.12], [0.215, 0.112], [0.215, 0.064], [0.17, 0.05], [0.164, 0.024], [0.09, 0.024], [0.084, 0.042], [0.03, 0.042]], 0.036, 0.01, 0.007));
  plates(b, 'body', 'steelLight', [[-0.07, 0.074], [-0.055, 0.106], [0.04, 0.106], [0.018, 0.074]], 0.0182, 0.003); plates(b, 'body', 'black', [[0.03, 0.074], [0.052, 0.106], [0.19, 0.104], [0.2, 0.07]], 0.018, 0.002);
  port(b, 0.0194, 0.095, 0.095); const bolt = sideHandle(b, 0.0192, 0.1, 0.12);
  // fore-end core
  b.add('body', 'black', plate([[0.2, 0.108], [0.34, 0.106], [0.42, 0.098], [0.42, 0.078], [0.34, 0.066], [0.2, 0.062]], 0.032, 0.008, 0.007));
  b.add('body', 'steel', xf(cylZ(0.0088, 0.0095, 0.17, 18), [0, Y, 0.48]));
  for (const [sd, s] of [['L', 1], ['R', -1]]) for (let i = 0; i < 3; i++) {
    const n = `f${sd}${i}`; b.node(n, 'body', [s * (0.0175 + i * 0.002), 0.1 - i * 0.012, 0.215 + i * 0.012]);
    const L = 0.2 - i * 0.034;
    b.add(n, ['white', 'navy', 'white'][i], profile(fillet([[0, 0.0065], [L * 0.6, 0.0075], [L, -0.004], [L * 0.62, -0.0095], [0, -0.007]], [0.003, 0.02, 0.001, 0.02, 0.003]), 0.0034, 0.0011)); b.add(n, 'dark', xf(sbox(0.0042, 0.0012, L * 0.6), [0, 0, L * 0.36])); b.add(n, 'steelLight', xf(cylX(0.0034, 0.006, 10), [0, 0, 0.002]));
  }
  // beak brake: curved upper mandible over a shorter lower one
  b.add('body', 'black', profile(fillet([[0.545, Y + 0.012], [0.575, Y + 0.018], [0.61, Y + 0.014], [0.632, Y + 0.002], [0.626, Y - 0.005], [0.6, Y + 0.0055], [0.545, Y + 0.0055]], [0.003, 0.01, 0.014, 0.004, 0.002, 0.01, 0]), 0.024, 0.005)); b.add('body', 'black', profile(fillet([[0.545, Y - 0.0055], [0.596, Y - 0.0055], [0.604, Y - 0.009], [0.58, Y - 0.016], [0.545, Y - 0.012]], 0.003), 0.021, 0.004)); b.add('body', 'steel', xf(ring(0.0145, 0.0085, 0.014, 22), [0, Y, 0.546])); b.add('body', 'dark', xf(cylZ(0.006, 0.006, 0.05, 12), [0, Y, 0.574]));
  // burst lamps on the receiver, seen from the hip
  for (let i = 0; i < 3; i++) { b.add('body', 'black', xf(cylX(0.0045, 0.004, 14), [0.0195, 0.1125, -0.03 + i * 0.013])); b.node(`lamp${i}`, 'body', [0.0218, 0.1125, -0.03 + i * 0.013]); b.add(`lamp${i}`, 'g_amber', xf(cylX(0.0028, 0.0012, 12), [0, 0, 0])); }
  // tail stock: swept Y with a feather cut
  b.add('body', 'black', xf(cylZ(0.0125, 0.0125, 0.09, 18), [0, 0.088, -0.12]));
  b.add('body', 'navy', plate([[-0.13, 0.108], [-0.32, 0.12], [-0.334, 0.012], [-0.31, 0.006], [-0.25, 0.05], [-0.13, 0.07]], 0.032, [0.008, 0.01, 0.008, 0.01, 0.03, 0.006], 0.007, [[[-0.18, 0.084], [-0.29, 0.1], [-0.296, 0.044], [-0.25, 0.068]]])); b.add('body', 'steelLight', plate([[-0.15, 0.108], [-0.29, 0.119], [-0.29, 0.126], [-0.16, 0.117]], 0.026, 0.004, 0.003)); b.add('body', 'rubber', plate([[-0.318, 0.124], [-0.34, 0.118], [-0.35, 0.006], [-0.326, 0.002]], 0.036, 0.006, 0.007));
  topRail(b, 'body', -0.05, 0.19, 0.124);
  const M = stackMag(b, { z: 0.128, len: 0.134, mat: 'polymer', base: 'navy', open: true, curve: 1.5 });
  label(b, 0.0199, 0.09, -0.02, 0.036); screen(b, 0.021, 0.062, -0.045);
  grips(b, { rake: 18 }); const ret = reflexSight(b, 'body', 0.05, 0.1245, { glow: 'g_cyan', body: 'navy', len: 0.06 });
  return finish(b, {
    rake: 18, lh: [0, Y - 0.006, 0.3], under: [0.022, 0.02], sight: ret, muzzle: [0, Y, 0.638], eject: [-0.022, 0.095, 0.095], length: 0.99, ads: 0.21, decal: ['AR-2 KESTREL', '6.2 CASELESS', 'SN 02-1187-K', 'SAFE  SEMI  BURST'],
    reload: (l, r) => swap({ magPos: M.MP, hold: M.hold, lhRest: l, lhRestR: r, bolt, boltTilt: [0, 8, 20] }),
    spec: {
      display: SCREEN, casing: 'rifle', recoil: { kick: 0.03, rise: 0.035, roll: 0.025, side: 0.012 }, flash: { color: 0xffb050, scale: 1 },
      onUpdate(rig, dt) {
        cycle(rig); if (rig.shots !== rig._sh) { rig._sh = rig.shots; rig.wingV = 1; rig.bn = rig.fireT0 !== undefined && rig.t - rig.fireT0 < 0.2 ? Math.min(3, (rig.bn || 0) + 1) : 1; rig.fireT0 = rig.t; }
        rig.wingV = Math.max(0, (rig.wingV || 0) - dt * 3.2); const k = rig.wingV * rig.wingV * (3 - 2 * rig.wingV);
        for (let i = 0; i < 3; i++) { const o = k * (13 + i * 8) + 1.5; setNode(rig.nodes[`fL${i}`], null, [-k * i * 3, o, 0]); setNode(rig.nodes[`fR${i}`], null, [-k * i * 3, -o, 0]); const l = rig.nodes[`lamp${i}`]; if (l) l.visible = rig.reload.active ? Math.sin(rig.t * 14) > 0 : rig.t - (rig.fireT0 ?? -9) > 0.3 || i < 3 - (rig.bn || 0); }
      },
    },
  });
}

// ===================================================================== BR-4 Sentinel
// A watchtower on its side: stepped keep, battlement rail, exposed gas piston hammering above the barrel.
export function buildSentinel() {
  const b = new GunBuilder('br_sentinel');
  const Y = 0.092;
  b.add('body', 'steel', plate([[-0.09, 0.044], [-0.09, 0.124], [0.2, 0.124], [0.2, 0.05], [0.172, 0.05], [0.172, 0.02], [0.086, 0.02], [0.086, 0.044]], 0.04, 0.003, 0.004));
  for (const s of SIDES) { for (const [z, w] of [[-0.066, 0.034], [-0.022, 0.034], [0.022, 0.034], [0.066, 0.034]]) b.add('body', 'olive', xf(box(0.005, 0.03, w, 0.002), [s * 0.021, 0.068, z + 0.004])); b.add('body', 'olive', xf(box(0.005, 0.052, 0.06, 0.002), [s * 0.021, 0.082, 0.16])); b.add('body', 'steelLight', xf(box(0.003, 0.004, 0.26, 0.001), [s * 0.0212, 0.0905, 0.045])); }
  bolts(b, 'body', 0.0245, [[0.1, 0.138], [0.1, 0.182], [0.062, 0.138], [0.062, 0.182]], 0.0032);
  port(b, 0.0208, 0.107, 0.07, 0.06); const bolt = sideHandle(b, 0.0208, 0.108, 0.1, 0.09);
  // stepped fore-end blocks
  for (const [z0, l, hw, hh] of [[0.2, 0.1, 0.027, 0.029], [0.3, 0.09, 0.024, 0.026], [0.39, 0.06, 0.02, 0.022]]) {
    b.add('body', 'olive', xf(section(fillet([[-hw, -hh], [hw, -hh], [hw, hh * 0.55], [-hw, hh * 0.55]], 0.004), l - 0.004, 0.003), [0, Y - 0.004, z0]));
    for (const s of SIDES) for (let i = 0; i < Math.round(l / 0.03); i++) b.add('body', 'dark', xf(box(0.002, hh * 0.9, 0.007, 0.0008), [s * (hw + 0.0002), Y - 0.008, z0 + 0.017 + i * 0.029]));
  }
  // piston + rod on top, spring visible
  b.add('body', 'black', xf(box(0.022, 0.018, 0.03, 0.003), [0, Y + 0.022, 0.215])); b.add('body', 'black', xf(box(0.02, 0.034, 0.024, 0.003), [0, Y + 0.013, 0.455]));
  b.node('piston', 'body', [0, Y + 0.0235, 0.23]); b.add('piston', 'chrome', xf(cylZ(0.0048, 0.0048, 0.21, 14), [0, 0, 0.105])); b.add('piston', 'steelLight', xf(cylZ(0.0072, 0.0072, 0.03, 16), [0, 0, 0.18])); b.add('body', 'steelLight', xf(coil(0.0066, 0.0013, 0.11, 13), [0, Y + 0.0235, 0.235]));
  b.add('body', 'black', xf(cylZ(0.0105, 0.0125, 0.2, 20), [0, Y, 0.54])); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; b.add('body', 'dark', xf(box(0.0018, 0.0042, 0.11, 0.0008), [Math.cos(a) * 0.0112, Y + Math.sin(a) * 0.0112, 0.545], [0, 0, a / D2R])); }
  // square castle brake
  b.add('body', 'steel', xf(section(fillet([[-0.017, -0.015], [0.017, -0.015], [0.017, 0.015], [-0.017, 0.015]], 0.003), 0.062, 0.002, [Array.from({ length: 12 }, (_, i) => [Math.cos(-i * TAU / 12) * 0.0065, Math.sin(-i * TAU / 12) * 0.0065])]), [0, Y, 0.632])); for (let i = 0; i < 3; i++) for (const s of SIDES) b.add('body', 'dark', xf(box(0.002, 0.02, 0.008, 0.001), [s * 0.0172, Y, 0.645 + i * 0.0165]));
  // battlement rail
  b.add('body', 'black', xf(box(0.026, 0.006, 0.27, 0.0015), [0, 0.1275, 0.05])); for (let i = 0; i < 12; i++) b.add('body', 'black', xf(box(0.026, 0.008, 0.012, 0.0015), [0, 0.133, -0.074 + i * 0.0226]));
  // block stock
  b.add('body', 'olive', plate([[-0.085, 0.112], [-0.17, 0.112], [-0.17, 0.122], [-0.33, 0.122], [-0.33, 0.0], [-0.27, 0.0], [-0.27, 0.034], [-0.2, 0.034], [-0.2, 0.058], [-0.085, 0.058]], 0.04, 0.003, 0.005, [[[-0.22, 0.074], [-0.3, 0.074], [-0.3, 0.05], [-0.236, 0.05]]])); b.add('body', 'rubber', xf(box(0.044, 0.126, 0.018, 0.004, 2), [0, 0.061, -0.338])); b.add('body', 'black', xf(box(0.034, 0.012, 0.11, 0.003), [0, 0.128, -0.25])); for (const s of SIDES) b.add('body', 'steelLight', xf(cylX(0.006, 0.003, 14), [s * 0.021, 0.095, -0.14]));
  for (const s of SIDES) { b.add('body', 'black', rod([s * 0.014, Y - 0.028, 0.42], [s * 0.017, Y - 0.032, 0.27], 0.0045, 8)); b.add('body', 'rubber', xf(box(0.012, 0.012, 0.018, 0.003), [s * 0.017, Y - 0.032, 0.262])); } b.add('body', 'black', xf(box(0.036, 0.012, 0.02, 0.002), [0, Y - 0.03, 0.425]));
  const M = stackMag(b, { z: 0.129, y: 0.03, len: 0.098, d: 0.076, w: 0.028, curve: 0, mat: 'steel', open: true, r: 0.0064, rl: 0.044 });
  label(b, 0.0238, 0.088, 0.16, 0.036); screen(b, 0.0225, 0.106, -0.05);
  grips(b, { rake: 15, cap: 'olive' }); const opt = buildOptic(b, 'prism', 0.035, 0.137, { main: 'steel' }, {});
  return finish(b, {
    rake: 15, lh: [0, Y - 0.008, 0.33], under: [0.026, 0.026], sight: opt.p, muzzle: [0, Y, 0.698], eject: [-0.024, 0.107, 0.07], length: 1.05, ads: opt.ads, decal: ['BR-4 SENTINEL', '7.8 FULL POWER', 'SN 04-6630-B', 'SAFE  SEMI'],
    reload: (l, r) => swap({ magPos: M.MP, hold: M.hold, lhRest: l, lhRestR: r, bolt, boltTilt: [0, 8, 20] }),
    spec: { display: SCREEN, casing: 'rifle', recoil: { kick: 0.05, rise: 0.06, roll: 0.03, side: 0.014 }, flash: { color: 0xffb050, scale: 1.15 }, onUpdate(rig) { cycle(rig, 0.045, 0.03, 0.07); setNode(rig.nodes.piston, [0, 0, -0.034 * cycleK(rig, 0.022, 0.09)]); } },
  });
}

// ===================================================================== CB-5 Jackal
// Two barrels stacked in a toothed jaw: the lower jaw snaps with each two-round burst, barrels fire in turn.
export function buildJackal() {
  const b = new GunBuilder('cb_jackal');
  const Y = 0.09;
  b.add('body', 'polySmooth', plate([[-0.075, 0.046], [-0.09, 0.09], [-0.05, 0.12], [0.12, 0.126], [0.2, 0.118], [0.2, 0.074], [0.166, 0.058], [0.16, 0.024], [0.09, 0.024], [0.084, 0.042]], 0.036, 0.008, 0.007));
  plates(b, 'body', 'tan', [[-0.06, 0.07], [-0.036, 0.11], [0.1, 0.114], [0.078, 0.07]], 0.0184, 0.003); plates(b, 'body', 'orange', [[0.106, 0.084], [0.12, 0.112], [0.13, 0.112], [0.116, 0.084]], 0.0186, 0.003, 0.001);
  port(b, 0.0192, 0.098, 0.13, 0.044, 0.024); const bolt = sideHandle(b, 0.0196, 0.103, 0.16, 0.07);
  // skull: upper jaw shell, ears, eye
  b.add('body', 'tan', plate([[0.19, 0.124], [0.26, 0.126], [0.36, 0.114], [0.425, 0.104], [0.43, 0.094], [0.36, 0.088], [0.19, 0.088]], 0.042, [0.004, 0.02, 0.02, 0.006, 0.004, 0.01, 0.004], 0.009));
  for (const s of SIDES) { b.add('body', 'black', xf(profile(fillet([[0.222, 0.1], [0.262, 0.104], [0.276, 0.098], [0.24, 0.094]], 0.002), 0.003, 0.001), [s * 0.0212, 0.004, 0])); b.add('body', 'g_amber', xf(sphere(0.0028, 10, 8), [s * 0.0218, 0.1035, 0.254])); for (let i = 0; i < 6; i++) b.add('body', 'white', xf(cylZ(0.0002, 0.0036, 0.014 - i * 0.0009, 4), [s * 0.0165, 0.0845, 0.3 + i * 0.022], [90, 0, 0])); }
  // two barrels, each recoiling on its own
  for (const [n, y] of [['bA', Y + 0.012], ['bB', Y - 0.012]]) { b.node(n, 'body', [0, y, 0.2]); b.add(n, 'steel', xf(cylZ(0.0078, 0.0078, 0.27, 18), [0, 0, 0.135])); b.add(n, 'black', xf(latheZ([[0.0085, 0], [0.0115, 0.003], [0.0115, 0.04], [0.0095, 0.046], [0.0055, 0.046], [0.0055, 0.02]], 20), [0, 0, 0.252])); for (let i = 0; i < 3; i++) for (const s of SIDES) b.add(n, 'dark', xf(cylX(0.0024, 0.002, 8), [s * 0.0112, 0, 0.264 + i * 0.01])); }
  // lower jaw, hinged at the receiver
  b.node('jaw', 'body', [0, 0.07, 0.2]);
  b.addG('jaw', 'polySmooth', plate([[0.19, 0.072], [0.3, 0.07], [0.39, 0.068], [0.4, 0.058], [0.33, 0.046], [0.22, 0.042], [0.19, 0.052]], 0.038, [0.004, 0.01, 0.006, 0.008, 0.02, 0.01, 0.004], 0.008)); for (const s of SIDES) { for (let i = 0; i < 5; i++) b.addG('jaw', 'white', xf(cylZ(0.0002, 0.0036, 0.013 - i * 0.0008, 4), [s * 0.0155, 0.0755, 0.311 + i * 0.022], [-90, 0, 0])); b.addG('jaw', 'steelLight', xf(cylX(0.007, 0.003, 16), [s * 0.0195, 0.062, 0.205])); } for (let i = 0; i < 4; i++) b.addG('jaw', 'rubber', xf(box(0.026, 0.003, 0.012, 0.001), [0, 0.0435 + i * 0.001, 0.24 + i * 0.022]));
  // skeleton stock: one bent spine
  b.add('body', 'black', plate([[-0.075, 0.104], [-0.2, 0.112], [-0.3, 0.112], [-0.316, 0.018], [-0.302, 0.016], [-0.284, 0.09], [-0.2, 0.092], [-0.075, 0.08]], 0.016, [0.004, 0.02, 0.012, 0.004, 0.004, 0.012, 0.02, 0.004], 0.004)); b.add('body', 'black', rod([0, 0.052, -0.075], [0, 0.03, -0.3], 0.0048, 10)); b.add('body', 'tan', xf(box(0.028, 0.014, 0.09, 0.005, 2), [0, 0.115, -0.24])); b.add('body', 'rubber', plate([[-0.3, 0.118], [-0.322, 0.114], [-0.334, 0.008], [-0.312, 0.004]], 0.034, 0.006, 0.006));
  topRail(b, 'body', -0.04, 0.17, 0.13, 'black'); const M = stackMag(b, { z: 0.125, len: 0.108, curve: 0.3, mat: 'tan', open: true, w: 0.027 });
  label(b, 0.0204, 0.09, 0.0, 0.036); screen(b, 0.0205, 0.06, -0.048);
  grips(b, { rake: 17, cap: 'orange' }); const ret = reflexSight(b, 'body', 0.04, 0.1305, { glow: 'g_amber' });
  return finish(b, {
    rake: 17, lh: [0, 0.066, 0.285], under: [0.021, 0.021], sight: ret, muzzle: [0, Y, 0.505], eject: [-0.022, 0.098, 0.13], length: 0.84, ads: 0.21, decal: ['CB-5 JACKAL', '6.2 CASELESS', 'SN 05-9014-J', 'SAFE  SEMI  2RB'],
    reload: (l, r) => swap({ magPos: M.MP, hold: M.hold, lhRest: l, lhRestR: r, bolt, boltTilt: [0, 8, 20] }),
    spec: {
      display: SCREEN, casing: 'rifle', recoil: { kick: 0.03, rise: 0.04, roll: 0.03, side: 0.016 }, flash: { color: 0xffb050, scale: 1 },
      onUpdate(rig, dt) { cycle(rig); const k = cycleK(rig, 0.02, 0.09), odd = rig.shots % 2; setNode(rig.nodes[odd ? 'bA' : 'bB'], [0, 0, -0.026 * k]); setNode(rig.nodes[odd ? 'bB' : 'bA']); rig.bite = ease1(rig.bite || 0, k > 0.02 || rig.reload.active ? 1 : 0, dt * (k > 0.02 ? 40 : 9)); setNode(rig.nodes.jaw, null, [rig.bite * 5, 0, 0]); },
    },
  });
}

// ===================================================================== AR-9 Mantis
// Bullpup insect: long green abdomen, see-through magazine, two raptorial forelegs that strike when it fires.
export function buildMantis() {
  const b = new GunBuilder('ar_mantis');
  const Y = 0.092;
  b.add('body', 'olive', plate([[-0.33, 0.02], [-0.348, 0.09], [-0.31, 0.12], [-0.1, 0.128], [0.1, 0.122], [0.16, 0.108], [0.16, 0.074], [0.1, 0.056], [0.06, 0.042], [-0.05, 0.042], [-0.08, 0.056], [-0.09, 0.028], [-0.21, 0.026], [-0.25, 0.012]], 0.044, [0.012, 0.03, 0.03, 0.05, 0.04, 0.012, 0.012, 0.02, 0.01, 0.01, 0.006, 0.004, 0.012, 0.012], 0.012));
  // abdomen segments
  for (let i = 0; i < 6; i++) { const z = -0.29 + i * 0.036; b.add('body', i % 2 ? 'black' : 'olive', xf(section(fillet([[-0.0245, 0.052], [0.0245, 0.052], [0.0245, 0.112], [0.012, 0.13 - (5 - i) * 0.0016], [-0.012, 0.13 - (5 - i) * 0.0016], [-0.0245, 0.112]], 0.007), 0.03, 0.004), [0, 0, z], [-4, 0, 0])); }
  b.add('body', 'rubber', plate([[-0.334, 0.112], [-0.362, 0.092], [-0.348, 0.012], [-0.32, 0.006]], 0.046, 0.008, 0.01));
  plates(b, 'body', 'black', [[-0.05, 0.072], [-0.04, 0.108], [0.08, 0.106], [0.11, 0.084], [0.08, 0.068]], 0.0222, 0.003); port(b, 0.0246, 0.095, -0.17); const bolt = sideHandle(b, 0.0236, 0.1, 0.06, 0.08);
  // thorax / barrel
  b.add('body', 'black', xf(latheZ([[0.012, 0], [0.021, 0.004], [0.0225, 0.05], [0.018, 0.11], [0.0135, 0.15], [0.01, 0.152]], 24), [0, Y, 0.15])); b.add('body', 'steel', xf(cylZ(0.0085, 0.0085, 0.13, 16), [0, Y, 0.35])); for (let i = 0; i < 5; i++) b.add('body', 'olive', xf(ring(0.0238 - i * 0.0016, 0.012, 0.0085, 24, 0.002), [0, Y, 0.168 + i * 0.024])); flashHider(b, 'body', 0.4, Y, 0.011, 0.052);
  // forelegs: femur + spined tibia folded back like a mantis
  for (const [sd, s] of [['L', 1], ['R', -1]]) {
    b.node(`fem${sd}`, 'body', [s * 0.0215, 0.074, 0.172]); b.add(`fem${sd}`, 'olive', profile(fillet([[-0.01, 0.007], [0.09, 0.016], [0.124, 0.008], [0.12, -0.002], [0.08, -0.009], [-0.01, -0.007]], [0.006, 0.02, 0.005, 0.005, 0.02, 0.006]), 0.009, 0.003)); b.add(`fem${sd}`, 'steelLight', xf(cylX(0.0062, 0.012, 14), [0, 0, 0]));
    b.node(`tib${sd}`, `fem${sd}`, [s * 0.001, 0.003, 0.118]); b.add(`tib${sd}`, 'black', profile(fillet([[0.006, 0.004], [-0.07, -0.008], [-0.104, -0.026], [-0.066, -0.021], [0.004, -0.007]], [0.004, 0.02, 0, 0.02, 0.004]), 0.006, 0.0018)); b.add(`tib${sd}`, 'steelLight', xf(cylX(0.005, 0.0105, 12), [0, 0, 0])); for (let i = 0; i < 5; i++) b.add(`tib${sd}`, 'steelLight', xf(cylZ(0.0002, 0.002, 0.011, 5), [0, -0.0145 - i * 0.0026, -0.014 - i * 0.0125], [80, 0, 0]));
  }
  // eyes flanking the optic + antenna sights
  const ret = reflexSight(b, 'body', 0.04, 0.1265, { glow: 'g_green', body: 'olive', w: 0.034 }); for (const s of SIDES) { b.add('body', 'g_green', xf(sphere(0.008, 16, 12), [s * 0.019, 0.112, 0.118], null, [0.7, 0.9, 1.4])); b.add('body', 'black', xf(torusZ(0.0082, 0.0014, 18, 5), [s * 0.0205, 0.112, 0.118], [0, 90, 0], [1.35, 0.9, 1])); }
  inlay(b, -0.075, 0.1275, 0.0, 0.1255, 0.018, { n: 4 });
  const M = stackMag(b, { z: -0.15, y: 0.03, len: 0.12, curve: 1.5, mat: 'tan', open: true, glass: true, d: 0.066 });
  label(b, 0.0242, 0.088, 0.02, 0.036); grips(b, { rake: 14, guard: 'olive', cap: 'olive' });
  return finish(b, {
    rake: 14, lh: [0, Y - 0.004, 0.205], under: [0.0235, 0.0235], sight: ret, muzzle: [0, Y, 0.462], eject: [-0.028, 0.095, -0.17], length: 0.82, ads: 0.22, decal: ['AR-9 MANTIS', '5.6 BULLPUP', 'SN 09-2208-M'],
    reload: (l, r) => swap({ magPos: M.MP, hold: M.hold, out: [0.04, -0.3, 0.1], pouch: [0.12, -0.3, 0.0], lhRest: l, lhRestR: r, bolt, boltTilt: [0, 8, 20] }),
    spec: {
      casing: 'rifle', recoil: { kick: 0.03, rise: 0.035, roll: 0.03, side: 0.014 }, flash: { color: 0xffb050, scale: 1 }, glows: ['g_green'],
      onUpdate(rig, dt) { cycle(rig); const firing = rig.shots && rig.fireT < 0.18 ? 1 : 0; rig.str = ease1(rig.str || 0, firing, dt * (firing ? 22 : 5)); const idle = Math.sin(rig.t * 1.7) * 2; for (const sd of ['L', 'R']) { setNode(rig.nodes[`fem${sd}`], null, [9 - rig.str * 10 + (sd === 'L' ? idle : -idle), 0, 0]); setNode(rig.nodes[`tib${sd}`], null, [-10 - rig.str * 128, 0, 0]); } glowLevel(rig, 'g_green', 0.6 + rig.str * 0.8 + Math.sin(rig.t * 2) * 0.08); },
    },
  });
}

// ===================================================================== AR-11 Vanguard
// Knight's rifle: overlapping plate armour down the fore-end that ripples back with every shot, crest on the sight.
export function buildVanguard() {
  const b = new GunBuilder('ar_vanguard');
  const Y = 0.092;
  b.add('body', 'tan', plate([[-0.085, 0.046], [-0.095, 0.11], [-0.06, 0.128], [0.2, 0.128], [0.21, 0.056], [0.176, 0.05], [0.168, 0.02], [0.084, 0.02], [0.078, 0.044]], 0.042, 0.007, 0.008));
  b.add('body', 'steel', plate([[-0.07, 0.07], [-0.055, 0.115], [0.05, 0.115], [0.085, 0.092], [0.05, 0.07]], 0.0465, 0.006, 0.003)); bolts(b, 'body', 0.0232, [[0.106, -0.046], [0.079, -0.052], [0.106, 0.044], [0.079, 0.044]], 0.0032);
  port(b, 0.0216, 0.104, 0.125, 0.056); const bolt = sideHandle(b, 0.0216, 0.106, 0.15, 0.08);
  // armour lames
  b.add('body', 'black', plate([[0.2, 0.116], [0.46, 0.108], [0.46, 0.076], [0.2, 0.062]], 0.034));
  for (let i = 0; i < 7; i++) {
    const n = `lame${i}`, k = 1 - i * 0.035; b.node(n, 'body', [0, Y, 0.2 + i * 0.037]);
    const top = [[-0.027 * k, -0.026 * k], [-0.03 * k, 0.004], [-0.02 * k, 0.026 * k], [0, 0.031 * k], [0.02 * k, 0.026 * k], [0.03 * k, 0.004], [0.027 * k, -0.026 * k]], inn = top.map(([x, y]) => [x * 0.86, y * 0.87]).reverse();
    b.add(n, i % 2 ? 'steelLight' : 'tan', xf(section([...top, ...inn], 0.047, 0.0014), [0, 0, 0], [3.2, 0, 0])); for (const s of SIDES) b.add(n, 'brass', xf(cylX(0.0026, 0.003, 8), [s * 0.0296 * k, 0.004, 0.012]));
  }
  // barrel and big gas block
  b.add('body', 'steel', xf(cylZ(0.0115, 0.013, 0.16, 20), [0, Y, 0.53])); b.add('body', 'black', xf(box(0.034, 0.042, 0.03, 0.004, 2), [0, Y + 0.004, 0.475])); b.add('body', 'steelLight', xf(cylZ(0.007, 0.007, 0.05, 12), [0, Y + 0.017, 0.5]));
  // lance-head brake
  b.add('body', 'black', xf(plan(fillet([[-0.013, 0], [-0.026, 0.03], [-0.02, 0.056], [-0.0085, 0.086], [0.0085, 0.086], [0.02, 0.056], [0.026, 0.03], [0.013, 0]], [0.002, 0.004, 0.02, 0.002, 0.002, 0.02, 0.004, 0.002]), 0.024, 0.005), [0, Y, 0.605])); for (const s of SIDES) for (let i = 0; i < 2; i++) b.add('body', 'dark', xf(box(0.012, 0.0262, 0.007, 0.0008), [s * 0.0175, Y, 0.632 + i * 0.017], [0, s * -22, 0])); b.add('body', 'dark', xf(cylZ(0.0072, 0.0072, 0.002, 12), [0, Y, 0.691]));
  // stock with riveted plate
  b.add('body', 'black', xf(cylZ(0.016, 0.016, 0.08, 18), [0, 0.09, -0.115])); b.add('body', 'tan', plate([[-0.12, 0.116], [-0.32, 0.124], [-0.335, 0.004], [-0.29, -0.002], [-0.2, 0.05], [-0.12, 0.064]], 0.042, [0.006, 0.01, 0.01, 0.012, 0.04, 0.006], 0.009)); b.add('body', 'steel', plate([[-0.16, 0.076], [-0.158, 0.106], [-0.3, 0.112], [-0.306, 0.026], [-0.215, 0.068]], 0.0455, 0.006, 0.003)); bolts(b, 'body', 0.0228, [[0.1, -0.175], [0.103, -0.285], [0.045, -0.29]], 0.0032); b.add('body', 'rubber', plate([[-0.314, 0.13], [-0.342, 0.124], [-0.354, 0.0], [-0.324, -0.006]], 0.046, 0.007, 0.009));
  topRail(b, 'body', -0.05, 0.19, 0.134); const M = stackMag(b, { z: 0.126, len: 0.112, d: 0.072, w: 0.03, curve: 0.9, mat: 'steel', base: 'tan', open: true, r: 0.0068, rl: 0.042 });
  label(b, 0.0237, 0.092, -0.01, 0.036); screen(b, 0.0245, 0.06, -0.052); grips(b, { rake: 16, cap: 'tan' });
  const ret = reflexSight(b, 'body', 0.05, 0.1345, { glow: 'g_red', w: 0.042, h: 0.036, len: 0.062, body: 'tan' });
  const lh = foregrip(b, 0.3, 0.066, 'polymer', 0.1);
  return finish(b, {
    rake: 16, lh, sight: ret, muzzle: [0, Y, 0.698], eject: [-0.026, 0.104, 0.125], length: 1.06, ads: 0.22, decal: ['AR-11 VANGUARD', '8.6 HEAVY', 'SN 11-4410-V'],
    reload: (l, r) => swap({ magPos: M.MP, hold: M.hold, lhRest: l, lhRestR: r, bolt, boltTilt: [0, 8, 20] }),
    spec: { display: SCREEN, casing: 'rifle', recoil: { kick: 0.05, rise: 0.055, roll: 0.035, side: 0.018 }, recoilK: 210, flash: { color: 0xffa040, scale: 1.2 }, onUpdate(rig) { cycle(rig); for (let i = 0; i < 7; i++) setNode(rig.nodes[`lame${i}`], [0, 0, -0.012 * cycleK(rig, 0.02, 0.09, (6 - i) * 0.014)]); } },
  });
}

// ===================================================================== AR-6 Rebound
// Everything zig-zags: a lightning-bolt frame around an open middle where a gyro tracks the next bounce.
export function buildRebound() {
  const b = new GunBuilder('ar_rebound');
  const Y = 0.092;
  b.add('body', 'white', plate([[-0.08, 0.046], [-0.095, 0.1], [-0.07, 0.122], [0.05, 0.122], [0.085, 0.108], [0.16, 0.122], [0.2, 0.12], [0.2, 0.066], [0.17, 0.052], [0.164, 0.024], [0.088, 0.024], [0.082, 0.042]], 0.036, 0.007, 0.008)); plates(b, 'body', 'navy', [[-0.065, 0.066], [-0.05, 0.108], [0.03, 0.108], [0.06, 0.09], [0.03, 0.066]], 0.0184, 0.003);
  port(b, 0.0188, 0.1, 0.14, 0.046); const bolt = sideHandle(b, 0.0188, 0.105, 0.17, 0.07);
  // zig-zag fore-end frame, one each side
  const zz = [[0.19, 0.12], [0.265, 0.12], [0.315, 0.086], [0.365, 0.112], [0.445, 0.104], [0.445, 0.084], [0.37, 0.09], [0.32, 0.058], [0.25, 0.096], [0.215, 0.096], [0.215, 0.07], [0.19, 0.07]];
  for (const s of SIDES) { b.add('body', 'white', xf(profile(fillet(zz, 0.004), 0.009, 0.0028), [s * 0.0215, 0, 0])); b.add('body', 'g_green', xf(profile([[0.225, 0.1085], [0.258, 0.1085], [0.3145, 0.0715], [0.366, 0.1015], [0.44, 0.0945], [0.44, 0.0925], [0.3665, 0.0992], [0.3145, 0.069], [0.2575, 0.1062], [0.225, 0.1062]], 0.0014, 0.0003), [s * 0.0264, 0, 0])); }
  for (const [z, y] of [[0.205, 0.09], [0.435, 0.094]]) b.add('body', 'black', xf(box(0.046, 0.03, 0.016, 0.003), [0, y, z])); b.add('body', 'black', plate([[0.2, 0.076], [0.33, 0.07], [0.33, 0.054], [0.3, 0.046], [0.2, 0.052]], 0.036, 0.007, 0.007)); for (let i = 0; i < 5; i++) b.add('body', 'rubber', xf(box(0.0385, 0.018, 0.005, 0.001), [0, 0.058, 0.222 + i * 0.019]));
  b.add('body', 'steel', xf(cylZ(0.008, 0.008, 0.34, 18), [0, Y, 0.36]));
  b.node('gyro', 'body', [0, Y, 0.378]); b.add('gyro', 'copper', torusZ(0.0155, 0.0018, 28, 6)); b.add('gyro', 'g_green', xf(sphere(0.0032, 10, 8), [0.0155, 0, 0])); b.add('gyro', 'g_green', xf(sphere(0.0032, 10, 8), [-0.0155, 0, 0]));
  // mirrored deflector muzzle: four chrome petals
  for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + TAU / 8; b.add('body', 'chrome', xf(plan(fillet([[0.008, 0], [0.013, 0.002], [0.0205, 0.05], [0.0175, 0.062], [0.0095, 0.03]], 0.002), 0.017, 0.002), [0, Y, 0.505], [0, 0, a / D2R])); } b.add('body', 'black', xf(ring(0.0145, 0.007, 0.018, 24), [0, Y, 0.5])); b.add('body', 'dark', xf(cylZ(0.0064, 0.0064, 0.03, 12), [0, Y, 0.52]));
  // stock repeats the bolt shape
  b.add('body', 'white', plate([[-0.08, 0.112], [-0.17, 0.112], [-0.21, 0.09], [-0.25, 0.12], [-0.315, 0.122], [-0.315, 0.094], [-0.252, 0.092], [-0.208, 0.062], [-0.166, 0.088], [-0.08, 0.086]], 0.03, 0.005, 0.006)); b.add('body', 'white', plate([[-0.29, 0.12], [-0.316, 0.12], [-0.33, 0.004], [-0.304, 0.004]], 0.029, 0.005, 0.006)); b.add('body', 'black', rod([0, 0.056, -0.078], [0, 0.028, -0.306], 0.005, 10)); b.add('body', 'rubber', plate([[-0.306, 0.126], [-0.33, 0.12], [-0.342, 0.0], [-0.316, -0.004]], 0.036, 0.006, 0.007));
  topRail(b, 'body', -0.05, 0.05, 0.128); const M = stackMag(b, { z: 0.126, len: 0.124, curve: 1.3, mat: 'black', base: 'white', open: true, bullet: 'g_green', cas: 'steelLight' });
  label(b, 0.0204, 0.086, -0.01, 0.034); screen(b, 0.0205, 0.06, -0.05); grips(b, { rake: 17, mat: 'polySmooth', guard: 'white', cap: 'white' });
  const ret = reflexSight(b, 'body', 0.015, 0.1285, { glow: 'g_green', body: 'white', w: 0.042, h: 0.036, len: 0.06 });
  return finish(b, {
    rake: 17, lh: [0, 0.066, 0.27], under: [0.021, 0.02], sight: ret, muzzle: [0, Y, 0.57], eject: [-0.022, 0.1, 0.14], length: 0.91, ads: 0.21, accent: '#5dff8a', decal: ['AR-6 REBOUND', 'SMART 6.2', 'SN 06-3003-R', 'SAFE  AUTO  TRACK'],
    reload: (l, r) => swap({ magPos: M.MP, hold: M.hold, lhRest: l, lhRestR: r, bolt, boltTilt: [0, 8, 20] }),
    spec: {
      display: SCREEN, casing: 'rifle', recoil: { kick: 0.032, rise: 0.04, roll: 0.03, side: 0.015 }, flash: { color: 0xc0ff90, scale: 1 }, glows: ['g_green'],
      onUpdate(rig, dt) { cycle(rig); const f = rig.shots && rig.fireT < 0.15 ? 1 : 0; rig.gs = ease1(rig.gs || 0.12, f ? 1 : 0.12, dt * 6); rig.ga = ((rig.ga || 0) + dt * rig.gs * 1100) % 360; setNode(rig.nodes.gyro, null, [Math.sin(rig.t * 1.3) * 25, rig.ga, 0]); glowLevel(rig, 'g_green', 0.55 + rig.gs * 1.1); },
    },
  });
}

// ===================================================================== BR-21 Tempest
// Storm in a tube: a jet-intake fan at the back of the shroud feeds a spiral-vaned barrel jacket that whirls up.
export function buildTempest() {
  const b = new GunBuilder('br_tempest');
  const Y = 0.094;
  b.add('body', 'olive', plate([[-0.09, 0.046], [-0.1, 0.116], [-0.07, 0.13], [0.16, 0.13], [0.176, 0.12], [0.176, 0.02], [0.082, 0.02], [0.076, 0.044]], 0.046, 0.009, 0.009)); plates(b, 'body', 'black', [[-0.08, 0.066], [-0.068, 0.114], [0.055, 0.114], [0.03, 0.066]], 0.0234, 0.003); for (const s of SIDES) for (let i = 0; i < 4; i++) b.add('body', 'steelLight', xf(box(0.002, 0.034, 0.0045, 0.0008), [s * 0.0252, 0.09, -0.05 + i * 0.02], [-26, 0, 0]));
  port(b, 0.0236, 0.106, 0.105, 0.06); const bolt = sideHandle(b, 0.0236, 0.108, 0.13, 0.085);
  // cowl, fan and vaned jacket
  b.add('body', 'steel', xf(latheZ([[0.028, 0], [0.037, 0.002], [0.0405, 0.012], [0.0385, 0.05], [0.034, 0.056], [0.034, 0.012], [0.028, 0.008]], 34), [0, Y, 0.176])); b.add('body', 'hazard', xf(ring(0.0412, 0.038, 0.007, 34), [0, Y, 0.2]));
  b.node('fan', 'body', [0, Y, 0.226]); b.add('fan', 'steelLight', latheZ([[0.012, -0.01], [0.012, 0.01], [0.009, 0.014]], 20)); for (let i = 0; i < 11; i++) { const a = i * TAU / 11; b.add('fan', 'steelLight', xf(box(0.022, 0.0014, 0.013, 0.0005), [Math.cos(a) * 0.0225, Math.sin(a) * 0.0225, 0], [0, 0, a / D2R]).rotateZ(0)); }
  for (let i = 0; i < 11; i++) { const a = i * TAU / 11; b.add('fan', 'chrome', xf(box(0.02, 0.0012, 0.016, 0.0005).rotateX(0.7), [Math.cos(a) * 0.0225, Math.sin(a) * 0.0225, 0.003], [0, 0, a / D2R])); }
  b.node('jacket', 'body', [0, Y, 0.24]); b.add('jacket', 'black', cylZ(0.0165, 0.0195, 0.25, 24).translate(0, 0, 0.125));
  for (let i = 0; i < 5; i++) { const a0 = i * TAU / 5, P = Array.from({ length: 14 }, (_, k) => { const u = k / 13, a = a0 + u * 3.6, r = 0.0225 - u * 0.004; return [Math.cos(a) * r, Math.sin(a) * r, 0.004 + u * 0.242]; }); b.add('jacket', i % 2 ? 'steelLight' : 'olive', hose(P, 0.0034, 40, 6)); }
  b.add('body', 'steel', xf(ring(0.0255, 0.0085, 0.016, 28), [0, Y, 0.5])); b.add('body', 'steel', xf(cylZ(0.0115, 0.012, 0.09, 18), [0, Y, 0.54])); muzzleBrake(b, 'body', 0.575, Y);
  // under-spine carries the foregrip
  b.add('body', 'black', plate([[0.17, 0.062], [0.19, 0.05], [0.5, 0.062], [0.508, 0.076], [0.492, 0.078], [0.486, 0.056], [0.2, 0.036], [0.17, 0.036]], 0.022, 0.004, 0.004)); const lh = foregrip(b, 0.29, 0.046, 'polymer', 0.105);
  // stock: vent-slotted with recoil tube
  b.add('body', 'steel', xf(cylZ(0.017, 0.017, 0.12, 20), [0, 0.092, -0.14])); for (let i = 0; i < 5; i++) b.add('body', 'black', xf(ring(0.0188, 0.016, 0.005, 22), [0, 0.092, -0.108 - i * 0.012])); b.add('body', 'olive', plate([[-0.17, 0.122], [-0.33, 0.126], [-0.345, 0.0], [-0.3, -0.004], [-0.26, 0.04], [-0.17, 0.062]], 0.042, 0.009, 0.009, [[[-0.24, 0.078], [-0.305, 0.082], [-0.308, 0.036], [-0.276, 0.056]]])); b.add('body', 'rubber', plate([[-0.324, 0.132], [-0.352, 0.126], [-0.366, -0.004], [-0.334, -0.01]], 0.048, 0.008, 0.009));
  topRail(b, 'body', -0.06, 0.15, 0.136); const M = stackMag(b, { z: 0.129, len: 0.14, d: 0.076, w: 0.032, curve: 0.35, mat: 'black', base: 'olive', open: true, r: 0.007, rl: 0.044 });
  label(b, 0.0254, 0.066, -0.05, 0.034); screen(b, 0.0252, 0.092, 0.075); grips(b, { rake: 15, cap: 'olive' }); const opt = buildOptic(b, 'prism', 0.03, 0.136, { main: 'steel' }, {});
  return finish(b, {
    rake: 15, lh, sight: opt.p, muzzle: [0, Y, 0.65], eject: [-0.028, 0.106, 0.105], length: 1.03, ads: opt.ads, decal: ['BR-21 TEMPEST', '7.8 FULL POWER', 'SN 21-7781-T'],
    reload: (l, r) => swap({ magPos: M.MP, hold: M.hold, lhRest: l, lhRestR: r, bolt, boltTilt: [0, 8, 20] }),
    spec: { display: SCREEN, casing: 'rifle', recoil: { kick: 0.055, rise: 0.06, roll: 0.035, side: 0.02 }, recoilK: 200, flash: { color: 0xffa040, scale: 1.3 }, onUpdate(rig, dt) { cycle(rig); const f = rig.shots && rig.fireT < 0.2 ? 1 : 0; rig.fv = ease1(rig.fv || 0.03, f ? 1 : 0.03, dt * (f ? 5 : 1.6)); rig.fa = ((rig.fa || 0) + dt * rig.fv * 1500) % 3600; setNode(rig.nodes.fan, null, [0, 0, rig.fa]); setNode(rig.nodes.jacket, null, [0, 0, -rig.fa * 0.4]); } },
  });
}

// ===================================================================== DMR-7 Heron
// Wading bird: long neck barrel on a slim white body, needle beak, stilt legs folded beneath, S-curve stock.
export function buildHeron() {
  const b = new GunBuilder('dmr_heron');
  const Y = 0.09;
  b.add('body', 'white', plate([[-0.07, 0.048], [-0.085, 0.096], [-0.05, 0.114], [0.14, 0.114], [0.24, 0.106], [0.36, 0.101], [0.36, 0.08], [0.24, 0.07], [0.176, 0.058], [0.168, 0.026], [0.092, 0.026], [0.086, 0.043]], 0.033, [0.008, 0.012, 0.014, 0.05, 0.05, 0.006, 0.006, 0.05, 0.01, 0.004, 0.004, 0.006], 0.009)); plates(b, 'body', 'navy', [[-0.06, 0.08], [-0.05, 0.094], [0.2, 0.094], [0.3, 0.09], [0.2, 0.084]], 0.0166, 0.0024);
  port(b, 0.0176, 0.1, 0.08); const bolt = sideHandle(b, 0.0172, 0.103, 0.11, 0.08);
  b.add('body', 'steel', xf(cylZ(0.0075, 0.0105, 0.4, 20), [0, Y, 0.53])); for (let i = 0; i < 7; i++) b.add('body', 'white', xf(ring(0.0165 - i * 0.0011, 0.008, 0.01, 24, 0.003), [0, Y, 0.375 + i * 0.02])); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; b.add('body', 'dark', xf(box(0.0014, 0.003, 0.13, 0.0006), [Math.cos(a) * 0.0084, Y + Math.sin(a) * 0.0084, 0.6], [0, 0, a / D2R])); }
  b.add('body', 'black', xf(latheZ([[0.0085, 0], [0.0135, 0.006], [0.0145, 0.02], [0.0125, 0.045], [0.0085, 0.082], [0.0055, 0.084]], 22), [0, Y, 0.715])); for (let i = 0; i < 3; i++) for (const s of SIDES) b.add('body', 'dark', xf(box(0.002, 0.007, 0.011, 0.001), [s * (0.0142 - i * 0.0012), Y, 0.735 + i * 0.015], [0, s * -7, 0]));
  // stilts: thin jointed legs, folded back; knees flex with recoil
  b.add('body', 'black', xf(box(0.026, 0.014, 0.024, 0.004), [0, 0.068, 0.34])); for (const [sd, s] of [['L', 1], ['R', -1]]) { b.node(`leg${sd}`, 'body', [s * 0.0125, 0.062, 0.34]); b.add(`leg${sd}`, 'orange', rod([0, 0, 0], [s * 0.002, -0.013, -0.105], 0.0027, 8)); b.add(`leg${sd}`, 'black', xf(sphere(0.0052, 12, 8), [s * 0.002, -0.013, -0.105])); b.add(`leg${sd}`, 'orange', rod([s * 0.002, -0.013, -0.105], [s * 0.004, -0.0135, 0.02], 0.0023, 8)); for (const t of [-1, 0, 1]) b.add(`leg${sd}`, 'orange', rod([s * 0.004, -0.0135, 0.02], [s * 0.004 + t * 0.008, -0.0165, 0.04], 0.0016, 6)); }
  // S-curve stock, one ribbon
  b.add('body', 'white', hose([[0, 0.092, -0.07], [0, 0.098, -0.13], [0, 0.112, -0.2], [0, 0.112, -0.27], [0, 0.09, -0.312], [0, 0.04, -0.318], [0, 0.008, -0.3]], 0.0125, 48, 14)); b.add('body', 'navy', hose([[0, 0.056, -0.066], [0, 0.044, -0.13], [0, 0.03, -0.2], [0, 0.012, -0.3]], 0.0075, 30, 10)); b.add('body', 'polymer', xf(box(0.03, 0.014, 0.11, 0.006, 2), [0, 0.126, -0.225], [2, 0, 0])); b.add('body', 'rubber', plate([[-0.314, 0.112], [-0.338, 0.104], [-0.344, 0.002], [-0.31, -0.008]], 0.034, 0.008, 0.008));
  topRail(b, 'body', -0.05, 0.14, 0.12, 'black'); const M = stackMag(b, { z: 0.13, len: 0.078, d: 0.072, w: 0.025, curve: 0, mat: 'black', base: 'white', open: true, r: 0.0058, rl: 0.043 });
  label(b, 0.0168, 0.064, -0.01, 0.036); screen(b, 0.0188, 0.103, -0.035); grips(b, { rake: 18, mat: 'polySmooth', cap: 'orange' }); const opt = buildOptic(b, 'scope', 0.045, 0.12, {}, { scopeMat: 'black' });
  return finish(b, {
    rake: 18, lh: [0, Y - 0.004, 0.27], under: [0.0185, 0.019], sight: opt.p, muzzle: [0, Y, 0.803], eject: [-0.02, 0.1, 0.08], length: 1.14, ads: opt.ads, decal: ['DMR-7 HERON', '6.8 MATCH', 'SN 07-7702-H', 'SAFE  SEMI'],
    reload: (l, r) => swap({ magPos: M.MP, hold: M.hold, lhRest: l, lhRestR: r, bolt, boltTilt: [0, 8, 20] }),
    spec: { display: SCREEN, casing: 'rifle', recoil: { kick: 0.05, rise: 0.06, roll: 0.03, side: 0.014 }, flash: { color: 0xffb050, scale: 1.1 }, onUpdate(rig) { cycle(rig); const k = cycleK(rig, 0.04, 0.35); setNode(rig.nodes.legL, null, [k * 16, k * 6, 0]); setNode(rig.nodes.legR, null, [k * 16, -k * 6, 0]); } },
  });
}

// ===================================================================== SR-1 Widow
// Black widow: glossy bulb body with a red hourglass, a web strung inside the stock, eight thin legs round the barrel.
export function buildWidow() {
  const b = new GunBuilder('sr_widow');
  const Y = 0.092;
  b.add('body', 'black', plate([[-0.1, 0.05], [-0.115, 0.1], [-0.07, 0.122], [0.06, 0.124], [0.2, 0.114], [0.2, 0.07], [0.166, 0.054], [0.16, 0.028], [0.092, 0.028], [0.086, 0.044]], 0.038, [0.01, 0.016, 0.03, 0.05, 0.008, 0.008, 0.006, 0.004, 0.004, 0.006], 0.012));
  plates(b, 'body', 'red', [[0.002, 0.108], [0.034, 0.108], [0.0215, 0.09], [0.034, 0.072], [0.002, 0.072], [0.0145, 0.09]], 0.0194, 0.0026, 0.0012); port(b, 0.0192, 0.104, 0.095, 0.064);
  // bolt
  const H = [0.019, Y + 0.012, -0.045]; b.add('body', 'steel', xf(cylZ(0.0095, 0.0095, 0.11, 18), [0.014, Y + 0.012, -0.05])); b.node('boltH', 'body', H); b.add('boltH', 'chrome', xf(cylX(0.0036, 0.036, 12), [0.018, 0, 0])); b.add('boltH', 'red', xf(sphere(0.0088, 16, 12), [0.041, -0.001, 0])); b.add('boltH', 'chrome', xf(cylZ(0.0072, 0.0072, 0.05, 16), [-0.005, 0, 0]));
  // barrel, black with chrome bands; leg cage
  b.add('body', 'steel', xf(cylZ(0.0095, 0.0135, 0.5, 22), [0, Y, 0.44])); b.add('body', 'black', plate([[0.19, 0.112], [0.4, 0.104], [0.4, 0.092], [0.36, 0.068], [0.19, 0.062]], 0.032, 0.008, 0.009));
  for (const s of SIDES) for (let i = 0; i < 4; i++) { const z = 0.375 + i * 0.012, L = 0.085 + i * 0.026, up = 0.02 + (i % 2) * 0.006; b.add('body', 'black', hose([[s * 0.013, Y + 0.004 - i * 0.005, z], [s * 0.031, Y + up - i * 0.012, z + L * 0.32], [s * 0.026, Y + 0.004 - i * 0.008, z + L * 0.7], [s * 0.0125, Y - 0.001 - i * 0.002, z + L]], 0.0029 - i * 0.0002, 26, 7)); b.add('body', 'red', xf(sphere(0.0036, 10, 8), [s * 0.0305, Y + up - i * 0.012, z + L * 0.33])); }
  b.add('body', 'chrome', xf(ring(0.0148, 0.0095, 0.008, 24), [0, Y, 0.56])); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; b.add('body', 'dark', xf(box(0.0018, 0.0036, 0.1, 0.0008), [Math.cos(a) * 0.0103, Y + Math.sin(a) * 0.0103, 0.62], [0, 0, a / D2R])); } 
  // fang brake
  b.add('body', 'black', xf(latheZ([[0.01, 0], [0.0165, 0.006], [0.0175, 0.03], [0.014, 0.05], [0.007, 0.052]], 22), [0, Y, 0.685])); for (const s of SIDES) b.add('body', 'chrome', xf(plan(fillet([[s * 0.011, 0.0], [s * 0.021, 0.012], [s * 0.021, 0.04], [s * 0.0085, 0.072], [s * 0.0145, 0.04], [s * 0.012, 0.02]], [0.002, 0.006, 0.012, 0, 0.01, 0.004]), 0.0085, 0.0025), [0, Y, 0.7]));
  // stock: open teardrop with a web
  const rim = [[-0.09, 0.106], [-0.19, 0.118], [-0.3, 0.12], [-0.33, 0.09], [-0.336, 0.02], [-0.31, 0.0], [-0.26, 0.012], [-0.17, 0.046], [-0.09, 0.056]], hole = [[-0.13, 0.092], [-0.19, 0.1], [-0.288, 0.103], [-0.308, 0.084], [-0.314, 0.03], [-0.3, 0.019], [-0.26, 0.03], [-0.172, 0.062], [-0.13, 0.072]];
  b.add('body', 'black', profile(fillet(rim, [0.004, 0.03, 0.02, 0.02, 0.012, 0.012, 0.02, 0.04, 0.004]), 0.032, 0.008, [fillet(hole, 0.01).reverse()])); const C = [-0.236, 0.066], pt = ([z, y], k) => [0, C[1] + (y - C[1]) * k, C[0] + (z - C[0]) * k]; hole.forEach((h, i) => { b.add('body', 'white', rod(pt(h, 0), pt(h, 1.04), 0.0009, 5)); for (const k of [0.3, 0.55, 0.8]) b.add('body', 'white', rod(pt(h, k), pt(hole[(i + 1) % hole.length], k), 0.0008, 5)); }); b.add('body', 'red', xf(sphere(0.0042, 10, 8), [0, C[1], C[0]])); b.add('body', 'black', xf(box(0.034, 0.014, 0.1, 0.006, 2), [0, 0.123, -0.23])); b.add('body', 'rubber', plate([[-0.316, 0.122], [-0.342, 0.1], [-0.352, 0.012], [-0.322, -0.006]], 0.036, 0.008, 0.008));
  topRail(b, 'body', -0.075, 0.15, 0.128); const M = stackMag(b, { z: 0.126, len: 0.07, d: 0.066, w: 0.028, curve: 0, mat: 'black', base: 'red', open: true, r: 0.0072, rl: 0.04 });
  label(b, 0.0192, 0.066, -0.055, 0.034); grips(b, { rake: 17, mat: 'polySmooth', guard: 'black', cap: 'red' }); const opt = buildOptic(b, 'longscope', 0.055, 0.128, {}, { scopeMat: 'black' });
  const lh = [0, Y - 0.006, 0.28], h = [H[0] + 0.045, H[1] - 0.003, H[2]];
  return finish(b, {
    rake: 17, lh, under: [0.0175, 0.025], sight: opt.p, muzzle: [0, Y, 0.775], eject: [-0.022, 0.104, 0.095], length: 1.12, ads: opt.ads, accent: '#ff4040', decal: ['SR-1 WIDOW', '8.6 MAGNUM', 'SN 01-0013-W', 'SAFE  FIRE'],
    reload: (l, r) => swap({ magPos: M.MP, hold: M.hold, lhRest: l, lhRestR: r, bolt: { node: 'boltH', nodes: ['bolt'], pull: [0, 0, -0.06], hand: h, handR: [0, 0, 80] }, boltTilt: [0, 14, 18] }),
    spec: (() => { const A = boltAction(h, lh, UNDER, { T: 0.62 }); return { casing: 'rifle', casingOnFire: false, recoil: { kick: 0.08, rise: 0.1, roll: 0.03, side: 0.015 }, recoilK: 170, flash: { color: 0xffb050, scale: 1.4 }, onFire: A.fire, onUpdate(rig, dt) { const p = A.update(rig, dt); if (!rig.reload.active) setNode(rig.nodes.bolt, [0, 0, -0.055 * p]); } }; })(),
  });
}

// ===================================================================== SR-8 Wraith
// Ghost: the whole front is a hooded suppressor with torn cloak edges that stir, and a cold light inside the hood.
export function buildWraith() {
  const b = new GunBuilder('sr_wraith');
  const Y = 0.092;
  b.add('body', 'polySmooth', plate([[-0.1, 0.05], [-0.11, 0.102], [-0.06, 0.12], [0.2, 0.122], [0.21, 0.06], [0.17, 0.052], [0.164, 0.026], [0.09, 0.026], [0.084, 0.043]], 0.036, 0.009, 0.009)); plates(b, 'body', 'black', [[-0.08, 0.064], [-0.065, 0.106], [0.1, 0.106], [0.14, 0.084], [0.1, 0.064]], 0.0184, 0.003); port(b, 0.0202, 0.1, 0.085, 0.056);
  const H = [0.019, Y + 0.01, -0.04]; b.add('body', 'steel', xf(cylZ(0.009, 0.009, 0.1, 18), [0.014, Y + 0.01, -0.045])); b.node('boltH', 'body', H); b.add('boltH', 'steelLight', xf(cylX(0.0034, 0.034, 12), [0.017, 0, 0])); b.add('boltH', 'polySmooth', xf(latheZ([[0.0045, -0.012], [0.0078, -0.004], [0.0078, 0.004], [0.004, 0.012]], 16).rotateY(Math.PI / 2), [0.04, 0, 0]));
  // suppressor core with a glowing slit spine
  b.add('body', 'black', xf(latheZ([[0.012, 0], [0.026, 0.004], [0.0275, 0.03], [0.0275, 0.36], [0.024, 0.385], [0.012, 0.39], [0.0075, 0.386], [0.0075, 0.34]], 32), [0, Y, 0.205])); for (let i = 0; i < 9; i++) for (const s of SIDES) b.add('body', 'g_blue', xf(box(0.0016, 0.0035, 0.017, 0.0006), [s * 0.0273, Y + 0.001, 0.26 + i * 0.034]));
  for (let i = 0; i < 5; i++) b.add('body', 'steel', xf(torusZ(0.0277, 0.0011, 32, 5), [0, Y, 0.41 + i * 0.03]));
  // cloak: overlapping ragged panels hinged along the top edges
  const rag = (L, h, j) => [[0, 0], [L, -0.002], [L + 0.018, -h * 0.35], [L - 0.004, -h * 0.55], [L - 0.012, -h * (0.95 + j * 0.1)], [L * 0.72, -h * 0.66], [L * 0.58, -h * 1.05], [L * 0.42, -h * 0.7], [L * 0.2, -h * 0.96], [0, -h * 0.7]];
  for (const [sd, s] of [['L', 1], ['R', -1]]) for (let i = 0; i < 3; i++) { const n = `cl${sd}${i}`; b.node(n, 'body', [s * 0.0185, Y + 0.025, 0.2 + i * 0.085]); b.add(n, i % 2 ? 'polySmooth' : 'navy', xf(profile(fillet(rag(0.1, 0.046 - i * 0.004, i), [0.002, 0.004, 0.001, 0.004, 0.001, 0.004, 0.001, 0.004, 0.001, 0.002]), 0.0026, 0.0008), [s * (0.004 - i * 0.0006), 0, 0], [0, 0, s * 14])); }
  b.add('body', 'navy', plate([[0.19, 0.114], [0.2, 0.124], [0.44, 0.121], [0.47, 0.113]], 0.037, 0.005, 0.005));
  // stock: blade-thin with a hollow
  b.add('body', 'polySmooth', plate([[-0.09, 0.108], [-0.2, 0.116], [-0.32, 0.118], [-0.336, 0.05], [-0.33, 0.0], [-0.302, 0.002], [-0.3, 0.05], [-0.24, 0.074], [-0.09, 0.07]], 0.026, [0.004, 0.02, 0.01, 0.02, 0.006, 0.006, 0.02, 0.03, 0.004], 0.007)); b.add('body', 'black', rod([0, 0.056, -0.1], [0, 0.018, -0.31], 0.0046, 10)); b.add('body', 'black', xf(box(0.03, 0.013, 0.1, 0.005, 2), [0, 0.121, -0.24])); b.add('body', 'rubber', plate([[-0.316, 0.122], [-0.342, 0.116], [-0.352, 0.0], [-0.32, -0.006]], 0.034, 0.007, 0.007));
  topRail(b, 'body', -0.07, 0.17, 0.127); const M = stackMag(b, { z: 0.126, len: 0.084, d: 0.066, w: 0.025, curve: 0.4, mat: 'black', base: 'navy', open: true, bullet: 'steelLight', cas: 'steel', r: 0.0062, rl: 0.036 });
  label(b, 0.0204, 0.075, 0.03, 0.034); grips(b, { rake: 17, mat: 'polySmooth', guard: 'black' }); const opt = buildOptic(b, 'scope', 0.05, 0.127, {}, { scopeMat: 'polySmooth' });
  const lh = [0, Y - 0.004, 0.27], h = [H[0] + 0.043, H[1] - 0.003, H[2]];
  return finish(b, {
    rake: 17, lh, under: [0.0295, 0.0295], sight: opt.p, muzzle: [0, Y, 0.6], eject: [-0.022, 0.1, 0.085], length: 0.95, ads: opt.ads, accent: '#7ab8ff', decal: ['SR-8 WRAITH', '7.8 SUBSONIC', 'SN 08-0808-X', 'SAFE  FIRE'],
    reload: (l, r) => swap({ magPos: M.MP, hold: M.hold, lhRest: l, lhRestR: r, bolt: { node: 'boltH', nodes: ['bolt'], pull: [0, 0, -0.06], hand: h, handR: [0, 0, 80] }, boltTilt: [0, 14, 18] }),
    spec: (() => { const A = boltAction(h, lh, UNDER, { T: 0.4 }); return { casing: 'rifle', casingOnFire: false, recoil: { kick: 0.06, rise: 0.07, roll: 0.025, side: 0.012 }, flash: { color: 0xffb050, scale: 0.35 }, glows: ['g_blue'], onFire: A.fire, onUpdate(rig, dt) { const p = A.update(rig, dt), k = cycleK(rig, 0.05, 0.5); if (!rig.reload.active) setNode(rig.nodes.bolt, [0, 0, -0.05 * p]); for (let i = 0; i < 3; i++) { const o = 3 + Math.sin(rig.t * 1.4 + i * 1.3) * 2.2 + k * (14 + i * 7); setNode(rig.nodes[`clL${i}`], null, [0, 0, o]); setNode(rig.nodes[`clR${i}`], null, [0, 0, -o]); } glowLevel(rig, 'g_blue', 0.3 + Math.sin(rig.t * 1.2) * 0.12 + k * 1.8); } }; })(),
  });
}
