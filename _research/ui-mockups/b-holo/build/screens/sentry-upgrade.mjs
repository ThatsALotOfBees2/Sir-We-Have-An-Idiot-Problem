import { page, BG, icon, key, cur, bar, pips } from '../lib.mjs';
import { sentryArt } from '../art.mjs';
import { HUD_CSS, roundBlock, minimap, wallet, crosshair, vitals, callinStrip, weapon } from '../hud-parts.mjs';

const CSS = HUD_CSS + `
.turret { position: absolute; left: 470px; top: 268px; width: 250px; height: 230px; }
.wl { position: absolute; transform: translate(-50%, -100%); display: flex; flex-direction: column; align-items: center; gap: 4px; }
.wl .n { font: 700 11px/1 var(--font-display); letter-spacing: .16em; text-transform: uppercase; color: var(--c-text); text-shadow: var(--shadow-hud); white-space: nowrap; }
.wl .n em { font-style: normal; color: var(--tc); }
.wl .bar { width: 76px; height: 4px; }
.wl .pips i { width: 9px; height: 4px; }
.wl .stem { width: 1px; height: 14px; background: linear-gradient(var(--tc), transparent); }
.wl.far { transform: translate(-50%, -100%) scale(.78); opacity: .85; }
.wl.focus .n { font-size: 12px; }
.card { position: absolute; left: 722px; top: 108px; width: 338px; padding: 14px 16px 14px; }
.card .hd { display: flex; align-items: flex-start; gap: 12px; }
.card .hd h2 { white-space: nowrap; margin: 6px 0 0; font: 700 20px/1 var(--font-display); letter-spacing: .08em; text-transform: uppercase; color: var(--holo-100); text-shadow: var(--glow-text); }
.card .hd h2 em { font-style: normal; color: var(--tc); }
.card .tierbox { margin-left: auto; text-align: right; }
.card .hp { display: flex; align-items: center; gap: 10px; margin-top: 10px; }
.card .hp .bar { flex: 1; height: 6px; }
.card .hp .num { font-size: 13px; color: var(--c-text-2); }
.ladder { display: grid; grid-template-columns: repeat(5, 1fr); gap: 4px; margin-top: 14px; }
.ladder .t { position: relative; height: 56px; display: flex; flex-direction: column; align-items: center; justify-content: flex-end; gap: 3px; padding-bottom: 5px;
  background: rgba(4,14,24,.5); box-shadow: inset 0 0 0 1px rgba(147,165,184,.16); }
.ladder .t svg { width: 36px; height: 36px; }
.ladder .t span { font: 700 9px/1 var(--font-display); letter-spacing: .16em; color: var(--c-text-3); }
.ladder .t.done { box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--tcol) 45%, transparent); }
.ladder .t.done span { color: var(--tcol); }
.ladder .t.cur { background: color-mix(in srgb, var(--tcol) 14%, rgba(4,14,24,.6)); box-shadow: inset 0 0 0 1px var(--tcol), 0 0 14px color-mix(in srgb, var(--tcol) 40%, transparent); }
.ladder .t.next { box-shadow: inset 0 0 0 1px var(--tcol); background: repeating-linear-gradient(-45deg, color-mix(in srgb, var(--tcol) 10%, transparent) 0 4px, transparent 4px 8px); }
.ladder .t.next::before { content: "NEXT"; position: absolute; top: -7px; left: 50%; transform: translateX(-50%); padding: 2px 5px; font: 700 8px/1 var(--font-display); letter-spacing: .16em; color: var(--c-text-on-holo); background: var(--tcol); }
.ladder .t.lock svg { opacity: .35; filter: grayscale(1) !important; }
.stats { margin-top: 8px; }
.stats .r { display: grid; grid-template-columns: 1fr 64px 16px 64px 52px; align-items: center; height: 25px; border-bottom: 1px solid var(--line-faint); }
.stats .r .label { font-size: 11px; letter-spacing: .14em; color: var(--c-text-2); }
.stats .r .a { font: 600 14px/1 var(--font-display); color: var(--c-text-2); text-align: right; }
.stats .r .ar { color: var(--c-text-3); display: grid; place-items: center; } .stats .r .ar svg { width: 12px; height: 12px; }
.stats .r .b { font: 700 15px/1 var(--font-display); color: var(--holo-100); }
.stats .r .d { font: 700 12px/1 var(--font-display); color: var(--c-success); text-align: right; }
.stats .r.max { grid-template-columns: 1fr auto; } .stats .r.max .b { text-align: right; }
.perk { display: flex; gap: 10px; align-items: center; margin-top: 6px; padding: 7px 10px; background: rgba(4,14,24,.45); box-shadow: inset 2px 0 0 var(--pc); }
.perk .ic { width: 18px; height: 18px; color: var(--pc); margin-top: 1px; }
.perk > div { min-width: 0; flex: 1; overflow: hidden; }
.perk b { display: block; white-space: nowrap; font: 700 11px/1.1 var(--font-display); letter-spacing: .1em; text-transform: uppercase; color: var(--c-text); }
.perk span { display: block; white-space: nowrap; font: 500 12.5px/1.3 var(--font-body); color: var(--c-text-2); }
.perk .tag { margin-left: auto; flex: none; display: inline-flex; }
.perk.locked { opacity: .6; }
.buy { display: flex; align-items: center; gap: 12px; margin-top: 12px; }
.buy .btn { flex: 1; min-width: 0; letter-spacing: .1em; }
.hold { position: relative; width: 44px; height: 44px; flex: none; }
.hold svg { width: 100%; height: 100%; }
body.is-max .up-only { display: none; } body:not(.is-max) .max-only { display: none; }
`;

