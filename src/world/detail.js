// Ground detail: instanced grass clumps (wind sway in the vertex shader, distance
// fade), pebbles / small rocks and debris (photographic triplanar material),
// scattered over the lane floor in lane-distance chunks (frustum + distance
// culled). Densities follow q.grassDensity / q.detailDensity. Purely cosmetic:
// no colliders, no raycast proxies.
import * as THREE from 'three';
import { WORLD_TIME } from './worldMaterials.js';
import { pbrTerrainMaterial, pbrPropMaterial, THEME_SETS } from './pbr.js';
import { rng, fbm2 } from './noise.js';
import { mergeVertices, toCreasedNormals } from 'three/addons/utils/BufferGeometryUtils.js';

// per theme: grass (clumps per m^2 at density 1, colours, height range, where) and stones
const DETAIL = {
  canyon: { grass: { per: 0.16, base: 0x5a4a2a, tip: 0xb89a62, h: [0.25, 0.55], edgeOnly: 0.35, dry: true }, stones: { per: 0.5, size: [0.04, 0.22] } },
  ice: { grass: { per: 0.05, base: 0x4a4636, tip: 0x9a8e6a, h: [0.18, 0.4], edgeOnly: 0.7, dry: true }, stones: { per: 0.22, size: [0.05, 0.25] } },
  concrete: { grass: { per: 1.4, base: 0x1e3a12, tip: 0x6a9a3a, h: [0.3, 0.75], edgeOnly: 0.22 }, stones: { per: 0.28, size: [0.05, 0.25] } },
  city: { grass: { per: 0.05, base: 0x24341a, tip: 0x5a7a30, h: [0.12, 0.3], edgeOnly: 0.85 }, stones: { per: 0.3, size: [0.03, 0.14], debris: 'concrete' } },
  industrial: { grass: null, stones: { per: 0.35, size: [0.03, 0.16], debris: 'rust' } },
};

const CHUNK = 28;          // metres of lane per instanced chunk
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _s = new THREE.Vector3(), _p = new THREE.Vector3(), _e = new THREE.Euler();
const _c = new THREE.Color(), _c2 = new THREE.Color();

/** One grass clump: 7 curved tapered blades, base at y=0, normals bent upward (soft canopy lighting). */
function grassClumpGeo(R) {
  const P = [], N = [], C = [], I = [];
  const blades = 7, segs = 4;
  for (let b = 0; b < blades; b++) {
    const a = (b / blades) * Math.PI * 2 + R() * 0.8;
    const r0 = 0.03 + R() * 0.07;
    const ox = Math.cos(a) * r0, oz = Math.sin(a) * r0;
    const lean = 0.15 + R() * 0.35, h = 0.65 + R() * 0.35, w = 0.022 + R() * 0.014;
    const face = a + Math.PI / 2 + (R() - 0.5) * 0.8;
    const fx = Math.cos(face), fz = Math.sin(face);
    const base = P.length / 3;
    for (let i = 0; i <= segs; i++) {
      const t = i / segs;
      const y = t * h, bend = lean * t * t;
      const cx = ox + Math.cos(a) * bend, cz = oz + Math.sin(a) * bend;
      const ww = w * (1 - t * 0.92);
      P.push(cx - fx * ww, y, cz - fz * ww, cx + fx * ww, y, cz + fz * ww);
      const nx = Math.cos(a) * 0.35, nz = Math.sin(a) * 0.35;
      N.push(nx, 1, nz, nx, 1, nz);
      C.push(t, t);
    }
    for (let i = 0; i < segs; i++) {
      const k = base + i * 2;
      I.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  const n = new THREE.Float32BufferAttribute(N, 3); g.setAttribute('normal', n);
  g.normalizeNormals();
  g.setAttribute('aT', new THREE.Float32BufferAttribute(C, 1));
  g.setIndex(I);
  return g;
}

function grassMaterial(cfg) {
  const m = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82, metalness: 0, side: THREE.DoubleSide });
  const u = {
    uTime: WORLD_TIME, uBase: { value: new THREE.Color(cfg.base) }, uTip: { value: new THREE.Color(cfg.tip) },
    uFade: { value: 45 }, uWind: { value: new THREE.Vector2(0.8, 0.6) },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aT;\nuniform float uTime, uFade; uniform vec2 uWind; uniform vec3 uBase, uTip;\nvarying float vT; varying vec3 vGrass;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>
  vT = aT;
  vGrass = mix(uBase, uTip, aT);
  #ifdef USE_INSTANCING
    vec3 ip = (modelMatrix * instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xyz;
    mat3 gIm = mat3(instanceMatrix);
    float s2 = max(dot(gIm[0], gIm[0]), 1e-4);
    float ph = uTime * 1.9 + ip.x * 0.31 + ip.z * 0.23;
    float gust = 0.55 + 0.45 * sin(uTime * 0.37 + ip.x * 0.021 + ip.z * 0.017);
    float sway = (sin(ph) * 0.6 + sin(ph * 2.3 + 1.7) * 0.25) * gust;
    vec3 wl = transpose(gIm) * vec3(uWind.x, 0.0, uWind.y) / s2;
    transformed += wl * sway * 0.22 * aT * aT * (1.0 + 0.6 * gust);
    float dist = length(ip - cameraPosition);
    transformed *= 1.0 - smoothstep(uFade * 0.7, uFade, dist);
  #endif`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying float vT; varying vec3 vGrass;')
      .replace('#include <map_fragment>', `#include <map_fragment>
  diffuseColor.rgb *= vGrass;
  #ifdef USE_INSTANCING_COLOR
  #endif`)
      .replace('#include <aomap_fragment>', `#include <aomap_fragment>
  reflectedLight.indirectDiffuse *= mix(0.35, 1.0, vT);
  reflectedLight.directDiffuse *= mix(0.55, 1.0, vT);
  // cheap back-lit translucency at the tips
  reflectedLight.directDiffuse += vGrass * vT * 0.25 * reflectedLight.indirectDiffuse;`);
  };
  m.customProgramCacheKey = () => 'wgrass';
  m.userData.uniforms = u;
  return m;
}

/** Small irregular stone (displaced icosahedron), unit size. */
function stoneGeo(seed) {
  const R = rng(`stone${seed}`);
  // welded first: the per-vertex jitter below otherwise tears the unwelded icosahedron into cracked facets
  let g = new THREE.IcosahedronGeometry(1, 1);
  g.deleteAttribute('normal'); g.deleteAttribute('uv');
  g = mergeVertices(g);
  const p = g.attributes.position;
  const sq = 0.45 + R() * 0.3;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 0.78 + fbm2(x * 1.7 + seed, z * 1.7 + y * 1.3, 2, seed) * 0.45;
    p.setXYZ(i, x * k, Math.max(-0.3, y * k * sq), z * k * (0.8 + R() * 0.3));
  }
  return toCreasedNormals(g, THREE.MathUtils.degToRad(50));
}

