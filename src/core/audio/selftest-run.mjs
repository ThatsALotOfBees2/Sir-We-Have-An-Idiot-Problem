// Headless runner for selftest.js:  node src/core/audio/selftest-run.mjs http://127.0.0.1:5188 [--rows]
import { createRequire } from 'node:module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const base = process.argv[2] || 'http://127.0.0.1:5173';
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const page = await browser.newPage();
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}/viewer.html?kind=prop`, { waitUntil: 'load' });
const res = await page.evaluate(async () => (await import('/src/core/audio/selftest.js')).runSelfTest());
const { rows, ...summary } = res;
if (process.argv.includes('--rows')) console.table(rows);
console.log(JSON.stringify(summary, null, 1));
await browser.close();
if (!res.ok || errors.length) { console.log('FAILED', errors); process.exit(1); }
console.log('audio selftest passed');
