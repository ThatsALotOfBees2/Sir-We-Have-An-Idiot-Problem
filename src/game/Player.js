// First-person controller. Contract: ARCHITECTURE.md "game/Player.js" + movement contract C
// (moveState, tactical sprint, slide, breakSprint, player:* movement events).
//
// Controls: Shift hold = sprint (forward-ish only). While sprinting tap Shift again (double-tap)
// = tactical sprint (faster, drains tacStamina, regenerates after MOVE.tacRegenDelay s).
// C while sprinting + grounded = slide (boost, friction curve, slopes speed it up downhill,
// little steering; Space = slide-cancel jump that keeps momentum). C otherwise = crouch (hold).
import * as THREE from 'three';
import { BALANCE } from '../data/balance.js';
import { clamp, damp } from '../core/utils.js';

/** Movement tuning (metres, seconds). Exported so tools/tests can read it. */
export const MOVE = {
  walk: 5.2, sprint: 8.0, tacSprint: 10.0, crouch: 2.6, adsMult: 0.6,
  accel: 60, airAccel: 14, airDrag: 0.8, friction: 10, gravity: 22, jumpV: 7.4,
  sprintGrace: 0.3,            // Shift may be let go this long mid-sprint (double-tap window) without dropping sprint
  tacDrain: 1 / 3.6,           // stamina / s while tac-sprinting (full bar ≈ 3.6 s)
  tacRegenDelay: 2.0,          // s without tac-sprinting before stamina comes back
  tacRegen: 0.45,              // stamina / s
  tacMinStart: 0.2,            // need this much stamina to start
  slideMinSpeed: 5.8,          // horizontal m/s needed to start a slide
  slideBoost: 1.35,            // × sprint speed at slide start
  slideMaxSpeed: 13.5,
  slideFriction: 3.4, slideFrictionRamp: 11,  // decel (m/s²) = friction + ramp · (t / slideTime)
  slideTime: 0.9, slideMaxTime: 1.5, slideMinTime: 0.22, slideDownhillTime: 1.6,
  slideEndSpeed: 3.3,
  slideSteer: 0.9,             // rad/s the slide direction may turn toward the stick
  slideGravity: 0.8,           // fraction of g·sinθ applied along slopes
  slideCooldown: 0.6,
  slideCancelKeep: 0.88,       // horizontal momentum kept by a slide-cancel jump
  slideBuffer: 0.2,            // s a C press just before landing is remembered
  eye: 1.65, crouchDrop: 0.6, slideDrop: 0.78,
  fovSprint: 6, fovTac: 10, fovSlide: 7, fovSlideKick: 4,
};

const _o = new THREE.Vector3();
const _sv = new THREE.Vector3(), _sd = new THREE.Vector3(), _sf = new THREE.Vector3(), _sr = new THREE.Vector3();

