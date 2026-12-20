// Call-in items: code input, beacon throw, effects, deployables.
// Contract: ARCHITECTURE.md "game/Stratagems.js".
import * as THREE from 'three';
import { STRATAGEMS } from '../data/stratagems.js';
import { PROP_FACTORIES } from '../models/props.js';
import { rand } from '../core/utils.js';

const DIR_KEYS = [['stratUp', 'U'], ['stratDown', 'D'], ['stratLeft', 'L'], ['stratRight', 'R']];
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _d = new THREE.Vector3();
const DEPLOY_KINDS = ['turret_mg', 'turret_mortar', 'turret_tesla', 'barricade', 'shield_dome', 'mine', 'drop_pod', 'repair_drone']; // = net/protocol.js
const q2 = (v) => Math.round(v * 100) / 100;
const BOMB_GAP = 0.11, FLY_SPEED = 42, FLY_HEIGHT = 28;
let NEXT_NID = 1;

export class Stratagems {
  constructor(ctx) {
    this.ctx = ctx;
    this.loadout = (ctx.loadout.stratagems || []).filter((id) => STRATAGEMS[id]);
    this.menuOpen = false;
    this.sequence = [];
    this.ready = null;
    this.cooldowns = {};
    for (const id of this.loadout) this.cooldowns[id] = 0;
    this.beacons = [];
    this.pending = [];
    this.deployables = [];
    this.group = new THREE.Group();
    ctx.scene.add(this.group);
    this.time = 0;
    this.remoteCooldowns = {}; // co-op host: {pid: {id: secondsLeft}}
  }
  cost(id) { return Math.round(STRATAGEMS[id].creditCost * this.ctx.mods.stats.stratagemCostMult); }
  cooldownOf(id) { return STRATAGEMS[id].cooldown * Math.max(0.3, this.ctx.mods.stats.stratagemCooldownMult); }
  matches() {
    const seq = this.sequence.join('');
    return this.loadout.filter((id) => STRATAGEMS[id].code.join('').startsWith(seq) && this.cooldowns[id] <= 0);
  }

  update(dt) {
    const ctx = this.ctx, input = ctx.input;
    this.time += dt;
    for (const id in this.cooldowns) this.cooldowns[id] = Math.max(0, this.cooldowns[id] - dt);
    for (const pid in this.remoteCooldowns) { const c = this.remoteCooldowns[pid]; for (const id in c) c[id] = Math.max(0, c[id] - dt); }
    const canAct = ctx.player.alive && !ctx.uiOpen && input.locked;
    const held = canAct && input.is('stratagem');
    if (held && !this.menuOpen && !this.ready) {
      this.menuOpen = true; this.sequence = [];
      ctx.audio?.play('strat_open');
      ctx.events.emit('stratagem:menu', { open: true });
    } else if (!held && this.menuOpen) {
      this.menuOpen = false;
      ctx.events.emit('stratagem:menu', { open: false });
    }
    if (this.menuOpen) {
      for (const [act, dir] of DIR_KEYS) {
        if (!input.pressed(act)) continue;
        this.sequence.push(dir);
        const m = this.matches();
        if (!m.length) {
          ctx.audio?.play('strat_error');
          this.sequence = [];
          ctx.events.emit('stratagem:input', { seq: [], matches: this.matches(), error: true });
          continue;
        }
        ctx.audio?.play('strat_key', { pitch: 1 + this.sequence.length * 0.08 });
        const done = m.find((id) => STRATAGEMS[id].code.length === this.sequence.length);
        if (done) {
          if (ctx.economy.credits < this.cost(done)) {
            ctx.events.emit('notify', { text: `Need ${this.cost(done)} Credits for ${STRATAGEMS[done].name}`, kind: 'error' });
            ctx.audio?.play('strat_error');
            this.sequence = [];
          } else {
            this.ready = done; this.sequence = []; this.menuOpen = false;
            ctx.audio?.play('strat_ready');
            ctx.events.emit('stratagem:ready', { id: done });
            ctx.events.emit('stratagem:menu', { open: false });
          }
        }
        ctx.events.emit('stratagem:input', { seq: [...this.sequence], matches: this.matches() });
      }
    }
    if (this.ready && canAct) {
      if (input.pressed('fire')) this._throw(this.ready);
      else if (input.pressed('aim')) { this.ready = null; ctx.events.emit('notify', { text: 'Call-in cancelled', kind: 'info' }); }
    }
    this._updateBeacons(dt);
    this._updatePending(dt);
    for (let i = this.deployables.length - 1; i >= 0; i--) {
      const d = this.deployables[i];
      if (d.update(dt) === false) { d.remove(); this.deployables.splice(i, 1); }
    }
  }

