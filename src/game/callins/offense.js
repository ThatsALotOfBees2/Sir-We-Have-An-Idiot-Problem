// Expansion OFFENSIVE call-ins (data/callins.js). One handler per kind:
//   handler(S, def, pos, dir, pid)   S = Stratagems instance, pos = beacon (ground), dir = throw dir (xz unit)
// Host / solo only (Stratagems._resolve). All damage goes through ctx.enemies.damage /
// ctx.projectiles.explode with source 'stratagem'; friendly fire via common.squadFF; gates, core
// and towers are never damaged. Visuals: ctx.effects (pooled, replicated to co-op clients).
import * as THREE from 'three';
import { PROP_FACTORIES } from '../../models/props.js';
import { blast, areaDamage, every, grounded, streak, inDisc, sideOf, squadFF } from './common.js';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3();
const LS = { pos: new THREE.Vector3(), dir: new THREE.Vector3(), right: new THREE.Vector3(), width: 0 };
const fx = (ctx) => ctx.effects;
const alive = (e) => e.alive && !e.untargetable && !e.holo;

/** Strongest robot (by hp) in radius not in `skip`. */
function toughest(ctx, pos, r, skip = null) {
  let best = null;
  for (const e of ctx.enemies.query(pos, r)) if (alive(e) && !(skip && skip.has(e)) && (!best || e.hp > best.hp)) best = e;
  return best;
}

