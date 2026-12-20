// Maps. Each map is a single winding lane from the robot spawn to the base.
// The lane is described by path nodes {p:[x,z], w:width}. Exactly five nodes
// are flagged `cp` — those are the chokepoints, in the order robots reach them
// (cp 1 = first line of defence, cp 5 = the base core). Shop terminals sit
// behind chokepoints 3 and 5 (SHOP_CHOKEPOINTS, 0-based indices 2 and 4).
//
// Coordinates are metres on the XZ plane; ground is y = 0 unless the map
// builder adds cosmetic terrain outside the lane. Lane walls follow the left
// and right offsets of the path (half width each side).
//
// theme drives the MapBuilder's look:
//   sky:       [zenithHex, horizonHex]     fog: hex, fogNear, fogFar
//   sun:       { color, intensity, elevation (deg), azimuth (deg) }
//   ambient:   { sky, ground, intensity }  (hemisphere light)
//   ground:    'sand' | 'snow' | 'asphalt' | 'metal' | 'grass'
//   walls:     'canyon' | 'ice' | 'city' | 'industrial' | 'concrete'
//   props:     list of prop kinds the builder scatters along the lane edges
//   weather:   'dust' | 'snow' | 'rain' | 'embers' | 'spores'
//   accent:    hex used for lights/emissive trim on structures

export const SHOP_CHOKEPOINTS = [2, 4];

