// Pause menu. Contract: ARCHITECTURE.md "UI".
// Left: Resume / Settings / Abandon (in-UI confirm). Right: run status, quick settings,
// key quick-reference (live from the current bindings). Settings opens the full
// schema-driven settings screen (ui/settings/Settings.js) inside this modal.
// Co-op: the pause menu does not pause the world (Game sets pausesGame = false).
import { Modal, esc, fmt } from './Modal.js';
import { saveProfile } from '../core/save.js';
import { BINDINGS, keyLabel } from '../core/input.js';
import { MODIFIERS } from '../data/modifiers.js';
import { ico } from './icons.js';
import { applyAudio, settingsChanged } from './apply.js';

// The full settings screen is written separately; load it lazily (and survive its absence).
const SETTINGS_LOADER = import.meta.glob('./settings/Settings.js')['./settings/Settings.js'] || null;

const keys = (...ids) => {
  const out = [];
  for (const id of ids) { const c = BINDINGS[id]?.[0]; if (c && !out.includes(c)) out.push(c); }
  return out.length ? out.map((c) => `<span class="key">${esc(keyLabel(c))}</span>`).join('') : '<span class="key">—</span>';
};
/** Quick-reference rows: [html keys, description]. Built on every render so rebinding shows up. */
function quickRef() {
  return [
    [keys('forward', 'left', 'back', 'right'), 'Move'],
    [keys('fire'), 'Fire / throw beacon'],
    [keys('aim'), 'Aim down sights'],
    [keys('sprint'), 'Sprint · press again: tactical sprint'],
    [keys('crouch'), 'Crouch · while sprinting: slide'],
    [keys('jump'), 'Jump · during slide: slide-jump'],
    [keys('reload'), 'Reload'],
    [keys('inspect'), 'Inspect weapon'],
    [keys('slot1', 'slot2', 'slot3'), 'Primary / sidearm / support'],
    [keys('grenade'), 'Grenade'],
    [keys('melee'), 'Melee'],
    [`${keys('stratagem')}+${keys('stratUp', 'stratLeft', 'stratDown', 'stratRight')}`, 'Call-in code, then click to throw'],
    [keys('interact'), 'Upgrade terminal'],
    [keys('intermission'), 'Supply panel (intermission)'],
    [keys('minimap'), 'Minimap zoom'],
    ['<span class="key">Esc</span>', 'Pause'],
  ];
}
/** Back-compat: plain-text [keys, description] list (old menus imported this). */
export const CONTROLS = quickRef().map(([k, d]) => [k.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(), d]);
const mmss = (s) => { s = Math.max(0, Math.floor(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };

export class PauseMenu extends Modal {
  constructor(ctx, root) {
    super(ctx, root, 'pause');
    this.el.classList.remove('glass', 'glass--strong'); // the pause screen is columns of glass, not one panel
    this.pausesGame = true;
    this.view = 'main';
    this._settings = null;
  }
  /** Esc in the settings view goes back to the pause menu instead of resuming. */
  get closeOnEscape() { return this.view !== 'settings'; }
  open() { this.view = 'main'; super.open(); }
  close() { this._unmountSettings(); this.view = 'main'; super.close(); }
  dispose() { this._unmountSettings(); super.dispose(); }
  _unmountSettings() { try { this._settings?.dispose?.(); } catch (e) { console.warn('[pause] settings dispose', e); } this._settings = null; }

  render() {
    if (this.view === 'settings') return this._renderSettings();
    this._unmountSettings();
    const ctx = this.ctx, wv = ctx.waves, p = ctx.player;
    this.wrap.classList.remove('settings-wrap');
    this.el.className = 'modal pause';
    const coop = !!ctx.net, client = !!ctx.net?.isClient;
    const badge = coop ? 'Co-op · the battle continues' : 'Solo · game paused';
    const quit = client ? 'Leave squad' : coop ? 'End run for squad' : 'Abandon run';
    const quitNote = client ? 'The squad keeps fighting without you.' : 'You still earn Silver for every round cleared.';
    const gates = ctx.chokepoints.list.map((g, i, a) => {
      const hp01 = g.destroyed ? 0 : g.hp / g.maxHp;
      const col = hp01 < 0.35 ? 'var(--danger)' : hp01 < 0.85 ? 'var(--warning)' : '';
      return `<div class="${g.destroyed ? 'dead' : ''}"><div class="gl">${i === a.length - 1 ? 'CORE' : 'G' + (i + 1)}</div><div class="bar"><i style="width:${Math.round(hp01 * 100)}%${col ? ';background:' + col : ''}"></i></div></div>`;
    }).join('');
    const mods = Object.entries(ctx.mods?.owned || {}).map(([id, n]) => { const m = MODIFIERS[id]; return m ? `<span class="chip mchip ${m.rarity}"><span class="sq"></span>${esc(m.name)}${n > 1 ? `<span class="x">×${n}</span>` : ''}</span>` : ''; }).join('');
    const ref = quickRef(), half = Math.ceil(ref.length / 2);
    const col = (rows) => rows.map(([k, d]) => `<div><span class="keys">${k}</span>${esc(d)}</div>`).join('');
    this.el.innerHTML = `<div class="left">
        <div><span class="badge muted">${badge}</span></div>
        <div class="ttl display">${coop ? 'Menu' : 'Paused'}</div>
        <div class="where">${esc(ctx.mapDef.name)} — Round ${wv.round || 0} / ${wv.totalRounds} · ${mmss(ctx.game.elapsed || 0)}</div>
        <nav class="pnav">
          <button class="primary" data-act="resume">${ico('play')}Resume<span class="key">Esc</span></button>
          <button data-act="settings">${ico('settings')}Settings</button>
          <button class="danger" data-act="quit">${ico(client ? 'log-out' : 'flag')}${quit}</button>
        </nav>
        <p class="foot">${quitNote}</p>
      </div>
      <div class="right">
        <section class="glass">
          <div class="sect"><span class="label">Run status</span><span class="rule"></span></div>
          <div class="rs">
            <div><div class="label">Kills</div><div class="num v">${fmt(ctx.runStats.kills)}</div></div>
            <div><div class="label">${coop ? 'Your Credits' : 'Credits'}</div><div class="num v t-credits">${fmt(ctx.economy.credits)}</div></div>
            <div><div class="label">${coop ? 'Your XP' : 'XP'}</div><div class="num v t-xp">${fmt(ctx.economy.xp)}</div></div>
            <div><div class="label">Lives</div><div class="num v">${p.lives}</div></div>
          </div>
          <div class="gstrip">${gates}</div>
          <div class="label" style="margin-top:16px">Modifiers${coop ? ' · squad-wide' : ''}</div>
          <div class="chips" style="margin-top:8px">${mods || '<span class="body-s">None yet. The upgrade terminals take XP.</span>'}</div>
        </section>
        <section class="glass">
          <div class="sect"><span class="label">Quick settings</span><span class="rule"></span></div>
          <div class="qs"></div>
          <div class="label" style="margin-top:14px">Everything else lives in Settings</div>
        </section>
        <section class="glass wide">
          <div class="sect"><span class="label">Controls</span><span class="rule"></span><span class="label">Rebind in Settings → Controls</span></div>
          <div class="ctl" style="grid-template-rows:repeat(${half}, auto);grid-auto-flow:column">${col(ref)}</div>
        </section>
      </div>`;
    // quick settings (same keys as Settings > Gameplay / Audio; applied live, saved)
    const s = ctx.settings, qs = this.el.querySelector('.qs');
    const sliders = [
      ['sensitivity', 'Mouse sensitivity', 0.2, 3, 0.05, (v) => v.toFixed(2)],
      ['fov', 'Field of view', 60, 120, 1, (v) => `${Math.round(v)}°`],
      ['masterVolume', 'Master volume', 0, 1, 0.05, (v) => `${Math.round(v * 100)}%`],
    ];
    for (const [k, label, a, b, st, f] of sliders) {
      const row = document.createElement('div');
      row.className = 'q';
      row.innerHTML = `<span>${label}</span><div class="slider"><input type="range" min="${a}" max="${b}" step="${st}"><div class="val"></div></div>`;
      const inp = row.querySelector('input'), val = row.querySelector('.val');
      const show = () => { const v = +s[k]; inp.value = v; val.textContent = f(v); inp.style.setProperty('--p', `${((v - a) / (b - a)) * 100}%`); };
      show();
      inp.addEventListener('input', () => {
        s[k] = +inp.value; show();
        if (k === 'masterVolume') applyAudio(ctx.audio, s);
        saveProfile(); settingsChanged([k]);
      });
      qs.appendChild(row);
    }
    this.el.querySelector('[data-act="resume"]').addEventListener('click', () => { ctx.audio?.play('ui_click'); ctx.game.closeModal(); });
    this.el.querySelector('[data-act="settings"]').addEventListener('click', () => { ctx.audio?.play('ui_click'); this.view = 'settings'; this.render(); });
    this.el.querySelector('[data-act="quit"]').addEventListener('click', async () => {
      ctx.audio?.play('ui_click');
      const ok = await this.confirm(client
        ? { title: 'Leave the co-op run?', text: 'The squad keeps fighting without you. You keep the Silver for rounds already cleared.', ok: 'Leave squad' }
        : coop ? { title: 'End the run for the whole squad?', text: 'Everyone still earns Silver for the rounds cleared.', ok: 'End run' }
          : { title: 'Abandon this run?', text: 'It counts as a defeat. You still earn Silver for every round cleared.', ok: 'Abandon run' });
      if (!ok || !this.isOpen) return;
      if (client) { ctx.net.session.leave(); ctx.game.exitToMenu(); } else { ctx.game.closeModal(); ctx.game.abandon(); }
    });
  }

  async _renderSettings() {
    const ctx = this.ctx;
    this.wrap.classList.add('settings-wrap');
    this.el.className = 'modal settings-modal';
    this.el.innerHTML = '';
    const host = document.createElement('div');
    host.className = 'pause-settings';
    host.style.cssText = 'position:absolute;inset:0';
    this.el.appendChild(host);
    const onBack = () => { this.view = 'main'; if (this.isOpen) this.render(); };
    let mod = null;
    try { mod = SETTINGS_LOADER ? await SETTINGS_LOADER() : null; } catch (e) { console.warn('[pause] settings screen failed to load', e); }
    if (this.view !== 'settings' || !this.isOpen || !host.isConnected) return;
    if (mod?.mountSettings) {
      this._settings = mod.mountSettings(host, { profile: ctx.profile, audio: ctx.audio, input: ctx.input, render: ctx.render, ctx, onBack });
    } else {
      // fallback: the renderer's own graphics panel
      const { mountGraphicsSettings } = await import('../render/settingsUI.js');
      host.innerHTML = '<div class="glass" style="position:absolute;left:60px;top:40px;right:60px;bottom:40px;padding:22px;overflow:auto"><div class="row"><div class="h2">Settings</div><div class="spacer"></div></div><div class="gfx" style="margin-top:14px"></div></div>';
      host.querySelector('.row').appendChild(this.btn(`${ico('chevron-left', 'i--s')}Back`, 'small', onBack));
      this._settings = mountGraphicsSettings(host.querySelector('.gfx'), { settings: ctx.settings, render: ctx.render || null });
    }
  }
  /** Esc while in settings: back (the settings screen usually handles Esc itself; this covers the fallback). */
  tick() {
    if (this.view === 'settings' && this.ctx.input.justPressed?.has('Escape') && !this.el.querySelector('.listen, .kbtn.listen') && !this.wrap.querySelector('.mconfirm')) {
      if (performance.now() - (this._escAt || 0) > 200) { this._escAt = performance.now(); this.view = 'main'; this.render(); }
    }
  }
}
