// Hand-built special weapons: Leech, Sparrow, Prism, Flakburst, Nova, Seeker, Reaper, Leviathan.
// Gun space: grip axis through origin, barrel +Z, +Y up, shooter's left = +X.
import { box, sbox, cylZ, cylX, cylY, latheZ, profile, plan, section, fillet, xf, torusZ, sphere, hose, rod, coil } from './kit.js';
import { topRail, reflexSight, hazardBand } from './parts.js';
import { buildOptic } from './forge.js';
import { setNode, cycleK, glowLevel, glowMix } from './common.js';
import { GunBuilder, D2R, TAU, SIDES, clamp01, ammoK, ease1, foregrip, inlay, bolts, plates, plate, label, ring, around, round, grips, swap, finish, UNDER } from './bespoke.js';

// ===================================================================== GL-3 Leech
// Segmented worm of a launcher: ribbed body, hooked mouth, a glass belly full of glowing adhesive rounds.
export function buildLeech() {
  const b = new GunBuilder('gl_leech');
  const Y = 0.094;
  // ribbed body: overlapping segments that swell and taper
  const seg = [[-0.27, 0.03], [-0.235, 0.036], [-0.198, 0.041], [-0.158, 0.0445], [-0.116, 0.046], [-0.074, 0.046], [-0.032, 0.0455], [0.01, 0.045], [0.052, 0.044], [0.094, 0.043]];
  seg.forEach(([z, r], i) => {
    b.add('body', i % 2 ? 'olive' : 'black', xf(latheZ([[r * 0.8, -0.004], [r * 0.95, 0], [r, 0.01], [r * 0.985, 0.03], [r * 0.86, 0.046]], 26), [0, Y - (i < 4 ? (4 - i) * 0.0045 : 0), z]));
    if (i > 1 && i < 9) for (const s of SIDES) b.add('body', 'g_green', xf(sphere(0.0032, 8, 6), [s * r * 0.93, Y - 0.014, z + 0.02]));
  });
  b.add('body', 'rubber', xf(latheZ([[0.0001, -0.03], [0.03, -0.026], [0.036, -0.012], [0.034, 0.004], [0.024, 0.012]], 24), [0, Y - 0.02, -0.285], [6, 0, 0], [1, 1.35, 1]));
  // spine plate + keel that carries the grip
  b.add('body', 'steel', plate([[-0.12, 0.134], [-0.1, 0.146], [0.12, 0.146], [0.135, 0.132]], 0.026));
  b.add('body', 'steel', plate([[-0.09, 0.036], [-0.08, 0.062], [0.13, 0.062], [0.13, 0.044], [0.07, 0.038]], 0.03));
  // mouth: bellows neck, lip and hooks
  for (let i = 0; i < 6; i++) b.add('body', i % 2 ? 'black' : 'rubber', xf(torusZ(0.031 + (i % 2) * 0.003, 0.006, 26, 7), [0, Y, 0.148 + i * 0.0115]));
  b.add('body', 'olive', xf(latheZ([[0.024, 0], [0.036, 0.004], [0.041, 0.03], [0.047, 0.062], [0.044, 0.07], [0.03, 0.066], [0.026, 0.03]], 28), [0, Y, 0.215]));
  b.add('body', 'dark', xf(cylZ(0.027, 0.027, 0.003, 22), [0, Y, 0.245]));
  b.add('body', 'g_green', xf(torusZ(0.029, 0.0022, 28, 5), [0, Y, 0.262]));
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * TAU + Math.PI / 6, n = `hook${i}`;
    b.node(n, 'body', [Math.cos(a) * 0.043, Y + Math.sin(a) * 0.043, 0.278], [0, 0, a / D2R]);
    // authored in the plane (radial X, forward Z): a claw that curls back over the bore
    b.add(n, 'steelLight', plan(fillet([[-0.005, -0.008], [0.006, -0.006], [0.009, 0.022], [0.0, 0.046], [-0.017, 0.058], [-0.007, 0.036], [-0.001, 0.02]], [0.002, 0.003, 0.012, 0.012, 0, 0.01, 0.006]), 0.009, 0.0025));
  }
  // glass belly with six floating rounds
  const MP = [0, 0.03, 0.178], BY = -0.03;
  b.add('body', 'steel', plate([[0.12, 0.062], [0.236, 0.062], [0.228, 0.03], [0.128, 0.03]], 0.034));
  b.node('mag', 'body', MP);
  b.add('mag', 'steel', xf(latheZ([[0.012, -0.066], [0.032, -0.064], [0.037, -0.056], [0.037, -0.046], [0.012, -0.046]], 26), [0, BY, 0]));
  b.add('mag', 'steel', xf(latheZ([[0.012, 0.046], [0.037, 0.046], [0.037, 0.056], [0.03, 0.066], [0.012, 0.068]], 26), [0, BY, 0]));
  b.add('mag', 'glass', xf(cylZ(0.0345, 0.0345, 0.094, 28, true), [0, BY, 0]));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + 0.78; b.add('mag', 'black', xf(cylZ(0.0028, 0.0028, 0.1, 8), [Math.cos(a) * 0.0345, BY + Math.sin(a) * 0.0345, 0])); }
  b.add('mag', 'steel', xf(box(0.02, 0.014, 0.05, 0.003), [0, 0.006, 0]));
  for (let i = 0; i < 6; i++) {
    const a = (i / 3) * TAU + (i > 2 ? 0.5 : 0);
    b.node(`goo${i}`, 'mag', [Math.cos(a) * 0.0165, BY + Math.sin(a) * 0.0165, i > 2 ? 0.023 : -0.023]);
    b.add(`goo${i}`, 'g_green', sphere(0.0115, 14, 10));
    b.add(`goo${i}`, 'black', torusZ(0.0122, 0.0016, 16, 5).rotateX(Math.PI / 2));
  }
  b.add('body', 'rubber', hose([[0.03, 0.02, 0.236], [0.05, 0.034, 0.23], [0.056, 0.07, 0.2], [0.044, 0.096, 0.16]], 0.0055, 26, 8));
  label(b, 0.0152, 0.05, -0.04, 0.045);
  grips(b, { rake: 14, cap: 'olive' });
  b.add('body', 'steel', plate([[0.24, 0.074], [0.31, 0.066], [0.3, 0.046], [0.23, 0.04]], 0.024));
  const lh = foregrip(b, 0.272, 0.048, 'polymer', 0.11);
  const ret = reflexSight(b, 'body', 0.02, 0.146, { glow: 'g_green', body: 'olive' });
  return finish(b, {
    rake: 14, lh, sight: ret, muzzle: [0, Y, 0.31], length: 0.72, ads: 0.22, pose: 'heavy', accent: '#9aff60',
    decal: ['GL-3 LEECH', '40MM ADHESIVE', 'SN 03-4040-L', 'SAFE  FIRE', '! STICKY', '  ORDNANCE'],
    reload: (lhRest, lhRestR) => swap({ magPos: MP, hold: [0, BY - 0.026, 0], holdR: UNDER, out: [0.02, -0.34, 0.02], pouch: [0.14, -0.32, 0.14], pre: [0, -0.07, 0], lhRest, lhRestR }),
    spec: {
      recoil: { kick: 0.08, rise: 0.1, roll: 0.03, side: 0.02 }, recoilK: 170, flash: { color: 0xffa040, scale: 1.3 }, glows: ['g_green'],
      onUpdate(rig, dt, s) {
        const k = cycleK(rig, 0.05, 0.3), n = rig.reload.active ? 6 : s.ammo ?? 6;
        for (let i = 0; i < 6; i++) {
          const h = rig.nodes[`hook${i}`]; if (h) h.rotation.y = h.userData.rest.r[1] + k * 0.75 + Math.sin(rig.t * 1.6 + i) * 0.05;
          const g = rig.nodes[`goo${i}`]; if (g) { g.visible = i < n; setNode(g, [0, Math.sin(rig.t * 2 + i * 1.7) * 0.0016, Math.cos(rig.t * 1.4 + i) * 0.0014]); }
        }
        glowLevel(rig, 'g_green', 0.7 + Math.sin(rig.t * 2.4) * 0.16 + k * 1.4);
      },
    },
  });
}

