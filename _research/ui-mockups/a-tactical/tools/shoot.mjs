import { createRequire } from 'module'; const require = createRequire(import.meta.url); const { chromium } = require('playwright');
import path from 'path';
const R = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const only = process.argv.slice(2);
const SHOTS = [
  ['main-menu.html', 'main-menu'], ['loadout.html', 'loadout'],
  ['settings.html#graphics', 'settings-graphics'], ['settings.html#gameplay', 'settings-gameplay'], ['settings.html#audio', 'settings-audio'], ['settings.html#controls', 'settings-controls'], ['settings.html#hud', 'settings-hud'],
  ['hud.html', 'hud'], ['callin-open.html', 'callin-open'], ['callin-open.html#ready', 'callin-ready'],
  ['sentry-upgrade.html', 'sentry-upgrade'], ['sentry-upgrade.html#max', 'sentry-upgrade-max'],
  ['shop.html', 'shop'], ['intermission.html', 'intermission'],
  ['results.html', 'results-victory'], ['results.html#defeat', 'results-defeat'], ['lobby.html', 'lobby'], ['pause.html', 'pause'],
];
const b = await chromium.launch();
const p = await b.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
p.on('console', (m) => { if (m.type() === 'error') console.log('ERR', m.text()); });
p.on('pageerror', (e) => console.log('PAGEERR', e.message));
for (const [url, name] of SHOTS) {
  if (only.length && !only.some((o) => name.startsWith(o))) continue;
  const [file, hash] = url.split('#');
  await p.goto('about:blank');
  await p.goto('file://' + path.join(R, file) + (hash ? '#' + hash : ''));
  await p.evaluate(() => document.fonts.ready);
  await p.waitForTimeout(250);
  await p.screenshot({ path: path.join(R, 'shots', name + '.png') });
  console.log('shot', name);
}
await b.close();
