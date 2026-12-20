// Tower behaviours (host / solo). One handler per data/towers.js `behavior`.
//   { init(T), update(T, dt), onTier?(T), buff?(T, towers), target?(T) -> ctx.targets entry,
//     makeRig?(T, factory, pos), placed?: true (makeRig positions the root), onDamaged?, onDeath?,
//     netUnits?(T, out) (replicated units: gunship, lane vehicle, drones, mines), dispose?(T) }
// T = Tower (Towers.js): T.P = params of the current tier, T.state = behaviour scratch.
//
// Performance: targets are re-acquired on timers with ctx.enemies.queryInto() into shared scratch
// arrays (no per-frame allocation); damage-over-time is applied in ticks (4-10 Hz), not per frame.
// Targets must be alive and not cloaked (cloak > 0.7) — the Sentinel Radar reveals cloakers.
import * as THREE from 'three';
import { PROP_FACTORIES } from '../../models/props.js';
import { DEPLOY_KINDS } from '../../net/protocol.js';
import { grantTowerCredits } from './economy.js';

const q2 = (v) => Math.round(v * 100) / 100;
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _m = new THREE.Vector3();
const SCR = [], SCR2 = [];
const LS = { pos: new THREE.Vector3(), dir: new THREE.Vector3(), right: new THREE.Vector3(), width: 0 };
const KIND = (k) => DEPLOY_KINDS.indexOf(k);

// ------------------------------------------------------------------ helpers
function valid(e, ground) { return e.alive && !(e.cloak > 0.7) && !(ground && e.flying); }
function aimPoint(e, out) { return out.copy(e.position).setY(e.position.y + e.height * 0.55); }
function stunOne(e, dur) { if (!e.alive) return; e.stunTimer = Math.max(e.stunTimer, dur * (e.isBoss ? 0.3 : 1)); e.windup = 0; e.burstLeft = 0; }

/** Pick a target in range around T. mode: first | nearest | strong | armored | air */
function acquire(T, range, mode = 'first', o = {}) {
  const ctx = T.ctx, list = ctx.enemies.queryInto(T.position, range, SCR);
  let best = null, bs = -Infinity;
  for (const e of list) {
    if (!valid(e, o.ground) || e === o.not) continue;
    if (o.minRange && Math.hypot(e.position.x - T.position.x, e.position.z - T.position.z) < o.minRange) continue;
    let s;
    if (mode === 'nearest') s = -e.position.distanceToSquared(T.position);
    else if (mode === 'strong') s = e.hp;
    else if (mode === 'armored') s = (e.def.armor || 0) * 1e5 + e.hp;
    else if (mode === 'air') s = (e.flying ? 1e6 : 0) + e.pathDist;
    else s = e.pathDist; // 'first': closest to the base
    if (o.skip && o.skip(e)) s -= 1e7;
    if (s > bs) { bs = s; best = e; }
  }
  return best;
}
const GROUND = { ground: true }, NOOPT = {};
const CRYO_OPT = { skip: (e) => e.stunTimer > 0 || e.slowT > 0.3 };
function inRange(T, e, range) { return e && valid(e) && e.position.distanceTo(T.position) - e.radius <= range; }

/** Where e will be in `t` seconds (walks along the lane). */
function lead(ctx, e, t, out) {
  out.copy(e.position);
  if (e.stunTimer > 0 || !e.anim?.moving) return out;
  const sp = Math.min(e.def.speed * (e.slowT > 0 ? 1 - e.slowAmt : 1), 9) * t * 0.85;
  ctx.world.lane.sample(Math.min(ctx.world.lane.length - 1, e.pathDist + sp), LS);
  out.x = LS.pos.x + LS.right.x * e.lateral; out.z = LS.pos.z + LS.right.z * e.lateral;
  return out;
}

function hitscan(T, e, dmg, P, muzzleIdx = 0) {
  const ctx = T.ctx;
  T.muzzle(muzzleIdx, _m);
  aimPoint(e, _a);
  ctx.enemies.damage(e, dmg, { type: P.type || 'ballistic', source: 'turret', point: _a.clone(), armorPierce: P.armorPierce || 0 });
  return _a;
}

function rowFor(nid, kind, x, y, z, yaw, aimYaw, aimPitch, hp01, t, firing, fireSeq, param, tier, extra = 0, active = 0) {
  return [nid, KIND(kind), q2(x), q2(y), q2(z), q2(yaw), q2(aimYaw), q2(aimPitch), q2(hp01), q2(t), firing ? 1 : 0, fireSeq, q2(param), tier, 0, 0, q2(extra), active ? 1 : 0, 0];
}

// ------------------------------------------------------------------ guns (hitscan)
const gun = {
  init(T) { Object.assign(T.state, { cd: 0.5, pick: 0, tgt: null, spinK: 0, shots: 0 }); },
  update(T, dt) {
    const P = T.P, st = T.state, ctx = T.ctx;
    const range = P.range * T.rangeMult;
    st.pick -= dt;
    if (st.pick <= 0 || (st.tgt && !inRange(T, st.tgt, range))) { st.pick = 0.3; st.tgt = acquire(T, range, P.target || 'first', P.ground ? GROUND : NOOPT); }
    const e = st.tgt;
    if (P.spinUp) { st.spinK = Math.max(0, Math.min(1, st.spinK + (e ? dt / P.spinUp : -dt / 1.5))); T.spin = 0.1 + st.spinK; }
    if (P.charge) T.charge = Math.min(1, T.charge + dt * P.fireRate * T.rateMult);
    if (!e) { st.cd = Math.max(st.cd - dt, -0.01); return; }
    aimPoint(e, _a); T.aimAt(_a, 1.1);
    const rate = P.fireRate * T.rateMult * (P.spinUp ? 0.2 + 0.8 * st.spinK : 1);
    st.cd -= dt;
    let n = 0;
    while (st.cd <= 0 && n < 3 && e.alive) {
      st.cd += 1 / rate; n++;
      this.shoot(T, e);
    }
    if (st.cd < -0.2) st.cd = 0;
    T.firing = true;
  },
  shoot(T, e) {
    const P = T.P, st = T.state, ctx = T.ctx;
    st.shots++;
    const mi = st.shots % Math.max(1, (T.rig.activeMuzzles || T.rig.muzzles)?.length || 1);
    const dmg = P.damage * T.dmgMult;
    T.fired();
    T.charge = 0;
    if (P.pierce) {
      // rail slug: every robot near the line from the muzzle through the target, nearest first
      T.muzzle(mi, _m); aimPoint(e, _b);
      _d.subVectors(_b, _m).normalize();
      const list = ctx.enemies.queryInto(T.position, P.range * T.rangeMult + 4, SCR2);
      let hits = 0;
      // hit the target first, then others along the line
      ctx.enemies.damage(e, dmg, { type: P.type, source: 'turret', point: _b.clone() }); hits++;
      for (const o of list) {
        if (hits > P.pierce || o === e || !o.alive) continue;
        _c.subVectors(aimPoint(o, _a), _m);
        const along = _c.dot(_d);
        if (along < 0) continue;
        const off = _c.addScaledVector(_d, -along).length();
        if (off < o.radius + 0.6) { ctx.enemies.damage(o, dmg * 0.8, { type: P.type, source: 'turret', point: _a.clone() }); hits++; }
      }
      _c.copy(_m).addScaledVector(_d, P.range * T.rangeMult);
      ctx.effects.beam(_m, _c, { color: 0x7fe0ff, duration: 0.25, width: T.tier >= 5 ? 3 : 2 });
      ctx.effects.muzzleFlash(_m, _d, { scale: 1.4, color: 0x9fe8ff });
      ctx.audio?.play(P.sound || 'railgun', { position: _m, volume: 0.8 });
      return;
    }
    const at = hitscan(T, e, dmg, P, mi);
    if (P.splash) ctx.projectiles.explode(at, P.splash, (P.splashDamage || 0) * T.dmgMult * (dmg / P.damage / T.dmgMult), { type: 'explosive', source: 'turret' });
    if (st.shots % (P.tracerEvery || 1) === 0) {
      _d.subVectors(at, _m).normalize();
      if (P.tracer === 'shell') ctx.effects.tracer(_m, at, { color: 0xffb060, width: 2.5 });
      else ctx.effects.tracer(_m, at, { color: T.tier >= 5 ? 0x9ff0ff : 0xffe080 });
      ctx.effects.muzzleFlash(_m, _d, { scale: P.tracer === 'shell' ? 1.3 : 0.7 });
    }
    if (st.shots % (P.fireRate > 15 ? 3 : 1) === 0) ctx.audio?.play(P.sound || 'turret_fire_mg', { position: _m, volume: 0.55 });
  },
};

