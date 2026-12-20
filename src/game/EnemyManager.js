// Robot spawning, AI, hit detection and damage. Contract: ARCHITECTURE.md.
// Expansion abilities (leap, burrow, climb, charge, blink, domes, auras, jamming, smoke, decoys,
// channelled flame/sweep/hack/pull, emp, chain arcs, bombs, acid pools...) live in ./enemyAbilities.js
// (mixed into this class) and are driven entirely by the ENEMIES data; overlays in ./enemyFx.js.
import * as THREE from 'three';
import { ENEMIES, ENEMY_IDS } from '../data/enemies.js';
import { BALANCE } from '../data/balance.js';
import { createRobot } from '../models/robots.js';
import { raySphere, rand, clamp, chance, dampAngle } from '../core/utils.js';
import { AbilityMethods, NET_MODES, smooth } from './enemyAbilities.js';
import { EnemyFx } from './enemyFx.js';
import { BossMethods, BOSS_MOVES, BOSS_STAGES } from './bossBrain.js';
import { BossFx } from './bossFx.js';

let NEXT_ID = 1;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _aim = new THREE.Vector3(), _dir = new THREE.Vector3(), _m = new THREE.Vector3();
const _gp = new THREE.Vector3();   // gate-shield crossing point
const _s = { pos: new THREE.Vector3(), dir: new THREE.Vector3(), right: new THREE.Vector3(), width: 0 };
const _p1 = new THREE.Vector3(), _p2 = new THREE.Vector3(), _fl = new THREE.Vector3(), _q = new THREE.Quaternion(), _qi = new THREE.Quaternion();
const _frustum = new THREE.Frustum(), _pm = new THREE.Matrix4(), _sph = new THREE.Sphere();
// engine / rotor loops per robot type: [sound, volume, pitch]
const LOOP_SOUNDS = {
  drone: ['drone_buzz', 0.7, 1.05], mender: ['drone_buzz', 0.55, 0.8], overseer: ['drone_buzz', 1.4, 0.45], tank: ['tank_engine', 1, 1],
  kamikaze: ['drone_buzz', 0.6, 1.3], gnat: ['drone_buzz', 0.35, 1.6], zeppelin: ['drone_buzz', 1.2, 0.35], breacher: ['tank_engine', 0.9, 1.2], dreadnought: ['tank_engine', 1.3, 0.6],
};
// co-op snapshot encoding (see src/net/): anim states by index
const NET_STATES = ['idle', 'walk', 'attack', 'windup', 'stunned', 'dead'];
const CHANNELS = new Set(['flame', 'sweep', 'hack', 'pull']);
// the base roster keeps its original behaviour where expansion rules would change it
const ORIGINAL = new Set(['scrapper', 'skitter', 'ranger', 'bomber', 'shieldbearer', 'gunner', 'sniper', 'mender', 'drone', 'brute', 'stalker', 'howler', 'tank', 'titan', 'overseer']);
const LOS_TYPES = new Set(['projectile', 'beam', 'mortar', 'sweep', 'pull', 'arc']);
const q2 = (v) => Math.round(v * 100) / 100;
const nz = (v, d = 0) => (typeof v === 'number' && Number.isFinite(v) ? v : d);
// animation LOD: rigs this far from the camera (or off screen) update every 2nd / 4th / 6th frame
const LOD_NEAR2 = 55 * 55, LOD_FAR2 = 100 * 100, SHADOW_FAR2 = 45 * 45, DECAL_FAR2 = 30 * 30;
// corpse bounds: dying robots past this count / age (game seconds) are disposed at once
const MAX_CORPSES = 120, CORPSE_MAX_AGE = 30;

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
    this.zones = [];          // fire / acid / smoke areas
    this.jammers = []; this.domes = [];
    this.fx = new EnemyFx(ctx, this.group);
    this.bfx = new BossFx(ctx, this.group);   // boss telegraphs, generator links, shield shells
    this.bosses = [];                          // alive bosses (double-boss rounds); bossAlive = bosses[0]
    this.frame = 0;
    this.seenTypes = new Set();
    this._arcT = 0;
  }
  count() { return this.list.length; }

  spawn(typeId, opts = {}) {
    const ctx = this.ctx, def = ENEMIES[typeId];
    if (!def) { console.warn('[enemies] unknown type', typeId); return null; }
    if (this.puppet && opts.netId == null) return null; // co-op client: only the host spawns robots
    const round = ctx.waves?.round || 1;
    // bosses: extra toughness only after the first boss round (r10 x1, r20 x1.33, r30 x1.67); bosses, mini-bosses and their
    // generators also scale with the squad size (co-op: BALANCE.playerMult, 2p 1.3x ... 4p 1.9x)
    const squad = (def.boss || opts.isBoss || def.tether) ? BALANCE.playerMult(ctx.net?.playerCount || 1) : 1;
    const hpScale = BALANCE.enemyHpScale(round, ctx.difficulty) * (def.boss || def.tether ? 1 + Math.max(0, round - 10) / 30 : 1) * squad;
    // a mini-boss on its guaranteed debut round (before it joins the regular pool) is a lighter version
    const early = opts.isBoss && def.miniBossRound && round < def.minRound ? 0.6 : 1;
    const rig = createRobot(typeId);
    const world = ctx.world;
    const pathDist = opts.pathDist ?? rand(0, 4);
    const w = world.lane.widthAt(pathDist);
    const lateral = opts.lateral ?? rand(-1, 1) * Math.max(0, w / 2 - def.radius - 1);
    const holo = opts.holo || null;
    const e = {
      id: opts.netId ?? NEXT_ID++, typeId, def, rig, position: new THREE.Vector3(), velocity: new THREE.Vector3(), yaw: opts.yaw ?? 0,
      hp: def.hp * hpScale * early, maxHp: def.hp * hpScale * early, alive: true, pathDist, lateral, state: 'walk',
      target: null, stunTimer: 0, flying: !!def.flying, radius: def.radius, height: def.height,
      shieldHp: def.shield ? def.shield.hp * hpScale * early : 0, shieldMax: def.shield ? def.shield.hp * hpScale * early : 0, shieldRegenT: 0,
      isBoss: !!def.boss || !!opts.isBoss, cloak: def.cloak ? 1 : 0, cloakLook: def.cloak ? 1 : 0, revealT: 0,
      cooldown: rand(0.5, 1.5), windup: 0, burstLeft: 0, burstT: 0, attackKind: null, secondaryCd: def.secondary ? rand(3, 5) : 4, summonCd: def.summon ? def.summon.cooldown * rand(0.4, 0.8) : 0,
      dmgScale: BALANCE.enemyDamageScale(round, ctx.difficulty), hitFlash: 0,
      anim: { state: 'walk', speed: 0, moving: true, attackT: 0, aimYaw: 0, aimPitch: 0, hitFlash: 0, cloak: 0, stunned: false, time: rand(0, 10), mode: '', modeT: 0 },
      hitCenters: rig.hitboxes.map(() => new THREE.Vector3()), laser: null, strafe: rand(-1, 1),
      atkSeq: 0, flinchSeq: 0, net: null,
      // expansion state
      mode: '', md: {}, modeT: 0, untargetable: false, hide: 0,
      leapCd: def.leap ? rand(0.5, 2) : 0, chargeCd: def.charge ? rand(1, 3) : 0, burrowCd: 0, blinkCd: def.blink ? rand(1, 2) : 0,
      smokeCd: def.smoke ? rand(1, 3) : 0, holoCd: def.holo ? rand(2, 4) : 0,
      channelT: 0, chTarget: null, buffSpd: 0, buffDmg: 0, buffArmor: 0, buffColor: 0, protector: null,
      bubbleHp: def.bubble ? def.bubble.hp * hpScale : 0, bubbleMax: def.bubble ? def.bubble.hp * hpScale : 0, bubbleRegenT: 0,
      lifeT: holo ? holo.def.holo.life : def.lifetime || 0, holo: !!holo, ownerId: opts.owner?.id || 0, sinceHit: 99,
      upX: 0, upZ: 0, climbY: 0, climbSide: 0, animAcc: 0, lodShadow: true, lodDecal: true,
    };
    if (def.kit && !holo) this._bossInit(e);
    if (def.hatch) e.hatchT = def.hatch.after;
    if (holo) { e.hp = e.maxHp = holo.def.holo.hp * Math.sqrt(hpScale); e.shieldHp = e.shieldMax = 0; e.bubbleHp = e.bubbleMax = 0; rig.setShield?.(0); this.fx.makeHolo(rig); }
    if (def.climb) e.climbSide = lateral === 0 ? (Math.random() < 0.5 ? -1 : 1) : Math.sign(lateral);
    world.lane.pointAt(pathDist, lateral, e.position);
    if (e.flying) e.position.y = def.hoverHeight;
    rig.root.position.copy(e.position);
    this.group.add(rig.root);
    // meshes for the distance LOD (shadows / decals)
    e.meshes = []; e.decals = [];
    rig.root.traverse((o) => { if (o.isMesh) { (o.name === 'm_decal' ? e.decals : e.meshes).push(o); } });
    // heavy rigs report footfalls / slams / crash impacts (camera shake + thuds)
    if ('onStep' in rig) { e.stepHook = true; rig.onStep = (i, heavy) => this._onRigStep(e, i, heavy); }
    const ls = LOOP_SOUNDS[typeId];
    if (ls && ctx.audio?.loop && !holo) { e.loop = ctx.audio.loop(ls[0], { volume: ls[1], pitch: ls[2] * rand(0.94, 1.08), position: e.position }); e.loopPitch = ls[2]; }
    this.list.push(e);
    this.byId.set(e.id, e);
    if (e.isBoss && !holo) { this.bosses.push(e); this.bossAlive = this.bosses[0]; ctx.audio?.play('boss_roar'); }
    if (holo) ctx.audio?.play('robot_holo', { position: e.position, volume: 0.6 });
    // first sighting of a type this run: tell the squad what it does
    if (!this.puppet && !holo && !def.summonOnly && !this.seenTypes.has(typeId)) {
      this.seenTypes.add(typeId);
      if (def.minRound > 1 && ENEMY_IDS.indexOf(typeId) >= 15) ctx.events.emit('notify', { text: `New robot: ${def.name} (${def.role}) — ${def.desc}`, kind: 'warn', duration: 5, team: true });
    }
    ctx.events.emit('enemy:spawned', { enemy: e });
    return e;
  }

  query(center, radius) {
    const out = [];
    for (const e of this.list) if (!e.untargetable && e.position.distanceTo(center) - e.radius <= radius) out.push(e);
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
    if (!e.alive) return;
    if (this.puppet) { this.ctx.net?.queueStatus?.(e, kind, amount, dur); return; } // co-op client: the host applies it
    if (kind === 'slow') { if (e.isBoss) amount *= 0.4; if (!(e.slowT > 0) || amount >= e.slowAmt) e.slowAmt = amount; e.slowT = Math.max(e.slowT || 0, dur); }
    else if (kind === 'vuln') { if (!(e.vulnT > 0) || amount >= e.vulnAmt) e.vulnAmt = amount; e.vulnT = Math.max(e.vulnT || 0, dur); }
    else if (kind === 'shred') { if (!(e.shredT > 0) || amount >= e.shredAmt) e.shredAmt = amount; e.shredT = Math.max(e.shredT || 0, dur); }
  }
  stun(center, radius, duration) {
    if (this.puppet) return;
    for (const e of this.query(center, radius)) {
      e.stunTimer = Math.max(e.stunTimer, duration * (e.isBoss ? 0.3 : 1)); e.windup = 0; e.burstLeft = 0;
      if (e.channelT > 0) this._endChannel(e);
      if (e.mode === 'chargeup' || e.mode === 'charge') { e.mode = ''; e.chargeCd = Math.max(e.chargeCd, 2); }
    }
  }

  raycast(origin, dir, maxDist, { ignore = null, padding = 0 } = {}) {
    let best = null;
    for (const e of this.list) {
      if (e.untargetable || ignore?.has(e)) continue;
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
    // energy domes are solid to shots fired from outside them
    for (const e of this.list) {
      if (!e.def.bubble || !(e.bubbleHp > 0) || e.holo || ignore?.has(e)) continue;
      const R = e.def.bubble.radius;
      _v.set(e.position.x, Math.max(0, e.position.y) - 0.2, e.position.z);
      if (origin.distanceToSquared(_v) < R * R) continue;
      const t = raySphere(origin, dir, _v, R);
      if (t >= 0 && t <= maxDist && (!best || t < best.distance)) {
        const pt = origin.clone().addScaledVector(dir, t);
        if (pt.y >= -0.1) best = { enemy: e, distance: t, part: 'bubble', point: pt };
      }
    }
    return best;
  }

  /** Returns damage dealt, or -1 if absorbed by a shield / dome (stops piercing). */
  damage(e, amount, info = {}) {
    const ctx = this.ctx, def = e.def;
    if (!e.alive || amount <= 0) return 0;
    if (this.puppet) return this._puppetDamage(e, amount, info);
    if (e.untargetable && info.source !== 'debug') return 0;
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
    // energy dome: the shot hit the dome itself, or a robot sheltering under one (shots from inside pass)
    if (info.source !== 'debug' && info.source !== 'self') {
      const g = info.part === 'bubble' ? e : e.protector;
      if (g && g.alive && g.bubbleHp > 0 && (info.part === 'bubble' || !this._shooterInside(g, info))) { this._domeAbsorb(g, amount, info); return -1; }
    }
    let dmg = amount;
    const baseArmor = e.armorNow ?? def.armor;
    const armor = Math.max(baseArmor, Math.min(0.75, baseArmor + (e.buffArmor || 0)));
    if (info.type === 'ballistic') dmg *= 1 - Math.max(0, armor - (info.armorPierce || 0) - (e.shredT > 0 ? e.shredAmt : 0));
    const res = def.resist?.[info.type];
    if (res != null) dmg *= res;
    const weak = def.weakSpot ? this._weakMult(e, info.part) : 1;
    dmg *= weak;
    if (e.bk?.shielded && info.source !== 'debug') {
      // boss under its generators' shield: almost nothing gets through (tell the shooter why)
      dmg *= def.kit.shieldResist ?? 0.1; e.domeHit = 1;
      if (info.point && Math.random() < 0.3) ctx.effects.sparks(info.point, 3, 0x60b8ff);
      if (e.bk.hitNote <= 0 && (info.source === 'player' || info.source === 'player_safe')) { e.bk.hitNote = 6; ctx.events.emit('notify', { text: `${def.name} is shielded — destroy the pylons first!`, kind: 'warn', duration: 2 }); }
    }
    if (e.stunTimer > 0) dmg *= 1.15;
    if (e.vulnT > 0) dmg *= 1 + e.vulnAmt;
    if (!(dmg > 0)) {
      if (info.source === 'player' || info.source === 'player_safe') ctx.events.emit('hit:marker', { headshot: false, kill: false, crit: false, armor: true });
      return 0;
    }
    e.hp -= dmg;
    e.hitFlash = 1; e.sinceHit = 0;
    if (def.cloak) e.revealT = def.cloak.revealOnHit;
    if (def.blink?.onHit && dmg > e.maxHp * 0.12) e.dodge = true;
    if (dmg > e.maxHp * 0.08 && !e.isBoss) { e.rig.flinch?.(this._localDir(e, info.dir)); e.flinchSeq++; }
    const headshot = !!info.headshot || info.part === 'head';
    const crit = !!info.crit || weak > 1.01;   // weak spot hits read as crits (yellow numbers / marker)
    ctx.events.emit('enemy:damaged', { enemy: e, amount: dmg, headshot, crit, point: info.point, type: info.type, source: info.source });
    if (info.point && !info.splash) ctx.effects.damageNumber(info.point, dmg, { crit, headshot });
    else if (info.splash) ctx.effects.damageNumber(_v.copy(e.position).setY(e.position.y + e.height), dmg, {});
    if (e.hp <= 0) this._kill(e, info, headshot);
    if ((info.source === 'player' || info.source === 'player_safe') && (!info.dot || !e.alive)) { // damage-over-time ticks stay quiet until the kill
      ctx.events.emit('hit:marker', { headshot, kill: !e.alive, crit });
      ctx.audio?.play(!e.alive ? 'kill_confirm' : headshot ? 'hit_head' : def.armor > 0.3 && info.type === 'ballistic' ? 'hit_armor' : 'hit_metal');
    }
    return dmg;
  }

  _dropBoss(e) {
    const i = this.bosses.indexOf(e); if (i >= 0) this.bosses.splice(i, 1);
    this.bossAlive = this.bosses[0] || null;
  }

  _stopLoop(e, fade = 0.6) { if (e.loop) { e.loop.stop(fade); e.loop = null; } }

  /** Heavy rig footfall / slam / crash (rig.onStep): camera shake by distance + thud. */
  _onRigStep(e, index, heavy) {
    const ctx = this.ctx;
    if (e.holo) return;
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
    if (e.channelT > 0) this._endChannel(e);
    if (e.laser) { e.laser.visible = false; }
    this._prepareDeath(e, info.dir || _v.set(0, 0, 1));
    this.dying.push(e);
    this._dropBoss(e);
    if (e.bk) this._bossDied(e);
    const quiet = e.holo || info.quiet;
    if (!quiet) {
      ctx.audio?.play(def.height > 2.5 ? 'robot_death_big' : 'robot_death', { position: e.position });
      ctx.effects.sparks(_v.copy(e.position).setY(e.position.y + e.height * 0.6), 10, 0xffa040);
    } else if (e.holo) ctx.audio?.play('robot_holo', { position: e.position, volume: 0.4, pitch: 1.6 });
    // decoys and self-destructs pay nothing (Game ignores source 'self')
    const source = e.holo || info.quiet ? 'self' : info.source;
    ctx.events.emit('enemy:killed', { enemy: e, def, position: e.position.clone(), headshot, source, pid: info.pid || 0 });
    if (e.holo) return;
    if (def.deathExplosion && info.source !== 'self') ctx.projectiles.explode(e.position.clone().setY(Math.max(0.5, e.position.y)), def.deathExplosion.radius, def.deathExplosion.damage, { team: 'player', source: 'player_safe' });
    const s = ctx.mods.stats;
    if (s.deathBlastChance && chance(s.deathBlastChance) && info.source !== 'self') ctx.projectiles.explode(e.position.clone().setY(0.6), 3, 60 * s.damageMult, { team: 'player', source: 'player_safe' });
    if (def.split && !info.quiet && info.source !== 'debug') this._split(e);
    if (def.boss) ctx.events.emit('announce', { title: `${def.name} destroyed`, kind: 'good' });
  }

  /** def.split: burst into smaller robots that hop outwards. */
  _split(e) {
    const ctx = this.ctx, sp = e.def.split, lane = ctx.world.lane;
    ctx.audio?.play('robot_split', { position: e.position });
    for (let i = 0; i < sp.count; i++) {
      const c = this.spawn(sp.type, { pathDist: e.pathDist, lateral: e.lateral, yaw: e.yaw });
      if (!c) continue;
      const ang = (i / sp.count) * Math.PI * 2 + rand(-0.4, 0.4);
      {
        // a short scatter hop (uses the leap mode; no landing damage)
        c.split0 = true;
        const md = c.md;
        md.fromD = e.pathDist; md.fromL = e.lateral;
        md.toD = clamp(e.pathDist + Math.cos(ang) * rand(1.5, 3), 0, lane.length - 1);
        const w = lane.widthAt(md.toD), lm = Math.max(0, w / 2 - c.radius - 0.3);
        md.toL = clamp(e.lateral + Math.sin(ang) * rand(1.5, 3), -lm, lm);
        md.dur = 0.5; md.h = 1.2; md.t = 0; c.mode = 'leap'; c.leapCd = Math.max(c.leapCd, 1.5);
        c.cooldown = 0.6;
      }
    }
  }

  /** Death: robots dying in the air (leapers, wall climbers) fall to the ground first. */
  _prepareDeath(e, dir) {
    if (e.mode === 'burrow' || e.mode === 'emerge') e.mode = '';
    if (!e.flying && (e.position.y > 0.05 || e.upX || e.upZ)) {
      e.pendingDie = dir.clone(); e.fallV = 0;
      return;
    }
    e.mode = ''; e.anim.mode = '';
    e.rig.die(dir);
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
    const free = !blocker || e.flying;
    const lane = ctx.world.lane;
    if (def.targets === 'player' || def.targets === 'trap') {
      // nearest squad member (local player + co-op proxies) not hiding behind the blocker; traps also take sentries
      let best = null, bd = def.aggroRange;
      for (const t of ctx.targets.list) {
        if (!t.alive || !(t.kind === 'player' || (def.targets === 'trap' && t.kind === 'turret'))) continue;
        const d = e.position.distanceTo(t.position);
        if (d >= bd) continue;
        if (!free && lane.project(t.position, e.pathDist).dist > blocker.pathDist + 1) continue;
        bd = d; best = t;
      }
      return def.targets === 'trap' ? best : best || blocker || null;
    }
    if (def.targets === 'turret') {
      // sentries first (hackers skip ones already offline), then whatever blocks the lane
      let best = null, bd = def.aggroRange;
      for (const t of ctx.targets.list) {
        if (t.kind !== 'turret' || !t.alive) continue;
        if (def.attack.type === 'hack' && t.disabledT > 2) continue;
        const d = e.position.distanceTo(t.position);
        if (d >= bd) continue;
        if (!free && lane.project(t.position, e.pathDist).dist > blocker.pathDist + 0.5) continue;
        bd = d; best = t;
      }
      if (best) return best;
      if (blocker) return blocker;
      return ctx.targets.nearest(e.position, Math.min(def.aggroRange, 25), (t) => t.kind === 'player' || t.kind === 'barricade') || null;
    }
    const near = ctx.targets.nearest(e.position, def.aggroRange, (t) => {
      if (t.kind === 'gate' || t.kind === 'barricade') return (!e.flying || def.bombsGates) && t === blocker;
      if (blocker && !e.flying) { const pd = t.pathDist ?? lane.project(t.position, e.pathDist).dist; if (pd > blocker.pathDist + 0.5) return false; }
      return true;
    });
    if (def.targets === 'gate') {
      if (blocker && blocker.pathDist - e.pathDist < ((def.attack.range ?? 2) + e.radius + (def.preferredRange || 0) + 3)) return blocker;
      if (near && near.kind !== 'gate' && e.position.distanceTo(near.position) < def.aggroRange && !def.bombsGates) return near;
      if (near && def.bombsGates && near.kind === 'turret') return near;
      return blocker || null;
    }
    return near || blocker || null;
  }

  _cloakSound(e) {
    const hidden = e.cloakLook > 0.5;
    if (e.cloakHidden !== undefined && hidden !== e.cloakHidden && e.position.distanceTo(this.ctx.player.position) < 30) this.ctx.audio?.play('cloak', { position: e.position, volume: 0.8, pitch: hidden ? 1 : 0.8 });
    e.cloakHidden = hidden;
  }

  /**
   * Steer ground robots around solid props / cover (world.colliders) instead of
   * walking through them: look ahead and sidestep, then push out on contact.
   */
  _avoid(e, lane, speed, dt, wantForward) {
    const C = this.ctx.world.colliders;
    if (!C?.resolve || e.flying || e.def.boss || e.def.climb || e.def.static) return;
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
    this.frame++;
    this._prepareLod();
    if (this.puppet) { this._groupPass(dt); this._updatePuppets(dt); this._updateZones(dt); this._updateDying(dt); this.fx.update(dt, this.list, this.zones); this.bfx.update(dt, this.list); return; }
    this._groupPass(dt);
    this._updateZones(dt);
    // one robot type that throws must not abort the whole update: corpses below would never be disposed
    for (let i = this.list.length - 1; i >= 0; i--) {
      const e = this.list[i]; if (!e) continue;
      try { this._updateEnemy(e, dt, lane); } catch (err) { this._robotFault(e, err); }
    }
    // separation (lateral) for ground units
    const L = this.list;
    for (let i = 0; i < L.length; i++) {
      const a = L[i]; if (a.flying || a.mode === 'leap' || a.mode === 'burrowed' || a.climbY > 0.2 || (a.def.static && a.height < 0.5)) continue;
      for (let j = i + 1; j < L.length; j++) {
        const b = L[j]; if (b.flying || b.mode === 'leap' || b.mode === 'burrowed' || b.climbY > 0.2 || (b.def.static && b.height < 0.5)) continue;
        const dd = a.pathDist - b.pathDist;
        if (Math.abs(dd) > a.radius + b.radius) continue;
        const dl = a.lateral - b.lateral, min = (a.radius + b.radius) * 0.9;
        if (Math.abs(dl) < min) {
          const push = (min - Math.abs(dl)) * 0.5 * Math.min(1, dt * 8);
          const sgn = dl === 0 ? (a.id > b.id ? 1 : -1) : Math.sign(dl);
          // static robots (sentry nests) don't get shoved; the other one goes round
          const ka = a.def.static ? 0 : b.def.static ? 2 : 1, kb = b.def.static ? 0 : a.def.static ? 2 : 1;
          a.lateral += sgn * push * ka; b.lateral -= sgn * push * kb;
          if (Math.abs(dd) < min * 0.5) { const back = (min * 0.5 - Math.abs(dd)) * 0.3; if (dd < 0 && !a.def.static) a.pathDist -= back; else if (!b.def.static) b.pathDist -= back; }
        }
      }
    }
    // EMP'd / hacked sentries: tick their timers here (works for any turret registered in ctx.targets) + sparks
    this._arcT -= dt;
    const arc = this._arcT <= 0;
    if (arc) this._arcT = 0.45;
    for (const t of ctx.targets.list) {
      if (!(t.disabledT > 0)) continue;
      if (!t.alive) { t.disabledT = 0; continue; }
      if (t.disabledOwnTick !== false) t.disabledT = Math.max(0, t.disabledT - dt);
      if (arc && t.position.distanceTo(ctx.player.position) < 70) {
        _v.copy(t.position).setY(t.position.y + (t.height || 1.4) * 0.7);
        ctx.effects.beam(_v, _w.copy(_v).add(_m.set(rand(-0.7, 0.7), rand(-0.5, 0.6), rand(-0.7, 0.7))), { color: 0x80b8ff, duration: 0.12, width: 1.5, jagged: true });
      }
    }
    this._updateDying(dt);
    this.fx.update(dt, this.list, this.zones);
    this.bfx.update(dt, this.list);
  }

  /** Dispose a corpse now (death animation done, stuck, over the corpse cap, or its rig threw). */
  _finishCorpse(i) {
    const e = this.dying[i];
    this.dying.splice(i, 1);
    this.group.remove(e.rig.root);
    try { e.rig.dispose(); } catch { /* keep going: the rest of the corpse still gets freed */ }
    this._disposeLaser(e);
  }

  /** A robot's update threw: report once per type, then take it out quietly (no reward). */
  _robotFault(e, err) {
    const id = e.def?.id || '?';
    if (!this._faulted) this._faulted = new Set();
    if (!this._faulted.has(id)) { this._faulted.add(id); console.error(`[enemies] ${id} update failed`, err); }
    if (!e.alive || !this.list.includes(e)) return;
    try { this._kill(e, { quiet: true, source: 'self' }); }
    catch {
      // the kill path threw as well: remove it by hand
      e.alive = false; this._stopLoop(e, 0.1);
      const i = this.list.indexOf(e); if (i >= 0) this.list.splice(i, 1);
      this.byId.delete(e.id);
      if (this.bossAlive === e) this.bossAlive = null;
      const j = this.dying.indexOf(e);
      if (j >= 0) this._finishCorpse(j);
      else { this.group.remove(e.rig.root); try { e.rig.dispose(); } catch { /* ignore */ } this._disposeLaser(e); }
    }
  }

  _updateDying(dt) {
    // bound the corpse pile: a wave wiped at once (skip, nukes) at the hard-mode cap of 100 alive
    // would otherwise hold every rig + its death particles for the full death animation
    while (this.dying.length > MAX_CORPSES) this._finishCorpse(0);
    for (let i = this.dying.length - 1; i >= 0; i--) {
      const e = this.dying[i];
      e.deadT = (e.deadT || 0) + dt;
      // longest death animation is ~16 s; anything older is stuck (e.g. never lands)
      if (e.deadT > CORPSE_MAX_AGE) { this._finishCorpse(i); continue; }
      try { this._updateCorpse(e, dt); } catch (err) { this._robotFault(e, err); this._finishCorpse(i); continue; }
      if (e.rig.deathDone) this._finishCorpse(i);
    }
  }

  _updateCorpse(e, dt) {
    {
      e.anim.time += dt;
      if (e.pendingDie) {
        // falling off a wall / out of a leap: drop, turn upright, then play the death on the ground
        e.fallV -= 22 * dt;
        e.position.y = Math.max(0, e.position.y + e.fallV * dt);
        const root = e.rig.root;
        root.position.copy(e.position);
        _q.setFromAxisAngle(_v.set(0, 1, 0), e.yaw);
        root.quaternion.slerp(_q, Math.min(1, dt * 8));
        e.anim.state = 'idle'; e.anim.mode = 'leap'; e.anim.modeT = 0.5;
        e.rig.update(dt, e.anim);
        if (e.position.y <= 0) {
          e.upX = e.upZ = 0; root.quaternion.copy(_q);
          e.anim.mode = '';
          e.rig.die(e.pendingDie); e.pendingDie = null;
        }
        return;
      }
      e.anim.state = 'dead';
      e.rig.update(dt, e.anim);
    }
  }

  _updateEnemy(e, dt, lane) {
    const ctx = this.ctx, def = e.def, atk = def.attack;
    const a = e.anim;
    a.time += dt;
    e.hitFlash = Math.max(0, e.hitFlash - dt * 5);
    e.losBlockT = (e.losBlockT || 0) - dt;
    e.cooldown -= dt; e.leapCd -= dt; e.chargeCd -= dt; e.burrowCd -= dt; e.blinkCd -= dt; e.sinceHit += dt;
    // decoys, mines, nests, gnats expire quietly
    if (e.lifeT > 0) { e.lifeT -= dt; if (e.lifeT <= 0) { this._kill(e, { source: 'self', quiet: true }, false); return; } }
    // shield / dome regen, self repair
    if (def.shield && e.shieldHp < e.shieldMax) { e.shieldRegenT -= dt; if (e.shieldRegenT <= 0) { e.shieldHp = Math.min(e.shieldMax, e.shieldHp + def.shield.regenRate * dt); e.rig.setShield?.(e.shieldHp / e.shieldMax); } }
    if (def.bubble && e.bubbleHp < e.bubbleMax) { e.bubbleRegenT -= dt; if (e.bubbleRegenT <= 0) e.bubbleHp = Math.min(e.bubbleMax, e.bubbleHp + def.bubble.regenRate * dt); }
    if (def.regen && e.sinceHit > def.regen.delay && e.hp < e.maxHp && !e.holo) e.hp = Math.min(e.maxHp, e.hp + def.regen.rate * (e.maxHp / def.hp) * dt);
    // cloak (look) + concealment (what sentries see: e.cloak > 0.7 = not a valid turret target)
    if (def.cloak) {
      e.revealT -= dt;
      const pd = this._nearestPlayerDist(e.position);
      const vis = e.revealT > 0 || pd < def.cloak.revealRange || e.windup > 0 || e.channelT > 0;
      e.cloakLook += ((vis ? 0 : 1) - e.cloakLook) * Math.min(1, dt * 4);
      this._cloakSound(e);
    }
    // tower status effects (slow / damage-taken / armour shred)
    if (e.slowT > 0) e.slowT -= dt;
    if (e.vulnT > 0) e.vulnT -= dt;
    if (e.shredT > 0) e.shredT -= dt;
    e.hide = e.mode === 'burrowed' || (e.mode === 'burrow' && e.md.t > e.md.dur * 0.6) ? 1 : (this.zones.length && this._inSmoke(e.position) ? 0.85 : 0);
    e.cloak = Math.max(e.cloakLook, e.hide);
    a.mode = e.mode === 'chargeup' ? '' : e.mode; a.modeT = 0;
    // egg pods hatch; scripted bosses (bossBrain.js) drive themselves during intro / stagger / locking moves
    if (def.hatch && this._hatchStep(e, dt)) return;
    if (e.bk && this._bossStep(e, dt, lane)) { this._finish(e, dt); return; }

    // airborne leaps finish even when stunned
    if (e.mode === 'leap') { this._modeStep(e, dt, lane); this._finish(e, dt); return; }
    if (e.stunTimer > 0) {
      e.stunTimer -= dt;
      a.state = 'stunned'; a.stunned = true; a.moving = false; a.speed = 0;
      if (Math.random() < dt * 4) ctx.effects.sparks(_v.copy(e.position).setY(e.position.y + e.height * 0.7), 2, 0x9a7bff);
      this._finish(e, dt);
      return;
    }
    a.stunned = false;
    if (e.mode && e.mode !== 'deployed' && this._modeStep(e, dt, lane)) { a.mode = e.mode === 'chargeup' ? '' : e.mode; this._finish(e, dt); return; }

    // blockers: flyers (except bombers), wall climbers and phasing infiltrators ignore gates
    const phasing = def.phase && e.cloakLook > 0.5;
    let ignoreGates = (e.flying && !def.bombsGates) || def.climb || phasing;
    let blocker = ignoreGates && !def.climb && !def.phase ? null : ctx.targets.nextBlocker(e.pathDist, e.lateral, def.phase ? 0 : 1.5);
    if (ignoreGates && blocker) {
      // climbers and phasers pass gates, but the core has to be fought
      if (this._isCore(blocker)) ignoreGates = false; else blocker = null;
    }
    const target = this._pickTarget(e, blocker);
    e.target = target;
    let distToTarget = Infinity;
    if (target) { ctx.targets.aimPoint(target, _aim); distToTarget = Math.max(0, _v.copy(target.position).setY(e.position.y).distanceTo(e.position) - (target.radius || 0) - e.radius); }
    if (target?.kind === 'gate' || target?.kind === 'barricade') distToTarget = Math.max(0, target.pathDist - e.pathDist - e.radius - 0.6);
    if (def.dive && target) distToTarget = Math.max(0, _aim.distanceTo(e.position) - (target.radius || 0) - e.radius);

    // movement abilities
    if (e.mode === '' && !def.static) {
      if (def.burrow && this._tryBurrow(e, blocker)) { this._finish(e, dt); return; }
      if (def.leap && this._tryLeap(e, target, blocker, distToTarget, lane)) { this._finish(e, dt); return; }
      if (def.charge && this._tryCharge(e, target, distToTarget)) { this._finish(e, dt); return; }
      if (def.blink && e.blinkCd <= 0 && (e.dodge || Math.random() < dt * 0.8)) { this._tryBlink(e, target, blocker, distToTarget, lane, !!e.dodge); e.dodge = false; }
    }
    // deploy: plant before firing, pack up when nothing is in range for a while
    if (def.deploy) {
      const inRange = target && distToTarget <= (atk.range ?? 2) && (atk.minRange == null || distToTarget >= atk.minRange);
      if (e.mode === '' && inRange && e.cooldown <= 0.5) { this._startDeploy(e, 1); this._finish(e, dt); return; }
      if (e.mode === 'deployed') { e.md.idle = inRange ? 0 : (e.md.idle || 0) + dt; if (e.md.idle > 2.5 && e.windup <= 0 && e.burstLeft <= 0) { this._startDeploy(e, -1); this._finish(e, dt); return; } }
    }
    const planted = def.static || e.mode === 'deployed' || e.channelT > 0 && atk.type !== 'pull';

    // --- movement intent in lane space
    const speed = planted ? 0 : def.speed * (e.speedMul || 1) * (1 + (e.buffSpd || 0)) * (e.windup > 0 || e.burstLeft > 0 || e.channelT > 0 ? 0.15 : 1) * (e.slowT > 0 ? 1 - e.slowAmt : 1);
    let wantDist = e.pathDist + 50, wantLat = e.lateral;
    const range = atk.range ?? 2;
    const stopRange = def.preferredRange ? Math.min(def.preferredRange, range * 0.9) : range * 0.8;
    if (target) {
      if (target.kind === 'gate' || target.kind === 'barricade') {
        wantDist = def.bombsGates ? target.pathDist : target.pathDist - e.radius - 0.7 - (def.preferredRange ? Math.min(def.preferredRange, range * 0.8) : 0);
        if (def.bombsGates) wantLat = target.lateral ?? 0;
      } else {
        const tp = lane.project(target.position, e.pathDist);
        // gate-ignoring robots (climbers, phasers, new flyers) whose shot is blocked press on over / past the gate
        const press = e.losBlockT > 0 && (ignoreGates && !ORIGINAL.has(e.typeId));
        if (distToTarget > stopRange || press) { wantDist = tp.dist; wantLat = def.climb ? wantLat : tp.lateral; }
        else { wantDist = e.pathDist; if (def.preferredRange) wantLat = e.lateral + e.strafe * 2; }
        if (blocker) wantDist = Math.min(wantDist, blocker.pathDist - e.radius - 0.7);
      }
    } else if (blocker) wantDist = blocker.pathDist - e.radius - 0.7;
    if (def.followsPack) {
      // menders / support hover behind the nearest ally
      let ally = null, bd = Infinity;
      for (const o of this.list) if (o !== e && !o.def.followsPack && !o.holo && !o.def.static && o.mode !== 'burrowed') { const d = Math.abs(o.pathDist - e.pathDist); if (d < bd) { bd = d; ally = o; } }
      e.escortY = null;
      if (ally?.def.escortHover != null && e.flying) {
        // big walkers (Titan): hover dead centre of the body, between the legs, instead of clipping a thigh
        const slot = e.id % 3;
        wantDist = ally.pathDist + (slot === 1 ? 0.6 : slot === 2 ? -0.6 : 0); wantLat = ally.lateral;
        e.escortY = ally.def.escortHover - (slot ? 0.45 : 0);
      } else if (ally) { wantDist = ally.pathDist - 3; wantLat = ally.lateral + (e.flying ? 0 : (e.id % 2 ? 1.5 : -1.5)); }
      else {
        // nobody left to support: hurry to the active gate and stand in plain sight there
        // (a lone support robot must not stall the end of a round at the far end of the lane)
        const gate = ctx.chokepoints.active?.();
        if (gate) { wantDist = gate.cp.dist - 5; wantLat = e.strafe * 3; }
        e.lonely = true;
      }
      if (!e.flying && blocker) wantDist = Math.min(wantDist, blocker.pathDist - e.radius - 0.7);
    }
    const step = speed * dt * (e.lonely ? 2.5 : 1);
    const dd = clamp(wantDist - e.pathDist, -step, step);
    e.lonely = false;
    e.pathDist += Math.abs(wantDist - e.pathDist) > 0.05 ? dd : 0;
    const w = lane.widthAt(e.pathDist);
    let latMax = Math.max(0, w / 2 - e.radius - 0.3);
    if (def.climb) { wantLat = e.climbSide * (w / 2 - 0.1); latMax = w / 2 - 0.1; }
    e.lateral += clamp(wantLat - e.lateral, -speed * 0.6 * dt, speed * 0.6 * dt) * (def.climb ? 2 : 1);
    if (!planted) this._avoid(e, lane, speed, dt, wantDist - e.pathDist > 0.3);
    e.lateral = clamp(e.lateral, -latMax, latMax);
    if (Math.random() < dt * 0.3) e.strafe = rand(-1, 1);
    e.pathDist = clamp(e.pathDist, 0, lane.length - 1);
    const prev = _m.copy(e.position);
    lane.pointAt(e.pathDist, e.lateral, e.position);
    if (e.flying) {
      // escorts ease between their tucked-in height and normal hover; smaller bob so they stay clear of the legs
      let baseY = e.escortY ?? def.hoverHeight;
      if (def.dive && target) {
        // kamikaze: descend onto the target as it closes in
        const hd = Math.hypot(_aim.x - e.position.x, _aim.z - e.position.z);
        baseY = THREE.MathUtils.lerp(_aim.y, def.hoverHeight, clamp((hd - 1) / 14, 0, 1));
      }
      e.hoverY = e.hoverY == null ? baseY : e.hoverY + (baseY - e.hoverY) * Math.min(1, dt * (def.dive ? 4 : 2.5));
      e.position.y = e.hoverY + Math.sin(a.time * 1.5 + e.id) * (e.escortY != null || def.dive ? 0.12 : 0.4);
    } else if (def.climb) {
      // up the wall once at the edge of the lane
      const atWall = Math.abs(e.lateral) > latMax - 0.6;
      // high enough to get over a standing gate when passing one
      let top = def.climb.height;
      for (const g of ctx.chokepoints.list) if (!g.destroyed && Math.abs(g.cp.dist - e.pathDist) < 4 + e.radius) { top = Math.max(top, 6); break; }
      e.climbY = clamp(e.climbY + (atWall ? 2.5 : -4) * dt, 0, Math.max(top, e.climbY - 2 * dt));
      e.position.y = e.climbY;
      if (e.climbY > 0.15) {
        lane.sample(e.pathDist, _s);
        const side = Math.sign(e.lateral) || 1;
        e.upX = -_s.right.x * side; e.upZ = -_s.right.z * side;
        // ease the wall-up vector in while climbing up
        const k = clamp(e.climbY / 1.2, 0, 1);
        if (k < 1) { e.upX *= k; e.upZ *= k; }
      } else { e.upX = 0; e.upZ = 0; }
    } else e.position.y = 0;
    const moved = _w.subVectors(e.position, prev).setY(0);
    const groundSpeed = moved.length() / Math.max(dt, 1e-4);
    a.speed = groundSpeed; a.moving = groundSpeed > 0.2;
    if (e.climbY > 0.3) a.mode = 'climb';
    if (e.mode === 'deployed') { a.mode = 'deployed'; a.modeT = 1; }
    // facing: toward target if attacking/near, else travel direction (locked while sweeping)
    let faceYaw = e.yaw;
    if (atk.type === 'sweep' && e.channelT > 0) faceYaw = e.yaw;
    else if (target && (distToTarget < range * 1.3 || def.preferredRange)) { faceYaw = Math.atan2(_aim.x - e.position.x, _aim.z - e.position.z); }
    else if (groundSpeed > 0.2) faceYaw = Math.atan2(moved.x, moved.z);
    e.yaw = dampAngle(e.yaw, faceYaw, def.id === 'tank' || def.boss || def.miniBossRound || e.mode === 'deployed' ? 2 : 8, dt);
    if (target && !(atk.type === 'sweep' && e.channelT > 0)) {
      if (e.upX || e.upZ) {
        // wall climber: aim in the rolled root's local frame
        this._climbQuat(e, _q); _qi.copy(_q).invert();
        _v.copy(_aim).sub(e.position).applyQuaternion(_qi);
        a.aimYaw = Math.atan2(_v.x, _v.z); a.aimPitch = Math.atan2(_v.y - e.height * 0.5, Math.max(1, Math.hypot(_v.x, _v.z)));
      } else {
        const rel = Math.atan2(_aim.x - e.position.x, _aim.z - e.position.z) - e.yaw;
        a.aimYaw = Math.atan2(Math.sin(rel), Math.cos(rel));
        a.aimPitch = Math.atan2(_aim.y - (e.position.y + e.height * 0.7), Math.max(1, _v.copy(_aim).sub(e.position).setY(0).length()));
      }
    }

    // --- attacks
    if (!def.deploy || e.mode === 'deployed') this._attack(e, dt, target, distToTarget);
    else { a.state = a.moving ? 'walk' : 'idle'; if (e.laser) e.laser.visible = false; }
    this._supportAbilities(e, dt, target, distToTarget);
    // footsteps (rate-limited, nearby only)
    if (a.moving && !e.flying && !e.stepHook && this.stepTimer <= 0 && !e.holo && e.position.distanceTo(ctx.player.position) < 25) {
      this.stepTimer = 0.12;
      ctx.audio?.play(def.height > 2.5 ? 'robot_step_heavy' : 'robot_step', { position: e.position, volume: 0.6 });
    }
    this._finish(e, dt);
  }

  /** Summons, smoke, decoys, secondaries. */
  _supportAbilities(e, dt, target, distToTarget) {
    const ctx = this.ctx, def = e.def;
    if (e.holo) return;
    if (e.salvoLeft > 0 && (e.salvoT -= dt) <= 0) {
      const sec = def.secondary, t = e.salvoTarget;
      e.salvoLeft--; e.salvoT = 0.14;
      if (t?.alive) this._lob(e, t, { damage: sec.damage, splashRadius: sec.splashRadius, projectileSpeed: 30, visual: 'rocket', color: 0xff8030 }, 3);
      else e.salvoLeft = 0;
    }
    if (def.summon) {
      e.summonCd -= dt;
      const sm = def.summon;
      if (e.summonCd <= 0) {
        e.summonCd = sm.cooldown * rand(0.85, 1.15);
        let alive = 0;
        if (sm.max) for (const o of this.list) if (o.ownerId === e.id && o.typeId === sm.type) alive++;
        const n = sm.max ? Math.min(sm.count, sm.max - alive) : sm.count;
        if (n > 0) {
          e.rig.summon?.(); e.atkSeq++;
          const sd = ENEMIES[sm.type];
          for (let i = 0; i < n; i++) {
            const self = sm.where === 'self';
            const s = this.spawn(sm.type, { owner: e, pathDist: Math.max(0, e.pathDist - (self ? e.radius + 0.6 : 0)), lateral: e.lateral + (self ? rand(-0.8, 0.8) : rand(-3, 3)), yaw: e.yaw });
            if (s && sd.flying) { s.position.y = e.flying ? def.hoverHeight : Math.max(1, e.height * 0.8); s.hoverY = s.position.y; }
          }
          if (sm.type === 'mine') ctx.audio?.play('mine_arm', { position: e.position, volume: 0.7 });
        }
      }
    }
    if (def.smoke) {
      e.smokeCd -= dt;
      if (e.smokeCd <= 0 && (target || e.pathDist > 15)) {
        const sm = def.smoke;
        e.smokeCd = sm.cooldown * rand(0.85, 1.15);
        this._addZone('smoke', e.position, sm.radius, sm.duration);
        for (let i = 0; i < 7; i++) {
          const ang = (i / 7) * Math.PI * 2;
          ctx.effects.smoke(_v.set(e.position.x + Math.cos(ang) * sm.radius * 0.5, 1.2 + Math.random(), e.position.z + Math.sin(ang) * sm.radius * 0.5), { scale: sm.radius * 0.55, duration: sm.duration });
        }
        ctx.effects.smoke(_v.copy(e.position).setY(1.6), { scale: sm.radius * 0.6, duration: sm.duration });
        ctx.audio?.play('robot_smoke', { position: e.position });
        if (e.rig.summon) e.rig.summon(); else e.rig.attack?.();
        e.atkSeq++;
      }
    }
    if (def.holo) {
      e.holoCd -= dt;
      if (e.holoCd <= 0) {
        const H = def.holo;
        e.holoCd = H.cooldown * rand(0.85, 1.15);
        const lane = ctx.world.lane;
        e.rig.summon?.(); e.atkSeq++;
        for (let i = 0; i < H.count; i++) {
          const type = H.types[Math.floor(Math.random() * H.types.length)];
          if (!ENEMIES[type]) continue;
          const pd = Math.min(lane.length - 2, e.pathDist + rand(2, 7));
          const lm = Math.max(0, lane.widthAt(pd) / 2 - ENEMIES[type].radius - 1);
          const s = this.spawn(type, { holo: e, pathDist: pd, lateral: rand(-lm, lm), yaw: e.yaw });
          if (s) ctx.effects.beam(_v.copy(e.position).setY(e.height * 0.8), _w.copy(s.position).setY(s.height * 0.5), { color: 0x50d8ff, duration: 0.3, width: 2 });
        }
      }
    }
    if (def.secondary) {
      e.secondaryCd -= dt;
      const sec = def.secondary;
      if (e.secondaryCd <= 0 && target && distToTarget < sec.range && e.channelT <= 0) {
        e.secondaryCd = sec.cooldown * rand(0.9, 1.1);
        if (sec.type === 'salvo') {
          if (target.kind === 'player' && !this._los(e, target, false)) { e.secondaryCd = 1; return; }
          e.salvoLeft = sec.count; e.salvoT = 0; e.salvoTarget = target;
          ctx.audio?.play('robot_cannon', { position: e.position, pitch: 1.4 });
          e.rig.summon?.();
        } else {
          e.rig.attack?.(); e.atkSeq++;
          ctx.projectiles.explode(e.position.clone().addScaledVector(_dir.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)), Math.min(3, sec.range * 0.6)), sec.splashRadius, sec.damage * this._dm(e), { team: 'enemy', color: 0xffa040 });
          ctx.effects.shake(0.5, 0.4);
        }
      }
    }
  }

  _attack(e, dt, target, dist) {
    const ctx = this.ctx, def = e.def, atk = def.attack, a = e.anim;
    a.state = a.moving ? 'walk' : 'idle';
    if (atk.type === 'none') return;
    if (e.channelT > 0) { this._channelStep(e, dt); return; }
    if (atk.type === 'heal') {
      if (e.cooldown <= 0) {
        e.cooldown = atk.cooldown;
        let n = 0;
        for (const o of this.list) {
          if (o === e || o.holo || o.hp >= o.maxHp || o.position.distanceTo(e.position) > atk.range) continue;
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
    if (LOS_TYPES.has(atk.type) && target.kind === 'player' && !this._los(e, target, atk.type !== 'mortar')) { e.losBlockT = 1.2; return; }
    if (atk.type === 'hack' && !(target.kind === 'turret' || target.kind === 'gate')) return;
    e.windup = atk.windup || 0.01;
    if (atk.type === 'beam') ctx.audio?.play('sniper_charge', { position: e.position });
    if (atk.type === 'explode') ctx.audio?.play('robot_alert', { position: e.position });
    if (atk.type === 'emp') ctx.audio?.play('robot_emp_charge', { position: e.position });
  }

  /** Line of sight to the target; `gates` = standing gate shields also block (beams, bolts — not lobbed mortars). */
  _los(e, target, gates = true) {
    const ctx = this.ctx;
    const from = _v.copy(e.position); from.y += e.height * 0.8;
    const to = ctx.targets.aimPoint(target, _w);
    if (gates && ctx.chokepoints?.shieldBlock(from, to)) return false;
    const dir = _dir.subVectors(to, from); const len = dir.length(); dir.divideScalar(len || 1);
    if (ctx.stratagems?.zones?.length && ctx.stratagems.smokeBlocks(from, to)) return false; // Smoke Screen call-in
    const hit = ctx.world.raycast(from, dir, len - 0.5);
    return !hit;
  }

  _release(e, target, dist) {
    const ctx = this.ctx, def = e.def, atk = def.attack;
    e.cooldown = (atk.cooldown || 1) * (e.buffSpd ? 1 / (1 + e.buffSpd * 0.5) : 1);
    e.rig.attack?.(); e.atkSeq++;
    if (!target) return;
    if (CHANNELS.has(atk.type)) { this._startChannel(e, target); return; }
    if (this._releaseSpecial(e, target)) return;
    switch (atk.type) {
      case 'melee': {
        if (dist > atk.range + 0.8 || e.holo) return;
        ctx.audio?.play(def.id === 'breacher' ? 'robot_drill' : 'robot_melee', { position: e.position });
        if (atk.splashRadius) {
          ctx.projectiles.explode(e.position.clone().addScaledVector(_dir.set(Math.sin(e.yaw), 0, Math.cos(e.yaw)), 1.5), atk.splashRadius, atk.damage * this._dm(e), { team: 'enemy', color: 0xc0a080 });
          // splash does the base damage; target multipliers (siege rams vs gates) add the rest
          const m = def.targetMult?.[target.kind];
          if (m > 1) target.takeDamage(atk.damage * this._dm(e) * (m - 1), { type: 'ballistic', source: 'enemy', attacker: e, point: e.position.clone() });
        } else this._dealTo(e, target, atk.damage * this._dm(e), 'ballistic', e.position.clone());
        if (atk.lunge) { e.pathDist += 0.5; }
        break;
      }
      case 'explode': {
        if (e.holo) return;
        ctx.projectiles.explode(e.position.clone().setY(Math.max(0.6, e.position.y)), atk.splashRadius, atk.damage * this._dm(e), { team: 'enemy' });
        this._kill(e, { source: 'self' }, false);
        break;
      }
      case 'beam': {
        if (e.laser) e.laser.visible = false;
        const from = this._muzzle(e);
        const to = ctx.targets.aimPoint(target, _w).clone();
        const dmg = atk.damage * this._dm(e);
        if (atk.pierceShield) ctx.audio?.play('robot_railgun', { position: e.position });
        // the gate shield soaks the shot (the player moved behind it during the windup); railguns punch through at a fraction
        const gate = ctx.chokepoints?.shieldBlock(from, to, _gp);
        if (gate) {
          ctx.effects.beam(from, atk.pierceShield ? to : _gp, { color: atk.color, duration: 0.2, width: 3 });
          ctx.effects.sparks?.(_gp, 10, 0x60c0ff);
          ctx.audio?.play('shield_hit', { position: _gp });
          if (!e.holo) ctx.chokepoints.damageGate(gate.index, dmg * 0.5, { type: 'energy', source: 'enemy', attacker: e, point: _gp.clone() });
          if (atk.pierceShield && (target.kind !== 'player' || this._los(e, target, false))) this._dealTo(e, target, dmg * atk.pierceShield, 'energy', from);
          return;
        }
        if (target.kind === 'player' && !this._los(e, target)) { ctx.effects.beam(from, to, { color: atk.color, duration: 0.15, width: 2 }); return; }
        ctx.effects.beam(from, to, { color: atk.color, duration: 0.2, width: 3 });
        if (!atk.pierceShield) ctx.audio?.play('robot_laser', { position: e.position });
        this._dealTo(e, target, dmg, 'energy', from);
        break;
      }
      case 'mortar': {
        e.burstLeft = (atk.burst || 1) - 1; e.burstT = atk.burstGap || 0.15;
        this._lob(e, target, atk);
        ctx.audio?.play('robot_cannon', { position: e.position, pitch: atk.visual === 'rocket' ? 1.5 : 1 });
        break;
      }
      case 'projectile':
      default: {
        e.burstLeft = (atk.burst || 1) - 1; e.burstT = atk.burstGap || 0.1;
        this._shoot(e, target);
      }
    }
  }

  /** World muzzle position (one matrix update per robot per frame; returns a copy callers may keep). */
  _muzzle(e) {
    const m = e.rig.muzzles?.[0];
    if (!m) return e.position.clone().setY(e.position.y + e.height * 0.7);
    // burst weapons re-attach muzzles[0] per shot, so the cache is keyed on the node too
    if (e.mzFrame !== this.frame || e.mzNode !== m || !e.mzPos) {
      e.rig.root.updateMatrixWorld(true);
      e.mzPos = m.getWorldPosition(e.mzPos || new THREE.Vector3());
      e.mzFrame = this.frame; e.mzNode = m;
    }
    return e.mzPos.clone();
  }

  _shoot(e, target) {
    const ctx = this.ctx, atk = e.def.attack;
    if (!target || !target.alive) { e.burstLeft = 0; return; }
    if (atk.type === 'bomb') { this._dropBomb(e); return; }
    if (atk.type === 'mortar') { this._lob(e, target, atk); return; }
    const from = this._muzzle(e);
    const to = ctx.targets.aimPoint(target, _w);
    // lead the player a little
    if (target.kind === 'player') to.addScaledVector(target.velocity || ctx.player.velocity, Math.min(0.5, from.distanceTo(to) / atk.projectileSpeed) * 0.5);
    _aim.subVectors(to, from).normalize();
    const n = atk.pellets || 1, dmg = atk.damage * this._dm(e);
    for (let i = 0; i < n; i++) {
      const dir = _dir.copy(_aim);
      dir.x += rand(-1, 1) * (atk.spread || 0); dir.y += rand(-1, 1) * (atk.spread || 0) * 0.5; dir.z += rand(-1, 1) * (atk.spread || 0);
      dir.normalize();
      ctx.projectiles.spawn({
        team: 'enemy', position: from, velocity: dir.clone().multiplyScalar(atk.projectileSpeed), damage: dmg,
        splashRadius: atk.splashRadius || 0, splashDamage: dmg, type: atk.splashRadius ? 'explosive' : 'energy',
        visual: atk.visual || 'bolt', color: atk.color, life: 3, radius: 0.12, // decoys fire real (zero-damage, replicated) bolts
      });
    }
    ctx.effects.muzzleFlash(from, _aim, { scale: atk.visual === 'shell' ? 3 : n > 1 ? 1.6 : 0.8, color: atk.color });
    ctx.audio?.play(atk.visual === 'shell' || n > 1 ? 'robot_cannon' : e.def.id === 'gunner' || e.def.id === 'tempest' ? 'robot_minigun' : 'robot_laser', { position: from, volume: 0.6 });
  }

  _drawLaser(e, target, t) {
    const ctx = this.ctx;
    const from = this._muzzle(e), to = ctx.targets.aimPoint(target, _w);
    if (ctx.chokepoints?.shieldBlock(from, to, _gp) && !e.def.attack.pierceShield) to.copy(_gp);   // the telegraph stops on the gate shield
    this._drawLaserLine(e, from, to, 1);
    e.laser.material.opacity = 0.3 + t * 0.7 * (Math.sin(t * 40) * 0.3 + 0.7);
  }

  /** Root transform + rig animation (shared by host robots and co-op puppets) with distance LOD. */
  _finish(e, dt) {
    const a = e.anim;
    a.hitFlash = e.hitFlash; a.cloak = e.cloakLook;
    if (a.mode === '' && (e.upX || e.upZ)) a.mode = 'climb';
    const root = e.rig.root;
    root.position.copy(e.position);
    // burrowing: sink into / rise out of the ground; hidden while underground
    if (e.mode === 'burrow') root.position.y -= e.height * 1.05 * smooth(a.modeT);
    else if (e.mode === 'emerge') root.position.y -= e.height * 1.05 * (1 - smooth(a.modeT));
    root.visible = e.mode !== 'burrowed';
    if (e.upX || e.upZ) { this._climbQuat(e, root.quaternion); e.rolled = true; }
    else if (e.rolled) { e.rolled = false; root.quaternion.identity(); root.rotation.y = e.yaw; }
    else root.rotation.y = e.yaw;
    if (e.loop) {
      e.loop.setPosition(e.position);
      if (e.typeId === 'tank') { const pt = 0.75 + Math.min(1, a.speed / 2) * 0.35; if (Math.abs(pt - (e.loopPitchNow || 0)) > 0.03) { e.loopPitchNow = pt; e.loop.setPitch(pt); } }
    }
    // LOD: far / off-screen rigs animate at a lower rate; shadows + decals only up close
    e.animAcc += dt;
    const lod = this._lodOf(e);
    if (lod <= 1 || e.isBoss || ((this.frame + e.id) % lod) === 0 || a.state === 'windup' || (e.mode && e.mode !== 'deployed' && e.mode !== 'burrowed')) { e.rig.update(e.animAcc, a); e.animAcc = 0; }
    // hit spheres are resolved lazily (hitCentersOf) — only robots a ray/shot actually
    // reaches pay for a matrix update; the renderer updates the rest once per frame anyway
    e.hitDirty = true;
  }

  _prepareLod() {
    const cam = this.ctx.camera;
    if (!cam) { this._camPos = null; return; }
    cam.updateMatrixWorld();
    _pm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse);
    _frustum.setFromProjectionMatrix(_pm);
    this._camPos = cam.getWorldPosition(this._camPosV || (this._camPosV = new THREE.Vector3()));
    this._shadows = !!this.ctx.renderer?.shadowMap?.enabled;
  }
  _lodOf(e) {
    const cp = this._camPos;
    if (!cp) return 1;
    const d2 = e.position.distanceToSquared(cp);
    _sph.center.copy(e.position); _sph.center.y += e.height * 0.5; _sph.radius = Math.max(e.height, e.radius * 2) + 1;
    const vis = _frustum.intersectsSphere(_sph);
    // distance LOD for shadow casting + decals (toggled only on change)
    if (this._shadows) {
      const sh = d2 < SHADOW_FAR2 && !e.holo;
      if (sh !== e.lodShadow) { e.lodShadow = sh; for (const m of e.meshes) m.castShadow = sh && !m.name.startsWith('m_g_'); }
    }
    const dc = d2 < DECAL_FAR2;
    if (dc !== e.lodDecal) { e.lodDecal = dc; for (const m of e.decals) m.visible = dc; }
    if (!vis) return 6;
    return d2 > LOD_FAR2 ? 4 : d2 > LOD_NEAR2 ? 2 : 1;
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
  // [id, typeIdx, x, y, z, yaw, state, hp, maxHp, shield01, cloak, aimYaw, aimPitch, attackT, speed, atkSeq, flinchSeq, flags, lx, ly, lz,
  //  mode, modeT, xflags, upX, upZ]
  // flags: 1 boss, 2 laser visible (lx,ly,lz = laser end point), 4 stunned
  // shield01 = dome hp for def.bubble robots; mode = NET_MODES index; xflags: 1 buffed, 4 hologram
  netSnapshot() {
    const out = [];
    for (const e of this.list) {
      const a = e.anim, laser = e.laser?.visible ? e.laser.geometry.attributes.position : null;
      const sh = e.def.bubble ? e.bubbleHp / Math.max(1, e.bubbleMax) : e.shieldMax ? e.shieldHp / e.shieldMax : 0;
      out.push([e.id, ENEMY_IDS.indexOf(e.typeId), q2(e.position.x), q2(e.position.y), q2(e.position.z), q2(e.yaw), Math.max(0, NET_STATES.indexOf(a.state)),
        Math.ceil(e.hp), Math.round(e.maxHp), q2(sh), q2(e.cloakLook), q2(a.aimYaw), q2(a.aimPitch), q2(a.attackT || 0), q2(a.speed || 0),
        e.atkSeq, e.flinchSeq, (e.isBoss ? 1 : 0) | (laser ? 2 : 0) | (e.stunTimer > 0 ? 4 : 0),
        laser ? q2(laser.getX(1)) : 0, laser ? q2(laser.getY(1)) : 0, laser ? q2(laser.getZ(1)) : 0,
        Math.max(0, NET_MODES.indexOf(a.mode || '')), q2(a.modeT || 0), (e.buffColor ? 1 : 0) | (e.holo ? 4 : 0) | (e.buffColor === 0x60ff40 ? 2 : 0), q2(e.upX), q2(e.upZ)]);
      // scripted bosses: [26 phase, 27 bflags (1 weak open, 2 shielded, 4 untargetable), 28 move (BOSS_MOVES), 29 stage, 30 moveT]
      if (e.bk) out[out.length - 1].push(e.bk.phase, (e.bk.weakOpen ? 1 : 0) | (e.bk.shielded ? 2 : 0) | (e.untargetable ? 4 : 0), e.bk.moveIdx, e.bk.stageIdx, q2(e.bk.moveT));
    }
    return out;
  }
  /** Host: replicated boss telegraphs (bossFx.js rows). */
  netTelegraphs() { return this.bfx.netRows(); }
  /** Client: mirror the host's boss telegraphs. */
  netApplyTelegraphs(rows) { if (this.puppet) this.bfx.applyNet(Array.isArray(rows) ? rows : []); }
  /** Host: replicated ground zones that have no Effects visual of their own (acid pools). */
  netZones() {
    const out = [];
    for (const z of this.zones) if (z.kind === 'acid') out.push([z.id, q2(z.pos.x), q2(z.pos.y), q2(z.pos.z), q2(z.radius), q2(z.life - z.t)]);
    return out;
  }
  /** Client: mirror the host's acid pools (visual only). */
  netApplyZones(rows) {
    if (!this.puppet || !Array.isArray(rows)) return;
    const keep = new Set();
    for (const r of rows) {
      if (!Array.isArray(r) || r.length < 6) continue;
      keep.add(r[0]);
      let z = this.zones.find((q) => q.netId === r[0]);
      if (!z) { z = this._addZone('acid', _v.set(nz(r[1]), nz(r[2]), nz(r[3])), nz(r[4], 3), nz(r[5], 5)); z.netId = r[0]; }
      else z.life = z.t + nz(r[5], 1);
    }
    for (let i = this.zones.length - 1; i >= 0; i--) if (this.zones[i].netId != null && !keep.has(this.zones[i].netId)) this.zones.splice(i, 1);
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
      if (e.def.bubble) { e.bubbleMax = 1; e.bubbleHp = nz(r[9]); }
      else {
        e.shieldHp = (e.shieldMax || 1) * nz(r[9]);
        if (e.shieldMax) e.rig.setShield?.(nz(r[9]));
      }
      e.cloakLook = e.cloak = nz(r[10]);
      e.state = NET_STATES[r[6]] || 'walk';
      n.state = e.state; n.aimYaw = nz(r[11]); n.aimPitch = nz(r[12]); n.attackT = nz(r[13]); n.speed = nz(r[14]);
      if (r[15] !== n.atkSeq) { n.atkSeq = r[15]; if ((e.def.summon || e.def.holo || e.def.smoke) && e.rig.summon && e.state !== 'windup' && e.state !== 'attack') e.rig.summon(); else e.rig.attack?.(); }
      if (r[16] !== n.flinchSeq) { n.flinchSeq = r[16]; e.rig.flinch?.(_v.set(0, 0, -1)); }
      n.laser = !!(r[17] & 2); n.lx = nz(r[18]); n.ly = nz(r[19]); n.lz = nz(r[20]);
      e.stunTimer = r[17] & 4 ? 1 : 0;
      if (r.length >= 26) {
        const mode = NET_MODES[r[21]] || '';
        n.mode = mode === 'climb' ? '' : mode; n.modeT = nz(r[22]);
        const xf = r[23] | 0;
        n.buffed = xf & 1 ? (xf & 2 ? 0x60ff40 : 0xffa020) : 0;
        if (xf & 4 && !e.holo) { e.holo = true; this.fx.makeHolo(e.rig); this._stopLoop(e, 0.05); }
        n.upX = nz(r[24]); n.upZ = nz(r[25]);
      }
      if (e.bk && r.length >= 31) {
        const bk = e.bk, ph = r[26] | 0, f = r[27] | 0;
        if (ph !== bk.phase && e.def.kit.phases[ph]) { bk.phase = ph; e.rig.setPhase?.(ph); for (let i = 0; i <= ph; i++) e.armorNow = e.def.kit.phases[i].armor ?? e.armorNow; }
        bk.weakOpen = !!(f & 1); bk.shielded = !!(f & 2); n.untarget = !!(f & 4);
        bk.moveIdx = r[28] | 0; bk.stageIdx = r[29] | 0; bk.moveT = nz(r[30]);
      }
      if (e.isBoss && !this.bosses.includes(e)) { this.bosses.push(e); this.bossAlive = this.bosses[0]; }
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
    this._prepareDeath(e, dir || _v.set(Math.sin(e.yaw + Math.PI), 0, Math.cos(e.yaw + Math.PI)));
    this.dying.push(e);
    this._dropBoss(e);
    if (!e.holo) this.ctx.effects.sparks(_v.copy(e.position).setY(e.position.y + e.height * 0.6), 10, 0xffa040);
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
        e.mode = n.mode || ''; a.mode = e.mode; a.modeT = n.modeT || 0;
        e.untargetable = e.mode === 'burrowed' || !!n.untarget;
        if (e.bk) { const bk = e.bk; a.phase = bk.phase; a.move = BOSS_MOVES[bk.moveIdx] || ''; a.moveStage = BOSS_STAGES[bk.stageIdx] || ''; a.moveT = bk.moveT; a.weakOpen = bk.weakOpen; a.shielded = bk.shielded; }
        e.upX = n.upX || 0; e.upZ = n.upZ || 0;
        e.buffColor = n.buffed || 0;
        if (n.laser) this._drawLaserTo(e, _w.set(n.lx, n.ly, n.lz), e.def.attack.type === 'beam' ? a.attackT : 1);
        else if (e.laser) e.laser.visible = false;
      }
      if (e.def.cloak) { this._cloakSound(e); }
      if (a.moving && !e.flying && !e.stepHook && !e.holo && e.mode !== 'burrowed' && this.stepTimer <= 0 && e.position.distanceTo(ctx.player.position) < 25) {
        this.stepTimer = 0.12;
        ctx.audio?.play(e.def.height > 2.5 ? 'robot_step_heavy' : 'robot_step', { position: e.position, volume: 0.6 });
      }
      if (a.stunned && Math.random() < dt * 4) ctx.effects.sparks(_v.copy(e.position).setY(e.position.y + e.height * 0.7), 2, 0x9a7bff);
      this._finish(e, dt);
    }
  }

  /** Client hit on a puppet: local feedback now, real damage on the host. */
  _puppetDamage(e, amount, info) {
    const ctx = this.ctx, def = e.def;
    if (e.untargetable) return 0;
    ctx.net.queueDamage?.(e, amount, info);
    const own = info.source === 'player' || info.source === 'player_safe';
    const dome = e.protector?.alive && e.protector.bubbleHp > 0 && !this._shooterInside(e.protector, info);
    if ((info.part === 'shield' && e.shieldHp > 0) || (info.part === 'bubble' && e.bubbleHp > 0) || dome) {
      ctx.effects.sparks(info.point || e.position, 4, 0x9ad0ff);
      if (info.part === 'bubble' || dome) { (dome && info.part !== 'bubble' ? e.protector : e).domeHit = 1; ctx.audio?.play('dome_hit', { position: info.point || e.position, volume: 0.5 }); }
      else ctx.audio?.play('hit_armor', { position: e.position });
      if (own) ctx.events.emit('hit:marker', { headshot: false, kill: false, crit: false, armor: true });
      return -1;
    }
    let dmg = amount;
    if (info.type === 'ballistic') dmg *= 1 - Math.max(0, (e.armorNow ?? def.armor) - (info.armorPierce || 0));
    const res = def.resist?.[info.type];
    if (res != null) dmg *= res;
    const weak = def.weakSpot ? this._weakMult(e, info.part) : 1;
    dmg *= weak;
    if (e.bk?.shielded) { dmg *= def.kit.shieldResist ?? 0.1; e.domeHit = 1; }
    if (weak > 1.01) info = { ...info, crit: true };
    const wasAlive = e.hp > 0;
    e.hp -= dmg;
    e.hitFlash = 1;
    const headshot = !!info.headshot || info.part === 'head';
    ctx.events.emit('enemy:damaged', { enemy: e, amount: dmg, headshot, crit: !!info.crit, point: info.point, type: info.type, source: info.source });
    if (info.point && !info.splash) ctx.effects.damageNumber(info.point, dmg, { crit: info.crit, headshot });
    else if (info.splash) ctx.effects.damageNumber(_v.copy(e.position).setY(e.position.y + e.height), dmg, {});
    const kill = wasAlive && e.hp <= 0;
    if (own && (!info.dot || kill)) {
      ctx.events.emit('hit:marker', { headshot, kill, crit: !!info.crit });
      ctx.audio?.play(kill ? 'kill_confirm' : headshot ? 'hit_head' : def.armor > 0.3 && info.type === 'ballistic' ? 'hit_armor' : 'hit_metal');
    }
    return dmg;
  }

  _drawLaserTo(e, to, t) {
    const from = this._muzzle(e);
    this._drawLaserLine(e, from, to, 1);
    e.laser.material.opacity = 0.3 + t * 0.7 * (Math.sin(t * 40) * 0.3 + 0.7);
  }

  /** Free a robot's aim-laser line (per-robot geometry + material: opacity is animated per robot). */
  _disposeLaser(e) {
    if (!e.laser) return;
    this.ctx.scene.remove(e.laser);
    e.laser.geometry.dispose(); e.laser.material.dispose();
    e.laser = null;
  }

  dispose() {
    for (const e of [...this.list, ...this.dying]) { this._stopLoop(e, 0.1); e.rig.dispose(); this._disposeLaser(e); }
    this.fx.dispose();
    this.bfx.dispose();
    this.ctx.scene.remove(this.group);
    this.list = []; this.dying = []; this.byId.clear(); this.zones = [];
  }
}

Object.assign(EnemyManager.prototype, AbilityMethods, BossMethods);
