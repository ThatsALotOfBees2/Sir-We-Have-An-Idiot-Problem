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
//   textures.js / worldMaterials.js / matLib.js       procedural textures and materials (fallbacks)
//   pbr.js             photographic PBR terrain / floor / prop materials (Poly Haven CC0 sets)
//   look.js            per-theme HDRI, exposure, grade, fog      skyvis.js  baked lane sky visibility
//   detail.js          instanced grass / pebbles / debris        tools/     build-time asset pipeline
//
// Assets (HDRIs, texture sets) are loaded before anything is built (core/assets.js); any
// failure falls back to the procedural sky / textures, so the world always builds.
import * as THREE from 'three';
import { LanePath } from './path.js';
import { rng, hash } from './noise.js';
import { EdgeField, laneOutline, buildFloor } from './terrain.js';
import { Batcher, ProxySet, Colliders } from './batch.js';
import { makeMaterials, neonAllMat, paintAllMat } from './matLib.js';
import { floorMaterial, glowAllMat, WORLD_TIME } from './worldMaterials.js';
import { createSkyMaterial, createSkyDome, buildEnvironment, createHdriSkyMaterial, buildHdriEnvironment } from './sky.js';
import { loadHDR, loadJSON, loadTexture, loadPBRSet, loadManifest, retain, release, setRenderer as assetsSetRenderer } from '../core/assets.js';
import { setActivePBR, setsForStyle } from './pbr.js';
import { LOOK, normalizeQuality } from './look.js';
import { HeightRaster, bakeFloorSky } from './skyvis.js';
import { buildDetail } from './detail.js';
import { createWeather, createLightPool } from './weather.js';
import { buildPropKinds, T, box, cyl, merge } from './propLib.js';
import { scatterProps } from './scatter.js';
import { buildSpawnArea, buildBaseArea } from './areas.js';
import { disposeObject } from '../core/utils.js';
import { PROP_FACTORIES } from '../models/props.js';
import { setSurfaceDirt } from '../models/materials.js';
import canyon from './themes/canyon.js';
import ice from './themes/ice.js';
import city from './themes/city.js';
import industrial from './themes/industrial.js';
import concrete from './themes/dam.js';

export const THEMES = { canyon, ice, city, industrial, concrete };

const UP = new THREE.Vector3(0, 1, 0);
const _fwd = new THREE.Vector3();
const _ctr = new THREE.Vector3();

/** Everything a theme needs from public/assets (null entries = fall back to procedural). */
async function loadWorldAssets(style, floorKind, q, renderer) {
  if (renderer) assetsSetRenderer(renderer);
  const look = LOOK[style.id] || LOOK.canyon;
  const hd = `hdri/${look.hdri}`;
  const res = q.texRes === '2k' ? '2k' : '1k';
  const skyRes = q.name === 'low' || q.name === 'medium' ? '2k' : '4k';
  const timeout = (p, ms) => Promise.race([p, new Promise((r) => setTimeout(() => r(null), ms))]);
  await timeout(loadManifest(), 8000);
  const ids = setsForStyle(style, floorKind);
  const [meta, env, sky, ...sets] = await timeout(Promise.all([
    loadJSON(`${hd}/sky.json`),
    loadHDR(`${hd}/env.hdr`, { float: true }),
    loadTexture(`${hd}/sky_${skyRes}.webp`, { srgb: true, repeat: true, mipmaps: false, anisotropy: 1 }),
    ...ids.map((id) => loadPBRSet(id, { res, anisotropy: q.anisotropy ?? 8 })),
  ]), 45000) || [];
  const map = {};
  ids.forEach((id, i) => { map[id] = sets[i] || null; });
  return { look, meta: meta || null, env: env || null, sky: sky || null, sets: map };
}

/** Optional preload hook for a loading screen (buildWorld awaits the same cached promises). */
export function preloadMapAssets(mapDef, quality = {}) {
  const style = THEMES[mapDef.theme.walls] || canyon;
  return loadWorldAssets(style, style.floor || mapDef.theme.ground, normalizeQuality(quality), null).catch(() => null);
}