export const OFFENSE_HANDLERS = {
  // ---- orbital shells walking along the throw direction
  walking(S, def, pos, dir) {
    const ctx = S.ctx, P = def.params;
    let k = 0;
    every(S, (dt, t) => {
      while (k < P.shells && t >= k * P.interval) {
        const at = grounded(ctx, _a.copy(pos).addScaledVector(dir, k * P.spacing));
        streak(ctx, at);
        blast(ctx, at.clone().setY(at.y + 0.5), P.radius, P.damage, { type: P.damageType });
        k++;
      }
      return k < P.shells;
    });
  },

  // ---- random shells in a disc over time
  scatter(S, def, pos) {
    const ctx = S.ctx, P = def.params;
    let k = 0;
    every(S, (dt, t) => {
      while (k < P.shells && t >= (k / P.shells) * P.duration) {
        const at = grounded(ctx, inDisc(pos, P.radius, _a));
        streak(ctx, at);
        blast(ctx, at.clone().setY(at.y + 0.5), P.blast, P.damage, { type: P.damageType });
        k++;
      }
      return k < P.shells;
    });
  },

  // ---- corrosive acid cloud: DoT that ignores armour + armour shred
  gas(S, def, pos) {
    const ctx = S.ctx, P = def.params;
    blast(ctx, pos.clone().setY(pos.y + 0.5), P.radius * 0.5, P.impactDamage, { type: P.damageType, color: 0x9be04a });
    S.addZone(pos, P.radius, P.duration, 0x9be04a, 'gas');
    ctx.audio?.play('acid_sizzle', { position: pos });
    let tick = 0, puff = 0;
    every(S, (dt, t) => {
      tick -= dt; puff -= dt;
      if (puff <= 0) {
        puff = 0.45;
        for (let i = 0; i < 3; i++) fx(ctx).smoke(grounded(ctx, inDisc(pos, P.radius * 0.85, _a)).setY(pos.y + 0.6), { scale: 3.2, duration: 2.4 });
      }
      if (tick <= 0) {
        tick = 0.25;
        for (const e of ctx.enemies.query(pos, P.radius)) {
          if (e.flying && e.position.y - pos.y > 5) continue;
          ctx.enemies.applyStatus(e, 'shred', P.shred, 0.6);
          ctx.enemies.damage(e, P.dps * 0.25, { type: P.damageType, source: 'stratagem', splash: true, point: e.position });
        }
        for (const p of ctx.targets.list) if (p.kind === 'player' && p.alive && p.position.distanceTo(pos) < P.radius) p.takeDamage(P.dps * 0.2 * 0.25, { type: 'fire', source: 'stratagem', point: pos });
      }
      return t < P.duration;
    });
  },

  // ---- EMP shells: stun, energy damage, knock out frontal shields
  empbarrage(S, def, pos, dir) {
    const ctx = S.ctx, P = def.params;
    let k = 0;
    every(S, (dt, t) => {
      while (k < P.shells && t >= k * P.interval) {
        const at = grounded(ctx, _a.copy(pos).addScaledVector(dir, (k - (P.shells - 1) / 2) * P.spacing)).clone();
        streak(ctx, at, 0xa58bff, 3);
        fx(ctx).explosion(at.clone().setY(at.y + 1), P.radius, { color: 0x9a7bff });
        ctx.enemies.stun(at, P.radius, P.stun);
        for (const e of ctx.enemies.query(at, P.radius)) {
          if (e.shieldHp > 0) { e.shieldHp = 0; e.shieldRegenT = e.def.shield?.regenDelay ?? 6; e.rig.setShield?.(0); }
          ctx.enemies.damage(e, P.damage, { type: P.damageType, source: 'stratagem', splash: true, point: e.position });
        }
        ctx.audio?.play('ems_blast', { position: at });
        k++;
      }
      return k < P.shells;
    });
  },

  // ---- incendiary shells leaving fire patches
  thermite(S, def, pos) {
    const ctx = S.ctx, P = def.params;
    const patches = [];
    let k = 0, tick = 0;
    S.addZone(pos, P.radius, P.patchTime + P.shells * P.interval, 0xff7020, 'fire');
    every(S, (dt, t) => {
      while (k < P.shells && t >= k * P.interval) {
        const at = grounded(ctx, inDisc(pos, P.radius - 1, _a)).clone();
        streak(ctx, at, 0xff8040);
        blast(ctx, at.clone().setY(at.y + 0.5), P.blast, P.damage, { type: P.damageType, color: 0xff6010 });
        fx(ctx).fire(at, P.patch, P.patchTime);
        patches.push({ at, t: P.patchTime });
        if (k === 0) ctx.audio?.play('napalm', { position: at });
        k++;
      }
      tick -= dt;
      const doTick = tick <= 0;
      if (doTick) tick = 0.25;
      for (let i = patches.length - 1; i >= 0; i--) {
        const p = patches[i];
        p.t -= dt;
        if (p.t <= 0) { patches.splice(i, 1); continue; }
        if (!doTick) continue;
        areaDamage(ctx, p.at, P.patch, P.dps * 0.25, P.damageType, (e) => !e.flying);
        for (const pl of ctx.targets.list) if (pl.kind === 'player' && pl.alive && pl.position.distanceTo(p.at) < P.patch) pl.takeDamage(P.dps * 0.2 * 0.25, { type: 'fire', source: 'stratagem', point: p.at });
      }
      return k < P.shells || patches.length > 0;
    });
  },

  // ---- smoke wall: robots cannot shoot through it (EnemyManager._los -> Stratagems.smokeBlocks)
  smoke(S, def, pos) {
    const ctx = S.ctx, P = def.params;
    S.addZone(pos, P.radius, P.duration, 0xc8ccd0, 'smoke');
    ctx.audio?.play('robot_smoke', { position: pos, pitch: 0.7 });
    let puff = 0, tick = 0;
    every(S, (dt, t) => {
      puff -= dt; tick -= dt;
      if (puff <= 0) {
        puff = 0.5;
        const n = t < 1 ? 10 : 5;
        for (let i = 0; i < n; i++) fx(ctx).smoke(grounded(ctx, inDisc(pos, P.radius * 0.9, _a)).setY(pos.y + 0.5 + Math.random() * 2.5), { scale: 5, duration: 3.5 });
      }
      if (tick <= 0) { tick = 0.3; for (const e of ctx.enemies.query(pos, P.radius)) ctx.enemies.applyStatus(e, 'slow', P.slow, 0.5); }
      return t < P.duration;
    });
  },

  // ---- gunship cannon line along the throw direction
  gunrun(S, def, pos, dir) {
    const ctx = S.ctx, P = def.params;
    const side = sideOf(dir, new THREE.Vector3());
    let k = 0;
    ctx.audio?.play('gunship_cannon', { position: pos, volume: 1 });
    every(S, (dt, t) => {
      while (k < P.rounds && t >= (k / P.rounds) * P.duration) {
        const along = (k / (P.rounds - 1) - 0.5) * P.length;
        const at = grounded(ctx, _a.copy(pos).addScaledVector(dir, along).addScaledVector(side, (Math.random() - 0.5) * P.jitter)).clone();
        const from = _b.copy(pos).addScaledVector(dir, along - 26).setY(pos.y + 26);
        fx(ctx).tracer(from, at, { color: 0xffc860, width: 2.2 });
        blast(ctx, at.clone().setY(at.y + 0.3), P.radius, P.damage, { type: P.damageType, visual: k % 3 === 0 });
        if (k % 3) fx(ctx).impact(at, _c.set(0, 1, 0), 'dirt');
        if (k % 6 === 0) ctx.audio?.play('gunship_cannon', { position: at, volume: 0.7 });
        k++;
      }
      return k < P.rounds;
    });
  },

  // ---- canister of bomblets over an ellipse oriented along the throw
  cluster(S, def, pos, dir) {
    const ctx = S.ctx, P = def.params;
    const side = sideOf(dir, new THREE.Vector3());
    fx(ctx).explosion(pos.clone().setY(pos.y + 14), 2, { color: 0xffd080, shake: false });
    let k = 0;
    every(S, (dt, t) => {
      while (k < P.bomblets && t >= 0.25 + (k / P.bomblets) * P.spread) {
        const a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random());
        const at = grounded(ctx, _a.copy(pos).addScaledVector(dir, Math.cos(a) * r * P.length / 2).addScaledVector(side, Math.sin(a) * r * P.width / 2)).clone();
        blast(ctx, at.setY(at.y + 0.4), P.radius, P.damage, { type: P.damageType });
        k++;
      }
      return k < P.bomblets;
    });
  },

  // ---- one huge bomb
  bigbomb(S, def, pos) {
    const ctx = S.ctx, P = def.params;
    const at = pos.clone().setY(pos.y + 0.6);
    blast(ctx, at, P.radius, P.damage, { type: P.damageType });
    fx(ctx).explosion(at, P.radius * 0.7, { color: 0xff7030 });
    fx(ctx).light(at.clone().setY(at.y + 4), 0xffa050, 30, 0.6, 60);
    for (let i = 0; i < 6; i++) fx(ctx).smoke(inDisc(pos, 4, _a).setY(pos.y + 2 + i * 2), { scale: 6, duration: 6 });
    fx(ctx).shake(1.2, 0.9);
    ctx.audio?.play('explosion_big', { position: at, volume: 1 });
  },

  // ---- lane artillery creeping toward the spawn (decreasing lane distance)
  creeping(S, def, pos) {
    const ctx = S.ctx, P = def.params, lane = ctx.world.lane;
    const d0 = lane.project(pos).dist;
    let row = 0;
    every(S, (dt, t) => {
      while (row < P.rows && t >= row * P.rowInterval) {
        const d = Math.max(2, d0 - row * P.rowSpacing);
        lane.sample(d, LS);
        const w = Math.max(4, (LS.width || lane.widthAt?.(d) || 12) - 2);
        for (let i = 0; i < P.perRow; i++) {
          const lat = (i / (P.perRow - 1) - 0.5) * w + (Math.random() - 0.5) * 1.5;
          const at = grounded(ctx, lane.pointAt(d + (Math.random() - 0.5) * 2, lat, _a)).clone();
          streak(ctx, at, 0xffa050, 2);
          blast(ctx, at.setY(at.y + 0.5), P.radius, P.damage, { type: P.damageType });
        }
        ctx.audio?.play('mortar_whistle', { position: lane.pointAt(d, 0, _b) });
        if (row < P.rows - 1) S.addZone(lane.pointAt(Math.max(2, d - P.rowSpacing), 0, new THREE.Vector3()), P.rowSpacing * 0.8, P.rowInterval, 0xff5a3c, 'strike');
        row++;
      }
      return row < P.rows;
    });
  },

  // ---- flak bursts in the air: flyers take the most, ground shrapnel less
  airburst(S, def, pos) {
    const ctx = S.ctx, P = def.params;
    let k = 0;
    every(S, (dt, t) => {
      while (k < P.shells && t >= (k / P.shells) * P.duration) {
        const at = inDisc(pos, P.radius, _a).clone();
        at.y = ctx.world.groundHeight(at.x, at.z) + P.height;
        fx(ctx).explosion(at, P.burst * 0.5, { color: 0xffd080, shake: false });
        fx(ctx).sparks(at, 10, 0xffd080);
        const g = _b.set(at.x, at.y - P.height, at.z);
        for (const e of ctx.enemies.query(at, P.burst + 3)) {
          if (!alive(e)) continue;
          if (e.flying) { if (e.position.distanceTo(at) - e.radius < P.burst) ctx.enemies.damage(e, P.damage * P.airMult, { type: P.damageType, source: 'stratagem', splash: true, point: e.position }); }
          else if (Math.hypot(e.position.x - g.x, e.position.z - g.z) < P.burst) ctx.enemies.damage(e, P.damage * P.groundMult, { type: P.damageType, source: 'stratagem', splash: true, point: e.position });
        }
        squadFF(ctx, g, P.burst, P.damage * P.groundMult);
        ctx.audio?.play('explosion_small', { position: at });
        k++;
      }
      return k < P.shells;
    });
  },

  // ---- orbital laser that chases the toughest robot inside the zone
  laser(S, def, pos) {
    const ctx = S.ctx, P = def.params;
    const spot = pos.clone();
    let target = null, retarget = 0, tick = 0, beam = 0;
    S.addZone(pos, P.radius, P.duration, 0xff3020, 'strike');
    ctx.audio?.play('laser_sweep', { position: pos });
    every(S, (dt, t) => {
      retarget -= dt; tick -= dt; beam -= dt;
      if (retarget <= 0 || !target?.alive) { retarget = 1; target = toughest(ctx, pos, P.radius); }
      if (target?.alive) {
        _a.copy(target.position);
        if (_a.distanceTo(pos) > P.radius) _a.sub(pos).setLength(P.radius).add(pos);
        _a.sub(spot); _a.y = 0;
        const step = P.speed * dt;
        if (_a.length() > step) _a.setLength(step);
        spot.add(_a);
      }
      grounded(ctx, spot);
      if (beam <= 0) {
        beam = 0.1;
        fx(ctx).beam(_b.copy(spot).setY(spot.y + 160), spot, { color: 0xff3020, duration: 0.12, width: 5 });
        fx(ctx).impact(spot, _c.set(0, 1, 0), 'energy');
      }
      if (tick <= 0) {
        tick = 0.1;
        for (const e of ctx.enemies.query(spot, P.spot)) ctx.enemies.damage(e, P.dps * 0.1, { type: P.damageType, source: 'stratagem', splash: true, point: e.position });
        for (const pl of ctx.targets.list) if (pl.kind === 'player' && pl.alive && pl.position.distanceTo(spot) < P.spot) pl.takeDamage(P.dps * 0.1 * 0.1, { type: 'energy', source: 'stratagem', point: spot });
      }
      return t < P.duration;
    });
  },

  // ---- hunter-killer drones (replicated as 'unit_drone' rows)
  drones(S, def, pos) {
    const ctx = S.ctx, P = def.params;
    ctx.audio?.play('pod_land', { position: pos });
    for (let i = 0; i < P.drones; i++) {
      let rig = null;
      try { rig = (PROP_FACTORIES.tower_drone || PROP_FACTORIES.repair_drone)({}); } catch { rig = null; }
      if (!rig) continue;
      const a = (i / P.drones) * Math.PI * 2;
      rig.root.position.set(pos.x + Math.cos(a) * 2, pos.y + 2, pos.z + Math.sin(a) * 2);
      S.group.add(rig.root);
      const st = { t: 0, cd: 0.4 + i * 0.15, target: null, re: 0, seq: 0, firing: 0 };
      const nid = S.nextNid();
      const loop = i === 0 ? ctx.audio?.loop?.('drone_buzz', { position: rig.root.position, volume: 0.5 }) || null : null;
      S.deployables.push({
        net: () => [...S._netRow(nid, 'unit_drone', rig.root, { firing: st.firing > 0, fireSeq: st.seq }), 1, 0, 0, 0, 1, 0],
        update: (dt) => {
          st.t += dt; st.cd -= dt; st.re -= dt; st.firing -= dt;
          if (st.re <= 0 || !st.target?.alive) {
            st.re = 0.8;
            let best = null, bs = -Infinity;
            for (const e of ctx.enemies.query(pos, P.range)) {
              if (!alive(e) || e.cloak > 0.7) continue;
              const s = (e.flying ? 600 : 0) + (e.def.attack?.type === 'sniper' || e.typeId === 'sniper' ? 500 : 0) - e.position.distanceTo(rig.root.position) * 4 + i * 3;
              if (s > bs) { bs = s; best = e; }
            }
            st.target = best;
          }
          const r = rig.root.position;
          if (st.target) _a.copy(st.target.position).add(_b.set(Math.cos(st.t * 1.3 + a) * 4, 0, Math.sin(st.t * 1.3 + a) * 4));
          else _a.set(pos.x + Math.cos(st.t * 0.8 + a) * 6, 0, pos.z + Math.sin(st.t * 0.8 + a) * 6);
          _a.y = Math.max(ctx.world.groundHeight(_a.x, _a.z) + 5, (st.target?.position.y || 0) + 4);
          _b.subVectors(_a, r);
          const d = _b.length(), step = P.speed * dt;
          if (d > 0.01) r.addScaledVector(_b, Math.min(1, step / d));
          if (_b.x || _b.z) rig.root.rotation.y = Math.atan2(_b.x, _b.z);
          if (st.target && st.cd <= 0 && st.target.position.distanceTo(r) < 14) {
            st.cd = P.rate; st.seq++; st.firing = 0.15;
            _c.copy(st.target.position).setY(st.target.position.y + st.target.height * 0.5);
            fx(ctx).beam(r, _c, { color: 0x60d0ff, duration: 0.08, width: 1.2, jagged: true });
            ctx.enemies.damage(st.target, P.damage, { type: P.damageType, source: 'stratagem', point: _c.clone() });
            if (st.seq % 3 === 1) ctx.audio?.play('drone_zap', { position: r, volume: 0.6 });
          }
          loop?.setPosition(r);
          rig.update?.(dt, { time: st.t, firing: st.firing > 0, active: true, spin: 1 });
          return st.t < P.duration;
        },
        remove: () => { loop?.stop(0.3); fx(ctx).sparks(rig.root.position, 6, 0x60d0ff); S.group.remove(rig.root); rig.dispose?.(); },
      });
    }
  },

  // ---- tactical warhead
  nuke(S, def, pos) {
    const ctx = S.ctx, P = def.params;
    const at = pos.clone().setY(pos.y + 1);
    const mult = ctx.mods.stats.explosiveDamageMult;
    for (const e of ctx.enemies.query(pos, P.radius + 1)) {
      const d = Math.max(0, e.position.distanceTo(pos) - e.radius);
      if (d > P.radius) continue;
      ctx.enemies.damage(e, P.damage * (1 - (d / P.radius) * 0.6) * (e.isBoss ? P.bossMult : 1) * mult, { type: P.damageType, source: 'stratagem', splash: true, point: e.position });
    }
    // friendly fire: lethal near the centre, nothing past 80% of the radius
    for (const t of ctx.targets.list) {
      if (t.kind !== 'player' || !t.alive) continue;
      const d = t.position.distanceTo(pos);
      if (d < P.radius * 0.8) t.takeDamage(P.ffDamage * (1 - d / (P.radius * 0.8)) + 40, { type: 'explosive', source: 'stratagem', point: pos });
    }
    fx(ctx).beam(at.clone().setY(at.y + 220), at, { color: 0xfff0c0, duration: 0.6, width: 22 });
    fx(ctx).explosion(at, P.radius * 0.6, { color: 0xffb060 });
    fx(ctx).explosion(at.clone().setY(at.y + 10), P.radius * 0.45, { color: 0xff7030, shake: false });
    fx(ctx).light(at.clone().setY(at.y + 12), 0xfff0d0, 60, 1.4, 120);
    for (let i = 0; i < 10; i++) fx(ctx).smoke(inDisc(pos, P.radius * 0.6, _a).setY(pos.y + 2 + Math.random() * 18), { scale: 9, duration: 8 });
    fx(ctx).shake(2, 1.8);
    ctx.audio?.play('nuke_blast', { position: at, volume: 1 });
    ctx.events.emit('announce', { title: 'Sunbreaker detonated', subtitle: 'Count your squad. Then your robots.', kind: 'boss' });
  },

  // ---- robot-hacking virus: hacked robots freeze and zap their friends
  virus(S, def, pos) {
    const ctx = S.ctx, P = def.params;
    const hacked = new Set();
    for (const e of ctx.enemies.query(pos, P.radius)) { if (!alive(e)) continue; hacked.add(e); e.hackedT = P.duration * (e.isBoss ? 0.3 : 1); }
    ctx.enemies.stun(pos, P.radius, P.duration);
    fx(ctx).explosion(pos.clone().setY(pos.y + 1), P.radius * 0.6, { color: 0x40ff90, shake: false });
    ctx.audio?.play('robot_hack', { position: pos });
    let tick = 0;
    every(S, (dt, t) => {
      tick -= dt;
      if (tick > 0) return t < P.duration;
      tick = P.rate;
      for (const h of hacked) {
        if (!h.alive || t > h.hackedT) { hacked.delete(h); continue; }
        fx(ctx).sparks(_a.copy(h.position).setY(h.position.y + h.height * 0.8), 3, 0x40ff90);
        let best = null, bd = P.reach;
        for (const e of ctx.enemies.query(h.position, P.reach)) {
          if (e === h || hacked.has(e) || !alive(e)) continue;
          const d = e.position.distanceTo(h.position);
          if (d < bd) { bd = d; best = e; }
        }
        if (!best) continue;
        _a.copy(h.position).setY(h.position.y + h.height * 0.7);
        _b.copy(best.position).setY(best.position.y + best.height * 0.5);
        fx(ctx).beam(_a, _b, { color: 0x40ff90, duration: 0.12, width: 1, jagged: true });
        ctx.enemies.damage(best, P.zap, { type: P.damageType, source: 'stratagem', point: _b.clone() });
      }
      return t < P.duration && hacked.size > 0;
    });
  },

  // ---- gravity well then collapse (lane-space pull like the Gravity tower; never through gates)
  gravity(S, def, pos) {
    const ctx = S.ctx, P = def.params, lane = ctx.world.lane;
    const pr = lane.project(pos);
    let hum = 0, arcs = 0;
    S.addZone(pos, P.radius, P.duration, 0xb070ff, 'strike');
    every(S, (dt, t) => {
      hum -= dt; arcs -= dt;
      if (t >= P.duration) {
        blast(ctx, pos.clone().setY(pos.y + 1), P.collapse, P.damage, { type: P.damageType, color: 0xb070ff });
        fx(ctx).shake(0.8, 0.5);
        ctx.audio?.play('explosion_big', { position: pos, pitch: 1.3 });
        return false;
      }
      for (const e of ctx.enemies.query(pos, P.radius)) {
        if (!e.alive || e.flying) continue;
        const k = P.pull * dt * (e.isBoss ? 0.25 : e.def.radius >= 1.5 ? 0.45 : 1);
        const dd = pr.dist - e.pathDist, dl = pr.lateral - e.lateral;
        if (Math.abs(dd) > 0.6) {
          let nd = e.pathDist + Math.sign(dd) * Math.min(Math.abs(dd), k);
          if (dd > 0) { const b = ctx.targets.nextBlocker(e.pathDist, e.lateral); if (b) nd = Math.min(nd, Math.max(e.pathDist, b.pathDist - e.radius - 0.7)); }
          e.pathDist = nd;
        }
        if (Math.abs(dl) > 0.6) e.lateral += Math.sign(dl) * Math.min(Math.abs(dl), k * 0.7);
        ctx.enemies.applyStatus(e, 'slow', 0.7, 0.3);
      }
      if (arcs <= 0) {
        arcs = 0.2;
        const a = Math.random() * Math.PI * 2;
        _a.set(pos.x + Math.cos(a) * P.radius, pos.y + 0.5 + Math.random() * 3, pos.z + Math.sin(a) * P.radius);
        fx(ctx).beam(_a, _b.copy(pos).setY(pos.y + 1.5), { color: 0xb070ff, duration: 0.18, width: 1.4, jagged: true });
      }
      if (hum <= 0) { hum = 1.2; ctx.audio?.play('gravity_hum', { position: pos }); }
      return true;
    });
  },

  // ---- flash freeze, then chill (slow + vulnerable)
  cryo(S, def, pos) {
    const ctx = S.ctx, P = def.params;
    fx(ctx).explosion(pos.clone().setY(pos.y + 1), P.radius * 0.8, { color: 0x80e0ff });
    for (let i = 0; i < 6; i++) fx(ctx).smoke(inDisc(pos, P.radius * 0.7, _a).setY(pos.y + 0.6), { scale: 3.5, duration: 3 });
    ctx.enemies.stun(pos, P.radius, P.freeze);
    for (const e of ctx.enemies.query(pos, P.radius)) {
      if (!alive(e)) continue;
      ctx.enemies.applyStatus(e, 'slow', P.slow, P.freeze + P.chill);
      ctx.enemies.applyStatus(e, 'vuln', P.vuln, P.freeze + P.chill);
      ctx.enemies.damage(e, P.damage, { type: P.damageType, source: 'stratagem', splash: true, point: e.position });
    }
    S.addZone(pos, P.radius, P.freeze, 0x80e0ff, 'strike');
    ctx.audio?.play('cryo_freeze', { position: pos });
  },

  // ---- four railcannon slugs on the toughest robots
  railsalvo(S, def, pos) {
    const ctx = S.ctx, P = def.params;
    let k = 0;
    const hitOnce = new Set();
    every(S, (dt, t) => {
      while (k < P.shots && t >= k * P.interval) {
        let e = toughest(ctx, pos, P.searchRadius, hitOnce);
        if (!e) e = toughest(ctx, pos, P.searchRadius);
        const at = e ? e.position.clone() : inDisc(pos, 4, new THREE.Vector3());
        if (e) hitOnce.add(e);
        fx(ctx).beam(at.clone().setY(at.y + 200), at.clone().setY(at.y + 1), { color: 0xff3020, duration: 0.35, width: 8 });
        if (e) ctx.enemies.damage(e, P.damage, { type: P.damageType, source: 'stratagem', point: at });
        fx(ctx).explosion(at, 3);
        ctx.audio?.play('railcannon_charge', { position: at, pitch: 1.4, volume: 0.7 });
        k++;
      }
      return k < P.shots;
    });
  },
};
