// Placeable towers: tuning for every tier. Each tower is also a call-in (see data/stratagems.js,
// which builds a 'turret' stratagem for each entry here) and is simulated by src/game/towers/.
//
//   id:        stratagem id (the 3 original sentries keep their ids)
//   model:     PROP_FACTORIES key (tower_<model>, or the original turret_mg/mortar/tesla)
//   behavior:  gameplay handler in src/game/towers/behaviors.js
//   role:      one clear job (shown in the description and the upgrade card)
//   base:      Mk I parameters;  tiers[i]: overrides for Mk (i+2), cumulative
//   perks:     one line per tier (Mk I .. Mk V) describing what the tier adds
//   show:      stat keys listed on the upgrade card (labels in STAT_INFO)
//   upgrade:   Credit cost multipliers of creditCost for Mk II..V (default UPGRADE_MULT)
//
// Balance anchors (round r robot HP x1.06^(r-1), 2.5x waves): Mk I ~ fits rounds 1-8,
// Mk III ~ rounds 10-18, Mk V ~ rounds 20-30. DPS roughly x1.4 / x1.9 / x2.6 / x3.5 per tier.
// Upgrading costs ~5.8x the call-in cost in total, selling refunds SELL_REFUND of everything paid.

export const UPGRADE_MULT = [0.7, 1.1, 1.6, 2.4];
// Global price scale on every Mk upgrade (playtest: Mk V everywhere was affordable long before the endgame).
export const UPGRADE_COST_SCALE = 10;
export const SELL_REFUND = 0.5;
export const MAX_TIER = 5;
export const TIER_LABELS = ['Mk I', 'Mk II', 'Mk III', 'Mk IV', 'Mk V'];

export const ROLE_COLORS = {
  'Generalist': '#cfd8e3', 'Anti-Swarm': '#ffb347', 'Anti-Armour': '#ff6b5a', 'Anti-Air': '#6fc8ff', 'Control': '#b48cff',
  'Support': '#5ef08f', 'Buff': '#ffd84d', 'Economy': '#ffc93a', 'Area Denial': '#ff8a3d', 'Blocker': '#a7b4c2',
  'Detection': '#7fe6ff', 'Air Support': '#8fb8ff', 'Vehicle': '#e0a060', 'Artillery': '#ff9a6a', 'Armour Shred': '#9dff5a',
};

// label, unit/format: 'int' | 'f1' | 'pct' | 's' | 'm' | '/s' | 'x'
export const STAT_INFO = {
  hp: ['Hull', 'int'], damage: ['Damage', 'int'], dps: ['Damage/s', 'int'], fireRate: ['Fire rate', '/s'], range: ['Range', 'm'],
  armorPierce: ['Armour pierce', 'pct'], chains: ['Chain targets', 'int'], stun: ['Stun', 's'], splashRadius: ['Blast radius', 'm'],
  shells: ['Shells / salvo', 'int'], salvo: ['Missiles / salvo', 'int'], reload: ['Salvo reload', 's'], pierce: ['Pierces', 'int'],
  rampMax: ['Beam ramp', 'x'], beams: ['Beams', 'int'], slow: ['Slow', 'pct'], radius: ['Radius', 'm'], interval: ['Interval', 's'],
  vuln: ['Damage taken', 'pct+'], burnDps: ['Burn /s', 'int'], shred: ['Armour shred', 'pct'], shieldHp: ['Gate shield', 'int'],
  regen: ['Regen /s', 'int'], towerHps: ['Tower repair /s', 'int'], playerHps: ['Trooper heal /s', 'int'], gateHps: ['Gate repair /s', 'int'],
  dmgBuff: ['Tower damage', 'pct+'], rateBuff: ['Tower fire rate', 'pct+'], rangeBuff: ['Tower range', 'pct+'], income: ['Credits / 5s', 'int'],
  maxMines: ['Mines', 'int'], mineDamage: ['Mine damage', 'int'], drones: ['Drones', 'int'], thorns: ['Thorns', 'pct'],
  sortie: ['Sortie time', 's'], cooldown: ['Recharge', 's'], rockets: ['Rockets / volley', 'int'], heavyDamage: ['Heavy cannon', 'int'],
  ramDamage: ['Ram damage', 'int'], vehicleHp: ['Vehicle hull', 'int'], patrol: ['Patrol distance', 'm'], railDamage: ['Railgun', 'int'],
  pull: ['Pull', 'm/s'], freeze: ['Freeze', 's'], airMult: ['vs flyers', 'x'], spinUp: ['Spin-up', 's'], taunt: ['Taunt radius', 'm'],
};