// ===================================================================== RL-4 Sparrow
// Shoulder pack of three missile tubes with swept wings, a tracking dish and seeker noses looking out of the front.
export function buildSparrow() {
  const b = new GunBuilder('rl_sparrow');
  const Y = 0.112, RT = 0.0305, RC = 0.036;
  // fixed breech box and spine
  b.add('body', 'olive', plate([[-0.3, 0.07], [-0.32, 0.14], [-0.28, 0.172], [0.05, 0.176], [0.075, 0.16], [0.075, 0.05], [0.05, 0.04], [-0.05, 0.04], [-0.12, 0.058]], 0.088, 0.012, 0.012));
  plates(b, 'body', 'black', [[-0.26, 0.092], [-0.26, 0.142], [-0.02, 0.146], [0.01, 0.12], [-0.02, 0.086]], 0.0445, 0.004);
  for (const s of SIDES) for (let i = 0; i < 6; i++) b.add('body', 'dark', xf(box(0.003, 0.034, 0.008, 0.001), [s * 0.0465, 0.116, -0.235 + i * 0.022], [24, 0, 0]));
  hazardBand(b, 'body', [0.0465, 0.158, 0.03], [0.002, 0.014, 0.05]);
  b.add('body', 'black', xf(section(fillet([[-0.046, -0.05], [0.046, -0.05], [0.046, 0.05], [0.02, 0.062], [-0.02, 0.062], [-0.046, 0.05]], 0.01), 0.024, 0.004), [0, Y, 0.062]));
  // rear exhaust cones
  const T = [90, 210, 330].map((d) => [Math.cos(d * D2R) * RC, Math.sin(d * D2R) * RC]);
  for (const [x, y] of T) {
    b.add('body', 'steel', xf(latheZ([[0.018, 0], [0.022, -0.02], [0.028, -0.045], [0.03, -0.05], [0.026, -0.05], [0.014, -0.01]], 22), [x * 0.94, Y + y * 0.9, -0.31]));
    b.add('body', 'g_heat', xf(cylZ(0.014, 0.014, 0.002, 16), [x * 0.94, Y + y * 0.9, -0.325]));
  }
  // tube pack (magazine)
  const MP = [0, Y, 0.255];
  b.node('mag', 'body', MP);
  T.forEach(([x, y], i) => {
    b.add('mag', 'olive', xf(latheZ([[RT, -0.165], [RT, 0.14], [RT + 0.0025, 0.145], [RT + 0.0025, 0.165], [RT - 0.003, 0.168], [RT - 0.004, 0.1], [0.0001, 0.098]], 26), [x, y, 0]));
    b.add('mag', 'orange', xf(ring(RT + 0.0012, RT - 0.001, 0.012, 26), [x, y, 0.122]));
    b.add('mag', 'black', xf(cylZ(RT - 0.0005, RT - 0.004, 0.008, 26), [x, y, -0.167])); b.add('mag', 'brass', xf(cylZ(0.008, 0.008, 0.004, 14), [x, y, -0.172]));
    for (const z of [-0.1, 0.02]) b.add('mag', 'black', xf(ring(RT + 0.0022, RT - 0.001, 0.009, 26), [x, y, z]));
    const n = `bird${i}`;
    b.node(n, 'mag', [x, y, 0.13]);
    b.add(n, 'white', latheZ([[0.022, -0.02], [0.022, 0.012], [0.019, 0.028], [0.012, 0.04]], 22));
    b.add(n, 'lens', latheZ([[0.012, 0.04], [0.0085, 0.046], [0.0001, 0.049]], 18));
    b.add(n, 'g_amber', xf(torusZ(0.0125, 0.0012, 20, 5), [0, 0, 0.0395]));
    for (let k = 0; k < 4; k++) b.add(n, 'black', xf(box(0.0055, 0.0016, 0.02, 0.0005), [Math.cos(k * TAU / 4 + 0.78) * 0.0245, Math.sin(k * TAU / 4 + 0.78) * 0.0245, 0.002], [0, 0, k * 90 + 45]));
  });
  b.add('mag', 'steel', xf(section(fillet([[-0.026, -0.03], [0.026, -0.03], [0.012, 0.02], [-0.012, 0.02]], 0.008), 0.3, 0.004), [0, 0, -0.15]));
  // swept wings, both sides, on hinges
  for (const [n, s] of [['wingL', 1], ['wingR', -1]]) {
    b.node(n, 'body', [s * 0.043, 0.068, -0.02]);
    let w = [[0, 0.03], [0.05, -0.05], [0.062, -0.1], [0.03, -0.075], [0.034, -0.1], [0.0, -0.06]].map(([x, z]) => [x * s, z]); if (s < 0) w = w.reverse();
    b.add(n, 'orange', plan(fillet(w, [0, 0.01, 0.003, 0.004, 0.003, 0]), 0.004, 0.0012));
    let w2 = [[0, 0.02], [0.036, -0.045], [0.0, -0.045]].map(([x, z]) => [x * s, z]); if (s < 0) w2 = w2.reverse();
    b.add(n, 'black', plan(fillet(w2, 0.003), 0.0065, 0.0016));
  }
  // tracking dish on the front left
  b.add('body', 'black', rod([0.044, 0.15, 0.055], [0.066, 0.186, 0.055], 0.005, 8));
  b.node('dish', 'body', [0.068, 0.19, 0.058]);
  b.add('dish', 'steelLight', latheZ([[0.0001, 0], [0.012, 0.0025], [0.02, 0.009], [0.0215, 0.012], [0.019, 0.0105], [0.011, 0.005], [0.0001, 0.003]], 24));
  b.add('dish', 'black', xf(cylZ(0.0014, 0.0014, 0.02, 6), [0, 0, 0.012])); b.add('dish', 'g_amber', xf(sphere(0.0028, 8, 6), [0, 0, 0.023]));
  // shoulder saddle, frame, grips
  b.add('body', 'rubber', plate([[-0.25, 0.066], [-0.1, 0.05], [-0.125, 0.028], [-0.22, 0.036]], 0.06, 0.01, 0.01));
  b.add('body', 'steel', plate([[-0.05, 0.034], [-0.04, 0.052], [0.33, 0.052], [0.345, 0.034], [0.32, 0.026], [0.07, 0.034]], 0.024));
  label(b, 0.0468, 0.07, -0.17, 0.05);
  grips(b, { rake: 12, cap: 'orange' });
  const lh = foregrip(b, 0.285, 0.03, 'polymer', 0.11);
  inlay(b, -0.25, 0.1727, -0.1, 0.1744, 0.05, { n: 7, skew: 18 }); inlay(b, -0.08, 0.1746, 0.03, 0.1757, 0.05, { mat: 'orange', vent: 'black', n: 3, t: 0.012, skew: 35 });
  // side sight (left), like a lock-on viewer
  const ox = 0.086, oy = 0.134;
  b.add('body', 'black', xf(box(0.056, 0.012, 0.05, 0.003), [0.064, oy - 0.022, 0.02]));
  b.add('body', 'steel', xf(section(fillet([[-0.021, -0.02], [0.021, -0.02], [0.021, 0.02], [-0.021, 0.02]], 0.006), 0.07, 0.002, [fillet([[-0.017, -0.016], [0.017, -0.016], [0.017, 0.016], [-0.017, 0.016]], 0.004).reverse()]), [ox, oy, -0.02]));
  b.add('body', 'lensAmber', xf(sbox(0.034, 0.032, 0.001), [ox, oy, 0.046]));
  b.add('body', 'g_amber', xf(sphere(0.0009, 6, 4), [ox, oy, 0.03]));
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) { b.add('body', 'g_amber', xf(sbox(0.004, 0.0006, 0.0004), [ox + sx * 0.008, oy + sy * 0.009, 0.03])); b.add('body', 'g_amber', xf(sbox(0.0006, 0.004, 0.0004), [ox + sx * 0.0097, oy + sy * 0.0073, 0.03])); }
  return finish(b, {
    rake: 12, lh, sight: [ox, oy, 0.03], muzzle: [0, Y + RC, 0.43], length: 0.84, ads: 0.2, pose: 'heavy', accent: '#ff8030',
    decal: ['RL-4 SPARROW', '60MM SEEKER', 'SN 04-0404-S', 'SAFE  LOCK  FIRE', '! BACKBLAST', '  DANGER'],
    reload: (lhRest, lhRestR) => swap({ magPos: MP, hold: [0.066, -0.02, 0.02], holdR: [0, 0, 80], out: [0.1, -0.28, 0.34], pouch: [0.24, -0.34, 0.24], pre: [0, 0, 0.26], preR: [0, 0, 0], dropTumble: [30, 30, 0], tilt: [6, 14, -12], tiltP: [-0.04, 0.02, -0.02], lhRest, lhRestR }),
    spec: {
      hip: [0.23, -0.27, -0.46], hipRot: [4, 12, -3], recoil: { kick: 0.09, rise: 0.08, roll: 0.03, side: 0.02 }, recoilK: 150,
      flash: { color: 0xff8030, scale: 2.0, time: 0.09 }, glows: ['g_heat', 'g_amber'],
      onUpdate(rig, dt, s) {
        const n = rig.reload.active ? (rig.reload.el / rig.reload.dur > 0.39 ? 3 : 0) : s.ammo ?? 3, k = cycleK(rig, 0.03, 0.5);
        for (let i = 0; i < 3; i++) if (rig.nodes[`bird${i}`]) rig.nodes[`bird${i}`].visible = i >= 3 - n;
        rig.wing = ease1(rig.wing || 0, k > 0.05 ? 1 : 0, dt * 9);
        setNode(rig.nodes.wingL, null, [0, 0, -34 + rig.wing * 36]); setNode(rig.nodes.wingR, null, [0, 0, 34 - rig.wing * 36]);
        setNode(rig.nodes.dish, null, [Math.sin(rig.t * 1.1) * 14, Math.sin(rig.t * 1.9) * 38, 0]);
        glowMix(rig, 'g_heat', 0.12 + k * k * 4, 1, 0.3, 0.06, 1); glowLevel(rig, 'g_amber', 0.9 + Math.max(0, Math.sin(rig.t * 6)) * 0.4);
      },
    },
  });
}

