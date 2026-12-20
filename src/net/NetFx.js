// Cosmetic replication: visual effects, positional sounds, projectiles and
// stratagem beacons. Entries are compact arrays:
//   ['x', x,y,z, radius, color|-1, shake]                       explosion
//   ['b', fx,fy,fz, tx,ty,tz, color, duration, width, jagged]   beam / laser / lightning
//   ['t', fx,fy,fz, tx,ty,tz, color, width]                     tracer
//   ['m', x,y,z, dx,dy,dz, scale, color]                        muzzle flash
//   ['f', x,y,z, radius, duration]                              fire area
//   ['k', x,y,z, scale, duration]                               smoke
//   ['a', name, x,y,z, volume, pitch]                           positional sound
//   ['p', team(0 enemy|1 player), x,y,z, vx,vy,vz, gravity, visualIdx, color, life, radius, fuse(-1)]
//   ['B', x,y,z, color, duration]                               landed stratagem beacon
//   ['G', x,y,z, dirX,dirZ, eta]                                 airstrike gunship pass (Stratagems.spawnFlyover)
//   ['Z', x,y,z, radius, color, life, typeIdx]                   call-in ground telegraph / area zone (Stratagems.addZone)
// The host captures everything its authoritative systems do by wrapping the
// Effects instance + audio (hooks installed by installHostHooks). Clients
// record only their own player's visuals explicitly (WeaponSystem/Projectiles).
import * as THREE from 'three';
import { PROP_FACTORIES } from '../models/props.js';
import { q2, num, PROJ_VISUALS, idx, at } from './protocol.js';

const FX_KINDS = ['explosion', 'beam', 'tracer', 'muzzleFlash', 'fire', 'smoke'];
const SKIP_SOUNDS = new Set(['robot_step', 'robot_step_heavy', 'footstep']);
const MAX_PER_FLUSH = 90;
const _a = new THREE.Vector3(), _b = new THREE.Vector3();
const V = (v) => [q2(num(v?.x)), q2(num(v?.y)), q2(num(v?.z))];

export function encodeFx(kind, args) {
  const o = args[2] || {};
  switch (kind) {
    case 'explosion': { const op = args[2] || {}; return ['x', ...V(args[0]), q2(num(args[1], 4)), op.color ?? -1, op.shake === false ? 0 : 1]; }
    case 'beam': return ['b', ...V(args[0]), ...V(args[1]), o.color ?? 0xff2020, q2(num(o.duration, 0.1)), q2(num(o.width, 1)), o.jagged ? 1 : 0];
    case 'tracer': return ['t', ...V(args[0]), ...V(args[1]), o.color ?? 0xffd27a, q2(num(o.width, 1))];
    case 'muzzleFlash': return ['m', ...V(args[0]), ...V(args[1] || { x: 0, y: 0, z: 1 }), q2(num(o.scale, 1)), o.color ?? 0xffc060];
    case 'fire': return ['f', ...V(args[0]), q2(num(args[1], 5)), q2(num(args[2], 10))];
    case 'smoke': { const op = args[1] || {}; return ['k', ...V(args[0]), q2(num(op.scale, 1)), q2(num(op.duration, 1.5))]; }
  }
  return null;
}

export class NetFx {
  constructor(ctx) {
    this.ctx = ctx;
    this.out = [];          // [{e, ex}] — ex = pid to exclude when relaying
    this.suppress = 0;      // >0 while applying remote fx (don't capture)
    this.inFx = 0;          // >0 while inside an Effects call (its own sounds are not captured)
    this.lastSound = new Map();
    this.beacons = [];
    this.restore = [];
    this.group = new THREE.Group();
    ctx.scene.add(this.group);
    this.time = 0;
  }

  record(e, ex = 0) { if (e && this.out.length < MAX_PER_FLUSH * 2) this.out.push({ e, ex }); }

  /** Host: capture every replicated effect + positional sound + projectile. */
  installHostHooks() {
    const ctx = this.ctx, E = ctx.effects;
    for (const k of FX_KINDS) {
      const fn = E[k];
      if (typeof fn !== 'function') continue;
      const self = this;
      E[k] = function (...args) {
        self.inFx++;
        try { if (!self.suppress) self.record(encodeFx(k, args)); } catch (e) { console.warn('[net] fx encode', e); }
        try { return fn.apply(E, args); } finally { self.inFx--; }
      };
      this.restore.push(() => { delete E[k]; if (E[k] !== fn) E[k] = fn; });
    }
    const audio = ctx.audio;
    if (audio) {
      const self = this;
      const play = (name, o = {}) => {
        if (o && o.position && !self.inFx && !self.suppress && !SKIP_SOUNDS.has(name)) {
          const now = performance.now();
          if (now - (self.lastSound.get(name) || 0) > 45) {
            self.lastSound.set(name, now);
            self.record(['a', name, ...V(o.position), q2(num(o.volume, 1)), q2(num(o.pitch, 1))]);
          }
        }
        return audio.play(name, o);
      };
      ctx.audio = new Proxy(audio, { get(t, key) { if (key === 'play') return play; const v = t[key]; return typeof v === 'function' ? v.bind(t) : v; } });
      this.restore.push(() => { ctx.audio = audio; });
    }
  }

