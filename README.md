# Sir, We Have An Idiot Problem

A first-person roguelike tower defense for the browser (Three.js). Robots march
down a winding lane toward your base; hold five chokepoints, call in
turrets and orbital strikes, and upgrade your run.

**Play:** https://thatsalotofbees2.github.io/Sir-We-Have-An-Idiot-Problem/

## How it plays
- **5 chokepoints** per map, each closed by a gate. Robots attack the first
  standing gate; when it falls, fall back to the next. Lose the core (gate 5) and the run ends.
- **Rounds** — every 5 rounds there's an **intermission** to spend Credits
  (press **B**): repair standing gates, ammo, grenades, extra lives. Fallen gates stay fallen.
- **Sentries** you call in stay until robots destroy them. Every round is tougher than the last.
- **Credits** (from kills) pay for **call-ins** (bring up to 8): hold **Q**, type the arrow code
  with **WASD**, release, then click to throw the beacon.
- **XP** (from kills) buys run **modifiers** at the upgrade terminals behind
  chokepoint 3 and the core — press **E**.
- Win or lose, you earn **Silver** to unlock weapons, call-ins and maps in the Armory.

| Content | |
|---|---|
| Weapons | 9 primaries, 4 secondaries, 1 support (rocket launcher) |
| Call-ins | 14 (sentries, orbital, carpet bombing, mines, EMS, dome, napalm…) |
| Robots | 15 (grunts, runners, rangers, snipers, shields, tanks, artillery, 2 bosses…) |
| Maps | 5 (canyon, snow relay, neon city, foundry, jungle dam) |
| Modifiers | 29 run upgrades |

## Controls
WASD move · Mouse look · LMB fire · RMB aim · Shift (hold) sprint · double-tap Shift while sprinting =
tactical sprint (faster, rifle up, limited stamina that recharges) · C while sprinting = slide (Space during a
slide = slide-jump that keeps momentum; firing and aiming work mid-slide) · Space jump · C crouch · F inspect ·
R reload · 1/2/3 weapons · G grenade · hold Q + WASD call-in · E terminal · B supply panel · Esc pause

Gun handling: the gun drops while sprinting and flips up beside the head in a tactical sprint; firing or
aiming ends the sprint and the first shot waits a short, per-weapon sprint-out delay (longer after a tactical
sprint). Reloads differ with rounds left (tactical) or an empty mag; the gun lowers when you push it into a wall.

## Graphics
Settings → **Graphics** (also in the in-game pause menu, applied live): presets **Auto · Low · Medium · High · Ultra**.
*Auto* (the default) picks a preset from your GPU and steps down if the frame rate can't keep up. Low renders
straight to the screen (no post-processing) for integrated graphics; Medium adds bloom, grading and FXAA;
High adds ambient occlusion (GTAO), SMAA and longer shadows; Ultra adds full-res AO, 4K shadows and 2K ground/cliff textures.
Resolution scale, dynamic resolution, shadows, AO, AA, bloom, brightness and camera effects can be overridden
individually. Maps are lit by real HDR skies and photographic CC0 textures (Poly Haven —
see `public/assets/CREDITS.md`).

## Co-op (up to 4 players)
Menu → **Co-op** → **Host** gives you a room code (e.g. `K7QX2`); friends enter it under
**Join**. Everyone brings their own loadout; the host picks a map they own and presses
**Deploy squad**. Credits, XP and upgrades are shared by the squad, robots and call-ins
are simulated by the host, and everyone earns their own Silver. Connections are
peer-to-peer (WebRTC via the public PeerJS broker), so it works straight from GitHub Pages.
Keep the host's tab open — if the host leaves, the squad is disbanded. Between rounds the
next round starts when the whole squad is **Ready** (or the timer runs out).

## Development
```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # static site in dist/
```
- `/?play=rust_canyon&god=1&nosave=1&quality=high` jumps straight into a run (see `src/main.js`).
- `viewer.html?kind=robot&id=tank&state=walk` previews models (see `src/viewer.js`).
- `node scripts/smoke.mjs <url> <outDir>` runs a headless playtest (needs a dev server): menus, movement
  (sprint / tactical sprint / slide / slide-jump), gun handling, every robot and call-in, and every graphics preset.
- `node scripts/coop-smoke.mjs` runs a headless two-player co-op test; for manual local co-op open
  `/?coop=host&net=local&autostart=rust_canyon` and `/?coop=join&net=local` in two tabs (`net=local` = BroadcastChannel instead of PeerJS).
- Architecture and module contracts: [ARCHITECTURE.md](ARCHITECTURE.md). All tuning lives in `src/data/`
  (movement tuning: `MOVE` in `src/game/Player.js`).
- Texture / HDRI assets live in `public/assets/` (downloaded and converted at build time by
  `src/world/tools/build_assets.py` and `src/models/tools/build_material_assets.py`; nothing is fetched from
  third-party hosts at runtime).

Pushing to `main` deploys to GitHub Pages via `.github/workflows/deploy.yml`.
