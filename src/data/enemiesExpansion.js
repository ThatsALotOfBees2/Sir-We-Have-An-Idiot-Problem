// Expansion roster: 54 more robot types (appended to ENEMIES after the original 15, so the
// co-op type indices of the originals are unchanged). Same fields as enemies.js plus the
// data-driven mechanics below (implemented generically in game/EnemyManager.js + game/enemyAbilities.js):
//
// pack: n                 one wave pick spawns n of them side by side (threat is per robot)
// split: {type, count}    on death bursts into `count` robots of `type`
// summonOnly: true        never picked by the wave director (spawned by other robots)
// lifetime: s             self-removes quietly after s seconds (mines, sentry nests, gnats, holograms)
// static: true            never moves (mines, nests)
// targets: 'turret'       prefers turrets (then the blocking gate); 'trap' = players/turrets only, no gate fallback
// targetMult: {gate, barricade, turret, player}   damage multiplier against that kind of target
// leap: {range, minRange, cooldown, time, height, damage, splashRadius, overGates}
//                         jumps at its target (lands short of a standing gate unless overGates)
// burrow: {trigger, digTime, speed, surface, cooldown, emergeTime, erupt?:{damage,radius}, seekTurret?}
//                         digs in when a gate is within `trigger` m, tunnels under it (untargetable) and
//                         surfaces `surface` m behind it (or under the nearest turret within seekTurret m)
// climb: {height}         runs along the canyon wall at `height` m, past gates
// charge: {range, minRange, speed, cooldown, damage, windup}   telegraphed dash into its target
// dive: true              flying kamikaze: descends onto its target before the 'explode' attack
// bombsGates: true        flyer that stops over the blocking gate / turrets and drops 'bomb' attacks
// bubble: {radius, hp, regenDelay, regenRate}   energy dome: absorbs all damage to robots inside it
// aura: {radius, speed, damage, armor, heal}    buffs allies in radius (+speed/+damage fraction, +armor, hp/s)
// jam: {radius}           call-in beacons landing in radius stall until the jammer dies or leaves
// smoke: {cooldown, radius, duration}           smoke cloud: robots inside can't be targeted by turrets
// holo: {count, cooldown, life, hp, types}      projects decoy holograms of `types` (no damage, draw fire)
// summon: {type, count, cooldown, max, where}   (extended) max alive per owner
// blink: {range, cooldown, onHit}               short teleport along the lane (towards its target / dodge)
// phase: true             walks through gates while cloaked
// resist: {ballistic, explosive, energy, fire}  damage multipliers by type (after armour)
// regen: {rate, delay}    self repair hp/s after `delay` s without damage
// deploy: {time}          must plant itself (stationary) before attacking
// miniBossRound: n        guaranteed appearance (with boss bar) on round n; regular pick from minRound
// attack.type (new)       'flame' channelled cone, 'sweep' sweeping laser, 'hack' turret/gate-shield hack beam,
//                         'emp' pulse (turrets off, gate shield down), 'pull' magnetic tractor,
//                         'arc' chain lightning, 'bomb' dropped bombs; 'mortar' gains burst + pool (acid puddle);
//                         'projectile' gains pellets; 'beam' gains pierceShield
// secondary.type 'salvo'  rocket volley {count, damage, splashRadius, range, cooldown}

const C = { red: 0xff3020, orange: 0xff7020, amber: 0xffa020, yellow: 0xffd030, green: 0x60ff40, blue: 0x50a0ff, violet: 0xb060ff, pink: 0xff40c0, cyan: 0x40e0ff };

