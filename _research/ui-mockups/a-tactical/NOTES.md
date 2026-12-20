# Direction A — Tactical Glass

**Direction.** A field computer, not a webpage. Smoked-glass panels (backdrop blur, 1px hairlines, chamfered corners) float over the 3D scene. One warm signal, `--signal` orange, means *what you can act on now*: the focus, the primary button, the active gate, the next code arrow. All else is graphite or semantic: hostile red, friendly blue, credits gold, XP aqua, silver steel, and five sentry-tier hues. Humour lives in microcopy, never chrome.

**Principles**
- Hierarchy through type, not boxes. Condensed Archivo carries titles and numerics. JetBrains Mono carries labels and keys.
- Numbers use tabular figures and fixed slots, so they never jitter.
- Corners hold the HUD. The centre holds only the crosshair, hit feedback and one prompt.
- States are shown by shape as well as colour: hatched for destroyed, dashed for empty, a red dot for unaffordable, a radial wipe for cooldown, a rail for a match.

**Motion** (tokens in `tokens.css`)
- Hover: 120 ms `--ease-out`; background lifts, cards rise 3px, no scaling.
- Press: 60 ms, 1px down. Hold-to-upgrade fills left to right over 400 ms.
- Panels open in 200 ms (fade + 8px slide from anchor), close in 120 ms.
- Code arrows snap with `--ease-snap`. A wrong input shakes the row twice.
- Currency totals roll up over 900 ms, and tier-up flashes the tier hue.
- `prefers-reduced-motion` sets all durations to 0.

**Accessibility**
- Contrast is at least 4.5:1 on glass, and HUD text carries a shadow.
- `:root[data-cvd]` remaps hostile, friendly, success and danger. Minimap markers also differ by shape.
- `--hud-scale` scales the HUD. Navigation works fully by keyboard.
- Announcer subtitles are available, and shake, bob and motion effects can each be set to 0.

**Porting (plain DOM)**
- Load `tokens.css`, `components.css`, `hud.css`; keep class names. `HUD.js` `_set()` diffing still applies; only templates change.
- Drive the custom properties from JS: `--p` (cooldown), `--tier`, `--hud-scale`, `--crosshair-*`.
- The minimap stays a canvas. Port the palette and ring/compass from `tools/minimap.py`.
- Settings are schema-driven (the `opt/seg/slider/tog` builders in `settings.html`) and persist to `profile.settings`.
- The gate strip is built from `chokepoints.list`, and the last entry is labelled CORE.
- Icons are one inline sprite (`tools/build.mjs`): `lucide-static` (ISC licence) plus original call-in glyphs. Licences: `licenses/`.
- Apply `backdrop-filter` only to open panels. The Low preset swaps to `--glass-bg-strong` without blur.
- Rebuild: `node tools/build.mjs`, then `tools/shoot.mjs`.
