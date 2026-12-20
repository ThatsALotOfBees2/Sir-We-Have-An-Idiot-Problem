// Expansion call-ins (offense + supply). Merged into STRATAGEMS by data/stratagems.js.
// Handlers live in game/callins/ (offense.js, supply.js), one per `kind`.
//
// Shared fields (see data/stratagems.js): id, name, category, kind, code, creditCost, cooldown,
// callInDelay, silverCost, color, desc, params.
// Extra fields used by the expansion:
//   incoming  'orbital' | 'jet' | 'pod' | 'artillery' | 'siren'  sound when the beacon lands
//   flyover   true -> the gunship passes overhead when it resolves (airstrikes)
//   zone      telegraph ring radius (m) shown on the ground + minimap during the call-in delay
//   who       'personal' | 'squad' | 'team' — who benefits (supply), shown in the armory/uplink text
//
// Safety rules (same as the original strikes): offensive call-ins never damage gates, the core or
// towers. Blasts hurt squad members standing inside them (friendly fire: up to 17.5% of the blast
// damage at the centre, nothing past 80% of the radius) — throw them ahead of you.
// Balance target (data/balance.js hard pass): a basic shell must still one-shot a round-10 scrapper
// (110 HP x ~3) and badly hurt a brute (900 x ~3 at 45% vs ballistic only); big strikes cost and
// cool down like the Orbital Lance (220 Cr / 24 s) or more.

