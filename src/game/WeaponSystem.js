// Weapons: firing, ammo, reload, ADS, grenades. Contract: ARCHITECTURE.md.
import * as THREE from 'three';
import { WEAPONS, THROWABLE } from '../data/weapons.js';
import { createViewmodel } from '../models/weapons.js';
import { coneDirection, damp, chance } from '../core/utils.js';

export const WEAPON_SOUND = {
  ar_warden: 'rifle', smg_hornet: 'smg', sg_breaker: 'shotgun', dmr_longbow: 'dmr', lmg_bulwark: 'lmg', plasma_ember: 'plasma',
  arc_tesla: 'arc', gl_thumper: 'grenade_launcher', rail_lance: 'railgun', p_sidekick: 'pistol', rv_magnum: 'revolver',
  mp_stinger: 'machine_pistol', sg_sawedoff: 'sawedoff', rl_hammer: 'rocket',
};
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _dir = new THREE.Vector3(), _end = new THREE.Vector3(), _m = new THREE.Vector3(), _mv = new THREE.Vector3();

export class WeaponSystem {
  constructor(ctx) {
    this.ctx = ctx;
    this.slots = [ctx.loadout.primary, ctx.loadout.secondary].map((id) => this._makeSlot(id));
    this.index = 0;
    this.grenades = THROWABLE.startCount;
    this.cooldown = 0; this.reloading = false; this.reloadLeft = 0; this.switchLeft = 0;
    this.adsAmount = 0; this.zoom = 1; this.viewmodelFov = 62; this.sensitivityMult = 1;
    this.scopeActive = false;
    this.bloom = 0; // extra spread from sustained fire
    this.triggerHeld = false; this.burstLeft = 0;
    this.time = 0;
    this._equip(0, true);
  }
  _makeSlot(id) {
    const def = WEAPONS[id];
    const s = this.ctx.mods.stats;
    return { def, ammo: Math.round(def.magSize * s.magSizeMult), reserve: Math.round(def.reserveAmmo * s.ammoReserveMult), heat: 0, overheated: false, charge: 0, rig: null };
  }
  get current() { return this.slots[this.index]; }
  magSize(slot = this.current) { return Math.round(slot.def.magSize * this.ctx.mods.stats.magSizeMult); }
  maxReserve(slot = this.current) { return Math.round(slot.def.reserveAmmo * this.ctx.mods.stats.ammoReserveMult); }
  maxGrenades() { return THROWABLE.maxCount + this.ctx.mods.stats.grenadeCapacity; }

  _equip(i, instant = false) {
    if (!this.slots[i]) return;
    const prev = this.current;
    if (prev?.rig) { this.ctx.vmCamera.remove(prev.rig.root); }
    this.index = i;
    const slot = this.current;
    if (!slot.rig) slot.rig = createViewmodel(slot.def.id);
    this.ctx.vmCamera.add(slot.rig.root);
    slot.rig.equip?.();
    this.reloading = false;
    this.switchLeft = instant ? 0 : 0.35;
    slot.charge = 0;
    this.ctx.audio?.play('equip');
    this.ctx.events.emit('weapon:switched', { slot: i, weaponId: slot.def.id });
  }
  refillAmmo(fraction = 1) {
    for (const s of this.slots) {
      const total = this.magSize(s) + this.maxReserve(s);
      const add = Math.round(total * fraction);
      s.reserve = Math.min(this.maxReserve(s), s.reserve + add);
    }
  }
  addGrenades(n) { this.grenades = Math.min(this.maxGrenades(), this.grenades + n); }
  giveSupportWeapon(id) {
    const slot = this._makeSlot(id);
    if (this.slots[2]?.rig) { this.ctx.vmCamera.remove(this.slots[2].rig.root); this.slots[2].rig.dispose(); }
    this.slots[2] = slot;
    this.ctx.events.emit('notify', { text: `${slot.def.name} acquired — press 3`, kind: 'good' });
  }

