import { page, BG, icon, key, cur } from '../lib.mjs';

const CSS = `
.veil { position: absolute; inset: 0; background: linear-gradient(90deg, rgba(3,9,18,.88) 0, rgba(3,9,18,.7) 40%, rgba(3,9,18,.55)); }
.L { position: absolute; left: 64px; top: 64px; width: 360px; bottom: 48px; display: flex; flex-direction: column; }
.L .big { margin: 10px 0 0; font: 800 64px/.95 var(--font-display); letter-spacing: .08em; text-transform: uppercase; color: var(--holo-100); text-shadow: var(--glow-text); }
.runinfo { display: flex; gap: 18px; margin-top: 14px; }
.runinfo div .label { display: block; margin-bottom: 5px; }
.runinfo b { font: 700 17px/1 var(--font-display); color: var(--c-text); }
.menu { display: flex; flex-direction: column; gap: 6px; margin-top: 28px; }
.mi { --c: 10px; display: flex; align-items: center; gap: 14px; height: 52px; padding: 0 18px; font: 700 16px/1 var(--font-display); letter-spacing: .16em; text-transform: uppercase; color: var(--c-text-2);
  background: rgba(6,18,32,.55); box-shadow: inset 0 0 0 1px var(--line-faint); clip-path: polygon(var(--c) 0, 100% 0, 100% calc(100% - var(--c)), calc(100% - var(--c)) 100%, 0 100%, 0 var(--c)); }
.mi .ic { width: 20px; height: 20px; }
.mi .key { margin-left: auto; }
.mi.on { color: var(--c-text-on-holo); background: linear-gradient(180deg, #7ff3fd, #29cde0); box-shadow: 0 0 22px rgba(69,227,242,.4); }
.mi.on .key { background: rgba(2,22,28,.2); color: var(--c-text-on-holo); border-color: rgba(2,22,28,.4); box-shadow: none; }
.mi.sel { color: var(--holo-100); background: linear-gradient(90deg, rgba(31,196,216,.2), rgba(12,40,64,.6)); box-shadow: inset 0 0 0 1px var(--line-strong), inset 3px 0 0 var(--holo-400); }
.mi.danger { color: #ff9a9a; box-shadow: inset 0 0 0 1px rgba(255,75,75,.4); background: rgba(60,10,16,.45); }
.abandon-note { margin-top: 8px; font: 500 13px/1.4 var(--font-body); color: var(--c-text-3); }
.R { position: absolute; left: 470px; top: 64px; right: 64px; }
.qs { padding: 16px 20px; }
.qrow { display: grid; grid-template-columns: 170px 1fr 64px; gap: 14px; align-items: center; height: 34px; }
.qrow .k { font: 600 14px/1 var(--font-body); color: var(--c-text); }
.ctl { margin-top: 14px; padding: 16px 20px; }
.cgrid { display: grid; grid-template-columns: 1fr 1fr; gap: 0 28px; }
.cr { display: flex; align-items: center; justify-content: space-between; gap: 10px; height: 30px; border-bottom: 1px solid var(--line-faint); }
.cr span.a { font: 500 14px/1 var(--font-body); color: var(--c-text-2); white-space: nowrap; }
.cr .ks { display: flex; gap: 4px; align-items: center; font: 600 11px/1 var(--font-display); color: var(--c-text-3); }
.cr .ks .ic { width: 16px; height: 16px; color: var(--holo-200); }
.mods { margin-top: 14px; display: flex; flex-wrap: wrap; gap: 6px; align-items: center; }
`;

export default function () {
  const slider = (v, val) => `<div class="slider" style="--v:${v}"><div class="track"></div><span class="thumb"></span></div><span class="valbox">${val}</span>`;
  const controls = [
    ['Move', ['W', 'A', 'S', 'D']], ['Look', ['mouse']], ['Fire / throw beacon', ['mouseL']], ['Aim down sights', ['mouseR']],
    ['Sprint (hold)', ['Shift']], ['Tactical sprint', ['Shift', '×2']], ['Slide (while sprinting)', ['C']], ['Slide-jump', ['C', '+', 'Space']],
    ['Jump', ['Space']], ['Crouch', ['C']], ['Reload', ['R']], ['Inspect weapon', ['F']],
    ['Primary / secondary / support', ['1', '2', '3']], ['Grenade', ['G']], ['Call-in code', ['Q', '+', 'WASD']], ['Interact · terminal · sentry', ['E']],
    ['Supply panel', ['B']], ['Minimap zoom', ['M']],
  ];
  const ks = (arr) => arr.map((k) => k === 'mouse' ? icon('mouse') : k === 'mouseL' ? icon('mouseL') : k === 'mouseR' ? icon('mouseR') : ['+', '×2'].includes(k) ? `<span>${k}</span>` : key(k)).join('');
  const body = `<div class="veil"></div>
  <section class="L">
    <span class="tag tag--warning" style="align-self:flex-start">${icon('triangle-alert', '', 'width:11px;height:11px')} Co-op · the battle continues</span>
    <h1 class="big">Menu</h1><div class="label" style="margin-top:8px;color:var(--c-text-2);letter-spacing:.1em">Solo runs show PAUSED and freeze the game</div>
    <div class="runinfo">
      <div><span class="label">Theatre</span><b>Rust Canyon</b></div>
      <div><span class="label">Round</span><b>07 / 20</b></div>
      <div><span class="label">Time</span><b>12:48</b></div>
    </div>
    <nav class="menu">
      <div class="mi on">${icon('play')}Resume${key('Esc')}</div>
      <div class="mi sel">${icon('keyboard')}Controls</div>
      <div class="mi">${icon('settings')}Settings</div>
      <div class="mi">${icon('users')}Squad · K7Q4-XB</div>
    </nav>
    <div style="margin-top:auto">
      <div class="mi danger">${icon('log-out')}End run for squad</div>
      <p class="abandon-note">Everyone still earns Silver for rounds cleared — about ${cur('silver', '+148', 'cur--sm')} for you.</p>
    </div>
  </section>
  <section class="R">
    <div class="sect"><span class="label">Quick settings</span><span class="label" style="color:var(--c-text-2)">full options in Settings</span></div>
    <div class="panel panel--lg qs">
      <div class="qrow"><span class="k">Mouse sensitivity</span>${slider(0.375, '1.25')}</div>
      <div class="qrow"><span class="k">Field of view</span>${slider(0.7, '95°')}</div>
      <div class="qrow"><span class="k">Master volume</span>${slider(0.8, '80')}</div>
    </div>
    <div class="panel panel--lg ticks ctl">
      <div class="sect"><span class="label">Controls reference</span><span class="label" style="color:var(--c-text-2)">rebind in Settings › Controls</span></div>
      <div class="cgrid">${controls.map(([a, k]) => `<div class="cr"><span class="a">${a}</span><span class="ks">${ks(k)}</span></div>`).join('')}</div>
    </div>
    <div class="mods"><span class="label" style="margin-right:6px">Run modifiers</span>${[['Hollow Points ×3', 'common'], ['Headhunter', 'rare'], ['Tesla Coils', 'epic'], ['Servo Boots ×2', 'common']].map(([n, r]) => `<span class="tag tag--${r}">${n}</span>`).join('')}</div>
  </section>`;
  return { file: 'pause.html', html: page({ title: 'Pause', body, css: CSS, bg: BG.modal }) };
}
