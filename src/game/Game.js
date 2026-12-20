// Game session orchestrator. Owns the scene, the render pipeline, the shared
// `ctx` object every system receives, the economy and the run lifecycle.
// See ARCHITECTURE.md for the contract each system implements.
import * as THREE from 'three';
import { resolveQuality } from '../render/quality.js';
import { RenderPipeline } from '../render/pipeline.js';
import { createRobot } from '../models/robots.js';
import { setSurfaceQuality, surfaceReady } from '../models/materials.js';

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
import { TowerUpgradeUI } from '../ui/TowerUpgradeUI.js';
import { onSettingsChange } from '../ui/apply.js';
import { STRATAGEMS } from '../data/stratagems.js';
import { EXPANSION_CALLINS } from '../data/callins.js';
import { INTERMISSION_SUPPLIES } from '../data/supplies.js';
import { buySupply, supplyCost } from '../net/supply.js';
import { stratIcon } from '../ui/icons.js';

// Quality presets live in src/render/quality.js (QUALITY, resolveQuality).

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
   * @param {(text:string)=>void} [o.onStage]  loading-screen progress text (main.js)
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
    // ---- render setup (src/render/: quality presets + post pipeline; ctx.render)
    const q = resolveQuality(settings.quality, renderer, settings);
    this.quality = q;
    const stage = (t) => { try { this.o.onStage?.(t); } catch { /* ignore */ } };
    // model surface detail layer (models/materials.js) follows the preset: 'low' turns it off
    // and skips its texture downloads; it is re-applied on every live quality change below.
    setSurfaceQuality(q);

    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(settings.fov, innerWidth / innerHeight, 0.05, 900);
    camera.rotation.order = 'YXZ';
    scene.add(camera);
    // Viewmodel (first-person weapon + hands) renders in its own scene with a
    // depth clear so it never clips into walls. Its lights + environment follow
    // the map's sun/sky every frame (RenderPipeline._syncViewmodelLighting).
    const vmScene = new THREE.Scene();
    const vmCamera = new THREE.PerspectiveCamera(62, innerWidth / innerHeight, 0.01, 10);
    vmScene.add(vmCamera);
    const vmHemi = new THREE.HemisphereLight(0xffffff, 0x404040, 1.2); vmScene.add(vmHemi);
    const vmKey = new THREE.DirectionalLight(0xffffff, 2.2); vmKey.position.set(0.6, 1, 0.4); vmScene.add(vmKey);
    const vmRim = new THREE.DirectionalLight(0x9ab8ff, 0.9); vmRim.position.set(-1, 0.2, -0.6); vmScene.add(vmRim);
    vmScene.userData.lights = { hemi: vmHemi, key: vmKey, rim: vmRim };

    this.scene = scene; this.camera = camera; this.vmScene = vmScene; this.vmCamera = vmCamera;
    this.vmLights = { key: vmKey, rim: vmRim, hemi: vmHemi };

    const events = new EventBus();
    const pipeline = new RenderPipeline({ renderer, scene, camera, vmScene, vmCamera, settings, events, quality: q });
    this.pipeline = pipeline;
    const ctx = this.ctx = {
      game: this, renderer, scene, camera, vmScene, vmCamera, input, audio, events,
      profile, settings, loadout, mapDef: this.mapDef, quality: q,
      render: pipeline,    // src/render/pipeline.js (contract A): q, renderer, composer, depthTexture, near, far, setQuality(), stats()
      difficulty: this.mapDef.difficulty,
      targets: new Targets(),
      time: { now: 0, dt: 0, scale: 1 },
      uiRoot,
      uiOpen: false,
      debug: this.o.debug || {},
      runStats: {
        kills: 0, headshots: 0, damageDealt: 0, creditsEarned: 0, xpEarned: 0, roundsCleared: 0,
        bossesKilled: 0, stratagemsCalled: 0, deaths: 0, shotsFired: 0, shotsHit: 0, killsByType: {},
        gateLog: [], coreKiller: '', // results after-action report: [{index, round, t}], robot type nearest the core when it fell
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
    stage('Loading terrain, textures and sky…');
    ctx.world = await buildWorld(this.mapDef, scene, { renderer, quality: q, camera });
    pipeline.attachWorld(ctx.world);
    this._offQ = events.on('quality:changed', ({ q: nq } = {}) => setSurfaceQuality(nq || q));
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
    ctx.ui.towers = new TowerUpgradeUI(ctx, uiRoot); // tower upgrade prompt + card
    if (ctx.net) { ctx.ui.pause.pausesGame = false; ctx.ui.squad = new SquadHUD(ctx, uiRoot); } // co-op: the world keeps running
    // Settings applied live (src/ui/settings/): graphics keys re-resolve the render pipeline (coalesced for slider drags);
    // FOV / sensitivity / shake / bob / damage numbers are read live from ctx.settings.
    this._offSettings = onSettingsChange((keys) => {
      if (!keys.some((k) => k === 'quality' || /^(gfx|fx)/.test(k))) return;
      clearTimeout(this._gfxT);
      this._gfxT = setTimeout(() => { if (!this.disposed) { try { ctx.render.applySettings(); } catch (e) { console.warn('[settings] render apply failed', e); } } }, 120);
    });

    this._wireEvents(ctx);
    ctx.net?.init();

    // ---- render pipeline (built in src/render/pipeline.js; this.composer kept for back-compat)
    this.composer = pipeline;
    this._onResize = () => this.resize();
    window.addEventListener('resize', this._onResize);
    this.resize();
    // compile every shader now (behind the loading screen), incl. one robot of each type
    stage('Preparing materials and shaders…');
    await Promise.race([surfaceReady().catch(() => null), new Promise((r) => setTimeout(r, 8000))]);
    await this._prewarm(pipeline);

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
    audio?.setEnvironment?.(this.mapDef.id);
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
      payAll(ctx, Math.round(def.credits * BALANCE.killCreditMult * s.creditGainMult), Math.round(def.xp * BALANCE.killXpMult * s.xpGainMult), 'kill');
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
    // results: per-player kills (co-op host: pid 0 = the host itself / its call-ins), gate timeline, core killer
    this.pidKills = new Map();
    ev.on('enemy:killed', ({ headshot, source, pid }) => {
      if (source === 'self') return;
      const k = pid || ctx.net?.selfPid || 0;
      const r = this.pidKills.get(k) || { kills: 0, headshots: 0 };
      r.kills++; if (headshot) r.headshots++;
      this.pidKills.set(k, r);
    });
    ev.on('gate:destroyed', ({ index }) => {
      const rs = ctx.runStats;
      if (!rs.gateLog.some((g) => g.index === index)) rs.gateLog.push({ index, round: ctx.waves?.round || 0, t: Math.round(this.elapsed) });
      if (index === ctx.chokepoints.list.length - 1 && ctx.enemies) {
        const pos = ctx.chokepoints.list[index].cp.position, near = {};
        for (const e of ctx.enemies.query?.(pos, 18) || []) near[e.def.name] = (near[e.def.name] || 0) + 1;
        rs.coreKiller = Object.entries(near).sort((x, y) => y[1] - x[1])[0]?.[0] || '';
      }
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
    this.pipeline.render();
  }

  /** Shader warm-up behind the loading screen (stutter fix): scene, viewmodel, one robot per type. */
  async _prewarm(pipeline) {
    const extra = [];
    const rigs = [];
    const t0 = performance.now();
    try {
      // one of each type in a row in front of the camera (behind the loading screen), so the
      // warm-up frame also compiles their shadow-depth variants
      const cam = this.camera, fwd = new THREE.Vector3(), right = new THREE.Vector3(), pl = this.ctx.player;
      if (pl) { cam.position.set(pl.position.x, pl.position.y + pl.eyeHeight, pl.position.z); cam.rotation.set(0, pl.yaw, 0); }
      cam.updateMatrixWorld(); cam.getWorldDirection(fwd); fwd.y = 0; if (fwd.lengthSq() < 1e-6) fwd.set(0, 0, -1); fwd.normalize();
      right.set(-fwd.z, 0, fwd.x);
      let i = 0;
      // cloaking types spawn cloaked (transparent materials = separate programs, incl. shadow depth): warm both
      const warm = [];
      for (const id of Object.keys(ENEMIES)) { warm.push([id, 0]); if (ENEMIES[id].cloak) warm.push([id, 0.6]); }
      for (const [id, cloak] of warm) {
        try {
          const r = createRobot(id); rigs.push(r);
          const k = i++, p = r.root.position;
          p.copy(cam.position).addScaledVector(fwd, 14 + (k % 5) * 4).addScaledVector(right, ((k / 5 | 0) - 1) * 5);
          p.y = this.ctx.world?.groundHeight?.(p.x, p.z) ?? 0;
          r.update?.(1 / 60, { state: 'walk', speed: 1, moving: true, attackT: 0, aimYaw: 0, aimPitch: 0, hitFlash: 0, cloak, stunned: false, time: 0 });
          extra.push(r.root);
        } catch { /* skip */ }
      }
      // boss telegraphs / generator links / shield shells (game/bossFx.js): one of each mesh kind
      const bfx = this.ctx.enemies?.bfx;
      if (bfx) { const gp = cam.position.clone().addScaledVector(fwd, 12); gp.y = this.ctx.world?.groundHeight?.(gp.x, gp.z) ?? 0; const g = bfx.prewarmGroup(gp); extra.push(g); }
      this.prewarmBuildMs = Math.round(performance.now() - t0);
      await pipeline.prewarm(extra);
    } finally {
      // Keep the warm-up rigs (off-scene, never updated) until the run ends: disposing their
      // per-instance materials would release the freshly compiled programs (three frees a
      // program when its last material goes), and the first real spawn would compile again.
      for (const r of rigs) r.root.removeFromParent();
      this._warmRigs = rigs;
    }
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.pipeline?.setSize(w, h);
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
    // per-player table on co-op results: the host builds it, clients receive it with the summary
    if (ctx.net?.isHost) {
      summary.players = (ctx.net.roster || []).map((r) => {
        const k = this.pidKills.get(r.pid) || { kills: 0, headshots: 0 };
        return { pid: r.pid, name: r.name, kills: k.kills, headshots: k.headshots, lives: r.lives | 0, out: !!r.out };
      });
    } else if (remoteSummary && Array.isArray(remoteSummary.players)) {
      summary.players = remoteSummary.players.slice(0, 8).map((r) => ({
        pid: r.pid | 0, name: String(r.name || '?').slice(0, 24), kills: r.kills | 0, headshots: r.headshots | 0, lives: r.lives | 0, out: !!r.out,
      }));
    }
    if (summary.players) for (const r of summary.players) r.self = r.pid === ctx.net?.selfPid;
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
    this._offSettings?.(); clearTimeout(this._gfxT);
    window.removeEventListener('resize', this._onResize);
    this.input.onLockChange = null;
    const ctx = this.ctx;
    try { ctx.net?.dispose(); } catch (e) { console.warn('[net] dispose', e); }
    for (const k in ctx.ui) ctx.ui[k].dispose?.();
    for (const k of ['waves', 'stratagems', 'enemies', 'weapons', 'player', 'chokepoints', 'projectiles', 'effects', 'mods']) ctx[k]?.dispose?.();
    ctx.world?.dispose?.();
    for (const r of this._warmRigs || []) { try { r.dispose?.(); } catch { /* ignore */ } }
    this._warmRigs = null;
    this._offQ?.(); this._offQ = null;
    ctx.events.clear();
    this.pipeline?.dispose?.();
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
      // call-in / supply data for tests (scripts/smoke.mjs)
      data: { STRATAGEMS, EXPANSION_CALLINS, INTERMISSION_SUPPLIES, buySupply, supplyCost, stratIcon },
    };
  }
}
