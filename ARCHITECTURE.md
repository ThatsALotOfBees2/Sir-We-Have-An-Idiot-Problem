# Architecture & module contracts

First-person roguelike tower defense in **Three.js** (r187), bundled by **Vite**.
Plain modern JavaScript (ES modules, no TypeScript). Models, animation and audio are
generated in code. The only asset files are CC0 photographic textures and HDR skies in
`public/assets/` (downloaded and converted at **build** time, served same-origin; see
"Realism, movement & gun-handling pass" at the end) — every loader falls back to the
procedural look if a file is missing.

```
index.html / src/main.js     App: renderer, input, audio; menu <-> game switch
viewer.html / src/viewer.js  Model viewer for visual QA (not part of the game)
src/core/                    events, input, save (profile), audio, utils
src/data/                    ALL tuning data: weapons, stratagems, enemies, maps, modifiers, balance
src/models/                  Procedural 3D models + their animation rigs
src/world/                   MapBuilder: terrain, lane walls, props, sky, weather, collision
src/render/                  quality presets (quality.js), post pipeline (pipeline.js), Settings > Graphics UI
src/game/                    Game (orchestrator) + gameplay systems
public/assets/               CC0 textures / HDRIs (+ CREDITS.md, manifest.json), loaded via src/core/assets.js
src/ui/                      DOM UI (menus, HUD, modals) + ui.css
scripts/                     shot.mjs (screenshots), smoke.mjs (automated playtest)
```

## Game rules (the design)

* A map is one winding lane from the robot **spawn** to the **base**. Along it
  are **5 chokepoints**, each closed by a **gate** (cp index 0..4; index 4 is
  the **core** — if it falls, the run is lost).
* Robots walk the lane and stop to attack the **first standing gate** ahead of
  them (or a barricade). When a gate is destroyed they pour through to the next.
  The **active chokepoint** = the first standing gate. Flyers ignore gates.
* The player (first person) can walk the whole lane; gates are IFF barriers —
  they block robots, not the player.
* **Rounds**: pregame (20s) → round 1 → short break → ... After every **5
  rounds** an **intermission** (45s or ready-up) where credits are spent at the
  supply panel (B): repair standing gates, ammo, grenades, reinforcements.
  Destroyed gates can **not** be rebuilt — a fallen gate means falling back for good.
  Boss joins every 10th round. Surviving `map.rounds` rounds = victory.
* **Credits** (from kills) pay for **stratagems** (call-in items) — hold
  `Q`, type the arrow code with WASD/arrows, release, then click to
  throw the beacon. Credits also buy supplies in intermission.
* **XP** (from kills) buys run **modifiers** at the **shop terminals** behind
  chokepoint 3 and chokepoint 5 (cp index 2 and 4). Press `E` at a terminal.
* Player has `BALANCE.reinforcements` lives (+ modifiers). On death: respawn
  after 8s at the active chokepoint. Out of lives = loss.
* Run end (win or lose) awards **Silver** → menu **Armory** unlocks weapons,
  stratagems and maps permanently.

## Conventions

* Units: metres, seconds, radians. **Y up.** Ground is `y = 0` in the lane.
* **Models face +Z** in local space. A system orients a model toward
  direction `d` with `root.rotation.y = Math.atan2(d.x, d.z)`.
* Every system class: `constructor(ctx)`, `update(dt)`, `dispose()`.
  `dispose()` must remove everything it added to the scene / DOM / events.
* Use `ctx.events` for cross-system notifications (names below). Systems may
  also call each other's public methods directly through `ctx`.
* Shared geometry/materials: mark `userData.shared = true` so
  `disposeObject()` (core/utils.js) leaves them alone.
* Performance budget: 60 robots + 10 turrets + effects at 60 fps on a mid-range
  laptop. Share geometries/materials per robot type; no per-frame allocation in
  hot paths (reuse vectors); keep draw calls per robot modest (< ~40 meshes, merge
  static parts with `BufferGeometryUtils.mergeGeometries` where possible).
* Visual style: stylised-realistic hard-surface sci-fi. PBR `MeshStandardMaterial`
  with metalness/roughness variation, bevelled shapes (`RoundedBoxGeometry`,
  `ExtrudeGeometry` with bevel, `LatheGeometry`, `CapsuleGeometry`), panel lines,
  rivets, hazard stripes, emissive eyes/vents that **bloom** (bloom pass
  threshold ≈ 0.82, so emissive colours need intensity > 1 — use
  `sharedGlow()` from models/materials.js). Robots read as hostile: red/orange
  optics. Friendly tech reads as green/blue.

## The `ctx` object (built in src/game/Game.js)

```js
ctx = {
  game,                 // Game instance: openModal(m,...args), closeModal(), toggleModal(m), exitToMenu(), abandon(), finish(won, reason)
  renderer, scene, camera,   // main scene + PerspectiveCamera (rotation.order 'YXZ'; Player drives it)
  vmScene, vmCamera,    // viewmodel scene/camera (rendered after a depth clear). WeaponSystem adds rigs to vmCamera.
  input,                // core/input.js Input: is(action), pressed(action), released(action), consumeMouse(), locked
  audio,                // core/audio.js engine (see below)
  events,               // EventBus
  profile, settings,    // save profile + profile.settings
  loadout,              // {primary, secondary, stratagems:[ids], map}
  mapDef, difficulty,   // data/maps.js entry, mapDef.difficulty
  quality,              // resolved preset (src/render/quality.js, contract A below); === ctx.render.q
  render,               // RenderPipeline (src/render/pipeline.js, contract A below)
  targets,              // game/Targets.js registry of things robots can attack
  time: {now, dt, scale},
  uiOpen,               // true while a modal is open (don't read mouse/keys for gameplay)
  economy: {credits, xp, addCredits(n, reason), spendCredits(n, reason)->bool, addXp(n, reason), spendXp(n, reason)->bool},
  runStats: {kills, headshots, damageDealt, creditsEarned, xpEarned, roundsCleared, bossesKilled, stratagemsCalled, deaths, shotsFired, shotsHit, killsByType},
  debug: {startRound, god, credits, xp, noSave},
  world, player, weapons, enemies, projectiles, effects, chokepoints, waves, stratagems, mods,
  ui: {hud, stratagem, shop, intermission, pause, results},
}
```

Update order each frame (Game.update): `player → weapons → stratagems → enemies
→ projectiles → chokepoints → waves → effects → world`, then every `ctx.ui.*.update(rawDt)`.
When `game.paused` (pause/results modal) gameplay systems are not updated.
When `ctx.uiOpen` is true (any modal) gameplay should ignore mouse look/fire/keys.

## Events

| name | payload |
|---|---|
| `game:start` | `{map}` |
| `game:over` | summary `{mapId, mapName, won, reason, silver, roundsCleared, totalRounds, kills, bossesKilled, time, stats}` |
| `game:victory` | `{}` — emitted by WaveDirector after the final round; Game handles the rest |
| `round:start` | `{round, totalRounds, isBoss, budget}` |
| `round:end` | `{round}` |
| `intermission:start` | `{round, duration}` |
| `intermission:end` | `{round}` |
| `pregame:start` | `{duration}` |
| `enemy:spawned` | `{enemy}` |
| `enemy:damaged` | `{enemy, amount, headshot, crit, point, type, source}` |
| `enemy:killed` | `{enemy, def, position, headshot, source}` — Game pays credits/xp |
| `player:damaged` | `{amount, from: Vector3\|null, health}` |
| `player:healed` | `{amount, health}` |
| `player:died` | `{livesLeft}` |
| `player:respawned` | `{}` |
| `player:outOfLives` | `{}` — Game ends the run |
| `gate:damaged` | `{index, hp, maxHp}` |
| `gate:destroyed` | `{index}` — index 4 ends the run (Game listens) |
| `gate:repaired` / `gate:rebuilt` | `{index, hp, maxHp}` |
| `chokepoint:active` | `{index}` — active chokepoint changed |
| `credits:changed` / `xp:changed` | `{credits\|xp, delta, reason}` |
| `weapon:fired` | `{weaponId}` |
| `weapon:switched` | `{slot, weaponId}` |
| `weapon:reload` | `{weaponId, duration, kind: 'tactical'\|'empty'}` |
| `player:jump` | `{slideCancel}` |
| `player:land` | `{fallSpeed}` (only landings faster than ~2 m/s) |
| `player:slide` | `{phase: 'start'\|'end', speed}` |
| `player:tacsprint` | `{on}` |
| `quality:changed` | `{q}` — emitted by `ctx.render.setQuality()` (Settings, auto step-down) |
| `hit:marker` | `{headshot, kill, crit}` — HUD hitmarker |
| `stratagem:menu` | `{open}` |
| `stratagem:input` | `{seq, matches:[ids]}` |
| `stratagem:ready` | `{id}` — code complete, beacon in hand |
| `stratagem:called` | `{id, position}` — beacon thrown & paid |
| `stratagem:impact` | `{id, position}` |
| `mod:purchased` | `{id, stacks}` |
| `notify` | `{text, kind: 'info'\|'good'\|'warn'\|'error'\|'boss', duration?}` — HUD toast |
| `announce` | `{title, subtitle?, kind?}` — big centre-screen banner (round start, boss, gate lost) |

## Module contracts

