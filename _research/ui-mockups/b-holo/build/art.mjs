// Original illustrative SVG art for the mocks: map thumbnails, weapon & sentry holograms.
let uid = 0;
export function mapArt(m) {
  const id = 'g' + (uid++);
  const [top, bot] = m.sky;
  const sky = `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bot}"/></linearGradient>
    <linearGradient id="${id}f" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#020810" stop-opacity=".95"/></linearGradient></defs>
    <rect width="240" height="150" fill="url(#${id})"/>`;
  let s = '';
  switch (m.id) {
    case 'rust_canyon':
      s = `<circle cx="170" cy="46" r="14" fill="#ffe3b8" opacity=".85"/>
        <path d="M0 92 L40 70 L70 76 L100 62 L140 70 L175 58 L210 72 L240 66 V150 H0Z" fill="#c0703f" opacity=".7"/>
        <path d="M0 20 L22 30 L40 70 L58 96 L70 150 H0Z" fill="#7a3420"/><path d="M240 10 L214 34 L196 74 L180 100 L172 150 H240Z" fill="#6a2c1a"/>
        <path d="M0 118 Q120 100 240 118 V150 H0Z" fill="#a85a30"/>
        <g fill="#2a1712"><path d="M100 104 V80 l3 -4 3 4 V104Z"/><path d="M134 104 V80 l3 -4 3 4 V104Z"/><rect x="96" y="102" width="48" height="5"/></g>
        <rect x="106" y="82" width="28" height="20" fill="#6fe8ff" opacity=".28"/><path d="M106 82 H134" stroke="#9ff4ff" stroke-width=".8" opacity=".8"/>`;
      break;
    case 'frost_relay':
      s = `<path d="M0 84 L36 52 L62 70 L96 38 L132 72 L160 56 L200 80 L240 60 V150 H0Z" fill="#e8f0f8" opacity=".9"/>
        <path d="M96 38 L110 50 L100 56 L88 46Z" fill="#fff"/>
        <path d="M0 108 L60 92 L130 104 L190 90 L240 100 V150 H0Z" fill="#b9cad9"/>
        <g stroke="#2c3e52" stroke-width="2" fill="none"><path d="M168 98 L176 40 L184 98M171 76h10M172 60h8M170 88h12"/><path d="M176 40 v-8"/></g>
        <path d="M184 48 a10 10 0 0 1 12 -10 l-6 10Z" fill="#2c3e52"/>
        <g fill="#fff" opacity=".8">${Array.from({ length: 26 }, (_, i) => `<circle cx="${(i * 47) % 240}" cy="${(i * 29) % 120}" r="${i % 3 ? 0.9 : 1.4}"/>`).join('')}</g>`;
      break;
    case 'neon_district':
      s = `<g fill="#120c22">${[[0, 40, 30], [28, 62, 24], [50, 30, 34], [82, 54, 22], [102, 20, 30], [130, 48, 26], [154, 36, 32], [184, 58, 24], [206, 28, 34]].map(([x, y, w]) => `<rect x="${x}" y="${y}" width="${w}" height="${150 - y}"/>`).join('')}</g>
        <g>${Array.from({ length: 70 }, (_, i) => { const x = (i * 37) % 236 + 2, y = 36 + ((i * 53) % 100); return `<rect x="${x}" y="${y}" width="3" height="2" fill="${i % 4 ? '#ff4fd8' : '#45e3f2'}" opacity="${0.35 + (i % 5) * 0.12}"/>`; }).join('')}</g>
        <rect x="104" y="58" width="26" height="6" fill="#ff4fd8" opacity=".9"/><rect x="156" y="74" width="4" height="30" fill="#45e3f2" opacity=".9"/>
        <path d="M0 128 H240 V150 H0Z" fill="#1b1030"/><path d="M0 128 H240" stroke="#ff4fd8" stroke-width="1" opacity=".6"/>
        <g stroke="#9ab" stroke-width=".6" opacity=".35">${Array.from({ length: 30 }, (_, i) => `<path d="M${(i * 41) % 240} ${(i * 23) % 120} l-3 9"/>`).join('')}</g>`;
      break;
    case 'ironworks':
      s = `<g fill="#3a2a2a" opacity=".6"><ellipse cx="70" cy="40" rx="40" ry="12"/><ellipse cx="160" cy="30" rx="50" ry="14"/></g>
        <g fill="#140a08"><rect x="20" y="30" width="12" height="70"/><rect x="44" y="44" width="10" height="56"/><rect x="180" y="22" width="14" height="80"/>
        <path d="M0 100 V70 L30 60 L60 72 L90 58 L120 74 L150 60 L210 66 L240 56 V100Z"/><rect x="0" y="96" width="240" height="54"/></g>
        <path d="M0 122 Q60 112 120 124 T240 118 V132 Q180 126 120 136 T0 132Z" fill="#ff7a1a"/>
        <path d="M0 122 Q60 112 120 124 T240 118" stroke="#ffd27a" stroke-width="1.5" fill="none"/>
        <rect x="0" y="100" width="240" height="40" fill="url(#${id}g)"/>
        <defs><radialGradient id="${id}g" cx=".5" cy="1" r=".8"><stop offset="0" stop-color="#ff7a1a" stop-opacity=".45"/><stop offset="1" stop-color="#ff7a1a" stop-opacity="0"/></radialGradient></defs>`;
      break;
    case 'verdant_dam':
      s = `<path d="M0 70 Q60 52 120 66 T240 58 V150 H0Z" fill="#5f8f6a" opacity=".7"/>
        <path d="M0 76 Q120 52 240 76 L240 104 Q120 82 0 104Z" fill="#8c9a90"/>
        <g stroke="#6e7c72" stroke-width="1">${Array.from({ length: 11 }, (_, i) => `<path d="M${i * 24 + 6} ${70 - Math.sin(i / 10 * Math.PI) * 12} v${32 - Math.sin(i / 10 * Math.PI) * 4}"/>`).join('')}</g>
        <path d="M0 104 Q120 82 240 104 V150 H0Z" fill="#3c6f86"/>
        <g fill="#e6f6ff" opacity=".5"><rect x="80" y="100" width="8" height="40"/><rect x="150" y="98" width="8" height="42"/></g>
        <g fill="#24482c"><circle cx="10" cy="70" r="16"/><circle cx="30" cy="62" r="12"/><circle cx="228" cy="66" r="16"/><circle cx="206" cy="60" r="10"/><path d="M60 78 q4 14 0 22M180 76 q-4 16 0 24" stroke="#24482c" stroke-width="2" fill="none"/></g>`;
      break;
  }
  return `<svg class="map-art" viewBox="0 0 240 150" preserveAspectRatio="xMidYMid slice">${sky}${s}<rect width="240" height="150" fill="url(#${id}f)"/></svg>`;
}