export const MAPS = {
  rust_canyon: {
    id: 'rust_canyon', name: 'Rust Canyon', difficulty: 1, rounds: 20, silverMult: 1.0,
    silverCost: 0, unlockedByDefault: true,
    desc: 'A dried-out mining canyon. The robots came out of the old dig site first.',
    theme: {
      sky: [0x3d6fae, 0xf2b880], fog: 0xd9a477, fogNear: 60, fogFar: 330,
      sun: { color: 0xffe0b0, intensity: 3.2, elevation: 38, azimuth: 120 },
      ambient: { sky: 0xffd9b0, ground: 0x7a4a2a, intensity: 1.1 },
      ground: 'sand', walls: 'canyon', weather: 'dust', accent: 0xffa040,
      props: ['rock', 'boulder', 'mining_cart', 'scaffold', 'barrel', 'crate', 'cactus', 'wreck'],
    },
    path: [
      { p: [0, 0], w: 24 }, { p: [2, 38], w: 20 },
      { p: [10, 72], w: 12, cp: true },
      { p: [26, 102], w: 30 }, { p: [22, 138], w: 26 },
      { p: [6, 162], w: 11, cp: true },
      { p: [-20, 188], w: 32 }, { p: [-26, 222], w: 26 },
      { p: [-10, 248], w: 12, cp: true },
      { p: [14, 272], w: 32 }, { p: [30, 302], w: 24 },
      { p: [24, 328], w: 11, cp: true },
      { p: [4, 354], w: 30 }, { p: [-2, 384], w: 26 },
      { p: [0, 410], w: 14, cp: true },
      { p: [0, 434], w: 32 }, { p: [0, 456], w: 26 },
    ],
  },
  frost_relay: {
    id: 'frost_relay', name: 'Frostline Relay', difficulty: 2, rounds: 25, silverMult: 1.35,
    silverCost: 1200, unlockedByDefault: false,
    desc: 'A comms relay on a frozen ridge. Snowfall hides the long-range units.',
    theme: {
      sky: [0x5a7896, 0xd8e4ee], fog: 0xc9d6e2, fogNear: 30, fogFar: 230,
      sun: { color: 0xe6f0ff, intensity: 2.2, elevation: 22, azimuth: 200 },
      ambient: { sky: 0xdfeaff, ground: 0x6c7c8c, intensity: 1.3 },
      ground: 'snow', walls: 'ice', weather: 'snow', accent: 0x58c8ff,
      props: ['ice_rock', 'pine', 'antenna', 'crate', 'barrel', 'snow_drift', 'wreck', 'radar_dish'],
    },
    path: [
      { p: [0, 0], w: 26 }, { p: [-14, 34], w: 22 },
      { p: [-18, 66], w: 11, cp: true },
      { p: [-4, 98], w: 34 }, { p: [24, 120], w: 28 },
      { p: [44, 146], w: 10, cp: true },
      { p: [52, 180], w: 30 }, { p: [36, 212], w: 28 },
      { p: [12, 232], w: 12, cp: true },
      { p: [-16, 254], w: 34 }, { p: [-30, 288], w: 26 },
      { p: [-24, 318], w: 10, cp: true },
      { p: [-4, 342], w: 30 }, { p: [14, 370], w: 26 },
      { p: [16, 398], w: 14, cp: true },
      { p: [14, 424], w: 34 }, { p: [10, 446], w: 26 },
    ],
  },
  neon_district: {
    id: 'neon_district', name: 'Neon District', difficulty: 3, rounds: 25, silverMult: 1.7,
    silverCost: 2000, unlockedByDefault: false,
    desc: 'Rain-soaked downtown at night. Every street is a kill corridor.',
    theme: {
      sky: [0x07060f, 0x2a1840], fog: 0x1a1230, fogNear: 25, fogFar: 200,
      sun: { color: 0x8aa0ff, intensity: 0.8, elevation: 50, azimuth: 60 },
      ambient: { sky: 0x5a4a9a, ground: 0x10101a, intensity: 0.9 },
      ground: 'asphalt', walls: 'city', weather: 'rain', accent: 0xff3cac,
      props: ['car', 'streetlight', 'neon_sign', 'dumpster', 'barrier', 'crate', 'vending', 'bus_stop'],
    },
    path: [
      { p: [0, 0], w: 22 }, { p: [0, 36], w: 20 },
      { p: [0, 66], w: 10, cp: true },
      { p: [0, 96], w: 28 }, { p: [30, 112], w: 24 }, { p: [62, 118], w: 26 },
      { p: [86, 130], w: 10, cp: true },
      { p: [96, 160], w: 30 }, { p: [92, 196], w: 24 },
      { p: [70, 214], w: 11, cp: true },
      { p: [40, 222], w: 30 }, { p: [12, 240], w: 26 }, { p: [4, 270], w: 24 },
      { p: [4, 296], w: 10, cp: true },
      { p: [6, 326], w: 30 }, { p: [24, 352], w: 26 },
      { p: [36, 378], w: 13, cp: true },
      { p: [44, 402], w: 32 }, { p: [48, 424], w: 26 },
    ],
  },
  ironworks: {
    id: 'ironworks', name: 'Ironworks Foundry', difficulty: 4, rounds: 30, silverMult: 2.1,
    silverCost: 3000, unlockedByDefault: false,
    desc: 'The robots\' own factory floor. Molten slag channels light the dark.',
    theme: {
      sky: [0x140c08, 0x5a2a14], fog: 0x2a1610, fogNear: 30, fogFar: 210,
      sun: { color: 0xffb070, intensity: 1.4, elevation: 60, azimuth: 300 },
      ambient: { sky: 0xff9a60, ground: 0x201010, intensity: 0.8 },
      ground: 'metal', walls: 'industrial', weather: 'embers', accent: 0xff6a20,
      props: ['pipe', 'tank_silo', 'crate', 'barrel', 'conveyor', 'crane', 'slag_pool', 'robot_husk'],
    },
    path: [
      { p: [0, 0], w: 24 }, { p: [24, 26], w: 22 },
      { p: [44, 52], w: 10, cp: true },
      { p: [50, 86], w: 32 }, { p: [30, 112], w: 28 }, { p: [0, 120], w: 26 },
      { p: [-28, 132], w: 10, cp: true },
      { p: [-44, 160], w: 30 }, { p: [-40, 196], w: 26 },
      { p: [-22, 222], w: 11, cp: true },
      { p: [6, 236], w: 32 }, { p: [34, 254], w: 26 }, { p: [42, 284], w: 24 },
      { p: [34, 312], w: 10, cp: true },
      { p: [12, 336], w: 32 }, { p: [-2, 364], w: 26 },
      { p: [-4, 392], w: 13, cp: true },
      { p: [-4, 418], w: 34 }, { p: [-4, 440], w: 26 },
    ],
  },
  verdant_dam: {
    id: 'verdant_dam', name: 'Overgrown Dam', difficulty: 5, rounds: 30, silverMult: 2.6,
    silverCost: 4000, unlockedByDefault: false,
    desc: 'A jungle-choked hydro dam. The last human power source. Hold it.',
    theme: {
      sky: [0x4f88b8, 0xcfe6d0], fog: 0x9cc4a4, fogNear: 35, fogFar: 260,
      sun: { color: 0xfff2d0, intensity: 2.8, elevation: 55, azimuth: 160 },
      ambient: { sky: 0xd8f0d0, ground: 0x2c4a2a, intensity: 1.2 },
      ground: 'grass', walls: 'concrete', weather: 'spores', accent: 0x6aff9a,
      props: ['tree', 'bush', 'fern', 'rock', 'ruin_pillar', 'crate', 'pipe', 'wreck'],
    },
    path: [
      { p: [0, 0], w: 26 }, { p: [-20, 30], w: 24 },
      { p: [-30, 60], w: 10, cp: true },
      { p: [-24, 94], w: 32 }, { p: [4, 116], w: 28 },
      { p: [30, 136], w: 10, cp: true },
      { p: [38, 170], w: 30 }, { p: [16, 198], w: 26 }, { p: [-14, 210], w: 26 },
      { p: [-38, 228], w: 10, cp: true },
      { p: [-46, 262], w: 32 }, { p: [-28, 292], w: 26 },
      { p: [-4, 310], w: 10, cp: true },
      { p: [18, 334], w: 32 }, { p: [22, 366], w: 26 },
      { p: [16, 394], w: 12, cp: true },
      { p: [12, 420], w: 34 }, { p: [10, 444], w: 26 },
    ],
  },
};

export const MAP_IDS = Object.keys(MAPS);

(() => {
  for (const m of Object.values(MAPS)) {
    const n = m.path.filter((n) => n.cp).length;
    if (n !== 5) console.warn(`[maps] ${m.id} has ${n} chokepoints (needs 5)`);
  }
})();
