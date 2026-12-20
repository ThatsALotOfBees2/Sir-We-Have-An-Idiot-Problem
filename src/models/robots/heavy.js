// Heavy + flying robots: brute, howler, tank, titan, mender, drone, overseer.
// Each builder returns a RobotRig (contract: ARCHITECTURE.md "models/robots.js").
// Toolkit: ./heavyKit.js (materials, textures, part baking, IK, gait, pistons, debris, particles),
// base class ./heavyRig.js; one file per model family.
import { BruteRig } from './heavyBrute.js';
import { HowlerRig } from './heavyHowler.js';
import { TitanRig } from './heavyTitan.js';
import { TankRig } from './heavyTank.js';
import { MenderRig, DroneRig, OverseerRig } from './heavyFlyers.js';

export const BUILDERS = {
  brute: () => new BruteRig(),
  howler: () => new HowlerRig(),
  titan: () => new TitanRig(),
  tank: () => new TankRig(),
  mender: () => new MenderRig(),
  drone: () => new DroneRig(),
  overseer: () => new OverseerRig(),
};
