// Expansion robot models: heavies family. Each builder returns a RobotRig (ARCHITECTURE.md "models/robots.js").
// One helper file per type (heavies_<type>.js) + shared helpers in heavies_util.js.
import { RamRig } from './heavies_ram.js';
import { PhalanxRig } from './heavies_phalanx.js';
import { KilnRig } from './heavies_kiln.js';
import { GoliathRig } from './heavies_goliath.js';
import { BreacherRig } from './heavies_breacher.js';
import { IroncladRig } from './heavies_ironclad.js';

export const BUILDERS = {
  ram: () => new RamRig(),
  phalanx: () => new PhalanxRig(),
  kiln: () => new KilnRig(),
  goliath: () => new GoliathRig(),
  breacher: () => new BreacherRig(),
  ironclad: () => new IroncladRig(),
};
