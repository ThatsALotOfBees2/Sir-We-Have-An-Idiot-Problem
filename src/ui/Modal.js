// Base class for in-game modal panels ("Tactical Glass": smoked glass, chamfered
// corners). Opens in 200 ms (fade + 8 px slide, CSS), closes in 120 ms.
// Subclasses implement render() (and optionally tick() for per-frame updates).
import { ico, mountIcons } from './icons.js';

export const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export const fmt = (n) => Math.round(+n || 0).toLocaleString('en-US');

export class Modal {
  /** cls: panel classes; wrapCls: extra classes on the full-screen wrap (e.g. 'results-wrap'). */
  constructor(ctx, root, cls = '', wrapCls = '') {
    this.ctx = ctx;
    mountIcons(); // idempotent: the HUD / menu usually mounted the sprite already
    this.wrap = document.createElement('div');
    this.wrap.className = 'modal-wrap ' + wrapCls;
    this.wrap.style.display = 'none';
    this.el = document.createElement('div');
    this.el.className = 'modal glass glass--strong ' + cls;
    this.wrap.appendChild(this.el);
    root.appendChild(this.wrap);
    this.isOpen = false;
    this._closeT = 0;
    this.wrap.addEventListener('mousedown', (e) => e.stopPropagation());
  }
  open() {
    clearTimeout(this._closeT);
    this.isOpen = true;
    this.wrap.classList.remove('closing');
    this.wrap.style.display = 'flex';
    this.render();
    this.ctx.audio?.play('ui_click');
  }
  close() {
    this._confirmDone?.(false); // a pending confirm must not outlive the panel (its key listener would eat Enter/Esc)
    if (!this.isOpen) return;
    this.isOpen = false;
    this.wrap.classList.add('closing');
    clearTimeout(this._closeT);
    this._closeT = setTimeout(() => { if (!this.isOpen) { this.wrap.style.display = 'none'; this.wrap.classList.remove('closing'); } }, 120);
  }
  render() {}
  update() { if (this.isOpen) this.tick?.(); }
  dispose() { this._confirmDone?.(false); clearTimeout(this._closeT); this.wrap.remove(); }
  btn(label, cls, onClick, disabled = false) {
    const b = document.createElement('button');
    b.className = 'btn ' + (cls || '');
    b.innerHTML = label;
    b.disabled = disabled;
    b.addEventListener('click', (e) => { e.stopPropagation(); this.ctx.audio?.play('ui_click'); onClick(); });
    return b;
  }
  /** Standard header: eyebrow (icon + label), title, sub line, optional right-hand block. */
  head({ icon, eyebrow, title, sub = '', right = '', rail = true }) {
    return `${rail ? '<div class="rail"></div>' : ''}<div class="modal-head"><div>
      <div class="eyebrow">${icon ? ico(icon) : ''}<span class="label">${eyebrow}</span></div>
      <div class="ttl">${title}</div>${sub ? `<p class="subline">${sub}</p>` : ''}</div>
      ${right ? `<div class="hright">${right}</div>` : ''}</div>`;
  }
  /**
   * In-UI confirmation (no window.confirm: it would steal focus from the game and is
   * blocked in some embeds). Resolves true on confirm.
   */
  confirm({ title, text, ok = 'Confirm', cancel = 'Cancel', danger = true }) {
    return new Promise((resolve) => {
      const box = document.createElement('div');
      box.className = 'mconfirm';
      box.innerHTML = `<div class="glass glass--strong mconfirm-box"><div class="eyebrow">${ico('triangle-alert')}<span class="label">Confirm</span></div>
        <div class="h3">${esc(title)}</div><p class="body-s">${esc(text)}</p><div class="row acts"></div></div>`;
      const acts = box.querySelector('.acts');
      const done = (v) => { if (this._confirmDone === done) this._confirmDone = null; box.remove(); document.removeEventListener('keydown', key, true); resolve(v); };
      // Enter activates the focused button (native); only Esc is handled here
      const key = (e) => { if (e.key === 'Escape') { e.stopPropagation(); e.preventDefault(); done(false); } };
      this._confirmDone?.(false);
      this._confirmDone = done;
      acts.appendChild(document.createElement('div')).className = 'spacer';
      acts.appendChild(this.btn(esc(cancel), '', () => done(false)));
      const okb = this.btn(esc(ok), danger ? 'danger' : 'primary', () => done(true));
      acts.appendChild(okb);
      document.addEventListener('keydown', key, true);
      this.wrap.appendChild(box);
      okb.focus();
    });
  }
}
