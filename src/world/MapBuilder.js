// World builder: themed terrain, lane walls with real silhouette, backdrop,
// props, sky + PBR environment, fog, lights, weather, spawn & base areas,
// collision and raycast proxies. Contract: ARCHITECTURE.md "world/MapBuilder.js".
//
// Structure (all under src/world/):
//   MapBuilder.js      orchestration + the World object (collision / raycast / update)
//   path.js            LanePath math (shared)
//   terrain.js         edge distance field, outline, cliff strips, floor, far terrain
//   themes/*.js        one builder per theme.walls (canyon, ice, city, industrial, concrete)
//   propLib.js         procedural prop kinds        scatter.js  prop placement
//   areas.js           robot spawn area + base       sky.js      sky dome + environment
//   weather.js         GPU weather + light pool       batch.js    merging, proxies, colliders
//   textures.js / worldMaterials.js / matLib.js       procedural textures and materials
import * as THREE from 'three';
import { LanePath } from './path.js';
import { rng, hash } from './noise.js';
import { EdgeField, laneOutline, buildFloor } from './terrain.js';
import { Batcher, ProxySet, Colliders } from './batch.js';
import { makeMaterials, neonAllMat, paintAllMat } from './matLib.js';
import { floorMaterial, glowAllMat, WORLD_TIME } from './worldMaterials.js';
import { createSkyMaterial, createSkyDome, buildEnvironment } from './sky.js';
import { createWeather, createLightPool } from './weather.js';
import { buildPropKinds, T, box, cyl, merge } from './propLib.js';
import { scatterProps } from './scatter.js';
import { buildSpawnArea, buildBaseArea } from './areas.js';
import { disposeObject } from '../core/utils.js';
import { PROP_FACTORIES } from '../models/props.js';
import canyon from './themes/canyon.js';
import ice from './themes/ice.js';
import city from './themes/city.js';
import industrial from './themes/industrial.js';
import concrete from './themes/dam.js';

export const THEMES = { canyon, ice, city, industrial, concrete };

const UP = new THREE.Vector3(0, 1, 0);