  startReload() {
    const s = this.current, d = s.def;
    if (this.reloading || d.usesHeat || s.ammo >= this.magSize() || s.reserve <= 0) return;
    this.reloading = true;
    const t = d.reloadTime / this.ctx.mods.stats.reloadSpeedMult;
    this.reloadLeft = t;
    s.rig.startReload?.(t);
    this.ctx.audio?.play('reload_start');
    this.ctx.events.emit('weapon:reload', { weaponId: d.id, duration: t });
  }

  update(dt) {
    const ctx = this.ctx, input = ctx.input, s = this.current, d = s.def, stats = ctx.mods.stats, player = ctx.player;
    this.time += dt;
    const canAct = player.alive && !ctx.uiOpen && input.locked && !ctx.stratagems?.menuOpen && !ctx.stratagems?.ready;
    this.cooldown -= dt; this.switchLeft -= dt;
    // switching
    if (canAct) {
      if (input.pressed('slot1')) this._equip(0);
      else if (input.pressed('slot2')) this._equip(1);
      else if (input.pressed('slot3') && this.slots[2]) this._equip(2);
      else if (input.wheel) this._equip((this.index + (input.wheel > 0 ? 1 : this.slots.length - 1)) % this.slots.length);
      if (input.pressed('reload')) this.startReload();
      if (input.pressed('grenade')) this.throwGrenade();
    }
    const slot = this.current, def = slot.def;
    // reload progress
    if (this.reloading) {
      this.reloadLeft -= dt;
      if (this.reloadLeft <= 0) {
        if (def.reloadPerShell) {
          slot.ammo++; slot.reserve--;
          ctx.audio?.play('shell_insert');
          if (slot.ammo < this.magSize() && slot.reserve > 0 && !(canAct && input.is('fire'))) {
            this.reloadLeft = def.reloadTime / stats.reloadSpeedMult; slot.rig.startReload?.(this.reloadLeft);
          } else { this.reloading = false; ctx.audio?.play('pump'); }
        } else {
          const need = this.magSize() - slot.ammo, take = Math.min(need, slot.reserve);
          slot.ammo += take; slot.reserve -= take; this.reloading = false;
          ctx.audio?.play('reload_end');
        }
      }
    }
    // heat
    if (def.usesHeat) {
      slot.heat = Math.max(0, slot.heat - def.coolRate * dt * (slot.overheated ? 0.8 : 1));
      if (slot.overheated && slot.heat <= 0.05) slot.overheated = false;
    }
    // ADS
    const wantAds = canAct && input.is('aim') && !player.sprinting;
    this.adsAmount = damp(this.adsAmount, wantAds ? 1 : 0, 1 / Math.max(0.05, def.adsTime) * 2.2, dt);
    this.zoom = 1 + (def.adsZoom - 1) * this.adsAmount;
    this.scopeActive = !!def.scope && this.adsAmount > 0.9;
    this.viewmodelFov = 62 - this.adsAmount * 10;
    this.sensitivityMult = 1 / (1 + (this.zoom - 1) * 0.8);
    slot.rig.root.visible = !this.scopeActive && player.alive; // no floating gun on the death cam

    // fire
    const fireHeld = canAct && input.is('fire');
    const firePressed = canAct && input.pressed('fire');
    const ready = this.cooldown <= 0 && !this.reloading && this.switchLeft <= 0 && !player.sprinting;
    if (def.fireMode === 'charge') {
      if (fireHeld && ready && (def.usesHeat ? !slot.overheated : slot.ammo > 0)) {
        if (slot.charge === 0 && def.id === 'rail_lance') ctx.audio?.play('railgun_charge');
        slot.charge = Math.min(1, slot.charge + dt / def.chargeTime);
      } else if (!fireHeld && slot.charge > 0) {
        if (slot.charge >= 0.999 || def.id === 'arc_tesla') this._fire(slot, slot.charge);
        slot.charge = 0;
      }
      if (def.id === 'arc_tesla' && fireHeld && slot.charge >= 1 && ready && !slot.overheated) { this._fire(slot, 1); slot.charge = 0.01; }
    } else if (ready && ((def.fireMode === 'auto' && fireHeld) || ((def.fireMode === 'semi' || def.fireMode === 'pump') && firePressed))) {
      if (slot.ammo > 0) this._fire(slot, 1);
      else { ctx.audio?.play('dry_fire'); this.cooldown = 0.25; this.startReload(); }
    } else if (def.reloadPerShell && this.reloading && firePressed && slot.ammo > 0) {
      this.reloading = false;
    }
    if (!fireHeld) this.bloom = damp(this.bloom, 0, 6, dt);

    slot.rig.update(dt, {
      ads: this.adsAmount, moveSpeed01: player.moveSpeed01, sprint: player.sprinting, grounded: player.grounded,
      lookDelta: player.lookDelta || { x: 0, y: 0 }, reloading: this.reloading, reloadT: 0, firing: fireHeld,
      equipT: 1 - Math.max(0, this.switchLeft) / 0.35, time: this.time, charge: slot.charge, heat: slot.heat,
      ammo: slot.ammo, magSize: this.magSize(),
    });
  }

