// Shared helpers for the main-menu screens (Tactical Glass).
import { ico, stratIcon } from '../icons.js';
import { STRATAGEMS } from '../../data/stratagems.js';

export const BASE = (import.meta.env && import.meta.env.BASE_URL) || './';
export const asset = (p) => BASE + p;
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const fmt = (n) => Math.round(+n || 0).toLocaleString('en-US');
export const pad2 = (n) => String(n).padStart(2, '0');

/** Map thumbnail (public/ui/maps/<id>.jpg); unknown maps fall back to their sky gradient. */
const MAP_IMG = new Set(['rust_canyon', 'frost_relay', 'neon_district', 'ironworks', 'verdant_dam']);
export function mapBg(m) {
  if (MAP_IMG.has(m.id)) return `background-image:url('${asset(`ui/maps/${m.id}.jpg`)}')`;
  const hx = (n) => '#' + (n >>> 0).toString(16).padStart(6, '0');
  const sky = m.theme?.sky || [0x223344, 0x445566];
  return `background-image:linear-gradient(180deg, ${hx(sky[0])}, ${hx(sky[1])} 60%, ${hx(m.theme?.fog ?? 0x222222)})`;
}
export const mapImgUrl = (id) => (MAP_IMG.has(id) ? asset(`ui/maps/${id}.jpg`) : null);

/** Weapon thumbnail (public/ui/weapons/<id>.png) with an icon fallback for new weapons. */
import { ARMORY_WEAPONS } from '../../data/armory.js';
const WEP_IMG = new Set([...Object.keys(ARMORY_WEAPONS), 'ar_warden', 'arc_tesla', 'dmr_longbow', 'gl_thumper', 'lmg_bulwark', 'mp_stinger', 'p_sidekick', 'plasma_ember', 'rail_lance', 'rv_magnum', 'sg_breaker', 'sg_sawedoff', 'smg_hornet']);
export function weaponImg(id, cls = '') {
  if (WEP_IMG.has(id)) return `<img class="wimg ${cls}" src="${asset(`ui/weapons/${id}.png`)}" alt="" draggable="false">`;
  return ico('crosshair', 'i--l');
}

/** Difficulty pips (neutral, never the accent). */
export const diffPips = (d, n = 5) => `<span class="diff">${Array.from({ length: n }, (_, i) => `<i class="${i < d ? 'on' : ''}"></i>`).join('')}</span>`;
/** Threat pips (hostile). */
export const threatPips = (t, n = 5) => `<span class="threat">${Array.from({ length: n }, (_, i) => `<i class="${i < t ? 'on' : ''}"></i>`).join('')}</span>`;

export const silver = (n, cls = '') => `<span class="cur cur--silver ${cls}">${ico('silver')}${fmt(n)}</span>`;
export const credits = (n, cls = '') => `<span class="cur cur--cr ${cls}">${ico('cr')}${fmt(n)}</span>`;

export const catOf = (def) => (['offense', 'defense', 'supply'].includes(def?.category) ? def.category : 'defense');
/** Small call-in icon tile (.ci). */
export const ciTile = (id) => {
  const d = STRATAGEMS[id];
  return d ? `<span class="ci ${catOf(d)}" title="${esc(d.name)}">${ico(stratIcon(d))}</span>` : '<span class="ci empty"></span>';
};

/** Section head: ▪ LABEL ———— meta */
export const sect = (label, meta = '') => `<div class="sect"><span class="label">${label}</span><span class="rule"></span>${meta ? `<span class="label">${meta}</span>` : ''}</div>`;

/** Screen head (eyebrow + title + subline). */
export const head = (eyebrow, title, sub = '') => `<div class="scr-head"><div class="label">${eyebrow}</div><div class="ttl">${title}</div>${sub ? `<div class="sub">${sub}</div>` : ''}</div>`;

/** Element from an HTML string. */
export const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