export function rifleArt(cls = '') {
  return `<svg class="${cls}" viewBox="0 0 330 120" fill="none">
    <defs><linearGradient id="wf" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#7ff0fb" stop-opacity=".32"/><stop offset="1" stop-color="#1fc4d8" stop-opacity=".06"/></linearGradient></defs>
    <g stroke="#7ff0fb" stroke-width="1.3" fill="url(#wf)" stroke-linejoin="round">
      <path d="M8 52 L62 44 L74 44 L74 72 L54 80 L14 82 L8 74Z"/>
      <path d="M74 40 L196 40 L204 46 L204 68 L74 68Z"/>
      <path d="M204 44 L270 44 L274 48 L274 62 L204 64Z"/>
      <path d="M274 50 L308 50 L308 57 L274 57Z"/><path d="M308 46 L322 46 L322 61 L308 61Z"/>
      <path d="M134 68 L156 68 L166 104 L146 108Z"/>
      <path d="M100 68 L116 68 L110 98 L95 96Z"/>
      <path d="M122 26 L176 26 L180 40 L118 40Z"/><path d="M130 20 h36 v6 h-36Z"/>
    </g>
    <g stroke="#b2f7ff" stroke-width=".8" opacity=".55"><path d="M80 52 H196M210 52 H268M24 62 H70M140 78 L150 100"/><circle cx="148" cy="33" r="4"/></g>
    <g stroke="#45e3f2" stroke-width=".6" opacity=".35" stroke-dasharray="2 4"><path d="M0 112 H330"/><path d="M8 112 V86M322 112 V66"/></g>
  </svg>`;
}
export function pistolArt(cls = '') {
  return `<svg class="${cls}" viewBox="0 0 200 120" fill="none"><g stroke="#7ff0fb" stroke-width="1.3" fill="rgba(127,240,251,.14)" stroke-linejoin="round">
    <path d="M40 34 L170 34 L176 40 L176 54 L40 54Z"/><path d="M70 54 L112 54 L108 62 L96 62 L92 100 L64 102 L62 92Z"/><path d="M96 62 Q104 74 92 76"/></g>
    <g stroke="#b2f7ff" stroke-width=".8" opacity=".55"><path d="M48 44 H166"/></g></svg>`;
}

/** Sentry hologram per tier (1..5). Each tier adds hardware so the silhouette reads from range. */
export function sentryArt(tier, cls = '', color = '#7ff0fb') {
  const st = `stroke="${color}" stroke-width="1.4" stroke-linejoin="round"`;
  const fill = `fill="${color}" fill-opacity=".12"`;
  let g = `<path d="M18 58 L28 42 M46 58 L36 42 M32 42 V58" ${st}/><path d="M20 30 H44 V42 H20Z" ${st} ${fill}/><path d="M44 34 H58 M44 38 H54" ${st}/>`;
  if (tier >= 2) g += `<path d="M16 28 L20 26 V44 L16 42Z" ${st} ${fill}/><path d="M26 30 V24 H38 V30" ${st} ${fill}/>`;
  if (tier >= 3) g += `<path d="M44 31 H60 M44 41 H58" ${st}/><path d="M32 24 V14 M32 14 l4 -3" ${st}/><circle cx="32" cy="13" r="1.6" fill="${color}"/>`;
  if (tier >= 4) g += `<ellipse cx="32" cy="58" rx="20" ry="3.5" ${st} fill="none" opacity=".8"/><path d="M12 36 L8 36 M12 32 L6 30" ${st}/><path d="M22 46 H42" ${st}/>`;
  if (tier >= 5) g += `<ellipse cx="32" cy="10" rx="12" ry="2.6" ${st} fill="none"/><ellipse cx="32" cy="6" rx="7" ry="1.6" ${st} fill="none" opacity=".7"/><path d="M60 31 l3 0 M60 41 l3 0" stroke="${color}" stroke-width="3"/>`;
  return `<svg class="${cls}" viewBox="0 0 64 64" fill="none" style="filter:drop-shadow(0 0 4px ${color})">${g}</svg>`;
}
