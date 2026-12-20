// Data-driven robot abilities (see the field list at the top of data/enemiesExpansion.js), mixed into
// EnemyManager.prototype. Host only, except the helpers marked "shared" (also used for co-op puppets).
// Movement modes (e.mode): 'leap' | 'chargeup' | 'charge' | 'burrow' | 'burrowed' | 'emerge' | 'deploy' | 'deployed'.
// Channelled attacks (e.channelT > 0): 'flame' | 'sweep' | 'hack' | 'pull'.
import * as THREE from 'three';
import { rand, clamp } from '../core/utils.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _gp = new THREE.Vector3();
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3(), _mx = new THREE.Matrix4();
let ZONE_ID = 1;

/** Modes as replicated to co-op clients (index in the snapshot row). 'climb' is derived from the wall-up vector. */
export const NET_MODES = ['', 'leap', 'burrow', 'burrowed', 'emerge', 'charge', 'deploy', 'deployed', 'climb'];
const smooth = (t) => { t = clamp(t, 0, 1); return t * t * (3 - 2 * t); };
const isWall = (t) => t.kind === 'gate' || t.kind === 'barricade';

export const AbilityMethods = {
  /** Damage multiplier for this robot's attacks (round scaling x overclock aura; decoys deal nothing). */
  _dm(e) { return e.holo ? 0 : e.dmgScale * (1 + (e.buffDmg || 0)); },

  /** Direct hit on a friendly target with def.targetMult applied. */
  _dealTo(e, t, amount, type, point) {
    if (!t || !t.alive || e.holo || !(amount > 0)) return;
    const mult = e.def.targetMult?.[t.kind] ?? 1;
    t.takeDamage(amount * mult, { type, source: 'enemy', attacker: e, point: point || e.position });
  },

  // ------------------------------------------------------------------ zones (fire / acid / smoke)
  _addZone(kind, pos, radius, life, dps = 0) {
    if (this.zones.length >= 48) this.zones.shift();
    const z = { id: ZONE_ID++, kind, pos: pos.clone(), radius, life, t: 0, dps, tick: Math.random() * 0.25 };
    this.zones.push(z);
    return z;
  },
  _updateZones(dt) {
    const ctx = this.ctx;
    for (let i = this.zones.length - 1; i >= 0; i--) {
      const z = this.zones[i];
      z.t += dt;
      if (z.t >= z.life) { this.zones.splice(i, 1); continue; }
      if (!z.dps || this.puppet) continue;
      z.tick -= dt;
      if (z.tick > 0) continue;
      z.tick = 0.25;
      for (const t of ctx.targets.list) {
        if (!t.alive) continue;
        const dx = t.position.x - z.pos.x, dz = t.position.z - z.pos.z;
        const r = z.radius + (isWall(t) ? (t.radius || 0) : (t.radius || 0) * 0.5);
        if (dx * dx + dz * dz > r * r || t.position.y - z.pos.y > 2.5) continue;
        t.takeDamage(z.dps * 0.25, { type: z.kind === 'fire' ? 'fire' : 'energy', source: 'enemy', point: z.pos });
      }
    }
  },
  /** Is pos inside a smoke cloud? (robots in smoke can't be targeted by sentries) */
  _inSmoke(pos) {
    for (const z of this.zones) if (z.kind === 'smoke') { const dx = pos.x - z.pos.x, dz = pos.z - z.pos.z; if (dx * dx + dz * dz < z.radius * z.radius) return true; }
    return false;
  },

  // ------------------------------------------------------------------ per-frame group passes
  /** Aura buffs, dome protection, jammers. Runs once per frame before the robots update. */
  _groupPass(dt) {
    const L = this.list;
    this.jammers.length = 0; this.domes.length = 0;
    let auras = 0;
    for (const e of L) {
      e.buffSpd = 0; e.buffDmg = 0; e.buffArmor = 0; e.buffColor = 0; e.buffHeal = 0; e.protector = null;
      if (e.holo) continue;
      if (e.def.jam) this.jammers.push(e);
      if (e.def.bubble && e.bubbleHp > 0 && e.mode !== 'burrowed') this.domes.push(e);
      if (e.def.aura) auras++;
    }
    if (auras) {
      for (const s of L) {
        const au = s.def.aura;
        if (!au || s.holo || s.mode === 'burrowed') continue;
        const r2 = au.radius * au.radius;
        for (const o of L) {
          if (o === s || o.holo || o.def.aura) continue;
          if (o.position.distanceToSquared(s.position) > r2) continue;
          if (au.speed) o.buffSpd = Math.max(o.buffSpd, au.speed);
          if (au.damage) o.buffDmg = Math.max(o.buffDmg, au.damage);
          if (au.armor) o.buffArmor = Math.max(o.buffArmor, au.armor);
          if (au.heal) o.buffHeal = Math.max(o.buffHeal, au.heal);
          o.buffColor = au.color || 0xffa020;
        }
      }
    }
    if (auras && !this.puppet) for (const o of L) if (o.buffHeal > 0 && o.hp < o.maxHp) o.hp = Math.min(o.maxHp, o.hp + o.buffHeal * (o.maxHp / o.def.hp) * dt);
    for (const g of this.domes) {
      const R = g.def.bubble.radius, r2 = R * R;
      for (const o of L) {
        if (o.holo || o.protector) continue;
        const dx = o.position.x - g.position.x, dz = o.position.z - g.position.z;
        if (dx * dx + dz * dz <= r2) o.protector = g;
      }
    }
  },

  /** Call-in beacons inside a jammer's field stall (Stratagems hook). */
  jammedAt(pos) {
    for (const j of this.jammers) {
      if (!j.alive) continue;
      const R = j.def.jam.radius, dx = pos.x - j.position.x, dz = pos.z - j.position.z;
      if (dx * dx + dz * dz < R * R) return j;
    }
    return null;
  },

  /** Is the shooter of this hit standing inside dome g? (shots from inside the dome bypass it) */
  _shooterInside(g, info) {
    const R = g.def.bubble.radius;
    let p = null;
    if (info.source === 'player' || info.source === 'player_safe') p = this.ctx.player.position;
    else if (info.source === 'remote' && info.pid) p = this.ctx.net?.remotes?.get?.(info.pid)?.position || null;
    if (!p) return false;
    const dx = p.x - g.position.x, dz = p.z - g.position.z;
    return dx * dx + dz * dz < R * R * 0.95;
  },

  /** Dome absorbs a hit (returns true). */
  _domeAbsorb(g, amount, info) {
    const ctx = this.ctx, b = g.def.bubble;
    const k = (info.type === 'explosive' ? 1.5 : 1) * (info.splash ? 0.5 : 1);
    g.bubbleHp -= amount * k; g.bubbleRegenT = b.regenDelay; g.domeHit = 1;
    if (info.point) ctx.effects.sparks(info.point, 3, 0x60d0ff);
    ctx.audio?.play('dome_hit', { position: info.point || g.position, volume: 0.5 });
    if (g.bubbleHp <= 0) {
      g.bubbleHp = 0;
      ctx.audio?.play('dome_break', { position: g.position });
      ctx.effects.beam(_a.copy(g.position).setY(b.radius * 0.8), _b.copy(g.position).setY(0.2), { color: 0x60d0ff, duration: 0.3, width: 3, jagged: true });
      ctx.events.emit('notify', { text: `${g.def.name} dome down!`, kind: 'good', duration: 1.2 });
    }
    if (info.source === 'player' || info.source === 'player_safe') ctx.events.emit('hit:marker', { headshot: false, kill: false, crit: false, armor: true });
    return true;
  },

  // ------------------------------------------------------------------ modes
  /** Runs the active movement mode. Returns true when it fully handled this frame (skip normal AI). */
  _modeStep(e, dt, lane) {
    const ctx = this.ctx, a = e.anim, md = e.md;
    switch (e.mode) {
      case 'leap': {
        md.t += dt;
        const k = clamp(md.t / md.dur, 0, 1);
        e.pathDist = md.fromD + (md.toD - md.fromD) * k;
        e.lateral = md.fromL + (md.toL - md.fromL) * k;
        const px = e.position.x, pz = e.position.z;
        lane.pointAt(e.pathDist, e.lateral, e.position);
        e.position.y = 4 * md.h * k * (1 - k);
        const vx = e.position.x - px, vz = e.position.z - pz;
        if (vx * vx + vz * vz > 1e-6) e.yaw = Math.atan2(vx, vz);
        a.state = 'walk'; a.moving = true; a.speed = Math.hypot(vx, vz) / Math.max(dt, 1e-4); a.modeT = k;
        if (k >= 1) this._leapLand(e);
        return true;
      }
      case 'chargeup': {
        md.t += dt;
        a.state = 'windup'; a.attackT = clamp(md.t / md.dur, 0, 1); a.moving = false; a.speed = 0;
        const t = e.target;
        if (t?.alive) { ctx.targets.aimPoint(t, _a); e.yaw = Math.atan2(_a.x - e.position.x, _a.z - e.position.z); }
        if (md.t >= md.dur) { e.mode = 'charge'; md.t = 0; md.fromD = e.pathDist; ctx.audio?.play('robot_charge', { position: e.position }); }
        return true;
      }
      case 'charge': {
        md.t += dt;
        const t = e.target, cfg = e.def.charge;
        if (!t || !t.alive || md.t > 3.5) { this._endCharge(e, false); return true; }
        const speed = e.def.speed * cfg.speed * (1 + e.buffSpd);
        let wantD, wantL = e.lateral, gap;
        if (isWall(t)) { wantD = t.pathDist - e.radius - 0.4; gap = wantD - e.pathDist; }
        else {
          const tp = lane.project(t.position, e.pathDist);
          wantD = tp.dist; wantL = tp.lateral;
          gap = Math.max(0, _a.copy(t.position).setY(0).distanceTo(_b.copy(e.position).setY(0)) - (t.radius || 0) - e.radius);
          const bl = ctx.targets.nextBlocker(e.pathDist, e.lateral, 1.5);
          if (bl) wantD = Math.min(wantD, bl.pathDist - e.radius - 0.4);
        }
        const step = speed * dt;
        const px = e.position.x, pz = e.position.z;
        e.pathDist += clamp(wantD - e.pathDist, -step, step);
        e.lateral += clamp(wantL - e.lateral, -step * 0.5, step * 0.5);
        const w = lane.widthAt(e.pathDist);
        e.lateral = clamp(e.lateral, -(w / 2 - e.radius - 0.3), w / 2 - e.radius - 0.3);
        lane.pointAt(e.pathDist, e.lateral, e.position); e.position.y = 0;
        const vx = e.position.x - px, vz = e.position.z - pz;
        if (vx * vx + vz * vz > 1e-6) e.yaw = Math.atan2(vx, vz);
        a.state = 'walk'; a.moving = true; a.speed = Math.hypot(vx, vz) / Math.max(dt, 1e-4); a.modeT = clamp(md.t / 1.5, 0, 1);
        if (gap < 0.7 || Math.abs(wantD - e.pathDist) < 0.05 && gap < 2) this._endCharge(e, true);
        // dust trail
        if ((md.dust = (md.dust || 0) - dt) <= 0) { md.dust = 0.25; ctx.effects.smoke(_a.copy(e.position).setY(0.3), { scale: 0.5 + e.radius * 0.4, duration: 1 }); }
        return true;
      }
      case 'burrow': {
        md.t += dt;
        a.state = 'idle'; a.moving = false; a.speed = 0; a.modeT = clamp(md.t / md.dur, 0, 1);
        if (md.t > md.dur * 0.6) e.untargetable = true;
        if ((md.dust = (md.dust || 0) - dt) <= 0) { md.dust = 0.3; ctx.effects.smoke(_a.copy(e.position).setY(0.2), { scale: 0.6 + e.radius * 0.5, duration: 1.2 }); }
        if (md.t >= md.dur) this._burrowUnder(e, lane);
        return true;
      }
      case 'burrowed': {
        e.untargetable = true;
        const cfg = e.def.burrow, step = cfg.speed * dt;
        e.pathDist += clamp(md.toD - e.pathDist, -step, step);
        e.lateral += clamp(md.toL - e.lateral, -step * 0.6, step * 0.6);
        lane.pointAt(e.pathDist, e.lateral, e.position); e.position.y = 0;
        a.state = 'walk'; a.moving = false; a.speed = 0; a.modeT = 1;
        if ((md.dust = (md.dust || 0) - dt) <= 0) {
          md.dust = 0.35;
          ctx.effects.smoke(_a.copy(e.position).setY(0.1), { scale: 0.35 + e.radius * 0.35, duration: 1.4 });
          if ((md.snd = (md.snd || 0) - 1) <= 0) { md.snd = 4; ctx.audio?.play('robot_burrow', { position: e.position, volume: 0.6 }); }
        }
        if (Math.abs(md.toD - e.pathDist) < 0.1) this._emerge(e);
        return true;
      }
      case 'emerge': {
        md.t += dt;
        a.state = 'idle'; a.moving = false; a.speed = 0; a.modeT = clamp(md.t / md.dur, 0, 1);
        if (md.t > md.dur * 0.25) e.untargetable = false;
        if (md.t >= md.dur) { e.mode = ''; e.burrowCd = e.def.burrow.cooldown; e.cooldown = Math.min(e.cooldown, 0.3); }
        return true;
      }
      case 'deploy': {
        md.t += dt * md.dir;
        const T = e.def.deploy.time;
        a.state = 'idle'; a.moving = false; a.speed = 0; a.modeT = clamp(md.t / T, 0, 1);
        if (md.dir > 0 && md.t >= T) { e.mode = 'deployed'; md.idle = 0; }
        else if (md.dir < 0 && md.t <= 0) e.mode = '';
        return true;
      }
    }
    return false;
  },

  _leapStart(e, toD, toL, lane) {
    const cfg = e.def.leap, md = e.md, len = lane.length;
    md.fromD = e.pathDist; md.fromL = e.lateral;
    md.toD = clamp(toD, 0, len - 1);
    const w = lane.widthAt(md.toD), lm = Math.max(0, w / 2 - e.radius - 0.3);
    md.toL = clamp(toL, -lm, lm);
    const dist = Math.hypot(md.toD - md.fromD, md.toL - md.fromL);
    md.dur = cfg.time * clamp(0.55 + dist / cfg.range * 0.6, 0.6, 1.25);
    md.h = cfg.height * clamp(0.5 + dist / cfg.range * 0.6, 0.5, 1.1);
    md.t = 0;
    e.mode = 'leap'; e.leapCd = cfg.cooldown * rand(0.85, 1.15);
    e.windup = 0; e.burstLeft = 0;
    this.ctx.audio?.play('robot_leap', { position: e.position });
  },
  _leapLand(e) {
    const ctx = this.ctx, cfg = e.def.leap;
    e.mode = ''; e.position.y = 0;
    e.cooldown = Math.max(e.cooldown, 0.35);
    ctx.audio?.play('robot_step_heavy', { position: e.position, volume: 0.8 });
    ctx.effects.smoke(_a.copy(e.position).setY(0.2), { scale: 0.5 + e.radius, duration: 0.9 });
    const scatter = e.split0; e.split0 = false;
    if (!cfg?.damage || e.holo || scatter) return;
    if (cfg.splashRadius) ctx.projectiles.explode(_a.copy(e.position).setY(0.4), cfg.splashRadius, cfg.damage * this._dm(e), { team: 'enemy', color: 0xc09060, visual: false });
    else {
      const t = e.target;
      if (t?.alive && t.position.distanceTo(e.position) < (t.radius || 0) + e.radius + 1.2) this._dealTo(e, t, cfg.damage * this._dm(e), 'ballistic', e.position);
    }
    e.rig.attack?.(); e.atkSeq++;
  },
  /** Try a leap at the target (or over the blocking gate for overGates). */
  _tryLeap(e, target, blocker, dist, lane) {
    const cfg = e.def.leap;
    if (!cfg || e.leapCd > 0 || e.windup > 0 || e.burstLeft > 0 || e.channelT > 0) return false;
    if (cfg.overGates && blocker && isWall(blocker) && !this._isCore(blocker)) {
      const gap = blocker.pathDist - e.pathDist;
      if (gap >= cfg.minRange && gap <= cfg.range * 0.75) {
        this._leapStart(e, blocker.pathDist + 3 + rand(0, 2.5), e.lateral * 0.5 + rand(-1.5, 1.5), lane);
        return true;
      }
    }
    if (!target || isWall(target) || dist < cfg.minRange || dist > cfg.range) return false;
    if (target.position.y > 2.5) return false;
    const tp = lane.project(target.position, e.pathDist);
    // land a little short of the target
    const dd = tp.dist - e.pathDist, dl = tp.lateral - e.lateral, len = Math.hypot(dd, dl) || 1;
    const back = Math.min(len * 0.5, (target.radius || 0.5) + e.radius + 0.4);
    let toD = tp.dist - (dd / len) * back;
    if (blocker && !cfg.overGates) toD = Math.min(toD, blocker.pathDist - e.radius - 0.7);
    if (toD - e.pathDist < 1 && Math.abs(dl) < 1) return false;
    if (!this._groundLos(e, target)) return false;
    this._leapStart(e, toD, tp.lateral - (dl / len) * back, lane);
    return true;
  },
  _groundLos(e, target) {
    const from = _c.copy(e.position); from.y += Math.min(1.2, e.height * 0.7);
    const to = this.ctx.targets.aimPoint(target, _d);
    const dir = _gp.subVectors(to, from); const len = dir.length(); dir.divideScalar(len || 1);
    return !this.ctx.world.raycast(from, dir, len - 0.5);
  },

  _tryCharge(e, target, dist) {
    const cfg = e.def.charge;
    if (!cfg || e.chargeCd > 0 || !target || e.windup > 0 || e.burstLeft > 0) return false;
    if (dist < cfg.minRange || dist > cfg.range || target.position.y > 2.5) return false;
    e.mode = 'chargeup'; e.md.t = 0; e.md.dur = cfg.windup || 0.6;
    this.ctx.audio?.play('robot_alert', { position: e.position, volume: 0.6, pitch: 0.6 });
    return true;
  },
  _endCharge(e, hit) {
    const ctx = this.ctx, cfg = e.def.charge, t = e.target;
    e.mode = ''; e.chargeCd = cfg.cooldown * rand(0.85, 1.15); e.cooldown = Math.max(e.cooldown, 0.8);
    if (!hit || !t?.alive) return;
    this._dealTo(e, t, cfg.damage * this._dm(e), 'ballistic', e.position);
    e.rig.attack?.(); e.atkSeq++;
    ctx.audio?.play('robot_melee', { position: e.position, pitch: 0.7 });
    if (t.kind === 'gate') ctx.audio?.play('gate_hit', { position: e.position });
    const d = e.position.distanceTo(ctx.player.position);
    if (d < 18) ctx.effects.shake(0.25 * (1 - d / 18), 0.3);
    ctx.effects.smoke(_a.copy(e.position).setY(0.6), { scale: 1 + e.radius, duration: 1 });
    e.pathDist -= 1.0; // recoil
  },

  _isCore(t) { const L = this.ctx.chokepoints?.list; return !!L && L.length > 0 && L[L.length - 1].target === t; },

  _tryBurrow(e, blocker) {
    const cfg = e.def.burrow;
    if (!cfg || e.burrowCd > 0 || !blocker || blocker.kind !== 'gate' || e.windup > 0 || e.burstLeft > 0) return false;
    if (this._isCore(blocker)) return false;   // the core has to be fought, not tunnelled past
    const gap = blocker.pathDist - e.pathDist;
    if (gap <= 0 || gap > cfg.trigger) return false;
    e.mode = 'burrow'; e.md.t = 0; e.md.dur = cfg.digTime; e.md.gate = blocker; e.md.dust = 0;
    this.ctx.audio?.play('robot_burrow', { position: e.position });
    return true;
  },
  _burrowUnder(e, lane) {
    const ctx = this.ctx, cfg = e.def.burrow, md = e.md, gate = md.gate;
    e.mode = 'burrowed'; e.untargetable = true; md.snd = 0;
    const gd = gate?.pathDist ?? e.pathDist + 6;
    let toD = gd + cfg.surface + rand(-1, 2), toL = rand(-1, 1) * Math.max(0, lane.widthAt(toD) / 2 - e.radius - 1);
    if (cfg.seekTurret) {
      // surface under the nearest sentry behind the gate
      let best = null, bd = cfg.seekTurret;
      for (const t of ctx.targets.list) {
        if (t.kind !== 'turret' || !t.alive) continue;
        const p = lane.project(t.position, gd);
        if (p.dist < gd + 1) continue;
        const d = p.dist - gd;
        if (d < bd) { bd = d; best = p; }
      }
      if (best) { toD = best.dist - 0.5; toL = best.lateral; }
    }
    const next = ctx.targets.nextBlocker(gd + 2, toL, 0.5);
    if (next && next.pathDist - 2 < toD) toD = Math.max(gd + 2, next.pathDist - 2);
    md.toD = clamp(toD, 0, lane.length - 2); md.toL = toL;
  },
  _emerge(e) {
    const ctx = this.ctx, cfg = e.def.burrow;
    e.mode = 'emerge'; e.md.t = 0; e.md.dur = cfg.emergeTime || 1;
    ctx.audio?.play('robot_emerge', { position: e.position });
    ctx.effects.smoke(_a.copy(e.position).setY(0.4), { scale: 1 + e.radius, duration: 1.6 });
    if (cfg.erupt && !e.holo) ctx.projectiles.explode(_a.copy(e.position).setY(0.3), cfg.erupt.radius, cfg.erupt.damage * this._dm(e), { team: 'enemy', color: 0xa07850 });
  },

  _tryBlink(e, target, blocker, dist, lane, dodge) {
    const cfg = e.def.blink;
    if (!cfg || e.blinkCd > 0 || e.windup > 0 || e.burstLeft > 0) return false;
    let toD, toL;
    const w = lane.widthAt(e.pathDist), lm = Math.max(0, w / 2 - e.radius - 0.5);
    if (dodge) {
      toD = e.pathDist - rand(2, cfg.range * 0.5);
      toL = clamp(e.lateral + (Math.random() < 0.5 ? -1 : 1) * rand(3, cfg.range * 0.7), -lm, lm);
    } else {
      if (!target || dist < (e.def.preferredRange || 0) + 5) return false;
      const tp = lane.project(target.position, e.pathDist);
      const dd = tp.dist - e.pathDist;
      toD = e.pathDist + clamp(dd, -cfg.range, cfg.range) * 0.8;
      toL = clamp(e.lateral + (tp.lateral - e.lateral) * 0.5 + rand(-2, 2), -lm, lm);
    }
    if (blocker) toD = Math.min(toD, blocker.pathDist - e.radius - 0.8);
    toD = clamp(toD, 0, lane.length - 1);
    if (Math.abs(toD - e.pathDist) + Math.abs(toL - e.lateral) < 1.5) return false;
    const from = _a.copy(e.position).setY(e.position.y + e.height * 0.6);
    e.pathDist = toD; e.lateral = toL;
    lane.pointAt(toD, toL, e.position); e.position.y = 0;
    const to = _b.copy(e.position).setY(e.height * 0.6);
    this.ctx.effects.beam(from, to, { color: 0xff40c0, duration: 0.18, width: 2.5, jagged: true });
    this.ctx.audio?.play('robot_blink', { position: e.position });
    e.blinkCd = cfg.cooldown * rand(0.8, 1.2);
    return true;
  },

  _startDeploy(e, dir) { e.mode = 'deploy'; e.md.dir = dir; e.md.t = dir > 0 ? 0 : e.def.deploy.time; },

  // ------------------------------------------------------------------ channelled attacks
  _startChannel(e, target) {
    const atk = e.def.attack;
    e.channelT = atk.duration; e.chTick = 0; e.chTarget = target; e.chSnd = 0; e.chFire = 0;
    if (atk.type === 'sweep') {
      const from = this._muzzle(e), to = this.ctx.targets.aimPoint(target, _a);
      e.sweepBase = Math.atan2(to.x - from.x, to.z - from.z);
      e.sweepPitch = Math.atan2(to.y - from.y, Math.max(1, Math.hypot(to.x - from.x, to.z - from.z)));
      e.sweepDir = Math.random() < 0.5 ? -1 : 1;
      this.ctx.audio?.play('robot_laser', { position: e.position, pitch: 0.6 });
    }
  },
  /** End a channel; `completed` = it ran its full duration (only then does a hack land). */
  _endChannel(e, completed = false) {
    const ctx = this.ctx, atk = e.def.attack, t = e.chTarget;
    e.cooldown = Math.max(e.cooldown, atk.cooldown || 1);
    if (completed && atk.type === 'hack' && t?.alive && e.channelOk && !e.holo) {
      if (t.kind === 'turret') {
        t.disabledT = Math.max(t.disabledT || 0, atk.disable);
        ctx.events.emit('notify', { text: 'Sentry hacked offline!', kind: 'warn', duration: 1.5, team: true });
      } else if (t.kind === 'gate') {
        const g = ctx.chokepoints.list.find((c) => c.target === t);
        if (g) ctx.chokepoints.shieldDown?.(g.index, atk.disable);
        ctx.events.emit('notify', { text: 'Gate shield hacked offline!', kind: 'warn', duration: 1.5, team: true });
      }
      ctx.audio?.play('jam_static', { position: t.position });
    }
    e.channelT = 0; e.chTarget = null; e.channelOk = false;
    if (e.laser) e.laser.visible = false;
  },
  _channelStep(e, dt) {
    const ctx = this.ctx, atk = e.def.attack, a = e.anim;
    e.channelT -= dt;
    a.state = 'attack'; a.attackT = clamp(1 - e.channelT / atk.duration, 0, 1);
    const t = e.chTarget;
    e.chTick -= dt;
    const tick = e.chTick <= 0;
    if (tick) e.chTick += atk.tick || 0.25;
    e.chSnd -= dt;
    switch (atk.type) {
      case 'flame': {
        if (t?.alive) { ctx.targets.aimPoint(t, _a); e.yaw = Math.atan2(_a.x - e.position.x, _a.z - e.position.z); }
        if (e.chSnd <= 0) { e.chSnd = 0.5; ctx.audio?.play('robot_flame', { position: e.position }); }
        if (tick && !e.holo) {
          const from = this._muzzle(e), fx = Math.sin(e.yaw), fz = Math.cos(e.yaw), half = atk.arc / 2 + 0.08;
          for (const o of ctx.targets.list) {
            if (!o.alive) continue;
            if (isWall(o)) {
              const gap = o.pathDist - e.pathDist - e.radius;
              if (gap > atk.range || gap < -2 || (o.halfWidth != null && o.lateral != null && Math.abs(o.lateral - e.lateral) > o.halfWidth + 1)) continue;
              this._dealTo(e, o, atk.damage * this._dm(e), 'fire', from);
              continue;
            }
            const dx = o.position.x - e.position.x, dz = o.position.z - e.position.z, d = Math.hypot(dx, dz);
            if (d - (o.radius || 0) > atk.range || o.position.y - e.position.y > 3) continue;
            const dot = (dx * fx + dz * fz) / (d || 1);
            if (d > 1.2 && Math.acos(clamp(dot, -1, 1)) > half) continue;
            if (ctx.chokepoints?.shieldBlock(from, ctx.targets.aimPoint(o, _b))) continue;
            this._dealTo(e, o, atk.damage * this._dm(e), 'fire', from);
          }
        }
        const bg = atk.burnGround;
        if (bg && !e.holo && (e.chFire -= dt) <= 0) {
          e.chFire = 0.7;
          const p = _c.set(e.position.x + Math.sin(e.yaw) * atk.range * 0.6, 0.05, e.position.z + Math.cos(e.yaw) * atk.range * 0.6);
          if (!this.zones.some((z) => z.kind === 'fire' && z.pos.distanceToSquared(p) < bg.radius * bg.radius)) {
            this._addZone('fire', p, bg.radius, bg.duration, bg.dps);
            ctx.effects.fire(p, bg.radius, bg.duration);
          }
        }
        break;
      }
      case 'sweep': {
        const k = a.attackT;
        const yaw = e.sweepBase + (k - 0.5) * atk.arc * e.sweepDir;
        const rel = yaw - e.yaw; a.aimYaw = Math.atan2(Math.sin(rel), Math.cos(rel)); a.aimPitch = e.sweepPitch;
        const from = this._muzzle(e);
        const cp = Math.cos(e.sweepPitch);
        _d.set(Math.sin(yaw) * cp, Math.sin(e.sweepPitch), Math.cos(yaw) * cp).normalize();
        let len = atk.range;
        if (_d.y < -0.01) len = Math.min(len, (from.y - 0.05) / -_d.y);
        const hit = ctx.world.raycast(from, _d, len);
        if (hit) len = Math.min(len, hit.distance ?? from.distanceTo(hit.point));
        const end = _b.copy(from).addScaledVector(_d, len);
        const gate = ctx.chokepoints?.shieldBlock(from, end, _gp);
        if (gate) { end.copy(_gp); len = from.distanceTo(end); }
        this._drawLaserLine(e, from, end, 1);
        if (tick && !e.holo) {
          if (gate) { ctx.chokepoints.damageGate(gate.index, atk.damage * this._dm(e) * 0.6, { type: 'energy', source: 'enemy', attacker: e, point: _gp.clone() }); ctx.effects.sparks?.(_gp, 3, 0x60c0ff); }
          for (const o of ctx.targets.list) {
            if (!o.alive || isWall(o)) continue;
            const ap = ctx.targets.aimPoint(o, _c);
            const tt = clamp(_a.subVectors(ap, from).dot(_d), 0, len);
            const dd = _a.copy(from).addScaledVector(_d, tt).distanceTo(ap);
            if (dd < (o.radius || 0.5) + 0.45 && Math.abs(ap.y - (from.y + _d.y * tt)) < (o.height || 1.6) * 0.6) this._dealTo(e, o, atk.damage * this._dm(e), 'energy', end);
          }
        }
        if (e.chSnd <= 0) { e.chSnd = 0.4; ctx.audio?.play('robot_laser', { position: e.position, volume: 0.5, pitch: 0.7 }); }
        break;
      }
      case 'hack':
      case 'pull': {
        if (!t?.alive) { this._endChannel(e); e.channelT = 0; return; }
        const from = this._muzzle(e), to = ctx.targets.aimPoint(t, _a).clone();
        const range = atk.range * 1.25;
        let ok = from.distanceTo(to) < range;
        let blockedAt = null;
        if (ok && !isWall(t)) {
          const gate = ctx.chokepoints?.shieldBlock(from, to, _gp);
          if (gate) { ok = false; blockedAt = _gp; }
          else if (!this._los(e, t, false)) ok = false;
        }
        this._drawLaserLine(e, from, blockedAt || to, ok ? 1 : 0.35);
        e.channelOk = ok;
        if (atk.type === 'hack') {
          if (ok && t.kind === 'turret') t.disabledT = Math.max(t.disabledT || 0, 0.4);
          if (e.chSnd <= 0) { e.chSnd = 0.8; ctx.audio?.play('robot_hack', { position: e.position }); }
        } else {
          if (e.chSnd <= 0) { e.chSnd = 0.95; ctx.audio?.play('robot_magnet', { position: e.position }); }
          if (ok && t.kind === 'player' && !e.holo) {
            const dx = e.position.x - t.position.x, dz = e.position.z - t.position.z, d = Math.hypot(dx, dz);
            if (d > e.radius + 1.6) {
              const s = atk.strength * dt * clamp(d / 6, 0.4, 1);
              t.pull?.(dx / d * s * 0.33, dz / d * s * 0.33);
            }
            if (tick) this._dealTo(e, t, atk.damage * this._dm(e), 'energy', from);
          }
        }
        if (e.channelT <= 0) this._endChannel(e, true);
        return;
      }
    }
    if (e.channelT <= 0) this._endChannel(e, true);
  },

  /** Instant non-standard attacks: emp, arc, bomb. Returns true if handled. */
  _releaseSpecial(e, target) {
    const ctx = this.ctx, atk = e.def.attack;
    switch (atk.type) {
      case 'emp': {
        const c = _a.copy(e.position).setY(e.position.y + e.height * 0.6);
        ctx.audio?.play('robot_emp', { position: c });
        ctx.effects.explosion(c, Math.min(4, atk.radius * 0.35), { color: atk.color, shake: false });
        for (let i = 0; i < 7; i++) {
          const ang = (i / 7) * Math.PI * 2 + Math.random();
          ctx.effects.beam(c, _b.set(c.x + Math.sin(ang) * atk.radius, 0.3 + Math.random() * 2, c.z + Math.cos(ang) * atk.radius), { color: 0x80b8ff, duration: 0.25, width: 2, jagged: true });
        }
        if (e.holo) return true;
        for (const t of ctx.targets.within(e.position, atk.radius)) {
          if (t.kind === 'turret') t.disabledT = Math.max(t.disabledT || 0, atk.disable);
          else if (t.kind === 'gate') { const g = ctx.chokepoints.list.find((q) => q.target === t); if (g) ctx.chokepoints.shieldDown?.(g.index, atk.shieldDown || atk.disable); }
          else if (t.kind === 'player') t.takeDamage(atk.damage * this._dm(e), { type: 'energy', source: 'enemy', attacker: e, point: c });
        }
        if (ctx.player.position.distanceTo(e.position) < atk.radius + 8) ctx.events.emit('notify', { text: 'EMP! Sentries and gate shield offline', kind: 'warn', duration: 1.5 });
        return true;
      }
      case 'arc': {
        const hitSet = this._arcHit || (this._arcHit = new Set()); hitSet.clear();
        let from = this._muzzle(e), cur = target, dmg = atk.damage * this._dm(e);
        ctx.audio?.play('robot_arc', { position: e.position });
        for (let j = 0; j <= (atk.jumps || 0) && cur; j++) {
          hitSet.add(cur);
          const to = ctx.targets.aimPoint(cur, new THREE.Vector3());
          if (ctx.chokepoints?.shieldBlock(from, to, _gp) && !isWall(cur)) { ctx.effects.beam(from, _gp, { color: atk.color, duration: 0.2, width: 2.5, jagged: true }); break; }
          ctx.effects.beam(from, to, { color: atk.color, duration: 0.2, width: 2.5, jagged: true });
          this._dealTo(e, cur, dmg, 'energy', to);
          dmg *= 0.8; from = to;
          let next = null, bd = atk.jumpRange || 8;
          for (const o of ctx.targets.list) {
            if (!o.alive || hitSet.has(o) || isWall(o)) continue;
            const d = o.position.distanceTo(cur.position);
            if (d < bd) { bd = d; next = o; }
          }
          cur = next;
        }
        return true;
      }
      case 'bomb': {
        e.burstLeft = (atk.burst || 1) - 1; e.burstT = atk.burstGap || 0.3;
        this._dropBomb(e);
        return true;
      }
    }
    return false;
  },
  _dropBomb(e) {
    const ctx = this.ctx, atk = e.def.attack;
    const from = this._muzzle(e);
    const vel = new THREE.Vector3(rand(-1.2, 1.2), -2, rand(-1.2, 1.2));
    ctx.projectiles.spawn({ team: 'enemy', position: from, velocity: vel, gravity: 16, damage: 0, splashRadius: atk.splashRadius, splashDamage: atk.damage * this._dm(e), type: 'explosive', visual: 'mortar', color: atk.color, life: 5, cosmetic: !!e.holo });
    ctx.audio?.play('mortar_whistle', { position: from, volume: 0.7 });
  },
  /** Lobbed shell / rocket at the target (mortar attack, salvo secondaries). */
  _lob(e, target, atk, spreadR = 2) {
    const ctx = this.ctx;
    const from = this._muzzle(e);
    const to = ctx.targets.aimPoint(target, _a).clone().setY(0);
    to.x += rand(-spreadR, spreadR); to.z += rand(-spreadR, spreadR);
    const flight = clamp(from.distanceTo(to) / (atk.projectileSpeed || 30) * 1.4, 1.2, 4);
    const g = 16;
    const vel = new THREE.Vector3((to.x - from.x) / flight, (to.y - from.y + 0.5 * g * flight * flight) / flight, (to.z - from.z) / flight);
    const dmg = atk.damage * this._dm(e);
    const pool = atk.pool;
    ctx.projectiles.spawn({
      team: 'enemy', position: from, velocity: vel, gravity: g, damage: 0, splashRadius: atk.splashRadius, splashDamage: dmg,
      type: 'explosive', visual: atk.visual === 'rocket' || atk.visual === 'shell' ? 'mortar' : (atk.visual || 'mortar'), color: atk.color, life: flight + 1, cosmetic: !!e.holo,
      onImpact: pool && !e.holo ? (hit) => {
        ctx.projectiles.explode(hit.point, atk.splashRadius, dmg, { team: 'enemy', type: 'explosive', color: atk.color });
        this._addZone('acid', _b.copy(hit.point).setY(Math.max(0, ctx.world.groundHeight?.(hit.point.x, hit.point.z) ?? 0)), pool.radius, pool.duration, pool.dps);
      } : undefined,
    });
  },

  // ------------------------------------------------------------------ shared (host + puppets)
  /** Root orientation of a wall climber: feet on the wall, facing along it. */
  _climbQuat(e, out) {
    _y.set(e.upX, 0, e.upZ).normalize();
    _z.set(Math.sin(e.yaw), 0, Math.cos(e.yaw));
    _z.addScaledVector(_y, -_z.dot(_y));
    if (_z.lengthSq() < 1e-4) _z.set(-_y.z, 0, _y.x);
    _z.normalize();
    _x.crossVectors(_y, _z);
    _mx.makeBasis(_x, _y, _z);
    return out.setFromRotationMatrix(_mx);
  },
  _drawLaserLine(e, from, to, k) {
    if (!e.laser) {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]);
      e.laser = new THREE.Line(g, new THREE.LineBasicMaterial({ color: new THREE.Color(e.def.attack.color || 0xff2020).multiplyScalar(3), transparent: true, toneMapped: false }));
      e.laser.frustumCulled = false;
      this.ctx.scene.add(e.laser);
    }
    const pos = e.laser.geometry.attributes.position;
    pos.setXYZ(0, from.x, from.y, from.z); pos.setXYZ(1, to.x, to.y, to.z); pos.needsUpdate = true;
    e.laser.material.opacity = (0.55 + Math.random() * 0.45) * k;
    e.laser.visible = true;
  },
};

export { smooth };
