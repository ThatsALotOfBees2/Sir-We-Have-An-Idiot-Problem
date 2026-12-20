// Gates, the core and shop terminals. Contract: ARCHITECTURE.md.
import * as THREE from 'three';
import { BALANCE } from '../data/balance.js';
import { PROP_FACTORIES } from '../models/props.js';
import { disposeObject } from '../core/utils.js';

const GATE_SHIELD_TOP = 5.3; // top of the gate's energy shield (m); see models/props/gate.js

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
      const entry = { index, cp, gate, baseHp, maxHp: baseHp, hp: baseHp, destroyed: false, terminal: null, lastHitSound: 0, lastAlarm: -99, shieldDownT: 0 };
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
    // co-op client: gate state mirrors the host (applyNet)
    this.remote = !!ctx.net?.isClient;
    this.refreshMaxHp();
  }
  /** Knock gate i's energy shield offline for `seconds` (EMP / hacker robots): bolts and beams pass while it's down. */
  shieldDown(i, seconds) {
    const g = this.list[i];
    if (!g || g.destroyed || this.remote || !(seconds > 0)) return;
    if (g.shieldDownT <= 0) { this.ctx.audio?.play('dome_break', { position: g.cp.position, volume: 0.9, pitch: 0.7 }); this.ctx.events.emit('notify', { text: 'Gate shield offline!', kind: 'bad', duration: 2, team: true }); }
    g.shieldDownT = Math.max(g.shieldDownT, seconds);
  }
  /** Co-op client: g = [[hp, maxHp, destroyed01, shieldDownT], ...], activeIndex from the host. */
  applyNet(g, activeIndex) {
    const ctx = this.ctx;
    for (let i = 0; i < this.list.length && i < g.length; i++) {
      const e = this.list[i], r = g[i];
      if (!Array.isArray(r)) continue;
      const hp = +r[0] || 0, maxHp = Math.max(1, +r[1] || e.maxHp), dead = !!r[2];
      if (hp < e.hp - 1 && !dead) e.gate.hit?.(null);
      if (dead && !e.destroyed) { e.destroyed = true; e.gate.destroy?.(); ctx.audio?.play('gate_destroyed'); ctx.events.emit('gate:destroyed', { index: i }); }
      else if (!dead && e.destroyed) { e.destroyed = false; e.gate.rebuild?.(); ctx.audio?.play('gate_rebuilt'); ctx.events.emit('gate:rebuilt', { index: i, hp, maxHp }); }
      e.hp = hp; e.maxHp = maxHp; e.shieldDownT = +r[3] || 0;
    }
    const ai = Math.max(0, Math.min(this.list.length - 1, activeIndex | 0));
    if (ai !== this.activeIndex) { this.activeIndex = ai; ctx.events.emit('chokepoint:active', { index: ai }); }
  }
  active() { return this.list[this.activeIndex] || this.list[this.list.length - 1]; }
  refreshMaxHp() {
    if (this.remote) return;
    const m = this.ctx.mods.stats.gateMaxHpMult;
    for (const g of this.list) { const k = g.hp / g.maxHp; g.maxHp = g.baseHp * m; if (!g.destroyed) g.hp = g.maxHp * k; }
  }
  damageGate(i, amount, info = {}) {
    const g = this.list[i];
    if (!g || g.destroyed || this.remote) return;
    const ctx = this.ctx;
    amount *= 1 - Math.min(0.8, ctx.mods.stats.gateArmor);
    if (this.absorb) { amount = this.absorb(i, amount, info); if (!(amount > 0)) return; } // tower gate shields (game/towers)
    g.hp -= amount;
    g.gate.hit?.(info.point);
    if (this.time - g.lastHitSound > 0.15) { g.lastHitSound = this.time; ctx.audio?.play('gate_hit', { position: g.cp.position, volume: 0.6 }); }
    if (this.time - g.lastAlarm > 15 && g.hp < g.maxHp * 0.35) {
      g.lastAlarm = this.time;
      ctx.audio?.play('gate_alarm');
      ctx.events.emit('notify', { text: `Gate ${i + 1} is failing!`, kind: 'warn', team: true });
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
    if (!g || g.destroyed || this.remote) return 0;
    const before = g.hp;
    g.hp = Math.min(g.maxHp, g.hp + g.maxHp * fraction);
    if (g.hp > before) this.ctx.events.emit('gate:repaired', { index: i, hp: g.hp, maxHp: g.maxHp });
    return g.hp - before;
  }
  repairAll(fraction) { for (const g of this.list) this.repairGate(g.index, fraction); }
  /**
   * Does a standing gate's wall + energy shield block the segment from -> to?
   * Robots' beams and bolts can't pass through it (lobbed mortars arc over it).
   * Writes the crossing point into `out` (optional) and returns the gate entry, or null.
   */
  shieldBlock(from, to, out = null) {
    for (const g of this.list) {
      if (g.destroyed || g.shieldDownT > 0) continue;
      const cp = g.cp, f = cp.forward, p = cp.position;
      const d0 = (from.x - p.x) * f.x + (from.z - p.z) * f.z;
      const d1 = (to.x - p.x) * f.x + (to.z - p.z) * f.z;
      if ((d0 > 0) === (d1 > 0)) continue;
      const t = d0 / (d0 - d1);
      const x = from.x + (to.x - from.x) * t, y = from.y + (to.y - from.y) * t, z = from.z + (to.z - from.z) * t;
      if (y > GATE_SHIELD_TOP) continue;
      const lat = Math.abs((x - p.x) * cp.right.x + (z - p.z) * cp.right.z);
      if (lat > cp.width / 2 + 0.6) continue;
      if (out) out.set(x, y, z);
      return g;
    }
    return null;
  }

  /** Gates can't be rebuilt: a fallen gate means falling back for good. */
  rebuildGate() { return false; }

  repairCost(i, fraction) { return Math.ceil((fraction * 10)) * BALANCE.repairCostPer10; }
  rebuildCost() { return -1; } // rebuilding is disabled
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
      if (regen > 0 && !g.destroyed && !this.remote) g.hp = Math.min(g.maxHp, g.hp + regen * dt);
      if (g.shieldDownT > 0) g.shieldDownT = Math.max(0, g.shieldDownT - dt);
      g.gate.update(dt, { hp01: g.hp / g.maxHp, destroyed: g.destroyed, shieldOn: !g.destroyed && !(g.shieldDownT > 0), time: this.time });
      if (g.terminal) {
        const near = g.terminal.root.position.distanceTo(this.ctx.player.position) < 3;
        g.terminal.update?.(dt, { active: true, nearby: near, time: this.time });
      }
    }
  }
  dispose() {
    for (const g of this.list) this.ctx.targets.remove(g.target);
    this.ctx.scene.remove(this.group);
    for (const g of this.list) { try { g.gate.dispose?.(); g.terminal?.dispose?.(); } catch (e) { console.warn('[chokepoints] dispose', e); } }
    disposeObject(this.group);
  }
}
