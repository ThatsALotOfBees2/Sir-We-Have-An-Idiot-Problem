# Field Kit: UI direction C

**Direction.** The player is a grunt handed a clipboard: painted steel plates, stencils, rubber stamps and hazard tape. The layout underneath is modern. The humour stays in the microcopy ("Upgrades are non-refundable. So is Gerald."), never in the numbers.

**Principles**
- **One loud colour.** Hazard yellow marks only the next action: the primary button, the selection, the active gate, the next code arrow.
- **Fixed semantics.** Hostile is red-orange and friendly is blue. Credits are brass, XP is mint, Silver is steel. Colour-blind presets (`html[data-cb]`) remap only the tokens.
- **Readable mid-fight.** Big numbers are in stencil type. Labels are condensed caps at 11–15 px. Every HUD element sits on a dark plate.
- **Edges, not boxes.** Panels are chamfered, with 1 px edges and grain. Tape appears only on modal headers, the boss bar and danger actions.
- **Assets.** Two self-hosted OFL fonts (`fonts/`); original SVG icons.

**Motion**
- Hover takes 120 ms: the panel lightens and the edge brightens.
- Press takes 60 ms with a 1 px drop, like a heavy switch.
- Open takes 280 ms ease-out: a 12 px rise and a tape wipe. Close takes half that.
- Toggles latch with a small snap overshoot.
- Stamps slam (scale 1.3 to 1, 2° rotation, 340 ms). Results, max tier and unlocks only.
- Code arrows flash as they register. A wrong input shakes the buffer for 3 frames.
- Numbers tick rather than crossfade.
- Honour `prefers-reduced-motion` and the in-game Motion setting.

**Accessibility**
- Text meets AA contrast on its plates.
- No state relies on colour alone: "Short 15 ¢", numeric cooldowns, struck-through destroyed gates.
- Keycaps use stencil glyphs, because condensed Q and O look alike.
- HUD scale and opacity are CSS vars.
- Every control has a keyboard path.

**Porting to the plain-DOM UI**
1. Import `tokens.css` and `components.css` in place of the current UI CSS.
2. Inline the icon sprite once in `index.html` and use `<use href="#ci-sentry_mg">`. The IDs match the `STRATAGEMS` keys.
3. Keep the `_set()` diff-writes. Drive bars with `style.setProperty('--v', pct+'%')`.
4. Map each module to its classes:
   - HUD → `.h-*`
   - StratagemUI → `.h-dock` (closed) and `.h-uplink` (open)
   - ShopUI → `.mod`
   - SquadHUD → `.h-squad`
5. The sentry upgrade is new: an `.h-upg` card plus `.h-wl` world labels positioned each frame with `vector.project(camera)`.
6. Settings set `data-cb`, `--hud-scale` and `--xh` on `<html>`. Persist them through the profile save.
