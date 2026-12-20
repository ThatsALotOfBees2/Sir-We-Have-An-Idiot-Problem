// Co-op: start (callsign, host, join by code) and the squad lobby (room code,
// roster, host map pick, ready-up, deploy, leave). Driven by main.js `coop` API
// and a NetSession (src/net/NetSession.js); scripts/coop-smoke.mjs uses .coop-players.
import { MAPS, MAP_IDS } from '../../data/maps.js';
import { WEAPONS } from '../../data/weapons.js';
import { saveProfile } from '../../core/save.js';
import { ico } from '../icons.js';
import { esc, pad2, mapBg, ciTile, sect, head } from './common.js';

const shortName = (id) => (WEAPONS[id]?.name || '?').split(' ')[0];

export function screenCoop(menu, main) {
  const c = menu.coop, p = menu.profile;
  if (!c) { main.innerHTML = head('Co-op', 'Co-op', 'Co-op is not available in this build.'); return null; }
  const s = c.session;
  if (!s) return startScreen(menu, main);
  return lobby(menu, main, s);
}

function startScreen(menu, main) {
  const c = menu.coop, p = menu.profile;
  const mode = c.kind === 'local' ? 'Local test link · BroadcastChannel between tabs of this browser' : 'Online · peer-to-peer over WebRTC. No servers were harmed.';
  main.innerHTML = `
    ${head('Co-op · up to 4 troopers', 'Squad up', 'Same line, more idiots. Statistically that helps.')}
    <div class="coop-start">
      <section class="glass coop-card">
        <div class="label">Your callsign</div>
        <input class="field coop-input coop-name" maxlength="18" placeholder="Trooper-07" value="${esc(p.netName || '')}">
        <div class="label">18 chars max · shown above your head. Choose wisely.</div>
        <div class="divider"></div>
        <div class="h3">${ico('crown')} Host a squad</div>
        <p class="body-s">You run the battle and pick the battlefield from your unlocked maps. Deploy when the squad is in.</p>
        <span class="spacer"></span>
        <button class="btn primary coop-host">${ico('users', 'i--s')}Host squad</button>
      </section>
      <section class="glass coop-card">
        <div class="h3">${ico('link')} Join a squad</div>
        <p class="body-s">Enter the room code your host shared. Codes are four letters; typos are on you.</p>
        <input class="field coop-input coop-code" maxlength="8" placeholder="CODE" style="text-transform:uppercase;letter-spacing:.3em;font-size:22px;height:52px" value="${esc(c.kind === 'local' ? 'LOCAL' : '')}">
        <span class="spacer"></span>
        <button class="btn coop-join">${ico('door-open', 'i--s')}Join squad</button>
      </section>
    </div>
    <div class="coop-facts">
      ${[['crosshair', 'Your loadout', 'Everyone brings their own weapons and call-ins. Set it under Loadout before you deploy.'],
        ['cr', 'Your wallet', 'Every kill pays every trooper in full: your Credits and XP are yours alone.'],
        ['sparkles', 'Squad boosts', 'Terminal modifiers are paid from the buyer\'s XP and boost the whole squad.'],
        ['reinforce', 'Reinforcements', 'Out of lives? Spectate. A squad-mate can buy you back in at the supply panel.']]
        .map(([i, t, d]) => `<div class="glass glass--weak cf">${ico(i, 'i--m')}<div><div class="nm">${t}</div><div class="body-s">${d}</div></div></div>`).join('')}
    </div>
    <div class="coop-foot"><div class="grow"><div class="label">${esc(mode)}</div><div class="coop-status">${esc(menu.coopStatus || '')}</div></div></div>`;
  const nameEl = main.querySelector('.coop-name'), codeEl = main.querySelector('.coop-code');
  const saveName = () => { p.netName = nameEl.value.trim().slice(0, 18); saveProfile(); };
  nameEl.addEventListener('change', saveName);
  const run = async (fn) => {
    if (menu.coopBusy) return;
    saveName();
    menu.coopBusy = true; menu.coopStatus = 'Establishing uplink…';
    main.querySelector('.coop-status').textContent = menu.coopStatus;
    main.querySelectorAll('.coop-host, .coop-join').forEach((b) => { b.disabled = true; });
    try { await fn(); menu.coopStatus = ''; menu.audio?.play('purchase'); }
    catch (e) { menu.coopStatus = `Could not connect: ${e.message}`; menu.audio?.play('ui_error'); }
    menu.coopBusy = false;
    if (menu.disposed) return;
    menu.refreshCoop();
    if (menu.screen === 'coop' && !menu.coop.session) menu.rerender();
  };
  main.querySelector('.coop-host').addEventListener('click', () => run(() => c.host(p.netName || undefined)));
  main.querySelector('.coop-join').addEventListener('click', () => run(() => c.join(codeEl.value, p.netName || undefined)));
  codeEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') main.querySelector('.coop-join').click(); });
  return null;
}

