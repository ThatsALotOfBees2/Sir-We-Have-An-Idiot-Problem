// In-game HUD (DOM, "Tactical Glass"). Contract: ARCHITECTURE.md "UI".
// Styles: src/ui/styles/hud.css — no backdrop-filter in here (perf).
// Layout: corner anchors (.hz-*) scaled by --hs (= Settings HUD scale x viewport factor).
// Per-frame work only writes to the DOM when a value changed (_set diffing).
// Other HUD parts mount into slots of this element: Minimap (.mm-slot), the call-in
// strip + uplink (StratagemUI), the co-op squad list (net/SquadHUD.js).
import * as THREE from 'three';
import { ico, mountIcons } from './icons.js';
import { actionKey } from '../core/input.js';
import { BALANCE } from '../data/balance.js';

const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstChild; };
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const keyCap = (id, cls = '') => `<span class="key ${cls}">${esc(actionKey(id))}</span>`;
const pad2 = (n) => String(Math.max(0, n | 0)).padStart(2, '0');
const fmt = (n) => Math.round(n).toLocaleString('en-US');
const FEED_ICON = { info: 'info', good: 'check', warn: 'triangle-alert', error: 'x', boss: 'skull' };
const MODE = { auto: 'Auto', semi: 'Semi', burst: 'Burst', pump: 'Pump', charge: 'Charge', beam: 'Beam' };
const DDIR_SVG = '<svg viewBox="0 0 260 260"><defs><linearGradient id="hud-dg" gradientUnits="userSpaceOnUse" x1="130" y1="26" x2="130" y2="4"><stop offset="0" stop-color="#ff4b3f" stop-opacity="0"/><stop offset="1" stop-color="#ff4b3f" stop-opacity="1"/></linearGradient></defs>'
  + '<path d="M89.6 19.1 A118 118 0 0 1 170.4 19.1 L165.6 32.3 A104 104 0 0 0 94.4 32.3 Z" fill="url(#hud-dg)"/><path d="M124 9 L130 1 L136 9 Z" fill="#ff4b3f"/></svg>';
const _d = new THREE.Vector3(), _f = new THREE.Vector3();

