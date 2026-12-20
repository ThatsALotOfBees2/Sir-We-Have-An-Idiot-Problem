// Per-world material registry. M(key) returns a cached material; every material
// created here is disposed with the world (textures are shared and cached).
import * as THREE from 'three';
import { grimeTexture, panelTexture, surfaceLayer } from '../models/materials.js';
import { terrainMaterial, addSway, slagMaterial, glowMat, WORLD_TIME } from './worldMaterials.js';
import { hazardTex, neonAtlas, canvasTex } from './textures.js';
import { pbrPropMaterial, pbrTerrainMaterial, THEME_SETS } from './pbr.js';
import { leafAtlas, needleAtlas, barkTexture, cardMaterial } from './foliage.js';

const GLOWS = {
  friendly: [0x4dd17a, 3], red: [0xff2a1a, 4], amber: [0xffa030, 3.5], white: [0xfff4e0, 3], cyan: [0x40e0ff, 3.2],
  lamp: [0xffd6a0, 4.5], pink: [0xff3cac, 3.4], adpanel: [0x8ad8ff, 0.9], deadeye: [0xff2a1a, 1.2], blue: [0x4da3ff, 3.2],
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

/** Saguaro skin: vertical ribs (darker grooves), areole dots with pale spines, waxy mottling. */
function cactusTex() {
  const t = canvasTex('worldCactus', 256, 256, (g, s) => {
    g.fillStyle = '#7c8a66'; g.fillRect(0, 0, s, s);
    for (let i = 0; i < 400; i++) { g.fillStyle = `rgba(${Math.random() < 0.5 ? '60,72,48' : '150,160,128'},${0.05 + Math.random() * 0.1})`; g.fillRect(Math.random() * s, Math.random() * s, 2 + Math.random() * 6, 6 + Math.random() * 30); }
    const ribs = 8;
    for (let r = 0; r < ribs; r++) {
      const x = (r + 0.5) * s / ribs;
      const gr = g.createLinearGradient(x - s / ribs / 2, 0, x + s / ribs / 2, 0);
      gr.addColorStop(0, 'rgba(30,40,24,0.55)'); gr.addColorStop(0.5, 'rgba(255,255,230,0.08)'); gr.addColorStop(1, 'rgba(30,40,24,0.55)');
      g.fillStyle = gr; g.fillRect(x - s / ribs / 2, 0, s / ribs, s);
      for (let y = 4; y < s; y += 11) { g.fillStyle = 'rgba(200,190,160,0.9)'; g.fillRect(x - 1, y, 2, 2); g.strokeStyle = 'rgba(225,215,185,0.6)'; g.lineWidth = 0.7; g.beginPath(); g.moveTo(x, y); g.lineTo(x - 4, y - 3); g.moveTo(x, y); g.lineTo(x + 4, y - 3); g.stroke(); }
    }
  });
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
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
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, metalness: 0.15, roughness: 0.55, roughnessMap: grimeTexture(256, 3) });
  m.name = 'paintAll';
  // painted steel in the field: chipped edges to bare metal, grime in corners, dust on top, mud at the foot
  surfaceLayer(m, { kind: 'paint', proj: 'tri', scale: 1.2, wear: 0.6, grime: 0.65, rust: 0.12, dust: 0.4, ground: 0.5, bare: 0x6e7074, edgeRadius: 0.03 });
  return m;
}

