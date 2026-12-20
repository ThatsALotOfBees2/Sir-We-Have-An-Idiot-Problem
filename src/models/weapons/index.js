// Registry: weapon id -> builder() returning { template: THREE.Group, spec }.
import { buildWarden, buildHornet, buildLongbow, buildBulwark } from './rifles.js';
import { buildEmber, buildStormcaller, buildLance } from './energy.js';
import { buildThumper, buildHammer } from './heavy.js';
import { CATALOG } from './catalog.js';
import { buildSidekick, buildStinger, buildVerdict, buildHacksaw, buildBreaker } from './sidearms.js';

export const BUILDERS = {
  ar_warden: buildWarden,
  smg_hornet: buildHornet,
  sg_breaker: buildBreaker,
  dmr_longbow: buildLongbow,
  lmg_bulwark: buildBulwark,
  plasma_ember: buildEmber,
  arc_tesla: buildStormcaller,
  gl_thumper: buildThumper,
  rail_lance: buildLance,
  p_sidekick: buildSidekick,
  rv_magnum: buildVerdict,
  mp_stinger: buildStinger,
  sg_sawedoff: buildHacksaw,
  rl_hammer: buildHammer,
  ...CATALOG,
};
