// GPU particle pool: one InstancedBufferGeometry quad + custom shader per pool.
// Particles are fire-and-forget: the CPU writes a particle once into a ring
// buffer, and the vertex shader evaluates its whole life analytically
// (position under velocity + drag + gravity, floor clamp or bounce,
// size/rotation/colour curves). No per-frame CPU work per particle, one draw
// call per pool.
//
// Render modes (S.mode):
//   0 BILLBOARD  camera-facing sprite (S.trail > 0 = vertical aspect ratio)
//   1 STREAK     velocity streak: segment between p(t - trail) and p(t)
//   2 SEGMENT    static segment from pos to `end` (beams, lightning, flash prongs)
//   3 GROUND     horizontal quad at pos (decals, shockwaves)
//   4 DECAL      quad lying on the plane whose normal is S.v* (wall/ground bullet marks)
// S.bounce = true: the particle bounces once off its floor (sparks, clods)
// instead of sliding along it.
// Colour ramps (S.ramp):
//   0 LINEAR     col0 -> col1 over life (smoke/dust cells are sun-lit, see below)
//   1 FIRE       procedural turbulent flame: blackbody colour from an animated
//                noise temperature field (col0 = flame tint x intensity), cooling
//                into sun-lit soot (col1 = soot albedo)
//   2 HOTCORE    constant col0, whitened where the texture is densest (col1.r = whiten), alpha col0.a -> col1.a
//   3 EMBER      sun-lit smoke (albedo col1) with a warm under-glow col0 that dies out early
// Lighting: smoke/dust atlas cells carry a normal map (fx/textures.js). Their
// non-additive part is shaded with the sun direction/colour + sky ambient
// (Effects feeds those uniforms from the world each frame), with wrap
// diffuse, a density self-shadow gradient and forward scattering toward the
// sun. Additive/emissive parts are not lit.
// Soft particles: when the render pipeline provides a depth texture of the
// opaque scene (ctx.render.depthTexture), billboards and beams fade where they
// intersect geometry; without it (low quality) they are pulled toward the
// camera a little instead (old behaviour).
// Screen-filling guard: sprites fade out when the camera gets inside them or
// when one sprite would cover most of the screen.
//
// Blending is premultiplied: S.add (0..1) morphs a particle from pure additive
// (1) to normal alpha blending (0) over its life (add0 -> add1).
import * as THREE from 'three';
import { fxAtlas, ATLAS_CELLS, ATLAS_ROWS, CELL } from './textures.js';

export const MODE = { BILLBOARD: 0, STREAK: 1, SEGMENT: 2, GROUND: 3, DECAL: 4 };
export const RAMP = { LINEAR: 0, FIRE: 1, HOTCORE: 2, EMBER: 3 };

/** Uniforms every pool shares (Effects updates them once per frame). */
export function makeSharedUniforms(soft = null) {
  return {
    uSunV: { value: new THREE.Vector3(0.3, 0.8, 0.2).normalize() }, // sun direction, view space
    uUpV: { value: new THREE.Vector3(0, 1, 0) },                    // world up, view space
    uSunCol: { value: new THREE.Color(0.8, 0.78, 0.72) },           // sun radiance factor (E / PI)
    uAmb: { value: new THREE.Color(0.3, 0.31, 0.33) },              // sky ambient radiance
    uSoft: { value: 0 },
    uPx: { value: 0.002 },
    tDepth: soft?.tDepth || { value: null },
    cameraNear: soft?.cameraNear || { value: 0.1 },
    cameraFar: soft?.cameraFar || { value: 1000 },
    depthTexel: soft?.depthTexel || { value: new THREE.Vector2(1, 1) },
  };
}

