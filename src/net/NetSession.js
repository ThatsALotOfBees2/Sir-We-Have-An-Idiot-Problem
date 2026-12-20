// A co-op session: one transport + the lobby roster. Lives across the menu and
// any number of runs (main.js keeps it). During a run, a NetHost / NetClient
// controller is attached and receives every in-game message.
//
//   const s = await NetSession.host({ transport: 'peer'|'local', code?, name, profile })
//   const s = await NetSession.join({ transport, code, name, profile })
//   s.role 'host'|'client', s.code, s.selfPid, s.players Map(pid -> {pid, name, ready, loadout, ping, conn})
//   s.map (host's pick), s.state 'lobby'|'game'
//   s.on('change'|'start'|'closed'|'notice', fn) -> off()
//   s.setName(n), s.setReady(b), s.setLoadout(l), s.setMap(id) (host), s.deploy() (host), s.leave()
//   s.send(msg)            client -> host
//   s.sendTo(pid, msg)     host -> one client
//   s.broadcast(msg, exceptPid)  host -> all clients
//   s.createGameController(ctx) -> NetHost | NetClient (Game.js calls this)
import { LOADOUT_SLOTS } from '../data/stratagems.js';
import { createTransport } from './transport.js';
import { PROTO_VERSION, MAX_PLAYERS, msg, isValid, makeRoomCode, normalizeCode, cleanName, num } from './protocol.js';
import { NetHost } from './NetHost.js';
import { NetClient } from './NetClient.js';
import { MAPS } from '../data/maps.js';

const LOBBY_TYPES = new Set(['hello', 'welcome', 'reject', 'lobby', 'setName', 'setReady', 'setLoadout', 'start', 'ping', 'pong', 'kick', 'bye']);
const QUEUE_KEEP_LATEST = new Set(['s', 'ps', 'w', 'd', 'wal']); // snapshots: only the newest matters while loading

export class NetSession {
  static async host({ transport = 'peer', code = null, name, profile }) {
    const s = new NetSession('host', transport, profile);
    s.code = normalizeCode(code) || makeRoomCode();
    s.selfPid = 1;
    s.players.set(1, { pid: 1, name: cleanName(name), ready: true, loadout: summarizeLoadout(profile?.loadout), ping: 0, conn: null });
    s.map = profile?.loadout?.map || 'rust_canyon';
    await s.t.host(s.code);
    s._wire();
    s._pingIv = setInterval(() => s._pingAll(), 1000);
    return s;
  }

  static async join({ transport = 'peer', code, name, profile }) {
    const s = new NetSession('client', transport, profile);
    s.code = normalizeCode(code);
    if (!s.code) throw new Error('Enter a room code');
    s.wantName = cleanName(name);
    s._wire();
    await s.t.join(s.code);
    // handshake
    // a host busy loading (shader compiles, texture uploads) can miss a single hello:
    // resend it every 2.5 s for up to 25 s (the host answers a repeated hello idempotently)
    await new Promise((res, rej) => {
      const hello = () => s.t.send(null, msg('hello', { proto: PROTO_VERSION, name: s.wantName, loadout: summarizeLoadout(profile?.loadout) }));
      const iv = setInterval(hello, 2500);
      const to = setTimeout(() => { clearInterval(iv); rej(new Error('Host did not answer')); }, 25000);
      const done = () => { clearTimeout(to); clearInterval(iv); };
      s._handshake = { res: () => { done(); res(); }, rej: (e) => { done(); rej(e); } };
      hello();
    }).catch((e) => { s.t.close(); throw e; });
    s._handshake = null;
    s.lastHeard = performance.now();
    s._pingIv = setInterval(() => s._clientWatchdog(), 1000);
    return s;
  }

  constructor(role, transportKind, profile) {
    this.role = role;
    this.isHost = role === 'host';
    this.isClient = role === 'client';
    this.transportKind = transportKind;
    this.t = createTransport(transportKind);
    this.profile = profile;
    this.players = new Map();
    this.connToPid = new Map();
    this.nextPid = 2;
    this.selfPid = 0;
    this.state = 'lobby';
    this.map = 'rust_canyon';
    this.ping = 0;
    this.closed = false;
    this.controller = null;
    this.queue = [];
    this.listeners = new Map();
  }

