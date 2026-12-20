// Robot perf probe: spawns N mixed robots (round-robin over the wave roster) and measures
//   * EnemyManager.update CPU ms/frame (fixed 60 Hz sim steps, no rendering),
//   * draw calls / triangles of a frame rendered from the active chokepoint,
//   * full Game frame (update + render) ms.
//   node scripts/perf-robots.mjs <baseUrl> [n=100] [ids=all|a,b,c]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');

const base = process.argv[2] || 'http://127.0.0.1:5300';
const n = +(process.argv[3] || 100);
const idsArg = process.argv[4] || 'all';
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.setDefaultTimeout(300000);
const errors = [];
page.on('pageerror', (e) => errors.push(`[pageerror] ${e.message}`));
await page.goto(`${base}/?play=rust_canyon&god=1&nosave=1&quality=low`, { waitUntil: 'load' });
await page.waitForFunction(() => window.__GAME__, null, { timeout: 90000 });
await page.waitForTimeout(1500);
const res = await page.evaluate(async ({ n, idsArg }) => {
  const g = window.__GAME__, ctx = g.ctx, E = g.enemies;
  ctx.waves.timer = 1e9; // hold the pregame: only our robots
  const ids = idsArg === 'all' ? Object.keys(E).filter((id) => !E[id].boss && !E[id].summonOnly && !E[id].miniBossRound) : idsArg.split(',');
  const len = ctx.world.lane.length;
  const gate0 = ctx.chokepoints.list[0].cp.dist;
  for (let i = 0; i < n; i++) g.spawn(ids[i % ids.length], 1, { pathDist: Math.max(2, Math.min(gate0 - 6, 4 + (i / n) * (gate0 - 10))) });
  g.teleport(0);
  // let them settle (summons etc.)
  const G = ctx.game;
  for (let i = 0; i < 30; i++) G.update(1 / 60);
  const upd = ctx.enemies.update.bind(ctx.enemies);
  let t = 0, frames = 0;
  ctx.enemies.update = (dt) => { const a = performance.now(); upd(dt); t += performance.now() - a; frames++; };
  for (let i = 0; i < 240; i++) G.update(1 / 60);
  ctx.enemies.update = upd;
  const enemyMs = t / frames;
  // one render: draw calls from the gate looking down the lane
  const r = ctx.renderer;
  r.info.autoReset = false; r.info.reset();
  const t0 = performance.now();
  G.render?.(); if (!G.render) ctx.render.render?.(ctx.scene, ctx.camera);
  const renderMs = performance.now() - t0;
  const calls = r.info.render.calls, tris = r.info.render.triangles;
  r.info.autoReset = true;
  // meshes per robot
  let meshes = 0; for (const e of ctx.enemies.list) e.rig.root.traverse((o) => { if (o.isMesh && o.visible) meshes++; });
  return { alive: ctx.enemies.list.length, types: ids.length, enemyMs: +enemyMs.toFixed(3), calls, tris, renderMs: +renderMs.toFixed(1), meshesPerRobot: +(meshes / Math.max(1, ctx.enemies.list.length)).toFixed(1) };
}, { n, idsArg });
console.log(JSON.stringify(res));
if (errors.length) console.log(errors.join('\n'));
await browser.close();
