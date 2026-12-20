// Robot spawning, AI, hit detection and damage. Contract: ARCHITECTURE.md.
import * as THREE from 'three';
import { ENEMIES, ENEMY_IDS } from '../data/enemies.js';
import { BALANCE } from '../data/balance.js';
import { createRobot } from '../models/robots.js';
import { raySphere, rand, clamp, chance, dampAngle } from '../core/utils.js';

let NEXT_ID = 1;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _aim = new THREE.Vector3(), _dir = new THREE.Vector3(), _m = new THREE.Vector3();
const _gp = new THREE.Vector3();   // gate-shield crossing point
const _s = { pos: new THREE.Vector3(), dir: new THREE.Vector3(), right: new THREE.Vector3(), width: 0 };
const _p1 = new THREE.Vector3(), _p2 = new THREE.Vector3(), _fl = new THREE.Vector3();
// engine / rotor loops per robot type: [sound, volume, pitch]
const LOOP_SOUNDS = { drone: ['drone_buzz', 0.7, 1.05], mender: ['drone_buzz', 0.55, 0.8], overseer: ['drone_buzz', 1.4, 0.45], tank: ['tank_engine', 1, 1] };
// co-op snapshot encoding (see src/net/): anim states by index
const NET_STATES = ['idle', 'walk', 'attack', 'windup', 'stunned', 'dead'];
const q2 = (v) => Math.round(v * 100) / 100;
const nz = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

export class EnemyManager {
  constructor(ctx) {
    this.ctx = ctx;
    this.list = [];
    this.dying = [];
    this.group = new THREE.Group();
    ctx.scene.add(this.group);
    this.bossAlive = null;
    this.stepTimer = 0;
    this.byId = new Map();
    // co-op client: robots are puppets driven by host snapshots (no AI here)
    this.puppet = !!ctx.net?.isClient;
    this._seen = new Set();
  }
  count() { return this.list.length; }

  spawn(typeId, opts = {}) {
    const ctx = this.ctx, def = ENEMIES[typeId];
    if (!def) { console.warn('[enemies] unknown type', typeId); return null; }
    if (this.puppet && opts.netId == null) return null; // co-op client: only the host spawns robots
    const round = ctx.waves?.round || 1;
    const hpScale = BALANCE.enemyHpScale(round, ctx.difficulty) * (def.boss ? 1 + Math.max(0, round - 10) / 30 : 1); // bosses: extra toughness only after the first boss round (r10 x1, r20 x1.33, r30 x1.67)
    const rig = createRobot(typeId);
    const world = ctx.world;
    const pathDist = opts.pathDist ?? rand(0, 4);
    const w = world.lane.widthAt(pathDist);
    const lateral = opts.lateral ?? rand(-1, 1) * Math.max(0, w / 2 - def.radius - 1);
    const e = {
      id: opts.netId ?? NEXT_ID++, typeId, def, rig, position: new THREE.Vector3(), velocity: new THREE.Vector3(), yaw: 0,
      hp: def.hp * hpScale, maxHp: def.hp * hpScale, alive: true, pathDist, lateral, state: 'walk',
      target: null, stunTimer: 0, flying: !!def.flying, radius: def.radius, height: def.height,
      shieldHp: def.shield ? def.shield.hp * hpScale : 0, shieldMax: def.shield ? def.shield.hp * hpScale : 0, shieldRegenT: 0,
      isBoss: !!def.boss, cloak: def.cloak ? 1 : 0, revealT: 0,
      cooldown: rand(0.5, 1.5), windup: 0, burstLeft: 0, burstT: 0, attackKind: null, secondaryCd: 4, summonCd: def.summon?.cooldown || 0,
      dmgScale: BALANCE.enemyDamageScale(round, ctx.difficulty), hitFlash: 0, anim: { state: 'walk', speed: 0, moving: true, attackT: 0, aimYaw: 0, aimPitch: 0, hitFlash: 0, cloak: 0, stunned: false, time: rand(0, 10) },
      hitCenters: rig.hitboxes.map(() => new THREE.Vector3()), laser: null, strafe: rand(-1, 1),
      atkSeq: 0, flinchSeq: 0, net: null,
    };
    world.lane.pointAt(pathDist, lateral, e.position);
    if (e.flying) e.position.y = def.hoverHeight;
    rig.root.position.copy(e.position);
    this.group.add(rig.root);
    // heavy rigs report footfalls / slams / crash impacts (camera shake + thuds)
    if ('onStep' in rig) { e.stepHook = true; rig.onStep = (i, heavy) => this._onRigStep(e, i, heavy); }
    const ls = LOOP_SOUNDS[typeId];
    if (ls && ctx.audio?.loop) { e.loop = ctx.audio.loop(ls[0], { volume: ls[1], pitch: ls[2] * rand(0.94, 1.08), position: e.position }); e.loopPitch = ls[2]; }
    this.list.push(e);
    this.byId.set(e.id, e);
    if (e.isBoss) { this.bossAlive = e; ctx.audio?.play('boss_roar'); }
    ctx.events.emit('enemy:spawned', { enemy: e });
    return e;
  }

  query(center, radius) {
    const out = [];
    for (const e of this.list) if (e.position.distanceTo(center) - e.radius <= radius) out.push(e);
    return out;
  }
  /** query() without allocating: fills and returns `out` (cleared first). */
  queryInto(center, radius, out) {
    out.length = 0;
    for (const e of this.list) if (e.position.distanceTo(center) - e.radius <= radius) out.push(e);
    return out;
  }
  /**
   * Tower status effects (host). slow: speed x (1 - amount) for `dur` s (strongest wins, bosses resist);
   * vuln: +amount damage taken; shred: -amount armour. All decay in _updateEnemy.
   */
  applyStatus(e, kind, amount, dur) {
    if (this.puppet || !e.alive) return;
    if (kind === 'slow') { if (e.isBoss) amount *= 0.4; if (!(e.slowT > 0) || amount >= e.slowAmt) e.slowAmt = amount; e.slowT = Math.max(e.slowT || 0, dur); }
    else if (kind === 'vuln') { if (!(e.vulnT > 0) || amount >= e.vulnAmt) e.vulnAmt = amount; e.vulnT = Math.max(e.vulnT || 0, dur); }
    else if (kind === 'shred') { if (!(e.shredT > 0) || amount >= e.shredAmt) e.shredAmt = amount; e.shredT = Math.max(e.shredT || 0, dur); }
  }
  stun(center, radius, duration) {
    if (this.puppet) return;
    for (const e of this.query(center, radius)) { e.stunTimer = Math.max(e.stunTimer, duration * (e.isBoss ? 0.3 : 1)); e.windup = 0; e.burstLeft = 0; }
  }

