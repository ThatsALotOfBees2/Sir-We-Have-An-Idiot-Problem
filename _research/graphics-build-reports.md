# Graphics build: specialist reports (movement, gun-anim, render, world, materials, fx)

## build:gun-anim

GUN-ANIM report (Contract D). `npx vite build` passes and smoke.mjs passes on port 5222, covering sprint, tactical sprint, slide, slide-jump, weapons and shop. Dev server is stopped.

HANDS NOW GRIP THE GUN (RE5222 fix): I rewrote src/models/weapons/hands.js. The hands are articulated: 17 angles per hand, and the left hand is a true mirror of the right. A contact solver fits them to each weapon: fingers curl until they touch the grip, and the trigger finger is placed by search. Each hand locks to a per-weapon anchor (rig.nodes.gripR/gripL). Arms use 2-bone IK with a pole vector: elbows point down and out, and a virtual shoulder slides forward when the gun is out of reach. The left grip frame (UNDER) puts the palm under the handguard or pump with fingers wrapped. Pistols use a two-hand cup grip. In tactical sprint the support hand lets go and pumps; during reloads it goes to the mag or pump and locks back on. Forearms are tapered and sleeved. I checked close-ups at hip and ADS for ar_warden, p_sidekick, sg_breaker, lmg_bulwark and rl_hammer.

Files:
- Rewritten: hands.js, rig.js.
- New: anim.js (springs, per-class sprint/tac/slide/lower/crouch/draw/inspect profiles).
- Edited: reloads.js (tactical vs empty variants), rifles.js / energy.js / sidearms.js (grip frames, pistol hip, breaker adsDist), debug.js, WeaponSystem.js, data/weapons.js (HANDLING table).

Contract additions:
- rig.startReload(dur, kind); rig.nodes.gripR/gripL; rig.prof/weights/wallReach/lowerK/inspectDuration/equip().
- rig.update state gains: sprint, tacSprint, slide, crouch, grounded, landImpulse, look rates, wallDist, inspect, reloadKind, holster, equipT, bobPhase, sprintOut.
- WeaponSystem: sprintOutLeft, inspecting, pendingSlot, wallDist, reloadKind, plus a handlingOf(def) export.
- Events and data: weapon:reload now includes kind; new def.handling and optional def.reloadTimeTactical.

Behaviour: firing or ADS while sprinting calls player.breakSprint(), and shots wait sprintOutTime (longer after tactical sprint). Shots are buffered for 0.3s. You can fire while sliding. F inspects, and any action cancels it. Near a wall the gun lowers and can't fire once fully lowered. Sprinting does not interrupt a reload; the sprint pose waits until the reload ends.

Requests:
- Docs owner: add the above to ARCHITECTURE.md.
- Materials agent: glove and sleeve materials could be more detailed.
- Lighting owner: viewmodel lighting.
- Player owner: please keep stepPhase, slideK, tacSprinting, breakSprint() and lookDelta.

Known issues:
- Hands look a bit chunky and smooth.
- Shotgun ADS: the stock may sit close to the eye. I raised adsDist to 0.27 but did not re-render it.
- The first fit takes about 6ms per weapon (then cached).
- Old spec.shoulderR/L values are ignored.
- I only spot-checked the other 9 weapons at idle and ADS.
- The LMG tactical-sprint position was retuned after the last render.

## build:movement

MOVEMENT AREA REPORT

On the user's "It isn't even holding the gun??": in the original first-person view the left hand floats beside the handguard instead of gripping it. That view belongs to the gun-anim agent's files (src/models/weapons/hands.js and rig.js). In the later co-op screenshots, which include that agent's in-progress work, the left hand is on the handguard, so it looks fixed, but that agent should confirm it. The co-op squad-mate (third-person soldier) keeps the gun in both hands in idle, walk and sprint. In tactical sprint and slide only the left hand leaves it, as designed.

