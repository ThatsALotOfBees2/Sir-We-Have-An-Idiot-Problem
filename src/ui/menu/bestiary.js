// Bestiary: data-driven from ENEMIES (scales to any number of robots): search,
// role / boss filters, list + detail, live 3D preview in the menu backdrop.
import { ENEMIES } from '../../data/enemies.js';
import { BALANCE } from '../../data/balance.js';
import { ico } from '../icons.js';
import { esc, fmt, threatPips, head } from './common.js';

const pct = (v) => `${Math.round((+v || 0) * 100)}%`;
const TARGETS = { gate: 'Gates first', player: 'Hunts players', any: 'Whatever is closest', turret: 'Your sentries' };

export function screenBestiary(menu, main) {
  const all = Object.entries(ENEMIES).map(([id, d]) => (d.id ? d : { ...d, id, name: d.name || id })).map((d) => (d.minRound ? { ...d, minRound: BALANCE.minRoundFor(d) } : d)).sort((a, b) => (!!a.boss - !!b.boss) || (a.minRound || 0) - (b.minRound || 0) || (a.threat || 0) - (b.threat || 0));
  const roles = [...new Set(all.filter((e) => !e.boss).map((e) => e.role).filter(Boolean))].sort();
  let lastSel = null;

  const filtered = () => {
    const q = menu.bestQuery.trim().toLowerCase(), r = menu.bestRole;
    return all.filter((e) => {
      if (r === 'boss' && !e.boss) return false;
      if (r !== 'all' && r !== 'boss' && e.role !== r) return false;
      if (q && !`${e.name} ${e.role} ${e.desc} ${e.attack?.type}`.toLowerCase().includes(q)) return false;
      return true;
    });
  };
  const renderList = () => {
    const list = filtered();
    if (!list.some((e) => e.id === menu.bestSel)) menu.bestSel = list[0]?.id || null;
    const el = main.querySelector('.blist');
    el.innerHTML = list.map((e) => `<button data-e="${e.id}" class="${e.id === menu.bestSel ? 'on' : ''}"><span class="nm ${e.boss ? 'boss' : ''}">${esc(e.name)}</span><span class="rl">${e.boss ? 'BOSS' : 'R' + (e.minRound || 1)}</span></button>`).join('')
      || '<div class="label" style="padding:10px">No match. Either it doesn\'t exist or it hasn\'t been seen yet.</div>';
    el.querySelectorAll('[data-e]').forEach((b) => b.addEventListener('click', () => { menu.bestSel = b.dataset.e; menu.audio?.play('ui_click'); renderList(); }));
    main.querySelector('.bcount').textContent = `${list.length} / ${all.length}`;
    renderDetail();
  };
  const renderDetail = () => {
    const e = all.find((x) => x.id === menu.bestSel), el = main.querySelector('.bdetail');
    if (!e) { el.innerHTML = '<div class="label">Select a robot.</div>'; menu.setShowcase(null); return; }
    const a = e.attack || {};
    el.innerHTML = `
      <div class="row"><span class="label">${esc(e.role || 'Unknown')}</span><span class="spacer"></span>${e.boss ? `<span class="badge danger">${ico('skull', 'i--s')}Boss</span>` : `<span class="badge muted">From round ${e.minRound || 1}</span>`}</div>
      <div class="nm">${esc(e.name)}</div>
      <div class="row"><span class="label">Threat</span>${threatPips(e.threat || 1)}</div>
      <p class="body-s">${esc(e.desc || '')}</p>
      <div class="statl">
        <span>Hit points</span><span>${fmt(e.hp)}</span>
        <span>Armour</span><span>${pct(e.armor)}${e.armor ? ' vs ballistic' : ''}</span>
        <span>Speed</span><span>${e.speed != null ? e.speed + " m/s" : "—"}</span>
        <span>Attack</span><span>${esc(a.type || '—')}${a.damage ? ` · ${a.damage}${a.burst > 1 ? '×' + a.burst : ''} dmg` : ''}</span>
        <span>Range</span><span>${a.range ? a.range + ' m' : '—'}</span>
        <span>Targets</span><span>${esc(TARGETS[e.targets] || e.targets || '—')}</span>
        <span>Movement</span><span>${e.flying ? 'Flying — ignores gates' : 'Ground'}</span>
      </div>
      ${kitHtml(e)}
      <div class="divider"></div>
      <div class="statl"><span>Bounty</span><span><span class="cur cur--cr">${ico('cr')}${fmt(e.credits)}</span> &nbsp;<span class="cur cur--xp">${ico('xp')}${fmt(e.xp)}</span></span></div>
      <div class="note"><span>${ico('info')}</span><span>${esc(tip(e))}</span></div>`;
    if (lastSel !== e.id) { lastSel = e.id; menu.setShowcase(e.id); }
  };

  main.innerHTML = `
    ${head('Bestiary · field intelligence', 'Bestiary', 'Everything the robots have thrown at us so far. Read it. It will be on the test.')}
    <div class="best">
      <div style="display:flex;flex-direction:column;gap:8px;min-height:0">
        <div class="srch-wrap" style="position:relative">${ico('search')}<input class="field bsearch" placeholder="Search robots" value="${esc(menu.bestQuery)}" maxlength="30"></div>
        <select class="field brole">${[['all', 'All roles'], ['boss', 'Bosses'], ...roles.map((r) => [r, r])].map(([v, t]) => `<option value="${esc(v)}" ${menu.bestRole === v ? 'selected' : ''}>${esc(t)}</option>`).join('')}</select>
        <div class="row"><span class="label">Catalogued</span><span class="spacer"></span><span class="label bcount"></span></div>
        <div class="blist"></div>
      </div>
      <div class="bstage"><div class="label bstage-cap">${ico('scan', 'i--s')} Live capture · specimen contained</div></div>
      <aside class="glass bdetail"></aside>
    </div>`;
  const s = main.querySelector('.bsearch');
  s.addEventListener('input', () => { menu.bestQuery = s.value; renderList(); });
  const r = main.querySelector('.brole');
  r.addEventListener('change', () => { menu.bestRole = r.value; renderList(); });
  renderList();
  return {
    dispose() { menu.setShowcase(null); },
    key(e) {
      if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return false;
      const list = filtered(), i = list.findIndex((x) => x.id === menu.bestSel);
      const n = list[Math.max(0, Math.min(list.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))];
      if (n) { menu.bestSel = n.id; renderList(); main.querySelector('.blist .on')?.scrollIntoView({ block: 'nearest' }); }
      return true;
    },
  };
}