export class HUD {
  constructor(ctx, root) {
    this.ctx = ctx;
    mountIcons(); // idempotent: the inline SVG sprite every ico() references
    const coop = !!ctx.net;
    this.el = h(`<div class="hud">
      <div class="vignette"></div>
      <div class="scope" style="display:none"></div>
      <div class="ddir">${DDIR_SVG.repeat(4)}</div>
      <div class="xh"><i class="t"></i><i class="b"></i><i class="l"></i><i class="r"></i><i class="d"></i><i class="o"></i></div>
      <div class="hm"><i></i><i></i><i></i><i></i></div>

      <div class="hz hz-tc">
        <div class="h-top hpanel">
          <div class="h-round">
            <div><div class="rl">ROUND</div><div class="rn"><b class="rnum">00</b><small class="rtot">/ 00</small></div></div>
            <div class="sep"></div>
            <div class="state"><span class="s1"></span><span class="s2"></span></div>
          </div>
          <div class="gates"></div>
        </div>
        <div class="boss" style="display:none">
          <div class="top"><span class="nm"></span><span class="label role"></span><span class="pc"></span></div>
          <div class="bar"><i class="ghost"></i><i class="fill"></i><span class="ticks"></span><span class="pips"></span></div>
          <div class="ph"></div>
          <div class="boss2" style="display:none"><span class="nm2"></span><div class="bar"><i class="fill2"></i></div><span class="pc2"></span></div>
        </div>
        <div class="alert pulse" style="display:none">${ico('triangle-alert')}<span class="at"></span></div>
        <!-- announcements flow under the round panel / boss bar / alert, so they never overlap at any HUD scale -->
        <div class="banner" style="opacity:0"><div class="t"></div><div class="s"></div><div class="rule"></div></div>
      </div>

      <div class="hz hz-tr">
        <div class="mm-slot"></div>
        <div class="eco hpanel">
          ${coop ? '<span class="lbl">Your wallet</span>' : ''}
          <div class="line"><span class="pop cpop"></span><span class="cur cur--cr credits">${ico('cr')}<span class="cv">0</span></span></div>
          <div class="line"><span class="pop xp xpop"></span><span class="cur cur--xp xp">${ico('xp')}<span class="xv">0</span><span class="xpl">XP</span></span></div>
        </div>
        <div class="feed"></div>
      </div>

      <div class="hz hz-bl">
        <div class="vitals">
          <div class="row1">
            <div class="ico">${ico('health')}</div>
            <span class="hpn num">100</span><span class="hpm">/ 100</span>
            <div class="reinf"><div class="label">Reinforcements</div><div class="p"></div></div>
          </div>
          <div class="hpbar"><div class="bar bar--seg"><i class="ghost"></i><i class="fill"></i></div></div>
          <div class="stam" style="opacity:0">${ico('sprint')}<div class="bar"><i></i></div><span class="label">Tac sprint</span></div>
        </div>
      </div>

      <div class="hz hz-bc cs-slot"></div>

      <div class="hz hz-br">
        <div class="wep">
          <div class="nm"><span class="label fm"></span><span class="wn"></span></div>
          <div class="ammo"><b class="am">0</b><small class="rs"></small></div>
          <div class="reload"></div>
          <div class="mag"></div>
          <div class="heat bar"><i></i></div>
          <div class="misc"><div class="slotsw"></div><div class="nades"></div></div>
        </div>
      </div>

      <div class="hz hz-pr"><div class="prompt hpanel" style="display:none"></div></div>
      <div class="hz hz-cap"><div class="caption" style="opacity:0"><b></b><span></span></div></div>

      <div class="death" style="display:none">
        <span class="stamp big">Casualty report</span>
        <div class="t">K.I.A.</div>
        <div class="s"></div>
        <div class="tm"><i></i></div>
        <div class="k"></div>
      </div>
      <div class="clicktoplay" style="display:none"><div class="hpanel">${ico('mouse')}Click to resume</div></div>
      <div class="fps" style="display:none"></div>
    </div>`);
    root.appendChild(this.el);
    const q = (s) => this.el.querySelector(s);
    this.$ = {
      xh: q('.xh'), hm: q('.hm'), ddir: [...q('.ddir').children], scope: q('.scope'), vignette: q('.vignette'),
      rnum: q('.rnum'), rtot: q('.rtot'), s1: q('.s1'), s2: q('.s2'), gates: q('.gates'),
      boss: q('.boss'), bossName: q('.boss .nm'), bossRole: q('.boss .role'), bossPc: q('.boss .pc'), bossFill: q('.boss .fill'), bossGhost: q('.boss .ghost'), bossPips: q('.boss .pips'), bossPh: q('.boss .ph'), boss2: q('.boss .boss2'), boss2Nm: q('.boss .nm2'), boss2Fill: q('.boss .fill2'), boss2Pc: q('.boss .pc2'),
      alert: q('.alert'), alertT: q('.alert .at'),
      cv: q('.cv'), xv: q('.xv'), cpop: q('.cpop'), xpop: q('.xpop'), feed: q('.feed'),
      vitals: q('.vitals'), hpn: q('.hpn'), hpm: q('.hpm'), reinf: q('.reinf .p'), hpFill: q('.hpbar .fill'), hpGhost: q('.hpbar .ghost'),
      stam: q('.stam'), stamFill: q('.stam .bar i'),
      wep: q('.wep'), fm: q('.wep .fm'), wn: q('.wep .wn'), am: q('.wep .am'), rs: q('.wep .rs'), reload: q('.wep .reload'), mag: q('.mag'),
      heat: q('.heat'), heatFill: q('.heat i'), slots: q('.slotsw'), nades: q('.nades'),
      prompt: q('.prompt'), banner: q('.banner'), bt: q('.banner .t'), bs: q('.banner .s'),
      caption: q('.caption'), capK: q('.caption b'), capT: q('.caption span'),
      death: q('.death'), deathT: q('.death .t'), deathS: q('.death .s'), deathTm: q('.death .tm i'), deathK: q('.death .k'),
      click: q('.clicktoplay'), fps: q('.fps'),
    };
    this.$.click.addEventListener('click', () => ctx.input.requestLock());
    this.gates = ctx.chokepoints.list.map((g, i, all) => {
      const core = i === all.length - 1;
      const el = h(`<div class="gate${core ? ' core' : ''}"><div class="gl"><span>${core ? 'CORE' : 'G' + (i + 1)}</span><span class="v"></span></div><div class="bar"><i></i></div></div>`);
      this.$.gates.appendChild(el);
      return { el, v: el.querySelector('.v'), fill: el.querySelector('.bar i') };
    });
    this.bannerT = 0; this.hitT = 0; this.capT = 0; this.alertT = 0; this.alertGate = -1;
    this.ghostHp = 1; this.ghostBoss = 1; this.fpsT = 0; this.keysT = 0;
    this.ddirT = [0, 0, 0, 0]; this.ddirI = 0;
    this.cAcc = 0; this.xAcc = 0; this.cAccT = 0; this.xAccT = 0;
    this.offs = [];
    const ev = ctx.events;
    this.offs.push(
      ev.on('notify', (n) => this.toast(n.text, n.kind, n.duration)),
      ev.on('announce', (a) => this.banner(a.title, a.subtitle, a.kind)),
      ev.on('hit:marker', (m) => { this.$.hm.className = 'hm on' + (m.kill ? ' kill' : m.headshot ? ' head' : ''); this.hitT = m.kill ? 0.25 : 0.12; }),
      ev.on('credits:changed', ({ delta }) => { if (delta > 0) this._pop('c', delta); }),
      ev.on('xp:changed', ({ delta }) => { if (delta > 0) this._pop('x', delta); }),
      ev.on('player:damaged', ({ from }) => this.damageDir(from)),
      ev.on('gate:damaged', ({ index }) => { this.alertT = 2.5; this.alertGate = index; if (!this._gateCapT || performance.now() - this._gateCapT > 9000) { this._gateCapT = performance.now(); this.caption(this._gateName(index) + ' under attack.', 'Alarm', true); } }),
      ev.on('gate:destroyed', ({ index }) => this.caption(index === ctx.chokepoints.list.length - 1 ? 'The core is gone.' : `${this._gateName(index)} has fallen. Fall back to the next chokepoint.`, 'Command')),
      ev.on('round:start', ({ round, isBoss }) => this.caption(isBoss ? `Round ${round}. Warning: boss inbound.` : `Round ${round}. Hostiles inbound.`, 'Command')),
      ev.on('intermission:start', () => this.caption('Intermission. Resupply at the supply panel, upgrade at a terminal.', 'Command')),
    );
  }
  _gateName(i) { return i === this.ctx.chokepoints.list.length - 1 ? 'Core' : `Gate ${i + 1}`; }

