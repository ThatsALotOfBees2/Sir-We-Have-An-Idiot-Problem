// Shared helpers for the colossi bosses (heliostat, voltarch): phase-damage debris that falls in world space,
// glow-slot recolouring, angle wrapping.
import * as THREE from 'three';
import { Wreck } from '../heavyKit.js';

const _v = new THREE.Vector3();

/** Re-tint a per-instance glow slot (instantiate() clones one material per slot per instance). */
export function recolorGlow(inst, slot, hex, k = 1) {
  const m = inst.mats.bySlot[slot];
  if (!m) return;
  m.userData.base = new THREE.Color(hex).multiplyScalar(k);
  m.color.copy(m.userData.base);
}

export const wrapAngle = (a) => a - Math.round(a / (Math.PI * 2)) * Math.PI * 2;

/**
 * Armour plates knocked off by setPhase: detached into the root's parent (world) so they stay where they fell
 * while the boss walks on. Hitboxes that hung from a detached node are removed (no ghost spheres).
 */
export class Debris {
  constructor(rig) { this.rig = rig; this.items = []; this.wreck = null; this.space = null; }
  _ensure() {
    if (this.wreck) return;
    const root = this.rig.root;
    this.space = root.parent || root;
    this.wreck = new Wreck(this.space, this.space === root ? 0 : root.position.y);
  }
  /** velLocal / spin in root-local axes. */
  add(obj, velLocal, spin, radius = 0.4) {
    this._ensure();
    _v.copy(velLocal);
    if (this.space !== this.rig.root) _v.applyQuaternion(this.rig.root.quaternion);
    this.wreck.add(obj, _v, spin, radius, { bounce: 0.32, friction: 0.5 });
    this.items.push({ obj, t: 0 });
    const nodes = new Set(); obj.traverse((o) => nodes.add(o));
    const hbs = this.rig.hitboxes;
    for (let i = hbs.length - 1; i >= 0; i--) if (nodes.has(hbs[i].node)) hbs.splice(i, 1);
    return obj;
  }
  update(dt) {
    if (!this.wreck) return;
    this.wreck.update(dt);
    for (const it of this.items) {
      it.t += dt;
      if (it.t > 12 && it.obj.visible) { it.obj.position.y -= dt * 0.4; if (it.t > 16) it.obj.visible = false; }
    }
  }
  dispose() { for (const it of this.items) it.obj.parent?.remove(it.obj); this.items.length = 0; }
}