export class Player {
  constructor(ctx) {
    this.ctx = ctx;
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.eyeHeight = MOVE.eye; this.radius = 0.4;
    this.maxHealth = ctx.mods.stats.maxHealth;
    this.health = this.maxHealth;
    this.alive = true;
    // personal call-in / supply buffs (game/callins/buffs.js): overshield HP absorbs damage first,
    // timed speed boost and damage resistance (local to this peer; co-op grants arrive via net/supply.js)
    this.overshield = 0; this.overshieldMax = 0;
    this.speedBoostT = 0; this.speedBoostMult = 1; this.armorBuffT = 0; this.armorBuffMult = 1;
    this.lives = BALANCE.reinforcements + ctx.mods.stats.extraLives;
    this.respawnTimer = 0;
    this.god = false;
    this.grounded = true; this.sprinting = false; this.crouching = false; this.moveSpeed01 = 0;
    // --- contract C
    this.moveState = 'idle';      // idle|walk|sprint|tacsprint|slide|crouch|air|dead
    this.tacSprinting = false;
    this.sliding = false;
    this.slideK = 0;              // 0..1 smoothed slide pose
    this.tacStamina = 1;          // 0..1
    this.crouchK = 0;
    this.landImpulse = 0;         // 0..1, set on landing (scaled by fall speed) and decays
    this.landSeq = 0;             // +1 per landing
    this.jumping = false;         // rising after a jump
    this.lastSprintState = null;  // 'sprint' | 'tacsprint' — what was active when the sprint last ended
    this.sinceSprint = 99;        // s since the sprint last ended (for sprint-out delays)
    this.stepPhase = 0;           // head-bob phase: +π per footstep
    this.slideDir = new THREE.Vector3(0, 0, -1);
    this.lookDelta = { x: 0, y: 0 };
    // internals
    this.jumpsLeft = 1;
    this.sinceDamage = 99;
    this.deathT = 0;
    this.recoilPitch = 0; this.recoilYaw = 0;
    this.outOfLives = false;
    this._sinceShiftUp = 99; this._sprintBroken = false; this._sinceTac = 99;
    this._slideT = 0; this._slideClock = 0; this._slideSpeed = 0; this._slideCd = 0; this._slideBuf = 0;
    this._airT = 0; this.lastFallSpeed = 0;
    this._bobK = 0; this._latK = 0; this._landY = 0; this._landV = 0; this._roll = 0; this._fovAdd = 0; this._fovKick = 0;
    this._lastStep = 0;
    this._look = { x: 0, y: 0 };
    const self = this;
    this.target = ctx.targets.add({
      kind: 'player', position: this.position, velocity: this.velocity, radius: 0.45, height: 1.8, priority: 2,
      get alive() { return self.alive; },
      takeDamage: (a, info) => this.takeDamage(a, info?.point || null, info),
      pull: (dx, dz) => this.pull(dx, dz),
    });
    const cp = ctx.chokepoints.list[0].cp;
    this.teleport(this._spawnPoint(cp), cp.lookYaw);
  }
  /** Spawn point at a chokepoint; co-op squad members spread out sideways so they don't overlap. */
  _spawnPoint(cp) {
    const pid = this.ctx.net?.selfPid || 0;
    if (pid <= 1) return cp.playerSpawn;
    const k = pid - 1, side = k % 2 ? 1 : -1, off = Math.ceil(k / 2) * 1.6 * side;
    const p = cp.playerSpawn.clone().addScaledVector(cp.right, Math.max(-cp.width / 2 + 1, Math.min(cp.width / 2 - 1, off)));
    return p;
  }

  teleport(pos, yaw = this.yaw) {
    this.position.copy(pos); this.position.y = this.ctx.world.groundHeight(pos.x, pos.z);
    this.velocity.set(0, 0, 0);
    this.yaw = yaw; this.pitch = 0;
    this._endSlide(false);
    this._setSprint(false, false);
    this.grounded = true; this._airT = 0;
  }
  /** Back-compat alias of stepPhase (older head-bob phase name). */
  get bobT() { return this.stepPhase; }
  getEyePosition(out = new THREE.Vector3()) { return out.copy(this.ctx.camera.position); }
  getAimDirection(out = new THREE.Vector3()) { return this.ctx.camera.getWorldDirection(out); }

  addRecoil(pitch, yaw) { this.recoilPitch += pitch; this.recoilYaw += yaw; }

  /**
   * Contract C: the weapon system calls this when the player fires / aims while sprinting.
   * Ends sprint or tactical sprint (Shift must be pressed again to resume) and returns the
   * state that was broken ('sprint' | 'tacsprint') or null when not sprinting.
   */
  breakSprint() {
    const was = this.tacSprinting ? 'tacsprint' : this.sprinting ? 'sprint' : null;
    if (was) { this._setSprint(false, false); this._sprintBroken = true; }
    return was;
  }

  /** Robot tractor beams (Lodestone etc.): drag the player by a displacement in metres (collides with the world). */
  pull(dx, dz) {
    if (!this.alive || this.god || !Number.isFinite(dx) || !Number.isFinite(dz)) return;
    const m = Math.hypot(dx, dz), max = 1.5;
    if (m > max) { dx *= max / m; dz *= max / m; }
    this.position.x += dx; this.position.z += dz;
    this.ctx.world.collide(this.position, this.radius, 1.8);
  }

