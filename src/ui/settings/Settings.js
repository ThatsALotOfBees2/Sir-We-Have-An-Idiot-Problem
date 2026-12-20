// Settings screen ("Tactical Glass"). Used by the main menu and the in-run pause menu.
//
//   mountSettings(container, { profile, audio, input, render = null, ctx = null, onBack, initialTab, onProgressReset })
//     -> { dispose(), el, setTab(id) }
//
// Rows come from ./schema.js (Controls and Danger have their own builders here).
// Every change is saved to profile.settings at once and applied live:
//   :root vars / data-* (apply.js applyUi), audio buses (applyAudio), key bindings + hold/toggle (applyInput),
//   renderer quality: settingsChanged(keys) -> Game re-resolves ctx.render (src/game/Game.js);
//   FOV / sensitivity / shake / bob are read live by Player.js; damage numbers by Effects.js.
// Esc (Back) is handled here and does not reach the game's Input while the screen is open.
import { ITEMS, TABS, BY_KEY, PRESET_OVERRIDES, isCustom, effectiveQ, tabKeys } from './schema.js';
import { ACTIONS, DEFAULT_BINDINGS, bindingSlots, keyLabel, findConflicts, findUnbound } from '../../core/input.js';
import { saveProfile, resetSettings, resetProfile, DEFAULT_SETTINGS } from '../../core/save.js';
import { QUALITY_CHOICES } from '../../render/quality.js';
import { applyUi, applyAudio, applyInput, settingsChanged } from '../apply.js';
import { ico } from '../icons.js';

const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const PRESET_LABEL = { auto: 'Auto', low: 'Low', medium: 'Medium', high: 'High', ultra: 'Ultra' };
const AUDIO_KEYS = new Set(['masterVolume', 'musicVolume', 'sfxVolume', 'uiVolume', 'announcerVolume']);
const INPUT_KEYS = new Set(['aimMode', 'crouchMode', 'sprintMode', 'bindings']);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const KB_COLS = [['Movement', 'Combat'], ['Call-ins', 'Interface']];

export function mountSettings(container, opts = {}) {
  const s = new SettingsScreen(container, opts);
  return { el: s.el, dispose: () => s.dispose(), setTab: (t) => s.setTab(t) };
}

