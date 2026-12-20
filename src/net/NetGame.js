// Shared base of the in-game co-op controllers (NetHost / NetClient).
// Game.js stores the controller as ctx.net; systems check ctx.net?.isHost /
// ctx.net?.isClient. Common duties: avatars of remote players, own player
// state encoding, cosmetic fx, roster for the HUD.
import { Avatars } from './Avatars.js';
import { NetFx } from './NetFx.js';
import { q2, msg, idx, MOVE_STATES } from './protocol.js';

export class NetGame {
  constructor(session, ctx) {
    this.session = session;
    this.ctx = ctx;
    this.selfPid = session.selfPid;
    this.code = session.code;
    this.transportKind = session.transportKind;
    this.avatars = null;
    this.fx = null;
    this.acc = {};
    this.disposed = false;
    this.roster = []; // [{pid, name, hp, maxHp, alive, out, ping, lives, self}]
  }

  /** Called by Game after every system + UI exists. */
  init() {
    this.avatars = new Avatars(this.ctx);
    this.fx = new NetFx(this.ctx);
  }

  every(key, hz, dt) {
    this.acc[key] = (this.acc[key] || 0) + dt;
    if (this.acc[key] < 1 / hz) return false;
    this.acc[key] = Math.min(this.acc[key] - 1 / hz, 1 / hz);
    return true;
  }

  ownState() {
    const p = this.ctx.player, w = this.ctx.weapons;
    return {
      x: q2(p.position.x), y: q2(p.position.y), z: q2(p.position.z), yaw: q2(p.yaw), pitch: q2(p.pitch),
      vx: q2(p.velocity.x), vy: q2(p.velocity.y), vz: q2(p.velocity.z),
      w: w.current?.def?.id || null, f: w.fireSeq || 0, a: p.alive ? 1 : 0, cr: p.crouching ? 1 : 0,
      hp: Math.max(0, Math.round(p.health)), mhp: Math.round(p.maxHealth), lv: p.lives, out: p.outOfLives ? 1 : 0,
      ms: idx(MOVE_STATES, p.moveState || 'idle'),   // movement state (slide / tac-sprint poses on squad-mates)
    };
  }

  playerName(pid) { return this.session.playerName(pid); }
  get playerCount() { return this.session.playerCount; }
  get ping() { return this.session.ping || 0; }

  /** Notify the local HUD. */
  notify(text, kind = 'info', duration) { this.ctx.events.emit('notify', { text, kind, duration }); }

  update(dt) {
    this.avatars?.update(dt);
    this.fx?.update(dt);
  }

  onSessionClosed() { /* main.js handles navigation */ }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.session.detach(this);
    this.avatars?.dispose();
    this.fx?.dispose();
  }
}

export { msg };
