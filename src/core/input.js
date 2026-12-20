// Keyboard / mouse state with pointer lock. Systems read state every frame;
// one-shot presses are exposed via pressed(code) which is true for exactly
// one frame (cleared in endFrame()).
//
// Key codes are KeyboardEvent.code values ('KeyW', 'Space', 'ControlLeft'...).
// Mouse buttons are 'Mouse0' (left), 'Mouse1' (middle), 'Mouse2' (right).

// Default bindings: [primary, alternate] per action (null = unbound slot).
export const DEFAULT_BINDINGS = {
  forward: ['KeyW', null], back: ['KeyS', null], left: ['KeyA', null], right: ['KeyD', null],
  jump: ['Space', null], sprint: ['ShiftLeft', 'ShiftRight'], crouch: ['KeyC', null],
  fire: ['Mouse0', null], aim: ['Mouse2', null], reload: ['KeyR', null], interact: ['KeyE', null],
  grenade: ['KeyG', null], melee: ['KeyV', null], inspect: ['KeyF', null],
  slot1: ['Digit1', null], slot2: ['Digit2', null], slot3: ['Digit3', null],
  stratagem: ['KeyQ', null],                 // hold to open the call-in uplink
  stratUp: ['KeyW', 'ArrowUp'], stratDown: ['KeyS', 'ArrowDown'],
  stratLeft: ['KeyA', 'ArrowLeft'], stratRight: ['KeyD', 'ArrowRight'],
  intermission: ['KeyB', null],              // supply panel (pregame / intermission)
  minimap: ['KeyM', null],                   // minimap close / wide view
  scoreboard: ['Tab', null],
  pause: ['Escape', 'KeyP'],                 // Escape always pauses (it also releases the mouse)
};

/**
 * Live bindings: action -> list of codes (what is()/pressed() read). Rebuilt by
 * applyBindings() from DEFAULT_BINDINGS + profile.settings.bindings overrides.
 */
export const BINDINGS = {};

/**
 * Rebindable actions for Settings > Controls. ctx: actions only conflict with
 * actions of the same context ('uplink' keys are only read while the call-in
 * uplink is open, so they may share keys with movement).
 */
export const ACTIONS = [
  { id: 'forward', label: 'Move forward', group: 'Movement', ctx: 'game' },
  { id: 'back', label: 'Move back', group: 'Movement', ctx: 'game' },
  { id: 'left', label: 'Strafe left', group: 'Movement', ctx: 'game' },
  { id: 'right', label: 'Strafe right', group: 'Movement', ctx: 'game' },
  { id: 'jump', label: 'Jump / slide-jump', group: 'Movement', ctx: 'game' },
  { id: 'sprint', label: 'Sprint', hint: 'press again: tactical sprint', group: 'Movement', ctx: 'game' },
  { id: 'crouch', label: 'Crouch / slide', hint: 'slide while sprinting', group: 'Movement', ctx: 'game' },
  { id: 'fire', label: 'Fire / throw beacon', group: 'Combat', ctx: 'game' },
  { id: 'aim', label: 'Aim down sights', group: 'Combat', ctx: 'game' },
  { id: 'reload', label: 'Reload', group: 'Combat', ctx: 'game' },
  { id: 'grenade', label: 'Throw grenade', group: 'Combat', ctx: 'game' },
  { id: 'melee', label: 'Melee', group: 'Combat', ctx: 'game' },
  { id: 'inspect', label: 'Inspect weapon', group: 'Combat', ctx: 'game' },
  { id: 'slot1', label: 'Primary weapon', group: 'Combat', ctx: 'game' },
  { id: 'slot2', label: 'Sidearm', group: 'Combat', ctx: 'game' },
  { id: 'slot3', label: 'Support weapon', group: 'Combat', ctx: 'game' },
  { id: 'stratagem', label: 'Open call-in uplink', hint: 'hold', group: 'Call-ins', ctx: 'game' },
  { id: 'stratUp', label: 'Code up', group: 'Call-ins', ctx: 'uplink' },
  { id: 'stratDown', label: 'Code down', group: 'Call-ins', ctx: 'uplink' },
  { id: 'stratLeft', label: 'Code left', group: 'Call-ins', ctx: 'uplink' },
  { id: 'stratRight', label: 'Code right', group: 'Call-ins', ctx: 'uplink' },
  { id: 'interact', label: 'Interact / upgrade terminal', group: 'Interface', ctx: 'game' },
  { id: 'intermission', label: 'Supply panel', group: 'Interface', ctx: 'game' },
  { id: 'minimap', label: 'Minimap zoom', group: 'Interface', ctx: 'game' },
  { id: 'pause', label: 'Pause', hint: 'Esc always works', group: 'Interface', ctx: 'game', fixed: ['Escape'] },
];