  raycast(origin, dir, maxDist, { ignore = null, padding = 0 } = {}) {
    let best = null;
    for (const e of this.list) {
      if (ignore?.has(e)) continue;
      _v.copy(e.position); _v.y += e.height * 0.5;
      const br = Math.max(e.height * 0.6, e.radius * 1.5) + padding + 0.5;
      const tb = raySphere(origin, dir, _v, br);
      if (tb < 0 || tb > maxDist + br) continue;
      const centers = this.hitCentersOf(e);
      for (let i = 0; i < e.rig.hitboxes.length; i++) {
        const hb = e.rig.hitboxes[i];
        if (hb.part === 'shield' && e.shieldHp <= 0) continue;
        const t = raySphere(origin, dir, centers[i], hb.radius + padding);
        if (t >= 0 && t <= maxDist && (!best || t < best.distance || (t < best.distance + 0.05 && hb.part === 'shield'))) {
          best = { enemy: e, distance: t, part: hb.part, point: origin.clone().addScaledVector(dir, t) };
        }
      }
    }
    return best;
  }

  /** Returns damage dealt, or -1 if absorbed by a shield (stops piercing). */
  damage(e, amount, info = {}) {
    const ctx = this.ctx, def = e.def;
    if (!e.alive || amount <= 0) return 0;
    if (this.puppet) return this._puppetDamage(e, amount, info);
    if (info.part === 'shield' && e.shieldHp > 0) {
      const k = info.type === 'explosive' ? 1.5 : 1;
      e.shieldHp -= amount * k; e.shieldRegenT = def.shield.regenDelay;
      ctx.effects.sparks(info.point || e.position, 4, 0x9ad0ff);
      ctx.audio?.play('hit_armor', { position: e.position });
      if (e.shieldHp <= 0) { e.shieldHp = 0; ctx.events.emit('notify', { text: 'Shield broken!', kind: 'good', duration: 1 }); }
      e.rig.setShield?.(e.shieldHp / e.shieldMax);
      if (info.source === 'player') ctx.events.emit('hit:marker', { headshot: false, kill: false, crit: false, armor: true });
      return -1;
    }
    let dmg = amount;
    if (info.type === 'ballistic') dmg *= 1 - Math.max(0, def.armor - (info.armorPierce || 0) - (e.shredT > 0 ? e.shredAmt : 0));
    if (def.weakSpot && info.part === def.weakSpot.part) dmg *= def.weakSpot.mult;
    if (e.stunTimer > 0) dmg *= 1.15;
    if (e.vulnT > 0) dmg *= 1 + e.vulnAmt;
    e.hp -= dmg;
    e.hitFlash = 1;
    if (def.cloak) e.revealT = def.cloak.revealOnHit;
    if (dmg > e.maxHp * 0.08 && !e.isBoss) { e.rig.flinch?.(this._localDir(e, info.dir)); e.flinchSeq++; }
    const headshot = !!info.headshot || info.part === 'head';
    ctx.events.emit('enemy:damaged', { enemy: e, amount: dmg, headshot, crit: !!info.crit, point: info.point, type: info.type, source: info.source });
    if (info.point && !info.splash) ctx.effects.damageNumber(info.point, dmg, { crit: info.crit, headshot });
    else if (info.splash) ctx.effects.damageNumber(_v.copy(e.position).setY(e.position.y + e.height), dmg, {});
    if (e.hp <= 0) this._kill(e, info, headshot);
    if (info.source === 'player' || info.source === 'player_safe') {
      ctx.events.emit('hit:marker', { headshot, kill: !e.alive, crit: !!info.crit });
      ctx.audio?.play(!e.alive ? 'kill_confirm' : headshot ? 'hit_head' : def.armor > 0.3 && info.type === 'ballistic' ? 'hit_armor' : 'hit_metal');
    }
    return dmg;
  }

  _stopLoop(e, fade = 0.6) { if (e.loop) { e.loop.stop(fade); e.loop = null; } }

  /** Heavy rig footfall / slam / crash (rig.onStep): camera shake by distance + thud. */
  _onRigStep(e, index, heavy) {
    const ctx = this.ctx;
    const d = e.position.distanceTo(ctx.player.position);
    const size = Math.min(1, e.def.height / 9);          // titan = 1, brute ~0.33
    const impact = index >= 2;                            // 2 slam/stomp, 3/4 death/crash
    const range = 10 + size * 40 + (impact ? 10 : 0);
    if (d < range && (heavy || impact)) {
      const k = 1 - d / range;
      ctx.effects.shake((impact ? 0.35 + size * 0.5 : 0.04 + size * 0.22) * k, impact ? 0.45 : 0.18);
    }
    if (d < 40 && (impact || this.heavyStepT <= 0)) {
      this.heavyStepT = 0.07;
      ctx.audio?.play('robot_step_heavy', { position: e.position, volume: impact ? 1 : 0.5 + size * 0.5, pitch: 1.1 - size * 0.35 });
    }
  }

