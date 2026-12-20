// Expansion infantry B: torch (flamethrower), saboteur (charge planter), blinker (phase-coil teleporter).
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { G, Parts, bone, hb, clamp, lerp, smooth, damp, easeOut, noise1, bump, TAU } from '../heavyKit.js';
import { Biped, Parts1, skeleton, holdGun, flashBone } from './infantry_base.js';
import { limbParts, buildAll } from './infantry_limbs.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3();
const HALF = Math.PI / 2;

/** Show/hide every mesh directly under a bone (keeps draw counts honest while hidden). */
function showMeshes(b, on) { for (const m of b.children) if (m.isMesh) m.visible = on; }

// =====================================================================================================================
// TORCH — 1.9 m hunched flamethrower: towering twin fuel tanks (weak spot) with a glowing gauge, hose to a flame lance.
// =====================================================================================================================
const TC = {
  hipY: 0.9, hipDY: -0.05, hipW: 0.16, L1: 0.44, L2: 0.43, ank: 0.1, torsoY: 0.1,
  neck: [0, 0.46, 0.14], eye: [0, 0.1, 0.17], sh: [0.29, 0.42, 0.04], UA: 0.33, FA: 0.34,
  gun: [-0.1, 0.1, 0.3], gripR: [0, -0.08, -0.08], gripL: [0, -0.05, 0.3],
  stride: 0.95, strideK: 0.26, maxStride: 1.8, duty: 0.62, lift: 0.16, lean: 0.38, runLean: 0.08, bob: 0.05, armSwing: 0.3,
  headCounter: 0.85,
};
const TCC = { a: 0xc29a34, b: 0x2c2926, m: 0x7a7670, d: 0x34312d, k: 0x1c1a18, tank: 0xa4553a };

