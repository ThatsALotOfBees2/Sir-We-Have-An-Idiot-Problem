import { createRequire } from 'module';
import fs from 'fs';
const require = createRequire('/opt/node22/lib/node_modules/');
const { chromium } = require('playwright');
const BASE = 'http://127.0.0.1:8765/';
const OUT = '/tmp/claude-0/s/148847220354/scratchpad/player-models/eval/shots/';
const jobs = JSON.parse(process.argv[2]);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const results = {};
for (const job of jobs) {
  const page = await browser.newPage({ viewport: { width: 900, height: 1200 } });
  const logs = []; page.on('console', m => logs.push(m.type() + ': ' + m.text())); page.on('pageerror', e => logs.push('ERR ' + e.message));
  await page.goto(BASE + 'viewer.html'); await page.waitForFunction(() => window.ready, null, { timeout: 60000 });
  const r = { info: await page.evaluate(([u, rg]) => api.load(u, rg), [job.model, job.rig]), steps: [] };
  for (const s of job.steps) {
    let res;
    if (s.reset) res = await page.evaluate(() => api.resetPose());
    if (s.play) res = await page.evaluate(p => api.play(p.url, p.name, p.t, p.retarget), s.play);
    if (s.fist) res = await page.evaluate(a => api.fist(a), s.fist);
    if (s.shot) { await page.evaluate(v => api.cam(v), s.view); await page.locator('canvas').screenshot({ path: OUT + job.id + '_' + s.shot + '.png' }); res = 'shot ' + s.shot; }
    r.steps.push(res);
  }
  r.logs = logs.filter(l => !/GPU stall|WebGL/.test(l)).slice(0, 20);
  results[job.id] = r; console.log(job.id, JSON.stringify(r, null, 0).slice(0, 3000));
  await page.close();
}
await browser.close();
fs.writeFileSync(OUT + 'results_' + Date.now() + '.json', JSON.stringify(results, null, 1));