class SettingsScreen {
  constructor(container, o) {
    this.o = o;
    this.profile = o.profile;
    this.ctx = o.ctx || null;
    this.render = o.render || o.ctx?.render || null;
    this.tab = TABS.some((t) => t.id === o.initialTab) ? o.initialTab : 'graphics';
    this.query = '';
    this.focus = 0;
    this.listen = null;      // {act, slot}
    this.lastBind = null;    // {act, slot, prev, code} — for one-click Swap
    this.frames = new Float32Array(150); this.fi = 0; this.fcount = 0;
    this.el = document.createElement('div');
    this.el.className = 'set';
    container.appendChild(this.el);
    this._buildShell();
    this._renderAll();
    this._onKey = (e) => this._key(e);
    this._onMouse = (e) => this._mouse(e);
    this._onClickCap = (e) => { if (this._swallowClick) { this._swallowClick = false; e.stopPropagation(); e.preventDefault(); } };
    this._onCtx = (e) => { if (this.listen) e.preventDefault(); };
    window.addEventListener('keydown', this._onKey, true);
    window.addEventListener('mousedown', this._onMouse, true);
    window.addEventListener('click', this._onClickCap, true);
    window.addEventListener('contextmenu', this._onCtx, true);
    this._last = performance.now();
    const loop = (t) => { if (this.disposed) return; this._raf = requestAnimationFrame(loop); this._frame(t); };
    this._raf = requestAnimationFrame(loop);
  }
  get s() { return this.profile.settings; }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this._raf);
    clearTimeout(this._savedT);
    window.removeEventListener('keydown', this._onKey, true);
    window.removeEventListener('mousedown', this._onMouse, true);
    window.removeEventListener('click', this._onClickCap, true);
    window.removeEventListener('contextmenu', this._onCtx, true);
    this.el.remove();
  }

  // ------------------------------------------------------------------ shell
  _buildShell() {
    const where = this.ctx ? 'Paused' : 'Main menu';
    this.el.innerHTML = `
      <div class="set-head">
        <div><div class="label">${where} · Settings</div><div class="ttl">Settings</div></div>
        <span class="key tabkey" title="Previous tab">Q</span>
        <div class="tabs" role="tablist">${TABS.map((t) => `<button class="tab${t.id === 'danger' ? ' tab-danger' : ''}" role="tab" data-tab="${t.id}" title="${esc(t.title || t.label)}">${ico(t.icon)}${esc(t.label)}</button>`).join('')}</div>
        <span class="key tabkey" title="Next tab">E</span>
        <div class="set-meta">
          <div class="label meta-txt"></div>
          <label class="srch">${ico('search')}<input class="field" type="search" placeholder="Search settings" spellcheck="false" aria-label="Search settings"></label>
        </div>
      </div>
      <div class="set-body">
        <section class="glass set-list" tabindex="-1"></section>
        <aside class="glass set-side"></aside>
      </div>
      <div class="set-foot">
        <div class="hints"><span class="key">\u2191</span><span class="key">\u2193</span><span class="label">Select</span><span class="key" style="margin-left:10px">\u2190</span><span class="key">\u2192</span><span class="label">Adjust</span></div>
        <div class="spacer"></div>
        <div class="saved" style="opacity:0">${ico('check', 'i--s')}Saved</div>
        <button class="btn ghost reset-tab">${ico('rotate-ccw')}Reset tab to default <span class="key">R</span></button>
        <button class="btn back">Back <span class="key">Esc</span></button>
      </div>`;
    const q = (sel) => this.el.querySelector(sel);
    this.$ = { list: q('.set-list'), side: q('.set-side'), body: q('.set-body'), meta: q('.meta-txt'), search: q('.srch .field'), saved: q('.saved'), reset: q('.reset-tab') };
    this.el.querySelectorAll('[data-tab]').forEach((b) => b.addEventListener('click', () => { this._click(); this.setTab(b.dataset.tab); }));
    this.$.search.addEventListener('input', () => { this.query = this.$.search.value.trim().toLowerCase(); this.focus = 0; this._renderAll(); });
    q('.back').addEventListener('click', () => this._back());
    this.$.reset.addEventListener('click', () => this._resetTab());
    const L = this.$.list;
    L.addEventListener('click', (e) => this._listClick(e));
    L.addEventListener('input', (e) => this._listInput(e));
    L.addEventListener('change', (e) => { if (e.target.type === 'range') this._renderRows(); });
    L.addEventListener('mouseover', (e) => {
      const r = e.target.closest('.srow'); if (!r || this.listen) return;
      const i = +r.dataset.i; if (i !== this.focus && !Number.isNaN(i)) { this.focus = i; this._markFocus(); this._renderSide(); }
    });
    this.$.side.addEventListener('click', (e) => this._sideClick(e));
  }

  setTab(id) {
    if (!TABS.some((t) => t.id === id)) return;
    this.tab = id; this.query = ''; this.$.search.value = ''; this.focus = 0; this.listen = null;
    this._renderAll();
  }
  _back() { this.listen = null; this.o.onBack?.(); }
  _click() { this.o.audio?.play?.('ui_click'); }

  _renderAll() {
    this.el.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', !this.query && b.dataset.tab === this.tab));
    const full = !this.query && (this.tab === 'controls');
    this.$.body.classList.toggle('full', full);
    this.$.reset.style.visibility = this.query || this.tab === 'danger' ? 'hidden' : '';
    this._renderRows();
    this._renderSide();
    this._renderMeta();
  }

  _renderMeta() {
    const s = this.s;
    let n = 0;
    for (const it of ITEMS) if (!same(s[it.key], DEFAULT_SETTINGS[it.key])) n++;
    if (s.quality !== DEFAULT_SETTINGS.quality) n++;
    n += Object.keys(s.bindings || {}).filter((k) => !same(bindingSlots(k, s.bindings), DEFAULT_BINDINGS[k])).length;
    const conf = findConflicts(s.bindings).length;
    this.$.meta.innerHTML = `${conf ? `<span class="t-danger">${conf} conflict${conf > 1 ? 's' : ''}</span> · ` : ''}${n ? `${n} changed from default` : 'All defaults'} · auto-saved`;
  }

  // ------------------------------------------------------------------ rows
  _visibleItems() {
    if (this.query) {
      const q = this.query;
      return ITEMS.filter((it) => `${it.label} ${it.sub || ''} ${it.group} ${it.keywords || ''} ${TABS.find((t) => t.id === it.tab).label}`.toLowerCase().includes(q));
    }
    return ITEMS.filter((it) => it.tab === this.tab);
  }
  _visibleActions() {
    if (this.query) return ACTIONS.filter((a) => `${a.label} ${a.hint || ''} ${a.group} controls key bind`.toLowerCase().includes(this.query));
    return this.tab === 'controls' ? ACTIONS : [];
  }

  _renderRows() {
    const L = this.$.list, s = this.s, q = effectiveQ(s, this.render?.renderer || null);
    this.q = q;
    this.rows = [];  // focus order: {kind:'item'|'act'|'preset', item|act}
    let html = '';
    if (!this.query && this.tab === 'danger') { L.innerHTML = this._dangerHtml(); this._bindDanger(); return; }
    if (!this.query && this.tab === 'graphics') {
      const sel = isCustom(s) ? 'custom' : s.quality;
      const auto = s.autoQuality?.preset ? `Auto picks ${PRESET_LABEL[s.autoQuality.preset]} here` : 'Auto picks a preset for your GPU';
      this.rows.push({ kind: 'preset' });
      html += `<div class="srow preset-row" data-i="0" data-k="quality"><div class="lb"><span class="h">Preset</span><small>${esc(auto)}</small></div>
        <div class="seg">${QUALITY_CHOICES.filter((n) => n !== 'auto').concat('auto').map((n) => `<button data-preset="${n}" class="${sel === n ? 'on' : ''}">${PRESET_LABEL[n]}</button>`).join('')}<button class="custom${sel === 'custom' ? ' on' : ''}" data-preset="custom" title="Any individual option changed">Custom</button></div></div>`;
    }
    const items = this._visibleItems();
    let group = null;
    for (const it of items) {
      const g = this.query ? TABS.find((t) => t.id === it.tab).label : it.group;
      if (g !== group) { group = g; html += `<div class="sect set-sect"><span class="label">${esc(g)}</span><span class="rule"></span></div>`; }
      const i = this.rows.length; this.rows.push({ kind: 'item', item: it });
      html += this._itemHtml(it, i, q);
    }
    const acts = this._visibleActions();
    if (acts.length) html += this._bindsHtml(acts);
    if (!html) html = `<div class="empty-search">No setting matches \u201c${esc(this.query)}\u201d.</div>`;
    L.innerHTML = html;
    this.focus = Math.max(0, Math.min(this.focus, this.rows.length - 1));
    this._markFocus();
  }

  _itemHtml(it, i, q) {
    const s = this.s;
    const v = it.get ? it.get(s, q) : s[it.key];
    const dis = it.disabled ? it.disabled(s, q) : false;
    const changed = it.get ? (s[it.key] !== undefined && s[it.key] !== 'preset' && !same(s[it.key], DEFAULT_SETTINGS[it.key])) : !same(s[it.key], DEFAULT_SETTINGS[it.key]);
    let ctl = '';
    if (it.type === 'slider') {
      const p = ((v - it.min) / (it.max - it.min)) * 100;
      ctl = `<div class="slider"><input type="range" min="${it.min}" max="${it.max}" step="${it.step}" value="${v}" style="--p:${p}%" aria-label="${esc(it.label)}"><span class="val">${esc(it.fmt ? it.fmt(v) : v)}</span></div>`;
    } else if (it.type === 'seg') {
      ctl = `<div class="seg">${it.options.map(([ov, l], oi) => `<button data-o="${oi}" class="${same(ov, v) ? 'on' : ''}">${esc(l)}</button>`).join('')}</div>`;
    } else if (it.type === 'toggle') {
      const on = v !== false;
      ctl = `<button class="toggle${on ? ' on' : ''}" data-toggle="1" aria-pressed="${on}">${on ? 'ON' : 'OFF'}<span class="sw"></span></button>`;
    } else if (it.type === 'swatch') {
      ctl = `<div class="swatches">${it.options.map(([ov, l], oi) => `<button data-o="${oi}" title="${esc(l)}" class="${ov === v ? 'on' : ''}" style="background:${ov}"></button>`).join('')}</div>`;
    }
    const tag = this.query ? `<span class="tabtag">${esc(it.group)}</span>` : '';
    const sub = dis ? `<small>${esc(dis)}</small>` : it.sub ? `<small>${esc(it.sub)}</small>` : '';
    return `<div class="srow${dis ? ' disabled' : ''}" data-i="${i}" data-k="${it.key}"><div class="lb">${esc(it.label)}${changed ? '<span class="chg" title="Changed from default"></span>' : ''}${sub}${tag}</div><div class="ctl">${ctl}</div></div>`;
  }

  // ------------------------------------------------------------------ key binds
  _bindsHtml(acts) {
    const s = this.s, conflicts = findConflicts(s.bindings);
    const bad = new Set(); for (const c of conflicts) for (const u of c.users) bad.add(u.id + ':' + u.slot);
    const row = (a) => {
      const i = this.rows.length; this.rows.push({ kind: 'act', act: a });
      const slots = bindingSlots(a.id, s.bindings);
      const fixed = a.fixed?.[0];
      const btn = (slot) => {
        if (slot === 0 && fixed) return `<button class="kbtn" disabled title="Always pauses">${esc(keyLabel(fixed))}</button>`;
        const code = slots[slot];
        const L = this.listen && this.listen.act === a.id && this.listen.slot === slot;
        const cls = L ? ' listen' : bad.has(a.id + ':' + slot) ? ' conflict' : !code ? ' unset' : '';
        return `<button class="kbtn${cls}" data-act="${a.id}" data-slot="${slot}" title="Click, then press a key or mouse button">${L ? 'Press key\u2026' : esc(code ? keyLabel(code) : '\u2014')}</button>`;
      };
      const conf = bad.has(a.id + ':0') || bad.has(a.id + ':1');
      const def = same(slots, DEFAULT_BINDINGS[a.id]);
      return `<div class="srow kbrow${conf ? ' conflict' : ''}" data-i="${i}" data-act-row="${a.id}"><div class="lb">${esc(a.label)}${def ? '' : '<span class="chg" title="Changed from default"></span>'}${a.hint ? `<small>${esc(a.hint)}</small>` : ''}</div>${btn(0)}${btn(1)}<button class="rs" data-rs="${a.id}" title="Reset to default"${def ? ' style="visibility:hidden"' : ''}>${ico('rotate-ccw', 'i--s')}</button></div>`;
    };
    const group = (g, list) => (list.length ? `<div class="sect set-sect"><span class="label">${esc(g)}</span><span class="rule"></span></div>
      <div class="kb-head"><span></span><span class="label">Primary</span><span class="label">Alternate</span><span></span></div>${list.map(row).join('')}` : '');
    let html;
    if (this.query) {
      html = `<div class="kbcols one">${[...new Set(acts.map((a) => a.group))].map((g) => group(g, acts.filter((a) => a.group === g))).join('')}</div>`;
    } else {
      html = `<div class="kbcols">${KB_COLS.map((col) => `<div>${col.map((g) => group(g, acts.filter((a) => a.group === g))).join('')}${col === KB_COLS[1] ? '<div class="kbnotes"></div>' : ''}</div>`).join('')}</div>`;
    }
    // notes: conflicts (Swap / Unbind) and the listening hint
    let notes = '';
    const name = (id) => ACTIONS.find((a) => a.id === id)?.label || id;
    for (const c of conflicts) {
      const [u1, u2] = c.users;
      const lb = this.lastBind;
      // the action just rebound keeps the key; the other one loses it
      const keep = lb && c.users.some((u) => u.id === lb.act) ? lb.act : u1.id;
      const other = c.users.find((u) => u.id !== keep && u.slot >= 0) || null;
      const canSwap = lb && lb.act === keep && other && lb.code === c.code;
      notes += `<div class="note danger kbnote">${ico('triangle-alert')}<span><b>${esc(keyLabel(c.code))} is bound twice</b> \u2014 ${esc(name(u1.id))} and ${esc(name(u2.id))}.${c.ctx === 'game' ? ' Only one of them will fire.' : ''}
        ${canSwap ? `<button class="btn small" data-swap="${other.id}:${other.slot}">${ico('refresh-cw', 'i--s')}Swap</button>` : ''}
        ${other ? `<button class="btn small danger" data-unbind="${other.id}:${other.slot}">${ico('x', 'i--s')}Unbind from ${esc(name(other.id).split(' / ')[0])}</button>` : ''}</span></div>`;
    }
    const unbound = findUnbound(this.s.bindings);
    if (unbound.length) notes += `<div class="note warn kbnote">${ico('triangle-alert')}<span><b>No key:</b> ${unbound.map((id) => esc(name(id))).join(', ')}. You'll need ${unbound.length > 1 ? 'these' : 'this'} to play.</span></div>`;
    if (this.listen) notes += `<div class="note signal kbnote">${ico('keyboard')}<span><b>${esc(name(this.listen.act))}</b> is listening. Press any key or mouse button \u00b7 <span class="key">Esc</span> cancel \u00b7 <span class="key">Del</span> clear</span></div>`;
    else if (!this.query) notes += `<div class="note kbnote">${ico('info')}<span>Call-in codes may share movement keys: they only apply while the uplink is open. <span class="key">Esc</span> always pauses.</span></div>`;
    this._kbNotes = notes;
    if (this.query) return html + notes;
    return html.replace('<div class="kbnotes"></div>', `<div class="kbnotes">${notes}</div>`);
  }

  _setBinding(act, slot, code) {
    const s = this.s;
    s.bindings = s.bindings || {};
    const slots = bindingSlots(act, s.bindings);
    const prev = slots[slot];
    slots[slot] = code;
    if (code && slots[1 - slot] === code) slots[1 - slot] = null;
    if (same(slots, DEFAULT_BINDINGS[act])) delete s.bindings[act]; else s.bindings[act] = slots;
    this.lastBind = code ? { act, slot, prev, code } : null;
    this._commit(['bindings']);
  }
  _startListen(act, slot) { this.listen = { act, slot }; this._click(); this._renderRows(); this._renderSide(); }
  _stopListen() { this.listen = null; this._renderRows(); this._renderSide(); }

  _mouse(e) {
    if (!this.listen) return;
    if (!this.el.isConnected) return;
    e.preventDefault(); e.stopPropagation();
    if (e.button === 0) this._swallowClick = true; // only the left button produces a click to swallow
    const { act, slot } = this.listen; this.listen = null;
    this._setBinding(act, slot, 'Mouse' + e.button);
  }

  // ------------------------------------------------------------------ danger zone
  _dangerHtml() {
    const inGame = !!this.ctx;
    return `<div class="sect set-sect"><span class="label">Danger zone</span><span class="rule"></span></div>
      <div class="danger-box"><div class="h3">Reset all settings</div>
        <p class="body-s">Graphics, gameplay, audio, key bindings, HUD and accessibility go back to their defaults. Silver, unlocks and stats are kept.</p>
        <div class="row"><button class="btn danger dz-settings">${ico('rotate-ccw')}Reset settings</button><span class="label dz-settings-msg"></span></div></div>
      <div class="danger-box"><div class="h3">Reset all progress</div>
        <p class="body-s">Deletes your Silver, every unlock, your loadout and your service record. Settings and callsign are kept. There is no undo, and Command will not be sympathetic.</p>
        ${inGame ? '<div class="note warn">' + ico('info') + '<span>Leave the run first: progress can only be reset from the main menu.</span></div>'
          : `<div class="row"><input class="field dz-field" maxlength="5" placeholder="Type RESET" spellcheck="false" aria-label="Type RESET to confirm"><button class="btn danger dz-progress" disabled>${ico('trash-2')}Reset progress</button><span class="label dz-progress-msg"></span></div>`}
      </div>`;
  }
  _bindDanger() {
    const L = this.$.list;
    const b1 = L.querySelector('.dz-settings');
    b1.addEventListener('click', () => {
      if (!b1.dataset.arm) { b1.dataset.arm = '1'; b1.innerHTML = `${ico('triangle-alert')}Click again to confirm`; return; }
      resetSettings(Object.keys(DEFAULT_SETTINGS));
      this.lastBind = null;
      this._commit(Object.keys(DEFAULT_SETTINGS), { rerender: false });
      this._renderAll();
      this.$.list.querySelector('.dz-settings-msg').textContent = 'Settings restored to defaults';
    });
    const f = L.querySelector('.dz-field'), b2 = L.querySelector('.dz-progress');
    if (f) {
      f.addEventListener('input', () => { b2.disabled = f.value.trim().toUpperCase() !== 'RESET'; });
      f.addEventListener('keydown', (e) => { if (e.key === 'Enter' && !b2.disabled) b2.click(); });
      b2.addEventListener('click', () => {
        if (f.value.trim().toUpperCase() !== 'RESET') return;
        resetProfile();
        this.o.audio?.play?.('ui_back');
        f.value = ''; b2.disabled = true;
        L.querySelector('.dz-progress-msg').textContent = 'Progress wiped. Fresh recruit.';
        this.o.onProgressReset?.();
        settingsChanged(['progress']);
      });
    }
  }

  // ------------------------------------------------------------------ side panel
  _focusRow() { return this.rows?.[this.focus] || null; }
  _renderSide() {
    const side = this.$.side, r = this._focusRow(), s = this.s, q = this.q || effectiveQ(s);
    this._ftg = null;
    if (!this.query && this.tab === 'danger') {
      side.innerHTML = `<div><div class="label">Danger zone</div><div class="nm" style="margin-top:6px">Point of no return</div></div>
        <p class="ds">Resetting settings is harmless. Resetting progress is not: it is the one button in this game that does exactly what it says.</p>`;
      return;
    }
    if (this.tab === 'controls' && !this.query) {
      // controls: full-width list, no side panel
      side.innerHTML = '';
      return;
    }
    let html = '';
    if (r?.kind === 'preset') {
      const auto = s.autoQuality;
      html = `<div><div class="label">Graphics</div><div class="nm" style="margin-top:6px">Quality preset</div></div>
        <p class="ds">Presets set everything below at once. Auto picks one for your GPU and steps down if the frame rate can't keep up. Change any option and the preset becomes Custom.</p>
        <div class="kv2"><span class="label">Using</span><span>${PRESET_LABEL[q.name] || q.name}${s.quality === 'auto' ? ' (auto)' : ''}</span>
        ${auto?.gpu ? `<span class="label">GPU</span><span title="${esc(auto.gpu)}">${esc(auto.gpu.length > 28 ? auto.gpu.slice(0, 27) + '\u2026' : auto.gpu)}</span>` : ''}
        <span class="label">Applies</span><span>${this.render ? 'Instantly' : 'On deploy'}</span></div>`;
    } else if (r?.kind === 'act') {
      const a = r.act;
      html = `<div><div class="label">Controls \u00b7 ${esc(a.group)}</div><div class="nm" style="margin-top:6px">${esc(a.label)}</div></div>
        <p class="ds">Click a slot, then press a key or mouse button. Delete clears it, Esc cancels.</p>`;
    } else if (r?.kind === 'item') {
      const it = r.item;
      const v = it.get ? it.get(s, q) : s[it.key];
      const dv = DEFAULT_SETTINGS[it.key];
      const show = (x) => (it.type === 'slider' ? (it.fmt ? it.fmt(x) : x) : it.type === 'toggle' ? (x !== false ? 'On' : 'Off') : (it.options.find((o) => same(o[0], x))?.[1] ?? (x === 'preset' ? 'Preset' : x)));
      const meter = it.cost != null ? `<span class="label">GPU cost</span><span class="cost">${[0, 1, 2, 3, 4].map((k) => `<i class="${k < it.cost ? 'on' : ''}"></i>`).join('')}</span>` : '';
      html = `<div><div class="label">${esc(TABS.find((t) => t.id === it.tab).title || TABS.find((t) => t.id === it.tab).label)} \u00b7 ${esc(it.group)}</div><div class="nm" style="margin-top:6px">${esc(it.label)}</div></div>
        <p class="ds">${esc(it.help || '')}</p>
        <div class="kv2">${meter}<span class="label">Current</span><span>${esc(show(v))}</span><span class="label">Default</span><span>${esc(dv === 'preset' ? 'Preset' : show(dv))}</span>
        <span class="label">Applies</span><span>${esc(it.applies || (it.gfx && !this.render ? 'On deploy' : 'Instantly'))}</span></div>
        ${it.sample ? `<button class="btn small sample" data-sample="${it.sample}">${ico('play', 'i--s')}Play sample</button>` : ''}`;
    }
    // per-tab widgets
    const tab = r?.item?.tab || (r?.kind === 'preset' ? 'graphics' : this.tab);
    if (tab === 'graphics') {
      html += `<div class="ftg"><div class="top"><div><div class="label">Frame time</div><div class="num fps-n">\u2014<small>FPS</small></div></div>
        <div class="label ftg-r" style="text-align:right"></div></div><canvas width="600" height="128"></canvas>
        <div class="ax"><span class="label">150 frames</span><span class="label">Lines 16.7 / 33.3 ms</span></div></div>`;
    } else if (tab === 'gameplay') {
      html += this._fovSvg(s.fov);
    } else if (tab === 'hud') {
      html += `<div class="xhwrap"><div class="label">Preview</div><div class="xhprev big"><div class="xh"><i class="t"></i><i class="b"></i><i class="l"></i><i class="r"></i><i class="d"></i><i class="o"></i></div></div></div>`;
    } else if (tab === 'access') {
      html += `<div class="cvd-demo"><div class="label">Preview</div><div class="row" style="gap:8px;flex-wrap:wrap;margin-top:8px">
        <span class="badge" style="color:var(--hostile)">${ico('hostile', 'i--s')}Hostile</span><span class="badge" style="color:var(--friendly)">${ico('users', 'i--s')}Friendly</span>
        <span class="badge" style="color:var(--success)">${ico('check', 'i--s')}Ready</span><span class="badge" style="color:var(--danger)">${ico('triangle-alert', 'i--s')}Danger</span></div>
        <p class="ds" style="margin-top:10px">Motion-sensitive? Set <b>Camera shake</b> and <b>Head bob</b> to 0 under Gameplay, too.</p></div>`;
    }
    side.innerHTML = html;
    const cv = side.querySelector('.ftg canvas');
    if (cv) this._ftg = { cv, g: cv.getContext('2d'), n: side.querySelector('.fps-n'), r: side.querySelector('.ftg-r') };
  }
  _fovSvg(fov) {
    const half = (deg) => Math.tan((deg * Math.PI) / 360) * 120;
    const w = half(fov), wMax = half(120), wMin = half(60);
    const tri = (hw, extra) => `<path d="M158 150 L${158 - hw} 30 L${158 + hw} 30 Z" ${extra}/>`;
    return `<div class="fovd"><div class="label">Field of view</div><svg viewBox="0 0 316 160" width="100%">
      ${tri(Math.min(wMax, 150), 'fill="none" stroke="rgba(255,255,255,.14)" stroke-dasharray="3 4"')}
      ${tri(wMin, 'fill="none" stroke="rgba(255,255,255,.14)" stroke-dasharray="3 4"')}
      ${tri(Math.min(w, 150), 'fill="rgba(238,242,244,.08)" stroke="var(--fg-2)"')}
      <text x="158" y="120" text-anchor="middle" fill="#eef2f4" font-family="Archivo" font-stretch="72%" font-weight="800" font-size="20">${Math.round(fov)}\u00b0</text>
      <circle cx="158" cy="150" r="4" fill="#fff"/></svg></div>`;
  }
  _sideClick(e) {
    const b = e.target.closest('[data-sample]');
    if (b) this.o.audio?.play?.(b.dataset.sample, { volume: 0.9 });
  }

  // ------------------------------------------------------------------ frame graph (rAF deltas)
  _frame(t) {
    const dt = t - this._last; this._last = t;
    if (dt > 0 && dt < 500) { this.frames[this.fi] = dt; this.fi = (this.fi + 1) % this.frames.length; this.fcount = Math.min(this.frames.length, this.fcount + 1); }
    const F = this._ftg;
    if (!F || !F.cv.isConnected) return;
    if ((this._ftgT = (this._ftgT || 0) + 1) % 3) return;     // redraw at ~20 Hz
    const { g, cv } = F, W = cv.width, H = cv.height, n = this.frames.length;
    g.clearRect(0, 0, W, H);
    const yOf = (ms) => H - Math.min(1, ms / 50) * H;
    g.strokeStyle = 'rgba(255,255,255,.14)'; g.lineWidth = 1; g.setLineDash([4, 6]);
    for (const ms of [16.7, 33.3]) { g.beginPath(); g.moveTo(0, yOf(ms) + 0.5); g.lineTo(W, yOf(ms) + 0.5); g.stroke(); }
    g.setLineDash([]);
    const bw = W / n;
    const vals = [];
    for (let k = 0; k < n; k++) {
      const v = this.frames[(this.fi + k) % n]; if (!v) continue;
      vals.push(v);
      g.fillStyle = v > 33.4 ? '#ff4b3f' : v > 17.5 ? '#ffc23a' : 'rgba(238,242,244,.75)';
      const y = yOf(v); g.fillRect(k * bw, y, Math.max(1, bw - 1), H - y);
    }
    if (!vals.length) return;
    const avg = vals.reduce((a, b) => a + b, 0) / vals.length;
    const sorted = [...vals].sort((a, b) => b - a);
    const worst = sorted[Math.max(0, Math.floor(sorted.length * 0.01))];
    const fps = Math.round(1000 / avg);
    if (F._fps !== fps) { F._fps = fps; F.n.innerHTML = `${fps}<small>FPS</small>`; }
    const st = this.render?.stats?.();
    const r = `${avg.toFixed(1)} ms \u00b7 1% low ${Math.round(1000 / worst)}${st ? `<br>${st.internal?.[0]}\u00d7${st.internal?.[1]} \u00b7 ${PRESET_LABEL[st.preset] || st.preset}` : ''}`;
    if (F._r !== r) { F._r = r; F.r.innerHTML = r; }
  }

  // ------------------------------------------------------------------ changes
  _commit(keys, { rerender = true } = {}) {
    const s = this.s;
    saveProfile();
    applyUi(s);
    if (keys.some((k) => AUDIO_KEYS.has(k))) applyAudio(this.o.audio, s);
    if (keys.some((k) => INPUT_KEYS.has(k))) applyInput(this.o.input, s);
    settingsChanged(keys);
    this._flashSaved();
    if (rerender) { this._renderRows(); this._renderSide(); }
    this._renderMeta();
  }
  _flashSaved() {
    const el = this.$.saved; el.style.opacity = '1';
    clearTimeout(this._savedT); this._savedT = setTimeout(() => { el.style.opacity = '0'; }, 1400);
  }
  _setItem(it, v, { rerender = true } = {}) {
    if (it.set) it.set(this.s, v); else this.s[it.key] = v;
    this._commit([it.key], { rerender });
  }
  _setPreset(name) {
    const s = this.s;
    if (name === 'custom') return;
    s.quality = name;
    for (const k of PRESET_OVERRIDES) s[k] = 'preset';
    this._click();
    this._commit(['quality', ...PRESET_OVERRIDES]);
  }
  _resetTab() {
    if (this.query || this.tab === 'danger') return;
    // two steps: a stray R (reload muscle memory) must not wipe a whole tab
    const b = this.$.reset;
    if (!this._resetArmed || this._resetArmed.tab !== this.tab || performance.now() > this._resetArmed.until) {
      this._resetArmed = { tab: this.tab, until: performance.now() + 3000 };
      if (!b._label) b._label = b.innerHTML;
      b.innerHTML = `${ico('rotate-ccw')}Confirm reset <span class="key">R</span>`; b.classList.add('danger');
      clearTimeout(this._resetT);
      this._resetT = setTimeout(() => { this._resetArmed = null; b.innerHTML = b._label; b.classList.remove('danger'); }, 3000);
      this._click();
      return;
    }
    clearTimeout(this._resetT); this._resetArmed = null; b.innerHTML = b._label; b.classList.remove('danger');
    const keys = tabKeys(this.tab);
    resetSettings(keys);
    if (this.tab === 'controls') this.lastBind = null;
    this.o.audio?.play?.('ui_back');
    this._commit(keys);
  }

  _listClick(e) {
    const t = e.target;
    const pr = t.closest('[data-preset]'); if (pr) { this._setPreset(pr.dataset.preset); return; }
    const kb = t.closest('.kbtn[data-act]'); if (kb) { this._startListen(kb.dataset.act, +kb.dataset.slot); return; }
    const rs = t.closest('[data-rs]');
    if (rs) { delete this.s.bindings[rs.dataset.rs]; this.lastBind = null; this._click(); this._commit(['bindings']); return; }
    const sw = t.closest('[data-swap]');
    if (sw && this.lastBind) {
      const [id, slot] = sw.dataset.swap.split(':'); const prev = this.lastBind.prev ?? null;
      this.lastBind = null; this._click();
      const s = this.s, slots = bindingSlots(id, s.bindings); slots[+slot] = prev;
      if (same(slots, DEFAULT_BINDINGS[id])) delete s.bindings[id]; else s.bindings[id] = slots;
      this._commit(['bindings']); return;
    }
    const ub = t.closest('[data-unbind]');
    if (ub) {
      const [id, slot] = ub.dataset.unbind.split(':');
      const s = this.s, slots = bindingSlots(id, s.bindings); slots[+slot] = null;
      s.bindings[id] = slots; this.lastBind = null; this._click(); this._commit(['bindings']); return;
    }
    const row = t.closest('.srow[data-k]'); if (!row) return;
    const it = BY_KEY[row.dataset.k]; if (!it) return;
    const ob = t.closest('[data-o]');
    if (ob) { this._click(); this._setItem(it, it.options[+ob.dataset.o][0]); return; }
    if (t.closest('[data-toggle]')) { this._click(); this._setItem(it, !(this.s[it.key] !== false)); }
  }
  _listInput(e) {
    const inp = e.target; if (inp.type !== 'range') return;
    const row = inp.closest('.srow[data-k]'); const it = row && BY_KEY[row.dataset.k]; if (!it) return;
    const v = +inp.value;
    inp.style.setProperty('--p', `${((v - it.min) / (it.max - it.min)) * 100}%`);
    row.querySelector('.val').textContent = it.fmt ? it.fmt(v) : v;
    this._setItem(it, v, { rerender: false });
    if (it.tab === 'gameplay' && it.key === 'fov') { const f = this.$.side.querySelector('.fovd'); if (f) f.outerHTML = this._fovSvg(v); }
  }

  _markFocus() {
    const L = this.$.list;
    L.querySelectorAll('.srow.focus').forEach((r) => r.classList.remove('focus'));
    const el = L.querySelector(`.srow[data-i="${this.focus}"]`);
    if (el) { el.classList.add('focus'); return el; }
    return null;
  }
  _moveFocus(d) {
    if (!this.rows.length) return;
    this.focus = (this.focus + d + this.rows.length) % this.rows.length;
    const el = this._markFocus(); el?.scrollIntoView({ block: 'nearest' });
    this._renderSide();
    this.o.audio?.play?.('ui_hover', { volume: 0.5 });
  }
  _adjust(d) {
    const r = this._focusRow(); if (!r) return;
    if (r.kind === 'preset') {
      const order = ['low', 'medium', 'high', 'ultra', 'auto'];
      const i = order.indexOf(isCustom(this.s) ? 'custom' : this.s.quality);
      this._setPreset(order[Math.max(0, Math.min(order.length - 1, (i < 0 ? 2 : i) + d))]);
      return;
    }
    if (r.kind !== 'item') return;
    const it = r.item, s = this.s;
    if (it.disabled?.(s, this.q)) return;
    const v = it.get ? it.get(s, this.q) : s[it.key];
    if (it.type === 'slider') this._setItem(it, Math.round(Math.max(it.min, Math.min(it.max, v + d * it.step)) * 1000) / 1000);
    else if (it.type === 'toggle') this._setItem(it, d > 0);
    else {
      const i = it.options.findIndex((o) => same(o[0], v));
      const ni = Math.max(0, Math.min(it.options.length - 1, (i < 0 ? 0 : i) + d));
      if (ni !== i) this._setItem(it, it.options[ni][0]);
    }
    this._click();
  }

  _key(e) {
    if (!this.el.isConnected) return;
    const code = e.code;
    const handled = () => { e.preventDefault(); e.stopPropagation(); };
    if (this.listen) {
      handled();
      if (e.repeat) return;
      const { act, slot } = this.listen;
      if (code === 'Escape') { this._stopListen(); return; }
      this.listen = null;
      if (code === 'Backspace' || code === 'Delete') this._setBinding(act, slot, null);
      else this._setBinding(act, slot, code);
      return;
    }
    const tgt = e.target;
    const typing = tgt && (tgt.tagName === 'INPUT' && tgt.type !== 'range') ;
    if (typing) {
      if (code === 'Escape') { handled(); if (tgt === this.$.search && this.query) { tgt.value = ''; this.query = ''; this._renderAll(); } tgt.blur(); }
      else if (code === 'ArrowDown' || code === 'ArrowUp') { handled(); tgt.blur(); this._moveFocus(code === 'ArrowDown' ? 1 : -1); }
      else if (this.ctx) e.stopPropagation(); // typed text must not reach gameplay Input (B = supply panel...)
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    switch (code) {
      case 'Escape': handled(); if (!e.repeat) this._back(); return;
      case 'ArrowDown': handled(); this._moveFocus(1); return;
      case 'ArrowUp': handled(); this._moveFocus(-1); return;
      case 'ArrowLeft': handled(); this._adjust(-1); return;
      case 'ArrowRight': handled(); this._adjust(1); return;
      case 'KeyQ': case 'KeyE': {
        handled(); const i = TABS.findIndex((t) => t.id === this.tab);
        this._click(); this.setTab(TABS[(i + (code === 'KeyE' ? 1 : -1) + TABS.length) % TABS.length].id); return;
      }
      case 'KeyR': handled(); this._resetTab(); return;
      case 'Slash': if (e.key === '/') { handled(); this.$.search.focus(); } return;
      case 'Enter': {
        const r = this._focusRow();
        if (r?.kind === 'act') { handled(); this._startListen(r.act.id, r.act.fixed ? 1 : 0); }
        else if (r?.kind === 'item' && r.item.type === 'toggle') { handled(); this._adjust(this.s[r.item.key] !== false ? -1 : 1); }
        return;
      }
      default:
        // keep game keys (WASD, Space...) from reaching gameplay Input while the screen is open
        if (this.ctx) e.stopPropagation();
    }
  }
}
