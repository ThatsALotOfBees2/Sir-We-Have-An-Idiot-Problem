// Run modifiers, bought with XP at the shop terminals (behind chokepoints 3
// and 5). They last for the current run only. Each purchase adds `stats` to
// the live stat block; *Mult keys are additive percentages on top of 1.0
// (two +0.10 damage mods => damageMult 1.20). Flags are booleans / counts.
//
// rarity weights the shop roll: common 60, rare 30, epic 10.
// xpCost is the base price; the shop raises prices by +12% per mod owned.

export const BASE_STATS = {
  // weapons
  damageMult: 1, fireRateMult: 1, reloadSpeedMult: 1, magSizeMult: 1, ammoReserveMult: 1,
  spreadMult: 1, headshotBonus: 0, critChance: 0, critMult: 2, armorPierce: 0,
  explosiveRoundsChance: 0, chainLightningChance: 0, explosiveDamageMult: 1, energyDamageMult: 1,
  // player
  maxHealth: 100, healthRegen: 0, regenDelay: 5, moveSpeedMult: 1, sprintMult: 1, jumpCount: 1,
  damageTakenMult: 1, healOnKill: 0, grenadeCapacity: 0, grenadeDamageMult: 1, extraLives: 0,
  // economy
  creditGainMult: 1, xpGainMult: 1, stratagemCostMult: 1, stratagemCooldownMult: 1,
  // defenses
  gateArmor: 0, gateRegen: 0, gateMaxHpMult: 1, turretDamageMult: 1, turretLifetimeMult: 1,
  // on-kill
  deathBlastChance: 0, // killed robots explode for 60 dmg in 3m
};