// scripted bosses (data/bosses.js kit): phases, signature moves, weak point
const MOVE_NAMES = { ring: 'Shockwave (jump it)', slam: 'Ground slam', barrage: 'Barrage on towers', beam: 'Sweeping beam', spin: 'Spinning beams (jump them)', charge: 'Charge down the lane', burrow: 'Burrows and erupts', summon: 'Summons adds', shieldgen: 'Shield generators', hack: 'Hacks towers', nova: 'EMP overload', strafe: 'Strafing runs', siege: 'Siege shot at gates', bays: 'Opens hangar bays', field: 'Live ground zones' };
const PART_NAMES = { core: 'Core', rear: 'Rear', head: 'Head' };
function kitHtml(e) {
  const k = e.kit;
  if (!k) return '';
  const moves = [...new Set(k.moves.map((m) => MOVE_NAMES[m.type]).filter(Boolean))];
  const ws = e.weakSpot ? `${PART_NAMES[e.weakSpot.part] || e.weakSpot.part} ×${e.weakSpot.mult}${e.weakGated ? ' (only while exposed)' : ''}` : '—';
  return `<div class="divider"></div>
      <div class="statl">
        <span>Phases</span><span>${k.phases.map((p, i) => `${i + 1}. ${esc(p.title)}`).join('<br>')}</span>
        <span>Moves</span><span>${moves.map(esc).join(' · ')}</span>
        <span>Weak point</span><span>${esc(ws)}</span>
      </div>`;
}

function tip(e) {
  if (e.kit?.shieldResist) return 'Shielded while its pylons stand: kill the pylons first, then burn the reactor. Telegraphed attacks fill up before they land — move.';
  if (e.kit && e.weakGated) return 'Its weak point only takes bonus damage while exposed. Save your heaviest call-ins for that window.';
  if (e.kit) return 'Read the floor: red circles, lines and rings fill up before the hit lands. Jump the shockwaves, leave the circles.';
  if (e.boss) return 'Focus the weak spot and save your heaviest call-ins for it. Everyone else: try not to be the idiot.';
  if (e.flying) return 'Flies over gates. Sentries and hitscan rifles deal with it; standing still does not.';
  if (e.targets === 'player') return 'It is coming for you specifically. Take it personally.';
  if ((e.armor || 0) >= 0.3) return 'Armoured: energy and explosive damage ignore the plating. Bullets mostly bounce.';
  if (e.attack?.type === 'suicide' || /explod|bomb/i.test(e.desc || '')) return 'Kill it before it reaches the gate, or the gate will be the one paying.';
  return 'Aim for the head. Standard procedure, frequently ignored.';
}
