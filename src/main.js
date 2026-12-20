// App entry: owns the renderer, input and audio, and switches between the
// main menu and a game session.
//
// URL params (for testing):
//   ?play=<mapId>      skip the menu and start a run on that map
//   &round=<n>         start at round n        &god=1   invulnerable player
//   &credits=<n>       bonus starting credits  &xp=<n>  bonus starting XP
//   &quality=low|medium|high                   &nosave=1 don't record the run
import * as THREE from 'three';
import './ui/ui.css';
import { Input } from './core/input.js';
import { createAudio } from './core/audio.js';
import { loadProfile, saveProfile, sanitizeLoadout } from './core/save.js';
import { MainMenu } from './ui/Menu.js';
import { Game } from './game/Game.js';

const params = new URLSearchParams(location.search);
const canvasHost = document.getElementById('app');
const uiRoot = document.getElementById('ui');

const renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance', preserveDrawingBuffer: params.has('shot') });
renderer.setSize(innerWidth, innerHeight);
renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
canvasHost.appendChild(renderer.domElement);

const input = new Input(renderer.domElement);
const audio = createAudio();
const profile = loadProfile();
if (params.get('quality')) profile.settings.quality = params.get('quality');
audio.setVolumes?.({ master: profile.settings.masterVolume, music: profile.settings.musicVolume, sfx: profile.settings.sfxVolume });

const unlockAudio = () => { audio.unlock?.(); };
window.addEventListener('pointerdown', unlockAudio, { once: false });
window.addEventListener('keydown', unlockAudio, { once: false });

let current = null; // MainMenu | Game
let loading = false;

function showLoading(text) {
  let el = document.getElementById('loading');
  if (!el) { el = document.createElement('div'); el.id = 'loading'; document.body.appendChild(el); }
  el.innerHTML = `<div class="loading-inner"><div class="loading-spinner"></div><div class="loading-text">${text}</div></div>`;
  el.style.display = 'flex';
}
function hideLoading() { const el = document.getElementById('loading'); if (el) el.style.display = 'none'; }

function clearUI() { uiRoot.innerHTML = ''; }

function goMenu(lastSummary = null) {
  current?.dispose?.();
  current = null;
  clearUI();
  input.exitLock();
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  current = new MainMenu({ renderer, audio, input, profile, uiRoot, lastSummary, onPlay: startGame });
  hideLoading();
  audio.playMusic?.('menu');
}

async function startGame(loadout, debug = {}) {
  if (loading) return;
  loading = true;
  saveProfile();
  current?.dispose?.();
  current = null;
  clearUI();
  showLoading('Deploying to the front line…');
  // let the loading screen paint
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  try {
    const game = new Game({ renderer, input, audio, profile, loadout: { ...loadout }, uiRoot, debug, onExit: (summary) => goMenu(summary) });
    await game.init();
    current = game;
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
function frame() {
  requestAnimationFrame(frame);
  const dt = Math.min(clock.getDelta(), 0.1);
  fpsAcc += dt; fpsFrames++;
  if (fpsAcc >= 1) { window.__FPS__ = Math.round(fpsFrames / fpsAcc); fpsAcc = 0; fpsFrames = 0; }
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

// ---------------------------------------------------------------- boot
window.__APP__ = { startGame, goMenu, profile, renderer, audio, input };
const playMap = params.get('play');
if (playMap) {
  sanitizeLoadout(profile);
  startGame({ ...profile.loadout, map: playMap }, {
    startRound: +params.get('round') || 1,
    god: params.has('god'),
    credits: +params.get('credits') || 0,
    xp: +params.get('xp') || 0,
    noSave: params.has('nosave'),
  });
} else {
  goMenu();
}