// ------------------------------------------------------------------ lobbed shells (mortar / howitzer / acid)
const lob = {
  init(T) { Object.assign(T.state, { cd: 1, pick: 0, tgt: null, salvo: 0, salvoT: 0, zones: [] }); },
  pick(T) {
    const P = T.P, range = P.range * T.rangeMult;
    if (P.target !== 'cluster') return acquire(T, range, P.target, { ground: true, minRange: P.minRange });
    // densest knot of light robots (heavy armour counts little: the mortar is a swarm killer)
    const list = T.ctx.enemies.queryInto(T.position, range, SCR);
    const R2 = P.splashRadius * P.splashRadius;
    let best = null, bs = -Infinity;
    const stride = Math.max(1, Math.floor(list.length / 24));
    for (let i = 0; i < list.length; i += stride) {
      const e = list[i];
      if (!valid(e, true)) continue;
      const dist = Math.hypot(e.position.x - T.position.x, e.position.z - T.position.z);
      if (P.minRange && dist < P.minRange) continue;
      let n = 0;
      for (const o of list) if (!o.flying && o.position.distanceToSquared(e.position) < R2) n += (o.def.armor || 0) >= 0.5 ? 0.25 : 1;
      const s = n * 100 - dist;
      if (s > bs) { bs = s; best = e; }
    }
    return best;
  },
  update(T, dt) {
    const P = T.P, st = T.state;
    st.pick -= dt;
    if (st.pick <= 0 || !st.tgt?.alive) { st.pick = 0.5; st.tgt = this.pick(T); }
    this.zonesUpdate(T, dt);
    const e = st.tgt;
    if (!e) return;
    T.aimAt(e.position, 1);
    T.aimPitch = 0.75 + Math.min(0.4, e.position.distanceTo(T.position) / 400);
    T.firing = true;
    st.cd -= dt * T.rateMult;
    if (st.cd <= 0 && st.salvo <= 0) { st.cd = 1 / P.fireRate; st.salvo = P.shells || 1; st.salvoT = 0; }
    if (st.salvo > 0) {
      st.salvoT -= dt;
      if (st.salvoT <= 0) { st.salvoT = 0.22; this.shell(T, e, (P.shells || 1) - st.salvo); st.salvo--; }
    }
  },
  shell(T, e, k) {
    const ctx = T.ctx, P = T.P;
    T.fired();
    T.muzzle(k, _m);
    const flight = P.flight || 2;
    lead(ctx, e, flight, _b);
    if (k > 0) { _b.x += (Math.random() - 0.5) * P.splashRadius * 0.9; _b.z += (Math.random() - 0.5) * P.splashRadius * 0.9; }
    const g = 16;
    const vel = new THREE.Vector3((_b.x - _m.x) / flight, (_b.y - _m.y + 0.5 * g * flight * flight) / flight, (_b.z - _m.z) / flight);
    const dmg = P.damage * T.dmgMult;
    const self = this;
    ctx.projectiles.spawn({
      team: 'player', position: _m.clone(), velocity: vel, gravity: g, damage: 0, splashRadius: P.splashRadius, splashDamage: dmg,
      armorScale: P.armorScale || 0, type: 'explosive', visual: P.visual || 'mortar', color: P.color ?? 0x80ff80, source: 'turret', life: flight + 3, radius: 0.15,
      onImpact: P.acid ? (hit) => self.acidHit(T, hit.point) : undefined,
    });
    ctx.audio?.play(P.sound || 'turret_fire_mortar', { position: _m });
  },
  acidHit(T, p) {
    const ctx = T.ctx, A = T.P.acid;
    ctx.projectiles.explode(p, T.P.splashRadius, T.P.damage * T.dmgMult, { type: 'energy', source: 'turret', color: 0x7dff3a });
    if (T.removed) return;
    const zones = T.state.zones;
    if (zones.length >= 8) zones.shift();
    zones.push({ pos: p.clone().setY(0.1), t: 0, tick: 0, life: A.time });
    ctx.audio?.play('acid_sizzle', { position: p, volume: 0.7 });
  },
  zonesUpdate(T, dt) {
    const zones = T.state.zones; if (!zones.length) return;
    const ctx = T.ctx, A = T.P.acid;
    for (let i = zones.length - 1; i >= 0; i--) {
      const z = zones[i];
      z.t += dt; z.tick -= dt;
      if (z.t > z.life) { zones.splice(i, 1); continue; }
      if (z.tick > 0) continue;
      z.tick = 0.25;
      for (const e of ctx.enemies.queryInto(z.pos, A.radius, SCR2)) {
        if (!e.alive || e.flying) continue;
        ctx.enemies.applyStatus(e, 'shred', A.shred, 1.2);
        ctx.enemies.damage(e, A.dps * 0.25 * T.dmgMult, { type: 'fire', source: 'turret', splash: true });
      }
      _a.copy(z.pos); _a.x += (Math.random() - 0.5) * A.radius; _a.z += (Math.random() - 0.5) * A.radius;
      ctx.effects.sparks(_a, 3, 0x7dff3a);
      if (Math.random() < 0.3) ctx.effects.smoke(_a, { scale: 0.8, duration: 1.2 });
    }
  },
};

// ------------------------------------------------------------------ chain lightning (tesla / storm coil)
const chain = {
  init(T) { Object.assign(T.state, { cd: 0.5, hit: new Set() }); },
  update(T, dt) {
    const P = T.P, st = T.state, ctx = T.ctx;
    const range = P.range * T.rangeMult;
    st.cd -= dt * T.rateMult;
    if (st.cd > 0) { T.firing = st.cd > 1 / P.fireRate - 0.3; return; }
    const first = acquire(T, range, 'nearest');
    if (!first) { st.cd = 0.15; return; }
    st.cd = 1 / P.fireRate;
    T.fired();
    T.aimAt(first.position, 1);
    const hit = st.hit; hit.clear();
    T.muzzle(0, _m);
    _b.copy(_m);
    const dmg = P.damage * T.dmgMult;
    let cur = first;
    for (let k = 0; k < P.chains && cur; k++) {
      hit.add(cur);
      aimPoint(cur, _c);
      ctx.effects.beam(_b, _c, { color: T.id === 'tower_stormcoil' ? 0xb08cff : 0x9fd8ff, jagged: true, duration: 0.15 });
      ctx.enemies.damage(cur, dmg, { type: 'energy', source: 'turret', point: _c.clone() });
      if (P.stun) stunOne(cur, P.stun);
      _b.copy(_c);
      let next = null, nd = Infinity;
      for (const o of ctx.enemies.queryInto(cur.position, P.chainRange, SCR2)) {
        if (hit.has(o) || !valid(o)) continue;
        const d = o.position.distanceToSquared(cur.position);
        if (d < nd) { nd = d; next = o; }
      }
      cur = next;
    }
    ctx.audio?.play('turret_fire_tesla', { position: _m, pitch: T.id === 'tower_stormcoil' ? 0.8 : 1 });
  },
};

// ------------------------------------------------------------------ laser beam (ramps on one target)
const beam = {
  init(T) { Object.assign(T.state, { tgt: null, tgt2: null, lockT: 0, tick: 0, pick: 0, acc: 0, acc2: 0, fx: 0 }); },
  update(T, dt) {
    const P = T.P, st = T.state, ctx = T.ctx;
    const range = P.range * T.rangeMult;
    st.pick -= dt;
    if (st.tgt ? !inRange(T, st.tgt, range) : st.pick <= 0) { st.tgt = acquire(T, range, 'strong'); st.lockT = 0; if (!st.tgt) st.pick = 0.3; }
    if (P.beams > 1 && st.tgt && (st.pick <= 0 || (st.tgt2 && (!inRange(T, st.tgt2, range) || st.tgt2 === st.tgt)))) { st.pick = 0.5; st.tgt2 = acquire(T, range, 'strong', { not: st.tgt }); }
    const e = st.tgt;
    if (!e) { T.charge = Math.max(0, T.charge - dt); return; }
    st.lockT += dt;
    const ramp = 1 + (P.rampMax - 1) * Math.min(1, st.lockT / P.rampTime);
    T.charge = (ramp - 1) / Math.max(0.01, P.rampMax - 1);
    aimPoint(e, _a); T.aimAt(_a, 1.1);
    T.firing = true;
    const dps = P.dps * T.dmgMult * T.rateMult;
    st.acc += dps * ramp * dt;
    if (st.tgt2) st.acc2 += dps * dt;
    st.tick -= dt;
    if (st.tick <= 0) {
      st.tick = 0.1;
      T.fireSeq++;
      T.muzzle(0, _m);
      ctx.effects.beam(_m, _a, { color: T.tier >= 5 ? 0xffd27a : 0xff4a3a, duration: 0.13, width: 1 + T.charge * 1.6 });
      ctx.enemies.damage(e, st.acc, { type: 'energy', source: 'turret', point: _a.clone() }); st.acc = 0;
      if (st.tgt2?.alive) {
        T.muzzle(1, _m); aimPoint(st.tgt2, _b);
        ctx.effects.beam(_m, _b, { color: 0xffd27a, duration: 0.13, width: 1 });
        ctx.enemies.damage(st.tgt2, st.acc2, { type: 'energy', source: 'turret', point: _b.clone() });
      }
      st.acc2 = 0;
      st.fx -= 0.1;
      if (st.fx <= 0) { st.fx = 0.5; ctx.audio?.play('laser_hum', { position: _m, volume: 0.6, pitch: 0.9 + T.charge * 0.4 }); }
    }
  },
};

