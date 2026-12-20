// Persistent player profile (localStorage). Meta progression lives here:
// silver, unlocks, loadout, lifetime stats and settings.
import { WEAPONS } from '../data/weapons.js';
import { STRATAGEMS, LOADOUT_SLOTS } from '../data/stratagems.js';
import { MAPS } from '../data/maps.js';

const KEY = 'swhaip.profile.v1';

export const DEFAULT_SETTINGS = {
  // ---- gameplay
  sensitivity: 1.0,     // mouse look multiplier
  adsSensitivity: 1.0,  // extra multiplier while aiming down sights (on top of the zoom-matched scale)
  fov: 80,              // degrees (vertical-ish FOV of main camera)
  invertY: false,
  aimMode: 'hold',      // 'hold' | 'toggle'  (src/core/input.js toggle modes)
  crouchMode: 'hold',   // 'hold' | 'toggle'
  sprintMode: 'hold',   // 'hold' | 'toggle' (toggle = latched until you stop moving forward)
  cameraShake: 1,       // 0..1
  headBob: 1,           // 0..1
  // ---- audio (0..1)
  masterVolume: 0.8,
  musicVolume: 0.5,
  sfxVolume: 0.9,
  uiVolume: 0.8,
  announcerVolume: 1,
  // ---- graphics
  quality: 'auto',      // 'auto' | 'low' | 'medium' | 'high' | 'ultra'  (src/render/quality.js)
  // graphics overrides (Settings > Graphics; 'preset' = follow the quality preset)
  gfxScale: 1,          // resolution scale 0.5..1
  gfxShadows: 'preset', // 'preset'|'off'|'low'|'medium'|'high'|'ultra'
  gfxAO: 'preset',      // 'preset'|'on'|'off'
  gfxAA: 'preset',      // 'preset'|'none'|'fxaa'|'smaa'
  gfxBloom: 'preset',   // 'preset'|'on'|'off'
  gfxDynRes: 'preset',  // 'preset'|'on'|'off'
  gfxParticles: 'preset', // 'preset'|'low'|'medium'|'high'  (q.particleScale)
  gfxFoliage: 'preset',   // 'preset'|'low'|'medium'|'high'  (q.grassDensity / detailDensity)
  gfxTextures: 'preset',  // 'preset'|'low'|'medium'|'high' (q.texRes / anisotropy; next deploy)
  gfxGrade: 'preset',     // 'preset'|'on'|'off' colour grading
  gfxCamFx: 'preset',     // 'preset'|'on'|'off' camera effects master switch
  gfxBrightness: 0,     // exposure offset in stops, -1..1
  fxVignette: true, fxGrain: true, fxChroma: true, // camera effects
  fpsLimit: 0,          // 0 = display refresh, else 30/60/120/144 (main loop)
  showFps: false,
  gfxVersion: 2,
  // ---- HUD
  hudScale: 1,          // 0.7..1.3
  minimap: 'on',        // 'on' | 'off'
  minimapSize: 'm',     // 's' | 'm' | 'l'
  crosshairStyle: 'cross', // 'cross' | 'dot' | 'cross-dot' | 'circle' | 'off'
  crosshairColor: '#ffffff',
  crosshairSize: 9,     // px
  hitMarkers: true,
  showDamageNumbers: true,
  subtitles: true,      // captions for announcer cues
  // ---- accessibility
  cvd: 'off',           // 'off' | 'deutan' | 'protan' | 'tritan'  (:root[data-cvd])
  reduceMotion: false,
  textScale: 1,         // 1 | 1.15 | 1.3
  // ---- controls: {action: [primary, alternate]} overrides of core/input.js BINDINGS
  bindings: {},
};

function defaults() {
  const unlockedWeapons = Object.values(WEAPONS).filter((w) => w.unlockedByDefault).map((w) => w.id);
  const unlockedStrats = Object.values(STRATAGEMS).filter((s) => s.unlockedByDefault).map((s) => s.id);
  const unlockedMaps = Object.values(MAPS).filter((m) => m.unlockedByDefault).map((m) => m.id);
  return {
    version: 1,
    silver: 0,
    unlocked: { weapons: unlockedWeapons, stratagems: unlockedStrats, maps: unlockedMaps },
    loadout: { primary: 'ar_warden', secondary: 'p_sidekick', stratagems: unlockedStrats.slice(0, LOADOUT_SLOTS), map: 'rust_canyon' },
    stats: { runs: 0, wins: 0, kills: 0, bossesKilled: 0, silverEarned: 0, bestRound: {} },
    settings: { ...DEFAULT_SETTINGS, bindings: {} },
  };
}

let profile = null;

