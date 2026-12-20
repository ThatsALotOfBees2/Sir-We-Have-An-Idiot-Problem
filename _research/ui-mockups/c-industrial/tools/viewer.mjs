import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const jobs = JSON.parse(process.argv[2]);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
await Promise.all(jobs.map(async ([q, out, w = 1280, h = 720]) => {
  const page = await browser.newPage({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
  await page.goto('http://localhost:5291/viewer.html?' + q, { waitUntil: 'load', timeout: 90000 });
  await page.waitForFunction(() => window.__VIEWER_READY__ === true, null, { timeout: 120000 }).catch(() => console.log('not ready', q));
  await page.addStyleTag({ content: '#info{display:none!important}' });
  await page.waitForTimeout(800);
  await page.screenshot({ path: out });
}));
await browser.close();
