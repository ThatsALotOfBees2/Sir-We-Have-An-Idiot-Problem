// Automated playtest in headless Chromium.
//   node scripts/smoke.mjs [baseUrl=http://127.0.0.1:5173] [outDir=shots]   (env SMOKE_STEPS=<regex> to run a subset)
// Boots the menu, then a run, spawns every robot, calls every stratagem,
// fast-forwards rounds, and fails (exit 1) on any page error.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const { WEAPONS } = await import('../src/data/weapons.js');

const base = process.argv[2] || 'http://127.0.0.1:5173';
const out = process.argv[3] || 'shots';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
// Never hold a real pointer lock: headless Chromium keeps queueing raw pointer updates (~340/s) to a
// locked canvas, and while the long synchronous sims below block the main thread those pile up in the
// renderer's Blink GC heap (multi-GB, OOM-killed). Steps set ctx.input.locked by hand instead.
const noPointerLock = () => { Element.prototype.requestPointerLock = function () { return Promise.reject(new DOMException('smoke: pointer lock disabled', 'NotAllowedError')); }; };
await page.addInitScript(noPointerLock);
// SwiftShader on a busy machine can take many seconds per frame (ultra, 15 robots, 14 call-ins):
// screenshots wait for a frame, so the 30 s Playwright default is too tight.
page.setDefaultTimeout(180000);
const errors = [];
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}\n${e.stack}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`[console] ${m.text()}`); });
// SMOKE_STEPS=<regex> runs only matching steps (self-contained ones: 'quality preset', 'armory')
const only = process.env.SMOKE_STEPS ? new RegExp(process.env.SMOKE_STEPS) : null;
const step = async (name, fn) => { if (only && !only.test(name)) return; try { await fn(); console.log('ok  ', name); } catch (e) { errors.push(`[step ${name}] ${e.message}`); console.log('FAIL', name, e.message); } };

