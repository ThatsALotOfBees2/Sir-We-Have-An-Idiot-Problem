// GPU weather particles that wrap around the camera: dust, snow, rain streaks,
// embers, spores. One draw call, no per-frame CPU work besides uniforms.
import * as THREE from 'three';
import { WORLD_TIME } from './worldMaterials.js';
import { rng } from './noise.js';

const PRESETS = {
  dust:   { count: 2600, box: [70, 22, 70], size: 0.3, color: 0xd8b088, opacity: 0.22, vel: [2.2, -0.15, 0.8], wob: 0.8, glow: 1, add: false },
  snow:   { count: 5000, box: [60, 26, 60], size: 0.09, color: 0xffffff, opacity: 0.9, vel: [0.6, -1.4, 0.3], wob: 0.6, glow: 1.1, add: false },
  rain:   { count: 7000, box: [50, 24, 50], size: 0.6, color: 0x9ab0d8, opacity: 0.42, vel: [0.8, -18, 0.4], wob: 0, glow: 1.2, add: false, streak: true },
  embers: { count: 1600, box: [60, 26, 60], size: 0.07, color: 0xff7a20, opacity: 1, vel: [0.3, 1.2, 0.2], wob: 1.4, glow: 4.5, add: true },
  spores: { count: 1500, box: [60, 20, 60], size: 0.07, color: 0xc8ff70, opacity: 0.9, vel: [0.2, 0.15, 0.1], wob: 1.2, glow: 2.6, add: true },
};

export function createWeather(kind, { pixelScale = 600 } = {}) {
  const pr = PRESETS[kind];
  if (!pr) return null;
  const R = rng(`weather-${kind}`);
  const n = pr.count;
  const streak = !!pr.streak;
  const verts = streak ? n * 2 : n;
  const base = new Float32Array(verts * 3), seed = new Float32Array(verts * 2);
  for (let i = 0; i < n; i++) {
    const x = R() * pr.box[0], y = R() * pr.box[1], z = R() * pr.box[2], s = R();
    const k = streak ? 2 : 1;
    for (let j = 0; j < k; j++) {
      const v = i * k + j;
      base[v * 3] = x; base[v * 3 + 1] = y; base[v * 3 + 2] = z;
      seed[v * 2] = s; seed[v * 2 + 1] = j;
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(base, 3));
  geo.setAttribute('aSeed', new THREE.BufferAttribute(seed, 2));
  const uniforms = {
    uTime: WORLD_TIME, uCam: { value: new THREE.Vector3() }, uBox: { value: new THREE.Vector3(...pr.box) },
    uVel: { value: new THREE.Vector3(...pr.vel) }, uWob: { value: pr.wob }, uSize: { value: pr.size * pixelScale },
    uColor: { value: new THREE.Color(pr.color).multiplyScalar(pr.glow) }, uOpacity: { value: pr.opacity },
    fogColor: { value: new THREE.Color() }, fogNear: { value: 1 }, fogFar: { value: 1000 },
  };
  const vs = /* glsl */`
    attribute vec2 aSeed; uniform float uTime; uniform vec3 uCam, uBox, uVel; uniform float uWob, uSize;
    varying float vA; varying float vFog;
    void main(){
      float s = aSeed.x;
      vec3 v = uVel * (0.7 + 0.6 * s);
      vec3 p = position + v * uTime;
      p.x += sin(uTime * (0.7 + s) + s * 30.0) * uWob;
      p.z += cos(uTime * (0.6 + s * 0.8) + s * 17.0) * uWob;
      vec3 rel = mod(p - uCam + uBox * 0.5, uBox) - uBox * 0.5;
      ${streak ? 'rel -= normalize(v) * aSeed.y * 0.55;' : ''}
      vec3 wp = uCam + rel;
      vec4 mv = viewMatrix * vec4(wp, 1.0);
      gl_Position = projectionMatrix * mv;
      // fade at the box edges so wrapping is invisible
      vec3 q = abs(rel) / (uBox * 0.5);
      vA = (1.0 - smoothstep(0.7, 1.0, max(q.x, max(q.y, q.z)))) * (0.6 + 0.4 * s);
      vFog = -mv.z;
      ${streak ? '' : 'gl_PointSize = min(uSize * (0.6 + 0.8 * s) / max(0.5, -mv.z), 28.0); vA *= smoothstep(1.2, 4.0, -mv.z);'}
    }`;
  const fs = /* glsl */`
    uniform vec3 uColor; uniform float uOpacity; uniform vec3 fogColor; uniform float fogNear; uniform float fogFar;
    varying float vA; varying float vFog;
    void main(){
      ${streak ? 'float a = 1.0;' : 'vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.5, 0.1, length(c));'}
      float f = 1.0 - smoothstep(fogNear * 0.5, fogFar * 0.6, vFog);
      gl_FragColor = vec4(uColor, a * vA * uOpacity * f);
    }`;
  const mat = new THREE.ShaderMaterial({ uniforms, vertexShader: vs, fragmentShader: fs, transparent: true, depthWrite: false, fog: true,
    blending: pr.add ? THREE.AdditiveBlending : THREE.NormalBlending, toneMapped: !pr.add });
  const obj = streak ? new THREE.LineSegments(geo, mat) : new THREE.Points(geo, mat);
  obj.frustumCulled = false;
  obj.renderOrder = 10;
  obj.name = `weather-${kind}`;
  return {
    object: obj,
    update(camera) { if (camera) uniforms.uCam.value.copy(camera.position); },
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
