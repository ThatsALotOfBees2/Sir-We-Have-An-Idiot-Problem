// Per-world material registry. M(key) returns a cached material; every material
// created here is disposed with the world (textures are shared and cached).
import * as THREE from 'three';
import { grimeTexture, panelTexture } from '../models/materials.js';
import { terrainMaterial, addSway, slagMaterial, glowMat, WORLD_TIME } from './worldMaterials.js';
import { hazardTex, neonAtlas, canvasTex } from './textures.js';

const GLOWS = {
  friendly: [0x4dd17a, 3], red: [0xff2a1a, 4], amber: [0xffa030, 3.5], white: [0xfff4e0, 3], cyan: [0x40e0ff, 3.2],
  lamp: [0xffd6a0, 4.5], pink: [0xff3cac, 3.4], adpanel: [0x8ad8ff, 1.6], deadeye: [0xff2a1a, 1.2], blue: [0x4da3ff, 3.2],
  green: [0x6aff9a, 3], padring: [0x4dd17a, 1.4], padblue: [0x4da3ff, 1.6], orange: [0xff6a20, 4], violet: [0xa060ff, 3.2], window: [0xffd090, 1.6], hot: [0xff8030, 5],
};
const NEONS = { pink: 0xff3cac, cyan: 0x30e8ff, amber: 0xffa030, violet: 0xa060ff, green: 0x6aff9a, red: 0xff3030 };

function woodTex() {
  return canvasTex('worldWood', 256, 256, (g, s) => {
    g.fillStyle = '#8a6a48'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 4; i++) {
      const y = (i * s) / 4;
      g.fillStyle = `hsl(28, 35%, ${30 + Math.random() * 12}%)`; g.fillRect(0, y, s, s / 4);
      g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, y + 1); g.lineTo(s, y + 1); g.stroke();
      for (let k = 0; k < 18; k++) { g.strokeStyle = `rgba(40,24,10,${0.1 + Math.random() * 0.2})`; g.lineWidth = 1; g.beginPath(); const yy = y + Math.random() * s / 4; g.moveTo(0, yy); g.bezierCurveTo(s * 0.3, yy + 3, s * 0.6, yy - 3, s, yy + 1); g.stroke(); }
    }
  });
}

/** Neon sign material: atlas alpha * colour, per-vertex phase (aSway) drives flicker. Additive. */
function neonMaterial(color) {
  const c = new THREE.Color(color).multiplyScalar(3.2);
  const m = new THREE.ShaderMaterial({
    uniforms: { map: { value: neonAtlas() }, uTime: WORLD_TIME, fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 1000 } },
    vertexShader: /* glsl */`attribute float aSway; varying vec3 vCol; varying float vPh; varying vec2 vUv; varying float vFog;
      void main(){ vUv = uv; vPh = aSway; vCol = color; vec4 mv = modelViewMatrix*vec4(position,1.0); vFog = -mv.z; gl_Position = projectionMatrix*mv; }`,
    fragmentShader: /* glsl */`uniform sampler2D map; uniform float uTime; uniform vec3 fogColor; uniform float fogNear; uniform float fogFar;
      varying vec3 vCol; varying float vPh; varying vec2 vUv; varying float vFog;
      void main(){
        float a = texture2D(map, vUv).r;
        float f = 1.0;
        if (vPh > 0.62) { float t = floor(uTime * 13.0 + vPh * 91.0); f = mix(0.12, 1.0, step(0.22, fract(sin(t * 12.9898 + vPh) * 43758.5453))); }
        f *= 0.9 + 0.1 * sin(uTime * 50.0 + vPh * 20.0);
        float fog = smoothstep(fogNear, fogFar * 1.25, vFog);
        gl_FragColor = vec4(vCol * a * f * (1.0 - fog), 1.0);
      }`,
    transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, fog: true, toneMapped: false,
  });
  m.userData.sway = true;
  m.userData.noShadow = true;
  m.vertexColors = true;
  m.userData.tintKey = 'neon'; m.userData.tint = c;
  return m;
}
export function neonAllMat() { const m = neonMaterial(0xffffff); delete m.userData.tintKey; m.name = 'neonAll'; return m; }
/** Shared vertex-coloured paint (cars, barrels, dumpsters, painted machinery). */
export function paintAllMat() {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.55, roughness: 0.4, roughnessMap: grimeTexture(256, 3) });
  m.name = 'paintAll';
  return m;
}