  _throw(id) {
    const ctx = this.ctx, def = STRATAGEMS[id];
    if (ctx.net?.isClient) {
      // co-op client: the host pays (team credits) when the beacon lands
      if (ctx.economy.credits < this.cost(id)) { ctx.events.emit('notify', { text: 'Not enough Credits', kind: 'error' }); this.ready = null; return; }
    } else if (!ctx.economy.spendCredits(this.cost(id), 'stratagem')) { this.ready = null; return; }
    this.ready = null;
    this.cooldowns[id] = this.cooldownOf(id);
    ctx.camera.getWorldPosition(_v); ctx.camera.getWorldDirection(_d);
    const rig = PROP_FACTORIES.beacon({ color: def.color });
    rig.root.position.copy(_v).addScaledVector(_d, 0.6);
    this.group.add(rig.root);
    const vel = _d.clone().multiplyScalar(16).add(new THREE.Vector3(0, 3.5, 0));
    const throwDir = _d.clone().setY(0).normalize();
    this.beacons.push({ id, def, rig, vel, landed: false, t: 0, throwDir });
    ctx.audio?.play('beacon_throw');
  }

  _updateBeacons(dt) {
    const ctx = this.ctx;
    for (let i = this.beacons.length - 1; i >= 0; i--) {
      const b = this.beacons[i];
      b.t += dt;
      const p = b.rig.root.position;
      if (!b.landed) {
        b.vel.y -= 20 * dt;
        _w.copy(b.vel).normalize();
        const step = b.vel.length() * dt;
        const hit = ctx.world.raycast(p, _w, step + 0.1);
        if (hit && hit.normal.y < 0.5) { p.copy(hit.point).addScaledVector(hit.normal, 0.15); b.vel.reflect(hit.normal).multiplyScalar(0.3); }
        else p.addScaledVector(b.vel, dt);
        ctx.world.collide(p, 0.1);
        const gh = ctx.world.groundHeight(p.x, p.z);
        if (p.y <= gh) {
          p.y = gh; b.landed = true; b.landT = b.t;
          ctx.audio?.play('beacon_land', { position: p });
          b.loop = ctx.audio?.loop?.('beacon_loop', { position: p, volume: 0.6 }) || null;
          ctx.events.emit('stratagem:called', { id: b.id, position: p.clone() });
          if (ctx.net?.isClient) ctx.net.requestStratagem?.(b.id, p.clone(), b.throwDir);
          else ctx.net?.onBeacon?.(p, b.def.color ?? 0xffcc40, b.def.callInDelay);
          this.pending.push({ id: b.id, def: b.def, position: p.clone(), t: b.def.callInDelay, beacon: b, throwDir: b.throwDir, visualOnly: !!ctx.net?.isClient });
          if (b.def.kind === 'orbital' || b.def.kind === 'railcannon') ctx.audio?.play('orbital_incoming', { position: p });
          else if (b.def.kind === 'airstrike' || b.def.kind === 'napalm') ctx.audio?.play('jet_flyby');
          else ctx.audio?.play('pod_incoming', { position: p });
        }
      }
      b.rig.update(dt, { landed: b.landed, time: b.t });
      if (b.done) { b.loop?.stop(0.3); this.group.remove(b.rig.root); b.rig.dispose?.(); this.beacons.splice(i, 1); }
    }
  }

