// Personal buffs from supply call-ins and intermission supplies, applied to the LOCAL player of
// this peer. The authority calls applyBuff directly for its own player and sends a
// {k: 'buff', ...} grant to a co-op client (net/supply.js applyGrant -> applyBuff).
//   ammo  fraction of every slot's ammo to refill     gr   frag grenades
//   heal  HP                                           sh   overshield HP (absorbs damage first, cap 250)
//   sp/spT  move-speed multiplier / seconds            ar/arT damage-taken multiplier / seconds
//   life  reinforcements                               txt  toast text
export const OVERSHIELD_CAP = 250;

export function applyBuff(ctx, g = {}) {
  const w = ctx.weapons, p = ctx.player;
  if (!w || !p) return;
  if (+g.ammo > 0) w.refillAmmo(Math.min(1, +g.ammo));
  if (+g.gr > 0) w.addGrenades(Math.min(10, +g.gr | 0));
  if (+g.heal > 0) p.heal(Math.min(1000, +g.heal));
  if (+g.sh > 0 && p.alive) {
    p.overshield = Math.min(OVERSHIELD_CAP, (p.overshield || 0) + Math.min(OVERSHIELD_CAP, +g.sh));
    p.overshieldMax = Math.max(p.overshieldMax || 0, p.overshield);
    ctx.audio?.play('shield_up', { volume: 0.6 });
  }
  // overlapping boosts: a stronger one replaces the active one (with its own duration), an equal one
  // extends it, a weaker one is ignored while the stronger lasts
  if (+g.sp > 1 && +g.spT > 0) {
    const m = Math.min(1.6, +g.sp), t = Math.min(180, +g.spT), cur = p.speedBoostT > 0 ? p.speedBoostMult : 1;
    if (m > cur) { p.speedBoostMult = m; p.speedBoostT = t; } else if (m === cur) p.speedBoostT = Math.max(p.speedBoostT, t);
  }
  if (+g.ar > 0 && +g.ar < 1 && +g.arT > 0) {
    const m = Math.max(0.4, +g.ar), t = Math.min(180, +g.arT), cur = p.armorBuffT > 0 ? p.armorBuffMult : 1;
    if (m < cur) { p.armorBuffMult = m; p.armorBuffT = t; } else if (m === cur) p.armorBuffT = Math.max(p.armorBuffT, t);
  }
  if (+g.life > 0) { if (p.addLife) p.addLife(Math.min(3, +g.life | 0)); else p.lives += 1; }
  if (g.txt) ctx.events.emit('notify', { text: String(g.txt).slice(0, 80), kind: 'good', duration: 2 });
  if (!g.quiet) ctx.audio?.play('purchase', { volume: 0.7 });
}

/** Give buff g to squad member `who` ({pid, local}) — local applies now, remote gets a grant. */
export function giveBuff(ctx, who, g) {
  if (!who) return;
  if (who.local) applyBuff(ctx, g);
  else ctx.net?.grant?.(who.pid, { k: 'buff', ...g });
}
