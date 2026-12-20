// Main menu: deploy, armory (silver unlocks), loadout, bestiary, settings.
// Contract: ARCHITECTURE.md "UI".
import * as THREE from 'three';
import { WEAPONS } from '../data/weapons.js';
import { STRATAGEMS, STRATAGEM_IDS, LOADOUT_SLOTS, ARROW_GLYPH } from '../data/stratagems.js';
import { MAPS, MAP_IDS } from '../data/maps.js';
import { ENEMIES, ENEMY_IDS } from '../data/enemies.js';
import { purchase, saveProfile, sanitizeLoadout, resetProfile } from '../core/save.js';
import { createRobot } from '../models/robots.js';
import { CONTROLS } from './PauseMenu.js';

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const codeStr = (code) => code.map((c) => ARROW_GLYPH[c]).join(' ');

export class MainMenu {
  constructor({ renderer, audio, profile, uiRoot, lastSummary, onPlay, coop = null, notice = null, startScreen = null }) {
    this.renderer = renderer; this.audio = audio; this.profile = profile; this.onPlay = onPlay; this.lastSummary = lastSummary;
    this.screen = startScreen || 'deploy'; this.armoryTab = 'weapons';
    this.coop = coop; this.notice = notice; this.coopStatus = ''; this.coopBusy = false;
    this._sessOff = null;
    this._watchSession();
    sanitizeLoadout(profile);
    this._build3D();
    this.el = document.createElement('div');
    this.el.className = 'menu';
    uiRoot.appendChild(this.el);
    this._renderDom();
  }

