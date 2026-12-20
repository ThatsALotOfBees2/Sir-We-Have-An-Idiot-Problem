// Expansion robot models (54 types, data in data/enemiesExpansion.js), one file per family.
import { BUILDERS as SWARM } from './swarm.js';
import { BUILDERS as INFANTRY } from './infantry.js';
import { BUILDERS as SUPPORT } from './support.js';
import { BUILDERS as MOVERS } from './movers.js';
import { BUILDERS as HEAVIES } from './heavies.js';
import { BUILDERS as ARTILLERY } from './artillery.js';
import { BUILDERS as CARRIERS } from './carriers.js';
import { BUILDERS as BOSSES } from './bosses.js';

export const BUILDERS = { ...SWARM, ...INFANTRY, ...SUPPORT, ...MOVERS, ...HEAVIES, ...ARTILLERY, ...CARRIERS, ...BOSSES };
