import { page, BG, header, footer, icon, cur, fmt, pips, key, stratTile } from '../lib.mjs';
import { MAPS, STRATS } from '../data.mjs';
import { mapArt } from '../art.mjs';

const CSS = `
.lockup { position: absolute; left: 48px; top: 96px; width: 540px; }
.lockup .kick { display: flex; align-items: center; gap: 10px; margin-bottom: 14px; }
.lockup .kick .label { color: var(--holo-400); }
.lockup .kick i { width: 28px; height: 1px; background: var(--holo-400); }
.lockup h1 { margin: 0; font-family: var(--font-display); text-transform: uppercase; color: var(--holo-100); line-height: .92; }
.lockup .l1 { display: block; font-size: 30px; font-weight: 600; letter-spacing: .1em; text-shadow: var(--glow-text); }
.lockup .l2 { display: inline-block; position: relative; font-size: 92px; font-weight: 800; letter-spacing: .02em; color: var(--c-warning);
  text-shadow: -3px 0 0 rgba(69,227,242,.55), 0 0 24px rgba(255,176,58,.45); margin: 2px 0 0 -4px; }
.lockup .l2::after { content: "CLASSIFIED: OBVIOUSLY"; position: absolute; right: -6px; top: 10px; transform: translateX(100%) rotate(-6deg); font: 700 10px/1 var(--font-display); letter-spacing: .2em; color: var(--c-warning); padding: 4px 6px; box-shadow: inset 0 0 0 1px rgba(255,176,58,.7); text-shadow: none; }
.lockup .l3 { display: block; font-size: 40px; font-weight: 700; letter-spacing: .14em; text-shadow: var(--glow-text); }
.lockup .tagline { margin-top: 12px; font: 500 16px/1.4 var(--font-body); color: var(--c-text-2); max-width: 420px; }
.stats { position: absolute; left: 48px; top: 340px; display: grid; grid-template-columns: repeat(4, 112px); gap: 8px; }
.stat { padding: 8px 12px 8px; }
.stat .num { display: block; font-size: 20px; color: var(--c-text); margin-top: 4px; }
.lastrun { position: absolute; left: 48px; top: 410px; width: 472px; height: 0; }

.brief { position: absolute; left: 600px; top: 86px; width: 632px; height: 312px; padding: 16px 22px 18px; }
.brief .top { display: flex; align-items: flex-start; gap: 16px; }
.brief h2 { margin: 6px 0 0; font: 700 34px/1 var(--font-display); letter-spacing: .06em; text-transform: uppercase; color: var(--holo-100); text-shadow: var(--glow-text); }
.brief .desc { margin: 6px 0 0; font: 500 15px/1.35 var(--font-body); color: var(--c-text-2); max-width: 440px; }
.brief .facts { display: grid; grid-template-columns: repeat(4, 1fr); margin-top: 12px; border-top: 1px solid var(--line-faint); border-bottom: 1px solid var(--line-faint); }
.brief .fact { padding: 8px 0 9px 14px; border-left: 1px solid var(--line-faint); }
.brief .fact:first-child { border-left: 0; padding-left: 0; }
.brief .fact .v { margin-top: 6px; font: 700 20px/1 var(--font-display); color: var(--c-text); display: flex; align-items: center; gap: 8px; }
.brief .lo { display: flex; align-items: flex-end; gap: 18px; margin-top: 16px; }
.brief .lo .wpn { white-space: nowrap; }
.brief .lo .wpn b { display: block; font: 700 15px/1.1 var(--font-display); letter-spacing: .06em; text-transform: uppercase; color: var(--c-text); }
.brief .lo .wpn span { font: 500 13px/1.3 var(--font-body); color: var(--c-text-3); }
.brief .mini { display: flex; gap: 4px; }
.brief .mini .icon-tile { width: 30px; height: 30px; clip-path: polygon(5px 0,100% 0,100% calc(100% - 5px),calc(100% - 5px) 100%,0 100%,0 5px); }
.brief .mini .icon-tile svg { width: 18px; height: 18px; }
.brief .mini .empty { width: 30px; height: 30px; box-shadow: inset 0 0 0 1px var(--line-faint); background: rgba(4,14,24,.4); }
.deploy-row { display: flex; gap: 10px; align-items: flex-end; position: absolute; left: 22px; right: 22px; bottom: 18px; }
.intel { display: flex; flex-wrap: wrap; align-items: center; gap: 6px; margin-top: 12px; }
.intel .label { margin-right: 6px; }
.intel .tag .ic { width: 12px; height: 12px; }
.threat { display: flex; gap: 6px; align-items: center; }

.maps { position: absolute; left: 48px; right: 48px; top: 434px; display: grid; grid-template-columns: repeat(5, 1fr); gap: 14px; }
.mcard { --c: 12px; height: 216px; padding: 0; display: flex; flex-direction: column; }
.mcard .art { position: relative; height: 112px; overflow: hidden; }
.mcard .art svg { width: 100%; height: 100%; }
.mcard .art .idx { position: absolute; left: 12px; top: 10px; font: 700 10px/1 var(--font-display); letter-spacing: .2em; color: rgba(255,255,255,.75); text-shadow: 0 1px 2px #000; }
.mcard .art .mult { position: absolute; right: 10px; top: 8px; }
.mcard .bd { padding: 10px 14px 12px; display: flex; flex-direction: column; gap: 7px; flex: 1; }
.mcard h3 { margin: 0; font: 700 16px/1.1 var(--font-display); letter-spacing: .06em; text-transform: uppercase; color: var(--c-text); }
.mcard .meta { display: flex; align-items: center; gap: 8px; font: 600 11px/1 var(--font-display); letter-spacing: .1em; color: var(--c-text-3); text-transform: uppercase; }
.mcard .foot { margin-top: auto; display: flex; align-items: center; justify-content: space-between; }
.mcard.sel { box-shadow: 0 0 28px rgba(69,227,242,.35); }
.mcard.sel .art::after { content: ""; position: absolute; inset: 0; box-shadow: inset 0 -2px 0 var(--holo-400); }
.mcard.locked .art svg { filter: grayscale(.7) brightness(.8) contrast(1.1); }
.mcard.locked h3 { color: var(--c-text-2); }
.mcard .lockbadge { position: absolute; inset: 0; display: grid; place-items: center; }
.mcard .lockbadge span { width: 38px; height: 38px; display: grid; place-items: center; color: var(--c-silver); background: rgba(3,9,18,.75); box-shadow: inset 0 0 0 1px rgba(213,226,239,.4); transform: rotate(45deg); }
.mcard .lockbadge svg { width: 16px; height: 16px; transform: rotate(-45deg); }
.selflag { position: absolute; left: 50%; top: -1px; transform: translateX(-50%); padding: 3px 10px 4px; font: 700 10px/1 var(--font-display); letter-spacing: .2em; color: var(--c-text-on-holo); background: var(--holo-400); clip-path: polygon(0 0, 100% 0, calc(100% - 6px) 100%, 6px 100%); z-index: 2; }
.mapshead { position: absolute; left: 48px; right: 48px; top: 410px; }
`;

