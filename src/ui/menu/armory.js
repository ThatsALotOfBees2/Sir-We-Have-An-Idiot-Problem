// Armory: permanent unlocks with Silver. Tabs weapons / call-ins / maps, grid + detail.
import { WEAPONS } from '../../data/weapons.js';
import { STRATAGEMS } from '../../data/stratagems.js';
import { MAPS } from '../../data/maps.js';
import { purchase, saveProfile } from '../../core/save.js';
import { ico, codeTiles, stratIcon } from '../icons.js';
import { esc, fmt, weaponImg, mapBg, silver, credits, catOf, diffPips, head } from './common.js';
import { weaponStats } from './loadout.js';

/** Human fire-mode label (burst size, bolt action, spin-up, charge release). */
function fireModeLabel(w) {
  const m = w.fireMode || '—';
  if (m === 'burst') return `burst ×${w.burst?.count || 3}`;
  if (w.action === 'bolt') return 'bolt action';
  if (w.spinUp) return 'auto · spin-up';
  if (m === 'charge' && w.chargeRelease === 'partial') return 'charge (partial release)';
  if (m === 'beam') return w.usesHeat ? 'beam · heat' : 'beam';
  return w.usesHeat ? `${m} · heat` : m;
}

const TABS = [['weapons', 'Weapons', 'crosshair'], ['stratagems', 'Call-ins', 'signal'], ['maps', 'Battlefields', 'map-pin']];

function items(kind) {
  if (kind === 'weapons') return Object.values(WEAPONS).filter((w) => w.purchasable !== false && w.slot !== 'support');
  if (kind === 'stratagems') return Object.values(STRATAGEMS);
  return Object.values(MAPS);
}

export function screenArmory(menu, main) {
  const p = menu.profile;
  let filter = 'all';
  const render = () => {
    const kind = menu.armoryTab;
    const all = items(kind);
    const owned = (it) => p.unlocked[kind].includes(it.id);
    const list = all.filter((it) => filter === 'all' || (filter === 'locked' ? !owned(it) : owned(it)))
      .sort((a, b) => (owned(a) - owned(b)) || ((a.silverCost || 0) - (b.silverCost || 0)));
    if (!menu.armSel || !all.some((x) => x.id === menu.armSel)) menu.armSel = (list.find((x) => !owned(x)) || list[0] || all[0])?.id;
    const sel = all.find((x) => x.id === menu.armSel);
    const lockedN = all.filter((x) => !owned(x)).length;
    main.innerHTML = `
      ${head('Armory · permanent unlocks', 'Armory', 'Silver comes from every run, won or lost. Spend it here. Refunds are not a thing the army does.')}
      <div class="arm">
        <div class="arm-list">
          <div class="row" style="border-bottom:1px solid var(--line-1)">
            <div class="tabs">${TABS.map(([k, t, i]) => `<button class="tab ${k === kind ? 'on' : ''}" data-tab="${k}">${ico(i)}${t}</button>`).join('')}</div>
          </div>
          <div class="row" style="margin-top:10px">
            <span class="label">${all.length - lockedN} owned · ${lockedN} locked</span><span class="spacer"></span>
            <div class="seg">${[['all', 'All'], ['locked', 'Locked'], ['owned', 'Owned']].map(([k, t]) => `<button data-f="${k}" class="${filter === k ? 'on' : ''}">${t}</button>`).join('')}</div>
          </div>
          <div class="arm-grid">${list.map((it) => card(kind, it, owned(it), p.silver)).join('') || '<div class="label" style="padding:12px">Nothing to show.</div>'}</div>
        </div>
        ${sel ? detail(kind, sel, owned(sel), p) : '<div></div>'}
      </div>`;
    main.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { menu.armoryTab = b.dataset.tab; menu.armSel = null; menu.audio?.play('ui_click'); render(); }));
    main.querySelectorAll('[data-f]').forEach((b) => b.addEventListener('click', () => { filter = b.dataset.f; menu.audio?.play('ui_click'); render(); }));
    main.querySelectorAll('[data-it]').forEach((b) => b.addEventListener('click', () => { menu.armSel = b.dataset.it; menu.audio?.play('ui_click'); render(); }));
    main.querySelector('[data-buy]')?.addEventListener('click', buy);
    main.querySelector('[data-equip]')?.addEventListener('click', () => equip(kind, sel));
  };
  const buy = () => {
    const kind = menu.armoryTab, id = menu.armSel;
    if (purchase(kind, id)) {
      menu.audio?.play('purchase');
      if (kind === 'maps') p.loadout.map = id;
      saveProfile(); menu.refreshChrome(); render();
    } else menu.audio?.play('ui_error');
  };
  const equip = (kind, it) => {
    const l = p.loadout;
    if (kind === 'weapons') l[it.slot] = it.id;
    else if (kind === 'maps') { l.map = it.id; menu.viewMap = it.id; }
    else if (!l.stratagems.includes(it.id) && l.stratagems.length < 8) l.stratagems.push(it.id);
    saveProfile(); menu.audio?.play('equip');
    menu._go(kind === 'maps' ? 'deploy' : 'loadout');
  };
  render();
  return null;
}

