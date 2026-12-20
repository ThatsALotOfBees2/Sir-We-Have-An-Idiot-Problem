// Loadout screen: primary + sidearm cards (with a picker), 8 call-in slots and a
// data-driven call-in armory (any number of STRATAGEMS entries; filter + scroll).
import { WEAPONS } from '../../data/weapons.js';
import { STRATAGEMS, STRATAGEM_IDS, LOADOUT_SLOTS } from '../../data/stratagems.js';
import { saveProfile } from '../../core/save.js';
import { ico, codeTiles, stratIcon } from '../icons.js';
import { esc, fmt, weaponImg, silver, credits, catOf, sect, head } from './common.js';

const STAT_KEYS = [['Damage', (w) => w.damage * (w.pellets || 1)], ['RPM', (w) => Math.round((w.fireRate || 0) * 60 * (w.fireMode === 'burst' ? w.burst?.count || 3 : 1))], ['Mag', (w) => w.magSize || 0], ['Range', (w) => w.range || 0]];

export function weaponStats(w, pool) {
  return `<div class="wstats">${STAT_KEYS.map(([l, f]) => {
    const max = Math.max(1, ...pool.map(f)), v = f(w);
    return `<span class="label">${l}</span><span class="bar"><i style="width:${Math.round((v / max) * 100)}%"></i></span><span class="v">${l === 'Damage' && w.pellets > 1 ? `${w.damage}×${w.pellets}` : fmt(v) || '∞'}</span>`;
  }).join('')}</div>`;
}

