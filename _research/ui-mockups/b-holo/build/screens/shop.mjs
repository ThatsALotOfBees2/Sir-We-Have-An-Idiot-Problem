import { page, BG, icon, key, cur, pips } from '../lib.mjs';

export const MODAL_CSS = `
.modal { position: absolute; padding: 22px 26px; animation: holo-boot var(--dur-boot) var(--ease-out) both; }
.mh { display: flex; align-items: flex-start; gap: 16px; }
.mh .emb { width: 48px; height: 48px; display: grid; place-items: center; color: var(--holo-300); background: radial-gradient(circle, rgba(69,227,242,.25), rgba(4,14,24,.4) 70%); box-shadow: inset 0 0 0 1px var(--line-strong);
  clip-path: polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%); }
.mh .emb svg { width: 24px; height: 24px; }
.mh .sub { margin-top: 6px; }
.mh .bal { margin-left: auto; text-align: right; }
.mh .bal .label { display: block; margin-bottom: 6px; }
.mfootrow { display: flex; align-items: center; gap: 12px; }
.ghost-hud { position: absolute; inset: 0; opacity: .25; filter: blur(1px); pointer-events: none; }
`;

const CSS = MODAL_CSS + `
.shop { left: 96px; top: 70px; width: 1088px; height: 580px; }
.offers { display: grid; grid-template-columns: repeat(4, 1fr); gap: 14px; margin-top: 20px; }
.of { --c: 14px; position: relative; height: 340px; padding: 0; display: flex; flex-direction: column;
  --panel-line: linear-gradient(180deg, var(--rc), color-mix(in srgb, var(--rc) 25%, transparent) 40%, color-mix(in srgb, var(--rc) 45%, transparent)); }
.of .rh { height: 4px; background: var(--rc); box-shadow: 0 0 14px var(--rc); }
.of .bd { padding: 14px 18px 18px; display: flex; flex-direction: column; flex: 1; }
.of .ico { width: 72px; height: 72px; margin: 8px auto 10px; display: grid; place-items: center; color: var(--rc);
  background: radial-gradient(circle, color-mix(in srgb, var(--rc) 30%, transparent), transparent 68%); position: relative; }
.of .ico::before { content: ""; position: absolute; inset: 4px; border: 1px solid color-mix(in srgb, var(--rc) 55%, transparent); transform: rotate(45deg); }
.of .ico svg { width: 34px; height: 34px; filter: drop-shadow(0 0 8px var(--rc)); }
.of h3 { margin: 0; text-align: center; font: 700 19px/1.1 var(--font-display); letter-spacing: .06em; text-transform: uppercase; color: var(--c-text); }
.of p { margin: 8px 0 0; text-align: center; font: 500 14.5px/1.35 var(--font-body); color: var(--c-text-2); min-height: 40px; }
.of .nx { display: flex; justify-content: space-between; align-items: center; margin-top: auto; padding: 7px 10px; background: rgba(4,14,24,.5); }
.of .nx .v { white-space: nowrap; font: 600 12px/1 var(--font-display); letter-spacing: .04em; color: var(--holo-200); }
.of .stk { display: flex; justify-content: space-between; align-items: center; margin-top: 10px; }
.of .stk .pips i.on { background: var(--rc); box-shadow: 0 0 6px var(--rc); }
.of .btn { margin-top: 12px; }
.of.max { opacity: .72; }
.of.max .ico { filter: grayscale(.4); }
.of.short .btn .cur { color: var(--c-danger); }
.rar { display: flex; justify-content: space-between; align-items: center; }
.owned { display: flex; flex-wrap: wrap; gap: 6px; flex: 1; }
.owned .tag { height: 24px; font-size: 10px; }
.owned .tag b { color: var(--c-text); font-weight: 700; margin-left: 2px; }
`;

