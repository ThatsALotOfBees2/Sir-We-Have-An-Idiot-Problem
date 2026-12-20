// Host-side co-op controller. The host runs the whole simulation; this class
// streams it to clients and applies their requests.
//
// Out (host -> clients):
//   's'  enemies snapshot @15Hz   {tm, e:[[...EnemyManager.netSnapshot]], z?:[[acid pools]], tg?:[[boss telegraphs]]}
//   'ps' player states @20Hz      {l:[[pid, state]]}
//   'w'  world/round @5Hz         {st, r, tr, tm, ts, ac, g:[[hp,max,dead,shieldDownT]], ai, of, pu, rdy, ro}
//                                 ro rows: [pid, name, hp, maxHp, alive, out, ping, lives, credits, xp]
//   'wal' that client's own wallet {cr, xp}            (sent when it changes; see wallets.js)
//   'd'  deployables @10Hz        {l:[[...]]}
//   'fx' cosmetic batch @20Hz     {l:[...]}            (see NetFx)
//   'ev' forwarded event          {n, p}
//   'k'  enemy killed             {id, by, dx, dz, hs}
//   'mod' modifier bought (team)  {id}
//   'hurt' damage to that client  {a, x,y,z, ty}
//   'push' robot tractor-beam displacement for that client {x, z}
//   'grant' personal item         {k, ...}
//   'sack' stratagem answer       {id, ok, reason}
//   'rq'  request answer          {ok, text}
//   'over' run finished           {won, reason, s}
// In (client -> host): 'p' state, 'dmg' {l}, 'fx' {l}, 'strat', 'buyMod', 'reroll', 'supply', 'ready', 'loaded',
//   'tup' {nid, tier} tower upgrade, 'tsell' {nid} tower scrap (answered with 'rq'; a scrap answer carries ref = refund)
// Wallets: every player has their own Credits / XP (host: ctx.economy, clients:
// r.wallet here). Kill income is paid in full to every wallet; each request
// (call-ins, tower upgrades, modifiers, supply) is validated against and paid from
// the requesting player's wallet; tower scrap refunds go back to the seller's wallet.
import * as THREE from 'three';
import { NetGame } from './NetGame.js';
import { msg, num, q2, RATE, DMG_TYPES, HIT_PARTS, STATUS_KINDS, at } from './protocol.js';
import { performSupply } from './supply.js';
import { RemoteWallet } from './wallets.js';
import { MODIFIERS } from '../data/modifiers.js';

const FWD_EVENTS = ['announce', 'round:start', 'round:end', 'intermission:start', 'intermission:end', 'pregame:start'];

export class NetHost extends NetGame {
  constructor(session, ctx) {
    super(session, ctx);
    this.role = 'host'; this.isHost = true; this.isClient = false;
    this.remotes = new Map(); // pid -> {pid, st, proxy, out, loaded}
    this.readySet = new Set();
    this.offs = [];
    this.lastWaveState = null;
  }

  init() {
    super.init();
    const ctx = this.ctx, ev = ctx.events;
    this.fx.installHostHooks();
    for (const name of FWD_EVENTS) this.offs.push(ev.on(name, (p) => this._fwd(name, p)));
    this.offs.push(ev.on('notify', (p) => { if (p?.team) this._fwd('notify', p); }));
    this.offs.push(ev.on('enemy:killed', ({ enemy, headshot, pid, source }) => {
      // decoys / self-destructs credit nobody (no healOnKill on clients)
      this.session.broadcast(msg('k', { id: enemy.id, by: source === 'self' ? 0 : pid || 0, hs: headshot ? 1 : 0 }));
    }));
    this.offs.push(ev.on('mod:purchased', ({ id }) => this.session.broadcast(msg('mod', { id }))));
    this.offs.push(ev.on('mod:bought', ({ id, pid }) => this._announceMod(pid || this.selfPid, id)));
    for (const p of this.session.players.values()) if (p.pid !== this.selfPid) this._remote(p.pid);
    this.session.attach(this);
  }

