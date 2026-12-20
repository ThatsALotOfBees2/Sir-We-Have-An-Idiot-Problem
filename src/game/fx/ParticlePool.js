// GPU particle pool: one InstancedBufferGeometry quad + custom shader per pool.
// Particles are fire-and-forget: the CPU writes a particle once into a ring
// buffer, and the vertex shader evaluates its whole life analytically
// (position under velocity + drag + gravity, floor clamp, size/rotation/colour
// curves). No per-frame CPU work per particle, one draw call per pool.
//
// Render modes (S.mode):
//   0 BILLBOARD  camera-facing sprite (S.trail > 0 = vertical aspect ratio)
//   1 STREAK     velocity streak: segment between p(t - trail) and p(t)
//   2 SEGMENT    static segment from pos to `end` (beams, lightning, flash prongs)
//   3 GROUND     horizontal quad at pos (decals, shockwaves)
// Colour ramps (S.ramp):
//   0 LINEAR     col0 -> col1 over life
//   1 FIRE       hot white -> col0 -> deep col0 -> col1 (smoke); texture brightness biases heat
//   2 HOTCORE    constant col0, whitened where the texture is densest (col1.r = whiten), alpha col0.a -> col1.a
// Blending is premultiplied: S.add (0..1) morphs a particle from pure additive
// (1) to normal alpha blending (0) over its life (add0 -> add1).
import * as THREE from 'three';
import { fxAtlas, ATLAS_CELLS } from './textures.js';

export const MODE = { BILLBOARD: 0, STREAK: 1, SEGMENT: 2, GROUND: 3 };
export const RAMP = { LINEAR: 0, FIRE: 1, HOTCORE: 2 };