export function makeMaterials(style) {
  const cache = new Map();
  const grime = grimeTexture(256, 3);
  const pal = style.palette || {};
  const std = (o) => new THREE.MeshStandardMaterial(o);
  const defs = {
    steel: () => std({ color: 0x9aa0a6, metalness: 0.85, roughness: 0.38, roughnessMap: grime }),
    steelDark: () => std({ color: 0x3a3e44, metalness: 0.75, roughness: 0.5, roughnessMap: grime }),
    scaffoldMetal: () => std({ color: 0x8a8e90, metalness: 0.8, roughness: 0.45 }),
    crateMetal: () => std({ color: pal.crate ?? 0x56603e, metalness: 0.45, roughness: 0.6, map: panelTexture(256, '#9aa08c', '#3a4036') }),
    wood: () => std({ color: 0xc0a080, metalness: 0, roughness: 0.85, map: woodTex() }),
    woodDark: () => std({ color: 0x5a4430, metalness: 0, roughness: 0.9 }),
    rust: () => std({ color: 0x7a4426, metalness: 0.45, roughness: 0.85, roughnessMap: grime }),
    hazard: () => std({ map: hazardTex(), metalness: 0.2, roughness: 0.6 }),
    barrelRed: () => std({ color: 0x8a2a22, metalness: 0.5, roughness: 0.5, roughnessMap: grime }),
    barrelBlue: () => std({ color: 0x2a4a78, metalness: 0.5, roughness: 0.5, roughnessMap: grime }),
    barrelYellow: () => std({ color: 0xc89a20, metalness: 0.4, roughness: 0.55, roughnessMap: grime }),
    paintWhite: () => std({ color: 0xd8dadc, metalness: 0.3, roughness: 0.45 }),
    paintRed: () => std({ color: 0xa83226, metalness: 0.3, roughness: 0.5 }),
    paintYellow: () => std({ color: 0xd0a020, metalness: 0.35, roughness: 0.5, roughnessMap: grime }),
    pipePaint: () => std({ color: pal.pipe ?? 0x6a7a6a, metalness: 0.6, roughness: 0.5, roughnessMap: grime }),
    tankPaint: () => std({ color: pal.tank ?? 0x8a8c88, metalness: 0.55, roughness: 0.5, map: panelTexture(512, '#a8aaa4', '#5a5c58') }),
    rubber: () => std({ color: 0x18181a, metalness: 0, roughness: 0.9 }),
    glass: () => std({ color: 0x0c1218, metalness: 0.9, roughness: 0.06 }),
    glassClear: () => std({ color: 0x9ac0d8, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.25, depthWrite: false }),
    signBack: () => std({ color: 0x141418, metalness: 0.6, roughness: 0.5 }),
    cactus: () => std({ color: 0x5c7a3c, metalness: 0, roughness: 0.75 }),
    tarp: () => std({ color: pal.tarp ?? 0x6a6448, metalness: 0, roughness: 0.95, side: THREE.DoubleSide }),
    wreckPaint: () => std({ color: pal.wreck ?? 0x5a5a48, metalness: 0.5, roughness: 0.75, map: panelTexture(256, '#8a8a78', '#3a3a30'), roughnessMap: grime }),
    burnt: () => std({ color: 0x2a2624, metalness: 0.4, roughness: 0.9 }),
    robotScrap: () => std({ color: 0x5c6066, metalness: 0.75, roughness: 0.55, map: panelTexture(256, '#8a9098', '#2c3036'), roughnessMap: grime }),
    bark: () => std({ color: pal.bark ?? 0x4a3a2c, metalness: 0, roughness: 0.95 }),
    needles: () => addSway(std({ color: 0x24402e, metalness: 0, roughness: 0.85, flatShading: true }), { amp: 0.12, freq: 1.1 }),
    snowSway: () => addSway(std({ color: 0xeef4fa, metalness: 0, roughness: 0.7, flatShading: true }), { amp: 0.12, freq: 1.1 }),
    snow: () => std({ color: 0xe6eef6, metalness: 0, roughness: 0.75 }),
    leafDark: () => addSway(std({ color: 0x2e5a26, metalness: 0, roughness: 0.8, flatShading: true }), { amp: 0.3, freq: 1.3 }),
    leafLight: () => addSway(std({ color: 0x4c7a30, metalness: 0, roughness: 0.8, flatShading: true }), { amp: 0.3, freq: 1.3 }),
    vine: () => addSway(std({ color: 0x2c4a22, metalness: 0, roughness: 0.85 }), { amp: 0.35, freq: 1.0 }),
    fern: () => addSway(std({ color: 0x3a6a2a, metalness: 0, roughness: 0.8, side: THREE.DoubleSide }), { amp: 0.15, freq: 2.0 }),
    concreteLight: () => std({ color: 0xb0aca4, metalness: 0, roughness: 0.9, roughnessMap: grime }),
    concrete: () => std({ color: 0x8c8a84, metalness: 0, roughness: 0.9, roughnessMap: grime }),
    concreteMoss: () => terrainMaterial('concrete', { sideScale: 1 / 6, topScale: 1 / 4, topMin: 0.4, topMax: 0.7 }),
    rock: () => terrainMaterial(style.rockTex || 'canyon', { sideScale: 1 / 6, topScale: 1 / 4, topMin: 0.5, topMax: 0.85, flat: style.rockTex === 'ice', color: pal.rock ?? 0xffffff }),
    rockDark: () => std({ color: 0x2a2220, metalness: 0.1, roughness: 0.9, flatShading: true }),
    ice: () => terrainMaterial('ice', { sideScale: 1 / 6, topScale: 1 / 4, flat: true }),
    iceClear: () => std({ color: 0xa8d8ff, metalness: 0.1, roughness: 0.08, transparent: true, opacity: 0.8, emissive: 0x1a4a6a, emissiveIntensity: 0.4, flatShading: true }),
    carRed: () => std({ color: 0x8a1a1a, metalness: 0.7, roughness: 0.25 }),
    carBlue: () => std({ color: 0x1a3a6a, metalness: 0.7, roughness: 0.25 }),
    carWhite: () => std({ color: 0xc8cacc, metalness: 0.6, roughness: 0.3 }),
    carBlack: () => std({ color: 0x141418, metalness: 0.8, roughness: 0.2 }),
    carYellow: () => std({ color: 0xc89a10, metalness: 0.6, roughness: 0.3 }),
    dumpGreen: () => std({ color: 0x2a4a32, metalness: 0.5, roughness: 0.6, roughnessMap: grime }),
    dumpBlue: () => std({ color: 0x22385a, metalness: 0.5, roughness: 0.6, roughnessMap: grime }),
    baseHull: () => std({ color: pal.base ?? 0x6a7060, metalness: 0.5, roughness: 0.55, map: panelTexture(512, '#a4aa98', '#4a5044'), roughnessMap: grime }),
    sandbag: () => std({ color: pal.sandbag ?? 0x8a7a5a, metalness: 0, roughness: 0.95 }),
    concreteDS: () => std({ color: 0x6a6662, metalness: 0, roughness: 0.9, roughnessMap: grime, side: THREE.DoubleSide }),
    yellowDS: () => std({ color: 0xd0a020, metalness: 0.3, roughness: 0.5, side: THREE.DoubleSide }),
    stackPaint: () => std({ color: 0x5a524c, metalness: 0.5, roughness: 0.6, roughnessMap: grime }),
    puddle: () => std({ color: 0x18221e, metalness: 0.1, roughness: 0.04, transparent: true, opacity: 0.85 }),
    canopy: () => std({ color: 0x2c4a26, metalness: 0, roughness: 0.85, flatShading: true }),
    damFace: () => terrainMaterial('concrete', { sideScale: 1 / 20, topScale: 1 / 10, topMin: 0.6, topMax: 0.8 }),
    slag: () => { const m = slagMaterial(); m.userData.noShadow = true; return m; },
    // backlit street advert (bus stops): a printed poster instead of a flat white light box
    adposter: () => {
      const map = canvasTex('ad-poster', 256, 384, (g, w, h) => {
        const gr = g.createLinearGradient(0, 0, 0, h);
        gr.addColorStop(0, '#0b2a4a'); gr.addColorStop(0.55, '#1b5f8a'); gr.addColorStop(1, '#ff7a3a');
        g.fillStyle = gr; g.fillRect(0, 0, w, h);
        g.fillStyle = 'rgba(255,255,255,0.08)'; for (let y = 0; y < h; y += 6) g.fillRect(0, y, w, 2);
        g.fillStyle = '#ffd27a'; g.beginPath(); g.arc(w * 0.5, h * 0.42, w * 0.26, 0, Math.PI * 2); g.fill();
        g.fillStyle = '#0b1c30'; g.beginPath();
        g.moveTo(w * 0.18, h * 0.62); g.lineTo(w * 0.36, h * 0.38); g.lineTo(w * 0.5, h * 0.5); g.lineTo(w * 0.66, h * 0.3); g.lineTo(w * 0.84, h * 0.62); g.fill();
        g.fillStyle = '#ffffff'; g.font = 'bold 44px sans-serif'; g.textAlign = 'center'; g.fillText('ORBITAL', w / 2, h * 0.14);
        g.font = 'bold 30px sans-serif'; g.fillText('HOLIDAYS', w / 2, h * 0.22);
        g.fillStyle = '#0b1c30'; g.fillRect(0, h * 0.78, w, h * 0.22);
        g.fillStyle = '#7fe0ff'; g.font = '22px sans-serif'; g.fillText('ESCAPE THE INVASION', w / 2, h * 0.86);
        g.fillStyle = '#ffd27a'; g.font = 'bold 26px sans-serif'; g.fillText('BOOK NOW  >>', w / 2, h * 0.94);
      });
      const m = new THREE.MeshBasicMaterial({ map, color: new THREE.Color(1.05, 1.05, 1.05), toneMapped: false });
      m.userData.noShadow = true;
      return m;
    },
  };
  const PAINTS = ['barrelRed', 'barrelBlue', 'barrelYellow', 'paintWhite', 'paintRed', 'paintYellow', 'carRed', 'carBlue', 'carWhite', 'carBlack', 'carYellow', 'dumpGreen', 'dumpBlue', 'pipePaint', 'stackPaint'];
  function M(key) {
    let m = cache.get(key);
    if (m) return m;
    if (key.startsWith('glow:')) {
      const g = GLOWS[key.slice(5)] || [0xffffff, 2];
      m = glowMat(g[0], g[1]);
    } else if (key.startsWith('neon:')) {
      m = neonMaterial(NEONS[key.slice(5)] ?? 0xffffff);
    } else if (defs[key]) m = defs[key]();
    else if (style.mats?.[key]) m = style.mats[key]();
    else { console.warn('[world] unknown material', key); m = std({ color: 0xff00ff }); }
    m.name = key;
    if (PAINTS.includes(key) && m.color) { m.userData.tintKey = 'paint'; m.userData.tint = m.color.clone(); }
    cache.set(key, m);
    return m;
  }
  M.register = (key, mat) => { mat.name = key; cache.set(key, mat); return mat; };
  M.all = () => [...cache.values()];
  M.dispose = () => { for (const m of cache.values()) m.dispose(); cache.clear(); };
  return M;
}
