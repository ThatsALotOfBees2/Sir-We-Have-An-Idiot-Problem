// Armory expansion: 40 more player guns (merged into WEAPONS by data/weapons.js).
// Same fields as data/weapons.js, plus the mechanics WeaponSystem understands:
//
// burst:        { count, interval }  fireMode 'burst' (fireRate = bursts per second)
// spinUp:       seconds from rest to full fire rate (auto); fires once spin >= spinMin (default 0.35);
//               rate scales 30%..100% with spin. spinDown: seconds to wind down.
// action:       'bolt'  manual bolt cycled after each shot (viewmodel + 'bolt_cycle' foley)
// ricochet:     n bounces off world geometry; each bounce bends toward the nearest robot in a 26 deg cone (x0.85 dmg)
// fireMode 'beam': continuous hitscan, fireRate = damage ticks per second, ammo/heat per tick;
//               beam: { color, width } visual.
// status:       { kind: 'burn', dps, dur } damage over time (type 'fire') | { kind: 'slow', amount, dur }
// chargeRelease 'partial' (charge guns): fires on release once charge >= minCharge; damage x charge
// chargeSound:  sound played when a charge starts
// projectile extras (Projectiles.js): stick (fuse s, sticks to robots/world), cluster {count, damage, radius},
//               proximity (m, detonates next to a robot), homing { turn rad/s, cone rad, range m, hip (lock without ADS) }
// sound / soundPitch / soundVol: fire sound id (existing ids reused; see core/audio/sfx.js) and playback tweaks
// traits:       short tags shown in the armory
//
// Balance: HARD difficulty (robots x1.5 HP, +8%/round). Cheap guns are side-grades of the starters; endgame guns
// (5000+ silver) trade handling, ammo economy or ramp time for raw output.

const BAL = 'ballistic', NRG = 'energy', EXP = 'explosive', FIRE = 'fire';
const W = (o) => ({ headshotMult: 2.0, pellets: 1, pierce: 0, moveMult: 1, projectile: null, falloff: [999, 999, 1], unlockedByDefault: false, ...o });

