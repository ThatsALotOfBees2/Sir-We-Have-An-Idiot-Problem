// End-of-run results. Contract: ARCHITECTURE.md "UI".
// Victory and defeat have different layouts: victory = stats + payroll (silver breakdown);
// defeat = stats + after-action report (round timeline with the gates you lost, what
// breached the core, silver still paid). Co-op adds a per-player table and an MVP strip.
import { Modal, esc, fmt } from './Modal.js';
import { ENEMIES } from '../data/enemies.js';
import { WEAPONS } from '../data/weapons.js';
import { STRATAGEMS } from '../data/stratagems.js';
import { MAPS } from '../data/maps.js';
import { ico } from './icons.js';

const mmss = (s) => { s = Math.max(0, Math.floor(s || 0)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
const WHY_DEFEAT = {
  'The core has fallen': (s) => `<b>Core destroyed in round ${Math.max(1, s.roundsCleared + 1)}.</b> Silver is still paid for every round you cleared.`,
  'All reinforcements lost': (s) => `<b>Out of reinforcements in round ${Math.max(1, s.roundsCleared + 1)}.</b> Command has been informed. Command is not surprised.`,
  'Run abandoned': (s) => `<b>Run abandoned after ${s.roundsCleared} round${s.roundsCleared === 1 ? '' : 's'}.</b> A tactical withdrawal, as the paperwork will say.`,
};

export class ResultsUI extends Modal {
  constructor(ctx, root) {
    super(ctx, root, 'results', 'results-wrap');
    this.el.classList.remove('glass', 'glass--strong'); // full-screen layout with its own glass cards
    this.pausesGame = true; this.closeOnEscape = false;
    this._key = (e) => { if (this.isOpen && e.key === 'Enter' && !e.repeat) { e.preventDefault(); this._exit(); } };
  }
  open(summary) { this.summary = summary; super.open(); window.addEventListener('keydown', this._key); }
  close() { window.removeEventListener('keydown', this._key); super.close(); }
  dispose() { window.removeEventListener('keydown', this._key); super.dispose(); }
  _exit() { if (this._left) return; this._left = true; this.ctx.audio?.play('ui_click'); this.ctx.game.exitToMenu(); }

  render() {
    const s = this.summary; if (!s) return;
    this._left = false;
    const ctx = this.ctx, st = s.stats || {}, won = !!s.won;
    const acc = st.shotsFired ? Math.round((st.shotsHit / st.shotsFired) * 100) : 0;
    const map = MAPS[s.mapId] || ctx.mapDef || {};
    const who = s.coop ? `Co-op squad of ${(s.players || s.squad || []).length || 2}` : 'Solo';
    const name = (s.players || []).find((r) => r.self)?.name || ctx.profile?.netName || 'Trooper';
    const why = won ? `<b>Core held through round ${s.totalRounds}.</b> The robots have filed a formal complaint.`
      : (WHY_DEFEAT[s.reason]?.(s) || `<b>${esc(s.reason || 'Run over')}.</b> Silver is still paid for every round you cleared.`);
    const cell = (l, v, cls = '') => `<div><div class="label">${l}</div><div class="num v ${cls}">${v}</div></div>`;
    const stats = cell('Rounds', `${s.roundsCleared}<small> / ${s.totalRounds}</small>`) + cell('Kills', fmt(s.kills)) + cell('Bosses', fmt(s.bossesKilled)) + cell('Time', mmss(s.time))
      + cell('Headshots', fmt(st.headshots)) + cell('Accuracy', `${acc}<small>%</small>`) + cell('Call-ins', fmt(st.stratagemsCalled)) + cell(s.coop ? 'Your Credits' : 'Credits earned', fmt(st.creditsEarned), 't-credits');

    const left = `<div class="left">
        <div class="meta"><span class="badge ${won ? 'success' : 'danger'}">${won ? 'Operation complete' : 'Incident report'}</span><span class="label">${esc(s.mapName)} · ${who} · ${esc(name)}</span></div>
        <div class="big">${won ? 'Victory' : 'Defeat'}</div>
        <p class="why">${why}</p>
        <div class="sgrid">${stats}</div>
        ${s.coop && Array.isArray(s.players) && s.players.length ? this._squad(s) : this._killsByType(st, won)}
      </div>`;
    this.el.innerHTML = `<div class="res ${won ? 'win' : 'loss'}">${left}${won ? this._payroll(s, map) : this._aar(s, st, map)}
      <span class="stamp res-stamp ${won ? 't-success' : 't-danger'}">${won ? 'Commendation filed' : 'Blame: pending'}</span>
      <div class="acts"></div></div>`;
    const rb = this.btn('Return to base <span class="key">Enter</span>', 'primary xl', () => this._exit());
    rb.style.minWidth = '260px';
    this.el.querySelector('.acts').appendChild(rb);
    // silver counts up
    const amt = this.el.querySelector('.silver-amt');
    const t0 = performance.now();
    const anim = () => { const k = Math.min(1, (performance.now() - t0) / 1200), e = 1 - (1 - k) ** 3; if (amt) amt.textContent = fmt(s.silver * e); if (k < 1 && this.isOpen) requestAnimationFrame(anim); };
    if (document.documentElement.dataset.reduceMotion === '1') { if (amt) amt.textContent = fmt(s.silver); } else anim();
  }

  _killsByType(st, won) {
    const rows = Object.entries(st.killsByType || {}).sort((a, b) => b[1] - a[1]).slice(0, won ? 6 : 5);
    if (!rows.length) return '<div class="kbt"><span class="body-s" style="grid-column:1/-1">No robots were harmed in the making of this run.</span></div>';
    const max = rows[0][1];
    return `<div class="sect" style="margin-top:20px"><span class="label">Robots scrapped by type</span><span class="rule"></span></div><div class="kbt">${rows.map(([id, n]) => {
      const d = ENEMIES[id];
      return `<span>${esc(d?.name || id)}</span><div class="bar"><i style="width:${Math.max(1.5, (n / max) * 100)}%${d?.boss ? ';background:var(--hostile)' : ''}"></i></div><span class="n">${fmt(n)}</span>`;
    }).join('')}</div>`;
  }

  _squad(s) {
    const pl = [...s.players].sort((a, b) => b.kills - a.kills || b.headshots - a.headshots);
    const total = pl.reduce((a, r) => a + r.kills, 0) || 1;
    const mvp = pl[0];
    const rows = pl.map((r, i) => `<div class="tr${r.self ? ' me' : ''}"><span>${i === 0 ? ico('crown', 'i--s') + ' ' : ''}${esc(r.name)}${r.self ? ' <span class="label">you</span>' : ''}</span>
      <span>${fmt(r.kills)}</span><span>${fmt(r.headshots)}</span><span>${Math.round((r.kills / total) * 100)}%</span><span>${r.out ? '<span class="t-danger">out</span>' : r.lives}</span></div>`).join('');
    const quip = mvp.self ? 'That\'s you. Try to look humble.' : `${esc(mvp.name)} carried. Everyone else: noted.`;
    return `<div class="mvp">${ico('award')}<div><div class="label">Squad MVP · most kills</div><div class="nm">${esc(mvp.name)}</div></div>
        <div class="spacer"></div><div class="body-s" style="text-align:right">${fmt(mvp.kills)} kills · ${fmt(mvp.headshots)} headshots<br>${quip}</div></div>
      <div class="sq-table"><div class="tr th"><span class="label">Trooper</span><span class="label">Kills</span><span class="label">Headshots</span><span class="label">Share</span><span class="label">Lives left</span></div>${rows}</div>`;
  }

  /** Silver breakdown (mirrors BALANCE.silver) + new balance + what it now buys. */
  _silverLines(s, map) {
    const mult = map.silverMult || 1;
    const ln = (label, q, v, dim = false) => `<div class="ln"><span${dim ? ' class="muted"' : ''}>${label}</span><span class="f">${q}</span><span class="a">${v}</span></div>`;
    return ln('Rounds cleared', `${s.roundsCleared} × 14`, fmt(s.roundsCleared * 14))
      + ln('Robots scrapped', `${fmt(s.kills)} × 0.6`, fmt(s.kills * 0.6))
      + ln('Bosses', `${s.bossesKilled} × 120`, fmt(s.bossesKilled * 120))
      + (s.won ? ln('Victory bonus', '', '400') : ln('Victory bonus', 'not this time', '—', true))
      + ln('Theatre multiplier', esc(map.name || s.mapName), `×${(+mult).toFixed(2)}`);
  }
  _balance(s) {
    const p = this.ctx.profile, saved = !this.ctx.debug?.noSave;
    const after = saved ? p.silver : p.silver + s.silver, before = after - s.silver;
    const items = [
      ...Object.values(WEAPONS).filter((w) => w.purchasable !== false).map((x) => ['weapons', x, 'crosshair']),
      ...Object.values(STRATAGEMS).map((x) => ['stratagems', x, 'signal']),
      ...Object.values(MAPS).map((x) => ['maps', x, 'map-pin']),
    ].filter(([k, x]) => x.silverCost > 0 && !p.unlocked?.[k]?.includes(x.id) && x.silverCost <= after)
      .sort((a, b) => (b[1].silverCost > before) - (a[1].silverCost > before) || b[1].silverCost - a[1].silverCost).slice(0, 3);
    const aff = items.length ? `<div class="afford"><div class="label">Now affordable in the Armory</div>${items.map(([, x, ic]) => `<div class="it">${ico(ic, 'i--s')}<b>${esc(x.name)}</b><span class="cur cur--silver">${ico('silver')}${fmt(x.silverCost)}</span></div>`).join('')}</div>` : '';
    return `<div class="bal"><span>Balance${saved ? '' : ' · test run, not saved'}</span><b>${fmt(before)} ${ico('arrow-right', 'i--s')} ${fmt(after)}</b></div>${aff}`;
  }
  _payroll(s, map) {
    return `<aside class="silver-card glass glass--strong"><div class="row"><span class="label">Payroll · Silver</span><span class="spacer"></span><span class="label">Hazard pay</span></div>
      <div style="margin-top:8px">${this._silverLines(s, map)}</div>
      <div class="tot"><span class="label">Total earned</span><span class="num">${ico('silver')}<span class="silver-amt">0</span></span></div>
      ${this._balance(s)}</aside>`;
  }

  _aar(s, st, map) {
    const total = Math.max(1, s.totalRounds), reached = Math.min(total, s.roundsCleared + (s.reason === 'Run abandoned' ? 0 : 1));
    const log = Array.isArray(st.gateLog) ? st.gateLog : [];
    const nGates = this.ctx.chokepoints?.list?.length || 5;
    const lbl = (i) => (i >= nGates - 1 ? 'CORE' : `G${i + 1}`);
    const pos = (r) => `${Math.max(0, Math.min(100, (r / total) * 100))}%`;
    // one marker per round (several gates can fall in the same round)
    const byRound = new Map();
    for (const g of log.slice().sort((a, b) => a.index - b.index)) byRound.set(g.round, [...(byRound.get(g.round) || []), lbl(g.index)]);
    const marks = [...byRound].map(([r, ls]) => `<div class="mk" style="left:${pos(r)}"><span>${ls.join('+')} · R${r}</span><i></i></div>`).join('');
    const ticks = [0, Math.round(total / 2), total].map((r, i) => `<span class="ax" style="left:${pos(r)};${i === 2 ? 'transform:translateX(-100%)' : i === 1 ? 'transform:translateX(-50%)' : ''}">R${r}</span>`).join('');
    const gatesLost = log.filter((g) => g.index < nGates - 1).length;
    const first = log.slice().sort((a, b) => a.round - b.round)[0];
    const line = (l, v) => `<div><span>${l}</span><b>${v}</b></div>`;
    const lines = line('Furthest round reached', `${reached} / ${total}`)
      + line('Gates lost', `${gatesLost} / ${nGates - 1}${first ? ` · first in R${first.round}` : ''}`)
      + (s.reason === 'The core has fallen' ? line('Core breached by', esc(st.coreKiller || 'persons unknown')) : line('Cause', esc(s.reason || '—')))
      + line('Deaths', fmt(st.deaths))
      + line('Damage dealt', fmt(st.damageDealt))
      + line('Call-ins thrown', fmt(st.stratagemsCalled));
    const rec = gatesLost >= 2 && first && first.round <= total / 3
      ? 'Gates fell early. Spend intermission Credits on repairs before supplies, and fall back before the line collapses.'
      : (st.stratagemsCalled || 0) < Math.max(2, s.roundsCleared / 2)
        ? 'Call-ins were barely used. Hold the call-in key between waves: sentries do not get tired.'
        : 'The line held for a while. Upgrade at the terminals with XP and push one round further.';
    return `<aside class="aar glass glass--strong"><div class="row"><span class="label">After-action report</span><span class="spacer"></span><span class="label">${esc(map.name || s.mapName)}</span></div>
      <div><div class="label" style="margin-bottom:4px">Timeline · rounds</div>
        <div class="tl"><div class="track"></div><div class="done" style="width:${pos(s.roundsCleared)}"></div>${marks}
          <div class="mk you" style="left:${pos(reached)};top:30px"><i style="height:12px"></i></div>${ticks}</div></div>
      <div class="lines">${lines}</div>
      <p class="rec">${rec}</p>
      <div class="lsil"><div><div class="label">Silver still earned</div><div class="num">${ico('silver')}<span class="silver-amt">0</span></div></div>
        <div class="spacer"></div><div style="width:230px">${this._balance(s)}</div></div>
    </aside>`;
  }
}
