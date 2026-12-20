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
WASD move · Mouse look · LMB fire · RMB aim · Shift sprint · Space jump · C crouch ·
R reload · 1/2/3 weapons · G grenade · hold Q + WASD call-in · E terminal · B supply panel · Esc pause

## Development
```bash
npm install
npm run dev          # http://localhost:5173
npm run build        # static site in dist/
```
- `/?play=rust_canyon&god=1&nosave=1` jumps straight into a run (see `src/main.js`).
- `viewer.html?kind=robot&id=tank&state=walk` previews models (see `src/viewer.js`).
- `node scripts/smoke.mjs` runs a headless playtest (needs a dev server).
- Architecture and module contracts: [ARCHITECTURE.md](ARCHITECTURE.md). All tuning lives in `src/data/`.

Pushing to `main` deploys to GitHub Pages via `.github/workflows/deploy.yml`.
