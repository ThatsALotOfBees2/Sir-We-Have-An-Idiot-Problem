// Intermission supply panel (credits). Contract: ARCHITECTURE.md "UI".
import { Modal } from './Modal.js';
import { BALANCE } from '../data/balance.js';
import { buySupply } from '../net/supply.js';

export class IntermissionUI extends Modal {
  constructor(ctx, root) {
    super(ctx, root, 'intermission');
    this._lastSig = '';
  }
  render() {
    const ctx = this.ctx, cps = ctx.chokepoints, eco = ctx.economy, w = ctx.weapons, p = ctx.player;
    this.el.innerHTML = `<div class="row"><div><h2 class="title-font">Supply Panel</h2><div class="sub timer"></div></div><div class="spacer"></div>${ctx.net ? '<div class="tag" style="margin-right:8px">Your Credits</div>' : ''}<div class="credits" style="font-size:22px">${eco.credits}</div></div>`;
    const grid = document.createElement('div');
    grid.className = 'grid'; grid.style.gridTemplateColumns = 'repeat(5, 1fr)';
    for (const g of cps.list) {
      const last = g.index === cps.list.length - 1;
      const card = document.createElement('div');
      card.className = 'card';
      const pct = Math.round((g.hp / g.maxHp) * 100);
      card.innerHTML = `<h3>${last ? 'Core' : 'Gate ' + (g.index + 1)}</h3><div class="tag">${g.destroyed ? 'DESTROYED' : pct + '%'}</div><div class="bar"><i style="width:${g.destroyed ? 0 : pct}%"></i></div>`;
      if (g.destroyed) {
        const lost = document.createElement('div'); lost.className = 'tag'; lost.style.color = 'var(--bad)';
        lost.textContent = last ? 'Core lost' : 'Lost for good — fall back';
        card.appendChild(lost);
      } else {
        const missing = 1 - g.hp / g.maxHp;
        const c10 = cps.repairCost(g.index, 0.1), cFull = cps.repairCost(g.index, missing);
        card.appendChild(this.btn(`+10% ${c10}¢`, 'small', () => { if (buySupply(ctx, 'repair10', g.index)) this.render(); }, missing < 0.01 || eco.credits < c10));
        card.appendChild(this.btn(`Full ${cFull}¢`, 'small', () => { if (buySupply(ctx, 'repairFull', g.index)) this.render(); }, missing < 0.01 || eco.credits < cFull));
      }
      grid.appendChild(card);
    }
    this.el.appendChild(grid);
    const sup = document.createElement('div');
    sup.className = 'grid'; sup.style.gridTemplateColumns = 'repeat(3, 1fr)'; sup.style.marginTop = '14px';
    // purchases go through net/supply.js: local in solo / on the host, a request to the host in co-op
    const mk = (title, desc, cost, kind, disabled) => {
      const c = document.createElement('div'); c.className = 'card';
      c.innerHTML = `<h3>${title}</h3><p>${desc}</p>`;
      c.appendChild(this.btn(`${cost}¢`, 'primary small', () => { if (buySupply(ctx, kind)) this.render(); }, disabled || eco.credits < cost));
      sup.appendChild(c);
    };
    mk('Ammo Crate', 'Refill all reserve ammo.', BALANCE.ammoRefillCost, 'ammo', false);
    mk('Grenade', `+1 frag (${w.grenades}/${w.maxGrenades()}).`, BALANCE.grenadeCost, 'grenade', w.grenades >= w.maxGrenades());
    mk('Reinforcement', `+1 life (${p.lives} left).`, BALANCE.reinforcementCost, 'life', false);
    this.el.appendChild(sup);
    const row = document.createElement('div');
    row.className = 'row'; row.style.marginTop = '16px';
    row.appendChild(document.createElement('div')).className = 'spacer';
    row.appendChild(this.btn('Close [B]', '', () => ctx.game.closeModal()));
    const ri = ctx.net?.readyInfo?.();
    const readyLabel = ri && ri.total > 1 ? `Ready (${ri.ready}/${ri.total} squad)` : 'Ready — start next round';
    row.appendChild(this.btn(readyLabel, 'primary', () => { ctx.waves.ready(); ctx.game.closeModal(); }));
    this.el.appendChild(row);
    this.timerEl = this.el.querySelector('.timer');
    this.tick();
  }
  tick() {
    const wv = this.ctx.waves, ctx = this.ctx;
    // co-op: own credits (host-side wallet) / gates / ready count change remotely -> re-render when they do
    if (ctx.net) {
      const ri = ctx.net.readyInfo?.() || {};
      const sig = `${ctx.economy.credits}|${ctx.chokepoints.list.map((g) => Math.round(g.hp / g.maxHp * 100) + (g.destroyed ? 'x' : '')).join()}|${ctx.player.lives}|${ctx.weapons.grenades}|${ri.ready}/${ri.total}`;
      if (sig !== this._lastSig) { const first = !this._lastSig; this._lastSig = sig; if (!first) { this.render(); return; } }
    }
    if (this.timerEl) this.timerEl.textContent = `Next round in ${Math.max(0, Math.ceil(wv.timer))}s — spend Credits on repairs and supplies.`;
  }
}
