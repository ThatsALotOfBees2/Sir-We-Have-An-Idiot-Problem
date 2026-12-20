// Prop placement along the lane: edge props against the walls, low cover in
// wide sections, outer props beyond the walls. Registers colliders, raycast
// proxies and light anchors.
import * as THREE from 'three';

const _m = new THREE.Matrix4();
const _q = new THREE.Quaternion();
const _s = new THREE.Vector3();
const _p = new THREE.Vector3();
const _UP = new THREE.Vector3(0, 1, 0);

/** Place one prop instance (variant index or random) at world x,y,z with yaw and scale. */
export function placeProp(W, def, x, y, z, yaw, scale, { variant = null, solid = true, tilt = 0 } = {}) {
  const v = def.variants[variant ?? Math.floor(W.rng() * def.variants.length) % def.variants.length];
  _q.setFromAxisAngle(_UP, yaw);
  if (tilt) _q.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(tilt * (W.rng() - 0.5), 0, tilt * (W.rng() - 0.5))));
  _m.compose(_p.set(x, y, z), _q, _s.set(scale, scale, scale));
  for (const part of v) W.B.add(part.g, part.m, _m, { sway: part.sway ?? 1, swayHeight: (part.swayH || 4) * scale, swayBase: y, swayConst: part.swayConst ?? null });
  const c = def.collider;
  if (c && solid) {
    const top = y + c.top * scale;
    if (c.type === 'circle') { W.C.circle(x, z, c.r * scale, top); W.P.cyl(x, y + (c.top * scale) / 2, z, c.r * scale * 0.85, c.top * scale); }
    else { W.C.box(x, z, c.hx * scale, c.hz * scale, yaw, top); W.P.box(x, y + (c.top * scale) / 2, z, c.hx * 2 * scale * 0.95, c.top * scale, c.hz * 2 * scale * 0.95, yaw); }
  }
  if (def.lights) for (const l of def.lights) {
    const lp = new THREE.Vector3(l.x, l.y, l.z).multiplyScalar(scale).applyAxisAngle(_UP, yaw).add(new THREE.Vector3(x, y, z));
    W.anchors.push({ pos: lp, color: new THREE.Color(l.color), intensity: l.intensity, range: l.range, pulse: !!l.pulse, flicker: !!l.neon });
  }
}

/** True if (d, lateral) is in a reserved gameplay area (gates, terminals, spawns, base, start). */
export function reserved(W, d, x, z, rad = 1.5) {
  if (d < W.startClear || d > W.baseStart) return true;
  for (const cp of W.chokepoints) {
    if (Math.abs(d - cp.dist) < 6.5) return true;
    if (cp.terminalPos && Math.hypot(x - cp.terminalPos.x, z - cp.terminalPos.z) < 4 + rad) return true;
    if (Math.hypot(x - cp.playerSpawn.x, z - cp.playerSpawn.z) < 3.5 + rad) return true;
  }
  return false;
}

/**
 * kinds: {kindId: def}; weights: {kindId: w}; opts.density (props per metre per side ~ 1/7)
 */
