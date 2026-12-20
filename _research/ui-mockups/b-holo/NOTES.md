# Holo Command — UI direction B

**Direction.** The suit projects the HUD: cyan light on deep navy, chamfered panels with 1 px lit edges, corner ticks, segmented bars and one shared scanline layer. Cyan is friendly and interactive, red/magenta is hostile, gold is ¢ Credits, lavender is XP and pale steel is ◆ Silver. One amber word ("IDIOT") carries the joke. The copy stays dry.

**Principles**
- Glanceable first: Oxanium numerals at 40–64 px, tracked-caps labels, Barlow Semi Condensed body. Text over the 3D scene always gets `--shadow-hud`.
- The HUD keeps to the corners. The centre holds only the crosshair, hit markers, the tac-sprint arc (while sprinting) and damage wedges. Contextual cards open beside the reticle, never over it.
- Colour is never the only signal. Hostiles are diamonds, friendlies are chevrons, and unaffordable items get a red price plus "Need X more". Colour-blind modes only remap tokens (`:root[data-cb]`).
- Every state has a look: equipped, owned, locked + price, short of funds, cooldown, maxed, conflict, listening, unsaved (amber ◆).

**Motion** (`tokens.css`)
- Panel open is a "projection boot": scaleY 0.04→1 with a brightness flash, 420 ms `--ease-out`. Close: 120 ms fade.
- Hover: fill brightens and the edge turns `--holo-300` in 120 ms. Press: 1 px down in 60 ms. The primary button's glow pulses once.
- Pips step in with `--ease-snap`. Counters tick up over 1.2 s. Gate and boss bars leave a white "ghost chunk" that drains after 400 ms.
- Flicker only on boot and the input caret, never on resting text. `prefers-reduced-motion` zeroes durations; also drop the scanline layer.

**Accessibility.** Body text is at least 12 px. Contrast is ≥ 4.5:1 on panel fills and ≥ 3:1 for HUD numerals over the scene thanks to the shadow. `--hud-scale` and the safe-area margin are user settings. Fully keyboard-driven; every panel shows key hints.

**Porting to the plain-DOM UI**
- Link `tokens.css` and `components.css`, then replace `ui.css` primitives: `.panel`, `.btn(--primary|--credits|--xp|--danger)`, `.bar.bar--seg` with `--v`, `.pips`, `.key`, `.code` with `.arw.on/.next/.miss`, `.tag--{rarity}`, `.cur--{credits|xp|silver}`.
- Drive state with classes and CSS variables only (`el.style.setProperty('--v', hp01)` through `HUD._set`).
- `.panel` needs `clip-path` + `backdrop-filter`. Limit blur to modals and keep HUD plates at `--panel-hud`.
- The world-space sentry label (`.wl`) is a pooled DOM node positioned from `Vector3.project()`.
- Icons: game icons are original inline SVG (`build/icons.mjs`). UI glyphs are Lucide (ISC, `icons/lucide/LICENSE`). Fonts are OFL (`fonts/`).
- Rebuild: `node build/build.mjs`; render: `node tools/shot.mjs`.
