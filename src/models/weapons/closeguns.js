// Hand-built SMGs, shotguns and the Rampart LMG. One builder per gun, each with its own body plan and moving part.
// Gun space: grip axis through origin, barrel +Z, +Y up, shooter's left = +X.
import { box, sbox, cylZ, cylX, cylY, latheZ, profile, plan, section, fillet, xf, torusZ, sphere, hose, rod, coil } from './kit.js';
import { topRail, reflexSight, hazardBand } from './parts.js';
import { setNode, cycleK, glowLevel, glowMix } from './common.js';
import { GunBuilder, D2R, TAU, SIDES, clamp01, ammoK, ease1, foregrip, inlay, bolts, plates, plate, label, ring, round, shell, grips, swap, finish, screen, SCREEN, stackMag, pumpAction, breakReload, holdShells, UNDER } from './bespoke.js';

const port = (b, x, y, z, l = 0.05, h = 0.016) => { b.add('body', 'dark', xf(box(0.002, h, l, 0.002), [-x, y, z])); b.node('bolt', 'body', [-x - 0.0006, y, z]); b.add('bolt', 'chrome', xf(box(0.0024, h - 0.005, l - 0.007, 0.001), [0, 0, 0])); };
const sideHandle = (b, x, y, z, l = 0.07) => { b.add('body', 'dark', xf(box(0.002, 0.007, l, 0.002), [x, y, z - l / 2 + 0.012])); b.node('charge', 'body', [x, y, z]); b.add('charge', 'steelLight', xf(box(0.008, 0.007, 0.014, 0.002), [0.003, 0, 0])); b.add('charge', 'black', xf(cylX(0.0045, 0.014, 12), [0.012, 0, 0])); return { node: 'charge', nodes: ['bolt'], pull: [0, 0, -0.045], hand: [x + 0.018, y, z], handR: [0, 0, 80] }; };
const cycle = (rig, tr = 0.036, a = 0.025, r = 0.035) => { if (!rig.reload.active) setNode(rig.nodes.bolt, [0, 0, -tr * cycleK(rig, a, r)]); };

// ===================================================================== SMG-22 Wasp
// Striped abdomen behind, needle sting in front, and four clear wings that blur while it fires.
export function buildWasp() {
  const b = new GunBuilder('smg_wasp');
  const Y = 0.078;
  // thorax
  b.add('body', 'black', plate([[-0.05, 0.044], [-0.062, 0.076], [-0.04, 0.1], [0.12, 0.104], [0.175, 0.094], [0.175, 0.062], [0.132, 0.052], [0.128, 0.026], [0.062, 0.026], [0.056, 0.042]], 0.034, 0.008, 0.009));
  plates(b, 'body', 'yellow', [[-0.036, 0.062], [-0.024, 0.092], [0.05, 0.094], [0.07, 0.078], [0.05, 0.062]], 0.0175, 0.0026); port(b, 0.0182, 0.084, 0.11, 0.044); const bolt = sideHandle(b, 0.0178, 0.088, 0.13, 0.06);
  // abdomen: teardrop with stripes, narrow waist
  b.add('body', 'black', xf(cylZ(0.009, 0.009, 0.05, 16), [0, 0.077, -0.07]));
  const R = (u) => 0.012 + 0.0175 * Math.pow(Math.sin(Math.PI * Math.pow(u, 0.8)), 0.8); for (let i = 0; i < 9; i++) { const u0 = i / 9, u1 = (i + 1) / 9, r0 = i === 8 ? 0.011 : R(u1), r1 = R(u0); b.add('body', i % 2 ? 'yellow' : 'black', xf(latheZ([[r0 * 0.7, -0.0205], [r0, -0.018], [(r0 + r1) / 2 + 0.0008, -0.009], [r1, -0.001], [r1 * 0.8, 0.001]], 26), [0, 0.077 - u0 * u0 * 0.028, -0.092 - i * 0.0185], [-6 - i * 1.6, 0, 0])); }
  b.add('body', 'rubber', plate([[-0.252, 0.084], [-0.274, 0.078], [-0.282, 0.0], [-0.258, -0.004]], 0.034, 0.008, 0.008));
  // wings
  for (const [sd, s] of [['L', 1], ['R', -1]]) for (let i = 0; i < 2; i++) { const n = `w${sd}${i}`, L = i ? 0.085 : 0.115; b.node(n, 'body', [s * 0.013, 0.1, 0.012 - i * 0.022]); const P = [[0, 0.004], [L * 0.45, 0.008 - L * 0.15], [L, -L * 0.62], [L * 0.86, -L * 0.8], [L * 0.4, -L * 0.52], [0, -0.008]].map(([x, z]) => [s * x, z]); b.add(n, 'glass', plan(fillet(P, [0.001, 0.03, 0.012, 0.014, 0.03, 0.001]), 0.0008, 0.0002)); b.add(n, 'black', rod([0, 0, 0.002], [s * L * 0.94, 0, -L * 0.62], 0.0011, 5)); b.add(n, 'black', rod([0, 0, -0.002], [s * L * 0.7, 0, -L * 0.66], 0.0008, 5)); b.add(n, 'black', rod([s * L * 0.4, 0, -L * 0.25], [s * L * 0.46, 0, -L * 0.5], 0.0007, 4)); }
  // head: big compound eyes either side of the barrel, then the sting
  b.add('body', 'black', xf(latheZ([[0.018, 0], [0.0225, 0.01], [0.021, 0.05], [0.0135, 0.075], [0.009, 0.08]], 24), [0, Y, 0.17])); for (const s of SIDES) { b.add('body', 'red', xf(sphere(0.0125, 20, 14), [s * 0.0165, Y + 0.008, 0.205], null, [0.62, 1, 1.5])); b.add('body', 'black', hose([[s * 0.006, Y + 0.018, 0.232], [s * 0.014, Y + 0.026, 0.256], [s * 0.02, Y + 0.02, 0.288]], 0.0013, 14, 5)); }
  b.add('body', 'steel', xf(latheZ([[0.0085, 0], [0.0078, 0.04], [0.0058, 0.11], [0.0045, 0.112]], 18), [0, Y, 0.245])); b.add('body', 'steelLight', profile(fillet([[0.25, Y - 0.006], [0.3, Y - 0.0095], [0.392, Y - 0.0205], [0.31, Y - 0.017], [0.25, Y - 0.0125]], [0.002, 0.02, 0, 0.02, 0.002]), 0.005, 0.0018)); for (let i = 0; i < 4; i++) b.add('body', 'yellow', xf(ring(0.0098 - i * 0.0005, 0.007, 0.005, 20), [0, Y, 0.258 + i * 0.013]));
  // sights + magazine
  topRail(b, 'body', 0.02, 0.15, 0.108); const M = stackMag(b, { z: 0.095, len: 0.13, d: 0.036, w: 0.021, curve: 0.9, mat: 'black', base: 'yellow', open: true, r: 0.0046, rl: 0.02 });
  label(b, 0.0192, 0.078, 0.0, 0.032); grips(b, { rake: 16, z1: 0.066, cap: 'yellow' }); const ret = reflexSight(b, 'body', 0.055, 0.1085, { glow: 'g_red', w: 0.032, h: 0.031, len: 0.044 });
  b.add('body', 'black', plate([[0.16, 0.066], [0.2, 0.06], [0.196, 0.04], [0.166, 0.044]], 0.022)); const lh = foregrip(b, 0.18, 0.046, 'polymer', 0.092);
  return finish(b, {
    rake: 16, lh, sight: ret, muzzle: [0, Y, 0.362], eject: [-0.02, 0.084, 0.11], length: 0.64, ads: 0.23, pose: 'smg', decal: ['SMG-22 WASP', '9.5MM', 'SN 22-0712-W', 'SAFE  AUTO'],
    reload: (l, r) => swap({ magPos: M.MP, hold: M.hold, lhRest: l, lhRestR: r, bolt, boltTilt: [0, 8, 20] }),
    spec: { casing: 'pistol', recoil: { kick: 0.025, rise: 0.025, roll: 0.035, side: 0.02 }, flash: { color: 0xffc060, scale: 0.8 }, onUpdate(rig, dt) { cycle(rig); const f = rig.shots && rig.fireT < 0.18 ? 1 : 0; rig.wg = ease1(rig.wg || 0, f, dt * (f ? 25 : 5)); for (const [sd, s] of [['L', 1], ['R', -1]]) for (let i = 0; i < 2; i++) setNode(rig.nodes[`w${sd}${i}`], null, [0, 0, s * (-38 - i * 9 + rig.wg * (18 + Math.sin(rig.t * 170 + i * 2) * 20) + Math.sin(rig.t * 1.8 + i) * 1.5)]); } },
  });
}

