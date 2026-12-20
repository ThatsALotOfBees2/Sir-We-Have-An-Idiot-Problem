// Placeable towers (host / solo authority). Owned by Stratagems (ctx.stratagems.towers).
//
//   towers.deploy(stratagemDef, pos, pid)       call-in resolved: build + register a tower
//   towers.upgrade(nid, pid) -> {ok, text}       pay + raise the tier (Mk I..V)
//   towers.sell(nid, pid)    -> {ok, text}       refund SELL_REFUND of everything paid, remove
//   towers.list                                  live Tower objects
//   towers.netRows(out)                          co-op deployable rows (towers + their units)
//   towers.infoList()                            [{nid, towerId, tier, owner, position, hp01, spent, name}] for the UI
//
// Tower behaviours (targeting, firing, fields, units) live in behaviors.js. Robots attack towers
// through ctx.targets. Buffs (Overclock Relay / Sentinel Radar) are refreshed on timers.
import * as THREE from 'three';
import { TOWERS, towerParams, upgradeCost, SELL_REFUND, MAX_TIER, TIER_LABELS } from '../../data/towers.js';
import { PROP_FACTORIES } from '../../models/props.js';
import { DEPLOY_KINDS } from '../../net/protocol.js';
import { BEHAVIORS } from './behaviors.js';
import { spendTowerCredits, grantTowerCredits } from './economy.js';

const q2 = (v) => Math.round(v * 100) / 100;
const TIER_FX = [0xd8e4f0, 0x4dff8a, 0x3fb0ff, 0xb46bff, 0xffb32e];
const _v = new THREE.Vector3();

/** Net kind of a tower (originals keep their old turret kinds). */
export function towerNetKind(tdef) { return tdef.model.startsWith('turret_') ? tdef.model : 'tw_' + tdef.id; }

export class Tower {
  constructor(mgr, sdef, pos, pid, nid) {
    const ctx = mgr.ctx;
    this.mgr = mgr; this.ctx = ctx; this.nid = nid;
    this.sdef = sdef; this.id = sdef.id; this.tdef = TOWERS[sdef.id];
    this.kind = towerNetKind(this.tdef);
    this.kindIdx = DEPLOY_KINDS.indexOf(this.kind);
    this.owner = pid; this.tier = 1;
    this.spent = mgr.strat.cost(sdef.id);
    this.P = towerParams(this.tdef, 1);
    this.maxHp = this.P.hp; this.hp = this.maxHp;
    this.t = 0; this.dead = null; this.removed = false;
    this.aimYaw = 0; this.aimPitch = 0; this.firing = false; this.fireSeq = 0; this.charge = 0; this.active = false; this.param = 0; this.spin = 0;
    // buffs written by relays / radars (expire unless refreshed)
    this.buffDmg = 0; this.buffRate = 0; this.buffRange = 0; this.ampT = 0; this.radarT = 0;
    this.state = {};
    const f = PROP_FACTORIES[this.tdef.model] || PROP_FACTORIES.turret_mg;
    this.behavior = BEHAVIORS[this.tdef.behavior];
    this.rig = this.behavior.makeRig ? this.behavior.makeRig(this, f, pos) : f({});
    this.root = this.rig.root;
    if (!this.behavior.placed) this.root.position.copy(pos).setY(ctx.world.groundHeight(pos.x, pos.z));
    this.position = this.root.position;
    mgr.group.add(this.root);
    this.rig.setTier?.(1, false);
    const self = this;
    this.target = ctx.targets.add(this.behavior.target?.(this) || {
      kind: 'turret', position: this.position, radius: this.tdef.radius || 0.8, height: 1.6, priority: 1,
      get alive() { return self.hp > 0 && !self.dead && !self.removed; },
      takeDamage: (a, info) => self.takeDamage(a, info),
    });
    this.behavior.init?.(this);
    ctx.audio?.play('turret_deploy', { position: pos });
  }

  // amp tower buff + Maintenance Pulse call-in (pulseT/pulseDmg/pulseRate, game/callins/supply.js): the stronger wins
  get dmgMult() { return this.ctx.mods.stats.turretDamageMult * (1 + Math.max(this.ampT > 0 ? this.buffDmg : 0, this.pulseT > 0 ? this.pulseDmg : 0)); }
  get rateMult() { return 1 + Math.max(this.ampT > 0 ? this.buffRate : 0, this.pulseT > 0 ? this.pulseRate : 0); }
  get rangeMult() { return 1 + (this.radarT > 0 ? this.buffRange : 0); }
  get alive() { return this.hp > 0 && this.dead == null && !this.removed; }
  get name() { return this.sdef.name; }

  takeDamage(a, info) {
    if (!this.alive) return;
    this.hp -= a;
    this.behavior.onDamaged?.(this, a, info);
  }

