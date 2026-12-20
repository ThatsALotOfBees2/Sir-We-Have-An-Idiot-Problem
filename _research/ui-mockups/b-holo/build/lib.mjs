import { icon } from './icons.mjs';
import { STRATS } from './data.mjs';
export { icon };

export const page = ({ title, body, css = '', cls = '', bg = '' }) => `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><title>${title} — Holo Command</title>
<meta name="viewport" content="width=1280">
<link rel="stylesheet" href="tokens.css"><link rel="stylesheet" href="components.css">
<style>${css}</style></head>
<body><main class="screen ${cls}">${bg}${body}<div class="scan"></div></main></body></html>
`;

export const BG = {
  menu: '<div class="bg bg--menu"><img src="img/menu_backdrop.jpg" alt=""></div>',
  scene: '<div class="bg bg--scene"><img src="img/scene_hud.jpg" alt=""></div>',
  modal: '<div class="bg bg--modal"><img src="img/scene_modal.jpg" alt=""></div>',
};

const DIR = { U: 0, R: 90, D: 180, L: 270 };
/** arrow code; lit = number of entered arrows; state: 'match' | 'miss' | '' */
export function code(seq, { lit = 0, size = '', miss = false, next = false } = {}) {
  return `<span class="code ${size ? 'code--' + size : ''}">${[...seq].map((c, i) => {
    const cls = i < lit ? 'on' : next && i === lit ? 'next' : miss ? 'miss' : '';
    return `<span class="arw ${cls}">${icon('tri', '', `transform:rotate(${DIR[c]}deg)`)}</span>`;
  }).join('')}</span>`;
}
export const key = (k, cls = '') => `<span class="key ${cls}">${k}</span>`;
export const cur = (kind, n, cls = '') => `<span class="cur cur--${kind} ${cls}">${icon(kind)}${n}</span>`;
export const fmt = (n) => n.toLocaleString('en-US');
export const pips = (n, on, cls = '', nextAt = -1, color = '') => `<span class="pips ${cls}" ${color ? `style="--pip:${color}"` : ''}>${Array.from({ length: n }, (_, i) => `<i class="${i < on ? 'on' : i === nextAt ? 'next' : ''}"></i>`).join('')}</span>`;
export const bar = (v, { col = '', seg = 0, cls = '', g = 0, style = '' } = {}) => `<div class="bar ${seg ? 'bar--seg' : ''} ${cls}" style="--v:${v};${col ? `--col:${col};` : ''}${seg ? `--seg:${seg};` : ''}${g ? `--g:${g};` : ''}${style}">${g ? '<b></b>' : ''}<i></i></div>`;
export const stratTile = (id, cls = '') => { const s = STRATS[id]; return `<span class="icon-tile cat-${s.cat} ${cls}">${icon(s.icon)}</span>`; };

export const NAV = [['deploy', 'Deploy'], ['loadout', 'Loadout'], ['armory', 'Armory'], ['coop', 'Co-op'], ['bestiary', 'Bestiary'], ['settings', 'Settings']];
export function header(active, { silver = 2450 } = {}) {
  return `<header class="mhead">
    <div class="logo">${icon('logo', 'mark')}<div class="wm">Sir, we have an<br><em>idiot</em> problem</div></div>
    <nav class="mnav">${NAV.map(([k, l], i) => `<a class="${k === active ? 'on' : ''}"><small>0${i + 1}</small>${l}${k === 'coop' ? ' <span class="tag tag--success" style="height:16px;padding:0 5px">2/4</span>' : ''}</a>`).join('')}</nav>
    <div class="grow"></div>
    <div class="wallet"><span class="label">Silver</span>${cur('silver', fmt(silver))}</div>
    <div class="profile"><span class="avatar">${icon('user')}</span><div><div class="nm">Trooper-07</div><div class="rk">Lance Corporal</div></div></div>
  </header>`;
}
export function footer(items, right = '') {
  return `<footer class="mfoot">${items.map(([k, l]) => `<span class="hint">${k.split('+').map((x) => key(x)).join('')}${l}</span>`).join('')}<div class="grow"></div>${right || '<span class="ver">Build 0.9.4 · Holo Command UI</span>'}</footer>`;
}
