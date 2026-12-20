// First-person controller. Contract: ARCHITECTURE.md "game/Player.js".
import * as THREE from 'three';
import { BALANCE } from '../data/balance.js';
import { clamp, damp } from '../core/utils.js';

const _sv = new THREE.Vector3(), _sd = new THREE.Vector3(), _sf = new THREE.Vector3(), _sr = new THREE.Vector3();
const WALK = 5.2, SPRINT = 8.4, CROUCH = 2.6, ACCEL = 60, AIR_ACCEL = 14, FRICTION = 10, GRAVITY = 22, JUMP_V = 7.4;

export class Player {
  constructor(ctx) {
    this.ctx = ctx;
    this.position = new THREE.Vector3();
    this.velocity = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0;
    this.eyeHeight = 1.65; this.radius = 0.4;
    this.maxHealth = ctx.mods.stats.maxHealth;
    this.health = this.maxHealth;
    this.alive = true;
    this.lives = BALANCE.reinforcements + ctx.mods.stats.extraLives;
    this.respawnTimer = 0;
    this.god = false;
    this.grounded = true; this.sprinting = false; this.crouching = false; this.moveSpeed01 = 0;
    this.jumpsLeft = 1;
    this.sinceDamage = 99;
    this.bobT = 0; this.landDip = 0; this.crouchK = 0; this.deathT = 0;
    this.lastFootstep = 0;
    this.recoilPitch = 0; this.recoilYaw = 0;
    this.outOfLives = false;
    const self = this;
    this.target = ctx.targets.add({
      kind: 'player', position: this.position, velocity: this.velocity, radius: 0.45, height: 1.8, priority: 2,
      get alive() { return self.alive; },
      takeDamage: (a, info) => this.takeDamage(a, info?.point || null, info),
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
  }
  getEyePosition(out = new THREE.Vector3()) { return out.copy(this.ctx.camera.position); }
  getAimDirection(out = new THREE.Vector3()) { return this.ctx.camera.getWorldDirection(out); }

  addRecoil(pitch, yaw) { this.recoilPitch += pitch; this.recoilYaw += yaw; }

  takeDamage(amount, fromPos = null, info = {}) {
    if (!this.alive || this.god || amount <= 0) return;
    amount *= this.ctx.mods.stats.damageTakenMult;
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
    this.ctx.weapons?.refillAmmo(0.5);
    this.ctx.events.emit('player:respawned', {});
    this.ctx.events.emit('notify', { text: `Reinforcement deployed — ${this.lives} left`, kind: 'warn' });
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
    if (!this.alive) {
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
    this.lookDelta = canAct ? md : { x: 0, y: 0 };
    if (canAct) {
      const sens = 0.0022 * ctx.settings.sensitivity * (ctx.weapons?.sensitivityMult ?? 1);
      this.yaw -= md.x * sens;
      this.pitch -= md.y * sens * (ctx.settings.invertY ? -1 : 1);
    }
    // recoil recovery
    const rp = this.recoilPitch * Math.min(1, dt * 18), ry = this.recoilYaw * Math.min(1, dt * 18);
    this.pitch += rp; this.yaw += ry; this.recoilPitch -= rp; this.recoilYaw -= ry;
    this.pitch = clamp(this.pitch, -1.5, 1.5);

    // move
    const movementLocked = !canAct || ctx.stratagems?.menuOpen;
    let fx = 0, fz = 0;
    if (!movementLocked) {
      if (input.is('forward')) fz -= 1;
      if (input.is('back')) fz += 1;
      if (input.is('left')) fx -= 1;
      if (input.is('right')) fx += 1;
    }
    const len = Math.hypot(fx, fz) || 1; fx /= len; fz /= len;
    this.crouching = !movementLocked && input.is('crouch');
    this.sprinting = !movementLocked && input.is('sprint') && fz < 0 && !this.crouching && !(ctx.weapons?.adsAmount > 0.5);
    const wMult = ctx.weapons?.current?.def?.moveMult ?? 1;
    let speed = (this.crouching ? CROUCH : this.sprinting ? SPRINT * stats.sprintMult : WALK) * stats.moveSpeedMult * wMult;
    if (ctx.weapons?.adsAmount > 0.5) speed *= 0.6;
    const sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
    const wx = fx * cos + fz * sin, wz = -fx * sin + fz * cos;
    const tx = wx * speed, tz = wz * speed;
    const acc = this.grounded ? ACCEL : AIR_ACCEL;
    const dvx = tx - this.velocity.x, dvz = tz - this.velocity.z;
    const dvl = Math.hypot(dvx, dvz), maxDv = acc * dt;
    if (dvl > maxDv) { this.velocity.x += (dvx / dvl) * maxDv; this.velocity.z += (dvz / dvl) * maxDv; } else { this.velocity.x = tx; this.velocity.z = tz; }
    if (this.grounded && fx === 0 && fz === 0) { const f = Math.max(0, 1 - FRICTION * dt); this.velocity.x *= f; this.velocity.z *= f; }

    // jump
    if (this.grounded) this.jumpsLeft = stats.jumpCount;
    if (!movementLocked && input.pressed('jump') && this.jumpsLeft > 0) {
      this.velocity.y = JUMP_V; this.jumpsLeft--; this.grounded = false;
      ctx.audio?.play('jump');
    }
    this.velocity.y -= GRAVITY * dt;
    this.position.addScaledVector(this.velocity, dt);
    ctx.world.collide(this.position, this.radius, 1.8);
    const gh = ctx.world.groundHeight(this.position.x, this.position.z);
    if (this.position.y <= gh) {
      if (!this.grounded && this.velocity.y < -6) { this.landDip = Math.min(0.25, -this.velocity.y * 0.02); ctx.audio?.play('land'); }
      this.position.y = gh; this.velocity.y = Math.max(0, this.velocity.y); this.grounded = true;
    } else if (this.position.y > gh + 0.05) this.grounded = false;

    const hs = Math.hypot(this.velocity.x, this.velocity.z);
    this.moveSpeed01 = clamp(hs / SPRINT, 0, 1);
    if (this.grounded && hs > 1) {
      this.bobT += dt * hs * 1.25;
      if (this.bobT - this.lastFootstep > Math.PI) { this.lastFootstep = this.bobT; ctx.audio?.play('footstep', { volume: 0.5 + this.moveSpeed01 }); }
    }
    // regen
    this.sinceDamage += dt;
    if (stats.healthRegen > 0 && this.sinceDamage > stats.regenDelay) this.heal(stats.healthRegen * dt);

    // camera
    this.crouchK = damp(this.crouchK, this.crouching ? 1 : 0, 12, dt);
    this.landDip = damp(this.landDip, 0, 8, dt);
    const bobAmt = this.grounded ? this.moveSpeed01 * 0.05 : 0;
    const eye = this.eyeHeight - this.crouchK * 0.6 - this.landDip + Math.abs(Math.sin(this.bobT)) * bobAmt;
    const sh = ctx.effects.cameraShakeOffset;
    cam.position.set(this.position.x, this.position.y + eye, this.position.z);
    cam.rotation.set(this.pitch + sh.y, this.yaw + sh.x, sh.roll + Math.sin(this.bobT * 0.5) * bobAmt * 0.1);
    const baseFov = ctx.settings.fov;
    const targetFov = (baseFov + (this.sprinting ? 6 : 0)) / (ctx.weapons?.zoom ?? 1);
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
