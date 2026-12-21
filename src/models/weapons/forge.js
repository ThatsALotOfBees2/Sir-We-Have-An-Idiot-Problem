// Weapon forge: parametric gun archetypes built from the shared kit/parts, so the big armory
// (models/weapons/catalog.js) can describe each gun as a config instead of a hand-written builder.
// Archetypes: rifle (rifles, carbines, SMGs, DMRs, bolt snipers, LMGs, box/drum shotguns, launchers,
// energy emitters; optional pump tube or bolt action), breakAction (double guns / single-shot GL),
// pistol (slide pistols, machine pistols, energy / rail pistols), revolver, minigun.
// Every archetype returns { template, spec } like the hand-built guns (see rig.js for spec fields).
//
// Gun space: grip axis through origin, barrel +Z, +Y up, shooter's left = +X (ejection port on -X).
import { PlaneGeometry as PlaneG, CylinderGeometry as CylG } from 'three';
import { GunBuilder, decalMaterial, box, sbox, cylZ, cylX, cylY, latheZ, profile, section, fillet, xf, torusZ, sphere, hose, rod, hexX, coil, merge } from './kit.js';
import { pistolGrip, triggerGuard, topRail, flashHider, muzzleBrake, reflexSight, scope, frontPost, slots, panelLine, pins, toGrip, hazardBand } from './parts.js';
import { magReload, pistolReload, shellReload, keyedReload, add, Z3 } from './reloads.js';
import { UNDER } from './hands.js';
import { setNode, cycleK, cycleNode, glowLevel, glowMix } from './common.js';
import { ease, kf } from './kit.js';

const D2R = Math.PI / 180;
const oct = (hw, hh, c) => [[-hw + c, -hh], [hw - c, -hh], [hw, -hh + c], [hw, hh - c], [hw - c, hh], [-hw + c, hh], [-hw, hh - c], [-hw, -hh + c]];
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

// ============================================================================ shared bits
/** Stocks behind the receiver rear zR (Warden-style coordinates shifted). */
function buildStock(b, kind, zR, Y, P) {
  const dz = zR + 0.075, dy = Y - 0.088;
  const T = (pts) => pts.map(([z, y]) => [z + dz, y + dy]);
  const sm = P.stock || P.furn;
  if (kind === 'ar') {
    b.add('body', 'black', xf(cylZ(0.0145, 0.0145, 0.2, 16), [0, Y, zR - 0.095]));
    b.add('body', 'black', xf(torusZ(0.0155, 0.003, 16, 6), [0, Y, zR - 0.005]));
    const st = fillet(T([[-0.16, 0.112], [-0.33, 0.118], [-0.335, 0.02], [-0.31, 0.02], [-0.2, 0.064], [-0.16, 0.07]]), [0.006, 0.006, 0.006, 0.01, 0.01, 0.006]);
    const hole = fillet(T([[-0.215, 0.09], [-0.295, 0.095], [-0.3, 0.045], [-0.22, 0.078]]), 0.008).reverse();
    b.add('body', sm, profile(st, 0.034, 0.006, [hole]));
    b.add('body', P.alt, xf(box(0.036, 0.016, 0.12, 0.006, 2), [0, 0.116 + dy, -0.255 + dz]));
    b.add('body', 'rubber', xf(box(0.036, 0.1, 0.012, 0.005, 2), [0, 0.068 + dy, -0.338 + dz]));
    b.add('body', 'steelLight', xf(torusZ(0.006, 0.0015, 10, 4), [0.018, 0.1 + dy, -0.18 + dz], [0, 90, 0]));
    return -0.345 + dz;
  }
  if (kind === 'precision') {
    const st = fillet(T([[-0.074, 0.1], [-0.2, 0.098], [-0.36, 0.104], [-0.36, 0.0], [-0.33, -0.012], [-0.27, -0.012], [-0.16, 0.05], [-0.074, 0.044]]), [0, 0.01, 0.006, 0.006, 0.01, 0.01, 0.02, 0]);
    const hole = fillet(T([[-0.2, 0.078], [-0.3, 0.08], [-0.3, 0.02], [-0.25, 0.018], [-0.2, 0.05]]), 0.01).reverse();
    b.add('body', sm, profile(st, 0.036, 0.007, [hole]));
    b.add('body', 'polymer', xf(box(0.034, 0.016, 0.13, 0.006, 2), [0, 0.118 + dy, -0.25 + dz]));
    b.add('body', 'steelLight', rod([0.012, 0.104 + dy, -0.2 + dz], [0.012, 0.11 + dy, -0.2 + dz], 0.003));
    b.add('body', 'rubber', xf(box(0.04, 0.124, 0.016, 0.006, 2), [0, 0.046 + dy, -0.366 + dz]));
    b.add('body', 'steel', xf(cylX(0.007, 0.04, 12), [0, 0.03 + dy, -0.31 + dz]));
    return -0.375 + dz;
  }
  if (kind === 'skeleton') {
    b.add('body', 'black', xf(box(0.026, 0.03, 0.03, 0.004), [0, Y - 0.004, zR - 0.012]));
    for (const [y0, y1] of [[Y + 0.01, Y + 0.02], [Y - 0.02, 0.03 + dy]]) for (const sx of [-1, 1]) b.add('body', 'steel', rod([sx * 0.009, y0, zR - 0.02], [sx * 0.009, y1, zR - 0.24], 0.0042, 8));
    b.add('body', sm, profile(fillet([[zR - 0.235, Y + 0.035], [zR - 0.262, Y + 0.035], [zR - 0.262, 0.018 + dy], [zR - 0.235, 0.018 + dy]], 0.006), 0.036, 0.006));
    b.add('body', 'rubber', xf(box(0.038, Y + 0.02 - dy - 0.018, 0.01, 0.004), [0, (Y + 0.035 + 0.018 + dy) / 2, zR - 0.266]));
    b.add('body', P.accent, xf(box(0.037, 0.008, 0.02, 0.002), [0, Y + 0.036, zR - 0.248]));
    return zR - 0.272;
  }
  if (kind === 'wire') {
    b.add('body', 'black', xf(box(0.02, 0.022, 0.02, 0.004), [0, Y + 0.002, zR - 0.01]));
    for (const yy of [Y + 0.004, Y - 0.04]) b.add('body', 'steel', rod([0.006, yy, zR - 0.015], [0.006, yy - 0.004, zR - 0.185], 0.004));
    b.add('body', 'steel', rod([-0.006, Y + 0.004, zR - 0.015], [-0.006, Y, zR - 0.185], 0.004));
    b.add('body', 'rubber', profile(fillet([[zR - 0.177, Y + 0.02], [zR - 0.195, Y + 0.02], [zR - 0.195, Y - 0.06], [zR - 0.177, Y - 0.06]], 0.005), 0.034, 0.006));
    return zR - 0.196;
  }
  if (kind === 'fixed' || kind === 'heavy') {
    const H = kind === 'heavy' ? 0.044 : 0.036;
    b.add('body', sm, profile(fillet([[zR, Y + 0.03], [zR - 0.24, Y + 0.024], [zR - 0.25, Y - 0.08], [zR - 0.21, Y - 0.09], [zR - 0.08, Y - 0.04], [zR, Y - 0.045]], [0, 0.008, 0.008, 0.012, 0.03, 0]), H, 0.008, [fillet([[zR - 0.06, Y + 0.012], [zR - 0.19, Y + 0.008], [zR - 0.19, Y - 0.05], [zR - 0.1, Y - 0.025]], 0.01).reverse()]));
    b.add('body', 'rubber', xf(box(H + 0.004, 0.12, 0.014, 0.006, 2), [0, Y - 0.03, zR - 0.252]));
    return zR - 0.26;
  }
  return zR;
}

/** Magazines. Returns { MP, kind, depth, hold, holdR, out, pouch, pre, preR } for magReload. */
function buildMag(b, m, Y, P) {
  const z = m.z, MP = [m.type === 'beltbox' ? 0.005 : (m.x || 0), 0.03, z];
  b.node('mag', 'body', MP);
  const mat = m.mat || P.mag || 'black';
  const L = m.len ?? 1;
  let hold = [0.004, -0.11 * L, 0.02], holdR = [-6, 0, -6], out = [0.01, -0.32, 0.05];
  const kind = m.type;
  if (kind === 'curved') {
    const zc = (y) => z + 1.4 * (0.03 - y) * (0.03 - y);
    const a = [], c = [], bot = 0.068 - 0.2 * L;
    for (let i = 0; i <= 10; i++) { const y = 0.068 - (i / 10) * 0.2 * L; a.push([zc(y) + 0.031, y]); }
    for (let i = 10; i >= 0; i--) { const y = 0.068 - (i / 10) * 0.2 * L; c.push([zc(y) - 0.031, y]); }
    b.addG('mag', mat, profile([...a, ...c], 0.024, 0.003));
    for (let i = 0; i < 4; i++) { const y = -0.01 - i * 0.025 * L; b.addG('mag', mat, xf(box(0.027, 0.004, 0.05, 0.0015), [0, y, zc(y)], [-(0.03 - y) * 160, 0, 0])); }
    b.addG('mag', 'black', xf(box(0.03, 0.012, 0.076, 0.004, 2), [0, bot - 0.004, zc(bot - 0.004) + 0.002], [-(0.03 - bot) * 160, 0, 0]));
    b.addG('mag', 'dark', xf(box(0.0262, 0.03, 0.006, 0.002), [0, 0.0, zc(0) - 0.01]));
    hold = [0.004, -(0.03 - bot) * 0.7, 0.02];
  } else if (kind === 'straight' || kind === 'shellbox' || kind === 'box') {
    const w = kind === 'shellbox' ? 0.04 : kind === 'box' ? 0.026 : 0.022, d = kind === 'shellbox' ? 0.066 : kind === 'box' ? 0.06 : 0.036;
    const bot = 0.06 - (kind === 'box' ? 0.13 : 0.23) * L;
    const lean = kind === 'straight' ? 0.016 * L : 0.004;
    b.addG('mag', mat, profile(fillet([[z - d / 2, 0.06], [z + d / 2, 0.06], [z + d / 2 + lean, bot], [z - d / 2 + lean, bot]], 0.003), w, 0.003));
    b.addG('mag', P.magBase || 'black', xf(box(w + 0.004, 0.012, d + 0.008, 0.004, 2), [0, bot - 0.004, z + lean], [-4, 0, 0]));
    const n = Math.max(2, Math.round((0.06 - bot) / 0.03));
    for (let i = 0; i < n; i++) b.addG('mag', 'dark', xf(sbox(w + 0.0005, 0.0022, d * 0.8), [0, 0.03 - (i + 0.6) * ((0.06 - bot - 0.03) / n), z + lean * ((i + 0.6) / n)]));
    if (kind === 'shellbox') {
      for (let i = 0; i < 3; i++) b.addG('mag', 'shellRed', xf(cylX(0.0095, w * 0.7, 12), [0, -0.01 - i * 0.03 * L, z + 0.008]));
      for (const sx of [-1, 1]) b.addG('mag', 'dark', xf(box(0.002, (0.06 - bot) * 0.6, 0.018, 0.001), [sx * (w / 2 + 0.0002), (0.06 + bot) / 2 - 0.01, z + 0.008]));
    }
    hold = [0.004, -(0.03 - bot) * 0.75, 0.012 + lean * 0.5];
  } else if (kind === 'drum') {
    const R = 0.058 * L, cy = 0.03 - 0.03 - R * 0.95;
    b.addG('mag', mat, profile(fillet([[z - 0.028, 0.06], [z + 0.028, 0.06], [z + 0.03, 0.0], [z - 0.03, 0.0]], 0.003), 0.026, 0.003));
    b.addG('mag', mat, xf(cylX(R, 0.056, 32), [0, cy, z]));
    for (const sx of [-1, 1]) {
      b.addG('mag', 'black', xf(cylX(R * 0.82, 0.004, 28), [sx * 0.03, cy, z]));
      b.addG('mag', 'steelLight', xf(cylX(R * 0.22, 0.006, 16), [sx * 0.032, cy, z]));
      for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.addG('mag', 'dark', xf(box(0.002, 0.006, R * 0.45, 0.0008), [sx * 0.0322, cy + Math.sin(a) * R * 0.5, z + Math.cos(a) * R * 0.5], [a / D2R, 0, 0])); }
    }
    b.addG('mag', 'black', xf(torusZ(R, 0.003, 32, 6).rotateY(Math.PI / 2), [0, cy, z]));
    hold = [0.035, cy - 0.03, 0.0]; holdR = [0, 0, -40]; out = [0.04, -0.34, 0.04];
  } else if (kind === 'beltbox') {
    b.addG('mag', mat, xf(box(0.07, 0.11 * L, 0.12, 0.008, 2), [0.02, 0.025 - 0.055 * L, z]));
    b.addG('mag', 'black', xf(box(0.074, 0.012, 0.124, 0.004), [0.02, 0.022, z]));
    b.addG('mag', 'hazard', xf(box(0.0715, 0.012, 0.122, 0.002), [0.02, 0.03 - 0.1 * L, z]));
    b.addG('mag', 'black', xf(box(0.02, 0.01, 0.05, 0.003), [0.056, -0.02, z]));
    b.addG('mag', 'g_amber', xf(box(0.002, 0.004, 0.012, 0.001), [0.0558, 0.0, z - 0.03]));
    hold = [0.03, -0.04, 0.0]; holdR = [0, 0, -30]; out = [0.04, -0.34, 0.02];
  } else if (kind === 'cell') {
    const bot = 0.06 - 0.12 * L;
    b.addG('mag', mat, profile(fillet([[z - 0.03, 0.06], [z + 0.03, 0.06], [z + 0.034, bot], [z - 0.026, bot]], 0.005), 0.03, 0.004));
    for (const sx of [-1, 1]) b.addG('mag', P.glow || 'g_cyan', xf(box(0.0015, (0.06 - bot) * 0.6, 0.006, 0.0005), [sx * 0.0153, (0.06 + bot) / 2 - 0.008, z + 0.016]));
    b.addG('mag', 'steelLight', xf(box(0.034, 0.012, 0.066, 0.004), [0, bot, z + 0.004]));
    b.addG('mag', 'black', xf(box(0.022, 0.004, 0.04, 0.002), [0, bot - 0.007, z + 0.004]));
    hold = [0.004, -(0.03 - bot) * 0.75, 0.016];
  } else if (kind === 'tank') {
    const h = 0.13 * L;
    b.addG('mag', 'steel', profile(fillet([[z - 0.02, 0.06], [z + 0.02, 0.06], [z + 0.02, 0.0], [z - 0.02, 0.0]], 0.003), 0.024, 0.003));
    b.addG('mag', mat, xf(latheZ([[0.0001, 0], [0.026, 0.004], [0.032, 0.02], [0.032, h - 0.02], [0.026, h - 0.004], [0.0001, h]], 24).rotateX(Math.PI / 2), [0, 0.0, z]));
    b.addG('mag', 'hazard', xf(cylY(0.0325, 0.018, 24), [0, -h * 0.5, z]));
    b.addG('mag', 'steelLight', xf(cylY(0.008, 0.014, 10), [0.0, -h - 0.004, z]));
    b.addG('mag', P.glow || 'g_amber', xf(box(0.002, 0.03, 0.006, 0.001), [0.032, -h * 0.25, z]));
    hold = [0.03, -h * 0.55, 0.0]; holdR = [0, 0, -30];
  } else if (kind === 'cassette') {
    const bot = -0.07;
    b.addG('mag', mat, profile(fillet([[z - 0.05, 0.06], [z + 0.05, 0.06], [z + 0.05, bot], [z - 0.05, bot]], 0.006), 0.07, 0.006));
    for (let i = 0; i < 3; i++) {
      const y = 0.035 - i * 0.034;
      b.addG('mag', 'dark', xf(cylZ(0.013, 0.013, 0.002, 16), [0, y, z + 0.0505]));
      b.addG('mag', 'olive', xf(latheZ([[0.0001, 0], [0.01, 0.002], [0.012, 0.012]], 14), [0, y, z + 0.039]));
    }
    b.addG('mag', 'hazard', xf(box(0.0705, 0.012, 0.06, 0.002), [0, bot + 0.012, z]));
    hold = [0.04, -0.06, 0.0]; holdR = [0, 0, -40]; out = [0.05, -0.36, 0.04];
  }
  return { MP, hold, holdR, out };
}

