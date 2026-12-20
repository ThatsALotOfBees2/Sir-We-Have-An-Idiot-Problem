// Weapon definitions. All numbers are gameplay-facing; tune here.
//
// slot:        'primary' | 'secondary' | 'support' (support = only from stratagem drops)
// damageType:  'ballistic' | 'explosive' | 'energy' | 'fire'
// fireMode:    'auto' | 'semi' | 'burst' | 'pump' | 'charge' | 'beam'
// fireRate:    shots per second (for 'charge', the max rate after a full charge)
// spread:      hip-fire cone half-angle in radians; adsSpread while aiming
// recoil:      camera kick per shot in radians {pitch, yaw (random +/-)}
// pellets:     rays per shot (shotguns)
// projectile:  null = hitscan, otherwise a projectile spec handled by Projectiles.js
// pierce:      number of extra enemies a hitscan ray passes through
// falloff:     [startMeters, endMeters, minMultiplier]
// silverCost:  price in the menu armory (0 + unlockedByDefault = starter)
// More guns (and the extra mechanics: burst, spin-up, beam, ricochet, status, homing...) live in data/armory.js.
import { ARMORY_WEAPONS, ARMORY_HANDLING } from './armory.js';

export const WEAPONS = {
  // ---------------------------------------------------------------- primaries
  ar_warden: {
    id: 'ar_warden', name: 'AR-7 Warden', slot: 'primary', class: 'Assault Rifle',
    desc: 'Reliable full-auto rifle. Good at everything, great at nothing.',
    silverCost: 0, unlockedByDefault: true,
    damageType: 'ballistic', fireMode: 'auto', damage: 24, headshotMult: 2.0,
    fireRate: 10, magSize: 32, reserveAmmo: 224, reloadTime: 2.1,
    spread: 0.022, adsSpread: 0.004, adsZoom: 1.35, adsTime: 0.18,
    recoil: { pitch: 0.011, yaw: 0.005 }, range: 140, pellets: 1, pierce: 0,
    falloff: [40, 110, 0.6], moveMult: 1.0, projectile: null, tracerColor: 0xffd27a,
  },
  smg_hornet: {
    id: 'smg_hornet', name: 'SMG-40 Hornet', slot: 'primary', class: 'Submachine Gun',
    desc: 'Blistering fire rate and fast handling. Falls off hard at range.',
    silverCost: 600, unlockedByDefault: false,
    damageType: 'ballistic', fireMode: 'auto', damage: 15, headshotMult: 1.8,
    fireRate: 16, magSize: 45, reserveAmmo: 360, reloadTime: 1.7,
    spread: 0.03, adsSpread: 0.012, adsZoom: 1.2, adsTime: 0.12,
    recoil: { pitch: 0.008, yaw: 0.007 }, range: 90, pellets: 1, pierce: 0,
    falloff: [15, 45, 0.45], moveMult: 1.08, projectile: null, tracerColor: 0xffe39a,
  },
  sg_breaker: {
    id: 'sg_breaker', name: 'SG-12 Breaker', slot: 'primary', class: 'Shotgun',
    desc: 'Pump-action. Ten pellets of bad news for anything up close.',
    silverCost: 800, unlockedByDefault: false,
    damageType: 'ballistic', fireMode: 'pump', damage: 16, headshotMult: 1.5,
    fireRate: 1.4, magSize: 8, reserveAmmo: 56, reloadTime: 0.55, reloadPerShell: true,
    spread: 0.075, adsSpread: 0.055, adsZoom: 1.15, adsTime: 0.16,
    recoil: { pitch: 0.05, yaw: 0.012 }, range: 60, pellets: 10, pierce: 0,
    falloff: [8, 28, 0.25], moveMult: 0.98, projectile: null, tracerColor: 0xffc070,
  },
  dmr_longbow: {
    id: 'dmr_longbow', name: 'DMR-3 Longbow', slot: 'primary', class: 'Marksman Rifle',
    desc: 'Semi-auto precision rifle. Pierces one target. Headshots shred.',
    silverCost: 1000, unlockedByDefault: false,
    damageType: 'ballistic', fireMode: 'semi', damage: 85, headshotMult: 2.5,
    fireRate: 3.5, magSize: 12, reserveAmmo: 96, reloadTime: 2.4,
    spread: 0.012, adsSpread: 0.0008, adsZoom: 2.6, adsTime: 0.24, scope: true,
    recoil: { pitch: 0.035, yaw: 0.006 }, range: 220, pellets: 1, pierce: 1,
    falloff: [120, 220, 0.8], moveMult: 0.95, projectile: null, tracerColor: 0xbfe4ff,
  },
  lmg_bulwark: {
    id: 'lmg_bulwark', name: 'LMG-90 Bulwark', slot: 'primary', class: 'Light Machine Gun',
    desc: 'Huge belt, heavy rounds, slow reload. Hold the line.',
    silverCost: 1500, unlockedByDefault: false,
    damageType: 'ballistic', fireMode: 'auto', damage: 30, headshotMult: 1.7,
    fireRate: 11, magSize: 100, reserveAmmo: 400, reloadTime: 4.2,
    spread: 0.035, adsSpread: 0.009, adsZoom: 1.3, adsTime: 0.3,
    recoil: { pitch: 0.013, yaw: 0.008 }, range: 150, pellets: 1, pierce: 0, armorPierce: 0.15,
    falloff: [50, 130, 0.65], moveMult: 0.86, projectile: null, tracerColor: 0xffb35a,
  },
  plasma_ember: {
    id: 'plasma_ember', name: 'PX-2 Ember', slot: 'primary', class: 'Plasma Rifle',
    desc: 'Fires bolts of superheated plasma that splash and ignore armor.',
    silverCost: 2200, unlockedByDefault: false,
    damageType: 'energy', fireMode: 'auto', damage: 34, headshotMult: 1.5,
    fireRate: 6, magSize: 24, reserveAmmo: 168, reloadTime: 2.3,
    spread: 0.012, adsSpread: 0.004, adsZoom: 1.3, adsTime: 0.2,
    recoil: { pitch: 0.016, yaw: 0.004 }, range: 120, pellets: 1, pierce: 0,
    falloff: [999, 999, 1], moveMult: 0.97, tracerColor: 0x66f0ff,
    projectile: { visual: 'plasma', speed: 85, gravity: 0, radius: 0.12, splashRadius: 1.8, splashDamage: 16, color: 0x48e6ff, life: 2.5 },
  },
  arc_tesla: {
    id: 'arc_tesla', name: 'ARC-5 Stormcaller', slot: 'primary', class: 'Arc Thrower',
    desc: 'Lightning that chains between up to 4 robots. Robots hate electricity.',
    silverCost: 2600, unlockedByDefault: false,
    damageType: 'energy', fireMode: 'charge', chargeTime: 0.35, damage: 70, headshotMult: 1.0,
    fireRate: 2.2, magSize: 0, reserveAmmo: 0, heatPerShot: 0.18, coolRate: 0.35, reloadTime: 0,
    spread: 0.0, adsSpread: 0.0, adsZoom: 1.15, adsTime: 0.2,
    recoil: { pitch: 0.02, yaw: 0.01 }, range: 35, pellets: 1, pierce: 0, chain: { count: 4, radius: 9, falloff: 0.75 },
    falloff: [999, 999, 1], moveMult: 0.95, projectile: null, tracerColor: 0x9fd8ff, usesHeat: true,
  },
  gl_thumper: {
    id: 'gl_thumper', name: 'GL-6 Thumper', slot: 'primary', class: 'Grenade Launcher',
    desc: 'Six-round drum of arcing grenades. Great for crowds and armor.',
    silverCost: 2000, unlockedByDefault: false,
    damageType: 'explosive', fireMode: 'semi', damage: 30, headshotMult: 1.0,
    fireRate: 1.6, magSize: 6, reserveAmmo: 36, reloadTime: 3.2,
    spread: 0.006, adsSpread: 0.003, adsZoom: 1.2, adsTime: 0.22,
    recoil: { pitch: 0.06, yaw: 0.01 }, range: 100, pellets: 1, pierce: 0,
    falloff: [999, 999, 1], moveMult: 0.93, tracerColor: 0xffa040,
    projectile: { visual: 'grenade', speed: 38, gravity: 14, radius: 0.1, splashRadius: 5, splashDamage: 140, color: 0x556b2f, life: 5, bounce: false },
  },
  rail_lance: {
    id: 'rail_lance', name: 'RG-1 Lance', slot: 'primary', class: 'Railgun',
    desc: 'Charge-up rail slug that punches through every robot in a line.',
    silverCost: 3500, unlockedByDefault: false,
    damageType: 'energy', fireMode: 'charge', chargeTime: 0.9, damage: 320, headshotMult: 2.0,
    fireRate: 1.0, magSize: 5, reserveAmmo: 30, reloadTime: 2.8,
    spread: 0.0, adsSpread: 0.0, adsZoom: 2.2, adsTime: 0.25, scope: true,
    recoil: { pitch: 0.09, yaw: 0.01 }, range: 300, pellets: 1, pierce: 99, armorPierce: 1.0,
    falloff: [999, 999, 1], moveMult: 0.9, projectile: null, tracerColor: 0x7ab8ff,
  },

  // -------------------------------------------------------------- secondaries
  p_sidekick: {
    id: 'p_sidekick', name: 'P-9 Sidekick', slot: 'secondary', class: 'Pistol',
    desc: 'Standard-issue sidearm. Quick to draw, quicker to run dry.',
    silverCost: 0, unlockedByDefault: true,
    damageType: 'ballistic', fireMode: 'semi', damage: 32, headshotMult: 2.2,
    fireRate: 7, magSize: 15, reserveAmmo: 120, reloadTime: 1.3,
    spread: 0.018, adsSpread: 0.005, adsZoom: 1.2, adsTime: 0.1,
    recoil: { pitch: 0.018, yaw: 0.006 }, range: 90, pellets: 1, pierce: 0,
    falloff: [25, 70, 0.6], moveMult: 1.05, projectile: null, tracerColor: 0xffe0a0,
  },
  rv_magnum: {
    id: 'rv_magnum', name: 'R-44 Verdict', slot: 'secondary', class: 'Revolver',
    desc: 'Six heavy rounds. Each one is a closing argument.',
    silverCost: 500, unlockedByDefault: false,
    damageType: 'ballistic', fireMode: 'semi', damage: 95, headshotMult: 2.3,
    fireRate: 2.2, magSize: 6, reserveAmmo: 48, reloadTime: 2.2,
    spread: 0.014, adsSpread: 0.002, adsZoom: 1.3, adsTime: 0.14,
    recoil: { pitch: 0.06, yaw: 0.012 }, range: 110, pellets: 1, pierce: 1, armorPierce: 0.3,
    falloff: [40, 100, 0.7], moveMult: 1.03, projectile: null, tracerColor: 0xffd090,
  },
  mp_stinger: {
    id: 'mp_stinger', name: 'MP-7 Stinger', slot: 'secondary', class: 'Machine Pistol',
    desc: 'Full-auto pistol. Spray and pray, but mostly spray.',
    silverCost: 700, unlockedByDefault: false,
    damageType: 'ballistic', fireMode: 'auto', damage: 13, headshotMult: 1.8,
    fireRate: 18, magSize: 30, reserveAmmo: 240, reloadTime: 1.5,
    spread: 0.04, adsSpread: 0.018, adsZoom: 1.15, adsTime: 0.1,
    recoil: { pitch: 0.007, yaw: 0.009 }, range: 70, pellets: 1, pierce: 0,
    falloff: [12, 40, 0.4], moveMult: 1.06, projectile: null, tracerColor: 0xffe8b0,
  },
  sg_sawedoff: {
    id: 'sg_sawedoff', name: 'SO-2 Hacksaw', slot: 'secondary', class: 'Sawed-Off',
    desc: 'Double barrel, two shots, devastating at arm\'s length.',
    silverCost: 900, unlockedByDefault: false,
    damageType: 'ballistic', fireMode: 'semi', damage: 22, headshotMult: 1.4,
    fireRate: 4, magSize: 2, reserveAmmo: 40, reloadTime: 1.6,
    spread: 0.1, adsSpread: 0.08, adsZoom: 1.1, adsTime: 0.1,
    recoil: { pitch: 0.08, yaw: 0.02 }, range: 40, pellets: 12, pierce: 0,
    falloff: [5, 18, 0.2], moveMult: 1.04, projectile: null, tracerColor: 0xffc070,
  },

  // --------------------------------------------------- support (stratagem only)
  rl_hammer: {
    id: 'rl_hammer', name: 'RL-8 Hammer', slot: 'support', class: 'Rocket Launcher',
    desc: 'Dropped by the Heavy Launcher stratagem. Tank problem? Tank solved.',
    silverCost: 0, unlockedByDefault: true, purchasable: false,
    damageType: 'explosive', fireMode: 'semi', damage: 450, headshotMult: 1.0,
    fireRate: 0.8, magSize: 1, reserveAmmo: 7, reloadTime: 2.6,
    spread: 0.004, adsSpread: 0.001, adsZoom: 1.5, adsTime: 0.3,
    recoil: { pitch: 0.08, yaw: 0.01 }, range: 200, pellets: 1, pierce: 0, armorPierce: 1.0,
    falloff: [999, 999, 1], moveMult: 0.85, tracerColor: 0xff8030,
    projectile: { visual: 'rocket', speed: 60, gravity: 0, radius: 0.15, splashRadius: 6, splashDamage: 260, color: 0xff7a20, life: 4 },
  },
};

