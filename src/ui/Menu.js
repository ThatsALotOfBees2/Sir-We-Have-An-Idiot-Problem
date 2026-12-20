// Main menu shell ("Tactical Glass"): 3D backdrop, left rail, top bar and the
// screen router. Screens live in src/ui/menu/*.js. Contract: ARCHITECTURE.md "UI".
//
//   new MainMenu({renderer, audio, input, profile, uiRoot, lastSummary, onPlay, coop, notice, startScreen})
//   update(dt), render(), dispose(), refreshCoop(), showNotice(text)
//
// Layout: everything sits on a 1280x720 reference stage (.menu-stage) zoomed by --uiz (src/ui/apply.js).
import * as THREE from 'three';
import { ENEMIES } from '../data/enemies.js';
import { MAPS } from '../data/maps.js';
import { WEAPONS } from '../data/weapons.js';
import { STRATAGEMS } from '../data/stratagems.js';
import { sanitizeLoadout } from '../core/save.js';
import { createRobot } from '../models/robots.js';
import { mountIcons, ico } from './icons.js';
import { applyUi } from './apply.js';
import { esc, fmt, pad2, silver, mapImgUrl, h } from './menu/common.js';
import { screenDeploy } from './menu/deploy.js';
import { screenLoadout } from './menu/loadout.js';
import { screenArmory } from './menu/armory.js';
import { screenBestiary } from './menu/bestiary.js';
import { screenCoop } from './menu/coop.js';
import { screenAbout } from './menu/about.js';

const SCREENS = {
  deploy: screenDeploy, loadout: screenLoadout, armory: screenArmory, bestiary: screenBestiary, coop: screenCoop, about: screenAbout,
  settings: screenSettings,
};
const FULL = new Set(['settings']);
const BUILD = 'Build 1.0 · Profile saved locally';

export class MainMenu {
  constructor({ renderer, audio, input = null, profile, uiRoot, lastSummary, onPlay, coop = null, notice = null, startScreen = null }) {
    this.renderer = renderer; this.audio = audio; this.input = input; this.profile = profile; this.onPlay = onPlay; this.lastSummary = lastSummary;
    this.screen = SCREENS[startScreen] ? startScreen : 'deploy';
    this.coop = coop; this.notice = notice; this.coopStatus = ''; this.coopBusy = false;
    this.armoryTab = 'weapons'; this.armSel = null; this.bestSel = null; this.bestQuery = ''; this.bestRole = 'all'; this.loCat = 'all'; this.loPicker = null;
    this._sessOff = null; this._screenOff = null; this.disposed = false;
    mountIcons();
    applyUi(profile.settings);
    sanitizeLoadout(profile);
    this._watchSession();
    this._build3D();
    this.el = document.createElement('div');
    this.el.className = 'menu';
    uiRoot.appendChild(this.el);
    this._onKey = (e) => this._key(e);
    window.addEventListener('keydown', this._onKey);
    this._renderDom();
  }