// ===================================================================== PDW-9 Locust
// Ammo rides in a long clear cassette along the spine; the stock is a pair of cocked hind legs that take the recoil.
export function buildLocust() {
  const b = new GunBuilder('pdw_locust');
  const Y = 0.078;
  b.add('body', 'tan', plate([[-0.1, 0.05], [-0.115, 0.08], [-0.09, 0.098], [0.19, 0.098], [0.225, 0.086], [0.22, 0.064], [0.16, 0.05], [0.07, 0.042], [-0.04, 0.042]], 0.038, [0.01, 0.014, 0.01, 0.01, 0.008, 0.01, 0.02, 0.01, 0.01], 0.01)); plates(b, 'body', 'olive', [[-0.085, 0.062], [-0.078, 0.088], [0.03, 0.09], [0.05, 0.074], [0.03, 0.06]], 0.0194, 0.003); for (const s of SIDES) for (let i = 0; i < 5; i++) b.add('body', 'black', xf(box(0.002, 0.02, 0.005, 0.0008), [s * 0.0192, 0.078, 0.082 + i * 0.013], [-20, 0, 0]));
  b.add('body', 'dark', xf(box(0.002, 0.014, 0.04, 0.002), [-0.0198, 0.082, 0.15])); b.node('bolt', 'body', [-0.0204, 0.082, 0.15]); b.add('bolt', 'chrome', xf(box(0.0024, 0.009, 0.034, 0.001), [0, 0, 0]));
  // spine cassette (magazine) lying on top
  const MP = [0, 0.111, 0.045];
  for (const [z, h] of [[-0.108, 0.026], [0.198, 0.022]]) b.add('body', 'olive', xf(section(fillet([[-0.016, 0], [0.016, 0], [0.013, h], [-0.013, h]], 0.004), 0.022, 0.003), [0, 0.094, z - 0.011]));
  b.node('mag', 'body', MP); b.add('mag', 'black', xf(box(0.027, 0.005, 0.27, 0.0015), [0, -0.0095, 0])); b.add('mag', 'glass', xf(box(0.026, 0.021, 0.262, 0.004, 2), [0, 0.0015, 0])); for (const z of [-0.128, -0.045, 0.045, 0.128]) b.add('mag', 'black', xf(box(0.0285, 0.024, 0.008, 0.002), [0, 0.0015, z])); for (let i = 0; i < 27; i++) round(b, 'mag', [i % 2 ? -0.0105 : -0.0085, 0.0005, -0.121 + i * 0.0092], 0.0038, 0.0135, [0, 90, 0], 'copper');
  // mantled head and barrel
  b.add('body', 'olive', xf(latheZ([[0.02, 0], [0.0235, 0.006], [0.0225, 0.035], [0.016, 0.058], [0.01, 0.06]], 24), [0, Y, 0.212], null, [0.92, 1, 1])); for (const s of SIDES) b.add('body', 'g_amber', xf(sphere(0.0062, 14, 10), [s * 0.0178, Y + 0.008, 0.238], null, [0.6, 1, 1.3])); b.add('body', 'steel', xf(cylZ(0.0078, 0.0078, 0.08, 16), [0, Y, 0.3])); b.add('body', 'black', xf(latheZ([[0.009, 0], [0.0135, 0.004], [0.0135, 0.034], [0.0105, 0.04], [0.006, 0.04]], 20), [0, Y, 0.322])); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const a = j * TAU / 4 + TAU / 8; b.add('body', 'dark', xf(box(0.002, 0.006, 0.005, 0.0006), [Math.cos(a) * 0.0132, Y + Math.sin(a) * 0.0132, 0.332 + i * 0.009], [0, 0, a / D2R])); }
  // hind-leg stock: thigh up and back, shin down; flexes with recoil
  for (const [sd, s] of [['L', 1], ['R', -1]]) { b.node(`th${sd}`, 'body', [s * 0.021, 0.066, -0.06]); b.add(`th${sd}`, 'olive', profile(fillet([[0.012, 0.01], [-0.04, 0.03], [-0.15, 0.056], [-0.16, 0.044], [-0.07, 0.0], [0.006, -0.012]], [0.006, 0.03, 0.006, 0.006, 0.04, 0.008]), 0.011, 0.004)); for (let i = 0; i < 4; i++) b.add(`th${sd}`, 'tan', xf(box(0.013, 0.003, 0.02, 0.001), [0, 0.015 + i * 0.0085, -0.045 - i * 0.022], [48, 0, 0])); b.add(`th${sd}`, 'steelLight', xf(cylX(0.009, 0.014, 16), [0, 0, 0])); b.add(`th${sd}`, 'steelLight', xf(cylX(0.0065, 0.013, 14), [0, 0.049, -0.151])); }
  b.node('shin', 'body', [0, 0.115, -0.211]); for (const s of SIDES) { b.add('shin', 'black', rod([s * 0.021, 0, 0], [s * 0.017, -0.112, -0.05], 0.0042, 9)); for (let i = 0; i < 5; i++) b.add('shin', 'steelLight', xf(cylZ(0.0002, 0.0016, 0.009, 5), [s * 0.0195, -0.028 - i * 0.016, -0.0165 - i * 0.0072], [205, 0, 0])); } b.add('shin', 'rubber', profile(fillet([[-0.012, 0.004], [-0.034, 0.0], [-0.074, -0.112], [-0.05, -0.12]], 0.007), 0.044, 0.008));
  label(b, 0.0212, 0.076, -0.03, 0.034); screen(b, 0.0205, 0.057, -0.075); grips(b, { rake: 15, mat: 'tanGrip', cap: 'olive' }); b.add('body', 'black', plate([[0.15, 0.058], [0.206, 0.066], [0.2, 0.044], [0.156, 0.042]], 0.024)); const lh = foregrip(b, 0.178, 0.046, 'polymer', 0.094);
  // raised sight on two bows straddling the cassette
  for (const z of [0.022, 0.058]) b.add('body', 'black', xf(section(fillet([[-0.0205, 0], [0.0205, 0], [0.0205, 0.04], [-0.0205, 0.04]], 0.005), 0.007, 0.001, [fillet([[-0.0163, -0.002], [0.0163, -0.002], [0.0163, 0.035], [-0.0163, 0.035]], 0.003).reverse()]), [0, 0.09, z - 0.0035])); b.add('body', 'black', xf(box(0.03, 0.005, 0.056, 0.0015), [0, 0.1312, 0.04])); const ret = reflexSight(b, 'body', 0.04, 0.133, { glow: 'g_amber', w: 0.034, h: 0.032, len: 0.05 });
  return finish(b, {
    rake: 15, lh, sight: ret, muzzle: [0, Y, 0.366], eject: [-0.022, 0.082, 0.15], length: 0.66, ads: 0.23, pose: 'smg', decal: ['PDW-9 LOCUST', '5.7 AP', 'SN 09-5150-L', 'SAFE  AUTO'],
    // the cassette slides out forwards under the sight bows, a full one slides back in
    reload: (l, r) => swap({ magPos: MP, hold: [0.012, 0.012, 0.11], holdR: [0, 0, 78], out: [0.1, -0.22, 0.34], pouch: [0.16, -0.36, 0.12], pre: [0, 0.004, 0.27], preR: [0, 0, 0], dropTumble: [50, 20, 0], tilt: [4, 12, -18], tiltP: [-0.05, 0.03, -0.02], lhRest: l, lhRestR: r }),
    spec: { display: SCREEN, casing: 'pistol', recoil: { kick: 0.022, rise: 0.022, roll: 0.025, side: 0.014 }, flash: { color: 0xffc060, scale: 0.8 }, onUpdate(rig) { cycle(rig, 0.028); const k = cycleK(rig, 0.02, 0.07); setNode(rig.nodes.thL, null, [k * 3.5, 0, 0]); setNode(rig.nodes.thR, null, [k * 3.5, 0, 0]); setNode(rig.nodes.shin, [0, -0.007 * k, 0.003 * k], [-k * 5, 0, 0]); } },
  });
}

