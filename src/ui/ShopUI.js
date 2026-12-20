// XP upgrade terminal. Contract: ARCHITECTURE.md "UI".
import { Modal, esc, fmt } from './Modal.js';
import { MODIFIERS } from '../data/modifiers.js';
import { BALANCE } from '../data/balance.js';
import { ico } from './icons.js';

// data/modifiers.js icon names -> sprite glyphs (unknown names fall back to 'perk')
const MOD_ICON = {
  ammo: 'ammo', beacon: 'signal', bolt: 'zap', bomb: 'grenade', book: 'book-open', boot: 'sprint', bullet: 'dmg', credit: 'cr',
  cross: 'health', gate: 'gate', gear: 'rate', heart: 'heart-pulse', mag: 'ammo', skull: 'skull', star: 'star', turret: 'sentry_mg',
};
const RAR = { common: 'Common', rare: 'Rare', epic: 'Epic', legendary: 'Legendary' };
// "+12% weapon damage." -> numbers in bold
const boldNums = (t) => esc(t).replace(/([+-]?\d+(?:\.\d+)?%?)/g, '<b>$1</b>');

export class ShopUI extends Modal {
  constructor(ctx, root) { super(ctx, root, 'shop glass--l'); }
  open(terminalIndex) {
    this.terminalIndex = terminalIndex;
    if (!this.ctx.mods.offers.length) this.ctx.mods.rollOffers();
    this.ctx.audio?.play('terminal_open');
    super.open();
  }
  render() {
    const ctx = this.ctx, mods = ctx.mods, xp = ctx.economy.xp;
    const coop = !!ctx.net;
    // co-op: paid from the buyer's own XP, but the modifier boosts the whole squad
    const sub = coop
      ? 'Paid with <b>your</b> XP — every upgrade <b>boosts the whole squad</b> for this run. Prices rise with every squad purchase.'
      : 'Modifiers last for this run. Every purchase raises the next price.';
    const where = this.terminalIndex != null ? `Gate ${this.terminalIndex + 1} terminal · ` : '';
    const right = `<div class="hstat"><div class="label">Your XP</div><div class="cur cur--xp">${ico('xp')}${fmt(xp)}</div></div>`;
    this.el.innerHTML = this.head({ icon: 'terminal', eyebrow: `${where}Round ${ctx.waves.round || 0}`, title: 'Upgrade terminal', sub, right })
      + '<div class="modal-body"><div class="offers"></div></div><div class="modal-foot"></div>';
    const grid = this.el.querySelector('.offers');
    for (const id of mods.offers) {
      const m = MODIFIERS[id];
      if (!m) continue;
      const cost = mods.costOf(id), n = mods.stacks(id), maxed = n >= m.maxStacks;
      const card = document.createElement('div');
      card.className = `offer ${m.rarity}${maxed ? ' maxed' : ''}`;
      card.innerHTML = `<div class="top"><span class="label">${RAR[m.rarity] || esc(m.rarity)}</span><span class="label">${n} / ${m.maxStacks}</span></div>
        <div class="ic">${ico(MOD_ICON[m.icon] || 'perk')}</div><div class="nm">${esc(m.name)}</div><div class="ds">${boldNums(m.desc)}</div>
        <div class="st"><span class="pips">${Array.from({ length: m.maxStacks }, (_, i) => `<i class="${i < n ? 'on' : ''}"></i>`).join('')}</span>
        ${coop ? `<span class="team-note">${ico('users', 'i--s')}Whole squad</span>` : `<span class="label">${n ? 'Stacks' : 'New'}</span>`}</div>`;
      const short = xp < cost;
      const label = maxed ? '<span>Maxed out</span>' : short
        ? `<span>Need ${fmt(cost - xp)} more</span><span class="cur short">${ico('xp')}${fmt(cost)}</span>`
        : `<span>Buy</span><span class="cur">${ico('xp')}${fmt(cost)}</span>`;
      // co-op client: buy() sends a request; the panel re-renders when the host's answer arrives (tick)
      card.appendChild(this.btn(label, mods.canBuy(id) ? 'primary' : '', () => { if (mods.buy(id)) this.render(); else if (!ctx.net?.isClient) ctx.audio?.play('ui_error'); }, !mods.canBuy(id)));
      grid.appendChild(card);
    }
    if (!grid.children.length) grid.innerHTML = '<div class="note">Sold out. Reroll for new offers, or come back after the next round.</div>';
    const foot = this.el.querySelector('.modal-foot');
    foot.appendChild(this.btn(`${ico('refresh-cw', 'i--s')}Reroll <span class="cur ${xp < BALANCE.rerollCostXp ? 'short' : 'cur--xp'}">${ico('xp')}${BALANCE.rerollCostXp}</span>`, 'small', () => { if (mods.reroll()) this.render(); }, xp < BALANCE.rerollCostXp));
    foot.appendChild(document.createElement('div')).className = 'vdiv';
    const owned = Object.entries(mods.owned);
    const chips = owned.map(([id, k]) => { const m = MODIFIERS[id]; return m ? `<span class="chip mchip ${m.rarity}"><span class="sq"></span>${esc(m.name)}${k > 1 ? `<span class="x">×${k}</span>` : ''}</span>` : ''; }).join('');
    foot.insertAdjacentHTML('beforeend', `<div class="owned-row"><span class="label">${coop ? 'Squad owns' : 'Owned'} · ${owned.length}</span><div class="chips">${chips || '<span class="label">Nothing yet</span>'}</div></div>`);
    foot.appendChild(this.btn('Close <span class="key">Esc</span>', 'small', () => ctx.game.closeModal()));
  }
  /** Co-op: own XP (host wallet) / team offers / team-owned mods change remotely. */
  tick() {
    const ctx = this.ctx;
    if (!ctx.net) return;
    const m = ctx.mods;
    const sig = `${ctx.economy.xp}|${m.offers.join()}|${Object.entries(m.owned).join()}`;
    if (sig !== this._sig) { const first = this._sig == null; this._sig = sig; if (!first) this.render(); }
  }
}