  takeDamage(amount, fromPos = null, info = {}) {
    if (!this.alive || this.god || amount <= 0) return;
    amount *= this.ctx.mods.stats.damageTakenMult;
    if (this.armorBuffT > 0) amount *= this.armorBuffMult;
    if (this.overshield > 0) { const a = Math.min(this.overshield, amount); this.overshield -= a; amount -= a; if (this.overshield <= 0) { this.overshieldMax = 0; this.ctx.audio?.play('dome_break', { volume: 0.5 }); } if (amount <= 0) { this.sinceDamage = 0; this.ctx.audio?.play('shield_hit', { volume: 0.5 }); return; } }
    this.health -= amount;
    this.sinceDamage = 0;
    this.ctx.effects.shake(Math.min(0.6, amount / 60), 0.2);
    this.ctx.audio?.play('player_hurt', { volume: Math.min(1, amount / 30) });
    this.ctx.events.emit('player:damaged', { amount, from: fromPos ? fromPos.clone() : null, health: this.health });
    if (this.health <= 0) this._die();
  }
  heal(n) {
    if (!this.alive) return;
    const before = this.health;
    this.health = Math.min(this.maxHealth, this.health + n);
    if (this.health > before) this.ctx.events.emit('player:healed', { amount: this.health - before, health: this.health });
  }
  _die() {
    this.health = 0; this.alive = false; this.deathT = 0;
    this.overshield = 0; this.overshieldMax = 0; this.speedBoostT = 0; this.armorBuffT = 0;
    this._endSlide(false); this._setSprint(false, false);
    this.crouching = false; this.moveState = 'dead';
    this.respawnTimer = BALANCE.respawnTime;
    const out = this.lives <= 0;
    if (!out) this.lives--;
    this.ctx.audio?.play('player_death');
    this.ctx.events.emit('player:died', { livesLeft: this.lives });
    if (out) { this.respawnTimer = Infinity; this.outOfLives = true; this.ctx.events.emit('player:outOfLives', {}); }
  }
  /** +n reinforcements; a player who was out of lives gets back in the fight. */
  addLife(n = 1) {
    this.lives += n;
    if (this.outOfLives && !this.alive) {
      this.lives -= 1; this.outOfLives = false;
      this.respawnTimer = BALANCE.respawnTime;
    }
  }
  _respawn() {
    const cp = this.ctx.chokepoints.active().cp;
    this.maxHealth = this.ctx.mods.stats.maxHealth;
    this.health = this.maxHealth; this.alive = true; this.spectating = null;
    this.teleport(this._spawnPoint(cp), cp.lookYaw);
    this.tacStamina = 1; this.slideK = 0; this.crouchK = 0; this._slideCd = 0;
    this.ctx.weapons?.refillAmmo(0.5);
    this.ctx.events.emit('player:respawned', {});
    this.ctx.events.emit('notify', { text: `Reinforcement deployed — ${this.lives} left`, kind: 'warn' });
  }

