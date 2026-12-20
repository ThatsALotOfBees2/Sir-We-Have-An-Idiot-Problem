// XP upgrade terminal. Contract: ARCHITECTURE.md "UI".
import { Modal } from './Modal.js';
import { MODIFIERS } from '../data/modifiers.js';
import { BALANCE } from '../data/balance.js';

export class ShopUI extends Modal {
  constructor(ctx, root) { super(ctx, root, 'shop'); }
  open(terminalIndex) {
    this.terminalIndex = terminalIndex;
    if (!this.ctx.mods.offers.length) this.ctx.mods.rollOffers();
    this.ctx.audio?.play('terminal_open');
    super.open();
  }
  render() {
    const ctx = this.ctx, mods = ctx.mods;
    // co-op: paid from the buyer's own XP, but the modifier boosts the whole squad
    const sub = ctx.net
      ? 'Paid with <b>your</b> XP — every upgrade <b>boosts the whole squad</b> for this run. Prices rise with every squad purchase.'
      : 'Modifiers last for this run. Prices rise with every purchase.';
    this.el.innerHTML = `<div class="row"><div><h2 class="title-font">Upgrade Terminal</h2><div class="sub">${sub}</div></div><div class="spacer"></div>${ctx.net ? '<div class="tag" style="margin-right:8px">Your XP</div>' : ''}<div class="xp" style="font-size:22px">${ctx.economy.xp}</div></div>`;
    const grid = document.createElement('div');
    grid.className = 'grid'; grid.style.gridTemplateColumns = 'repeat(auto-fill, minmax(210px, 1fr))';
    for (const id of mods.offers) {
      const m = MODIFIERS[id];
      const cost = mods.costOf(id);
      const card = document.createElement('div');
      card.className = `card rarity-${m.rarity}`;
      card.innerHTML = `<div class="tag">${m.rarity}${ctx.net ? ' · squad-wide' : ''}</div><h3>${m.name}</h3><p>${m.desc}</p><div class="tag">${ctx.net ? 'Squad owns' : 'Owned'} ${mods.stacks(id)} / ${m.maxStacks}</div>`;
      // co-op client: buy() sends a request; the panel re-renders when the host's answer arrives (tick)
      card.appendChild(this.btn(`Buy — ${cost} XP`, 'primary', () => { if (mods.buy(id)) this.render(); else if (!ctx.net?.isClient) ctx.audio?.play('ui_error'); }, !mods.canBuy(id)));
      grid.appendChild(card);
    }
    if (!mods.offers.length) grid.innerHTML = '<p class="sub">Sold out. Reroll for new offers.</p>';
    this.el.appendChild(grid);
    const row = document.createElement('div');
    row.className = 'row'; row.style.marginTop = '16px';
    row.appendChild(this.btn(`Reroll — ${BALANCE.rerollCostXp} XP`, '', () => { if (mods.reroll()) this.render(); }, ctx.economy.xp < BALANCE.rerollCostXp));
    const owned = Object.entries(mods.owned).map(([id, n]) => `${MODIFIERS[id].name}${n > 1 ? ' ×' + n : ''}`).join(', ');
    const o = document.createElement('div'); o.className = 'sub'; o.style.margin = '0'; o.style.flex = '1';
    o.textContent = owned ? `Owned: ${owned}` : 'No modifiers yet.';
    row.appendChild(o);
    row.appendChild(this.btn('Close [Esc]', '', () => ctx.game.closeModal()));
    this.el.appendChild(row);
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
