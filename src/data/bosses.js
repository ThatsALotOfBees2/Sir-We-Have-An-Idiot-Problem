// Boss expansion: 9 set-piece bosses, 3 mini-bosses and their summoned parts, appended to ENEMIES after the
// expansion roster (co-op type indices of older robots stay stable). Same fields as enemies.js /
// enemiesExpansion.js, plus a scripted `kit` run by game/bossBrain.js:
//
// kit.intro                 epithet shown under the name on the spawn banner
// kit.phases[i]             {at, title, armor?, weak?, speed?, cd?, onEnter?: [moveId]}
//                           phase i starts when hp/maxHp <= at (phase 0 at = 1). Entering a phase: banner,
//                           roar, 1.2 s stagger, rig.setPhase(i) (armour plates break off, weak points glow),
//                           onEnter moves fire at once. armor overrides def.armor, weak overrides the weak spot
//                           multiplier, speed scales walking speed, cd scales move cooldowns.
// kit.shieldResist          damage multiplier while the boss is shielded by its generators (shieldgen move)
// kit.gcd                   seconds between two moves (default 2.5)
// weakGated: true           the weak spot multiplier applies only while e.weakOpen (bays open / surfaced)
// kit.moves[] — {id, type, ph: [phases], cd, ...}; one move runs at a time, the regular def.attack keeps going
// between moves (unless the move `lock`s the boss). Every damaging move is telegraphed first (`tele` s):
//   ring     {radius, speed, damage, width}       shockwave expanding from the boss — jump over it
//   slam     {radius, damage, at:'self'|'target'} filled circle under the boss / the target, then boom
//   barrage  {count, radius, damage, gap, pick:'turret'|'player'|'gate'|'any', visual:'sky'|'rocket'|'acid', pool?}
//            circles on targets (towers first for 'turret'), shells arrive when the circle fills
//   beam     {range, arc, dur, damage, tick, width, gateMult}   sweeping heavy beam (start line telegraphed)
//   spin     {count, dur, length, turn, damage, tick}           beams rotating around the boss at knee height — jump them
//   charge   {speed, damage, gateMult, width, dist}             telegraphed lane line, then a dash (gates take gateMult)
//   burrow   {dig, under, radius, damage, erupts}               dive underground (untargetable), a ring tracks the
//                                                                target and locks, then erupts (repeat `erupts` times)
//   summon   {type, count, max, where:'self'|'ahead'|'around'}
//   shieldgen{type, count, spread}                              plants generators; boss shielded while any stands
//   hack     {count, radius, disable}                           tethers lock onto towers, then shut them down
//   nova     {radius, disable, damage}                          EMP: towers off, gate shields down, player damage
//   strafe   {len, width, damage, bombs, speed}                 flyer: lane-long line telegraph, then a bombing run
//   siege    {damage, splash, gateMult}                         paints the gate (or a tower), then a huge shell
//   bays     {dur, type, count}                                 opens hangar bays: weak spot exposed, launches drones
//   field    {count, radius, dur, dps, pick}                    electrified / molten ground areas (telegraphed, then live)
// hatch: {after, type, count}   (summoned pods) after `after` s the pod bursts into `count` robots of `type`
// tether: true                  generator: draws a power beam to its boss
//
// Boss schedule: bossesForRound(round, totalRounds, rnd) — rounds 10/20/30/... pull different bosses (tiers by round,
// no repeats within a run), the final round of a 20+ round map and every round >= 40 bring two at once.

const C = { red: 0xff3020, orange: 0xff7020, amber: 0xffa020, yellow: 0xffd030, green: 0x60ff40, blue: 0x50a0ff, violet: 0xb060ff, pink: 0xff40c0, cyan: 0x40e0ff, white: 0xe8f0ff };

