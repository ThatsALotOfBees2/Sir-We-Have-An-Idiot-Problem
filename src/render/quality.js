// Graphics quality presets (SHARED CONTRACT A) + 'auto' detection and the
// per-feature overrides exposed in Settings > Graphics.
//
// resolveQuality(name, renderer, settings?) -> a plain quality object `q`:
//   name                      resolved preset ('low'|'medium'|'high'|'ultra'); q.requested keeps 'auto'
//   pixelRatio                max device pixel ratio for the canvas
//   shadows, shadowSize       sun shadow map on/off and resolution
//   shadowDistance (m)        how far from the camera sun shadows reach
//   shadowCascades (1-4)      cascades the world may use for the sun
//   shadowSoft (bool)         wider PCF filter radius
//   bloom                     emissive bloom
//   ao                        screen-space ambient occlusion (GTAO)
//   aoFull                    full-res AO (ultra) instead of half-res
//   aa                        'none'|'fxaa'|'smaa'|'taa' ('taa' is treated as SMAA: TAA smears moving robots)
//   grade                     colour grading + tone curve pass
//   cameraFx                  vignette, film grain, chromatic aberration (each can be toggled in Settings)
//   texRes ('1k'|'2k'), anisotropy, envRes          texture budget for the world/material owners
//   grassDensity, detailDensity, particleScale (0..1)
//   maxLights                 dynamic point lights the effects/world pools may use
//   dynRes                    dynamic resolution (render scale 0.6..1 to hold ~60 fps)
//   renderScale               user resolution scale (0.5..1)
//   volumetrics, dof          optional expensive effects for their owners (dof: see pipeline)
// Anyone reading q must tolerate missing fields (use defaults).
import { saveProfile } from '../core/save.js';

const BASE = {
  name: 'high', requested: 'high', pixelRatio: 1.5,
  shadows: true, shadowSize: 2048, shadowDistance: 70, shadowCascades: 2, shadowSoft: true,
  bloom: true, ao: true, aoFull: false, aa: 'smaa', grade: true, cameraFx: true,
  vignette: true, filmGrain: true, chromaticAberration: true,
  texRes: '1k', anisotropy: 8, envRes: 256,
  grassDensity: 0.8, detailDensity: 0.85, particleScale: 1, maxLights: 6,
  dynRes: true, renderScale: 1, volumetrics: false, dof: false,
};

export const QUALITY = {
  low: {
    ...BASE, name: 'low', pixelRatio: 0.75,
    shadows: false, shadowSize: 512, shadowDistance: 0, shadowCascades: 1, shadowSoft: false,
    bloom: false, ao: false, aa: 'none', grade: false, cameraFx: false,
    texRes: '1k', anisotropy: 2, envRes: 128,
    grassDensity: 0.25, detailDensity: 0.35, particleScale: 0.5, maxLights: 2,
    dynRes: false, volumetrics: false, dof: false,
  },
  medium: {
    ...BASE, name: 'medium', pixelRatio: 1,
    shadows: true, shadowSize: 1024, shadowDistance: 45, shadowCascades: 1, shadowSoft: false,
    bloom: true, ao: false, aa: 'fxaa', grade: true, cameraFx: true,
    texRes: '1k', anisotropy: 4, envRes: 256,
    grassDensity: 0.55, detailDensity: 0.6, particleScale: 0.75, maxLights: 4,
    dynRes: true, volumetrics: false, dof: false,
  },
  high: { ...BASE, name: 'high' },
  ultra: {
    ...BASE, name: 'ultra', pixelRatio: 2,
    shadows: true, shadowSize: 4096, shadowDistance: 110, shadowCascades: 3, shadowSoft: true,
    bloom: true, ao: true, aoFull: true, aa: 'smaa', grade: true, cameraFx: true,
    texRes: '2k', anisotropy: 16, envRes: 512,
    grassDensity: 1, detailDensity: 1, particleScale: 1, maxLights: 8,
    dynRes: true, volumetrics: true, dof: true,
  },
};
export const PRESET_NAMES = ['low', 'medium', 'high', 'ultra'];
export const SHADOW_TIER_NAMES = ['off', 'low', 'medium', 'high', 'ultra'];
export const QUALITY_CHOICES = ['auto', ...PRESET_NAMES];