  _fwd(n, p) {
    let payload = p;
    try { payload = JSON.parse(JSON.stringify(p ?? {})); } catch { payload = {}; }
    this.session.broadcast(msg('ev', { n, p: payload }));
  }

  _remote(pid) {
    let r = this.remotes.get(pid);
    if (r) return r;
    const self = this;
    r = { pid, st: null, out: false, loaded: false, pullX: 0, pullZ: 0, position: new THREE.Vector3(0, -50, 0), velocity: new THREE.Vector3(), proxy: null, wallet: new RemoteWallet() };
    r.proxy = this.ctx.targets.add({
      kind: 'player', remote: pid, position: r.position, velocity: r.velocity, radius: 0.45, height: 1.8, priority: 2,
      get alive() { return !!(r.st && r.st.a) && !self.disposed; },
      takeDamage: (amount, info) => this._hurtRemote(pid, amount, info),
      pull: (dx, dz) => { r.pullX += dx; r.pullZ += dz; },
    });
    this.remotes.set(pid, r);
    return r;
  }

  _hurtRemote(pid, amount, info = {}) {
    if (!(amount > 0)) return;
    const from = info.point || info.attacker?.position || null;
    const m = { a: q2(amount), ty: info.type || 'energy' };
    if (from) { m.x = q2(from.x); m.y = q2(from.y); m.z = q2(from.z); }
    this.session.sendTo(pid, msg('hurt', m));
  }

  onPlayerLeft(pid, name) {
    const r = this.remotes.get(pid);
    if (r) { this.ctx.targets.remove(r.proxy); this.remotes.delete(pid); } // drops their wallet too
    if (this.ctx.stratagems?.remoteCooldowns) delete this.ctx.stratagems.remoteCooldowns[pid];
    this.avatars?.remove(pid);
    this.readySet.delete(pid);
    this.notify(`${name} disconnected`, 'warn');
    this._checkReady();
    this.checkAllOut();
  }