function thumb(kind, it) {
  if (kind === 'weapons') return `<span class="thumb">${weaponImg(it.id)}</span>`;
  if (kind === 'maps') return `<span class="thumb" style="${mapBg(it)}"></span>`;
  return `<span class="thumb ${catOf(it)}">${ico(stratIcon(it))}</span>`;
}
function card(kind, it, own, have) {
  const meta = kind === 'weapons' ? `${it.class} · ${it.slot === 'secondary' ? 'sidearm' : 'primary'}` : kind === 'maps' ? `${it.rounds} rounds · ×${it.silverMult} silver` : `${it.category} · ${fmt(it.creditCost)} cr`;
  const afford = have >= (it.silverCost || 0);
  return `<button class="ai ${own ? 'owned' : ''}" data-it="${it.id}">${thumb(kind, it)}
    <span class="grow" style="min-width:0"><div class="nm">${esc(it.name)}</div><div class="meta">${esc(meta)}</div>
    <div class="price">${own ? `${ico('check', 'i--s')} Owned` : `${silver(it.silverCost, afford ? '' : 'short')}`}</div></span></button>`;
}
function detail(kind, it, own, p) {
  const afford = p.silver >= (it.silverCost || 0);
  let hero, body;
  if (kind === 'weapons') {
    hero = `<div class="hero">${weaponImg(it.id)}</div>`;
    body = weaponStats(it, Object.values(WEAPONS).filter((w) => w.slot === it.slot))
      + `<div class="statl"><span>Class</span><span>${esc(it.class)}</span><span>Fire mode</span><span>${esc(fireModeLabel(it))}</span><span>Damage type</span><span>${esc(it.damageType || '—')}</span><span>Reload</span><span>${it.reloadTime ? it.reloadTime + ' s' : it.usesHeat ? 'heat sink' : '—'}</span>${it.traits?.length ? `<span>Traits</span><span>${it.traits.map(esc).join(' · ')}</span>` : ''}</div>`;
  } else if (kind === 'maps') {
    hero = `<div class="hero" style="${mapBg(it)}"></div>`;
    body = `<div class="statl"><span>Difficulty</span><span>${diffPips(it.difficulty)}</span><span>Rounds</span><span>${it.rounds}</span><span>Silver multiplier</span><span>×${(+it.silverMult).toFixed(2)}</span><span>Personal best</span><span>${p.stats.bestRound?.[it.id] ? 'Round ' + p.stats.bestRound[it.id] : '—'}</span></div>`;
  } else {
    hero = `<div class="hero ${catOf(it)}">${ico(stratIcon(it))}</div>`;
    body = `<div class="row" style="justify-content:space-between"><span class="label">Code</span>${codeTiles(it.code, 0, 'code--l')}</div>
      <div class="statl"><span>Category</span><span class="${catOf(it)}">${esc(it.category)}</span><span>Credits per call</span><span>${credits(it.creditCost)}</span><span>Cooldown</span><span>${it.cooldown} s</span><span>Call-in delay</span><span>${it.callInDelay ?? '—'} s</span></div>`;
  }
  const inLoadout = kind === 'weapons' ? [p.loadout.primary, p.loadout.secondary].includes(it.id) : kind === 'maps' ? p.loadout.map === it.id : p.loadout.stratagems.includes(it.id);
  const act = own
    ? `<button class="btn" data-equip ${inLoadout ? 'disabled' : ''}>${inLoadout ? `${ico('check', 'i--s')}Equipped` : kind === 'maps' ? 'Select battlefield' : 'Equip'}</button>`
    : `<button class="btn ${afford ? 'primary' : ''}" data-buy ${afford ? '' : 'disabled'}>${afford ? `Unlock · ${fmt(it.silverCost)}` : `Need ${fmt(it.silverCost - p.silver)} more silver`}</button>`;
  return `<aside class="glass arm-detail">
    ${hero}
    <div class="row"><span class="label">${kind === 'weapons' ? 'Weapon' : kind === 'maps' ? 'Battlefield' : 'Call-in'}</span><span class="spacer"></span>${own ? `<span class="badge success">${ico('check', 'i--s')}Owned</span>` : `<span class="badge muted">${ico('lock', 'i--s')}${fmt(it.silverCost)}</span>`}</div>
    <div class="nm">${esc(it.name)}</div>
    <p class="desc">${esc(it.desc || '')}</p>
    ${body}
    <span class="spacer"></span>
    ${act}
  </aside>`;
}
