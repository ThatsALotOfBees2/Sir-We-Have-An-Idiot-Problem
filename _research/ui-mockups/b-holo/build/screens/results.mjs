import { page, BG, icon, key, cur, bar } from '../lib.mjs';

const CSS = `
.veil { position: absolute; inset: 0; background: linear-gradient(180deg, rgba(3,9,18,.55), rgba(3,9,18,.82)); }
.hero { position: absolute; left: 64px; top: 46px; right: 64px; display: flex; align-items: flex-end; gap: 24px; }
.hero .big { font: 800 96px/.9 var(--font-display); letter-spacing: .08em; color: #c8fbff; text-shadow: 0 0 30px rgba(69,227,242,.65), 0 0 2px #fff; margin: 0; }
.hero .meta { padding-bottom: 8px; }
.hero .meta .q { margin-top: 8px; font: 500 17px/1.3 var(--font-body); color: var(--c-text-2); }
.hero .stripe { position: absolute; left: 0; right: 0; bottom: -16px; height: 1px; background: linear-gradient(90deg, var(--holo-400), rgba(69,227,242,.2) 60%, transparent); box-shadow: 0 0 10px var(--holo-400); }
.L { position: absolute; left: 64px; top: 196px; width: 640px; }
.R { position: absolute; left: 728px; top: 196px; width: 488px; }
.sg { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; }
.sg .panel { padding: 12px 14px; }
.sg .v { display: block; margin-top: 6px; font: 700 26px/1 var(--font-display); color: var(--c-text); }
.sg .v small { font-size: 14px; color: var(--c-text-3); }
.kills { margin-top: 18px; padding: 14px 18px; }
.kr { display: grid; grid-template-columns: 22px 110px 1fr 44px; align-items: center; gap: 10px; height: 26px; }
.kr .ic { width: 16px; height: 16px; color: var(--c-hostile-2); }
.kr .n { font: 600 14px/1 var(--font-body); color: var(--c-text); }
.kr .num { text-align: right; font-size: 14px; }
.kr .bar { height: 6px; }
.sv { padding: 18px 22px; }
.sv .tot { display: flex; align-items: center; gap: 14px; margin-top: 8px; }
.sv .tot .cur { font-size: 54px; gap: 12px; color: #eef5fb; text-shadow: 0 0 18px rgba(213,226,239,.45); } .sv .tot .cur .ic { width: 36px; height: 36px; color: var(--c-silver); }
.br { display: grid; grid-template-columns: 1fr auto 80px; align-items: center; height: 30px; border-bottom: 1px solid var(--line-faint); }
.br .label { color: var(--c-text-2); letter-spacing: .12em; }
.br .f { font: 500 13px/1 var(--font-body); color: var(--c-text-3); }
.br .num { text-align: right; font-size: 15px; color: var(--c-text); }
.br.sub .num { color: var(--c-text-2); }
.br.mult .num { color: var(--holo-200); }
.br.fin { border-bottom: 0; height: 36px; } .br.fin .label { color: var(--c-silver); } .br.fin .num { color: #fff; font-size: 18px; }
.afford { margin-top: 12px; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
.actions { position: absolute; right: 64px; bottom: 36px; display: flex; gap: 12px; }
.bal { position: absolute; left: 64px; bottom: 44px; display: flex; align-items: center; gap: 12px; }
`;

export default function () {
  const stats = [['Rounds', '25<small> / 25</small>'], ['Kills', '612'], ['Bosses', '3'], ['Time', '31:42'], ['Headshots', '148'], ['Accuracy', '41<small>%</small>'], ['Call-ins', '37'], ['Credits earned', '18,420']];
  const kills = [['Scrapper', 214], ['Skitter', 120], ['Ranger', 98], ['Wasp Drone', 77], ['Bulwark', 41], ['Longshot', 30]];
  const br = [
    ['Rounds cleared', '25 × 14', '350', ''],
    ['Kills', '612 × 0.6', '367', ''],
    ['Bosses destroyed', '3 × 120', '360', ''],
    ['Victory bonus', '', '400', ''],
    ['Subtotal', '', '1,477', 'sub'],
    ['Frostline Relay rate', '', '× 1.35', 'mult'],
    ['Silver earned', '', '1,994', 'fin'],
  ];
  const body = `<div class="veil"></div>
  <header class="hero">
    <h1 class="big">VICTORY</h1>
    <div class="meta"><span class="label label--holo">Operation complete · Frostline Relay · squad of 3</span><div class="q">The core held. Nobody is more surprised than Command.</div></div>
    <span class="stripe"></span>
  </header>
  <section class="L">
    <div class="sect"><span class="label">After-action report</span></div>
    <div class="sg">${stats.map(([l, v]) => `<div class="panel panel--sm"><span class="label">${l}</span><span class="v">${v}</span></div>`).join('')}</div>
    <div class="panel ticks kills">
      <div class="sect" style="margin-bottom:6px"><span class="label">Robots scrapped · top 6</span></div>
      ${kills.map(([n, k]) => `<div class="kr">${icon('robot')}<span class="n">${n}</span>${bar(k / 214, { col: 'var(--c-hostile-2)', seg: 20 })}<span class="num">${k}</span></div>`).join('')}
    </div>
  </section>
  <section class="R">
    <div class="sect"><span class="label">Silver payout</span><span class="label" style="color:var(--c-text-2)">yours to keep, win or lose</span></div>
    <div class="panel panel--lg panel--hot ticks sv" style="--panel-line:linear-gradient(135deg,#eef5fb,rgba(213,226,239,.35) 40%,rgba(213,226,239,.6));box-shadow:0 0 0 1px rgba(213,226,239,.35),0 0 30px rgba(213,226,239,.18)">
      <div class="tot">${cur('silver', '+1,994')}<span class="tag tag--success" style="margin-left:auto">New best · R25</span></div>
      <div style="margin-top:12px">${br.map(([l, f, v, c]) => `<div class="br ${c}"><span class="label">${l}</span><span class="f">${f}</span><span class="num">${v}</span></div>`).join('')}</div>
      <div class="afford"><span class="label" style="margin-right:4px">Now affordable</span><span class="tag" style="--tag:var(--c-silver)">${icon('lock', '', 'width:10px;height:10px')} Ironworks Foundry · 3,000</span><span class="tag" style="--tag:var(--c-silver)">${icon('lock', '', 'width:10px;height:10px')} RG-1 Lance · 3,500</span></div>
    </div>
  </section>
  <div class="bal"><span class="label">Balance</span>${cur('silver', '2,450', 'cur--sm')}${icon('chevron-right', '', 'width:14px;height:14px;color:var(--c-text-3)')}${cur('silver', '4,444')}</div>
  <div class="actions"><span class="btn btn--lg">${icon('refresh-cw', '', 'width:18px;height:18px')} Deploy again</span><span class="btn btn--primary btn--lg">Return to base ${key('Enter', 'key--dark')}</span></div>`;
  return { file: 'results.html', html: page({ title: 'Results', body, css: CSS, bg: BG.modal }) };
}
