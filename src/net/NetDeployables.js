// Client-side puppets of the host's stratagem deployables (towers, mines, barricades, shield domes,
// supply pods, repair drones) and tower units (gunship, lane vehicle, hive drones).
// Host entry: [nid, kindIdx, x, y, z, yaw, aimYaw, aimPitch, hp01, t, firing, fireSeq, param,
//              tier, owner, spent, charge, active, dead]     (fields 13+ only on towers / units)
//   param = barricade / wall width | dome radius | field radius | vehicle speed | 0
//   aimPitch = gunship roll for 'unit_craft'
import * as THREE from 'three';
import { PROP_FACTORIES } from '../models/props.js';
import { DEPLOY_KINDS, num, at, towerIdOfKind } from './protocol.js';
import { TOWERS } from '../data/towers.js';
import { STRATAGEMS } from '../data/stratagems.js';
import { dampAngle } from '../core/utils.js';

const UNIT_PROPS = { unit_craft: ['tower_craft', 'gunship'], unit_rover: ['tower_rover', 'turret_mg'], unit_drone: ['tower_drone', 'repair_drone'] };

export class NetDeployables {
  constructor(ctx) {
    this.ctx = ctx;
    this.map = new Map();
    this.group = new THREE.Group();
    ctx.scene.add(this.group);
    this.seen = new Set();
    this.towerList = [];
  }

  _create(r) {
    const kind = at(DEPLOY_KINDS, num(r[1]), null);
    if (!kind) return null;
    const towerId = towerIdOfKind(kind);
    const tdef = towerId ? TOWERS[towerId] : null;
    let f = tdef ? PROP_FACTORIES[tdef.model] || PROP_FACTORIES.turret_mg : PROP_FACTORIES[kind];
    if (UNIT_PROPS[kind]) f = PROP_FACTORIES[UNIT_PROPS[kind][0]] || PROP_FACTORIES[UNIT_PROPS[kind][1]];
    if (!f) return null;
    const param = num(r[12]);
    let rig;
    try {
      rig = kind === 'barricade' || tdef?.behavior === 'wall' ? f({ width: param || 4 }) : kind === 'shield_dome' ? f({ radius: param || 6 }) : f({});
    } catch (e) { console.warn('[net] deployable', kind, e); return null; }
    this.group.add(rig.root);
    const d = {
      nid: r[0], kind, rig, t: 0, aimYaw: num(r[6]), aimPitch: num(r[7]), tAimYaw: 0, tAimPitch: 0, hp01: 1, firing: 0, fireSeq: num(r[11]), shield: null,
      towerId, tdef, unit: !!UNIT_PROPS[kind], tier: 0, owner: 0, spent: 0, charge: 0, active: false, param,
      pos: new THREE.Vector3(num(r[2]), num(r[3]), num(r[4])), tPos: new THREE.Vector3(), yaw: num(r[5]), tYaw: num(r[5]), roll: 0, state: {},
    };
    if (tdef) { d.sdef = STRATAGEMS[towerId]; d.name = d.sdef?.name || towerId; d.position = rig.root.position; if (tdef.behavior === 'wall') d.halfWidth = (param || 4) / 2; }
    if (kind === 'shield_dome') {
      // cosmetic enemy bolts stop at the dome on this client too
      d.shield = this.ctx.projectiles?.addShield({ center: rig.root.position, radius: param || 6, alive: true, onHit: () => { d.hit = 0.15; } });
    }
    rig.root.position.copy(d.pos);
    this.map.set(d.nid, d);
    return d;
  }