  _updatePending(dt) {
    for (let i = this.pending.length - 1; i >= 0; i--) {
      const p = this.pending[i];
      // robot signal jammers (enemy def.jam) stall call-ins landing inside their field
      const jam = this.ctx.enemies?.jammedAt?.(p.position);
      if (jam) {
        if (!p.jamNotified && !p.visualOnly) { p.jamNotified = true; this.ctx.events.emit('notify', { text: `${p.def.name} jammed! Destroy the Jammer`, kind: 'bad', duration: 2.5 }); this.ctx.audio?.play('jam_static', { position: p.position }); }
        continue;
      }
      p.t -= dt;
      // the gunship comes in low over the beacon and is overhead when the strike resolves
      if (!p.flyover && !p.visualOnly && (p.def.kind === 'airstrike' || p.def.kind === 'napalm') && p.t <= 1.6) { p.flyover = true; this._flyover(p.def, p.position, p.throwDir, Math.max(0, p.t)); }
      if (p.t <= 0) {
        this.pending.splice(i, 1);
        if (p.beacon) p.beacon.done = true;
        if (p.remoteBeacon) { this.group.remove(p.remoteBeacon.root); }
        if (!p.visualOnly) this._resolve(p.id, p.position, p.throwDir, p.pid || 0);
      }
    }
  }

  /**
   * Co-op host: a client's beacon landed. Validates that player's cooldown and
   * the team credits, pays, and resolves after the call-in delay.
   * @returns {{ok:boolean, reason?:string, name?:string}}
   */
  remoteCall(pid, id, pos, throwDir) {
    const ctx = this.ctx, def = STRATAGEMS[id];
    if (!def) return { ok: false, reason: 'Unknown call-in' };
    if (ctx.game.over) return { ok: false, reason: 'Run is over' };
    if (![pos.x, pos.y, pos.z].every(Number.isFinite) || pos.length() > 5000) return { ok: false, reason: 'Invalid position' };
    const cds = this.remoteCooldowns[pid] || (this.remoteCooldowns[pid] = {});
    if ((cds[id] || 0) > 1.0) return { ok: false, reason: `${def.name} is on cooldown` };
    const cost = this.cost(id);
    if (ctx.economy.credits < cost) return { ok: false, reason: `Need ${cost} Credits for ${def.name}` };
    ctx.economy.spendCredits(cost, 'stratagem');
    cds[id] = this.cooldownOf(id);
    let beacon = null;
    try { beacon = PROP_FACTORIES.beacon({ color: def.color }); beacon.root.position.copy(pos); this.group.add(beacon.root); } catch { beacon = null; }
    if (beacon) {
      let t = 0;
      const loop = ctx.audio?.loop?.('beacon_loop', { position: pos, volume: 0.6 }) || null;
      this.deployables.push({ update: (dt) => { t += dt; beacon.update?.(dt, { landed: true, time: t }); return t < def.callInDelay; }, remove: () => { loop?.stop(0.3); this.group.remove(beacon.root); beacon.dispose?.(); } });
    }
    ctx.net?.onBeacon?.(pos, def.color ?? 0xffcc40, def.callInDelay, pid);
    ctx.events.emit('stratagem:called', { id, position: pos.clone(), pid });
    this.pending.push({ id, def, position: pos.clone(), t: def.callInDelay, beacon: null, throwDir: throwDir.clone(), pid });
    if (def.kind === 'orbital' || def.kind === 'railcannon') ctx.audio?.play('orbital_incoming', { position: pos });
    else if (def.kind === 'airstrike' || def.kind === 'napalm') ctx.audio?.play('jet_flyby');
    else ctx.audio?.play('pod_incoming', { position: pos });
    return { ok: true, name: def.name };
  }

  /** Squad members within r of pos: [{pid, local}] (local player only in solo). */
  _playersNear(pos, r) {
    const ctx = this.ctx;
    if (ctx.net?.playersNear) return ctx.net.playersNear(pos, r);
    return ctx.player.alive && ctx.player.position.distanceTo(pos) < r ? [{ pid: 0, local: true }] : [];
  }

  /** Co-op host: snapshot rows of replicated deployables (see src/net/NetDeployables.js). */
  netSnapshot() {
    const out = [];
    for (const d of this.deployables) if (d.net) { try { out.push(d.net()); } catch { /* skip */ } }
    return out;
  }
  _netRow(nid, kind, root, extra = {}) {
    const p = root.position;
    return [nid, DEPLOY_KINDS.indexOf(kind), q2(p.x), q2(p.y), q2(p.z), q2(root.rotation.y), q2(extra.aimYaw || 0), q2(extra.aimPitch || 0),
      q2(extra.hp01 ?? 1), q2(extra.t || 0), extra.firing ? 1 : 0, extra.fireSeq || 0, q2(extra.param || 0)];
  }

