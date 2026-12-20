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
    const s = this.ctx.stratagems, eco = this.ctx.economy;
    this.el.classList.toggle('closed', !s.menuOpen);
    const seq = s.sequence;
    const matches = new Set(s.menuOpen ? s.matches() : []);
    for (const r of this.rows) {
      const d = STRATAGEMS[r.id];
      const cd = s.cooldowns[r.id];
      const cost = s.cost(r.id);
      const afford = eco.credits >= cost;
      r.row.classList.toggle('cd', cd > 0);
      r.row.classList.toggle('dim', (s.menuOpen && seq.length > 0 && !matches.has(r.id)) || !afford);
      r.cost.textContent = `${cost} ¢`;
      r.cost.style.color = afford ? '' : 'var(--bad)';
      r.cdt.textContent = cd > 0 ? `${Math.ceil(cd)}s` : 'ready';
      const on = matches.has(r.id) ? seq.length : 0;
      r.code.innerHTML = d.code.map((c, i) => `<span class="${i < on ? 'on' : ''}">${ARROW_GLYPH[c]}</span>`).join('');
    }
    this.hint.textContent = s.menuOpen ? 'Enter code with W A S D / arrows' : 'Hold [Q] to call in';
    if (s.ready) { this.readyEl.style.display = 'block'; this.readyEl.textContent = `${STRATAGEMS[s.ready].name} ready — click to throw`; }
    else this.readyEl.style.display = 'none';
  }
  dispose() { this.el.remove(); }
}
