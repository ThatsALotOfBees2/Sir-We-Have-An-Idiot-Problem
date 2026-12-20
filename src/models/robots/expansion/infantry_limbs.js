// Parametric limb geometry for the expansion infantry family. Returns one Parts recorder per limb bone so each type can
// add its own details before baking (one draw call per limb bone).
import { G, TAU } from '../heavyKit.js';
import { Parts1 } from './infantry_base.js';

/**
 * C: colours {a: main paint, b: trim, m: joint metal, d: dark, k: near-black}
 * st: style {arm: upper-arm armour width, gaunt: forearm width, hand: 'fist'|'claw'|'slim', leg: thigh armour width,
 *            shin, knee: knee-pad size, boot: [w, h, len], toe: 'cap'|'talon'|'flat', plates: bool}
 */
export function limbParts(D, C, st = {}) {
  const P = {};
  const uv = st.uv ?? 1.4;
  for (const [s, n] of [[1, 'L'], [-1, 'R']]) {
    // ---- upper arm (hangs along -Y from the shoulder)
    const sh = (P['sh' + n] = new Parts1(uv));
    const aw = st.arm ?? 0.12, UA = D.UA, FA = D.FA;
    sh.add('metal', G.sphere(aw * 0.62, 14, 10), { c: C.m });
    sh.add('metal', G.cyl(aw * 0.36, aw * 0.32, UA, 10), { p: [0, -UA / 2, 0], c: C.d });
    if (st.plates !== false) {
      sh.add('paint', G.taper(aw * 1.02, aw * 0.86, UA * 0.62, aw * 1.05, aw * 0.9), { p: [s * aw * 0.08, -UA * 0.42, 0], c: C.a, flat: true });
      sh.add('paint', G.box(aw * 1.08, 0.025, aw * 1.08, 0.008), { p: [s * aw * 0.08, -UA * 0.12, 0], c: C.b });
    } else {
      sh.add('paint', G.capsule(aw * 0.42, UA * 0.5, 3, 10), { p: [0, -UA * 0.45, 0], c: C.a });
    }
    sh.add('metal', G.cyl(aw * 0.46, aw * 0.46, aw * 0.95, 12), { p: [0, -UA, 0], r: [0, 0, Math.PI / 2], c: C.m });
    // ---- forearm / gauntlet
    const fa = (P['fa' + n] = new Parts1(uv));
    const gw = st.gaunt ?? 0.13;
    fa.add('paint', G.taper(gw * 0.82, gw, FA * 0.66, gw * 0.85, gw * 1.05), { p: [0, -FA * 0.4, 0], r: [Math.PI, 0, 0], c: C.a, flat: true });
    fa.add('metal', G.cyl(gw * 0.3, gw * 0.3, FA * 0.8, 8), { p: [0, -FA * 0.45, -gw * 0.1], c: C.d });
    fa.add('paint', G.box(gw * 1.04, 0.03, gw * 1.1, 0.01), { p: [0, -FA * 0.7, 0], c: C.b });
    const hy = -FA + 0.02;
    if ((st.hand ?? 'fist') === 'fist') {
      fa.add('metal', G.box(gw * 0.62, 0.09, gw * 0.75, 0.02), { p: [0, hy, 0.005], c: C.d });
      for (let i = 0; i < 3; i++) fa.add('metal', G.box(0.022, 0.06, 0.028, 0.008), { p: [-0.025 + i * 0.025, hy - 0.06, gw * 0.25], r: [0.5, 0, 0], c: C.m });
      fa.add('metal', G.box(0.024, 0.05, 0.03, 0.008), { p: [s * gw * 0.34, hy - 0.02, gw * 0.2], r: [0.3, 0, s * 0.4], c: C.m });
    } else if (st.hand === 'claw') {
      fa.add('metal', G.box(gw * 0.5, 0.06, gw * 0.6, 0.015), { p: [0, hy + 0.01, 0], c: C.d });
      for (let i = 0; i < 3; i++) fa.add('metal', G.cone(0.016, 0.13, 6), { p: [-0.026 + i * 0.026, hy - 0.08, 0.02], r: [Math.PI + 0.35, 0, 0], c: C.m });
    } else {
      fa.add('metal', G.box(gw * 0.5, 0.08, gw * 0.6, 0.015), { p: [0, hy, 0], c: C.d });
      for (let i = 0; i < 3; i++) fa.add('metal', G.box(0.016, 0.07, 0.02, 0.006), { p: [-0.02 + i * 0.02, hy - 0.065, gw * 0.18], r: [0.5, 0, 0], c: C.m });
    }
    // ---- thigh
    const th = (P['th' + n] = new Parts1(uv));
    const lw = st.leg ?? 0.17, L1 = D.L1, L2 = D.L2;
    th.add('metal', G.cyl(lw * 0.42, lw * 0.42, lw * 0.75, 12), { r: [0, 0, Math.PI / 2], c: C.m });
    th.add('metal', G.cyl(lw * 0.26, lw * 0.22, L1, 10), { p: [0, -L1 / 2, 0], c: C.d });
    th.add('paint', G.taper(lw * 0.92, lw * 0.78, L1 * 0.66, lw * 1.0, lw * 0.8), { p: [s * 0.006, -L1 * 0.42, 0.01], c: C.a, flat: true });
    if (st.plates !== false) th.add('paint', G.plate(lw * 0.7, L1 * 0.4, 0.03, 0.03), { p: [0, -L1 * 0.38, lw * 0.5], r: [-0.05, 0, 0], c: C.b });
    th.add('metal', G.cyl(lw * 0.34, lw * 0.34, lw * 0.7, 12), { p: [0, -L1, 0], r: [0, 0, Math.PI / 2], c: C.m });
    // ---- shin
    const sn = (P['sn' + n] = new Parts1(uv));
    const sw = st.shin ?? 0.14, kn = st.knee ?? 0.14;
    sn.add('paint', G.taper(sw * 0.95, sw * 0.72, L2 * 0.7, sw * 1.0, sw * 0.72), { p: [0, -L2 * 0.45, -0.005], c: C.a, flat: true });
    sn.add('metal', G.cyl(sw * 0.2, sw * 0.2, L2 * 0.85, 8), { p: [0, -L2 * 0.5, -sw * 0.38], c: C.d });
    sn.add('paint', G.plate(kn, kn * 1.15, 0.04, kn * 0.25), { p: [0, -0.03, sw * 0.55], r: [-0.12, 0, 0], c: C.b });
    sn.add('metal', G.cyl(sw * 0.3, sw * 0.3, sw * 0.62, 10), { p: [0, -L2, 0], r: [0, 0, Math.PI / 2], c: C.m });
    // ---- foot (ankle pivot at origin, sole at -ank)
    const ft = (P['ft' + n] = new Parts1(uv));
    const [bw, bh, bl] = st.boot ?? [0.15, 0.09, 0.27];
    const ank = D.ank;
    ft.add('metal', G.box(bw * 0.7, ank * 0.7, bw * 0.7, 0.02), { p: [0, -ank * 0.35, 0], c: C.d });
    ft.add('paint', G.box(bw, bh, bl, 0.03), { p: [0, -ank + bh / 2, bl * 0.18], c: C.a });
    const toe = st.toe ?? 'cap';
    if (toe === 'cap') ft.add('metal', G.box(bw * 1.04, bh * 0.75, bl * 0.3, 0.025), { p: [0, -ank + bh * 0.38, bl * 0.55], c: C.k });
    else if (toe === 'talon') for (const x of [-0.04, 0.04]) ft.add('metal', G.cone(0.025, 0.12, 6), { p: [x, -ank + 0.03, bl * 0.62], r: [Math.PI / 2, 0, 0], c: C.m });
    ft.add('metal', G.box(bw * 0.8, bh * 0.6, 0.06, 0.015), { p: [0, -ank + bh * 0.3, -bl * 0.32], c: C.k });
    ft.add('metal', G.box(bw * 1.02, 0.02, bl * 1.02, 0.006), { p: [0, -ank + 0.01, bl * 0.18], c: C.k });
  }
  return P;
}

/** Bakes every Parts recorder in `P` into the bone of the same name in skeleton S. */
export function buildAll(S, P) { for (const k in P) if (S[k]) P[k].build(S[k]); }
export { TAU };
