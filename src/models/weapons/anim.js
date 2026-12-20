// Procedural viewmodel animation helpers: frame-rate independent springs and
// per-class handling profiles (sprint / tactical sprint / slide / wall-lower /
// draw / inspect poses). Poses are in viewmodel-camera space and drive the
// rig's `pose` group, whose origin is the pistol grip (so rotations pivot in
// the shooting hand). Rotations are degrees here, Euler 'YXZ' on the rig:
// x = muzzle up(+)/down(-), y = muzzle left(+)/right(-), z = roll, top to the left(+).

/** Damped spring toward a target (implicit integration with sub-steps: stable at any dt). */
export class Spring {
  constructor(x = 0, freq = 12, zeta = 0.7) { this.x = x; this.v = 0; this.f = freq; this.z = zeta; this.t = x; }
  step(dt, target = this.t, freq = this.f, zeta = this.z) {
    this.t = target;
    const n = Math.max(1, Math.ceil(dt / (1 / 120)));
    const h = dt / n, w2 = freq * freq, c = 2 * zeta * freq;
    for (let i = 0; i < n; i++) {
      this.v = (this.v - h * w2 * (this.x - target)) / (1 + h * c + h * h * w2);
      this.x += h * this.v;
    }
    return this.x;
  }
  kick(v) { this.v += v; }
  snap(x) { this.x = x; this.v = 0; this.t = x; }
}
/** Three springs sharing parameters (vector offsets). */
export class Spring3 {
  constructor(freq = 12, zeta = 0.7) { this.s = [new Spring(0, freq, zeta), new Spring(0, freq, zeta), new Spring(0, freq, zeta)]; }
  step(dt, tx, ty, tz, freq, zeta) { const s = this.s; s[0].step(dt, tx, freq, zeta); s[1].step(dt, ty, freq, zeta); s[2].step(dt, tz, freq, zeta); }
  get x() { return this.s[0].x; } get y() { return this.s[1].x; } get z() { return this.s[2].x; }
  kick(x, y, z) { this.s[0].v += x; this.s[1].v += y; this.s[2].v += z; }
  snap() { for (const s of this.s) s.snap(0); }
}

const Z = [0, 0, 0];
// ------------------------------------------------------------------ inspect tracks: [t, dp, dr(deg), leftHandFree 0..1]
const INSPECT = {
  rifle: [
    [0, Z, Z, 0], [0.13, [-0.085, 0.05, 0.05], [12, 50, -14], 0], [0.38, [-0.09, 0.052, 0.05], [10, 54, -18], 0],
    [0.5, [-0.07, 0.06, 0.035], [16, 34, 64], 0], [0.7, [-0.07, 0.058, 0.035], [14, 36, 72], 0],
    [0.76, [-0.06, 0.03, 0.03], [24, 24, 20], 0], [0.82, [-0.05, 0.03, 0.03], [22, 22, 16], 0], [0.94, [-0.01, 0.005, 0.005], [2, 4, 2], 0], [1, Z, Z, 0],
  ],
  shotgun: [
    [0, Z, Z, 0], [0.14, [-0.08, 0.045, 0.05], [10, 46, -20], 0], [0.42, [-0.085, 0.05, 0.05], [8, 50, -24], 0],
    [0.56, [-0.06, 0.05, 0.03], [14, 30, 58], 0], [0.78, [-0.06, 0.05, 0.03], [12, 32, 64], 0], [0.94, [-0.01, 0.005, 0.005], [2, 4, 2], 0], [1, Z, Z, 0],
  ],
  pistol: [
    [0, Z, Z, 0], [0.12, [-0.055, 0.04, 0.05], [8, 58, -8], 1], [0.42, [-0.06, 0.042, 0.05], [6, 62, -10], 1],
    [0.56, [-0.035, 0.05, 0.035], [8, -38, 14], 1], [0.8, [-0.035, 0.05, 0.035], [10, -42, 18], 1], [0.92, [-0.005, 0.01, 0.01], [2, -4, 2], 0.4], [1, Z, Z, 0],
  ],
  heavy: [
    [0, Z, Z, 0], [0.16, [-0.06, 0.04, 0.05], [8, 34, -10], 0], [0.45, [-0.065, 0.042, 0.05], [8, 38, -12], 0],
    [0.6, [-0.05, 0.045, 0.04], [14, 26, 40], 0], [0.8, [-0.05, 0.045, 0.04], [12, 26, 44], 0], [0.94, [-0.01, 0.005, 0.005], [2, 3, 2], 0], [1, Z, Z, 0],
  ],
  launcher: [
    [0, Z, Z, 0], [0.18, [-0.05, 0.05, 0.06], [14, 30, -6], 0], [0.5, [-0.05, 0.052, 0.06], [16, 32, -8], 0],
    [0.66, [-0.04, 0.04, 0.05], [6, 18, 26], 0], [0.84, [-0.04, 0.04, 0.05], [6, 18, 28], 0], [0.95, [-0.005, 0.005, 0.005], [1, 2, 1], 0], [1, Z, Z, 0],
  ],
};