export default function () {
  const sel = 'frost_relay';
  const owned = ['rust_canyon', 'frost_relay'];
  const best = { rust_canyon: 'Cleared ×3', frost_relay: 'Best R25 · Cleared' };
  const silver = 2450;
  const loadout = ['sentry_mg', 'resupply', 'orbital_lance', 'repair_drone', 'mine_field', 'hardwall', 'ems_pulse'];
  const m = MAPS.find((x) => x.id === sel);
  const cards = MAPS.map((mp, i) => {
    const own = owned.includes(mp.id), isSel = mp.id === sel;
    const afford = silver >= mp.cost;
    return `<div class="panel mcard ${isSel ? 'sel panel--hot' : ''} ${own ? '' : 'locked'}">
            <div class="art">${mapArt(mp)}<span class="idx">${isSel ? '<span style="color:var(--holo-200)">◆ SELECTED</span>' : 'THEATRE 0' + (i + 1)}</span><span class="mult tag" style="--tag:var(--c-silver)">×${mp.mult.toFixed(2).replace(/0$/, '')}</span>${own ? '' : `<div class="lockbadge"><span>${icon('lock')}</span></div>`}</div>
      <div class="bd">
        <h3>${mp.name}</h3>
        <div class="meta">${pips(5, mp.diff, '', -1, mp.diff >= 4 ? 'var(--c-hostile)' : mp.diff >= 3 ? 'var(--c-warning)' : 'var(--holo-400)')}<span>${mp.rounds} rounds</span></div>
        <div class="foot">${own
          ? `<span class="tag ${isSel ? '' : 'tag--success'}">${icon('check')} ${best[mp.id]}</span>`
          : afford
            ? `<span class="btn btn--sm" style="--btn-line:rgba(213,226,239,.5);--btn-text:var(--c-silver)">${icon('lock')} Unlock</span>${cur('silver', fmt(mp.cost), 'cur--sm')}`
            : `<span class="label" style="display:flex;gap:6px;align-items:center">${icon('lock')} Locked</span>${cur('silver', fmt(mp.cost), 'cur--sm is-short')}`}</div>
      </div></div>`;
  }).join('');

  const body = `${header('deploy', { silver })}
  <section class="lockup">
    <div class="kick"><i></i><span class="label">Planetary defence command · Sector 7</span></div>
    <h1><span class="l1">Sir, we have an</span><span class="l2">Idiot</span><span class="l3">Problem</span></h1>
    <p class="tagline">Five chokepoints. One reactor core. Several thousand robots. And, regrettably, you.</p>
  </section>
  <section class="stats">
    ${[['Runs', '41'], ['Wins', '12'], ['Kills', '8,214'], ['Bosses', '19']].map(([l, v]) => `<div class="panel panel--sm stat"><span class="label">${l}</span><span class="num">${v}</span></div>`).join('')}
  </section>

  <section class="panel panel--lg ticks brief">
    <div class="top">
      <div style="flex:1">
        <div class="row" style="gap:10px"><span class="label label--holo">Operation brief · Theatre 02</span><span class="tag tag--success">Unlocked</span></div>
        <h2>${m.name}</h2>
        <p class="desc">${m.desc}</p>
      </div>
      <div class="col" style="align-items:flex-end;gap:6px;padding-top:2px">
        <span class="label">Last run</span>
        <span class="tag tag--success">Victory · R25/25</span>
        ${cur('silver', '+1,994', 'cur--sm')}
      </div>
    </div>
    <div class="facts">
      <div class="fact"><span class="label">Threat</span><div class="v">${pips(5, m.diff, 'pips--lg')}</div></div>
      <div class="fact"><span class="label">Rounds</span><div class="v">${m.rounds}<span class="label" style="letter-spacing:.1em">· boss every 5</span></div></div>
      <div class="fact"><span class="label">Silver rate</span><div class="v c-silver">×${m.mult}</div></div>
      <div class="fact"><span class="label">Personal best</span><div class="v">R25 <span class="label" style="letter-spacing:.1em">· 31:42</span></div></div>
    </div>
    <div class="intel"><span class="label">Expected hostiles</span>
      ${[['Scrapper', ''], ['Longshot', 'Sniper']].map(([n, r]) => `<span class="tag tag--danger" style="--tag:var(--c-hostile-2)">${icon('robot')}${n}</span>`).join('')}
      <span class="tag tag--muted">+7 types</span><span class="tag tag--danger" style="--tag:var(--c-boss)">${icon('skull')}Boss · Titan</span>
    </div>
    <div class="deploy-row">
      <div class="lo" style="margin:0">
        <div class="wpn"><span class="label">Loadout</span><b style="margin-top:5px">AR-7 Warden</b><span>P-9 Sidekick</span></div>
        <div class="col" style="gap:6px"><span class="label">Call-ins 7/8 · <span style="color:var(--holo-400)">Edit [Tab]</span></span><div class="mini">${loadout.map((id) => stratTile(id)).join('')}<span class="empty"></span></div></div>
      </div>
      <div class="grow"></div>
      <span class="btn btn--primary btn--lg" style="padding:0 24px 0 32px">Deploy ${icon('chevron-right', '', 'width:22px;height:22px')}</span>
    </div>
  </section>

  <div class="mapshead"><div class="sect"><span class="label">Select theatre</span><span class="label" style="color:var(--c-text-3);letter-spacing:.1em">2 / 5 unlocked</span></div></div>
  <section class="maps">${cards}</section>
  ${footer([['Enter', 'Deploy'], ['A+D', 'Theatre'], ['Tab', 'Loadout'], ['Esc', 'Quit']])}`;
  return { file: 'main-menu.html', html: page({ title: 'Main menu', body, css: CSS, bg: BG.menu }) };
}