/** Optic on a rail top `y` at `z`. Returns the sight marker point (+ adsDist). */
export function buildOptic(b, kind, z, y, P, opt = {}) {
  if (kind === 'reflex') return { p: reflexSight(b, 'body', z, y, { w: 0.036, h: 0.034, len: 0.055, glow: opt.reticle || 'g_reticle' }), ads: 0.2 };
  if (kind === 'holo') { // wider boxy holographic window
    return { p: reflexSight(b, 'body', z, y, { w: 0.044, h: 0.038, len: 0.07, glow: opt.reticle || 'g_reticle', body: 'black' }), ads: 0.21 };
  }
  if (kind === 'hoop') {
    b.add('body', 'black', xf(box(0.022, 0.008, 0.034, 0.002), [0, y + 0.004, z - 0.01]));
    b.add('body', 'black', xf(torusZ(0.014, 0.0022, 20, 6), [0, y + 0.022, z]));
    b.add('body', 'black', xf(box(0.004, 0.016, 0.006, 0.001), [0.011, y + 0.01, z], [0, 0, 20]));
    b.add('body', 'black', xf(box(0.004, 0.016, 0.006, 0.001), [-0.011, y + 0.01, z], [0, 0, -20]));
    b.add('body', 'lensAmber', xf(cylZ(0.0125, 0.0125, 0.0008, 20), [0, y + 0.022, z + 0.001]));
    b.add('body', opt.reticle || 'g_reticle', xf(sphere(0.0009, 6, 4), [0, y + 0.022, z]));
    return { p: [0, y + 0.022, z], ads: 0.22 };
  }
  if (kind === 'scope' || kind === 'longscope') {
    const len = kind === 'longscope' ? 0.36 : 0.3;
    const sc = scope(b, 'body', z - len * 0.4, y + 0.032, { len, r: 0.0165, obj: kind === 'longscope' ? 0.03 : 0.026, mat: opt.scopeMat || 'steel' });
    return { p: sc.eye, ads: 0.09 };
  }
  if (kind === 'prism') { // compact fixed-power prism: through-sight window, no scope overlay
    b.add('body', 'black', xf(box(0.03, 0.012, 0.06, 0.003), [0, y + 0.006, z]));
    const oy = y + 0.032;
    const outer = fillet([[-0.019, -0.016], [0.019, -0.016], [0.019, 0.016], [-0.019, 0.016]], 0.006);
    const inner = fillet([[-0.014, -0.012], [0.014, -0.012], [0.014, 0.012], [-0.014, 0.012]], 0.004).reverse();
    b.add('body', 'steel', xf(section(outer, 0.07, 0.001, [inner]), [0, oy, z - 0.035]));
    b.add('body', 'black', xf(box(0.04, 0.01, 0.02, 0.003), [0, oy + 0.018, z]));
    b.add('body', 'lensAmber', xf(sbox(0.028, 0.024, 0.0008), [0, oy, z + 0.03]));
    b.add('body', opt.reticle || 'g_red', xf(sphere(0.0008, 6, 4), [0, oy, z + 0.02]));
    for (const [dx, dy] of [[0, -1], [1, 0], [-1, 0]]) b.add('body', opt.reticle || 'g_red', xf(sbox(dx ? 0.003 : 0.0005, dy ? 0.003 : 0.0005, 0.0003), [dx * 0.004, oy + dy * 0.004, z + 0.02]));
    b.add('body', 'black', xf(cylX(0.006, 0.008, 12), [0.023, oy, z]));
    return { p: [0, oy, z + 0.02], ads: 0.17 };
  }
  // iron sights: rear aperture (ghost ring) + front post at matching height
  const ry = y + 0.017;
  b.add('body', 'black', xf(box(0.02, 0.012, 0.016, 0.002), [0, y + 0.006, z]));
  b.add('body', 'black', xf(torusZ(0.0055, 0.0022, 14, 6), [0, ry, z]));
  b.add('body', 'black', xf(box(0.004, 0.012, 0.006, 0.001), [0.007, y + 0.012, z]));
  b.add('body', 'black', xf(box(0.004, 0.012, 0.006, 0.001), [-0.007, y + 0.012, z]));
  if (opt.frontZ != null) frontPost(b, 'body', opt.frontZ, (opt.frontY ?? y) + (ry - 0.024 - (opt.frontY ?? y)), 'black', 'g_tritium');
  return { p: [0, ry, z], ads: 0.26 };
}

/** Muzzle devices at z (barrel end). Returns muzzle z. */
export function buildMuzzle(b, kind, z, Y, r, P, node = 'body') {
  if (kind === 'hider') { flashHider(b, node, z, Y, r * 1.15, 0.056); return z + 0.062; }
  if (kind === 'brake') { muzzleBrake(b, node, z, Y, { w: r * 3.2, h: r * 2.6, len: 0.06, ports: 3, mat: P.brake || 'black' }); return z + 0.062; }
  if (kind === 'bigbrake') {
    b.add(node, 'steel', xf(box(r * 4.6, r * 2.8, 0.1, 0.006, 2), [0, Y, z + 0.05]));
    for (let i = 0; i < 4; i++) for (const sx of [-1, 1]) b.add(node, 'dark', xf(sbox(0.002, r * 2, 0.012), [sx * (r * 2.3 + 0.0002), Y, z + 0.016 + i * 0.022]));
    b.add(node, 'dark', xf(cylZ(r * 0.7, r * 0.7, 0.002, 12), [0, Y, z + 0.1005]));
    return z + 0.102;
  }
  if (kind === 'supp') {
    const R = r * 1.9;
    b.add(node, P.supp || 'black', xf(latheZ([[r, 0], [R, 0.012], [R, 0.18], [R * 0.86, 0.19], [r * 0.6, 0.192]], 24), [0, Y, z]));
    for (let i = 0; i < 3; i++) b.add(node, 'dark', xf(torusZ(R + 0.0002, 0.0012, 24, 4), [0, Y, z + 0.04 + i * 0.05]));
    return z + 0.194;
  }
  if (kind === 'comp') {
    b.add(node, 'steel', xf(box(r * 2.6, r * 2.6, 0.04, 0.004, 2), [0, Y, z + 0.02]));
    for (let i = 0; i < 3; i++) b.add(node, 'dark', xf(sbox(r * 1.2, 0.002, 0.006), [0, Y + r * 1.3 + 0.0002, z + 0.008 + i * 0.011]));
    return z + 0.041;
  }
  if (kind === 'shotgun') {
    b.add(node, 'steel', xf(latheZ([[r, 0], [r * 1.2, 0.004], [r * 1.2, 0.04], [r * 1.05, 0.044]], 18), [0, Y, z]));
    for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.add(node, 'dark', xf(box(0.003, 0.002, 0.02, 0.0006), [Math.cos(a) * r * 1.2, Y + Math.sin(a) * r * 1.2, z + 0.022], [0, 0, a / D2R + 90])); }
    return z + 0.045;
  }
  if (kind === 'emitter') { // energy: finned emitter + glowing iris
    const G = P.glow || 'g_cyan';
    b.add(node, 'steel', xf(latheZ([[r * 0.9, 0], [r * 1.9, 0.01], [r * 1.9, 0.05], [r * 1.5, 0.062], [r * 0.9, 0.064]], 24), [0, Y, z]));
    for (let i = 0; i < 4; i++) b.add(node, 'black', xf(torusZ(r * 1.95, 0.0025, 24, 5), [0, Y, z + 0.014 + i * 0.011]));
    b.add(node, G, xf(torusZ(r * 0.95, 0.0016, 20, 5), [0, Y, z + 0.064]));
    b.add(node, G, xf(cylZ(r * 0.55, r * 0.55, 0.002, 16), [0, Y, z + 0.061]));
    return z + 0.066;
  }
  if (kind === 'nozzle') { // flame / cryo projector nozzle with pilot
    const G = P.glow || 'g_amber';
    b.add(node, 'steelLight', xf(latheZ([[r, 0], [r * 1.5, 0.01], [r * 1.5, 0.03], [r * 2.1, 0.06], [r * 2.2, 0.075], [r * 1.6, 0.078]], 20), [0, Y, z]));
    b.add(node, 'dark', xf(cylZ(r * 1.5, r * 1.5, 0.002, 16), [0, Y, z + 0.076]));
    b.add(node, 'steel', xf(cylZ(0.004, 0.004, 0.06, 8), [0, Y - r * 2.2, z + 0.03]));
    b.add(node, G, xf(sphere(0.0035, 8, 6), [0, Y - r * 2.2, z + 0.062]));
    return z + 0.08;
  }
  if (kind === 'bore') { // wide launcher bore
    b.add(node, 'steel', xf(latheZ([[r, 0], [r * 1.12, 0.004], [r * 1.12, 0.03], [r * 1.02, 0.034]], 24), [0, Y, z]));
    b.add(node, 'dark', xf(cylZ(r * 0.92, r * 0.92, 0.002, 20), [0, Y, z + 0.02]));
    return z + 0.034;
  }
  b.add(node, 'dark', xf(cylZ(r * 0.6, r * 0.6, 0.002, 10), [0, Y, z + 0.0005]));
  return z + 0.002;
}

