import fs from 'fs'; import path from 'path'; import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const out = path.join(here, '..');
const only = process.argv[2];
for (const f of fs.readdirSync(path.join(here, 'screens')).sort()) {
  if (!f.endsWith('.mjs') || (only && !f.startsWith(only))) continue;
  const mod = await import(path.join(here, 'screens', f) + '?t=' + Date.now());
  const pages = [].concat(mod.default());
  for (const p of pages) { fs.writeFileSync(path.join(out, p.file), p.html); console.log('wrote', p.file); }
}
