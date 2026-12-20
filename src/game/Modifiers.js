// Run modifiers bought with XP at shop terminals. Contract: ARCHITECTURE.md.
// Co-op: the modifier set is TEAM-wide (lives on the host, mirrored by 'mod'),
// but every purchase / reroll is paid from the BUYER's own XP wallet (pid).
import { BASE_STATS, MODIFIERS, MODIFIER_IDS, RARITY_WEIGHT } from '../data/modifiers.js';
import { BALANCE } from '../data/balance.js';
import { weightedPick } from '../core/utils.js';
import { walletFor } from '../net/wallets.js';

export class Modifiers {
  constructor(ctx) {
    this.ctx = ctx;
    this.stats = { ...BASE_STATS };
    this.owned = {};
    this.offers = [];
    this.purchases = 0;
    this.rollOffers();
    // fresh stock at the terminals every intermission
    this._off = ctx.events?.on('intermission:start', () => this.rollOffers());
  }
  stacks(id) { return this.owned[id] || 0; }
  costOf(id) { const m = MODIFIERS[id]; return Math.round(m.xpCost * (1 + this.purchases * BALANCE.shopPriceGrowth)); }
  available(id) { return this.stacks(id) < MODIFIERS[id].maxStacks; }
  /** XP wallet of buyer pid (0 = local player; co-op host: a client's wallet, null if gone). */
  walletOf(pid = 0) { return walletFor(this.ctx, pid); }
  canBuy(id, pid = 0) { const w = this.walletOf(pid); return !!MODIFIERS[id] && this.offers.includes(id) && this.available(id) && !!w && w.xp >= this.costOf(id); }
  rollOffers(n = BALANCE.shopOffers) {
    if (this.ctx.net?.isClient) return this.offers; // co-op: the host's offers are mirrored
    const pool = MODIFIER_IDS.filter((id) => this.available(id));
    const out = [];
    while (out.length < n && pool.length) {
      const id = weightedPick(pool, (i) => RARITY_WEIGHT[MODIFIERS[i].rarity]);
      out.push(id); pool.splice(pool.indexOf(id), 1);
    }
    this.offers = out;
    this.ctx.events?.emit('mods:offers', { offers: out });
    return out;
  }
  reroll(pid = 0) {
    if (this.ctx.net?.isClient) { this.ctx.net.request('reroll', {}); return false; }
    const w = this.walletOf(pid);
    if (!w || !w.spendXp(BALANCE.rerollCostXp, 'reroll')) return false;
    this.rollOffers();
    return true;
  }
  /** Buy an offer with the buyer's own XP; it boosts the whole squad. Co-op client: sends a request; the host's 'mod' message applies it. */
  buy(id, pid = 0) {
    if (!this.canBuy(id, pid)) return false;
    if (this.ctx.net?.isClient) { this.ctx.net.request('buyMod', { id }); return false; }
    if (!this.walletOf(pid).spendXp(this.costOf(id), 'mod')) return false;
    this.apply(id);
    this.purchases++;
    this.offers = this.offers.filter((o) => o !== id);
    this.ctx.events.emit('mod:bought', { id, pid });
    return true;
  }
  /** Apply a modifier without paying (also used by debug). */
  apply(id) {
    const m = MODIFIERS[id];
    if (!m) return;
    for (const [k, v] of Object.entries(m.stats)) this.stats[k] = (this.stats[k] ?? 0) + v;
    this.owned[id] = this.stacks(id) + 1;
    const ctx = this.ctx;
    if (m.stats.maxHealth && ctx.player) { ctx.player.maxHealth = this.stats.maxHealth; ctx.player.heal(m.stats.maxHealth); }
    if (m.stats.extraLives && ctx.player) ctx.player.lives += m.stats.extraLives;
    if (m.stats.gateMaxHpMult) ctx.chokepoints?.refreshMaxHp?.();
    if (m.onBuy === 'repairAllGates40') ctx.chokepoints?.repairAll(0.4);
    if (m.stats.grenadeCapacity && ctx.weapons) ctx.weapons.addGrenades(m.stats.grenadeCapacity);
    ctx.events.emit('mod:purchased', { id, stacks: this.owned[id] });
    ctx.audio?.play('purchase');
  }
  dispose() { this._off?.(); }
}
