// The ONLY place tower code touches Credits. Co-op wallets are per player (net/wallets.js):
// every charge / refund goes to the wallet of the player who acted (walletFor), never a shared pool.
//   pid: the paying / refunded player (0 or own pid = the local player: solo ctx.economy,
//        host's own wallet; on the co-op host a remote pid is that client's host-side wallet)
import { walletFor } from '../../net/wallets.js';

/** Can `pid` pay `amount`? (clients check their mirror of their own wallet before requesting) */
export function canAffordTower(ctx, pid, amount) {
  const w = walletFor(ctx, pid);
  return !!w && w.credits >= amount;
}

/** Pay for a tower upgrade on the authority (solo / host) from `pid`'s wallet. Returns true when paid. */
export function spendTowerCredits(ctx, pid, amount, reason = 'tower') {
  if (!(amount >= 0)) return false;
  const w = walletFor(ctx, pid);
  if (!w || w.credits < amount) return false;
  return w.spendCredits(amount, reason);
}

/** Give Credits from a tower (sell refund, Salvage Extractor income) to `pid`'s wallet on the authority. */
export function grantTowerCredits(ctx, pid, amount, reason = 'tower') {
  if (!(amount > 0)) return;
  const w = walletFor(ctx, pid);
  if (!w) return; // owner left the game: their wallet is gone
  w.addCredits(amount, reason);
  // a scrap refund gives back what was spent: it is not income (run stats / rewards). Only the
  // local wallet feeds this peer's runStats; a client corrects its own on the 'rq' answer (NetClient).
  if (reason === 'tower_sell' && w === ctx.economy && ctx.runStats) ctx.runStats.creditsEarned = Math.max(0, ctx.runStats.creditsEarned - Math.round(amount));
}
