import { page, BG, header, footer, icon, cur, fmt, code, key, stratTile, bar } from '../lib.mjs';
import { STRATS, PRIMARIES } from '../data.mjs';
import { rifleArt } from '../art.mjs';

const CSS = `
.lt { position: absolute; left: 48px; top: 86px; right: 48px; display: flex; align-items: baseline; gap: 16px; }
.L { position: absolute; left: 48px; top: 132px; width: 560px; }
.R { position: absolute; left: 632px; top: 132px; width: 600px; }
.stabs { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; }
.stab { --c: 8px; display: flex; align-items: center; gap: 12px; height: 48px; padding: 0 14px; background: rgba(6,18,32,.55); box-shadow: inset 0 0 0 1px var(--line-faint);
  clip-path: polygon(var(--c) 0, 100% 0, 100% calc(100% - var(--c)), calc(100% - var(--c)) 100%, 0 100%, 0 var(--c)); }
.stab b { display: block; font: 700 14px/1 var(--font-display); letter-spacing: .08em; text-transform: uppercase; color: var(--c-text-2); }
.stab .label { display: block; margin-bottom: 4px; }
.stab.on { background: linear-gradient(90deg, rgba(31,196,216,.22), rgba(12,40,64,.7)); box-shadow: inset 0 0 0 1px var(--line-strong), inset 0 -2px 0 var(--holo-400); }
.stab.on b { color: var(--holo-100); }
.stab .k { margin-left: auto; }
.wd { margin-top: 8px; height: 214px; padding: 14px 18px; display: grid; grid-template-columns: 250px 1fr; gap: 18px; }
.wd .art { position: relative; display: flex; flex-direction: column; justify-content: center; }
.wd .art svg { width: 100%; filter: drop-shadow(0 0 8px rgba(69,227,242,.35)); }
.wd .art .plat { height: 18px; margin-top: 6px; background: radial-gradient(50% 100% at 50% 0, rgba(69,227,242,.35), transparent 70%); }
.wd h2 { margin: 4px 0 0; font: 700 26px/1 var(--font-display); letter-spacing: .06em; text-transform: uppercase; color: var(--holo-100); text-shadow: var(--glow-text); }
.wd .cls { display: flex; gap: 8px; align-items: center; margin-top: 8px; }
.wd .sr { display: grid; grid-template-columns: 78px 1fr 44px; align-items: center; gap: 10px; height: 22px; }
.wd .sr .num { font-size: 13px; text-align: right; color: var(--c-text); }
.wd .sr .bar { height: 5px; }
.wgrid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin-top: 10px; }
.wt { --c: 7px; position: relative; height: 60px; padding: 10px 12px; background: rgba(6,18,32,.62); box-shadow: inset 0 0 0 1px var(--line-faint);
  clip-path: polygon(var(--c) 0, 100% 0, 100% calc(100% - var(--c)), calc(100% - var(--c)) 100%, 0 100%, 0 var(--c)); display: flex; flex-direction: column; justify-content: space-between; }
.wt b { white-space: nowrap; font: 700 12.5px/1 var(--font-display); letter-spacing: .04em; text-transform: uppercase; color: var(--c-text); }
.wt .ft { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.wt .ft > .row { flex: none; }
.wt .ft .label { font-size: 10px; }
.wt.eq { background: linear-gradient(180deg, rgba(31,196,216,.22), rgba(12,40,64,.7)); box-shadow: inset 0 0 0 1px var(--holo-300), 0 0 16px rgba(69,227,242,.2); }
.wt.lock b { color: var(--c-text-2); }
.wt.lock { background: repeating-linear-gradient(-45deg, rgba(147,165,184,.05) 0 6px, transparent 6px 12px), rgba(6,14,24,.6); }
.wt .cur { font-size: 12px; } .wt .cur .ic { width: 11px; height: 11px; }
.slots8 { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px; }
.sl { --c: 8px; position: relative; height: 104px; padding: 9px 10px; display: flex; flex-direction: column; gap: 6px; background: linear-gradient(180deg, rgba(12,34,58,.82), rgba(6,18,32,.78));
  box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cat) 40%, transparent), inset 0 2px 0 var(--cat);
  clip-path: polygon(var(--c) 0, 100% 0, 100% calc(100% - var(--c)), calc(100% - var(--c)) 100%, 0 100%, 0 var(--c)); }
.sl .top { display: flex; align-items: center; gap: 8px; }
.sl .cr { display: flex; align-items: center; justify-content: space-between; }
.sl .icon-tile { width: 34px; height: 34px; } .sl .icon-tile svg { width: 20px; height: 20px; }
.sl .no {  font: 700 10px/1 var(--font-display); color: var(--c-text-3); letter-spacing: .1em; }
.sl b { font: 700 12px/1.1 var(--font-display); letter-spacing: .05em; text-transform: uppercase; color: var(--c-text); }
.sl .meta { display: flex; justify-content: space-between; align-items: center; margin-top: auto; font: 600 10px/1 var(--font-display); letter-spacing: .1em; color: var(--c-text-3); }
.sl .meta .cur { font-size: 12px; } .sl .meta .cur .ic { width: 11px; height: 11px; }
.sl.empty { --cat: var(--steel-500); background: rgba(4,12,22,.45); box-shadow: inset 0 0 0 1px rgba(127,240,251,.28); align-items: center; justify-content: center; color: var(--holo-300); }
.sl.empty { background-image: repeating-linear-gradient(-45deg, rgba(69,227,242,.06) 0 6px, transparent 6px 12px); }
.sl.empty .pl { width: 30px; height: 30px; display: grid; place-items: center; border: 1px dashed var(--holo-400); }
.sl.sel { box-shadow: inset 0 0 0 1px var(--holo-200), inset 0 2px 0 var(--cat), 0 0 18px rgba(69,227,242,.3); }
.filters { display: flex; align-items: center; gap: 6px; margin: 14px 0 8px; }
.fchip { white-space: nowrap; height: 26px; padding: 0 12px; display: inline-flex; align-items: center; gap: 6px; font: 600 11px/1 var(--font-display); letter-spacing: .14em; text-transform: uppercase; color: var(--c-text-3); box-shadow: inset 0 0 0 1px var(--line-faint); background: rgba(4,14,24,.5); }
.fchip.on { color: var(--holo-100); box-shadow: inset 0 0 0 1px var(--holo-300); background: rgba(31,196,216,.18); }
.fchip i { width: 7px; height: 7px; background: var(--cat); transform: rotate(45deg); }
.req { display: grid; grid-template-columns: 1fr 1fr; gap: 4px 6px; }
.rq { display: grid; grid-template-columns: 26px 1fr auto; align-items: center; gap: 10px; height: 31px; padding: 0 10px 0 6px; background: rgba(6,18,32,.6); box-shadow: inset 2px 0 0 var(--cat); }
.rq .icon-tile { width: 24px; height: 24px; clip-path: none; } .rq .icon-tile svg { width: 16px; height: 16px; }
.rq .n { font: 600 13px/1 var(--font-body); color: var(--c-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.rq .st { display: flex; align-items: center; gap: 8px; }
.rq.lock .n { color: var(--c-text-2); }
.rq.lock .icon-tile { filter: grayscale(1); opacity: .6; }
.rq.hov { background: linear-gradient(90deg, rgba(31,196,216,.2), rgba(6,18,32,.6)); box-shadow: inset 2px 0 0 var(--cat), inset 0 0 0 1px var(--holo-300); }
.rq .cur { font-size: 12px; } .rq .cur .ic { width: 11px; height: 11px; }
`;