// ---------------------------------------------------------------- handling / viewmodel animation tuning
// anim:            viewmodel pose class ('rifle' | 'pistol' | 'shotgun' | 'heavy' | 'launcher', see models/weapons/anim.js)
// weight:          inertia / sway mass (1 = rifle); heavier guns lag and settle slower
// sprintOutTime:   s from the end of a sprint until the gun can fire (tacSprintOutTime after a tactical sprint)
// drawTime / holsterTime: weapon switch timings; inspectTime: length of the F inspect flourish
// reloadTimeTactical (optional on the weapon itself): reload with rounds left (no bolt); default reloadTime * 0.84
const HANDLING = {
  ar_warden: { anim: 'rifle', weight: 1.0, sprintOutTime: 0.2, tacSprintOutTime: 0.36, drawTime: 0.42, holsterTime: 0.2, inspectTime: 3.0 },
  smg_hornet: { anim: 'rifle', weight: 0.8, sprintOutTime: 0.15, tacSprintOutTime: 0.3, drawTime: 0.36, holsterTime: 0.18, inspectTime: 2.8 },
  sg_breaker: { anim: 'shotgun', weight: 1.15, sprintOutTime: 0.22, tacSprintOutTime: 0.4, drawTime: 0.45, holsterTime: 0.22, inspectTime: 3.0 },
  dmr_longbow: { anim: 'rifle', weight: 1.15, sprintOutTime: 0.24, tacSprintOutTime: 0.42, drawTime: 0.48, holsterTime: 0.22, inspectTime: 3.0 },
  lmg_bulwark: { anim: 'heavy', weight: 1.55, sprintOutTime: 0.32, tacSprintOutTime: 0.5, drawTime: 0.62, holsterTime: 0.28, inspectTime: 3.2 },
  plasma_ember: { anim: 'rifle', weight: 1.05, sprintOutTime: 0.2, tacSprintOutTime: 0.38, drawTime: 0.44, holsterTime: 0.2, inspectTime: 3.0 },
  arc_tesla: { anim: 'rifle', weight: 1.1, sprintOutTime: 0.22, tacSprintOutTime: 0.4, drawTime: 0.46, holsterTime: 0.22, inspectTime: 3.0 },
  gl_thumper: { anim: 'heavy', weight: 1.35, sprintOutTime: 0.28, tacSprintOutTime: 0.46, drawTime: 0.55, holsterTime: 0.25, inspectTime: 3.0 },
  rail_lance: { anim: 'rifle', weight: 1.25, sprintOutTime: 0.26, tacSprintOutTime: 0.44, drawTime: 0.5, holsterTime: 0.24, inspectTime: 3.0 },
  p_sidekick: { anim: 'pistol', weight: 0.55, sprintOutTime: 0.12, tacSprintOutTime: 0.26, drawTime: 0.3, holsterTime: 0.15, inspectTime: 2.4 },
  rv_magnum: { anim: 'pistol', weight: 0.7, sprintOutTime: 0.14, tacSprintOutTime: 0.28, drawTime: 0.34, holsterTime: 0.16, inspectTime: 2.4 },
  mp_stinger: { anim: 'pistol', weight: 0.6, sprintOutTime: 0.13, tacSprintOutTime: 0.27, drawTime: 0.32, holsterTime: 0.15, inspectTime: 2.4 },
  sg_sawedoff: { anim: 'shotgun', weight: 0.85, sprintOutTime: 0.15, tacSprintOutTime: 0.3, drawTime: 0.36, holsterTime: 0.17, inspectTime: 2.6 },
  rl_hammer: { anim: 'launcher', weight: 1.7, sprintOutTime: 0.34, tacSprintOutTime: 0.52, drawTime: 0.7, holsterTime: 0.3, inspectTime: 2.8 },
};
// expansion guns slot in by class (support weapons stay last)
{
  const support = Object.entries(WEAPONS).filter(([, w]) => w.slot === 'support');
  for (const [id] of support) delete WEAPONS[id];
  Object.assign(WEAPONS, ARMORY_WEAPONS, Object.fromEntries(support));
  Object.assign(HANDLING, ARMORY_HANDLING);
}
for (const [id, h] of Object.entries(HANDLING)) if (WEAPONS[id]) WEAPONS[id].handling = { ...h, ...(WEAPONS[id].handling || {}) };

export const THROWABLE = {
  id: 'frag', name: 'Frag Grenade', maxCount: 4, startCount: 3, fuse: 2.2, throwSpeed: 20,
  splashRadius: 7, damage: 220, damageType: 'explosive',
};

export const PRIMARY_IDS = Object.values(WEAPONS).filter((w) => w.slot === 'primary').map((w) => w.id);
export const SECONDARY_IDS = Object.values(WEAPONS).filter((w) => w.slot === 'secondary').map((w) => w.id);