export const ENEMIES_BOSSES = {
  // ================================================================== tier 1 (round 10)
  citadel: {
    id: 'citadel', name: 'Citadel', role: 'Walking Fortress', boss: true, tier: 1,
    desc: 'A ten-metre castle on four pillar legs. Plants shield pylons that make it nearly invulnerable — destroy them, then shoot the reactor in its belly.',
    hp: 13000, armor: 0.55, speed: 1.3, radius: 3.4, height: 10.0,
    threat: 0, weight: 0, minRound: 10, xp: 700, credits: 1100,
    targets: 'any', aggroRange: 60, preferredRange: 26,
    attack: { type: 'projectile', damage: 28, range: 55, cooldown: 2.6, windup: 0.5, burst: 4, burstGap: 0.18, projectileSpeed: 40, spread: 0.05, visual: 'shell', color: C.amber, splashRadius: 3 },
    weakSpot: { part: 'core', mult: 3.0 },
    kit: {
      intro: 'THE WALKING FORTRESS',
      shieldResist: 0.08,
      phases: [
        { at: 1, title: 'Pylons raised — take them down', weak: 1.2, onEnter: ['pylons'] },
        { at: 0.62, title: 'Belly armour breached — hit the reactor', armor: 0.4, weak: 3.0, cd: 0.85 },
        { at: 0.3, title: 'Last stand — pylons rising again', armor: 0.3, weak: 3.5, cd: 0.7, speed: 1.3, onEnter: ['pylons'] },
      ],
      moves: [
        { id: 'pylons', type: 'shieldgen', ph: [], cd: 99, gen: 'citadel_pylon', count: 3, spread: 9 },
        { id: 'stomp', type: 'ring', ph: [0, 1, 2], cd: 9, tele: 1.3, radius: 18, speed: 14, width: 1.6, damage: 34, range: 16, lock: true },
        { id: 'mortars', type: 'barrage', ph: [0, 1, 2], cd: 11, tele: 1.8, count: 5, radius: 4.5, damage: 60, gap: 0.3, pick: 'turret', visual: 'sky' },
        { id: 'siege', type: 'siege', ph: [1, 2], cd: 14, tele: 2.4, damage: 420, splash: 5, gateMult: 1, lock: true },
      ],
    },
  },
  citadel_pylon: {
    id: 'citadel_pylon', name: 'Shield Pylon', role: 'Boss Generator', summonOnly: true, static: true, tether: true,
    desc: 'Citadel shield generator. While any pylon stands, the fortress shrugs off almost all damage.',
    hp: 1400, armor: 0.2, speed: 0, radius: 0.9, height: 3.2,
    threat: 0, weight: 0, minRound: 10, xp: 30, credits: 40,
    targets: 'none', aggroRange: 0,
    attack: { type: 'none' },
    weakSpot: { part: 'core', mult: 2 },
  },
  broodmother: {
    id: 'broodmother', name: 'Brood Matriarch', role: 'Swarm Queen', boss: true, tier: 1,
    desc: 'Eight-legged hive factory. Spits acid, lays egg pods that hatch into swarms, and goes berserk when hurt. The glowing egg sac on her back is soft.',
    hp: 11000, armor: 0.4, speed: 2.0, radius: 3.0, height: 5.5,
    threat: 0, weight: 0, minRound: 10, xp: 650, credits: 1000,
    targets: 'any', aggroRange: 40, preferredRange: 14,
    attack: { type: 'mortar', damage: 30, range: 40, minRange: 4, cooldown: 3.0, windup: 0.6, splashRadius: 3.5, projectileSpeed: 26, visual: 'mortar', color: C.green, pool: { radius: 3, duration: 5, dps: 14 } },
    secondary: { type: 'melee', damage: 70, range: 5, cooldown: 5, windup: 0.8, splashRadius: 5 },
    weakSpot: { part: 'rear', mult: 2.5 },
    kit: {
      intro: 'QUEEN OF THE SCRAP SWARM',
      phases: [
        { at: 1, title: 'The hive awakens' },
        { at: 0.6, title: 'Egg pods dropping — smash them', weak: 3, cd: 0.85, onEnter: ['eggs'] },
        { at: 0.28, title: 'Frenzy!', speed: 1.7, cd: 0.6, weak: 3.5, armor: 0.25, onEnter: ['swarm'] },
      ],
      moves: [
        { id: 'swarm', type: 'summon', ph: [0, 1, 2], cd: 12, summon: 'nibbler', count: 8, max: 20, where: 'around' },
        { id: 'kamis', type: 'summon', ph: [1, 2], cd: 16, summon: 'kamikaze', count: 3, max: 6, where: 'self' },
        { id: 'eggs', type: 'summon', ph: [1, 2], cd: 18, summon: 'brood_pod', count: 3, max: 6, where: 'ahead' },
        { id: 'acid', type: 'barrage', ph: [0, 1, 2], cd: 10, tele: 1.5, count: 4, radius: 4, damage: 30, gap: 0.25, pick: 'player', visual: 'acid', pool: { radius: 3.5, duration: 7, dps: 16 } },
        { id: 'leap', type: 'slam', ph: [2], cd: 9, tele: 1.1, radius: 7, damage: 60, at: 'target', range: 22, jump: true, lock: true },
      ],
    },
  },
  brood_pod: {
    id: 'brood_pod', name: 'Brood Pod', role: 'Egg', summonOnly: true, static: true,
    desc: 'Pulsing egg pod. Bursts into a pack of skitters if you leave it alone.',
    hp: 500, armor: 0, speed: 0, radius: 0.8, height: 1.4,
    threat: 0, weight: 0, minRound: 10, xp: 8, credits: 10,
    targets: 'none', aggroRange: 0, attack: { type: 'none' },
    hatch: { after: 9, type: 'skitter', count: 4 },
  },
  stormcrow: {
    id: 'stormcrow', name: 'Stormcrow', role: 'Strike Gunship', boss: true, tier: 1, flying: true, hoverHeight: 15,
    desc: 'Tilt-rotor gunship. Marks a strip of the lane and carpet-bombs it on a strafing run — get out of the line. Its rear engine intakes are the weak spot.',
    hp: 9000, armor: 0.35, speed: 3.2, radius: 3.6, height: 3.0,
    threat: 0, weight: 0, minRound: 10, xp: 650, credits: 1000,
    targets: 'any', aggroRange: 90, preferredRange: 30,
    attack: { type: 'projectile', damage: 9, range: 70, cooldown: 2.4, windup: 0.5, burst: 10, burstGap: 0.07, projectileSpeed: 60, spread: 0.05, visual: 'bolt', color: C.amber },
    weakSpot: { part: 'rear', mult: 2.5 },
    kit: {
      intro: 'DEATH FROM THE CLOUDS',
      phases: [
        { at: 1, title: 'Strafing runs inbound' },
        { at: 0.6, title: 'Drone bays open', cd: 0.85, onEnter: ['drones'] },
        { at: 0.3, title: 'Engines redlined', speed: 1.4, cd: 0.65, weak: 3.2 },
      ],
      moves: [
        { id: 'strafe', type: 'strafe', ph: [0, 1, 2], cd: 10, tele: 2.0, len: 46, width: 5, damage: 55, bombs: 9, speed: 26 },
        { id: 'rockets', type: 'barrage', ph: [0, 1, 2], cd: 9, tele: 1.6, count: 4, radius: 4, damage: 55, gap: 0.2, pick: 'turret', visual: 'rocket' },
        { id: 'drones', type: 'summon', ph: [1, 2], cd: 15, summon: 'drone', count: 4, max: 8, where: 'self' },
      ],
    },
  },

  // ================================================================== tier 2 (round 20)
  earthshaker: {
    id: 'earthshaker', name: 'Earthshaker', role: 'Burrowing Siege Drill', boss: true, tier: 2,
    desc: 'A segmented drill-worm the size of a train. Dives underground and erupts under whoever it is hunting — watch the ground and keep moving. Its head vents are exposed only while it is surfaced.',
    hp: 15000, armor: 0.6, speed: 2.4, radius: 2.6, height: 4.5,
    threat: 0, weight: 0, minRound: 20, xp: 900, credits: 1400,
    targets: 'any', aggroRange: 50, preferredRange: 10,
    attack: { type: 'melee', damage: 80, range: 4, cooldown: 2.0, windup: 0.6, splashRadius: 5 },
    weakSpot: { part: 'core', mult: 3.0 }, weakGated: true,
    kit: {
      intro: 'THE GROUND IS NOT SAFE',
      gcd: 2,
      phases: [
        { at: 1, title: 'It hunts beneath the lane' },
        { at: 0.6, title: 'Shockwaves on every eruption', cd: 0.85, weak: 3.5 },
        { at: 0.3, title: 'Triple eruption', cd: 0.7, weak: 4, speed: 1.3 },
      ],
      moves: [
        { id: 'dive', type: 'burrow', ph: [0], cd: 12, tele: 1.6, dig: 1.4, under: 3.5, radius: 6, damage: 70, erupts: 1, expose: 5 },
        { id: 'dive2', type: 'burrow', ph: [1], cd: 11, tele: 1.4, dig: 1.2, under: 3, radius: 6.5, damage: 75, erupts: 2, wave: { radius: 16, speed: 12, damage: 30 }, expose: 4.5 },
        { id: 'dive3', type: 'burrow', ph: [2], cd: 10, tele: 1.2, dig: 1.0, under: 2.5, radius: 7, damage: 80, erupts: 3, wave: { radius: 18, speed: 14, damage: 35 }, expose: 4 },
        { id: 'quake', type: 'ring', ph: [0, 1, 2], cd: 8, tele: 1.1, radius: 14, speed: 12, width: 1.5, damage: 40, range: 12, lock: true },
        { id: 'boulders', type: 'barrage', ph: [1, 2], cd: 10, tele: 1.6, count: 5, radius: 4, damage: 55, gap: 0.25, pick: 'turret', visual: 'sky' },
      ],
    },
  },
  override: {
    id: 'override', name: 'Override', role: 'Hacking Intelligence', boss: true, tier: 2, flying: true, hoverHeight: 6,
    desc: 'A floating data monolith wrapped in rotating firewall rings. Hijacks your towers, crashes gate shields and floods the lane with holograms. The rings open up as it takes damage, exposing the core.',
    hp: 11000, armor: 0.3, speed: 2.2, radius: 2.6, height: 6.5,
    threat: 0, weight: 0, minRound: 20, xp: 900, credits: 1400,
    targets: 'turret', aggroRange: 70, preferredRange: 22,
    attack: { type: 'arc', damage: 22, range: 34, jumps: 3, jumpRange: 9, cooldown: 2.0, windup: 0.4, color: C.cyan },
    weakSpot: { part: 'core', mult: 1.5 },
    resist: { energy: 0.6 },
    holo: { count: 2, cooldown: 14, life: 12, hp: 200, types: ['vanguard', 'gunner', 'ranger'] },
    kit: {
      intro: 'YOUR TOWERS ARE NOW OURS',
      phases: [
        { at: 1, title: 'Intrusion in progress', weak: 1.5 },
        { at: 0.6, title: 'Firewall rings breached — core exposed', weak: 3, cd: 0.85 },
        { at: 0.3, title: 'Total system takeover', weak: 4, cd: 0.65, onEnter: ['nova'] },
      ],
      moves: [
        { id: 'hack', type: 'hack', ph: [0, 1, 2], cd: 11, tele: 2.4, count: 3, radius: 40, disable: 10 },
        { id: 'nova', type: 'nova', ph: [1, 2], cd: 16, tele: 1.6, radius: 22, disable: 8, damage: 30 },
        { id: 'spikes', type: 'barrage', ph: [0, 1, 2], cd: 9, tele: 1.4, count: 4, radius: 3.5, damage: 45, gap: 0.2, pick: 'player', visual: 'sky', color: C.cyan },
        { id: 'grid', type: 'field', ph: [2], cd: 13, tele: 1.4, count: 4, radius: 4, dur: 6, dps: 20, pick: 'any', color: C.cyan },
      ],
    },
  },
  heliostat: {
    id: 'heliostat', name: 'Heliostat', role: 'Solar Lance Tripod', boss: true, tier: 2,
    desc: 'Fourteen-metre tripod carrying a giant focusing lens. Sweeps the lane with a heavy beam, melts gates with a focused lance, and spins beams around itself — jump them. Shoot the lens.',
    hp: 14000, armor: 0.5, speed: 1.6, radius: 3.0, height: 14.0,
    threat: 0, weight: 0, minRound: 20, xp: 900, credits: 1400,
    targets: 'any', aggroRange: 80, preferredRange: 32,
    attack: { type: 'beam', damage: 40, range: 75, cooldown: 4.0, windup: 1.2, color: C.yellow },
    weakSpot: { part: 'core', mult: 2.5 },
    kit: {
      intro: 'THE LIGHT THAT BURNS',
      phases: [
        { at: 1, title: 'Lens charging' },
        { at: 0.62, title: 'Lens shroud broken — hit the lens', weak: 3.5, cd: 0.85, armor: 0.4 },
        { at: 0.3, title: 'Solar flare', weak: 4, cd: 0.7, onEnter: ['spin'] },
      ],
      moves: [
        { id: 'sweep', type: 'beam', ph: [0, 1, 2], cd: 10, tele: 1.4, range: 70, arc: 1.6, dur: 2.6, damage: 14, tick: 0.1, width: 1.3, gateMult: 1.5, lock: true },
        { id: 'lance', type: 'siege', ph: [0, 1, 2], cd: 13, tele: 2.6, damage: 380, splash: 3.5, gateMult: 1, visual: 'beam', lock: true },
        { id: 'spin', type: 'spin', ph: [2], cd: 14, tele: 1.5, count: 3, dur: 5, length: 22, turn: 1.1, damage: 26, tick: 0.15, lock: true },
        { id: 'flares', type: 'barrage', ph: [1, 2], cd: 10, tele: 1.6, count: 5, radius: 3.5, damage: 45, gap: 0.2, pick: 'any', visual: 'sky', color: C.yellow },
      ],
    },
  },

  // ================================================================== tier 3 (round 30)
  leviathan: {
    id: 'leviathan', name: 'Leviathan', role: 'Drone Carrier', boss: true, tier: 3, flying: true, hoverHeight: 18,
    desc: 'A flying aircraft carrier. Its armour is nearly impenetrable — wait for the hangar bays to open, then pour fire into the exposed reactor before the drones get you.',
    hp: 17000, armor: 0.7, speed: 1.6, radius: 6.0, height: 5.0,
    threat: 0, weight: 0, minRound: 30, xp: 1100, credits: 1800,
    targets: 'any', aggroRange: 100, preferredRange: 20,
    attack: { type: 'projectile', damage: 10, range: 70, cooldown: 2.2, windup: 0.4, burst: 8, burstGap: 0.08, projectileSpeed: 55, spread: 0.06, visual: 'bolt', color: C.orange },
    weakSpot: { part: 'core', mult: 4.0 }, weakGated: true,
    resist: { ballistic: 0.75 },
    kit: {
      intro: 'THE SKY IS ITS DECK',
      phases: [
        { at: 1, title: 'Launching the air wing' },
        { at: 0.6, title: 'Bomb racks armed', cd: 0.85 },
        { at: 0.3, title: 'All bays open — scramble everything', cd: 0.7, weak: 5, onEnter: ['bays'] },
      ],
      moves: [
        { id: 'bays', type: 'bays', ph: [0, 1, 2], cd: 15, tele: 1.2, dur: 7, summon: 'drone', count: 4, max: 10 },
        { id: 'kamis', type: 'summon', ph: [1, 2], cd: 14, summon: 'kamikaze', count: 4, max: 8, where: 'self' },
        { id: 'bombs', type: 'barrage', ph: [0, 1, 2], cd: 9, tele: 1.8, count: 6, radius: 5, damage: 60, gap: 0.2, pick: 'turret', visual: 'sky' },
        { id: 'carpet', type: 'strafe', ph: [1, 2], cd: 12, tele: 2.2, len: 50, width: 6, damage: 65, bombs: 10, speed: 16 },
      ],
    },
  },
  gatecrusher: {
    id: 'gatecrusher', name: 'Gatecrusher', role: 'Siege Ram', boss: true, tier: 3,
    desc: 'A tracked battering ram with a plough of layered armour. It charges gates down the lane — stay out of the marked path. Break the plough to expose the engine block.',
    hp: 19000, armor: 0.7, speed: 1.8, radius: 3.2, height: 5.5,
    threat: 0, weight: 0, minRound: 30, xp: 1100, credits: 1800,
    targets: 'gate', aggroRange: 30, preferredRange: 0,
    attack: { type: 'melee', damage: 160, range: 3.5, cooldown: 2.4, windup: 0.7, splashRadius: 4.5 },
    targetMult: { gate: 2, barricade: 3, turret: 2 },
    weakSpot: { part: 'core', mult: 1.2 },
    kit: {
      intro: 'NO GATE STANDS',
      phases: [
        { at: 1, title: 'Ramming speed', weak: 1.2 },
        { at: 0.62, title: 'Plough shattered — engine block exposed', armor: 0.45, weak: 3.5, cd: 0.85 },
        { at: 0.3, title: 'Overdrive', armor: 0.35, weak: 4, speed: 1.4, cd: 0.65 },
      ],
      moves: [
        { id: 'ram', type: 'charge', ph: [0, 1, 2], cd: 11, tele: 1.8, speed: 13, damage: 70, gateMult: 9, width: 6, dist: 40, lock: true },
        { id: 'rockets', type: 'barrage', ph: [0, 1, 2], cd: 9, tele: 1.6, count: 6, radius: 4, damage: 55, gap: 0.2, pick: 'turret', visual: 'rocket' },
        { id: 'exhaust', type: 'field', ph: [1, 2], cd: 11, tele: 1.2, count: 3, radius: 4.5, dur: 7, dps: 22, pick: 'self', color: C.orange },
        { id: 'quake', type: 'ring', ph: [2], cd: 9, tele: 1.1, radius: 16, speed: 13, width: 1.6, damage: 40, range: 14, lock: true },
      ],
    },
  },
  voltarch: {
    id: 'voltarch', name: 'Voltarch', role: 'Tesla Colossus', boss: true, tier: 3,
    desc: 'A storm god in a steel shell. Chains lightning through your towers, electrifies the ground in patches and overloads in a huge EMP. The chest capacitor is the weak spot.',
    hp: 16000, armor: 0.5, speed: 1.7, radius: 2.8, height: 11.0,
    threat: 0, weight: 0, minRound: 30, xp: 1100, credits: 1800,
    targets: 'any', aggroRange: 70, preferredRange: 24,
    attack: { type: 'arc', damage: 32, range: 40, jumps: 4, jumpRange: 10, cooldown: 2.2, windup: 0.5, color: 0x90c0ff },
    resist: { energy: 0.5 },
    weakSpot: { part: 'core', mult: 2.5 },
    kit: {
      intro: 'THE STORM WALKS',
      phases: [
        { at: 1, title: 'Capacitors charging' },
        { at: 0.6, title: 'Coils exposed — the ground is live', weak: 3.2, cd: 0.85, onEnter: ['grid'] },
        { at: 0.3, title: 'Overload', weak: 4, cd: 0.65, speed: 1.3, onEnter: ['overload'] },
      ],
      moves: [
        { id: 'grid', type: 'field', ph: [0, 1, 2], cd: 10, tele: 1.5, count: 5, radius: 4, dur: 6, dps: 26, pick: 'any', color: 0x90c0ff },
        { id: 'bolts', type: 'barrage', ph: [0, 1, 2], cd: 8, tele: 1.3, count: 4, radius: 3.5, damage: 50, gap: 0.2, pick: 'turret', visual: 'sky', color: 0x90c0ff },
        { id: 'overload', type: 'nova', ph: [1, 2], cd: 16, tele: 2.0, radius: 26, disable: 8, damage: 40, lock: true },
        { id: 'thunder', type: 'ring', ph: [0, 1, 2], cd: 9, tele: 1.2, radius: 16, speed: 13, width: 1.5, damage: 36, range: 14, lock: true, color: 0x90c0ff },
      ],
    },
  },

  // ================================================================== mini-bosses
  ripper: {
    id: 'ripper', name: 'Ripper', role: 'Mini-Boss', tier: 0,
    desc: 'Raptor-legged blade mech. Leaps onto you, dashes down the lane and spins its scythes. Its exposed spine core is the weak spot.',
    hp: 2600, armor: 0.3, speed: 4.2, radius: 1.1, height: 3.2,
    threat: 20, weight: 0.5, minRound: 14, miniBossRound: 8, xp: 160, credits: 180,
    targets: 'player', aggroRange: 60,
    attack: { type: 'melee', damage: 40, range: 2.4, cooldown: 1.0, windup: 0.35, lunge: true },
    leap: { range: 18, minRange: 5, cooldown: 7, time: 0.8, height: 4, damage: 45, splashRadius: 3 },
    weakSpot: { part: 'core', mult: 2.5 },
    kit: {
      intro: 'BLADES IN THE DUST',
      phases: [
        { at: 1, title: 'Hunting' },
        { at: 0.5, title: 'Blades red-hot', speed: 1.3, cd: 0.7, weak: 3 },
      ],
      moves: [
        { id: 'spin', type: 'slam', ph: [0, 1], cd: 7, tele: 0.9, radius: 5, damage: 45, at: 'self', range: 5, lock: true },
        { id: 'dash', type: 'charge', ph: [1], cd: 8, tele: 1.0, speed: 18, damage: 45, gateMult: 3, width: 3, dist: 24, lock: true },
      ],
    },
  },
  siren: {
    id: 'siren', name: 'Siren', role: 'Mini-Boss', tier: 0, flying: true, hoverHeight: 5,
    desc: 'A hovering signal jammer with a sonic horn. Hacks towers offline and blasts out sonic shockwaves you have to jump.',
    hp: 3800, armor: 0.25, speed: 2.6, radius: 1.4, height: 2.6,
    threat: 26, weight: 0.4, minRound: 20, miniBossRound: 13, xp: 220, credits: 240,
    targets: 'turret', aggroRange: 50, preferredRange: 16,
    attack: { type: 'projectile', damage: 10, range: 32, cooldown: 1.8, windup: 0.3, burst: 3, burstGap: 0.12, projectileSpeed: 44, spread: 0.03, visual: 'bolt', color: C.pink },
    jam: { radius: 12 },
    weakSpot: { part: 'core', mult: 2.5 },
    kit: {
      intro: 'SIGNAL LOST',
      phases: [
        { at: 1, title: 'Jamming all frequencies' },
        { at: 0.5, title: 'Feedback loop', cd: 0.7, weak: 3 },
      ],
      moves: [
        { id: 'hack', type: 'hack', ph: [0, 1], cd: 12, tele: 2.2, count: 2, radius: 30, disable: 8 },
        { id: 'scream', type: 'ring', ph: [0, 1], cd: 8, tele: 1.0, radius: 14, speed: 12, width: 1.4, damage: 26, range: 12, color: C.pink },
      ],
    },
  },
  crucible: {
    id: 'crucible', name: 'Crucible', role: 'Mini-Boss', tier: 0,
    desc: 'A walking smelter full of molten slag. Pours burning pools on the lane and slams the ground. The furnace door glows — shoot into it.',
    hp: 9000, armor: 0.55, speed: 1.8, radius: 2.0, height: 4.6,
    threat: 50, weight: 0.35, minRound: 30, miniBossRound: 23, xp: 480, credits: 500,
    targets: 'gate', aggroRange: 24, preferredRange: 0,
    attack: { type: 'flame', damage: 7, range: 9, arc: 0.7, tick: 0.15, duration: 2.2, cooldown: 3.0, windup: 0.6, color: C.orange, burnGround: { radius: 3, duration: 6, dps: 14 } },
    resist: { fire: 0 },
    weakSpot: { part: 'core', mult: 2.5 },
    kit: {
      intro: 'MOLTEN SLAG INBOUND',
      phases: [
        { at: 1, title: 'Furnace lit' },
        { at: 0.5, title: 'Meltdown', cd: 0.7, weak: 3.2, speed: 1.2 },
      ],
      moves: [
        { id: 'slag', type: 'field', ph: [0, 1], cd: 10, tele: 1.3, count: 3, radius: 3.5, dur: 7, dps: 20, pick: 'any', color: C.orange, fire: true },
        { id: 'slam', type: 'ring', ph: [0, 1], cd: 9, tele: 1.1, radius: 12, speed: 11, width: 1.4, damage: 34, range: 10, lock: true, color: C.orange },
        { id: 'spatter', type: 'barrage', ph: [1], cd: 9, tele: 1.4, count: 4, radius: 3.5, damage: 40, gap: 0.2, pick: 'turret', visual: 'sky', color: C.orange },
      ],
    },
  },
};