const VERT = /* glsl */`
attribute vec2 corner;   // -0.5 .. 0.5 (position is degenerate on purpose: override-material passes draw nothing)
attribute vec3 iPos;
attribute vec3 iVel;     // velocity (or segment end point / decal normal)
attribute vec4 iTime;    // birth, life, drag, gravity
attribute vec4 iSize;    // size0, size1, rot, spin
attribute vec4 iCol0;
attribute vec4 iCol1;
attribute vec4 iMisc;    // cell + 32*ramp, mode + 8*bounce, trail(s), floorY
attribute vec4 iBlend;   // add0, add1, fadeIn, fadeOut
uniform float uTime;
uniform float uSoft;
uniform float uPx;       // view-space size of one pixel at distance 1 (2 / (P11 * height))
varying vec2 vUv;
varying vec2 vCorner;    // rotated quad corner (sprite-space "normal" for lighting)
varying vec2 vRot;       // cos/sin of the sprite rotation (rotates the atlas normals)
varying vec4 vCol0;
varying vec4 vCol1;
varying vec4 vK;         // life fraction, additive, ramp, lit cell (0/1)
varying vec4 vSoft;      // view z, soft distance (0 = off), seed, age
#include <fog_pars_vertex>

vec3 rawMotion(float t) {
  float k = iTime.z;
  vec3 g = vec3(0.0, -iTime.w, 0.0);
  if (k > 0.0001) {
    float f = (1.0 - exp(-k * t)) / k;
    return iPos + iVel * f + g * ((t - f) / k);
  }
  return iPos + iVel * t + 0.5 * g * t * t;
}
vec3 rawVel(float t) {
  float k = iTime.z;
  vec3 g = vec3(0.0, -iTime.w, 0.0);
  if (k > 0.0001) { vec3 gk = g / k; return gk + (iVel - gk) * exp(-k * t); }
  return iVel + g * t;
}
vec3 motion(float t, bool bounce) {
  vec3 p = rawMotion(t);
  float fl = iMisc.w;
  if (bounce && p.y < fl) {
    // first floor contact by bisection (the height curve is unimodal), then
    // one damped bounce continuing from there
    float a = 0.0, b = t;
    for (int i = 0; i < 7; i++) { float m = 0.5 * (a + b); if (rawMotion(m).y < fl) b = m; else a = m; }
    vec3 P = rawMotion(b);
    vec3 V = rawVel(b);
    V.y = abs(V.y) * 0.32; V.xz *= 0.5;
    float tt = t - b;
    float k = iTime.z;
    vec3 g = vec3(0.0, -iTime.w, 0.0);
    if (k > 0.0001) { float f = (1.0 - exp(-k * tt)) / k; p = P + V * f + g * ((tt - f) / k); }
    else p = P + V * tt + 0.5 * g * tt * tt;
  }
  p.y = max(p.y, fl);
  return p;
}

float hash1(float n) { return fract(sin(n * 12.9898 + 4.1414) * 43758.5453); }

void main() {
  float age = uTime - iTime.x;
  float life = iTime.y;
  if (age < 0.0 || age > life) { gl_Position = vec4(0.0, 0.0, 2.0, 1.0); return; }
  float k = age / life;
  float modeR = iMisc.y;
  bool bounce = modeR > 7.5;
  float mode = bounce ? modeR - 8.0 : modeR;
  float cellR = iMisc.x;
  float ramp = floor(cellR / 32.0 + 0.001);
  float cell = cellR - ramp * 32.0;
  float grow = 1.0 - (1.0 - k) * (1.0 - k);
  float size = mix(iSize.x, iSize.y, grow);
  vec2 cr = corner;                       // -0.5 .. 0.5
  vec4 mv;
  float softD = 0.0;
  float guard = 1.0;                      // screen-filling guard
  vec2 rc = cr * 2.0;
  vRot = vec2(1.0, 0.0);
  if (mode < 0.5) {                       // billboard
    float r = iSize.z + iSize.w * age;
    float c = cos(r), s = sin(r);
    float asp = iMisc.z > 0.0 ? iMisc.z : 1.0;     // billboard height / width
    vec2 cc = vec2(cr.x, cr.y * asp);
    vec2 q = vec2(c * cc.x - s * cc.y, s * cc.x + c * cc.y);
    rc = vec2(c * cr.x - s * cr.y, s * cr.x + c * cr.y) * 2.0;
    vRot = vec2(c, s);
    vec3 p = motion(age, bounce);
    // keep big puffs from sinking into the floor they were spawned on
    if (iMisc.w > -1e4) p.y = max(p.y, iMisc.w + size * 0.3 * asp);
    mv = modelViewMatrix * vec4(p, 1.0);
    float z0 = -mv.z;
    // camera inside / right in front of the sprite: fade it (no screen-filling blobs)
    guard *= smoothstep(size * 0.12, size * 0.55 + 0.05, z0);
    // one sprite covering most of the screen: fade it
    float cover = size * asp * 0.5 * projectionMatrix[1][1] / max(z0, 0.01);
    guard *= 1.0 - 0.9 * smoothstep(0.55, 1.3, cover);
    mv.xy += q * size;
    if (uSoft > 0.5) softD = size * 0.32;
    else {
      // no depth texture: pull big sprites toward the camera (projection
      // unchanged) so they don't slice into the ground / walls with a hard edge
      float z1 = min(mv.z + size * 0.45, -0.12);
      if (mv.z < z1) mv.xyz *= z1 / mv.z;
    }
  } else if (mode < 2.5) {                // streak / segment
    vec3 A, B;
    if (mode < 1.5) { B = motion(age, bounce); A = motion(max(age - iMisc.z, 0.0), bounce); }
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
    vec3 pt = mix(a, b, cr.x + 0.5);
    vec3 sd = cross(ad, normalize(pt));
    float sl = length(sd);
    sd = sl > 1e-3 ? sd / sl : vec3(0.0, 1.0, 0.0);
    // limit apparent width close to the camera (a beam grazing your head
    // shouldn't fill the screen)
    float w = min(size, 0.15 * max(-pt.z, 0.06));
    // keep thin streaks at least ~1.3 px wide; thinner ones fade instead (no sub-pixel flicker)
    float wMin = 1.3 * uPx * max(-pt.z, 0.06);
    if (w < wMin) { guard *= sqrt(w / wMin); w = wMin; }
    pt += sd * cr.y * w + ad * cr.x * w * 0.5;
    mv = vec4(pt, 1.0);
    if (uSoft > 0.5 && mode > 1.5) softD = w * 0.5;
  } else if (mode < 3.5) {                // ground-flat quad
    float r = iSize.z + iSize.w * age;
    float c = cos(r), s = sin(r);
    vec2 q = vec2(c * cr.x - s * cr.y, s * cr.x + c * cr.y) * size;
    vec3 p = iPos + vec3(q.x, 0.0, q.y);
    mv = modelViewMatrix * vec4(p, 1.0);
  } else {                                // decal on an arbitrary plane
    vec3 n = normalize(iVel);
    vec3 t = normalize(abs(n.y) < 0.95 ? cross(n, vec3(0.0, 1.0, 0.0)) : cross(n, vec3(1.0, 0.0, 0.0)));
    vec3 bt = cross(n, t);
    float r = iSize.z;
    float c = cos(r), s = sin(r);
    vec2 q = vec2(c * cr.x - s * cr.y, s * cr.x + c * cr.y) * size;
    vec3 p = iPos + n * 0.012 + t * q.x + bt * q.y;
    mv = modelViewMatrix * vec4(p, 1.0);
  }
  if (mode > 2.5) {
    // decals: pull toward the camera along the view ray (same screen position)
    // so they never sink into a coarser render mesh of the terrain
    float L = length(mv.xyz);
    mv.xyz *= max(L - (0.05 + L * 0.004), L * 0.5) / max(L, 1e-4);
  }
  gl_Position = projectionMatrix * mv;
  vec4 mvPosition = mv;
  #include <fog_vertex>

  float cx = mod(cell, ${ATLAS_CELLS}.0);
  float cy = floor(cell / ${ATLAS_CELLS}.0 + 0.001);
  vec2 uv = cr + 0.5;
  uv = clamp(uv, 0.004, 0.996);
  vUv = vec2((cx + uv.x) / ${ATLAS_CELLS}.0, 1.0 - (cy + 1.0 - uv.y) / ${ATLAS_ROWS}.0);
  vCorner = rc;

  float fin = iBlend.z > 0.0 ? smoothstep(0.0, iBlend.z, k) : 1.0;
  float fout = iBlend.w > 0.0 ? 1.0 - smoothstep(1.0 - iBlend.w, 1.0, k) : 1.0;
  vCol0 = iCol0; vCol1 = iCol1;
  float fa = fin * fout * guard;
  vCol0.a *= fa; vCol1.a *= fa;
  bool lit = (cell > ${(CELL.SMOKE0 - 0.5).toFixed(1)} && cell < ${(CELL.SMOKE3 + 0.5).toFixed(1)}) || (cell > ${(CELL.DUST - 0.5).toFixed(1)} && cell < ${(CELL.DUST + 0.5).toFixed(1)});
  vK = vec4(k, mix(iBlend.x, iBlend.y, k), ramp, lit ? 1.0 : 0.0);
  vSoft = vec4(mv.z, softD, hash1(float(gl_InstanceID) + iTime.x * 7.13), age);
}
`;

