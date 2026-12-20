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
// armory guns name their fire sound in data (def.sound); remote squad-mates use the same table (net/Avatars.js)
for (const w of Object.values(WEAPONS)) if (w.sound && !WEAPON_SOUND[w.id]) WEAPON_SOUND[w.id] = w.sound;
const _sndOpt = { pitch: 1, volume: 1 };
const _bv = new THREE.Vector3(), _bn = new THREE.Vector3(), _bo = new THREE.Vector3(), _bd = new THREE.Vector3(), _bt = new THREE.Vector3();
const RICOCHET_CONE = Math.cos(26 * Math.PI / 180);
const _o = new THREE.Vector3(), _d = new THREE.Vector3(), _dir = new THREE.Vector3(), _end = new THREE.Vector3(), _m = new THREE.Vector3(), _mv = new THREE.Vector3();
const _rs = { x: 0, y: 0 };
const _muzzle = new THREE.Vector3();
const _ignore = new Set();
const _impactOpt = { surface: undefined };
/** Impact surface for a static-world hit: object tag, else metal for metallic materials (Effects guesses the rest). */
function surfaceOf(hit) {
  const o = hit?.object;
  if (!o) return undefined;
  if (o.userData?.surface) return o.userData.surface;
  const m = Array.isArray(o.material) ? o.material[0] : o.material;
  return m && m.metalness > 0.5 ? 'metal' : undefined;
}
const wrapA = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
/** Per-weapon handling numbers (data/weapons.js `handling`, with class-ish defaults). */
export function handlingOf(def) {
  const h = def.handling || {};
  return {
    sprintOutTime: h.sprintOutTime ?? 0.2, tacSprintOutTime: h.tacSprintOutTime ?? 0.38,
    drawTime: h.drawTime ?? 0.4, holsterTime: h.holsterTime ?? 0.2, inspectTime: h.inspectTime ?? 3,
  };
}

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
    this.triggerHeld = false; this.burstLeft = 0; this.burstT = 0; this.burstSlot = null;
    this.burns = new Map();   // enemy -> { dps, left, acc } (incendiary damage over time)
    this.lock = null; this.lockT = 0; this.spinLoop = null;
    this.time = 0;
    // handling state (contract D)
    this.sprintOutLeft = 0;      // seconds until the gun is back up after a sprint ends
    this.fireBuffer = 0;         // a trigger press made during sprint-out / draw fires as soon as possible
    this.inspecting = false; this.inspectT = 0;
    this.pendingSlot = null; this.holsterT = 0;
    this.wallDist = 99; this._wallTick = 0;
    this.reloadKind = 'empty';
    this.pumpAudioT = 0;
    this.casingQueue = [];
    this.lastCasingAt = -1;
    this._prevYaw = ctx.player?.yaw ?? 0; this._prevPitch = ctx.player?.pitch ?? 0;
    this._wasSprint = false; this._wasTac = false; this._wasGrounded = true; this._prevVy = 0;
    this._state = {}; // reused rig state object (no per-frame allocation)
    this._equip(0, true);
    this.switchLeft = handlingOf(this.current.def).drawTime; // play the draw on spawn
    this._onRespawn = () => { this.current?.rig?.equip?.(); this.switchLeft = handlingOf(this.current.def).drawTime; this.inspecting = false; };
    ctx.events.on?.('player:respawned', this._onRespawn);
  }
  _makeSlot(id) {
    const def = WEAPONS[id];
    const s = this.ctx.mods.stats;
    return { def, ammo: Math.round(def.magSize * s.magSizeMult), reserve: Math.round(def.reserveAmmo * s.ammoReserveMult), heat: 0, overheated: false, charge: 0, spin: 0, lastSoundAt: -9, rig: null };
  }
  get current() { return this.slots[this.index]; }
  magSize(slot = this.current) { return Math.round(slot.def.magSize * this.ctx.mods.stats.magSizeMult); }
  maxReserve(slot = this.current) { return Math.round(slot.def.reserveAmmo * this.ctx.mods.stats.ammoReserveMult); }
  maxGrenades() { return THROWABLE.maxCount + this.ctx.mods.stats.grenadeCapacity; }

  /** Switch weapons: holster the current one, then draw the new one (instant = no holster, e.g. on spawn). */
  switchTo(i) {
    if (!this.slots[i]) return;
    if (this.pendingSlot === null && i === this.index) return;
    this.inspecting = false;
    this.reloading = false;
    if (this.pendingSlot === null) this.holsterT = 0;
    this.pendingSlot = i;
  }
  _equip(i, instant = false) {
    if (!this.slots[i]) return;
    const prev = this.current;
    this.pendingSlot = null; this.holsterT = 0; this.inspecting = false;
    if (prev?.rig) { this.ctx.vmCamera.remove(prev.rig.root); }
    this.index = i;
    const slot = this.current;
    if (!slot.rig) slot.rig = createViewmodel(slot.def.id);
    this.ctx.vmCamera.add(slot.rig.root);
    slot.rig.equip?.();
    this.reloading = false;
    this.pumpAudioT = 0;
    this.switchLeft = instant ? 0 : handlingOf(slot.def).drawTime;
    slot.charge = 0; slot.spin = 0; this.burstLeft = 0; this.lock = null; this.lockT = 0;
    this._stopSpinLoop();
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
    this.inspecting = false;
    this.pumpAudioT = 0;
    // tactical (rounds left: swap only) vs empty (adds bolt / slide release); per-shell weapons rack only when empty
    const kind = this.reloadKind = s.ammo > 0 ? 'tactical' : 'empty';
    const base = d.reloadPerShell || kind === 'empty' ? d.reloadTime : (d.reloadTimeTactical ?? d.reloadTime * 0.84);
    const t = base / this.ctx.mods.stats.reloadSpeedMult;
    this.reloadLeft = t;
    s.rig.startReload?.(t, kind);
    this.ctx.audio?.play('reload_start');
    this.ctx.events.emit('weapon:reload', { weaponId: d.id, duration: t, kind });
  }

  update(dt) {
    const ctx = this.ctx, input = ctx.input, stats = ctx.mods.stats, player = ctx.player;
    this.time += dt;
    const canAct = player.alive && !ctx.uiOpen && input.locked && !ctx.stratagems?.menuOpen && !ctx.stratagems?.ready;
    this.cooldown -= dt; this.switchLeft -= dt; this.sprintOutLeft -= dt; this.fireBuffer -= dt;
    // frame-ticked weapon foley (pump action cycle + brass/hull casing bounces)
    if (this.pumpAudioT > 0) {
      this.pumpAudioT -= dt;
      if (this.pumpAudioT <= 0) {
        this.pumpAudioT = 0;
        if (player.alive && !this.reloading) {
          ctx.audio?.play('pump', { volume: 0.75 });
          if (this.casingQueue.length < 3) {
            this.casingQueue.push({ t: 0.18 + Math.random() * 0.12, sound: 'shell_shotgun', vol: 0.34 + Math.random() * 0.1 });
          }
        }
      }
    }
    if (this.casingQueue.length) {
      for (let i = this.casingQueue.length - 1; i >= 0; i--) {
        const item = this.casingQueue[i];
        item.t -= dt;
        if (item.t <= 0) {
          ctx.audio?.play(item.sound, { volume: item.vol });
          this.casingQueue.splice(i, 1);
        }
      }
    }
    // switching (holster -> draw)
    if (canAct) {
      if (input.pressed('slot1')) this.switchTo(0);
      else if (input.pressed('slot2')) this.switchTo(1);
      else if (input.pressed('slot3') && this.slots[2]) this.switchTo(2);
      else if (input.wheel) this.switchTo(((this.pendingSlot ?? this.index) + (input.wheel > 0 ? 1 : this.slots.length - 1)) % this.slots.length);
      if (input.pressed('reload')) this.startReload();
      if (input.pressed('grenade')) { this.inspecting = false; this.throwGrenade(); }
    }
    if (this.pendingSlot !== null) {
      this.holsterT += dt;
      const ht = handlingOf(this.current.def).holsterTime;
      if (this.holsterT >= ht || this.pendingSlot === this.index) {
        if (this.pendingSlot === this.index) { this.pendingSlot = null; this.holsterT = 0; this.current.rig?.equip?.(); this.switchLeft = handlingOf(this.current.def).drawTime * 0.6; }
        else this._equip(this.pendingSlot);
      }
    }
    const slot = this.current, def = slot.def, H = handlingOf(def);
    // ---- movement states (contract C, with fallbacks for an older Player)
    const tac = !!(player.tacSprinting ?? false);
    const fireHeldRaw = canAct && input.is('fire'), firePressedRaw = canAct && input.pressed('fire');
    const aimRaw = canAct && input.is('aim');
    if (firePressedRaw) this.fireBuffer = 0.3;
    // firing or aiming while sprinting breaks the sprint; the gun needs sprintOutTime to come back up
    if (player.sprinting && (firePressedRaw || (fireHeldRaw && (def.fireMode === 'auto' || def.fireMode === 'beam')) || aimRaw) && !this.reloading) player.breakSprint?.();
    const sprinting = !!player.sprinting;
    if (this._wasSprint && !sprinting) this.sprintOutLeft = this._wasTac ? H.tacSprintOutTime : H.sprintOutTime;
    if (sprinting) this.sprintOutLeft = Math.max(this.sprintOutLeft, 0.0001);
    this._wasSprint = sprinting; this._wasTac = sprinting && tac;
    // a trigger tap that broke the sprint is remembered until the gun is back up (tac sprint-out > 0.3 s)
    if (firePressedRaw && this.sprintOutLeft > 0) { this.fireBuffer = Math.max(this.fireBuffer, this.sprintOutLeft + 0.12); this._tapQueued = true; }
    if (this.fireBuffer <= 0) this._tapQueued = false;
    // reload progress (sprinting does not interrupt a reload; the sprint pose waits until it is done)
    if (this.reloading) {
      this.reloadLeft -= dt;
      if (this.reloadLeft <= 0) {
        if (def.reloadPerShell) {
          slot.ammo++; slot.reserve--;
          ctx.audio?.play('shell_insert');
          if (slot.ammo < this.magSize() && slot.reserve > 0 && !(canAct && input.is('fire'))) {
            this.reloadLeft = def.reloadTime / stats.reloadSpeedMult; slot.rig.startReload?.(this.reloadLeft, this.reloadKind);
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
    // inspect (F): a short flourish, cancelled by any action
    if (canAct && input.pressed('inspect') && !this.reloading && !sprinting && this.pendingSlot === null && this.adsAmount < 0.1) { this.inspecting = !this.inspecting; this.inspectT = 0; }
    if (this.inspecting) {
      this.inspectT += dt;
      if (this.inspectT >= (slot.rig?.inspectDuration ?? H.inspectTime) || fireHeldRaw || aimRaw || sprinting || this.reloading || this.pendingSlot !== null || !player.alive) this.inspecting = false;
    }
    // wall proximity: a short ray ahead (every 3rd frame); the gun lowers and cannot fire when fully pulled back
    if (++this._wallTick >= 3) {
      this._wallTick = 0;
      const reach = slot.rig?.wallReach ?? 1;
      ctx.camera.getWorldPosition(_o); ctx.camera.getWorldDirection(_d);
      const h = ctx.world?.raycast?.(_o, _d, reach + 0.3);
      this.wallDist = h ? h.distance : 99;
    }
    const lowered = (slot.rig?.lowerK ?? 0) > 0.75;
    // ADS
    const wantAds = aimRaw && !sprinting && this.pendingSlot === null;
    const adsRate = 1 / Math.max(0.05, def.adsTime) * 2.2 * (this.sprintOutLeft > 0 ? 0.6 : 1);
    this.adsAmount = damp(this.adsAmount, wantAds ? 1 : 0, adsRate, dt);
    this.zoom = 1 + (def.adsZoom - 1) * this.adsAmount;
    this.scopeActive = !!def.scope && this.adsAmount > 0.9;
    this.viewmodelFov = 62 - this.adsAmount * 10;
    this.sensitivityMult = 1 / (1 + (this.zoom - 1) * 0.8);
    slot.rig.root.visible = !this.scopeActive && player.alive; // no floating gun on the death cam

    // fire (allowed while sliding; never while sprinting, holstering/drawing, during sprint-out or with the gun pulled back from a wall)
    const fireHeld = fireHeldRaw && !this.inspecting;
    // semi/pump: a buffered tap fires on its own; auto/charge still need the trigger held
    const semiLike = def.fireMode === 'semi' || def.fireMode === 'pump' || def.fireMode === 'burst';
    const firePressed = (firePressedRaw || (this.fireBuffer > 0 && (fireHeldRaw || (semiLike && canAct && this._tapQueued)))) && !this.inspecting;
    const ready = this.cooldown <= 0 && !this.reloading && this.switchLeft <= 0 && this.pendingSlot === null && !sprinting && this.sprintOutLeft <= 0 && !lowered;
    const canShoot = def.usesHeat ? !slot.overheated : slot.ammo > 0;
    this._updateLock(def, dt);
    // spin-up (rotary / e-drive guns): spin builds while the trigger (or aim, for the rotary) is held
    if (def.spinUp) {
      const wantSpin = (fireHeld || (def.spinMin > 0.2 && aimRaw)) && !this.reloading && this.pendingSlot === null && !sprinting && player.alive;
      slot.spin = wantSpin ? Math.min(1, slot.spin + dt / def.spinUp) : Math.max(0, slot.spin - dt / (def.spinDown || 0.6));
      this._spinAudio(def, slot.spin);
    }
    if (def.fireMode === 'charge') {
      if (fireHeld && ready && canShoot) {
        if (slot.charge === 0) {
          const cs = def.chargeSound || (def.id === 'rail_lance' ? 'railgun_charge' : null);
          if (cs) { _sndOpt.pitch = def.chargePitch || 1; _sndOpt.volume = 1; ctx.audio?.play(cs, _sndOpt); }
        }
        slot.charge = Math.min(1, slot.charge + dt / def.chargeTime);
      } else if (!fireHeld && slot.charge > 0) {
        if (slot.charge >= 0.999 || def.id === 'arc_tesla' || (def.chargeRelease === 'partial' && slot.charge >= (def.minCharge ?? 0.2))) this._fire(slot, slot.charge);
        slot.charge = 0;
      } else if (firePressed && ready && !def.usesHeat && slot.ammo <= 0) { ctx.audio?.play('dry_fire'); this.cooldown = 0.25; this.startReload(); }
      if (def.id === 'arc_tesla' && fireHeld && slot.charge >= 1 && ready && !slot.overheated) { this._fire(slot, 1); slot.charge = 0.01; }
    } else if (def.fireMode === 'burst') {
      if (this.burstLeft <= 0 && ready && firePressed) {
        this.fireBuffer = 0; this._tapQueued = false;
        if (canShoot) { this.burstLeft = def.burst?.count || 3; this.burstT = 0; this.burstSlot = slot; }
        else { ctx.audio?.play('dry_fire'); this.cooldown = 0.25; this.startReload(); }
      }
    } else if (ready && (((def.fireMode === 'auto' || def.fireMode === 'beam') && (fireHeld || (this._tapQueued && this.fireBuffer > 0 && canAct && !this.inspecting))) || ((def.fireMode === 'semi' || def.fireMode === 'pump') && firePressed))) {
      this.fireBuffer = 0; this._tapQueued = false;
      if (def.spinUp && slot.spin < (def.spinMin ?? 0.35)) { /* still winding up */ }
      else if (canShoot) this._fire(slot, 1);
      else if (def.usesHeat) this.cooldown = 0.1;
      else { ctx.audio?.play('dry_fire'); this.cooldown = 0.25; this.startReload(); }
    } else if (def.reloadPerShell && this.reloading && firePressedRaw && slot.ammo > 0) {
      this.reloading = false;
    }
    // burst in flight: rounds follow at burst.interval; the next burst waits for 1 / fireRate
    if (this.burstLeft > 0) {
      if (this.burstSlot !== slot || this.reloading || this.pendingSlot !== null || !player.alive || sprinting) this.burstLeft = 0;
      else {
        this.burstT -= dt;
        while (this.burstLeft > 0 && this.burstT <= 0) {
          if (slot.ammo <= 0) { this.burstLeft = 0; break; }
          this._fire(slot, 1); this.burstLeft--; this.burstT += def.burst?.interval || 0.06;
        }
        if (this.burstLeft <= 0) this.cooldown = 1 / (def.fireRate * stats.fireRateMult);
      }
    }
    this._tickBurns(dt);
    if (!fireHeld) this.bloom = damp(this.bloom, 0, 6, dt);

    // ---- viewmodel animation state (contract D)
    const st = this._state, v = player.velocity;
    const yaw = player.yaw ?? 0, pitch = player.pitch ?? 0;
    const idt = 1 / Math.max(dt, 1e-3);
    const yr = clamp(wrapA(yaw - this._prevYaw) * idt, -8, 8), pr = clamp((pitch - this._prevPitch) * idt, -8, 8);
    this._prevYaw = yaw; this._prevPitch = pitch;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const grounded = player.grounded !== false;
    const ld = player.lookDelta || _rs;
    st.ads = this.adsAmount; st.moveSpeed01 = player.moveSpeed01 || 0;
    st.speed = v ? Math.hypot(v.x, v.z) : (player.moveSpeed01 || 0) * 8.4;
    st.strafe = v ? v.x * cy - v.z * sy : 0;              // m/s to the camera's right
    st.fwd = v ? -v.x * sy - v.z * cy : 0;                // m/s forward
    st.sprint = sprinting; st.tacSprint = sprinting && tac;
    st.slide = player.slideK ?? (player.sliding ? 1 : 0);
    st.crouch = player.crouchK ?? (player.crouching ? 1 : 0);
    st.grounded = grounded;
    st.jumping = !grounded && (v?.y ?? 0) > 0.5;
    st.landImpulse = grounded && !this._wasGrounded ? Math.max(0, -this._prevVy) : 0;
    this._wasGrounded = grounded; this._prevVy = v?.y ?? 0;
    st.lookDX = ld.x || 0; st.lookDY = ld.y || 0; st.lookDelta = ld;
    st.lookYawRate = player.alive ? yr : 0; st.lookPitchRate = player.alive ? pr : 0;
    st.wallDist = this.wallDist; st.inspect = this.inspecting;
    st.firing = fireHeld; st.reloading = this.reloading; st.reloadKind = this.reloadKind; st.reloadT = 0;
    st.holster = this.pendingSlot !== null ? Math.min(1, this.holsterT / H.holsterTime) : 0;
    st.equipT = 1 - Math.max(0, this.switchLeft) / H.drawTime;
    st.bobPhase = typeof player.stepPhase === 'number' ? player.stepPhase : typeof player.bobT === 'number' ? player.bobT : undefined;
    st.time = this.time; st.spin = slot.spin; st.lock = this.lock ? Math.min(1, this.lockT / 0.6) : 0; st.charge = slot.charge; st.heat = slot.heat; st.ammo = slot.ammo; st.magSize = this.magSize();
    st.sprintOut = this.sprintOutLeft > 0 ? this.sprintOutLeft : 0;
    slot.rig.update(dt, st);
  }

  _fire(slot, charge) {
    const ctx = this.ctx, def = slot.def, stats = ctx.mods.stats, player = ctx.player;
    this.cooldown = 1 / (def.fireRate * stats.fireRateMult * (def.spinUp ? 0.3 + 0.7 * slot.spin : 1));
    if (def.usesHeat) { slot.heat += def.heatPerShot; if (slot.heat >= 1) { slot.overheated = true; ctx.audio?.play('heat_vent'); } }
    else slot.ammo--;
    ctx.runStats.shotsFired++;
    slot.rig.fire();
    if (!def.soundGap || this.time - slot.lastSoundAt >= def.soundGap) {
      slot.lastSoundAt = this.time;
      _sndOpt.pitch = (def.soundPitch || 1) * (def.spinUp ? 0.94 + 0.06 * slot.spin : 1); _sndOpt.volume = def.soundVol || 1;
      ctx.audio?.play(WEAPON_SOUND[def.id] || 'rifle', _sndOpt);
    }
    // post-shot acoustic foley: shotgun pump cycle, ejected brass casings, low-ammo mechanical tick
    if (def.fireMode === 'pump' && slot.ammo > 0) {
      this.pumpAudioT = 0.24;
    } else if (def.action === 'bolt') {
      // manual bolt: lift-pull (with the case flicking out) then the push home
      if (slot.ammo > 0 && this.casingQueue.length < 4) {
        const bt = def.boltTime ?? 0.6;
        this.casingQueue.push({ t: bt * 0.3, sound: 'bolt_cycle', vol: 0.7 });
        this.casingQueue.push({ t: bt * 0.3 + 0.36, sound: 'shell_brass', vol: 0.32 });
      }
    } else if (def.damageType === 'ballistic' && def.id !== 'rv_magnum' && def.id !== 'sg_sawedoff' && !def.id.startsWith('rv_') && !def.casingless) {
      if (this.time - this.lastCasingAt >= 0.14 && this.casingQueue.length < 3) {
        this.casingQueue.push({ t: 0.34 + Math.random() * 0.22, sound: 'shell_brass', vol: 0.28 + Math.random() * 0.14 });
        this.lastCasingAt = this.time;
      }
    }
    if (!def.usesHeat && def.damageType === 'ballistic' && slot.ammo > 0) {
      const mag = this.magSize(slot);
      if (mag >= 8) {
        const lowThresh = Math.max(2, Math.ceil(mag * 0.22));
        if (slot.ammo <= lowThresh) {
          ctx.audio?.play('low_ammo_click', { volume: 0.18 + 0.22 * (1 - (slot.ammo - 1) / lowThresh) });
        }
      }
    }
    this.fireSeq = (this.fireSeq || 0) + 1;
    ctx.events.emit('weapon:fired', { weaponId: def.id });
    player.addRecoil(def.recoil.pitch * (1 - this.adsAmount * 0.4), (Math.random() * 2 - 1) * def.recoil.yaw);
    ctx.camera.getWorldPosition(_o);
    ctx.camera.getWorldDirection(_d);
    const muzzle = this._muzzleWorld(slot, _d, _muzzle);
    const flashCol = def.flashColor ?? (def.damageType === 'energy' ? def.tracerColor ?? 0x60e0ff : def.damageType === 'fire' ? 0xff7a20 : 0xffb050);
    const flashScale = def.fireMode === 'beam' ? 0.6 : def.pellets > 1 ? 1.4 : 1;
    if (def.fireMode !== 'beam' || this.time - (slot.lastFlashAt ?? -9) > 0.09) {
      slot.lastFlashAt = this.time;
      ctx.effects.muzzleFlash(muzzle, _d, { scale: flashScale, color: flashCol });
      if (ctx.net?.isClient) ctx.net.localFx?.('muzzleFlash', muzzle, _d, { scale: flashScale, color: flashCol });
    }
    const moveSpread = player.moveSpeed01 * 0.02 + (player.grounded ? 0 : 0.03);
    const spread = ((def.spread + moveSpread + this.bloom) * (1 - this.adsAmount) + def.adsSpread * this.adsAmount) * stats.spreadMult;
    this.bloom = Math.min(0.03, this.bloom + def.spread * 0.15);

    if (def.projectile) {
      const pr = def.projectile;
      const k = pr.chargeScale ? charge : 1;
      const target = pr.homing ? (pr.homing.hip ? this._acquire(pr.homing) : this.lock) : null;
      if (pr.homing && !pr.homing.hip && this.lock) { this.lock = null; this.lockT = 0; }
      for (let n = 0; n < (def.pellets || 1); n++) {
        coneDirection(_d, spread, _dir);
        ctx.projectiles.spawn({
          team: 'player', position: muzzle, velocity: _dir.clone().multiplyScalar(pr.speed), gravity: pr.gravity, damage: def.damage * stats.damageMult * k,
          type: def.damageType, splashRadius: pr.splashRadius * (pr.chargeScale ? 0.5 + 0.5 * charge : 1), splashDamage: pr.splashDamage * stats.damageMult * k,
          radius: pr.radius * (pr.chargeScale ? 0.6 + 0.6 * charge : 1), life: pr.life, visual: pr.visual, color: pr.color, source: 'player',
          stick: pr.stick, cluster: pr.cluster && { ...pr.cluster, damage: pr.cluster.damage * stats.damageMult }, proximity: pr.proximity,
          homing: pr.homing && target ? { turn: pr.homing.turn, target } : null,
        });
      }
      return;
    }
    if (def.chain) { this._arc(_o, _d, def, muzzle); return; }
    if (def.fireMode === 'beam') { coneDirection(_d, spread * 0.5, _dir); this._beam(_o, _dir, def, muzzle); return; }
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

  _hitscan(origin, dir, def, muzzle, baseDamage, bounces = def.ricochet || 0, range = def.range) {
    const ctx = this.ctx, stats = ctx.mods.stats;
    const wh = ctx.world.raycast(origin, dir, range);
    const maxDist = wh ? wh.distance : range;
    const ignore = _ignore; ignore.clear();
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
      if (dealt > 0 && def.status) this._applyStatus(def.status, eh.enemy);
      ctx.effects.impact(eh.point, eh.normal || null, eh.part === 'shield' ? 'spark' : 'metal');
      if (stats.explosiveRoundsChance && chance(stats.explosiveRoundsChance)) ctx.projectiles.explode(eh.point, 2.5, 40 * stats.damageMult, { team: 'player', source: 'player_safe' });
      if (stats.chainLightningChance && chance(stats.chainLightningChance)) this._chainFrom(eh.enemy, 2, 30 * stats.damageMult, 8);
      lastPoint = eh.point;
      if (dealt === -1 || pierceLeft-- <= 0) break;
    }
    ignore.clear();
    if (hitAny) ctx.runStats.shotsHit++;
    _end.copy(origin).addScaledVector(dir, lastPoint && pierceLeft < 0 ? origin.distanceTo(lastPoint) : maxDist);
    if (!lastPoint && wh) { _impactOpt.surface = surfaceOf(wh); ctx.effects.impact(wh.point, wh.normal, 'dirt', _impactOpt); }
    const tw = def.id === 'rail_lance' ? 6 : def.tracerWidth || 1;
    if (Math.random() < (def.tracerChance ?? (def.pellets > 1 ? 0.3 : 0.6)) || def.id === 'rail_lance' || bounces < (def.ricochet || 0)) {
      ctx.effects.tracer(muzzle, _end, { color: def.tracerColor, width: tw });
      if (this.ctx.net?.isClient) this.ctx.net.localFx?.('tracer', muzzle, _end, { color: def.tracerColor, width: tw });
    }
    // ricochet: a round that only found a wall bounces off it, bending toward the nearest robot ahead
    if (bounces > 0 && !lastPoint && wh && wh.normal && maxDist < range - 2) {
      _bn.copy(wh.normal); if (_bn.dot(dir) > 0) _bn.negate();
      _bd.copy(dir).reflect(_bn).normalize();
      _bo.copy(wh.point).addScaledVector(_bn, 0.03);
      const left = range - maxDist;
      let best = null, bestDot = RICOCHET_CONE;
      for (const e of ctx.enemies.query(_bo, Math.min(left, 45))) {
        _bt.copy(e.position); _bt.y += e.height * 0.55; _bt.sub(_bo);
        const dist = _bt.length(); if (dist < 0.3) continue;
        const dp = _bt.dot(_bd) / dist;
        if (dp > bestDot) { bestDot = dp; best = e; }
      }
      if (best) _bd.copy(best.position).setY(best.position.y + best.height * 0.55).sub(_bo).normalize();
      ctx.effects.impact(wh.point, wh.normal, 'spark');
      this._hitscan(_bo.clone(), _bd.clone(), def, _bo.clone(), baseDamage * 0.85, bounces - 1, left);
    }
  }

  /** Continuous beam tick (flamer / cryo / laser): pierce + status, drawn as a short-lived beam to the end point. */
  _beam(origin, dir, def, muzzle) {
    const ctx = this.ctx;
    const wh = ctx.world.raycast(origin, dir, def.range);
    const maxDist = wh ? wh.distance : def.range;
    const ignore = _ignore; ignore.clear();
    let pierceLeft = def.pierce || 0, lastPoint = null, hitAny = false;
    while (true) {
      const eh = ctx.enemies.raycast(origin, dir, maxDist, { ignore, padding: def.beam?.flame ? 0.35 : 0 });
      if (!eh) break;
      ignore.add(eh.enemy);
      const { mult, headshot, crit } = this._damageInfo(def, eh);
      const dealt = ctx.enemies.damage(eh.enemy, def.damage * mult, { type: def.damageType, headshot, crit, point: eh.point, dir, source: 'player', part: eh.part, armorPierce: def.armorPierce || 0 });
      if (dealt > 0 && def.status) this._applyStatus(def.status, eh.enemy);
      hitAny = true; lastPoint = eh.point;
      if (dealt === -1 || pierceLeft-- <= 0) break;
    }
    ignore.clear();
    if (hitAny) ctx.runStats.shotsHit++;
    _end.copy(origin).addScaledVector(dir, lastPoint && pierceLeft < 0 ? origin.distanceTo(lastPoint) : maxDist);
    if (!hitAny && wh && Math.random() < 0.35) { _impactOpt.surface = surfaceOf(wh); ctx.effects.impact(wh.point, wh.normal, def.damageType === 'fire' ? 'spark' : 'energy', _impactOpt); }
    const opt = { color: def.beam?.color ?? def.tracerColor, width: def.beam?.width || 2, duration: 1.6 / def.fireRate, jagged: false };
    ctx.effects.beam(muzzle, _end, opt);
    if (ctx.net?.isClient) ctx.net.localFx?.('beam', muzzle, _end, opt);
  }

  _applyStatus(status, e) {
    const ctx = this.ctx;
    if (status.kind === 'burn') {
      const b = this.burns.get(e);
      if (b) { b.left = Math.max(b.left, status.dur); b.dps = Math.max(b.dps, status.dps * ctx.mods.stats.damageMult); }
      else this.burns.set(e, { dps: status.dps * ctx.mods.stats.damageMult, left: status.dur, acc: 0 });
    } else ctx.enemies.applyStatus?.(e, status.kind, status.amount, status.dur); // slow / vuln / shred (host-side)
  }
  _tickBurns(dt) {
    if (!this.burns.size) return;
    const ctx = this.ctx;
    for (const [e, b] of this.burns) {
      if (!e.alive) { this.burns.delete(e); continue; }
      b.left -= dt; b.acc += dt;
      if (b.acc >= 0.25) {
        b.acc -= 0.25;
        _bv.copy(e.position); _bv.y += e.height * 0.5;
        ctx.enemies.damage(e, b.dps * 0.25, { type: 'fire', source: 'player', point: _bv, splash: true, dot: true });
        if (Math.random() < 0.5) ctx.effects.sparks?.(_bv, 2, 0xff7a20);
      }
      if (b.left <= 0) this.burns.delete(e);
    }
  }

  /** Robot nearest the crosshair inside the homing cone (line of sight checked). */
  _acquire(h) {
    const ctx = this.ctx;
    ctx.camera.getWorldPosition(_bo); ctx.camera.getWorldDirection(_bd);
    let best = null, bestDot = Math.cos(h.cone || 0.2);
    for (const e of ctx.enemies.query(_bo, h.range || 80)) {
      if (!e.alive) continue;
      _bt.copy(e.position); _bt.y += e.height * 0.55; _bt.sub(_bo);
      const dist = _bt.length(); if (dist < 1) continue;
      const dp = _bt.dot(_bd) / dist;
      if (dp <= bestDot) continue;
      _bt.divideScalar(dist);
      const wh = ctx.world.raycast(_bo, _bt, dist);
      if (wh && wh.distance < dist - 1) continue;
      bestDot = dp; best = e;
    }
    return best;
  }
  /** Lock-on launchers: hold ADS on a robot for 0.6 s (radar ping on lock). */
  _updateLock(def, dt) {
    const h = def.projectile?.homing;
    if (!h || h.hip) return;
    if (this.adsAmount < 0.85 || this.reloading) { this.lock = null; this.lockT = 0; this._lockCand = null; return; }
    this._lockScan = (this._lockScan || 0) - dt;
    if (this._lockScan <= 0) { this._lockScan = 0.1; this._lockCand = this._acquire(h); }
    const c = this._lockCand;
    if (!c || !c.alive) { this.lock = null; this.lockT = 0; return; }
    if (this._lockTarget !== c) { this._lockTarget = c; this.lockT = 0; this.lock = null; }
    this.lockT += dt;
    if (this.lockT >= 0.6 && this.lock !== c) {
      this.lock = c;
      this.ctx.audio?.play('radar_ping', { volume: 0.7, pitch: 1.4 });
      this.ctx.events.emit('notify', { text: 'LOCKED', kind: 'good', duration: 0.6 });
    }
  }
  _spinAudio(def, spin) {
    if (!def.spinSound) return;
    if (spin > 0.02) {
      if (!this.spinLoop) this.spinLoop = this.ctx.audio?.loop?.(def.spinSound, { volume: 0, pitch: 0.6 }) || null;
      this.spinLoop?.setVolume?.(0.15 + 0.45 * spin);
      this.spinLoop?.setPitch?.(0.55 + 0.6 * spin);
    } else this._stopSpinLoop();
  }
  _stopSpinLoop() { if (this.spinLoop) { this.spinLoop.stop?.(0.2); this.spinLoop = null; } }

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
    this._stopSpinLoop();
    this.ctx.events.off?.('player:respawned', this._onRespawn);
    for (const s of this.slots) if (s?.rig) { this.ctx.vmCamera.remove(s.rig.root); s.rig.dispose(); }
  }
}