export const ARMORY_WEAPONS = {
  // ================================================================ carbines / assault / battle rifles
  cb_scout: W({
    id: 'cb_scout', name: 'CB-1 Scout', slot: 'primary', class: 'Carbine', silverCost: 300,
    desc: 'Short, light, forgiving. Iron sights and a fast draw. The rifle you give the new guy.',
    damageType: BAL, fireMode: 'auto', damage: 20, fireRate: 11, magSize: 30, reserveAmmo: 240, reloadTime: 1.8,
    spread: 0.024, adsSpread: 0.005, adsZoom: 1.25, adsTime: 0.14, recoil: { pitch: 0.009, yaw: 0.005 }, range: 120,
    falloff: [30, 90, 0.55], moveMult: 1.04, tracerColor: 0xffd27a, sound: 'rifle', soundPitch: 1.08, traits: ['Fast handling'],
  }),
  ar_kestrel: W({
    id: 'ar_kestrel', name: 'AR-2 Kestrel', slot: 'primary', class: 'Assault Rifle', silverCost: 900,
    desc: 'Three-round burst with a tight group. Pull, pause, pull. Rewards discipline.',
    damageType: BAL, fireMode: 'burst', burst: { count: 3, interval: 0.06 }, damage: 30, fireRate: 3.2, magSize: 30, reserveAmmo: 240, reloadTime: 2.1,
    spread: 0.016, adsSpread: 0.002, adsZoom: 1.4, adsTime: 0.18, recoil: { pitch: 0.008, yaw: 0.003 }, range: 150,
    falloff: [50, 120, 0.65], tracerColor: 0xffd27a, sound: 'rifle', soundPitch: 1.02, traits: ['3-round burst'],
  }),
  br_sentinel: W({
    id: 'br_sentinel', name: 'BR-4 Sentinel', slot: 'primary', class: 'Battle Rifle', silverCost: 1100,
    desc: 'Semi-auto full-power rifle with a prism sight. Punches through the first robot into the second.',
    damageType: BAL, fireMode: 'semi', damage: 58, headshotMult: 2.2, fireRate: 5.5, magSize: 20, reserveAmmo: 160, reloadTime: 2.4,
    spread: 0.015, adsSpread: 0.0015, adsZoom: 1.8, adsTime: 0.22, recoil: { pitch: 0.026, yaw: 0.006 }, range: 190, pierce: 1, armorPierce: 0.2,
    falloff: [80, 170, 0.75], moveMult: 0.97, tracerColor: 0xffd090, sound: 'dmr', soundPitch: 1.06, traits: ['Pierce 1', 'Armor pierce 20%'],
  }),
  cb_jackal: W({
    id: 'cb_jackal', name: 'CB-5 Jackal', slot: 'primary', class: 'Carbine', silverCost: 1300,
    desc: 'Two-round burst carbine with a skeleton stock. Snappy, light, mean.',
    damageType: BAL, fireMode: 'burst', burst: { count: 2, interval: 0.055 }, damage: 28, fireRate: 5, magSize: 32, reserveAmmo: 256, reloadTime: 1.9,
    spread: 0.02, adsSpread: 0.004, adsZoom: 1.3, adsTime: 0.13, recoil: { pitch: 0.011, yaw: 0.005 }, range: 130,
    falloff: [35, 100, 0.6], moveMult: 1.06, tracerColor: 0xffe09a, sound: 'rifle', soundPitch: 1.14, traits: ['2-round burst', 'Fast handling'],
  }),
  ar_mantis: W({
    id: 'ar_mantis', name: 'AR-9 Mantis', slot: 'primary', class: 'Assault Rifle', silverCost: 1400,
    desc: 'Bullpup rifle: full-length barrel, compact body, forty rounds. Reloads are awkward. Worth it.',
    damageType: BAL, fireMode: 'auto', damage: 22, fireRate: 13, magSize: 40, reserveAmmo: 320, reloadTime: 2.6,
    spread: 0.02, adsSpread: 0.0035, adsZoom: 1.4, adsTime: 0.19, recoil: { pitch: 0.009, yaw: 0.006 }, range: 150,
    falloff: [45, 120, 0.62], tracerColor: 0xffd27a, sound: 'rifle', soundPitch: 1.05, traits: ['Bullpup', 'High capacity'],
  }),
  ar_vanguard: W({
    id: 'ar_vanguard', name: 'AR-11 Vanguard', slot: 'primary', class: 'Assault Rifle', silverCost: 2400,
    desc: 'Heavy-calibre automatic. Slower cyclic, harder kick, and it chews through plating.',
    damageType: BAL, fireMode: 'auto', damage: 34, headshotMult: 2.1, fireRate: 8.5, magSize: 25, reserveAmmo: 200, reloadTime: 2.3,
    spread: 0.022, adsSpread: 0.004, adsZoom: 1.4, adsTime: 0.2, recoil: { pitch: 0.016, yaw: 0.007 }, range: 160, armorPierce: 0.25,
    falloff: [50, 130, 0.65], moveMult: 0.97, tracerColor: 0xffc070, sound: 'rifle', soundPitch: 0.86, traits: ['Armor pierce 25%'],
  }),
  ar_rebound: W({
    id: 'ar_rebound', name: 'AR-6 Rebound', slot: 'primary', class: 'Assault Rifle', silverCost: 2800,
    desc: 'Hardened smart rounds ricochet off walls and bend toward the nearest robot. Shoot the canyon, hit the robot.',
    damageType: BAL, fireMode: 'auto', damage: 26, fireRate: 9.5, magSize: 30, reserveAmmo: 240, reloadTime: 2.2,
    spread: 0.02, adsSpread: 0.004, adsZoom: 1.35, adsTime: 0.18, recoil: { pitch: 0.011, yaw: 0.005 }, range: 140, ricochet: 2,
    falloff: [45, 120, 0.65], tracerColor: 0xb0ffd0, tracerChance: 0.9, sound: 'rifle', soundPitch: 0.95, traits: ['Ricochet x2', 'Bounce tracking'],
  }),
  br_tempest: W({
    id: 'br_tempest', name: 'BR-21 Tempest', slot: 'primary', class: 'Battle Rifle', silverCost: 3200,
    desc: 'Full-auto battle rifle. Every round hits like a marksman shot, if you can hold it down.',
    damageType: BAL, fireMode: 'auto', damage: 44, headshotMult: 2.1, fireRate: 7.5, magSize: 20, reserveAmmo: 180, reloadTime: 2.5,
    spread: 0.024, adsSpread: 0.005, adsZoom: 1.45, adsTime: 0.23, recoil: { pitch: 0.022, yaw: 0.009 }, range: 170, armorPierce: 0.3,
    falloff: [60, 150, 0.7], moveMult: 0.95, tracerColor: 0xffb35a, sound: 'dmr', soundPitch: 0.95, soundVol: 0.9, traits: ['Armor pierce 30%', 'Heavy recoil'],
  }),

  // ================================================================ SMGs / PDWs
  smg_wasp: W({
    id: 'smg_wasp', name: 'SMG-22 Wasp', slot: 'primary', class: 'Submachine Gun', silverCost: 700,
    desc: 'Featherweight bullet hose with a wire stock. Best inside fifteen metres, useless past forty.',
    damageType: BAL, fireMode: 'auto', damage: 13, headshotMult: 1.8, fireRate: 17, magSize: 40, reserveAmmo: 360, reloadTime: 1.6,
    spread: 0.032, adsSpread: 0.012, adsZoom: 1.2, adsTime: 0.11, recoil: { pitch: 0.007, yaw: 0.008 }, range: 80,
    falloff: [14, 42, 0.42], moveMult: 1.1, tracerColor: 0xffe39a, sound: 'smg', soundPitch: 1.1, traits: ['Fastest move speed'],
  }),
  pdw_locust: W({
    id: 'pdw_locust', name: 'PDW-9 Locust', slot: 'primary', class: 'PDW', silverCost: 1600,
    desc: 'Fifty rounds of armor-piercing personal defence. Forward grip, flat recoil.',
    damageType: BAL, fireMode: 'auto', damage: 16, headshotMult: 1.8, fireRate: 15, magSize: 50, reserveAmmo: 400, reloadTime: 1.9,
    spread: 0.026, adsSpread: 0.008, adsZoom: 1.25, adsTime: 0.13, recoil: { pitch: 0.006, yaw: 0.005 }, range: 100, armorPierce: 0.2,
    falloff: [20, 60, 0.5], moveMult: 1.06, tracerColor: 0xffe39a, sound: 'smg', soundPitch: 0.95, traits: ['Armor pierce 20%', 'High capacity'],
  }),
  smg_buzzsaw: W({
    id: 'smg_buzzsaw', name: 'SMG-31 Buzzsaw', slot: 'primary', class: 'Submachine Gun', silverCost: 2600,
    desc: 'Electric-drive SMG. Spins up from lazy to ludicrous while the trigger is held.',
    damageType: BAL, fireMode: 'auto', spinUp: 0.8, spinDown: 0.5, spinMin: 0.01, damage: 12, headshotMult: 1.8, fireRate: 25, magSize: 60, reserveAmmo: 480, reloadTime: 2.0,
    spread: 0.03, adsSpread: 0.011, adsZoom: 1.2, adsTime: 0.12, recoil: { pitch: 0.005, yaw: 0.007 }, range: 85,
    falloff: [15, 45, 0.45], moveMult: 1.05, tracerColor: 0xffe8b0, sound: 'smg', soundPitch: 1.22, soundVol: 0.8, traits: ['Spin-up fire rate'],
  }),

  // ================================================================ shotguns
  sg_coachman: W({
    id: 'sg_coachman', name: 'SG-2 Coachman', slot: 'primary', class: 'Double Shotgun', silverCost: 1000,
    desc: 'Full-length side-by-side. Two barrels, twelve pellets each, and a wooden stock for the follow-up.',
    damageType: BAL, fireMode: 'semi', damage: 20, headshotMult: 1.4, fireRate: 5, magSize: 2, reserveAmmo: 48, reloadTime: 2.0,
    spread: 0.075, adsSpread: 0.06, adsZoom: 1.15, adsTime: 0.14, recoil: { pitch: 0.07, yaw: 0.016 }, range: 55, pellets: 12,
    falloff: [7, 26, 0.22], moveMult: 0.99, tracerColor: 0xffc070, sound: 'sawedoff', soundPitch: 0.92, casingless: true, traits: ['2 shells', 'Break action'],
  }),
  sg_warthog: W({
    id: 'sg_warthog', name: 'SG-7 Warthog', slot: 'primary', class: 'Auto Shotgun', silverCost: 1800,
    desc: 'Box-fed semi-auto shotgun. Holds the trigger down for you, more or less.',
    damageType: BAL, fireMode: 'auto', damage: 13, headshotMult: 1.4, fireRate: 4, magSize: 10, reserveAmmo: 80, reloadTime: 2.4,
    spread: 0.07, adsSpread: 0.055, adsZoom: 1.15, adsTime: 0.17, recoil: { pitch: 0.04, yaw: 0.012 }, range: 55, pellets: 8,
    falloff: [8, 26, 0.25], moveMult: 0.96, tracerColor: 0xffc070, sound: 'shotgun', soundPitch: 1.06, soundVol: 0.9, casing: 'shell', traits: ['Automatic', 'Box mag'],
  }),
  sg_mauler: W({
    id: 'sg_mauler', name: 'SG-9 Mauler', slot: 'primary', class: 'Slug Shotgun', silverCost: 2000,
    desc: 'Pump-action that fires solid tungsten slugs. One hole, three robots deep.',
    damageType: BAL, fireMode: 'pump', damage: 160, headshotMult: 1.8, fireRate: 1.3, magSize: 6, reserveAmmo: 48, reloadTime: 0.55, reloadPerShell: true,
    spread: 0.02, adsSpread: 0.003, adsZoom: 1.3, adsTime: 0.18, recoil: { pitch: 0.06, yaw: 0.012 }, range: 100, pierce: 2, armorPierce: 0.35,
    falloff: [30, 85, 0.6], moveMult: 0.97, tracerColor: 0xffb060, tracerChance: 1, sound: 'shotgun', soundPitch: 0.88, traits: ['Slug', 'Pierce 2', 'Armor pierce 35%'],
  }),
  sg_dragon: W({
    id: 'sg_dragon', name: 'SG-12I Dragonbreath', slot: 'primary', class: 'Incendiary Shotgun', silverCost: 3000,
    desc: 'Pump-action loaded with magnesium shells. Robots keep burning after the boom.',
    damageType: FIRE, fireMode: 'pump', damage: 11, headshotMult: 1.2, fireRate: 1.3, magSize: 6, reserveAmmo: 48, reloadTime: 0.55, reloadPerShell: true,
    spread: 0.08, adsSpread: 0.065, adsZoom: 1.15, adsTime: 0.17, recoil: { pitch: 0.05, yaw: 0.012 }, range: 35, pellets: 9,
    status: { kind: 'burn', dps: 22, dur: 3.5 }, falloff: [6, 22, 0.3], moveMult: 0.98, tracerColor: 0xff7a20, tracerChance: 0.7,
    sound: 'shotgun', soundPitch: 0.95, traits: ['Incendiary', 'Burn 22/s'],
  }),
  sg_hydra: W({
    id: 'sg_hydra', name: 'SG-30 Hydra', slot: 'primary', class: 'Auto Shotgun', silverCost: 3600,
    desc: 'Drum-fed automatic shotgun. Twenty shells of crowd control. Heavy, and it knows it.',
    damageType: BAL, fireMode: 'auto', damage: 12, headshotMult: 1.4, fireRate: 5, magSize: 20, reserveAmmo: 100, reloadTime: 3.6,
    spread: 0.075, adsSpread: 0.06, adsZoom: 1.12, adsTime: 0.2, recoil: { pitch: 0.035, yaw: 0.014 }, range: 50, pellets: 8,
    falloff: [8, 24, 0.25], moveMult: 0.92, tracerColor: 0xffc070, sound: 'shotgun', soundPitch: 1.1, soundVol: 0.85, casing: 'shell', traits: ['Automatic', '20-shell drum'],
  }),

  // ================================================================ marksman / snipers
  dmr_heron: W({
    id: 'dmr_heron', name: 'DMR-7 Heron', slot: 'primary', class: 'Marksman Rifle', silverCost: 1600,
    desc: 'Lightweight semi-auto marksman rifle with a variable scope. Fifteen rounds of precision.',
    damageType: BAL, fireMode: 'semi', damage: 70, headshotMult: 2.6, fireRate: 5, magSize: 15, reserveAmmo: 120, reloadTime: 2.2,
    spread: 0.012, adsSpread: 0.0007, adsZoom: 2.4, adsTime: 0.22, scope: true, recoil: { pitch: 0.028, yaw: 0.005 }, range: 220, pierce: 1,
    falloff: [110, 210, 0.8], moveMult: 0.97, tracerColor: 0xbfe4ff, sound: 'dmr', soundPitch: 1.1, traits: ['Scope', 'Pierce 1'],
  }),
  sr_widow: W({
    id: 'sr_widow', name: 'SR-1 Widow', slot: 'primary', class: 'Sniper Rifle', silverCost: 2400,
    desc: 'Bolt-action precision rifle. One shot, one robot, one reason to work the bolt.',
    damageType: BAL, fireMode: 'semi', action: 'bolt', damage: 240, headshotMult: 3.0, fireRate: 0.95, magSize: 5, reserveAmmo: 40, reloadTime: 2.9,
    spread: 0.02, adsSpread: 0.0002, adsZoom: 3.2, adsTime: 0.28, scope: true, recoil: { pitch: 0.07, yaw: 0.008 }, range: 300, pierce: 2, armorPierce: 0.5,
    moveMult: 0.92, tracerColor: 0xd8ecff, tracerChance: 1, sound: 'dmr', soundPitch: 0.82, soundVol: 1.05, traits: ['Bolt action', 'Headshot x3', 'Pierce 2'],
  }),
  sr_wraith: W({
    id: 'sr_wraith', name: 'SR-8 Wraith', slot: 'primary', class: 'Sniper Rifle', silverCost: 3800,
    desc: 'Straight-pull suppressed sniper. Cycles fast enough to work a crowd from the back row.',
    damageType: BAL, fireMode: 'semi', action: 'bolt', damage: 175, headshotMult: 3.2, fireRate: 1.6, magSize: 8, reserveAmmo: 64, reloadTime: 2.6,
    spread: 0.018, adsSpread: 0.0003, adsZoom: 2.9, adsTime: 0.25, scope: true, recoil: { pitch: 0.045, yaw: 0.006 }, range: 280, pierce: 1, armorPierce: 0.4,
    moveMult: 0.94, tracerColor: 0xc8e0ff, sound: 'suppressed', soundPitch: 1.0, boltTime: 0.42, traits: ['Straight-pull bolt', 'Suppressed', 'Headshot x3.2'],
  }),
  sr_leviathan: W({
    id: 'sr_leviathan', name: 'SR-50 Leviathan', slot: 'primary', class: 'Anti-Materiel Rifle', silverCost: 5500,
    desc: 'Semi-auto anti-materiel rifle. Ignores armor, passes through four robots, bruises your shoulder.',
    damageType: BAL, fireMode: 'semi', damage: 420, headshotMult: 2.2, fireRate: 1.0, magSize: 6, reserveAmmo: 36, reloadTime: 3.4,
    spread: 0.03, adsSpread: 0.0003, adsZoom: 3.0, adsTime: 0.34, scope: true, recoil: { pitch: 0.12, yaw: 0.012 }, range: 320, pierce: 4, armorPierce: 1.0,
    moveMult: 0.85, tracerColor: 0xffe0b0, tracerChance: 1, tracerWidth: 3, sound: 'dmr', soundPitch: 0.68, soundVol: 1.15, traits: ['Pierce 4', 'Full armor pierce'],
  }),

  // ================================================================ machine guns
  lmg_rampart: W({
    id: 'lmg_rampart', name: 'LMG-60 Rampart', slot: 'primary', class: 'Light Machine Gun', silverCost: 2200,
    desc: 'Drum-fed squad gun. Lighter than the Bulwark, quicker to reload, still holds seventy-five.',
    damageType: BAL, fireMode: 'auto', damage: 26, headshotMult: 1.7, fireRate: 12, magSize: 75, reserveAmmo: 375, reloadTime: 3.4,
    spread: 0.032, adsSpread: 0.008, adsZoom: 1.3, adsTime: 0.26, recoil: { pitch: 0.011, yaw: 0.007 }, range: 150, armorPierce: 0.1,
    falloff: [50, 130, 0.65], moveMult: 0.9, tracerColor: 0xffb35a, sound: 'lmg', soundPitch: 1.06, traits: ['75-round drum'],
  }),
  mg_reaper: W({
    id: 'mg_reaper', name: 'MG-120 Reaper', slot: 'primary', class: 'Minigun', silverCost: 6500,
    desc: 'Six barrels and a motor. Needs a second to wind up, then deletes the lane. Do not run with it.',
    damageType: BAL, fireMode: 'auto', spinUp: 1.1, spinDown: 0.9, spinMin: 0.45, damage: 22, headshotMult: 1.6, fireRate: 30, magSize: 300, reserveAmmo: 900, reloadTime: 5.5,
    spread: 0.034, adsSpread: 0.014, adsZoom: 1.2, adsTime: 0.35, recoil: { pitch: 0.004, yaw: 0.004 }, range: 140, armorPierce: 0.15,
    falloff: [45, 120, 0.6], moveMult: 0.78, tracerColor: 0xffa040, tracerChance: 0.45, sound: 'lmg', soundPitch: 1.18, soundVol: 0.8, spinSound: 'minigun_spin',
    traits: ['Spin-up', '300-round belt', 'Slow move'],
  }),

  // ================================================================ launchers
  gl_leech: W({
    id: 'gl_leech', name: 'GL-3 Leech', slot: 'primary', class: 'Grenade Launcher', silverCost: 3400,
    desc: 'Sticky grenades that latch onto robots and pop a second later. Tag the big one, walk away.',
    damageType: EXP, fireMode: 'semi', damage: 20, headshotMult: 1.0, fireRate: 2, magSize: 6, reserveAmmo: 36, reloadTime: 2.9,
    spread: 0.006, adsSpread: 0.003, adsZoom: 1.2, adsTime: 0.22, recoil: { pitch: 0.05, yaw: 0.01 }, range: 100, moveMult: 0.93, tracerColor: 0x9aff60,
    projectile: { visual: 'grenade', speed: 42, gravity: 12, radius: 0.12, splashRadius: 4.5, splashDamage: 175, color: 0x7cff40, life: 6, stick: 1.0 },
    sound: 'grenade_launcher', soundPitch: 1.12, traits: ['Sticky', 'Fuse 1 s'],
  }),
  gl_hailstorm: W({
    id: 'gl_hailstorm', name: 'GL-9 Hailstorm', slot: 'primary', class: 'Cluster Launcher', silverCost: 4500,
    desc: 'Cluster shells burst on impact and scatter six bomblets. Turns a crowd into a crater field.',
    damageType: EXP, fireMode: 'semi', damage: 30, headshotMult: 1.0, fireRate: 1.2, magSize: 5, reserveAmmo: 30, reloadTime: 3.3,
    spread: 0.006, adsSpread: 0.003, adsZoom: 1.2, adsTime: 0.24, recoil: { pitch: 0.065, yaw: 0.012 }, range: 100, moveMult: 0.9, tracerColor: 0xffa040,
    projectile: { visual: 'grenade', speed: 36, gravity: 14, radius: 0.12, splashRadius: 3.2, splashDamage: 90, color: 0xd08020, life: 5, cluster: { count: 6, damage: 75, radius: 2.8 } },
    sound: 'grenade_launcher', soundPitch: 0.88, traits: ['Cluster x6'],
  }),
  rl_sparrow: W({
    id: 'rl_sparrow', name: 'RL-4 Sparrow', slot: 'primary', class: 'Homing Launcher', silverCost: 5000,
    desc: 'Three-shot rocket cassette. Aim down sights to lock a robot; the rockets do the rest.',
    damageType: EXP, fireMode: 'semi', damage: 220, headshotMult: 1.0, fireRate: 1.4, magSize: 3, reserveAmmo: 18, reloadTime: 3.4, armorPierce: 1.0,
    spread: 0.01, adsSpread: 0.002, adsZoom: 1.35, adsTime: 0.28, recoil: { pitch: 0.06, yaw: 0.01 }, range: 200, moveMult: 0.88, tracerColor: 0xff8030,
    projectile: { visual: 'rocket', speed: 44, gravity: 0, radius: 0.15, splashRadius: 4, splashDamage: 160, color: 0xff7a20, life: 5, homing: { turn: 3.2, cone: 0.16, range: 120 } },
    sound: 'missile_launch', soundPitch: 1.05, traits: ['Lock-on (ADS)', 'Homing'],
  }),

  // ================================================================ energy / sci-fi
  fl_scorcher: W({
    id: 'fl_scorcher', name: 'FL-6 Scorcher', slot: 'primary', class: 'Flamethrower', silverCost: 3200,
    desc: 'Gelled-fuel projector. Short reach, sets everything it touches on fire, passes through the front rank.',
    damageType: FIRE, fireMode: 'beam', damage: 9, headshotMult: 1.0, fireRate: 12, magSize: 120, reserveAmmo: 480, reloadTime: 3.0,
    spread: 0.03, adsSpread: 0.02, adsZoom: 1.1, adsTime: 0.16, recoil: { pitch: 0.0015, yaw: 0.0015 }, range: 15, pierce: 3,
    status: { kind: 'burn', dps: 20, dur: 3 }, beam: { color: 0xff7a20, width: 7, flame: true },
    moveMult: 0.95, tracerColor: 0xff7a20, sound: 'flame_roar', soundPitch: 1.0, soundVol: 0.75, soundGap: 0.42, traits: ['Flame stream', 'Burn 20/s', 'Pierce 3'],
  }),
  cr_rimefang: W({
    id: 'cr_rimefang', name: 'CR-1 Rimefang', slot: 'primary', class: 'Cryo Projector', silverCost: 3600,
    desc: 'Liquid-nitrogen beam. Freezes servos solid: robots in the stream slow to a crawl.',
    damageType: NRG, fireMode: 'beam', damage: 9, headshotMult: 1.0, fireRate: 10, magSize: 150, reserveAmmo: 600, reloadTime: 2.8,
    spread: 0.006, adsSpread: 0.003, adsZoom: 1.15, adsTime: 0.18, recoil: { pitch: 0.001, yaw: 0.001 }, range: 24, pierce: 1,
    status: { kind: 'slow', amount: 0.45, dur: 2.0 }, beam: { color: 0x9fe8ff, width: 5 },
    moveMult: 0.96, tracerColor: 0x9fe8ff, sound: 'cryo_hiss', soundPitch: 1.0, soundVol: 0.9, soundGap: 0.5, traits: ['Beam', 'Slow 45%'],
  }),
  las_prism: W({
    id: 'las_prism', name: 'LX-4 Prism', slot: 'primary', class: 'Laser Rifle', silverCost: 4000,
    desc: 'Continuous focused laser. No ammo, no recoil, no mercy. Watch the heat.',
    damageType: NRG, fireMode: 'beam', damage: 11, headshotMult: 1.5, fireRate: 15, magSize: 0, reserveAmmo: 0, reloadTime: 0,
    usesHeat: true, heatPerShot: 0.009, coolRate: 0.32,
    spread: 0.002, adsSpread: 0.0005, adsZoom: 1.45, adsTime: 0.2, recoil: { pitch: 0.0006, yaw: 0.0004 }, range: 130, pierce: 1,
    beam: { color: 0xff3050, width: 3 }, moveMult: 0.97, tracerColor: 0xff3050, sound: 'laser_hum', soundPitch: 1.3, soundVol: 0.9, soundGap: 0.36,
    traits: ['Beam', 'Heat (no ammo)', 'Pierce 1'],
  }),
  fk_flakburst: W({
    id: 'fk_flakburst', name: 'FK-3 Flakburst', slot: 'primary', class: 'Flak Cannon', silverCost: 4400,
    desc: 'Proximity-fused flak shells. They burst next to anything metal, flyers included.',
    damageType: EXP, fireMode: 'semi', damage: 30, headshotMult: 1.0, fireRate: 2.6, magSize: 12, reserveAmmo: 72, reloadTime: 2.8,
    spread: 0.008, adsSpread: 0.003, adsZoom: 1.25, adsTime: 0.22, recoil: { pitch: 0.04, yaw: 0.01 }, range: 80, moveMult: 0.93, tracerColor: 0xffd060,
    projectile: { visual: 'plasma', speed: 70, gravity: 2, radius: 0.1, splashRadius: 3.6, splashDamage: 95, color: 0xffc040, life: 1.3, proximity: 2.6 },
    sound: 'plasma', soundPitch: 0.78, traits: ['Proximity fuse', 'Anti-air'],
  }),
  px_nova: W({
    id: 'px_nova', name: 'PX-9 Nova', slot: 'primary', class: 'Plasma Cannon', silverCost: 4800,
    desc: 'Charge-and-release plasma cannon. Tap for a spark, hold for a sun.',
    damageType: NRG, fireMode: 'charge', chargeTime: 1.0, chargeRelease: 'partial', minCharge: 0.25, damage: 140, headshotMult: 1.5, fireRate: 1.6, magSize: 8, reserveAmmo: 48, reloadTime: 2.7,
    spread: 0.004, adsSpread: 0.0015, adsZoom: 1.3, adsTime: 0.24, recoil: { pitch: 0.06, yaw: 0.01 }, range: 140, moveMult: 0.93, tracerColor: 0x7af0ff,
    projectile: { visual: 'plasma', speed: 62, gravity: 0, radius: 0.22, splashRadius: 4.8, splashDamage: 260, color: 0x48e6ff, life: 3, chargeScale: true },
    sound: 'plasma', soundPitch: 0.66, soundVol: 1.1, chargeSound: 'railgun_charge', chargePitch: 1.25, traits: ['Charge shot', 'Big splash'],
  }),
  gr_magnetar: W({
    id: 'gr_magnetar', name: 'GR-7 Magnetar', slot: 'primary', class: 'Gauss Rifle', silverCost: 5200,
    desc: 'Coil-driven slug. Partial charge for speed, full charge to put a hole through the entire lane.',
    damageType: NRG, fireMode: 'charge', chargeTime: 0.6, chargeRelease: 'partial', minCharge: 0.2, damage: 210, headshotMult: 2.0, fireRate: 1.8, magSize: 10, reserveAmmo: 60, reloadTime: 2.6,
    spread: 0.0, adsSpread: 0.0, adsZoom: 1.8, adsTime: 0.22, recoil: { pitch: 0.06, yaw: 0.008 }, range: 280, pierce: 99, armorPierce: 0.8,
    moveMult: 0.92, tracerColor: 0x9ad8ff, tracerChance: 1, tracerWidth: 4, sound: 'railgun', soundPitch: 1.25, soundVol: 0.85, chargeSound: 'railgun_charge', chargePitch: 1.5,
    traits: ['Charge (partial)', 'Pierce all', 'Armor pierce 80%'],
  }),
  sl_seeker: W({
    id: 'sl_seeker', name: 'SL-5 Seeker', slot: 'primary', class: 'Smart SMG', silverCost: 5800,
    desc: 'Smart-lock bolts curve into whatever robot is nearest your crosshair. Aim is a suggestion.',
    damageType: NRG, fireMode: 'auto', damage: 21, headshotMult: 1.3, fireRate: 9, magSize: 36, reserveAmmo: 288, reloadTime: 2.1,
    spread: 0.03, adsSpread: 0.015, adsZoom: 1.2, adsTime: 0.15, recoil: { pitch: 0.006, yaw: 0.005 }, range: 90, moveMult: 1.02, tracerColor: 0x8affb0,
    projectile: { visual: 'bolt', speed: 58, gravity: 0, radius: 0.1, splashRadius: 0, splashDamage: 0, color: 0x60ff90, life: 2.2, homing: { turn: 7, cone: 0.42, range: 70, hip: true } },
    sound: 'plasma', soundPitch: 1.45, soundVol: 0.7, traits: ['Smart-lock', 'Homing bolts'],
  }),

  // ================================================================ sidearms
  p_mule: W({
    id: 'p_mule', name: 'P-45 Mule', slot: 'secondary', class: 'Pistol', silverCost: 400,
    desc: 'Big-bore service pistol. Eight rounds, each one does the work of two.',
    damageType: BAL, fireMode: 'semi', damage: 48, headshotMult: 2.3, fireRate: 4.5, magSize: 8, reserveAmmo: 80, reloadTime: 1.5,
    spread: 0.016, adsSpread: 0.004, adsZoom: 1.2, adsTime: 0.11, recoil: { pitch: 0.03, yaw: 0.008 }, range: 90,
    falloff: [25, 70, 0.6], moveMult: 1.04, tracerColor: 0xffe0a0, sound: 'pistol', soundPitch: 0.84, traits: ['Heavy rounds'],
  }),
  mp_gnat: W({
    id: 'mp_gnat', name: 'MP-3 Gnat', slot: 'secondary', class: 'Machine Pistol', silverCost: 500,
    desc: 'Pocket-sized, twenty-four rounds, empties in about a second. Accuracy not included.',
    damageType: BAL, fireMode: 'auto', damage: 11, headshotMult: 1.8, fireRate: 22, magSize: 24, reserveAmmo: 240, reloadTime: 1.3,
    spread: 0.045, adsSpread: 0.02, adsZoom: 1.12, adsTime: 0.09, recoil: { pitch: 0.006, yaw: 0.01 }, range: 60,
    falloff: [10, 35, 0.4], moveMult: 1.07, tracerColor: 0xffe8b0, sound: 'machine_pistol', soundPitch: 1.15, soundVol: 0.85, traits: ['22 rounds/s'],
  }),
  rv_marshal: W({
    id: 'rv_marshal', name: 'R-38 Marshal', slot: 'secondary', class: 'Revolver', silverCost: 600,
    desc: 'Light six-shooter with a slick action. Fan it.',
    damageType: BAL, fireMode: 'semi', damage: 70, headshotMult: 2.3, fireRate: 4, magSize: 6, reserveAmmo: 54, reloadTime: 2.0,
    spread: 0.014, adsSpread: 0.003, adsZoom: 1.25, adsTime: 0.12, recoil: { pitch: 0.045, yaw: 0.01 }, range: 100, armorPierce: 0.15,
    falloff: [35, 90, 0.65], moveMult: 1.04, tracerColor: 0xffd090, sound: 'revolver', soundPitch: 1.12, traits: ['Fast hammer'],
  }),
  p_viper: W({
    id: 'p_viper', name: 'P-17 Viper', slot: 'secondary', class: 'Burst Pistol', silverCost: 800,
    desc: 'Three-round burst pistol with a compensator. Three taps for the price of one.',
    damageType: BAL, fireMode: 'burst', burst: { count: 3, interval: 0.05 }, damage: 26, headshotMult: 2.1, fireRate: 3.5, magSize: 18, reserveAmmo: 144, reloadTime: 1.4,
    spread: 0.016, adsSpread: 0.004, adsZoom: 1.2, adsTime: 0.1, recoil: { pitch: 0.012, yaw: 0.005 }, range: 85,
    falloff: [22, 65, 0.55], moveMult: 1.05, tracerColor: 0xffe0a0, sound: 'pistol', soundPitch: 1.06, traits: ['3-round burst'],
  }),
  gl_pelican: W({
    id: 'gl_pelican', name: 'GL-1 Pelican', slot: 'secondary', class: 'Launcher Pistol', silverCost: 1400,
    desc: 'Single-shot break-action grenade pistol. An emergency button that goes boom.',
    damageType: EXP, fireMode: 'semi', damage: 30, headshotMult: 1.0, fireRate: 1.0, magSize: 1, reserveAmmo: 12, reloadTime: 1.8,
    spread: 0.008, adsSpread: 0.004, adsZoom: 1.15, adsTime: 0.14, recoil: { pitch: 0.07, yaw: 0.014 }, range: 90, moveMult: 1.02, tracerColor: 0xffa040,
    projectile: { visual: 'grenade', speed: 34, gravity: 14, radius: 0.1, splashRadius: 4.5, splashDamage: 125, color: 0x556b2f, life: 5 },
    sound: 'grenade_launcher', soundPitch: 1.06, traits: ['Explosive', 'Single shot'],
  }),
  ep_spark: W({
    id: 'ep_spark', name: 'EP-3 Spark', slot: 'secondary', class: 'Energy Pistol', silverCost: 1500,
    desc: 'Capacitor pistol. Never reloads, only overheats. Energy ignores armor.',
    damageType: NRG, fireMode: 'semi', damage: 38, headshotMult: 1.8, fireRate: 6, magSize: 0, reserveAmmo: 0, reloadTime: 0,
    usesHeat: true, heatPerShot: 0.085, coolRate: 0.45,
    spread: 0.012, adsSpread: 0.003, adsZoom: 1.2, adsTime: 0.1, recoil: { pitch: 0.016, yaw: 0.004 }, range: 100,
    moveMult: 1.05, tracerColor: 0x60e8ff, tracerChance: 1, tracerWidth: 2, sound: 'plasma', soundPitch: 1.6, soundVol: 0.7, traits: ['Heat (no ammo)'],
  }),
  rv_longhorn: W({
    id: 'rv_longhorn', name: 'R-500 Longhorn', slot: 'secondary', class: 'Revolver', silverCost: 2200,
    desc: 'Five chambers of absurd magnum. Goes through plate, goes through robots, goes through wrists.',
    damageType: BAL, fireMode: 'semi', damage: 150, headshotMult: 2.2, fireRate: 1.6, magSize: 5, reserveAmmo: 40, reloadTime: 2.5,
    spread: 0.016, adsSpread: 0.002, adsZoom: 1.3, adsTime: 0.15, recoil: { pitch: 0.09, yaw: 0.016 }, range: 120, pierce: 2, armorPierce: 0.5,
    falloff: [45, 110, 0.7], moveMult: 1.02, tracerColor: 0xffd090, tracerChance: 1, sound: 'revolver', soundPitch: 0.8, soundVol: 1.1, traits: ['Pierce 2', 'Armor pierce 50%'],
  }),
  rg_needle: W({
    id: 'rg_needle', name: 'RG-0 Needle', slot: 'secondary', class: 'Rail Pistol', silverCost: 3800,
    desc: 'A railgun you can holster. Charge, release, perforate the queue.',
    damageType: NRG, fireMode: 'charge', chargeTime: 0.5, chargeRelease: 'partial', minCharge: 0.35, damage: 180, headshotMult: 2.0, fireRate: 1.6, magSize: 4, reserveAmmo: 32, reloadTime: 2.0,
    spread: 0.0, adsSpread: 0.0, adsZoom: 1.3, adsTime: 0.14, recoil: { pitch: 0.06, yaw: 0.01 }, range: 220, pierce: 99, armorPierce: 0.7,
    moveMult: 1.02, tracerColor: 0x7ab8ff, tracerChance: 1, tracerWidth: 4, sound: 'railgun', soundPitch: 1.5, soundVol: 0.7, chargeSound: 'railgun_charge', chargePitch: 1.7,
    traits: ['Charge (partial)', 'Pierce all'],
  }),
};

