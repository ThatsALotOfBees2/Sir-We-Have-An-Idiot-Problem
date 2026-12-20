// Floating damage numbers (DOM, pooled elements). Pop-in scale with
// overshoot, drift + rise with deceleration, fade. Crits are gold, headshots
// hot orange-red with a bigger pop. Nearby hits on the same target merge so
// shotguns / beams read as one growing number instead of a spray.
import * as THREE from 'three';

const STYLE_ID = 'fx-dmg-style';
const CSS = `
.fx-dmg-layer{position:fixed;inset:0;pointer-events:none;overflow:hidden;z-index:5}
.fx-dmg{position:absolute;left:0;top:0;will-change:transform,opacity;font:800 16px/1 var(--mono,ui-monospace,Consolas,monospace);
 color:#f4f7fb;letter-spacing:.02em;white-space:nowrap;
 text-shadow:0 0 2px #000,0 1px 0 #000,1px 0 0 #000,-1px 0 0 #000,0 -1px 0 #000,0 2px 6px rgba(0,0,0,.6)}
.fx-dmg.small{color:#c9d2dc;font-size:13px}
.fx-dmg.crit{color:#ffd23a;font-size:20px;text-shadow:0 0 2px #3a1e00,0 1px 0 #3a1e00,1px 0 0 #3a1e00,-1px 0 0 #3a1e00,0 0 10px rgba(255,170,30,.75)}
.fx-dmg.head{color:#ff6a2e;font-size:22px;text-shadow:0 0 2px #2a0600,0 1px 0 #2a0600,1px 0 0 #2a0600,-1px 0 0 #2a0600,0 0 12px rgba(255,80,20,.8)}
.fx-dmg.head.crit{color:#ff3d6e}
.fx-dmg.big{font-size:19px}
.fx-dmg.crit.big,.fx-dmg.head.big{font-size:25px}
.fx-dmg i{font-style:normal;font-size:.7em;margin-left:2px;opacity:.9}
`;

const MAX = 48;
const _v = new THREE.Vector3();

export class DamageNumbers {
  constructor(ctx) {
    this.ctx = ctx;
    if (!document.getElementById(STYLE_ID)) {
      const st = document.createElement('style');
      st.id = STYLE_ID; st.textContent = CSS;
      document.head.appendChild(st);
      this.style = st;
    }
    this.layer = document.createElement('div');
    this.layer.className = 'fx-dmg-layer dmg-numbers';
    ctx.uiRoot.appendChild(this.layer);
    this.items = [];
    this.free = [];
    for (let i = 0; i < MAX; i++) {
      const el = document.createElement('div');
      el.className = 'fx-dmg';
      el.style.display = 'none';
      this.layer.appendChild(el);
      this.free.push({ el, pos: new THREE.Vector3(), vx: 0, vy: 0, t: 0, life: 1, amount: 0, cls: '', pop: 1, sx: 0, sy: 0 });
    }
  }

  spawn(pos, amount, crit, headshot) {
    if (!(amount > 0.5)) return;
    // merge into a fresh number at almost the same spot (pellets, beams)
    for (const n of this.items) {
      if (n.t < 0.18 && n.pos.distanceToSquared(pos) < 0.5 && !!n.crit === !!crit && !!n.head === !!headshot) {
        n.amount += amount; n.t = Math.min(n.t, 0.05); n.pop = 1.25;
        this._text(n);
        return;
      }
    }
    let n = this.free.pop();
    if (!n) { n = this.items.shift(); if (!n) return; }
    n.pos.copy(pos);
    n.pos.y += 0.25;
    n.amount = amount; n.crit = crit; n.head = headshot;
    n.t = 0;
    n.life = crit || headshot ? 1.1 : 0.85;
    n.pop = crit || headshot ? 1.7 : 1.35;
    n.vx = (Math.random() * 2 - 1) * 38;
    n.vy = -(70 + Math.random() * 30);
    n.sx = 0; n.sy = 0;
    const big = amount >= 100 ? ' big' : '';
    n.el.className = 'fx-dmg' + (headshot ? ' head' : '') + (crit ? ' crit' : '') + (!crit && !headshot && amount < 8 ? ' small' : '') + big;
    this._text(n);
    n.el.style.display = '';
    this.items.push(n);
  }
  _text(n) {
    const v = Math.round(n.amount);
    n.el.textContent = (n.crit || n.head) ? `${v}!` : `${v}`;
  }

  update(dt) {
    const cam = this.ctx.camera, W = innerWidth, H = innerHeight;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const n = this.items[i];
      n.t += dt;
      _v.copy(n.pos).project(cam);
      if (n.t > n.life || _v.z > 1 || _v.z < -1) {
        n.el.style.display = 'none';
        this.items.splice(i, 1);
        this.free.push(n);
        continue;
      }
      // screen-space drift with deceleration
      const damp = Math.exp(-n.t * 3.2);
      n.sx += n.vx * damp * dt;
      n.sy += n.vy * damp * dt;
      const k = n.t / n.life;
      // pop: overshoot then settle
      const popT = Math.min(1, n.t / 0.14);
      const scale = popT < 1 ? 0.4 + (n.pop - 0.4) * Math.sin(popT * Math.PI * 0.5) : 1 + (n.pop - 1) * Math.exp(-(n.t - 0.14) * 14);
      const dist = cam.position.distanceTo(n.pos);
      const ds = Math.max(0.7, Math.min(1.25, 14 / Math.max(1, dist)));
      const x = (_v.x * 0.5 + 0.5) * W + n.sx, y = (-_v.y * 0.5 + 0.5) * H + n.sy;
      n.el.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(-50%,-50%) scale(${(scale * ds).toFixed(3)})`;
      n.el.style.opacity = k > 0.65 ? (1 - (k - 0.65) / 0.35).toFixed(3) : '1';
    }
  }
  clear() { for (const n of this.items) { n.el.style.display = 'none'; this.free.push(n); } this.items.length = 0; }
  dispose() {
    this.layer.remove();
    this.style?.remove();
  }
}
