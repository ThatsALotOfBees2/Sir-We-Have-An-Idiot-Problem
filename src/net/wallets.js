// Personal Credits / XP wallets (co-op). Every player owns one wallet:
//  * solo + co-op host: the local player's wallet is ctx.economy (Game.js);
//  * co-op host: one RemoteWallet per connected client, kept by NetHost
//    (r.wallet) and replicated to its owner ('wal' message + roster rows);
//  * co-op client: ctx.economy mirrors its own host-side wallet (netSet).
// Income (kills, ...) is paid IN FULL to every wallet (payAll); spending is
// always taken from the wallet of the player who asked (walletFor).
import { BALANCE } from '../data/balance.js';

/** Host-side wallet of a remote player. Same spend/add API as ctx.economy, but silent (no local events). */
export class RemoteWallet {
  constructor(credits = BALANCE.startCredits, xp = BALANCE.startXp) {
    this.credits = credits; this.xp = xp;
    this.dirty = true; // needs to be sent to its owner
  }
  addCredits(n) { n = Math.round(n); if (!n) return; this.credits += n; this.dirty = true; }
  addXp(n) { n = Math.round(n); if (!n) return; this.xp += n; this.dirty = true; }
  spendCredits(n) { n = Math.round(n); if (!(this.credits >= n)) return false; this.credits -= n; this.dirty = true; return true; }
  spendXp(n) { n = Math.round(n); if (!(this.xp >= n)) return false; this.xp -= n; this.dirty = true; return true; }
}

/**
 * Wallet that pays for an action of player `pid` (0 / own pid = the local player).
 * On the co-op host a remote pid resolves to that client's wallet, or null if
 * the player is gone (never falls back to the host's own wallet).
 */
export function walletFor(ctx, pid = 0) {
  if (!pid || !ctx.net?.isHost || pid === ctx.net.selfPid) return ctx.economy;
  return ctx.net.walletOf?.(pid) || null;
}

/** Pay income to every wallet in full (solo / client: just the local one; clients get theirs from the host). */
export function payAll(ctx, credits, xp, reason = '') {
  if (credits) ctx.economy.addCredits(credits, reason);
  if (xp) ctx.economy.addXp(xp, reason);
  if (ctx.net?.isHost) ctx.net.payRemotes?.(credits, xp, reason);
}
