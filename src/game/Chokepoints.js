// Gates, the core and shop terminals. Contract: ARCHITECTURE.md.
import * as THREE from 'three';
import { BALANCE } from '../data/balance.js';
import { PROP_FACTORIES } from '../models/props.js';

export class Chokepoints {
  constructor(ctx) {
    this.ctx = ctx;
    this.group = new THREE.Group();
    ctx.scene.add(this.group);
    this.time = 0;
    this.list = ctx.world.chokepoints.map((cp, index) => {
      const isCore = index === ctx.world.chokepoints.length - 1;
      const gate = PROP_FACTORIES.gate({ width: cp.width + 0.6, height: 5, isCore });
      gate.root.position.copy(cp.position);
      gate.root.rotation.y = cp.yaw;
      this.group.add(gate.root);
      const baseHp = BALANCE.gateHp[index] ?? 3000;
      const entry = { index, cp, gate, baseHp, maxHp: baseHp, hp: baseHp, destroyed: false, terminal: null, lastHitSound: 0, lastAlarm: -99 };
      const self = this;
      entry.target = ctx.targets.add({
        kind: 'gate', position: cp.position.clone(), radius: 0.8, height: 5, priority: 0,
        get alive() { return !entry.destroyed; },
        blocksPath: true, pathDist: cp.dist, halfWidth: cp.width / 2 + 2, lateral: 0, flyingIgnores: true, index,
        takeDamage: (a, info) => self.damageGate(index, a, info),
      });
      if (cp.terminalPos) {
        const t = PROP_FACTORIES.terminal({});
        t.root.position.copy(cp.terminalPos);
        t.root.rotation.y = cp.yaw + Math.PI;
        this.group.add(t.root);
        entry.terminal = t;
      }
      return entry;
    });
    this.activeIndex = 0;
    this.refreshMaxHp();
  }
  active() { return this.list[this.activeIndex] || this.list[this.list.length - 1]; }
  refreshMaxHp() {
    const m = this.ctx.mods.stats.gateMaxHpMult;
    for (const g of this.list) { const k = g.hp / g.maxHp; g.maxHp = g.baseHp * m; if (!g.destroyed) g.hp = g.maxHp * k; }
  }
  damageGate(i, amount, info = {}) {
    const g = this.list[i];
    if (!g || g.destroyed) return;
    const ctx = this.ctx;
    amount *= 1 - Math.min(0.8, ctx.mods.stats.gateArmor);
    g.hp -= amount;
    g.gate.hit?.(info.point);
    if (this.time - g.lastHitSound > 0.15) { g.lastHitSound = this.time; ctx.audio?.play('gate_hit', { position: g.cp.position, volume: 0.6 }); }
    if (this.time - g.lastAlarm > 15 && g.hp < g.maxHp * 0.35) {
      g.lastAlarm = this.time;
      ctx.audio?.play('gate_alarm');
      ctx.events.emit('notify', { text: `Gate ${i + 1} is failing!`, kind: 'warn' });
    }
    ctx.events.emit('gate:damaged', { index: i, hp: g.hp, maxHp: g.maxHp });
    if (g.hp <= 0) {
      g.hp = 0; g.destroyed = true;
      g.gate.destroy?.();
      ctx.effects.explosion(g.cp.position.clone().setY(2), 6, { color: 0xff7030 });
      ctx.audio?.play('gate_destroyed');
      const last = i === this.list.length - 1;
      ctx.events.emit('announce', { title: last ? 'CORE DESTROYED' : `GATE ${i + 1} HAS FALLEN`, subtitle: last ? '' : 'Fall back to the next chokepoint!', kind: 'bad' });
      ctx.events.emit('gate:destroyed', { index: i });
      this._updateActive();
    }
  }
  repairGate(i, fraction) {
    const g = this.list[i];
    if (!g || g.destroyed) return 0;
    const before = g.hp;
    g.hp = Math.min(g.maxHp, g.hp + g.maxHp * fraction);
    if (g.hp > before) this.ctx.events.emit('gate:repaired', { index: i, hp: g.hp, maxHp: g.maxHp });
    return g.hp - before;
  }
  repairAll(fraction) { for (const g of this.list) this.repairGate(g.index, fraction); }
  rebuildGate(i) {
    const g = this.list[i];
    if (!g || !g.destroyed || i === this.list.length - 1) return false;
    g.destroyed = false; g.hp = g.maxHp * 0.6;
    g.gate.rebuild?.();
    this.ctx.audio?.play('gate_rebuilt');
    this.ctx.events.emit('gate:rebuilt', { index: i, hp: g.hp, maxHp: g.maxHp });
    this._updateActive();
    return true;
  }
  repairCost(i, fraction) { return Math.ceil((fraction * 10)) * BALANCE.repairCostPer10; }
  rebuildCost(i) { return BALANCE.rebuildCost[i] ?? 400; }
  _updateActive() {
    const idx = this.list.findIndex((g) => !g.destroyed);
    const n = idx < 0 ? this.list.length - 1 : idx;
    if (n !== this.activeIndex) { this.activeIndex = n; this.ctx.events.emit('chokepoint:active', { index: n }); }
  }
  nearestTerminal(pos) {
    let best = null;
    for (const g of this.list) {
      if (!g.terminal) continue;
      const d = g.terminal.root.position.distanceTo(pos);
      if (!best || d < best.distance) best = { index: g.index, distance: d, position: g.terminal.root.position };
    }
    return best;
  }
  update(dt) {
    this.time += dt;
    const regen = this.ctx.mods.stats.gateRegen;
    for (const g of this.list) {
      if (regen > 0 && !g.destroyed) g.hp = Math.min(g.maxHp, g.hp + regen * dt);
      g.gate.update(dt, { hp01: g.hp / g.maxHp, destroyed: g.destroyed, shieldOn: !g.destroyed, time: this.time });
      if (g.terminal) {
        const near = g.terminal.root.position.distanceTo(this.ctx.player.position) < 3;
        g.terminal.update?.(dt, { active: true, nearby: near, time: this.time });
      }
    }
  }
  dispose() {
    for (const g of this.list) this.ctx.targets.remove(g.target);
    this.ctx.scene.remove(this.group);
    this.group.traverse((o) => { o.geometry?.dispose?.(); if (o.material && !o.material.userData?.shared) o.material.dispose?.(); });
  }
}
