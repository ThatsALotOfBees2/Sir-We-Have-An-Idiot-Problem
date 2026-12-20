// Projectiles + radius damage. Contract: ARCHITECTURE.md "game/Projectiles.js".
import * as THREE from 'three';

const _a = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Vector3();
const _g = new THREE.Vector3(), _gp = new THREE.Vector3();

export class Projectiles {
  constructor(ctx) {
    this.ctx = ctx;
    this.list = [];
    this.shields = [];
    this.group = new THREE.Group();
    ctx.scene.add(this.group);
    this.geo = new THREE.SphereGeometry(1, 8, 6);
    this.mats = new Map();
  }
  _mat(color) {
    if (!this.mats.has(color)) this.mats.set(color, new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(2.5), toneMapped: false }));
    return this.mats.get(color);
  }
  spawn(o) {
    const p = {
      team: o.team || 'enemy', position: o.position.clone(), velocity: o.velocity.clone(), gravity: o.gravity || 0,
      damage: o.damage || 0, type: o.type || 'energy', splashRadius: o.splashRadius || 0, splashDamage: o.splashDamage || 0, armorScale: o.armorScale || 0,
      radius: o.radius || 0.1, life: o.life || 5, visual: o.visual || 'bolt', source: o.source || o.team, owner: o.owner,
      fuse: o.fuse, bounce: o.bounce, onImpact: o.onImpact, alive: true, t: 0,
      // co-op: cosmetic = replica of a projectile simulated elsewhere (no damage, no splash)
      cosmetic: !!o.cosmetic,
    };
    const visScale = { bolt: 0.12, shell: 0.25, grenade: 0.12, rocket: 0.18, plasma: 0.18, mortar: 0.3, frag: 0.1 }[p.visual] || 0.12;
    const mesh = new THREE.Mesh(this.geo, this._mat(o.color ?? 0xff4040));
    mesh.scale.set(visScale, visScale, p.visual === 'bolt' ? visScale * 4 : visScale);
    mesh.position.copy(p.position);
    this.group.add(mesh);
    p.mesh = mesh;
    this.list.push(p);
    if (!p.cosmetic && this.ctx.net) { try { this.ctx.net.onProjectile?.(p, o); } catch (e) { console.warn('[projectiles] net hook', e); } }
    return p;
  }
  addShield(s) { this.shields.push(s); return s; }
  removeShield(s) { const i = this.shields.indexOf(s); if (i >= 0) this.shields.splice(i, 1); }

  /** Radius damage. team 'player' hurts robots (and the player at 35%); team 'enemy' hurts friendly targets.
   *  armorScale > 0: armour soaks the blast (x max(0.15, 1 - armor*armorScale)) - swarm-clearing ordnance like the mortar sentry. */
  explode(pos, radius, damage, { type = 'explosive', team = 'player', source = 'player', falloff = true, visual = true, color, armorScale = 0, ff = true } = {}) {
    const ctx = this.ctx;
    if (visual) {
      ctx.effects.explosion(pos, radius, { color });
      if (ctx.net?.isClient) ctx.net.localFx?.('explosion', pos, radius, { color });
    }
    if (team === 'player') {
      const mult = type === 'explosive' ? ctx.mods.stats.explosiveDamageMult : 1;
      for (const e of ctx.enemies.query(pos, radius + 1)) {
        const d = Math.max(0, e.position.distanceTo(pos) - e.radius);
        if (d > radius) continue;
        const k = (falloff ? 1 - (d / radius) * 0.6 : 1) * (armorScale ? Math.max(0.15, 1 - Math.max(0, (e.def.armor || 0) - (e.shredT > 0 ? e.shredAmt : 0)) * armorScale) : 1);
        ctx.enemies.damage(e, damage * k * mult, { type, source, point: e.position, splash: true });
      }
      const pd = ctx.player.position.distanceTo(pos);
      if (ff && pd < radius * 0.8 && source !== 'player_safe' && source !== 'turret') ctx.player.takeDamage(damage * 0.35 * (1 - pd / radius) * 0.5, pos, { type });
    } else {
      for (const t of ctx.targets.within(pos, radius)) {
        const d = Math.max(0, t.position.distanceTo(pos) - (t.radius || 0));
        const k = falloff ? 1 - (d / radius) * 0.6 : 1;
        t.takeDamage(damage * k, { type, source: 'enemy', point: pos });
      }
    }
  }

  update(dt) {
    const ctx = this.ctx;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const p = this.list[i];
      p.t += dt;
      p.velocity.y -= p.gravity * dt;
      // incoming robot artillery: whistle ~1s before it lands (also on co-op replicas)
      if (p.visual === 'mortar' && p.team === 'enemy' && !p.whistled && p.velocity.y < 0 && p.position.y < -p.velocity.y * 1.1) {
        p.whistled = true;
        if (p.position.distanceTo(ctx.player.position) < 45) ctx.audio?.play('mortar_whistle', { position: p.position });
      }
      _d.copy(p.velocity).multiplyScalar(dt);
      const stepLen = _d.length();
      let hit = null; // {point, kind, enemy, target}
      if (stepLen > 0) {
        _a.copy(_d).divideScalar(stepLen);
        const wh = ctx.world.raycast(p.position, _a, stepLen + p.radius);
        if (wh) hit = { point: wh.point, normal: wh.normal, kind: 'world' };
        if (p.team === 'player') {
          const eh = ctx.enemies.raycast(p.position, _a, stepLen + p.radius, { padding: p.radius });
          if (eh && (!hit || eh.distance < p.position.distanceTo(hit.point))) hit = { point: eh.point, kind: 'enemy', enemy: eh.enemy, part: eh.part };
        } else {
          for (const s of this.shields) {
            if (!s.alive) continue;
            const inside0 = p.position.distanceTo(s.center) < s.radius;
            _c.copy(p.position).add(_d);
            const inside1 = _c.distanceTo(s.center) < s.radius;
            if (!inside0 && inside1) { hit = { point: _c.clone(), kind: 'shield' }; s.onHit?.(_c); break; }
          }
          // standing gates' energy shields stop robot bolts (lobbed mortar shells arc over them)
          if (!hit && p.visual !== 'mortar') {
            const g = ctx.chokepoints?.shieldBlock(p.position, _g.copy(p.position).add(_d), _gp);
            if (g) hit = { point: _gp.clone(), kind: 'target', target: g.target };
          }
          if (!hit || hit.kind !== 'shield') {
            for (const t of ctx.targets.list) {
              if (!t.alive || (p.cosmetic && t.remote)) continue;
              _c.copy(t.position); _c.y += (t.height || 1.6) * 0.5;
              const r = (t.radius || 0.5) + p.radius;
              // segment-sphere (cheap): closest point on step
              const ax = _c.x - p.position.x, ay = _c.y - p.position.y, az = _c.z - p.position.z;
              const tt = Math.max(0, Math.min(1, (ax * _d.x + ay * _d.y + az * _d.z) / (stepLen * stepLen)));
              const cx = p.position.x + _d.x * tt - _c.x, cy = p.position.y + _d.y * tt - _c.y, cz = p.position.z + _d.z * tt - _c.z;
              const vr = t.kind === 'gate' ? Math.max(r, (t.height || 5) * 0.6) : r;
              if (cx * cx + cy * cy + cz * cz < vr * vr) { hit = { point: p.position.clone().addScaledVector(_d, tt), kind: 'target', target: t }; break; }
            }
          }
        }
        if (!hit && p.position.y + _d.y < 0) hit = { point: _c.copy(p.position).add(_d).setY(0).clone(), kind: 'ground' };
      }
      if (p.fuse != null && p.fuse >= 0) {
        // fused grenades bounce until fuse expires
        if (hit && (hit.kind === 'world' || hit.kind === 'ground')) {
          p.velocity.multiplyScalar(0.4);
          if (hit.kind === 'ground') { p.velocity.y = Math.abs(p.velocity.y) * 0.6; p.position.y = 0.1; }
          else p.velocity.reflect(hit.normal || new THREE.Vector3(0, 1, 0));
          hit = null;
          ctx.audio?.play('grenade_bounce', { position: p.position });
        } else if (hit) hit = null;
        if (p.t >= p.fuse) hit = { point: p.position.clone(), kind: 'fuse' };
      }
      if (hit) { this._impact(p, hit); this._remove(i); continue; }
      p.position.add(_d);
      p.mesh.position.copy(p.position);
      if (p.velocity.lengthSq() > 0.01) p.mesh.lookAt(_c.copy(p.position).add(p.velocity));
      if (p.t > p.life) {
        if (p.splashRadius > 0 && !p.cosmetic) this._impact(p, { point: p.position.clone(), kind: 'air' });
        this._remove(i);
      }
    }
  }
  _impact(p, hit) {
    const ctx = this.ctx;
    if (p.cosmetic) {
      // replica: the owner's simulation sends the real explosion / damage
      if (hit.kind === 'shield') ctx.effects.sparks(hit.point, 4, 0x60c0ff);
      else if (!(p.splashRadius > 0) && hit.kind !== 'fuse') ctx.effects.impact(hit.point, hit.normal, p.type === 'energy' ? 'energy' : 'spark');
      return;
    }
    if (p.onImpact) { p.onImpact(hit, p); return; }
    if (hit.kind === 'shield') { ctx.effects.sparks(hit.point, 4, 0x60c0ff); ctx.audio?.play('shield_hit', { position: hit.point }); return; }
    if (p.team === 'player' && hit.kind === 'enemy' && p.damage > 0) {
      ctx.enemies.damage(hit.enemy, p.damage, { type: p.type, source: p.source, point: hit.point, headshot: hit.part === 'head', part: hit.part, dir: p.velocity.clone().normalize() });
    }
    if (p.team === 'enemy' && hit.kind === 'target' && p.damage > 0) hit.target.takeDamage(p.damage, { type: p.type, source: 'enemy', point: hit.point });
    if (p.splashRadius > 0) this.explode(hit.point, p.splashRadius, p.splashDamage || p.damage, { type: p.type === 'energy' ? 'energy' : 'explosive', team: p.team, source: p.source, color: p.visual === 'plasma' ? 0x40e0ff : undefined, armorScale: p.armorScale });
    else ctx.effects.impact(hit.point, hit.normal, p.type === 'energy' ? 'energy' : 'spark');
  }
  _remove(i) { const p = this.list[i]; p.alive = false; this.group.remove(p.mesh); this.list.splice(i, 1); }
  dispose() {
    this.ctx.scene.remove(this.group);
    this.geo.dispose();
    for (const m of this.mats.values()) m.dispose();
  }
}