// ===================================================================== LX-4 Prism
// Open optical bench: a beam runs through a train of lenses into a big turning prism. Radiator vanes fan out with heat.
export function buildPrism() {
  const b = new GunBuilder('las_prism');
  const Y = 0.094;
  b.add('body', 'navy', plate([[-0.1, 0.044], [-0.1, 0.116], [-0.06, 0.13], [0.1, 0.13], [0.15, 0.116], [0.15, 0.07], [0.12, 0.05], [0.07, 0.044]], 0.046, 0.012, 0.009));
  plates(b, 'body', 'steelLight', [[-0.08, 0.07], [-0.072, 0.104], [0.09, 0.104], [0.128, 0.086], [0.1, 0.066]], 0.0232, 0.003);
  plates(b, 'body', 'g_red', [[-0.06, 0.0855], [-0.06, 0.0885], [0.1, 0.0885], [0.1, 0.0855]], 0.0246, 0.0016, 0.0005);
  bolts(b, 'body', 0.0246, [[0.096, -0.066], [0.075, -0.066], [0.096, 0.084], [0.074, 0.084]], 0.0024);
  // bench rails: one above, two below
  for (const [x, y] of [[0, 0.036], [-0.026, -0.022], [0.026, -0.022]]) b.add('body', 'steelLight', xf(cylZ(0.0036, 0.0036, 0.4, 10), [x, Y + y, 0.33]));
  b.add('body', 'g_red', xf(cylZ(0.0022, 0.0022, 0.34, 8), [0, Y, 0.31]));
  // lens carriers
  const carrier = (z, r) => {
    b.add('body', 'black', xf(ring(r + 0.006, r, 0.012, 30), [0, Y, z]));
    b.add('body', 'glass', xf(latheZ([[0.0001, -0.005], [r * 0.6, -0.0035], [r, 0], [r * 0.6, 0.0035], [0.0001, 0.005]], 26), [0, Y, z]));
    b.add('body', 'copper', xf(torusZ(r + 0.0005, 0.0012, 30, 5), [0, Y, z + 0.0055]));
    for (const [x, y] of [[0, 0.036], [-0.026, -0.022], [0.026, -0.022]]) b.add('body', 'black', rod([x * (r + 0.004) / 0.036, Y + y * (r + 0.004) / 0.036, z], [x, Y + y, z], 0.0036, 7));
  };
  [[0.19, 0.027], [0.3, 0.022], [0.37, 0.024], [0.43, 0.02]].forEach(([z, r]) => carrier(z, r));
  // the prism in its yoke
  b.add('body', 'black', xf(ring(0.042, 0.034, 0.012, 6, 0.002), [0, Y, 0.47]));
  b.add('body', 'black', xf(ring(0.042, 0.034, 0.012, 6, 0.002), [0, Y, 0.55]));
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + Math.PI / 6; b.add('body', 'steelLight', rod([Math.cos(a) * 0.038, Y + Math.sin(a) * 0.038, 0.466], [Math.cos(a) * 0.038, Y + Math.sin(a) * 0.038, 0.556], 0.0038, 8)); }
  b.node('prism', 'body', [0, Y, 0.51]);
  b.add('prism', 'ice', xf(cylZ(0.026, 0.026, 0.058, 3), [0, 0, 0]));
  b.add('prism', 'g_red', xf(cylZ(0.009, 0.009, 0.06, 3), [0, 0, 0], [0, 0, 60]));
  for (const z of [-0.033, 0.033]) b.add('prism', 'copper', xf(cylZ(0.012, 0.012, 0.008, 16), [0, 0, z]));
  b.add('body', 'steelLight', xf(latheZ([[0.03, 0], [0.034, 0.004], [0.022, 0.034], [0.012, 0.042], [0.008, 0.042], [0.016, 0.02]], 26), [0, Y, 0.556]));
  b.add('body', 'g_red', xf(torusZ(0.011, 0.0018, 20, 5), [0, Y, 0.598]));
  // radiator vanes: three each side behind the body, hinged at the front
  b.add('body', 'black', plate([[-0.09, 0.066], [-0.09, 0.112], [-0.29, 0.104], [-0.3, 0.05], [-0.28, 0.046], [-0.26, 0.078]], 0.016));
  for (const s of SIDES) for (let i = 0; i < 3; i++) {
    const n = `vane${s > 0 ? 'L' : 'R'}${i}`;
    b.node(n, 'body', [s * (0.011 + i * 0.0045), 0.09, -0.1]);
    b.add(n, i % 2 ? 'copper' : 'steelLight', profile(fillet([[0, 0.02], [-0.14 + i * 0.022, 0.03 - i * 0.004], [-0.17 + i * 0.022, 0.01], [-0.13 + i * 0.022, -0.02], [0, -0.02]], [0.002, 0.008, 0.006, 0.008, 0.002]), 0.0026, 0.0008));
    b.add(n, 'g_heat', xf(sbox(0.0032, 0.004, 0.09 - i * 0.015), [0, 0.004, -0.062 + i * 0.008]));
  }
  b.add('body', 'rubber', plate([[-0.284, 0.122], [-0.312, 0.118], [-0.32, -0.004], [-0.29, -0.008], [-0.284, 0.05]], 0.034, 0.008, 0.007));
  // under-slung capacitor + cable
  b.add('body', 'black', xf(latheZ([[0.006, 0], [0.015, 0.004], [0.0165, 0.03], [0.0165, 0.08], [0.013, 0.09], [0.005, 0.092]], 20), [0, 0.03, 0.1]));
  b.add('body', 'copper', xf(coil(0.0172, 0.0016, 0.045, 7), [0, 0.03, 0.12]));
  b.add('body', 'rubber', hose([[0, 0.03, 0.19], [0.012, 0.036, 0.21], [0.02, 0.052, 0.24], [0.018, 0.066, 0.3]], 0.004, 20, 7));
  b.add('body', 'black', plate([[0.2, Y - 0.026], [0.292, Y - 0.026], [0.284, Y - 0.05], [0.21, Y - 0.05]], 0.04, 0.008, 0.008));
  inlay(b, -0.052, 0.13, -0.002, 0.13, 0.026, { mat: 'steelLight', vent: 'g_heat', n: 4 }); inlay(b, 0.078, 0.13, 0.1, 0.13, 0.02, { n: 2 });
  label(b, 0.0238, 0.056, -0.05, 0.034);
  grips(b, { rake: 15, guard: 'black' });
  const ret = reflexSight(b, 'body', 0.04, 0.131, { glow: 'g_reticle', body: 'navy' });
  return finish(b, {
    rake: 15, lh: [0, Y - 0.034, 0.246], under: [0.021, 0.018], sight: ret, muzzle: [0, Y, 0.602], length: 0.94, ads: 0.22, accent: '#ff4060',
    decal: ['LX-4 PRISM', 'COHERENT 1064', 'SN 04-1064-P', 'SAFE  BEAM', '! LASER', '  CLASS 4'],
    spec: {
      recoil: { kick: 0.003, rise: 0.002, roll: 0.004, side: 0.002 }, recoilK: 320, flash: { color: 0xff3050, scale: 0.7, time: 0.08 }, glows: ['g_red', 'g_heat'],
      onUpdate(rig, dt, s) {
        const firing = rig.shots && rig.fireT < 0.15 ? 1 : 0, heat = s.heat || 0;
        rig.beam = ease1(rig.beam || 0, firing, dt * (firing ? 20 : 6)); rig.pa = ((rig.pa || 0) + dt * (25 + rig.beam * 700)) % 360; rig.vane = ease1(rig.vane || 0, heat, dt * 5);
        setNode(rig.nodes.prism, null, [0, 0, rig.pa]);
        for (let i = 0; i < 3; i++) { const o = 3 + rig.vane * (10 + i * 13); setNode(rig.nodes[`vaneL${i}`], null, [0, -o, 0]); setNode(rig.nodes[`vaneR${i}`], null, [0, o, 0]); }
        glowLevel(rig, 'g_red', 0.35 + rig.beam * 1.9 + Math.sin(rig.t * 3) * 0.05); glowMix(rig, 'g_heat', 0.08 + rig.vane * rig.vane * 3.6, 1, 0.24, 0.04, 1);
      },
    },
  });
}

