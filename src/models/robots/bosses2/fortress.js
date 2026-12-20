// Fortress bosses: citadel (walking castle), citadel_pylon (its shield generator), gatecrusher (tracked siege ram).
import { CitadelRig } from './fortress_citadel.js';
import { PylonRig } from './fortress_pylon.js';
import { GatecrusherRig } from './fortress_gatecrusher.js';

export const BUILDERS = {
  citadel: () => new CitadelRig(),
  citadel_pylon: () => new PylonRig(),
  gatecrusher: () => new GatecrusherRig(),
};
