// Client-side puppets of the host's stratagem deployables (turrets, mines,
// barricades, shield domes, supply pods, repair drones).
// Host entry: [nid, kindIdx, x, y, z, yaw, aimYaw, aimPitch, hp01, t, firing, fireSeq, param]
//   param = barricade width | dome radius | 0
import * as THREE from 'three';
import { PROP_FACTORIES } from '../models/props.js';
import { DEPLOY_KINDS, num, at } from './protocol.js';
import { dampAngle } from '../core/utils.js';

export class NetDeployables {
  constructor(ctx) {
    this.ctx = ctx;
    this.map = new Map();
    this.group = new THREE.Group();
    ctx.scene.add(this.group);
    this.seen = new Set();
  }

  _create(r) {
    const kind = at(DEPLOY_KINDS, num(r[1]), null);
    const f = kind && PROP_FACTORIES[kind];
    if (!f) return null;
    const param = num(r[12]);
    let rig;
    try { rig = kind === 'barricade' ? f({ width: param || 4 }) : kind === 'shield_dome' ? f({ radius: param || 6 }) : f({}); } catch (e) { console.warn('[net] deployable', kind, e); return null; }
    this.group.add(rig.root);
    const d = { nid: r[0], kind, rig, t: 0, aimYaw: num(r[6]), aimPitch: num(r[7]), tAimYaw: 0, tAimPitch: 0, hp01: 1, firing: 0, fireSeq: num(r[11]), shield: null };
    if (kind === 'shield_dome') {
      // cosmetic enemy bolts stop at the dome on this client too
      d.shield = this.ctx.projectiles?.addShield({ center: rig.root.position, radius: param || 6, alive: true, onHit: () => { d.hit = 0.15; } });
    }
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
      d.rig.root.position.set(num(r[2]), num(r[3]), num(r[4]));
      if (d.kind !== 'mine') d.rig.root.rotation.y = num(r[5]);
      d.tAimYaw = num(r[6]); d.tAimPitch = num(r[7]);
      d.hp01 = num(r[8], 1); d.t = num(r[9]); d.firing = num(r[10]);
      if (d.hp01 <= 0 && !d.destroyed && /^turret_|^barricade/.test(d.kind)) { d.destroyed = true; try { d.rig.destroy?.(); } catch { /* ignore */ } }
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

  update(dt) {
    for (const d of this.map.values()) {
      d.t += dt;
      d.hit = (d.hit || 0) - dt;
      d.aimYaw = dampAngle(d.aimYaw, d.tAimYaw, 14, dt);
      d.aimPitch += (d.tAimPitch - d.aimPitch) * Math.min(1, dt * 14);
      const rig = d.rig;
      try {
        switch (d.kind) {
          case 'turret_mg': case 'turret_mortar': case 'turret_tesla':
            rig.update?.(dt, { aimYaw: d.aimYaw, aimPitch: d.aimPitch, firing: !!d.firing, deployT: Math.min(1, d.t * 2), hp01: d.hp01, time: d.t }); break;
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