  _fire(slot, charge) {
    const ctx = this.ctx, def = slot.def, stats = ctx.mods.stats, player = ctx.player;
    this.cooldown = 1 / (def.fireRate * stats.fireRateMult);
    if (def.usesHeat) { slot.heat += def.heatPerShot; if (slot.heat >= 1) { slot.overheated = true; ctx.audio?.play('heat_vent'); } }
    else slot.ammo--;
    ctx.runStats.shotsFired++;
    slot.rig.fire();
    ctx.audio?.play(WEAPON_SOUND[def.id] || 'rifle');
    this.fireSeq = (this.fireSeq || 0) + 1;
    ctx.events.emit('weapon:fired', { weaponId: def.id });
    player.addRecoil(def.recoil.pitch * (1 - this.adsAmount * 0.4), (Math.random() * 2 - 1) * def.recoil.yaw);
    ctx.camera.getWorldPosition(_o);
    ctx.camera.getWorldDirection(_d);
    const muzzle = this._muzzleWorld(slot, _d, new THREE.Vector3());
    ctx.effects.muzzleFlash(muzzle, _d, { scale: def.pellets > 1 ? 1.4 : 1, color: def.damageType === 'energy' ? 0x60e0ff : 0xffb050 });
    if (ctx.net?.isClient) ctx.net.localFx?.('muzzleFlash', muzzle, _d, { scale: def.pellets > 1 ? 1.4 : 1, color: def.damageType === 'energy' ? 0x60e0ff : 0xffb050 });
    const moveSpread = player.moveSpeed01 * 0.02 + (player.grounded ? 0 : 0.03);
    const spread = ((def.spread + moveSpread + this.bloom) * (1 - this.adsAmount) + def.adsSpread * this.adsAmount) * stats.spreadMult;
    this.bloom = Math.min(0.03, this.bloom + def.spread * 0.15);

    if (def.projectile) {
      const pr = def.projectile;
      coneDirection(_d, spread, _dir);
      ctx.projectiles.spawn({
        team: 'player', position: muzzle, velocity: _dir.clone().multiplyScalar(pr.speed), gravity: pr.gravity, damage: def.damage * stats.damageMult,
        type: def.damageType, splashRadius: pr.splashRadius, splashDamage: pr.splashDamage * stats.damageMult, radius: pr.radius, life: pr.life,
        visual: pr.visual, color: pr.color, source: 'player',
      });
      return;
    }
    if (def.chain) { this._arc(_o, _d, def, muzzle); return; }
    for (let p = 0; p < def.pellets; p++) {
      coneDirection(_d, spread, _dir);
      this._hitscan(_o, _dir, def, muzzle, def.damage * (def.fireMode === 'charge' ? charge : 1));
    }
  }