// ===================================================================== SMG-31 Buzzsaw
// Workshop murder tool: a real toothed blade spins around the barrel, belt-driven from an open motor on the side.
export function buildBuzzsaw() {
  const b = new GunBuilder('smg_buzzsaw');
  const Y = 0.082, ZB = 0.268;
  b.add('body', 'yellow', plate([[-0.08, 0.046], [-0.09, 0.1], [-0.06, 0.112], [0.11, 0.112], [0.17, 0.1], [0.17, 0.064], [0.134, 0.054], [0.13, 0.026], [0.062, 0.026], [0.056, 0.042]], 0.04, 0.008, 0.009)); plates(b, 'body', 'black', [[-0.075, 0.06], [-0.074, 0.076], [0.15, 0.076], [0.15, 0.068], [0.12, 0.058]], 0.0204, 0.003); port(b, 0.0214, 0.094, 0.115, 0.044);
  hazardBand(b, 'body', [0.0206, 0.096, -0.045], [0.002, 0.018, 0.05]);
  b.add('body', 'steel', xf(cylZ(0.0085, 0.0095, 0.26, 18), [0, Y, 0.27])); b.add('body', 'steel', xf(ring(0.026, 0.009, 0.05, 28, 0.004), [0, Y, 0.195])); for (let i = 0; i < 4; i++) b.add('body', 'g_heat', xf(ring(0.0268, 0.02, 0.0035, 28), [0, Y, 0.18 + i * 0.01]));
  // blade
  b.node('blade', 'body', [0, Y, ZB]); const T = 22, tooth = []; for (let i = 0; i < T; i++) { const a = i * TAU / T, d = TAU / T; tooth.push([Math.cos(a) * 0.043, Math.sin(a) * 0.043], [Math.cos(a + d * 0.12) * 0.0515, Math.sin(a + d * 0.12) * 0.0515], [Math.cos(a + d * 0.55) * 0.0455, Math.sin(a + d * 0.55) * 0.0455]); }
  const slots = [0, 1, 2, 3, 4].map((k) => { const a = k * TAU / 5, p = (r, d) => [Math.cos(a + d) * r, Math.sin(a + d) * r]; return [p(0.024, 0), p(0.037, 0.18), p(0.037, 0.62), p(0.024, 0.5)].reverse(); }); b.add('blade', 'chrome', xf(section(tooth, 0.0026, 0.0004, slots), [0, 0, -0.0013])); b.add('blade', 'steel', cylZ(0.0205, 0.0205, 0.012, 26)); b.add('blade', 'black', xf(cylZ(0.0145, 0.0145, 0.024, 22), [0, 0, -0.012])); for (let i = 0; i < 5; i++) { const a = i * TAU / 5; b.add('blade', 'black', xf(cylZ(0.0024, 0.0024, 0.0145, 8), [Math.cos(a) * 0.0165, Math.sin(a) * 0.0165, 0])); }
  // guard: a half hood over the lower blade on two struts
  b.add('body', 'yellow', xf(section([...Array.from({ length: 17 }, (_, i) => { const a = Math.PI * (1.02 + i / 16 * 0.96); return [Math.cos(a) * 0.0585, Math.sin(a) * 0.0585]; }), ...Array.from({ length: 17 }, (_, i) => { const a = Math.PI * (1.98 - i / 16 * 0.96); return [Math.cos(a) * 0.0545, Math.sin(a) * 0.0545]; })], 0.024, 0.0014), [0, Y, ZB - 0.012])); b.add('body', 'black', plate([[0.16, 0.06], [0.2, 0.046], [0.262, 0.026], [0.28, 0.026], [0.28, 0.02], [0.2, 0.028], [0.16, 0.044]], 0.02)); 
  // side motor, pulley and belt (left)
  b.add('body', 'black', xf(latheZ([[0.006, -0.036], [0.0165, -0.034], [0.0185, -0.028], [0.0185, 0.024], [0.015, 0.03], [0.006, 0.031]], 24), [0.041, 0.083, 0.115])); for (let i = 0; i < 8; i++) { const a = i * TAU / 8; b.add('body', 'copper', xf(box(0.003, 0.0026, 0.034, 0.0008), [0.041 + Math.cos(a) * 0.0186, 0.083 + Math.sin(a) * 0.0186, 0.112], [0, 0, a / D2R])); } b.add('body', 'black', xf(box(0.012, 0.022, 0.05, 0.003), [0.0255, 0.083, 0.115]));
  b.node('pulley', 'body', [0.041, 0.083, 0.158]); b.add('pulley', 'steelLight', latheZ([[0.004, -0.008], [0.0125, -0.007], [0.0105, -0.003], [0.0105, 0.003], [0.0125, 0.007], [0.004, 0.008]], 20)); b.add('pulley', 'red', xf(box(0.02, 0.003, 0.0168, 0.0006), [0, 0, 0])); b.add('body', 'steel', xf(cylZ(0.0032, 0.0032, 0.036, 10), [0.041, 0.083, 0.155]));
  b.node('hub', 'body', [0, Y, 0.158 + 0.066]); b.add('hub', 'steelLight', cylZ(0.0165, 0.0165, 0.012, 24)); for (const sy of [1, -1]) b.add('body', 'rubber', rod([0.041, 0.083 + sy * 0.0115, 0.158], [0.004, Y + sy * 0.017, 0.224], 0.0021, 6));
  // wire stock + pad
  for (const s of SIDES) b.add('body', 'steel', hose([[s * 0.021, 0.082, -0.05], [s * 0.021, 0.08, -0.16], [s * 0.02, 0.076, -0.236], [s * 0.016, 0.05, -0.246], [s * 0.012, 0.0, -0.246]], 0.0044, 40, 8)); b.add('body', 'rubber', plate([[-0.236, 0.094], [-0.256, 0.09], [-0.264, -0.012], [-0.24, -0.014]], 0.05, 0.007, 0.008)); b.add('body', 'red', xf(cylX(0.0052, 0.05, 12), [0, 0.08, -0.17]));
  topRail(b, 'body', -0.03, 0.12, 0.118); const M = stackMag(b, { z: 0.096, len: 0.15, d: 0.042, w: 0.024, curve: 0, mat: 'black', base: 'red', open: true, r: 0.0048, rl: 0.024 });
  label(b, 0.0222, 0.067, 0.01, 0.034); grips(b, { rake: 16, z1: 0.066, cap: 'red' }); const lh = foregrip(b, 0.196, 0.032, 'polymer', 0.098); const ret = reflexSight(b, 'body', 0.035, 0.1185, { glow: 'g_amber', body: 'yellow', w: 0.036 });
  return finish(b, {
    rake: 16, lh, sight: ret, muzzle: [0, Y, 0.406], eject: [-0.024, 0.094, 0.115], length: 0.68, ads: 0.23, pose: 'smg', decal: ['SMG-31 BUZZSAW', 'E-DRIVE 9.5', 'SN 31-0001-Z', 'SAFE  SPIN', '! BLADE', '  SPINS'],
    reload: (l, r) => swap({ magPos: M.MP, hold: M.hold, lhRest: l, lhRestR: r }),
    spec: { casing: 'pistol', recoil: { kick: 0.02, rise: 0.018, roll: 0.03, side: 0.018, shake: 0.004 }, flash: { color: 0xffc060, scale: 0.8 }, glows: ['g_heat'], onUpdate(rig, dt, s) { cycle(rig, 0.03, 0.015, 0.02); const sp = s.spin || 0; rig.ba = ((rig.ba || 0) + dt * (0.4 + sp * 46)) % (TAU * 10); if (rig.nodes.blade) rig.nodes.blade.rotation.z = -rig.ba; if (rig.nodes.hub) rig.nodes.hub.rotation.z = -rig.ba; if (rig.nodes.pulley) rig.nodes.pulley.rotation.z = -rig.ba * 1.5; const f = rig.shots && rig.fireT < 0.1; rig.hot = clamp01((rig.hot || 0) + dt * (f ? 0.35 : -0.25)); glowMix(rig, 'g_heat', 0.07 + rig.hot * rig.hot * 3.4, 1, 0.22, 0.03, 1); rig.off.p.x += Math.sin(rig.t * 110) * 0.0005 * sp; } },
  });
}