/** Merge user overrides ({action: [primary, alternate]}) over the defaults into BINDINGS. */
export function applyBindings(overrides = {}) {
  for (const k of Object.keys(BINDINGS)) delete BINDINGS[k];
  for (const [id, def] of Object.entries(DEFAULT_BINDINGS)) {
    const o = overrides && Array.isArray(overrides[id]) ? overrides[id] : null;
    const slots = o ? [o[0] ?? null, o[1] ?? null] : def;
    const codes = slots.filter((c) => typeof c === 'string' && c);
    const fixed = ACTIONS.find((a) => a.id === id)?.fixed || [];
    for (const f of fixed) if (!codes.includes(f)) codes.push(f);
    BINDINGS[id] = codes;
  }
  return BINDINGS;
}
/** Current [primary, alternate] of an action (overrides or defaults). */
export function bindingSlots(id, overrides = {}) {
  const o = overrides && Array.isArray(overrides[id]) ? overrides[id] : null;
  const d = DEFAULT_BINDINGS[id] || [null, null];
  return o ? [o[0] ?? null, o[1] ?? null] : [d[0], d[1]];
}
applyBindings();

/**
 * Keys bound to more than one action of the same context (ACTIONS[].ctx).
 * Returns [{code, ctx, users: [{id, slot}]}]. Fixed keys (Esc = pause) count too.
 */
export function findConflicts(overrides = {}) {
  const seen = new Map();
  for (const a of ACTIONS) {
    const slots = bindingSlots(a.id, overrides);
    // the uplink key is held while the code keys are read: it collides with both contexts
    const ctxs = a.id === 'stratagem' ? [a.ctx, 'uplink'] : [a.ctx];
    slots.forEach((code, slot) => {
      if (!code) return;
      for (const cx of ctxs) {
        const k = cx + '|' + code;
        if (!seen.has(k)) seen.set(k, { code, ctx: cx, users: [] });
        if (!seen.get(k).users.some((u) => u.id === a.id)) seen.get(k).users.push({ id: a.id, slot });
      }
    });
    for (const f of a.fixed || []) {
      const k = a.ctx + '|' + f;
      if (!seen.has(k)) seen.set(k, { code: f, ctx: a.ctx, users: [] });
      if (!seen.get(k).users.some((u) => u.id === a.id)) seen.get(k).users.push({ id: a.id, slot: -1 });
    }
  }
  return [...seen.values()].filter((c) => c.users.length > 1);
}
/** Actions the game can't be played without; Settings warns when one has no key at all. */
export const ESSENTIAL_ACTIONS = ['forward', 'back', 'left', 'right', 'fire', 'aim', 'reload', 'interact', 'stratagem', 'stratUp', 'stratDown', 'stratLeft', 'stratRight', 'intermission', 'slot1', 'slot2'];
export function findUnbound(overrides = {}) {
  return ESSENTIAL_ACTIONS.filter((id) => !bindingSlots(id, overrides).some(Boolean));
}

