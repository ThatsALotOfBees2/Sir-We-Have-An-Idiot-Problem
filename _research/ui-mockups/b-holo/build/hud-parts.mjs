import { icon, key, code, cur, fmt, bar, pips } from './lib.mjs';
import { STRATS } from './data.mjs';

export const LOADOUT8 = ['sentry_mg', 'resupply', 'orbital_lance', 'repair_drone', 'mine_field', 'hardwall', 'ems_pulse', 'sentry_mortar'];

export const HUD_CSS = `
.hud { position: absolute; inset: 0; font-family: var(--font-display); color: var(--c-text); }
.hud .t-shadow, .hud .label, .hud .num { text-shadow: var(--shadow-hud); }
/* ---- top centre: round + gates + boss ---- */
.tc { position: absolute; left: 50%; top: 14px; transform: translateX(-50%); display: flex; flex-direction: column; align-items: center; gap: 8px; }
.roundline { display: flex; align-items: center; gap: 14px; }
.roundline .rnd { display: flex; align-items: baseline; gap: 6px; }
.roundline .rnd b { font: 700 30px/1 var(--font-display); color: var(--holo-100); text-shadow: var(--glow-text), var(--shadow-hud); }
.roundline .rnd span { font: 600 15px/1 var(--font-display); color: var(--c-text-2); }
.roundline .state { display: flex; align-items: center; gap: 8px; padding: 5px 10px; font: 700 12px/1 var(--font-display); letter-spacing: .16em; text-transform: uppercase; color: var(--c-hostile-2);
  background: linear-gradient(90deg, rgba(255,75,95,.18), rgba(255,75,95,.04)); box-shadow: inset 2px 0 0 var(--c-hostile); }
.roundline .state .dot { width: 6px; height: 6px; background: var(--c-hostile); box-shadow: 0 0 8px var(--c-hostile); border-radius: 50%; }
.roundline .timer { font: 600 13px/1 var(--font-display); color: var(--c-text-3); letter-spacing: .08em; }
.gates { display: flex; align-items: flex-end; gap: 12px; }
.gate { position: relative; width: 88px; display: flex; flex-direction: column; gap: 4px; }
.gate .gl { display: flex; justify-content: space-between; font: 700 10px/1 var(--font-display); letter-spacing: .14em; color: var(--c-text-2); text-shadow: var(--shadow-hud); }
.gate .gl em { font-style: normal; color: var(--c-text-3); }
.gate .gb { --v: 1; --col: var(--holo-300); position: relative; height: 8px; background: rgba(4,14,24,.55); clip-path: polygon(0 0, calc(100% - 5px) 0, 100% 50%, calc(100% - 5px) 100%, 0 100%, 5px 50%); }
.gate .gb i { position: absolute; inset: 0 auto 0 0; width: calc(var(--v) * 100%); background: var(--col); box-shadow: 0 0 8px var(--col); }
.gate.dead .gb { background: repeating-linear-gradient(-45deg, rgba(255,75,95,.55) 0 3px, rgba(60,10,16,.6) 3px 6px); }
.gate.dead .gl { color: var(--c-hostile-2); }
.gate.active .gl { color: var(--c-warning); }
.gate.active .gb { --col: var(--c-warning); }
.gate.active::before { content: ""; position: absolute; left: 50%; top: -9px; border: 4px solid transparent; border-top-color: var(--c-warning); transform: translateX(-50%); filter: drop-shadow(0 0 4px var(--c-warning)); }
.gate.core { width: 96px; }
.gate.core .gb { --col: var(--holo-100); }
.boss { width: 560px; display: flex; flex-direction: column; gap: 5px; margin-top: 4px; }
.boss .bh { display: flex; align-items: baseline; gap: 10px; }
.boss .bh b { font: 700 16px/1 var(--font-display); letter-spacing: .2em; color: #ffd0dc; text-shadow: 0 0 10px rgba(255,61,122,.6), var(--shadow-hud); }
.boss .bh span { font: 600 10px/1 var(--font-display); letter-spacing: .18em; color: var(--c-hostile-2); text-transform: uppercase; text-shadow: var(--shadow-hud); }
.boss .bh .pct { margin-left: auto; font: 700 13px/1 var(--font-display); color: #ffd0dc; }
.boss .bb { position: relative; height: 12px; background: rgba(30,4,12,.6); box-shadow: inset 0 0 0 1px rgba(255,61,122,.4); clip-path: polygon(8px 0, calc(100% - 8px) 0, 100% 100%, 0 100%); }
.boss .bb i { position: absolute; inset: 2px auto 2px 2px; width: calc(var(--v) * 100% - 4px); background: linear-gradient(90deg, #ff2d6a, #ff5d8a); box-shadow: 0 0 14px #ff3d7a; }
.boss .bb b { position: absolute; inset: 2px auto 2px 2px; width: calc(var(--g) * 100% - 4px); background: rgba(255,220,230,.7); }
.boss .bb u { position: absolute; top: 0; bottom: 0; width: 2px; background: rgba(3,9,18,.9); }
/* ---- minimap ---- */
.mm { position: absolute; right: 22px; top: 18px; width: 184px; height: 184px; }
.mm svg { width: 100%; height: 100%; overflow: visible; }
.mm .hdg { position: absolute; left: 50%; top: -6px; transform: translateX(-50%); padding: 3px 7px; font: 700 11px/1 var(--font-display); letter-spacing: .1em; color: var(--c-text-on-holo); background: var(--holo-300); clip-path: polygon(4px 0, calc(100% - 4px) 0, 100% 100%, 0 100%); }
.mm .zoom { position: absolute; left: 6px; bottom: 2px; display: flex; gap: 5px; align-items: center; font: 600 10px/1 var(--font-display); letter-spacing: .14em; color: var(--c-text-3); text-shadow: var(--shadow-hud); }
.mm .zoom .key { height: 16px; min-width: 16px; font-size: 9px; padding: 0 4px; }
.wal { position: absolute; right: 24px; top: 214px; display: flex; flex-direction: column; align-items: flex-end; gap: 6px; }
.wal .w { display: flex; align-items: center; gap: 8px; }
.wal .cur { font-size: 22px; text-shadow: var(--shadow-hud); }
.wal .cur .ic { width: 17px; height: 17px; filter: drop-shadow(0 1px 2px #000); }
.wal .pop { font: 700 13px/1 var(--font-display); animation: none; text-shadow: var(--shadow-hud); }
/* ---- kill feed ---- */
.kf { position: absolute; right: 24px; top: 290px; display: flex; flex-direction: column; align-items: flex-end; gap: 4px; }
.kf .k { display: flex; align-items: center; gap: 8px; height: 24px; padding: 0 10px; font: 600 12px/1 var(--font-display); letter-spacing: .06em; color: var(--c-text);
  background: linear-gradient(270deg, rgba(4,14,24,.72), rgba(4,14,24,.2)); box-shadow: inset -2px 0 0 var(--kc, var(--holo-400)); }
.kf .k .who { color: var(--holo-200); } .kf .k .vic { color: var(--c-hostile-2); }
.kf .k .ic { width: 13px; height: 13px; color: var(--c-text-3); }
.kf .k .rw { color: var(--c-credits); font-size: 11px; }
.kf .k.old { opacity: .55; }
.kf .k.boss { --kc: var(--c-boss); }
/* ---- squad ---- */
.sq { position: absolute; left: 24px; top: 18px; width: 230px; display: flex; flex-direction: column; gap: 5px; }
.sq .hdr { display: flex; align-items: center; gap: 8px; font: 700 10px/1 var(--font-display); letter-spacing: .18em; color: var(--c-text-3); text-transform: uppercase; text-shadow: var(--shadow-hud); margin-bottom: 2px; }
.sq .hdr b { color: var(--holo-300); font-weight: 700; }
.sq .m { display: grid; grid-template-columns: 22px 1fr auto; grid-template-rows: auto auto; column-gap: 8px; row-gap: 4px; align-items: center; padding: 6px 10px 7px 8px;
  background: linear-gradient(90deg, rgba(4,14,24,.66), rgba(4,14,24,.18)); box-shadow: inset 2px 0 0 var(--holo-400); }
.sq .m .ix { grid-row: span 2; width: 22px; height: 22px; display: grid; place-items: center; font: 700 11px/1 var(--font-display); color: var(--holo-100); box-shadow: inset 0 0 0 1px var(--line-strong); background: rgba(20,60,90,.5); }
.sq .m .n { font: 700 13px/1 var(--font-display); letter-spacing: .06em; color: var(--c-text); }
.sq .m .s { font: 600 10px/1 var(--font-display); letter-spacing: .1em; color: var(--c-text-3); }
.sq .m .bar { grid-column: 2 / 4; height: 4px; }
.sq .m.down { box-shadow: inset 2px 0 0 var(--c-hostile); }
.sq .m.down .n { color: var(--c-text-2); } .sq .m.down .s { color: var(--c-hostile-2); }
.sq .m.down .ix { color: var(--c-hostile-2); box-shadow: inset 0 0 0 1px rgba(255,75,95,.6); background: rgba(60,10,16,.5); }
/* ---- toasts ---- */
.toasts { position: absolute; left: 24px; top: 196px; display: flex; flex-direction: column; gap: 6px; }
.toast { display: flex; align-items: center; gap: 10px; min-width: 250px; padding: 8px 14px 8px 10px; font: 600 13px/1.2 var(--font-display); letter-spacing: .06em; color: var(--c-text);
  background: linear-gradient(90deg, rgba(4,14,24,.8), rgba(4,14,24,.25)); box-shadow: inset 2px 0 0 var(--tc, var(--holo-400)); }
.toast .ic { width: 16px; height: 16px; color: var(--tc, var(--holo-400)); }
.toast small { display: block; font: 500 12px/1.2 var(--font-body); letter-spacing: 0; color: var(--c-text-2); margin-top: 2px; }
.toast.warn { --tc: var(--c-warning); }
/* ---- centre ---- */
.xh { position: absolute; left: 640px; top: 360px; width: 0; height: 0; }
.xh i { position: absolute; background: #eafcff; box-shadow: 0 0 0 1px rgba(0,0,0,.55), 0 0 6px rgba(69,227,242,.6); }
.xh .t { left: -1px; top: -19px; width: 2px; height: 10px; } .xh .b { left: -1px; top: 9px; width: 2px; height: 10px; }
.xh .l { top: -1px; left: -19px; width: 10px; height: 2px; } .xh .r { top: -1px; left: 9px; width: 10px; height: 2px; }
.xh .d { left: -1.5px; top: -1.5px; width: 3px; height: 3px; border-radius: 50%; }
.hm { position: absolute; left: 640px; top: 360px; width: 0; height: 0; }
.hm i { position: absolute; width: 12px; height: 2.5px; background: #fff; box-shadow: 0 0 6px rgba(255,75,95,.9); }
.hm.kill i { background: var(--c-hostile); box-shadow: 0 0 8px var(--c-hostile), 0 0 0 1px rgba(0,0,0,.4); }
.hm i:nth-child(1) { transform: translate(-22px,-22px) rotate(45deg); } .hm i:nth-child(2) { transform: translate(10px,-22px) rotate(-45deg); }
.hm i:nth-child(3) { transform: translate(-22px,19px) rotate(-45deg); } .hm i:nth-child(4) { transform: translate(10px,19px) rotate(45deg); }
.arcs { position: absolute; left: 640px; top: 360px; width: 0; height: 0; }
.arcs svg { position: absolute; left: -70px; top: -70px; width: 140px; height: 140px; overflow: visible; }
.dmgdir { position: absolute; left: 640px; top: 360px; width: 0; height: 0; }
.dmgdir svg { position: absolute; left: -200px; top: -200px; width: 400px; height: 400px; overflow: visible; }
.dmgnum { position: absolute; font: 800 16px/1 var(--font-display); color: #fff; text-shadow: 0 0 6px rgba(255,75,95,.8), 0 1px 2px #000; }
.dmgnum.crit { color: var(--c-warning); font-size: 20px; text-shadow: 0 0 8px rgba(255,176,58,.8), 0 1px 2px #000; }
.wmark { position: absolute; transform: translate(-50%, -100%); display: flex; flex-direction: column; align-items: center; gap: 3px; }
.wmark .dia { width: 12px; height: 12px; transform: rotate(45deg); box-shadow: inset 0 0 0 2px var(--c-warning); background: rgba(255,176,58,.2); }
.wmark span { font: 700 10px/1 var(--font-display); letter-spacing: .16em; color: var(--c-warning); text-shadow: var(--shadow-hud); white-space: nowrap; }
/* ---- prompt ---- */
.prompt { position: absolute; left: 50%; top: 470px; transform: translateX(-50%); display: flex; align-items: center; gap: 12px; padding: 9px 18px 9px 10px; white-space: nowrap;
  font: 600 14px/1 var(--font-display); letter-spacing: .12em; text-transform: uppercase; color: var(--c-text);
  background: linear-gradient(90deg, rgba(4,14,24,.2), rgba(4,14,24,.78) 20%, rgba(4,14,24,.78) 80%, rgba(4,14,24,.2)); }
.prompt .key { height: 26px; min-width: 26px; font-size: 13px; }
.prompt small { font: 500 13px/1 var(--font-body); letter-spacing: 0; text-transform: none; color: var(--c-text-2); }
/* ---- bottom left: vitals + call-in strip ---- */
.vit { position: absolute; left: 24px; bottom: 22px; width: 330px; }
.vit .top { display: flex; align-items: flex-end; justify-content: space-between; margin-bottom: 6px; }
.vit .hp { display: flex; align-items: baseline; gap: 6px; }
.vit .hp .ic { width: 18px; height: 18px; color: var(--c-friendly-2); align-self: center; filter: drop-shadow(0 0 6px rgba(69,227,242,.6)); }
.vit .hp b { font: 700 40px/1 var(--font-display); color: #f2feff; text-shadow: var(--glow-text-sm), var(--shadow-hud); }
.vit .hp span { font: 600 15px/1 var(--font-display); color: var(--c-text-3); text-shadow: var(--shadow-hud); }
.vit .reinf { display: flex; align-items: center; gap: 4px; }
.vit .reinf .ic { width: 18px; height: 18px; color: var(--holo-200); filter: drop-shadow(0 1px 2px #000); }
.vit .reinf .ic.used { color: rgba(147,165,184,.35); }
.vit .reinf .label { margin-right: 4px; }
.vit .ar { height: 5px; margin-bottom: 3px; }
.vit .hpb { height: 12px; }
.vit .sub { display: flex; justify-content: space-between; margin-top: 5px; }
.cis { position: absolute; left: 24px; bottom: 122px; display: flex; flex-direction: column; gap: 6px; }
.cis .row1 { display: flex; align-items: center; gap: 8px; }
.cis .slots { display: flex; gap: 4px; }
.cs { position: relative; width: 38px; height: 38px; display: grid; place-items: center; color: var(--cat); background: rgba(4,14,24,.6); box-shadow: inset 0 0 0 1px color-mix(in srgb, var(--cat) 45%, transparent);
  clip-path: polygon(6px 0, 100% 0, 100% calc(100% - 6px), calc(100% - 6px) 100%, 0 100%, 0 6px); }
.cs svg { width: 21px; height: 21px; filter: drop-shadow(0 0 4px color-mix(in srgb, var(--cat) 60%, transparent)); }
.cs .cd { position: absolute; inset: 0; display: grid; place-items: center; font: 700 12px/1 var(--font-display); color: #fff; text-shadow: 0 1px 2px #000;
  background: conic-gradient(rgba(2,8,14,.78) calc(var(--p) * 360deg), transparent 0); }
.cs.poor { opacity: .55; } .cs.poor::after { content: ""; position: absolute; left: 4px; right: 4px; bottom: 3px; height: 2px; background: var(--c-danger); }
.cs .n { position: absolute; right: 2px; top: 1px; font: 700 8px/1 var(--font-display); color: var(--c-text-3); }
/* ---- bottom right: weapon ---- */
.wpn { position: absolute; right: 24px; bottom: 22px; width: 300px; display: flex; flex-direction: column; align-items: flex-end; }
.wpn .slots { display: flex; gap: 4px; margin-bottom: 10px; }
.wpn .slots span { display: flex; align-items: center; gap: 6px; height: 20px; padding: 0 8px; font: 700 10px/1 var(--font-display); letter-spacing: .12em; color: var(--c-text-3); background: rgba(4,14,24,.55); text-shadow: var(--shadow-hud); }
.wpn .slots span.on { color: var(--holo-100); box-shadow: inset 0 -2px 0 var(--holo-400); }
.wpn .slots span b { color: var(--holo-400); }
.wpn .nm { display: flex; align-items: center; gap: 10px; font: 700 14px/1 var(--font-display); letter-spacing: .18em; color: var(--c-text); text-transform: uppercase; text-shadow: var(--shadow-hud); }
.wpn .nm .tag { height: 18px; }
.wpn .am { display: flex; align-items: baseline; gap: 8px; margin-top: 4px; }
.wpn .am b { font: 700 64px/1 var(--font-display); color: #f2feff; text-shadow: var(--glow-text-sm), var(--shadow-hud); letter-spacing: -.01em; }
.wpn .am span { font: 600 22px/1 var(--font-display); color: var(--c-text-3); text-shadow: var(--shadow-hud); }
.wpn .mag { display: flex; gap: 2px; margin-top: 6px; }
.wpn .mag i { width: 4px; height: 10px; background: var(--holo-200); box-shadow: 0 0 4px rgba(69,227,242,.7); transform: skewX(-15deg); }
.wpn .mag i.x { background: rgba(147,165,184,.25); box-shadow: none; }
.wpn .gr { display: flex; align-items: center; gap: 6px; margin-top: 10px; }
.wpn .gr .ic { width: 18px; height: 18px; color: var(--holo-200); filter: drop-shadow(0 1px 2px #000); }
.wpn .gr .ic.x { color: rgba(147,165,184,.35); }
.wpn .gr .key { height: 18px; min-width: 18px; font-size: 10px; }
`;