/** Common handling numbers per anim class for the spec. */
const POSE = {
  rifle: { hip: [0.24, -0.24, -0.52], hipRot: [4, 15, -4], shoulderR: [0.3, -0.5, -0.2], shoulderL: [-0.25, -0.55, -0.5] },
  smg: { hip: [0.2, -0.22, -0.46], hipRot: [4, 13, -3], shoulderR: [0.3, -0.5, -0.15], shoulderL: [-0.2, -0.6, -0.4] },
  heavy: { hip: [0.24, -0.26, -0.5], hipRot: [4, 14, -4], shoulderR: [0.3, -0.5, -0.15], shoulderL: [-0.25, -0.6, -0.4] },
};

// ============================================================================ RIFLE archetype
/**
 * cfg: { id, decal:[...], accent, pose:'rifle'|'smg'|'heavy', Y, style:'ar'|'slab'|'boxy'|'energy',
 *   bullpup, zR, zF, w, guard:{type:'oct'|'round'|'slab'|'shroud'|'energy'|'none', len, mat}, barrel:{len, r},
 *   muzzle, stock, optic, opticZ, mag:{type, z, len, mat}, action:'ch'|'side'|'bolt'|'none', pump:{z},
 *   extras:[...], P:{palette}, rake, recoil, flash, casing, glows, cfgUpdate }
 */
