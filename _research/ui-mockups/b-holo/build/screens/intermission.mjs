import { page, BG, icon, key, cur, bar } from '../lib.mjs';
import { MODAL_CSS } from './shop.mjs';

const CSS = MODAL_CSS + `
.im { left: 64px; top: 92px; width: 1152px; height: 536px; }
.cols { display: grid; grid-template-columns: minmax(0, 1fr) 290px; gap: 18px; margin-top: 18px; }
.gates5 { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 10px; }
.gc { --c: 10px; position: relative; height: 196px; padding: 12px 12px 12px; display: flex; flex-direction: column; gap: 8px; }
.gc .gh { display: flex; align-items: center; gap: 8px; }
.gc .gh .ic { width: 18px; height: 18px; color: var(--holo-300); }
.gc .gh b { white-space: nowrap; font: 700 15px/1 var(--font-display); letter-spacing: .1em; text-transform: uppercase; color: var(--c-text); }
.gc .pct { font: 700 30px/1 var(--font-display); color: var(--c-text); }
.gc .pct small { font-size: 14px; color: var(--c-text-3); margin-left: 2px; }
.gc .bar { height: 7px; }
.gc .acts { margin-top: auto; display: flex; flex-direction: column; gap: 5px; }
.gc .acts .btn { justify-content: space-between; }
.gc.dead { --panel-line: linear-gradient(135deg, rgba(255,75,95,.7), rgba(255,75,95,.2)); --panel-fill: repeating-linear-gradient(-45deg, rgba(255,75,95,.07) 0 8px, transparent 8px 16px), linear-gradient(180deg, rgba(40,8,14,.8), rgba(20,6,12,.8)); }
.gc.dead .gh .ic, .gc.dead .gh b { color: var(--c-hostile-2); }
.gc.core { --panel-line: linear-gradient(135deg, var(--holo-100), var(--line) 50%, var(--line-strong)); }
.sup3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px; margin-top: 12px; }
.sc { --c: 10px; display: grid; grid-template-columns: 48px 1fr; gap: 6px 12px; padding: 14px; align-items: center; }
.sc .icon-tile { width: 48px; height: 48px; grid-row: span 2; } .sc .icon-tile svg { width: 26px; height: 26px; }
.sc b { font: 700 15px/1 var(--font-display); letter-spacing: .08em; text-transform: uppercase; color: var(--c-text); }
.sc span.d { font: 500 13.5px/1.3 var(--font-body); color: var(--c-text-2); }
.sc .btn { grid-column: 1 / -1; margin-top: 6px; justify-content: space-between; }
.sq4 { padding: 16px; display: flex; flex-direction: column; gap: 6px; height: 100%; }
.pl { display: grid; grid-template-columns: 26px 1fr auto; align-items: center; gap: 10px; height: 44px; padding: 0 10px; background: rgba(4,14,24,.5); box-shadow: inset 2px 0 0 var(--steel-500); }
.pl .ix { width: 26px; height: 26px; display: grid; place-items: center; font: 700 12px/1 var(--font-display); color: var(--holo-100); box-shadow: inset 0 0 0 1px var(--line-strong); }
.pl b { font: 700 14px/1 var(--font-display); letter-spacing: .05em; color: var(--c-text); }
.pl small { display: block; margin-top: 3px; font: 500 12px/1 var(--font-body); color: var(--c-text-3); }
.pl.rdy { box-shadow: inset 2px 0 0 var(--c-success); background: linear-gradient(90deg, rgba(77,240,163,.12), rgba(4,14,24,.5)); }
.pl.me { box-shadow: inset 2px 0 0 var(--holo-300), inset 0 0 0 1px var(--line); }
.ring { position: relative; width: 74px; height: 74px; }
.ring svg { width: 100%; height: 100%; }
.ring b { position: absolute; inset: 0; display: grid; place-items: center; font: 700 26px/1 var(--font-display); color: var(--holo-100); text-shadow: var(--glow-text); }
`;