// ------------------------------------------------------------------ class profiles
// sprint/slide/lower/crouch/draw: offsets added to the hip pose. tac: ABSOLUTE pose (p, r) - it replaces hip.
const BASE = {
  rifle: {
    weight: 1.0,
    sprint: { dp: [-0.035, -0.03, 0.04], dr: [-30, 28, 32] },
    tac: { p: [0.15, -0.25, -0.46], fwd: [0.22, 0.92, 0.32], up: [1, -0.2, 0] },
    slide: { dp: [-0.04, -0.035, 0.03], dr: [-3, 6, 24] },
    lower: { dp: [-0.03, -0.035, 0.1], dr: [-34, 22, 12] },
    crouch: { dp: [-0.006, -0.012, 0.014], dr: [0, 1, 4] },
    draw: { dp: [0.03, -0.26, 0.1], dr: [-62, -8, 30] },
    sprintFreeL: 0, tacFreeL: 1, inspect: 'rifle', inspectTime: 3.0, stride: 1,
  },
  pistol: {
    weight: 0.6,
    sprint: { dp: [-0.01, -0.05, 0.05], dr: [-44, 16, 12] },
    tac: { p: [0.15, -0.11, -0.34], r: [64, 14, -20] },
    slide: { dp: [-0.025, -0.022, 0.02], dr: [0, 4, 20] },
    lower: { dp: [-0.01, -0.07, 0.08], dr: [-52, 16, 10] },
    crouch: { dp: [-0.004, -0.01, 0.01], dr: [0, 0, 3] },
    draw: { dp: [0.02, -0.2, 0.06], dr: [-70, -6, 24] },
    sprintFreeL: 1, tacFreeL: 1, inspect: 'pistol', inspectTime: 2.4, stride: 1.1,
    shoulderR: [0.24, -0.55, -0.12], shoulderL: [-0.14, -0.62, -0.2],
  },
  shotgun: {
    weight: 1.15,
    sprint: { dp: [-0.035, -0.03, 0.04], dr: [-30, 28, 32] },
    tac: { p: [0.15, -0.25, -0.46], fwd: [0.2, 0.92, 0.34], up: [1, -0.25, 0] },
    slide: { dp: [-0.04, -0.035, 0.03], dr: [-3, 6, 24] },
    lower: { dp: [-0.035, -0.075, 0.12], dr: [-42, 30, 16] },
    crouch: { dp: [-0.006, -0.012, 0.014], dr: [0, 1, 4] },
    draw: { dp: [0.03, -0.26, 0.1], dr: [-62, -8, 30] },
    sprintFreeL: 0, tacFreeL: 1, inspect: 'shotgun', inspectTime: 3.0, stride: 1,
  },
  heavy: { // LMG / grenade launcher: shouldered "high carry", muzzle up and back over the shoulder
    weight: 1.5,
    sprint: { dp: [-0.03, -0.04, 0.05], dr: [-26, 30, 28] },
    tac: { p: [0.2, -0.3, -0.5], fwd: [0.3, 0.88, 0.38], up: [0.95, -0.35, 0.1] },
    slide: { dp: [-0.035, -0.04, 0.03], dr: [-3, 6, 18] },
    lower: { dp: [-0.035, -0.08, 0.12], dr: [-36, 30, 14] },
    crouch: { dp: [-0.006, -0.014, 0.016], dr: [0, 1, 3] },
    draw: { dp: [0.03, -0.3, 0.1], dr: [-56, -8, 28] },
    sprintFreeL: 0, tacFreeL: 1, inspect: 'heavy', inspectTime: 3.2, stride: 0.85,
  },
  launcher: { // shoulder-fired tube: carried on the shoulder, angled up
    weight: 1.65,
    sprint: { dp: [-0.02, -0.05, 0.05], dr: [-20, 24, 16] },
    tac: { p: [0.22, -0.1, -0.2], r: [34, 12, -6] },
    slide: { dp: [-0.03, -0.035, 0.03], dr: [-2, 4, 14] },
    lower: { dp: [-0.03, -0.08, 0.1], dr: [-30, 26, 10] },
    crouch: { dp: [-0.006, -0.014, 0.016], dr: [0, 1, 3] },
    draw: { dp: [0.03, -0.3, 0.1], dr: [-50, -6, 22] },
    sprintFreeL: 0, tacFreeL: 1, inspect: 'launcher', inspectTime: 2.8, stride: 0.8,
  },
};
export const ANIM_CLASS = {
  ar_warden: 'rifle', smg_hornet: 'rifle', dmr_longbow: 'rifle', plasma_ember: 'rifle', arc_tesla: 'rifle', rail_lance: 'rifle',
  sg_breaker: 'shotgun', sg_sawedoff: 'shotgun', lmg_bulwark: 'heavy', gl_thumper: 'heavy', rl_hammer: 'launcher',
  p_sidekick: 'pistol', rv_magnum: 'pistol', mp_stinger: 'pistol',
};

