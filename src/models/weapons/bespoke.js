// Shared plumbing for hand-built guns: the grip / marker / hands / spec boilerplate, so each builder file is
// only about that gun's own shape and moving parts. No body geometry here on purpose.
import { PlaneGeometry as PlaneG } from 'three';
import { GunBuilder, decalMaterial, box, cylX, cylZ, profile, fillet, xf, hexX, latheZ, cylY } from './kit.js';
import { pistolGrip, triggerGuard, toGrip } from './parts.js';
import { magReload, shellReload, keyedReload } from './reloads.js';
import { UNDER } from './hands.js';
import { setNode, kf } from './rig.js';

export const D2R = Math.PI / 180;
export const TAU = Math.PI * 2;
export const clamp01 = (v) => (v < 0 ? 0 : v > 1 ? 1 : v);
export const ammoK = (s) => (s.magSize ? clamp01((s.ammo ?? s.magSize) / s.magSize) : 1);
export const SIDES = [-1, 1];
/** Move v toward target with a rate that doesn't depend on frame time blowing past it. */
export const ease1 = (v, target, k) => v + (target - v) * Math.min(1, k);

export const POSES = {
  rifle: { hip: [0.24, -0.24, -0.52], hipRot: [4, 15, -4], shoulderR: [0.3, -0.5, -0.2], shoulderL: [-0.25, -0.55, -0.5] },
  smg: { hip: [0.2, -0.22, -0.46], hipRot: [4, 13, -3], shoulderR: [0.3, -0.5, -0.15], shoulderL: [-0.2, -0.6, -0.4] },
  heavy: { hip: [0.24, -0.26, -0.5], hipRot: [4, 14, -4], shoulderR: [0.3, -0.5, -0.15], shoulderL: [-0.25, -0.6, -0.4] },
  pistol: { hip: [0.095, -0.14, -0.44], hipRot: [1, 5, 0], shoulderR: [0.26, -0.5, -0.05], shoulderL: [-0.26, -0.52, -0.15] },
};
export const WRAP = { a: 0.0155, b: 0.016, top: 0.028, thumb: 'wrap', curl: 0.1 };
export const under = (a, b) => ({ a, b, top: 0.03, thumb: 'along', beta: 18, hint: [0.55, 0.3] });

/** Vertical foregrip hanging from yTop at z; returns the support-hand rest point. */
export function foregrip(b, z, yTop, mat = 'polymer', len = 0.105, tilt = 0) {
  const s = tilt * 0.001;
  b.add('body', 'black', xf(box(0.026, 0.012, 0.046, 0.003), [0, yTop - 0.004, z]));
  b.add('body', mat, profile(fillet([[z - 0.018, yTop - 0.008], [z + 0.018, yTop - 0.008], [z + 0.015 + s, yTop - len], [z - 0.016 + s, yTop - len]], [0, 0, 0.012, 0.012]), 0.031, 0.009));
  for (let i = 0; i < 3; i++) b.add('body', 'rubber', xf(box(0.033, 0.004, 0.026, 0.002), [0, yTop - 0.036 - i * 0.02, z + s * (0.3 + i * 0.2)]));
  return [0, yTop - 0.032, z + s * 0.25];
}
/** Hex bolts on both faces. pts = [[y, z], ...] */
export function bolts(b, node, x, pts, r = 0.0026, mat = 'steelLight') {
  for (const s of SIDES) for (const [y, z] of pts) b.add(node, mat, xf(hexX(r, 0.003), [s * x, y, z]));
}
/** Same plate on both sides of the gun: pts [z, y], thickness t, centred at +-x. */
export function plates(b, node, mat, pts, x, t = 0.004, r = 0.004, holes) {
  for (const s of SIDES) b.add(node, mat, xf(profile(fillet(pts, r), t, Math.min(0.0015, t * 0.4), holes ? holes.map((h) => fillet(h, r).reverse()) : []), [s * x, 0, 0]));
}
export const plate = (pts, w, r = 0.005, bev = 0.004, holes = []) => profile(fillet(pts, r), w, bev, holes.map((h) => fillet(h, 0.005).reverse()));
export function label(b, x, y, z, size = 0.05) { b.add('body', 'decal', xf(new PlaneG(size, size), [x, y, z], [0, 90, 0])); }
export function ring(ro, ri, len, seg = 28, c = 0.0015) { return latheZ([[ri, -len / 2], [ro - c, -len / 2], [ro, -len / 2 + c], [ro, len / 2 - c], [ro - c, len / 2], [ri, len / 2], [ri, -len / 2]], seg); }
/** n copies around the bore axis: fn(angleRad, i) -> geometry already at radius on +X, rotated here. */
export function around(b, node, mat, n, p, fn, a0 = 0) {
  for (let i = 0; i < n; i++) { const a = a0 + (i / n) * TAU; b.add(node, mat, xf(fn(a, i), p, [0, 0, a / D2R])); }
}
/** A cartridge standing along +Z: r = case radius, len = case length. */
export function round(b, node, p, r, len, rot = null, bullet = 'copper', cas = 'brass') {
  b.add(node, cas, xf(latheZ([[0.0001, 0], [r, 0], [r, 0.002], [r * 0.86, 0.003], [r * 0.86, 0.004], [r, 0.005], [r * 0.97, len * 0.8], [r * 0.66, len * 0.9], [r * 0.64, len]], 12), p, rot));
  b.add(node, bullet, xf(latheZ([[r * 0.62, len], [r * 0.6, len * 1.12], [r * 0.36, len * 1.32], [0.0001, len * 1.45]], 12), p, rot));
}