// ===================================================================== FK-3 Flakburst
// Cut-down anti-air gun: splinter shield, recoiling barrel in a fat spring, funnel flash hider, side clip of shells.
export function buildFlakburst() {
  const b = new GunBuilder('fk_flakburst');
  const Y = 0.098;
  b.add('body', 'olive', plate([[-0.1, 0.044], [-0.112, 0.12], [-0.08, 0.136], [0.17, 0.136], [0.2, 0.12], [0.2, 0.058], [0.17, 0.044]], 0.064, 0.01, 0.008));
  plates(b, 'body', 'steel', [[-0.09, 0.056], [-0.09, 0.112], [0.02, 0.124], [0.02, 0.05]], 0.0325, 0.005);
  bolts(b, 'body', 0.0355, [[0.064, -0.078], [0.104, -0.078], [0.114, 0.008], [0.06, 0.008]], 0.0036);
  for (const s of SIDES) for (let i = 0; i < 4; i++) b.add('body', 'dark', xf(box(0.003, 0.03, 0.009, 0.002), [s * 0.0322, 0.106, 0.045 + i * 0.02], [-18, 0, 0]));
  // breech block that slams back
  b.add('body', 'black', xf(box(0.034, 0.03, 0.04, 0.004, 2), [0, 0.1, -0.12]));
  b.node('breech', 'body', [0, 0.106, -0.12]);
  b.add('breech', 'steelLight', xf(box(0.026, 0.026, 0.05, 0.004, 2), [0, 0, -0.012])); b.add('breech', 'red', xf(cylX(0.005, 0.05, 10), [0, 0.004, -0.024]));
  // recoiling barrel group
  b.node('barrel', 'body', [0, Y, 0.2]);
  b.add('barrel', 'steel', xf(cylZ(0.0165, 0.0185, 0.34, 22), [0, 0, 0.17]));
  b.add('barrel', 'black', xf(ring(0.026, 0.016, 0.02, 26), [0, 0, 0.225]));
  for (let i = 0; i < 3; i++) b.add('barrel', 'steelLight', xf(ring(0.0205, 0.016, 0.006, 24), [0, 0, 0.25 + i * 0.014]));
  b.add('barrel', 'steel', xf(latheZ([[0.017, 0], [0.02, 0.006], [0.022, 0.02], [0.04, 0.086], [0.0425, 0.09], [0.038, 0.09], [0.018, 0.03], [0.015, 0.03]], 30), [0, 0, 0.31]));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; b.add('barrel', 'dark', xf(box(0.002, 0.007, 0.036, 0.001), [Math.cos(a) * 0.0296, Math.sin(a) * 0.0296, 0.355], [0, 0, a / D2R])); }
  b.add('barrel', 'hazard', xf(ring(0.0436, 0.039, 0.008, 30), [0, 0, 0.398]));
  b.add('body', 'steelLight', xf(coil(0.0232, 0.0034, 0.2, 10), [0, Y, 0.205]));
  // twin hydraulic buffers below
  for (const s of SIDES) { b.add('body', 'black', xf(cylZ(0.0095, 0.0095, 0.14, 16), [s * 0.022, Y - 0.032, 0.26])); b.add('barrel', 'chrome', xf(cylZ(0.005, 0.005, 0.12, 12), [s * 0.022, -0.032, 0.165])); b.add('barrel', 'steel', xf(box(0.018, 0.02, 0.012, 0.003), [s * 0.021, -0.026, 0.225])); }
  // splinter shield: two angled armour wings with a sight notch between
  for (const s of SIDES) {
    let p = [[0.03, -0.06], [0.03, 0.03], [0.05, 0.062], [0.1, 0.05], [0.112, -0.02], [0.084, -0.07]].map(([x, y]) => [x * s, y]); if (s < 0) p = p.reverse();
    b.add('body', 'olive', xf(section(fillet(p, 0.007), 0.006, 0.0018), [0, Y, 0.206], [0, s * 16, 0]));
    b.add('body', 'black', rod([s * 0.03, Y + 0.004, 0.16], [s * 0.074, Y + 0.01, 0.19], 0.0045, 8));
    for (const [x, y] of [[0.05, 0.036], [0.092, 0.034], [0.096, -0.02], [0.05, -0.05], [0.08, -0.052]]) b.add('body', 'steelLight', xf(cylZ(0.0032, 0.0032, 0.012, 6), [s * x * 0.965, Y + y, 0.206 - x * 0.27]));
    b.add('body', 'hazard', xf(box(0.036, 0.008, 0.0016, 0.0006), [s * 0.074, Y - 0.036, 0.1868], [0, s * 16, 0]));
  }
  // side clip (right side): three stacks of proximity shells in an open tray
  const MP = [-0.034, 0.1, 0.09];
  b.add('body', 'steel', xf(box(0.014, 0.036, 0.1, 0.004), [-0.036, 0.1, 0.09]));
  b.node('mag', 'body', MP);
  b.add('mag', 'steel', xf(box(0.082, 0.006, 0.094, 0.002), [-0.05, -0.0195, 0])); b.add('mag', 'steel', xf(box(0.006, 0.044, 0.094, 0.002), [-0.091, 0, 0]));
  b.add('mag', 'black', xf(box(0.082, 0.004, 0.012, 0.001), [-0.05, 0.02, -0.026])); b.add('mag', 'black', xf(box(0.082, 0.004, 0.012, 0.001), [-0.05, 0.02, 0.02]));
  for (let i = 0; i < 3; i++) round(b, 'mag', [-0.026 - i * 0.025, 0.0005, -0.044], 0.0115, 0.07, null, i === 1 ? 'orange' : 'red');
  // stock: tubular fork with a wide pad
  for (const s of SIDES) b.add('body', 'steel', rod([s * 0.024, 0.09, -0.1], [s * 0.017, 0.074, -0.32], 0.0062, 10));
  b.add('body', 'black', xf(box(0.052, 0.014, 0.016, 0.004), [0, 0.081, -0.22])); b.add('body', 'polymer', xf(box(0.036, 0.016, 0.09, 0.006, 2), [0, 0.104, -0.24])); b.add('body', 'black', rod([0, 0.08, -0.22], [0, 0.1, -0.22], 0.006, 8));
  b.add('body', 'rubber', plate([[-0.31, 0.12], [-0.334, 0.116], [-0.34, 0.0], [-0.316, -0.006]], 0.056, 0.008, 0.009));
  topRail(b, 'body', -0.06, 0.13, 0.142);
  label(b, 0.0352, 0.084, -0.035, 0.046);
  grips(b, { rake: 14, cap: 'olive' });
  b.add('body', 'black', plate([[0.12, 0.046], [0.32, 0.05], [0.32, 0.034], [0.26, 0.026], [0.12, 0.03]], 0.026));
  const lh = foregrip(b, 0.275, 0.034, 'polymer', 0.108);
  const ret = reflexSight(b, 'body', 0.03, 0.143, { glow: 'g_amber', body: 'olive', w: 0.042, h: 0.036 });
  return finish(b, {
    rake: 14, lh, sight: ret, muzzle: [0, Y, 0.61], eject: [0.036, 0.1, 0.06], length: 0.96, ads: 0.22, pose: 'heavy',
    decal: ['FK-3 FLAKBURST', '30MM PROX', 'SN 03-3030-F', 'SAFE  FIRE'],
    reload: (lhRest, lhRestR) => swap({ magPos: MP, hold: [-0.05, -0.036, 0], holdR: UNDER, out: [-0.06, -0.34, 0.02], pouch: [0.18, -0.34, 0.08], pre: [-0.05, -0.03, 0], preR: [0, 0, 8], tilt: [8, -8, -16], lhRest, lhRestR }),
    spec: {
      recoil: { kick: 0.07, rise: 0.07, roll: 0.03, side: 0.02 }, recoilK: 180, flash: { color: 0xffc040, scale: 1.5 }, casing: 'shell', ejectDir: [1.4, 1.2, -0.2],
      onUpdate(rig) { const k = cycleK(rig, 0.03, 0.2); setNode(rig.nodes.barrel, [0, 0, -0.045 * k]); setNode(rig.nodes.breech, [0, 0, -0.032 * cycleK(rig, 0.03, 0.09, 0.02)]); },
    },
  });
}

