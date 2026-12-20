// Robot roster. Robots walk the map path from the spawn towards the base,
// stopping to attack the first standing gate (or anything friendly in reach).
//
// hp/armor:   armor is a 0..1 damage reduction vs 'ballistic' only; explosive
//             and energy ignore armor except where `resist` overrides.
// speed:      m/s walking speed.  radius/height: physical size (metres) used
//             for separation and hitboxes; models are built to match.
// threat:     cost in the wave budget. weight: relative pick chance once
//             minRound is reached. maxAlive: cap simultaneously alive.
// attack.type 'melee' | 'projectile' | 'hitscan' | 'beam' | 'explode' | 'mortar' | 'heal' | 'none'
// targets:    which friendly things it prefers: 'gate' (walk to gate), 'player',
//             'any' (nearest of player/turret/gate in aggroRange).
// flying:     hovers at `hoverHeight`, ignores gates and barricades.

import { ENEMIES_EXPANSION } from './enemiesExpansion.js';
import { ENEMIES_BOSSES } from './bosses.js';

export const ENEMIES = {
  scrapper: {
    id: 'scrapper', name: 'Scrapper', role: 'Grunt',
    desc: 'Cheap, rusty and numerous. Claws at whatever is in front of it.',
    hp: 110, armor: 0, speed: 3.4, radius: 0.5, height: 1.8,
    threat: 1, weight: 10, minRound: 1, xp: 4, credits: 6,
    targets: 'gate', aggroRange: 9,
    attack: { type: 'melee', damage: 14, range: 1.6, cooldown: 1.1, windup: 0.35 },
  },
  skitter: {
    id: 'skitter', name: 'Skitter', role: 'Runner',
    desc: 'Four-legged sprinter that hunts players. Fragile but fast.',
    hp: 60, armor: 0, speed: 8.0, radius: 0.45, height: 0.9,
    threat: 1, weight: 6, minRound: 2, xp: 4, credits: 6,
    targets: 'player', aggroRange: 60,
    attack: { type: 'melee', damage: 9, range: 1.3, cooldown: 0.6, windup: 0.15, lunge: true },
  },
  ranger: {
    id: 'ranger', name: 'Ranger', role: 'Rifleman',
    desc: 'Keeps its distance and fires energy bolts. Prioritises you.',
    hp: 140, armor: 0.1, speed: 3.0, radius: 0.5, height: 1.9,
    threat: 2, weight: 7, minRound: 3, xp: 7, credits: 10,
    targets: 'any', aggroRange: 34, preferredRange: 20,
    attack: { type: 'projectile', damage: 10, range: 34, cooldown: 1.6, windup: 0.4, burst: 3, burstGap: 0.13, projectileSpeed: 42, spread: 0.03, visual: 'bolt', color: 0xff3040 },
  },
  bomber: {
    id: 'bomber', name: 'Boomer', role: 'Suicide',
    desc: 'A rolling bomb with a single-track mind. Shoot it early.',
    hp: 80, armor: 0, speed: 6.2, radius: 0.6, height: 1.1,
    threat: 2, weight: 4, minRound: 4, xp: 6, credits: 8, maxAlive: 6,
    targets: 'any', aggroRange: 30,
    attack: { type: 'explode', damage: 180, range: 2.2, splashRadius: 5.5, windup: 0.6 },
    deathExplosion: { damage: 90, radius: 4.5 },
  },
  shieldbearer: {
    id: 'shieldbearer', name: 'Bulwark', role: 'Shield',
    desc: 'Carries a riot plate that soaks frontal fire. Flank it or blow it up.',
    hp: 260, armor: 0.2, speed: 2.6, radius: 0.65, height: 2.0,
    threat: 3, weight: 4, minRound: 6, xp: 12, credits: 16,
    targets: 'gate', aggroRange: 8,
    attack: { type: 'melee', damage: 28, range: 1.9, cooldown: 1.5, windup: 0.5 },
    shield: { hp: 600, arc: 1.4, regenDelay: 6, regenRate: 60 },
  },
  gunner: {
    id: 'gunner', name: 'Hailstorm', role: 'Heavy Gunner',
    desc: 'A minigun on legs. Spins up, then saturates the area.',
    hp: 380, armor: 0.35, speed: 2.2, radius: 0.75, height: 2.2,
    threat: 5, weight: 4, minRound: 7, xp: 18, credits: 22,
    targets: 'any', aggroRange: 32, preferredRange: 18,
    attack: { type: 'projectile', damage: 6, range: 32, cooldown: 3.2, windup: 1.0, burst: 18, burstGap: 0.07, projectileSpeed: 55, spread: 0.07, visual: 'bolt', color: 0xffa020 },
  },
  sniper: {
    id: 'sniper', name: 'Longshot', role: 'Sniper',
    desc: 'Paints you with a red laser for 2 seconds, then fires. Break line of sight.',
    hp: 120, armor: 0, speed: 2.6, radius: 0.45, height: 2.1,
    threat: 4, weight: 3, minRound: 8, xp: 16, credits: 20, maxAlive: 3,
    targets: 'player', aggroRange: 80, preferredRange: 50,
    attack: { type: 'beam', damage: 55, range: 80, cooldown: 4.5, windup: 2.0, color: 0xff2020 },
  },
  mender: {
    id: 'mender', name: 'Mender', role: 'Support',
    desc: 'Hovering repair unit. Heals nearby robots. Kill it first.',
    hp: 150, armor: 0, speed: 3.0, radius: 0.5, height: 1.0, flying: true, hoverHeight: 3.2,
    threat: 4, weight: 3, minRound: 9, xp: 15, credits: 18, maxAlive: 3,
    targets: 'none', aggroRange: 0, followsPack: true,
    attack: { type: 'heal', heal: 35, range: 9, cooldown: 1.0, windup: 0.2, maxTargets: 3 },
  },
  drone: {
    id: 'drone', name: 'Wasp Drone', role: 'Flyer',
    desc: 'Flies over gates to harass you directly. Low HP, annoying aim.',
    hp: 70, armor: 0, speed: 6.5, radius: 0.45, height: 0.6, flying: true, hoverHeight: 6,
    threat: 2, weight: 5, minRound: 10, xp: 7, credits: 10, maxAlive: 10,
    targets: 'player', aggroRange: 120, preferredRange: 12,
    attack: { type: 'projectile', damage: 7, range: 26, cooldown: 1.2, windup: 0.25, burst: 2, burstGap: 0.12, projectileSpeed: 38, spread: 0.04, visual: 'bolt', color: 0xffe030 },
  },
  brute: {
    id: 'brute', name: 'Crusher', role: 'Brute',
    desc: 'Massive hydraulic fists. Ground-slams everything around it.',
    hp: 900, armor: 0.45, speed: 2.4, radius: 1.0, height: 3.0,
    threat: 8, weight: 3, minRound: 11, xp: 35, credits: 40,
    targets: 'gate', aggroRange: 10,
    attack: { type: 'melee', damage: 75, range: 2.8, cooldown: 2.4, windup: 0.8, splashRadius: 4.0 },
  },
  stalker: {
    id: 'stalker', name: 'Phantom', role: 'Assassin',
    desc: 'Optical camouflage. Only visible up close or when hit.',
    hp: 200, armor: 0, speed: 6.0, radius: 0.5, height: 2.0,
    threat: 5, weight: 3, minRound: 13, xp: 20, credits: 24, maxAlive: 4,
    targets: 'player', aggroRange: 70, cloak: { revealRange: 7, revealOnHit: 1.5 },
    attack: { type: 'melee', damage: 32, range: 1.8, cooldown: 1.0, windup: 0.25, lunge: true },
  },
  howler: {
    id: 'howler', name: 'Howler', role: 'Artillery',
    desc: 'Long-legged mortar walker. Shells gates and turrets from far away.',
    hp: 600, armor: 0.3, speed: 2.0, radius: 1.1, height: 3.6,
    threat: 9, weight: 2, minRound: 14, xp: 40, credits: 45, maxAlive: 3,
    targets: 'gate', aggroRange: 70, preferredRange: 45,
    attack: { type: 'mortar', damage: 80, range: 70, minRange: 10, cooldown: 4.0, windup: 0.9, splashRadius: 5, projectileSpeed: 30, visual: 'mortar', color: 0xff6a20 },
  },
  tank: {
    id: 'tank', name: 'Juggernaut', role: 'Tank',
    desc: 'Treaded siege tank with a cannon. Shrugs off bullets; use explosives.',
    hp: 2200, armor: 0.75, speed: 1.8, radius: 2.0, height: 2.6,
    threat: 16, weight: 2, minRound: 15, xp: 80, credits: 90, maxAlive: 3,
    targets: 'any', aggroRange: 50, preferredRange: 28,
    attack: { type: 'projectile', damage: 120, range: 50, cooldown: 4.5, windup: 1.2, burst: 1, projectileSpeed: 48, spread: 0.01, visual: 'shell', color: 0xffc050, splashRadius: 4.5 },
    weakSpot: { part: 'rear', mult: 2.0 },
  },
  titan: {
    id: 'titan', name: 'Titan', role: 'Boss',
    desc: 'Twelve-metre war mech. Missile pods, plasma cannon, stomp. Shoot the glowing core.',
    hp: 12000, armor: 0.55, speed: 1.6, radius: 3.0, height: 9.0, boss: true,
    escortHover: 2.1, // menders tuck in between the legs, under the pelvis (hips at ±1.3 m, pelvis hitbox bottom ≈3.2 m)
    threat: 0, weight: 0, minRound: 10, xp: 400, credits: 500,
    targets: 'any', aggroRange: 60, preferredRange: 30,
    attack: { type: 'projectile', damage: 40, range: 60, cooldown: 2.0, windup: 0.6, burst: 8, burstGap: 0.12, projectileSpeed: 35, spread: 0.08, visual: 'rocket', color: 0xff7030, splashRadius: 3.5 },
    secondary: { type: 'melee', damage: 120, range: 6, cooldown: 6, windup: 1.2, splashRadius: 8 },
    weakSpot: { part: 'core', mult: 3.0 },
  },
  overseer: {
    id: 'overseer', name: 'Overseer', role: 'Boss',
    desc: 'Flying command ship. Deploys drones and sweeps the ground with a beam.',
    hp: 9000, armor: 0.3, speed: 2.4, radius: 3.5, height: 2.5, flying: true, hoverHeight: 14, boss: true,
    threat: 0, weight: 0, minRound: 20, xp: 450, credits: 550,
    targets: 'any', aggroRange: 80, preferredRange: 25,
    attack: { type: 'beam', damage: 60, range: 80, cooldown: 5.0, windup: 1.5, color: 0xff3060, sweep: true },
    summon: { type: 'drone', count: 3, cooldown: 12 },
    weakSpot: { part: 'core', mult: 2.5 },
  },
};

// expansion roster (data/enemiesExpansion.js) appended after the originals: co-op type indices stay stable
Object.assign(ENEMIES, ENEMIES_EXPANSION);
// boss expansion (data/bosses.js) after that: set-piece bosses, mini-bosses and their summoned parts
Object.assign(ENEMIES, ENEMIES_BOSSES);

export const ENEMY_IDS = Object.keys(ENEMIES);
export const REGULAR_ENEMY_IDS = ENEMY_IDS.filter((id) => !ENEMIES[id].boss && !ENEMIES[id].summonOnly);
export const BOSS_IDS = ENEMY_IDS.filter((id) => ENEMIES[id].boss);