export function grips(b, o) {
  pistolGrip(b, 'body', o.mat || 'polymer', { top: 0.042, bot: -0.076, rake: o.rake ?? 15, w: 0.031, depth: 0.043, cap: o.cap || 'black', panel: o.mat === 'wood' ? 'wood' : 'polymer' });
  triggerGuard(b, 'body', o.guard || 'steel', { z0: 0.022, z1: o.z1 ?? 0.084, yTop: 0.043, yBot: 0.005, w: 0.013, trigZ: 0.045, trigY: 0.023 });
}
/** Magazine swap with the usual timings. */
export const swap = (o) => magReload({
  mag: 'mag', holdR: [-4, 0, -6], out: [0, -0.32, 0.04], pouch: [0.12, -0.3, 0.12], pre: [0, -0.05, 0.004], preR: [-10, 0, 0], dropTumble: [20, 0, 40],
  tilt: [10, -6, -24], tiltP: [-0.05, 0.06, 0.02], bolt: null, ...o,
});
/** Adds markers, builds the template and returns { template, spec }. o.reload: (lhRest, lhRestR) => reload | null */
export function finish(b, o) {
  const rake = o.rake ?? 15, lhRest = o.lh, lhRestR = o.lhR || (o.under ? UNDER : [-8, 0, 0]);
  b.marker('sight', o.sight); b.marker('muzzle', o.muzzle);
  if (o.eject) b.markerG('eject', o.eject);
  b.markerG('rh', [0, 0, 0], 'body', [rake, 0, 0]);
  b.markerG('lh', lhRest, o.lhNode || 'body', lhRestR);
  const pose = POSES[o.pose || 'rifle'];
  const { reload, spec } = o;
  return {
    template: b.build(decalMaterial(b.id, o.decal, o.accent || '#e8b818')),
    spec: {
      ...pose,
      length: o.length ?? 0.9,
      hands: {
        R: { marker: 'rh', opts: o.rhOpts || { a: 0.016, b: 0.0215, top: 0.026, trigger: toGrip([0, 0.023, 0.045], rake), thumb: 'side' } },
        L: { marker: 'lh', opts: o.under ? under(...o.under) : o.lhOpts || WRAP },
      },
      adsDist: o.ads ?? 0.22, casing: null,
      reload: reload ? reload(lhRest, lhRestR) : null,
      ...spec,
    },
  };
}
export { GunBuilder, UNDER, cylX, cylY, cylZ };

