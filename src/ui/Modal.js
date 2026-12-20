// Base class for in-game modal panels.
export class Modal {
  constructor(ctx, root, cls = '') {
    this.ctx = ctx;
    this.wrap = document.createElement('div');
    this.wrap.className = 'modal-wrap';
    this.wrap.style.display = 'none';
    this.el = document.createElement('div');
    this.el.className = 'modal panel ' + cls;
    this.wrap.appendChild(this.el);
    root.appendChild(this.wrap);
    this.isOpen = false;
    this.wrap.addEventListener('mousedown', (e) => e.stopPropagation());
  }
  open() { this.isOpen = true; this.wrap.style.display = 'flex'; this.render(); this.ctx.audio?.play('ui_click'); }
  close() { this.isOpen = false; this.wrap.style.display = 'none'; }
  render() {}
  update() { if (this.isOpen) this.tick?.(); }
  dispose() { this.wrap.remove(); }
  btn(label, cls, onClick, disabled = false) {
    const b = document.createElement('button');
    b.className = 'btn ' + (cls || '');
    b.innerHTML = label;
    b.disabled = disabled;
    b.addEventListener('click', (e) => { e.stopPropagation(); this.ctx.audio?.play('ui_click'); onClick(); });
    return b;
  }
}
