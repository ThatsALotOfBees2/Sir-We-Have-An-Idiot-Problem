// Transport abstraction for co-op. Two implementations with one interface:
//
//   transport.kind               'peer' | 'local'
//   await transport.host(code)   become the room host (throws 'Room code in use')
//   await transport.join(code)   connect to a host (throws 'Room not found')
//   transport.send(connId, msg)  host: to one client; client: connId ignored (to host)
//   transport.close()
//   callbacks: onConnect(connId), onMessage(connId, msg), onDisconnect(connId), onClose(reason)
//
// PeerTransport uses PeerJS (public PeerJS cloud signalling + default STUN/TURN,
// or ?peerserver=host:port/path) — the host's peer id is PEER_PREFIX + code. LocalTransport uses a
// BroadcastChannel so two tabs/pages of the same browser can play together
// (?net=local) — used by scripts/coop-smoke.mjs.
import { PEER_PREFIX } from './protocol.js';

class BaseTransport {
  constructor() { this.onConnect = null; this.onMessage = null; this.onDisconnect = null; this.onClose = null; this.closed = false; }
  _emitMsg(id, m) { try { this.onMessage?.(id, m); } catch (e) { console.error('[net] message handler threw', e); } }
}

// ---------------------------------------------------------------- BroadcastChannel
export class LocalTransport extends BaseTransport {
  constructor() {
    super();
    this.kind = 'local';
    this.id = 'L' + Math.random().toString(36).slice(2, 10);
    this.ch = null; this.isHost = false; this.hostId = null;
    this.peers = new Map(); // connId -> lastSeen (ms)
    this._hb = null;
    this._unload = () => this.close();
  }
  _open(code) {
    this.ch = new BroadcastChannel('swhaip-net-' + code);
    this.ch.onmessage = (ev) => this._recv(ev.data);
    window.addEventListener('pagehide', this._unload);
  }
  _post(to, data, type = 'd') { if (!this.closed && this.ch) this.ch.postMessage({ from: this.id, to, type, data }); }
  async host(code) {
    this._open(code);
    // probe for an existing host with that code
    const taken = await new Promise((res) => {
      const t = setTimeout(() => res(false), 250);
      this._probe = () => { clearTimeout(t); res(true); };
      this._post('*', null, 'probe');
    });
    this._probe = null;
    if (taken) { this.close(true); throw new Error('Room code in use'); }
    this.isHost = true;
    this._startHeartbeat();
  }
  async join(code) {
    this._open(code);
    await new Promise((res, rej) => {
      let tries = 0;
      const iv = setInterval(() => {
        if (++tries > 20) { clearInterval(iv); this.close(true); rej(new Error('Room not found')); return; }
        this._post('*', null, 'knock');
      }, 200);
      this._welcomed = (hostId) => { clearInterval(iv); this.hostId = hostId; res(); };
      this._post('*', null, 'knock');
    });
    this._welcomed = null;
    this.peers.set(this.hostId, performance.now());
    this._startHeartbeat();
  }
  /** Don't time peers out for ms (they are busy loading a run). */
  grace(ms) { this.graceUntil = performance.now() + ms; }
  _startHeartbeat() {
    let lastTick = performance.now();
    this._hb = setInterval(() => {
      const now = performance.now();
      if (this.isHost) this._post('*', null, 'hb'); else this._post(this.hostId, null, 'hb');
      // this tab was blocked (their heartbeats are still queued behind this timer)
      // or everyone is building a world: forgive the silence
      const stalled = now - lastTick > 2500 || now < (this.graceUntil || 0);
      lastTick = now;
      if (stalled) { for (const id of this.peers.keys()) this.peers.set(id, now); return; }
      for (const [id, seen] of this.peers) {
        if (now - seen > 6000) { this.peers.delete(id); this._lost(id); }
      }
    }, 1000);
  }
  _lost(id) {
    if (this.isHost) this.onDisconnect?.(id);
    else if (id === this.hostId) this._shutdown('host-left');
  }
  _recv(env) {
    if (this.closed || !env || env.from === this.id) return;
    if (env.to !== '*' && env.to !== this.id) return;
    const { from, type } = env;
    if (type === 'probe') { if (this.isHost) this._post(from, null, 'probe-ack'); return; }
    if (type === 'probe-ack') { this._probe?.(); return; }
    if (type === 'knock') {
      if (!this.isHost) return;
      // a joining page often stalls right after knocking (menu shaders compiling): give it 15 s before the 6 s timeout applies
      if (!this.peers.has(from)) { this.peers.set(from, performance.now() + 15000); this._post(from, null, 'welcome'); this.onConnect?.(from); }
      else this._post(from, null, 'welcome');
      return;
    }
    if (type === 'welcome') { if (!this.isHost && this._welcomed) this._welcomed(from); return; }
    if (this.isHost) {
      if (!this.peers.has(from)) {
        // a joiner whose tab was busy loading can be timed out before its hello lands:
        // a hello from an unknown peer starts a fresh connection instead of being dropped
        if (type === 'd' && env.data?.t === 'hello') { this.peers.set(from, performance.now()); this.onConnect?.(from); }
        else return;
      }
    } else if (from !== this.hostId) return;
    this.peers.set(from, performance.now());
    if (type === 'bye') { this.peers.delete(from); this._lost(from); return; }
    if (type === 'hb') return;
    if (type === 'd') this._emitMsg(from, env.data);
  }
  send(connId, m) { this._post(this.isHost ? connId : this.hostId, m); }
  /** Host: drop a client. */
  kick(connId) { this._post(connId, null, 'bye'); this.peers.delete(connId); }
  _shutdown(reason) {
    if (this.closed) return;
    this.closed = true;
    clearInterval(this._hb);
    window.removeEventListener('pagehide', this._unload);
    try { this.ch?.close(); } catch { /* ignore */ }
    this.onClose?.(reason);
  }
  close(silent = false) {
    if (this.closed) return;
    if (!silent && this.ch) { try { this.ch.postMessage({ from: this.id, to: '*', type: 'bye' }); } catch { /* ignore */ } }
    if (silent) { this.closed = true; clearInterval(this._hb); try { this.ch?.close(); } catch { /* ignore */ } window.removeEventListener('pagehide', this._unload); return; }
    this._shutdown('left');
  }
}