function turretSvg(max) {
  const edge = max ? '#ffd36a' : '#7ff0fb'; const k = max ? 'b' : 'a';
  return `<svg class="turret" viewBox="0 0 250 230">
  <defs>
    <linearGradient id="gm${k}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#3a4350"/><stop offset="1" stop-color="#161b22"/></linearGradient>
    <linearGradient id="gm2${k}" x1="0" y1="0" x2="1" y2="0"><stop offset="0" stop-color="#262d37"/><stop offset=".5" stop-color="#4a5566"/><stop offset="1" stop-color="#1d232b"/></linearGradient>
    <filter id="fr${k}" x="-20%" y="-20%" width="140%" height="140%"><feMorphology in="SourceAlpha" operator="dilate" radius="1.6" result="d"/><feFlood flood-color="${edge}"/><feComposite in2="d" operator="in" result="o"/><feGaussianBlur in="o" stdDeviation="2.2" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="o"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
    <radialGradient id="sh${k}"><stop offset="0" stop-color="#000" stop-opacity=".55"/><stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>
  </defs>
  <ellipse cx="118" cy="214" rx="96" ry="12" fill="url(#sh${k})"/>
  ${max ? `<ellipse cx="118" cy="212" rx="84" ry="9" fill="none" stroke="#ffd36a" stroke-width="1.5" opacity=".7"/>` : ''}
  <g filter="url(#fr${k})">
    <path d="M118 150 L58 212 L66 214 L120 162Z" fill="#20262e"/><path d="M118 150 L178 212 L170 214 L116 162Z" fill="#1a1f26"/><path d="M114 150 h8 v66 h-8Z" fill="#252c35"/>
    <rect x="96" y="132" width="44" height="22" fill="#2a313b"/>
    <path d="M60 78 H168 L176 88 V134 H60Z" fill="url(#gm${k})"/>
    <path d="M60 92 H176" stroke="#59657a" stroke-width="1.2"/>
    <rect x="72" y="98" width="30" height="26" fill="#1b2027"/><rect x="76" y="102" width="22" height="4" fill="#ffb03a" opacity=".85"/>
    <path d="M86 78 V60 H140 V78Z" fill="url(#gm2${k})"/><rect x="96" y="64" width="16" height="8" fill="#0d1116"/><rect x="99" y="66" width="10" height="4" fill="${edge}"/>
    <path d="M176 96 H236 V104 H176Z" fill="#2c333d"/><path d="M176 110 H228 V117 H176Z" fill="#262c35"/>
    <path d="M236 94 H246 V106 H236Z" fill="#11151a"/>
    <path d="M44 70 L58 74 V138 L44 132Z" fill="#323a46"/>
    ${max ? `<path d="M113 60 V36" stroke="#3a4350" stroke-width="3"/><circle cx="113" cy="34" r="4" fill="#ffd36a"/><path d="M228 108 H246 V115 H228Z" fill="#1a1f25"/>` : '<path d="M113 60 V44" stroke="#3a4350" stroke-width="3"/><circle cx="113" cy="42" r="3" fill="#7ff0fb"/>'}
  </g>
  <text x="66" y="128" font-family="Oxanium" font-weight="700" font-size="9" fill="#8796ab" letter-spacing="1">${max ? 'MK V' : 'MK II'}</text>
</svg>`;
}