### core/audio.js — `createAudio()` → AudioEngine (owner: @aduracak)
Hybrid WebAudio engine: real **CC0 1.0** firearm & mechanical foley recordings in
`public/assets/audio/` (`manifest.json` + `CREDITS.md`, built by
`src/core/audio/tools/build_audio_assets.py`, eagerly decoded by `src/core/audio/samples.js`)
take priority on playback; procedural recipes in `src/core/audio/sfx.js` + `dsp.js` cover
sci-fi weapons, explosions, robots, UI, seamless loops, and offline fallback.
```js
unlock()                                  // resume AudioContext on first gesture (safe to call repeatedly)
setVolumes({master, music, sfx})          // 0..1
setEnvironment(mapId)                     // switch live per-map convolution reverb IR
play(name, {volume=1, pitch=1, position=null, ...}) -> void   // position = Vector3 → 3D panned (PannerNode)
loop(name, {volume, pitch, position}) -> {stop(fadeSec), setVolume(v), setPitch(p), setPosition(v3)}
playMusic(track)   // 'menu' | 'combat' | 'intermission' | 'boss' | 'victory' | 'defeat'  — procedural music, crossfade
stopMusic()
updateListener(camera)                    // per frame
```
Sound names (all must exist; unknown names are a silent no-op + one console.warn):
weapons `rifle, smg, shotgun, dmr, lmg, plasma, arc, grenade_launcher, railgun, railgun_charge, pistol, revolver, machine_pistol, sawedoff, rocket, dry_fire, reload_start, reload_end, shell_insert, pump, equip, heat_vent, shell_brass, shell_shotgun, low_ammo_click`;
impacts `hit_metal, hit_head, hit_armor, hit_ground, kill_confirm, explosion_small, explosion, explosion_big, grenade_bounce`;
robots `robot_step, robot_step_heavy, robot_laser, robot_cannon, robot_minigun, robot_melee, robot_death, robot_death_big, sniper_charge, robot_alert, drone_buzz (loop), tank_engine (loop), boss_roar, mortar_whistle, heal_beam, cloak, robot_flame, robot_emp_charge, robot_emp, robot_hack, robot_magnet, robot_burrow, robot_emerge, robot_leap, robot_blink, robot_smoke, robot_railgun, robot_arc, robot_charge, robot_drill, robot_split, robot_holo, dome_up, dome_hit, dome_break, jam_static`;
player `player_hurt, player_death, footstep, jump, land, slide, low_health (loop), heartbeat`;
stratagems `strat_open, strat_key, strat_error, strat_ready, beacon_throw, beacon_land, beacon_loop (loop), pod_incoming, pod_land, orbital_incoming, jet_flyby, turret_deploy, turret_fire_mg, turret_fire_mortar, turret_fire_tesla, mine_arm, mine_beep, shield_up, shield_hit, ems_blast, napalm, railcannon_charge, drone_weld (loop), nuke_siren, nuke_blast, laser_sweep` (last three: placeholders, audio pass pending);
towers `turret_fire_minigun, turret_fire_cannon, turret_fire_howitzer, turret_fire_acid, acid_sizzle, laser_hum, cryo_freeze, cryo_hiss, flame_roar, missile_launch, stasis_hum, gravity_hum, grinder_whirr, repair_zap, radar_ping, decoy_taunt, coin_tick, mine_launch, drone_zap, gunship_cannon, vehicle_ram, vehicle_engine, tower_upgrade, tower_sell`;
game `gate_hit, gate_alarm, gate_destroyed, gate_rebuilt, round_start, round_end, intermission, boss_warning, purchase, ui_click, ui_hover, ui_back, ui_error, terminal_open, credits, xp_gain, victory, defeat, countdown_tick`.

> **Audio ownership & guidelines (note for Claude / contributors):**
> Audio design, weapon realism, lobby/combat music, and CC0 sample curation are owned by **`@aduracak`**.
> When adding a new gameplay feature (tower, robot, weapon, ability) that needs new sound IDs:
> 1. Register a minimal, working placeholder recipe in `src/core/audio/sfx.js` using `firearm()`, `blast()`, `bus()`, `nz()`, `thump()`, `metal()`, `tone()`, `servo()`, or `hiss()` (keep all frequencies `< sampleRate * 0.42`; never leave missing IDs or call removed helpers).
> 2. Tag new placeholder recipes with `// TODO(@aduracak): audio pass` and mention them in your commit message so `@aduracak` can give them a dedicated audio/sample pass.
> 3. Keep `public/assets/audio/`, `src/core/audio/samples.js`, `src/core/audio/music.js` (menu theme), and `src/core/audio.js` sample-priority playback intact unless coordinated with `@aduracak`.
> 4. Verify `src/core/audio/selftest.js` passes cleanly after any audio change.

### models/robots.js — `createRobot(typeId)` → RobotRig (owner: ROBOTS)
One distinct, detailed model + procedural animation per `ENEMIES` id (15 types).
```js
rig = {
  root: THREE.Group,         // origin at ground between the feet, faces +Z; height ≈ def.height (titan ≈ 9m)
  radius, height,            // match ENEMIES[typeId]
  hitboxes: [{ node: Object3D, offset: Vector3, radius, part }],
      // spheres in node-local space; part ∈ 'head' | 'body' | 'core' | 'rear' | 'shield' | 'limb'
      // EnemyManager computes world centres via node.localToWorld(offset.clone()) each frame.
      // 'head' = headshot multiplier; 'core'/'rear' = weakSpot multiplier; 'shield' blocks (shieldbearer).
  muzzles: [Object3D],       // projectile / beam origins (world pos via getWorldPosition)
  eyes: Object3D | null,     // where the sniper laser / drone eye glows from
  update(dt, anim),          // anim = { state, speed, moving, attackT, aimYaw, aimPitch, hitFlash, cloak, stunned, time, healTarget? }
      // state ∈ 'idle' | 'walk' | 'attack' | 'windup' | 'stunned' | 'dead'
      // speed = current ground speed m/s (drive stride/cadence from it so feet don't slide)
      // attackT 0..1 progress of the current attack/windup animation
      // aimYaw/aimPitch = radians the upper body / turret / head should rotate relative to root
      // hitFlash 0..1 (flash emissive white/red), cloak 0..1 (stalker opacity → 0), stunned → twitch + sparks
  attack(),                  // one-shot: plays the attack motion (swing, recoil, slam, cannon kick)
  flinch(dirLocal),          // one-shot: hit reaction
  die(impulseDir) -> seconds // plays death (collapse / topple / break apart into pieces); returns duration
  deathDone: boolean,        // true when the corpse can be removed (EnemyManager then disposes it)
  setShield?(hp01),          // shieldbearer: plate damage state; 0 = plate destroyed/dropped
  dispose(),
}
export const ROBOT_IDS
```
Animation quality bar: articulated hierarchies (hips → thighs → shins → feet,
torso → arms → forearms → hands / weapons, head), walk cycles with weight shift,
bob and counter-rotation; idle breathing/scanning; anticipation + follow-through
on attacks; deaths that are physical (topple with gravity, pieces scatter).
Tank: tracks with scrolling texture + turret yaw + cannon recoil. Drones/menders/
overseer: hover bob, rotors/thrusters. Titan: giant stomping mech with core weak spot.

### models/weapons.js (owner: WEAPONS-ART)
```js
createViewmodel(weaponId) -> ViewmodelRig
  rig.root               // add to ctx.vmCamera. Includes gloved hands + forearms holding the gun.
  rig.muzzle             // Object3D at the muzzle (for flash)
  rig.eject              // Object3D at ejection port (for casings) — may be null
  rig.update(dt, s)      // s = { ads 0..1, moveSpeed01, sprint, grounded, lookDelta:{x,y}, reloading, reloadT 0..1,
                         //       firing, equipT 0..1, time, charge 0..1, heat 0..1, ammo, magSize }
                         // does: hip/ADS pose blend, sway (lag behind look), walk bob, sprint tuck, reload choreography,
                         //       equip raise, recoil spring recovery, charge glow, heat glow, scope on ADS for scoped weapons
  rig.fire()             // one-shot recoil kick + slide/bolt/pump/cylinder motion + muzzle flash mesh flicker
  rig.startReload(duration)  // per-shell weapons: startReload called per shell (duration = per-shell time)
  rig.equip()            // play raise animation
  rig.adsOffset          // optional Vector3 the rig moves to so sights align with screen centre
  rig.scopeOverlay       // boolean: when ads>0.9 show HUD scope overlay (dmr/railgun)
  rig.dispose()
createWorldWeaponModel(weaponId) -> THREE.Group   // same gun without hands, ~real scale, barrel along +Z, grip at origin
```
One distinct gun per `WEAPONS` id (13), each with silhouette-defining details
(magazines, rails, optics, barrel shrouds, drums, coils). Guns are ~0.6–1.2 m long.

### models/props.js (owner: PROPS)
```js
export const PROP_FACTORIES = { id: (opts) => rig }   // viewer + systems use this registry
// required ids and their rigs:
gate({width, height=5, isCore=false}) -> { root, update(dt, {hp01, destroyed, shieldOn, time}), hit(pointWorld), destroy(), rebuild() }
    // heavy barricade spanning `width` (lane width at the cp) with an energy IFF shield sheet; damage states
    // (cracks/sparks/smoke as hp01 drops), destroy(): collapses into rubble; isCore: reactor core behind it
terminal() -> { root, update(dt, {active, nearby, time}) }         // XP upgrade shop terminal (screen glow, hologram)
turret_mg() / turret_mortar() / turret_tesla() -> TurretRig
    // { root, yawNode, pitchNode, muzzles:[Object3D], update(dt, {aimYaw, aimPitch, firing, deployT 0..1, hp01, time}), fire(), destroy() }
beacon({color}) -> { root, update(dt, {landed, time}) }             // throwable stratagem beacon, light beam when landed
drop_pod() -> { root, update(dt, {t, landed, open}) }               // falling supply pod with thrusters / opening doors
supply_crate() -> { root }
mine() -> { root, update(dt, {armed, time}) }
barricade({width}) -> { root, update(dt, {hp01, deployT}), destroy() }
shield_dome({radius}) -> { root, update(dt, {t, hp01, hit:boolean}) }
repair_drone() -> { root, update(dt, {time, welding}) }
gunship() -> { root, update(dt, {time}) }                           // airstrike flyby aircraft
spawn_gate() -> { root, update(dt, {time, active}) }                // robot spawn structure at path start
```

