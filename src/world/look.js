// Per-theme photographic look: which processed HDRI the theme uses (public/assets/hdri/<theme>/),
// exposure + colour grade for the render pipeline (scene.userData), fog distances, wetness.
// Grade keys follow src/render/pipeline.js: lift/gamma/gain (number|[r,g,b]), saturation, contrast,
// toe, temperature (-1..1), tint (-1..1), vignette, bloomStrength, bloomThreshold, aoIntensity.
// envMul scales image-based light, sky and fog together (night maps: brighter IBL instead of exposure, so
// emissives / point lights keep their tuning); sunMul the directional light; sunDisc the visible sun disc;
// bounce / bounceColor: light reflected by the walls into enclosed floor areas (albedo-ish, linear).
export const LOOK = {
  canyon: {
    hdri: 'canyon', exposure: 1.15, toneMapping: 'agx',
    grade: { saturation: 0.97, contrast: 1.1, temperature: 0.03, lift: [0.002, 0.002, 0.003], gain: [1.01, 1.0, 0.99], toe: 0.3 },
    fog: { near: 50, far: 520, tint: [1.0, 0.92, 0.82] }, dirt: [0.26, 0.13, 0.06], haze: 0.35, sunMul: 1, envMul: 1, bounce: 0.3, bounceColor: [0.55, 0.38, 0.26], sunDisc: 1,
  },
  ice: {
    hdri: 'ice', exposure: 1.05, toneMapping: 'agx',
    grade: { saturation: 1.0, contrast: 1.13, temperature: -0.14, lift: [0.0, 0.003, 0.008], gain: [0.99, 1.0, 1.03], toe: 0.32 },
    fog: { near: 30, far: 320, tint: [1, 1, 1] }, dirt: [0.55, 0.58, 0.62], haze: 0.48, sunMul: 1, envMul: 1, bounce: 0.4, bounceColor: [0.7, 0.74, 0.8], sunDisc: 0,
  },
  city: {
    hdri: 'city', exposure: 1.2, toneMapping: 'agx', wet: 0.85,
    grade: { saturation: 1.18, contrast: 1.12, temperature: -0.05, tint: 0.06, lift: [0.004, 0.0, 0.012], gain: [1.0, 0.98, 1.05], toe: 0.4, bloomStrength: 0.7 },
    fog: { near: 18, far: 230, tint: [1, 1, 1] }, dirt: [0.06, 0.06, 0.065], haze: 0.5, sunMul: 2.6, envMul: 3.3, bounce: 0.2, bounceColor: [0.25, 0.2, 0.3], sunDisc: 0,
  },
  industrial: {
    hdri: 'industrial', exposure: 1.1, toneMapping: 'agx',
    grade: { saturation: 1.08, contrast: 1.14, temperature: 0.22, lift: [0.008, 0.003, 0.0], gain: [1.05, 0.99, 0.9], toe: 0.35, bloomStrength: 0.65 },
    fog: { near: 25, far: 300, tint: [1.0, 0.88, 0.74] }, dirt: [0.10, 0.08, 0.06], haze: 0.6, sunMul: 1, envMul: 1, bounce: 0.22, bounceColor: [0.3, 0.24, 0.18], sunDisc: 0.35,
  },
  concrete: {
    hdri: 'concrete', exposure: 1.1, toneMapping: 'agx', wet: 0.25,
    grade: { saturation: 1.06, contrast: 1.15, temperature: 0.02, tint: 0.01, lift: [0.0, 0.002, 0.002], gain: [1.0, 1.01, 0.98], toe: 0.34 },
    fog: { near: 40, far: 380, tint: [0.92, 0.94, 0.9] }, dirt: [0.12, 0.10, 0.07], haze: 0.5, sunMul: 1.35, envMul: 0.95, bounce: 0.3, bounceColor: [0.4, 0.42, 0.38], sunDisc: 0.05,
  },
};

/** Defaults for any quality field the render agent's preset may lack. */
export function normalizeQuality(q = {}) {
  const name = q.name || (q.shadows === false ? 'low' : (q.shadowSize || 0) >= 4096 ? 'ultra' : (q.shadowSize || 0) >= 2048 ? 'high' : 'medium');
  const D = {
    low: { shadowDistance: 0, texRes: '1k', anisotropy: 2, envRes: 128, grassDensity: 0.25, detailDensity: 0.35, particleScale: 0.5, maxLights: 2, volumetrics: false, shadowSoft: false },
    medium: { shadowDistance: 45, texRes: '1k', anisotropy: 4, envRes: 256, grassDensity: 0.55, detailDensity: 0.6, particleScale: 0.75, maxLights: 4, volumetrics: false, shadowSoft: false },
    high: { shadowDistance: 70, texRes: '1k', anisotropy: 8, envRes: 256, grassDensity: 0.8, detailDensity: 0.85, particleScale: 1, maxLights: 6, volumetrics: false, shadowSoft: true },
    ultra: { shadowDistance: 110, texRes: '2k', anisotropy: 16, envRes: 512, grassDensity: 1, detailDensity: 1, particleScale: 1, maxLights: 8, volumetrics: true, shadowSoft: true },
  }[name] || {};
  const out = { ...D };
  for (const k of Object.keys(q)) if (q[k] !== undefined) out[k] = q[k];
  out.name = name;
  return out;
}