/** Inset strip along a top surface (what the player sees most), with cross vents and end screws. */
export function inlay(b, z0, y0, z1, y1, w, o = {}) {
  const at = (u) => [y0 + (y1 - y0) * u, z0 + (z1 - z0) * u], tilt = -Math.atan2(y1 - y0, z1 - z0) / D2R;
  b.add('body', o.mat || 'black', profile(fillet([[z0, y0 - 0.008], [z0 + 0.004, y0 + 0.0018], [z1 - 0.004, y1 + 0.0018], [z1, y1 - 0.008]], [0, 0.002, 0.002, 0]), w, 0.0014));
  const n = o.n ?? 6;
  for (let i = 0; i < n; i++) { const [y, z] = at(0.14 + 0.72 * (n > 1 ? i / (n - 1) : 0.5)); b.add('body', o.vent || 'dark', xf(box(w * 0.62, 0.0016, o.t || 0.005, 0.0006), [0, y + 0.0024, z], [tilt, o.skew || 0, 0])); }
  for (const u of [0.05, 0.95]) for (const s of SIDES) { const [y, z] = at(u); b.add('body', 'steelLight', xf(cylY(0.0021, 0.0016, 8), [s * w * 0.36, y + 0.0024, z])); }
}

/** Little ammo screen on the left side. Pair with spec.display = SCREEN. */
export const SCREEN = { w: 0.034, h: 0.018 };
export function screen(b, x, y, z) {
  b.add('body', 'black', xf(box(0.005, 0.0235, 0.04, 0.002), [x, y, z]));
  for (const s of SIDES) b.add('body', 'steelLight', xf(cylX(0.0016, 0.002, 6), [x + 0.0022, y + 0.0095, z + s * 0.0178]));
  b.marker('display', [x + 0.0027, y, z], 'body', [0, 90, 0]);
}
/** Box / curved magazine built around a real stack of rounds. o: { z, y, len, d (depth), w, curve, mat, base, open, r, rl, ribs }.
 *  open: side windows showing the stack. Returns { MP, hold }. */