// ------------------------------------------------------------------ cryo lance
const cryo = {
  init(T) { Object.assign(T.state, { tgt: null, chill: 0, tick: 0, pick: 0, fx: 0 }); },
  update(T, dt) {
    const P = T.P, st = T.state, ctx = T.ctx;
    const range = P.range * T.rangeMult;
    st.pick -= dt;
    // prefer robots that are not frozen / slowed yet
    if (st.tgt ? (!inRange(T, st.tgt, range) || (st.tgt.stunTimer > 0.3 && st.pick <= 0)) : st.pick <= 0) {
      st.pick = 0.4;
      st.tgt = acquire(T, range, 'first', CRYO_OPT);
      st.chill = 0;
    }
    const e = st.tgt;
    if (!e) { T.charge = 0; return; }
    aimPoint(e, _a); T.aimAt(_a, 1.1);
    T.firing = true;
    st.chill += dt * T.rateMult;
    T.charge = Math.min(1, st.chill / P.freezeAfter);
    st.tick -= dt;
    if (st.tick > 0) return;
    st.tick = 0.15;
    T.fireSeq++;
    T.muzzle(0, _m);
    ctx.effects.beam(_m, _a, { color: 0x9fe8ff, duration: 0.17, width: 1.4 });
    ctx.enemies.applyStatus(e, 'slow', P.slow, 1.2);
    ctx.enemies.applyStatus(e, 'vuln', P.vuln, 2);
    ctx.enemies.damage(e, P.dps * 0.15 * T.dmgMult, { type: 'energy', source: 'turret', point: _a.clone(), splash: true });
    if (st.chill >= P.freezeAfter) {
      st.chill = 0;
      stunOne(e, P.freeze);
      ctx.effects.sparks(_a, 10, 0xbff4ff);
      ctx.audio?.play('cryo_freeze', { position: _a });
      st.pick = 0; // move on to the next robot
    }
    st.fx -= 0.15;
    if (st.fx <= 0) { st.fx = 0.6; ctx.audio?.play('cryo_hiss', { position: _m, volume: 0.5 }); }
  },
};

// ------------------------------------------------------------------ flamethrower (cone, ground only)
const flame = {
  init(T) { Object.assign(T.state, { tgt: null, pick: 0, tick: 0, burn: [], fx: 0, snd: 0 }); },
  update(T, dt) {
    const P = T.P, st = T.state, ctx = T.ctx;
    const range = P.range * T.rangeMult;
    st.pick -= dt;
    if (st.pick <= 0 || (st.tgt && !inRange(T, st.tgt, range))) { st.pick = 0.25; st.tgt = acquire(T, range, 'nearest', GROUND); }
    this.burnTick(T, dt);
    const e = st.tgt;
    if (!e) return;
    T.aimAt(e.position, 0.9); T.aimPitch = Math.max(-0.2, T.aimPitch);
    T.firing = true;
    st.tick -= dt;
    if (st.tick > 0) return;
    st.tick = 0.1;
    T.fireSeq++;
    const yaw = T.aimYaw + T.root.rotation.y, cosC = Math.cos(P.cone);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const dmg = P.dps * 0.1 * T.dmgMult * T.rateMult;
    for (const o of ctx.enemies.queryInto(T.position, range, SCR2)) {
      if (!valid(o, true)) continue;
      const dx = o.position.x - T.position.x, dz = o.position.z - T.position.z, d = Math.hypot(dx, dz) || 1;
      if ((dx * fx + dz * fz) / d < cosC && d > 1.5) continue;
      ctx.enemies.damage(o, dmg, { type: 'fire', source: 'turret', splash: true });
      this.ignite(T, o);
    }
    // visuals: flame tongues along the cone + burning ground at the end
    T.muzzle(0, _m);
    _d.set(fx, 0, fz);
    st.fx -= 0.1;
    const plasma = T.tier >= 5;
    for (let k = 1; k <= 3; k++) {
      _a.copy(_m).addScaledVector(_d, range * k * 0.28); _a.y = Math.max(0.4, _m.y - k * 0.15);
      ctx.effects.muzzleFlash(_a, _d, { scale: 0.9 + k * 0.6, color: plasma ? 0x7fc8ff : 0xff7a20 });
    }
    if (st.fx <= 0) {
      st.fx = 0.6;
      _a.copy(T.position).addScaledVector(_d, range * 0.7);
      ctx.effects.fire(_a, 2.2, 0.8);
    }
    st.snd -= 0.1;
    if (st.snd <= 0) { st.snd = 0.45; ctx.audio?.play('flame_roar', { position: _m, volume: 0.7 }); }
  },
  ignite(T, e) {
    const b = T.state.burn;
    for (const x of b) if (x.e === e) { x.t = T.P.burnTime; return; }
    if (b.length < 40) b.push({ e, t: T.P.burnTime, tick: 0 });
  },
  burnTick(T, dt) {
    const b = T.state.burn, ctx = T.ctx;
    for (let i = b.length - 1; i >= 0; i--) {
      const x = b[i];
      x.t -= dt; x.tick -= dt;
      if (x.t <= 0 || !x.e.alive) { b.splice(i, 1); continue; }
      if (x.tick <= 0) { x.tick = 0.5; ctx.enemies.damage(x.e, T.P.burnDps * 0.5 * T.dmgMult, { type: 'fire', source: 'turret', splash: true }); if (Math.random() < 0.4) ctx.effects.sparks(aimPoint(x.e, _a), 2, 0xff8a30); }
    }
  },
};

// ------------------------------------------------------------------ missile battery (anti-air)
const missile = {
  init(T) { Object.assign(T.state, { cd: 1, salvo: 0, salvoT: 0, tgt: null, pick: 0, k: 0 }); },
  update(T, dt) {
    const P = T.P, st = T.state;
    const range = P.range * T.rangeMult;
    st.pick -= dt;
    if (st.pick <= 0 || (st.tgt && !inRange(T, st.tgt, range))) { st.pick = 0.3; st.tgt = acquire(T, range, 'air'); }
    st.cd -= dt * T.rateMult;
    const e = st.tgt;
    if (!e) return;
    aimPoint(e, _a); T.aimAt(_a, 1.2); T.aimPitch = Math.max(0.25, T.aimPitch + 0.25);
    T.firing = true;
    if (st.cd <= 0 && st.salvo <= 0) { st.cd = P.reload; st.salvo = P.salvo; st.salvoT = 0; }
    if (st.salvo > 0) {
      st.salvoT -= dt;
      if (st.salvoT <= 0) {
        st.salvoT = 0.11; st.salvo--;
        // spread the salvo over the flyers near the target
        let t = e;
        if (st.salvo % 2 === 1) for (const o of T.ctx.enemies.queryInto(e.position, 10, SCR2)) if (o !== e && valid(o) && o.flying === e.flying) { t = o; break; }
        this.launch(T, t);
      }
    }
  },
  launch(T, e) {
    const ctx = T.ctx, P = T.P, st = T.state;
    T.fired();
    T.muzzle(st.k++ % Math.min(P.salvo, (T.rig.activeMuzzles || T.rig.muzzles)?.length || 1), _m);
    const speed = 60;
    aimPoint(e, _b);
    const tt = _b.distanceTo(_m) / speed;
    lead(ctx, e, tt, _c); _c.y = _b.y;
    const vel = new THREE.Vector3().subVectors(_c, _m).normalize().multiplyScalar(speed);
    const dmg = P.damage * T.dmgMult * (e.flying ? P.airMult : P.groundMult);
    ctx.projectiles.spawn({ team: 'player', position: _m.clone(), velocity: vel, damage: dmg * 0.5, splashRadius: P.splashRadius, splashDamage: dmg * 0.5,
      type: 'explosive', visual: 'rocket', color: 0xffa040, source: 'turret', life: tt + 1.2, radius: e.flying ? 0.7 : 0.3 });
    ctx.audio?.play('missile_launch', { position: _m, volume: 0.6 });
  },
};

// ------------------------------------------------------------------ fields
const field = {
  init(T) { T.state.tick = 0; T.param = T.P.radius; },
  onTier(T) { T.param = T.P.radius; },
  update(T, dt) {
    const P = T.P, st = T.state, ctx = T.ctx;
    T.param = P.radius;
    st.tick -= dt;
    if (st.tick > 0) return;
    st.tick = 0.25;
    let n = 0;
    for (const e of ctx.enemies.queryInto(T.position, P.radius, SCR)) {
      if (!e.alive) continue;
      ctx.enemies.applyStatus(e, 'slow', P.slow, 0.45);
      if (P.vuln) ctx.enemies.applyStatus(e, 'vuln', P.vuln, 0.45);
      n++;
    }
    T.active = n > 0;
    if (n && Math.random() < 0.25) ctx.audio?.play('stasis_hum', { position: T.position, volume: 0.4 });
  },
};

