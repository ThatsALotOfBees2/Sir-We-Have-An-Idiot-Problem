// App entry: owns the renderer, input and audio, and switches between the
// main menu and a game session.
//
// URL params (for testing):
//   ?play=<mapId>      skip the menu and start a run on that map
//   &round=<n>         start at round n        &god=1   invulnerable player
//   &credits=<n>       bonus starting credits  &xp=<n>  bonus starting XP
//   &quality=auto|low|medium|high|ultra        &nosave=1 don't record the run
//   render test overrides (not saved): &dynres=0|1 &ao=0|1 &aa=none|fxaa|smaa &rscale=0.5..1
//     &shadows=off|low|medium|high|ultra &bloom=0|1 &grade=0|1 &camfx=0|1   (src/render/quality.js)
//
// Co-op (src/net/, see ARCHITECTURE.md "Co-op multiplayer"):
//   ?net=local          use a BroadcastChannel transport (two tabs of one browser) instead of PeerJS
//   ?coop=host[&code=X][&autostart=<mapId>][&players=2]   host a room; autostart deploys once N players are in
//   ?coop=join&code=X   join a room (auto-ready)          &name=<callsign>
//   (with ?net=local the default code is 'LOCAL')
import * as THREE from 'three';
import './ui/ui.css';
import { Input } from './core/input.js';
import { createAudio } from './core/audio.js';
import { loadProfile, saveProfile, sanitizeLoadout } from './core/save.js';
import { MainMenu } from './ui/Menu.js';
import { MAPS } from './data/maps.js';
import { Game } from './game/Game.js';
import { preloadMapAssets } from './world/MapBuilder.js';
import { NetSession } from './net/NetSession.js';
import { resolveQuality, isDirect } from './render/quality.js';
import { LOCAL_TEST_CODE } from './net/protocol.js';
import { applyAll, onSettingsChange, settingsChanged } from './ui/apply.js';
import { mountIcons } from './ui/icons.js';

const params = new URLSearchParams(location.search);
const canvasHost = document.getElementById('app');
const uiRoot = document.getElementById('ui');

const profile = loadProfile();
if (params.get('quality')) profile.settings.quality = params.get('quality');

// Renderer (owner: RENDER). Canvas MSAA only helps the direct (no-post) path used by
// 'low'; with the post stack the scene renders into HDR targets and SMAA/FXAA do the AA,
// so a multisampled canvas would only cost bandwidth.
const bootQ = resolveQuality(profile.settings.quality, null, profile.settings);
const renderer = new THREE.WebGLRenderer({
  antialias: isDirect(bootQ), powerPreference: 'high-performance', preserveDrawingBuffer: params.has('shot'), stencil: false,
});
THREE.ColorManagement.enabled = true;
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.shadowMap.type = THREE.PCFShadowMap; // r187 removed PCFSoftShadowMap (PCF now filters with a Vogel disk)
canvasHost.appendChild(renderer.domElement);

const input = new Input(renderer.domElement);
const audio = createAudio();
// Settings (src/ui/settings/): :root vars, audio buses, key bindings + hold/toggle modes
applyAll(profile.settings, { audio, input });
mountIcons();

const unlockAudio = () => { audio.unlock?.(); };
window.addEventListener('pointerdown', unlockAudio, { once: false });
window.addEventListener('keydown', unlockAudio, { once: false });

// UI hover tick on buttons (menus and in-game panels)
let hoverEl = null;
uiRoot.addEventListener('mouseover', (e) => {
  const b = e.target.closest?.('button, .btn, [data-nav]');
  if (b === hoverEl) return;
  hoverEl = b;
  if (b && !b.disabled) audio.play?.('ui_hover', { volume: 0.6 });
});

let current = null; // MainMenu | Game
let loading = false;
let session = null;  // co-op NetSession (survives menu <-> game switches)
const netKind = params.get('net') === 'local' ? 'local' : 'peer';

function showLoading(text) {
  let el = document.getElementById('loading');
  if (!el) { el = document.createElement('div'); el.id = 'loading'; document.body.appendChild(el); }
  el.innerHTML = `<div class="loading-inner"><div class="loading-spinner"></div><div class="loading-text">${text}</div></div>`;
  el.style.display = 'flex';
}
/** Update the loading screen's text without rebuilding it (Game.init stages). */
function setLoadingText(text) { const t = document.querySelector('#loading .loading-text'); if (t) t.textContent = text; }
function hideLoading() { stopLoadWatch(); const el = document.getElementById('loading'); if (el) el.style.display = 'none'; }