  // ------------------------------------------------------------ events
  toast(text, kind = 'info', duration = 3) {
    const t = h(`<div class="fe ${esc(kind || 'info')}">${ico(FEED_ICON[kind] || 'info')}<span></span></div>`);
    t.lastChild.textContent = text;
    this.$.feed.appendChild(t);
    while (this.$.feed.children.length > 5) this.$.feed.firstChild.remove();
    setTimeout(() => { t.classList.add('out'); setTimeout(() => t.remove(), 450); }, Math.max(1, duration || 3) * 1000);
  }
  banner(title, sub = '', kind = 'info') {
    this.$.bt.textContent = title || ''; this.$.bs.textContent = sub || '';
    this.$.banner.className = 'banner ' + (kind || '');
    this.$.banner.style.opacity = 1; this.$.banner._v_opacity = '1'; this.bannerT = 3;
  }
  /** Subtitle line for an audio cue (Settings > HUD subtitles). */
  caption(text, who = 'Command', alarm = false) {
    this.$.capK.textContent = who; this.$.capK.className = alarm ? 'alarm' : '';
    this.$.capT.textContent = text;
    this.$.caption.style.opacity = 1; this.$.caption._v_opacity = '1'; this.capT = 3.5;
  }
  _pop(kind, delta) {
    const c = kind === 'c', el = c ? this.$.cpop : this.$.xpop;
    if (c) { this.cAcc = this.cAccT > 0 ? this.cAcc + delta : delta; this.cAccT = 0.9; } else { this.xAcc = this.xAccT > 0 ? this.xAcc + delta : delta; this.xAccT = 0.9; }
    el.textContent = '+' + fmt(c ? this.cAcc : this.xAcc);
    el.classList.remove('go'); void el.offsetWidth; el.classList.add('go');
  }
  damageDir(from) {
    if (!from) return;
    const c = this.ctx.camera;
    _d.subVectors(from, c.position); c.getWorldDirection(_f);
    const ang = Math.atan2(_d.x, _d.z) - Math.atan2(_f.x, _f.z); // relative bearing (0 = ahead)
    const i = this.ddirI = (this.ddirI + 1) % 4;
    const el = this.$.ddir[i];
    el.style.transform = `rotate(${-ang}rad)`;
    el.classList.add('on'); this.ddirT[i] = 0.5;
  }

