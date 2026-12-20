// Expansion robot models: bosses family. Each builder returns a RobotRig (ARCHITECTURE.md "models/robots.js").
//   warden      — riot mech with tower shield + scatter cannon (bosses_warden.js)
//   harvester   — four-legged scrap reclaimer with saw arms (bosses_harvester.js)
//   dreadnought — hover-tank flagship with sweeping laser turret (bosses_dreadnought.js)
//   bastion     — walking shield-generator fortress (bosses_bastion.js)
import { WardenRig } from './bosses_warden.js';
import { HarvesterRig } from './bosses_harvester.js';
import { DreadnoughtRig } from './bosses_dreadnought.js';
import { BastionRig } from './bosses_bastion.js';

export const BUILDERS = {
  warden: () => new WardenRig(),
  harvester: () => new HarvesterRig(),
  dreadnought: () => new DreadnoughtRig(),
  bastion: () => new BastionRig(),
};
