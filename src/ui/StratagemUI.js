// Call-ins on the HUD. Contract: ARCHITECTURE.md "Stratagems".
//  * bottom-centre strip: one slot per loadout entry (data-driven, any count up to LOADOUT_SLOTS):
//    category colour, icon, radial cooldown (--p), red dot when unaffordable, highlight when in hand
//  * call-in uplink (top-left, while the call-in key is held): code tiles light up as typed,
//    a rail marks matches, a wrong input shakes the row
//  * beacon in hand: centre prompt + a 3D throw arc and landing ring in the world (ThrowArc.js)
// Everything is diffed: the DOM is only written when a value changes.
import { STRATAGEMS } from '../data/stratagems.js';
import { ico, codeTiles, stratIcon } from './icons.js';
import { actionKey } from '../core/input.js';
import { ThrowArc } from './ThrowArc.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const CAT = { offense: 'offense', defense: 'defense', supply: 'supply' };
const ARROW_ICON = { U: 'au', D: 'ad', L: 'al', R: 'ar' };

export class StratagemUI {
  constructor(ctx, root) {
    this.ctx = ctx;
    const hud = root.querySelector('.hud');
    const stripHost = hud?.querySelector('.cs-slot') || root;
    this.hud = hud;
    // ---- strip
    this.strip = document.createElement('div');
    this.strip.className = 'cstrip';
    this.strip.innerHTML = '<div class="slots"></div><div class="hint label"></div>';
    stripHost.appendChild(this.strip);
    const slotsEl = this.strip.firstChild;
    this.hintEl = this.strip.lastChild;
    // ---- uplink
    this.el = document.createElement('div');
    this.el.className = 'strat';
    this.el.innerHTML = `<div class="up hpanel">
        <div class="uh"><div class="row"><span class="sect grow"><span class="label" style="color:var(--fg-1)">Call-in uplink</span><span class="rule"></span></span><span class="label mc"></span></div>
          <div class="seq"></div></div>
        <div class="list"></div>
        <div class="uf"><span class="label rel"></span><span class="grow"></span><span class="label avail"></span></div>
      </div>`;
    (hud || root).appendChild(this.el);
    const q = (s) => this.el.querySelector(s);
    this.$ = { mc: q('.mc'), seq: q('.seq'), list: q('.list'), rel: q('.rel'), avail: q('.avail') };
    // ---- throw prompt
    this.throwEl = document.createElement('div');
    this.throwEl.className = 'hz hz-throw';
    this.throwEl.innerHTML = '<div class="t"></div><div class="k"></div>';
    (hud || root).appendChild(this.throwEl);
    this.throwT = this.throwEl.firstChild; this.throwK = this.throwEl.lastChild;

    this.rows = ctx.stratagems.loadout.filter((id) => STRATAGEMS[id]).map((id, i) => {
      const d = STRATAGEMS[id], cat = CAT[d.category] || 'defense';
      const cs = document.createElement('div');
      cs.className = `cs ${cat}`;
      cs.title = d.name;
      cs.innerHTML = `${ico(stratIcon(d))}<div class="cd" style="display:none"></div><span class="n">${i + 1}</span>`;
      slotsEl.appendChild(cs);
      const it = document.createElement('div');
      it.className = `it ${cat}`;
      it.innerHTML = `<div class="ic">${ico(stratIcon(d))}</div><div><div class="nm">${esc(d.name)}${d.who ? ` <span class="label">· ${d.who === 'personal' ? 'personal' : d.who === 'squad' ? 'squad' : 'team'}</span>` : ''}</div><div class="meta"><span class="cur cur--cr">${ico('cr')}<span class="cv"></span></span><span class="st"></span></div></div><span class="ccode"></span><div class="cdbar" style="display:none"><i></i></div>`;
      this.$.list.appendChild(it);
      return {
        id, d, cs, cd: cs.querySelector('.cd'), it, cost: it.querySelector('.cur'), cv: it.querySelector('.cv'), st: it.querySelector('.st'),
        code: it.querySelector(".ccode"), cdbar: it.querySelector('.cdbar'), cdfill: it.querySelector('.cdbar i'),
      };
    });
    if (!this.rows.length) this.strip.style.display = 'none';
    this.arc = new ThrowArc(ctx);
    this._errT = 0;
    this._off = ctx.events.on('stratagem:input', (e) => {
      if (!e.error) return;
      this.$.seq.classList.remove('err'); void this.$.seq.offsetWidth; this.$.seq.classList.add('err');
      this._errT = 0.6;
    });
  }

  _set(el, prop, value) {
    const key = '_v_' + prop;
    if (el[key] === value) return;
    el[key] = value;
    if (prop === 'text') el.textContent = value;
    else if (prop === 'html') el.innerHTML = value;
    else if (prop === 'class') el.className = value;
    else if (prop[0] === '-') el.style.setProperty(prop, value);
    else el.style[prop] = value;
  }