  /** Muzzle world position (index wraps). */
  muzzle(i, out) {
    const ms = this.rig.activeMuzzles?.length ? this.rig.activeMuzzles : this.rig.muzzles;
    const m = ms?.[i % (ms.length || 1)] || this.root;
    m.updateWorldMatrix(true, false);
    return m.getWorldPosition(out);
  }
  /** Turn to face a world point (sets aimYaw / aimPitch relative to the root). */
  aimAt(p, headY = 1.2) {
    const dx = p.x - this.position.x, dz = p.z - this.position.z;
    this.aimYaw = Math.atan2(dx, dz) - this.root.rotation.y;
    this.aimPitch = Math.atan2(p.y - (this.position.y + headY), Math.hypot(dx, dz));
  }

  upgradeCost() { return this.tier >= MAX_TIER ? 0 : Math.round(upgradeCost(this.tdef, this.tier, this.sdef.creditCost) * this.ctx.mods.stats.stratagemCostMult); }
  sellValue() { return Math.round(this.spent * SELL_REFUND); }

  setTier(t) {
    const old = this.maxHp;
    this.tier = t;
    this.P = towerParams(this.tdef, t);
    this.maxHp = this.P.hp;
    this.hp = Math.min(this.maxHp, this.hp + (this.maxHp - old) + this.maxHp * 0.25); // upgrades also patch the hull
    this.rig.setTier?.(t, true);
    this.behavior.onTier?.(this);
  }

  update(dt) {
    this.t += dt;
    if (this.ampT > 0) this.ampT -= dt;
    if (this.pulseT > 0) this.pulseT -= dt;
    if (this.radarT > 0) this.radarT -= dt;
    if (this.dead != null) {
      this.dead += dt;
      this.behavior.updateDead?.(this, dt);
      this.rig.update(dt, this._rigState(false));
      return this.dead < 6;
    }
    if (this.hp <= 0) { this._die(); return true; }
    this.firing = false;
    // EMP'd / hacked by robots (EnemyManager ticks target.disabledT down): offline, no firing
    if (this.t > 0.6 && !(this.target?.disabledT > 0)) this.behavior.update(this, dt);
    this.rig.update(dt, this._rigState(this.firing));
    return true;
  }
  _rigState(firing) {
    const s = this._rs || (this._rs = {});
    s.aimYaw = this.aimYaw; s.aimPitch = this.aimPitch; s.firing = firing; s.deployT = Math.min(1, this.t * 1.6);
    s.hp01 = Math.max(0, this.hp / this.maxHp); s.time = this.t; s.charge = this.charge; s.active = this.active; s.radius = this.param; s.spin = this.spin;
    s.tier = this.tier;
    return s;
  }
  fired() { this.fireSeq++; this.rig.fire?.(); this.firing = true; }

  _die() {
    const ctx = this.ctx;
    this.hp = 0;
    ctx.effects.explosion(_v.copy(this.position).setY(this.position.y + 1), 2.2, { shake: false });
    ctx.targets.remove(this.target);
    this.behavior.onDeath?.(this);
    ctx.events.emit('notify', { text: `${this.name} destroyed`, kind: 'warn', duration: 2 });
    if (this.rig.destroy) { this.rig.destroy(); this.dead = 0; } else this.dead = 99;
  }

  remove() {
    if (this.removed) return;
    this.removed = true;
    this.ctx.targets.remove(this.target);
    this.behavior.dispose?.(this);
    this.mgr.group.remove(this.root);
    this.rig.dispose?.();
  }

  net(out) {
    const p = this.position;
    out.push([this.nid, this.kindIdx, q2(p.x), q2(p.y), q2(p.z), q2(this.root.rotation.y), q2(this.aimYaw), q2(this.aimPitch),
      q2(Math.max(0, this.hp / this.maxHp)), q2(this.t), this.firing ? 1 : 0, this.fireSeq, q2(this.param),
      this.tier, this.owner, this.spent, q2(this.charge), this.active ? 1 : 0, this.dead != null ? 1 : 0]);
    this.behavior.netUnits?.(this, out);
  }
}

export class TowerManager {
  constructor(ctx, strat) {
    this.ctx = ctx; this.strat = strat;
    this.defs = TOWERS; this.maxTier = MAX_TIER; // read-only data handle (UI / tests)
    this.list = [];
    this.byNid = new Map();
    this.group = new THREE.Group();
    ctx.scene.add(this.group);
    this.buffTimer = 0;
    this.gateShields = []; // aegis towers: {tower, gate, hp}
    this.scratch = [];      // shared enemy query buffer (behaviours use it synchronously)
    // tower gate shields soak gate damage first (Chokepoints.damageGate hook)
    ctx.chokepoints.absorb = (gi, amount) => {
      for (const s of this.gateShields) {
        if (s.gate !== gi || s.hp <= 0 || !s.tower.alive) continue;
        const take = Math.min(s.hp, amount);
        s.hp -= take; amount -= take; s.hitT = 0.15; s.idle = 0;
        if (amount <= 0) break;
      }
      return amount;
    };
  }

