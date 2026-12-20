// Reload choreography builders (keyframed, normalised time 0..1).
// All positions are gun space; rotations in degrees.
import { keyedReload, setNode, kf, ease } from './rig.js';

const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sc = (a, k) => [a[0] * k, a[1] * k, a[2] * k];
const Z3 = [0, 0, 0];

/**
 * Detachable magazine / cell reload.
 * p = { mag: 'mag', magPos (pivot, gun space), out (drop offset), pouch (hand pos off-screen),
 *       hold (hand offset from mag pivot), holdR (hand rot), pre (pre-insert mag offset), preR,
 *       tilt (gun rot), tiltP (gun pos), lhRest, lhRestR,
 *       bolt: { node, pull (offset), hand (pos), handR, nodes: [extra nodes that follow] } | null,
 *       dropTumble [deg], timeScale }
 */
export function magReload(p) {
  // empty: full choreography incl. the bolt / charging handle; tactical (rounds left): mag swap only, quicker
  if (!p.bolt) return magReloadOne(p);
  const empty = magReloadOne(p), tactical = magReloadOne({ ...p, bolt: null }, true);
  return byKind(tactical, empty);
}
/** Choose a reload variant from rig.reloadKind ('tactical' | 'empty'), fixed at start(). */
function byKind(tactical, empty) {
  let cur = empty;
  return {
    apply(rig, t, s, k) { cur.apply(rig, t, s, k); },
    start(rig) { cur = rig.reloadKind === 'tactical' ? tactical : empty; cur.start?.(rig); },
    end(rig, instant) { tactical.end?.(rig, instant); empty.end?.(rig, instant); },
  };
}
/** Stretch a keyed reload's timeline so it finishes earlier relative to the whole (k > 1). */
function retime(r, k) {
  return { ...r, apply(rig, t, s, x) { r.apply(rig, Math.min(1, t * k), s, x); } };
}
function magReloadOne(p, tacticalVariant = false) {
  const M = p.magPos, hold = p.hold, out = p.out || [0, -0.3, 0.02];
  const pouchMag = add(sub(p.pouch, add(M, hold)), Z3); // mag offset when hand is at pouch
  const pre = p.pre || [0, -0.05, 0.005];
  const tilt = p.tilt || [6, -8, 22], tiltP = p.tiltP || [-0.02, 0.02, 0.02];
  const at = (off) => add(add(M, hold), off);
  const ch = {
    gunR: [[0, Z3], [0.14, tilt], [0.56, tilt], [0.64, add(tilt, [-3, 0, -4])], [0.68, add(tilt, [2, 0, 2])], [0.74, p.bolt ? (p.boltTilt || [0, 10, -12]) : tilt], [0.9, p.bolt ? (p.boltTilt || [0, 10, -12]) : sc(tilt, 0.5)], [1, Z3]],
    gunP: [[0, Z3], [0.14, tiltP], [0.64, tiltP], [0.68, add(tiltP, [0, 0.008, 0])], [0.9, sc(tiltP, 0.4)], [1, Z3]],
    [`${p.mag}P`]: [[0, Z3], [0.12, Z3], [0.17, [0, -0.012, 0]], [0.2, [0, -0.02, 0]], [0.38, out], [0.39, pouchMag], [0.42, pouchMag], [0.58, pre], [0.65, Z3]],
    [`${p.mag}R`]: [[0, Z3], [0.2, Z3], [0.38, p.dropTumble || [30, 10, 20]], [0.39, p.preR || [-12, 0, 0]], [0.58, p.preR || [-12, 0, 0]], [0.65, Z3]],
    [`${p.mag}V`]: [[0, 1], [0.37, 0], [0.42, 1]],
    lhP: [[0, p.lhRest], [0.12, at(Z3)], [0.17, at([0, -0.012, 0])], [0.2, at([0, -0.02, 0])], [0.42, p.pouch], [0.58, at(pre)], [0.65, at(Z3)], [0.68, at([0, -0.006, 0])], [0.7, at([0, -0.012, 0])]],
    lhR: [[0, p.lhRestR], [0.12, p.holdR], [0.42, add(p.holdR, [-30, 0, 0])], [0.58, add(p.holdR, p.preR || [-12, 0, 0])], [0.65, p.holdR], [0.7, p.holdR]],
    lhW: [[0, 0], [0.1, 1], [0.92, 1], [1, 0]],
  };
  if (p.bolt) {
    const B = p.bolt;
    ch.lhP.push([0.78, B.hand], [0.83, B.hand], [0.86, add(B.hand, B.pull)], [0.88, add(B.hand, B.pull)], [1, p.lhRest]);
    ch.lhR.push([0.78, B.handR], [0.88, B.handR], [1, p.lhRestR]);
    for (const n of [B.node, ...(B.nodes || [])]) ch[`${n}P`] = [[0, Z3], [0.83, Z3], [0.86, B.pull], [0.875, B.pull], [0.89, Z3]];
  } else {
    ch.lhP.push([0.8, p.lhRest]);
    ch.lhR.push([0.8, p.lhRestR]);
    ch.lhW = [[0, 0], [0.1, 1], [0.74, 1], [0.84, 0]];
  }
  return keyedReload(ch, { custom: p.custom, end: p.end });
}
function sub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }

/** Pistol-style: mag drops, new mag from below, slide release (slide locked back if empty). */
export function pistolReload(p) {
  if (!p.slide) return pistolReloadOne(p);
  return byKind(pistolReloadOne({ ...p, slide: null }), pistolReloadOne(p));
}
function pistolReloadOne(p) {
  const M = p.magPos, hold = p.hold;
  const at = (off) => add(add(M, hold), off);
  const pouchMag = sub(p.pouch, add(M, hold));
  const ch = {
    gunR: [[0, Z3], [0.12, p.tilt || [6, 22, -28]], [0.6, p.tilt || [6, 22, -28]], [0.66, [4, 16, -20]], [0.85, [2, 8, -8]], [1, Z3]],
    gunP: [[0, Z3], [0.12, [-0.04, 0.045, 0.0]], [0.64, [-0.04, 0.045, 0.0]], [0.67, [-0.04, 0.053, 0.0]], [0.85, [-0.02, 0.02, 0.0]], [1, Z3]],
    [`${p.mag}P`]: [[0, Z3], [0.08, Z3], [0.12, [0, -0.03, 0]], [0.3, [0, -0.3, 0.02]], [0.31, pouchMag], [0.34, pouchMag], [0.56, [0, -0.06, 0.004]], [0.64, Z3]],
    [`${p.mag}R`]: [[0, Z3], [0.12, Z3], [0.3, [40, 0, 20]], [0.31, [-14, 0, 0]], [0.56, [-8, 0, 0]], [0.64, Z3]],
    [`${p.mag}V`]: [[0, 1], [0.29, 0], [0.33, 1]],
    lhP: [[0, p.lhRest], [0.1, add(p.lhRest, [0.03, -0.06, -0.04])], [0.34, p.pouch], [0.56, at([0, -0.06, 0.004])], [0.64, at(Z3)], [0.67, at([0, -0.008, 0])], [0.69, at(Z3)], [0.86, p.lhRest]],
    lhR: [[0, p.lhRestR], [0.1, p.holdR], [0.69, p.holdR], [0.86, p.lhRestR]],
    lhW: [[0, 0], [0.08, 1], [0.8, 1], [0.9, 0]],
  };
  if (p.slide) ch[`${p.slide}P`] = [[0, [0, 0, -p.slideTravel]], [0.72, [0, 0, -p.slideTravel]], [0.73, [0, 0, -p.slideTravel * 1.05]], [0.76, Z3]];
  return keyedReload(ch, { custom: p.custom, end: p.end });
}

/**
 * Per-shell tube loading (pump shotgun). The rig calls apply(rig, t, s, loadK)
 * every frame with loadK = loading-stance blend; t = progress of the current shell.
 * p = { shell: node name (attached to the left hand), port, pouch, shellR, tilt, tiltP }
 */
export function shellReload(p) {
  const tmp = [0, 0, 0], tmp2 = [0, 0, 0];
  const cycleP = [[0, p.pouch], [0.4, add(p.port, p.approach || [0, -0.05, -0.03])], [0.62, p.port], [0.78, add(p.port, p.push || [0, 0.01, 0.045])], [1, p.pouch]];
  const cycleR = [[0, p.shellR], [0.62, p.shellR], [0.78, add(p.shellR, [8, 0, 0])], [1, p.shellR]];
  return {
    apply(rig, t, s, loadK = 0) {
      const k = ease.io(Math.min(1, loadK));
      if (k < 0.001) { if (rig.nodes[p.shell]) rig.nodes[p.shell].visible = false; return; }
      rig.off.r.set(p.tilt[0] * k * 0.01745, p.tilt[1] * k * 0.01745, p.tilt[2] * k * 0.01745);
      rig.off.p.set(p.tiltP[0] * k, p.tiltP[1] * k, p.tiltP[2] * k);
      const loading = rig.reload.active && rig.reload.el < rig.reload.dur;
      kf(cycleP, loading ? t : 0, tmp);
      kf(cycleR, loading ? t : 0, tmp2);
      rig.setLeftHand(tmp, tmp2, k);
      const shell = rig.nodes[p.shell];
      if (shell) shell.visible = loading && t < 0.76;
    },
    end(rig, instant) {
      if (rig.nodes[p.shell]) rig.nodes[p.shell].visible = false;
      if (!instant && rig.reloadKind !== 'tactical') rig.rackT = 0; // chamber a round only when it ran empty
    },
  };
}

export { keyedReload, setNode, kf, ease, add, sub, sc, Z3 };