  _kill(e, info, headshot) {
    const ctx = this.ctx, def = e.def;
    e.alive = false; e.hp = 0;
    this._stopLoop(e);
    this.list.splice(this.list.indexOf(e), 1);
    this.byId.delete(e.id);
    if (e.laser) { e.laser.visible = false; }
    e.rig.die(info.dir || _v.set(0, 0, 1));
    this.dying.push(e);
    if (this.bossAlive === e) this.bossAlive = null;
    ctx.audio?.play(def.height > 2.5 ? 'robot_death_big' : 'robot_death', { position: e.position });
    ctx.effects.sparks(_v.copy(e.position).setY(e.position.y + e.height * 0.6), 10, 0xffa040);
    ctx.events.emit('enemy:killed', { enemy: e, def, position: e.position.clone(), headshot, source: info.source, pid: info.pid || 0 });
    if (def.deathExplosion && info.source !== 'self') ctx.projectiles.explode(e.position.clone().setY(0.5), def.deathExplosion.radius, def.deathExplosion.damage, { team: 'player', source: 'player_safe' });
    const s = ctx.mods.stats;
    if (s.deathBlastChance && chance(s.deathBlastChance)) ctx.projectiles.explode(e.position.clone().setY(0.6), 3, 60 * s.damageMult, { team: 'player', source: 'player_safe' });
    if (def.boss) ctx.events.emit('announce', { title: `${def.name} destroyed`, kind: 'good' });
  }

  /** World hit direction -> robot-local (rig.flinch expects local space). */
  _localDir(e, dir) {
    if (!dir) return _fl.set(0, 0, -1);
    const c = Math.cos(-e.yaw), sn = Math.sin(-e.yaw);
    return _fl.set(dir.x * c + dir.z * sn, 0, -dir.x * sn + dir.z * c).normalize();
  }

  _pickTarget(e, blocker) {
    const ctx = this.ctx, def = e.def;
    if (def.targets === 'none') return null;
    if (def.targets === 'player') {
      // nearest squad member (local player + co-op proxies) not hiding behind the blocker
      let best = null, bd = def.aggroRange;
      for (const t of ctx.targets.list) {
        if (t.kind !== 'player' || !t.alive) continue;
        const d = e.position.distanceTo(t.position);
        if (d >= bd) continue;
        if (blocker && !e.flying && ctx.world.lane.project(t.position, e.pathDist).dist > blocker.pathDist + 1) continue;
        bd = d; best = t;
      }
      return best || blocker || null;
    }
    const near = ctx.targets.nearest(e.position, def.aggroRange, (t) => {
      if (t.kind === 'gate' || t.kind === 'barricade') return !e.flying && t === blocker;
      if (blocker && !e.flying) { const pd = t.pathDist ?? ctx.world.lane.project(t.position, e.pathDist).dist; if (pd > blocker.pathDist + 0.5) return false; }
      return true;
    });
    if (def.targets === 'gate') {
      if (blocker && blocker.pathDist - e.pathDist < (def.attack.range + e.radius + (def.preferredRange || 0) + 3)) return blocker;
      if (near && near.kind !== 'gate' && e.position.distanceTo(near.position) < def.aggroRange) return near;
      return blocker || null;
    }
    return near || blocker || null;
  }

  _cloakSound(e) {
    const hidden = e.cloak > 0.5;
    if (e.cloakHidden !== undefined && hidden !== e.cloakHidden && e.position.distanceTo(this.ctx.player.position) < 30) this.ctx.audio?.play('cloak', { position: e.position, volume: 0.8, pitch: hidden ? 1 : 0.8 });
    e.cloakHidden = hidden;
  }

  /**
   * Steer ground robots around solid props / cover (world.colliders) instead of
   * walking through them: look ahead and sidestep, then push out on contact.
   */
  _avoid(e, lane, speed, dt, wantForward) {
    const C = this.ctx.world.colliders;
    if (!C?.resolve || e.flying || e.isBoss) return;
    // progress watchdog: a robot that wants to advance but hasn't for a while tries the
    // other side, and after that ghosts through for a moment (never stuck for good)
    e.stuckT = (e.stuckT || 0) + dt;
    if (!wantForward || e.pathDist > (e.stuckFrom ?? -1e9) + 0.6) { e.stuckFrom = e.pathDist; e.stuckT = 0; }
    if (e.ghostT > 0) { e.ghostT -= dt; return; }
    if (e.stuckT > 3 && !e.stuckFlipped) { e.stuckFlipped = true; e.avoidSide = -(e.avoidSide || 1); e.avoidT = 2.5; }
    if (e.stuckT > 6) { e.ghostT = 2.5; e.stuckT = 0; e.stuckFlipped = false; return; }
    const r = Math.min(e.radius, 1.3) * 0.85;
    const y = e.height > 2.5 ? 1.0 : 0;   // big robots step over low cover
    const ahead = 1.5 + e.radius * 1.5;
    lane.pointAt(e.pathDist + ahead, e.lateral, _p1); _p1.y = y;
    _p2.copy(_p1); C.resolve(_p2, r + 0.35);
    if (_p2.x !== _p1.x || _p2.z !== _p1.z) {
      lane.sample(e.pathDist + ahead, _s);
      const push = (_p2.x - _p1.x) * _s.right.x + (_p2.z - _p1.z) * _s.right.z;
      if (!(e.avoidT > 0)) e.avoidSide = Math.abs(push) > 0.05 ? Math.sign(push) : (e.strafe >= 0 ? 1 : -1);
      // pinned against the lane edge on that side: go round the other way
      const latMax = Math.max(0, _s.width / 2 - e.radius - 0.3);
      if (e.avoidSide * e.lateral >= latMax - 0.05) e.avoidSide = -e.avoidSide;
      e.avoidT = 1.2;
      e.lateral += e.avoidSide * speed * 1.1 * dt;
    } else e.avoidT = (e.avoidT || 0) - dt;
    lane.pointAt(e.pathDist, e.lateral, _p1); _p1.y = y;
    _p2.copy(_p1); C.resolve(_p2, r);
    if (_p2.x !== _p1.x || _p2.z !== _p1.z) {
      lane.sample(e.pathDist, _s);
      const dx = _p2.x - _p1.x, dz = _p2.z - _p1.z;
      e.lateral += dx * _s.right.x + dz * _s.right.z;
      e.pathDist += Math.min(0, dx * _s.dir.x + dz * _s.dir.z); // never pushed forward through it
    }
  }

  /** Distance from pos to the nearest living squad member. */
  _nearestPlayerDist(pos) {
    let best = Infinity;
    for (const t of this.ctx.targets.list) if (t.kind === 'player' && t.alive) best = Math.min(best, t.position.distanceTo(pos));
    return best === Infinity ? this.ctx.player.position.distanceTo(pos) : best;
  }