export const roundBlock = ({ round = 7, total = 20, state = 'Combat', detail = '38 hostiles', timer = '12:48', boss = true, gates = [0, 0.62, 1, 1, 1], active = 1 } = {}) => `
<div class="tc">
  <div class="roundline">
    <div class="rnd"><span class="label" style="align-self:center;margin-right:4px">Round</span><b>${String(round).padStart(2, '0')}</b><span>/ ${total}</span></div>
    <div class="state"><span class="dot"></span>${state}<span style="color:var(--c-text-2);letter-spacing:.1em">· ${detail}</span></div>
    <div class="timer">${icon('clock-3', '', 'width:12px;height:12px;display:inline;vertical-align:-1px;margin-right:4px')}${timer}</div>
  </div>
  <div class="gates">${gates.map((v, i) => {
    const last = i === gates.length - 1;
    return `<div class="gate ${v <= 0 ? 'dead' : ''} ${i === active ? 'active' : ''} ${last ? 'core' : ''}"><div class="gl"><span>${last ? 'CORE' : 'GATE ' + (i + 1)}</span><em>${v <= 0 ? 'LOST' : Math.round(v * 100) + '%'}</em></div><div class="gb" style="--v:${Math.max(0, v)}"><i></i></div></div>`;
  }).join('')}</div>
  ${boss ? `<div class="boss"><div class="bh"><b>TITAN</b><span>Class-IV siege walker · armoured</span><span class="pct">71%</span></div>
    <div class="bb" style="--v:.71;--g:.76"><b></b><i></i><u style="left:33%"></u><u style="left:66%"></u></div></div>` : ''}
</div>`;