export default function () {
  const gates = [
    { n: 'Gate 1', v: 0, dead: true },
    { n: 'Gate 2', v: 0.48, c10: 40, full: 210 },
    { n: 'Gate 3', v: 0.86, c10: 40, full: 56 },
    { n: 'Gate 4', v: 1 },
    { n: 'Core', v: 1, core: true },
  ];
  const gc = gates.map((g) => {
    if (g.dead) return `<div class="panel gc dead"><div class="gh">${icon('gate')}<b>${g.n}</b></div><div class="pct" style="color:var(--c-hostile-2)">LOST</div>${bar(0, { seg: 10 })}<div class="acts"><span class="label" style="color:var(--c-hostile-2);line-height:1.4">Destroyed for good.<br>Fall back to Gate 2.</span></div></div>`;
    const col = g.v < 0.35 ? 'var(--c-danger)' : g.v < 0.7 ? 'var(--c-warning)' : g.core ? 'var(--holo-100)' : 'var(--holo-300)';
    const full = g.v >= 1;
    return `<div class="panel gc ${g.core ? 'core' : ''}"><div class="gh">${icon(g.core ? 'core' : 'gate')}<b>${g.n}</b></div>
      <div class="row" style="justify-content:space-between"><div class="pct">${Math.round(g.v * 100)}<small>%</small></div>${g.n === 'Gate 2' ? '<span class="tag tag--warning" style="height:18px">Front</span>' : ''}</div>${bar(g.v, { seg: 10, col })}
      <div class="acts">${full ? `<span class="label" style="color:var(--c-success);display:flex;gap:6px;align-items:center">${icon('check', '', 'width:12px;height:12px')} Intact</span><span class="btn btn--sm is-disabled btn--block">Full HP</span>`
        : `<span class="btn btn--sm btn--credits btn--block ${g.n === 'Gate 2' ? 'is-hover' : ''}">${icon('wrench', '', 'width:13px;height:13px')} +10%<span>${g.c10}¢</span></span><span class="btn btn--sm btn--credits btn--block">${icon('wrench', '', 'width:13px;height:13px')} Full<span>${g.full}¢</span></span>`}</div></div>`;
  }).join('');
  const sup = [
    ['ammo', 'supply', 'Ammo crate', 'Refill all reserve ammo.', 60, ''],
    ['grenade', 'offense', 'Grenade', '+1 frag · you have 3 / 4.', 40, ''],
    ['trooper', 'defense', 'Reinforcement', '+1 life · 3 left.', 600, ''],
  ].map(([ic, cat, n, d, c]) => `<div class="panel sc"><span class="icon-tile cat-${cat}">${icon(ic)}</span><b>${n}</b><span class="d">${d}</span><span class="btn btn--sm btn--credits">Buy<span>${c}¢</span></span></div>`).join('');
  const players = [
    ['1', 'Trooper-07', 'You · host', false, true],
    ['2', 'Bravo', 'Ready · 41 ms', true],
    ['3', 'Ghost-Lemon', 'Ready · 67 ms', true],
    ['4', 'xX_Sarge_Xx', 'Shopping · 88 ms', false],
  ];
  const ring = `<div class="ring"><svg viewBox="0 0 74 74"><circle cx="37" cy="37" r="32" fill="rgba(4,14,24,.6)" stroke="rgba(127,240,251,.15)" stroke-width="5"/><circle cx="37" cy="37" r="32" fill="none" stroke="#45e3f2" stroke-width="5" stroke-dasharray="${(18 / 30) * 201} 300" transform="rotate(-90 37 37)" style="filter:drop-shadow(0 0 5px #45e3f2)"/>${Array.from({ length: 30 }, (_, i) => `<line x1="37" y1="2" x2="37" y2="5" stroke="rgba(127,240,251,.35)" transform="rotate(${i * 12} 37 37)"/>`).join('')}</svg><b>18</b></div>`;

  const body = `
  <section class="panel panel--lg ticks modal im">
    <div class="mh">
      <span class="emb">${icon('pod')}</span>
      <div><span class="label label--holo">Intermission · round 10 cleared · next: round 11</span><h1 class="title" style="margin-top:6px">Supply panel</h1>
        <p class="sub">Credits are team-shared. Repairs land instantly. Nobody will thank you for buying the reinforcement.</p></div>
      <div class="bal" style="display:flex;gap:22px;align-items:center"><div><span class="label">Team credits</span>${cur('credits', '1,286', 'cur--lg')}</div>${ring}</div>
    </div>
    <div class="cols">
      <div>
        <div class="sect"><span class="label">Chokepoints</span><span class="label" style="color:var(--c-text-2)">Repair before the next push</span></div>
        <div class="gates5">${gc}</div>
        <div class="sect" style="margin-top:16px"><span class="label">Supplies</span></div>
        <div class="sup3" style="margin-top:0">${sup}</div>
      </div>
      <div>
        <div class="sect"><span class="label">Squad</span><span class="label" style="color:var(--c-success)">2 / 4 ready</span></div>
        <div class="panel sq4" style="height:auto">
          ${players.map(([i, n, s, r, me]) => `<div class="pl ${r ? 'rdy' : ''} ${me ? 'me' : ''}"><span class="ix">${i}</span><div><b>${n}</b><small>${s}</small></div>${r ? `<span class="tag tag--success">${icon('check', '', 'width:10px;height:10px')} Ready</span>` : `<span class="tag tag--muted">Not ready</span>`}</div>`).join('')}
          <div class="label" style="margin:8px 0 2px;line-height:1.5;color:var(--c-text-3)">Round starts when everyone is ready or the timer runs out.</div>
          <span class="btn btn--primary btn--lg btn--block" style="margin-top:6px">Ready up ${key('Enter', 'key--dark')}</span>
          <span class="btn btn--ghost btn--block">${key('B')} Close panel</span>
        </div>
      </div>
    </div>
  </section>`;
  return { file: 'intermission.html', html: page({ title: 'Intermission', body, css: CSS, bg: BG.modal }) };
}
