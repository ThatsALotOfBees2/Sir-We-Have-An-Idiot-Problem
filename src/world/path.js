// Lane path math shared by the world builder, AI and stratagems.
// The map's path nodes are smoothed with a centripetal Catmull-Rom curve and
// resampled every STEP metres. Width is interpolated between nodes by distance.
import * as THREE from 'three';
import { SHOP_CHOKEPOINTS } from '../data/maps.js';

const STEP = 0.5;
const UP = new THREE.Vector3(0, 1, 0);

export class LanePath {
  constructor(mapDef) {
    this.mapDef = mapDef;
    const nodes = mapDef.path.map((n) => ({ pos: new THREE.Vector3(n.p[0], 0, n.p[1]), width: n.w, cp: !!n.cp, dist: 0 }));
    this.nodes = nodes;
    const curve = new THREE.CatmullRomCurve3(nodes.map((n) => n.pos.clone()), false, 'centripetal');
    const approxLen = curve.getLength();
    const count = Math.max(8, Math.ceil(approxLen / STEP));
    const pts = curve.getSpacedPoints(count);
    this.pts = pts.map((p) => p.setY(0));
    this.dists = new Float32Array(this.pts.length);
    for (let i = 1; i < this.pts.length; i++) this.dists[i] = this.dists[i - 1] + this.pts[i].distanceTo(this.pts[i - 1]);
    this.length = this.dists[this.dists.length - 1];
    this.dirs = this.pts.map((p, i) => {
      const a = this.pts[Math.max(0, i - 2)], b = this.pts[Math.min(this.pts.length - 1, i + 2)];
      return new THREE.Vector3().subVectors(b, a).setY(0).normalize();
    });
    // node distances = nearest dense sample (curve passes through nodes)
    let start = 0;
    for (const n of nodes) {
      let best = start, bd = Infinity;
      for (let i = start; i < this.pts.length; i++) {
        const d = this.pts[i].distanceToSquared(n.pos);
        if (d < bd) { bd = d; best = i; }
        if (d > bd + 400 && i > best + 40) break;
      }
      n.dist = this.dists[best];
      start = best;
    }
    this.widths = new Float32Array(this.pts.length);
    for (let i = 0; i < this.pts.length; i++) this.widths[i] = this._widthAtDist(this.dists[i]);
  }

  _widthAtDist(d) {
    const ns = this.nodes;
    if (d <= ns[0].dist) return ns[0].width;
    for (let i = 0; i < ns.length - 1; i++) {
      const a = ns[i], b = ns[i + 1];
      if (d <= b.dist) {
        const t = (d - a.dist) / Math.max(1e-6, b.dist - a.dist);
        const s = t * t * (3 - 2 * t);
        return a.width + (b.width - a.width) * s;
      }
    }
    return ns[ns.length - 1].width;
  }

  _index(dist) {
    const d = Math.max(0, Math.min(this.length, dist));
    // dense samples are ~uniform: estimate then correct
    let i = Math.min(this.pts.length - 2, Math.max(0, Math.floor((d / this.length) * (this.pts.length - 1))));
    while (i > 0 && this.dists[i] > d) i--;
    while (i < this.pts.length - 2 && this.dists[i + 1] < d) i++;
    return i;
  }

  /** Sample the centreline at a distance. out = {pos, dir, right, width} (allocated if omitted). */
  sample(dist, out) {
    out = out || { pos: new THREE.Vector3(), dir: new THREE.Vector3(), right: new THREE.Vector3(), width: 0 };
    const i = this._index(dist);
    const d0 = this.dists[i], d1 = this.dists[i + 1];
    const t = d1 > d0 ? Math.max(0, Math.min(1, (dist - d0) / (d1 - d0))) : 0;
    out.pos.lerpVectors(this.pts[i], this.pts[i + 1], t);
    out.dir.lerpVectors(this.dirs[i], this.dirs[i + 1], t).normalize();
    out.right.crossVectors(out.dir, UP).normalize();
    out.width = this.widths[i] + (this.widths[i + 1] - this.widths[i]) * t;
    return out;
  }

  widthAt(dist) { return this._widthAtDist(dist); }

  /** Project a world point. hintDist (optional) restricts search to ±30 m. */
  project(pos, hintDist = null) {
    let lo = 0, hi = this.pts.length - 1;
    if (hintDist != null) { const c = this._index(hintDist); lo = Math.max(0, c - 60); hi = Math.min(this.pts.length - 1, c + 60); }
    let best = lo, bd = Infinity;
    for (let i = lo; i <= hi; i++) {
      const p = this.pts[i];
      const dx = p.x - pos.x, dz = p.z - pos.z;
      const d = dx * dx + dz * dz;
      if (d < bd) { bd = d; best = i; }
    }
    // refine on the segment
    const i = Math.min(best, this.pts.length - 2);
    const a = this.pts[i], b = this.pts[i + 1];
    const abx = b.x - a.x, abz = b.z - a.z;
    const len2 = abx * abx + abz * abz || 1;
    const t = Math.max(0, Math.min(1, ((pos.x - a.x) * abx + (pos.z - a.z) * abz) / len2));
    const dist = this.dists[i] + (this.dists[i + 1] - this.dists[i]) * t;
    const s = this.sample(dist, this._tmp || (this._tmp = { pos: new THREE.Vector3(), dir: new THREE.Vector3(), right: new THREE.Vector3(), width: 0 }));
    const lateral = (pos.x - s.pos.x) * s.right.x + (pos.z - s.pos.z) * s.right.z;
    return { dist, lateral, width: s.width };
  }

  /** World position for (dist, lateral). */
  pointAt(dist, lateral = 0, out = new THREE.Vector3()) {
    const s = this.sample(dist, this._tmp2 || (this._tmp2 = { pos: new THREE.Vector3(), dir: new THREE.Vector3(), right: new THREE.Vector3(), width: 0 }));
    return out.copy(s.pos).addScaledVector(s.right, lateral);
  }

  /** Chokepoint descriptors in the format World.chokepoints expects. */
  buildChokepoints() {
    const cps = [];
    this.nodes.forEach((n, nodeIndex) => {
      if (!n.cp) return;
      const index = cps.length;
      const s = this.sample(n.dist);
      const forward = s.dir.clone();
      const right = s.right.clone();
      const playerSpawn = this.pointAt(n.dist + 7, 0);
      let terminalPos = null;
      if (SHOP_CHOKEPOINTS.includes(index)) {
        const td = n.dist + 13;
        const w = this.widthAt(td);
        terminalPos = this.pointAt(td, (w / 2 - 2.6));
      }
      cps.push({
        index, nodeIndex, dist: n.dist, position: s.pos.clone(), forward, right, width: n.width,
        yaw: Math.atan2(-forward.x, -forward.z),       // object (faces +Z) rotation.y to face incoming robots
        lookYaw: Math.atan2(forward.x, forward.z),     // camera rotation.y to look toward incoming robots
        playerSpawn, terminalPos,
      });
    });
    return cps;
  }

  /** Left/right wall polylines (arrays of Vector3) offset by half width + margin. */
  edges(margin = 0) {
    const left = [], right = [];
    const s = { pos: new THREE.Vector3(), dir: new THREE.Vector3(), right: new THREE.Vector3(), width: 0 };
    for (let i = 0; i < this.pts.length; i += 2) {
      this.sample(this.dists[i], s);
      const h = s.width / 2 + margin;
      left.push(s.pos.clone().addScaledVector(s.right, -h));
      right.push(s.pos.clone().addScaledVector(s.right, h));
    }
    return { left, right };
  }
}