export function minimap({ heading = 32 } = {}) {
  const R = 84, cx = 92, cy = 92;
  const ticks = Array.from({ length: 72 }, (_, i) => {
    const a = (i * 5 - heading) * Math.PI / 180, major = i % 6 === 0;
    const r1 = R + 3, r2 = R + (major ? 9 : 5);
    return `<line x1="${cx + Math.sin(a) * r1}" y1="${cy - Math.cos(a) * r1}" x2="${cx + Math.sin(a) * r2}" y2="${cy - Math.cos(a) * r2}" stroke="${major ? 'rgba(178,247,255,.75)' : 'rgba(127,240,251,.3)'}" stroke-width="${major ? 1.4 : 1}"/>`;
  }).join('');
  const letters = [['N', 0], ['E', 90], ['S', 180], ['W', 270]].map(([l, d]) => {
    const a = (d - heading) * Math.PI / 180, r = R + 17;
    return `<text x="${cx + Math.sin(a) * r}" y="${cy - Math.cos(a) * r + 4}" text-anchor="middle" font-family="Oxanium" font-weight="700" font-size="11" fill="${l === 'N' ? '#ffb03a' : '#b2f7ff'}">${l}</text>`;
  }).join('');
  // map content (already rotated into view space)
  return `<div class="mm"><svg viewBox="0 0 184 184">
    <defs><clipPath id="mmc"><circle cx="${cx}" cy="${cy}" r="${R}"/></clipPath>
      <radialGradient id="mmg"><stop offset="0" stop-color="#0b2236" stop-opacity=".85"/><stop offset="1" stop-color="#04101c" stop-opacity=".8"/></radialGradient></defs>
    <circle cx="${cx}" cy="${cy}" r="${R}" fill="url(#mmg)"/>
    <g clip-path="url(#mmc)">
      <g stroke="rgba(69,227,242,.07)">${Array.from({ length: 12 }, (_, i) => `<line x1="${i * 16}" y1="0" x2="${i * 16}" y2="184"/><line y1="${i * 16}" x1="0" y2="${i * 16}" x2="184"/>`).join('')}</g>
      <path d="M40 -10 C 60 40, 120 50, 100 92 S 70 150, 110 200" stroke="rgba(127,240,251,.16)" stroke-width="34" fill="none"/>
      <path d="M40 -10 C 60 40, 120 50, 100 92 S 70 150, 110 200" stroke="rgba(127,240,251,.35)" stroke-width="1" fill="none" stroke-dasharray="3 4"/>
      <path d="M76 40 L110 30" stroke="#ff4b5f" stroke-width="3"/>
      <path d="M86 70 L120 66" stroke="#ffb03a" stroke-width="3.5"/>
      <path d="M84 128 L116 134" stroke="#7ff0fb" stroke-width="3"/>
      <g fill="#ff4b5f">${[[92, 58], [98, 54], [104, 60], [88, 50], [110, 52], [96, 46], [80, 44], [102, 40], [70, 30], [118, 48]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="2.2"/>`).join('')}</g>
      <path d="M84 22 l7 -7 7 7 -7 7Z" fill="#ff3d7a" stroke="#ffd0dc" stroke-width="1"/>
      <g fill="#45e3f2"><rect x="74" y="78" width="5" height="5"/><rect x="112" y="84" width="5" height="5"/></g>
      <g fill="#7ff0fb"><path d="M120 100 l4 9 -4 -2 -4 2Z"/><path d="M70 108 l4 9 -4 -2 -4 2Z"/></g>
      <path d="M${cx} ${cy} L${cx - 44} ${cy - 76} A 88 88 0 0 1 ${cx + 44} ${cy - 76} Z" fill="rgba(178,247,255,.07)"/>
    </g>
    <circle cx="${cx}" cy="${cy}" r="${R}" fill="none" stroke="rgba(127,240,251,.55)" stroke-width="1.2"/>
    ${ticks}${letters}
    <path d="M${cx} ${cy - 8} l6 13 -6 -4 -6 4Z" fill="#f2feff" stroke="#03101a" stroke-width="1"/>
  </svg><span class="hdg">0${heading}° NE</span><span class="zoom">${key('M')}Wide</span></div>`;
}

export const wallet = ({ credits = '5,350', xp = '3,078', pc = '+35', px = '+12' } = {}) => `<div class="wal">
  <div class="w">${pc ? `<span class="pop c-credits">${pc}</span>` : ''}${cur('credits', credits)}</div>
  <div class="w">${px ? `<span class="pop c-xp">${px}</span>` : ''}${cur('xp', xp)}</div></div>`;

export const killfeed = () => `<div class="kf">
  <div class="k"><span class="who">You</span>${icon('crosshair')}<span class="vic">Ranger</span><span style="color:var(--c-warning);font-size:10px;letter-spacing:.14em">HEADSHOT</span><span class="rw">+18¢</span></div>
  <div class="k"><span class="who">MG Sentry</span>${icon('crosshair')}<span class="vic">Scrapper</span><span class="rw">+8¢</span></div>
  <div class="k" style="--kc:var(--holo-200)"><span class="who" style="color:#cfe">Bravo</span>${icon('crosshair')}<span class="vic">Wasp Drone</span></div>
  <div class="k old"><span class="who">You</span>${icon('crosshair')}<span class="vic">Scrapper</span><span class="rw">+8¢</span></div>
