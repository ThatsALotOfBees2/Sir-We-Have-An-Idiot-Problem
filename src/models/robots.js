// Robot model registry. Real models live in ./robots/infantry.js and
// ./robots/heavy.js, each exporting BUILDERS = { typeId: () => RobotRig }.
// Any type without a builder falls back to the placeholder.
// Contract for RobotRig: ARCHITECTURE.md "models/robots.js".
import { ENEMY_IDS } from '../data/enemies.js';
import { createPlaceholderRobot } from './robots/placeholder.js';
import { BUILDERS as INFANTRY } from './robots/infantry.js';
import { BUILDERS as HEAVY } from './robots/heavy.js';
import { BUILDERS as EXPANSION } from './robots/expansion/index.js';
import { BUILDERS as BOSSES2 } from './robots/bosses2/index.js';
import { fitLimbHitboxes } from './robots/hitboxFit.js';

export const ROBOT_IDS = ENEMY_IDS;
const BUILDERS = { ...INFANTRY, ...HEAVY, ...EXPANSION, ...BOSSES2 };

export function createRobot(typeId) {
  const b = BUILDERS[typeId];
  if (b) {
    try { return fitLimbHitboxes(typeId, b()); } catch (e) { console.error(`[robots] builder for ${typeId} failed, using placeholder`, e); }
  }
  return createPlaceholderRobot(typeId);
}