export function stackMag(b, o) {
  const { z, y = 0.03, len = 0.13, d = 0.062, w = 0.024, curve = 1.2, mat = 'tan', base = 'black' } = o;
  const MP = [0, y, z], top = 0.036, h = d / 2;
  const zc = (v) => (v < 0 ? curve * v * v : 0), sl = (v) => (v < 0 ? Math.atan(2 * curve * v) / D2R : 0);
  b.node('mag', 'body', MP);
  const F = [], B = [], N = 10;
  for (let i = 0; i <= N; i++) { const v = top - (i / N) * (top + len); F.push([zc(v) + h, v]); B.unshift([zc(v) - h, v]); }
  const holes = [];
  if (o.open) { const hf = [], hb = []; for (let i = 0; i <= 6; i++) { const v = -0.012 - (i / 6) * (len - 0.03); hf.push([zc(v) + h - 0.011, v]); hb.unshift([zc(v) - h + 0.013, v]); } holes.push([...hf, ...hb].reverse()); }
  b.add('mag', mat, profile([...F, ...B], w, 0.0028, holes));
  if (o.open) {
    const r = o.r ?? 0.0052, n = Math.floor((len - 0.026) / (r * 1.75));
    for (let i = 0; i < n; i++) { const v = -0.016 - i * r * 1.75; round(b, 'mag', [(i % 2 ? 1 : -1) * Math.min(r * 0.55, w / 2 - r - 0.001), v, zc(v) - (o.rl ?? 0.034) * 0.66], r, o.rl ?? 0.034, [-sl(v), 0, 0], o.bullet || 'copper', o.cas || 'brass'); }
    if (o.glass) b.add('mag', 'glass', profile([...F, ...B], w * 0.96, 0.001));
  } else for (let i = 0; i < (o.ribs ?? 4); i++) { const v = -0.03 - (i / 4) * (len - 0.03); b.add('mag', mat, xf(box(w + 0.003, 0.0036, d * 0.78, 0.0014), [0, v, zc(v)], [-sl(v), 0, 0])); }
  b.add('mag', base, xf(box(w + 0.006, 0.013, d + 0.012, 0.004, 2), [0, -len - 0.003, zc(-len) + 0.001], [-sl(-len), 0, 0]));
  for (const s of SIDES) b.add('mag', 'steelLight', xf(cylX(0.0016, 0.002, 6), [s * (w / 2 + 0.003), -len - 0.003, zc(-len)]));
  return { MP, hold: [0, -len * 0.6, zc(-len * 0.6)] };
}
/** Manual bolt worked by the support hand after every shot. Needs a 'boltH' node; h = hand point on the handle (gun space). */
export function boltAction(h, lhRest, lhRestR, { T = 0.62, travel = 0.06, turn = 70 } = {}) {
  const up = [0, 0.02, 0], off = (v, o) => [v[0] + o[0], v[1] + o[1], v[2] + o[2]];
  const P = [[0, lhRest], [0.22, h], [0.36, off(h, up)], [0.55, off(h, [0, 0.02, -travel])], [0.72, off(h, up)], [0.82, h], [1, lhRest]];
  const R = [[0, lhRestR], [0.22, [0, 0, 80]], [0.82, [0, 0, 80]], [1, lhRestR]], LIFT = [[0, 0], [0.3, 0], [0.38, 1], [0.74, 1], [0.8, 0]], PULL = [[0, 0], [0.38, 0], [0.55, 1], [0.7, 0]];
  const lp = [0, 0, 0], lr = [0, 0, 0];
  return {
    fire(rig) { rig.boltT = -0.1; },
    update(rig, dt) {
      if (rig.reload.active) return 0;
      rig.boltT = (rig.boltT ?? 9) + dt; const u = rig.boltT / T;
      if (!(u > 0 && u < 1)) { rig.boltEj = false; setNode(rig.nodes.boltH); return 0; }
      kf(P, u, lp); kf(R, u, lr); rig.setLeftHand(lp, lr, 1);
      const pull = kf(PULL, u);
      setNode(rig.nodes.boltH, [0, 0, -travel * pull], [0, 0, turn * kf(LIFT, u)]);
      rig.off.r.z += 0.12 * Math.sin(u * Math.PI); rig.off.r.y += 0.05 * Math.sin(u * Math.PI);
      if (pull > 0.9 && !rig.boltEj) { rig.boltEj = true; rig.ejectCasing(1); }
      return pull;
    },
  };
}

