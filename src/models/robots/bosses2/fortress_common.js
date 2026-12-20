// Shared helpers for the fortress bosses (citadel / citadel_pylon / gatecrusher):
//  * PhaseDebris: armour plates broken off by setPhase() fall into WORLD space (root's parent), bounce,
//    rest a while, then sink and are removed (they must not follow the boss around),
//  * hex shield shell (fresnel + hex grid ShaderMaterial, per-instance material, shared geometry/texture),
//  * instanced telescopic pistons (one draw call for all sleeves + one for all rods).
import * as THREE from 'three';
import { Wreck, Parts, G, clamp } from '../heavyKit.js';

const _v = new THREE.Vector3(), _q = new THREE.Quaternion();

/** Detached armour pieces living in the root's parent space (world), removed after `life` seconds. */
export class PhaseDebris {
  constructor(rig) { this.rig = rig; this.wreck = null; this.items = []; }
  _space() {
    const root = this.rig.root, parent = root.parent;
    const space = parent || root;
    if (!this.wreck || this.wreck.root !== space) this.wreck = new Wreck(space, parent ? root.position.y : 0);
    return space;
  }
  /** vel / spin in root-local axes. */
  add(obj, vel, spin, radius = 0.5, opts) {
    const space = this._space();
    const root = this.rig.root;
    _q.copy(root.quaternion);
    const v = _v.copy(vel); if (space !== root) v.applyQuaternion(_q);
    this.wreck.add(obj, v, spin, radius, opts || { bounce: 0.25, friction: 0.5 });
    this.items.push({ obj, t: 0, space });
    // drop hitboxes that hang inside the detached subtree (they would keep scoring on the ground)
    const hbs = this.rig.hitboxes;
    for (let i = hbs.length - 1; i >= 0; i--) {
      let n = hbs[i].node, inside = false;
      while (n) { if (n === obj) { inside = true; break; } n = n.parent; }
      if (inside) hbs.splice(i, 1);
    }
  }
  update(dt) {
    if (!this.items.length) return;
    this.wreck.update(dt);
    for (let i = this.items.length - 1; i >= 0; i--) {
      const it = this.items[i];
      it.t += dt;
      if (it.t > 9) it.obj.position.y -= dt * 0.8;
      if (it.t > 11) {
        it.obj.parent?.remove(it.obj);
        const k = this.wreck.items.findIndex((w) => w.obj === it.obj);
        if (k >= 0) this.wreck.items.splice(k, 1);
        this.items.splice(i, 1);
      }
    }
  }
  dispose() { for (const it of this.items) it.obj.parent?.remove(it.obj); this.items.length = 0; }
}