// ---------------------------------------------------------------- PeerJS (WebRTC)
function peerErrorText(err) {
  switch (err?.type) {
    case 'unavailable-id': return 'Room code in use';
    case 'peer-unavailable': return 'Room not found';
    case 'browser-incompatible': return 'This browser does not support WebRTC';
    case 'network': case 'server-error': case 'socket-error': case 'socket-closed': case 'disconnected':
      return 'Could not reach the PeerJS matchmaking server — check your connection';
    case 'webrtc': case 'negotiation-failed': return 'Peer-to-peer connection failed (firewall/NAT?)';
  }
  return err?.message || 'Network error';
}
// DataConnection errors that do not mean the link is gone
const SOFT_CONN_ERRORS = new Set(['not-open-yet', 'message-too-big']);
// Messages are JSON-encoded by us and sent over a 'raw' (string) reliable data
// channel. PeerJS's own 'json' serializer refuses (and errors the connection
// on) anything >= 16 KB, so long messages are split into ordered chunks:
//   '#<id>,<index>,<count>,<piece>'   (a whole message always starts with '{')
const CHUNK = 12000;
/**
 * Optional PeerServer override for self-hosting / tests:
 *   ?peerserver=host[:port][/path]   (&peersecure=0 for plain ws/http)
 * Default: the public PeerJS cloud server + PeerJS's default STUN/TURN.
 */