export default function () {
  const silver = 2450;
  const ownedW = ['ar_warden', 'smg_hornet', 'dmr_longbow'];
  const eq = ['sentry_mg', 'resupply', 'orbital_lance', 'repair_drone', 'mine_field', 'hardwall', 'ems_pulse'];
  const ownedS = [...eq, 'sentry_mortar'];
  const allS = Object.keys(STRATS);

  const wtiles = PRIMARIES.map((w) => {
    const own = ownedW.includes(w.id), on = w.id === 'ar_warden';
    const badge = on ? icon('check', '', 'width:14px;height:14px;color:var(--holo-200)') : own ? icon('circle-check', '', 'width:13px;height:13px;color:var(--c-success)') : icon('lock', '', 'width:12px;height:12px;color:var(--c-text-3)');
    const right = own ? (on ? '<span class="label" style="color:var(--holo-200);font-size:10px">Equipped</span>' : '<span class="label" style="color:var(--c-success);font-size:10px">Owned</span>') : cur('silver', fmt(w.silver), silver < w.silver ? 'is-short' : '');
    return `<div class="wt ${on ? 'eq' : ''} ${own ? '' : 'lock'}"><div class="ft"><b>${w.name}</b>${badge}</div><div class="ft"><span class="label" style="font-size:10px;letter-spacing:.08em;white-space:nowrap">${w.cls}</span>${right}</div></div>`;
  }).join('');

  const statRow = (l, v, max, txt) => `<div class="sr"><span class="label">${l}</span>${bar(v / max, { seg: 10 })}<span class="num">${txt}</span></div>`;

  const slots = Array.from({ length: 8 }, (_, i) => {
    const id = eq[i];
    if (!id) return `<div class="sl empty sel"><span class="pl">${icon('x', '', 'width:14px;height:14px;transform:rotate(45deg)')}</span><span class="label" style="color:var(--holo-300)">Slot 8 · assign</span></div>`;
    const s = STRATS[id];
    return `<div class="sl cat-${s.cat}"><div class="top">${stratTile(id)}<b>${s.name}</b></div><div class="cr">${code(s.code, { size: 'sm' })}<span class="no">0${i + 1}</span></div><div class="meta">${cur('credits', s.cost, 'cur--sm')}<span>${s.cd}s</span></div></div>`;
  }).join('');

  const req = allS.map((id) => {
    const s = STRATS[id];
    const isEq = eq.includes(id), own = ownedS.includes(id);
    const st = isEq ? `<span class="tag" style="height:18px">${icon('check', '', 'width:10px;height:10px')} Slot ${eq.indexOf(id) + 1}</span>`
      : own ? `<span class="tag tag--success" style="height:18px">Owned</span>`
      : `${icon('lock', '', 'width:12px;height:12px;color:var(--c-text-3)')}${cur('silver', fmt(s.silver), silver < s.silver ? 'is-short' : '')}`;
    return `<div class="rq cat-${s.cat} ${own ? '' : 'lock'} ${id === 'sentry_mortar' ? 'hov' : ''}">${stratTile(id)}<span class="n">${s.name}</span><span class="st">${st}</span></div>`;
  }).join('');

  const body = `${header('loadout')}
  <div class="lt"><h1 class="title">Loadout</h1><span class="sub">Everything you own is free to equip. Locked gear unlocks permanently with Silver.</span></div>
  <section class="L">
    <div class="sect"><span class="label">Weapons</span></div>
    <div class="stabs">
      <div class="stab on">${icon('crosshair', '', 'width:20px;height:20px;color:var(--holo-300)')}<div><span class="label">Primary</span><b>AR-7 Warden</b></div><span class="k">${key('1')}</span></div>
      <div class="stab">${icon('crosshair', '', 'width:20px;height:20px;color:var(--c-text-3)')}<div><span class="label">Secondary</span><b>P-9 Sidekick</b></div><span class="k">${key('2')}</span></div>
    </div>
    <div class="panel panel--lg ticks wd">
      <div class="art">${rifleArt()}<div class="plat"></div></div>
      <div>
        <span class="label label--holo">Equipped · primary</span>
        <h2>AR-7 Warden</h2>
        <div class="cls"><span class="tag tag--muted">Assault rifle</span><span class="tag tag--muted">Auto</span><span class="tag" style="--tag:var(--c-common)">Ballistic</span></div>
        <div style="margin-top:12px">
          ${statRow('Damage', 24, 100, '24')}${statRow('Fire rate', 600, 1000, '600')}${statRow('Magazine', 32, 100, '32')}${statRow('Range', 140, 300, '140 m')}${statRow('Handling', 7, 10, 'A')}
        </div>
      </div>
    </div>
    <div class="wgrid">${wtiles}</div>
  </section>
  <section class="R">
    <div class="sect"><span class="label">Call-in loadout</span><span class="label" style="color:var(--c-text-2)">7 / 8 slots</span></div>
    <div class="slots8">${slots}</div>
    <div class="filters"><span class="label" style="margin-right:6px">Requisition</span><span class="fchip on">All 14</span><span class="fchip cat-offense"><i></i>Offense</span><span class="fchip cat-defense"><i></i>Defense</span><span class="fchip cat-supply"><i></i>Supply</span>
      <span class="grow"></span><span class="hint" style="font-size:11px;white-space:nowrap">${key('Enter')} Equip</span></div>
    <div class="req">${req}</div>
  </section>
  ${footer([['Enter', 'Equip / unlock'], ['1+2', 'Weapon slot'], ['Del', 'Clear slot'], ['Esc', 'Back']], `<span class="hint">Owned <b style="color:var(--c-text)">3/9</b> primaries · <b style="color:var(--c-text)">8/14</b> call-ins</span>`)}`;
  return { file: 'loadout.html', html: page({ title: 'Loadout', body, css: CSS, bg: BG.menu }) };
}
