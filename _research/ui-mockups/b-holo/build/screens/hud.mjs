import { page, BG, icon } from '../lib.mjs';
import { HUD_CSS, roundBlock, minimap, wallet, killfeed, squad, toasts, crosshair, vitals, callinStrip, weapon, prompt } from '../hud-parts.mjs';
export default function () {
  const body = `<div class="hud">
    ${roundBlock()}
    ${squad()}
    ${toasts()}
    ${minimap()}
    ${wallet()}
    ${killfeed()}
    <div class="wmark" style="left:640px;top:226px"><span>GATE 2 · HOLD</span><span style="color:var(--c-text-2);letter-spacing:.1em">62% · 48 m</span><div class="dia"></div></div>
    <span class="dmgnum crit" style="left:690px;top:300px">96</span><span class="dmgnum" style="left:664px;top:322px">24</span>
    ${crosshair()}
    ${prompt('E', 'Upgrade terminal', '— spend XP on modifiers')}
    ${callinStrip()}
    ${vitals()}
    ${weapon()}
  </div>`;
  return { file: 'hud.html', html: page({ title: 'In-game HUD', body, css: HUD_CSS, bg: BG.scene }) };
}