export function forgeRifle(cfg) {
  const P = { main: 'steel', upper: null, alt: 'olive', furn: 'polymer', grip: 'polymer', accent: 'yellow', glow: 'g_cyan', ...(cfg.P || {}) };
  P.upper = P.upper || P.main;
  const b = new GunBuilder(cfg.id);
  const Y = cfg.Y ?? 0.088, rake = cfg.rake ?? 16, w = cfg.w ?? 0.034;
  const bull = !!cfg.bullpup;
  const zR = cfg.zR ?? (bull ? -0.34 : -0.075), zF = cfg.zF ?? (bull ? 0.13 : 0.19);
  const recMid = Y - 0.013, recTop = Y + 0.024 + (cfg.topRise || 0), railTop = recTop + 0.006;
  const ex = new Set(cfg.extras || []);
  const mag = cfg.mag || { type: 'none' };
  const magZ = mag.z ?? (bull ? -0.15 : 0.125);
  const style = cfg.style || 'ar';

  // ---------------- receiver: lower (magwell notch) + upper
  const lowY = 0.04;
  const lo = [[zR + 0.006, lowY], [zR + 0.002, recMid], [zF, recMid], [zF, lowY + 0.012]];
  const hasWell = mag.type !== 'none' && mag.type !== 'tube';
  const wellHalf = mag.type === 'drum' ? 0.034 : mag.type === 'shellbox' ? 0.042 : mag.type === 'cassette' ? 0.055 : mag.type === 'beltbox' ? 0.065 : 0.037;
  const bottom = [];
  if (hasWell && magZ + wellHalf < zF - 0.004 && magZ - wellHalf > zR + 0.01) bottom.push([magZ + wellHalf, lowY - 0.004], [magZ + wellHalf - 0.004, 0.022], [magZ - wellHalf + 0.004, 0.022], [magZ - wellHalf, lowY - 0.004]);
  // keep the polygon simple: sort the notch into the bottom edge (front -> back)
  lo.push(...bottom);
  if (!bull) lo.push([0.03, lowY]);
  const loPts = fillet(lo, 0.004);
  b.add('body', P.main, profile(loPts, w, 0.003));
  b.add('body', P.upper, profile(fillet([[zR, recMid], [zR, recTop - 0.008], [zR + 0.014, recTop], [zF, recTop], [zF, recMid]], 0.004), w + 0.002, 0.004));
  topRail(b, 'body', zR + 0.01, zF - 0.002, railTop);
  if (hasWell && mag.type !== 'beltbox') b.add('body', P.main, xf(box(w + 0.004, 0.012, wellHalf * 2, 0.003), [0, 0.024, magZ]));
  // style details
  if (style === 'ar') {
    b.add('body', 'dark', xf(box(0.002, 0.016, 0.052, 0.002), [-(w / 2 + 0.0002), Y + 0.006, zF - 0.11]));
    b.add('body', 'steelLight', xf(box(0.002, 0.014, 0.056, 0.001), [-(w / 2 + 0.0025), Y - 0.014, zF - 0.11], [0, 0, -40]));
    b.add('body', P.upper, xf(cylZ(0.006, 0.007, 0.028, 10), [-(w / 2 + 0.002), Y + 0.01, zR + 0.08]));
    b.add('body', 'black', xf(box(0.004, 0.014, 0.024, 0.0015), [w / 2 + 0.001, 0.058, zF - 0.11]));
    b.add('body', 'black', xf(box(0.004, 0.006, 0.02, 0.002), [w / 2 + 0.001, 0.062, zR + 0.08], [-25, 0, 0]));
    pins(b, 'body', w / 2 - 0.001, [[0.06, zR + 0.03], [0.06, zF - 0.04], [0.05, 0.025]]);
  } else if (style === 'slab' || style === 'energy') {
    for (const sx of [-1, 1]) {
      b.add('body', style === 'energy' ? P.alt : P.accent, profile(fillet([[zF - 0.09, 0.048], [zF - 0.005, 0.054], [zF - 0.005, recMid - 0.004], [zF - 0.09, recMid - 0.004]], 0.004), 0.003, 0.001), [sx * (w / 2 + 0.0008), 0, 0]);
      for (let i = 0; i < 4; i++) b.add('body', 'dark', xf(sbox(0.002, 0.02, 0.005), [sx * (w / 2 + 0.0024), 0.064, zF - 0.075 + i * 0.016]));
      if (style === 'energy') b.add('body', P.glow, xf(box(0.0015, 0.003, (zF - zR) * 0.55, 0.0006), [sx * (w / 2 + 0.0012), recMid + 0.004, (zR + zF) / 2 - 0.02]));
    }
    b.add('body', 'dark', xf(box(0.002, 0.012, 0.045, 0.002), [-(w / 2 + 0.0004), Y + 0.006, zF - 0.1]));
  } else if (style === 'boxy') {
    for (const sx of [-1, 1]) {
      b.add('body', 'black', xf(box(0.004, recMid - 0.045, (zF - zR) * 0.85, 0.003), [sx * (w / 2 + 0.001), (recMid + 0.045) / 2, (zR + zF) / 2]));
      for (let i = 0; i < 5; i++) b.add('body', 'steelLight', xf(hexX(0.0024, 0.004), [sx * (w / 2 + 0.0035), i % 2 ? recMid - 0.008 : 0.052, zR + 0.02 + i * (zF - zR - 0.04) / 4]));
    }
    hazardBand(b, 'body', [w / 2 + 0.0035, Y - 0.004, zF - 0.03], [0.002, 0.022, 0.04]);
    b.add('body', 'dark', xf(box(0.002, 0.016, 0.05, 0.002), [-(w / 2 + 0.0035), Y + 0.004, zF - 0.1]));
  }
  panelLine(b, 'body', w / 2 + 0.0001, recMid, zR + 0.004, zF - 0.004);
  panelLine(b, 'body', -(w / 2 + 0.0001), recMid, zR + 0.004, zF - 0.004);
  b.add('body', 'decal', xf(new PlaneG(0.062, 0.062), [w / 2 + 0.0006, 0.06, bull ? zR + 0.1 : zR + 0.035], [0, 90, 0]));
  if (bull) { // integral butt + cheek weld
    b.add('body', P.furn, profile(fillet([[zR, recTop - 0.004], [zR - 0.03, recTop - 0.008], [zR - 0.035, 0.03], [zR + 0.05, 0.03], [zR + 0.06, lowY]], 0.006), w + 0.006, 0.006));
    b.add('body', 'rubber', xf(box(w + 0.008, recTop - 0.028, 0.012, 0.005, 2), [0, (recTop + 0.028) / 2, zR - 0.038]));
    b.add('body', P.furn, xf(box(w + 0.004, 0.012, 0.12, 0.005, 2), [0, recTop + 0.004, zR + 0.06]));
  }
  if (cfg.display !== false && !bull) {
    b.add('body', 'black', xf(box(0.004, 0.022, 0.038, 0.002), [w / 2 + 0.002, Y + 0.004, zR + 0.03]));
    b.marker('display', [w / 2 + 0.0042, Y + 0.004, zR + 0.03], 'body', [0, 90, 0]);
  }

  // ---------------- handguard / pump
  const g = { type: 'oct', len: 0.24, ...(cfg.guard || {}) };
  const gMat = g.mat || P.alt;
  const zG = zF + g.len;
  let gw = 0.025, gh = 0.026;
  if (cfg.pump) {
    // magazine tube + sliding forend (the support hand rides the pump node)
    const tubeY = Y - 0.03;
    b.add('body', 'steel', xf(cylZ(0.012, 0.012, g.len - 0.02, 16), [0, tubeY, zF + (g.len - 0.02) / 2]));
    b.add('body', 'steel', xf(cylZ(0.0135, 0.0135, 0.02, 16), [0, tubeY, zG - 0.01]));
    b.add('body', 'black', xf(box(0.012, 0.018, 0.012, 0.003), [0, Y - 0.015, zG - 0.01]));
    b.node('pump', 'body', [0, 0, 0]);
    const pz = cfg.pump.z ?? zF + 0.13;
    b.add('pump', gMat, xf(latheZ([[0.017, -0.06], [0.021, -0.055], [0.021, 0.055], [0.017, 0.06]], 20), [0, tubeY - 0.002, pz]));
    for (let i = 0; i < 7; i++) b.add('pump', 'dark', xf(torusZ(0.0212, 0.0016, 20, 4), [0, tubeY - 0.002, pz - 0.045 + i * 0.015]));
    for (const sx of [-1, 1]) b.add('pump', 'steel', xf(box(0.004, 0.006, 0.12, 0.0015), [sx * 0.0125, tubeY + 0.015, pz - 0.05]));
    gw = 0.021; gh = 0.021;
    cfg._lh = [0, tubeY - 0.002, pz]; cfg._lhNode = 'pump';
    // fresh shell carried by the support hand while loading (viewmodel only)
    b.node('vm_shell', 'body', [0, 0, 0]);
    b.add('vm_shell', cfg.shellMat || 'shellRed', latheZ([[0.0095, -0.03], [0.0095, 0.02], [0.006, 0.023]], 10));
    b.add('vm_shell', 'brass', xf(cylZ(0.0098, 0.0098, 0.014, 10), [0, 0, -0.027]));
    b.markerG('lh', cfg._lh, 'pump', UNDER);
  } else if (g.type === 'oct') {
    b.add('body', gMat, xf(section(oct(0.025, 0.026, 0.009), g.len, 0.003), [0, Y, zF]));
    b.add('body', gMat, xf(section(oct(0.027, 0.028, 0.01), 0.02, 0.003), [0, Y, zF]));
    slots(b, 'body', { x: 0.0252, y: Y, z0: zF + 0.03, z1: zG - 0.02, n: Math.max(2, Math.round(g.len / 0.045)), h: 0.009 });
    topRail(b, 'body', zF + 0.008, zG, railTop);
    for (let i = 0; i < Math.floor(g.len / 0.04); i++) b.add('body', 'dark', xf(sbox(0.012, 0.0015, 0.006), [0, Y - 0.0262, zF + 0.03 + i * 0.035]));
  } else if (g.type === 'round') {
    gw = gh = 0.026;
    b.add('body', gMat, xf(latheZ([[0.024, 0], [0.026, 0.006], [0.026, g.len - 0.01], [0.022, g.len]], 20), [0, Y, zF]));
    for (let i = 0; i < Math.floor(g.len / 0.045); i++) for (const a of [0.5, 2.64, -1.57]) b.add('body', 'dark', xf(box(0.006, 0.0025, 0.026, 0.0012), [Math.cos(a) * 0.0262, Y + Math.sin(a) * 0.0262, zF + 0.03 + i * 0.04], [0, 0, a / D2R + 90]));
    topRail(b, 'body', zF + 0.01, zG, Y + 0.028);
  } else if (g.type === 'slab') {
    gw = 0.022; gh = 0.028;
    b.add('body', gMat, profile(fillet([[zF, Y + 0.026], [zG - 0.012, Y + 0.022], [zG, Y + 0.008], [zG, Y - 0.022], [zG - 0.02, Y - 0.03], [zF, Y - 0.032]], 0.006), 0.044, 0.005));
    for (let i = 0; i < Math.floor(g.len / 0.03); i++) for (const sx of [-1, 1]) b.add('body', 'dark', xf(box(0.002, 0.014, 0.012, 0.002), [sx * 0.0222, Y + 0.004, zF + 0.025 + i * 0.03]));
    topRail(b, 'body', zF + 0.006, zG - 0.016, railTop);
  } else if (g.type === 'shroud') {
    gw = gh = 0.028;
    b.add('body', gMat, xf(latheZ([[0.027, 0], [0.028, 0.01], [0.028, g.len - 0.012], [0.024, g.len]], 20), [0, Y, zF]));
    for (let i = 0; i < Math.floor(g.len / 0.04); i++) for (let j = 0; j < 8; j++) { const a = (j / 8) * Math.PI * 2 + (i % 2) * 0.39; b.add('body', 'dark', xf(new CylG(0.0045, 0.0045, 0.004, 8), [Math.cos(a) * 0.0272, Y + Math.sin(a) * 0.0272, zF + 0.025 + i * 0.037], [0, 0, a / D2R - 90])); }
    topRail(b, 'body', zF + 0.01, zF + g.len * 0.4, Y + 0.03);
  } else if (g.type === 'energy') {
    gw = 0.024; gh = 0.028;
    b.add('body', gMat, profile(fillet([[zF, Y + 0.026], [zG, Y + 0.018], [zG, Y - 0.02], [zF, Y - 0.03]], 0.006), 0.046, 0.006));
    for (let i = 0; i < Math.floor(g.len / 0.022); i++) b.add('body', 'black', xf(box(0.054, 0.004, 0.008, 0.0015), [0, Y + 0.022 - i * 0.0003, zF + 0.016 + i * 0.022]));
    for (const sx of [-1, 1]) b.add('body', P.glow, xf(box(0.0012, 0.004, g.len * 0.8, 0.0005), [sx * 0.0236, Y - 0.006, zF + g.len * 0.5]));
    topRail(b, 'body', zF + 0.008, zG - 0.03, railTop);
  }
  // ---------------- barrel + muzzle
  const br = cfg.barrel?.r ?? 0.0095, bLen = cfg.barrel?.len ?? 0.12;
  const bz0 = cfg.pump ? zF - 0.01 : g.type === 'none' ? zF : zG - 0.02;
  b.add('body', cfg.barrel?.mat || 'black', xf(cylZ(br, br, bLen + 0.02, 16), [0, Y, bz0 + (bLen + 0.02) / 2]));
  if (cfg.barrel?.fluted) for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; b.add('body', 'dark', xf(box(0.003, 0.0016, bLen * 0.8, 0.0006), [Math.cos(a) * br * 0.98, Y + Math.sin(a) * br * 0.98, bz0 + 0.02 + bLen * 0.5], [0, 0, a / D2R + 90])); }
  if (!cfg.pump && g.type !== 'none' && g.type !== 'shroud') { // gas block
    b.add('body', 'steel', xf(box(br * 2.5, br * 2.5, 0.022, 0.004, 2), [0, Y - 0.002, zG + 0.012]));
  }
  const mz = buildMuzzle(b, cfg.muzzle || 'hider', bz0 + bLen + 0.02, Y, br, P);
  b.marker('muzzle', [0, Y, mz + 0.004]);
  // ---------------- extras
  if (ex.has('coils')) for (let i = 0; i < 3; i++) {
    const cz = zG + 0.012 + i * (bLen * 0.28);
    b.add('body', 'copper', xf(coil(br + 0.009, 0.0024, 0.03, 4, 0), [0, Y, cz]));
    b.add('body', P.glow, xf(torusZ(br + 0.013, 0.0014, 20, 4), [0, Y, cz + 0.032]));
    b.add('body', 'black', xf(torusZ(br + 0.012, 0.003, 20, 5), [0, Y, cz]));
  }
  if (ex.has('rails2')) { // twin magnetic rails flanking the barrel
    for (const sx of [-1, 1]) {
      b.add('body', 'steel', xf(box(0.008, 0.026, bLen + 0.02, 0.002), [sx * (br + 0.008), Y, bz0 + (bLen + 0.02) / 2]));
      b.add('body', P.glow, xf(box(0.0012, 0.018, bLen * 0.9, 0.0004), [sx * (br + 0.0035), Y, bz0 + 0.01 + bLen * 0.45]));
    }
  }
  if (ex.has('fins')) for (let i = 0; i < 5; i++) b.add('body', 'g_heat', xf(box(0.05, 0.036, 0.003, 0.001), [0, Y, zF - 0.06 + i * 0.012]));
  if (ex.has('heatsink')) {
    for (let i = 0; i < 6; i++) b.add('body', 'steelLight', xf(box(w + 0.018, 0.003, 0.03, 0.001), [0, recTop + 0.0 - i * 0.0, zF + 0.02 + i * 0.022], [0, 0, 0]));
    b.add('body', 'g_heat', xf(box(w + 0.01, 0.004, g.len * 0.6, 0.001), [0, Y - 0.028, zF + g.len * 0.4]));
  }
  if (ex.has('light')) {
    const lz = zG - 0.07;
    b.add('body', 'black', xf(latheZ([[0.011, 0], [0.011, 0.05], [0.014, 0.058], [0.014, 0.07]], 14), [-gw - 0.009, Y - 0.004, lz]));
    b.add('body', 'lens', xf(cylZ(0.012, 0.012, 0.001, 14), [-gw - 0.009, Y - 0.004, lz + 0.0705]));
    b.add('body', 'black', xf(box(0.01, 0.016, 0.03, 0.003), [-gw - 0.0015, Y - 0.004, lz + 0.03]));
  }
  if (ex.has('laser')) {
    const lz = zG - 0.06;
    b.add('body', 'black', xf(box(0.018, 0.022, 0.05, 0.004), [gw + 0.009, Y + 0.002, lz]));
    b.add('body', 'g_red', xf(cylZ(0.0025, 0.0025, 0.001, 8), [gw + 0.009, Y + 0.006, lz + 0.0252]));
    b.add('body', 'lens', xf(cylZ(0.004, 0.004, 0.001, 10), [gw + 0.009, Y - 0.003, lz + 0.0252]));
  }
  if (ex.has('bipod')) {
    const bz = zG - 0.04;
    b.add('body', 'black', xf(box(0.03, 0.014, 0.03, 0.004), [0, Y - gh - 0.006, bz]));
    for (const sx of [-1, 1]) b.add('body', 'black', rod([sx * 0.01, Y - gh - 0.012, bz - 0.01], [sx * 0.012, Y - gh - 0.012, bz - 0.17], 0.0045, 8));
    for (const sx of [-1, 1]) b.add('body', 'rubber', xf(sphere(0.006, 8, 6), [sx * 0.012, Y - gh - 0.012, bz - 0.172]));
  }
  if (ex.has('carry')) {
    b.add('body', 'black', hose([[0, recTop + 0.005, zF - 0.06], [0, recTop + 0.05, zF - 0.04], [0, recTop + 0.055, zF + 0.04], [0, recTop + 0.005, zF + 0.06]], 0.006, 16, 6));
  }
  if (ex.has('battery')) {
    b.add('body', 'black', xf(box(0.022, 0.05, 0.1, 0.005, 2), [-(w / 2 + 0.013), Y - 0.01, zR + 0.06]));
    b.add('body', P.glow, xf(box(0.002, 0.004, 0.02, 0.001), [-(w / 2 + 0.0245), Y + 0.006, zR + 0.04]));
    b.add('body', 'rubber', hose([[-(w / 2 + 0.012), Y - 0.03, zR + 0.11], [-(w / 2 + 0.01), Y - 0.04, zF - 0.02], [-gw, Y - 0.02, zF + 0.03]], 0.003, 14, 5));
  }
  if (ex.has('hoses')) {
    b.add('body', 'rubber', hose([[w / 2, 0.035, magZ + 0.03], [w / 2 + 0.018, Y - 0.03, zF - 0.01], [gw + 0.004, Y - 0.012, zG - 0.04], [gw * 0.6, Y - 0.006, zG + 0.01]], 0.0045, 22, 6));
    b.add('body', 'steelLight', xf(box(0.012, 0.012, 0.016, 0.003), [w / 2 + 0.006, 0.04, magZ + 0.03]));
  }
  if (ex.has('saddle')) { // shell side-saddle on the left
    b.add('body', 'black', xf(box(0.008, 0.036, 0.11, 0.004), [w / 2 + 0.004, Y - 0.022, zF - 0.08]));
    for (let i = 0; i < 5; i++) {
      b.add('body', cfg.shellMat || 'shellRed', xf(latheZ([[0.0095, 0], [0.0095, 0.05], [0.006, 0.053]], 10).rotateX(Math.PI / 2), [w / 2 + 0.013, Y - 0.018, zF - 0.124 + i * 0.022]));
      b.add('body', 'brass', xf(cylY(0.0098, 0.014), [w / 2 + 0.013, Y - 0.029 - 0.006, zF - 0.124 + i * 0.022]));
    }
  }

  // ---------------- grip, guard, stock
  pistolGrip(b, 'body', P.grip, { top: 0.042, bot: -0.075, rake, w: 0.03, depth: 0.042 });
  triggerGuard(b, 'body', P.main === 'tan' ? 'steel' : P.main, { z0: 0.024, z1: 0.09, yTop: 0.042, yBot: 0.006, trigZ: 0.046, trigY: 0.024 });
  const stockEnd = bull ? zR - 0.045 : buildStock(b, cfg.stock || 'ar', zR, Y, P);

  // ---------------- optic / irons
  const oz = cfg.opticZ ?? (bull ? zF - 0.04 : zR + 0.135);
  const fz = cfg.pump ? bz0 + bLen - 0.012 : Math.min(zG - 0.02, oz + 0.38);
  if (cfg.pump && cfg.optic === 'irons') b.add('body', 'black', xf(box(0.012, railTop - 0.007 - (Y + br) + 0.004, 0.022, 0.002), [0, (railTop - 0.007 + Y + br - 0.004) / 2, fz]));
  const opt = buildOptic(b, cfg.optic || 'reflex', oz, railTop, P, { frontZ: cfg.optic === 'irons' ? fz : null, frontY: railTop, reticle: cfg.reticle });
  if (cfg.optic !== 'irons' && g.type !== 'none' && !cfg.pump) frontPost(b, 'body', zG - 0.02, railTop, 'black', null, true);
  b.marker('sight', opt.p);

  // ---------------- action
  const action = cfg.action || 'ch';
  if (action === 'ch' || action === 'bolt' || action === 'side') {
    b.node('bolt', 'body', [0, Y + 0.006, zF - 0.11]);
    b.add('bolt', 'steelLight', xf(box(0.004, 0.012, 0.046, 0.0015), [-(w / 2 - 0.001), 0, 0]));
  }
  if (action === 'ch') {
    b.node('charge', 'body', [0, recTop - 0.006, zR + 0.001]);
    b.add('charge', 'black', xf(box(0.012, 0.006, 0.03, 0.002), [0, 0, -0.008]));
    b.add('charge', 'black', xf(box(0.05, 0.007, 0.01, 0.003), [0, 0, -0.018]));
  } else if (action === 'side') {
    b.add('body', 'dark', xf(box(0.002, 0.008, 0.07, 0.002), [w / 2 + 0.0012, Y, zF - 0.08]));
    b.node('charge', 'body', [w / 2 + 0.004, Y, zF - 0.05]);
    b.add('charge', 'steelLight', xf(box(0.008, 0.007, 0.012, 0.002), [0.003, 0, 0]));
    b.add('charge', 'black', xf(cylX(0.004, 0.012, 10), [0.012, 0, 0]));
  } else if (action === 'bolt') {
    // left-side bolt handle (worked by the support hand after every shot)
    b.node('boltH', 'body', [w / 2, Y + 0.008, zR + 0.06]);
    b.add('boltH', 'steelLight', xf(cylX(0.0035, 0.04, 10), [0.02, 0, 0]));
    b.add('boltH', 'black', xf(sphere(0.0075, 12, 10), [0.042, -0.002, -0.004]));
    b.add('body', 'steel', xf(cylZ(0.009, 0.009, 0.1, 14), [w / 2 - 0.004, Y + 0.008, zR + 0.06]));
    b.add('body', 'dark', xf(box(0.002, 0.008, 0.08, 0.002), [w / 2 + 0.0011, Y + 0.008, zR + 0.07]));
  }
  // ---------------- magazine
  let MI = null;
  if (mag.type !== 'none' && mag.type !== 'tube') MI = buildMag(b, { ...mag, z: magZ }, Y, P);
  // ---------------- vertical grip (left hand)
  let lhRest, lhRestR, lhOpts;
  if (cfg.pump) { lhRest = cfg._lh; lhRestR = UNDER; lhOpts = { a: gw + 0.001, b: gh + 0.001, top: 0.03, thumb: 'along', beta: 18, hint: [0.55, 0.3] }; }
  else if (ex.has('vgrip')) {
    const vz = cfg.vgripZ ?? zF + g.len * 0.45;
    topRail(b, 'body', vz - 0.05, vz + 0.05, Y - gh - 0.001, 'black', 0.02);
    b.add('body', 'black', xf(box(0.022, 0.012, 0.04, 0.003), [0, Y - gh - 0.01, vz]));
    b.add('body', P.furn, profile(fillet([[vz - 0.018, Y - gh - 0.014], [vz + 0.018, Y - gh - 0.014], [vz + 0.016, Y - gh - 0.12], [vz - 0.016, Y - gh - 0.12]], [0, 0, 0.012, 0.012]), 0.03, 0.008));
    for (let i = 0; i < 3; i++) b.add('body', 'rubber', xf(box(0.032, 0.004, 0.026, 0.002), [0, Y - gh - 0.044 - i * 0.022, vz]));
    lhRest = [0, Y - gh - 0.035, vz]; lhRestR = [-8, 0, 0];
    lhOpts = { a: 0.0155, b: 0.016, top: 0.028, thumb: 'wrap', curl: 0.1 };
    b.markerG('lh', lhRest, 'body', lhRestR);
  } else {
    lhRest = [0, Y - 0.004, cfg.lhZ ?? (zF + Math.min(g.len * 0.55, 0.13))]; lhRestR = UNDER;
    lhOpts = { a: gw + 0.001, b: gh + 0.001, top: 0.03, thumb: 'along', beta: 18, hint: [0.55, 0.3] };
    b.markerG('lh', lhRest, 'body', lhRestR);
  }
  b.markerG('eject', [-(w / 2 + 0.003), Y + 0.007, zF - 0.11]);
  b.markerG('rh', [0, 0, 0], 'body', [rake, 0, 0]);
  const gun = b.build(decalMaterial(cfg.id, cfg.decal || [cfg.id.toUpperCase()], cfg.accentHex || '#e8b818'));

  // ---------------- spec
  const pose = POSE[cfg.pose || 'rifle'];
  const spec = {
    length: mz - stockEnd + 0.02,
    hands: {
      R: { marker: 'rh', opts: { a: 0.0155, b: 0.021, top: 0.026, trigger: toGrip([0, 0.024, 0.046], rake), thumb: 'side' } },
      L: { marker: 'lh', opts: lhOpts },
    },
    hip: cfg.hip || pose.hip, hipRot: cfg.hipRot || pose.hipRot, adsDist: cfg.adsDist ?? opt.ads,
    shoulderR: pose.shoulderR, shoulderL: pose.shoulderL,
    recoil: cfg.recoil || { kick: 0.035, rise: 0.04, roll: 0.03, side: 0.015 }, recoilK: cfg.recoilK,
    flash: cfg.flash || { color: 0xffb050, scale: 1 }, casing: cfg.casing === undefined ? 'rifle' : cfg.casing,
    display: cfg.display !== false && !bull ? { w: 0.034, h: 0.018 } : undefined,
    glows: cfg.glows,
    anim: cfg.anim,
  };
  if (cfg.pump) {
    spec.perShell = true; spec.casingOnFire = false;
    spec.reload = shellReload({ shell: 'vm_shell', port: [0, 0.02, zF - 0.08], pouch: [0.1, -0.28, 0.12], shellR: [90, 0, 0], tilt: [6, 10, -34], tiltP: [-0.06, 0.06, 0.02] });
  } else if (MI) {
    const boltSpec = action === 'ch' ? { node: 'charge', nodes: ['bolt'], pull: [0, 0, -0.05], hand: [0.02, recTop + 0.0, zR - 0.025], handR: [80, 0, 90] }
      : action === 'side' ? { node: 'charge', nodes: ['bolt'], pull: [0, 0, -0.05], hand: [w / 2 + 0.022, Y, zF - 0.05], handR: [0, 0, 80] }
        : action === 'bolt' ? { node: 'boltH', pull: [0, 0, -0.06], hand: [w / 2 + 0.05, Y + 0.004, zR + 0.056], handR: [0, 0, 80] } : null;
    spec.reload = magReload({
      mag: 'mag', magPos: MI.MP, hold: MI.hold, holdR: MI.holdR,
      out: MI.out, pouch: [0.12 + (MI.MP[0] || 0), -0.3, magZ], pre: [0, -0.05, 0.004], preR: [-10, 0, 0],
      tilt: [10, -6, -24], tiltP: [-0.05, 0.06, 0.02], lhRest, lhRestR, bolt: boltSpec, boltTilt: action === 'bolt' ? [0, 14, 18] : action === 'side' ? [0, 8, 20] : [-4, 12, -10],
      custom: cfg.reloadCustom,
    });
  }
  // fire-cycle animation (bolt carrier, bolt action, pump, glows)
  const boltT = cfg.boltCycle ?? 0.62;
  const fireGlowKeys = cfg.glows || [];
  spec.onInit = (rig) => {
    if (cfg.pump) {
      const n = rig.nodes.vm_shell;
      if (n && rig.handL) { rig.handL.hand.add(n); n.position.set(0, 0.035, 0); n.rotation.set(-Math.PI / 2, 0, 0); n.userData.rest = { p: [0, 0.035, 0], r: [-Math.PI / 2, 0, 0] }; n.visible = false; }
      rig.rackT = 9;
    }
    rig.heatK = 0;
    cfg.onInit?.(rig);
  };
  spec.onFire = (rig) => { if (cfg.pump) rig.rackT = -0.12; if (action === 'bolt') rig.boltT = -0.1; cfg.onFire?.(rig); };
  const _lp = [0, 0, 0], _lr = [0, 0, 0];
  const boltKeysP = action === 'bolt' ? (() => {
    const h = [w / 2 + 0.05, Y + 0.004, zR + 0.056];
    return [[0, lhRest], [0.22, h], [0.36, add(h, [0, 0.02, 0])], [0.55, add(h, [0, 0.02, -0.06])], [0.72, add(h, [0, 0.02, 0])], [0.82, h], [1, lhRest]];
  })() : null;
  const boltKeysR = action === 'bolt' ? [[0, lhRestR], [0.22, [0, 0, 80]], [0.82, [0, 0, 80]], [1, lhRestR]] : null;
  spec.onUpdate = (rig, dt, s) => {
    if (cfg.pump) {
      rig.rackT = (rig.rackT ?? 9) + dt;
      const T = cfg.rackTime ?? 0.34, t = rig.rackT;
      let k = 0;
      if (t > 0 && t < T) k = t < T * 0.45 ? t / (T * 0.45) : 1 - (t - T * 0.45) / (T * 0.55);
      if (t > T * 0.4 && !rig.racked) { rig.racked = true; if (rig.shots) rig.ejectCasing(1); }
      if (t < 0) rig.racked = false;
      setNode(rig.nodes.pump, [0, 0, -0.075 * k]);
      rig.off.r.x -= 0.04 * k; rig.off.p.z += 0.008 * k;
    } else if (action === 'bolt' && !rig.reload.active) {
      rig.boltT = (rig.boltT ?? 9) + dt;
      const u = rig.boltT / boltT;
      if (u > 0 && u < 1) {
        // support hand leaves the stock, lifts the handle, runs it back (ejects), forward, down, returns
        kf(boltKeysP, u, _lp); kf(boltKeysR, u, _lr);
        rig.setLeftHand(_lp, _lr, 1);
        const lift = kf([[0, 0], [0.3, 0], [0.38, 1], [0.74, 1], [0.8, 0]], u);
        const pull = kf([[0, 0], [0.38, 0], [0.55, 1], [0.7, 0]], u);
        setNode(rig.nodes.boltH, [0, 0, -0.06 * pull], [0, 0, 70 * lift]);
        setNode(rig.nodes.bolt, [0, 0, -0.06 * pull]);
        rig.off.r.z += 0.12 * Math.sin(u * Math.PI); rig.off.r.y += 0.05 * Math.sin(u * Math.PI);
        if (pull > 0.9 && !rig.boltEj) { rig.boltEj = true; rig.ejectCasing(1); }
      } else { rig.boltEj = false; setNode(rig.nodes.boltH); }
    } else if (!rig.reload.active && rig.nodes.bolt) cycleNode(rig, 'bolt', [0, 0, -0.042], 0.03, 0.04);
    if (fireGlowKeys.length) {
      const fk = rig.shots ? Math.max(0, 1 - rig.fireT / 0.18) : 0;
      const ch = s.charge || 0, heat = s.heat || 0, spin = s.spin || 0;
      rig.heatK = Math.max(heat, (rig.heatK || 0) - dt * 0.5 + (fk > 0.95 ? 0.03 : 0));
      for (const k of fireGlowKeys) {
        if (k === 'g_heat') glowMix(rig, k, 0.12 + rig.heatK * rig.heatK * 10, 1, 0.35, 0.08, 1);
        else glowLevel(rig, k, (0.55 + ch * ch * 2.2 + fk * 2.2 + spin * 0.6) * (rig.reload.active ? 0.5 : 1) + (ch > 0.98 ? Math.sin(rig.t * 40) * 0.3 : 0));
      }
    }
    cfg.onUpdate?.(rig, dt, s);
  };
  if (action === 'bolt') spec.casingOnFire = false;
  return { template: gun, spec };
}

