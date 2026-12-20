// GPU weather particles that wrap around the camera: dust, snow, rain streaks,
// embers, spores. One draw call, no per-frame CPU work besides uniforms.
import * as THREE from 'three';
import { WORLD_TIME } from './worldMaterials.js';
import { rng } from './noise.js';

// count = particles at particleScale 1. lit: colour follows the scene light (sky/sun) instead of glowing.
const PRESETS = {
  dust:   { count: 2600, box: [70, 22, 70], size: 0.07, color: 0xd8b088, opacity: 0.22, vel: [2.2, -0.12, 0.8], wob: 0.8, glow: 1, add: false, lit: true },
  snow:   { count: 6000, box: [60, 26, 60], size: 0.075, color: 0xffffff, opacity: 0.95, vel: [0.6, -1.25, 0.3], wob: 0.7, glow: 1, add: false, lit: true, flake: true },
  rain:   { count: 9000, box: [44, 22, 44], size: 0.006, color: 0xb8c8e0, opacity: 0.32, vel: [0.9, -17, 0.5], wob: 0, glow: 1, add: false, streak: true, lit: true },
  embers: { count: 1600, box: [60, 26, 60], size: 0.06, color: 0xff7a20, opacity: 1, vel: [0.3, 1.2, 0.2], wob: 1.4, glow: 4.5, add: true },
  spores: { count: 1300, box: [60, 20, 60], size: 0.05, color: 0xd8ff90, opacity: 0.8, vel: [0.2, 0.15, 0.1], wob: 1.2, glow: 1.8, add: true },
};

/**
 * Camera-wrapped GPU weather. opts: pixelScale, density (q.particleScale 0..1), sunDir, look (sky.json meta:
 * lit particles take the sky/sun colour so they sit in the scene's light instead of glowing).
 */
export function createWeather(kind, { pixelScale = 600, density = 1, sunDir = null, look = null } = {}) {
  const pr = PRESETS[kind];
  if (!pr) return null;
  const R = rng(`weather-${kind}`);
  const n = pr.count;
  const streak = !!pr.streak;
  const vpp = streak ? 4 : 1;                     // rain: camera-facing quads stretched along the velocity
  const base = new Float32Array(n * vpp * 3), seed = new Float32Array(n * vpp * 3);
  for (let i = 0; i < n; i++) {
    const x = R() * pr.box[0], y = R() * pr.box[1], z = R() * pr.box[2], sd = R(), s2 = R();
    for (let j = 0; j < vpp; j++) {
      const v = i * vpp + j;
      base[v * 3] = x; base[v * 3 + 1] = y; base[v * 3 + 2] = z;
      seed[v * 3] = sd; seed[v * 3 + 1] = j; seed[v * 3 + 2] = s2;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(base, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 3));
  if (streak) {
    const idx = new Uint32Array(n * 6);
    for (let i = 0; i < n; i++) { const b = i * 4; idx.set([b, b + 1, b + 2, b + 2, b + 1, b + 3], i * 6); }
    geo.setIndex(new THREE.BufferAttribute(idx, 1));
  }
  const setDensity = (d) => {
    const k = Math.max(0, Math.min(1, d));
    const cnt = Math.floor(n * k);
    if (streak) geo.setDrawRange(0, cnt * 6); else geo.setDrawRange(0, cnt);
  };
  setDensity(density);
  // light-dependent tint: lit particles get sky (+ sun) radiance, so they never glow at night
  const col = new THREE.Color(pr.color);
  if (pr.lit && look) {
    const amb = new THREE.Color().setRGB(look.zenith[0] * 0.5 + look.horizon[0] * 0.5, look.zenith[1] * 0.5 + look.horizon[1] * 0.5, look.zenith[2] * 0.5 + look.horizon[2] * 0.5, THREE.LinearSRGBColorSpace);
    const sun = new THREE.Color().setRGB(look.sunColor[0], look.sunColor[1], look.sunColor[2], THREE.LinearSRGBColorSpace).multiplyScalar((look.sunIlluminance || 0) / Math.PI);
    col.multiply(amb.multiplyScalar(1.6).add(sun.multiplyScalar(0.5)));
  } else col.multiplyScalar(pr.glow);
  const uniforms = {
    uTime: WORLD_TIME, uCam: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...pr.box) },
    uVel: { value: new THREE.Vector3(...pr.vel) }, uWob: { value: pr.wob }, uSize: { value: pr.size * (streak ? 1 : pixelScale) },
    uColor: { value: col }, uOpacity: { value: pr.opacity },
    uSunDir: { value: (sunDir || new THREE.Vector3(0, 1, 0)).clone().normalize() },
    fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 1000 },
  };
  const vs = /* glsl */`
    attribute vec3 aSeed; uniform float uTime; uniform vec3 uCam, uBox, uVel; uniform float uWob, uSize;
    varying float vA; varying float vFog; varying vec2 vQ; varying float vSeed;
    void main(){
      float s = aSeed.x;
      vec3 v = uVel * (0.7 + 0.6 * s);
      vec3 p = position + v * uTime;
      p.x += sin(uTime * (0.7 + s) + s * 30.0) * uWob;
      p.z += cos(uTime * (0.6 + s * 0.8) + s * 17.0) * uWob;
      vec3 rel = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;
      vec3 wp = uCam + rel;
      vSeed = aSeed.z;
      ${streak ? `
      // quad: length = velocity * shutter (motion blur), width a few mm, facing the camera
      float j = aSeed.y;
      vec3 dir = normalize(v);
      vec3 toCam = normalize(uCam - wp);
      vec3 side = normalize(cross(dir, toCam));
      float len = length(v) * (0.028 + 0.02 * aSeed.z);
      float along = (j < 1.5) ? 0.0 : 1.0;          // 0,1 = head ; 2,3 = tail
      float lat = mod(j, 2.0) * 2.0 - 1.0;
      wp += -dir * len * along + side * lat * uSize * (1.0 + 0.004 * length(rel));
      vQ = vec2(lat, along);` : ''}
      vec4 mv = viewMatrix * vec4(wp, 1.0);
      gl_Position = projectionMatrix * mv;
      vec3 q = abs(rel) / (uBox * 0.5);
      vA = (1.0 - smoothstep(0.7, 1.0, max(q.x, max(q.y, q.z)))) * (0.6 + 0.4 * s);
      vFog = -mv.z;
      ${streak ? 'vA *= smoothstep(0.5, 2.0, -mv.z);' : 'gl_PointSize = min(uSize * (0.6 + 0.8 * s) / max(0.5, -mv.z), 12.0); vA *= smoothstep(1.5, 5.0, -mv.z);'}
    }`;
  const fs = /* glsl */`
    uniform vec3 uColor; uniform float uOpacity; uniform vec3 fogColor; uniform float fogNear; uniform float fogFar;
    varying float vA; varying float vFog; varying vec2 vQ; varying float vSeed;
    void main(){
      ${streak
        ? 'float a = (1.0 - abs(vQ.x)) * (1.0 - vQ.y * 0.85) * (0.6 + 0.4 * vSeed);'
        : pr.flake
          ? 'vec2 c = gl_PointCoord - 0.5; float r = length(c); float a = smoothstep(0.5, 0.18, r) * (0.75 + 0.25 * sin(atan(c.y, c.x) * 6.0 + vSeed * 6.28));'
          : 'vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.1, length(c));'}
      float f = 1.0 - smoothstep(fogNear * 0.5, fogFar * 0.6, vFog);
      vec3 c3 = mix(uColor, fogColor, smoothstep(fogNear, fogFar, vFog) * 0.6);
      gl_FragColor = vec4(c3, a * vA * uOpacity * f);
    }`;
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, fog: true,
    blending: pr.add ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: true, side: THREE.DoubleSide });
  const obj = streak ? new THREE.Mesh(geo, mat) : new THREE.Points(geo, mat);
  obj.frustumCulled = false;
  obj.renderOrder = 10;
  obj.name = `weather-${kind}`;
  obj.userData.noShadow = true;
  return {
    object: obj,
    update(camera) { if (camera) uniforms.uCam.value.copy(camera.position); },
    setDensity,
    dispose() { geo.dispose(); mat.dispose(); },
  };
}