const emp = {
  init(T) { T.param = T.P.radius; T.charge = 0.5; },
  onTier(T) { T.param = T.P.radius; },
  update(T, dt) {
    const P = T.P, ctx = T.ctx;
    T.param = P.radius;
    T.charge = Math.min(1, T.charge + (dt / P.interval) * T.rateMult);
    T.active = T.charge >= 1;
    if (T.charge < 1) return;
    const list = ctx.enemies.queryInto(T.position, P.radius, SCR);
    let any = false;
    for (const e of list) if (e.alive && !(e.stunTimer > 0.5)) { any = true; break; }
    if (!any) return;
    T.charge = 0; T.fired();
    ctx.effects.explosion(_a.copy(T.position).setY(1.5), P.radius, { color: 0x9a7bff, shake: false });
    ctx.enemies.stun(T.position, P.radius, P.stun);
    for (const e of ctx.enemies.queryInto(T.position, P.radius, SCR)) ctx.enemies.damage(e, P.damage * T.dmgMult, { type: 'energy', source: 'turret', splash: true });
    ctx.audio?.play('ems_blast', { position: T.position, volume: 0.7 });
  },
};

const gravity = {
  init(T) {
    const pr = T.ctx.world.lane.project(T.position);
    Object.assign(T.state, { pd: pr.dist, lat: pr.lateral, tick: 0, fx: 0 });
    T.param = T.P.radius;
  },
  onTier(T) { T.param = T.P.radius; },
  update(T, dt) {
    const P = T.P, st = T.state, ctx = T.ctx;
    T.param = P.radius;
    let n = 0;
    st.tick -= dt;
    const slowTick = st.tick <= 0;
    if (slowTick) st.tick = 0.25;
    for (const e of ctx.enemies.queryInto(T.position, P.radius, SCR)) {
      if (!e.alive || e.flying || e.isBoss) continue;
      n++;
      const k = P.pull * dt * (e.def.radius >= 1.5 ? 0.35 : 1);
      const dd = st.pd - e.pathDist, dl = st.lat - e.lateral;
      if (Math.abs(dd) > 0.8) {
        let nd = e.pathDist + Math.sign(dd) * Math.min(Math.abs(dd), k);
        // never drag a robot through a gate / wall it is held at
        if (dd > 0) { const b = ctx.targets.nextBlocker(e.pathDist, e.lateral); if (b) nd = Math.min(nd, Math.max(e.pathDist, b.pathDist - e.radius - 0.7)); }
        e.pathDist = nd;
      }
      if (Math.abs(dl) > 0.8) e.lateral += Math.sign(dl) * Math.min(Math.abs(dl), k * 0.6);
      if (slowTick) ctx.enemies.applyStatus(e, 'slow', P.slow, 0.45);
    }
    T.active = n > 0;
    st.fx -= dt;
    if (T.active && st.fx <= 0) { st.fx = 1.2; ctx.audio?.play('gravity_hum', { position: T.position, volume: 0.6 }); }
  },
};

const fence = {
  makeRig(T, f, pos) {
    const ctx = T.ctx, lane = ctx.world.lane;
    const pr = lane.project(pos);
    const rig = f({});
    rig.root.position.copy(pos).setY(ctx.world.groundHeight(pos.x, pos.z));
    T.state.pd = pr.dist;
    const s = lane.sample(pr.dist, LS);
    T.state.width = s.width;
    T.state.a = lane.pointAt(pr.dist, -s.width / 2 + 0.3, new THREE.Vector3()).setY(1);
    T.state.b = lane.pointAt(pr.dist, s.width / 2 - 0.3, new THREE.Vector3()).setY(1);
    return rig;
  },
  placed: false,
  init(T) { Object.assign(T.state, { tick: 0, fx: 0 }); },
  update(T, dt) {
    const P = T.P, st = T.state, ctx = T.ctx;
    st.tick -= dt; st.fx -= dt;
    // face the far end of the fence
    const far = st.a.distanceToSquared(T.position) > st.b.distanceToSquared(T.position) ? st.a : st.b;
    T.aimAt(far, 1.5);
    if (st.fx <= 0) {
      st.fx = 0.14;
      T.muzzle(0, _m); T.fireSeq++;
      ctx.effects.beam(_m, st.a, { color: 0x9fd8ff, jagged: true, duration: 0.16, width: 1 + T.tier * 0.15 });
      ctx.effects.beam(_m, st.b, { color: 0x9fd8ff, jagged: true, duration: 0.16, width: 1 + T.tier * 0.15 });
      if (T.tier >= 3) ctx.effects.beam(st.a, st.b, { color: 0xbfe8ff, jagged: true, duration: 0.16, width: 0.8 });
    }
    if (st.tick > 0) return;
    st.tick = 0.2;
    let n = 0;
    const mid = _c.lerpVectors(st.a, st.b, 0.5);
    for (const e of ctx.enemies.queryInto(mid, st.width / 2 + 3, SCR)) {
      if (!e.alive || e.flying || Math.abs(e.pathDist - st.pd) > P.band) continue;
      ctx.enemies.damage(e, P.dps * 0.2 * T.dmgMult, { type: 'energy', source: 'turret', splash: true });
      ctx.enemies.applyStatus(e, 'slow', P.slow, 0.5);
      n++;
    }
    T.active = n > 0; T.firing = n > 0;
    if (n && Math.random() < 0.4) ctx.audio?.play('turret_fire_tesla', { position: mid, volume: 0.35, pitch: 1.3 });
  },
};

const grinder = {
  target(T) {
    return { kind: 'turret', position: T.position, radius: 1.2, height: 0.6, priority: 0.5, get alive() { return T.alive; }, takeDamage: (a, i) => T.takeDamage(a, i) };
  },
  init(T) { Object.assign(T.state, { tick: 0, snd: 0 }); T.param = T.P.radius; },
  onTier(T) { T.param = T.P.radius; },
  update(T, dt) {
    const P = T.P, st = T.state, ctx = T.ctx;
    st.tick -= dt;
    T.spin = T.active ? 1 : 0.2;
    if (st.tick > 0) { T.firing = T.active; return; }
    st.tick = 0.2;
    let n = 0;
    for (const e of ctx.enemies.queryInto(T.position, P.radius, SCR)) {
      if (!e.alive || e.flying) continue;
      ctx.enemies.damage(e, P.dps * 0.2 * T.dmgMult, { type: 'ballistic', armorPierce: 0.5, source: 'turret', splash: true });
      ctx.enemies.applyStatus(e, 'slow', P.slow, 0.5);
      if (Math.random() < 0.5) ctx.effects.sparks(aimPoint(e, _a).setY(0.4), 4, 0xffc060);
      n++;
    }
    T.active = n > 0; T.firing = T.active;
    if (n) { T.fireSeq++; st.snd -= 0.2; if (st.snd <= 0) { st.snd = 0.5; ctx.audio?.play('grinder_whirr', { position: T.position, volume: 0.7 }); } }
  },
};

// ------------------------------------------------------------------ support
const aegis = {
  init(T) { Object.assign(T.state, { scan: 0, fx: 0, sh: null }); },
  onTier(T) { const s = T.state.sh; if (s) { const k = s.max > 0 ? s.hp / s.max : 1; s.max = T.P.shieldHp; s.hp = s.max * k; } },
  update(T, dt) {
    const P = T.P, st = T.state, ctx = T.ctx, mgr = T.mgr;
    st.scan -= dt;
    if (st.scan <= 0) {
      st.scan = 1;
      // nearest standing gate in range
      let gi = -1, bd = P.range;
      for (const g of ctx.chokepoints.list) { if (g.destroyed) continue; const d = g.cp.position.distanceTo(T.position); if (d < bd) { bd = d; gi = g.index; } }
      if (gi < 0) { if (st.sh) { mgr.gateShields.splice(mgr.gateShields.indexOf(st.sh), 1); st.sh = null; } }
      else if (!st.sh) { st.sh = { tower: T, gate: gi, hp: P.shieldHp, max: P.shieldHp, idle: 99, hitT: 0 }; mgr.gateShields.push(st.sh); ctx.audio?.play('shield_up', { position: T.position, volume: 0.6 }); }
      else st.sh.gate = gi;
    }
    const sh = st.sh;
    T.active = !!sh && sh.hp > 0;
    T.charge = sh ? sh.hp / sh.max : 0;
    if (!sh) return;
    sh.idle += dt;
    if (sh.idle > P.regenDelay) sh.hp = Math.min(sh.max, sh.hp + P.regen * dt * T.rateMult);
    const g = ctx.chokepoints.list[sh.gate];
    _b.copy(g.cp.position).setY(2.4);
    T.aimAt(_b, 1.3);
    st.fx -= dt;
    if (st.fx <= 0 && sh.hp > 0) {
      st.fx = 0.3; T.fireSeq++;
      T.muzzle(0, _m);
      ctx.effects.beam(_m, _b, { color: 0x6fd0ff, duration: 0.34, width: 0.8 + T.charge });
      if (sh.hitT > 0) { sh.hitT = 0; ctx.effects.sparks(_b, 6, 0x6fd0ff); ctx.audio?.play('shield_hit', { position: _b, volume: 0.5 }); }
    }
  },
  dispose(T) { const sh = T.state.sh; if (sh) { const i = T.mgr.gateShields.indexOf(sh); if (i >= 0) T.mgr.gateShields.splice(i, 1); T.state.sh = null; } },
  onDeath(T) { this.dispose(T); },
};