export async function buildWorld(mapDef, scene, { renderer = null, quality = {}, camera = null } = {}) {
  const lane = new LanePath(mapDef);
  const th = mapDef.theme;
  const style = THEMES[th.walls] || canyon;
  let q = normalizeQuality(quality);
  const floorKind = style.floor || th.ground;
  const A = await loadWorldAssets(style, floorKind, q, renderer).catch((e) => { console.warn('[world] assets failed', e); return { look: LOOK[style.id] || LOOK.canyon, sets: {} }; });
  const look = A.look;
  const hdri = !!(A.meta && A.env && A.sky);
  const weatherKind = style.weather || th.weather;
  const wet = look.wet ?? (weatherKind === 'rain' ? 0.8 : 0);
  setActivePBR(A.sets, q, { wet });
  // dust / mud colour of the shared surface layer (props, robots, turrets) follows the ground
  if (look.dirt) setSurfaceDirt(new THREE.Color().setRGB(look.dirt[0], look.dirt[1], look.dirt[2], THREE.LinearSRGBColorSpace));
  const ownedSets = Object.values(A.sets).filter(Boolean);
  for (const st of ownedSets) retain(st);

  const group = new THREE.Group();
  group.name = 'world';
  scene.add(group);
  const prevEnv = scene.environment, prevBg = scene.background, prevEnvI = scene.environmentIntensity;
  const prevUD = { exposure: scene.userData.exposure, grade: scene.userData.grade, toneMapping: scene.userData.toneMapping };

  // ---- sky, fog, environment
  let skyMat, envRT = null;
  const fogColor = new THREE.Color(th.fog);
  if (hdri) {
    const m = A.meta;
    fogColor.setRGB(m.horizon[0], m.horizon[1], m.horizon[2], THREE.LinearSRGBColorSpace);
    const ft = look.fog?.tint; if (ft) fogColor.multiply(new THREE.Color().setRGB(ft[0], ft[1], ft[2], THREE.LinearSRGBColorSpace));
    fogColor.multiplyScalar(look.envMul ?? 1);
    skyMat = createHdriSkyMaterial(m, A.sky, { intensity: look.envMul ?? 1, fogColor, haze: look.haze ?? 0.3, drift: weatherKind === 'rain' ? 0.0004 : 0.00015, sunDisc: look.sunDisc ?? 1 });
    try { envRT = buildHdriEnvironment(renderer, A.env, { envRes: q.envRes ?? 256 }); } catch (e) { console.warn('[world] hdri env failed', e); }
    scene.userData.exposure = look.exposure ?? 1;
    scene.userData.toneMapping = look.toneMapping || 'agx';
    scene.userData.grade = { ...(look.grade || {}) };
  } else {
    skyMat = createSkyMaterial(th, style.sky);
    try { envRT = buildEnvironment(renderer, skyMat, style.envExtras ? style.envExtras(th) : []); } catch (e) { console.warn('[world] env failed', e); }
  }
  const sky = createSkyDome(skyMat);
  group.add(sky);
  scene.background = null;
  const fogNear = hdri ? look.fog.near : th.fogNear * (style.fogNearScale ?? 1);
  const fogFar = hdri ? look.fog.far : th.fogFar * (style.fogFarScale ?? 1);
  scene.fog = new THREE.Fog(fogColor, fogNear, fogFar);
  if (envRT) { scene.environment = envRT.texture; scene.environmentIntensity = hdri ? (look.envMul ?? 1) : (style.envIntensity ?? 0.8); }

  // ---- lights (sun matched to the HDRI's sun: direction, colour, illuminance)
  const hemi = new THREE.HemisphereLight(th.ambient.sky, th.ambient.ground, th.ambient.intensity * (style.hemiScale ?? 0.6));
  if (hdri) {
    // the image-based light already carries sky + ground bounce; keep a faint fill for materials without envMap
    const m = A.meta;
    hemi.color.setRGB(m.zenith[0], m.zenith[1], m.zenith[2], THREE.LinearSRGBColorSpace);
    hemi.groundColor.setRGB(m.ground[0], m.ground[1], m.ground[2], THREE.LinearSRGBColorSpace);
    hemi.intensity = 0.08;
  }
  group.add(hemi);
  const sun = new THREE.DirectionalLight(th.sun.color, th.sun.intensity * (style.sunScale ?? 1));
  if (hdri) {
    const m = A.meta;
    sun.color.setRGB(m.sunColor[0], m.sunColor[1], m.sunColor[2], THREE.LinearSRGBColorSpace);
    sun.intensity = m.sunIlluminance * (look.sunMul ?? 1);
  }
  const sunDir = skyMat.userData.sunDir.clone();
  sun.castShadow = !!q.shadows;
  sun.shadow.mapSize.set(q.shadowSize || 1024, q.shadowSize || 1024);
  sun.shadow.bias = -0.00006;
  sun.shadow.normalBias = 0.03;
  sun.shadow.radius = q.shadowSoft ? 2.5 : 1;
  const shadowCam = sun.shadow.camera;
  let shadowHalf = 45;
  const fitShadowBox = () => {
    const dist = Math.max(25, q.shadowDistance || 70);
    shadowHalf = dist * 0.62;
    Object.assign(shadowCam, { left: -shadowHalf, right: shadowHalf, top: shadowHalf, bottom: -shadowHalf, near: 1, far: 420 });
    shadowCam.updateProjectionMatrix();
    // normal offset ~ one shadow texel keeps acne away without detaching contact shadows
    sun.shadow.normalBias = Math.min(0.12, ((shadowHalf * 2) / (sun.shadow.mapSize.x || 1024)) * 1.3);
  };
  fitShadowBox();
  group.add(sun, sun.target);
  // light-space basis for texel snapping (stable, shimmer-free shadows while moving)
  const lZ = sunDir.clone().normalize();
  const lX = new THREE.Vector3(0, 1, 0).cross(lZ); if (lX.lengthSq() < 1e-6) lX.set(1, 0, 0); lX.normalize();
  const lY = lZ.clone().cross(lX).normalize();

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
  // light bounced off the (sunlit) walls into enclosed floor areas: wall albedo x wall irradiance / pi
  const bounceRad = new THREE.Color(0, 0, 0);
  if (hdri) {
    const bc = look.bounceColor || [0.4, 0.4, 0.4];
    const E = (A.meta.sunIlluminance * (look.sunMul ?? 1) * 0.35 + A.meta.skyIrradiance * (look.envMul ?? 1) * 0.5) / Math.PI;
    bounceRad.setRGB(bc[0] * E, bc[1] * E, bc[2] * E, THREE.LinearSRGBColorSpace);
  }
  const floorMat = floorMaterial(floorKind, chokepoints.map((c) => c.dist), { wet, bounce: hdri ? bounceRad : null });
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

  // ---- baked sky visibility on the lane floor (enclosed sections get less sky light)
  const raster = new HeightRaster(W.field, 2);
  try {
    raster.addMeshes(group.children.filter((o) => o.isMesh && o !== floor && o !== sky && o.name !== 'farTerrain'));
    bakeFloorSky(raster, floorGeo, { bounce: hdri ? 0 : (look.bounce ?? 0.28) });
  } catch (e) { console.warn('[world] sky visibility bake failed', e); }

  // ---- ground detail: instanced grass / pebbles / debris with wind (density from quality)
  let detail = null;
  try { detail = buildDetail(W, { q, style, floorKind, raster }); if (detail) group.add(detail.object); } catch (e) { console.warn('[world] detail failed', e); }

  // ---- weather + light pool
  const pixelScale = (renderer ? renderer.getDrawingBufferSize(new THREE.Vector2()).y : 720) * 0.6;
  const weather = createWeather(weatherKind, { pixelScale, density: q.particleScale ?? (q.shadows ? 1 : 0.5), sunDir, look: hdri ? A.meta : null });
  if (weather) group.add(weather.object);
  const pool = createLightPool(group, W.anchors, Math.max(1, Math.min(8, q.maxLights ?? (q.shadows ? 6 : 3))));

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
        // shadow box: centred ahead of the camera, snapped to shadow texels in light space
        c.getWorldDirection(_fwd); _fwd.y = 0;
        if (_fwd.lengthSq() < 1e-6) _fwd.set(0, 0, 1);
        _fwd.normalize();
        _ctr.copy(c.position).addScaledVector(_fwd, shadowHalf * 0.55);
        _ctr.y = Math.max(0, c.position.y - 2);
        const texel = (shadowHalf * 2) / (sun.shadow.mapSize.x || 1024);
        const px = Math.round(_ctr.dot(lX) / texel) * texel, py = Math.round(_ctr.dot(lY) / texel) * texel, pz = _ctr.dot(lZ);
        _ctr.copy(lX).multiplyScalar(px).addScaledVector(lY, py).addScaledVector(lZ, pz);
        sun.target.position.copy(_ctr);
        sun.position.copy(_ctr).addScaledVector(sunDir, 200);
        weather?.update(c, dt);
      }
      pool.update(dt, c, time);
      detail?.update(c, time);
      for (const f of W.animated) f(dt, time);
    },
    /** Quality changed at runtime (render pipeline 'quality:changed'): shadow distance / lights / densities. */
    setQuality(nq) {
      q = normalizeQuality(nq || {});
      sun.castShadow = !!q.shadows;
      sun.shadow.radius = q.shadowSoft ? 2.5 : 1;
      fitShadowBox();
      detail?.setDensity?.(q);
      weather?.setDensity?.(q.particleScale ?? 1);
    },
    /** Baked cosine-weighted sky visibility (0..1) at a world point, e.g. to darken ambient on actors. */
    skyVisibility(x, z, y = 0.5) { return raster.skyVisibility(x, y, z, { bounce: look.bounce ?? 0.28 }); },
    /** Photographic look in use: {hdri: bool, meta (sky.json) | null, look (look.js entry)}. */
    look: { hdri, meta: A.meta || null, look },
    dispose() {
      scene.remove(group);
      disposeObject(group);
      W.M.dispose();
      W.P.dispose();
      weather?.dispose();
      detail?.dispose();
      skyMat.dispose();
      envRT?.dispose();
      for (const st of ownedSets) release(st);
      setActivePBR({}, {});
      if (scene.environment === envRT?.texture) { scene.environment = prevEnv ?? null; scene.environmentIntensity = prevEnvI ?? 1; }
      scene.fog = null; scene.background = prevBg ?? null;
      if (hdri) { scene.userData.exposure = prevUD.exposure; scene.userData.grade = prevUD.grade; scene.userData.toneMapping = prevUD.toneMapping; }
    },
  };
  world.update(0, camera);
  return world;
}