/** Settings keys for per-feature overrides ('preset' = follow the preset). Defaults live in save.js. */
export const GFX_DEFAULTS = {
  gfxScale: 1,            // 0.5..1 resolution scale
  gfxShadows: 'preset',   // 'preset'|'off'|'low'|'medium'|'high'|'ultra'
  gfxAO: 'preset',        // 'preset'|'on'|'off'
  gfxAA: 'preset',        // 'preset'|'none'|'fxaa'|'smaa'
  gfxBloom: 'preset',     // 'preset'|'on'|'off'
  gfxDynRes: 'preset',    // 'preset'|'on'|'off'
  gfxBrightness: 0,       // exposure offset in stops (-1..1)
  gfxParticles: 'preset', // 'preset'|'low'|'medium'|'high'  -> particleScale, maxLights
  gfxFoliage: 'preset',   // 'preset'|'low'|'medium'|'high'  -> grassDensity, detailDensity
  gfxTextures: 'preset',  // 'preset'|'low'|'medium'|'high' -> texRes, anisotropy (applies on the next deploy)
  gfxGrade: 'preset',     // 'preset'|'on'|'off'             -> q.grade (filmic colour grading pass)
  gfxCamFx: 'preset',     // 'preset'|'on'|'off'             -> q.cameraFx (vignette / grain / CA master switch)
  fxVignette: true,
  fxGrain: true,
  fxChroma: true,
};

const SHADOW_TIERS = {
  off: { shadows: false },
  low: { shadows: true, shadowSize: 1024, shadowDistance: 40, shadowCascades: 1, shadowSoft: false },
  medium: { shadows: true, shadowSize: 2048, shadowDistance: 60, shadowCascades: 1, shadowSoft: true },
  high: { shadows: true, shadowSize: 2048, shadowDistance: 80, shadowCascades: 2, shadowSoft: true },
  ultra: { shadows: true, shadowSize: 4096, shadowDistance: 110, shadowCascades: 3, shadowSoft: true },
};

// ------------------------------------------------------------------ GPU detection
let _gpuCache = null;
/** Unmasked GPU renderer string ('' if unknown). Works with or without a renderer. */
export function gpuName(renderer = null) {
  if (_gpuCache !== null) return _gpuCache;
  let name = '';
  try {
    let gl = renderer?.getContext?.(), tmp = null;
    if (!gl) { tmp = document.createElement('canvas'); gl = tmp.getContext('webgl2') || tmp.getContext('webgl'); }
    if (gl) {
      const ext = gl.getExtension('WEBGL_debug_renderer_info');
      name = String((ext && gl.getParameter(ext.UNMASKED_RENDERER_WEBGL)) || gl.getParameter(gl.RENDERER) || '');
      if (tmp) gl.getExtension('WEBGL_lose_context')?.loseContext();
    }
  } catch { name = ''; }
  _gpuCache = name;
  return name;
}

/** Heuristic preset from the GPU name. */
export function presetForGpu(name) {
  const n = name.toLowerCase().replace(/\((r|tm)\)/g, ''); // 'Intel(R) Iris(R) Xe', 'Arc(TM) A770'
  if (!n) return 'medium';
  if (/swiftshader|llvmpipe|software|softpipe|basic render|microsoft basic/.test(n)) return 'low';
  if (/mali|adreno|powervr|videocore|apple a\d|tegra/.test(n)) return 'low';
  if (/rtx\s*(40|50)\d\d|rx\s*(79|78|9[07])\d\d|radeon pro w7/.test(n)) return 'ultra';
  if (/rtx\s*30[789]0|rtx\s*20[78]0/.test(n)) return 'ultra';
  if (/gtx\s*[5-9]\d\d\b|gt\s*\d{3,4}\b/.test(n)) return 'medium';   // old GeForce (GTX 750 Ti, GT 1030)
  if (/rtx|gtx\s*1[06-9]\d0|gtx\s*16\d0|rx\s*[5-7]\d\d\d|radeon pro|quadro|arc\s*a[57]/.test(n)) return 'high';
  if (/apple m\d (max|ultra|pro)/.test(n)) return 'high';
  if (/apple m\d|apple gpu/.test(n)) return 'medium';
  if (/intel|uhd|iris|hd graphics|vega \d|radeon\(tm\) graphics|radeon graphics/.test(n)) return /iris xe|arc/.test(n) ? 'medium' : 'low';
  if (/nvidia|geforce|radeon|amd/.test(n)) return 'high';
  return 'medium';
}

/**
 * Pick a preset for 'auto': a previously measured pick for this GPU wins,
 * otherwise the GPU-name heuristic. The pipeline later refines it from real
 * frame times (autoDowngrade) and persists the result in settings.autoQuality.
 */
export function pickAuto(renderer, settings = null) {
  const gpu = gpuName(renderer);
  const saved = settings?.autoQuality;
  if (saved && saved.gpu === gpu && QUALITY[saved.preset]) return saved.preset;
  const p = presetForGpu(gpu);
  if (settings) { settings.autoQuality = { gpu, preset: p, measured: false }; saveProfile(); }
  return p;
}