export function loadProfile() {
  if (profile) return profile;
  const base = defaults();
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const p = JSON.parse(raw);
      profile = {
        ...base, ...p,
        unlocked: {
          weapons: uniq([...base.unlocked.weapons, ...(p.unlocked?.weapons || [])]).filter((id) => WEAPONS[id]),
          stratagems: uniq([...base.unlocked.stratagems, ...(p.unlocked?.stratagems || [])]).filter((id) => STRATAGEMS[id]),
          maps: uniq([...base.unlocked.maps, ...(p.unlocked?.maps || [])]).filter((id) => MAPS[id]),
        },
        loadout: { ...base.loadout, ...(p.loadout || {}) },
        stats: { ...base.stats, ...(p.stats || {}) },
        settings: migrateSettings({ ...DEFAULT_SETTINGS, ...(p.settings || {}) }, p.settings || {}),
      };
    } else profile = base;
  } catch (e) {
    console.warn('[save] corrupt profile, resetting', e);
    profile = base;
  }
  sanitizeLoadout(profile);
  return profile;
}

export function saveProfile() {
  if (!profile) return;
  try { localStorage.setItem(KEY, JSON.stringify(profile)); } catch (e) { console.warn('[save] failed', e); }
}

/** Reset progress (silver, unlocks, loadout, stats). Settings and callsign are kept (same object). */
export function resetProfile() {
  const d = defaults();
  if (profile) {
    const keep = { settings: profile.settings, netName: profile.netName };
    for (const k of Object.keys(profile)) delete profile[k];
    Object.assign(profile, d, { settings: keep.settings });
    if (keep.netName) profile.netName = keep.netName;
  } else profile = d;
  saveProfile();
  return profile;
}

/** Reset only the settings (keeps silver, unlocks, stats). keys: optional subset to reset. */
export function resetSettings(keys = null) {
  const p = loadProfile();
  for (const k of keys || Object.keys(DEFAULT_SETTINGS)) {
    if (!(k in DEFAULT_SETTINGS)) continue;
    const d = DEFAULT_SETTINGS[k];
    p.settings[k] = d && typeof d === 'object' ? JSON.parse(JSON.stringify(d)) : d;
  }
  saveProfile();
  return p.settings;
}

export function isUnlocked(kind, id) { return loadProfile().unlocked[kind].includes(id); }

/** kind: 'weapons' | 'stratagems' | 'maps'. Returns true on success. */
export function purchase(kind, id) {
  const p = loadProfile();
  const table = kind === 'weapons' ? WEAPONS : kind === 'stratagems' ? STRATAGEMS : MAPS;
  const def = table[id];
  if (!def || p.unlocked[kind].includes(id)) return false;
  if (p.silver < def.silverCost) return false;
  p.silver -= def.silverCost;
  p.unlocked[kind].push(id);
  saveProfile();
  return true;
}

export function addSilver(n) { const p = loadProfile(); p.silver += Math.max(0, Math.round(n)); saveProfile(); }

/** Record the end of a run. summary: {mapId, won, roundsCleared, kills, bossesKilled, silver} */
export function recordRun(summary) {
  const p = loadProfile();
  p.stats.runs++;
  if (summary.won) p.stats.wins++;
  p.stats.kills += summary.kills || 0;
  p.stats.bossesKilled += summary.bossesKilled || 0;
  p.stats.silverEarned += summary.silver || 0;
  p.stats.bestRound[summary.mapId] = Math.max(p.stats.bestRound[summary.mapId] || 0, summary.roundsCleared || 0);
  p.silver += summary.silver || 0;
  saveProfile();
}

export function sanitizeLoadout(p = loadProfile()) {
  const u = p.unlocked;
  const l = p.loadout;
  if (!u.weapons.includes(l.primary) || WEAPONS[l.primary]?.slot !== 'primary') l.primary = 'ar_warden';
  if (!u.weapons.includes(l.secondary) || WEAPONS[l.secondary]?.slot !== 'secondary') l.secondary = 'p_sidekick';
  l.stratagems = uniq((l.stratagems || []).filter((id) => u.stratagems.includes(id))).slice(0, LOADOUT_SLOTS);
  if (!u.maps.includes(l.map)) l.map = 'rust_canyon';
}

/**
 * Graphics settings migration. v1 profiles stored 'high' as the untouched default
 * (it meant pixel ratio 2, which is now 'ultra'-class): move those to 'auto'.
 * Explicit 'low'/'medium' choices are kept; anything unknown becomes 'auto'.
 */
function migrateSettings(s, raw) {
  if (!raw.gfxVersion || raw.gfxVersion < 2) {
    if (s.quality === 'high' || !s.quality) s.quality = 'auto';
    s.gfxVersion = 2;
  }
  if (!['auto', 'low', 'medium', 'high', 'ultra'].includes(s.quality)) s.quality = 'auto';
  // a value of the wrong type (hand-edited / older builds) falls back to the default
  for (const [k, d] of Object.entries(DEFAULT_SETTINGS)) {
    if (d === null || typeof d === 'object') continue;
    if (typeof s[k] !== typeof d || (typeof d === 'number' && !isFinite(s[k]))) s[k] = d;
  }
  s.bindings = s.bindings && typeof s.bindings === 'object' && !Array.isArray(s.bindings) ? { ...s.bindings } : {};
  return s;
}

function uniq(a) { return [...new Set(a)]; }