// ===================================================================== SG-2 Coachman
// Coach gun with two flared brass horns for muzzles, tall rabbit-ear hammers, engraved locks and a shell cuff.
export function buildCoachman() {
  const b = new GunBuilder('sg_coachman');
  const Y = 0.074, B = 0.0125, X = 0.0142, L = 0.5, HZ = 0.07, HY = 0.038, rake = 20;
  b.add('body', 'steelLight', plate([[-0.05, 0.04], [-0.055, Y + 0.008], [-0.03, Y + 0.018], [0.07, Y + 0.018], [0.07, 0.046], [0.03, 0.034], [0.0, 0.036]], 0.048, [0.008, 0.014, 0.01, 0.002, 0.005, 0.006, 0.006], 0.006));
  // sidelocks with brass scrolls
  plates(b, 'body', 'steel', [[-0.062, 0.05], [-0.056, 0.076], [0.0, 0.084], [0.05, 0.078], [0.054, 0.056], [0.0, 0.046]], 0.0252, 0.0036, 0.01); for (const s of SIDES) { for (const [z, y, r, a] of [[-0.036, 0.063, 0.0075, 0], [-0.012, 0.066, 0.01, 120], [0.018, 0.066, 0.0085, 220], [0.038, 0.066, 0.005, 60]]) { const P = Array.from({ length: 12 }, (_, i) => { const u = i / 11, t = a * D2R + u * 7, q = r * (1 - u * 0.85); return [0, y + Math.sin(t) * q, z + Math.cos(t) * q]; }); b.add('body', 'brass', xf(hose(P, 0.0009, 40, 5), [s * 0.0274, 0, 0])); } b.add('body', 'brass', xf(cylX(0.0034, 0.003, 12), [s * 0.0272, 0.052, -0.045])); }
  b.add('body', 'steel', xf(box(0.009, 0.004, 0.034, 0.0015), [0, Y + 0.0185, -0.016], [0, 16, 0]));
  for (const [n, s] of [['hamL', 1], ['hamR', -1]]) { b.node(n, 'body', [s * 0.0165, Y + 0.008, -0.03]); b.add(n, 'steel', hose([[0, -0.002, 0.002], [s * 0.002, 0.014, -0.006], [s * 0.003, 0.026, -0.002], [s * 0.004, 0.036, -0.013], [s * 0.005, 0.0405, -0.023]], 0.0034, 22, 8)); b.add(n, 'steel', xf(box(0.007, 0.008, 0.014, 0.002), [s * 0.0024, 0.0225, 0.006])); b.add(n, 'brass', xf(sphere(0.0042, 12, 8), [s * 0.005, 0.0415, -0.024])); }
  // stock with checkered wrist, cuff of spare shells
  b.add('body', 'wood', plate([[-0.045, Y + 0.012], [-0.13, Y + 0.004], [-0.36, Y - 0.006], [-0.372, Y - 0.118], [-0.34, Y - 0.128], [-0.16, Y - 0.06], [-0.06, Y - 0.036]], 0.04, [0.004, 0.05, 0.01, 0.01, 0.014, 0.05, 0.02], 0.011)); b.add('body', 'brass', plate([[-0.36, Y - 0.002], [-0.374, Y - 0.006], [-0.386, Y - 0.122], [-0.368, Y - 0.13]], 0.043, 0.006, 0.006)); b.add('body', 'black', plate([[-0.2, Y + 0.0025], [-0.31, Y - 0.0025], [-0.314, Y - 0.102], [-0.2, Y - 0.064]], 0.0425, 0.006, 0.009)); for (let i = 0; i < 4; i++) { shell(b, 'body', [0.0275, Y - 0.052, -0.222 - i * 0.024], 0.0088, 0.05, [-90, 0, 0]); } b.add('body', 'black', xf(box(0.008, 0.014, 0.1, 0.002), [0.0305, Y - 0.026, -0.258])); b.add('body', 'brass', xf(cylX(0.003, 0.004, 10), [0.0222, Y - 0.004, -0.208]));
  // barrels
  b.node('barrels', 'body', [0, HY, HZ]);
  for (const s of SIDES) { b.addG('barrels', 'steel', xf(latheZ([[B + 0.0014, 0], [B + 0.0014, 0.03], [B, 0.06], [B - 0.0006, L - 0.09]], 24), [s * X, Y, 0.072])); b.addG('barrels', 'brass', xf(latheZ([[B - 0.001, 0], [B + 0.002, 0.003], [B + 0.0005, 0.02], [B + 0.002, 0.05], [B + 0.0068, 0.082], [B + 0.0118, 0.1], [B + 0.0118, 0.1025], [B + 0.0085, 0.102], [B - 0.001, 0.07], [B - 0.004, 0.03], [B - 0.004, 0.02]], 30), [s * (X + 0.001), Y, 0.072 + L - 0.1], [0, s * 2.4, 0])); b.addG('barrels', 'dark', xf(cylZ(B - 0.003, B - 0.003, 0.002, 18), [s * X, Y, 0.072 + L - 0.06])); shell(b, 'barrels', [s * X, Y - HY, 0.0005], 0.0088, 0.05); }
  b.addG('barrels', 'steel', xf(box(0.011, 0.007, L - 0.1, 0.002), [0, Y + B - 0.0015, 0.072 + (L - 0.1) / 2])); for (let i = 0; i < 15; i++) b.addG('barrels', 'dark', xf(sbox(0.0075, 0.0006, 0.002), [0, Y + B + 0.0022, 0.09 + i * 0.022])); b.addG('barrels', 'brass', xf(sphere(0.003, 12, 10), [0, 0.1005, 0.465])); b.addG('barrels', 'steel', xf(box(0.003, 0.012, 0.006, 0.0008), [0, 0.0935, 0.465])); b.addG('barrels', 'brass', xf(section(fillet([[-0.0305, -0.0165], [0.0305, -0.0165], [0.0305, 0.0165], [-0.0305, 0.0165]], 0.014), 0.008, 0.001), [0, Y, 0.34]));
  b.addG('barrels', 'wood', plate([[0.082, 0.036], [0.082, Y - 0.008], [0.29, Y - 0.006], [0.306, Y - 0.013], [0.28, 0.046], [0.12, 0.032]], 0.05, [0.004, 0.002, 0.002, 0.006, 0.03, 0.016], 0.01)); b.addG('barrels', 'brass', xf(sphere(0.0125, 18, 12), [0, 0.0595, 0.297], null, [1.7, 0.75, 1.1]));
  for (let i = 0; i < 5; i++) for (const s of SIDES) for (const r of [38, -38]) b.addG('barrels', 'dark', xf(sbox(0.0008, 0.024, 0.0011), [s * 0.0252, 0.054, 0.14 + i * 0.024], [r, 0, 0]));
  b.node('vm_shells', 'body', [0, 0, 0]); for (const s of SIDES) shell(b, 'vm_shells', [s * X, 0, -0.03], 0.0088, 0.056);
  label(b, 0.0272, 0.054, 0.01, 0.026); grips(b, { rake, mat: 'wood', guard: 'brass', z1: 0.078, cap: 'brass' }); const lh = [0, 0.042, 0.18];
  return finish(b, {
    rake, lh, lhR: UNDER, under: [0.0295, 0.026], sight: [0, 0.102, -0.03], muzzle: [X, Y, 0.58], eject: [0, Y, 0.08], length: 0.96, ads: 0.27, decal: ['SG-2 COACHMAN', '12 GA SXS', 'SN 02-1885-C'],
    reload: (l, r) => breakReload({ hinge: [HY, HZ], open: 34, breech: [0, Y, 0.072], lhRest: l, lhRestR: r, casings: 2 }),
    spec: { hip: [0.24, -0.25, -0.5], hipRot: [4, 14, -4], casing: 'shell', casingOnFire: false, ejectDir: [0.7, 1.3, -0.5], recoil: { kick: 0.08, rise: 0.12, roll: 0.04, side: 0.02 }, recoilK: 150, flash: { color: 0xffa040, scale: 1.9 }, onInit: holdShells, onUpdate(rig, dt, s) { const n = rig.reload.active ? 2 : s.ammo ?? 2; rig.muzzle.position.x = n >= 2 ? -X : X; setNode(rig.nodes.hamR, null, [n < 2 ? 30 : 0, 0, 0]); setNode(rig.nodes.hamL, null, [n < 1 ? 30 : 0, 0, 0]); if (!rig.reload.active && rig.nodes.vm_shells) rig.nodes.vm_shells.visible = false; } },
  });
}

// ===================================================================== SG-7 Warthog
// Boar: broad snout with nostrils, two ivory tusks round the muzzle, a mane of bristles, angry little eyes.
export function buildWarthog() {
  const b = new GunBuilder('sg_warthog');
  const Y = 0.092;
  b.add('body', 'olive', plate([[-0.09, 0.046], [-0.1, 0.112], [-0.06, 0.13], [0.18, 0.132], [0.27, 0.122], [0.33, 0.118], [0.34, 0.07], [0.27, 0.056], [0.196, 0.048], [0.188, 0.018], [0.084, 0.018], [0.078, 0.044]], 0.052, [0.008, 0.014, 0.014, 0.03, 0.03, 0.008, 0.01, 0.03, 0.01, 0.004, 0.004, 0.006], 0.013));
  plates(b, 'body', 'black', [[-0.075, 0.064], [-0.064, 0.112], [0.06, 0.114], [0.036, 0.064]], 0.0264, 0.003); port(b, 0.0274, 0.106, 0.12, 0.062, 0.02); const bolt = sideHandle(b, 0.0272, 0.11, 0.15, 0.08);
  // brow + eyes
  for (const s of SIDES) { b.add('body', 'black', xf(profile(fillet([[0.205, 0.112], [0.255, 0.105], [0.262, 0.114], [0.215, 0.125]], 0.004), 0.01, 0.003), [s * 0.0265, 0, 0])); b.add('body', 'g_red', xf(sphere(0.0042, 12, 8), [s * 0.0272, 0.1045, 0.243])); for (const [y, z, r] of [[0.078, 0.225, 0.0062], [0.086, 0.285, 0.0048], [0.072, 0.262, 0.004]]) b.add('body', 'olive', xf(sphere(r, 12, 8), [s * 0.0262, y, z], null, [0.6, 1, 1])); b.add('body', 'olive', xf(plan(fillet([[s * 0.0, 0.0], [s * 0.03, -0.026], [s * 0.022, 0.012]], [0.002, 0.003, 0.006]), 0.006, 0.002), [s * 0.022, 0.121, 0.185], [0, 0, s * 28])); }
  // snout disc with barrel as one of three holes
  b.add('body', 'black', xf(section(Array.from({ length: 22 }, (_, i) => [Math.cos(i * TAU / 22) * 0.036, Math.sin(i * TAU / 22) * 0.03]), 0.034, 0.006, []), [0, Y, 0.34])); b.add('body', 'steel', xf(ring(0.0175, 0.0115, 0.05, 28, 0.003), [0, Y, 0.385])); b.add('body', 'dark', xf(cylZ(0.0118, 0.0118, 0.002, 18), [0, Y, 0.402])); for (const s of SIDES) b.add('body', 'dark', xf(sphere(0.0062, 14, 10), [s * 0.0258, Y + 0.004, 0.377], null, [0.8, 1.2, 0.7])); for (let i = 0; i < 3; i++) b.add('body', 'dark', xf(sbox(0.034 - i * 0.004, 0.0012, 0.0014), [0, Y + 0.0205 + i * 0.0032, 0.379 - i * 0.0008]));
  // tusks: big outer pair, small inner pair
  for (const s of SIDES) { const H = [[s * 0.032, 0.07, 0.332], [s * 0.05, 0.058, 0.362], [s * 0.056, 0.066, 0.4], [s * 0.049, 0.092, 0.424], [s * 0.038, 0.114, 0.424]]; for (let i = 0; i < 64; i++) { const u = i / 63, k = u * 4, j = Math.min(3, Math.floor(k)), f = k - j, c = (d) => { const P = (n) => H[Math.max(0, Math.min(4, n))][d], a = P(j - 1), e = P(j), g = P(j + 1), h = P(j + 2); return 0.5 * (2 * e + (g - a) * f + (2 * a - 5 * e + 4 * g - h) * f * f + (3 * e - a - 3 * g + h) * f * f * f); }; b.add('body', 'ceramic', xf(sphere(0.0108 * Math.pow(1 - u, 0.8) + 0.0006, 12, 8), [c(0), c(1), c(2)])); } b.add('body', 'steel', xf(ring(0.012, 0.006, 0.01, 20).rotateY(s * 0.95), [s * 0.0345, 0.0675, 0.338])); }
  // mane: rows of quills along the back, they bristle on firing
  for (let k = 0; k < 2; k++) { b.node(`mane${k}`, 'body', [0, 0.131, 0.135 - k * 0.02]); for (let i = 0; i < 7; i++) for (let j = -1; j <= 1; j++) { if ((i + k) % 2 && j) continue; const h = 0.015 + (i % 3) * 0.002; b.add(`mane${k}`, 'black', xf(cylZ(0.0003, 0.0019, h, 5), [j * 0.0066, h * 0.24, 0.05 - i * 0.012 - k * 0.006], [-150, j * 14, 0])); } }
  b.add('body', 'black', xf(box(0.026, 0.006, 0.11, 0.002), [0, 0.1325, 0.13]));
  inlay(b, -0.052, 0.13, -0.008, 0.1303, 0.028, { n: 4 }); inlay(b, -0.3, 0.1218, -0.12, 0.1186, 0.024, { n: 8, t: 0.006 });
  // shell box mag with windows
  const MP = [0, 0.03, 0.136]; b.node('mag', 'body', MP); b.add('mag', 'black', profile(fillet([[-0.044, 0.02], [0.044, 0.02], [0.05, -0.1], [-0.038, -0.104]], 0.005), 0.034, 0.002, [fillet([[-0.034, -0.008], [0.034, -0.008], [0.038, -0.086], [-0.028, -0.088]], 0.005).reverse()])); for (let i = 0; i < 4; i++) shell(b, 'mag', [0, -0.018 - i * 0.02, -0.03 + i * 0.001], 0.0094, 0.06); b.add('mag', 'olive', profile(fillet([[-0.044, -0.098], [0.056, -0.094], [0.058, -0.114], [-0.042, -0.118]], 0.005), 0.04, 0.005));
  // stock: hoof
  b.add('body', 'olive', plate([[-0.09, 0.118], [-0.31, 0.122], [-0.33, 0.0], [-0.28, -0.006], [-0.23, 0.036], [-0.09, 0.058]], 0.044, [0.008, 0.012, 0.012, 0.014, 0.04, 0.008], 0.011)); b.add('body', 'rubber', plate([[-0.306, 0.128], [-0.342, 0.122], [-0.356, -0.004], [-0.312, -0.012]], 0.052, 0.01, 0.011)); for (const s of SIDES) for (let i = 0; i < 3; i++) b.add('body', 'dark', xf(box(0.002, 0.004, 0.09, 0.001), [s * 0.022, 0.102 - i * 0.014, -0.2]));
  label(b, 0.0285, 0.088, -0.01, 0.04); screen(b, 0.0275, 0.058, -0.055); grips(b, { rake: 15, cap: 'olive', z1: 0.076 }); b.add('body', 'black', plate([[0.225, 0.06], [0.31, 0.062], [0.3, 0.036], [0.235, 0.036]], 0.026)); const lh = foregrip(b, 0.268, 0.042, 'polymer', 0.1); const ret = reflexSight(b, 'body', 0.025, 0.1315, { glow: 'g_red', w: 0.042, h: 0.036, body: 'olive' });
  return finish(b, {
    rake: 15, lh, sight: ret, muzzle: [0, Y, 0.414], eject: [-0.03, 0.106, 0.12], length: 0.78, ads: 0.21, pose: 'heavy', accent: '#ff5030', decal: ['SG-7 WARTHOG', '12 GA AUTO', 'SN 07-2121-W'],
    reload: (l, r) => swap({ magPos: MP, hold: [0, -0.068, 0.003], lhRest: l, lhRestR: r, bolt, boltTilt: [0, 8, 20] }),
    spec: { display: SCREEN, casing: 'shell', recoil: { kick: 0.07, rise: 0.08, roll: 0.035, side: 0.02 }, recoilK: 170, flash: { color: 0xffa040, scale: 1.5 }, onUpdate(rig) { cycle(rig, 0.046, 0.035, 0.07); const k = cycleK(rig, 0.05, 0.4); setNode(rig.nodes.mane0, null, [k * 7, 0, 0]); setNode(rig.nodes.mane1, null, [k * 10, 0, 0]); } },
  });
}

