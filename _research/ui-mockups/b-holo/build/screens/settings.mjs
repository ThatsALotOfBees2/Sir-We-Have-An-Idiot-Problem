import { page, BG, header, icon, key, pips } from '../lib.mjs';

const CSS = `
.st-title { position: absolute; left: 48px; top: 88px; display: flex; align-items: baseline; gap: 16px; }
.rail { position: absolute; left: 48px; top: 136px; width: 208px; display: flex; flex-direction: column; gap: 6px; }
.rtab { --c: 8px; position: relative; display: flex; align-items: center; gap: 12px; height: 54px; padding: 0 14px; color: var(--c-text-3);
  clip-path: polygon(var(--c) 0, 100% 0, 100% calc(100% - var(--c)), calc(100% - var(--c)) 100%, 0 100%, 0 var(--c)); background: rgba(6,18,32,.5); box-shadow: inset 0 0 0 1px var(--line-faint); }
.rtab .ic { width: 20px; height: 20px; }
.rtab b { display: block; font: 700 14px/1 var(--font-display); letter-spacing: .14em; text-transform: uppercase; color: var(--c-text-2); }
.rtab small { display: block; margin-top: 4px; font: 500 12px/1 var(--font-body); color: var(--c-text-3); }
.rtab .dot { margin-left: auto; width: 6px; height: 6px; background: var(--c-warning); border-radius: 50%; box-shadow: 0 0 6px var(--c-warning); }
body[data-tab=graphics] .rtab[data-t=graphics], body[data-tab=gameplay] .rtab[data-t=gameplay], body[data-tab=audio] .rtab[data-t=audio], body[data-tab=controls] .rtab[data-t=controls], body[data-tab=hud] .rtab[data-t=hud] {
  color: var(--holo-300); background: linear-gradient(90deg, rgba(31,196,216,.22), rgba(12,40,64,.7)); box-shadow: inset 0 0 0 1px var(--line-strong), inset 3px 0 0 var(--holo-400); }
body[data-tab=graphics] .rtab[data-t=graphics] b, body[data-tab=gameplay] .rtab[data-t=gameplay] b, body[data-tab=audio] .rtab[data-t=audio] b, body[data-tab=controls] .rtab[data-t=controls] b, body[data-tab=hud] .rtab[data-t=hud] b { color: var(--holo-100); text-shadow: var(--glow-text-sm); }
.rail .acct { margin-top: 18px; padding-top: 14px; border-top: 1px solid var(--line-faint); display: flex; flex-direction: column; gap: 8px; }
.pane { display: none; }
body[data-tab=graphics] .pane[data-t=graphics], body[data-tab=gameplay] .pane[data-t=gameplay], body[data-tab=audio] .pane[data-t=audio], body[data-tab=controls] .pane[data-t=controls], body[data-tab=hud] .pane[data-t=hud] { display: block; }
.opts { position: absolute; left: 276px; top: 136px; width: 620px; height: 512px; padding: 12px 20px; }
.opts.wide { width: 956px; }
.grp { display: flex; align-items: center; gap: 10px; height: 22px; margin-top: 6px; }
.grp:first-child { margin-top: 0; }
.grp .label { color: var(--holo-400); }
.grp::after { content: ""; flex: 1; height: 1px; background: linear-gradient(90deg, var(--line), transparent); }
.opt { position: relative; display: grid; grid-template-columns: 210px 1fr; align-items: center; height: 29px; padding: 0 10px 0 14px; margin: 0 -10px; }
.opt .k { font: 600 14px/1 var(--font-body); color: var(--c-text); white-space: nowrap; }
.opt .k em { font-style: normal; font-size: 12px; color: var(--c-text-3); margin-left: 6px; }
.opt .ctl { display: flex; align-items: center; gap: 12px; justify-content: flex-end; }
.opt .ctl .slider { flex: 1; max-width: 250px; }
.opt.chg::before { content: ""; position: absolute; left: 3px; top: 50%; width: 5px; height: 5px; margin-top: -2.5px; background: var(--c-warning); transform: rotate(45deg); box-shadow: 0 0 6px var(--c-warning); }
.opt.focus { background: linear-gradient(90deg, rgba(31,196,216,.16), rgba(31,196,216,.03)); box-shadow: inset 2px 0 0 var(--holo-400); }
.opt.focus .k { color: var(--holo-100); }
.opt .note { font: 500 12px/1 var(--font-body); color: var(--c-text-3); }
.info { position: absolute; left: 916px; top: 136px; width: 316px; height: 512px; padding: 18px 20px; }
.info h3 { margin: 8px 0 0; font: 700 20px/1.1 var(--font-display); letter-spacing: .06em; text-transform: uppercase; color: var(--holo-100); }
.info p { margin: 10px 0 0; font: 500 14px/1.45 var(--font-body); color: var(--c-text-2); }
.info .kv { display: flex; justify-content: space-between; align-items: center; height: 30px; border-bottom: 1px solid var(--line-faint); }
.info .kv .label { color: var(--c-text-2); }
.cost { display: flex; gap: 3px; } .cost i { width: 16px; height: 6px; background: rgba(147,165,184,.2); transform: skewX(-20deg); } .cost i.on { background: var(--c-warning); box-shadow: 0 0 6px var(--c-warning); }
.stfoot { position: absolute; left: 48px; right: 48px; top: 664px; display: flex; align-items: center; gap: 12px; }
.stfoot .unsaved { display: flex; align-items: center; gap: 8px; font: 600 12px/1 var(--font-display); letter-spacing: .14em; text-transform: uppercase; color: var(--c-warning); }
.stfoot .unsaved i { width: 6px; height: 6px; background: var(--c-warning); transform: rotate(45deg); }
/* preset row */
.preset { display: flex; align-items: center; gap: 14px; padding-bottom: 8px; margin-bottom: 2px; border-bottom: 1px solid var(--line-faint); }
.preset .seg > span { padding: 0 12px; height: 28px; }
.preset .seg > span.custom { color: var(--c-warning); box-shadow: inset 0 0 0 1px rgba(255,176,58,.5); }
/* fps sim chart */
.aocmp { position: relative; height: 96px; margin-top: 14px; overflow: hidden; box-shadow: inset 0 0 0 1px var(--line); }
.aocmp img { position: absolute; width: 900px; left: -250px; top: -250px; filter: brightness(1.15) contrast(.9); }
.aocmp .on { position: absolute; inset: 0 0 0 50%; overflow: hidden; }
.aocmp .on img { left: -388px; filter: contrast(1.25) brightness(.95) saturate(1.1); }
.aocmp i { position: absolute; left: 50%; top: 0; bottom: 0; width: 2px; background: var(--holo-300); box-shadow: 0 0 8px var(--holo-400); }
.aocmp span { position: absolute; top: 6px; padding: 2px 6px; font: 700 10px/1 var(--font-display); letter-spacing: .14em; color: var(--holo-100); background: rgba(3,9,18,.75); }
.aocmp .l { left: 6px; } .aocmp .r { right: 6px; }
.fpsbox { margin-top: 12px; padding: 12px; background: rgba(4,14,24,.55); box-shadow: inset 0 0 0 1px var(--line-faint); }
.fpsbox svg { width: 100%; height: 64px; }
/* controls */
.bind-cols { display: grid; grid-template-columns: 1fr 1fr; gap: 0 24px; }
.bhead { display: grid; grid-template-columns: 1fr 92px 92px; gap: 8px; padding: 0 10px 6px 14px; }
.bind { position: relative; display: grid; grid-template-columns: 1fr 76px 76px; gap: 6px; align-items: center; height: 29px; padding: 0 10px 0 14px; margin: 0 -10px; }
.bind .a { font: 600 13.5px/1 var(--font-body); color: var(--c-text); white-space: nowrap; }
.kb { height: 24px; display: flex; align-items: center; justify-content: center; gap: 4px; font: 700 12px/1 var(--font-display); letter-spacing: .06em; color: var(--holo-100); background: rgba(4,14,24,.7); box-shadow: inset 0 0 0 1px var(--line); text-transform: uppercase; }
.kb.empty { color: var(--steel-500); box-shadow: inset 0 0 0 1px var(--line-faint); }
.kb .ic { width: 14px; height: 14px; }
.bind.conf { background: linear-gradient(90deg, rgba(255,75,75,.16), transparent); box-shadow: inset 2px 0 0 var(--c-danger); }
.bind.conf .kb.hit { color: #ffd0d0; background: rgba(90,14,20,.7); box-shadow: inset 0 0 0 1px var(--c-danger), 0 0 10px rgba(255,75,75,.4); }
.bind.conf .a::after { content: "!"; display: inline-grid; place-items: center; width: 14px; height: 14px; margin-left: 8px; font: 800 10px/1 var(--font-display); color: #fff; background: var(--c-danger); vertical-align: 1px; }
.bind.listen { background: linear-gradient(90deg, rgba(31,196,216,.18), transparent); box-shadow: inset 2px 0 0 var(--holo-400); }
.bind.listen .kb.cap { color: var(--c-text-on-holo); background: var(--holo-300); box-shadow: 0 0 14px var(--holo-400); font-size: 10px; letter-spacing: .12em; }
/* hud tab */
.xprev { position: relative; height: 170px; margin-top: 12px; overflow: hidden; box-shadow: inset 0 0 0 1px var(--line); }
.xprev img { position: absolute; width: 1280px; left: -500px; top: -285px; filter: brightness(1.12); }
.xprev .x { position: absolute; left: 50%; top: 50%; width: 0; height: 0; }
.xprev .x i { position: absolute; background: #b6ff5a; box-shadow: 0 0 0 1px rgba(0,0,0,.65); }
.chips { display: flex; gap: 6px; }
.chip { width: 34px; height: 28px; display: grid; place-items: center; color: var(--c-text-2); background: rgba(4,14,24,.7); box-shadow: inset 0 0 0 1px var(--line-faint); }
.chip.on { color: var(--holo-100); box-shadow: inset 0 0 0 1px var(--holo-300), 0 0 10px rgba(69,227,242,.35); background: rgba(31,196,216,.18); }
.chip svg { width: 18px; height: 18px; }
.sw { width: 22px; height: 22px; box-shadow: inset 0 0 0 1px rgba(255,255,255,.25); }
.sw.on { box-shadow: 0 0 0 2px var(--navy-900), 0 0 0 3px var(--holo-200); }
.cbprev { display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; margin-top: 10px; }
.cbprev div { display: flex; align-items: center; gap: 8px; padding: 7px 9px; background: rgba(4,14,24,.55); font: 600 11px/1 var(--font-display); letter-spacing: .12em; text-transform: uppercase; color: var(--c-text-2); }
.cbprev i { width: 14px; height: 14px; }
.meter { display: flex; align-items: flex-end; gap: 3px; height: 40px; }
.meter i { flex: 1; background: var(--holo-400); opacity: .8; }
`;

