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
      <div class="hud-bl"><div class="hp-text"></div><div class="hp-bar"><i></i></div><div class="lives"></div></div>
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
      credits: q('.c'), xp: q('.x'), pops: q('.pops'), hpText: q('.hp-text'), hpBar: q('.hp-bar'), hpFill: q('.hp-bar i'), lives: q('.lives'),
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
    this.$.banner.className = 'banner ' + (kind || ''); this.$.banner.style.opacity = 1; this.bannerT = 3;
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
  update(dt) {
    const ctx = this.ctx, $ = this.$, p = ctx.player, w = ctx.weapons, wv = ctx.waves;
    // crosshair spread
    const def = w.current.def;
    const gap = 6 + (def.spread * (1 - w.adsAmount) + p.moveSpeed01 * 0.02 + w.bloom) * 400;
    const [t, b, l, r] = $.cross.children;
    t.style.top = `${-gap - 8}px`; b.style.top = `${gap}px`; l.style.left = `${-gap - 8}px`; r.style.left = `${gap}px`;
    $.cross.style.opacity = w.scopeActive ? 0 : w.adsAmount > 0.8 ? 0.3 : 1;
    $.scope.style.display = w.scopeActive ? 'block' : 'none';
    this.hitT -= dt; if (this.hitT <= 0) $.hit.style.opacity = 0;
    // top
    const stateText = { pregame: 'Prepare', combat: `${wv.toSpawn + wv.aliveCount} robots remaining`, between: 'Next round', intermission: 'Intermission', victory: 'Victory' }[wv.state];
    $.round.textContent = wv.round ? `Round ${wv.round} / ${wv.totalRounds}` : `Round 0 / ${wv.totalRounds}`;
    $.state.textContent = wv.state === 'combat' ? stateText : `${stateText} — ${Math.max(0, Math.ceil(wv.timer))}s`;
    ctx.chokepoints.list.forEach((g, i) => {
      const pip = this.gatePips[i];
      pip.className = 'gate-pip' + (g.destroyed ? ' dead' : '') + (i === ctx.chokepoints.activeIndex ? ' active' : '');
      const fill = pip.querySelector('i');
      fill.style.width = `${(g.hp / g.maxHp) * 100}%`;
      fill.style.background = g.hp / g.maxHp < 0.35 ? 'var(--bad)' : '';
    });
    const boss = ctx.enemies.bossAlive;
    $.boss.style.display = boss ? 'block' : 'none';
    if (boss) { $.bossName.textContent = boss.def.name; $.bossFill.style.width = `${(boss.hp / boss.maxHp) * 100}%`; }
    // economy
    $.credits.textContent = ctx.economy.credits;
    $.xp.textContent = ctx.economy.xp;
    // health
    const hp01 = p.health / p.maxHealth;
    $.hpText.textContent = `${Math.ceil(p.health)} / ${Math.round(p.maxHealth)}`;
    $.hpFill.style.width = `${hp01 * 100}%`;
    $.hpBar.classList.toggle('low', hp01 < 0.3);
    $.lives.textContent = `Reinforcements: ${p.lives}`;
    $.vignette.style.opacity = p.alive ? Math.max(0, (0.35 - hp01) / 0.35) : 0;
    // weapon
    const s = w.current;
    $.wname.textContent = s.def.name + (w.reloading ? ' — reloading' : '');
    if (s.def.usesHeat) { $.ammo.innerHTML = s.overheated ? '<small>OVERHEAT</small>' : `${Math.round((1 - s.heat) * 100)}<small>%</small>`; $.heat.style.display = 'block'; $.heatFill.style.width = `${s.heat * 100}%`; $.heatFill.style.background = s.overheated ? 'var(--bad)' : 'var(--accent)'; }
    else { $.ammo.innerHTML = `${s.ammo}<small> / ${s.reserve}</small>`; $.heat.style.display = s.charge > 0 ? 'block' : 'none'; $.heatFill.style.width = `${s.charge * 100}%`; $.heatFill.style.background = 'var(--blue)'; }
    $.nades.textContent = `Grenades ${w.grenades} [G]`;
    // banner
    this.bannerT -= dt; if (this.bannerT <= 0) $.banner.style.opacity = 0;
    // prompts
    let prompt = '';
    if (!ctx.uiOpen && p.alive) {
      const term = ctx.chokepoints.nearestTerminal(p.position);
      if (term && term.distance < 3) prompt = '<b>[E]</b> Upgrade Terminal — spend XP';
      else if (wv.state === 'intermission' || wv.state === 'pregame') prompt = '<b>[B]</b> Supply panel &nbsp; · &nbsp; <b>[Q]</b> hold for call-ins';
      else if (ctx.stratagems.ready) prompt = '<b>[LMB]</b> throw beacon &nbsp; <b>[RMB]</b> cancel';
    }
    $.prompt.innerHTML = prompt; $.prompt.style.display = prompt ? 'block' : 'none';
    // death
    $.death.style.display = p.alive || ctx.game.over ? 'none' : 'flex';
    if (!p.alive) $.deathS.textContent = p.lives > 0 ? `Reinforcing in ${Math.max(0, Math.ceil(p.respawnTimer))}s — ${p.lives} left` : 'No reinforcements left';
    $.click.style.display = !ctx.input.locked && !ctx.uiOpen && !ctx.game.over ? 'flex' : 'none';
  }
  dispose() { this.offs.forEach((f) => f()); this.el.remove(); }
}