  // ------------------------------------------------------------ inbound
  onMessage(pid, m) {
    // a straggler message from a player who already left must not re-create their (dropped) wallet / proxy
    if (this.disposed || !pid || !this.session.players.has(pid)) return;
    const ctx = this.ctx;
    switch (m.t) {
      case 'p': {
        const r = this._remote(pid);
        const st = m.s; if (!st || typeof st !== 'object') return;
        const wasOut = r.out;
        r.st = st; r.out = !!st.out;
        r.position.set(num(st.x), num(st.y), num(st.z));
        r.velocity.set(num(st.vx), num(st.vy), num(st.vz));
        this.avatars.set(pid, st, this.playerName(pid));
        if (r.out && !wasOut) this.checkAllOut();
        break;
      }
      case 'loaded': this._remote(pid).loaded = true; break;
      case 'dmg': {
        if (!Array.isArray(m.l)) return;
        for (const d of m.l.slice(0, 200)) {
          if (!Array.isArray(d)) continue;
          if (d[0] === 's') { // status request: ['s', id, kind, amount, dur] (clamped)
            const se = ctx.enemies.byId?.get(d[1]), kind = STATUS_KINDS[num(d[2], -1)];
            if (se?.alive && kind) ctx.enemies.applyStatus(se, kind, Math.min(0.8, Math.max(0, num(d[3]))), Math.min(8, Math.max(0, num(d[4]))));
            continue;
          }
          const e = ctx.enemies.byId?.get(d[0]);
          if (!e || !e.alive) continue;
          const amount = Math.min(num(d[1]), 50000);
          if (!(amount > 0)) continue;
          const fl = num(d[4]);
          ctx.enemies.damage(e, amount, {
            type: at(DMG_TYPES, num(d[2]), 'ballistic'), part: at(HIT_PARTS, num(d[3]), 'body'),
            headshot: !!(fl & 1), crit: !!(fl & 2), splash: !!(fl & 4), armorPierce: num(d[5]),
            point: d.length >= 9 ? new THREE.Vector3(num(d[6]), num(d[7]), num(d[8])) : e.position.clone(),
            source: 'remote', pid,
          });
        }
        break;
      }
      case 'fx': {
        if (!Array.isArray(m.l)) return;
        // clients only send their own cosmetic visuals: never call-in beacons / flyovers / zones (smoke zones are gameplay)
        const list = m.l.slice(0, 60).filter((e) => Array.isArray(e) && e[0] !== 'Z' && e[0] !== 'G' && e[0] !== 'B');
        this.fx.apply(list);
        for (const e of list) this.fx.record(e, pid);
        break;
      }
      case 'strat': {
        const pos = new THREE.Vector3(num(m.x), num(m.y), num(m.z));
        const dir = new THREE.Vector3(num(m.dx), 0, num(m.dz));
        if (dir.lengthSq() < 1e-6) dir.set(0, 0, 1); else dir.normalize();
        const res = ctx.stratagems.remoteCall?.(pid, String(m.id), pos, dir) || { ok: false, reason: 'Unavailable' };
        this._sendWallet(pid);
        this.session.sendTo(pid, msg('sack', { id: m.id, ok: res.ok, reason: res.reason || '' }));
        if (res.ok) this.notify(`${this.playerName(pid)} called in ${res.name || m.id}`, 'info', 2);
        break;
      }
      case 'buyMod': {
        // paid from the buyer's own XP; the modifier itself is team-wide ('mod' broadcast)
        const id = String(m.id), w = this.walletOf(pid);
        const ok = !!w && ctx.mods.canBuy(id, pid) && ctx.mods.buy(id, pid);
        this._sendWallet(pid);
        this.session.sendTo(pid, msg('rq', { ok, text: ok ? '' : (w && MODIFIERS[id] && w.xp < ctx.mods.costOf(id) ? 'Not enough XP' : 'Purchase failed') }));
        break;
      }
      case 'reroll': { const ok = ctx.mods.reroll(pid); this._sendWallet(pid); this.session.sendTo(pid, msg('rq', { ok, text: ok ? '' : 'Not enough XP' })); break; }
      case 'supply': {
        const ok = performSupply(ctx, String(m.kind), num(m.gate, -1) | 0, pid);
        this._sendWallet(pid);
        this.session.sendTo(pid, msg('rq', { ok, text: ok ? '' : 'Not enough Credits' }));
        break;
      }
      case 'ready': this.voteReady(pid); break;
      case 'tup': case 'tsell': {
        // tower upgrade / scrap: the host validates (exists, owner for scrap, tier, the requester's own
        // Credits), pays from / refunds to that player's wallet (towers/economy.js) and applies;
        // the new tier reaches everyone through the deployable rows
        const T = ctx.stratagems.towers;
        const res = (m.t === 'tup' ? T?.upgrade(num(m.nid), pid, m.tier != null ? num(m.tier) : null) : T?.sell(num(m.nid), pid)) || { ok: false, text: 'Unavailable' };
        this._sendWallet(pid); // wallet before the answer (same ordered channel)
        this.session.sendTo(pid, msg('rq', { ok: res.ok, text: res.text || '', ...(res.ok && m.t === 'tsell' ? { ref: num(res.value) } : {}) }));
        if (res.ok && m.t === 'tup') this.notify(`${this.playerName(pid)}: ${res.text}`, 'info', 2);
        break;
      }
    }
  }