const FRAG = /* glsl */`
#include <packing>
uniform sampler2D map;
uniform sampler2D tDepth;
uniform float uSoft;
uniform float cameraNear;
uniform float cameraFar;
uniform vec2 depthTexel;
uniform vec3 uSunV;
uniform vec3 uUpV;
uniform vec3 uSunCol;
uniform vec3 uAmb;
varying vec2 vUv;
varying vec2 vCorner;
varying vec2 vRot;
varying vec4 vCol0;
varying vec4 vCol1;
varying vec4 vK;
varying vec4 vSoft;
#include <fog_pars_fragment>

float h21(vec2 p) { p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(h21(i), h21(i + vec2(1.0, 0.0)), f.x), mix(h21(i + vec2(0.0, 1.0)), h21(i + vec2(1.0, 1.0)), f.x), f.y);
}
// blackbody-ish ramp for flame temperature t (0 = cold soot .. 1 = white hot)
vec3 flameColor(float t) {
  vec3 c = mix(vec3(0.0), vec3(0.32, 0.035, 0.005), smoothstep(0.0, 0.25, t));
  c = mix(c, vec3(1.05, 0.26, 0.035), smoothstep(0.2, 0.5, t));
  c = mix(c, vec3(1.9, 0.9, 0.2), smoothstep(0.45, 0.78, t));
  c = mix(c, vec3(2.1, 1.3, 0.52), smoothstep(0.78, 1.0, t));
  return c;
}
// sun + sky lighting of a smoke sprite. n: tangent-space normal (xy) from the atlas, dens: coverage
vec3 smokeLight(vec2 nxy, float dens) {
  // sphere-ish sprite normal (rotated corner) bent by the texture normal
  vec2 b = vCorner * 0.75 + nxy * 0.9;
  vec3 n = normalize(vec3(b, 0.75));
  float ndl = dot(n, uSunV);
  float wrap = clamp((ndl + 0.45) / 1.45, 0.0, 1.0);
  // thick parts self-shadow on the side away from the sun
  float shadow = mix(1.0, 0.35 + 0.65 * wrap, clamp(dens * 1.2, 0.0, 1.0));
  // thin edges glow when looking toward the sun (forward scattering)
  float fwd = pow(clamp(-uSunV.z, 0.0, 1.0), 3.0) * (1.0 - dens) * 1.6;
  float sky = 0.55 + 0.45 * dot(n, uUpV);
  return uSunCol * (wrap * shadow + fwd) * 0.95 + uAmb * sky;
}

void main() {
  vec4 tex = texture2D(map, vUv);
  float k = vK.x;
  float lit = vK.w;
  vec3 texC = lit > 0.5 ? vec3(tex.r) : tex.rgb;
  vec2 nt = lit > 0.5 ? (tex.gb - 0.5) * 2.0 : vec2(0.0);
  vec2 nxy = vec2(vRot.x * nt.x - vRot.y * nt.y, vRot.y * nt.x + vRot.x * nt.y);
  vec3 col;
  float a;
  float add = vK.y;
  if (vK.z < 0.5) {                                   // LINEAR
    col = mix(vCol0.rgb, vCol1.rgb, k) * texC;
    a = mix(vCol0.a, vCol1.a, k) * tex.a;
    if (lit > 0.5) col = mix(col * smokeLight(nxy, tex.a), col, add);
  } else if (vK.z < 1.5) {                            // FIRE (procedural)
    float seed = vSoft.z * 31.0;
    vec2 q = vCorner * 1.6 + vec2(seed, seed * 1.7);
    float t = vSoft.w;
    float n1 = vnoise(q * 1.9 + vec2(0.0, -t * 2.2));
    float n2 = vnoise(q * 4.3 + vec2(t * 0.6, -t * 3.6) + n1 * 1.2);
    #ifdef FX_LQ
    float turb = n1 * 0.62 + n2 * 0.38;
    #else
    float n3 = vnoise(q * 9.0 + vec2(-t * 1.1, -t * 5.0) + n2 * 0.8);
    float turb = n1 * 0.55 + n2 * 0.3 + n3 * 0.15;
    #endif
    float r = length(vCorner);
    // temperature: hot early and in the dense middle, broken up by turbulence
    float heat = (0.85 - k * 1.7) + (turb - 0.5) * 1.25 + (tex.r - 0.5) * 0.35 + (0.4 - r) * 0.45;
    heat = clamp(heat, 0.0, 1.0);
    vec3 flame = flameColor(heat) * vCol0.rgb;
    float soot = 1.0 - smoothstep(0.03, 0.45, heat);
    vec3 smoke = vCol1.rgb * (0.6 + tex.r * 0.6) * smokeLight(nxy, tex.a);
    col = mix(flame, smoke, soot);
    // turbulent erosion of the silhouette (soft)
    float erode = smoothstep(0.1 + k * 0.35, 0.75 + k * 0.3, tex.a * 0.85 + turb * 0.5);
    a = mix(vCol0.a, vCol1.a, k) * tex.a * erode;
    add = add * (1.0 - soot);
  } else if (vK.z < 2.5) {                            // HOTCORE
    float core = smoothstep(0.55, 1.0, tex.a) * vCol1.r;
    col = mix(vCol0.rgb, vec3(max(vCol0.r, max(vCol0.g, vCol0.b))) * 1.4, core);
    a = mix(vCol0.a, vCol1.a, k) * tex.a;
  } else {                                            // EMBER: lit smoke + dying under-glow
    vec3 alb = vCol1.rgb * (0.65 + tex.r * 0.55);
    col = alb * smokeLight(nxy, tex.a);
    float glow = (1.0 - smoothstep(0.0, 0.3, k)) * clamp(0.6 - dot(normalize(vec3(vCorner, 0.6)), uUpV) * 0.7, 0.0, 1.0);
    col += vCol0.rgb * glow * tex.r;
    a = mix(vCol0.a, vCol1.a, k) * tex.a;
  }
  if (vSoft.y > 0.0) {
    float d = texture2D(tDepth, gl_FragCoord.xy * depthTexel).x;
    float sceneZ = perspectiveDepthToViewZ(d, cameraNear, cameraFar);
    a *= clamp((vSoft.x - sceneZ) / vSoft.y, 0.0, 1.0);
  }
  if (a < 0.002) discard;
  #ifdef USE_FOG
    #ifdef FOG_EXP2
      float fogFactor = 1.0 - exp(-fogDensity * fogDensity * vFogDepth * vFogDepth);
    #else
      float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
    #endif
    col = mix(col, fogColor, fogFactor * (1.0 - add));
    col *= 1.0 - fogFactor * add;
  #endif
  // tone mapping / output colour space only apply when drawing straight to the
  // canvas (low preset); the HDR post path keeps linear values
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  gl_FragColor = vec4(gl_FragColor.rgb * a, a * (1.0 - add));
}
`;

