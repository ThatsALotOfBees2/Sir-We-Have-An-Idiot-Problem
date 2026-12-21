// Model configs for the armory expansion (data/armory.js). Each entry builds on a forge archetype.
import { forgeRifle, forgeBreak, forgePistol, forgeRevolver } from './forge.js';
import { buildScorcher, buildRimefang, buildMagnetar, buildHailstorm } from './exotics.js';
import { buildLeech, buildSparrow, buildPrism, buildFlakburst, buildNova, buildSeeker, buildReaper, buildLeviathan } from './specials.js';
import { buildScout, buildKestrel, buildSentinel, buildJackal, buildMantis, buildVanguard, buildRebound, buildTempest, buildHeron, buildWidow, buildWraith } from './longguns.js';
import { buildWasp, buildLocust, buildBuzzsaw, buildWarthog, buildMauler, buildDragon, buildHydra, buildRampart, buildCoachman } from './closeguns.js';

const D = (name, cal, sn, sel = 'SAFE  SEMI  AUTO', w1, w2) => [name, cal, sn, sel, w1, w2];
const HEAVY_RECOIL = { kick: 0.05, rise: 0.05, roll: 0.03, side: 0.018 };

const CFG = {
  // -------------------------------------------------------------- carbines / rifles
  cb_scout: buildScout,
  ar_kestrel: buildKestrel,
  br_sentinel: buildSentinel,
  cb_jackal: buildJackal,
  ar_mantis: buildMantis,
  ar_vanguard: buildVanguard,
  ar_rebound: buildRebound,
  br_tempest: buildTempest,
  // -------------------------------------------------------------- SMGs
  smg_wasp: buildWasp,
  pdw_locust: buildLocust,
  smg_buzzsaw: buildBuzzsaw,
  // -------------------------------------------------------------- shotguns
  sg_coachman: buildCoachman,
  sg_warthog: buildWarthog,
  sg_mauler: buildMauler,
  sg_dragon: buildDragon,
  sg_hydra: buildHydra,
  // -------------------------------------------------------------- marksman / snipers
  dmr_heron: buildHeron,
  sr_widow: buildWidow,
  sr_wraith: buildWraith,
  sr_leviathan: buildLeviathan,
  // -------------------------------------------------------------- machine guns
  lmg_rampart: buildRampart,
  mg_reaper: buildReaper,
  // -------------------------------------------------------------- launchers
  gl_leech: buildLeech,
  gl_hailstorm: buildHailstorm,
  rl_sparrow: buildSparrow,
  // -------------------------------------------------------------- energy / sci-fi
  fl_scorcher: buildScorcher,
  cr_rimefang: buildRimefang,
  las_prism: buildPrism,
  fk_flakburst: buildFlakburst,
  px_nova: buildNova,
  gr_magnetar: buildMagnetar,
  sl_seeker: buildSeeker,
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
