// Pause menu. Contract: ARCHITECTURE.md "UI".
import { Modal } from './Modal.js';
import { saveProfile } from '../core/save.js';
import { mountGraphicsSettings } from '../render/settingsUI.js';

export const CONTROLS = [
  ['W A S D', 'Move'], ['Mouse', 'Look'], ['Left click', 'Fire / throw beacon'], ['Right click', 'Aim down sights'],
  ['Shift (hold)', 'Sprint'], ['Shift ×2 while sprinting', 'Tactical sprint (stamina)'], ['C while sprinting', 'Slide (Space = slide-jump)'],
  ['Space', 'Jump'], ['C', 'Crouch'], ['F', 'Inspect weapon'], ['R', 'Reload'], ['1 / 2 / 3', 'Primary / Secondary / Support'],
  ['G', 'Grenade'], ['Hold Q + W A S D', 'Call-in code (then click to throw)'], ['E', 'Use upgrade terminal'],
  ['B', 'Supply panel (intermission)'], ['M', 'Minimap zoom'], ['Esc', 'Pause'],
];

export class PauseMenu extends Modal {
  constructor(ctx, root) { super(ctx, root, 'pause'); this.pausesGame = true; this._gfx = null; this._gfxOpen = false; }
  dispose() { this._gfx?.dispose(); this._gfx = null; super.dispose(); }
  render() {
    const ctx = this.ctx, s = ctx.settings;
    this.el.style.width = 'min(640px, 94vw)';
    this.el.style.maxHeight = '92vh'; this.el.style.overflowY = 'auto';
    this._gfx?.dispose(); this._gfx = null;
    this.el.innerHTML = `<h2 class="title-font">${ctx.net ? 'Menu <span class="tag">(co-op — the battle continues)</span>' : 'Paused'}</h2><div class="sub">${ctx.mapDef.name} — Round ${ctx.waves.round}/${ctx.waves.totalRounds}</div>
      <div class="setting"><span>Mouse sensitivity</span><input type="range" min="0.2" max="3" step="0.05" data-k="sensitivity"><span class="v"></span></div>
      <div class="setting"><span>Field of view</span><input type="range" min="60" max="110" step="1" data-k="fov"><span class="v"></span></div>
      <div class="setting"><span>Master volume</span><input type="range" min="0" max="1" step="0.05" data-k="masterVolume"><span class="v"></span></div>
      <details class="pause-gfx" style="margin-top:14px"${this._gfxOpen ? ' open' : ''}><summary style="cursor:pointer;font-weight:600;letter-spacing:.04em">Graphics</summary><div class="gfx-host" style="margin-top:10px"></div></details>
      <h3 style="margin:18px 0 8px">Controls</h3><div class="controls-list">${CONTROLS.map(([k, v]) => `<span class="kbd">${k}</span><span>${v}</span>`).join('')}</div>`;
    for (const inp of this.el.querySelectorAll('input[type=range]')) {
      const k = inp.dataset.k, v = inp.parentElement.querySelector('.v');
      inp.value = s[k]; v.textContent = (+s[k]).toFixed(k === 'fov' ? 0 : 2);
      inp.addEventListener('input', () => {
        s[k] = +inp.value; v.textContent = (+inp.value).toFixed(k === 'fov' ? 0 : 2);
        if (k === 'masterVolume') ctx.audio?.setVolumes?.({ master: s.masterVolume });
        saveProfile();
      });
    }
    // Graphics (src/render/settingsUI.js): applied live through ctx.render (emits 'quality:changed')
    const det = this.el.querySelector('.pause-gfx');
    det.addEventListener('toggle', () => { this._gfxOpen = det.open; });
    this._gfx = mountGraphicsSettings(det.querySelector('.gfx-host'), { settings: s, render: ctx.render || null });
    const row = document.createElement('div');
    row.className = 'row'; row.style.marginTop = '20px';
    if (ctx.net?.isClient) {
      // co-op client: leaving doesn't end the run for the squad
      row.appendChild(this.btn('Leave squad', 'danger', () => { if (confirm('Leave the co-op run? The squad keeps fighting without you.')) { ctx.net.session.leave(); ctx.game.exitToMenu(); } }));
    } else {
      const label = ctx.net ? 'End run for squad' : 'Abandon run';
      row.appendChild(this.btn(label, 'danger', () => { if (confirm(ctx.net ? 'End the run for the whole squad? Everyone still earns Silver for rounds cleared.' : 'Abandon this run? You still earn Silver for rounds cleared.')) { ctx.game.closeModal(); ctx.game.abandon(); } }));
    }
    row.appendChild(document.createElement('div')).className = 'spacer';
    row.appendChild(this.btn('Resume', 'primary', () => ctx.game.closeModal()));
    this.el.appendChild(row);
  }
}
