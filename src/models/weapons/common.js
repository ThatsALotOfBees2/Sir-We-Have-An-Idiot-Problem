// Small shared animation helpers for gun specs.
import { setNode } from './rig.js';

const _p = [0, 0, 0];
/** 0..1..0 cycle profile after the last shot: fast back (tBack), return (tRet). */
export function cycleK(rig, tBack = 0.03, tRet = 0.05, delay = 0) {
  const t = rig.fireT - delay;
  if (t < 0 || rig.shots === 0) return 0;
  if (t < tBack) return t / tBack;
  return Math.max(0, 1 - (t - tBack) / tRet);
}
/** Move a node by `travel` (offset) scaled by the cycle profile. */
export function cycleNode(rig, name, travel, tBack, tRet, delay = 0, rotDeg = null) {
  const k = cycleK(rig, tBack, tRet, delay);
  _p[0] = travel[0] * k; _p[1] = travel[1] * k; _p[2] = travel[2] * k;
  setNode(rig.nodes[name], _p, rotDeg ? [rotDeg[0] * k, rotDeg[1] * k, rotDeg[2] * k] : null);
  return k;
}
/** Set a per-rig glow material's brightness (multiplier of its base colour). */
export function glowLevel(rig, key, k) {
  const m = rig.glow[key];
  if (!m) return;
  m.color.copy(m.userData.base).multiplyScalar(Math.max(0, k));
}
/** Blend a per-rig glow material between its base colour and another (r,g,b) at intensity k. */
export function glowMix(rig, key, k, r, g, b, mix) {
  const m = rig.glow[key];
  if (!m) return;
  const c = m.userData.base;
  m.color.setRGB((c.r * (1 - mix) + r * mix) * k, (c.g * (1 - mix) + g * mix) * k, (c.b * (1 - mix) + b * mix) * k);
}
export { setNode };