</div>`;

export const squad = () => `<div class="sq">
  <div class="hdr">${icon('users', '', 'width:12px;height:12px')}<span>Squad</span><b>K7Q4-XB</b><span style="margin-left:auto">${icon('wifi', '', 'width:11px;height:11px;display:inline;vertical-align:-1px')} 38 ms</span></div>
  <div class="m"><span class="ix">2</span><span class="n">Bravo</span><span class="s">82 · 41ms</span>${bar(0.82, { seg: 10, col: 'var(--c-friendly-2)' })}</div>
  <div class="m"><span class="ix">3</span><span class="n">Ghost-Lemon</span><span class="s">36 · 67ms</span>${bar(0.36, { seg: 10, col: 'var(--c-warning)' })}</div>
  <div class="m down"><span class="ix">4</span><span class="n">xX_Sarge_Xx</span><span class="s">DOWN · 6s</span>${bar(0, { seg: 10 })}</div>
</div>`;

export const toasts = () => `<div class="toasts">
  <div class="toast warn">${icon('triangle-alert')}<div>GATE 2 UNDER ATTACK<small>Titan is 40 m out. Fall back is not a plan.</small></div></div>
  <div class="toast">${icon('launcher')}<div>RL-8 HAMMER ACQUIRED<small>Press ${key('3', 'key--dark')} to equip</small></div></div>
