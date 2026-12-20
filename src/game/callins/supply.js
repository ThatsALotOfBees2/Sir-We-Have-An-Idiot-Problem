// Expansion SUPPLY call-ins (data/callins.js). handler(S, def, pos, dir, pid) — host / solo only.
// The caller already paid from their OWN wallet (Stratagems._throw / remoteCall). Who benefits is
// per call-in (def.who): personal pickups go to whoever grabs them, squad effects reach every
// squad member in range, team effects (gates, towers) are shared world state.
// Pods / drones replicate through Stratagems deployable rows (drop_pod, repair_drone kinds).
import * as THREE from 'three';
import { PROP_FACTORIES } from '../../models/props.js';
import { giveBuff } from './buffs.js';
import { payAll, walletFor } from '../../net/wallets.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3();

/** Drop pod at pos with a deployable row; tick(dt, life, rig) returns false to remove. */
function pod(S, pos, tick, { maxLife = 120, smoke = true } = {}) {
  const ctx = S.ctx;
  const rig = PROP_FACTORIES.drop_pod({});
  rig.root.position.copy(pos);
  S.group.add(rig.root);
  ctx.audio?.play('pod_land', { position: pos });
  if (smoke) ctx.effects.smoke(pos, { scale: 2 });
  const nid = S.nextNid();
  let life = 0;
  S.deployables.push({
    update: (dt) => { life += dt; rig.update?.(dt, { t: life, landed: true, open: true }); return life < maxLife && tick(dt, life, rig) !== false; },
    remove: () => { S.group.remove(rig.root); rig.dispose?.(); },
    net: () => S._netRow(nid, 'drop_pod', rig.root, { t: life }),
  });
  return rig;
}

/** Call-in had nothing to act on: give the caller their Credits back and tell them. */
function refund(ctx, pid, paid, text) {
  const w = walletFor(ctx, pid);
  if (w && paid > 0) w.addCredits(paid, 'refund');
  const msg = paid > 0 ? `${text} — ${paid} Credits refunded` : text;
  if (pid && ctx.net?.isHost && pid !== ctx.net.selfPid) ctx.net.grant(pid, { k: 'buff', txt: msg, quiet: true });
  else ctx.events.emit('notify', { text: msg, kind: 'warn', duration: 2.5 });
}

/** Squad members ({pid, local, lives, out}) with their reinforcement counts. */
function squadLives(ctx) {
  const p = ctx.player;
  const out = [{ pid: ctx.net?.selfPid ?? 0, local: true, lives: p.lives | 0, out: !!p.outOfLives }];
  if (ctx.net?.isHost && ctx.net.remotes) {
    for (const r of ctx.net.remotes.values()) if (r.st) out.push({ pid: r.pid, local: false, lives: (r.st.lv ?? 0) | 0, out: !!r.st.out });
  }
  return out;
}

