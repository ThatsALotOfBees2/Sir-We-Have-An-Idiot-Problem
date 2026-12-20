// Call-in items ("stratagems"). Called in-game by holding the call-in key and
// entering the arrow code, then throwing the beacon. Cost is paid in Credits
// when the beacon is thrown. No code may be a prefix of another (checked below).
//
// kind decides which handler in game/Stratagems.js runs:
//   'turret'      upgradable tower (Mk I..V) simulated by game/towers/ (tuning: data/towers.js);
//                 the original three keep turret: 'mg' | 'mortar' | 'tesla', the rest are generated below
//   'orbital'     single big strike
//   'airstrike'   line of bombs along the throw direction
//   'supply'      drop pod with ammo/health/grenades
//   'mines'       scatter a minefield
//   'barricade'   wall robots must break through
//   'repair'      repair drone for nearest gate
//   'ems'         stun field
//   'shield'      projectile-blocking dome
//   'weapon'      drops a support weapon pickup
//   'napalm'      burning area-denial strike
//   'railcannon'  locks onto the toughest robot nearby and deletes it
//   ...           expansion kinds (walking, scatter, gas, nuke, crate, medstation, ...): data/callins.js

import { TOWERS, TOWER_IDS, towerParams } from './towers.js';
import { EXPANSION_CALLINS } from './callins.js';

export const STRATAGEMS = {
  sentry_mg: {
    id: 'sentry_mg', name: 'MG Sentry', category: 'defense', kind: 'turret', turret: 'mg',
    code: ['D', 'U', 'R', 'R', 'U'], creditCost: 150, cooldown: 18, callInDelay: 3,
    silverCost: 0, unlockedByDefault: true, color: 0x4dd17a,
    desc: 'Autonomous machine-gun turret. 600 HP. Stays until destroyed.',
    params: { hp: 600, lifetime: Infinity, damage: 18, fireRate: 9, range: 45, damageType: 'ballistic' },
  },
  resupply: {
    id: 'resupply', name: 'Resupply Pod', category: 'supply', kind: 'supply',
    code: ['D', 'D', 'U', 'R'], creditCost: 60, cooldown: 15, callInDelay: 4,
    silverCost: 0, unlockedByDefault: true, color: 0x4da3ff,
    desc: 'Pod with full ammo, 2 grenades and a 60 HP repair kit.',
    params: { ammoFraction: 1.0, grenades: 2, heal: 60 },
  },
  orbital_lance: {
    id: 'orbital_lance', name: 'Orbital Lance', category: 'offense', kind: 'orbital',
    code: ['R', 'R', 'U'], creditCost: 220, cooldown: 24, callInDelay: 2.5,
    silverCost: 0, unlockedByDefault: true, color: 0xff5a3c,
    desc: 'A precision orbital shell. Huge damage in a tight radius.',
    params: { damage: 1600, radius: 9, damageType: 'explosive' },
  },
  repair_drone: {
    id: 'repair_drone', name: 'Gate Repair Drone', category: 'supply', kind: 'repair',
    code: ['U', 'D', 'U', 'D'], creditCost: 120, cooldown: 14, callInDelay: 1.5,
    silverCost: 400, unlockedByDefault: false, color: 0x4da3ff,
    desc: 'A drone welds the nearest standing gate back by 35% over 8s.',
    params: { amount: 0.35, duration: 8 },
  },
  mine_field: {
    id: 'mine_field', name: 'Mine Field', category: 'defense', kind: 'mines',
    code: ['D', 'L', 'U', 'R'], creditCost: 130, cooldown: 18, callInDelay: 2.5,
    silverCost: 600, unlockedByDefault: false, color: 0x4dd17a,
    desc: 'Scatters 14 proximity mines in a 9m radius.',
    params: { count: 14, radius: 9, damage: 260, splashRadius: 3.5, damageType: 'explosive' },
  },
  hardwall: {
    id: 'hardwall', name: 'Hardwall Barricade', category: 'defense', kind: 'barricade',
    code: ['D', 'D', 'L', 'R'], creditCost: 90, cooldown: 10, callInDelay: 2,
    silverCost: 500, unlockedByDefault: false, color: 0x4dd17a,
    desc: 'Slams a 1500 HP wall across the lane. Robots must chew through it.',
    params: { hp: 1500, width: 9, lifetime: 120 },
  },
  ems_pulse: {
    id: 'ems_pulse', name: 'EMS Pulse', category: 'offense', kind: 'ems',
    code: ['R', 'R', 'L', 'D'], creditCost: 150, cooldown: 21, callInDelay: 2,
    silverCost: 800, unlockedByDefault: false, color: 0x9a7bff,
    desc: 'Electromagnetic burst. Stuns every robot within 12m for 7s.',
    params: { radius: 12, duration: 7, damage: 60, damageType: 'energy' },
  },
  eagle_carpet: {
    id: 'eagle_carpet', name: 'Carpet Bomber', category: 'offense', kind: 'airstrike',
    code: ['U', 'R', 'D', 'R'], creditCost: 300, cooldown: 33, callInDelay: 2.5,
    silverCost: 1200, unlockedByDefault: false, color: 0xff5a3c,
    desc: 'A gunship lays 8 bombs in a line along your throw direction.',
    params: { bombs: 8, spacing: 4.5, damage: 420, radius: 5.5, damageType: 'explosive' },
  },
  sentry_mortar: {
    id: 'sentry_mortar', name: 'Mortar Sentry', category: 'defense', kind: 'turret', turret: 'mortar',
    code: ['D', 'U', 'R', 'R', 'D'], creditCost: 260, cooldown: 33, callInDelay: 3,
    silverCost: 1500, unlockedByDefault: false, color: 0x4dd17a,
    desc: 'Shells the thickest crowds of robots. Shreds swarms; armour shrugs it off. 500 HP. Stays until destroyed.',
    // armorScale: blast damage x max(0.15, 1 - armor*1.2) -> tank 15%, titan 34%, crusher 46%, gunner 58%, scrapper 100%
    params: { hp: 500, lifetime: Infinity, damage: 110, splashRadius: 6.5, fireRate: 0.55, range: 90, minRange: 12, armorScale: 1.2, damageType: 'explosive' },
  },
  tesla_tower: {
    id: 'tesla_tower', name: 'Tesla Tower', category: 'defense', kind: 'turret', turret: 'tesla',
    code: ['D', 'U', 'R', 'U', 'L', 'R'], creditCost: 230, cooldown: 27, callInDelay: 3,
    silverCost: 1800, unlockedByDefault: false, color: 0x4dd17a,
    desc: 'Arcs lightning to 5 robots at once. 700 HP. Stays until destroyed.',
    params: { hp: 700, lifetime: Infinity, damage: 55, fireRate: 1.6, range: 16, chains: 5, damageType: 'energy' },
  },
  shield_dome: {
    id: 'shield_dome', name: 'Bulwark Dome', category: 'defense', kind: 'shield',
    code: ['D', 'D', 'L', 'L', 'R'], creditCost: 180, cooldown: 27, callInDelay: 1.5,
    silverCost: 1400, unlockedByDefault: false, color: 0x4da3ff,
    desc: 'A dome that stops enemy projectiles for 30s. Robots can walk in.',
    params: { radius: 7, duration: 30, hp: 2500 },
  },
  heavy_launcher: {
    id: 'heavy_launcher', name: 'Heavy Launcher', category: 'supply', kind: 'weapon', weapon: 'rl_hammer',
    code: ['D', 'L', 'R', 'U', 'L'], creditCost: 200, cooldown: 36, callInDelay: 3,
    silverCost: 2000, unlockedByDefault: false, color: 0x4da3ff,
    desc: 'Drops an RL-8 Hammer rocket launcher with 8 rockets. Press 3 to equip.',
    params: {},
  },
  napalm_strike: {
    id: 'napalm_strike', name: 'Napalm Strike', category: 'offense', kind: 'napalm',
    code: ['R', 'R', 'D', 'L', 'R'], creditCost: 240, cooldown: 27, callInDelay: 2.5,
    silverCost: 2200, unlockedByDefault: false, color: 0xff5a3c,
    desc: 'Coats a 10m area in fire for 12s. Robots melt, slowly.',
    params: { radius: 10, duration: 12, dps: 70, impactDamage: 150, damageType: 'fire' },
  },
  railcannon: {
    id: 'railcannon', name: 'Railcannon Strike', category: 'offense', kind: 'railcannon',
    code: ['R', 'U', 'L', 'D', 'R'], creditCost: 350, cooldown: 42, callInDelay: 2.5,
    silverCost: 3000, unlockedByDefault: false, color: 0xff5a3c,
    desc: 'Locks onto the toughest robot within 30m and hits it for 5000.',
    params: { damage: 5000, searchRadius: 30, damageType: 'energy' },
  },
};