export function makeMaterials(style) {
  const cache = new Map();
  const grime = grimeTexture(256, 3);
  const pal = style.palette || {};
  const std = (o) => new THREE.MeshStandardMaterial(o);
  // photographic triplanar variant when the texture set is loaded, else the procedural material
  const P = (setId, o, fallback) => pbrPropMaterial(setId, o) || fallback();
  const rockSets = THEME_SETS.rock[style.id] || THEME_SETS.rock.canyon;
  // automotive paint: metallic base under a glossy clear coat, lightly scuffed and dusty
  const carPaint = (color) => surfaceLayer(new THREE.MeshPhysicalMaterial({ color, metalness: 0.45, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.06 }),
    { kind: 'paint', proj: 'tri', scale: 1, wear: 0.25, grime: 0.5, dust: 0.35, ground: 0.45, bare: 0x8a8c90, edgeRadius: 0.04 });
  // worn structural steel
  const steelSurf = (m) => surfaceLayer(m, { kind: 'metal', proj: 'tri', scale: 1.2, wear: 0.45, grime: 0.6, rust: 0.22, dust: 0.3, ground: 0.4, edgeRadius: 0.03 });
  const defs = {
    steel: () => steelSurf(std({ color: 0x9aa0a6, metalness: 0.85, roughness: 0.38, roughnessMap: grime })),
    steelDark: () => steelSurf(std({ color: 0x3a3e44, metalness: 0.75, roughness: 0.5, roughnessMap: grime })),
    scaffoldMetal: () => steelSurf(std({ color: 0x8a8e90, metalness: 0.8, roughness: 0.45, roughnessMap: grime })),
    crateMetal: () => std({ color: pal.crate ?? 0x56603e, metalness: 0.45, roughness: 0.6, map: panelTexture(256, '#9aa08c', '#3a4036') }),
    wood: () => std({ color: 0xc0a080, metalness: 0, roughness: 0.85, map: woodTex() }),
    woodDark: () => std({ color: 0x5a4430, metalness: 0, roughness: 0.9 }),
    rust: () => P('rust_coarse_01', { metalness: 0.5, size: 1.6 }, () => std({ color: 0x7a4426, metalness: 0.45, roughness: 0.85, roughnessMap: grime })),
    hazard: () => std({ map: hazardTex(), metalness: 0.2, roughness: 0.6 }),
    barrelRed: () => std({ color: 0x7a2620, metalness: 0.2, roughness: 0.5, roughnessMap: grime }),
    barrelBlue: () => std({ color: 0x28425e, metalness: 0.2, roughness: 0.5, roughnessMap: grime }),
    barrelYellow: () => std({ color: 0xb08a24, metalness: 0.15, roughness: 0.55, roughnessMap: grime }),
    paintWhite: () => std({ color: 0xd8dadc, metalness: 0.3, roughness: 0.45 }),
    paintRed: () => std({ color: 0xa83226, metalness: 0.3, roughness: 0.5 }),
    paintYellow: () => std({ color: 0xbc9228, metalness: 0.35, roughness: 0.5, roughnessMap: grime }),
    pipePaint: () => std({ color: pal.pipe ?? 0x6a7a6a, metalness: 0.25, roughness: 0.5, roughnessMap: grime }),
    tankPaint: () => std({ color: pal.tank ?? 0x8a8c88, metalness: 0.55, roughness: 0.5, map: panelTexture(512, '#a8aaa4', '#5a5c58') }),
    rubber: () => std({ color: 0x18181a, metalness: 0, roughness: 0.9 }),
    glass: () => std({ color: 0x0c1218, metalness: 0.9, roughness: 0.06 }),
    glassClear: () => std({ color: 0x9ac0d8, metalness: 0.2, roughness: 0.05, transparent: true, opacity: 0.25, depthWrite: false }),
    signBack: () => std({ color: 0x141418, metalness: 0.6, roughness: 0.5 }),
    // saguaro: dusty grey-green, waxy (not a saturated toy green); fine vertical ribs from the bark map
    cactus: () => std({ color: 0x9a9a86, metalness: 0, roughness: 0.66, map: cactusTex() }),
    tarp: () => std({ color: pal.tarp ?? 0x6a6448, metalness: 0, roughness: 0.95, side: THREE.DoubleSide }),
    wreckPaint: () => surfaceLayer(std({ color: pal.wreck ?? 0x5a5a48, metalness: 0.2, roughness: 0.78, map: panelTexture(256, '#8a8a78', '#3a3a30'), roughnessMap: grime }),
      { kind: 'paint', proj: 'tri', scale: 1.0, wear: 0.85, grime: 0.7, rust: 0.45, dust: 0.5, ground: 0.6, bare: 0x5a5c60, edgeRadius: 0.05 }),
    burnt: () => std({ color: 0x2a2624, metalness: 0.4, roughness: 0.9 }),
    robotScrap: () => std({ color: 0x5c6066, metalness: 0.75, roughness: 0.55, map: panelTexture(256, '#8a9098', '#2c3036'), roughnessMap: grime }),
    bark: () => std({ color: pal.bark ? new THREE.Color(pal.bark).lerp(new THREE.Color(0xffffff), 0.6) : 0xe0d8cc, metalness: 0, roughness: 0.95, map: barkTexture() }),
    // alpha-cut leaf / needle cards (foliage.js)
    foliage: () => addSway(cardMaterial(leafAtlas(), { color: pal.leaf ?? 0xd0d8c0 }), { amp: 0.25, freq: 1.3 }),
    foliageLight: () => addSway(cardMaterial(leafAtlas(), { color: 0xf4f0c8 }), { amp: 0.25, freq: 1.3 }),
    pineNeedles: () => addSway(cardMaterial(needleAtlas(), { color: 0xe8ece4, rough: 0.8 }), { amp: 0.1, freq: 1.1 }),
    needles: () => addSway(std({ color: 0x24402e, metalness: 0, roughness: 0.85, flatShading: true }), { amp: 0.12, freq: 1.1 }),
    snowSway: () => addSway(std({ color: 0xeef4fa, metalness: 0, roughness: 0.7, flatShading: true }), { amp: 0.12, freq: 1.1 }),
    snow: () => P('snow_02', { tint: 0xf4f8ff, size: 2.5, top: 'snow_02', topMin: -0.2, topMax: 0.2 }, () => std({ color: 0xe6eef6, metalness: 0, roughness: 0.75 })),
    leafDark: () => addSway(std({ color: 0x33472a, metalness: 0, roughness: 0.8 }), { amp: 0.3, freq: 1.3 }),
    leafLight: () => addSway(std({ color: 0x4a5e32, metalness: 0, roughness: 0.8 }), { amp: 0.3, freq: 1.3 }),
    vine: () => addSway(std({ color: 0x3a3424, metalness: 0, roughness: 0.9 }), { amp: 0.35, freq: 1.0 }),
    fern: () => addSway(std({ color: 0x3a6a2a, metalness: 0, roughness: 0.8, side: THREE.DoubleSide }), { amp: 0.15, freq: 2.0 }),
    concreteLight: () => P('concrete_wall_008', { tint: 0xf0ece4, streaks: 0.8 }, () => std({ color: 0xb0aca4, metalness: 0, roughness: 0.9, roughnessMap: grime })),
    concrete: () => P('concrete_wall_008', { tint: 0xb8b4ac, streaks: 0.8 }, () => std({ color: 0x8c8a84, metalness: 0, roughness: 0.9, roughnessMap: grime })),
    concreteMoss: () => terrainMaterial('concrete', { sideScale: 1 / 6, topScale: 1 / 4, topMin: 0.4, topMax: 0.7 }),
    rock: () => pbrTerrainMaterial({ side: rockSets[0], top: rockSets[1], tint: pal.rock ?? 0xffffff, topMin: 0.76, topMax: 0.93, heightBlend: 0.7, macro: 0.3 })
      || terrainMaterial(style.rockTex || 'canyon', { sideScale: 1 / 6, topScale: 1 / 4, topMin: 0.5, topMax: 0.85, flat: style.rockTex === 'ice', color: pal.rock ?? 0xffffff }),
    rockDark: () => P('rock_face', { tint: 0x5a504c }, () => std({ color: 0x2a2220, metalness: 0.1, roughness: 0.9, flatShading: true })),
    ice: () => pbrTerrainMaterial({ side: 'rock_boulder_dry', top: 'snow_02', tint: 0xc8d6e4, topMin: 0.5, topMax: 0.75, heightBlend: 0.6, sideRough: 0.7 })
      || terrainMaterial('ice', { sideScale: 1 / 6, topScale: 1 / 4, flat: true }),
    iceClear: () => std({ color: 0xa8d8ff, metalness: 0.1, roughness: 0.08, transparent: true, opacity: 0.8, emissive: 0x1a4a6a, emissiveIntensity: 0.4, flatShading: true }),
    carRed: () => carPaint(0x8a1a1a),
    carBlue: () => carPaint(0x1a3a6a),
    carWhite: () => carPaint(0xc8cacc),
    carBlack: () => carPaint(0x141418),
    carYellow: () => carPaint(0xc89a10),
    dumpGreen: () => std({ color: 0x2a4a32, metalness: 0.2, roughness: 0.6, roughnessMap: grime }),
    dumpBlue: () => std({ color: 0x22385a, metalness: 0.2, roughness: 0.6, roughnessMap: grime }),
    baseHull: () => std({ color: pal.base ?? 0x6a7060, metalness: 0.5, roughness: 0.55, map: panelTexture(512, '#a4aa98', '#4a5044'), roughnessMap: grime }),
    sandbag: () => P('sandy_gravel_02', { tint: pal.sandbag ?? 0x8a7a5a, size: 1.2, macro: 0.1 }, () => std({ color: pal.sandbag ?? 0x8a7a5a, metalness: 0, roughness: 0.95 })),
    concreteDS: () => P('concrete_wall_008', { tint: 0x8a8680, side: THREE.DoubleSide }, () => std({ color: 0x6a6662, metalness: 0, roughness: 0.9, roughnessMap: grime, side: THREE.DoubleSide })),
    yellowDS: () => surfaceLayer(std({ color: 0xbc9228, metalness: 0.3, roughness: 0.55, roughnessMap: grime, side: THREE.DoubleSide }), { kind: 'paint', proj: 'tri', scale: 1.2, wear: 0.55, grime: 0.6, dust: 0.3, bare: 0x6e7074, edgeRadius: 0.03 }),
    stackPaint: () => std({ color: 0x5a524c, metalness: 0.2, roughness: 0.6, roughnessMap: grime }),
    puddle: () => std({ color: 0x18221e, metalness: 0.1, roughness: 0.04, transparent: true, opacity: 0.85 }),
    canopy: () => std({ color: 0x2c3e24, metalness: 0, roughness: 0.9 }),
    damFace: () => terrainMaterial('concrete', { sideScale: 1 / 14, topScale: 1 / 10, topMin: 0.6, topMax: 0.8 }),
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
  const PAINTS = ['barrelRed', 'barrelBlue', 'barrelYellow', 'paintWhite', 'paintRed', 'paintYellow', 'dumpGreen', 'dumpBlue', 'pipePaint', 'stackPaint'];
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