// ===================================================================== SG-9 Mauler
// Bear: a paw-shaped pump with five steel claws, claw-slashed receiver, and a sledgehammer head for a muzzle.
export function buildMauler() {
  const b = new GunBuilder('sg_mauler');
  const Y = 0.088, TY = 0.056;
  b.add('body', 'black', plate([[-0.08, 0.044], [-0.09, 0.1], [-0.05, 0.118], [0.17, 0.118], [0.19, 0.108], [0.19, 0.038], [0.1, 0.034]], 0.046, [0.01, 0.014, 0.014, 0.01, 0.006, 0.006, 0.02], 0.012)); for (const s of SIDES) for (let i = 0; i < 4; i++) b.add('body', 'orange', xf(profile(fillet([[0, 0.022], [0.0035, 0.008], [0.0015, -0.026], [-0.0025, -0.006]], [0, 0.01, 0, 0.01]), 0.0022, 0.0004), [s * 0.0232, 0.08 - Math.abs(i - 1.5) * 0.002, 0.052 + i * 0.013], [26, 0, 0]));
  b.add('body', 'dark', xf(box(0.002, 0.022, 0.07, 0.002), [-0.0234, 0.094, 0.09])); b.add('body', 'dark', xf(box(0.026, 0.003, 0.076, 0.002), [0, 0.0355, 0.112])); bolts(b, 'body', 0.0232, [[0.058, -0.06], [0.1, -0.06], [0.054, 0.16]], 0.0034);
  // thick barrel over tube, bands, hammer head
  b.add('body', 'steel', xf(cylZ(0.0142, 0.0152, 0.4, 22), [0, Y, 0.38])); b.add('body', 'steel', xf(cylZ(0.0122, 0.0122, 0.32, 20), [0, TY, 0.35])); b.add('body', 'steelLight', xf(latheZ([[0.0138, 0], [0.0138, 0.02], [0.009, 0.026], [0.0001, 0.027]], 20), [0, TY, 0.498])); b.add('body', 'black', xf(section(fillet([[-0.017, -0.047], [0.017, -0.047], [0.018, 0.016], [-0.018, 0.016]], 0.008), 0.02, 0.003), [0, Y, 0.478]));
  b.add('body', 'steelLight', xf(section(fillet([[-0.029, -0.025], [0.029, -0.025], [0.029, 0.025], [-0.029, 0.025]], 0.008), 0.05, 0.005, [Array.from({ length: 18 }, (_, i) => [Math.cos(-i * TAU / 18) * 0.0105, Math.sin(-i * TAU / 18) * 0.0105])]), [0, Y, 0.565])); b.add('body', 'black', xf(section(fillet([[-0.024, -0.021], [0.024, -0.021], [0.024, 0.021], [-0.024, 0.021]], 0.006), 0.02, 0.003), [0, Y, 0.55])); b.add('body', 'black', xf(section(fillet([[-0.032, -0.028], [0.032, -0.028], [0.032, 0.028], [-0.032, 0.028]], 0.008), 0.012, 0.004, [Array.from({ length: 18 }, (_, i) => [Math.cos(-i * TAU / 18) * 0.0112, Math.sin(-i * TAU / 18) * 0.0112])]), [0, Y, 0.605])); for (const s of SIDES) for (let i = 0; i < 2; i++) b.add('body', 'dark', xf(box(0.003, 0.03, 0.008, 0.001), [s * 0.029, Y, 0.58 + i * 0.014])); b.add('body', 'dark', xf(cylZ(0.0108, 0.0108, 0.002, 18), [0, Y, 0.585]));
  // paw pump
  b.node('pump', 'body', [0, 0, 0]); const pz = 0.31; b.add('pump', 'polymer', xf(section(fillet([[-0.026, -0.024], [0.026, -0.024], [0.029, 0.004], [0.02, 0.0165], [-0.02, 0.0165], [-0.029, 0.004]], 0.01), 0.14, 0.007), [0, TY - 0.002, pz - 0.07])); for (let i = 0; i < 6; i++) b.add('pump', 'rubber', xf(section(fillet([[-0.0275, -0.0255], [0.0275, -0.0255], [0.0305, 0.004], [-0.0305, 0.004]], 0.01), 0.009, 0.002), [0, TY - 0.002, pz - 0.062 + i * 0.0185])); for (const s of SIDES) b.add('pump', 'steel', xf(box(0.004, 0.007, 0.11, 0.0015), [s * 0.0165, TY + 0.018, pz - 0.115]));
  for (let i = 0; i < 5; i++) { const x = (i - 2) * 0.0112, y = TY - 0.012 - (2 - Math.abs(i - 2)) * 0.0042; b.add('pump', 'chrome', xf(profile(fillet([[0, 0.006], [0.022, 0.0065], [0.044, -0.001], [0.058, -0.017], [0.036, -0.0085], [0.0, -0.005]], [0.003, 0.012, 0.014, 0, 0.014, 0.003]), 0.0068, 0.0025), [x, y, pz + 0.064], [0, (i - 2) * 5, 0])); b.add('pump', 'polymer', xf(sphere(0.0075, 12, 10), [x, y + 0.001, pz + 0.066])); }
  // stock, furred with ribs
  b.add('body', 'polymer', plate([[-0.075, 0.108], [-0.32, 0.104], [-0.336, -0.022], [-0.29, -0.028], [-0.18, 0.03], [-0.075, 0.05]], 0.044, [0.008, 0.012, 0.012, 0.014, 0.05, 0.008], 0.012)); for (const s of SIDES) for (let i = 0; i < 5; i++) b.add('body', 'black', xf(box(0.003, 0.004, 0.12 - i * 0.012, 0.0014), [s * 0.0222, 0.09 - i * 0.015, -0.24 - i * 0.006], [-3, 0, 0])); b.add('body', 'rubber', plate([[-0.314, 0.112], [-0.346, 0.106], [-0.362, -0.026], [-0.322, -0.034]], 0.05, 0.009, 0.011)); 
  topRail(b, 'body', -0.02, 0.17, 0.124); b.add('body', 'black', xf(box(0.008, 0.02, 0.014, 0.002), [0, Y + 0.022, 0.48])); b.add('body', 'black', xf(box(0.003, 0.016, 0.004, 0.0006), [0, 0.1245, 0.48])); b.add('body', 'g_tritium', xf(sphere(0.0024, 10, 8), [0, 0.1348, 0.478])); // front blade
  b.add('body', 'black', xf(box(0.026, 0.008, 0.02, 0.002), [0, 0.128, 0.01])); for (const s of SIDES) b.add('body', 'black', xf(box(0.0075, 0.013, 0.006, 0.0012), [s * 0.0086, 0.134, 0.01])); for (const s of SIDES) b.add('body', 'g_tritium', xf(sphere(0.0012, 8, 6), [s * 0.0076, 0.135, 0.0064]));
  label(b, 0.0236, 0.064, -0.03, 0.04); grips(b, { rake: 16 });
  const P = pumpAction(b, { port: [0, 0.018, 0.1], mat: 'shellGreen', T: 0.34 }); const lh = [0, TY - 0.004, pz - 0.01];
  return finish(b, {
    rake: 16, lh, lhNode: 'pump', lhR: UNDER, under: [0.0295, 0.0255], sight: [0, 0.1345, 0.01], muzzle: [0, Y, 0.625], eject: [-0.026, 0.094, 0.09], length: 0.98, ads: 0.25, decal: ['SG-9 MAULER', '12 GA SLUG', 'SN 09-0450-M', 'SAFE  FIRE'],
    spec: { ...P, recoil: { kick: 0.1, rise: 0.14, roll: 0.04, side: 0.02 }, recoilK: 150, flash: { color: 0xffa040, scale: 1.5 } },
  });
}

