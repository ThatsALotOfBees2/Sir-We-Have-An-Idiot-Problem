// Shared helpers for the mini-bosses (minis.js: ripper / siren / crucible).
import * as THREE from 'three';
import { Parts, Wreck } from '../heavyKit.js';

const CUSTOM = {};
/**
 * Custom bloom glow slot (e.g. 'g_pink' — heavyKit's GLOWS has no pink). Returns a shared MeshBasicMaterial
 * tagged with userData.slot so instantiate() clones it per instance and setGlow(k, slot) drives it.
 */
export function customGlowMat(slot, color, k) {
  if (CUSTOM[slot]) return CUSTOM[slot];
  const m = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), toneMapped: false });
  m.name = 'hv_' + slot; m.userData.slot = slot; m.userData.shared = true;
  CUSTOM[slot] = m;
  return m;
}

/** Build a Parts recorder that only holds 'g_white' parts into `bone`, then retint that mesh with `mat`. */
export function buildCustom(P, bone, mat) {
  const before = bone.children.length;
  P.build(bone);
  for (let i = before; i < bone.children.length; i++) { const c = bone.children[i]; if (c.isMesh) c.material = mat; }
  return bone;
}

/** New Parts recorder (shorthand). */
export const parts = (uv = 0.5) => new Parts(uv);

/**
 * Phase-damage debris: plates detach from the rig (Wreck in root space, with ground bounce), then vanish after
 * `life` s so they do not ride along with the moving root forever.
 */
export class PhaseDebris {
  constructor(rig) { this.rig = rig; this.wreck = null; this.items = []; }
  breakOff(obj, vel, spin, r = 0.3, life = 3.2) {
    if (!obj || obj.userData.broken) return;
    obj.userData.broken = true;
    const rig = this.rig;
    rig.root.updateMatrixWorld(true);
    if (!this.wreck) this.wreck = new Wreck(rig.root, 0);
    this.wreck.groundY = -rig.root.position.y; // flyers: the ground is below the hover root
    this.wreck.add(obj, vel, spin, r, { bounce: 0.35, friction: 0.6 });
    this.items.push({ obj, t: 0, life });
  }
  update(dt) {
    if (!this.wreck) return;
    this.wreck.update(dt);
    for (const it of this.items) {
      if (!it.obj.visible) continue;
      it.t += dt;
      if (it.t > it.life) { it.obj.visible = false; it.obj.position.set(0, -50, 0); }
    }
  }
}

/** Distinct setPhase helper: applies phases 1..i once each (cumulative, idempotent). */
export function applyPhases(rig, i, fn) {
  rig.phase = Math.max(rig.phase || 0, i);
  rig._phaseDone ||= new Set();
  for (let k = 1; k <= i; k++) if (!rig._phaseDone.has(k)) { rig._phaseDone.add(k); fn(k); }
}

/**
 * robots.js runs fitLimbHitboxes() on every rig after construction, appending automatic 'limb' spheres through
 * rig.hitboxes.push. For rigs whose hand-placed spheres already cover the silhouette, refuse those automatic
 * spheres on the given nodes (all nodes when `nodes` is null) — keeps the sphere count low and keeps limb
 * spheres out of the weak-point sight lines.
 */
export function refuseAutoLimbs(rig, nodes = null) {
  const set = nodes ? new Set(nodes) : null;
  rig.hitboxes.push = function (...hs) {
    for (const h of hs) if (!(h.part === 'limb' && (!set || set.has(h.node)))) Array.prototype.push.call(this, h);
    return this.length;
  };
}
