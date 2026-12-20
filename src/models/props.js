// Props & structures. Contract: ARCHITECTURE.md "models/props.js".
// Implementation lives in src/models/props/ (kit, gate, turrets, deployables, structures, soldier).
//   gate({width, height, isCore})  terminal()  turret_mg/mortar/tesla()  beacon({color})  drop_pod()
//   supply_crate()  mine()  barricade({width})  shield_dome({radius})  repair_drone()  gunship()
//   spawn_gate()  soldier()  — every rig has { root, update?(dt, state) } plus the extras listed in ARCHITECTURE.md.
// Every rig also has dispose() for its per-instance GPU resources (geometry/materials it created itself).
import { gate } from './props/gate.js';
import { turret_mg, turret_mortar, turret_tesla } from './props/turrets.js';
import { beacon, drop_pod, supply_crate, mine, barricade, shield_dome, repair_drone } from './props/deployables.js';
import { terminal, gunship, spawn_gate } from './props/structures.js';
import { soldier } from './props/soldier.js';
import { TOWER_PROPS } from './props/towers/index.js';

export const PROP_FACTORIES = {
  gate, terminal,
  turret_mg, turret_mortar, turret_tesla,
  beacon, drop_pod, supply_crate, mine, barricade, shield_dome, repair_drone, gunship, spawn_gate,
  soldier,
  ...TOWER_PROPS, // placeable towers: tower_<model> (src/models/props/towers/)
};
