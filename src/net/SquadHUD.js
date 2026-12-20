// Co-op HUD overlay (top-left): squad list with health / status / ping (and a squad-mate's
// own Credits when the roster carries them), room code, ready-up count between rounds,
// and a spectate hint when out of lives.
// Created by Game.js as ctx.ui.squad only when ctx.net is set. Styles: src/ui/styles/hud.css (.hud-squad).
// Mounts inside the HUD element (so it follows Settings > HUD scale); rebuilt at most 4x/s and only on change.
import { actionKey } from '../core/input.js';

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

export class SquadHUD {
  constructor(ctx, root) {
    this.ctx = ctx;
    this.el = document.createElement('div');
    this.el.className = 'hud-squad';
    (root.querySelector?.('.hud') || root).appendChild(this.el);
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
    let html = `<div class="hd"><span class="label" style="color:var(--fg-2)">Squad</span><span class="label">· ${esc(net.code || '')} ·</span><span class="label">${ping}</span></div>`;
    for (const r of ro) {
      const hp01 = r.maxHp ? Math.max(0, Math.min(1, r.hp / r.maxHp)) : 0;
      const status = r.out && !r.alive ? 'OUT' : !r.alive ? 'DOWN' : `${Math.ceil(r.hp)}`;
      const pg = r.self ? 'you' : r.pid === 1 ? 'host' : `${r.ping | 0}ms`;
      const cr = r.self ? ctx.economy.credits : r.credits;
      const cls = 'mate' + (r.self ? ' me' : '') + (!r.alive ? ' down' : hp01 < 0.3 ? ' low' : '');
      html += `<div class="${cls}"><span class="n"><span class="dot"></span>${esc(r.name)}</span><span class="st${r.alive ? '' : ' t-danger'}">${status} · ${pg}</span>`
        + (cr != null ? `<span class="cr">${Math.round(cr)} ¢</span>` : '')
        + `<div class="bar"><i style="width:${Math.round(hp01 * 100)}%"></i></div></div>`;
    }
    const st = ctx.waves?.state;
    const ri = net.readyInfo?.();
    if (ri && ri.total > 1 && (st === 'pregame' || st === 'intermission' || st === 'between')) {
      html += `<div class="ft">Ready ${ri.ready}/${ri.total}${ri.self ? ' ✔' : ` · <span class="k">[${esc(actionKey('intermission'))}]</span> ready up`}</div>`;
    }
    const p = ctx.player;
    if (p && !p.alive && p.outOfLives && !ctx.game.over) html += '<div class="ft warn">Out of reinforcements — squad fights on</div>';
    if (html !== this.sig) { this.sig = html; this.el.innerHTML = html; }
  }
  dispose() { this.el.remove(); }
}
