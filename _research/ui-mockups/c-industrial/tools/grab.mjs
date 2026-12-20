import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { chromium } = require('playwright');
const [url, out, wait = '9000', evalJs = ''] = process.argv.slice(2);
const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.goto(url, { waitUntil: 'load', timeout: 60000 });
await page.waitForTimeout(+wait);
if (evalJs) { console.log(await page.evaluate(evalJs)); await page.waitForTimeout(1500); }
await page.addStyleTag({ content: '#ui{display:none!important} #loading{display:none!important}' });
await page.waitForTimeout(300);
await page.screenshot({ path: out });
await browser.close();