const T = (o) => o;
export const TOWERS = {
  // ------------------------------------------------------------------ original three
  sentry_mg: T({
    name: 'MG Sentry', role: 'Generalist', model: 'turret_mg', behavior: 'gun',
    blurb: 'Twin machine gun. Hits ground and air, weak against heavy armour until upgraded.',
    base: { hp: 600, damage: 18, fireRate: 9, range: 45, type: 'ballistic', armorPierce: 0, tracerEvery: 1, sound: 'turret_fire_mg' },
    tiers: [{ damage: 23, hp: 750 }, { fireRate: 13, armorPierce: 0.15, hp: 900 }, { damage: 29, range: 55, armorPierce: 0.25, hp: 1100 }, { damage: 36, fireRate: 16, range: 60, armorPierce: 0.4, hp: 1350 }],
    perks: ['Twin barrels', 'Heavier rounds, armour plating', 'Quad barrels, AP rounds', 'Long-range optics', 'Plasma-jacketed rounds'],
    show: ['damage', 'fireRate', 'range', 'armorPierce', 'hp'],
  }),
  sentry_mortar: T({
    name: 'Mortar Sentry', role: 'Anti-Swarm', model: 'turret_mortar', behavior: 'lob',
    blurb: 'Shells the thickest crowds. Shreds swarms; armour shrugs it off.',
    base: { hp: 500, damage: 110, splashRadius: 6.5, fireRate: 0.55, range: 90, minRange: 12, armorScale: 1.2, shells: 1, target: 'cluster', visual: 'mortar', color: 0x80ff80, sound: 'turret_fire_mortar' },
    tiers: [{ damage: 140, hp: 620 }, { shells: 2, hp: 750 }, { damage: 175, splashRadius: 7.5, hp: 900 }, { shells: 3, damage: 210, fireRate: 0.65, hp: 1100 }],
    perks: ['Single tube', 'Bigger charges', 'Twin-tube salvo', 'Wider blast', 'Triple salvo, faster loader'],
    show: ['damage', 'shells', 'splashRadius', 'fireRate', 'hp'],
  }),
  tesla_tower: T({
    name: 'Tesla Tower', role: 'Anti-Swarm', model: 'turret_tesla', behavior: 'chain',
    blurb: 'Arcs lightning through a chain of robots at once. Short range.',
    base: { hp: 700, damage: 55, fireRate: 1.6, range: 16, chains: 5, chainRange: 7, stun: 0 },
    tiers: [{ damage: 70, chains: 6, hp: 850 }, { range: 19, chains: 7, hp: 1000 }, { damage: 92, fireRate: 2, hp: 1200 }, { damage: 118, chains: 9, range: 22, stun: 0.4, hp: 1450 }],
    perks: ['5-target arcs', 'Hotter arcs', 'Longer reach', 'Rapid discharge', 'Stunning super-arcs'],
    show: ['damage', 'chains', 'fireRate', 'range', 'stun', 'hp'],
  }),

  // ------------------------------------------------------------------ guns
  sentry_minigun: T({
    name: 'Buzzsaw Minigun', role: 'Anti-Swarm', model: 'tower_minigun', behavior: 'gun',
    code: ['D', 'U', 'L', 'L', 'D', 'R'], creditCost: 220, cooldown: 30, silverCost: 900,
    blurb: 'Spins up into a wall of lead. Melts light robots, pings off heavy armour.',
    base: { hp: 650, damage: 10, fireRate: 20, range: 32, type: 'ballistic', spinUp: 1.2, tracerEvery: 3, sound: 'turret_fire_minigun' },
    tiers: [{ damage: 12, hp: 800 }, { fireRate: 26, hp: 950 }, { damage: 14.5, range: 36, hp: 1150 }, { damage: 17, fireRate: 32, spinUp: 0.5, armorPierce: 0.2, hp: 1400 }],
    perks: ['Six barrels', 'Armoured receiver', 'Eight-barrel rotor', 'Twin drums, longer range', 'Instant spin, AP plasma rounds'],
    show: ['damage', 'fireRate', 'range', 'spinUp', 'hp'],
  }),
  sentry_flame: T({
    name: 'Scorcher', role: 'Area Denial', model: 'tower_flame', behavior: 'flame',
    code: ['D', 'U', 'L', 'R', 'R', 'D'], creditCost: 200, cooldown: 30, silverCost: 800,
    blurb: 'Close-range flamethrower that sets the whole cone ablaze. Fire ignores armour. Ground only.',
    base: { hp: 1000, dps: 80, range: 10, cone: 0.55, burnDps: 22, burnTime: 3, ground: true },
    tiers: [{ dps: 105, hp: 1250 }, { range: 12, burnDps: 34, hp: 1500 }, { dps: 140, cone: 0.7, hp: 1800 }, { dps: 185, range: 14, burnDps: 50, hp: 2200 }],
    perks: ['Napalm jet', 'Heat shielding', 'Triple fuel tanks', 'Wide-angle nozzle', 'Plasma flame'],
    show: ['dps', 'range', 'burnDps', 'hp'],
  }),
  sentry_laser: T({
    name: 'Lancet Beam', role: 'Anti-Armour', model: 'tower_laser', behavior: 'beam',
    code: ['D', 'U', 'L', 'U', 'R', 'U'], creditCost: 300, cooldown: 36, silverCost: 1800,
    blurb: 'Continuous laser that locks the toughest robot in range and heats up the longer it holds on.',
    base: { hp: 700, dps: 95, range: 40, rampTime: 3, rampMax: 3, beams: 1 },
    tiers: [{ dps: 120, hp: 850 }, { rampMax: 4, hp: 1000 }, { dps: 150, range: 46, hp: 1200 }, { dps: 190, beams: 2, hp: 1450 }],
    perks: ['Focused beam', 'Cooled emitter', 'Overdrive ramp', 'Long focus', 'Split prism: second beam'],
    show: ['dps', 'rampMax', 'range', 'beams', 'hp'],
  }),
  sentry_rail: T({
    name: 'Longbow Railgun', role: 'Anti-Armour', model: 'tower_rail', behavior: 'gun',
    code: ['D', 'U', 'L', 'U', 'U', 'D'], creditCost: 320, cooldown: 36, silverCost: 2200,
    blurb: 'Long-range rail sniper. One slug through the toughest robot — and everything behind it.',
    base: { hp: 600, damage: 850, fireRate: 0.25, range: 120, type: 'energy', pierce: 3, target: 'strong', charge: true, tracerEvery: 1, tracer: 'rail', sound: 'railgun' },
    tiers: [{ damage: 1100, hp: 720 }, { fireRate: 0.3, pierce: 4, hp: 850 }, { damage: 1450, range: 140, hp: 1000 }, { damage: 1950, fireRate: 0.36, pierce: 6, hp: 1200 }],
    perks: ['Twin rails', 'Capacitor banks', 'Extended rails', 'Long-range scope', 'Open energy rails'],
    show: ['damage', 'fireRate', 'pierce', 'range', 'hp'],
  }),
  sentry_cannon: T({
    name: 'Breacher Cannon', role: 'Anti-Armour', model: 'tower_cannon', behavior: 'gun',
    code: ['D', 'U', 'L', 'D', 'D', 'L'], creditCost: 240, cooldown: 30, silverCost: 1200,
    blurb: 'Armour-piercing cannon that hunts the most armoured robot in range.',
    base: { hp: 900, damage: 260, fireRate: 0.8, range: 50, type: 'ballistic', armorPierce: 0.7, splash: 1.6, splashDamage: 80, target: 'armored', tracerEvery: 1, tracer: 'shell', sound: 'turret_fire_cannon' },
    tiers: [{ damage: 340, hp: 1100 }, { fireRate: 1.0, armorPierce: 0.8, hp: 1300 }, { damage: 440, range: 58, hp: 1550 }, { damage: 560, armorPierce: 0.95, fireRate: 1.2, hp: 1850 }],
    perks: ['AP shells', 'Armoured mantlet', 'Autoloader', 'Long barrel', 'Twin plasma breach'],
    show: ['damage', 'fireRate', 'armorPierce', 'range', 'hp'],
  }),
  sentry_howitzer: T({
    name: 'Thunderclap Howitzer', role: 'Artillery', model: 'tower_howitzer', behavior: 'lob',
    code: ['D', 'U', 'L', 'D', 'R', 'R'], creditCost: 380, cooldown: 42, silverCost: 2600,
    blurb: 'Huge-range artillery. Slow, heavy shells that crack armour — place it far back.',
    base: { hp: 800, damage: 600, splashRadius: 4, fireRate: 0.2, range: 160, minRange: 20, armorScale: 0.35, shells: 1, target: 'strong', visual: 'shell', color: 0xffc060, flight: 2.6, sound: 'turret_fire_howitzer' },
    tiers: [{ damage: 780, hp: 950 }, { fireRate: 0.25, splashRadius: 4.6, hp: 1100 }, { damage: 1000, hp: 1300 }, { damage: 1300, fireRate: 0.3, splashRadius: 5.5, hp: 1550 }],
    perks: ['155 mm barrel', 'Hydraulic recoil', 'Rapid loader', 'Heavy shells', 'Coilgun barrel'],
    show: ['damage', 'splashRadius', 'fireRate', 'range', 'hp'],
  }),
  sentry_missile: T({
    name: 'Skyhammer Battery', role: 'Anti-Air', model: 'tower_missile', behavior: 'missile',
    code: ['D', 'U', 'L', 'R', 'U', 'U'], creditCost: 260, cooldown: 30, silverCost: 1500,
    blurb: 'Missile salvos that prioritise flying robots (x2.5 damage). Fires at ground robots when the sky is clear.',
    base: { hp: 700, damage: 120, salvo: 4, reload: 2.4, range: 70, splashRadius: 2.6, airMult: 2.5, groundMult: 0.6 },
    tiers: [{ damage: 150, hp: 850 }, { salvo: 6, hp: 1000 }, { damage: 190, range: 85, hp: 1200 }, { salvo: 8, reload: 1.8, damage: 240, hp: 1450 }],
    perks: ['4-tube pod', 'Armoured pod', 'Second pod', 'Long-range seekers', 'Eight-tube rapid reload'],
    show: ['damage', 'salvo', 'reload', 'range', 'airMult', 'hp'],
  }),

  // ------------------------------------------------------------------ electric / control
  tower_stormcoil: T({
    name: 'Storm Coil', role: 'Control', model: 'tower_stormcoil', behavior: 'chain',
    code: ['D', 'U', 'L', 'U', 'L', 'D'], creditCost: 210, cooldown: 30, silverCost: 1300,
    blurb: 'Tesla variant: weaker arcs that stun every robot they jump through.',
    base: { hp: 700, damage: 28, fireRate: 0.7, range: 14, chains: 4, chainRange: 6, stun: 1.1 },
    tiers: [{ damage: 36, chains: 5, hp: 850 }, { stun: 1.4, hp: 1000 }, { range: 16, chains: 6, hp: 1200 }, { damage: 52, stun: 1.8, fireRate: 0.85, chains: 8, hp: 1450 }],
    perks: ['Stun arcs', 'Insulated stack', 'Longer stun', 'Wider reach', 'Storm crown'],
    show: ['damage', 'stun', 'chains', 'fireRate', 'range', 'hp'],
  }),
  tower_arcfence: T({
    name: 'Arc Fence', role: 'Area Denial', model: 'tower_arcfence', behavior: 'fence',
    code: ['D', 'U', 'L', 'R', 'L', 'U'], creditCost: 180, cooldown: 24, silverCost: 1000,
    blurb: 'Pylon that throws a lightning fence across the whole lane. Ground robots crossing it are shocked and slowed.',
    base: { hp: 800, dps: 70, slow: 0.25, band: 1.4 },
    tiers: [{ dps: 90, hp: 950 }, { slow: 0.32, band: 1.8, hp: 1100 }, { dps: 120, hp: 1300 }, { dps: 160, slow: 0.4, band: 2.4, hp: 1600 }],
    perks: ['Single arc line', 'Hotter arcs', 'Thicker fence', 'Overcharged', 'Plasma curtain'],
    show: ['dps', 'slow', 'hp'],
  }),
  tower_stasis: T({
    name: 'Stasis Field', role: 'Control', model: 'tower_stasis', behavior: 'field',
    code: ['D', 'U', 'L', 'R', 'D', 'U'], creditCost: 170, cooldown: 24, silverCost: 900,
    blurb: 'Time-dilation field: robots inside move slower (bosses resist). Higher marks also make them take more damage.',
    base: { hp: 600, radius: 12, slow: 0.35, vuln: 0 },
    tiers: [{ slow: 0.4, radius: 13, hp: 720 }, { radius: 14, vuln: 0.1, hp: 850 }, { slow: 0.5, radius: 15, hp: 1000 }, { slow: 0.55, radius: 17, vuln: 0.2, hp: 1200 }],
    perks: ['Slow field', 'Wider field', 'Weakening field', 'Deep stasis', 'Temporal collapse'],
    show: ['slow', 'radius', 'vuln', 'hp'],
  }),
  tower_emp: T({
    name: 'EMP Pylon', role: 'Control', model: 'tower_emp', behavior: 'emp',
    code: ['D', 'U', 'L', 'D', 'U', 'R'], creditCost: 240, cooldown: 33, silverCost: 1600,
    blurb: 'Charges up and releases an electromagnetic pulse that stuns every robot around it.',
    base: { hp: 800, radius: 11, interval: 9, stun: 2.4, damage: 40 },
    tiers: [{ damage: 60, hp: 950 }, { radius: 13, hp: 1100 }, { interval: 7.5, stun: 2.8, hp: 1300 }, { radius: 15, interval: 6, stun: 3.2, damage: 110, hp: 1600 }],
    perks: ['Pulse capacitor', 'Hardened coils', 'Wide pulse', 'Fast recharge', 'Overload pulse'],
    show: ['stun', 'interval', 'radius', 'damage', 'hp'],
  }),
  tower_cryo: T({
    name: 'Cryo Lance', role: 'Control', model: 'tower_cryo', behavior: 'cryo',
    code: ['D', 'U', 'L', 'U', 'D', 'L'], creditCost: 230, cooldown: 30, silverCost: 1500,
    blurb: 'Freeze ray: chills one robot after another — slowed, brittle (takes more damage), then frozen solid.',
    base: { hp: 700, dps: 22, range: 24, slow: 0.45, vuln: 0.15, freezeAfter: 2.2, freeze: 1.4, retarget: true },
    tiers: [{ dps: 30, hp: 850 }, { slow: 0.55, vuln: 0.2, hp: 1000 }, { range: 28, freeze: 1.8, hp: 1200 }, { dps: 45, slow: 0.65, vuln: 0.3, freezeAfter: 1.4, freeze: 2.2, hp: 1450 }],
    perks: ['Frost lance', 'Coolant coils', 'Brittle frost', 'Deep freeze', 'Absolute zero crystal'],
    show: ['slow', 'vuln', 'freeze', 'dps', 'range', 'hp'],
  }),
  tower_corroder: T({
    name: 'Corroder', role: 'Armour Shred', model: 'tower_corroder', behavior: 'lob',
    code: ['D', 'U', 'L', 'L', 'U', 'R'], creditCost: 220, cooldown: 30, silverCost: 1400,
    blurb: 'Lobs acid that pools on the lane, eating armour (others then hit harder) and corroding robots inside.',
    base: { hp: 650, damage: 40, splashRadius: 3, fireRate: 0.45, range: 45, minRange: 4, shells: 1, target: 'armored', visual: 'grenade', color: 0x7dff3a, acid: { radius: 4, time: 5, dps: 26, shred: 0.3 }, sound: 'turret_fire_acid' },
    tiers: [{ acid: { radius: 4.2, time: 5.5, dps: 34, shred: 0.35 }, hp: 780 }, { shells: 2, hp: 900 }, { acid: { radius: 4.8, time: 6, dps: 46, shred: 0.45 }, hp: 1050 }, { shells: 3, acid: { radius: 5.4, time: 7, dps: 62, shred: 0.6 }, hp: 1250 }],
    perks: ['Acid globs', 'Stronger acid', 'Twin launchers', 'Super-corrosive', 'Triple pressurised core'],
    show: ['shred', 'dps', 'shells', 'radius', 'hp'],
  }),
  tower_gravity: T({
    name: 'Gravity Well', role: 'Control', model: 'tower_gravity', behavior: 'gravity',
    code: ['D', 'U', 'L', 'R', 'D', 'D'], creditCost: 260, cooldown: 36, silverCost: 2300,
    blurb: 'Singularity projector: drags ground robots back toward it and bunches them up — perfect for mortars.',
    base: { hp: 800, radius: 11, pull: 1.6, slow: 0.2 },
    tiers: [{ pull: 2.0, hp: 950 }, { radius: 13, hp: 1100 }, { pull: 2.6, slow: 0.3, hp: 1300 }, { radius: 15, pull: 3.3, slow: 0.35, hp: 1600 }],
    perks: ['Micro singularity', 'Stronger pull', 'Event horizon', 'Crushing gravity', 'Collapsing star'],
    show: ['pull', 'radius', 'slow', 'hp'],
  }),

  // ------------------------------------------------------------------ support / buff / economy
  tower_aegis: T({
    name: 'Aegis Projector', role: 'Support', model: 'tower_aegis', behavior: 'aegis',
    code: ['D', 'U', 'L', 'D', 'L', 'U'], creditCost: 260, cooldown: 36, silverCost: 1900,
    blurb: 'Beams a regenerating energy shield onto the nearest standing gate (within 35 m). The shield soaks gate damage first.',
    base: { hp: 700, shieldHp: 1400, regen: 35, regenDelay: 4, range: 35 },
    tiers: [{ shieldHp: 1900, hp: 850 }, { regen: 55, hp: 1000 }, { shieldHp: 2600, hp: 1200 }, { shieldHp: 3600, regen: 90, regenDelay: 3, hp: 1450 }],
    perks: ['Barrier beam', 'Denser barrier', 'Fast regeneration', 'Heavy barrier', 'Hex fortress'],
    show: ['shieldHp', 'regen', 'hp'],
  }),
  tower_repair: T({
    name: 'Field Repair Station', role: 'Support', model: 'tower_repair', behavior: 'repair',
    code: ['D', 'U', 'L', 'D', 'U', 'L'], creditCost: 200, cooldown: 30, silverCost: 1000,
    blurb: 'Welds nearby towers and walls back together, patches up troopers and repairs a gate in range.',
    base: { hp: 700, radius: 12, towerHps: 22, playerHps: 5, gateHps: 6 },
    tiers: [{ towerHps: 32, hp: 850 }, { radius: 14, playerHps: 8, hp: 1000 }, { towerHps: 46, gateHps: 10, hp: 1200 }, { radius: 16, towerHps: 65, playerHps: 12, gateHps: 16, hp: 1450 }],
    perks: ['Welding arms', 'Faster welds', 'Medi-mist', 'Third arm, gate welding', 'Nanite cloud'],
    show: ['towerHps', 'playerHps', 'gateHps', 'radius', 'hp'],
  }),
  tower_amp: T({
    name: 'Overclock Relay', role: 'Buff', model: 'tower_amp', behavior: 'amp',
    code: ['D', 'U', 'L', 'R', 'U', 'D'], creditCost: 280, cooldown: 33, silverCost: 2000,
    blurb: 'Overclocks every tower within range: more damage and faster fire. Relays do not stack — the best one counts.',
    base: { hp: 600, radius: 10, dmgBuff: 0.15, rateBuff: 0.1 },
    tiers: [{ dmgBuff: 0.2, hp: 720 }, { radius: 12, rateBuff: 0.15, hp: 850 }, { dmgBuff: 0.28, hp: 1000 }, { radius: 14, dmgBuff: 0.38, rateBuff: 0.25, hp: 1200 }],
    perks: ['Signal mast', 'Boosted signal', 'Wide broadcast', 'Overvolt', 'Quantum relay'],
    show: ['dmgBuff', 'rateBuff', 'radius', 'hp'],
  }),
  tower_radar: T({
    name: 'Sentinel Radar', role: 'Detection', model: 'tower_radar', behavior: 'radar',
    code: ['D', 'U', 'L', 'U', 'D', 'R'], creditCost: 160, cooldown: 24, silverCost: 700,
    blurb: 'Reveals cloaked robots around it, extends the range of nearby towers and marks robots so they take more damage.',
    base: { hp: 550, radius: 30, buffRadius: 14, rangeBuff: 0.12, vuln: 0.06 },
    tiers: [{ radius: 34, hp: 650 }, { rangeBuff: 0.18, vuln: 0.09, hp: 780 }, { radius: 40, buffRadius: 16, hp: 920 }, { rangeBuff: 0.25, vuln: 0.14, radius: 46, hp: 1100 }],
    perks: ['Scanner dish', 'Wider sweep', 'Target painting', 'Long-range array', 'Phased-array uplink'],
    show: ['radius', 'rangeBuff', 'vuln', 'hp'],
  }),
  tower_decoy: T({
    name: 'Lure Beacon', role: 'Support', model: 'tower_decoy', behavior: 'decoy',
    code: ['D', 'U', 'L', 'L', 'R', 'U'], creditCost: 140, cooldown: 24, silverCost: 600,
    blurb: 'A loud hologram trooper. Robots nearby break off to attack it instead of you, your towers and gates.',
    base: { hp: 2200, taunt: 22, regen: 15, priority: 6, blast: 0 },
    tiers: [{ hp: 3000, regen: 22 }, { taunt: 26, hp: 3800 }, { hp: 5000, regen: 35 }, { hp: 6500, taunt: 32, regen: 50, blast: 900 }],
    perks: ['Hologram trooper', 'Reinforced projector', 'Louder broadcast', 'Heavy shielding', 'Booby-trapped: explodes when destroyed'],
    show: ['hp', 'regen', 'taunt'],
  }),
  tower_extractor: T({
    name: 'Salvage Extractor', role: 'Economy', model: 'tower_extractor', behavior: 'extractor',
    code: ['D', 'U', 'L', 'R', 'R', 'U'], creditCost: 300, cooldown: 45, silverCost: 1200,
    blurb: 'Drills scrap during combat waves and pays Credits every 5 seconds. Pays for itself in a few rounds.',
    base: { hp: 600, income: 6, interval: 5 },
    tiers: [{ income: 9, hp: 720 }, { income: 13, hp: 850 }, { income: 18, hp: 1000 }, { income: 25, hp: 1200 }],
    perks: ['Scrap drill', 'Deeper drill', 'Refinery', 'Smelter', 'Antigrav refinery'],
    show: ['income', 'hp'],
  }),

  // ------------------------------------------------------------------ spawners / vehicles / traps
  tower_minelayer: T({
    name: 'Minelayer Rig', role: 'Area Denial', model: 'tower_minelayer', behavior: 'minelayer',
    code: ['D', 'U', 'L', 'D', 'R', 'U'], creditCost: 190, cooldown: 27, silverCost: 1000,
    blurb: 'Keeps the lane in front of it seeded with proximity mines.',
    base: { hp: 700, interval: 4, maxMines: 5, range: 18, mineDamage: 200, mineSplash: 3 },
    tiers: [{ mineDamage: 260, hp: 850 }, { maxMines: 7, interval: 3.4, hp: 1000 }, { mineDamage: 340, mineSplash: 3.5, hp: 1200 }, { maxMines: 10, interval: 2.6, mineDamage: 440, hp: 1450 }],
    perks: ['Mine dispenser', 'Bigger charges', 'Larger magazine', 'Shaped charges', 'Plasma mines'],
    show: ['mineDamage', 'maxMines', 'interval', 'hp'],
  }),
  tower_hive: T({
    name: 'Drone Hive', role: 'Anti-Air', model: 'tower_hive', behavior: 'hive',
    code: ['D', 'U', 'L', 'R', 'L', 'D'], creditCost: 280, cooldown: 36, silverCost: 2100,
    blurb: 'Launches attack drones that hunt robots near the hive, flyers included. Each tier adds drones or better guns.',
    base: { hp: 800, drones: 2, damage: 13, fireRate: 4, range: 30 },
    tiers: [{ drones: 3, hp: 950 }, { damage: 17, hp: 1100 }, { drones: 4, damage: 21, range: 36, hp: 1300 }, { drones: 5, damage: 28, fireRate: 5, hp: 1600 }],
    perks: ['Two drones', 'Third drone', 'Upgraded guns', 'Fourth drone, longer leash', 'Fifth drone, plasma guns'],
    show: ['drones', 'damage', 'fireRate', 'range', 'hp'],
  }),
  tower_wall: T({
    name: 'Bastion Wall', role: 'Blocker', model: 'tower_wall', behavior: 'wall',
    code: ['D', 'U', 'L', 'L', 'L', 'R'], creditCost: 220, cooldown: 30, silverCost: 1300,
    blurb: 'Permanent wall across the lane that robots must chew through. Upgrades add thorns, regeneration and a shield.',
    base: { hp: 2600, thorns: 0, regen: 0, width: 10 },
    tiers: [{ hp: 3600 }, { hp: 4600, thorns: 0.25 }, { hp: 6000, regen: 25 }, { hp: 8000, thorns: 0.45, regen: 50 }],
    perks: ['Steel wall', 'Armour plates', 'Spiked face: thorns', 'Energy conduits: regeneration', 'Hex shield'],
    show: ['hp', 'thorns', 'regen'],
  }),
  tower_grinder: T({
    name: 'Shredder Trap', role: 'Area Denial', model: 'tower_grinder', behavior: 'grinder',
    code: ['D', 'U', 'L', 'D', 'D', 'R'], creditCost: 120, cooldown: 18, silverCost: 500,
    blurb: 'Cheap spinning-blade trap that sits on the lane and grinds and slows ground robots walking over it.',
    base: { hp: 1200, dps: 55, radius: 2.8, slow: 0.2 },
    tiers: [{ dps: 75, hp: 1450 }, { radius: 3.3, slow: 0.25, hp: 1700 }, { dps: 105, hp: 2000 }, { dps: 145, radius: 3.8, slow: 0.35, hp: 2400 }],
    perks: ['Saw rotor', 'Hardened blades', 'Wider rotor', 'Twin rotors', 'Plasma blades'],
    show: ['dps', 'radius', 'slow', 'hp'],
  }),
  tower_uplink: T({
    name: 'Vulture Uplink', role: 'Air Support', model: 'tower_uplink', behavior: 'uplink',
    code: ['D', 'U', 'L', 'U', 'L', 'R'], creditCost: 400, cooldown: 45, silverCost: 3000,
    blurb: 'Air-control station: sends a gunship that circles overhead strafing robots, then rearms and comes back.',
    base: { hp: 800, sortie: 18, cooldown: 32, damage: 55, fireRate: 4, splash: 2.2, orbit: 18, rockets: 0, rocketDamage: 180, heavyDamage: 0, range: 40 },
    tiers: [{ fireRate: 7, hp: 950 }, { rockets: 4, sortie: 24, hp: 1100 }, { damage: 75, orbit: 22, cooldown: 26, hp: 1300 }, { heavyDamage: 950, sortie: 32, rockets: 6, damage: 95, hp: 1600 }],
    perks: ['Gunship, one cannon', 'Twin cannons', 'Rocket pods, longer sorties', 'Heavier guns, faster rearm', 'Heavy howitzer, extended sorties'],
    show: ['damage', 'fireRate', 'sortie', 'cooldown', 'rockets', 'heavyDamage', 'hp'],
  }),
  tower_depot: T({
    name: 'Rhino Motor Pool', role: 'Vehicle', model: 'tower_depot', behavior: 'depot',
    code: ['D', 'U', 'L', 'R', 'D', 'L'], creditCost: 380, cooldown: 45, silverCost: 2800,
    blurb: 'Dispatches an armoured car that drives up the robot lane ramming and shooting, then returns to rearm.',
    base: { hp: 1000, vehicleHp: 1500, speed: 7, ramDamage: 140, damage: 22, fireRate: 5, range: 26, patrol: 90, cooldown: 12, railDamage: 0, rockets: 0 },
    tiers: [{ fireRate: 9, vehicleHp: 1900, hp: 1200 }, { ramDamage: 260, vehicleHp: 2500, hp: 1400 }, { rockets: 4, vehicleHp: 3200, speed: 8, patrol: 120, hp: 1650 }, { railDamage: 900, ramDamage: 420, vehicleHp: 4200, damage: 30, speed: 9, hp: 2000 }],
    perks: ['Armoured car, MG', 'Twin MGs', 'Spiked ram plow', 'Rocket pod, longer patrol', 'Hover tank with railgun'],
    show: ['vehicleHp', 'ramDamage', 'damage', 'fireRate', 'patrol', 'railDamage', 'hp'],
  }),
  tower_orbital: T({
    name: 'Orbital Designator', role: 'Artillery', model: 'tower_orbital', behavior: 'orbital',
    code: ['D', 'U', 'L', 'U', 'R', 'D'], creditCost: 420, cooldown: 45, silverCost: 3400,
    blurb: 'Satellite uplink: every few seconds it calls a precision orbital shot on the biggest threat in range.',
    base: { hp: 700, damage: 800, radius: 5, interval: 14, range: 60 },
    tiers: [{ damage: 1050, hp: 850 }, { interval: 12, hp: 1000 }, { damage: 1400, radius: 6, range: 70, hp: 1200 }, { damage: 1900, interval: 9, hp: 1450 }],
    perks: ['Targeting dish', 'Calibrated lens', 'Priority uplink', 'Heavy payload', 'Dedicated satellite'],
    show: ['damage', 'interval', 'radius', 'range', 'hp'],
  }),
};

