// The ONLY place tower code touches Credits. Credits are team-shared today (the host's
// ctx.economy); a per-player economy only needs to change these three functions.
//   pid: the paying / refunded player (0 = solo / host's own)

/** Can `pid` pay `amount`? (clients check their mirror of the team credits before requesting) */
export function canAffordTower(ctx, pid, amount) {
  return ctx.economy.credits >= amount;
}

/** Pay for a tower upgrade on the authority (solo / host). Returns true when paid. */
export function spendTowerCredits(ctx, pid, amount, reason = 'tower') {
  if (!(amount >= 0)) return false;
  if (ctx.economy.credits < amount) return false;
  return ctx.economy.spendCredits(amount, reason);
}

/** Give Credits from a tower (sell refund, Salvage Extractor income) on the authority. */
export function grantTowerCredits(ctx, pid, amount, reason = 'tower') {
  if (!(amount > 0)) return;
  ctx.economy.addCredits(amount, reason);
  // a scrap refund gives back what was spent: it is not income (run stats / rewards)
  if (reason === 'tower_sell' && ctx.runStats) ctx.runStats.creditsEarned = Math.max(0, ctx.runStats.creditsEarned - Math.round(amount));
}