  /**
   * World-space point that lines up on screen with the viewmodel's muzzle. The
   * gun lives in its own scene/camera (other FOV), so the muzzle is projected
   * with the viewmodel camera and unprojected with the main camera at the same
   * view depth. Falls back to an offset from the eye.
   */
  _muzzleWorld(slot, aimDir, out) {
    const ctx = this.ctx, cam = ctx.camera, vm = ctx.vmCamera, m = slot.rig?.muzzle;
    cam.updateMatrixWorld();
    if (m && vm) {
      m.updateWorldMatrix(true, false);
      _mv.setFromMatrixPosition(m.matrixWorld).applyMatrix4(vm.matrixWorldInverse);
      const depth = -_mv.z;
      if (depth > 0.05 && depth < 3) {
        _mv.applyMatrix4(vm.projectionMatrix); // -> NDC
        const ty = Math.tan(THREE.MathUtils.degToRad(cam.fov) / 2) * depth, tx = ty * cam.aspect;
        out.set(_mv.x * tx, _mv.y * ty, -depth);
        if (Number.isFinite(out.x) && Number.isFinite(out.y)) return cam.localToWorld(out);
      }
    }
    const player = ctx.player, ads = 1 - this.adsAmount;
    cam.getWorldPosition(out).addScaledVector(aimDir, 0.9).addScaledVector(_m.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw)), 0.18 * ads);
    out.y -= 0.12 * ads;
    return out;
  }

  _damageInfo(def, hit) {
    const stats = this.ctx.mods.stats;
    let mult = stats.damageMult;
    if (def.damageType === 'energy') mult *= stats.energyDamageMult;
    if (def.damageType === 'explosive') mult *= stats.explosiveDamageMult;
    const headshot = hit.part === 'head';
    if (headshot) mult *= def.headshotMult + stats.headshotBonus;
    const crit = chance(stats.critChance);
    if (crit) mult *= stats.critMult;
    return { mult, headshot, crit };
  }

  _hitscan(origin, dir, def, muzzle, baseDamage) {
    const ctx = this.ctx, stats = ctx.mods.stats;
    const wh = ctx.world.raycast(origin, dir, def.range);
    const maxDist = wh ? wh.distance : def.range;
    const ignore = new Set();
    let pierceLeft = def.pierce, lastPoint = null, hitAny = false;
    while (true) {
      const eh = ctx.enemies.raycast(origin, dir, maxDist, { ignore });
      if (!eh) break;
      ignore.add(eh.enemy);
      const { mult, headshot, crit } = this._damageInfo(def, eh);
      const [fs, fe, fm] = def.falloff;
      const fall = eh.distance <= fs ? 1 : eh.distance >= fe ? fm : 1 - (1 - fm) * ((eh.distance - fs) / (fe - fs));
      const dealt = ctx.enemies.damage(eh.enemy, baseDamage * mult * fall, {
        type: def.damageType, headshot, crit, point: eh.point, dir, source: 'player', armorPierce: (def.armorPierce || 0) + stats.armorPierce, part: eh.part,
      });
      hitAny = true;
      ctx.effects.impact(eh.point, null, eh.part === 'shield' ? 'spark' : 'metal');
      if (stats.explosiveRoundsChance && chance(stats.explosiveRoundsChance)) ctx.projectiles.explode(eh.point, 2.5, 40 * stats.damageMult, { team: 'player', source: 'player_safe' });
      if (stats.chainLightningChance && chance(stats.chainLightningChance)) this._chainFrom(eh.enemy, 2, 30 * stats.damageMult, 8);
      lastPoint = eh.point;
      if (dealt === -1 || pierceLeft-- <= 0) break;
    }
    if (hitAny) ctx.runStats.shotsHit++;
    _end.copy(origin).addScaledVector(dir, lastPoint && pierceLeft < 0 ? origin.distanceTo(lastPoint) : maxDist);
    if (!lastPoint && wh) ctx.effects.impact(wh.point, wh.normal, 'dirt');
    if (Math.random() < (def.pellets > 1 ? 0.3 : 0.6) || def.id === 'rail_lance') {
      ctx.effects.tracer(muzzle, _end, { color: def.tracerColor, width: def.id === 'rail_lance' ? 6 : 1 });
      if (this.ctx.net?.isClient) this.ctx.net.localFx?.('tracer', muzzle, _end, { color: def.tracerColor, width: def.id === 'rail_lance' ? 6 : 1 });
    }
  }

  _arc(origin, dir, def, muzzle) {
    const ctx = this.ctx;
    const wh = ctx.world.raycast(origin, dir, def.range);
    const reach = wh ? wh.distance : def.range;
    const eh = ctx.enemies.raycast(origin, dir, reach); // arcs don't pass through walls
    const net = ctx.net?.isClient ? ctx.net : null;
    if (!eh) {
      ctx.effects.beam(muzzle, _end.copy(origin).addScaledVector(dir, Math.min(reach, def.range * 0.5)), { color: def.tracerColor, jagged: true, duration: 0.08 });
      net?.localFx?.('beam', muzzle, _end, { color: def.tracerColor, jagged: true, duration: 0.08 });
      return;
    }
    ctx.effects.beam(muzzle, eh.point, { color: def.tracerColor, jagged: true, duration: 0.12 });
    net?.localFx?.('beam', muzzle, eh.point, { color: def.tracerColor, jagged: true, duration: 0.12 });
    const { mult, crit } = this._damageInfo(def, { part: 'body' });
    ctx.enemies.damage(eh.enemy, def.damage * mult, { type: 'energy', crit, point: eh.point, source: 'player' });
    ctx.runStats.shotsHit++;
    this._chainFrom(eh.enemy, def.chain.count - 1, def.damage * mult * def.chain.falloff, def.chain.radius, def.chain.falloff);
  }
  _chainFrom(enemy, count, damage, radius, falloff = 0.75) {
    const ctx = this.ctx, hitSet = new Set([enemy]);
    let from = enemy;
    for (let i = 0; i < count; i++) {
      const next = ctx.enemies.query(from.position, radius).filter((e) => !hitSet.has(e)).sort((a, b) => a.position.distanceTo(from.position) - b.position.distanceTo(from.position))[0];
      if (!next) break;
      hitSet.add(next);
      const bf = from.position.clone().setY(from.position.y + from.height * 0.6), bt = next.position.clone().setY(next.position.y + next.height * 0.6);
      ctx.effects.beam(bf, bt, { color: 0x9fd8ff, jagged: true, duration: 0.12 });
      if (ctx.net?.isClient) ctx.net.localFx?.('beam', bf, bt, { color: 0x9fd8ff, jagged: true, duration: 0.12 });
      ctx.enemies.damage(next, damage, { type: 'energy', source: 'player', point: next.position });
      damage *= falloff; from = next;
    }
  }

  throwGrenade() {
    if (this.grenades <= 0) return;
    const ctx = this.ctx, stats = ctx.mods.stats;
    this.grenades--;
    ctx.camera.getWorldPosition(_o); ctx.camera.getWorldDirection(_d);
    const vel = _d.clone().multiplyScalar(THROWABLE.throwSpeed).add(new THREE.Vector3(0, 4, 0)).add(ctx.player.velocity.clone().multiplyScalar(0.5));
    ctx.projectiles.spawn({
      team: 'player', position: _o.clone().addScaledVector(_d, 0.5), velocity: vel, gravity: 18, damage: 0, type: 'explosive',
      splashRadius: THROWABLE.splashRadius, splashDamage: THROWABLE.damage * stats.grenadeDamageMult, radius: 0.1, life: 10, fuse: THROWABLE.fuse,
      visual: 'frag', color: 0x3a4a2a, source: 'player',
    });
    ctx.audio?.play('beacon_throw');
  }

  dispose() {
    for (const s of this.slots) if (s?.rig) { this.ctx.vmCamera.remove(s.rig.root); s.rig.dispose(); }
  }
}