/** Small debris chunk (bent box). */
function debrisGeo(seed) {
  const R = rng(`deb${seed}`);
  const g = new THREE.BoxGeometry(1, 0.35 + R() * 0.4, 0.6 + R() * 0.6, 2, 1, 2);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) p.setY(i, p.getY(i) + Math.sin(p.getX(i) * 2.1 + seed) * 0.08);
  g.translate(0, 0.12, 0);
  g.computeVertexNormals();
  return g;
}

export function buildDetail(W, { q = {}, style, raster = null } = {}) {
  const cfg = DETAIL[style.id];
  if (!cfg) return null;
  const gd = q.grassDensity ?? 0.8, dd = q.detailDensity ?? 0.85;
  const lane = W.lane, R = rng(`detail-${W.mapDef.id}`);
  const group = new THREE.Group();
  group.name = 'groundDetail';
  const owned = [];
  const chunks = [];
  const s = { pos: new THREE.Vector3(), dir: new THREE.Vector3(), right: new THREE.Vector3(), width: 0 };
  const L = lane.length;
  const blocked = (x, z, r) => { _p.set(x, 0, z); const ox = _p.x, oz = _p.z; W.C.resolve(_p, r); return _p.x !== ox || _p.z !== oz; };
  const gateNear = (d) => W.chokepoints.some((cp) => Math.abs(d - cp.dist) < 1.6);
  const fadeDist = q.name === 'ultra' ? 70 : q.name === 'high' ? 50 : 32;

  // ---- grass
  let grassMat = null, grassGeo = null;
  if (cfg.grass && gd > 0.01) {
    const gc = cfg.grass;
    grassGeo = grassClumpGeo(R); owned.push(grassGeo);
    grassMat = grassMaterial(gc); grassMat.userData.uniforms.uFade.value = fadeDist; owned.push(grassMat);
    const per = gc.per * gd;
    for (let d0 = 0; d0 < L; d0 += CHUNK) {
      const items = [];
      for (let d = d0; d < Math.min(L, d0 + CHUNK); d += 1) {
        lane.sample(d, s);
        const hw = s.width / 2;
        const n = per * (hw * 2);
        let k = Math.floor(n) + (R() < n % 1 ? 1 : 0);
        while (k-- > 0) {
          const t = R() * 2 - 1;
          const al = Math.abs(t);
          // clumpy distribution: macro noise + preference for the lane edges
          const x0 = s.pos.x + s.right.x * t * hw, z0 = s.pos.z + s.right.z * t * hw;
          const patch = fbm2(x0 * 0.09, z0 * 0.09, 3, 7);
          const edge = THREE.MathUtils.smoothstep(al, gc.edgeOnly, Math.min(1, gc.edgeOnly + 0.35));
          if (R() > edge * THREE.MathUtils.smoothstep(patch, 0.32, 0.6) * 1.6) continue;
          const x = x0 + (R() - 0.5), z = z0 + (R() - 0.5);
          if (gateNear(d) || blocked(x, z, 0.15) || W.field.e(x, z) > -0.25) continue;
          items.push([x, z]);
        }
      }
      if (!items.length) continue;
      const mesh = new THREE.InstancedMesh(grassGeo, grassMat, items.length);
      items.forEach(([x, z], i) => {
        const h = gc.h[0] + R() * (gc.h[1] - gc.h[0]);
        _q.setFromEuler(_e.set((R() - 0.5) * 0.25, R() * Math.PI * 2, (R() - 0.5) * 0.25));
        _m.compose(_p.set(x, 0, z), _q, _s.set(h * (0.8 + R() * 0.5), h, h * (0.8 + R() * 0.5)));
        mesh.setMatrixAt(i, _m);
        const v = R();
        _c.setRGB(0.82 + v * 0.3, 0.85 + v * 0.25, 0.8 + R() * 0.2);
        if (gc.dry && R() < 0.35) _c.multiply(_c2.setRGB(1.15, 1.0, 0.75));
        mesh.setColorAt(i, _c);
      });
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
      mesh.receiveShadow = true;
      mesh.castShadow = false;
      mesh.matrixAutoUpdate = false;
      mesh.name = 'grass';
      group.add(mesh);
      chunks.push({ mesh, center: mesh.boundingSphere.center.clone(), radius: mesh.boundingSphere.radius, kind: 'grass' });
    }
  }

  // ---- stones / debris
  if (cfg.stones && dd > 0.01) {
    const sc = cfg.stones;
    let mat = null;
    if (sc.debris === 'concrete') mat = pbrPropMaterial('concrete_wall_008', { tint: 0x9a968e });
    else if (sc.debris === 'rust') mat = pbrPropMaterial('rust_coarse_01', { metalness: 0.5 });
    else { const rs = THEME_SETS.rock[style.id] || THEME_SETS.rock.canyon; mat = pbrTerrainMaterial({ side: rs[0], top: rs[1], topMin: 0.7, topMax: 0.9, vertexColors: false, macro: 0.2 }); }
    if (!mat) mat = new THREE.MeshStandardMaterial({ color: 0x777068, roughness: 0.9 });
    owned.push(mat);
    const geos = [0, 1, 2].map((i) => (sc.debris ? debrisGeo(i + 3) : stoneGeo(i + 1)));
    owned.push(...geos);
    const per = sc.per * dd;
    for (let d0 = 0; d0 < L; d0 += CHUNK) {
      const lists = geos.map(() => []);
      for (let d = d0; d < Math.min(L, d0 + CHUNK); d += 1) {
        lane.sample(d, s);
        const hw = s.width / 2;
        const n = per * hw * 2;
        let k = Math.floor(n) + (R() < n % 1 ? 1 : 0);
        while (k-- > 0) {
          const t = R() * 2 - 1;
          // more stones toward the walls (rockfall), fewer on the trodden centre
          if (R() > 0.25 + 0.75 * Math.abs(t) ** 1.5) continue;
          const x = s.pos.x + s.right.x * t * hw + (R() - 0.5), z = s.pos.z + s.right.z * t * hw + (R() - 0.5);
          if (W.field.e(x, z) > -0.15 || blocked(x, z, 0.1)) continue;
          lists[Math.floor(R() * geos.length)].push([x, z]);
        }
      }
      geos.forEach((g, gi) => {
        const items = lists[gi];
        if (!items.length) return;
        const mesh = new THREE.InstancedMesh(g, mat, items.length);
        items.forEach(([x, z], i) => {
          const sz = sc.size[0] + (sc.size[1] - sc.size[0]) * R() ** 2.2;
          _q.setFromEuler(_e.set((R() - 0.5) * 0.6, R() * Math.PI * 2, (R() - 0.5) * 0.6));
          _m.compose(_p.set(x, sz * 0.05, z), _q, _s.set(sz * (0.8 + R() * 0.5), sz, sz * (0.8 + R() * 0.5)));
          mesh.setMatrixAt(i, _m);
        });
        mesh.instanceMatrix.needsUpdate = true;
        mesh.computeBoundingSphere();
        mesh.receiveShadow = true;
        mesh.castShadow = q.name === 'ultra';
        mesh.matrixAutoUpdate = false;
        mesh.name = 'stones';
        group.add(mesh);
        chunks.push({ mesh, center: mesh.boundingSphere.center.clone(), radius: mesh.boundingSphere.radius, kind: 'stones' });
      });
    }
  }
  if (!chunks.length) { for (const o of owned) o.dispose(); return null; }
  let grassFar = fadeDist, stoneFar = fadeDist * 1.6;
  return {
    object: group,
    update(camera) {
      if (!camera) return;
      const cp = camera.position;
      for (const c of chunks) {
        const far = c.kind === 'grass' ? grassFar : stoneFar;
        c.mesh.visible = c.center.distanceTo(cp) - c.radius < far;
      }
    },
    setDensity(nq) {
      // densities are baked at build time; only the view distances follow live quality changes
      const f = nq?.name === 'ultra' ? 70 : nq?.name === 'high' ? 50 : 32;
      grassFar = f; stoneFar = f * 1.6;
      if (grassMat) grassMat.userData.uniforms.uFade.value = f;
    },
    dispose() {
      for (const c of chunks) c.mesh.dispose?.();
      for (const o of owned) o.dispose();
    },
  };
}