await step('menu', async () => {
  await page.goto(`${base}/`, { waitUntil: 'load' });
  await page.waitForSelector('.menu-side', { timeout: 30000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/menu.png` });
  for (const nav of ['loadout', 'armory', 'bestiary', 'settings', 'deploy']) {
    await page.click(`[data-nav="${nav}"]`); await page.waitForTimeout(150);
    if (nav === 'settings') { await page.waitForSelector('.set'); await page.keyboard.press('Escape'); await page.waitForTimeout(150); } // full-screen: Esc returns
  }
});
await step('settings: change, rebind, conflict, persist', async () => {
  await page.goto(`${base}/`, { waitUntil: 'load' });
  await page.waitForSelector('[data-nav="settings"]', { timeout: 30000 });
  await page.click('[data-nav="settings"]');
  await page.waitForSelector('.set .set-list', { timeout: 10000 });
  for (const t of ['graphics', 'gameplay', 'audio', 'controls', 'hud', 'access', 'danger']) {
    await page.click(`.set [data-tab="${t}"]`); await page.waitForTimeout(120);
    await page.screenshot({ path: `${out}/settings_${t}.png` });
  }
  // slider (FOV) + toggle (invert Y)
  await page.click('.set [data-tab="gameplay"]');
  await page.evaluate(() => { const i = document.querySelector('.srow[data-k="fov"] input[type=range]'); i.value = '95'; i.dispatchEvent(new Event('input', { bubbles: true })); i.dispatchEvent(new Event('change', { bubbles: true })); });
  await page.click('.srow[data-k="invertY"] [data-toggle]');
  // HUD scale really changes the root var
  await page.click('.set [data-tab="hud"]');
  await page.evaluate(() => { const i = document.querySelector('.srow[data-k="hudScale"] input[type=range]'); i.value = '1.2'; i.dispatchEvent(new Event('input', { bubbles: true })); });
  const hs = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--hud-scale').trim());
  if (hs !== '1.2') throw new Error(`--hud-scale not applied: ${hs}`);
  // rebind Reload -> T (listen flow), then Inspect -> E (conflicts with Interact) and Swap
  await page.click('.set [data-tab="controls"]');
  await page.click('.kbtn[data-act="reload"][data-slot="0"]');
  await page.waitForSelector('.kbtn.listen');
  await page.keyboard.press('t');
  const rl = await page.textContent('.kbtn[data-act="reload"][data-slot="0"]');
  if (rl.trim() !== 'T') throw new Error(`rebind failed: ${rl}`);
  await page.click('.kbtn[data-act="inspect"][data-slot="0"]');
  await page.keyboard.press('e');
  await page.waitForSelector('[data-swap]', { timeout: 3000 });
  if (!(await page.$('[data-unbind]'))) throw new Error('conflict shows no Unbind');
  await page.screenshot({ path: `${out}/settings_conflict.png` });
  await page.click('[data-swap]');
  if (await page.$('.kbrow.conflict')) throw new Error('conflict still shown after Swap');
  // listening: Esc cancels and does not leave the screen
  await page.click('.kbtn[data-act="melee"][data-slot="1"]');
  await page.keyboard.press('Escape');
  if (!(await page.$('.set')) || await page.$('.kbtn.listen')) throw new Error('Esc did not just cancel listening');
  // persisted + applied after a reload
  await page.reload({ waitUntil: 'load' });
  await page.waitForFunction(() => window.__APP__, null, { timeout: 30000 });
  const got = await page.evaluate(() => {
    const st = JSON.parse(localStorage.getItem('swhaip.profile.v1')).settings;
    const I = window.__APP__.input;
    const tap = (code) => { window.dispatchEvent(new KeyboardEvent('keydown', { code })); const r = { reload: I.is('reload'), inspect: I.is('inspect'), interact: I.is('interact') }; window.dispatchEvent(new KeyboardEvent('keyup', { code })); return r; };
    return { fov: st.fov, invertY: st.invertY, hudScale: st.hudScale, b: st.bindings, T: tap('KeyT'), E: tap('KeyE'), F: tap('KeyF'), R: tap('KeyR') };
  });
  console.log('     settings', JSON.stringify(got));
  if (got.fov !== 95 || got.invertY !== true || got.hudScale !== 1.2) throw new Error('settings not persisted');
  if (got.b.reload?.[0] !== 'KeyT' || got.b.inspect?.[0] !== 'KeyE' || got.b.interact?.[0] !== 'KeyF') throw new Error('bindings not persisted');
  if (!got.T.reload || got.R.reload || !got.E.inspect || got.E.interact || !got.F.interact) throw new Error('bindings not applied to input');
  // reset tabs back to defaults for the rest of the run
  await page.click('[data-nav="settings"]');
  await page.waitForSelector('.set .set-list');
  // both clicks in one tick: the confirm window is 3 s of real time, longer than a frame-starved page needs between Playwright clicks
  for (const t of ['controls', 'gameplay', 'hud']) { await page.click(`.set [data-tab="${t}"]`); await page.evaluate(() => { const r = document.querySelector('.set .reset-tab'); r.click(); r.click(); }); }
  const back = await page.evaluate(() => { const st = JSON.parse(localStorage.getItem('swhaip.profile.v1')).settings; return { fov: st.fov, b: Object.keys(st.bindings).length, hs: st.hudScale }; });
  if (back.fov !== 80 || back.b !== 0 || back.hs !== 1) throw new Error('reset tab failed ' + JSON.stringify(back));
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  if (await page.$('.set')) throw new Error('Esc did not leave settings');
});
await step('start run', async () => {
  await page.goto(`${base}/?play=rust_canyon&god=1&nosave=1&credits=5000&xp=3000&quality=low`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__GAME__, null, { timeout: 60000 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${out}/game_start.png` });
});
await step('settings apply live in a run (FOV, audio buses, render scale)', async () => {
  const got = await page.evaluate(async () => {
    const { ctx } = window.__GAME__, A = window.__APP__, s = ctx.settings;
    const same = s === A.profile.settings;
    const old = { fov: s.fov, musicVolume: s.musicVolume, uiVolume: s.uiVolume, gfxScale: s.gfxScale };
    s.fov = 100; s.musicVolume = 0.2; s.uiVolume = 0.35; s.gfxScale = 0.75;
    A.applySettings();
    await new Promise((r) => setTimeout(r, 700));
    for (let i = 0; i < 120; i++) ctx.game.update(1 / 60);
    const r = { same, fov: ctx.camera.fov, zoom: ctx.weapons?.zoom ?? 1, vol: A.audio.getVolumes?.(), scale: ctx.render.q.renderScale };
    Object.assign(s, old); A.applySettings();
    return r;
  });
  console.log('     live', JSON.stringify(got));
  if (!got.same) throw new Error('ctx.settings !== profile.settings');
  if (Math.abs(got.fov * got.zoom - 100) > 3) throw new Error(`FOV not applied live: ${got.fov}`);
  if (got.vol && (Math.abs(got.vol.music - 0.2) > 1e-6 || Math.abs(got.vol.ui - 0.35) > 1e-6)) throw new Error('audio buses not applied');
  if (Math.abs(got.scale - 0.75) > 0.01) throw new Error(`render scale not applied live: ${got.scale}`);
});
await step('movement: sprint, tactical sprint, slide, slide-jump', async () => {
  const got = await page.evaluate(async () => {
    const { ctx } = window.__GAME__, I = ctx.input, seen = new Set(), ev = [];
    const offs = ['player:slide', 'player:tacsprint', 'player:jump'].map((n) => ctx.events.on(n, (p) => ev.push(n + ':' + (p.phase ?? p.on ?? p.slideCancel))));
    const tick = () => new Promise((r) => setTimeout(r, 50));
    const press = (c) => { I.down.add(c); I.justPressed.add(c); }, release = (c) => { I.down.delete(c); I.justReleased.add(c); };
    const wait = async (ms) => { const t = performance.now(); while (performance.now() - t < ms) { seen.add(ctx.player.moveState); await tick(); } };
    I.locked = true;
    press('KeyW'); await wait(400); press('ShiftLeft'); await wait(600); release('ShiftLeft'); await wait(60); press('ShiftLeft'); await wait(800);
    press('KeyC'); await wait(250); press('Space'); await wait(1200);
    release('KeyC'); release('ShiftLeft'); release('KeyW'); await wait(400);
    offs.forEach((f) => typeof f === 'function' && f());
    I.locked = false;
    return { seen: [...seen], ev, broke: ctx.player.breakSprint() };
  });
  console.log('     move', JSON.stringify(got));
  for (const s of ['sprint', 'tacsprint', 'slide', 'air']) if (!got.seen.includes(s)) throw new Error(`never reached ${s}`);
});
await step('gun handling: inspect, sprint-out delay, ADS while sliding', async () => {
  // deterministic: drives Game.update with a fixed 60 Hz step (SwiftShader frame times would make
  // wall-clock waits cover only a few clamped frames)
  const got = await page.evaluate(() => {
    const { ctx } = window.__GAME__, I = ctx.input, W = ctx.weapons, P = ctx.player, G = ctx.game;
    const press = (c) => { I.down.add(c); I.justPressed.add(c); }, release = (c) => { I.down.delete(c); I.justReleased.add(c); };
    const sim = (sec, fn) => { for (let i = 0, n = Math.round(sec * 60); i < n; i++) { I.locked = true; G.update(1 / 60); fn?.(); } };
    window.__GAME__.teleport(0); sim(1.2);
    // inspect (F), cancelled by aiming
    press('KeyF'); sim(0.15); const inspecting = W.inspecting;
    press('Mouse2'); sim(0.15); const inspectCancelled = !W.inspecting; release('Mouse2'); sim(0.6);
    // sprint, then tap fire: the sprint breaks and the shot waits for the sprint-out delay
    const ammo0 = W.current.ammo;
    press('KeyW'); press('ShiftLeft'); sim(0.7);
    const wasSprinting = P.sprinting;
    press('Mouse0'); sim(1 / 60);
    const brokeSprint = !P.sprinting, sprintOut = W.sprintOutLeft > 0 && W.current.ammo === ammo0;
    release('Mouse0'); sim(0.7);
    const fired = ammo0 - W.current.ammo;
    // slide + ADS: allowed
    release('ShiftLeft'); sim(0.1); press('ShiftLeft'); sim(0.6);
    press('KeyC'); sim(0.05); release('KeyC'); press('Mouse2');
    let maxAds = 0, slid = false;
    sim(0.6, () => { if (P.sliding) { slid = true; maxAds = Math.max(maxAds, W.adsAmount); } });
    release('Mouse2'); release('ShiftLeft'); release('KeyW'); sim(0.4);
    I.locked = false;
    return { inspecting, inspectCancelled, wasSprinting, brokeSprint, sprintOut, fired, slid, maxAds: +maxAds.toFixed(2), sound: ctx.audio?.hasSound?.('slide') ?? null };
  });
  console.log('     gun', JSON.stringify(got));
  if (!got.inspecting || !got.inspectCancelled) throw new Error('inspect did not start / cancel');
  if (!got.wasSprinting || !got.brokeSprint || !got.sprintOut) throw new Error('fire did not break the sprint with a sprint-out delay');
  if (got.fired < 1) throw new Error('the trigger tap made during sprint-out never fired');
  if (!got.slid || got.maxAds < 0.3) throw new Error('could not aim while sliding');
});
await step('movement edge cases: call-in menu, modal and death mid-slide, tac-sprint-out', async () => {
  const got = await page.evaluate(() => {
    const { ctx } = window.__GAME__, I = ctx.input, W = ctx.weapons, P = ctx.player, G = ctx.game;
    const press = (c) => { I.down.add(c); I.justPressed.add(c); }, release = (c) => { I.down.delete(c); I.justReleased.add(c); };
    const sim = (sec, fn) => { for (let i = 0, n = Math.round(sec * 60); i < n; i++) { I.locked = true; G.update(1 / 60); fn?.(); } };
    const slide = () => { press('KeyW'); press('ShiftLeft'); sim(0.7); press('KeyC'); sim(1 / 60); release('KeyC'); sim(0.1); return P.sliding; };
    const reset = () => { for (const c of [...I.down]) release(c); sim(0.6); };
    const out = {};
    window.__GAME__.teleport(0); sim(1);
    // 1. hold Q mid-slide: the call-in code (WASD) must not steer or restart movement
    out.slid1 = slide(); press('KeyQ'); sim(0.1);
    out.menu = ctx.stratagems.menuOpen; press('KeyD'); press('KeyA'); sim(1.2);
    out.menuStill = ctx.stratagems.menuOpen; out.speedInMenu = +Math.hypot(P.velocity.x, P.velocity.z).toFixed(2); out.stateInMenu = P.moveState;
    reset(); ctx.stratagems.ready = null;
    // 2. pause modal mid-slide (freezes the run): the slide resumes after closing and ends normally, nothing sticks
    out.slid2 = slide(); G.openModal(ctx.ui.pause); sim(1.5); out.frozen = P.sliding; G.closeModal(); reset(); sim(1.2);
    out.afterModal = P.moveState; out.slideKAfterModal = +P.slideK.toFixed(2);
    // 3. die mid-slide, respawn: clean state, FOV back to normal
    out.slid3 = slide(); P.god = false; P.takeDamage(1e6, null, { type: 'energy' }); out.deadState = P.moveState;
    P.respawnTimer = 0.05; sim(0.2); reset(); sim(0.6); P.god = true;
    out.respawned = P.alive && !P.sliding && !P.sprinting; out.respawnState = P.moveState;
    out.fov = +ctx.camera.fov.toFixed(1); out.fovWant = ctx.settings.fov;
    // 4. tactical sprint -> fire: the sprint-out delay is longer than after a normal sprint
    press('KeyW'); press('ShiftLeft'); sim(0.6); release('ShiftLeft'); sim(0.05); press('ShiftLeft'); sim(0.4);
    out.tac = P.tacSprinting; press('Mouse0'); sim(1 / 60); out.tacOut = +W.sprintOutLeft.toFixed(3); release('Mouse0'); reset();
    press('KeyW'); press('ShiftLeft'); sim(0.6); press('Mouse0'); sim(1 / 60); out.sprintOut = +W.sprintOutLeft.toFixed(3); release('Mouse0'); reset();
    I.locked = false;
    return out;
  });
  console.log('     edge', JSON.stringify(got));
  if (!got.slid1 || !got.menu || !got.menuStill) throw new Error('call-in menu did not open mid-slide');
  if (got.speedInMenu > 0.5 || !['idle', 'crouch'].includes(got.stateInMenu)) throw new Error(`movement not locked while typing a call-in code (${got.speedInMenu} m/s, ${got.stateInMenu})`);
  if (got.afterModal !== 'idle' || got.slideKAfterModal > 0.05) throw new Error(`stuck after a modal mid-slide: ${got.afterModal} slideK ${got.slideKAfterModal}`);
  if (got.deadState !== 'dead' || !got.respawned || got.respawnState !== 'idle') throw new Error('death / respawn mid-slide left a bad state');
  if (Math.abs(got.fov - got.fovWant) > 1) throw new Error(`FOV ${got.fov} after respawn (want ${got.fovWant})`);
  if (!got.tac || !(got.tacOut > got.sprintOut && got.sprintOut > 0)) throw new Error(`tactical sprint-out ${got.tacOut} not longer than sprint-out ${got.sprintOut}`);
});
await step('spawn all robots', async () => {
  await page.evaluate(() => { const g = window.__GAME__; for (const id of Object.keys(g.enemies)) g.spawn(id, 1, { pathDist: 40 }); });
  await page.waitForTimeout(3000);
  await page.screenshot({ path: `${out}/robots.png` });
});
await step('stratagems', async () => {
  await page.evaluate(() => {
    const { ctx } = window.__GAME__;
    const ids = ['sentry_mg', 'resupply', 'orbital_lance', 'repair_drone', 'mine_field', 'hardwall', 'ems_pulse', 'eagle_carpet', 'sentry_mortar', 'tesla_tower', 'shield_dome', 'heavy_launcher', 'napalm_strike', 'railcannon'];
    const cp = ctx.chokepoints.list[0].cp;
    ids.forEach((id, i) => ctx.stratagems.debugCall(id, cp.position.clone().addScaledVector(cp.forward, -10 - i).addScaledVector(cp.right, (i % 3 - 1) * 4)));
  });
  await page.waitForTimeout(2500);
  await page.screenshot({ path: `${out}/stratagems.png` });
});
await step('towers: deploy all, upgrade Mk I-V, damage, sell', async () => {
  // deterministic: fixed 60 Hz Game.update steps (no wall-clock), robots marched through a tower gauntlet
  const got = await page.evaluate(async () => {
    const g = window.__GAME__, { ctx } = g, G = ctx.game, TM = ctx.stratagems.towers, lane = ctx.world.lane;
    const ids = Object.keys(TM.defs), MAX_TIER = TM.maxTier;
    const sim = (sec) => { for (let i = 0, n = Math.round(sec * 60); i < n; i++) G.update(1 / 60); };
    g.killAll(); g.teleport(0); sim(0.5);
    for (const t of [...TM.list]) t.remove?.();
    TM.list.length = 0; TM.byNid.clear();
    const cp = ctx.chokepoints.list[0].cp, cpd = lane.project(cp.position).dist;
    ctx.economy.addCredits(2e6, 'debug');
    const placed = {};
    ids.forEach((id, i) => {
      const side = i % 2 ? 1 : -1, k = i >> 1, d = cpd - 12 - k * 4.6, w = lane.widthAt(d);
      let lat = side * (w / 2 - 1.2);
      if (id === 'tower_wall') lat = 0;
      const pos = lane.pointAt(id === 'tower_wall' ? cpd - 6 : d, lat);
      ctx.stratagems.debugCall(id, pos);
      placed[id] = TM.list[TM.list.length - 1]?.nid;
    });
    sim(1.5);
    const deployed = TM.list.filter((t) => t.alive).length;
    // upgrade everything to Mk V: every step must charge exactly the quoted cost
    const bad = [];
    let charged = 0;
    for (const t of TM.list) {
      for (let k = t.tier; k < (MAX_TIER || 5); k++) {
        const c0 = ctx.economy.credits, cost = t.upgradeCost(), r = TM.upgrade(t.nid, 0);
        if (!r.ok || c0 - ctx.economy.credits !== cost) bad.push(`${t.id}@${k}: ${r.text} paid ${c0 - ctx.economy.credits}/${cost}`);
        charged += cost;
      }
      if (t.tier !== 5) bad.push(`${t.kind} tier ${t.tier}`);
    }
    const again = TM.upgrade(TM.list[0].nid, 0); // Mk V cannot upgrade further
    if (again.ok) bad.push('upgraded past Mk V');
    sim(1);
    // damage attribution by tower
    const dealt = {};
    const E = ctx.enemies, dmg0 = E.damage.bind(E);
    E.damage = (e, amt, info) => { const t = TM.cur; if (t && e?.alive) { const id = t.id; dealt[id] = (dealt[id] || 0) + Math.min(amt, e.hp); } return dmg0(e, amt, info); };
    const types = Object.keys(g.enemies).filter((k) => !/titan|overseer|boss/.test(k));
    let spawned = 0;
    for (let wave = 0; wave < 6; wave++) {
      for (let i = 0; i < 10; i++) { g.spawn(types[(wave * 10 + i) % types.length], 1, { pathDist: Math.max(5, cpd - 110 - i * 3) }); spawned++; }
      sim(6);
    }
    sim(8);
    E.damage = dmg0;
    const alive = TM.list.filter((t) => t.alive).length;
    // sell: owner-only, 50 % of everything spent
    const t0 = TM.list.find((t) => t.alive);
    const c0 = ctx.economy.credits, val = t0.sellValue(), sold = TM.sell(t0.nid, 0);
    const refund = ctx.economy.credits - c0;
    const notOwner = TM.list.find((t) => t.alive && t !== t0) ? TM.sell(TM.list.find((t) => t.alive && t !== t0).nid, 7) : { ok: false };
    sim(0.5);
    return { ids: ids.length, deployed, bad, charged, spawned, kills: ctx.runStats.kills, alive, dealt, sold: sold.ok, refund, val, notOwnerSold: notOwner.ok, left: TM.list.length, err: window.__LAST_FRAME_ERROR__ || null };
  });
  console.log('     towers', JSON.stringify({ ...got, dealt: undefined }));
  console.log('     dealt', Object.entries(got.dealt).map(([k, v]) => `${k}:${Math.round(v)}`).join(' '));
  if (got.err) throw new Error(got.err);
  if (got.deployed !== got.ids) throw new Error(`deployed ${got.deployed}/${got.ids}`);
  if (got.bad.length) throw new Error('upgrade: ' + got.bad.join('; '));
  if (!got.sold || got.refund !== got.val || got.refund <= 0) throw new Error(`sell refund ${got.refund} vs ${got.val}`);
  if (got.notOwnerSold) throw new Error('a non-owner could scrap a tower');
  for (const id of ['tower_uplink', 'tower_depot']) if (!(got.dealt[id] > 0)) throw new Error(`${id} dealt no damage`);
  await page.waitForTimeout(500);
  await page.screenshot({ path: `${out}/towers_mk5.png` });
});
await step('towers: each attack tower hurts robots on its own (Mk I)', async () => {
  const got = await page.evaluate(async () => {
    const g = window.__GAME__, { ctx } = g, G = ctx.game, TM = ctx.stratagems.towers, lane = ctx.world.lane;
    const TOWER_IDS = Object.keys(TM.defs);
    const sim = (sec) => { for (let i = 0, n = Math.round(sec * 60); i < n; i++) G.update(1 / 60); };
    const clear = () => { for (const t of [...TM.list]) t.remove(); TM.list.length = 0; TM.byNid.clear(); g.killAll(); };
    const cp = ctx.chokepoints.list[0].cp, cpd = lane.project(cp.position).dist;
    // support / control towers that deal no direct damage by design
    const passive = new Set(['tower_aegis', 'tower_repair', 'tower_amp', 'tower_radar', 'tower_decoy', 'tower_extractor', 'tower_wall', 'tower_stasis', 'tower_gravity']);
    const res = {};
    for (const id of TOWER_IDS) {
      if (passive.has(id)) continue;
      clear();
      const d = cpd - 30, w = lane.widthAt(d);
      ctx.stratagems.debugCall(id, lane.pointAt(d, w / 2 - 1.2));
      sim(1);
      const foes = [...g.spawn('scrapper', 3, { pathDist: d - 40 }), ...g.spawn('brute', 1, { pathDist: d - 45 }), ...g.spawn('drone', 1, { pathDist: d - 40 })].filter(Boolean);
      const hp0 = foes.map((e) => e.hp);
      sim(20);
      res[id] = Math.round(foes.reduce((a, e, i) => a + (hp0[i] - Math.max(0, e.alive ? e.hp : 0)), 0));
    }
    clear();
    return { res, err: window.__LAST_FRAME_ERROR__ || null };
  });
  console.log('     solo dmg', Object.entries(got.res).map(([k, v]) => `${k}:${v}`).join(' '));
  if (got.err) throw new Error(got.err);
  const idle = Object.entries(got.res).filter(([, v]) => !(v > 0)).map(([k]) => k);
  if (idle.length) throw new Error('no damage from ' + idle.join(', '));
});
await step('expansion call-ins: every new offense strike damages robots; every new supply works', async () => {
  // deterministic fixed 60 Hz steps (no wall clock); robots are held in place with a long stun
  const got = await page.evaluate(async () => {
    const g = window.__GAME__, { ctx } = g, G = ctx.game, S = ctx.stratagems, lane = ctx.world.lane, P = ctx.player;
    const { STRATAGEMS, EXPANSION_CALLINS, INTERMISSION_SUPPLIES, buySupply, supplyCost, stratIcon } = g.data;
    const sim = (sec) => { for (let i = 0, n = Math.round(sec * 60); i < n; i++) G.update(1 / 60); };
    const V = P.position.constructor;
    const ids = Object.keys(EXPANSION_CALLINS);
    const off = ids.filter((id) => STRATAGEMS[id].category === 'offense'), sup = ids.filter((id) => STRATAGEMS[id].category === 'supply');
    const cp = ctx.chokepoints.list[0].cp, cpd = lane.project(cp.position).dist;
    const res = {}, bad = [];
    // ---- offense: two clusters of robots (A at the beacon, B 10 m toward the spawn) incl. a flyer
    for (const id of off) {
      g.killAll(); sim(0.3);
      g.teleport(4); sim(0.2); // player far behind (nukes are lethal to squad-mates)
      const d = cpd - 35;
      const foes = [...g.spawn('scrapper', 4, { pathDist: d }), ...g.spawn('brute', 1, { pathDist: d }), ...g.spawn('drone', 1, { pathDist: d }), ...g.spawn('scrapper', 3, { pathDist: d - 10 })].filter(Boolean);
      sim(0.1);
      for (const e of foes) { e.stunTimer = 60; }
      const hp0 = foes.map((e) => e.hp);
      const z0 = S.zones.length;
      const at = lane.pointAt(id === 'logic_bomb' ? d + 3 : d, 0);
      at.y = ctx.world.groundHeight(at.x, at.z);
      S.debugCall(id, at);
      sim(id === 'hunter_drones' ? 14 : id === 'sweep_laser' ? 9.5 : 8);
      const dealt = Math.round(foes.reduce((a, e, i) => a + (hp0[i] - Math.max(0, e.alive ? e.hp : 0)), 0));
      res[id] = dealt;
      if (id === 'smoke_screen') {
        const zs = S.zones.filter((z) => z.type === 'smoke');
        const from = at.clone().add(new V(-20, 0, 0)).setY(at.y + 1.5), to = at.clone().add(new V(20, 0, 0)).setY(at.y + 1.5);
        if (!zs.length || !S.smokeBlocks(from, to)) bad.push('smoke: no smoke zone / does not block line of sight');
        res[id] = `zones ${zs.length}`;
      } else if (!(dealt > 0)) bad.push(`${id} dealt no damage`);
    }
    g.killAll(); sim(0.5);
    // ---- supply: every new supply call-in on the player
    g.teleport(1); sim(0.3);
    const here = () => { const p = P.position.clone(); p.y = ctx.world.groundHeight(p.x, p.z); return p; };
    const W = ctx.weapons;
    const check = {
      ammo_crate: [() => { for (const s of W.slots) if (s) s.reserve = 0; }, () => W.slots[0].reserve > 0],
      demo_pack: [() => { W.grenades = 0; }, () => W.grenades > 0],
      med_station: [() => { P.health = 20; }, () => P.health > 40],
      aegis_plates: [() => { P.overshield = 0; }, () => P.overshield >= 100],
      stim_cloud: [() => { P.speedBoostT = 0; P.health = 20; }, () => P.speedBoostT > 0 && P.health > 20],
      lmg_drop: [() => {}, () => W.slots[2]?.def.id === 'lmg_bulwark'],
      thumper_drop: [() => {}, () => W.slots[2]?.def.id === 'gl_thumper'],
      lance_drop: [() => {}, () => W.slots[2]?.def.id === 'rail_lance'],
      gate_crew: [() => { const a = ctx.chokepoints.active(); a.hp = a.maxHp * 0.3; window.__GH = a.hp; }, () => ctx.chokepoints.active().hp > window.__GH + ctx.chokepoints.active().maxHp * 0.4],
      reinforce_beacon: [() => { window.__LV = P.lives; }, () => P.lives === window.__LV + 1],
      salvage_cache: [() => { window.__CR = [ctx.economy.credits, ctx.economy.xp]; }, () => ctx.economy.credits - window.__CR[0] === STRATAGEMS.salvage_cache.params.credits && ctx.economy.xp - window.__CR[1] === STRATAGEMS.salvage_cache.params.xp],
      tower_pulse: [() => { const p = here().add(new V(3, 0, 0)); S.debugCall('sentry_mg', p); sim(0.5); const t = S.towers.list[S.towers.list.length - 1]; t.hp = t.maxHp * 0.2; window.__TW = t; }, () => window.__TW.hp > window.__TW.maxHp * 0.5 && window.__TW.pulseT > 0 && window.__TW.dmgMult > 1.2],
    };
    for (const id of sup) {
      const c = check[id];
      if (!c) { bad.push(`no smoke check for supply ${id}`); continue; }
      g.killAll();
      c[0]();
      S.debugCall(id, here());
      sim(id === 'salvage_cache' ? 27 : id === 'gate_crew' ? 13 : id === 'med_station' ? 3 : 1.2);
      const ok = !!c[1]();
      res[id] = ok;
      if (!ok) bad.push(`supply ${id} had no effect`);
    }
    // ---- intermission supplies: each charges its price and applies
    ctx.economy.addCredits(50000, 'debug');
    for (const sd of INTERMISSION_SUPPLIES) {
      if (sd.id === 'medkit') P.health = 10;
      if (sd.id === 'demo') W.grenades = 0;
      if (sd.id === 'plates') P.overshield = 0;
      if (sd.id === 'towerkit') { for (const t of S.towers.list) t.hp = t.maxHp * 0.2; }
      const cost = supplyCost(ctx, sd.id), c0 = ctx.economy.credits, x0 = ctx.economy.xp;
      const ok = buySupply(ctx, sd.id);
      const paid = c0 - ctx.economy.credits;
      const eff = sd.id === 'medkit' ? P.health >= P.maxHealth - 1 : sd.id === 'demo' ? W.grenades > 0 : sd.id === 'plates' ? P.overshield >= 100
        : sd.id === 'stim' ? P.speedBoostT > 0 && P.armorBuffT > 0 : sd.weapon ? W.slots[2]?.def.id === sd.weapon
        : sd.id === 'towerkit' ? S.towers.list.some((t) => t.alive && t.hp > t.maxHp * 0.5) : sd.id === 'intel' ? ctx.economy.xp - x0 === sd.xp : true;
      res['sup:' + sd.id] = `${ok ? 'ok' : 'FAIL'} ${paid}/${cost}`;
      if (!ok || paid !== cost || cost !== sd.cost || !eff) bad.push(`intermission ${sd.id}: ok ${ok} paid ${paid}/${cost} effect ${eff}`);
    }
    // ---- armory / loadout + uplink data: icon, code, desc for every new call-in
    for (const id of ids) { const d = STRATAGEMS[id]; if (!d.code?.length || !(d.creditCost > 0) || !(d.silverCost > 0) || stratIcon(d) !== id) bad.push(`${id}: data/icon incomplete`); }
    g.killAll(); sim(1);
    return { res, bad, zones: S.zones.length, err: window.__LAST_FRAME_ERROR__ || null };
  });
  console.log('     callins', Object.entries(got.res).map(([k, v]) => `${k}:${v}`).join(' '));
  if (got.err) throw new Error(got.err);
  if (got.bad.length) throw new Error(got.bad.join('; '));
  await page.evaluate(() => { const { ctx } = window.__GAME__; ctx.game.openModal(ctx.ui.intermission); });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/intermission_supplies.png` });
  await page.evaluate(() => window.__GAME__.ctx.game.closeModal());
});
await step('weapons + shop', async () => {
  await page.evaluate(() => {
    const { ctx } = window.__GAME__;
    ctx.weapons.giveSupportWeapon('rl_hammer');
    for (const id of ['hollow_points', 'volatile_rounds', 'tesla_coils', 'chain_reaction', 'adamant_core', 'second_wind']) ctx.mods.apply(id);
    ctx.game.openModal(ctx.ui.shop, 2);
  });
  await page.waitForTimeout(400);
  await page.screenshot({ path: `${out}/shop.png` });
  await page.evaluate(() => { const { ctx } = window.__GAME__; ctx.game.closeModal(); ctx.game.openModal(ctx.ui.intermission); });
  await page.waitForTimeout(300);
  await page.screenshot({ path: `${out}/intermission.png` });
  await page.evaluate(() => window.__GAME__.ctx.game.closeModal());
});
await step('fast-forward rounds', async () => {
  await page.evaluate(() => { const g = window.__GAME__; g.timeScale(4); g.ctx.waves.ready(); });
  for (let r = 0; r < 6; r++) { await page.waitForTimeout(2500); await page.evaluate(() => { const g = window.__GAME__; g.skip(); g.ctx.waves.ready(); }); }
  await page.waitForTimeout(1500);
  const st = await page.evaluate(() => { const g = window.__GAME__; return { round: g.ctx.waves.round, state: g.ctx.waves.state, kills: g.ctx.runStats.kills, fps: window.__FPS__, err: window.__LAST_FRAME_ERROR__ || null }; });
  console.log('     state', JSON.stringify(st));
  if (st.err) errors.push('[frame] ' + st.err);
  // clear the (2.5x sized) wave first: a software-rendered page with ~100 robots can't screenshot in 30 s
  await page.evaluate(() => { const g = window.__GAME__; g.skip(); g.timeScale(1); });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/late.png`, timeout: 90000 });
});
await step('results', async () => {
  await page.evaluate(() => { const g = window.__GAME__; g.timeScale(1); g.win(); });
  await page.waitForTimeout(3500);
  await page.screenshot({ path: `${out}/results.png` });
  await page.click('.results .btn.primary');
  await page.waitForSelector('.menu-side', { timeout: 10000 });
});
// every graphics preset (and 'auto', which must pick 'low' on SwiftShader) loads and renders without errors
for (const qn of ['auto', 'low', 'medium', 'high', 'ultra']) {
  await step(`quality preset ${qn}`, async () => {
    await page.goto(`${base}/?play=frost_relay&god=1&nosave=1&quality=${qn}`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__GAME__, null, { timeout: 180000 });
    await page.waitForTimeout(2500);
    const st = await page.evaluate(() => { const c = window.__GAME__.ctx, s = c.render.stats(); return { name: c.quality.name, requested: c.quality.requested, passes: s.passes, calls: s.calls, programs: s.programs, prewarmMs: s.prewarmMs, err: window.__LAST_FRAME_ERROR__ || null }; });
    console.log(`     ${qn}`, JSON.stringify(st));
    if (st.err) throw new Error(st.err);
    if (qn === 'auto' && st.name !== 'low') throw new Error(`auto picked ${st.name} on a software GPU`);
    if (qn !== 'auto' && st.name !== qn) throw new Error(`asked for ${qn}, got ${st.name}`);
    if (st.calls <= 0) throw new Error('nothing rendered');
    if (st.name === 'low' && (st.passes.length !== 1 || /GTAO|bloom|composite|SMAA|FXAA/.test(st.passes.join()))) throw new Error(`'low' must draw straight to the canvas, got ${st.passes}`);
    if (qn === 'ultra') await page.screenshot({ path: `${out}/quality_ultra.png` });
  });
}
// last, in its own page load: builds every gun model + viewmodel once
await step('armory: every gun equips, fires, aims, reloads, inspects', async () => {
  // deterministic 60 Hz stepping (see gun handling); each gun goes into the primary slot
  await page.goto(`${base}/?play=rust_canyon&god=1&nosave=1&quality=low`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__GAME__, null, { timeout: 180000 });
  await page.waitForTimeout(1500);
  const ids = Object.values(WEAPONS).filter((w) => w.slot !== 'support').map((w) => w.id);
  const got = await page.evaluate(async (ids) => {
    const { ctx } = window.__GAME__, I = ctx.input, W = ctx.weapons, G = ctx.game;
    const press = (c) => { I.down.add(c); I.justPressed.add(c); }, release = (c) => { I.down.delete(c); I.justReleased.add(c); };
    const sim = (sec) => { for (let i = 0, n = Math.round(sec * 60); i < n; i++) { I.locked = true; G.update(1 / 60); } };
    window.__GAME__.teleport(0); sim(0.3);
    const keep = W.slots[0], bad = [], fx = { proj: 0 };
    for (const id of ids) {
      const err0 = window.__LAST_FRAME_ERROR__ || null;
      try {
        if (W.slots[0] !== keep) { ctx.vmCamera.remove(W.slots[0].rig?.root); W.slots[0].rig?.dispose?.(); }
        W.slots[0] = W._makeSlot(id); W._equip(0, true); W.switchLeft = 0; sim(0.1);
        const s = W.current, def = s.def, rig = s.rig;
        let meshes = 0; rig.root.traverse((o) => { if (o.isMesh) meshes++; });
        if (!rig.muzzle || meshes < 10) bad.push(`${id}: model (${meshes} meshes, muzzle ${!!rig.muzzle})`);
        const shots0 = ctx.runStats.shotsFired, p0 = ctx.projectiles.list.length;
        press('Mouse2'); sim(0.5); const ads = W.adsAmount;
        press('Mouse0'); sim(def.fireMode === 'charge' ? def.chargeTime + 0.1 : def.spinUp ? def.spinUp + 0.4 : 0.6); release('Mouse0'); sim(0.05);
        if (def.fireMode === 'semi' || def.fireMode === 'pump' || def.fireMode === 'burst') { sim(1 / def.fireRate + 0.05); press('Mouse0'); sim(1 / 60); release('Mouse0'); sim(0.3); }
        release('Mouse2'); sim(0.3);
        const shots = ctx.runStats.shotsFired - shots0;
        fx.proj += Math.max(0, ctx.projectiles.list.length - p0);
        if (shots < 1) bad.push(`${id}: never fired`);
        if (ads < 0.8) bad.push(`${id}: ads ${ads.toFixed(2)}`);
        if (!def.usesHeat) {
          press('KeyR'); sim(1 / 60); release('KeyR');
          const started = W.reloading;
          sim((def.reloadTime || 1) * (def.reloadPerShell ? Math.max(1, W.magSize() - s.ammo) : 1) + 0.6);
          if (!started || W.reloading || s.ammo !== W.magSize()) bad.push(`${id}: reload (started ${started}, ammo ${s.ammo}/${W.magSize()})`);
        }
        press('KeyF'); sim(1 / 60); release('KeyF'); const insp = W.inspecting; sim(0.5); press('Mouse2'); sim(1 / 60); release('Mouse2'); sim(0.1);
        if (!insp) bad.push(`${id}: inspect`);
        const err = window.__LAST_FRAME_ERROR__ || null;
        if (err && err !== err0) bad.push(`${id}: frame error ${err}`);
      } catch (e) { bad.push(`${id}: ${e.message}`); }
    }
    if (W.slots[0] !== keep) { ctx.vmCamera.remove(W.slots[0].rig?.root); W.slots[0].rig?.dispose?.(); }
    W.slots[0] = keep; W._equip(0, true); sim(0.2);
    I.locked = false;
    return { guns: ids.length, bad, projectiles: fx.proj };
  }, ids);
  console.log('     armory', JSON.stringify({ guns: got.guns, projectiles: got.projectiles, bad: got.bad.length }));
  if (got.guns < 50) throw new Error(`only ${got.guns} guns`);
  if (got.bad.length) throw new Error(got.bad.join('; '));
});

await browser.close();
if (errors.length) { console.log('\nERRORS:\n' + [...new Set(errors)].join('\n')); process.exit(1); }
console.log('\nsmoke passed');
