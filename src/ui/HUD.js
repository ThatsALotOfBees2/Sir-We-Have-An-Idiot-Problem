// In-game HUD (DOM). Contract: ARCHITECTURE.md "UI".
import * as THREE from 'three';

const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };

export class HUD {
  constructor(ctx, root) {
    this.ctx = ctx;
    this.el = h(`<div class="hud">
      <div class="vignette"></div>
      <div class="scope" style="display:none"></div>
      <div class="crosshair"><i class="t"></i><i class="b"></i><i class="l"></i><i class="r"></i><i class="dot"></i></div>
      <div class="hitmarker"></div>
      <div class="dmgdir"></div>
      <div class="hud-top"><div class="round"></div><div class="state"></div><div class="gates"></div></div>
      <div class="bossbar" style="display:none"><div class="tag bname"></div><div class="bar"><i></i></div></div>
      <div class="hud-tr"><div class="credits c"></div><div class="xp x"></div><div class="pops"></div></div>
      <div class="hud-bl"><div class="hp-text"></div><div class="hp-bar"><i></i></div><div class="tacbar" style="height:4px;margin-top:4px;width:46%;background:rgba(0,0,0,.45);border-radius:2px;overflow:hidden;opacity:0;transition:opacity .35s"><i style="display:block;height:100%;width:100%;background:#e8c45a;border-radius:2px"></i></div><div class="lives"></div></div>
      <div class="hud-br"><div class="wname"></div><div class="ammo"></div><div class="heatbar bar" style="display:none"><i></i></div><div class="nades"></div></div>
      <div class="toasts"></div>
      <div class="banner" style="opacity:0"><div class="t"></div><div class="s"></div></div>
      <div class="prompt" style="display:none"></div>
      <div class="death" style="display:none"><div class="t">K.I.A.</div><div class="s"></div></div>
      <div class="clicktoplay" style="display:none">CLICK TO RESUME</div>
    </div>`);
    root.appendChild(this.el);
    const q = (s) => this.el.querySelector(s);
    this.$ = {
      cross: q('.crosshair'), hit: q('.hitmarker'), round: q('.round'), state: q('.state'), gates: q('.gates'),
      credits: q('.c'), xp: q('.x'), pops: q('.pops'), hpText: q('.hp-text'), hpBar: q('.hp-bar'), hpFill: q('.hp-bar i'), lives: q('.lives'), tac: q('.tacbar'), tacFill: q('.tacbar i'),
      wname: q('.wname'), ammo: q('.ammo'), heat: q('.heatbar'), heatFill: q('.heatbar i'), nades: q('.nades'), toasts: q('.toasts'),
      banner: q('.banner'), bt: q('.banner .t'), bs: q('.banner .s'), prompt: q('.prompt'), death: q('.death'), deathS: q('.death .s'),
      click: q('.clicktoplay'), vignette: q('.vignette'), scope: q('.scope'), dmgdir: q('.dmgdir'), boss: q('.bossbar'), bossName: q('.bname'), bossFill: q('.bossbar .bar i'),
    };
    this.$.click.addEventListener('click', () => ctx.input.requestLock());
    this.gatePips = ctx.chokepoints.list.map((g, i) => {
      const p = h(`<div class="gate-pip"><div class="lbl">${i === ctx.chokepoints.list.length - 1 ? 'Core' : 'Gate ' + (i + 1)}</div><div class="bar"><i></i></div></div>`);
      this.$.gates.appendChild(p);
      return p;
    });
    this.bannerT = 0; this.hitT = 0; this.offs = [];
    const ev = ctx.events;
    this.offs.push(
      ev.on('notify', (n) => this.toast(n.text, n.kind, n.duration)),
      ev.on('announce', (a) => this.banner(a.title, a.subtitle, a.kind)),
      ev.on('hit:marker', (m) => { this.$.hit.className = 'hitmarker' + (m.kill ? ' kill' : m.headshot ? ' head' : ''); this.$.hit.style.opacity = 1; this.hitT = m.kill ? 0.25 : 0.12; }),
      ev.on('credits:changed', ({ delta }) => delta > 0 && delta >= 5 && this.pop(`+${delta} ¢`, 'var(--accent)')),
      ev.on('xp:changed', ({ delta }) => delta > 0 && delta >= 10 && this.pop(`+${delta} XP`, '#7ee0ff')),
      ev.on('player:damaged', ({ from }) => this.damageDir(from)),
      ev.on('mod:purchased', ({ id }) => {}),
    );
  }
  toast(text, kind = 'info', duration = 3) {
    const t = h(`<div class="toast ${kind}"></div>`); t.textContent = text;
    this.$.toasts.appendChild(t);
    while (this.$.toasts.children.length > 5) this.$.toasts.firstChild.remove();
    setTimeout(() => t.remove(), duration * 1000);
  }
  banner(title, sub = '', kind = 'info') {
    this.$.bt.textContent = title; this.$.bs.textContent = sub || '';
    this.$.banner.className = 'banner ' + (kind || ''); this.$.banner.style.opacity = 1; this.$.banner._v_opacity = '1'; this.bannerT = 3;
  }
  pop(text, color) {
    const p = h(`<div class="pop"></div>`); p.textContent = text; p.style.color = color;
    this.$.pops.appendChild(p); setTimeout(() => p.remove(), 1000);
  }
  damageDir(from) {
    if (!from) return;
    const c = this.ctx.camera;
    const d = new THREE.Vector3().subVectors(from, c.position);
    const ang = Math.atan2(d.x, d.z) - Math.atan2(-Math.sin(c.rotation.y), -Math.cos(c.rotation.y));
    const i = document.createElement('i');
    i.style.transform = `rotate(${-ang}rad)`;
    this.$.dmgdir.appendChild(i);
    setTimeout(() => { i.style.opacity = 0; }, 400);
    setTimeout(() => i.remove(), 1000);
  }
  /** Write to the DOM only when the value changed (avoids per-frame layout work). */
  _set(el, prop, value) {
    const key = '_v_' + prop;
    if (el[key] === value) return;
    el[key] = value;
    if (prop === 'text') el.textContent = value;
    else if (prop === 'html') el.innerHTML = value;
    else if (prop === 'display') el.style.display = value;
    else if (prop === 'opacity') el.style.opacity = value;
    else if (prop === 'width') el.style.width = value;
    else if (prop === 'top' || prop === 'left' || prop === 'background') el.style[prop] = value;
    else if (prop === 'class') el.className = value;
  }
  update(dt) {
    const ctx = this.ctx, $ = this.$, p = ctx.player, w = ctx.weapons, wv = ctx.waves, S = this._set;
    // crosshair spread
    const def = w.current.def;
    const gap = 6 + (def.spread * (1 - w.adsAmount) + p.moveSpeed01 * 0.02 + w.bloom) * 400;
    const [t, b, l, r] = $.cross.children;
    const gp = Math.round(gap);
    S(t, 'top', `${-gp - 8}px`); S(b, 'top', `${gp}px`); S(l, 'left', `${-gp - 8}px`); S(r, 'left', `${gp}px`);
    S($.cross, 'opacity', String(w.scopeActive ? 0 : w.adsAmount > 0.8 ? 0.3 : 1));
    S($.scope, 'display', w.scopeActive ? 'block' : 'none');
    this.hitT -= dt; if (this.hitT <= 0 && $.hit.style.opacity !== '0') $.hit.style.opacity = 0;
    // top
    const stateText = { pregame: 'Prepare', combat: `${wv.toSpawn + wv.aliveCount} robots remaining`, between: 'Next round', intermission: 'Intermission', victory: 'Victory' }[wv.state];
    S($.round, 'text', `Round ${wv.round || 0} / ${wv.totalRounds}`);
    S($.state, 'text', wv.state === 'combat' ? stateText : `${stateText} — ${Math.max(0, Math.ceil(wv.timer))}s`);
    ctx.chokepoints.list.forEach((g, i) => {
      const pip = this.gatePips[i];
      S(pip, 'class', 'gate-pip' + (g.destroyed ? ' dead' : '') + (i === ctx.chokepoints.activeIndex ? ' active' : ''));
      const fill = pip._fill || (pip._fill = pip.querySelector('i'));
      S(fill, 'width', `${Math.round((g.hp / g.maxHp) * 200) / 2}%`);
      S(fill, 'background', g.hp / g.maxHp < 0.35 ? 'var(--bad)' : '');
    });
    const boss = ctx.enemies.bossAlive;
    S($.boss, 'display', boss ? 'block' : 'none');
    if (boss) { S($.bossName, 'text', boss.def.name); S($.bossFill, 'width', `${Math.round((boss.hp / boss.maxHp) * 400) / 4}%`); }
    // economy
    S($.credits, 'text', String(ctx.economy.credits));
    S($.xp, 'text', String(ctx.economy.xp));
    // health
    const hp01 = p.health / p.maxHealth;
    S($.hpText, 'text', `${Math.ceil(p.health)} / ${Math.round(p.maxHealth)}`);
    S($.hpFill, 'width', `${Math.round(hp01 * 200) / 2}%`);
    S($.hpBar, 'class', hp01 < 0.3 ? 'hp-bar low' : 'hp-bar');
    S($.lives, 'text', `Reinforcements: ${p.lives}`);
    // tactical-sprint stamina (only while it is in use or refilling)
    const st = p.tacStamina ?? 1;
    S($.tac, 'opacity', p.alive && (p.tacSprinting || st < 0.995) ? (p.tacSprinting ? '1' : '0.6') : '0');
    S($.tacFill, 'width', `${Math.round(st * 100)}%`);
    S($.tacFill, 'background', st < 0.2 ? 'var(--bad)' : '#e8c45a');
    S($.vignette, 'opacity', String(p.alive ? Math.round(Math.max(0, (0.35 - hp01) / 0.35) * 50) / 50 : 0));
    // weapon
    const s = w.current;
    S($.wname, 'text', s.def.name + (w.reloading ? ' — reloading' : ''));
    if (s.def.usesHeat) { S($.ammo, 'html', s.overheated ? '<small>OVERHEAT</small>' : `${Math.round((1 - s.heat) * 100)}<small>%</small>`); S($.heat, 'display', 'block'); S($.heatFill, 'width', `${Math.round(s.heat * 100)}%`); S($.heatFill, 'background', s.overheated ? 'var(--bad)' : 'var(--accent)'); }
    else { S($.ammo, 'html', `${s.ammo}<small> / ${s.reserve}</small>`); S($.heat, 'display', s.charge > 0 ? 'block' : 'none'); S($.heatFill, 'width', `${Math.round(s.charge * 100)}%`); S($.heatFill, 'background', 'var(--blue)'); }
    S($.nades, 'text', `Grenades ${w.grenades} [G]`);
    // banner
    this.bannerT -= dt; if (this.bannerT <= 0) S($.banner, 'opacity', '0');
    // prompts
    let prompt = '';
    if (!ctx.uiOpen && p.alive) {
      const term = ctx.chokepoints.nearestTerminal(p.position);
      if (term && term.distance < 3) prompt = '<b>[E]</b> Upgrade Terminal — spend XP';
      else if (wv.state === 'intermission' || wv.state === 'pregame') prompt = '<b>[B]</b> Supply panel &nbsp; · &nbsp; <b>[Q]</b> hold for call-ins';
      else if (ctx.stratagems.ready) prompt = '<b>[LMB]</b> throw beacon &nbsp; <b>[RMB]</b> cancel';
    }
    S($.prompt, 'html', prompt); S($.prompt, 'display', prompt ? 'block' : 'none');
    // death
    S($.death, 'display', p.alive || ctx.game.over ? 'none' : 'flex');
    if (!!p.spectating !== $.death.classList.contains('spec')) $.death.classList.toggle('spec', !!p.spectating);
    if (!p.alive) S($.deathS, 'text', p.lives > 0 ? `Reinforcing in ${Math.max(0, Math.ceil(p.respawnTimer))}s — ${p.lives} left`
      : p.spectating ? `Spectating ${p.spectating.name}${p.spectating.count > 1 ? ` (${p.spectating.index + 1}/${p.spectating.count}) — [Click] next ally` : ''}` : 'No reinforcements left');
    S($.click, 'display', !ctx.input.locked && !ctx.uiOpen && !ctx.game.over ? 'flex' : 'none');
  }
  dispose() { this.offs.forEach((f) => f()); this.el.remove(); }
}
