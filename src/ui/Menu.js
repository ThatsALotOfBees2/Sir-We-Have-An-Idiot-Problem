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
  constructor({ renderer, audio, profile, uiRoot, lastSummary, onPlay }) {
    this.renderer = renderer; this.audio = audio; this.profile = profile; this.onPlay = onPlay; this.lastSummary = lastSummary;
    this.screen = 'deploy'; this.armoryTab = 'weapons';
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
    const nav = [['deploy', 'Deploy'], ['loadout', 'Loadout'], ['armory', 'Armory'], ['bestiary', 'Bestiary'], ['settings', 'Settings']];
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
    window.removeEventListener('resize', this._resize);
    this.el.remove();
    for (const { r } of this.robots) r.dispose();
    this.scene.traverse((o) => { o.geometry?.dispose?.(); if (o.material && !o.material.userData?.shared) o.material.dispose?.(); });
  }
}