### world/MapBuilder.js — `async buildWorld(mapDef, scene, {renderer, quality, camera})` → World (owner: WORLD)
Builds terrain, lane walls following the path offsets (varying width), cliffs/
buildings beyond the walls, themed props, sky dome, fog, lights (sun casts
shadows following the camera), weather particles, the robot spawn structure.
Does **not** build gates/terminals (Chokepoints does, using props).
```js
world = {
  group,                          // root of everything the builder added
  sun, hemi,                      // lights
  nodes: [{pos: Vector3, width, cp: bool, dist}],   // mapDef.path converted; dist = cumulative path distance
  path: [Vector3], pathLength,
  samplePath(dist, out={pos, dir, width, right}) -> out  // pos on centreline (y=0), unit dir of travel, right = dir × up
  projectToPath(pos) -> {dist, lateral, width}           // lateral = signed metres to the right of centreline
  spawn: {position, dir},
  chokepoints: [ { index, nodeIndex, dist, position: Vector3, forward: Vector3 (enemy travel dir),
                   right: Vector3, width, yaw (object rotation.y to face incoming robots), lookYaw (camera rotation.y to look at them),
                   playerSpawn: Vector3 (6m behind gate), terminalPos: Vector3|null (cp 2 and 4) } ],
  collide(pos, radius, height=1.8) -> void   // pushes a point out of walls/obstacles (XZ), mutates pos
  groundHeight(x, z) -> number               // 0 in the lane, top of crates etc. the player can stand on
  raycast(origin, dir, maxDist) -> {distance, point, normal, object} | null   // static geometry only (walls, props, ground)
  isInsideLane(pos) -> bool
  update(dt, camera)              // weather particles follow camera, animated props, sun shadow follows camera
  dispose()
}
```

### game/Player.js — `new Player(ctx)` (owner: COMBAT)
FPS controller: pointer-lock mouse look (settings.sensitivity, invertY),
WASD with acceleration/friction, sprint, jump (stats.jumpCount), crouch,
head-bob, landing dip, FOV kick on sprint, camera shake from `ctx.effects`.
Collides via `world.collide` / `world.groundHeight`. Movement disabled while the
stratagem menu is open (ctx.stratagems.menuOpen) or ctx.uiOpen.
```js
player.position (Vector3, feet), velocity, yaw, pitch, eyeHeight (1.65), radius (0.4)
player.health, maxHealth (from ctx.mods.stats.maxHealth), alive, lives, respawnTimer, god
player.sprinting, grounded, crouching, moveSpeed01
player.getEyePosition(out), getAimDirection(out)      // world space
player.takeDamage(amount, fromPos|null, info)  // applies stats.damageTakenMult; emits player:damaged; death → player:died
player.heal(n), teleport(pos, yaw)
player.target                                   // registered in ctx.targets {kind:'player', priority:2, ...}
// death: lives--, camera falls, respawn after BALANCE.respawnTime at ctx.chokepoints.active().playerSpawn
// (lives reach 0 → emit player:outOfLives). Regen per stats.healthRegen after stats.regenDelay.
```

### game/WeaponSystem.js — `new WeaponSystem(ctx)` (owner: COMBAT)
Slots: 1 primary, 2 secondary, 3 support (only after a Heavy Launcher drop).
Fire modes from data (auto/semi/burst/pump/charge), ammo/reserve, reload
(incl. per-shell), ADS (right mouse) with zoom → `camera.fov`, spread
(movement/ADS/stats.spreadMult), recoil (camera kick + recovery), hitscan via
`ctx.enemies.raycast` + `ctx.world.raycast` (whichever is closer), pierce,
falloff, pellets, projectiles via `ctx.projectiles.spawn`, arc chain lightning,
heat for arc gun, railgun charge. Applies all weapon stat modifiers
(damageMult, fireRateMult, reloadSpeedMult, magSizeMult, ammoReserveMult,
critChance/critMult, headshotBonus, armorPierce, explosiveRoundsChance,
chainLightningChance, explosive/energyDamageMult). Grenades (G): cooked frag via
projectiles. Melee (V) short-range bash. Effects: muzzle flash, tracers,
impacts, casings. Emits `weapon:*` and `hit:marker`.
```js
weapons.current -> {def, ammo, reserve, heat, charge}
weapons.slots[], weapons.grenades, weapons.reloading, weapons.adsAmount (0..1)
weapons.refillAmmo(fraction=1), addGrenades(n), giveSupportWeapon(weaponId)
weapons.viewmodelFov, weapons.scopeActive (HUD draws scope overlay)
```

### game/Effects.js — `new Effects(ctx)` (owner: COMBAT)
Pooled GPU-friendly visuals (no per-shot allocations; instanced or pooled sprites/meshes).
```js
muzzleFlash(pos, dir, {scale, color})          tracer(from, to, {color, width, speed})
impact(point, normal, kind)  // kind 'metal'|'dirt'|'energy'|'spark'|'blood_oil'
explosion(pos, radius, {color, shake=true})     // fireball, shockwave ring, smoke, debris, light flash, shake by distance
sparks(pos, count, color)    debris(pos, count, color)    smoke(pos, {scale, duration})
beam(from, to, {color, duration, width, jagged})   // lasers & lightning (jagged=true)
fire(pos, radius, duration)  // napalm area
damageNumber(pos, amount, {crit, headshot})       // floating number (respect settings.showDamageNumbers)
casing(pos, dir)             // ejected brass
shake(intensity, duration)   cameraShakeOffset -> {x, y, roll} (Player applies it)
light(pos, color, intensity, duration)            // pooled point lights (max ~8)
```

### game/Projectiles.js — `new Projectiles(ctx)` (owner: COMBAT)
```js
spawn({ team: 'enemy'|'player', position, velocity, gravity=0, damage, type, splashRadius=0, splashDamage=0,
        radius=0.1, life=5, visual: 'bolt'|'shell'|'grenade'|'rocket'|'plasma'|'mortar'|'frag', color,
        source, owner, fuse?, bounce?, onImpact? }) -> projectile
addShield({center: Vector3, radius, alive, onHit(point)}) -> handle; removeShield(handle)  // domes block team 'enemy'
explode(pos, radius, damage, {type, team, source, falloff=true})   // radius damage helper: hits enemies (team player)
     // or ctx.targets (team enemy); player-team explosions also hurt the player at 35% (friendly fire)
```
Collides with world (raycast per step), ground, enemies (team player via
`ctx.enemies.raycast` / sphere test), friendly targets (team enemy).

### game/EnemyManager.js — `new EnemyManager(ctx)` (owner: ENEMIES-AI)
```js
enemies.list                      // alive enemies (array)
enemies.spawn(typeId, {pathDist=0, lateral=random, isBoss}) -> enemy
enemies.raycast(origin, dir, maxDist, {ignore:Set}) -> {enemy, point, distance, part, normal} | null
enemies.damage(enemy, amount, {type, headshot, crit, point, dir, source, armorPierce}) -> dealt
     // applies armor (ballistic only, reduced by armorPierce), weak spots, shields (frontal arc),
     // hitFlash/flinch, cloak reveal, emits enemy:damaged / enemy:killed, death explosion for bombers,
     // stats.deathBlastChance chain blasts
enemies.query(center, radius) -> enemy[]
enemies.stun(center, radius, duration)
enemies.count(), enemies.bossAlive
enemy = { id, typeId, def, rig, position, velocity, yaw, hp, maxHp, alive, pathDist, lateral, state,
          target, stunTimer, flying, radius, height, shieldHp, isBoss, cloak }
```
AI: lane following (pathDist advance + lateral offset with separation; stay
inside lane width), blocker detection via `ctx.targets.nextBlocker`, target
selection per `def.targets`, per-attack-type behaviour (melee lunge, ranged
bursts with windup + line-of-sight check, sniper laser telegraph (beam windup
visible to the player!), bomber detonation, mortar arcs, menders healing,
drones strafing, stalker cloak, tank turret tracking, titan multi-attack,
overseer drone summons + sweeping beam). HP scaled by
`BALANCE.enemyHpScale(round, difficulty)`, damage by `enemyDamageScale`.
Uses robots.js rigs and drives `rig.update(dt, anim)` every frame. Footstep /
engine audio via ctx.audio with positions (rate-limited).

### game/WaveDirector.js — `new WaveDirector(ctx)` (owner: ENEMIES-AI)
```js
waves.state  // 'pregame' | 'combat' | 'between' | 'intermission' | 'victory'
waves.round, waves.totalRounds, waves.timer (seconds left in pregame/between/intermission)
waves.toSpawn, waves.aliveCount, waves.isBossRound
waves.ready()          // player ready-up: ends pregame/intermission early
waves.setRound(n), waves.skip()   // debug
```
Budgets via `BALANCE.waveBudget`, picks enemy types by `minRound` + `weight`
(weights shift toward heavier types in later rounds), respects `maxAlive`,
spawns spread over time, boss rounds every `BALANCE.bossEvery` (titan, overseer
from round 20, both on the final round of 30-round maps). Emits round / intermission
events and `announce`. Free gate repair per cleared round (`BALANCE.roundEndGateRepair`).

### game/Chokepoints.js — `new Chokepoints(ctx)` (owner: ENEMIES-AI)
Creates the 5 gates (props.gate) at `world.chokepoints`, the core visuals at cp 4,
shop terminals at cp 2 and 4 (props.terminal at `terminalPos`), registers gates in
`ctx.targets` (`blocksPath`, `pathDist`, `halfWidth`, `flyingIgnores`).
```js
chokepoints.list = [{ index, cp (world cp), gate (rig), hp, maxHp, destroyed, target, terminal }]
chokepoints.activeIndex, active() -> entry      // first standing gate
chokepoints.damageGate(i, amount, info), repairGate(i, fraction), rebuildGate(i) (disabled: always false)
chokepoints.repairCost(i, fraction) -> credits, rebuildCost(i) (disabled: -1)
chokepoints.nearestTerminal(pos) -> {index, distance, position} | null
chokepoints.repairAll(fraction)
```
Applies stats.gateArmor, gateRegen, gateMaxHpMult. Emits gate events + announce.

### game/Stratagems.js + ui/StratagemUI.js (owner: STRATAGEMS)
Hold `stratagem` (Q): menu opens (player movement paused), WASD/arrows
enter directions, matching codes filter live, wrong key → error + reset. On
full match: beacon in hand (`stratagem:ready`); left click throws (physics
arc, bounces, sticks) — Credits are paid on throw (cost × stats.stratagemCostMult);
cooldown starts (× stats.stratagemCooldownMult). After `callInDelay` the
effect resolves per `kind` (see data/stratagems.js) using props, effects,
projectiles.explode, enemies.stun, chokepoints.repairGate, weapons.giveSupportWeapon,
etc. Deployables (turrets, mines, barricade, dome) are owned and updated here,
registered as `ctx.targets` where robots can attack them.
```js
stratagems.loadout [ids] (up to LOADOUT_SLOTS = 8 per player), menuOpen, sequence [], ready (id|null), cooldowns {id: secondsLeft}
stratagems.deployables []
stratagems.debugCall(id, position)   // resolve immediately at position (testing)
stratagems.zones [], addZone(pos, r, life, color, type), smokeBlocks(a, b)   // telegraphs / areas (see Call-in expansion)
```
StratagemUI: left-side list of the (up to 8) loadout items with icon, name, arrow code
(glyphs light up as typed), cost, cooldown/insufficient-credit state.