// ---- expansion offense + supply call-ins (data/callins.js, handlers in game/callins/)
Object.assign(STRATAGEMS, EXPANSION_CALLINS);

// ---- towers: every tower in data/towers.js is a 'turret' call-in (Mk I stats; upgrades in the field)
for (const id of TOWER_IDS) {
  const t = TOWERS[id], p1 = towerParams(t, 1);
  const tail = ` ${p1.hp} HP. Upgrade in the field Mk I–V: look at it and press E.`;
  if (STRATAGEMS[id]) {
    Object.assign(STRATAGEMS[id], { tower: id, role: t.role, desc: `[${t.role}] ${t.blurb}${tail}` });
    continue;
  }
  STRATAGEMS[id] = {
    id, name: t.name, category: 'tower', kind: 'turret', turret: id, tower: id, role: t.role,
    code: t.code, creditCost: t.creditCost, cooldown: t.cooldown, callInDelay: t.callInDelay ?? 3,
    silverCost: t.silverCost, unlockedByDefault: false, color: 0x4dd17a,
    desc: `[${t.role}] ${t.blurb}${tail}`,
    params: { ...p1, lifetime: Infinity },
  };
}

export const STRATAGEM_IDS = Object.keys(STRATAGEMS);
export const LOADOUT_SLOTS = 8;
export const ARROW_GLYPH = { U: '▲', D: '▼', L: '◀', R: '▶' };

// Sanity: no code may be a prefix of another.
(() => {
  const codes = STRATAGEM_IDS.map((id) => [id, STRATAGEMS[id].code.join('')]);
  for (const [a, ca] of codes) for (const [b, cb] of codes) {
    if (a !== b && cb.startsWith(ca)) console.warn(`[stratagems] code of ${a} is a prefix of ${b}`);
  }
})();