  // ------------------------------------------------------------ events
  on(name, fn) { if (!this.listeners.has(name)) this.listeners.set(name, new Set()); this.listeners.get(name).add(fn); return () => this.listeners.get(name)?.delete(fn); }
  _emit(name, p) { for (const fn of [...(this.listeners.get(name) || [])]) { try { fn(p); } catch (e) { console.error('[net] listener threw', e); } } }

  get self() { return this.players.get(this.selfPid); }
  get playerCount() { return this.players.size; }
  playerName(pid) { return this.players.get(pid)?.name || `Trooper ${pid}`; }

  _wire() {
    this.t.onConnect = (connId) => { /* wait for hello */ this._pendingConns = (this._pendingConns || 0) + 1; void connId; };
    this.t.onMessage = (connId, m) => this._onMessage(connId, m);
    this.t.onDisconnect = (connId) => this._onDisconnect(connId);
    this.t.onClose = (reason) => this._onClosed(reason);
  }

  // ------------------------------------------------------------ messaging
  send(m) { if (!this.closed && this.isClient) this.t.send(null, m); }
  sendTo(pid, m) { const p = this.players.get(pid); if (p?.conn != null && !this.closed) this.t.send(p.conn, m); }
  broadcast(m, exceptPid = 0) { if (this.closed || !this.isHost) return; for (const p of this.players.values()) if (p.conn != null && p.pid !== exceptPid) this.t.send(p.conn, m); }

  _onMessage(connId, m) {
    if (!isValid(m)) {
      if (m && typeof m === 'object' && m.t === 'hello' && this.isHost) this.t.send(connId, { v: m.v, t: 'reject', reason: `Version mismatch (host v${PROTO_VERSION})` });
      return;
    }
    let pid = 0;
    this.lastHeard = performance.now();
    if (this.isHost) {
      pid = this.connToPid.get(connId) || 0;
      const pl = pid && this.players.get(pid);
      if (pl) { pl.lastSeen = this.lastHeard; if (m.t === 'loaded') pl.loading = false; }
      if (m.t === 'hello') { this._onHello(connId, m); return; }
      if (!pid) return; // not handshaken yet
    }
    if (LOBBY_TYPES.has(m.t)) { this._onLobby(pid, m); return; }
    // in-game traffic
    if (this.controller) { this.controller.onMessage(pid, m); return; }
    if (this.state !== 'game') return;
    if (QUEUE_KEEP_LATEST.has(m.t)) { const i = this.queue.findIndex((q) => q.m.t === m.t && q.pid === pid); if (i >= 0) this.queue.splice(i, 1); }
    if (this.queue.length < 600) this.queue.push({ pid, m });
  }

  _onHello(connId, m) {
    const reject = (reason) => { this.t.send(connId, msg('reject', { reason })); setTimeout(() => this.t.kick?.(connId), 200); };
    if (m.proto !== PROTO_VERSION) return reject(`Version mismatch (host v${PROTO_VERSION})`);
    if (this.connToPid.has(connId)) { const pid = this.connToPid.get(connId); this.t.send(connId, msg('welcome', { pid, code: this.code })); this._broadcastLobby(); return; }
    if (this.state === 'game') return reject('Run already in progress — wait for the next deploy');
    if (this.players.size >= MAX_PLAYERS) return reject('Squad is full (4/4)');
    const pid = this.nextPid++;
    this.connToPid.set(connId, pid);
    this.players.set(pid, { pid, name: this._uniqueName(cleanName(m.name)), ready: false, loadout: m.loadout || null, ping: 0, conn: connId });
    this.t.send(connId, msg('welcome', { pid, code: this.code }));
    this._emit('notice', { text: `${this.playerName(pid)} joined`, kind: 'good' });
    this._broadcastLobby();
  }
  _uniqueName(n) { const names = new Set([...this.players.values()].map((p) => p.name)); let out = n, k = 2; while (names.has(out)) out = `${n}-${k++}`; return out; }

