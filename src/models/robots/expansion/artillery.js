// Expansion robot models: artillery family (long-range and beam robots). Each builder returns a RobotRig
// (ARCHITECTURE.md "models/robots.js"). Rigs live in artillery_bipeds.js (sweeper, salvo, lancer, tempest) and
// artillery_heavy.js (corroder, inferno, bombard); shared locomotion/death plumbing in artillery_base.js.
import { BIPEDS } from './artillery_bipeds.js';
import { HEAVY } from './artillery_heavy.js';
import { IDLE_ANIM } from './artillery_base.js';

const make = (Rig) => () => {
  const r = new Rig();
  r.update(1 / 60, IDLE_ANIM); // settle into the rest pose before hitbox fitting
  return r;
};

export const BUILDERS = Object.fromEntries(Object.entries({ ...BIPEDS, ...HEAVY }).map(([id, Rig]) => [id, make(Rig)]));