  /** Resolve a stratagem immediately at a position (debug / tests). */
  debugCall(id, position = null) {
    const pos = position ? position.clone() : this.ctx.player.position.clone().addScaledVector(this.ctx.camera.getWorldDirection(_d).setY(0).normalize(), 10);
    this._resolve(id, pos, this.ctx.camera.getWorldDirection(new THREE.Vector3()).setY(0).normalize());
  }

  _resolve(id, pos, throwDir, pid = 0) {
    const ctx = this.ctx, def = STRATAGEMS[id], P = def.params, stats = ctx.mods.stats;
    ctx.events.emit('stratagem:impact', { id, position: pos.clone() });
    switch (def.kind) {
      case 'orbital':
        ctx.effects.beam(pos.clone().setY(200), pos, { color: 0xffa060, duration: 0.3, width: 8 });
        ctx.projectiles.explode(pos.clone().setY(0.5), P.radius, P.damage, { type: P.damageType, team: 'player', source: 'stratagem' });
        break;
      case 'railcannon': {
        let best = null;
        for (const e of ctx.enemies.query(pos, P.searchRadius)) if (!best || e.hp > best.hp) best = e;
        const at = best ? best.position.clone() : pos;
        ctx.effects.beam(at.clone().setY(200), at.clone().setY(at.y + 1), { color: 0xff3020, duration: 0.4, width: 10 });
        if (best) ctx.enemies.damage(best, P.damage, { type: 'energy', source: 'stratagem', point: at });
        ctx.effects.explosion(at, 3);
        break;
      }
      case 'airstrike': {
        // bombs walk along the throw direction in game time (pauses / slow-mo respected)
        const dir = throwDir.lengthSq() > 0 ? throwDir.clone() : new THREE.Vector3(0, 0, 1);
        let t = 0, k = 0;
        this.deployables.push({ update: (dt) => {
          t += dt;
          while (k < P.bombs && t >= k * BOMB_GAP) {
            const at = pos.clone().addScaledVector(dir, (k - (P.bombs - 1) / 2) * P.spacing);
            ctx.world.collide(at, 0.5);
            ctx.projectiles.explode(at.setY(0.5), P.radius, P.damage, { type: 'explosive', team: 'player', source: 'stratagem' });
            k++;
          }
          return k < P.bombs;
        }, remove() {} });
        break;
      }
      case 'napalm': {
        ctx.projectiles.explode(pos.clone().setY(0.5), P.radius * 0.6, P.impactDamage, { type: 'fire', team: 'player', source: 'stratagem', color: 0xff5010 });
        ctx.effects.fire(pos, P.radius, P.duration);
        let t = 0;
        this.deployables.push({ update: (dt) => {
          t += dt;
          for (const e of ctx.enemies.query(pos, P.radius)) ctx.enemies.damage(e, P.dps * dt, { type: 'fire', source: 'stratagem', splash: true });
          for (const t of ctx.targets.list) if (t.kind === 'player' && t.alive && t.position.distanceTo(pos) < P.radius) t.takeDamage(P.dps * 0.2 * dt, { type: 'fire', source: 'stratagem', point: pos });
          return t < P.duration;
        }, remove() {} });
        break;
      }
      case 'ems':
        ctx.effects.explosion(pos.clone().setY(1), P.radius, { color: 0x9a7bff });
        ctx.enemies.stun(pos, P.radius, P.duration);
        for (const e of ctx.enemies.query(pos, P.radius)) ctx.enemies.damage(e, P.damage, { type: 'energy', source: 'stratagem', splash: true });
        ctx.audio?.play('ems_blast', { position: pos });
        break;
      case 'supply': {
        const rig = PROP_FACTORIES.drop_pod({});
        rig.root.position.copy(pos);
        this.group.add(rig.root);
        ctx.audio?.play('pod_land', { position: pos });
        ctx.effects.smoke(pos, { scale: 2 });
        let used = false, life = 0;
        const nid = NEXT_NID++;
        this.deployables.push({ update: (dt) => {
          life += dt; rig.update?.(dt, { t: life, landed: true, open: true });
          const who = !used && this._playersNear(pos, 2.5)[0];
          if (who) {
            used = true;
            if (who.local) {
              ctx.weapons.refillAmmo(P.ammoFraction); ctx.weapons.addGrenades(P.grenades); ctx.player.heal(P.heal);
              ctx.events.emit('notify', { text: 'Resupplied: ammo, grenades, health', kind: 'good' });
              ctx.audio?.play('purchase');
            } else ctx.net?.grant(who.pid, { k: 'supply', ammo: P.ammoFraction, gr: P.grenades, heal: P.heal });
          }
          return !used && life < 120;
        }, remove: () => { this.group.remove(rig.root); rig.dispose?.(); }, net: () => this._netRow(nid, 'drop_pod', rig.root, { t: life }) });
        break;
      }
      case 'weapon': {
        const rig = PROP_FACTORIES.drop_pod({});
        rig.root.position.copy(pos); this.group.add(rig.root);
        ctx.audio?.play('pod_land', { position: pos });
        let used = false, life = 0;
        const nid = NEXT_NID++;
        this.deployables.push({ update: (dt) => {
          life += dt;
          rig.update?.(dt, { t: life, landed: true, open: true });
          const who = !used && this._playersNear(pos, 2.5)[0];
          if (who) { used = true; if (who.local) ctx.weapons.giveSupportWeapon(def.weapon); else ctx.net?.grant(who.pid, { k: 'weapon', w: def.weapon }); }
          return !used && life < 180;
        }, remove: () => { this.group.remove(rig.root); rig.dispose?.(); }, net: () => this._netRow(nid, 'drop_pod', rig.root, { t: life }) });
        break;
      }
      case 'repair': {
        const gi = this._nearestGate(pos);
        if (gi < 0) { ctx.events.emit('notify', { text: 'No gate to repair', kind: 'warn' }); break; }
        const g = ctx.chokepoints.list[gi];
        const rig = PROP_FACTORIES.repair_drone({});
        rig.root.position.copy(g.cp.position).addScaledVector(g.cp.forward, 1.5).setY(4);
        this.group.add(rig.root);
        let t = 0;
        const nid = NEXT_NID++;
        const weld = ctx.audio?.loop?.('drone_weld', { position: rig.root.position, volume: 0.7 }) || null;
        this.deployables.push({ net: () => this._netRow(nid, 'repair_drone', rig.root, { t }), update: (dt) => {
          t += dt;
          weld?.setPosition(rig.root.position);
          ctx.chokepoints.repairGate(gi, (P.amount / P.duration) * dt);
          rig.root.position.x += Math.sin(t * 2) * dt * 2;
          rig.update?.(dt, { time: t, welding: true });
          if (Math.random() < dt * 10) ctx.effects.sparks(rig.root.position.clone().setY(2.5), 2, 0xffe080);
          return t < P.duration;
        }, remove: () => { weld?.stop(0.4); this.group.remove(rig.root); rig.dispose?.(); } });
        break;
      }
      case 'mines': {
        for (let k = 0; k < P.count; k++) {
          const a = rand(0, Math.PI * 2), r = Math.sqrt(Math.random()) * P.radius;
          const mp = pos.clone().add(new THREE.Vector3(Math.cos(a) * r, 0, Math.sin(a) * r));
          ctx.world.collide(mp, 0.3);
          const rig = PROP_FACTORIES.mine({});
          rig.root.position.copy(mp).setY(0); this.group.add(rig.root);
          let t = 0, alive = true;
          const nid = NEXT_NID++;
          this.deployables.push({ net: () => this._netRow(nid, 'mine', rig.root, { t }), update: (dt) => {
            t += dt; rig.update?.(dt, { armed: t > 1, time: t });
            if (t > 1 && alive && ctx.enemies.list.some((e) => !e.flying && !e.holo && !e.untargetable && e.position.distanceTo(mp) < 1.8)) {
              alive = false; ctx.projectiles.explode(mp.clone().setY(0.4), P.splashRadius, P.damage, { team: 'player', source: 'stratagem' });
            }
            return alive && t < 300;
          }, remove: () => { this.group.remove(rig.root); rig.dispose?.(); } });
        }
        ctx.audio?.play('mine_arm', { position: pos });
        break;
      }
      case 'turret': this._deployTurret(def, pos); break;
      case 'barricade': this._deployBarricade(def, pos); break;
      case 'shield': this._deployShield(def, pos); break;
      default: console.warn('[stratagems] unhandled kind', def.kind);
    }
  }

