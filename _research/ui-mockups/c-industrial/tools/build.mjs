// Tiny static "build": expands partial includes and two macros so each output
// HTML file is fully self-contained (inline SVG sprite, no runtime JS needed).
//   <!--@include name-->           -> src/partials/name.html
//   {{ic:name}}                     -> <svg class="ic"><use href="#i-name"/></svg>
//   {{ci:id}}                       -> call-in icon
//   {{w:id}}                        -> weapon silhouette
//   {{code:DURRU}} / {{code:DURRU:2}} / {{code-sm:...}} / {{code-lg:...}}
//                                    -> arrow code, first N arrows lit, N+1 marked "next"
import fs from 'node:fs';
import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const P = (...a) => path.join(root, ...a);

const arrow = (c, cls) => `<i class="fk-arrow ${c.toLowerCase()}${cls}"><svg><use href="#i-arrow-up"/></svg></i>`;
function code(seq, lit, size) {
  const n = lit === undefined ? -1 : +lit;
  return `<span class="fk-code${size ? ' fk-code--' + size : ''}">` + [...seq].map((c, i) => arrow(c, n < 0 ? '' : i < n ? ' hit' : i === n ? ' next' : '')).join('') + '</span>';
}
function expand(html, depth = 0) {
  if (depth > 6) throw new Error('include depth');
  html = html.replace(/<!--@include ([\w-]+)-->/g, (_, n) => expand(fs.readFileSync(P('src/partials', n + '.html'), 'utf8'), depth + 1));
  html = html.replace(/\{\{ic:([\w-]+)\}\}/g, (_, n) => `<svg class="ic"><use href="#i-${n}"/></svg>`);
  html = html.replace(/\{\{ci:([\w-]+)\}\}/g, (_, n) => `<svg class="ic"><use href="#ci-${n}"/></svg>`);
  html = html.replace(/\{\{w:([\w-]+)\}\}/g, (_, n) => `<svg class="ic w" viewBox="0 0 64 20"><use href="#w-${n}"/></svg>`);
  html = html.replace(/\{\{code(?:-(sm|lg))?:([UDLR]+)(?::(\d+))?\}\}/g, (_, size, seq, lit) => code(seq, lit, size));
  // settings-row helpers
  //   {{slider:70:85%}}  {{slider!:70:85%}} (changed)   {{tog:on}} {{tog:off}}   {{seg:Low|*High|Ultra}}  {{sel:FXAA}}
  html = html.replace(/\{\{slider(!?):([\d.]+):([^}]*)\}\}/g, (_, ch, v, out) => `<div class="fk-slider${ch ? ' is-changed' : ''}" style="--v:${v}%"><div class="track"><div class="fill"></div><div class="thumb"></div></div><output>${out}</output></div>`);
  html = html.replace(/\{\{tog:(on|off)\}\}/g, (_, v) => `<span class="fk-toggle${v === 'on' ? ' on' : ''}"></span>`);
  html = html.replace(/\{\{seg:([^}]*)\}\}/g, (_, list) => '<span class="fk-seg">' + list.split('|').map((o) => { const on = o.startsWith('*'); const rec = o.endsWith('^'); o = o.replace(/^\*/, '').replace(/\^$/, ''); return `<span class="${on ? 'on' : ''}${rec ? ' rec' : ''}">${o}</span>`; }).join('') + '</span>');
  html = html.replace(/\{\{sel:([^}]*)\}\}/g, (_, v) => `<span class="fk-select">${v}</span>`);
  return html;
}
const pages = fs.readdirSync(P('src/pages')).filter((f) => f.endsWith('.html'));
for (const f of pages) {
  fs.writeFileSync(P(f), expand(fs.readFileSync(P('src/pages', f), 'utf8')));
}
console.log('built', pages.join(', '));