// ===================================================================== PX-9 Nova
// A captive star: glowing plasma ball in a glass vessel, gimbal rings around it, three-jaw emitter in front.
export function buildNova() {
  const b = new GunBuilder('px_nova');
  const Y = 0.092, ZS = 0.215;
  b.add('body', 'navy', plate([[-0.31, 0.02], [-0.33, 0.106], [-0.27, 0.136], [-0.02, 0.138], [0.1, 0.134], [0.148, 0.118], [0.15, 0.062], [0.11, 0.046], [-0.06, 0.042], [-0.15, 0.052], [-0.24, 0.012]], 0.062, 0.018, 0.014, [[[-0.24, 0.056], [-0.23, 0.086], [-0.15, 0.09], [-0.14, 0.072], [-0.18, 0.066]]]));
  plates(b, 'body', 'steelLight', [[-0.12, 0.07], [-0.11, 0.118], [0.09, 0.118], [0.12, 0.1], [0.09, 0.07]], 0.0312, 0.004);
  for (const s of SIDES) for (let i = 0; i < 5; i++) b.add('body', 'g_cyan', xf(box(0.0016, 0.026, 0.0045, 0.0008), [s * 0.0337, 0.094, -0.085 + i * 0.022], [28, 0, 0]));
  bolts(b, 'body', 0.0336, [[0.11, 0.072], [0.08, 0.072]], 0.003);
  b.add('body', 'rubber', plate([[-0.316, 0.12], [-0.346, 0.108], [-0.336, 0.01], [-0.308, 0.004]], 0.052, 0.008, 0.01));
  // vessel cradle
  const cup = [[0.018, 0], [0.034, 0.002], [0.046, 0.016], [0.0475, 0.024], [0.043, 0.024], [0.03, 0.008], [0.016, 0.006]];
  b.add('body', 'steel', xf(latheZ(cup, 32), [0, Y, ZS - 0.068])); b.add('body', 'steel', xf(latheZ(cup, 32).rotateY(Math.PI), [0, Y, ZS + 0.068]));
  for (let i = 0; i < 4; i++) { const a = (i / 4) * TAU + Math.PI / 4; b.add('body', 'steelLight', hose([0, 1, 2, 3, 4].map((k) => { const u = -1 + k / 2, r = 0.044 + 0.013 * (1 - u * u); return [Math.cos(a) * r, Y + Math.sin(a) * r, ZS + u * 0.05]; }), 0.0036, 18, 7)); }
  b.add('body', 'glass', xf(sphere(0.045, 32, 22), [0, Y, ZS]));
  b.node('star', 'body', [0, Y, ZS]);
  b.add('star', 'g_cyan', sphere(0.018, 20, 14));
  for (let i = 0; i < 5; i++) b.add('star', 'g_cyan', xf(cylZ(0.0002, 0.0045, 0.03, 5), [0, 0, 0], [i * 71, i * 113, 0]));
  b.node('gimA', 'body', [0, Y, ZS]); b.add('gimA', 'copper', torusZ(0.0335, 0.0022, 40, 6)); b.add('gimA', 'copper', xf(sphere(0.0045, 8, 6), [0.0335, 0, 0])); b.add('gimA', 'copper', xf(sphere(0.0045, 8, 6), [-0.0335, 0, 0]));
  b.node('gimB', 'body', [0, Y, ZS]); b.add('gimB', 'chrome', torusZ(0.0275, 0.0018, 36, 6).rotateX(Math.PI / 2)); b.add('gimB', 'chrome', xf(sphere(0.0038, 8, 6), [0, 0, 0.0275]));
  // accelerator + jaws
  b.add('body', 'steel', xf(cylZ(0.019, 0.022, 0.1, 24), [0, Y, ZS + 0.116]));
  for (let i = 0; i < 3; i++) { b.add('body', 'black', xf(ring(0.031 - i * 0.002, 0.018, 0.012, 28), [0, Y, ZS + 0.09 + i * 0.027])); b.add('body', 'g_cyan', xf(ring(0.0255 - i * 0.002, 0.018, 0.008, 28), [0, Y, ZS + 0.1035 + i * 0.027])); }
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * TAU + Math.PI / 2, n = `jaw${i}`;
    b.node(n, 'body', [Math.cos(a) * 0.027, Y + Math.sin(a) * 0.027, ZS + 0.166], [0, 0, a / D2R]);
    b.add(n, 'navy', plan(fillet([[-0.009, -0.01], [0.009, -0.008], [0.016, 0.04], [0.01, 0.082], [-0.006, 0.106], [0.0, 0.07], [0.002, 0.04], [-0.007, 0.012]], [0.002, 0.004, 0.016, 0.014, 0, 0.01, 0.01, 0.004]), 0.02, 0.005));
    b.add(n, 'g_cyan', plan(fillet([[-0.0075, 0.012], [0.0008, 0.04], [-0.0012, 0.07], [-0.0032, 0.07], [-0.0012, 0.04], [-0.0095, 0.012]], 0.001), 0.006, 0.0006));
  }
  b.add('body', 'g_cyan', xf(cylZ(0.011, 0.013, 0.004, 18), [0, Y, ZS + 0.168]));
  // vent hoses from the vessel to the rear body
  for (const s of SIDES) b.add('body', 'rubber', hose([[s * 0.03, 0.062, 0.12], [s * 0.05, 0.048, 0.15], [s * 0.056, 0.05, 0.22], [s * 0.04, 0.066, 0.29], [s * 0.022, 0.078, 0.31]], 0.0056, 30, 8));
  // plasma cell
  const MP = [0, 0.044, 0.118];
  b.node('mag', 'body', MP);
  b.add('mag', 'steel', xf(cylY(0.0215, 0.02, 22), [0, -0.004, 0])); b.add('mag', 'glass', xf(cylY(0.0185, 0.07, 22), [0, -0.046, 0])); b.add('mag', 'g_cyan', xf(cylY(0.0085, 0.07, 14), [0, -0.046, 0]));
  for (let i = 0; i < 3; i++) b.add('mag', 'black', xf(cylY(0.0028, 0.074, 8), [Math.cos(i * TAU / 3) * 0.0195, -0.046, Math.sin(i * TAU / 3) * 0.0195])); b.add('mag', 'steel', xf(cylY(0.022, 0.018, 22), [0, -0.09, 0])); b.add('mag', 'hazard', xf(cylY(0.0224, 0.006, 22), [0, -0.09, 0]));
  inlay(b, -0.24, 0.1362, -0.03, 0.1379, 0.03, { mat: 'steelLight', vent: 'g_cyan', n: 7, t: 0.003, skew: 24 });
  label(b, 0.0314, 0.056, -0.09, 0.036);
  grips(b, { rake: 14, guard: 'navy', z1: 0.08 });
  b.add('body', 'black', plate([[0.12, 0.05], [0.31, 0.066], [0.31, 0.044], [0.27, 0.03], [0.14, 0.032]], 0.024));
  const lh = foregrip(b, 0.285, 0.036, 'polymer', 0.108);
  b.add('body', 'navy', plate([[-0.02, 0.134], [-0.008, 0.15], [0.06, 0.15], [0.074, 0.132]], 0.024));
  const ret = reflexSight(b, 'body', 0.026, 0.149, { glow: 'g_cyan', body: 'navy', w: 0.04 });
  return finish(b, {
    rake: 14, lh, sight: ret, muzzle: [0, Y, ZS + 0.27], length: 0.88, ads: 0.22, pose: 'heavy', accent: '#48e6ff',
    decal: ['PX-9 NOVA', 'PLASMA CELL', 'SN 09-0009-N', 'SAFE  CHARGE', '! PLASMA', '  VENT AREA'],
    reload: (lhRest, lhRestR) => swap({ magPos: MP, hold: [0, -0.07, 0], lhRest, lhRestR }),
    spec: {
      recoil: { kick: 0.07, rise: 0.08, roll: 0.03, side: 0.02 }, recoilK: 170, flash: { color: 0x60e0ff, scale: 1.6 }, glows: ['g_cyan'],
      onUpdate(rig, dt, s) {
        const ch = s.charge || 0, fk = rig.shots ? Math.max(0, 1 - rig.fireT / 0.4) : 0, live = rig.reload.active ? 0.35 : 0.35 + 0.65 * ammoK(s);
        rig.ga = ((rig.ga || 0) + dt * (50 + ch * 900)) % 360;
        setNode(rig.nodes.gimA, null, [rig.ga, rig.ga * 0.0 + 30, 0]); setNode(rig.nodes.gimB, null, [20, rig.ga, 0]);
        const st = rig.nodes.star, k = (0.55 + live * 0.45) * (1 + ch * 0.75 - fk * 0.55) + Math.sin(rig.t * 11) * 0.03;
        if (st) { st.scale.setScalar(Math.max(0.2, k)); st.rotation.set(rig.t * 0.9, rig.t * 1.3, 0); }
        for (let i = 0; i < 3; i++) { const j = rig.nodes[`jaw${i}`]; if (j) j.rotation.y = ch * 0.3 + fk * 0.35; }
        glowLevel(rig, 'g_cyan', 0.5 + ch * ch * 1.9 + fk * 1.6 + (ch > 0.98 ? Math.sin(rig.t * 40) * 0.3 : 0));
      },
    },
  });
}

