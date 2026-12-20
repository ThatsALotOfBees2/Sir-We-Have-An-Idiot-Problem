// Game session orchestrator. Owns the scene, the render pipeline, the shared
// `ctx` object every system receives, the economy and the run lifecycle.
// See ARCHITECTURE.md for the contract each system implements.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

import { EventBus } from '../core/events.js';
import { MAPS } from '../data/maps.js';
import { ENEMIES } from '../data/enemies.js';
import { BALANCE } from '../data/balance.js';
import { recordRun } from '../core/save.js';
import { Targets } from './Targets.js';
import { buildWorld } from '../world/MapBuilder.js';
import { Player } from './Player.js';
import { WeaponSystem } from './WeaponSystem.js';
import { EnemyManager } from './EnemyManager.js';
import { Projectiles } from './Projectiles.js';
import { Effects } from './Effects.js';
import { Chokepoints } from './Chokepoints.js';
import { WaveDirector } from './WaveDirector.js';
import { Stratagems } from './Stratagems.js';
import { Modifiers } from './Modifiers.js';
import { HUD } from '../ui/HUD.js';
import { StratagemUI } from '../ui/StratagemUI.js';
import { ShopUI } from '../ui/ShopUI.js';
import { IntermissionUI } from '../ui/IntermissionUI.js';
import { PauseMenu } from '../ui/PauseMenu.js';
import { ResultsUI } from '../ui/ResultsUI.js';
import { SquadHUD } from '../net/SquadHUD.js';
import { Minimap } from '../ui/Minimap.js';
import { payAll, walletFor } from '../net/wallets.js';

const QUALITY = {
  low:    { pixelRatio: 0.75, shadows: false, shadowSize: 512,  bloom: false },
  medium: { pixelRatio: 1.0,  shadows: true,  shadowSize: 1024, bloom: true },
  high:   { pixelRatio: 2.0,  shadows: true,  shadowSize: 2048, bloom: true },
};

export class Game {
  /**
   * @param {object} o
   * @param {THREE.WebGLRenderer} o.renderer
   * @param {import('../core/input.js').Input} o.input
   * @param {object} o.audio      core/audio.js AudioEngine
   * @param {object} o.profile    save.js profile
   * @param {object} o.loadout    {primary, secondary, stratagems[], map}
   * @param {HTMLElement} o.uiRoot
   * @param {(summary)=>void} o.onExit  called when the player leaves the results screen
   * @param {object} [o.debug]    {startRound, god, credits, xp}
   * @param {import('../net/NetSession.js').NetSession} [o.net]  co-op session (null = solo)
   */
  constructor(o) {
    this.o = o;
    this.renderer = o.renderer;
    this.input = o.input;
    this.audio = o.audio;
    this.mapDef = MAPS[o.loadout.map] || MAPS.rust_canyon;
    this.disposed = false;
    this.paused = false;
    this.modal = null;
    this.over = false;
    this.elapsed = 0;
  }