const OFFENSE = {
  walking_barrage: {
    name: 'Walking Barrage', kind: 'walking', code: ['R', 'D', 'R', 'D', 'U'], creditCost: 280, cooldown: 36, callInDelay: 3,
    silverCost: 900, incoming: 'artillery', zone: 6, icon: 'walking_barrage',
    desc: '12 orbital shells walk 40 m along your throw direction, one every 0.45 s. 420 damage each, 5 m blasts.',
    params: { shells: 12, spacing: 3.5, interval: 0.45, damage: 420, radius: 5, damageType: 'explosive' },
  },
  scatter_barrage: {
    name: 'Scatter Barrage', kind: 'scatter', code: ['R', 'D', 'U', 'U', 'R'], creditCost: 320, cooldown: 45, callInDelay: 3,
    silverCost: 1300, incoming: 'artillery', zone: 14, icon: 'scatter_barrage',
    desc: '18 shells rain at random inside 14 m for 7 s. 320 damage each. Area denial, not precision.',
    params: { shells: 18, radius: 14, duration: 7, damage: 320, blast: 4.5, damageType: 'explosive' },
  },
  gas_shell: {
    name: 'Corrosion Shell', kind: 'gas', code: ['R', 'D', 'L', 'D', 'R'], creditCost: 200, cooldown: 30, callInDelay: 2.5,
    silverCost: 1000, incoming: 'orbital', zone: 9, icon: 'gas_shell',
    desc: 'Leaves a 9 m acid cloud for 12 s: 65 damage/s and strips 30% armour. Ignores robot armour. Hurts you too.',
    params: { radius: 9, duration: 12, dps: 65, shred: 0.3, impactDamage: 180, damageType: 'acid' },
  },
  emp_barrage: {
    name: 'EMP Barrage', kind: 'empbarrage', code: ['R', 'D', 'L', 'U', 'L'], creditCost: 240, cooldown: 38, callInDelay: 2.5,
    silverCost: 1600, incoming: 'orbital', zone: 9, icon: 'emp_barrage',
    desc: '3 EMP shells along your throw: each stuns robots in 9 m for 4.5 s, deals 140 energy and knocks out frontal shields.',
    params: { shells: 3, spacing: 9, interval: 0.6, radius: 9, stun: 4.5, damage: 140, damageType: 'energy' },
  },
  thermite_barrage: {
    name: 'Thermite Barrage', kind: 'thermite', code: ['R', 'D', 'R', 'U', 'R'], creditCost: 300, cooldown: 40, callInDelay: 3,
    silverCost: 1900, incoming: 'artillery', zone: 10, icon: 'thermite_barrage',
    desc: '6 incendiary shells inside 10 m. Each blast (240) leaves a 4 m fire patch burning 55/s for 9 s.',
    params: { shells: 6, radius: 10, interval: 0.3, damage: 240, blast: 4, patch: 4, patchTime: 9, dps: 55, damageType: 'fire' },
  },
  smoke_screen: {
    name: 'Smoke Screen', kind: 'smoke', code: ['R', 'D', 'D', 'L'], creditCost: 110, cooldown: 45, callInDelay: 1.5,
    silverCost: 500, incoming: 'orbital', zone: 11, icon: 'smoke_screen',
    desc: 'A 11 m smoke wall for 15 s. Robots cannot see through it to shoot, and blunder 20% slower inside. No damage.',
    params: { radius: 11, duration: 15, slow: 0.2 },
  },
  strafing_run: {
    name: 'Strafing Run', kind: 'gunrun', code: ['U', 'R', 'R', 'L', 'D'], creditCost: 220, cooldown: 28, callInDelay: 2.5,
    silverCost: 700, incoming: 'jet', flyover: true, zone: 4, icon: 'strafing_run',
    desc: 'The gunship rakes a 44 m line along your throw with 48 cannon rounds (160 each, 2.6 m blasts) in a 5 m wide swath.',
    params: { rounds: 48, length: 44, duration: 1.6, damage: 160, radius: 2.6, jitter: 5, damageType: 'explosive' },
  },
  cluster_payload: {
    name: 'Cluster Payload', kind: 'cluster', code: ['U', 'R', 'U', 'D', 'R'], creditCost: 260, cooldown: 34, callInDelay: 2.5,
    silverCost: 1100, incoming: 'jet', flyover: true, zone: 12, icon: 'cluster_payload',
    desc: 'A canister bursts over the beacon: 32 bomblets carpet a 14 × 9 m area (170 each). Murders swarms.',
    params: { bomblets: 32, length: 14, width: 9, spread: 0.9, damage: 170, radius: 3.2, damageType: 'explosive' },
  },
  ironclad_500: {
    name: 'Ironclad 500', kind: 'bigbomb', code: ['U', 'R', 'L', 'D', 'D'], creditCost: 380, cooldown: 50, callInDelay: 3,
    silverCost: 2400, incoming: 'jet', flyover: true, zone: 11, icon: 'ironclad_500',
    desc: 'One 500 kg bomb. 2600 damage in an 11 m blast. Very loud. Very final. Stand back.',
    params: { damage: 2600, radius: 11, damageType: 'explosive' },
  },
  creeping_barrage: {
    name: 'Creeping Barrage', kind: 'creeping', code: ['R', 'L', 'D', 'D', 'U'], creditCost: 340, cooldown: 44, callInDelay: 3,
    silverCost: 2000, incoming: 'artillery', zone: 6, icon: 'creeping_barrage',
    desc: 'Lane artillery: 4 rows of 5 shells span the lane and creep from the beacon toward the robot spawn (360 each).',
    params: { rows: 4, perRow: 5, rowSpacing: 7, rowInterval: 1.1, damage: 360, radius: 4.5, damageType: 'explosive' },
  },
  airburst_flak: {
    name: 'Airburst Flak', kind: 'airburst', code: ['R', 'L', 'U', 'U', 'R'], creditCost: 200, cooldown: 26, callInDelay: 2,
    silverCost: 800, incoming: 'artillery', zone: 12, icon: 'airburst_flak',
    desc: '10 flak shells burst 7 m up over 12 m: 260 to flyers (x2.2), shrapnel hits ground robots for 60%.',
    params: { shells: 10, radius: 12, height: 7, duration: 3, damage: 260, burst: 6, airMult: 2.2, groundMult: 0.6, damageType: 'explosive' },
  },
  sweep_laser: {
    name: 'Sweep Laser', kind: 'laser', code: ['R', 'U', 'U', 'L', 'R'], creditCost: 300, cooldown: 42, callInDelay: 2.5,
    silverCost: 2600, incoming: 'orbital', zone: 16, icon: 'sweep_laser',
    desc: 'An orbital laser hunts robots within 16 m of the beacon for 9 s: 480 energy/s in a 2.5 m spot, chasing the toughest.',
    params: { radius: 16, duration: 9, dps: 480, spot: 2.5, speed: 7, damageType: 'energy' },
  },
  hunter_drones: {
    name: 'Hunter-Killer Drones', kind: 'drones', code: ['U', 'L', 'R', 'U', 'D'], creditCost: 260, cooldown: 40, callInDelay: 2,
    silverCost: 2200, incoming: 'pod', zone: 0, icon: 'hunter_drones',
    desc: '4 attack drones hunt robots within 30 m for 16 s, zapping 55 energy every 0.6 s. Prefer flyers and snipers.',
    params: { drones: 4, range: 30, duration: 16, damage: 55, rate: 0.6, speed: 14, damageType: 'energy' },
  },
  sunbreaker: {
    name: 'Sunbreaker Warhead', kind: 'nuke', code: ['U', 'U', 'D', 'D', 'L', 'R', 'L', 'R'], creditCost: 1800, cooldown: 240, callInDelay: 8,
    silverCost: 6000, incoming: 'siren', zone: 24, icon: 'sunbreaker',
    desc: 'Late-game tactical warhead. 8 s siren, then 16000 damage across 24 m (40% at the edge). Bosses take half. LETHAL to squad-mates inside ~19 m.',
    params: { damage: 16000, radius: 24, bossMult: 0.5, ffDamage: 900, damageType: 'explosive' },
  },
  logic_bomb: {
    name: 'Logic Bomb Virus', kind: 'virus', code: ['U', 'L', 'D', 'R', 'L', 'D'], creditCost: 230, cooldown: 40, callInDelay: 2,
    silverCost: 2800, incoming: 'orbital', zone: 10, icon: 'logic_bomb',
    desc: 'Hacks every robot within 10 m for 8 s: they freeze and arc 70 energy every 0.5 s into nearby un-hacked robots. Bosses resist.',
    params: { radius: 10, duration: 8, zap: 70, rate: 0.5, reach: 11, damageType: 'energy' },
  },
  singularity: {
    name: 'Singularity Charge', kind: 'gravity', code: ['U', 'L', 'L', 'D', 'R'], creditCost: 280, cooldown: 42, callInDelay: 2,
    silverCost: 3200, incoming: 'orbital', zone: 12, icon: 'singularity',
    desc: 'A gravity well drags ground robots within 12 m into a knot for 5 s, then collapses for 1100 in 8 m. Never drags through gates.',
    params: { radius: 12, duration: 5, pull: 7, damage: 1100, collapse: 8, damageType: 'energy' },
  },
  cryo_bomb: {
    name: 'Cryo Bomb', kind: 'cryo', code: ['R', 'L', 'D', 'R', 'L'], creditCost: 190, cooldown: 30, callInDelay: 2,
    silverCost: 1400, incoming: 'orbital', zone: 10, icon: 'cryo_bomb',
    desc: 'Flash-freezes robots in 10 m for 4 s (200 dmg), then chills them 50% slower and 25% more vulnerable for 8 s.',
    params: { radius: 10, freeze: 4, slow: 0.5, vuln: 0.25, chill: 8, damage: 200, damageType: 'energy' },
  },
  rail_salvo: {
    name: 'Railgun Salvo', kind: 'railsalvo', code: ['R', 'U', 'R', 'L', 'D'], creditCost: 420, cooldown: 55, callInDelay: 2.5,
    silverCost: 3600, incoming: 'orbital', zone: 35, icon: 'rail_salvo',
    desc: 'Four railcannon slugs pick off the four toughest robots within 35 m: 2400 each (a single target can take two).',
    params: { shots: 4, damage: 2400, searchRadius: 35, interval: 0.35, damageType: 'energy' },
  },
};