// ===================================================================== SL-5 Seeker
// Little hunting animal: smooth one-piece shell, a camera eye that looks around under the barrel, twitching antennae.
export function buildSeeker() {
  const b = new GunBuilder('sl_seeker');
  const Y = 0.086;
  b.add('body', 'white', plate([[-0.235, -0.004], [-0.258, 0.07], [-0.21, 0.114], [-0.05, 0.124], [0.12, 0.122], [0.23, 0.106], [0.262, 0.084], [0.24, 0.064], [0.16, 0.056], [0.09, 0.044], [-0.04, 0.042], [-0.1, 0.056], [-0.16, 0.03], [-0.19, -0.012]], 0.056, [0.016, 0.03, 0.03, 0.05, 0.05, 0.03, 0.012, 0.012, 0.02, 0.014, 0.014, 0.024, 0.024, 0.016], 0.016, [[[-0.2, 0.034], [-0.206, 0.072], [-0.12, 0.084], [-0.11, 0.07], [-0.16, 0.052], [-0.176, 0.03]]]));
  b.add('body', 'black', plate([[-0.21, 0.092], [-0.19, 0.104], [0.2, 0.102], [0.244, 0.086], [0.2, 0.084], [-0.19, 0.082]], 0.0585, 0.006, 0.004));
  plates(b, 'body', 'g_green', [[-0.05, 0.0915], [-0.05, 0.0945], [0.17, 0.0945], [0.19, 0.0915]], 0.0295, 0.0014, 0.0005);
  b.add('body', 'rubber', plate([[-0.232, 0.092], [-0.262, 0.076], [-0.246, -0.012], [-0.222, -0.01]], 0.048, 0.01, 0.012));
  // dart accelerator: short twin-fin barrel
  b.add('body', 'black', xf(cylZ(0.0105, 0.013, 0.09, 20), [0, Y, 0.29]));
  for (let i = 0; i < 4; i++) b.add('body', 'g_green', xf(torusZ(0.0125 - i * 0.0006, 0.0014, 22, 5), [0, Y, 0.268 + i * 0.016]));
  for (const s of SIDES) b.add('body', 'white', xf(plan(fillet((s > 0 ? [[0.01, 0], [0.026, 0.02], [0.022, 0.08], [0.012, 0.1], [0.012, 0.03]] : [[-0.012, 0.03], [-0.012, 0.1], [-0.022, 0.08], [-0.026, 0.02], [-0.01, 0]]), 0.004), 0.016, 0.004), [0, Y, 0.25]));
  b.add('body', 'dark', xf(cylZ(0.006, 0.006, 0.002, 12), [0, Y, 0.336]));
  // the eye
  b.add('body', 'black', xf(latheZ([[0.012, -0.022], [0.025, -0.016], [0.029, 0], [0.027, 0.012], [0.024, 0.012], [0.024, 0]], 28), [0, 0.046, 0.238]));
  b.add('body', 'black', plate([[0.18, 0.066], [0.23, 0.078], [0.236, 0.062], [0.2, 0.046]], 0.03));
  b.node('eye', 'body', [0, 0.046, 0.238]);
  b.add('eye', 'chrome', sphere(0.0215, 26, 18)); b.add('eye', 'lens', xf(sphere(0.0145, 20, 14), [0, 0, 0.0105])); b.add('eye', 'g_green', xf(torusZ(0.0135, 0.0015, 26, 6), [0, 0, 0.0166])); b.add('eye', 'g_green', xf(sphere(0.0036, 10, 8), [0, 0, 0.0235]));
  for (const n of ['lidU', 'lidD']) { b.node(n, 'body', [0, 0.046, 0.238]); b.add(n, 'white', latheZ([[0.0001, 0.0262], [0.012, 0.0233], [0.0205, 0.0163], [0.0258, 0.004]], 22)); }
  // antennae
  for (const [n, s] of [['antL', 1], ['antR', -1]]) { b.node(n, 'body', [s * 0.019, 0.104, 0.2]); b.add(n, 'black', hose([[0, 0, 0], [s * 0.014, 0.016, -0.008], [s * 0.03, 0.024, -0.04]], 0.0015, 12, 5)); b.add(n, 'g_green', xf(sphere(0.0028, 8, 6), [s * 0.03, 0.024, -0.04])); }
  // smart cell
  const MP = [0, 0.044, 0.128];
  b.node('mag', 'body', MP);
  b.add('mag', 'black', profile(fillet([[-0.024, 0.01], [0.024, 0.01], [0.032, -0.09], [-0.012, -0.096]], 0.006), 0.024, 0.005)); b.add('mag', 'white', profile(fillet([[-0.018, -0.082], [0.036, -0.074], [0.04, -0.098], [-0.014, -0.106]], 0.007), 0.031, 0.008));
  for (const s of SIDES) for (let i = 0; i < 5; i++) b.add('mag', 'g_green', xf(box(0.0014, 0.0035, 0.024, 0.0005), [s * 0.0125, -0.012 - i * 0.014, 0.003 + i * 0.0012], [6, 0, 0]));
  inlay(b, -0.17, 0.1165, -0.05, 0.1238, 0.02, { n: 5, vent: 'g_green', t: 0.0025 }); inlay(b, 0.07, 0.1224, 0.17, 0.1155, 0.016, { n: 6 });
  label(b, 0.0284, 0.07, -0.05, 0.04);
  grips(b, { rake: 16, mat: 'polySmooth', guard: 'white', cap: 'white' });
  b.add('body', 'black', plate([[0.17, 0.062], [0.206, 0.058], [0.2, 0.03], [0.176, 0.034]], 0.022));
  const lh = foregrip(b, 0.188, 0.036, 'polySmooth', 0.1);
  const ret = reflexSight(b, 'body', 0.03, 0.122, { glow: 'g_green', body: 'white', mat: 'black', w: 0.036 });
  return finish(b, {
    rake: 16, lh, sight: ret, muzzle: [0, Y, 0.342], length: 0.62, ads: 0.24, pose: 'smg', accent: '#5dff8a',
    decal: ['SL-5 SEEKER', 'SMART BOLT', 'SN 05-5005-S', 'SAFE  LOCK  AUTO'],
    reload: (lhRest, lhRestR) => swap({ magPos: MP, hold: [0, -0.066, 0.004], lhRest, lhRestR }),
    spec: {
      recoil: { kick: 0.02, rise: 0.02, roll: 0.025, side: 0.014 }, flash: { color: 0x60ff90, scale: 0.8 }, glows: ['g_green'],
      onUpdate(rig, dt, s) {
        const firing = rig.shots && rig.fireT < 0.2 ? 1 : 0;
        // glances about in quick saccades, stares ahead while firing
        const t = rig.t * 0.9, st = Math.floor(t), h = (n) => { const v = Math.sin(n * 91.7) * 4375.5; return v - Math.floor(v) - 0.5; };
        rig.ex = ease1(rig.ex || 0, firing ? 0 : h(st) * 46, dt * 16); rig.ey = ease1(rig.ey || 0, firing ? 0 : h(st + 7) * 60, dt * 16);
        setNode(rig.nodes.eye, null, [rig.ex, rig.ey, 0]);
        const blink = rig.reload.active ? 1 : t - st < 0.1 && h(st + 3) > 0.1 ? 1 : 0; rig.lid = ease1(rig.lid ?? 0, blink, dt * 26);
        setNode(rig.nodes.lidU, null, [-92 + rig.lid * 50, 0, 0]); setNode(rig.nodes.lidD, null, [92 - rig.lid * 50, 0, 0]);
        setNode(rig.nodes.antL, null, [Math.sin(rig.t * 2.1) * 5 + firing * Math.sin(rig.t * 60) * 5, 0, 0]); setNode(rig.nodes.antR, null, [Math.sin(rig.t * 2.6 + 1) * 5 + firing * Math.sin(rig.t * 66) * 5, 0, 0]);
        glowLevel(rig, 'g_green', (0.65 + firing * 1.1) * (rig.reload.active ? 0.4 : 1));
      },
    },
  });
}