const repair = {
  init(T) { Object.assign(T.state, { tick: 0 }); T.param = T.P.radius; },
  onTier(T) { T.param = T.P.radius; },
  update(T, dt) {
    const P = T.P, st = T.state, ctx = T.ctx;
    T.param = P.radius;
    st.tick -= dt;
    if (st.tick > 0) return;
    st.tick = 0.5;
    let any = false;
    T.muzzle(0, _m);
    for (const o of T.mgr.list) {
      if (o === T || !o.alive || o.hp >= o.maxHp || o.position.distanceTo(T.position) > P.radius) continue;
      o.hp = Math.min(o.maxHp, o.hp + P.towerHps * 0.5 * T.rateMult);
      ctx.effects.beam(_m, _a.copy(o.position).setY(o.position.y + 1.2), { color: 0x5ef08f, duration: 0.25, width: 0.6 });
      any = true;
    }
    for (const who of T.mgr.strat._playersNear(T.position, P.radius)) {
      if (who.local) { if (ctx.player.health < ctx.player.maxHealth) { ctx.player.heal(P.playerHps * 0.5); any = true; } }
      else {
        const rs = ctx.net?.remotes?.get?.(who.pid)?.st; // skip squad-mates already at full health (no grant spam)
        if (rs && +rs.hp >= (+rs.mhp || 100)) continue;
        ctx.net?.grant?.(who.pid, { k: 'heal', n: Math.round(P.playerHps * 0.5) }); any = true;
      }
    }
    for (const g of ctx.chokepoints.list) {
      if (g.destroyed || g.hp >= g.maxHp || g.cp.position.distanceTo(T.position) > P.radius + g.cp.width * 0.5) continue;
      ctx.chokepoints.repairGate(g.index, (P.gateHps * 0.5) / g.maxHp);
      if (Math.random() < 0.5) ctx.effects.sparks(_a.copy(g.cp.position).setY(2), 4, 0xffe080);
      any = true;
    }
    T.active = any;
    if (any) { T.fireSeq++; if (Math.random() < 0.3) ctx.audio?.play('repair_zap', { position: T.position, volume: 0.5 }); }
  },
};

const amp = {
  init(T) { T.param = T.P.radius; T.active = true; },
  onTier(T) { T.param = T.P.radius; },
  update(T) { T.param = T.P.radius; },
  buff(T, towers) {
    const P = T.P;
    let n = 0;
    for (const o of towers) {
      if (o === T || !o.alive || o.tdef.behavior === 'amp' || o.position.distanceTo(T.position) > P.radius) continue;
      if (o.ampT > 0) { o.buffDmg = Math.max(o.buffDmg, P.dmgBuff); o.buffRate = Math.max(o.buffRate, P.rateBuff); }
      else { o.buffDmg = P.dmgBuff; o.buffRate = P.rateBuff; }
      o.ampT = Math.max(o.ampT, 0.6); n++;
    }
    T.active = n > 0;
  },
};

const radar = {
  init(T) { T.state.tick = 0; T.param = T.P.radius; T.active = true; },
  onTier(T) { T.param = T.P.radius; },
  update(T, dt) {
    const P = T.P, st = T.state, ctx = T.ctx;
    T.param = P.radius;
    T.spin = 1;
    st.tick -= dt;
    if (st.tick > 0) return;
    st.tick = 0.25;
    for (const e of ctx.enemies.queryInto(T.position, P.radius, SCR)) {
      if (!e.alive) continue;
      if (e.def.cloak) { const was = e.cloak > 0.7; e.revealT = Math.max(e.revealT || 0, 0.5); if (was && !st.pinged) { st.pinged = 1; ctx.audio?.play('radar_ping', { position: T.position }); } }
      if (P.vuln) ctx.enemies.applyStatus(e, 'vuln', P.vuln, 0.45);
    }
    st.pinged = 0;
  },
  buff(T, towers) {
    const P = T.P;
    for (const o of towers) {
      if (o === T || !o.alive || o.position.distanceTo(T.position) > P.buffRadius) continue;
      o.buffRange = o.radarT > 0 ? Math.max(o.buffRange, P.rangeBuff) : P.rangeBuff;
      o.radarT = 0.6;
    }
  },
};

const decoy = {
  target(T) {
    return { kind: 'decoy', position: T.position, radius: 0.9, height: 2, get priority() { return T.P.priority; }, get alive() { return T.alive; }, takeDamage: (a, i) => T.takeDamage(a, i) };
  },
  init(T) { Object.assign(T.state, { idle: 99, fx: 0 }); T.param = T.P.taunt; T.active = true; },
  onTier(T) { T.param = T.P.taunt; },
  onDamaged(T) { T.state.idle = 0; },
  update(T, dt) {
    const P = T.P, st = T.state, ctx = T.ctx;
    T.param = P.taunt;
    st.idle += dt;
    if (st.idle > 2) T.hp = Math.min(T.maxHp, T.hp + P.regen * dt);
    // taunt: robots in range that are not busy with a gate lock on to the beacon
    st.fx -= dt;
    if (st.fx > 0) return;
    st.fx = 0.5;
    let n = 0;
    for (const e of ctx.enemies.queryInto(T.position, P.taunt, SCR)) {
      if (!e.alive || e.isBoss || e.def.targets === 'player' || e.def.targets === 'none') continue;
      if (e.target && (e.target.kind === 'gate' || e.target.kind === 'barricade')) continue;
      n++;
    }
    T.active = true; T.firing = n > 0;
    if (n && Math.random() < 0.35) ctx.audio?.play('decoy_taunt', { position: T.position, volume: 0.6 });
  },
  onDeath(T) {
    if (T.P.blast > 0) T.ctx.projectiles.explode(_a.copy(T.position).setY(1), 7, T.P.blast * T.dmgMult, { type: 'explosive', source: 'turret', color: 0x6fd0ff });
  },
};

const extractor = {
  init(T) { T.state.acc = 0; },
  update(T, dt) {
    const P = T.P, st = T.state, ctx = T.ctx;
    T.active = ctx.waves?.state === 'combat';
    T.spin = T.active ? 1 : 0;
    if (!T.active) return;
    st.acc += dt;
    T.charge = Math.min(1, st.acc / P.interval);
    if (st.acc < P.interval) return;
    st.acc -= P.interval;
    grantTowerCredits(ctx, T.owner, P.income, 'extractor');
    T.fireSeq++;
    ctx.effects.sparks(_a.copy(T.position).setY(T.position.y + 1.4), 6, 0xffc93a);
    ctx.audio?.play('coin_tick', { position: T.position, volume: 0.6 });
  },
};

// ------------------------------------------------------------------ units: mines, drones, gunship, lane vehicle
const minelayer = {
  init(T) {
    const pr = T.ctx.world.lane.project(T.position);
    Object.assign(T.state, { cd: 1, mines: [], pd: pr.dist, check: 0 });
  },
  update(T, dt) {
    const P = T.P, st = T.state, ctx = T.ctx, mines = st.mines;
    st.cd -= dt * T.rateMult;
    const live = mines.length;
    T.charge = live / P.maxMines;
    if (st.cd <= 0 && live < P.maxMines && ctx.waves?.state !== 'victory') {
      st.cd = P.interval;
      this.throwMine(T);
    }
    st.check -= dt;
    const check = st.check <= 0;
    if (check) st.check = 0.1;
    for (let i = mines.length - 1; i >= 0; i--) {
      const m = mines[i];
      m.t += dt;
      if (!m.landed) {
        m.vel.y -= 16 * dt; m.pos.addScaledVector(m.vel, dt);
        if (m.pos.y <= 0.05) { m.pos.y = 0.05; m.landed = true; ctx.audio?.play('mine_arm', { position: m.pos, volume: 0.5 }); }
      }
      m.rig.root.position.copy(m.pos);
      const ms = m.rs || (m.rs = { armed: false, time: 0 }); ms.armed = m.landed && m.t > 1.2; ms.time = m.t;
      m.rig.update?.(dt, ms);
      if (check && m.landed && m.t > 1.2) {
        let trip = false;
        for (const e of ctx.enemies.queryInto(m.pos, 1.7, SCR2)) if (e.alive && !e.flying) { trip = true; break; }
        if (trip) {
          ctx.projectiles.explode(_a.copy(m.pos).setY(0.4), P.mineSplash, P.mineDamage * T.dmgMult, { type: 'explosive', source: 'turret', color: T.tier >= 5 ? 0x7fd0ff : undefined });
          this.removeMine(T, i);
        }
      }
    }
  },
  throwMine(T) {
    const ctx = T.ctx, P = T.P, st = T.state, lane = ctx.world.lane;
    // a spot on the lane in front of the rig (robots come from lower path distances)
    let pd = st.pd - 2 - Math.random() * P.range * 0.8;
    pd = Math.max(1, Math.min(lane.length - 2, pd));
    const w = lane.widthAt(pd);
    const to = lane.pointAt(pd, (Math.random() - 0.5) * w * 0.7, new THREE.Vector3());
    if (to.distanceTo(T.position) > P.range * 1.2) to.lerp(T.position, 0.4);
    T.muzzle(0, _m);
    T.aimAt(to, 1); T.fired();
    const flight = 0.9;
    const vel = new THREE.Vector3((to.x - _m.x) / flight, (0.05 - _m.y + 0.5 * 16 * flight * flight) / flight, (to.z - _m.z) / flight);
    const rig = PROP_FACTORIES.mine({});
    T.mgr.group.add(rig.root);
    st.mines.push({ rig, pos: _m.clone(), vel, landed: false, t: 0, nid: T.mgr.strat.nextNid() });
    ctx.audio?.play('mine_launch', { position: _m, volume: 0.6 });
  },
  removeMine(T, i) { const m = T.state.mines[i]; T.mgr.group.remove(m.rig.root); m.rig.dispose?.(); T.state.mines.splice(i, 1); },
  netUnits(T, out) { for (const m of T.state.mines) out.push(rowFor(m.nid, 'mine', m.pos.x, m.pos.y, m.pos.z, 0, 0, 0, 1, m.t, 0, 0, 0, T.tier)); },
  dispose(T) { while (T.state.mines.length) this.removeMine(T, 0); },
  onDeath(T) { this.dispose(T); },
};