### game/Modifiers.js — `new Modifiers(ctx)` (owner: STRATAGEMS)
```js
mods.stats        // live object starting from BASE_STATS (data/modifiers.js); systems read it every frame
mods.owned        // {id: stacks}
mods.offers       // current shop offers (ids), per terminal visit
mods.rollOffers(n = BALANCE.shopOffers), mods.reroll() (costs XP), mods.costOf(id), mods.canBuy(id), mods.buy(id) -> bool
```

### UI (owner: UI) — all DOM, styled in src/ui/ui.css
Every UI class: `constructor(ctx|opts, root)`, `update(dt)`, `dispose()`;
modals additionally `open(...args)`, `close()`, `isOpen`, optional
`pausesGame` (pause & results = true) and `closeOnEscape`.
* `ui/Menu.js` `new MainMenu({renderer, audio, input, profile, uiRoot, lastSummary, onPlay(loadout)})` with `update(dt)`, `render()`, `dispose()`.
  Owns its own 3D backdrop scene rendered with `renderer` (robot army silhouettes /
  rotating preview). Screens: Main (Deploy, Armory, Loadout, Bestiary, Settings),
  **Armory** (tabs Weapons / Stratagems / Maps with silver prices, unlock buttons,
  live 3D preview via models), **Loadout** (primary, secondary, up to 8 stratagems, map),
  **Bestiary** (robot previews + stats), Settings (sensitivity, FOV, volumes,
  quality), last-run summary banner. Silver balance always visible.
* `ui/HUD.js` `new HUD(ctx, root)` — crosshair (spread-reactive), hitmarkers,
  health bar, ammo/reserve/heat/charge, grenades, credits & XP (with +delta pops),
  round + state timer, gate status strip (5 gates with hp), active chokepoint,
  damage direction indicators, toasts (`notify`), banners (`announce`), boss bar,
  interact prompt near terminals ("[E] Upgrade Terminal"), intermission hint
  ("[B] Supply Panel"), death/respawn overlay, scope overlay, low-health vignette,
  "click to resume" when pointer is not locked, damage numbers (if enemy damage
  numbers are done in DOM).
* `ui/ShopUI.js` `new ShopUI(ctx, root)` modal: `open(terminalIndex)` shows
  `mods.offers` as cards (name, rarity colour, desc, stacks, XP cost), buy,
  reroll, owned-modifiers list, current stats summary.
* `ui/IntermissionUI.js` modal (B during intermission/pregame): gate list with
  repair (+10%/full) buttons with credit costs (destroyed gates show as lost), ammo refill, grenades,
  reinforcement purchase, "Ready" button (waves.ready()), timer.
* `ui/PauseMenu.js` modal (pausesGame): resume, settings (sensitivity/FOV/volume),
  controls help, abandon run (game.abandon()).
* `ui/ResultsUI.js` modal (pausesGame): victory/defeat, rounds, kills, silver
  earned (animated count), stats, "Return to base" → game.exitToMenu().
* `ui/StratagemUI.js` — see Stratagems.

## Testing
* `npm run dev` then open `/?play=rust_canyon&god=1&nosave=1` to jump into a run.
* `window.__GAME__` (debug API in Game.js): `spawn(type, n)`, `killAll()`,
  `credits(n)`, `xp(n)`, `god()`, `timeScale(s)`, `round(n)`, `skip()`,
  `teleport(cpIndex)`, `win()`, `lose()`, `ctx`.
* `viewer.html?kind=...` for models (see src/viewer.js header).
* `node scripts/shot.mjs "<url>" out.png` for screenshots (headless Chromium, SwiftShader).

## Co-op multiplayer (src/net/)

Online co-op for up to 4 players, **host-authoritative**, playable from the
static GitHub Pages build (no game server: WebRTC data channels).

```
src/net/protocol.js      PROTO_VERSION, tick rates, enum tables, room codes, quantisation helpers
src/net/transport.js     PeerTransport (PeerJS cloud signalling + default STUN/TURN; host peer id 'swhaip-' + CODE)
                         LocalTransport (BroadcastChannel, ?net=local — two tabs/pages of one browser, used by tests)
src/net/NetSession.js    lobby + roster + message routing; survives menu <-> game (main.js owns it)
src/net/NetGame.js       base of the in-game controllers (avatars, fx, own player state, roster)
src/net/NetHost.js       host controller: streams the simulation, applies client requests
src/net/NetClient.js     client controller: puppets, requests, mirrors
src/net/Avatars.js       remote players (PROP_FACTORIES.soldier({variant, accentIndex}) — robot trooper by default, per-pid accent colour, hp01 for hit flinches; Rocketbox soldier a/b by pid with ?models=real) + nameplates
src/net/NetFx.js         cosmetic replication (effects, positional sounds, projectiles, beacons)
src/net/NetDeployables.js client puppets of turrets / mines / barricades / domes / pods / drones
src/net/supply.js        supply-panel purchases shared by solo, host and client requests
src/net/wallets.js       personal Credits/XP wallets: RemoteWallet (host side), walletFor(ctx, pid), payAll(ctx, c, xp)
src/net/SquadHUD.js      squad list (health, status, ping, Credits), ready count — ctx.ui.squad in co-op
```

**Authority.** The host runs everything (EnemyManager AI, WaveDirector,
Chokepoints, enemy projectiles, stratagem effects + deployables, economy,
Modifiers). **Credits and XP are personal**: every player has their own wallet
(host: `ctx.economy`; each client: a `RemoteWallet` on the host, `NetHost.walletOf(pid)`,
mirrored into the client's `ctx.economy` via `wal` + roster rows). Every robot kill (and
any other income, via `wallets.payAll`) pays the **full** reward into **every** wallet;
call-ins (tower placement included), tower upgrades, supplies and shop purchases are
validated against and paid from the **requesting player's** wallet (`walletFor(ctx, pid)`);
a tower scrap refund goes to the seller's wallet and Salvage Extractor income to its owner's. **Modifiers stay team-wide**
(one set on the host, mirrored by `mod`): the buyer pays with their own XP and the
modifier boosts the whole squad. A player who leaves loses their wallet. Every
peer runs its own `Player` + `WeaponSystem` locally. Silver: every player calls
`recordRun` with the host's team summary (personal accuracy stats kept).

**`ctx.net`** = `null` in solo, else a `NetHost` or `NetClient` with
`isHost`, `isClient`, `selfPid`, `code`, `roster`, `ping`, `avatars`, and hooks
systems call: `onProjectile(p, o)`, `onBeacon(pos, color, dur)`, `voteReady()`,
`readyInfo()`, `request(kind, data)`, `playersNear(pos, r)`, `grant(pid, g)` (host),
`walletOf(pid)` / `payRemotes(c, xp)` (host),
`checkAllOut()` (host), `queueDamage(e, amount, info)`, `localFx(kind, ...args)`,
`requestStratagem(id, pos, dir)`, `renderTime()` (client).

Contract additions (all optional / backwards compatible):
* `EnemyManager`: `byId` Map, `puppet` flag, `netSnapshot()`, `netApply(rows, tm)`, `netKill(id)`;
  enemies carry `atkSeq` / `flinchSeq`; `enemy:killed` payload gains `pid` (killer, 0 = host/none).
  `spawn(type, {netId})` creates a puppet on clients (otherwise ignored there). Robots with
  `targets: 'player'` pick the nearest `ctx.targets` entry of kind `'player'` (local player + remote proxies).
* `WaveDirector`: `forceReady()` (old `ready()` behaviour; `ready()` is a squad vote in co-op), `applyNet(m)`, `remote`.
* `Chokepoints`: `applyNet(g, activeIndex)`, `remote`. Gate "failing" notify carries `team: true` (forwarded).
* `Stratagems`: `remoteCall(pid, id, pos, dir)`, `netSnapshot()`; deployables may have `net()`.
* `Projectiles.spawn({cosmetic:true})` = replica (no damage/splash); `Player`: `outOfLives`, `addLife(n)`, spawn spread per pid;
  target `velocity`. `WeaponSystem`: `fireSeq`, exported `WEAPON_SOUND`. `Modifiers.buy/reroll` are requests on clients;
  on the host `canBuy(id, pid)`, `buy(id, pid)`, `reroll(pid)` charge buyer pid's XP; `buy` emits `mod:bought {id, pid}`.
* `Game`: `o.net` session, `finish(won, reason, remoteSummary?)`; pause menu does **not** pause in co-op.

**Messages** — `{v: PROTO_VERSION, t, ...}` JSON objects (PROTO_VERSION 3: personal wallets + upgradable towers); unknown `t`/`v` are ignored,
messages arriving before the world exists are queued (only the newest snapshot of each kind kept).

