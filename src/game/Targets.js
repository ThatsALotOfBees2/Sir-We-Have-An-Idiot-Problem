// Registry of friendly things robots can attack: the player, gates, turrets,
// barricades, the shield dome, etc. Every target implements:
//
//   kind:       'player' | 'gate' | 'turret' | 'barricade' | 'shield' | string
//   position:   THREE.Vector3 (live reference; centre at ground level)
//   radius:     number (m) — horizontal extent for melee reach / aiming
//   height:     number (m) — aim point is position.y + height * 0.6
//   alive:      boolean (property or getter)
//   priority:   number — higher = preferred when distances are similar
//   takeDamage(amount, info) — info: {type, source:'enemy', attacker, point}
// optional:
//   blocksPath: boolean — robots walking the lane must stop and break it
//   pathDist:   number  — where along the lane it blocks (world.projectToPath)
//   halfWidth:  number  — lateral half-extent of the blocker (gates/barricades)
//   flyingIgnores: boolean — flyers fly over it (gates, barricades)
import * as THREE from 'three';

const _v = new THREE.Vector3();

export class Targets {
  constructor() { this.list = []; }
  add(t) { if (!this.list.includes(t)) this.list.push(t); return t; }
  remove(t) { const i = this.list.indexOf(t); if (i >= 0) this.list.splice(i, 1); }
  /** Nearest alive target within maxDist (XZ+Y distance), optionally filtered. */
  nearest(pos, maxDist = Infinity, filter = null) {
    let best = null, bestScore = Infinity;
    for (const t of this.list) {
      if (!t.alive || (filter && !filter(t))) continue;
      const d = Math.max(0, _v.copy(t.position).sub(pos).length() - (t.radius || 0));
      if (d > maxDist) continue;
      const score = d - (t.priority || 0) * 2;
      if (score < bestScore) { bestScore = score; best = t; }
    }
    return best;
  }
  /** All alive targets within radius of pos. */
  within(pos, radius, filter = null) {
    const out = [];
    for (const t of this.list) {
      if (!t.alive || (filter && !filter(t))) continue;
      if (_v.copy(t.position).sub(pos).length() - (t.radius || 0) <= radius) out.push(t);
    }
    return out;
  }
  /** First alive path-blocker ahead of pathDist (smallest pathDist >= d - slack). */
  nextBlocker(pathDist, lateral = 0, slack = 1.5) {
    let best = null;
    for (const t of this.list) {
      if (!t.alive || !t.blocksPath) continue;
      if (t.halfWidth != null && t.lateral != null && Math.abs(lateral - t.lateral) > t.halfWidth + 1.0) continue;
      if (t.pathDist >= pathDist - slack && (!best || t.pathDist < best.pathDist)) best = t;
    }
    return best;
  }
  aimPoint(t, out = new THREE.Vector3()) { return out.copy(t.position).setY(t.position.y + (t.height || 1.6) * 0.6); }
  clear() { this.list.length = 0; }
}