  // ---------------------------------------------------------------- 3D backdrop
  _build3D() {
    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0d10);
    scene.fog = new THREE.Fog(0x16110d, 14, 46);
    const cam = new THREE.PerspectiveCamera(44, innerWidth / innerHeight, 0.1, 200);
    scene.add(new THREE.HemisphereLight(0xffd2a8, 0x1a1410, 0.9));
    const sun = new THREE.DirectionalLight(0xffb070, 2.6); sun.position.set(-6, 9, 8); scene.add(sun);
    const rim = new THREE.DirectionalLight(0xff4020, 2.4); rim.position.set(7, 4, -9); scene.add(rim);
    const fill = new THREE.DirectionalLight(0x6aa0ff, 0.5); fill.position.set(8, 2, 10); scene.add(fill);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(60, 48), new THREE.MeshStandardMaterial({ color: 0x241a14, roughness: 1, transparent: true, opacity: 0.9 }));
    ground.rotation.x = -Math.PI / 2; scene.add(ground);
    this.robots = [];
    const want = ['scrapper', 'ranger', 'brute', 'gunner', 'shieldbearer', 'scrapper', 'skitter', 'ranger', 'tank', 'titan'];
    const ids = want.filter((id) => ENEMIES[id]);
    const slots = [[3.2, 0], [5.6, -1.2], [8.4, 0.4], [10.6, -2.4], [6.6, -4.2], [12.6, -0.6], [4.2, 2.2], [9.4, -6], [14.5, -6.5], [8.5, -15]];
    ids.forEach((id, i) => {
      let r;
      try { r = createRobot(id); } catch (e) { console.warn('[menu] robot', id, e); return; }
      const [x, z] = slots[i] || [6 + i, -i];
      r.root.position.set(x, 0, z);
      r.root.rotation.y = -0.25 + Math.sin(i * 1.7) * 0.15;
      scene.add(r.root);
      this.robots.push({ r, anim: { state: i % 3 === 0 ? 'idle' : 'walk', speed: 0.9, moving: i % 3 !== 0, time: i * 0.7, aimYaw: 0, aimPitch: 0, hitFlash: 0, cloak: 0 } });
    });
    this.scene = scene; this.cam = cam;
    this._bgId = null; this._bgTex = null;
    this._resize = () => { this.renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); this._fitBg(); };
    window.addEventListener('resize', this._resize);
    this._resize();
  }
  /** Backdrop photo behind the robots: the selected battlefield (cover-fitted). */
  setBackdrop(mapId) {
    if (this._bgId === mapId || this.disposed) return;
    this._bgId = mapId;
    const url = mapImgUrl(mapId);
    if (!url) { this._bgTex?.dispose(); this._bgTex = null; this.scene.background = new THREE.Color(0x0b0d10); return; }
    new THREE.TextureLoader().load(url, (tex) => {
      if (this.disposed || this._bgId !== mapId) { tex.dispose(); return; }
      tex.colorSpace = THREE.SRGBColorSpace;
      this._bgTex?.dispose();
      this._bgTex = tex; this.scene.background = tex;
      const m = MAPS[mapId];
      if (m?.theme?.fog != null) this.scene.fog.color.set(m.theme.fog).multiplyScalar(0.28);
      this._fitBg();
    }, undefined, () => {});
  }
  _fitBg() {
    const t = this._bgTex; if (!t?.image) return;
    const ia = t.image.width / t.image.height, va = innerWidth / innerHeight;
    if (va > ia) { t.repeat.set(1, ia / va); t.offset.set(0, (1 - ia / va) / 2); } else { t.repeat.set(va / ia, 1); t.offset.set((1 - va / ia) / 2, 0); }
  }

  /** Bestiary: show one robot (id) in the backdrop instead of the army; null restores the army. */
  setShowcase(id) {
    if (this.disposed || (this._show?.id ?? null) === (id ?? null)) return;
    if (this._show) { this.scene.remove(this._show.r.root); this._show.r.dispose?.(); this._show = null; }
    for (const { r } of this.robots) r.root.visible = !id;
    this.cam.clearViewOffset();
    if (!id) return;
    let r;
    try { r = createRobot(id); } catch (e) { console.warn('[menu] showcase', id, e); return; }
    r.root.position.set(0, 0, -30);
    this.scene.add(r.root);
    const H = Math.max(0.8, r.height || ENEMIES[id]?.height || 2);
    this._show = { id, r, H, anim: { state: 'idle', speed: 0, moving: false, time: 0, aimYaw: 0, aimPitch: 0, hitFlash: 0, cloak: 0 } };
  }
  _updateShowcase(dt) {
    const s = this._show, c = this.cam;
    s.anim.time += dt; s.r.update(dt, s.anim);
    s.r.root.rotation.y = Math.sin(s.anim.time * 0.35) * 0.7 + 0.3;
    const H = s.H, d = 2.2 + H * 1.75;
    c.position.set(0, H * 0.6, -30 + d); c.lookAt(0, H * 0.48, -30);
    // centre the robot over the bestiary's middle column (~60% of the 1280 stage)
    const w = innerWidth, hh = innerHeight;
    c.setViewOffset(w, hh, -(0.6 - 0.5) * w, 0, w, hh);
  }

  update(dt) {
    if (this._show) { this._updateShowcase(dt); this._screenOff?.update?.(dt); return; }
    for (const { r, anim } of this.robots) {
      anim.time += dt;
      if (anim.moving) anim.speed = 0.9 + Math.sin(anim.time * 0.3) * 0.2;
      r.update(dt, anim);
    }
    const t = performance.now() / 1000;
    this.cam.position.set(-1.2 + Math.sin(t / 9) * 0.8, 2.6 + Math.sin(t / 7) * 0.15, 15);
    this.cam.lookAt(5.5 + Math.sin(t / 11) * 0.4, 2.4, -2);
    this._screenOff?.update?.(dt);
  }
  /** Called by the main loop every frame: draws the 3D backdrop. */
  render() { this.renderer.render(this.scene, this.cam); }

  // ---------------------------------------------------------------- routing
  _go(screen) {
    if (!SCREENS[screen]) screen = 'deploy';
    if (screen !== this.screen) this.audio?.play(screen === 'deploy' ? 'ui_back' : 'ui_click');
    this.screen = screen; this.loPicker = null;
    this._renderDom();
  }
  /** Re-render the current screen only (keeps scroll positions of the rail). */
  rerender() { this._renderDom(); }

  _armoryNew() {
    const p = this.profile;
    let n = 0;
    for (const w of Object.values(WEAPONS)) if (w.purchasable !== false && w.slot !== 'support' && !p.unlocked.weapons.includes(w.id) && p.silver >= (w.silverCost || 0)) n++;
    for (const s of Object.values(STRATAGEMS)) if (!p.unlocked.stratagems.includes(s.id) && p.silver >= (s.silverCost || 0)) n++;
    for (const m of Object.values(MAPS)) if (!p.unlocked.maps.includes(m.id) && p.silver >= (m.silverCost || 0)) n++;
    return n;
  }
  _navMeta(k) {
    if (k === 'deploy') return 'Solo';
    if (k === 'coop') return this.coop?.session ? `${this.coop.session.playerCount}/4` : '0/4';
    if (k === 'armory') { const n = this._armoryNew(); return n ? `<span class="t-silver">${n} affordable</span>` : ''; }
    if (k === 'bestiary') return `${Object.keys(ENEMIES).length}`;
    return '';
  }

  _renderDom() {
    this._screenOff?.dispose?.(); this._screenOff = null;
    const p = this.profile, full = FULL.has(this.screen);
    const nav = [['deploy', 'Deploy'], ['coop', 'Co-op'], ['loadout', 'Loadout'], ['armory', 'Armory'], ['bestiary', 'Bestiary'], ['settings', 'Settings']];
    const best = Math.max(0, ...Object.values(p.stats.bestRound || {}));
    const name = this.coop?.session?.self?.name || p.netName || 'Trooper-07';
    this.el.className = 'menu' + (full ? ' full' : '') + ` scr-${this.screen}`;
    this.el.innerHTML = `
      <div class="menu-shade"></div>
      <div class="menu-stage">
        ${full ? '' : `<aside class="menu-side">
          <div class="logo">
            <div class="l1">${ico('mark')}<span>Defence Directive 07</span></div>
            <div class="l2">Sir, we have<br>an <em>idiot</em><br>problem</div>
          </div>
          <p class="tagline">Hold five chokepoints against the robot invasion. The idiot in question is, statistically, you.</p>
          <nav class="nav">
            ${nav.map(([k, l], i) => `<button data-nav="${k}" class="${this.screen === k ? 'on' : ''}"><span class="n">${pad2(i + 1)}</span>${l}<span class="meta">${this._navMeta(k)}</span></button>`).join('')}
            <button data-nav="about" class="minor ${this.screen === 'about' ? 'on' : ''}"><span class="n">${pad2(nav.length + 1)}</span>About &amp; credits</button>
          </nav>
          <div class="stats">
            <div><div class="num v">${fmt(p.stats.runs)}</div><div class="label">Runs</div></div>
            <div><div class="num v">${fmt(p.stats.wins)}</div><div class="label">Wins</div></div>
            <div><div class="num v">${fmt(p.stats.kills)}</div><div class="label">Kills</div></div>
            <div><div class="num v">${best ? 'R' + best : '—'}</div><div class="label">Best</div></div>
          </div>
          <div class="label build">${BUILD}</div>
        </aside>
        <div class="menu-top">
          <div class="who"><div class="av">${ico('user')}</div><div><div class="name">${esc(name)}</div><div class="label">Callsign</div></div></div>
          <div class="glass glass--s wallet"><span class="label">Silver</span>${silver(p.silver)}</div>
        </div>`}
        <div class="menu-main"></div>
      </div>`;
    this.el.querySelectorAll('[data-nav]').forEach((b) => b.addEventListener('click', () => this._go(b.dataset.nav)));
    const main = this.el.querySelector('.menu-main');
    this.main = main;
    try { this._screenOff = SCREENS[this.screen](this, main) || null; }
    catch (e) { console.error('[menu] screen', this.screen, e); main.innerHTML = `<div class="note danger">Screen failed to load: ${esc(e.message)}</div>`; }
    if (this.notice && !full) {
      const n = h(`<div class="glass glass--strong menu-notice"><span class="t-warning">${ico('triangle-alert')}</span><span class="grow"></span><button class="btn small ghost">${ico('x', 'i--s')}Dismiss</button></div>`);
      n.querySelector('.grow').textContent = this.notice;
      n.querySelector('button').addEventListener('click', () => { this.notice = null; n.remove(); });
      main.prepend(n);
    }
    if (this.screen === 'deploy' || this.screen === 'loadout') this.setBackdrop(p.loadout.map);
  }

  /** Refresh just the silver wallet + rail metas (after a purchase). */
  refreshChrome() {
    const w = this.el.querySelector('.wallet .cur');
    if (w) w.outerHTML = silver(this.profile.silver);
    for (const b of this.el.querySelectorAll('.nav [data-nav]')) { const m = b.querySelector('.meta'); if (m) m.innerHTML = this._navMeta(b.dataset.nav); }
  }

  _key(e) {
    if (this.disposed || e.defaultPrevented || e.repeat) return;
    const t = e.target;
    if (t && (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
    if (this._screenOff?.key?.(e)) { e.preventDefault(); return; }
    if (e.key === 'Escape' && this.screen !== 'deploy') {
      if (this.screen === 'settings' && this._screenOff?.mounted?.()) return; // the settings panel handles its own Back / Esc
      e.preventDefault(); this._go('deploy');
    }
  }

  // ---------------------------------------------------------------- co-op hooks (main.js)
  /** Show a dismissable message (e.g. "host left"). */
  showNotice(text) { this.notice = text; this._renderDom(); }
  /** Re-render after the co-op session changed (called by main.js too). */
  refreshCoop() { this._watchSession(); if (this.screen === 'coop') this._renderDom(); else this._renderNavOnly(); }
  _renderNavOnly() { const m = this.el?.querySelector('[data-nav="coop"] .meta'); if (m) m.innerHTML = this._navMeta('coop'); }
  _watchSession() {
    const s = this.coop?.session || null;
    if (this._watched === s) return;
    this._sessOff?.forEach((f) => f());
    this._sessOff = null; this._watched = s;
    if (!s) return;
    this._sessOff = [
      s.on('change', () => { if (this.screen === 'coop') this._screenOff?.refresh?.(); this._renderNavOnly(); }),
      s.on('closed', () => { this._watched = null; this._sessOff = null; if (this.screen === 'coop') this._renderDom(); else this._renderNavOnly(); }),
      s.on('notice', ({ text }) => { this.coopStatus = text; if (this.screen === 'coop') { const st = this.el.querySelector('.coop-status'); if (st) st.textContent = text; } }),
    ];
  }

  deploy() { this.audio?.play('round_start'); this.onPlay({ ...this.profile.loadout }); }

  dispose() {
    this.disposed = true;
    this._screenOff?.dispose?.(); this._screenOff = null;
    this._sessOff?.forEach((f) => f());
    window.removeEventListener('resize', this._resize);
    window.removeEventListener('keydown', this._onKey);
    this.el.remove();
    if (this._show) { this._show.r.dispose?.(); this._show = null; }
    for (const { r } of this.robots) r.dispose?.();
    this._bgTex?.dispose();
    this.scene.traverse((o) => { if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose?.(); if (o.material && !o.material.userData?.shared) o.material.dispose?.(); });
  }
}

// ---------------------------------------------------------------- settings (full screen)
// The schema-driven settings panel lives in ./settings/Settings.js (mountSettings).
const settingsModules = import.meta.glob('./settings/Settings.js');
function screenSettings(menu, main) {
  let api = null, dead = false;
  const back = () => menu._go('deploy');
  const loader = settingsModules['./settings/Settings.js'];
  if (!loader) {
    main.innerHTML = `<div class="scr-head"><div class="label">Main menu · 06</div><div class="ttl">Settings</div><div class="sub">Settings are being installed. Try again in a moment.</div></div><button class="btn" data-back>${ico('chevron-left')}Back</button>`;
    main.querySelector('[data-back]').addEventListener('click', back);
    return null;
  }
  loader().then((mod) => {
    if (dead) return;
    api = mod.mountSettings(main, { profile: menu.profile, audio: menu.audio, input: menu.input, render: null, ctx: null, onBack: back });
  }).catch((e) => {
    console.error('[menu] settings failed', e);
    if (dead) return;
    main.innerHTML = `<div class="note danger">Settings failed to load: ${esc(e.message)}</div><button class="btn" data-back style="margin-top:14px">${ico('chevron-left')}Back</button>`;
    main.querySelector('[data-back]').addEventListener('click', back);
  });
  // until the panel is mounted (loading / failed), the menu's own Esc goes back
  return { mounted: () => !!api, dispose() { dead = true; api?.dispose?.(); api = null; } };
}