  /** Write to the DOM only when the value changed (avoids per-frame layout work). */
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

  update(dt) {
    const ctx = this.ctx, $ = this.$, p = ctx.player, w = ctx.weapons, wv = ctx.waves, S = this._set;
    const s = ctx.settings || {};
    // ---- crosshair + hit feedback
    const def = w.current.def;
    const gap = Math.round(4 + (def.spread * (1 - w.adsAmount) + p.moveSpeed01 * 0.02 + w.bloom) * 400);
    S($.xh, '--g', gap + 'px');
    S($.xh, 'opacity', w.scopeActive || !p.alive ? '0' : w.adsAmount > 0.8 ? '0.3' : '1');
    S($.scope, 'display', w.scopeActive ? 'block' : 'none');
    if (this.hitT > 0) { this.hitT -= dt; if (this.hitT <= 0) $.hm.classList.remove('on'); }
    for (let i = 0; i < 4; i++) if (this.ddirT[i] > 0) { this.ddirT[i] -= dt; if (this.ddirT[i] <= 0) $.ddir[i].classList.remove('on'); }

    // ---- top centre
    const st = wv.state, left = Math.max(0, Math.ceil(wv.timer));
    S($.rnum, 'text', pad2(wv.round || 0));
    S($.rtot, 'text', '/ ' + pad2(wv.totalRounds));
    const boss = ctx.enemies.bossAlive;
    const hostiles = wv.toSpawn + wv.aliveCount;
    if (st === 'combat') { S($.s1, 'text', wv.isBossRound ? 'Boss round' : 'Combat'); S($.s1, 'class', 's1 combat'); S($.s2, 'text', `${hostiles} hostile${hostiles === 1 ? '' : 's'} remaining`); }
    else if (st === 'pregame') { S($.s1, 'text', 'Prepare'); S($.s1, 'class', 's1 prep'); S($.s2, 'text', `Robots inbound · ${left}s`); }
    else if (st === 'between') { S($.s1, 'text', 'Round clear'); S($.s1, 'class', 's1 inter'); S($.s2, 'text', `Next round · ${left}s`); }
    else if (st === 'intermission') { S($.s1, 'text', 'Intermission'); S($.s1, 'class', 's1 inter'); S($.s2, 'text', `Resupply · ${left}s`); }
    else { S($.s1, 'text', 'Victory'); S($.s1, 'class', 's1 win'); S($.s2, 'text', 'Line held'); }
    const cps = ctx.chokepoints;
    for (let i = 0; i < this.gates.length; i++) {
      const g = cps.list[i], G = this.gates[i], k = g.destroyed ? 0 : g.hp / g.maxHp;
      S(G.el, 'class', 'gate' + (i === this.gates.length - 1 ? ' core' : '') + (g.destroyed ? ' dead' : k < 0.35 ? ' crit' : k < 0.7 ? ' hit' : '') + (!g.destroyed && i === cps.activeIndex ? ' active' : ''));
      S(G.v, 'text', g.destroyed ? 'LOST' : String(Math.round(k * 100)));
      S(G.fill, 'width', `${Math.round(k * 100)}%`);
    }
    S($.boss, 'display', boss ? 'block' : 'none');
    if (boss) {
      const k = Math.max(0, boss.hp / boss.maxHp);
      this.ghostBoss = Math.max(k, this.ghostBoss - dt * 0.15);
      S($.bossName, 'text', boss.def.name); S($.bossRole, 'text', boss.def.role && !/boss/i.test(boss.def.role) ? `Boss · ${boss.def.role}` : `Boss · round ${wv.round}`);
      S($.bossPc, 'text', `${Math.ceil(k * 100)}%`);
      S($.bossFill, 'width', `${Math.round(k * 400) / 4}%`); S($.bossGhost, 'width', `${Math.round(this.ghostBoss * 400) / 4}%`);
      // scripted bosses (data/bosses.js): phase pips at the thresholds, phase line, shield / exposed state
      const kit = boss.def.kit;
      if (this._pipFor !== boss) {
        this._pipFor = boss;
        $.bossPips.innerHTML = kit ? kit.phases.slice(1).map((p) => `<i style="left:${Math.round(p.at * 1000) / 10}%"></i>`).join('') : '';
      }
      if (kit && boss.bk) {
        const ph = boss.bk.phase, n = kit.phases.length;
        const st = boss.bk.shielded ? ' · SHIELDED — destroy the pylons' : boss.bk.weakOpen ? ' · WEAK POINT EXPOSED' : '';
        S($.bossPh, 'text', `Phase ${ph + 1}/${n} · ${kit.phases[ph].title}${st}`);
        S($.bossPh, 'class', `ph${boss.bk.shielded ? ' sh' : boss.bk.weakOpen ? ' open' : ''}`);
        S($.bossPh, 'display', 'block');
      } else S($.bossPh, 'display', 'none');
      const b2 = ctx.enemies.bosses?.[1];
      S($.boss2, 'display', b2 ? 'flex' : 'none');
      if (b2) { const k2 = Math.max(0, b2.hp / b2.maxHp); S($.boss2Nm, 'text', b2.def.name); S($.boss2Fill, 'width', `${Math.round(k2 * 400) / 4}%`); S($.boss2Pc, 'text', `${Math.ceil(k2 * 100)}%${b2.bk ? ` · P${b2.bk.phase + 1}` : ''}`); }
    } else this.ghostBoss = 1;
    if (this.alertT > 0) this.alertT -= dt;
    const showAlert = this.alertT > 0 && st === 'combat' && this.alertGate >= 0 && !cps.list[this.alertGate]?.destroyed;
    S($.alert, 'display', showAlert ? 'flex' : 'none');
    if (showAlert) S($.alertT, 'text', `${this._gateName(this.alertGate)} under attack`);

    // ---- economy (ctx.economy = this player's own wallet)
    S($.cv, 'text', fmt(ctx.economy.credits));
    S($.xv, 'text', fmt(ctx.economy.xp));
    if (this.cAccT > 0) this.cAccT -= dt;
    if (this.xAccT > 0) this.xAccT -= dt;

    // ---- vitals
    const hp01 = Math.max(0, p.health / p.maxHealth);
    this.ghostHp = hp01 >= this.ghostHp ? hp01 : Math.max(hp01, this.ghostHp - dt * 0.35);
    S($.hpn, 'text', String(Math.max(0, Math.ceil(p.health))));
    S($.hpm, 'text', '/ ' + Math.round(p.maxHealth) + (p.overshield > 0 ? ` · +${Math.ceil(p.overshield)} shield` : '') + (p.speedBoostT > 0 ? ' · stim' : '') + (p.armorBuffT > 0 ? ' · armor' : ''));
    S($.hpFill, 'width', `${Math.round(hp01 * 200) / 2}%`);
    S($.hpGhost, 'width', `${Math.round(this.ghostHp * 200) / 2}%`);
    S($.vitals, 'class', hp01 < 0.3 && p.alive ? 'vitals low' : 'vitals');
    const lives = Math.max(0, p.lives | 0);
    const lk = `${lives}`;
    if ($.reinf._k !== lk) {
      $.reinf._k = lk;
      const shown = Math.max(BALANCE.reinforcements, Math.min(lives, 6));
      let html = '';
      for (let i = 0; i < Math.min(shown, 6); i++) html += `<i${i < lives ? '' : ' class="off"'}></i>`;
      if (lives > 6) html += `<b>${lives}</b>`;
      $.reinf.innerHTML = html;
    }
    const sta = p.tacStamina ?? 1;
    S($.stam, 'opacity', p.alive && (p.tacSprinting || sta < 0.995) ? (p.tacSprinting ? '1' : '0.6') : '0');
    S($.stamFill, 'width', `${Math.round(sta * 100)}%`);
    S($.vignette, 'opacity', String(p.alive ? Math.round(Math.max(0, (0.35 - hp01) / 0.35) * 50) / 50 : 0));

    // ---- weapon
    const slot = w.current, wd = slot.def;
    S($.wn, 'text', wd.name);
    S($.fm, 'text', MODE[wd.fireMode] || '');
    const mag = wd.usesHeat ? 0 : w.magSize(slot);
    if (wd.usesHeat) {
      S($.am, 'text', slot.overheated ? 'HOT' : String(Math.round((1 - slot.heat) * 100)));
      S($.rs, 'text', slot.overheated ? 'venting' : '% heat');
      S($.heat, 'class', 'heat bar on' + (slot.overheated ? ' over' : ''));
      S($.heatFill, 'width', `${Math.round(slot.heat * 100)}%`);
      S($.wep, 'class', 'wep' + (slot.overheated ? ' empty' : ''));
    } else {
      S($.am, 'text', String(slot.ammo));
      S($.rs, 'text', '/ ' + slot.reserve);
      S($.heat, 'class', slot.charge > 0 ? 'heat bar on charge' : 'heat bar');
      if (slot.charge > 0) S($.heatFill, 'width', `${Math.round(slot.charge * 100)}%`);
      S($.wep, 'class', 'wep' + (slot.ammo <= 0 ? ' empty' : slot.ammo <= mag * 0.25 ? ' lowammo' : ''));
    }
    S($.reload, 'text', w.reloading ? 'Reloading' : !wd.usesHeat && slot.ammo <= 0 ? (slot.reserve > 0 ? `[${actionKey('reload')}] Reload` : 'No ammo') : '');
    // magazine pips (one per round; long belts/heat weapons skip them)
    const mk = mag > 0 && mag <= 60 ? slot.ammo * 1000 + mag : -1;
    if ($.mag._k !== mk) {
      $.mag._k = mk;
      if (mk < 0) $.mag.innerHTML = '';
      else {
        if ($.mag.childElementCount !== mag) { let html = ''; for (let i = 0; i < mag; i++) html += '<i></i>'; $.mag.innerHTML = html; }
        const kids = $.mag.children;
        for (let i = 0; i < mag; i++) { const e = i >= slot.ammo; if (kids[i]._e !== e) { kids[i]._e = e; kids[i].className = e ? 'e' : ''; } }
      }
    }
    // weapon slots + grenades (rebuilt only when they change)
    // key labels can change (Settings > Controls): re-read them twice a second, not every frame
    if ((this.keysT -= dt) <= 0) { this.keysT = 0.5; const kv = actionKey('slot1') + actionKey('slot2') + actionKey('slot3') + actionKey('grenade') + actionKey('reload'); if (kv !== this.kv) { this.kv = kv; this.kvN = (this.kvN || 0) + 1; } }
    const s2 = w.slots[2]?.def;
    if ($.slots._i !== w.index || $.slots._s2 !== s2 || $.slots._s0 !== w.slots[0]?.def || $.slots._kv !== this.kvN) {
      $.slots._i = w.index; $.slots._s2 = s2; $.slots._s0 = w.slots[0]?.def; $.slots._kv = this.kvN;
      $.slots.innerHTML = w.slots.map((x, i) => (x ? `<span class="${i === w.index ? 'on' : ''}">${esc(actionKey('slot' + (i + 1)))} ${esc(x.def.name.split(' ')[0])}</span>` : '')).join('');
    }
    const maxN = w.maxGrenades();
    const nk = w.grenades * 1000 + maxN * 10 + (this.kvN || 0) % 10;
    if ($.nades._k !== nk) {
      $.nades._k = nk;
      let html = `<span class="key">${esc(actionKey('grenade'))}</span>${ico('grenade')}`;
      for (let i = 0; i < Math.min(maxN, 8); i++) html += `<i class="pip${i < w.grenades ? '' : ' e'}"></i>`;
      $.nades.innerHTML = html;
    }

    // ---- banner / caption
    if (this.bannerT > 0) { this.bannerT -= dt; if (this.bannerT <= 0) S($.banner, 'opacity', '0'); }
    if (this.capT > 0) { this.capT -= dt; if (this.capT <= 0) S($.caption, 'opacity', '0'); }

    // ---- prompt (terminal / supply panel); beacon-in-hand prompt is StratagemUI's
    let pk = '';
    if (!ctx.uiOpen && p.alive && !ctx.stratagems.ready && !ctx.stratagems.menuOpen) {
      const term = ctx.chokepoints.nearestTerminal(p.position);
      if (term && term.distance < 3) pk = 'term';
      else if (st === 'intermission' || st === 'pregame') pk = 'supply';
    }
    const pkey = pk && pk + actionKey(pk === 'term' ? 'interact' : 'intermission') + actionKey('stratagem');
    if ($.prompt._k !== pkey) {
      $.prompt._k = pkey;
      if (pk === 'term') $.prompt.innerHTML = `${keyCap('interact', 'key--l key--signal')}<span class="t">Upgrade terminal</span><span class="s">Spend ${ctx.net ? 'your ' : ''}XP on run modifiers</span>`;
      else if (pk === 'supply') $.prompt.innerHTML = `${keyCap('intermission', 'key--l key--signal')}<span class="t">Supply panel</span><span class="s">Repairs, ammo, reinforcements</span><span class="sep"></span>${keyCap('stratagem', 'key--l')}<span class="s">Hold for call-ins</span>`;
      $.prompt.style.display = pk ? 'flex' : 'none';
    }

    // ---- death / spectate
    const dead = !p.alive && !ctx.game.over;
    const specOn = dead && !!p.spectating;
    if (this._spec !== specOn) { this._spec = specOn; this.el.classList.toggle('spectating', specOn); }
    S($.death, 'display', dead ? 'flex' : 'none');
    if (dead) {
      const spec = p.spectating;
      S($.death, 'class', 'death' + (spec ? ' spec' : '') + (p.lives > 0 || spec ? '' : ' out'));
      if (spec) {
        S($.deathT, 'text', 'Out of reinforcements');
        S($.deathS, 'text', `Spectating ${spec.name}`);
        S($.deathK, 'html', spec.count > 1 ? `<span class="key">${esc(actionKey('fire'))}</span> Next ally <span class="key">${esc(actionKey('aim'))}</span> Previous · ${spec.index + 1}/${spec.count}` : 'Squad fights on · a squad-mate can buy you back in');
      } else if (p.lives > 0 || Number.isFinite(p.respawnTimer)) {
        S($.deathT, 'text', 'K.I.A.');
        const t = Math.max(0, Math.ceil(p.respawnTimer));
        S($.deathS, 'text', `Reinforcing in ${t}s`);
        S($.deathTm, 'width', `${Math.round(Math.max(0, Math.min(1, 1 - p.respawnTimer / BALANCE.respawnTime)) * 100)}%`);
        S($.deathK, 'text', `${p.lives} reinforcement${p.lives === 1 ? '' : 's'} left · next drop at the active chokepoint`);
      } else {
        S($.deathT, 'text', 'K.I.A.');
        S($.deathS, 'text', 'No reinforcements left');
        S($.deathK, 'text', ctx.net ? 'Squad fights on' : '');
      }
    }
    S($.click, 'display', !ctx.input.locked && !ctx.uiOpen && !ctx.game.over ? 'flex' : 'none');
    // ---- fps
    const showFps = !!s.showFps;
    S($.fps, 'display', showFps ? 'block' : 'none');
    if (showFps && (this.fpsT -= dt) <= 0) { this.fpsT = 0.5; S($.fps, 'text', `${window.__FPS__ || 0} FPS · ${ctx.render?.stats?.().frameMs ?? '-'} ms`); }
  }
  dispose() { this.offs.forEach((f) => f()); this.el.remove(); }
}