let FLAME = null;
function flameAssets() {
  if (FLAME) return FLAME;
  const outer = new THREE.CylinderGeometry(0.5, 0.05, 1, 14, 6, true); outer.translate(0, 0.5, 0);
  const inner = new THREE.CylinderGeometry(0.2, 0.035, 0.62, 10, 4, true); inner.translate(0, 0.31, 0);
  const geo = mergeGeometries([outer, inner]); geo.rotateX(HALF);
  outer.dispose(); inner.dispose();
  geo.userData.shared = true;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 } },
    vertexShader: `varying vec2 vUv; varying float vF;
      void main(){ vUv = uv; vec4 mv = modelViewMatrix * vec4(position, 1.0); vec3 n = normalize(normalMatrix * normal);
        vF = abs(dot(n, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv; varying float vF;
      void main(){ float t = vUv.y; float a = vUv.x * 6.2831;
        float n = 0.5 + 0.5 * sin(a * 3.0 + uTime * 23.0 - t * 14.0); float n2 = 0.5 + 0.5 * sin(a * 5.0 - uTime * 31.0 + t * 19.0);
        float fade = smoothstep(1.0, 0.45, t) * smoothstep(0.0, 0.05, t);
        vec3 c = mix(vec3(1.0, 0.78, 0.4) * 1.9, vec3(1.0, 0.3, 0.04) * 1.35, smoothstep(0.03, 0.35, t));
        c = mix(c, vec3(0.45, 0.07, 0.01), smoothstep(0.55, 1.0, t));
        float k = 0.75 * fade * (0.3 + 0.7 * n * n2) * pow(vF, 1.2);
        gl_FragColor = vec4(c * k, 1.0); }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, toneMapped: false,
  });
  mat.userData.shared = true;
  FLAME = { geo, mat };
  return FLAME;
}

function buildTorch() {
  const S = skeleton(TC), C = TCC;
  {
    const P = new Parts1(1.4);
    P.add('metal', G.box(0.4, 0.16, 0.27, 0.04), { c: C.d });
    P.add('paint', G.plate(0.3, 0.16, 0.05, 0.05), { p: [0, -0.04, 0.15], r: [-0.1, 0, 0], c: C.a });
    P.add('paint', G.box(0.42, 0.05, 0.29, 0.01), { p: [0, 0.07, 0], c: C.b });
    P.pair('metal', () => G.box(0.08, 0.12, 0.12, 0.02), { p: [0.23, -0.05, -0.04], c: C.b });
    P.add('metal', G.cyl(0.12, 0.14, 0.12, 12), { p: [0, 0.12, 0], c: C.k });
    P.build(S.pelvis);
  }
  {
    const P = new Parts1(1.3);
    for (let i = 0; i < 3; i++) P.add('metal', G.box(0.34 - i * 0.02, 0.07, 0.24, 0.025), { p: [0, 0.03 + i * 0.065, 0], c: i % 2 ? C.m : C.d });
    // heavy hunched chest (side profile, slopes forward)
    const prof = [[-0.18, 0.18], [0.14, 0.18], [0.22, 0.28], [0.24, 0.44], [0.2, 0.54], [0.0, 0.58], [-0.18, 0.52], [-0.22, 0.34]];
    P.add('paint', G.extrude(prof, 0.54, 0.04, 2), { r: [0, -HALF, 0], c: C.a });
    P.add('paint', G.plate(0.4, 0.2, 0.05, 0.06), { p: [0, 0.36, 0.25], r: [-0.25, 0, 0], c: C.b });
    for (let i = 0; i < 4; i++) P.add('metal', G.box(0.32, 0.012, 0.02, 0.004), { p: [0, 0.3 + i * 0.035, 0.28 - i * 0.008], r: [-0.25, 0, 0], c: C.a });
    P.pair('paint', () => G.sphere(0.15, 14, 8, 0, TAU, 0, HALF), { p: [0.32, 0.48, 0.03], r: [0, 0, -0.4], s: [1, 0.8, 1.1], c: C.a });
    P.pair('metal', () => G.box(0.06, 0.06, 0.32, 0.015), { p: [0.34, 0.52, 0.02], r: [0, 0, -0.4], c: C.b });
    // heat-shield collar + tank harness
    P.add('metal', G.box(0.5, 0.06, 0.08, 0.02), { p: [0, 0.5, -0.2], c: C.k });
    P.add('metal', G.box(0.5, 0.06, 0.08, 0.02), { p: [0, 0.2, -0.2], c: C.k });
    P.pair('metal', () => G.box(0.05, 0.4, 0.04, 0.012), { p: [0.2, 0.36, 0.22], r: [-0.25, 0, 0], c: C.k });
    P.build(S.torso);
  }
  // gas-mask head: goggles + respirator snout
  {
    const P = new Parts1(1.6);
    P.add('metal', G.cyl(0.06, 0.07, 0.1, 10), { p: [0, 0.02, -0.02], c: C.k });
    P.add('paint', G.box(0.24, 0.2, 0.24, 0.07), { p: [0, 0.12, 0.02], c: C.a });
    P.add('paint', G.sphere(0.13, 14, 8, 0, TAU, 0, HALF), { p: [0, 0.18, 0.0], s: [1, 0.7, 1.05], c: C.b });
    P.add('metal', G.box(0.22, 0.07, 0.06, 0.02), { p: [0, 0.13, 0.13], c: C.k });
    P.pair('metal', () => G.cyl(0.05, 0.05, 0.05, 14), { p: [0.06, 0.13, 0.15], r: [HALF, 0, 0], c: C.m });
    P.add('metal', G.cyl(0.05, 0.065, 0.1, 12), { p: [0, 0.04, 0.17], r: [HALF + 0.4, 0, 0], c: C.d });
    for (let i = 0; i < 3; i++) P.add('metal', G.torus(0.058, 0.008, 6, 14), { p: [0, 0.05 - i * 0.008, 0.15 + i * 0.03], r: [0.4, 0, 0], c: C.k });
    P.pair('metal', () => G.cyl(0.04, 0.04, 0.08, 12), { p: [0.1, 0.03, 0.12], r: [0.2, 0, HALF - 0.3], c: C.b });
    P.pair('paint', () => G.cyl(0.042, 0.042, 0.015, 12), { p: [0.14, 0.04, 0.13], r: [0.2, 0, HALF - 0.3], c: C.a });
    P.pair('g_orange', () => G.cyl(0.038, 0.038, 0.01, 14), { p: [0.06, 0.13, 0.176], r: [HALF, 0, 0] });
    P.build(S.head);
  }
  const L = limbParts(TC, C, { arm: 0.13, gaunt: 0.15, leg: 0.18, shin: 0.16, knee: 0.15, boot: [0.17, 0.1, 0.28], hand: 'fist' });
  for (const n of ['L', 'R']) L['fa' + n].add('paint', G.cyl(0.085, 0.085, 0.1, 12), { p: [0, -0.24, 0], c: C.b });
  buildAll(S, L);
  // twin fuel tanks (weak spot), gauge, valves, hose stub
  const tank = bone('tank', S.torso, [0, 0.36, -0.34]);
  {
    const P = new Parts1(1.4);
    for (const s of [1, -1]) {
      P.add('paint', G.cyl(0.135, 0.135, 0.68, 18), { p: [s * 0.145, 0, 0], c: C.tank });
      P.add('paint', G.sphere(0.135, 18, 8, 0, TAU, 0, HALF), { p: [s * 0.145, 0.34, 0], c: C.tank });
      P.add('paint', G.sphere(0.135, 18, 8, 0, TAU, HALF, HALF), { p: [s * 0.145, -0.34, 0], c: C.tank });
      for (const y of [-0.2, 0.02, 0.22]) P.add('paint', G.cyl(0.14, 0.14, 0.045, 18), { p: [s * 0.145, y, 0], c: y === 0.02 ? C.a : C.b });
      P.add('metal', G.cyl(0.03, 0.03, 0.1, 8), { p: [s * 0.145, 0.5, 0], c: C.m });
      P.add('metal', G.cyl(0.05, 0.05, 0.02, 10), { p: [s * 0.145, 0.55, 0], c: C.k });
      P.add('metal', G.box(0.1, 0.02, 0.02, 0.005), { p: [s * 0.145, 0.57, 0], r: [0, s * 0.6, 0], c: C.a });
    }
    P.add('metal', G.box(0.06, 0.62, 0.1, 0.02), { p: [0, 0, 0.04], c: C.k });
    // gauge between the tanks
    P.add('metal', G.cyl(0.075, 0.075, 0.05, 16), { p: [0, 0.12, -0.1], r: [HALF, 0, 0], c: C.d });
    P.add('metal', G.torus(0.072, 0.012, 6, 18), { p: [0, 0.12, -0.13], c: C.m });
    P.add('metal', G.box(0.008, 0.06, 0.006, 0.002), { p: [0.015, 0.14, -0.14], r: [0, 0, -0.6], c: C.k });
    P.add('g_amber', G.cyl(0.062, 0.062, 0.01, 16), { p: [0, 0.12, -0.128], r: [HALF, 0, 0] });
    P.add('g_amber', G.box(0.03, 0.2, 0.01, 0.003), { p: [0, -0.12, -0.11] });
    // manifold + hose toward the right hip
    P.add('metal', G.box(0.36, 0.06, 0.08, 0.02), { p: [0, -0.42, 0.02], c: C.d });
    P.add('dark', G.hose([[-0.1, -0.44, 0.05], [-0.26, -0.5, 0.18], [-0.3, -0.56, 0.42], [-0.18, -0.58, 0.62]], 0.03, 10), { c: C.k });
    P.build(tank);
  }
  // flame lance
  {
    const P = new Parts1(1.8, 'metal');
    P.add('metal', G.box(0.07, 0.1, 0.26, 0.02), { p: [0, 0, -0.05], c: C.d });
    P.add('metal', G.box(0.045, 0.12, 0.05, 0.012), { p: [0, -0.09, -0.08], r: [-0.25, 0, 0], c: C.k });
    P.add('paint', G.cyl(0.055, 0.055, 0.2, 14), { p: [0, 0.02, -0.2], r: [HALF, 0, 0], c: C.tank });
    P.add('metal', G.cyl(0.03, 0.035, 0.62, 12), { p: [0, 0.02, 0.38], r: [HALF, 0, 0], c: C.m });
    for (let i = 0; i < 5; i++) P.add('metal', G.cyl(0.05, 0.05, 0.015, 12), { p: [0, 0.02, 0.18 + i * 0.07], r: [HALF, 0, 0], c: C.k });
    P.add('metal', G.box(0.05, 0.06, 0.1, 0.012), { p: [0, -0.05, 0.3], c: C.k });
    P.add('metal', G.cyl(0.075, 0.04, 0.12, 14, true), { p: [0, 0.02, 0.74], r: [HALF, 0, 0], c: C.k });
    P.add('metal', G.cyl(0.012, 0.012, 0.6, 6), { p: [0, -0.04, 0.4], r: [HALF, 0, 0], c: C.a });
    P.add('dark', G.hose([[0, -0.02, -0.3], [0, -0.1, -0.42], [-0.04, -0.2, -0.46]], 0.028, 6), { c: C.k });
    P.add('g_hot', G.sphere(0.018, 8, 6), { p: [0, -0.04, 0.72] });
    P.build(S.gun);
  }
  bone('mz', S.gun, [0, 0.02, 0.8]);
  return S.root;
}

class TorchRig extends Biped {
  constructor() {
    super('torch', buildTorch, TC);
    const B = this.B;
    this.hitboxes = [
      hb(B.head, 0, 0.12, 0.03, 0.16, 'head'),
      hb(B.torso, 0, 0.36, 0.04, 0.32, 'body'),
      hb(B.torso, 0, 0.1, 0, 0.21, 'body'),
      hb(B.pelvis, 0, -0.03, 0, 0.21, 'body'),
      hb(B.tank, 0, 0.18, -0.02, 0.25, 'rear'), hb(B.tank, 0, -0.18, -0.02, 0.25, 'rear'), hb(B.tank, 0.1, 0.4, 0, 0.16, 'rear'), hb(B.tank, -0.1, 0.4, 0, 0.16, 'rear'),
      hb(B.torso, 0.3, 0.45, 0.03, 0.14, 'body'), hb(B.torso, -0.3, 0.45, 0.03, 0.14, 'body'), hb(B.head, 0, 0.2, 0, 0.12, 'head'),
    ];
    this.addLimbHB({ leg: 0.12, shin: 0.11, foot: 0.12, arm: 0.1, fore: 0.1 });
    this.addLineHB(B.gun, -0.25, 0.75, 0.08);
    this.muzzles = [B.mz];
    this.eyes = B.eye;
    const F = flameAssets();
    this.flame = new THREE.Mesh(F.geo, F.mat);
    this.flame.name = 'flameJet'; this.flame.visible = false; this.flame.castShadow = false; this.flame.receiveShadow = false; this.flame.frustumCulled = false; this.flame.renderOrder = 4;
    B.mz.add(this.flame);
    this.fire = this.fx('fire', 24);
    this.flameW = 0; this.aimW = 0; this.puffT = 0;
  }
  onAttack() { this.flameW = Math.max(this.flameW, 0.3); }
  pose(dt, a, P, w) {
    const on = a.state === 'attack';
    this.flameW = damp(this.flameW, on ? 1 : 0, on ? 10 : 14, dt);
    this.aimW = damp(this.aimW, on || a.state === 'windup' ? 1 : 0, 8, dt);
    const aw = this.aimW, fw = this.flameW, t = this.time;
    const shake = fw * (noise1(t * 30) * 0.03);
    P.gp = lerp(0.5, 0.05, aw) + shake + this.jit * 0.3; P.gy = lerp(-0.04, 0.06, aw); P.gz = -fw * 0.03;
    P.gyaw += shake * 0.6;
    P.lean += aw * -0.06 - fw * 0.04; P.crouch += aw * 0.04;
    P.fz[0] += aw * 0.14; P.fz[1] -= aw * 0.1;
    holdGun(this, P, _v.set(-0.5, -0.8, -0.4), _w.set(0.7, -0.6, -0.1));
  }
  post(dt, a) {
    const fw = this.flameW, t = this.time, f = this.flame;
    f.visible = fw > 0.04;
    if (f.visible) {
      const len = 6.2 * fw * (0.9 + 0.1 * Math.sin(t * 37) + 0.06 * noise1(t * 21));
      const wd = (0.8 + 0.25 * fw) * (1 + 0.08 * Math.sin(t * 43));
      f.scale.set(wd, wd, Math.max(0.05, len));
      f.rotation.z = t * 9;
      FLAME.mat.uniforms.uTime.value = t;
      this.puffT -= dt;
      if (this.puffT <= 0 && fw > 0.5) {
        this.puffT = 0.06;
        const p = this.localPos(this.B.mz, undefined, 0, 0, len * 0.75);
        this.fire.emit(p.x, p.y, p.z, 2, { spread: 0.8, up: 1.2, life: 0.45, color: [1, 0.45, 0.12], jitter: 0.6 });
      }
    }
    const stun = this.stunW;
    this.inst.setGlow(1 + this.windW * 2 + fw * 1.2, 'g_hot');
    this.inst.setGlow((0.8 + 0.3 * Math.sin(t * 2.3) + fw * 0.6) * (stun > 0.1 && Math.random() < 0.4 ? 0.2 : 1), 'g_amber');
  }
  dieExtra() {
    this.flame.visible = false;
    this.boom = this.fx('firebig', 14);
    this.embers = this.fx('ember', 50);
    const p = this.localPos(this.B.tank);
    this.boom.emit(p.x, p.y, p.z, 10, { spread: 1.6, up: 2.2, life: 0.9, color: [1, 0.5, 0.15], jitter: 0.5 });
    this.embers.emit(p.x, p.y, p.z, 50, { spread: 4, up: 5, life: 1.2, color: [1, 0.6, 0.2] });
    this.fire.emit(p.x, p.y, p.z, 16, { spread: 1.2, up: 2, life: 1.2, color: [1, 0.45, 0.12], jitter: 0.5 });
    const fd = this._fallDir;
    this.wreck.add(this.B.tank, _v.set(-fd.x * 2 + (Math.random() - 0.5) * 2, 6, -fd.z * 2 - 1.5), _w.set(6, 3, 4), 0.2);
    this._fallDir.multiplyScalar(-1); this.setupFall(0.5, this._fallDir); this.fallAng = 1.12; // blast pitches it forward
  }
  deathExtra(dt, t) {
    if (t < 2.4 && Math.random() < dt * 14) {
      const p = this.localPos(this.B.torso, undefined, 0, 0.3, -0.1);
      this.fire.emit(p.x, Math.max(0.2, p.y), p.z, 1, { spread: 0.3, up: 1.4, life: 0.6, color: [1, 0.45, 0.12], jitter: 0.3 });
    }
    this.inst.setScorch(clamp(t * 0.8, 0, 0.75));
  }
}

// =====================================================================================================================
// SABOTEUR — 1.6 m lean sprinter, forward-leaning crouch, long arms, satchel charges on its belt; kneels to plant one.
// =====================================================================================================================
const SB = {
  hipY: 0.82, hipDY: -0.04, hipW: 0.12, L1: 0.44, L2: 0.44, ank: 0.08, torsoY: 0.08,
  neck: [0, 0.4, 0.1], eye: [0, 0.08, 0.17], sh: [0.2, 0.36, 0.02], UA: 0.37, FA: 0.39,
  stride: 1.2, strideK: 0.24, maxStride: 2.7, duty: 0.44, lift: 0.26, lean: 0.42, runLean: 0.22, bob: 0.07, sway: 0.03,
  armSwing: 0.9, headCounter: 0.95, splay: 0.05,
};
const SBC = { a: 0x2f6e66, b: 0x9a8a58, m: 0x7a8282, d: 0x2a3030, k: 0x1a1d1d };

function satchel(P, p, r, C, glow = true) {
  P.add('paint', G.box(0.11, 0.12, 0.07, 0.02), { p, r, c: C.b });
  P.add('paint', G.box(0.115, 0.03, 0.075, 0.008), { p: [p[0], p[1] + 0.045, p[2]], r, c: 0x6e6040 });
  P.add('metal', G.box(0.03, 0.025, 0.02, 0.005), { p: [p[0], p[1] + 0.01, p[2] + 0.04], r, c: C.k });
  if (glow) P.add('g_red', G.sphere(0.011, 6, 5), { p: [p[0], p[1] + 0.012, p[2] + 0.052] });
}

function buildSaboteur() {
  const S = skeleton(SB), C = SBC;
  {
    const P = new Parts(1.5);
    P.add('metal', G.box(0.3, 0.12, 0.2, 0.03), { c: C.d });
    P.add('paint', G.taper(0.16, 0.1, 0.14, 0.06, 0.05), { p: [0, -0.08, 0.09], r: [0.15, 0, 0], c: C.a });
    P.add('metal', G.box(0.4, 0.045, 0.26, 0.015), { p: [0, 0.02, 0], c: 0x3a3428 });
    satchel(P, [0.21, -0.04, 0.03], [0, 0.4, 0], C);
    satchel(P, [-0.21, -0.04, 0.03], [0, -0.4, 0], C);
    satchel(P, [0.1, -0.02, -0.15], [0, 0, 0], C);
    satchel(P, [-0.1, -0.02, -0.15], [0, 0, 0], C, false);
    P.add('metal', G.cyl(0.08, 0.1, 0.1, 10), { p: [0, 0.1, 0], c: C.k });
    P.build(S.pelvis);
  }
  {
    const P = new Parts1(1.5);
    P.add('metal', G.cyl(0.03, 0.03, 0.2, 8), { p: [0, 0.08, -0.03], c: C.m });
    for (let i = 0; i < 3; i++) P.add('metal', G.box(0.18 - i * 0.01, 0.03, 0.14, 0.01), { p: [0, 0.03 + i * 0.05, -0.01], c: C.d });
    // narrow wedge chest
    const prof = [[-0.12, 0.16], [0.1, 0.16], [0.16, 0.28], [0.13, 0.42], [-0.06, 0.44], [-0.14, 0.32]];
    P.add('paint', G.extrude(prof, 0.34, 0.03, 2), { r: [0, -HALF, 0], c: C.a });
    P.add('paint', G.plate(0.22, 0.12, 0.03, 0.04), { p: [0, 0.32, 0.15], r: [-0.3, 0, 0], c: C.b });
    P.pair('metal', () => G.sphere(0.055, 10, 8), { p: [0.2, 0.36, 0.02], c: C.m });
    // low-profile pack with a spare charge + whip antenna
    P.add('metal', G.box(0.24, 0.22, 0.1, 0.02), { p: [0, 0.3, -0.16], c: C.d });
    P.add('paint', G.box(0.2, 0.1, 0.08, 0.02), { p: [0, 0.36, -0.22], c: C.b });
    P.add('metal', G.cyl(0.005, 0.004, 0.36, 5), { p: [0.08, 0.5, -0.24], r: [-0.55, 0, 0], c: C.m });
    P.add('hazard', G.box(0.21, 0.025, 0.085, 0.005), { p: [0, 0.31, -0.22], c: 0xffffff, uvMul: [3, 1] });
    P.build(S.torso);
  }
  // long low head: wedge snout with a single eye bar
  {
    const P = new Parts1(1.7);
    P.add('metal', G.cyl(0.035, 0.04, 0.09, 8), { p: [0, 0.02, -0.02], c: C.k });
    const hp = [[-0.1, 0.02], [0.12, 0.0], [0.2, 0.05], [0.16, 0.12], [-0.02, 0.17], [-0.12, 0.12]];
    P.add('paint', G.extrude(hp, 0.16, 0.025, 2), { r: [0, -HALF, 0], c: C.a });
    P.add('metal', G.box(0.17, 0.035, 0.08, 0.01), { p: [0, 0.08, 0.15], r: [0.25, 0, 0], c: C.k });
    P.add('paint', G.extrude([[0, 0], [0.16, 0.0], [0.02, 0.07]], 0.02, 0.006), { p: [0, 0.17, -0.06], r: [0, -HALF, 0], c: C.b });
    P.add('g_red', G.box(0.15, 0.014, 0.01, 0.003), { p: [0, 0.085, 0.19], r: [0.25, 0, 0] });
    P.build(S.head);
  }
  const L = limbParts(SB, C, { arm: 0.09, gaunt: 0.1, leg: 0.14, shin: 0.12, knee: 0.11, boot: [0.12, 0.07, 0.24], hand: 'claw', toe: 'flat', uv: 1.6 });
  buildAll(S, L);
  // the charge being planted (in the right hand, hidden until windup)
  const ch = bone('charge', S.faR, [0, -SB.FA - 0.06, 0.04]);
  {
    const P = new Parts1(1.6);
    P.add('paint', G.box(0.16, 0.08, 0.12, 0.02), { c: C.b });
    P.add('metal', G.box(0.17, 0.02, 0.04, 0.006), { p: [0, 0.03, 0], c: C.k });
    P.add('metal', G.cyl(0.025, 0.025, 0.04, 8), { p: [0.04, 0.05, 0.02], c: C.k });
    P.add('g_red', G.box(0.05, 0.012, 0.03, 0.004), { p: [-0.03, 0.045, 0.02] });
    P.build(ch);
  }
  for (const m of ch.children) m.visible = false;
  return S.root;
}

class SaboteurRig extends Biped {
  constructor() {
    super('saboteur', buildSaboteur, SB);
    const B = this.B;
    this.hitboxes = [
      hb(B.head, 0, 0.08, 0.03, 0.14, 'head'),
      hb(B.torso, 0, 0.29, 0.0, 0.24, 'body'),
      hb(B.torso, 0, 0.3, -0.18, 0.15, 'body'),
      hb(B.torso, 0, 0.08, 0, 0.15, 'body'),
      hb(B.pelvis, 0, -0.02, 0, 0.2, 'body'),
    ];
    this.addLimbHB({ leg: 0.1, shin: 0.09, foot: 0.1, arm: 0.08, fore: 0.08 });
    this.muzzles = [B.charge];
    this.eyes = B.eye;
    this.plantT = -1; this.kneel = 0; this.blink = 0;
  }
  onAttack() { this.plantT = 0; }
  rooted() { return this.plantT >= 0 && this.plantT < 0.55; }
  pose(dt, a, P, w, ph, run) {
    if (this.plantT >= 0) { this.plantT += dt; if (this.plantT > 1.0) this.plantT = -1; }
    const pt = this.plantT;
    const wind = a.state === 'windup' ? 1 : 0;
    // kneel envelope: windup ramps in (1.0 s), holds through the plant, rises after
    const kTarget = wind || (pt >= 0 && pt < 0.45) ? 1 : 0;
    this.kneel = damp(this.kneel, kTarget, kTarget ? 5 : 4, dt);
    const k = smooth(this.kneel), wp = this.windP;
    const slam = pt >= 0 ? bump(pt, 0, 0.35) : 0;
    // sprint: arms pump with bent elbows, long reach
    for (let i = 0; i < 2; i++) {
      const s = i === 0 ? 1 : -1, A = i === 0 ? P.L : P.R;
      const sw = Math.sin(ph + (i === 0 ? Math.PI : 0));
      A.sx = -P.lean * 0.85 + sw * 0.95 * w - 0.1; A.el = -0.35 - 1.0 * w - 0.25 * w * (0.5 + 0.5 * sw); A.sz = s * (0.14 + 0.05 * w);
    }
    P.lean += run * 0.08;
    // kneel: drop the hips, left foot forward, right knee down, torso folds over the charge
    P.crouch += k * 0.36;
    P.fz[0] = lerp(P.fz[0], 0.32, k); P.fz[1] = lerp(P.fz[1], -0.4, k); P.fp[1] = -0.9 * k; P.fy[1] = 0.07 * k;
    P.lean += k * 0.35 + slam * 0.15;
    P.headX += k * 0.2;
    // right arm reaches to the ground and plants; left arm braces on the knee
    const reach = k * (0.6 + 0.4 * smooth(wp)) ;
    P.R.sx = lerp(P.R.sx, -1.05 - slam * 0.25, reach); P.R.el = lerp(P.R.el, -0.25 + slam * 0.15, reach); P.R.sz = lerp(P.R.sz, -0.05, reach);
    P.L.sx = lerp(P.L.sx, -0.75, k); P.L.el = lerp(P.L.el, -0.9, k); P.L.sz = lerp(P.L.sz, 0.35, k);
    // charge visible from windup until just after the plant
    const show = (a.state === 'windup' && wp > 0.15) || (pt >= 0 && pt < 0.4);
    showMeshes(this.B.charge, show);
  }
  post(dt, a) {
    const t = this.time, armed = a.state === 'windup' || this.plantT >= 0;
    const rate = armed ? 9 : 1.3;
    this.inst.setGlow(Math.sin(t * rate * TAU) > 0.2 ? 1.4 : 0.15, 'g_red');
  }
  dieExtra() { showMeshes(this.B.charge, false); this.pop = this.fx('fire', 10); }
  onImpact() {
    const p = this.localPos(this.B.pelvis);
    this.pop.emit(p.x, Math.max(0.2, p.y), p.z, 8, { spread: 1, up: 1.5, life: 0.5, color: [1, 0.5, 0.15], jitter: 0.4 });
  }
}

// =====================================================================================================================
// BLINKER — 1.8 m slender teleporter: glowing phase-coil ring on its back (spins + shimmers), one-handed energy pistol.
// =====================================================================================================================
const BL = {
  hipY: 0.96, hipDY: -0.04, hipW: 0.11, L1: 0.48, L2: 0.47, ank: 0.08, torsoY: 0.08,
  neck: [0, 0.48, 0.02], eye: [0, 0.13, 0.12], sh: [0.21, 0.42, 0], UA: 0.33, FA: 0.33,
  gun: [-0.16, 0.36, 0.48], gripR: [0, -0.07, -0.03],
  stride: 1.15, strideK: 0.26, maxStride: 2.1, duty: 0.58, lift: 0.18, lean: 0.03, runLean: 0.1, bob: 0.04, armSwing: 0.45,

};
const BLC = { a: 0xd4cddc, b: 0x4c3264, m: 0x8a8494, d: 0x2e2a36, k: 0x1c1a22 };

function buildBlinker() {
  const S = skeleton(BL), C = BLC;
  {
    const P = new Parts1(1.6);
    P.add('metal', G.box(0.26, 0.11, 0.17, 0.035), { c: C.d });
    P.add('paint', G.taper(0.2, 0.08, 0.16, 0.12, 0.06), { p: [0, -0.07, 0.03], c: C.a, flat: true });
    P.pair('paint', () => G.plate(0.12, 0.16, 0.025, 0.04), { p: [0.15, -0.06, 0], r: [0, HALF, 0.1], c: C.b });
    P.add('metal', G.cyl(0.07, 0.08, 0.1, 10), { p: [0, 0.1, 0], c: C.k });
    P.build(S.pelvis);
  }
  {
    const P = new Parts1(1.6);
    P.add('metal', G.cyl(0.03, 0.03, 0.2, 8), { p: [0, 0.08, -0.02], c: C.m });
    for (let i = 0; i < 3; i++) P.add('metal', G.box(0.15 - i * 0.01, 0.025, 0.12, 0.01), { p: [0, 0.03 + i * 0.05, -0.01], c: C.d });
    // V-shaped chest
    const fr = [[-0.07, 0.15], [0.07, 0.15], [0.21, 0.4], [0.17, 0.48], [-0.17, 0.48], [-0.21, 0.4]];
    P.add('paint', G.extrude(fr, 0.22, 0.03, 2), { c: C.a });
    P.add('paint', G.extrude([[-0.05, 0.2], [0.05, 0.2], [0.13, 0.38], [0, 0.44], [-0.13, 0.38]], 0.03, 0.01), { p: [0, 0, 0.115], c: C.b });
    P.pair('metal', () => G.sphere(0.06, 12, 8), { p: [0.21, 0.42, 0], c: C.m });
    P.pair('paint', () => G.sphere(0.09, 12, 8, 0, TAU, 0, HALF), { p: [0.22, 0.45, 0], r: [0, 0, -0.5], s: [1, 0.6, 1.1], c: C.a });
    // coil mount
    P.add('metal', G.box(0.12, 0.26, 0.08, 0.02), { p: [0, 0.32, -0.13], c: C.d });
    P.add('metal', G.cyl(0.05, 0.05, 0.08, 12), { p: [0, 0.34, -0.19], r: [HALF, 0, 0], c: C.m });
    P.build(S.torso);
  }
  {
    const P = new Parts1(1.8);
    P.add('metal', G.cyl(0.03, 0.035, 0.12, 8), { p: [0, 0.03, 0], c: C.k });
    P.add('paint', G.sphere(0.11, 16, 12), { p: [0, 0.15, 0.0], s: [0.8, 1.15, 1.0], c: C.a });
    P.add('metal', G.box(0.13, 0.06, 0.06, 0.02), { p: [0, 0.13, 0.08], c: C.k });
    P.pair('paint', () => G.extrude([[0, 0], [0.2, 0.06], [0.22, 0.09], [0.02, 0.05]], 0.015, 0.005), { p: [0.07, 0.17, -0.02], r: [0, HALF + 0.4, 0.3], c: C.b });
    P.add('g_red', G.cyl(0.024, 0.024, 0.01, 12), { p: [0, 0.135, 0.112], r: [HALF, 0, 0] });
    P.add('g_red', G.box(0.1, 0.008, 0.008, 0.002), { p: [0, 0.135, 0.11] });
    P.build(S.head);
  }
  const L = limbParts(BL, C, { arm: 0.085, gaunt: 0.095, leg: 0.13, shin: 0.11, knee: 0.1, boot: [0.11, 0.07, 0.24], hand: 'slim', toe: 'talon', plates: false, uv: 1.8 });
  buildAll(S, L);
  // phase coil (spins about its own axis)
  const coil = bone('coil', S.torso, [0, 0.34, -0.25]);
  {
    const P = new Parts1(1.6);
    P.add('paint', G.torus(0.34, 0.035, 8, 40), { c: C.b });
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * TAU;
      P.add('metal', G.box(0.07, 0.09, 0.09, 0.015), { p: [Math.cos(a) * 0.34, Math.sin(a) * 0.34, 0], r: [0, 0, a], c: C.m });
      P.add('metal', G.cyl(0.006, 0.006, 0.3, 4), { p: [Math.cos(a) * 0.18, Math.sin(a) * 0.18, 0.02], r: [0, 0, a + HALF], c: C.k });
    }
    P.add('g_violet', G.torus(0.34, 0.016, 6, 40), { p: [0, 0, -0.03] });
    P.add('g_violet', G.torus(0.27, 0.01, 6, 36), { p: [0, 0, -0.01] });
    P.add('g_violet', G.sphere(0.04, 10, 8), { p: [0, 0, -0.02] });
    P.build(coil);
  }
  // energy pistol
  {
    const P = new Parts1(2, 'metal');
    P.add('metal', G.box(0.05, 0.07, 0.24, 0.015), { p: [0, 0.01, 0.06], c: C.d });
    P.add('paint', G.box(0.054, 0.035, 0.2, 0.01), { p: [0, 0.045, 0.07], c: C.a });
    P.add('metal', G.box(0.04, 0.11, 0.05, 0.012), { p: [0, -0.06, -0.02], r: [-0.25, 0, 0], c: C.k });
    P.pair('paint', () => G.box(0.012, 0.03, 0.12, 0.004), { p: [0.022, 0.0, 0.22], r: [0, 0.08, 0], c: C.b });
    P.add('g_violet', G.box(0.056, 0.012, 0.1, 0.003), { p: [0, 0.02, 0.06] });
    P.add('g_violet', G.sphere(0.016, 8, 6), { p: [0, 0.0, 0.25] });
    P.build(S.gun);
  }
  bone('mz', S.gun, [0, 0.0, 0.28]);
  flashBone(S.gun, [0, 0.0, 0.28], 0.6);
  return S.root;
}

class BlinkerRig extends Biped {
  constructor() {
    super('blinker', buildBlinker, BL);
    const B = this.B;
    this.hitboxes = [
      hb(B.head, 0, 0.14, 0.01, 0.13, 'head'),
      hb(B.torso, 0, 0.33, 0.0, 0.24, 'body'),
      hb(B.torso, 0, 0.1, 0, 0.14, 'body'),
      hb(B.pelvis, 0, -0.03, 0, 0.17, 'body'),
    ];
    for (let i = 0; i < 8; i++) { const a = (i / 8) * TAU; this.hitboxes.push(hb(B.torso, Math.cos(a) * 0.34, 0.34 + Math.sin(a) * 0.34, -0.25, 0.14, 'body')); }
    this.addLimbHB({ leg: 0.09, shin: 0.08, foot: 0.09, arm: 0.07, fore: 0.07 });
    this.addLineHB(B.gun, -0.05, 0.25, 0.07);
    this.muzzles = [B.mz];
    this.eyes = B.eye;
    this.aimW = 0; this.spin = 0;
  }
  onAttack() { this.startBurst(); }
  pose(dt, a, P, w) {
    const k = this._burst(dt);
    const hot = a.state === 'windup' || a.state === 'attack' || this.fireT >= 0;
    this.aimW = damp(this.aimW, hot ? 1 : 0.0, 10, dt);
    const aw = this.aimW;
    // pistol: hangs by the thigh at rest, snaps up to eye line when firing
    P.gp = lerp(1.25, 0, aw) - k * 0.3 + this.jit * 0.4; P.gy = lerp(-0.42, 0.02, aw); P.gz = lerp(-0.38, 0, aw) - k * 0.05; P.gx = lerp(-0.08, 0, aw);
    P.yaw += aw * 0.15; P.headX += aw * 0.05;
    holdGun(this, P, _v.set(-0.6, -0.7, -0.3), _w);
    // free hand counter-balance, extended a little when aiming
    P.L.sx = lerp(P.L.sx, 0.1, aw); P.L.sz = lerp(P.L.sz, 0.35, aw); P.L.el = lerp(P.L.el, -0.5, aw);
  }
  post(dt, a) {
    const B = this.B, t = this.time;
    const on = this.kick > 0.55;
    B.flash.children[0].visible = on;
    if (on) { B.flash.rotation.z = Math.random() * TAU; B.flash.scale.setScalar(0.8 + Math.random() * 0.5); }
    this.spin += dt * (1.2 + this.windW * 8 + this.aimW * 2);
    B.coil.rotation.z = this.spin;
    // idle shimmer: noisy pulse + occasional flicker
    const sh = 0.75 + 0.35 * Math.sin(t * 5.3) * noise1(t * 2.1) + 0.2 * Math.sin(t * 17.0) + (Math.random() < 0.04 ? 0.6 : 0);
    const stun = this.stunW > 0.1 && Math.random() < 0.4 ? 0.15 : 1;
    this.inst.setGlow((sh + this.windW * 1.4 + this.kick) * stun, 'g_violet');
  }
  onImpact(fd) {
    this.wreck.add(this.B.coil, _v.set(-fd.x * 1.5, 2.2, -fd.z * 1.5), _w.set(0, 3, 7), 0.3, { bounce: 0.45 });
    const p = this.localPos(this.B.coil);
    this.sparks.emit(p.x, Math.max(0.3, p.y), p.z, 30, { spread: 3, up: 2.5, life: 0.6, color: [1, 0.3, 0.6] });
  }
}

export const BUILDERS_B = {
  torch: () => new TorchRig(),
  saboteur: () => new SaboteurRig(),
  blinker: () => new BlinkerRig(),
};