// tiers by round: 1 = rounds 10-19, 2 = 20-29, 3 = 30+ (titan / overseer keep their slots in the rotation)
export const BOSS_TIERS = {
  1: ['titan', 'citadel', 'broodmother', 'stormcrow'],
  2: ['overseer', 'earthshaker', 'override', 'heliostat'],
  3: ['leviathan', 'gatecrusher', 'voltarch'],
};

/**
 * Which bosses join boss round `round`. `used` = Set of ids already fought this run (no repeats while a tier
 * has fresh ones), rnd = () => [0,1). Final round of a 20+ round map, and any round >= 40: two bosses.
 */
export function bossesForRound(round, totalRounds, used = new Set(), rnd = Math.random) {
  const tier = round >= 30 ? 3 : round >= 20 ? 2 : 1;
  const pickFrom = (ids) => {
    const fresh = ids.filter((id) => !used.has(id));
    const pool = fresh.length ? fresh : ids;
    const id = pool[Math.floor(rnd() * pool.length) % pool.length];
    used.add(id);
    return id;
  };
  const out = [pickFrom(BOSS_TIERS[tier])];
  const double = round >= 40 || (round >= 20 && round === totalRounds);
  if (double) {
    // the partner comes from one tier below (or the same tier at tier 1), never the same boss
    const pool = [...BOSS_TIERS[Math.max(1, tier - 1)], ...(tier === 3 ? BOSS_TIERS[3] : [])].filter((id) => id !== out[0]);
    out.push(pickFrom(pool));
  }
  return out;
}
