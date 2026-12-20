// Screenshot helper for visual QA.
//   node scripts/shot.mjs "<url>" out.png [--w=1280] [--h=720] [--wait=ms] [--eval="js"]
// Waits for window.__VIEWER_READY__ (viewer pages) or --wait ms (game pages),
// prints browser console errors/warnings, and writes a PNG.
// Start a dev server first, e.g.:  npx vite --port 5173 --strictPort &
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright'); // pre-installed globally in this environment

const [url, out = 'shot.png', ...rest] = process.argv.slice(2);
if (!url) { console.error('usage: node scripts/shot.mjs <url> <out.png> [--w=] [--h=] [--wait=] [--eval=]'); process.exit(1); }
const opt = Object.fromEntries(rest.map((a) => { const [k, ...v] = a.replace(/^--/, '').split('='); return [k, v.join('=')]; }));
const w = +opt.w || 1280, h = +opt.h || 720;

const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
const logs = [];
page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) logs.push(`[${m.type()}] ${m.text()}`); });
page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${e.stack || ''}`));
await page.goto(url, { waitUntil: 'load', timeout: 60000 });
if (url.includes('viewer.html')) {
  await page.waitForFunction(() => window.__VIEWER_READY__ === true, null, { timeout: 90000 }).catch(() => logs.push('[shot] viewer never became ready'));
  await page.waitForTimeout(+opt.wait || 300);
} else {
  await page.waitForTimeout(+opt.wait || 6000);
}
if (opt.eval) {
  try { console.log('eval ->', JSON.stringify(await page.evaluate(opt.eval))); } catch (e) { logs.push(`[eval] ${e.message}`); }
  await page.waitForTimeout(+opt.after || 1000);
}
await page.screenshot({ path: out });
console.log(`wrote ${out}`);
if (logs.length) console.log(logs.join('\n'));
await browser.close();