export const TOWER_IDS = Object.keys(TOWERS);
for (const id of TOWER_IDS) TOWERS[id].id = id;

const PARAM_CACHE = new Map();
/** Merged parameters of a tower at a tier (1..5); cached, do not mutate. */
export function towerParams(def, tier = 1) {
  const key = def.id + ':' + tier;
  let p = PARAM_CACHE.get(key);
  if (p) return p;
  p = { ...def.base };
  for (let i = 0; i < tier - 1 && i < def.tiers.length; i++) Object.assign(p, def.tiers[i]);
  PARAM_CACHE.set(key, p);
  return p;
}
/** Credit cost to go from `tier` to tier+1 (before modifiers); 0 at max tier. */
export function upgradeCost(def, tier, creditCost) {
  if (tier >= MAX_TIER) return 0;
  const m = (def.upgrade || UPGRADE_MULT)[tier - 1];
  return Math.round((creditCost * m * UPGRADE_COST_SCALE) / 5) * 5;
}
/** Value of a stat for display (acid zone stats flatten into the card). */
export function statValue(p, key) {
  if (p.acid && (key === 'shred' || key === 'dps' || key === 'radius')) return p.acid[key];
  return p[key];
}
export function formatStat(key, v) {
  const f = STAT_INFO[key]?.[1] || 'int';
  if (v == null || (typeof v === 'number' && !Number.isFinite(v))) return '—';
  if (f === 'pct') return Math.round(v * 100) + '%';
  if (f === 'pct+') return '+' + Math.round(v * 100) + '%';
  if (f === 's') return (+v).toFixed(1) + 's';
  if (f === 'm') return Math.round(v) + 'm';
  if (f === '/s') return (+v).toFixed(v < 2 ? 2 : 1) + '/s';
  if (f === 'x') return '×' + (+v).toFixed(1);
  if (f === 'm/s') return (+v).toFixed(1) + ' m/s';
  return String(Math.round(v));
}