| dir | t | content / rate |
|---|---|---|
| C→H | `hello` | `{proto, name, loadout}` → `welcome {pid}` or `reject {reason}` (version, full, run in progress) |
| H→C | `lobby` | roster `[{pid,name,ready,loadout,ping}]`, `map`, `state` (on change + 1 Hz) |
| C→H | `setName` `setReady` `setLoadout` | lobby edits |
| H→C | `start` | `{map, players}` — everyone starts the run with their own loadout |
| both | `ping`/`pong`, `bye` | 1 Hz RTT; 15 s silence = disconnected |
| H→C | `s` | robots @15 Hz `{tm, e:[[id,type,x,y,z,yaw,state,hp,maxHp,shield01,cloak,aimYaw,aimPitch,attackT,speed,atkSeq,flinchSeq,flags,lx,ly,lz,mode,modeT,xflags,upX,upZ]], z?:[[acid pools]]}` (flags 1 boss, 2 laser, 4 stunned; mode = `NET_MODES` index; xflags 1 buffed, 2 green buff, 4 hologram; shield01 = dome hp for dome robots) — clients interpolate 120 ms behind the host clock |
| H→C | `k` | robot killed `{id, by, hs}` |
| H→C | `ps` | all player states @20 Hz `{l:[[pid,{x,y,z,yaw,pitch,vx,vy,vz,w,f,a,cr,hp,mhp,lv,out}]]}` |
| C→H | `p` | own player state @20 Hz `{s}` (host keeps a `ctx.targets` proxy per client) |
| H→C | `w` | round/world @5 Hz `{st,r,tr,tm,ts,ac,boss,g:[[hp,max,dead]],ai,of,pu,rdy,ro}`; `ro` rows `[pid,name,hp,maxHp,alive,out,ping,lives,credits,xp]` |
| H→C | `wal` | that client's own wallet `{cr, xp}` (sent the frame it changes, and right after each request) |
| H→C | `d` | deployables @10 Hz `{l:[[nid,kind,x,y,z,yaw,aimYaw,aimPitch,hp01,t,firing,fireSeq,param(,tier,owner,spent,charge,active,dead)]]}` — towers and their units add the 6 tower fields |
| both | `fx` | cosmetic batch @20 Hz (see NetFx.js header: explosion, beam/laser, tracer, muzzle, fire, smoke, positional sound, projectile, beacon); host relays client fx to the other clients |
| H→C | `ev` | forwarded event `{n, p}`: announce, notify (team), round/intermission/pregame events |
| H→C | `mod` | team modifier bought `{id}` — every peer runs `mods.apply(id)` (per-player side effects) |
| H→C | `hurt` | damage to that client's player `{a, x,y,z, ty}` |
| H→C | `grant` | personal item `{k: ammo\|grenade\|life\|supply\|weapon\|heal}` |
| C→H | `dmg` | damage requests (every frame with hits) `{l:[[enemyId, amount, type, part, flags(1 head,2 crit,4 splash), armorPierce, px,py,pz]]}` |
| C→H | `strat` | beacon landed `{id,x,y,z,dx,dz}` → `sack {ok, reason}` (host checks that player's cooldown + that player's own credits) |
| C→H | `buyMod` `reroll` `supply` `ready` | requests → `rq {ok, text}` |
| C→H | `tup` `tsell` | tower upgrade `{nid, tier}` (tier = the one the player saw) / scrap `{nid}` → `wal` then `rq {ok, text, ref?}`; the host validates against and charges the requester's own wallet (upgrade) or refunds 50% to the seller's wallet (scrap, owner only; `ref` = refund, which the client takes back out of its run-stats income); the tier reaches everyone through `d` |
| H→C | `over` | `{won, reason, s: summary}` — results on every peer |

**Flow.** Run end is decided by the host only (core lost, all squad members out of
reinforcements, victory, host abandons). Host leaving ⇒ clients get a notice and
return to the menu. Client leaving ⇒ host removes its proxy + avatar. A player out of
lives spectates; a squad-mate can buy them a reinforcement at the supply panel.
Hidden tabs keep a co-op simulation ticking from a timer (main.js).

**Testing co-op.** `?net=local` switches to the BroadcastChannel transport (default code
`LOCAL`): open `/?coop=host&net=local&autostart=rust_canyon&players=2` and
`/?coop=join&net=local` in two tabs. `node scripts/coop-smoke.mjs <baseUrl> [outDir]`
drives two pages of one browser context through a whole co-op run (puppets, damage
requests, sync, requests, results, host leaving). `window.__NET__ = {session, coop}`.

## Later additions (art, co-op and QA pass)

- **Hit spheres:** every robot rig gets extra `limb` hitboxes from `models/robots/hitboxFit.js` (cached per type). EnemyManager computes world hit centres lazily: `hitCentersOf(e)`, invalidated by `e.hitDirty`.
- **Rig hooks:** `rig.onStep(index, heavy)` (footfalls/slams → camera shake, sounds), overseer `rig.summon()`, rigs expose `def` and `B` (bones by name). Prop rigs all have `dispose()`; `PROP_FACTORIES.soldier` is the co-op squad-mate model.
- **Flyovers:** `Stratagems.spawnFlyover(start, dir, eta)` flies the gunship for airstrike/napalm; replicated to clients as NetFx entry `'G'`.
- **Transport:** PeerJS data goes over a raw channel with our own JSON + chunking (no 16 KB limit). `transport.grace(ms)` gives a loading peer extra time before it is treated as gone. `?peerserver=host[:port][/path]&peersecure=0|1` points at a self-hosted PeerServer.
- **Tests:** `scripts/coop-smoke.mjs <url> <outDir> [--peer=host:port/path]` runs two players over the local transport, or real WebRTC against a local PeerServer. `node src/core/audio/selftest-run.mjs <url>` checks every synthesized sound.
- Dev-only pages (not in the build): `src/models/qa/robots.html`, `src/models/props/qa.html`, `src/models/weapons/debug.html`.

## Realism, movement & gun-handling pass

### A. Quality + render pipeline — `src/render/` (owner: RENDER)
`quality.js`: `QUALITY` (low/medium/high/ultra), `PRESET_NAMES`, `QUALITY_CHOICES` (+'auto'),
`resolveQuality(name, renderer, settings?)` → fresh `q`, `isDirect(q)`, `presetForGpu(name)`, `gpuName()`,
`GFX_DEFAULTS` (per-feature overrides in profile.settings: `gfxScale, gfxShadows, gfxAO, gfxAA, gfxBloom,
gfxDynRes, gfxBrightness, fxVignette, fxGrain, fxChroma`). `q` fields (read them with defaults):
`name, requested, pixelRatio, shadows, shadowSize, shadowDistance, shadowCascades, shadowSoft, bloom, ao, aoFull,
aa ('none'|'fxaa'|'smaa'; 'taa' → smaa), grade, cameraFx, vignette, filmGrain, chromaticAberration, texRes,
anisotropy, envRes, grassDensity, detailDensity, particleScale, maxLights, dynRes, renderScale, brightness,
volumetrics, dof`. **'auto'** (default for new profiles; old 'high' profiles migrate to it) picks from the GPU
name (SwiftShader / llvmpipe / mobile → low, integrated → low/medium, discrete → high/ultra), stores it in
`settings.autoQuality`, and the pipeline steps down a preset when frames average > 24 ms with dynamic
resolution already at its 0.6 floor. URL test overrides: `&quality= &dynres &ao &aa &rscale &shadows &bloom &grade &camfx`.

