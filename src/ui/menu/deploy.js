// Deploy screen: battlefield strip + detail, loadout summary bar, big Deploy button.
import { MAPS, MAP_IDS } from '../../data/maps.js';
import { WEAPONS } from '../../data/weapons.js';
import { ENEMIES } from '../../data/enemies.js';
import { LOADOUT_SLOTS } from '../../data/stratagems.js';
import { BALANCE } from '../../data/balance.js';
import { purchase, saveProfile } from '../../core/save.js';
import { ico } from '../icons.js';
import { esc, fmt, pad2, mapBg, weaponImg, diffPips, silver, ciTile, sect } from './common.js';

const bossLine = (m) => {
  const every = BALANCE.bossEvery || 10, out = [];
  const nm = (id) => ENEMIES[id]?.name || id;
  for (let r = every; r <= m.rounds; r += every) {
    const b = r >= 20 && r === m.rounds ? `${nm('titan')} + ${nm('overseer')}` : r >= 20 ? nm('overseer') : nm('titan');
    out.push(`R${r} · ${b}`);
  }
  return out;
};

export function screenDeploy(menu, main) {
  const p = menu.profile, l = p.loadout;
  if (!menu.viewMap || !MAPS[menu.viewMap]) menu.viewMap = l.map;
  const ids = MAP_IDS;

  const render = () => {
    const vm = MAPS[menu.viewMap], owned = p.unlocked.maps.includes(vm.id), idx = ids.indexOf(vm.id);
    const best = p.stats.bestRound?.[vm.id] || 0;
    const s = menu.lastSummary;
    const filled = l.stratagems.length;
    const canAfford = p.silver >= (vm.silverCost || 0);
    main.innerHTML = `
      ${s ? `<section class="glass glass--strong dep-last">
        <span class="stamp ${s.won ? 't-success' : 't-danger'}">${s.won ? 'Line held' : 'Line broken'}</span>
        <div class="grow"><div class="label">Last op · ${esc(s.mapName)}</div>
          <div class="v">${s.roundsCleared}/${s.totalRounds} rounds · ${fmt(s.kills)} kills</div></div>
        <div style="text-align:right"><div class="label">Silver</div><div class="v"><span class="cur cur--silver">${ico('silver')}+${fmt(s.silver)}</span></div></div>
      </section>` : ''}
      <section class="glass dep-detail">
        <div class="row"><span class="label">Battlefield ${pad2(idx + 1)} / ${pad2(ids.length)}</span><span class="grow"></span>
          ${owned ? `<span class="badge success">${ico('check', 'i--s')}Unlocked</span>` : `<span class="badge muted">${ico('lock', 'i--s')}Locked</span>`}</div>
        <div class="ttl">${esc(vm.name)}</div>
        <p class="desc">${esc(vm.desc || '')}</p>
        <div class="kv">
          <div><div class="label">Difficulty</div><div class="v">${diffPips(vm.difficulty)}</div></div>
          <div><div class="label">Rounds</div><div class="num v">${vm.rounds}</div></div>
          <div><div class="label">Silver rate</div><div class="num v t-silver">×${(+vm.silverMult || 1).toFixed(2)}</div></div>
          <div><div class="label">Personal best</div><div class="num v">${best ? `Round ${best}` : owned ? 'No record' : '—'}</div></div>
        </div>
        <div class="chips">${bossLine(vm).map((b) => `<span class="badge muted">${esc(b)}</span>`).join('')}</div>
      </section>
      <section class="dep-strip">
        ${sect('Select battlefield', '<span class="key">A</span> <span class="key">D</span>&nbsp; browse')}
        <div class="maps" style="${ids.length > 5 ? `grid-template-columns:repeat(${ids.length}, 168px);overflow-x:auto` : ''}">
          ${ids.map((id, i) => {
            const m = MAPS[id], own = p.unlocked.maps.includes(id);
            return `<button class="mapc ${own ? '' : 'locked'} ${id === vm.id ? 'on' : ''}" data-map="${id}" style="${mapBg(m)}">
              <span class="ix">${pad2(i + 1)}</span><span class="mult t-silver">×${+m.silverMult || 1}</span>
              ${own ? '' : `<span class="lk">${ico('lock', 'i--m')}${silver(m.silverCost)}</span>`}
              <span class="nm">${esc(m.name)}</span>
              <span class="ft">${diffPips(m.difficulty)}<span class="label">${m.rounds} rds</span></span>
            </button>`;
          }).join('')}
        </div>
      </section>
      <section class="dep-bar">
        <div class="glass glass--strong dep-lo">
          <div><div class="label">Primary</div><div class="wn">${weaponImg(l.primary)}${esc(WEAPONS[l.primary]?.name || '?')}</div></div>
          <div><div class="label">Sidearm</div><div class="wn">${weaponImg(l.secondary)}${esc(WEAPONS[l.secondary]?.name || '?')}</div></div>
          <div data-edit style="cursor:pointer" title="Edit loadout"><div class="label">Call-ins · ${filled}/${LOADOUT_SLOTS} &nbsp;<span style="color:var(--fg-2)">[L] Edit</span></div>
            <div class="cis">${Array.from({ length: LOADOUT_SLOTS }, (_, i) => ciTile(l.stratagems[i])).join('')}</div></div>
        </div>
        ${owned
          ? `<button class="btn primary deploy-btn deploy"><span class="big">Deploy</span><span class="sub">${esc(vm.name)} · Solo · <span class="key">Enter</span></span></button>`
          : `<button class="btn ${canAfford ? 'primary' : ''} deploy-btn unlock" ${canAfford ? '' : 'disabled'}><span class="big">${canAfford ? 'Unlock' : 'Locked'}</span><span class="sub">${canAfford ? `${fmt(vm.silverCost)} silver · Enter` : `Need ${fmt(vm.silverCost - p.silver)} more silver`}</span></button>`}
      </section>`;
    main.querySelectorAll('[data-map]').forEach((b) => b.addEventListener('click', () => select(b.dataset.map, true)));
    main.querySelectorAll('[data-edit]').forEach((b) => b.addEventListener('click', () => menu._go('loadout')));
    main.querySelector('.deploy')?.addEventListener('click', go);
    main.querySelector('.unlock')?.addEventListener('click', unlock);
  };
  const select = (id, sound) => {
    menu.viewMap = id;
    if (p.unlocked.maps.includes(id) && l.map !== id) { l.map = id; saveProfile(); }
    if (sound) menu.audio?.play('ui_click');
    menu.setBackdrop(id);
    render();
  };
  const go = () => { if (!p.unlocked.maps.includes(menu.viewMap)) return; l.map = menu.viewMap; saveProfile(); menu.deploy(); };
  const unlock = () => {
    if (purchase('maps', menu.viewMap)) { menu.audio?.play('purchase'); l.map = menu.viewMap; saveProfile(); menu.refreshChrome(); render(); }
    else menu.audio?.play('ui_error');
  };
  render();
  menu.setBackdrop(menu.viewMap);
  return {
    key(e) {
      const k = e.code;
      if (k === 'KeyA' || k === 'ArrowLeft' || k === 'KeyD' || k === 'ArrowRight') {
        const i = ids.indexOf(menu.viewMap), d = k === 'KeyA' || k === 'ArrowLeft' ? -1 : 1;
        select(ids[(i + d + ids.length) % ids.length], true); return true;
      }
      if (k === 'Enter') { if (p.unlocked.maps.includes(menu.viewMap)) go(); else unlock(); return true; }
      if (k === 'KeyL') { menu._go('loadout'); return true; }
      return false;
    },
  };
}
