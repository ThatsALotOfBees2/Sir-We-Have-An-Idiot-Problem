// Automated playtest in headless Chromium.
//   node scripts/smoke.mjs [baseUrl=http://127.0.0.1:5173] [outDir=shots]
// Boots the menu, then a run, spawns every robot, calls every stratagem,
// fast-forwards rounds, and fails (exit 1) on any page error.
import { createRequire } from 'node:module';
import { mkdirSync } from 'node:fs';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const base = process.argv[2] || 'http://127.0.0.1:5173';
const out = process.argv[3] || 'shots';
mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
// SwiftShader on a busy machine can take many seconds per frame (ultra, 15 robots, 14 call-ins):
// screenshots wait for a frame, so the 30 s Playwright default is too tight.
page.setDefaultTimeout(180000);
const errors = [];
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}\n${e.stack}`));
page.on('console', (m) => { if (m.type() === 'error') errors.push(`[console] ${m.text()}`); });
const step = async (name, fn) => { try { await fn(); console.log('ok  ', name); } catch (e) { errors.push(`[step ${name}] ${e.message}`); console.log('FAIL', name, e.message); } };

await step('menu', async () => {
  await page.goto(`${base}/`, { waitUntil: 'load' });
  await page.waitForSelector('.menu-side', { timeout: 30000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: `${out}/menu.png` });
  for (const nav of ['loadout', 'armory', 'bestiary', 'settings', 'deploy']) { await page.click(`[data-nav="${nav}"]`); await page.waitForTimeout(150); }
});
await step('start run', async () => {
  await page.goto(`${base}/?play=rust_canyon&god=1&nosave=1&credits=5000&xp=3000&quality=low`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__GAME__, null, { timeout: 60000 });
  await page.waitForTimeout(2000);
  await page.screenshot({ path: `${out}/game_start.png` });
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
await browser.close();
if (errors.length) { console.log('\nERRORS:\n' + [...new Set(errors)].join('\n')); process.exit(1); }
console.log('\nsmoke passed');
