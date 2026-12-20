// Inlines the SVG sprite (custom icons + selected lucide-static icons, ISC) into each page.
import fs from 'fs'; import path from 'path';
const R = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const LUCIDE = ['lock','check','copy','settings','user','crown','wifi','skull','crosshair','zap','clock','refresh-cw','play','chevron-right','chevron-left','chevron-down','x','triangle-alert','info','map-pin','keyboard','volume-2','monitor','mouse','eye','sliders-horizontal','log-out','flag','target','users','rotate-ccw','circle-help','trophy','radio','gauge','sparkles','wrench','layers','sun','cpu','arrow-up','arrow-right','pause','book-open','swords','link','shield','heart-pulse','timer','minus','plus','gamepad-2','circle-dot','move','hand','mic','bell-off','palette','scan','music','volume-x','headphones','door-open','house','medal','star','compass','activity'];
let sprite = fs.readFileSync(path.join(R, 'tools/custom-icons.svg'), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
sprite = sprite.replace(/class="f"/g, 'class="f" fill="currentColor" stroke="none"');
for (const n of LUCIDE) {
  const s = fs.readFileSync(path.join(R, 'node_modules/lucide-static/icons', n + '.svg'), 'utf8');
  const inner = s.replace(/<!--[\s\S]*?-->/g, '').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').trim();
  sprite += `<symbol id="i-${n}" viewBox="0 0 24 24">${inner}</symbol>\n`;
}
const SPR = `<svg width="0" height="0" style="position:absolute" aria-hidden="true"><!-- icons: custom (original) + lucide-static (ISC licence, see node_modules/lucide-static/LICENSE) -->\n${sprite}</svg>`;
const ico = (n, cls = '') => `<svg class="i ${cls}"><use href="#i-${n}"/></svg>`;
for (const f of fs.readdirSync(path.join(R, 'src')).filter((f) => f.endsWith('.html') && !f.startsWith('_'))) {
  let html = fs.readFileSync(path.join(R, 'src', f), 'utf8');
  for (let k = 0; k < 3; k++) html = html.replace(/<!--@include:([\w.-]+)(?: (\{.*?\}))?-->/g, (_, n, j) => { let t = fs.readFileSync(path.join(R, 'src', n), 'utf8'); if (j) for (const [a, b] of Object.entries(JSON.parse(j))) t = t.split(a).join(b); return t; });
  html = html.replace('<!--@icons-->', SPR);
  // shorthand: {{i:name}} or {{i:name:cls}}
  html = html.replace(/\{\{i:([a-z0-9_-]+)(?::([a-z0-9 -]+))?\}\}/g, (_, n, c) => ico(n, c || ''));
  // shorthand arrow code: {{code:DURRU:2}}  (2 = number lit)
  html = html.replace(/\{\{code:([UDLR]+)(?::(\d+))?(?::([a-z -]+))?\}\}/g, (_, c, on, cls) => {
    const k = +(on || 0);
    return `<span class="code ${cls || ''}">` + [...c].map((ch, i) => `<span class="ar${i < k ? ' on' : i === k && k > 0 ? ' next' : ''}">${ico('a' + ch.toLowerCase())}</span>`).join('') + '</span>';
  });
  fs.writeFileSync(path.join(R, f), html);
}
console.log('built');
