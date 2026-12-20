// Mini-bosses (data/bosses.js): ripper (raptor blade mech), siren (hovering sonic jammer), crucible (walking smelter).
// Implementations live in minis_ripper.js / minis_siren.js / minis_crucible.js (shared helpers: minis_kit.js).
import { RipperRig } from './minis_ripper.js';
import { SirenRig } from './minis_siren.js';
import { CrucibleRig } from './minis_crucible.js';

export const BUILDERS = {
  ripper: () => new RipperRig(),
  siren: () => new SirenRig(),
  crucible: () => new CrucibleRig(),
};
