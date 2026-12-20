// Structures: upgrade terminal, gunship (airstrike flyby), spawn_gate (robot factory portal).
import * as THREE from 'three';
import {
  TAU, clamp, lerp, smooth, damp, rng, Parts, mat, glow, decalMat, rbox, box, cyl, sphere, torus, lathe, plate, tube, prism,
  mesh, sharedGeo, group, fromTemplate, nodes, Particles, GLSL_HEX, haloSprite, stencilTexture,
} from './kit.js';

const BASIC_VERT = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;

// ================================================================== terminal
const SCREEN_FRAG = /* glsl */`
uniform float uTime, uBright; varying vec2 vUv;
float h1(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
float rect(vec2 p, vec2 a, vec2 b) { return step(a.x, p.x) * step(p.x, b.x) * step(a.y, p.y) * step(p.y, b.y); }
void main() {
  vec2 uv = vUv;
  vec3 bg = vec3(0.01, 0.05, 0.045);
  vec3 ink = vec3(0.25, 1.0, 0.8);
  float I = 0.0;
  // frame + header
  float fr = 1.0 - rect(uv, vec2(0.02, 0.03), vec2(0.98, 0.97));
  I += fr * 0.5;
  I += rect(uv, vec2(0.05, 0.86), vec2(0.55, 0.92)) * 0.9;
  I += rect(uv, vec2(0.6, 0.86), vec2(0.95, 0.92)) * (0.3 + 0.3 * step(0.5, fract(uTime * 1.3)));
  // scrolling text lines
  float sy = uv.y + uTime * 0.04;
  float row = floor(sy * 22.0);
  float len = 0.12 + h1(row) * 0.3;
  float ln = step(0.35, fract(sy * 22.0)) * rect(uv, vec2(0.05, 0.08), vec2(0.05 + len, 0.8));
  float word = step(0.25, fract(uv.x * 28.0 + h1(row + 3.0)));
  I += ln * word * 0.55;
  // stat bars (upgrade levels)
  for (int i = 0; i < 4; i++) {
    float fi = float(i);
    float y0 = 0.62 - fi * 0.14;
    float fill = 0.25 + 0.6 * h1(fi + 7.0) + 0.06 * sin(uTime * 1.5 + fi);
    I += rect(uv, vec2(0.58, y0), vec2(0.58 + 0.36 * fill, y0 + 0.07)) * 0.85;
    I += rect(uv, vec2(0.58, y0), vec2(0.94, y0 + 0.07)) * 0.12;
  }
  // upgrade chevron
  vec2 c = uv - vec2(0.76, 0.78);
  float chev = step(abs(abs(c.x) * 1.2 + c.y * 1.0 + 0.0 - 0.02 - fract(uTime * 0.8) * 0.06), 0.012) * step(abs(c.x), 0.07);
  I += chev * 1.4;
  // scanlines, flicker, vignette
  I *= 0.82 + 0.18 * sin(uv.y * 340.0);
  I *= 0.94 + 0.06 * sin(uTime * 37.0);
  float sweep = smoothstep(0.0, 0.02, fract(uv.y - uTime * 0.25)) * (1.0 - smoothstep(0.02, 0.08, fract(uv.y - uTime * 0.25)));
  vec3 col = bg + ink * (I + sweep * 0.25);
  col *= (0.55 + 0.75 * uBright) * (1.0 - 0.25 * length(uv - 0.5));
  gl_FragColor = vec4(col * 1.6, 1.0);
}`;
const CONE_FRAG = /* glsl */`
uniform float uTime, uBright; uniform vec3 uColor; varying vec2 vUv;
void main() {
  float a = (1.0 - vUv.y);
  float stripes = 0.7 + 0.3 * sin(vUv.y * 40.0 - uTime * 6.0);
  gl_FragColor = vec4(uColor * a * a * stripes * (0.35 + 0.65 * uBright), 1.0);
}`;
const HOLO = 0x40ffc8;
function buildTerminal() {
  const root = new THREE.Group();
  const P = new Parts(0.9);
  P.add('concrete', rbox(1.5, 0.12, 1.1, 0.03), { p: [0, 0.06, 0.02] });
  P.add('hazard', box(1.5, 0.04, 0.02), { p: [0, 0.1, 0.575], uv: 0.3 });
  P.add('gate', prism([[-0.36, 0.12], [0.32, 0.12], [0.32, 0.8], [0.5, 0.92], [0.5, 0.99], [0.0, 1.03], [-0.36, 1.03]], 1.02, 0.03), { r: [0, -Math.PI / 2, 0] });
  P.add('gate', prism([[-0.4, 0.98], [0.0, 0.98], [0.06, 1.86], [-0.06, 2.02], [-0.4, 2.02]], 0.92, 0.03), { r: [0, -Math.PI / 2, 0] });
  P.add('dark', rbox(0.84, 0.6, 0.07, 0.025), { p: [0, 1.46, 0.07], r: [-0.07, 0, 0] });
  for (const sx of [-1, 1]) {
    P.add('gunmetal', rbox(0.12, 1.95, 0.55, 0.03), { p: [sx * 0.57, 1.0, -0.1] });
    P.add('dark', box(0.04, 1.4, 0.06), { p: [sx * 0.57, 1.0, 0.18] });
    P.add('steel', tube([[sx * 0.63, 0.5, 0.05], [sx * 0.72, 0.52, 0.05], [sx * 0.72, 0.9, 0.05], [sx * 0.63, 0.92, 0.05]], 0.016, 10, 5));
  }
  // keyboard deck
  P.add('dark', rbox(0.72, 0.03, 0.24, 0.01), { p: [0, 1.0, 0.25], r: [0.1, 0, 0] });
  for (let r = 0; r < 3; r++) for (let c = 0; c < 10; c++) P.add('gunmetal', box(0.05, 0.018, 0.05), { p: [-0.29 + c * 0.065, 1.02 - r * 0.006, 0.19 + r * 0.06], r: [0.1, 0, 0] });
  P.add('dark', rbox(0.6, 0.4, 0.03, 0.02), { p: [0, 0.55, 0.335] });
  for (let k = 0; k < 6; k++) P.add('gunmetal', box(0.5, 0.025, 0.02), { p: [0, 0.4 + k * 0.055, 0.35] });
  // back: vents + cables
  for (let k = 0; k < 5; k++) P.add('dark', box(0.6, 0.03, 0.03), { p: [0, 1.3 + k * 0.08, -0.43] });
  P.add('rubber', tube([[0.2, 0.6, -0.4], [0.25, 0.3, -0.55], [0.3, 0.06, -0.8], [0.4, 0.04, -1.3]], 0.04, 16, 6));
  P.add('rubber', tube([[-0.2, 0.7, -0.4], [-0.3, 0.35, -0.6], [-0.4, 0.06, -0.85], [-0.6, 0.04, -1.2]], 0.03, 16, 6));
  // holo projector dish on top
  P.add('gunmetal', lathe([[0.0, 2.0], [0.16, 2.0], [0.22, 2.05], [0.24, 2.12], [0.2, 2.13], [0.12, 2.07], [0, 2.07]], 20), { p: [0, 0, -0.18] });
  P.add('steel', cyl(0.006, 0.008, 0.5, 5), { p: [0.35, 2.25, -0.3] });
  root.add(P.build(mat, { name: 'terminalBody' }));
  root.add(mesh(sharedGeo(new THREE.PlaneGeometry(0.6, 0.15)), decalMat('upgrade', stencilTexture('UPGRADE', { color: '#d8e8e0' })), { p: [0, 0.86, 0.325], shadows: false }));
  for (const sx of [-1, 1]) root.add(mesh(sharedGeo(box(0.02, 1.3, 0.02)), glow('termStrip', HOLO, 2.6), { p: [sx * 0.57, 1.0, 0.215], shadows: false }));
  root.add(mesh(sharedGeo(torus(0.2, 0.012, 6, 28)), glow('termStrip', HOLO, 2.6), { p: [0, 2.12, -0.18], r: [Math.PI / 2, 0, 0], shadows: false }));
  root.add(mesh(sharedGeo(sphere(0.016, 6, 5)), glow('termRed', 0xff5030, 4), { p: [0.35, 2.51, -0.3], shadows: false, name: 'tip' }));
  root.add(mesh(sharedGeo(rbox(0.12, 0.02, 0.12, 0.008)), glow('termStrip', HOLO, 2.6), { p: [0.42, 1.0, 0.32], shadows: false, name: 'pad' }));
  return root;
}
export function terminal() {
  const root = fromTemplate('terminal', buildTerminal);
  const N = nodes(root);
  const screenMat = new THREE.ShaderMaterial({ vertexShader: BASIC_VERT, fragmentShader: SCREEN_FRAG, uniforms: { uTime: { value: 0 }, uBright: { value: 0.5 } }, toneMapped: false });
  const screen = mesh(sharedGeo(new THREE.PlaneGeometry(0.76, 0.5)), screenMat, { p: [0, 1.46, 0.108], r: [-0.07, 0, 0], shadows: false });
  root.add(screen);
  const coneMat = new THREE.ShaderMaterial({ vertexShader: BASIC_VERT, fragmentShader: CONE_FRAG, uniforms: { uTime: { value: 0 }, uBright: { value: 0.5 }, uColor: { value: new THREE.Color(HOLO).multiplyScalar(0.8) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  const cone = mesh(sharedGeo(cyl(0.38, 0.16, 0.6, 24, true).translate(0, 0.3, 0)), coneMat, { p: [0, 2.08, -0.18], shadows: false });
  root.add(cone);
  // hologram: wire icosahedron + glowing core + orbit rings + rising chevrons
  const holo = group('holo', root, [0, 2.55, -0.18]);
  const wireMat = new THREE.LineBasicMaterial({ color: new THREE.Color(HOLO).multiplyScalar(1.5), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const wire = new THREE.LineSegments(holoWireGeo(), wireMat);
  holo.add(wire);
  const core = mesh(holoCoreGeo(), glow('holoCore', HOLO, 1.8), { shadows: false });
  holo.add(core);
  const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(HOLO).multiplyScalar(1.4), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const r1 = mesh(sharedGeo(torus(0.3, 0.006, 4, 48)), ringMat, { shadows: false });
  const r2 = mesh(sharedGeo(torus(0.36, 0.004, 4, 48)), ringMat, { shadows: false });
  holo.add(r1, r2);
  const chevs = [];
  for (let k = 0; k < 3; k++) { const c = mesh(chevronGeo(), ringMat, { shadows: false }); holo.add(c); chevs.push(c); }
  const halo = haloSprite('holoHalo', HOLO, 0.3, 0.8); holo.add(halo);
  let t = 0, bright = 0.5;
  return {
    root,
    update(dt, s = {}) {
      t += dt;
      const time = s.time ?? t;
      const active = s.active !== false;
      bright = damp(bright, active ? (s.nearby ? 1 : 0.45) : 0.1, 5, dt);
      screenMat.uniforms.uTime.value = time; screenMat.uniforms.uBright.value = bright;
      coneMat.uniforms.uTime.value = time; coneMat.uniforms.uBright.value = bright;
      holo.visible = active;
      holo.position.y = 2.55 + Math.sin(time * 1.6) * 0.04;
      holo.scale.setScalar(0.85 + bright * 0.3);
      wire.rotation.set(time * 0.35, time * 0.8, 0);
      core.rotation.set(0, -time * 1.5, time * 0.6);
      r1.rotation.set(Math.PI / 2 + Math.sin(time * 0.9) * 0.4, 0, time);
      r2.rotation.set(Math.PI / 2 + Math.cos(time * 0.7) * 0.5, time * 0.5, 0);
      for (let k = 0; k < 3; k++) {
        const f = (time * 0.5 + k / 3) % 1;
        chevs[k].position.y = -0.25 + f * 0.5;
        chevs[k].scale.setScalar(0.5 + Math.sin(f * Math.PI) * 0.6);
        chevs[k].visible = bright > 0.6;
      }
      wireMat.opacity = 0.5 + bright * 0.5 + Math.sin(time * 30) * 0.05;
      ringMat.opacity = 0.35 + bright * 0.6;
      halo.scale.setScalar(0.5 + bright * 0.5);
      N.tip.visible = Math.sin(time * 3) > 0.6;
      N.pad.visible = bright > 0.6 || Math.sin(time * 2) > 0;
    },
    dispose() { screenMat.dispose(); coneMat.dispose(); wireMat.dispose(); ringMat.dispose(); },
  };
}
let HW = null, HC = null, CH = null;
function holoWireGeo() { if (!HW) HW = sharedGeo(new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(0.24, 1))); return HW; }
function holoCoreGeo() { if (!HC) HC = sharedGeo(new THREE.OctahedronGeometry(0.1, 0)); return HC; }
function chevronGeo() {
  if (!CH) CH = sharedGeo(prism([[-0.12, -0.04], [0, 0.06], [0.12, -0.04], [0.12, 0.0], [0, 0.1], [-0.12, 0.0]], 0.01, 0));
  return CH;
}

// ================================================================== gunship
function buildGunship() {
  const root = new THREE.Group();
  const P = new Parts(3);
  const fus = [[0, -7], [0.4, -6.8], [0.7, -6], [0.95, -4], [1.25, -1], [1.3, 1.5], [1.15, 3.5], [0.85, 5.2], [0.45, 6.5], [0.1, 7.1], [0, 7.15]];
  P.add('gate', lathe(fus, 10), { r: [Math.PI / 2, 0, Math.PI / 10], s: [1.15, 1, 0.8] });
  P.add('gateDark', lathe([[0, -1.5], [0.9, -1.4], [1.0, 1.8], [0, 2.0]], 8), { r: [Math.PI / 2, 0, 0], p: [0, -0.55, 0.2], s: [1, 1, 0.55] });
  P.add('glass', sphere(1, 16, 12), { p: [0, 0.62, 4.2], s: [0.62, 0.42, 1.55] });
  P.add('gunmetal', rbox(0.9, 0.12, 0.4, 0.04), { p: [0, 0.9, 2.6] });
  // wings (swept) + engines
  for (const sx of [-1, 1]) {
    const wing = [[0, 1.6], [6.6, -1.0], [7.1, -2.0], [6.7, -2.5], [0, -1.8]];
    P.add('gate', prism(wing.map(([x, z]) => [x * sx, z]), 0.28, 0.06), { r: [Math.PI / 2, 0, 0], p: [0, 0.05, 0] });
    P.add('hazard', box(0.9, 0.3, 0.32), { p: [sx * 6.75, 0.05, -1.75], r: [0, -sx * 0.3, 0], uv: 0.6 });
    const nx = sx * 2.7;
    P.add('gunmetal', lathe([[0, -2.8], [0.42, -2.7], [0.62, -2.0], [0.66, 1.0], [0.55, 1.9], [0.3, 2.2], [0, 2.25]], 16), { r: [Math.PI / 2, 0, 0], p: [nx, -0.15, -0.4] });
    P.add('dark', lathe([[0.42, -2.8], [0.5, -3.1], [0.36, -3.1], [0.3, -2.8]], 16), { r: [Math.PI / 2, 0, 0], p: [nx, -0.15, -0.4] });
    P.add('gateDark', rbox(0.22, 0.5, 2.2, 0.06), { p: [nx, 0.32, -0.6] });
    // tail fins
    P.add('gate', prism([[0, 0], [1.5, 0], [1.9, 1.9], [1.3, 2.0], [0.4, 0.5]], 0.14, 0.04), { p: [sx * 1.0, 0.4, -5.2], r: [0, -Math.PI / 2, sx * 0.35] });
    P.add('gate', prism([[0, 0.4], [2.6, -0.3], [2.8, -0.9], [0, -1.0]].map(([x, z]) => [x * sx, z]), 0.12, 0.03), { r: [Math.PI / 2, 0, 0], p: [0, 0.3, -5.6] });
    // bombs under the wings
    for (const bz of [-0.4, 0.6]) {
      P.add('gunmetal', box(0.08, 0.25, 0.5), { p: [sx * (4.2 + bz), -0.18, bz * 0.3] });
      P.add('olive', lathe([[0, -0.9], [0.14, -0.75], [0.18, -0.2], [0.18, 0.5], [0.1, 0.8], [0, 0.85]], 12), { r: [Math.PI / 2, 0, 0], p: [sx * (4.2 + bz), -0.45, bz * 0.3] });
    }
  }
  // chin cannon
  P.add('gunmetal', sphere(0.35, 12, 10), { p: [0, -0.72, 4.3] });
  for (const bx of [-0.08, 0.08]) P.add('steel', cyl(0.04, 0.04, 1.2, 8), { p: [bx, -0.75, 5.0], r: [Math.PI / 2, 0, 0] });
  P.add('steel', cyl(0.02, 0.02, 1.2, 5), { p: [0, 1.2, -2.0], r: [0.2, 0, 0] });
  root.add(P.build(mat, { name: 'gunshipBody' }));
  root.add(mesh(sharedGeo(new THREE.PlaneGeometry(1.4, 0.35)), decalMat('gs07', stencilTexture('VX-07', { color: '#e7e1c8' })), { p: [-1.45, 0.1, 0.5], r: [0, -Math.PI / 2, 0], shadows: false }));
  // engine glow + flames
  const fl = group('flames', root);
  for (const sx of [-1, 1]) {
    fl.add(mesh(sharedGeo(cyl(0.36, 0.36, 0.05, 16)), glow('gsEngine', 0x7fc8ff, 3.5), { p: [sx * 2.7, -0.15, -3.45], r: [Math.PI / 2, 0, 0], shadows: false }));
    const f = mesh(sharedGeo(cyl(0.34, 0.0, 3.2, 14, true).translate(0, -1.6, 0)), gsFlame(), { p: [sx * 2.7, -0.15, -3.45], r: [-Math.PI / 2, 0, 0], shadows: false, name: 'flame' + (sx > 0 ? 'R' : 'L') });
    fl.add(f);
  }
  root.add(mesh(sharedGeo(sphere(0.09, 8, 6)), glow('navRed', 0xff2a1a, 5), { p: [-7.05, 0.1, -2.0], shadows: false, name: 'navL' }));
  root.add(mesh(sharedGeo(sphere(0.09, 8, 6)), glow('navGreen', GREEN_N, 5), { p: [7.05, 0.1, -2.0], shadows: false, name: 'navR' }));
  root.add(mesh(sharedGeo(sphere(0.08, 8, 6)), glow('navWhite', 0xffffff, 6), { p: [0, 1.33, -2.1], shadows: false, name: 'strobe' }));
  root.add(mesh(sharedGeo(new THREE.PlaneGeometry(0.5, 0.2)), glow('gsHud', 0x40ffa0, 2), { p: [0, 0.72, 3.4], r: [-1.1, 0, 0], shadows: false }));
  return root;
}
const GREEN_N = 0x4dff8a;
let GSF = null;
function gsFlame() {
  if (GSF) return GSF;
  GSF = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x8fc8ff).multiplyScalar(2.5), transparent: true, opacity: 0.75, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  GSF.userData.shared = true;
  return GSF;
}
export function gunship() {
  const root = fromTemplate('gunship', buildGunship);
  const N = nodes(root);
  const body = root;
  let t = 0;
  return {
    root,
    update(dt, s = {}) {
      t += dt;
      const time = s.time ?? t;
      N.flameL.scale.set(1, 0.8 + Math.random() * 0.4, 1);
      N.flameR.scale.set(1, 0.8 + Math.random() * 0.4, 1);
      N.navL.visible = N.navR.visible = (time % 1) < 0.5;
      N.strobe.visible = (time % 0.9) < 0.06;
    },
  };
}

// ================================================================== spawn gate (robot factory portal)
const PORTAL_FRAG = /* glsl */`
uniform float uTime, uPower; varying vec2 vUv;
${GLSL_HEX}
void main() {
  vec2 p = (vUv - vec2(0.5, 0.42)) * vec2(1.5, 1.0);
  float r = length(p), a = atan(p.y, p.x);
  float sw = a + r * 6.0 - uTime * 0.9;
  float n = sin(sw * 3.0) * 0.5 + 0.5;
  float n2 = sin(a * 7.0 - r * 18.0 + uTime * 3.0) * 0.5 + 0.5;
  float core = exp(-r * 4.5);
  float rings = smoothstep(0.85, 1.0, sin(r * 40.0 - uTime * 6.0));
  float I = 0.12 + n * 0.3 + n * n2 * 0.35 + core * 0.8 + rings * 0.25 * (1.0 - r);
  vec3 hc = hexCell(vUv * vec2(18.0, 12.0));
  I += (1.0 - smoothstep(0.0, 0.05, hc.x)) * 0.25 * (0.5 + 0.5 * sin(uTime * 2.0 + hash12(hc.yz) * 6.28));
  float edge = smoothstep(0.0, 0.08, vUv.x) * smoothstep(1.0, 0.92, vUv.x) * smoothstep(0.0, 0.03, vUv.y) * smoothstep(1.0, 0.85, vUv.y);
  vec3 col = mix(vec3(0.9, 0.08, 0.03), vec3(1.0, 0.4, 0.12), core) * I * edge * uPower;
  gl_FragColor = vec4(col, 1.0);
}`;
const SG_W = 22, SG_H = 14;
function buildSpawnGate(inner) {
  // inner = half width of the opening; total width ≈ 2 * inner + 7.8
  const root = new THREE.Group();
  const P = new Parts(2.4);
  for (const sx of [-1, 1]) {
    const x0 = sx * (inner + 1.9);
    // tapered tower
    P.add('enemy', prism([[-2.0, 0], [2.0, 0], [1.6, 9], [1.2, SG_H - 1], [-1.4, SG_H - 1], [-1.9, 9]], 4.6, 0.12), { p: [x0, 0, 0], r: [0, 0, 0], s: [1, 1, 1] });
    P.add('rust', rbox(4.6, 1.2, 5.4, 0.1), { p: [x0, 0.6, 0] });
    P.add('hazard', box(4.62, 0.35, 5.42), { p: [x0, 1.35, 0], uv: 1.1 });
    for (let k = 0; k < 5; k++) P.add('gunmetal', rbox(4.2 - k * 0.12, 0.3, 4.9, 0.08), { p: [x0 + sx * 0.05, 2.6 + k * 2.0, 0] });
    // inner claw plates facing the opening
    for (let k = 0; k < 4; k++) P.add('enemyRed', prism([[0, 0], [1.2, 0.4], [1.6, 1.6], [0, 1.8]], 0.5, 0.06), { p: [sx * (inner + 0.1), 2.0 + k * 2.4, 2.4], r: [0, sx > 0 ? Math.PI : 0, 0], s: [sx > 0 ? 1 : 1, 1, 1] });
    // pipes
    for (const pz of [-1.6, -0.8]) P.add('steel', tube([[x0 - sx * 1.95, 0.5, pz], [x0 - sx * 2.25, 4, pz], [x0 - sx * 1.9, 9, pz], [x0 - sx * 1.4, 12.8, pz]], 0.18, 24, 8));
    // spikes on top
    for (let k = 0; k < 3; k++) P.add('gunmetal', cyl(0.0, 0.35, 2.2 + k * 0.6, 6), { p: [x0 + (k - 1) * 0.9, SG_H - 0.2 + k * 0.2, -1 + k * 0.6], r: [0.2 - k * 0.15, 0, (k - 1) * 0.25] });
    P.add('steel', cyl(0.05, 0.08, 3.0, 6), { p: [x0 - sx * 0.8, SG_H + 0.5, 1.6] });
  }
  // lintel
  P.add('enemy', prism([[-inner - 2.5, 0], [inner + 2.5, 0], [inner + 1.4, 2.8], [-inner - 1.4, 2.8]], 4.0, 0.12), { p: [0, SG_H - 4.0, 0] });
  P.add('rust', rbox(2 * inner + 1, 0.5, 4.4, 0.1), { p: [0, SG_H - 4.1, 0] });
  P.add('enemyRed', plate(5.2, 3.2, 0.5, 0.8), { p: [0, SG_H - 2.2, 2.1] });
  P.add('gunmetal', lathe([[0, -0.4], [1.6, -0.4], [1.7, 0.0], [1.4, 0.5], [0, 0.5]], 16), { r: [Math.PI / 2, 0, 0], p: [0, SG_H - 2.2, 2.5] });
  // arched inner frame segments (teeth)
  const seg = 13;
  for (let k = 0; k < seg; k++) {
    const a = Math.PI * (k / (seg - 1));
    const x = Math.cos(a) * (inner - 0.2), y = 1.0 + Math.sin(a) * 8.0;
    P.add('gunmetal', rbox(1.3, 0.7, 1.4, 0.1), { p: [x, Math.min(y, SG_H - 4.4), 1.0], r: [0, 0, a - Math.PI / 2] });
  }
  // floor conveyor ramp
  P.add('gunmetal', rbox(2 * inner, 0.18, 6.0, 0.06), { p: [0, 0.09, 1.5] });
  for (let k = 0; k < 10; k++) P.add('dark', box(2 * inner - 0.4, 0.04, 0.2), { p: [0, 0.19, -1.1 + k * 0.55] });
  root.add(P.build(mat, { name: 'spawnBody' }));
  // glows
  const eye = mesh(sharedGeo(cyl(1.15, 1.15, 0.1, 32)), glow('sgEye', 0xff2a14, 4), { p: [0, SG_H - 2.2, 3.0], r: [Math.PI / 2, 0, 0], shadows: false, name: 'eye' });
  root.add(eye);
  const iris = mesh(sharedGeo(torus(1.35, 0.08, 6, 6)), glow('sgEye2', 0xff5020, 3), { p: [0, SG_H - 2.2, 3.05], shadows: false, name: 'iris' });
  root.add(iris);
  for (const sx of [-1, 1]) {
    const x0 = sx * (inner + 1.9);
    for (let k = 0; k < 5; k++) root.add(mesh(sharedGeo(box(3.4, 0.08, 0.05)), glow('sgVent', 0xff3a14, 3), { p: [x0 + sx * 0.05, 3.3 + k * 2.0, 2.53], shadows: false, name: `vent${sx}_${k}` }));
    root.add(mesh(sharedGeo(sphere(0.14, 8, 6)), glow('sgEye', 0xff2a14, 4), { p: [x0 - sx * 0.8, SG_H + 2.05, 1.6], shadows: false, name: sx < 0 ? 'lampL' : 'lampR' }));
  }
  // chevrons on the ramp
  for (let k = 0; k < 4; k++) root.add(mesh(chevronGeo2(), glow('sgChev', 0xff3a14, 2.6), { p: [0, 0.2, 0.8 + k * 1.2], r: [-Math.PI / 2, 0, 0], s: [Math.min(6, inner * 0.7), 6, 1], shadows: false, name: 'chev' + k }));
  return root;
}
let CH2 = null;
function chevronGeo2() {
  if (!CH2) CH2 = sharedGeo(prism([[-0.12, -0.04], [0, 0.06], [0.12, -0.04], [0.12, 0.0], [0, 0.1], [-0.12, 0.0]], 0.01, 0));
  return CH2;
}
export function spawn_gate({ width = 24 } = {}) {
  const inner = clamp(Math.round(((width - 7.8) / 2) * 4) / 4, 3.5, 12);
  const root = fromTemplate('spawn_gate' + inner, () => buildSpawnGate(inner));
  const N = nodes(root);
  const pm = new THREE.ShaderMaterial({ vertexShader: BASIC_VERT, fragmentShader: PORTAL_FRAG, uniforms: { uTime: { value: 0 }, uPower: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  const portal = mesh(sharedGeo(new THREE.PlaneGeometry(1, 1)), pm, { p: [0, 5.0, 0.6], s: [inner * 2 - 0.4, 10, 1], shadows: false });
  root.add(portal);
  const halo = haloSprite('sgHalo', 0xff3a14, 1.0, 5); halo.position.set(0, SG_H - 2.2, 3.3); root.add(halo);
  const smoke = new Particles('smoke', 40), embers = new Particles('glow', 40);
  root.add(smoke.points, embers.points);
  let t = 0, power = 1;
  return {
    root,
    update(dt, s = {}) {
      t += dt;
      const time = s.time ?? t;
      power = damp(power, s.active === false ? 0.45 : 1, 3, dt);
      pm.uniforms.uTime.value = time * (0.6 + power * 0.6);
      pm.uniforms.uPower.value = power * (0.9 + 0.1 * Math.sin(time * 11));
      N.iris.rotation.z = time * 0.6;
      const throb = 0.75 + 0.25 * Math.sin(time * 2.2);
      N.eye.scale.set(throb, 1, throb);
      halo.scale.setScalar(4 + throb * 2 * power);
      for (let k = 0; k < 4; k++) N['chev' + k].visible = ((time * 2.5 * power - k) % 4 + 4) % 4 < 1.4;
      N.lampL.visible = N.lampR.visible = (time % 1.4) < 0.5;
      if (Math.random() < dt * 10) {
        const sx = Math.random() < 0.5 ? -1 : 1;
        smoke.emit(sx * (inner + 1.9) + (Math.random() - 0.5) * 2, SG_H - 0.5, (Math.random() - 0.5) * 3, (Math.random() - 0.5) * 0.4, 1.4, (Math.random() - 0.5) * 0.4, 5, 2.5 + Math.random() * 2, 0.12, 0.1, 0.1);
      }
      if (Math.random() < dt * 14 * power) embers.emit((Math.random() - 0.5) * inner * 1.7, 0.4 + Math.random() * 7, 1.2, (Math.random() - 0.5) * 0.5, 0.8 + Math.random(), 1 + Math.random() * 2, 1.4, 0.18, 3.2, 0.7, 0.2);
      smoke.update(dt); embers.update(dt);
    },
    dispose() { pm.dispose(); smoke.dispose(); embers.dispose(); },
  };
}