// ===================================================================== MG-120 Reaper
// Rotary gun with an exposed gear drive, scythe-shaped blade guard under eight barrels and a side drum fed by linked rounds.
export function buildReaper() {
  const b = new GunBuilder('mg_reaper');
  const Y = 0.1, zF = 0.2, BL = 0.5;
  // housing: two armoured halves with the gear train showing between them
  b.add('body', 'steel', plate([[-0.14, 0.05], [-0.15, 0.13], [-0.11, 0.152], [0.1, 0.152], [0.13, 0.14], [0.13, 0.05], [0.09, 0.038], [-0.1, 0.038]], 0.076, 0.014, 0.012));
  plates(b, 'body', 'olive', [[-0.125, 0.07], [-0.12, 0.13], [0.03, 0.142], [0.07, 0.12], [0.06, 0.064], [-0.06, 0.052]], 0.0392, 0.006);
  bolts(b, 'body', 0.0428, [[0.08, -0.108], [0.12, -0.108], [0.13, 0.02], [0.074, 0.046], [0.064, -0.05]], 0.0038);
  for (const s of SIDES) for (let i = 0; i < 4; i++) b.add('body', 'dark', xf(box(0.003, 0.034, 0.0075, 0.002), [s * 0.0424, 0.098, -0.07 + i * 0.018], [-24, 0, 0]));
  // motor can at the back
  b.add('body', 'black', xf(latheZ([[0.012, -0.08], [0.03, -0.078], [0.036, -0.066], [0.036, 0.0], [0.03, 0.006]], 28), [0, Y, -0.148])); for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; b.add('body', 'steelLight', xf(box(0.005, 0.0022, 0.05, 0.0008), [Math.cos(a) * 0.0365, Y + Math.sin(a) * 0.0365, -0.182], [0, 0, a / D2R])); }
  b.add('body', 'copper', xf(cylZ(0.014, 0.014, 0.012, 16), [0, Y, -0.23]));
  // front bearing + gears
  b.add('body', 'steel', xf(ring(0.056, 0.02, 0.03, 36, 0.004), [0, Y, 0.146])); b.add('body', 'steel', xf(ring(0.056, 0.02, 0.014, 36, 0.003), [0, Y, 0.198]));
  for (let i = 0; i < 3; i++) { const a = (i / 3) * TAU + Math.PI / 6; b.add('body', 'steelLight', xf(cylZ(0.006, 0.006, 0.05, 10), [Math.cos(a) * 0.049, Y + Math.sin(a) * 0.049, 0.172])); }
  b.node('pinion', 'body', [0.034, Y + 0.05, 0.176]);
  const gear = (n, r, t, len, mat) => { b.add(n, mat, cylZ(r - 0.003, r - 0.003, len, 28)); for (let i = 0; i < t; i++) { const a = (i / t) * TAU; b.add(n, mat, xf(box(0.006, 0.0042, len, 0.0008), [Math.cos(a) * (r - 0.001), Math.sin(a) * (r - 0.001), 0], [0, 0, a / D2R])); } };
  gear('pinion', 0.02, 12, 0.014, 'brass'); b.add('pinion', 'steel', cylZ(0.006, 0.006, 0.05, 10));
  b.node('spin', 'body', [0, Y, zF]);
  b.add('spin', 'brass', xf(ring(0.0395, 0.012, 0.012, 32), [0, 0, -0.024])); for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU; b.add('spin', 'brass', xf(box(0.006, 0.0042, 0.012, 0.0008), [Math.cos(a) * 0.041, Math.sin(a) * 0.041, -0.024], [0, 0, a / D2R])); }
  // eight fluted barrels, clamps, crown plate
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * TAU, x = Math.cos(a) * 0.0285, y = Math.sin(a) * 0.0285;
    b.add('spin', 'steel', xf(latheZ([[0.0088, 0], [0.0088, 0.1], [0.0068, 0.115], [0.0068, BL - 0.03], [0.0086, BL - 0.026], [0.0086, BL], [0.005, BL], [0.005, BL - 0.03]], 12), [x, y, 0]));
    b.add('spin', 'dark', xf(cylZ(0.005, 0.005, 0.002, 8), [x, y, BL - 0.012]));
  }
  for (const [z, r, m] of [[0.06, 0.0415, 'black'], [0.2, 0.0395, 'black'], [0.34, 0.0395, 'black'], [BL - 0.05, 0.041, 'red']]) b.add('spin', m, xf(ring(r, 0.01, 0.014, 32), [0, 0, z]));
  b.add('spin', 'g_heat', xf(cylZ(0.016, 0.016, 0.3, 12, true), [0, 0, 0.28]));
  b.add('spin', 'black', xf(cylZ(0.0095, 0.0095, BL, 12), [0, 0, BL / 2]));
  // scythe blade guard
  b.add('body', 'black', plate([[0.12, 0.052], [0.2, 0.046], [0.42, 0.04], [0.56, 0.032], [0.56, 0.02], [0.4, 0.022], [0.2, 0.026], [0.12, 0.034]], 0.014));
  b.add('body', 'steelLight', profile(fillet([[0.3, 0.026], [0.42, 0.028], [0.55, 0.022], [0.65, 0.0], [0.71, -0.046], [0.64, -0.018], [0.54, -0.004], [0.42, -0.002], [0.32, 0.01]], [0.004, 0.03, 0.03, 0.03, 0, 0.03, 0.03, 0.03, 0.004]), 0.009, 0.0038));
  b.add('body', 'steel', xf(ring(0.0465, 0.0425, 0.012, 32), [0, Y, 0.53])); b.add('body', 'steel', xf(box(0.012, 0.03, 0.012, 0.003), [0, 0.044, 0.53]));
  // drum (right side) with an open face: you can see the coil of rounds
  const AX = -0.092, MP = [AX, 0.082, 0.03];
  b.node('mag', 'body', MP);
  b.add('mag', 'olive', ring(0.079, 0.068, 0.082, 40, 0.004).rotateY(Math.PI / 2)); b.add('mag', 'black', xf(ring(0.07, 0.0001, 0.006, 40).rotateY(Math.PI / 2), [0.034, 0, 0])); b.add('mag', 'black', xf(ring(0.022, 0.0001, 0.09, 24, 0.003).rotateY(Math.PI / 2), [0, 0, 0]));
  for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; b.add('mag', 'black', rod([-0.039, Math.cos(a) * 0.02, Math.sin(a) * 0.02], [-0.039, Math.cos(a) * 0.072, Math.sin(a) * 0.072], 0.004, 6)); }
  for (let i = 0; i < 20; i++) { const a = (i / 20) * TAU; b.add('mag', 'brass', xf(cylX(0.0062, 0.056, 10), [-0.004, Math.cos(a) * 0.06, Math.sin(a) * 0.06])); b.add('mag', 'copper', xf(cylX(0.0036, 0.012, 8), [-0.036, Math.cos(a) * 0.06, Math.sin(a) * 0.06])); }
  b.add('mag', 'hazard', xf(ring(0.0796, 0.078, 0.014, 40).rotateY(Math.PI / 2), [-0.026, 0, 0]));
  // feed chute
  for (let i = 0; i < 9; i++) { const u = i / 8, a = u * Math.PI * 0.62; b.add('body', i % 2 ? 'steel' : 'black', xf(box(0.032, 0.0115, 0.062, 0.003), [-0.088 + Math.sin(a) * 0.05 * 1.0, 0.162 + Math.sin(u * Math.PI) * 0.014 - u * 0.022, 0.03], [0, 0, 78 - u * 120])); }
  // carry handle + sight
  b.add('body', 'black', hose([[0, 0.15, -0.09], [0, 0.196, -0.07], [0, 0.202, 0.05], [0, 0.15, 0.085]], 0.0075, 26, 8)); b.add('body', 'rubber', xf(cylZ(0.0105, 0.0105, 0.07, 14), [0, 0.2025, -0.02], [-2, 0, 0]));
  const ret = reflexSight(b, 'body', 0.045, 0.206, { glow: 'g_red', w: 0.038 });
  // stock
  for (const s of SIDES) b.add('body', 'steel', rod([s * 0.02, 0.066, -0.13], [s * 0.016, 0.056, -0.33], 0.0068, 10));
  b.add('body', 'polymer', plate([[-0.25, 0.09], [-0.33, 0.096], [-0.34, -0.014], [-0.31, -0.016], [-0.3, 0.036], [-0.25, 0.042]], 0.05, 0.01, 0.009)); b.add('body', 'rubber', plate([[-0.324, 0.1], [-0.348, 0.096], [-0.354, -0.02], [-0.33, -0.022]], 0.056, 0.007, 0.009));
  label(b, 0.0428, 0.095, 0.03, 0.05);
  grips(b, { rake: 12, cap: 'red' });
  const lh = foregrip(b, 0.215, 0.03, 'polymer', 0.112);
  return finish(b, {
    rake: 12, lh, sight: ret, muzzle: [0, Y, zF + BL + 0.012], eject: [0.03, 0.04, 0.1], length: 1.06, ads: 0.24, pose: 'heavy', accent: '#ff8030',
    decal: ['MG-120 REAPER', '6.8 ROTARY', 'SN 120-0006-R', 'SAFE  SPIN  FIRE', '! BARRELS', '  SPIN'],
    reload: (lhRest, lhRestR) => swap({ magPos: MP, hold: [-0.03, -0.088, 0], holdR: UNDER, out: [-0.08, -0.36, 0.02], pouch: [0.2, -0.38, 0.06], pre: [-0.05, -0.04, 0], preR: [0, 0, 10], tilt: [8, -6, -16], lhRest, lhRestR }),
    spec: {
      hip: [0.24, -0.28, -0.5], hipRot: [4, 12, -3], recoil: { kick: 0.02, rise: 0.012, roll: 0.02, side: 0.012, shake: 0.006 }, recoilK: 300,
      flash: { color: 0xffa040, scale: 1.2 }, casing: 'rifle', ejectDir: [0.8, -0.6, 0.2], glows: ['g_heat'],
      onUpdate(rig, dt, s) {
        const sp = s.spin || 0, firing = rig.shots && rig.fireT < 0.12 ? 1 : 0;
        rig.spinA = ((rig.spinA || 0) + dt * sp * 40) % (TAU * 10);
        if (rig.nodes.spin) rig.nodes.spin.rotation.z = rig.spinA; if (rig.nodes.pinion) rig.nodes.pinion.rotation.z = -rig.spinA * 2.1;
        rig.hot = clamp01((rig.hot || 0) + dt * (firing ? 0.22 : -0.16)); glowMix(rig, 'g_heat', 0.05 + rig.hot * rig.hot * 3.4, 1, 0.22, 0.03, 1);
        rig.off.p.y += Math.sin(rig.t * 90) * 0.0006 * sp;
      },
    },
  });
}

