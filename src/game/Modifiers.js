// Run modifiers bought with XP at shop terminals. Contract: ARCHITECTURE.md.
import { BASE_STATS, MODIFIERS, MODIFIER_IDS, RARITY_WEIGHT } from '../data/modifiers.js';
import { BALANCE } from '../data/balance.js';
import { weightedPick } from '../core/utils.js';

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
  canBuy(id) { return this.offers.includes(id) && this.available(id) && this.ctx.economy.xp >= this.costOf(id); }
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
  reroll() {
    if (this.ctx.net?.isClient) { this.ctx.net.request('reroll', {}); return false; }
    if (!this.ctx.economy.spendXp(BALANCE.rerollCostXp, 'reroll')) return false;
    this.rollOffers();
    return true;
  }
  /** Buy an offer with (team) XP. Co-op client: sends a request; the host's 'mod' message applies it. */
  buy(id) {
    if (!this.canBuy(id)) return false;
    if (this.ctx.net?.isClient) { this.ctx.net.request('buyMod', { id }); return false; }
    if (!this.ctx.economy.spendXp(this.costOf(id), 'mod')) return false;
    this.apply(id);
    this.purchases++;
    this.offers = this.offers.filter((o) => o !== id);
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
