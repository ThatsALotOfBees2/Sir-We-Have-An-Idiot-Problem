// Settings schema: every option of Settings (except the Controls / Danger tabs,
// which have their own builders in Settings.js) as data. Settings.js renders
// rows from this, search filters it, Reset-tab resets the keys it lists.
//
// item = {
//   key            profile.settings key (also the row id)
//   tab, group     where it lives
//   label, sub?    row text (sub = small grey hint)
//   type           'slider' | 'seg' | 'toggle' | 'swatch'
//   options?       seg / swatch: [[value, label]]
//   min/max/step   slider range (in setting units); fmt(v) -> display text
//   help           side-panel description
//   cost?          0..5 GPU cost meter (graphics)
//   applies?       'Instantly' (default) | 'Next deploy' | ...
//   get?(s, q)     displayed value (graphics overrides show the effective value of the preset)
//   set?(s, v)     write (default s[key] = v)
//   disabled?(s, q) -> false | reason text
//   gfx?           true = re-resolve the renderer quality after a change
//   keywords?      extra search words
// }
import { resolveQuality } from '../../render/quality.js';

export const TABS = [
  { id: 'graphics', label: 'Graphics', icon: 'monitor' },
  { id: 'gameplay', label: 'Gameplay', icon: 'crosshair' },
  { id: 'audio', label: 'Audio', icon: 'volume-2' },
  { id: 'controls', label: 'Controls', icon: 'keyboard' },
  { id: 'hud', label: 'HUD', icon: 'scan' },
  { id: 'access', label: 'Access', icon: 'accessibility', title: 'Accessibility' },
  { id: 'danger', label: 'Danger', icon: 'triangle-alert', title: 'Danger zone' },
];

const pct = (v) => `${Math.round(v * 100)}%`;
const OFFON = [['off', 'Off'], ['on', 'On']];
const LMH = [['low', 'Low'], ['medium', 'Medium'], ['high', 'High']];
const HT = [['hold', 'Hold'], ['toggle', 'Toggle']];

/** Graphics override: shows the preset's effective value until the user picks one. */
const ov = (key, fromQ) => ({
  gfx: true,
  get: (s, q) => (s[key] && s[key] !== 'preset' ? s[key] : fromQ(q)),
  set: (s, v) => { s[key] = v; },
});
const shadowTier = (q) => {
  if (!q.shadows) return 'off';
  if (q.shadowSize >= 4096) return 'ultra';
  if (q.shadowSize <= 1024) return 'low';
  return q.shadowCascades >= 2 ? 'high' : 'medium';
};
const tier3 = (v, a, b) => (v <= a ? 'low' : v <= b ? 'medium' : 'high');

/** Graphics keys that a preset click resets to 'preset' (resolution scale, brightness and fx toggles are kept). */
export const PRESET_OVERRIDES = ['gfxShadows', 'gfxAO', 'gfxAA', 'gfxBloom', 'gfxDynRes', 'gfxParticles', 'gfxFoliage', 'gfxTextures', 'gfxGrade', 'gfxCamFx'];
export const isCustom = (s) => PRESET_OVERRIDES.some((k) => s[k] && s[k] !== 'preset');
/** Effective quality for display (no renderer needed). */
export const effectiveQ = (s, renderer = null) => resolveQuality(s.quality, renderer, s);