function lobby(menu, main, s) {
  const c = menu.coop, p = menu.profile, l = p.loadout, host = s.isHost;
  main.innerHTML = `
    <div class="scr-head"><div class="row" style="gap:8px">${host ? `<span class="badge muted">${ico("crown", "i--s")}Host</span>` : `<span class="badge info">${ico('users', 'i--s')}Squad member</span>`}<span class="label">Co-op · up to 4 troopers</span></div>
      <div class="ttl">Squad lobby</div><div class="sub">Own loadout, own Credits and XP, own Silver. Terminal modifiers boost the whole squad.</div></div>
    <div class="coop-grid">
      <div style="display:flex;flex-direction:column;gap:12px">
        <section class="glass coop-card coop-room">
          <div class="label">Room code</div>
          <div class="coop-code-big">${esc(s.code)}</div>
          <button class="btn small coop-copy">${ico('copy', 'i--s')}<span>Copy code</span></button>
          <div class="label"><span class="netdot"></span>${esc(c.kind === 'local' ? 'Local test link' : 'Online · peer-to-peer (WebRTC)')}</div>
        </section>
        <section class="glass coop-card">
          <div class="label">Your callsign</div>
          <input class="field coop-input coop-name" maxlength="18" value="${esc(s.self?.name || p.netName || '')}">
          <div class="row"><span class="label grow">18 chars max</span><button class="btn small coop-rename">Rename</button></div>
        </section>
      </div>
      <section class="glass coop-card coop-roster">
        <div class="row"><div class="sect grow"><span class="label">Squad</span><span class="rule"></span></div><span class="label coop-count"></span></div>
        <div class="coop-players"></div>
      </section>
    </div>
    <section class="coop-bf">
      ${sect(`Battlefield · ${host ? 'you pick' : 'host picks'}`, host ? 'From your unlocked maps' : '')}
      <div class="coop-maps"></div>
    </section>
    <div class="coop-foot">
      <button class="btn danger coop-leave">${ico('log-out', 'i--s')}Leave squad</button>
      <div class="grow"><div class="coop-status">${esc(menu.coopStatus || '')}</div></div>
      <div class="label" style="text-align:right">Your loadout<br><span style="color:var(--fg-2)">${esc(WEAPONS[l.primary]?.name)} · ${esc(WEAPONS[l.secondary]?.name)} · ${l.stratagems.length} call-ins</span></div>
      ${host ? '<button class="btn primary deploy-btn coop-deploy"><span class="big">Deploy squad</span><span class="sub dsub"></span></button>' : '<button class="btn primary deploy-btn coop-ready"><span class="big"></span><span class="sub"></span></button>'}
    </div>`;
  main.querySelector('.coop-copy').addEventListener('click', (e) => {
    navigator.clipboard?.writeText(s.code).catch(() => {});
    menu.audio?.play('ui_click');
    const t = e.currentTarget.querySelector('span'); t.textContent = 'Copied'; setTimeout(() => { if (t.isConnected) t.textContent = 'Copy code'; }, 1400);
  });
  const nameEl = main.querySelector('.coop-name');
  const rename = () => { const n = nameEl.value.trim(); if (!n) return; p.netName = n.slice(0, 18); saveProfile(); s.setName(n); menu.audio?.play('ui_click'); };
  main.querySelector('.coop-rename').addEventListener('click', rename);
  nameEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') rename(); });
  main.querySelector('.coop-ready')?.addEventListener('click', () => { s.setReady(!s.self?.ready); menu.audio?.play('ui_click'); });
  main.querySelector('.coop-leave').addEventListener('click', () => { c.leave(); menu.coopStatus = ''; menu.audio?.play('ui_back'); menu._watchSession(); menu.rerender(); });
  main.querySelector('.coop-deploy')?.addEventListener('click', () => { menu.audio?.play('round_start'); s.setLoadout(l); s.deploy(); });
  s.setLoadout?.(l);

  const refresh = () => {
    const el = main.querySelector('.coop-players');
    if (!el || !menu.coop?.session) { if (menu.screen === 'coop') menu.rerender(); return; }
    const players = [...s.players.values()].sort((a, b) => a.pid - b.pid);
    const readyN = players.filter((x) => x.pid === 1 || x.ready).length;
    let html = players.map((pl, i) => {
      const me = pl.pid === s.selfPid, lo = pl.loadout;
      const badge = pl.pid === 1 ? `<span class="badge muted">${ico("crown", "i--s")}Host</span>`
        : pl.ready ? `<span class="badge success fill">${ico('check', 'i--s')}Ready</span>` : '<span class="badge muted">Not ready</span>';
      const ping = pl.pid === 1 ? 'host' : pl.ping ? `${pl.ping} ms` : me ? 'you' : '—';
      return `<div class="coop-player${me ? ' me' : ''}"><div class="ix">${pad2(i + 1)}</div>
        <div class="grow" style="min-width:0"><div class="nm">${esc(pl.name)}${me ? ' <span class="label">(you)</span>' : ''}</div>
        <div class="lo">${lo ? `${esc(shortName(lo.primary))} · ${esc(shortName(lo.secondary))}` : 'Loadout pending'}${lo?.stratagems?.length ? `<span class="cis">${lo.stratagems.slice(0, 8).map(ciTile).join('')}</span>` : ''}</div></div>
        <span class="pg">${esc(ping)}</span><span class="st">${badge}</span></div>`;
    }).join('');
    for (let i = players.length; i < 4; i++) html += `<div class="coop-player empty"><div class="ix">${pad2(i + 1)}</div><div>Open slot — share <b class="mono" style="color:var(--fg-1)">${esc(s.code)}</b> to invite</div></div>`;
    el.innerHTML = html;
    const cnt = main.querySelector('.coop-count'); if (cnt) cnt.textContent = `${players.length} / 4 · ${readyN} ready`;
    const rb = main.querySelector('.coop-ready');
    if (rb) {
      const r = !!s.self?.ready;
      rb.className = 'btn deploy-btn coop-ready ' + (r ? 'good' : 'primary');
      rb.querySelector('.big').textContent = r ? 'Ready' : 'Ready up';
      rb.querySelector('.sub').textContent = r ? 'Waiting for the host · click to stand down' : 'Tell the host you are good to go';
    }
    const dep = main.querySelector('.coop-deploy');
    if (dep) { const notReady = players.filter((x) => x.pid !== 1 && !x.ready).length; dep.querySelector('.dsub').textContent = notReady ? `${notReady} not ready · deploy anyway` : `${MAPS[s.map]?.name || ''} · all ready`; }
    const grid = main.querySelector('.coop-maps');
    if (grid) {
      const owned = s.isHost ? p.unlocked.maps : [s.map];
      const sig = owned.join() + '|' + s.map;
      if (grid.dataset.sig !== sig) {
        grid.dataset.sig = sig;
        const ids = MAP_IDS.filter((id) => owned.includes(id));
        const more = s.isHost ? MAP_IDS.length - ids.length : 0;
        grid.innerHTML = ids.map((id) => {
          const m = MAPS[id];
          return `<button class="mapc ${s.map === id ? 'on' : ''}" data-cmap="${id}" style="${mapBg(m)};${s.isHost ? '' : 'cursor:default'}">
            <span class="mult t-silver">×${+m.silverMult || 1}</span><span class="nm">${esc(m.name)}</span>
            <span class="ft"><span class="diff">${Array.from({ length: 5 }, (_, k) => `<i class="${k < m.difficulty ? 'on' : ''}"></i>`).join('')}</span><span class="label">${m.rounds} rds</span></span></button>`;
        }).join('') + (more ? `<div class="mapc more">${ico('lock')}<span class="label">${more} more in the Armory</span></div>` : '');
        if (s.isHost) grid.querySelectorAll('[data-cmap]').forEach((b) => b.addEventListener('click', () => { s.setMap(b.dataset.cmap); p.loadout.map = b.dataset.cmap; saveProfile(); menu.audio?.play('ui_click'); }));
      }
    }
  };
  refresh();
  return { refresh };
}