  /** Cosmetic gunship pass along dir that is above pos after `eta` seconds. */
  _flyover(def, pos, throwDir, eta) {
    const ctx = this.ctx;
    const dir = throwDir.lengthSq() > 0 ? throwDir.clone().setY(0).normalize() : new THREE.Vector3(0, 0, 1);
    // airstrike: overhead the first bomb when it drops; napalm: overhead the impact
    const first = def.kind === 'airstrike' ? -((def.params.bombs - 1) / 2) * def.params.spacing : 0;
    const start = pos.clone().addScaledVector(dir, first - FLY_SPEED * eta).setY(FLY_HEIGHT);
    if (ctx.net?.isHost) ctx.net.fx?.record?.(['G', q2(start.x), q2(start.y), q2(start.z), q2(dir.x), q2(dir.z), q2(eta)]); // co-op: clients see the pass too
    this.spawnFlyover(start, dir, eta);
  }

  /** Cosmetic gunship flying along dir from start; overhead its target after eta seconds. */
  spawnFlyover(start, dir, eta) {
    if (!PROP_FACTORIES.gunship) return;
    let rig;
    try { rig = PROP_FACTORIES.gunship({}); } catch { return; }
    start = start.clone();
    rig.root.position.copy(start);
    rig.root.rotation.y = Math.atan2(dir.x, dir.z);
    this.group.add(rig.root);
    const life = eta + 4.5;
    let t = 0, bank = (Math.random() - 0.5) * 0.3;
    this.deployables.push({ update: (dt) => {
      t += dt;
      rig.root.position.copy(start).addScaledVector(dir, FLY_SPEED * t);
      rig.root.position.y = FLY_HEIGHT + Math.max(0, t - eta - 0.5) * 6; // climb out after the drop
      rig.root.rotation.z = bank * Math.sin(t * 0.7); rig.root.rotation.x = -Math.min(0.25, Math.max(0, t - eta - 0.5) * 0.12);
      rig.update?.(dt, { time: t });
      return t < life;
    }, remove: () => { this.group.remove(rig.root); rig.dispose?.(); } });
  }

