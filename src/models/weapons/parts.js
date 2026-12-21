// Reusable gun parts. Every function adds geometry to a GunBuilder `b` on `node`.
// Gun space: grip axis through origin, barrel +Z, up +Y, shooter's left = +X.
import * as THREE from 'three';
import { box, sbox, cylZ, cylX, latheZ, profile, section, fillet, xf, rail, torusZ, sphere, hexX } from './kit.js';

const D2R = Math.PI / 180;

/** Grip-space -> gun-space helper for a grip raked by `rake` degrees (top leans forward). */
export function gripPoint(y, z, rake) {
  const r = rake * D2R;
  return [0, y * Math.cos(r) - z * Math.sin(r), y * Math.sin(r) + z * Math.cos(r)];
}
/** Gun-space trigger point -> grip-space (inverse rotation). */
export function toGrip(p, rake) {
  const r = -rake * D2R;
  return { y: p[1] * Math.cos(r) - p[2] * Math.sin(r), z: p[1] * Math.sin(r) + p[2] * Math.cos(r) };
}

/** Raked pistol grip with finger grooves and a beaver tail. */
export function pistolGrip(b, node, mat, { top = 0.04, bot = -0.075, rake = 16, w = 0.03, depth = 0.044, grooves = true, beaver = 0.012, cap = 'black', panel = 'polymer' } = {}) {
  const t = Math.tan(rake * D2R);
  const zf = (y) => depth * 0.42 + y * t, zb = (y) => -depth * 0.58 + y * t;
  const pts = [[zb(top) - beaver, top], [zf(top), top]];
  const n = grooves ? 3 : 0;
  const span = top - bot;
  for (let i = 1; i <= 8; i++) {
    const y = top - (span * i) / 9;
    const g = n ? Math.sin((i / 9) * Math.PI * n) * 0.0035 : 0;
    pts.push([zf(y) - Math.abs(g), y]);
  }
  pts.push([zf(bot) + 0.002, bot], [zb(bot) - 0.002, bot]);
  for (let i = 8; i >= 1; i--) { const y = top - (span * i) / 9; pts.push([zb(y) - (i > 6 ? 0.003 : 0), y]); }
  b.add(node, mat, profile(fillet(pts, 0.004, 2), w, 0.007));
  // base plate
  b.add(node, cap, xf(box(w * 1.04, 0.008, depth * 1.12, 0.003), [0, bot + 0.002, (zf(bot) + zb(bot)) / 2], [-rake * 0.2, 0, 0]));
  // side texture panels
  for (const sx of [-1, 1]) b.add(node, panel, xf(box(0.004, span * 0.6, depth * 0.62, 0.0015), [sx * w * 0.49, (top + bot) / 2, ((zf((top + bot) / 2) + zb((top + bot) / 2)) / 2) - 0.002], [rake, 0, 0]));
}

/** Trigger guard (side profile loop) + curved trigger blade. */
export function triggerGuard(b, node, mat, { z0 = -0.005, z1 = 0.075, yTop = 0.04, yBot = 0.005, w = 0.012, trigZ = 0.03, trigY = 0.022, guardOnly = false } = {}) {
  const outer = fillet([[z0, yTop], [z1, yTop], [z1 + 0.004, yBot + 0.008], [z1 - 0.004, yBot], [z0 + 0.01, yBot], [z0, yBot + 0.008]], [0, 0.002, 0.008, 0.008, 0.008, 0]);
  const inner = fillet([[z0 + 0.008, yTop - 0.004], [z1 - 0.006, yTop - 0.004], [z1 - 0.008, yBot + 0.006], [z0 + 0.012, yBot + 0.006]], 0.006).reverse();
  b.add(node, mat, profile(outer, w, 0.002, [inner]));
  if (guardOnly) return;
  const tr = [];
  for (let i = 0; i <= 6; i++) { const a = (i / 6) * 1.2 - 0.2; tr.push([trigZ + Math.sin(a) * 0.006 - 0.002, trigY + 0.012 - (i / 6) * 0.022]); }
  for (let i = 6; i >= 0; i--) { const a = (i / 6) * 1.2 - 0.2; tr.push([trigZ + Math.sin(a) * 0.006 + 0.002, trigY + 0.012 - (i / 6) * 0.022]); }
  b.add(node, 'steelLight', profile(tr, 0.006, 0.001));
}

/** Picatinny rail between z0..z1 with top surface at y. */
export function topRail(b, node, z0, z1, y, mat = 'black', w = 0.022) {
  b.add(node, mat, xf(rail(z1 - z0, w), [0, y, (z0 + z1) / 2]));
}