const VERT = /* glsl */`
attribute vec3 iPos;
attribute vec3 iVel;     // velocity (or segment end point in SEGMENT mode)
attribute vec4 iTime;    // birth, life, drag, gravity
attribute vec4 iSize;    // size0, size1, rot, spin
attribute vec4 iCol0;
attribute vec4 iCol1;
attribute vec4 iMisc;    // cell + 16*ramp, mode, trail(s), floorY
attribute vec4 iBlend;   // add0, add1, fadeIn, fadeOut
uniform float uTime;
varying vec2 vUv;
varying vec4 vCol0;
varying vec4 vCol1;
varying vec3 vK;         // life fraction, additive, ramp
#include <fog_pars_vertex>

vec3 motion(float t) {
  float k = iTime.z;
  vec3 g = vec3(0.0, -iTime.w, 0.0);
  vec3 p;
  if (k > 0.0001) {
    float f = (1.0 - exp(-k * t)) / k;
    p = iPos + iVel * f + g * ((t - f) / k);
  } else {
    p = iPos + iVel * t + 0.5 * g * t * t;
  }
  p.y = max(p.y, iMisc.w);
  return p;
}

void main() {
  float age = uTime - iTime.x;
  float life = iTime.y;
  if (age < 0.0 || age > life) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  float k = age / life;
  float mode = iMisc.y;
  float cellR = iMisc.x;
  float ramp = floor(cellR / 16.0 + 0.001);
  float cell = cellR - ramp * 16.0;
  float grow = 1.0 - (1.0 - k) * (1.0 - k);
  float size = mix(iSize.x, iSize.y, grow);
  vec2 corner = position.xy;              // -0.5 .. 0.5
  vec4 mv;
  if (mode < 0.5) {                       // billboard
    float r = iSize.z + iSize.w * age;
    float c = cos(r), s = sin(r);
    float asp = iMisc.z > 0.0 ? iMisc.z : 1.0;     // billboard height / width
    vec2 cc = vec2(corner.x, corner.y * asp);
    vec2 q = vec2(c * cc.x - s * cc.y, s * cc.x + c * cc.y);
    vec3 p = motion(age);
    // keep big puffs from sinking into the floor they were spawned on
    if (iMisc.w > -1e4) p.y = max(p.y, iMisc.w + size * 0.38 * asp);
    mv = modelViewMatrix * vec4(p, 1.0);
    mv.xy += q * size;
    // pull big sprites toward the camera (projection unchanged) so they don't
    // slice into the ground / walls with a hard edge
    float z0 = mv.z;
    float z1 = min(z0 + size * 0.45, -0.12);
    if (z0 < z1) mv.xyz *= z1 / z0;
  } else if (mode < 2.5) {                // streak / segment
    vec3 A, B;
    if (mode < 1.5) { B = motion(age); A = motion(max(age - iMisc.z, 0.0)); }
    else { A = iPos; B = iVel; }
    vec3 a = (modelViewMatrix * vec4(A, 1.0)).xyz;
    vec3 b = (modelViewMatrix * vec4(B, 1.0)).xyz;
    // clip the segment to the space in front of the camera before expanding it
    const float ZC = -0.06;
    if (a.z > ZC && b.z > ZC) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
    if (a.z > ZC) a = mix(a, b, (a.z - ZC) / (a.z - b.z));
    if (b.z > ZC) b = mix(b, a, (b.z - ZC) / (b.z - a.z));
    vec3 axis = b - a;
    float L = length(axis);
    vec3 ad = L > 1e-5 ? axis / L : vec3(1.0, 0.0, 0.0);
    vec3 pt = mix(a, b, corner.x + 0.5);
    vec3 sd = cross(ad, normalize(pt));
    float sl = length(sd);
    sd = sl > 1e-3 ? sd / sl : vec3(0.0, 1.0, 0.0);
    // limit apparent width close to the camera (a beam grazing your head
    // shouldn't fill the screen)
    float w = min(size, 0.15 * max(-pt.z, 0.06));
    pt += sd * corner.y * w + ad * corner.x * w * 0.5;
    mv = vec4(pt, 1.0);
  } else {                                // ground-flat quad
    float r = iSize.z + iSize.w * age;
    float c = cos(r), s = sin(r);
    vec2 q = vec2(c * corner.x - s * corner.y, s * corner.x + c * corner.y) * size;
    vec3 p = iPos + vec3(q.x, 0.0, q.y);
    mv = modelViewMatrix * vec4(p, 1.0);
  }
  gl_Position = projectionMatrix * mv;
  vec4 mvPosition = mv;
  #include <fog_vertex>

  float cx = mod(cell, ${ATLAS_CELLS}.0);
  float cy = floor(cell / ${ATLAS_CELLS}.0 + 0.001);
  vec2 uv = corner + 0.5;
  uv = clamp(uv, 0.004, 0.996);
  vUv = vec2((cx + uv.x) / ${ATLAS_CELLS}.0, 1.0 - (cy + 1.0 - uv.y) / ${ATLAS_CELLS}.0);

  float fin = iBlend.z > 0.0 ? smoothstep(0.0, iBlend.z, k) : 1.0;
  float fout = iBlend.w > 0.0 ? 1.0 - smoothstep(1.0 - iBlend.w, 1.0, k) : 1.0;
  vCol0 = iCol0; vCol1 = iCol1;
  vCol0.a *= fin * fout; vCol1.a *= fin * fout;
  vK = vec3(k, mix(iBlend.x, iBlend.y, k), ramp);
}
`;