export const ITEMS = [
  // ---------------------------------------------------------------- graphics
  { key: 'gfxScale', tab: 'graphics', group: 'Display', label: 'Resolution scale', type: 'slider', min: 0.5, max: 1, step: 0.05, fmt: pct, gfx: true, cost: 4,
    help: 'Renders the 3D view at a lower resolution and upscales it. The single biggest performance lever on a weak GPU.', keywords: 'render scale pixels' },
  { key: 'gfxDynRes', tab: 'graphics', group: 'Display', label: 'Dynamic resolution', sub: 'Holds 60 FPS in heavy fights', type: 'seg', options: OFFON, cost: 0,
    ...ov('gfxDynRes', (q) => (q.dynRes ? 'on' : 'off')),
    help: 'Drops the render resolution (down to 60%) while a fight is too heavy to hold 60 FPS, and raises it again when things calm down.' },
  { key: 'gfxAA', tab: 'graphics', group: 'Display', label: 'Anti-aliasing', type: 'seg', options: [['none', 'Off'], ['fxaa', 'FXAA'], ['smaa', 'SMAA']], cost: 1,
    ...ov('gfxAA', (q) => (q.aa === 'taa' ? 'smaa' : q.aa || 'none')),
    help: 'Edge smoothing. SMAA is sharper, FXAA is cheaper. The Low preset skips post-processing and uses the browser\'s MSAA.', keywords: 'aa jaggies smaa fxaa' },
  { key: 'fpsLimit', tab: 'graphics', group: 'Display', label: 'Frame rate limit', sub: 'V-sync is set by the browser', type: 'seg',
    options: [[30, '30'], [60, '60'], [120, '120'], [144, '144'], [0, 'Display']], cost: 0,
    help: 'Caps the frame rate to save power and heat. "Display" follows your monitor refresh (the browser always v-syncs).', keywords: 'fps cap limit refresh' },

  { key: 'gfxShadows', tab: 'graphics', group: 'Lighting & post-processing', label: 'Shadows', type: 'seg',
    options: [['off', 'Off'], ['low', 'Low'], ['medium', 'Med'], ['high', 'High'], ['ultra', 'Ultra']], cost: 4,
    ...ov('gfxShadows', shadowTier),
    help: 'Sun shadows. Higher tiers raise the shadow-map resolution, reach (40 m to 110 m), cascades (1 to 3) and soften the edges.', keywords: 'shadow cascades softness' },
  { key: 'gfxAO', tab: 'graphics', group: 'Lighting & post-processing', label: 'Ambient occlusion', type: 'seg', options: OFFON, cost: 3,
    ...ov('gfxAO', (q) => (q.ao ? 'on' : 'off')),
    help: 'Darkens creases and contact points so robots, gates and sentries sit in the world instead of floating on it. Ultra runs it at full resolution.', keywords: 'ao ssao gtao' },
  { key: 'gfxBloom', tab: 'graphics', group: 'Lighting & post-processing', label: 'Bloom', type: 'seg', options: OFFON, cost: 2,
    ...ov('gfxBloom', (q) => (q.bloom ? 'on' : 'off')),
    help: 'Glow around muzzle flashes, explosions and robot optics. Hostile eyes are easier to spot with it on.' },
  { key: 'gfxGrade', tab: 'graphics', group: 'Lighting & post-processing', label: 'Colour grading', sub: 'Filmic tone curve per map', type: 'seg', options: OFFON, cost: 1,
    ...ov('gfxGrade', (q) => (q.grade ? 'on' : 'off')),
    help: 'Per-map white balance, contrast and tone curve. Off gives a flatter, cheaper image.', keywords: 'grade tonemapping colour color' },
  { key: 'gfxBrightness', tab: 'graphics', group: 'Lighting & post-processing', label: 'Brightness', type: 'slider', min: -1, max: 1, step: 0.1,
    fmt: (v) => `${v > 0 ? '+' : ''}${(+v).toFixed(1)} EV`, gfx: true, cost: 0,
    help: 'Exposure offset in stops. Raise it if the canyon shadows hide robots on your screen.', keywords: 'exposure gamma' },

  { key: 'gfxCamFx', tab: 'graphics', group: 'Camera effects', label: 'Camera effects', type: 'seg', options: OFFON, cost: 1,
    ...ov('gfxCamFx', (q) => (q.cameraFx ? 'on' : 'off')),
    help: 'Master switch for the lens effects below.', keywords: 'lens' },
  { key: 'fxVignette', tab: 'graphics', group: 'Camera effects', label: 'Vignette', type: 'toggle', gfx: true, cost: 0, disabled: (s, q) => (!q.cameraFx ? 'Camera effects are off' : false),
    help: 'Darkens the screen corners.' },
  { key: 'fxGrain', tab: 'graphics', group: 'Camera effects', label: 'Film grain', type: 'toggle', gfx: true, cost: 0, disabled: (s, q) => (!q.cameraFx ? 'Camera effects are off' : false),
    help: 'Fine animated noise over the image.', keywords: 'noise' },
  { key: 'fxChroma', tab: 'graphics', group: 'Camera effects', label: 'Chromatic aberration', type: 'toggle', gfx: true, cost: 0, disabled: (s, q) => (!q.cameraFx ? 'Camera effects are off' : false),
    help: 'Colour fringing toward the screen edges.', keywords: 'ca fringe' },

  { key: 'gfxTextures', tab: 'graphics', group: 'World detail', label: 'Texture quality', sub: 'Next deploy', type: 'seg', options: LMH, cost: 2, applies: 'Next deploy',
    ...ov('gfxTextures', (q) => (q.texRes === '2k' ? 'high' : (q.anisotropy || 8) <= 2 ? 'low' : 'medium')),
    help: 'Photographic texture resolution (1k / 2k) and anisotropic filtering (2x to 16x). Applies when the next map loads.', keywords: 'anisotropy filtering textures' },
  { key: 'gfxFoliage', tab: 'graphics', group: 'World detail', label: 'Vegetation & detail', type: 'seg', options: LMH, cost: 2,
    ...ov('gfxFoliage', (q) => tier3(q.grassDensity ?? 0.8, 0.3, 0.6)),
    help: 'Density of grass, pebbles and small props along the lane.', keywords: 'grass foliage density view distance' },
  { key: 'gfxParticles', tab: 'graphics', group: 'World detail', label: 'Particle density', type: 'seg', options: LMH, cost: 2,
    ...ov('gfxParticles', (q) => tier3(q.particleScale ?? 1, 0.5, 0.75)),
    help: 'Smoke, sparks, debris and weather particle counts, and how many dynamic lights explosions may use.', keywords: 'effects smoke weather lights' },

  // ---------------------------------------------------------------- gameplay
  { key: 'fov', tab: 'gameplay', group: 'Camera', label: 'Field of view', sub: 'Vertical', type: 'slider', min: 60, max: 120, step: 1, fmt: (v) => `${Math.round(v)}°`,
    help: 'How much of the lane you see at once. Higher shows more flankers; lower makes distant robots bigger. Your weapon keeps its own fixed FOV.' },
  { key: 'cameraShake', tab: 'gameplay', group: 'Camera', label: 'Camera shake', type: 'slider', min: 0, max: 1, step: 0.05, fmt: pct,
    help: 'Shake from explosions, titan footsteps and recoil impulses. 0% keeps the view rock steady.', keywords: 'motion sickness' },
  { key: 'headBob', tab: 'gameplay', group: 'Camera', label: 'Head bob', type: 'slider', min: 0, max: 1, step: 0.05, fmt: pct,
    help: 'Camera bob and roll while walking and sprinting.', keywords: 'motion sickness bob' },
  { key: 'sensitivity', tab: 'gameplay', group: 'Mouse', label: 'Mouse sensitivity', type: 'slider', min: 0.2, max: 3, step: 0.05, fmt: (v) => (+v).toFixed(2),
    help: 'Look speed multiplier.', keywords: 'mouse look speed' },
  { key: 'adsSensitivity', tab: 'gameplay', group: 'Mouse', label: 'ADS sensitivity', sub: 'Multiplier while aiming', type: 'slider', min: 0.3, max: 1.5, step: 0.05, fmt: (v) => `×${(+v).toFixed(2)}`,
    help: 'Extra multiplier while aiming down sights, on top of the zoom-matched scaling.', keywords: 'aim zoom scope' },
  { key: 'invertY', tab: 'gameplay', group: 'Mouse', label: 'Invert Y axis', type: 'toggle', help: 'Push the mouse forward to look down.' },
  { key: 'aimMode', tab: 'gameplay', group: 'Input behaviour', label: 'Aim down sights', type: 'seg', options: HT,
    help: 'Hold: aim while the button is held. Toggle: press once to aim, again to stop.', keywords: 'ads toggle hold' },
  { key: 'crouchMode', tab: 'gameplay', group: 'Input behaviour', label: 'Crouch', type: 'seg', options: HT,
    help: 'Toggle crouch stays on until you press crouch again, sprint or jump. Sliding works either way.', keywords: 'toggle hold' },
  { key: 'sprintMode', tab: 'gameplay', group: 'Input behaviour', label: 'Sprint', type: 'seg', options: HT,
    help: 'Toggle: tap sprint once and keep running until you stop moving forward, aim or fire. Tap again while sprinting for a tactical sprint.', keywords: 'toggle hold run' },

  // ---------------------------------------------------------------- audio
  { key: 'masterVolume', tab: 'audio', group: 'Mix', label: 'Master volume', type: 'slider', min: 0, max: 1, step: 0.05, fmt: pct, sample: 'ui_click', help: 'Everything.' },
  { key: 'musicVolume', tab: 'audio', group: 'Mix', label: 'Music', type: 'slider', min: 0, max: 1, step: 0.05, fmt: pct, help: 'Menu, combat, boss and intermission music.' },
  { key: 'sfxVolume', tab: 'audio', group: 'Mix', label: 'Sound effects', sub: 'Weapons, robots, call-ins', type: 'slider', min: 0, max: 1, step: 0.05, fmt: pct, sample: 'explosion',
    help: 'Guns, impacts, robots, call-ins and everything else in the world.', keywords: 'sfx effects' },
  { key: 'uiVolume', tab: 'audio', group: 'Mix', label: 'Interface', type: 'slider', min: 0, max: 1, step: 0.05, fmt: pct, sample: 'purchase',
    help: 'Menu clicks, purchases, the call-in uplink beeps and currency pickups.', keywords: 'ui menu clicks' },
  { key: 'announcerVolume', tab: 'audio', group: 'Mix', label: 'Announcer & alarms', type: 'slider', min: 0, max: 1, step: 0.05, fmt: pct, sample: 'gate_alarm',
    help: 'Command cues: round start, gate alarms, boss warnings, intermission, victory and defeat stings.', keywords: 'voice announcer alarms cues' },

  // ---------------------------------------------------------------- hud
  { key: 'hudScale', tab: 'hud', group: 'Layout', label: 'HUD scale', type: 'slider', min: 0.7, max: 1.3, step: 0.05, fmt: pct,
    help: 'Size of every HUD element. The HUD also grows with your window, so 100% fits 1280×720 and 1920×1080 alike.', keywords: 'size interface' },
  { key: 'minimap', tab: 'hud', group: 'Minimap', label: 'Minimap', type: 'seg', options: OFFON, help: 'Lane map with robots, gates, terminals and squad-mates (top right).' },
  { key: 'minimapSize', tab: 'hud', group: 'Minimap', label: 'Minimap size', type: 'seg', options: [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']],
    disabled: (s) => (s.minimap === 'off' ? 'Minimap is off' : false), help: 'Diameter of the minimap.' },
  { key: 'crosshairStyle', tab: 'hud', group: 'Crosshair', label: 'Style', type: 'seg',
    options: [['cross', 'Cross'], ['cross-dot', 'Cross + dot'], ['dot', 'Dot'], ['circle', 'Circle'], ['off', 'Off']], help: 'Reticle shape. The cross still widens with weapon spread.', keywords: 'reticle crosshair' },
  { key: 'crosshairColor', tab: 'hud', group: 'Crosshair', label: 'Colour', type: 'swatch',
    options: [['#ffffff', 'White'], ['#5ef0cf', 'Aqua'], ['#ffe14d', 'Yellow'], ['#7dff6a', 'Green'], ['#ff5ad1', 'Magenta'], ['#4cb8ff', 'Blue']],
    help: 'Pick a colour that stands out against the maps you play.', keywords: 'reticle crosshair color' },
  { key: 'crosshairSize', tab: 'hud', group: 'Crosshair', label: 'Size', type: 'slider', min: 4, max: 16, step: 1, fmt: (v) => `${Math.round(v)} px`, help: 'Length of the crosshair arms.', keywords: 'reticle crosshair' },
  { key: 'hitMarkers', tab: 'hud', group: 'Feedback', label: 'Hit markers', type: 'toggle', help: 'An X at the crosshair when you hit a robot: yellow for headshots, red for kills.' },
  { key: 'showDamageNumbers', tab: 'hud', group: 'Feedback', label: 'Damage numbers', type: 'toggle', help: 'Floating damage numbers over robots you hit.' },
  { key: 'subtitles', tab: 'hud', group: 'Feedback', label: 'Announcer subtitles', type: 'toggle', help: 'Captions for announcer cues (round start, gate alarms, boss arrivals).', keywords: 'captions' },
  { key: 'showFps', tab: 'hud', group: 'Feedback', label: 'Show FPS counter', type: 'toggle', help: 'A small frame-rate readout at the top of the screen.', keywords: 'fps frame rate' },

  // ---------------------------------------------------------------- accessibility
  { key: 'cvd', tab: 'access', group: 'Vision', label: 'Colour-vision mode', sub: 'Hostile / friendly', type: 'seg',
    options: [['off', 'Off'], ['protan', 'Protan'], ['deutan', 'Deutan'], ['tritan', 'Tritan']],
    help: 'Remaps hostile, friendly, success and danger colours. Minimap markers and HUD states also differ by shape.', keywords: 'colour blind color blindness' },
  { key: 'textScale', tab: 'access', group: 'Vision', label: 'Text size', type: 'seg', options: [[1, '100%'], [1.15, '115%'], [1.3, '130%']],
    help: 'Scales menu and panel text.', keywords: 'font' },
  { key: 'reduceMotion', tab: 'access', group: 'Motion', label: 'Reduce motion', type: 'toggle',
    help: 'Turns off interface animation (panel slides, roll-ups, shakes). Camera shake and head bob are under Gameplay.', keywords: 'animation' },
];

export const BY_KEY = Object.fromEntries(ITEMS.map((it) => [it.key, it]));
/** Settings keys reset by "Reset tab" (graphics also resets the preset). */
export function tabKeys(tab) {
  const keys = ITEMS.filter((it) => it.tab === tab).map((it) => it.key);
  if (tab === 'graphics') keys.push('quality');
  if (tab === 'controls') keys.push('bindings');
  return keys;
}