  _nearestGate(pos) {
    let best = -1, bd = Infinity;
    for (const g of this.ctx.chokepoints.list) { if (g.destroyed) continue; const d = g.cp.position.distanceTo(pos); if (d < bd) { bd = d; best = g.index; } }
    return best;
  }

  _deployTurret(def, pos) {
    const ctx = this.ctx, P = def.params, stats = ctx.mods.stats;
    const rig = PROP_FACTORIES['turret_' + def.turret]({});
    rig.root.position.copy(pos).setY(ctx.world.groundHeight(pos.x, pos.z));
    this.group.add(rig.root);
    ctx.audio?.play('turret_deploy', { position: pos });
    const lifetime = P.lifetime * stats.turretLifetimeMult;
    const st = { hp: P.hp, t: 0, cd: 1, aimYaw: 0, aimPitch: 0, target: null, fireSeq: 0 };
    const nid = NEXT_NID++, kind = 'turret_' + def.turret;
    const tgt = ctx.targets.add({ kind: 'turret', position: rig.root.position, radius: 0.8, height: 1.4, priority: 1, get alive() { return st.hp > 0 && st.t < lifetime; }, takeDamage: (a) => { st.hp -= a; } });
    const muzzle = new THREE.Vector3();
    const d = {
      update: (dt) => {
        st.t += dt; st.cd -= dt;
        if (st.dead != null) {
          // wreck smoulders for a few seconds, then is cleared away
          st.dead += dt;
          rig.update(dt, { aimYaw: st.aimYaw, aimPitch: st.aimPitch, firing: false, deployT: 1, hp01: 0, time: st.t });
          return st.dead < 6;
        }
        if (st.hp <= 0 || st.t >= lifetime) {
          ctx.effects.explosion(rig.root.position.clone().setY(1), 2, { shake: false });
          ctx.targets.remove(tgt);
          st.hp = 0; st.target = null;
          if (!rig.destroy) return false;
          rig.destroy(); st.dead = 0;
          ctx.events.emit('notify', { text: `${def.name} destroyed`, kind: 'warn', duration: 2 });
          return true;
        }
        // EMP'd / hacked by robots (ctx.enemies ticks tgt.disabledT down): offline, no firing
        if (tgt.disabledT > 0) { st.target = null; rig.update(dt, { aimYaw: st.aimYaw, aimPitch: (st.aimPitch = Math.max(-0.45, st.aimPitch - dt)), firing: false, deployT: Math.min(1, st.t * 2), hp01: st.hp / P.hp, time: st.t }); return true; }
        // acquire target
        let best = null, bd = Infinity;
        if (def.turret === 'mortar') {
          // mortar: re-pick a few times a second, aiming at the densest knot of robots; heavy armour only as a last resort
          st.pick = (st.pick || 0) - dt;
          if (st.pick <= 0 || !st.target?.alive) {
            st.pick = 0.4;
            const R2 = P.splashRadius * P.splashRadius;
            for (const e of ctx.enemies.list) {
              const dist = e.position.distanceTo(rig.root.position);
              if (dist > P.range || (P.minRange && dist < P.minRange) || e.cloak > 0.7) continue;
              let n = 0;
              for (const o of ctx.enemies.list) if (o.position.distanceToSquared(e.position) < R2) n += (o.def.armor || 0) >= 0.5 ? 0.25 : 1;
              const score = n * 100 - dist; // most robots in the blast, then nearest
              if (-score < bd) { bd = -score; best = e; }
            }
            st.target = best;
          }
          best = st.target?.alive ? st.target : null;
        } else {
          for (const e of ctx.enemies.list) {
            const dist = e.position.distanceTo(rig.root.position);
            if (dist > P.range || (P.minRange && dist < P.minRange) || e.cloak > 0.7) continue;
            if (dist < bd) { bd = dist; best = e; }
          }
          st.target = best;
        }
        if (best) {
          const local = _v.copy(best.position).setY(best.position.y + best.height * 0.5).sub(rig.root.position);
          st.aimYaw = Math.atan2(local.x, local.z);
          st.aimPitch = def.turret === 'mortar' ? 0.8 : Math.atan2(local.y - 1, Math.hypot(local.x, local.z));
          if (st.cd <= 0) {
            st.cd = 1 / P.fireRate;
            rig.fire?.(); st.fireSeq++;
            rig.root.updateMatrixWorld(true);
            (rig.muzzles?.[0] || rig.root).getWorldPosition(muzzle);
            const dmg = P.damage * stats.turretDamageMult;
            if (def.turret === 'mg') {
              const to = _w.copy(best.position).setY(best.position.y + best.height * 0.5);
              ctx.effects.tracer(muzzle, to, { color: 0xffe080 });
              ctx.effects.muzzleFlash(muzzle, _d, { scale: 0.7 });
              ctx.enemies.damage(best, dmg, { type: 'ballistic', source: 'turret', point: to.clone() });
              ctx.audio?.play('turret_fire_mg', { position: muzzle, volume: 0.5 });
            } else if (def.turret === 'mortar') {
              const to = best.position.clone(); const flight = 2;
              const vel = new THREE.Vector3((to.x - muzzle.x) / flight, (to.y - muzzle.y + 0.5 * 16 * flight * flight) / flight, (to.z - muzzle.z) / flight);
              ctx.projectiles.spawn({ team: 'player', position: muzzle.clone(), velocity: vel, gravity: 16, damage: 0, splashRadius: P.splashRadius, splashDamage: dmg, armorScale: P.armorScale, type: 'explosive', visual: 'mortar', color: 0x80ff80, source: 'player_safe', life: 4 });
              ctx.audio?.play('turret_fire_mortar', { position: muzzle });
            } else {
              const hit = new Set();
              let from = muzzle.clone(), cur = best;
              for (let k = 0; k < P.chains && cur; k++) {
                hit.add(cur);
                const to = cur.position.clone().setY(cur.position.y + cur.height * 0.6);
                ctx.effects.beam(from, to, { color: 0x9fd8ff, jagged: true, duration: 0.15 });
                ctx.enemies.damage(cur, dmg, { type: 'energy', source: 'turret', point: to });
                from = to;
                cur = ctx.enemies.query(cur.position, 7).find((e) => !hit.has(e));
              }
              ctx.audio?.play('turret_fire_tesla', { position: muzzle });
            }
          }
        }
        rig.update(dt, { aimYaw: st.aimYaw, aimPitch: st.aimPitch, firing: !!best, deployT: Math.min(1, st.t * 2), hp01: st.hp / P.hp, time: st.t });
        return true;
      },
      remove: () => { ctx.targets.remove(tgt); this.group.remove(rig.root); rig.dispose?.(); },
      net: () => this._netRow(nid, kind, rig.root, { aimYaw: st.aimYaw, aimPitch: st.aimPitch, hp01: Math.max(0, st.hp / P.hp), t: st.t, firing: !!st.target, fireSeq: st.fireSeq }),
    };
    this.deployables.push(d);
  }

