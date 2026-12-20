import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
import path from 'path'; import fs from 'fs'; import { fileURLToPath } from 'url';
const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = [
  ['main-menu.html', 'main-menu'], ['loadout.html', 'loadout'],
  ['settings.html?graphics', 'settings-graphics'], ['settings.html?gameplay', 'settings-gameplay'], ['settings.html?audio', 'settings-audio'],
  ['settings.html?controls', 'settings-controls'], ['settings.html?hud', 'settings-hud'],
  ['hud.html', 'hud'], ['callin-open.html', 'callin-open'], ['callin-open.html?ready', 'callin-ready'],
  ['sentry-upgrade.html', 'sentry-upgrade'], ['sentry-upgrade.html?max', 'sentry-max'],
  ['shop.html', 'shop'], ['intermission.html', 'intermission'], ['results.html', 'results'], ['lobby.html', 'lobby'], ['pause.html', 'pause'],
];
const filter = process.argv.slice(2);
fs.mkdirSync(path.join(root, 'png'), { recursive: true });
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
for (const [url, name] of SHOTS) {
  if (filter.length && !filter.some((f) => name.startsWith(f))) continue;
  const [file, hash] = url.split('?');
  if (!fs.existsSync(path.join(root, file))) continue;
  await page.goto('file://' + path.join(root, file) + (hash ? '?' + hash : ''));
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: '*{animation-play-state:paused!important;animation-delay:-1s!important}' });
  await page.waitForTimeout(150);
  await page.screenshot({ path: path.join(root, 'png', name + '.png') });
  console.log('shot', name);
}
await browser.close();
