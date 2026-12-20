// Intermission supply panel (Credits). Contract: ARCHITECTURE.md "UI".
// Purchases go through net/supply.js: local in solo / on the host, a request to the host in co-op.
import { Modal, esc, fmt } from './Modal.js';
import { BALANCE } from '../data/balance.js';
import { buySupply, supplyCost } from '../net/supply.js';
import { INTERMISSION_SUPPLIES } from '../data/supplies.js';
import { ico } from './icons.js';
import { actionKey } from '../core/input.js';

const mmss = (s) => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export class IntermissionUI extends Modal {
  constructor(ctx, root) {
    super(ctx, root, 'intermission glass--l');
    this._lastSig = '';
  }
  render() {
    const ctx = this.ctx, cps = ctx.chokepoints, eco = ctx.economy, w = ctx.weapons, p = ctx.player, wv = ctx.waves;
    const pre = wv.state === 'pregame';
    const eyebrow = pre ? 'Pre-deployment · Round 1 incoming' : `Intermission · Rounds 1 – ${Math.max(0, wv.round)} cleared`;
    const sub = pre ? 'Spend your starting Credits before the first wave. Nobody will judge you. Much.'
      : `Patch the gates, restock, and pretend round ${wv.round + 1} will be easier.`;
    const right = `<div class="hstat"><div class="label">Next round</div><div class="num v timer">${mmss(wv.timer)}</div></div><div class="vdiv"></div>
      <div class="hstat"><div class="label">Your Credits</div><div class="cur cur--cr">${ico('cr')}<span class="crv">${fmt(eco.credits)}</span></div></div>`;
    this.el.innerHTML = this.head({ icon: 'wrench', eyebrow, title: 'Supply panel', sub, right })
      + `<div class="modal-body"><div class="sect"><span class="label">Chokepoints</span><span class="rule"></span><span class="label">Repairs are permanent · fallen gates are not</span></div><div class="gcards"></div>
      <div class="sect" style="margin-top:18px"><span class="label">Supplies</span><span class="rule"></span><span class="label">Personal · goes to you</span></div><div class="supplies"></div></div>
      <div class="modal-foot"></div>`;
    const grid = this.el.querySelector('.gcards');
    const last = cps.list.length - 1;
    for (const g of cps.list) {
      const isCore = g.index === last;
      const hp01 = g.destroyed ? 0 : g.hp / g.maxHp, pct = Math.round(hp01 * 100);
      const card = document.createElement('div');
      card.className = 'gcard' + (g.destroyed ? ' dead' : hp01 < 0.35 ? ' crit' : hp01 < 0.85 ? ' hurt' : '') + (g.index === cps.activeIndex && !g.destroyed ? ' active' : '');
      card.innerHTML = `<div class="hd">${ico(isCore ? 'core' : 'gate')}<span class="nm">${isCore ? 'Core' : 'Gate ' + (g.index + 1)}</span><span class="pc num">${pct}%</span></div>
        <div class="bar bar--seg"><i style="width:${pct}%"></i></div>`;
      if (g.destroyed) {
        card.insertAdjacentHTML('beforeend', `<div class="lost">${ico('x', 'i--s')}${isCore ? 'Core lost' : 'Lost for good — fall back'}</div>`);
      } else {
        const missing = 1 - hp01;
        const c10 = cps.repairCost(g.index, 0.1), cFull = cps.repairCost(g.index, missing);
        const full = missing < 0.01;
        const acts = document.createElement('div'); acts.className = 'acts';
        const lbl = (t, c) => `<span>${t}</span>${full ? '' : `<span class="cur ${eco.credits < c ? 'short' : 'cur--cr'}">${fmt(c)}</span>`}`;
        acts.appendChild(this.btn(lbl('+10%', c10), 'small', () => { if (buySupply(ctx, 'repair10', g.index)) this.render(); }, full || eco.credits < c10));
        // the full repair of the gate under attack is the obvious move: make it the actionable one
        const prim = !full && g.index === cps.activeIndex && eco.credits >= cFull && hp01 < 0.85;
        acts.appendChild(this.btn(lbl('Full', cFull), 'small' + (prim ? ' primary' : ''), () => { if (buySupply(ctx, 'repairFull', g.index)) this.render(); }, full || eco.credits < cFull));
        card.appendChild(acts);
      }
      grid.appendChild(card);
    }
    const sup = this.el.querySelector('.supplies');
    const mk = (icon, title, desc, cost, kind, disabled) => {
      const c = document.createElement('div'); c.className = 'sup';
      c.innerHTML = `<div class="ic">${ico(icon)}</div><div><div class="nm">${title}</div><div class="ds">${desc}</div></div>`;
      c.appendChild(this.btn(`<span class="cur ${eco.credits < cost ? 'short' : 'cur--cr'}">${ico('cr')}${fmt(cost)}</span>`, 'small', () => { if (buySupply(ctx, kind)) this.render(); }, disabled || eco.credits < cost));
      sup.appendChild(c);
    };
    mk('ammo', 'Ammo crate', 'Refill all reserve ammo.', BALANCE.ammoRefillCost, 'ammo', false);
    const gmax = w.maxGrenades();
    mk('grenade', 'Frag grenade', w.grenades >= gmax ? `Pouch full · ${w.grenades} / ${gmax}` : `+1 frag · carrying ${w.grenades} / ${gmax}`, BALANCE.grenadeCost, 'grenade', w.grenades >= gmax);
    mk('reinforce', 'Reinforcement', `+1 life · ${p.lives} left`, BALANCE.reinforcementCost, 'life', false);
    // expansion supplies (data/supplies.js): personal unless marked Team
    for (const sd of INTERMISSION_SUPPLIES) {
      const c = supplyCost(ctx, sd.id);
      const need = sd.need ? sd.need(ctx) : true;
      const note = c < 0 ? ' · nothing to repair' : !need ? ' · already maxed' : sd.id === 'plates' && p.overshield > 0 ? ` · shield ${Math.ceil(p.overshield)}` : '';
      mk(sd.icon, sd.name, esc(sd.desc) + note, sd.cost, sd.id, c < 0 || !need);
    }

    const foot = this.el.querySelector('.modal-foot');
    const ri = ctx.net?.readyInfo?.();
    if (ctx.net && ri) {
      const list = ri.list || (ctx.net.readySet ? [...ctx.net.readySet] : []);
      const chips = (ctx.net.roster || []).map((r) => {
        const ok = list.includes(r.pid) || (r.self && ri.self);
        return `<span class="chip${ok ? ' ok' : ''}"><span class="sq"></span>${esc(r.name)}${r.self ? '<span class="x">you</span>' : ''}</span>`;
      }).join('');
      foot.insertAdjacentHTML('beforeend', `<span class="label">Squad</span><div class="chips">${chips}</div>`);
    } else {
      foot.insertAdjacentHTML('beforeend', '<span class="label">Robots are regrouping. So should you.</span>');
    }
    foot.appendChild(document.createElement('div')).className = 'spacer';
    foot.appendChild(this.btn(`Close <span class="key">${esc(actionKey('intermission'))}</span>`, 'small', () => ctx.game.closeModal()));
    const readyLabel = ri && ri.total > 1 ? `${ri.self ? 'Ready' : 'Ready up'} · ${ri.ready} / ${ri.total} squad` : 'Ready — start next round';
    const rb = this.btn(`${ico('check', 'i--s')}${readyLabel}`, 'primary', () => { ctx.waves.ready(); ctx.game.closeModal(); });
    rb.style.minWidth = '230px';
    foot.appendChild(rb);
    this.timerEl = this.el.querySelector('.timer');
    this.tick();
  }
  tick() {
    const wv = this.ctx.waves, ctx = this.ctx;
    // co-op: own credits (host-side wallet) / gates / ready count change remotely -> re-render when they do
    if (ctx.net) {
      const ri = ctx.net.readyInfo?.() || {};
      const sig = `${ctx.economy.credits}|${ctx.chokepoints.list.map((g) => Math.round(g.hp / g.maxHp * 100) + (g.destroyed ? 'x' : '')).join()}|${ctx.player.lives}|${ctx.weapons.grenades}|${Math.ceil(ctx.player.overshield || 0)}|${Math.ceil(ctx.player.health)}|${ri.ready}/${ri.total}`;
      if (sig !== this._lastSig) { const first = !this._lastSig; this._lastSig = sig; if (!first) { this.render(); return; } }
    }
    const t = mmss(wv.timer);
    if (this.timerEl && this.timerEl._v !== t) { this.timerEl._v = t; this.timerEl.textContent = t; }
  }
}