// ============================================================================ BREAK-ACTION archetype
/** Double gun (stocked) or single-barrel launcher pistol. cfg: { id, barrels:1|2, bore, len, stock, P, launcher, rake } */
export function forgeBreak(cfg) {
  const P = { main: 'steelLight', furn: 'wood', grip: 'wood', accent: 'yellow', ...(cfg.P || {}) };
  const b = new GunBuilder(cfg.id);
  const n = cfg.barrels ?? 2, bore = cfg.bore ?? 0.0145, BX = n === 2 ? bore : 0, rake = cfg.rake ?? 20;
  const Y = cfg.Y ?? 0.072, L = cfg.len ?? 0.46;
  const W = n === 2 ? bore * 4 + 0.006 : bore * 2.4 + 0.01;
  // action block
  b.add('body', P.main, profile(fillet([[-0.05, 0.04], [-0.05, Y + 0.016], [0.072, Y + 0.016], [0.072, 0.044], [0.03, 0.034], [0.0, 0.036]], [0.008, 0.01, 0.003, 0.004, 0.004, 0.004]), W, 0.004));
  for (const sx of [-1, 1]) b.add('body', 'steel', xf(box(0.002, 0.03, 0.08, 0.001), [sx * (W / 2 + 0.0002), Y - 0.008, 0.01]));
  b.add('body', 'decal', xf(new PlaneG(0.05, 0.05), [W / 2 + 0.0005, Y - 0.01, 0.018], [0, 90, 0]));
  b.add('body', 'steel', xf(box(0.014, 0.006, 0.03, 0.002), [0, Y + 0.018, 0.04], [0, 0, 0]));
  // lever
  b.add('body', 'steel', xf(box(0.008, 0.005, 0.03, 0.002), [0, Y + 0.02, -0.02], [0, 22, 0]));
  pistolGrip(b, 'body', P.grip, { top: 0.04, bot: -0.075, rake, w: 0.03, depth: 0.044, grooves: false, beaver: 0.006, cap: 'steel' });
  triggerGuard(b, 'body', 'steel', { z0: 0.005, z1: 0.07, yTop: 0.036, yBot: 0.004, w: 0.01, trigZ: 0.028, trigY: 0.02 });
  let stockEnd = -0.06;
  if (cfg.stock) {
    b.add('body', P.furn, profile(fillet([[-0.05, Y + 0.012], [-0.36, Y + 0.0], [-0.37, Y - 0.12], [-0.33, Y - 0.13], [-0.12, Y - 0.06], [-0.05, Y - 0.04]], [0, 0.01, 0.01, 0.014, 0.04, 0]), 0.04, 0.009));
    b.add('body', 'rubber', xf(box(0.044, 0.13, 0.014, 0.006, 2), [0, Y - 0.06, -0.372], [-4, 0, 0]));
    for (let i = 0; i < 6; i++) b.add('body', 'dark', xf(sbox(0.041, 0.0015, 0.004), [0, Y - 0.02 - i * 0.006, -0.08 - i * 0.004]));
    stockEnd = -0.38;
  }
  // hammers
  for (const [nm, sx] of n === 2 ? [['hamL', 1], ['hamR', -1]] : [['hamR', 0]]) {
    b.node(nm, 'body', [sx * bore * 0.85, Y + 0.008, -0.03]);
    b.addG(nm, 'steel', profile(fillet([[-0.034, Y + 0.006], [-0.05, Y + 0.028], [-0.044, Y + 0.034], [-0.026, Y + 0.018], [-0.026, Y + 0.006]], 0.002), 0.007, 0.001), [sx * bore * 0.85, 0, 0]);
  }
  // barrels hinge
  b.node('barrels', 'body', [0, 0.038, 0.07]);
  for (let i = 0; i < n; i++) {
    const sx = n === 2 ? (i ? 1 : -1) : 0;
    b.addG('barrels', P.barrel || 'black', xf(latheZ([[bore, 0], [bore, L - 0.02], [bore + 0.0008, L - 0.015], [bore + 0.0008, L], [bore - 0.003, L]], 20), [sx * BX, Y, 0.072]));
    b.addG('barrels', 'dark', xf(cylZ(bore - 0.0033, bore - 0.0033, 0.002, 16), [sx * BX, Y, 0.072 + L - 0.001]));
    b.addG('barrels', cfg.launcher ? 'olive' : 'shellRed', xf(cylZ(bore - 0.0037, bore - 0.0037, 0.002, 12), [sx * BX, Y, 0.0715]));
    b.addG('barrels', 'brass', xf(torusZ(bore - 0.0035, 0.0015, 12, 4), [sx * BX, Y, 0.0718]));
  }
  if (cfg.launcher) {
    // ladder sight + heavy collar
    b.addG('barrels', 'steel', xf(latheZ([[bore + 0.004, 0], [bore + 0.006, 0.004], [bore + 0.006, 0.03], [bore + 0.004, 0.034]], 24), [0, Y, 0.09]));
    b.addG('barrels', 'hazard', xf(cylZ(bore + 0.0012, bore + 0.0012, 0.03, 24, true), [0, Y, 0.072 + L - 0.04]));
  } else {
    b.addG('barrels', 'steel', xf(box(0.012, 0.008, L - 0.02, 0.002), [0, Y + bore - 0.002, 0.072 + L / 2]));
    b.addG('barrels', 'brass', xf(sphere(0.0022, 6, 4), [0, Y + bore + 0.004, 0.072 + L - 0.012]));
  }
  b.addG('barrels', 'black', xf(box(n === 2 ? 0.016 : 0.012, 0.012, L - 0.02, 0.003), [0, Y - bore + 0.003, 0.072 + L / 2]));
  // forend
  const fz1 = 0.08 + Math.min(0.24, L * 0.5);
  b.addG('barrels', P.furn, profile(fillet([[0.08, 0.034], [0.08, Y - bore + 0.002], [fz1, Y - bore + 0.002], [fz1 + 0.01, Y - bore - 0.008], [fz1, 0.036], [0.1, 0.028]], 0.006), W + 0.004, 0.006));
  b.addG('barrels', 'steel', xf(box(W - 0.006, 0.016, 0.02, 0.003), [0, 0.046, 0.085]));
  for (let i = 0; i < 4; i++) b.addG('barrels', 'dark', xf(sbox(W + 0.0045, 0.002, 0.012), [0, 0.042, 0.13 + i * 0.022]));
  const sightY = Y + (cfg.launcher ? bore + 0.012 : bore + 0.006);
  if (cfg.launcher) {
    b.add('body', 'black', xf(box(0.016, 0.01, 0.01, 0.002), [0, Y + 0.022, -0.035]));
    b.addG('barrels', 'black', xf(box(0.004, 0.022, 0.004, 0.001), [0, Y + bore + 0.011, 0.072 + L - 0.03]));
    b.marker('sight', [0, Y + 0.027, -0.035]);
  } else b.marker('sight', [0, sightY, -0.03]);
  b.marker('muzzle', [BX, Y, 0.072 + L + 0.005], 'body');
  // fresh shells / grenade in the left hand (viewmodel only)
  b.node('vm_shells', 'body', [0, 0, 0]);
  for (let i = 0; i < n; i++) {
    const sx = n === 2 ? (i ? 1 : -1) : 0;
    if (cfg.launcher) {
      b.add('vm_shells', 'olive', latheZ([[0.0001, -0.05], [bore - 0.004, -0.05], [bore - 0.003, -0.04], [bore - 0.003, 0.01], [bore - 0.006, 0.03], [0.008, 0.05], [0.0001, 0.054]], 16));
      b.add('vm_shells', 'brass', xf(cylZ(bore - 0.003, bore - 0.003, 0.016, 16), [0, 0, -0.042]));
    } else {
      b.add('vm_shells', 'shellRed', xf(latheZ([[bore - 0.004, 0.0], [bore - 0.004, 0.06], [bore - 0.007, 0.064]], 12), [sx * BX, 0, -0.03]));
      b.add('vm_shells', 'brass', xf(latheZ([[bore - 0.0033, -0.002], [bore - 0.0033, 0.014]], 12), [sx * BX, 0, -0.03]));
    }
  }
  b.markerG('eject', [0, Y, 0.08]);
  b.markerG('rh', [0, 0, 0], 'body', [rake, 0, 0]);
  const lhRest = [0, 0.04, Math.min(0.17, fz1 - 0.04)], lhRestR = UNDER;
  b.markerG('lh', lhRest, 'body', lhRestR);
  const gun = b.build(decalMaterial(cfg.id, cfg.decal, cfg.accentHex || '#e8b818'));
  const open = cfg.launcher ? 40 : 34;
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
      if (t > 0.25 && !rig.ejected) { rig.ejected = true; if (!cfg.launcher) rig.ejectCasing(n, 0.5); }
      if (t < 0.2) rig.ejected = false;
    },
    end(rig) { rig.ejected = false; },
  });
  const stocked = !!cfg.stock;
  return {
    template: gun,
    spec: {
      length: 0.072 + L - stockEnd,
      hands: {
        R: { marker: 'rh', opts: { a: 0.016, b: 0.022, top: 0.022, trigger: toGrip([0, 0.02, 0.028], rake), thumb: 'side' } },
        L: { marker: 'lh', opts: { a: W / 2 + 0.004, b: 0.024, top: 0.03, thumb: 'along', beta: 18, hint: [0.55, 0.3] } },
      },
      hip: stocked ? [0.24, -0.25, -0.5] : [0.15, -0.2, -0.42], hipRot: stocked ? [4, 14, -4] : [3, 9, -2],
      adsDist: stocked ? 0.27 : 0.3, shoulderR: stocked ? [0.3, -0.5, -0.2] : [0.25, -0.5, -0.1], shoulderL: stocked ? [-0.25, -0.55, -0.5] : [-0.15, -0.55, -0.3],
      recoil: cfg.recoil || { kick: 0.09, rise: 0.2, roll: 0.05, side: 0.03 }, recoilK: cfg.recoilK ?? 150,
      flash: cfg.flash || { color: 0xffa040, scale: 1.7 }, casing: cfg.launcher ? null : 'shell', casingOnFire: false, ejectDir: [0.7, 1.3, -0.5],
      reload,
      onInit(rig) {
        const nd = rig.nodes.vm_shells;
        if (nd && rig.handL) { rig.handL.hand.add(nd); nd.position.set(0, 0.005, -0.03); nd.rotation.set(-Math.PI / 2, 0, 0); nd.userData.rest = { p: [0, 0.005, -0.03], r: [-Math.PI / 2, 0, 0] }; nd.visible = false; }
      },
      onUpdate(rig, dt, s) {
        const ammo = rig.reload.active ? n : (s.ammo ?? n);
        if (n === 2) rig.muzzle.position.x = ammo >= 2 ? -BX : BX;
        setNode(rig.nodes.hamR, null, [ammo < n ? 28 : 0, 0, 0]);
        if (n === 2) setNode(rig.nodes.hamL, null, [ammo < 1 ? 28 : 0, 0, 0]);
        if (!rig.reload.active && rig.nodes.vm_shells) rig.nodes.vm_shells.visible = false;
      },
    },
  };
}

