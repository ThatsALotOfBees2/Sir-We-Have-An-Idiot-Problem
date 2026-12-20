// Icon registry. Game-specific icons are drawn for this project (original work).
// Generic UI chrome icons come from lucide-static (ISC licence, copied to ../icons/lucide/).
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
const here = path.dirname(fileURLToPath(import.meta.url));
const LUCIDE_DIR = path.join(here, '..', 'icons', 'lucide');

const F = (d) => `<path fill="currentColor" stroke="none" d="${d}"/>`;
export const CUSTOM = {
  silver: F('M12 1.6 21.5 12 12 22.4 2.5 12Z') + '<path stroke="rgba(0,0,0,.38)" stroke-width="1.2" d="M2.5 12h19M12 1.6 8.6 12 12 22.4 15.4 12Z"/>',
  credits: F('M12 1.6 21 6.8v10.4l-9 5.2-9-5.2V6.8Z') + '<path stroke="#1c1404" stroke-width="2.1" d="M15.3 9.3a3.9 3.9 0 1 0 0 5.4M12 6.3v11.4"/>',
  xp: F('M12 1.5l2.5 7 7 2.5-7 2.5-2.5 7-2.5-7-7-2.5 7-2.5Z') + F('M19 17.5l.9 2.1 2.1.9-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.9Z'),
  logo: '<path d="M12 1.8 21 7v10l-9 5.2L3 17V7Z"/><path d="M12 5.2 18 8.6v6.8L12 18.8 6 15.4V8.6Z" opacity=".45"/><path stroke-width="2.2" d="M12 8v5.2"/>' + F('M10.8 15.2h2.4v2.4h-2.4Z'),
  sentry: '<path d="M5 21.5 9 15M19 21.5 15 15M12 15v6.5"/><path d="M7 9h10v6H7Z"/><path d="M17 11h5.5M17 13h4M9.5 9V6.5h5V9"/>',
  mortar: '<path d="M3 21h18M7.5 21l2-5h5l2 5"/><path d="M10 16 16.8 4.2l2.6 1.5L13.5 16"/><path d="M15.5 6.4l2.6 1.5"/>',
  tesla: '<path d="M8 21.5h8M10 21.5V10h4v11.5M8.5 13h7M8.5 16.5h7"/><circle cx="12" cy="6" r="2.8"/><path d="M5.2 3.5 7 5.5 5 7M18.8 3.5 17 5.5 19 7"/>',
  pod: '<path d="M7.5 21h9l1-4.5V7.5L12 2 6.5 7.5v9Z"/><path d="M6.5 11h11M12 11v5.5"/><path d="M4 21h16"/>',
  orbital: '<path d="M12 2v12M9 2h6"/><circle cx="12" cy="17.5" r="3"/><path d="M3.5 21.5h17M7 14.5 4.5 12M17 14.5 19.5 12M12 9.5v0"/>',
  drone: '<path d="M8.5 10h7v4.5h-7Z"/><path d="M8.5 12H5.5M15.5 12h3M2.5 8.5h6M15.5 8.5h6M5.5 8.5V12M18.5 8.5V12"/><path d="M10.5 14.5v3l1.5 1.5 1.5-1.5v-3"/>',
  mines: '<circle cx="12" cy="14" r="4.2"/><path d="M12 7.2v2.4M5.4 14h2.4M16.2 14h2.4M7.4 9.4l1.6 1.6M16.6 9.4 15 11M2.5 21h19"/>' + F('M11 13h2v2h-2Z'),
  wall: '<path d="M2.5 9h19v11h-19ZM2.5 14.5h19M8 9v5.5M16 9v5.5M12 14.5V20"/><path d="M5 9V4.5M19 9V4.5M5 4.5h14"/>',
  ems: '<circle cx="12" cy="12" r="2.2"/><path d="M7.8 7.8a6 6 0 0 0 0 8.4M16.2 7.8a6 6 0 0 1 0 8.4M4.6 4.6a10.4 10.4 0 0 0 0 14.8M19.4 4.6a10.4 10.4 0 0 1 0 14.8"/>',
  jet: '<path d="M12 1.8 13.8 8l7.7 5.3v2.2l-7.7-2.2-.9 5 3 2.1v1.4l-3.9-1-3.9 1v-1.4l3-2.1-.9-5-7.7 2.2v-2.2L10.2 8Z"/>',
  dome: '<path d="M3.5 19a8.5 8.5 0 0 1 17 0Z"/><path d="M8 19a4 8.5 0 0 1 8 0M12 10.5V19M2 19h20M4.8 14.8h14.4"/>',
  launcher: '<path d="M2.5 14.5 17 8.2l2 4.3-14.5 6.3Z"/><path d="M17 8.2l3.2-1.3 1.3 2.8-2.5 2.8M7 16.8V21M11 15v6"/>',
  napalm: '<path d="M12 22c4 0 7-2.6 7-6.4 0-3-1.9-5-3-6.6-.5 2-1.4 3-2.4 3C13.6 8 12.1 5 9.2 2c0 3.6-4.2 6-4.2 12 0 4.6 3 8 7 8Z"/><path d="M12 22c-1.7 0-3-1.1-3-2.8 0-1.6 1.4-2.6 2-4.2 1.1 1.1 4 2.6 4 4.4 0 1.5-1.3 2.6-3 2.6Z"/>',
  rail: '<path d="M12 2v13M8.5 2v5.5L12 11l3.5-3.5V2"/><path d="M5 21.5 12 15l7 6.5M8 21.5 12 18l4 3.5"/>',
  gate: '<path d="M4 21V5.5l2-2.3 2 2.3V21M16 21V5.5l2-2.3 2 2.3V21M8 8h8M8 12h8M2 21h20"/>',
  core: '<path d="M12 2.5 20.2 7.2v9.6L12 21.5l-8.2-4.7V7.2Z"/><circle cx="12" cy="12" r="3.2"/>' + F('M10.8 10.8h2.4v2.4h-2.4Z'),
  grenade: '<circle cx="12" cy="14.2" r="6.6"/><path d="M10 7.6V5h4v2.6M14 5l3-2.2M8.8 14.2h6.4M12 11v6.4"/>',
  trooper: '<path d="M5 13.2a7 7 0 0 1 14 0v1.6H5Z"/><path d="M3 14.8h18M9 14.8v3.4h6v-3.4M12 6.2v3"/>',
  ammo: '<path d="M5.5 21V10.5L7.2 6l1.7 4.5V21ZM10.3 21V10.5L12 6l1.7 4.5V21ZM15.1 21V10.5L16.8 6l1.7 4.5V21Z"/><path d="M5.5 17.5h3.4M10.3 17.5h3.4M15.1 17.5h3.4"/>',
  robot: '<path d="M5 7.5h14v10.5H5Z"/><path d="M12 3.5v4M2.5 11v4M21.5 11v4M8.5 21h7"/>' + F('M8 10.8h2.6v2.6H8ZM13.4 10.8H16v2.6h-2.6Z'),
  medic: F('M9 2.8h6v6.2h6.2v6H15v6.2H9V15H2.8V9H9Z'),
  sprint: '<path d="M4.5 5.5 11 12l-6.5 6.5M12.5 5.5 19 12l-6.5 6.5"/>',
  bullet: '<path d="M9 21.5V9.2c0-3 1.4-5.4 3-7 1.6 1.6 3 4 3 7v12.3Z"/><path d="M9 17.5h6"/>',
  wrench: '<path d="M14.8 3.2a5.2 5.2 0 0 0-5.9 6.9L2.8 16.2l5 5 6.1-6.1a5.2 5.2 0 0 0 6.9-5.9l-3.2 3.2-3.4-.6-.6-3.4Z"/>',
  mouseL: '<rect x="5.5" y="2.5" width="13" height="19" rx="6.5"/><path d="M12 2.5V10M5.5 10h13"/>' + F('M12 3.2V9.4H6.2V9a5.8 5.8 0 0 1 5.8-5.8Z'),
  mouseR: '<rect x="5.5" y="2.5" width="13" height="19" rx="6.5"/><path d="M12 2.5V10M5.5 10h13"/>' + F('M12 3.2V9.4h5.8V9A5.8 5.8 0 0 0 12 3.2Z'),
  tri: F('M12 3.5 21.5 19.5h-19Z'),
  chev: '<path d="M6 9.5 12 15.5 18 9.5"/>',
  reroll: '<path d="M20 7.5A8.5 8.5 0 0 0 4.2 9M4 16.5A8.5 8.5 0 0 0 19.8 15"/><path d="M20.5 3v4.8h-4.8M3.5 21v-4.8h4.8"/>',
  boot: '<path d="M6 2.5h6v9l7.5 3.2c1.3.6 2 1.6 2 3V20H3.5v-5Z"/><path d="M3.5 17.5h18M12 11.5 10 13"/>',
  mag: '<path d="M8 2.5h8l-1 19H9.5Z"/><path d="M8.6 7h6.9M8.9 11h6.2"/>',
};

const lucideCache = {};
function lucide(name) {
  if (lucideCache[name] != null) return lucideCache[name];
  const f = path.join(LUCIDE_DIR, name + '.svg');
  if (!fs.existsSync(f)) {
    const src = path.join(here, '..', 'node_modules', 'lucide-static', 'icons', name + '.svg');
    if (!fs.existsSync(src)) throw new Error('icon missing: ' + name);
    fs.copyFileSync(src, f); // vendor the icon locally (ISC)
  }
  const src = fs.readFileSync(f, 'utf8');
  const inner = src.replace(/<!--[\s\S]*?-->/g, '').replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '').replace(/\s+/g, ' ').trim();
  return (lucideCache[name] = inner);
}

/** icon('sentry') -> inline <svg>. extra attrs via cls/style. */
export function icon(name, cls = '', style = '') {
  if (CUSTOM[name]) {
    return `<svg class="ic ${cls}" ${style ? `style="${style}"` : ''} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="miter" stroke-linecap="square" aria-hidden="true">${CUSTOM[name]}</svg>`;
  }
  return `<svg class="ic ${cls}" ${style ? `style="${style}"` : ''} viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${lucide(name)}</svg>`;
}