// ---------------------------------------------------------------- hex shield shell
let HEX = null;
function hexTexture() {
  if (HEX) return HEX;
  const W = 256, r = W / 6, sh = Math.sqrt(3) * r, H = Math.round(sh * 2); // flat-top hexes, tiles seamlessly
  const c = document.createElement('canvas'); c.width = W; c.height = H;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
  const hx = (cx, cy) => {
    g.beginPath();
    for (let k = 0; k < 6; k++) { const a = (k / 6) * Math.PI * 2; const x = cx + Math.cos(a) * r * 0.93, y = cy + Math.sin(a) * r * 0.93; k ? g.lineTo(x, y) : g.moveTo(x, y); }
    g.closePath();
    const gr = g.createRadialGradient(cx, cy, 0, cx, cy, r);
    gr.addColorStop(0, 'rgba(40,40,40,1)'); gr.addColorStop(0.75, 'rgba(90,90,90,1)'); gr.addColorStop(1, 'rgba(170,170,170,1)');
    g.fillStyle = gr; g.fill();
    g.strokeStyle = '#fff'; g.lineWidth = 3; g.stroke();
  };
  for (let col = -1; col <= 4; col++) for (let row = -1; row <= 2; row++) hx(col * r * 1.5, row * sh + (col & 1 ? sh / 2 : 0));
  HEX = new THREE.CanvasTexture(c);
  HEX.wrapS = HEX.wrapT = THREE.RepeatWrapping; HEX.userData.shared = true;
  return HEX;
}
let SHELL_GEO = null;
/** Ellipsoid hex shield: returns mesh with material.uniforms {uOpacity, uTime, uHit}. */
export function makeShieldShell(color = 0x4aa0ff) {
  SHELL_GEO ||= (() => { const g = new THREE.SphereGeometry(1, 48, 28); g.userData.shared = true; return g; })();
  const mat = new THREE.ShaderMaterial({
    uniforms: { uMap: { value: hexTexture() }, uColor: { value: new THREE.Color(color) }, uOpacity: { value: 0 }, uTime: { value: 0 }, uHit: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vY;
      void main(){ vUv = uv; vY = position.y; vec4 mv = modelViewMatrix * vec4(position,1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform sampler2D uMap; uniform vec3 uColor; uniform float uOpacity; uniform float uTime; uniform float uHit;
      varying vec3 vN; varying vec3 vV; varying vec2 vUv; varying float vY;
      void main(){
        float fr = pow(1.0 - abs(dot(normalize(vN), normalize(vV))), 2.2);
        vec2 uv = vec2(vUv.x * 10.0, vUv.y * 6.0);
        float h = texture2D(uMap, uv).r;
        float scan = 0.5 + 0.5 * sin(vY * 6.0 - uTime * 3.0);
        float sweep = smoothstep(0.92, 1.0, sin(vY * 1.3 - uTime * 1.7));
        float a = (fr * 0.85 + h * (0.12 + fr * 0.9) * (0.6 + 0.4 * scan) + sweep * h * 0.6 + uHit * h) * uOpacity;
        gl_FragColor = vec4(uColor * a * 1.6, a);
      }`,
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
  });
  const m = new THREE.Mesh(SHELL_GEO, mat);
  m.userData.ownMat = true; m.visible = false; m.renderOrder = 6; m.frustumCulled = false;
  return m;
}

// ---------------------------------------------------------------- instanced pistons
const PIST = new Map();
function bakeGeo(fn) {
  const tmp = new THREE.Group(); const P = new Parts(2); fn(P); P.build(tmp);
  const g = tmp.children[0].geometry; g.userData.shared = true; return g;
}
/** Shared sleeve/rod geometries for a piston of radius r: sleeve and rod both along +Y from their anchor. */
function pistonGeos(key, r, len, rodLen, col, rodCol) {
  if (PIST.has(key)) return PIST.get(key);
  const sleeve = bakeGeo((P) => {
    P.add('metal', G.cyl(r, r, len, 14), { p: [0, len / 2, 0], c: col });
    P.add('metal', G.cyl(r * 1.25, r * 1.25, r * 0.6, 14), { p: [0, len - r * 0.3, 0], c: 0x1e2024 });
    P.add('metal', G.cyl(r * 1.15, r * 1.15, r * 0.5, 14), { p: [0, len * 0.35, 0], c: 0x1e2024 });
    P.add('metal', G.cyl(r * 1.35, r * 1.35, r * 2.2, 12), { r: [0, 0, Math.PI / 2], c: 0x55595e });
  });
  const rod = bakeGeo((P) => {
    P.add('metal', G.cyl(r * 0.55, r * 0.55, rodLen, 12), { p: [0, rodLen / 2, 0], c: rodCol, keepUV: true });
    P.add('metal', G.cyl(r * 1.1, r * 1.1, r * 2, 12), { r: [0, 0, Math.PI / 2], c: 0x55595e });
  });
  const out = { sleeve, rod };
  PIST.set(key, out);
  return out;
}
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _m = new THREE.Matrix4(), _inv = new THREE.Matrix4(), _one = new THREE.Vector3(1, 1, 1), _UP = new THREE.Vector3(0, 1, 0);
/**
 * Pistons between pairs of bones, drawn with two InstancedMeshes parented to `space`.
 * defs: [{ a: Object3D, pa: [x,y,z], b: Object3D, pb: [x,y,z] }]
 */
export class InstPistons {
  constructor(space, material, defs, { key = 'p', r = 0.12, len = 1, rodLen = 1, color = 0x30343a, rodColor = 0xc8ccd0 } = {}) {
    const g = pistonGeos(key, r, len, rodLen, color, rodColor);
    this.space = space; this.defs = defs.map((d) => ({ ...d, pa: new THREE.Vector3(...d.pa), pb: new THREE.Vector3(...d.pb) }));
    this.sleeves = new THREE.InstancedMesh(g.sleeve, material, defs.length);
    this.rods = new THREE.InstancedMesh(g.rod, material, defs.length);
    for (const m of [this.sleeves, this.rods]) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; space.add(m); }
  }
  /** Call after the hierarchy's world matrices are current. */
  update() {
    _inv.copy(this.space.matrixWorld).invert();
    for (let i = 0; i < this.defs.length; i++) {
      const d = this.defs[i];
      _a.copy(d.pa).applyMatrix4(d.a.matrixWorld).applyMatrix4(_inv);
      _b.copy(d.pb).applyMatrix4(d.b.matrixWorld).applyMatrix4(_inv);
      _d.subVectors(_b, _a); const l = _d.length(); if (l < 1e-5) continue; _d.divideScalar(l);
      _q.setFromUnitVectors(_UP, _d);
      this.sleeves.setMatrixAt(i, _m.compose(_a, _q, _one));
      _d.negate(); _q.setFromUnitVectors(_UP, _d);
      this.rods.setMatrixAt(i, _m.compose(_b, _q, _one));
    }
    this.sleeves.instanceMatrix.needsUpdate = true; this.rods.instanceMatrix.needsUpdate = true;
  }
}

/** Pivoted rotation: sets obj.quaternion from euler (x, 0, z) and offsets position so `pivot` stays fixed; adds `off`. */
const _e = new THREE.Euler();
export function pivotPose(obj, rx, rz, pivot, ox = 0, oy = 0, oz = 0) {
  _e.set(rx, 0, rz); obj.quaternion.setFromEuler(_e);
  _v.copy(pivot).applyQuaternion(obj.quaternion);
  obj.position.set(pivot.x - _v.x + ox, pivot.y - _v.y + oy, pivot.z - _v.z + oz);
}

export { clamp };