// ============================================================================ PISTOL archetype
/**
 * cfg: { id, P, rake, slideLen, Y, frameW, comp, extMag, lever(front grip), energy(heat, no mag), rail(charge coils),
 *   tritium, magExtra, slideTravel, flashScale }
 */
export function forgePistol(cfg) {
  const P = { frame: 'polySmooth', slide: 'steel', grip: 'polymer', accent: 'yellow', glow: 'g_cyan', ...(cfg.P || {}) };
  const b = new GunBuilder(cfg.id);
  const Y = cfg.Y ?? 0.062, rake = cfg.rake ?? 17, SL = cfg.slideLen ?? 0.195, w = cfg.frameW ?? 0.025;
  const zS0 = -0.04, zS1 = zS0 + SL, top = Y + 0.019 + (cfg.slideH || 0);
  // frame + rail
  b.add('body', P.frame, profile(fillet([[-0.034, 0.03], [-0.04, 0.046], [zS1 - 0.01, 0.046], [zS1 - 0.01, 0.028], [0.08, 0.024], [0.064, 0.008], [0.04, 0.026], [0.02, 0.03]], 0.003), w - 0.001, 0.003));
  topRail(b, 'body', 0.085, zS1 - 0.016, 0.026, P.frame, 0.02);
  pistolGrip(b, 'body', P.grip, { top: 0.036, bot: -0.085, rake, w: w + 0.002, depth: 0.044, grooves: !!cfg.grooves, beaver: 0.016, cap: cfg.capMat || P.frame });
  triggerGuard(b, 'body', P.frame, { z0: 0.02, z1: 0.072, yTop: 0.034, yBot: 0.004, w: 0.014, trigZ: 0.036, trigY: 0.02 });
  b.add('body', 'decal', xf(new PlaneG(0.04, 0.04), [w / 2 + 0.0003, 0.036, 0.085], [0, 90, 0]));
  // slide
  b.node('slide', 'body', [0, 0, 0]);
  const cut = cfg.energy || cfg.rail ? [] : cfg.ported ? [fillet([[0.06, Y - 0.002], [0.11, Y - 0.002], [0.11, Y + 0.012], [0.06, Y + 0.012]], 0.004).reverse()] : [];
  b.add('slide', P.slide, profile(fillet([[zS0, 0.046], [zS0, top - 0.007], [zS0 + 0.006, top], [zS1, top], [zS1 + 0.007, top - 0.007], [zS1 + 0.007, 0.046]], [0.002, 0.003, 0.003, 0.003, 0.003, 0.002]), w, 0.003, cut));
  for (const sx of [-1, 1]) for (let i = 0; i < 7; i++) b.add('slide', 'dark', xf(sbox(0.0012, 0.022, 0.0022), [sx * (w / 2), Y + 0.001, zS0 + 0.006 + i * 0.0045]));
  b.add('slide', P.accent === 'none' ? P.slide : P.accent, xf(box(w + 0.001, 0.004, 0.05, 0.001), [0, top + 0.0005, zS0 + 0.08]));
  b.add('slide', 'dark', xf(box(0.002, 0.012, 0.03, 0.001), [-(w / 2 + 0.0002), Y + 0.008, 0.045]));
  b.add('slide', 'black', xf(box(0.02, 0.008, 0.012, 0.002), [0, top + 0.003, -0.025]));
  b.add('slide', 'g_tritium', xf(sphere(0.0011, 6, 4), [0.006, top + 0.005, -0.0312]));
  b.add('slide', 'g_tritium', xf(sphere(0.0011, 6, 4), [-0.006, top + 0.005, -0.0312]));
  const fz = zS1 - 0.01;
  b.add('slide', 'black', xf(box(0.006, 0.006, 0.01, 0.0015), [0, top + 0.003, fz]));
  b.add('slide', 'g_tritium', xf(sphere(0.0011, 6, 4), [0, top + 0.0052, fz - 0.005]));
  b.marker('sight', [0, top + 0.0052, -0.03]);
  let mz = zS1 + 0.008;
  b.add('slide', 'dark', xf(cylZ(0.0045, 0.0045, 0.002, 10), [0, Y, zS1 + 0.0075]));
  if (cfg.comp) { mz = buildMuzzle(b, 'comp', zS1 + 0.008, Y, 0.009, P, 'body'); }
  if (cfg.energy) {
    // emitter shroud, cooling vents, cell window
    mz = buildMuzzle(b, 'emitter', zS1 + 0.008, Y, 0.007, P, 'body');
    for (const sx of [-1, 1]) {
      b.add('slide', P.glow, xf(box(0.0012, 0.004, SL * 0.55, 0.0005), [sx * (w / 2 + 0.0004), Y + 0.006, zS0 + SL * 0.55]));
      for (let i = 0; i < 5; i++) b.add('slide', 'g_heat', xf(sbox(0.0015, 0.012, 0.004), [sx * (w / 2 + 0.0002), Y + 0.006, zS0 + 0.04 + i * 0.008]));
    }
  }
  if (cfg.rail) {
    // twin rails + coils ahead of the slide
    for (const sx of [-1, 1]) b.add('body', 'steel', xf(box(0.006, 0.02, 0.09, 0.002), [sx * 0.012, Y, zS1 + 0.05]));
    for (let i = 0; i < 3; i++) b.add('body', 'copper', xf(torusZ(0.011, 0.0028, 16, 5), [0, Y, zS1 + 0.018 + i * 0.028]));
    for (const sx of [-1, 1]) b.add('body', P.glow, xf(box(0.0012, 0.012, 0.08, 0.0004), [sx * 0.0088, Y, zS1 + 0.05]));
    b.add('body', 'black', xf(box(0.03, 0.01, 0.1, 0.003), [0, Y - 0.018, zS1 + 0.045]));
    mz = zS1 + 0.098;
  }
  if (cfg.lever) {
    // short slides end behind the foregrip: carry the frame out over it, with the barrel on top
    if (zS1 < 0.145) {
      b.add('body', P.frame, profile(fillet([[0.06, 0.028], [0.06, 0.046], [0.142, 0.046], [0.148, 0.036], [0.146, 0.018], [0.104, 0.018]], 0.003), w - 0.001, 0.003));
      b.add('body', 'steel', xf(cylZ(0.0085, 0.0085, 0.152 - zS1, 14), [0, Y, (zS1 + 0.152) / 2]));
      b.add('body', 'black', xf(cylZ(0.0115, 0.0115, 0.02, 14), [0, Y, 0.15]));
      b.add('body', 'dark', xf(cylZ(0.0045, 0.0045, 0.002, 10), [0, Y, 0.1605]));
      mz = 0.16;
    }
    b.add('body', 'black', xf(box(0.02, 0.01, 0.02, 0.003), [0, 0.02, 0.125]));
    b.add('body', P.grip, profile(fillet([[0.11, 0.022], [0.14, 0.022], [0.138, -0.07], [0.112, -0.07]], [0, 0, 0.01, 0.01]), 0.026, 0.007));
    b.add('body', P.accent === 'none' ? 'black' : P.accent, xf(box(0.028, 0.006, 0.03, 0.002), [0, -0.07, 0.125]));
  }
  b.marker('muzzle', [0, Y, mz + 0.004]);
  if (cfg.light) {
    b.add('body', 'black', xf(box(0.026, 0.02, 0.05, 0.004), [0, 0.012, 0.125]));
    b.add('body', 'lens', xf(cylZ(0.008, 0.008, 0.001, 12), [0, 0.012, 0.1505]));
  }
  // magazine (in the grip) — energy pistols vent instead of reloading
  const r = rake * D2R, mtop = 0.032, mbot = -0.084;
  const MP = [0, mtop, mtop * Math.tan(r) - 0.004];
  b.node('mag', 'body', MP, [rake, 0, 0]);
  const len = mtop - mbot + (cfg.magExtra || 0);
  b.add('mag', cfg.rail ? 'steelLight' : 'steel', xf(box(0.021, len, 0.032, 0.003), [0, -len / 2, 0]));
  b.add('mag', cfg.magBase || 'black', xf(box(0.025, 0.01, 0.04, 0.003, 2), [0, -len - 0.002, 0.002]));
  if (cfg.rail) b.add('mag', P.glow, xf(box(0.0012, len * 0.5, 0.004, 0.0004), [0.0112, -len * 0.55, 0.01]));
  else b.add('mag', 'brass', xf(cylZ(0.0045, 0.0045, 0.02, 8), [0, -0.002, 0.004]));
  b.markerG('eject', [-0.012, top, 0.045]);
  b.markerG('rh', [0, 0, 0], 'body', [rake, 0, 0]);
  const lhRest = cfg.lever ? [0, -0.02, 0.125] : [0.003, -0.006, 0.006], lhRestR = cfg.lever ? [-6, 0, 0] : [rake + 4, 0, 0];
  b.markerG('lh', lhRest, 'body', lhRestR);
  const gun = b.build(decalMaterial(cfg.id, cfg.decal, cfg.accentHex || '#5dff8a'));
  const travel = cfg.slideTravel ?? (cfg.energy || cfg.rail ? 0.0 : 0.028);
  const fk = (rig) => (rig.shots ? Math.max(0, 1 - rig.fireT / 0.2) : 0);
  return {
    template: gun,
    spec: {
      length: mz + 0.05,
      hands: cfg.lever ? {
        R: { marker: 'rh', opts: { a: 0.0145, b: 0.02, top: 0.022, trigger: toGrip([0, 0.02, 0.036], rake), thumb: 'side' } },
        L: { marker: 'lh', opts: { a: 0.0135, b: 0.015, top: 0.022, thumb: 'wrap', curl: 0.1 } },
      } : {
        R: { marker: 'rh', opts: { a: 0.0145, b: 0.02, top: 0.022, trigger: toGrip([0, 0.02, 0.036], rake), thumb: 'side' } },
        L: { marker: 'lh', opts: { a: 0.027, b: 0.03, top: 0.012, thumb: 'side', curl: 0.0 } },
      },
      hip: [0.095, -0.14, -0.44], hipRot: [1, 5, 0], adsDist: 0.36 - (cfg.rail ? 0.04 : 0), shoulderR: [0.26, -0.5, -0.05], shoulderL: [-0.26, -0.52, -0.15],
      recoil: cfg.recoil || { kick: 0.03, rise: 0.09, roll: 0.02, side: 0.02 }, recoilK: cfg.recoilK ?? 240,
      flash: cfg.flash || { color: 0xffc060, scale: 0.75 }, casing: cfg.energy || cfg.rail ? null : 'pistol', ejectDir: [1.3, 1.6, 0.2],
      glows: cfg.energy || cfg.rail ? [P.glow, 'g_heat'] : undefined,
      reload: cfg.energy ? null : pistolReload({
        mag: 'mag', magPos: MP, hold: [0, -0.08 - (cfg.magExtra || 0) * 0.6, 0.012], holdR: [rake, 0, 0], pouch: [0.06, -0.3, 0.0],
        lhRest, lhRestR, slide: travel ? 'slide' : null, slideTravel: travel, tilt: [6, 22, -28],
      }),
      onUpdate(rig, dt, s) {
        if (cfg.energy || cfg.rail) {
          const ch = s.charge || 0, heat = s.heat || 0;
          glowLevel(rig, P.glow, 0.6 + ch * ch * 2.4 + fk(rig) * 2 + (ch > 0.98 ? Math.sin(rig.t * 40) * 0.3 : 0));
          rig.heatK = Math.max(heat, (rig.heatK || 0) - dt * 0.6 + (rig.fireT < dt * 1.5 ? 0.1 : 0));
          glowMix(rig, 'g_heat', 0.12 + rig.heatK * rig.heatK * 10, 1, 0.35, 0.08, 1);
        }
        if (rig.reload.active || !travel) return;
        const k = cycleK(rig, 0.025, 0.04);
        const lock = (s.ammo ?? 1) <= 0 && rig.shots > 0 ? 1 : 0;
        setNode(rig.nodes.slide, [0, 0, -travel * Math.max(k, lock)]);
      },
    },
  };
}