/** Pronged flash hider at z (base) along +Z. */
export function flashHider(b, node, z, y, r = 0.011, len = 0.055, mat = 'black') {
  b.add(node, mat, xf(latheZ([[r * 0.85, 0], [r, 0.004], [r, len * 0.4], [r * 0.95, len * 0.42]], 16), [0, y, z]));
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
    b.add(node, mat, xf(box(0.006, 0.004, len * 0.6, 0.0012), [Math.cos(a) * r * 0.8, y + Math.sin(a) * r * 0.8, z + len * 0.68], [0, 0, a / D2R]));
  }
  b.add(node, 'dark', xf(cylZ(r * 0.55, r * 0.55, len * 0.9, 10), [0, y, z + len * 0.5]));
}
/** Boxy muzzle brake with side ports. */
export function muzzleBrake(b, node, z, y, { w = 0.03, h = 0.024, len = 0.055, ports = 3, mat = 'black' } = {}) {
  b.add(node, mat, xf(box(w, h, len, 0.004, 2), [0, y, z + len / 2]));
  for (let i = 0; i < ports; i++) for (const sx of [-1, 1]) b.add(node, 'dark', xf(sbox(0.002, h * 0.6, len / (ports * 1.8)), [sx * (w / 2 + 0.0002), y, z + len * (0.2 + (i * 0.65) / Math.max(1, ports - 1))]));
  b.add(node, 'dark', xf(cylZ(0.006, 0.006, 0.002, 10), [0, y, z + len + 0.0005]));
}

/** Red-dot / holographic sight on a rail at yBase. Returns the reticle point. */
export function reflexSight(b, node, z, yBase, { glow = 'g_reticle', mat = 'black', body = 'steel', w = 0.036, h = 0.034, len = 0.05 } = {}) {
  b.add(node, body, xf(box(w * 0.9, 0.012, len, 0.003, 2), [0, yBase + 0.006, z]));
  // hood: front-section ring with a big window
  const ow = w / 2, oh = h;
  const outer = fillet([[-ow, 0], [ow, 0], [ow, oh * 0.8], [ow * 0.75, oh], [-ow * 0.75, oh], [-ow, oh * 0.8]], 0.004);
  const inner = fillet([[-ow + 0.004, 0.004], [ow - 0.004, 0.004], [ow - 0.004, oh * 0.78], [ow * 0.68, oh - 0.004], [-ow * 0.68, oh - 0.004], [-ow + 0.004, oh * 0.78]], 0.003).reverse();
  b.add(node, body, xf(section(outer, len * 0.9, 0.0015, [inner]), [0, yBase + 0.011, z - len * 0.45]));
  b.add(node, 'lensAmber', xf(sbox(w - 0.006, h - 0.006, 0.0008), [0, yBase + 0.011 + h / 2, z + len * 0.42]).scale(1, 1, 1));
  // knobs
  b.add(node, mat, xf(cylX(0.006, 0.008, 12), [-ow - 0.003, yBase + 0.012, z]));
  b.add(node, mat, xf(cylY(0.005, 0.006), [0, yBase + 0.011 + h + 0.002, z - len * 0.2]));
  b.add(node, glow, xf(box(0.0008, 0.002, 0.004, 0.0003), [ow + 0.0004, yBase + 0.008, z + len * 0.2]));   // status LED on the outside of the body, not in the window
  const reticle = [0, yBase + 0.011 + h * 0.5, z + len * 0.25];
  // holographic reticle: centre dot + thin ring, projected on the glass so it reads at a glance
  b.add(node, glow, xf(sphere(0.0007, 8, 6), reticle));
  b.add(node, glow, xf(torusZ(0.0042, 0.00022, 40, 4), reticle));
  for (const [dx, dy] of [[0, 1], [0, -1], [1, 0], [-1, 0]]) b.add(node, glow, xf(sbox(dx ? 0.0016 : 0.00045, dy ? 0.0016 : 0.00045, 0.0003), [reticle[0] + dx * 0.0052, reticle[1] + dy * 0.0052, reticle[2]]));
  return reticle;
}
const cylY = (r, len, seg = 12) => new THREE.CylinderGeometry(r, r, len, seg);