const hive = {
  init(T) { Object.assign(T.state, { drones: [], build: 0 }); },
  onTier(T) { for (const d of T.state.drones) d.rig.setTier?.(T.tier); },
  update(T, dt) {
    const P = T.P, st = T.state, ctx = T.ctx, D = st.drones;
    // launch missing drones one at a time
    st.build -= dt;
    if (D.length < P.drones && st.build <= 0) {
      st.build = 2.5;
      const f = PROP_FACTORIES.tower_drone;
      const rig = f ? f({}) : PROP_FACTORIES.repair_drone({});
      rig.setTier?.(T.tier, false);
      T.mgr.group.add(rig.root);
      const d = { rig, pos: T.position.clone().setY(T.position.y + 1.5), vel: new THREE.Vector3(), tgt: null, pick: Math.random() * 0.3, cd: 0.5, t: Math.random() * 6, yaw: 0, firing: false, fireSeq: 0, nid: T.mgr.strat.nextNid(), slot: D.length };
      D.push(d);
      T.fired();
    }
    T.active = false;
    const range = P.range * T.rangeMult;
    for (const d of D) {
      d.t += dt; d.pick -= dt; d.cd -= dt;
      if (d.pick <= 0 || (d.tgt && !inRange(T, d.tgt, range))) { d.pick = 0.4; d.tgt = acquire(T, range, d.slot % 2 ? 'air' : 'first'); }
      const e = d.tgt;
      // goal: hover near the target, or orbit the hive
      if (e) {
        const a = d.t * 0.8 + d.slot * 2.1;
        _a.copy(e.position); _a.x += Math.cos(a) * 5; _a.z += Math.sin(a) * 5; _a.y = e.position.y + e.height + 3;
        T.active = true;
      } else {
        const a = d.t * 0.6 + d.slot * (Math.PI * 2 / Math.max(1, D.length));
        _a.set(T.position.x + Math.cos(a) * 3.5, T.position.y + 4 + Math.sin(d.t * 1.3 + d.slot) * 0.4, T.position.z + Math.sin(a) * 3.5);
      }
      _b.subVectors(_a, d.pos);
      const dist = _b.length();
      _b.multiplyScalar(Math.min(12, dist * 2) / Math.max(dist, 1e-3));
      d.vel.lerp(_b, Math.min(1, dt * 3));
      d.pos.addScaledVector(d.vel, dt);
      // face the target when shooting, else the direction of travel
      const fx = e ? e.position.x - d.pos.x : d.vel.x, fz = e ? e.position.z - d.pos.z : d.vel.z;
      if (fx * fx + fz * fz > 0.01) { let dy = Math.atan2(fx, fz) - d.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); d.yaw += dy * Math.min(1, dt * 6); }
      d.rig.root.position.copy(d.pos);
      d.rig.root.rotation.y = d.yaw;
      d.firing = false;
      if (e && e.alive && d.cd <= 0 && d.pos.distanceTo(e.position) < 14) {
        d.cd = 1 / (P.fireRate * T.rateMult); d.firing = true; d.fireSeq++;
        d.rig.fire?.();
        aimPoint(e, _c);
        ctx.enemies.damage(e, P.damage * T.dmgMult, { type: 'energy', source: 'turret', point: _c.clone() });
        if (d.fireSeq % 2 === 0) { ctx.effects.tracer(d.pos, _c, { color: T.tier >= 5 ? 0xffd27a : 0x7fe0ff }); ctx.audio?.play('drone_zap', { position: d.pos, volume: 0.4 }); }
      }
      const ds = d.rs || (d.rs = { time: 0, firing: false, welding: false, deployT: 1, hp01: 1 }); ds.time = d.t; ds.firing = ds.welding = d.firing;
      d.rig.update?.(dt, ds);
    }
  },
  netUnits(T, out) { for (const d of T.state.drones) out.push(rowFor(d.nid, 'unit_drone', d.pos.x, d.pos.y, d.pos.z, d.yaw, 0, 0, 1, d.t, d.firing, d.fireSeq, 0, T.tier)); },
  dispose(T) { for (const d of T.state.drones) { T.mgr.group.remove(d.rig.root); d.rig.dispose?.(); } T.state.drones.length = 0; },
  onDeath(T) {
    for (const d of T.state.drones) T.ctx.effects.explosion(d.pos, 1.2, { shake: false });
    this.dispose(T);
  },
};

const wall = {
  makeRig(T, f, pos) {
    const ctx = T.ctx, lane = ctx.world.lane;
    const pr = lane.project(pos);
    const s = lane.sample(pr.dist, LS);
    const width = Math.min(T.P.width, s.width);
    const lat = Math.max(-(s.width - width) / 2, Math.min((s.width - width) / 2, pr.lateral));
    const rig = f({ width });
    lane.pointAt(pr.dist, lat, rig.root.position);
    rig.root.rotation.y = Math.atan2(-s.dir.x, -s.dir.z); // +Z faces the incoming robots
    Object.assign(T.state, { pd: pr.dist, lat, width, idle: 99 });
    T.param = width; T.halfWidth = width / 2;
    return rig;
  },
  placed: true,
  target(T) {
    const st = T.state;
    return { kind: 'barricade', position: T.position.clone(), radius: 0.6, height: 2.6, priority: 0, blocksPath: true, pathDist: st.pd, halfWidth: st.width / 2, lateral: st.lat, flyingIgnores: true,
      get alive() { return T.alive; }, takeDamage: (a, i) => T.takeDamage(a, i) };
  },
  init(T) {},
  onDamaged(T, a, info) {
    T.state.idle = 0;
    const att = info?.attacker;
    if (T.P.thorns > 0 && att && att.alive && att.def && !info.thorns) T.ctx.enemies.damage(att, a * T.P.thorns, { type: 'energy', source: 'turret', splash: true, thorns: true });
  },
  update(T, dt) {
    const st = T.state;
    st.idle += dt;
    if (T.P.regen > 0 && st.idle > 3) T.hp = Math.min(T.maxHp, T.hp + T.P.regen * dt);
    T.active = st.idle < 1;
  },
};

