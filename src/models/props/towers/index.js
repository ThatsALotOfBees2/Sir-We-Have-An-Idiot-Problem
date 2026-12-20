// Placeable tower models (PROP_FACTORIES 'tower_<model>'). See towerKit.js for the rig contract.
import * as guns from './guns.js';
import * as weapons from './weapons.js';
import * as support from './support.js';
import * as spawners from './spawners.js';

export const TOWER_PROPS = {};
for (const mod of [guns, weapons, support, spawners]) for (const [k, f] of Object.entries(mod)) if (k.startsWith('tower_') && typeof f === 'function') TOWER_PROPS[k] = f;