// ============================================================================ REVOLVER archetype
/** cfg: { id, P, barrelLen, chambers, scale, rake, top (shroud), comp } */
export function forgeRevolver(cfg) {
  const P = { frame: 'steelLight', grip: 'wood', ...(cfg.P || {}) };
  const b = new GunBuilder(cfg.id);
  const N = cfg.chambers ?? 6, BL = cfg.barrelLen ?? 0.15, S = cfg.scale ?? 1;
  const Y = 0.074 * S, rake = cfg.rake ?? 22, YC = Y - 0.017 * S, CZ0 = 0.002, CL = 0.052 * S, CR = 0.0255 * S, FW = 0.028 * S;
  b.add('body', P.frame, profile(fillet([[-0.045, 0.034], [-0.05, 0.072 * S], [-0.035, 0.094 * S], [0.065, 0.094 * S], [0.065, 0.03], [0.05, 0.022], [0.0, 0.026], [-0.02, 0.034]], [0.006, 0.01, 0.006, 0.004, 0.004, 0.004, 0.004, 0.004]), FW, 0.003, [fillet([[CZ0 - 0.002, 0.034], [CZ0 + CL + 0.002, 0.034], [CZ0 + CL + 0.002, 0.094 * S - 0.01], [CZ0 - 0.002, 0.094 * S - 0.01]], 0.003).reverse()]));
  const bz1 = 0.065 + BL;
  b.add('body', P.frame, profile(fillet([[0.065, Y - 0.014 * S], [0.065, 0.094 * S], [bz1 - 0.005, 0.09 * S], [bz1, 0.084 * S], [bz1, Y - 0.022 * S], [bz1 - 0.025, Y - 0.028 * S], [0.09, Y - 0.03 * S]], 0.004), 0.022 * S, 0.003));
  b.add('body', P.rib || 'steel', xf(box(0.012, 0.006, BL, 0.002), [0, 0.096 * S, 0.065 + BL / 2]));
  for (let i = 0; i < Math.floor(BL / 0.02); i++) b.add('body', 'dark', xf(sbox(0.0122, 0.004, 0.008), [0, 0.096 * S, 0.08 + i * 0.02]));
  b.add('body', P.rib || 'steel', profile(fillet([[bz1 - 0.025, 0.1 * S], [bz1 - 0.011, 0.1 * S], [bz1 - 0.011, 0.111 * S], [bz1 - 0.015, 0.111 * S]], 0.001), 0.006, 0.001));
  b.add('body', 'g_tritium', xf(sphere(0.0013, 6, 4), [0, 0.111 * S - 0.0018, bz1 - 0.013]));
  b.add('body', 'dark', xf(cylZ(0.0058 * S, 0.0058 * S, 0.002, 12), [0, Y, bz1 + 0.0005]));
  if (cfg.ports) for (const sx of [-1, 1]) for (let i = 0; i < 4; i++) b.add('body', 'dark', xf(sbox(0.002, 0.012, 0.0025), [sx * 0.011 * S, 0.084 * S, bz1 - 0.025 + i * 0.006]));
  if (cfg.underlug) b.add('body', P.frame, xf(box(0.016 * S, 0.016, BL * 0.9, 0.004), [0, Y - 0.03 * S, 0.065 + BL * 0.48]));
  b.add('body', 'black', xf(box(0.014, 0.01, 0.014, 0.002), [0, 0.098 * S, -0.03]));
  b.add('body', 'g_tritium', xf(sphere(0.0011, 6, 4), [0.004, 0.098 * S + 0.0055, -0.036]));
  b.add('body', 'g_tritium', xf(sphere(0.0011, 6, 4), [-0.004, 0.098 * S + 0.0055, -0.036]));
  b.marker('sight', [0, 0.111 * S - 0.0018, -0.036]);
  b.marker('muzzle', [0, Y, bz1 + 0.005]);
  b.add('body', 'decal', xf(new PlaneG(0.05, 0.05), [0.0113 * S, 0.07 * S, 0.065 + BL * 0.5], [0, 90, 0]));
  pistolGrip(b, 'body', P.grip, { top: 0.034, bot: -0.08, rake, w: 0.03, depth: 0.04, grooves: true, beaver: 0.0, cap: 'steelLight' });
  triggerGuard(b, 'body', P.frame, { z0: 0.0, z1: 0.06, yTop: 0.032, yBot: 0.002, w: 0.01, trigZ: 0.028, trigY: 0.018 });
  b.node('hammer', 'body', [0, 0.075 * S, -0.042]);
  b.addG('hammer', 'steel', profile(fillet([[-0.046, 0.07 * S], [-0.06, 0.098 * S], [-0.054, 0.104 * S], [-0.036, 0.088 * S], [-0.036, 0.07 * S]], 0.002), 0.008, 0.001));
  b.node('crane', 'body', [0.012, YC - 0.026 * S, CZ0 + CL / 2]);
  b.node('cyl', 'crane', [-0.012, 0.026 * S, 0]);
  const cz = CZ0 + CL / 2, ringR = CR * 0.667;
  b.addG('cyl', cfg.cylMat || 'steel', xf(latheZ([[0.006, -CL / 2], [CR - 0.0015, -CL / 2], [CR, -CL / 2 + 0.004], [CR, CL / 2 - 0.004], [CR - 0.0025, CL / 2], [0.006, CL / 2]], 30), [0, YC, cz]));
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2 + Math.PI / 2, fa = a + Math.PI / N;
    b.addG('cyl', 'dark', xf(cylZ(0.0058 * S, 0.0058 * S, 0.002, 10), [Math.cos(a) * ringR, YC + Math.sin(a) * ringR, cz + CL / 2 + 0.0005]));
    b.addG('cyl', 'brass', xf(cylZ(0.0062 * S, 0.0062 * S, 0.002, 10), [Math.cos(a) * ringR, YC + Math.sin(a) * ringR, cz - CL / 2 - 0.0004]));
    b.addG('cyl', 'dark', xf(box(0.006, 0.003, CL * 0.58, 0.0012), [Math.cos(fa) * (CR - 0.0007), YC + Math.sin(fa) * (CR - 0.0007), cz + 0.004], [0, 0, fa / D2R + 90]));
  }
  b.addG('crane', 'steel', xf(cylZ(0.004, 0.004, 0.06, 8), [0, YC - 0.02 * S, cz + 0.04]));
  b.node('vm_loader', 'body', [0, 0, 0]);
  b.add('vm_loader', 'black', xf(cylZ(CR * 0.86, CR * 0.86, 0.012, 20), [0, 0, -0.018]));
  b.add('vm_loader', 'steelLight', xf(cylZ(0.008, 0.01, 0.018, 12), [0, 0, -0.032]));
  for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2 + Math.PI / 2; b.add('vm_loader', 'brass', xf(latheZ([[0.0058 * S, -0.012], [0.0058 * S, 0.02], [0.004 * S, 0.026]], 8), [Math.cos(a) * ringR, Math.sin(a) * ringR, 0])); }
  b.markerG('eject', [0.05, 0.06, -0.01]);
  b.markerG('rh', [0, 0, 0], 'body', [rake, 0, 0]);
  const lhRest = [0.003, -0.008, 0.004], lhRestR = [rake + 4, 0, 0];
  b.markerG('lh', lhRest, 'body', lhRestR);
  const gun = b.build(decalMaterial(cfg.id, cfg.decal, cfg.accentHex || '#e8b818'));
  const ca = -75 * D2R, px = -0.012, py = 0.026 * S;
  const cylOut = [0.012 + px * Math.cos(ca) - py * Math.sin(ca), YC - 0.026 * S + px * Math.sin(ca) + py * Math.cos(ca), cz];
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
      if (t > 0.28 && !rig.ejected) { rig.ejected = true; rig.ejectCasing(Math.min(6, N), 0.6); }
      if (t < 0.2) rig.ejected = false;
    },
    end(rig) { rig.ejected = false; },
  });
  return {
    template: gun,
    spec: {
      length: bz1 + 0.06,
      hands: {
        R: { marker: 'rh', opts: { a: 0.0145, b: 0.02, top: 0.022, trigger: toGrip([0, 0.018, 0.028], rake), thumb: 'side' } },
        L: { marker: 'lh', opts: { a: 0.027, b: 0.03, top: 0.012, thumb: 'side', curl: 0.0 } },
      },
      hip: [0.095, -0.14, -0.44], hipRot: [1, 5, 0], adsDist: 0.36, shoulderR: [0.26, -0.5, -0.05], shoulderL: [-0.26, -0.52, -0.15],
      recoil: cfg.recoil || { kick: 0.05, rise: 0.16, roll: 0.03, side: 0.02 }, recoilK: cfg.recoilK ?? 170,
      flash: cfg.flash || { color: 0xffb050, scale: 1.1 }, casing: 'pistol', casingOnFire: false, ejectDir: [-0.2, 0.6, 0.6],
      reload,
      onInit(rig) {
        const n = rig.nodes.vm_loader;
        if (n && rig.handL) { rig.handL.hand.add(n); n.position.set(0, 0.03, 0); n.rotation.set(-Math.PI / 2, 0, 0); n.userData.rest = { p: [0, 0.03, 0], r: [-Math.PI / 2, 0, 0] }; n.visible = false; }
        rig.cylIdx = 0;
      },
      onFire(rig) { rig.cylIdx = (rig.cylIdx + 1) % N; },
      onUpdate(rig) {
        const k = rig.shots ? Math.min(1, rig.fireT / (cfg.cylTime ?? 0.1)) : 1;
        if (rig.nodes.cyl) rig.nodes.cyl.rotation.z = (rig.cylIdx - 1 + k) * (360 / N) * D2R;
        const h = rig.shots ? (rig.fireT < 0.02 ? 0 : Math.min(1, (rig.fireT - 0.02) / (cfg.hammerTime ?? 0.25))) : 1;
        setNode(rig.nodes.hammer, null, [-14 * h, 0, 0]);
        if (!rig.reload.active && rig.nodes.vm_loader) rig.nodes.vm_loader.visible = false;
      },
    },
  };
}