  _onLobby(pid, m) {
    switch (m.t) {
      case 'welcome': this.selfPid = num(m.pid); this._handshake?.res(); break;
      case 'reject': this._handshake?.rej(new Error(m.reason || 'Rejected by host')); if (!this._handshake) this._onClosed(m.reason || 'rejected'); break;
      case 'lobby': {
        if (!this.isClient) break;
        this.players.clear();
        for (const p of m.players || []) this.players.set(p.pid, { pid: p.pid, name: p.name, ready: !!p.ready, loadout: p.loadout, ping: num(p.ping), conn: null });
        this.map = MAPS[m.map] ? m.map : this.map;
        this.hostState = m.state;
        this._emit('change', {});
        break;
      }
      case 'setName': if (this.isHost) { const p = this.players.get(pid); if (p) { p.name = this._uniqueName(cleanName(m.name)); this._broadcastLobby(); } } break;
      case 'setReady': if (this.isHost) { const p = this.players.get(pid); if (p) { p.ready = !!m.ready; this._broadcastLobby(); } } break;
      case 'setLoadout': if (this.isHost) { const p = this.players.get(pid); if (p) { p.loadout = m.loadout || null; this._broadcastLobby(); } } break;
      case 'start': if (this.isClient) { this.map = MAPS[m.map] ? m.map : 'rust_canyon'; this._beginGame(m); } break;
      case 'ping': if (this.isHost) this.sendTo(pid, msg('pong', { c: m.c })); else this.send(msg('pong', { c: m.c })); break;
      case 'pong': {
        const rtt = Math.max(0, performance.now() - num(m.c));
        if (this.isHost) { const p = this.players.get(pid); if (p) p.ping = Math.round(p.ping ? p.ping * 0.7 + rtt * 0.3 : rtt); }
        else { this.ping = Math.round(this.ping ? this.ping * 0.7 + rtt * 0.3 : rtt); const me = this.self; if (me) me.ping = this.ping; }
        break;
      }
      case 'kick': if (this.isClient) this._onClosed(m.reason || 'kicked'); break;
      case 'bye':
        if (this.isClient) this._onClosed('host-left');
        else { const p = this.players.get(pid); if (p) { const conn = p.conn; this._onDisconnect(conn); setTimeout(() => this.t.kick?.(conn), 100); } }
        break;
    }
  }

  /**
   * True when the watchdog must not time anybody out right now: this tab was
   * itself blocked (world build, hidden-tab throttling — the peers' messages are
   * still queued behind the timer) or a run is loading (the other side's main
   * thread is busy building its world). Forgives silence accumulated meanwhile.
   */
  _watchdogStalled(now) {
    const last = this._lastWd || now;
    this._lastWd = now;
    const stalled = now - last > 2500 || (this.isClient && now < (this.graceUntil || 0));
    if (now < (this.graceUntil || 0)) for (const p of this.players.values()) if (p.loading && p.lastSeen != null) p.lastSeen = Math.max(p.lastSeen, now);
    if (stalled) {
      this.lastHeard = Math.max(this.lastHeard || 0, now);
      for (const p of this.players.values()) if (p.lastSeen != null) p.lastSeen = Math.max(p.lastSeen, now);
    }
    return stalled;
  }
  _pingAll() {
    const c = performance.now();
    this.broadcast(msg('ping', { c }));
    if (this._watchdogStalled(c)) { if (this.state === 'lobby') this._broadcastLobby(); return; }
    // watchdog: a client silent for 15s is gone (WebRTC close events can be slow)
    for (const p of [...this.players.values()]) {
      if (p.conn == null) continue;
      if (p.lastSeen == null) p.lastSeen = c;
      else if (c - p.lastSeen > 15000) { const conn = p.conn; this._onDisconnect(conn); this.t.kick?.(conn); }
    }
    if (this.state === 'lobby') this._broadcastLobby();
  }
  _clientWatchdog() {
    const now = performance.now();
    this.send(msg('ping', { c: now }));
    if (this._watchdogStalled(now)) return;
    if (this.lastHeard && now - this.lastHeard > 15000) this._onClosed('host-left');
  }

