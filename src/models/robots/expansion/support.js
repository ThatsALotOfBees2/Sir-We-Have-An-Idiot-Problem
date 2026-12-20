// Expansion robot models: support family. Each builder returns a RobotRig (ARCHITECTURE.md "models/robots.js").
// Shared plumbing in support_kit.js; types in support_fog.js (smoker), support_volt.js (overclock, emp),
// support_mast.js (jammer, projector, aegis), support_rig.js (foreman).
import { SmokerRig } from './support_fog.js';
import { OverclockRig, EmpRig } from './support_volt.js';
import { JammerRig, ProjectorRig, AegisRig } from './support_mast.js';
import { ForemanRig } from './support_rig.js';

export const BUILDERS = {
  smoker: () => new SmokerRig(),
  overclock: () => new OverclockRig(),
  emp: () => new EmpRig(),
  jammer: () => new JammerRig(),
  projector: () => new ProjectorRig(),
  aegis: () => new AegisRig(),
  foreman: () => new ForemanRig(),
};