  update(dt) {
    const ctx = this.ctx, lane = ctx.world.lane;
    this.stepTimer -= dt; this.heavyStepT = (this.heavyStepT || 0) - dt;
    if (this.puppet) { this._updatePuppets(dt); this._updateDying(dt); return; }
    for (const e of this.list) this._updateEnemy(e, dt, lane);
    // separation (lateral) for ground units
    const L = this.list;
    for (let i = 0; i < L.length; i++) {
      const a = L[i]; if (a.flying) continue;
      for (let j = i + 1; j < L.length; j++) {
        const b = L[j]; if (b.flying) continue;
        const dd = a.pathDist - b.pathDist;
        if (Math.abs(dd) > a.radius + b.radius) continue;
        const dl = a.lateral - b.lateral, min = (a.radius + b.radius) * 0.9;
        if (Math.abs(dl) < min) {
          const push = (min - Math.abs(dl)) * 0.5 * Math.min(1, dt * 8);
          const sgn = dl === 0 ? (a.id > b.id ? 1 : -1) : Math.sign(dl);
          a.lateral += sgn * push; b.lateral -= sgn * push;
          if (Math.abs(dd) < min * 0.5) { const back = (min * 0.5 - Math.abs(dd)) * 0.3; if (dd < 0) a.pathDist -= back; else b.pathDist -= back; }
        }
      }
    }
    this._updateDying(dt);
  }

  _updateDying(dt) {
    const ctx = this.ctx;
    for (let i = this.dying.length - 1; i >= 0; i--) {
      const e = this.dying[i];
      e.anim.time += dt; e.anim.state = 'dead';
      e.rig.update(dt, e.anim);
      if (e.rig.deathDone) { this.group.remove(e.rig.root); e.rig.dispose(); if (e.laser) { e.laser.geometry.dispose(); ctx.scene.remove(e.laser); } this.dying.splice(i, 1); }
    }
  }

