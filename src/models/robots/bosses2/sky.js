// Flying bosses (data/bosses.js): stormcrow (tilt-rotor gunship), leviathan (flying carrier), override (hacking monolith).
// All three are built around local y = 0 (EnemyManager lifts the root to def.hoverHeight); deaths fall to the real
// ground (this.groundY). Shared plumbing: sky_common.js.
import { StormcrowRig } from './sky_stormcrow.js';
import { LeviathanRig } from './sky_leviathan.js';
import { OverrideRig } from './sky_override.js';

export const BUILDERS = {
  stormcrow: () => new StormcrowRig(),
  leviathan: () => new LeviathanRig(),
  override: () => new OverrideRig(),
};