  apply(list) {
    if (!Array.isArray(list)) return;
    this.seen.clear();
    for (const r of list) {
      if (!Array.isArray(r) || r.length < 12) continue;
      this.seen.add(r[0]);
      const d = this.map.get(r[0]) || this._create(r);
      if (!d) continue;
      d.tPos.set(num(r[2]), num(r[3]), num(r[4]));
      d.tYaw = num(r[5]);
      if (!d.unit) {
        d.rig.root.position.copy(d.tPos);
        if (d.kind !== 'mine') d.rig.root.rotation.y = d.tYaw;
      }
      d.tAimYaw = num(r[6]); d.tAimPitch = num(r[7]);
      d.hp01 = num(r[8], 1); d.t = num(r[9]); d.firing = num(r[10]); d.param = num(r[12]);
      if (r.length >= 19) {
        const tier = Math.max(1, Math.min(5, num(r[13], 1) | 0));
        if (tier !== d.tier) { d.rig.setTier?.(tier, d.tier > 0); d.tier = tier; }
        d.owner = num(r[14]); d.spent = num(r[15]); d.charge = num(r[16]); d.active = !!num(r[17]);
        d.dead = !!num(r[18]);
      }
      if ((d.hp01 <= 0 || d.dead) && !d.destroyed && (/^turret_|^barricade|^tw_/.test(d.kind))) { d.destroyed = true; try { d.rig.destroy?.(); } catch { /* ignore */ } }
      if (d.shield) d.shield.alive = d.hp01 > 0;
      const fs = num(r[11]);
      if (fs > d.fireSeq) { d.rig.fire?.(); }
      d.fireSeq = fs;
    }
    for (const [nid, d] of this.map) if (!this.seen.has(nid)) this._remove(d);
  }

  _remove(d) {
    this.group.remove(d.rig.root);
    if (d.shield) this.ctx.projectiles?.removeShield(d.shield);
    d.rig.dispose?.();
    this.map.delete(d.nid);
  }

  /** Live tower puppets for the upgrade UI: [{nid, towerId, tdef, sdef, name, tier, owner, spent, position, hp01}] */
  towers() {
    const out = this.towerList; out.length = 0;
    for (const d of this.map.values()) if (d.tdef && !d.destroyed && d.tier > 0) out.push(d);
    return out;
  }

  update(dt) {
    for (const d of this.map.values()) {
      d.t += dt;
      d.hit = (d.hit || 0) - dt;
      d.aimYaw = dampAngle(d.aimYaw, d.tAimYaw, 14, dt);
      d.aimPitch += (d.tAimPitch - d.aimPitch) * Math.min(1, dt * 14);
      const rig = d.rig;
      if (d.unit) {
        // 10 Hz rows: glide toward the newest position
        d.pos.lerp(d.tPos, Math.min(1, dt * 10));
        d.yaw = dampAngle(d.yaw, d.tYaw, 10, dt);
        rig.root.position.copy(d.pos);
        rig.root.rotation.set(0, d.yaw, 0);
        if (d.kind === 'unit_craft') rig.root.rotateZ(d.aimPitch);
      }
      try {
        if (d.tdef || d.unit) {
          const s = d.state;
          s.aimYaw = d.aimYaw; s.aimPitch = d.aimPitch; s.firing = !!d.firing; s.deployT = Math.min(1, d.t * 1.6); s.hp01 = d.hp01; s.time = d.t;
          s.charge = d.charge; s.active = d.active; s.radius = d.param; s.speed = d.param; s.spin = d.active || d.firing ? 1 : 0.2; s.tier = d.tier; s.welding = !!d.firing;
          if (d.kind === 'mine') rig.update?.(dt, { armed: d.t > 1.2, time: d.t });
          else rig.update?.(dt, s);
          continue;
        }
        switch (d.kind) {
          case 'barricade': rig.update?.(dt, { hp01: d.hp01, deployT: Math.min(1, d.t * 3) }); break;
          case 'shield_dome': rig.update?.(dt, { t: d.t, hp01: d.hp01, hit: d.hit > 0 }); break;
          case 'mine': rig.update?.(dt, { armed: d.t > 1, time: d.t }); break;
          case 'drop_pod': rig.update?.(dt, { t: d.t, landed: true, open: true }); break;
          case 'repair_drone': rig.update?.(dt, { time: d.t, welding: true }); break;
        }
      } catch (e) { /* a broken prop must not kill the frame */ }
    }
  }

  dispose() {
    for (const d of [...this.map.values()]) this._remove(d);
    this.ctx.scene.remove(this.group);
  }
}
