// Weapon models: first-person viewmodel rigs (gloved hands, sleeves, full
// animation set) and world models (same gun without hands, grip at origin,
// barrel along +Z). Contract: ARCHITECTURE.md "models/weapons.js".
// Implementation lives in src/models/weapons/ (kit, parts, hands, rig, builders).
import { WEAPONS } from '../data/weapons.js';
import { createRig } from './weapons/rig.js';
import { BUILDERS } from './weapons/index.js';

const CACHE = new Map();
function get(id) {
  if (!BUILDERS[id]) id = 'ar_warden';
  if (!CACHE.has(id)) {
    const built = BUILDERS[id]();
    built.template.userData.length = built.spec.length || 0.9;
    CACHE.set(id, built);
  }
  return CACHE.get(id);
}

/** World/menu/pickup model: grip at origin, barrel along +Z, no hands. Geometry/materials are shared. */
export function createWorldWeaponModel(weaponId) {
  const { template } = get(weaponId);
  const g = template.clone(true);
  g.traverse((o) => { if (o.name.startsWith('vm_')) o.visible = false; });
  g.userData.weaponId = weaponId;
  return g;
}

/** First-person rig (see ARCHITECTURE.md for the ViewmodelRig contract). */
export function createViewmodel(weaponId) {
  const def = WEAPONS[weaponId] || WEAPONS.ar_warden;
  const { template, spec } = get(def.id);
  return createRig(def, template.clone(true), spec);
}