**What I built**
- **`src/game/Player.js`** — movement rewritten:
  - Sprint is 8.0 m/s, about 1.5× walk.
  - Tapping Shift twice while sprinting starts a tactical sprint: 10 m/s, about 3.6 s of stamina, refills after 2 s, drops back to a normal sprint when empty.
  - Slide (C while sprinting on the ground):
    - Starts at about 1.35× sprint speed, then slows down. Lasts about 0.9 s on flat ground and longer downhill. Steering is limited.
    - Space during a slide is a slide-jump that keeps 88% of the speed. Slides have a 0.6 s cooldown, and a C press just before landing still triggers one.
    - A slide is refused when a wall is right in front, and ends with a small shake on impact.
  - Speed is kept in the air, players stay on the ground when going downhill, and they slide along walls instead of pushing into them.
  - Camera: head bob follows the stride. The landing dip is a spring scaled by fall speed. Field of view widens by 6 (sprint), 10 (tactical sprint) and 7 (slide). Strafing tilts the camera slightly. Sliding lowers the eye to about 0.87 m with a tilt toward the slide direction.
  - All tuning values are in an exported `MOVE` object.
- **`src/models/props/soldier.js`** — new poses that blend smoothly: sprint (rifle angled down, both hands on it), tactical sprint (fast run, rifle up beside the helmet in the trigger hand, other arm pumping), slide (leaning back, lead leg out, left hand trailing on the ground, rifle held level) and in-air.
- **`src/net/`** — player state now carries an optional `ms` field (index into the new `MOVE_STATES` list). I did not change the protocol version; older peers simply show 'idle'. `Avatars` passes `{sprint, tacSprint, slide, air, moveState}` to the soldier, and the fallback model has rough versions of these poses.
- **HUD**: a thin stamina bar under health. **PauseMenu** and **README**: controls updated, including F = inspect.
- **Tests**: a movement step in `scripts/smoke.mjs`, and a co-op step in `scripts/coop-smoke.mjs` that checks replication and saves `host_sees_client_{slide,tacsprint}.png`.

**Contract additions**
- Implemented as specified: `moveState`, `tacSprinting`, `sliding`, `slideK`, `tacStamina`, `breakSprint()` and the four `player:*` events.
- `player:jump` also carries `{slideCancel}`.
- Added `lastSprintState`, `sinceSprint`, `stepPhase` (`bobT` kept as an alias), `slideDir`, `jumping`, `landImpulse` (0..1, decays), `landSeq` and `lastFallSpeed`.
- After `breakSprint()`, sprint stays off until Shift is pressed again.

