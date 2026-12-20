// Left-side call-in list. Contract: ARCHITECTURE.md "Stratagems".
import { STRATAGEMS, ARROW_GLYPH } from '../data/stratagems.js';

const hex = (n) => '#' + n.toString(16).padStart(6, '0');

export class StratagemUI {
  constructor(ctx, root) {
    this.ctx = ctx;
    this.el = document.createElement('div');
    this.el.className = 'strat closed';
    root.appendChild(this.el);
    this.rows = ctx.stratagems.loadout.map((id) => {
      const d = STRATAGEMS[id];
      const row = document.createElement('div');
      row.className = 'item';
      row.style.setProperty('--c', hex(d.color));
      row.innerHTML = `<div style="flex:1"><div class="name">${d.name}</div><div class="meta"><span class="cost"></span> · <span class="cdt"></span></div></div><div class="code"></div>`;
      this.el.appendChild(row);
      return { id, row, code: row.querySelector('.code'), cost: row.querySelector('.cost'), cdt: row.querySelector('.cdt') };
    });
    this.hint = document.createElement('div');
    this.hint.className = 'keyhint';
    this.el.appendChild(this.hint);
    this.readyEl = document.createElement('div');
    this.readyEl.className = 'ready';
    this.readyEl.style.display = 'none';
    this.el.appendChild(this.readyEl);
  }
  update() {
    // Only write to the DOM when something changed: rebuilding these rows every
    // frame forced style/layout work that showed up as frame-time hitches.
    const s = this.ctx.stratagems, eco = this.ctx.economy;
    const open = !!s.menuOpen;
    if (this._open !== open) { this._open = open; this.el.classList.toggle('closed', !open); }
    const seq = s.sequence;
    const matches = new Set(open ? s.matches() : []);
    for (const r of this.rows) {
      const d = STRATAGEMS[r.id];
      const cd = s.cooldowns[r.id] || 0;
      const cost = s.cost(r.id);
      const afford = eco.credits >= cost;
      const isCd = cd > 0, dim = (open && seq.length > 0 && !matches.has(r.id)) || !afford;
      if (r._cd !== isCd) { r._cd = isCd; r.row.classList.toggle('cd', isCd); }
      if (r._dim !== dim) { r._dim = dim; r.row.classList.toggle('dim', dim); }
      if (r._cost !== cost) { r._cost = cost; r.cost.textContent = `${cost} ¢`; }
      if (r._afford !== afford) { r._afford = afford; r.cost.style.color = afford ? '' : 'var(--bad)'; }
      const cdt = isCd ? `${Math.ceil(cd)}s` : 'ready';
      if (r._cdt !== cdt) { r._cdt = cdt; r.cdt.textContent = cdt; }
      const on = matches.has(r.id) ? seq.length : 0;
      if (r._on !== on) {
        r._on = on;
        r.code.innerHTML = d.code.map((c, i) => `<span class="${i < on ? 'on' : ''}">${ARROW_GLYPH[c]}</span>`).join('');
      }
    }
    const hint = open ? 'Enter code with W A S D / arrows' : 'Hold [Q] to call in';
    if (this._hint !== hint) { this._hint = hint; this.hint.textContent = hint; }
    const ready = s.ready ? `${STRATAGEMS[s.ready].name} ready — click to throw` : '';
    if (this._ready !== ready) {
      this._ready = ready;
      this.readyEl.style.display = ready ? 'block' : 'none';
      if (ready) this.readyEl.textContent = ready;
    }
  }
  dispose() { this.el.remove(); }
}