// Gunship: circles over the lane near the uplink, strafing; rearms between sorties.
const CRAFT_H = 24;
const uplink = {
  init(T) {
    const lane = T.ctx.world.lane, pr = lane.project(T.position);
    const c = lane.pointAt(Math.max(0, pr.dist - 12), 0, new THREE.Vector3());
    Object.assign(T.state, { phase: 'ready', cd: 2, craft: null, center: c, ang: 0, t: 0, gunCd: 0, rocketCd: 2, heavyCd: 3, k: 0, scan: 0 });
  },
  onTier(T) { T.state.craft?.rig.setTier?.(T.tier); },
  update(T, dt) {
    const P = T.P, st = T.state, ctx = T.ctx;
    T.active = st.phase !== 'ready';
    if (st.phase === 'ready') {
      st.cd -= dt * T.rateMult;
      T.charge = 1 - Math.max(0, st.cd) / P.cooldown;
      st.scan -= dt;
      if (st.cd > 0 || st.scan > 0) return;
      st.scan = 0.5;
      if (!acquire({ ctx, position: st.center }, P.orbit + P.range, 'first')) return;
      this.launch(T);
      return;
    }
    const c = st.craft;
    st.t += dt;
    const R = P.orbit;
    if (st.phase === 'in' || st.phase === 'out') {
      // fly straight in to the orbit start / away
      c.pos.addScaledVector(c.dir, 45 * dt);
      if (st.phase === 'in' && c.pos.distanceTo(_a.set(st.center.x + Math.cos(st.ang) * R, CRAFT_H, st.center.z + Math.sin(st.ang) * R)) < 4) { st.phase = 'orbit'; st.t = 0; }
      if (st.phase === 'out') { c.pos.y += dt * 6; if (st.t > 4) { this.despawn(T); st.phase = 'ready'; st.cd = P.cooldown; return; } }
      if (st.phase === 'in' && st.t > 8) { st.phase = 'orbit'; st.t = 0; }
      c.yaw = Math.atan2(c.dir.x, c.dir.z); c.roll *= 0.95;
    } else {
      // counter-clockwise orbit: guns on the left (-X) point at the centre
      const w = 30 / R; // ~30 m/s ground speed
      st.ang += w * dt;
      const tx = st.center.x + Math.cos(st.ang) * R, tz = st.center.z + Math.sin(st.ang) * R;
      c.pos.x += (tx - c.pos.x) * Math.min(1, dt * 3); c.pos.z += (tz - c.pos.z) * Math.min(1, dt * 3); c.pos.y += (CRAFT_H - c.pos.y) * Math.min(1, dt);
      c.yaw = Math.atan2(-Math.sin(st.ang), Math.cos(st.ang));
      c.roll += (-0.35 - c.roll) * Math.min(1, dt * 2);
      this.weapons(T, dt);
      if (st.t > P.sortie) {
        st.phase = 'out'; st.t = 0;
        c.dir.set(Math.sin(c.yaw), 0, Math.cos(c.yaw));
      }
    }
    c.rig.root.position.copy(c.pos);
    c.rig.root.rotation.set(0, c.yaw, 0); c.rig.root.rotateZ(c.roll);
    const cs = c.rs || (c.rs = { time: 0, firing: false, deployT: 1, hp01: 1 });
    cs.time = st.t; cs.firing = c.firing;
    c.rig.update?.(dt, cs);
    c.firing = false;
  },
  launch(T) {
    const ctx = T.ctx, st = T.state;
    const f = PROP_FACTORIES.tower_craft || PROP_FACTORIES.gunship;
    const rig = f({});
    rig.setTier?.(T.tier, false);
    T.mgr.group.add(rig.root);
    st.ang = Math.random() * Math.PI * 2;
    const start = new THREE.Vector3(st.center.x + Math.cos(st.ang) * T.P.orbit, CRAFT_H, st.center.z + Math.sin(st.ang) * T.P.orbit);
    const dir = new THREE.Vector3(-Math.sin(st.ang), 0, Math.cos(st.ang)).normalize();
    const pos = start.clone().addScaledVector(dir, -110); pos.y = CRAFT_H + 6;
    dir.subVectors(start, pos).normalize();
    st.craft = { rig, pos, dir, yaw: Math.atan2(dir.x, dir.z), roll: 0, firing: false, fireSeq: 0, nid: T.mgr.strat.nextNid() };
    st.phase = 'in'; st.t = 0;
    T.fired();
    ctx.audio?.play('jet_flyby', { position: T.position });
    if (!st.announced) { st.announced = true; ctx.events.emit('notify', { text: 'Vulture gunship inbound', kind: 'info', duration: 2 }); }
  },
  weapons(T, dt) {
    const P = T.P, st = T.state, ctx = T.ctx, c = st.craft;
    const reach = P.orbit + P.range;
    st.gunCd -= dt * T.rateMult; st.rocketCd -= dt; st.heavyCd -= dt;
    if (st.gunCd <= 0) {
      st.gunCd = 1 / P.fireRate;
      const e = acquire({ ctx, position: st.center }, reach, (st.k++ % 3) ? 'first' : 'strong');
      if (e) {
        c.firing = true; c.fireSeq++; c.rig.fire?.();
        const mi = c.fireSeq % Math.max(1, Math.min(T.tier >= 2 ? 2 : 1, c.rig.muzzles?.length || 1));
        (c.rig.muzzles?.[mi] || c.rig.root).getWorldPosition(_m);
        aimPoint(e, _b); _b.x += (Math.random() - 0.5) * 1.5; _b.z += (Math.random() - 0.5) * 1.5;
        ctx.effects.tracer(_m, _b, { color: 0xffd27a, width: 2 });
        ctx.projectiles.explode(_b, P.splash, P.damage * T.dmgMult, { type: 'explosive', source: 'turret' });
        if (c.fireSeq % 2 === 0) ctx.audio?.play('gunship_cannon', { position: _m, volume: 0.9 });
      }
    }
    if (P.rockets > 0 && st.rocketCd <= 0) {
      const e = acquire({ ctx, position: st.center }, reach, 'first', { ground: true });
      st.rocketCd = 3.2;
      if (e) for (let k = 0; k < P.rockets; k++) {
        (c.rig.muzzles?.[2 + (k % 2)] || c.rig.root).getWorldPosition(_m);
        lead(ctx, e, 0.8, _b); _b.x += (Math.random() - 0.5) * 5; _b.z += (Math.random() - 0.5) * 5;
        const vel = new THREE.Vector3().subVectors(_b, _m).normalize().multiplyScalar(55);
        ctx.projectiles.spawn({ team: 'player', position: _m.clone(), velocity: vel, damage: 0, splashRadius: 4, splashDamage: P.rocketDamage * T.dmgMult, type: 'explosive', visual: 'rocket', color: 0xffa040, source: 'turret', life: 3, radius: 0.3 });
      }
    }
    if (P.heavyDamage > 0 && st.heavyCd <= 0) {
      st.heavyCd = 4;
      const e = acquire({ ctx, position: st.center }, reach, 'strong', { ground: true });
      if (e) {
        (c.rig.muzzles?.[4] || c.rig.muzzles?.[0] || c.rig.root).getWorldPosition(_m);
        aimPoint(e, _b);
        ctx.effects.tracer(_m, _b, { color: 0xffe0a0, width: 4 });
        ctx.projectiles.explode(_b, 5, P.heavyDamage * T.dmgMult, { type: 'explosive', source: 'turret', armorScale: 0.3 });
        ctx.audio?.play('turret_fire_howitzer', { position: _m });
      }
    }
  },
  despawn(T) { const c = T.state.craft; if (!c) return; T.mgr.group.remove(c.rig.root); c.rig.dispose?.(); T.state.craft = null; },
  onDeath(T) { const c = T.state.craft; if (c) T.ctx.effects.explosion(c.pos, 3, { shake: false }); this.despawn(T); },
  netUnits(T, out) {
    const c = T.state.craft; if (!c) return;
    out.push(rowFor(c.nid, 'unit_craft', c.pos.x, c.pos.y, c.pos.z, c.yaw, 0, c.roll, 1, T.state.t, c.firing, c.fireSeq, 0, T.tier));
  },
  dispose(T) { this.despawn(T); },
};