  deploy(sdef, pos, pid = 0, paid = null) {
    const nid = this.strat.nextNid();
    const t = new Tower(this, sdef, pos, pid, nid);
    if (paid != null) t.spent = paid; // refund basis = what was actually paid (debug call-ins are free)
    this.list.push(t);
    this.byNid.set(nid, t);
    return t;
  }

  update(dt) {
    // buffs: relays and radars refresh nearby towers 4x a second
    this.buffTimer -= dt;
    if (this.buffTimer <= 0) {
      this.buffTimer = 0.25;
      for (const t of this.list) if (t.alive && t.behavior.buff) t.behavior.buff(t, this.list);
    }
    for (let i = this.list.length - 1; i >= 0; i--) {
      const t = this.list[i];
      this.cur = t; // the tower whose update is running (damage attribution for stats / tests)
      const keep = t.update(dt);
      this.cur = null;
      if (keep === false || t.removed) { t.remove(); this.list.splice(i, 1); this.byNid.delete(t.nid); }
    }
  }

  /** Authority: upgrade a tower by one tier. pid = requesting player. */
  upgrade(nid, pid = 0, expectTier = null) {
    const t = this.byNid.get(nid);
    if (!t || !t.alive) return { ok: false, text: 'Tower not found' };
    // the tier the player saw: two quick requests (or two players) must not buy two tiers at a price nobody saw
    if (expectTier != null && t.tier !== expectTier) return { ok: false, text: `${t.name} is already ${TIER_LABELS[t.tier - 1]}` };
    if (t.tier >= MAX_TIER) return { ok: false, text: `${t.name} is already ${TIER_LABELS[MAX_TIER - 1]}` };
    if (this.ctx.game?.over) return { ok: false, text: 'Run is over' };
    const cost = t.upgradeCost();
    if (!spendTowerCredits(this.ctx, pid, cost, 'tower_upgrade')) return { ok: false, text: `Need ${cost} Credits` };
    t.spent += cost;
    t.setTier(t.tier + 1);
    const ctx = this.ctx;
    ctx.audio?.play('tower_upgrade', { position: t.position });
    ctx.effects.explosion(_v.copy(t.position).setY(t.position.y + 0.6), 1.6, { color: TIER_FX[t.tier - 1], shake: false });
    ctx.effects.light?.(_v, TIER_FX[t.tier - 1], 6, 0.5);
    ctx.events.emit('tower:upgraded', { nid, id: t.id, tier: t.tier, pid });
    return { ok: true, text: `${t.name} upgraded to ${TIER_LABELS[t.tier - 1]}`, tier: t.tier };
  }

  /** Authority: sell (scrap) a tower. Only its owner may sell it. */
  sell(nid, pid = 0) {
    const t = this.byNid.get(nid);
    if (!t || !t.alive) return { ok: false, text: 'Tower not found' };
    if (t.owner !== pid) return { ok: false, text: 'Only the trooper who placed it can scrap it' };
    const value = t.sellValue();
    grantTowerCredits(this.ctx, pid, value, 'tower_sell');
    const ctx = this.ctx;
    ctx.audio?.play('tower_sell', { position: t.position });
    ctx.effects.smoke(_v.copy(t.position).setY(t.position.y + 0.5), { scale: 1.6, duration: 1.4 });
    ctx.effects.sparks?.(_v, 14, 0xffd080);
    t.remove();
    const i = this.list.indexOf(t); if (i >= 0) this.list.splice(i, 1);
    this.byNid.delete(nid);
    ctx.events.emit('tower:sold', { nid, id: t.id, pid, value });
    return { ok: true, text: `${t.name} scrapped: +${value} Credits`, value };
  }

  netRows(out) { for (const t of this.list) { try { t.net(out); } catch (e) { /* skip a broken row */ } } return out; }

  /** UI view of the authority's towers. */
  infoList() {
    const out = this._info || (this._info = []);
    out.length = 0;
    for (const t of this.list) if (t.alive) out.push(t);
    return out;
  }

  dispose() {
    for (const t of this.list) { try { t.remove(); } catch (e) { console.warn('[towers] remove', e); } }
    this.list = []; this.byNid.clear();
    if (this.ctx.chokepoints) this.ctx.chokepoints.absorb = null;
    this.ctx.scene.remove(this.group);
  }
}
