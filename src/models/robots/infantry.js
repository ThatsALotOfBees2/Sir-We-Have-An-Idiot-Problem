// Infantry robots: scrapper, skitter, ranger, bomber, shieldbearer, gunner, sniper, stalker.
// Each builder returns a RobotRig (contract: ARCHITECTURE.md "models/robots.js").
// Toolkit (materials, part baking, IK, death physics) lives in ./infantryKit.js; the bipeds share
// InfantryBiped (./infantryBiped.js); the rest of the roster is split across ./infantryTypes*.js.
import { buildScrapper, buildRanger, buildSniper, buildStalker } from './infantryTypesA.js';
import { buildShieldbearer, buildGunner } from './infantryTypesB.js';
import { buildSkitter, buildBomber } from './infantryTypesC.js';

export const BUILDERS = {
  scrapper: buildScrapper,
  skitter: buildSkitter,
  ranger: buildRanger,
  bomber: buildBomber,
  shieldbearer: buildShieldbearer,
  gunner: buildGunner,
  sniper: buildSniper,
  stalker: buildStalker,
};
