import { page, BG, header, footer, icon, key, cur, fmt, pips, stratTile } from '../lib.mjs';
import { MAPS } from '../data.mjs';
import { mapArt } from '../art.mjs';

const CSS = `
.lt { position: absolute; left: 48px; top: 86px; right: 48px; display: flex; align-items: baseline; gap: 16px; }
.room { position: absolute; left: 48px; top: 136px; width: 360px; height: 266px; padding: 18px 20px; }
.code { display: flex; gap: 5px; margin-top: 10px; }
.code span { width: 40px; height: 54px; display: grid; place-items: center; font: 700 32px/1 var(--font-display); color: var(--holo-100); text-shadow: var(--glow-text);
  background: rgba(4,14,24,.7); box-shadow: inset 0 0 0 1px var(--line-strong), inset 0 -2px 0 var(--holo-400); }
.code i { width: 10px; align-self: center; height: 2px; background: var(--holo-500); }
.cs-in { display: flex; align-items: center; gap: 8px; height: 36px; padding: 0 12px; background: rgba(4,14,24,.7); box-shadow: inset 0 0 0 1px var(--line); font: 600 14px/1 var(--font-display); letter-spacing: .06em; color: var(--c-text); flex: 1; }
.cs-in .caret { width: 1.5px; height: 16px; background: var(--holo-300); }
.squad { position: absolute; left: 432px; top: 136px; right: 48px; display: grid; grid-template-columns: repeat(4, minmax(0,1fr)); gap: 10px; }
.op { --c: 12px; height: 266px; padding: 14px 14px; display: flex; flex-direction: column; gap: 8px; }
.op .top { display: flex; align-items: center; justify-content: space-between; }
.op .ix { font: 700 30px/1 var(--font-display); color: rgba(127,240,251,.25); }
.op .av { position: relative; width: 58px; height: 58px; margin: 2px 0; display: grid; place-items: center; color: var(--holo-300); }
.op .av > svg.hex { position: absolute; inset: 0; width: 100%; height: 100%; }
.op .av > svg.ic { width: 26px; height: 26px; position: relative; }
.op b { font: 700 16px/1.1 var(--font-display); letter-spacing: .05em; color: var(--c-text); }
.op .wp { font: 500 13px/1.3 var(--font-body); color: var(--c-text-2); }
.op .mini { display: grid; grid-template-columns: repeat(4, 26px); gap: 3px; }
.op .mini .icon-tile { width: 26px; height: 26px; clip-path: none; } .op .mini .icon-tile svg { width: 15px; height: 15px; }
.op .bt { margin-top: auto; display: flex; justify-content: space-between; align-items: center; }
.op.me { box-shadow: 0 0 22px rgba(69,227,242,.25); }
.op.rdy { --panel-line: linear-gradient(135deg, var(--c-success), rgba(77,240,163,.2) 50%, rgba(77,240,163,.5)); }
.op.open { --panel-fill: repeating-linear-gradient(-45deg, rgba(69,227,242,.04) 0 8px, transparent 8px 16px), rgba(4,12,22,.55); align-items: center; justify-content: center; text-align: center; }
.op.open .ring { width: 58px; height: 58px; border: 1px dashed var(--holo-500); display: grid; place-items: center; color: var(--holo-400); transform: rotate(45deg); }
.op.open .ring svg { transform: rotate(-45deg); width: 22px; height: 22px; }
.mapsel { position: absolute; left: 48px; right: 48px; top: 420px; }
.mrow { display: grid; grid-template-columns: repeat(5, minmax(0,1fr)); gap: 10px; }
.mc { --c: 10px; height: 118px; padding: 0; position: relative; }
.mc svg { position: absolute; inset: 0; width: 100%; height: 100%; }
.mc .ov { position: absolute; left: 12px; right: 12px; bottom: 10px; display: flex; justify-content: space-between; align-items: flex-end; }
.mc b { font: 700 14px/1.1 var(--font-display); letter-spacing: .06em; text-transform: uppercase; color: #fff; text-shadow: 0 1px 3px #000; }
.mc.sel { box-shadow: 0 0 24px rgba(69,227,242,.35); }
.mc.lock svg { filter: grayscale(.8) brightness(.6); }
.mc .lk { position: absolute; right: 10px; top: 10px; }
.dep { position: absolute; left: 48px; right: 48px; top: 590px; display: flex; align-items: center; gap: 14px; }
`;

