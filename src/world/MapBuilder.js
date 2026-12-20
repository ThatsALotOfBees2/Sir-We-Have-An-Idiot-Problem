// World builder (programmer-art version): flat ground, box walls along the lane
// edges, sky colour, fog, sun. Contract: ARCHITECTURE.md "world/MapBuilder.js".
import * as THREE from 'three';
import { LanePath } from './path.js';
import { seeded } from '../core/utils.js';

const GROUND_COLORS = { sand: 0xc9a06a, snow: 0xe8eef4, asphalt: 0x2a2a30, metal: 0x4a4440, grass: 0x4f7a3a };
const WALL_COLORS = { canyon: 0x9a5a36, ice: 0xa8c4dc, city: 0x3a3450, industrial: 0x5a4a40, concrete: 0x8a8c84 };

export async function buildWorld(mapDef, scene, { quality = {} } = {}) {
  const lane = new LanePath(mapDef);
  const th = mapDef.theme;
  const group = new THREE.Group();
  group.name = 'world';
  scene.add(group);
  scene.background = new THREE.Color(th.sky[1]);
  scene.fog = new THREE.Fog(th.fog, th.fogNear, th.fogFar);

  const hemi = new THREE.HemisphereLight(th.ambient.sky, th.ambient.ground, th.ambient.intensity);
  group.add(hemi);
  const sun = new THREE.DirectionalLight(th.sun.color, th.sun.intensity);
  const el = THREE.MathUtils.degToRad(th.sun.elevation), az = THREE.MathUtils.degToRad(th.sun.azimuth);
  const sunDir = new THREE.Vector3(Math.cos(el) * Math.sin(az), Math.sin(el), Math.cos(el) * Math.cos(az));
  sun.castShadow = !!quality.shadows;
  sun.shadow.mapSize.set(quality.shadowSize || 1024, quality.shadowSize || 1024);
  Object.assign(sun.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, near: 1, far: 200 });
  sun.shadow.bias = -0.0005;
  group.add(sun, sun.target);

  // ground
  const center = new THREE.Vector3();
  lane.pts.forEach((p) => center.add(p));
  center.divideScalar(lane.pts.length);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), new THREE.MeshStandardMaterial({ color: GROUND_COLORS[th.ground] || 0x777777, roughness: 0.95 }));
  ground.rotation.x = -Math.PI / 2;
  ground.position.set(center.x, 0, center.z);
  ground.receiveShadow = true;
  group.add(ground);

  // lane floor strip (slightly different tone so the path reads)
  const { left, right } = lane.edges(0);
  const pos = [];
  for (let i = 0; i < left.length - 1; i++) {
    const a = left[i], b = right[i], c = left[i + 1], d = right[i + 1];
    pos.push(a.x, 0.01, a.z, c.x, 0.01, c.z, b.x, 0.01, b.z, b.x, 0.01, b.z, c.x, 0.01, c.z, d.x, 0.01, d.z);
  }
  const laneGeo = new THREE.BufferGeometry();
  laneGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  laneGeo.computeVertexNormals();
  const laneColor = new THREE.Color(GROUND_COLORS[th.ground] || 0x777777).multiplyScalar(0.85);
  const laneMesh = new THREE.Mesh(laneGeo, new THREE.MeshStandardMaterial({ color: laneColor, roughness: 0.9, side: THREE.DoubleSide }));
  laneMesh.receiveShadow = true;
  group.add(laneMesh);

  // walls: box segments along both edges
  const wallMat = new THREE.MeshStandardMaterial({ color: WALL_COLORS[th.walls] || 0x888888, roughness: 0.85, flatShading: true });
  const solids = [ground];
  const rng = seeded(mapDef.id);
  for (const edge of [left, right]) {
    for (let i = 0; i < edge.length - 1; i += 2) {
      const a = edge[i], b = edge[Math.min(edge.length - 1, i + 2)];
      const len = a.distanceTo(b);
      if (len < 0.1) continue;
      const h = 7 + rng() * 6;
      const m = new THREE.Mesh(new THREE.BoxGeometry(3, h, len + 0.8), wallMat);
      m.position.set((a.x + b.x) / 2, h / 2, (a.z + b.z) / 2);
      m.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
      // push box outward by half its thickness
      const out = new THREE.Vector3(b.z - a.z, 0, -(b.x - a.x)).normalize();
      const mid = lane.project(m.position);
      if (Math.sign(mid.lateral) !== Math.sign(out.dot(lane.sample(mid.dist).right))) out.negate();
      m.position.addScaledVector(out, 1.5);
      m.castShadow = m.receiveShadow = true;
      group.add(m);
      solids.push(m);
    }
  }
  // end caps
  for (const [d, dirSign] of [[0, -1], [lane.length, 1]]) {
    const s = lane.sample(d);
    const m = new THREE.Mesh(new THREE.BoxGeometry(s.width + 8, 10, 3), wallMat);
    m.position.copy(s.pos).addScaledVector(s.dir, dirSign * 2).setY(5);
    m.rotation.y = Math.atan2(s.dir.x, s.dir.z);
    group.add(m); solids.push(m);
  }

  // a few cover crates inside wide sections (programmer art)
  const crateMat = new THREE.MeshStandardMaterial({ color: 0x6a5a3a, roughness: 0.8 });
  const crates = [];
  for (let d = 20; d < lane.length - 20; d += 14) {
    const w = lane.widthAt(d);
    if (w < 20 || rng() < 0.4) continue;
    const lat = (rng() < 0.5 ? -1 : 1) * (w / 2 - 2 - rng() * 3);
    const p = lane.pointAt(d, lat);
    const sz = 1.2 + rng() * 0.6;
    const m = new THREE.Mesh(new THREE.BoxGeometry(sz, sz, sz), crateMat);
    m.position.set(p.x, sz / 2, p.z);
    m.rotation.y = rng() * Math.PI;
    m.castShadow = m.receiveShadow = true;
    group.add(m); solids.push(m);
    crates.push({ pos: m.position, r: sz * 0.72, top: sz });
  }

  const chokepoints = lane.buildChokepoints();
  const spawnS = lane.sample(2);
  const raycaster = new THREE.Raycaster();
  const tmpP = new THREE.Vector3();

  const world = {
    group, sun, hemi, lane,
    nodes: lane.nodes, path: lane.pts, pathLength: lane.length,
    samplePath: (d, out) => lane.sample(d, out),
    projectToPath: (p, hint) => lane.project(p, hint),
    spawn: { position: spawnS.pos.clone(), dir: spawnS.dir.clone() },
    chokepoints,
    collide(p, radius = 0.4) {
      const pr = lane.project(p, p.userData_hint);
      const d = Math.max(1, Math.min(lane.length - 1, pr.dist));
      const half = pr.width / 2 - radius;
      const lat = Math.max(-half, Math.min(half, pr.lateral));
      if (lat !== pr.lateral || d !== pr.dist) {
        lane.pointAt(d, lat, tmpP);
        p.x = tmpP.x; p.z = tmpP.z;
      }
      for (const c of crates) {
        const dx = p.x - c.pos.x, dz = p.z - c.pos.z;
        const dd = Math.hypot(dx, dz), min = c.r + radius;
        if (dd < min && dd > 1e-4 && p.y < c.top - 0.3) { p.x = c.pos.x + (dx / dd) * min; p.z = c.pos.z + (dz / dd) * min; }
      }
    },
    groundHeight(x, z) {
      for (const c of crates) if (Math.hypot(x - c.pos.x, z - c.pos.z) < c.r * 0.9) return c.top;
      return 0;
    },
    raycast(origin, dir, maxDist) {
      raycaster.set(origin, dir); raycaster.far = maxDist;
      const h = raycaster.intersectObjects(solids, false)[0];
      if (!h) return null;
      const n = h.face ? h.face.normal.clone().transformDirection(h.object.matrixWorld) : new THREE.Vector3(0, 1, 0);
      return { distance: h.distance, point: h.point, normal: n, object: h.object };
    },
    isInsideLane(p) { const pr = lane.project(p); return Math.abs(pr.lateral) <= pr.width / 2; },
    update(dt, camera) {
      if (camera) {
        sun.position.copy(camera.position).addScaledVector(sunDir, 80);
        sun.target.position.copy(camera.position);
      }
    },
    dispose() {
      scene.remove(group);
      group.traverse((o) => { o.geometry?.dispose?.(); o.material?.dispose?.(); });
      scene.fog = null; scene.background = null;
    },
  };
  return world;
}