// ===================================================================== SG-12I Dragonbreath
// Dragon: scaled neck, horned head whose jaw drops as it spits, an ember that never goes out in its throat.
export function buildDragon() {
  const b = new GunBuilder('sg_dragon');
  const Y = 0.09, TY = 0.057;
  b.add('body', 'steel', plate([[-0.08, 0.044], [-0.092, 0.102], [-0.05, 0.119], [0.17, 0.119], [0.186, 0.108], [0.186, 0.038], [0.1, 0.034]], 0.042, [0.01, 0.014, 0.014, 0.01, 0.006, 0.006, 0.02], 0.011)); for (const s of SIDES) { b.add('body', 'brass', xf(hose([[0, 0.066, -0.07], [0, 0.098, -0.04], [0, 0.066, 0.0], [0, 0.098, 0.04], [0, 0.07, 0.08], [0, 0.092, 0.11], [0, 0.082, 0.14]], 0.0019, 60, 6), [s * 0.0212, 0, 0], null, [0.7, 1, 1])); b.add('body', 'g_heat', xf(sphere(0.0036, 12, 8), [s * 0.0212, 0.082, 0.142])); }
  b.add('body', 'dark', xf(box(0.002, 0.02, 0.066, 0.002), [-0.0224, 0.106, 0.09])); b.add('body', 'dark', xf(box(0.026, 0.003, 0.074, 0.002), [0, 0.0355, 0.112]));
  // scaled barrel over a brass tube
  b.add('body', 'steel', xf(cylZ(0.0135, 0.0145, 0.34, 22), [0, Y, 0.35])); for (let i = 0; i < 10; i++) for (let j = 0; j < 7; j++) { const a = (j - 3) * 0.44 + (i % 2) * 0.22 + Math.PI / 2; b.add('body', (i + j) % 3 ? 'red' : 'shellRed', xf(sphere(0.0092, 10, 6), [Math.cos(a) * 0.0138, Y + Math.sin(a) * 0.0138, 0.21 + i * 0.0285], [12, 0, a / D2R - 90], [0.72, 0.28, 1.9])); }
  b.add('body', 'brass', xf(cylZ(0.0118, 0.0118, 0.3, 20), [0, TY, 0.335])); b.add('body', 'brass', xf(latheZ([[0.0135, 0], [0.0135, 0.016], [0.008, 0.024], [0.0001, 0.025]], 20), [0, TY, 0.47]));
  // spines down the neck
  for (let i = 0; i < 8; i++) b.add('body', 'brass', xf(profile([[0.012, 0], [-0.004, 0.0145 - i * 0.0004], [-0.008, 0]], 0.0035, 0.0009), [0, Y + 0.0155, 0.225 + i * 0.032]));
  // head
  b.add('body', 'red', plate([[0.485, Y - 0.002], [0.485, Y + 0.022], [0.52, Y + 0.034], [0.56, Y + 0.03], [0.6, Y + 0.02], [0.642, Y + 0.021], [0.652, Y + 0.01], [0.64, Y + 0.004]], 0.044, [0.004, 0.01, 0.014, 0.02, 0.02, 0.006, 0.006, 0.002], 0.01)); b.add('body', 'steel', xf(ring(0.0172, 0.0112, 0.12, 24, 0.002), [0, Y, 0.54])); b.add('body', 'g_heat', xf(ring(0.0113, 0.006, 0.1, 20, 0.001), [0, Y, 0.543])); b.add('body', 'g_heat', xf(cylZ(0.009, 0.009, 0.002, 16), [0, Y, 0.59]));
  for (const s of SIDES) { b.add('body', 'g_amber', xf(sphere(0.0045, 14, 10), [s * 0.0208, Y + 0.0205, 0.55], null, [0.6, 0.8, 1.5])); b.add('body', 'dark', xf(sphere(0.002, 8, 6), [s * 0.0232, Y + 0.0205, 0.553], null, [0.5, 1.9, 0.6])); b.add('body', 'red', xf(profile(fillet([[0.53, Y + 0.025], [0.566, Y + 0.022], [0.57, Y + 0.0285], [0.535, Y + 0.034]], 0.002), 0.007, 0.002), [s * 0.0195, 0, 0])); const H = Array.from({ length: 16 }, (_, i) => { const u = i / 15; return [[s * (0.0135 + u * 0.013 - u * u * 0.004), Y + 0.028 + u * 0.018 - u * u * 0.004, 0.515 - u * 0.082], 0.0062 * (1 - u) + 0.0004]; }); for (const [p, r] of H) b.add('body', 'brass', xf(sphere(r, 12, 8), p)); b.add('body', 'dark', xf(sphere(0.0026, 10, 8), [s * 0.0085, Y + 0.021, 0.642], null, [1, 0.7, 1.2])); b.add('body', 'brass', hose([[s * 0.02, Y + 0.008, 0.632], [s * 0.031, Y + 0.004, 0.62], [s * 0.037, Y + 0.01, 0.585]], 0.0012, 14, 5)); for (let i = 0; i < 5; i++) b.add('body', 'ceramic', xf(cylZ(0.0002, i ? 0.0025 : 0.0034, i ? 0.009 : 0.015, 6), [s * (0.0172 - (i ? 0 : 0.003)), Y - (i ? 0.002 : 0.004), 0.638 - i * 0.017], [90, 0, 0])); }
  b.node('jaw', 'body', [0, Y - 0.014, 0.5]); b.addG('jaw', 'red', plate([[0.495, Y - 0.008], [0.495, Y - 0.026], [0.54, Y - 0.032], [0.6, Y - 0.028], [0.632, Y - 0.018], [0.628, Y - 0.0125], [0.56, Y - 0.0165]], 0.036, [0.004, 0.008, 0.02, 0.02, 0.005, 0.002, 0.01], 0.007)); for (const s of SIDES) for (let i = 0; i < 4; i++) b.addG('jaw', 'ceramic', xf(cylZ(0.0002, i ? 0.0022 : 0.003, i ? 0.008 : 0.012, 6), [s * (0.0132 - (i ? 0 : 0.002)), Y - 0.01, 0.62 - i * 0.017], [-90, 0, 0])); for (let i = 0; i < 3; i++) b.addG('jaw', 'brass', xf(profile([[0.01, 0], [-0.004, -0.011], [-0.007, 0]], 0.003, 0.0008), [0, Y - 0.0305, 0.53 + i * 0.022]));
  // wooden pump and stock
  b.node('pump', 'body', [0, 0, 0]); const pz = 0.3; b.add('pump', 'wood', xf(latheZ([[0.0165, -0.066], [0.0225, -0.06], [0.0235, -0.02], [0.0215, 0.02], [0.0235, 0.056], [0.017, 0.066]], 26), [0, TY - 0.003, pz])); for (let i = 0; i < 7; i++) b.add('pump', 'dark', xf(torusZ(0.0225, 0.0011, 26, 5), [0, TY - 0.003, pz - 0.042 + i * 0.014])); for (const z of [-0.062, 0.062]) b.add('pump', 'brass', xf(ring(0.0196, 0.014, 0.007, 24), [0, TY - 0.003, pz + z])); for (const s of SIDES) b.add('pump', 'steel', xf(box(0.004, 0.006, 0.1, 0.0015), [s * 0.0135, TY + 0.0155, pz - 0.1]));
  b.add('body', 'wood', plate([[-0.075, 0.104], [-0.16, 0.096], [-0.32, 0.104], [-0.336, -0.014], [-0.3, -0.024], [-0.2, 0.026], [-0.075, 0.05]], 0.042, [0.006, 0.05, 0.012, 0.012, 0.014, 0.05, 0.008], 0.012)); b.add('body', 'brass', plate([[-0.318, 0.11], [-0.336, 0.106], [-0.353, -0.02], [-0.33, -0.028]], 0.046, 0.007, 0.009)); b.add('body', 'black', xf(box(0.04, 0.03, 0.082, 0.004), [0.002, 0.062, -0.222], [0, 0, 0])); for (let i = 0; i < 3; i++) shell(b, 'body', [0.0295, 0.036, -0.195 - i * 0.024], 0.0092, 0.052, [-90, 0, 0], 'orange'); b.add('body', 'black', xf(box(0.01, 0.014, 0.078, 0.002), [0.0322, 0.062, -0.22]));
  topRail(b, 'body', -0.03, 0.17, 0.125); label(b, 0.0214, 0.054, 0.0, 0.034); grips(b, { rake: 17, mat: 'wood', guard: 'brass', cap: 'brass' }); const ret = reflexSight(b, 'body', 0.05, 0.1255, { glow: 'g_reticle' });
  const P = pumpAction(b, { port: [0, 0.018, 0.1], mat: 'orange', T: 0.34, extra(rig, dt) { const k = cycleK(rig, 0.03, 0.55); setNode(rig.nodes.jaw, null, [3 + k * 24 + Math.sin(rig.t * 1.5) * 1.2, 0, 0]); glowMix(rig, 'g_heat', 0.55 + k * 3 + Math.sin(rig.t * 9) * 0.07 + Math.sin(rig.t * 23) * 0.05, 1, 0.24, 0.03, 1); } }); const lh = [0, TY - 0.005, pz];
  return finish(b, {
    rake: 17, lh, lhNode: 'pump', lhR: UNDER, under: [0.0235, 0.0235], sight: ret, muzzle: [0, Y, 0.665], eject: [-0.025, 0.1, 0.09], length: 1.0, ads: 0.2, accent: '#ff8030', decal: ['SG-12I DRAGONBREATH', '12 GA INCENDIARY', 'SN 12-6666-D', 'SAFE  FIRE', '! INCENDIARY', '  AMMO'],
    spec: { ...P, glows: ['g_heat'], recoil: { kick: 0.1, rise: 0.14, roll: 0.04, side: 0.02 }, recoilK: 150, flash: { color: 0xff7020, scale: 1.9 } },
  });
}