export function scatterProps(W, kinds, weights, { spacing = [5, 10], coverEvery = 22, outerCount = 60, outerRange = [4, 28], edgeKinds = null } = {}) {
  const lane = W.lane, rng = W.rng;
  const s = { pos: new THREE.Vector3(), dir: new THREE.Vector3(), right: new THREE.Vector3(), width: 0 };
  const pickFrom = (filter) => {
    const ids = Object.keys(weights).filter((k) => kinds[k] && filter(kinds[k]));
    const tot = ids.reduce((a, k) => a + weights[k], 0);
    let r = rng() * tot;
    for (const k of ids) { r -= weights[k]; if (r <= 0) return k; }
    return ids[0];
  };
  // ---- edge props (inside lane, against the walls)
  for (const side of [-1, 1]) {
    let d = W.startClear + rng() * 4;
    while (d < W.baseStart) {
      lane.sample(d, s);
      const hw = s.width / 2;
      const id = pickFrom((k) => k.place === 'edge' || k.place === 'wall' || k.place === 'both');
      const def = kinds[id];
      if (id && def) {
        const sc = def.size[0] + rng() * (def.size[1] - def.size[0]);
        const depth = def.collider ? (def.collider.type === 'box' ? (def.alongLane ? def.collider.hx : def.collider.hz) : def.collider.r) * sc : 0.5;
        const inset = def.place === 'wall' ? depth + 0.15 : depth + 0.3 + rng() * 1.4;
        const lat = side * Math.max(0.5, hw - inset);
        const x = s.pos.x + s.right.x * lat, z = s.pos.z + s.right.z * lat;
        if (!reserved(W, d, x, z, depth) && W.field.e(x, z) < -0.2) {
          let yaw;
          const inward = Math.atan2(-s.right.x * side, -s.right.z * side);
          if (def.alongLane) yaw = Math.atan2(s.dir.x, s.dir.z) + (rng() < 0.5 ? 0 : Math.PI) + (def.place === 'wall' ? 0 : (rng() - 0.5) * 0.4);
          else if (def.place === 'wall' || def.faceLane) yaw = inward;
          else yaw = rng() * Math.PI * 2;
          placeProp(W, def, x, 0, z, yaw, sc);
        }
      }
      d += spacing[0] + rng() * (spacing[1] - spacing[0]);
    }
  }
  // ---- low cover in wide sections (keep the centre clear)
  const coverIds = Object.keys(kinds).filter((k) => kinds[k].cover && (weights[k] || kinds[k].place === 'cover'));
  if (coverIds.length) {
    for (let d = W.startClear + 10; d < W.baseStart - 6; d += coverEvery * (0.7 + rng() * 0.6)) {
      lane.sample(d, s);
      const hw = s.width / 2;
      if (hw < 10) continue;
      const near = W.chokepoints.some((cp) => Math.abs(d - cp.dist) < 12);
      if (near) continue;
      const def = kinds[coverIds[Math.floor(rng() * coverIds.length)]];
      const side = rng() < 0.5 ? -1 : 1;
      const lat = side * (4 + rng() * Math.max(0.5, hw - 8));
      const x = s.pos.x + s.right.x * lat, z = s.pos.z + s.right.z * lat;
      if (reserved(W, d, x, z, 2)) continue;
      const yaw = def.alongLane ? Math.atan2(s.right.x, s.right.z) : Math.atan2(s.dir.x, s.dir.z);
      placeProp(W, def, x, 0, z, yaw + (rng() - 0.5) * 0.3, 1);
    }
  }
  // ---- outer props (beyond the walls, on the terrain)
  const outerIds = Object.keys(weights).filter((k) => kinds[k] && (kinds[k].place === 'outer' || kinds[k].place === 'both'));
  if (outerIds.length && W.terrainHeight) {
    let placed = 0, tries = 0;
    while (placed < outerCount && tries < outerCount * 8) {
      tries++;
      const d = -8 + rng() * (lane.length + 16);
      lane.sample(Math.max(0, Math.min(lane.length, d)), s);
      const side = rng() < 0.5 ? -1 : 1;
      const e = outerRange[0] + rng() * (outerRange[1] - outerRange[0]);
      const lat = side * (s.width / 2 + e);
      const x = s.pos.x + s.right.x * lat, z = s.pos.z + s.right.z * lat;
      const eg = W.field.e(x, z);
      if (eg < outerRange[0] * 0.8) continue;
      const id = outerIds[Math.floor(rng() * outerIds.length)];
      const def = kinds[id];
      let y = W.terrainHeight(x, z);
      if (y == null) continue;
      const sc = def.size[0] + rng() * (def.size[1] - def.size[0]);
      // on slopes, seat the prop at the lowest ground around its footprint so it never hangs over an edge
      const fr = 1.1 * sc;
      let slope = 0;
      for (let k = 0; k < 6; k++) {
        const a = (k / 6) * Math.PI * 2, h = W.terrainHeight(x + Math.cos(a) * fr, z + Math.sin(a) * fr);
        if (h != null && h < y) { slope = Math.max(slope, y - h); }
      }
      if (slope > fr * 1.6) continue;          // cliff face: skip rather than float
      y -= Math.min(slope, 2.5 * sc);
      placeProp(W, def, x, y - 0.2, z, rng() * Math.PI * 2, sc * (def.place === 'outer' ? 1 : 1.2), { solid: false });
      placed++;
    }
  }
}