  _deployBarricade(def, pos) {
    const ctx = this.ctx, P = def.params;
    const pr = ctx.world.lane.project(pos);
    const s = ctx.world.lane.sample(pr.dist);
    const width = Math.min(P.width, s.width);
    const lat = Math.max(-(s.width - width) / 2, Math.min((s.width - width) / 2, pr.lateral));
    const rig = PROP_FACTORIES.barricade({ width });
    ctx.world.lane.pointAt(pr.dist, lat, rig.root.position);
    rig.root.rotation.y = Math.atan2(s.dir.x, s.dir.z);
    this.group.add(rig.root);
    const st = { hp: P.hp, t: 0 };
    const tgt = ctx.targets.add({ kind: 'barricade', position: rig.root.position.clone(), radius: 0.6, height: 2.4, priority: 0,
      get alive() { return st.hp > 0 && st.t < P.lifetime; }, blocksPath: true, pathDist: pr.dist, halfWidth: width / 2, lateral: lat, flyingIgnores: true,
      takeDamage: (a) => { st.hp -= a; } });
    ctx.audio?.play('turret_deploy', { position: pos });
    const nid = NEXT_NID++;
    this.deployables.push({
      net: () => this._netRow(nid, 'barricade', rig.root, { hp01: Math.max(0, st.hp / P.hp), t: st.t, param: width }),
      update: (dt) => {
        st.t += dt;
        if (st.dead != null) { st.dead += dt; rig.update?.(dt, { hp01: 0, deployT: 1 }); return st.dead < 4; }
        rig.update?.(dt, { hp01: Math.max(0, st.hp / P.hp), deployT: Math.min(1, st.t * 3) });
        if (st.hp <= 0) {
          ctx.effects.explosion(rig.root.position.clone().setY(1), 3, { shake: false });
          ctx.targets.remove(tgt);
          if (!rig.destroy) return false;
          rig.destroy(); st.dead = 0; return true;
        }
        return st.t < P.lifetime;
      },
      remove: () => { ctx.targets.remove(tgt); this.group.remove(rig.root); rig.dispose?.(); },
    });
  }