  _lobbyPayload() {
    return {
      players: [...this.players.values()].map((p) => ({ pid: p.pid, name: p.name, ready: p.ready, loadout: p.loadout, ping: p.ping })),
      map: this.map, state: this.state, code: this.code,
    };
  }
  _broadcastLobby() {
    if (!this.isHost) return;
    this.broadcast(msg('lobby', this._lobbyPayload()));
    this._emit('change', {});
  }

  _onDisconnect(connId) {
    const pid = this.connToPid.get(connId);
    if (!pid) return;
    this.connToPid.delete(connId);
    const name = this.playerName(pid);
    this.players.delete(pid);
    this.controller?.onPlayerLeft?.(pid, name);
    this._emit('notice', { text: `${name} left the squad`, kind: 'warn' });
    this._broadcastLobby();
  }

  _onClosed(reason) {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this._pingIv);
    try { this.t.close(); } catch { /* ignore */ }
    this.controller?.onSessionClosed?.(reason);
    this._emit('closed', { reason });
  }

  // ------------------------------------------------------------ lobby actions
  setName(n) {
    n = cleanName(n);
    if (this.isHost) { const p = this.self; if (p) p.name = n; this._broadcastLobby(); }
    else this.send(msg('setName', { name: n }));
  }
  setReady(r) {
    if (this.isHost) { const p = this.self; if (p) p.ready = !!r; this._broadcastLobby(); }
    else { const p = this.self; if (p) p.ready = !!r; this.send(msg('setReady', { ready: !!r })); this._emit('change', {}); }
  }
  setLoadout(l) {
    const s = summarizeLoadout(l);
    if (this.isHost) { const p = this.self; if (p) p.loadout = s; this._broadcastLobby(); } else this.send(msg('setLoadout', { loadout: s }));
  }
  setMap(id) { if (!this.isHost || !MAPS[id]) return; this.map = id; this._broadcastLobby(); }
  deploy(opts = {}) {
    if (!this.isHost || this.closed) return;
    const m = { map: this.map, players: [...this.players.values()].map((p) => ({ pid: p.pid, name: p.name })), seed: Math.floor(Math.random() * 1e9), ...opts };
    this.broadcast(msg('start', m));
    this._beginGame(m);
  }
  _beginGame(m) {
    this.state = 'game';
    // everybody builds a world now (seconds on slow machines): no timeouts meanwhile
    this.graceUntil = performance.now() + 60000;
    this.t.grace?.(20000);
    for (const p of this.players.values()) p.loading = p.pid !== this.selfPid;
    this.queue = [];
    for (const p of this.players.values()) p.ready = p.pid === 1;
    this._broadcastLobby();
    this._emit('start', { map: this.map, players: m.players || [] });
  }
  /** Called by main when the run is over and everyone is back in the menu. */
  backToLobby() {
    this.state = 'lobby';
    if (this.isHost) this._broadcastLobby(); else this._emit('change', {});
  }
  leave() {
    if (this.closed) return;
    try { if (this.isHost) this.broadcast(msg('bye', {})); else this.send(msg('bye', {})); } catch { /* ignore */ }
    this._leaving = true;
    // give the data channel a moment to flush the goodbye
    setTimeout(() => this._onClosed('left'), 60);
  }

  // ------------------------------------------------------------ in-game controller
  createGameController(ctx) {
    const c = this.isHost ? new NetHost(this, ctx) : new NetClient(this, ctx);
    return c;
  }
  attach(controller) {
    this.controller = controller;
    const q = this.queue; this.queue = [];
    for (const { pid, m } of q) { try { controller.onMessage(pid, m); } catch (e) { console.error('[net] queued message failed', m?.t, e); } }
  }
  detach(controller) { if (this.controller === controller) this.controller = null; }
}

export function summarizeLoadout(l) {
  if (!l) return null;
  return { primary: l.primary, secondary: l.secondary, stratagems: [...(l.stratagems || [])].slice(0, LOADOUT_SLOTS) };
}
