// Render mock screens to PNG at 1280x720 @1x.  node tools/shoot.mjs [filter]
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const SHOTS = [
  ['main-menu.html', 'main-menu'],
  ['loadout.html', 'loadout'],
  ['settings.html?tab=graphics', 'settings-graphics'],
  ['settings.html?tab=gameplay', 'settings-gameplay'],
  ['settings.html?tab=audio', 'settings-audio'],
  ['settings.html?tab=controls', 'settings-controls'],
  ['settings.html?tab=hud', 'settings-hud'],
  ['hud.html', 'hud'],
  ['callin-open.html', 'callin-open'],
  ['callin-open.html?state=ready', 'callin-ready'],
  ['sentry-upgrade.html', 'sentry-upgrade'],
  ['sentry-upgrade.html?state=max', 'sentry-upgrade-max'],
  ['shop.html', 'shop'],
  ['intermission.html', 'intermission'],
  ['results.html', 'results-victory'],
  ['results.html?state=defeat', 'results-defeat'],
  ['lobby.html', 'lobby'],
  ['pause.html', 'pause'],
];
const filter = process.argv[2];
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('ERR', e.message));
page.on('console', (m) => { if (m.type() === 'error') console.log('console', m.text()); });
for (const [file, name] of SHOTS) {
  if (filter && !filter.split(',').includes(name)) continue;
  await page.goto('file://' + path.join(root, file), { waitUntil: 'load' });
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(root, 'shots', name + '.png') });
  console.log('shot', name);
}
await browser.close();