export default function () {
  const tierCols = ['var(--c-tier-1)', 'var(--c-tier-2)', 'var(--c-tier-3)', 'var(--c-tier-4)', 'var(--c-tier-5)'];
  const tierHex = ['#9db3c6', '#45e3f2', '#4f9dff', '#d56bff', '#ffc94a'];
  const ladder = (cur) => `<div class="ladder">${[1, 2, 3, 4, 5].map((t) => {
    const st = t < cur ? 'done' : t === cur ? 'cur' : t === cur + 1 ? 'next' : 'lock';
    return `<div class="t ${st}" style="--tcol:${tierCols[t - 1]}">${sentryArt(t, '', t <= cur + 1 ? tierHex[t - 1] : '#6b7f95')}<span>MK ${['I', 'II', 'III', 'IV', 'V'][t - 1]}</span></div>`;
  }).join('')}</div>`;
  const row = (l, a, b, d) => `<div class="r"><span class="label">${l}</span><span class="a">${a}</span><span class="ar">${icon('chevron-right')}</span><span class="b">${b}</span><span class="d">${d}</span></div>`;
  const rowMax = (l, b) => `<div class="r max"><span class="label">${l}</span><span class="b">${b}</span></div>`;
  const hold = `<svg viewBox="0 0 44 44"><circle cx="22" cy="22" r="19" fill="rgba(4,14,24,.6)" stroke="rgba(127,240,251,.25)" stroke-width="3"/><circle cx="22" cy="22" r="19" fill="none" stroke="#7ff0fb" stroke-width="3" stroke-dasharray="${0.35 * 119.4} 200" transform="rotate(-90 22 22)" style="filter:drop-shadow(0 0 4px #45e3f2)"/><text x="22" y="26.5" text-anchor="middle" font-family="Oxanium" font-weight="700" font-size="13" fill="#e6f6fb">E</text></svg>`;

  const upCard = `<section class="panel panel--hot ticks card up-only" style="--tc:var(--c-tier-2)">
    <div class="hd"><div><span class="label label--holo">Your sentry · 12 m</span><h2>MG Sentry <em>MK II</em></h2></div>
      <div class="tierbox"><span class="label">Tier</span><div class="num" style="font-size:20px;margin-top:4px;color:var(--c-tier-2)">2<span style="color:var(--c-text-3);font-size:14px"> / 5</span></div></div></div>
    <div class="hp">${icon('shield', '', 'width:14px;height:14px;color:var(--c-text-3)')}${bar(0.9, { seg: 12, col: 'var(--c-friendly-2)' })}<span class="num">540 / 600</span></div>
    ${ladder(2)}
    <div class="stats">
      ${row('Damage', '18', '22', '+4')}${row('Fire rate', '9.0/s', '10.5/s', '+17%')}${row('Range', '45 m', '50 m', '+5 m')}${row('Max HP', '600', '750', '+150')}
    </div>
    <div class="perk" style="--pc:var(--c-tier-3)">${icon('bullet')}<div><b>MK III · AP rounds</b><span>Shots ignore 25% of robot armour.</span></div><span class="tag" style="--tag:var(--c-tier-3)">Unlocks</span></div>
    <div class="perk locked" style="--pc:var(--c-tier-5)">${icon('zap')}<div><b>MK V · Twin-link</b><span>Twin barrels + chain arcs.</span></div><span class="tag tag--muted">${icon('lock', '', 'width:10px;height:10px')} MK V</span></div>
    <div class="buy">
      <div class="hold">${hold}</div>
      <span class="btn btn--primary" style="padding:0 16px">Upgrade → MK III<span class="sep"></span>${icon('credits', '', 'width:15px;height:15px')}220</span>
    </div>
    <div class="row" style="margin-top:10px;justify-content:space-between"><span class="hint" style="font-size:11px;white-space:nowrap">Hold ${key('E')} / click</span><span class="hint" style="font-size:11px;white-space:nowrap">${key('X')} Recall +110¢</span></div>
  </section>`;

  const maxCard = `<section class="panel panel--hot ticks card max-only" style="--tc:var(--c-tier-5);--panel-line:linear-gradient(135deg,#ffe3a0,#ffc94a 40%,rgba(255,201,74,.4));box-shadow:0 0 0 1px rgba(255,201,74,.5),0 0 26px rgba(255,201,74,.3)">
    <div class="hd"><div><span class="label" style="color:var(--c-tier-5)">Your sentry · 12 m</span><h2>MG Sentry <em>MK V</em></h2></div>
      <div class="tierbox"><span class="label" style="color:var(--c-tier-5)">Max tier</span><div class="num" style="font-size:20px;margin-top:4px;color:var(--c-tier-5)">5<span style="color:var(--c-text-3);font-size:14px"> / 5</span></div></div></div>
    <div class="hp">${icon('shield', '', 'width:14px;height:14px;color:var(--c-text-3)')}${bar(1, { seg: 12, col: 'var(--c-friendly-2)' })}<span class="num">1,100 / 1,100</span></div>
    ${ladder(5)}
    <div class="stats">${rowMax('Damage', '34')}${rowMax('Fire rate', '2 × 13.5/s')}${rowMax('Range', '62 m')}${rowMax('Kills this run', '214')}</div>
    <div class="perk" style="--pc:var(--c-tier-3)">${icon('bullet')}<div><b>MK III · AP rounds</b><span>Shots ignore 25% of robot armour.</span></div><span class="tag tag--success">${icon('check', '', 'width:10px;height:10px')} Active</span></div>
    <div class="perk" style="--pc:var(--c-tier-5)">${icon('zap')}<div><b>MK V · Twin-link</b><span>Twin barrels + chain arcs.</span></div><span class="tag tag--success">${icon('check', '', 'width:10px;height:10px')} Active</span></div>
    <div class="buy"><span class="btn is-disabled" style="--btn-line:rgba(255,201,74,.35);--btn-text:var(--c-tier-5)">${icon('crown', '', 'width:16px;height:16px')} Fully upgraded</span></div>
    <div class="row" style="margin-top:10px;justify-content:space-between"><span class="hint" style="font-size:11px;white-space:nowrap">Maxed. Show-off.</span><span class="hint" style="font-size:11px;white-space:nowrap">${key('X')} Recall +640¢</span></div>
  </section>`;

  const body = `<div class="hud">
    ${roundBlock({ round: 9, state: 'Combat', detail: '21 hostiles', boss: false, gates: [0, 0.48, 1, 1, 1] })}
    ${minimap({ heading: 18 })}
    ${wallet({ pc: '', px: '' })}
    <div class="up-only">${turretSvg(false)}</div><div class="max-only">${turretSvg(true)}</div>
    <div class="wl focus up-only" style="left:582px;top:262px;--tc:var(--c-tier-2)"><span class="n">MG Sentry <em>MK II</em></span>${pips(5, 2, '', -1, 'var(--c-tier-2)')}${bar(0.9, { col: 'var(--c-friendly-2)' })}<span class="stem"></span></div>
    <div class="wl focus max-only" style="left:582px;top:262px;--tc:var(--c-tier-5)"><span class="n">MG Sentry <em>MK V</em></span>${pips(5, 5, '', -1, 'var(--c-tier-5)')}${bar(1, { col: 'var(--c-friendly-2)' })}<span class="stem"></span></div>
    <div class="wl far" style="left:262px;top:372px;--tc:var(--c-tier-4)"><span class="n">Mortar <em>MK IV</em> · 34 m</span>${pips(5, 4, '', -1, 'var(--c-tier-4)')}${bar(0.55, { col: 'var(--c-warning)' })}<span class="stem"></span></div>
    <div class="wl far" style="left:150px;top:440px;--tc:var(--c-tier-1)"><span class="n">Tesla <em>MK I</em> · 41 m</span>${pips(5, 1, '', -1, 'var(--c-tier-1)')}${bar(0.25, { col: 'var(--c-danger)' })}<span class="stem"></span></div>
    ${crosshair({ hit: '', dmg: false, stamina: null })}
    ${upCard}${maxCard}
    ${callinStrip()}
    ${vitals()}
    ${weapon()}
  </div>
  <script>if (location.search.includes('max')) document.body.classList.add('is-max');</script>`;
  return { file: 'sentry-upgrade.html', html: page({ title: 'Sentry upgrade', body, css: CSS, bg: BG.scene }) };
}