// ===================================================================== SR-50 Leviathan
// Whale of a rifle: ribbed armour, a barrel that recoils half a hand between twin buffers, harpoon-head brake, monopod.
export function buildLeviathan() {
  const b = new GunBuilder('sr_leviathan');
  const Y = 0.1;
  b.add('body', 'tan', plate([[-0.12, 0.046], [-0.13, 0.12], [-0.1, 0.136], [0.24, 0.136], [0.26, 0.124], [0.26, 0.062], [0.2, 0.044]], 0.056, 0.01, 0.009));
  b.add('body', 'black', plate([[-0.1, 0.07], [-0.1, 0.082], [0.25, 0.088], [0.25, 0.076]], 0.0585, 0.003, 0.003));
  bolts(b, 'body', 0.029, [[0.056, -0.09], [0.056, 0.02], [0.122, -0.1], [0.122, 0.2], [0.066, 0.23]], 0.0036);
  // ribs over the fore-end
  for (let i = 0; i < 7; i++) {
    const z = 0.275 + i * 0.036, k = 1 - i * 0.045;
    for (const s of SIDES) b.add('body', i % 2 ? 'tan' : 'black', hose([[s * 0.008, Y + 0.036 * k, z - 0.006], [s * 0.026 * k, Y + 0.03 * k, z], [s * 0.036 * k, Y + 0.002, z + 0.008], [s * 0.028 * k, Y - 0.028 * k, z + 0.014], [s * 0.01, Y - 0.04 * k, z + 0.016]], 0.0062, 18, 8));
  }
  b.add('body', 'black', plate([[0.25, Y - 0.034], [0.52, Y - 0.028], [0.53, Y - 0.042], [0.5, Y - 0.052], [0.25, Y - 0.056]], 0.024, 0.006, 0.006)); b.add('body', 'black', plate([[0.25, Y + 0.032], [0.25, Y + 0.044], [0.5, Y + 0.036], [0.52, Y + 0.026]], 0.018, 0.004, 0.004));
  // recoiling barrel
  b.node('barrel', 'body', [0, Y, 0.25]);
  b.add('barrel', 'steel', xf(latheZ([[0.019, 0], [0.019, 0.08], [0.0155, 0.12], [0.0145, 0.5]], 24), [0, 0, 0])); for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; b.add('barrel', 'dark', xf(box(0.0024, 0.005, 0.17, 0.001), [Math.cos(a) * 0.0146, Math.sin(a) * 0.0146, 0.39], [0, 0, a / D2R])); }
  b.add('barrel', 'steelLight', xf(coil(0.0215, 0.003, 0.09, 6), [0, 0, 0.275]));
  // harpoon-head brake: three stacked barbed chevrons
  for (let i = 0; i < 3; i++) for (const s of SIDES) { const p = [[0.008, 0.012], [0.04 - i * 0.006, -0.03], [0.03 - i * 0.005, -0.03], [0.008, -0.012]].map(([x, z]) => [x * s, z]); b.add('barrel', 'black', xf(plan(fillet(s < 0 ? p.reverse() : p, [0.001, 0.003, 0.002, 0.001]), 0.032 - i * 0.003, 0.003), [0, 0, 0.53 + i * 0.034])); }
  b.add('barrel', 'black', xf(latheZ([[0.0145, 0], [0.02, 0.006], [0.02, 0.09], [0.015, 0.112], [0.009, 0.114]], 22), [0, 0, 0.495])); b.add('barrel', 'dark', xf(cylZ(0.0085, 0.0085, 0.002, 12), [0, 0, 0.6095]));
  for (const s of SIDES) { b.add('body', 'steel', xf(cylZ(0.0095, 0.0095, 0.2, 16), [s * 0.024, Y + 0.012, 0.18])); b.add('barrel', 'chrome', xf(cylZ(0.0048, 0.0048, 0.2, 12), [s * 0.024, 0.012, 0.11])); b.add('barrel', 'steel', xf(box(0.018, 0.016, 0.014, 0.003), [s * 0.0215, 0.01, 0.215])); }
  // bolt + big charging handle on the left
  b.add('body', 'dark', xf(box(0.002, 0.02, 0.1, 0.002), [-0.0285, Y + 0.012, 0.09])); b.node('bolt', 'body', [-0.028, Y + 0.012, 0.09]); b.add('bolt', 'chrome', xf(box(0.004, 0.016, 0.09, 0.002), [0, 0, 0]));
  b.add('body', 'dark', xf(box(0.002, 0.009, 0.11, 0.002), [0.0285, Y + 0.012, 0.08])); b.node('charge', 'body', [0.029, Y + 0.012, 0.12]); b.add('charge', 'steelLight', xf(cylX(0.0055, 0.03, 12), [0.013, 0, 0])); b.add('charge', 'black', xf(sphere(0.0095, 14, 10), [0.03, 0, 0]));
  // magazine with a window: stacked 14.5s
  const MP = [0, 0.044, 0.135];
  b.node('mag', 'body', MP);
  b.add('mag', 'tan', profile(fillet([[-0.052, 0.012], [0.052, 0.012], [0.058, -0.084], [-0.046, -0.09]], 0.006), 0.036, 0.005, [fillet([[-0.034, -0.012], [0.036, -0.012], [0.04, -0.062], [-0.03, -0.064]], 0.006).reverse()]));
  b.add('mag', 'black', profile(fillet([[-0.05, -0.08], [0.062, -0.074], [0.066, -0.098], [-0.046, -0.104]], 0.006), 0.041, 0.006)); for (let i = 0; i < 3; i++) round(b, 'mag', [0, -0.018 - i * 0.017, -0.034 + i * 0.001], 0.0078, 0.052);
  // stock with cheek riser, side shell rack and monopod
  b.add('body', 'black', xf(cylZ(0.017, 0.017, 0.1, 18), [0, 0.094, -0.16]));
  b.add('body', 'tan', plate([[-0.17, 0.118], [-0.36, 0.122], [-0.372, 0.0], [-0.33, -0.012], [-0.29, 0.03], [-0.2, 0.056], [-0.17, 0.07]], 0.046, 0.012, 0.009, [[[-0.24, 0.078], [-0.32, 0.09], [-0.326, 0.034], [-0.29, 0.05]]])); b.add('body', 'polymer', xf(box(0.04, 0.018, 0.12, 0.007, 2), [0, 0.13, -0.27])); b.add('body', 'rubber', plate([[-0.354, 0.126], [-0.384, 0.12], [-0.392, -0.012], [-0.36, -0.016]], 0.05, 0.008, 0.01));
  b.add('body', 'steel', rod([0, 0.012, -0.33], [0, -0.06, -0.335], 0.0062, 12)); b.add('body', 'black', xf(cylY(0.0105, 0.018, 14), [0, -0.026, -0.332])); b.add('body', 'rubber', xf(cylY(0.013, 0.008, 16), [0, -0.063, -0.335]));
  b.add('body', 'black', xf(box(0.006, 0.05, 0.076, 0.002), [0.026, 0.096, -0.23])); for (let i = 0; i < 3; i++) round(b, 'body', [0.034, 0.066, -0.255 + i * 0.024], 0.0078, 0.05, [-90, 0, 0]);
  // folded bipod
  b.add('body', 'black', xf(box(0.044, 0.016, 0.028, 0.004), [0, Y - 0.062, 0.49])); for (const s of SIDES) { b.add('body', 'steel', rod([s * 0.02, Y - 0.068, 0.485], [s * 0.026, Y - 0.066, 0.3], 0.0052, 10)); b.add('body', 'rubber', xf(sphere(0.0085, 10, 8), [s * 0.026, Y - 0.066, 0.296])); }
  topRail(b, 'body', -0.09, 0.22, 0.142);
  label(b, 0.0296, 0.064, -0.055, 0.044); hazardBand(b, 'body', [0.0292, 0.11, 0.225], [0.002, 0.024, 0.03]);
  grips(b, { rake: 15, cap: 'tan' });
  const opt = buildOptic(b, 'longscope', 0.0, 0.142, { main: 'black', accent: 'none', alt: 'tan' }, {});
  return finish(b, {
    rake: 15, lh: [0, Y - 0.028, 0.32], under: [0.034, 0.03], sight: opt.p, muzzle: [0, Y, 0.865], eject: [-0.034, Y + 0.012, 0.09], length: 1.26, ads: opt.ads, pose: 'heavy',
    decal: ['SR-50 LEVIATHAN', '14.5 AMR', 'SN 50-5000-L', 'SAFE  SEMI', '! RECOIL', '  HAZARD'],
    reload: (lhRest, lhRestR) => swap({ magPos: MP, hold: [0, -0.066, 0], lhRest, lhRestR, bolt: { node: 'charge', nodes: ['bolt'], pull: [0, 0, -0.07], hand: [0.055, Y + 0.012, 0.12], handR: [0, 0, 80] }, boltTilt: [0, 8, 20] }),
    spec: {
      recoil: { kick: 0.12, rise: 0.13, roll: 0.04, side: 0.02 }, recoilK: 130, flash: { color: 0xffa040, scale: 2.0 }, casing: 'rifle',
      onUpdate(rig) { setNode(rig.nodes.barrel, [0, 0, -0.055 * cycleK(rig, 0.035, 0.32)]); if (!rig.reload.active) { const k = cycleK(rig, 0.04, 0.1, 0.02); setNode(rig.nodes.bolt, [0, 0, -0.07 * k]); setNode(rig.nodes.charge, [0, 0, -0.07 * k]); } },
    },
  });
}
