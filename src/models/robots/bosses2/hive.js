// Hive bosses (data/bosses.js): broodmother (Brood Matriarch) + its brood_pod eggs, earthshaker (drill worm).
// Implementations live in hive_brood.js / hive_pod.js / hive_worm.js (shared helpers in hive_kit.js).
import { BroodmotherRig } from './hive_brood.js';
import { BroodPodRig } from './hive_pod.js';
import { EarthshakerRig } from './hive_worm.js';

export const BUILDERS = {
  broodmother: () => new BroodmotherRig(),
  brood_pod: () => new BroodPodRig(),
  earthshaker: () => new EarthshakerRig(),
};
