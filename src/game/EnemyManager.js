// Robot spawning, AI, hit detection and damage. Contract: ARCHITECTURE.md.
import * as THREE from 'three';
import { ENEMIES } from '../data/enemies.js';
import { BALANCE } from '../data/balance.js';
import { createRobot } from '../models/robots.js';
import { raySphere, rand, clamp, chance, dampAngle } from '../core/utils.js';

let NEXT_ID = 1;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _aim = new THREE.Vector3(), _dir = new THREE.Vector3(), _m = new THREE.Vector3();
const _s = { pos: new THREE.Vector3(), dir: new THREE.Vector3(), right: new THREE.Vector3(), width: 0 };

export class EnemyManager {
  constructor(ctx) {
    this.ctx = ctx;
    this.list = [];
    this.dying = [];
    this.group = new THREE.Group();
    ctx.scene.add(this.group);
    this.bossAlive = null;
    this.stepTimer = 0;
  }
  count() { return this.list.length; }

  spawn(typeId, opts = {}) {
    const ctx = this.ctx, def = ENEMIES[typeId];
    if (!def) { console.warn('[enemies] unknown type', typeId); return null; }
    const round = ctx.waves?.round || 1;
    const hpScale = BALANCE.enemyHpScale(round, ctx.difficulty) * (def.boss ? 1 + (round / 30) : 1);
    const rig = createRobot(typeId);
    const world = ctx.world;
    const pathDist = opts.pathDist ?? rand(0, 4);
    const w = world.lane.widthAt(pathDist);
    const lateral = opts.lateral ?? rand(-1, 1) * Math.max(0, w / 2 - def.radius - 1);
    const e = {
      id: NEXT_ID++, typeId, def, rig, position: new THREE.Vector3(), velocity: new THREE.Vector3(), yaw: 0,
      hp: def.hp * hpScale, maxHp: def.hp * hpScale, alive: true, pathDist, lateral, state: 'walk',
      target: null, stunTimer: 0, flying: !!def.flying, radius: def.radius, height: def.height,
      shieldHp: def.shield ? def.shield.hp * hpScale : 0, shieldMax: def.shield ? def.shield.hp * hpScale : 0, shieldRegenT: 0,
      isBoss: !!def.boss, cloak: def.cloak ? 1 : 0, revealT: 0,
      cooldown: rand(0.5, 1.5), windup: 0, burstLeft: 0, burstT: 0, attackKind: null, secondaryCd: 4, summonCd: def.summon?.cooldown || 0,
      dmgScale: BALANCE.enemyDamageScale(round, ctx.difficulty), hitFlash: 0, anim: { state: 'walk', speed: 0, moving: true, attackT: 0, aimYaw: 0, aimPitch: 0, hitFlash: 0, cloak: 0, stunned: false, time: rand(0, 10) },
      hitCenters: rig.hitboxes.map(() => new THREE.Vector3()), laser: null, strafe: rand(-1, 1),
    };
    world.lane.pointAt(pathDist, lateral, e.position);
    if (e.flying) e.position.y = def.hoverHeight;
    rig.root.position.copy(e.position);
    this.group.add(rig.root);
    this.list.push(e);
    if (e.isBoss) { this.bossAlive = e; ctx.audio?.play('boss_roar'); }
    ctx.events.emit('enemy:spawned', { enemy: e });
    return e;
  }