// ============================================================================ MINIGUN archetype
/** Rotary gun: 6 barrels spun by s.spin (0..1), belt box under the left side, carry handle, front grip. */
export function forgeMinigun(cfg) {
  const P = { main: 'steel', alt: 'olive', grip: 'polymer', ...(cfg.P || {}) };
  const b = new GunBuilder(cfg.id);
  const Y = 0.1, zR = -0.12, zF = 0.2, w = 0.07;
  // motor housing + receiver
  b.add('body', P.main, profile(fillet([[zR, 0.036], [zR, Y + 0.045], [zF, Y + 0.045], [zF + 0.02, Y + 0.03], [zF + 0.02, Y - 0.04], [zF, 0.036]], 0.008), w, 0.008));
  b.add('body', P.alt, xf(box(w + 0.006, 0.03, 0.2, 0.006, 2), [0, Y + 0.03, 0.03]));
  for (const sx of [-1, 1]) for (let i = 0; i < 6; i++) b.add('body', 'dark', xf(sbox(0.002, 0.04, 0.008), [sx * (w / 2 + 0.0002), Y - 0.002, -0.08 + i * 0.022]));
  b.add('body', 'black', xf(latheZ([[0.03, 0], [0.034, 0.01], [0.034, 0.08], [0.028, 0.09]], 24).rotateZ(0), [0, Y, zR - 0.09]));
  b.add('body', 'steelLight', xf(cylZ(0.012, 0.012, 0.02, 12), [0, Y, zR - 0.1]));
  hazardBand(b, 'body', [w / 2 + 0.0005, Y + 0.02, 0.1], [0.002, 0.02, 0.06]);
  b.add('body', 'decal', xf(new PlaneG(0.08, 0.08), [w / 2 + 0.001, Y - 0.01, -0.02], [0, 90, 0]));
  // carry handle with optic
  b.add('body', 'black', hose([[0, Y + 0.045, -0.06], [0, Y + 0.1, -0.04], [0, Y + 0.105, 0.1], [0, Y + 0.045, 0.13]], 0.008, 18, 6));
  const ret = reflexSight(b, 'body', 0.03, Y + 0.112, { w: 0.036, h: 0.034, len: 0.05 });
  b.add('body', 'black', xf(box(0.03, 0.008, 0.06, 0.003), [0, Y + 0.108, 0.03]));
  b.marker('sight', ret);
  // barrel cluster (spins)
  b.node('spin', 'body', [0, Y, zF + 0.02]);
  const BL = cfg.barrelLen ?? 0.5;
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2, rr = 0.024;
    b.add('spin', 'black', xf(cylZ(0.0075, 0.0075, BL, 12), [Math.cos(a) * rr, Math.sin(a) * rr, BL / 2]));
    b.add('spin', 'dark', xf(cylZ(0.0045, 0.0045, 0.002, 8), [Math.cos(a) * rr, Math.sin(a) * rr, BL + 0.001]));
  }
  for (const z of [0.04, BL * 0.55, BL - 0.03]) b.add('spin', 'steel', xf(cylZ(0.037, 0.037, 0.016, 24), [0, 0, z]));
  b.add('spin', 'steelLight', xf(cylZ(0.008, 0.008, BL, 10), [0, 0, BL / 2]));
  b.add('spin', 'hazard', xf(cylZ(0.0372, 0.0372, 0.01, 24, true), [0, 0, BL - 0.03]));
  b.marker('muzzle', [0, Y, zF + 0.02 + BL + 0.01]);
  // front grip under the housing
  const vz = zF - 0.03;
  b.add('body', P.grip, profile(fillet([[vz - 0.018, 0.036], [vz + 0.018, 0.036], [vz + 0.016, -0.08], [vz - 0.016, -0.08]], [0, 0, 0.012, 0.012]), 0.032, 0.009));
  for (let i = 0; i < 3; i++) b.add('body', 'rubber', xf(box(0.034, 0.004, 0.026, 0.002), [0, 0.0 - i * 0.022, vz]));
  // rear grip, guard, butt pad
  pistolGrip(b, 'body', P.grip, { top: 0.042, bot: -0.075, rake: 12, w: 0.032, depth: 0.044 });
  triggerGuard(b, 'body', 'steel', { z0: 0.022, z1: 0.085, yTop: 0.04, yBot: 0.004, trigZ: 0.044, trigY: 0.022 });
  b.add('body', 'polymer', profile(fillet([[zR, Y + 0.03], [zR - 0.2, Y + 0.02], [zR - 0.2, 0.0], [zR - 0.15, -0.01], [zR - 0.05, 0.03], [zR, 0.04]], [0, 0.008, 0.008, 0.012, 0.03, 0]), 0.05, 0.008, [fillet([[zR - 0.04, Y + 0.005], [zR - 0.16, Y], [zR - 0.16, 0.03], [zR - 0.08, 0.045]], 0.01).reverse()]));
  b.add('body', 'rubber', xf(box(0.054, 0.12, 0.014, 0.006, 2), [0, 0.05, zR - 0.205]));
  // feed chute + belt box (mag)
  // side-mounted ammo can on the left (+X) with a flexible feed chute into the receiver
  const SX = -1; // can rides the right side so it never blocks the sight picture
  const AX = SX * (w / 2 + 0.042), AY = Y - 0.02, AZ = 0.06;
  b.add('body', 'black', xf(box(0.012, 0.05, 0.08, 0.004), [SX * (w / 2 + 0.006), AY + 0.01, AZ]));
  b.add('body', 'black', hose([[SX * (w / 2 + 0.004), Y + 0.02, 0.1], [AX - SX * 0.01, Y + 0.06, 0.1], [AX, Y + 0.05, AZ + 0.02]], 0.011, 16, 6));
  const MP = [AX, AY, AZ];
  b.node('mag', 'body', MP);
  b.addG('mag', P.alt, xf(box(0.06, 0.13, 0.15, 0.008, 2), [AX + SX * 0.004, AY - 0.01, AZ]));
  b.addG('mag', 'black', xf(box(0.064, 0.012, 0.154, 0.004), [AX + SX * 0.004, AY + 0.058, AZ]));
  b.addG('mag', 'hazard', xf(box(0.0615, 0.014, 0.152, 0.002), [AX + SX * 0.004, AY - 0.06, AZ]));
  b.addG('mag', 'black', xf(box(0.008, 0.012, 0.06, 0.003), [AX + SX * 0.038, AY + 0.03, AZ]));
  b.addG('mag', 'g_amber', xf(box(0.002, 0.004, 0.016, 0.001), [AX + SX * 0.0345, AY + 0.0, AZ - 0.05]));
  for (let i = 0; i < 5; i++) b.addG('mag', 'brass', xf(latheZ([[0.0055, 0], [0.0055, 0.032], [0.004, 0.04], [0.0012, 0.05]], 8), [AX - 0.015 + i * 0.008, AY + 0.066, AZ - 0.02]));
  const box_ = { MP, hold: [SX * 0.04, -0.02, 0.0], holdR: [0, 0, SX * -60], out: [SX * 0.08, -0.34, 0.02] };
  b.markerG('eject', [0, Y - 0.05, 0.13]);
  b.markerG('rh', [0, 0, 0], 'body', [12, 0, 0]);
  const lhRest = [0, -0.02, vz], lhRestR = [-8, 0, 0];
  b.markerG('lh', lhRest, 'body', lhRestR);
  const gun = b.build(decalMaterial(cfg.id, cfg.decal, cfg.accentHex || '#ff8030'));
  return {
    template: gun,
    spec: {
      length: BL + 0.5,
      hands: {
        R: { marker: 'rh', opts: { a: 0.0165, b: 0.022, top: 0.026, trigger: toGrip([0, 0.022, 0.044], 12), thumb: 'side' } },
        L: { marker: 'lh', opts: { a: 0.0165, b: 0.017, top: 0.026, thumb: 'wrap', curl: 0.1 } },
      },
      hip: [0.24, -0.28, -0.5], hipRot: [4, 12, -3], adsDist: 0.24, shoulderR: [0.3, -0.5, -0.15], shoulderL: [-0.25, -0.6, -0.4],
      recoil: { kick: 0.02, rise: 0.012, roll: 0.02, side: 0.012, shake: 0.006 }, recoilK: 300,
      flash: { color: 0xffa040, scale: 1.2 }, casing: 'rifle', ejectDir: [-1.5, 0.6, 0.2],
      reload: magReload({
        mag: 'mag', magPos: box_.MP, hold: box_.hold, holdR: box_.holdR, out: box_.out, pouch: [0.2, -0.34, 0.06], pre: [SX * 0.03, -0.04, 0.0], preR: [-6, 0, SX * 10],
        tilt: [8, -6, -16], tiltP: [-0.05, 0.06, 0.02], lhRest, lhRestR, bolt: null,
      }),
      onInit(rig) { rig.spinA = 0; },
      onUpdate(rig, dt, s) {
        const sp = s.spin || 0;
        rig.spinA = (rig.spinA + dt * sp * 40) % (Math.PI * 2);
        if (rig.nodes.spin) rig.nodes.spin.rotation.z = rig.spinA;
        // motor whirr vibration
        rig.off.p.y += Math.sin(rig.t * 90) * 0.0006 * sp;
      },
    },
  };
}

export { merge, sbox, clamp };