const merge3 = (a, b) => (b ? b.slice() : a.slice());
/**
 * Euler (deg, 'YXZ' as used by the rig) that points the muzzle along `fwd` with the gun's top toward `up`
 * (camera space: x right, y up, z toward the viewer).
 */
export function eulerFromDirs(fwd, up) {
  const B = norm(fwd), Uo = norm(up);
  const d = B[0] * Uo[0] + B[1] * Uo[1] + B[2] * Uo[2];
  const U = norm([Uo[0] - B[0] * d, Uo[1] - B[1] * d, Uo[2] - B[2] * d]);
  const X = [B[1] * U[2] - B[2] * U[1], B[2] * U[0] - B[0] * U[2], B[0] * U[1] - B[1] * U[0]]; // gun right = barrel x top
  const Zc = [-B[0], -B[1], -B[2]];
  // rotation matrix columns X, U, Zc -> Euler YXZ
  const m13 = Zc[0], m23 = Zc[1], m33 = Zc[2], m21 = X[1], m22 = U[1];
  const x = Math.asin(Math.max(-1, Math.min(1, -m23)));
  let y, z;
  if (Math.abs(m23) < 0.9999) { y = Math.atan2(m13, m33); z = Math.atan2(m21, m22); } else { y = Math.atan2(-X[2], X[0]); z = 0; }
  const R = 180 / Math.PI;
  return [x * R, y * R, z * R];
}
function norm(v) { const l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
/**
 * Handling profile for a weapon: class defaults, overridden by def.handling
 * (data/weapons.js) and spec.anim (gun builder). Values in degrees / metres.
 */
export function animProfile(def, spec) {
  const h = def.handling || {};
  const cls = h.anim || spec.animClass || ANIM_CLASS[def.id] || 'rifle';
  const B = BASE[cls] || BASE.rifle;
  const o = spec.anim || {};
  const pose = (k) => ({ ...B[k], ...(o[k] || {}) });
  const p = {
    cls,
    weight: h.weight ?? o.weight ?? B.weight,
    sprint: pose('sprint'), tac: pose('tac'), slide: pose('slide'), lower: pose('lower'), crouch: pose('crouch'), draw: pose('draw'),
    sprintFreeL: o.sprintFreeL ?? B.sprintFreeL, tacFreeL: o.tacFreeL ?? B.tacFreeL,
    inspect: INSPECT[o.inspect || B.inspect] || INSPECT.rifle,
    inspectTime: h.inspectTime ?? o.inspectTime ?? B.inspectTime,
    sprintOutTime: h.sprintOutTime ?? 0.2, tacSprintOutTime: h.tacSprintOutTime ?? 0.38,
    drawTime: h.drawTime ?? spec.equipTime ?? 0.42, holsterTime: h.holsterTime ?? 0.22,
    stride: o.stride ?? B.stride,
    // virtual shoulders (camera space) for the arm IK: low and forward so elbows hang below the screen
    shoulderR: o.shoulderR || B.shoulderR || [0.3, -0.56, -0.14],
    shoulderL: o.shoulderL || B.shoulderL || [-0.1, -0.78, -0.48],
  };
  p.tac.p = merge3(B.tac.p, o.tac?.p);
  const tf = o.tac?.fwd || (o.tac?.r ? null : B.tac.fwd), tu = o.tac?.up || B.tac.up;
  p.tac.r = tf ? eulerFromDirs(tf, tu) : merge3(B.tac.r, o.tac?.r);
  return p;
}
export { INSPECT, BASE as ANIM_BASE };