// Viewmodel handling (see the HANDLING table in data/weapons.js)
const R = (w, so = 0.2, tso = 0.36, dr = 0.42, ho = 0.2, ins = 3.0) => ({ anim: 'rifle', weight: w, sprintOutTime: so, tacSprintOutTime: tso, drawTime: dr, holsterTime: ho, inspectTime: ins });
const H = (w, so = 0.3, tso = 0.48, dr = 0.6, ho = 0.27, ins = 3.2) => ({ anim: 'heavy', weight: w, sprintOutTime: so, tacSprintOutTime: tso, drawTime: dr, holsterTime: ho, inspectTime: ins });
const S = (w, so = 0.2, tso = 0.38, dr = 0.44, ho = 0.21, ins = 3.0) => ({ anim: 'shotgun', weight: w, sprintOutTime: so, tacSprintOutTime: tso, drawTime: dr, holsterTime: ho, inspectTime: ins });
const PI = (w, so = 0.12, tso = 0.26, dr = 0.3, ho = 0.15, ins = 2.4) => ({ anim: 'pistol', weight: w, sprintOutTime: so, tacSprintOutTime: tso, drawTime: dr, holsterTime: ho, inspectTime: ins });
export const ARMORY_HANDLING = {
  cb_scout: R(0.88, 0.16, 0.32, 0.36, 0.18), ar_kestrel: R(1.0), br_sentinel: R(1.12, 0.23, 0.41, 0.47, 0.22), cb_jackal: R(0.85, 0.15, 0.3, 0.35, 0.18),
  ar_mantis: R(0.98, 0.21, 0.38, 0.44, 0.2), ar_vanguard: R(1.08, 0.22, 0.4, 0.46, 0.21), ar_rebound: R(1.0), br_tempest: R(1.2, 0.25, 0.43, 0.5, 0.23),
  smg_wasp: R(0.72, 0.13, 0.27, 0.32, 0.16, 2.8), pdw_locust: R(0.8, 0.15, 0.3, 0.36, 0.18, 2.8), smg_buzzsaw: R(0.85, 0.16, 0.31, 0.38, 0.18, 2.8),
  sg_coachman: S(1.05), sg_warthog: S(1.2, 0.23, 0.42, 0.48, 0.23), sg_mauler: S(1.12), sg_dragon: S(1.12), sg_hydra: H(1.4, 0.28, 0.46, 0.56, 0.26, 3.0),
  dmr_heron: R(1.08, 0.22, 0.4, 0.46, 0.21), sr_widow: R(1.25, 0.28, 0.46, 0.52, 0.24), sr_wraith: R(1.2, 0.26, 0.44, 0.5, 0.23), sr_leviathan: H(1.65, 0.36, 0.54, 0.7, 0.3),
  lmg_rampart: H(1.4, 0.29, 0.47, 0.56, 0.26), mg_reaper: H(1.9, 0.4, 0.6, 0.8, 0.34, 3.2),
  gl_leech: H(1.3, 0.27, 0.45, 0.54, 0.25, 3.0), gl_hailstorm: H(1.4, 0.28, 0.46, 0.56, 0.26, 3.0), rl_sparrow: H(1.55, 0.32, 0.5, 0.64, 0.28, 3.0),
  fl_scorcher: H(1.3, 0.26, 0.44, 0.54, 0.25, 3.0), cr_rimefang: R(1.15, 0.23, 0.41, 0.48, 0.22), las_prism: R(1.05), fk_flakburst: H(1.35, 0.28, 0.46, 0.56, 0.26, 3.0),
  px_nova: H(1.3, 0.27, 0.45, 0.54, 0.25, 3.0), gr_magnetar: R(1.22, 0.25, 0.43, 0.5, 0.23), sl_seeker: R(0.9, 0.17, 0.33, 0.38, 0.18, 2.8),
  p_mule: PI(0.62, 0.13, 0.27, 0.32, 0.16), mp_gnat: PI(0.5, 0.11, 0.25, 0.28, 0.14), rv_marshal: PI(0.62), p_viper: PI(0.58),
  gl_pelican: { ...S(0.8, 0.15, 0.3, 0.36, 0.17, 2.6) }, ep_spark: PI(0.6), rv_longhorn: PI(0.78, 0.15, 0.3, 0.36, 0.17), rg_needle: PI(0.7, 0.14, 0.28, 0.34, 0.16),
};