export async function buildWorld(mapDef, scene, { renderer = null, quality = {}, camera = null } = {}) {
  const lane = new LanePath(mapDef);
  const th = mapDef.theme;
  const style = THEMES[th.walls] || canyon;
  const group = new THREE.Group();
  group.name = 'world';
  scene.add(group);
  const prevEnv = scene.environment, prevBg = scene.background, prevEnvI = scene.environmentIntensity;

  // ---- sky, fog, environment
  const skyMat = createSkyMaterial(th, style.sky);
  const sky = createSkyDome(skyMat);
  group.add(sky);
  scene.background = null;
  scene.fog = new THREE.Fog(th.fog, th.fogNear * (style.fogNearScale ?? 1), th.fogFar * (style.fogFarScale ?? 1));
  let envRT = null;
  try { envRT = buildEnvironment(renderer, skyMat, style.envExtras ? style.envExtras(th) : []); } catch (e) { console.warn('[world] env failed', e); }
  if (envRT) { scene.environment = envRT.texture; scene.environmentIntensity = style.envIntensity ?? 0.8; }

  // ---- lights
  const hemi = new THREE.HemisphereLight(th.ambient.sky, th.ambient.ground, th.ambient.intensity * (style.hemiScale ?? 0.6));
  group.add(hemi);
  const sun = new THREE.DirectionalLight(th.sun.color, th.sun.intensity * (style.sunScale ?? 1));
  const sunDir = skyMat.userData.sunDir.clone();
  sun.castShadow = !!quality.shadows;
  sun.shadow.mapSize.set(quality.shadowSize || 1024, quality.shadowSize || 1024);
  Object.assign(sun.shadow.camera, { left: -45, right: 45, top: 45, bottom: -45, near: 1, far: 260 });
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.03;
  group.add(sun, sun.target);

  // ---- builder context
  const chokepoints = lane.buildChokepoints();
  const caps = style.caps || { start: 10, end: 8 };
  const W = {
    lane, mapDef, th, style, group, scene, renderer, chokepoints, caps,
    rng: rng(`world-${mapDef.id}`), seed: hash(mapDef.id) % 1000,
    field: new EdgeField(lane, { extStart: caps.start, extEnd: caps.end }),
    B: null, P: new ProxySet(28), C: new Colliders(4),
    anchors: [], animated: [], owned: [], terrainHeight: null,
    startClear: 16, baseStart: chokepoints[chokepoints.length - 1].dist + 7,
    propFactories: PROP_FACTORIES,
  };
  W.outline = laneOutline(lane, { capStart: caps.start, capEnd: caps.end });
  W.M = makeMaterials(style);
  W.B = new Batcher(110, { farCell: 280, tintMats: { glow: W.M.register('glowAll', glowAllMat()), neon: W.M.register('neonAll', neonAllMat()), paint: W.M.register('paintAll', paintAllMat()) } });
  W.kit = {
    lampBracket: merge([T(box(0.12, 0.12, 1.2), 0, 0, 0.5), T(cyl(0.05, 0.05, 0.6, 6), 0, -0.3, 1.0), T(cyl(0.22, 0.3, 0.25, 10, true), 0, -0.55, 1.0)]),
    lampBulb: T(new THREE.SphereGeometry(0.13, 10, 8), 0, -0.62, 1.0),
    post: T(cyl(0.05, 0.05, 1.05, 6), 0, -0.525, 0),
    railPost: T(cyl(0.04, 0.04, 1.05, 5), 0, 0.525, 0),
  };
  // flip the lamp kit so it hangs toward +Z (inward)
  

  // ---- lane floor
  const floorGeo = buildFloor(lane, { capStart: caps.start, capEnd: caps.end, tile: style.floorTile || 8 });
  const floorMat = floorMaterial(style.floor || th.ground, chokepoints.map((c) => c.dist));
  W.M.register('floor', floorMat);
  const floor = new THREE.Mesh(floorGeo, floorMat);
  floor.receiveShadow = true;
  floor.matrixAutoUpdate = false;
  floor.name = 'floor';
  group.add(floor);
  W.owned.push(floorGeo);

  // ---- theme: walls, backdrop, landmarks
  style.build(W);

  // ---- spawn + base
  buildSpawnArea(W, { tint: style.spawnTint ?? 0xff3020 });
  buildBaseArea(W, { accent: style.baseAccent ?? 0x4dd17a });

  // ---- props
  const kinds = {};
  const lib = buildPropKinds(W.M, th.walls);
  const weights = { ...(style.props || {}) };
  for (const k of th.props || []) if (!(k in weights)) weights[k] = 1;
  for (const k of Object.keys(weights)) if (lib[k]) kinds[k] = lib[k]();
  if (style.extraKinds) for (const k of style.extraKinds) if (lib[k] && !kinds[k]) kinds[k] = lib[k]();
  W.kinds = kinds;
  scatterProps(W, kinds, weights, style.scatter || {});
  style.after?.(W);

  // ---- merge static geometry
  W.B.build(group, { shadows: !!quality.shadows });
  const proxies = W.P.build();
  for (const g of Object.values(W.kit)) g.dispose();
  for (const def of Object.values(kinds)) for (const v of def.variants) for (const p of v) p.g.dispose();

  // ---- weather + light pool
  const pixelScale = (renderer ? renderer.getDrawingBufferSize(new THREE.Vector2()).y : 720) * 0.6;
  const weatherKind = style.weather || th.weather;
  const weather = createWeather(weatherKind, { pixelScale, density: quality.shadows ? 1 : 0.5 });
  if (weather) group.add(weather.object);
  const pool = createLightPool(group, W.anchors, quality.shadows ? 6 : 3);

  // ---- gameplay queries
  const spawnS = lane.sample(2);
  const raycaster = new THREE.Raycaster();
  const tmpP = new THREE.Vector3();
  const hits = [];
  const C = W.C;
  let time = 0;

  const world = {
    group, sun, hemi, lane,
    nodes: lane.nodes, path: lane.pts, pathLength: lane.length,
    samplePath: (d, out) => lane.sample(d, out),
    projectToPath: (p, hint) => lane.project(p, hint),
    spawn: { position: spawnS.pos.clone(), dir: spawnS.dir.clone() },
    chokepoints,
    /** Added: 2D colliders (circles/boxes) of solid props, for debugging/AI. */
    colliders: C,
    /** Added: metres outside the lane edge at (x,z) (negative = inside the lane). */
    edgeDistance: (x, z) => W.field.e(x, z),
    theme: style.id,
    collide(p, radius = 0.4) {
      const clampLane = () => {
        const pr = lane.project(p);
        const d = Math.max(1, Math.min(lane.length - 1, pr.dist));
        const half = pr.width / 2 - radius;
        const lat = Math.max(-half, Math.min(half, pr.lateral));
        if (lat !== pr.lateral || d !== pr.dist) { lane.pointAt(d, lat, tmpP); p.x = tmpP.x; p.z = tmpP.z; }
      };
      clampLane();
      const ox = p.x, oz = p.z;
      C.resolve(p, radius);
      if (p.x !== ox || p.z !== oz) clampLane();
    },
    groundHeight(x, z) { return C.height(x, z); },
    raycast(origin, dir, maxDist) {
      let best = null;
      if (dir.y < -1e-6 && origin.y >= 0) {
        const t = -origin.y / dir.y;
        if (t <= maxDist) best = { distance: t, point: origin.clone().addScaledVector(dir, t), normal: UP.clone(), object: floor };
      }
      raycaster.set(origin, dir);
      raycaster.near = 0; raycaster.far = best ? best.distance : maxDist;
      hits.length = 0;
      raycaster.intersectObjects(proxies, false, hits);
      if (hits.length) {
        const h = hits[0];
        const n = h.face ? h.face.normal.clone() : UP.clone();
        if (n.dot(dir) > 0) n.negate();
        best = { distance: h.distance, point: h.point, normal: n, object: h.object };
      }
      return best;
    },
    isInsideLane(p) { const pr = lane.project(p); return Math.abs(pr.lateral) <= pr.width / 2; },
    update(dt, cam) {
      time += dt;
      WORLD_TIME.value = time;
      const c = cam || camera;
      if (c) {
        sky.position.copy(c.position);
        sun.position.copy(c.position).addScaledVector(sunDir, 120);
        sun.target.position.copy(c.position);
        weather?.update(c);
      }
      pool.update(dt, c, time);
      for (const f of W.animated) f(dt, time);
    },
    dispose() {
      scene.remove(group);
      disposeObject(group);
      W.M.dispose();
      W.P.dispose();
      weather?.dispose();
      skyMat.dispose();
      envRT?.dispose();
      if (scene.environment === envRT?.texture) { scene.environment = prevEnv ?? null; scene.environmentIntensity = prevEnvI ?? 1; }
      scene.fog = null; scene.background = prevBg ?? null;
    },
  };
  world.update(0, camera);
  return world;
}