/** Shotgun shell along +Z, base at p. */
export function shell(b, node, p, r = 0.0095, len = 0.058, rot = null, mat = 'shellRed') {
  b.add(node, 'brass', xf(latheZ([[0.0001, 0], [r + 0.0006, 0], [r + 0.0006, 0.002], [r + 0.0001, 0.003], [r + 0.0001, len * 0.26]], 14), p, rot));
  b.add(node, mat, xf(latheZ([[r, len * 0.26], [r, len * 0.93], [r * 0.72, len], [0.0001, len * 0.97]], 14), p, rot));
}
/** Pump action: call shells() while building (after the 'pump' node exists), then mix the result into the spec. */
export function pumpAction(b, { port, mat = 'shellRed', T = 0.34, travel = 0.075, extra } = {}) {
  b.node('vm_shell', 'body', [0, 0, 0]); shell(b, 'vm_shell', [0, 0, -0.03], 0.0095, 0.056, null, mat);
  return {
    perShell: true, casingOnFire: false, casing: 'shell',
    reload: shellReload({ shell: 'vm_shell', port, pouch: [0.1, -0.28, 0.12], shellR: [90, 0, 0], tilt: [6, 10, -34], tiltP: [-0.06, 0.06, 0.02] }),
    onInit(rig) { const n = rig.nodes.vm_shell; if (n && rig.handL) { rig.handL.hand.add(n); n.position.set(0, 0.035, 0); n.rotation.set(-Math.PI / 2, 0, 0); n.userData.rest = { p: [0, 0.035, 0], r: [-Math.PI / 2, 0, 0] }; n.visible = false; } rig.rackT = 9; },
    onFire(rig) { rig.rackT = -0.12; },
    onUpdate(rig, dt, s) {
      rig.rackT = (rig.rackT ?? 9) + dt; const t = rig.rackT; let k = 0;
      if (t > 0 && t < T) k = t < T * 0.45 ? t / (T * 0.45) : 1 - (t - T * 0.45) / (T * 0.55);
      if (t > T * 0.4 && !rig.racked) { rig.racked = true; if (rig.shots) rig.ejectCasing(1); }
      if (t < 0) rig.racked = false;
      setNode(rig.nodes.pump, [0, 0, -travel * k]); rig.off.r.x -= 0.04 * k; rig.off.p.z += 0.008 * k;
      extra?.(rig, dt, s, k);
    },
  };
}
const Z3 = [0, 0, 0], sum = (a, c) => [a[0] + c[0], a[1] + c[1], a[2] + c[2]];
/** Break-open reload: 'barrels' node swings by `open` degrees about hinge [y, z]; 'vm_shells' travel in the left hand. */
export function breakReload({ hinge, open = 34, breech, lhRest, lhRestR, casings = 0, pouch = [0.08, -0.3, 0], custom, end }) {
  const rot = (p) => { const a = open * D2R, y = p[1] - hinge[0], z = p[2] - hinge[1]; return [p[0], hinge[0] + y * Math.cos(a) - z * Math.sin(a), hinge[1] + y * Math.sin(a) + z * Math.cos(a)]; };
  const fore = rot(lhRest), br = rot(breech), H = [90 + open, 0, 0];
  return keyedReload({
    gunR: [[0, Z3], [0.1, [-4, 20, -24]], [0.2, [-4, 20, -24]], [0.26, [25, 20, -24]], [0.34, [6, 20, -24]], [0.72, [6, 20, -24]], [0.8, [-10, 8, -10]], [0.86, [2, 0, -4]], [1, Z3]],
    gunP: [[0, Z3], [0.12, [-0.05, 0.05, 0]], [0.8, [-0.05, 0.05, 0]], [1, Z3]],
    barrelsR: [[0, Z3], [0.1, Z3], [0.2, [open, 0, 0]], [0.74, [open, 0, 0]], [0.8, Z3]],
    lhP: [[0, lhRest], [0.1, lhRest], [0.2, fore], [0.24, fore], [0.42, pouch], [0.56, sum(br, [0, 0.02, -0.07])], [0.62, sum(br, [0, 0.012, -0.045])], [0.66, sum(br, [0, 0.012, -0.045])], [0.72, fore], [0.8, lhRest]],
    lhR: [[0, lhRestR], [0.2, H], [0.24, H], [0.42, [90, 0, 0]], [0.56, H], [0.72, H], [0.8, lhRestR]],
    lhW: [[0, 0], [0.08, 1], [0.84, 1], [0.9, 0]], vm_shellsV: [[0, 0], [0.44, 1], [0.64, 0]],
  }, {
    custom(rig, t) { if (t > 0.25 && !rig.ejected) { rig.ejected = true; if (casings) rig.ejectCasing(casings, 0.5); } if (t < 0.2) rig.ejected = false; custom?.(rig, t); },
    end(rig) { rig.ejected = false; end?.(rig); },
  });
}
/** Shells in the support hand for breakReload; call after build via spec.onInit. */
export function holdShells(rig) { const n = rig.nodes.vm_shells; if (n && rig.handL) { rig.handL.hand.add(n); n.position.set(0, 0.005, -0.03); n.rotation.set(-Math.PI / 2, 0, 0); n.userData.rest = { p: [0, 0.005, -0.03], r: [-Math.PI / 2, 0, 0] }; n.visible = false; } }