// ===================================================================== SG-30 Hydra
// Three heads on three necks: the barrels bite in turn while an open-faced drum of shells turns below.
export function buildHydra() {
  const b = new GunBuilder('sg_hydra');
  const Y = 0.096;
  b.add('body', 'black', plate([[-0.1, 0.046], [-0.11, 0.12], [-0.07, 0.138], [0.16, 0.138], [0.21, 0.126], [0.21, 0.064], [0.17, 0.05], [-0.02, 0.046]], 0.058, [0.01, 0.014, 0.014, 0.02, 0.01, 0.012, 0.01, 0.01], 0.013)); plates(b, 'body', 'olive', [[-0.085, 0.066], [-0.07, 0.12], [0.06, 0.122], [0.1, 0.096], [0.06, 0.066]], 0.0292, 0.004); bolts(b, 'body', 0.0316, [[0.11, -0.06], [0.078, -0.07], [0.11, 0.054], [0.078, 0.054]], 0.0034); port(b, 0.03, 0.112, 0.13, 0.06, 0.02);
  b.add('body', 'steel', xf(ring(0.045, 0.012, 0.026, 34, 0.004), [0, Y, 0.215]));
  const V = [[0, 0.0245], [-0.0235, -0.0145], [0.0235, -0.0145]];
  V.forEach(([x, y], i) => {
    const n = `head${i}`; b.node(n, 'body', [x, Y + y, 0.225]); const o = 1.18;
    for (let k = 0; k < 9; k++) { const u = k / 8, bow = Math.sin(u * Math.PI) * 0.007; b.add(n, k % 2 ? 'black' : 'olive', xf(latheZ([[0.0115, -0.009], [0.0152 - u * 0.0012, -0.006], [0.0152 - u * 0.0012, 0.006], [0.0115, 0.009]], 20), [x * 0.28 * bow / 0.007, y * 0.28 * bow / 0.007, 0.012 + k * 0.0158])); }
    // head: hooded crest over a bored snout
    const a = Math.atan2(y, x) / D2R - 90; b.add(n, 'olive', xf(profile(fillet([[0.14, -0.012], [0.138, 0.012], [0.16, 0.0205], [0.206, 0.0145], [0.232, 0.011], [0.232, 0.0045], [0.19, -0.001]], [0.004, 0.006, 0.012, 0.02, 0.003, 0.002, 0.01]), 0.03, 0.007), [0, 0, 0], [0, 0, a])); b.add(n, 'steel', xf(latheZ([[0.0125, 0], [0.0135, 0.03], [0.0125, 0.08], [0.0085, 0.08], [0.0085, 0.05]], 22), [0, 0, 0.144])); b.add(n, 'dark', xf(cylZ(0.0086, 0.0086, 0.002, 16), [0, 0, 0.2]));
    for (const s of SIDES) { const c = Math.cos(a * D2R), q = Math.sin(a * D2R), P = (px, py) => [px * c - py * q, px * q + py * c]; const e = P(s * 0.0132, 0.0105); b.add(n, 'g_green', xf(sphere(0.0032, 10, 8), [e[0], e[1], 0.182])); const f = P(s * 0.0092, -0.0015); b.add(n, 'ceramic', xf(cylZ(0.0002, 0.0024, 0.015, 6), [f[0], f[1], 0.232], [0, 0, 0])); const cr = P(s * 0.012, 0.018); b.add(n, 'olive', rod([cr[0], cr[1], 0.158], [cr[0] * o + (cr[0] - x * 0) * 0.35, cr[1] * o + cr[1] * 0.25, 0.128], 0.0024, 6)); }
  });
  b.add('body', 'steel', xf(cylZ(0.006, 0.006, 0.17, 12), [0, Y, 0.3])); 
  // drum
  const MP = [0, 0.032, 0.132], DY = -0.055; b.node('mag', 'body', MP); b.add('mag', 'black', xf(box(0.036, 0.03, 0.062, 0.004), [0, 0.0, 0])); for (const s of SIDES) b.add('mag', 'olive', xf(ring(0.064, 0.05, 0.012, 40, 0.003).rotateY(Math.PI / 2), [s * 0.027, DY, 0])); b.add('mag', 'black', xf(ring(0.0625, 0.056, 0.05, 40).rotateY(Math.PI / 2), [0, DY, 0]));
  b.node('rotor', 'mag', [0, DY, 0]); b.add('rotor', 'steel', xf(cylX(0.014, 0.066, 22), [0, 0, 0])); for (let i = 0; i < 10; i++) { const a = i * TAU / 10; shell(b, 'rotor', [-0.029, Math.cos(a) * 0.041, Math.sin(a) * 0.041], 0.0098, 0.057, [0, 90, 0]); } for (let i = 0; i < 5; i++) { const a = (i + 0.5) * TAU / 5; for (const s of SIDES) b.add('rotor', 'steel', rod([s * 0.031, Math.cos(a) * 0.012, Math.sin(a) * 0.012], [s * 0.031, Math.cos(a) * 0.05, Math.sin(a) * 0.05], 0.0028, 6)); }
  // stock
  b.add('body', 'black', xf(cylZ(0.019, 0.019, 0.09, 20), [0, 0.092, -0.13])); b.add('body', 'olive', plate([[-0.14, 0.124], [-0.32, 0.126], [-0.336, 0.0], [-0.292, -0.004], [-0.23, 0.044], [-0.14, 0.062]], 0.046, 0.01, 0.011, [[[-0.22, 0.082], [-0.29, 0.086], [-0.294, 0.04], [-0.262, 0.058]]])); b.add('body', 'rubber', plate([[-0.314, 0.132], [-0.348, 0.126], [-0.362, -0.004], [-0.322, -0.01]], 0.052, 0.009, 0.011));
  topRail(b, 'body', -0.06, 0.15, 0.144); label(b, 0.0317, 0.09, -0.03, 0.04); screen(b, 0.0312, 0.108, 0.115); grips(b, { rake: 14, z1: 0.066, cap: 'olive' }); b.add('body', 'black', plate([[0.2, 0.066], [0.3, 0.062], [0.3, 0.05], [0.26, 0.04], [0.2, 0.05]], 0.026)); const lh = foregrip(b, 0.272, 0.046, 'polymer', 0.108); const ret = reflexSight(b, 'body', 0.03, 0.1445, { glow: 'g_green', w: 0.042, h: 0.036, len: 0.06, body: 'olive' });
  return finish(b, {
    rake: 14, lh, sight: ret, muzzle: [0, Y + 0.024, 0.475], eject: [-0.034, 0.112, 0.13], length: 0.84, ads: 0.22, pose: 'heavy', accent: '#9aff60', decal: ['SG-30 HYDRA', '12 GA DRUM', 'SN 30-3030-H'],
    reload: (l, r) => swap({ magPos: MP, hold: [0, DY - 0.066, 0], holdR: UNDER, out: [0, -0.36, 0.02], pouch: [0.16, -0.34, 0.1], pre: [0, -0.06, 0], preR: [0, 0, 0], lhRest: l, lhRestR: r }),
    spec: { display: SCREEN, casing: 'shell', recoil: { kick: 0.06, rise: 0.06, roll: 0.035, side: 0.022 }, recoilK: 180, flash: { color: 0xffa040, scale: 1.5 }, onUpdate(rig, dt) { cycle(rig, 0.045, 0.03, 0.06); const h = ((rig.shots || 1) - 1) % 3, k = cycleK(rig, 0.03, 0.16); if (rig.muzzle) rig.muzzle.position.set(V[h][0], Y + V[h][1], 0.475); for (let i = 0; i < 3; i++) { const w = rig.t * 1.3 + i * 2.1; setNode(rig.nodes[`head${i}`], [0, 0, i === h ? 0.022 * k : -0.004 * k], [Math.sin(w) * 1.1, Math.cos(w * 0.8) * 1.1, 0]); } rig.dr = ease1(rig.dr || 0, (rig.shots || 0) * 36, dt * 16); setNode(rig.nodes.rotor, null, [rig.dr, 0, 0]); } },
  });
}