  encodeProjectile(p, o) {
    return ['p', p.team === 'player' ? 1 : 0, ...V(p.position), ...V(p.velocity), q2(p.gravity || 0), idx(PROJ_VISUALS, p.visual),
      o.color ?? 0xff4040, q2(Math.min(p.life || 5, 12)), q2(p.radius || 0.1), p.fuse != null ? q2(p.fuse) : -1,
      // armory ordnance (older peers ignore the tail): homing target id + turn, sticky fuse, proximity radius
      p.homing?.target?.id ?? -1, q2(p.homing?.turn || 0), p.stick != null ? q2(p.stick) : -1, q2(p.proximity || 0)];
  }

  /** Take everything recorded since the last flush. */
  take() { const o = this.out; this.out = []; return o.length > MAX_PER_FLUSH ? o.slice(o.length - MAX_PER_FLUSH) : o; }

  /** Apply a list of remote entries locally (never re-captured). */
  apply(list) {
    if (!Array.isArray(list)) return;
    const ctx = this.ctx, E = ctx.effects;
    this.suppress++;
    try {
      for (const f of list) {
        if (!Array.isArray(f)) continue;
        try { this._one(ctx, E, f); } catch (e) { console.warn('[net] bad fx', f?.[0], e); }
      }
    } finally { this.suppress--; }
  }
  _one(ctx, E, f) {
    const n = (i, d = 0) => num(f[i], d);
    switch (f[0]) {
      case 'x': E.explosion(new THREE.Vector3(n(1), n(2), n(3)), n(4, 4), { color: f[5] === -1 ? undefined : f[5], shake: !!f[6] }); break;
      case 'b': E.beam(new THREE.Vector3(n(1), n(2), n(3)), new THREE.Vector3(n(4), n(5), n(6)), { color: n(7), duration: n(8, 0.1), width: n(9, 1), jagged: !!f[10] }); break;
      case 't': E.tracer(_a.set(n(1), n(2), n(3)), _b.set(n(4), n(5), n(6)), { color: n(7), width: n(8, 1) }); break;
      case 'm': E.muzzleFlash(_a.set(n(1), n(2), n(3)), _b.set(n(4), n(5), n(6)), { scale: n(7, 1), color: n(8) }); break;
      case 'f': E.fire(new THREE.Vector3(n(1), n(2), n(3)), n(4, 5), n(5, 10)); break;
      case 'k': E.smoke(new THREE.Vector3(n(1), n(2), n(3)), { scale: n(4, 1), duration: n(5, 1.5) }); break;
      case 'a': if (typeof f[1] === 'string') ctx.audio?.play(f[1], { position: new THREE.Vector3(n(2), n(3), n(4)), volume: n(5, 1), pitch: n(6, 1) }); break;
      case 'p': ctx.projectiles?.spawn({
        cosmetic: true, team: f[1] ? 'player' : 'enemy', position: _a.set(n(2), n(3), n(4)), velocity: _b.set(n(5), n(6), n(7)), gravity: n(8),
        visual: at(PROJ_VISUALS, n(9), 'bolt'), color: n(10), life: n(11, 3), radius: n(12, 0.1), fuse: n(13, -1) >= 0 ? n(13) : undefined, damage: 0,
        homing: n(14, -1) >= 0 && n(15) > 0 ? { target: ctx.enemies?.byId?.get(f[14]) || null, turn: n(15) } : null,
        stick: n(16, -1) >= 0 ? n(16) : undefined, proximity: n(17),
      }); break;
      case 'B': this.beacon(new THREE.Vector3(n(1), n(2), n(3)), n(4, 0xffcc40), n(5, 3)); break;
      case 'Z': ctx.stratagems?.addZone?.(new THREE.Vector3(n(1), n(2), n(3)), Math.min(60, Math.max(0, n(4))), Math.min(300, Math.max(0, n(6))), n(5, 0xff5a3c), ['strike', 'gas', 'smoke', 'fire', 'heal'][n(7) | 0] || 'strike', false); break;
      case 'G': ctx.stratagems?.spawnFlyover?.(new THREE.Vector3(n(1), n(2), n(3)), new THREE.Vector3(n(4), 0, n(5)).normalize(), Math.max(0, n(6))); break;
    }
  }

  /** A landed beacon visual (stratagem call-in marker) that removes itself. */
  beacon(pos, color, duration) {
    let rig = null;
    try { rig = PROP_FACTORIES.beacon({ color }); } catch { return; }
    rig.root.position.copy(pos);
    this.group.add(rig.root);
    this.beacons.push({ rig, t: 0, life: Math.max(0.5, duration) });
  }

  update(dt) {
    this.time += dt;
    for (let i = this.beacons.length - 1; i >= 0; i--) {
      const b = this.beacons[i];
      b.t += dt;
      b.rig.update?.(dt, { landed: true, time: b.t });
      if (b.t >= b.life) { this.group.remove(b.rig.root); b.rig.dispose?.(); this.beacons.splice(i, 1); }
    }
  }

  dispose() {
    for (const r of this.restore.reverse()) { try { r(); } catch { /* ignore */ } }
    this.restore = [];
    for (const b of this.beacons) { this.group.remove(b.rig.root); b.rig.dispose?.(); }
    this.beacons = [];
    this.ctx.scene.remove(this.group);
  }
}
