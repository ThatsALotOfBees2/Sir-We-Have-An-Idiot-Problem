import { page, BG, icon, key, code, cur } from '../lib.mjs';
import { STRATS } from '../data.mjs';
import { HUD_CSS, LOADOUT8, roundBlock, minimap, wallet, killfeed, squad, crosshair, vitals, callinStrip, weapon } from '../hud-parts.mjs';

const CSS = HUD_CSS + `
.dimleft { position: absolute; inset: 0; background: linear-gradient(90deg, rgba(2,8,16,.78) 0, rgba(2,8,16,.45) 36%, transparent 60%); }
.ci { position: absolute; left: 24px; top: 104px; width: 470px; }
.ci .hd { display: flex; align-items: center; gap: 12px; padding: 0 0 8px 4px; }
.ci .hd .title { font-size: 18px; }
.ci .buf { display: flex; align-items: center; gap: 14px; margin: 0 0 8px; padding: 8px 14px; }
.ci .buf .slots { display: flex; gap: 5px; }
.ci .buf .slots .arw { width: 34px; height: 34px; } .ci .buf .slots .arw svg { width: 16px; height: 16px; }
.ci .buf .slots .blank { width: 34px; height: 34px; box-shadow: inset 0 -2px 0 rgba(127,240,251,.35); background: rgba(4,14,24,.4); }
.ci .buf .slots .caret { box-shadow: inset 0 -2px 0 var(--holo-300), 0 6px 12px -6px var(--holo-400); animation: holo-flicker 1s steps(1) infinite; }
.dpad { position: relative; width: 58px; height: 58px; margin-left: auto; }
.dpad svg { width: 100%; height: 100%; }
.list { display: flex; flex-direction: column; gap: 4px; }
.ent { --c: 8px; position: relative; display: grid; grid-template-columns: 34px 1fr auto; align-items: center; gap: 12px; height: 44px; padding: 0 12px 0 6px; margin-left: var(--off);
  clip-path: polygon(var(--c) 0, 100% 0, 100% calc(100% - var(--c)), calc(100% - var(--c)) 100%, 0 100%, 0 var(--c));
  background: linear-gradient(90deg, rgba(8,26,44,.88), rgba(8,26,44,.6)); box-shadow: inset 2px 0 0 var(--cat); }
.ent .icon-tile { width: 34px; height: 34px; }
.ent .icon-tile svg { width: 20px; height: 20px; }
.ent .nm { font: 700 14px/1 var(--font-display); letter-spacing: .06em; text-transform: uppercase; color: var(--c-text); }
.ent .meta { display: flex; align-items: center; gap: 10px; margin-top: 4px; font: 600 11px/1 var(--font-display); letter-spacing: .12em; color: var(--c-text-3); text-transform: uppercase; }
.ent .meta .cur { font-size: 12px; }
.ent .meta .ok { color: var(--c-success); }
.ent.miss { opacity: .5; filter: saturate(.35); }
.ent.match { background: linear-gradient(90deg, rgba(14,52,78,.95), rgba(10,36,58,.75)); box-shadow: inset 2px 0 0 var(--cat), inset 0 0 0 1px rgba(127,240,251,.55), 0 0 24px rgba(69,227,242,.25); }
.ent.match::after { content: ""; position: absolute; right: 0; top: 0; bottom: 0; width: 3px; background: var(--holo-300); box-shadow: 0 0 10px var(--holo-400); }
.ent.poor .nm { color: var(--c-text-2); }
.ent.poor .arw.on { background: rgba(255,75,75,.55); box-shadow: none; color: #fff; }
.ent .cdring { position: absolute; left: 6px; top: 5px; width: 34px; height: 34px; display: grid; place-items: center; font: 700 13px/1 var(--font-display); color: #fff; text-shadow: 0 1px 2px #000;
  background: conic-gradient(rgba(2,8,14,.8) calc(var(--p) * 360deg), transparent 0); }
.ci .foot { display: flex; gap: 16px; margin: 10px 0 0 4px; }
/* ready state */
.ready-card { position: absolute; left: 50%; top: 600px; transform: translateX(-50%); display: flex; align-items: center; gap: 14px; padding: 12px 20px 12px 12px; }
.ready-card .nm { font: 700 18px/1 var(--font-display); letter-spacing: .12em; text-transform: uppercase; color: var(--holo-100); text-shadow: var(--glow-text); }
.ready-card .acts { display: flex; gap: 16px; margin-top: 8px; }
.ready-card .acts .hint .ic { width: 18px; height: 18px; color: var(--holo-200); }
.traj { position: absolute; inset: 0; pointer-events: none; }
body.is-ready .open-only { display: none; } body:not(.is-ready) .ready-only { display: none; }
.cs.armed { box-shadow: inset 0 0 0 2px var(--holo-200), 0 0 14px var(--holo-400); }
`;