  // ------------------------------------------------------------ hooks used by systems
  /** Projectiles.spawn hook: replicate every authoritative projectile as a cosmetic one. */
  onProjectile(p, o) { this.fx.record(this.fx.encodeProjectile(p, o)); }
  /** Stratagems: a beacon landed (host's own or a client's request). */
  onBeacon(pos, color, duration, exceptPid = 0) { this.fx.record(['B', q2(pos.x), q2(pos.y), q2(pos.z), color, q2(duration)], exceptPid); }
  grant(pid, g) { this.session.sendTo(pid, msg('grant', g)); }
  /** Host's own UI request: applies directly (paid from the host's own wallet, ctx.economy). */
  request(kind, data = {}) {
    const ctx = this.ctx;
    if (kind === 'supply') return performSupply(ctx, data.kind, data.gate, this.selfPid);
    if (kind === 'buyMod') return ctx.mods.buy(data.id);
    if (kind === 'reroll') return ctx.mods.reroll();
    return false;
  }

  // ------------------------------------------------------------ wallets (see wallets.js)
  /** Wallet of player pid: the host's own is ctx.economy; null for unknown / departed players. */
  walletOf(pid) {
    if (!pid || pid === this.selfPid) return this.ctx.economy;
    return this.remotes.get(pid)?.wallet || null;
  }
  /** Income for every client wallet in full (the host's own is paid by wallets.payAll). */
  payRemotes(credits, xp) {
    for (const r of this.remotes.values()) { if (credits) r.wallet.addCredits(credits); if (xp) r.wallet.addXp(xp); }
  }
  _sendWallet(pid) {
    const w = this.remotes.get(pid)?.wallet;
    if (!w) return;
    w.dirty = false;
    this.session.sendTo(pid, msg('wal', { cr: w.credits, xp: w.xp }));
  }
  _announceMod(pid, id) {
    const name = MODIFIERS[id]?.name || 'an upgrade';
    this.ctx.events.emit('notify', { text: `${this.playerName(pid)} bought ${name} for the squad`, kind: 'good', duration: 2.5, team: true });
  }
  /** Players near a point (for supply pod pickups): [{pid, local, position}] */
  playersNear(pos, radius) {
    const out = [];
    const p = this.ctx.player;
    if (p.alive && p.position.distanceTo(pos) < radius) out.push({ pid: this.selfPid, local: true, position: p.position });
    for (const r of this.remotes.values()) if (r.st?.a && r.position.distanceTo(pos) < radius) out.push({ pid: r.pid, local: false, position: r.position });
    return out;
  }

  voteReady(pid = this.selfPid) {
    const st = this.ctx.waves.state;
    if (!['pregame', 'intermission', 'between'].includes(st)) return;
    this.readySet.add(pid);
    if (pid !== this.selfPid) this.notify(`${this.playerName(pid)} is ready`, 'info', 1.5);
    this._checkReady();
  }
  _checkReady() {
    const need = 1 + this.remotes.size;
    if (this.readySet.size > 0 && this.readySet.size >= need) { this.readySet.clear(); this.ctx.waves.forceReady?.(); }
  }
  readyInfo() { return { ready: this.readySet.size, total: 1 + this.remotes.size, self: this.readySet.has(this.selfPid) }; }

  /** True when every squad member (host included) is out of reinforcements. */
  allOut() {
    if (!this.ctx.player.outOfLives) return false;
    for (const r of this.remotes.values()) if (!r.out) return false;
    return true;
  }
  checkAllOut() { if (!this.ctx.game.over && this.allOut()) this.ctx.game.finish(false, 'All reinforcements lost'); }

  onFinish(summary) {
    let s = summary;
    try { s = JSON.parse(JSON.stringify(summary)); } catch { /* ignore */ }
    this.session.broadcast(msg('over', { won: !!summary.won, reason: summary.reason, s }));
  }