export function screenLoadout(menu, main) {
  const p = menu.profile, l = p.loadout;
  let msg = '';
  const weaponsOf = (slot) => Object.values(WEAPONS).filter((w) => w.slot === slot);

  const render = () => {
    const pw = WEAPONS[l.primary], sw = WEAPONS[l.secondary];
    const cat = menu.loCat;
    const ownedN = STRATAGEM_IDS.filter((id) => p.unlocked.stratagems.includes(id)).length;
    const list = STRATAGEM_IDS.filter((id) => {
      const d = STRATAGEMS[id];
      if (cat === 'owned') return p.unlocked.stratagems.includes(id);
      return cat === 'all' || catOf(d) === cat;
    });
    const firstEmpty = l.stratagems.length;
    main.innerHTML = `
      ${head('Loadout · persists between runs', 'Loadout', 'Locked gear is bought in the Armory with Silver. Call-in codes are fixed — learn them.')}
      <div class="lo-grid">
        <div class="lo-col">
          <section class="glass wcard" data-pick="primary">
            <div class="label">Primary · ${esc(pw.class)}</div>
            <button class="btn small chg" data-pick="primary">${ico('refresh-cw', 'i--s')}Change</button>
            <div class="img">${weaponImg(pw.id)}</div>
            <div class="wn">${esc(pw.name)}</div>
            ${weaponStats(pw, weaponsOf('primary'))}
          </section>
          <section class="glass wcard side">
            <div class="img">${weaponImg(sw.id)}</div>
            <div class="grow"><div class="label">Sidearm · ${esc(sw.class)}</div><div class="wn" style="font-size:20px">${esc(sw.name)}</div>
              <div class="label" style="margin-top:4px;color:var(--fg-2)">${sw.damage}${sw.pellets > 1 ? '×' + sw.pellets : ''} dmg · ${Math.round(sw.fireRate * 60)} rpm</div></div>
            <button class="btn small" data-pick="secondary" title="Change sidearm">${ico('refresh-cw', 'i--s')}</button>
          </section>
        </div>
        <div class="lo-col">
          ${sect('Call-in slots', `${l.stratagems.length} / ${LOADOUT_SLOTS} equipped`)}
          <div class="slots8">
            ${Array.from({ length: LOADOUT_SLOTS }, (_, i) => {
              const id = l.stratagems[i], d = STRATAGEMS[id];
              if (!d) {
                return i === firstEmpty
                  ? `<div class="slot empty next"><span class="ix">${i + 1}</span><div><div class="t-signal">${ico('plus', 'i--s')} Choose a call-in</div><div style="margin-top:4px">Pick from the armory below</div></div></div>`
                  : `<div class="slot empty"><span class="ix">${i + 1}</span>Empty slot</div>`;
              }
              return `<button class="slot" data-rm="${id}" title="Unequip">
                <span class="ix">${i + 1}</span><span class="ico ${catOf(d)}">${ico(stratIcon(d))}</span>
                <span class="grow"><div class="row" style="gap:8px"><span class="nm">${esc(d.name)}</span><span class="spacer"></span>${credits(d.creditCost)}</div>
                <div class="meta">${codeTiles(d.code, 0, 'code--s')}<span class="spacer"></span><span class="label">${d.cooldown}s</span></div></span>
                <span class="x">${ico('x', 'i--s')}</span></button>`;
            }).join('')}
          </div>
          <div class="lo-msg note ${msg ? 'warn' : ''}" style="${msg ? '' : 'display:none'}">${esc(msg)}</div>
        </div>
        <div class="lo-arm">
          <div class="row" style="gap:12px">
            <div class="sect grow"><span class="label">Call-in armory</span><span class="rule"></span></div>
            <div class="seg">${[['all', 'All'], ['offense', 'Offense'], ['defense', 'Defense'], ['supply', 'Supply'], ['owned', 'Owned']].map(([k, t]) => `<button data-cat="${k}" class="${cat === k ? 'on' : ''}">${t}</button>`).join('')}</div>
            <span class="label">${ownedN} owned · ${STRATAGEM_IDS.length - ownedN} locked</span>
          </div>
          <div class="cgrid">
            ${list.map((id) => {
              const d = STRATAGEMS[id], own = p.unlocked.stratagems.includes(id), slot = l.stratagems.indexOf(id);
              return `<button class="cc ${own ? '' : 'locked'} ${slot >= 0 ? 'on' : ''}" data-cc="${id}" title="${esc(d.desc || '')}">
                <span class="${catOf(d)}">${ico(stratIcon(d))}</span>
                <span class="grow" style="min-width:0"><div class="nm">${esc(d.name)}</div>
                <div class="meta">${own ? codeTiles(d.code, 0, 'code--s') : `${ico('lock', 'i--s')}${silver(d.silverCost)}`}</div></span>
                ${slot >= 0 ? `<span class="slotno">${slot + 1}</span>` : ''}</button>`;
            }).join('') || '<div class="label" style="padding:12px">Nothing here yet.</div>'}
          </div>
        </div>
        ${menu.loPicker ? picker(menu.loPicker) : ''}
      </div>`;
    main.querySelectorAll('[data-pick]').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); menu.loPicker = b.dataset.pick; menu.audio?.play('ui_click'); render(); }));
    main.querySelectorAll('[data-rm]').forEach((b) => b.addEventListener('click', () => { l.stratagems = l.stratagems.filter((x) => x !== b.dataset.rm); msg = ''; saveProfile(); menu.audio?.play('ui_back'); render(); }));
    main.querySelectorAll('[data-cat]').forEach((b) => b.addEventListener('click', () => { menu.loCat = b.dataset.cat; menu.audio?.play('ui_click'); render(); }));
    main.querySelectorAll('[data-cc]').forEach((b) => b.addEventListener('click', () => toggle(b.dataset.cc)));
    main.querySelectorAll('[data-wopt]').forEach((b) => b.addEventListener('click', () => pickWeapon(b.dataset.wopt)));
    main.querySelector('[data-close]')?.addEventListener('click', () => { menu.loPicker = null; render(); });
    const cg = main.querySelector('.cgrid'); if (cg && menu._cgScroll) cg.scrollTop = menu._cgScroll;
    cg?.addEventListener('scroll', () => { menu._cgScroll = cg.scrollTop; });
  };

  const picker = (slot) => {
    const cur = l[slot];
    return `<section class="glass glass--strong picker">
      <div class="row"><div><div class="label">${slot === 'primary' ? 'Primary weapon' : 'Sidearm'}</div><div class="h3" style="margin-top:4px">Choose your ${slot === 'primary' ? 'rifle' : 'backup plan'}</div></div>
        <span class="spacer"></span><button class="btn small" data-close>${ico('x', 'i--s')}Close <span class="key">Esc</span></button></div>
      <div class="wlist">${weaponsOf(slot).map((w) => {
        const own = p.unlocked.weapons.includes(w.id);
        return `<button class="wopt ${w.id === cur ? 'on' : ''} ${own ? '' : 'locked'}" data-wopt="${w.id}">
          ${weaponImg(w.id)}<div class="nm">${esc(w.name)}</div>
          <div class="meta">${own ? `${esc(w.class)} · ${w.damage}${w.pellets > 1 ? '×' + w.pellets : ''} dmg · ${Math.round(w.fireRate * 60)} rpm` : `${ico('lock', 'i--s')} ${fmt(w.silverCost)} silver — in the Armory`}</div></button>`;
      }).join('')}</div></section>`;
  };

  const pickWeapon = (id) => {
    const w = WEAPONS[id];
    if (!p.unlocked.weapons.includes(id)) { menu.armoryTab = 'weapons'; menu.armSel = id; menu._go('armory'); return; }
    l[w.slot] = id; menu.loPicker = null; saveProfile(); menu.audio?.play('equip'); render();
  };
  const toggle = (id) => {
    if (!p.unlocked.stratagems.includes(id)) { menu.armoryTab = 'stratagems'; menu.armSel = id; menu._go('armory'); return; }
    if (l.stratagems.includes(id)) { l.stratagems = l.stratagems.filter((x) => x !== id); msg = ''; menu.audio?.play('ui_back'); }
    else if (l.stratagems.length < LOADOUT_SLOTS) { l.stratagems.push(id); msg = ''; menu.audio?.play('ui_click'); }
    else { msg = `All ${LOADOUT_SLOTS} slots are full. Unequip one first — command frowns on overpacking.`; menu.audio?.play('ui_error'); }
    saveProfile(); render();
  };
  render();
  return {
    key(e) {
      if (e.key === 'Escape' && menu.loPicker) { menu.loPicker = null; render(); return true; }
      return false;
    },
  };
}