// Lane vehicle: drives from the depot's lane point toward the robot spawn, ramming and shooting, then returns.
const depot = {
  init(T) {
    const lane = T.ctx.world.lane, pr = lane.project(T.position);
    Object.assign(T.state, { phase: 'dock', cd: 3, v: null, pd0: Math.max(5, Math.min(lane.length - 5, pr.dist)), lost: false });
  },
  onTier(T) { const v = T.state.v; if (v) { v.rig.setTier?.(T.tier); const k = v.hp / v.maxHp; v.maxHp = T.P.vehicleHp; v.hp = v.maxHp * k; } },
  update(T, dt) {
    const P = T.P, st = T.state, ctx = T.ctx;
    T.active = st.phase !== 'dock';
    if (st.phase === 'dock') {
      st.cd -= dt * T.rateMult;
      T.charge = 1 - Math.max(0, st.cd) / (P.cooldown * (st.lost ? 2 : 1));
      if (st.cd > 0) return;
      // roll out when robots are on the lane within the patrol stretch
      if (!acquire({ ctx, position: ctx.world.lane.pointAt(Math.max(0, st.pd0 - P.patrol * 0.5), 0, _c) }, P.patrol * 0.6, 'first', { ground: true })) { st.cd = 0.5; return; }
      this.spawn(T);
      return;
    }
    const v = st.v, lane = ctx.world.lane;
    v.t += dt; v.cd -= dt; v.railCd -= dt; v.rocketCd -= dt;
    if (v.hp <= 0) { this.wreck(T); return; }
    // drive
    let speed = P.speed;
    if (v.dir < 0) {
      // outbound: stop when a big robot blocks the road ahead
      v.blocked = null;
      for (const e of ctx.enemies.queryInto(v.pos, 4.5, SCR2)) {
        if (!e.alive || e.flying) continue;
        if (e.pathDist < v.pd && e.pathDist > v.pd - 3.5 && Math.abs(e.lateral - v.lat) < e.radius + 1.4) {
          if (e.radius >= 0.9 || e.isBoss) { v.blocked = e; break; }
          if (!(e._ramT > v.t) || e._ramBy !== v) { // ram once per robot per second
            e._ramT = v.t + 1; e._ramBy = v;
            ctx.enemies.damage(e, P.ramDamage * T.dmgMult, { type: 'ballistic', armorPierce: 0.5, source: 'turret', splash: true });
            stunOne(e, 0.6);
            e.lateral += (e.lateral >= v.lat ? 1 : -1) * 1.2;
            ctx.effects.sparks(aimPoint(e, _a), 8, 0xffc060);
            ctx.audio?.play('vehicle_ram', { position: v.pos, volume: 0.8 });
          }
        }
      }
      if (v.blocked) { speed = 0; v.blockT += dt; if (v.blockT > 6) v.dir = 1; } else v.blockT = 0;
      if (v.pd <= Math.max(2, st.pd0 - P.patrol)) v.dir = 1;
    }
    v.pd += v.dir * speed * dt;
    v.speed = speed;
    if (v.dir > 0 && v.pd >= st.pd0) { this.dock(T); return; }
    lane.sample(v.pd, LS);
    v.lat += (0 - v.lat) * Math.min(1, dt * 0.5);
    v.pos.copy(LS.pos).addScaledVector(LS.right, v.lat);
    const yaw = Math.atan2(LS.dir.x * v.dir, LS.dir.z * v.dir);
    let dy = yaw - v.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy)); v.yaw += dy * Math.min(1, dt * 4);
    // turret
    v.pick -= dt;
    if (v.pick <= 0 || (v.tgt && (!valid(v.tgt) || v.tgt.position.distanceTo(v.pos) > P.range))) { v.pick = 0.3; v.tgt = acquire({ ctx, position: v.pos }, P.range, 'nearest'); }
    v.firing = false;
    const e = v.blocked || v.tgt;
    if (e && e.alive) {
      aimPoint(e, _b);
      const wy = Math.atan2(_b.x - v.pos.x, _b.z - v.pos.z);
      v.aimYaw = Math.atan2(Math.sin(wy - v.yaw), Math.cos(wy - v.yaw));
      if (v.cd <= 0) {
        v.cd = 1 / (P.fireRate * T.rateMult); v.firing = true; v.fireSeq++; v.rig.fire?.();
        (v.rig.muzzles?.[v.fireSeq % Math.max(1, Math.min(T.tier >= 2 ? 2 : 1, v.rig.muzzles?.length || 1))] || v.rig.root).getWorldPosition(_m);
        ctx.enemies.damage(e, P.damage * T.dmgMult, { type: 'ballistic', armorPierce: 0.2, source: 'turret', point: _b.clone() });
        if (v.fireSeq % 2 === 0) { ctx.effects.tracer(_m, _b, { color: 0xffe080 }); ctx.audio?.play('turret_fire_mg', { position: _m, volume: 0.45 }); }
      }
      if (P.railDamage > 0 && v.railCd <= 0) {
        v.railCd = 3;
        (v.rig.muzzles?.[0] || v.rig.root).getWorldPosition(_m);
        const t = acquire({ ctx, position: v.pos }, P.range + 10, 'strong') || e;
        aimPoint(t, _b);
        ctx.enemies.damage(t, P.railDamage * T.dmgMult, { type: 'energy', source: 'turret', point: _b.clone() });
        ctx.effects.beam(_m, _b, { color: 0x7fe0ff, duration: 0.25, width: 2 });
        ctx.audio?.play('railgun', { position: _m, volume: 0.7 });
      }
      if (P.rockets > 0 && v.rocketCd <= 0) {
        v.rocketCd = 4;
        for (let k = 0; k < P.rockets; k++) {
          (v.rig.muzzles?.[2 + (k % 2)] || v.rig.root).getWorldPosition(_m);
          lead(ctx, e, 0.5, _b); _b.x += (Math.random() - 0.5) * 3; _b.z += (Math.random() - 0.5) * 3; _b.y = 0.5;
          const vel = new THREE.Vector3().subVectors(_b, _m).normalize().multiplyScalar(45);
          ctx.projectiles.spawn({ team: 'player', position: _m.clone(), velocity: vel, damage: 0, splashRadius: 3.5, splashDamage: 160 * T.dmgMult, type: 'explosive', visual: 'rocket', color: 0xffa040, source: 'turret', life: 2, radius: 0.3 });
        }
      }
    }
    v.rig.root.position.copy(v.pos);
    v.rig.root.rotation.y = v.yaw;
    const vs = v.rs || (v.rs = { aimYaw: 0, speed: 0, firing: false, hp01: 1, time: 0, deployT: 1 });
    vs.aimYaw = v.aimYaw; vs.speed = v.speed; vs.firing = v.firing; vs.hp01 = v.hp / v.maxHp; vs.time = v.t;
    v.rig.update?.(dt, vs);
    v.engT -= dt;
    if (v.engT <= 0) { v.engT = 0.9; ctx.audio?.play('vehicle_engine', { position: v.pos, volume: 0.5, pitch: 0.8 + v.speed / 20 }); }
  },
  spawn(T) {
    const ctx = T.ctx, st = T.state, P = T.P;
    const f = PROP_FACTORIES.tower_rover || PROP_FACTORIES.turret_mg;
    const rig = f({});
    rig.setTier?.(T.tier, false);
    T.mgr.group.add(rig.root);
    const v = { rig, pos: new THREE.Vector3(), pd: st.pd0, lat: 0, dir: -1, yaw: 0, aimYaw: 0, speed: 0, t: 0, cd: 0, railCd: 1, rocketCd: 2, pick: 0, tgt: null, blocked: null, blockT: 0,
      hp: P.vehicleHp, maxHp: P.vehicleHp, firing: false, fireSeq: 0, engT: 0, nid: T.mgr.strat.nextNid() };
    ctx.world.lane.sample(v.pd, LS);
    v.pos.copy(LS.pos); v.yaw = Math.atan2(-LS.dir.x, -LS.dir.z);
    v.target = ctx.targets.add({ kind: 'turret', position: v.pos, radius: 1.4, height: 1.8, priority: 1.5, get alive() { return v.hp > 0 && st.v === v; }, takeDamage: (a) => { v.hp -= a; } });
    st.v = v; st.phase = 'out'; st.lost = false;
    T.fired();
    ctx.audio?.play('vehicle_engine', { position: v.pos, volume: 0.8 });
  },
  dock(T) {
    const st = T.state, v = st.v;
    this.despawn(T);
    st.phase = 'dock'; st.cd = T.P.cooldown;
    void v;
  },
  wreck(T) {
    const st = T.state, ctx = T.ctx, v = st.v;
    ctx.effects.explosion(_a.copy(v.pos).setY(1), 3, { shake: false });
    ctx.events.emit('notify', { text: 'Rhino vehicle destroyed — rebuilding', kind: 'warn', duration: 2 });
    this.despawn(T);
    st.phase = 'dock'; st.cd = T.P.cooldown * 2; st.lost = true;
  },
  despawn(T) {
    const st = T.state, v = st.v; if (!v) return;
    T.ctx.targets.remove(v.target);
    T.mgr.group.remove(v.rig.root); v.rig.dispose?.();
    st.v = null;
  },
  onDeath(T) { const v = T.state.v; if (v) T.ctx.effects.explosion(_a.copy(v.pos).setY(v.pos.y + 1), 2.5, { shake: false }); this.despawn(T); },
  netUnits(T, out) {
    const v = T.state.v; if (!v) return;
    out.push(rowFor(v.nid, 'unit_rover', v.pos.x, v.pos.y, v.pos.z, v.yaw, v.aimYaw, 0, Math.max(0, v.hp / v.maxHp), v.t, v.firing, v.fireSeq, v.speed, T.tier));
  },
  dispose(T) { this.despawn(T); },
};

const orbital = {
  init(T) { Object.assign(T.state, { strikeT: -1, tgt: null, at: new THREE.Vector3(), scan: 0 }); T.charge = 0.3; },
  update(T, dt) {
    const P = T.P, st = T.state, ctx = T.ctx;
    T.aimPitch = 1.1;
    if (st.strikeT >= 0) {
      st.strikeT -= dt;
      if (st.tgt?.alive) st.at.copy(st.tgt.position);
      T.firing = true;
      if (st.strikeT < 0) {
        ctx.effects.beam(_a.copy(st.at).setY(180), _b.copy(st.at).setY(0.3), { color: 0xffa060, duration: 0.35, width: 7 });
        ctx.projectiles.explode(_b.copy(st.at).setY(0.5), P.radius, P.damage * T.dmgMult, { type: 'explosive', source: 'turret' });
        ctx.audio?.play('explosion_big', { position: st.at });
        T.charge = 0; st.tgt = null;
      } else if (Math.random() < dt * 12) {
        T.muzzle(0, _m);
        ctx.effects.beam(_m, _b.copy(st.at).setY(0.2), { color: 0xff3020, duration: 0.08, width: 0.4 });
      }
      return;
    }
    T.charge = Math.min(1, T.charge + (dt / P.interval) * T.rateMult);
    if (T.charge < 1) return;
    st.scan -= dt;
    if (st.scan > 0) return;
    st.scan = 0.3;
    const e = acquire(T, P.range * T.rangeMult, 'strong', { ground: true });
    if (!e) return;
    st.tgt = e; st.at.copy(e.position); st.strikeT = 1.0;
    T.aimAt(e.position, 2); T.fired();
    ctx.audio?.play('orbital_incoming', { position: e.position, volume: 0.8 });
  },
};

export const BEHAVIORS = { gun, lob, chain, beam, cryo, flame, missile, field, emp, gravity, fence, grinder, aegis, repair, amp, radar, decoy, extractor, minelayer, hive, wall, uplink, depot, orbital };
