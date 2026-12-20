// Client-side co-op controller. Runs the local player + weapons for
// responsiveness; everything else is a puppet of the host (see NetHost.js for
// the message list).
import * as THREE from 'three';
import { NetGame } from './NetGame.js';
import { NetDeployables } from './NetDeployables.js';
import { encodeFx } from './NetFx.js';
import { msg, num, q2, RATE, INTERP_DELAY, DMG_TYPES, HIT_PARTS, STATUS_KINDS, idx } from './protocol.js';
import { applyGrant } from './supply.js';
import { STRATAGEMS } from '../data/stratagems.js';

export class NetClient extends NetGame {
  constructor(session, ctx) {
    super(session, ctx);
    this.role = 'client'; this.isHost = false; this.isClient = true;
    this.outDmg = [];
    this.outFx = [];
    this.clockOff = null;
    this.deployables = null;
    this.ready = { ready: 0, total: 1, self: false, list: [] };
    this.lastPs = new Map();
    this.gotWorld = false;
  }

  init() {
    super.init();
    this.deployables = new NetDeployables(this.ctx);
    this.session.attach(this);
    this.session.send(msg('loaded', {}));
  }

  hostNow() { return performance.now() / 1000 + (this.clockOff ?? 0); }
  renderTime() { return this.hostNow() - INTERP_DELAY; }

  onMessage(pid, m) {
    if (this.disposed) return;
    const ctx = this.ctx;
    switch (m.t) {
      case 's': {
        const est = num(m.tm) - performance.now() / 1000;
        if (this.clockOff == null || Math.abs(est - this.clockOff) > 2) this.clockOff = est;
        else this.clockOff += (est - this.clockOff) * (est > this.clockOff ? 0.25 : 0.03);
        ctx.enemies.netApply?.(m.e, num(m.tm));
        ctx.enemies.netApplyZones?.(Array.isArray(m.z) ? m.z : []);
        ctx.enemies.netApplyTelegraphs?.(Array.isArray(m.tg) ? m.tg : []);
        break;
      }
      case 'k': ctx.enemies.netKill?.(m.id, null);
        if (m.by === this.selfPid) {
          const s = ctx.mods.stats;
          if (s.healOnKill > 0) ctx.player.heal(s.healOnKill);
        }
        break;
      case 'ps': {
        if (!Array.isArray(m.l)) return;
        const now = performance.now();
        for (const e of m.l) {
          if (!Array.isArray(e) || e[0] === this.selfPid) continue;
          this.avatars.set(e[0], e[1], this.playerName(e[0]));
          this.lastPs.set(e[0], now);
        }
        for (const [p, t] of this.lastPs) if (now - t > 4000) { this.avatars.remove(p); this.lastPs.delete(p); }
        break;
      }
      case 'w': this._world(m); break;
      // own wallet (personal Credits / XP, host-authoritative; see wallets.js)
      case 'wal': ctx.economy.netSet?.(num(m.cr, ctx.economy.credits), num(m.xp, ctx.economy.xp)); break;
      case 'd': this.deployables.apply(m.l); break;
      case 'fx': this.fx.apply(m.l); break;
      case 'ev': this._event(String(m.n), m.p || {}); break;
      case 'mod': if (typeof m.id === 'string') ctx.mods.apply(m.id); break;
      case 'hurt': {
        const from = m.x != null ? new THREE.Vector3(num(m.x), num(m.y), num(m.z)) : null;
        ctx.player.takeDamage(num(m.a), from, { type: m.ty, source: 'enemy' });
        break;
      }
      case 'push': ctx.player.pull?.(num(m.x), num(m.z)); break;
      case 'grant': applyGrant(ctx, m); break;
      case 'sack':
        if (!m.ok) {
          this.notify(m.reason || 'Call-in rejected', 'error');
          if (ctx.stratagems.cooldowns && m.id in ctx.stratagems.cooldowns) ctx.stratagems.cooldowns[m.id] = 0;
          ctx.audio?.play('strat_error');
        }
        break;
      case 'rq':
        if (!m.ok) { this.notify(m.text || 'Request failed', 'error'); ctx.audio?.play('ui_error'); }
        else {
          // a scrap refund gives back what was spent: not income (the 'wal' before this counted it as earned)
          if (m.ref > 0 && ctx.runStats) ctx.runStats.creditsEarned = Math.max(0, ctx.runStats.creditsEarned - Math.round(num(m.ref)));
          if (m.text) this.notify(String(m.text), 'good', 2);
        }
        break;
      case 'over': if (!ctx.game.over) ctx.game.finish(!!m.won, String(m.reason || ''), m.s || null); break;
    }
  }