export default function () {
  const xp = 186;
  const offers = [
    { r: 'epic', ico: 'zap', n: 'Tesla Coils', d: '10% of hits arc lightning to 2 nearby robots.', own: 1, max: 2, cost: 246, delta: '10% → 20% chance' },
    { r: 'rare', ico: 'target', n: 'Headhunter', d: '+50% headshot damage.', own: 2, max: 3, cost: 138, delta: '+100% → +150%' },
    { r: 'common', ico: 'bullet', n: 'Hollow Points', d: '+12% weapon damage.', own: 5, max: 5, cost: 0, delta: '+60% damage' },
    { r: 'common', ico: 'ammo', n: 'Bandolier', d: '+40% reserve ammo and +1 grenade capacity.', own: 0, max: 3, cost: 40, delta: '0 → +40% reserve' },
  ];
  const col = { common: 'var(--c-common)', rare: 'var(--c-rare)', epic: 'var(--c-epic)' };
  const cards = offers.map((o) => {
    const max = o.own >= o.max, short = !max && xp < o.cost;
    return `<div class="panel of ${max ? 'max' : ''} ${short ? 'short' : ''}" style="--rc:${col[o.r]}">
      <div class="rh"></div>
      <div class="bd">
        <div class="rar"><span class="tag tag--${o.r}">${o.r}</span>${o.r === 'epic' ? '<span class="label" style="color:var(--c-epic)">New offer</span>' : ''}</div>
        <div class="ico">${icon(o.ico)}</div>
        <h3>${o.n}</h3><p>${o.d}</p>
        <div class="nx"><span class="label">${max ? 'Total' : 'Next'}</span><span class="v">${o.delta}</span></div>
        <div class="stk"><span class="label">Stacks</span><span class="row" style="gap:8px">${pips(o.max, o.own)}<span class="num" style="font-size:13px;color:var(--c-text-2)">${o.own}/${o.max}</span></span></div>
        ${max ? `<span class="btn is-disabled btn--block">${icon('check', '', 'width:14px;height:14px')} Maxed out</span>`
          : short ? `<span class="btn is-disabled btn--block">Need ${o.cost - xp} more<span class="sep"></span>${cur('xp', o.cost, 'cur--sm')}</span>`
          : `<span class="btn btn--xp btn--block ${o.n === 'Headhunter' ? 'is-hover' : ''}" ${o.n === 'Headhunter' ? 'style="--btn-fill:rgba(70,56,150,.8);--btn-line:#c9bfff;box-shadow:inset 0 0 0 1px #c9bfff,0 0 20px rgba(165,148,255,.45)"' : ''}>Buy<span class="sep"></span>${cur('xp', o.cost, 'cur--sm')}</span>`}
      </div></div>`;
  }).join('');
  const owned = [['Hollow Points', 5, 'common'], ['Headhunter', 2, 'rare'], ['Volatile Rounds', 1, 'epic'], ['Tesla Coils', 1, 'epic'], ['Second Wind', 1, 'epic'], ['Adamant Core', 1, 'epic'], ['Servo Boots', 2, 'common']];
  const body = `
  <section class="panel panel--lg ticks modal shop">
    <div class="mh">
      <span class="emb">${icon('cpu')}</span>
      <div><span class="label label--holo">Upgrade terminal · Gate 3 · team-shared</span><h1 class="title" style="margin-top:6px">Field modifiers</h1>
        <p class="sub">Modifiers last for this run. Every purchase raises that modifier's price by 12%.</p></div>
      <div class="bal"><span class="label">Squad XP</span>${cur('xp', xp, 'cur--lg')}</div>
    </div>
    <div class="offers">${cards}</div>
    <div class="mfootrow" style="margin-top:18px">
      <span class="btn btn--xp">${icon('reroll', '', 'width:16px;height:16px')} Reroll<span class="sep"></span>${cur('xp', 25, 'cur--sm')}</span>
      <div class="owned"><span class="label" style="align-self:center;margin:0 4px 0 10px">Owned</span>${owned.map(([n, k, r]) => `<span class="tag tag--${r}">${n}${k > 1 ? `<b>×${k}</b>` : ''}</span>`).join('')}</div>
      <span class="btn">${key('Esc')} Close</span>
    </div>
  </section>`;
  return { file: 'shop.html', html: page({ title: 'Upgrade terminal', body, css: CSS, bg: BG.modal }) };
}