  _build3D() {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x1a1410);
    scene.fog = new THREE.Fog(0x1a1410, 10, 60);
    const cam = new THREE.PerspectiveCamera(50, innerWidth / innerHeight, 0.1, 200);
    cam.position.set(0, 3.2, 14);
    cam.lookAt(2, 2, 0);
    scene.add(new THREE.HemisphereLight(0xffc8a0, 0x302018, 1.0));
    const sun = new THREE.DirectionalLight(0xffa060, 2.5); sun.position.set(-6, 8, 6); scene.add(sun);
    const rim = new THREE.DirectionalLight(0xff3020, 2.0); rim.position.set(6, 3, -8); scene.add(rim);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshStandardMaterial({ color: 0x3a2a20, roughness: 1 }));
    ground.rotation.x = -Math.PI / 2; scene.add(ground);
    this.robots = [];
    const ids = ['scrapper', 'ranger', 'brute', 'tank', 'gunner', 'skitter', 'shieldbearer', 'howler', 'scrapper', 'ranger', 'titan'];
    ids.forEach((id, i) => {
      const r = createRobot(id);
      const row = Math.floor(i / 5);
      r.root.position.set(-2 + (i % 5) * 3.2 + row * 1.5 + (id === 'titan' ? 4 : 0), 0, -row * 6 - (id === 'titan' ? 10 : 0));
      r.root.rotation.y = 0.15;
      scene.add(r.root);
      this.robots.push({ r, anim: { state: 'walk', speed: 1.2, moving: true, time: i, aimYaw: 0, aimPitch: 0, hitFlash: 0, cloak: 0 } });
    });
    this.scene = scene; this.cam = cam;
    this._resize = () => { this.renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); };
    window.addEventListener('resize', this._resize);
    this._resize();
  }

  update(dt) {
    for (const { r, anim } of this.robots) { anim.time += dt; r.update(dt, anim); }
    this.cam.position.x = Math.sin(performance.now() / 8000) * 1.5;
    this.cam.lookAt(2, 2, 0);
  }
  /** Called by the main loop every frame: draws the 3D backdrop. */
  render() { this.renderer.render(this.scene, this.cam); }

  _go(screen) { this.screen = screen; this.audio?.play('ui_click'); this._renderDom(); }

  _renderDom() {
    const p = this.profile;
    const nav = [['deploy', 'Deploy'], ['coop', this.coop?.session ? `Co-op · ${this.coop.session.playerCount}/4` : 'Co-op'], ['loadout', 'Loadout'], ['armory', 'Armory'], ['bestiary', 'Bestiary'], ['settings', 'Settings']];
    this.el.innerHTML = `
      <div class="menu-side">
        <div class="menu-logo">Sir, We Have<br>An <span>Idiot</span><br>Problem</div>
        <div class="menu-tag">Hold five chokepoints against the robot invasion.</div>
        ${nav.map(([k, l]) => `<button class="btn ${this.screen === k ? 'primary' : ''}" data-nav="${k}">${l}</button>`).join('')}
        <div class="spacer"></div>
        <div class="tag">Runs ${p.stats.runs} · Wins ${p.stats.wins} · Kills ${p.stats.kills}</div>
      </div>
      <div class="menu-main"></div>
      <div class="menu-top"><span class="silver">${p.silver}</span></div>`;
    this.el.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => this._go(b.dataset.nav)));
    const main = this.el.querySelector('.menu-main');
    this['_screen_' + this.screen](main);
    if (this.notice) {
      const n = document.createElement('div');
      n.className = 'panel summary-banner loss coop-notice';
      n.textContent = this.notice;
      const x = document.createElement('button'); x.className = 'btn small'; x.textContent = '✕'; x.style.float = 'right';
      x.addEventListener('click', () => { this.notice = null; n.remove(); });
      n.prepend(x);
      main.prepend(n);
    }
  }

  // ---------------------------------------------------------------- co-op
  /** Show a dismissable message (e.g. "host left"). */
  showNotice(text) { this.notice = text; this._renderDom(); }
  /** Re-render after the co-op session changed (called by main.js too). */
  refreshCoop() { this._watchSession(); if (this.screen === 'coop') this._renderDom(); else this._renderNavOnly(); }
  _renderNavOnly() { const b = this.el?.querySelector('[data-nav="coop"]'); if (b) b.textContent = this.coop?.session ? `Co-op · ${this.coop.session.playerCount}/4` : 'Co-op'; }
  _watchSession() {
    const s = this.coop?.session || null;
    if (this._watched === s) return;
    this._sessOff?.forEach((f) => f());
    this._sessOff = null; this._watched = s;
    if (!s) return;
    this._sessOff = [
      s.on('change', () => { if (this.screen === 'coop') this._coopUpdate(); this._renderNavOnly(); }),
      s.on('closed', () => { this._watched = null; this._sessOff = null; if (this.screen === 'coop') this._renderDom(); else this._renderNavOnly(); }),
      s.on('notice', ({ text }) => { this.coopStatus = text; if (this.screen === 'coop') { const st = this.el.querySelector('.coop-status'); if (st) st.textContent = text; } }),
    ];
  }

  _screen_coop(main) {
    const c = this.coop, s = c?.session, p = this.profile;
    const name = p.netName || '';
    const mode = c?.kind === 'local' ? 'Local test mode — BroadcastChannel between tabs of this browser (?net=local).' : 'Online — peer-to-peer over WebRTC (PeerJS). Share the room code with your squad.';
    if (!c) { main.innerHTML = '<h2 class="title-font">Co-op</h2><p class="sub">Co-op is not available in this build.</p>'; return; }
    if (!s) {
      main.innerHTML = `<h2 class="title-font" style="margin:0 0 6px">Co-op</h2>
        <div class="sub">Up to 4 troopers hold the line together. Credits, XP and upgrades are shared; everyone keeps their own loadout and earns their own Silver.</div>
        <div class="coop-wrap">
          <div class="panel coop-card"><div class="tag">Callsign</div><input class="coop-input coop-name" maxlength="18" placeholder="Trooper-07" value="${esc(name)}"></div>
          <div class="panel coop-card"><h3>Host a squad</h3><p class="sub">You run the battle. Pick the map from your unlocked maps, then deploy when the squad is in.</p><button class="btn primary coop-host">Host</button></div>
          <div class="panel coop-card"><h3>Join a squad</h3><p class="sub">Enter the room code your host shared.</p>
            <div class="row"><input class="coop-input coop-code" maxlength="8" placeholder="CODE" style="text-transform:uppercase;letter-spacing:.2em;width:150px" value="${esc(c.kind === 'local' ? 'LOCAL' : '')}"><button class="btn primary coop-join">Join</button></div></div>
        </div>
        <div class="tag coop-mode" style="margin-top:12px">${esc(mode)}</div>
        <div class="coop-status">${esc(this.coopStatus || '')}</div>`;
      const nameEl = main.querySelector('.coop-name'), codeEl = main.querySelector('.coop-code');
      const saveName = () => { p.netName = nameEl.value.trim().slice(0, 18); saveProfile(); };
      nameEl.addEventListener('change', saveName);
      const run = async (fn) => {
        if (this.coopBusy) return;
        saveName();
        this.coopBusy = true; this.coopStatus = 'Connecting…';
        main.querySelector('.coop-status').textContent = this.coopStatus;
        main.querySelectorAll('.coop-host, .coop-join').forEach((b) => { b.disabled = true; });
        try { await fn(); this.coopStatus = ''; this.audio?.play('purchase'); }
        catch (e) { this.coopStatus = `Could not connect: ${e.message}`; this.audio?.play('ui_error'); }
        this.coopBusy = false;
        this.refreshCoop();
        if (this.screen === 'coop' && !this.coop.session) this._renderDom();
      };
      main.querySelector('.coop-host').addEventListener('click', () => run(() => c.host(p.netName || undefined)));
      main.querySelector('.coop-join').addEventListener('click', () => run(() => c.join(codeEl.value, p.netName || undefined)));
      codeEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') main.querySelector('.coop-join').click(); });
      return;
    }
    // ---- lobby
    const host = s.isHost;
    main.innerHTML = `<h2 class="title-font" style="margin:0 0 6px">Co-op lobby</h2>
      <div class="sub">${host ? 'Share the code. Everyone uses their own loadout — set it under Loadout.' : 'Waiting for the host to deploy. Set your loadout under Loadout.'}</div>
      <div class="coop-wrap">
        <div class="panel coop-card coop-room"><div class="tag">Room code</div><div class="coop-code-big">${esc(s.code)}</div>
          <button class="btn small coop-copy">Copy</button><div class="tag" style="margin-top:6px">${esc(c.kind === 'local' ? 'Local test transport' : 'PeerJS / WebRTC')}</div></div>
        <div class="panel coop-card coop-roster"><div class="row"><h3>Squad</h3><div class="spacer"></div><span class="tag coop-count"></span></div><div class="coop-players"></div>
          <div class="row" style="margin-top:10px"><input class="coop-input coop-name" maxlength="18" value="${esc(s.self?.name || name)}"><button class="btn small coop-rename">Rename</button>
          ${host ? '' : '<div class="spacer"></div><button class="btn good coop-ready"></button>'}</div></div>
      </div>
      <h3>${host ? 'Battlefield (your unlocked maps)' : 'Battlefield'}</h3><div class="grid items maps coop-maps"></div>
      <div class="row" style="margin-top:16px"><button class="btn danger coop-leave">Leave squad</button><div class="spacer"></div>
        <span class="tag coop-loadout"></span>${host ? '<button class="btn primary coop-deploy" style="font-size:18px;padding:14px 28px">Deploy squad ▶</button>' : ''}</div>
      <div class="coop-status">${esc(this.coopStatus || '')}</div>`;
    const l = p.loadout;
    main.querySelector('.coop-loadout').textContent = `Your loadout: ${WEAPONS[l.primary]?.name} · ${WEAPONS[l.secondary]?.name} · ${l.stratagems.length} call-ins`;
    main.querySelector('.coop-copy').addEventListener('click', () => { navigator.clipboard?.writeText(s.code).catch(() => {}); this.audio?.play('ui_click'); });
    const nameEl = main.querySelector('.coop-name');
    const rename = () => { const n = nameEl.value.trim(); if (!n) return; p.netName = n.slice(0, 18); saveProfile(); s.setName(n); this.audio?.play('ui_click'); };
    main.querySelector('.coop-rename').addEventListener('click', rename);
    nameEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') rename(); });
    main.querySelector('.coop-ready')?.addEventListener('click', () => { s.setReady(!s.self?.ready); this.audio?.play('ui_click'); });
    main.querySelector('.coop-leave').addEventListener('click', () => { c.leave(); this.coopStatus = ''; this.audio?.play('ui_back'); this._watchSession(); this._renderDom(); });
    main.querySelector('.coop-deploy')?.addEventListener('click', () => { this.audio?.play('round_start'); s.setLoadout(l); s.deploy(); });
    s.setLoadout?.(l);
    this._coopUpdate();
  }

  /** Refresh the dynamic parts of the lobby without rebuilding inputs. */
  _coopUpdate() {
    const s = this.coop?.session, el = this.el.querySelector('.coop-players');
    if (!s || !el) { if (this.screen === 'coop') this._renderDom(); return; }
    const players = [...s.players.values()].sort((a, b) => a.pid - b.pid);
    el.innerHTML = players.map((pl) => {
      const lo = pl.loadout ? `${WEAPONS[pl.loadout.primary]?.name || '?'} · ${WEAPONS[pl.loadout.secondary]?.name || '?'}` : '';
      const tag = pl.pid === 1 ? '<span class="coop-badge host">HOST</span>' : pl.ready ? '<span class="coop-badge ready">READY</span>' : '<span class="coop-badge wait">NOT READY</span>';
      return `<div class="coop-player${pl.pid === s.selfPid ? ' me' : ''}"><b>${esc(pl.name)}</b>${pl.pid === s.selfPid ? ' <span class="tag">(you)</span>' : ''}<div class="spacer"></div><span class="tag">${esc(lo)}</span>${pl.pid !== 1 && pl.ping ? `<span class="tag">${pl.ping} ms</span>` : ''}${tag}</div>`;
    }).join('');
    for (let i = players.length; i < 4; i++) el.innerHTML += '<div class="coop-player empty"><span class="tag">Open slot</span></div>';
    const cnt = this.el.querySelector('.coop-count'); if (cnt) cnt.textContent = `${players.length}/4`;
    const rb = this.el.querySelector('.coop-ready');
    if (rb) { const r = !!s.self?.ready; rb.textContent = r ? 'Ready ✔' : 'Ready up'; rb.className = 'btn ' + (r ? 'good' : 'primary') + ' coop-ready'; }
    const dep = this.el.querySelector('.coop-deploy');
    if (dep) { const notReady = players.filter((x) => x.pid !== 1 && !x.ready).length; dep.textContent = notReady ? `Deploy squad ▶ (${notReady} not ready)` : 'Deploy squad ▶'; }
    // maps
    const grid = this.el.querySelector('.coop-maps');
    if (grid) {
      const owned = s.isHost ? this.profile.unlocked.maps : [s.map];
      const sig = owned.join() + '|' + s.map;
      if (grid.dataset.sig !== sig) {
        grid.dataset.sig = sig; grid.innerHTML = '';
        for (const id of MAP_IDS) {
          if (!owned.includes(id)) continue;
          const m = MAPS[id];
          const card = document.createElement('div');
          card.className = 'card' + (s.map === id ? ' selected' : '');
          card.style.cursor = s.isHost ? 'pointer' : 'default';
          card.innerHTML = `<div class="tag">Difficulty ${'★'.repeat(m.difficulty)}${'☆'.repeat(5 - m.difficulty)} · ${m.rounds} rounds</div><h3>${m.name}</h3><p>${esc(m.desc)}</p>`;
          if (s.isHost) card.addEventListener('click', () => { s.setMap(id); this.profile.loadout.map = id; saveProfile(); this.audio?.play('ui_click'); });
          grid.appendChild(card);
        }
      }
    }
  }

  _screen_deploy(main) {
    const p = this.profile, l = p.loadout;
    let html = '';
    if (this.lastSummary) {
      const s = this.lastSummary;
      html += `<div class="panel summary-banner ${s.won ? 'win' : 'loss'}"><b>${s.won ? 'Victory' : 'Defeat'}</b> on ${esc(s.mapName)} — ${s.roundsCleared}/${s.totalRounds} rounds, ${s.kills} kills. <span class="silver">+${s.silver}</span></div>`;
    }
    html += `<h2 class="title-font" style="margin:0 0 12px">Choose your battlefield</h2><div class="grid items maps"></div>
      <div class="panel" style="padding:16px;margin-top:18px"><div class="row"><div>
      <div class="tag">Loadout</div><div><b>${WEAPONS[l.primary].name}</b> · ${WEAPONS[l.secondary].name}</div>
      <div class="sub" style="margin:4px 0 0">${l.stratagems.map((id) => STRATAGEMS[id].name).join(' · ') || 'No call-ins equipped'}</div></div>
      <div class="spacer"></div><button class="btn" data-nav2="loadout">Edit loadout</button><button class="btn primary deploy" style="font-size:18px;padding:14px 28px">Deploy ▶</button></div></div>`;
    main.innerHTML = html;
    const grid = main.querySelector('.maps');
    for (const id of MAP_IDS) {
      const m = MAPS[id];
      const owned = p.unlocked.maps.includes(id);
      const c = document.createElement('div');
      c.className = 'card' + (l.map === id ? ' selected' : '') + (owned ? '' : ' locked');
      c.style.cursor = 'pointer';
      const best = p.stats.bestRound[id] || 0;
      c.innerHTML = `<div class="tag">Difficulty ${'★'.repeat(m.difficulty)}${'☆'.repeat(5 - m.difficulty)} · ${m.rounds} rounds · ×${m.silverMult} silver</div><h3>${m.name}</h3><p>${esc(m.desc)}</p>
        <div class="tag">${owned ? (best ? `Best: round ${best}` : 'Unlocked') : `Locked — ${m.silverCost} silver`}</div>`;
      const sw = document.createElement('div'); sw.style.height = '6px'; sw.style.borderRadius = '3px';
      sw.style.background = `linear-gradient(90deg, #${m.theme.sky[0].toString(16).padStart(6, '0')}, #${m.theme.sky[1].toString(16).padStart(6, '0')}, #${m.theme.fog.toString(16).padStart(6, '0')})`;
      c.prepend(sw);
      c.addEventListener('click', () => {
        if (owned) { l.map = id; saveProfile(); this.audio?.play('ui_click'); this._renderDom(); }
        else { this.armoryTab = 'maps'; this._go('armory'); }
      });
      grid.appendChild(c);
    }
    main.querySelector('[data-nav2]').addEventListener('click', () => this._go('loadout'));
    main.querySelector('.deploy').addEventListener('click', () => { this.audio?.play('round_start'); this.onPlay({ ...l }); });
  }

  _screen_loadout(main) {
    const p = this.profile, l = p.loadout;
    main.innerHTML = `<h2 class="title-font" style="margin:0 0 6px">Loadout</h2><div class="sub">Locked gear is bought in the Armory with Silver.</div>
      <h3>Primary</h3><div class="grid items prim"></div><h3>Secondary</h3><div class="grid items sec"></div>
      <h3>Call-ins <span class="tag">(${l.stratagems.length}/${LOADOUT_SLOTS})</span></h3><div class="grid items lo-strat"></div>`;
    const weaponCard = (w, sel, owned) => {
      const c = document.createElement('div');
      c.className = 'card' + (sel ? ' selected' : '') + (owned ? '' : ' locked');
      c.innerHTML = `<div class="tag">${w.class}</div><h3>${w.name}</h3><p>${esc(w.desc)}</p>
        <div class="stats"><span>DMG ${w.damage}${w.pellets > 1 ? '×' + w.pellets : ''}</span><span>RPM ${Math.round(w.fireRate * 60)}</span><span>MAG ${w.magSize || '∞'}</span><span>${w.damageType}</span></div>
        ${owned ? '' : `<div class="tag" style="color:var(--bad)">Locked — ${w.silverCost} silver</div>`}`;
      c.style.cursor = owned ? 'pointer' : 'default';
      return c;
    };
    for (const [sel, slot, key] of [['.prim', 'primary', 'primary'], ['.sec', 'secondary', 'secondary']]) {
      const grid = main.querySelector(sel);
      for (const w of Object.values(WEAPONS).filter((x) => x.slot === slot)) {
        const owned = p.unlocked.weapons.includes(w.id);
        const c = weaponCard(w, l[key] === w.id, owned);
        if (owned) c.addEventListener('click', () => { l[key] = w.id; saveProfile(); this._go('loadout'); });
        grid.appendChild(c);
      }
    }
    const sg = main.querySelector('.lo-strat');
    for (const id of STRATAGEM_IDS) {
      const s = STRATAGEMS[id];
      const owned = p.unlocked.stratagems.includes(id);
      const on = l.stratagems.includes(id);
      const c = document.createElement('div');
      c.className = 'card' + (on ? ' selected' : '') + (owned ? '' : ' locked');
      c.innerHTML = `<div class="tag">${s.category} · ${s.creditCost}¢ · ${s.cooldown}s</div><h3>${s.name}</h3><p>${esc(s.desc)}</p><div class="tag" style="font-size:15px;color:var(--text)">${codeStr(s.code)}</div>
        ${owned ? '' : `<div class="tag" style="color:var(--bad)">Locked — ${s.silverCost} silver</div>`}`;
      if (owned) {
        c.style.cursor = 'pointer';
        c.addEventListener('click', () => {
          if (on) l.stratagems = l.stratagems.filter((x) => x !== id);
          else if (l.stratagems.length < LOADOUT_SLOTS) l.stratagems.push(id);
          else { l.stratagems.shift(); l.stratagems.push(id); }
          saveProfile(); this._go('loadout');
        });
      }
      sg.appendChild(c);
    }
  }

  _screen_armory(main) {
    const p = this.profile;
    const tabs = [['weapons', 'Weapons'], ['stratagems', 'Call-ins'], ['maps', 'Maps']];
    main.innerHTML = `<h2 class="title-font" style="margin:0 0 6px">Armory</h2><div class="sub">Spend Silver earned from runs — win or lose — to unlock gear permanently.</div>
      <div class="tabs">${tabs.map(([k, l]) => `<button class="btn ${this.armoryTab === k ? 'on' : ''}" data-tab="${k}">${l}</button>`).join('')}</div><div class="grid items list"></div>`;
    main.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { this.armoryTab = b.dataset.tab; this._go('armory'); }));
    const grid = main.querySelector('.list');
    const kind = this.armoryTab;
    const table = kind === 'weapons' ? Object.values(WEAPONS).filter((w) => w.purchasable !== false) : kind === 'stratagems' ? Object.values(STRATAGEMS) : Object.values(MAPS);
    for (const item of table) {
      const owned = p.unlocked[kind].includes(item.id);
      const c = document.createElement('div');
      c.className = 'card' + (owned ? ' owned' : '');
      const sub = kind === 'weapons' ? `${item.class} · ${item.slot}` : kind === 'stratagems' ? `${item.category} · ${codeStr(item.code)}` : `Difficulty ${item.difficulty} · ${item.rounds} rounds`;
      c.innerHTML = `<div class="tag">${sub}</div><h3>${item.name}</h3><p>${esc(item.desc)}</p>`;
      if (owned) { const t = document.createElement('div'); t.className = 'tag'; t.style.color = 'var(--good)'; t.textContent = '✔ Owned'; c.appendChild(t); }
      else {
        const b = document.createElement('button');
        b.className = 'btn primary small'; b.innerHTML = `Unlock — <span class="silver">${item.silverCost}</span>`;
        b.disabled = p.silver < item.silverCost;
        b.addEventListener('click', () => {
          if (purchase(kind, item.id)) { this.audio?.play('purchase'); if (kind === 'maps') p.loadout.map = item.id; saveProfile(); this._go('armory'); }
          else this.audio?.play('ui_error');
        });
        c.appendChild(b);
      }
      grid.appendChild(c);
    }
  }

  _screen_bestiary(main) {
    main.innerHTML = `<h2 class="title-font" style="margin:0 0 6px">Bestiary</h2><div class="sub">Know your enemy.</div><div class="grid items list"></div>`;
    const grid = main.querySelector('.list');
    for (const id of ENEMY_IDS) {
      const e = ENEMIES[id];
      const c = document.createElement('div');
      c.className = 'card';
      c.innerHTML = `<div class="tag">${e.role}${e.boss ? ' · BOSS' : ''} · from round ${e.minRound}</div><h3>${e.name}</h3><p>${esc(e.desc)}</p>
        <div class="stats"><span>HP ${e.hp}</span><span>Armor ${Math.round(e.armor * 100)}%</span><span>Speed ${e.speed}</span><span>${e.attack.type}</span><span>¢ ${e.credits}</span><span>XP ${e.xp}</span></div>`;
      grid.appendChild(c);
    }
  }

  _screen_settings(main) {
    const s = this.profile.settings;
    main.innerHTML = `<h2 class="title-font" style="margin:0 0 12px">Settings</h2><div class="panel" style="padding:18px;max-width:640px">
      ${[['sensitivity', 'Mouse sensitivity', 0.2, 3, 0.05], ['fov', 'Field of view', 60, 110, 1], ['masterVolume', 'Master volume', 0, 1, 0.05], ['sfxVolume', 'Effects volume', 0, 1, 0.05], ['musicVolume', 'Music volume', 0, 1, 0.05]]
        .map(([k, l, a, b, st]) => `<div class="setting"><span>${l}</span><input type="range" min="${a}" max="${b}" step="${st}" data-k="${k}" value="${s[k]}"><span class="v">${s[k]}</span></div>`).join('')}
      <div class="setting"><span>Graphics quality</span><select data-q><option value="low">Low</option><option value="medium">Medium</option><option value="high">High</option></select><span></span></div>
      <div class="setting"><span>Invert mouse Y</span><input type="checkbox" data-c="invertY" ${s.invertY ? 'checked' : ''}><span></span></div>
      <div class="setting"><span>Damage numbers</span><input type="checkbox" data-c="showDamageNumbers" ${s.showDamageNumbers ? 'checked' : ''}><span></span></div>
      <h3>Controls</h3><div class="controls-list">${CONTROLS.map(([k, v]) => `<span class="kbd">${k}</span><span>${v}</span>`).join('')}</div>
      <div class="row" style="margin-top:20px"><div class="spacer"></div><button class="btn danger reset">Reset progress</button></div></div>`;
    main.querySelectorAll('input[type=range]').forEach((inp) => inp.addEventListener('input', () => {
      s[inp.dataset.k] = +inp.value; inp.parentElement.querySelector('.v').textContent = inp.value;
      this.audio?.setVolumes?.({ master: s.masterVolume, sfx: s.sfxVolume, music: s.musicVolume });
      saveProfile();
    }));
    const q = main.querySelector('[data-q]'); q.value = s.quality;
    q.addEventListener('change', () => { s.quality = q.value; saveProfile(); });
    main.querySelectorAll('[data-c]').forEach((c) => c.addEventListener('change', () => { s[c.dataset.c] = c.checked; saveProfile(); }));
    main.querySelector('.reset').addEventListener('click', () => {
      if (!confirm('Reset all silver, unlocks and stats?')) return;
      resetProfile();
      this._go('settings');
    });
  }

  dispose() {
    this._sessOff?.forEach((f) => f());
    window.removeEventListener('resize', this._resize);
    this.el.remove();
    for (const { r } of this.robots) r.dispose();
    this.scene.traverse((o) => { o.geometry?.dispose?.(); if (o.material && !o.material.userData?.shared) o.material.dispose?.(); });
  }
}