/** Scratch particle spec. Call S.reset() then set fields, then pool.emit(S). */
export class ParticleSpec {
  constructor() { this.reset(); }
  reset() {
    this.x = 0; this.y = 0; this.z = 0;
    this.vx = 0; this.vy = 0; this.vz = 0;   // velocity, or segment end point / decal normal
    this.delay = 0; this.life = 1; this.drag = 0; this.gravity = 0;
    this.size0 = 1; this.size1 = 1; this.rot = 0; this.spin = 0;
    this.r0 = 1; this.g0 = 1; this.b0 = 1; this.a0 = 1;
    this.r1 = 1; this.g1 = 1; this.b1 = 1; this.a1 = 0;
    this.cell = 0; this.ramp = 0; this.mode = 0; this.trail = 0; this.floor = -1e5; this.bounce = false;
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
   * @param {object} o {renderOrder, decal (polygon offset), name, shared (makeSharedUniforms()), onRender(renderer, scene, camera)}
   */
  constructor(capacity, o = {}) {
    this.capacity = capacity;
    this.head = 0;
    this.high = 0;
    this.dmin = Infinity; this.dmax = -1;
    const geo = new THREE.InstancedBufferGeometry();
    const quad = new THREE.PlaneGeometry(1, 1);
    geo.index = quad.index;
    // `position` is all zeros: passes that render the scene with an override
    // material (GTAO normals, depth prepasses) draw degenerate triangles.
    const qp = quad.getAttribute('position');
    const cornerArr = new Float32Array(qp.count * 2);
    for (let i = 0; i < qp.count; i++) { cornerArr[i * 2] = qp.getX(i); cornerArr[i * 2 + 1] = qp.getY(i); }
    geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(qp.count * 3), 3));
    geo.setAttribute('corner', new THREE.BufferAttribute(cornerArr, 2));
    quad.dispose();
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
    const shared = o.shared || makeSharedUniforms();
    this.material = new THREE.ShaderMaterial({
      uniforms: { ...THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uTime: { value: 0 }, map: { value: null } }]), ...shared },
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
    this.mesh.castShadow = false; this.mesh.receiveShadow = false;
    // attributes are uploaded while the scene is projected, before this runs
    this.fmin = Infinity; this.fmax = -1;
    const onRender = o.onRender || null;
    this.mesh.onBeforeRender = (r, sc, cam) => { this.fmin = Infinity; this.fmax = -1; if (onRender) onRender(r, sc, cam); };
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
    a = A.iMisc.array; a[j] = S.cell + 32 * S.ramp; a[j + 1] = S.mode + (S.bounce ? 8 : 0); a[j + 2] = S.trail; a[j + 3] = S.floor;
    a = A.iBlend.array; a[j] = S.add0; a[j + 1] = S.add1; a[j + 2] = S.fadeIn; a[j + 3] = S.fadeOut;
    return i;
  }

  /** Cheaper fragment shading (one less noise octave in flames) for low-end presets. */
  setLowQuality(on) {
    const m = this.material, has = 'FX_LQ' in m.defines;
    if (!!on === has) return;
    if (on) m.defines.FX_LQ = ''; else delete m.defines.FX_LQ;
    m.needsUpdate = true;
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