/** Called by the pipeline when measured frame times say the auto preset is too heavy. */
export function rememberAutoPick(settings, preset, measured = true) {
  if (!settings) return;
  settings.autoQuality = { gpu: gpuName(), preset, measured };
  saveProfile();
}

// URL overrides for testing: &dynres=0|1 &ao=0|1 &aa=none|fxaa|smaa &rscale=0.5..1 &shadows=off|low|...|ultra &bloom=0|1 &grade=0|1 &camfx=0|1
function urlOverrides() {
  const out = {};
  try {
    const p = new URLSearchParams(location.search);
    const b = (k, f) => { if (p.has(k)) out[f] = p.get(k) !== '0'; };
    b('dynres', 'dynRes'); b('ao', 'ao'); b('bloom', 'bloom'); b('grade', 'grade'); b('camfx', 'cameraFx');
    if (p.has('aa')) out.aa = p.get('aa');
    if (p.has('rscale')) out.renderScale = Math.min(1, Math.max(0.3, +p.get('rscale') || 1));
    if (p.has('shadows') && SHADOW_TIERS[p.get('shadows')]) Object.assign(out, SHADOW_TIERS[p.get('shadows')]);
  } catch { /* no location (node) */ }
  return out;
}

/**
 * Resolve a preset name ('auto'|'low'|'medium'|'high'|'ultra', unknown -> 'auto')
 * plus the user's per-feature overrides from `settings` into a fresh quality object.
 */
export function resolveQuality(name, renderer = null, settings = null) {
  const requested = QUALITY_CHOICES.includes(name) ? name : 'auto';
  const preset = requested === 'auto' ? pickAuto(renderer, settings) : requested;
  const q = { ...QUALITY[preset], requested };
  const s = { ...GFX_DEFAULTS, ...(settings || {}) };
  q.renderScale = Math.min(1, Math.max(0.5, +s.gfxScale || 1));
  if (s.gfxShadows !== 'preset' && SHADOW_TIERS[s.gfxShadows]) Object.assign(q, SHADOW_TIERS[s.gfxShadows]);
  if (s.gfxAO === 'on') q.ao = true; else if (s.gfxAO === 'off') q.ao = false;
  if (['none', 'fxaa', 'smaa'].includes(s.gfxAA)) q.aa = s.gfxAA;
  if (s.gfxBloom === 'on') q.bloom = true; else if (s.gfxBloom === 'off') q.bloom = false;
  if (s.gfxDynRes === 'on') q.dynRes = true; else if (s.gfxDynRes === 'off') q.dynRes = false;
  q.brightness = Math.max(-1, Math.min(1, +s.gfxBrightness || 0));
  const TIER = { low: 0, medium: 1, high: 2 };
  if (s.gfxParticles in TIER) { const t = TIER[s.gfxParticles]; q.particleScale = [0.5, 0.75, 1][t]; q.maxLights = [2, 4, 6][t]; }
  if (s.gfxFoliage in TIER) { const t = TIER[s.gfxFoliage]; q.grassDensity = [0.25, 0.55, 1][t]; q.detailDensity = [0.35, 0.6, 1][t]; }
  if (s.gfxTextures === 'low') { q.texRes = '1k'; q.anisotropy = 2; } else if (s.gfxTextures === 'medium') { q.texRes = '1k'; q.anisotropy = 8; } else if (s.gfxTextures === 'high') { q.texRes = '2k'; q.anisotropy = 16; }
  if (s.gfxGrade === 'on') q.grade = true; else if (s.gfxGrade === 'off') q.grade = false;
  if (s.gfxCamFx === 'on') q.cameraFx = true; else if (s.gfxCamFx === 'off') q.cameraFx = false;
  q.vignette = q.cameraFx && s.fxVignette !== false;
  q.filmGrain = q.cameraFx && s.fxGrain !== false;
  q.chromaticAberration = q.cameraFx && s.fxChroma !== false;
  Object.assign(q, urlOverrides());
  if (!q.cameraFx) { q.vignette = q.filmGrain = q.chromaticAberration = false; }
  if (q.aa === 'taa') q.aa = 'smaa';
  if (!q.shadows) q.shadowDistance = 0;
  return q;
}

/** True when this quality renders straight to the canvas (no post stack). */
export function isDirect(q) {
  return !q.bloom && !q.ao && !q.grade && !q.cameraFx && (q.aa === 'none' || !q.aa);
}