`pipeline.js` `RenderPipeline` = `ctx.render`: `q, renderer, composer (= this), passes [names], depthTexture
(DepthTexture of the main scene, copied after opaques — null on 'low'), near, far, softUniforms {tDepth,
cameraNear, cameraFar, resolution, depthTexel}, setQuality(name?), applySettings(), stats() {preset, passes,
calls, triangles, programs, internal, dynScale, frameMs, shadowMap, prewarmMs...}, prewarm(extraObjects),
attachWorld(world), render(), setSize(), debugView ('ao'), dispose()`.
Frame: scene → HDR target (+ mid-frame depth copy + GTAO half/full res) → viewmodel (depth clear, never AO'd)
→ bloom (max-channel, sky-masked) → composite (white balance, exposure, AgX/ACES/Neutral, lift/gamma/gain,
contrast, toe, saturation, vignette, CA, grain, dither) → SMAA/FXAA. **'low' draws straight to the canvas**
(no post passes; tone mapping in the material shaders; canvas MSAA). Per-map look from `scene.userData`:
`exposure, toneMapping ('agx'|'aces'|'neutral'), grade{...}` (replace the object to change it — it is merged once).
The viewmodel scene shares the main scene's environment map and follows the sun's colour / direction
(`vmScene.userData.lights = {hemi, key, rim}`). `setQuality` re-applies live, calls `world.setQuality(q)` and emits
`quality:changed`. `settingsUI.js` `mountGraphicsSettings(el, {settings, render?})` — main-menu Settings and the
in-game pause menu (live there).
**Shader warm-up:** `Game._prewarm` builds one robot of each type in view behind the loading screen and
`pipeline.prewarm` compiles scene + viewmodel against the real output target (HDR target / canvas), forces hidden
parts visible, and draws two frames (lazy first-render material patches + shadow-depth variants). The warm-up rigs
are kept (off-scene) until the run ends so their programs are not released.

### B. Assets — `src/core/assets.js` (owner: WORLD)
`assetUrl(path)` (BASE_URL-relative → works under a GitHub Pages subpath), `loadTexture(path, {srgb, repeat,
anisotropy, mipmaps})`, `loadHDR(path, {float})`, `loadJSON`, `loadManifest`, `hasPBRSet(id, res)`,
`loadPBRSet(id, {res, anisotropy})` → `{map, normalMap, roughnessMap, metalnessMap, aoMap, arm}` (ARM packed, '2k'
falls back to 1k), `preload(list, onProgress)`, `retain/release` (ref-counted GPU memory). All cached, all shared
(`userData.shared`), **never reject** (null → procedural fallback). Files: `public/assets/{hdri,tex,mat}/`,
`manifest.json`, `CREDITS.md` (every file with source URL + CC0 licence). Build scripts:
`src/world/tools/build_assets.py`, `src/models/tools/build_material_assets.py` (note: the world script
rewrites CREDITS.md; `mat/CREDITS.md` keeps the materials section).

### World additions (owner: WORLD)
HDRI sky + image-based lighting per theme (sun extracted from the HDRI), photographic PBR floors/cliffs/props,
baked sky visibility, texel-snapped shadow box sized from `q.shadowDistance`, instanced grass/detail scaled by
`q.grassDensity/detailDensity`, weather scaled by `q.particleScale`. `world.setQuality(q)`,
`world.skyVisibility(x, z, y)`, `world.look`; `preloadMapAssets(mapDef, q)` (MapBuilder export; main.js starts it
as soon as a deploy begins). `world.hemi` is now low intensity (the HDRI provides ambient light).

### Model materials (owner: MATERIALS) — `src/models/materials.js`
`surfaceLayer(mat, opts)` patches Standard/Physical materials with photographic detail, curvature edge wear,
rust, dust and mud (triplanar or UV); `copySurface`, `envFallback`, `setSurfaceQuality(q)` ('low' = off without a
recompile, and its textures are not downloaded — Game calls it at run start and on `quality:changed`),
`syncSurfaceQuality`, `surfaceReady()` (Game waits for it, max 8 s, before the shader warm-up), `setSurfaceDirt(color)`.

### C. Player movement — `game/Player.js` (owner: MOVEMENT)
Shift (hold) sprint · second Shift press while sprinting = **tactical sprint** (faster, drains `tacStamina`,
regenerates after 2 s) · C while sprinting on the ground = **slide** (speed boost then ramping friction, ~0.9 s on
flat ground, longer downhill, limited steering; Space = slide-cancel jump keeping 88 % speed; 0.6 s cooldown; a C
press just before landing slides on touchdown; refused into a wall) · C otherwise = crouch. Movement is locked
while the call-in menu or a modal is open. A sprint is not (re)started while aiming or holding an automatic's
trigger. All tuning in the exported `MOVE` object.
```js
player.moveState      // 'idle'|'walk'|'sprint'|'tacsprint'|'slide'|'crouch'|'air'|'dead'
player.sprinting      // sprint OR tac sprint (back-compat)   player.tacSprinting, sliding, grounded, crouching
player.slideK, crouchK // 0..1 smoothed poses               player.tacStamina 0..1
player.velocity       // world m/s                          player.slideDir (unit XZ)
player.breakSprint()  // -> 'sprint'|'tacsprint'|null; sprint stays off until Shift is pressed again
player.lastSprintState, sinceSprint, stepPhase (bobT alias), jumping, landImpulse (0..1, decays), landSeq,
lastFallSpeed, lookDelta {x, y} (this frame's mouse look)
```
Camera: stride-locked head bob, spring landing dip scaled by fall speed, FOV +6 sprint / +10 tac / +7 slide,
strafe roll, slide eye height ≈ 0.87 m with a lean. Sounds: `slide` (scrape), `jump`, `land`, `footstep`.

### D. Viewmodel + gun handling (owner: GUN-ANIM) — `models/weapons/{rig,hands,anim,reloads}.js`, `game/WeaponSystem.js`
Articulated robot hands (tan plated fingers, steel joints, armoured mechanical forearms with a cyan light strip, matching the
third-person trooper; material remap `ROBOT` in hands.js) fitted to each gun by a contact solver (`rig.nodes.gripR/gripL`), 2-bone arm IK.
Skinned realistic arms (`models/player/fpArms.js`, Rocketbox gloves + sleeves from `public/models/player/arms.glb`)
replace the procedural robot hand/arm meshes once loaded, opt-in with `?models=real` (default keeps the procedural ones): the hand skeleton is
measured from the bind pose and passed to `fitGrip(opts, side, skel)`, the rig's Hand objects become mesh-less joint
frames, and `FPArms.update(hands, arms)` copies wrist / finger / elbow / shoulder frames onto the bones each frame.
`rig.skinned` tells which is active. Sleeves are tapered and re-weighted at load so the cuffs never cover the hands.
`rig.update(dt, s)` state (WeaponSystem reuses one object): `ads, moveSpeed01, speed, strafe, fwd, sprint,
tacSprint, slide (slideK), crouch, grounded, jumping, landImpulse, lookDX, lookDY, lookDelta, lookYawRate,
lookPitchRate, wallDist, inspect, firing, reloading, reloadKind, reloadT, holster 0..1, equipT 0..1, bobPhase,
time, charge, heat, ammo, magSize, sprintOut`. Rig: `startReload(dur, kind)`, `equip()`, `prof`, `weights`,
`wallReach`, `lowerK`, `inspectDuration`. Per-class pose profiles (sprint = gun angled down; tac sprint = gun
flipped up beside the head in the trigger hand, support hand pumping; slide; wall lower; crouch; draw; inspect)
in `anim.js`; tactical vs empty reload variants in `reloads.js`.
WeaponSystem: firing or ADS while sprinting calls `player.breakSprint()`; shots wait
`handling.sprintOutTime` (`tacSprintOutTime` after a tac sprint); a trigger tap made during sprint-out is
buffered and fires when the gun is up (one shot for automatics). Fire + ADS allowed while sliding. F = inspect
(cancelled by any action). Near a wall the gun lowers and cannot fire when fully pulled back. Weapon switch =
holster then draw. Exports `handlingOf(def)`; fields `sprintOutLeft, inspecting, pendingSlot, wallDist,
reloadKind, fireSeq`. Data: `def.handling {sprintOutTime, tacSprintOutTime, drawTime, holsterTime, inspectTime}`,
optional `def.reloadTimeTactical` (default 0.84 × reloadTime). World hits pass `{surface}` to `effects.impact`
(object `userData.surface`, or 'metal' for metallic materials).

### Effects additions (owner: FX) — `game/Effects.js`, `game/fx/`
One instanced GPU particle system (sun/sky-lit smoke, soft particles via `ctx.render.depthTexture` with a fallback
when it is null, blackbody fire, close-to-camera fade). `impact(point, normal, kind, {surface})` (surface
'sand'|'dirt'|'rock'|'snow'|'ice'|'concrete'|'asphalt'|'metal'|'grass'; default guessed from the map),
`trail(pos, kind, dt, owner)`, `setQuality(q)` (also on `quality:changed`: particle counts × `q.particleScale`,
light pool = `q.maxLights`), `stats()` (+ `lights`, `soft`). ParticlePool: `MODE.DECAL`, `RAMP.EMBER`,
`makeSharedUniforms`, options `shared`/`onRender`, `setLowQuality()`.

### E. Co-op (owner: MOVEMENT)
Player state messages (`ps` / `p`) carry optional `ms` = index into `MOVE_STATES` (protocol.js; older peers → 'idle',
no protocol version bump). `Avatars` passes `{moveYaw, sprint, tacSprint, slide, air, moveState}` to
`PROP_FACTORIES.soldier` `update(dt, s)` (sprint pose, tac sprint with rifle beside the helmet, slide, in-air).
`props/soldier.js` shows the procedural robot trooper (`props/soldierProc.js`, the default). With `?models=real` it swaps in a Microsoft Rocketbox
soldier (`models/player/soldierRig.js`: `soldier_a|b.glb` + `anims.json` clips baked by `player/bake.js` via
`player/qa.html?bake=1`; AnimationMixer state machine idle/walk/run/sprint/crouch/slide/jump/death with
speed-matched playback, legs turned to the travel direction, aim pitch on the spine, gun in the right hand,
2-bone IK arms + finger grip) when the assets load. `player/qa.html`
(no params) is the pose viewer (`window.api.shot({st, cam, accent, seq})`; `seq` plays timed state changes for
transitions). The robot trooper (soldierProc.js): T-visor helmet with a scanner sweep, pauldrons, chest reactor core,
power pack with twin thrusters (fire in the air / slide / sprint), accent light strips in the player's colour
(TROOPER_ACCENTS). Motion: directional legs (strafe / backpedal, torso keeps the aim), planted feet + step-to-turn,
lean into acceleration and bank into turns, landing squash, hit flinch + sparks, relaxed low-ready and idle fidgets
(look-around, weapon check), boot-up visor on spawn, shutdown death (visor flickers out, sparks, knees buckle).

### Tests
`scripts/smoke.mjs <url> <outDir>` adds: movement (sprint → tac sprint → slide → slide-jump), gun handling
(inspect + cancel, fire breaks a sprint with a sprint-out delay and the buffered tap fires, ADS while sliding) and
one load per preset (`auto` must resolve to `low` on SwiftShader, low/medium/high/ultra render without errors).
`scripts/coop-smoke.mjs` checks slide / tac-sprint replication (`host_sees_client_{slide,tacsprint}.png`).

## Towers (owner: TOWERS) — `src/data/towers.js`, `src/game/towers/`, `src/models/props/towers/`, `src/ui/TowerUpgradeUI.js`
30 call-in towers (the 3 original sentries + 27 new), every one upgradable in the field Mk I → Mk V.
* **Data** `data/towers.js`: `TOWERS[id] = {name, role, model, behavior, code, creditCost, cooldown, silverCost, blurb,
  base, tiers[4] (cumulative overrides), perks[5], show[]}`; `towerParams(def, tier)` (cached), `upgradeCost(def, tier,
  creditCost)` = creditCost × `UPGRADE_MULT[tier-1]` (0.7 / 1.1 / 1.6 / 2.4, × `stratagemCostMult`), `SELL_REFUND` 0.5.
  `data/stratagems.js` generates the call-in entries (kind `turret`, category `tower`) so armory / loadout pick them up.
* **Runtime** `Stratagems.towers` = `TowerManager`: `deploy(sdef, pos, pid, paid)`, `upgrade(nid, pid, expectTier)`,
  `sell(nid, pid)` (owner only, 50 % of everything paid), `netRows(out)`, `infoList()`. Towers are permanent until
  destroyed or scrapped. Each `Tower` drives a behaviour from `game/towers/behaviors.js` (gun, lob, chain, beam, cryo,
  flame, missile, field, emp, gravity, fence, grinder, aegis, repair, amp, radar, decoy, extractor, minelayer, hive, wall,
  uplink = orbiting gunship, depot = lane rover, orbital). Targeting uses `enemies.queryInto` on timers and skips dead /
  cloaked (>0.7) robots; robots attack towers through `ctx.targets`. Status effects: `enemies.applyStatus(e, 'slow' |
  'vuln' | 'shred', amount, dur)`. Gate shields hook `chokepoints.absorb`.
* **Credits** only through `game/towers/economy.js` (`canAffordTower`, `spendTowerCredits`, `grantTowerCredits`), which
  resolve the acting player's wallet with `net/wallets.js` `walletFor(ctx, pid)`: solo / host's own = `ctx.economy`, a
  client (on the host) = its `RemoteWallet`. Upgrades are charged to the requester, scrap refunds and Extractor income go
  to the requester / owner; a departed owner's income is dropped.
* **Models** `PROP_FACTORIES.tower_*` built on `towerKit.js` (`towerRig`, `attachTierKit`): `rig.setTier(t, animate)`,
  `rig.tier`, `rig.muzzles` / `rig.activeMuzzles`, `update(dt, {aimYaw, aimPitch, firing, hp01, deployT, charge, active,
  radius, spin, speed, tier})`. Shared tier kit: Mk II plating, Mk III coils, Mk IV radar mast, Mk V anti-grav hover +
  holo rings; tier colours white / green / blue / violet / gold. The original `turret_*` rigs get the kit too.
  Units: `tower_craft` (gunship), `tower_rover`, `tower_drone`. Viewer: `viewer.html?kind=towers&tier=5[&ids=a,b]`.
* **UI** `TowerUpgradeUI`: look at a tower within 5 m → prompt; tap E = card (stats now → next, Upgrade [E], Scrap [X]
  twice), hold E = upgrade. Co-op clients send `tup` / `tsell`.
* **Tests** `scripts/smoke.mjs`: deploys all 30, upgrades each to Mk V (exact charges), sells (refund), checks every
  attack tower damages robots alone at Mk I and that the gunship and rover deal damage. `scripts/coop-smoke.mjs`: client
  upgrades Mk I → V (charged to the client's own wallet, not the host's), tier + model replicate, owner-only scrap
  (refund to the seller's wallet), gunship and rover replicate.
## Robot expansion (owner: ROBOTS-EXPANSION)
54 extra robot types in `src/data/enemiesExpansion.js` (merged into `ENEMIES` after the base 15 so their snapshot
indices stay stable). Every mechanic is data-driven; the header of that file documents the schema (`pack`, `split`,
`summonOnly`, `lifetime`, `static`, `targets: 'turret'|'trap'`, `targetMult`, `leap`, `burrow`, `climb`, `charge`,
`dive`, `bombsGates`, `bubble`, `aura`, `jam`, `smoke`, `holo`, `summon`, `blink`, `phase`, `resist`, `regen`,
`deploy`, `miniBossRound`; attack types `flame | sweep | hack | pull | emp | arc | bomb` + mortar `burst`/`pool`,
projectile `pellets`, beam `pierceShield`, secondary `salvo`).
* **Models** — `src/models/robots/expansion/<family>.js` export `BUILDERS` (merged in `models/robots.js`). Rigs follow
  the RobotRig contract plus `anim.mode` ('' | leap | burrow | burrowed | emerge | charge | deploy | deployed | climb,
  with `anim.modeT` 0..1) and an optional one-shot `rig.summon()`. Channelled attacks keep `state === 'attack'`.
* **AI** — `game/enemyAbilities.js` (`AbilityMethods`, mixed into `EnemyManager.prototype`) runs modes, channels,
  specials, zones (fire / acid / smoke areas; `e.cloak > 0.7` hides robots in smoke or underground from sentries and
  the minimap) and the group pass (auras, domes, jammers). `game/enemyFx.js` draws domes (per-dome shader), instanced
  aura / jam rings, buff markers and acid pools, and the shared hologram material for Mirage decoys (decoys pay
  nothing: `enemy:killed` with `source: 'self'`).
* **Hooks** — `Chokepoints.shieldDown(i, s)` (EMP / hack: gate shield off, `shieldBlock` passes, replicated in `w.g`);
  turrets are offline while their target has `disabledT > 0` (ticked by EnemyManager); `ctx.enemies.jammedAt(pos)`
  stalls pending call-ins; `target.pull(dx, dz)` drags a player (displacement; remote players get `push {x,z}`);
  `HIT_PARTS` gains `bubble` (dome hit). Mini-bosses are queued as `'*id'` on their `miniBossRound` and spawn with a
  boss bar; a `pack` pick spawns n side by side; new types debut at ~35 % weight and ramp over 3 rounds.
* **Perf** — animation LOD (every 2nd / 4th frame beyond 55 / 100 m, every 6th off screen), shadows off beyond 45 m,
  `m_decal` meshes hidden beyond 30 m. `node scripts/perf-robots.mjs <url> [n] [ids]` measures enemy-update ms and
  draw calls with n robots.
* **Tests** — `node scripts/robots-smoke.mjs <url> [ids]` spawns every type in front of gate 0 (with an MG sentry),
  checks a real model is built and that it attacks; `coop-smoke.mjs` checks every type mirrors on the client.
movement edge cases (call-in menu opened mid-slide locks movement while WASD types the code, a pause modal
mid-slide leaves nothing stuck, death mid-slide respawns cleanly with the FOV restored, tac-sprint-out > sprint-out)
and one load per preset (`auto` must resolve to `low` on SwiftShader, `low` must run no post pass,
low/medium/high/ultra render without errors).
`scripts/coop-smoke.mjs` checks slide / tac-sprint replication (`host_sees_client_{slide,tacsprint}.png`). Its waits
are stretched 3x for software rendering (two SwiftShader pages run at ~1 fps); `COOP_SMOKE_SLOW=1` restores the
nominal timeouts. Run the two tests one at a time against `npx vite build && npx vite preview --port 5300`.

### Integration / QA notes
* **Deploy:** `base: './'` + `assetUrl()` — the build was served under `/Sir-We-Have-An-Idiot-Problem/` and every
  map loaded at low and high with no 404 (no absolute `/assets/...` URLs anywhere).
* **Shader warm-up** also builds a *cloaked* copy of every type with `def.cloak` (cloaked = transparent materials =
  separate programs + shadow-depth programs); without it the first stalker compiled shaders mid-fight.
* **'auto'** strips `(R)`/`(TM)` from the GPU name before matching (Iris Xe → medium, Arc A7xx → high); GTX 5xx–9xx /
  GT cards → medium.
* **Local co-op transport:** a newly knocked peer gets 15 s of grace before the 6 s heartbeat timeout (a joining page
  often blocks for seconds compiling menu shaders right after knocking; it used to be dropped and its `hello` ignored).
* **Perf reference** (rust_canyon, 1280x720, headless SwiftShader; calls/tris from `renderer.info`, update = `game.update` ms):

  | preset | passes | calls 0 / 100 robots | tris 0 / 100 robots | programs | update @100 |
  |---|---|---|---|---|---|
  | low | direct to canvas (MSAA), no AO/grade | 243 / 1798 | 244k / 1.08M | 74 | 7 ms |
  | medium | HDR, depth copy, bloom, composite, FXAA | 357 / 3161 | 384k / 1.97M | 84 | 7 ms |
  | high | + GTAO half, SMAA | 381 / 3490 | 413k / 2.15M | 89 | 8 ms |
  | ultra | GTAO full | 412 / 3500 | 497k / 2.23M | 90 | 7 ms |

  Draw calls at 100 robots match the pre-overhaul build (low 1746, high 3172). No per-frame allocations show in heap
  sampling (~200 KB over 12 frames, all event-time).


## Armory expansion (owner: WEAPONS-EXPANSION) — `src/data/armory.js`, `src/models/weapons/{forge,catalog}.js`
40 extra player guns (32 primaries, 8 sidearms, 300–6500 silver), merged into `WEAPONS` by `data/weapons.js`
(class order kept, support weapons last). Same def fields as before, plus (documented at the top of armory.js):
- `fireMode: 'burst'` + `burst {count, interval}` (fireRate = bursts/s); `'beam'` continuous hitscan ticks
  (`beam {color, width, flame}`, pierce, ammo or heat per tick, `soundGap` rate-limits the fire sound).
- `spinUp / spinDown / spinMin` (rate 30–100 % with spin; the rotary also pre-spins on ADS; `spinSound` loop);
  rig state gets `st.spin` (barrel node + glows), `st.lock` (0..1 lock-on progress).
- `action: 'bolt'` (bolt cycled after every shot: left hand works the handle, `bolt_cycle` foley).
- `ricochet: n` world bounces that bend toward the nearest robot within 26°, ×0.85 damage per bounce.
- `status {kind:'burn', dps, dur}` damage-over-time (type `fire`, 4 ticks/s, `info.dot` keeps hit markers quiet
  until the kill; works on co-op clients via the normal damage queue) or `{kind:'slow'|'vuln'|'shred'}` →
  `enemies.applyStatus` (host only).
- charge guns: `chargeRelease:'partial'` + `minCharge` (damage × charge), `chargeSound`/`chargePitch`.
- projectile extras (Projectiles.js `spawn`): `homing {turn, target}`, `stick` (fuse s after sticking to a robot
  or wall), `cluster {count, damage, radius}` (bomblets on impact), `proximity` (m). Launcher `homing.hip=false`
  locks after 0.6 s of ADS on a robot (radar ping); `hip=true` picks the robot nearest the crosshair per shot.
- `sound / soundPitch / soundVol`; `WEAPON_SOUND` (also used by net/Avatars.js) is filled from `def.sound`.
- `tracerChance`, `tracerWidth`, `casingless`, `traits[]` (armory detail line).
Models: `forge.js` archetypes (forgeRifle — rifle/bullpup/pump/bolt/energy styles, forgeBreak, forgePistol,
forgeRevolver, forgeMinigun) configured per gun in `catalog.js`; registered in `models/weapons/index.js`.
Armory thumbnails `public/ui/weapons/<id>.png` (ortho side view, 480 px/m, transparent, muzzle right).
Placeholder sounds (`suppressed`, `bolt_cycle`, `minigun_spin` loop) are tagged `TODO(@aduracak): audio pass`.
Co-op: a client's `enemies.applyStatus` on a puppet is sent to the host (`NetClient.queueStatus` → `['s', id,
kind, amount, dur]` inside the 'dmg' list, `STATUS_KINDS` in protocol.js, clamped on the host). Projectile
replicas carry homing target id + turn, sticky fuse and proximity radius (tail of the NetFx 'p' entry), so every
peer sees the same curve / stuck charge; cluster bomblets are spawned by the owner and replicate on their own.
`scripts/smoke.mjs` step "armory: every gun…" equips every non-support gun, aims, fires, reloads, inspects.
## Call-in expansion (owner: STRATAGEMS) — `src/data/callins.js`, `src/data/supplies.js`, `src/game/callins/`
18 offense + 12 supply call-ins (merged into `STRATAGEMS`, so armory / loadout / uplink pick them up) and 8 more
intermission supplies.
* **Data** `data/callins.js`: usual fields + `incoming` ('orbital' | 'jet' | 'pod' | 'artillery' | 'siren' arrival
  sound), `flyover` (gunship pass), `zone` (telegraph radius shown on the ground + minimap during the call-in delay),
  `who` ('personal' | 'squad' | 'team', prefixed into `desc` and tagged in the uplink), `icon` (sprite id = call-in id).
  Supply codes start with ◀, the new offense codes with ▲/▶; the prefix check in data/stratagems.js covers them.
* **Handlers** `game/callins/offense.js` (`OFFENSE_HANDLERS`) and `supply.js` (`SUPPLY_HANDLERS`), one per `kind`,
  `handler(S, def, pos, dir, pid)`; `Stratagems._resolve` falls through to them. Host / solo only; visuals via
  `ctx.effects` (replicated by NetFx), pods / drones as deployable rows (`drop_pod`, `repair_drone`, `unit_drone`).
  Timed effects use `common.every(S, fn)` (a deployable that runs until fn returns false).
* **Safety**: strikes never damage gates, the core or towers. Friendly fire is `common.squadFF` — every squad member
  (local player and remote proxies) takes the Projectiles.explode rule (35 % × 50 % at the centre, nothing past 80 %
  of the radius); strikes call `projectiles.explode(..., {ff: false})` so the host's own player is not hit twice. DoT
  areas (gas, fire, laser spot) hurt players at 20 %. Sunbreaker is lethal inside ~19 m by design.
* **Zones** `Stratagems.addZone(pos, r, life, color, type)` — ring + disc mesh (shared geometries), `zones[]` drawn by
  the minimap; on the host recorded as NetFx `['Z', x,y,z, r, color, life, typeIdx]` (`ZONE_TYPES` = strike, gas,
  smoke, fire, heal). Clients never create zones themselves (their beacon telegraph comes back from the host).
  `smoke` zones block robot line of sight (`EnemyManager._los` → `Stratagems.smokeBlocks`).
* **Personal buffs** `game/callins/buffs.js` `applyBuff(ctx, g)` on the local player: `ammo, gr, heal, sh` (overshield,
  absorbs damage first, cap 250, cleared on death), `sp/spT` (speed), `ar/arT` (damage taken), `life`, `txt`.
  `giveBuff(ctx, who, g)` applies locally or sends `grant {k: 'buff', ...g}` to that client (net/supply.js applyGrant).
  Player fields: `overshield`, `speedBoostT/Mult`, `armorBuffT/Mult`; HUD shows them next to health.
* **Who pays**: always the caller's own wallet (`_throw` / `remoteCall`, unchanged). Squad crates give one pull per
  squad member until the uses run out; medic station / stim reach everyone in range; Salvage Cache pays every wallet
  (`payAll`); gate crew / maintenance pulse / tower overhaul are team world state.
* **Weapon pods** (LMG / Thumper / Rail Lance) reuse the `weapon` kind → `weapons.giveSupportWeapon(id)` (slot 3);
  WeaponSystem is unchanged.
* **Intermission supplies** `data/supplies.js` `INTERMISSION_SUPPLIES` ({id, cost, grant | weapon | towers | xp, need?});
  `net/supply.js` prices and applies them (buyer's wallet; `towerkit` repairs every tower, `intel` adds XP to the
  buyer's wallet); IntermissionUI lists them after the basics.
* **Tests** `scripts/smoke.mjs` step "expansion call-ins": every new offense call-in via `debugCall` on stunned robot
  clusters must deal damage (smoke must create a LOS-blocking zone), every supply call-in and intermission supply must
  apply (exact charge), every new call-in has an icon. `scripts/coop-smoke.mjs`: the client calls Cluster Payload +
  Munitions Crate paid from its own wallet; the telegraph zone, bomblet blasts and pod replicate and the crate restocks
  the client. `window.__GAME__.data` exposes the call-in / supply tables for tests.
## Boss expansion (owner: BOSSES) — `src/data/bosses.js`, `src/game/bossBrain.js`, `src/game/bossFx.js`, `src/models/robots/bosses2/`
9 set-piece bosses + 3 scripted mini-bosses + 2 summoned parts, appended to `ENEMIES` after the expansion roster
(older co-op type indices unchanged). The header of `data/bosses.js` documents the schema.
| id | name | tier / round | signature | weak point |
|---|---|---|---|---|
| citadel (+ citadel_pylon) | Citadel — walking fortress | 1 (r10) | shield pylons (boss ×0.08 dmg while any stands), stomp shockwave, mortar barrage on towers, siege shot at the gate | belly reactor `core`, ×1.2 → ×3.5 once the belly plates break |
| broodmother (+ brood_pod) | Brood Matriarch — swarm queen | 1 | nibbler / kamikaze swarms, acid barrage pools, egg pods that hatch skitters after 9 s, frenzy leap | egg sac `rear` |
| stormcrow | Stormcrow — strike gunship (flyer) | 1 | lane-long strafing runs, rocket barrage, drone drops | rear engines `rear` |
| earthshaker | Earthshaker — burrowing drill | 2 (r20) | burrows (untargetable), a ring tracks its prey then erupts (×1/×2/×3 per phase) + shockwaves | head vents `core`, **gated**: only while surfaced |
| override | Override — hacking monolith (flyer) | 2 | tethers lock towers (interrupt with 4 % of its hp in damage) then shut them off, EMP nova, holograms, live grid fields | heart `core` (rings open per phase) |
| heliostat | Heliostat — solar tripod | 2 | sweeping heavy beam, focused lance on gates, spinning knee-high beams (jump them), flares | lens `core` |
| leviathan | Leviathan — drone carrier (flyer) | 3 (r30) | hangar bays open (weak point exposed) + drone launches, kamikazes, bombs, carpet strafe | reactor `core` ×4–5, **gated**: only while bays are open |
| gatecrusher | Gatecrusher — siege ram | 3 | telegraphed charge down the lane (gates ×9), rockets, exhaust fire fields, quake | engine block `core` after the plough breaks |
| voltarch | Voltarch — tesla colossus | 3 | electrified ground fields (towers flicker off), lightning barrage, EMP overload, thunder ring | chest capacitor `core` |
| ripper / siren / crucible | mini-bosses (r8 / r13 / r23, then regular picks) | — | leap + scythe spin + dash / tower hacks + sonic ring + jammer / slag fields + slam + flame | `core` |
* **Schedule** — `bossesForRound(round, totalRounds, used)`: rounds 10–19 pick from tier 1 (incl. titan), 20–29 tier 2 (incl.
  overseer), 30+ tier 3, no repeats within a run while a tier has fresh bosses; the final round of a 20+ round map and every
  round ≥ 40 bring a second boss from the tier below. `WaveDirector.usedBosses / roundBosses`; the round banner names them.
* **HP** — boss rounds keep the old boss curve (`enemyHpScale` × (1 + (round − 10)/30)); bosses, scripted mini-bosses and
  pylons also scale with the squad (`BALANCE.playerMult`). Rewards: `def.credits / xp` (× killCreditMult / killXpMult, paid to
  every wallet) — 1000–1800 Credits / 650–1100 XP base; bossesKilled feeds Silver. A bounty toast names the payout.
* **Brain** (`bossBrain.js`, mixed into EnemyManager): `e.bk = {phase, mv, cds, gcd, intro, stagger, shielded, weakOpen}`.
  `_bossStep` runs before the normal AI; intro (2 s, banner + shake, no control lock), stagger (1.2 s) on each phase
  change (banner, `boss_phase` stinger, `rig.setPhase(i)`, `onEnter` moves fire at once, armour / speed / cooldown / weak
  overrides). One move at a time (`kit.moves`, per-phase masks + cooldowns + global cooldown); `lock` moves suspend the lane
  AI, others run alongside the regular `def.attack`. Moves: ring, slam (+ jump), barrage, field, beam, spin, charge, burrow,
  summon, shieldgen, hack, nova, strafe, siege, bays. All damaging moves are telegraphed first. Damage: `_weakMult(e, part)`
  (phase weak mult, gated by `weakOpen` for `weakGated`), `e.armorNow`, shield resist (sparks + "destroy the pylons" hint),
  weak-spot hits count as crits. `enemies.bosses` = alive bosses (double rounds), `bossAlive = bosses[0]`.
* **Telegraphs** (`bossFx.js`, `enemies.bfx`): pooled additive ground meshes — circle (fills), line (fills along), wave
  (outline, then expanding shock ring), beam (thin pulsing line → thick beam), tether; plus pylon power links and the
  shield shell. Drawn on the minimap too. Prewarmed in `Game._prewarm` (`bfx.prewarmGroup`).
* **Rig additions** (all `bosses2/*` rigs extend HeavyRig): `setPhase(i)` (cumulative, idempotent: plates break off, weak
  points glow, damage emitters) and `anim.{phase, move, moveStage ('tele'|'act'), moveT, weakOpen, shielded}`; move =
  `BOSS_MOVES` type or 'intro' / 'stagger'. Viewer: `viewer.html?kind=robot&id=<id>&phase=2&move=ring&stage=tele&mt=0.6`.
* **Co-op** — snapshot rows of scripted robots append `[phase, bflags (1 weak open, 2 shielded, 4 untargetable), move,
  stage, moveT]`; `s.tg` carries telegraph rows (`netTelegraphs()` / `netApplyTelegraphs()`); clients call `setPhase`, mirror
  armour / weak mult for local hit feedback. Banners/notifies are forwarded (`team: true`).
* **HUD** — boss bar phase pips at the thresholds, phase line (`Phase 2/3 · title · SHIELDED / WEAK POINT EXPOSED`), a
  compact second bar on double-boss rounds. Bestiary lists phases / moves / weak point for kit bosses.
* **Audio** — reuses existing ids; placeholders `boss_telegraph`, `boss_phase` in `sfx.js` (TODO(@aduracak)).
* **Tests** — `node scripts/bosses-smoke.mjs <url> [outDir] [ids]`: every kit boss through all phases (moves fire,
  telegraphs, damage dealt, weak point bonus, gated weak point shut, kill, payout, cleanup, corpse removed, screenshot).
  `coop-smoke.mjs` step "scripted boss mirrors on the client" (citadel: model, pylons + shield, phase 2, telegraphs, weak mult).