</div>`;

export const crosshair = ({ hit = 'kill', stamina = 0.55, dmg = true } = {}) => `
  <div class="xh"><i class="t"></i><i class="b"></i><i class="l"></i><i class="r"></i><i class="d"></i></div>
  ${hit ? `<div class="hm ${hit}"><i></i><i></i><i></i><i></i></div>` : ''}
  ${stamina == null ? '' : `<div class="arcs"><svg viewBox="-70 -70 140 140">
    <path d="M -44.8 -30.2 A 54 54 0 0 0 -44.8 30.2" stroke="rgba(4,14,24,.55)" stroke-width="5" fill="none"/>
    <path d="M -44.8 30.2 A 54 54 0 0 1 ${(54 * Math.cos((146 + 68 * stamina) * Math.PI / 180)).toFixed(1)} ${(54 * Math.sin((146 + 68 * stamina) * Math.PI / 180)).toFixed(1)}" stroke="#ffb03a" stroke-width="3" fill="none" style="filter:drop-shadow(0 0 4px #ffb03a)"/>
    <text x="-60" y="44" font-family="Oxanium" font-size="8" font-weight="700" letter-spacing="1.5" fill="#ffb03a">TAC</text>
  </svg></div>`}
  ${dmg ? `<div class="dmgdir"><svg viewBox="-200 -200 400 400"><defs><linearGradient id="dd" x1="0" y1="1" x2="0" y2="0"><stop offset="0" stop-color="#ff4b5f" stop-opacity="0"/><stop offset="1" stop-color="#ff4b5f" stop-opacity=".9"/></linearGradient></defs>
    <g transform="rotate(-62)" opacity=".8"><path d="M -40 -165 A 170 170 0 0 1 40 -165 L 30 -146 A 150 150 0 0 0 -30 -146 Z" fill="url(#dd)" style="filter:drop-shadow(0 0 8px #ff4b5f)"/></g></svg></div>` : ''}`;

export function vitals({ hp = 87, max = 100, armor = 0.6, reinf = 3, reinfMax = 4 } = {}) {
  return `<div class="vit">
    <div class="top">
      <div class="hp">${icon('medic')}<b>${hp}</b><span>/ ${max}</span></div>
      <div class="reinf"><span class="label">Reinf.</span>${Array.from({ length: reinfMax }, (_, i) => icon('trooper', i < reinf ? '' : 'used')).join('')}</div>
    </div>
    ${bar(armor, { seg: 5, col: '#d5e2ef', cls: 'ar' })}
    ${bar(hp / max, { seg: 10, col: 'var(--c-friendly-2)', cls: 'hpb bar--slant', g: (hp + 8) / max })}
    <div class="sub"><span class="label">Armor 60 / 100</span><span class="label">Health</span></div>
  </div>`;
}

export function callinStrip({ credits = 5350, cds = { orbital_lance: [34, 0.42] } } = {}) {
  return `<div class="cis"><div class="row1">${key('Q')}<span class="label" style="color:var(--c-text-2)">Hold · call-ins</span></div><div class="slots">${LOADOUT8.map((id, i) => {
    const s = STRATS[id], cd = cds[id], poor = credits < s.cost;
    return `<span class="cs cat-${s.cat} ${poor ? 'poor' : ''}">${icon(s.icon)}${cd ? `<span class="cd" style="--p:${cd[1]}">${cd[0]}</span>` : ''}</span>`;
  }).join('')}</div></div>`;
}

export function weapon({ ammo = 24, mag = 32, reserve = 224, gren = 3 } = {}) {
  return `<div class="wpn">
    <div class="slots"><span class="on"><b>1</b>AR-7</span><span><b>2</b>P-9</span><span><b>3</b>RL-8 ${icon('launcher', '', 'width:12px;height:12px')}</span></div>
    <div class="nm"><span class="tag tag--muted">Auto</span>AR-7 Warden</div>
    <div class="am"><b>${ammo}</b><span>/ ${reserve}</span></div>
    <div class="mag">${Array.from({ length: mag }, (_, i) => `<i class="${i < ammo ? '' : 'x'}"></i>`).join('')}</div>
    <div class="gr">${Array.from({ length: 4 }, (_, i) => icon('grenade', i < gren ? '' : 'x')).join('')}${key('G')}</div>
  </div>`;
}

export const prompt = (k, text, small = '') => `<div class="prompt">${key(k)}<span>${text}</span>${small ? `<small>${small}</small>` : ''}</div>`;
