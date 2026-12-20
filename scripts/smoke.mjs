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
await browser.close();
if (errors.length) { console.log('\nERRORS:\n' + [...new Set(errors)].join('\n')); process.exit(1); }
console.log('\nsmoke passed');