export const MODIFIERS = {
  // ------------------------------------------------------------------ common
  hollow_points:   { id: 'hollow_points', name: 'Hollow Points', rarity: 'common', xpCost: 60, maxStacks: 5, icon: 'bullet', desc: '+12% weapon damage.', stats: { damageMult: 0.12 } },
  oiled_actions:   { id: 'oiled_actions', name: 'Oiled Actions', rarity: 'common', xpCost: 60, maxStacks: 5, icon: 'gear', desc: '+10% fire rate.', stats: { fireRateMult: 0.10 } },
  speed_loader:    { id: 'speed_loader', name: 'Speed Loader', rarity: 'common', xpCost: 50, maxStacks: 4, icon: 'mag', desc: '+20% reload speed.', stats: { reloadSpeedMult: 0.20 } },
  extended_mags:   { id: 'extended_mags', name: 'Extended Mags', rarity: 'common', xpCost: 55, maxStacks: 3, icon: 'mag', desc: '+25% magazine size.', stats: { magSizeMult: 0.25 } },
  bandolier:       { id: 'bandolier', name: 'Bandolier', rarity: 'common', xpCost: 40, maxStacks: 3, icon: 'ammo', desc: '+40% reserve ammo and +1 grenade capacity.', stats: { ammoReserveMult: 0.40, grenadeCapacity: 1 } },
  plated_vest:     { id: 'plated_vest', name: 'Plated Vest', rarity: 'common', xpCost: 55, maxStacks: 5, icon: 'heart', desc: '+25 max health.', stats: { maxHealth: 25 } },
  servo_boots:     { id: 'servo_boots', name: 'Servo Boots', rarity: 'common', xpCost: 45, maxStacks: 3, icon: 'boot', desc: '+8% move speed, +10% sprint speed.', stats: { moveSpeedMult: 0.08, sprintMult: 0.10 } },
  steady_hands:    { id: 'steady_hands', name: 'Steady Hands', rarity: 'common', xpCost: 45, maxStacks: 3, icon: 'cross', desc: '-20% weapon spread.', stats: { spreadMult: -0.20 } },
  salvager:        { id: 'salvager', name: 'Salvager', rarity: 'common', xpCost: 50, maxStacks: 4, icon: 'credit', desc: '+15% Credits from kills.', stats: { creditGainMult: 0.15 } },
  reinforced_gates:{ id: 'reinforced_gates', name: 'Reinforced Gates', rarity: 'common', xpCost: 60, maxStacks: 4, icon: 'gate', desc: 'Gates take 10% less damage.', stats: { gateArmor: 0.10 } },
  quick_call:      { id: 'quick_call', name: 'Quick Call', rarity: 'common', xpCost: 55, maxStacks: 4, icon: 'beacon', desc: '-10% stratagem cooldowns.', stats: { stratagemCooldownMult: -0.10 } },
  // -------------------------------------------------------------------- rare
  headhunter:      { id: 'headhunter', name: 'Headhunter', rarity: 'rare', xpCost: 110, maxStacks: 3, icon: 'skull', desc: '+50% headshot damage.', stats: { headshotBonus: 0.5 } },
  ap_rounds:       { id: 'ap_rounds', name: 'AP Rounds', rarity: 'rare', xpCost: 120, maxStacks: 3, icon: 'bullet', desc: 'Ignore 25% of robot armor.', stats: { armorPierce: 0.25 } },
  lucky_shot:      { id: 'lucky_shot', name: 'Lucky Shot', rarity: 'rare', xpCost: 100, maxStacks: 4, icon: 'star', desc: '+8% chance to crit for double damage.', stats: { critChance: 0.08 } },
  nanite_weave:    { id: 'nanite_weave', name: 'Nanite Weave', rarity: 'rare', xpCost: 110, maxStacks: 3, icon: 'heart', desc: 'Regenerate 3 HP/s after 5s without damage.', stats: { healthRegen: 3 } },
  scavenger:       { id: 'scavenger', name: 'Scavenger', rarity: 'rare', xpCost: 100, maxStacks: 3, icon: 'heart', desc: 'Heal 4 HP on every kill.', stats: { healOnKill: 4 } },
  bulk_discount:   { id: 'bulk_discount', name: 'Bulk Discount', rarity: 'rare', xpCost: 120, maxStacks: 3, icon: 'credit', desc: 'Stratagems cost 15% fewer Credits.', stats: { stratagemCostMult: -0.15 } },
  turret_overclock:{ id: 'turret_overclock', name: 'Turret Overclock', rarity: 'rare', xpCost: 120, maxStacks: 3, icon: 'turret', desc: 'Turrets deal +30% damage and last 25% longer.', stats: { turretDamageMult: 0.30, turretLifetimeMult: 0.25 } },
  auto_welders:    { id: 'auto_welders', name: 'Auto-Welders', rarity: 'rare', xpCost: 130, maxStacks: 3, icon: 'gate', desc: 'Gates regenerate 6 HP/s.', stats: { gateRegen: 6 } },
  demolitions:     { id: 'demolitions', name: 'Demolitions Expert', rarity: 'rare', xpCost: 110, maxStacks: 3, icon: 'bomb', desc: '+30% explosive damage, +1 grenade capacity.', stats: { explosiveDamageMult: 0.30, grenadeCapacity: 1, grenadeDamageMult: 0.3 } },
  scholar:         { id: 'scholar', name: 'Field Study', rarity: 'rare', xpCost: 90, maxStacks: 2, icon: 'book', desc: '+25% XP from kills.', stats: { xpGainMult: 0.25 } },
  // -------------------------------------------------------------------- epic
  volatile_rounds: { id: 'volatile_rounds', name: 'Volatile Rounds', rarity: 'epic', xpCost: 220, maxStacks: 2, icon: 'bomb', desc: '10% of hits explode for bonus splash damage.', stats: { explosiveRoundsChance: 0.10 } },
  tesla_coils:     { id: 'tesla_coils', name: 'Tesla Coils', rarity: 'epic', xpCost: 220, maxStacks: 2, icon: 'bolt', desc: '10% of hits arc lightning to 2 nearby robots.', stats: { chainLightningChance: 0.10 } },
  chain_reaction:  { id: 'chain_reaction', name: 'Chain Reaction', rarity: 'epic', xpCost: 200, maxStacks: 2, icon: 'bomb', desc: '20% of killed robots detonate, damaging robots nearby.', stats: { deathBlastChance: 0.20 } },
  double_jump:     { id: 'double_jump', name: 'Jump Jets', rarity: 'epic', xpCost: 180, maxStacks: 1, icon: 'boot', desc: 'Jump again in mid-air.', stats: { jumpCount: 1 } },
  second_wind:     { id: 'second_wind', name: 'Second Wind', rarity: 'epic', xpCost: 250, maxStacks: 2, icon: 'heart', desc: '+1 reinforcement (extra life).', stats: { extraLives: 1 } },
  adamant_core:    { id: 'adamant_core', name: 'Adamant Core', rarity: 'epic', xpCost: 260, maxStacks: 2, icon: 'gate', desc: '+40% gate max HP and repairs gates by 40% now.', stats: { gateMaxHpMult: 0.40 }, onBuy: 'repairAllGates40' },
  glass_cannon:    { id: 'glass_cannon', name: 'Glass Cannon', rarity: 'epic', xpCost: 200, maxStacks: 1, icon: 'skull', desc: '+40% damage, but you take 30% more damage.', stats: { damageMult: 0.40, damageTakenMult: 0.30 } },
};

export const MODIFIER_IDS = Object.keys(MODIFIERS);
export const RARITY_WEIGHT = { common: 60, rare: 30, epic: 10 };
export const RARITY_COLOR = { common: '#b8c4cc', rare: '#4da3ff', epic: '#c86bff' };