const FRAG = /* glsl */`
uniform sampler2D map;
varying vec2 vUv;
varying vec4 vCol0;
varying vec4 vCol1;
varying vec3 vK;
#include <fog_pars_fragment>

void main() {
  vec4 tex = texture2D(map, vUv);
  float k = vK.x;
  vec3 col;
  float a;
  if (vK.z < 0.5) {
    col = mix(vCol0.rgb, vCol1.rgb, k) * tex.rgb;
    a = mix(vCol0.a, vCol1.a, k) * tex.a;
  } else if (vK.z < 1.5) {
    float h = clamp(k * 1.15 + (1.0 - tex.r) * 0.45 - 0.1, 0.0, 1.0);
    vec3 hot = vec3(3.2, 2.3, 1.1);
    vec3 deep = vCol0.rgb * vec3(0.32, 0.16, 0.12);
    if (h < 0.06) col = mix(hot, vCol0.rgb, h / 0.06);
    else if (h < 0.3) col = mix(vCol0.rgb, deep, (h - 0.06) / 0.24);
    else col = mix(deep, vCol1.rgb, smoothstep(0.3, 0.62, h));
    col *= mix(0.55 + tex.r * 0.7, tex.r * 1.3, smoothstep(0.3, 0.62, h));
    a = mix(vCol0.a, vCol1.a, k) * tex.a;
  } else {
    float core = smoothstep(0.55, 1.0, tex.a) * vCol1.r;
    col = mix(vCol0.rgb, vec3(max(vCol0.r, max(vCol0.g, vCol0.b))) * 1.4, core);
    a = mix(vCol0.a, vCol1.a, k) * tex.a;
  }
  if (a < 0.002) discard;
  float add = vK.y;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    col = mix(col, fogColor, fogFactor * (1.0 - add));
    col *= 1.0 - fogFactor * add;
  #endif
  gl_FragColor = vec4(col * a, a * (1.0 - add));
}
`;

/** Scratch particle spec. Call S.reset() then set fields, then pool.emit(S). */
export class ParticleSpec {
  constructor() { this.reset(); }
  reset() {
    this.x = 0; this.y = 0; this.z = 0;
    this.vx = 0; this.vy = 0; this.vz = 0;   // velocity, or segment end point
    this.delay = 0; this.life = 1; this.drag = 0; this.gravity = 0;
    this.size0 = 1; this.size1 = 1; this.rot = 0; this.spin = 0;
    this.r0 = 1; this.g0 = 1; this.b0 = 1; this.a0 = 1;
    this.r1 = 1; this.g1 = 1; this.b1 = 1; this.a1 = 0;
    this.cell = 0; this.ramp = 0; this.mode = 0; this.trail = 0; this.floor = -1e5;
    this.add0 = 1; this.add1 = 1; this.fadeIn = 0; this.fadeOut = 0;
    return this;
  }
  pos(v) { this.x = v.x; this.y = v.y; this.z = v.z; return this; }
  vel(x, y, z) { this.vx = x; this.vy = y; this.vz = z; return this; }
  /** colour0 from THREE.Color times intensity */
  c0(c, i = 1, a = 1) { this.r0 = c.r * i; this.g0 = c.g * i; this.b0 = c.b * i; this.a0 = a; return this; }
  c1(c, i = 1, a = 0) { this.r1 = c.r * i; this.g1 = c.g * i; this.b1 = c.b * i; this.a1 = a; return this; }
}

const ATTRS = [['iPos', 3], ['iVel', 3], ['iTime', 4], ['iSize', 4], ['iCol0', 4], ['iCol1', 4], ['iMisc', 4], ['iBlend', 4]];