  _event(n, p) {
    const ctx = this.ctx, audio = ctx.audio;
    if (!['announce', 'notify', 'round:start', 'round:end', 'intermission:start', 'intermission:end', 'pregame:start'].includes(n)) return;
    ctx.events.emit(n, p);
    switch (n) {
      case 'round:start':
        audio?.play('round_start');
        if (p.isBoss) { audio?.play('boss_warning'); audio?.playMusic?.('boss'); }
        break;
      case 'round:end': audio?.play('round_end'); break;
      case 'intermission:start': audio?.play('intermission'); audio?.playMusic?.('intermission'); break;
      case 'intermission:end':
        audio?.playMusic?.('combat');
        if (ctx.game.modal === ctx.ui.intermission) ctx.game.closeModal();
        break;
    }
  }

  _world(m) {
    const ctx = this.ctx;
    this.gotWorld = true;
    ctx.waves.applyNet?.(m);
    if (Array.isArray(m.g)) ctx.chokepoints.applyNet?.(m.g, num(m.ai));
    if (Array.isArray(m.of)) { const of = m.of.filter((x) => typeof x === 'string'); if (of.join() !== ctx.mods.offers.join()) { ctx.mods.offers = of; ctx.events.emit('mods:offers', { offers: of }); } }
    ctx.mods.purchases = num(m.pu, ctx.mods.purchases);
    const rdy = Array.isArray(m.rdy) ? m.rdy : [];
    if (Array.isArray(m.ro)) {
      this.roster = m.ro.map((r) => ({ pid: r[0], name: String(r[1]), hp: num(r[2]), maxHp: num(r[3], 100), alive: !!r[4], out: !!r[5], ping: num(r[6]), lives: num(r[7]), credits: num(r[8]), xp: num(r[9]), self: r[0] === this.selfPid }));
      const me = this.roster.find((r) => r.self);
      const p = ctx.player;
      if (me) {
        // the host's row of our own wallet is as fresh as the last 'wal' (same ordered channel)
        ctx.economy.netSet?.(me.credits, me.xp);
        me.hp = Math.round(p.health); me.maxHp = Math.round(p.maxHealth); me.alive = p.alive; me.out = !!p.outOfLives; me.ping = this.ping; me.lives = p.lives;
      }
    }
    this.ready = { ready: rdy.length, total: Math.max(1, this.roster.length), self: rdy.includes(this.selfPid), list: rdy };
  }

  // ------------------------------------------------------------ hooks used by systems
  /** Weapon status (cryo slow etc.) on a puppet: the host applies it to the real robot. */
  queueStatus(e, kind, amount, dur) {
    const k = STATUS_KINDS.indexOf(kind);
    if (k < 0 || this.outDmg.length >= 300) return;
    this.outDmg.push(['s', e.id, k, q2(amount), q2(dur)]);
  }
  queueDamage(e, amount, info = {}) {
    const fl = (info.headshot || info.part === 'head' ? 1 : 0) | (info.crit ? 2 : 0) | (info.splash ? 4 : 0);
    const d = [e.id, q2(amount), idx(DMG_TYPES, info.type || 'ballistic'), idx(HIT_PARTS, info.part || 'body'), fl, q2(info.armorPierce || 0)];
    if (info.point) d.push(q2(info.point.x), q2(info.point.y), q2(info.point.z));
    if (this.outDmg.length < 300) this.outDmg.push(d);
  }
  /** Own player visuals that other squad-mates should see. */
  localFx(kind, ...args) { if (this.outFx.length < 120) { const e = encodeFx(kind, args); if (e) this.outFx.push(e); } }
  onProjectile(p, o) { if (this.outFx.length < 120) this.outFx.push(this.fx.encodeProjectile(p, o)); }
  requestStratagem(id, pos, dir) {
    this.session.send(msg('strat', { id, x: q2(pos.x), y: q2(pos.y), z: q2(pos.z), dx: q2(dir?.x || 0), dz: q2(dir?.z || 0) }));
    void STRATAGEMS;
  }
  request(kind, data = {}) { this.session.send(msg(kind, data)); return true; }
  voteReady() {
    this.session.send(msg('ready', {}));
    this.ready.self = true;
    this.notify('Ready — waiting for the squad', 'info', 1.5);
  }
  readyInfo() { return this.ready; }
  grant() { /* host only */ }
  playersNear() { return []; }

  update(dt) {
    super.update(dt);
    if (this.disposed) return;
    this.deployables?.update(dt);
    const S = this.session;
    if (this.outDmg.length) { S.send(msg('dmg', { l: this.outDmg })); this.outDmg = []; }
    if (this.every('p', RATE.players, dt)) {
      S.send(msg('p', { s: this.ownState() }));
      if (this.outFx.length) { S.send(msg('fx', { l: this.outFx.splice(0, 60) })); }
      const me = this.roster.find((r) => r.self);
      if (me) { const p = this.ctx.player; me.hp = Math.round(p.health); me.maxHp = Math.round(p.maxHealth); me.alive = p.alive; me.ping = this.ping; }
    }
  }

  dispose() {
    this.deployables?.dispose();
    super.dispose();
  }
}
