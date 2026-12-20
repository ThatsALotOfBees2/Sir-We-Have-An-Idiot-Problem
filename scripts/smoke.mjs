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
    if (qn === 'ultra') await page.screenshot({ path: `${out}/quality_ultra.png` });
  });
}
await browser.close();
if (errors.length) { console.log('\nERRORS:\n' + [...new Set(errors)].join('\n')); process.exit(1); }
console.log('\nsmoke passed');
