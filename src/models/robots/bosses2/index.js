// Boss expansion models (data/bosses.js): set-piece bosses, mini-bosses and their summoned parts.
// RobotRig contract (ARCHITECTURE.md "models/robots.js") + the boss additions documented in data/bosses.js /
// ARCHITECTURE.md "Boss expansion": setPhase(i), anim.{phase, move, moveStage, moveT, weakOpen, shielded}.
//   fortress.js  citadel, citadel_pylon, gatecrusher
//   hive.js      broodmother, brood_pod, earthshaker
//   sky.js       stormcrow, leviathan, override
//   colossi.js   heliostat, voltarch
//   minis.js     ripper, siren, crucible
import { BUILDERS as FORTRESS } from './fortress.js';
import { BUILDERS as HIVE } from './hive.js';
import { BUILDERS as SKY } from './sky.js';
import { BUILDERS as COLOSSI } from './colossi.js';
import { BUILDERS as MINIS } from './minis.js';

export const BUILDERS = { ...FORTRESS, ...HIVE, ...SKY, ...COLOSSI, ...MINIS };
