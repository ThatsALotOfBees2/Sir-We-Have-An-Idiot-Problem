// Stratagem props: beacon, drop_pod, supply_crate, mine, barricade, shield_dome, repair_drone.
import * as THREE from 'three';
import {
  TAU, clamp, lerp, smooth, easeOut, easeIn, rng, Parts, mat, glow, decalMat, rbox, box, cyl, sphere, torus, lathe, plate, tube, prism,
  mesh, sharedGeo, group, fromTemplate, nodes, Particles, GLSL_HEX, haloSprite, stencilTexture, scorchTexture, dotTexture,
} from './kit.js';

const GREEN = 0x4dff8a;
const BLUE = 0x4da3ff;

// ================================================================== beacon
const BEAM_VERT = /* glsl */`varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
const BEAM_FRAG = /* glsl */`
uniform float uTime, uOn; uniform vec3 uColor; varying vec2 vUv;
void main() {
  float y = vUv.y;
  float fade = pow(1.0 - y, 1.6);
  float pulse = smoothstep(0.75, 1.0, fract(y * 9.0 - uTime * 1.6)) * 0.8;
  float core = 0.55 + 0.45 * sin(uTime * 9.0);
  float edge = abs(vUv.x - 0.5) * 2.0;
  float I = (0.35 + pulse + 0.15 * core) * fade * uOn;
  gl_FragColor = vec4(uColor * I, 1.0);
}`;
function buildBeacon() {
  const root = new THREE.Group();
  const P = new Parts(0.3);
  P.add('gunmetal', cyl(0.004, 0.045, 0.16, 8), { p: [0, -0.06, 0] });
  P.add('dark', lathe([[0.045, 0.02], [0.07, 0.04], [0.07, 0.2], [0.06, 0.24], [0.055, 0.3], [0.035, 0.33], [0, 0.33]], 16));
  for (let k = 0; k < 4; k++) P.add('rubber', cyl(0.074, 0.074, 0.018, 16), { p: [0, 0.07 + k * 0.035, 0] });
  P.add('steel', cyl(0.005, 0.006, 0.26, 5), { p: [0.025, 0.45, 0] });
  P.add('hazard', cyl(0.071, 0.071, 0.03, 16, true), { p: [0, 0.22, 0], uv: 0.1 });
  root.add(P.build(mat, { name: 'beaconBody' }));
  for (let k = 0; k < 3; k++) {
    const f = group('fin' + k, root, [Math.sin(k * TAU / 3) * 0.06, 0.05, Math.cos(k * TAU / 3) * 0.06]);
    f.rotation.order = 'YXZ'; f.rotation.y = k * TAU / 3;
    const FP = new Parts(0.3);
    FP.add('gunmetal', prism([[0, 0], [0.012, 0], [0.012, 0.16], [0, 0.18]], 0.05, 0.004), { r: [0, Math.PI / 2, 0], p: [0, -0.16, 0] });
    f.add(FP.build(mat, { name: 'finM' }));
  }
  return root;
}
export function beacon({ color = 0x4da3ff } = {}) {
  const root = fromTemplate('beacon', buildBeacon);
  const N = nodes(root);
  const c = new THREE.Color(color);
  const ring = mesh(sharedGeo(cyl(0.072, 0.072, 0.025, 16, true)), glow('beacon' + c.getHexString(), c, 3), { p: [0, 0.27, 0], shadows: false });
  const tip = mesh(sharedGeo(sphere(0.022, 8, 6)), glow('beacon' + c.getHexString(), c, 3), { p: [0.025, 0.59, 0], shadows: false });
  root.add(ring, tip);
  const beamMat = new THREE.ShaderMaterial({ vertexShader: BEAM_VERT, fragmentShader: BEAM_FRAG, uniforms: { uTime: { value: 0 }, uOn: { value: 0 }, uColor: { value: c.clone().multiplyScalar(1.25) } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false });
  const beamGeo = sharedGeo(cyl(0.09, 0.09, 1, 10, true).translate(0, 0.5, 0));
  const beam = mesh(beamGeo, beamMat, { p: [0, 0.3, 0], s: [1, 70, 1], shadows: false });
  const outerMat = beamMat.clone(); outerMat.uniforms.uColor.value = c.clone().multiplyScalar(0.12);
  const outer = mesh(beamGeo, outerMat, { p: [0, 0.3, 0], s: [2.6, 40, 2.6], shadows: false });
  beam.visible = outer.visible = false;
  const ringMat = new THREE.MeshBasicMaterial({ color: c.clone().multiplyScalar(1.2), map: ringTexture(), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  const ground = mesh(sharedGeo(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2)), ringMat, { p: [0, 0.03, 0], shadows: false });
  ground.visible = false;
  const halo = haloSprite('beaconHalo' + c.getHexString(), c, 1.2, 0.6); halo.position.y = 0.3;
  root.add(beam, outer, ground, halo);
  let landT = -1, t = 0;
  return {
    root,
    update(dt, s = {}) {
      t += dt;
      const time = s.time ?? t;
      if (s.landed && landT < 0) landT = time;
      const k = landT >= 0 ? clamp((time - landT) / 0.25, 0, 1) : 0;
      for (let i = 0; i < 3; i++) N['fin' + i].rotation.x = -lerp(0.05, 1.1, easeOut(k));
      beam.visible = outer.visible = ground.visible = k > 0;
      beamMat.uniforms.uTime.value = time;
      beamMat.uniforms.uOn.value = k * (0.85 + 0.15 * Math.sin(time * 20));
      outerMat.uniforms.uTime.value = time; outerMat.uniforms.uOn.value = beamMat.uniforms.uOn.value;
      const gp = ((time - landT) * 1.1) % 1;
      ground.scale.setScalar(0.3 + gp * 1.8);
      ringMat.opacity = (1 - gp) * k;
      const blink = Math.sin(time * (s.landed ? 14 : 6)) > 0;
      tip.visible = blink; halo.visible = s.landed ? true : blink;
      halo.scale.setScalar(0.5 + (blink ? 0.25 : 0));
      if (!s.landed) root.rotation.y += dt * 6;
    },
    dispose() { beamMat.dispose(); outerMat.dispose(); ringMat.dispose(); },
  };
}
function ringTexture() {
  return canvasRing();
}
let RING = null;
function canvasRing() {
  if (RING) return RING;
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const g = c.getContext('2d');
  const gr = g.createRadialGradient(64, 64, 40, 64, 64, 63);
  gr.addColorStop(0, 'rgba(255,255,255,0)'); gr.addColorStop(0.7, 'rgba(255,255,255,0.9)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = gr; g.fillRect(0, 0, 128, 128);
  RING = new THREE.CanvasTexture(c); RING.userData.shared = true;
  return RING;
}

// ================================================================== supply crate
function crateParts(P, w = 1.0, h = 0.6, d = 0.62, o = [0, 0, 0], slot = 'olive') {
  const [x, y, z] = o;
  P.add(slot, rbox(w, h, d, 0.05), { p: [x, y + h / 2, z] });
  P.add('dark', rbox(w + 0.02, 0.04, d + 0.02, 0.015), { p: [x, y + h * 0.72, z] });
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) {
    P.add('dark', rbox(0.12, h + 0.02, 0.12, 0.02), { p: [x + sx * (w / 2 - 0.05), y + h / 2, z + sz * (d / 2 - 0.05)] });
  }
  for (const sx of [-1, 1]) {
    P.add('steel', tube([[x + sx * w / 2, y + h * 0.5, z - 0.12], [x + sx * (w / 2 + 0.06), y + h * 0.5, z - 0.1], [x + sx * (w / 2 + 0.06), y + h * 0.5, z + 0.1], [x + sx * w / 2, y + h * 0.5, z + 0.12]], 0.014, 10, 5));
    for (const sz of [-1, 1]) P.add('steel', rbox(0.06, 0.08, 0.03, 0.01), { p: [x + sx * w * 0.25, y + h * 0.7, z + sz * (d / 2 + 0.01)] });
  }
  P.add('hazard', box(w * 0.5, 0.05, 0.01), { p: [x, y + h * 0.35, z + d / 2 + 0.003], uv: 0.25 });
  P.add('hazard', box(w * 0.5, 0.05, 0.01), { p: [x, y + h * 0.35, z - d / 2 - 0.003], uv: 0.25 });
}
function buildCrate() {
  const root = new THREE.Group();
  const P = new Parts(0.8);
  crateParts(P);
  root.add(P.build(mat, { name: 'crate' }));
  for (const sz of [-1, 1]) {
    root.add(mesh(sharedGeo(new THREE.PlaneGeometry(0.5, 0.125)), decalMat('supply', stencilTexture('SUPPLY', { color: '#e9e4d0' })), { p: [0, 0.48, sz * 0.322], r: [0, sz > 0 ? 0 : Math.PI, 0], shadows: false }));
  }
  root.add(mesh(sharedGeo(box(0.3, 0.02, 0.012)), glow('crateLight', GREEN, 3), { p: [0.3, 0.48, 0.316], shadows: false }));
  return root;
}
export function supply_crate() {
  return { root: fromTemplate('supply_crate', buildCrate), update() {} };
}

// ================================================================== drop pod
const POD_R = 0.78;
function buildPod() {
  const root = new THREE.Group();
  const pod = group('pod', root);
  const P = new Parts(1.0);
  // nose (bottom, scorched), body frame, shoulder, top cap
  P.add('soot', lathe([[0, -0.35], [0.22, -0.3], [0.45, -0.05], [0.66, 0.35], [POD_R, 0.7], [POD_R, 0.8]], 20));
  P.add('white', lathe([[POD_R + 0.02, 0.78], [POD_R + 0.04, 0.84], [POD_R + 0.04, 0.9], [POD_R - 0.1, 0.9]], 24));
  P.add('white', lathe([[POD_R - 0.1, 2.25], [POD_R + 0.04, 2.25], [POD_R + 0.04, 2.36], [0.66, 2.62], [0.42, 2.82], [0.28, 2.86], [0.28, 3.0], [0, 3.0]], 24));
  P.add('hazard', lathe([[POD_R + 0.045, 2.27], [POD_R + 0.045, 2.34]], 24), { uv: 0.35 });
  P.add('gunmetal', cyl(0.12, 0.16, 0.3, 10), { p: [0, 3.12, 0] });
  // door frame ribs
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3 + Math.PI / 3;
    P.add('white', rbox(0.12, 1.46, 0.1, 0.03), { p: [Math.sin(a) * (POD_R - 0.02), 1.55, Math.cos(a) * (POD_R - 0.02)], r: [0, a, 0] });
  }
  // retro thrusters (pointing down/out around the waist) + fins on top
  for (let k = 0; k < 4; k++) {
    const a = k * TAU / 4 + Math.PI / 4;
    const m = new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeTranslation(0, 0.62, POD_R - 0.04)).multiply(new THREE.Matrix4().makeRotationX(0.45));
    P.add('gunmetal', lathe([[0.1, -0.16], [0.07, -0.08], [0.06, 0.05], [0.08, 0.1], [0, 0.1]], 12), { matrix: m });
    const mf = new THREE.Matrix4().makeRotationY(a).multiply(new THREE.Matrix4().makeTranslation(0, 2.4, POD_R - 0.1));
    P.add('white', prism([[0, 0], [0.42, -0.1], [0.46, 0.06], [0.1, 0.62], [0, 0.6]], 0.05, 0.012), { matrix: mf.clone().multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2)) });
    P.add('hazard', box(0.05, 0.08, 0.2), { matrix: mf.clone().multiply(new THREE.Matrix4().makeTranslation(0, 0.0, 0.42)), uv: 0.2 });
  }
  // interior: rack with crates + light
  const I = new Parts(0.8);
  I.add('gunmetal', cyl(0.08, 0.08, 1.4, 8), { p: [0, 1.55, 0] });
  I.add('gunmetal', cyl(0.62, 0.62, 0.05, 20), { p: [0, 0.86, 0] });
  I.add('gunmetal', cyl(0.62, 0.62, 0.05, 20), { p: [0, 1.6, 0] });
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3;
    crateParts(I, 0.42, 0.3, 0.34, [Math.sin(a) * 0.36, 0.88, Math.cos(a) * 0.36], 'olive');
    crateParts(I, 0.38, 0.26, 0.3, [Math.sin(a + 0.5) * 0.34, 1.63, Math.cos(a + 0.5) * 0.34], 'tan');
  }
  pod.add(P.build(mat, { name: 'podBody' }));
  pod.add(I.build(mat, { name: 'podInterior' }));
  pod.add(mesh(sharedGeo(torus(POD_R - 0.13, 0.02, 6, 32)), glow('podInner', 0x9fe0ff, 3), { p: [0, 2.2, 0], r: [Math.PI / 2, 0, 0], shadows: false }));
  // doors
  const span = TAU / 3 - 0.13;
  const outer = [], inner = [];
  for (let k = 0; k <= 8; k++) { const y = 0.82 + (k / 8) * 1.42; outer.push([POD_R + 0.01, y]); }
  for (let k = 8; k >= 0; k--) { const y = 0.82 + (k / 8) * 1.42; inner.push([POD_R - 0.05, y]); }
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3;
    const piv = group('door' + k, pod, [Math.sin(a) * POD_R, 0.82, Math.cos(a) * POD_R]);
    piv.rotation.order = 'YXZ'; piv.rotation.y = a;
    const D = new Parts(1.0);
    const toHinge = new THREE.Matrix4().makeTranslation(0, -0.82, -POD_R);
    D.add('white', new THREE.LatheGeometry(outer.map(([r, y]) => new THREE.Vector2(r, y)), 10, -span / 2, span), { matrix: toHinge });
    D.add('gunmetal', new THREE.LatheGeometry(inner.map(([r, y]) => new THREE.Vector2(r, y)), 10, -span / 2, span), { matrix: toHinge });
    D.add('hazard', box(0.9, 0.08, 0.02), { p: [0, 1.25, 0.02], uv: 0.3 });
    D.add('steel', rbox(0.16, 0.06, 0.06, 0.015), { p: [0, 1.3, 0.03] });
    for (const hx of [-0.3, 0.3]) D.add('gunmetal', cyl(0.035, 0.035, 0.14, 8), { p: [hx, 0.02, -0.02], r: [0, 0, Math.PI / 2] });
    piv.add(D.build(mat, { name: 'doorM' }));
    piv.add(mesh(sharedGeo(new THREE.PlaneGeometry(0.5, 0.125)), decalMat('podStencil', stencilTexture('SUPPLY-07', { color: '#2a3a52' })), { p: [0, 0.75, 0.035], shadows: false }));
  }
  // thruster flames
  const flames = group('flames', pod);
  const fg = sharedGeo(cyl(0.09, 0.0, 1.2, 10, true).translate(0, -0.6, 0));
  for (let k = 0; k < 4; k++) {
    const a = k * TAU / 4 + Math.PI / 4;
    const f = mesh(fg, additiveFlame(), { shadows: false });
    f.position.set(Math.sin(a) * (POD_R + 0.03), 0.47, Math.cos(a) * (POD_R + 0.03));
    f.rotation.set(0, a, 0); f.rotateX(0.45);
    flames.add(f);
  }
  const lamp = mesh(sharedGeo(sphere(0.045, 8, 6)), glow('podLamp', GREEN, 4), { p: [0, 3.3, 0], shadows: false, name: 'lamp' });
  pod.add(lamp);
  return root;
}
let FLAME = null;
function additiveFlame() {
  if (FLAME) return FLAME;
  FLAME = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x9fd0ff).multiplyScalar(3), transparent: true, opacity: 0.8, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
  FLAME.userData.shared = true;
  return FLAME;
}
export function drop_pod() {
  const root = fromTemplate('drop_pod', buildPod);
  const N = nodes(root);
  const doors = [0, 1, 2].map((k) => N['door' + k]);
  const dust = new Particles('smoke', 28);
  root.add(dust.points);
  const tilt = (Math.random() - 0.5) * 0.12, spin = Math.random() * TAU;
  N.pod.rotation.set(tilt, spin, tilt * 0.5);
  let t = 0, impacted = false, openK = 0;
  return {
    root,
    update(dt, s = {}) {
      t += dt;
      const tt = s.t ?? t;
      const FALL = 0.22;
      let y = -0.28;
      if (!s.landed) { y = 0.2 + Math.sin(tt * 30) * 0.02; }
      else if (tt < FALL) { const k = 1 - tt / FALL; y = -0.28 + k * k * 45; }
      else if (!impacted) {
        impacted = true;
        for (let k = 0; k < 24; k++) { const a = Math.random() * TAU, sp = 2 + Math.random() * 3; dust.emit(Math.cos(a) * 0.8, 0.2, Math.sin(a) * 0.8, Math.cos(a) * sp, 0.3 + Math.random() * 0.8, Math.sin(a) * sp, 1.6 + Math.random(), 0.9 + Math.random() * 0.6, 0.55, 0.48, 0.4); }
      }
      if (s.landed && tt >= FALL) { const k = clamp((tt - FALL) / 0.25, 0, 1); y = -0.28 - Math.sin(k * Math.PI) * 0.12; }
      N.pod.position.y = y;
      N.flames.visible = !s.landed || tt < FALL + 0.15;
      N.flames.scale.set(1, 0.7 + Math.random() * 0.6, 1);
      const want = s.open && s.landed && tt > 0.7 ? 1 : 0;
      openK = want ? Math.min(1, openK + dt / 0.6) : Math.max(0, openK - dt / 0.6);
      const k = easeOut(openK);
      for (let i = 0; i < 3; i++) doors[i].rotation.x = k * (1.72 + i * 0.05);
      N.lamp.visible = Math.sin(tt * 5) > 0;
      dust.update(dt);
    },
    dispose() { dust.dispose(); },
  };
}

// ================================================================== mine
function buildMine() {
  const root = new THREE.Group();
  const P = new Parts(0.3);
  P.add('olive', lathe([[0, 0], [0.24, 0], [0.27, 0.03], [0.27, 0.07], [0.22, 0.1], [0.12, 0.11], [0.12, 0.13], [0, 0.13]], 20));
  P.add('dark', cyl(0.272, 0.272, 0.025, 20, true), { p: [0, 0.045, 0] });
  P.add('gunmetal', cyl(0.1, 0.11, 0.03, 16), { p: [0, 0.14, 0] });
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3;
    P.add('steel', cyl(0.006, 0.012, 0.07, 5), { p: [Math.sin(a) * 0.06, 0.18, Math.cos(a) * 0.06], r: [Math.cos(a) * 0.3, 0, -Math.sin(a) * 0.3] });
    P.add('gunmetal', rbox(0.06, 0.03, 0.08, 0.01), { p: [Math.sin(a + 0.5) * 0.25, 0.04, Math.cos(a + 0.5) * 0.25], r: [0, a + 0.5, 0] });
  }
  P.add('hazard', cyl(0.205, 0.205, 0.012, 20, true), { p: [0, 0.098, 0], uv: 0.1 });
  root.add(P.build(mat, { name: 'mineM' }));
  return root;
}
export function mine() {
  const root = fromTemplate('mine', buildMine);
  root.rotation.y = Math.random() * TAU;
  const lights = [];
  const g = sharedGeo(sphere(0.014, 6, 5));
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3 + 1.0;
    const m = mesh(g, glow('mineAmber', 0xffb020, 4), { p: [Math.sin(a) * 0.272, 0.06, Math.cos(a) * 0.272], shadows: false });
    root.add(m); lights.push(m);
  }
  const top = mesh(g, glow('mineAmber', 0xffb020, 4), { p: [0, 0.158, 0], s: 1.4, shadows: false });
  root.add(top); lights.push(top);
  const halo = haloSprite('mineHalo', GREEN, 0.7, 0.35); halo.position.y = 0.16; root.add(halo);
  const amber = glow('mineAmber', 0xffb020, 4), green = glow('mineGreen', GREEN, 4);
  let t = 0;
  return {
    root,
    update(dt, s = {}) {
      t += dt;
      const time = s.time ?? t;
      const armed = !!s.armed;
      const on = armed ? (time % 1.2) < 0.12 : Math.sin(time * 18) > 0;
      for (let i = 0; i < lights.length; i++) { lights[i].material = armed ? green : amber; lights[i].visible = on || i < 3 && armed && (time % 1.2) < 0.3; }
      halo.visible = armed && on;
    },
  };
}

// ================================================================== barricade
const BAR_H = 2.3;
const BAR_CACHE = new Map();
function barricadePanelGeo(pw) {
  const key = pw.toFixed(2);
  if (BAR_CACHE.has(key)) return BAR_CACHE.get(key);
  const P = new Parts(1.0);
  P.add('olive', plate(pw - 0.04, BAR_H - 0.25, 0.12, 0.14), { p: [0, 0.25 + (BAR_H - 0.25) / 2, 0.02], r: [-0.06, 0, 0] });
  P.add('tan', plate(pw - 0.24, 0.9, 0.05, 0.1), { p: [0, 1.05, 0.11], r: [-0.06, 0, 0] });
  P.add('dark', box(pw * 0.4, 0.06, 0.1), { p: [0, 1.75, 0.04] }); // view slit
  P.add('hazard', box(pw - 0.2, 0.14, 0.13), { p: [0, BAR_H - 0.12, -0.02], r: [-0.06, 0, 0], uv: 0.45 });
  for (const sx of [-1, 1]) {
    P.add('gunmetal', rbox(0.1, BAR_H, 0.16, 0.025), { p: [sx * (pw / 2 - 0.05), BAR_H / 2, 0.0], r: [-0.06, 0, 0] });
    // rear brace strut + foot
    P.add('gunmetal', rbox(0.07, 1.6, 0.07, 0.015), { p: [sx * (pw / 2 - 0.2), 0.75, -0.48], r: [-0.62, 0, 0] });
    P.add('steel', cyl(0.025, 0.025, 0.5, 8), { p: [sx * (pw / 2 - 0.2), 0.45, -0.32], r: [-0.62, 0, 0] });
    P.add('gunmetal', rbox(0.2, 0.06, 0.26, 0.02), { p: [sx * (pw / 2 - 0.2), 0.03, -0.9] });
    P.add('steel', cyl(0.02, 0.003, 0.3, 5), { p: [sx * (pw / 2 - 0.2), -0.1, -0.98] });
  }
  // ground spikes along the bottom edge + rivets
  const nS = Math.max(2, Math.round(pw / 0.3));
  for (let k = 0; k < nS; k++) {
    const x = (k - (nS - 1) / 2) * (pw - 0.2) / (nS - 1);
    P.add('steel', cyl(0.004, 0.035, 0.32, 5), { p: [x, 0.06, 0.12], r: [-1.1, 0, 0] });
    P.add('steel', cyl(0.025, 0.025, 0.03, 6), { p: [x, BAR_H - 0.32, 0.1], r: [Math.PI / 2 - 0.06, 0, 0] });
  }
  P.add('dark', rbox(pw - 0.1, 0.2, 0.3, 0.03), { p: [0, 0.1, -0.02] });
  const geos = P.merge();
  BAR_CACHE.set(key, geos);
  return geos;
}
export function barricade({ width = 9 } = {}) {
  const W = Math.max(1.2, width);
  const root = new THREE.Group(); root.name = 'barricade';
  const n = Math.max(1, Math.round(W / 1.25));
  const pw = W / n;
  const geos = barricadePanelGeo(pw);
  const R = rng(Math.round(W * 31));
  const panels = [];
  const scorch = decalMat('scorch1', scorchTexture(1), { opacity: 0.95 });
  const plane = sharedGeo(new THREE.PlaneGeometry(1, 1));
  for (let i = 0; i < n; i++) {
    const g = group('panel' + i, root, [-W / 2 + pw * (i + 0.5), 0, 0]);
    const inner = group('inner', g);
    for (const slot in geos) inner.add(mesh(geos[slot], mat(slot)));
    const light = mesh(sharedGeo(box(0.14, 0.03, 0.02)), glow('barGreen', GREEN, 3.5), { p: [pw / 2 - 0.25, BAR_H - 0.3, 0.12], shadows: false });
    inner.add(light);
    const dec = mesh(plane, scorch, { p: [(R() - 0.5) * (pw - 0.5), 0.6 + R() * 1.2, 0.17], r: [-0.06, 0, R() * TAU], s: [0.7 + R() * 0.5, 0.7 + R() * 0.5, 1], shadows: false });
    dec.visible = false; inner.add(dec);
    panels.push({ g, inner, light, dec, at: 0.3 + R() * 0.55, delay: i * 0.06 + R() * 0.04, tilt: (R() - 0.5) * 0.25, fall: R() < 0.5 ? -1 : 1, impacted: false });
  }
  const dust = new Particles('smoke', 36), sparks = new Particles('spark', 30);
  root.add(dust.points, sparks.points);
  let t = 0, dead = false, deadT = 0;
  return {
    root,
    update(dt, s = {}) {
      t += dt;
      const d = clamp(s.deployT ?? 1, 0, 1);
      const hp = clamp(s.hp01 ?? 1, 0, 1);
      for (const p of panels) {
        if (dead) {
          const k = easeIn(clamp((deadT - p.delay) / 0.45, 0, 1));
          p.g.rotation.x = p.fall * k * 1.45; p.g.position.y = -0.1 * k;
          p.light.visible = false;
          continue;
        }
        // slam: drop from above with stagger, squash on impact, settle
        const kd = clamp((d - p.delay * 2) / Math.max(0.2, 1 - p.delay * 2), 0, 1);
        const fallK = clamp(kd / 0.6, 0, 1);
        const y = (1 - fallK * fallK) * 3.2;
        const sq = kd > 0.6 ? Math.sin(clamp((kd - 0.6) / 0.4, 0, 1) * Math.PI) : 0;
        p.g.position.y = y;
        p.inner.scale.set(1 + sq * 0.04, 1 - sq * 0.08, 1);
        if (fallK >= 1 && !p.impacted) {
          p.impacted = true;
          const x = p.g.position.x;
          for (let k = 0; k < 6; k++) dust.emit(x + (Math.random() - 0.5) * pw, 0.1, (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 2, 0.4 + Math.random() * 0.6, (Math.random() - 0.5) * 2.5, 1.2 + Math.random(), 0.6 + Math.random() * 0.4, 0.5, 0.45, 0.38);
          sparks.burst(x, 0.05, 0.1, 4, 2.5);
        }
        if (d <= 0.01) p.impacted = false;
        // damage: dents (tilt), scorch
        const dk = smooth((p.at - hp) / 0.3);
        p.inner.rotation.set(-0.12 * dk, 0, p.tilt * dk);
        p.dec.visible = hp < p.at;
        p.light.visible = hp > 0.3 || Math.sin(t * 9) > 0;
      }
      if (dead) deadT += dt;
      if (!dead && hp < 0.4 && Math.random() < dt * 3) { const p = panels[(Math.random() * n) | 0]; sparks.burst(p.g.position.x, 1 + Math.random(), 0.15, 5, 3); }
      dust.update(dt); sparks.update(dt);
    },
    destroy() {
      if (dead) return; dead = true; deadT = 0;
      for (const p of panels) sparks.burst(p.g.position.x, 1.2, 0.1, 6, 4);
    },
    dispose() { dust.dispose(); sparks.dispose(); },
  };
}

// ================================================================== shield dome
const DOME_VERT = /* glsl */`
varying vec3 vN; varying vec3 vV; varying vec3 vL; varying vec2 vUv;
void main() {
  vUv = uv; vL = normalize(position);
  vec4 wp = modelMatrix * vec4(position, 1.0);
  vN = normalize(mat3(modelMatrix) * normal);
  vV = normalize(cameraPosition - wp.xyz);
  gl_Position = projectionMatrix * viewMatrix * wp;
}`;
const DOME_FRAG = /* glsl */`
uniform float uTime, uHp, uRadius, uRise, uFlick;
uniform vec3 uColor, uColor2;
uniform vec4 uHits[4];
varying vec3 vN; varying vec3 vV; varying vec3 vL; varying vec2 vUv;
${GLSL_HEX}
void main() {
  float h = vL.y;
  if (h > uRise) discard;
  float fres = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
  vec2 p = vec2(atan(vL.x, vL.z) * uRadius, asin(clamp(vL.y, 0.0, 1.0)) * uRadius);
  vec3 hc = hexCell(p * 1.6);
  float edge = 1.0 - smoothstep(0.0, 0.05, hc.x);
  float cellN = hash12(hc.yz);
  float pulse = 0.5 + 0.5 * sin(uTime * 2.0 + cellN * 6.28 - h * 6.0);
  float band = smoothstep(0.9, 1.0, fract(h * 1.5 - uTime * 0.35));
  float base = exp(-h * 18.0);
  float hit = 0.0;
  for (int i = 0; i < 4; i++) {
    vec4 q = uHits[i];
    if (q.w <= 0.0) continue;
    float d = acos(clamp(dot(vL, normalize(q.xyz)), -1.0, 1.0)) * uRadius;
    hit += (exp(-pow((d - q.w * 7.0) * 1.8, 2.0)) * max(0.0, 1.0 - q.w * 1.2) + exp(-d * 0.9) * max(0.0, 1.0 - q.w * 4.0) * 1.5);
  }
  float dmg = 1.0 - uHp;
  float fl = 1.0 - uFlick * step(0.5, hash12(vec2(floor(uTime * 22.0), floor(h * 8.0))));
  float I = 0.04 + fres * 0.75 + edge * (0.12 + 0.25 * fres) * (0.6 + 0.4 * pulse) + band * 0.18 + base * 0.45 + hit * (0.4 + edge * 1.4);
  vec3 col = mix(uColor, uColor2, smoothstep(0.35, 0.85, dmg)) * I * fl;
  gl_FragColor = vec4(col, 1.0);
}`;
let DOME_GEO = null;
function buildDomeEmitter() {
  const root = new THREE.Group();
  const P = new Parts(0.4);
  P.add('olive', lathe([[0, 0], [0.42, 0], [0.42, 0.08], [0.3, 0.16], [0.18, 0.2], [0, 0.2]], 18));
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3;
    P.add('gunmetal', rbox(0.1, 0.08, 0.36, 0.02), { p: [Math.sin(a) * 0.48, 0.04, Math.cos(a) * 0.48], r: [0, a, 0] });
    P.add('steel', cyl(0.025, 0.025, 0.6, 8), { p: [Math.sin(a) * 0.14, 0.48, Math.cos(a) * 0.14], r: [Math.cos(a) * 0.12, 0, -Math.sin(a) * 0.12] });
  }
  P.add('hazard', cyl(0.421, 0.421, 0.04, 18, true), { p: [0, 0.04, 0], uv: 0.15 });
  P.add('gunmetal', cyl(0.12, 0.16, 0.12, 12), { p: [0, 0.78, 0] });
  root.add(P.build(mat, { name: 'domeEmitter' }));
  root.add(mesh(sharedGeo(sphere(0.12, 16, 12)), glow('domeCore', 0x7fc8ff, 3), { p: [0, 0.95, 0], shadows: false, name: 'core' }));
  const rg = sharedGeo(torus(0.22, 0.012, 6, 28));
  root.add(mesh(rg, glow('domeRing', 0x5fb0ff, 2.6), { p: [0, 0.95, 0], shadows: false, name: 'r0' }));
  root.add(mesh(rg, glow('domeRing', 0x5fb0ff, 2.6), { p: [0, 0.95, 0], s: 0.75, shadows: false, name: 'r1' }));
  root.add(mesh(sharedGeo(sphere(0.02, 6, 5)), glow('turretGreen', GREEN, 4), { p: [0.3, 0.14, 0.2], shadows: false, name: 'led' }));
  return root;
}
export function shield_dome({ radius = 7 } = {}) {
  const Rr = Math.max(1, radius);
  const root = new THREE.Group(); root.name = 'shield_dome';
  if (!DOME_GEO) DOME_GEO = sharedGeo(new THREE.SphereGeometry(1, 48, 20, 0, TAU, 0, Math.PI / 2));
  const hits = []; for (let i = 0; i < 4; i++) hits.push(new THREE.Vector4(0, 1, 0, 0));
  const m = new THREE.ShaderMaterial({
    vertexShader: DOME_VERT, fragmentShader: DOME_FRAG,
    uniforms: { uTime: { value: 0 }, uHp: { value: 1 }, uRadius: { value: Rr }, uRise: { value: 1 }, uFlick: { value: 0 }, uColor: { value: new THREE.Color(0x4aa8ff).multiplyScalar(1.1) }, uColor2: { value: new THREE.Color(0xff6a2a).multiplyScalar(1.1) }, uHits: { value: hits } },
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
  });
  const dome = mesh(DOME_GEO, m, { s: Rr, shadows: false });
  dome.renderOrder = 4;
  root.add(dome);
  const ring = mesh(sharedGeo(torus(1, 0.008, 6, 64)), glow('domeBase', 0x5fb0ff, 1.5), { r: [Math.PI / 2, 0, 0], p: [0, 0.03, 0], s: [Rr, Rr, Rr * 2], shadows: false });
  root.add(ring);
  const em = fromTemplate('domeEmitter', buildDomeEmitter);
  root.add(em);
  const EN = nodes(em);
  let t = 0, wasHit = false, hi = 0, burstK = 0;
  return {
    root,
    update(dt, s = {}) {
      t += dt;
      const tt = s.t ?? t;
      const hp = clamp(s.hp01 ?? 1, 0, 1);
      const U = m.uniforms;
      U.uTime.value = tt; U.uHp.value = hp;
      const grow = easeOut(tt / 0.45);
      dome.scale.setScalar(Rr * Math.max(0.02, grow));
      U.uRise.value = clamp(tt / 0.6, 0.02, 1);
      if (s.hit && !wasHit) {
        const a = Math.random() * TAU, e = 0.15 + Math.random() * 0.9;
        hits[hi].set(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e), 0.001); hi = (hi + 1) % 4;
        burstK = 1;
      }
      wasHit = !!s.hit;
      for (const q of hits) if (q.w > 0) { q.w += dt; if (q.w > 1.2) q.w = 0; }
      burstK = Math.max(0, burstK - dt * 4);
      U.uFlick.value = hp < 0.3 ? 0.6 : burstK * 0.3;
      EN.r0.rotation.set(tt * 1.7, tt * 0.6, 0);
      EN.r1.rotation.set(0, tt * 1.2, tt * 2.1);
      EN.core.scale.setScalar(1 + Math.sin(tt * 6) * 0.1 + burstK * 0.4);
      EN.led.visible = Math.sin(tt * 4) > 0;
    },
    dispose() { m.dispose(); },
  };
}

// ================================================================== repair drone
function buildDrone() {
  const root = new THREE.Group();
  const body = group('body', root);
  const P = new Parts(0.4);
  P.add('olive', lathe([[0, -0.14], [0.16, -0.13], [0.24, -0.06], [0.26, 0.02], [0.2, 0.1], [0.1, 0.14], [0, 0.15]], 20), { s: [1, 1, 1.25] });
  P.add('dark', rbox(0.3, 0.05, 0.36, 0.02), { p: [0, -0.13, 0] });
  P.add('tan', plate(0.24, 0.16, 0.03, 0.05), { p: [0, 0.12, 0.02], r: [-Math.PI / 2 + 0.2, 0, 0] });
  P.add('gunmetal', rbox(0.12, 0.08, 0.08, 0.02), { p: [0, 0.0, 0.3] });
  P.add('steel', cyl(0.004, 0.006, 0.25, 4), { p: [-0.08, 0.26, -0.15] });
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2;
    const x = Math.sin(a) * 0.42, z = Math.cos(a) * 0.42;
    P.add('gunmetal', rbox(0.06, 0.05, 0.36, 0.015), { p: [x * 0.55, 0.02, z * 0.55], r: [0, a, 0] });
    P.add('olive', lathe([[0.17, -0.05], [0.19, -0.04], [0.19, 0.04], [0.17, 0.05]], 20), { p: [x, 0.03, z] });
    P.add('dark', cyl(0.04, 0.04, 0.08, 10), { p: [x, 0.03, z] });
    P.add('gunmetal', box(0.34, 0.012, 0.02), { p: [x, -0.02, z] });
  }
  body.add(P.build(mat, { name: 'droneBody' }));
  const rg = sharedGeo(new THREE.CircleGeometry(0.165, 20).rotateX(-Math.PI / 2));
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2;
    const r = new THREE.Mesh(rg, rotorMat()); r.name = 'rotor' + k;
    r.position.set(Math.sin(a) * 0.42, 0.04, Math.cos(a) * 0.42); body.add(r);
  }
  body.add(mesh(sharedGeo(cyl(0.03, 0.03, 0.02, 12)), glow('droneEye', 0x6fd0ff, 3.5), { p: [0, 0.0, 0.345], r: [Math.PI / 2, 0, 0], shadows: false }));
  for (const [x, c] of [[-0.25, 'navG'], [0.25, 'navB']]) body.add(mesh(sharedGeo(sphere(0.018, 6, 5)), glow(c, c === 'navG' ? GREEN : BLUE, 4), { p: [x, 0.0, 0.18], shadows: false, name: c }));
  // welding arm
  const sh = group('armShoulder', body, [0, -0.15, 0.1]);
  const A = new Parts(0.3);
  A.add('gunmetal', sphere(0.045, 10, 8));
  A.add('steel', rbox(0.04, 0.26, 0.05, 0.012), { p: [0, -0.13, 0] });
  A.add('dark', cyl(0.012, 0.012, 0.22, 6), { p: [0.035, -0.12, 0] });
  sh.add(A.build(mat, { name: 'arm1' }));
  const el = group('armElbow', sh, [0, -0.26, 0]);
  const B = new Parts(0.3);
  B.add('gunmetal', sphere(0.035, 10, 8));
  B.add('steel', rbox(0.035, 0.22, 0.04, 0.01), { p: [0, -0.11, 0] });
  B.add('copper', cyl(0.018, 0.008, 0.08, 8), { p: [0, -0.26, 0] });
  B.add('dark', cyl(0.028, 0.028, 0.05, 8), { p: [0, -0.2, 0] });
  el.add(B.build(mat, { name: 'arm2' }));
  const tip = group('tip', el, [0, -0.31, 0]);
  tip.add(mesh(sharedGeo(sphere(0.02, 8, 6)), glow('weldTip', 0xfff0c0, 6), { shadows: false, name: 'tipGlow' }));
  return root;
}
let ROTOR = null;
function rotorMat() {
  if (ROTOR) return ROTOR;
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const g = c.getContext('2d');
  g.translate(32, 32);
  for (let k = 0; k < 3; k++) { g.rotate(TAU / 3); const gr = g.createLinearGradient(0, 0, 30, 0); gr.addColorStop(0, 'rgba(40,40,40,0.9)'); gr.addColorStop(1, 'rgba(40,40,40,0.2)'); g.fillStyle = gr; g.beginPath(); g.moveTo(0, 0); g.arc(0, 0, 31, -0.5, 0.25); g.fill(); }
  const tx = new THREE.CanvasTexture(c); tx.userData.shared = true;
  ROTOR = new THREE.MeshBasicMaterial({ map: tx, transparent: true, depthWrite: false, side: THREE.DoubleSide, color: 0x9a9a9a });
  ROTOR.userData.shared = true;
  return ROTOR;
}
export function repair_drone() {
  const root = fromTemplate('repair_drone', buildDrone);
  const N = nodes(root);
  const rotors = [0, 1, 2, 3].map((k) => N['rotor' + k]);
  const sparks = new Particles('spark', 40);
  root.add(sparks.points);
  const halo = haloSprite('weldHalo', 0xffd080, 0.9, 0.3);
  N.tip.add(halo);
  const _p = new THREE.Vector3();
  let t = 0;
  return {
    root,
    update(dt, s = {}) {
      t += dt;
      const time = s.time ?? t;
      N.body.position.y = Math.sin(time * 2.3) * 0.05;
      N.body.rotation.z = Math.sin(time * 1.7) * 0.05;
      N.body.rotation.x = Math.sin(time * 1.3) * 0.04;
      for (let k = 0; k < 4; k++) rotors[k].rotation.y += dt * (40 + k * 3) * (k % 2 ? 1 : -1);
      const w = !!s.welding;
      // arm reaches down/forward, small weld sweeps
      N.armShoulder.rotation.x = lerp(-0.2, 0.55 + Math.sin(time * 3.1) * 0.12, w ? 1 : 0.2);
      N.armShoulder.rotation.z = Math.sin(time * 2.2) * 0.2;
      N.armElbow.rotation.x = w ? 0.7 + Math.sin(time * 4.3) * 0.15 : 1.2;
      const on = w && Math.random() > 0.25;
      N.tipGlow.visible = on; halo.visible = on;
      halo.scale.setScalar(0.15 + Math.random() * 0.22);
      if (on && Math.random() < dt * 30) {
        N.tip.updateWorldMatrix(true, false); root.updateWorldMatrix(true, false);
        N.tip.getWorldPosition(_p); root.worldToLocal(_p);
        sparks.burst(_p.x, _p.y, _p.z, 3, 2.2, { life: 0.4, size: 0.035 });
      }
      N.navG.visible = Math.sin(time * 6) > 0; N.navB.visible = !N.navG.visible;
      sparks.update(dt);
    },
    dispose() { sparks.dispose(); },
  };
}