// ===================================================================== LMG-60 Rampart
// Fortress gun: brickwork armour, finned water-jacket barrel, and a visible belt that climbs into the feed as it fires.
export function buildRampart() {
  const b = new GunBuilder('lmg_rampart');
  const Y = 0.1;
  b.add('body', 'steel', plate([[-0.12, 0.048], [-0.13, 0.126], [-0.1, 0.142], [0.2, 0.142], [0.215, 0.13], [0.215, 0.06], [0.18, 0.048]], 0.06, 0.007, 0.01)); // brick courses
  for (const s of SIDES) for (let r = 0; r < 3; r++) for (let i = 0; i < 5; i++) { const w = 0.044, z = -0.088 + i * 0.048 + (r % 2) * 0.022; if (s > 0 && z > 0.06 && r > 0) continue; if (z > 0.18) continue; b.add('body', (i + r) % 4 === 1 ? 'tan' : 'olive', xf(box(0.005, 0.0195, w, 0.002), [s * 0.0312, 0.066 + r * 0.0222, z])); }
  // top cover with hinge and latch
  b.add('body', 'olive', plate([[-0.06, 0.138], [-0.05, 0.154], [0.17, 0.154], [0.186, 0.138]], 0.05, 0.007, 0.006)); b.add('body', 'steelLight', xf(cylX(0.0055, 0.056, 14), [0, 0.144, 0.188])); b.add('body', 'black', xf(box(0.02, 0.006, 0.026, 0.002), [0, 0.155, -0.045]));
  // jacket: square-finned radiator, then barrel
  b.add('body', 'steel', xf(cylZ(0.0245, 0.0245, 0.24, 26), [0, Y, 0.335])); for (let i = 0; i < 13; i++) b.add('body', i % 4 === 3 ? 'olive' : 'steelLight', xf(section(fillet([[-0.034, -0.033], [0.034, -0.033], [0.034, 0.033], [-0.034, 0.033]], 0.009), 0.0062, 0.0012), [0, Y, 0.226 + i * 0.0175])); b.add('body', 'g_heat', xf(cylZ(0.0252, 0.0252, 0.2, 24, true), [0, Y, 0.335]));
  b.add('body', 'black', xf(ring(0.03, 0.012, 0.022, 28, 0.004), [0, Y, 0.468])); b.node('barrel', 'body', [0, Y, 0.47]); b.add('barrel', 'steel', xf(cylZ(0.0115, 0.0125, 0.15, 20), [0, 0, 0.07])); b.add('barrel', 'black', xf(latheZ([[0.0125, 0], [0.018, 0.006], [0.02, 0.03], [0.0245, 0.068], [0.021, 0.07], [0.0095, 0.03]], 26), [0, 0, 0.13])); for (let i = 0; i < 6; i++) { const a = i * TAU / 6; b.add('barrel', 'dark', xf(box(0.002, 0.007, 0.024, 0.001), [Math.cos(a) * 0.0195, Math.sin(a) * 0.0195, 0.156], [0, 0, a / D2R])); }
  b.add('body', 'rubber', hose([[-0.028, Y - 0.028, 0.44], [-0.046, Y - 0.05, 0.4], [-0.05, 0.036, 0.28], [-0.036, 0.05, 0.19]], 0.0056, 30, 8));
  // spare barrel on the right shoulder
  b.add('body', 'steel', xf(cylZ(0.0075, 0.0085, 0.26, 16), [-0.044, 0.128, 0.09])); b.add('body', 'black', xf(cylZ(0.0115, 0.0115, 0.03, 16), [-0.044, 0.128, 0.23])); for (const z of [0.0, 0.16]) b.add('body', 'black', xf(box(0.024, 0.02, 0.014, 0.003), [-0.037, 0.126, z]));
  // ammo crate (mag) on the left with a live belt
  const MP = [0.062, 0.05, 0.12]; b.node('mag', 'body', MP); b.add('body', 'black', xf(box(0.018, 0.02, 0.1, 0.003), [0.036, 0.052, 0.12]));
  b.add('mag', 'olive', xf(box(0.052, 0.088, 0.108, 0.005, 2), [0.004, -0.056, 0])); for (const s of [-1, 1]) b.add('mag', 'olive', xf(box(0.056, 0.006, 0.112, 0.002), [0.004, -0.056 + s * 0.026, 0])); b.add('mag', 'black', xf(box(0.056, 0.01, 0.112, 0.003), [0.004, -0.0105, 0])); b.add('mag', 'steelLight', xf(box(0.004, 0.02, 0.022, 0.001), [0.032, -0.02, 0])); b.add('mag', 'hazard', xf(box(0.0535, 0.01, 0.1085, 0.001), [0.004, -0.09, 0]));
  b.node('belt', 'mag', [0, 0, 0]); const link = (u) => { const a = u * Math.PI * 0.62; return [0.012 - 0.0 - (1 - Math.cos(a)) * 0.03, -0.008 + Math.sin(a) * 0.052 + u * 0.012, a / D2R]; }; for (let i = 0; i < 9; i++) { const [x, y, r] = link(i / 8); round(b, 'belt', [x, y, -0.03], 0.0052, 0.036, [0, 0, r]); b.add('belt', 'black', xf(box(0.0125, 0.0085, 0.006, 0.002), [x, y, -0.014], [0, 0, r + 90])); b.add('belt', 'black', xf(box(0.0125, 0.0085, 0.006, 0.002), [x, y, -0.001], [0, 0, r + 90])); }
  b.add('body', 'black', xf(box(0.014, 0.02, 0.064, 0.003), [0.034, 0.118, 0.105])); 
  // charging handle right side, bipod, stock
  port(b, 0.0345, 0.121, 0.03, 0.05, 0.014); for (const s of SIDES) { b.add('body', 'black', rod([s * 0.018, Y - 0.04, 0.462], [s * 0.03, Y - 0.052, 0.27], 0.0056, 10)); b.add('body', 'rubber', xf(box(0.018, 0.012, 0.022, 0.004), [s * 0.03, Y - 0.052, 0.262])); } b.add('body', 'black', xf(box(0.046, 0.016, 0.022, 0.003), [0, Y - 0.036, 0.465]));
  b.add('body', 'black', xf(cylZ(0.02, 0.02, 0.07, 20), [0, 0.094, -0.15])); b.add('body', 'olive', plate([[-0.16, 0.128], [-0.34, 0.13], [-0.356, -0.004], [-0.31, -0.01], [-0.27, 0.036], [-0.16, 0.06]], 0.052, 0.01, 0.011, [[[-0.24, 0.076], [-0.315, 0.08], [-0.318, 0.032], [-0.285, 0.052]]])); b.add('body', 'rubber', plate([[-0.334, 0.136], [-0.368, 0.13], [-0.384, -0.008], [-0.344, -0.016]], 0.058, 0.009, 0.011)); b.add('body', 'tan', xf(box(0.046, 0.016, 0.1, 0.006, 2), [0, 0.138, -0.25]));
  b.add('body', 'black', hose([[-0.012, 0.15, 0.19], [-0.05, 0.166, 0.205], [-0.05, 0.168, 0.27], [-0.012, 0.136, 0.285]], 0.0062, 28, 8)); b.add('body', 'rubber', xf(cylZ(0.0092, 0.0092, 0.05, 14), [-0.0502, 0.1682, 0.238]));
  label(b, 0.0342, 0.09, 0.0, 0.044); grips(b, { rake: 13, cap: 'olive', z1: 0.08 }); b.add('body', 'black', plate([[0.2, 0.062], [0.34, 0.07], [0.34, 0.056], [0.29, 0.04], [0.2, 0.046]], 0.026)); const lh = foregrip(b, 0.29, 0.044, 'polymer', 0.108); topRail(b, 'body', -0.03, 0.15, 0.1595); const ret = reflexSight(b, 'body', 0.03, 0.16, { glow: 'g_red', w: 0.042, h: 0.036, len: 0.06, body: 'olive' });
  return finish(b, {
    rake: 13, lh, sight: ret, muzzle: [0, Y, 0.672], eject: [-0.038, 0.12, 0.03], length: 1.06, ads: 0.23, pose: 'heavy', decal: ['LMG-60 RAMPART', '6.8 BELT', 'SN 60-6006-R', 'SAFE  AUTO'],
    reload: (l, r) => swap({ magPos: MP, hold: [0.006, -0.108, 0], holdR: UNDER, out: [0.05, -0.36, 0.02], pouch: [0.16, -0.36, 0.06], pre: [0.02, -0.07, 0], preR: [0, 0, 0], tilt: [8, 10, -22], lhRest: l, lhRestR: r }),
    spec: { casing: 'rifle', recoil: { kick: 0.04, rise: 0.03, roll: 0.03, side: 0.02 }, recoilK: 260, flash: { color: 0xffa040, scale: 1.2 }, glows: ['g_heat'], onUpdate(rig, dt, s) { cycle(rig, 0.034, 0.02, 0.035); const k = cycleK(rig, 0.02, 0.05), f = rig.shots && rig.fireT < 0.15; setNode(rig.nodes.barrel, [0, 0, -0.014 * k]); if (rig.nodes.belt) { rig.nodes.belt.visible = rig.reload.active || (s.ammo ?? 1) > 0; setNode(rig.nodes.belt, [-0.002 * k, 0.0055 * k, 0], [0, 0, k * 3]); } rig.hot = clamp01((rig.hot || 0) + dt * (f ? 0.16 : -0.14)); glowMix(rig, 'g_heat', 0.05 + rig.hot * rig.hot * 3.2, 1, 0.22, 0.03, 1); } },
  });
}
