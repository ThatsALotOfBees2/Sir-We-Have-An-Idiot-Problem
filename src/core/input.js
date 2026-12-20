// Keyboard / mouse state with pointer lock. Systems read state every frame;
// one-shot presses are exposed via pressed(code) which is true for exactly
// one frame (cleared in endFrame()).
//
// Key codes are KeyboardEvent.code values ('KeyW', 'Space', 'ControlLeft'...).
// Mouse buttons are 'Mouse0' (left), 'Mouse1' (middle), 'Mouse2' (right).

export const BINDINGS = {
  forward: ['KeyW'], back: ['KeyS'], left: ['KeyA'], right: ['KeyD'],
  jump: ['Space'], sprint: ['ShiftLeft', 'ShiftRight'], crouch: ['KeyC'],
  fire: ['Mouse0'], aim: ['Mouse2'], reload: ['KeyR'], interact: ['KeyE'],
  grenade: ['KeyG'], melee: ['KeyV'], inspect: ['KeyF'],
  slot1: ['Digit1'], slot2: ['Digit2'], slot3: ['Digit3'],
  stratagem: ['KeyQ'],                       // hold to open call-in menu (not Ctrl: Ctrl+W closes the tab)
  stratUp: ['KeyW', 'ArrowUp'], stratDown: ['KeyS', 'ArrowDown'],
  stratLeft: ['KeyA', 'ArrowLeft'], stratRight: ['KeyD', 'ArrowRight'],
  intermission: ['KeyB'],                     // open intermission supply panel
  scoreboard: ['Tab'],
  pause: ['Escape', 'KeyP'],
};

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

    this._kd = (e) => {
      if (e.repeat) return;
      if (['Tab', 'Space', 'ControlLeft', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyQ'].includes(e.code) && this.locked) e.preventDefault();
      if (e.code === 'Tab') e.preventDefault();
      this.down.add(e.code); this.justPressed.add(e.code);
    };
    this._ku = (e) => { this.down.delete(e.code); this.justReleased.add(e.code); };
    this._md = (e) => { const c = 'Mouse' + e.button; this.down.add(c); this.justPressed.add(c); };
    this._mu = (e) => { const c = 'Mouse' + e.button; this.down.delete(c); this.justReleased.add(c); };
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
    this._blur = () => { this.down.clear(); };
    this._ctx = (e) => e.preventDefault();
    this._plc = () => {
      this.locked = document.pointerLockElement === this.canvas;
      this.mouseDX = 0; this.mouseDY = 0; this._recent = 0;
      if (this.locked) this._skipEvents = 2; else this.down.clear();
      this.onLockChange?.(this.locked);
    };
    window.addEventListener('keydown', this._kd);
    window.addEventListener('keyup', this._ku);
    window.addEventListener('mousedown', this._md);
    window.addEventListener('mouseup', this._mu);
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

  /** Is any key bound to action held? */
  is(action) { if (!this.enabled) return false; for (const c of BINDINGS[action] || [action]) if (this.down.has(c)) return true; return false; }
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
    window.removeEventListener('mousemove', this._mm);
    window.removeEventListener('wheel', this._wh);
    window.removeEventListener('blur', this._blur);
    this.canvas.removeEventListener('contextmenu', this._ctx);
    document.removeEventListener('pointerlockchange', this._plc);
  }
}
