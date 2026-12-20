// Mirrors src/data/*.js of the game (names, codes, prices) so the mocks show real content.
export const STRATS = {
  sentry_mg:     { name: 'MG Sentry', cat: 'defense', icon: 'sentry', code: 'DURRU', cost: 150, cd: 60, silver: 0 },
  resupply:      { name: 'Resupply Pod', cat: 'supply', icon: 'pod', code: 'DDUR', cost: 60, cd: 50, silver: 0 },
  orbital_lance: { name: 'Orbital Lance', cat: 'offense', icon: 'orbital', code: 'RRU', cost: 220, cd: 80, silver: 0 },
  repair_drone:  { name: 'Gate Repair Drone', cat: 'supply', icon: 'drone', code: 'UDUD', cost: 120, cd: 45, silver: 400 },
  mine_field:    { name: 'Mine Field', cat: 'defense', icon: 'mines', code: 'DLUR', cost: 130, cd: 60, silver: 600 },
  hardwall:      { name: 'Hardwall Barricade', cat: 'defense', icon: 'wall', code: 'DDLR', cost: 90, cd: 35, silver: 500 },
  ems_pulse:     { name: 'EMS Pulse', cat: 'offense', icon: 'ems', code: 'RRLD', cost: 150, cd: 70, silver: 800 },
  eagle_carpet:  { name: 'Carpet Bomber', cat: 'offense', icon: 'jet', code: 'URDR', cost: 300, cd: 110, silver: 1200 },
  sentry_mortar: { name: 'Mortar Sentry', cat: 'defense', icon: 'mortar', code: 'DURRD', cost: 260, cd: 110, silver: 1500 },
  tesla_tower:   { name: 'Tesla Tower', cat: 'defense', icon: 'tesla', code: 'DURULR', cost: 230, cd: 90, silver: 1800 },
  shield_dome:   { name: 'Bulwark Dome', cat: 'defense', icon: 'dome', code: 'DDLLR', cost: 180, cd: 90, silver: 1400 },
  heavy_launcher:{ name: 'Heavy Launcher', cat: 'supply', icon: 'launcher', code: 'DLRUL', cost: 200, cd: 120, silver: 2000 },
  napalm_strike: { name: 'Napalm Strike', cat: 'offense', icon: 'napalm', code: 'RRDLR', cost: 240, cd: 90, silver: 2200 },
  railcannon:    { name: 'Railcannon Strike', cat: 'offense', icon: 'rail', code: 'RULDR', cost: 350, cd: 140, silver: 3000 },
};
export const MAPS = [
  { id: 'rust_canyon', name: 'Rust Canyon', diff: 1, rounds: 20, mult: 1.0, cost: 0, sky: ['#3d6fae', '#f2b880'], fog: '#d9a477', desc: 'A dried-out mining canyon. The robots came out of the old dig site first.' },
  { id: 'frost_relay', name: 'Frostline Relay', diff: 2, rounds: 25, mult: 1.35, cost: 1200, sky: ['#5a7896', '#d8e4ee'], fog: '#c9d6e2', desc: 'A comms relay on a frozen ridge. Snowfall hides the long-range units.' },
  { id: 'neon_district', name: 'Neon District', diff: 3, rounds: 25, mult: 1.7, cost: 2000, sky: ['#07060f', '#2a1840'], fog: '#1a1230', desc: 'Rain-soaked downtown at night. Every street is a kill corridor.' },
  { id: 'ironworks', name: 'Ironworks Foundry', diff: 4, rounds: 30, mult: 2.1, cost: 3000, sky: ['#140c08', '#5a2a14'], fog: '#2a1610', desc: "The robots' own factory floor. Molten slag channels light the dark." },
  { id: 'verdant_dam', name: 'Overgrown Dam', diff: 5, rounds: 30, mult: 2.6, cost: 4000, sky: ['#4f88b8', '#cfe6d0'], fog: '#9cc4a4', desc: 'A jungle-choked hydro dam. The last human power source. Hold it.' },
];
export const PRIMARIES = [
  { id: 'ar_warden', name: 'AR-7 Warden', cls: 'Assault Rifle', dmg: 24, rpm: 600, mag: 32, range: 140, type: 'Ballistic', silver: 0 },
  { id: 'smg_hornet', name: 'SMG-40 Hornet', cls: 'Submachine Gun', dmg: 15, rpm: 960, mag: 45, range: 90, type: 'Ballistic', silver: 600 },
  { id: 'sg_breaker', name: 'SG-12 Breaker', cls: 'Shotgun', dmg: '16×10', rpm: 84, mag: 8, range: 60, type: 'Ballistic', silver: 800 },
  { id: 'dmr_longbow', name: 'DMR-3 Longbow', cls: 'Marksman Rifle', dmg: 85, rpm: 210, mag: 12, range: 220, type: 'Ballistic', silver: 1000 },
  { id: 'lmg_bulwark', name: 'LMG-90 Bulwark', cls: 'Light Machine Gun', dmg: 30, rpm: 660, mag: 100, range: 150, type: 'Ballistic', silver: 1500 },
  { id: 'gl_thumper', name: 'GL-6 Thumper', cls: 'Grenade Launcher', dmg: 30, rpm: 96, mag: 6, range: 100, type: 'Explosive', silver: 2000 },
  { id: 'plasma_ember', name: 'PX-2 Ember', cls: 'Plasma Rifle', dmg: 34, rpm: 360, mag: 24, range: 120, type: 'Energy', silver: 2200 },
  { id: 'arc_tesla', name: 'ARC-5 Stormcaller', cls: 'Arc Thrower', dmg: 70, rpm: 132, mag: '∞', range: 35, type: 'Energy', silver: 2600 },
  { id: 'rail_lance', name: 'RG-1 Lance', cls: 'Railgun', dmg: 320, rpm: 60, mag: 5, range: 300, type: 'Energy', silver: 3500 },
];
export const SECONDARIES = [
  { id: 'p_sidekick', name: 'P-9 Sidekick', cls: 'Pistol', dmg: 32, rpm: 420, mag: 15, range: 90, type: 'Ballistic', silver: 0 },
  { id: 'rv_magnum', name: 'R-44 Verdict', cls: 'Revolver', dmg: 95, rpm: 132, mag: 6, range: 110, type: 'Ballistic', silver: 500 },
  { id: 'mp_stinger', name: 'MP-7 Stinger', cls: 'Machine Pistol', dmg: 13, rpm: 1080, mag: 30, range: 70, type: 'Ballistic', silver: 700 },
  { id: 'sg_sawedoff', name: 'SO-2 Hacksaw', cls: 'Sawed-Off', dmg: '22×12', rpm: 240, mag: 2, range: 40, type: 'Ballistic', silver: 900 },
];