export default function () {
  const credits = 240, typed = 'DU';
  const cds = { orbital_lance: [34, 0.42] };
  const rows = LOADOUT8.map((id, i) => {
    const s = STRATS[id];
    const match = s.code.startsWith(typed);
    const poor = credits < s.cost;
    const cd = cds[id];
    const off = Math.round(30 * (1 - Math.pow((i - 3.5) / 3.5, 2)));
    const status = cd ? `<span>${icon('timer', '', 'width:11px;height:11px')} ${cd[0]}s</span>` : poor ? `<span class="c-danger">Need ${s.cost - credits}¢ more</span>` : `<span class="ok">Ready</span>`;
    return `<div class="ent cat-${s.cat} ${match ? 'match' : 'miss'} ${poor ? 'poor' : ''}" style="--off:${off}px">
      <span class="icon-tile cat-${s.cat}">${icon(s.icon)}</span>${cd ? `<span class="cdring" style="--p:${cd[1]}">${cd[0]}</span>` : ''}
      <div><div class="nm">${s.name}</div><div class="meta">${cur('credits', s.cost, `cur--sm ${poor ? 'is-short' : ''}`)}${status}<span>${s.cd}s cd</span></div></div>
      ${code(s.code, { lit: match ? typed.length : 0, next: match && !poor, miss: !match })}
    </div>`;
  }).join('');

  const dpad = `<svg viewBox="-30 -30 60 60">
    <circle r="28" fill="rgba(4,14,24,.6)" stroke="rgba(127,240,251,.35)"/>
    <circle r="9" fill="none" stroke="rgba(127,240,251,.25)"/>
    ${[['U', 0], ['R', 90], ['D', 180], ['L', 270]].map(([d, a]) => `<g transform="rotate(${a})"><path d="M -11 -13 L 0 -26 L 11 -13 A 17 17 0 0 0 -11 -13Z" fill="${d === 'U' ? '#45e3f2' : 'rgba(127,240,251,.12)'}" stroke="rgba(127,240,251,.5)" stroke-width=".8" ${d === 'U' ? 'style="filter:drop-shadow(0 0 4px #45e3f2)"' : ''}/></g>`).join('')}
    <text y="3.5" text-anchor="middle" font-family="Oxanium" font-weight="700" font-size="9" fill="#b2f7ff">W</text></svg>`;

  const body = `<div class="hud">
    <div class="dimleft open-only"></div>
    ${roundBlock({ boss: false, detail: '38 hostiles' })}
    ${minimap()}
    ${wallet({ credits: '240', xp: '3,078', pc: '', px: '' })}
    <div class="open-only">${killfeed()}</div>
    ${crosshair({ hit: '', dmg: false, stamina: null })}
    ${vitals()}
    ${weapon()}
    <section class="ci open-only">
      <div class="hd">${icon('radar', '', 'width:20px;height:20px;color:var(--holo-300)')}<h2 class="title">Call-in uplink</h2><span class="tag">Orbital link · stable</span><span class="grow"></span><span class="hint" style="font-size:11px">Release ${key('Q')} close</span></div>
      <div class="panel panel--sm buf">
        <div><div class="label" style="margin-bottom:7px">Input code <span style="color:var(--c-text-2);letter-spacing:.1em">· WASD / arrows</span></div>
        <div class="slots">${code(typed, { lit: 2 }).replace('</span></span>', '</span></span>')}<span class="blank caret"></span><span class="blank"></span><span class="blank"></span><span class="blank"></span></div></div>
        <div class="col" style="gap:4px;margin-left:8px"><span class="label">Matches</span><span class="num" style="font-size:24px;color:var(--holo-100)">2</span></div>
        <div class="dpad">${dpad}</div>
      </div>
      <div class="list">${rows}</div>
    </section>
    <div class="ready-only">
      ${callinStrip({ credits: 240, cds: { orbital_lance: [33, 0.43] } }).replace('<span class="cs cat-defense ">', '<span class="cs cat-defense armed">')}
      <svg class="traj" viewBox="0 0 1280 720"><defs><radialGradient id="lz"><stop offset="0" stop-color="#45e3f2" stop-opacity=".35"/><stop offset="1" stop-color="#45e3f2" stop-opacity="0"/></radialGradient></defs>
        <path d="M 724 596 Q 680 300 560 452" fill="none" stroke="#b2f7ff" stroke-width="2" stroke-dasharray="2 7" stroke-linecap="round" opacity=".9"/>
        <ellipse cx="556" cy="456" rx="60" ry="16" fill="url(#lz)"/><ellipse cx="556" cy="456" rx="44" ry="11" fill="none" stroke="#45e3f2" stroke-width="1.5"/><ellipse cx="556" cy="456" rx="20" ry="5" fill="none" stroke="#b2f7ff" stroke-width="1"/>
        <path d="M556 456 V 420" stroke="#45e3f2" stroke-width="1.5"/><text x="566" y="424" font-family="Oxanium" font-size="11" font-weight="700" fill="#b2f7ff" letter-spacing="1.5">22 M</text></svg>
      <div class="panel panel--hot ready-card">
        <span class="icon-tile cat-defense" style="width:52px;height:52px">${icon('sentry', '', 'width:28px;height:28px')}</span>
        <div><div class="row" style="gap:10px"><span class="nm">MG Sentry ready</span><span class="tag tag--success">Beacon armed</span></div>
        <div class="acts"><span class="hint">${icon('mouseL')}Throw beacon</span><span class="hint">${icon('mouseR')}Cancel</span><span class="hint">Lands in 3 s</span></div></div>
      </div>
    </div>
  </div>
  <script>if (location.search.includes('ready')) document.body.classList.add('is-ready');</script>`;
  return { file: 'callin-open.html', html: page({ title: 'Call-in menu', body, css: CSS, bg: BG.scene }) };
}
