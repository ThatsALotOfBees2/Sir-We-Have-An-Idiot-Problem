// Personal intermission supplies (supply panel, B) beyond the basic ammo / grenade / reinforcement.
// Priced for the hard economy (kills pay 60% Credits, see data/balance.js). Always paid from the
// buyer's OWN wallet and applied to the buyer only, except `team` items (shared world state).
// grant = buff fields for game/callins/buffs.js applyBuff; weapon = support weapon into slot 3;
// towers = repair fraction for every standing tower (team).
export const INTERMISSION_SUPPLIES = [
  { id: 'medkit', name: 'Field medkit', icon: 'health', cost: 60, desc: 'Heal to full now.', grant: { heal: 1000, txt: 'Patched up' }, need: (ctx) => ctx.player.health < ctx.player.maxHealth - 0.5 },
  { id: 'demo', name: 'Explosives pack', icon: 'grenade', cost: 100, desc: '+3 frag grenades (pouch limit applies).', grant: { gr: 3, txt: '+3 grenades' }, need: (ctx) => ctx.weapons.grenades < ctx.weapons.maxGrenades() },
  { id: 'plates', name: 'Armor plates', icon: 'plate', cost: 160, desc: '+100 HP overshield (absorbs damage first, stacks to 250).', grant: { sh: 100, txt: '+100 overshield' }, need: (ctx) => (ctx.player.overshield || 0) < 250 },
  { id: 'stim', name: 'Combat stims', icon: 'heart-pulse', cost: 140, desc: '+25% move speed and -25% damage taken for 120 s.', grant: { sp: 1.25, spT: 120, ar: 0.75, arT: 120, txt: 'Stims loaded: 120 s' } },
  { id: 'lmg', name: 'Bulwark LMG crate', icon: 'lmg_drop', cost: 450, desc: 'Bulwark LMG in slot 3 (replaces your support weapon).', weapon: 'lmg_bulwark' },
  { id: 'thumper', name: 'Thumper crate', icon: 'thumper_drop', cost: 500, desc: 'Thumper grenade launcher in slot 3 (replaces your support weapon).', weapon: 'gl_thumper' },
  { id: 'towerkit', name: 'Tower overhaul', icon: 'wrench', cost: 220, team: true, desc: 'Team: every standing tower is repaired by 60%.', towers: 0.6 },
  { id: 'intel', name: 'Intel cache', icon: 'xp', cost: 180, desc: 'Convert Credits to XP: +110 XP for the shop terminals.', xp: 110 },
];
export const SUPPLY_BY_ID = Object.fromEntries(INTERMISSION_SUPPLIES.map((s) => [s.id, s]));