// While a run loads: show download progress, any error and a way out, so a slow
// connection or a GPU problem never looks like a silent hang.
let loadWatch = null;
function startLoadWatch() {
  stopLoadWatch();
  try { performance.setResourceTimingBufferSize?.(2000); } catch { /* ignore */ }
  const t0 = performance.now();
  let lastBytes = -1, lastChange = t0, err = null;
  const onErr = (e) => { err = String(e?.message || e?.reason?.message || e?.reason || 'unknown error'); };
  const onLost = (e) => { e.preventDefault?.(); err = 'the graphics driver dropped the WebGL context (out of video memory?)'; };
  window.addEventListener('error', onErr);
  window.addEventListener('unhandledrejection', onErr);
  renderer.domElement.addEventListener('webglcontextlost', onLost);
  const tick = () => {
    const inner = document.querySelector('#loading .loading-inner');
    if (!inner) return;
    let sub = inner.querySelector('.loading-sub');
    if (!sub) { sub = document.createElement('div'); sub.className = 'loading-sub'; inner.appendChild(sub); }
    let files = 0, bytes = 0;
    for (const r of performance.getEntriesByType('resource')) {
      if (!r.name.includes('/assets/') || /\.(js|css)(\?|$)/.test(r.name)) continue;
      files++; bytes += r.encodedBodySize || r.transferSize || 0;
    }
    const now = performance.now();
    if (bytes !== lastBytes) { lastBytes = bytes; lastChange = now; }
    const secs = Math.round((now - t0) / 1000), still = Math.round((now - lastChange) / 1000);
    const lines = [`${(bytes / 1e6).toFixed(1)} MB downloaded · ${files} files · ${secs} s`];
    if (still >= 8 && secs >= 12) lines.push(`no new data for ${still} s`);
    if (err) lines.push(`<span class="loading-err">Error: ${err.replace(/[<>&]/g, '')}</span>`);
    const slow = secs >= 30 || err;
    sub.innerHTML = lines.join('<br>') + (slow ? '<div class="loading-help">Taking too long? <button type="button" data-act="low">Reload on low graphics</button> <button type="button" data-act="menu">Reload page</button></div>' : '');
    if (slow && !sub.dataset.wired) {
      sub.dataset.wired = '1';
      sub.addEventListener('click', (e) => {
        const act = e.target?.dataset?.act; if (!act) return;
        if (act === 'low') { profile.settings.quality = 'low'; saveProfile(); }
        location.reload();
      });
    }
  };
  const iv = setInterval(tick, 500);
  loadWatch = () => {
    clearInterval(iv);
    window.removeEventListener('error', onErr);
    window.removeEventListener('unhandledrejection', onErr);
    renderer.domElement.removeEventListener('webglcontextlost', onLost);
    document.querySelector('#loading .loading-sub')?.remove();
  };
}
function stopLoadWatch() { loadWatch?.(); loadWatch = null; }

function clearUI() { uiRoot.innerHTML = ''; }

function goMenu(lastSummary = null, notice = null) {
  current?.dispose?.();
  current = null;
  clearUI();
  input.exitLock();
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.setRenderTarget(null);
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1; // menu backdrop look
  if (session && !session.closed) session.backToLobby();
  current = new MainMenu({ renderer, audio, input, profile, uiRoot, lastSummary, onPlay: startGame, coop, notice, startScreen: session && !session.closed ? 'coop' : null });
  hideLoading();
  audio.playMusic?.('menu');
}

async function startGame(loadout, debug = {}, net = null) {
  if (loading) return;
  loading = true;
  saveProfile();
  current?.dispose?.();
  current = null;
  clearUI();
  showLoading('Deploying to the front line…');
  startLoadWatch();
  // start the map's texture/HDRI downloads right away (buildWorld awaits the same cached promises)
  try { const md = MAPS[loadout.map] || MAPS.rust_canyon; preloadMapAssets(md, resolveQuality(profile.settings.quality, renderer, profile.settings)); } catch { /* optional */ }
  // let the loading screen paint
  await new Promise((r) => { requestAnimationFrame(() => requestAnimationFrame(r)); setTimeout(r, 120); }); // (rAF is paused in hidden tabs)
  try {
    const game = new Game({ renderer, input, audio, profile, loadout: { ...loadout }, uiRoot, debug, net, onExit: (summary) => goMenu(summary), onStage: setLoadingText });
    await game.init();
    current = game;
    if (net && net.closed) { loading = false; goMenu(null, 'The co-op session ended while loading.'); return; }
    // First click on the canvas captures the mouse (browser requires a gesture).
    input.requestLock();
  } catch (e) {
    console.error('[main] failed to start game', e);
    showLoading(`Failed to start: ${e.message}`);
    setTimeout(() => { hideLoading(); goMenu(); }, 3000);
    loading = false;
    return;
  }
  hideLoading();
  loading = false;
}