export const ENEMIES_EXPANSION = {
  // ------------------------------------------------------------------ swarm & splitters
  nibbler: {
    id: 'nibbler', name: 'Nibbler', role: 'Swarmer',
    desc: 'Knee-high three-legged scrap biters that arrive in packs of four. One burst each.',
    hp: 35, armor: 0, speed: 6.4, radius: 0.35, height: 0.6,
    threat: 0.45, weight: 6, minRound: 1, xp: 1, credits: 2, pack: 4,
    targets: 'any', aggroRange: 10,
    attack: { type: 'melee', damage: 5, range: 1.1, cooldown: 0.7, windup: 0.12, lunge: true },
  },
  splitter: {
    id: 'splitter', name: 'Splitter', role: 'Splitter',
    desc: 'A segmented ball on stubby legs. Breaks into three Splitlings when destroyed.',
    hp: 160, armor: 0, speed: 3.2, radius: 0.7, height: 1.3,
    threat: 2, weight: 5, minRound: 3, xp: 5, credits: 7,
    targets: 'gate', aggroRange: 8,
    attack: { type: 'melee', damage: 16, range: 1.6, cooldown: 1.2, windup: 0.35 },
    split: { type: 'splitling', count: 3 },
  },
  splitling: {
    id: 'splitling', name: 'Splitling', role: 'Fragment', summonOnly: true,
    desc: 'A Splitter segment that keeps biting on its own.',
    hp: 30, armor: 0, speed: 6.0, radius: 0.35, height: 0.55,
    threat: 0, weight: 0, minRound: 3, xp: 1, credits: 1,
    targets: 'any', aggroRange: 12,
    attack: { type: 'melee', damage: 6, range: 1.1, cooldown: 0.6, windup: 0.12, lunge: true },
  },
  pouncer: {
    id: 'pouncer', name: 'Pouncer', role: 'Leaper',
    desc: 'Spring-legged hunter. Crouches, then leaps up to 14 m onto you or a turret.',
    hp: 90, armor: 0, speed: 4.2, radius: 0.5, height: 1.1,
    threat: 2, weight: 5, minRound: 3, xp: 6, credits: 8,
    targets: 'any', aggroRange: 22,
    attack: { type: 'melee', damage: 10, range: 1.5, cooldown: 0.8, windup: 0.2 },
    leap: { range: 14, minRange: 4, cooldown: 4, time: 0.7, height: 3.5, damage: 18, splashRadius: 2 },
  },
  razorback: {
    id: 'razorback', name: 'Razorback', role: 'Elite Runner',
    desc: 'Veteran Skitter with a bladed spine and armour plates. Leaps the last few metres.',
    hp: 160, armor: 0.25, speed: 9.0, radius: 0.55, height: 1.0,
    threat: 3, weight: 3, minRound: 14, xp: 10, credits: 13,
    targets: 'player', aggroRange: 70,
    attack: { type: 'melee', damage: 16, range: 1.4, cooldown: 0.55, windup: 0.12, lunge: true },
    leap: { range: 10, minRange: 4, cooldown: 5, time: 0.55, height: 2.2, damage: 14 },
  },
  hydra: {
    id: 'hydra', name: 'Hydra', role: 'Regenerator',
    desc: 'Self-repairing nanite hulk. Splits into two Splitters when it finally breaks. Burst it down.',
    hp: 900, armor: 0.3, speed: 2.8, radius: 0.9, height: 1.8,
    threat: 8, weight: 1.5, minRound: 22, xp: 30, credits: 34, maxAlive: 3,
    targets: 'gate', aggroRange: 10,
    attack: { type: 'melee', damage: 40, range: 2, cooldown: 1.3, windup: 0.4 },
    regen: { rate: 30, delay: 3 },
    split: { type: 'splitter', count: 2 },
  },

  // ------------------------------------------------------------------ infantry
  vanguard: {
    id: 'vanguard', name: 'Vanguard', role: 'Armoured Rifleman',
    desc: 'Plated assault trooper. 40% ballistic armour: use explosives, energy or armour-piercing rounds.',
    hp: 200, armor: 0.4, speed: 2.8, radius: 0.55, height: 2.0,
    threat: 3, weight: 5, minRound: 4, xp: 9, credits: 12,
    targets: 'any', aggroRange: 30, preferredRange: 16,
    attack: { type: 'projectile', damage: 9, range: 30, cooldown: 2.0, windup: 0.4, burst: 4, burstGap: 0.1, projectileSpeed: 45, spread: 0.03, visual: 'bolt', color: C.orange },
  },
  torch: {
    id: 'torch', name: 'Torchbearer', role: 'Flamethrower',
    desc: 'Hoses gates and anything close in burning fuel. The tank on its back is the weak spot.',
    hp: 220, armor: 0.2, speed: 3.0, radius: 0.6, height: 1.9,
    threat: 3, weight: 4, minRound: 5, xp: 10, credits: 12,
    targets: 'any', aggroRange: 10, resist: { fire: 0 },
    attack: { type: 'flame', damage: 7, range: 7, arc: 0.6, tick: 0.15, duration: 2.0, cooldown: 1.5, windup: 0.3, color: C.orange },
    weakSpot: { part: 'rear', mult: 2 },
    deathExplosion: { damage: 60, radius: 3.5 },
  },
  saboteur: {
    id: 'saboteur', name: 'Saboteur', role: 'Turret Killer',
    desc: 'Ignores you. Sprints to your sentries and plants a breaching charge on them.',
    hp: 130, armor: 0, speed: 6.0, radius: 0.45, height: 1.6,
    threat: 3, weight: 3, minRound: 8, xp: 10, credits: 14, maxAlive: 4,
    targets: 'turret', aggroRange: 60,
    attack: { type: 'melee', damage: 45, range: 1.6, cooldown: 2.5, windup: 1.0 },
    targetMult: { turret: 4, barricade: 2 },
  },
  blinker: {
    id: 'blinker', name: 'Blinker', role: 'Teleporter',
    desc: 'Short-range phase drive. Blinks closer, and away from heavy fire.',
    hp: 140, armor: 0, speed: 3.6, radius: 0.45, height: 1.8,
    threat: 3, weight: 3, minRound: 11, xp: 10, credits: 13,
    targets: 'player', aggroRange: 50, preferredRange: 12,
    attack: { type: 'projectile', damage: 9, range: 30, cooldown: 1.4, windup: 0.25, burst: 2, burstGap: 0.12, projectileSpeed: 46, spread: 0.03, visual: 'bolt', color: C.pink },
    blink: { range: 9, cooldown: 3.5, onHit: true },
  },
  hacker: {
    id: 'hacker', name: 'Glitch', role: 'Hacker',
    desc: 'Locks a data beam onto a sentry and shuts it down. On gates it crashes the energy shield.',
    hp: 150, armor: 0, speed: 3.4, radius: 0.5, height: 1.7,
    threat: 4, weight: 2, minRound: 13, xp: 14, credits: 18, maxAlive: 2,
    targets: 'turret', aggroRange: 30, preferredRange: 16,
    attack: { type: 'hack', range: 22, duration: 2.5, disable: 10, cooldown: 4, windup: 0.3, color: C.green },
  },
  marksman: {
    id: 'marksman', name: 'Marksman', role: 'Elite Rifleman',
    desc: 'Veteran Ranger with a long rifle and armour. Two precise, hard-hitting shots.',
    hp: 260, armor: 0.3, speed: 3.0, radius: 0.5, height: 2.0,
    threat: 5, weight: 2, minRound: 16, xp: 18, credits: 22,
    targets: 'player', aggroRange: 60, preferredRange: 30,
    attack: { type: 'projectile', damage: 22, range: 60, cooldown: 2.4, windup: 0.6, burst: 2, burstGap: 0.25, projectileSpeed: 80, spread: 0.008, visual: 'bolt', color: C.red },
  },
  wraith: {
    id: 'wraith', name: 'Wraith', role: 'Infiltrator',
    desc: 'Cloaked and spoofing your IFF: it walks straight through gates to knife your sentries.',
    hp: 240, armor: 0, speed: 5.0, radius: 0.5, height: 2.1,
    threat: 6, weight: 2, minRound: 15, xp: 22, credits: 26, maxAlive: 2,
    targets: 'turret', aggroRange: 60, phase: true,
    cloak: { revealRange: 6, revealOnHit: 1.5 },
    attack: { type: 'melee', damage: 40, range: 1.8, cooldown: 1.2, windup: 0.3, lunge: true },
    targetMult: { turret: 3 },
  },

  // ------------------------------------------------------------------ support
  smoker: {
    id: 'smoker', name: 'Fogger', role: 'Smoke Screen',
    desc: 'Vents thick smoke. Robots inside the cloud are invisible to sentries.',
    hp: 260, armor: 0.2, speed: 2.8, radius: 0.65, height: 1.7,
    threat: 3, weight: 3, minRound: 9, xp: 10, credits: 14, maxAlive: 3,
    targets: 'gate', aggroRange: 6,
    attack: { type: 'melee', damage: 12, range: 1.6, cooldown: 1.2, windup: 0.3 },
    smoke: { cooldown: 9, radius: 7, duration: 8 },
  },
  overclock: {
    id: 'overclock', name: 'Overclocker', role: 'Buffer',
    desc: 'Broadcasts an overclock field: nearby robots move 35% faster and hit 30% harder.',
    hp: 200, armor: 0, speed: 3.2, radius: 0.55, height: 1.8,
    threat: 4, weight: 2, minRound: 10, xp: 15, credits: 18, maxAlive: 3,
    targets: 'none', aggroRange: 0, followsPack: true,
    attack: { type: 'none' },
    aura: { radius: 9, speed: 0.35, damage: 0.3, color: C.amber },
    weakSpot: { part: 'core', mult: 2 },
  },
  emp: {
    id: 'emp', name: 'Static', role: 'EMP',
    desc: 'Charges a pulse that knocks sentries offline and drops gate shields for a few seconds.',
    hp: 220, armor: 0.2, speed: 3.4, radius: 0.6, height: 1.8,
    threat: 4, weight: 3, minRound: 11, xp: 14, credits: 18, maxAlive: 3,
    targets: 'turret', aggroRange: 30,
    attack: { type: 'emp', range: 7, radius: 10, disable: 8, shieldDown: 6, damage: 25, cooldown: 9, windup: 1.2, color: C.blue },
  },
  jammer: {
    id: 'jammer', name: 'Jammer', role: 'Signal Jammer',
    desc: 'Tall antenna rig. Call-in beacons inside its 18 m field stall until it is destroyed.',
    hp: 300, armor: 0.3, speed: 2.4, radius: 0.65, height: 2.6,
    threat: 5, weight: 2, minRound: 14, xp: 18, credits: 22, maxAlive: 2,
    targets: 'none', aggroRange: 0, followsPack: true,
    attack: { type: 'none' },
    jam: { radius: 18, color: C.violet },
  },
  projector: {
    id: 'projector', name: 'Mirage', role: 'Decoy',
    desc: 'Projects flickering holograms of heavy robots. They draw fire but cannot hurt you.',
    hp: 180, armor: 0, speed: 3.0, radius: 0.55, height: 1.9,
    threat: 4, weight: 2, minRound: 14, xp: 15, credits: 18, maxAlive: 2,
    targets: 'none', aggroRange: 0, followsPack: true,
    attack: { type: 'none' },
    holo: { count: 3, cooldown: 12, life: 18, hp: 50, types: ['brute', 'gunner', 'tank', 'vanguard', 'ram', 'goliath'] },
  },
  aegis: {
    id: 'aegis', name: 'Aegis', role: 'Shield Generator',
    desc: 'Projects an energy dome over nearby robots. Break the dome (explosives hit it harder) or kill it inside.',
    hp: 260, armor: 0.2, speed: 2.6, radius: 0.6, height: 2.0,
    threat: 5, weight: 2, minRound: 12, xp: 18, credits: 22, maxAlive: 2,
    targets: 'none', aggroRange: 0, followsPack: true,
    attack: { type: 'none' },
    bubble: { radius: 6.5, hp: 700, regenDelay: 6, regenRate: 90 },
  },
  foreman: {
    id: 'foreman', name: 'Foreman', role: 'Repair Buffer',
    desc: 'Heavy-duty repair rig. Nearby robots regenerate and gain armour plating.',
    hp: 500, armor: 0.4, speed: 2.4, radius: 0.8, height: 2.5,
    threat: 7, weight: 1.5, minRound: 17, xp: 25, credits: 30, maxAlive: 2,
    targets: 'gate', aggroRange: 8,
    attack: { type: 'melee', damage: 30, range: 2, cooldown: 1.4, windup: 0.4 },
    aura: { radius: 10, armor: 0.2, heal: 12, color: C.green },
  },

  // ------------------------------------------------------------------ specialist movers
  gecko: {
    id: 'gecko', name: 'Wallcrawler', role: 'Wall Climber',
    desc: 'Clings to the canyon walls and scuttles past gates to shoot you from above.',
    hp: 120, armor: 0, speed: 4.5, radius: 0.5, height: 0.9,
    threat: 3, weight: 3, minRound: 7, xp: 9, credits: 12, maxAlive: 4,
    targets: 'player', aggroRange: 45, preferredRange: 18,
    climb: { height: 3.2 },
    attack: { type: 'projectile', damage: 8, range: 34, cooldown: 1.8, windup: 0.3, burst: 2, burstGap: 0.12, projectileSpeed: 40, spread: 0.03, visual: 'bolt', color: C.orange },
  },
  mole: {
    id: 'mole', name: 'Sapper Mole', role: 'Burrower',
    desc: 'Tunnels under the gate in front of it and surfaces on your side. Watch the dirt trail.',
    hp: 240, armor: 0.3, speed: 3.2, radius: 0.7, height: 1.2,
    threat: 4, weight: 3, minRound: 9, xp: 14, credits: 18, maxAlive: 3,
    targets: 'any', aggroRange: 12,
    attack: { type: 'melee', damage: 30, range: 1.8, cooldown: 1.2, windup: 0.3 },
    burrow: { trigger: 14, digTime: 1.2, speed: 5, surface: 8, cooldown: 20, emergeTime: 1.0 },
    targetMult: { turret: 2 },
  },
  tunneler: {
    id: 'tunneler', name: 'Tunneler', role: 'Heavy Burrower',
    desc: 'Segmented drill worm. Erupts under sentries, then dives again.',
    hp: 1100, armor: 0.5, speed: 2.8, radius: 1.3, height: 1.6,
    threat: 10, weight: 1.5, minRound: 19, xp: 45, credits: 50, maxAlive: 2,
    targets: 'turret', aggroRange: 14,
    attack: { type: 'melee', damage: 45, range: 2.4, cooldown: 1.4, windup: 0.4, splashRadius: 3 },
    burrow: { trigger: 25, digTime: 1.5, speed: 6, surface: 6, cooldown: 14, emergeTime: 1.2, erupt: { damage: 90, radius: 4.5 }, seekTurret: 30 },
    weakSpot: { part: 'core', mult: 2 },
  },
  vaulter: {
    id: 'vaulter', name: 'Vaulter', role: 'Gate Jumper',
    desc: 'Piston-legged jumper that vaults clean over a gate. Cut it down mid-air.',
    hp: 180, armor: 0, speed: 4.0, radius: 0.5, height: 2.2,
    threat: 4, weight: 2, minRound: 13, xp: 14, credits: 18, maxAlive: 3,
    targets: 'any', aggroRange: 20,
    attack: { type: 'melee', damage: 20, range: 1.8, cooldown: 1.0, windup: 0.3 },
    leap: { range: 16, minRange: 3, cooldown: 9, time: 1.1, height: 7, damage: 25, splashRadius: 2.5, overGates: true },
  },
  magnet: {
    id: 'magnet', name: 'Lodestone', role: 'Magnetic',
    desc: 'Electromagnet torso that drags you towards its crushing arms. Break line of sight.',
    hp: 420, armor: 0.4, speed: 2.6, radius: 0.8, height: 2.1,
    threat: 5, weight: 2, minRound: 13, xp: 18, credits: 22, maxAlive: 2,
    targets: 'player', aggroRange: 30, preferredRange: 4,
    attack: { type: 'pull', damage: 4, range: 24, strength: 9, duration: 2.0, tick: 0.25, cooldown: 6, windup: 0.6, color: C.violet },
    secondary: { type: 'melee', damage: 45, range: 2.8, cooldown: 3, windup: 0.5, splashRadius: 3 },
  },
  voltaic: {
    id: 'voltaic', name: 'Voltaic', role: 'Chain Lightning',
    desc: 'Tesla coil walker. Its arc jumps between you, your squad and your sentries.',
    hp: 500, armor: 0.3, speed: 2.6, radius: 0.65, height: 2.3,
    threat: 7, weight: 2, minRound: 21, xp: 26, credits: 30,
    targets: 'any', aggroRange: 28, preferredRange: 14, resist: { energy: 0.5 },
    attack: { type: 'arc', damage: 38, range: 22, jumps: 3, jumpRange: 9, cooldown: 3, windup: 0.7, color: 0x80c0ff },
  },
  insulator: {
    id: 'insulator', name: 'Insulator', role: 'Energy-Proof',
    desc: 'Rubber-sheathed and earthed: shrugs off 80% of energy damage. Bring bullets.',
    hp: 600, armor: 0.35, speed: 2.6, radius: 0.7, height: 2.1,
    threat: 6, weight: 2, minRound: 20, xp: 22, credits: 26,
    targets: 'any', aggroRange: 32, preferredRange: 16, resist: { energy: 0.2 },
    attack: { type: 'projectile', damage: 14, range: 32, cooldown: 2.0, windup: 0.4, burst: 3, burstGap: 0.12, projectileSpeed: 48, spread: 0.03, visual: 'bolt', color: C.amber },
  },

  // ------------------------------------------------------------------ heavies
  ram: {
    id: 'ram', name: 'Rammer', role: 'Siege Ram',
    desc: 'Charges gates behind a reinforced ram plate. Huge gate damage. Shoot it from the side or rear.',
    hp: 600, armor: 0.5, speed: 2.4, radius: 1.0, height: 1.8,
    threat: 5, weight: 3, minRound: 8, xp: 18, credits: 22, maxAlive: 4,
    targets: 'gate', aggroRange: 6,
    attack: { type: 'melee', damage: 40, range: 2, cooldown: 1.8, windup: 0.5 },
    charge: { range: 18, minRange: 5, speed: 3.2, cooldown: 6, damage: 120, windup: 0.8 },
    shield: { hp: 500, arc: 1.2, regenDelay: 8, regenRate: 50 },
    targetMult: { gate: 2.5, barricade: 3 },
    weakSpot: { part: 'rear', mult: 2 },
  },
  phalanx: {
    id: 'phalanx', name: 'Phalanx', role: 'Riot Line',
    desc: 'Tower-shield spearmen that advance three abreast, shields locked.',
    hp: 300, armor: 0.3, speed: 2.4, radius: 0.65, height: 2.1,
    threat: 3, weight: 3, minRound: 10, xp: 12, credits: 15, pack: 3,
    targets: 'gate', aggroRange: 8,
    attack: { type: 'melee', damage: 26, range: 2.4, cooldown: 1.4, windup: 0.4 },
    shield: { hp: 500, arc: 1.5, regenDelay: 5, regenRate: 70 },
  },
  kiln: {
    id: 'kiln', name: 'Kiln', role: 'Ceramic Armour',
    desc: 'Fired-ceramic hull: nearly immune to fire and resists explosives, but bullets shatter it.',
    hp: 700, armor: 0, speed: 2.6, radius: 0.8, height: 2.2,
    threat: 6, weight: 2, minRound: 19, xp: 22, credits: 26,
    targets: 'gate', aggroRange: 10, resist: { fire: 0.1, explosive: 0.4, ballistic: 1.25 },
    attack: { type: 'melee', damage: 34, range: 2, cooldown: 1.3, windup: 0.4 },
  },
  goliath: {
    id: 'goliath', name: 'Goliath', role: 'Assault Walker',
    desc: 'Armoured walker with twin autocannons. Exposed reactor vents at the back.',
    hp: 1600, armor: 0.6, speed: 1.9, radius: 1.4, height: 3.6,
    threat: 12, weight: 2, minRound: 17, xp: 60, credits: 65, maxAlive: 3,
    targets: 'any', aggroRange: 45, preferredRange: 22,
    attack: { type: 'projectile', damage: 28, range: 45, cooldown: 3.5, windup: 0.7, burst: 5, burstGap: 0.22, projectileSpeed: 55, spread: 0.03, visual: 'shell', splashRadius: 2, color: 0xffb040 },
    weakSpot: { part: 'rear', mult: 2 },
  },
  breacher: {
    id: 'breacher', name: 'Breacher', role: 'Drill Ram',
    desc: 'Treaded drill rig built to bore through gates. 70% armour from the front; hit its engine.',
    hp: 2600, armor: 0.7, speed: 1.7, radius: 1.6, height: 2.8,
    threat: 14, weight: 1.5, minRound: 20, xp: 60, credits: 65, maxAlive: 2,
    targets: 'gate', aggroRange: 5,
    attack: { type: 'melee', damage: 30, range: 2.6, cooldown: 0.35, windup: 0.1 },
    targetMult: { gate: 3, barricade: 3 },
    weakSpot: { part: 'rear', mult: 2.5 },
  },
  ironclad: {
    id: 'ironclad', name: 'Ironclad', role: 'Elite Brute',
    desc: 'Veteran Crusher in riveted plate. Charges, then slams.',
    hp: 2400, armor: 0.65, speed: 2.4, radius: 1.1, height: 3.2,
    threat: 15, weight: 1.5, minRound: 22, xp: 70, credits: 75, maxAlive: 2,
    targets: 'gate', aggroRange: 12,
    attack: { type: 'melee', damage: 110, range: 3, cooldown: 2.2, windup: 0.8, splashRadius: 4.5 },
    charge: { range: 16, minRange: 5, speed: 3, cooldown: 9, damage: 90, windup: 0.6 },
  },

  // ------------------------------------------------------------------ artillery, beams, fire
  sweeper: {
    id: 'sweeper', name: 'Scythe', role: 'Laser Sweeper',
    desc: 'Sweeps a cutting laser across a 70° arc. Duck behind cover or a gate shield.',
    hp: 320, armor: 0.25, speed: 2.6, radius: 0.7, height: 2.3,
    threat: 5, weight: 2, minRound: 12, xp: 18, credits: 22, maxAlive: 3,
    targets: 'any', aggroRange: 35, preferredRange: 20,
    attack: { type: 'sweep', damage: 9, range: 35, arc: 1.2, tick: 0.1, duration: 1.6, cooldown: 5, windup: 0.8, color: 0xff3010 },
  },
  salvo: {
    id: 'salvo', name: 'Salvo', role: 'Rocket Artillery',
    desc: 'Walking rocket rack. Lobs six-rocket volleys at gates and sentries from long range.',
    hp: 380, armor: 0.35, speed: 2.2, radius: 0.9, height: 2.0,
    threat: 6, weight: 2, minRound: 13, xp: 20, credits: 24, maxAlive: 3,
    targets: 'gate', aggroRange: 60, preferredRange: 38,
    attack: { type: 'mortar', damage: 35, range: 60, minRange: 8, cooldown: 6, windup: 0.8, burst: 6, burstGap: 0.15, splashRadius: 3.2, projectileSpeed: 32, visual: 'rocket', color: 0xff8030 },
  },
  lancer: {
    id: 'lancer', name: 'Lancer', role: 'Railgunner',
    desc: 'Charges a railgun for 2.4 s. The slug punches through gate shields at half strength.',
    hp: 200, armor: 0.15, speed: 2.4, radius: 0.5, height: 2.2,
    threat: 6, weight: 2, minRound: 16, xp: 22, credits: 26, maxAlive: 2,
    targets: 'any', aggroRange: 90, preferredRange: 55,
    attack: { type: 'beam', damage: 90, range: 90, cooldown: 6, windup: 2.4, color: C.cyan, pierceShield: 0.5 },
    targetMult: { turret: 2 },
  },
  corroder: {
    id: 'corroder', name: 'Corroder', role: 'Acid Lobber',
    desc: 'Lobs canisters of acid that leave corrosive puddles on gates and sentries.',
    hp: 340, armor: 0.25, speed: 2.4, radius: 0.7, height: 1.8,
    threat: 5, weight: 2, minRound: 16, xp: 18, credits: 22, maxAlive: 3,
    targets: 'gate', aggroRange: 45, preferredRange: 26,
    attack: { type: 'mortar', damage: 25, range: 45, minRange: 6, cooldown: 4.5, windup: 0.6, splashRadius: 2.5, projectileSpeed: 26, visual: 'mortar', color: C.green, pool: { dps: 22, radius: 3.2, duration: 7 } },
  },
  inferno: {
    id: 'inferno', name: 'Inferno', role: 'Heavy Flamer',
    desc: 'Napalm tank. Its long flame sets the ground alight. Its fuel bunker explodes when it dies.',
    hp: 1800, armor: 0.5, speed: 1.9, radius: 1.4, height: 2.4,
    threat: 12, weight: 1.5, minRound: 21, xp: 55, credits: 60, maxAlive: 2,
    targets: 'any', aggroRange: 14, resist: { fire: 0 },
    attack: { type: 'flame', damage: 12, range: 11, arc: 0.7, tick: 0.15, duration: 3, cooldown: 2.5, windup: 0.5, color: C.orange, burnGround: { dps: 18, radius: 3, duration: 6 } },
    weakSpot: { part: 'rear', mult: 2 },
    deathExplosion: { damage: 120, radius: 6 },
  },
  bombard: {
    id: 'bombard', name: 'Bombard', role: 'Siege Artillery',
    desc: 'Plants its legs to fire a siege gun from 90 m. Huge blasts; helpless while deploying.',
    hp: 2000, armor: 0.5, speed: 1.5, radius: 1.6, height: 3.4,
    threat: 14, weight: 1.2, minRound: 23, xp: 65, credits: 70, maxAlive: 2,
    targets: 'gate', aggroRange: 90, preferredRange: 70,
    deploy: { time: 2.0 },
    attack: { type: 'mortar', damage: 150, range: 90, minRange: 20, cooldown: 5, windup: 1.4, splashRadius: 6, projectileSpeed: 34, visual: 'shell', color: 0xff5010 },
    weakSpot: { part: 'rear', mult: 2 },
  },
  tempest: {
    id: 'tempest', name: 'Tempest', role: 'Elite Gunner',
    desc: 'Veteran Hailstorm with twin rotary cannons and a shoulder rocket pod.',
    hp: 1100, armor: 0.45, speed: 2.2, radius: 0.9, height: 2.5,
    threat: 10, weight: 1.5, minRound: 24, xp: 40, credits: 45,
    targets: 'any', aggroRange: 40, preferredRange: 22,
    attack: { type: 'projectile', damage: 8, range: 40, cooldown: 3.5, windup: 1.2, burst: 30, burstGap: 0.05, projectileSpeed: 60, spread: 0.06, visual: 'bolt', color: C.amber },
    secondary: { type: 'salvo', count: 4, damage: 35, splashRadius: 3, range: 45, cooldown: 8 },
  },

  // ------------------------------------------------------------------ flyers
  kamikaze: {
    id: 'kamikaze', name: 'Divebomber', role: 'Kamikaze Drone',
    desc: 'A warhead with rotors. Dives onto you or a sentry and detonates. Pop it in the air.',
    hp: 50, armor: 0, speed: 9.0, radius: 0.45, height: 0.6, flying: true, hoverHeight: 7,
    threat: 2, weight: 4, minRound: 6, xp: 5, credits: 7, maxAlive: 8,
    targets: 'any', aggroRange: 50, dive: true,
    attack: { type: 'explode', damage: 70, range: 1.8, splashRadius: 4, windup: 0.25 },
    deathExplosion: { damage: 30, radius: 3 },
  },
  gnat: {
    id: 'gnat', name: 'Gnat', role: 'Micro Drone', summonOnly: true,
    desc: 'Palm-sized carrier drone. Swarms, pecks, burns out after 40 s.',
    hp: 30, armor: 0, speed: 8.0, radius: 0.3, height: 0.35, flying: true, hoverHeight: 4.5,
    threat: 0, weight: 0, minRound: 18, xp: 1, credits: 2, lifetime: 40,
    targets: 'any', aggroRange: 60, preferredRange: 8,
    attack: { type: 'projectile', damage: 4, range: 20, cooldown: 1.4, windup: 0.15, burst: 3, burstGap: 0.1, projectileSpeed: 36, spread: 0.05, visual: 'bolt', color: C.yellow },
  },
  zeppelin: {
    id: 'zeppelin', name: 'Dirigible', role: 'Bomber Airship',
    desc: 'Armoured airship that parks over a gate and carpet-bombs it. Burst its gas cells.',
    hp: 1600, armor: 0.2, speed: 1.6, radius: 3.0, height: 3.0, flying: true, hoverHeight: 16,
    threat: 10, weight: 1.5, minRound: 16, xp: 45, credits: 50, maxAlive: 2,
    targets: 'gate', aggroRange: 80, bombsGates: true,
    attack: { type: 'bomb', damage: 70, range: 5, splashRadius: 4.5, cooldown: 4, windup: 0.5, burst: 4, burstGap: 0.35, color: 0xffa040 },
    weakSpot: { part: 'core', mult: 2 },
    deathExplosion: { damage: 100, radius: 6 },
  },

  // ------------------------------------------------------------------ carriers, deployers, spiders
  minelayer: {
    id: 'minelayer', name: 'Sower', role: 'Mine Layer',
    desc: 'Low crawler that seeds proximity mines along the lane.',
    hp: 280, armor: 0.3, speed: 2.6, radius: 0.8, height: 1.3,
    threat: 4, weight: 2, minRound: 11, xp: 14, credits: 18, maxAlive: 3,
    targets: 'gate', aggroRange: 6,
    attack: { type: 'melee', damage: 18, range: 1.8, cooldown: 1.2, windup: 0.3 },
    summon: { type: 'mine', count: 1, cooldown: 5, max: 6, where: 'self' },
  },
  mine: {
    id: 'mine', name: 'Proximity Mine', role: 'Mine', summonOnly: true, static: true,
    desc: 'Blinking disc dropped by Sowers. Explodes when you or a sentry come close. Shoot it.',
    hp: 25, armor: 0, speed: 0, radius: 0.35, height: 0.3,
    threat: 0, weight: 0, minRound: 11, xp: 0, credits: 1, lifetime: 45,
    targets: 'trap', aggroRange: 5,
    attack: { type: 'explode', damage: 70, range: 2.2, splashRadius: 3.5, windup: 0.45 },
  },
  carrier: {
    id: 'carrier', name: 'Hive Carrier', role: 'Drone Carrier',
    desc: 'Six-legged hangar that launches Gnat micro-drones. The open hangar is its weak spot.',
    hp: 1400, armor: 0.4, speed: 1.8, radius: 1.6, height: 2.6,
    threat: 11, weight: 1.5, minRound: 18, xp: 50, credits: 55, maxAlive: 2,
    targets: 'gate', aggroRange: 10,
    attack: { type: 'melee', damage: 40, range: 2.6, cooldown: 1.6, windup: 0.5 },
    summon: { type: 'gnat', count: 3, cooldown: 9, max: 9 },
    weakSpot: { part: 'core', mult: 2 },
  },
  spider: {
    id: 'spider', name: 'Arachnid', role: 'Spider Tank',
    desc: 'Six-legged tank with a plasma cannon. Armoured on top; the rear power cell is exposed.',
    hp: 1300, armor: 0.55, speed: 2.6, radius: 1.5, height: 2.2,
    threat: 10, weight: 2, minRound: 18, xp: 45, credits: 50, maxAlive: 3,
    targets: 'any', aggroRange: 45, preferredRange: 24,
    attack: { type: 'projectile', damage: 50, range: 45, cooldown: 3, windup: 0.6, burst: 2, burstGap: 0.3, projectileSpeed: 40, spread: 0.02, visual: 'plasma', splashRadius: 2.5, color: 0xff5030 },
    weakSpot: { part: 'rear', mult: 2 },
  },
  outpost: {
    id: 'outpost', name: 'Outpost', role: 'Turret Deployer',
    desc: 'Walking factory that unfolds Sentry Nests on the lane. Kill it before it digs in.',
    hp: 700, armor: 0.4, speed: 2.2, radius: 1.0, height: 2.2,
    threat: 8, weight: 1.5, minRound: 19, xp: 30, credits: 34, maxAlive: 2,
    targets: 'gate', aggroRange: 8,
    attack: { type: 'melee', damage: 25, range: 2, cooldown: 1.4, windup: 0.4 },
    summon: { type: 'nest', count: 1, cooldown: 14, max: 2, where: 'self' },
  },
  nest: {
    id: 'nest', name: 'Sentry Nest', role: 'Robot Turret', summonOnly: true, static: true,
    desc: 'A robot sentry gun deployed by Outposts. Shoots anything friendly in range.',
    hp: 260, armor: 0.3, speed: 0, radius: 0.6, height: 1.3,
    threat: 0, weight: 0, minRound: 19, xp: 3, credits: 5, lifetime: 60,
    targets: 'any', aggroRange: 35,
    attack: { type: 'projectile', damage: 6, range: 35, cooldown: 2.2, windup: 0.4, burst: 6, burstGap: 0.09, projectileSpeed: 50, spread: 0.05, visual: 'bolt', color: C.amber },
  },
  widow: {
    id: 'widow', name: 'Widow', role: 'Elite Spider Tank',
    desc: 'Huge spider tank: triple plasma battery and a mine-laying abdomen.',
    hp: 3500, armor: 0.6, speed: 2.4, radius: 2.0, height: 2.8,
    threat: 20, weight: 1, minRound: 26, xp: 90, credits: 95, maxAlive: 2,
    targets: 'any', aggroRange: 50, preferredRange: 26,
    attack: { type: 'projectile', damage: 60, range: 50, cooldown: 3.5, windup: 0.8, burst: 3, burstGap: 0.25, projectileSpeed: 42, spread: 0.02, visual: 'plasma', splashRadius: 3, color: 0xff3070 },
    summon: { type: 'mine', count: 2, cooldown: 8, max: 6, where: 'self' },
    weakSpot: { part: 'rear', mult: 2 },
  },
  bastion: {
    id: 'bastion', name: 'Bastion', role: 'Heavy Shield Generator',
    desc: 'Walking fortress projecting a huge 10 m dome. Get inside it, or bring a lot of explosives.',
    hp: 1500, armor: 0.45, speed: 2.0, radius: 1.2, height: 3.0,
    threat: 12, weight: 1.2, minRound: 24, xp: 55, credits: 60, maxAlive: 2,
    targets: 'gate', aggroRange: 8,
    attack: { type: 'melee', damage: 50, range: 2.4, cooldown: 1.8, windup: 0.5 },
    bubble: { radius: 10, hp: 2000, regenDelay: 7, regenRate: 150 },
  },

  // ------------------------------------------------------------------ mini-bosses
  warden: {
    id: 'warden', name: 'Warden', role: 'Mini-Boss',
    desc: 'Riot-control mech with a tower shield, a scatter cannon and a ground slam. Its reactor is on its back.',
    hp: 3200, armor: 0.4, speed: 2.2, radius: 1.1, height: 3.2,
    threat: 22, weight: 0.6, minRound: 9, miniBossRound: 5, xp: 150, credits: 160,
    targets: 'any', aggroRange: 30, preferredRange: 10,
    attack: { type: 'projectile', damage: 8, range: 22, cooldown: 2.2, windup: 0.5, burst: 1, pellets: 9, projectileSpeed: 50, spread: 0.1, visual: 'bolt', color: C.amber },
    secondary: { type: 'melee', damage: 70, range: 4, cooldown: 7, windup: 1.0, splashRadius: 5 },
    shield: { hp: 900, arc: 1.6, regenDelay: 8, regenRate: 80 },
    weakSpot: { part: 'core', mult: 2.5 },
  },
  harvester: {
    id: 'harvester', name: 'Harvester', role: 'Mini-Boss',
    desc: 'Four-legged scrap reclaimer with saw arms. Spits out Nibblers and fires rocket volleys.',
    hp: 7000, armor: 0.5, speed: 1.8, radius: 2.4, height: 3.6,
    threat: 35, weight: 0.5, minRound: 18, miniBossRound: 15, xp: 300, credits: 320,
    targets: 'any', aggroRange: 25,
    attack: { type: 'melee', damage: 60, range: 3.5, cooldown: 1.6, windup: 0.6, splashRadius: 4 },
    secondary: { type: 'salvo', count: 6, damage: 30, splashRadius: 3, range: 50, cooldown: 7 },
    summon: { type: 'nibbler', count: 4, cooldown: 10, max: 12 },
    weakSpot: { part: 'core', mult: 2.5 },
  },
  dreadnought: {
    id: 'dreadnought', name: 'Dreadnought', role: 'Mini-Boss',
    desc: 'Hover-tank flagship. Sweeping heavy laser, missile racks, exposed reactor core.',
    hp: 16000, armor: 0.6, speed: 1.5, radius: 3.0, height: 4.0,
    threat: 60, weight: 0.4, minRound: 28, miniBossRound: 25, xp: 600, credits: 600,
    targets: 'any', aggroRange: 60, preferredRange: 30,
    attack: { type: 'sweep', damage: 16, range: 50, arc: 1.4, tick: 0.1, duration: 2.5, cooldown: 7, windup: 1.0, color: 0xff2030 },
    secondary: { type: 'salvo', count: 8, damage: 45, splashRadius: 3.5, range: 60, cooldown: 9 },
    weakSpot: { part: 'core', mult: 2.5 },
  },
};
