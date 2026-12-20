// Expansion robot models: movers family. Each builder returns a RobotRig (ARCHITECTURE.md "models/robots.js").
// Crawlers (gecko, mole, tunneler) live in movers_crawlers.js, bipeds (vaulter, magnet, voltaic, insulator) in
// movers_walkers.js; shared helpers (instanced IK legs, BipedRig) in movers_kit.js.
import { GeckoRig, MoleRig, TunnelerRig } from './movers_crawlers.js';
import { VaulterRig, MagnetRig, VoltaicRig, InsulatorRig } from './movers_walkers.js';

export const BUILDERS = {
  gecko: () => new GeckoRig(),
  mole: () => new MoleRig(),
  tunneler: () => new TunnelerRig(),
  vaulter: () => new VaulterRig(),
  magnet: () => new MagnetRig(),
  voltaic: () => new VoltaicRig(),
  insulator: () => new InsulatorRig(),
};
