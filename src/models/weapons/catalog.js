// Model configs for the armory expansion (data/armory.js). Each entry builds on a forge archetype.
import { forgeRifle, forgeBreak, forgePistol, forgeRevolver, forgeMinigun } from './forge.js';

const D = (name, cal, sn, sel = 'SAFE  SEMI  AUTO', w1, w2) => [name, cal, sn, sel, w1, w2];
const HEAVY_RECOIL = { kick: 0.05, rise: 0.05, roll: 0.03, side: 0.018 };

const CFG = {
  // -------------------------------------------------------------- carbines / rifles
  cb_scout: () => forgeRifle({
    id: 'cb_scout', decal: D('CB-1 SCOUT', '5.6 CARBINE', 'SN 01-5521-S'), zF: 0.17,
    guard: { type: 'oct', len: 0.17 }, barrel: { len: 0.07 }, muzzle: 'hider', stock: 'ar', optic: 'irons', mag: { type: 'curved', len: 0.85, mat: 'black' },
    P: { alt: 'tan', stock: 'polymer' }, extras: ['light'], recoil: { kick: 0.03, rise: 0.035, roll: 0.03, side: 0.014 },
  }),
  ar_kestrel: () => forgeRifle({
    id: 'ar_kestrel', decal: D('AR-2 KESTREL', '6.2 CASELESS', 'SN 02-1187-K', 'SAFE  SEMI  BURST'),
    guard: { type: 'oct', len: 0.24 }, barrel: { len: 0.11 }, muzzle: 'brake', stock: 'ar', optic: 'holo', mag: { type: 'curved', mat: 'polymer' },
    P: { alt: 'navy', accent: 'navy' }, extras: ['laser'], recoil: { kick: 0.03, rise: 0.035, roll: 0.025, side: 0.012 },
  }),
  br_sentinel: () => forgeRifle({
    id: 'br_sentinel', decal: D('BR-4 SENTINEL', '7.8 FULL POWER', 'SN 04-6630-B', 'SAFE  SEMI'), style: 'boxy', w: 0.038, zF: 0.2,
    guard: { type: 'round', len: 0.28 }, barrel: { len: 0.14, r: 0.0105, fluted: true }, muzzle: 'brake', stock: 'precision', optic: 'prism', mag: { type: 'box', mat: 'steel' },
    P: { alt: 'olive', stock: 'olive' }, extras: ['bipod'], recoil: { kick: 0.05, rise: 0.06, roll: 0.03, side: 0.014 }, flash: { color: 0xffb050, scale: 1.15 },
  }),
  cb_jackal: () => forgeRifle({
    id: 'cb_jackal', decal: D('CB-5 JACKAL', '6.2 CASELESS', 'SN 05-9014-J', 'SAFE  SEMI  2RB'), style: 'slab', zF: 0.17, action: 'side',
    guard: { type: 'slab', len: 0.16 }, barrel: { len: 0.06 }, muzzle: 'comp', stock: 'skeleton', optic: 'reflex', mag: { type: 'straight', len: 0.8, mat: 'tan' },
    P: { main: 'polySmooth', upper: 'black', alt: 'tan', accent: 'orange', furn: 'polymer' }, recoil: { kick: 0.03, rise: 0.04, roll: 0.03, side: 0.016 },
  }),
  ar_mantis: () => forgeRifle({
    id: 'ar_mantis', decal: D('AR-9 MANTIS', '5.6 BULLPUP', 'SN 09-2208-M'), bullpup: true, Y: 0.09, action: 'side', lhZ: 0.22,
    guard: { type: 'oct', len: 0.15 }, barrel: { len: 0.1 }, muzzle: 'hider', optic: 'reflex', mag: { type: 'curved', mat: 'tan' },
    P: { main: 'olive', upper: 'olive', furn: 'olive', alt: 'black' }, recoil: { kick: 0.03, rise: 0.035, roll: 0.03, side: 0.014 },
  }),
  ar_vanguard: () => forgeRifle({
    id: 'ar_vanguard', decal: D('AR-11 VANGUARD', '8.6 HEAVY', 'SN 11-4410-V'), w: 0.036,
    guard: { type: 'oct', len: 0.26, mat: 'black' }, barrel: { len: 0.12, r: 0.011 }, muzzle: 'brake', stock: 'fixed', optic: 'holo', mag: { type: 'curved', len: 0.8, mat: 'steel' },
    P: { main: 'tan', upper: 'tan', alt: 'black', stock: 'tan' }, extras: ['light'], recoil: HEAVY_RECOIL, flash: { color: 0xffa040, scale: 1.2 },
  }),
  ar_rebound: () => forgeRifle({
    id: 'ar_rebound', decal: D('AR-6 REBOUND', 'SMART 6.2', 'SN 06-3003-R', 'SAFE  AUTO  TRACK'), style: 'slab', accentHex: '#5dff8a',
    guard: { type: 'slab', len: 0.22 }, barrel: { len: 0.08 }, muzzle: 'comp', stock: 'skeleton', optic: 'holo', reticle: 'g_green', mag: { type: 'curved', mat: 'black' },
    P: { main: 'white', upper: 'black', alt: 'white', accent: 'navy', furn: 'polymer' }, recoil: { kick: 0.032, rise: 0.04, roll: 0.03, side: 0.015 },
  }),
  br_tempest: () => forgeRifle({
    id: 'br_tempest', decal: D('BR-21 TEMPEST', '7.8 FULL POWER', 'SN 21-7781-T'), style: 'boxy', w: 0.042, zF: 0.2,
    guard: { type: 'oct', len: 0.26 }, barrel: { len: 0.12, r: 0.011 }, muzzle: 'bigbrake', stock: 'heavy', optic: 'prism', mag: { type: 'box', len: 1.3, mat: 'black' },
    P: { alt: 'olive', stock: 'olive' }, extras: ['vgrip'], recoil: { kick: 0.055, rise: 0.06, roll: 0.035, side: 0.02 }, recoilK: 200, flash: { color: 0xffa040, scale: 1.3 },
  }),
  // -------------------------------------------------------------- SMGs
  smg_wasp: () => forgeRifle({
    id: 'smg_wasp', decal: D('SMG-22 WASP', '9.5MM', 'SN 22-0712-W', 'SAFE  AUTO'), pose: 'smg', style: 'slab', Y: 0.074, zR: -0.07, zF: 0.15, action: 'side', display: false,
    guard: { type: 'shroud', len: 0.1, mat: 'black' }, barrel: { len: 0.03, r: 0.008 }, muzzle: 'hider', stock: 'wire', optic: 'hoop', mag: { type: 'straight', z: 0.095, len: 0.9, mat: 'black' },
    P: { main: 'polySmooth', upper: 'steel', accent: 'red' }, lhZ: 0.2, casing: 'pistol', recoil: { kick: 0.025, rise: 0.025, roll: 0.035, side: 0.02 }, flash: { color: 0xffc060, scale: 0.8 },
  }),
  pdw_locust: () => forgeRifle({
    id: 'pdw_locust', decal: D('PDW-9 LOCUST', '5.7 AP', 'SN 09-5150-L', 'SAFE  AUTO'), pose: 'smg', style: 'slab', Y: 0.076, zR: -0.07, zF: 0.16, action: 'side',
    guard: { type: 'slab', len: 0.14, mat: 'polySmooth' }, barrel: { len: 0.04, r: 0.008 }, muzzle: 'comp', stock: 'skeleton', optic: 'reflex', mag: { type: 'straight', z: 0.095, len: 1.15, mat: 'tan' },
    P: { main: 'tan', upper: 'black', alt: 'polySmooth', accent: 'olive', furn: 'polymer' }, extras: ['vgrip'], casing: 'pistol',
    recoil: { kick: 0.022, rise: 0.022, roll: 0.025, side: 0.014 }, flash: { color: 0xffc060, scale: 0.8 },
  }),
  smg_buzzsaw: () => forgeRifle({
    id: 'smg_buzzsaw', decal: D('SMG-31 BUZZSAW', 'E-DRIVE 9.5', 'SN 31-0001-Z', 'SAFE  SPIN'), pose: 'smg', style: 'slab', Y: 0.076, zR: -0.07, zF: 0.16, action: 'side', display: false,
    guard: { type: 'energy', len: 0.13, mat: 'black' }, barrel: { len: 0.04, r: 0.008 }, muzzle: 'comp', stock: 'wire', optic: 'hoop', mag: { type: 'straight', z: 0.095, len: 1.1, mat: 'black' },
    P: { main: 'black', upper: 'yellow', alt: 'black', accent: 'hazard', glow: 'g_amber' }, extras: ['battery', 'fins'], glows: ['g_amber', 'g_heat'], casing: 'pistol',
    recoil: { kick: 0.02, rise: 0.018, roll: 0.03, side: 0.018, shake: 0.004 }, flash: { color: 0xffc060, scale: 0.8 },
  }),
  // -------------------------------------------------------------- shotguns
  sg_coachman: () => forgeBreak({ id: 'sg_coachman', decal: D('SG-2 COACHMAN', '12 GA SXS', 'SN 02-1885-C'), barrels: 2, len: 0.56, stock: true, P: { main: 'steelLight', furn: 'wood', grip: 'wood' }, recoil: { kick: 0.08, rise: 0.12, roll: 0.04, side: 0.02 } }),
  sg_warthog: () => forgeRifle({
    id: 'sg_warthog', decal: D('SG-7 WARTHOG', '12 GA AUTO', 'SN 07-2121-W'), style: 'boxy', w: 0.044, Y: 0.09, zF: 0.2,
    guard: { type: 'slab', len: 0.22, mat: 'black' }, barrel: { len: 0.1, r: 0.012 }, muzzle: 'shotgun', stock: 'fixed', optic: 'reflex', mag: { type: 'shellbox', z: 0.135, len: 0.75, mat: 'black' },
    P: { main: 'olive', upper: 'olive', alt: 'black', stock: 'polymer' }, extras: ['saddle'], casing: 'shell', recoil: { kick: 0.07, rise: 0.08, roll: 0.035, side: 0.02 }, recoilK: 170, flash: { color: 0xffa040, scale: 1.5 },
  }),
  sg_mauler: () => forgeRifle({
    id: 'sg_mauler', decal: D('SG-9 MAULER', '12 GA SLUG', 'SN 09-0450-M', 'SAFE  FIRE'), style: 'slab', w: 0.04, Y: 0.082, zR: -0.06, zF: 0.17, action: 'none', display: false,
    pump: { z: 0.3 }, guard: { len: 0.34, mat: 'polymer' }, barrel: { len: 0.37, r: 0.011 }, muzzle: 'brake', stock: 'fixed', optic: 'irons', shellMat: 'shellGreen',
    P: { main: 'black', upper: 'black', alt: 'polymer', accent: 'olive', stock: 'polymer' }, extras: ['saddle'], casing: 'shell',
    recoil: { kick: 0.1, rise: 0.14, roll: 0.04, side: 0.02 }, recoilK: 150, flash: { color: 0xffa040, scale: 1.5 },
  }),
  sg_dragon: () => forgeRifle({
    id: 'sg_dragon', decal: D('SG-12I DRAGONBREATH', '12 GA INCENDIARY', 'SN 12-6666-D', 'SAFE  FIRE', '! INCENDIARY', '  AMMO'), style: 'ar', w: 0.04, Y: 0.082, zR: -0.06, zF: 0.17, action: 'none', display: false, accentHex: '#ff8030',
    pump: { z: 0.3 }, guard: { len: 0.34, mat: 'wood' }, barrel: { len: 0.37, r: 0.011 }, muzzle: 'shotgun', stock: 'fixed', optic: 'reflex', shellMat: 'orange',
    P: { main: 'steel', upper: 'steel', alt: 'wood', stock: 'wood', grip: 'wood' }, extras: ['saddle'], casing: 'shell',
    recoil: { kick: 0.1, rise: 0.14, roll: 0.04, side: 0.02 }, recoilK: 150, flash: { color: 0xff7020, scale: 1.9 },
  }),
  sg_hydra: () => forgeRifle({
    id: 'sg_hydra', decal: D('SG-30 HYDRA', '12 GA DRUM', 'SN 30-3030-H'), pose: 'heavy', style: 'boxy', w: 0.05, Y: 0.092, zF: 0.21,
    guard: { type: 'oct', len: 0.2, mat: 'black' }, barrel: { len: 0.1, r: 0.012 }, muzzle: 'shotgun', stock: 'heavy', optic: 'holo', mag: { type: 'drum', z: 0.135, len: 1.05, mat: 'olive' },
    P: { alt: 'olive', stock: 'polymer' }, extras: ['vgrip'], casing: 'shell', recoil: { kick: 0.06, rise: 0.06, roll: 0.035, side: 0.022 }, recoilK: 180, flash: { color: 0xffa040, scale: 1.5 },
  }),
  // -------------------------------------------------------------- marksman / snipers
  dmr_heron: () => forgeRifle({
    id: 'dmr_heron', decal: D('DMR-7 HERON', '6.8 MATCH', 'SN 07-7702-H', 'SAFE  SEMI'),
    guard: { type: 'oct', len: 0.28, mat: 'white' }, barrel: { len: 0.15, fluted: true }, muzzle: 'brake', stock: 'skeleton', optic: 'scope', mag: { type: 'box', mat: 'black' },
    P: { main: 'white', upper: 'white', alt: 'white', stock: 'polymer', accent: 'navy' }, recoil: { kick: 0.05, rise: 0.06, roll: 0.03, side: 0.014 }, flash: { color: 0xffb050, scale: 1.1 },
  }),
  sr_widow: () => forgeRifle({
    id: 'sr_widow', decal: D('SR-1 WIDOW', '8.6 MAGNUM', 'SN 01-0013-W', 'SAFE  FIRE'), style: 'slab', w: 0.036, zR: -0.08, zF: 0.17, action: 'bolt', display: false,
    guard: { type: 'round', len: 0.3 }, barrel: { len: 0.24, r: 0.011, fluted: true }, muzzle: 'brake', stock: 'precision', optic: 'longscope', mag: { type: 'box', len: 0.7, mat: 'black' },
    P: { main: 'black', upper: 'steel', alt: 'olive', stock: 'olive', accent: 'olive' }, extras: ['bipod'], boltCycle: 0.62,
    recoil: { kick: 0.08, rise: 0.1, roll: 0.03, side: 0.015 }, recoilK: 170, flash: { color: 0xffb050, scale: 1.4 },
  }),
  sr_wraith: () => forgeRifle({
    id: 'sr_wraith', decal: D('SR-8 WRAITH', '7.8 SUBSONIC', 'SN 08-0808-X', 'SAFE  FIRE'), style: 'slab', w: 0.036, zR: -0.08, zF: 0.17, action: 'bolt', display: false,
    guard: { type: 'slab', len: 0.26, mat: 'black' }, barrel: { len: 0.1, r: 0.01 }, muzzle: 'supp', stock: 'skeleton', optic: 'scope', mag: { type: 'box', mat: 'black' },
    P: { main: 'polySmooth', upper: 'black', alt: 'black', accent: 'navy', furn: 'polymer' }, boltCycle: 0.4,
    recoil: { kick: 0.06, rise: 0.07, roll: 0.025, side: 0.012 }, flash: { color: 0xffb050, scale: 0.35 },
  }),
  sr_leviathan: () => forgeRifle({
    id: 'sr_leviathan', decal: D('SR-50 LEVIATHAN', '14.5 AMR', 'SN 50-5000-L', 'SAFE  SEMI', '! RECOIL', '  HAZARD'), pose: 'heavy', style: 'boxy', w: 0.05, Y: 0.095, zR: -0.1, zF: 0.24,
    guard: { type: 'shroud', len: 0.3, mat: 'black' }, barrel: { len: 0.3, r: 0.014 }, muzzle: 'bigbrake', stock: 'heavy', optic: 'longscope', mag: { type: 'box', len: 1.0, mat: 'tan' },
    P: { main: 'tan', upper: 'tan', alt: 'black', stock: 'tan' }, extras: ['bipod'], recoil: { kick: 0.12, rise: 0.13, roll: 0.04, side: 0.02 }, recoilK: 130, flash: { color: 0xffa040, scale: 2.0 },
  }),
  // -------------------------------------------------------------- machine guns
  lmg_rampart: () => forgeRifle({
    id: 'lmg_rampart', decal: D('LMG-60 RAMPART', '6.8 DRUM', 'SN 60-6006-R', 'SAFE  AUTO'), pose: 'heavy', style: 'boxy', w: 0.05, Y: 0.095, zF: 0.22,
    guard: { type: 'shroud', len: 0.24, mat: 'steel' }, barrel: { len: 0.12, r: 0.012 }, muzzle: 'hider', stock: 'heavy', optic: 'reflex', mag: { type: 'drum', z: 0.14, len: 1.15, mat: 'black' },
    P: { alt: 'steel', stock: 'polymer' }, extras: ['bipod', 'vgrip', 'carry'], recoil: { kick: 0.04, rise: 0.03, roll: 0.03, side: 0.02 }, recoilK: 260, flash: { color: 0xffa040, scale: 1.2 },
  }),
  mg_reaper: () => forgeMinigun({ id: 'mg_reaper', decal: D('MG-120 REAPER', '6.8 ROTARY', 'SN 120-0006-R', 'SAFE  SPIN  FIRE', '! BARRELS', '  SPIN'), P: { main: 'steel', alt: 'olive' } }),
  // -------------------------------------------------------------- launchers
  gl_leech: () => forgeRifle({
    id: 'gl_leech', decal: D('GL-3 LEECH', '40MM ADHESIVE', 'SN 03-4040-L', 'SAFE  FIRE', '! STICKY', '  ORDNANCE'), pose: 'heavy', style: 'slab', w: 0.05, Y: 0.095, zR: -0.08, zF: 0.18, action: 'none', accentHex: '#9aff60',
    guard: { type: 'slab', len: 0.14, mat: 'olive' }, barrel: { len: 0.12, r: 0.022, mat: 'steel' }, muzzle: 'bore', stock: 'fixed', optic: 'holo', reticle: 'g_green', mag: { type: 'drum', z: 0.12, len: 1.1, mat: 'olive' },
    P: { main: 'black', upper: 'olive', alt: 'olive', accent: 'hazard', stock: 'polymer' }, extras: ['vgrip'], casing: null,
    recoil: { kick: 0.08, rise: 0.1, roll: 0.03, side: 0.02 }, recoilK: 170, flash: { color: 0xffa040, scale: 1.3 },
  }),
  gl_hailstorm: () => forgeRifle({
    id: 'gl_hailstorm', decal: D('GL-9 HAILSTORM', '40MM CLUSTER', 'SN 09-9999-H', 'SAFE  FIRE', '! SUBMUNITIONS', ''), pose: 'heavy', style: 'boxy', w: 0.054, Y: 0.1, zF: 0.2, action: 'none',
    guard: { type: 'oct', len: 0.12, mat: 'orange' }, barrel: { len: 0.14, r: 0.025, mat: 'black' }, muzzle: 'bore', stock: 'heavy', optic: 'reflex', mag: { type: 'drum', z: 0.13, len: 1.25, mat: 'orange' },
    P: { alt: 'orange', stock: 'polymer' }, extras: ['vgrip'], casing: null, recoil: { kick: 0.09, rise: 0.11, roll: 0.03, side: 0.02 }, recoilK: 160, flash: { color: 0xffa040, scale: 1.5 },
  }),
  rl_sparrow: () => forgeRifle({
    id: 'rl_sparrow', decal: D('RL-4 SPARROW', '60MM SEEKER', 'SN 04-0404-S', 'SAFE  LOCK  FIRE', '! BACKBLAST', '  DANGER'), pose: 'heavy', style: 'energy', w: 0.06, Y: 0.105, zR: -0.1, zF: 0.22, action: 'none', display: false, accentHex: '#ff8030',
    guard: { type: 'slab', len: 0.28, mat: 'olive' }, barrel: { len: 0.1, r: 0.032, mat: 'olive' }, muzzle: 'bore', stock: 'heavy', optic: 'holo', reticle: 'g_amber', mag: { type: 'cassette', z: 0.13, mat: 'olive' },
    P: { main: 'olive', upper: 'olive', alt: 'black', glow: 'g_amber', stock: 'polymer' }, extras: ['battery'], glows: ['g_amber'], casing: null,
    recoil: { kick: 0.09, rise: 0.08, roll: 0.03, side: 0.02 }, recoilK: 150, flash: { color: 0xff8030, scale: 2.0, time: 0.09 },
  }),
  // -------------------------------------------------------------- energy / sci-fi
  fl_scorcher: () => forgeRifle({
    id: 'fl_scorcher', decal: D('FL-6 SCORCHER', 'GEL FUEL', 'SN 06-1600-F', 'SAFE  IGNITE', '! FLAMMABLE', '  CONTENTS'), pose: 'heavy', style: 'slab', w: 0.044, Y: 0.09, action: 'none', display: false, accentHex: '#ff8030',
    guard: { type: 'shroud', len: 0.2, mat: 'steel' }, barrel: { len: 0.08, r: 0.012, mat: 'steelLight' }, muzzle: 'nozzle', stock: 'fixed', optic: 'reflex', mag: { type: 'tank', z: 0.13, mat: 'red' },
    P: { main: 'black', upper: 'steel', alt: 'steel', accent: 'red', glow: 'g_amber', stock: 'polymer' }, extras: ['hoses', 'vgrip'], glows: ['g_amber'], casing: null,
    recoil: { kick: 0.006, rise: 0.004, roll: 0.01, side: 0.006, shake: 0.004 }, recoilK: 320, flash: { color: 0xff7020, scale: 1.4, time: 0.1 },
  }),
  cr_rimefang: () => forgeRifle({
    id: 'cr_rimefang', decal: D('CR-1 RIMEFANG', 'LN2 CRYO', 'SN 01-0273-C', 'SAFE  FREEZE', '! CRYOGENIC', '  -196 C'), style: 'energy', w: 0.04, action: 'none', display: false, accentHex: '#9fe8ff',
    guard: { type: 'energy', len: 0.22, mat: 'white' }, barrel: { len: 0.06, r: 0.01 }, muzzle: 'nozzle', stock: 'skeleton', optic: 'holo', mag: { type: 'tank', z: 0.13, mat: 'white' },
    P: { main: 'white', upper: 'navy', alt: 'navy', glow: 'g_cyan', stock: 'polymer' }, extras: ['hoses', 'coils'], glows: ['g_cyan'], casing: null,
    recoil: { kick: 0.004, rise: 0.003, roll: 0.006, side: 0.004, shake: 0.002 }, recoilK: 320, flash: { color: 0x9fe8ff, scale: 0.9, time: 0.08 },
  }),
  las_prism: () => forgeRifle({
    id: 'las_prism', decal: D('LX-4 PRISM', 'COHERENT 1064', 'SN 04-1064-P', 'SAFE  BEAM', '! LASER', '  CLASS 4'), style: 'energy', w: 0.036, action: 'none', display: false, accentHex: '#ff4060',
    guard: { type: 'energy', len: 0.26, mat: 'black' }, barrel: { len: 0.08, r: 0.008 }, muzzle: 'emitter', stock: 'skeleton', optic: 'holo', mag: { type: 'none' },
    P: { main: 'navy', upper: 'black', alt: 'steelLight', glow: 'g_red', stock: 'polymer' }, extras: ['fins', 'battery'], glows: ['g_red', 'g_heat'], casing: null,
    recoil: { kick: 0.003, rise: 0.002, roll: 0.004, side: 0.002 }, recoilK: 320, flash: { color: 0xff3050, scale: 0.7, time: 0.08 },
  }),
  fk_flakburst: () => forgeRifle({
    id: 'fk_flakburst', decal: D('FK-3 FLAKBURST', '30MM PROX', 'SN 03-3030-F', 'SAFE  FIRE'), pose: 'heavy', style: 'boxy', w: 0.05, Y: 0.096,
    guard: { type: 'shroud', len: 0.22, mat: 'olive' }, barrel: { len: 0.1, r: 0.016 }, muzzle: 'brake', stock: 'heavy', optic: 'holo', reticle: 'g_amber', mag: { type: 'box', len: 1.0, mat: 'olive' },
    P: { alt: 'olive', stock: 'polymer' }, extras: ['vgrip'], recoil: { kick: 0.07, rise: 0.07, roll: 0.03, side: 0.02 }, recoilK: 180, flash: { color: 0xffc040, scale: 1.5 },
  }),
  px_nova: () => forgeRifle({
    id: 'px_nova', decal: D('PX-9 NOVA', 'PLASMA CELL', 'SN 09-0009-N', 'SAFE  CHARGE', '! PLASMA', '  VENT AREA'), pose: 'heavy', style: 'energy', w: 0.048, Y: 0.096, action: 'none', display: false, accentHex: '#48e6ff',
    guard: { type: 'energy', len: 0.22, mat: 'steelLight' }, barrel: { len: 0.08, r: 0.014 }, muzzle: 'emitter', stock: 'heavy', optic: 'holo', mag: { type: 'cell', z: 0.12, mat: 'steel' },
    P: { main: 'navy', upper: 'navy', alt: 'steelLight', glow: 'g_cyan', stock: 'polymer' }, extras: ['coils', 'battery'], glows: ['g_cyan'], casing: null,
    recoil: { kick: 0.07, rise: 0.08, roll: 0.03, side: 0.02 }, recoilK: 170, flash: { color: 0x60e0ff, scale: 1.6 },
  }),
  gr_magnetar: () => forgeRifle({
    id: 'gr_magnetar', decal: D('GR-7 MAGNETAR', 'FERRO SLUG', 'SN 07-7700-G', 'SAFE  CHARGE'), style: 'energy', w: 0.04, action: 'none', display: false, accentHex: '#4d8cff',
    guard: { type: 'energy', len: 0.12, mat: 'black' }, barrel: { len: 0.32, r: 0.008 }, muzzle: 'emitter', stock: 'precision', optic: 'prism', reticle: 'g_reticle', mag: { type: 'cell', z: 0.125, mat: 'steelLight' },
    P: { main: 'black', upper: 'steelLight', alt: 'black', glow: 'g_blue', stock: 'black' }, extras: ['rails2', 'coils'], glows: ['g_blue'], casing: null, lhZ: 0.26,
    recoil: { kick: 0.07, rise: 0.08, roll: 0.03, side: 0.015 }, recoilK: 170, flash: { color: 0x7ab8ff, scale: 1.3 },
  }),
  sl_seeker: () => forgeRifle({
    id: 'sl_seeker', decal: D('SL-5 SEEKER', 'SMART BOLT', 'SN 05-5005-S', 'SAFE  LOCK  AUTO'), pose: 'smg', style: 'energy', Y: 0.076, w: 0.036, zR: -0.07, zF: 0.16, action: 'none', display: false, accentHex: '#5dff8a',
    guard: { type: 'energy', len: 0.14, mat: 'white' }, barrel: { len: 0.04, r: 0.008 }, muzzle: 'emitter', stock: 'wire', optic: 'holo', mag: { type: 'cell', z: 0.095, len: 0.9, mat: 'white' },
    P: { main: 'white', upper: 'black', alt: 'white', glow: 'g_green' }, extras: ['vgrip'], glows: ['g_green'], casing: null,
    recoil: { kick: 0.02, rise: 0.02, roll: 0.025, side: 0.014 }, flash: { color: 0x60ff90, scale: 0.8 },
  }),
  // -------------------------------------------------------------- sidearms
  p_mule: () => forgePistol({ id: 'p_mule', decal: ['P-45 MULE', '11.4MM', 'SN 45-1911-M'], Y: 0.064, slideLen: 0.205, slideH: 0.002, frameW: 0.027, grooves: true, P: { frame: 'polySmooth', slide: 'steel', grip: 'tanGrip', accent: 'none' }, recoil: { kick: 0.035, rise: 0.12, roll: 0.025, side: 0.02 }, recoilK: 210, flash: { color: 0xffb050, scale: 0.9 } }),
  mp_gnat: () => forgePistol({ id: 'mp_gnat', decal: ['MP-3 GNAT', '6.2 PDW', 'SN 3-33303', 'SAFE  AUTO'], slideLen: 0.15, lever: true, magExtra: 0.06, magBase: 'red', P: { frame: 'polySmooth', slide: 'black', accent: 'red' }, slideTravel: 0.022, recoil: { kick: 0.018, rise: 0.035, roll: 0.045, side: 0.035 }, recoilK: 270 }),
  p_viper: () => forgePistol({ id: 'p_viper', decal: ['P-17 VIPER', '9X21 BURST', 'SN 17-0317-V', 'SAFE  BURST'], slideLen: 0.19, comp: true, ported: true, light: true, magExtra: 0.02, P: { frame: 'black', slide: 'steelLight', accent: 'navy', grip: 'polymer' }, recoil: { kick: 0.025, rise: 0.06, roll: 0.02, side: 0.015 } }),
  ep_spark: () => forgePistol({ id: 'ep_spark', decal: ['EP-3 SPARK', 'CAPACITOR', 'SN 3-00E3', '', '! HOT', '  EMITTER'], slideLen: 0.19, energy: true, accentHex: '#40e8ff', P: { frame: 'white', slide: 'navy', grip: 'polySmooth', accent: 'white', glow: 'g_cyan' }, recoil: { kick: 0.02, rise: 0.05, roll: 0.015, side: 0.01 }, flash: { color: 0x60e0ff, scale: 0.6 } }),
  rg_needle: () => forgePistol({ id: 'rg_needle', decal: ['RG-0 NEEDLE', 'RAIL 4MM', 'SN 0-00R0'], slideLen: 0.17, rail: true, accentHex: '#4d8cff', P: { frame: 'black', slide: 'steel', glow: 'g_blue', accent: 'none' }, recoil: { kick: 0.04, rise: 0.12, roll: 0.02, side: 0.02 }, recoilK: 190, flash: { color: 0x7ab8ff, scale: 0.9 } }),
  rv_marshal: () => forgeRevolver({ id: 'rv_marshal', decal: ['R-38 MARSHAL', '.38 HV', 'SN 38-01873'], barrelLen: 0.11, P: { frame: 'steel', grip: 'wood', rib: 'steel' }, cylTime: 0.07, hammerTime: 0.16, recoil: { kick: 0.04, rise: 0.12, roll: 0.025, side: 0.02 }, recoilK: 200 }),
  rv_longhorn: () => forgeRevolver({ id: 'rv_longhorn', decal: ['R-500 LONGHORN', '.50 MAGNUM', 'SN 500-0005'], barrelLen: 0.2, chambers: 5, scale: 1.12, ports: true, underlug: true, P: { frame: 'chrome', grip: 'rubber', rib: 'steelLight' }, recoil: { kick: 0.07, rise: 0.24, roll: 0.04, side: 0.03 }, recoilK: 140, flash: { color: 0xffb050, scale: 1.5 } }),
  gl_pelican: () => forgeBreak({ id: 'gl_pelican', decal: D('GL-1 PELICAN', '40MM HE', 'SN 01-4001-P', 'SAFE  FIRE', '! EXPLOSIVE', ''), barrels: 1, bore: 0.022, len: 0.2, launcher: true, rake: 16, P: { main: 'olive', furn: 'polymer', grip: 'polymer', barrel: 'steel' }, recoil: { kick: 0.07, rise: 0.22, roll: 0.04, side: 0.03 }, recoilK: 150, flash: { color: 0xffa040, scale: 1.3 } }),
};

export const CATALOG = CFG;