const KEY_NAMES = {
  Space: 'Space', ShiftLeft: 'L-Shift', ShiftRight: 'R-Shift', ControlLeft: 'L-Ctrl', ControlRight: 'R-Ctrl',
  AltLeft: 'L-Alt', AltRight: 'R-Alt', Escape: 'Esc', Enter: 'Enter', Tab: 'Tab', Backspace: 'Bksp', CapsLock: 'Caps',
  ArrowUp: '\u2191', ArrowDown: '\u2193', ArrowLeft: '\u2190', ArrowRight: '\u2192',
  Mouse0: 'Mouse 1', Mouse1: 'Mouse 3', Mouse2: 'Mouse 2', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5',
  Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']', Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/',
};
/** Short display name of a KeyboardEvent.code / 'MouseN'. */
export function keyLabel(code) {
  if (!code) return '\u2014';
  if (KEY_NAMES[code]) return KEY_NAMES[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return code.replace(/(Left|Right)$/, '');
}
/** Display name of an action's primary key (for prompts: "[E] Upgrade Terminal"). */
export function actionKey(id) { return keyLabel(BINDINGS[id]?.[0]); }

export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.down = new Set();
    this.justPressed = new Set();
    this.justReleased = new Set();
    this.mouseDX = 0; this.mouseDY = 0; this.wheel = 0;
    this.locked = false;
    this.enabled = true;
    this.onLockChange = null; // (locked:boolean) => void
    // Settings > Gameplay: 'toggle' turns aim / crouch into latches; sprint 'toggle' latches until
    // forward is released. Systems keep reading is(action) and don't know the difference.
    this.toggleMode = { aim: false, crouch: false, sprint: false };
    this.latched = { aim: false, crouch: false, sprint: false };

    this._kd = (e) => {
      if (e.repeat) return;
      if (['Tab', 'Space', 'ControlLeft', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyQ'].includes(e.code) && this.locked) e.preventDefault();
      if (e.code === 'Tab') e.preventDefault();
      this.down.add(e.code); this.justPressed.add(e.code); this._latch(e.code, true);
    };
    this._ku = (e) => { this.down.delete(e.code); this.justReleased.add(e.code); this._latch(e.code, false); };
    this._md = (e) => { const c = 'Mouse' + e.button; this.down.add(c); this.justPressed.add(c); this._latch(c, true); };
    this._mu = (e) => { const c = 'Mouse' + e.button; this.down.delete(c); this.justReleased.add(c); this._latch(c, false); if (e.button > 2 && this.locked) e.preventDefault(); };
    // Mouse 4/5 can be bound: don't let them navigate the browser back/forward mid-run
    this._aux = (e) => { if (e.button > 2 && this.locked) e.preventDefault(); };
    // Mouse look. Chrome's pointer lock sometimes reports a huge bogus delta
    // (notably the first events after locking, or when the OS cursor warps);
    // those cause the "camera snaps/stutters" feel, so drop them.
    this._recent = 0;          // running average of |delta| for spike detection
    this._skipEvents = 0;      // events to ignore right after the lock engages
    this._mm = (e) => {
      if (!this.locked) return;
      if (this._skipEvents > 0) { this._skipEvents--; return; }
      const dx = e.movementX || 0, dy = e.movementY || 0;
      const mag = Math.max(Math.abs(dx), Math.abs(dy));
      const spike = mag > 400 && mag > this._recent * 10 + 100;
      this._recent = this._recent * 0.8 + Math.min(mag, 2000) * 0.2; // track even spikes, so a real fast flick only loses one event
      if (spike) return;
      this.mouseDX += dx; this.mouseDY += dy;
    };
    this._wh = (e) => { this.wheel += Math.sign(e.deltaY); };
    this._blur = () => { this.down.clear(); this.clearLatches(); };
    this._ctx = (e) => e.preventDefault();
    this._plc = () => {
      this.locked = document.pointerLockElement === this.canvas;
      this.mouseDX = 0; this.mouseDY = 0; this._recent = 0;
      if (this.locked) this._skipEvents = 2; else { this.down.clear(); this.clearLatches(); }
      this.onLockChange?.(this.locked);
    };
    window.addEventListener('keydown', this._kd);
    window.addEventListener('keyup', this._ku);
    window.addEventListener('mousedown', this._md);
    window.addEventListener('mouseup', this._mu);
    window.addEventListener('auxclick', this._aux);
    window.addEventListener('mousemove', this._mm);
    window.addEventListener('wheel', this._wh, { passive: true });
    window.addEventListener('blur', this._blur);
    canvas.addEventListener('contextmenu', this._ctx);
    document.addEventListener('pointerlockchange', this._plc);
  }

  requestLock() {
    if (document.pointerLockElement === this.canvas) return;
    // Prefer raw (unaccelerated) mouse input where supported; fall back to the
    // plain request if the browser/OS rejects the option.
    let p;
    try { p = this.canvas.requestPointerLock?.({ unadjustedMovement: true }); }
    catch { p = null; }
    if (p && p.catch) {
      p.catch((err) => {
        if (err?.name === 'NotSupportedError') {
          try { this.canvas.requestPointerLock()?.catch?.(() => {}); } catch { /* ignore */ }
        }
        // other errors (no user gesture yet): HUD shows "click to resume"
      });
    } else if (!p) {
      try { this.canvas.requestPointerLock?.()?.catch?.(() => {}); } catch { /* ignore */ }
    }
  }
  exitLock() { if (document.pointerLockElement) document.exitPointerLock(); }

  /** Settings: {aim, crouch, sprint} -> 'hold' | 'toggle'. */
  setToggleModes(m = {}) {
    for (const k of Object.keys(this.toggleMode)) this.toggleMode[k] = m[k] === 'toggle';
    this.clearLatches();
  }
  clearLatches() { for (const k of Object.keys(this.latched)) this.latched[k] = false; }
  _bound(action, code) { return (BINDINGS[action] || []).includes(code); }
  _latch(code, down) {
    if (!this.locked) return;
    const T = this.toggleMode, L = this.latched;
    if (down) {
      if (T.aim && this._bound('aim', code)) L.aim = !L.aim;
      if (T.crouch && this._bound('crouch', code)) L.crouch = !L.crouch;
      if (T.sprint && this._bound('sprint', code)) { L.sprint = true; L.crouch = false; }
      if (this._bound('sprint', code) || this._bound('jump', code)) L.crouch = false;
      if (T.sprint && (this._bound('fire', code) || this._bound('aim', code))) L.sprint = false;
    } else if (T.sprint && this._bound('forward', code)) L.sprint = false;
  }
  _raw(action) { for (const c of BINDINGS[action] || [action]) if (this.down.has(c)) return true; return false; }
  /** Is any key bound to action held (or the action latched on in toggle mode)? */
  is(action) {
    if (!this.enabled) return false;
    if (this.toggleMode[action]) return this.latched[action] || (action === 'sprint' && this._raw(action));
    return this._raw(action);
  }
  /** Was any key bound to action pressed this frame? */
  pressed(action) { if (!this.enabled) return false; for (const c of BINDINGS[action] || [action]) if (this.justPressed.has(c)) return true; return false; }
  released(action) { for (const c of BINDINGS[action] || [action]) if (this.justReleased.has(c)) return true; return false; }

  /** Consume accumulated mouse delta (pixels). */
  consumeMouse() { const d = { x: this.mouseDX, y: this.mouseDY }; this.mouseDX = 0; this.mouseDY = 0; return d; }

  endFrame() { this.justPressed.clear(); this.justReleased.clear(); this.wheel = 0; }

  dispose() {
    window.removeEventListener('keydown', this._kd);
    window.removeEventListener('keyup', this._ku);
    window.removeEventListener('mousedown', this._md);
    window.removeEventListener('mouseup', this._mu);
    window.removeEventListener('auxclick', this._aux);
    window.removeEventListener('mousemove', this._mm);
    window.removeEventListener('wheel', this._wh);
    window.removeEventListener('blur', this._blur);
    this.canvas.removeEventListener('contextmenu', this._ctx);
    document.removeEventListener('pointerlockchange', this._plc);
  }
}