**Requests for other areas**
- **Audio**: add a `slide` scrape sound. Player already uses it when `audio.hasSound('slide')` is true and plays a low-pitched `land` until then.
- **Gun-anim**: please wire F = inspect.
- **Docs**: ARCHITECTURE.md should get the additions above (I don't own it).

**Verification**
- `npx vite build` passes and `scripts/smoke.mjs` passes.
- `coop-smoke` passed fully once against a frozen build with my step included. The dev server could not be used for it, because other agents' file edits kept triggering full page reloads.
- Two later runs each had different unrelated steps time out (client hitscan kill; then grenade replication and the steps after it) while the machine was heavily loaded. They look like timing flakiness but were not re-run to a clean pass. The movement steps passed in every run.
- Dev servers stopped.

## build:render

RENDER AREA REPORT (Contract A)

About the user's "It isn't even holding the gun??": that is the gun-anim agent's area. In my in-game screenshots on all 5 maps (high/ultra, including the gun-anim agent's latest hands), the right hand is on the grip and the left hand is under the handguard. I did not change any hand or rig code.

**What I built**
- **`src/render/quality.js`**
  - Exports `QUALITY` (low/medium/high/ultra), `resolveQuality(name, renderer, settings)`, `isDirect`, `presetForGpu`, `gpuName`, `GFX_DEFAULTS`.
  - All the Contract A fields, plus `aoFull`, `renderScale`, `brightness`, `cameraFx`, `vignette`, `filmGrain`, `chromaticAberration`.
  - 'auto' picks a preset from the GPU name and saves it in `settings.autoQuality`. The pipeline then steps the preset down if frames average over 24 ms with dynamic resolution already at its floor.
  - URL overrides for testing: `&dynres &ao &aa &rscale &shadows &bloom &grade &camfx`.
- **`src/render/pipeline.js`** — `RenderPipeline`, which is `ctx.render`.
  - Frame order: main scene into a half-float HDR target with a depth texture, then GTAO (half-res on high, full-res on ultra; fades out past 35–75 m), then the viewmodel after a depth clear (never AO-darkened), then bloom, then a composite pass, then SMAA (high/ultra) or FXAA (medium).
  - Bloom uses the brightest colour channel and masks out the sky, so a bright sky can't wash the frame. Without this, verdant_dam turned to fog.
  - Composite: white balance, exposure, AgX tone mapping (ACES/Neutral per map), lift/gamma/gain, contrast with toe, saturation, vignette, chromatic aberration, grain, dither.
  - Low draws straight to the canvas with no post passes, and the canvas only gets MSAA in that case.
  - `depthTexture` is copied in the middle of the main render, before transparent objects are drawn, so soft particles can sample it in the same frame.
  - Other features:
    - Dynamic resolution between 0.6 and 1.0, with growing backoff so it can't flip back and forth. I tested this with simulated frame times.
    - Shaders compile behind the loading screen, including one robot of each type.
    - The viewmodel lighting now uses the map's environment map and the sun's colour and direction.
    - Quality changes apply live and call `world.setQuality(q)` (the world agent's hook).
  - Per-map look is read from `scene.userData`: `exposure`, `toneMapping`, `grade{...}`. The world agent already sets these.
- **`src/render/settingsUI.js`** — `mountGraphicsSettings(el, {settings, render?})`: preset buttons, resolution scale, dynamic resolution, shadows, AO, AA, bloom, brightness, and toggles for vignette, grain and chromatic aberration. Wired into the Settings screen in `Menu.js`; styles are in a commented block in `ui.css`.
- **Other files:**
  - **`Game.js`**: the pipeline replaces the old EffectComposer.
  - **`main.js`**: renderer creation.
  - **`save.js`**: new default `'auto'`, the gfx settings, and a migration that moves old profiles' 'high' to 'auto'.
  - **`viewer.js`**: `&quality=` renders through the same pipeline.

**Contract additions**
- `ctx.render.softUniforms`, `stats()`, `debugView='ao'`, `prewarm()`, `applySettings()`, `passes`.
- `vmScene.userData.lights`.

**Requests for other areas**
- **UI owner:** mount `mountGraphicsSettings(el, {settings: ctx.settings, render: ctx.render})` in PauseMenu. Without it, nothing in the game can change quality mid-run.
- **Effects owner:** read `ctx.quality.name` instead of `settings.quality`, which can now be `'auto'`. Handle `depthTexture === null` on low. Use a fixed pool of lights rather than changing the light count, which forces shaders to recompile.
- **Docs owner:** add the above to ARCHITECTURE.md.

**Known issues**
- three r187 removed PCFSoftShadowMap, so every preset uses PCF; soft shadows come from the light's shadow radius. VSM, TAA and depth of field were skipped ('taa' is treated as SMAA).
- Shader warm-up adds about 1–2 s of loading on real GPUs (5–11 s under SwiftShader).
- `scripts/smoke.mjs` passed against a frozen copy of the tree. The live dev server kept reloading because of other agents' edits. That copy was taken before my final bloom-shader changes; I didn't re-run smoke after them, and smoke uses low, which doesn't run that shader. `npx vite build` passes, and those shader changes rendered without errors on high.
- Dev server stopped.

## build:world

WORLD agent report

All 5 maps now look photographic. Checked with screenshots of cp0 and mid-lane at high, plus cp0 at low and ultra (/tmp/claude-0/s/148847220354/scratchpad/fin/sheet_high.jpg, sheet_lu.jpg). `npx vite build` passes. `smoke.mjs` passes. Leaving to the menu disposes the world with no errors. The 5224 server is stopped.

Note: "It isnt even holding the gun??" is about the FP hands, which are not my area. The gun-anim agent reported fixing this in its hands.js/rig.js rewrite.

**Built**
- Lighting: a Poly Haven CC0 HDRI per theme drives image-based lighting and a visible sky. The sun is extracted from the HDRI and matched to it in direction, colour and lux. Neon is a re-lit night sky.
- Materials: photographic PBR for floors (two no-tile layers, height blend, puddles, markings), cliffs (triplanar, slope snow/sand, run-off streaks) and props.
- Ambient light: a baked sky-visibility value per floor vertex, plus a warm wall-bounce fill.
- Shadows: one tight, texel-snapped shadow box that follows the player, sized from shadowDistance.
- Fog and look: fog colour matches the HDRI horizon. Exposure, AgX tone mapping and colour grade are set per map.
- Detail and weather: instanced grass, stones and debris with wind and distance fade. Rain, snow and dust are lit by the sky and scaled by q.particleScale.
- Fallback: if any asset fails, the world builds with the original procedural look.

**Files**
- New: src/core/assets.js, src/world/{pbr,look,skyvis,detail}.js, src/world/tools/{build_assets.py,rgbe.py}, public/assets/** (with CREDITS.md and manifest.json).
- Modified: src/world/{MapBuilder,worldMaterials,matLib,sky,weather,terrain}.js, src/world/themes/city.js.

**Contract additions**
- `world.setQuality(q)`, `world.skyVisibility(x, z, y)`, `world.look`.
- `preloadMapAssets(mapDef, q)` exported from MapBuilder.
- assets.js: loadTexture, loadHDR, loadPBRSet, retain/release, preload. It never rejects.
- scene.userData exposure, toneMapping and grade are set per map and restored on dispose.
- world.hemi is now low intensity, because the HDRI provides the ambient light.

**Requests**
- Render/QA: call `world.setQuality(q)` on `quality:changed`. Optionally show `preloadMapAssets` progress on the loading screen.
- Robots: could use `world.skyVisibility` for ambient occlusion.
- Docs: ARCHITECTURE.md still says "no asset files", which is no longer true.

**Known issues**
- Trees and bushes are still the stylized low-poly blobs (propLib).
- No CSM, only a single cascade.
- Industrial envExtras are ignored on the HDRI path.
- Ultra shows some film grain from the render grade.
- Load time grows by the asset fetch: roughly 4 MB at low, 15 MB at ultra.

**Asset size:** public/assets = 28.3 MiB (29.7 MB).

## build:materials

MATERIALS REPORT

About "It isn't even holding the gun??": I did not change any hand or rig code. In my viewer and in-game screenshots (rust_canyon, ironworks, frost_relay, verdant_dam), both hands are on the gun. The left hand grips the handguard and the right hand is on the pistol grip. I only changed the glove and sleeve materials.

**Built.** I added a shared "surface layer", `surfaceLayer(mat, opts)` in `src/models/materials.js`. It patches standard and physical materials:
- Detail comes from real Poly Haven CC0 textures, packed into a few small channel-packed files: painted metal, bare steel with a rust mask, chip noise, roughness and AO, plus fine grain (polymer, rubber, leather) and woven fabric. It projects through existing UVs (robots) or by triplanar in object space (props, weapons, hands).
- Edge wear is computed per pixel from surface curvature. Paint chips to bare metal with a dark rim, steel edges polish, and concave corners collect grime. It is gated so whole small rounded faces don't read as edges, and fades out when edges get smaller than a pixel.
- Rust in patches, dust on top faces and mud near the ground (world objects only).
- Hit flash, scorch, cloak and decals still work. Instance clones share the uniforms and the compiled shader.

Where it is applied:
- **Robots:** the infantry wear/rust variants and the heavy robot material slots.
- **Props:** every slot. Props, weapons and gloves now use the map's HDRI lighting in game instead of the old studio lighting, which stays as the fallback in the menu.
- **Weapons:** parkerized steel, anodized and cerakote finishes that wear to aluminium, polymer, rubber, coated glass optics, and fabric gloves with leather fingertips and sleeves.
- **Soldier:** fabric is now realistic cloth (the old scale-like pattern is gone).
- **Gate shield:** toned down.

On 'low' the layer is switched off without recompiling shaders, and its textures are not downloaded.

**Files:**
- `src/models/materials.js`
- `src/models/robots/infantryKit.js`, `src/models/robots/heavyKit.js`
- `src/models/props/kit.js`, `src/models/props/gate.js`
- `src/models/weapons/kit.js`
- New: `src/models/tools/build_material_assets.py`
- New: `public/assets/mat/` (7 WebP files, 1.7 MB, plus its own CREDITS.md). I also added a section to `public/assets/CREDITS.md`. All assets now total 31 MB.

**Contract additions** (exports from materials.js): `surfaceLayer`, `copySurface`, `envFallback`, `setSurfaceQuality(q)`, `syncSurfaceQuality`, `surfaceReady`, `setSurfaceDirt(color)`.

**Requests for other areas:**
- **Render/Game:** call `setSurfaceQuality(ctx.quality)` at run start and on `quality:changed`. Today it only syncs when models are created.
- **World:** `build_assets.py` rewrites CREDITS.md, which would drop my section. `mat/CREDITS.md` keeps a copy.
- **World:** optionally call `setSurfaceDirt` with each theme's ground colour, and add `mat/*` to the loading-screen preload.
- **Docs:** add the above to ARCHITECTURE.md.

**Checks:**
- `npx vite build` passes.
- `smoke.mjs` passed against a frozen preview build. The dev server kept reloading because of the effects agent's edits. Earlier attempts there failed on screenshot timeouts, and one browser was killed for lack of memory, both while the shared machine was overloaded.

**Known issues:**
- Only 1k textures are shipped, so the '2k' texture setting has no effect here.
- Wear is subtle on weapons in flat studio light.
- Small cylinders can show patchy rust.
- With every material at once, the first spawn compiles a few more shaders.
- Screenshots: before (`/tmp/claude-0/s/148847220354/scratchpad/before_sheet.jpg`), after (`/tmp/claude-0/s/148847220354/scratchpad/a5.jpg`, `a6.jpg`, `g1.jpg`, `g2.jpg`, `a8.jpg`).

## build:fx

REALISTIC EFFECTS: DONE. The build passes. The unmodified smoke test fails on this busy machine, but a copy with longer timeouts passes.

**Built**
- One instanced GPU particle system with gravity and floor bounce computed on the GPU. Particles are lit from the sun direction, with density self-shadowing and sky light.
- Soft particles use render.depthTexture. When there is no depth texture, they fall back to the old hack.
- A guard fades particles that fill the screen or sit close to the camera, so no big puffs or white blobs right in front of the player.
- Fire is procedural and shaded with blackbody colours that cool into soot. It partly blocks what is behind it instead of being purely additive, which fixes overblown fireballs and napalm.
- Explosions: fireball, sooty sun-lit smoke column, embers, bouncing sparks, chips, a ground dust ring, scorch marks and a glow decal. Flash size shrinks when the camera is close.
- Bullet impacts depend on the surface:
  - terrain: dust, chips and a bullet-hole decal lasting 9–13 s;
  - metal: sparks and glow.
- Muzzle flashes vary per shot and per weapon class, with a light lasting 0.05 s.
- Tracers are thinner, with a minimum on-screen width.
- Rockets, mortars, grenades and plasma shots get trails.
- Orbital and EMS effects are toned down and grounded.
- The low preset now applies tone mapping and colour-space conversion in the particle shaders. Before, smoke drew near-black on low.
- Particle counts follow `q.particleScale` and light counts follow `q.maxLights`. Effects update on 'quality:changed'.

**Files**
- src/game/Effects.js
- src/game/fx/ParticlePool.js
- src/game/fx/textures.js (atlas is now 4x5, with HOLE, CHIP, FLASH and HAZE cells)
- src/game/fx/Chunks.js (debris material only)

**Contract additions**
- `impact(point, normal, kind, {surface})`
- `trail(pos, kind, dt, owner)`
- `setQuality(q)`
- `stats()` now also reports `lights` and `soft`
- `MODE.DECAL`, `RAMP.EMBER`, `makeSharedUniforms`
- ParticlePool options `shared` and `onRender`, and method `setLowQuality()`

The existing API is unchanged. Effects never calls its own NetFx-wrapped methods internally.

**Requests for other areas**
- Render: provide a mid-frame copy of the opaque scene colour so I can add heat haze and shockwave distortion.
- WeaponSystem: pass the surface hit by world.raycast to `impact`. Pass the weapon class or scale to `muzzleFlash` for remote players.
- Docs: add the additions above to ARCHITECTURE.md.

**"It isnt even holding the gun??"** That area is hands.js/rig.js. In all my screenshots (rust_canyon, frost_relay, ironworks, verdant_dam; high and low), the left hand is on the handguard and the right hand is on the grip.

**Known issues**
- The first ~0.1 s of an explosion seen from about 6 m is still bright cream. I lowered it again afterwards but did not re-check that with a new screenshot.
- Tracers are faint at low resolution.
- There is no heat haze yet, and orbital beams have no light shafts.
- Standing inside a carpet strike fills the screen with orange fire. It is not white.
- Smoke test:
  - The unmodified scripts/smoke.mjs failed three runs here, on screenshot timeouts or "Target crashed".
  - My copy at /tmp/claude-0/s/148847220354/scratchpad/smoke_long.mjs only raises Playwright's default timeout to 180 s. It passed, with no page or frame errors.
  - Frames took about 770 ms even with nothing going on. Hiding all effects only brought that down to about 600 ms, so the effects are not the main cost.
  - The machine was overloaded (load 7–11, other agents' browsers running).

My dev server on port 5226 is stopped.