  _deployShield(def, pos) {
    const ctx = this.ctx, P = def.params;
    const rig = PROP_FACTORIES.shield_dome({ radius: P.radius });
    rig.root.position.copy(pos).setY(0);
    this.group.add(rig.root);
    const st = { hp: P.hp, t: 0, hit: 0 };
    const handle = ctx.projectiles.addShield({ center: rig.root.position, radius: P.radius, get alive() { return st.hp > 0 && st.t < P.duration; }, onHit: () => { st.hp -= 60; st.hit = 0.15; } });
    ctx.audio?.play('shield_up', { position: pos });
    const nid = NEXT_NID++;
    this.deployables.push({
      net: () => this._netRow(nid, 'shield_dome', rig.root, { hp01: Math.max(0, st.hp / P.hp), t: st.t, param: P.radius }),
      update: (dt) => { st.t += dt; st.hit -= dt; rig.update?.(dt, { t: st.t, hp01: st.hp / P.hp, hit: st.hit > 0 }); return st.hp > 0 && st.t < P.duration; },
      remove: () => { ctx.projectiles.removeShield(handle); this.group.remove(rig.root); rig.dispose?.(); },
    });
  }

  dispose() {
    for (const d of this.deployables) { try { d.remove(); } catch (e) { console.warn('[stratagems] remove', e); } }
    this.deployables = [];
    for (const b of this.beacons) { b.loop?.stop(0.1); b.rig.dispose?.(); }
    this.beacons = [];
    this.ctx.scene.remove(this.group);
  }
}
