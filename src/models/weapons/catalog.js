// Model configs for the armory expansion (data/armory.js). Every gun has its own builder.
import { buildScorcher, buildRimefang, buildMagnetar, buildHailstorm } from './exotics.js';
import { buildLeech, buildSparrow, buildPrism, buildFlakburst, buildNova, buildSeeker, buildReaper, buildLeviathan } from './specials.js';
import { buildScout, buildKestrel, buildSentinel, buildJackal, buildMantis, buildVanguard, buildRebound, buildTempest, buildHeron, buildWidow, buildWraith } from './longguns.js';
import { buildWasp, buildLocust, buildBuzzsaw, buildWarthog, buildMauler, buildDragon, buildHydra, buildRampart, buildCoachman } from './closeguns.js';
import { buildMule, buildGnat, buildViper, buildSpark, buildNeedle, buildMarshal, buildLonghorn, buildPelican } from './pocketguns.js';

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
  p_mule: buildMule,
  mp_gnat: buildGnat,
  p_viper: buildViper,
  ep_spark: buildSpark,
  rg_needle: buildNeedle,
  rv_marshal: buildMarshal,
  rv_longhorn: buildLonghorn,
  gl_pelican: buildPelican,
};

export const CATALOG = CFG;