  async init() {
    const { renderer, input, audio, profile, loadout, uiRoot } = this.o;
    const settings = profile.settings;
    const q = QUALITY[settings.quality] || QUALITY.high;
    this.quality = q;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, q.pixelRatio));
    renderer.shadowMap.enabled = q.shadows;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.0;
    renderer.outputColorSpace = THREE.SRGBColorSpace;

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(settings.fov, innerWidth / innerHeight, 0.05, 900);
    camera.rotation.order = 'YXZ';
    scene.add(camera);
    // Viewmodel (first-person weapon + hands) renders in its own scene with a
    // depth clear so it never clips into walls.
    const vmScene = new THREE.Scene();
    const vmCamera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.01, 10);
    vmScene.add(vmCamera);
    vmScene.add(new THREE.HemisphereLight(0xffffff, 0x404040, 1.2));
    const vmKey = new THREE.DirectionalLight(0xffffff, 2.2); vmKey.position.set(0.6, 1, 0.4); vmScene.add(vmKey);
    const vmRim = new THREE.DirectionalLight(0x9ab8ff, 0.9); vmRim.position.set(-1, 0.2, -0.6); vmScene.add(vmRim);

    this.scene = scene; this.camera = camera; this.vmScene = vmScene; this.vmCamera = vmCamera;
    this.vmLights = { key: vmKey, rim: vmRim };

    const events = new EventBus();
    const ctx = this.ctx = {
      game: this, renderer, scene, camera, vmScene, vmCamera, input, audio, events,
      profile, settings, loadout, mapDef: this.mapDef, quality: q,
      difficulty: this.mapDef.difficulty,
      targets: new Targets(),
      time: { now: 0, dt: 0, scale: 1 },
      uiRoot,
      uiOpen: false,
      debug: this.o.debug || {},
      runStats: {
        kills: 0, headshots: 0, damageDealt: 0, creditsEarned: 0, xpEarned: 0, roundsCleared: 0,
        bossesKilled: 0, stratagemsCalled: 0, deaths: 0, shotsFired: 0, shotsHit: 0, killsByType: {},
      },
      economy: null,
      // co-op controller (src/net/NetHost.js | NetClient.js) or null in solo play.
      // Systems branch on ctx.net?.isHost / ctx.net?.isClient.
      net: null,
      // filled below
      world: null, player: null, weapons: null, enemies: null, projectiles: null, effects: null,
      chokepoints: null, waves: null, stratagems: null, mods: null, ui: {},
    };
    if (this.o.net) ctx.net = this.o.net.createGameController(ctx);
    ctx.economy = this._makeEconomy(ctx);

    // ---- world & systems (order matters: later systems may read earlier ones)
    ctx.world = await buildWorld(this.mapDef, scene, { renderer, quality: q, camera });
    ctx.mods = new Modifiers(ctx);
    ctx.effects = new Effects(ctx);
    ctx.projectiles = new Projectiles(ctx);
    ctx.chokepoints = new Chokepoints(ctx);
    ctx.player = new Player(ctx);
    ctx.weapons = new WeaponSystem(ctx);
    ctx.enemies = new EnemyManager(ctx);
    ctx.stratagems = new Stratagems(ctx);
    ctx.waves = new WaveDirector(ctx);

    // ---- UI
    ctx.ui.hud = new HUD(ctx, uiRoot);
    ctx.ui.stratagem = new StratagemUI(ctx, uiRoot);
    ctx.ui.shop = new ShopUI(ctx, uiRoot);
    ctx.ui.intermission = new IntermissionUI(ctx, uiRoot);
    ctx.ui.pause = new PauseMenu(ctx, uiRoot);
    ctx.ui.results = new ResultsUI(ctx, uiRoot);
    ctx.ui.minimap = new Minimap(ctx, uiRoot);
    if (ctx.net) { ctx.ui.pause.pausesGame = false; ctx.ui.squad = new SquadHUD(ctx, uiRoot); } // co-op: the world keeps running

    this._wireEvents(ctx);
    ctx.net?.init();

    // ---- render pipeline
    const composer = new EffectComposer(renderer);
    const rp = new RenderPass(scene, camera);
    composer.addPass(rp);
    const vmp = new RenderPass(vmScene, vmCamera);
    vmp.clear = false; vmp.clearDepth = true;
    composer.addPass(vmp);
    if (q.bloom) {
      this.bloom = new UnrealBloomPass(new THREE.Vector2(innerWidth, innerHeight), 0.55, 0.55, 0.82);
      composer.addPass(this.bloom);
    }
    composer.addPass(new OutputPass());
    this.composer = composer;
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this.resize();

    // ---- input / pointer lock
    input.onLockChange = (locked) => {
      if (this.over || this.disposed) return;
      if (!locked && !this.modal) this.openModal(ctx.ui.pause);
    };

    // ---- debug start conditions
    const dbg = ctx.debug;
    if (ctx.net?.isClient) { dbg.credits = 0; dbg.xp = 0; dbg.startRound = 1; }
    if (dbg.credits) ctx.economy.addCredits(dbg.credits, 'debug');
    if (dbg.xp) ctx.economy.addXp(dbg.xp, 'debug');
    if (dbg.startRound > 1) ctx.waves.setRound?.(dbg.startRound);
    if (dbg.god) ctx.player.god = true;

    this._installDebugApi();
    audio?.playMusic?.('combat', { map: this.mapDef.id });
    events.emit('game:start', { map: this.mapDef });
    return this;
  }

  _makeEconomy(ctx) {
    const ev = () => ctx.events;
    if (ctx.net?.isClient) {
      // co-op client: this player's own wallet lives on the host (net/wallets.js); this mirrors it (netSet).
      return {
        credits: BALANCE.startCredits, xp: BALANCE.startXp,
        addCredits() {}, addXp() {},
        spendCredits() { console.warn('[economy] client wallet is host-authoritative; send a request'); return false; },
        spendXp() { return false; },
        netSet(credits, xp) {
          if (credits !== this.credits) { const d = credits - this.credits; this.credits = credits; if (d > 0) ctx.runStats.creditsEarned += d; ev().emit('credits:changed', { credits, delta: d, reason: 'net' }); }
          if (xp !== this.xp) { const d = xp - this.xp; this.xp = xp; if (d > 0) ctx.runStats.xpEarned += d; ev().emit('xp:changed', { xp, delta: d, reason: 'net' }); }
        },
      };
    }
    return {
      credits: BALANCE.startCredits,
      xp: BALANCE.startXp,
      addCredits(n, reason = '') {
        n = Math.round(n); if (!n) return;
        this.credits += n; if (n > 0) ctx.runStats.creditsEarned += n;
        ev().emit('credits:changed', { credits: this.credits, delta: n, reason });
      },
      spendCredits(n, reason = '') {
        n = Math.round(n);
        if (this.credits < n) { ev().emit('notify', { text: 'Not enough Credits', kind: 'error' }); return false; }
        this.credits -= n; ev().emit('credits:changed', { credits: this.credits, delta: -n, reason }); return true;
      },
      addXp(n, reason = '') {
        n = Math.round(n); if (!n) return;
        this.xp += n; if (n > 0) ctx.runStats.xpEarned += n;
        ev().emit('xp:changed', { xp: this.xp, delta: n, reason });
      },
      spendXp(n, reason = '') {
        n = Math.round(n);
        if (this.xp < n) { ev().emit('notify', { text: 'Not enough XP', kind: 'error' }); return false; }
        this.xp -= n; ev().emit('xp:changed', { xp: this.xp, delta: -n, reason }); return true;
      },
    };
  }

  _wireEvents(ctx) {
    const ev = ctx.events;
    ev.on('enemy:killed', ({ enemy, def, headshot, source }) => {
      if (source === 'self') return; // a bomber that blew itself up on a gate pays nothing
      const s = ctx.mods.stats;
      ctx.runStats.kills++;
      if (headshot) ctx.runStats.headshots++;
      ctx.runStats.killsByType[def.id] = (ctx.runStats.killsByType[def.id] || 0) + 1;
      if (def.boss) ctx.runStats.bossesKilled++;
      // co-op: every squad member's own wallet gets the full reward (host pays the client wallets)
      payAll(ctx, def.credits * s.creditGainMult, def.xp * s.xpGainMult, 'kill');
      if (s.healOnKill > 0 && source !== 'remote') ctx.player.heal(s.healOnKill); // co-op: clients heal themselves
    });
    ev.on('enemy:damaged', ({ amount }) => { ctx.runStats.damageDealt += amount; });
    ev.on('round:end', ({ round }) => { ctx.runStats.roundsCleared = Math.max(ctx.runStats.roundsCleared, round); });
    ev.on('stratagem:called', () => { ctx.runStats.stratagemsCalled++; });
    ev.on('player:died', () => { ctx.runStats.deaths++; });
    // co-op: only the host decides how the run ends (clients get 'over' from it)
    ev.on('player:outOfLives', () => {
      if (ctx.net?.isClient) return;
      if (ctx.net?.isHost) { ctx.net.checkAllOut(); return; }
      this.finish(false, 'All reinforcements lost');
    });
    ev.on('gate:destroyed', ({ index }) => {
      if (ctx.net?.isClient) return;
      if (index === ctx.chokepoints.list.length - 1) this.finish(false, 'The core has fallen');
    });
    ev.on('game:victory', () => { if (!ctx.net?.isClient) this.finish(true, 'Invasion repelled'); });
  }

  // ---------------------------------------------------------------- modals
  /** Open a modal UI (shop, intermission, pause). Frees the mouse. */
  openModal(modal, ...args) {
    if (this.modal === modal) return;
    if (this.modal) this.modal.close();
    this.modal = modal;
    this.modalOpenedAt = performance.now();
    this.ctx.uiOpen = true;
    this.paused = !!modal.pausesGame;
    modal.open(...args);
    this.input.exitLock();
  }
  /** Close the current modal and recapture the mouse. */
  closeModal() {
    const m = this.modal;
    this.modal = null;
    this.ctx.uiOpen = false;
    this.paused = false;
    m?.close();
    if (!this.over) this.input.requestLock();
  }
  toggleModal(modal) { if (this.modal === modal) this.closeModal(); else this.openModal(modal); }

  // ---------------------------------------------------------------- loop
  update(rawDt) {
    if (this.disposed) return;
    const ctx = this.ctx;
    const dt = Math.min(rawDt, 1 / 20) * ctx.time.scale;
    ctx.time.dt = dt;

    // global hotkeys
    if (!this.over) {
      // (the Esc that released the pointer lock and opened the pause menu must not close it again)
      if (this.modal && this.input.pressed('pause') && this.modal.closeOnEscape !== false && performance.now() - (this.modalOpenedAt || 0) > 300) {
        this.closeModal();
      } else if (!this.modal && this.input.locked && this.input.pressed('pause')) {
        this.openModal(ctx.ui.pause);
      } else if (this.input.pressed('intermission') && (ctx.waves.state === 'intermission' || ctx.waves.state === 'pregame')) {
        this.toggleModal(ctx.ui.intermission);
      }
      if (!this.modal && this.input.locked && this.input.pressed('interact')) {
        const term = ctx.chokepoints.nearestTerminal(ctx.player.position);
        if (term && term.distance < 3) this.openModal(ctx.ui.shop, term.index);
      }
    }

    if (!this.paused) {
      ctx.time.now += dt;
      this.elapsed += dt;
      ctx.player.update(dt);
      ctx.weapons.update(dt);
      ctx.stratagems.update(dt);
      ctx.enemies.update(dt);
      ctx.projectiles.update(dt);
      ctx.chokepoints.update(dt);
      if (!this.over) ctx.waves.update(dt);
      ctx.effects.update(dt);
      ctx.world.update?.(dt, this.camera);
    }
    ctx.player._lowHealthAudio?.();
    if (ctx.net) { try { ctx.net.update(rawDt); } catch (e) { console.error('[net] update failed', e); } }
    this.audio?.updateListener?.(this.camera);
    for (const k in ctx.ui) ctx.ui[k].update?.(rawDt);
    this.input.endFrame();
  }

  render() {
    if (this.disposed) return;
    this.vmCamera.fov = this.ctx.weapons?.viewmodelFov ?? 62;
    this.vmCamera.updateProjectionMatrix();
    this.composer.render();
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h);
    this.composer?.setSize(w, h);
    this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
    this.vmCamera.aspect = w / h; this.vmCamera.updateProjectionMatrix();
  }

  // ---------------------------------------------------------------- end
  /**
   * End the run. In co-op only the host calls this on its own; clients get it
   * from the host with the team summary (remoteSummary) and record their silver.
   */
  finish(won, reason, remoteSummary = null) {
    if (this.over) return;
    const ctx = this.ctx;
    if (ctx.net?.isClient && !remoteSummary) return;
    this.over = true;
    const rs = ctx.runStats;
    let summary;
    if (remoteSummary) {
      const st = { ...rs, ...(remoteSummary.stats || {}) };
      // personal accuracy stats stay the client's own
      st.shotsFired = rs.shotsFired; st.shotsHit = rs.shotsHit;
      st.creditsEarned = rs.creditsEarned; st.xpEarned = rs.xpEarned; // own wallet's income
      summary = {
        mapId: this.mapDef.id, mapName: this.mapDef.name, won, reason, silver: Math.max(0, Math.round(+remoteSummary.silver || 0)),
        roundsCleared: +remoteSummary.roundsCleared || 0, totalRounds: this.mapDef.rounds, kills: +remoteSummary.kills || 0,
        bossesKilled: +remoteSummary.bossesKilled || 0, time: this.elapsed, stats: st, coop: true,
      };
    } else {
      const silver = BALANCE.silver({
        roundsCleared: rs.roundsCleared, kills: rs.kills, won, bossesKilled: rs.bossesKilled, silverMult: this.mapDef.silverMult,
      });
      summary = {
        mapId: this.mapDef.id, mapName: this.mapDef.name, won, reason, silver,
        roundsCleared: rs.roundsCleared, totalRounds: this.mapDef.rounds, kills: rs.kills,
        bossesKilled: rs.bossesKilled, time: this.elapsed, stats: { ...rs },
      };
    }
    if (ctx.net) { summary.coop = true; summary.squad = (ctx.net.roster || []).map((r) => r.name); }
    if (!ctx.debug.noSave) recordRun(summary);
    if (ctx.net?.isHost) ctx.net.onFinish(summary);
    this.summary = summary;
    ctx.events.emit('game:over', summary);
    this.audio?.play?.(won ? 'victory' : 'defeat');
    this.audio?.playMusic?.(won ? 'victory' : 'defeat');
    // slow-mo, then show results
    ctx.time.scale = 0.35;
    setTimeout(() => {
      if (this.disposed) return;
      ctx.time.scale = 1;
      if (this.modal) this.modal.close();
      this.modal = ctx.ui.results; ctx.uiOpen = true; this.paused = true;
      this.input.exitLock();
      ctx.ui.results.open(summary);
    }, 2200);
  }

  /** Leave to the main menu (called by ResultsUI / PauseMenu). */
  exitToMenu() {
    const summary = this.summary || null;
    this.o.onExit?.(summary);
  }
  /** Abandon the run (pause menu). Counts as a loss with current stats. */
  abandon() {
    if (!this.over) this.finish(false, 'Run abandoned');
  }

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    window.removeEventListener('resize', this._onResize);
    this.input.onLockChange = null;
    const ctx = this.ctx;
    try { ctx.net?.dispose(); } catch (e) { console.warn('[net] dispose', e); }
    for (const k in ctx.ui) ctx.ui[k].dispose?.();
    for (const k of ['waves', 'stratagems', 'enemies', 'weapons', 'player', 'chokepoints', 'projectiles', 'effects', 'mods']) ctx[k]?.dispose?.();
    ctx.world?.dispose?.();
    ctx.events.clear();
    this.composer?.dispose?.();
    this.scene.traverse((o) => { if (o.geometry && !o.geometry.userData?.shared) o.geometry.dispose(); });
    if (window.__GAME__?.ctx === ctx) delete window.__GAME__;
  }

  _installDebugApi() {
    const ctx = this.ctx;
    const game = this;
    window.__GAME__ = {
      ctx, game,
      spawn(type, n = 1, opts = {}) { const out = []; for (let i = 0; i < n; i++) out.push(ctx.enemies.spawn(type, opts)); return out; },
      killAll() { for (const e of [...ctx.enemies.list]) ctx.enemies.damage(e, 1e9, { type: 'energy', source: 'debug' }); },
      // pid (co-op host only): pay that squad member's wallet instead of the local one
      credits(n = 1000, pid = 0) { walletFor(ctx, pid)?.addCredits(n, 'debug'); },
      xp(n = 1000, pid = 0) { walletFor(ctx, pid)?.addXp(n, 'debug'); },
      wallet(pid = 0) { const w = walletFor(ctx, pid); return w ? { credits: w.credits, xp: w.xp } : null; },
      god(on = true) { ctx.player.god = on; },
      timeScale(s = 1) { ctx.time.scale = s; },
      round(n) { ctx.waves.setRound?.(n); },
      skip() { ctx.waves.skip?.(); },
      win() { game.finish(true, 'debug'); },
      lose() { game.finish(false, 'debug'); },
      net: ctx.net,
      teleport(cpIndex) { const cp = ctx.chokepoints.list[cpIndex]?.cp; if (cp) ctx.player.teleport(cp.playerSpawn, cp.lookYaw); },
      enemies: ENEMIES,
    };
  }
}