  _updateEnemy(e, dt, lane) {
    const ctx = this.ctx, def = e.def, atk = def.attack;
    const a = e.anim;
    a.time += dt;
    e.hitFlash = Math.max(0, e.hitFlash - dt * 5);
    e.cooldown -= dt;
    // shield regen
    if (def.shield && e.shieldHp < e.shieldMax) { e.shieldRegenT -= dt; if (e.shieldRegenT <= 0) { e.shieldHp = Math.min(e.shieldMax, e.shieldHp + def.shield.regenRate * dt); e.rig.setShield?.(e.shieldHp / e.shieldMax); } }
    // cloak
    if (def.cloak) {
      e.revealT -= dt;
      const pd = this._nearestPlayerDist(e.position);
      const vis = e.revealT > 0 || pd < def.cloak.revealRange || e.windup > 0;
      e.cloak += ((vis ? 0 : 1) - e.cloak) * Math.min(1, dt * 4);
      this._cloakSound(e);
    }
    // tower status effects (slow / damage-taken / armour shred)
    if (e.slowT > 0) e.slowT -= dt;
    if (e.vulnT > 0) e.vulnT -= dt;
    if (e.shredT > 0) e.shredT -= dt;
    if (e.stunTimer > 0) {
      e.stunTimer -= dt;
      a.state = 'stunned'; a.stunned = true; a.moving = false; a.speed = 0;
      if (Math.random() < dt * 4) ctx.effects.sparks(_v.copy(e.position).setY(e.position.y + e.height * 0.7), 2, 0x9a7bff);
      this._sync(e, dt);
      return;
    }
    a.stunned = false;

    const blocker = e.flying ? null : ctx.targets.nextBlocker(e.pathDist, e.lateral, 1.5);
    const target = this._pickTarget(e, blocker);
    e.target = target;
    let distToTarget = Infinity;
    if (target) { ctx.targets.aimPoint(target, _aim); distToTarget = Math.max(0, _v.copy(target.position).setY(e.position.y).distanceTo(e.position) - (target.radius || 0) - e.radius); }
    if (target?.kind === 'gate' || target?.kind === 'barricade') distToTarget = Math.max(0, target.pathDist - e.pathDist - e.radius - 0.6);

    // --- movement intent in lane space
    const speed = def.speed * (e.windup > 0 || e.burstLeft > 0 ? 0.15 : 1) * (e.slowT > 0 ? 1 - e.slowAmt : 1);
    let wantDist = e.pathDist + 50, wantLat = e.lateral;
    const range = atk.range ?? 2;
    const stopRange = def.preferredRange ? Math.min(def.preferredRange, range * 0.9) : range * 0.8;
    if (target) {
      if (target.kind === 'gate' || target.kind === 'barricade') {
        wantDist = target.pathDist - e.radius - 0.7 - (def.preferredRange ? Math.min(def.preferredRange, range * 0.8) : 0);
      } else {
        const tp = lane.project(target.position, e.pathDist);
        if (distToTarget > stopRange) { wantDist = tp.dist; wantLat = tp.lateral; }
        else { wantDist = e.pathDist; if (def.preferredRange) wantLat = e.lateral + e.strafe * 2; }
        if (blocker) wantDist = Math.min(wantDist, blocker.pathDist - e.radius - 0.7);
      }
    } else if (blocker) wantDist = blocker.pathDist - e.radius - 0.7;
    if (def.followsPack) {
      // menders hover behind the nearest ally
      let ally = null, bd = Infinity;
      for (const o of this.list) if (o !== e && !o.def.followsPack) { const d = Math.abs(o.pathDist - e.pathDist); if (d < bd) { bd = d; ally = o; } }
      e.escortY = null;
      if (ally?.def.escortHover != null) {
        // big walkers (Titan): hover dead centre of the body, between the legs, instead of clipping a thigh
        const slot = e.id % 3;
        wantDist = ally.pathDist + (slot === 1 ? 0.6 : slot === 2 ? -0.6 : 0); wantLat = ally.lateral;
        e.escortY = ally.def.escortHover - (slot ? 0.45 : 0);
      } else if (ally) { wantDist = ally.pathDist - 3; wantLat = ally.lateral; }
      else {
        // nobody left to mend: hurry to the active gate and hover in plain sight there
        // (a lone mender must not stall the end of a round at the far end of the lane)
        const gate = ctx.chokepoints.active?.();
        if (gate) { wantDist = gate.cp.dist - 5; wantLat = e.strafe * 3; }
        e.lonely = true;
      }
    }
    const step = speed * dt * (e.lonely ? 2.5 : 1);
    const dd = clamp(wantDist - e.pathDist, -step, step);
    e.lonely = false;
    e.pathDist += Math.abs(wantDist - e.pathDist) > 0.05 ? dd : 0;
    const w = lane.widthAt(e.pathDist);
    const latMax = Math.max(0, w / 2 - e.radius - 0.3);
    e.lateral += clamp(wantLat - e.lateral, -speed * 0.6 * dt, speed * 0.6 * dt);
    this._avoid(e, lane, speed, dt, wantDist - e.pathDist > 0.3);
    e.lateral = clamp(e.lateral, -latMax, latMax);
    if (Math.random() < dt * 0.3) e.strafe = rand(-1, 1);
    e.pathDist = clamp(e.pathDist, 0, lane.length - 1);
    const prev = _m.copy(e.position);
    lane.pointAt(e.pathDist, e.lateral, e.position);
    if (e.flying) {
      // escorts ease between their tucked-in height and normal hover; smaller bob so they stay clear of the legs
      const baseY = e.escortY ?? def.hoverHeight;
      e.hoverY = e.hoverY == null ? baseY : e.hoverY + (baseY - e.hoverY) * Math.min(1, dt * 2.5);
      e.position.y = e.hoverY + Math.sin(a.time * 1.5 + e.id) * (e.escortY != null ? 0.12 : 0.4);
    } else e.position.y = 0;
    const moved = _w.subVectors(e.position, prev).setY(0);
    const groundSpeed = moved.length() / Math.max(dt, 1e-4);
    a.speed = groundSpeed; a.moving = groundSpeed > 0.2;
    // facing: toward target if attacking/near, else travel direction
    let faceYaw = e.yaw;
    if (target && (distToTarget < range * 1.3 || def.preferredRange)) { faceYaw = Math.atan2(_aim.x - e.position.x, _aim.z - e.position.z); }
    else if (groundSpeed > 0.2) faceYaw = Math.atan2(moved.x, moved.z);
    e.yaw = dampAngle(e.yaw, faceYaw, def.id === 'tank' || def.boss ? 2 : 8, dt);
    if (target) {
      const rel = Math.atan2(_aim.x - e.position.x, _aim.z - e.position.z) - e.yaw;
      a.aimYaw = Math.atan2(Math.sin(rel), Math.cos(rel));
      a.aimPitch = Math.atan2(_aim.y - (e.position.y + e.height * 0.7), Math.max(1, _v.copy(_aim).sub(e.position).setY(0).length()));
    }

    // --- attacks
    this._attack(e, dt, target, distToTarget);
    if (def.summon) {
      e.summonCd -= dt;
      if (e.summonCd <= 0) { e.summonCd = def.summon.cooldown; e.rig.summon?.(); for (let i = 0; i < def.summon.count; i++) { const s = this.spawn(def.summon.type, { pathDist: e.pathDist, lateral: e.lateral + rand(-3, 3) }); if (s) s.position.y = def.hoverHeight; } }
    }
    if (def.secondary) {
      e.secondaryCd -= dt;
      if (e.secondaryCd <= 0 && target && distToTarget < def.secondary.range) {
        e.secondaryCd = def.secondary.cooldown;
        e.rig.attack?.(); e.atkSeq++;
        ctx.projectiles.explode(e.position.clone().addScaledVector(_dir.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)), 3), def.secondary.splashRadius, def.secondary.damage * e.dmgScale, { team: 'enemy', color: 0xffa040 });
        ctx.effects.shake(0.5, 0.4);
      }
    }
    // footsteps (rate-limited, nearby only)
    if (a.moving && !e.flying && !e.stepHook && this.stepTimer <= 0 && e.position.distanceTo(ctx.player.position) < 25) {
      this.stepTimer = 0.12;
      ctx.audio?.play(def.height > 2.5 ? 'robot_step_heavy' : 'robot_step', { position: e.position, volume: 0.6 });
    }
    this._sync(e, dt);
  }

  _attack(e, dt, target, dist) {
    const ctx = this.ctx, def = e.def, atk = def.attack, a = e.anim;
    a.state = a.moving ? 'walk' : 'idle';
    if (atk.type === 'heal') {
      if (e.cooldown <= 0) {
        e.cooldown = atk.cooldown;
        let n = 0;
        for (const o of this.list) {
          if (o === e || o.hp >= o.maxHp || o.position.distanceTo(e.position) > atk.range) continue;
          o.hp = Math.min(o.maxHp, o.hp + atk.heal);
          ctx.effects.beam(_v.copy(e.position), _w.copy(o.position).setY(o.position.y + o.height * 0.6), { color: 0x40ff90, duration: 0.25 });
          if (++n >= atk.maxTargets) break;
        }
        if (n) ctx.audio?.play('heal_beam', { position: e.position, volume: 0.5 });
      }
      return;
    }
    // burst in progress
    if (e.burstLeft > 0) {
      e.burstT -= dt;
      if (e.burstT <= 0) { e.burstLeft--; e.burstT = atk.burstGap || 0.1; this._shoot(e, target); }
      a.state = 'attack';
      return;
    }
    if (e.windup > 0) {
      e.windup -= dt;
      a.state = 'windup'; a.attackT = 1 - e.windup / atk.windup;
      if (atk.type === 'beam' && target) this._drawLaser(e, target, a.attackT);
      if (e.windup <= 0) this._release(e, target, dist);
      return;
    }
    if (e.laser) e.laser.visible = false;
    if (!target || e.cooldown > 0) return;
    const inRange = dist <= (atk.range ?? 2) && (atk.minRange == null || dist >= atk.minRange);
    if (!inRange) return;
    if (['projectile', 'beam', 'mortar'].includes(atk.type) && target.kind === 'player' && !this._los(e, target, atk.type !== 'mortar')) return;
    e.windup = atk.windup || 0.01;
    if (atk.type === 'beam') ctx.audio?.play('sniper_charge', { position: e.position });
    if (atk.type === 'explode') ctx.audio?.play('robot_alert', { position: e.position });
  }

  /** Line of sight to the target; `gates` = standing gate shields also block (beams, bolts — not lobbed mortars). */
  _los(e, target, gates = true) {
    const ctx = this.ctx;
    const from = _v.copy(e.position); from.y += e.height * 0.8;
    const to = ctx.targets.aimPoint(target, _w);
    if (gates && ctx.chokepoints?.shieldBlock(from, to)) return false;
    const dir = _dir.subVectors(to, from); const len = dir.length(); dir.divideScalar(len || 1);
    const hit = ctx.world.raycast(from, dir, len - 0.5);
    return !hit;
  }

  _release(e, target, dist) {
    const ctx = this.ctx, def = e.def, atk = def.attack;
    e.cooldown = atk.cooldown || 1;
    e.rig.attack?.(); e.atkSeq++;
    if (!target) return;
    switch (atk.type) {
      case 'melee': {
        if (dist > atk.range + 0.8) return;
        ctx.audio?.play('robot_melee', { position: e.position });
        if (atk.splashRadius) {
          ctx.projectiles.explode(e.position.clone().addScaledVector(_dir.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)), 1.5), atk.splashRadius, atk.damage * e.dmgScale, { team: 'enemy', color: 0xc0a080 });
        } else target.takeDamage(atk.damage * e.dmgScale, { type: 'ballistic', source: 'enemy', attacker: e, point: e.position.clone() });
        if (atk.lunge) { e.pathDist += 0.5; }
        break;
      }
      case 'explode': {
        ctx.projectiles.explode(e.position.clone().setY(0.6), atk.splashRadius, atk.damage * e.dmgScale, { team: 'enemy' });
        this._kill(e, { source: 'self' }, false);
        break;
      }
      case 'beam': {
        if (e.laser) e.laser.visible = false;
        const from = this._muzzle(e);
        const to = ctx.targets.aimPoint(target, _w).clone();
        // the gate shield soaks the shot (the player moved behind it during the windup)
        const gate = ctx.chokepoints?.shieldBlock(from, to, _gp);
        if (gate) {
          ctx.effects.beam(from, _gp, { color: atk.color, duration: 0.2, width: 3 });
          ctx.effects.sparks?.(_gp, 10, 0x60c0ff);
          ctx.audio?.play('shield_hit', { position: _gp });
          ctx.chokepoints.damageGate(gate.index, atk.damage * e.dmgScale * 0.5, { type: 'energy', source: 'enemy', attacker: e, point: _gp.clone() });
          return;
        }
        if (target.kind === 'player' && !this._los(e, target)) { ctx.effects.beam(from, to, { color: atk.color, duration: 0.15, width: 2 }); return; }
        ctx.effects.beam(from, to, { color: atk.color, duration: 0.2, width: 3 });
        ctx.audio?.play('robot_laser', { position: e.position });
        target.takeDamage(atk.damage * e.dmgScale, { type: 'energy', source: 'enemy', attacker: e, point: from });
        break;
      }
      case 'mortar': {
        const from = this._muzzle(e);
        const to = ctx.targets.aimPoint(target, _w).clone().setY(0);
        to.x += rand(-2, 2); to.z += rand(-2, 2);
        const flight = clamp(from.distanceTo(to) / atk.projectileSpeed * 1.4, 1.2, 4);
        const g = 16;
        const vel = new THREE.Vector3((to.x - from.x) / flight, (to.y - from.y + 0.5 * g * flight * flight) / flight, (to.z - from.z) / flight);
        ctx.projectiles.spawn({ team: 'enemy', position: from, velocity: vel, gravity: g, damage: 0, splashRadius: atk.splashRadius, splashDamage: atk.damage * e.dmgScale, type: 'explosive', visual: 'mortar', color: atk.color, life: flight + 1 });
        ctx.audio?.play('robot_cannon', { position: e.position });
        break;
      }
      case 'projectile':
      default: {
        e.burstLeft = (atk.burst || 1) - 1; e.burstT = atk.burstGap || 0.1;
        this._shoot(e, target);
      }
    }
  }

  _muzzle(e) {
    const m = e.rig.muzzles?.[0];
    if (m) { e.rig.root.updateMatrixWorld(true); return m.getWorldPosition(new THREE.Vector3()); }
    return e.position.clone().setY(e.position.y + e.height * 0.7);
  }

  _shoot(e, target) {
    const ctx = this.ctx, atk = e.def.attack;
    if (!target || !target.alive) { e.burstLeft = 0; return; }
    const from = this._muzzle(e);
    const to = ctx.targets.aimPoint(target, _w);
    // lead the player a little
    if (target.kind === 'player') to.addScaledVector(target.velocity || ctx.player.velocity, Math.min(0.5, from.distanceTo(to) / atk.projectileSpeed) * 0.5);
    const dir = _dir.subVectors(to, from).normalize();
    dir.x += rand(-1, 1) * (atk.spread || 0); dir.y += rand(-1, 1) * (atk.spread || 0) * 0.5; dir.z += rand(-1, 1) * (atk.spread || 0);
    dir.normalize();
    ctx.projectiles.spawn({
      team: 'enemy', position: from, velocity: dir.clone().multiplyScalar(atk.projectileSpeed), damage: atk.damage * e.dmgScale,
      splashRadius: atk.splashRadius || 0, splashDamage: atk.damage * e.dmgScale, type: atk.splashRadius ? 'explosive' : 'energy',
      visual: atk.visual || 'bolt', color: atk.color, life: 3, radius: 0.12,
    });
    ctx.effects.muzzleFlash(from, dir, { scale: atk.visual === 'shell' ? 3 : 0.8, color: atk.color });
    ctx.audio?.play(atk.visual === 'shell' ? 'robot_cannon' : e.def.id === 'gunner' ? 'robot_minigun' : 'robot_laser', { position: from, volume: 0.6 });
  }

  _drawLaser(e, target, t) {
    const ctx = this.ctx;
    if (!e.laser) {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]);
      e.laser = new THREE.Line(g, new THREE.LineBasicMaterial({ color: new THREE.Color(e.def.attack.color).multiplyScalar(3), transparent: true, toneMapped: false }));
      e.laser.frustumCulled = false;
      ctx.scene.add(e.laser);
    }
    const from = this._muzzle(e), to = ctx.targets.aimPoint(target, _w);
    if (ctx.chokepoints?.shieldBlock(from, to, _gp)) to.copy(_gp);   // the telegraph stops on the gate shield
    const pos = e.laser.geometry.attributes.position;
    pos.setXYZ(0, from.x, from.y, from.z); pos.setXYZ(1, to.x, to.y, to.z); pos.needsUpdate = true;
    e.laser.material.opacity = 0.3 + t * 0.7 * (Math.sin(t * 40) * 0.3 + 0.7);
    e.laser.visible = true;
  }

  _sync(e, dt) {
    const a = e.anim;
    a.hitFlash = e.hitFlash; a.cloak = e.cloak;
    e.rig.root.position.copy(e.position);
    e.rig.root.rotation.y = e.yaw;
    if (e.loop) {
      e.loop.setPosition(e.position);
      if (e.typeId === 'tank') { const pt = 0.75 + Math.min(1, a.speed / 2) * 0.35; if (Math.abs(pt - (e.loopPitchNow || 0)) > 0.03) { e.loopPitchNow = pt; e.loop.setPitch(pt); } }
    }
    e.rig.update(dt, a);
    // hit spheres are resolved lazily (hitCentersOf) — only robots a ray/shot actually
    // reaches pay for a matrix update; the renderer updates the rest once per frame anyway
    e.hitDirty = true;
  }

  /** World centres of e's hitboxes for this frame's pose (computed on demand). */
  hitCentersOf(e) {
    if (e.hitDirty !== false) {
      e.hitDirty = false;
      e.rig.root.updateMatrixWorld(true);
      for (let i = 0; i < e.rig.hitboxes.length; i++) {
        const hb = e.rig.hitboxes[i];
        e.hitCenters[i].copy(hb.offset);
        hb.node.localToWorld(e.hitCenters[i]);
      }
    }
    return e.hitCenters;
  }

  // ================================================================ co-op
  // Host: compact per-robot snapshot rows (src/net/NetHost.js streams them ~15 Hz).
  // [id, typeIdx, x, y, z, yaw, state, hp, maxHp, shield01, cloak, aimYaw, aimPitch, attackT, speed, atkSeq, flinchSeq, flags, lx, ly, lz]
  // flags: 1 boss, 2 laser telegraph visible (lx,ly,lz = laser end point), 4 stunned
  netSnapshot() {
    const out = [];
    for (const e of this.list) {
      const a = e.anim, laser = e.laser?.visible ? e.laser.geometry.attributes.position : null;
      out.push([e.id, ENEMY_IDS.indexOf(e.typeId), q2(e.position.x), q2(e.position.y), q2(e.position.z), q2(e.yaw), Math.max(0, NET_STATES.indexOf(a.state)),
        Math.ceil(e.hp), Math.round(e.maxHp), e.shieldMax ? q2(e.shieldHp / e.shieldMax) : 0, q2(e.cloak), q2(a.aimYaw), q2(a.aimPitch), q2(a.attackT || 0), q2(a.speed || 0),
        e.atkSeq, e.flinchSeq, (e.isBoss ? 1 : 0) | (laser ? 2 : 0) | (e.stunTimer > 0 ? 4 : 0),
        laser ? q2(laser.getX(1)) : 0, laser ? q2(laser.getY(1)) : 0, laser ? q2(laser.getZ(1)) : 0]);
    }
    return out;
  }

  /** Client: apply a host snapshot (tm = host clock seconds). */
  netApply(rows, tm) {
    if (!this.puppet || !Array.isArray(rows)) return;
    const seen = this._seen; seen.clear();
    for (const r of rows) {
      if (!Array.isArray(r) || r.length < 18) continue;
      const id = r[0];
      seen.add(id);
      let e = this.byId.get(id);
      if (!e) {
        const typeId = ENEMY_IDS[r[1]];
        if (!typeId) continue;
        e = this.spawn(typeId, { netId: id, pathDist: 0, lateral: 0, isBoss: !!(r[17] & 1) });
        if (!e) continue;
        e.net = { hist: [], atkSeq: r[15], flinchSeq: r[16], laser: false, lx: 0, ly: 0, lz: 0 };
        e.position.set(nz(r[2]), nz(r[3]), nz(r[4])); e.yaw = nz(r[5]);
        e.hp = nz(r[7], e.hp);
        e.rig.root.position.copy(e.position);
      }
      const n = e.net;
      n.hist.push({ t: tm, x: nz(r[2]), y: nz(r[3]), z: nz(r[4]), yaw: nz(r[5]) });
      if (n.hist.length > 8) n.hist.shift();
      const hp = nz(r[7], e.hp);
      if (hp < e.hp - 0.5) e.hitFlash = Math.max(e.hitFlash, 0.6);
      e.hp = hp; e.maxHp = Math.max(1, nz(r[8], e.maxHp));
      e.shieldHp = (e.shieldMax || 1) * nz(r[9]);
      if (e.shieldMax) e.rig.setShield?.(nz(r[9]));
      e.cloak = nz(r[10]);
      e.state = NET_STATES[r[6]] || 'walk';
      n.state = e.state; n.aimYaw = nz(r[11]); n.aimPitch = nz(r[12]); n.attackT = nz(r[13]); n.speed = nz(r[14]);
      if (r[15] !== n.atkSeq) { n.atkSeq = r[15]; e.rig.attack?.(); }
      if (r[16] !== n.flinchSeq) { n.flinchSeq = r[16]; e.rig.flinch?.(_v.set(0, 0, -1)); }
      n.laser = !!(r[17] & 2); n.lx = nz(r[18]); n.ly = nz(r[19]); n.lz = nz(r[20]);
      e.stunTimer = r[17] & 4 ? 1 : 0;
      if (e.isBoss) this.bossAlive = e;
    }
    for (const e of [...this.list]) if (!seen.has(e.id)) this.netKill(e.id, null);
  }

  /** Client: host says this robot died. */
  netKill(id, dir) {
    const e = this.byId.get(id);
    if (!e || !e.alive) return;
    e.alive = false; e.hp = 0;
    this._stopLoop(e);
    const i = this.list.indexOf(e); if (i >= 0) this.list.splice(i, 1);
    this.byId.delete(id);
    if (e.laser) e.laser.visible = false;
    e.rig.die(dir || _v.set(Math.sin(e.yaw + Math.PI), 0, Math.cos(e.yaw + Math.PI)));
    this.dying.push(e);
    if (this.bossAlive === e) this.bossAlive = null;
    this.ctx.effects.sparks(_v.copy(e.position).setY(e.position.y + e.height * 0.6), 10, 0xffa040);
  }

  _updatePuppets(dt) {
    const ctx = this.ctx, rt = ctx.net.renderTime?.() ?? 0;
    for (const e of this.list) {
      const n = e.net, a = e.anim;
      a.time += dt;
      e.hitFlash = Math.max(0, e.hitFlash - dt * 5);
      if (n && n.hist.length) {
        const h = n.hist;
        let p0 = h[0], p1 = h[h.length - 1];
        for (let i = h.length - 1; i > 0; i--) { if (h[i - 1].t <= rt) { p0 = h[i - 1]; p1 = h[i]; break; } }
        const span = p1.t - p0.t;
        const k = span > 1e-4 ? clamp((rt - p0.t) / span, 0, 1.15) : 1;
        _m.set(p0.x + (p1.x - p0.x) * k, p0.y + (p1.y - p0.y) * k, p0.z + (p1.z - p0.z) * k);
        e.velocity.subVectors(_m, e.position).divideScalar(Math.max(dt, 1e-4));
        e.position.copy(_m);
        let dy = p1.yaw - p0.yaw; dy = Math.atan2(Math.sin(dy), Math.cos(dy));
        e.yaw = p0.yaw + dy * k;
        a.state = n.state || 'walk'; a.speed = n.speed || 0; a.moving = a.speed > 0.2;
        a.aimYaw = n.aimYaw || 0; a.aimPitch = n.aimPitch || 0; a.attackT = n.attackT || 0;
        a.stunned = a.state === 'stunned';
        if (n.laser) this._drawLaserTo(e, _w.set(n.lx, n.ly, n.lz), a.attackT);
        else if (e.laser) e.laser.visible = false;
      }
      if (e.def.cloak) { this._cloakSound(e); }
      if (a.moving && !e.flying && !e.stepHook && this.stepTimer <= 0 && e.position.distanceTo(ctx.player.position) < 25) {
        this.stepTimer = 0.12;
        ctx.audio?.play(e.def.height > 2.5 ? 'robot_step_heavy' : 'robot_step', { position: e.position, volume: 0.6 });
      }
      if (a.stunned && Math.random() < dt * 4) ctx.effects.sparks(_v.copy(e.position).setY(e.position.y + e.height * 0.7), 2, 0x9a7bff);
      this._sync(e, dt);
    }
  }

  /** Client hit on a puppet: local feedback now, real damage on the host. */
  _puppetDamage(e, amount, info) {
    const ctx = this.ctx, def = e.def;
    ctx.net.queueDamage?.(e, amount, info);
    const own = info.source === 'player' || info.source === 'player_safe';
    if (info.part === 'shield' && e.shieldHp > 0) {
      ctx.effects.sparks(info.point || e.position, 4, 0x9ad0ff);
      ctx.audio?.play('hit_armor', { position: e.position });
      if (own) ctx.events.emit('hit:marker', { headshot: false, kill: false, crit: false, armor: true });
      return -1;
    }
    let dmg = amount;
    if (info.type === 'ballistic') dmg *= 1 - Math.max(0, def.armor - (info.armorPierce || 0));
    if (def.weakSpot && info.part === def.weakSpot.part) dmg *= def.weakSpot.mult;
    const wasAlive = e.hp > 0;
    e.hp -= dmg;
    e.hitFlash = 1;
    const headshot = !!info.headshot || info.part === 'head';
    ctx.events.emit('enemy:damaged', { enemy: e, amount: dmg, headshot, crit: !!info.crit, point: info.point, type: info.type, source: info.source });
    if (info.point && !info.splash) ctx.effects.damageNumber(info.point, dmg, { crit: info.crit, headshot });
    else if (info.splash) ctx.effects.damageNumber(_v.copy(e.position).setY(e.position.y + e.height), dmg, {});
    if (own) {
      const kill = wasAlive && e.hp <= 0;
      ctx.events.emit('hit:marker', { headshot, kill, crit: !!info.crit });
      ctx.audio?.play(kill ? 'kill_confirm' : headshot ? 'hit_head' : def.armor > 0.3 && info.type === 'ballistic' ? 'hit_armor' : 'hit_metal');
    }
    return dmg;
  }

  _drawLaserTo(e, to, t) {
    if (!e.laser) {
      const g = new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(), new THREE.Vector3(0, 0, 1)]);
      e.laser = new THREE.Line(g, new THREE.LineBasicMaterial({ color: new THREE.Color(e.def.attack.color || 0xff2020).multiplyScalar(3), transparent: true, toneMapped: false }));
      e.laser.frustumCulled = false;
      this.ctx.scene.add(e.laser);
    }
    const from = this._muzzle(e);
    const pos = e.laser.geometry.attributes.position;
    pos.setXYZ(0, from.x, from.y, from.z); pos.setXYZ(1, to.x, to.y, to.z); pos.needsUpdate = true;
    e.laser.material.opacity = 0.3 + t * 0.7 * (Math.sin(t * 40) * 0.3 + 0.7);
    e.laser.visible = true;
  }

  dispose() {
    for (const e of [...this.list, ...this.dying]) { this._stopLoop(e, 0.1); e.rig.dispose(); if (e.laser) { this.ctx.scene.remove(e.laser); e.laser.geometry.dispose(); } }
    this.ctx.scene.remove(this.group);
    this.list = []; this.dying = []; this.byId.clear();
  }
}