export const SUPPLY_HANDLERS = {
  // ---- multi-use squad crate: each squad member can pull once (until uses run out)
  crate(S, def, pos) {
    const ctx = S.ctx, P = def.params;
    const took = new Set();
    let uses = P.uses;
    pod(S, pos, () => {
      for (const who of S._playersNear(pos, 2.6)) {
        if (uses <= 0) break;
        if (took.has(who.pid)) continue;
        took.add(who.pid); uses--;
        giveBuff(ctx, who, P.grant);
      }
      return uses > 0;
    }, { maxLife: P.life });
  },

  // ---- healing station: every squad member in range heals over time
  medstation(S, def, pos) {
    const ctx = S.ctx, P = def.params;
    S.addZone(pos, P.radius, P.duration, 0x4dff9a, 'heal');
    let tick = 0, beamT = 0;
    pod(S, pos, (dt, life) => {
      tick -= dt; beamT -= dt;
      if (tick <= 0) {
        tick = 0.5;
        for (const who of S._playersNear(pos, P.radius)) {
          giveBuff(ctx, who, { heal: P.hps * 0.5, quiet: true });
          const wp = who.position || (who.local ? ctx.player.position : null);
          if (beamT <= 0 && wp) ctx.effects.beam(_a.copy(pos).setY(pos.y + 1.8), _b.copy(wp).setY(who.position.y + 1), { color: 0x4dff9a, duration: 0.25, width: 0.8 });
        }
        if (beamT <= 0) beamT = 1;
      }
      if (life < 0.1) ctx.audio?.play('heal_beam', { position: pos });
      return life < P.duration;
    }, { maxLife: P.duration + 1 });
  },

  // ---- adrenal burst: instant heal + speed for everyone in range
  stim(S, def, pos) {
    const ctx = S.ctx, P = def.params;
    ctx.effects.explosion(pos.clone().setY(pos.y + 1), 3, { color: 0x4dff9a, shake: false });
    for (const who of S._playersNear(pos, P.radius)) giveBuff(ctx, who, { heal: P.heal, sp: P.speed, spT: P.dur, txt: `Stimmed: +${P.heal} HP, +${Math.round((P.speed - 1) * 100)}% speed` });
    ctx.audio?.play('heal_beam', { position: pos, pitch: 1.3 });
  },

  // ---- three welding drones on the frontline (active) gate
  gatecrew(S, def, pos, dir, pid, paid) {
    const ctx = S.ctx, P = def.params, cps = ctx.chokepoints;
    const g = cps.active?.();
    if (!g || g.destroyed) { refund(ctx, pid, paid, 'No standing gate to repair'); return; }
    const gi = g.index;
    for (let i = 0; i < P.drones; i++) {
      const rig = PROP_FACTORIES.repair_drone({});
      const off = (i - (P.drones - 1) / 2) * 2.4;
      const base = g.cp.position.clone().addScaledVector(g.cp.forward, 1.5).addScaledVector(g.cp.right, off).setY(g.cp.position.y + 4);
      rig.root.position.copy(base);
      S.group.add(rig.root);
      const nid = S.nextNid();
      const weld = i === 0 ? ctx.audio?.loop?.('drone_weld', { position: base, volume: 0.7 }) || null : null;
      let t = 0;
      S.deployables.push({
        net: () => S._netRow(nid, 'repair_drone', rig.root, { t }),
        update: (dt) => {
          t += dt;
          if (cps.list[gi]?.destroyed) return false;
          cps.repairGate(gi, (P.amount / P.duration / P.drones) * dt);
          rig.root.position.set(base.x + Math.sin(t * 2 + i) * 0.8, base.y + Math.sin(t * 3 + i) * 0.2, base.z);
          rig.update?.(dt, { time: t, welding: true });
          if (Math.random() < dt * 8) ctx.effects.sparks(_a.copy(rig.root.position).setY(rig.root.position.y - 1.5), 2, 0xffe080);
          return t < P.duration;
        },
        remove: () => { weld?.stop(0.4); S.group.remove(rig.root); rig.dispose?.(); },
      });
    }
    ctx.events.emit('notify', { text: `Repair team on ${g.index === cps.list.length - 1 ? 'the core' : 'gate ' + (g.index + 1)}`, kind: 'good', duration: 2 });
  },

  // ---- +1 reinforcement for the squad member with the fewest (out-of-lives first)
  reinforce(S, def, pos, dir, pid) {
    const ctx = S.ctx;
    const callerPid = pid || (ctx.net?.selfPid ?? 0);
    const list = squadLives(ctx);
    list.sort((a, b) => (b.out - a.out) || (a.lives - b.lives) || ((b.pid === callerPid) - (a.pid === callerPid)));
    const who = list[0];
    pod(S, pos, (dt, life) => life < 4, { maxLife: 5 });
    ctx.effects.beam(pos.clone().setY(pos.y + 120), pos, { color: 0x4da3ff, duration: 0.5, width: 4 });
    giveBuff(ctx, who, { life: 1, txt: '+1 reinforcement' });
    // co-op: the team toast names the player (it is forwarded verbatim to every client)
    const name = !ctx.net ? 'you' : (ctx.net.playerName?.(who.pid) || 'a squad-mate');
    ctx.events.emit('notify', { text: `Reinforcement delivered to ${name}`, kind: 'good', duration: 2.5, team: !!ctx.net });
  },

  // ---- drilling cache that pays every wallet when it finishes
  cache(S, def, pos) {
    const ctx = S.ctx, P = def.params;
    let drilled = 0, sparks = 0, stalledNote = 0;
    S.addZone(pos, P.guard, P.drill, 0xffcc40, 'heal');
    pod(S, pos, (dt) => {
      const guarded = ctx.enemies.query(pos, P.guard).some((e) => e.alive && !e.flying);
      stalledNote -= dt;
      if (!guarded) drilled += dt;
      else if (stalledNote <= 0) { stalledNote = 6; ctx.events.emit('notify', { text: 'Salvage drill stalled — clear the robots', kind: 'warn', duration: 2, team: true }); }
      sparks -= dt;
      if (sparks <= 0 && !guarded) { sparks = 0.3; ctx.effects.sparks(_a.copy(pos).setY(pos.y + 0.4), 3, 0xffcc40); }
      if (drilled >= P.drill) {
        // the haul is split across the squad (no free money from stacking caches in co-op)
        const n = Math.max(1, ctx.net?.roster?.length || 1), cr = Math.round(P.credits / n), xp = Math.round(P.xp / n);
        payAll(ctx, cr, xp, 'salvage');
        ctx.events.emit('notify', { text: `Salvage cache cracked: +${cr} Credits, +${xp} XP each`, kind: 'good', duration: 3, team: true });
        ctx.audio?.play('credits', { position: pos });
        return false;
      }
      return true;
    }, { maxLife: 300 });
  },

  // ---- repair + overclock towers in range
  towerpulse(S, def, pos, dir, pid, paid) {
    const ctx = S.ctx, P = def.params;
    ctx.effects.explosion(pos.clone().setY(pos.y + 1), 4, { color: 0x4da3ff, shake: false });
    let n = 0;
    for (const T of S.towers.list) {
      if (!T.alive || T.position.distanceTo(pos) > P.radius) continue;
      T.hp = Math.min(T.maxHp, T.hp + T.maxHp * P.heal);
      T.pulseDmg = P.dmg; T.pulseRate = P.rate; T.pulseT = Math.max(T.pulseT || 0, P.dur);
      ctx.effects.beam(_a.copy(pos).setY(pos.y + 1), _b.copy(T.position).setY(T.position.y + 1.2), { color: 0x4da3ff, duration: 0.35, width: 1, jagged: true });
      n++;
    }
    ctx.audio?.play('repair_zap', { position: pos });
    if (!n) { refund(ctx, pid, paid, 'Maintenance pulse: no towers in range'); return; }
    ctx.events.emit('notify', { text: `Maintenance pulse: ${n} tower${n > 1 ? 's' : ''} patched + overclocked`, kind: 'good', duration: 2 });
  },
};
