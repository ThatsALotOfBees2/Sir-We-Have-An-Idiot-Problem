// Co-op HUD overlay (top-left): squad list with health / status / ping / own Credits, room
// code, ready-up count between rounds, and a spectate hint when out of lives.
// Created by Game.js as ctx.ui.squad only when ctx.net is set. Styles in ui.css (.hud-squad).
const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class SquadHUD {
  constructor(ctx, root) {
    this.ctx = ctx;
    this.el = document.createElement('div');
    this.el.className = 'hud-squad';
    root.appendChild(this.el);
    this.t = 0;
    this.sig = '';
  }
  update(dt) {
    this.t -= dt;
    if (this.t > 0) return;
    this.t = 0.25;
    const ctx = this.ctx, net = ctx.net;
    if (!net) return;
    const ro = net.roster || [];
    const ping = net.isClient ? `${net.ping | 0} ms` : 'host';
    let html = `<div class="hdr">Squad · ${esc(net.code || '')} · ${ping}</div>`;
    for (const r of ro) {
      const hp01 = r.maxHp ? Math.max(0, Math.min(1, r.hp / r.maxHp)) : 0;
      const status = r.out && !r.alive ? 'OUT' : !r.alive ? 'DOWN' : `${Math.ceil(r.hp)}`;
      const pg = r.self ? 'you' : r.pid === 1 ? 'host' : `${r.ping | 0}ms`;
      const cr = r.self ? ctx.economy.credits : r.credits;
      html += `<div class="sq${r.self ? ' me' : ''}${r.alive ? '' : ' dead'}"><span class="n">${esc(r.name)}</span><span class="pg">${status} · ${pg}</span>`
        + (cr != null ? `<span class="cr">${Math.round(cr)} ¢</span>` : '')
        + `<div class="bar"><i style="width:${Math.round(hp01 * 100)}%;${hp01 < 0.3 ? 'background:var(--bad)' : ''}"></i></div></div>`;
    }
    const st = ctx.waves?.state;
    const ri = net.readyInfo?.();
    if (ri && ri.total > 1 && (st === 'pregame' || st === 'intermission' || st === 'between')) {
      html += `<div class="hdr">Ready ${ri.ready}/${ri.total}${ri.self ? ' ✔' : ' — [B] Ready'}</div>`;
    }
    const p = ctx.player;
    if (p && !p.alive && p.outOfLives && !ctx.game.over) html += '<div class="hdr" style="color:var(--bad)">Out of reinforcements — squad fights on</div>';
    if (html !== this.sig) { this.sig = html; this.el.innerHTML = html; }
  }
  dispose() { this.el.remove(); }
}