  // ------------------------------------------------------------ outbound
  update(dt) {
    super.update(dt);
    if (this.disposed) return;
    const ctx = this.ctx, S = this.session;
    if (ctx.waves.state !== this.lastWaveState) { this.lastWaveState = ctx.waves.state; this.readySet.clear(); }
    const tm = q2(performance.now() / 1000);
    if (this.every('e', RATE.enemies, dt)) {
      const z = ctx.enemies.netZones?.(), tg = ctx.enemies.netTelegraphs?.();
      const sm = { tm, e: ctx.enemies.netSnapshot() };
      if (z?.length) sm.z = z;
      if (tg?.length) sm.tg = tg;   // boss telegraphs (game/bossFx.js rows)
      S.broadcast(msg('s', sm));
      // robot tractor beams on remote players: accumulated displacement, sent with the snapshot
      for (const r of this.remotes.values()) if (r.pullX || r.pullZ) { S.sendTo(r.pid, msg('push', { x: q2(r.pullX), z: q2(r.pullZ) })); r.pullX = r.pullZ = 0; }
    }
    if (this.every('p', RATE.players, dt)) {
      const l = [[this.selfPid, this.ownState()]];
      for (const r of this.remotes.values()) if (r.st) l.push([r.pid, r.st]);
      S.broadcast(msg('ps', { l }));
      this._flushFx();
    }
    if (this.every('d', RATE.deploy, dt)) S.broadcast(msg('d', { l: ctx.stratagems.netSnapshot?.() || [] }));
    // roster first: its wallet columns must be as fresh as any 'wal' already sent (else 'w' would roll a client back)
    this._roster();
    if (this.every('w', RATE.world, dt)) S.broadcast(msg('w', this._world()));
    for (const r of this.remotes.values()) if (r.wallet.dirty) this._sendWallet(r.pid);
  }

  _flushFx() {
    const items = this.fx.take();
    if (!items.length) return;
    let all = null;
    for (const p of this.session.players.values()) {
      if (p.pid === this.selfPid) continue;
      let l;
      if (items.some((i) => i.ex)) l = items.filter((i) => i.ex !== p.pid).map((i) => i.e);
      else l = all || (all = items.map((i) => i.e));
      if (l.length) this.session.sendTo(p.pid, msg('fx', { l }));
    }
  }

  _world() {
    const ctx = this.ctx, wv = ctx.waves, cps = ctx.chokepoints, mods = ctx.mods;
    return {
      st: wv.state, r: wv.round, tr: wv.totalRounds, tm: q2(wv.timer), ts: wv.toSpawn, ac: wv.aliveCount, boss: wv.isBossRound ? 1 : 0,
      g: cps.list.map((g) => [Math.round(g.hp), Math.round(g.maxHp), g.destroyed ? 1 : 0, Math.round((g.shieldDownT || 0) * 10) / 10]), ai: cps.activeIndex,
      of: [...mods.offers], pu: mods.purchases,
      rdy: [...this.readySet], ro: this.roster.map((r) => [r.pid, r.name, r.hp, r.maxHp, r.alive ? 1 : 0, r.out ? 1 : 0, r.ping, r.lives, r.credits, r.xp]),
    };
  }

  _roster() {
    const p = this.ctx.player;
    const eco = this.ctx.economy;
    const out = [{ pid: this.selfPid, name: this.playerName(this.selfPid), hp: Math.round(p.health), maxHp: Math.round(p.maxHealth), alive: p.alive, out: !!p.outOfLives, ping: 0, lives: p.lives, credits: eco.credits, xp: eco.xp, self: true }];
    for (const r of this.remotes.values()) {
      const st = r.st || {};
      out.push({ pid: r.pid, name: this.playerName(r.pid), hp: num(st.hp), maxHp: num(st.mhp, 100), alive: !!st.a, out: !!st.out, ping: this.session.players.get(r.pid)?.ping || 0, lives: num(st.lv), credits: r.wallet.credits, xp: r.wallet.xp, self: false });
    }
    this.roster = out;
  }

  dispose() {
    for (const off of this.offs) off();
    this.offs = [];
    for (const r of this.remotes.values()) this.ctx.targets.remove(r.proxy);
    this.remotes.clear();
    super.dispose();
  }
}