// ---------------------------------------------------------------- main loop
const clock = new THREE.Clock();
let fpsAcc = 0, fpsFrames = 0;
window.__FPS__ = 0;
// Settings > Graphics > Frame rate limit (0 = display refresh) and Settings > HUD > Show FPS
let nextFrameAt = 0;
const fpsEl = document.createElement('div');
fpsEl.className = 'fps-counter';
document.body.appendChild(fpsEl);
const syncFpsCounter = () => { fpsEl.style.display = profile.settings.showFps ? '' : 'none'; };
syncFpsCounter();
onSettingsChange(syncFpsCounter);
function frame(now) {
  requestAnimationFrame(frame);
  const limit = +profile.settings.fpsLimit || 0;
  if (limit > 0) {
    const step = 1000 / limit;
    if (now < nextFrameAt - 1) return; // too early: skip this display refresh (clock keeps running)
    nextFrameAt = Math.max(nextFrameAt + step, now + step * 0.5);
  } else nextFrameAt = 0;
  const raw = clock.getDelta();
  const dt = Math.min(raw, 0.1);
  fpsAcc += raw; fpsFrames++; // real elapsed time (the clamped dt would overstate the frame rate)
  if (fpsAcc >= 1) {
    window.__FPS__ = Math.round(fpsFrames / fpsAcc); fpsAcc = 0; fpsFrames = 0;
    if (profile.settings.showFps) fpsEl.textContent = `${window.__FPS__} FPS`;
  }
  if (!current) return;
  try {
    current.update(dt);
    current.render();
  } catch (e) {
    console.error('[main] frame error', e);
    window.__LAST_FRAME_ERROR__ = String(e?.stack || e);
  }
}
requestAnimationFrame(frame);

// Co-op: browsers stop requestAnimationFrame in hidden tabs. Keep a co-op
// simulation (especially the host's) ticking from a timer while hidden.
let hiddenLast = 0;
setInterval(() => {
  if (!document.hidden || !(current instanceof Game) || !current.ctx?.net) { hiddenLast = 0; return; }
  const now = performance.now();
  let el = hiddenLast ? Math.min((now - hiddenLast) / 1000, 1.5) : 0.05;
  hiddenLast = now;
  try { while (el > 0.001) { const s = Math.min(0.05, el); current.update(s); el -= s; } } catch (e) { console.error('[main] hidden tick', e); }
  clock.getDelta();
}, 50);

// ---------------------------------------------------------------- co-op
function debugFromParams() {
  return {
    startRound: +params.get('round') || 1,
    god: params.has('god'),
    credits: +params.get('credits') || 0,
    xp: +params.get('xp') || 0,
    noSave: params.has('nosave'),
  };
}
function adoptSession(s) {
  session = s;
  window.__NET__.session = s;
  s.on('start', ({ map }) => {
    sanitizeLoadout(profile);
    startGame({ ...profile.loadout, map }, debugFromParams(), s);
  });
  s.on('closed', ({ reason }) => {
    if (session === s) { session = null; window.__NET__.session = null; }
    if (reason === 'left') return;
    const text = reason === 'host-left' ? 'The host left — the squad was disbanded.' : `Disconnected: ${reason}`;
    if (current instanceof Game) goMenu(current.summary || null, text);
    else current?.showNotice?.(text);
  });
  s.on('notice', ({ text, kind }) => { if (current instanceof Game) current.ctx?.events.emit('notify', { text, kind }); });
  return s;
}
/** API the menu's Co-op screen uses. */
const coop = {
  kind: netKind,
  get session() { return session && !session.closed ? session : null; },
  async host(name, code = null) {
    coop.leave();
    return adoptSession(await NetSession.host({ transport: netKind, code: code || (netKind === 'local' ? LOCAL_TEST_CODE : null), name, profile }));
  },
  async join(code, name) {
    coop.leave();
    return adoptSession(await NetSession.join({ transport: netKind, code, name, profile }));
  },
  leave() { if (session) { const s = session; session = null; window.__NET__.session = null; s.leave(); } },
};

// ---------------------------------------------------------------- boot
// applySettings(): re-apply profile.settings everywhere (tests / console after editing profile.settings by hand)
const applySettingsNow = () => { applyAll(profile.settings, { audio, input }); settingsChanged(Object.keys(profile.settings)); };
window.__APP__ = { startGame, goMenu, profile, renderer, audio, input, coop, applySettings: applySettingsNow };
window.__NET__ = { session: null, coop };
const playMap = params.get('play');
const coopMode = params.get('coop');
if (coopMode === 'host' || coopMode === 'join') {
  goMenu();
  const name = params.get('name') || profile.netName || undefined;
  const code = params.get('code') || (netKind === 'local' ? LOCAL_TEST_CODE : '');
  const auto = params.get('autostart');
  const want = Math.max(1, +params.get('players') || 2);
  (async () => {
    try {
      if (coopMode === 'host') {
        const s = await coop.host(name, code);
        if (auto && MAPS_OK(auto)) s.setMap(auto);
        current?.refreshCoop?.();
        if (auto) {
          const tryStart = () => { if (!s.closed && s.state === 'lobby' && s.playerCount >= want) { s.deploy(); return true; } return false; };
          if (!tryStart()) { const off = s.on('change', () => { if (tryStart()) off(); }); }
        }
      } else {
        const s = await coop.join(code, name);
        s.setReady(true);
        current?.refreshCoop?.();
      }
    } catch (e) {
      console.warn('[coop] auto', coopMode, 'failed:', e.message);
      current?.showNotice?.(`Co-op: ${e.message}`);
      window.__NET__.error = e.message;
    }
  })();
} else if (playMap) {
  sanitizeLoadout(profile);
  startGame({ ...profile.loadout, map: playMap }, debugFromParams());
} else {
  goMenu();
}

function MAPS_OK(id) { return !!MAPS[id]; }