/** Telescopic scope along +Z, eyepiece at z0. Returns eyepiece centre (for ADS) and lens z. */
export function scope(b, node, z0, y, { len = 0.3, r = 0.016, obj = 0.026, mat = 'steel', ringMat = 'black', lens = 'lens', glowLens = null } = {}) {
  b.add(node, mat, xf(latheZ([[0.0001, 0], [r * 1.25, 0], [r * 1.35, 0.01], [r * 1.3, 0.05], [r, 0.07], [r, len * 0.62], [obj, len * 0.82], [obj + 0.002, len], [obj - 0.003, len + 0.003]], 24), [0, y, z0]));
  // turrets
  b.add(node, mat, xf(box(0.022, 0.012, 0.03, 0.004, 2), [0, y + r + 0.004, z0 + len * 0.42]));
  b.add(node, ringMat, xf(new THREE.CylinderGeometry(0.009, 0.009, 0.014, 16), [0, y + r + 0.014, z0 + len * 0.42]));
  b.add(node, ringMat, xf(new THREE.CylinderGeometry(0.009, 0.009, 0.014, 16).rotateZ(Math.PI / 2), [r + 0.012, y, z0 + len * 0.42]));
  b.add(node, 'steelLight', xf(new THREE.CylinderGeometry(0.0092, 0.0092, 0.002, 16), [0, y + r + 0.021, z0 + len * 0.42]));
  // magnification ring knurl
  for (let i = 0; i < 3; i++) b.add(node, ringMat, xf(torusZ(r * 1.33, 0.0018, 20, 4), [0, y, z0 + 0.02 + i * 0.008]));
  // lenses
  b.add(node, lens, xf(cylZ(obj - 0.003, obj - 0.003, 0.001, 24), [0, y, z0 + len - 0.004]));
  b.add(node, lens, xf(cylZ(r * 1.1, r * 1.1, 0.001, 20), [0, y, z0 + 0.003]));
  if (glowLens) b.add(node, glowLens, xf(torusZ(obj - 0.004, 0.0008, 24, 4), [0, y, z0 + len - 0.003]));
  // rings + mounts
  for (const zz of [len * 0.25, len * 0.62]) {
    b.add(node, ringMat, xf(torusZ(r + 0.002, 0.003, 20, 6), [0, y, z0 + zz], null, [1, 1, 2.2]));
    b.add(node, ringMat, xf(box(0.018, y - (y - r) + 0.004, 0.014, 0.003), [0, y - r - 0.004, z0 + zz]));
  }
  return { eye: [0, y, z0 - 0.01] };
}

/** Folding iron sight post (front) at z on a rail top y. */
export function frontPost(b, node, z, y, mat = 'black', glow = 'g_tritium', folded = false) {
  if (folded) {
    // flip-up post folded flat under an optic: a low hinge block that stays out of the sight picture
    b.add(node, mat, xf(box(0.018, 0.006, 0.03, 0.002), [0, y + 0.003, z]));
    b.add(node, mat, xf(cylX(0.003, 0.02, 10), [0, y + 0.004, z + 0.014]));
    return;
  }
  b.add(node, mat, xf(profile(fillet([[-0.012, 0], [0.012, 0], [0.006, 0.026], [-0.004, 0.026]], 0.002), 0.016, 0.002, [[[-0.004, 0.006], [0.004, 0.006], [0.002, 0.02], [-0.002, 0.02]].reverse()]), [0, y, z]));
  b.add(node, mat, xf(box(0.002, 0.012, 0.002, 0.0005), [0, y + 0.018, z]));
  if (glow) b.add(node, glow, xf(sphere(0.0011, 6, 4), [0, y + 0.024, z]));
}

/** Rows of M-LOK style slots on both sides of a handguard. */
export function slots(b, node, { x, y, z0, z1, n = 4, h = 0.008, sides = [-1, 1], mat = 'dark' }) {
  const L = (z1 - z0) / n;
  for (const s of sides) for (let i = 0; i < n; i++) b.add(node, mat, xf(box(0.002, h, L * 0.62, 0.001), [s * x, y, z0 + L * (i + 0.5)]));
}
/** Simple panel-line strip (thin dark inset) along Z on side x. */
export function panelLine(b, node, x, y, z0, z1, mat = 'dark', t = 0.0012) {
  b.add(node, mat, xf(sbox(0.0008, t, z1 - z0), [x, y, (z0 + z1) / 2]));
}
/** Pins / screws on the left (+X) and right (-X) faces. */
export function pins(b, node, x, pts, mat = 'steelLight', r = 0.0022) {
  for (const s of [-1, 1]) for (const [y, z] of pts) b.add(node, mat, xf(new THREE.CylinderGeometry(r, r, 0.002, 10).rotateZ(Math.PI / 2), [s * (x + 0.0006), y, z]));
}
/** Hex screws on one side. */
export function screws(b, node, x, pts, r = 0.002, mat = 'steelLight') {
  for (const [y, z] of pts) b.add(node, mat, xf(hexX(r, 0.002), [x, y, z]));
}
/** Hazard stripe band (box). */
export function hazardBand(b, node, p, size, rot) { b.add(node, 'hazard', xf(box(size[0], size[1], size[2], 0.001), p, rot)); }
export { box, sbox, cylZ, cylX, cylY, latheZ, profile, section, fillet, xf, torusZ, sphere };