/**
 * Pool of K real point lights that follow the nearest light anchors to the camera
 * (many visual emitters, constant light count). Anchors: {pos, color, intensity, range, pulse, flicker}.
 */
export function createLightPool(group, anchors, K = 6) {
  const lights = [];
  for (let i = 0; i < K; i++) { const l = new THREE.PointLight(0xffffff, 0, 10, 2); l.castShadow = false; group.add(l); lights.push({ l, a: null, k: 0 }); }
  let timer = 0;
  const order = anchors.map((a, i) => i);
  const dist = new Float32Array(anchors.length);
  return {
    update(dt, camera, time) {
      if (!camera || !anchors.length) return;
      timer -= dt;
      if (timer <= 0) {
        timer = 0.25;
        const cp = camera.position;
        for (let i = 0; i < anchors.length; i++) dist[i] = anchors[i].pos.distanceToSquared(cp);
        order.sort((a, b) => dist[a] - dist[b]);
        const chosen = new Set(order.slice(0, K).map((i) => anchors[i]));
        // keep lights on still-chosen anchors, reassign the rest
        const free = [];
        for (const L of lights) { if (L.a && chosen.has(L.a)) chosen.delete(L.a); else free.push(L); }
        for (const L of free) { const a = chosen.values().next().value; if (!a) { L.a = null; continue; } chosen.delete(a); L.a = a; L.k = 0; L.l.position.copy(a.pos); L.l.color.copy(a.color); L.l.distance = a.range; }
      }
      for (const L of lights) {
        const a = L.a;
        if (!a) { L.l.intensity = 0; continue; }
        L.k = Math.min(1, L.k + dt * 3);
        let f = 1;
        if (a.pulse) f = 0.75 + 0.25 * Math.sin(time * 1.7 + a.pos.x * 0.3 + a.pos.z * 0.2);
        if (a.flicker) f = (Math.sin(time * 31 + a.pos.x) > -0.92 ? 1 : 0.3);
        L.l.intensity = a.intensity * f * L.k;
      }
    },
  };
}