  // ------------------------------------------------------------------ state helpers
  _setSprint(on, tac) {
    const wasSprint = this.sprinting, wasTac = this.tacSprinting;
    if (wasSprint && !on) { this.lastSprintState = wasTac ? 'tacsprint' : 'sprint'; this.sinceSprint = 0; }
    this.sprinting = on; this.tacSprinting = on && tac;
    if (wasTac !== this.tacSprinting) this.ctx.events.emit('player:tacsprint', { on: this.tacSprinting });
  }
  _startSlide(hs) {
    const ctx = this.ctx, stats = ctx.mods.stats;
    const wMult = ctx.weapons?.current?.def?.moveMult ?? 1;
    if (hs > 0.5) this.slideDir.set(this.velocity.x / hs, 0, this.velocity.z / hs);
    else this.slideDir.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
    // can't slide into a wall
    _o.set(this.position.x, this.position.y + 0.5, this.position.z);
    const hit = ctx.world.raycast?.(_o, this.slideDir, 1.3);
    if (hit && hit.normal && Math.abs(hit.normal.y) < 0.6) return false;
    const mult = stats.moveSpeedMult * wMult * (this.speedBoostT > 0 ? this.speedBoostMult : 1);
    const boost = MOVE.sprint * MOVE.slideBoost * stats.sprintMult * mult;
    this._slideSpeed = Math.min(MOVE.slideMaxSpeed * mult * stats.sprintMult, Math.max(hs + 1.2, boost));
    this._setSprint(false, false);
    this.sliding = true; this.crouching = false;
    this._slideT = 0; this._slideClock = 0;
    this._fovKick = MOVE.fovSlideKick;
    ctx.effects.shake(0.1, 0.18);
    const snd = ctx.audio?.hasSound?.('slide') ? 'slide' : 'land';
    ctx.audio?.play(snd, snd === 'slide' ? { volume: 0.8 } : { volume: 0.45, pitch: 0.75 });
    ctx.events.emit('player:slide', { phase: 'start', speed: this._slideSpeed });
    return true;
  }
  _endSlide(emit = true) {
    if (!this.sliding) return;
    this.sliding = false;
    this._slideCd = MOVE.slideCooldown;
    if (emit) this.ctx.events.emit('player:slide', { phase: 'end', speed: Math.hypot(this.velocity.x, this.velocity.z) });
  }
  /** Ground slope along a horizontal direction: rise per metre (negative = downhill). Steps (crates) are ignored. */
  _slopeAlong(dx, dz) {
    const w = this.ctx.world, p = this.position, r = 0.45;
    const hf = w.groundHeight(p.x + dx * r, p.z + dz * r), hb = w.groundHeight(p.x - dx * r, p.z - dz * r);
    const dh = hf - hb;
    return Math.abs(dh) > 0.35 ? 0 : dh / (2 * r);
  }
  /** Co-op, out of reinforcements: over-the-shoulder camera on a living squad-mate.
   *  [LMB]/[Space] next, [RMB] previous. Returns false when there is nobody to watch. */
  _spectate(dt) {
    const ctx = this.ctx, av = ctx.net?.avatars;
    if (!av || ctx.game.over) return false;
    const allies = [...av.map.values()].filter((a) => a.state?.a && a.hist.length).sort((a, b) => a.pid - b.pid);
    if (!allies.length) return false;
    const input = ctx.input;
    let i = allies.findIndex((a) => a.pid === this.spectating?.pid);
    const step = input.pressed('fire') || input.pressed('jump') ? 1 : input.pressed('aim') ? -1 : 0;
    const snap = i < 0 || step !== 0;
    i = ((i < 0 ? 0 : i + step) % allies.length + allies.length) % allies.length;
    const a = allies[i];
    this.spectating = { pid: a.pid, name: a.name, index: i, count: allies.length };
    input.consumeMouse();
    // camera: behind and a little right of the ally's head, looking where they look
    const cam = ctx.camera, yaw = a.yaw, pitch = clamp(a.pitch, -0.9, 0.9);
    const head = _sv.set(a.position.x, a.position.y + 1.65, a.position.z);
    _sf.set(-Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), -Math.cos(yaw) * Math.cos(pitch));
    _sr.set(Math.cos(yaw), 0, -Math.sin(yaw));
    _sd.copy(_sf).negate().addScaledVector(_sr, 0.25).setY(_sd.y + 0.18).normalize();
    let dist = 3.4;
    const hit = ctx.world?.raycast?.(head, _sd, dist + 0.3);
    if (hit) dist = Math.max(0.6, hit.distance - 0.3); // don't clip through canyon walls
    const want = head.addScaledVector(_sd, dist);
    if (snap) cam.position.copy(want); else cam.position.lerp(want, Math.min(1, dt * 12));
    cam.rotation.set(pitch, yaw, 0);
    return true;
  }

  update(dt) {
    const ctx = this.ctx, input = ctx.input, stats = ctx.mods.stats, cam = ctx.camera;
    this.maxHealth = stats.maxHealth;
    if (this.speedBoostT > 0) this.speedBoostT -= dt;
    if (this.armorBuffT > 0) this.armorBuffT -= dt;
    if (!this.alive) {
      this.moveState = 'dead';
      this.deathT += dt;
      this.respawnTimer -= dt;
      if (this.respawnTimer <= 0 && !ctx.game.over) this._respawn();
      if (this.outOfLives && this.deathT > 2 && this._spectate(dt)) return;
      this.spectating = null;
      cam.position.set(this.position.x, this.position.y + Math.max(0.3, this.eyeHeight - this.deathT * 3), this.position.z);
      cam.rotation.set(this.pitch, this.yaw, Math.min(0.6, this.deathT));
      return;
    }
    // look
    const md = input.consumeMouse();
    const canAct = !ctx.uiOpen && input.locked;
    if (canAct) { this._look.x = md.x; this._look.y = md.y; } else { this._look.x = 0; this._look.y = 0; }
    this.lookDelta = this._look;
    if (canAct) {
      const adsS = 1 + ((ctx.settings.adsSensitivity ?? 1) - 1) * (ctx.weapons?.adsAmount ?? 0); // Settings > Gameplay
      const sens = 0.0022 * ctx.settings.sensitivity * (ctx.weapons?.sensitivityMult ?? 1) * adsS;
      this.yaw -= md.x * sens;
      this.pitch -= md.y * sens * (ctx.settings.invertY ? -1 : 1);
    }
    // recoil recovery
    const rp = this.recoilPitch * Math.min(1, dt * 18), ry = this.recoilYaw * Math.min(1, dt * 18);
    this.pitch += rp; this.yaw += ry; this.recoilPitch -= rp; this.recoilYaw -= ry;
    this.pitch = clamp(this.pitch, -1.5, 1.5);

    // ---- intent
    const movementLocked = !canAct || ctx.stratagems?.menuOpen;
    let fx = 0, fz = 0;
    if (!movementLocked) {
      if (input.is('forward')) fz -= 1;
      if (input.is('back')) fz += 1;
      if (input.is('left')) fx -= 1;
      if (input.is('right')) fx += 1;
    }
    const hasInput = fx !== 0 || fz !== 0;
    const len = Math.hypot(fx, fz) || 1; fx /= len; fz /= len;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wx = fx * cos + fz * sin, wz = -fx * sin + fz * cos;   // world wish dir
    const shiftHeld = !movementLocked && input.is('sprint');
    const shiftPressed = !movementLocked && input.pressed('sprint');
    const crouchHeld = !movementLocked && input.is('crouch');
    const crouchPressed = !movementLocked && input.pressed('crouch');
    const jumpPressed = !movementLocked && input.pressed('jump');
    const forwardish = fz < -0.3;
    if (shiftHeld) this._sinceShiftUp = 0; else this._sinceShiftUp += dt;
    if (shiftPressed) this._sprintBroken = false;
    this._slideCd = Math.max(0, this._slideCd - dt);
    this._slideBuf = crouchPressed ? MOVE.slideBuffer : Math.max(0, this._slideBuf - dt);
    const hs0 = Math.hypot(this.velocity.x, this.velocity.z);
    const adsK = ctx.weapons?.adsAmount ?? 0;

    // ---- sprint / tactical sprint
    const sprintIntent = !this._sprintBroken && forwardish && !this.sliding && (shiftHeld || (this.sprinting && this._sinceShiftUp < MOVE.sprintGrace));
    if (!sprintIntent) { if (this.sprinting) this._setSprint(false, false); }
    else if (!this.sprinting) {
      // don't (re)start a sprint the weapon would break on the very next frame (aiming / holding an automatic's
      // trigger, e.g. coming out of a slide while shooting): it would only add a sprint-out delay
      const gunBusy = !movementLocked && (input.is('aim') || (input.is('fire') && ctx.weapons?.current?.def?.fireMode === 'auto'));
      if (this.grounded && !gunBusy) this._setSprint(true, false);
    }
    else if (shiftPressed && !this.tacSprinting && this.tacStamina >= MOVE.tacMinStart) this._setSprint(true, true);
    // (a fresh press while already sprinting = the second tap of a double-tap)
    if (this.tacSprinting) {
      this.tacStamina = Math.max(0, this.tacStamina - MOVE.tacDrain * dt);
      this._sinceTac = 0;
      if (this.tacStamina <= 0) this._setSprint(true, false);   // out of breath: drop to a normal sprint
    } else {
      this._sinceTac += dt;
      if (this._sinceTac > MOVE.tacRegenDelay) this.tacStamina = Math.min(1, this.tacStamina + MOVE.tacRegen * dt);
    }
    if (this.sprinting) this.sinceSprint = 0; else this.sinceSprint += dt;

    // ---- slide entry
    const slideReady = this._slideCd <= 0 && this.grounded && !this.sliding && hs0 >= MOVE.slideMinSpeed;
    if (slideReady && this._slideBuf > 0 && (this.sprinting || (crouchPressed && hs0 > MOVE.sprint * 0.9))) {
      this._slideBuf = 0;
      if (!this._startSlide(hs0)) this._sprintBroken = true;     // blocked by a wall → just crouch
    } else if (crouchPressed && this.sprinting && this.grounded && (this._slideCd > MOVE.slideBuffer || hs0 < MOVE.slideMinSpeed * 0.8)) {
      // (a press in the last moments of the cooldown stays buffered and slides as soon as it can)
      this._sprintBroken = true; this._setSprint(false, false);   // too slow / on cooldown → crouch
    }
    this.crouching = !this.sliding && crouchHeld && !this.sprinting && (this.grounded || this.crouchK > 0.5);

    // ---- movement
    const wMult = ctx.weapons?.current?.def?.moveMult ?? 1;
    const mult = stats.moveSpeedMult * wMult * (this.speedBoostT > 0 ? this.speedBoostMult : 1);
    let speed = (this.crouching ? MOVE.crouch : this.tacSprinting ? MOVE.tacSprint * stats.sprintMult : this.sprinting ? MOVE.sprint * stats.sprintMult : MOVE.walk) * mult;
    if (adsK > 0.5) speed *= MOVE.adsMult;

    if (this.sliding) {
      // slide: own speed along slideDir, friction ramps up, slopes pull downhill, little steering
      this._slideT += dt;
      const slope = this._slopeAlong(this.slideDir.x, this.slideDir.z);
      const downhill = slope < -0.06;
      this._slideClock += dt * (downhill ? 0.35 : 1);
      if (hasInput) {
        const cross = this.slideDir.x * wz - this.slideDir.z * wx, dot = this.slideDir.x * wx + this.slideDir.z * wz;
        const ang = clamp(Math.atan2(cross, dot), -MOVE.slideSteer * dt, MOVE.slideSteer * dt);
        const c = Math.cos(ang), s = Math.sin(ang), x = this.slideDir.x, z = this.slideDir.z;
        this.slideDir.x = x * c - z * s; this.slideDir.z = x * s + z * c;
      }
      const decel = MOVE.slideFriction + MOVE.slideFrictionRamp * Math.min(1.5, this._slideClock / MOVE.slideTime);
      const gAcc = -MOVE.gravity * MOVE.slideGravity * slope / Math.sqrt(1 + slope * slope);
      this._slideSpeed = clamp(this._slideSpeed + (gAcc - decel) * dt, 0, MOVE.slideMaxSpeed * 1.2);
      this.velocity.x = this.slideDir.x * this._slideSpeed;
      this.velocity.z = this.slideDir.z * this._slideSpeed;
      const maxT = downhill ? MOVE.slideMaxTime + MOVE.slideDownhillTime : MOVE.slideMaxTime;
      if (this._slideT > MOVE.slideMinTime && (this._slideSpeed < MOVE.slideEndSpeed || this._slideT > maxT)) this._endSlide();
    } else if (this.grounded) {
      const tx = wx * speed, tz = wz * speed;
      const dvx = tx - this.velocity.x, dvz = tz - this.velocity.z;
      const dvl = Math.hypot(dvx, dvz), maxDv = MOVE.accel * dt;
      if (dvl > maxDv) { this.velocity.x += (dvx / dvl) * maxDv; this.velocity.z += (dvz / dvl) * maxDv; } else { this.velocity.x = tx; this.velocity.z = tz; }
      if (!hasInput) { const f = Math.max(0, 1 - MOVE.friction * dt); this.velocity.x *= f; this.velocity.z *= f; }
    } else {
      // air: steer toward the wish direction but keep momentum (slide-jumps carry speed)
      const tgt = hasInput ? Math.max(speed, hs0 - MOVE.airDrag * dt) : 0;
      const tx = wx * tgt, tz = wz * tgt;
      const dvx = tx - this.velocity.x, dvz = tz - this.velocity.z;
      const dvl = Math.hypot(dvx, dvz), maxDv = MOVE.airAccel * dt;
      if (dvl > maxDv) { this.velocity.x += (dvx / dvl) * maxDv; this.velocity.z += (dvz / dvl) * maxDv; } else { this.velocity.x = tx; this.velocity.z = tz; }
    }

    // ---- jump (slide-cancel keeps most of the slide momentum)
    if (this.grounded) this.jumpsLeft = stats.jumpCount;
    if (jumpPressed && this.jumpsLeft > 0) {
      const cancel = this.sliding;
      if (cancel) { this.velocity.x *= MOVE.slideCancelKeep; this.velocity.z *= MOVE.slideCancelKeep; this._endSlide(); }
      this.velocity.y = MOVE.jumpV; this.jumpsLeft--; this.grounded = false; this.jumping = true;
      ctx.audio?.play('jump');
      ctx.events.emit('player:jump', { slideCancel: cancel });
    }
    this.velocity.y -= MOVE.gravity * dt;

    // ---- integrate + collide (velocity follows what collision allowed → slides along walls, no wall-pushing)
    const px = this.position.x, pz = this.position.z;
    this.position.addScaledVector(this.velocity, dt);
    const mx = this.position.x, mz = this.position.z;
    ctx.world.collide(this.position, this.radius, 1.8);
    if ((this.position.x !== mx || this.position.z !== mz) && dt > 0) {
      const ax = (this.position.x - px) / dt, az = (this.position.z - pz) / dt;
      const before = Math.hypot(this.velocity.x, this.velocity.z), after = Math.hypot(ax, az);
      const k = after > before && after > 0 ? before / after : 1;
      this.velocity.x = ax * k; this.velocity.z = az * k;
      if (this.sliding) {
        this._slideSpeed = Math.min(this._slideSpeed, after * k);
        if (after * k < this._slideSpeed * 0.5 || after * k < MOVE.slideEndSpeed) { ctx.effects.shake(0.15, 0.12); this._endSlide(); }
        else if (after > 0.1) this.slideDir.set(ax / after, 0, az / after);
      }
    }
    const gh = ctx.world.groundHeight(this.position.x, this.position.z);
    if (this.position.y <= gh) {
      if (!this.grounded) this._land(-this.velocity.y);
      this.position.y = gh; this.velocity.y = Math.max(0, this.velocity.y); this.grounded = true; this._airT = 0;
    } else if (this.grounded && !this.jumping && this.position.y - gh < 0.3 + Math.hypot(this.velocity.x, this.velocity.z) * dt * 0.7) {
      // walking / sliding down a slope: stay glued to the ground instead of skipping through the air
      this.position.y = gh; this.velocity.y = 0;
    } else if (this.position.y > gh + 0.05) {
      if (this.grounded && this.sliding) this._endSlide();   // slid off a ledge
      this.grounded = false; this._airT += dt;
    }
    if (this.velocity.y <= 0) this.jumping = false;

    const hs = Math.hypot(this.velocity.x, this.velocity.z);
    this.moveSpeed01 = clamp(hs / MOVE.sprint, 0, 1);
    this.moveState = this.sliding ? 'slide' : !this.grounded ? 'air' : this.tacSprinting && hs > 1 ? 'tacsprint'
      : this.sprinting && hs > 1 ? 'sprint' : this.crouching ? 'crouch' : hs > 0.6 ? 'walk' : 'idle';

    // footsteps / stride phase
    if (this.grounded && !this.sliding && hs > 0.8) {
      const stepLen = 0.9 + hs * 0.2;
      this.stepPhase += (hs / stepLen) * Math.PI * dt;
      if (this.stepPhase - this._lastStep > Math.PI) {
        this._lastStep = this.stepPhase;
        ctx.audio?.play('footstep', { volume: (0.5 + this.moveSpeed01) * (this.crouching ? 0.45 : 1) });
      }
    }
    // regen
    this.sinceDamage += dt;
    if (stats.healthRegen > 0 && this.sinceDamage > stats.regenDelay) this.heal(stats.healthRegen * dt);

    this._camera(dt, hs, adsK);
  }

  _land(fallSpeed) {
    const ctx = this.ctx;
    this.landSeq++;
    this.jumping = false;
    if (fallSpeed > 2 && this._airT > 0.08) {
      this._landV += Math.min(3.2, fallSpeed * 0.15);
      this.landImpulse = clamp((fallSpeed - 2) / 12, 0.1, 1);
      if (fallSpeed > 6) ctx.audio?.play('land', { volume: clamp(fallSpeed / 14, 0.35, 1) });
      else ctx.audio?.play('footstep', { volume: 0.8 });
      if (fallSpeed > 12) ctx.effects.shake(Math.min(0.35, (fallSpeed - 10) * 0.03), 0.2);
      ctx.events.emit('player:land', { fallSpeed });
    }
    this.lastFallSpeed = fallSpeed;
    // a C press just before touching down while carrying speed → slide on landing
    if (this._slideBuf > 0 && this._slideCd <= 0 && (this.sprinting || Math.hypot(this.velocity.x, this.velocity.z) > MOVE.sprint * 0.9)) {
      this.grounded = true;
      const hs = Math.hypot(this.velocity.x, this.velocity.z);
      if (hs >= MOVE.slideMinSpeed) { this._slideBuf = 0; this._startSlide(hs); }
    }
  }

  _camera(dt, hs, adsK) {
    const ctx = this.ctx, cam = ctx.camera;
    this.crouchK = damp(this.crouchK, this.crouching ? 1 : 0, 12, dt);
    this.slideK = damp(this.slideK, this.sliding ? 1 : 0, this.sliding ? 14 : 8, dt);
    this.landImpulse = Math.max(0, this.landImpulse - dt * 2.5);
    // landing dip: damped spring (positive = down)
    this._landV += (-130 * this._landY - 2 * 0.72 * 11.4 * this._landV) * dt;
    this._landY = clamp(this._landY + this._landV * dt, -0.05, 0.32);
    // head bob tied to the stride
    const bobTarget = this.grounded && !this.sliding ? clamp(hs / MOVE.walk, 0, 1) * (this.tacSprinting ? 1.6 : this.sprinting ? 1.3 : this.crouching ? 0.6 : 1) : 0;
    this._bobK = damp(this._bobK, bobTarget * (1 - adsK * 0.75), 8, dt);
    const ph = this.stepPhase;
    const bobS = this._bobK * (ctx.settings.headBob ?? 1);   // Settings > Gameplay: head bob 0..100%
    const bobY = (Math.abs(Math.sin(ph)) - 0.6) * 0.034 * bobS;
    const bobX = Math.sin(ph) * 0.018 * bobS;
    const bobRoll = Math.sin(ph) * 0.004 * bobS;
    const bobPitch = Math.sin(ph * 2) * 0.0025 * bobS;
    // strafe roll + slide roll (lean toward the slide direction, a little tilt even when straight)
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const rx = cos, rz = -sin;                                       // camera right (XZ)
    const lat = this.velocity.x * rx + this.velocity.z * rz;
    this._latK = damp(this._latK, clamp(lat / MOVE.sprint, -1, 1), 6, dt);
    let rollT = -this._latK * 0.014;
    if (this.sliding) rollT += 0.035 - clamp(this.slideDir.x * rx + this.slideDir.z * rz, -1, 1) * 0.07;
    this._roll = damp(this._roll, rollT, 7, dt);
    const eye = this.eyeHeight - this.crouchK * MOVE.crouchDrop - this.slideK * MOVE.slideDrop - this._landY + bobY;
    const sh = ctx.effects.cameraShakeOffset;
    cam.position.set(this.position.x + rx * bobX, this.position.y + eye, this.position.z + rz * bobX);
    const shk = ctx.settings.cameraShake ?? 1;                // Settings > Gameplay: camera shake 0..100%
    cam.rotation.set(this.pitch + sh.y * shk + bobPitch, this.yaw + sh.x * shk, sh.roll * shk + bobRoll + this._roll);
    // FOV: sprint / tac-sprint / slide widen, smoothed; a short kick at slide start
    const fovAddT = this.sliding ? MOVE.fovSlide : this.tacSprinting && hs > 1 ? MOVE.fovTac : this.sprinting && hs > 1 ? MOVE.fovSprint : 0;
    this._fovAdd = damp(this._fovAdd, fovAddT, 6, dt);
    this._fovKick = damp(this._fovKick, 0, 5, dt);
    const targetFov = (ctx.settings.fov + this._fovAdd + this._fovKick) / (ctx.weapons?.zoom ?? 1);
    cam.fov = damp(cam.fov, targetFov, 14, dt);
    cam.updateProjectionMatrix();
  }

  /** Heartbeat / blood-rush loop below 30% health (Game.update calls this every frame, paused or not). */
  _lowHealthAudio() {
    const k = this.alive && !this.ctx.game.over && !this.ctx.game.paused ? Math.max(0, (0.3 - this.health / this.maxHealth) / 0.3) : 0;
    if (k > 0 && !this._lowLoop && this.ctx.audio?.loop) this._lowLoop = this.ctx.audio.loop('low_health', { volume: 0 });
    if (this._lowLoop) {
      if (k <= 0) { this._lowLoop.stop(0.8); this._lowLoop = null; return; }
      const v = Math.round((0.35 + k * 0.65) * 20) / 20;
      if (v !== this._lowVol) { this._lowVol = v; this._lowLoop.setVolume(v); this._lowLoop.setPitch(1 + k * 0.25); }
    }
  }
  dispose() { this._lowLoop?.stop(0.1); this._lowLoop = null; this.ctx.targets.remove(this.target); }
}