function peerOptions() {
  const o = { debug: 1 };
  try {
    const q = new URLSearchParams(location.search);
    const ps = q.get('peerserver');
    if (ps) {
      const m = /^([^:/]+)(?::(\d+))?(\/.*)?$/.exec(ps);
      if (m) {
        o.host = m[1];
        if (m[2]) o.port = +m[2];
        o.path = m[3] || '/';
        o.secure = q.get('peersecure') !== '0' && location.protocol === 'https:';
        if (q.get('peersecure') === '1') o.secure = true;
      }
    }
  } catch { /* not in a browser */ }
  return o;
}
export class PeerTransport extends BaseTransport {
  constructor() {
    super();
    this.kind = 'peer';
    this.peer = null; this.isHost = false;
    this.conns = new Map(); // connId (remote peer id) -> DataConnection
    this.hostConn = null;
    this._rx = new Map();   // connId -> {id, n, parts[]} chunk reassembly
    this._chunkId = 0;
    this._unload = () => this.close();
  }
  async _peerjs() { const mod = await import('peerjs'); return mod.Peer || mod.default; }
  _destroyPeer() { const p = this.peer; this.peer = null; try { p?.destroy(); } catch { /* ignore */ } }
  async host(code) {
    const Peer = await this._peerjs();
    await new Promise((res, rej) => {
      let done = false;
      const fail = (e) => { if (done) return; done = true; clearTimeout(to); this._destroyPeer(); rej(e); };
      const peer = this.peer = new Peer(PEER_PREFIX + code, peerOptions());
      const to = setTimeout(() => fail(new Error('Could not reach the matchmaking server')), 15000);
      peer.on('open', () => { if (done) return; done = true; clearTimeout(to); res(); });
      peer.on('error', (err) => {
        if (!done) { fail(new Error(peerErrorText(err))); return; }
        console.warn('[net] peer error', err?.type, err);
      });
    });
    this.isHost = true;
    window.addEventListener('pagehide', this._unload);
    this.peer.on('connection', (conn) => this._accept(conn));
    // lost the signalling server (not the players): get the room code back so others can still join
    this.peer.on('disconnected', () => { if (!this.closed && this.peer && !this.peer.destroyed) { try { this.peer.reconnect(); } catch { /* ignore */ } } });
  }
  _accept(conn) {
    if (this.closed) { try { conn.close(); } catch { /* ignore */ } return; }
    conn.on('open', () => {
      if (this.closed) { conn.close(); return; }
      this.conns.set(conn.peer, conn);
      this.onConnect?.(conn.peer);
    });
    conn.on('data', (d) => this._recv(conn.peer, d));
    const gone = () => {
      this._rx.delete(conn.peer);
      if (this.conns.get(conn.peer) === conn) { this.conns.delete(conn.peer); this.onDisconnect?.(conn.peer); }
    };
    conn.on('close', gone);
    conn.on('error', (err) => { if (SOFT_CONN_ERRORS.has(err?.type)) console.warn('[net] connection', err.type); else gone(); });
    conn.on('iceStateChanged', (s) => { if (s === 'failed' || s === 'closed') gone(); });
  }
  async join(code) {
    const Peer = await this._peerjs();
    await new Promise((res, rej) => {
      let opened = false, failed = false;
      const fail = (e) => { if (opened || failed) return; failed = true; clearTimeout(to); this._destroyPeer(); rej(e); };
      const peer = this.peer = new Peer(peerOptions());
      const to = setTimeout(() => fail(new Error('Connection timed out')), 20000);
      peer.on('open', () => {
        if (failed) return;
        const conn = this.hostConn = peer.connect(PEER_PREFIX + code, { reliable: true, serialization: 'raw' });
        conn.on('open', () => { if (failed) { conn.close(); return; } opened = true; clearTimeout(to); res(); });
        conn.on('data', (d) => this._recv('host', d));
        const gone = () => { if (opened) this._shutdown('host-left'); else fail(new Error('Could not connect to the host')); };
        conn.on('close', gone);
        conn.on('error', (err) => { if (SOFT_CONN_ERRORS.has(err?.type)) console.warn('[net] connection', err.type); else gone(); });
        conn.on('iceStateChanged', (s) => { if (s === 'failed' || s === 'closed') gone(); });
      });
      peer.on('error', (err) => {
        if (opened) { console.warn('[net] peer error', err?.type, err); return; }
        fail(new Error(peerErrorText(err)));
      });
    });
    window.addEventListener('pagehide', this._unload);
  }
  _recv(connId, d) {
    if (this.closed) return;
    if (typeof d !== 'string') { if (d && typeof d === 'object') this._emitMsg(connId, d); return; }
    if (d.charCodeAt(0) === 35 /* '#' */) {
      const a = d.indexOf(','), b = d.indexOf(',', a + 1), c = d.indexOf(',', b + 1);
      if (a < 0 || b < 0 || c < 0) return;
      const id = d.slice(1, a), i = +d.slice(a + 1, b), n = +d.slice(b + 1, c);
      if (!(n > 0 && n < 2000 && i >= 0 && i < n)) return;
      let r = this._rx.get(connId);
      if (!r || r.id !== id) { if (i !== 0) return; r = { id, n, parts: [] }; this._rx.set(connId, r); }
      r.parts[i] = d.slice(c + 1);
      if (i !== n - 1) return;
      this._rx.delete(connId);
      d = r.parts.join('');
    }
    let m;
    try { m = JSON.parse(d); } catch { console.warn('[net] bad message'); return; }
    this._emitMsg(connId, m);
  }
  send(connId, m) {
    const c = this.isHost ? this.conns.get(connId) : this.hostConn;
    if (!c || !c.open || this.closed) return;
    try {
      const s = JSON.stringify(m);
      if (s.length <= CHUNK) { c.send(s); return; }
      const id = (++this._chunkId).toString(36), n = Math.ceil(s.length / CHUNK);
      for (let i = 0; i < n; i++) c.send(`#${id},${i},${n},${s.slice(i * CHUNK, (i + 1) * CHUNK)}`);
    } catch (e) { console.warn('[net] send failed', e); }
  }
  kick(connId) { const c = this.conns.get(connId); this.conns.delete(connId); this._rx.delete(connId); try { c?.close(); } catch { /* ignore */ } }
  _shutdown(reason) {
    if (this.closed) return;
    this.closed = true;
    window.removeEventListener('pagehide', this._unload);
    this.conns.clear(); this._rx.clear();
    this._destroyPeer();
    this.onClose?.(reason);
  }
  close() { this._shutdown('left'); }
}

export function createTransport(kind) { return kind === 'local' ? new LocalTransport() : new PeerTransport(); }