export class ParticlePool {
  /**
   * @param {number} capacity ring-buffer size
   * @param {object} o {renderOrder, decal (polygon offset), name}
   */
  constructor(capacity, o = {}) {
    this.capacity = capacity;
    this.head = 0;
    this.high = 0;
    this.dmin = Infinity; this.dmax = -1;
    const geo = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    geo.index = quad.index;
    geo.setAttribute('position', quad.getAttribute('position'));
    this.attrs = {};
    for (const [name, size] of ATTRS) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(capacity * size), size);
      a.setUsage(THREE.DynamicDrawUsage);
      geo.setAttribute(name, a);
      this.attrs[name] = a;
    }
    // park every slot as "never born"
    const t = this.attrs.iTime.array;
    for (let i = 0; i < capacity; i++) { t[i * 4] = -1e9; t[i * 4 + 1] = 1e-3; }
    geo.instanceCount = 0;
    this.geometry = geo;
    this.material = new THREE.ShaderMaterial({
      uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, map: { value: null } }]),
      vertexShader: VERT, fragmentShader: FRAG,
      transparent: true, depthWrite: false, depthTest: true, fog: true,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      blendSrcAlpha: THREE.OneFactor, blendDstAlpha: THREE.OneMinusSrcAlphaFactor,
      side: THREE.DoubleSide,
    });
    this.material.uniforms.map.value = fxAtlas();
    if (o.decal) { this.material.polygonOffset = true; this.material.polygonOffsetFactor = -2; this.material.polygonOffsetUnits = -4; }
    this.mesh = new THREE.Mesh(geo, this.material);
    this.mesh.frustumCulled = false;
    // attributes are uploaded while the scene is projected, before this runs
    this.fmin = Infinity; this.fmax = -1;
    this.mesh.onBeforeRender = () => { this.fmin = Infinity; this.fmax = -1; };
    this.mesh.renderOrder = o.renderOrder ?? 10;
    this.mesh.name = o.name || 'fxPool';
    this.time = 0;
  }

  /** Write one particle. Birth = now + S.delay. Returns slot index. */
  emit(S) {
    const i = this.head;
    this.head = (this.head + 1) % this.capacity;
    if (i + 1 > this.high) this.high = i + 1;
    if (i < this.dmin) this.dmin = i;
    if (i > this.dmax) this.dmax = i;
    const A = this.attrs;
    let a = A.iPos.array, j = i * 3;
    a[j] = S.x; a[j + 1] = S.y; a[j + 2] = S.z;
    a = A.iVel.array; a[j] = S.vx; a[j + 1] = S.vy; a[j + 2] = S.vz;
    j = i * 4;
    a = A.iTime.array; a[j] = this.time + S.delay; a[j + 1] = Math.max(1e-3, S.life); a[j + 2] = S.drag; a[j + 3] = S.gravity;
    a = A.iSize.array; a[j] = S.size0; a[j + 1] = S.size1; a[j + 2] = S.rot; a[j + 3] = S.spin;
    a = A.iCol0.array; a[j] = S.r0; a[j + 1] = S.g0; a[j + 2] = S.b0; a[j + 3] = S.a0;
    a = A.iCol1.array; a[j] = S.r1; a[j + 1] = S.g1; a[j + 2] = S.b1; a[j + 3] = S.a1;
    a = A.iMisc.array; a[j] = S.cell + 16 * S.ramp; a[j + 1] = S.mode; a[j + 2] = S.trail; a[j + 3] = S.floor;
    a = A.iBlend.array; a[j] = S.add0; a[j + 1] = S.add1; a[j + 2] = S.fadeIn; a[j + 3] = S.fadeOut;
    return i;
  }

  /** Kill every live particle (e.g. on dispose / reset). */
  clear() {
    const t = this.attrs.iTime.array;
    for (let i = 0; i < this.capacity; i++) t[i * 4] = -1e9;
    this.dmin = 0; this.dmax = this.capacity - 1;
  }

  update(dt) {
    this.time += dt;
    this.material.uniforms.uTime.value = this.time;
    // Dirty slots accumulate until a render actually uploads them (several
    // updates may run between renders, e.g. hidden-tab co-op ticking).
    if (this.dmax >= this.dmin) {
      if (this.dmin < this.fmin) this.fmin = this.dmin;
      if (this.dmax > this.fmax) this.fmax = this.dmax;
      this.dmin = Infinity; this.dmax = -1;
      const from = this.fmin, count = this.fmax - this.fmin + 1;
      for (const [name, size] of ATTRS) {
        const a = this.attrs[name];
        a.clearUpdateRanges();
        a.addUpdateRange(from * size, count * size);
        a.needsUpdate = true;
      }
    }
    this.geometry.instanceCount = this.high;
  }

  dispose() {
    this.mesh.parent?.remove(this.mesh);
    this.geometry.dispose();
    this.material.dispose();
  }
}
