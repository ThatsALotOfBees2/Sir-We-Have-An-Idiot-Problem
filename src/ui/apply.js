// Applies profile.settings to everything outside the 3D renderer: CSS custom
// properties / data attributes on :root (HUD scale, text size, colour-vision
// mode, reduce motion, crosshair, hit markers, damage numbers, glass), audio
// bus volumes and input (key bindings, hold/toggle modes).
//
//   applyUi(settings)                    :root vars + data-* (cheap, call on every change)
//   applyAudio(audio, settings)          bus volumes (master/music/sfx/ui/announcer)
//   applyInput(input, settings)          key bindings + hold/toggle modes
//   applyAll(settings, {audio, input})   all of the above
//   onSettingsChange(fn) -> off          fn(keys[]) after settingsChanged()
//   settingsChanged(keys)                announce a change (Game re-applies render / FOV, HUD rebuilds)
//
// Viewport factors (kept up to date on resize):
//   --uiz     menus / modals are laid out on a 1280x720 reference and zoomed by this
//   --hud-vp  HUD viewport factor (1 at 1280x720 .. ~1.35 at 1920x1080), multiplied by --hud-scale
import { applyBindings } from '../core/input.js';

const root = () => document.documentElement;
const listeners = new Set();

export function onSettingsChange(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export function settingsChanged(keys = []) {
  for (const fn of [...listeners]) { try { fn(keys); } catch (e) { console.warn('[settings] listener failed', e); } }
}

function viewport() {
  const w = innerWidth || 1280, h = innerHeight || 720;
  const uiz = Math.max(0.6, Math.min(w / 1280, h / 720));
  const hud = Math.max(0.75, Math.min(1.6, Math.min(w / 1280, h / 720) ** 0.75));
  const r = root();
  r.style.setProperty('--uiz', uiz.toFixed(4));
  r.style.setProperty('--hud-vp', hud.toFixed(4));
}
let vpBound = false;
function bindViewport() {
  if (vpBound || typeof window === 'undefined') return;
  vpBound = true;
  window.addEventListener('resize', viewport);
  viewport();
}

const clamp = (v, a, b, d) => (typeof v === 'number' && isFinite(v) ? Math.max(a, Math.min(b, v)) : d);

export function applyUi(s = {}) {
  if (typeof document === 'undefined') return;
  bindViewport();
  const r = root(), st = r.style, ds = r.dataset;
  st.setProperty('--hud-scale', String(clamp(s.hudScale, 0.6, 1.5, 1)));
  st.setProperty('--ts', String(clamp(s.textScale, 0.9, 1.5, 1)));
  st.setProperty('--crosshair-color', typeof s.crosshairColor === 'string' ? s.crosshairColor : '#ffffff');
  st.setProperty('--crosshair-size', clamp(s.crosshairSize, 3, 24, 9) + 'px');
  ds.cvd = ['deutan', 'protan', 'tritan'].includes(s.cvd) ? s.cvd : 'off';
  ds.reduceMotion = s.reduceMotion ? '1' : '0';
  ds.xh = ['cross', 'dot', 'cross-dot', 'circle', 'off'].includes(s.crosshairStyle) ? s.crosshairStyle : 'cross';
  ds.hitmarkers = s.hitMarkers === false ? '0' : '1';
  ds.dmgnum = s.showDamageNumbers === false ? '0' : '1';
  ds.minimap = s.minimap === 'off' ? 'off' : (['s', 'm', 'l'].includes(s.minimapSize) ? s.minimapSize : 'm');
  ds.subtitles = s.subtitles === false ? '0' : '1';
  // the Low preset (or 'auto' resolved to low) drops backdrop blur in menus too
  const q = s.quality === 'auto' ? s.autoQuality?.preset : s.quality;
  ds.glass = q === 'low' ? 'flat' : 'blur';
}

export function applyAudio(audio, s = {}) {
  audio?.setVolumes?.({
    master: clamp(s.masterVolume, 0, 1, 0.8), music: clamp(s.musicVolume, 0, 1, 0.5), sfx: clamp(s.sfxVolume, 0, 1, 0.9),
    ui: clamp(s.uiVolume, 0, 1, 0.8), announcer: clamp(s.announcerVolume, 0, 1, 1),
  });
}

export function applyInput(input, s = {}) {
  applyBindings(s.bindings || {});
  input?.setToggleModes?.({ aim: s.aimMode, crouch: s.crouchMode, sprint: s.sprintMode });
}

export function applyAll(s, { audio = null, input = null } = {}) {
  applyUi(s); applyAudio(audio, s); applyInput(input, s);
}
