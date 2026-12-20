// Shared helpers for the expansion call-in handlers (game/callins/offense.js, supply.js).
// Everything here runs on the authority (solo / co-op host). Visuals go through ctx.effects and
// positional sounds through ctx.audio, which the co-op host replicates automatically (net/NetFx.js).
import * as THREE from 'three';

const _a = new THREE.Vector3();

/**
 * Friendly fire for strikes, applied the same way to every squad member (local player and the
 * host's proxies of remote players): the Projectiles.explode rule, 35% x 50% of the blast damage
 * at the centre, fading to nothing at 80% of the radius. Gates, the core and towers are never hit.
 */
export function squadFF(ctx, pos, radius, damage, type = 'explosive') {
  if (!(damage > 0)) return;
  for (const t of ctx.targets.list) {
    if (t.kind !== 'player' || !t.alive) continue;
    const d = t.position.distanceTo(pos);
    if (d < radius * 0.8) t.takeDamage(damage * 0.35 * (1 - d / radius) * 0.5, { type, source: 'stratagem', point: pos });
  }
}

/** Strike blast: robots take full splash damage (falloff 40% at the edge); squad gets squadFF. */
export function blast(ctx, pos, radius, damage, o = {}) {
  const type = o.type || 'explosive';
  ctx.projectiles.explode(pos, radius, damage, { type, team: 'player', source: 'stratagem', color: o.color, visual: o.visual !== false, armorScale: o.armorScale || 0, ff: false, falloff: o.falloff !== false });
  if (o.ff !== false) squadFF(ctx, pos, radius, o.ffDamage ?? damage, type);
}

/** Damage every robot in radius (no falloff), optionally only ground / air. Returns hits. */
export function areaDamage(ctx, pos, radius, amount, type, filter = null) {
  let n = 0;
  for (const e of ctx.enemies.query(pos, radius)) {
    if (filter && !filter(e)) continue;
    ctx.enemies.damage(e, amount, { type, source: 'stratagem', splash: true, point: e.position });
    n++;
  }
  return n;
}

/** Run fn(dt, t) every frame (game time) until it returns false. onEnd runs once when removed. */
export function every(S, fn, onEnd = null) {
  let t = 0;
  S.deployables.push({ update: (dt) => { t += dt; return fn(dt, t) !== false; }, remove: () => { onEnd?.(); } });
}

/** Snap v to the ground (and out of lane walls). */
export function grounded(ctx, v, r = 0.5) { ctx.world.collide(v, r); v.y = ctx.world.groundHeight(v.x, v.z); return v; }

/** Orbital shell streak from the sky to `at`. */
export function streak(ctx, at, color = 0xffb070, width = 2.5) {
  ctx.effects.beam(_a.copy(at).setY(at.y + 140), at, { color, duration: 0.14, width });
}

/** Random point in a disc around c (uniform). */
export function inDisc(c, r, out = new THREE.Vector3()) {
  const a = Math.random() * Math.PI * 2, d = Math.sqrt(Math.random()) * r;
  return out.set(c.x + Math.cos(a) * d, c.y, c.z + Math.sin(a) * d);
}

export const UP = new THREE.Vector3(0, 1, 0);
export function sideOf(dir, out = new THREE.Vector3()) { return out.set(dir.z, 0, -dir.x); }
export function safeDir(dir) { return dir && dir.lengthSq() > 1e-6 ? dir.clone().setY(0).normalize() : new THREE.Vector3(0, 0, 1); }