  query(center, radius) {
    const out = [];
    for (const e of this.list) if (e.position.distanceTo(center) - e.radius <= radius) out.push(e);
    return out;
  }
  stun(center, radius, duration) {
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
      for (let i = 0; i < e.rig.hitboxes.length; i++) {
        const hb = e.rig.hitboxes[i];
        if (hb.part === 'shield' && e.shieldHp <= 0) continue;
        const t = raySphere(origin, dir, e.hitCenters[i], hb.radius + padding);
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
    if (info.type === 'ballistic') dmg *= 1 - Math.max(0, def.armor - (info.armorPierce || 0));
    if (def.weakSpot && info.part === def.weakSpot.part) dmg *= def.weakSpot.mult;
    if (e.stunTimer > 0) dmg *= 1.15;
    e.hp -= dmg;
    e.hitFlash = 1;
    if (def.cloak) e.revealT = def.cloak.revealOnHit;
    if (dmg > e.maxHp * 0.08 && !e.isBoss) e.rig.flinch?.(_v.set(0, 0, -1));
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

  _kill(e, info, headshot) {
    const ctx = this.ctx, def = e.def;
    e.alive = false; e.hp = 0;
    this.list.splice(this.list.indexOf(e), 1);
    if (e.laser) { e.laser.visible = false; }
    e.rig.die(info.dir || _v.set(0, 0, 1));
    this.dying.push(e);
    if (this.bossAlive === e) this.bossAlive = null;
    ctx.audio?.play(def.height > 2.5 ? 'robot_death_big' : 'robot_death', { position: e.position });
    ctx.effects.sparks(_v.copy(e.position).setY(e.position.y + e.height * 0.6), 10, 0xffa040);
    ctx.events.emit('enemy:killed', { enemy: e, def, position: e.position.clone(), headshot, source: info.source });
    if (def.deathExplosion) ctx.projectiles.explode(e.position.clone().setY(0.5), def.deathExplosion.radius, def.deathExplosion.damage, { team: 'player', source: 'player_safe' });
    const s = ctx.mods.stats;
    if (s.deathBlastChance && chance(s.deathBlastChance)) ctx.projectiles.explode(e.position.clone().setY(0.6), 3, 60 * s.damageMult, { team: 'player', source: 'player_safe' });
    if (def.boss) ctx.events.emit('announce', { title: `${def.name} destroyed`, kind: 'good' });
  }

  _pickTarget(e, blocker) {
    const ctx = this.ctx, def = e.def;
    if (def.targets === 'none') return null;
    const player = ctx.player;
    const playerBehindBlocker = blocker && !e.flying && ctx.world.lane.project(player.position, e.pathDist).dist > blocker.pathDist + 1;
    if (def.targets === 'player') {
      if (player.alive && !playerBehindBlocker && e.position.distanceTo(player.position) < def.aggroRange) return player.target;
      return blocker || null;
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

  update(dt) {
    const ctx = this.ctx, lane = ctx.world.lane;
    this.stepTimer -= dt;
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
      const pd = e.position.distanceTo(ctx.player.position);
      const vis = e.revealT > 0 || pd < def.cloak.revealRange || e.windup > 0;
      e.cloak += ((vis ? 0 : 1) - e.cloak) * Math.min(1, dt * 4);
    }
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
    const speed = def.speed * (e.windup > 0 || e.burstLeft > 0 ? 0.15 : 1);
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
      if (ally) { wantDist = ally.pathDist - 3; wantLat = ally.lateral; }
    }
    const dd = clamp(wantDist - e.pathDist, -speed * dt, speed * dt);
    e.pathDist += Math.abs(wantDist - e.pathDist) > 0.05 ? dd : 0;
    const w = lane.widthAt(e.pathDist);
    const latMax = Math.max(0, w / 2 - e.radius - 0.3);
    e.lateral += clamp(wantLat - e.lateral, -speed * 0.6 * dt, speed * 0.6 * dt);
    e.lateral = clamp(e.lateral, -latMax, latMax);
    if (Math.random() < dt * 0.3) e.strafe = rand(-1, 1);
    e.pathDist = clamp(e.pathDist, 0, lane.length - 1);
    const prev = _m.copy(e.position);
    lane.pointAt(e.pathDist, e.lateral, e.position);
    e.position.y = e.flying ? def.hoverHeight + Math.sin(a.time * 1.5 + e.id) * 0.4 : 0;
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
      if (e.summonCd <= 0) { e.summonCd = def.summon.cooldown; for (let i = 0; i < def.summon.count; i++) { const s = this.spawn(def.summon.type, { pathDist: e.pathDist, lateral: e.lateral + rand(-3, 3) }); if (s) s.position.y = def.hoverHeight; } }
    }
    if (def.secondary) {
      e.secondaryCd -= dt;
      if (e.secondaryCd <= 0 && target && distToTarget < def.secondary.range) {
        e.secondaryCd = def.secondary.cooldown;
        e.rig.attack?.();
        ctx.projectiles.explode(_v.copy(e.position).addScaledVector(_dir.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)), 3), def.secondary.splashRadius, def.secondary.damage * e.dmgScale, { team: 'enemy', color: 0xffa040 });
        ctx.effects.shake(0.5, 0.4);
      }
    }
    // footsteps (rate-limited, nearby only)
    if (a.moving && !e.flying && this.stepTimer <= 0 && e.position.distanceTo(ctx.player.position) < 25) {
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
    if (['projectile', 'beam', 'mortar'].includes(atk.type) && target.kind === 'player' && !this._los(e, target)) return;
    e.windup = atk.windup || 0.01;
    if (atk.type === 'beam') ctx.audio?.play('sniper_charge', { position: e.position });
    if (atk.type === 'explode') ctx.audio?.play('robot_alert', { position: e.position });
  }

  _los(e, target) {
    const ctx = this.ctx;
    const from = _v.copy(e.position); from.y += e.height * 0.8;
    const to = ctx.targets.aimPoint(target, _w);
    const dir = _dir.subVectors(to, from); const len = dir.length(); dir.divideScalar(len || 1);
    const hit = ctx.world.raycast(from, dir, len - 0.5);
    return !hit;
  }

  _release(e, target, dist) {
    const ctx = this.ctx, def = e.def, atk = def.attack;
    e.cooldown = atk.cooldown || 1;
    e.rig.attack?.();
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
    if (target.kind === 'player') to.addScaledVector(ctx.player.velocity, Math.min(0.5, from.distanceTo(to) / atk.projectileSpeed) * 0.5);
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
    e.rig.update(dt, a);
    e.rig.root.updateMatrixWorld(true);
    for (let i = 0; i < e.rig.hitboxes.length; i++) {
      const hb = e.rig.hitboxes[i];
      e.hitCenters[i].copy(hb.offset);
      hb.node.localToWorld(e.hitCenters[i]);
    }
  }

  dispose() {
    for (const e of [...this.list, ...this.dying]) { e.rig.dispose(); if (e.laser) { this.ctx.scene.remove(e.laser); e.laser.geometry.dispose(); } }
    this.ctx.scene.remove(this.group);
    this.list = []; this.dying = [];
  }
}