const SUPPLY = {
  ammo_crate: {
    name: 'Munitions Crate', kind: 'crate', code: ['L', 'D', 'R', 'D'], creditCost: 70, cooldown: 20, callInDelay: 3,
    silverCost: 300, incoming: 'pod', who: 'squad', icon: 'ammo_crate',
    desc: 'Squad crate, 4 pulls for 60 s: each squad-mate who walks up gets full ammo (support weapon too). Paid by you.',
    params: { uses: 4, life: 60, grant: { ammo: 1, txt: 'Ammo restocked' } },
  },
  demo_pack: {
    name: 'Demolition Pack', kind: 'crate', code: ['L', 'D', 'L', 'U'], creditCost: 90, cooldown: 24, callInDelay: 3,
    silverCost: 400, incoming: 'pod', who: 'squad', icon: 'demo_pack',
    desc: 'Squad crate, 3 pulls: +4 frag grenades each (up to your pouch limit). Paid by you.',
    params: { uses: 3, life: 60, grant: { gr: 4, txt: '+4 grenades' } },
  },
  med_station: {
    name: 'Field Medic Station', kind: 'medstation', code: ['L', 'U', 'D', 'U', 'R'], creditCost: 140, cooldown: 40, callInDelay: 2.5,
    silverCost: 900, incoming: 'pod', who: 'squad', icon: 'med_station',
    desc: 'Squad station for 20 s: heals every squad-mate within 5 m for 22 HP/s. Paid by you.',
    params: { radius: 5, duration: 20, hps: 22 },
  },
  aegis_plates: {
    name: 'Aegis Plate Pod', kind: 'crate', code: ['L', 'U', 'L', 'R'], creditCost: 150, cooldown: 45, callInDelay: 3,
    silverCost: 1200, incoming: 'pod', who: 'personal', icon: 'aegis_plates',
    desc: 'Personal: the first squad-mate to touch it gets a 120 HP overshield (absorbs damage first, lasts until broken).',
    params: { uses: 1, life: 90, grant: { sh: 120, txt: '+120 overshield' } },
  },
  stim_cloud: {
    name: 'Adrenal Stim Burst', kind: 'stim', code: ['L', 'U', 'R', 'R'], creditCost: 110, cooldown: 35, callInDelay: 1.5,
    silverCost: 700, incoming: 'pod', who: 'squad', icon: 'stim_cloud',
    desc: 'Squad: everyone within 8 m of the pod heals 50 HP and moves 30% faster for 20 s. Paid by you.',
    params: { radius: 8, heal: 50, speed: 1.3, dur: 20 },
  },
  lmg_drop: {
    name: 'Bulwark LMG Drop', kind: 'weapon', weapon: 'lmg_bulwark', code: ['L', 'R', 'D', 'U', 'U'], creditCost: 160, cooldown: 60, callInDelay: 3,
    silverCost: 900, incoming: 'pod', who: 'personal', icon: 'lmg_drop',
    desc: 'Personal: drops a Bulwark LMG with full reserve into slot 3 of whoever grabs it. Press 3 to equip.',
    params: {},
  },
  thumper_drop: {
    name: 'Thumper Drop', kind: 'weapon', weapon: 'gl_thumper', code: ['L', 'R', 'D', 'U', 'D'], creditCost: 180, cooldown: 60, callInDelay: 3,
    silverCost: 1300, incoming: 'pod', who: 'personal', icon: 'thumper_drop',
    desc: 'Personal: drops a Thumper grenade launcher into slot 3 of whoever grabs it. Press 3 to equip.',
    params: {},
  },
  lance_drop: {
    name: 'Rail Lance Drop', kind: 'weapon', weapon: 'rail_lance', code: ['L', 'R', 'D', 'U', 'L'], creditCost: 200, cooldown: 60, callInDelay: 3,
    silverCost: 1700, incoming: 'pod', who: 'personal', icon: 'lance_drop',
    desc: 'Personal: drops a Rail Lance into slot 3 of whoever grabs it. Press 3 to equip.',
    params: {},
  },
  gate_crew: {
    name: 'Gate Repair Team', kind: 'gatecrew', code: ['L', 'D', 'D', 'U', 'U'], creditCost: 260, cooldown: 60, callInDelay: 2,
    silverCost: 1500, incoming: 'pod', who: 'team', icon: 'gate_crew',
    desc: 'Team: three welding drones restore 55% of the FRONTLINE gate over 12 s (wherever you throw). Paid by you.',
    params: { amount: 0.55, duration: 12, drones: 3, target: 'active' },
  },
  reinforce_beacon: {
    name: 'Reinforcement Beacon', kind: 'reinforce', code: ['L', 'U', 'U', 'D', 'D', 'R'], creditCost: 1500, cooldown: 240, callInDelay: 5,
    silverCost: 2500, incoming: 'pod', who: 'squad', icon: 'reinforce_beacon',
    desc: 'Squad: +1 reinforcement for the squad-mate with the fewest (out-of-lives players first, you on a tie). Paid by you.',
    params: {},
  },
  salvage_cache: {
    name: 'Salvage Cache', kind: 'cache', code: ['L', 'R', 'L', 'R', 'D'], creditCost: 120, cooldown: 90, callInDelay: 3,
    silverCost: 600, incoming: 'pod', who: 'squad', icon: 'salvage_cache',
    desc: 'Squad: the pod drills for 25 s (robots within 6 m stall it), then pays 150 Credits + 110 XP, split evenly across the squad wallets.',
    params: { drill: 25, guard: 6, credits: 150, xp: 110 },
  },
  tower_pulse: {
    name: 'Maintenance Pulse', kind: 'towerpulse', code: ['L', 'D', 'R', 'U', 'L'], creditCost: 160, cooldown: 45, callInDelay: 1.5,
    silverCost: 1000, incoming: 'pod', who: 'team', icon: 'tower_pulse',
    desc: 'Team: every tower within 20 m is patched for 40% of its hull and fires +30% harder and faster for 20 s.',
    params: { radius: 20, heal: 0.4, dmg: 0.3, rate: 0.3, dur: 20 },
  },
};

const COLOR = { offense: 0xff5a3c, supply: 0x4da3ff };

/** Expansion entries in STRATAGEMS shape. */
export const EXPANSION_CALLINS = (() => {
  const out = {};
  for (const [cat, group] of [['offense', OFFENSE], ['supply', SUPPLY]]) {
    for (const [id, d] of Object.entries(group)) {
      out[id] = { id, category: cat, unlockedByDefault: false, color: COLOR[cat], ...d };
      if (d.who) out[id].desc = `[${d.who === 'personal' ? 'Personal' : d.who === 'squad' ? 'Squad' : 'Team'}] ${d.desc}`;
    }
  }
  return out;
})();