const slider = (v, val, def = null) => `<div class="slider" style="--v:${v};${def != null ? `--d:${def}` : ''}"><div class="track">${def != null ? '<span class="def"></span>' : ''}</div><span class="thumb"></span></div><span class="valbox">${val}</span>`;
const toggle = (on) => `<span class="toggle-lbl ${on ? 'on' : ''}">${on ? 'ON' : 'OFF'}</span><span class="toggle ${on ? 'on' : ''}"></span>`;
const seg = (opts, i) => `<span class="seg">${opts.map((o, j) => `<span class="${j === i ? 'on' : ''}">${o}</span>`).join('')}</span>`;
const step = (val, n = 0, i = 0) => `<span class="stepper"><b>${icon('chevron-left')}</b><span style="display:flex;align-items:center;justify-content:center;gap:8px">${val}${n ? pips(n, i + 1, 'mini') : ''}</span><b>${icon('chevron-right')}</b></span>`;
const opt = (k, ctl, cls = '') => `<div class="opt ${cls}"><span class="k">${k}</span><span class="ctl">${ctl}</span></div>`;
const grp = (l) => `<div class="grp"><span class="label">${l}</span></div>`;
const kbd = (k, cls = '') => `<span class="kb ${cls}">${k}</span>`;

export default function () {
  const tabs = [['graphics', 'monitor', 'Graphics', 'Quality & performance', true], ['gameplay', 'crosshair', 'Gameplay', 'Aim, movement, feedback', true], ['audio', 'volume-2', 'Audio', 'Volumes & behaviour', false], ['controls', 'keyboard', 'Controls', 'Key bindings', true], ['hud', 'layout-dashboard', 'HUD', 'Layout, crosshair, colour', false]];
  const rail = `<nav class="rail">${tabs.map(([t, ic, l, s, dirty]) => `<div class="rtab" data-t="${t}">${icon(ic)}<div><b>${l}</b><small>${s}</small></div>${dirty ? '<span class="dot"></span>' : ''}</div>`).join('')}
    <div class="acct"><span class="label">Profile</span><span class="btn btn--sm btn--ghost" style="justify-content:flex-start">${icon('refresh-cw', '', 'width:14px;height:14px')} Reset all settings</span><span class="btn btn--sm btn--danger" style="justify-content:flex-start">${icon('triangle-alert', '', 'width:14px;height:14px')} Reset progress…</span></div></nav>`;

  const graphics = `<section class="pane" data-t="graphics">
    <div class="panel panel--lg opts">
      <div class="preset"><span class="label" style="color:var(--holo-300)">Preset</span>${`<span class="seg">${['Low', 'Medium', 'High', 'Ultra', 'Auto'].map((o) => `<span>${o}</span>`).join('')}<span class="custom">Custom</span></span>`}<span class="grow"></span><span class="note" style="font:500 12px var(--font-body);color:var(--c-text-3);white-space:nowrap">Auto → High</span></div>
      ${grp('Display & performance')}
      ${opt('Resolution scale', slider(0.7, '85%', 1), 'chg')}
      ${opt('Frame rate limit', `<span class="note">V-sync is set by your browser / OS</span>${step('144 FPS')}`)}
      ${opt('Show FPS counter', toggle(true))}
      ${grp('Lighting & effects')}
      ${opt('Shadows', step('High', 4, 2))}
      ${opt('Ambient occlusion', toggle(true), 'focus')}
      ${opt('Bloom', toggle(true))}
      ${opt('Motion effects <em>blur, chromatic</em>', toggle(false), 'chg')}
      ${opt('Film grain', slider(0.2, '20%', 0.3))}
      ${grp('Detail')}
      ${opt('Texture quality', step('High', 3, 2))}
      ${opt('Anti-aliasing', seg(['Off', 'FXAA', 'SMAA', 'TAA'], 2))}
      ${opt('Vegetation density', slider(0.7, '70%', 0.7))}
      ${opt('Particle density', slider(0.8, '80%', 0.8))}
    </div>
    <aside class="panel panel--lg ticks info">
      <span class="label label--holo">Ambient occlusion</span>
      <h3>Contact shadows</h3>
      <p>Darkens creases where geometry meets — robot joints, gate seams, rubble. Big depth boost, moderate GPU cost.</p>
      <div style="margin-top:14px">
        <div class="kv"><span class="label">Performance cost</span><span class="cost"><i class="on"></i><i class="on"></i><i class="on"></i><i></i><i></i></span></div>
        <div class="kv"><span class="label">Applies</span><span class="label" style="color:var(--c-text)">Instantly</span></div>
        <div class="kv"><span class="label">Default (High)</span><span class="label" style="color:var(--c-text)">On</span></div>
      </div>
      <div class="aocmp"><img src="img/scene_clean.png" alt=""><div class="on"><img src="img/scene_clean.png" alt=""></div><span class="l">Off</span><span class="r">On</span><i></i></div>
      <div class="fpsbox">
        <div class="row" style="justify-content:space-between"><span class="label">Live frame time</span><span class="num" style="font-size:14px;color:var(--c-success)">7.9 ms · 126 FPS</span></div>
        <svg viewBox="0 0 270 64" preserveAspectRatio="none"><path d="M0 20 H270" stroke="rgba(255,176,58,.5)" stroke-dasharray="3 3"/><text x="268" y="16" text-anchor="end" font-family="Oxanium" font-size="8" fill="#ffb03a">144 cap</text>
          <path d="M0 40 L10 38 20 41 30 36 40 39 50 37 60 42 70 38 80 35 90 39 100 37 110 40 120 30 130 38 140 36 150 39 160 37 170 41 180 38 190 36 200 39 210 38 220 40 230 37 240 39 250 36 260 38 270 37" fill="none" stroke="#4df0a3" stroke-width="1.5"/></svg>
      </div>
    </aside></section>`;

  const gameplay = `<section class="pane" data-t="gameplay">
    <div class="panel panel--lg opts">
      ${grp('Camera & aim')}
      ${opt('Field of view <em>horizontal</em>', slider((95 - 60) / 50, '95°', (80 - 60) / 50), 'focus chg')}
      ${opt('Mouse sensitivity', slider((1.25 - 0.2) / 2.8, '1.25', (1 - 0.2) / 2.8))}
      ${opt('ADS sensitivity multiplier', slider(0.8 / 1.5, '0.80×', 1 / 1.5))}
      ${opt('Invert Y axis', toggle(false))}
      ${grp('Movement & input')}
      ${opt('Aim down sights', seg(['Hold', 'Toggle'], 0))}
      ${opt('Crouch', seg(['Hold', 'Toggle'], 1), 'chg')}
      ${opt('Sprint', seg(['Hold', 'Toggle'], 0))}
      ${opt('Auto tactical sprint <em>double-tap not needed</em>', toggle(false))}
      ${grp('Combat feedback')}
      ${opt('Damage numbers', seg(['Off', 'Per hit', 'Stacked'], 2))}
      ${opt('Hit markers', seg(['Off', 'Visual', 'Visual + sound'], 2))}
      ${opt('Camera shake intensity', slider(0.7, '70%', 1))}
      ${opt('Head bob', slider(0.5, '50%', 1))}
    </div>
    <aside class="panel panel--lg ticks info">
      <span class="label label--holo">Field of view</span>
      <h3>95° horizontal</h3>
      <p>Wider shows more of the lane and your flanks; narrower makes distant robots bigger. Over 100° may feel fish-eyed on small screens.</p>
      <svg viewBox="0 0 276 150" style="width:100%;height:150px;margin-top:12px">
        <defs><radialGradient id="fov" cx=".5" cy="1" r="1"><stop offset="0" stop-color="#45e3f2" stop-opacity=".35"/><stop offset="1" stop-color="#45e3f2" stop-opacity="0"/></radialGradient></defs>
        <path d="M138 140 L${138 - 130 * Math.tan(47.5 * Math.PI / 180) * 0.8} 10 A 140 140 0 0 1 ${138 + 130 * Math.tan(47.5 * Math.PI / 180) * 0.8} 10 Z" fill="url(#fov)" stroke="#45e3f2" stroke-width="1.2"/>
        <path d="M138 140 L${138 - 130 * Math.tan(40 * Math.PI / 180) * 0.8} 10 M138 140 L${138 + 130 * Math.tan(40 * Math.PI / 180) * 0.8} 10" stroke="#93a5b8" stroke-dasharray="3 3"/>
        <circle cx="138" cy="140" r="4" fill="#e6f6fb"/>
        <text x="138" y="62" text-anchor="middle" font-family="Oxanium" font-weight="700" font-size="22" fill="#dcfdff">95°</text>
        <text x="138" y="122" text-anchor="middle" font-family="Oxanium" font-size="9" letter-spacing="1.5" fill="#93a5b8">- - - DEFAULT 80°</text></svg>
      <div class="kv"><span class="label">Range</span><span class="label" style="color:var(--c-text)">60° – 110°</span></div>
      <div class="kv"><span class="label">ADS zoom</span><span class="label" style="color:var(--c-text)">Scales with FOV</span></div>
    </aside></section>`;

  const audio = `<section class="pane" data-t="audio">
    <div class="panel panel--lg opts">
      ${grp('Volume')}
      ${opt('Master', slider(0.8, '80'), '')}
      ${opt('Music', slider(0.45, '45'), 'focus')}
      ${opt('Sound effects', slider(0.9, '90'))}
      ${opt('Interface', slider(0.6, '60'))}
      ${opt('Voice & announcer', slider(0.75, '75'))}
      ${grp('Behaviour')}
      ${opt('Mute when window unfocused', toggle(true))}
      ${opt('Announcer subtitles', toggle(true))}
      ${opt('Low-health heartbeat', toggle(true))}
      ${opt('Dynamic range', seg(['Full', 'Night', 'Compressed'], 0))}
      ${grp('Output')}
      ${opt('Device', `<span class="select">System default ${icon('chev')}</span>`)}
      ${opt('Test sound', `<span class="btn btn--sm">${icon('play', '', 'width:12px;height:12px')} Play announcer line</span>`)}
    </div>
    <aside class="panel panel--lg ticks info">
      <span class="label label--holo">Music</span>
      <h3>Dynamic score</h3>
      <p>The soundtrack escalates with the wave and drops to a low drone in intermissions. Boss themes are mixed 3 dB hotter. Sorry in advance.</p>
      <div style="margin-top:16px" class="label">Live mix</div>
      <div class="meter" style="margin-top:8px">${[0.5, 0.7, 0.4, 0.9, 0.6, 0.8, 0.3, 0.55, 0.75, 0.45, 0.65, 0.35, 0.85, 0.5, 0.6, 0.4].map((h) => `<i style="height:${h * 100}%"></i>`).join('')}</div>
      <div class="kv" style="margin-top:10px"><span class="label">Peak</span><span class="label" style="color:var(--c-success)">-6.2 dB</span></div>
    </aside></section>`;

  const col1 = [['Movement'], ['Move forward', 'W', '↑'], ['Move back', 'S', '↓'], ['Strafe left', 'A', '←'], ['Strafe right', 'D', '→'], ['Jump', 'Space', ''], ['Crouch / slide', 'C', 'Ctrl'], ['Sprint', 'Shift', ''], ['Tactical sprint', 'Shift ×2', ''], ['Call-ins & world'], ['Call-in menu (hold)', 'Q', ''], ['Interact / upgrade', 'E', ''], ['Supply panel', 'B', '', 'listen'], ['Recall sentry', 'X', '']];
  const col2 = [['Combat'], ['Fire', icon('mouseL') + 'LMB', ''], ['Aim down sights', icon('mouseR') + 'RMB', ''], ['Reload', 'R', ''], ['Grenade', 'F', 'G', 'conf'], ['Inspect weapon', 'F', '', 'conf'], ['Primary weapon', '1', 'Wh ↑'], ['Secondary weapon', '2', 'Wh ↓'], ['Support weapon', '3', ''], ['Interface'], ['Minimap zoom', 'M', ''], ['Scoreboard / squad', 'Tab', ''], ['Pause', 'Esc', '']];
  const bcol = (rows) => rows.map((r) => r.length === 1 ? grp(r[0]) : `<div class="bind ${r[3] || ''}"><span class="a">${r[0]}</span>${r[3] === 'listen' ? kbd('Press key', 'cap') : kbd(r[1], r[3] === 'conf' && r[1] === 'F' ? 'hit' : '')}${r[2] ? kbd(r[2], r[3] === 'conf' && r[2] === 'F' ? 'hit' : '') : kbd('—', 'empty')}</div>`).join('');
  const controls = `<section class="pane" data-t="controls">
    <div class="panel panel--lg opts" style="width:664px">
      <div class="row" style="margin-bottom:8px"><span class="seg"><span class="on">Keyboard & mouse</span><span>Gamepad</span></span><span class="grow"></span><span class="label">Click a key to rebind · right-click to clear</span></div>
      <div class="bind-cols" style="grid-template-columns:1fr">${''}</div>
      <div class="bind-cols"><div>${bcol(col1)}</div><div>${bcol(col2)}</div></div>
    </div>
    <aside class="panel panel--lg ticks info" style="left:956px;width:276px">
      <span class="label" style="color:var(--c-danger)">${icon('triangle-alert', '', 'width:12px;height:12px;display:inline;vertical-align:-2px')} 1 conflict</span>
      <h3>F is bound twice</h3>
      <p><b style="color:var(--c-text)">Grenade</b> and <b style="color:var(--c-text)">Inspect weapon</b> both use F. Only the first action in the list will fire.</p>
      <div class="col" style="margin-top:14px;gap:8px">
        <span class="btn btn--sm btn--primary" style="justify-content:flex-start">${icon('refresh-cw', '', 'width:14px;height:14px')} Swap: Inspect → G</span>
        <span class="btn btn--sm" style="justify-content:flex-start">${icon('x', '', 'width:14px;height:14px')} Unbind Inspect</span>
      </div>
      <hr class="rule" style="margin:18px 0 14px">
      <span class="label label--holo">Listening</span>
      <p style="margin-top:6px">Press a key for <b style="color:var(--c-text)">Supply panel</b>. ${key('Esc')} cancel · ${key('Del')} clear.</p>
      <div class="col" style="margin-top:14px;gap:8px"><span class="btn btn--sm btn--ghost" style="justify-content:flex-start">${icon('rotate-ccw', '', 'width:14px;height:14px')} Reset to defaults</span></div>
    </aside></section>`;

  const xh = (g, l, t = 2) => `<i style="left:-1px;top:${-g - l}px;width:${t}px;height:${l}px"></i><i style="left:-1px;top:${g}px;width:${t}px;height:${l}px"></i><i style="top:-1px;left:${-g - l}px;width:${l}px;height:${t}px"></i><i style="top:-1px;left:${g}px;width:${l}px;height:${t}px"></i><i style="left:-1.5px;top:-1.5px;width:3px;height:3px;border-radius:50%"></i>`;
  const hud = `<section class="pane" data-t="hud">
    <div class="panel panel--lg opts">
      ${grp('Layout')}
      ${opt('HUD scale', slider(0.5, '100%', 0.5))}
      ${opt('Safe-area margin', slider(0.3, '28 px', 0.3))}
      ${opt('Minimap size', seg(['S', 'M', 'L'], 1))}
      ${opt('Minimap orientation', seg(['Rotate with view', 'North up'], 0))}
      ${grp('Crosshair')}
      ${opt('Style', `<span class="chips"><span class="chip on">${icon('crosshair')}</span><span class="chip">${icon('target')}</span><span class="chip"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="2.5" fill="currentColor"/></svg></span><span class="chip"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 15l6-6 6 6"/></svg></span></span>`, 'focus')}
      ${opt('Colour', `<span class="row" style="gap:8px">${['#eafcff', '#45e3f2', '#b6ff5a', '#ffd84a', '#ff5ad1'].map((c, i) => `<span class="sw ${i === 2 ? 'on' : ''}" style="background:${c}"></span>`).join('')}</span>`, 'chg')}
      ${opt('Size / gap', `${slider(0.45, '10 px')}`)}
      ${opt('Outline', toggle(true))}
      ${opt('Opacity', slider(0.9, '90%', 1))}
      ${opt('Centre dot', toggle(true))}
      ${grp('Accessibility')}
      ${opt('Colour-blind mode', step('Deuteranopia', 4, 1), 'chg')}
      ${opt('Show tutorial hints', toggle(true))}
      ${opt('Damage direction indicator', toggle(true))}
    </div>
    <aside class="panel panel--lg ticks info">
      <span class="label label--holo">Live preview</span>
      <div class="xprev"><img src="img/scene_clean.png" alt=""><div class="x">${xh(7, 9)}</div></div>
      <div class="row" style="margin-top:14px;justify-content:space-between"><span class="label">Palette</span><span class="tag tag--warning">Deuteranopia</span></div>
      <div class="cbprev">
        <div><i style="background:#3fa9ff"></i>Friendly</div><div><i style="background:#ff9a1f"></i>Hostile</div>
        <div><i style="background:#3fa9ff;clip-path:polygon(50% 0,100% 100%,0 100%)"></i>Squad</div><div><i style="background:#ff9a1f;transform:rotate(45deg) scale(.8)"></i>Boss</div>
      </div>
      <p style="font-size:13px">Shapes back up every colour: hostiles are diamonds, friendlies are chevrons.</p>
    </aside></section>`;

  const body = `${header('settings')}
  <div class="st-title"><h1 class="title">Settings</h1><span class="sub">Changes preview live. Nothing is saved until you apply.</span></div>
  ${rail}${graphics}${gameplay}${audio}${controls}${hud}
  <div class="stfoot">
    <span class="unsaved"><i></i>4 unsaved changes</span>
    <span class="grow"></span>
    <span class="btn btn--ghost">${key('R')} Reset tab to default</span>
    <span class="btn">${key('Esc')} Back</span>
    <span class="btn btn--primary" style="min-width:170px">Apply ${key('Enter', 'key--dark')}</span>
  </div>
  <script>document.body.dataset.tab = (location.search.match(/(graphics|gameplay|audio|controls|hud)/) || [, 'graphics'])[1];</script>`;
  return { file: 'settings.html', html: page({ title: 'Settings', body, css: CSS, bg: BG.menu }) };
}