export default function () {
  const ops = [
    { n: 'Trooper-07', role: 'host', me: true, w: 'AR-7 Warden · P-9 Sidekick', s: ['sentry_mg', 'resupply', 'orbital_lance', 'repair_drone', 'mine_field', 'hardwall', 'ems_pulse'], ping: 'Host' },
    { n: 'Bravo', role: 'ready', w: 'DMR-3 Longbow · R-44 Verdict', s: ['orbital_lance', 'eagle_carpet', 'resupply', 'mine_field'], ping: '41 ms' },
    { n: 'Ghost-Lemon', role: 'wait', w: 'LMG-90 Bulwark · P-9 Sidekick', s: ['sentry_mg', 'sentry_mortar', 'shield_dome', 'resupply', 'hardwall'], ping: '67 ms' },
  ];
  const opCards = ops.map((o, i) => `<div class="panel op ${o.me ? 'me panel--hot' : ''} ${o.role === 'ready' ? 'rdy' : ''}">
      <div class="top"><span class="ix">0${i + 1}</span>${o.role === 'host' ? `<span class="tag" style="--tag:var(--c-warning)">${icon('crown', '', 'width:10px;height:10px')} Host</span>` : o.role === 'ready' ? `<span class="tag tag--success">${icon('check', '', 'width:10px;height:10px')} Ready</span>` : '<span class="tag tag--muted">Not ready</span>'}</div>
      <span class="av"><svg class="hex" viewBox="0 0 58 58"><defs><radialGradient id="hx${i}"><stop offset="0" stop-color="#45e3f2" stop-opacity=".28"/><stop offset="1" stop-color="#45e3f2" stop-opacity="0"/></radialGradient></defs><path d="M29 2 52.4 15.5v27L29 56 5.6 42.5v-27Z" fill="url(#hx${i})" stroke="${o.role === 'ready' ? 'rgba(77,240,163,.7)' : 'rgba(127,240,251,.6)'}"/></svg>${icon('trooper')}</span>
      <div><b>${o.n}</b>${o.me ? ' <span class="label" style="color:var(--holo-400)">· you</span>' : ''}</div>
      <div class="wp">${o.w}</div>
      <div class="mini">${o.s.map((id) => stratTile(id)).join('')}</div>
      <div class="bt"><span class="label">${o.s.length} call-ins</span><span class="label" style="color:${o.ping === 'Host' ? 'var(--c-text-2)' : 'var(--c-success)'}">${icon('wifi', '', 'width:11px;height:11px;display:inline;vertical-align:-1px')} ${o.ping}</span></div>
    </div>`).join('') + `<div class="panel op open"><span class="ring">${icon('user-plus')}</span><b style="margin-top:14px">Open slot</b><span class="wp" style="max-width:150px">Share the room code. Or don't. More credits for you.</span></div>`;
  const owned = ['rust_canyon', 'frost_relay'];
  const maps = MAPS.map((m) => {
    const own = owned.includes(m.id), sel = m.id === 'frost_relay';
    return `<div class="panel mc ${sel ? 'sel panel--hot' : ''} ${own ? '' : 'lock'}">${mapArt(m)}${own ? '' : `<span class="lk tag tag--muted">${icon('lock', '', 'width:10px;height:10px')} Host locked</span>`}
      <div class="ov"><div><b>${m.name}</b><div style="margin-top:5px">${pips(5, m.diff)}</div></div><span class="label" style="color:#fff;text-shadow:0 1px 2px #000">${m.rounds} R</span></div>${sel ? '<span class="lk tag" style="background:rgba(3,9,18,.75)">◆ Selected</span>' : ''}</div>`;
  }).join('');
  const body = `${header('coop')}
  <div class="lt"><h1 class="title">Co-op lobby</h1><span class="sub">Credits, XP and upgrades are team-shared. Loadouts and Silver stay yours.</span></div>
  <section class="panel panel--lg ticks room">
    <span class="label label--holo">Room code</span>
    <div class="code"><span>K</span><span>7</span><span>Q</span><span>4</span><i></i><span>X</span><span>B</span></div>
    <div class="row" style="margin-top:12px"><span class="btn btn--sm btn--primary">${icon('copy', '', 'width:14px;height:14px')} Copy code</span><span class="btn btn--sm">${icon('link-2', '', 'width:14px;height:14px')} Invite link</span></div>
    <div class="label" style="margin-top:10px;letter-spacing:.1em">${icon('wifi', '', 'width:11px;height:11px;display:inline;vertical-align:-1px')} Online · peer-to-peer (WebRTC)</div>
    <div class="label" style="margin-top:16px">Callsign</div>
    <div class="row" style="margin-top:6px;gap:8px"><span class="cs-in">Trooper-07<span class="caret"></span></span><span class="btn btn--sm">${icon('pencil', '', 'width:13px;height:13px')} Rename</span></div>
  </section>
  <section class="squad">${opCards}</section>
  <section class="mapsel"><div class="sect"><span class="label">Battlefield · host picks</span><span class="label" style="color:var(--c-text-2)">Only maps the host has unlocked</span></div><div class="mrow">${maps}</div></section>
  <div class="dep">
    <span class="btn btn--danger">${icon('log-out', '', 'width:16px;height:16px')} Leave squad</span>
    <span class="grow"></span>
    <span class="label" style="color:var(--c-warning)">${icon('triangle-alert', '', 'width:12px;height:12px;display:inline;vertical-align:-2px')} 1 trooper not ready</span>
    <span class="btn btn--primary btn--lg">Deploy squad <span class="tag" style="--tag:#02161c;color:#02161c;height:20px">3/4</span></span>
  </div>
  ${footer([['Enter', 'Deploy squad'], ['C', 'Copy code'], ['Tab', 'Loadout'], ['Esc', 'Leave']])}`;
  return { file: 'lobby.html', html: page({ title: 'Co-op lobby', body, css: CSS, bg: BG.menu }) };
}