  update(dt = 0) {
    const ctx = this.ctx, s = ctx.stratagems, eco = ctx.economy, S = this._set, $ = this.$;
    const open = !!s.menuOpen && !ctx.uiOpen;
    S(this.el, 'class', open ? 'strat open' : 'strat');
    if (this.hud && this.hud._uplink !== open) { this.hud._uplink = open; this.hud.classList.toggle('uplink', open); }
    const seq = s.sequence, n = seq.length;
    let matches = 0;
    for (const r of this.rows) {
      const cd = s.cooldowns[r.id] || 0, cost = s.cost(r.id), afford = eco.credits >= cost;
      const total = s.cooldownOf ? s.cooldownOf(r.id) : r.d.cooldown;
      const isCd = cd > 0;
      const match = open && !isCd && (r.d.code || []).join('').startsWith(seq.join(''));
      if (match) matches++;
      const inHand = s.ready === r.id;
      // strip slot
      S(r.cs, 'class', `cs ${CAT[r.d.category] || 'defense'}${isCd ? ' cool' : ''}${!afford && !isCd ? ' poor' : ''}${inHand ? ' ready' : ''}`);
      S(r.cd, 'display', isCd ? 'grid' : 'none');
      if (isCd) { S(r.cd, '--p', `${Math.round((cd / Math.max(0.01, total)) * 100)}%`); S(r.cd, 'text', `${Math.ceil(cd)}s`); }
      if (!open) continue;
      // uplink row
      S(r.it, 'class', `it ${CAT[r.d.category] || 'defense'}${n > 0 && match ? ' match' : ''}${(n > 0 && !match) || isCd || !afford ? ' dim' : ''}${isCd ? ' cd' : ''}`);
      S(r.cv, 'text', String(cost));
      S(r.cost, 'class', 'cur cur--cr' + (afford ? '' : ' short'));
      S(r.st, 'class', 'st' + (isCd ? '' : afford ? ' ok' : ' short'));
      S(r.st, 'text', isCd ? `· Cooling ${Math.ceil(cd)}s` : afford ? '· Ready' : `· Need ${cost - Math.floor(eco.credits)} more`);
      const lit = match ? n : 0;
      if (r._lit !== lit) { r._lit = lit; r.code.innerHTML = codeTiles(r.d.code, lit); }
      S(r.cdbar, 'display', isCd ? 'block' : 'none');
      if (isCd) S(r.cdfill, 'width', `${Math.round((1 - cd / Math.max(0.01, total)) * 100)}%`);
    }
    if (open) {
      S($.mc, 'text', n > 0 ? `${matches} / ${this.rows.length} match` : `${this.rows.length} linked`);
      if ($.seq._n !== seq.join('')) { $.seq._n = seq.join(''); $.seq.innerHTML = seq.map((c) => `<span class="ar">${ico(ARROW_ICON[c] || 'au')}</span>`).join('') + '<span class="cur"></span><span class="grow"></span>'
        + `<span class="label">${esc([actionKey('stratUp'), actionKey('stratLeft'), actionKey('stratDown'), actionKey('stratRight')].join(' '))} · arrows</span>`; }
      S($.rel, 'html', `<span class="key">${esc(actionKey('stratagem'))}</span> release to cancel`);
      S($.avail, 'html', `<span class="t-credits">${ico('cr')} ${Math.floor(eco.credits).toLocaleString('en-US')}</span> available`);
    }
    if (this._errT > 0) { this._errT -= dt; if (this._errT <= 0) $.seq.classList.remove('err'); }
    // strip hint
    const ready = s.ready && STRATAGEMS[s.ready];
    const hk = ready ? 'r' + actionKey('fire') : open ? 'o' : 'h' + actionKey('stratagem');
    if (this.hintEl._k !== hk) {
      this.hintEl._k = hk;
      this.hintEl.className = 'hint label' + (ready ? ' ready' : '');
      this.hintEl.innerHTML = ready ? `${esc(ready.name)} armed` : open ? 'Enter code' : `Hold <span class="key">${esc(actionKey('stratagem'))}</span> call-in`;
    }
    // beacon in hand: prompt + arc
    const showThrow = !!ready && ctx.player.alive && !ctx.uiOpen;
    S(this.throwEl, 'class', showThrow ? 'hz hz-throw on' : 'hz hz-throw');
    if (showThrow) {
      S(this.throwT, 'text', `${ready.name} — ready`);
      S(this.throwK, 'html', `<span class="label"><span class="key key--l key--signal">${esc(actionKey('fire'))}</span> Throw beacon</span><span class="label m"><span class="key key--l">${esc(actionKey('aim'))}</span> Cancel</span>`);
    }
    this.arc.update(showThrow ? ready : null);
  }
  dispose() { this._off?.(); this.arc.dispose(); this.el.remove(); this.strip.remove(); this.throwEl.remove(); }
}
